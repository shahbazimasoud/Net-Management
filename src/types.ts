export type DeviceType = 'switch' | 'router' | 'access_point' | 'firewall';

export type DevicePlatform =
  | 'cisco_ios_xe'
  | 'cisco_ios'
  | 'mikrotik_routeros'
  | 'generic_linux';

export type ConnectionMode = 'ssh' | 'simulator';

export interface DeviceConnection {
  protocol: 'ssh' | 'telnet';
  host: string;
  port: number;
  username: string;
  password?: string;
  private_key?: string;
  connection_timeout?: number;
  ssh_version?: 'legacy' | 'modern' | string;
}

export interface PlatformCapabilities {
  vlan: boolean;
  interface_enable_disable: boolean;
  port_security: boolean;
  switchport_mode: boolean;
  trunk: boolean;
  save_config: boolean;
  interface_description: boolean;
  speed_duplex: boolean;
  poe: boolean;
  lldp_cdp: boolean;
}

export interface CommandGuideItem {
  cmd: string;
  desc: string;
  descEn?: string;
  category: 'show' | 'config' | 'action';
  mode: string;
}

export interface DevicePlatformInfo {
  platform: DevicePlatform;
  platform_name: string;
  capabilities: PlatformCapabilities;
  command_guide: CommandGuideItem[];
}

export function isMikroTikDevice(device?: Partial<Device> | null): boolean {
  if (!device) return false;
  if (device.platform === 'mikrotik_routeros') return true;
  const m = (device.model || '').toLowerCase();
  const n = (device.name || '').toLowerCase();
  const f = (device.firmware || '').toLowerCase();
  return (
    m.includes('mikrotik') ||
    m.includes('routerboard') ||
    m.includes('crs') ||
    m.includes('ccr') ||
    m.includes('hex') ||
    m.includes('hap') ||
    m.includes('rb') ||
    n.includes('mikrotik') ||
    n.includes('routerboard') ||
    f.includes('routeros')
  );
}

export function isGenericLinuxDevice(device?: Partial<Device> | null): boolean {
  if (!device) return false;
  return device.platform === 'generic_linux';
}

export function isCiscoDevice(device?: Partial<Device> | null): boolean {
  if (!device) return false;
  const p = (device.platform || '').toLowerCase();
  const m = (device.model || '').toLowerCase();
  const n = (device.name || '').toLowerCase();
  const f = (device.firmware || '').toLowerCase();
  return (
    p.includes('cisco') ||
    p.includes('ios') ||
    m.includes('cisco') ||
    m.includes('catalyst') ||
    m.startsWith('ws-c') ||
    m.startsWith('c9') ||
    m.startsWith('c29') ||
    m.startsWith('c35') ||
    m.startsWith('c36') ||
    m.startsWith('c37') ||
    m.startsWith('c38') ||
    n.includes('cisco') ||
    f.includes('ios')
  );
}

export function isCiscoSwitchDevice(device?: Partial<Device> | null): boolean {
  if (!device) return false;
  if (!isCiscoDevice(device)) return false;
  const t = (device.type || '').toLowerCase();
  const r = (device.role || '').toLowerCase();
  return t === 'switch' || r.includes('switch') || !t;
}

export type SnmpVersion = 'v1' | 'v2c' | 'v3';
export type SnmpV3SecurityLevel = 'noAuthNoPriv' | 'authNoPriv' | 'authPriv';
export type SnmpV3AuthProtocol = 'MD5' | 'SHA-1' | 'SHA-224' | 'SHA-256' | 'SHA-384' | 'SHA-512';
export type SnmpV3PrivProtocol = 'DES' | 'AES-128' | 'AES-192' | 'AES-256' | '3DES';

export interface SnmpConfig {
  enabled: boolean;
  version: SnmpVersion;
  port: number;
  community?: string;
  community_vault_item_id?: string;
  v3_user?: string;
  v3_security_level?: SnmpV3SecurityLevel;
  v3_auth_protocol?: SnmpV3AuthProtocol;
  v3_auth_password?: string;
  v3_auth_vault_item_id?: string;
  v3_priv_protocol?: SnmpV3PrivProtocol;
  v3_priv_password?: string;
  v3_priv_vault_item_id?: string;
  v3_context?: string;
  timeout?: number;
  retries?: number;
}

export interface CiscoSnmpOidDetail {
  oid: string;
  name: string;
  value: string | number;
  description: string;
}

export interface CiscoSystemResourcesResponse {
  success: boolean;
  is_live: boolean;
  connected?: boolean;
  telemetry_source?: 'snmp' | 'ssh';
  snmp_version?: 'v1' | 'v2c' | 'v3';
  snmpOidsQueried?: CiscoSnmpOidDetail[];
  snmp_attempted?: boolean;
  ssh_attempted?: boolean;
  device_id?: string;
  host?: string;
  timestamp?: string;
  warning?: string;
  error?: string;
  errorFa?: string;
  latency_ms?: number | null;
  cpu: {
    cpuLoad5s: number;
    cpuLoad1m: number;
    cpuLoad5m: number;
    interrupts: number;
    cpuArch: string;
    topProcesses: Array<{
      pid: number;
      name: string;
      cpu5s: number;
      cpu1m: number;
      cpu5m: number;
    }>;
  };
  ram: {
    totalRamMB: number;
    usedRamMB: number;
    freeRamMB: number;
    ramPercent: number;
    ioBuffersMB: number;
  };
  storage: {
    totalFlashMB: number;
    usedFlashMB: number;
    freeFlashMB: number;
    flashPercent: number;
    nvramKB: number;
    usedNvramKB: number;
  };
  thermal: {
    currentTemp: number;
    tempThreshold: number;
    tempState: string;
    inletTemp: number;
    exhaustTemp: number;
  };
  poe: {
    maxPoeWatts: number;
    totalPoeWatts: number;
    remainingPoeWatts: number;
    poePercent: number;
    poeDeliveringPortsCount: number;
  };
  cooling: {
    fansCount: number;
    fanSpeeds: string;
    fanStatus: string;
    airflow: string;
    psuStatus: string;
  };
  hardware: {
    hostname: string;
    model: string;
    iosVersion: string;
    uptime: string;
    processorBoardId: string;
    lastReloadReason: string;
    systemImageFile: string;
    totalPortsCount: number;
    upPortsCount: number;
    macTableCount: number;
    vlanCapacity: number;
    asicForwardingMpps: number;
    bandwidthGbps: number;
  };
  cliOutputs: {
    cpu: { cmd: string; output: string };
    memory: { cmd: string; output: string };
    env: { cmd: string; output: string };
    power: { cmd: string; output: string };
    version: { cmd: string; output: string };
  };
}

export interface DiscoveredNetworkPortDetail {
  port: number;
  service: string;
  banner?: string;
  state: 'open' | 'closed' | 'filtered';
  latencyMs?: number;
}

export interface DiscoveredNetworkDevice {
  ip: string;
  hostname: string | null;
  deviceType: DeviceType;
  platform: DevicePlatform;
  suggestedRole: string;
  suggestedModel: string;
  openPorts: number[];
  portDetails: DiscoveredNetworkPortDetail[];
  preferredProtocol: 'ssh' | 'telnet';
  latencyMs: number;
  alreadyInInventory: boolean;
  existingDeviceId?: string | null;
  existingDeviceName?: string | null;
  discoveredAt: string;
  isRefusedOnly?: boolean;
}

export interface NetworkDeviceDiscoveryScanOptions {
  ipRange: string;
  ports?: number[];
  timeoutMs?: number;
  concurrency?: number;
  chunkSize?: number;
}

export interface Device {
  id: string;
  name: string;
  ip: string;
  type: DeviceType;
  role: string;
  model: string;
  platform?: DevicePlatform;
  connection_mode?: ConnectionMode;
  connection_protocol?: 'ssh' | 'telnet';
  connection?: DeviceConnection;
  mac: string;
  building: string;
  floor: string;
  unit: string;
  rack?: string;
  is_online: boolean;
  latency_ms?: number | null;
  packet_loss?: number;
  uptime?: string;
  cdp_enabled: boolean;
  lldp_enabled: boolean;
  snmp_enabled?: boolean;
  snmp_version?: SnmpVersion;
  snmp_port?: number;
  snmp_community?: string;
  snmp_community_vault_item_id?: string;
  snmp_v3_user?: string;
  snmp_v3_security_level?: SnmpV3SecurityLevel;
  snmp_v3_auth_protocol?: SnmpV3AuthProtocol;
  snmp_v3_auth_password?: string;
  snmp_v3_auth_vault_item_id?: string;
  snmp_v3_priv_protocol?: SnmpV3PrivProtocol;
  snmp_v3_priv_password?: string;
  snmp_v3_priv_vault_item_id?: string;
  snmp_v3_context?: string;
  snmp_timeout?: number;
  snmp_retries?: number;
  snmp_community_set?: boolean;
  snmp_v3_auth_password_set?: boolean;
  snmp_v3_priv_password_set?: boolean;
  firmware?: string;
  last_seen?: string;
  total_ports: number;
  has_unsaved_changes?: boolean;
  last_modified_time?: string;
  last_write_memory_time?: string;
  pending_changes?: Array<{
    port_id?: string;
    type?: string;
    description?: string;
    command?: string;
    timestamp?: string;
  }>;
  ssh_host?: string;
  ssh_port?: number;
  ssh_username?: string;
  ssh_password?: string;
  ssh_password_set?: boolean;
  enable_password?: string;
  enable_password_set?: boolean;
  initial_port?: string;
  ssh_vault_item_id?: string;
  enable_vault_item_id?: string;
  ssh_status?: 'connected' | 'authenticated' | 'disconnected' | 'failed';
  ssh_connected?: boolean;
  power_supplies?: number;
  power_watts?: number;
  serial_number?: string;
  vendor?: string;
  master_session_id?: string;
  detected_ports?: SwitchPort[];
  web_configs?: DeviceWebConfig[];
  winbox_port?: number;
  ssh_version?: 'legacy' | 'modern' | string;
  tags?: string[];
  port?: number;
  ports?: any[];
  username?: string;
  password?: string;
  protocol?: 'ssh' | 'telnet';
}

export interface DeviceWebConfig {
  id?: string;
  title: string;
  url: string;
}

export interface SwitchPort {
  id?: string;
  port?: string;
  port_id: string;
  name: string;
  mac_address?: string;
  status: 'up' | 'down';
  admin_status: 'enabled' | 'disabled';
  mode: 'trunk' | 'access';
  vlan: number;
  allowed_vlans: string;
  speed: string;
  duplex: string;
  connected_device: string;
  connected_type?: 'Switch' | 'Router' | 'Access Point' | 'Server' | 'Workstation' | 'Printer' | 'VoIP Phone' | 'Host' | 'None';
  poe_status?: 'delivering' | 'off' | 'disabled' | 'n/a';
  poe_power?: number;
  description?: string;
  // Cisco Port Security
  port_security_enabled?: boolean;
  port_security_max_mac?: number;
  port_security_mode?: 'sticky' | 'configured' | 'dynamic';
  port_security_configured_mac?: string;
  port_security_violation?: 'shutdown' | 'restrict' | 'protect';
  port_security_status?: 'secure-up' | 'secure-down' | 'secure-shutdown' | 'disabled';
  port_security_learned_macs?: string[];
}

export interface CdpLldpNeighbor {
  local_device_id: string;
  local_port: string;
  neighbor_name: string;
  neighbor_ip: string;
  neighbor_port: string;
  neighbor_model: string;
  protocol: 'CDP' | 'LLDP';
  capabilities: string;
  vlan: number;
  holdtime: number;
  timestamp?: string;
}

export interface TopologyLink {
  id: string;
  source: string;
  target: string;
  source_port: string;
  target_port: string;
  type: 'trunk' | 'access';
  vlan?: number;
  speed?: string;
  protocol?: 'CDP' | 'LLDP';
  status: 'active' | 'down';
}

export interface CustomTopologyLink {
  id: string;
  sourceDeviceId: string;
  targetDeviceId: string;
  sourcePort: string;
  targetPort: string;
  sourceIp?: string;
  targetIp?: string;
  sourceMode: 'trunk' | 'access';
  targetMode: 'trunk' | 'access';
  sourceVlan?: number;
  targetVlan?: number;
  speed?: string;
  cableType?: 'copper' | 'fiber' | 'serial' | 'direct';
  notes?: string;
  status: 'active' | 'down' | 'testing';
}

export type RackUnitSize = 12 | 16 | 21 | 24 | 28 | 32 | 36 | 40 | 42 | 44 | 48 | number;
export type RackDepth = 60 | 80 | 100 | 120;
export type RackViewMode = 'front' | 'rear';

export type NetworkPortType =
  | '1GbE RJ45'
  | '2.5GbE RJ45'
  | '10GbE RJ45'
  | '1GbE SFP'
  | '10G SFP+'
  | '25G SFP28'
  | '40G QSFP+'
  | '100G QSFP28'
  | '8G FC'
  | '16G FC'
  | '32G FC';

export interface NetworkCardConfig {
  id: string;
  name: string;
  portCount: number;
  portType: NetworkPortType;
  slot?: string;
}

export type HardwareCategory =
  | 'server_rack'
  | 'telecom_tower'
  | 'hpe_server'
  | 'asus_server'
  | 'cisco_server'
  | 'patch_panel'
  | 'cable_management'
  | 'cisco_switch'
  | 'cisco_router'
  | 'hpe_storage'
  | 'emc_storage'
  | 'qnap_storage'
  | 'rackmount_case'
  | 'mikrotik_router'
  | 'firewall_fortigate'
  | 'firewall_sophos'
  | 'pdu'
  | 'ups_rackmount'
  | 'kvm_console'
  | 'fan_unit'
  | 'blank_panel'
  | 'rack_shelf'
  | 'fiber_odf'
  | 'wireless_radio'
  | 'dish_antenna'
  | 'telecom_tower';

export type TowerType = 'guyed_g35' | 'guyed_g45' | 'self_supporting_3leg' | 'self_supporting_4leg' | 'monopole';

export interface MountedTowerDevice {
  id: string;
  name: string;
  brand: string;
  model: string;
  category: 'wireless_radio' | 'dish_antenna';
  heightMeters: number; // Elevation height on tower, e.g. 36, 30, 24, 18, 12, 6
  azimuthDegrees?: number; // Compass heading in degrees 0° - 360°
  azimuthLabel?: string; // e.g. "North 0°", "East 90°", "South 180°", "West 270°"
  frequency?: string; // e.g. "5 GHz", "60 GHz", "24 GHz", "11 GHz"
  ip?: string;
  deviceId?: string;
  isOnline?: boolean;
  targetLink?: string; // e.g. "PTP to Central Branch", "Factory CCTV Link"
  powerWatts?: number;
  notes?: string;
}

export interface CustomTopologyTower {
  id: string;
  name: string;
  location?: string;
  type: TowerType;
  heightMeters: number; // e.g. 18, 24, 30, 36, 42, 48, 60
  x: number;
  y: number;
  devices: MountedTowerDevice[];
  color?: string;
}

export interface MountedHardwareDevice {
  id: string;
  name: string;
  label?: string;
  category: HardwareCategory;
  brand: string;
  model: string;
  generation?: string;
  heightU: number;
  startU: number; // 1-indexed bottom U position
  networkCards: NetworkCardConfig[];
  ip?: string;
  serialNumber?: string;
  powerWatts?: number;
  powerSupplyCount?: number;
  pduOutletsCount?: number;
  pduOutletType?: string;
  pduAmperage?: number;
  notes?: string;
}

export interface CustomTopologyRack {
  id: string;
  name: string;
  units: RackUnitSize;
  depth: RackDepth;
  viewMode: RackViewMode;
  x: number;
  y: number;
  devices: MountedHardwareDevice[];
  color?: string;
  widthPx?: number;
}

export type StickyNoteColor = 'yellow' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'purple' | 'slate';

export interface CustomTopologyStickyNote {
  id: string;
  x: number;
  y: number;
  width?: number;
  title?: string;
  content: string;
  color: StickyNoteColor;
  linkedDeviceId?: string;
  createdAt: string;
  updatedAt: string;
  viewMode?: DeviceCanvasDisplayMode;
}

export type DeviceCanvasDisplayMode = 'card' | 'physical';

export type MapVisibility = 'public' | 'private' | 'restricted';

export interface CustomTopologyMap {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  nodes?: any[];
  devicePositions: Record<string, { x: number; y: number }>;
  physicalPositions?: Record<string, { x: number; y: number }>;
  deviceIds: string[];
  links: CustomTopologyLink[];
  racks?: CustomTopologyRack[];
  towers?: CustomTopologyTower[];
  stickyNotes?: CustomTopologyStickyNote[];
  deviceDisplayModes?: Record<string, DeviceCanvasDisplayMode>;
  visibility?: MapVisibility;
  ownerId?: string;
  ownerName?: string;
  allowedUsers?: string[];
}

export interface TopologyNode extends Device {}

export interface TopologyData {
  nodes: TopologyNode[];
  devices?: Device[];
  links: TopologyLink[];
  buildings: string[];
  floors: string[];
  summary: {
    total_nodes: number;
    total_links: number;
    core_switches: number;
    access_switches: number;
    routers: number;
    access_points: number;
  };
}

export interface VlanInfo {
  id: number;
  name: string;
  subnet?: string;
  color?: string;
  status?: string;
  ports_count?: number;
}

export type ThemeType = 'obsidian' | 'emerald' | 'cobalt' | 'rose' | 'amber' | 'light' | 'google-dark';

export type TemplateVendor = 'cisco' | 'mikrotik' | 'generic';
export type TemplateTargetType = 'switch' | 'router' | 'access_point' | 'firewall' | 'server' | 'all';

export interface TemplateVariable {
  name: string;
  label: string;
  description: string;
  default_value?: string;
  required: boolean;
  type: 'ip' | 'subnet' | 'gateway' | 'text' | 'number' | 'vlan' | 'password';
}

export interface ConfigTemplate {
  id: string;
  name: string;
  vendor: TemplateVendor;
  target_type: TemplateTargetType;
  target_platform?: string;
  category?: string;
  role: string;
  description: string;
  default_cli_mode?: string;
  commands: string;
  variables: TemplateVariable[];
  author?: string;
  created_at?: string;
  updated_at?: string;
  is_builtin?: boolean;
}

export interface TemplateExecutionLog {
  timestamp: string;
  command: string;
  prompt: string;
  output: string;
  status: 'ok' | 'info' | 'warn' | 'error' | 'success';
  duration_ms?: number;
}

export interface TemplateApplyResult {
  success: boolean;
  message: string;
  device: Device;
  rendered_script: string;
  logs: TemplateExecutionLog[];
  execution_mode?: string;
  command_summary?: {
    total?: number;
    success?: number;
    warning?: number;
    error?: number;
    [key: string]: any;
  };
  total_duration_ms?: number;
}

export interface DeviceConfigExtractOptions {
  auto_parameterize?: boolean;
  sanitize_secrets?: boolean;
  strip_ephemeral?: boolean;
  mikrotik_compact?: boolean;
}

export interface DeviceConfigExtractRequest {
  device_id?: string;
  ip: string;
  port?: number;
  protocol?: 'ssh' | 'telnet';
  vendor: TemplateVendor;
  target_type: TemplateTargetType;
  username?: string;
  password?: string;
  enable_password?: string;
  options?: DeviceConfigExtractOptions;
}

export interface DeviceConfigExtractResult {
  success: boolean;
  message?: string;
  raw_config: string;
  parameterized_commands: string;
  detected_variables: TemplateVariable[];
  detected_device_name: string;
  suggested_template_name: string;
  vendor: TemplateVendor;
  target_type: TemplateTargetType;
  role: string;
  description: string;
  logs: string[];
}

// ==========================================
// Settings: Device Grouping & Tagging
// ==========================================
export type GroupColor = 'amber' | 'indigo' | 'emerald' | 'cyan' | 'rose' | 'purple' | 'blue' | 'slate';

export interface DeviceGroup {
  id: string;
  name: string;
  description: string;
  color: GroupColor;
  icon?: string;
  tags?: string[];
  deviceIds: string[];
  device_ids?: string[];
  serverIds?: string[];
  server_ids?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ServerGroup {
  id: string;
  name: string;
  description?: string;
  color?: string;
  server_ids?: string[];
  created_at?: string;
  updated_at?: string;
}

// ==========================================
// Settings: Active Directory / LDAP Integration
// ==========================================
export interface ADSecurityGroup {
  dn: string;
  cn: string;
  description: string;
  memberCount: number;
  displayName?: string;
  sAMAccountName?: string;
}

export interface ADUser {
  dn: string;
  samAccountName: string;
  displayName: string;
  email: string;
  department: string;
  title: string;
  groups: string[];
  enabled: boolean;
  userPrincipalName?: string;
  mail?: string;
}

export interface ActiveDirectoryConfig {
  enabled: boolean;
  server: string;
  port: number;
  useSsl: boolean;
  domain: string;
  baseDn: string;
  bindUser: string;
  bindPassword?: string;
  userSearchBase: string;
  groupSearchBase: string;
  lastSyncStatus: 'idle' | 'testing' | 'success' | 'failed';
  lastSyncMessage?: string;
  lastSyncTime?: string | null;
  syncedGroups: ADSecurityGroup[];
  syncedUsers: ADUser[];
}

export interface ADTestResult {
  success: boolean;
  latency_ms: number;
  message: string;
  serverBanner?: string;
  sslValid?: boolean;
  bindSuccess?: boolean;
  logs: string[];
}

// ==========================================
// Settings: Role-Based Access Control (RBAC) & Local Identity
// ==========================================
export interface LocalGroup {
  id: string;
  name: string;
  description: string;
  color: string;
  memberUserIds: string[];
  createdAt: string;
  updatedAt: string;
  isBuiltin?: boolean;
}

export interface LocalUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  status: 'active' | 'disabled';
  role?: string;
  groupIds?: string[];
  passwordHash?: string;
  createdAt?: string;
  lastLogin?: string;
  isBuiltin?: boolean;
}

export type ServerActionKey =
  | 'terminal'            // SSH Terminal / Native RDP / In-Browser RDP / In-Browser VNC
  | 'file_explorer'       // Linux / Windows File Explorer & SFTP
  | 'server_management'   // System Overview, Services, Logs, Packages, Cron, Config
  | 'web_management'      // Nginx & Apache Web Server Management
  | 'database_management' // PostgreSQL & MySQL Database Engines
  | 'power_control'       // Restart & Power Off / Shutdown
  | 'edit_properties'     // Edit Server Properties (Host, IP, Credentials, Port, Tags)
  | 'delete_server'       // Delete Server from Fleet
  | 'export_servers'      // Export Server & Fleet Inventory Data (JSON / CSV)
  | 'import_servers'      // Import Server & Fleet Inventory Data (JSON / CSV)
  | 'add_server'          // Add Remote Server & Deploy Compute Nodes
  | 'session_recordings'; // View & Inspect Server Session Recordings (SSH / RDP / VNC)

export interface ServerActionPermissions {
  terminal?: boolean;
  file_explorer?: boolean;
  server_management?: boolean;
  web_management?: boolean;
  database_management?: boolean;
  power_control?: boolean;
  edit_properties?: boolean;
  delete_server?: boolean;
  export_servers?: boolean;
  import_servers?: boolean;
  add_server?: boolean;
  session_recordings?: boolean;
}

export type NetworkDeviceActionKey =
  | 'web_configs'      // Web Config & Consoles (WebFig, iLO, Web GUI)
  | 'terminal'         // SSH Console Direct / CLI Terminal
  | 'apply_template'   // Apply Config Template (Variables & Deploy)
  | 'export_templates' // Export Config Template
  | 'import_templates' // Import Config Template
  | 'device_note'      // Add / Edit / View Sticky Note
  | 'edit_properties'  // Edit Device Properties (Hostname, IP, Role, Location)
  | 'ping_keepalive'   // Ping & Keepalive Telemetry Check
  | 'inspect_ports'    // Inspect Interfaces & VLANs
  | 'write_memory'     // Save to NVRAM (Write Memory)
  | 'delete_device'    // Delete Device from System
  | 'export_devices'   // Export Device & Inventory Data (JSON / CSV)
  | 'import_devices'   // Import Network Equipment & Inventory Data (JSON / CSV / Single / Batch)
  | 'add_device'       // Introduce New Device (Inventory Registration)
  // Granular Port & Interface Operations (Cisco & MikroTik)
  | 'port_power'       // Administrative Status (Shutdown / No-Shutdown / Enable / Disable)
  | 'port_mode'        // Cisco Switchport Mode (Trunk / Access)
  | 'port_vlan'        // VLAN & Bridge PVID Assignment
  | 'port_security'    // Cisco Port Security Toggle
  | 'port_description' // Port Description & RouterOS Comment
  | 'port_bridge'      // MikroTik Bridge Membership (Add / Remove)
  | 'port_speed'       // MikroTik Speed, Duplex & Auto-Negotiation
  | 'port_cable_test'  // MikroTik TDR Cable Diagnostic Test
  // MikroTik RouterOS Granular Capabilities & Core Services
  | 'mikrotik_safe_mode'        // RouterOS Safe Mode Protection (<CTRL+X>)
  | 'mikrotik_firewall'         // Firewall Filter & NAT Rules (/ip/firewall)
  | 'mikrotik_backup'           // System Backup & Export (.rsc) (/system/backup & /export)
  | 'mikrotik_bridge_vlan'      // Bridge VLAN Filtering & Ports (/interface/bridge/vlan)
  | 'mikrotik_toggle_interface' // Enable / Disable Interfaces (/interface/set disabled=yes/no)
  | 'mikrotik_vpn'              // MikroTik VPN Suite (WireGuard, L2TP, SSTP, OpenVPN, PPTP)
  | 'mikrotik_comment'          // Modify Interface Comments (/interface/set comment=...)
  | 'mikrotik_ip_pool'          // Manage IP Pools & DHCP Ranges (/ip/pool & /ip/dhcp-server)
  // Cisco Switch Enterprise Configuration Suite
  | 'cisco_config_device'       // Master Cisco Device Configuration Suite Modal
  | 'cisco_config_vty_ssh'      // Line VTY, SSH & Telnet Governance
  | 'cisco_config_ntp'          // NTP, System Clock & Timezone
  | 'cisco_config_snmp'         // SNMPv2c / SNMPv3 & Traps Architecture
  | 'cisco_config_users'        // Local Users, Privilege Levels & Enable Secret
  | 'cisco_config_stp'          // Spanning Tree Protocol (STP & Rapid-PVST)
  | 'cisco_config_vtp'          // VLAN Trunking Protocol (VTP Suite)
  | 'cisco_config_syslog'       // Syslog & Remote Logging Facilities
  | 'cisco_config_vlans'        // VLAN Database & Management SVI
  | 'cisco_config_l2_security'  // Layer 2 Security (DHCP Snooping & DAI)
  | 'cisco_config_write_memory'; // Save Configuration to NVRAM & Backup

export interface NetworkDeviceActionPermissions {
  web_configs?: boolean;
  terminal?: boolean;
  apply_template?: boolean;
  export_templates?: boolean;
  import_templates?: boolean;
  device_note?: boolean;
  edit_properties?: boolean;
  ping_keepalive?: boolean;
  inspect_ports?: boolean;
  write_memory?: boolean;
  delete_device?: boolean;
  export_devices?: boolean;
  import_devices?: boolean;
  add_device?: boolean;
  // Granular Port & Interface Operations
  port_power?: boolean;
  port_mode?: boolean;
  port_vlan?: boolean;
  port_security?: boolean;
  port_description?: boolean;
  port_bridge?: boolean;
  port_speed?: boolean;
  port_cable_test?: boolean;
  // MikroTik RouterOS Granular Capabilities
  mikrotik_safe_mode?: boolean;
  mikrotik_firewall?: boolean;
  mikrotik_backup?: boolean;
  mikrotik_bridge_vlan?: boolean;
  mikrotik_toggle_interface?: boolean;
  mikrotik_vpn?: boolean;
  mikrotik_comment?: boolean;
  mikrotik_ip_pool?: boolean;
  // Cisco Switch Enterprise Configuration Suite
  cisco_config_device?: boolean;
  cisco_config_vty_ssh?: boolean;
  cisco_config_ntp?: boolean;
  cisco_config_snmp?: boolean;
  cisco_config_users?: boolean;
  cisco_config_stp?: boolean;
  cisco_config_vtp?: boolean;
  cisco_config_syslog?: boolean;
  cisco_config_vlans?: boolean;
  cisco_config_l2_security?: boolean;
  cisco_config_write_memory?: boolean;
}

export interface AccessPolicy {
  id: string;
  name: string;
  description: string;
  isBuiltin?: boolean;
  priority: number;
  // Subject: Who does this policy apply to?
  subjectType: 'local_user' | 'local_group' | 'ad_group' | 'ad_user';
  subjectId: string;
  subjectName: string;
  subjectIds?: string[];
  subjectNames?: string[];
  // Target: Which devices does this cover?
  targetScope: 'all' | 'groups' | 'specific';
  targetServerScope?: 'all' | 'specific';
  targetGroupIds: string[];
  targetDeviceIds: string[];
  targetServerIds?: string[];
  allowedDeviceIds?: string[] | null;
  allowedServerIds?: string[] | null;
  // Page / Module Access: Where can they go?
  canViewHomeDashboard?: boolean;
  canViewDashboard: boolean;
  canViewTopology: boolean;
  canViewDevices: boolean;
  canViewPorts: boolean;
  canViewScanner: boolean;
  canViewTemplates: boolean;
  canViewSettings: boolean;
  canViewServers?: boolean;
  canAddServer?: boolean;
  canAddDevice?: boolean;
  canViewLogs?: boolean;
  canViewNetworkTools?: boolean;
  canViewPhysicalPlacement?: boolean;
  canCheckUpdate?: boolean;
  canPerformUpdate?: boolean;
  canBulkConfigureDevices?: boolean;
  canBulkConfigureServers?: boolean;
  canManageNavigationGovernance?: boolean;

  // 1. Cisco IOS / IOS-XE Granular Capabilities
  terminalAccess: 'none' | 'view_only' | 'exec' | 'full';
  canToggleAdminStatus: boolean;      // shutdown / no shutdown
  canChangeVlan: boolean;             // assign VLAN
  canEditDescription: boolean;        // set port description
  canTogglePortSecurity: boolean;     // port security enable/disable
  canWriteMemory: boolean;            // copy run start / write memory

  // 2. MikroTik RouterOS Granular Capabilities
  mikrotikTerminalAccess?: 'none' | 'view_only' | 'full';
  canMikrotikToggleInterface?: boolean; // /interface/set disabled=yes/no
  canMikrotikBridgeVlan?: boolean;       // /interface/bridge/vlan & PVID
  canMikrotikComment?: boolean;          // /interface/set comment=...
  canMikrotikIpPool?: boolean;           // /ip/address & /ip/pool
  canMikrotikFirewall?: boolean;         // /ip/firewall filter/nat
  canMikrotikBackup?: boolean;           // /system/backup & /export
  canMikrotikSafeMode?: boolean;         // RouterOS Safe Mode Protection
  canMikrotikVpn?: boolean;              // MikroTik VPN Suite (WireGuard, L2TP, SSTP, OpenVPN, PPTP)

  // 3. Generic & Linux Network Appliances
  genericTerminalAccess?: 'none' | 'view_only' | 'full';
  canGenericToggleLink?: boolean;        // ip link set dev up/down
  canGenericDiagnostics?: boolean;       // ping, traceroute, mtr
  canGenericConfigBackup?: boolean;      // system config snapshot

  // 4. Global Infrastructure Operations
  canManageDevices: boolean;          // add, edit, delete device
  canApplyTemplates: boolean;         // apply config template
  canExportTemplates?: boolean;       // Export templates
  canImportTemplates?: boolean;       // Import templates
  canBatchOperate: boolean;           // batch port configuration
  canBulkConfigurePorts?: boolean;    // bulk configure switch ports
  canViewDiscovery?: boolean;         // discover devices/servers
  canExportDevices?: boolean;         // Export single and batch network equipment data
  canImportDevices?: boolean;         // Import single and batch network equipment inventory data
  canExportServers?: boolean;         // Export single and batch remote server fleet data
  canImportServers?: boolean;         // Import single and batch remote server fleet data
  canExportSchematic?: boolean;       // Export visual schematic topology (Card / Physical HTML & VLAN matrix)

  // 5. Backup & Disaster Recovery Operations
  canExportBackup?: boolean;          // Export full or partial network backup package
  canImportBackup?: boolean;          // Import and restore network backup package

  // 6. Server Fleet Granular Capabilities & Per-Server Override Matrix
  defaultServerPermissions?: ServerActionPermissions;
  perServerPermissions?: Record<string /* serverId */, ServerActionPermissions>;

  // 7. Network Equipment Granular Capabilities & Per-Device Override Matrix
  defaultDevicePermissions?: NetworkDeviceActionPermissions;
  perDevicePermissions?: Record<string /* deviceId */, NetworkDeviceActionPermissions>;

  // 7.1 Tri-State Action Access & Approval Rules (Allow / Require Approval / Deny)
  defaultServerApprovalRules?: Partial<Record<ServerActionKey, ActionAccessDecision>>;
  perServerApprovalRules?: Record<string /* serverId */, Partial<Record<ServerActionKey, ActionAccessDecision>>>;
  defaultDeviceApprovalRules?: Partial<Record<NetworkDeviceActionKey, ActionAccessDecision>>;
  perDeviceApprovalRules?: Record<string /* deviceId */, Partial<Record<NetworkDeviceActionKey, ActionAccessDecision>>>;
  approvalWorkflowStages?: ApprovalWorkflowStageConfig[];

  // 8. Licenses & Contracts Management (Granular Multi-Vendor RBAC)
  canViewLicenses?: boolean;
  canManageLicenses?: boolean;
  canDeleteLicenses?: boolean;
  canViewContracts?: boolean;
  canManageContracts?: boolean;
  canDeleteContracts?: boolean;

  // Granular Contract Access & Scope
  targetContractScope?: 'all' | 'specific';
  targetContractIds?: string[];
  canAddContracts?: boolean;
  canEditContracts?: boolean;
  canDeleteContractAttachments?: boolean;

  // Granular License Access & Scope
  targetLicenseScope?: 'all' | 'specific';
  targetLicenseIds?: string[];
  canAddLicenses?: boolean;
  canEditLicenses?: boolean;
  canDeleteLicenseAttachments?: boolean;

  // Granular SSL / TLS Certificates Access & Scope
  canViewSslCertificates?: boolean;
  canManageSslCertificates?: boolean;
  canAddSslCertificates?: boolean;
  canEditSslCertificates?: boolean;
  canDeleteSslCertificates?: boolean;
  canCheckSslCertificates?: boolean;
  targetSslScope?: 'all' | 'specific';
  targetSslIds?: string[];

  // 8b. Agentless HelpDesk RBAC (Diagnostics, Remediation, System Repair, AD Lookup, AD User/Group Support & Power Control)
  canViewHelpdesk?: boolean;
  canViewHelpdeskUsers?: boolean;
  canViewHelpdeskGroups?: boolean;
  canViewHelpdeskAdReport?: boolean;
  canViewHelpdeskAdAudit?: boolean;
  canViewHelpdeskAdInvestigator?: boolean;
  canViewHelpdeskAdGpo?: boolean;
  canViewHelpdeskAdComputers?: boolean;
  canViewHelpdeskAdGroupChanges?: boolean;
  canViewHelpdeskSwitchLocator?: boolean;
  canViewHelpdeskFortigate?: boolean;
  canViewHelpdeskFortigateMonitor?: boolean;
  canExportHelpdeskFortigateReports?: boolean;
  canViewManageEngineSdp?: boolean;
  canViewManageEngineAssets?: boolean;
  canManageManageEngineSdpTickets?: boolean;
  canViewVoipImagicle?: boolean;
  canExportVoipImagicleReports?: boolean;
  canRunHelpdeskDiagnostics?: boolean;
  canExecuteHelpdeskActions?: boolean;
  canViewHelpdeskEventViewer?: boolean;
  canTerminateHelpdeskProcesses?: boolean;
  canCleanHelpdeskTemp?: boolean;
  canRunHelpdeskGpupdate?: boolean;
  canRunHelpdeskSystemRepair?: boolean;
  canInspectHelpdeskDomainUsers?: boolean;
  canUnlockHelpdeskDomainUsers?: boolean;
  canPowerControlHelpdeskEndpoints?: boolean;
  canManageHelpdeskExceptions?: boolean;
  canSendHelpdeskMessage?: boolean;
  canViewAllHelpdeskHistory?: boolean;
  canViewHelpdeskBrowserHistory?: boolean;
  canViewHelpdeskCredentials?: boolean;
  canManageHelpdeskCredentials?: boolean;
  canExecuteHelpdeskCommands?: boolean;
  canInstallHelpdeskSoftware?: boolean;
  canManageHelpdeskCertificates?: boolean;

  // 8b-tabs. Granular Per-Tab Permissions for Agentless Endpoint HelpDesk
  canViewHelpdeskHealthTab?: boolean;
  canViewHelpdeskLoginsTab?: boolean;
  canViewHelpdeskDisksSharesTab?: boolean;
  canViewHelpdeskUserProfilesTab?: boolean;
  canViewHelpdeskHardwareTab?: boolean;
  canViewHelpdeskNetworkTab?: boolean;
  canViewHelpdeskSwitchPortTab?: boolean;
  canViewHelpdeskPrintersTab?: boolean;
  canViewHelpdeskProgramsTab?: boolean;
  canViewHelpdeskRegionFontsTab?: boolean;
  canViewHelpdeskSecurityAvTab?: boolean;
  canViewHelpdeskCertificatesTab?: boolean;
  canViewHelpdeskBrowserManageTab?: boolean;
  canViewHelpdeskMaintenanceTab?: boolean;
  canViewHelpdeskBatteryTab?: boolean;
  canViewHelpdeskServicesStartupTab?: boolean;
  canViewHelpdeskDiagnosticsTab?: boolean;
  canViewHelpdeskUpdatesTab?: boolean;
  canViewHelpdeskHistoryTab?: boolean;

  // 8c. HelpDesk Target Scope & Allow/Block Rules (All 3 HelpDesk Pages; empty / 'all' = permitted)
  targetHelpdeskIpScope?: 'all' | 'selected';
  allowedHelpdeskIps?: string[];
  blockedHelpdeskIps?: string[];
  targetHelpdeskAdScope?: 'all' | 'selected';
  allowedHelpdeskAdGroups?: string[];
  allowedHelpdeskAdUsers?: string[];
  blockedHelpdeskAdUsers?: string[];
  blockedHelpdeskAdGroups?: string[];
  blockedHelpdeskLocalUsers?: string[];

  // 9. Communications, Notifications, Profile Security & Two-Step Approvals (RBAC)
  canViewCommunications?: boolean;
  canSendCommunications?: boolean;
  canSendAnnouncements?: boolean;
  canApproveActions?: boolean;

  // 10. Remote Session Recording & Playback Governance (RBAC)
  canViewSessionRecordings?: boolean;
  canPlaybackSessionRecordings?: boolean;
  canDownloadSessionRecordings?: boolean;
  canDeleteSessionRecordings?: boolean;
  canManageSessionRecordingLegalHold?: boolean;
  canManageSessionRecordingSettings?: boolean;

  permissions?: any;
}

export type ActionAccessDecision = 'allow' | 'require_approval' | 'deny';

export type ApprovalStageApproverTargetType = 'specific_users' | 'user_groups' | 'any_approver';

export interface ApprovalWorkflowStageApproverRef {
  id: string;
  name: string;
  username?: string;
  type: 'local_user' | 'ad_user' | 'local_group' | 'ad_group';
}

export interface ApprovalWorkflowStageConfig {
  stageOrder: number; // 1, 2, 3
  titleFa: string;
  titleEn: string;
  approverTargetType: ApprovalStageApproverTargetType;
  approverUserIds?: string[];
  approverGroupIds?: string[];
  approverLabels?: ApprovalWorkflowStageApproverRef[];
  ttlMinutes?: number;
}

export interface ApprovalEligibleCandidate {
  id: string;
  rawId?: string;
  name: string;
  username?: string;
  displayName: string;
  type: 'local_user' | 'ad_user' | 'local_group' | 'ad_group';
  role?: string;
  policyId?: string;
  policyName?: string;
  hasApprovalPrivilege: boolean;
  isSuperAdmin?: boolean;
  memberCount?: number;
  email?: string;
}

export interface ApprovalEligibleCandidatesResponse {
  success: boolean;
  users: ApprovalEligibleCandidate[];
  groups: ApprovalEligibleCandidate[];
}

export type CommsFolder = 'all' | 'unread' | 'messages' | 'announcements' | 'system' | 'approvals' | 'archived';
export type CommsSeverity = 'info' | 'warning' | 'critical';
export type CommsCategory =
  | 'direct_message'
  | 'channel_message'
  | 'announcement'
  | 'security_2fa'
  | 'approval_request'
  | 'system_alert';

export interface CommsNotificationItem {
  id: string;
  recipientUserId: string;
  recipientUsername: string;
  sourceMessageId?: string | null;
  channelId?: string | null;
  category: CommsCategory;
  severity: CommsSeverity;
  senderName: string;
  senderRole?: string | null;
  title: string;
  titleEn?: string | null;
  summary: string;
  summaryEn?: string | null;
  body: string;
  bodyEn?: string | null;
  linkedEntityType?: string | null;
  linkedEntityId?: string | null;
  linkedEntityName?: string | null;
  actionTab?: string | null;
  isRead: boolean;
  readAt?: string | null;
  acknowledgedAt?: string | null;
  isArchived: boolean;
  requiresAcknowledgment?: boolean;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface CommsCountsByFolder {
  all: number;
  unread: number;
  messages: number;
  announcements: number;
  system: number;
  approvals: number;
  archived: number;
}

export type CommsUserPresenceStatus = 'online' | 'idle' | 'offline';

export interface CommsRecipientOption {
  type: 'user' | 'group' | 'all';
  id: string;
  username?: string;
  label: string;
  labelEn?: string;
  roleOrType?: string;
  source?: 'local' | 'ad' | 'group' | 'broadcast';
  presenceStatus?: CommsUserPresenceStatus;
  isOnline?: boolean;
}

export interface CommsDispatchPayload {
  targetType: 'all' | 'group' | 'users';
  targetIds?: string[];
  category: 'direct_message' | 'channel_message' | 'announcement';
  severity: CommsSeverity;
  title: string;
  titleEn?: string;
  body: string;
  bodyEn?: string;
  bodyHtml?: string;
  bodyHtmlEn?: string;
  subjectDir?: 'auto' | 'rtl' | 'ltr';
  subjectAlign?: 'auto' | 'right' | 'center' | 'left';
  bodyDir?: 'auto' | 'rtl' | 'ltr';
  bodyAlign?: 'auto' | 'right' | 'center' | 'left' | 'justify';
  requiresAcknowledgment?: boolean;
  linkedEntityType?: string;
  linkedEntityId?: string;
  linkedEntityName?: string;
  actionTab?: string;
}

export type CommsChannelType = 'direct' | 'group' | 'announcement';

export interface CommsChannelMember {
  channelId: string;
  userId: string;
  username: string;
  fullName?: string;
  role: string;
  isMuted: boolean;
  lastReadMessageId?: string | null;
  joinedAt: string;
  presenceStatus?: CommsUserPresenceStatus;
  isOnline?: boolean;
}

export interface CommsChannel {
  id: string;
  channelType: CommsChannelType;
  name: string;
  nameEn?: string | null;
  description?: string | null;
  descriptionEn?: string | null;
  linkedGroupId?: string | null;
  isPinned?: boolean;
  isMuted?: boolean;
  createdByUserId?: string | null;
  memberCount: number;
  unreadCount: number;
  lastMessagePreview?: string | null;
  lastMessageAt?: string | null;
  members?: CommsChannelMember[];
  createdAt: string;
  updatedAt: string;
}

export type CommsEntityMentionTargetType = 'device' | 'server' | 'port' | 'user';

export interface CommsEntityMentionRef {
  entityType: CommsEntityMentionTargetType;
  entityId: string;
  portId?: string | null;
  label?: string;
}

export interface CommsMentionCandidate {
  entityType: CommsEntityMentionTargetType;
  entityId: string;
  portId?: string | null;
  name: string;
  subtitle: string;
  ip?: string;
  platform?: string;
  osType?: string;
  isOnline?: boolean;
  presenceStatus?: CommsUserPresenceStatus;
  portStatus?: string;
  portVlan?: number | string;
  portDescription?: string;
  username?: string;
  role?: string;
  isChannelMember?: boolean;
}

export interface CommsProjectedEntityCard {
  entityType: CommsEntityMentionTargetType;
  entityId: string;
  portId?: string | null;
  accessRestricted: boolean;
  restrictionReasonCode?: 'module_disabled' | 'outside_scope' | 'not_found' | 'ports_restricted';
  restrictionMessageFa?: string;
  restrictionMessageEn?: string;
  name?: string;
  ip?: string;
  platform?: string;
  deviceType?: string;
  osType?: string;
  isOnline?: boolean;
  location?: string;
  portsRestricted?: boolean;
  portsRestrictionMessageFa?: string;
  portsRestrictionMessageEn?: string;
  portStatus?: string;
  portAdminStatus?: string;
  portMode?: string;
  portVlan?: number | string;
  portDescription?: string;
  portSpeed?: string;
  canOpenPorts?: boolean;
  canOpenTerminal?: boolean;
  canOpenRemoteConsole?: boolean;
  canOpenDeviceView?: boolean;
  username?: string;
  role?: string;
  isChannelMember?: boolean;
  canOpenDirectChat?: boolean;
  presenceStatus?: CommsUserPresenceStatus;
}

export type CommsSlashCommandName = 'ping' | 'mac' | 'port' | 'status' | 'dns';

export interface CommsProjectedSlashResult {
  command: CommsSlashCommandName;
  rawCommand: string;
  target: string;
  executedAt: string;
  durationMs?: number;
  success: boolean;
  accessRestricted?: boolean;
  restrictionReasonCode?:
    | 'module_disabled'
    | 'outside_scope'
    | 'not_found'
    | 'ports_restricted'
    | 'action_denied';
  restrictionMessageFa?: string;
  restrictionMessageEn?: string;
  linkedEntityType?: CommsEntityMentionTargetType;
  linkedEntityId?: string;
  portId?: string | null;
  entityName?: string;
  entityIp?: string;
  platform?: string;
  osType?: string;
  // /ping & /status
  isOnline?: boolean;
  latencyMs?: number | null;
  packetLoss?: number;
  rawOutput?: string;
  location?: string;
  // /port
  portsRestricted?: boolean;
  portsRestrictionMessageFa?: string;
  portsRestrictionMessageEn?: string;
  portStatus?: string;
  portAdminStatus?: string;
  portMode?: string;
  portVlan?: number | string;
  portSpeed?: string;
  portDescription?: string;
  connectedDevice?: string;
  lastSynced?: string;
  // /mac
  queryType?: string;
  resolvedIp?: string | null;
  resolvedMac?: string | null;
  vendorName?: string | null;
  finalEdgePort?: {
    switchId: string;
    switchName: string;
    switchIp: string;
    port: string;
    vlan: string;
    confidence?: string;
  } | null;
  camHits?: Array<{
    switchId: string;
    switchName: string;
    switchIp: string;
    port: string;
    vlan: string;
    type: string;
    isUplink?: boolean;
    isFinalEdgePort?: boolean;
  }>;
  arpHits?: Array<{
    switchId: string;
    switchName: string;
    ip: string;
    mac: string;
    interface: string;
    vlan?: string;
  }>;
  restrictedSwitchCount?: number;
  totalSwitchesMatched?: number;
  // /dns
  dnsRecordType?: string;
  ipv4Addresses?: string[];
  ipv6Addresses?: string[];
  mxRecords?: Array<{ exchange: string; priority: number }>;
  ptrHostnames?: string[];
  txtRecords?: string[];
  // RBAC action gates
  canOpenPorts?: boolean;
  canOpenTerminal?: boolean;
  canOpenDeviceView?: boolean;
}

export type CommsSnippetSourceType =
  | 'terminal_output'
  | 'backup_diff'
  | 'device_log'
  | 'server_log';

export type CommsSnippetPlatform =
  | 'cisco_ios'
  | 'mikrotik_routeros'
  | 'linux_ssh'
  | 'nginx'
  | 'apache'
  | 'syslog'
  | 'config_diff'
  | 'generic';

export interface CommsSnippetSharePayload {
  sourceType: CommsSnippetSourceType;
  sourceEntityType: 'device' | 'server';
  sourceEntityId: string;
  sourceEntityName?: string;
  sourceEntityIp?: string;
  platform?: CommsSnippetPlatform;
  title?: string;
  titleEn?: string;
  filePath?: string;
  content: string;
  diffStats?: {
    added: number;
    removed: number;
  };
  note?: string;
  priority?: CommsSeverity;
  replyToMessageId?: string | null;
}

export interface CommsProjectedSnippetResult {
  snippetId: string;
  sourceType: CommsSnippetSourceType;
  sourceEntityType: 'device' | 'server';
  sourceEntityId: string;
  platform?: CommsSnippetPlatform;
  sharedAt: string;
  accessRestricted: boolean;
  restrictionReasonCode?:
    | 'module_disabled'
    | 'outside_scope'
    | 'not_found'
    | 'action_denied';
  restrictionMessageFa?: string;
  restrictionMessageEn?: string;
  // Populated ONLY when accessRestricted === false (Zero-Leak)
  sourceEntityName?: string;
  sourceEntityIp?: string;
  title?: string;
  titleEn?: string;
  filePath?: string;
  content?: string;
  lineCount?: number;
  truncated?: boolean;
  redactedCount?: number;
  redactedCategories?: string[];
  diffStats?: {
    added: number;
    removed: number;
  };
  canOpenSourceTerminal?: boolean;
  canOpenSourceLogs?: boolean;
  canOpenSourceView?: boolean;
}

export interface CommsApprovalSharePayload {
  approvalId: string;
  note?: string;
  priority?: CommsSeverity;
  replyToMessageId?: string | null;
}

export interface CommsProjectedApprovalCard {
  approvalId: string;
  accessRestricted: boolean;
  restrictionReasonCode?:
    | 'module_disabled'
    | 'outside_scope'
    | 'not_found'
    | 'action_denied';
  restrictionMessageFa?: string;
  restrictionMessageEn?: string;
  // Populated ONLY when accessRestricted === false (Zero-Leak)
  status?: ApprovalRequestStatus;
  riskLevel?: ApprovalRiskLevel;
  targetEntityType?: ApprovalTargetEntityType | string;
  targetEntityId?: string;
  targetEntityName?: string | null;
  targetEntityIp?: string;
  requestedAction?: string;
  actionKey?: string | null;
  reason?: string;
  commandPreview?: string | null;
  executionOutput?: string | null;
  executionStatus?: ApprovalExecutionStatus | null;
  executionMode?: ApprovalExecutionMode;
  autoExecuteOnApprove?: boolean;
  requesterUserId?: string;
  requesterUsername?: string;
  requesterFullName?: string;
  approverUsername?: string | null;
  decisionNote?: string | null;
  currentStageOrder?: number;
  totalStages?: number;
  activeStageTitleEn?: string;
  activeStageTitleFa?: string;
  createdAt?: string;
  expiresAt?: string;
  decidedAt?: string | null;
  canActOnCurrentStage?: boolean;
  isRequesterSelf?: boolean;
  canOpenEntity?: boolean;
}

export interface CommsHandoverSummaryResponse {
  channelId: string;
  channelName: string;
  channelNameEn?: string | null;
  channelType: CommsChannelType;
  generatedAt: string;
  generatedBy: {
    userId: string;
    username: string;
    fullName?: string;
  };
  windowLimit: number;
  stats: {
    totalMessagesEvaluated: number;
    participantCount: number;
    permittedMentionsCount: number;
    restrictedItemsRedactedCount: number;
    diagnosticsCount: number;
    snippetsCount: number;
    approvalsCount: number;
  };
  participants: Array<{
    username: string;
    fullName?: string;
    role?: string | null;
    messageCount: number;
    presenceStatus?: CommsUserPresenceStatus;
  }>;
  mentionedEntities: Array<{
    entityType: 'device' | 'server' | 'port' | 'user';
    entityName: string;
    entityIp?: string;
    portId?: string | null;
    isOnline?: boolean | null;
    presenceStatus?: CommsUserPresenceStatus | null;
  }>;
  diagnostics: Array<{
    command: string;
    rawCommand: string;
    target: string;
    success: boolean;
    executedAt: string;
    summary: string;
  }>;
  snippets: Array<{
    title: string;
    sourceType: CommsSnippetSourceType;
    sourceEntityName: string;
    sourceEntityIp?: string;
    redactedSecretsCount: number;
    sharedAt: string;
  }>;
  approvals: Array<{
    approvalId: string;
    status: string;
    riskLevel: string;
    requestedAction: string;
    targetEntityName: string;
    requesterUsername: string;
    stageSummary: string;
    createdAt: string;
  }>;
  timelineHighlights: Array<{
    createdAt: string;
    sender: string;
    priority: CommsSeverity;
    excerpt: string;
    isRestricted: boolean;
  }>;
  markdown: string;
  markdownEn: string;
}

export interface CommsMessage {
  id: string;
  channelId?: string | null;
  senderUserId: string;
  senderUsername: string;
  senderFullName?: string | null;
  senderRole?: string | null;
  messageType: string;
  priority: CommsSeverity;
  title: string;
  titleEn?: string | null;
  body: string;
  bodyEn?: string | null;
  replyToMessageId?: string | null;
  replyToPreview?: {
    id: string;
    senderName: string;
    body: string;
  } | null;
  linkedEntityType?: string | null;
  linkedEntityId?: string | null;
  linkedEntityName?: string | null;
  entityCards?: CommsProjectedEntityCard[];
  slashResult?: CommsProjectedSlashResult;
  snippetResult?: CommsProjectedSnippetResult;
  approvalCard?: CommsProjectedApprovalCard;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface CommsAnnouncementSummary {
  messageId: string;
  title: string;
  titleEn?: string | null;
  body: string;
  bodyHtml?: string | null;
  subjectDir?: 'auto' | 'rtl' | 'ltr' | null;
  subjectAlign?: 'auto' | 'right' | 'center' | 'left' | null;
  bodyDir?: 'auto' | 'rtl' | 'ltr' | null;
  bodyAlign?: 'auto' | 'right' | 'center' | 'left' | 'justify' | null;
  priority: CommsSeverity;
  senderName: string;
  requiresAcknowledgment: boolean;
  totalRecipients: number;
  readCount: number;
  acknowledgedCount: number;
  createdAt: string;
}

export interface CommsAnnouncementReadReceipt {
  notificationId: string;
  recipientUserId: string;
  recipientUsername: string;
  fullName?: string;
  role?: string | null;
  isRead: boolean;
  readAt?: string | null;
  acknowledgedAt?: string | null;
  createdAt: string;
}

export interface CommsAnnouncementTrackerResponse {
  announcement: CommsAnnouncementSummary;
  recipients: CommsAnnouncementReadReceipt[];
}

export type TwoFactorMethod = 'none' | 'email' | 'totp';

export interface UserNotifyChannelPrefs {
  system_alert: boolean;
  security_2fa: boolean;
  direct_message: boolean;
  channel_message: boolean;
  announcement: boolean;
  approval_request: boolean;
  desktop_sound: boolean;
}

export interface UserEmailNotifyPrefs {
  system_alert: boolean;
  security_2fa: boolean;
  direct_message: boolean;
  channel_message: boolean;
  announcement: boolean;
  approval_request: boolean;
}

export interface UserQuietHours {
  enabled: boolean;
  startHour: string; // "HH:MM"
  endHour: string;   // "HH:MM"
  timezone: string;
}

export type HelpdeskNotificationRecipientMode =
  | 'super_admins'
  | 'selected_users'
  | 'custom_emails'
  | 'selected_and_custom';

export interface HelpdeskNotificationConfig {
  enabled: boolean;
  sendEmail: boolean;
  sendInboxNotification: boolean;
  notifyOnConnectionFailure: boolean;
  notifyOnUnauthorizedAttempt: boolean;
  notifyOnRateLimitTripped: boolean;
  recipientMode: HelpdeskNotificationRecipientMode;
  recipientUserIds: string[];
  recipientGroupIds: string[];
  customEmails: string[];
  updated_at?: string;
  updated_by?: string;
}

export interface TrustedDeviceEntry {
  id: string;
  userId: string;
  username: string;
  ip: string;
  userAgent?: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  isCurrent?: boolean;
}

export type UserPanelSessionStatus = 'active' | 'logged_out' | 'revoked' | 'expired';

export interface UserPanelSessionItem {
  sessionId: string;
  sessionKey: string;
  userId: string;
  username: string;
  ipAddress: string;
  userAgent?: string | null;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'api_client' | 'unknown';
  browserLabel: string;
  osLabel: string;
  authMethod: 'local' | 'ad' | string;
  rememberMe: boolean;
  status: UserPanelSessionStatus;
  isOnlineNow: boolean;
  livePresence: 'online' | 'idle' | 'offline';
  activeTabsCount: number;
  timeoutMinutes: number;
  timeoutMode: 'idle' | 'fixed';
  loggedInAt: string;
  lastActivityAt: string;
  expiresAt: string | null;
  closedAt?: string | null;
  closedBy?: string | null;
  closeReason?: string | null;
  durationSec: number;
  isCurrentSession: boolean;
}

export interface UserPanelSessionsSummary {
  totalCount: number;
  activeCount: number;
  onlineNowCount: number;
  openTabsCount: number;
  uniqueIpsCount: number;
}

export interface UserSecurityProfile {
  userId: string;
  username: string;
  fullName: string;
  email: string;
  role: string;
  userType: 'local' | 'ad' | string;
  displayTitle: string;
  phoneExt: string;
  preferred2faMethod: TwoFactorMethod;
  totpVerified: boolean;
  totpPendingEnrollment: boolean;
  backupCodesRemaining: number;
  globalTwoFactorEnabled: boolean;
  globalRememberDeviceEnabled: boolean;
  smtpConfigured?: boolean;
  notifyChannels: UserNotifyChannelPrefs;
  emailChannels: UserEmailNotifyPrefs;
  quietHours: UserQuietHours;
  sessionTimeoutMinutes: number | null;
  effectiveSessionTimeoutMinutes?: number;
  globalSessionTimeoutMinutes?: number;
  globalSessionTimeoutMode?: 'idle' | 'fixed';
  allowUserSessionTimeoutOverride?: boolean;
  maxUserSessionTimeoutMin?: number;
  updatedAt?: string | null;
}

export interface TotpEnrollmentPayload {
  secretBase32: string;
  otpauthUri: string;
  qrSvg: string;
  issuer: string;
  accountName: string;
}

export type ApprovalRequestStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'expired'
  | 'executed'
  | 'cancelled';

export type ApprovalRiskLevel = 'medium' | 'high' | 'critical';

export type ApprovalTargetEntityType =
  | 'device'
  | 'server'
  | 'bulk_config'
  | 'firewall'
  | 'backup'
  | 'rbac'
  | 'system';

export type ApprovalStageInstanceStatus =
  | 'waiting'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'skipped'
  | 'expired';

export interface ApprovalStageInstance {
  stageOrder: number;
  id: string;
  titleFa: string;
  titleEn: string;
  approverTargetType: ApprovalStageApproverTargetType;
  approverUserIds: string[];
  approverGroupIds: string[];
  approverLabels?: string[];
  ttlMinutes: number;
  status: ApprovalStageInstanceStatus;
  startedAt?: string | null;
  expiresAt?: string | null;
  decidedAt?: string | null;
  decidedByUserId?: string | null;
  decidedByUsername?: string | null;
  decidedByFullName?: string | null;
  decisionNote?: string | null;
  isOverride?: boolean;
}

export type ApprovalExecutionMode = 'auto_command' | 'jit_session';

export type ApprovalGrantStatus = 'active' | 'revoked' | 'expired' | 'consumed';

export type ApprovalExecutionStatus =
  | 'pending'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'jit_active';

export interface ApprovalExecutionGrant {
  id: string;
  approvalId: string;
  requesterUserId: string;
  requesterUsername: string;
  requesterFullName?: string;
  targetEntityType: ApprovalTargetEntityType | string;
  targetEntityId: string;
  targetEntityName?: string | null;
  actionKey: string;
  actionLabelEn?: string;
  actionLabelFa?: string;
  executionMode: ApprovalExecutionMode;
  status: ApprovalGrantStatus;
  grantedByUserId?: string | null;
  grantedByUsername?: string | null;
  revokedByUsername?: string | null;
  revokeReason?: string | null;
  grantedAt: string;
  expiresAt: string;
  revokedAt?: string | null;
  lastUsedAt?: string | null;
  useCount: number;
  commandPreview?: string | null;
  actionParams?: Record<string, any> | null;
  isOwnGrant?: boolean;
  canRevoke?: boolean;
}

export interface ActionApprovalRequest {
  id: string;
  requesterUserId: string;
  requesterUsername: string;
  requesterFullName?: string;
  requesterRole?: string;
  targetEntityType: ApprovalTargetEntityType | string;
  targetEntityId: string;
  targetEntityName?: string | null;
  requestedAction: string;
  actionKey?: string | null;
  actionParams?: Record<string, any> | null;
  policyId?: string | null;
  policyName?: string | null;
  riskLevel: ApprovalRiskLevel;
  reason: string;
  commandPreview?: string | null;
  executionMode?: ApprovalExecutionMode;
  autoExecuteOnApprove?: boolean;
  supportsAutoExecute?: boolean;
  grantId?: string | null;
  executionOutput?: string | null;
  executionStatus?: ApprovalExecutionStatus | null;
  executionNote?: string | null;
  status: ApprovalRequestStatus;
  approverUserId?: string | null;
  approverUsername?: string | null;
  decisionNote?: string | null;
  ttlMinutes: number;
  expiresAt: string;
  createdAt: string;
  decidedAt?: string | null;
  executedAt?: string | null;
  executedBy?: string | null;
  currentStageOrder?: number;
  totalStages?: number;
  stages?: ApprovalStageInstance[];
  isAssignedToCurrentActor?: boolean;
  activeGrant?: ApprovalExecutionGrant | null;
}

export interface CreateApprovalRequestPayload {
  targetEntityType: ApprovalTargetEntityType | string;
  targetEntityId: string;
  targetEntityName?: string;
  requestedAction: string;
  actionKey?: string;
  policyId?: string;
  actionParams?: Record<string, any>;
  riskLevel?: ApprovalRiskLevel;
  reason: string;
  commandPreview?: string;
  ttlMinutes?: number;
  executionMode?: ApprovalExecutionMode;
  autoExecuteOnApprove?: boolean;
}

export interface ApprovalQueueSummary {
  pending: number;
  approved: number;
  rejected: number;
  expired: number;
  executed: number;
  cancelled: number;
  myPendingRequests: number;
  awaitingMyDecision?: number;
  activeJitGrants?: number;
}

export interface ApprovalTargetOption {
  entityType: ApprovalTargetEntityType;
  id: string;
  name: string;
  subtitle?: string;
}

export interface ApprovalGateStagePreview {
  stageOrder: number;
  id: string;
  titleFa: string;
  titleEn: string;
  approverTargetType: ApprovalStageApproverTargetType;
  approverLabels: string[];
  ttlMinutes: number;
}

export interface ApprovalGatePayload {
  code: 'APPROVAL_REQUIRED';
  approvalRequired: true;
  actionKey: string;
  actionLabelEn?: string;
  actionLabelFa?: string;
  targetEntityType: ApprovalTargetEntityType | string;
  targetEntityId: string;
  targetEntityName?: string;
  requestedAction?: string;
  commandPreview?: string | null;
  actionParams?: Record<string, any> | null;
  executionMode?: ApprovalExecutionMode;
  supportsAutoExecute?: boolean;
  riskLevel?: ApprovalRiskLevel;
  policyId?: string | null;
  policyName?: string | null;
  stagesPreview?: ApprovalGateStagePreview[];
  existingApprovedApproval?: ActionApprovalRequest | null;
  existingPendingApproval?: ActionApprovalRequest | null;
  activeGrant?: ApprovalExecutionGrant | null;
  error?: string;
  errorFa?: string;
}

export type BackupScope = 'full' | 'devices_topology' | 'security_rbac' | 'servers_only' | 'templates_only';

export interface BackupMetadata {
  version: string;
  appVersion: string;
  timestamp: string;
  createdAt: string;
  createdBy: string;
  createdRole: string;
  scope: BackupScope;
  scopeLabel: string;
  scopeLabel_en?: string;
  isEncrypted: boolean;
  isSanitized: boolean; // Passwords & secrets removed/masked
  checksumSha256: string;
  storageEngine?: string;
  customNote?: string;
  counts: {
    servers?: number;
    serverCategories?: number;
    devices: number;
    devicePlacements?: number;
    deviceGroups: number;
    stickyNotes?: number;
    customMaps: number;
    localUsers: number;
    localGroups: number;
    accessPolicies: number;
    templates: number;
    hasActiveDirectory: boolean;
    hasCustomHierarchy: boolean;
    hasGeneralSettings?: boolean;
  };
  environment?: {
    hostname?: string;
    userAgent?: string;
  };
}

export interface NetworkBackupPackage {
  format: 'nettopology-backup-v1' | 'nettopology-backup-v2';
  metadata: BackupMetadata;
  // Payload items (optionally omitted depending on scope)
  remote_servers?: any[];
  server_categories?: any[];
  devices?: Device[];
  device_placements?: any[];
  device_sticky_notes?: any[];
  topologyData?: TopologyData;
  customMaps?: any[];
  nodePositions?: Record<string, { x: number; y: number }>;
  viewport?: { zoom: number; pan: { x: number; y: number } };
  physicalHierarchy?: {
    buildings: string[];
    floors: Record<string, string[]>;
    units: Record<string, string[]>;
    racks: Record<string, string[]>;
  };
  deviceGroups?: DeviceGroup[];
  localUsers?: LocalUser[];
  localGroups?: LocalGroup[];
  activeDirectory?: ActiveDirectoryConfig;
  accessPolicies?: AccessPolicy[];
  panel_general_settings?: any;
  templates?: ConfigTemplate[];
  data?: any;
  // If encrypted, the encrypted payload blob
  encryptedData?: string;
  salt?: string;
  iv?: string;
}

export interface BackupAuditEntry {
  id: string;
  timestamp: string;
  action: 'export' | 'export_blocked' | 'import_success' | 'import_failed' | 'import_blocked' | 'rollback';
  username: string;
  role: string;
  fileName?: string;
  fileSizeKb?: number;
  scope: string;
  itemCount: number;
  status: 'success' | 'warning' | 'error';
  details: string;
  checksum?: string;
}

export interface ScheduledBackupJob {
  id: string;
  name: string;
  enabled: boolean;
  schedule_type: 'hourly' | 'daily' | 'weekly' | 'custom_interval';
  run_time: string; // e.g. "02:00"
  days_of_week: number[]; // [0..6]
  interval_minutes: number;
  scope: BackupScope;
  encrypt: boolean;
  passphrase?: string;
  sanitize: boolean;
  retention_count: number;
  retention_days: number;
  last_run_at?: string | null;
  next_run_at?: string | null;
  last_status?: 'idle' | 'running' | 'success' | 'failed';
  last_result_details?: string | null;
  last_backup_file?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ServerArchiveItem {
  id: string;
  filename: string;
  filePath: string;
  fileSize: number;
  fileSizeFormatted: string;
  createdAt: string;
  createdAtFormatted: string;
  scope: string;
  scopeLabel: string;
  scopeLabel_en?: string;
  isEncrypted: boolean;
  isSanitized: boolean;
  checksumSha256: string;
  storageEngine: string;
  jobId?: string;
  jobName?: string;
  counts: {
    servers: number;
    serverCategories: number;
    devices: number;
    devicePlacements: number;
    deviceGroups: number;
    stickyNotes: number;
    customMaps: number;
    users: number;
    userGroups: number;
    accessPolicies: number;
  };
}

// ==========================================
// Centralized Enterprise Audit & Activity Logs System
// ==========================================

export type AuditLogCategory = 
  | 'user_management'
  | 'rbac_policy'
  | 'device_inventory'
  | 'backup_recovery'
  | 'topology_network'
  | 'port_interface'
  | 'system_auth'
  | 'licenses'
  | 'contracts'
  | 'ssl_certificates'
  | 'helpdesk'
  | 'system'
  | 'settings';

export type AuditLogSeverity = 'info' | 'notice' | 'warning' | 'critical';
export type AuditLogStatus = 'success' | 'failed' | 'denied';

export interface AuditActor {
  username: string;
  role: string;
  ipAddress?: string;
}

export interface AuditTarget {
  type: 'user' | 'group' | 'policy' | 'device' | 'backup' | 'map' | 'port' | 'template' | 'license' | 'contract' | 'ssl_certificate';
  id?: string;
  name: string;
  ip?: string;
  model?: string;
  vendor?: string;
  location?: string; // e.g. "ساختمان مرکزی > طبقه ۲ > اتاق IT > رک B02"
  portsCount?: number;
  metadata?: Record<string, any>;
}

export interface PortalAuditLogEntry {
  id: string;
  timestamp: string; // ISO 8601
  category: AuditLogCategory;
  action: string;
  title: string;
  title_en: string;
  actor: AuditActor;
  target: AuditTarget;
  severity: AuditLogSeverity;
  status: AuditLogStatus;
  details: string;
  details_en: string;
  changesDiff?: {
    field: string;
    before?: any;
    after?: any;
  }[];
}

export type CommandRiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type CommandChannel = 
  | 'terminal_interactive'
  | 'template_push'
  | 'port_context_menu'
  | 'batch_config'
  | 'api_script'
  | 'port_configuration'
  | 'port_security';

export interface DeviceCommandLogEntry {
  id: string;
  timestamp: string; // ISO 8601
  actor: AuditActor;
  deviceId: string;
  deviceName: string;
  deviceIp: string;
  deviceVendor: 'cisco' | 'mikrotik' | 'linux' | 'generic';
  deviceModel?: string;
  deviceLocation: string;
  channel: CommandChannel;
  command: string;
  riskLevel: CommandRiskLevel;
  status: 'success' | 'failed' | 'denied';
  outputSummary?: string;
  durationMs?: number;
  notes?: string;
}

// -------------------------------------------------------------
// Remote Servers & Automation Fleet Command and Audit Logs
// -------------------------------------------------------------

export type ServerCommandChannel =
  | 'SSH_SHELL'
  | 'REMOTE_DESKTOP_RDP'
  | 'REMOTE_DESKTOP_VNC'
  | '3DOTS_ACTION'
  | 'API_DISPATCH';

export type ServerActionModule =
  | 'FILE_EXPLORER'
  | 'CRON_MANAGER'
  | 'FIREWALL_UFW'
  | 'STORAGE_LVM'
  | 'NGINX_MANAGEMENT'
  | 'APACHE_MANAGEMENT'
  | 'POSTGRESQL'
  | 'POSTGRESQL_MANAGEMENT'
  | 'MYSQL'
  | 'MYSQL_MANAGEMENT'
  | 'SYSTEM_SERVICES'
  | 'SYSTEM_RESTART'
  | 'SYSTEM_SHUTDOWN'
  | 'TERMINAL_SESSION'
  | 'SSH_SESSION'
  | 'REMOTE_DESKTOP_SESSION'
  | 'PACKAGE_MANAGER'
  | 'MONITORING_WATCHDOG'
  | 'GENERAL_FLEET_ACTION';

export interface ServerCommandAuditLogEntry {
  id: string;
  timestamp: string; // ISO 8601
  actor: AuditActor;
  userId?: string;
  serverId: string;
  serverName: string;
  serverIp: string;
  osType: 'linux' | 'windows';
  osDistro?: string;
  serverEnvironment?: string;
  channel: ServerCommandChannel;
  actionModule: ServerActionModule;
  actionName: string;
  actionNameEn: string;
  command?: string;
  parameters?: Record<string, any>;
  riskLevel: CommandRiskLevel;
  status: 'SUCCESS' | 'FAILED' | 'ACCESS_DENIED' | 'TIMEOUT';
  outputSummary?: string;
  outputSummaryEn?: string;
  durationMs?: number;
  metadata?: Record<string, any>;
}

// -------------------------------------------------------------
// User Login & Session Audit Reports (PostgreSQL audit_logs)
// -------------------------------------------------------------

export type LoginAuditOutcome =
  | 'login_success'
  | 'login_failed'
  | 'login_blocked'
  | '2fa_challenge'
  | 'logout';

export type LoginAuditAuthMethod = 'local' | 'ad' | '2fa' | 'trusted_device';

export interface UserLoginIpBreakdown {
  ip: string;
  count: number;
  successCount: number;
  failedCount: number;
  lastSeenAt: string;
}

export interface UserLoginBrowserBreakdown {
  label: string;
  browserName: string;
  osLabel: string;
  deviceType: string;
  count: number;
  lastSeenAt: string;
}

export interface UserLoginAuditSummary {
  username: string;
  fullName: string;
  role: string;
  userType: 'local' | 'ad' | 'unknown';
  accountStatus: string;
  totalLogins: number;
  failedAttempts: number;
  blockedAttempts: number;
  twoFactorChallenges: number;
  trustedBypassCount: number;
  logoutCount: number;
  totalEvents: number;
  firstLoginAt: string | null;
  lastLoginAt: string | null;
  lastEventAt: string;
  lastFailedAt: string | null;
  lastIp: string;
  lastBrowser: string;
  lastOs: string;
  lastDeviceType: string;
  lastUserAgent: string;
  lastAuthMethod: LoginAuditAuthMethod;
  lastOutcome: LoginAuditOutcome;
  lastAction: string;
  ips: UserLoginIpBreakdown[];
  browsers: UserLoginBrowserBreakdown[];
  authMethods: LoginAuditAuthMethod[];
}

export interface UserLoginAuditEvent {
  id: string;
  timestamp: string;
  username: string;
  fullName: string;
  role: string;
  userType: 'local' | 'ad' | 'unknown';
  outcome: LoginAuditOutcome;
  authMethod: LoginAuditAuthMethod;
  trustedBypass: boolean;
  status: string;
  action: string;
  target: string;
  details: string;
  ipAddress: string;
  browserName: string;
  browserVersion: string;
  browserLabel: string;
  osName: string;
  osVersion: string;
  osLabel: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'api_client' | 'unknown';
  rawUserAgent: string;
}

export interface UserLoginReportsSummaryStats {
  totalEvents: number;
  successfulLogins: number;
  failedAttempts: number;
  blockedAttempts: number;
  twoFactorChallenges: number;
  logoutEvents: number;
  uniqueUsers: number;
  uniqueLoggedInUsers: number;
  uniqueIps: number;
  uniqueBrowsers: number;
}

export interface UserLoginReportsResponse {
  success: boolean;
  summary: UserLoginReportsSummaryStats;
  users: UserLoginAuditSummary[];
  events: UserLoginAuditEvent[];
  error?: string;
}

export type AuthBlockTargetType = 'ip' | 'user';

export interface AuthBlocklistEntry {
  id: string;
  targetType: AuthBlockTargetType;
  targetValue: string;
  displayValue: string;
  reason: string;
  blockedBy: string;
  blockedByRole: string;
  blockedAt: string;
  expiresAt: string | null;
  isActive: boolean;
  status: 'active' | 'unblocked' | 'expired';
  hitCount: number;
  lastHitAt: string | null;
  unblockedBy: string | null;
  unblockedAt: string | null;
  unblockReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthBlocklistSummary {
  activeTotal: number;
  activeUsers: number;
  activeIps: number;
  historyTotal: number;
  totalHitsPrevented: number;
}

export interface AuthBlocklistResponse {
  success: boolean;
  entries: AuthBlocklistEntry[];
  summary: AuthBlocklistSummary;
  error?: string;
  message?: string;
}

// -------------------------------------------------------------
// Automated Audit & Command Logs Scheduled Reporting
// -------------------------------------------------------------

export type AuditEmailReportType =
  | 'audit_fleet'
  | 'voip_imagicle'
  | 'servicedesk_tickets'
  | 'servicedesk_assets';

export interface AuditEmailImagicleSections {
  executiveKpis: boolean;
  weeklyTrendChart: boolean;
  hourlyPeakChart: boolean;
  callBreakdownChart: boolean;
  departmentRanking: boolean;
  userLeaderboards: boolean;
  fullUsersDirectory: boolean;
  topExternalOrContacts: boolean;
  detailedCallLogs: boolean;
}

export interface AuditEmailImagicleConfig {
  connectorId?: string;
  connectorName?: string;
  range: 'today' | 'yesterday' | '7d' | '30d' | '90d' | '180d' | 'custom';
  from?: string;
  to?: string;
  scopeType: 'organization' | 'departments' | 'users';
  departments?: string[];
  userKeys?: string[];
  callScopeFilter?: 'all' | 'internal' | 'external' | 'external_outbound' | 'external_inbound';
  callStatusFilter?: 'all' | 'answered' | 'missed';
  minDurationSec?: number;
  includeZeroCallUsers?: boolean;
  departmentSortBy?: 'totalCalls' | 'missedRatePct' | 'totalDurationSec' | 'externalOutboundCalls';
  leaderboardTopN?: number;
  leaderboardMinInbound?: number;
  maxCallLogRows?: number;
  theme?: 'executive_light' | 'dark_noc';
  notes?: string;
  attachHtml?: boolean;
  sections: AuditEmailImagicleSections;
}

export interface AuditEmailTicketingSections {
  executiveKpis: boolean;
  technicianRanking: boolean;
  statusAndPriorityBreakdown: boolean;
  tagsSummary: boolean;
  overdueAndReopened: boolean;
  topTimeConsuming: boolean;
  recentTicketsTable: boolean;
}

export interface AuditEmailTicketingConfig {
  connectorId?: string;
  connectorName?: string;
  dateRangePreset: 'today' | 'yesterday' | '7d' | '14d' | '30d' | '90d' | '180d' | '1y' | 'all' | 'custom';
  dateField: 'created' | 'lastResponse';
  dateFrom?: string;
  dateTo?: string;
  technicians?: string[];
  statuses?: string[];
  priorities?: string[];
  groups?: string[];
  search?: string;
  hideClosed?: boolean;
  overdueOnly?: boolean;
  unassignedOnly?: boolean;
  unansweredOnly?: boolean;
  maxTicketRows?: number;
  attachHtml?: boolean;
  attachCsv?: boolean;
  notes?: string;
  sections: AuditEmailTicketingSections;
}

export interface AuditEmailAssetsSections {
  executiveKpis: boolean;
  stateBreakdown: boolean;
  assetTypesBreakdown: boolean;
  departmentBreakdown: boolean;
  topAssetHolders: boolean;
  warrantyAlerts: boolean;
  assetsInventoryTable: boolean;
}

export interface AuditEmailAssetsConfig {
  connectorId?: string;
  connectorName?: string;
  dataSourceMode: 'auto' | 'live_sdp' | 'database_cache';
  assetTypes?: string[];
  states?: string[];
  departments?: string[];
  sites?: string[];
  assignedUsers?: string[];
  assignmentFilter?: 'all' | 'assigned' | 'unassigned';
  warrantyFilter?: 'all' | 'expired' | 'expiring_soon' | 'expired_or_soon';
  search?: string;
  maxAssetRows?: number;
  attachHtml?: boolean;
  attachCsv?: boolean;
  notes?: string;
  sections: AuditEmailAssetsSections;
}

export interface AuditReportScheduleConfig {
  id?: string;
  reportType?: AuditEmailReportType;
  reportLanguage?: 'fa' | 'en';
  enabled: boolean;
  recipients: string[];
  frequency: 'hourly' | 'daily' | 'weekly' | 'monthly';
  timeOfDay: string; // e.g. "08:00"
  dayOfWeek?: number; // 0=Sunday, 1=Monday, ..., 6=Saturday
  dayOfMonth?: number; // 1-31
  reportTitle?: string;
  selectedCategories: AuditLogCategory[];
  includeCommands: boolean;
  minSeverity: 'all' | 'notice' | 'warning' | 'critical';
  statusFilter: 'all' | 'failed_only' | 'success_and_failed';
  timeframeHours: number; // e.g. 24
  attachCsv: boolean;
  // Server Fleet Audit & Command Configuration
  includeServerCommands?: boolean;
  selectedServerChannels?: (ServerCommandChannel | string)[];
  selectedServerModules?: (ServerActionModule | string)[];
  selectedServerIds?: string[];
  serverRiskFilter?: 'all' | 'high_critical' | 'critical_only';
  // Imagicle VoIP Call Analytics Report Configuration
  imagicleConfig?: AuditEmailImagicleConfig;
  // ManageEngine ServiceDesk Plus Ticketing Report Configuration
  ticketingConfig?: AuditEmailTicketingConfig;
  // ManageEngine ServiceDesk Plus Assets Report Configuration
  assetsConfig?: AuditEmailAssetsConfig;
  lastSentAt?: string;
  lastSendStatus?: 'success' | 'failed';
  lastSendError?: string;
  updated_at?: string;
  updated_by?: string;
}

export interface AuditReportPreviewResult {
  success: boolean;
  subject: string;
  html: string;
  attachmentFilename?: string;
  reportType?: AuditEmailReportType;
  summary: {
    totalEvents: number;
    portalEvents: number;
    commandEvents: number;
    serverCommandEvents?: number;
    criticalCount: number;
    warningCount: number;
    failedCount: number;
    categoryCounts: Record<string, number>;
    // Server Fleet Specific Indicators
    serverRemoteSessionsCount?: number;
    serverSshSessionsCount?: number;
    serverRdpVncSessionsCount?: number;
    server3DotsActionsCount?: number;
    serverSuspiciousCommandsCount?: number;
    serverBlockedActionsCount?: number;
    topServerActors?: { username: string; count: number }[];
    topTargetServers?: { serverName: string; count: number }[];
    serverChannelCounts?: Record<string, number>;
    serverModuleCounts?: Record<string, number>;
    // Imagicle VoIP Summary Indicators
    imagicleSummary?: {
      connectorName: string;
      scopeLabel: string;
      rangeLabel: string;
      totalCalls: number;
      answeredCalls: number;
      missedCalls: number;
      answerRatePct: number;
      totalDurationSec: number;
      departmentsCount: number;
      usersCount: number;
    };
    // ServiceDesk Ticketing Summary Indicators
    ticketingSummary?: {
      connectorName: string;
      rangeLabel: string;
      totalTickets: number;
      resolvedClosedCount: number;
      activeCount: number;
      overdueCount: number;
      reopenedCount: number;
      techniciansCount: number;
      surveySatisfiedPct: number;
    };
    // ServiceDesk Assets Summary Indicators
    assetsSummary?: {
      connectorName: string;
      dataSourceLabel: string;
      totalAssets: number;
      inUseCount: number;
      inStoreCount: number;
      underRepairCount: number;
      assignedCount: number;
      unassignedCount: number;
      warrantyExpiredCount: number;
      warrantyExpiringSoonCount: number;
    };
  };
}

export interface AuditReportSendResult {
  success: boolean;
  messageId?: string;
  reportType?: AuditEmailReportType;
  recipients: string[];
  totalLogs: number;
  portalLogsCount: number;
  commandLogsCount: number;
  serverCommandLogsCount?: number;
  imagicleCallsCount?: number;
  ticketingCount?: number;
  assetsCount?: number;
  latencyMs: number;
  timestamp: string;
  error?: string;
  error_fa?: string;
}

// -------------------------------------------------------------
// Database Log Retention, Purge Policy & Storage Telemetry
// -------------------------------------------------------------

export type DatabaseDatasetCategory =
  | 'voip_imagicle'
  | 'assets_itsm'
  | 'audit_logs'
  | 'helpdesk'
  | 'system_cache'
  | 'comms'
  | 'core';

export interface DatabaseDatasetPolicy {
  datasetId: string;
  autoPurgeEnabled: boolean;
  retentionDays: number; // 0 = unlimited (keep forever)
  maxRows?: number; // 0 = unlimited
  inactiveOnly?: boolean; // applicable to datasets like ManageEngine Assets Cache
  lastCleanupTimestamp?: string | null;
  lastCleanupDeletedCount?: number;
  notes?: string;
}

export interface LogRetentionConfig {
  id?: string; // 'primary'
  retentionDays: number; // e.g. 30, 60, 90, 180, 365, 0 (0 = unlimited / keep forever)
  autoPurgeEnabled: boolean;
  backupBeforePurge: boolean;
  purgeScheduleTime: string; // e.g. "02:00"
  lastCleanupTimestamp?: string | null;
  lastCleanupDeletedCount?: number;
  datasetPolicies?: Record<string, DatabaseDatasetPolicy>;
  updated_at?: string;
  updated_by?: string;
}

export interface DatabaseTableStorageInfo {
  schemaName: string;
  tableName: string;
  fullName: string;
  tablespace: string;
  moduleKey: DatabaseDatasetCategory;
  datasetId?: string | null;
  rowCount: number;
  totalBytes: number;
  tableBytes: number;
  indexBytes: number;
  totalFormatted: string;
  tableFormatted: string;
  indexFormatted: string;
  shareOfDbPct: number;
  deadTuples: number;
  lastAutovacuum?: string | null;
  isProtected: boolean;
  exists: boolean;
}

export interface DatabaseDatasetTableRef {
  tableName: string;
  fullName: string;
  tablespace: string;
  timestampColumn: string;
  rowCount: number;
  totalBytes: number;
  tableBytes: number;
  indexBytes: number;
  totalFormatted: string;
  exists: boolean;
  oldestTimestamp?: string | null;
  newestTimestamp?: string | null;
}

export interface DatabaseDatasetStorageInfo {
  datasetId: string;
  category: DatabaseDatasetCategory;
  titleEn: string;
  titleFa: string;
  descriptionEn: string;
  descriptionFa: string;
  supportsInactiveOnly?: boolean;
  isAuditCore?: boolean;
  tables: DatabaseDatasetTableRef[];
  totalRows: number;
  totalBytes: number;
  totalFormatted: string;
  shareOfDbPct: number;
  oldestTimestamp?: string | null;
  newestTimestamp?: string | null;
  policy: DatabaseDatasetPolicy;
}

export interface DatabaseStorageLocationInfo {
  engine: 'PostgreSQL' | 'Fallback JSON';
  connected: boolean;
  databaseName: string;
  schemaName: string;
  host: string;
  port: number;
  serverVersion: string;
  dataDirectory: string;
  defaultTablespace: string;
  totalDatabaseSizeBytes: number;
  totalDatabaseSizeFormatted: string;
  totalTablesCount: number;
  totalLiveRows: number;
  collectedAt: string;
}

export interface DatabaseStorageInventoryResponse {
  success: boolean;
  location: DatabaseStorageLocationInfo;
  datasets: DatabaseDatasetStorageInfo[];
  allTables: DatabaseTableStorageInfo[];
}

export interface DatasetPurgeResult {
  success: boolean;
  datasetId: string;
  retentionDays: number;
  maxRows: number;
  inactiveOnly?: boolean;
  deletedTotal: number;
  deletedByTable: Record<string, number>;
  cutoffDate: string | null;
  durationMs: number;
  timestamp: string;
}

export interface AuditStorageStats {
  totalRecords: number;
  deviceCommandLogsCount: number;
  serverCommandLogsCount: number;
  portalLogsCount: number;
  securityLogsCount: number;
  totalSizeBytes: number;
  totalSizeFormatted: string;
  oldestLogTimestamp?: string | null;
  newestLogTimestamp?: string | null;
  lastCleanupTimestamp?: string | null;
  lastCleanupDeletedCount?: number;
}

export interface LogPurgeResult {
  success: boolean;
  retentionDays: number;
  deletedDeviceLogs: number;
  deletedServerLogs: number;
  deletedPortalLogs: number;
  deletedAuditLogs: number;
  totalDeleted: number;
  cutoffDate: string;
  durationMs: number;
  timestamp: string;
  datasetPurgeSummary?: Array<{ datasetId: string; deletedTotal: number }>;
}

export interface LogBackupPackage {
  version: string;
  exportedAt: string;
  exportedBy: string;
  retentionDaysConfigured: number;
  summary: {
    totalRecords: number;
    deviceCommandsCount: number;
    serverCommandsCount: number;
    portalLogsCount: number;
    securityLogsCount: number;
  };
  deviceCommandLogs: DeviceCommandLogEntry[];
  serverCommandLogs: ServerCommandAuditLogEntry[];
  portalLogs: PortalAuditLogEntry[];
  securityLogs: any[];
}

// -------------------------------------------------------------
// MikroTik VPN Types & Protocols Suite
// -------------------------------------------------------------

export type VPNType =
  | 'l2tp_ipsec'
  | 'gre'
  | 'wireguard'
  | 'openvpn'
  | 'sstp'
  | 'pptp'
  | 'ipsec'
  | 'ipsec_site_to_site'
  | 'eoip'
  | 'vxlan';

export type VPNMode = 'remote_access' | 'site_to_site' | 'tunnel' | 'client' | 'overlay';

export interface VPNUserConfig {
  username: string;
  password?: string;
  comment?: string;
  disabled?: boolean;
}

export interface VPNRouteConfig {
  dst: string;
  gateway?: string;
  distance?: number;
  comment?: string;
}

export interface WireGuardPeerConfig {
  public_key: string;
  allowed_address?: string;
  allowed_ips?: string;
  endpoint_address?: string;
  endpoint_port?: number;
  preshared_key?: string;
  comment?: string;
}

export interface VXLANVtepConfig {
  remote_ip: string;
  port?: number;
}

export interface RouterCertificate {
  name: string;
  common_name: string;
  ca: boolean;
  expired: boolean;
}

export interface VPNConfigPayload {
  name?: string;
  role?: 'server' | 'client';
  pool_name?: string;
  pool_ranges?: string;
  pool_start?: string;
  pool_end?: string;
  local_address?: string;
  remote_address?: string;
  connect_to?: string;
  tunnel_ip?: string;
  mtu?: number;
  port?: number;
  listen_port?: number;
  keepalive?: string;
  ipsec_secret?: string;
  secret?: string;
  profile_name?: string;
  dns_servers?: string[];
  users?: VPNUserConfig[];
  routes?: VPNRouteConfig[];
  comment?: string;
  user?: string;
  password?: string;
  // Certificate & SSL
  certificate?: string;
  require_client_certificate?: boolean;
  protocol?: 'tcp' | 'udp';
  auth?: string;
  cipher?: string;
  // WireGuard
  private_key?: string;
  public_key?: string;
  peers?: WireGuardPeerConfig[];
  // IPsec Site-to-Site
  peer_address?: string;
  preshared_key?: string;
  local_subnet?: string;
  remote_subnet?: string;
  exchange_mode?: string;
  ike_version?: string;
  auth_algorithm?: string;
  enc_algorithm?: string;
  proposal_enc_algorithms?: string[];
  proposal_auth_algorithms?: string[];
  proposal_pfs_group?: string;
  nat_traversal?: boolean;
  // EoIP & L2
  tunnel_id?: number;
  bridge?: string;
  mac_address?: string;
  // VXLAN
  vni?: number;
  vteps?: VXLANVtepConfig[];
}

export interface VPNItem {
  id: string;
  name: string;
  type: VPNType;
  mode: VPNMode;
  status: 'up' | 'standby' | 'down' | 'disabled';
  interface: string;
  profile?: string;
  ipsec_enabled?: boolean;
  active_sessions?: number;
  details?: Record<string, any>;
}

export interface VPNCapabilitiesResponse {
  platform: string;
  platform_name: string;
  firmware: string;
  routeros_major_version: number;
  phase: number;
  available_vpns: Array<{
    vpn_type: string;
    name: string;
    description: string;
    supported_modes: Array<{
      mode: string;
      label: string;
      description: string;
      default_port?: number;
      default_mtu?: number;
    }>;
    ipsec_profiles?: string[];
    supported_ciphers?: string[];
    supports_keepalive?: boolean;
    supports_ipsec_secret?: boolean;
    default_mtu?: number;
  }>;
  supported_catalog: Array<{
    type: string;
    name: string;
    description: string;
    status: 'available' | 'coming_soon' | 'disabled';
    modes: string[];
    phase: number;
    recommended_for?: string[];
    note?: string;
  }>;
}

export interface VPNValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface VPNPreviewResult {
  vpn_type: string;
  mode: string;
  commands: string[];
  script?: string;
  count: number;
}

export interface VPNAppliedStep {
  step: number;
  command: string;
  status: 'success' | 'failed';
}

export interface VPNVerificationDetails {
  vpn_id: string;
  vpn_type: string;
  operational_status: 'up' | 'standby' | 'down' | 'disabled';
  server_enabled?: boolean;
  active_users_count?: number;
  active_users?: Array<{ name: string; service: string; caller_id: string }>;
  ipsec_phase2_up?: boolean;
  raw_server_output?: string;
  verified_at?: string;
  interface_exists?: boolean;
  is_running?: boolean;
  is_disabled?: boolean;
  actual_mtu?: number;
  assigned_ip?: string;
  routes_count?: number;
}

export interface VPNApplyResult {
  success: boolean;
  vpn_id?: string;
  vpn_type?: string;
  mode?: string;
  applied_steps?: VPNAppliedStep[];
  verification?: VPNVerificationDetails;
  message?: string;
  error?: string;
  failed_step?: {
    step_index: number;
    command: string;
    error: string;
  };
  rollback?: {
    attempted: boolean;
    success: boolean;
    steps: Array<{ action: string; success: boolean; error?: string }>;
  };
}

export interface MikroTikVPNItem {
  id: string;
  name: string;
  type: 'wireguard' | 'l2tp_ipsec' | 'ipsec_site_to_site' | 'gre' | 'eoip' | 'sstp' | 'openvpn' | 'vxlan' | 'pptp' | string;
  mode: 'remote_access' | 'site_to_site' | 'tunnel' | 'overlay' | string;
  status: 'up' | 'standby' | 'down' | 'disabled' | string;
  interface?: string;
  profile?: string;
  ipsec_enabled?: boolean;
  active_sessions?: number;
  details?: Record<string, any>;
}

export interface MikroTikVPNCapabilities {
  platform: string;
  platform_name: string;
  firmware: string;
  routeros_major_version: number;
  vpn: {
    wireguard: boolean;
    l2tp_ipsec: boolean;
    ipsec_site_to_site: boolean;
    gre: boolean;
    eoip: boolean;
    sstp: boolean;
    openvpn: boolean;
    vxlan: boolean;
    pptp: boolean;
    [key: string]: boolean;
  };
  available_vpns: Array<{
    type: string;
    name: string;
    description: string;
    supported_modes: string[];
    [key: string]: any;
  }>;
  supported_catalog: Array<{
    type: string;
    name: string;
    description: string;
    status: 'available' | 'unsupported' | string;
    unsupported_reason?: string | null;
    modes: string[];
    recommended?: boolean;
    recommended_for?: string[];
  }>;
}

export interface VPNDeleteResult {
  success: boolean;
  vpn_id: string;
  message: string;
  steps?: Array<{ command: string; success: boolean }>;
}

// -------------------------------------------------------------
// Bulk Device Configuration Interfaces
// -------------------------------------------------------------
export interface BulkConfigParameter {
  name: string;
  labelFa: string;
  labelEn: string;
  type: 'string' | 'number' | 'password' | 'select' | 'textarea' | 'boolean';
  required: boolean;
  placeholder?: string;
  default?: any;
  options?: Array<{ value: string; labelFa: string; labelEn: string }>;
  info_what_fa?: string;
  info_what_en?: string;
  info_why_fa?: string;
  info_why_en?: string;
  info_example_fa?: string;
  info_example_en?: string;
}

export interface BulkConfigTemplate {
  id: string;
  category: string;
  title: string;
  title_en: string;
  description: string;
  description_en: string;
  icon: string;
  parameters: BulkConfigParameter[];
  is_dangerous: boolean;
  confirmation_keyword: string;
  supports_backup: boolean;
  supports_idempotency: boolean;
  default_timeout_sec: number;
  requires_save_step: boolean;
  info_what_fa?: string;
  info_what_en?: string;
  info_why_fa?: string;
  info_why_en?: string;
  info_example_fa?: string;
  info_example_en?: string;
}

export interface BulkDevicePreviewStep {
  name: string;
  command: string;
  descriptionFa: string;
  descriptionEn: string;
  mode: string;
}

export interface BulkDevicePreviewItem {
  deviceId: string;
  deviceName: string;
  deviceIp: string;
  platform: string;
  mapperName: string;
  preCheckCommand: string | null;
  backupCommand: string | null;
  steps: BulkDevicePreviewStep[];
  saveCommand: string | null;
  isDangerous: boolean;
  confirmationKeyword: string;
  estimatedTimeoutSec: number;
}

export interface BulkDeviceStepDetail {
  stepIndex: number;
  stepName: string;
  command: string;
  descriptionFa: string;
  descriptionEn: string;
  status: 'running' | 'success' | 'failed';
  output?: string;
  errorType?: string;
  errorMessageFa?: string;
  errorMessageEn?: string;
  durationMs?: number;
}

export interface BulkDeviceExecutionResult {
  deviceId: string;
  deviceName: string;
  deviceIp: string;
  platform: string;
  status: 'success' | 'failed' | 'partial' | 'skipped';
  errorType?: string;
  errorMessageFa?: string;
  errorMessageEn?: string;
  stepsTotal: number;
  stepsCompleted: number;
  stepsDetail: BulkDeviceStepDetail[];
  rawOutput?: string;
  backupId?: string;
  backupSuccess?: boolean;
  backupPreview?: string;
  durationMs: number;
  retryCount: number;
  executedAt: number;
}

export interface BulkJobLog {
  timestamp: number;
  timeStr: string;
  level: 'info' | 'warning' | 'error' | 'success';
  messageFa: string;
  messageEn: string;
  deviceId?: string;
}

export interface BulkJobStatus {
  jobId: string;
  templateId: string;
  templateTitle: string;
  templateTitleEn: string;
  parameters: Record<string, any>;
  status: 'queued' | 'running' | 'completed' | 'cancelled' | 'failed';
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
  totalDevices: number;
  completedDevices: number;
  percentage: number;
  currentDeviceIndex: number;
  currentDeviceName: string;
  currentStepName: string;
  successCount: number;
  failedCount: number;
  partialCount: number;
  skippedCount: number;
  options: {
    timeoutSec: number;
    delayMs: number;
    autoBackup: boolean;
    saveAfterApply: boolean;
  };
  results: Record<string, BulkDeviceExecutionResult>;
  logs: BulkJobLog[];
}

// -------------------------------------------------------------
// Bulk Linux Server Configuration Interfaces
// -------------------------------------------------------------
export interface BulkServerParameter {
  name: string;
  labelFa: string;
  labelEn: string;
  type: 'string' | 'number' | 'password' | 'select' | 'textarea' | 'boolean';
  required: boolean;
  placeholder?: string;
  default?: any;
  options?: Array<{ value: string; labelFa: string; labelEn: string }>;
  info_what_fa?: string;
  info_what_en?: string;
  info_why_fa?: string;
  info_why_en?: string;
  info_example_fa?: string;
  info_example_en?: string;
}

export interface BulkServerTemplate {
  id: string;
  category: 'maintenance' | 'security' | 'network' | 'users' | 'cron' | 'storage' | 'firewall' | 'services' | 'docker' | 'custom' | string;
  title: string;
  title_en: string;
  description: string;
  description_en: string;
  icon: string;
  parameters: BulkServerParameter[];
  is_dangerous: boolean;
  confirmation_keyword: string;
  default_timeout_sec: number;
  supported_distros?: string[];
  idempotent?: boolean;
  requires_sudo?: boolean;
  info_what_fa?: string;
  info_what_en?: string;
  info_why_fa?: string;
  info_why_en?: string;
  info_example_fa?: string;
  info_example_en?: string;
}

export interface BulkServerPreviewStep {
  name: string;
  command: string;
  descriptionFa: string;
  descriptionEn: string;
  distro: string;
  requiresSudo?: boolean;
}

export interface BulkServerPreviewItem {
  serverId: string;
  serverName: string;
  serverIp: string;
  osType: string;
  osDistro: string;
  distroFamily: string;
  steps: BulkServerPreviewStep[];
  isDangerous: boolean;
  confirmationKeyword: string;
  estimatedTimeoutSec: number;
  distroMapperName?: string;
  idempotencyCheck?: string;
  rollbackCommand?: string;
}

export interface BulkServerStepDetail {
  stepIndex: number;
  stepName: string;
  command: string;
  descriptionFa: string;
  descriptionEn: string;
  status: 'running' | 'success' | 'failed' | 'skipped';
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  durationMs?: number;
  errorMessageFa?: string;
  errorMessageEn?: string;
}

export interface BulkServerExecutionResult {
  serverId: string;
  serverName: string;
  serverIp: string;
  osType: string;
  osDistro: string;
  distroFamily: string;
  status: 'success' | 'failed' | 'partial' | 'skipped';
  stepsTotal: number;
  stepsCompleted: number;
  stepsDetail: BulkServerStepDetail[];
  rawOutput?: string;
  durationMs: number;
  executedAt: number;
  errorType?: string;
  errorMessageFa?: string;
  errorMessageEn?: string;
}

export interface BulkServerJobLog {
  timestamp: number;
  timeStr: string;
  level: 'info' | 'warning' | 'error' | 'success';
  messageFa: string;
  messageEn: string;
  serverId?: string;
}

export interface BulkServerJobStatus {
  jobId: string;
  templateId: string;
  templateTitle: string;
  templateTitleEn: string;
  parameters: Record<string, any>;
  status: 'queued' | 'running' | 'completed' | 'cancelled' | 'failed';
  createdAt: number;
  startedAt?: number;
  finishedAt?: number;
  totalServers: number;
  completedServers: number;
  percentage: number;
  currentServerIndex: number;
  currentServerName: string;
  currentStepName: string;
  successCount: number;
  failedCount: number;
  skippedCount: number;
  partialCount?: number;
  options: {
    timeoutSec: number;
    delayMs: number;
    dangerConfirmation?: string;
  };
  results: Record<string, BulkServerExecutionResult>;
  logs: BulkServerJobLog[];
}

export interface BulkServerImpactAnalysis {
  actionsSummaryFa: string;
  actionsSummaryEn: string;
  affectedPaths: string[];
  createdFiles: string[];
  modifiedConfigs: string[];
  securityImplicationsFa?: string[];
  securityImplicationsEn?: string[];
}

export interface BulkServerReportServerSummary {
  serverId: string;
  serverName: string;
  serverIp: string;
  osDistro: string;
  distroFamily: string;
  status: 'success' | 'failed' | 'partial' | 'skipped';
  durationMs: number;
  error?: string;
}

export interface BulkServerExecutionReport {
  id: string;
  jobId: string;
  templateId: string;
  templateTitle: string;
  templateTitleEn: string;
  category: string;
  icon: string;
  operatorUser: string;
  createdAt: number;
  finishedAt: number;
  durationMs: number;
  status: 'completed' | 'failed' | 'cancelled' | 'partial';
  totalServers: number;
  successCount: number;
  failedCount: number;
  skippedCount: number;
  parameters: Record<string, any>;
  impactAnalysis: BulkServerImpactAnalysis;
  serverSummaries: BulkServerReportServerSummary[];
  results: Record<string, BulkServerExecutionResult>;
  logs: BulkServerJobLog[];
}

export interface RemoteServer {
  id: string;
  name: string;
  hostname?: string;
  ip: string;
  os_type: 'linux' | 'windows';
  os?: string;
  os_distro?: string;
  category: 'Infrastructure' | 'Database' | 'Kubernetes' | 'Web / App' | 'Monitoring' | 'Active Directory' | 'General' | string;
  environment: 'Production' | 'Staging' | 'Development' | 'DMZ' | string;
  tags: string[];
  role?: string;
  description?: string;
  status: 'online' | 'offline' | 'unreachable' | 'maintenance' | 'untested';
  ssh_port?: number;
  ssh_username?: string;
  ssh_user?: string;
  ssh_password?: string;
  ssh_password_set?: boolean;
  ssh_vault_item_id?: string;
  ssh_key?: string;
  default_shell?: 'bash' | 'zsh' | 'sh';
  win_protocol?: 'rdp' | 'powershell' | 'winrm' | 'ssh';
  win_port?: number;
  win_domain?: string;
  win_username?: string;
  win_user?: string;
  win_password?: string;
  win_password_set?: boolean;
  win_vault_item_id?: string;
  rdp_security?: 'any' | 'nla' | 'tls' | 'rdp';
  vnc_port?: number;
  vnc_username?: string;
  vnc_password?: string;
  prompt_password_on_connect?: boolean;
  recording_policy?: 'inherit' | 'always' | 'disabled';
  cpu_cores?: number;
  ram_gb?: number;
  disk_gb?: number;
  uptime_str?: string;
  location?: string;
  notes?: string;
  watchdogs?: LinuxServiceWatchdogRule[];
  server_type?: 'linux' | 'windows' | 'nginx' | 'apache' | 'postgresql' | 'mysql';
  installed_web_servers?: ('apache' | 'nginx' | string)[];
  installed_databases?: ('postgresql' | 'mysql' | string)[];
  has_apache?: boolean;
  has_nginx?: boolean;
  has_postgresql?: boolean;
  has_mysql?: boolean;
  web_http_port?: number;
  web_https_port?: number;
  postgres_port?: number;
  postgres_user?: string;
  postgres_password?: string;
  postgres_password_set?: boolean;
  postgres_database?: string;
  db_vault_item_id?: string;
  mysql_port?: number;
  mysql_user?: string;
  mysql_password?: string;
  mysql_password_set?: boolean;
  mysql_database?: string;
  created_at?: string;
  updated_at?: string;
}

export type PostgresConnectionStatus =
  | 'connected'
  | 'connection_failed'
  | 'authentication_failed'
  | 'connection_refused'
  | 'timeout'
  | 'permission_denied'
  | 'database_unavailable'
  | 'unknown_error';

export type MysqlConnectionStatus =
  | 'connected'
  | 'connection_failed'
  | 'authentication_failed'
  | 'connection_refused'
  | 'timeout'
  | 'access_denied'
  | 'database_unavailable'
  | 'unknown_error';

export interface MysqlConnectionTestResult {
  success: boolean;
  status: MysqlConnectionStatus;
  message: string;
  messageFa?: string;
  serverAddress: string;
  port: number;
  username: string;
  database?: string;
  version?: string;
  latencyMs?: number;
  testedAt: string;
  errorDetail?: string;
}

export interface MysqlAutoFixResult {
  success: boolean;
  message: string;
  messageFa: string;
  logs: string[];
  configUpdated?: string;
  firewallResult?: string;
  connectionTest?: MysqlConnectionTestResult;
  noSshCredentials?: boolean;
}

export interface MysqlUserPrivilegesAuditResult {
  success: boolean;
  message: string;
  messageFa: string;
  userExists: boolean;
  username: string;
  userHosts: string[];
  hasRemoteHost: boolean;
  targetDatabase: string;
  targetDbExists: boolean;
  hasDbPrivileges: boolean;
  grants: string[];
  recommendedGrantSql: string;
  noSshCredentials?: boolean;
}

export interface MysqlAutoGrantResult {
  success: boolean;
  message: string;
  messageFa: string;
  executedSql: string;
  connectionTest?: MysqlConnectionTestResult;
  noSshCredentials?: boolean;
}

export interface MysqlOverview {
  serverAddress: string;
  port: number;
  connectedUser: string;
  connectedDatabase: string;
  version: string;
  versionComment: string;
  serverVersion?: string;
  timezone?: string;
  characterSet?: string;
  collation?: string;
  uptimeSeconds: number;
  uptimePretty: string;
  threadsConnected: number;
  threadsRunning: number;
  maxConnections: number;
  totalQueries: number;
  slowQueries: number;
  openTables: number;
  bufferPoolSize: string;
  fetchedAt: string;
}

export interface MysqlDatabaseItem {
  name: string;
  defaultCollation: string;
  defaultCharacterSet?: string;
  tableCount: number;
  sizeBytes: number;
  sizePretty: string;
  isSystem?: boolean;
}

export interface MysqlDatabaseTableSummary {
  name: string;
  type: string;
  engine?: string;
  collation?: string;
  approxRows: number;
  dataLengthBytes: number;
  dataLengthPretty: string;
  indexLengthBytes: number;
  indexLengthPretty: string;
  totalSizeBytes: number;
  totalSizePretty: string;
  createTime?: string;
  updateTime?: string;
  comment?: string;
}

export interface MysqlViewSummary {
  name: string;
  definition?: string;
  checkOption?: string;
  isUpdatable?: boolean;
  securityType?: string;
  createTime?: string;
  comment?: string;
}

export interface MysqlRoutineSummary {
  name: string;
  type: 'PROCEDURE' | 'FUNCTION';
  returnType?: string;
  body?: string;
  definition?: string;
  isDeterministic?: boolean;
  sqlDataAccess?: string;
  securityType?: string;
  definer?: string;
  created?: string;
  lastAltered?: string;
  comment?: string;
}

export interface MysqlTriggerSummary {
  name: string;
  event: string;
  tableName: string;
  timing: string;
  statement?: string;
  actionOrientation?: string;
  definer?: string;
  created?: string;
}

export interface MysqlEventSummary {
  name: string;
  type: string;
  status: string;
  timeZone?: string;
  executeAt?: string;
  intervalValue?: string;
  intervalField?: string;
  starts?: string;
  ends?: string;
  definition?: string;
  definer?: string;
  created?: string;
  lastAltered?: string;
  onCompletion?: string;
  comment?: string;
}

export interface MysqlSequenceSummary {
  name: string;
  startValue?: number | string;
  minimumValue?: number | string;
  maximumValue?: number | string;
  increment?: number | string;
  cycleOption?: boolean;
}

export interface MysqlDatabaseObjects {
  database: string;
  tablesCount: number;
  viewsCount: number;
  proceduresCount: number;
  functionsCount: number;
  triggersCount: number;
  eventsCount: number;
  sequencesCount: number;
  tables: MysqlDatabaseTableSummary[];
  views: MysqlViewSummary[];
  procedures: MysqlRoutineSummary[];
  functions: MysqlRoutineSummary[];
  triggers: MysqlTriggerSummary[];
  events: MysqlEventSummary[];
  sequences: MysqlSequenceSummary[];
}

// ==========================================
// Phase 5: MySQL Table Structure & Data Viewer Types
// ==========================================

export interface MysqlColumnStructure {
  name: string;
  ordinalPosition: number;
  dataType: string;
  columnType: string;
  isNullable: boolean;
  columnDefault: string | null;
  columnKey: string;
  isPrimaryKey: boolean;
  isUniqueKey: boolean;
  isIndexed: boolean;
  extra: string;
  collation: string | null;
  comment: string | null;
}

export interface MysqlIndexColumnDetail {
  name: string;
  seqInIndex: number;
  collation?: string;
  subPart?: number | null;
  nullable?: string;
}

export interface MysqlIndexDetail {
  name: string;
  isUnique: boolean;
  isPrimary: boolean;
  indexType: string;
  columns: MysqlIndexColumnDetail[];
  cardinality: number | null;
  comment: string | null;
}

export interface MysqlForeignKeyConstraint {
  name: string;
  column: string;
  referencedSchema: string;
  referencedTable: string;
  referencedColumn: string;
  updateRule: string;
  deleteRule: string;
}

export interface MysqlTableMetadataStats {
  engine: string;
  version: number | null;
  rowFormat: string | null;
  approxRows: number;
  avgRowLength: number;
  dataLengthBytes: number;
  dataLengthPretty: string;
  indexLengthBytes: number;
  indexLengthPretty: string;
  totalSizeBytes: number;
  totalSizePretty: string;
  dataFreeBytes: number;
  dataFreePretty: string;
  autoIncrementNext: number | null;
  createTime: string | null;
  updateTime: string | null;
  checkTime: string | null;
  collation: string | null;
  comment: string | null;
}

export interface MysqlTableStructure {
  databaseName: string;
  tableName: string;
  metadata: MysqlTableMetadataStats;
  columns: MysqlColumnStructure[];
  indexes: MysqlIndexDetail[];
  foreignKeys: MysqlForeignKeyConstraint[];
  primaryKeyColumns: string[];
  createTableSql: string;
  fetchedAt: string;
}

export type MysqlFilterOperator =
  | 'eq'
  | 'neq'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'isNull'
  | 'isNotNull';

export interface MysqlTableDataFilter {
  column: string;
  operator: MysqlFilterOperator;
  value?: string;
}

export interface MysqlTableDataRequest {
  database: string;
  table: string;
  page?: number;
  pageSize?: number;
  sortColumn?: string;
  sortDirection?: 'ASC' | 'DESC';
  search?: string;
  filters?: MysqlTableDataFilter[];
}

export interface MysqlTableDataColumnInfo {
  name: string;
  dataType: string;
  columnType: string;
  isPrimaryKey: boolean;
}

export interface MysqlTableDataResult {
  databaseName: string;
  tableName: string;
  columns: MysqlTableDataColumnInfo[];
  rows: Record<string, any>[];
  totalRows: number;
  page: number;
  pageSize: number;
  totalPages: number;
  executionTimeMs: number;
  fetchedAt: string;
}

// Phase 7: MySQL Table Data Editing Types
export interface MysqlRowColumnValue {
  value: any;
  isNull?: boolean;
  isDefault?: boolean;
}

export interface MysqlRowInsertRequest {
  database: string;
  table: string;
  values: Record<string, MysqlRowColumnValue>;
  port?: number;
  user?: string;
  password?: string;
}

export interface MysqlRowUpdateRequest {
  database: string;
  table: string;
  primaryKeyValues?: Record<string, any>;
  originalRow?: Record<string, any>;
  updatedValues: Record<string, MysqlRowColumnValue>;
  port?: number;
  user?: string;
  password?: string;
}

export interface MysqlRowDeleteRequest {
  database: string;
  table: string;
  primaryKeyValues?: Record<string, any>;
  originalRow?: Record<string, any>;
  port?: number;
  user?: string;
  password?: string;
}

export interface MysqlRowMutationResult {
  success: boolean;
  operation: 'insert' | 'update' | 'delete';
  affectedRows: number;
  insertId?: number | string;
  data?: Record<string, any>;
  executionTimeMs?: number;
  message?: string;
  messageFa?: string;
  error?: string;
  errorFa?: string;
}

export interface MysqlDatabaseDetails {
  name: string;
  defaultCollation: string;
  defaultCharacterSet: string;
  tableCount: number;
  viewsCount: number;
  proceduresCount: number;
  functionsCount: number;
  triggersCount: number;
  eventsCount: number;
  sequencesCount: number;
  sizeBytes: number;
  sizePretty: string;
  isSystem: boolean;
  tables: MysqlDatabaseTableSummary[];
  views: MysqlViewSummary[];
  procedures: MysqlRoutineSummary[];
  functions: MysqlRoutineSummary[];
  triggers: MysqlTriggerSummary[];
  events: MysqlEventSummary[];
  sequences: MysqlSequenceSummary[];
}

export interface MysqlUserItem {
  user: string;
  host: string;
  plugin?: string;
  accountLocked?: boolean;
  passwordExpired?: boolean;
  passwordLastChanged?: string | null;
  passwordLifetime?: number | null;
  maxQuestions?: number;
  maxUpdates?: number;
  maxConnections?: number;
  maxUserConnections?: number;
  sslType?: string;
  isSuperuser?: boolean;
}

export interface MysqlUserCreateRequest {
  user: string;
  host?: string;
  password?: string;
  plugin?: 'caching_sha2_password' | 'mysql_native_password' | 'sha256_password';
  accountLocked?: boolean;
  passwordExpirePolicy?: 'default' | 'never' | 'immediate' | 'interval';
  passwordExpireIntervalDays?: number;
  maxQuestions?: number;
  maxUpdates?: number;
  maxConnections?: number;
  maxUserConnections?: number;
  sslType?: 'NONE' | 'SSL' | 'X509';
}

export interface MysqlUserUpdateRequest {
  user: string;
  host: string;
  accountLocked?: boolean;
  passwordExpirePolicy?: 'default' | 'never' | 'immediate' | 'interval';
  passwordExpireIntervalDays?: number;
  maxQuestions?: number;
  maxUpdates?: number;
  maxConnections?: number;
  maxUserConnections?: number;
  sslType?: 'NONE' | 'SSL' | 'X509';
}

export interface MysqlUserPasswordChangeRequest {
  user: string;
  host: string;
  password: string;
  plugin?: string;
}

export interface MysqlUserLockRequest {
  user: string;
  host: string;
  lock: boolean;
}

export interface MysqlUserExpirePasswordRequest {
  user: string;
  host: string;
  policy: 'immediate' | 'never' | 'default' | 'interval';
  intervalDays?: number;
}

export interface MysqlUserDropRequest {
  user: string;
  host: string;
  ifExists?: boolean;
}

// ==========================================
// Phase 11: MySQL Privileges & Grants
// ==========================================

export type MysqlPrivilegeScope = 'global' | 'database' | 'table' | 'column' | 'routine';
export type MysqlRoutineType = 'PROCEDURE' | 'FUNCTION';

export interface MysqlApplicablePrivilege {
  name: string;
  descriptionEn: string;
  descriptionFa: string;
  category: 'data' | 'structure' | 'admin' | 'routine';
}

export interface MysqlUserGrant {
  rawGrant: string;
  scope: MysqlPrivilegeScope;
  database?: string;
  table?: string;
  routineType?: MysqlRoutineType;
  routineName?: string;
  columnName?: string;
  privileges: string[];
  withGrantOption: boolean;
}

export interface MysqlUserGrantsResponse {
  success: boolean;
  user: string;
  host: string;
  grants: MysqlUserGrant[];
  rawGrants: string[];
  error?: string;
  errorFa?: string;
}

export interface MysqlAccountGrantsEntry {
  user: string;
  host: string;
  isSuperuser?: boolean;
  hasGrantOption?: boolean;
  privileges: Record<string, boolean>;
}

export interface MysqlPermissionsMatrixResponse {
  success: boolean;
  scope: MysqlPrivilegeScope;
  database?: string;
  table?: string;
  column?: string;
  routineType?: MysqlRoutineType;
  routineName?: string;
  applicablePrivileges: MysqlApplicablePrivilege[];
  accounts: MysqlAccountGrantsEntry[];
  error?: string;
  errorFa?: string;
}

export interface MysqlPermissionDelta {
  user: string;
  host: string;
  privilege: string;
  action: 'grant' | 'revoke';
  withGrantOption?: boolean;
}

export interface MysqlApplyPermissionsRequest {
  scope: MysqlPrivilegeScope;
  database?: string;
  table?: string;
  column?: string;
  routineType?: MysqlRoutineType;
  routineName?: string;
  deltas: MysqlPermissionDelta[];
}

export interface MysqlApplyPermissionsResult {
  success: boolean;
  executedStatements: string[];
  failedStatements?: string[];
  appliedCount: number;
  message: string;
  messageFa: string;
  error?: string;
  errorFa?: string;
}

// ==========================================
// Phase 12: MySQL Processlist & Query Cancellation
// ==========================================

export type MysqlKillType = 'query' | 'connection';

export interface MysqlProcessItem {
  id: number;
  user: string;
  host: string;
  db: string | null;
  command: string;
  time: number;
  state: string | null;
  info: string | null;
  isCurrentConnection?: boolean;
}

export interface MysqlProcesslistResponse {
  success: boolean;
  processes: MysqlProcessItem[];
  currentConnectionId?: number;
  summary: {
    total: number;
    activeQueries: number;
    sleeping: number;
    locked: number;
    maxDurationSeconds: number;
  };
  error?: string;
  errorFa?: string;
}

export interface MysqlKillProcessRequest {
  processId: number;
  type?: MysqlKillType;
}

export interface MysqlKillProcessResult {
  success: boolean;
  processId: number;
  type: MysqlKillType;
  message: string;
  messageFa: string;
  error?: string;
  errorFa?: string;
}

// ==========================================
// Phase 13: MySQL Table, Index & Constraint Management
// ==========================================

export type MysqlColumnDataType =
  | 'INT'
  | 'BIGINT'
  | 'TINYINT'
  | 'SMALLINT'
  | 'MEDIUMINT'
  | 'DECIMAL'
  | 'FLOAT'
  | 'DOUBLE'
  | 'VARCHAR'
  | 'CHAR'
  | 'TEXT'
  | 'MEDIUMTEXT'
  | 'LONGTEXT'
  | 'DATE'
  | 'TIME'
  | 'DATETIME'
  | 'TIMESTAMP'
  | 'YEAR'
  | 'JSON'
  | 'BOOLEAN'
  | 'ENUM'
  | 'SET'
  | 'BLOB'
  | 'LONGBLOB';

export interface MysqlTableColumnDefinition {
  name: string;
  dataType: string;
  length?: string;
  unsigned?: boolean;
  nullable: boolean;
  defaultValue?: string;
  isDefaultNull?: boolean;
  isDefaultCurrentTimestamp?: boolean;
  autoIncrement?: boolean;
  primaryKey?: boolean;
  unique?: boolean;
  comment?: string;
  charset?: string;
  collation?: string;
  position?: 'FIRST' | 'AFTER';
  afterColumn?: string;
}

export interface MysqlCreateTableRequest {
  database: string;
  tableName: string;
  engine?: string;
  charset?: string;
  collation?: string;
  comment?: string;
  columns: MysqlTableColumnDefinition[];
}

export interface MysqlRenameTableRequest {
  database: string;
  oldTableName: string;
  newTableName: string;
}

export interface MysqlAlterTableOptionsRequest {
  database: string;
  tableName: string;
  engine?: string;
  charset?: string;
  collation?: string;
  comment?: string;
  autoIncrement?: number;
}

export interface MysqlDropTableRequest {
  database: string;
  tableName: string;
  ifExists?: boolean;
  cascade?: boolean;
}

export interface MysqlTruncateTableRequest {
  database: string;
  tableName: string;
}

export interface MysqlAddColumnRequest {
  database: string;
  tableName: string;
  column: MysqlTableColumnDefinition;
}

export interface MysqlModifyColumnRequest {
  database: string;
  tableName: string;
  column: MysqlTableColumnDefinition;
}

export interface MysqlRenameColumnRequest {
  database: string;
  tableName: string;
  oldColumnName: string;
  newColumnName: string;
  columnDefinition?: MysqlTableColumnDefinition;
}

export interface MysqlDropColumnRequest {
  database: string;
  tableName: string;
  columnName: string;
}

export interface MysqlIndexColumnSpec {
  name: string;
  length?: number;
  order?: 'ASC' | 'DESC';
}

export interface MysqlCreateIndexRequest {
  database: string;
  tableName: string;
  indexName: string;
  indexType: 'INDEX' | 'UNIQUE' | 'FULLTEXT' | 'SPATIAL';
  indexMethod?: 'BTREE' | 'HASH';
  columns: MysqlIndexColumnSpec[];
  comment?: string;
}

export interface MysqlDropIndexRequest {
  database: string;
  tableName: string;
  indexName: string;
}

export interface MysqlAddForeignKeyRequest {
  database: string;
  tableName: string;
  constraintName: string;
  column: string;
  referencedSchema?: string;
  referencedTable: string;
  referencedColumn: string;
  onUpdate?: 'CASCADE' | 'SET NULL' | 'RESTRICT' | 'NO ACTION';
  onDelete?: 'CASCADE' | 'SET NULL' | 'RESTRICT' | 'NO ACTION';
}

export interface MysqlDropForeignKeyRequest {
  database: string;
  tableName: string;
  constraintName: string;
}

export interface MysqlManagePrimaryKeyRequest {
  database: string;
  tableName: string;
  action: 'add' | 'drop';
  columns?: string[];
}

export interface MysqlDdlOperationResult {
  success: boolean;
  executedSql: string;
  executionTimeMs: number;
  message: string;
  messageFa: string;
  affectedRows?: number;
  error?: string;
  errorFa?: string;
}

// ==========================================
// Phase 14: MySQL Views, Stored Procedures, Functions, Triggers & Events
// ==========================================

export interface MysqlCreateViewRequest {
  database: string;
  viewName: string;
  query: string;
  orReplace?: boolean;
  checkOption?: 'NONE' | 'CASCADED' | 'LOCAL';
  securityType?: 'DEFINER' | 'INVOKER';
}

export interface MysqlDropViewRequest {
  database: string;
  viewName: string;
  ifExists?: boolean;
}

export interface MysqlRoutineParameter {
  mode?: 'IN' | 'OUT' | 'INOUT';
  name: string;
  dataType: string;
  length?: string;
}

export interface MysqlCreateProcedureRequest {
  database: string;
  procedureName: string;
  parameters: MysqlRoutineParameter[];
  body: string;
  deterministic?: boolean;
  securityType?: 'DEFINER' | 'INVOKER';
  comment?: string;
  orReplace?: boolean;
}

export interface MysqlDropProcedureRequest {
  database: string;
  procedureName: string;
  ifExists?: boolean;
}

export interface MysqlExecuteProcedureRequest {
  database: string;
  procedureName: string;
  parameters: Array<{ name: string; value: any; mode?: string }>;
}

export interface MysqlExecuteProcedureResult {
  success: boolean;
  database: string;
  procedureName: string;
  resultSets: Array<{
    columns: string[];
    rows: Record<string, any>[];
  }>;
  outputParameters?: Record<string, any>;
  executionTimeMs: number;
  message: string;
  messageFa: string;
  error?: string;
  errorFa?: string;
}

export interface MysqlCreateFunctionRequest {
  database: string;
  functionName: string;
  parameters: MysqlRoutineParameter[];
  returnType: string;
  body: string;
  deterministic?: boolean;
  securityType?: 'DEFINER' | 'INVOKER';
  comment?: string;
  orReplace?: boolean;
}

export interface MysqlDropFunctionRequest {
  database: string;
  functionName: string;
  ifExists?: boolean;
}

export interface MysqlCreateTriggerRequest {
  database: string;
  triggerName: string;
  tableName: string;
  timing: 'BEFORE' | 'AFTER';
  event: 'INSERT' | 'UPDATE' | 'DELETE';
  statement: string;
  definer?: string;
}

export interface MysqlDropTriggerRequest {
  database: string;
  triggerName: string;
  ifExists?: boolean;
}

export interface MysqlEventSchedulerStatus {
  enabled: boolean;
  rawStatus: string;
}

export interface MysqlSetEventSchedulerRequest {
  enabled: boolean;
}

export interface MysqlCreateEventRequest {
  database: string;
  eventName: string;
  scheduleType: 'AT' | 'EVERY';
  executeAt?: string;
  intervalValue?: number;
  intervalField?: 'YEAR' | 'QUARTER' | 'MONTH' | 'DAY' | 'HOUR' | 'MINUTE' | 'WEEK' | 'SECOND';
  startsAt?: string;
  endsAt?: string;
  onCompletion?: 'PRESERVE' | 'NOT PRESERVE';
  status?: 'ENABLE' | 'DISABLE' | 'DISABLE ON SLAVE';
  statement: string;
  comment?: string;
}

export interface MysqlAlterEventStatusRequest {
  database: string;
  eventName: string;
  status: 'ENABLE' | 'DISABLE';
}

export interface MysqlDropEventRequest {
  database: string;
  eventName: string;
  ifExists?: boolean;
}

// ==========================================
// Phase 15: MySQL Backup, Dump & Export Suite
// ==========================================

export type MysqlExportFormat = 'sql' | 'json' | 'csv';
export type MysqlExportScope = 'all' | 'structure_only' | 'data_only';

export interface MysqlDumpOptions {
  database: string;
  format?: MysqlExportFormat;
  scope?: MysqlExportScope;
  selectedTables?: string[];
  includeDropTable?: boolean;
  includeCreateDb?: boolean;
  disableForeignKeyChecks?: boolean;
  includeViews?: boolean;
  includeRoutines?: boolean;
  includeTriggers?: boolean;
  includeEvents?: boolean;
  maxRowsPerTable?: number;
  insertBatchSize?: number;
}

export interface MysqlDumpResult {
  success: boolean;
  database: string;
  format: MysqlExportFormat;
  scope: MysqlExportScope;
  tablesCount: number;
  totalRowsExported: number;
  totalBytes: number;
  content: string;
  filename: string;
  executionTimeMs: number;
  message: string;
  messageFa: string;
  error?: string;
  errorFa?: string;
}

export interface MysqlVariableItem {
  name: string;
  value: string;
}

// ==========================================
// Phase 16: MySQL Client Authentication, Network Host Access & my.cnf Configuration Suite
// ==========================================

export interface MysqlCnfBackupItem {
  fileName: string;
  filePath: string;
  timestamp: string;
  fileSizeBytes: number;
}

export interface MysqlCnfFileMetadata {
  filePath: string;
  exists: boolean;
  fileSizeBytes: number;
  lineCount: number;
  lastModified: string;
  readable: boolean;
  writable: boolean;
  detectedEngine: 'mysql' | 'mariadb';
  backups: MysqlCnfBackupItem[];
}

export interface MysqlCnfParameter {
  key: string;
  value: string;
  section: string;
  comment?: string;
  isCommented?: boolean;
  category: 'networking' | 'security' | 'performance' | 'logging' | 'general';
  descriptionEn?: string;
  descriptionFa?: string;
}

export type MysqlHostAccessScope = 'localhost' | 'subnet' | 'wildcard' | 'named_host';
export type MysqlRiskLevel = 'safe' | 'warning' | 'critical';

export interface MysqlClientHostAccessRule {
  user: string;
  host: string;
  plugin: string;
  sslType: string;
  accountLocked: boolean;
  passwordExpired: boolean;
  hasEmptyPassword?: boolean;
  accessScope: MysqlHostAccessScope;
  riskLevel: MysqlRiskLevel;
  riskReasonEn?: string;
  riskReasonFa?: string;
}

export interface MysqlClientAuthConfigData {
  metadata: MysqlCnfFileMetadata;
  parameters: MysqlCnfParameter[];
  hostRules: MysqlClientHostAccessRule[];
  rawContent: string;
  activeBindAddress: string;
  activePort: number;
  activeRequireSecureTransport: boolean;
  activeSkipNameResolve: boolean;
  activeMaxConnections: number;
  activeDefaultAuthPlugin: string;
  activeSslStatus: string;
}

export interface MysqlClientAuthSaveRequest {
  parameters?: MysqlCnfParameter[];
  rawContent?: string;
  createBackup?: boolean;
  reloadService?: boolean;
  flushPrivileges?: boolean;
  sessionPassword?: string;
}

export interface MysqlClientAuthSaveResult {
  success: boolean;
  backupCreated: boolean;
  backupFileName?: string;
  diffText: string;
  reloaded: boolean;
  syntaxValid: boolean;
  message: string;
  messageFa: string;
  error?: string;
  errorFa?: string;
}

export interface MysqlHostRuleUpdateRequest {
  user: string;
  oldHost: string;
  newHost: string;
  requireSsl?: boolean;
  accountLocked?: boolean;
  sessionPassword?: string;
}

export interface MysqlDynamicVariableUpdateRequest {
  name: string;
  value: string;
  persist?: boolean;
  sessionPassword?: string;
}

// ==========================================
// Phase 17: MySQL Advanced Database & Configuration Backup & Restore Management Suite
// ==========================================

export type MysqlBackupCategory = 'database' | 'table' | 'configuration';
export type MysqlBackupFileFormat = 'sql' | 'json' | 'csv' | 'dump' | 'gz';
export type MysqlBackupRestoreMode = 'full' | 'structure_only' | 'data_only';

export interface MysqlBackupItem {
  id: string;
  filename: string;
  category: MysqlBackupCategory;
  database?: string;
  sizeBytes: number;
  sizePretty: string;
  mode?: MysqlBackupRestoreMode;
  format: MysqlBackupFileFormat;
  createdAt: string;
  tablesCount?: number;
  tables?: string[];
  engineUsed: 'native_mysqldump' | 'logical_sql_dumper' | 'config_snapshot';
  downloadUrl?: string;
  description?: string;
  descriptionFa?: string;
}

export interface MysqlCreateBackupRequest {
  category?: MysqlBackupCategory;
  database?: string;
  mode?: MysqlBackupRestoreMode;
  format?: MysqlBackupFileFormat;
  tables?: string[];
  includeDropTable?: boolean;
  includeCreateDb?: boolean;
  disableForeignKeyChecks?: boolean;
  includeViews?: boolean;
  includeRoutines?: boolean;
  includeTriggers?: boolean;
  includeEvents?: boolean;
  maxRowsPerTable?: number;
  insertBatchSize?: number;
  customFilename?: string;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface MysqlCreateBackupResult {
  success: boolean;
  backup?: MysqlBackupItem;
  message: string;
  messageFa: string;
  error?: string;
  errorFa?: string;
  durationMs?: number;
  sqlDumpPreview?: string;
}

export interface MysqlValidateRestoreRequest {
  filename?: string;
  sqlContent?: string;
  targetDatabase?: string;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface MysqlValidateRestoreResult {
  valid: boolean;
  backupItem?: MysqlBackupItem;
  targetDatabase: string;
  databaseExists: boolean;
  targetHasExistingData: boolean;
  existingTablesCount: number;
  existingTablesSample: string[];
  tableCollisions: string[];
  statementsCount: number;
  detectedOperations: {
    createTable: number;
    dropTable: number;
    alterTable: number;
    insert: number;
    update: number;
    delete: number;
    other: number;
  };
  warning?: string;
  warningFa?: string;
  requiresExplicitConfirmation: boolean;
  error?: string;
  errorFa?: string;
}

export interface MysqlRestoreBackupRequest {
  targetDatabase: string;
  filename?: string;
  sqlContent?: string;
  createDatabaseIfNotExists?: boolean;
  disableForeignKeyChecks?: boolean;
  disableUniqueChecks?: boolean;
  singleTransaction?: boolean;
  continueOnError?: boolean;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface MysqlRestoreBackupResult {
  success: boolean;
  message: string;
  messageFa: string;
  executedStatementsCount: number;
  affectedRowsCount: number;
  durationMs: number;
  warningsCount: number;
  warnings?: string[];
  errorsCount: number;
  errors?: string[];
  error?: string;
  errorFa?: string;
  outputLog?: string;
}

export interface MysqlBackupPreviewResult {
  success: boolean;
  filename: string;
  content: string;
  totalLines: number;
  isTruncated: boolean;
  sizeBytes: number;
  category: MysqlBackupCategory;
  format: MysqlBackupFileFormat;
  error?: string;
  errorFa?: string;
}

// ==========================================
// Phase 18: MySQL Database Maintenance & Optimization (OPTIMIZE, ANALYZE, CHECK, REPAIR)
// ==========================================

export type MysqlMaintenanceAction = 'optimize' | 'analyze' | 'check' | 'repair' | 'rebuild_index';
export type MysqlMaintenanceScope = 'table' | 'database' | 'selected_tables';
export type MysqlCheckOption = 'DEFAULT' | 'QUICK' | 'FAST' | 'MEDIUM' | 'EXTENDED' | 'CHANGED';
export type MysqlRepairOption = 'DEFAULT' | 'QUICK' | 'EXTENDED' | 'USE_FRM';

export interface MysqlMaintenanceLockWarning {
  level: 'none' | 'low' | 'moderate' | 'heavy' | 'exclusive';
  lockName: string;
  blocksReads: boolean;
  blocksWrites: boolean;
  tempSpaceRequired: boolean;
  estimatedTempSpace?: string;
  description: string;
  descriptionFa: string;
}

export interface MysqlMaintenanceRequest {
  action: MysqlMaintenanceAction;
  scope: MysqlMaintenanceScope;
  database: string;
  table?: string;
  selectedTables?: string[];
  // Options
  noWriteToBinlog?: boolean;
  checkOption?: MysqlCheckOption;
  repairOption?: MysqlRepairOption;
  rebuildEngine?: boolean;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface MysqlTableMaintenanceRowResult {
  table: string;
  op: string;
  msgType: 'status' | 'info' | 'note' | 'warning' | 'error';
  msgText: string;
}

export interface MysqlMaintenanceResult {
  success: boolean;
  action: MysqlMaintenanceAction;
  scope: MysqlMaintenanceScope;
  targetDescription: string;
  executedCommand: string;
  durationMs: number;
  message: string;
  messageFa: string;
  tableResults?: MysqlTableMaintenanceRowResult[];
  lockWarning?: MysqlMaintenanceLockWarning;
  outputLogs?: string[];
  error?: string;
  errorFa?: string;
}

export interface MysqlTableBloatMetric {
  database: string;
  tableName: string;
  engine: string;
  rowFormat: string;
  tableRows: number;
  dataSizeBytes: number;
  dataSizePretty: string;
  indexSizeBytes: number;
  indexSizePretty: string;
  dataFreeBytes: number;
  dataFreePretty: string;
  totalSizeBytes: number;
  totalSizePretty: string;
  fragmentationRatio: number;
  bloatSeverity: 'healthy' | 'moderate' | 'high' | 'critical';
  optimizeRecommended: boolean;
  analyzeRecommended: boolean;
  checkRecommended: boolean;
  collation?: string;
  createTime?: string;
  updateTime?: string;
  checkTime?: string;
}

export interface MysqlActiveMaintenanceProgress {
  id: number;
  user: string;
  host: string;
  db: string;
  command: string;
  timeSeconds: number;
  state: string;
  info: string;
  stageProgress?: string;
}

export type MysqlSqlClassificationType =
  | 'read_only'
  | 'write'
  | 'ddl'
  | 'administrative'
  | 'destructive';

export type MysqlSqlRiskLevel =
  | 'safe'
  | 'low'
  | 'moderate'
  | 'high'
  | 'critical';

export interface MysqlSqlStatementAnalysis {
  sql: string;
  command: string;
  type: MysqlSqlClassificationType;
  riskLevel: MysqlSqlRiskLevel;
  isDestructive: boolean;
  targetObject?: string;
  reasons: string[];
  reasonsFa: string[];
}

export interface MysqlSqlQuerySafetyReport {
  overallType: MysqlSqlClassificationType;
  overallRiskLevel: MysqlSqlRiskLevel;
  isDestructive: boolean;
  requiresConfirmation: boolean;
  statementCount: number;
  destructiveReasons: string[];
  destructiveReasonsFa: string[];
  statements: MysqlSqlStatementAnalysis[];
}

export interface MysqlQueryResult {
  success: boolean;
  columns?: string[];
  rows?: any[];
  rowCount?: number;
  affectedRows?: number;
  durationMs?: number;
  error?: string;
  errorFa?: string;
  requiresConfirmation?: boolean;
  safetyReport?: MysqlSqlQuerySafetyReport;
}

export interface MysqlQueryTab {
  id: string;
  title: string;
  query: string;
  database?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MysqlQueryHistoryItem {
  id: string;
  query: string;
  database?: string;
  success: boolean;
  durationMs?: number;
  rowCount?: number;
  affectedRows?: number;
  error?: string;
  timestamp: number;
  classificationType?: MysqlSqlClassificationType;
  riskLevel?: MysqlSqlRiskLevel;
  requiresConfirmation?: boolean;
}

// ==========================================
// Phase 19: MySQL Replication & High Availability
// ==========================================
export type MysqlReplicationRole = 'standalone' | 'source' | 'replica' | 'dual' | 'group_replication';

export interface MysqlReplicationChannelStatus {
  channelName: string;
  sourceHost: string;
  sourcePort: number;
  sourceUser: string;
  slaveIoRunning: 'Yes' | 'No' | 'Connecting' | string;
  slaveSqlRunning: 'Yes' | 'No' | string;
  lastIoError?: string;
  lastIoErrno?: number;
  lastSqlError?: string;
  lastSqlErrno?: number;
  secondsBehindMaster: number | null;
  masterLogFile?: string;
  readMasterLogPos?: number;
  relayLogFile?: string;
  relayLogPos?: number;
  relaySourceLogFile?: string;
  execMasterLogPos?: number;
  autoPosition?: boolean;
  retrievedGtidSet?: string;
  executedGtidSet?: string;
  sqlDelay?: number;
  sqlRemainingDelay?: number;
  slaveIoState?: string;
  masterServerId?: number;
  masterUuid?: string;
  usingGtid?: string;
  masterSslAllowed?: boolean;
  replicateDoDb?: string;
  replicateIgnoreDb?: string;
}

export interface MysqlConnectedReplica {
  serverId: number;
  host: string;
  port: number;
  user?: string;
  uuid?: string;
  threadId?: number;
  command?: string;
  timeSeconds?: number;
  state?: string;
}

export interface MysqlBinaryLogFile {
  fileName: string;
  fileSizeBytes: number;
  formattedSize: string;
  isCurrent: boolean;
}

export interface MysqlGroupReplicationInfo {
  enabled: boolean;
  groupName?: string;
  localAddress?: string;
  groupSeeds?: string;
  singlePrimaryMode?: boolean;
  memberRole?: 'PRIMARY' | 'SECONDARY' | string;
  memberState?: 'ONLINE' | 'RECOVERING' | 'OFFLINE' | 'ERROR' | string;
  membersCount?: number;
}

export interface MysqlSemiSyncInfo {
  masterEnabled: boolean;
  masterStatus?: boolean;
  slaveEnabled: boolean;
  slaveStatus?: boolean;
  timeoutMs?: number;
}

export interface MysqlReplicationOverview {
  role: MysqlReplicationRole;
  serverId: number;
  serverUuid?: string;
  isReadOnly: boolean;
  isSuperReadOnly: boolean;
  binlogEnabled: boolean;
  binlogFormat?: 'ROW' | 'STATEMENT' | 'MIXED' | string;
  currentBinlogFile?: string;
  currentBinlogPos?: number;
  gtidMode?: string;
  enforceGtidConsistency?: string;
  executedGtidSet?: string;
  channels: MysqlReplicationChannelStatus[];
  connectedReplicas: MysqlConnectedReplica[];
  binaryLogs: MysqlBinaryLogFile[];
  totalBinlogSizeBytes: number;
  formattedTotalBinlogSize: string;
  groupReplication: MysqlGroupReplicationInfo;
  semiSync: MysqlSemiSyncInfo;
  serverVersion: string;
  isMariaDb: boolean;
  collectedAt: number;
}

export type MysqlReplicationActionType =
  | 'start_replica'
  | 'stop_replica'
  | 'reset_replica'
  | 'reset_master'
  | 'purge_binlogs_to'
  | 'purge_binlogs_before'
  | 'set_read_only'
  | 'set_read_write';

export interface MysqlReplicationActionRequest {
  action: MysqlReplicationActionType;
  channelName?: string;
  purgeTarget?: string; // filename or datetime string
  resetAll?: boolean; // for RESET SLAVE/REPLICA ALL
}

export interface MysqlReplicationActionResult {
  success: boolean;
  message: string;
  messageFa: string;
  executedSql?: string;
}

// ==========================================
// Phase 20: MySQL Security Audit & Safety Hardening
// ==========================================
export type MysqlSecurityRiskLevel = 'critical' | 'high' | 'medium' | 'low' | 'good';
export type MysqlSecurityCategory =
  | 'authentication'
  | 'privileges'
  | 'network_ssl'
  | 'logging_audit'
  | 'data_protection'
  | 'engine_hardening';

export interface MysqlSecurityCheckDetail {
  label: string;
  labelFa: string;
  value: string;
  isWarning?: boolean;
}

export interface MysqlSecurityCheckItem {
  id: string;
  category: MysqlSecurityCategory;
  title: string;
  titleFa: string;
  description: string;
  descriptionFa: string;
  riskLevel: MysqlSecurityRiskLevel;
  status: 'passed' | 'warning' | 'failed' | 'info';
  currentValue: string;
  recommendedValue: string;
  impact: string;
  impactFa: string;
  remediationSql?: string;
  remediationGuide?: string;
  remediationGuideFa?: string;
  details?: MysqlSecurityCheckDetail[];
}

export interface MysqlSecurityAuditReport {
  serverVersion: string;
  isMariaDb: boolean;
  overallScore: number;
  overallRisk: MysqlSecurityRiskLevel;
  totalChecks: number;
  passedChecks: number;
  warningChecks: number;
  failedChecks: number;
  checks: MysqlSecurityCheckItem[];
  collectedAt: number;
}

export interface MysqlAuditLogEntry {
  id: string;
  serverId: string;
  serverName?: string;
  timestamp: string;
  action: string;
  actionFa: string;
  category:
    | 'user_management'
    | 'grant_revoke'
    | 'destructive_ddl'
    | 'config_mutation'
    | 'replication_control'
    | 'backup_restore'
    | 'session_kill'
    | 'query_execution';
  target: string;
  user: string;
  ip: string;
  status: 'success' | 'failure';
  details?: string;
  detailsFa?: string;
}

export interface MysqlAuditLogsResponse {
  success: boolean;
  total: number;
  entries: MysqlAuditLogEntry[];
}

export interface MysqlHardeningRemediationRequest {
  checkId: string;
  action: 'apply_fix';
  customSql?: string;
}

export interface MysqlHardeningRemediationResult {
  success: boolean;
  message: string;
  messageFa: string;
  executedSql?: string;
}

export interface PostgresConnectionTestResult {
  success: boolean;
  status: PostgresConnectionStatus;
  message: string;
  messageFa?: string;
  serverAddress: string;
  port: number;
  username: string;
  database?: string;
  version?: string;
  inRecovery?: boolean;
  latencyMs?: number;
  testedAt: string;
  errorDetail?: string;
}

export interface PostgresEngineOverview {
  serverAddress: string;
  port: number;
  connectedUser: string;
  connectedDatabase: string;
  version: string;
  versionShort: string;
  uptimeSeconds: number;
  uptimePretty: string;
  startTime: string;
  dataDirectory: string;
  walLevel: string;
  inRecovery: boolean;
  clusterRole: 'primary' | 'standby';
  maxConnections: number;
  sharedBuffers: string;
  workMem: string;
  connections: {
    total: number;
    active: number;
    idle: number;
    idleInTransaction: number;
    waiting: number;
    usedPercentage: number;
  };
  telemetry: {
    totalDatabases: number;
    totalCommits: number;
    totalRollbacks: number;
    totalBlocksRead: number;
    totalBlocksHit: number;
    cacheHitRatio: number;
  };
  fetchedAt: string;
}

export interface PostgresDatabaseItem {
  oid: string;
  name: string;
  owner: string;
  encoding: string;
  collation: string;
  ctype: string;
  isTemplate: boolean;
  allowConnections: boolean;
  connectionLimit: number;
  tablespace: string;
  sizeBytes: number | null;
  sizePretty: string;
  activeConnections: number;
}

// Phase 3: PostgreSQL Database Browser & Object Tree Types
export interface PostgresRoleItem {
  rolname: string;
  isSuperuser: boolean;
  canLogin: boolean;
  createDb: boolean;
  createRole: boolean;
  replication: boolean;
  bypassRls: boolean;
  connectionLimit: number;
  validUntil: string | null;
  memberOf?: string[];
  members?: string[];
  comment?: string | null;
}

export interface PostgresTableItem {
  name: string;
  schema: string;
  owner: string;
  estimatedRows: number;
  sizePretty: string;
  sizeBytes: number | null;
  tableSizePretty?: string;
  indexSizePretty?: string;
  toastSizePretty?: string;
  columnCount?: number;
  hasPrimaryKey?: boolean;
  isPartitioned?: boolean;
  hasIndexes: boolean;
  hasTriggers: boolean;
  persistence: 'permanent' | 'temporary' | 'unlogged';
}

export interface PostgresViewItem {
  name: string;
  schema: string;
  owner: string;
  isMaterialized: boolean;
  sizePretty?: string;
  definition?: string;
  columnCount?: number;
  checkOption?: string;
  isUpdatable?: boolean;
}

export interface PostgresRoutineItem {
  name: string;
  schema: string;
  owner: string;
  type: 'function' | 'procedure';
  language: string;
  returnType: string;
  argumentTypes: string;
  isAggregate: boolean;
  volatility?: 'IMMUTABLE' | 'STABLE' | 'VOLATILE';
  isSecurityDefiner?: boolean;
  sourceCode?: string;
}

export interface PostgresSequenceItem {
  name: string;
  schema: string;
  owner: string;
  dataType?: string;
  startValue?: string;
  minValue?: string;
  maxValue?: string;
  increment?: string;
  isCycled?: boolean;
  lastValue?: string;
  cacheSize?: string;
}

export interface PostgresTypeItem {
  name: string;
  schema: string;
  owner: string;
  kind: 'enum' | 'composite' | 'domain' | 'base' | 'range' | 'other';
  enumLabels?: string[];
  baseType?: string;
  description?: string;
}

export interface PostgresSchemaExtensionItem {
  name: string;
  version: string;
  schema: string;
  description: string;
  relocatable: boolean;
}

export interface PostgresSchemaObjects {
  name: string;
  owner: string;
  sizePretty?: string;
  description?: string;
  tables: PostgresTableItem[];
  views: PostgresViewItem[];
  materializedViews: PostgresViewItem[];
  functions: PostgresRoutineItem[];
  procedures: PostgresRoutineItem[];
  sequences: PostgresSequenceItem[];
  types: PostgresTypeItem[];
}

export interface PostgresDatabaseTree {
  databaseName: string;
  schemas: PostgresSchemaObjects[];
  extensions: PostgresSchemaExtensionItem[];
  totalTables: number;
  totalViews: number;
  totalMaterializedViews: number;
  totalFunctions: number;
  totalProcedures: number;
  totalSequences: number;
  totalTypes: number;
  totalExtensions: number;
  fetchedAt: string;
}

// ==========================================
// Phase 5: Table Structure & Metadata Types
// ==========================================

export interface PostgresColumnStructure {
  attnum: number;
  name: string;
  dataType: string;
  formattedType: string;
  isNullable: boolean;
  defaultValue: string | null;
  isIdentity: boolean;
  identityGeneration?: string;
  isGenerated: boolean;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  isUnique: boolean;
  hasCheckConstraint: boolean;
  comment?: string;
  collation?: string;
}

export interface PostgresPrimaryKeyConstraint {
  name: string;
  columns: string[];
  definition?: string;
}

export interface PostgresForeignKeyConstraint {
  name: string;
  columns: string[];
  foreignSchema: string;
  foreignTable: string;
  foreignColumns: string[];
  onUpdate: string;
  onDelete: string;
  matchType?: string;
  definition?: string;
}

export interface PostgresUniqueConstraint {
  name: string;
  columns: string[];
  definition?: string;
}

export interface PostgresCheckConstraint {
  name: string;
  columns?: string[];
  clause: string;
  noInherit?: boolean;
  isValidated?: boolean;
}

export interface PostgresIndexDetail {
  name: string;
  definition: string;
  isPrimary: boolean;
  isUnique: boolean;
  isValid: boolean;
  accessMethod: string;
  columns: string[];
  sizePretty: string;
  sizeBytes: number | null;
  scansCount: number;
  tuplesRead: number;
  tuplesFetched: number;
  comment?: string;
}

export interface PostgresTableMetadataStats {
  schemaName: string;
  tableName: string;
  owner: string;
  persistence: 'permanent' | 'temporary' | 'unlogged';
  isPartitioned: boolean;
  partitionKey?: string;
  tablespace?: string;
  estimatedRows: number;
  totalSizePretty: string;
  totalSizeBytes: number;
  tableSizePretty: string;
  tableSizeBytes: number;
  indexSizePretty: string;
  indexSizeBytes: number;
  toastSizePretty: string;
  toastSizeBytes: number;
  columnsCount: number;
  primaryKeyCount: number;
  foreignKeyCount: number;
  uniqueConstraintCount: number;
  checkConstraintCount: number;
  indexCount: number;
  seqScans: number;
  seqTuplesRead: number;
  idxScans: number;
  idxTuplesFetched: number;
  nTuplesIns: number;
  nTuplesUpd: number;
  nTuplesDel: number;
  nTuplesHotUpd: number;
  nLiveTuples: number;
  nDeadTuples: number;
  lastVacuum?: string;
  lastAutoVacuum?: string;
  lastAnalyze?: string;
  lastAutoAnalyze?: string;
  comment?: string;
}

export interface PostgresTableStructure {
  databaseName: string;
  schemaName: string;
  tableName: string;
  metadata: PostgresTableMetadataStats;
  columns: PostgresColumnStructure[];
  primaryKey: PostgresPrimaryKeyConstraint | null;
  foreignKeys: PostgresForeignKeyConstraint[];
  uniqueConstraints: PostgresUniqueConstraint[];
  checkConstraints: PostgresCheckConstraint[];
  indexes: PostgresIndexDetail[];
  fetchedAt: string;
}

// ==========================================
// Phase 6: Table Data Viewer Types
// ==========================================

export type PostgresFilterOperator =
  | 'eq'
  | 'neq'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'isNull'
  | 'isNotNull';

export interface PostgresTableDataFilter {
  column: string;
  operator: PostgresFilterOperator;
  value?: string;
}

export interface PostgresTableDataRequest {
  database: string;
  schema: string;
  table: string;
  page?: number;
  pageSize?: number;
  sortColumn?: string;
  sortDirection?: 'ASC' | 'DESC';
  search?: string;
  filters?: PostgresTableDataFilter[];
  countExact?: boolean;
}

export interface PostgresTableDataColumnInfo {
  name: string;
  dataType: string;
  formattedType: string;
  isPrimaryKey: boolean;
  isNullable?: boolean;
  defaultValue?: string | null;
  isIdentity?: boolean;
  isGenerated?: boolean;
  isForeignKey?: boolean;
  foreignKeyRef?: string;
  comment?: string;
}

export interface PostgresTableDataResult {
  databaseName: string;
  schemaName: string;
  tableName: string;
  columns: PostgresTableDataColumnInfo[];
  rows: Record<string, any>[];
  totalRows: number;
  isExactCount: boolean;
  page: number;
  pageSize: number;
  totalPages: number;
  executionTimeMs: number;
  fetchedAt: string;
}

// Phase 7: Table Data Editing Types
export interface PostgresRowColumnValue {
  value: any;
  isNull?: boolean;
  isDefault?: boolean;
}

export interface PostgresRowInsertRequest {
  database: string;
  schema: string;
  table: string;
  values: Record<string, PostgresRowColumnValue>;
  port?: number;
  user?: string;
  password?: string;
}

export interface PostgresRowUpdateRequest {
  database: string;
  schema: string;
  table: string;
  primaryKeyValues?: Record<string, any>;
  ctid?: string;
  originalRow?: Record<string, any>;
  updatedValues: Record<string, PostgresRowColumnValue>;
  port?: number;
  user?: string;
  password?: string;
}

export interface PostgresRowDeleteRequest {
  database: string;
  schema: string;
  table: string;
  primaryKeyValues?: Record<string, any>;
  ctid?: string;
  originalRow?: Record<string, any>;
  port?: number;
  user?: string;
  password?: string;
}

export interface PostgresRowMutationResult {
  success: boolean;
  operation: 'insert' | 'update' | 'delete';
  affectedRows: number;
  data?: Record<string, any>;
  executionTimeMs?: number;
  message?: string;
  messageFa?: string;
  error?: string;
  errorFa?: string;
}

// ==========================================
// Phase 8: SQL Query Editor & Workspace Types
// ==========================================

export interface PostgresQueryExecutionRequest {
  database: string;
  schema?: string;
  query: string;
  maxRows?: number;
  explain?: boolean;
  confirmedDestructive?: boolean;
  auditNotes?: string;
  port?: number;
  user?: string;
  password?: string;
}

export interface PostgresQueryColumnField {
  name: string;
  dataTypeId?: number;
  dataTypeName?: string;
  tableId?: number;
  columnId?: number;
}

export interface PostgresQueryStatementResult {
  command: string;
  rowCount: number;
  fields: PostgresQueryColumnField[];
  rows: Record<string, any>[];
  durationMs: number;
  isTruncated?: boolean;
  totalRowsReturned?: number;
}

export interface PostgresQueryExecutionError {
  message: string;
  code?: string;
  position?: number;
  line?: number;
  column?: number;
  detail?: string;
  hint?: string;
  where?: string;
  schema?: string;
  table?: string;
  internalQuery?: string;
}

// ==========================================
// Phase 9: SQL Safety & Query Execution Controls
// ==========================================

export type PostgresSqlClassificationType =
  | 'read_only'
  | 'write'
  | 'ddl'
  | 'administrative'
  | 'destructive';

export type PostgresSqlRiskLevel =
  | 'safe'
  | 'low'
  | 'moderate'
  | 'high'
  | 'critical';

export interface PostgresSqlStatementAnalysis {
  sql: string;
  command: string;
  type: PostgresSqlClassificationType;
  riskLevel: PostgresSqlRiskLevel;
  isDestructive: boolean;
  targetObject?: string;
  reasons: string[];
  reasonsFa: string[];
}

export interface PostgresSqlQuerySafetyReport {
  overallType: PostgresSqlClassificationType;
  overallRiskLevel: PostgresSqlRiskLevel;
  isDestructive: boolean;
  requiresConfirmation: boolean;
  statementCount: number;
  destructiveReasons: string[];
  destructiveReasonsFa: string[];
  statements: PostgresSqlStatementAnalysis[];
}

export interface PostgresQueryExecutionResponse {
  success: boolean;
  results?: PostgresQueryStatementResult[];
  totalDurationMs?: number;
  executedAt?: string;
  safetyReport?: PostgresSqlQuerySafetyReport;
  requiresConfirmation?: boolean;
  error?: PostgresQueryExecutionError;
  errorFa?: string;
}

export interface PostgresQueryTab {
  id: string;
  title: string;
  query: string;
  database: string;
  schema?: string;
  isExecuting?: boolean;
  lastResult?: PostgresQueryExecutionResponse | null;
  createdAt: number;
  updatedAt: number;
}

export interface PostgresQueryHistoryItem {
  id: string;
  query: string;
  database: string;
  schema?: string;
  timestamp: string;
  success: boolean;
  durationMs: number;
  rowCount: number;
  command?: string;
  classificationType?: PostgresSqlClassificationType;
  riskLevel?: PostgresSqlRiskLevel;
  errorMessage?: string;
}

// ==========================================
// Phase 10: PostgreSQL Users & Roles Management
// ==========================================

export interface PostgresRoleCreateRequest {
  rolname: string;
  canLogin: boolean;
  isSuperuser?: boolean;
  createDb?: boolean;
  createRole?: boolean;
  replication?: boolean;
  bypassRls?: boolean;
  connectionLimit?: number;
  validUntil?: string | null;
  password?: string;
  memberOf?: string[];
  comment?: string;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresRoleUpdateRequest {
  rolname: string;
  canLogin?: boolean;
  isSuperuser?: boolean;
  createDb?: boolean;
  createRole?: boolean;
  replication?: boolean;
  bypassRls?: boolean;
  connectionLimit?: number;
  validUntil?: string | null;
  comment?: string;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresRolePasswordChangeRequest {
  rolname: string;
  newPassword: string;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresRoleMembershipRequest {
  roleName: string;
  memberRole: string;
  action: 'grant' | 'revoke';
  adminOption?: boolean;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresRoleDropRequest {
  rolname: string;
  reassignOwnedTo?: string;
  dropOwned?: boolean;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresRoleOperationResult {
  success: boolean;
  operation: 'create' | 'update' | 'password' | 'membership' | 'drop';
  message: string;
  messageFa: string;
  roleName?: string;
  error?: string;
  errorFa?: string;
}

// ==========================================
// Phase 11: Permissions & Access Management
// ==========================================

export type PostgresObjectScope = 'database' | 'schema' | 'table' | 'sequence' | 'function';

export type PostgresPrivilegeType =
  | 'SELECT'
  | 'INSERT'
  | 'UPDATE'
  | 'DELETE'
  | 'TRUNCATE'
  | 'REFERENCES'
  | 'TRIGGER'
  | 'USAGE'
  | 'CREATE'
  | 'CONNECT'
  | 'TEMPORARY'
  | 'EXECUTE';

export interface PostgresRoleGrantPrivilege {
  privilege: PostgresPrivilegeType;
  isGrantable: boolean;
}

export interface PostgresRolePermissionsEntry {
  roleName: string;
  isSuperuser?: boolean;
  isOwner?: boolean;
  privileges: PostgresRoleGrantPrivilege[];
}

export interface PostgresObjectPermissionsInfo {
  scope: PostgresObjectScope;
  database: string;
  schema?: string;
  objectName: string;
  owner: string;
  allRoles: string[];
  roleGrants: PostgresRolePermissionsEntry[];
  applicablePrivileges: PostgresPrivilegeType[];
  fetchedAt: string;
}

export interface PostgresPermissionDelta {
  roleName: string;
  privilege: PostgresPrivilegeType;
  action: 'grant' | 'revoke';
  withGrantOption?: boolean;
}

export interface PostgresApplyPermissionsRequest {
  scope: PostgresObjectScope;
  database: string;
  schema?: string;
  objectName: string;
  deltas: PostgresPermissionDelta[];
  cascade?: boolean;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresApplyPermissionsResult {
  success: boolean;
  executedQueries: string[];
  message: string;
  messageFa: string;
  error?: string;
  errorFa?: string;
}

// ==========================================
// Phase 12: Database & Schema Lifecycle Management
// ==========================================

export interface PostgresCreateDatabaseRequest {
  name: string;
  owner?: string;
  template?: string;
  encoding?: string;
  lcCollate?: string;
  lcCtype?: string;
  tablespace?: string;
  connectionLimit?: number;
  isTemplate?: boolean;
  allowConnections?: boolean;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresUpdateDatabaseRequest {
  name: string;
  newName?: string;
  owner?: string;
  connectionLimit?: number;
  allowConnections?: boolean;
  isTemplate?: boolean;
  tablespace?: string;
  comment?: string;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresDropDatabaseRequest {
  name: string;
  forceWithDisconnect?: boolean;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresCreateSchemaRequest {
  database: string;
  name: string;
  owner?: string;
  comment?: string;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresUpdateSchemaRequest {
  database: string;
  name: string;
  newName?: string;
  owner?: string;
  comment?: string;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresDropSchemaRequest {
  database: string;
  name: string;
  cascade?: boolean;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresSchemaItem {
  name: string;
  owner: string;
  tableCount: number;
  viewCount: number;
  routineCount: number;
  sizePretty: string;
  comment: string | null;
}

export interface PostgresDbLifecycleResult {
  success: boolean;
  message: string;
  messageFa: string;
  databaseName?: string;
  schemaName?: string;
  error?: string;
  errorFa?: string;
}

// ==========================================
// Phase 17: Backup & Restore (Database & Configuration)
// ==========================================

export type PostgresBackupCategory = 'database' | 'configuration';
export type PostgresBackupMode = 'full' | 'schema_only' | 'data_only';
export type PostgresConfigBackupType = 'postgresql_conf' | 'pg_hba' | 'cluster_roles';
export type PostgresBackupFormat = 'plain' | 'custom' | 'tar';

export interface PostgresBackupItem {
  id: string;
  filename: string;
  category: PostgresBackupCategory;
  database?: string;
  configType?: PostgresConfigBackupType;
  sizeBytes: number;
  sizePretty: string;
  mode?: PostgresBackupMode;
  format: PostgresBackupFormat;
  createdAt: string;
  tablesCount?: number;
  schemasCount?: number;
  schemas?: string[];
  tables?: string[];
  compressionLevel?: number;
  downloadUrl?: string;
  engineUsed: 'native_pg_dump' | 'logical_sql_dumper' | 'config_snapshot';
  description?: string;
  descriptionFa?: string;
}

export interface PostgresCreateBackupRequest {
  category?: PostgresBackupCategory;
  database?: string;
  mode?: PostgresBackupMode;
  configType?: PostgresConfigBackupType;
  format?: PostgresBackupFormat;
  schemas?: string[];
  tables?: string[];
  includeDrop?: boolean;
  useInserts?: boolean;
  compressionLevel?: number;
  customFilename?: string;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresCreateBackupResult {
  success: boolean;
  backup?: PostgresBackupItem;
  message: string;
  messageFa: string;
  error?: string;
  errorFa?: string;
  durationMs?: number;
  sqlDumpPreview?: string;
}

export interface PostgresRestoreBackupRequest {
  database: string;
  filename: string;
  category?: PostgresBackupCategory;
  cleanFirst?: boolean;
  singleTransaction?: boolean;
  exitOnError?: boolean;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresRestoreBackupResult {
  success: boolean;
  message: string;
  messageFa: string;
  executedStatementsCount?: number;
  durationMs?: number;
  error?: string;
  errorFa?: string;
  outputLog?: string;
}

export interface PostgresValidateRestoreRequest {
  filename: string;
  targetDatabase?: string;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresValidateRestoreResult {
  valid: boolean;
  backupItem?: PostgresBackupItem;
  targetDatabase: string;
  databaseExists: boolean;
  targetHasExistingData: boolean;
  existingTablesCount: number;
  existingTablesSample: string[];
  warning?: string;
  warningFa?: string;
  requiresExplicitConfirmation: boolean;
  error?: string;
  errorFa?: string;
}

export interface PostgresBackupPreviewResult {
  success: boolean;
  filename: string;
  content: string;
  totalLines: number;
  isTruncated: boolean;
  sizeBytes: number;
  category: PostgresBackupCategory;
  format: PostgresBackupFormat;
  error?: string;
  errorFa?: string;
}

// ==========================================
// Phase 14: PostgreSQL Extensions Management
// ==========================================

export interface PostgresExtensionItem {
  name: string;
  defaultVersion: string;
  installedVersion: string | null;
  comment: string;
  schemaName: string | null;
  isInstalled: boolean;
  isUpdatable: boolean;
  relocatable: boolean;
}

export interface PostgresInstallExtensionRequest {
  database: string;
  extensionName: string;
  schemaName?: string;
  version?: string;
  cascade?: boolean;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresUpdateExtensionRequest {
  database: string;
  extensionName: string;
  targetVersion?: string;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresDropExtensionRequest {
  database: string;
  extensionName: string;
  cascade?: boolean;
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresExtensionOperationResult {
  success: boolean;
  message: string;
  messageFa: string;
  error?: string;
  errorFa?: string;
  executedSql?: string;
}

// ==========================================
// Phase 19: PostgreSQL Comprehensive Health Check & Security Audit Hub
// ==========================================

export type PostgresAuditSeverity = 'critical' | 'warning' | 'good' | 'info';
export type PostgresAuditCategory = 'security' | 'performance' | 'maintenance' | 'configuration' | 'storage';

export interface PostgresHealthCheckItem {
  id: string;
  title: string;
  titleFa: string;
  category: PostgresAuditCategory;
  severity: PostgresAuditSeverity;
  description: string;
  descriptionFa: string;
  metricValue: string;
  recommendation: string;
  recommendationFa: string;
  remediationSql?: string;
}

export interface PostgresHealthAuditSummary {
  cacheHitRatio: number;
  indexHitRatio: number;
  activeConnections: number;
  maxConnections: number;
  connectionUsagePercent: number;
  superusersCount: number;
  sslEnabled: boolean;
  bloatedTablesCount: number;
  unusedIndexesCount: number;
  idleInTxCount: number;
  // Phase 19 extensions:
  securityScore: number;
  performanceScore: number;
  maintenanceScore: number;
  storageScore: number;
  passwordlessRolesCount: number;
  openTrustRulesCount: number;
  wraparoundMaxAge: number;
  wraparoundPercent: number;
  totalDatabaseSizeBytes: number;
  totalDatabaseSizePretty: string;
  walArchiverFailing: boolean;
  vulnerableSettingsCount: number;
  superuserNames?: string[];
  passwordlessNames?: string[];
}

export interface PostgresHealthAuditReport {
  overallScore: number;
  securityScore: number;
  performanceScore: number;
  maintenanceScore: number;
  storageScore: number;
  generatedAt: string;
  database: string;
  serverVersion: string;
  uptime: string;
  totalChecks: number;
  passedCount: number;
  warningCount: number;
  criticalCount: number;
  summary: PostgresHealthAuditSummary;
  items: PostgresHealthCheckItem[];
}

// ============================================================================
// PHASE 16: pg_hba.conf / Client Authentication Management
// ============================================================================

export type PostgresHbaType = 'local' | 'host' | 'hostssl' | 'hostnossl' | 'hostgssenc' | 'hostnogssenc';

export type PostgresHbaAuthMethod =
  | 'scram-sha-256'
  | 'md5'
  | 'trust'
  | 'reject'
  | 'password'
  | 'peer'
  | 'cert'
  | 'gss'
  | 'sspi'
  | 'pam'
  | 'ldap'
  | 'radius';

export interface PostgresHbaRule {
  id: string;
  lineNumber: number;
  rawLine: string;
  type: PostgresHbaType;
  database: string;
  databaseList: string[];
  user: string;
  userList: string[];
  address?: string;
  netmask?: string;
  method: string;
  options?: string;
  comment?: string;
  enabled: boolean;
  error?: string;
}

export interface PostgresHbaBackupItem {
  name: string;
  path: string;
  sizeBytes: number;
  sizeHuman: string;
  createdAt: string;
}

export interface PostgresHbaFileMetadata {
  hbaFilePath: string;
  fileSize: number;
  fileSizeHuman: string;
  lastModified: string;
  readable: boolean;
  writable: boolean;
  totalRules: number;
  enabledRules: number;
  syntaxErrors: number;
  backups: PostgresHbaBackupItem[];
}

export interface PostgresHbaConfigData {
  metadata: PostgresHbaFileMetadata;
  rules: PostgresHbaRule[];
  rawContent: string;
}

export interface PostgresHbaSaveRequest {
  rules: PostgresHbaRule[];
  createBackup?: boolean;
  reloadPostgres?: boolean;
  sessionPassword?: string;
  database?: string;
  port?: number;
  user?: string;
}

export interface PostgresHbaSaveResult {
  success: boolean;
  message: string;
  messageFa?: string;
  backupPath?: string;
  diffText?: string;
  reloaded?: boolean;
  syntaxValid?: boolean;
  errors?: string[];
  rules?: PostgresHbaRule[];
}

export interface PostgresHbaRestoreRequest {
  backupFileName: string;
  reloadPostgres?: boolean;
  sessionPassword?: string;
  database?: string;
  port?: number;
  user?: string;
}

// ============================================================================
// POSTGRESQL REMOTE ACCESS AUTO-REMEDIATION
// ============================================================================

export interface PostgresRemediateStepResult {
  step: 'firewall' | 'postgresql_conf' | 'pg_hba_conf' | 'restart_service' | 'connection_test';
  title: string;
  titleFa: string;
  status: 'success' | 'warning' | 'error' | 'skipped';
  details: string;
  detailsFa: string;
  target?: string;
}

export interface PostgresRemediateConnectionResult {
  success: boolean;
  message: string;
  messageFa: string;
  panelIp: string;
  port: number;
  steps: PostgresRemediateStepResult[];
  confFilePath?: string;
  hbaFilePath?: string;
  firewallAction?: string;
  serviceRestarted?: boolean;
  testResult?: PostgresConnectionTestResult;
  executedAt: string;
  rawLog?: string;
}

// ============================================================================
// PHASE 18: Database Maintenance & Optimization (VACUUM, ANALYZE, REINDEX)
// ============================================================================

export type PostgresMaintenanceAction = 'vacuum' | 'analyze' | 'reindex';
export type PostgresMaintenanceScope = 'table' | 'database' | 'schema' | 'index';

export interface PostgresMaintenanceLockWarning {
  level: 'none' | 'low' | 'moderate' | 'heavy' | 'exclusive';
  lockName: string;
  blocksReads: boolean;
  blocksWrites: boolean;
  description: string;
  descriptionFa: string;
}

export interface PostgresMaintenanceRequest {
  action: PostgresMaintenanceAction;
  scope: PostgresMaintenanceScope;
  database: string;
  schema?: string;
  table?: string;
  indexName?: string;
  // Options
  full?: boolean; // VACUUM FULL (takes exclusive lock)
  freeze?: boolean; // VACUUM FREEZE
  analyzeWithVacuum?: boolean; // VACUUM ANALYZE
  verbose?: boolean;
  concurrently?: boolean; // REINDEX ... CONCURRENTLY
  port?: number;
  user?: string;
  sessionPassword?: string;
}

export interface PostgresMaintenanceResult {
  success: boolean;
  action: PostgresMaintenanceAction;
  scope: PostgresMaintenanceScope;
  targetDescription: string;
  executedCommand: string;
  durationMs: number;
  message: string;
  messageFa: string;
  lockWarning?: PostgresMaintenanceLockWarning;
  outputLogs?: string[];
  error?: string;
  errorFa?: string;
}

export interface PostgresTableBloatMetric {
  schema: string;
  tableName: string;
  liveTuples: number;
  deadTuples: number;
  deadTupleRatio: number; // percentage (0-100)
  totalSizeBytes: number;
  totalSizePretty: string;
  tableSizeBytes: number;
  tableSizePretty: string;
  indexSizeBytes: number;
  indexSizePretty: string;
  lastVacuum?: string | null;
  lastAutovacuum?: string | null;
  lastAnalyze?: string | null;
  lastAutoanalyze?: string | null;
  vacuumRecommended: boolean;
  analyzeRecommended: boolean;
  reindexRecommended: boolean;
}

export interface PostgresActiveMaintenanceProgress {
  pid: number;
  datname: string;
  relname?: string;
  phase: string;
  heapBlksTotal?: number;
  heapBlksScanned?: number;
  heapBlksVacuumed?: number;
  indexVacuumCount?: number;
  maxDeadTuples?: number;
  numDeadTuples?: number;
  elapsedSeconds?: number;
}

// ============================================================================
// PHASE 20: Lock & Deadlock Inspector (پایش زنده و ردیابی قفل‌ها و بن‌بست‌ها)
// ============================================================================

export interface PostgresLockItem {
  locktype: string;
  database: string;
  relation?: string;
  schema?: string;
  mode: string;
  granted: boolean;
  pid: number;
  usename: string;
  clientAddr?: string;
  applicationName?: string;
  state?: string;
  query?: string;
  queryStart?: string;
  xactStart?: string;
  waitDurationSeconds: number;
  isBlocking: boolean;
  blockedPids: number[];
  blockingPids: number[];
}

export interface PostgresBlockingNode {
  pid: number;
  usename: string;
  clientAddr?: string;
  applicationName?: string;
  state?: string;
  query?: string;
  queryStart?: string;
  xactStart?: string;
  waitDurationSeconds: number;
  isRootBlocker: boolean;
  lockMode?: string;
  lockType?: string;
  relation?: string;
  schema?: string;
  blockedCount: number;
  blockedSessions: PostgresBlockingNode[];
}

export interface PostgresDeadlockSummary {
  totalDeadlocksRecorded: number;
  databaseDeadlocks: Array<{
    datname: string;
    deadlocks: number;
    conflicts?: number;
    xactRollback: number;
  }>;
  deadlockTimeoutSetting: string;
  maxLocksPerTx: number;
  logLockWaitsSetting: boolean;
}

export interface PostgresLocksOverview {
  totalLocksCount: number;
  waitingLocksCount: number;
  blockedSessionsCount: number;
  rootBlockersCount: number;
  heavyLocksCount: number;
  longestWaitSeconds: number;
  locks: PostgresLockItem[];
  blockingTree: PostgresBlockingNode[];
  deadlockSummary: PostgresDeadlockSummary;
  retrievedAt: string;
  database: string;
}

export interface PostgresSessionTerminateRequest {
  database?: string;
  port?: number;
  user?: string;
  password?: string;
  pid: number;
  action: 'cancel' | 'terminate';
}

export interface PostgresSessionTerminateResult {
  success: boolean;
  pid: number;
  action: 'cancel' | 'terminate';
  message: string;
  messageFa: string;
  error?: string;
}

// ============================================================================
// PHASE 21: Live Activity & Query Performance Monitor (پایش زنده ترافیک و کوئری‌ها)
// ============================================================================

export interface PostgresDbActivityStats {
  datname: string;
  numbackends: number;
  xactCommit: number;
  xactRollback: number;
  blksRead: number;
  blksHit: number;
  tupReturned: number;
  tupFetched: number;
  tupInserted: number;
  tupUpdated: number;
  tupDeleted: number;
  conflicts: number;
  tempFiles: number;
  tempBytes: number;
  deadlocks: number;
  cacheHitRatio: number;
  statsReset?: string;
}

export interface PostgresBgWriterStats {
  checkpointsTimed: number;
  checkpointsReq: number;
  checkpointWriteTime: number;
  checkpointSyncTime: number;
  buffersCheckpoint: number;
  buffersClean: number;
  maxwrittenClean: number;
  buffersBackend: number;
  buffersBackendFsync: number;
  buffersAlloc: number;
  forcedCheckpointPercent: number;
  statsReset?: string;
}

export interface PostgresStatStatementItem {
  queryId: string;
  query: string;
  calls: number;
  totalExecTimeMs: number;
  meanExecTimeMs: number;
  minExecTimeMs: number;
  maxExecTimeMs: number;
  stddevExecTimeMs: number;
  rows: number;
  sharedBlksHit: number;
  sharedBlksRead: number;
  sharedBlksDirtied: number;
  sharedBlksWritten: number;
  cacheHitPercent: number;
  percentOfTotalCpu: number;
}

export interface PostgresLiveSessionItem {
  pid: number;
  usename: string;
  datname: string;
  clientAddr: string;
  applicationName: string;
  backendStart: string;
  xactStart?: string;
  queryStart?: string;
  stateChange?: string;
  waitEventType?: string;
  waitEvent?: string;
  state: string;
  durationSeconds: number;
  query: string;
}

export interface PostgresPerformanceOverview {
  retrievedAt: string;
  database: string;
  pgStatStatementsAvailable: boolean;
  pgStatStatementsReason?: string;
  dbStats: PostgresDbActivityStats;
  bgWriterStats?: PostgresBgWriterStats;
  connectionSummary: {
    total: number;
    active: number;
    idle: number;
    idleInTransaction: number;
    waiting: number;
    maxConnections: number;
  };
  topQueries: PostgresStatStatementItem[];
  totalQueriesTracked: number;
  totalClusterExecTimeMs: number;
  activeSessions: PostgresLiveSessionItem[];
}

// ============================================================================
// PHASE 22: Replication & High-Availability Cluster Status
// ============================================================================

export type PostgresClusterRole = 'primary' | 'standby';

export interface PostgresStandbyReplicaItem {
  pid: number;
  usename: string;
  applicationName: string;
  clientAddr: string;
  clientHostname?: string;
  clientPort?: number;
  backendStart: string;
  state: 'startup' | 'catchup' | 'streaming' | 'backup' | 'stopping' | string;
  syncState: 'async' | 'sync' | 'potential' | 'quorum' | string;
  syncPriority: number;
  sentLsn: string;
  writeLsn: string;
  flushLsn: string;
  replayLsn: string;
  writeLagSeconds?: number;
  flushLagSeconds?: number;
  replayLagSeconds?: number;
  replayLagBytes: number;
  replayLagPretty: string;
  isLagCritical: boolean;
}

export interface PostgresReplicationSlotItem {
  slotName: string;
  plugin?: string;
  slotType: 'physical' | 'logical';
  datoid?: number;
  database?: string;
  temporary: boolean;
  active: boolean;
  activePid?: number;
  xmin?: string;
  catalogXmin?: string;
  restartLsn?: string;
  confirmedFlushLsn?: string;
  walStatus?: 'normal' | 'reserved' | 'extended' | 'unreserved' | 'lost' | string;
  safeWalSize?: number;
  retainedBytes?: number;
  retainedPretty?: string;
  isRetainingWalRisk: boolean;
}

export interface PostgresWalReceiverStatus {
  status: string;
  receiveStartLsn?: string;
  receiveStartTli?: number;
  writtenLsn?: string;
  flushedLsn?: string;
  receivedTli?: number;
  lastMsgSendTime?: string;
  lastMsgReceiptTime?: string;
  latestEndLsn?: string;
  latestEndTime?: string;
  slotName?: string;
  senderHost?: string;
  senderPort?: number;
  conninfoSanitized?: string;
  lastXactReplayTimestamp?: string;
  replayLagSeconds?: number;
  isReplayPaused: boolean;
}

export interface PostgresReplicationOverview {
  retrievedAt: string;
  role: PostgresClusterRole;
  inRecovery: boolean;
  currentWalLsn?: string;
  lastWalReplayLsn?: string;
  walLevel: string;
  maxWalSenders: number;
  maxReplicationSlots: number;
  synchronousStandbyNames: string;
  hotStandby: boolean;
  connectedReplicasCount: number;
  replicas: PostgresStandbyReplicaItem[];
  replicationSlots: PostgresReplicationSlotItem[];
  hasInactiveSlotsRisk: boolean;
  walReceiver?: PostgresWalReceiverStatus;
  primaryServerAddress?: string;
}

export interface PostgresReplicationSlotActionRequest {
  database?: string;
  port?: number;
  user?: string;
  password?: string;
  action: 'create' | 'drop';
  slotName: string;
  slotType?: 'physical' | 'logical';
  immediatelyReserve?: boolean;
}

export interface PostgresReplicationReplayControlRequest {
  database?: string;
  port?: number;
  user?: string;
  password?: string;
  action: 'pause' | 'resume';
}

// ==========================================
// Phase 23: Postgres Server Logs Explorer Types
// ==========================================
export type PostgresLogSeverity =
  | 'PANIC'
  | 'FATAL'
  | 'ERROR'
  | 'WARNING'
  | 'LOG'
  | 'INFO'
  | 'NOTICE'
  | 'DETAIL'
  | 'HINT'
  | 'STATEMENT'
  | 'UNKNOWN';

export interface PostgresLogEntry {
  id: string;
  timestamp: string;
  user?: string;
  database?: string;
  pid?: number;
  client?: string;
  severity: PostgresLogSeverity;
  sqlstate?: string;
  message: string;
  detail?: string;
  hint?: string;
  context?: string;
  query?: string;
  raw: string;
}

export interface PostgresLogFileInfo {
  filename: string;
  sizeBytes: number;
  sizePretty: string;
  lastModified: string;
}

export interface PostgresLoggingSettings {
  loggingCollector: boolean;
  logDestination: string;
  logDirectory: string;
  logFilename: string;
  logMinMessages: string;
  logMinErrorStatement: string;
  logMinDurationStatement: number;
  logConnections: boolean;
  logDisconnections: boolean;
  logLinePrefix: string;
  logStatement: string;
}

export interface PostgresLogsOverview {
  source: 'database_catalog' | 'filesystem_ssh' | 'systemd_journal' | 'empty';
  currentLogFile?: string;
  availableLogFiles: PostgresLogFileInfo[];
  totalLinesParsed: number;
  entries: PostgresLogEntry[];
  stats: {
    total: number;
    fatalCount: number;
    errorCount: number;
    warningCount: number;
    authFailuresCount: number;
    slowQueriesCount: number;
  };
  settings: PostgresLoggingSettings;
  retrievedAt: string;
}

export interface PostgresLogsFilterOptions {
  database?: string;
  port?: number;
  user?: string;
  password?: string;
  logFileName?: string;
  maxLines?: number;
  severity?: PostgresLogSeverity | 'ALL';
  searchTerm?: string;
}

// ==========================================
// Phase 24: Postgres Configuration Tuner & Hardware Sizing Advisor Types
// ==========================================
export type PostgresWorkloadType = 'web' | 'oltp' | 'dw' | 'desktop' | 'mixed';
export type PostgresStorageType = 'ssd' | 'nvme' | 'hdd' | 'san';

export interface PostgresTuningParameterRecommendation {
  name: string;
  category: 'memory' | 'checkpoint' | 'parallelism' | 'planner' | 'connections' | 'wal';
  currentValue: string;
  currentValuePretty?: string;
  recommendedValue: string;
  recommendedValuePretty?: string;
  unit?: string;
  restartRequired: boolean;
  context: 'postmaster' | 'sighup' | 'user' | 'backend' | 'superuser';
  descriptionEn: string;
  descriptionFa: string;
  rationaleEn: string;
  rationaleFa: string;
  isDiff: boolean;
}

export interface PostgresServerHardwareProfile {
  totalRamBytes: number;
  totalRamPretty: string;
  cpuCores: number;
  postgresVersion: number;
  isVirtual: boolean;
  detectedStorageType: PostgresStorageType;
}

export interface PostgresTuningRecommendationReport {
  profile: PostgresServerHardwareProfile;
  workload: PostgresWorkloadType;
  storage: PostgresStorageType;
  connectionCount: number;
  recommendations: PostgresTuningParameterRecommendation[];
  generatedConfigSnippet: string;
  alterSystemCommands: string[];
  requiresRestartCount: number;
  immediateReloadCount: number;
  retrievedAt: string;
}

export interface PostgresApplyTuningRequest {
  workload: PostgresWorkloadType;
  storage: PostgresStorageType;
  customRamGb?: number;
  customCores?: number;
  maxConnections?: number;
  method: 'alter_system' | 'append_conf';
  sessionPassword?: string;
  selectedParameters?: string[];
}

export interface NginxInstanceInfo {
  id: string;
  name: string;
  binaryPath: string;
  confPath?: string;
  prefixPath?: string;
  masterPid?: number;
  workerCount: number;
  user?: string;
  serviceName?: string;
  isPrimary: boolean;
  version?: string;
  status: 'active' | 'inactive' | 'unknown';
  commandLine?: string;
}

export interface NginxInstallationDetails {
  isInstalled: boolean;
  version?: string;
  binaryPath?: string;
  prefixPath?: string;
  confPath?: string;
  pidPath?: string;
  errorLogPath?: string;
  accessLogPath?: string;
  modulesPath?: string;
  serviceName?: string;
  serviceManager: 'systemd' | 'openrc' | 'init.d' | 'manual' | 'unknown';
  serviceActive: 'active' | 'inactive' | 'failed' | 'unknown';
  serviceEnabled: 'enabled' | 'disabled' | 'unknown';
  masterPid?: number;
  workerPids: number[];
  workerCount: number;
  compiledModules: string[];
  buildArguments: string[];
  osDistro?: string;
  osRelease?: string;
  osFamily: 'debian' | 'rhel' | 'alpine' | 'suse' | 'arch' | 'generic';
  packageManager?: 'apt' | 'dnf' | 'yum' | 'apk' | 'zypper' | 'source' | 'unknown';
  testedAt: string;
  configTestOk: boolean;
  configTestOutput?: string;
  instances?: NginxInstanceInfo[];
}

export interface ApacheInstanceInfo {
  id: string;
  name: string;
  binaryPath: string;
  confPath?: string;
  serverRoot?: string;
  masterPid?: number;
  workerCount: number;
  user?: string;
  serviceName?: string;
  isPrimary: boolean;
  version?: string;
  status: 'active' | 'inactive' | 'unknown';
  commandLine?: string;
}

export interface ApacheInstallationDetails {
  isInstalled: boolean;
  version?: string;
  binaryPath?: string;
  controlBinaryPath?: string;
  serverRoot?: string;
  confPath?: string;
  pidPath?: string;
  errorLogPath?: string;
  accessLogPath?: string;
  modulesPath?: string;
  serviceName?: string;
  serviceManager: 'systemd' | 'openrc' | 'init.d' | 'manual' | 'unknown';
  serviceActive: 'active' | 'inactive' | 'failed' | 'unknown';
  serviceEnabled: 'enabled' | 'disabled' | 'unknown';
  masterPid?: number;
  workerPids: number[];
  workerCount: number;
  activeMpm?: string;
  compiledModules: string[];
  loadedModules: string[];
  buildArguments: string[];
  osDistro?: string;
  osRelease?: string;
  osFamily: 'debian' | 'rhel' | 'alpine' | 'suse' | 'arch' | 'generic';
  packageManager?: 'apt' | 'dnf' | 'yum' | 'apk' | 'zypper' | 'source' | 'unknown';
  testedAt: string;
  configTestOk: boolean;
  configTestOutput?: string;
  instances?: ApacheInstanceInfo[];
}

export interface ApacheConfigTopologyTree {
  mainConfigPath: string;
  serverRoot: string;
  totalFiles: number;
  totalLines: number;
  files: ApacheConfigFileNode[];
  detectedContexts: {
    totalVirtualHosts: number;
    totalDirectories: number;
    totalLocations: number;
    totalProxyDirectives: number;
    totalSslBlocks: number;
    totalLoadedModules: number;
    listenPorts: number[];
  };
  warnings: string[];
}

export interface ApacheConfigFileNode {
  filePath: string;
  relativePath: string;
  sizeBytes: number;
  lineCount: number;
  permissions?: string;
  owner?: string;
  includedFrom?: string;
  level: number;
  includesCount: number;
  virtualHostsCount: number;
  directoriesCount: number;
  locationsCount: number;
  proxyPassCount: number;
  sslEnabled: boolean;
  hasCustomLog: boolean;
  hasErrorLog: boolean;
  loadModulesCount: number;
  contentSnippet?: string;
  fullContent?: string;
  error?: string;
}

export interface ApacheVirtualHost {
  id: string;
  serverName: string;
  serverAliases: string[];
  ipPort: string;
  port: number;
  isSsl: boolean;
  documentRoot?: string;
  proxyPassTargets: {
    path: string;
    target: string;
  }[];
  customLog?: string;
  errorLog?: string;
  serverAdmin?: string;
  definedInFile: string;
  fileRelativePath: string;
  lineStart?: number;
  lineEnd?: number;
  isEnabled: boolean;
  siteName: string;
  rawBlockSnippet: string;
}

export interface ApacheVirtualHostsSummary {
  totalVHosts: number;
  activeVHosts: number;
  disabledVHosts: number;
  sslVHosts: number;
  proxyVHosts: number;
  staticVHosts: number;
  vhosts: ApacheVirtualHost[];
  warnings: string[];
}

export interface CreateApacheVirtualHostParams {
  siteType: 'static' | 'proxy';
  siteName: string;
  serverName: string;
  serverAliases?: string;
  port?: number;
  serverAdmin?: string;
  documentRoot?: string;
  proxyTarget?: string;
  enableSsl?: boolean;
  sslCertFile?: string;
  sslKeyFile?: string;
  autoEnable?: boolean;
}

export interface ApacheProxyRoute {
  id: string;
  path: string;
  target: string;
  reverseTarget?: string;
  protocol: 'http' | 'https' | 'ws' | 'wss' | 'balancer' | 'unix';
  isBalancer: boolean;
  balancerName?: string;
  websocketEnabled: boolean;
  preserveHost: boolean;
  timeout?: number;
  connectTimeout?: number;
  sslBackend: boolean;
  sslVerify?: boolean;
  headers: { [key: string]: string };
  vhostId?: string;
  serverName?: string;
  definedInFile: string;
  fileRelativePath: string;
  lineStart?: number;
  rawSnippet?: string;
}

export interface ApacheBalancerMember {
  url: string;
  loadfactor?: number;
  status?: string;
  route?: string;
  isBackup?: boolean;
  isDrain?: boolean;
}

export interface ApacheBalancerPool {
  id: string;
  name: string;
  algorithm: 'byrequests' | 'bytraffic' | 'bybusyness' | 'heartbeat' | 'unknown';
  members: ApacheBalancerMember[];
  definedInFile: string;
  fileRelativePath: string;
  rawSnippet: string;
}

export interface ApacheProxyModuleRequirement {
  name: string;
  moduleName: string;
  isLoaded: boolean;
  isAvailable: boolean;
  purpose: string;
  purpose_fa: string;
  requiredFor: string;
}

export interface ApacheProxySummary {
  totalRoutes: number;
  totalBalancers: number;
  totalBalancerMembers: number;
  websocketRoutesCount: number;
  sslBackendCount: number;
  routes: ApacheProxyRoute[];
  balancers: ApacheBalancerPool[];
  moduleStatus: ApacheProxyModuleRequirement[];
  allRequiredModulesLoaded: boolean;
  missingModules: string[];
  warnings: string[];
}

export interface CreateApacheProxyRouteParams {
  vhostId?: string;
  siteName?: string;
  targetConfFile?: string;
  path: string;
  backendUrl: string;
  preserveHost: boolean;
  websocketSupport: boolean;
  timeout?: number;
  connectTimeout?: number;
  sslBackend: boolean;
  sslVerify?: boolean;
  customHeaders?: { name: string; value: string }[];
  isBalancer?: boolean;
  balancerName?: string;
  balancerAlgorithm?: 'byrequests' | 'bytraffic' | 'bybusyness';
  balancerMembers?: { url: string; loadfactor?: number }[];
  autoEnableModules?: boolean;
}

export interface ApacheModuleItem {
  name: string;
  rawName: string;
  moduleSymbol?: string;
  filename?: string;
  type: 'shared' | 'static';
  status: 'loaded' | 'enabled' | 'available' | 'disabled';
  isRequiredByConfig: boolean;
  requiredByDirectives: string[];
  category: 'core' | 'proxy' | 'security' | 'performance' | 'auth' | 'rewrite' | 'mpm' | 'other';
  descriptionEn: string;
  descriptionFa: string;
  sourceConfigPath?: string;
}

export interface ApacheMpmDetails {
  activeMpm: string;
  availableMpms: string[];
  isThreaded: boolean;
  mpmConfigPath?: string;
  workers: number;
  threadsPerChild?: number;
  maxRequestWorkers?: number;
  compatibilityWarning?: string;
  compatibilityWarning_fa?: string;
}

export interface ApacheModulesSummary {
  activeMpm: ApacheMpmDetails;
  totalModules: number;
  loadedCount: number;
  availableCount: number;
  disabledCount: number;
  staticCount: number;
  requiredCount: number;
  modules: ApacheModuleItem[];
  categories: string[];
  syntaxValid: boolean;
  syntaxOutput?: string;
}

export interface SwitchApacheMpmParams {
  targetMpm: 'event' | 'worker' | 'prefork' | string;
}

export interface ApacheCertificateAssociatedVHost {
  vhostId: string;
  serverName: string;
  definedInFile: string;
  port: number;
  sslEngine: boolean;
  h2Enabled: boolean;
  hstsEnabled: boolean;
  sslProtocol?: string;
  cipherSuite?: string;
}

export interface ApacheCertificateDetails {
  id: string;
  primaryDomain: string;
  allDomains: string[];
  certPath: string;
  keyPath?: string;
  chainPath?: string;
  caPath?: string;
  keyExists: boolean;
  certExists: boolean;
  certReadable: boolean;
  keyReadable: boolean;
  issuer: string;
  subject: string;
  validFrom: string;
  validTo: string;
  daysRemaining: number;
  status: 'valid' | 'expiring_soon' | 'expired' | 'unreadable' | 'missing';
  isSelfSigned: boolean;
  isWildcard: boolean;
  signatureAlgorithm?: string;
  serialNumber?: string;
  fingerprintSha256?: string;
  associatedVHosts: ApacheCertificateAssociatedVHost[];
  sourceType: 'configured_vhost' | 'configured_global' | 'letsencrypt_storage' | 'system_cert';
}

export interface ApacheSslSummary {
  totalCertificates: number;
  validCertificates: number;
  expiringSoonCertificates: number;
  expiredCertificates: number;
  selfSignedCertificates: number;
  missingOrUnreadableCertificates: number;
  modSslLoaded: boolean;
  modSocacheLoaded: boolean;
  http2Loaded: boolean;
  vhostsWithSslCount: number;
  vhostsWithoutSslCount: number;
  certificates: ApacheCertificateDetails[];
  warnings: string[];
}

export interface GenerateApacheSelfSignedCertParams {
  domain: string;
  days?: number;
  country?: string;
  organization?: string;
  vhostId?: string;
}

export interface AttachApacheSslCertParams {
  vhostId: string;
  certPath: string;
  keyPath: string;
  chainPath?: string;
  enableHttp2?: boolean;
  enableHsts?: boolean;
}

// ==========================================
// APACHE MANAGEMENT PHASE 8: LOGS & LIVE TAIL
// ==========================================

export type ApacheLogType = 'access' | 'error' | 'transfer' | 'custom';

export interface ApacheDiscoveredLogFile {
  id: string;
  filePath: string;
  type: ApacheLogType;
  scope: 'global' | 'virtualhost' | 'directory';
  associatedServerName?: string;
  associatedVHostId?: string;
  definedInFile?: string;
  exists: boolean;
  isReadable: boolean;
  sizeBytes: number;
  sizeHuman: string;
  lastModified?: string;
  lineCount?: number;
  format?: string;
  logLevel?: string;
  isPiped?: boolean;
  pipedCommand?: string;
}

export interface ApacheParsedAccessLogEntry {
  id: string;
  raw: string;
  type: 'access';
  clientIp?: string;
  remoteUser?: string;
  timestamp?: string;
  method?: string;
  uri?: string;
  protocol?: string;
  statusCode?: number;
  statusCategory?: '2xx' | '3xx' | '4xx' | '5xx' | 'other';
  bytesSent?: number;
  referer?: string;
  userAgent?: string;
  virtualHost?: string;
}

export interface ApacheParsedErrorLogEntry {
  id: string;
  raw: string;
  type: 'error';
  timestamp?: string;
  module?: string;
  level: string;
  pid?: number;
  tid?: string;
  clientIp?: string;
  clientPort?: number;
  errorCode?: string;
  message: string;
}

export type ApacheLogEntry = ApacheParsedAccessLogEntry | ApacheParsedErrorLogEntry;

export interface ApacheLogStreamResponse {
  filePath: string;
  logType: 'access' | 'error' | 'custom';
  totalLinesScanned: number;
  returnedLines: number;
  entries: ApacheLogEntry[];
  stats: {
    totalEntries: number;
    count2xx: number;
    count3xx: number;
    count4xx: number;
    count5xx: number;
    countErrors: number;
    countWarns: number;
    uniqueIpsCount: number;
    topIps: { ip: string; count: number }[];
    topUris: { uri: string; count: number }[];
    topStatusCodes: { code: number; count: number }[];
    topErrorModules?: { module: string; count: number }[];
    topErrorCodes?: { code: string; count: number }[];
  };
  fileMetadata: {
    exists: boolean;
    sizeBytes: number;
    sizeHuman: string;
    lastModified?: string;
  };
}

export interface ApacheLogsDiscoverySummary {
  totalLogFiles: number;
  accessLogFilesCount: number;
  errorLogFilesCount: number;
  availableLogFiles: ApacheDiscoveredLogFile[];
  warnings: string[];
  envVars: Record<string, string>;
}

// ==========================================
// APACHE MANAGEMENT PHASE 9: SAFE CONFIG EDITOR, SYNTAX TEST, BACKUPS & SERVICE MANAGEMENT
// ==========================================

export interface ApacheConfigFileBackup {
  id: string;
  backupPath: string;
  originalPath: string;
  timestamp: string;
  sizeBytes: number;
  sizeHuman: string;
}

export interface ApacheEditorSaveResult {
  success: boolean;
  filePath: string;
  backupCreated?: string;
  syntaxTestPassed: boolean;
  syntaxOutput: string;
  serviceReloaded: boolean;
  reloadOutput?: string;
  error?: string;
}

export interface ApacheEditorTestResult {
  isValid: boolean;
  output: string;
  error?: string;
  warnings?: string[];
}

export type ApacheServiceAction =
  | 'start'
  | 'stop'
  | 'restart'
  | 'reload'
  | 'graceful'
  | 'enable'
  | 'disable'
  | 'status';

export interface ApacheServiceActionResult {
  success: boolean;
  action: ApacheServiceAction;
  serviceName: string;
  serviceManager: string;
  output: string;
  activeState?: string;
  error?: string;
}

// ==========================================
// APACHE MANAGEMENT PHASE 10: ADVANCED SECURITY AUDIT, HARDENING GENERATOR & BENCHMARK COMPLIANCE
// ==========================================

export type ApacheSecurityCategory =
  | 'information_disclosure'
  | 'headers'
  | 'ssl'
  | 'dos_limits'
  | 'access_control'
  | 'permissions';

export type ApacheSecuritySeverity = 'critical' | 'warning' | 'info';

export interface ApacheSecurityAuditItem {
  id: string;
  category: ApacheSecurityCategory;
  title: string;
  title_en: string;
  severity: ApacheSecuritySeverity;
  passed: boolean;
  currentValue: string;
  recommendedValue: string;
  description: string;
  description_en: string;
  impact: string;
  impact_en: string;
  remediationSnippet: string;
  affectedFiles: string[];
}

export interface ApacheSecurityAuditReport {
  testedAt: string;
  totalChecks: number;
  passedCount: number;
  warningCount: number;
  criticalCount: number;
  infoCount: number;
  overallScore: number;
  runtimeWorkerUser: string;
  runtimeMasterUser: string;
  discoveredInstances: ApacheInstanceInfo[];
  activeInstanceConf: string;
  items: ApacheSecurityAuditItem[];
  suggestedHardeningSnippet: string;
}

export interface ApacheSecurityApplyFixResult {
  success: boolean;
  filePath: string;
  backupCreated?: string;
  syntaxTestPassed: boolean;
  syntaxOutput: string;
  serviceReloaded: boolean;
  reloadOutput?: string;
  error?: string;
}

// ==========================================
// APACHE MANAGEMENT PHASE 11: PERFORMANCE & TELEMETRY
// ==========================================
export interface ApacheScoreboardStats {
  raw: string;
  totalSlots: number;
  waitingForConnection: number;
  startingUp: number;
  readingRequest: number;
  sendingReply: number;
  keepalive: number;
  dnsLookup: number;
  closingConnection: number;
  logging: number;
  gracefullyFinishing: number;
  idleCleanup: number;
  openSlot: number;
  activeWorkersCount: number;
  utilizationPercent: number;
}

export interface ApacheModStatusTelemetry {
  isStatusAvailable: boolean;
  totalAccesses: number;
  totalKBytes: number;
  totalMBytes: number;
  uptime: number;
  uptimeHuman: string;
  reqPerSec: number;
  bytesPerSec: number;
  bytesPerReq: number;
  busyWorkers: number;
  idleWorkers: number;
  cpuLoad: number;
  connsTotal: number;
  connsAsyncWriting: number;
  connsAsyncKeepAlive: number;
  connsAsyncClosing: number;
  testedAt: string;
}

export interface ApacheCompressionStatus {
  deflateEnabled: boolean;
  brotliEnabled: boolean;
  compressionLevel: number;
  compressedMimeTypes: string[];
  recommendedSnippet: string;
}

export interface ApacheCacheStatus {
  expiresEnabled: boolean;
  headersEnabled: boolean;
  diskCacheEnabled: boolean;
  defaultExpiresHuman: string;
  recommendedSnippet: string;
}

export interface ApacheMpmTuningConfig {
  activeMpm: string;
  hardware: {
    totalRamMb: number;
    availRamMb: number;
    cpuCores: number;
    averageWorkerRssMb: number;
    currentActiveWorkers: number;
  };
  currentDirectives: {
    startServers: number;
    threadsPerChild: number;
    maxRequestWorkers: number;
    serverLimit: number;
    maxConnectionsPerChild: number;
  };
  recommendedDirectives: {
    startServers: number;
    minSpareThreads: number;
    maxSpareThreads: number;
    threadsPerChild: number;
    maxRequestWorkers: number;
    serverLimit: number;
    maxConnectionsPerChild: number;
  };
  recommendedSnippet: string;
}

export interface ApachePerformanceReport {
  testedAt: string;
  isStatusModuleLoaded: boolean;
  isStatusAvailable: boolean;
  telemetry: ApacheModStatusTelemetry | null;
  scoreboard: ApacheScoreboardStats | null;
  compression: ApacheCompressionStatus;
  cache: ApacheCacheStatus;
  mpmTuning: ApacheMpmTuningConfig;
  error?: string;
}

export interface ApachePerformanceTuneResult {
  success: boolean;
  filePath: string;
  syntaxTestPassed: boolean;
  syntaxOutput: string;
  serviceReloaded: boolean;
  error?: string;
}

// ==========================================
// APACHE MANAGEMENT PHASE 12: REWRITE, .HTACCESS & ACCESS CONTROL
// ==========================================
export interface ApacheHtaccessFile {
  filePath: string;
  directory: string;
  sizeBytes: number;
  lineCount: number;
  permissions?: string;
  owner?: string;
  allowOverrideSetting?: string;
  isEffective: boolean;
  contentSnippet?: string;
  fullContent?: string;
  hasRewriteEngine: boolean;
  hasAuthBasic: boolean;
  hasErrorDocument: boolean;
  hasRequireDirectives: boolean;
  error?: string;
}

export interface ApacheRewriteRuleItem {
  id: string;
  name: string;
  description: string;
  category: 'https_redirect' | 'canonical_domain' | 'custom_redirect' | 'spa_routing' | 'hotlink_protection' | 'bad_bot_block' | 'custom';
  enabled: boolean;
  conditions: string[];
  rule: string;
  flags: string;
  rawSnippet: string;
}

export interface ApacheBasicAuthProtectedArea {
  id: string;
  targetPath: string;
  targetType: 'directory' | 'location';
  authName: string;
  authType: string;
  authUserFile: string;
  requireDirective: string;
  users: string[];
  configuredInFile: string;
}

export interface ApacheCustomErrorDoc {
  statusCode: number;
  reason: string;
  actionType: 'path' | 'url' | 'message';
  target: string;
  configuredInFile?: string;
}

export interface ApacheIpAccessRule {
  id: string;
  targetPath: string;
  type: 'allow' | 'deny';
  ipOrSubnet: string;
  comment?: string;
}

export interface ApacheRewriteHtaccessSummary {
  testedAt: string;
  isRewriteModuleLoaded: boolean;
  isAuthBasicLoaded: boolean;
  globalAllowOverride: string;
  htaccessFiles: ApacheHtaccessFile[];
  protectedAreas: ApacheBasicAuthProtectedArea[];
  configuredErrorDocs: ApacheCustomErrorDoc[];
  defaultRewritePresets: ApacheRewriteRuleItem[];
  error?: string;
}

export interface ApacheDeployRewriteResult {
  success: boolean;
  filePath: string;
  backupCreated?: string;
  syntaxTestPassed: boolean;
  syntaxOutput: string;
  serviceReloaded: boolean;
  error?: string;
}

export interface NginxConfigFileNode {
  filePath: string;
  relativePath: string;
  sizeBytes: number;
  lineCount: number;
  permissions?: string;
  owner?: string;
  includedFrom?: string;
  level: number;
  includesCount: number;
  serverBlocksCount: number;
  upstreamsCount: number;
  hasHttpBlock: boolean;
  hasStreamBlock: boolean;
  hasEventsBlock: boolean;
  contentSnippet?: string;
  fullContent?: string;
  error?: string;
}

export interface NginxConfigTopologyTree {
  mainConfigPath: string;
  prefixPath: string;
  totalFiles: number;
  totalLines: number;
  files: NginxConfigFileNode[];
  detectedContexts: {
    hasEvents: boolean;
    hasHttp: boolean;
    hasStream: boolean;
    totalServerBlocks: number;
    totalUpstreams: number;
    totalLocations: number;
  };
  warnings: string[];
}

export interface NginxServerBlockLocation {
  path: string;
  proxyPass?: string;
  root?: string;
  alias?: string;
  tryFiles?: string;
  websocketSupport?: boolean;
  fastcgiPass?: string;
  returnDirective?: string;
}

export interface NginxServerBlock {
  id: string;
  context: 'http' | 'stream';
  serverNames: string[];
  primaryDomain: string;
  listens: {
    raw: string;
    port: number;
    isSsl: boolean;
    isHttp2: boolean;
    isHttp3: boolean;
    isDefaultServer: boolean;
    isIpv6: boolean;
    ip?: string;
  }[];
  rootPath?: string;
  indexFiles?: string[];
  sslCertificate?: string;
  sslCertificateKey?: string;
  sslEnabled: boolean;
  locations: NginxServerBlockLocation[];
  definedInFile: string;
  fileRelativePath: string;
  lineStart?: number;
  lineEnd?: number;
  isEnabled: boolean;
  rawBlockSnippet: string;
}

export interface NginxSitesSummary {
  totalSites: number;
  activeSites: number;
  disabledSites: number;
  sslSites: number;
  proxySites: number;
  staticSites: number;
  streamSites: number;
  sites: NginxServerBlock[];
  warnings: string[];
}

export interface NginxUpstreamServer {
  address: string;
  port?: number;
  weight?: number;
  maxFails?: number;
  failTimeout?: string;
  isBackup?: boolean;
  isDown?: boolean;
  isUnixSocket?: boolean;
  isResolvingDomain?: boolean;
}

export interface NginxUpstreamPool {
  id: string;
  name: string;
  context: 'http' | 'stream';
  algorithm: 'round-robin' | 'least_conn' | 'ip_hash' | 'hash' | 'random' | 'unknown';
  hashKey?: string;
  keepalive?: number;
  servers: NginxUpstreamServer[];
  definedInFile: string;
  fileRelativePath: string;
  rawSnippet: string;
}

export interface NginxReverseProxyRoute {
  id: string;
  sitePrimaryDomain: string;
  siteFileRelativePath: string;
  locationPath: string;
  proxyPassTarget: string;
  matchedUpstreamName?: string;
  isUpstream: boolean;
  websocketEnabled: boolean;
  proxySetHeaders: { [key: string]: string };
  proxyReadTimeout?: string;
  proxyConnectTimeout?: string;
  sslVerify: boolean;
}

export interface NginxProxySummary {
  totalUpstreams: number;
  totalUpstreamServers: number;
  totalProxyRoutes: number;
  websocketRoutesCount: number;
  upstreams: NginxUpstreamPool[];
  proxyRoutes: NginxReverseProxyRoute[];
  warnings: string[];
}

export interface NginxCertificateAssociatedSite {
  siteId: string;
  serverName: string;
  definedInFile: string;
  ports: number[];
}

export interface NginxCertificateDetails {
  id: string;
  primaryDomain: string;
  allDomains: string[];
  certPath: string;
  keyPath?: string;
  keyExists: boolean;
  certExists: boolean;
  certReadable: boolean;
  keyReadable: boolean;
  issuer: string;
  subject: string;
  validFrom: string;
  validTo: string;
  daysRemaining: number;
  status: 'valid' | 'expiring_soon' | 'expired' | 'unreadable' | 'missing';
  isSelfSigned: boolean;
  isWildcard: boolean;
  signatureAlgorithm?: string;
  serialNumber?: string;
  fingerprintSha256?: string;
  associatedSites: NginxCertificateAssociatedSite[];
}

export interface NginxSslSummary {
  totalCertificates: number;
  validCertificates: number;
  expiringSoonCertificates: number;
  expiredCertificates: number;
  selfSignedCertificates: number;
  missingOrUnreadableCertificates: number;
  certificates: NginxCertificateDetails[];
  warnings: string[];
}

export type NginxLogType = 'access' | 'error' | 'combined' | 'stream' | 'custom';

export interface NginxDiscoveredLogFile {
  id: string;
  filePath: string;
  type: 'access' | 'error' | 'stream';
  scope: 'global' | 'server_block';
  associatedServerName?: string;
  associatedSiteId?: string;
  definedInFile?: string;
  exists: boolean;
  isReadable: boolean;
  sizeBytes: number;
  sizeHuman: string;
  lastModified?: string;
  lineCount?: number;
  format?: string;
}

export interface NginxParsedAccessLogEntry {
  id: string;
  raw: string;
  type: 'access';
  clientIp?: string;
  timestamp?: string;
  method?: string;
  uri?: string;
  protocol?: string;
  statusCode?: number;
  statusCategory?: '2xx' | '3xx' | '4xx' | '5xx' | 'other';
  bytesSent?: number;
  referer?: string;
  userAgent?: string;
  requestTimeSec?: number;
  upstreamResponseTimeSec?: number;
  upstreamAddr?: string;
  pipe?: string;
}

export interface NginxParsedErrorLogEntry {
  id: string;
  raw: string;
  type: 'error';
  timestamp?: string;
  level: 'emerg' | 'alert' | 'crit' | 'error' | 'warn' | 'notice' | 'info' | 'debug';
  pid?: number;
  tid?: number;
  clientIp?: string;
  serverDomain?: string;
  requestUri?: string;
  upstream?: string;
  host?: string;
  message: string;
}

export type NginxLogEntry = NginxParsedAccessLogEntry | NginxParsedErrorLogEntry;

export interface NginxLogStreamResponse {
  filePath: string;
  logType: 'access' | 'error' | 'stream';
  totalLinesScanned: number;
  returnedLines: number;
  entries: NginxLogEntry[];
  stats: {
    totalEntries: number;
    count2xx: number;
    count3xx: number;
    count4xx: number;
    count5xx: number;
    countErrors: number;
    countWarns: number;
    uniqueIpsCount: number;
    topIps: { ip: string; count: number }[];
    topUris: { uri: string; count: number }[];
    topStatusCodes: { code: number; count: number }[];
  };
  fileMetadata: {
    exists: boolean;
    sizeBytes: number;
    sizeHuman: string;
    lastModified?: string;
  };
}

export interface NginxLogsDiscoverySummary {
  totalLogFiles: number;
  accessLogFilesCount: number;
  errorLogFilesCount: number;
  availableLogFiles: NginxDiscoveredLogFile[];
  warnings: string[];
}

export interface NginxNewSiteConfig {
  domain: string;
  serverNames?: string[];
  port: number;
  isDefaultServer?: boolean;
  enableSsl?: boolean;
  sslCertPath?: string;
  sslKeyPath?: string;
  forceHttpsRedirect?: boolean;
  siteType: 'proxy' | 'static' | 'custom';
  // Reverse Proxy options
  proxyPassUrl?: string;
  enableWebSocket?: boolean;
  standardHeaders?: boolean;
  proxyTimeoutSec?: number;
  proxyBuffering?: boolean;
  // Static options
  documentRoot?: string;
  indexFiles?: string;
  enableSpaFallback?: boolean;
  enableAutoindex?: boolean;
  // Security & Performance
  clientMaxBodySize?: string;
  enableGzip?: boolean;
  enableSecurityHeaders?: boolean;
  customDirectives?: string;
  customConfigSnippet?: string;
  autoReloadService?: boolean;
}

export interface NginxSiteTestResult {
  success: boolean;
  isValid: boolean;
  testOutput: string;
  generatedConfig: string;
  targetFilePath: string;
  error?: string;
}

export interface NginxSiteDeployResult {
  success: boolean;
  deployedFilePath: string;
  symlinkPath?: string;
  syntaxTestPassed: boolean;
  syntaxOutput: string;
  serviceReloaded: boolean;
  reloadOutput?: string;
  error?: string;
}

export interface NginxConfigFileBackup {
  id: string;
  backupPath: string;
  originalPath: string;
  timestamp: string;
  sizeBytes: number;
  sizeHuman: string;
}

export interface NginxEditorSaveResult {
  success: boolean;
  filePath: string;
  backupCreated?: string;
  syntaxTestPassed: boolean;
  syntaxOutput: string;
  serviceReloaded: boolean;
  reloadOutput?: string;
  error?: string;
}

export interface NginxEditorTestResult {
  isValid: boolean;
  output: string;
  error?: string;
}

export type NginxSecurityCategory =
  | 'headers'
  | 'ssl'
  | 'information_disclosure'
  | 'dos_limits'
  | 'access_control'
  | 'permissions';

export type NginxSecuritySeverity = 'critical' | 'warning' | 'info' | 'pass';

export interface NginxSecurityAuditItem {
  id: string;
  category: NginxSecurityCategory;
  title: string;
  title_en: string;
  severity: NginxSecuritySeverity;
  passed: boolean;
  currentValue?: string;
  recommendedValue: string;
  description: string;
  description_en: string;
  impact: string;
  impact_en: string;
  remediationSnippet: string;
  affectedFiles?: string[];
}

export interface NginxSecurityAuditReport {
  testedAt: string;
  overallScore: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
  totalChecks: number;
  passedChecks: number;
  warningChecks: number;
  criticalChecks: number;
  infoChecks: number;
  serverUser?: string;
  workerUser?: string;
  isWorkerRoot: boolean;
  targetConfPath?: string;
  items: NginxSecurityAuditItem[];
  hardeningSnippet: string;
}

export interface NginxSecurityApplyFixResult {
  success: boolean;
  filePath: string;
  backupCreated?: string;
  syntaxTestPassed: boolean;
  syntaxOutput: string;
  serviceReloaded: boolean;
  reloadOutput?: string;
  error?: string;
}

export interface RemoteServerTagSummary {
  tag: string;
  count: number;
}

export interface ServerCategory {
  id: string;
  name: string;
  name_fa?: string;
  description?: string;
  color?: string;
  serverCount?: number;
  is_default?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface LinuxServerDiskMetric {
  filesystem: string;
  mount: string;
  sizeBytes: number;
  usedBytes: number;
  availBytes: number;
  usagePercent: number;
  sizeHuman: string;
  usedHuman: string;
  availHuman: string;
}

export interface LinuxServerNetMetric {
  interface: string;
  rxBytes: number;
  txBytes: number;
  rxPackets: number;
  txPackets: number;
  rxHuman: string;
  txHuman: string;
}

export interface LinuxServerProcessMetric {
  pid: number;
  user: string;
  cpuPercent: number;
  memPercent: number;
  command: string;
}

export interface LinuxServerLiveMetrics {
  timestamp: number;
  host: string;
  port: number;
  hostname: string;
  uptimeSeconds: number;
  uptimeFormatted: string;
  os: {
    system: string;
    kernel: string;
    arch: string;
    distro: string;
  };
  cpu: {
    usagePercent: number;
    cores: number;
    model: string;
    loadAvg: [number, number, number];
  };
  memory: {
    totalBytes: number;
    usedBytes: number;
    freeBytes: number;
    availableBytes: number;
    usagePercent: number;
    totalHuman: string;
    usedHuman: string;
    freeHuman: string;
    swapTotalBytes: number;
    swapUsedBytes: number;
    swapUsagePercent: number;
    swapTotalHuman: string;
    swapUsedHuman: string;
  };
  disks: LinuxServerDiskMetric[];
  networks: LinuxServerNetMetric[];
  processes: LinuxServerProcessMetric[];
}

export interface LinuxServiceWatchdogRule {
  id: string;
  serviceName: string;
  enabled: boolean;
  checkIntervalSeconds: number;
  maxRestartAttempts: number;
  cooldownPeriodSeconds: number;
  rebootOnPersistentFailure: boolean;
  rebootCooldownMinutes: number;
  minUptimeBeforeRebootMinutes: number;
  maxRebootsPerDay?: number;
  customPreRestartCommand?: string;
  createdAt: string;
  updatedAt: string;
  // Live state returned from destination Linux host
  status?: 'active' | 'inactive' | 'recovering' | 'anti_loop_halted' | 'failed' | 'unknown';
  consecutiveFailures?: number;
  lastCheckTimestamp?: number;
  lastRestartTimestamp?: number;
  lastRebootTimestamp?: number;
  lastActionMessage?: string;
  systemdUnitActive?: boolean;
}

export type LinuxDirectoryActionType = 'cleanup' | 'backup' | 'size_cap' | 'sync';

export interface LinuxDirectoryPolicyRule {
  id: string;
  name: string;
  targetPath: string;
  actionType: LinuxDirectoryActionType;
  enabled: boolean;
  schedulePreset: 'hourly' | 'every_6h' | 'daily' | 'weekly' | 'monthly' | 'custom';
  scheduleCron: string;
  // Retention & Cleanup options
  cleanupAgeDays?: number;
  cleanupFilePattern?: string;
  cleanupRemoveEmptyDirs?: boolean;
  // Backup & Archive options
  backupFormat?: 'tar.gz' | 'tar.bz2' | 'tar.xz' | 'zip';
  backupDestinationPath?: string;
  backupKeepSourceFiles?: boolean;
  backupPreserveAll?: boolean;
  backupMaxRetainedCount?: number;
  // Size-Capped Pruning options
  sizeCapMb?: number;
  // Directory Sync / Mirror options
  syncDestinationPath?: string;
  syncDeleteExtraneous?: boolean;
  // Live Status & Audit
  lastRunAt?: string;
  lastRunStatus?: 'success' | 'failed' | 'running' | 'never';
  lastRunMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LinuxSystemService {
  name: string;
  loadState: string;
  activeState: string;
  subState: string;
  unitFileState?: string;
  description: string;
  hasWatchdog?: boolean;
  watchdogStatus?: 'active' | 'inactive' | 'recovering' | 'anti_loop_halted' | 'failed' | 'unknown';
}

export interface LinuxSystemGroup {
  name: string;
  gid: number;
  members: string[];
}

export interface LinuxSystemUser {
  username: string;
  uid: number;
  gid: number;
  comment: string;
  homeDir: string;
  shell: string;
  isSystem: boolean;
  primaryGroup?: string;
  groups?: string[];
  isLocked?: boolean;
  expireDate?: string;
  isExpired?: boolean;
  daysUntilExpire?: number | null;
  mustChangePassword?: boolean;
}

export interface LinuxUserSecurityInfo {
  username: string;
  uid?: number;
  gid?: number;
  comment?: string;
  shell?: string;
  homeDir?: string;
  groups?: string[];
  isLocked: boolean;
  status: 'active' | 'locked' | 'password_expired' | 'no_password';
  lastPasswordChange: string;
  mustChangePassword: boolean;
  passwordExpires: string;
  passwordInactive: string;
  accountExpires: string;
  isExpired: boolean;
  daysUntilExpire: number | null;
  expiryStatusText: string;
  minDaysBetweenChange: number;
  maxDaysBetweenChange: number;
  warnDaysBeforeExpire: number;
  lastLogin: {
    ip: string;
    port?: string;
    time: string;
    tty: string;
  } | null;
  loginHistory: Array<{
    tty: string;
    ip: string;
    loginTime: string;
    logoutTime: string;
    duration: string;
    stillLoggedIn: boolean;
  }>;
  uniqueIps: string[];
  activeSessions: Array<{
    tty: string;
    from: string;
    loginTime: string;
    idleTime: string;
    what: string;
  }>;
}

export interface LinuxLoggedInUser {
  user: string;
  tty: string;
  from: string;
  loginTime: string;
  idleTime: string;
  what: string;
}

export type LinuxNetworkStackType =
  | 'networkmanager'
  | 'netplan'
  | 'systemd-networkd'
  | 'ifupdown'
  | 'network-scripts'
  | 'wicked'
  | 'ip-fallback'
  | 'unknown';

export type LinuxDnsManagerType =
  | 'systemd-resolved'
  | 'resolvconf'
  | 'networkmanager'
  | 'static-resolv-conf'
  | 'unknown';

export type LinuxNetworkInterfaceType =
  | 'physical'
  | 'virtual'
  | 'bridge'
  | 'bond'
  | 'vlan'
  | 'tunnel'
  | 'loopback'
  | 'other';

export interface LinuxNetworkAddressEntry {
  ip: string;
  cidr: number;
  scope?: string;
  broadcast?: string;
  dynamic?: boolean;
}

export interface LinuxNetworkInterfaceDetail {
  name: string;
  state: 'UP' | 'DOWN' | 'UNKNOWN';
  linkState?: 'carrier' | 'no-carrier' | 'dormant' | 'unknown';
  type?: LinuxNetworkInterfaceType;
  mac: string;
  ipv4: string;
  ipv4List?: LinuxNetworkAddressEntry[];
  netmask: string;
  cidr: number;
  ipv6: string;
  ipv6List?: LinuxNetworkAddressEntry[];
  gateway: string;
  dns?: string[];
  ipMode?: 'dhcp' | 'static' | 'unconfigured';
  mtu: number;
  speed?: string;
  duplex?: string;
  rxBytes: number;
  txBytes: number;
  rxPackets?: number;
  txPackets?: number;
  rxErrors?: number;
  txErrors?: number;
  rxDropped?: number;
  txDropped?: number;
  isManagement?: boolean;
  isDefaultRoute?: boolean;
  driver?: string;
}

export interface LinuxNetworkStackInfo {
  distroId: string;
  distroName: string;
  distroVersion: string;
  initSystem: string;
  activeStack: LinuxNetworkStackType;
  availableStacks: LinuxNetworkStackType[];
  activeService: string;
  dnsManager: LinuxDnsManagerType;
  configuredDns: string[];
  effectiveDns: string[];
  defaultGateway: string;
  defaultInterface: string;
  managementInterface: string;
  managementClientIp: string;
  configFiles: string[];
}

export interface LinuxInterfaceConfigPayload {
  state?: 'UP' | 'DOWN';
  ipMode?: 'dhcp' | 'static';
  ipv4Mode?: 'dhcp' | 'static';
  ipv4?: string;
  cidr?: number;
  gateway?: string;
  dns?: string[];
  mtu?: number;
  ipv6Mode?: 'disabled' | 'auto' | 'static';
  ipv6?: string;
  ipv6Prefix?: number;
}

export interface LinuxSystemDetailedInfo {
  distro: string;
  distroVersion: string;
  distroId: string;
  kernelRelease: string;
  kernelVersion: string;
  arch: string;
  hostname: string;
  fqdn: string;
  bootTime: string;
  uptime: string;
  currentSshPort: number;
  proxy: {
    httpProxy: string;
    httpsProxy: string;
    ftpProxy: string;
    noProxy: string;
    enabled: boolean;
  };
}

export interface LinuxProxyConfig {
  httpProxy: string;
  httpsProxy: string;
  ftpProxy: string;
  noProxy: string;
  enabled: boolean;
}

export interface LinuxBlockDevice {
  name: string;
  size: string;
  type: string;
  mountpoint: string | null;
  fstype: string | null;
  label?: string | null;
}

export interface LinuxMountedFilesystem {
  mountPoint: string;
  device: string;
  fsType: string;
  totalSize: string;
  usedSize: string;
  freeSize: string;
  usagePercent: number;
  status: 'Mounted' | 'Unmounted';
  isReadOnly: boolean;
  isLvm: boolean;
  lvName: string | null;
  vgName: string | null;
  options?: string;
}

export interface LinuxPartition {
  name: string;
  size: string;
  fsType: string | null;
  mountPoint: string | null;
  uuid: string | null;
  partLabel: string | null;
  isInLvm: boolean;
}

export interface LinuxPhysicalDisk {
  name: string;
  model: string | null;
  serial: string | null;
  size: string;
  type: string; // 'disk'
  mediaType: 'SSD' | 'HDD' | 'NVMe' | 'Unknown';
  transport: string | null; // 'sata' | 'nvme' | 'scsi' | 'virtio' | 'usb'
  health: string | null;
  partitionCount: number;
  isUsed: boolean;
  isInLvm: boolean;
  isAvailable: boolean; // "New / Available" (no partitions, no mounts, not in LVM)
  partitions: LinuxPartition[];
}

export interface LinuxPhysicalVolume {
  name: string;
  device: string;
  parentDisk: string;
  size: string;
  allocated: string;
  free: string;
  vgName: string;
  format?: string;
  status: string;
}

export interface LinuxVolumeGroup {
  name: string;
  totalSize: string;
  allocatedSize: string;
  freeSize: string;
  pvCount: number;
  lvCount: number;
  pvs: string[];
  lvs: string[];
}

export interface LinuxLogicalVolume {
  name: string;
  vgName: string;
  path: string;
  size: string;
  fsType: string | null;
  mountPoint: string | null;
  usedSize?: string;
  freeSize?: string;
  usagePercent?: number;
  isMounted: boolean;
  isReadOnly?: boolean;
  status: string;
}

export interface LinuxStorageSummary {
  totalDiskCount: number;
  availableDiskCount: number;
  totalMountedCount: number;
  totalVgCount: number;
  totalLvCount: number;
  totalStorageHuman?: string;
  usedStorageHuman?: string;
}

export interface LinuxStorageOverview {
  filesystems: LinuxMountedFilesystem[];
  physicalDisks: LinuxPhysicalDisk[];
  physicalVolumes: LinuxPhysicalVolume[];
  volumeGroups: LinuxVolumeGroup[];
  logicalVolumes: LinuxLogicalVolume[];
  lvmInstalled: boolean;
  summary: LinuxStorageSummary;
  // Backward compatibility fields
  pvs: LinuxLvmPv[];
  vgs: LinuxLvmVg[];
  lvs: LinuxLvmLv[];
  availableDisks: LinuxRawDisk[];
}

export interface LinuxLvmPv {
  name: string;
  vgName: string;
  size: string;
  free: string;
  used: string;
  format?: string;
  device?: string;
  parentDisk?: string;
}

export interface LinuxLvmVg {
  name: string;
  pvCount: number;
  lvCount: number;
  size: string;
  free: string;
  allocatedSize?: string;
  pvs?: string[];
  lvs?: string[];
}

export interface LinuxLvmLv {
  name: string;
  vgName: string;
  path: string;
  size: string;
  mountPoint?: string | null;
  fsType?: string | null;
  usagePercent?: number;
  isMounted?: boolean;
  isReadOnly?: boolean;
  usedSize?: string;
  freeSize?: string;
}

export interface LinuxRawDisk {
  name: string;
  size: string;
  type: string;
  fstype?: string | null;
  mountpoint?: string | null;
  model?: string;
  isInLvm?: boolean;
  isAvailable?: boolean;
}

export type LinuxLvmOverview = LinuxStorageOverview;

export interface LinuxDiskFormatMountPayload {
  diskPath: string; // e.g. "/dev/sdb"
  partition?: boolean; // true to create GPT partition
  fsType: 'ext4' | 'xfs' | 'btrfs';
  mountPath: string; // e.g. "/data" or "/backup"
  label?: string;
  persistInFstab?: boolean;
}

export interface LinuxLvmExtendPayload {
  lvPath: string;
  vgName: string;
  addSize: string; // e.g. "10G" or "100%FREE"
  diskToAddToVg?: string; // Optional raw disk e.g. "/dev/sdb" to pvcreate & vgextend
  fsType?: string;
  mountPoint?: string;
}

export interface LinuxLvmCreatePayload {
  isNewVg: boolean;
  vgName: string;
  selectedDisks?: string[]; // raw disks to pvcreate and use for VG
  lvName: string;
  size: string; // e.g. "20G" or "100%FREE"
  fsType: 'ext4' | 'xfs' | 'btrfs';
  mountPath?: string;
  persistInFstab?: boolean;
}

export interface LinuxLvmCreateVgPayload {
  vgName: string;
  selectedDisks: string[]; // block devices e.g. ["/dev/sdb", "/dev/sdc"]
  peSize?: string; // e.g. "4M", "8M", "16M"
  force?: boolean;
}

export interface LinuxLvmShrinkPayload {
  lvPath: string;
  vgName: string;
  reduceAmount: string; // e.g. "5G"
  mountPoint?: string;
  fsType?: string;
}

export interface LinuxMountPayload {
  device: string;
  mountPoint: string;
  fsType?: string;
  options?: string;
  persistInFstab?: boolean;
  createDirectory?: boolean;
}

export interface LinuxSshConfig {
  port: number;
  permitRootLogin: 'yes' | 'no' | 'prohibit-password' | 'without-password';
  passwordAuthentication: 'yes' | 'no';
  maxAuthTries: number;
  clientAliveInterval: number;
  clientAliveCountMax: number;
  x11Forwarding: 'yes' | 'no';
  allowedIps: string[];
}

export interface LinuxDnsConfig {
  nameservers: string[];
  searchDomains?: string[];
  source?: string;
  status?: string;
}

export interface LinuxFail2banJailInfo {
  name: string;
  currentlyBanned?: number;
  totalBanned?: number;
  currentlyFailed?: number;
  bannedIps?: string[];
}

export interface LinuxFail2banStatus {
  installed: boolean;
  running: boolean;
  active?: boolean;
  version?: string;
  jails: LinuxFail2banJailInfo[];
  bannedIps?: { jail: string; ip: string; timestamp?: string }[];
  totalBanned?: number;
}

export interface LinuxHostEntry {
  ip: string;
  hostname?: string;
  hostnames?: string[];
  aliases?: string[];
  comment?: string;
  id?: string;
}

export interface LinuxHostnameInfo {
  currentHostname: string;
  staticHostname?: string;
  transientHostname?: string;
  fqdn?: string;
  prettyHostname?: string;
  iconName?: string;
  chassis?: string;
  deployment?: string;
}

export interface LinuxTimeInfo {
  localTime: string;
  utcTime: string;
  universalTime?: string;
  timezone: string;
  tzIdentifier?: string;
  timeZone?: string;
  ntpActive: boolean;
  ntpSynchronized: boolean;
  ntpEnabled?: boolean;
  rtcTime?: string;
}

export interface LinuxTcpWrapperRule {
  id: string;
  daemon: string;
  clients: string[];
  options?: string;
  comment?: string;
  raw?: string;
  lineIndex?: number;
}

export interface LinuxTcpWrappersData {
  allowRules: LinuxTcpWrapperRule[];
  denyRules: LinuxTcpWrapperRule[];
  rawAllow: string;
  rawDeny: string;
}

export type LinuxLogCategory =
  | 'journal'
  | 'auth'
  | 'syslog'
  | 'dmesg'
  | 'nginx'
  | 'apache'
  | 'dpkg'
  | 'cron'
  | 'fail2ban'
  | 'boot'
  | 'custom';

export interface LinuxLogEntry {
  id: string;
  raw: string;
  timestamp?: string;
  hostname?: string;
  service?: string;
  level?: 'emergency' | 'alert' | 'critical' | 'error' | 'warning' | 'notice' | 'info' | 'debug';
  message: string;
}

export interface LinuxLogFileMetadata {
  path: string;
  exists: boolean;
  sizeHuman?: string;
  sizeBytes?: number;
  lastModified?: string;
  lineCount?: number;
}

export interface LinuxSystemLogsResponse {
  success: boolean;
  category: LinuxLogCategory;
  filePath: string;
  logs: LinuxLogEntry[];
  rawText: string;
  lineCount: number;
  errorCount: number;
  warnCount: number;
  fileMetadata?: LinuxLogFileMetadata;
  availableLogFiles?: LinuxLogFileMetadata[];
  error?: string;
}

export interface LinuxLogCategoryDetail {
  id: LinuxLogCategory;
  name: string;
  name_en: string;
  shortDesc: string;
  shortDesc_en: string;
  defaultPaths: string[];
  whatSitsHere: string;
  whatSitsHere_en: string;
  whyNeeded: string;
  whyNeeded_en: string;
  practicalExamples: string[];
  practicalExamples_en: string[];
  commandsUsed: string[];
}

// ========================================================
// LINUX PACKAGE MANAGEMENT & SYSTEM UPGRADE INTERFACES
// ========================================================

export type LinuxPackageManagerType = 'apt' | 'dnf' | 'yum' | 'pacman' | 'zypper' | 'apk' | 'generic';

export interface LinuxPackageItem {
  name: string;
  currentVersion: string;
  candidateVersion?: string;
  architecture?: string;
  summary?: string;
  status: 'up_to_date' | 'update_available' | 'security_update';
  isSecurityUpdate?: boolean;
  packageManager: LinuxPackageManagerType;
}

export interface LinuxPackageUpdateOverview {
  osInfo: {
    prettyName: string;
    kernel: string;
    arch: string;
    hostname: string;
    packageManager: LinuxPackageManagerType;
    lastUpdated?: string;
    uptime?: string;
  };
  totalInstalled: number;
  upgradableCount: number;
  securityCount: number;
  packages: LinuxPackageItem[];
  upgradablePackages: LinuxPackageItem[];
}

export interface PackageUpdateJobStep {
  packageName: string;
  currentVersion: string;
  targetVersion: string;
  status: 'pending' | 'running' | 'success' | 'failed';
  startTime?: number;
  endTime?: number;
  durationSec?: number;
  output?: string;
  error?: string;
}

export interface PackageUpdateJobStatus {
  jobId: string;
  status: 'idle' | 'running' | 'completed' | 'failed' | 'cancelled';
  mode: 'single' | 'selected' | 'all' | 'dist-upgrade' | 'repo-update' | 'autoremove';
  totalPackages: number;
  completedPackages: number;
  successCount: number;
  failedCount: number;
  percentage: number;
  currentPackageName?: string;
  currentStepDescription?: string;
  steps: PackageUpdateJobStep[];
  startedAt: number;
  finishedAt?: number;
  fullLog?: string;
}

// ========================================================
// LINUX FIREWALL ENGINE INTERFACES (UFW, FIREWALLD, NFTABLES, IPTABLES)
// ========================================================

export type LinuxFirewallBackend = 'ufw' | 'firewalld' | 'nftables' | 'iptables' | 'none' | 'unknown';
export type LinuxFirewallStatus = 'active' | 'inactive' | 'disabled' | 'not_installed' | 'unknown';
export type LinuxFirewallAction = 'ALLOW' | 'DENY' | 'REJECT' | 'LIMIT';
export type LinuxFirewallDirection = 'IN' | 'OUT' | 'FORWARD';
export type LinuxFirewallProtocol = 'tcp' | 'udp' | 'icmp' | 'any' | 'all';

export interface LinuxFirewallRule {
  id: string;
  ruleNumber?: number;
  handle?: number;
  backend: LinuxFirewallBackend;
  action: LinuxFirewallAction;
  direction: LinuxFirewallDirection;
  protocol: LinuxFirewallProtocol;
  port?: string;
  source?: string;
  destination?: string;
  interface?: string;
  ipVersion: 'v4' | 'v6' | 'both';
  enabled: boolean;
  comment?: string;
  logging?: boolean;
  rawRule?: string;
}

export interface LinuxFirewallPolicies {
  incoming: 'ALLOW' | 'DENY' | 'DROP' | 'REJECT' | string;
  outgoing: 'ALLOW' | 'DENY' | 'DROP' | 'REJECT' | string;
  forward?: 'ALLOW' | 'DENY' | 'DROP' | 'REJECT' | string;
}

export interface LinuxFirewallCapabilities {
  supportsRuleOrdering: boolean;
  supportsComments: boolean;
  supportsZones: boolean;
  supportsIPv6: boolean;
  supportsLogging: boolean;
  supportsPortRanges: boolean;
  supportsInterfaces: boolean;
  supportsDefaultPolicies: boolean;
  supportsToggleState: boolean;
}

export interface LinuxListeningPortSummary {
  port: number;
  proto: string;
  process?: string;
  pid?: number;
  address?: string;
  allowedInFirewall: boolean;
  isOpenByAnyPolicy?: boolean;
  matchingRule?: LinuxFirewallRule;
}

export interface LinuxFirewallInfo {
  backend: LinuxFirewallBackend;
  status: LinuxFirewallStatus;
  serviceName: string;
  installed: boolean;
  enabled: boolean;
  active: boolean;
  version?: string;
  defaultPolicies: LinuxFirewallPolicies;
  rulesCount: number;
  rules: LinuxFirewallRule[];
  capabilities: LinuxFirewallCapabilities;
  activeZone?: string;
  rawStatusOutput?: string;
  listeningPortsSummary?: LinuxListeningPortSummary[];
  isAnyPortOpen?: boolean;
  anyPortOpenReason?: string;
}

export interface LinuxFirewallRulePayload {
  action: LinuxFirewallAction;
  direction: LinuxFirewallDirection;
  protocol: LinuxFirewallProtocol;
  port?: string;
  source?: string;
  destination?: string;
  interface?: string;
  ipVersion?: 'v4' | 'v6' | 'both';
  comment?: string;
  logging?: boolean;
}

// ============================================================================
// LINUX FILE EXPLORER & SFTP TYPES
// ============================================================================

export type LinuxFsItemType = 'directory' | 'file' | 'symlink' | 'other';

export interface LinuxFsItem {
  name: string;
  path: string;
  type: LinuxFsItemType;
  size: number;
  sizeHuman: string;
  permissions: string;
  octalPermissions: string;
  owner: number | string;
  group: number | string;
  modifiedTime: string;
  extension: string;
  target?: string;
}

export interface LinuxFsListResult {
  currentPath: string;
  parentPath: string | null;
  items: LinuxFsItem[];
  totalFiles: number;
  totalDirectories: number;
  totalSize: number;
  totalSizeHuman: string;
  freeSpaceHuman?: string;
  totalSpaceHuman?: string;
  usedPercent?: number;
}

export interface LinuxQuickDir {
  path: string;
  name: string;
  name_fa: string;
  description: string;
  description_fa: string;
  icon: string;
  isImportant?: boolean;
}

export interface LinuxFileContentResult {
  content: string;
  size: number;
  isTruncated: boolean;
  path: string;
}

export interface LinuxItemProperties {
  name: string;
  path: string;
  parentPath: string;
  type: LinuxFsItemType;
  typeHuman: string;
  size: number;
  sizeHuman: string;
  permissions: string;
  octalPermissions: string;
  ownerUser: string;
  ownerUid: number;
  groupName: string;
  groupGid: number;
  modifiedTime: string;
  accessTime: string;
  createdTime?: string;
  statusChangeTime?: string;
  symlinkTarget?: string;
  itemCount?: number;
  suid?: boolean;
  sgid?: boolean;
  sticky?: boolean;
}

// ========================================================
// LINUX CRON JOBS MANAGEMENT INTERFACES
// ========================================================

export type LinuxCronSpecialSchedule = '@reboot' | '@yearly' | '@annually' | '@monthly' | '@weekly' | '@daily' | '@midnight' | '@hourly';

export interface LinuxCronJob {
  id: string;
  user: string;
  schedule: string;
  command: string;
  comment?: string;
  isEnabled: boolean;
  source: 'user_crontab' | 'etc_crontab' | 'cron_d' | 'cron_daily' | 'cron_hourly' | 'cron_weekly' | 'cron_monthly';
  sourceFile?: string;
  rawLine: string;
  lineNumber?: number;
  environmentVars?: Record<string, string>;
}

export interface LinuxCronJobPayload {
  id?: string;
  originalSchedule?: string;
  originalCommand?: string;
  user: string;
  schedule: string;
  command: string;
  comment?: string;
  isEnabled: boolean;
  environmentVars?: Record<string, string>;
}

export interface LinuxCronOverview {
  jobs: LinuxCronJob[];
  systemUsers: string[];
  cronDaemonStatus: {
    serviceName: string;
    active: boolean;
    running: boolean;
    enabled: boolean;
  };
  currentUser: string;
}

export interface LinuxCronExecutionResult {
  command: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  success: boolean;
}

export interface LoginUploadedImage {
  id: string;
  name: string;
  dataUrl: string;
  uploadedAt: string;
  width?: number;
  height?: number;
}

export interface PanelGeneralSettings {
  panelPort: number;
  panelTitle: string;
  panelSubtitle: string;
  logoType: 'default' | 'preset' | 'custom_url';
  logoPreset: 'network' | 'shield' | 'server' | 'router' | 'cpu' | 'globe';
  logoCustomUrl?: string;
  faviconType?: 'default' | 'same_as_logo' | 'custom_url' | 'preset';
  faviconCustomUrl?: string;
  faviconPreset?: 'network' | 'shield' | 'server' | 'router' | 'cpu' | 'globe';
  defaultTheme: 'obsidian' | 'emerald' | 'cobalt' | 'rose' | 'amber' | 'light' | 'google-dark';
  defaultLanguage: 'fa' | 'en';
  telemetryRefreshIntervalSec: number;
  sessionInactivityTimeoutMin: number;
  sessionTimeoutMode?: 'idle' | 'fixed';
  allowUserSessionTimeoutOverride?: boolean;
  maxUserSessionTimeoutMin?: number;
  defaultDeviceProtocol: 'ssh' | 'telnet' | 'https';
  systemDebugLogging: boolean;
  twoFactorEnabled?: boolean;
  twoFactorRememberDeviceEnabled?: boolean;
  allowedAuthMethods?: 'both' | 'local_only' | 'ad_only';
  loginVisualMode?: 'animation' | 'image';
  loginAnimationType?: 'globe' | 'milky_way' | 'matrix';
  loginImageMode?: 'selected' | 'random';
  loginSelectedImageId?: string;
  loginUploadedImages?: LoginUploadedImage[];
  serverTimezone?: string;
  serverNtpServer?: string;
  serverNtpEnabled?: boolean;
  timeFormat?: '24h' | '12h';
  updatedAt?: string;
  updatedBy?: string;
}

export interface ServerTimeInfo {
  success: boolean;
  timestamp: number;
  iso: string;
  serverTime: string;
  timezone: string;
  utcOffset: string;
  utcOffsetMinutes: number;
  timeZoneName: string;
  formattedTime: string;
  formattedDateEn: string;
  formattedDateFa: string;
  utcTime: string;
  ntpServer: string;
  ntpEnabled: boolean;
  timeFormat: '24h' | '12h';
  uptimeSeconds: number;
  systemDateOutput: string;
  canSetSystemClock: boolean;
  virtualOffsetMs: number;
}

export interface EmailConfig {
  smtp_host: string;
  smtp_port: number;
  smtp_secure: 'tls' | 'ssl' | 'none';
  smtp_user: string;
  smtp_pass?: string;
  has_password?: boolean;
  from_email: string;
  from_name: string;
  require_auth: boolean;
  reject_unauthorized: boolean;
  allow_self_signed?: boolean;
  auth_method?: 'auto' | 'plain' | 'login' | 'cram-md5';
  updated_at?: string;
  updated_by?: string;
}

export interface EmailTestResult {
  success: boolean;
  messageId?: string;
  response?: string;
  error?: string;
  error_fa?: string;
  code?: string;
  latencyMs: number;
  server_auth_methods?: string[];
  used_auth_method?: string;
}

export interface CascadeSyncTargetItem {
  id: string;
  name: string;
  ip?: string;
  type: 'ssh' | 'enable' | 'both' | 'win' | 'db';
}

export interface CascadeSyncResult {
  vaultItemId: string;
  vaultItemName: string;
  affectedDevices: CascadeSyncTargetItem[];
  affectedServers: CascadeSyncTargetItem[];
  totalDevicesCount: number;
  totalServersCount: number;
}

// ==============================================================================
// Incident Alerting & Telegram Notifications Types
// ==============================================================================

export interface TelegramAlertConfig {
  enabled: boolean;
  bot_token?: string;
  has_token?: boolean;
  chat_id: string;
  proxy_url?: string;
  notify_on_host_down: boolean;
  notify_on_port_down: boolean;
  notify_on_high_cpu: boolean;
  notify_on_backup_failure: boolean;
  notify_on_security_events: boolean;
  anti_flap_damping_sec: number;
  updated_at?: string;
  updated_by?: string;
}

export interface TelegramTestResult {
  success: boolean;
  botUsername?: string;
  botFirstName?: string;
  chatId?: string;
  chatTitle?: string;
  messageId?: number;
  error?: string;
  error_fa?: string;
  statusCode?: number;
  details?: any;
}

// ==============================================================================
// Licenses and Contracts Management Types
// ==============================================================================

export type LicenseDeviceType = 'switch' | 'router' | 'firewall' | 'server' | 'access_point' | 'software' | 'cloud' | 'other';
export type LicenseStatus = 'active' | 'expiring_soon' | 'expired' | 'renewed' | 'suspended' | 'inactive';

export interface AttachmentFile {
  id: string;
  fileName: string;
  fileSize: number; // in bytes
  fileType: string; // mime type
  uploadDate: string; // ISO string
  storagePath?: string;
  downloadUrl?: string;
  dataBase64?: string; // fallback if stored inline
}

export interface LicenseItem {
  id: string;
  title: string;
  licenseKey?: string;
  deviceType: LicenseDeviceType;
  vendor: string; // Cisco, MikroTik, Fortinet, VMware, Microsoft, RedHat, etc.
  connectedDeviceId?: string; // Linked directly to device in panel
  connectedDeviceName?: string;
  connectedServerId?: string; // Or linked to a remote server
  connectedServerName?: string;
  ownerName: string; // Person in charge
  ownerEmail?: string;
  department?: string; // e.g. IT Infrastructure, Security, NOC
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: LicenseStatus;
  isActive?: boolean; // false when explicitly deactivated (pauses countdown calculation and email alerts)
  cost?: number; // Cost paid
  currency: 'IRR' | 'USD' | 'EUR' | 'AED' | string;
  paymentMethod?: string; // Annual, One-time, Subscription
  notifyEmails: string[]; // List of recipient emails for alerts
  alertDays: number[]; // e.g. [60, 30, 20, 10, 5, 0] days before expiry
  attachments: AttachmentFile[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
  lastNotifiedDate?: string;
  renewedFromId?: string;
  renewalChainId?: string;
  renewalCycle?: number;
}

export type ContractType = 'sla_support' | 'hardware_warranty' | 'internet_isp' | 'datacenter_colocation' | 'software_maintenance' | 'hardware_purchase' | 'consulting' | 'other';
export type ContractStatus = 'active' | 'expiring_soon' | 'expired' | 'renewed' | 'in_renewal' | 'terminated' | 'inactive';

export interface ContractItem {
  id: string;
  contractNumber: string;
  title: string;
  vendorName: string; // Supplier / Provider company
  vendorContact?: string; // Contact phone / email of account manager
  contractType: ContractType;
  ownerName: string; // Internal manager
  ownerEmail?: string;
  department?: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: ContractStatus;
  isActive?: boolean; // false when explicitly deactivated (pauses countdown calculation and email alerts)
  totalCost?: number;
  currency: 'IRR' | 'USD' | 'EUR' | 'AED' | string;
  paymentTerms?: string; // Monthly, Quarterly, Annual, Milestone-based
  notifyEmails: string[];
  alertDays: number[];
  attachments: AttachmentFile[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
  lastNotifiedDate?: string;
  renewedFromId?: string;
  renewalChainId?: string;
  renewalCycle?: number;
}

// ============================================================
// Remote Session Recording & Playback Types (SSH / RDP / VNC)
// ============================================================
export type SessionRecordingProtocol = 'ssh' | 'rdp' | 'vnc';
export type SessionRecordingVideoFormat = 'mp4' | 'webm' | 'guac_only' | 'both';
export type SessionRecordingQualityPreset = 'low' | 'balanced' | 'high' | 'custom';
export type SessionRecordingStatus =
  | 'recording'
  | 'queued_transcode'
  | 'transcoding'
  | 'ready'
  | 'partial'
  | 'failed';

export interface SessionRecordingSettings {
  enabled: boolean;
  recordSsh: boolean;
  recordRdp: boolean;
  recordVnc: boolean;
  storagePath: string;
  videoFormat: SessionRecordingVideoFormat;
  qualityPreset: SessionRecordingQualityPreset;
  customFps: number;
  customBitrateKbps: number;
  customMaxWidth: number;
  customMaxHeight: number;
  sshRetentionDays: number;
  rdpRetentionDays: number;
  maxStorageGb: number;
  minFreeDiskPercent: number;
  autoCleanupEnabled: boolean;
  deleteRawAfterTranscode: boolean;
  encryptAtRest: boolean;
  maskSensitiveInput: boolean;
  maxConcurrentTranscodes: number;
  lastCleanupAt?: string | null;
  lastCleanupSummary?: {
    deletedByAge: number;
    deletedByQuota: number;
    freedBytes: number;
    skippedLegalHold: number;
    ranAt: string;
  } | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface SessionRecordingHostDiagnostics {
  storagePath: string;
  pathExists: boolean;
  pathWritable: boolean;
  diskTotalBytes: number;
  diskFreeBytes: number;
  diskFreePercent: number;
  recordingsUsedBytes: number;
  recordingsCount: number;
  legalHoldCount: number;
  ffmpegAvailable: boolean;
  ffmpegVersion: string | null;
  guacencAvailable: boolean;
  guacencVersion: string | null;
  activeTranscodes: number;
  queuedTranscodes: number;
  error?: string | null;
}

export interface SessionRecordingMarker {
  id: string;
  recordingId: string;
  offsetMs: number;
  markerType: 'command' | 'resize' | 'session_start' | 'session_end' | 'note';
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  label: string;
  commandText?: string;
  createdAt?: string;
}

export interface SessionRecordingRecord {
  id: string;
  sessionId: string;
  serverId: string;
  serverName: string;
  serverIp: string;
  osType: string;
  serverEnvironment: string;
  protocol: SessionRecordingProtocol;
  userId?: string | null;
  username: string;
  userRole: string;
  clientIp?: string | null;
  startedAt: string;
  endedAt?: string | null;
  durationSeconds: number;
  status: SessionRecordingStatus;
  rawFilePath?: string | null;
  videoFilePath?: string | null;
  hasRawFile?: boolean;
  hasVideoFile?: boolean;
  videoFormat: string;
  qualityPreset: string;
  fileSizeBytes: number;
  rawSizeBytes: number;
  videoSizeBytes: number;
  commandCount: number;
  maxRiskLevel: 'low' | 'medium' | 'high' | 'critical';
  sha256Hash?: string | null;
  encrypted: boolean;
  legalHold: boolean;
  legalHoldReason?: string | null;
  legalHoldBy?: string | null;
  legalHoldAt?: string | null;
  expiresAt?: string | null;
  errorMessage?: string | null;
  metadata?: Record<string, any>;
  createdAt?: string;
  markers?: SessionRecordingMarker[];
}

export interface SessionRecordingSummaryStats {
  totalCount: number;
  sshCount: number;
  rdpCount: number;
  vncCount: number;
  totalBytes: number;
  legalHoldCount: number;
  highRiskCount: number;
  transcodingCount: number;
}

export interface SessionRecordingListResponse {
  success: boolean;
  items: SessionRecordingRecord[];
  total: number;
  page: number;
  pageSize: number;
  summary: SessionRecordingSummaryStats;
  permissions?: {
    canView: boolean;
    canPlayback: boolean;
    canDownload: boolean;
    canDelete: boolean;
    canLegalHold: boolean;
    canManageSettings: boolean;
  };
}

// =========================================================================
// SSL / TLS Certificate Lifecycle & Expiration Monitoring
// =========================================================================

export type SslCertificateSourceType = 'domain' | 'manual_pem';

export type SslCertificateStatus =
  | 'valid'
  | 'expiring_soon'
  | 'critical'
  | 'expired'
  | 'check_failed'
  | 'inactive';

export type SslCertificateEnvironment = 'production' | 'staging' | 'internal' | 'edge' | 'other';

export interface SslCertificateChainEntry {
  subject: string;
  issuer: string;
  validFrom?: string;
  validTo?: string;
  fingerprintSha256?: string;
}

export interface SslCertificateCheckHistoryEntry {
  checkedAt: string;
  status: SslCertificateStatus;
  daysRemaining: number | null;
  validTo?: string;
  tlsProtocol?: string;
  cipherName?: string;
  authorized?: boolean;
  durationMs?: number;
  error?: string;
  triggeredBy?: string;
}

export interface SslCertificateItem {
  id: string;
  title: string;
  sourceType: SslCertificateSourceType;
  domain?: string;
  port?: number;
  sniHost?: string;
  environment?: SslCertificateEnvironment;
  ownerName?: string;
  ownerEmail?: string;
  department?: string;
  isActive?: boolean;
  autoCheckEnabled?: boolean;
  checkIntervalHours?: number;
  alertDays?: number[];
  notifyEmails?: string[];
  notes?: string;
  pemCertificate?: string;

  // Extracted / Inspected X.509 & TLS Metadata
  validFrom?: string;
  validTo?: string;
  daysRemaining?: number | null;
  status: SslCertificateStatus;
  subjectCN?: string;
  subjectOrg?: string;
  issuerCN?: string;
  issuerOrg?: string;
  serialNumber?: string;
  fingerprintSha256?: string;
  sans?: string[];
  tlsProtocol?: string;
  cipherName?: string;
  keyAlgorithm?: string;
  keySize?: number;
  authorized?: boolean;
  authorizationError?: string;
  selfSigned?: boolean;
  chainSummary?: SslCertificateChainEntry[];

  // Check & Alert Tracking
  lastCheckedAt?: string;
  lastCheckDurationMs?: number;
  lastCheckError?: string;
  lastAlertSentDay?: number;
  lastAlertSentAt?: string;
  checkHistory?: SslCertificateCheckHistoryEntry[];

  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
}

export interface SslCertificatesSummary {
  total: number;
  valid: number;
  expiring_soon: number;
  critical: number;
  expired: number;
  check_failed: number;
  inactive: number;
  autoCheckEnabled: number;
  lastGlobalCheckAt?: string | null;
}

export interface SslCertificateProbeResult {
  success: boolean;
  sourceType: SslCertificateSourceType;
  domain?: string;
  port?: number;
  sniHost?: string;
  validFrom?: string;
  validTo?: string;
  daysRemaining: number | null;
  status: SslCertificateStatus;
  subjectCN?: string;
  subjectOrg?: string;
  issuerCN?: string;
  issuerOrg?: string;
  serialNumber?: string;
  fingerprintSha256?: string;
  sans?: string[];
  tlsProtocol?: string;
  cipherName?: string;
  keyAlgorithm?: string;
  keySize?: number;
  authorized?: boolean;
  authorizationError?: string;
  selfSigned?: boolean;
  chainSummary?: SslCertificateChainEntry[];
  pemCertificate?: string;
  durationMs?: number;
  error?: string;
}

export type HelpdeskExceptionRuleType = 'ip' | 'local_user' | 'ad_user' | 'ad_group';

export interface HelpdeskExceptionRule {
  id: string;
  ruleType: HelpdeskExceptionRuleType;
  targetValue: string;
  domainName?: string;
  description?: string;
  enabled: boolean;
  createdBy: string;
  createdByRole?: string;
  createdAt: string;
  updatedAt: string;
}

export type ExternalApiProvider =
  | 'fortigate'
  | 'fortimanager'
  | 'mikrotik_rest'
  | 'zabbix'
  | 'prtg'
  | 'vmware_vcenter'
  | 'manageengine_sdp'
  | 'jira_itsm'
  | 'imagicle'
  | 'custom_rest';

export type ExternalApiAuthType =
  | 'none'
  | 'basic'
  | 'api_key_header'
  | 'api_key_query'
  | 'bearer'
  | 'oauth2';

export type ExternalApiHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';

export type ExternalApiTestStatus = 'untested' | 'ok' | 'error';

export type ExternalApiErrorCategory =
  | 'none'
  | 'auth_failed'
  | 'forbidden'
  | 'not_found'
  | 'timeout'
  | 'rate_limited'
  | 'server_error'
  | 'ssl_error'
  | 'connection_refused'
  | 'dns_error'
  | 'missing_credentials'
  | 'invalid_url'
  | 'api_error'
  | 'http_error';

export interface ExternalApiHeaderPair {
  key: string;
  value: string;
}

export interface ExternalApiOAuthClientView {
  clientId: string;
  tokenUrl: string;
  scope: string;
  hasClientSecret: boolean;
  clientSecretMasked: string;
  hasAccessToken: boolean;
  accessTokenMasked: string;
  hasRefreshToken: boolean;
  refreshTokenMasked: string;
}

export interface ExternalApiOAuthPayload {
  clientId?: string;
  tokenUrl?: string;
  scope?: string;
  clientSecret?: string;
  clearClientSecret?: boolean;
  accessToken?: string;
  clearAccessToken?: boolean;
  refreshToken?: string;
  clearRefreshToken?: boolean;
}

export interface ExternalApiIntegration {
  id: string;
  name: string;
  slug: string;
  provider: ExternalApiProvider;
  baseUrl: string;
  authType: ExternalApiAuthType;
  headerName: string;
  queryParamName: string;
  username: string;
  loginDomain?: string;
  hasSecret: boolean;
  secretMasked: string;
  hasApiToken?: boolean;
  apiTokenMasked?: string;
  oauthConfig: ExternalApiOAuthClientView;
  verifySsl: boolean;
  timeoutMs: number;
  enabled: boolean;
  defaultHeaders: ExternalApiHeaderPair[];
  healthPath: string;
  healthMethod: ExternalApiHttpMethod;
  tags: string[];
  description: string;
  lastTestStatus: ExternalApiTestStatus;
  lastTestHttpCode: number | null;
  lastTestLatencyMs: number | null;
  lastTestMessage: string;
  lastTestErrorCategory?: string;
  lastTestedAt: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExternalApiIntegrationPayload {
  name: string;
  slug?: string;
  provider: ExternalApiProvider;
  baseUrl: string;
  authType: ExternalApiAuthType;
  headerName?: string;
  queryParamName?: string;
  username?: string;
  loginDomain?: string;
  secret?: string;
  clearSecret?: boolean;
  apiToken?: string;
  clearApiToken?: boolean;
  oauthConfig?: ExternalApiOAuthPayload;
  verifySsl?: boolean;
  timeoutMs?: number;
  enabled?: boolean;
  defaultHeaders?: ExternalApiHeaderPair[];
  healthPath?: string;
  healthMethod?: ExternalApiHttpMethod;
  tags?: string[];
  description?: string;
}

export interface ExternalApiTestResult {
  success: boolean;
  status: ExternalApiTestStatus;
  httpCode: number | null;
  latencyMs: number;
  testedUrl: string;
  authMethod: ExternalApiAuthType;
  httpMethod: ExternalApiHttpMethod;
  errorCategory?: ExternalApiErrorCategory;
  errorDetail?: string;
  message: string;
  messageFa: string;
  parsedSummary?: string;
  paginationInfo?: {
    rowCount?: number;
    startIndex?: number;
    hasMoreRows?: boolean;
    totalCount?: number;
    returnedItems?: number;
  };
  responsePreview?: string;
  testedAt: string;
}

// ============================================================================
// CUSTOMIZABLE HOME / DASHBOARD WIDGETS & PER-USER LAYOUT TYPES
// ============================================================================

export type HomeWidgetId =
  | 'panel_host_resources'
  | 'devices_status'
  | 'servers_fleet'
  | 'ad_locked_users'
  | 'ad_password_expiring'
  | 'ad_password_expired'
  | 'exchange_mailboxes_over_5gb'
  | 'fortigate_ports'
  | 'fortigate_auth_users'
  | 'forticlient_vpn_users'
  | 'forticlient_top_durations'
  | 'fortigate_top_bandwidth'
  | 'ssl_certificates'
  | 'contracts_overview'
  | 'licenses_overview'
  | 'sdp_technician_ticket_load'
  | 'sdp_queue_status_competition'
  | 'sdp_resolution_speed'
  | 'sdp_most_resolved'
  | 'sdp_reopened_tickets'
  | 'sdp_first_response_sla'
  | 'sdp_technician_arena'
  | 'panel_active_sessions'
  | 'panel_login_activity_24h'
  | 'panel_failed_logins_blocked'
  | 'imagicle_total_calls'
  | 'imagicle_user_leaderboard';

export type HomeWidgetChartMode = 'number' | 'bar' | 'donut' | 'table';
export type HomeWidgetSize = '1' | '2' | '3' | '4';
export type HomeWidgetCategory = 'infra' | 'ad' | 'fortigate' | 'governance' | 'itsm' | 'audit' | 'voip';
export type HomeAuditWidgetTimeframe = '1h' | '24h' | '7d' | '30d';
export type HomeImagicleTimeRange = 'today' | 'yesterday' | '7d' | '30d' | '90d' | '180d';
export type HomeImagicleScope = 'org' | 'department';
export type HomeImagicleLeaderboardTab = 'callees' | 'internal' | 'external' | 'self' | 'missed' | 'total';

export const DEFAULT_HOME_WIDGET_REFRESH_SECONDS = 30;

export const HOME_WIDGET_REFRESH_OPTIONS: ReadonlyArray<{
  seconds: number;
  labelEn: string;
  labelFa: string;
  shortEn: string;
  shortFa: string;
}> = [
  { seconds: 0, labelEn: 'Manual only (stay cached)', labelFa: 'فقط دستی (حفظ کش)', shortEn: 'Manual', shortFa: 'دستی' },
  { seconds: 15, labelEn: '15 seconds', labelFa: '۱۵ ثانیه', shortEn: '15s', shortFa: '۱۵ث' },
  { seconds: 30, labelEn: '30 seconds', labelFa: '۳۰ ثانیه', shortEn: '30s', shortFa: '۳۰ث' },
  { seconds: 60, labelEn: '60 seconds (1 min)', labelFa: '۶۰ ثانیه (۱ دقیقه)', shortEn: '60s', shortFa: '۶۰ث' },
  { seconds: 120, labelEn: '2 minutes', labelFa: '۲ دقیقه', shortEn: '2m', shortFa: '۲د' },
  { seconds: 180, labelEn: '3 minutes', labelFa: '۳ دقیقه', shortEn: '3m', shortFa: '۳د' },
  { seconds: 300, labelEn: '5 minutes', labelFa: '۵ دقیقه', shortEn: '5m', shortFa: '۵د' },
  { seconds: 600, labelEn: '10 minutes', labelFa: '۱۰ دقیقه', shortEn: '10m', shortFa: '۱۰د' },
  { seconds: 1200, labelEn: '20 minutes', labelFa: '۲۰ دقیقه', shortEn: '20m', shortFa: '۲۰د' },
  { seconds: 3600, labelEn: '1 hour', labelFa: '۱ ساعت', shortEn: '1h', shortFa: '۱س' },
  { seconds: 7200, labelEn: '2 hours', labelFa: '۲ ساعت', shortEn: '2h', shortFa: '۲س' },
  { seconds: 10800, labelEn: '3 hours', labelFa: '۳ ساعت', shortEn: '3h', shortFa: '۳س' },
  { seconds: 21600, labelEn: '6 hours', labelFa: '۶ ساعت', shortEn: '6h', shortFa: '۶س' },
  { seconds: 36000, labelEn: '10 hours', labelFa: '۱۰ ساعت', shortEn: '10h', shortFa: '۱۰س' },
  { seconds: 43200, labelEn: '12 hours', labelFa: '۱۲ ساعت', shortEn: '12h', shortFa: '۱۲س' },
  { seconds: 86400, labelEn: '24 hours', labelFa: '۲۴ ساعت', shortEn: '24h', shortFa: '۲۴س' },
];

export interface HomeWidgetConfig {
  instanceId: string;
  widgetId: HomeWidgetId;
  chartMode: HomeWidgetChartMode;
  size: HomeWidgetSize;
  refreshIntervalSeconds?: number;
  minHeightPx?: number;
  connectorId?: string;
  selectedInterfaces?: string[];
  expiryDays?: 3 | 7 | 30;
  timeframe?: HomeAuditWidgetTimeframe;
  topLimit?: number;
  exchangeServer?: string;
  titleOverride?: string;
  imagicleScope?: HomeImagicleScope;
  imagicleDepartment?: string;
  imagicleUsers?: string[];
  imagicleRange?: HomeImagicleTimeRange;
  imagicleLeaderboardTab?: HomeImagicleLeaderboardTab;
  imagicleLeaderboardTabs?: HomeImagicleLeaderboardTab[];
  imagicleShowUserCount?: boolean;
  imagicleMinInbound?: number;
  imagicleIncludeZeroCallUsers?: boolean;
  imagicleShowDuration?: boolean;
  imagicleShowDepartment?: boolean;
  imagicleShowTotalCalls?: boolean;
  sdpTimeframe?: ManageEngineSdpDateRangePreset;
  sdpTechnicians?: string[];
  sdpStatuses?: string[];
  sdpVisibleColumns?: string[];
  sdpRecentTicketCount?: number;
  sdpRecentScope?: 'per_tech' | 'overall';
}

export interface UserHomeDashboardLayout {
  version: number;
  autoRefreshSeconds?: number;
  widgets: HomeWidgetConfig[];
  updatedAt: string;
}

export interface HomeDashboardPermissions {
  canViewHomeDashboard: boolean;
  canViewDevicesWidget: boolean;
  canViewServersWidget: boolean;
  canViewAdWidgets: boolean;
  canViewFortigateWidgets: boolean;
  canViewSslWidget?: boolean;
  canViewContractsWidget?: boolean;
  canViewLicensesWidget?: boolean;
  canViewSdpWidgets?: boolean;
  canViewAuditWidgets?: boolean;
  canViewImagicleWidgets?: boolean;
}

export interface DevicesStatusWidgetData {
  total: number;
  online: number;
  offline: number;
  availabilityPct: number;
  byType: {
    switch: number;
    router: number;
    access_point: number;
    firewall: number;
    other: number;
  };
  onlineByType: {
    switch: number;
    router: number;
    access_point: number;
    firewall: number;
    other: number;
  };
  devices: Array<{
    id: string;
    name: string;
    ip: string;
    type: string;
    vendor: string;
    isOnline: boolean;
    latencyMs: number | null;
    lastSeen: string | null;
  }>;
}

export interface ServersFleetWidgetData {
  total: number;
  linuxCount: number;
  windowsCount: number;
  otherCount: number;
  linuxOnlineCount: number;
  windowsOnlineCount: number;
  servers: Array<{
    id: string;
    name: string;
    ip: string;
    osType: 'linux' | 'windows' | 'other';
    port: number;
    isOnline: boolean | null;
    hasWeb: boolean;
    hasDb: boolean;
    description: string;
  }>;
}

export interface AdLockedUsersWidgetData {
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
}

export interface AdPasswordExpiringWidgetData {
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
}

export interface AdPasswordExpiredWidgetData {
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
}

export interface ExchangeMailboxOver5GbWidgetData {
  domainName: string;
  domainController: string;
  exchangeHostUsed: string;
  thresholdGb: number;
  totalMailboxesScanned: number;
  over5GbCount: number;
  users: Array<{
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
  }>;
}

export interface HomeFortigateConnectorOption {
  id: string;
  name: string;
  slug: string;
  baseUrl: string;
  lastTestStatus?: string;
}

export interface HomeSdpConnectorOption {
  id: string;
  name: string;
  slug: string;
  baseUrl: string;
  authType?: string;
  lastTestStatus?: string;
}

export interface SdpTechnicianTicketLoadWidgetData {
  connectorId: string;
  connectorName: string;
  baseUrl: string;
  totalAvailableInSdp: number;
  loadedCount: number;
  truncated: boolean;
  topLimit: number;
  summary: {
    total: number;
    active: number;
    open: number;
    inProgress: number;
    onHold: number;
    resolvedClosed: number;
    unassigned: number;
    overdue: number;
    unanswered: number;
    activeTechnicians: number;
  };
  technicians: Array<{
    technicianId: string;
    technicianName: string;
    email: string;
    isUnassigned: boolean;
    total: number;
    activeCount: number;
    openCount: number;
    inProgressCount: number;
    onHoldCount: number;
    resolvedClosedCount: number;
    overdueCount: number;
    unansweredCount: number;
    latestTicketAt: string | null;
    statusBreakdown: Array<{
      name: string;
      count: number;
      color?: string;
      bucket: SdpStatusBucket;
    }>;
  }>;
}

export interface SdpWidgetOptionItem {
  name: string;
  count: number;
  isClosed?: boolean;
  color?: string;
  email?: string;
}

export interface SdpCompetitiveWidgetBaseData {
  connectorId: string;
  connectorName: string;
  baseUrl: string;
  timeframe: ManageEngineSdpDateRangePreset;
  rangeStartIso: string | null;
  rangeEndIso: string | null;
  scannedCount: number;
  totalAvailableInSdp: number;
  truncated: boolean;
  selectedTechnicians: string[];
  availableTechnicians: SdpWidgetOptionItem[];
  availableStatuses: SdpWidgetOptionItem[];
  warnings: string[];
}

export interface SdpQueueStatusCompetitionWidgetData extends SdpCompetitiveWidgetBaseData {
  selectedStatuses: string[];
  totalMatchingTickets: number;
  overdueCount: number;
  technicians: Array<{
    key: string;
    technicianId: string;
    technicianName: string;
    email: string;
    total: number;
    overdueCount: number;
    unansweredCount: number;
    statusBreakdown: Array<{
      name: string;
      count: number;
      color?: string;
      isClosed: boolean;
    }>;
    rank: number;
    badge: 'top_heavy' | 'clean' | 'normal';
  }>;
}

export interface SdpResolutionSpeedWidgetData extends SdpCompetitiveWidgetBaseData {
  recentTicketCount: number;
  recentScope: 'per_tech' | 'overall';
  overallAvgMs: number | null;
  overallMedianMs: number | null;
  fastestTechKey: string | null;
  slowestTechKey: string | null;
  evaluatedTicketsCount: number;
  technicians: Array<{
    key: string;
    technicianId: string;
    technicianName: string;
    email: string;
    resolvedSampleCount: number;
    avgResolutionMs: number | null;
    medianResolutionMs: number | null;
    fastestResolutionMs: number | null;
    slowestResolutionMs: number | null;
    slaOnTimePct: number | null;
    rank: number;
    badge: 'fastest' | 'slowest' | 'normal';
  }>;
  recentTicketsSample: Array<{
    id: string;
    displayId: string;
    subject: string;
    technicianName: string;
    statusName: string;
    durationMs: number;
    resolvedAt: string | null;
  }>;
}

export interface SdpMostResolvedWidgetData extends SdpCompetitiveWidgetBaseData {
  totalResolvedInWindow: number;
  avgResolvedPerTech: number;
  leaderKey: string | null;
  laggardKey: string | null;
  technicians: Array<{
    key: string;
    technicianId: string;
    technicianName: string;
    email: string;
    resolvedCount: number;
    slaOnTimeCount: number;
    slaOnTimePct: number;
    overdueResolvedCount: number;
    avgResolutionMs: number | null;
    sharePct: number;
    rank: number;
    badge: 'leader_1' | 'leader_2' | 'leader_3' | 'low_output' | 'normal';
  }>;
}

export interface SdpReopenedTicketsWidgetData extends SdpCompetitiveWidgetBaseData {
  totalReopenedInWindow: number;
  totalReopenEvents: number;
  totalEvaluatedTickets: number;
  overallReopenRatePct: number;
  worstOffenderKey: string | null;
  cleanChampionKeys: string[];
  technicians: Array<{
    key: string;
    technicianId: string;
    technicianName: string;
    email: string;
    totalHandled: number;
    reopenedTicketsCount: number;
    totalReopenEvents: number;
    reopenRatePct: number;
    reopenedTicketIds: string[];
    rank: number;
    badge: 'offender' | 'clean' | 'normal';
  }>;
}

export interface SdpFirstResponseSlaWidgetData extends SdpCompetitiveWidgetBaseData {
  overallAvgResponseMs: number | null;
  overallSlaCompliancePct: number;
  totalRespondedTickets: number;
  totalBreachedTickets: number;
  fastestKey: string | null;
  breachRiskKey: string | null;
  technicians: Array<{
    key: string;
    technicianId: string;
    technicianName: string;
    email: string;
    totalAssigned: number;
    respondedCount: number;
    avgFirstResponseMs: number | null;
    slaOnTimePct: number;
    firstResponseOverdueCount: number;
    activeOverdueCount: number;
    rank: number;
    badge: 'fastest' | 'breach_risk' | 'normal';
  }>;
}

export interface SdpTechnicianArenaWidgetData extends SdpCompetitiveWidgetBaseData {
  totalResolved: number;
  totalReopened: number;
  championKey: string | null;
  attentionKey: string | null;
  technicians: Array<{
    key: string;
    technicianId: string;
    technicianName: string;
    email: string;
    score: number;
    resolvedCount: number;
    avgResolutionMs: number | null;
    avgFirstResponseMs: number | null;
    slaOnTimePct: number;
    reopenedCount: number;
    activeQueueCount: number;
    overdueCount: number;
    rank: number;
    badge: 'champion' | 'podium_2' | 'podium_3' | 'attention' | 'normal';
  }>;
}

export interface FortigatePortsWidgetData {
  connectorId: string;
  connectorName: string;
  hostname: string;
  model: string;
  totalInterfacesCount: number;
  monitoredCount: number;
  upCount: number;
  downCount: number;
  totalRxMbps: number | null;
  totalTxMbps: number | null;
  selectedInterfaces: string[];
  availableInterfaces: Array<{
    name: string;
    alias: string;
    role: 'wan' | 'lan' | 'dmz' | 'vpn' | 'other';
    status: 'up' | 'down';
  }>;
  interfaces: Array<{
    name: string;
    alias: string;
    role: 'wan' | 'lan' | 'dmz' | 'vpn' | 'other';
    status: 'up' | 'down';
    ip: string;
    speedMbps: number | null;
    rxMbps: number | null;
    txMbps: number | null;
    totalMbps: number | null;
    rxBytes: number;
    txBytes: number;
    totalBytes: number;
  }>;
}

export interface FortigateAuthUsersWidgetData {
  connectorId: string;
  connectorName: string;
  hostname: string;
  totalAuthenticated: number;
  firewallAuthCount: number;
  fssoCount: number;
  byMethod: Array<{ method: string; count: number }>;
  byGroup: Array<{ group: string; count: number }>;
  users: Array<{
    key: string;
    username: string;
    ipAddress: string;
    method: string;
    sourceInterface: string;
    groups: string[];
    durationSec: number | null;
    totalBytes: number;
  }>;
}

export interface ForticlientVpnUsersWidgetData {
  connectorId: string;
  connectorName: string;
  hostname: string;
  totalVpnUsers: number;
  sslVpnUsers: number;
  ipsecVpnUsers: number;
  byGroup: Array<{ group: string; count: number }>;
  users: Array<{
    key: string;
    username: string;
    vpnType: string;
    tunnelName: string;
    userGroup: string;
    assignedTunnelIp: string;
    remotePublicIp: string;
    status: string;
    durationSec: number | null;
    rxBytes: number;
    txBytes: number;
    totalBytes: number;
  }>;
}

export interface ForticlientTopDurationsWidgetData {
  connectorId: string;
  connectorName: string;
  hostname: string;
  totalActiveVpnUsers: number;
  topLimit: number;
  longestDurationSec: number | null;
  averageDurationSec: number | null;
  users: Array<{
    key: string;
    username: string;
    vpnType: string;
    tunnelName: string;
    userGroup: string;
    assignedTunnelIp: string;
    remotePublicIp: string;
    durationSec: number | null;
    totalBytes: number;
  }>;
}

export interface FortigateTopBandwidthWidgetData {
  connectorId: string;
  connectorName: string;
  hostname: string;
  totalTrackedUsers: number;
  topLimit: number;
  totalTopBytes: number;
  totalTopMbps: number | null;
  users: Array<{
    key: string;
    username: string;
    displayName: string;
    primaryIp: string;
    groups: string[];
    isVpnConnected: boolean;
    sessionCount: number;
    rxBytes: number;
    txBytes: number;
    totalBytes: number;
    rxMbps: number | null;
    txMbps: number | null;
    totalMbps: number | null;
  }>;
}

export interface SslCertificatesWidgetData {
  total: number;
  validCount: number;
  expiringSoonCount: number;
  criticalCount: number;
  expiredCount: number;
  checkFailedCount: number;
  inactiveCount: number;
  attentionCount: number;
  healthyPct: number;
  lastGlobalCheckAt: string | null;
  certificates: Array<{
    id: string;
    title: string;
    domain: string;
    port: number;
    sourceType: 'domain' | 'manual_pem';
    status: 'valid' | 'expiring_soon' | 'critical' | 'expired' | 'check_failed' | 'inactive';
    daysRemaining: number | null;
    validTo: string | null;
    issuerCN: string;
    environment: string;
    lastCheckError: string;
  }>;
}

export interface ContractsOverviewWidgetData {
  total: number;
  activeCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  inRenewalCount: number;
  terminatedCount: number;
  renewedCount: number;
  inactiveCount: number;
  attentionCount: number;
  compliancePct: number;
  costByCurrency: Array<{ currency: string; totalCost: number; activeCost: number }>;
  byType: Array<{ contractType: string; count: number }>;
  items: Array<{
    id: string;
    contractNumber: string;
    title: string;
    vendorName: string;
    contractType: string;
    endDate: string;
    daysRemaining: number | null;
    status: string;
    totalCost: number;
    currency: string;
  }>;
}

export interface LicensesOverviewWidgetData {
  total: number;
  activeCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  suspendedCount: number;
  renewedCount: number;
  inactiveCount: number;
  attentionCount: number;
  compliancePct: number;
  costByCurrency: Array<{ currency: string; totalCost: number; activeCost: number }>;
  byVendor: Array<{ vendor: string; count: number }>;
  items: Array<{
    id: string;
    title: string;
    vendor: string;
    deviceType: string;
    targetName: string;
    endDate: string;
    daysRemaining: number | null;
    status: string;
    cost: number;
    currency: string;
  }>;
}

export interface PanelHostResourcesWidgetData {
  hostname: string;
  platform: string;
  distro: string;
  uptimeSec: number;
  cpu: {
    usagePct: number;
    cores: number;
    model: string;
    loadAvg1m: number;
    loadAvg5m: number;
    loadAvg15m: number;
  };
  memory: {
    totalBytes: number;
    usedBytes: number;
    availableBytes: number;
    usagePct: number;
    swapTotalBytes: number;
    swapUsedBytes: number;
    swapUsagePct: number;
  };
  dbDisk: {
    mount: string;
    filesystem: string;
    dataDirectory: string;
    dbEngine: 'postgresql' | 'fallback_json';
    totalBytes: number;
    usedBytes: number;
    availBytes: number;
    usagePct: number;
  };
  disks: Array<{
    filesystem: string;
    mount: string;
    totalBytes: number;
    usedBytes: number;
    availBytes: number;
    usagePct: number;
    isDbDisk: boolean;
  }>;
  network: {
    totalRxMbps: number;
    totalTxMbps: number;
    totalMbps: number;
    totalRxBytes: number;
    totalTxBytes: number;
    interfaces: Array<{
      name: string;
      rxMbps: number;
      txMbps: number;
      totalMbps: number;
      rxBytes: number;
      txBytes: number;
    }>;
  };
}

export interface PanelActiveSessionDetail {
  sessionKey: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'api_client' | 'unknown';
  browserLabel: string;
  osLabel: string;
  ipAddress: string;
  status: 'online' | 'idle';
  loggedInAt: string;
  connectedAt: string;
  lastActivityAt: string;
  durationSec: number;
  tabCount: number;
}

export interface PanelActiveSessionUserSummary {
  userId: string;
  username: string;
  fullName: string;
  role: string;
  userType: string;
  presence: 'online' | 'idle';
  sessionCount: number;
  tabCount: number;
  earliestLoginAt: string;
  latestActivityAt: string;
  longestDurationSec: number;
  devices: PanelActiveSessionDetail[];
}

export interface PanelActiveSessionsWidgetData {
  collectedAt: string;
  loggedInUsersCount: number;
  onlineUsersCount: number;
  idleUsersCount: number;
  activeSessionsCount: number;
  openTabsCount: number;
  multiSessionUsersCount: number;
  byDeviceType: {
    desktop: number;
    mobile: number;
    tablet: number;
    api_client: number;
    unknown: number;
  };
  byUserType: {
    local: number;
    ad: number;
  };
  users: PanelActiveSessionUserSummary[];
}

export interface PanelLoginActivityWidgetData {
  timeframe: HomeAuditWidgetTimeframe;
  totalEvents: number;
  successfulLogins: number;
  failedAttempts: number;
  blockedAttempts: number;
  twoFactorChallenges: number;
  logoutEvents: number;
  uniqueUsers: number;
  uniqueLoggedInUsers: number;
  uniqueIps: number;
  uniqueBrowsers: number;
  activeOnlineNow: number;
  byAuthMethod: Array<{ method: string; count: number }>;
  byDeviceType: {
    desktop: number;
    mobile: number;
    tablet: number;
    api_client: number;
    unknown: number;
  };
  topUsers: Array<{
    username: string;
    fullName: string;
    role: string;
    userType: 'local' | 'ad' | 'unknown';
    totalLogins: number;
    failedAttempts: number;
    blockedAttempts: number;
    lastLoginAt: string | null;
    lastIp: string;
    lastBrowser: string;
    lastOs: string;
    lastDeviceType: string;
    lastAuthMethod: string;
    distinctIpsCount: number;
    distinctDevicesCount: number;
    presence: 'online' | 'idle' | 'offline';
  }>;
}

export interface PanelFailedLoginsBlockedWidgetData {
  timeframe: HomeAuditWidgetTimeframe;
  failedAttempts: number;
  blockedAttempts: number;
  totalAlertEvents: number;
  affectedUsersCount: number;
  uniqueOffendingIps: number;
  activeBlockedTotal: number;
  activeBlockedUsers: number;
  activeBlockedIps: number;
  totalHitsPrevented: number;
  topOffendingIps: Array<{
    ip: string;
    count: number;
    lastSeenAt: string;
    usernames: string[];
    isBlockedNow: boolean;
  }>;
  topTargetedUsers: Array<{
    username: string;
    fullName: string;
    failedAttempts: number;
    blockedAttempts: number;
    lastFailedAt: string | null;
    lastIp: string;
    isBlockedNow: boolean;
  }>;
  recentEvents: Array<{
    id: string;
    timestamp: string;
    username: string;
    outcome: 'login_failed' | 'login_blocked';
    authMethod: string;
    ipAddress: string;
    browserLabel: string;
    osLabel: string;
    deviceType: string;
    details: string;
  }>;
  activeBlocks: Array<{
    id: string;
    targetType: 'ip' | 'user';
    displayValue: string;
    reason: string;
    blockedBy: string;
    blockedAt: string;
    expiresAt: string | null;
    hitCount: number;
  }>;
}

export interface HomeImagicleConnectorOption {
  id: string;
  name: string;
  slug: string;
  baseUrl: string;
  authType?: string;
  lastTestStatus?: string;
  departments?: string[];
  departmentMembers?: Record<
    string,
    Array<{
      key: string;
      displayName: string;
      primaryExtension: string;
      department: string;
    }>
  >;
  allUsers?: Array<{
    key: string;
    displayName: string;
    primaryExtension: string;
    department: string;
  }>;
}

export interface ImagicleTotalCallsWidgetData {
  connectorId: string;
  connectorName: string;
  baseUrl: string;
  range: HomeImagicleTimeRange;
  fromIso: string;
  toIso: string;
  scope: HomeImagicleScope;
  department: string;
  availableDepartments: string[];
  totalCalls: number;
  answeredCalls: number;
  missedCalls: number;
  answerRatePct: number;
  missedRatePct: number;
  internalCalls: number;
  externalOutboundCalls: number;
  externalInboundCalls: number;
  externalCalls: number;
  totalDurationSec: number;
  avgDurationSec: number;
  userCount: number;
  topUserName?: string;
  servedFromDb?: boolean;
}

export interface ImagicleUserLeaderboardWidgetRow {
  key: string;
  displayName: string;
  primaryExtension: string;
  department: string;
  totalCalls: number;
  inboundCalls: number;
  answeredInboundCalls: number;
  missedInboundCalls: number;
  missedRatePct: number;
  internalOutboundCalls: number;
  externalOutboundCalls: number;
  outboundCalls?: number;
  internalInboundCalls?: number;
  externalInboundCalls?: number;
  filteredCalls?: number;
  selfCalls?: number;
  selfDurationSec?: number;
  totalDurationSec: number;
}

export interface ImagicleUserLeaderboardWidgetData {
  connectorId: string;
  connectorName: string;
  baseUrl: string;
  range: HomeImagicleTimeRange;
  fromIso: string;
  toIso: string;
  scope: HomeImagicleScope;
  department: string;
  availableDepartments: string[];
  leaderboardTab: HomeImagicleLeaderboardTab;
  leaderboardTabs?: HomeImagicleLeaderboardTab[];
  selectedUsers?: string[];
  availableUsers?: Array<{
    key: string;
    displayName: string;
    primaryExtension: string;
    department: string;
  }>;
  minInbound: number;
  topLimit: number;
  showUserCount: boolean;
  includeZeroCallUsers: boolean;
  showDuration: boolean;
  showDepartment: boolean;
  showTotalCalls?: boolean;
  totalMatchingUsers: number;
  totalDepartmentUsers: number;
  matchedSummary?: {
    totalCalls: number;
    filteredCalls: number;
    inboundCalls: number;
    answeredInboundCalls: number;
    missedInboundCalls: number;
    internalOutboundCalls: number;
    externalOutboundCalls: number;
    selfCalls: number;
  };
  rows: ImagicleUserLeaderboardWidgetRow[];
  servedFromDb?: boolean;
}

export interface HomeWidgetTelemetryResult {
  instanceId: string;
  widgetId: HomeWidgetId;
  status: 'ok' | 'unconfigured' | 'forbidden' | 'error';
  collectedAt: string;
  errorEn?: string;
  errorFa?: string;
  data?:
    | PanelHostResourcesWidgetData
    | DevicesStatusWidgetData
    | ServersFleetWidgetData
    | AdLockedUsersWidgetData
    | AdPasswordExpiringWidgetData
    | AdPasswordExpiredWidgetData
    | ExchangeMailboxOver5GbWidgetData
    | FortigatePortsWidgetData
    | FortigateAuthUsersWidgetData
    | ForticlientVpnUsersWidgetData
    | ForticlientTopDurationsWidgetData
    | FortigateTopBandwidthWidgetData
    | SdpTechnicianTicketLoadWidgetData
    | PanelActiveSessionsWidgetData
    | PanelLoginActivityWidgetData
    | PanelFailedLoginsBlockedWidgetData
    | ImagicleTotalCallsWidgetData
    | ImagicleUserLeaderboardWidgetData
    | Record<string, any>;
}

export interface HomeDashboardTelemetryResponse {
  collectedAt: string;
  permissions: HomeDashboardPermissions;
  results: Record<string, HomeWidgetTelemetryResult>;
}

// ============================================================================
// ManageEngine ServiceDesk Plus (ITSM Ticketing & Persisted Filters)
// ============================================================================

export type SdpStatusBucket =
  | 'open'
  | 'in_progress'
  | 'on_hold'
  | 'resolved'
  | 'closed'
  | 'other';

export interface SdpConnectorSummary {
  id: string;
  name: string;
  slug: string;
  baseUrl: string;
  authType: string;
  username: string;
  verifySsl: boolean;
  lastTestStatus: string;
  lastTestedAt: string | null;
  tags: string[];
  description: string;
}

export interface SdpNamedOption {
  id: string;
  name: string;
  color?: string;
  email?: string;
  department?: string;
  supportGroups?: string[];
  isClosed?: boolean;
  bucket?: SdpStatusBucket;
  count?: number;
  isFormerOrInactive?: boolean;
}

export interface SdpTechnicianDirectoryEntry {
  id: string;
  name: string;
  email?: string;
  department?: string;
  supportGroups?: string[];
  jobTitle?: string;
  site?: string;
  loginName?: string;
}

export type SdpApprovalState =
  | 'approved'
  | 'pending'
  | 'rejected'
  | 'not_sent'
  | 'none'
  | 'unknown';

export interface SdpTicketApprovalItem {
  id: string;
  stageName: string;
  approverName: string;
  approverEmail: string;
  statusName: string;
  state: SdpApprovalState;
  sentOn: string | null;
  sentOnDisplay: string;
  actedOn: string | null;
  actedOnDisplay: string;
  actedOnMs: number | null;
  comments: string;
  sentBy: string;
}

export interface SdpTicketApprovalSummary {
  state: SdpApprovalState;
  statusName: string;
  totalCount: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
}

export interface SdpTicketHistoryChange {
  field: string;
  oldValue: string;
  newValue: string;
}

export interface SdpTicketHistoryEntry {
  id: string;
  operation: string;
  performedBy: string;
  performedByEmail: string;
  description: string;
  createdAt: string | null;
  createdAtMs: number | null;
  createdDisplay: string;
  changes: SdpTicketHistoryChange[];
}

export interface SdpTicketItem {
  id: string;
  displayId: string;
  subject: string;
  shortDescription: string;
  status: {
    id: string;
    name: string;
    color?: string;
    isClosed: boolean;
    bucket: SdpStatusBucket;
  };
  technician: {
    id: string;
    name: string;
    email?: string;
    isUnassigned: boolean;
  };
  requester: {
    id: string;
    name: string;
    email?: string;
    department?: string;
  };
  group: {
    id: string;
    name: string;
  };
  priority: {
    id: string;
    name: string;
    color?: string;
  };
  category: string;
  subcategory: string;
  requestType: string;
  site: string;
  createdAt: string | null;
  createdAtMs: number | null;
  createdDisplay: string;
  lastResponseAt: string | null;
  lastResponseAtMs: number | null;
  lastResponseDisplay: string;
  lastResponseSource: 'responded_time' | 'last_updated_time' | 'conversations' | 'notes' | 'created_time' | 'none';
  lastUpdatedAt: string | null;
  lastUpdatedAtMs: number | null;
  dueByAt: string | null;
  dueByAtMs: number | null;
  isOverdue: boolean;
  isFirstResponseOverdue: boolean;
  hasNotes: boolean;
  hasConversation: boolean;
  hasUnrepliedResponse: boolean;
  tags?: Array<{ id: string; name: string; color?: string }>;
  approvalStatus?: {
    state: SdpApprovalState;
    label: string;
    pendingApprovers?: string[];
    approvedBy?: string[];
    rejectedBy?: string[];
    approvers?: string[];
    stageName?: string;
    totalCount?: number;
    approvedCount?: number;
    pendingCount?: number;
    rejectedCount?: number;
  };
}

export interface SdpTechnicianStatusCount {
  name: string;
  count: number;
  color?: string;
  bucket: SdpStatusBucket;
}

export interface SdpTechnicianStat {
  technicianId: string;
  technicianName: string;
  email: string;
  isUnassigned: boolean;
  total: number;
  activeCount: number;
  openCount: number;
  inProgressCount: number;
  onHoldCount: number;
  resolvedClosedCount: number;
  overdueCount: number;
  unansweredCount: number;
  todayCount: number;
  todayActiveCount: number;
  todayResolvedCount: number;
  latestTicketAt: string | null;
  statusBreakdown: SdpTechnicianStatusCount[];
}

export interface SdpTicketSyncProgress {
  status: 'idle' | 'syncing' | 'cooldown' | 'completed' | 'paused' | 'partial' | 'error';
  isSyncing: boolean;
  targetMaxTickets: number;
  loadedCount: number;
  targetCount: number;
  totalAvailableInSdp: number;
  currentPage: number;
  effectivePageSize: number;
  rateLimitPerMin: number;
  requestsLastMinute: number;
  cooldownRemainingSec: number;
  etaSeconds: number | null;
  startedAt: string | null;
  completedAt: string | null;
  dataSource: 'live_sdp' | 'database_cache' | 'incremental_sync';
  lastError: string | null;
}

export interface SdpOverviewPayload {
  connector: {
    id: string;
    name: string;
    slug: string;
    baseUrl: string;
  };
  fetchedAt: string;
  latencyMs: number;
  totalAvailableInSdp: number;
  loadedCount: number;
  truncated: boolean;
  tickets: SdpTicketItem[];
  technicianStats: SdpTechnicianStat[];
  summary: {
    total: number;
    active: number;
    open: number;
    inProgress: number;
    onHold: number;
    resolvedClosed: number;
    unassigned: number;
    overdue: number;
    unanswered: number;
    activeTechnicians: number;
  };
  facets: {
    statuses: SdpNamedOption[];
    technicians: SdpNamedOption[];
    priorities: SdpNamedOption[];
    groups: SdpNamedOption[];
  };
  warnings: string[];
  syncProgress?: SdpTicketSyncProgress;
}

export interface SdpConversationEntry {
  id: string;
  type: 'reply' | 'notification' | 'conversation';
  senderName: string;
  senderEmail: string;
  toEmails: string[];
  subject: string;
  content: string;
  createdAt: string | null;
  createdAtMs: number | null;
  createdDisplay: string;
  isTechnician: boolean;
}

export interface SdpNoteEntry {
  id: string;
  addedBy: string;
  content: string;
  createdAt: string | null;
  createdAtMs: number | null;
  createdDisplay: string;
  showToRequester: boolean;
}

export interface SdpTicketWorklogEntry {
  id: string;
  technicianId: string;
  technicianName: string;
  technicianEmail: string;
  durationMs: number;
  description: string;
  startAt: string | null;
  startDisplay: string;
  recordedAt: string | null;
  recordedDisplay: string;
}

export interface SdpTicketWorklogTechSummary {
  technicianId: string;
  technicianName: string;
  technicianEmail: string;
  entriesCount: number;
  totalDurationMs: number;
}

export interface SdpTicketDetailPayload {
  ticket: SdpTicketItem;
  description: string;
  resolution: {
    content: string;
    submittedOn: string | null;
    submittedBy: string;
  } | null;
  conversations: SdpConversationEntry[];
  notes: SdpNoteEntry[];
  worklogs: SdpTicketWorklogEntry[];
  worklogSummaryByTech: SdpTicketWorklogTechSummary[];
  totalWorklogTimeMs: number;
  approvals: SdpTicketApprovalItem[];
  approvalSummary: SdpTicketApprovalSummary;
  history: SdpTicketHistoryEntry[];
  approvalsError?: string;
  historyError?: string;
  worklogError?: string;
  warnings: string[];
}

export type ManageEngineSdpDateRangePreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | '7d'
  | '14d'
  | '30d'
  | '60d'
  | '90d'
  | '180d'
  | '270d'
  | '1y'
  | '2y'
  | 'custom';

export type SdpRowAlertTimeUnit = 'minutes' | 'hours' | 'days';

export interface ManageEngineSdpFilterState {
  search: string;
  statuses: string[];
  technicians: string[];
  priorities: string[];
  groups: string[];
  overdueOnly: boolean;
  unassignedOnly: boolean;
  unansweredOnly: boolean;
  hideClosed: boolean;
  dateField: 'created' | 'lastResponse';
  dateRangePreset: ManageEngineSdpDateRangePreset;
  dateFrom: string;
  dateTo: string;
  sortBy:
    | 'created_desc'
    | 'created_asc'
    | 'last_response_desc'
    | 'last_response_asc'
    | 'id_desc';
  alertCreatedOlderThanValue?: number | null;
  alertCreatedOlderThanUnit?: SdpRowAlertTimeUnit;
  alertLastResponseOlderThanValue?: number | null;
  alertLastResponseOlderThanUnit?: SdpRowAlertTimeUnit;
}

export interface ManageEngineSdpSavedPreset {
  id: string;
  name: string;
  filters: ManageEngineSdpFilterState;
  isDefault?: boolean;
  updatedAt: string;
}

export interface ManageEngineSdpUserPreferences {
  selectedConnectorId: string;
  maxTickets: number;
  refreshIntervalSec: 0 | 30 | 60 | 120 | 300 | 600 | 900;
  refreshDefaultApplied?: boolean;
  rememberFilters: boolean;
  activeFilters: ManageEngineSdpFilterState;
  savedPresets: ManageEngineSdpSavedPreset[];
  activePresetId: string | null;
  visibleDashboardTechnicians?: string[];
  surveyQueryReportId?: string;
  updatedAt?: string | null;
}

export type SdpSurveySentiment = 'satisfied' | 'dissatisfied' | 'neutral' | 'none';

export interface SdpReportTicketMetric {
  id: string;
  displayId: string;
  subject: string;
  statusName: string;
  statusBucket: SdpStatusBucket;
  isClosed: boolean;
  technicianId: string;
  technicianName: string;
  isUnassigned: boolean;
  requesterName: string;
  groupName: string;
  priorityName: string;
  category: string;
  createdAt: string | null;
  createdAtMs: number | null;
  createdDisplay: string;
  firstResponseAtMs: number | null;
  firstStatusChangeAtMs: number | null;
  resolvedAtMs: number | null;
  completedAtMs?: number | null;
  firstResponseLatencyMs: number | null;
  firstStatusChangeLatencyMs: number | null;
  resolutionDurationMs: number | null;
  worklogEntriesCount: number;
  worklogTimeMs: number;
  timeElapsedMs: number | null;
  onHoldTimeMs: number | null;
  effectiveTimeSpentMs: number;
  spentTimeMs: number;
  totalCombinedTimeMs: number;
  statusDurationsMs?: Record<string, number>;
  isReopened: boolean;
  reopenedCount: number;
  tags: string[];
  surveySentiment: SdpSurveySentiment;
  surveyRating: number | null;
  surveyRatingMax: number | null;
  surveyRatingLabel: string;
  surveySubmittedAtMs: number | null;
}

export interface SdpReportTimeBucket {
  key: string;
  label: string;
  incomingCount: number;
  resolvedCount: number;
  selectedIncomingCount: number;
  selectedResolvedCount: number;
  worklogTimeMs: number;
}

export interface SdpReportHourBucket {
  hour: number;
  label: string;
  incomingCount: number;
  selectedIncomingCount: number;
  avgPerDay: number;
  sharePct: number;
}

export interface SdpReportMonthBucket {
  monthKey: string;
  label: string;
  incomingCount: number;
  resolvedClosedCount: number;
  selectedResolvedClosedCount: number;
}

export interface SdpReportTechnicianMetric {
  technicianId: string;
  technicianName: string;
  email: string;
  department: string;
  isUnassigned: boolean;
  totalTickets: number;
  referralCount: number;
  uniqueActiveTicketsCount?: number;
  sharePct: number;
  resolvedCount: number;
  resolutionRatePct: number;
  activeCount: number;
  overdueCount: number;
  reopenedCount: number;
  reopenedRatePct: number;
  reopenedTicketIds: string[];
  avgResolutionMs: number | null;
  avgFirstResponseLatencyMs: number | null;
  avgFirstStatusChangeLatencyMs: number | null;
  totalWorklogEntries: number;
  totalWorklogTimeMs: number;
  totalEffectiveTimeMs: number;
  totalSpentMs: number;
  totalHoldMs: number;
  totalCombinedMs: number;
  totalSpentMinutes: number;
  totalHoldMinutes: number;
  totalMinutes: number;
  avgSpentMinutes: number;
  avgHoldMinutes: number;
  avgTotalMinutes: number;
  avgTechnicianMinutes?: number;
  avgTotalHours: number;
  avgTotalDays: number;
  closedWithResolutionCount: number;
  totalResolutionMs: number;
  avgCloseHours: number;
  statusDurationsMs?: Record<string, number>;
  statusDurationsMinutes?: Record<string, number>;
  ticketsWithWorklogCount: number;
  selfLoggedDistinctTicketsCount?: number;
  worklogCoveragePct: number;
  surveyCount: number;
  satisfiedCount: number;
  satisfiedPct: number;
  satisfiedTicketIds: string[];
  dissatisfiedCount: number;
  dissatisfiedPct: number;
  dissatisfiedTicketIds: string[];
  neutralCount: number;
  neutralPct: number;
  neutralTicketIds: string[];
}

export interface SdpReportTagMetric {
  tagName: string;
  color?: string;
  ticketCount: number;
  shareOfAllTicketsPct: number;
  shareOfTaggedTicketsPct: number;
  resolvedCount: number;
  ticketIds: string[];
  topTechnicians: Array<{ technicianName: string; count: number }>;
}

export interface SdpReportStatusColumn {
  name: string;
  bucket: SdpStatusBucket;
  totalDurationMs: number;
  totalDurationMinutes: number;
  ticketCount: number;
}

export interface SdpReportDraftConfig {
  dateField: 'created' | 'lastResponse';
  dateRangePreset: ManageEngineSdpDateRangePreset;
  dateFrom: string;
  dateTo: string;
  technicians: string[];
  requesters: string[];
  statuses: string[];
  priorities: string[];
  groups: string[];
  search: string;
  hideClosed: boolean;
  overdueOnly: boolean;
  unassignedOnly: boolean;
  unansweredOnly: boolean;
  maxScanTickets: number;
  ictHeadcountOverride: number | null;
}

export interface SdpReportDateFacetOption {
  value: string;
  label: string;
  subLabel?: string;
  count: number;
}

export interface SdpReportDateFacetsPayload {
  connectorId: string;
  dateField: 'created' | 'lastResponse';
  dateRangePreset: ManageEngineSdpDateRangePreset;
  rangeStartIso: string | null;
  rangeEndIso: string | null;
  scannedCount: number;
  inRangeCount: number;
  unassignedCount: number;
  truncated: boolean;
  latencyMs: number;
  technicians: SdpNamedOption[];
  requesters: SdpReportDateFacetOption[];
  statuses: SdpReportDateFacetOption[];
  priorities: SdpReportDateFacetOption[];
  groups: SdpReportDateFacetOption[];
  warnings: string[];
}

export interface SdpTicketsReportPayload {
  connector: {
    id: string;
    name: string;
    slug: string;
    baseUrl: string;
  };
  generatedAt: string;
  latencyMs: number;
  dateRangePreset: ManageEngineSdpDateRangePreset;
  dateField: 'created' | 'lastResponse';
  rangeStartIso: string | null;
  rangeEndIso: string | null;
  rangeDays: number;
  rangeMonths: number;
  selectedTechnicians: string[];
  selectedRequesters?: string[];
  isComparisonMode: boolean;
  totalAvailableInSdp: number;
  scannedCount: number;
  inRangeAllCount: number;
  inRangeSelectedCount: number;
  enrichedTicketsCount: number;
  truncated: boolean;
  ictStaffHeadcount: number;
  ictStaffSource: 'selected' | 'active_catalog' | 'fallback';
  summary: {
    totalAllIncoming: number;
    selectedTechTotal: number;
    selectedTechSharePct: number;
    perCapitaAllTickets: number;
    perCapitaSelectedTickets: number;
    avgTicketsPerDay: number;
    avgTicketsPerDaySelected: number;
    avgMonthlyClosedAll: number;
    avgMonthlyClosedSelected: number;
    totalResolvedClosedAll: number;
    totalResolvedClosedSelected: number;
    surveyRespondedAll: number;
    surveyParticipationAllPct: number;
    surveyParticipationResolvedPct: number;
    surveyRespondedSelected: number;
    surveySatisfiedSelectedCount: number;
    surveySatisfiedSelectedPct: number;
    surveyDissatisfiedSelectedCount: number;
    surveyDissatisfiedSelectedPct: number;
    avgResolutionMsAll: number | null;
    avgResolutionMsSelected: number | null;
    avgFirstResponseLatencyMsAll: number | null;
    avgFirstResponseLatencyMsSelected: number | null;
    avgFirstStatusChangeLatencyMsAll: number | null;
    avgFirstStatusChangeLatencyMsSelected: number | null;
    reopenedCountAll: number;
    reopenedCountSelected: number;
    totalWorklogEntriesAll: number;
    totalWorklogTimeMsAll: number;
    worklogCoverageAllPct: number;
    taggedTicketsCount: number;
    taggedTicketsPct: number;
    distinctTagsCount: number;
  };
  worklogLeaderByEntries: {
    leader: SdpReportTechnicianMetric | null;
    runnerUp: SdpReportTechnicianMetric | null;
    marginEntries: number;
    marginDurationMs: number;
  };
  worklogLeaderByDuration: {
    leader: SdpReportTechnicianMetric | null;
    runnerUp: SdpReportTechnicianMetric | null;
    marginEntries: number;
    marginDurationMs: number;
  };
  dailySeries: SdpReportTimeBucket[];
  hourlySeries: SdpReportHourBucket[];
  monthlySeries: SdpReportMonthBucket[];
  technicianMetrics: SdpReportTechnicianMetric[];
  selectedTechnicianMetrics: SdpReportTechnicianMetric[];
  statusColumns?: SdpReportStatusColumn[];
  tagMetrics: SdpReportTagMetric[];
  topTimeConsumingTickets: SdpReportTicketMetric[];
  reopenedTickets: SdpReportTicketMetric[];
  ticketMetrics: SdpReportTicketMetric[];
  capabilities: {
    worklogApiSupported: boolean;
    historyApiSupported: boolean;
    surveyApiSupported: boolean;
    surveyQueryReportIdUsed?: string;
    detectedQueryReports?: Array<{ id: string; name: string }>;
    surveySourceNote: string;
    surveySourceNoteFa: string;
  };
  warnings: string[];
}

export interface SdpDeptBreakdownCount {
  department: string;
  isUnspecified: boolean;
  resolvedCount: number;
  resolvedPct: number;
  assignedTotalCount: number;
  ticketIds: string[];
}

export interface SdpDeptInvolvementTechRow {
  technicianId: string;
  technicianName: string;
  email: string;
  isUnassigned: boolean;
  totalAssignedCount: number;
  totalResolvedCount: number;
  totalActiveCount: number;
  departmentBreakdown: SdpDeptBreakdownCount[];
  resolvedTicketIds: string[];
}

export interface SdpDeptVolumeRow {
  department: string;
  isUnspecified: boolean;
  totalSubmittedCount: number;
  sharePct: number;
  resolvedCount: number;
  activeCount: number;
  uniqueRequestersCount: number;
  topTechnicians: Array<{ technicianName: string; resolvedCount: number; sharePct: number }>;
  topTags: Array<{ tagName: string; color?: string; count: number; sharePct: number }>;
  topCategories: Array<{ category: string; count: number }>;
  sampleTicketIds: string[];
}

export interface SdpRequesterTagSummary {
  tagName: string;
  color?: string;
  count: number;
  sharePct: number;
}

export interface SdpTopRequesterRow {
  requesterKey: string;
  requesterId: string;
  requesterName: string;
  email: string;
  department: string;
  isUnspecifiedDept: boolean;
  totalSubmittedCount: number;
  shareOfAllPct: number;
  resolvedCount: number;
  activeCount: number;
  topProblemTag: SdpRequesterTagSummary | null;
  topTags: SdpRequesterTagSummary[];
  topCategory: string;
  sampleTicketIds: string[];
}

export interface SdpAccessIssueTagRow {
  tagName: string;
  color?: string;
  totalCount: number;
  shareOfAllTicketsPct: number;
  shareOfTaggedTicketsPct: number;
  resolvedCount: number;
  topDepartments: Array<{ department: string; count: number }>;
  topRequesters: Array<{ requesterName: string; department: string; count: number }>;
  topTechnicians: Array<{ technicianName: string; count: number }>;
  sampleTicketIds: string[];
}

export interface SdpDeptInvolvementTicketCompact {
  id: string;
  displayId: string;
  subject: string;
  technicianId: string;
  technicianName: string;
  isUnassigned: boolean;
  requesterKey: string;
  requesterName: string;
  requesterEmail: string;
  department: string;
  isUnspecifiedDept: boolean;
  isClosed: boolean;
  statusName?: string;
  category: string;
  tags: string[];
  createdAt?: string | null;
  createdAtMs?: number | null;
  createdDisplay?: string;
  resolvedAt?: string | null;
  resolvedAtMs?: number | null;
  resolvedDisplay?: string;
}

export interface SdpDepartmentInvolvementReportPayload {
  connector: {
    id: string;
    name: string;
    slug: string;
    baseUrl: string;
  };
  generatedAt: string;
  latencyMs: number;
  dateRangePreset: ManageEngineSdpDateRangePreset;
  dateField: 'created' | 'lastResponse';
  rangeStartIso: string | null;
  rangeEndIso: string | null;
  rangeDays: number;
  totalAvailableInSdp: number;
  scannedCount: number;
  inRangeCount: number;
  resolvedCount: number;
  truncated: boolean;
  departmentsResolvedCount: number;
  departmentResolutionSources: {
    ticketDirect: number;
    requesterDirectory: number;
    assetsDb: number;
    ticketDetail: number;
    unspecified: number;
  };
  taggedTicketsCount: number;
  taggedTicketsPct: number;
  departments: Array<{ name: string; isUnspecified: boolean; totalCount: number; resolvedCount: number }>;
  technicians: SdpDeptInvolvementTechRow[];
  departmentVolumes: SdpDeptVolumeRow[];
  topRequestersAll: SdpTopRequesterRow[];
  accessIssueTags: SdpAccessIssueTagRow[];
  tagColors: Record<string, string>;
  tickets: SdpDeptInvolvementTicketCompact[];
  warnings: string[];
}

export interface SdpUserDirectoryEntry {
  id: string;
  name: string;
  email: string;
  department: string;
  jobTitle?: string;
  phone?: string;
  site?: string;
  loginName?: string;
}

export interface SdpUserAssetCompact {
  id: string;
  name: string;
  assetTag: string;
  serialNumber: string;
  assetType: string;
  productName: string;
  stateName: string;
  department: string;
  assignedDateDisplay: string;
}

export interface SdpUserTicketRow {
  id: string;
  displayId: string;
  subject: string;
  shortDescription: string;
  statusName: string;
  statusBucket: SdpStatusBucket;
  isClosed: boolean;
  priorityName: string;
  technicianId: string;
  technicianName: string;
  isUnassigned: boolean;
  groupName: string;
  category: string;
  subcategory: string;
  requestType: string;
  site: string;
  createdAt: string | null;
  createdAtMs: number | null;
  createdDisplay: string;
  firstResponseAt: string | null;
  firstResponseAtMs: number | null;
  firstResponseDisplay: string;
  resolvedAt: string | null;
  resolvedAtMs: number | null;
  resolvedDisplay: string;
  lastResponseAt: string | null;
  lastResponseAtMs: number | null;
  lastResponseDisplay: string;
  dueByAt: string | null;
  dueByAtMs: number | null;
  isOverdue: boolean;
  isFirstResponseOverdue: boolean;
  isReopened: boolean;
  reopenedCount: number;
  hasNotes: boolean;
  hasConversation: boolean;
  hasUnrepliedResponse: boolean;
  tags: string[];
  firstResponseHours: number | null;
  hasApproval: boolean;
  approvalState: SdpApprovalState;
  approvalStatusName: string;
  approverNames: string[];
  approvalSentAt: string | null;
  approvalSentAtMs: number | null;
  approvalSentDisplay: string;
  approvalActedAt: string | null;
  approvalActedAtMs: number | null;
  approvalActedDisplay: string;
  ticketToApprovalSentHours: number | null;
  firstResponseToApprovalSentHours: number | null;
  approvalDecisionHours: number | null;
  isApprovalPendingWaitHours: number | null;
  resolutionHours: number | null;
}

export interface SdpUserLifecycleAnalytics {
  averages: {
    ticketToFirstResponseHours: number | null;
    ticketToApprovalSentHours: number | null;
    firstResponseToApprovalSentHours: number | null;
    approvalSentToApprovedHours: number | null;
    ticketToResolutionHours: number | null;
    withFirstResponseCount: number;
    withApprovalCount: number;
    withApprovalSentCount: number;
    approvedCount: number;
    pendingApprovalCount: number;
    rejectedApprovalCount: number;
  };
  dispatchDelayBuckets: {
    within2h: number;
    gt2To4h: number;
    gt4To5h: number;
    gt5h: number;
    gt2hTotal: number;
    gt4hTotal: number;
    gt5hTotal: number;
  };
  decisionDelayBuckets: {
    within2h: number;
    gt2To4h: number;
    gt4To5h: number;
    gt5To24h: number;
    gt24h: number;
    gt2hTotal: number;
    gt4hTotal: number;
    gt5hTotal: number;
    gt24hTotal: number;
  };
}

export interface SdpUserTicketHistoryPayload {
  connector: {
    id: string;
    name: string;
    slug: string;
    baseUrl: string;
  };
  generatedAt: string;
  latencyMs: number;
  query: string;
  dateRangePreset: ManageEngineSdpDateRangePreset;
  rangeStartIso: string | null;
  rangeEndIso: string | null;
  allTimeTotalMatched: number;
  matchedUsers: SdpUserDirectoryEntry[];
  selectedUser: SdpUserDirectoryEntry | null;
  assignedAssets: SdpUserAssetCompact[];
  totalFound: number;
  scannedCount: number;
  totalAvailableInSdp: number;
  truncated: boolean;
  scanSource: 'server_filtered' | 'local_scan' | 'hybrid';
  summary: {
    totalTickets: number;
    resolvedTickets: number;
    openTickets: number;
    reopenedTickets: number;
    reopenedRatePct: number;
    overdueTickets: number;
    unrepliedTickets: number;
    firstTicketAt: string | null;
    firstTicketDisplay: string;
    lastTicketAt: string | null;
    lastTicketDisplay: string;
    avgResolutionHours: number | null;
    resolutionRatePct: number;
    activeDaysSpan: number;
  };
  lifecycleAnalytics: SdpUserLifecycleAnalytics;
  topTags: Array<{ tagName: string; color?: string; count: number; sharePct: number }>;
  topCategories: Array<{ category: string; count: number; sharePct: number }>;
  topTechnicians: Array<{
    technicianName: string;
    totalCount: number;
    resolvedCount: number;
    sharePct: number;
  }>;
  statusBreakdown: Array<{
    statusName: string;
    bucket: SdpStatusBucket;
    count: number;
    sharePct: number;
  }>;
  priorityBreakdown: Array<{ priorityName: string; count: number; sharePct: number }>;
  monthlyTrend: Array<{ monthKey: string; submittedCount: number; resolvedCount: number }>;
  tagColors: Record<string, string>;
  tickets: SdpUserTicketRow[];
  warnings: string[];
}

// ============================================================================
// ManageEngine ServiceDesk Plus — Assets & Custody History
// ============================================================================

export type SdpAssetStateBucket =
  | 'in_use'
  | 'in_store'
  | 'repair'
  | 'disposed'
  | 'other';

export interface SdpAssetItem {
  id: string;
  name: string;
  assetTag: string;
  barcode: string;
  serialNumber: string;
  assetType: string;
  productName: string;
  category: string;
  manufacturer: string;
  model: string;
  state: {
    id: string;
    name: string;
    bucket: SdpAssetStateBucket;
  };
  assignedUser: {
    id: string;
    name: string;
    email?: string;
    department?: string;
    isAssigned: boolean;
  };
  department: string;
  site: string;
  location: string;
  vendor: string;
  acquisitionDate: string | null;
  acquisitionDisplay: string;
  warrantyExpiry: string | null;
  warrantyExpiryMs: number | null;
  warrantyDisplay: string;
  isWarrantyExpired: boolean;
  isWarrantyExpiringSoon: boolean;
  cost: string;
  ipAddress: string;
  macAddress: string;
  ciId: string;
  description: string;
  updatedAt: string | null;
  updatedAtMs: number | null;
  updatedDisplay: string;
  udfPairs: Array<{ key: string; label: string; value: string }>;
  pastHolders?: string[];
  transferCount?: number;
}

export interface SdpAssetFacetItem {
  id: string;
  name: string;
  count: number;
  email?: string;
  department?: string;
  bucket?: SdpAssetStateBucket;
}

export interface SdpAssetsSyncStatus {
  connectorId: string;
  autoSyncEnabled: boolean;
  syncIntervalMinutes: number;
  maxRetryAttempts: number;
  lastSyncStartedAt: string | null;
  lastSyncCompletedAt: string | null;
  lastSyncStatus: 'idle' | 'running' | 'success' | 'partial' | 'error';
  lastSyncTrigger: 'auto' | 'manual' | 'startup';
  lastSyncError: string | null;
  lastSyncDurationMs: number;
  lastSyncedCount: number;
  totalAvailableInSdp: number;
  consecutiveFailures: number;
  nextSyncAt: string | null;
  updatedBy: string | null;
  updatedAt: string;
  isSyncing: boolean;
  cachedAssetsCount: number;
}

export interface SdpAssetsOverviewPayload {
  connector: {
    id: string;
    name: string;
    slug: string;
    baseUrl: string;
  };
  fetchedAt: string;
  latencyMs: number;
  dataSource?: 'database_cache' | 'live_sdp';
  syncStatus?: SdpAssetsSyncStatus;
  totalAvailableInSdp: number;
  loadedCount: number;
  startIndex?: number;
  nextStartIndex?: number | null;
  hasMore?: boolean;
  truncated: boolean;
  searchApplied: string;
  assets: SdpAssetItem[];
  summary: {
    total: number;
    inUse: number;
    inStore: number;
    underRepair: number;
    disposed: number;
    otherState: number;
    assignedCount: number;
    unassignedCount: number;
    uniqueUsersCount: number;
    uniqueTypesCount: number;
    warrantyExpiringSoon: number;
    warrantyExpired: number;
  };
  facets: {
    types: SdpAssetFacetItem[];
    products: SdpAssetFacetItem[];
    states: SdpAssetFacetItem[];
    users: SdpAssetFacetItem[];
    departments: SdpAssetFacetItem[];
    sites: SdpAssetFacetItem[];
  };
  warnings: string[];
}

export interface SdpAssetCustodyEvent {
  id: string;
  timestamp: string | null;
  timestampMs: number | null;
  displayTime: string;
  action: string;
  changedBy: string;
  fieldName: string;
  fromValue: string;
  toValue: string;
  isOwnershipChange: boolean;
  source?: string;
  details: string;
}

export interface SdpAssetCustodyHolderSpan {
  holderName: string;
  fromDisplay: string;
  untilDisplay: string;
  changedBy: string;
  details: string;
  source?: string;
}

export interface SdpAssetDetailPayload {
  asset: SdpAssetItem;
  currentHolder: string;
  currentHolderEmail: string;
  previousHolders: SdpAssetCustodyHolderSpan[];
  custodyTimeline: SdpAssetCustodyEvent[];
  allHistoryEvents: SdpAssetCustodyEvent[];
  historySource:
    | 'audit_history'
    | 'history'
    | 'cmdb_history'
    | 'inline'
    | 'panel_sync_diff'
    | 'unavailable';
  historySupported: boolean;
  historyProbeInfo?: {
    supported: boolean;
    reason: 'supported' | 'permission_denied' | 'endpoint_not_exposed' | 'live_unavailable';
    httpCode?: number | null;
    matchedEndpoint?: string;
  };
  rawFields: Array<{ label: string; value: string }>;
  warnings: string[];
}


