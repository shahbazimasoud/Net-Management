import { Pool, PoolConfig, PoolClient } from 'pg';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import net from 'net';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { hashPassword } from './auth';
import { encryptServerSecret, decryptServerSecret, decryptServerSecretWithMeta, decryptVaultSecret, decryptVaultSecretWithMeta } from './vaultCrypto';
import type { HelpdeskNotificationConfig, HelpdeskNotificationRecipientMode } from '../src/types';
import type { HelpdeskMappedShareRegistryBackupRecord } from './helpdeskShareRegistry';

const currentDir = typeof __dirname !== 'undefined' ? __dirname : process.cwd();

// Load environment variables from candidate paths
const candidateEnvPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(currentDir, '.env'),
  path.resolve(currentDir, '..', '.env'),
  '/opt/nettopology/.env',
];

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}
dotenv.config();

export interface DbStatus {
  connected: boolean;
  engine: 'postgresql' | 'fallback_json';
  host: string;
  port: number;
  database: string;
  user: string;
  tablesCount?: number;
  usersCount?: number;
  devicesCount?: number;
  customMapsCount?: number;
  error?: string | null;
  lastChecked: string;
}

export function getDbConfig(): PoolConfig {
  if (process.env.DATABASE_URL) {
    return {
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
      max: 20,
    };
  }

  const host = process.env.DB_HOST || '127.0.0.1';
  const port = parseInt(process.env.DB_PORT || '5432', 10);
  const database = process.env.DB_NAME || 'nettopology_db';
  const user = process.env.DB_USER || 'nettopology_user';
  const password = process.env.DB_PASSWORD || '';

  return {
    host,
    port,
    database,
    user,
    password,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    max: 20,
  };
}

let pool: Pool | null = null;
let isPostgresReady = false;
let lastError: string | null = null;

const PG_PING_TTL_MS = 30_000;
const PG_FAILURE_COOLDOWN_MS = 15_000;
let lastPgSuccessAt = 0;
let lastPgFailureAt = 0;
let lastPgConfigSig = '';
let pgConnectInFlight: Promise<boolean> | null = null;

function getPgConfigSignature(): string {
  if (process.env.DATABASE_URL) {
    return `url:${process.env.DATABASE_URL}`;
  }
  return [
    process.env.DB_HOST || '127.0.0.1',
    process.env.DB_PORT || '5432',
    process.env.DB_NAME || 'nettopology_db',
    process.env.DB_USER || 'nettopology_user',
  ].join(':');
}

function safeParseJsonValue<T>(raw: any, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw as T;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return fallback;
  }
}

export function getPgPool(): Pool | null {
  return pool;
}

export function isPostgresConnected(): boolean {
  return isPostgresReady && pool !== null;
}

export async function ensurePostgresConnection(forceRetry = false): Promise<boolean> {
  const now = Date.now();
  const configSig = getPgConfigSignature();
  const configChanged = configSig !== lastPgConfigSig;

  if (!forceRetry && !configChanged) {
    if (isPostgresReady && pool && now - lastPgSuccessAt < PG_PING_TTL_MS) {
      return true;
    }
    if (!isPostgresReady && lastPgFailureAt > 0 && now - lastPgFailureAt < PG_FAILURE_COOLDOWN_MS) {
      return false;
    }
    if (pgConnectInFlight) {
      return pgConnectInFlight;
    }
  }

  const attempt = (async (): Promise<boolean> => {
    if (isPostgresReady && pool && !configChanged) {
      try {
        const pingClient = await pool.connect();
        pingClient.release();
        lastPgSuccessAt = Date.now();
        lastPgFailureAt = 0;
        lastPgConfigSig = configSig;
        return true;
      } catch {
        isPostgresReady = false;
        lastPgSuccessAt = 0;
        try {
          await pool.end();
        } catch {}
        pool = null;
      }
    }

    if (configChanged && pool) {
      isPostgresReady = false;
      lastPgSuccessAt = 0;
      try {
        await pool.end();
      } catch {}
      pool = null;
    }

    try {
      const config = getDbConfig();
      if (!pool) {
        pool = new Pool(config);
        pool.on('error', () => {
          isPostgresReady = false;
          lastPgSuccessAt = 0;
        });
      }

      const client = await pool.connect();
      client.release();
      isPostgresReady = true;
      lastError = null;
      lastPgSuccessAt = Date.now();
      lastPgFailureAt = 0;
      lastPgConfigSig = configSig;
      return true;
    } catch (err: any) {
      isPostgresReady = false;
      lastError = err.message || 'PostgreSQL not reachable';
      lastPgSuccessAt = 0;
      lastPgFailureAt = Date.now();
      lastPgConfigSig = configSig;
      if (pool) {
        try {
          await pool.end();
        } catch {}
        pool = null;
      }
      return false;
    }
  })();

  pgConnectInFlight = attempt;
  try {
    return await attempt;
  } finally {
    if (pgConnectInFlight === attempt) {
      pgConnectInFlight = null;
    }
  }
}

// Local persistent file fallback (used if PostgreSQL is offline or unprovisioned)
const FALLBACK_FILE = path.join(process.cwd(), 'backend', 'database_store.json');

export interface RemoteServer {
  id: string;
  name: string;
  hostname?: string;
  ip: string;
  os_type: 'linux' | 'windows';
  os_distro?: string;
  environment: 'Production' | 'Staging' | 'Development' | 'Testing' | 'DMZ' | 'DR';
  category: string;
  role: string;
  tags: string[];
  ssh_port?: number;
  ssh_username?: string;
  ssh_password?: string;
  ssh_password_set?: boolean;
  ssh_vault_item_id?: string;
  ssh_key_path?: string;
  ssh_key?: string;
  default_shell?: 'bash' | 'zsh' | 'sh';
  win_protocol?: 'rdp' | 'powershell' | 'winrm' | 'ssh';
  win_port?: number;
  win_username?: string;
  win_password?: string;
  win_password_set?: boolean;
  win_vault_item_id?: string;
  win_domain?: string;
  rdp_security?: 'any' | 'nla' | 'tls' | 'rdp';
  vnc_port?: number;
  vnc_username?: string;
  vnc_password?: string;
  prompt_password_on_connect?: boolean;
  recording_policy?: 'inherit' | 'always' | 'disabled';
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
  status: 'online' | 'offline' | 'unreachable' | 'maintenance' | 'untested';
  cpu_cores?: number;
  ram_gb?: number;
  disk_gb?: number;
  uptime_str?: string;
  location?: string;
  notes?: string;
  description?: string;
  created_at?: string;
  updated_at?: string;
}

export interface FallbackStore {
  users: any[];
  user_groups: any[];
  access_policies: any[];
  devices: any[];
  device_groups: any[];
  custom_maps: any[];
  topology_hierarchy: any[];
  physical_hierarchy?: PhysicalHierarchyStructured;
  device_placements?: DevicePlacementRecord[];
  node_positions: Record<string, Record<string, { x: number; y: number }>>;
  audit_logs: any[];
  ad_config: any;
  device_sticky_notes?: any[];
  remote_servers?: RemoteServer[];
  server_categories?: ServerCategory[];
  user_password_vault?: UserVaultItem[];
  bulk_server_reports?: any[];
  general_settings?: PanelGeneralSettings;
  scheduled_backup_jobs?: ScheduledBackupJob[];
  email_config?: EmailConfig;
  telegram_config?: TelegramAlertConfig;
  helpdesk_notification_config?: HelpdeskNotificationConfig;
  audit_report_schedule?: any;
  audit_email_reports?: any[];
  config_templates?: any[];
  system_security_keys?: SystemSecurityKeysRecord[];
  server_command_audit_logs?: any[];
  two_factor_trusted_devices?: any[];
  device_command_audit_logs?: any[];
  portal_audit_logs?: any[];
  log_retention_config?: any;
  update_channel_config?: StoredUpdateChannelRecord;
  comms_channels?: any[];
  comms_channel_members?: any[];
  comms_messages?: any[];
  comms_notifications?: any[];
  user_security_profiles?: any[];
  action_approval_requests?: any[];
  action_approval_grants?: any[];
  auth_blocklist?: any[];
  session_recording_settings?: any;
  remote_session_recordings?: any[];
  session_recording_markers?: any[];
  ssl_certificates?: any[];
  helpdesk_connection_history?: HelpdeskConnectionHistoryRecord[];
  helpdesk_user_history?: HelpdeskUserHistoryRecord[];
  helpdesk_group_history?: HelpdeskGroupHistoryRecord[];
  helpdesk_switch_locator_history?: HelpdeskSwitchLocatorHistoryRecord[];
  helpdesk_fortigate_history?: HelpdeskFortigateHistoryRecord[];
  helpdesk_network_drive_backups?: HelpdeskMappedShareRegistryBackupRecord[];
  helpdesk_exceptions?: HelpdeskExceptionRecord[];
  external_api_integrations?: ExternalApiIntegrationRecord[];
  user_dashboard_layouts?: Record<string, any>;
  user_dashboard_telemetry_cache?: Record<string, any>;
  panel_user_sessions?: any[];
  manageengine_asset_sync_settings?: Record<string, any>;
  manageengine_assets_cache?: Record<string, any[]>;
  manageengine_asset_custody_history?: Record<string, any[]>;
  manageengine_sdp_ticket_sync_state?: Record<string, any>;
  manageengine_sdp_tickets_cache?: Record<string, any[]>;
  imagicle_sync_settings?: Record<string, any>;
  imagicle_call_records?: Record<string, any[]>;
  imagicle_summary_snapshots?: Record<string, any[]>;
  imagicle_directory_cache?: Record<string, any[]>;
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

export interface ExternalApiHeaderPair {
  key: string;
  value: string;
}

export interface ExternalApiOAuthConfig {
  clientId: string;
  tokenUrl: string;
  scope: string;
}

export interface ExternalApiEncryptedOAuthSecrets {
  clientSecret?: string;
  accessToken?: string;
  refreshToken?: string;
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

export interface ExternalApiIntegrationRecord {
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
  encryptedSecret: string;
  encryptedApiToken?: string;
  oauthConfig: ExternalApiOAuthConfig;
  encryptedOauthSecrets: ExternalApiEncryptedOAuthSecrets;
  verifySsl: boolean;
  timeoutMs: number;
  enabled: boolean;
  defaultHeaders: ExternalApiHeaderPair[];
  healthPath: string;
  healthMethod: ExternalApiHttpMethod;
  tags: string[];
  description: string;
  lastTestStatus: 'untested' | 'ok' | 'error';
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

export interface ExternalApiIntegrationClientView {
  id: string;
  name: string;
  slug: string;
  provider: ExternalApiProvider;
  baseUrl: string;
  authType: ExternalApiAuthType;
  headerName: string;
  queryParamName: string;
  username: string;
  loginDomain: string;
  hasSecret: boolean;
  secretMasked: string;
  hasApiToken: boolean;
  apiTokenMasked: string;
  oauthConfig: ExternalApiOAuthClientView;
  verifySsl: boolean;
  timeoutMs: number;
  enabled: boolean;
  defaultHeaders: ExternalApiHeaderPair[];
  healthPath: string;
  healthMethod: ExternalApiHttpMethod;
  tags: string[];
  description: string;
  lastTestStatus: 'untested' | 'ok' | 'error';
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

export type HelpdeskExceptionRuleType = 'ip' | 'local_user' | 'ad_user' | 'ad_group';

export interface HelpdeskExceptionRecord {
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

export interface HelpdeskConnectionHistoryRecord {
  id: string;
  targetIp: string;
  hostname: string;
  osName: string;
  osFamily: 'windows' | 'linux' | 'unknown';
  loggedInUser: string;
  sessionUsername: string;
  protocolRequested: string;
  protocolUsed: string;
  portUsed: number;
  jeaConfigName?: string;
  status: 'success' | 'failed';
  errorMessage?: string;
  actorName: string;
  actorRole: string;
  connectedAt: string;
}

export interface HelpdeskUserHistoryRecord {
  id: string;
  queryTarget: string;
  samAccountName: string;
  displayName: string;
  department: string;
  jobTitle: string;
  primaryEmail: string;
  domainName: string;
  domainController: string;
  methodUsed: 'ldaps' | 'ldap' | 'winrm_adsi' | 'unknown';
  portUsed: number;
  accountEnabled: boolean | null;
  accountLocked: boolean | null;
  passwordExpired: boolean | null;
  mailboxUsedBytes: number | null;
  mailboxQuotaBytes: number | null;
  mailboxUsedPercent: number | null;
  status: 'success' | 'failed';
  errorMessage?: string;
  actionType: 'inspect' | 'unlock';
  actorName: string;
  actorRole: string;
  checkedAt: string;
}

export interface HelpdeskGroupHistoryRecord {
  id: string;
  queryTarget: string;
  samAccountName: string;
  cn: string;
  distinguishedName: string;
  organizationalUnit: string;
  groupScope: 'DomainLocal' | 'Global' | 'Universal' | 'BuiltinLocal' | 'Unknown';
  groupCategory: 'Security' | 'Distribution';
  domainName: string;
  domainController: string;
  methodUsed: 'ldaps' | 'ldap' | 'winrm_adsi' | 'unknown';
  portUsed: number;
  memberCount: number | null;
  nestedGroupCount: number | null;
  parentGroupCount: number | null;
  isPrivileged: boolean;
  adminCount: boolean;
  whenCreated: string | null;
  creatorDisplay: string;
  status: 'success' | 'failed';
  errorMessage?: string;
  actionType: 'inspect' | 'add_member' | 'remove_member';
  actionTargetMember?: string;
  actorName: string;
  actorRole: string;
  checkedAt: string;
}

export interface HelpdeskSwitchLocatorHistoryRecord {
  id: string;
  targetQuery: string;
  queryType: 'ipv4' | 'mac';
  resolvedIp: string;
  resolvedMac: string;
  endpointHostname: string;
  macSource: 'client_cached' | 'endpoint_live' | 'switch_arp_fallback' | 'direct_mac';
  vendorName: string;
  matchedSwitchId: string;
  matchedSwitchName: string;
  matchedSwitchIp: string;
  matchedPort: string;
  vlan: string;
  reasonCode: string;
  traceStrategyUsed: 'fast_hop' | 'full_parallel';
  switchesScannedCount: number;
  switchesActiveCount: number;
  durationMs: number;
  status: 'success' | 'not_found' | 'failed';
  errorMessage?: string;
  actorName: string;
  actorRole: string;
  checkedAt: string;
}

export interface HelpdeskFortigateHistoryRecord {
  id: string;
  connectorId: string;
  connectorName: string;
  fortigateHost: string;
  vdom: string;
  targetIp: string;
  targetUsername: string;
  resolvedIp: string;
  resolvedUsername: string;
  deviceHostname: string;
  deviceMac: string;
  deviceOs: string;
  isAuthenticated: boolean;
  authMethod: string;
  vpnActive: boolean;
  vpnType: string;
  vpnTunnelIp: string;
  activeSessionCount: number;
  matchedPolicyCount: number;
  totalTxBytes: number;
  totalRxBytes: number;
  internalPathsCount: number;
  durationMs: number;
  status: 'success' | 'not_found' | 'failed';
  errorMessage?: string;
  actorName: string;
  actorRole: string;
  checkedAt: string;
}

export interface SystemSecurityKeysRecord {
  key_name: string;
  master_key: string;
  legacy_keys: string[];
  created_at?: string;
  updated_at?: string;
}

export interface SecurityKeychain {
  masterKey: string;
  legacyKeys: string[];
}

export interface ScheduledBackupJob {
  id: string;
  name: string;
  enabled: boolean;
  schedule_type: 'hourly' | 'daily' | 'weekly' | 'custom_interval';
  run_time: string; // e.g. "02:00"
  days_of_week: number[]; // [0..6]
  interval_minutes: number;
  scope: 'full' | 'devices_topology' | 'security_rbac' | 'servers_only' | 'templates_only';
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

export const DEFAULT_SCHEDULED_BACKUP_JOBS: ScheduledBackupJob[] = [
  {
    id: 'job-daily-dr',
    name: 'Daily Disaster Recovery Snapshot (بکاپ جامع روزانه)',
    enabled: true,
    schedule_type: 'daily',
    run_time: '03:00',
    days_of_week: [0, 1, 2, 3, 4, 5, 6],
    interval_minutes: 1440,
    scope: 'full',
    encrypt: false,
    sanitize: false,
    retention_count: 10,
    retention_days: 30,
    last_status: 'idle',
    created_at: '2026-09-14T00:00:00.000Z',
    updated_at: '2026-09-14T00:00:00.000Z',
  },
  {
    id: 'job-servers-fleet',
    name: 'Server Fleet Configuration Backup (بکاپ ناوگان سرورها)',
    enabled: true,
    schedule_type: 'daily',
    run_time: '04:00',
    days_of_week: [0, 1, 2, 3, 4, 5, 6],
    interval_minutes: 1440,
    scope: 'servers_only',
    encrypt: false,
    sanitize: false,
    retention_count: 14,
    retention_days: 14,
    last_status: 'idle',
    created_at: '2026-09-14T00:00:00.000Z',
    updated_at: '2026-09-14T00:00:00.000Z',
  },
];

export interface DevicePlacementRecord {
  id: string;
  device_id: string;
  building: string;
  floor: string;
  unit: string;
  rack: string;
  section: string;
  location?: string;
  hierarchy_id?: string;
  position_u?: number;
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PhysicalHierarchyStructured {
  buildings: string[];
  floors: Record<string, string[]>;
  units: Record<string, string[]>;
  racks: Record<string, string[]>;
  sections: Record<string, string[]>;
}

export interface UserVaultItem {
  id: string;
  user_id: string;
  name: string;
  username?: string;
  encrypted_password: string;
  iv: string;
  tag: string;
  password_hash?: string;
  password_salt?: string;
  category?: string;
  target_host?: string;
  notes?: string;
  tags?: string[];
  strength?: string;
  created_at: string;
  updated_at: string;
}

export interface ServerCategory {
  id: string;
  name: string;
  name_fa?: string;
  description?: string;
  color?: string;
  is_default?: boolean;
  serverCount?: number;
  created_at?: string;
  updated_at?: string;
}

function loadInitialDevices(): any[] {
  try {
    const netPath = path.join(process.cwd(), 'backend', 'network_data.json');
    if (fs.existsSync(netPath)) {
      const parsed = JSON.parse(fs.readFileSync(netPath, 'utf-8'));
      if (Array.isArray(parsed.devices) && parsed.devices.length > 0) {
        return parsed.devices.map((d: any) => ({
          ...d,
          ports: Array.isArray(d.ports) && d.ports.length > 0
            ? d.ports
            : (parsed.ports && Array.isArray(parsed.ports[d.id]) ? parsed.ports[d.id] : []),
          building: (d.building && !d.building.includes('ساختمان مرکزی') && !d.building.includes('Central Bldg') && !d.building.includes('ساختمان مهندسی') && !d.building.includes('Engineering Bldg') && !d.building.includes('ساختمان اداری')) ? d.building : '',
          floor: (d.floor && !d.floor.includes('Floor') && !d.floor.includes('طبقه')) ? d.floor : '',
          unit: (d.unit && !d.unit.includes('اتاق سرور') && !d.unit.includes('Server Room') && !d.unit.includes('IDF')) ? d.unit : '',
          rack: (d.rack && !d.rack.includes('Rack-A') && !d.rack.includes('Rack-B')) ? d.rack : '',
          section: (d.section && !d.section.includes('بخش شبکه')) ? d.section : '',
          hierarchy_id: d.hierarchy_id || '',
        }));
      }
    }
  } catch (e) {
    console.error('[DB] Failed to load devices from network_data.json', e);
  }
  return [];
}

const DEFAULT_USER_GROUPS = [
  {
    id: 'group-admin',
    name: 'مدیران ارشد شبکه (Super Administrators)',
    description: 'دسترسی نامحدود به تمامی منابع، نقشه‌ها، پیکربندی تجهیزات و احراز هویت',
    color: 'indigo',
    member_user_ids: ['user-admin'],
    is_builtin: true,
    created_at: new Date().toISOString()
  },
  {
    id: 'group-noc',
    name: 'تیم پایش و عملیات NOC (NOC Operations)',
    description: 'پایش برخط وضعیت لینک‌ها، اجرای ابزارهای عیب‌یابی و مشاهده نقشه‌ها',
    color: 'cyan',
    member_user_ids: [],
    is_builtin: false,
    created_at: new Date().toISOString()
  },
  {
    id: 'group-helpdesk-ops',
    name: 'کارشناسان پشتیبانی و هلپ‌دسک (Helpdesk Support)',
    description: 'پشتیبانی کاربران محلی، بررسی پورت‌ها و خطایابی کلاینت‌های شبکه',
    color: 'emerald',
    member_user_ids: [],
    is_builtin: false,
    created_at: new Date().toISOString()
  },
  {
    id: 'group-readonly',
    name: 'ناظران و مانیتورینگ فقط-خواندنی (Read-Only Auditors)',
    description: 'مشاهده گزارشات، نقشه‌های عمومی و ممیزی سیستم بدون امکان اعمال تغییرات',
    color: 'amber',
    member_user_ids: [],
    is_builtin: false,
    created_at: new Date().toISOString()
  }
];

export const DEFAULT_ACCESS_POLICIES = [
  {
    id: 'policy-helpdesk',
    name: 'سطح دسترسی تیم هلپ‌دسک (Helpdesk Operator Policy)',
    description: 'دسترسی محدود به سوئیچ‌های لایه دسترسی جهت تغییر ویلن، دیسکریپشن و بازنشانی پورت‌ها بدون دسترسی به کنسول CLI یا خاموش کردن پورت‌های حساس',
    is_builtin: true,
    isBuiltin: true,
    priority: 10,
    subjectType: 'local_group',
    subjectId: 'group-helpdesk-ops',
    subjectName: 'Helpdesk Operators (تیم هلپ‌دسک و پشتیبانی)',
    targetScope: 'groups',
    targetGroupIds: ['devgroup-access'],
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
    canBulkConfigureDevices: false,
    canBulkConfigureServers: false,
    canManageNavigationGovernance: false,
    canViewContracts: false,
    canViewLicenses: false,
    targetContractScope: 'all',
    targetContractIds: [],
    canAddContracts: false,
    canEditContracts: false,
    canDeleteContracts: false,
    canDeleteContractAttachments: false,
    targetLicenseScope: 'all',
    targetLicenseIds: [],
    canAddLicenses: false,
    canEditLicenses: false,
    canDeleteLicenses: false,
    canDeleteLicenseAttachments: false,
    canViewSslCertificates: false,
    canManageSslCertificates: false,
    targetSslScope: 'all',
    targetSslIds: [],
    canAddSslCertificates: false,
    canEditSslCertificates: false,
    canDeleteSslCertificates: false,
    canCheckSslCertificates: false,
    canViewHelpdesk: true,
    canViewHelpdeskUsers: true,
    canViewHelpdeskGroups: true,
    canViewHelpdeskAdReport: true,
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
    // Device & Port Actions
    terminalAccess: 'none',
    canToggleAdminStatus: false,
    canChangeVlan: true,
    canEditDescription: true,
    canTogglePortSecurity: true,
    canWriteMemory: false,
    canManageDevices: false,
    canApplyTemplates: false,
    canBatchOperate: false,
    canExportBackup: false,
    canImportBackup: false,
    canExportSchematic: false,
    defaultServerPermissions: {
      terminal: false,
      file_explorer: true,
      server_management: true,
      web_management: false,
      database_management: false,
      power_control: false,
      edit_properties: false,
      delete_server: false,
      session_recordings: false,
    },
    perServerPermissions: {},
    defaultDevicePermissions: {
      web_configs: true,
      terminal: false,
      apply_template: false,
      device_note: true,
      edit_properties: false,
      ping_keepalive: true,
      inspect_ports: true,
      write_memory: false,
      delete_device: false,
    },
    perDevicePermissions: {},
    created_at: new Date().toISOString(),
  },
  {
    id: 'policy-noc-observer',
    name: 'تیم پایش و مانیتورینگ NOC (Read-Only Observer)',
    description: 'دسترسی فقط خواندنی به تمام تجهیزات، توپولوژی، تلمتری پورت‌ها و اسکنر همسایگی همراه با دسترسی کنسول فقط خواندنی',
    is_builtin: true,
    isBuiltin: true,
    priority: 20,
    subjectType: 'local_group',
    subjectId: 'group-noc',
    subjectName: 'NOC Monitoring (مرکز عملیات شبکه)',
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
    canBulkConfigureDevices: false,
    canBulkConfigureServers: false,
    canManageNavigationGovernance: false,
    canViewContracts: true,
    canViewLicenses: true,
    targetContractScope: 'all',
    targetContractIds: [],
    canAddContracts: false,
    canEditContracts: false,
    canDeleteContracts: false,
    canDeleteContractAttachments: false,
    targetLicenseScope: 'all',
    targetLicenseIds: [],
    canAddLicenses: false,
    canEditLicenses: false,
    canDeleteLicenses: false,
    canDeleteLicenseAttachments: false,
    canViewSslCertificates: true,
    canManageSslCertificates: false,
    targetSslScope: 'all',
    targetSslIds: [],
    canAddSslCertificates: false,
    canEditSslCertificates: false,
    canDeleteSslCertificates: false,
    canCheckSslCertificates: true,
    canViewHelpdesk: true,
    canViewHelpdeskUsers: false,
    canViewHelpdeskGroups: false,
    canViewHelpdeskAdReport: false,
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
    // Device & Port Actions
    terminalAccess: 'view_only',
    canToggleAdminStatus: false,
    canChangeVlan: false,
    canEditDescription: false,
    canTogglePortSecurity: false,
    canWriteMemory: false,
    canManageDevices: false,
    canApplyTemplates: false,
    canBatchOperate: false,
    canExportBackup: false,
    canImportBackup: false,
    canExportSchematic: false,
    defaultServerPermissions: {
      terminal: false,
      file_explorer: false,
      server_management: true,
      web_management: true,
      database_management: true,
      power_control: false,
      edit_properties: false,
      delete_server: false,
      session_recordings: false,
    },
    perServerPermissions: {},
    defaultDevicePermissions: {
      web_configs: true,
      terminal: false,
      apply_template: false,
      device_note: true,
      edit_properties: false,
      ping_keepalive: true,
      inspect_ports: true,
      write_memory: false,
      delete_device: false,
    },
    perDevicePermissions: {},
    created_at: new Date().toISOString(),
  },
  {
    id: 'policy-super-admin',
    name: 'مدیر ارشد زیرساخت شبکه (Super Administrator)',
    description: 'دسترسی نامحدود به تمامی تجهیزات، کنسول‌های تعاملی SSH، رایت مموری، اعمال تمپلیت و تنظیمات امنیتی',
    is_builtin: true,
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
    canBulkConfigureDevices: true,
    canBulkConfigureServers: true,
    canManageNavigationGovernance: true,
    canViewContracts: true,
    canViewLicenses: true,
    targetContractScope: 'all',
    targetContractIds: [],
    canAddContracts: true,
    canEditContracts: true,
    canDeleteContracts: true,
    canDeleteContractAttachments: true,
    targetLicenseScope: 'all',
    targetLicenseIds: [],
    canAddLicenses: true,
    canEditLicenses: true,
    canDeleteLicenses: true,
    canDeleteLicenseAttachments: true,
    canViewSslCertificates: true,
    canManageSslCertificates: true,
    targetSslScope: 'all',
    targetSslIds: [],
    canAddSslCertificates: true,
    canEditSslCertificates: true,
    canDeleteSslCertificates: true,
    canCheckSslCertificates: true,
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
    // Device & Port Actions
    terminalAccess: 'full',
    canToggleAdminStatus: true,
    canChangeVlan: true,
    canEditDescription: true,
    canTogglePortSecurity: true,
    canWriteMemory: true,
    canManageDevices: true,
    canApplyTemplates: true,
    canBatchOperate: true,
    canExportBackup: true,
    canImportBackup: true,
    canExportDevices: true,
    canImportDevices: true,
    canExportServers: true,
    canImportServers: true,
    canExportTemplates: true,
    canImportTemplates: true,
    canExportSchematic: true,
    defaultServerPermissions: {
      terminal: true,
      file_explorer: true,
      server_management: true,
      web_management: true,
      database_management: true,
      power_control: true,
      edit_properties: true,
      delete_server: true,
      export_servers: true,
      import_servers: true,
      add_server: true,
      session_recordings: true,
    },
    canViewSessionRecordings: true,
    canPlaybackSessionRecordings: true,
    canDownloadSessionRecordings: true,
    canDeleteSessionRecordings: true,
    canManageSessionRecordingLegalHold: true,
    canManageSessionRecordingSettings: true,
    perServerPermissions: {},
    defaultDevicePermissions: {
      web_configs: true,
      terminal: true,
      apply_template: true,
      device_note: true,
      edit_properties: true,
      ping_keepalive: true,
      inspect_ports: true,
      write_memory: true,
      delete_device: true,
      export_devices: true,
      import_devices: true,
    },
    perDevicePermissions: {},
    created_at: new Date().toISOString(),
  },
];

const DEFAULT_DEVICE_GROUPS = [
  {
    id: 'devgroup-core',
    name: 'سوییچ‌های لایه هسته و توزیع (Core & Distribution)',
    description: 'سوییچ‌های پرسرعت Catalyst و Nexus مسئول ترافیک اصلی ستون‌فقرات',
    color: 'indigo',
    icon: 'Layers',
    device_ids: ['dev-core-01', 'dev-dist-bldg-a', 'dev-dist-bldg-b', 'dev-mikrotik-ccr2004', 'dev-dist-01', 'dev-core-02'],
    created_at: new Date().toISOString()
  },
  {
    id: 'devgroup-access',
    name: 'سوییچ‌های لایه دسترسی (Access Layer Switches)',
    description: 'سوییچ‌های ارتباط دهنده کلاینت‌ها، ایستگاه‌های کاری و اکسس‌پوینت‌ها',
    color: 'emerald',
    icon: 'Server',
    device_ids: ['dev-acc-bldg-a-f3', 'dev-acc-bldg-b-f2', 'dev-ap-bldg-a-f1', 'dev-ap-bldg-a-f3', 'dev-ap-bldg-b-f1', 'dev-acc-01', 'dev-acc-02', 'dev-acc-03'],
    created_at: new Date().toISOString()
  },
  {
    id: 'devgroup-routers',
    name: 'روترها و لبه شبکه WAN (Edge & Gateways)',
    description: 'تجهیزات مرزی مسیریابی، گیت‌وی اینترنت و تانل‌های VPN',
    color: 'cyan',
    icon: 'Radio',
    device_ids: ['dev-router-gw', 'dev-mikrotik-ccr2004', 'dev-wan-gw'],
    created_at: new Date().toISOString()
  }
];

const DEFAULT_HIERARCHY: any[] = [];

export function convertHierarchyNodesToStructured(nodes: any[]): PhysicalHierarchyStructured {
  const buildingsSet = new Set<string>();
  const floors: Record<string, string[]> = {};
  const units: Record<string, string[]> = {};
  const racks: Record<string, string[]> = {};
  const sections: Record<string, string[]> = {};

  if (!Array.isArray(nodes)) {
    return { buildings: [], floors: {}, units: {}, racks: {}, sections: {} };
  }

  const bldgIdToName = new Map<string, string>();
  for (const n of nodes) {
    if (n.type === 'building' && n.name) {
      buildingsSet.add(n.name);
      if (n.id) bldgIdToName.set(n.id, n.name);
    }
  }

  const floorIdToInfo = new Map<string, { bldg: string; floor: string }>();
  for (const n of nodes) {
    if (n.type === 'floor' && n.name) {
      let bldgName = n.metadata?.building || '';
      if (!bldgName && n.parentId && bldgIdToName.has(n.parentId)) {
        bldgName = bldgIdToName.get(n.parentId)!;
      }
      if (!bldgName) {
        bldgName = Array.from(buildingsSet)[0] || 'Default Building';
        buildingsSet.add(bldgName);
      }
      if (!floors[bldgName]) floors[bldgName] = [];
      if (!floors[bldgName].includes(n.name)) floors[bldgName].push(n.name);
      if (n.id) floorIdToInfo.set(n.id, { bldg: bldgName, floor: n.name });
    }
  }

  for (const n of nodes) {
    if (!n.name) continue;
    let bldg = n.metadata?.building || '';
    let flr = n.metadata?.floor || '';
    if ((!bldg || !flr) && n.parentId && floorIdToInfo.has(n.parentId)) {
      const info = floorIdToInfo.get(n.parentId)!;
      bldg = info.bldg;
      flr = info.floor;
    }
    if (!bldg || !flr) {
      const parent = nodes.find((item) => item.id === n.parentId);
      if (parent && parent.parentId && floorIdToInfo.has(parent.parentId)) {
        const info = floorIdToInfo.get(parent.parentId)!;
        bldg = info.bldg;
        flr = info.floor;
      }
    }

    if (bldg && flr) {
      buildingsSet.add(bldg);
      if (!floors[bldg]) floors[bldg] = [];
      if (!floors[bldg].includes(flr)) floors[bldg].push(flr);

      const key = `${bldg}:::${flr}`;
      if (n.type === 'unit') {
        const parentUnit = n.metadata?.parentUnit;
        if (parentUnit) {
          const parentKey = `${bldg}:::${flr}:::${parentUnit}`;
          if (!units[parentKey]) units[parentKey] = [];
          if (!units[parentKey].includes(n.name)) units[parentKey].push(n.name);
        }
        if (!units[key]) units[key] = [];
        if (!units[key].includes(n.name)) units[key].push(n.name);
      } else if (n.type === 'rack') {
        const parentNode = nodes.find((item) => item.id === n.parentId);
        const unitName = n.metadata?.unit || (parentNode?.type === 'unit' ? parentNode.name : '');
        if (unitName) {
          if (!units[key]) units[key] = [];
          if (!units[key].includes(unitName)) units[key].push(unitName);
          const unitRackKey = `${bldg}:::${flr}:::${unitName}`;
          if (!racks[unitRackKey]) racks[unitRackKey] = [];
          if (!racks[unitRackKey].includes(n.name)) racks[unitRackKey].push(n.name);
        } else {
          if (!racks[key]) racks[key] = [];
          if (!racks[key].includes(n.name)) racks[key].push(n.name);
        }
      } else if (n.type === 'section') {
        if (!sections[key]) sections[key] = [];
        if (!sections[key].includes(n.name)) sections[key].push(n.name);
      }
    }
  }

  return {
    buildings: Array.from(buildingsSet),
    floors,
    units,
    racks,
    sections,
  };
}

export function convertStructuredToHierarchyNodes(
  structured: Partial<PhysicalHierarchyStructured>,
  existingNodes: any[] = []
): any[] {
  const result: any[] = [];
  const bList = Array.isArray(structured.buildings) ? [...structured.buildings] : [];
  const fMap = structured.floors && typeof structured.floors === 'object' ? { ...structured.floors } : {};
  const uMap = structured.units && typeof structured.units === 'object' ? { ...structured.units } : {};
  const rMap = structured.racks && typeof structured.racks === 'object' ? { ...structured.racks } : {};
  const sMap = structured.sections && typeof structured.sections === 'object' ? { ...structured.sections } : {};

  // Ensure all buildings and floors referenced in keys are present in bList and fMap
  for (const map of [uMap, rMap, sMap]) {
    for (const key of Object.keys(map)) {
      const [b, f] = key.split(':::');
      if (b && !bList.includes(b)) bList.push(b);
      if (b && f) {
        if (!fMap[b]) fMap[b] = [];
        if (!fMap[b].includes(f)) fMap[b].push(f);
      }
    }
  }

  const cleanSlug = (str: string) =>
    str
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
      .replace(/^-|-$/g, '') || 'item';

  const bldgNameToId = new Map<string, string>();
  for (const b of bList) {
    const existing = existingNodes.find((n) => n.type === 'building' && n.name === b);
    const id = existing?.id || `bldg-${cleanSlug(b)}`;
    bldgNameToId.set(b, id);
    result.push({
      id,
      type: 'building',
      parentId: null,
      name: b,
      description: existing?.description || `Building: ${b}`,
      metadata: { ...(existing?.metadata || {}), address: existing?.metadata?.address || '' },
    });
  }

  const floorKeyToId = new Map<string, string>();
  for (const [bName, floors] of Object.entries(fMap)) {
    const bldgId = bldgNameToId.get(bName) || `bldg-${cleanSlug(bName)}`;
    if (!bldgNameToId.has(bName)) {
      result.push({
        id: bldgId,
        type: 'building',
        parentId: null,
        name: bName,
        description: `Building: ${bName}`,
        metadata: {},
      });
      bldgNameToId.set(bName, bldgId);
    }

    if (Array.isArray(floors)) {
      for (const flr of floors) {
        const existing = existingNodes.find(
          (n) => n.type === 'floor' && n.name === flr && (n.parentId === bldgId || n.metadata?.building === bName)
        );
        const id = existing?.id || `floor-${cleanSlug(bName)}-${cleanSlug(flr)}`;
        const key = `${bName}:::${flr}`;
        floorKeyToId.set(key, id);
        result.push({
          id,
          type: 'floor',
          parentId: bldgId,
          name: flr,
          description: existing?.description || `Floor ${flr} in ${bName}`,
          metadata: { ...(existing?.metadata || {}), building: bName },
        });
      }
    }
  }

  const unitKeyToId = new Map<string, string>();
  for (const [key, unitsList] of Object.entries(uMap)) {
    const parts = key.split(':::');
    const bName = parts[0];
    const flr = parts[1];
    const parentUnitName = parts[2];
    const floorKey = `${bName}:::${flr}`;
    const floorId = floorKeyToId.get(floorKey) || `floor-${cleanSlug(bName || 'bldg')}-${cleanSlug(flr || 'flr')}`;
    const parentUnitId = parentUnitName ? unitKeyToId.get(`${floorKey}:::${parentUnitName}`) : null;

    if (Array.isArray(unitsList)) {
      for (const unit of unitsList) {
        const existing = existingNodes.find(
          (n) => n.type === 'unit' && n.name === unit && (n.parentId === (parentUnitId || floorId) || n.metadata?.floor === flr)
        );
        const id = existing?.id || (parentUnitName
          ? `unit-${cleanSlug(bName || 'bldg')}-${cleanSlug(flr || 'flr')}-${cleanSlug(parentUnitName)}-${cleanSlug(unit)}`
          : `unit-${cleanSlug(bName || 'bldg')}-${cleanSlug(flr || 'flr')}-${cleanSlug(unit)}`);
        unitKeyToId.set(`${floorKey}:::${unit}`, id);
        result.push({
          id,
          type: 'unit',
          parentId: parentUnitId || floorId,
          name: unit,
          description: existing?.description || `Unit ${unit}`,
          metadata: {
            ...(existing?.metadata || {}),
            building: bName,
            floor: flr,
            ...(parentUnitName ? { parentUnit: parentUnitName } : {}),
          },
        });
      }
    }
  }

  for (const [key, racksList] of Object.entries(rMap)) {
    const parts = key.split(':::');
    const bName = parts[0] || 'Default Building';
    const flr = parts[1] || 'Floor 1';
    const unitName = parts[2] || '';
    const floorKey = `${bName}:::${flr}`;
    const floorId = floorKeyToId.get(floorKey) || `floor-${cleanSlug(bName || 'bldg')}-${cleanSlug(flr || 'flr')}`;
    const unitId = unitName ? unitKeyToId.get(`${floorKey}:::${unitName}`) || `unit-${cleanSlug(bName)}-${cleanSlug(flr)}-${cleanSlug(unitName)}` : null;

    if (Array.isArray(racksList)) {
      for (const rack of racksList) {
        const existing = existingNodes.find(
          (n) => n.type === 'rack' && n.name === rack && (n.parentId === (unitId || floorId) || (n.metadata?.floor === flr && (unitName ? n.metadata?.unit === unitName : !n.metadata?.unit)))
        );
        const id = existing?.id || (unitName
          ? `rack-${cleanSlug(bName)}-${cleanSlug(flr)}-${cleanSlug(unitName)}-${cleanSlug(rack)}`
          : `rack-${cleanSlug(bName)}-${cleanSlug(flr)}-${cleanSlug(rack)}`);
        result.push({
          id,
          type: 'rack',
          parentId: unitId || floorId,
          name: rack,
          description: existing?.description || `Rack ${rack}`,
          metadata: {
            ...(existing?.metadata || {}),
            building: bName,
            floor: flr,
            ...(unitName ? { unit: unitName } : {}),
          },
        });
      }
    }
  }

  for (const [key, sectionsList] of Object.entries(sMap)) {
    const [bName, flr] = key.split(':::');
    const floorId = floorKeyToId.get(key) || `floor-${cleanSlug(bName || 'bldg')}-${cleanSlug(flr || 'flr')}`;
    if (Array.isArray(sectionsList)) {
      for (const sec of sectionsList) {
        const existing = existingNodes.find(
          (n) => n.type === 'section' && n.name === sec && (n.parentId === floorId || n.metadata?.floor === flr)
        );
        const id = existing?.id || `sec-${cleanSlug(bName || 'bldg')}-${cleanSlug(flr || 'flr')}-${cleanSlug(sec)}`;
        result.push({
          id,
          type: 'section',
          parentId: floorId,
          name: sec,
          description: existing?.description || `Section ${sec}`,
          metadata: { ...(existing?.metadata || {}), building: bName, floor: flr },
        });
      }
    }
  }

  return result;
}

const DEFAULT_CUSTOM_MAPS: any[] = [];

const DEFAULT_NODE_POSITIONS: Record<string, Record<string, { x: number; y: number }>> = {};

const DEFAULT_AD_CONFIG: any = {
  enabled: false,
  domain: '',
  server: '',
  port: 389,
  useSsl: false,
  use_ssl: false,
  baseDn: '',
  base_dn: '',
  bindUser: '',
  bind_user: '',
  bindPassword: '',
  bind_password: '',
  userSearchBase: '',
  groupSearchBase: '',
  syncIntervalMinutes: 15,
  sync_interval_min: 15,
  autoSync: true,
  auto_sync: true,
  role_mappings: {},
  lastSyncStatus: 'idle',
  last_sync_status: 'idle',
  lastSyncMessage: '',
  lastSyncTime: null,
  last_sync: null,
  status: 'unconfigured',
  syncedGroups: [],
  syncedUsers: [],
};

function isLegacyMockAdSeed(cfg: any): boolean {
  if (!cfg || typeof cfg !== 'object') return false;
  const server = String(cfg.server || cfg.host || '').trim().toLowerCase();
  const domain = String(cfg.domain || '').trim().toLowerCase();
  const bindUser = String(cfg.bindUser || cfg.bind_user || '').trim().toLowerCase();
  const bindPass = String(cfg.bindPassword || cfg.bind_password || '');
  if (server !== '192.168.1.10' || domain !== 'corp.internal' || bindUser !== 'svc-netops@corp.internal') {
    return false;
  }
  if (bindPass && bindPass !== '••••••••••••') {
    return false;
  }
  const users = Array.isArray(cfg.syncedUsers) ? cfg.syncedUsers : [];
  if (users.length === 0) return true;
  const demoSams = new Set(['m.shahbazi', 'a.rezaei', 's.karimi', 'r.mohammadi']);
  return users.every((u: any) => demoSams.has(String(u?.samAccountName || '').toLowerCase()));
}

export const DEFAULT_SERVER_CATEGORIES: ServerCategory[] = [
  {
    id: 'cat-infrastructure',
    name: 'Infrastructure',
    name_fa: 'زیرساخت و شبکه',
    description: 'Core infrastructure, hypervisors, firewalls, and network appliances',
    color: 'blue',
    is_default: true,
  },
  {
    id: 'cat-database',
    name: 'Database',
    name_fa: 'پایگاه داده',
    description: 'Relational databases, SQL clusters, NoSQL datastores, and caching servers',
    color: 'emerald',
    is_default: true,
  },
  {
    id: 'cat-kubernetes',
    name: 'Kubernetes',
    name_fa: 'کوبرنتیز و کلاسترها',
    description: 'Kubernetes control plane, worker nodes, and containerized clusters',
    color: 'cyan',
    is_default: true,
  },
  {
    id: 'cat-web-app',
    name: 'Web / App',
    name_fa: 'وب و اپلیکیشن',
    description: 'Web applications, backend microservices, and reverse proxies',
    color: 'purple',
    is_default: true,
  },
  {
    id: 'cat-monitoring',
    name: 'Monitoring',
    name_fa: 'مانیتورینگ و لاگ',
    description: 'Observability, Prometheus, Grafana, logging, and APM systems',
    color: 'amber',
    is_default: true,
  },
  {
    id: 'cat-active-directory',
    name: 'Active Directory',
    name_fa: 'اکتیو دایرکتوری و هویت',
    description: 'Windows domain controllers, Kerberos, DNS, and identity servers',
    color: 'rose',
    is_default: true,
  },
  {
    id: 'cat-devops',
    name: 'DevOps & Automation',
    name_fa: 'دواپس و اتوماسیون',
    description: 'CI/CD runners, Ansible, Terraform, and automated deployment engines',
    color: 'indigo',
    is_default: true,
  },
  {
    id: 'cat-general',
    name: 'General',
    name_fa: 'عمومی',
    description: 'General purpose utility servers and multipurpose instances',
    color: 'teal',
    is_default: true,
  },
  {
    id: 'cat-uncategorized',
    name: 'Uncategorized',
    name_fa: 'دسته‌بندی‌نشده',
    description: 'System fallback category for newly added or unclassified servers',
    color: 'slate',
    is_default: true,
  },
];

export const DEFAULT_REMOTE_SERVERS: RemoteServer[] = [];

let cachedFallbackStore: FallbackStore | null = null;
let cachedFallbackMtimeMs = -1;
let cachedFallbackSize = -1;
let cachedFallbackMissing = false;

export function invalidateFallbackStoreCache(): void {
  cachedFallbackStore = null;
  cachedFallbackMtimeMs = -1;
  cachedFallbackSize = -1;
  cachedFallbackMissing = false;
}

let memoizedDefaultAdminPass = '';
let memoizedDefaultAdminHash: { hash: string; salt: string } | null = null;
function getMemoizedDefaultAdminHash(password: string): { hash: string; salt: string } {
  if (memoizedDefaultAdminHash && memoizedDefaultAdminPass === password) {
    return memoizedDefaultAdminHash;
  }
  memoizedDefaultAdminPass = password;
  memoizedDefaultAdminHash = hashPassword(password, 'seed_salt_admin_2026');
  return memoizedDefaultAdminHash;
}

export function loadFallbackStore(): FallbackStore {
  let store: any = null;
  let currentStat: fs.Stats | null = null;
  let readSucceeded = false;

  try {
    if (fs.existsSync(FALLBACK_FILE)) {
      currentStat = fs.statSync(FALLBACK_FILE);
      if (
        cachedFallbackStore &&
        !cachedFallbackMissing &&
        currentStat.mtimeMs === cachedFallbackMtimeMs &&
        currentStat.size === cachedFallbackSize
      ) {
        return cachedFallbackStore;
      }
      const raw = fs.readFileSync(FALLBACK_FILE, 'utf-8');
      store = JSON.parse(raw);
      readSucceeded = true;
    } else if (cachedFallbackStore && cachedFallbackMissing) {
      return cachedFallbackStore;
    }
  } catch (err) {
    console.error('[DB Fallback] Error reading fallback store:', err);
    if (cachedFallbackStore) {
      return cachedFallbackStore;
    }
  }

  // Initial admin credentials - reads password configured during panel installation in shell
  const initialAdminPassword =
    (process.env.ADMIN_INITIAL_PASSWORD && process.env.ADMIN_INITIAL_PASSWORD.trim()) || 'admin123';
  const defaultAdminHash = getMemoizedDefaultAdminHash(initialAdminPassword);

  const defaultUsers = [
    {
      id: 'user-admin',
      username: 'admin',
      password_hash: defaultAdminHash.hash,
      password_salt: defaultAdminHash.salt,
      full_name: 'مدیر ارشد شبکه (Network Administrator)',
      email: 'admin@nettopology.internal',
      role: 'Super Administrator',
      user_type: 'local',
      status: 'active',
      group_ids: ['group-admin'],
      is_builtin: true,
      created_at: '2026-09-14T00:00:00.000Z',
      last_login: new Date().toISOString()
    }
  ];

  if (!store || typeof store !== 'object') {
    store = {};
  }

  if (Array.isArray(store.users)) {
    // Sanitize: Purge all demo users (helpdesk_user, noc_operator, field_tech) and invalid/corrupted records
    store.users = store.users.filter(
      (u: any) =>
        u &&
        typeof u.username === 'string' &&
        u.username.trim().length > 0 &&
        !['helpdesk_user', 'noc_operator', 'field_tech'].includes(u.username.toLowerCase())
    );

    // Ensure an admin user exists (seed on initial creation only, do NOT overwrite existing user credentials)
    const adminIndex = store.users.findIndex(
      (u: any) => u && (u.username.toLowerCase() === 'admin' || u.id === 'user-admin')
    );
    if (adminIndex < 0) {
      store.users.unshift(defaultUsers[0]);
    }
  } else {
    store.users = defaultUsers;
  }

  if (Array.isArray(store.user_groups)) {
    // Clean demo user references from group memberships
    store.user_groups.forEach((g: any) => {
      if (Array.isArray(g.member_user_ids)) {
        g.member_user_ids = g.member_user_ids.filter(
          (m: string) => !['user-helpdesk', 'user-noc', 'helpdesk_local', 'noc_local', 'field_tech', 'helpdesk_user', 'noc_operator'].includes(m)
        );
      }
    });
  } else {
    store.user_groups = DEFAULT_USER_GROUPS;
  }
  if (!Array.isArray(store.access_policies) || store.access_policies.length === 0) {
    store.access_policies = DEFAULT_ACCESS_POLICIES;
  }
  if (!Array.isArray(store.devices) || store.devices.length === 0) {
    store.devices = loadInitialDevices();
  }
  if (!Array.isArray(store.device_groups) || store.device_groups.length === 0) {
    store.device_groups = DEFAULT_DEVICE_GROUPS;
  }
  if (!Array.isArray(store.custom_maps)) {
    store.custom_maps = [];
  } else {
    store.custom_maps = store.custom_maps.filter((m: any) => m && m.id !== 'map-enterprise-core' && !m.name?.includes('ستون‌فقرات') && !m.name?.includes('ستون فقرات'));
  }
  if (!Array.isArray(store.topology_hierarchy)) {
    store.topology_hierarchy = [];
  }
  if (!store.physical_hierarchy || !Array.isArray(store.physical_hierarchy.buildings)) {
    store.physical_hierarchy = convertHierarchyNodesToStructured(store.topology_hierarchy);
  }
  if (!Array.isArray(store.device_placements)) {
    store.device_placements = [];
  }
  if (!store.node_positions || Object.keys(store.node_positions).length === 0) {
    store.node_positions = DEFAULT_NODE_POSITIONS;
  }
  if (!store.ad_config) {
    store.ad_config = DEFAULT_AD_CONFIG;
  }
  if (!Array.isArray(store.device_sticky_notes)) {
    store.device_sticky_notes = [];
  }
  if (!Array.isArray(store.remote_servers)) {
    store.remote_servers = [];
  } else {
    // Filter out any mock servers
    store.remote_servers = store.remote_servers.filter(
      (s: any) => s && !['srv-web-prod01', 'srv-db-master', 'srv-ci-runner', 'srv-dc-corp01', 'srv-app-win01'].includes(s.id)
    );
  }
  if (!Array.isArray(store.server_categories) || store.server_categories.length === 0) {
    store.server_categories = [...DEFAULT_SERVER_CATEGORIES];
  }
  if (!Array.isArray(store.user_password_vault)) {
    store.user_password_vault = [];
  }
  if (!Array.isArray(store.bulk_server_reports)) {
    store.bulk_server_reports = [];
  }
  if (!Array.isArray(store.scheduled_backup_jobs) || store.scheduled_backup_jobs.length === 0) {
    store.scheduled_backup_jobs = [...DEFAULT_SCHEDULED_BACKUP_JOBS];
  }
  if (!Array.isArray(store.audit_logs)) {
    store.audit_logs = [
      {
        id: `audit-init-${Date.now()}`,
        timestamp: new Date().toISOString(),
        user_name: 'System',
        action: 'Database Initialization',
        category: 'system',
        target: 'PostgreSQL Core',
        status: 'success',
        details: 'Enterprise PostgreSQL schemas & fallback tables initialized successfully.',
        ip_address: '127.0.0.1',
        user_agent: 'NetTopology Backend Service'
      }
    ];
  }
  if (!Array.isArray(store.config_templates) || store.config_templates.length === 0) {
    try {
      const netPath = path.join(process.cwd(), 'backend', 'network_data.json');
      if (fs.existsSync(netPath)) {
        const raw = fs.readFileSync(netPath, 'utf-8');
        const data = JSON.parse(raw);
        if (Array.isArray(data.templates) && data.templates.length > 0) {
          store.config_templates = data.templates;
        }
      }
    } catch {}
    if (!Array.isArray(store.config_templates)) {
      store.config_templates = [];
    }
  }

  if (!Array.isArray(store.system_security_keys)) {
    store.system_security_keys = [];
  }

  if (!Array.isArray(store.device_command_audit_logs)) {
    store.device_command_audit_logs = [];
  }

  if (!Array.isArray(store.portal_audit_logs)) {
    store.portal_audit_logs = [];
  }

  if (!store.log_retention_config) {
    store.log_retention_config = {
      id: 'primary',
      retentionDays: 90,
      autoPurgeEnabled: true,
      backupBeforePurge: true,
      purgeScheduleTime: '02:00',
      lastCleanupTimestamp: null,
      lastCleanupDeletedCount: 0,
    };
  }

  if (!Array.isArray(store.comms_channels)) {
    store.comms_channels = [];
  }
  if (!Array.isArray(store.comms_channel_members)) {
    store.comms_channel_members = [];
  }
  if (!Array.isArray(store.comms_messages)) {
    store.comms_messages = [];
  }
  if (!Array.isArray(store.comms_notifications)) {
    store.comms_notifications = [];
  }
  if (!Array.isArray(store.user_security_profiles)) {
    store.user_security_profiles = [];
  }
  if (!Array.isArray(store.action_approval_requests)) {
    store.action_approval_requests = [];
  }
  if (!Array.isArray(store.action_approval_grants)) {
    store.action_approval_grants = [];
  }
  if (!Array.isArray(store.auth_blocklist)) {
    store.auth_blocklist = [];
  }
  if (!Array.isArray(store.helpdesk_exceptions)) {
    store.helpdesk_exceptions = [];
  }
  if (!Array.isArray(store.helpdesk_network_drive_backups)) {
    store.helpdesk_network_drive_backups = [];
  }
  if (!Array.isArray(store.external_api_integrations)) {
    store.external_api_integrations = [];
  }
  if (!Array.isArray(store.panel_user_sessions)) {
    store.panel_user_sessions = [];
  }
  if (!store.user_dashboard_telemetry_cache || typeof store.user_dashboard_telemetry_cache !== 'object') {
    store.user_dashboard_telemetry_cache = {};
  }
  if (!store.manageengine_asset_sync_settings || typeof store.manageengine_asset_sync_settings !== 'object') {
    store.manageengine_asset_sync_settings = {};
  }
  if (!store.manageengine_assets_cache || typeof store.manageengine_assets_cache !== 'object') {
    store.manageengine_assets_cache = {};
  }
  if (!store.manageengine_asset_custody_history || typeof store.manageengine_asset_custody_history !== 'object') {
    store.manageengine_asset_custody_history = {};
  }
  if (!store.manageengine_sdp_ticket_sync_state || typeof store.manageengine_sdp_ticket_sync_state !== 'object') {
    store.manageengine_sdp_ticket_sync_state = {};
  }
  if (!store.manageengine_sdp_tickets_cache || typeof store.manageengine_sdp_tickets_cache !== 'object') {
    store.manageengine_sdp_tickets_cache = {};
  }
  if (!store.imagicle_sync_settings || typeof store.imagicle_sync_settings !== 'object') {
    store.imagicle_sync_settings = {};
  }
  if (!store.imagicle_call_records || typeof store.imagicle_call_records !== 'object') {
    store.imagicle_call_records = {};
  }
  if (!store.imagicle_summary_snapshots || typeof store.imagicle_summary_snapshots !== 'object') {
    store.imagicle_summary_snapshots = {};
  }
  if (!store.imagicle_directory_cache || typeof store.imagicle_directory_cache !== 'object') {
    store.imagicle_directory_cache = {};
  }

  if (readSucceeded && currentStat) {
    cachedFallbackStore = store;
    cachedFallbackMtimeMs = currentStat.mtimeMs;
    cachedFallbackSize = currentStat.size;
    cachedFallbackMissing = false;
  } else if (!currentStat) {
    cachedFallbackStore = store;
    cachedFallbackMtimeMs = -1;
    cachedFallbackSize = -1;
    cachedFallbackMissing = true;
  }

  return store;
}

export function saveFallbackStore(data: FallbackStore): void {
  try {
    fs.mkdirSync(path.dirname(FALLBACK_FILE), { recursive: true });
    const tmpFile = `${FALLBACK_FILE}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmpFile, JSON.stringify(data), 'utf-8');
    fs.renameSync(tmpFile, FALLBACK_FILE);
    try {
      const st = fs.statSync(FALLBACK_FILE);
      cachedFallbackStore = data;
      cachedFallbackMtimeMs = st.mtimeMs;
      cachedFallbackSize = st.size;
      cachedFallbackMissing = false;
    } catch {
      invalidateFallbackStoreCache();
    }
  } catch (err) {
    console.error('[DB Fallback] Error saving fallback store:', err);
    invalidateFallbackStoreCache();
  }
}

/**
 * Synchronize all entities from fallback store to PostgreSQL if PostgreSQL is missing records
 */
async function syncFallbackToPostgres(client: PoolClient, initialData: FallbackStore): Promise<void> {
  // 1. Sync Users
  try {
    // Purge demo users from PostgreSQL database to maintain clean credentials
    await client.query("DELETE FROM users WHERE LOWER(username) IN ('helpdesk_user', 'noc_operator', 'field_tech')");

    // Seed initial admin user in PostgreSQL ONLY if no admin user exists yet (never overwrite changed password)
    const adminCheckRes = await client.query(
      "SELECT id FROM users WHERE LOWER(username) = 'admin' OR id = 'user-admin' LIMIT 1"
    );
    if (adminCheckRes.rows.length === 0) {
      const initialAdminPassword =
        (process.env.ADMIN_INITIAL_PASSWORD && process.env.ADMIN_INITIAL_PASSWORD.trim()) || 'admin123';
      const adminHash = hashPassword(initialAdminPassword, 'seed_salt_admin_2026');
      await client.query(
        `INSERT INTO users (id, username, password_hash, password_salt, full_name, email, role, user_type, status, group_ids, is_builtin, created_at, last_login)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         ON CONFLICT (id) DO NOTHING`,
        [
          'user-admin',
          'admin',
          adminHash.hash,
          adminHash.salt,
          'مدیر ارشد شبکه (Network Administrator)',
          'admin@nettopology.internal',
          'Super Administrator',
          'local',
          'active',
          JSON.stringify(['group-admin']),
          true,
          new Date().toISOString(),
          new Date().toISOString(),
        ]
      );
    }

    const existingUsersRes = await client.query('SELECT id, username FROM users');
    const existingUsernames = new Set(existingUsersRes.rows.map((r: any) => (r.username || '').toLowerCase()));
    const existingIds = new Set(existingUsersRes.rows.map((r: any) => r.id));

    for (const u of initialData.users) {
      if (!u || !u.username) continue;
      const cleanUser = u.username.toLowerCase();
      if (!existingUsernames.has(cleanUser) && !existingIds.has(u.id)) {
        await client.query(
          `INSERT INTO users (id, username, password_hash, password_salt, full_name, email, role, user_type, status, group_ids, is_builtin, created_at, last_login)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           ON CONFLICT (id) DO UPDATE SET
             username = EXCLUDED.username,
             full_name = EXCLUDED.full_name,
             email = EXCLUDED.email,
             role = EXCLUDED.role,
             user_type = EXCLUDED.user_type,
             status = EXCLUDED.status,
             group_ids = EXCLUDED.group_ids,
             is_builtin = EXCLUDED.is_builtin`,
          [
            u.id || `user-sync-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            u.username,
            u.password_hash || '',
            u.password_salt || '',
            (u.full_name || u.fullName || u.username).trim(),
            (u.email || `${cleanUser}@nettopology.internal`).trim(),
            u.role || 'Super Administrator',
            u.user_type || u.userType || 'local',
            u.status || 'active',
            JSON.stringify(u.group_ids || u.groupIds || []),
            Boolean(u.is_builtin ?? u.isBuiltin),
            u.created_at || u.createdAt || new Date().toISOString(),
            u.last_login || u.lastLogin || null,
          ]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] Users sync notice:', err.message);
  }

  // 2. Sync Custom Maps
  try {
    await client.query("DELETE FROM custom_maps WHERE id = 'map-enterprise-core' OR name LIKE '%ستون‌فقرات%' OR name LIKE '%ستون فقرات%'");
    const existingMapsRes = await client.query('SELECT id FROM custom_maps');
    const existingMapIds = new Set(existingMapsRes.rows.map((r: any) => r.id));
    const rawMapsToSync = (initialData.custom_maps && initialData.custom_maps.length > 0)
      ? initialData.custom_maps
      : DEFAULT_CUSTOM_MAPS;
    const mapsToSync = rawMapsToSync.filter((m: any) => m && m.id !== 'map-enterprise-core' && !m.name?.includes('ستون‌فقرات') && !m.name?.includes('ستون فقرات'));

    for (const m of mapsToSync) {
      if (!m || !m.id) continue;
      if (!existingMapIds.has(m.id)) {
        await client.query(
          `INSERT INTO custom_maps (
             id, name, description, map_type, nodes, connections, viewport, metadata, visibility, owner_id, owner_name, allowed_users, map_data, created_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             description = EXCLUDED.description,
             map_type = EXCLUDED.map_type,
             nodes = EXCLUDED.nodes,
             connections = EXCLUDED.connections,
             viewport = EXCLUDED.viewport,
             metadata = EXCLUDED.metadata,
             visibility = EXCLUDED.visibility,
             owner_id = EXCLUDED.owner_id,
             owner_name = EXCLUDED.owner_name,
             allowed_users = EXCLUDED.allowed_users,
             map_data = EXCLUDED.map_data,
             updated_at = EXCLUDED.updated_at`,
          [
            m.id,
            m.name || 'Untitled Map',
            m.description || '',
            m.type || m.map_type || 'schematic',
            JSON.stringify(m.devicePositions || m.nodes || {}),
            JSON.stringify(m.links || m.connections || []),
            JSON.stringify(m.viewport || { zoom: 1, pan: { x: 0, y: 0 } }),
            JSON.stringify(m.metadata || {}),
            m.visibility || 'public',
            m.ownerId || m.owner_id || 'user-admin',
            m.ownerName || m.owner_name || 'admin',
            JSON.stringify(m.allowedUsers || m.allowed_users || []),
            JSON.stringify(m),
            m.createdAt || m.created_at ? new Date(m.createdAt || m.created_at) : new Date(),
            new Date(),
          ]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] Custom Maps sync notice:', err.message);
  }

  // 3. Sync User Groups
  try {
    const groupCountRes = await client.query('SELECT count(*) as count FROM user_groups');
    if (parseInt(groupCountRes.rows[0]?.count || '0', 10) === 0) {
      const groupsToSeed = (initialData.user_groups && initialData.user_groups.length > 0)
        ? initialData.user_groups
        : DEFAULT_USER_GROUPS;
      for (const g of groupsToSeed) {
        await client.query(
          `INSERT INTO user_groups (id, name, description, color, member_user_ids, is_builtin, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO NOTHING`,
          [g.id, g.name, g.description, g.color, JSON.stringify(g.memberUserIds || g.member_user_ids || []), g.isBuiltin ?? g.is_builtin ?? false, g.created_at || new Date().toISOString()]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] User Groups sync notice:', err.message);
  }

  // 4. Sync Access Policies
  try {
    const policyCountRes = await client.query('SELECT count(*) as count FROM access_policies');
    if (parseInt(policyCountRes.rows[0]?.count || '0', 10) === 0) {
      const policiesToSeed = (initialData.access_policies && initialData.access_policies.length > 0)
        ? initialData.access_policies
        : DEFAULT_ACCESS_POLICIES;
      for (const p of policiesToSeed) {
        const { id, name, description, priority, isBuiltin, is_builtin, created_at, policyData, policy_data, ...rest } = p;
        const pData = policyData || policy_data || rest;
        await client.query(
          `INSERT INTO access_policies (id, name, description, priority, is_builtin, policy_data, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (id) DO NOTHING`,
          [p.id, p.name, p.description, p.priority || 100, p.isBuiltin ?? p.is_builtin ?? false, JSON.stringify(pData), created_at || p.created_at || new Date().toISOString()]
        );
      }
    }

    // Ensure all existing policies in PostgreSQL have defaultDevicePermissions and perDevicePermissions
    const existingPoliciesRes = await client.query('SELECT id, priority, policy_data FROM access_policies');
    for (const r of existingPoliciesRes.rows) {
      const pData = typeof r.policy_data === 'string' ? JSON.parse(r.policy_data) : (r.policy_data || {});
      let changed = false;
      if (!pData.defaultDevicePermissions) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.defaultDevicePermissions = isSuper
          ? {
              web_configs: true,
              terminal: true,
              apply_template: true,
              device_note: true,
              edit_properties: true,
              ping_keepalive: true,
              inspect_ports: true,
              write_memory: true,
              delete_device: true,
              port_power: true,
              port_mode: true,
              port_vlan: true,
              port_security: true,
              port_description: true,
              port_bridge: true,
              port_speed: true,
              port_cable_test: true,
            }
          : r.id === 'policy-noc-observer'
          ? {
              web_configs: true,
              terminal: false,
              apply_template: false,
              device_note: true,
              edit_properties: false,
              ping_keepalive: true,
              inspect_ports: true,
              write_memory: false,
              delete_device: false,
              port_power: false,
              port_mode: false,
              port_vlan: false,
              port_security: false,
              port_description: false,
              port_bridge: false,
              port_speed: false,
              port_cable_test: true,
            }
          : {
              web_configs: true,
              terminal: false,
              apply_template: false,
              device_note: true,
              edit_properties: false,
              ping_keepalive: true,
              inspect_ports: true,
              write_memory: false,
              delete_device: false,
              port_power: false,
              port_mode: false,
              port_vlan: false,
              port_security: false,
              port_description: false,
              port_bridge: false,
              port_speed: false,
              port_cable_test: true,
            };
        changed = true;
      } else {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const portActionKeys = [
          'port_power',
          'port_mode',
          'port_vlan',
          'port_security',
          'port_description',
          'port_bridge',
          'port_speed',
          'port_cable_test',
        ];
        for (const pk of portActionKeys) {
          if (pData.defaultDevicePermissions[pk] === undefined) {
            if (isSuper) {
              pData.defaultDevicePermissions[pk] = true;
            } else if (pk === 'port_cable_test') {
              pData.defaultDevicePermissions[pk] = true;
            } else if (pk === 'port_power') {
              pData.defaultDevicePermissions[pk] = Boolean(pData.canToggleAdminStatus || pData.canMikrotikToggleInterface);
            } else if (pk === 'port_vlan') {
              pData.defaultDevicePermissions[pk] = Boolean(pData.canChangeVlan || pData.canMikrotikBridgeVlan);
            } else if (pk === 'port_description') {
              pData.defaultDevicePermissions[pk] = Boolean(pData.canEditDescription || pData.canMikrotikComment);
            } else if (pk === 'port_security') {
              pData.defaultDevicePermissions[pk] = Boolean(pData.canTogglePortSecurity);
            } else {
              pData.defaultDevicePermissions[pk] = false;
            }
            changed = true;
          }
        }
      }
      if (!pData.perDevicePermissions) {
        pData.perDevicePermissions = {};
        changed = true;
      }
      if (pData.canBulkConfigureDevices === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.canBulkConfigureDevices = isSuper;
        changed = true;
      }
      if (pData.canBulkConfigureServers === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.canBulkConfigureServers = isSuper;
        changed = true;
      }
      if (pData.canManageNavigationGovernance === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.canManageNavigationGovernance = isSuper;
        changed = true;
      }
      if (pData.canViewContracts === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.canViewContracts = isSuper || r.id === 'policy-noc-observer';
        pData.canViewLicenses = isSuper || r.id === 'policy-noc-observer';
        pData.targetContractScope = 'all';
        pData.targetContractIds = [];
        pData.canAddContracts = isSuper;
        pData.canEditContracts = isSuper;
        pData.canDeleteContracts = isSuper;
        pData.canDeleteContractAttachments = isSuper;
        pData.targetLicenseScope = 'all';
        pData.targetLicenseIds = [];
        pData.canAddLicenses = isSuper;
        pData.canEditLicenses = isSuper;
        pData.canDeleteLicenses = isSuper;
        pData.canDeleteLicenseAttachments = isSuper;
        changed = true;
      }
      if (pData.canViewSslCertificates === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.canViewSslCertificates = isSuper || r.id === 'policy-noc-observer';
        pData.canManageSslCertificates = isSuper;
        pData.targetSslScope = 'all';
        pData.targetSslIds = [];
        pData.canAddSslCertificates = isSuper;
        pData.canEditSslCertificates = isSuper;
        pData.canDeleteSslCertificates = isSuper;
        pData.canCheckSslCertificates = isSuper || r.id === 'policy-noc-observer';
        changed = true;
      }
      if (pData.canViewHelpdesk === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        const isNoc = r.id === 'policy-noc-observer';
        pData.canViewHelpdesk = isSuper || isHelpdesk || isNoc;
        pData.canRunHelpdeskDiagnostics = isSuper || isHelpdesk || isNoc;
        pData.canExecuteHelpdeskActions = isSuper || isHelpdesk;
        changed = true;
      }
      if (pData.canViewHelpdeskEventViewer === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        const isNoc = r.id === 'policy-noc-observer';
        pData.canViewHelpdeskEventViewer = isSuper || isHelpdesk || isNoc || Boolean(pData.canRunHelpdeskDiagnostics);
        pData.canTerminateHelpdeskProcesses = isSuper || isHelpdesk || Boolean(pData.canExecuteHelpdeskActions);
        pData.canCleanHelpdeskTemp = isSuper || isHelpdesk || Boolean(pData.canExecuteHelpdeskActions);
        pData.canRunHelpdeskGpupdate = isSuper || isHelpdesk || Boolean(pData.canExecuteHelpdeskActions);
        changed = true;
      }
      if (pData.canRunHelpdeskSystemRepair === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canRunHelpdeskSystemRepair = isSuper || isHelpdesk || Boolean(pData.canExecuteHelpdeskActions);
        pData.canInspectHelpdeskDomainUsers = isSuper || isHelpdesk || Boolean(pData.canRunHelpdeskDiagnostics);
        pData.canPowerControlHelpdeskEndpoints = isSuper;
        pData.canManageHelpdeskExceptions = isSuper;
        changed = true;
      }
      if (pData.canManageHelpdeskExceptions === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.canManageHelpdeskExceptions = isSuper;
        changed = true;
      }
      if (pData.canSendHelpdeskMessage === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.canSendHelpdeskMessage = isSuper;
        changed = true;
      }
      if (pData.canViewAllHelpdeskHistory === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.canViewAllHelpdeskHistory = isSuper;
        changed = true;
      }
      if (pData.canViewHelpdeskBrowserHistory === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.canViewHelpdeskBrowserHistory = isSuper;
        changed = true;
      }
      if (pData.canViewHelpdeskCredentials === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewHelpdeskCredentials =
          isSuper || isHelpdesk || (Boolean(pData.canViewHelpdesk) && Boolean(pData.canRunHelpdeskDiagnostics));
        changed = true;
      }
      if (pData.canManageHelpdeskCredentials === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canManageHelpdeskCredentials =
          isSuper ||
          isHelpdesk ||
          (Boolean(pData.canViewHelpdeskCredentials) && Boolean(pData.canExecuteHelpdeskActions));
        changed = true;
      }
      if (pData.canExecuteHelpdeskCommands === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.canExecuteHelpdeskCommands = isSuper;
        changed = true;
      }
      if (pData.canViewHelpdeskUsers === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewHelpdeskUsers =
          isSuper || isHelpdesk || (Boolean(pData.canViewHelpdesk) && Boolean(pData.canInspectHelpdeskDomainUsers));
        changed = true;
      }
      if (pData.canViewHelpdeskGroups === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewHelpdeskGroups =
          isSuper || isHelpdesk || (Boolean(pData.canViewHelpdesk) && Boolean(pData.canInspectHelpdeskDomainUsers));
        changed = true;
      }
      if (pData.canViewHelpdeskAdReport === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewHelpdeskAdReport =
          isSuper ||
          isHelpdesk ||
          Boolean(pData.canViewHelpdeskUsers) ||
          Boolean(pData.canViewHelpdeskGroups) ||
          Boolean(pData.canViewHelpdeskAdAudit) ||
          (Boolean(pData.canViewHelpdesk) && Boolean(pData.canInspectHelpdeskDomainUsers));
        changed = true;
      }
      if (pData.canViewHomeDashboard === undefined) {
        pData.canViewHomeDashboard = true;
        changed = true;
      }
      if (pData.canViewHelpdeskAdAudit === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewHelpdeskAdAudit =
          isSuper ||
          isHelpdesk ||
          Boolean(pData.canViewHelpdeskUsers) ||
          Boolean(pData.canViewHelpdeskGroups) ||
          (Boolean(pData.canViewHelpdesk) && Boolean(pData.canInspectHelpdeskDomainUsers));
        changed = true;
      }
      if (pData.canViewHelpdeskAdInvestigator === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewHelpdeskAdInvestigator =
          isSuper ||
          isHelpdesk ||
          Boolean(pData.canViewHelpdeskAdAudit) ||
          Boolean(pData.canViewHelpdeskUsers) ||
          Boolean(pData.canViewHelpdeskGroups) ||
          (Boolean(pData.canViewHelpdesk) && Boolean(pData.canInspectHelpdeskDomainUsers));
        changed = true;
      }
      if (pData.canViewHelpdeskAdGpo === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewHelpdeskAdGpo =
          isSuper ||
          isHelpdesk ||
          Boolean(pData.canViewHelpdeskAdAudit) ||
          Boolean(pData.canViewHelpdeskUsers) ||
          Boolean(pData.canViewHelpdeskGroups) ||
          (Boolean(pData.canViewHelpdesk) && Boolean(pData.canInspectHelpdeskDomainUsers));
        changed = true;
      }
      if (pData.canViewHelpdeskAdComputers === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewHelpdeskAdComputers =
          isSuper ||
          isHelpdesk ||
          Boolean(pData.canViewHelpdeskAdAudit) ||
          Boolean(pData.canViewHelpdeskUsers) ||
          Boolean(pData.canViewHelpdeskGroups) ||
          (Boolean(pData.canViewHelpdesk) && Boolean(pData.canInspectHelpdeskDomainUsers));
        changed = true;
      }
      if (pData.canViewHelpdeskAdGroupChanges === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewHelpdeskAdGroupChanges =
          isSuper || isHelpdesk || Boolean(pData.canViewHelpdeskAdInvestigator);
        changed = true;
      }
      if (pData.canViewHelpdeskSwitchLocator === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewHelpdeskSwitchLocator =
          isSuper || isHelpdesk || (Boolean(pData.canViewHelpdesk) && Boolean(pData.canRunHelpdeskDiagnostics));
        changed = true;
      }
      if (pData.canViewHelpdeskFortigate === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewHelpdeskFortigate =
          isSuper || isHelpdesk || (Boolean(pData.canViewHelpdesk) && Boolean(pData.canRunHelpdeskDiagnostics));
        changed = true;
      }
      if (pData.canViewHelpdeskFortigateMonitor === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewHelpdeskFortigateMonitor =
          isSuper || isHelpdesk || Boolean(pData.canViewHelpdeskFortigate);
        changed = true;
      }
      if (pData.canExportHelpdeskFortigateReports === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.canExportHelpdeskFortigateReports = isSuper;
        changed = true;
      }
      if (pData.canViewManageEngineSdp === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewManageEngineSdp =
          isSuper || isHelpdesk || Boolean(pData.canViewHelpdesk);
        changed = true;
      }
      if (pData.canViewManageEngineAssets === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewManageEngineAssets =
          isSuper || isHelpdesk || Boolean(pData.canViewManageEngineSdp);
        changed = true;
      }
      if (pData.canManageManageEngineSdpTickets === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canManageManageEngineSdpTickets =
          isSuper ||
          isHelpdesk ||
          (Boolean(pData.canViewManageEngineSdp) && Boolean(pData.canExecuteHelpdeskActions));
        changed = true;
      }
      if (pData.canViewVoipImagicle === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canViewVoipImagicle =
          isSuper || isHelpdesk || Boolean(pData.canViewHelpdesk) || Boolean(pData.canViewManageEngineSdp);
        changed = true;
      }
      if (pData.canExportVoipImagicleReports === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        pData.canExportVoipImagicleReports = isSuper;
        changed = true;
      }
      if (pData.canUnlockHelpdeskDomainUsers === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        pData.canUnlockHelpdeskDomainUsers =
          isSuper ||
          isHelpdesk ||
          (Boolean(pData.canViewHelpdeskUsers) && Boolean(pData.canExecuteHelpdeskActions));
        changed = true;
      }
      if (pData.canViewHelpdeskHealthTab === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        const diagAllowed =
          isSuper || isHelpdesk || (Boolean(pData.canViewHelpdesk) && Boolean(pData.canRunHelpdeskDiagnostics));
        pData.canViewHelpdeskHealthTab = diagAllowed;
        pData.canViewHelpdeskLoginsTab = diagAllowed;
        pData.canViewHelpdeskDisksSharesTab = diagAllowed;
        pData.canViewHelpdeskUserProfilesTab = diagAllowed;
        pData.canViewHelpdeskHardwareTab = diagAllowed;
        pData.canViewHelpdeskNetworkTab = diagAllowed;
        pData.canViewHelpdeskSwitchPortTab = diagAllowed;
        pData.canViewHelpdeskPrintersTab = diagAllowed;
        pData.canViewHelpdeskProgramsTab = diagAllowed;
        pData.canViewHelpdeskRegionFontsTab = diagAllowed;
        pData.canViewHelpdeskSecurityAvTab = diagAllowed;
        pData.canViewHelpdeskBrowserManageTab = diagAllowed;
        pData.canViewHelpdeskMaintenanceTab =
          diagAllowed ||
          (Boolean(pData.canViewHelpdesk) &&
            Boolean(
              pData.canRunHelpdeskSystemRepair || pData.canRunHelpdeskGpupdate || pData.canInspectHelpdeskDomainUsers
            ));
        pData.canViewHelpdeskBatteryTab = diagAllowed;
        pData.canViewHelpdeskServicesStartupTab = diagAllowed;
        pData.canViewHelpdeskDiagnosticsTab = diagAllowed;
        pData.canViewHelpdeskUpdatesTab = diagAllowed;
        pData.canViewHelpdeskHistoryTab = isSuper || isHelpdesk || Boolean(pData.canViewHelpdesk);
        changed = true;
      }
      if (pData.canInstallHelpdeskSoftware === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        const programsAllowed =
          pData.canViewHelpdeskProgramsTab !== undefined
            ? Boolean(pData.canViewHelpdeskProgramsTab)
            : Boolean(pData.canViewHelpdesk) && Boolean(pData.canRunHelpdeskDiagnostics);
        pData.canInstallHelpdeskSoftware =
          isSuper || isHelpdesk || (programsAllowed && Boolean(pData.canExecuteHelpdeskActions));
        changed = true;
      }
      if (pData.canViewHelpdeskCertificatesTab === undefined || pData.canManageHelpdeskCertificates === undefined) {
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const isHelpdesk = r.id === 'policy-helpdesk' || r.id === 'policy-helpdesk-tech';
        const diagAllowed =
          isSuper || isHelpdesk || (Boolean(pData.canViewHelpdesk) && Boolean(pData.canRunHelpdeskDiagnostics));
        if (pData.canViewHelpdeskCertificatesTab === undefined) {
          pData.canViewHelpdeskCertificatesTab = diagAllowed;
          changed = true;
        }
        if (pData.canManageHelpdeskCertificates === undefined) {
          pData.canManageHelpdeskCertificates =
            isSuper ||
            isHelpdesk ||
            (Boolean(pData.canViewHelpdeskCertificatesTab) && Boolean(pData.canExecuteHelpdeskActions));
          changed = true;
        }
      }
      if (pData.targetHelpdeskIpScope === undefined) {
        pData.targetHelpdeskIpScope = 'all';
        pData.allowedHelpdeskIps = Array.isArray(pData.allowedHelpdeskIps) ? pData.allowedHelpdeskIps : [];
        pData.blockedHelpdeskIps = Array.isArray(pData.blockedHelpdeskIps) ? pData.blockedHelpdeskIps : [];
        pData.targetHelpdeskAdScope = 'all';
        pData.allowedHelpdeskAdGroups = Array.isArray(pData.allowedHelpdeskAdGroups) ? pData.allowedHelpdeskAdGroups : [];
        pData.allowedHelpdeskAdUsers = Array.isArray(pData.allowedHelpdeskAdUsers) ? pData.allowedHelpdeskAdUsers : [];
        pData.blockedHelpdeskAdUsers = Array.isArray(pData.blockedHelpdeskAdUsers) ? pData.blockedHelpdeskAdUsers : [];
        pData.blockedHelpdeskAdGroups = Array.isArray(pData.blockedHelpdeskAdGroups) ? pData.blockedHelpdeskAdGroups : [];
        pData.blockedHelpdeskLocalUsers = Array.isArray(pData.blockedHelpdeskLocalUsers) ? pData.blockedHelpdeskLocalUsers : [];
        changed = true;
      }
      if (changed) {
        await client.query('UPDATE access_policies SET policy_data = $1 WHERE id = $2', [JSON.stringify(pData), r.id]);
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] Access Policies sync notice:', err.message);
  }

  // 5. Sync Devices
  try {
    const devCountRes = await client.query('SELECT count(*) as count FROM devices');
    if (parseInt(devCountRes.rows[0]?.count || '0', 10) === 0) {
      const devicesToSeed = (initialData.devices && initialData.devices.length > 0)
        ? initialData.devices
        : loadInitialDevices();
      for (const d of devicesToSeed) {
        const seedSshPass = d.ssh_password
          ? (d.ssh_password.startsWith('enc:v1:') ? d.ssh_password : encryptServerSecret(d.ssh_password))
          : (d.connection && d.connection.password ? (d.connection.password.startsWith('enc:v1:') ? d.connection.password : encryptServerSecret(d.connection.password)) : null);
        const seedEnablePass = d.enable_password
          ? (d.enable_password.startsWith('enc:v1:') ? d.enable_password : encryptServerSecret(d.enable_password))
          : null;

        await client.query(
          `INSERT INTO devices (
            id, name, ip, type, model, platform, role, connection_mode, ssh_host, ssh_port, ssh_username,
            is_online, latency_ms, mac_address, uptime_str, ports, building, floor, unit, rack, section, location, hierarchy_id,
            ssh_password, enable_password
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25)
          ON CONFLICT (id) DO UPDATE SET
            building = EXCLUDED.building,
            floor = EXCLUDED.floor,
            unit = EXCLUDED.unit,
            rack = EXCLUDED.rack,
            section = EXCLUDED.section,
            location = EXCLUDED.location,
            hierarchy_id = EXCLUDED.hierarchy_id,
            ssh_password = CASE WHEN EXCLUDED.ssh_password IS NOT NULL AND EXCLUDED.ssh_password <> '' THEN EXCLUDED.ssh_password ELSE devices.ssh_password END,
            enable_password = CASE WHEN EXCLUDED.enable_password IS NOT NULL AND EXCLUDED.enable_password <> '' THEN EXCLUDED.enable_password ELSE devices.enable_password END`,
          [
            d.id,
            d.name,
            d.ip,
            d.type || 'switch',
            d.model || '',
            d.platform || 'cisco_ios_xe',
            d.role || '',
            d.connection_mode || 'simulator',
            d.ssh_host || d.ip,
            d.ssh_port || 22,
            d.ssh_username || 'admin',
            d.is_online !== undefined ? d.is_online : true,
            typeof d.latency_ms === 'number' && Number.isFinite(d.latency_ms) ? d.latency_ms : null,
            d.mac || d.mac_address || '',
            d.uptime || '',
            JSON.stringify(d.ports || []),
            d.building || '',
            d.floor || '',
            d.unit || '',
            d.rack || '',
            d.section || '',
            d.location || '',
            d.hierarchy_id || '',
            seedSshPass,
            seedEnablePass,
          ]
        );

        await client.query(
          `INSERT INTO device_placements (id, device_id, building, floor, unit, rack, section, location, hierarchy_id, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP)
           ON CONFLICT (id) DO UPDATE SET
             building = EXCLUDED.building,
             floor = EXCLUDED.floor,
             unit = EXCLUDED.unit,
             rack = EXCLUDED.rack,
             section = EXCLUDED.section,
             location = EXCLUDED.location,
             hierarchy_id = EXCLUDED.hierarchy_id,
             updated_at = CURRENT_TIMESTAMP`,
          [
            `placement-${d.id}`,
            d.id,
            d.building || '',
            d.floor || '',
            d.unit || '',
            d.rack || '',
            d.section || '',
            d.location || '',
            d.hierarchy_id || '',
          ]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] Devices sync notice:', err.message);
  }

  // 6. Sync Device Groups
  try {
    const devGroupCountRes = await client.query('SELECT count(*) as count FROM device_groups');
    if (parseInt(devGroupCountRes.rows[0]?.count || '0', 10) === 0) {
      const devGroupsToSeed = (initialData.device_groups && initialData.device_groups.length > 0)
        ? initialData.device_groups
        : DEFAULT_DEVICE_GROUPS;
      for (const dg of devGroupsToSeed) {
        await client.query(
          `INSERT INTO device_groups (id, name, description, color, icon, device_ids)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO NOTHING`,
          [dg.id, dg.name, dg.description, dg.color, dg.icon, JSON.stringify(dg.deviceIds || dg.device_ids || [])]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] Device Groups sync notice:', err.message);
  }

  // 7. Sync Topology Hierarchy
  try {
    const hierCountRes = await client.query('SELECT count(*) as count FROM topology_hierarchy');
    if (parseInt(hierCountRes.rows[0]?.count || '0', 10) === 0) {
      const hierToSeed = (Array.isArray(initialData.topology_hierarchy) && initialData.topology_hierarchy.length > 0)
        ? initialData.topology_hierarchy
        : [];
      for (const h of hierToSeed) {
        await client.query(
          `INSERT INTO topology_hierarchy (id, type, parent_id, name, description, metadata)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO NOTHING`,
          [h.id, h.type, h.parentId || h.parent_id || null, h.name, h.description, JSON.stringify(h.metadata || {})]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] Topology Hierarchy sync notice:', err.message);
  }

  // 8. Sync Node Positions
  try {
    const nodePosCountRes = await client.query('SELECT count(*) as count FROM node_positions');
    if (parseInt(nodePosCountRes.rows[0]?.count || '0', 10) === 0) {
      const defaultPositions = (initialData.node_positions && initialData.node_positions['default']) || DEFAULT_NODE_POSITIONS['default'];
      for (const [nodeId, coords] of Object.entries(defaultPositions)) {
        await client.query(
          `INSERT INTO node_positions (map_id, node_id, x, y)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (map_id, node_id) DO NOTHING`,
          ['default', nodeId, (coords as any).x, (coords as any).y]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] Node Positions sync notice:', err.message);
  }

  // 9. Sync Active Directory Config
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS ad_config (
        id VARCHAR(64) PRIMARY KEY,
        config_data JSONB NOT NULL,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);
    const adRes = await client.query("SELECT config_data FROM ad_config WHERE id = 'primary' LIMIT 1");
    if (adRes.rows.length === 0) {
      const seedCandidate = initialData.ad_config;
      const adToSeed =
        seedCandidate && !isLegacyMockAdSeed(seedCandidate)
          ? normalizeADConfig(seedCandidate)
          : DEFAULT_AD_CONFIG;
      await client.query(
        `INSERT INTO ad_config (id, config_data) VALUES ('primary', $1) ON CONFLICT (id) DO NOTHING`,
        [JSON.stringify(adToSeed)]
      );
      initialData.ad_config = adToSeed;
    } else {
      // PostgreSQL is authoritative: keep memory and fallback in sync with database
      try {
        const rawCfg = adRes.rows[0].config_data;
        const parsedCfg = typeof rawCfg === 'string' ? JSON.parse(rawCfg) : rawCfg;
        if (parsedCfg && typeof parsedCfg === 'object') {
          if (isLegacyMockAdSeed(parsedCfg)) {
            await client.query(
              `UPDATE ad_config SET config_data = $1, updated_at = CURRENT_TIMESTAMP WHERE id = 'primary'`,
              [JSON.stringify(DEFAULT_AD_CONFIG)]
            );
            initialData.ad_config = DEFAULT_AD_CONFIG;
          } else {
            initialData.ad_config = parsedCfg;
          }
        }
      } catch {}
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] AD Config sync notice:', err.message);
  }

  // 10. Sync Device Sticky Notes
  try {
    if (Array.isArray(initialData.device_sticky_notes) && initialData.device_sticky_notes.length > 0) {
      for (const n of initialData.device_sticky_notes) {
        if (!n || !n.id || (!n.linkedDeviceId && !n.device_id)) continue;
        await client.query(
          `INSERT INTO device_sticky_notes (id, device_id, title, content, color, x, y, width, view_mode, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           ON CONFLICT (id) DO NOTHING`,
          [
            n.id,
            n.linkedDeviceId || n.device_id,
            n.title || '',
            n.content || '',
            n.color || 'yellow',
            Number(n.x) || 100,
            Number(n.y) || 100,
            Number(n.width) || 230,
            n.viewMode || n.view_mode || 'card',
            n.createdAt || n.created_at || new Date().toISOString(),
            n.updatedAt || n.updated_at || new Date().toISOString(),
          ]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] Device Sticky Notes sync notice:', err.message);
  }

  // 11. Sync Remote Servers Fleet
  try {
    // Purge any mock servers if present
    await client.query(
      "DELETE FROM remote_servers WHERE id IN ('srv-web-prod01', 'srv-db-master', 'srv-ci-runner', 'srv-dc-corp01', 'srv-app-win01')"
    );
    const srvCountRes = await client.query('SELECT count(*) as count FROM remote_servers');
    if (parseInt(srvCountRes.rows[0]?.count || '0', 10) === 0) {
      const serversToSeed = (Array.isArray(initialData.remote_servers) && initialData.remote_servers.length > 0)
        ? initialData.remote_servers.filter((s: any) => s && !['srv-web-prod01', 'srv-db-master', 'srv-ci-runner', 'srv-dc-corp01', 'srv-app-win01'].includes(s.id))
        : DEFAULT_REMOTE_SERVERS;
      for (const s of serversToSeed) {
        if (!s || !s.id || !s.ip) continue;
        await client.query(
          `INSERT INTO remote_servers (
            id, name, hostname, ip, os_type, os_distro, environment, category, role, tags,
            ssh_port, ssh_username, ssh_password, ssh_key_path, default_shell,
            win_protocol, win_port, win_username, win_password, win_domain, rdp_security,
            status, cpu_cores, ram_gb, disk_gb, uptime_str, location, notes,
            prompt_password_on_connect,
            installed_web_servers, installed_databases, has_apache, has_nginx, has_postgresql, has_mysql,
            created_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35, $36, $37)
           ON CONFLICT (id) DO NOTHING`,
          [
            s.id,
            s.name || s.id,
            s.hostname || '',
            s.ip,
            s.os_type || 'linux',
            s.os_distro || (s.os_type === 'windows' ? 'Windows Server 2022' : 'Ubuntu 24.04 LTS'),
            s.environment || 'Production',
            s.category || 'Application Server',
            s.role || 'General Server',
            JSON.stringify(s.tags || []),
            s.ssh_port || 22,
            s.ssh_username || 'root',
            s.ssh_password || '',
            s.ssh_key_path || '',
            s.default_shell || 'bash',
            s.win_protocol || 'rdp',
            s.win_port || 3389,
            s.win_username || 'Administrator',
            s.win_password || '',
            s.win_domain && s.win_domain !== 'CORP.INTERNAL' ? s.win_domain : '',
            s.rdp_security || 'any',
            s.status || 'online',
            s.cpu_cores ?? null,
            s.ram_gb ?? null,
            s.disk_gb ?? null,
            s.uptime_str || '',
            s.location || 'Datacenter A',
            s.notes || '',
            Boolean(s.prompt_password_on_connect),
            JSON.stringify(s.installed_web_servers || []),
            JSON.stringify(s.installed_databases || []),
            Boolean(s.has_apache),
            Boolean(s.has_nginx),
            Boolean(s.has_postgresql),
            Boolean(s.has_mysql),
            s.created_at || new Date().toISOString(),
            s.updated_at || new Date().toISOString()
          ]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] Remote Servers sync notice:', err.message);
  }

  // 12. Sync Server Categories
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS server_categories (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(150) NOT NULL UNIQUE,
        name_fa VARCHAR(150),
        description TEXT,
        color VARCHAR(50) DEFAULT 'indigo',
        is_default BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);
    const catCountRes = await client.query('SELECT count(*) as count FROM server_categories');
    if (parseInt(catCountRes.rows[0]?.count || '0', 10) === 0) {
      const catsToSeed = (Array.isArray(initialData.server_categories) && initialData.server_categories.length > 0)
        ? initialData.server_categories
        : DEFAULT_SERVER_CATEGORIES;
      for (const c of catsToSeed) {
        if (!c || !c.id || !c.name) continue;
        await client.query(
          `INSERT INTO server_categories (
            id, name, name_fa, description, color, is_default, created_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (id) DO NOTHING`,
          [
            c.id,
            c.name,
            c.name_fa || c.name,
            c.description || '',
            c.color || 'indigo',
            Boolean(c.is_default),
            c.created_at || new Date().toISOString(),
            c.updated_at || new Date().toISOString()
          ]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] Server Categories sync notice:', err.message);
  }

  // 13. Sync User Password Vault
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS user_password_vault (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        name VARCHAR(150) NOT NULL,
        username VARCHAR(128),
        encrypted_password TEXT NOT NULL,
        iv VARCHAR(64) NOT NULL,
        tag VARCHAR(64) NOT NULL,
        password_hash VARCHAR(128),
        password_salt VARCHAR(64),
        category VARCHAR(64) DEFAULT 'general',
        target_host VARCHAR(150),
        notes TEXT,
        tags JSONB NOT NULL DEFAULT '[]'::jsonb,
        strength VARCHAR(32) DEFAULT 'strong',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Ensure columns exist on existing table
    await client.query(`
      DO $$ BEGIN
        ALTER TABLE user_password_vault ADD COLUMN IF NOT EXISTS password_hash VARCHAR(128);
        ALTER TABLE user_password_vault ADD COLUMN IF NOT EXISTS password_salt VARCHAR(64);
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END $$;
    `);

    if (Array.isArray(initialData.user_password_vault) && initialData.user_password_vault.length > 0) {
      for (const v of initialData.user_password_vault) {
        if (!v || !v.id || !v.user_id) continue;
        await client.query(
          `INSERT INTO user_password_vault (
            id, user_id, name, username, encrypted_password, iv, tag, password_hash, password_salt, category, target_host, notes, tags, strength, created_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
           ON CONFLICT (id) DO NOTHING`,
          [
            v.id,
            v.user_id,
            v.name,
            v.username || '',
            v.encrypted_password,
            v.iv,
            v.tag,
            v.password_hash || '',
            v.password_salt || '',
            v.category || 'general',
            v.target_host || '',
            v.notes || '',
            JSON.stringify(v.tags || []),
            v.strength || 'strong',
            v.created_at || new Date().toISOString(),
            v.updated_at || new Date().toISOString(),
          ]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] User Password Vault sync notice:', err.message);
  }

  // 14. Sync Bulk Server Execution Reports & Fleet Audit History
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS bulk_server_reports (
        id VARCHAR(128) PRIMARY KEY,
        job_id VARCHAR(128) NOT NULL,
        template_id VARCHAR(128) NOT NULL,
        template_title VARCHAR(255) NOT NULL,
        template_title_en VARCHAR(255),
        category VARCHAR(100),
        icon VARCHAR(50),
        status VARCHAR(50) NOT NULL,
        operator_user VARCHAR(128) DEFAULT 'Administrator',
        duration_ms INTEGER DEFAULT 0,
        total_servers INTEGER DEFAULT 0,
        success_count INTEGER DEFAULT 0,
        failed_count INTEGER DEFAULT 0,
        skipped_count INTEGER DEFAULT 0,
        server_summaries JSONB NOT NULL DEFAULT '[]'::jsonb,
        impact_analysis JSONB NOT NULL DEFAULT '{}'::jsonb,
        parameters JSONB NOT NULL DEFAULT '{}'::jsonb,
        results JSONB NOT NULL DEFAULT '{}'::jsonb,
        logs JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_at BIGINT NOT NULL,
        finished_at BIGINT NOT NULL,
        created_at_dt TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at_dt TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_bulk_server_reports_created ON bulk_server_reports(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_bulk_server_reports_template ON bulk_server_reports(template_id);
      CREATE INDEX IF NOT EXISTS idx_bulk_server_reports_status ON bulk_server_reports(status);
      CREATE INDEX IF NOT EXISTS idx_bulk_server_reports_job_id ON bulk_server_reports(job_id);
    `);

    const countRes = await client.query('SELECT count(*) as count FROM bulk_server_reports');
    if (parseInt(countRes.rows[0]?.count || '0', 10) === 0) {
      const reportsToSeed = (Array.isArray(initialData.bulk_server_reports) && initialData.bulk_server_reports.length > 0)
        ? initialData.bulk_server_reports
        : [];
      for (const r of reportsToSeed) {
        if (!r || !r.id) continue;
        await client.query(
          `INSERT INTO bulk_server_reports (
            id, job_id, template_id, template_title, template_title_en, category, icon,
            status, operator_user, duration_ms, total_servers, success_count, failed_count, skipped_count,
            server_summaries, impact_analysis, parameters, results, logs, created_at, finished_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
           ON CONFLICT (id) DO NOTHING`,
          [
            r.id,
            r.jobId || r.id,
            r.templateId || 'custom',
            r.templateTitle || 'Bulk Configuration',
            r.templateTitleEn || r.templateTitle || 'Bulk Configuration',
            r.category || 'general',
            r.icon || 'Server',
            r.status || 'completed',
            r.operatorUser || 'Administrator',
            r.durationMs || 0,
            r.totalServers || 0,
            r.successCount || 0,
            r.failedCount || 0,
            r.skippedCount || 0,
            JSON.stringify(r.serverSummaries || []),
            JSON.stringify(r.impactAnalysis || {}),
            JSON.stringify(r.parameters || {}),
            JSON.stringify(r.results || {}),
            JSON.stringify(r.logs || []),
            r.createdAt || Date.now(),
            r.finishedAt || Date.now()
          ]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] Bulk Server Reports sync notice:', err.message);
  }

  // 16. Sync Config Templates (Network Equipment Configuration Templates & Patterns)
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS config_templates (
        id VARCHAR(128) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        vendor VARCHAR(64) NOT NULL DEFAULT 'cisco',
        target_type VARCHAR(64) NOT NULL DEFAULT 'switch',
        target_platform VARCHAR(64),
        category VARCHAR(64),
        role VARCHAR(128) DEFAULT 'Access Switch',
        description TEXT,
        default_cli_mode VARCHAR(64) DEFAULT 'GLOBAL_CONFIG',
        commands TEXT NOT NULL DEFAULT '',
        variables JSONB NOT NULL DEFAULT '[]'::jsonb,
        author VARCHAR(128) DEFAULT 'Network Administrator',
        is_builtin BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);
    const tmplCountRes = await client.query('SELECT count(*) as count FROM config_templates');
    if (parseInt(tmplCountRes.rows[0]?.count || '0', 10) === 0) {
      const tmplsToSeed = (Array.isArray(initialData.config_templates) && initialData.config_templates.length > 0)
        ? initialData.config_templates
        : [];
      for (const t of tmplsToSeed) {
        if (!t || !t.id || !t.name) continue;
        await client.query(
          `INSERT INTO config_templates (
            id, name, vendor, target_type, target_platform, category, role, description,
            default_cli_mode, commands, variables, author, is_builtin, created_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
           ON CONFLICT (id) DO NOTHING`,
          [
            t.id,
            t.name,
            t.vendor || 'cisco',
            t.target_type || 'switch',
            t.target_platform || null,
            t.category || null,
            t.role || 'Access Switch',
            t.description || '',
            t.default_cli_mode || 'GLOBAL_CONFIG',
            t.commands || '',
            JSON.stringify(t.variables || []),
            t.author || 'Network Administrator',
            Boolean(t.is_builtin),
            t.created_at || new Date().toISOString(),
            t.updated_at || new Date().toISOString()
          ]
        );
      }
    }
  } catch (err: any) {
    console.warn('[Database Sync Notice] Config Templates sync notice:', err.message);
  }
}


/**
 * Initialize PostgreSQL connection pool and run migration if needed
 */
export async function initDatabase(): Promise<void> {
  // Ensure fallback store exists and is thoroughly populated first
  const initialData = loadFallbackStore();
  saveFallbackStore(initialData);

  // Attempt PostgreSQL initialization
  try {
    const config = getDbConfig();
    pool = new Pool(config);
    pool.on('error', (err) => {
      console.error('[PostgreSQL Pool Unexpected Error]', err);
      isPostgresReady = false;
    });

    const client = await pool.connect();
    console.log(`[Database] Successfully connected to PostgreSQL server on ${(config as any).host}:${(config as any).port}/${(config as any).database}`);

    // Read and run schema.sql statement by statement safely
    try {
      const schemaPath = path.join(process.cwd(), 'backend', 'schema.sql');
      if (fs.existsSync(schemaPath)) {
        const sql = fs.readFileSync(schemaPath, 'utf-8');
        const statements = sql
          .split(';')
          .map((s) => s.trim())
          .filter((s) => s.length > 0 && !s.startsWith('--'));

        for (const statement of statements) {
          try {
            await client.query(statement);
          } catch (stmtErr: any) {
            // Ignore benign notices (e.g. relation already exists, extension privileges)
            if (
              !stmtErr.message.includes('already exists') &&
              !stmtErr.message.includes('extension') &&
              !stmtErr.message.includes('duplicate')
            ) {
              console.warn('[Database Schema Notice]', stmtErr.message);
            }
          }
        }
        console.log('[Database] PostgreSQL schema verification and migration completed.');
      }
    } catch (schemaErr: any) {
      console.warn('[Database Schema Warning]', schemaErr.message);
    }

    try {
      await client.query('ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS prompt_password_on_connect BOOLEAN DEFAULT FALSE');
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS recording_policy VARCHAR(16) DEFAULT 'inherit'");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS win_password TEXT DEFAULT ''");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS rdp_security VARCHAR(16) DEFAULT 'any'");
      await client.query("ALTER TABLE remote_servers ALTER COLUMN win_domain SET DEFAULT ''");
      await client.query("UPDATE remote_servers SET win_domain = '' WHERE win_domain = 'CORP.INTERNAL'");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS installed_web_servers JSONB NOT NULL DEFAULT '[]'::jsonb");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS installed_databases JSONB NOT NULL DEFAULT '[]'::jsonb");
      await client.query('ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS has_apache BOOLEAN DEFAULT FALSE');
      await client.query('ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS has_nginx BOOLEAN DEFAULT FALSE');
      await client.query('ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS has_postgresql BOOLEAN DEFAULT FALSE');
      await client.query('ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS has_mysql BOOLEAN DEFAULT FALSE');
      await client.query('ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS postgres_port INT DEFAULT 5432');
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS postgres_user VARCHAR(64) DEFAULT 'postgres'");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS postgres_password TEXT DEFAULT ''");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS postgres_database VARCHAR(64) DEFAULT 'postgres'");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS server_type VARCHAR(32) DEFAULT 'linux'");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS mysql_port INT DEFAULT 3306");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS mysql_user VARCHAR(64) DEFAULT 'root'");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS mysql_password TEXT DEFAULT ''");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS mysql_database VARCHAR(64) DEFAULT 'mysql'");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS web_http_port INT DEFAULT 80");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS web_https_port INT DEFAULT 443");
      await client.query("ALTER TABLE device_groups ADD COLUMN IF NOT EXISTS server_ids JSONB DEFAULT '[]'::jsonb");
      await client.query("ALTER TABLE device_groups ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP");
      await client.query("ALTER TABLE device_groups ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS ssh_vault_item_id VARCHAR(64)");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS win_vault_item_id VARCHAR(64)");
      await client.query("ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS db_vault_item_id VARCHAR(64)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_remote_servers_ssh_vault ON remote_servers(ssh_vault_item_id)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_remote_servers_win_vault ON remote_servers(win_vault_item_id)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_remote_servers_db_vault ON remote_servers(db_vault_item_id)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS ssh_version VARCHAR(32) DEFAULT 'legacy'");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS building VARCHAR(128)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS floor VARCHAR(128)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS unit VARCHAR(128)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS rack VARCHAR(128)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS section VARCHAR(128)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS location VARCHAR(128)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS hierarchy_id VARCHAR(64)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS ssh_password TEXT");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS enable_password TEXT");
      await client.query("ALTER TABLE devices ALTER COLUMN ssh_password TYPE TEXT");
      await client.query("ALTER TABLE devices ALTER COLUMN enable_password TYPE TEXT");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS ssh_vault_item_id VARCHAR(64)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS enable_vault_item_id VARCHAR(64)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS packet_loss DOUBLE PRECISION DEFAULT 0");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS last_seen TIMESTAMP WITH TIME ZONE");
      await client.query("CREATE INDEX IF NOT EXISTS idx_devices_ssh_vault ON devices(ssh_vault_item_id)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_devices_enable_vault ON devices(enable_vault_item_id)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_enabled BOOLEAN DEFAULT FALSE");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_version VARCHAR(16) DEFAULT 'v2c'");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_port INT DEFAULT 161");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_community VARCHAR(255)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_community_vault_item_id VARCHAR(64)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_v3_user VARCHAR(128)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_v3_security_level VARCHAR(32) DEFAULT 'authPriv'");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_v3_auth_protocol VARCHAR(32) DEFAULT 'SHA-256'");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_v3_auth_password VARCHAR(255)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_v3_auth_vault_item_id VARCHAR(64)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_v3_priv_protocol VARCHAR(32) DEFAULT 'AES-128'");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_v3_priv_password VARCHAR(255)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_v3_priv_vault_item_id VARCHAR(64)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_v3_context VARCHAR(128)");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_timeout INT DEFAULT 5000");
      await client.query("ALTER TABLE devices ADD COLUMN IF NOT EXISTS snmp_retries INT DEFAULT 1");
      await client.query("CREATE INDEX IF NOT EXISTS idx_devices_snmp_comm_vault ON devices(snmp_community_vault_item_id)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_devices_snmp_auth_vault ON devices(snmp_v3_auth_vault_item_id)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_devices_snmp_priv_vault ON devices(snmp_v3_priv_vault_item_id)");
      await client.query(`
        CREATE TABLE IF NOT EXISTS device_placements (
          id VARCHAR(64) PRIMARY KEY,
          device_id VARCHAR(64) NOT NULL,
          building VARCHAR(128),
          floor VARCHAR(128),
          unit VARCHAR(128),
          rack VARCHAR(128),
          section VARCHAR(128),
          hierarchy_id VARCHAR(64),
          position_u INT,
          notes TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_device_placements_device ON device_placements(device_id)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_device_placements_bldg ON device_placements(building)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_device_placements_floor ON device_placements(floor)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_device_placements_rack ON device_placements(rack)");

      // 14. Sync Panel General Settings
      await client.query(`
        CREATE TABLE IF NOT EXISTS panel_general_settings (
          id VARCHAR(64) PRIMARY KEY,
          settings JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_by VARCHAR(128)
        )
      `);

      // 15. Scheduled Backup Jobs
      await client.query(`
        CREATE TABLE IF NOT EXISTS scheduled_backup_jobs (
          id VARCHAR(64) PRIMARY KEY,
          name VARCHAR(128) NOT NULL,
          enabled BOOLEAN NOT NULL DEFAULT TRUE,
          schedule_type VARCHAR(32) NOT NULL DEFAULT 'daily',
          run_time VARCHAR(16) DEFAULT '02:00',
          days_of_week JSONB DEFAULT '[0,1,2,3,4,5,6]'::jsonb,
          interval_minutes INT DEFAULT 1440,
          scope VARCHAR(64) NOT NULL DEFAULT 'full',
          encrypt BOOLEAN NOT NULL DEFAULT FALSE,
          passphrase TEXT DEFAULT '',
          sanitize BOOLEAN NOT NULL DEFAULT FALSE,
          retention_count INT NOT NULL DEFAULT 10,
          retention_days INT NOT NULL DEFAULT 30,
          last_run_at TIMESTAMP WITH TIME ZONE,
          next_run_at TIMESTAMP WITH TIME ZONE,
          last_status VARCHAR(32) DEFAULT 'idle',
          last_result_details TEXT,
          last_backup_file VARCHAR(255),
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_backup_jobs_enabled ON scheduled_backup_jobs(enabled)");

      // 16. Outgoing Mail (SMTP) Config
      await client.query(`
        CREATE TABLE IF NOT EXISTS email_config (
          id VARCHAR(64) PRIMARY KEY,
          config_data JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_by VARCHAR(128)
        )
      `);

      // 17. Telegram Alert & Incident Notification Config
      await client.query(`
        CREATE TABLE IF NOT EXISTS telegram_alert_config (
          id VARCHAR(64) PRIMARY KEY,
          config_data JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_by VARCHAR(128)
        )
      `);

      // 17.1 HelpDesk Alert & Email Notification Routing Config
      await client.query(`
        CREATE TABLE IF NOT EXISTS helpdesk_notification_config (
          id VARCHAR(64) PRIMARY KEY,
          config_data JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_by VARCHAR(128)
        )
      `);

      // 17. Automated Audit & Command Logs Scheduled Reporting Config
      await client.query(`
        CREATE TABLE IF NOT EXISTS audit_report_schedule (
          id VARCHAR(64) PRIMARY KEY,
          config_data JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_by VARCHAR(128)
        )
      `);

      // 17.5 Encrypted System Update Channel Configuration
      await client.query(`
        CREATE TABLE IF NOT EXISTS update_channel_config (
          id VARCHAR(64) PRIMARY KEY,
          config_data JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_by VARCHAR(128)
        )
      `);

      // 17.6 Remote Session Recording Settings, Archive & Timeline Markers
      await client.query(`
        CREATE TABLE IF NOT EXISTS session_recording_settings (
          id VARCHAR(64) PRIMARY KEY,
          config_data JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_by VARCHAR(128)
        )
      `);
      await client.query(`
        CREATE TABLE IF NOT EXISTS remote_session_recordings (
          id VARCHAR(128) PRIMARY KEY,
          session_id VARCHAR(128) NOT NULL,
          server_id VARCHAR(128) NOT NULL,
          server_name VARCHAR(255) NOT NULL,
          server_ip VARCHAR(128) NOT NULL,
          os_type VARCHAR(64) DEFAULT 'linux',
          server_environment VARCHAR(128) DEFAULT 'Production',
          protocol VARCHAR(16) NOT NULL,
          user_id VARCHAR(128),
          username VARCHAR(128) NOT NULL,
          user_role VARCHAR(128) DEFAULT 'Operator',
          client_ip VARCHAR(128),
          started_at TIMESTAMP WITH TIME ZONE NOT NULL,
          ended_at TIMESTAMP WITH TIME ZONE,
          duration_seconds INT NOT NULL DEFAULT 0,
          status VARCHAR(32) NOT NULL DEFAULT 'recording',
          raw_file_path TEXT,
          video_file_path TEXT,
          video_format VARCHAR(32) DEFAULT 'mp4',
          quality_preset VARCHAR(32) DEFAULT 'balanced',
          file_size_bytes BIGINT NOT NULL DEFAULT 0,
          raw_size_bytes BIGINT NOT NULL DEFAULT 0,
          video_size_bytes BIGINT NOT NULL DEFAULT 0,
          command_count INT NOT NULL DEFAULT 0,
          max_risk_level VARCHAR(16) DEFAULT 'low',
          sha256_hash VARCHAR(128),
          encrypted BOOLEAN NOT NULL DEFAULT FALSE,
          legal_hold BOOLEAN NOT NULL DEFAULT FALSE,
          legal_hold_reason TEXT,
          legal_hold_by VARCHAR(128),
          legal_hold_at TIMESTAMP WITH TIME ZONE,
          expires_at TIMESTAMP WITH TIME ZONE,
          error_message TEXT,
          metadata JSONB DEFAULT '{}'::jsonb,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query('CREATE INDEX IF NOT EXISTS idx_session_rec_started ON remote_session_recordings(started_at DESC)');
      await client.query('CREATE INDEX IF NOT EXISTS idx_session_rec_server ON remote_session_recordings(server_id, started_at DESC)');
      await client.query('CREATE INDEX IF NOT EXISTS idx_session_rec_user ON remote_session_recordings(username, started_at DESC)');
      await client.query('CREATE INDEX IF NOT EXISTS idx_session_rec_protocol ON remote_session_recordings(protocol, started_at DESC)');
      await client.query(`
        CREATE TABLE IF NOT EXISTS session_recording_markers (
          id VARCHAR(128) PRIMARY KEY,
          recording_id VARCHAR(128) NOT NULL REFERENCES remote_session_recordings(id) ON DELETE CASCADE,
          offset_ms INT NOT NULL DEFAULT 0,
          marker_type VARCHAR(32) NOT NULL DEFAULT 'command',
          risk_level VARCHAR(16) DEFAULT 'low',
          label TEXT,
          command_text TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query('CREATE INDEX IF NOT EXISTS idx_session_rec_markers_rec ON session_recording_markers(recording_id, offset_ms ASC)');

      // 18. Two-Factor Authentication Challenges
      await client.query(`
        CREATE TABLE IF NOT EXISTS two_factor_challenges (
          token VARCHAR(128) PRIMARY KEY,
          user_id VARCHAR(64) NOT NULL,
          username VARCHAR(64) NOT NULL,
          user_email VARCHAR(128) NOT NULL,
          code_hash VARCHAR(128) NOT NULL,
          code_salt VARCHAR(64) NOT NULL,
          effective_policy JSONB,
          remember_me BOOLEAN DEFAULT FALSE,
          attempts INT DEFAULT 0,
          max_attempts INT DEFAULT 5,
          expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_two_factor_token ON two_factor_challenges(token)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_two_factor_expires ON two_factor_challenges(expires_at)");

      // 18.1. Two-Factor Authentication 30-Day Trusted Devices
      await client.query(`
        CREATE TABLE IF NOT EXISTS two_factor_trusted_devices (
          id VARCHAR(64) PRIMARY KEY,
          token_hash VARCHAR(128) NOT NULL UNIQUE,
          user_id VARCHAR(64) NOT NULL,
          username VARCHAR(64) NOT NULL,
          ip VARCHAR(64),
          user_agent TEXT,
          expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          last_used_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_two_factor_trusted_token_hash ON two_factor_trusted_devices(token_hash)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_two_factor_trusted_user_id ON two_factor_trusted_devices(user_id)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_two_factor_trusted_expires ON two_factor_trusted_devices(expires_at)");

      // 19. Persistent System Security Keychain & Master Encryption Keys
      await client.query(`
        CREATE TABLE IF NOT EXISTS system_security_keys (
          key_name VARCHAR(64) PRIMARY KEY,
          master_key TEXT NOT NULL,
          legacy_keys JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // 20. Active Directory / LDAP Domain Controller Config
      await client.query(`
        CREATE TABLE IF NOT EXISTS ad_config (
          id VARCHAR(64) PRIMARY KEY,
          config_data JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // 21. Device Command Audit Logs (Cisco, MikroTik, Linux Network Devices)
      await client.query(`
        CREATE TABLE IF NOT EXISTS device_command_audit_logs (
          id VARCHAR(128) PRIMARY KEY,
          device_id VARCHAR(64) NOT NULL,
          device_name VARCHAR(128) NOT NULL,
          device_ip VARCHAR(64) NOT NULL,
          device_vendor VARCHAR(64) DEFAULT 'cisco',
          device_model VARCHAR(128),
          device_location TEXT,
          operator_username VARCHAR(128) NOT NULL,
          operator_role VARCHAR(128) DEFAULT 'Super Administrator',
          operator_ip VARCHAR(64) DEFAULT '127.0.0.1',
          channel VARCHAR(64) DEFAULT 'terminal_interactive',
          command TEXT NOT NULL,
          risk_level VARCHAR(32) DEFAULT 'low',
          status VARCHAR(32) DEFAULT 'success',
          output_summary TEXT,
          duration_ms INTEGER DEFAULT 0,
          notes TEXT,
          metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
          timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_device_cmd_audit_timestamp ON device_command_audit_logs(timestamp DESC)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_device_cmd_audit_device_id ON device_command_audit_logs(device_id)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_device_cmd_audit_operator ON device_command_audit_logs(operator_username)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_device_cmd_audit_risk ON device_command_audit_logs(risk_level)");

      // 22. Portal Audit & System Change Event Logs
      await client.query(`
        CREATE TABLE IF NOT EXISTS portal_audit_logs (
          id VARCHAR(128) PRIMARY KEY,
          category VARCHAR(64) NOT NULL,
          action VARCHAR(128) NOT NULL,
          title VARCHAR(255) NOT NULL,
          title_en VARCHAR(255) NOT NULL,
          user_name VARCHAR(128) NOT NULL,
          user_role VARCHAR(128) DEFAULT 'Super Administrator',
          client_ip VARCHAR(64) DEFAULT '127.0.0.1',
          target_type VARCHAR(64),
          target_id VARCHAR(64),
          target_name VARCHAR(255),
          target_location TEXT,
          target_data JSONB NOT NULL DEFAULT '{}'::jsonb,
          severity VARCHAR(32) DEFAULT 'info',
          status VARCHAR(32) DEFAULT 'success',
          details TEXT,
          details_en TEXT,
          changes_diff JSONB NOT NULL DEFAULT '[]'::jsonb,
          timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_portal_audit_timestamp ON portal_audit_logs(timestamp DESC)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_portal_audit_category ON portal_audit_logs(category)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_portal_audit_user ON portal_audit_logs(user_name)");

      // 23. Database Log Retention, Automated Purge & Storage Policy Config
      await client.query(`
        CREATE TABLE IF NOT EXISTS log_retention_config (
          id VARCHAR(32) PRIMARY KEY DEFAULT 'primary',
          config_data JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_by VARCHAR(128)
        )
      `);

      // 24. Enterprise Communications Channels (Direct, Group, Announcements, System Alerts)
      await client.query(`
        CREATE TABLE IF NOT EXISTS comms_channels (
          id VARCHAR(128) PRIMARY KEY,
          channel_type VARCHAR(32) NOT NULL DEFAULT 'direct',
          name VARCHAR(255) NOT NULL,
          name_en VARCHAR(255),
          description TEXT,
          description_en TEXT,
          linked_group_id VARCHAR(128),
          is_pinned BOOLEAN DEFAULT FALSE,
          created_by_user_id VARCHAR(128),
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_comms_channels_type ON comms_channels(channel_type)");

      // 25. Communications Channel Memberships
      await client.query(`
        CREATE TABLE IF NOT EXISTS comms_channel_members (
          channel_id VARCHAR(128) NOT NULL,
          user_id VARCHAR(128) NOT NULL,
          username VARCHAR(128) NOT NULL,
          role VARCHAR(32) DEFAULT 'member',
          is_muted BOOLEAN DEFAULT FALSE,
          last_read_message_id VARCHAR(128),
          joined_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (channel_id, user_id)
        )
      `);
      await client.query("ALTER TABLE comms_channel_members ADD COLUMN IF NOT EXISTS cleared_at TIMESTAMP WITH TIME ZONE");
      await client.query("ALTER TABLE comms_channel_members ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN DEFAULT FALSE");
      await client.query("CREATE INDEX IF NOT EXISTS idx_comms_members_user ON comms_channel_members(user_id)");

      // 26. Communications Messages & Broadcast Announcements Ledger
      await client.query(`
        CREATE TABLE IF NOT EXISTS comms_messages (
          id VARCHAR(128) PRIMARY KEY,
          channel_id VARCHAR(128),
          sender_user_id VARCHAR(128) NOT NULL,
          sender_username VARCHAR(128) NOT NULL,
          sender_full_name VARCHAR(255),
          sender_role VARCHAR(128),
          message_type VARCHAR(32) NOT NULL DEFAULT 'text',
          priority VARCHAR(24) NOT NULL DEFAULT 'info',
          title TEXT NOT NULL,
          title_en TEXT,
          body TEXT NOT NULL,
          body_en TEXT,
          linked_entity_type VARCHAR(64),
          linked_entity_id VARCHAR(128),
          linked_entity_name VARCHAR(255),
          metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_comms_messages_channel ON comms_messages(channel_id, created_at DESC)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_comms_messages_created ON comms_messages(created_at DESC)");

      // 27. Personal User Inbox & Notifications Ledger (Per-Recipient Read/Ack/Archive State)
      await client.query(`
        CREATE TABLE IF NOT EXISTS comms_notifications (
          id VARCHAR(128) PRIMARY KEY,
          recipient_user_id VARCHAR(128) NOT NULL,
          recipient_username VARCHAR(128) NOT NULL,
          source_message_id VARCHAR(128),
          channel_id VARCHAR(128),
          category VARCHAR(32) NOT NULL DEFAULT 'system_alert',
          severity VARCHAR(24) NOT NULL DEFAULT 'info',
          sender_name VARCHAR(255) NOT NULL,
          sender_role VARCHAR(128),
          title TEXT NOT NULL,
          title_en TEXT,
          summary TEXT NOT NULL,
          summary_en TEXT,
          body TEXT NOT NULL,
          body_en TEXT,
          linked_entity_type VARCHAR(64),
          linked_entity_id VARCHAR(128),
          linked_entity_name VARCHAR(255),
          action_tab VARCHAR(64),
          is_read BOOLEAN DEFAULT FALSE,
          read_at TIMESTAMP WITH TIME ZONE,
          acknowledged_at TIMESTAMP WITH TIME ZONE,
          is_archived BOOLEAN DEFAULT FALSE,
          requires_acknowledgment BOOLEAN DEFAULT FALSE,
          metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_comms_notif_recipient_feed ON comms_notifications(recipient_user_id, is_archived, is_read, created_at DESC)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_comms_notif_username ON comms_notifications(recipient_username, created_at DESC)");

      // 28. Per-User Profile, 2FA TOTP Enrollment & Notification Preferences
      await client.query(`
        CREATE TABLE IF NOT EXISTS user_security_profiles (
          user_id VARCHAR(128) PRIMARY KEY,
          username VARCHAR(128) NOT NULL,
          display_title VARCHAR(255),
          phone_ext VARCHAR(64),
          preferred_2fa_method VARCHAR(32) DEFAULT 'none',
          totp_secret_enc TEXT,
          totp_verified BOOLEAN DEFAULT FALSE,
          backup_codes_hash JSONB NOT NULL DEFAULT '[]'::jsonb,
          notify_channels JSONB NOT NULL DEFAULT '{}'::jsonb,
          email_channels JSONB NOT NULL DEFAULT '{}'::jsonb,
          quiet_hours JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("ALTER TABLE user_security_profiles ADD COLUMN IF NOT EXISTS email_channels JSONB NOT NULL DEFAULT '{}'::jsonb");
      await client.query("ALTER TABLE user_security_profiles ADD COLUMN IF NOT EXISTS session_timeout_minutes INTEGER");
      await client.query("CREATE INDEX IF NOT EXISTS idx_user_sec_profiles_username ON user_security_profiles(username)");

      // 29. Two-Step / Multi-Stage Action Approval Requests Queue
      await client.query(`
        CREATE TABLE IF NOT EXISTS action_approval_requests (
          id VARCHAR(128) PRIMARY KEY,
          requester_user_id VARCHAR(128) NOT NULL,
          requester_username VARCHAR(128) NOT NULL,
          target_entity_type VARCHAR(64) NOT NULL,
          target_entity_id VARCHAR(128) NOT NULL,
          target_entity_name VARCHAR(255),
          requested_action VARCHAR(128) NOT NULL,
          action_key VARCHAR(128),
          policy_id VARCHAR(128),
          policy_name VARCHAR(255),
          current_stage_order INTEGER DEFAULT 1,
          total_stages INTEGER DEFAULT 1,
          stages_json TEXT,
          command_payload_enc TEXT,
          status VARCHAR(24) NOT NULL DEFAULT 'pending',
          approver_user_id VARCHAR(128),
          approver_username VARCHAR(128),
          decision_note TEXT,
          expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          decided_at TIMESTAMP WITH TIME ZONE
        )
      `);
      await client.query("ALTER TABLE action_approval_requests ADD COLUMN IF NOT EXISTS action_key VARCHAR(128)");
      await client.query("ALTER TABLE action_approval_requests ADD COLUMN IF NOT EXISTS policy_id VARCHAR(128)");
      await client.query("ALTER TABLE action_approval_requests ADD COLUMN IF NOT EXISTS policy_name VARCHAR(255)");
      await client.query("ALTER TABLE action_approval_requests ADD COLUMN IF NOT EXISTS current_stage_order INTEGER DEFAULT 1");
      await client.query("ALTER TABLE action_approval_requests ADD COLUMN IF NOT EXISTS total_stages INTEGER DEFAULT 1");
      await client.query("ALTER TABLE action_approval_requests ADD COLUMN IF NOT EXISTS stages_json TEXT");
      await client.query("ALTER TABLE action_approval_requests ADD COLUMN IF NOT EXISTS execution_mode VARCHAR(32) DEFAULT 'jit_session'");
      await client.query("ALTER TABLE action_approval_requests ADD COLUMN IF NOT EXISTS auto_execute_on_approve BOOLEAN DEFAULT FALSE");
      await client.query("ALTER TABLE action_approval_requests ADD COLUMN IF NOT EXISTS grant_id VARCHAR(128)");
      await client.query("ALTER TABLE action_approval_requests ADD COLUMN IF NOT EXISTS execution_output TEXT");
      await client.query("ALTER TABLE action_approval_requests ADD COLUMN IF NOT EXISTS execution_status VARCHAR(32)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_approval_requests_status ON action_approval_requests(status, created_at DESC)");

      // 30. Time-Limited Just-In-Time (JIT) Execution Passes linked to Approved Requests
      await client.query(`
        CREATE TABLE IF NOT EXISTS action_approval_grants (
          id VARCHAR(128) PRIMARY KEY,
          approval_id VARCHAR(128) NOT NULL,
          requester_user_id VARCHAR(128) NOT NULL,
          requester_username VARCHAR(128) NOT NULL,
          target_entity_type VARCHAR(64) NOT NULL,
          target_entity_id VARCHAR(128) NOT NULL,
          target_entity_name VARCHAR(255),
          action_key VARCHAR(128) NOT NULL,
          execution_mode VARCHAR(32) NOT NULL DEFAULT 'jit_session',
          status VARCHAR(24) NOT NULL DEFAULT 'active',
          granted_by_user_id VARCHAR(128),
          granted_by_username VARCHAR(128),
          revoked_by_username VARCHAR(128),
          revoke_reason TEXT,
          granted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
          revoked_at TIMESTAMP WITH TIME ZONE,
          last_used_at TIMESTAMP WITH TIME ZONE,
          use_count INTEGER DEFAULT 0,
          metadata_json TEXT
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_approval_grants_active ON action_approval_grants(status, requester_username, expires_at)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_approval_grants_approval_id ON action_approval_grants(approval_id)");

      // 31. Authentication IP & User Blocklist
      await client.query(`
        CREATE TABLE IF NOT EXISTS auth_blocklist (
          id VARCHAR(64) PRIMARY KEY,
          target_type VARCHAR(16) NOT NULL,
          target_value VARCHAR(255) NOT NULL,
          display_value VARCHAR(255) NOT NULL,
          reason TEXT DEFAULT '',
          blocked_by VARCHAR(128) NOT NULL,
          blocked_by_role VARCHAR(128) DEFAULT 'Administrator',
          blocked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          expires_at TIMESTAMP WITH TIME ZONE,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          hit_count INT NOT NULL DEFAULT 0,
          last_hit_at TIMESTAMP WITH TIME ZONE,
          unblocked_by VARCHAR(128),
          unblocked_at TIMESTAMP WITH TIME ZONE,
          unblock_reason TEXT,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_auth_blocklist_active ON auth_blocklist(is_active, target_type, target_value)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_auth_blocklist_expires ON auth_blocklist(expires_at)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_auth_blocklist_blocked_at ON auth_blocklist(blocked_at DESC)");

      // 32. SSL / TLS Certificates Lifecycle & Expiration Monitoring
      await client.query(`
        CREATE TABLE IF NOT EXISTS ssl_certificates (
          id VARCHAR(128) PRIMARY KEY,
          data JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_ssl_certificates_updated_at ON ssl_certificates(updated_at DESC)");

      // 33. HelpDesk Connection History (Non-Secret Metadata Only — Zero Passwords!)
      await client.query(`
        CREATE TABLE IF NOT EXISTS helpdesk_connection_history (
          id VARCHAR(128) PRIMARY KEY,
          data JSONB NOT NULL,
          connected_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_helpdesk_conn_history_ts ON helpdesk_connection_history(connected_at DESC)"
      );

      // 34. HelpDesk Connection Exceptions / Blocklist (PostgreSQL Authoritative)
      await client.query(`
        CREATE TABLE IF NOT EXISTS helpdesk_exceptions (
          id VARCHAR(128) PRIMARY KEY,
          data JSONB NOT NULL,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_helpdesk_exceptions_updated ON helpdesk_exceptions(updated_at DESC)"
      );

      // 35. HelpDesk Target User Check History (Non-Secret Metadata Only — Zero Passwords!)
      await client.query(`
        CREATE TABLE IF NOT EXISTS helpdesk_user_history (
          id VARCHAR(128) PRIMARY KEY,
          data JSONB NOT NULL,
          checked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_helpdesk_user_history_ts ON helpdesk_user_history(checked_at DESC)"
      );

      // 36. HelpDesk Switch Port & Path Locator History (Non-Secret Metadata Only — Zero Passwords!)
      await client.query(`
        CREATE TABLE IF NOT EXISTS helpdesk_switch_locator_history (
          id VARCHAR(128) PRIMARY KEY,
          data JSONB NOT NULL,
          checked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_helpdesk_switch_locator_history_ts ON helpdesk_switch_locator_history(checked_at DESC)"
      );

      // 36b. HelpDesk FortiGate User & Traffic Inspection History (Non-Secret Metadata Only — Zero Passwords!)
      await client.query(`
        CREATE TABLE IF NOT EXISTS helpdesk_fortigate_history (
          id VARCHAR(128) PRIMARY KEY,
          data JSONB NOT NULL,
          checked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_helpdesk_fortigate_history_ts ON helpdesk_fortigate_history(checked_at DESC)"
      );

      // 36c. HelpDesk Mapped Network Drives Registry Backups (Strictly HKU\<SID>\Network ONLY)
      await client.query(`
        CREATE TABLE IF NOT EXISTS helpdesk_network_drive_backups (
          id VARCHAR(128) PRIMARY KEY,
          data JSONB NOT NULL,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_helpdesk_nd_backups_ts ON helpdesk_network_drive_backups(created_at DESC)"
      );

      // 36d. Per-User Custom Home Dashboard Layouts (PostgreSQL-authoritative)
      await client.query(`
        CREATE TABLE IF NOT EXISTS user_dashboard_layouts (
          user_key VARCHAR(160) PRIMARY KEY,
          layout JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // 36e. Per-User Home Dashboard Collected Telemetry Snapshot Cache (Persistent across Logins)
      await client.query(`
        CREATE TABLE IF NOT EXISTS user_dashboard_telemetry_cache (
          user_key VARCHAR(160) PRIMARY KEY,
          policy_signature VARCHAR(128) NOT NULL DEFAULT '',
          results JSONB NOT NULL DEFAULT '{}'::jsonb,
          collected_at TIMESTAMP WITH TIME ZONE,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // 36f. ManageEngine SDP Assets Background Sync Settings, Cache & Custody History
      await client.query(`
        CREATE TABLE IF NOT EXISTS manageengine_asset_sync_settings (
          connector_id VARCHAR(128) PRIMARY KEY,
          auto_sync_enabled BOOLEAN NOT NULL DEFAULT TRUE,
          sync_interval_minutes INTEGER NOT NULL DEFAULT 15,
          max_retry_attempts INTEGER NOT NULL DEFAULT 3,
          last_sync_started_at TIMESTAMP WITH TIME ZONE,
          last_sync_completed_at TIMESTAMP WITH TIME ZONE,
          last_sync_status VARCHAR(32) NOT NULL DEFAULT 'idle',
          last_sync_trigger VARCHAR(32) NOT NULL DEFAULT 'auto',
          last_sync_error TEXT,
          last_sync_duration_ms INTEGER NOT NULL DEFAULT 0,
          last_synced_count INTEGER NOT NULL DEFAULT 0,
          total_available_in_sdp INTEGER NOT NULL DEFAULT 0,
          consecutive_failures INTEGER NOT NULL DEFAULT 0,
          next_sync_at TIMESTAMP WITH TIME ZONE,
          updated_by VARCHAR(128),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(`
        CREATE TABLE IF NOT EXISTS manageengine_assets_cache (
          id VARCHAR(256) PRIMARY KEY,
          connector_id VARCHAR(128) NOT NULL,
          asset_id VARCHAR(128) NOT NULL,
          name TEXT NOT NULL,
          asset_tag TEXT NOT NULL DEFAULT '',
          barcode TEXT NOT NULL DEFAULT '',
          serial_number TEXT NOT NULL DEFAULT '',
          asset_type TEXT NOT NULL DEFAULT '',
          product_name TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT '',
          state_name TEXT NOT NULL DEFAULT '',
          state_bucket VARCHAR(32) NOT NULL DEFAULT 'other',
          assigned_user_id VARCHAR(160) NOT NULL DEFAULT '__unassigned__',
          assigned_user_name TEXT NOT NULL DEFAULT 'Unassigned',
          assigned_user_email TEXT NOT NULL DEFAULT '',
          is_assigned BOOLEAN NOT NULL DEFAULT FALSE,
          department TEXT NOT NULL DEFAULT '',
          site TEXT NOT NULL DEFAULT '',
          location TEXT NOT NULL DEFAULT '',
          ip_address TEXT NOT NULL DEFAULT '',
          mac_address TEXT NOT NULL DEFAULT '',
          updated_at_ms BIGINT,
          payload JSONB NOT NULL DEFAULT '{}'::jsonb,
          first_seen_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          last_synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
      `);
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_me_assets_cache_conn_active ON manageengine_assets_cache(connector_id, is_active, updated_at_ms DESC)"
      );
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_me_assets_cache_user ON manageengine_assets_cache(connector_id, LOWER(assigned_user_name))"
      );
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_me_assets_cache_type ON manageengine_assets_cache(connector_id, LOWER(asset_type))"
      );
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_me_assets_cache_tag ON manageengine_assets_cache(connector_id, LOWER(asset_tag))"
      );
      await client.query(`
        CREATE TABLE IF NOT EXISTS manageengine_asset_custody_history (
          id VARCHAR(256) PRIMARY KEY,
          connector_id VARCHAR(128) NOT NULL,
          asset_id VARCHAR(128) NOT NULL,
          asset_tag TEXT NOT NULL DEFAULT '',
          asset_name TEXT NOT NULL DEFAULT '',
          event_time TIMESTAMP WITH TIME ZONE,
          event_time_ms BIGINT,
          display_time TEXT NOT NULL DEFAULT '',
          action TEXT NOT NULL DEFAULT 'Updated',
          changed_by TEXT NOT NULL DEFAULT 'System',
          field_name TEXT NOT NULL DEFAULT '',
          from_value TEXT NOT NULL DEFAULT '',
          to_value TEXT NOT NULL DEFAULT '',
          is_ownership_change BOOLEAN NOT NULL DEFAULT FALSE,
          source VARCHAR(48) NOT NULL DEFAULT 'sdp_audit',
          details TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_me_asset_custody_lookup ON manageengine_asset_custody_history(connector_id, asset_id, event_time_ms DESC)"
      );
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_me_asset_custody_ownership ON manageengine_asset_custody_history(connector_id, is_ownership_change, event_time_ms DESC)"
      );

      // 36a2. ManageEngine SDP Tickets Persistent Cache & Chunked Sync State Tables
      await client.query(`
        CREATE TABLE IF NOT EXISTS manageengine_sdp_ticket_sync_state (
          connector_id VARCHAR(128) PRIMARY KEY,
          target_max_tickets INTEGER NOT NULL DEFAULT 100,
          status VARCHAR(32) NOT NULL DEFAULT 'idle',
          loaded_count INTEGER NOT NULL DEFAULT 0,
          total_available_in_sdp INTEGER NOT NULL DEFAULT 0,
          current_page INTEGER NOT NULL DEFAULT 0,
          effective_page_size INTEGER NOT NULL DEFAULT 100,
          next_start_index INTEGER NOT NULL DEFAULT 1,
          rate_limit_per_min INTEGER NOT NULL DEFAULT 150,
          cooldown_until_ms BIGINT,
          synced_since_ms BIGINT,
          last_error TEXT,
          started_at TIMESTAMP WITH TIME ZONE,
          completed_at TIMESTAMP WITH TIME ZONE,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(`
        CREATE TABLE IF NOT EXISTS manageengine_sdp_tickets_cache (
          id VARCHAR(256) PRIMARY KEY,
          connector_id VARCHAR(128) NOT NULL,
          ticket_id VARCHAR(128) NOT NULL,
          created_at_ms BIGINT,
          last_updated_at_ms BIGINT,
          last_response_at_ms BIGINT,
          is_closed BOOLEAN NOT NULL DEFAULT FALSE,
          payload JSONB NOT NULL DEFAULT '{}'::jsonb,
          last_synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_me_sdp_tickets_conn_created ON manageengine_sdp_tickets_cache(connector_id, created_at_ms DESC NULLS LAST, ticket_id DESC)"
      );
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_me_sdp_tickets_conn_updated ON manageengine_sdp_tickets_cache(connector_id, last_updated_at_ms DESC NULLS LAST)"
      );

      // 36b. Imagicle Direct Backend SOAP Historical Storage & Incremental Sync Tables
      await client.query(`
        CREATE TABLE IF NOT EXISTS imagicle_sync_settings (
          connector_id VARCHAR(128) PRIMARY KEY,
          auto_sync_enabled BOOLEAN NOT NULL DEFAULT TRUE,
          sync_interval_minutes INTEGER NOT NULL DEFAULT 15,
          initial_backfill_days INTEGER NOT NULL DEFAULT 90,
          max_retry_attempts INTEGER NOT NULL DEFAULT 3,
          last_sync_started_at TIMESTAMP WITH TIME ZONE,
          last_sync_completed_at TIMESTAMP WITH TIME ZONE,
          last_sync_status VARCHAR(32) NOT NULL DEFAULT 'idle',
          last_sync_mode VARCHAR(32) NOT NULL DEFAULT 'incremental',
          last_sync_trigger VARCHAR(32) NOT NULL DEFAULT 'auto',
          last_sync_error TEXT,
          last_sync_duration_ms INTEGER NOT NULL DEFAULT 0,
          last_synced_new_count INTEGER NOT NULL DEFAULT 0,
          total_stored_calls INTEGER NOT NULL DEFAULT 0,
          total_stored_summary_snapshots INTEGER NOT NULL DEFAULT 0,
          watermark_call_ms BIGINT,
          earliest_call_ms BIGINT,
          last_source_label TEXT NOT NULL DEFAULT '',
          last_is_summary_only BOOLEAN NOT NULL DEFAULT FALSE,
          consecutive_failures INTEGER NOT NULL DEFAULT 0,
          next_sync_at TIMESTAMP WITH TIME ZONE,
          updated_by VARCHAR(128),
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(`
        CREATE TABLE IF NOT EXISTS imagicle_call_records (
          id VARCHAR(256) PRIMARY KEY,
          connector_id VARCHAR(128) NOT NULL,
          record_key VARCHAR(192) NOT NULL,
          started_at TIMESTAMP WITH TIME ZONE NOT NULL,
          started_at_ms BIGINT NOT NULL,
          duration_sec INTEGER NOT NULL DEFAULT 0,
          ring_duration_sec INTEGER NOT NULL DEFAULT 0,
          caller_number TEXT NOT NULL DEFAULT '',
          caller_name TEXT NOT NULL DEFAULT '',
          caller_department TEXT NOT NULL DEFAULT '',
          callee_number TEXT NOT NULL DEFAULT '',
          callee_name TEXT NOT NULL DEFAULT '',
          callee_department TEXT NOT NULL DEFAULT '',
          owner_key TEXT NOT NULL DEFAULT '',
          owner_display_name TEXT NOT NULL DEFAULT '',
          owner_department TEXT NOT NULL DEFAULT '',
          direction VARCHAR(24) NOT NULL DEFAULT 'outbound',
          scope VARCHAR(24) NOT NULL DEFAULT 'external',
          status VARCHAR(24) NOT NULL DEFAULT 'answered',
          cost DOUBLE PRECISION NOT NULL DEFAULT 0,
          currency VARCHAR(16) NOT NULL DEFAULT '',
          trunk TEXT NOT NULL DEFAULT '',
          site TEXT NOT NULL DEFAULT '',
          payload JSONB NOT NULL DEFAULT '{}'::jsonb,
          first_synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          last_synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_imagicle_calls_conn_time ON imagicle_call_records(connector_id, started_at_ms DESC)"
      );
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_imagicle_calls_owner ON imagicle_call_records(connector_id, LOWER(owner_key))"
      );
      await client.query(`
        CREATE TABLE IF NOT EXISTS imagicle_summary_snapshots (
          id VARCHAR(256) PRIMARY KEY,
          connector_id VARCHAR(128) NOT NULL,
          window_key VARCHAR(160) NOT NULL,
          from_ms BIGINT NOT NULL,
          to_ms BIGINT NOT NULL,
          operation_name TEXT NOT NULL DEFAULT '',
          source_label TEXT NOT NULL DEFAULT '',
          rows_count INTEGER NOT NULL DEFAULT 0,
          rows_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          synced_at_ms BIGINT NOT NULL,
          synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_imagicle_summary_conn_time ON imagicle_summary_snapshots(connector_id, synced_at_ms DESC)"
      );
      await client.query(`
        CREATE TABLE IF NOT EXISTS imagicle_directory_cache (
          connector_id VARCHAR(128) PRIMARY KEY,
          users_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // 37. External API Integrations Registry (AES-256-GCM Encrypted Secrets)
      await client.query(`
        CREATE TABLE IF NOT EXISTS external_api_integrations (
          id VARCHAR(128) PRIMARY KEY,
          name VARCHAR(160) NOT NULL,
          slug VARCHAR(128) NOT NULL,
          provider VARCHAR(64) NOT NULL DEFAULT 'custom_rest',
          base_url TEXT NOT NULL,
          auth_type VARCHAR(32) NOT NULL DEFAULT 'bearer',
          header_name VARCHAR(128) DEFAULT 'Authorization',
          query_param_name VARCHAR(128) DEFAULT '',
          username VARCHAR(256) DEFAULT '',
          encrypted_secret TEXT DEFAULT '',
          oauth_config JSONB DEFAULT '{}'::jsonb,
          encrypted_oauth_secrets JSONB DEFAULT '{}'::jsonb,
          verify_ssl BOOLEAN NOT NULL DEFAULT TRUE,
          timeout_ms INT NOT NULL DEFAULT 15000,
          enabled BOOLEAN NOT NULL DEFAULT TRUE,
          default_headers JSONB DEFAULT '[]'::jsonb,
          health_path VARCHAR(256) DEFAULT '',
          health_method VARCHAR(16) DEFAULT 'GET',
          tags JSONB DEFAULT '[]'::jsonb,
          description TEXT DEFAULT '',
          last_test_status VARCHAR(32) DEFAULT 'untested',
          last_test_http_code INT,
          last_test_latency_ms INT,
          last_test_message TEXT DEFAULT '',
          last_test_error_category VARCHAR(64) DEFAULT '',
          last_tested_at TIMESTAMP WITH TIME ZONE,
          created_by VARCHAR(128) DEFAULT 'admin',
          updated_by VARCHAR(128) DEFAULT 'admin',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      await client.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS query_param_name VARCHAR(128) DEFAULT ''");
      await client.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS health_method VARCHAR(16) DEFAULT 'GET'");
      await client.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS oauth_config JSONB DEFAULT '{}'::jsonb");
      await client.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS encrypted_oauth_secrets JSONB DEFAULT '{}'::jsonb");
      await client.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS last_test_error_category VARCHAR(64) DEFAULT ''");
      await client.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS login_domain VARCHAR(128) DEFAULT ''");
      await client.query(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_external_api_integrations_slug ON external_api_integrations(slug)"
      );
      await client.query(
        "CREATE INDEX IF NOT EXISTS idx_external_api_integrations_provider ON external_api_integrations(provider)"
      );

      // 38. Authoritative Panel User Sessions & Lifecycle Management
      await client.query(`
        CREATE TABLE IF NOT EXISTS panel_user_sessions (
          session_id VARCHAR(128) PRIMARY KEY,
          session_key VARCHAR(32) NOT NULL,
          user_id VARCHAR(128) NOT NULL,
          username VARCHAR(128) NOT NULL,
          full_name VARCHAR(255),
          role VARCHAR(128),
          user_type VARCHAR(32) DEFAULT 'local',
          ip_address VARCHAR(128) DEFAULT '127.0.0.1',
          user_agent TEXT,
          device_type VARCHAR(32) DEFAULT 'unknown',
          browser_label VARCHAR(128) DEFAULT 'Unknown',
          os_label VARCHAR(128) DEFAULT 'Unknown',
          remember_me BOOLEAN DEFAULT FALSE,
          timeout_minutes INTEGER DEFAULT 60,
          timeout_mode VARCHAR(16) DEFAULT 'idle',
          status VARCHAR(24) NOT NULL DEFAULT 'active',
          logged_in_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          expires_at TIMESTAMP WITH TIME ZONE,
          closed_at TIMESTAMP WITH TIME ZONE,
          closed_by VARCHAR(128),
          close_reason TEXT
        )
      `);
      await client.query("CREATE INDEX IF NOT EXISTS idx_panel_user_sessions_user ON panel_user_sessions(LOWER(username), logged_in_at DESC)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_panel_user_sessions_uid ON panel_user_sessions(LOWER(user_id), logged_in_at DESC)");
      await client.query("CREATE INDEX IF NOT EXISTS idx_panel_user_sessions_status ON panel_user_sessions(status, expires_at)");
    } catch {}

    // Synchronize all fallback records into PostgreSQL
    await syncFallbackToPostgres(client, initialData);
    console.log('[Database] Fallback store synchronization to PostgreSQL completed successfully.');

    // Initialize or load authoritative security keychain from PostgreSQL
    await initOrLoadSystemSecurityKeys(client);

    // Auto-migrate legacy device credentials to PostgreSQL AES-256-GCM storage
    await migrateLegacyDeviceCredentialsToPostgres(client);

    client.release();
    isPostgresReady = true;
    lastError = null;
    lastPgSuccessAt = Date.now();
    lastPgFailureAt = 0;
    lastPgConfigSig = getPgConfigSignature();
  } catch (err: any) {
    isPostgresReady = false;
    lastError = err.message || 'PostgreSQL not available';
    lastPgSuccessAt = 0;
    lastPgFailureAt = Date.now();
    lastPgConfigSig = getPgConfigSignature();
    if (pool) {
      try {
        await pool.end();
      } catch {}
      pool = null;
    }
    console.warn(`[Database Notice] PostgreSQL is not reachable (${lastError}). Using robust file-backed store for persistence.`);
    await initOrLoadSystemSecurityKeys();
    await migrateLegacyDeviceCredentialsToPostgres();
  }
}

/**
 * Decrypts legacy Fernet tokens (enc:fernet:...) using candidate keys
 */
export function decryptFernetToken(encrypted: string): string {
  if (!encrypted || typeof encrypted !== 'string' || !encrypted.startsWith('enc:fernet:')) {
    return encrypted;
  }
  const tokenStr = encrypted.replace(/^enc:fernet:/, '');
  try {
    const raw = Buffer.from(tokenStr.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    if (raw.length < 57) return encrypted;

    const candidateKeys: Buffer[] = [];

    const envKey = process.env.NETTOP_ENCRYPTION_KEY || process.env.ENCRYPTION_KEY;
    if (envKey) {
      try {
        const b = Buffer.from(envKey.trim().replace(/-/g, '+').replace(/_/g, '/'), 'base64');
        if (b.length === 32) candidateKeys.push(b);
      } catch {}
    }

    const keyPath = path.resolve(process.cwd(), 'backend', 'security', '.secret.key');
    if (fs.existsSync(keyPath)) {
      try {
        const rawKey = fs.readFileSync(keyPath, 'utf-8').trim();
        const b = Buffer.from(rawKey.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
        if (b.length === 32) candidateKeys.push(b);
      } catch {}
    }

    const keychain = getCachedSecurityKeychain?.();
    const secrets = [
      keychain?.masterKey,
      process.env.VAULT_SECRET,
      process.env.JWT_SECRET,
      'nettopology_vault_master_key_2026_aes256gcm_safe',
    ];
    for (const s of secrets) {
      if (s && typeof s === 'string') {
        try {
          candidateKeys.push(crypto.createHash('sha256').update(s).digest());
        } catch {}
      }
    }

    const iv = raw.subarray(9, 25);
    const ciphertext = raw.subarray(25, raw.length - 32);

    for (const keyBuffer of candidateKeys) {
      try {
        const encKey = keyBuffer.subarray(16, 32);
        const decipher = crypto.createDecipheriv('aes-128-cbc', encKey, iv);
        decipher.setAutoPadding(true);
        let decrypted = decipher.update(ciphertext, undefined, 'utf-8');
        decrypted += decipher.final('utf-8');
        if (decrypted && decrypted.length > 0) {
          return decrypted;
        }
      } catch {}
    }
  } catch {}
  return encrypted;
}

/**
 * Automatically migrates and self-heals all legacy device credentials (from Fernet, cleartext,
 * network_data.json, and fallback stores) directly into PostgreSQL using AES-256-GCM.
 */
export async function migrateLegacyDeviceCredentialsToPostgres(client?: PoolClient): Promise<{ migrated: number; total: number }> {
  let migrated = 0;
  let total = 0;

  try {
    const jsonDeviceMap = new Map<string, { sshPass?: string; enablePass?: string }>();

    const checkFile = (filePath: string) => {
      try {
        if (fs.existsSync(filePath)) {
          const content = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
          const list = Array.isArray(content.devices) ? content.devices : [];
          for (const d of list) {
            if (d && d.id) {
              const ssh = d.ssh_password || (d.connection && d.connection.password);
              const enable = d.enable_password;
              if (ssh || enable) {
                jsonDeviceMap.set(d.id, { sshPass: ssh, enablePass: enable });
              }
            }
          }
        }
      } catch {}
    };

    checkFile(path.join(process.cwd(), 'backend', 'network_data.json'));
    checkFile(path.join(process.cwd(), 'backend', 'database_store.json'));

    const helperResolvePlain = (pass: string): string => {
      if (!pass || typeof pass !== 'string') return '';
      if (pass.startsWith('enc:v1:')) {
        const meta = decryptServerSecretWithMeta(pass);
        return meta.plainText || '';
      }
      if (pass.startsWith('enc:fernet:')) {
        const dec = decryptFernetToken(pass);
        if (dec && !dec.startsWith('enc:fernet:')) return dec;
      }
      return pass; // cleartext
    };

    const processRecord = (rowId: string, currentSsh: string, currentEnable: string): { newSsh: string; newEnable: string; changed: boolean } => {
      let workingSsh = currentSsh || '';
      let workingEnable = currentEnable || '';
      let changed = false;

      if (!workingSsh && jsonDeviceMap.has(rowId)) {
        const jsonRec = jsonDeviceMap.get(rowId);
        if (jsonRec?.sshPass) workingSsh = jsonRec.sshPass;
      }
      if (!workingEnable && jsonDeviceMap.has(rowId)) {
        const jsonRec = jsonDeviceMap.get(rowId);
        if (jsonRec?.enablePass) workingEnable = jsonRec.enablePass;
      }

      let finalSsh = workingSsh;
      if (workingSsh) {
        if (!workingSsh.startsWith('enc:v1:')) {
          const plain = helperResolvePlain(workingSsh);
          if (plain) {
            finalSsh = encryptServerSecret(plain);
            changed = true;
          }
        } else {
          // Check if encrypted with legacy key, auto-heal to active key
          const meta = decryptServerSecretWithMeta(workingSsh);
          if (meta.isLegacyKey && meta.newEncryptedString) {
            finalSsh = meta.newEncryptedString;
            changed = true;
          }
        }
      }

      let finalEnable = workingEnable;
      if (workingEnable) {
        if (!workingEnable.startsWith('enc:v1:')) {
          const plain = helperResolvePlain(workingEnable);
          if (plain) {
            finalEnable = encryptServerSecret(plain);
            changed = true;
          }
        } else {
          const meta = decryptServerSecretWithMeta(workingEnable);
          if (meta.isLegacyKey && meta.newEncryptedString) {
            finalEnable = meta.newEncryptedString;
            changed = true;
          }
        }
      }

      return { newSsh: finalSsh, newEnable: finalEnable, changed };
    };

    // 1. Process PostgreSQL records if available
    const runPgMigration = async (c: PoolClient) => {
      const res = await c.query('SELECT id, name, ssh_password, enable_password FROM devices');
      total = res.rows.length;

      for (const row of res.rows) {
        const result = processRecord(row.id, row.ssh_password || '', row.enable_password || '');
        if (result.changed) {
          await c.query(
            'UPDATE devices SET ssh_password = $1, enable_password = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
            [result.newSsh || null, result.newEnable || null, row.id]
          );
          migrated++;
        }
      }
    };

    if (client) {
      await runPgMigration(client);
    } else {
      await ensurePostgresConnection();
      if (isPostgresReady && pool) {
        const c = await pool.connect();
        try {
          await runPgMigration(c);
        } finally {
          c.release();
        }
      }
    }

    // 2. Also migrate fallback store records for robust offline operation
    const store = loadFallbackStore();
    if (Array.isArray(store.devices)) {
      let fallbackChanged = false;
      for (const dev of store.devices) {
        const res = processRecord(dev.id, dev.ssh_password || (dev.connection && dev.connection.password) || '', dev.enable_password || '');
        if (res.changed) {
          dev.ssh_password = res.newSsh;
          dev.enable_password = res.newEnable;
          if (dev.connection) {
            dev.connection.password = res.newSsh;
          }
          fallbackChanged = true;
        }
      }
      if (fallbackChanged) {
        saveFallbackStore(store);
      }
    }

    if (migrated > 0) {
      console.log(`[Auto-Migration] Successfully migrated ${migrated}/${total} network devices to PostgreSQL-authoritative AES-256-GCM storage.`);
    }
  } catch (err: any) {
    console.warn('[Auto-Migration Notice] Device credential migration notice:', err.message);
  }

  return { migrated, total };
}

/**
 * Manually trigger bidirectional database sync
 */
export async function syncDatabase(): Promise<DbStatus> {
  const connected = await ensurePostgresConnection(true);
  if (connected && pool) {
    const client = await pool.connect();
    try {
      const store = loadFallbackStore();
      await syncFallbackToPostgres(client, store);
    } finally {
      client.release();
    }
  }
  return getDbStatus();
}

/**
 * Get current database status and metrics
 */
export async function getDbStatus(): Promise<DbStatus> {
  const cfg = getDbConfig();
  const status: DbStatus = {
    connected: isPostgresReady,
    engine: isPostgresReady ? 'postgresql' : 'fallback_json',
    host: (cfg as any).host || '127.0.0.1',
    port: (cfg as any).port || 5432,
    database: (cfg as any).database || 'nettopology_db',
    user: (cfg as any).user || 'nettopology_user',
    lastChecked: new Date().toISOString(),
    error: lastError,
  };

  if (isPostgresReady && pool) {
    try {
      const client = await pool.connect();
      const tablesRes = await client.query(`
        SELECT count(*) as count FROM information_schema.tables 
        WHERE table_schema = 'public'
      `);
      const usersRes = await client.query('SELECT count(*) as count FROM users');
      const devicesRes = await client.query('SELECT count(*) as count FROM devices');
      const mapsRes = await client.query('SELECT count(*) as count FROM custom_maps');
      client.release();

      status.tablesCount = parseInt(tablesRes.rows[0]?.count || '0', 10);
      status.usersCount = parseInt(usersRes.rows[0]?.count || '0', 10);
      status.devicesCount = parseInt(devicesRes.rows[0]?.count || '0', 10);
      status.customMapsCount = parseInt(mapsRes.rows[0]?.count || '0', 10);
    } catch (e: any) {
      status.connected = false;
      status.error = e.message;
    }
  } else {
    const store = loadFallbackStore();
    status.tablesCount = 11;
    status.usersCount = store.users.length;
    status.devicesCount = (store.devices || []).length;
    status.customMapsCount = store.custom_maps.length;
  }

  return status;
}

// -------------------------------------------------------------
// Users CRUD
// -------------------------------------------------------------
export async function findUserByUsername(username: string): Promise<any | null> {
  const cleanUser = (username || '').trim().toLowerCase();
  if (!cleanUser) return null;

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM users WHERE LOWER(username) = $1 LIMIT 1', [cleanUser]);
      if (res.rows.length > 0) return res.rows[0];
    } catch (e) {
      console.error('[DB Query Error in findUserByUsername]', e);
    }
  }

  const store = loadFallbackStore();
  return (
    store.users.find(
      (u) => u && typeof u.username === 'string' && u.username.toLowerCase() === cleanUser
    ) || null
  );
}

export async function findUserById(id: string): Promise<any | null> {
  const cleanId = (id || '').trim();
  if (!cleanId) return null;

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [cleanId]);
      if (res.rows.length > 0) return res.rows[0];
    } catch (e) {
      console.error('[DB Query Error in findUserById]', e);
    }
  }

  const store = loadFallbackStore();
  return (
    store.users.find(
      (u) => u && typeof u.id === 'string' && u.id === cleanId
    ) || null
  );
}

export async function getAllUsers(): Promise<any[]> {
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT id, username, full_name, email, role, user_type, status, group_ids, is_builtin, last_login, created_at FROM users ORDER BY created_at ASC');
      if (res.rows.length > 0) {
        return res.rows.map((r) => ({
          id: r.id,
          username: r.username,
          fullName: r.full_name,
          email: r.email,
          role: r.role,
          userType: r.user_type,
          status: r.status,
          groupIds: safeParseJsonValue(r.group_ids, []),
          isBuiltin: r.is_builtin,
          lastLogin: r.last_login,
          createdAt: r.created_at,
        }));
      } else {
        // If PostgreSQL is connected but users table is empty, auto-sync from fallback store!
        const client = await pool.connect();
        try {
          const store = loadFallbackStore();
          await syncFallbackToPostgres(client, store);
          const secondRes = await client.query('SELECT id, username, full_name, email, role, user_type, status, group_ids, is_builtin, last_login, created_at FROM users ORDER BY created_at ASC');
          if (secondRes.rows.length > 0) {
            return secondRes.rows.map((r) => ({
              id: r.id,
              username: r.username,
              fullName: r.full_name,
              email: r.email,
              role: r.role,
              userType: r.user_type,
              status: r.status,
              groupIds: safeParseJsonValue(r.group_ids, []),
              isBuiltin: r.is_builtin,
              lastLogin: r.last_login,
              createdAt: r.created_at,
            }));
          }
        } finally {
          client.release();
        }
      }
    } catch (e) {
      console.error('[DB Query Error in getAllUsers]', e);
    }
  }

  const store = loadFallbackStore();
  return store.users
    .filter((u) => u && typeof u.username === 'string' && u.username.trim().length > 0)
    .map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.full_name,
      email: u.email,
      role: u.role,
      userType: u.user_type,
      status: u.status,
      groupIds: u.group_ids || [],
      isBuiltin: u.is_builtin,
      lastLogin: u.last_login,
      createdAt: u.created_at,
    }));
}

export async function saveUser(userData: any): Promise<any> {
  if (!userData || typeof userData !== 'object') {
    throw new Error('Invalid user payload: Expected an object');
  }

  const rawUsername = (userData.username || '').trim();
  if (!rawUsername) {
    throw new Error('Username is required and cannot be empty');
  }

  const store = loadFallbackStore();
  const cleanUser = rawUsername.toLowerCase();
  const existingIndex = store.users.findIndex(
    (u) =>
      u &&
      typeof u.username === 'string' &&
      ((userData.id && u.id === userData.id) || u.username.toLowerCase() === cleanUser)
  );

  const hasNewPassword = Boolean(userData.password && String(userData.password).trim().length > 0);
  let newPasswordHash: string | undefined;
  let newPasswordSalt: string | undefined;
  if (hasNewPassword) {
    const p = hashPassword(String(userData.password).trim());
    newPasswordHash = p.hash;
    newPasswordSalt = p.salt;
  }

  let userRecord: any;
  if (existingIndex >= 0) {
    const prev = store.users[existingIndex];
    userRecord = {
      ...prev,
      username: rawUsername,
      password_hash: hasNewPassword ? newPasswordHash : prev.password_hash,
      password_salt: hasNewPassword ? newPasswordSalt : prev.password_salt,
      full_name: (userData.fullName || prev.full_name || rawUsername).trim(),
      email: (userData.email || prev.email || `${cleanUser}@nettopology.internal`).trim(),
      role: userData.role || prev.role || 'NOC Analyst',
      user_type: userData.userType || prev.user_type || 'local',
      status: userData.status || prev.status || 'active',
      group_ids: Array.isArray(userData.groupIds) ? userData.groupIds : (prev.group_ids || []),
      is_builtin: prev.is_builtin ?? Boolean(userData.isBuiltin),
      updated_at: new Date().toISOString(),
    };
  } else {
    // New user creation
    const plainPassword = hasNewPassword ? String(userData.password).trim() : 'welcome123';
    const p = hasNewPassword ? { hash: newPasswordHash!, salt: newPasswordSalt! } : hashPassword(plainPassword);
    userRecord = {
      id: userData.id || `user-${Date.now()}`,
      username: rawUsername,
      password_hash: p.hash,
      password_salt: p.salt,
      full_name: (userData.fullName || rawUsername).trim(),
      email: (userData.email || `${cleanUser}@nettopology.internal`).trim(),
      role: userData.role || 'NOC Analyst',
      user_type: userData.userType || 'local',
      status: userData.status || 'active',
      group_ids: Array.isArray(userData.groupIds) ? userData.groupIds : [],
      is_builtin: Boolean(userData.isBuiltin),
      last_login: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  // Update fallback store immediately
  if (existingIndex >= 0) {
    store.users[existingIndex] = { ...store.users[existingIndex], ...userRecord };
  } else {
    store.users.push(userRecord);
  }
  saveFallbackStore(store);

  // Persist to PostgreSQL with robust UPSERT
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const checkRes = await pool.query(
        'SELECT id, password_hash, password_salt FROM users WHERE LOWER(username) = LOWER($1) OR id = $2 LIMIT 1',
        [userRecord.username, userRecord.id]
      );

      if (checkRes.rows.length > 0) {
        const matchedId = checkRes.rows[0].id;
        const existingRow = checkRes.rows[0];
        userRecord.id = matchedId;

        if (!hasNewPassword && existingRow.password_hash) {
          // Keep database password hash authoritative when editing profile without new password
          userRecord.password_hash = existingRow.password_hash;
          userRecord.password_salt = existingRow.password_salt;
          if (existingIndex >= 0) {
            store.users[existingIndex].password_hash = existingRow.password_hash;
            store.users[existingIndex].password_salt = existingRow.password_salt;
            saveFallbackStore(store);
          }
        }

        if (hasNewPassword) {
          await pool.query(
            `UPDATE users SET
               username = $1,
               password_hash = $2,
               password_salt = $3,
               full_name = $4,
               email = $5,
               role = $6,
               user_type = $7,
               status = $8,
               group_ids = $9,
               is_builtin = $10,
               updated_at = CURRENT_TIMESTAMP
             WHERE id = $11`,
            [
              userRecord.username,
              userRecord.password_hash,
              userRecord.password_salt,
              userRecord.full_name,
              userRecord.email,
              userRecord.role,
              userRecord.user_type,
              userRecord.status,
              JSON.stringify(userRecord.group_ids),
              userRecord.is_builtin,
              matchedId,
            ]
          );
          console.log(`[Database] Successfully updated user credentials and profile for "${userRecord.username}" (ID: ${matchedId}) in PostgreSQL.`);
        } else {
          await pool.query(
            `UPDATE users SET
               username = $1,
               full_name = $2,
               email = $3,
               role = $4,
               user_type = $5,
               status = $6,
               group_ids = $7,
               is_builtin = $8,
               updated_at = CURRENT_TIMESTAMP
             WHERE id = $9`,
            [
              userRecord.username,
              userRecord.full_name,
              userRecord.email,
              userRecord.role,
              userRecord.user_type,
              userRecord.status,
              JSON.stringify(userRecord.group_ids),
              userRecord.is_builtin,
              matchedId,
            ]
          );
          console.log(`[Database] Successfully updated user profile "${userRecord.username}" (ID: ${matchedId}) in PostgreSQL.`);
        }
      } else {
        await pool.query(
          `INSERT INTO users (id, username, password_hash, password_salt, full_name, email, role, user_type, status, group_ids, is_builtin, last_login, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
           ON CONFLICT (id) DO UPDATE SET
             username = EXCLUDED.username,
             password_hash = EXCLUDED.password_hash,
             password_salt = EXCLUDED.password_salt,
             full_name = EXCLUDED.full_name,
             email = EXCLUDED.email,
             role = EXCLUDED.role,
             user_type = EXCLUDED.user_type,
             status = EXCLUDED.status,
             group_ids = EXCLUDED.group_ids,
             updated_at = EXCLUDED.updated_at`,
          [
            userRecord.id,
            userRecord.username,
            userRecord.password_hash,
            userRecord.password_salt,
            userRecord.full_name,
            userRecord.email,
            userRecord.role,
            userRecord.user_type,
            userRecord.status,
            JSON.stringify(userRecord.group_ids),
            userRecord.is_builtin,
            userRecord.last_login,
            userRecord.created_at,
            userRecord.updated_at,
          ]
        );
        console.log(`[Database] Successfully created new user "${userRecord.username}" in PostgreSQL users table.`);
      }
    } catch (e) {
      console.error('[DB Query Error in saveUser]', e);
    }
  }

  return {
    id: userRecord.id,
    username: userRecord.username,
    fullName: userRecord.full_name,
    email: userRecord.email,
    role: userRecord.role,
    userType: userRecord.user_type,
    status: userRecord.status,
    groupIds: userRecord.group_ids,
    isBuiltin: userRecord.is_builtin,
    lastLogin: userRecord.last_login,
    createdAt: userRecord.created_at,
    updatedAt: userRecord.updated_at,
  };
}

export async function saveUsersBatch(usersList: any[]): Promise<any[]> {
  if (!Array.isArray(usersList)) return [];
  const results: any[] = [];
  for (const item of usersList) {
    if (!item || typeof item !== 'object' || !item.username) continue;
    try {
      // Stripping password field to ensure batch updates never overwrite existing credentials
      const itemToSave = { ...item };
      delete itemToSave.password;
      const saved = await saveUser(itemToSave);
      results.push(saved);
    } catch (err) {
      console.error('[DB saveUsersBatch item error]', err);
    }
  }
  return results;
}

export async function deleteUser(userIdOrUsername: string): Promise<boolean> {
  const target = (userIdOrUsername || '').trim().toLowerCase();
  if (!target || target === 'user-admin' || target === 'admin') {
    return false; // Root administrator cannot be deleted
  }

  const store = loadFallbackStore();
  const index = store.users.findIndex(
    (u) =>
      u &&
      typeof u.username === 'string' &&
      (u.id.toLowerCase() === target || u.username.toLowerCase() === target)
  );

  let deleted = false;
  if (index >= 0) {
    const deletedUser = store.users[index];
    if (deletedUser.is_builtin || deletedUser.username.toLowerCase() === 'admin') {
      return false;
    }
    store.users.splice(index, 1);
    saveFallbackStore(store);
    deleted = true;
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query('DELETE FROM users WHERE LOWER(id) = $1 OR LOWER(username) = $1', [target]);
      console.log(`[Database] Successfully deleted user "${target}" from PostgreSQL.`);
      deleted = true;
    } catch (e) {
      console.error('[DB Query Error in deleteUser]', e);
    }
  }

  return deleted;
}

export async function updateLastLogin(userId: string): Promise<void> {
  const now = new Date().toISOString();
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query('UPDATE users SET last_login = $1 WHERE id = $2', [now, userId]);
    } catch (e) {
      console.error('[DB Query Error in updateLastLogin]', e);
    }
  }
  const store = loadFallbackStore();
  const user = store.users.find((u) => u.id === userId);
  if (user) {
    user.last_login = now;
    saveFallbackStore(store);
  }
}

// -------------------------------------------------------------
// Custom Maps with Granular Access Control (Public, Private, Restricted)
// -------------------------------------------------------------
export interface MapUserFilter {
  userId?: string;
  username?: string;
  role?: string;
  groups?: string[];
}

export async function getCustomMaps(userFilter?: MapUserFilter): Promise<any[]> {
  let allMaps: any[] = [];
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM custom_maps ORDER BY created_at ASC');
      if (res.rows.length === 0) {
        // If connected but table is empty, auto-sync from fallback store
        const client = await pool.connect();
        try {
          const store = loadFallbackStore();
          await syncFallbackToPostgres(client, store);
          const secondRes = await client.query('SELECT * FROM custom_maps ORDER BY created_at ASC');
          res.rows = secondRes.rows;
        } finally {
          client.release();
        }
      }

      allMaps = res.rows.map((r) => {
        const rawMapData = typeof r.map_data === 'string' ? JSON.parse(r.map_data) : (r.map_data || {});
        const allowedUsers = Array.isArray(r.allowed_users)
          ? r.allowed_users
          : (typeof r.allowed_users === 'string' ? JSON.parse(r.allowed_users) : (rawMapData.allowedUsers || []));

        return {
          devicePositions: rawMapData.devicePositions || (typeof r.nodes === 'string' ? JSON.parse(r.nodes) : r.nodes) || {},
          physicalPositions: rawMapData.physicalPositions || {},
          deviceIds: rawMapData.deviceIds || [],
          links: rawMapData.links || (typeof r.connections === 'string' ? JSON.parse(r.connections) : r.connections) || [],
          racks: rawMapData.racks || [],
          towers: rawMapData.towers || [],
          stickyNotes: rawMapData.stickyNotes || [],
          deviceDisplayModes: rawMapData.deviceDisplayModes || {},
          ...rawMapData,
          id: r.id,
          name: r.name,
          description: r.description,
          type: r.map_type || rawMapData.type || 'schematic',
          createdAt: r.created_at ? new Date(r.created_at).toISOString() : (rawMapData.createdAt || new Date().toISOString()),
          updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : (rawMapData.updatedAt || new Date().toISOString()),
          visibility: r.visibility || rawMapData.visibility || 'public',
          ownerId: r.owner_id || rawMapData.ownerId || 'user-admin',
          ownerName: r.owner_name || rawMapData.ownerName || 'admin',
          allowedUsers,
        };
      });
    } catch (e) {
      console.error('[DB Query Error in getCustomMaps]', e);
      allMaps = loadFallbackStore().custom_maps || [];
    }
  } else {
    allMaps = loadFallbackStore().custom_maps || [];
  }

  allMaps = (allMaps || []).filter(
    (m) =>
      m &&
      m.id !== 'map-enterprise-core' &&
      !m.name?.includes('ستون‌فقرات') &&
      !m.name?.includes('ستون فقرات')
  );

  // Synchronize sticky notes from device_sticky_notes table into custom maps
  try {
    const dbNotes = await getDeviceStickyNotes();
    if (Array.isArray(dbNotes) && dbNotes.length > 0) {
      const notesByDev = new Map<string, any>();
      for (const dn of dbNotes) {
        if (dn.linkedDeviceId) {
          notesByDev.set(dn.linkedDeviceId, dn);
          notesByDev.set(dn.linkedDeviceId.replace(/^hw-/, ''), dn);
          notesByDev.set('hw-' + dn.linkedDeviceId.replace(/^hw-/, ''), dn);
        }
        if (dn.id) notesByDev.set(dn.id, dn);
      }

      for (const m of allMaps) {
        const currentNotes = Array.isArray(m.stickyNotes) ? m.stickyNotes : [];
        const existingNoteIds = new Set<string>();

        const mergedNotes = currentNotes.map((sn: any) => {
          const match =
            (sn.linkedDeviceId && notesByDev.get(sn.linkedDeviceId)) ||
            notesByDev.get(sn.id);
          if (match) {
            existingNoteIds.add(match.id);
            if (match.linkedDeviceId) existingNoteIds.add(match.linkedDeviceId);
            return {
              ...sn,
              id: match.id || sn.id,
              title: match.title,
              content: match.content,
              color: match.color || sn.color,
              updatedAt: match.updatedAt || sn.updatedAt,
            };
          }
          return sn;
        });

        // If map contains a device that has a sticky note in DB, ensure it is attached
        const devIds: string[] = Array.isArray(m.deviceIds) ? m.deviceIds : Object.keys(m.devicePositions || {});
        for (const dId of devIds) {
          const match = notesByDev.get(dId);
          if (match && !existingNoteIds.has(match.id) && !existingNoteIds.has(dId)) {
            const devPos = m.devicePositions?.[dId] || { x: 200, y: 150 };
            mergedNotes.push({
              ...match,
              x: (devPos.x || 200) + 80,
              y: (devPos.y || 150) + 40,
            });
            existingNoteIds.add(match.id);
            existingNoteIds.add(dId);
          }
        }

        m.stickyNotes = mergedNotes;
      }
    }
  } catch (syncErr) {
    console.warn('[Custom Maps Note Sync Notice]', syncErr);
  }

  // If no user filter supplied, return all maps
  if (!userFilter || !userFilter.username) {
    return allMaps;
  }

  const currentRole = (userFilter.role || '').toLowerCase();
  const currentUsername = (userFilter.username || '').toLowerCase();
  const currentUserId = userFilter.userId || '';

  // Super Admin can view all maps
  if (currentRole.includes('super admin') || currentRole.includes('admin') || currentUsername === 'admin') {
    return allMaps;
  }

  // Filter based on map privacy
  return allMaps.filter((map) => {
    const visibility = map.visibility || 'public';
    // 1. Public map: visible to all authenticated users
    if (visibility === 'public') {
      return true;
    }

    // 2. Private map: visible only to creator/owner
    const isOwner =
      (currentUserId && map.ownerId === currentUserId) ||
      (currentUsername && (map.ownerName || '').toLowerCase() === currentUsername);
    if (visibility === 'private') {
      return isOwner;
    }

    // 3. Restricted map: visible to owner + specified users or groups
    if (visibility === 'restricted') {
      if (isOwner) return true;
      const allowed = Array.isArray(map.allowedUsers) ? map.allowedUsers : [];
      return allowed.some((target: string) => {
        if (!target) return false;
        const cleanTarget = target.trim().toLowerCase();
        // Direct match with username or user ID
        if (cleanTarget === currentUsername || (currentUserId && cleanTarget === currentUserId.toLowerCase())) {
          return true;
        }
        // Match user's assigned group memberships (Active Directory or local security groups)
        if (Array.isArray(userFilter.groups)) {
          return userFilter.groups.some((g: string) => {
            if (!g) return false;
            const cleanG = g.trim().toLowerCase();
            return (
              cleanG === cleanTarget ||
              cleanTarget.includes(cleanG) ||
              cleanG.includes(cleanTarget)
            );
          });
        }
        return false;
      });
    }

    return true;
  });
}

export async function saveCustomMaps(maps: any[], currentUser?: any): Promise<void> {
  // Normalize each map with required fields
  const normalizedMaps = maps.map((m) => {
    const ownerId = m.ownerId || (currentUser?.userId ? currentUser.userId : 'user-admin');
    const ownerName = m.ownerName || (currentUser?.username ? currentUser.username : 'admin');
    const visibility = m.visibility || 'public';
    const allowedUsers = Array.isArray(m.allowedUsers) ? m.allowedUsers : [];

    return {
      ...m,
      ownerId,
      ownerName,
      visibility,
      allowedUsers,
      updatedAt: new Date().toISOString(),
    };
  });

  const store = loadFallbackStore();
  store.custom_maps = normalizedMaps;
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const m of normalizedMaps) {
        await client.query(
          `INSERT INTO custom_maps (
             id, name, description, map_type, building_id, floor_id, unit_id, rack_id,
             nodes, connections, viewport, metadata, visibility, owner_id, owner_name, allowed_users, map_data, created_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name,
             description = EXCLUDED.description,
             map_type = EXCLUDED.map_type,
             building_id = EXCLUDED.building_id,
             floor_id = EXCLUDED.floor_id,
             unit_id = EXCLUDED.unit_id,
             rack_id = EXCLUDED.rack_id,
             nodes = EXCLUDED.nodes,
             connections = EXCLUDED.connections,
             viewport = EXCLUDED.viewport,
             metadata = EXCLUDED.metadata,
             visibility = EXCLUDED.visibility,
             owner_id = EXCLUDED.owner_id,
             owner_name = EXCLUDED.owner_name,
             allowed_users = EXCLUDED.allowed_users,
             map_data = EXCLUDED.map_data,
             updated_at = EXCLUDED.updated_at`,
          [
            m.id,
            m.name || 'Untitled Map',
            m.description || '',
            m.type || m.map_type || 'schematic',
            m.buildingId || m.building_id || null,
            m.floorId || m.floor_id || null,
            m.unitId || m.unit_id || null,
            m.rackId || m.rack_id || null,
            JSON.stringify(m.devicePositions || m.nodes || {}),
            JSON.stringify(m.links || m.connections || []),
            JSON.stringify(m.viewport || { zoom: 1, pan: { x: 0, y: 0 } }),
            JSON.stringify(m.metadata || {}),
            m.visibility || 'public',
            m.ownerId || m.owner_id || 'user-admin',
            m.ownerName || m.owner_name || 'admin',
            JSON.stringify(m.allowedUsers || m.allowed_users || []),
            JSON.stringify(m),
            m.createdAt || m.created_at ? new Date(m.createdAt || m.created_at) : new Date(),
            new Date(),
          ]
        );
      }
      await client.query('COMMIT');
      console.log(`[Database] Successfully persisted ${normalizedMaps.length} custom maps to PostgreSQL.`);
    } catch (e) {
      await client.query('ROLLBACK');
      console.error('[DB Query Error in saveCustomMaps]', e);
    } finally {
      client.release();
    }
  }
}

export async function deleteCustomMap(mapId: string): Promise<boolean> {
  if (!mapId) return false;
  const store = loadFallbackStore();
  let deleted = false;
  const idx = (store.custom_maps || []).findIndex((m) => m.id === mapId);
  if (idx >= 0) {
    store.custom_maps.splice(idx, 1);
    saveFallbackStore(store);
    deleted = true;
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query('DELETE FROM custom_maps WHERE id = $1', [mapId]);
      console.log(`[Database] Successfully deleted custom map "${mapId}" from PostgreSQL.`);
      deleted = true;
    } catch (e) {
      console.error('[DB Query Error in deleteCustomMap]', e);
    }
  }
  return deleted;
}

// -------------------------------------------------------------
// Node Canvas Coordinates (Default & Custom Maps)
// -------------------------------------------------------------
export async function getNodePositions(mapId: string = 'default'): Promise<Record<string, { x: number; y: number }>> {
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT node_id, x, y FROM node_positions WHERE map_id = $1', [mapId]);
      const mapPos: Record<string, { x: number; y: number }> = {};
      for (const row of res.rows) {
        mapPos[row.node_id] = { x: parseFloat(row.x), y: parseFloat(row.y) };
      }
      if (Object.keys(mapPos).length > 0) {
        return mapPos;
      }
    } catch (e) {
      console.error('[DB Query Error]', e);
    }
  }

  const store = loadFallbackStore();
  return (store.node_positions && store.node_positions[mapId]) || {};
}

export async function saveNodePositions(
  mapId: string = 'default',
  positions: Record<string, { x: number; y: number }>
): Promise<void> {
  const store = loadFallbackStore();
  if (!store.node_positions) store.node_positions = {};
  store.node_positions[mapId] = { ...(store.node_positions[mapId] || {}), ...positions };
  saveFallbackStore(store);

  if (isPostgresReady && pool) {
    try {
      const client = await pool.connect();
      await client.query('BEGIN');
      for (const [nodeId, coords] of Object.entries(positions)) {
        await client.query(
          `INSERT INTO node_positions (map_id, node_id, x, y)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (map_id, node_id) DO UPDATE SET
             x = EXCLUDED.x,
             y = EXCLUDED.y`,
          [mapId, nodeId, coords.x, coords.y]
        );
      }
      await client.query('COMMIT');
      client.release();
    } catch (e) {
      console.error('[DB Query Error]', e);
    }
  }
}

export async function deleteNodePositions(mapId: string = 'default'): Promise<void> {
  const store = loadFallbackStore();
  if (store.node_positions && store.node_positions[mapId]) {
    delete store.node_positions[mapId];
    saveFallbackStore(store);
  }

  if (isPostgresReady && pool) {
    try {
      await pool.query('DELETE FROM node_positions WHERE map_id = $1', [mapId]);
    } catch (e) {
      console.error('[DB Query Error]', e);
    }
  }
}

// -------------------------------------------------------------
// Hierarchy Storage (Buildings, Floors, Units, Racks)
// -------------------------------------------------------------
export async function getHierarchy(): Promise<any[]> {
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM topology_hierarchy ORDER BY created_at ASC');
      if (res && Array.isArray(res.rows)) {
        return res.rows.map((r) => ({
          id: r.id,
          type: r.type,
          parentId: r.parent_id,
          name: r.name,
          description: r.description,
          metadata: typeof r.metadata === 'string' ? JSON.parse(r.metadata) : (r.metadata || {}),
        }));
      }
    } catch (e) {
      console.error('[DB Query Error in getHierarchy]', e);
    }
  }
  const store = loadFallbackStore();
  return Array.isArray(store.topology_hierarchy) ? store.topology_hierarchy : [];
}

export async function getCompleteHierarchy(): Promise<{
  nodes: any[];
  structured: PhysicalHierarchyStructured;
}> {
  const nodes = await getHierarchy();
  let structured: PhysicalHierarchyStructured;

  if (isPostgresReady && pool) {
    structured = convertHierarchyNodesToStructured(nodes);
  } else {
    const store = loadFallbackStore();
    if (store.physical_hierarchy && Array.isArray(store.physical_hierarchy.buildings)) {
      structured = {
        buildings: store.physical_hierarchy.buildings,
        floors: store.physical_hierarchy.floors || {},
        units: store.physical_hierarchy.units || {},
        racks: store.physical_hierarchy.racks || {},
        sections: store.physical_hierarchy.sections || {},
      };
    } else {
      structured = convertHierarchyNodesToStructured(nodes);
    }
  }

  return { nodes, structured };
}

export async function saveHierarchy(payload: any): Promise<{
  nodes: any[];
  structured: PhysicalHierarchyStructured;
}> {
  const store = loadFallbackStore();
  let nodes: any[] = [];
  let structured: PhysicalHierarchyStructured;

  if (Array.isArray(payload)) {
    nodes = payload;
    structured = convertHierarchyNodesToStructured(nodes);
  } else if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.hierarchy) && !payload.buildings) {
      nodes = payload.hierarchy;
      structured = convertHierarchyNodesToStructured(nodes);
    } else {
      const bSet = new Set<string>(Array.isArray(payload.buildings) ? payload.buildings : []);
      const fMap: Record<string, string[]> = payload.floors && typeof payload.floors === 'object' ? { ...payload.floors } : {};
      const uMap: Record<string, string[]> = payload.units && typeof payload.units === 'object' ? { ...payload.units } : {};
      const rMap: Record<string, string[]> = payload.racks && typeof payload.racks === 'object' ? { ...payload.racks } : {};
      const sMap: Record<string, string[]> = payload.sections && typeof payload.sections === 'object' ? { ...payload.sections } : {};

      // Auto-populate missing buildings and floors from unit and rack keys
      for (const map of [uMap, rMap, sMap]) {
        for (const key of Object.keys(map)) {
          const [b, f] = key.split(':::');
          if (b) bSet.add(b);
          if (b && f) {
            if (!fMap[b]) fMap[b] = [];
            if (!fMap[b].includes(f)) fMap[b].push(f);
          }
        }
      }

      structured = {
        buildings: Array.from(bSet),
        floors: fMap,
        units: uMap,
        racks: rMap,
        sections: sMap,
      };
      const currentNodes = Array.isArray(store.topology_hierarchy) ? store.topology_hierarchy : [];
      nodes = convertStructuredToHierarchyNodes(structured, currentNodes);
    }
  } else {
    nodes = [];
    structured = {
      buildings: [],
      floors: {},
      units: {},
      racks: {},
      sections: {},
    };
  }

  store.topology_hierarchy = nodes;
  store.physical_hierarchy = structured;
  saveFallbackStore(store);

  if (isPostgresReady && pool) {
    try {
      const client = await pool.connect();
      await client.query('BEGIN');
      await client.query('DELETE FROM topology_hierarchy');
      for (const item of nodes) {
        await client.query(
          `INSERT INTO topology_hierarchy (id, type, parent_id, name, description, metadata)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            item.id,
            item.type,
            item.parentId || item.parent_id || null,
            item.name,
            item.description || '',
            JSON.stringify(item.metadata || {}),
          ]
        );
      }
      await client.query('COMMIT');
      client.release();
    } catch (e) {
      console.error('[DB Query Error in saveHierarchy]', e);
    }
  }

  return { nodes, structured };
}

export async function getDevicePlacements(): Promise<DevicePlacementRecord[]> {
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM device_placements ORDER BY building ASC, floor ASC, rack ASC');
      if (res && Array.isArray(res.rows)) {
        return res.rows.map((r) => ({
          id: r.id,
          device_id: r.device_id,
          building: r.building || '',
          floor: r.floor || '',
          unit: r.unit || '',
          rack: r.rack || '',
          section: r.section || '',
          location: r.location || '',
          hierarchy_id: r.hierarchy_id || '',
          position_u: r.position_u ? Number(r.position_u) : undefined,
          notes: r.notes || '',
          created_at: r.created_at,
          updated_at: r.updated_at,
        }));
      }
    } catch (e) {
      console.warn('[DB Query Notice in getDevicePlacements]', e);
    }
  }

  const allDevices = await getAllDevices();
  return allDevices
    .filter((d) => d.building || d.floor || d.unit || d.rack)
    .map((d) => ({
      id: `placement-${d.id}`,
      device_id: d.id,
      building: d.building || '',
      floor: d.floor || '',
      unit: d.unit || '',
      rack: d.rack || '',
      section: d.section || '',
      location: d.location || '',
      hierarchy_id: d.hierarchy_id || '',
      position_u: d.position_u || undefined,
      notes: d.notes || '',
      updated_at: new Date().toISOString(),
    }));
}

export async function updateDevicePlacement(
  deviceId: string,
  placement: Partial<DevicePlacementRecord>
): Promise<any> {
  return await updateDevice(deviceId, placement);
}

// -------------------------------------------------------------
// User Groups
// -------------------------------------------------------------
const HOT_META_CACHE_TTL_MS = 10_000;
let userGroupsRamCache: { data: any[]; expiresAt: number } | null = null;
let accessPoliciesRamCache: { data: any[]; expiresAt: number } | null = null;

export async function getUserGroups(): Promise<any[]> {
  if (userGroupsRamCache && userGroupsRamCache.expiresAt > Date.now()) {
    return userGroupsRamCache.data;
  }
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM user_groups ORDER BY created_at ASC');
      const mapped = res.rows.map((r) => {
        const rawMembers = safeParseJsonValue<any[]>(r.member_user_ids, []);
        return {
          id: r.id,
          name: r.name,
          description: r.description || '',
          color: r.color || 'indigo',
          memberUserIds: rawMembers,
          member_user_ids: rawMembers,
          isBuiltin: Boolean(r.is_builtin),
          createdAt: r.created_at,
          updatedAt: r.updated_at || r.created_at,
        };
      });
      userGroupsRamCache = { data: mapped, expiresAt: Date.now() + HOT_META_CACHE_TTL_MS };
      return mapped;
    } catch (e) {
      console.error('[DB Query Error]', e);
    }
  }
  const fallback = loadFallbackStore().user_groups || [];
  const mapped = fallback.map((r: any) => {
    const rawMembers = Array.isArray(r.memberUserIds)
      ? r.memberUserIds
      : (Array.isArray(r.member_user_ids) ? r.member_user_ids : []);
    return {
      id: r.id,
      name: r.name,
      description: r.description || '',
      color: r.color || 'indigo',
      memberUserIds: rawMembers,
      member_user_ids: rawMembers,
      isBuiltin: Boolean(r.is_builtin || r.isBuiltin),
      createdAt: r.created_at || r.createdAt,
      updatedAt: r.updated_at || r.updatedAt,
    };
  });
  userGroupsRamCache = { data: mapped, expiresAt: Date.now() + HOT_META_CACHE_TTL_MS };
  return mapped;
}

export async function saveUserGroups(groups: any[]): Promise<void> {
  userGroupsRamCache = null;
  const normalized = (groups || []).map((g: any) => {
    const rawMembers = Array.isArray(g.memberUserIds)
      ? g.memberUserIds
      : (Array.isArray(g.member_user_ids) ? g.member_user_ids : []);
    return {
      id: g.id,
      name: g.name,
      description: g.description || '',
      color: g.color || 'indigo',
      memberUserIds: rawMembers,
      member_user_ids: rawMembers,
      isBuiltin: Boolean(g.isBuiltin ?? g.is_builtin ?? false),
      createdAt: g.createdAt || g.created_at || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  });

  const store = loadFallbackStore();
  store.user_groups = normalized;
  saveFallbackStore(store);

  if (isPostgresReady && pool) {
    try {
      const client = await pool.connect();
      await client.query('BEGIN');
      await client.query('DELETE FROM user_groups');
      for (const g of normalized) {
        await client.query(
          `INSERT INTO user_groups (id, name, description, color, member_user_ids, is_builtin, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            g.id,
            g.name,
            g.description,
            g.color,
            JSON.stringify(g.memberUserIds),
            g.isBuiltin,
            g.createdAt,
            g.updatedAt,
          ]
        );
      }
      await client.query('COMMIT');
      client.release();
    } catch (e) {
      console.error('[DB Query Error]', e);
    }
  }
  userGroupsRamCache = null;
}

// -------------------------------------------------------------
// Access Policies (RBAC)
// -------------------------------------------------------------
export async function getAccessPolicies(): Promise<any[]> {
  if (accessPoliciesRamCache && accessPoliciesRamCache.expiresAt > Date.now()) {
    return accessPoliciesRamCache.data;
  }
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM access_policies ORDER BY priority ASC, created_at ASC');
      const mapped = res.rows.map((r) => {
        const pData = safeParseJsonValue<Record<string, any>>(r.policy_data, {});
        const defaultPerms = pData.defaultServerPermissions || (
          r.id === 'policy-super-admin' || (r.priority || 0) >= 100
            ? { terminal: true, file_explorer: true, server_management: true, web_management: true, database_management: true, power_control: true, edit_properties: true, delete_server: true, session_recordings: true }
            : r.id === 'policy-noc-observer'
            ? { terminal: false, file_explorer: false, server_management: true, web_management: true, database_management: true, power_control: false, edit_properties: false, delete_server: false, session_recordings: false }
            : { terminal: false, file_explorer: true, server_management: true, web_management: false, database_management: false, power_control: false, edit_properties: false, delete_server: false, session_recordings: false }
        );
        const defaultDevicePerms = pData.defaultDevicePermissions || (
          r.id === 'policy-super-admin' || (r.priority || 0) >= 100
            ? { web_configs: true, terminal: true, apply_template: true, device_note: true, edit_properties: true, ping_keepalive: true, inspect_ports: true, write_memory: true, delete_device: true, port_power: true, port_mode: true, port_vlan: true, port_security: true, port_description: true, port_bridge: true, port_speed: true, port_cable_test: true }
            : r.id === 'policy-noc-observer'
            ? { web_configs: true, terminal: false, apply_template: false, device_note: true, edit_properties: false, ping_keepalive: true, inspect_ports: true, write_memory: false, delete_device: false, port_power: false, port_mode: false, port_vlan: false, port_security: false, port_description: false, port_bridge: false, port_speed: false, port_cable_test: true }
            : { web_configs: true, terminal: false, apply_template: false, device_note: true, edit_properties: false, ping_keepalive: true, inspect_ports: true, write_memory: false, delete_device: false, port_power: false, port_mode: false, port_vlan: false, port_security: false, port_description: false, port_bridge: false, port_speed: false, port_cable_test: true }
        );
        const isSuper = r.id === 'policy-super-admin' || (r.priority || 0) >= 100;
        const canCheck = pData.canCheckUpdate !== undefined ? Boolean(pData.canCheckUpdate) : isSuper;
        const canPerform = pData.canPerformUpdate !== undefined ? Boolean(pData.canPerformUpdate) : isSuper;
        const canBulkConfig = pData.canBulkConfigureDevices !== undefined ? Boolean(pData.canBulkConfigureDevices) : isSuper;
        const canBulkConfigServers = pData.canBulkConfigureServers !== undefined ? Boolean(pData.canBulkConfigureServers) : isSuper;
        const canManageNav = pData.canManageNavigationGovernance !== undefined ? Boolean(pData.canManageNavigationGovernance) : isSuper;
        return {
          id: r.id,
          name: r.name,
          description: r.description,
          priority: r.priority,
          isBuiltin: r.is_builtin,
          ...pData,
          canCheckUpdate: canCheck,
          canPerformUpdate: canPerform,
          canBulkConfigureDevices: canBulkConfig,
          canBulkConfigureServers: canBulkConfigServers,
          canManageNavigationGovernance: canManageNav,
          defaultServerPermissions: defaultPerms,
          perServerPermissions: pData.perServerPermissions || {},
          defaultDevicePermissions: defaultDevicePerms,
          perDevicePermissions: pData.perDevicePermissions || {},
          defaultServerApprovalRules: pData.defaultServerApprovalRules || {},
          perServerApprovalRules: pData.perServerApprovalRules || {},
          defaultDeviceApprovalRules: pData.defaultDeviceApprovalRules || {},
          perDeviceApprovalRules: pData.perDeviceApprovalRules || {},
          approvalWorkflowStages: Array.isArray(pData.approvalWorkflowStages) ? pData.approvalWorkflowStages : [],
        };
      });
      accessPoliciesRamCache = { data: mapped, expiresAt: Date.now() + HOT_META_CACHE_TTL_MS };
      return mapped;
    } catch (e) {
      console.error('[DB Query Error in getAccessPolicies]', e);
    }
  }
  const fallback = loadFallbackStore().access_policies || [];
  const mapped = fallback.map((p: any) => {
    const pData = p.policy_data && typeof p.policy_data === 'object' ? p.policy_data : {};
    const defaultPerms = p.defaultServerPermissions || pData.defaultServerPermissions || (
      p.id === 'policy-super-admin' || (p.priority || 0) >= 100
        ? { terminal: true, file_explorer: true, server_management: true, web_management: true, database_management: true, power_control: true, edit_properties: true, delete_server: true, session_recordings: true }
        : p.id === 'policy-noc-observer'
        ? { terminal: false, file_explorer: false, server_management: true, web_management: true, database_management: true, power_control: false, edit_properties: false, delete_server: false, session_recordings: false }
        : { terminal: false, file_explorer: true, server_management: true, web_management: false, database_management: false, power_control: false, edit_properties: false, delete_server: false, session_recordings: false }
    );
    const defaultDevicePerms = p.defaultDevicePermissions || pData.defaultDevicePermissions || (
      p.id === 'policy-super-admin' || (p.priority || 0) >= 100
        ? { web_configs: true, terminal: true, apply_template: true, device_note: true, edit_properties: true, ping_keepalive: true, inspect_ports: true, write_memory: true, delete_device: true, port_power: true, port_mode: true, port_vlan: true, port_security: true, port_description: true, port_bridge: true, port_speed: true, port_cable_test: true }
        : p.id === 'policy-noc-observer'
        ? { web_configs: true, terminal: false, apply_template: false, device_note: true, edit_properties: false, ping_keepalive: true, inspect_ports: true, write_memory: false, delete_device: false, port_power: false, port_mode: false, port_vlan: false, port_security: false, port_description: false, port_bridge: false, port_speed: false, port_cable_test: true }
        : { web_configs: true, terminal: false, apply_template: false, device_note: true, edit_properties: false, ping_keepalive: true, inspect_ports: true, write_memory: false, delete_device: false, port_power: false, port_mode: false, port_vlan: false, port_security: false, port_description: false, port_bridge: false, port_speed: false, port_cable_test: true }
    );
    const isSuper = p.id === 'policy-super-admin' || (p.priority || 0) >= 100;
    const canCheck = p.canCheckUpdate !== undefined ? Boolean(p.canCheckUpdate) : (pData.canCheckUpdate !== undefined ? Boolean(pData.canCheckUpdate) : isSuper);
    const canPerform = p.canPerformUpdate !== undefined ? Boolean(p.canPerformUpdate) : (pData.canPerformUpdate !== undefined ? Boolean(pData.canPerformUpdate) : isSuper);
    const canBulkConfig = p.canBulkConfigureDevices !== undefined ? Boolean(p.canBulkConfigureDevices) : (pData.canBulkConfigureDevices !== undefined ? Boolean(pData.canBulkConfigureDevices) : isSuper);
    const canBulkConfigServers = p.canBulkConfigureServers !== undefined ? Boolean(p.canBulkConfigureServers) : (pData.canBulkConfigureServers !== undefined ? Boolean(pData.canBulkConfigureServers) : isSuper);
    const canManageNav = p.canManageNavigationGovernance !== undefined ? Boolean(p.canManageNavigationGovernance) : (pData.canManageNavigationGovernance !== undefined ? Boolean(pData.canManageNavigationGovernance) : isSuper);
    return {
      ...p,
      ...pData,
      canCheckUpdate: canCheck,
      canPerformUpdate: canPerform,
      canBulkConfigureDevices: canBulkConfig,
      canBulkConfigureServers: canBulkConfigServers,
      canManageNavigationGovernance: canManageNav,
      defaultServerPermissions: defaultPerms,
      perServerPermissions: p.perServerPermissions || pData.perServerPermissions || {},
      defaultDevicePermissions: defaultDevicePerms,
      perDevicePermissions: p.perDevicePermissions || pData.perDevicePermissions || {},
      defaultServerApprovalRules: p.defaultServerApprovalRules || pData.defaultServerApprovalRules || {},
      perServerApprovalRules: p.perServerApprovalRules || pData.perServerApprovalRules || {},
      defaultDeviceApprovalRules: p.defaultDeviceApprovalRules || pData.defaultDeviceApprovalRules || {},
      perDeviceApprovalRules: p.perDeviceApprovalRules || pData.perDeviceApprovalRules || {},
      approvalWorkflowStages: Array.isArray(p.approvalWorkflowStages)
        ? p.approvalWorkflowStages
        : Array.isArray(pData.approvalWorkflowStages)
        ? pData.approvalWorkflowStages
        : [],
    };
  });
  accessPoliciesRamCache = { data: mapped, expiresAt: Date.now() + HOT_META_CACHE_TTL_MS };
  return mapped;
}

export async function saveAccessPolicies(policies: any[]): Promise<void> {
  accessPoliciesRamCache = null;
  const store = loadFallbackStore();
  store.access_policies = policies;
  saveFallbackStore(store);

  if (isPostgresReady && pool) {
    try {
      const client = await pool.connect();
      await client.query('BEGIN');
      await client.query('DELETE FROM access_policies');
      for (const p of policies) {
        const { id, name, description, priority, isBuiltin, is_builtin, ...rest } = p;
        await client.query(
          `INSERT INTO access_policies (id, name, description, priority, is_builtin, policy_data)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [id, name, description, priority || 100, isBuiltin ?? is_builtin ?? false, JSON.stringify(rest)]
        );
      }
      await client.query('COMMIT');
      client.release();
    } catch (e) {
      console.error('[DB Query Error in saveAccessPolicies]', e);
    }
  }
  accessPoliciesRamCache = null;
}

export async function deleteAccessPolicy(policyId: string): Promise<boolean> {
  accessPoliciesRamCache = null;
  const cleanId = (policyId || '').trim();
  if (!cleanId) return false;
  if (cleanId === 'policy-super-admin') return false; // Root superadmin policy is protected

  const store = loadFallbackStore();
  store.access_policies = (store.access_policies || []).filter((p: any) => p.id !== cleanId);
  saveFallbackStore(store);

  if (isPostgresReady && pool) {
    try {
      await pool.query('DELETE FROM access_policies WHERE id = $1', [cleanId]);
      accessPoliciesRamCache = null;
      return true;
    } catch (e) {
      console.error('[DB Query Error in deleteAccessPolicy]', e);
    }
  }
  accessPoliciesRamCache = null;
  return true;
}

export interface AuthorizedMapSubject {
  id: string;
  rawId: string;
  name: string;
  displayName: string;
  type: 'local_user' | 'ad_user' | 'ad_group' | 'local_group';
  role?: string;
  policyName?: string;
  policyId?: string;
  badge: string;
  badge_fa: string;
  secondaryText?: string;
  email?: string;
  department?: string;
  memberCount?: number;
}

export async function getAuthorizedMapSubjects(): Promise<{
  success: boolean;
  subjects: AuthorizedMapSubject[];
  categories: {
    localUsers: AuthorizedMapSubject[];
    adUsers: AuthorizedMapSubject[];
    adGroups: AuthorizedMapSubject[];
    localGroups: AuthorizedMapSubject[];
  };
  count: number;
}> {
  // 1-2. Local Users, Policies & Active Directory config fetched concurrently
  const [localUsersList, policies, adConfig] = await Promise.all([
    getAllUsers(),
    getAccessPolicies(),
    getActiveDirectoryConfig(),
  ]);
  const activeLocalUsers = localUsersList.filter((u) => u && u.status !== 'disabled');
  const localUsers: AuthorizedMapSubject[] = activeLocalUsers.map((u) => ({
    id: (u.username || '').toLowerCase(),
    rawId: u.id,
    name: u.username,
    displayName: u.fullName ? `${u.fullName} (${u.username})` : u.username,
    type: 'local_user',
    role: u.role || 'Operator',
    badge: 'Local User',
    badge_fa: 'کاربر محلی',
    policyName: u.role || 'Local User',
    secondaryText: u.email || `${u.username}@nettopology.internal`,
    email: u.email,
  }));

  const syncedUsers: any[] = Array.isArray(adConfig?.syncedUsers) ? adConfig.syncedUsers : [];
  const syncedGroups: any[] = Array.isArray(adConfig?.syncedGroups) ? adConfig.syncedGroups : [];

  const extractAdGroupKeys = (rawVal?: string | null): string[] => {
    const clean = (rawVal || '')
      .replace(/\s*\(Active Directory\)\s*$/i, '')
      .trim()
      .toLowerCase();
    if (!clean) return [];
    const keys = new Set<string>([clean]);
    const cnMatch = clean.match(/(?:^|,)cn=([^,]+)/i);
    if (cnMatch?.[1]) {
      keys.add(cnMatch[1].trim());
    }
    return Array.from(keys);
  };

  const adUserDedup = new Set<string>();
  const adUsers: AuthorizedMapSubject[] = [];

  const pushUniqueAdUser = (item: AuthorizedMapSubject) => {
    const k = (item.name || item.id || '').trim().toLowerCase();
    if (!k || adUserDedup.has(k)) return;
    adUserDedup.add(k);
    adUsers.push(item);
  };

  // 2a. Explicit AD user policies (supporting single subjectId and multi-subject subjectIds)
  const adUserPolicies = policies.filter(
    (p: any) => p && p.subjectType === 'ad_user' && (p.subjectId || (Array.isArray(p.subjectIds) && p.subjectIds.length > 0)) && p.id !== 'policy-guest'
  );
  for (const p of adUserPolicies) {
    const rawIds: string[] = Array.from(
      new Set([p.subjectId, ...(Array.isArray(p.subjectIds) ? p.subjectIds : [])].filter(Boolean).map((x) => String(x).trim()))
    );
    rawIds.forEach((rawSubject, idx) => {
      const cleanSubject = rawSubject.toLowerCase();
      const foundSynced = syncedUsers.find(
        (u) =>
          u.samAccountName?.toLowerCase() === cleanSubject ||
          u.dn?.toLowerCase() === cleanSubject ||
          u.email?.toLowerCase() === cleanSubject
      );

      const sam = foundSynced?.samAccountName || rawSubject;
      const subjName =
        (Array.isArray(p.subjectNames) && p.subjectNames[idx]) || (idx === 0 ? p.subjectName : '') || rawSubject;
      const rawDisplay = foundSynced?.displayName || subjName || rawSubject;
      const samEsc = sam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const cleanedDisplay = rawDisplay.replace(new RegExp(`(?:\\s*\\(${samEsc}\\))+$`, 'i'), '').trim();
      const displayName =
        cleanedDisplay && cleanedDisplay.toLowerCase() !== sam.toLowerCase()
          ? `${cleanedDisplay} (${sam})`
          : sam;

      pushUniqueAdUser({
        id: sam.toLowerCase(),
        rawId: foundSynced?.dn || rawSubject,
        name: sam,
        displayName,
        type: 'ad_user',
        role: p.name,
        badge: 'AD User (Policy)',
        badge_fa: 'کاربر اکتیو دایرکتوری (دارای پالیسی)',
        policyName: p.name,
        policyId: p.id,
        secondaryText: foundSynced?.email || p.name,
        email: foundSynced?.email,
        department: foundSynced?.department,
      });
    });
  }

  // Filter AD groups that have an assigned policy
  const adGroupPolicies = policies.filter(
    (p: any) => p && p.subjectType === 'ad_group' && (p.subjectId || (Array.isArray(p.subjectIds) && p.subjectIds.length > 0)) && p.id !== 'policy-guest'
  );

  // Build lookup of authorized AD group keys -> policy metadata (sorted by highest priority first)
  const authorizedGroupEntries: Array<{ policy: any; keys: Set<string>; memberIdents: Set<string> }> = [];
  const sortedAdGroupPolicies = [...adGroupPolicies].sort((a: any, b: any) => (b.priority || 0) - (a.priority || 0));
  for (const p of sortedAdGroupPolicies) {
    const keys = new Set<string>();
    const memberIdents = new Set<string>();
    const policySubjects: string[] = [
      p.subjectId,
      p.subjectName,
      ...(Array.isArray(p.subjectIds) ? p.subjectIds : []),
      ...(Array.isArray(p.subjectNames) ? p.subjectNames : []),
    ].filter(Boolean);
    for (const s of policySubjects) {
      for (const k of extractAdGroupKeys(String(s))) keys.add(k);
    }
    for (const ag of syncedGroups) {
      const agKeys = [...extractAdGroupKeys(ag.dn), ...extractAdGroupKeys(ag.cn)];
      if (agKeys.some((k) => keys.has(k))) {
        agKeys.forEach((k) => keys.add(k));
        if (Array.isArray(ag.members)) {
          ag.members.forEach((m: any) => {
            const cleanM = String(m || '').trim().toLowerCase();
            if (cleanM) memberIdents.add(cleanM);
          });
        }
      }
    }
    if (keys.size > 0) {
      authorizedGroupEntries.push({ policy: p, keys, memberIdents });
    }
  }

  // 2b. Expand AD users belonging to any authorized AD Group OR who logged directly into the panel
  for (const au of syncedUsers) {
    if (!au || au.enabled === false) continue;
    const sam = String(au.samAccountName || au.email || au.dn || '').trim();
    if (!sam) continue;

    const userGroupKeys = new Set<string>();
    if (Array.isArray(au.groups)) {
      for (const g of au.groups) {
        for (const k of extractAdGroupKeys(String(g))) {
          userGroupKeys.add(k);
        }
      }
    }

    const userDnLower = String(au.dn || '').trim().toLowerCase();
    const samLower = sam.toLowerCase();
    const emailLower = String(au.email || '').trim().toLowerCase();

    const matchedEntry = authorizedGroupEntries.find(
      (entry) =>
        Array.from(userGroupKeys).some((gk) => entry.keys.has(gk)) ||
        (userDnLower && entry.memberIdents.has(userDnLower)) ||
        entry.memberIdents.has(samLower) ||
        (emailLower && entry.memberIdents.has(emailLower))
    );

    if (!matchedEntry && !au.loggedInViaPanel) continue;

    const samEsc = sam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rawDisplay = String(au.displayName || sam).trim();
    const cleanedDisplay = rawDisplay.replace(new RegExp(`(?:\\s*\\(${samEsc}\\))+$`, 'i'), '').trim();
    const displayName =
      cleanedDisplay && cleanedDisplay.toLowerCase() !== samLower
        ? `${cleanedDisplay} (${sam})`
        : sam;

    const matchedPolicy = matchedEntry?.policy;
    pushUniqueAdUser({
      id: samLower,
      rawId: au.dn || sam,
      name: sam,
      displayName,
      type: 'ad_user',
      role: matchedPolicy?.name || au.title || 'Active Directory User',
      badge: matchedPolicy ? 'AD Group Member' : 'AD User (Panel Login)',
      badge_fa: matchedPolicy ? 'عضو گروه اکتیو دایرکتوری' : 'کاربر لاگین‌شده اکتیو دایرکتوری',
      policyName: matchedPolicy?.name || 'AD Authenticated',
      policyId: matchedPolicy?.id,
      secondaryText: au.email || (Array.isArray(au.groups) && au.groups.length > 0 ? au.groups.slice(0, 2).join(', ') : 'Active Directory'),
      email: au.email,
      department: au.department,
    });
  }

  const adGroups: AuthorizedMapSubject[] = adGroupPolicies.map((p: any) => {
    const rawSubject = (p.subjectId || '').trim();
    const cleanSubject = rawSubject.toLowerCase();
    const foundSynced = syncedGroups.find(
      (g) => g.dn?.toLowerCase() === cleanSubject || g.cn?.toLowerCase() === cleanSubject
    );

    const groupCn = foundSynced?.cn || (p.subjectName
      ? p.subjectName.replace(/\s*\(Active Directory\)\s*$/, '').trim()
      : rawSubject.includes('CN=')
      ? rawSubject.match(/CN=([^,]+)/i)?.[1] || rawSubject
      : rawSubject);

    return {
      id: groupCn.toLowerCase(),
      rawId: rawSubject,
      name: groupCn,
      displayName: foundSynced?.cn ? `${foundSynced.cn} (Active Directory)` : p.subjectName || `${groupCn} (AD Group)`,
      type: 'ad_group',
      role: p.name,
      badge: 'AD Group (Policy)',
      badge_fa: 'گروه اکتیو دایرکتوری (دارای پالیسی)',
      policyName: p.name,
      policyId: p.id,
      secondaryText: p.name,
      memberCount: Array.isArray(foundSynced?.members) ? foundSynced.members.length : undefined,
    };
  });

  // 3. Local User Groups
  const rawLocalGroups = await getUserGroups();
  const localGroups: AuthorizedMapSubject[] = rawLocalGroups.map((g) => ({
    id: (g.name || g.id).toLowerCase(),
    rawId: g.id,
    name: g.name,
    displayName: `${g.name} (Local Group)`,
    type: 'local_group',
    role: g.name,
    badge: 'Local Group',
    badge_fa: 'گروه محلی',
    policyName: g.name,
    secondaryText: g.description || 'Local Group',
    memberCount: Array.isArray(g.memberUserIds || g.member_user_ids)
      ? (g.memberUserIds || g.member_user_ids).length
      : 0,
  }));

  // Combine and deduplicate
  const seenIds = new Set<string>();
  const subjects: AuthorizedMapSubject[] = [];

  for (const item of [...localUsers, ...adUsers, ...adGroups, ...localGroups]) {
    const key = `${item.type}:${item.id}`;
    if (!seenIds.has(key)) {
      seenIds.add(key);
      subjects.push(item);
    }
  }

  return {
    success: true,
    subjects,
    categories: {
      localUsers,
      adUsers,
      adGroups,
      localGroups,
    },
    count: subjects.length,
  };
}

/**
 * Upserts a verified Active Directory user who logged into the panel into adConfig.syncedUsers
 * so they remain immediately discoverable in Team Chat, Notifications, and RBAC pickers
 * even when membership comes via an AD security group or live LDAP authentication.
 */
export async function recordAuthenticatedAdUser(profile: {
  dn?: string;
  samAccountName?: string;
  displayName?: string;
  email?: string;
  department?: string;
  title?: string;
  groups?: string[];
}): Promise<void> {
  const sam = String(profile?.samAccountName || '').trim();
  if (!sam) return;
  const samLower = sam.toLowerCase();
  const dnLower = String(profile?.dn || '').trim().toLowerCase();
  const emailLower = String(profile?.email || '').trim().toLowerCase();

  const adConfig = await getActiveDirectoryConfig();
  const syncedUsers: any[] = Array.isArray(adConfig?.syncedUsers) ? [...adConfig.syncedUsers] : [];

  const idx = syncedUsers.findIndex(
    (u) =>
      u &&
      ((u.samAccountName || '').toLowerCase() === samLower ||
        (dnLower && (u.dn || '').toLowerCase() === dnLower) ||
        (emailLower && (u.email || '').toLowerCase() === emailLower))
  );

  const incomingGroups = Array.isArray(profile.groups)
    ? profile.groups.map((g) => String(g || '').trim()).filter(Boolean)
    : [];

  if (idx !== -1) {
    const existing = syncedUsers[idx];
    const mergedGroups = Array.from(
      new Set([...(Array.isArray(existing.groups) ? existing.groups : []), ...incomingGroups])
    );
    const nextDisplayName =
      profile.displayName && profile.displayName.toLowerCase() !== samLower
        ? profile.displayName
        : existing.displayName || sam;
    const nextEmail = profile.email || existing.email || '';
    const nextDn = profile.dn || existing.dn || '';
    const alreadySame =
      existing.loggedInViaPanel === true &&
      existing.displayName === nextDisplayName &&
      existing.email === nextEmail &&
      existing.dn === nextDn &&
      existing.enabled !== false &&
      mergedGroups.length === (Array.isArray(existing.groups) ? existing.groups.length : 0);

    if (alreadySame) return;

    syncedUsers[idx] = {
      ...existing,
      dn: nextDn,
      samAccountName: existing.samAccountName || sam,
      displayName: nextDisplayName,
      email: nextEmail,
      department: profile.department || existing.department || '',
      title: profile.title || existing.title || '',
      groups: mergedGroups,
      enabled: true,
      loggedInViaPanel: true,
      lastLoginAt: new Date().toISOString(),
    };
  } else {
    syncedUsers.push({
      dn: profile.dn || '',
      samAccountName: sam,
      displayName: profile.displayName || sam,
      email: profile.email || '',
      department: profile.department || '',
      title: profile.title || '',
      groups: incomingGroups,
      enabled: true,
      loggedInViaPanel: true,
      lastLoginAt: new Date().toISOString(),
    });
  }

  await saveActiveDirectoryConfig({
    ...adConfig,
    syncedUsers,
  });
}

/**
 * Compute the authentic, database-authoritative effective access policy for a user
 * based on PostgreSQL access_policies, user_groups, and role assignments.
 */
export async function getEffectivePolicyForUser(userOrId: any): Promise<any> {
  let user = userOrId;
  if (typeof userOrId === 'string') {
    user = (await findUserById(userOrId)) || (await findUserByUsername(userOrId));
  }

  if (!user) {
    return {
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
      targetServerIds: [],
      allowedDeviceIds: [],
      allowedServerIds: [],
      allowedContractIds: [],
      allowedLicenseIds: [],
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
      canViewContracts: false,
      canViewLicenses: false,
      targetContractScope: 'all',
      targetContractIds: [],
      canAddContracts: false,
      canEditContracts: false,
      canDeleteContracts: false,
      canDeleteContractAttachments: false,
      targetLicenseScope: 'all',
      targetLicenseIds: [],
      canAddLicenses: false,
      canEditLicenses: false,
      canDeleteLicenses: false,
      canDeleteLicenseAttachments: false,
      canViewSslCertificates: false,
      canManageSslCertificates: false,
      targetSslScope: 'all',
      targetSslIds: [],
      canAddSslCertificates: false,
      canEditSslCertificates: false,
      canDeleteSslCertificates: false,
      canCheckSslCertificates: false,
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
      canCheckUpdate: false,
      canPerformUpdate: false,
      canBulkConfigureDevices: false,
      canBulkConfigureServers: false,
      canManageNavigationGovernance: false,
      terminalAccess: 'none',
      canToggleAdminStatus: false,
      canChangeVlan: false,
      canEditDescription: false,
      canTogglePortSecurity: false,
      canWriteMemory: false,
      canManageDevices: false,
      canApplyTemplates: false,
      canBatchOperate: false,
      canExportBackup: false,
      canImportBackup: false,
      canExportSchematic: false,
      canViewSessionRecordings: false,
      canPlaybackSessionRecordings: false,
      canDownloadSessionRecordings: false,
      canDeleteSessionRecordings: false,
      canManageSessionRecordingLegalHold: false,
      canManageSessionRecordingSettings: false,
      defaultServerApprovalRules: {},
      perServerApprovalRules: {},
      defaultDeviceApprovalRules: {},
      perDeviceApprovalRules: {},
      approvalWorkflowStages: [],
    };
  }

  const initialUsername = (user.username || '').trim().toLowerCase();
  const initialId = (user.id || user.userId || '').trim();
  let hydratedUser = user;
  if ((!user.id && user.userId) || (user.groupIds === undefined && user.group_ids === undefined)) {
    try {
      const dbUser =
        (initialId ? await findUserById(initialId) : null) ||
        (initialUsername ? await findUserByUsername(initialUsername) : null);
      if (dbUser) {
        hydratedUser = {
          ...user,
          ...dbUser,
          groups: Array.isArray(user.groups) && user.groups.length > 0 ? user.groups : dbUser.groups,
        };
      }
    } catch {}
  }

  const cleanUsername = (hydratedUser.username || '').trim().toLowerCase();
  const samAccount = cleanUsername.includes('@')
    ? cleanUsername.split('@')[0]
    : cleanUsername.includes('\\')
    ? cleanUsername.split('\\')[1]
    : cleanUsername;
  const userId = (hydratedUser.id || hydratedUser.userId || '').trim();
  const roleName = (hydratedUser.role || '').trim().toLowerCase();
  const isSuperAdmin = cleanUsername === 'admin' || samAccount === 'admin' || roleName.includes('super admin') || roleName.includes('administrator');

  // Load policies and user groups concurrently from PostgreSQL (or cached fallback store)
  const [policies, userGroups] = await Promise.all([
    getAccessPolicies(),
    getUserGroups(),
  ]);

  const matchingPolicies: any[] = [];
  const rawGroupIds: string[] = Array.isArray(hydratedUser.groupIds)
    ? hydratedUser.groupIds
    : Array.isArray(hydratedUser.group_ids)
    ? hydratedUser.group_ids
    : safeParseJsonValue<string[]>(hydratedUser.group_ids, []);

  const rawAdGroups: string[] = Array.isArray(hydratedUser.groups)
    ? hydratedUser.groups
    : [];

  const combinedGroupList = [...rawGroupIds, ...rawAdGroups];
  const userGroupSet = new Set(combinedGroupList.map((g) => (g || '').toLowerCase()));

  for (const p of policies) {
    // Collect all candidate subject IDs for this policy (supports multi-selection)
    const policySubjectIds: string[] = [p.subjectId, ...(Array.isArray(p.subjectIds) ? p.subjectIds : [])]
      .filter((s) => s && typeof s === 'string' && s.trim() !== '');

    // 1. Direct user match by subjectId / subjectIds (supports username, samAccountName, email, DN, or ID)
    if (p.subjectType === 'local_user' || p.subjectType === 'ad_user') {
      const policyUserCandidates = [
        ...policySubjectIds,
        p.subjectName,
        ...(Array.isArray(p.subjectNames) ? p.subjectNames : []),
      ].filter((s) => s && typeof s === 'string' && s.trim() !== '');
      const isDirectUserMatch = policyUserCandidates.some((sId) => {
        const sSub = sId.toLowerCase();
        return (
          (userId && sId === userId) ||
          sSub === cleanUsername ||
          sSub === samAccount ||
          cleanUsername === sSub ||
          (hydratedUser.email && sSub === hydratedUser.email.toLowerCase()) ||
          (hydratedUser.dn && sSub === hydratedUser.dn.toLowerCase())
        );
      });

      if (isDirectUserMatch) {
        matchingPolicies.push(p);
        continue;
      }
    }

    // 2. Direct user group match (supports local group IDs and AD group DN / CN)
    if (p.subjectType === 'local_group' || p.subjectType === 'ad_group') {
      const pSubName = (p.subjectName || '').toLowerCase();
      const policySubjectNames: string[] = [pSubName, ...(Array.isArray(p.subjectNames) ? p.subjectNames.map((n: string) => (n || '').toLowerCase()) : [])];

      // Check if user has any of these groups by ID, DN, or CN
      const matchesGroup = policySubjectIds.some((sId) => {
        const sSub = sId.toLowerCase();
        return (
          userGroupSet.has(sSub) ||
          policySubjectNames.some((n) => n && userGroupSet.has(n)) ||
          combinedGroupList.some((g) => {
            const gLower = (g || '').toLowerCase();
            return (
              sSub === gLower ||
              sSub.includes(`cn=${gLower},`) ||
              sSub.endsWith(`cn=${gLower}`) ||
              policySubjectNames.some((n) => n && (n === gLower || n.includes(gLower)))
            );
          })
        );
      });

      if (matchesGroup) {
        matchingPolicies.push(p);
        continue;
      }

      // Check membership in userGroups
      const matchingGroup = userGroups.find((g: any) =>
        policySubjectIds.includes(g.id) ||
        policySubjectNames.some((n) => g.name && g.name.toLowerCase() === n)
      );
      if (matchingGroup) {
        const members: string[] = Array.isArray(matchingGroup.memberUserIds)
          ? matchingGroup.memberUserIds
          : Array.isArray(matchingGroup.member_user_ids)
          ? matchingGroup.member_user_ids
          : typeof matchingGroup.member_user_ids === 'string'
          ? JSON.parse(matchingGroup.member_user_ids || '[]')
          : [];
        const lowerMembers = members.map((m) => (m || '').toLowerCase());
        if (
          lowerMembers.includes(userId.toLowerCase()) ||
          lowerMembers.includes(cleanUsername) ||
          lowerMembers.includes(samAccount)
        ) {
          matchingPolicies.push(p);
          continue;
        }
      }
    }

    // 3. Match by user role name if policy subjectName or id matches role
    if (
      roleName &&
      (
        (p.name && p.name.toLowerCase().includes(roleName)) ||
        (p.subjectName && p.subjectName.toLowerCase().includes(roleName)) ||
        (p.id && p.id.toLowerCase().includes(roleName))
      )
    ) {
      matchingPolicies.push(p);
      continue;
    }
  }

  // Helper to calculate database-authoritative allowed device and server IDs
  const enrichWithScope = async (pol: any) => {
    if (!pol) return pol;
    let allowedDeviceIds: string[] | null = null;
    let allowedServerIds: string[] | null = null;
    let allowedContractIds: string[] | null = null;
    let allowedLicenseIds: string[] | null = null;

    if (isSuperAdmin || pol.id === 'policy-super-admin') {
      allowedDeviceIds = null;
      allowedServerIds = null;
      allowedContractIds = null;
      allowedLicenseIds = null;
    } else {
      // 1. Device Scope
      if (pol.targetScope === 'all') {
        allowedDeviceIds = null;
      } else if (pol.targetScope === 'groups') {
        const allDeviceGroups = await getDeviceGroups();
        const targetGroupSet = new Set(
          (pol.targetGroupIds || []).map((id: string) => (id || '').trim().toLowerCase())
        );
        const devSet = new Set<string>();
        for (const g of allDeviceGroups) {
          const gid = (g.id || '').trim().toLowerCase();
          const gname = (g.name || '').trim().toLowerCase();
          if (targetGroupSet.has(gid) || targetGroupSet.has(gname)) {
            const dIds: string[] = Array.isArray(g.deviceIds)
              ? g.deviceIds
              : Array.isArray(g.device_ids)
              ? g.device_ids
              : [];
            dIds.forEach((d) => devSet.add(d));
          }
        }
        allowedDeviceIds = Array.from(devSet);
      } else if (pol.targetScope === 'specific') {
        allowedDeviceIds = Array.isArray(pol.targetDeviceIds) && pol.targetDeviceIds.length > 0
          ? pol.targetDeviceIds
          : (Array.isArray(pol.allowedDeviceIds) ? pol.allowedDeviceIds : []);
      } else {
        allowedDeviceIds = [];
      }

      // 2. Server Fleet Scope
      if (
        pol.targetServerScope === 'specific' ||
        (Array.isArray(pol.targetServerIds) && pol.targetServerIds.length > 0 && pol.targetServerScope !== 'all')
      ) {
        allowedServerIds = Array.isArray(pol.targetServerIds) ? pol.targetServerIds : [];
      } else if (pol.targetServerScope === 'all') {
        allowedServerIds = null;
      } else if (pol.targetScope === 'all') {
        allowedServerIds = null;
      } else if (pol.targetScope === 'groups') {
        const allDeviceGroups = await getDeviceGroups();
        const targetGroupSet = new Set(
          (pol.targetGroupIds || []).map((id: string) => (id || '').trim().toLowerCase())
        );
        const srvSet = new Set<string>();
        for (const g of allDeviceGroups) {
          const gid = (g.id || '').trim().toLowerCase();
          const gname = (g.name || '').trim().toLowerCase();
          if (targetGroupSet.has(gid) || targetGroupSet.has(gname)) {
            const sIds: string[] = Array.isArray(g.serverIds)
              ? g.serverIds
              : Array.isArray(g.server_ids)
              ? g.server_ids
              : [];
            sIds.forEach((s) => srvSet.add(s));
          }
        }
        allowedServerIds = Array.from(srvSet);
      } else if (pol.targetScope === 'specific') {
        allowedServerIds = Array.isArray(pol.targetServerIds) && pol.targetServerIds.length > 0
          ? pol.targetServerIds
          : (Array.isArray(pol.allowedServerIds) ? pol.allowedServerIds : []);
      } else {
        allowedServerIds = [];
      }

      // 3. Contract Scope
      if (pol.targetContractScope === 'specific') {
        allowedContractIds = Array.isArray(pol.targetContractIds) ? pol.targetContractIds : [];
      } else {
        allowedContractIds = null;
      }

      // 4. License Scope
      if (pol.targetLicenseScope === 'specific') {
        allowedLicenseIds = Array.isArray(pol.targetLicenseIds) ? pol.targetLicenseIds : [];
      } else {
        allowedLicenseIds = null;
      }
    }

    return {
      ...pol,
      allowedDeviceIds,
      allowedServerIds,
      allowedContractIds,
      allowedLicenseIds,
      defaultServerApprovalRules: pol.defaultServerApprovalRules || {},
      perServerApprovalRules: pol.perServerApprovalRules || {},
      defaultDeviceApprovalRules: pol.defaultDeviceApprovalRules || {},
      perDeviceApprovalRules: pol.perDeviceApprovalRules || {},
      approvalWorkflowStages: Array.isArray(pol.approvalWorkflowStages) ? pol.approvalWorkflowStages : [],
      targetHelpdeskIpScope: pol.targetHelpdeskIpScope === 'selected' ? 'selected' : 'all',
      allowedHelpdeskIps: Array.isArray(pol.allowedHelpdeskIps) ? pol.allowedHelpdeskIps : [],
      blockedHelpdeskIps: Array.isArray(pol.blockedHelpdeskIps) ? pol.blockedHelpdeskIps : [],
      targetHelpdeskAdScope: pol.targetHelpdeskAdScope === 'selected' ? 'selected' : 'all',
      allowedHelpdeskAdGroups: Array.isArray(pol.allowedHelpdeskAdGroups) ? pol.allowedHelpdeskAdGroups : [],
      allowedHelpdeskAdUsers: Array.isArray(pol.allowedHelpdeskAdUsers) ? pol.allowedHelpdeskAdUsers : [],
      blockedHelpdeskAdUsers: Array.isArray(pol.blockedHelpdeskAdUsers) ? pol.blockedHelpdeskAdUsers : [],
      blockedHelpdeskAdGroups: Array.isArray(pol.blockedHelpdeskAdGroups) ? pol.blockedHelpdeskAdGroups : [],
      blockedHelpdeskLocalUsers: Array.isArray(pol.blockedHelpdeskLocalUsers) ? pol.blockedHelpdeskLocalUsers : [],
    };
  };

  // If specific matching policies found, highest priority wins
  if (matchingPolicies.length > 0) {
    matchingPolicies.sort((a, b) => (b.priority || 0) - (a.priority || 0));
    return await enrichWithScope(matchingPolicies[0]);
  }

  // Super Administrator fallback
  if (isSuperAdmin) {
    const adminPolicy = policies.find((p) => p.id === 'policy-super-admin' || p.id === 'policy-full');
    if (adminPolicy) return await enrichWithScope(adminPolicy);
    return await enrichWithScope({
      id: 'policy-super-admin',
      name: 'Super Administrator',
      description: 'Full unconstrained access',
      priority: 100,
      subjectType: 'local_user',
      subjectId: 'admin',
      subjectName: 'Super Admin',
      targetScope: 'all',
      targetServerScope: 'all',
      targetGroupIds: [],
      targetDeviceIds: [],
      targetServerIds: [],
      canViewHomeDashboard: true,
      canViewDashboard: true,
      canViewTopology: true,
      canViewDevices: true,
      canViewPorts: true,
      canViewScanner: true,
      canViewTemplates: true,
      canViewSettings: true,
      canViewServers: true,
      canAddServer: true,
      canAddDevice: true,
      canViewLogs: true,
      canCheckUpdate: true,
      canPerformUpdate: true,
      canBulkConfigureDevices: true,
      canBulkConfigureServers: true,
      canManageNavigationGovernance: true,
      canViewContracts: true,
      canViewLicenses: true,
      canViewCommunications: true,
      canSendCommunications: true,
      canSendAnnouncements: true,
      canApproveActions: true,
      targetContractScope: 'all',
      targetContractIds: [],
      canAddContracts: true,
      canEditContracts: true,
      canDeleteContracts: true,
      canDeleteContractAttachments: true,
      targetLicenseScope: 'all',
      targetLicenseIds: [],
      canAddLicenses: true,
      canEditLicenses: true,
      canDeleteLicenses: true,
      canDeleteLicenseAttachments: true,
      canViewSslCertificates: true,
      canManageSslCertificates: true,
      targetSslScope: 'all',
      targetSslIds: [],
      canAddSslCertificates: true,
      canEditSslCertificates: true,
      canDeleteSslCertificates: true,
      canCheckSslCertificates: true,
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
      terminalAccess: 'full',
      canToggleAdminStatus: true,
      canChangeVlan: true,
      canEditDescription: true,
      canTogglePortSecurity: true,
      canWriteMemory: true,
      canManageDevices: true,
      canApplyTemplates: true,
      canBatchOperate: true,
      canExportBackup: true,
      canImportBackup: true,
      canExportSchematic: true,
      defaultServerPermissions: {
        terminal: true,
        file_explorer: true,
        server_management: true,
        web_management: true,
        database_management: true,
        power_control: true,
        edit_properties: true,
        delete_server: true,
        export_servers: true,
        import_servers: true,
        add_server: true,
        session_recordings: true,
      },
      canViewSessionRecordings: true,
      canPlaybackSessionRecordings: true,
      canDownloadSessionRecordings: true,
      canDeleteSessionRecordings: true,
      canManageSessionRecordingLegalHold: true,
      canManageSessionRecordingSettings: true,
      perServerPermissions: {},
      defaultDevicePermissions: {
        web_configs: true,
        terminal: true,
        apply_template: true,
        device_note: true,
        edit_properties: true,
        ping_keepalive: true,
        inspect_ports: true,
        write_memory: true,
        delete_device: true,
        add_device: true,
        port_power: true,
        port_mode: true,
        port_vlan: true,
        port_security: true,
        port_description: true,
        port_bridge: true,
        port_speed: true,
        port_cable_test: true,
      },
      perDevicePermissions: {},
      defaultServerApprovalRules: {},
      perServerApprovalRules: {},
      defaultDeviceApprovalRules: {},
      perDeviceApprovalRules: {},
      approvalWorkflowStages: [],
    });
  }

  // Check if role is Helpdesk or Operator
  if (roleName.includes('helpdesk')) {
    const hdPolicy = policies.find((p) => p.id === 'policy-helpdesk');
    if (hdPolicy) return await enrichWithScope(hdPolicy);
  }
  if (roleName.includes('noc') || roleName.includes('operator') || roleName.includes('monitoring')) {
    const nocPolicy = policies.find((p) => p.id === 'policy-noc-observer');
    if (nocPolicy) return await enrichWithScope(nocPolicy);
  }

  // Default non-admin restricted fallback
  return await enrichWithScope({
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
    targetServerIds: [],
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
    canBulkConfigureDevices: false,
    canBulkConfigureServers: false,
    canManageNavigationGovernance: false,
    canViewContracts: false,
    canViewLicenses: false,
    targetContractScope: 'all',
    targetContractIds: [],
    canAddContracts: false,
    canEditContracts: false,
    canDeleteContracts: false,
    canDeleteContractAttachments: false,
    targetLicenseScope: 'all',
    targetLicenseIds: [],
    canAddLicenses: false,
    canEditLicenses: false,
    canDeleteLicenses: false,
    canDeleteLicenseAttachments: false,
    canViewSslCertificates: false,
    canManageSslCertificates: false,
    targetSslScope: 'all',
    targetSslIds: [],
    canAddSslCertificates: false,
    canEditSslCertificates: false,
    canDeleteSslCertificates: false,
    canCheckSslCertificates: false,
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
    terminalAccess: 'none',
    canToggleAdminStatus: false,
    canChangeVlan: false,
    canEditDescription: false,
    canTogglePortSecurity: false,
    canWriteMemory: false,
    canManageDevices: false,
    canApplyTemplates: false,
    canBatchOperate: false,
    canExportBackup: false,
    canImportBackup: false,
    defaultServerPermissions: {
      terminal: false,
      file_explorer: false,
      server_management: false,
      web_management: false,
      database_management: false,
      power_control: false,
      edit_properties: false,
      delete_server: false,
      session_recordings: false,
    },
    canViewSessionRecordings: false,
    canPlaybackSessionRecordings: false,
    canDownloadSessionRecordings: false,
    canDeleteSessionRecordings: false,
    canManageSessionRecordingLegalHold: false,
    canManageSessionRecordingSettings: false,
    perServerPermissions: {},
    defaultDevicePermissions: {
      web_configs: false,
      terminal: false,
      apply_template: false,
      device_note: false,
      edit_properties: false,
      ping_keepalive: false,
      inspect_ports: false,
      write_memory: false,
      delete_device: false,
      port_power: false,
      port_mode: false,
      port_vlan: false,
      port_security: false,
      port_description: false,
      port_bridge: false,
      port_speed: false,
      port_cable_test: false,
    },
    perDevicePermissions: {},
    defaultServerApprovalRules: {},
    perServerApprovalRules: {},
    defaultDeviceApprovalRules: {},
    perDeviceApprovalRules: {},
    approvalWorkflowStages: [],
  });
}

/**
 * Universally evaluates whether a user is permitted to use Bulk Device Configuration.
 */
export function isBulkConfigPermitted(policy: any | null | undefined): boolean {
  if (!policy) return false;
  if (policy.id === 'policy-super-admin' || (policy.priority || 0) >= 100) return true;
  return Boolean(policy.canBulkConfigureDevices);
}

/**
 * Universally evaluates whether a user is permitted to use Bulk Server Configuration.
 */
export function isBulkServerConfigPermitted(policy: any | null | undefined): boolean {
  if (!policy) return false;
  if (policy.id === 'policy-super-admin' || (policy.priority || 0) >= 100) return true;
  return Boolean(policy.canBulkConfigureServers);
}

/**
 * Universally evaluates whether a user is permitted to manage Navigation & Views Access Governance.
 */
export function isNavigationGovernancePermitted(policy: any | null | undefined): boolean {
  if (!policy) return false;
  if (policy.id === 'policy-super-admin' || (policy.priority || 0) >= 100) return true;
  return Boolean(policy.canManageNavigationGovernance);
}

export type ServerActionDecision = 'allow' | 'require_approval' | 'deny';

function normalizeActionDecision(val: any): ServerActionDecision | null {
  if (val === 'allow' || val === 'require_approval' || val === 'deny') return val;
  if (val === true) return 'allow';
  if (val === false) return 'deny';
  return null;
}

/**
 * Tri-state policy evaluator for Server actions ('allow' | 'require_approval' | 'deny').
 * Resolution order:
 * 1. Scope Gates (canViewServers, allowedServerIds, targetServerIds)
 * 2. Per-Server Approval Rule -> Per-Server Boolean Override
 * 3. Default Server Approval Rule -> Default Server Boolean Permission
 * 4. Super Admin Fallback -> Safe Backward-Compatible Flag Fallback
 */
export function evaluateServerActionDecision(
  policy: any | null | undefined,
  serverId: string,
  action: string
): ServerActionDecision {
  if (!policy) return 'allow';

  if (policy.canViewServers === false) {
    return 'deny';
  }

  if (action === 'add_server') {
    const rule = normalizeActionDecision(policy.defaultServerApprovalRules?.add_server);
    if (rule) return rule;
    if (policy.defaultServerPermissions?.add_server !== undefined) {
      return policy.defaultServerPermissions.add_server ? 'allow' : 'deny';
    }
    if (policy.canAddServer !== undefined) {
      return policy.canAddServer ? 'allow' : 'deny';
    }
    return policy.canManageDevices !== false ? 'allow' : 'deny';
  }

  if (Array.isArray(policy.allowedServerIds) && serverId && !policy.allowedServerIds.includes(serverId)) {
    return 'deny';
  }
  if (policy.targetScope === 'specific' && Array.isArray(policy.targetServerIds) && serverId && !policy.targetServerIds.includes(serverId)) {
    return 'deny';
  }

  if (serverId && policy.perServerApprovalRules && typeof policy.perServerApprovalRules === 'object') {
    const serverRuleOverrides = policy.perServerApprovalRules[serverId];
    if (serverRuleOverrides && typeof serverRuleOverrides === 'object') {
      const rule = normalizeActionDecision(serverRuleOverrides[action]);
      if (rule) return rule;
    }
  }
  if (serverId && policy.perServerPermissions && typeof policy.perServerPermissions === 'object') {
    const serverOverrides = policy.perServerPermissions[serverId];
    if (serverOverrides && typeof serverOverrides === 'object') {
      if (typeof serverOverrides[action] === 'boolean') {
        return serverOverrides[action] ? 'allow' : 'deny';
      }
    }
  }

  if (policy.defaultServerApprovalRules && typeof policy.defaultServerApprovalRules === 'object') {
    const rule = normalizeActionDecision(policy.defaultServerApprovalRules[action]);
    if (rule) return rule;
  }
  if (policy.defaultServerPermissions && typeof policy.defaultServerPermissions === 'object') {
    if (typeof policy.defaultServerPermissions[action] === 'boolean') {
      return policy.defaultServerPermissions[action] ? 'allow' : 'deny';
    }
  }

  const isSuperAdmin =
    policy.id === 'policy-super-admin' ||
    (policy.targetScope === 'all' && (policy.priority || 0) >= 100);
  if (isSuperAdmin) {
    return 'allow';
  }

  if (action === 'export_servers') {
    if (policy.canExportServers === false) return 'deny';
    return Boolean(policy.canExportServers || policy.canManageDevices || isSuperAdmin) ? 'allow' : 'deny';
  }
  if (action === 'import_servers') {
    if (policy.canImportServers === false) return 'deny';
    return Boolean(policy.canImportServers || policy.canManageDevices || isSuperAdmin) ? 'allow' : 'deny';
  }
  if (action === 'session_recordings') {
    if (policy.canViewSessionRecordings === false) return 'deny';
    if (policy.canViewSessionRecordings === true) return 'allow';
    return 'deny';
  }

  if (
    action === 'delete_server' ||
    action === 'power_control' ||
    action === 'terminal' ||
    action === 'edit_properties'
  ) {
    return 'deny';
  }

  return 'allow';
}

export function doesServerActionRequireApproval(
  policy: any | null | undefined,
  serverId: string,
  action: string
): boolean {
  return evaluateServerActionDecision(policy, serverId, action) === 'require_approval';
}

/**
 * Universally evaluates whether a specific server action is permitted
 * (returns true for both 'allow' and 'require_approval').
 */
export function isServerActionPermitted(
  policy: any | null | undefined,
  serverId: string,
  action: string
): boolean {
  return evaluateServerActionDecision(policy, serverId, action) !== 'deny';
}

/**
 * Tri-state policy evaluator for Network Equipment actions ('allow' | 'require_approval' | 'deny').
 * Resolution order:
 * 1. Scope Gates (canViewDevices, allowedDeviceIds, targetDeviceIds)
 * 2. Per-Device Approval Rule -> Per-Device Boolean Override
 * 3. Default Device Approval Rule -> Default Device Boolean Permission
 * 4. Super Admin Fallback -> Safe Backward-Compatible Flag Fallback
 */
export function evaluateDeviceActionDecision(
  policy: any | null | undefined,
  deviceId: string,
  action: string
): ServerActionDecision {
  if (!policy) return 'allow';

  if (policy.canViewDevices === false) {
    return 'deny';
  }

  if (action === 'add_device') {
    const rule = normalizeActionDecision(policy.defaultDeviceApprovalRules?.add_device);
    if (rule) return rule;
    if (policy.canAddDevice !== undefined) {
      return policy.canAddDevice ? 'allow' : 'deny';
    }
    if (policy.defaultDevicePermissions?.add_device !== undefined) {
      return policy.defaultDevicePermissions.add_device ? 'allow' : 'deny';
    }
    return policy.canManageDevices !== false && Boolean(policy.canManageDevices) ? 'allow' : 'deny';
  }

  if (Array.isArray(policy.allowedDeviceIds) && deviceId && !policy.allowedDeviceIds.includes(deviceId)) {
    return 'deny';
  }
  if (policy.targetScope === 'specific' && Array.isArray(policy.targetDeviceIds) && deviceId && !policy.targetDeviceIds.includes(deviceId)) {
    return 'deny';
  }

  if (deviceId && policy.perDeviceApprovalRules && typeof policy.perDeviceApprovalRules === 'object') {
    const deviceRuleOverrides = policy.perDeviceApprovalRules[deviceId];
    if (deviceRuleOverrides && typeof deviceRuleOverrides === 'object') {
      const rule = normalizeActionDecision(deviceRuleOverrides[action]);
      if (rule) return rule;
    }
  }
  if (deviceId && policy.perDevicePermissions && typeof policy.perDevicePermissions === 'object') {
    const deviceOverrides = policy.perDevicePermissions[deviceId];
    if (deviceOverrides && typeof deviceOverrides === 'object') {
      if (typeof deviceOverrides[action] === 'boolean') {
        return deviceOverrides[action] ? 'allow' : 'deny';
      }
    }
  }

  if (policy.defaultDeviceApprovalRules && typeof policy.defaultDeviceApprovalRules === 'object') {
    const rule = normalizeActionDecision(policy.defaultDeviceApprovalRules[action]);
    if (rule) return rule;
  }
  if (policy.defaultDevicePermissions && typeof policy.defaultDevicePermissions === 'object') {
    if (typeof policy.defaultDevicePermissions[action] === 'boolean') {
      return policy.defaultDevicePermissions[action] ? 'allow' : 'deny';
    }
  }

  const isSuperAdmin =
    policy.id === 'policy-super-admin' ||
    (policy.targetScope === 'all' && (policy.priority || 0) >= 100);
  if (isSuperAdmin) {
    return 'allow';
  }

  const allowIf = (cond: boolean): ServerActionDecision => (cond ? 'allow' : 'deny');

  if (action === 'terminal') {
    return allowIf(policy.terminalAccess === 'full' || policy.terminalAccess === 'view_only');
  }
  if (action === 'apply_template') {
    return allowIf(Boolean(policy.canApplyTemplates));
  }
  if (action === 'write_memory') {
    return allowIf(Boolean(policy.canWriteMemory));
  }
  if (action === 'delete_device' || action === 'edit_properties') {
    return allowIf(Boolean(policy.canManageDevices));
  }
  if (action === 'export_devices') {
    if (policy.canExportDevices === false) return 'deny';
    return allowIf(Boolean(policy.canExportDevices || policy.canManageDevices || isSuperAdmin));
  }
  if (action === 'import_devices') {
    if (policy.canImportDevices === false) return 'deny';
    return allowIf(Boolean(policy.canImportDevices || policy.canManageDevices || isSuperAdmin));
  }

  if (action === 'port_power') {
    return allowIf(policy.canToggleAdminStatus !== false && policy.canMikrotikToggleInterface !== false);
  }
  if (action === 'port_mode') {
    return allowIf(policy.canToggleAdminStatus !== false && policy.canChangeVlan !== false);
  }
  if (action === 'port_vlan') {
    return allowIf(policy.canChangeVlan !== false && policy.canMikrotikBridgeVlan !== false);
  }
  if (action === 'port_security') {
    return allowIf(Boolean(policy.canTogglePortSecurity));
  }
  if (action === 'port_description') {
    return allowIf(policy.canEditDescription !== false && policy.canMikrotikComment !== false);
  }
  if (action === 'port_bridge') {
    return allowIf(policy.canMikrotikBridgeVlan !== false);
  }
  if (action === 'port_speed') {
    return allowIf(policy.canMikrotikToggleInterface !== false);
  }
  if (action === 'port_cable_test') {
    return allowIf(policy.canGenericDiagnostics !== false);
  }

  if (action === 'mikrotik_safe_mode') {
    return allowIf(policy.canMikrotikSafeMode !== false);
  }
  if (action === 'mikrotik_firewall') {
    return allowIf(policy.canMikrotikFirewall !== false);
  }
  if (action === 'mikrotik_backup') {
    return allowIf(policy.canMikrotikBackup !== false);
  }
  if (action === 'mikrotik_bridge_vlan') {
    return allowIf(policy.canMikrotikBridgeVlan !== false);
  }
  if (action === 'mikrotik_toggle_interface') {
    return allowIf(policy.canMikrotikToggleInterface !== false && policy.canToggleAdminStatus !== false);
  }
  if (action === 'mikrotik_vpn') {
    return allowIf(policy.canManageDevices !== false);
  }
  if (action === 'mikrotik_comment') {
    return allowIf(policy.canMikrotikComment !== false && policy.canEditDescription !== false);
  }
  if (action === 'mikrotik_ip_pool') {
    return allowIf(policy.canMikrotikIpPool !== false);
  }

  if (action === 'cisco_config_device') {
    return allowIf(Boolean(policy.canManageDevices || policy.canApplyTemplates || isSuperAdmin));
  }
  if (action === 'cisco_config_vty_ssh') {
    return allowIf(Boolean(policy.canManageDevices || isSuperAdmin));
  }
  if (action === 'cisco_config_ntp') {
    return allowIf(Boolean(policy.canManageDevices || policy.canApplyTemplates || isSuperAdmin));
  }
  if (action === 'cisco_config_snmp') {
    return allowIf(Boolean(policy.canManageDevices || isSuperAdmin));
  }
  if (action === 'cisco_config_users') {
    return allowIf(Boolean(policy.canManageDevices || isSuperAdmin));
  }
  if (action === 'cisco_config_stp') {
    return allowIf(Boolean(policy.canManageDevices || isSuperAdmin));
  }
  if (action === 'cisco_config_vtp') {
    return allowIf(Boolean(policy.canManageDevices || isSuperAdmin));
  }
  if (action === 'cisco_config_syslog') {
    return allowIf(Boolean(policy.canManageDevices || policy.canApplyTemplates || isSuperAdmin));
  }
  if (action === 'cisco_config_vlans') {
    return allowIf(policy.canChangeVlan !== false && Boolean(policy.canManageDevices || isSuperAdmin));
  }
  if (action === 'cisco_config_l2_security') {
    return allowIf(Boolean(policy.canTogglePortSecurity ?? policy.canManageDevices ?? isSuperAdmin));
  }
  if (action === 'cisco_config_write_memory') {
    return allowIf(Boolean(policy.canWriteMemory || isSuperAdmin));
  }

  return 'allow';
}

export function doesDeviceActionRequireApproval(
  policy: any | null | undefined,
  deviceId: string,
  action: string
): boolean {
  return evaluateDeviceActionDecision(policy, deviceId, action) === 'require_approval';
}

/**
 * Universally evaluates whether a specific network equipment action is permitted
 * (returns true for both 'allow' and 'require_approval').
 */
export function isDeviceActionPermitted(
  policy: any | null | undefined,
  deviceId: string,
  action: string
): boolean {
  return evaluateDeviceActionDecision(policy, deviceId, action) !== 'deny';
}

export interface ApprovalEligibleCandidateRecord {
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

/**
 * Resolves all local/AD users and groups and marks which ones hold approval authority
 * (either via an AccessPolicy with canApproveActions/Super Admin, or Super Admin role).
 */
export async function getApprovalEligibleCandidates(overridePolicies?: any[]): Promise<{
  success: boolean;
  users: ApprovalEligibleCandidateRecord[];
  groups: ApprovalEligibleCandidateRecord[];
}> {
  const [policies, localUsersList, rawLocalGroups, adConfig] = await Promise.all([
    Array.isArray(overridePolicies) ? Promise.resolve(overridePolicies) : getAccessPolicies(),
    getAllUsers(),
    getUserGroups(),
    getActiveDirectoryConfig(),
  ]);
  const activeLocalUsers = localUsersList.filter((u: any) => u && u.status !== 'disabled');
  const syncedUsers: any[] = Array.isArray(adConfig?.syncedUsers) ? adConfig.syncedUsers : [];
  const syncedGroups: any[] = Array.isArray(adConfig?.syncedGroups) ? adConfig.syncedGroups : [];

  const isPolicyApproverCapable = (p: any): boolean => {
    if (!p) return false;
    return (
      p.id === 'policy-super-admin' ||
      ((p.priority || 0) >= 100 && p.targetScope === 'all') ||
      Boolean(p.canApproveActions)
    );
  };

  const getGroupMemberList = (g: any): string[] => {
    if (!g) return [];
    if (Array.isArray(g.memberUserIds)) return g.memberUserIds;
    if (Array.isArray(g.member_user_ids)) return g.member_user_ids;
    if (typeof g.member_user_ids === 'string') {
      try {
        return JSON.parse(g.member_user_ids || '[]');
      } catch {
        return [];
      }
    }
    return [];
  };

  const findPoliciesForSubject = (
    subjectTypes: string[],
    keys: string[]
  ): any[] => {
    const keySet = new Set(keys.map((k) => (k || '').trim().toLowerCase()).filter(Boolean));
    return policies
      .filter((p: any) => {
        if (!p || !subjectTypes.includes(p.subjectType)) return false;
        const ids = [p.subjectId, ...(Array.isArray(p.subjectIds) ? p.subjectIds : [])]
          .map((s) => (s || '').trim().toLowerCase())
          .filter(Boolean);
        const names = [p.subjectName, ...(Array.isArray(p.subjectNames) ? p.subjectNames : [])]
          .map((s) => (s || '').trim().toLowerCase())
          .filter(Boolean);
        return ids.some((id) => keySet.has(id)) || names.some((n) => keySet.has(n));
      })
      .sort((a: any, b: any) => (b.priority || 0) - (a.priority || 0));
  };

  // 1. Groups (Local + Active Directory)
  const groups: ApprovalEligibleCandidateRecord[] = [];
  const seenGroupKeys = new Set<string>();

  for (const g of rawLocalGroups) {
    const gId = (g.id || '').trim();
    const gName = (g.name || gId).trim();
    const members = getGroupMemberList(g);
    const matched = findPoliciesForSubject(['local_group'], [gId, gName]);
    const topPolicy = matched[0];
    const hasAdminRole = gId === 'group-admin' || gName.toLowerCase().includes('super admin');
    const hasApprovalPrivilege = hasAdminRole || matched.some(isPolicyApproverCapable);
    const dedupeKey = `local_group:${gId.toLowerCase()}`;
    if (!seenGroupKeys.has(dedupeKey)) {
      seenGroupKeys.add(dedupeKey);
      groups.push({
        id: gId,
        rawId: gId,
        name: gName,
        displayName: gName,
        type: 'local_group',
        role: topPolicy?.name || g.description || 'Local Group',
        policyId: topPolicy?.id,
        policyName: topPolicy?.name,
        hasApprovalPrivilege,
        isSuperAdmin: hasAdminRole || topPolicy?.id === 'policy-super-admin',
        memberCount: members.length,
      });
    }
  }

  for (const ag of syncedGroups) {
    const rawId = (ag.dn || ag.cn || ag.id || '').trim();
    const cn = (ag.cn || rawId).trim();
    if (!rawId) continue;
    const matched = findPoliciesForSubject(['ad_group'], [rawId, cn, ag.dn || '', ag.cn || '']);
    const topPolicy = matched[0];
    const hasApprovalPrivilege = matched.some(isPolicyApproverCapable);
    const dedupeKey = `ad_group:${rawId.toLowerCase()}`;
    if (!seenGroupKeys.has(dedupeKey)) {
      seenGroupKeys.add(dedupeKey);
      groups.push({
        id: rawId,
        rawId,
        name: cn,
        displayName: `${cn} (Active Directory)`,
        type: 'ad_group',
        role: topPolicy?.name || 'Active Directory Group',
        policyId: topPolicy?.id,
        policyName: topPolicy?.name,
        hasApprovalPrivilege,
        isSuperAdmin: topPolicy?.id === 'policy-super-admin',
        memberCount: Array.isArray(ag.members) ? ag.members.length : undefined,
      });
    }
  }

  // Also include any ad_group referenced directly in policies even if AD sync cache is empty
  for (const p of policies.filter((item: any) => item?.subjectType === 'ad_group' && item?.subjectId)) {
    const rawIds: string[] = [p.subjectId, ...(Array.isArray(p.subjectIds) ? p.subjectIds : [])].filter(Boolean);
    rawIds.forEach((rawId, idx) => {
      const cleanRaw = String(rawId).trim();
      const dedupeKey = `ad_group:${cleanRaw.toLowerCase()}`;
      if (!cleanRaw || seenGroupKeys.has(dedupeKey)) return;
      seenGroupKeys.add(dedupeKey);
      const cnMatch = cleanRaw.match(/CN=([^,]+)/i);
      const label = (Array.isArray(p.subjectNames) && p.subjectNames[idx]) || (idx === 0 ? p.subjectName : '') || (cnMatch ? cnMatch[1] : cleanRaw);
      groups.push({
        id: cleanRaw,
        rawId: cleanRaw,
        name: label,
        displayName: label.includes('Active Directory') ? label : `${label} (Active Directory)`,
        type: 'ad_group',
        role: p.name,
        policyId: p.id,
        policyName: p.name,
        hasApprovalPrivilege: isPolicyApproverCapable(p),
        isSuperAdmin: p.id === 'policy-super-admin',
      });
    });
  }

  // 2. Users (Local + Active Directory)
  const users: ApprovalEligibleCandidateRecord[] = [];
  const seenUserKeys = new Set<string>();

  for (const u of activeLocalUsers) {
    const uId = (u.id || u.username || '').trim();
    const uName = (u.username || uId).trim();
    const cleanUser = uName.toLowerCase();
    const roleLower = (u.role || '').trim().toLowerCase();
    const isSuperAdmin =
      cleanUser === 'admin' ||
      roleLower.includes('super admin') ||
      roleLower.includes('administrator');

    // Collect local groups that contain this user
    const userGroupKeys: string[] = [];
    const rawUserGroupIds: string[] = Array.isArray(u.groupIds)
      ? u.groupIds
      : Array.isArray(u.group_ids)
      ? u.group_ids
      : [];
    userGroupKeys.push(...rawUserGroupIds);
    for (const lg of rawLocalGroups) {
      const members = getGroupMemberList(lg).map((m) => (m || '').toLowerCase());
      if (members.includes(uId.toLowerCase()) || members.includes(cleanUser)) {
        userGroupKeys.push(lg.id, lg.name);
      }
    }

    const directPolicies = findPoliciesForSubject(['local_user'], [uId, uName, u.email || '']);
    const groupPolicies = findPoliciesForSubject(['local_group'], userGroupKeys);
    const combinedPolicies = [...directPolicies, ...groupPolicies].sort(
      (a: any, b: any) => (b.priority || 0) - (a.priority || 0)
    );
    const effective = combinedPolicies[0];
    const hasApprovalPrivilege =
      isSuperAdmin ||
      (effective ? isPolicyApproverCapable(effective) : false) ||
      directPolicies.some(isPolicyApproverCapable);

    const dedupeKey = `local_user:${uId.toLowerCase()}`;
    if (!seenUserKeys.has(dedupeKey)) {
      seenUserKeys.add(dedupeKey);
      users.push({
        id: uId,
        rawId: uId,
        name: u.fullName ? `${u.fullName} (${uName})` : uName,
        username: uName,
        displayName: u.fullName ? `${u.fullName} (${uName})` : uName,
        type: 'local_user',
        role: u.role || effective?.name || 'Operator',
        policyId: effective?.id,
        policyName: effective?.name,
        hasApprovalPrivilege,
        isSuperAdmin,
        email: u.email,
      });
    }
  }

  for (const au of syncedUsers) {
    const uId = (au.samAccountName || au.dn || au.email || au.id || '').trim();
    if (!uId) continue;
    const adUserGroupKeys: string[] = Array.isArray(au.groups) ? au.groups : [];
    const directPolicies = findPoliciesForSubject(
      ['ad_user'],
      [uId, au.samAccountName || '', au.dn || '', au.email || '']
    );
    const groupPolicies = findPoliciesForSubject(['ad_group'], adUserGroupKeys);
    const combinedPolicies = [...directPolicies, ...groupPolicies].sort(
      (a: any, b: any) => (b.priority || 0) - (a.priority || 0)
    );
    const effective = combinedPolicies[0];
    const hasApprovalPrivilege = effective ? isPolicyApproverCapable(effective) : false;

    const dedupeKey = `ad_user:${uId.toLowerCase()}`;
    if (!seenUserKeys.has(dedupeKey)) {
      seenUserKeys.add(dedupeKey);
      users.push({
        id: uId,
        rawId: au.dn || uId,
        name: au.displayName || au.samAccountName || uId,
        username: au.samAccountName || uId,
        displayName: au.displayName
          ? `${au.displayName} (${au.samAccountName || uId})`
          : au.samAccountName || uId,
        type: 'ad_user',
        role: au.title || effective?.name || 'Active Directory User',
        policyId: effective?.id,
        policyName: effective?.name,
        hasApprovalPrivilege,
        isSuperAdmin: effective?.id === 'policy-super-admin',
        email: au.email,
      });
    }
  }

  // Also include ad_user policies not yet in syncedUsers
  for (const p of policies.filter((item: any) => item?.subjectType === 'ad_user' && item?.subjectId)) {
    const rawIds: string[] = [p.subjectId, ...(Array.isArray(p.subjectIds) ? p.subjectIds : [])].filter(Boolean);
    rawIds.forEach((rawId, idx) => {
      const cleanRaw = String(rawId).trim();
      const dedupeKey = `ad_user:${cleanRaw.toLowerCase()}`;
      if (!cleanRaw || seenUserKeys.has(dedupeKey)) return;
      seenUserKeys.add(dedupeKey);
      const label = (Array.isArray(p.subjectNames) && p.subjectNames[idx]) || (idx === 0 ? p.subjectName : '') || cleanRaw;
      users.push({
        id: cleanRaw,
        rawId: cleanRaw,
        name: label,
        username: cleanRaw,
        displayName: label,
        type: 'ad_user',
        role: p.name,
        policyId: p.id,
        policyName: p.name,
        hasApprovalPrivilege: isPolicyApproverCapable(p),
        isSuperAdmin: p.id === 'policy-super-admin',
      });
    });
  }

  return { success: true, users, groups };
}

function countPolicyRequireApprovalRulesServer(policy: any): number {
  if (!policy || typeof policy !== 'object') return 0;
  let count = 0;
  for (const val of Object.values(policy.defaultServerApprovalRules || {})) {
    if (val === 'require_approval') count++;
  }
  for (const map of Object.values(policy.perServerApprovalRules || {})) {
    if (map && typeof map === 'object') {
      for (const val of Object.values(map)) {
        if (val === 'require_approval') count++;
      }
    }
  }
  for (const val of Object.values(policy.defaultDeviceApprovalRules || {})) {
    if (val === 'require_approval') count++;
  }
  for (const map of Object.values(policy.perDeviceApprovalRules || {})) {
    if (map && typeof map === 'object') {
      for (const val of Object.values(map)) {
        if (val === 'require_approval') count++;
      }
    }
  }
  return count;
}

/**
 * Validates that every policy using 'require_approval' rules defines a valid 1-3 stage
 * approvalWorkflowStages chain with valid, existing, approval-privileged approvers.
 */
export async function validateAccessPoliciesApprovalRules(policies: any[]): Promise<{
  valid: boolean;
  error?: string;
  message?: string;
  policyId?: string;
  policyName?: string;
}> {
  if (!Array.isArray(policies)) {
    return {
      valid: false,
      error: 'Policies payload must be an array.',
      message: 'ساختار لیست پالیسی‌ها نامعتبر است.',
    };
  }

  const anyStagesPresent = policies.some(
    (p) =>
      countPolicyRequireApprovalRulesServer(p) > 0 ||
      (Array.isArray(p?.approvalWorkflowStages) && p.approvalWorkflowStages.length > 0)
  );
  if (!anyStagesPresent) {
    return { valid: true };
  }

  const candidates = await getApprovalEligibleCandidates(policies);
  const userMap = new Map<string, ApprovalEligibleCandidateRecord>();
  for (const u of candidates.users) {
    if (u.id) userMap.set(u.id.toLowerCase(), u);
    if (u.username) userMap.set(u.username.toLowerCase(), u);
    if (u.rawId) userMap.set(u.rawId.toLowerCase(), u);
  }
  const groupMap = new Map<string, ApprovalEligibleCandidateRecord>();
  for (const g of candidates.groups) {
    if (g.id) groupMap.set(g.id.toLowerCase(), g);
    if (g.rawId) groupMap.set(g.rawId.toLowerCase(), g);
    if (g.name) groupMap.set(g.name.toLowerCase(), g);
  }
  const anyEligibleApproverExists =
    candidates.users.some((u) => u.hasApprovalPrivilege) ||
    candidates.groups.some((g) => g.hasApprovalPrivilege);

  for (const p of policies) {
    if (!p || typeof p !== 'object') continue;
    const policyLabel = p.name || p.id || 'Policy';
    const requireCount = countPolicyRequireApprovalRulesServer(p);
    const stages = p.approvalWorkflowStages;

    if (stages !== undefined && !Array.isArray(stages)) {
      return {
        valid: false,
        policyId: p.id,
        policyName: policyLabel,
        error: `Policy "${policyLabel}" has malformed approvalWorkflowStages (expected array).`,
        message: `ساختار زنجیره تایید در پالیسی «${policyLabel}» نامعتبر است.`,
      };
    }

    const stageList: any[] = Array.isArray(stages) ? stages : [];

    if (requireCount > 0 && stageList.length === 0) {
      return {
        valid: false,
        policyId: p.id,
        policyName: policyLabel,
        error: `Policy "${policyLabel}" marks ${requireCount} action(s) as "Require Approval" without defining an Approval Workflow Chain (1-3 stages required).`,
        message: `پالیسی «${policyLabel}» دارای ${requireCount} اکشن «نیازمند تایید» است اما زنجیره تایید مراحل (۱ تا ۳ مرحله) برای آن تعریف نشده است.`,
      };
    }

    if (stageList.length > 3) {
      return {
        valid: false,
        policyId: p.id,
        policyName: policyLabel,
        error: `Policy "${policyLabel}" exceeds the maximum limit of 3 sequential approval stages.`,
        message: `پالیسی «${policyLabel}» حداکثر می‌تواند دارای ۳ مرحله تایید متوالی باشد.`,
      };
    }

    for (let idx = 0; idx < stageList.length; idx++) {
      const stage = stageList[idx];
      const stageNum = idx + 1;
      if (!stage || typeof stage !== 'object') {
        return {
          valid: false,
          policyId: p.id,
          policyName: policyLabel,
          error: `Stage ${stageNum} in policy "${policyLabel}" is invalid.`,
          message: `تنظیمات مرحله ${stageNum} در پالیسی «${policyLabel}» نامعتبر است.`,
        };
      }

      const hasTitle = Boolean(
        (typeof stage.titleFa === 'string' && stage.titleFa.trim()) ||
        (typeof stage.titleEn === 'string' && stage.titleEn.trim())
      );
      if (!hasTitle) {
        return {
          valid: false,
          policyId: p.id,
          policyName: policyLabel,
          error: `Approval Stage ${stageNum} in policy "${policyLabel}" requires a stage title (English or Persian).`,
          message: `برای مرحله ${stageNum} در پالیسی «${policyLabel}» باید عنوان مرحله (فارسی یا انگلیسی) وارد شود.`,
        };
      }

      if (stage.ttlMinutes !== undefined && stage.ttlMinutes !== null) {
        const ttl = Number(stage.ttlMinutes);
        if (!Number.isFinite(ttl) || ttl < 1 || ttl > 43200) {
          return {
            valid: false,
            policyId: p.id,
            policyName: policyLabel,
            error: `Approval Stage ${stageNum} in policy "${policyLabel}" has an invalid TTL (${stage.ttlMinutes}). Allowed range: 1 to 43200 minutes.`,
            message: `مهلت انقضای (TTL) مرحله ${stageNum} در پالیسی «${policyLabel}» باید بین ۱ تا ۴۳۲۰۰ دقیقه باشد.`,
          };
        }
      }

      const targetType = stage.approverTargetType;
      if (targetType !== 'specific_users' && targetType !== 'user_groups' && targetType !== 'any_approver') {
        return {
          valid: false,
          policyId: p.id,
          policyName: policyLabel,
          error: `Approval Stage ${stageNum} in policy "${policyLabel}" has invalid approverTargetType "${targetType}".`,
          message: `نوع تاییدکننده در مرحله ${stageNum} پالیسی «${policyLabel}» نامعتبر است.`,
        };
      }

      if (targetType === 'specific_users') {
        const userIds: string[] = Array.isArray(stage.approverUserIds)
          ? stage.approverUserIds.map((id: any) => String(id || '').trim()).filter(Boolean)
          : [];
        if (userIds.length === 0) {
          return {
            valid: false,
            policyId: p.id,
            policyName: policyLabel,
            error: `Approval Stage ${stageNum} in policy "${policyLabel}" uses "specific_users" but has no approver users selected.`,
            message: `در مرحله ${stageNum} پالیسی «${policyLabel}» حداقل یک کاربر تاییدکننده باید انتخاب شود.`,
          };
        }
        for (const uid of userIds) {
          const matchedUser = userMap.get(uid.toLowerCase());
          if (!matchedUser) {
            return {
              valid: false,
              policyId: p.id,
              policyName: policyLabel,
              error: `Approval Stage ${stageNum} in policy "${policyLabel}" references unknown or inactive user "${uid}".`,
              message: `کاربر «${uid}» در مرحله ${stageNum} پالیسی «${policyLabel}» یافت نشد یا غیرفعال است.`,
            };
          }
          if (!matchedUser.hasApprovalPrivilege) {
            return {
              valid: false,
              policyId: p.id,
              policyName: policyLabel,
              error: `User "${matchedUser.username || uid}" in Stage ${stageNum} of policy "${policyLabel}" lacks approval authority (canApproveActions).`,
              message: `کاربر «${matchedUser.displayName}» در مرحله ${stageNum} پالیسی «${policyLabel}» فاقد مجوز تایید اقدامات (canApproveActions) است.`,
            };
          }
        }
      } else if (targetType === 'user_groups') {
        const groupIds: string[] = Array.isArray(stage.approverGroupIds)
          ? stage.approverGroupIds.map((id: any) => String(id || '').trim()).filter(Boolean)
          : [];
        if (groupIds.length === 0) {
          return {
            valid: false,
            policyId: p.id,
            policyName: policyLabel,
            error: `Approval Stage ${stageNum} in policy "${policyLabel}" uses "user_groups" but has no approver groups selected.`,
            message: `در مرحله ${stageNum} پالیسی «${policyLabel}» حداقل یک گروه کاربری تاییدکننده باید انتخاب شود.`,
          };
        }
        for (const gid of groupIds) {
          const matchedGroup = groupMap.get(gid.toLowerCase());
          if (!matchedGroup) {
            return {
              valid: false,
              policyId: p.id,
              policyName: policyLabel,
              error: `Approval Stage ${stageNum} in policy "${policyLabel}" references unknown user group "${gid}".`,
              message: `گروه کاربری «${gid}» در مرحله ${stageNum} پالیسی «${policyLabel}» یافت نشد.`,
            };
          }
          if (!matchedGroup.hasApprovalPrivilege) {
            return {
              valid: false,
              policyId: p.id,
              policyName: policyLabel,
              error: `Group "${matchedGroup.name || gid}" in Stage ${stageNum} of policy "${policyLabel}" lacks approval authority (canApproveActions).`,
              message: `گروه «${matchedGroup.displayName}» در مرحله ${stageNum} پالیسی «${policyLabel}» فاقد پالیسی دارای مجوز تایید است.`,
            };
          }
        }
      } else if (targetType === 'any_approver' && !anyEligibleApproverExists) {
        return {
          valid: false,
          policyId: p.id,
          policyName: policyLabel,
          error: `Approval Stage ${stageNum} in policy "${policyLabel}" selects "any_approver", but no active user or group has approval privilege.`,
          message: `در مرحله ${stageNum} پالیسی «${policyLabel}» هیچ کاربر یا گروه دارای مجوز تایید در سیستم وجود ندارد.`,
        };
      }
    }
  }

  return { valid: true };
}

// -------------------------------------------------------------
// Database Devices (PostgreSQL-Authoritative Equipment Catalog)
// -------------------------------------------------------------
export async function getAllDevices(): Promise<any[]> {
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM devices ORDER BY name ASC');
      if (res.rows && res.rows.length > 0) {
        return res.rows.map((r) => {
          let ports = [];
          try {
            ports = typeof r.ports === 'string' ? JSON.parse(r.ports) : (r.ports || []);
          } catch {}
          return {
            id: r.id,
            name: r.name,
            ip: r.ip,
            type: r.type || 'switch',
            model: r.model || '',
            platform: r.platform || 'cisco_ios_xe',
            role: r.role || '',
            connection_mode: r.connection_mode || 'simulator',
            ssh_host: r.ssh_host || r.ip,
            ssh_port: r.ssh_port || 22,
            ssh_username: r.ssh_username || 'admin',
            is_online: r.is_online !== undefined ? Boolean(r.is_online) : true,
            latency_ms:
              r.is_online === false
                ? null
                : r.latency_ms !== null && r.latency_ms !== undefined && Number.isFinite(Number(r.latency_ms))
                ? Number(r.latency_ms)
                : null,
            packet_loss:
              r.packet_loss !== null && r.packet_loss !== undefined && Number.isFinite(Number(r.packet_loss))
                ? Number(r.packet_loss)
                : r.is_online === false
                ? 100
                : 0,
            last_seen:
              r.last_seen instanceof Date
                ? r.last_seen.toISOString()
                : r.last_seen || undefined,
            mac: r.mac_address || '',
            mac_address: r.mac_address || '',
            uptime: r.uptime_str || '',
            uptime_str: r.uptime_str || '',
            ssh_version: r.ssh_version || (r.connection_data && r.connection_data.ssh_version) || 'legacy',
            sshVersion: r.ssh_version || (r.connection_data && r.connection_data.ssh_version) || 'legacy',
            building: r.building || (r.connection_data && r.connection_data.building) || '',
            floor: r.floor || (r.connection_data && r.connection_data.floor) || '',
            unit: r.unit || (r.connection_data && r.connection_data.unit) || '',
            rack: r.rack || (r.connection_data && r.connection_data.rack) || '',
            section: r.section || (r.connection_data && r.connection_data.section) || '',
            location: r.location || '',
            hierarchy_id: r.hierarchy_id || '',
            ssh_vault_item_id: r.ssh_vault_item_id || undefined,
            enable_vault_item_id: r.enable_vault_item_id || undefined,
            ssh_password: r.ssh_password || (r.connection_data && r.connection_data.password) || '',
            ssh_password_set: Boolean(
              (r.ssh_password && String(r.ssh_password).trim().length > 0) ||
              r.ssh_vault_item_id ||
              (r.connection_data && r.connection_data.password && String(r.connection_data.password).trim().length > 0)
            ),
            enable_password: r.enable_password || '',
            enable_password_set: Boolean(
              (r.enable_password && String(r.enable_password).trim().length > 0) ||
              r.enable_vault_item_id
            ),
            snmp_enabled: Boolean(r.snmp_enabled),
            snmp_version: r.snmp_version || 'v2c',
            snmp_port: Number(r.snmp_port) || 161,
            snmp_community: r.snmp_community ? decryptServerSecret(r.snmp_community) : undefined,
            snmp_community_vault_item_id: r.snmp_community_vault_item_id || undefined,
            snmp_v3_user: r.snmp_v3_user || '',
            snmp_v3_security_level: r.snmp_v3_security_level || 'authPriv',
            snmp_v3_auth_protocol: r.snmp_v3_auth_protocol || 'SHA-256',
            snmp_v3_auth_password: r.snmp_v3_auth_password ? decryptServerSecret(r.snmp_v3_auth_password) : undefined,
            snmp_v3_auth_vault_item_id: r.snmp_v3_auth_vault_item_id || undefined,
            snmp_v3_priv_protocol: r.snmp_v3_priv_protocol || 'AES-128',
            snmp_v3_priv_password: r.snmp_v3_priv_password ? decryptServerSecret(r.snmp_v3_priv_password) : undefined,
            snmp_v3_priv_vault_item_id: r.snmp_v3_priv_vault_item_id || undefined,
            snmp_v3_context: r.snmp_v3_context || '',
            snmp_timeout: Number(r.snmp_timeout) || 5000,
            snmp_retries: Number(r.snmp_retries) || 1,
            ports,
          };
        });
      }
    } catch (e) {
      console.error('[DB Query Error in getAllDevices]', e);
    }
  }

  const store = loadFallbackStore();
  if (Array.isArray(store.devices) && store.devices.length > 0) {
    return store.devices.map((d: any) => ({
      ...d,
      ports: Array.isArray(d.ports) && d.ports.length > 0
        ? d.ports
        : (() => {
            try {
              const netPath = path.join(process.cwd(), 'backend', 'network_data.json');
              if (fs.existsSync(netPath)) {
                const raw = JSON.parse(fs.readFileSync(netPath, 'utf-8'));
                if (raw.ports && Array.isArray(raw.ports[d.id])) return raw.ports[d.id];
              }
            } catch {}
            return [];
          })(),
      ssh_password: d.ssh_password || (d.connection && d.connection.password) || '',
      ssh_password_set: Boolean(
        (d.ssh_password && String(d.ssh_password).trim().length > 0) ||
        d.ssh_vault_item_id ||
        (d.connection && d.connection.password && String(d.connection.password).trim().length > 0)
      ),
      enable_password: d.enable_password || '',
      enable_password_set: Boolean(
        (d.enable_password && String(d.enable_password).trim().length > 0) ||
        d.enable_vault_item_id
      ),
      snmp_community: d.snmp_community ? decryptServerSecret(d.snmp_community) : undefined,
      snmp_v3_auth_password: d.snmp_v3_auth_password ? decryptServerSecret(d.snmp_v3_auth_password) : undefined,
      snmp_v3_priv_password: d.snmp_v3_priv_password ? decryptServerSecret(d.snmp_v3_priv_password) : undefined,
    }));
  }
  return loadInitialDevices().map((d: any) => ({
    ...d,
    ssh_password: d.ssh_password || (d.connection && d.connection.password) || '',
    ssh_password_set: Boolean(
      (d.ssh_password && String(d.ssh_password).trim().length > 0) ||
      d.ssh_vault_item_id ||
      (d.connection && d.connection.password && String(d.connection.password).trim().length > 0)
    ),
    enable_password: d.enable_password || '',
    enable_password_set: Boolean(
      (d.enable_password && String(d.enable_password).trim().length > 0) ||
      d.enable_vault_item_id
    ),
    snmp_community: d.snmp_community ? decryptServerSecret(d.snmp_community) : undefined,
    snmp_v3_auth_password: d.snmp_v3_auth_password ? decryptServerSecret(d.snmp_v3_auth_password) : undefined,
    snmp_v3_priv_password: d.snmp_v3_priv_password ? decryptServerSecret(d.snmp_v3_priv_password) : undefined,
  }));
}

export async function getDeviceById(id: string): Promise<any | null> {
  const all = await getAllDevices();
  return all.find((d) => d.id === id || d.name === id) || null;
}

export async function createDevice(deviceData: any): Promise<any> {
  const store = loadFallbackStore();
  if (!Array.isArray(store.devices)) {
    store.devices = loadInitialDevices();
  }
  const id = (deviceData.id || `dev-${Date.now()}`).trim();
  const rawSshPassword = (deviceData.ssh_password || deviceData.ssh_pass || deviceData.password || (deviceData.connection && deviceData.connection.password) || '').trim();
  const rawEnablePassword = (deviceData.enable_password || deviceData.enable_pass || '').trim();
  const encSshPassword = rawSshPassword ? encryptServerSecret(rawSshPassword) : '';
  const encEnablePassword = rawEnablePassword ? encryptServerSecret(rawEnablePassword) : '';

  const newDevice = {
    ...deviceData,
    id,
    name: (deviceData.name || id).trim(),
    ip: (deviceData.ip || '127.0.0.1').trim(),
    type: deviceData.type || 'switch',
    model: deviceData.model || '',
    platform: deviceData.platform || 'cisco_ios_xe',
    role: deviceData.role || '',
    connection_mode: deviceData.connection_mode || 'simulator',
    ssh_host: deviceData.ssh_host || deviceData.ip || '127.0.0.1',
    ssh_port: Number(deviceData.ssh_port) || 22,
    ssh_username: deviceData.ssh_username || 'admin',
    ssh_password: encSshPassword,
    ssh_password_set: Boolean(encSshPassword || deviceData.ssh_vault_item_id),
    enable_password: encEnablePassword,
    enable_password_set: Boolean(encEnablePassword || deviceData.enable_vault_item_id),
    is_online: deviceData.is_online !== undefined ? Boolean(deviceData.is_online) : true,
    latency_ms: (deviceData.latency_ms !== null && deviceData.latency_ms !== undefined && Number.isFinite(Number(deviceData.latency_ms))) ? Number(deviceData.latency_ms) : null,
    mac_address: deviceData.mac_address || deviceData.mac || '',
    uptime_str: deviceData.uptime_str || deviceData.uptime || '0 days',
    ssh_version: deviceData.ssh_version || (deviceData.connection && deviceData.connection.ssh_version) || 'legacy',
    ports: Array.isArray(deviceData.ports) ? deviceData.ports : [],
    building: (deviceData.building || '').trim(),
    floor: (deviceData.floor || '').trim(),
    unit: (deviceData.unit || '').trim(),
    rack: (deviceData.rack || '').trim(),
    section: (deviceData.section || '').trim(),
    location: (deviceData.location || '').trim(),
    hierarchy_id: (deviceData.hierarchy_id || deviceData.hierarchyId || '').trim(),
    ssh_vault_item_id: (deviceData.ssh_vault_item_id || '').trim() || undefined,
    enable_vault_item_id: (deviceData.enable_vault_item_id || '').trim() || undefined,
    snmp_enabled: Boolean(deviceData.snmp_enabled),
    snmp_version: deviceData.snmp_version || 'v2c',
    snmp_port: Number(deviceData.snmp_port) || 161,
    snmp_community: deviceData.snmp_community ? encryptServerSecret(deviceData.snmp_community) : undefined,
    snmp_community_vault_item_id: (deviceData.snmp_community_vault_item_id || '').trim() || undefined,
    snmp_v3_user: (deviceData.snmp_v3_user || '').trim(),
    snmp_v3_security_level: deviceData.snmp_v3_security_level || 'authPriv',
    snmp_v3_auth_protocol: deviceData.snmp_v3_auth_protocol || 'SHA-256',
    snmp_v3_auth_password: deviceData.snmp_v3_auth_password ? encryptServerSecret(deviceData.snmp_v3_auth_password) : undefined,
    snmp_v3_auth_vault_item_id: (deviceData.snmp_v3_auth_vault_item_id || '').trim() || undefined,
    snmp_v3_priv_protocol: deviceData.snmp_v3_priv_protocol || 'AES-128',
    snmp_v3_priv_password: deviceData.snmp_v3_priv_password ? encryptServerSecret(deviceData.snmp_v3_priv_password) : undefined,
    snmp_v3_priv_vault_item_id: (deviceData.snmp_v3_priv_vault_item_id || '').trim() || undefined,
    snmp_v3_context: (deviceData.snmp_v3_context || '').trim(),
    snmp_timeout: Number(deviceData.snmp_timeout) || 5000,
    snmp_retries: Number(deviceData.snmp_retries) || 1,
  };

  const existingIdx = store.devices.findIndex((d: any) => d.id === id);
  if (existingIdx >= 0) {
    store.devices[existingIdx] = newDevice;
  } else {
    store.devices.push(newDevice);
  }

  if (!Array.isArray(store.device_placements)) {
    store.device_placements = [];
  }
  const placeIdx = store.device_placements.findIndex((p: any) => p.device_id === id);
  const placementRec: DevicePlacementRecord = {
    id: `placement-${id}`,
    device_id: id,
    building: newDevice.building,
    floor: newDevice.floor,
    unit: newDevice.unit,
    rack: newDevice.rack,
    section: newDevice.section,
    location: newDevice.location,
    hierarchy_id: newDevice.hierarchy_id,
    updated_at: new Date().toISOString(),
  };
  if (placeIdx >= 0) {
    store.device_placements[placeIdx] = placementRec;
  } else {
    store.device_placements.push(placementRec);
  }

  saveFallbackStore(store);

  // Sync to network_data.json
  try {
    const netPath = path.join(process.cwd(), 'backend', 'network_data.json');
    if (fs.existsSync(netPath)) {
      const netData = JSON.parse(fs.readFileSync(netPath, 'utf-8'));
      if (Array.isArray(netData.devices)) {
        const netIdx = netData.devices.findIndex((d: any) => d.id === id);
        if (netIdx >= 0) {
          netData.devices[netIdx] = newDevice;
        } else {
          netData.devices.push(newDevice);
        }
        fs.writeFileSync(netPath, JSON.stringify(netData, null, 2), 'utf-8');
      }
    }
  } catch (err) {
    console.warn('[DB createDevice network_data.json sync notice]', err);
  }

  // PostgreSQL write
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO devices (
          id, name, ip, type, model, platform, role, connection_mode, ssh_host, ssh_port, ssh_username,
          is_online, latency_ms, mac_address, uptime_str, ports, ssh_version, building, floor, unit, rack, section, location, hierarchy_id,
          ssh_vault_item_id, enable_vault_item_id,
          snmp_enabled, snmp_version, snmp_port, snmp_community, snmp_community_vault_item_id,
          snmp_v3_user, snmp_v3_security_level, snmp_v3_auth_protocol, snmp_v3_auth_password, snmp_v3_auth_vault_item_id,
          snmp_v3_priv_protocol, snmp_v3_priv_password, snmp_v3_priv_vault_item_id, snmp_v3_context, snmp_timeout, snmp_retries,
          ssh_password, enable_password
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26,
          $27, $28, $29, $30, $31, $32, $33, $34, $35, $36, $37, $38, $39, $40, $41, $42,
          $43, $44
        )
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          ip = EXCLUDED.ip,
          type = EXCLUDED.type,
          model = EXCLUDED.model,
          platform = EXCLUDED.platform,
          role = EXCLUDED.role,
          connection_mode = EXCLUDED.connection_mode,
          ssh_host = EXCLUDED.ssh_host,
          ssh_port = EXCLUDED.ssh_port,
          ssh_username = EXCLUDED.ssh_username,
          is_online = EXCLUDED.is_online,
          latency_ms = EXCLUDED.latency_ms,
          mac_address = EXCLUDED.mac_address,
          uptime_str = EXCLUDED.uptime_str,
          ports = EXCLUDED.ports,
          ssh_version = EXCLUDED.ssh_version,
          building = EXCLUDED.building,
          floor = EXCLUDED.floor,
          unit = EXCLUDED.unit,
          rack = EXCLUDED.rack,
          section = EXCLUDED.section,
          location = EXCLUDED.location,
          hierarchy_id = EXCLUDED.hierarchy_id,
          ssh_vault_item_id = EXCLUDED.ssh_vault_item_id,
          enable_vault_item_id = EXCLUDED.enable_vault_item_id,
          snmp_enabled = EXCLUDED.snmp_enabled,
          snmp_version = EXCLUDED.snmp_version,
          snmp_port = EXCLUDED.snmp_port,
          snmp_community = EXCLUDED.snmp_community,
          snmp_community_vault_item_id = EXCLUDED.snmp_community_vault_item_id,
          snmp_v3_user = EXCLUDED.snmp_v3_user,
          snmp_v3_security_level = EXCLUDED.snmp_v3_security_level,
          snmp_v3_auth_protocol = EXCLUDED.snmp_v3_auth_protocol,
          snmp_v3_auth_password = EXCLUDED.snmp_v3_auth_password,
          snmp_v3_auth_vault_item_id = EXCLUDED.snmp_v3_auth_vault_item_id,
          snmp_v3_priv_protocol = EXCLUDED.snmp_v3_priv_protocol,
          snmp_v3_priv_password = EXCLUDED.snmp_v3_priv_password,
          snmp_v3_priv_vault_item_id = EXCLUDED.snmp_v3_priv_vault_item_id,
          snmp_v3_context = EXCLUDED.snmp_v3_context,
          snmp_timeout = EXCLUDED.snmp_timeout,
          snmp_retries = EXCLUDED.snmp_retries,
          ssh_password = CASE WHEN EXCLUDED.ssh_password IS NOT NULL AND EXCLUDED.ssh_password <> '' THEN EXCLUDED.ssh_password ELSE devices.ssh_password END,
          enable_password = CASE WHEN EXCLUDED.enable_password IS NOT NULL AND EXCLUDED.enable_password <> '' THEN EXCLUDED.enable_password ELSE devices.enable_password END`,
        [
          newDevice.id,
          newDevice.name,
          newDevice.ip,
          newDevice.type,
          newDevice.model,
          newDevice.platform,
          newDevice.role,
          newDevice.connection_mode,
          newDevice.ssh_host,
          newDevice.ssh_port,
          newDevice.ssh_username,
          newDevice.is_online,
          newDevice.latency_ms,
          newDevice.mac_address,
          newDevice.uptime_str,
          JSON.stringify(newDevice.ports),
          newDevice.ssh_version || 'legacy',
          newDevice.building,
          newDevice.floor,
          newDevice.unit,
          newDevice.rack,
          newDevice.section,
          newDevice.location,
          newDevice.hierarchy_id,
          newDevice.ssh_vault_item_id || null,
          newDevice.enable_vault_item_id || null,
          newDevice.snmp_enabled,
          newDevice.snmp_version,
          newDevice.snmp_port,
          newDevice.snmp_community || null,
          newDevice.snmp_community_vault_item_id || null,
          newDevice.snmp_v3_user || '',
          newDevice.snmp_v3_security_level,
          newDevice.snmp_v3_auth_protocol,
          newDevice.snmp_v3_auth_password || null,
          newDevice.snmp_v3_auth_vault_item_id || null,
          newDevice.snmp_v3_priv_protocol,
          newDevice.snmp_v3_priv_password || null,
          newDevice.snmp_v3_priv_vault_item_id || null,
          newDevice.snmp_v3_context || '',
          newDevice.snmp_timeout,
          newDevice.snmp_retries,
          encSshPassword || null,
          encEnablePassword || null,
        ]
      );

      await pool.query(
        `INSERT INTO device_placements (id, device_id, building, floor, unit, rack, section, location, hierarchy_id, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP)
         ON CONFLICT (id) DO UPDATE SET
           building = EXCLUDED.building,
           floor = EXCLUDED.floor,
           unit = EXCLUDED.unit,
           rack = EXCLUDED.rack,
           section = EXCLUDED.section,
           location = EXCLUDED.location,
           hierarchy_id = EXCLUDED.hierarchy_id,
           updated_at = CURRENT_TIMESTAMP`,
        [
          `placement-${newDevice.id}`,
          newDevice.id,
          newDevice.building,
          newDevice.floor,
          newDevice.unit,
          newDevice.rack,
          newDevice.section,
          newDevice.location,
          newDevice.hierarchy_id,
        ]
      );
    } catch (e) {
      console.error('[DB createDevice in PostgreSQL error]', e);
    }
  }

  return newDevice;
}

export async function updateDevice(id: string, updates: any): Promise<any> {
  const cleanId = (id || updates.id || '').trim();
  const existing = await getDeviceById(cleanId);
  if (!existing) return null;

  const incomingSshPass = updates.ssh_password !== undefined
    ? updates.ssh_password
    : (updates.ssh_pass !== undefined
      ? updates.ssh_pass
      : (updates.password !== undefined
        ? updates.password
        : (updates.connection && updates.connection.password)));

  const incomingEnablePass = updates.enable_password !== undefined
    ? updates.enable_password
    : updates.enable_pass;

  let finalSshPassword = existing.ssh_password || '';
  if (incomingSshPass !== undefined && incomingSshPass !== null && String(incomingSshPass).trim().length > 0) {
    finalSshPassword = encryptServerSecret(String(incomingSshPass).trim());
  }

  let finalEnablePassword = existing.enable_password || '';
  if (incomingEnablePass !== undefined && incomingEnablePass !== null && String(incomingEnablePass).trim().length > 0) {
    finalEnablePassword = encryptServerSecret(String(incomingEnablePass).trim());
  }

  const updated = {
    ...existing,
    ...updates,
    id: existing.id,
    name: updates.name !== undefined ? updates.name.trim() : existing.name,
    ip: updates.ip !== undefined ? updates.ip.trim() : existing.ip,
    model: updates.model !== undefined ? updates.model.trim() : existing.model,
    type: updates.type !== undefined ? updates.type : existing.type,
    platform: updates.platform !== undefined ? updates.platform : existing.platform,
    role: updates.role !== undefined ? updates.role.trim() : existing.role,
    ssh_version: updates.ssh_version !== undefined ? updates.ssh_version : (existing.ssh_version || 'legacy'),
    ssh_password: finalSshPassword,
    ssh_password_set: Boolean(finalSshPassword || (updates.ssh_vault_item_id !== undefined ? updates.ssh_vault_item_id : existing.ssh_vault_item_id)),
    enable_password: finalEnablePassword,
    enable_password_set: Boolean(finalEnablePassword || (updates.enable_vault_item_id !== undefined ? updates.enable_vault_item_id : existing.enable_vault_item_id)),
    building: updates.building !== undefined ? updates.building.trim() : (existing.building || ''),
    floor: updates.floor !== undefined ? updates.floor.trim() : (existing.floor || ''),
    unit: updates.unit !== undefined ? updates.unit.trim() : (existing.unit || ''),
    rack: updates.rack !== undefined ? updates.rack.trim() : (existing.rack || ''),
    section: updates.section !== undefined ? updates.section.trim() : (existing.section || ''),
    location: updates.location !== undefined ? updates.location.trim() : (existing.location || ''),
    hierarchy_id: updates.hierarchy_id !== undefined ? updates.hierarchy_id : (existing.hierarchy_id || ''),
    ssh_vault_item_id: updates.ssh_vault_item_id !== undefined ? (updates.ssh_vault_item_id ? updates.ssh_vault_item_id.trim() : null) : existing.ssh_vault_item_id,
    enable_vault_item_id: updates.enable_vault_item_id !== undefined ? (updates.enable_vault_item_id ? updates.enable_vault_item_id.trim() : null) : existing.enable_vault_item_id,
    snmp_enabled: updates.snmp_enabled !== undefined ? Boolean(updates.snmp_enabled) : (existing.snmp_enabled !== undefined ? Boolean(existing.snmp_enabled) : false),
    snmp_version: updates.snmp_version !== undefined ? updates.snmp_version : (existing.snmp_version || 'v2c'),
    snmp_port: updates.snmp_port !== undefined ? Number(updates.snmp_port) : (Number(existing.snmp_port) || 161),
    snmp_community: updates.snmp_community !== undefined ? (updates.snmp_community ? encryptServerSecret(updates.snmp_community) : undefined) : existing.snmp_community,
    snmp_community_vault_item_id: updates.snmp_community_vault_item_id !== undefined ? (updates.snmp_community_vault_item_id ? updates.snmp_community_vault_item_id.trim() : null) : existing.snmp_community_vault_item_id,
    snmp_v3_user: updates.snmp_v3_user !== undefined ? updates.snmp_v3_user.trim() : (existing.snmp_v3_user || ''),
    snmp_v3_security_level: updates.snmp_v3_security_level !== undefined ? updates.snmp_v3_security_level : (existing.snmp_v3_security_level || 'authPriv'),
    snmp_v3_auth_protocol: updates.snmp_v3_auth_protocol !== undefined ? updates.snmp_v3_auth_protocol : (existing.snmp_v3_auth_protocol || 'SHA-256'),
    snmp_v3_auth_password: updates.snmp_v3_auth_password !== undefined ? (updates.snmp_v3_auth_password ? encryptServerSecret(updates.snmp_v3_auth_password) : undefined) : existing.snmp_v3_auth_password,
    snmp_v3_auth_vault_item_id: updates.snmp_v3_auth_vault_item_id !== undefined ? (updates.snmp_v3_auth_vault_item_id ? updates.snmp_v3_auth_vault_item_id.trim() : null) : existing.snmp_v3_auth_vault_item_id,
    snmp_v3_priv_protocol: updates.snmp_v3_priv_protocol !== undefined ? updates.snmp_v3_priv_protocol : (existing.snmp_v3_priv_protocol || 'AES-128'),
    snmp_v3_priv_password: updates.snmp_v3_priv_password !== undefined ? (updates.snmp_v3_priv_password ? encryptServerSecret(updates.snmp_v3_priv_password) : undefined) : existing.snmp_v3_priv_password,
    snmp_v3_priv_vault_item_id: updates.snmp_v3_priv_vault_item_id !== undefined ? (updates.snmp_v3_priv_vault_item_id ? updates.snmp_v3_priv_vault_item_id.trim() : null) : existing.snmp_v3_priv_vault_item_id,
    snmp_v3_context: updates.snmp_v3_context !== undefined ? updates.snmp_v3_context.trim() : (existing.snmp_v3_context || ''),
    snmp_timeout: updates.snmp_timeout !== undefined ? Number(updates.snmp_timeout) : (Number(existing.snmp_timeout) || 5000),
    snmp_retries: updates.snmp_retries !== undefined ? Number(updates.snmp_retries) : (Number(existing.snmp_retries) || 1),
    ports: Array.isArray(updates.ports) ? updates.ports : (existing.ports || []),
  };

  const store = loadFallbackStore();
  if (!Array.isArray(store.devices)) {
    store.devices = loadInitialDevices();
  }
  const idx = store.devices.findIndex((d: any) => d.id === existing.id);
  if (idx >= 0) {
    store.devices[idx] = updated;
  } else {
    store.devices.push(updated);
  }

  if (!Array.isArray(store.device_placements)) {
    store.device_placements = [];
  }
  const placeIdx = store.device_placements.findIndex((p: any) => p.device_id === existing.id);
  const placementRec: DevicePlacementRecord = {
    id: `placement-${existing.id}`,
    device_id: existing.id,
    building: updated.building,
    floor: updated.floor,
    unit: updated.unit,
    rack: updated.rack,
    section: updated.section,
    location: updated.location,
    hierarchy_id: updated.hierarchy_id,
    updated_at: new Date().toISOString(),
  };
  if (placeIdx >= 0) {
    store.device_placements[placeIdx] = placementRec;
  } else {
    store.device_placements.push(placementRec);
  }

  saveFallbackStore(store);

  // Sync to network_data.json
  try {
    const netPath = path.join(process.cwd(), 'backend', 'network_data.json');
    if (fs.existsSync(netPath)) {
      const netData = JSON.parse(fs.readFileSync(netPath, 'utf-8'));
      if (Array.isArray(netData.devices)) {
        const netIdx = netData.devices.findIndex((d: any) => d.id === existing.id);
        if (netIdx >= 0) {
          netData.devices[netIdx] = updated;
        } else {
          netData.devices.push(updated);
        }
      }
      if (Array.isArray(updated.ports) && updated.ports.length > 0) {
        if (!netData.ports || typeof netData.ports !== 'object') {
          netData.ports = {};
        }
        netData.ports[existing.id] = updated.ports;
      }
      fs.writeFileSync(netPath, JSON.stringify(netData, null, 2), 'utf-8');
    }
  } catch (err) {
    console.warn('[DB updateDevice network_data.json sync notice]', err);
  }

  // PostgreSQL write
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `UPDATE devices SET
          name = $2, ip = $3, type = $4, model = $5, platform = $6, role = $7,
          ssh_host = $8, ssh_port = $9, ssh_username = $10, is_online = $11,
          latency_ms = $12, mac_address = $13, uptime_str = $14, ports = $15,
          ssh_version = $16, building = $17, floor = $18, unit = $19, rack = $20,
          section = $21, location = $22, hierarchy_id = $23,
          ssh_vault_item_id = $24, enable_vault_item_id = $25,
          snmp_enabled = $26, snmp_version = $27, snmp_port = $28, snmp_community = $29,
          snmp_community_vault_item_id = $30, snmp_v3_user = $31, snmp_v3_security_level = $32,
          snmp_v3_auth_protocol = $33, snmp_v3_auth_password = $34, snmp_v3_auth_vault_item_id = $35,
          snmp_v3_priv_protocol = $36, snmp_v3_priv_password = $37, snmp_v3_priv_vault_item_id = $38,
          snmp_v3_context = $39, snmp_timeout = $40, snmp_retries = $41,
          ssh_password = $42, enable_password = $43,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = $1`,
        [
          updated.id,
          updated.name,
          updated.ip,
          updated.type,
          updated.model,
          updated.platform,
          updated.role,
          updated.ssh_host || updated.ip,
          updated.ssh_port || 22,
          updated.ssh_username || 'admin',
          Boolean(updated.is_online),
          updated.latency_ms !== null && updated.latency_ms !== undefined && Number.isFinite(Number(updated.latency_ms))
            ? Number(updated.latency_ms)
            : null,
          updated.mac_address || updated.mac || '',
          updated.uptime_str || '',
          JSON.stringify(updated.ports || []),
          updated.ssh_version || 'legacy',
          updated.building || '',
          updated.floor || '',
          updated.unit || '',
          updated.rack || '',
          updated.section || '',
          updated.location || '',
          updated.hierarchy_id || '',
          updated.ssh_vault_item_id || null,
          updated.enable_vault_item_id || null,
          updated.snmp_enabled,
          updated.snmp_version,
          updated.snmp_port,
          updated.snmp_community || null,
          updated.snmp_community_vault_item_id || null,
          updated.snmp_v3_user || '',
          updated.snmp_v3_security_level,
          updated.snmp_v3_auth_protocol,
          updated.snmp_v3_auth_password || null,
          updated.snmp_v3_auth_vault_item_id || null,
          updated.snmp_v3_priv_protocol,
          updated.snmp_v3_priv_password || null,
          updated.snmp_v3_priv_vault_item_id || null,
          updated.snmp_v3_context || '',
          updated.snmp_timeout,
          updated.snmp_retries,
          finalSshPassword || null,
          finalEnablePassword || null,
        ]
      );

      await pool.query(
        `INSERT INTO device_placements (id, device_id, building, floor, unit, rack, section, location, hierarchy_id, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP)
         ON CONFLICT (id) DO UPDATE SET
           building = EXCLUDED.building,
           floor = EXCLUDED.floor,
           unit = EXCLUDED.unit,
           rack = EXCLUDED.rack,
           section = EXCLUDED.section,
           location = EXCLUDED.location,
           hierarchy_id = EXCLUDED.hierarchy_id,
           updated_at = CURRENT_TIMESTAMP`,
        [
          `placement-${updated.id}`,
          updated.id,
          updated.building || '',
          updated.floor || '',
          updated.unit || '',
          updated.rack || '',
          updated.section || '',
          updated.location || '',
          updated.hierarchy_id || '',
        ]
      );
    } catch (e) {
      console.error('[DB updateDevice in PostgreSQL error]', e);
    }
  }

  return updated;
}

export interface DevicePingTelemetryUpdate {
  id: string;
  is_online: boolean;
  latency_ms: number | null;
  packet_loss: number;
  last_seen: string;
}

/**
 * Lightweight atomic ping telemetry batch updater.
 * Prevents concurrent read-modify-write race conditions on database_store.json & network_data.json
 * and runs focused PostgreSQL UPDATE statements without touching credentials or placement rows.
 */
export async function updateDevicesPingTelemetryBatch(
  updates: DevicePingTelemetryUpdate[]
): Promise<Map<string, any>> {
  const resultMap = new Map<string, any>();
  if (!Array.isArray(updates) || updates.length === 0) return resultMap;

  const updateMap = new Map<string, DevicePingTelemetryUpdate>();
  for (const u of updates) {
    if (u && u.id) {
      updateMap.set(String(u.id).trim(), u);
    }
  }

  // 1. Atomic single-pass update on fallback store (database_store.json)
  try {
    const store = loadFallbackStore();
    if (!Array.isArray(store.devices)) {
      store.devices = loadInitialDevices();
    }
    let storeChanged = false;
    for (let i = 0; i < store.devices.length; i++) {
      const dev = store.devices[i];
      const patch = updateMap.get(String(dev.id));
      if (patch) {
        const isOnline = Boolean(patch.is_online);
        const safeLastSeen = isOnline
          ? patch.last_seen && !Number.isNaN(Date.parse(patch.last_seen))
            ? patch.last_seen
            : new Date().toISOString()
          : dev.last_seen || undefined;
        const merged = {
          ...dev,
          is_online: isOnline,
          latency_ms: isOnline ? patch.latency_ms : null,
          packet_loss: Number.isFinite(Number(patch.packet_loss)) ? Number(patch.packet_loss) : isOnline ? 0 : 100,
          last_seen: safeLastSeen,
        };
        store.devices[i] = merged;
        resultMap.set(dev.id, merged);
        storeChanged = true;
      }
    }
    if (storeChanged) {
      saveFallbackStore(store);
    }
  } catch (err) {
    console.warn('[DB updateDevicesPingTelemetryBatch fallback store notice]', err);
  }

  // 2. Atomic single-pass update on network_data.json
  try {
    const netPath = path.join(process.cwd(), 'backend', 'network_data.json');
    if (fs.existsSync(netPath)) {
      const netData = JSON.parse(fs.readFileSync(netPath, 'utf-8'));
      if (Array.isArray(netData.devices)) {
        let netChanged = false;
        for (let i = 0; i < netData.devices.length; i++) {
          const dev = netData.devices[i];
          const patch = updateMap.get(String(dev.id));
          if (patch) {
            const isOnline = Boolean(patch.is_online);
            const safeLastSeen = isOnline
              ? patch.last_seen && !Number.isNaN(Date.parse(patch.last_seen))
                ? patch.last_seen
                : new Date().toISOString()
              : dev.last_seen || undefined;
            netData.devices[i] = {
              ...dev,
              is_online: isOnline,
              latency_ms: isOnline ? patch.latency_ms : null,
              packet_loss: Number.isFinite(Number(patch.packet_loss)) ? Number(patch.packet_loss) : isOnline ? 0 : 100,
              last_seen: safeLastSeen,
            };
            netChanged = true;
          }
        }
        if (netChanged) {
          fs.writeFileSync(netPath, JSON.stringify(netData, null, 2), 'utf-8');
        }
      }
    }
  } catch (err) {
    console.warn('[DB updateDevicesPingTelemetryBatch network_data.json notice]', err);
  }

  // 3. Authoritative PostgreSQL update (compatible with both TIMESTAMPTZ and VARCHAR last_seen schemas)
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    for (const patch of updateMap.values()) {
      const isOnline = Boolean(patch.is_online);
      const safeLatency =
        isOnline && patch.latency_ms !== null && Number.isFinite(Number(patch.latency_ms))
          ? Number(patch.latency_ms)
          : null;
      const safeLoss = Number.isFinite(Number(patch.packet_loss))
        ? Number(patch.packet_loss)
        : isOnline
        ? 0
        : 100;
      const isoLastSeen =
        patch.last_seen && !Number.isNaN(Date.parse(patch.last_seen))
          ? new Date(patch.last_seen).toISOString()
          : new Date().toISOString();

      try {
        if (isOnline) {
          await pool.query(
            `UPDATE devices
                SET is_online = true,
                    latency_ms = $2,
                    packet_loss = $3,
                    last_seen = $4,
                    updated_at = CURRENT_TIMESTAMP
              WHERE id = $1`,
            [patch.id, safeLatency, safeLoss, isoLastSeen]
          );
        } else {
          // Do not write non-timestamp text into TIMESTAMPTZ last_seen; preserve the last authentic seen time
          await pool.query(
            `UPDATE devices
                SET is_online = false,
                    latency_ms = NULL,
                    packet_loss = $2,
                    updated_at = CURRENT_TIMESTAMP
              WHERE id = $1`,
            [patch.id, safeLoss]
          );
        }
      } catch (pgErr: any) {
        // Guaranteed fallback on ANY schema mismatch so is_online & latency_ms ALWAYS persist in PostgreSQL
        try {
          await pool.query(
            `UPDATE devices SET is_online = $2, latency_ms = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
            [patch.id, isOnline, safeLatency]
          );
        } catch (fallbackErr1) {
          try {
            await pool.query(
              `UPDATE devices SET is_online = $2, latency_ms = $3 WHERE id = $1`,
              [patch.id, isOnline, safeLatency]
            );
          } catch (fallbackErr2) {
            console.error('[DB updateDevicesPingTelemetryBatch PG error]', pgErr, fallbackErr1, fallbackErr2);
          }
        }
      }
    }
  }

  return resultMap;
}

export async function updateDevicePingTelemetry(
  id: string,
  telemetry: Omit<DevicePingTelemetryUpdate, 'id'>
): Promise<any | null> {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;
  await updateDevicesPingTelemetryBatch([{ id: cleanId, ...telemetry }]);
  return getDeviceById(cleanId);
}

export async function deleteDevice(id: string): Promise<boolean> {
  const cleanId = (id || '').trim();
  if (!cleanId) return false;

  const store = loadFallbackStore();
  if (Array.isArray(store.devices)) {
    store.devices = store.devices.filter((d: any) => d.id !== cleanId);
    saveFallbackStore(store);
  }

  // Remove from network_data.json
  try {
    const netPath = path.join(process.cwd(), 'backend', 'network_data.json');
    if (fs.existsSync(netPath)) {
      const netData = JSON.parse(fs.readFileSync(netPath, 'utf-8'));
      if (Array.isArray(netData.devices)) {
        netData.devices = netData.devices.filter((d: any) => d.id !== cleanId);
      }
      if (Array.isArray(netData.topology_links)) {
        netData.topology_links = netData.topology_links.filter(
          (l: any) => l.source !== cleanId && l.target !== cleanId
        );
      }
      if (netData.ports && netData.ports[cleanId]) {
        delete netData.ports[cleanId];
      }
      fs.writeFileSync(netPath, JSON.stringify(netData, null, 2), 'utf-8');
    }
  } catch (err) {
    console.warn('[DB deleteDevice network_data.json sync notice]', err);
  }

  // PostgreSQL delete
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query('DELETE FROM devices WHERE id = $1', [cleanId]);
      await pool.query('DELETE FROM device_sticky_notes WHERE device_id = $1', [cleanId]);
    } catch (e) {
      console.error('[DB deleteDevice in PostgreSQL error]', e);
    }
  }

  return true;
}

// -------------------------------------------------------------
// Device Groups
// -------------------------------------------------------------
export async function getDeviceGroups(): Promise<any[]> {
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM device_groups ORDER BY created_at ASC');
      return res.rows.map((r) => {
        const devIds = typeof r.device_ids === 'string' ? JSON.parse(r.device_ids) : (r.device_ids || []);
        const srvIds = typeof r.server_ids === 'string' ? JSON.parse(r.server_ids) : (r.server_ids || []);
        return {
          id: r.id,
          name: r.name,
          description: r.description,
          color: r.color,
          icon: r.icon,
          deviceIds: devIds,
          device_ids: devIds,
          serverIds: srvIds,
          server_ids: srvIds,
          tags: Array.isArray(r.tags) ? r.tags : (typeof r.tags === 'string' ? JSON.parse(r.tags || '[]') : []),
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        };
      });
    } catch (e) {
      console.error('[DB Query Error in getDeviceGroups]', e);
    }
  }
  return (loadFallbackStore().device_groups || []).map((g: any) => {
    const devIds = g.deviceIds || g.device_ids || [];
    const srvIds = g.serverIds || g.server_ids || [];
    return {
      ...g,
      deviceIds: devIds,
      device_ids: devIds,
      serverIds: srvIds,
      server_ids: srvIds,
      tags: Array.isArray(g.tags) ? g.tags : [],
    };
  });
}

export async function saveDeviceGroups(groups: any[]): Promise<void> {
  const normalized = (groups || []).map((g: any) => {
    const devIds = g.deviceIds || g.device_ids || [];
    const srvIds = g.serverIds || g.server_ids || [];
    return {
      id: g.id,
      name: g.name,
      description: g.description || '',
      color: g.color || 'indigo',
      icon: g.icon || 'FolderTree',
      deviceIds: devIds,
      device_ids: devIds,
      serverIds: srvIds,
      server_ids: srvIds,
      tags: Array.isArray(g.tags) ? g.tags : [],
      createdAt: g.createdAt || g.created_at || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  });

  const store = loadFallbackStore();
  store.device_groups = normalized;
  saveFallbackStore(store);

  if (isPostgresReady && pool) {
    try {
      const client = await pool.connect();
      await client.query('BEGIN');
      await client.query('DELETE FROM device_groups');
      for (const g of normalized) {
        await client.query(
          `INSERT INTO device_groups (id, name, description, color, icon, device_ids, server_ids, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            g.id,
            g.name,
            g.description,
            g.color,
            g.icon,
            JSON.stringify(g.deviceIds),
            JSON.stringify(g.serverIds),
            g.createdAt,
            g.updatedAt,
          ]
        );
      }
      await client.query('COMMIT');
      client.release();
    } catch (e) {
      console.error('[DB Query Error in saveDeviceGroups]', e);
    }
  }
}

// -------------------------------------------------------------
// Active Directory Config & LDAP Persistence Engine
// -------------------------------------------------------------
function resolveAdBindPasswordForServer(rawPass: any): string {
  const s = typeof rawPass === 'string' ? rawPass : '';
  if (!s || s === '••••••••••••') return '';
  if (s.startsWith('enc:v1:')) {
    return decryptServerSecret(s);
  }
  return s;
}

export function sanitizeAdConfigForClient(cfg: any): any {
  if (!cfg || typeof cfg !== 'object') {
    return { ...DEFAULT_AD_CONFIG, bindPasswordSet: false };
  }
  const hasPassword = Boolean(
    (typeof cfg.bindPassword === 'string' && cfg.bindPassword.length > 0 && cfg.bindPassword !== '••••••••••••') ||
    (typeof cfg.bind_password === 'string' && cfg.bind_password.length > 0 && cfg.bind_password !== '••••••••••••') ||
    cfg.bindPasswordSet
  );
  return {
    ...cfg,
    bindPassword: hasPassword ? '••••••••••••' : '',
    bind_password: hasPassword ? '••••••••••••' : '',
    bindPasswordSet: hasPassword,
  };
}

export function normalizeADConfig(cfg: any, existingFallback?: any): any {
  const cleanExisting = existingFallback && !isLegacyMockAdSeed(existingFallback) ? existingFallback : null;
  const base = cleanExisting || DEFAULT_AD_CONFIG;

  if (!cfg || typeof cfg !== 'object' || isLegacyMockAdSeed(cfg)) {
    return cleanExisting ? { ...cleanExisting } : { ...DEFAULT_AD_CONFIG };
  }

  const useSsl = cfg.useSsl !== undefined
    ? Boolean(cfg.useSsl)
    : (cfg.use_ssl !== undefined ? Boolean(cfg.use_ssl) : (Number(cfg.port) === 636));
  const port = Number(cfg.port) || (useSsl ? 636 : 389);

  const pickString = (primary: any, secondary: any, fallbackVal: any): string => {
    if (primary !== undefined && primary !== null) return String(primary).trim();
    if (secondary !== undefined && secondary !== null) return String(secondary).trim();
    if (fallbackVal !== undefined && fallbackVal !== null) return String(fallbackVal).trim();
    return '';
  };

  const domain = pickString(cfg.domain, undefined, base.domain);
  const server = pickString(cfg.server, cfg.host, base.server);
  const baseDn = pickString(cfg.baseDn, cfg.base_dn, base.baseDn ?? base.base_dn);
  const bindUser = pickString(cfg.bindUser, cfg.bind_user, base.bindUser ?? base.bind_user);
  const userSearchBase = pickString(cfg.userSearchBase, cfg.user_search_base, base.userSearchBase ?? base.user_search_base);
  const groupSearchBase = pickString(cfg.groupSearchBase, cfg.group_search_base, base.groupSearchBase ?? base.group_search_base);

  const incomingPass = cfg.bindPassword !== undefined
    ? String(cfg.bindPassword)
    : (cfg.bind_password !== undefined ? String(cfg.bind_password) : undefined);

  let bindPassword = '';
  if (incomingPass === undefined || incomingPass === '••••••••••••') {
    bindPassword = resolveAdBindPasswordForServer(base.bindPassword ?? base.bind_password);
  } else if (incomingPass === '') {
    // Allow clearing password if user intentionally cleared bindUser or set clearBindPassword; otherwise preserve existing
    if (cfg.clearBindPassword === true || bindUser === '') {
      bindPassword = '';
    } else {
      bindPassword = resolveAdBindPasswordForServer(base.bindPassword ?? base.bind_password);
    }
  } else {
    bindPassword = resolveAdBindPasswordForServer(incomingPass);
  }

  const syncedGroups = Array.isArray(cfg.syncedGroups)
    ? cfg.syncedGroups
    : (Array.isArray(base.syncedGroups) ? base.syncedGroups : []);

  const syncedUsers = Array.isArray(cfg.syncedUsers)
    ? cfg.syncedUsers
    : (Array.isArray(base.syncedUsers) ? base.syncedUsers : []);

  return {
    ...base,
    ...cfg,
    enabled: cfg.enabled !== undefined ? Boolean(cfg.enabled) : Boolean(base.enabled),
    domain,
    server,
    port,
    useSsl,
    use_ssl: useSsl,
    baseDn,
    base_dn: baseDn,
    bindUser,
    bind_user: bindUser,
    bindPassword,
    bind_password: bindPassword,
    userSearchBase,
    user_search_base: userSearchBase,
    groupSearchBase,
    group_search_base: groupSearchBase,
    syncIntervalMinutes: Number(cfg.syncIntervalMinutes ?? cfg.sync_interval_min) || base.syncIntervalMinutes || 15,
    sync_interval_min: Number(cfg.syncIntervalMinutes ?? cfg.sync_interval_min) || base.syncIntervalMinutes || 15,
    autoSync: cfg.autoSync !== undefined ? Boolean(cfg.autoSync) : (cfg.auto_sync !== undefined ? Boolean(cfg.auto_sync) : true),
    auto_sync: cfg.autoSync !== undefined ? Boolean(cfg.autoSync) : (cfg.auto_sync !== undefined ? Boolean(cfg.auto_sync) : true),
    lastSyncStatus: cfg.lastSyncStatus || cfg.last_sync_status || base.lastSyncStatus || 'idle',
    lastSyncMessage: cfg.lastSyncMessage !== undefined ? String(cfg.lastSyncMessage || '') : (cfg.last_sync_message !== undefined ? String(cfg.last_sync_message || '') : (base.lastSyncMessage || '')),
    lastSyncTime: cfg.lastSyncTime !== undefined ? cfg.lastSyncTime : (cfg.last_sync_time !== undefined ? cfg.last_sync_time : (base.lastSyncTime || null)),
    syncedGroups,
    syncedUsers,
  };
}

export async function getActiveDirectoryConfig(): Promise<any> {
  await ensurePostgresConnection();
  let loadedCfg: any = null;
  let loadedFromPostgres = false;

  if (isPostgresReady && pool) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ad_config (
          id VARCHAR(64) PRIMARY KEY,
          config_data JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);
      const res = await pool.query("SELECT config_data FROM ad_config WHERE id = 'primary' LIMIT 1");
      if (res.rows.length > 0) {
        const raw = res.rows[0].config_data;
        loadedCfg = safeParseJsonValue(raw, null);
        loadedFromPostgres = Boolean(loadedCfg);
      }
    } catch (e: any) {
      console.error('[DB Query Error getActiveDirectoryConfig]', e?.message || e);
      throw new Error(`PostgreSQL error while reading Active Directory configuration: ${e?.message || e}`);
    }
  }

  if (!loadedFromPostgres) {
    const store = loadFallbackStore();
    if (store.ad_config && !isLegacyMockAdSeed(store.ad_config)) {
      loadedCfg = store.ad_config;
    }
  }

  if (!loadedCfg || isLegacyMockAdSeed(loadedCfg)) {
    return { ...DEFAULT_AD_CONFIG };
  }

  return normalizeADConfig(loadedCfg);
}

export async function saveActiveDirectoryConfig(
  config: any,
  options?: { preserveSyncedObjects?: boolean }
): Promise<any> {
  await ensurePostgresConnection();
  const existing = await getActiveDirectoryConfig().catch(() => null);

  let payloadToNormalize = config && typeof config === 'object' ? { ...config } : {};
  if (options?.preserveSyncedObjects && existing && !isLegacyMockAdSeed(existing)) {
    payloadToNormalize.syncedGroups = Array.isArray(existing.syncedGroups) ? existing.syncedGroups : [];
    payloadToNormalize.syncedUsers = Array.isArray(existing.syncedUsers) ? existing.syncedUsers : [];
    if (payloadToNormalize.lastSyncTime === undefined || payloadToNormalize.lastSyncTime === null) {
      payloadToNormalize.lastSyncTime = existing.lastSyncTime ?? null;
    }
    if (!payloadToNormalize.lastSyncStatus || payloadToNormalize.lastSyncStatus === 'idle') {
      payloadToNormalize.lastSyncStatus = existing.lastSyncStatus || 'idle';
    }
    if (!payloadToNormalize.lastSyncMessage) {
      payloadToNormalize.lastSyncMessage = existing.lastSyncMessage || '';
    }
  }

  const normalized = normalizeADConfig(payloadToNormalize, existing);

  // Encrypt bindPassword before persisting to PostgreSQL / disk store
  const plainBindPassword = normalized.bindPassword || '';
  const encryptedBindPassword = plainBindPassword
    ? (plainBindPassword.startsWith('enc:v1:') ? plainBindPassword : encryptServerSecret(plainBindPassword))
    : '';

  const storagePayload = {
    ...normalized,
    bindPassword: encryptedBindPassword,
    bind_password: encryptedBindPassword,
  };

  const postgresConfiguredInEnv = Boolean(
    process.env.DATABASE_URL ||
    process.env.DB_HOST ||
    process.env.DB_NAME ||
    process.env.DB_USER
  );

  if (isPostgresReady && pool) {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ad_config (
        id VARCHAR(64) PRIMARY KEY,
        config_data JSONB NOT NULL,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await pool.query(
      `INSERT INTO ad_config (id, config_data, updated_at)
       VALUES ('primary', $1, CURRENT_TIMESTAMP)
       ON CONFLICT (id) DO UPDATE SET
         config_data = EXCLUDED.config_data,
         updated_at = CURRENT_TIMESTAMP`,
      [JSON.stringify(storagePayload)]
    );
  } else if (postgresConfiguredInEnv) {
    throw new Error('PostgreSQL connection is not available; Active Directory configuration could not be persisted.');
  }

  // Keep local fallback store synchronized with encrypted storage payload
  try {
    const store = loadFallbackStore();
    store.ad_config = storagePayload;
    saveFallbackStore(store);
  } catch {}

  // Also persist to network_data.json so Python backend stays in sync
  try {
    const netDataPath = path.join(process.cwd(), 'backend', 'network_data.json');
    if (fs.existsSync(netDataPath)) {
      const raw = fs.readFileSync(netDataPath, 'utf-8');
      const netData = JSON.parse(raw);
      netData.active_directory = storagePayload;
      fs.writeFileSync(netDataPath, JSON.stringify(netData, null, 2), 'utf-8');
    }
  } catch {}

  return normalized;
}

// -------------------------------------------------------------
// General Panel Settings
// -------------------------------------------------------------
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
  defaultTheme: 'obsidian' | 'emerald' | 'cobalt' | 'rose' | 'amber' | 'light' | 'google-light' | 'google-dark';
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

export const DEFAULT_GENERAL_SETTINGS: PanelGeneralSettings = {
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
  telemetryRefreshIntervalSec: 10,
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

function sanitizeSessionMinutesSetting(rawVal: unknown, fallback: number): number {
  if (rawVal === undefined || rawVal === null || rawVal === '') return fallback;
  const num = Math.round(Number(rawVal));
  if (!Number.isFinite(num) || num < 0) return fallback;
  if (num === 0) return 0;
  return Math.max(5, Math.min(43200, num));
}

function normalizeGeneralSettingsOnRead(raw: Partial<PanelGeneralSettings> | null | undefined): PanelGeneralSettings {
  const merged = {
    ...DEFAULT_GENERAL_SETTINGS,
    ...(raw || {}),
  };
  return {
    ...merged,
    sessionInactivityTimeoutMin: sanitizeSessionMinutesSetting(
      raw?.sessionInactivityTimeoutMin,
      DEFAULT_GENERAL_SETTINGS.sessionInactivityTimeoutMin
    ),
    maxUserSessionTimeoutMin: sanitizeSessionMinutesSetting(
      raw?.maxUserSessionTimeoutMin,
      DEFAULT_GENERAL_SETTINGS.maxUserSessionTimeoutMin
    ),
    sessionTimeoutMode: merged.sessionTimeoutMode === 'fixed' ? 'fixed' : 'idle',
    allowUserSessionTimeoutOverride: merged.allowUserSessionTimeoutOverride !== false,
  };
}

let generalSettingsRamCache: { data: PanelGeneralSettings; expiresAt: number } | null = null;

export async function getGeneralSettings(): Promise<PanelGeneralSettings> {
  if (generalSettingsRamCache && generalSettingsRamCache.expiresAt > Date.now()) {
    return generalSettingsRamCache.data;
  }
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query(`SELECT settings FROM panel_general_settings WHERE id = 'default'`);
      if (res.rows.length > 0 && res.rows[0].settings) {
        const normalized = normalizeGeneralSettingsOnRead(res.rows[0].settings);
        generalSettingsRamCache = { data: normalized, expiresAt: Date.now() + HOT_META_CACHE_TTL_MS };
        return normalized;
      }
    } catch (e) {
      console.warn('[DB] Fallback to file store for general_settings:', e);
    }
  }
  const store = loadFallbackStore();
  const normalized = normalizeGeneralSettingsOnRead(store.general_settings || {});
  generalSettingsRamCache = { data: normalized, expiresAt: Date.now() + HOT_META_CACHE_TTL_MS };
  return normalized;
}

export async function saveGeneralSettings(settings: Partial<PanelGeneralSettings>, updatedBy: string = 'admin'): Promise<PanelGeneralSettings> {
  generalSettingsRamCache = null;
  const current = await getGeneralSettings();
  const store = loadFallbackStore();
  const resolvedDefaultSessionMin = sanitizeSessionMinutesSetting(
    settings.sessionInactivityTimeoutMin,
    current.sessionInactivityTimeoutMin ?? 60
  );
  const resolvedMaxUserSessionMin = sanitizeSessionMinutesSetting(
    settings.maxUserSessionTimeoutMin,
    current.maxUserSessionTimeoutMin ?? 10080
  );
  const updated: PanelGeneralSettings = {
    ...current,
    ...settings,
    panelPort: Number(settings.panelPort) || current.panelPort || 3000,
    panelTitle: String(settings.panelTitle || current.panelTitle).trim() || 'NetTopology Pro',
    panelSubtitle: String(settings.panelSubtitle !== undefined ? settings.panelSubtitle : current.panelSubtitle).trim(),
    logoType: (settings.logoType as any) || current.logoType || 'default',
    logoPreset: (settings.logoPreset as any) || current.logoPreset || 'network',
    logoCustomUrl: settings.logoCustomUrl !== undefined ? settings.logoCustomUrl : current.logoCustomUrl,
    faviconType: (settings.faviconType as any) || current.faviconType || 'default',
    faviconCustomUrl: settings.faviconCustomUrl !== undefined ? settings.faviconCustomUrl : (current.faviconCustomUrl || ''),
    faviconPreset: (settings.faviconPreset as any) || current.faviconPreset || 'network',
    defaultTheme: (settings.defaultTheme as any) || current.defaultTheme || 'obsidian',
    defaultLanguage: (settings.defaultLanguage as any) || current.defaultLanguage || 'fa',
    telemetryRefreshIntervalSec: settings.telemetryRefreshIntervalSec !== undefined && Number.isFinite(Number(settings.telemetryRefreshIntervalSec))
      ? Math.max(0, Number(settings.telemetryRefreshIntervalSec))
      : (current.telemetryRefreshIntervalSec ?? 10),
    sessionInactivityTimeoutMin: resolvedDefaultSessionMin,
    sessionTimeoutMode: (settings.sessionTimeoutMode === 'fixed' || settings.sessionTimeoutMode === 'idle')
      ? settings.sessionTimeoutMode
      : (current.sessionTimeoutMode === 'fixed' ? 'fixed' : 'idle'),
    allowUserSessionTimeoutOverride: settings.allowUserSessionTimeoutOverride !== undefined
      ? Boolean(settings.allowUserSessionTimeoutOverride)
      : (current.allowUserSessionTimeoutOverride ?? true),
    maxUserSessionTimeoutMin: resolvedMaxUserSessionMin,
    defaultDeviceProtocol: (settings.defaultDeviceProtocol as any) || current.defaultDeviceProtocol || 'ssh',
    systemDebugLogging: Boolean(settings.systemDebugLogging !== undefined ? settings.systemDebugLogging : current.systemDebugLogging),
    twoFactorEnabled: Boolean(settings.twoFactorEnabled !== undefined ? settings.twoFactorEnabled : (current.twoFactorEnabled || false)),
    twoFactorRememberDeviceEnabled: Boolean(settings.twoFactorRememberDeviceEnabled !== undefined ? settings.twoFactorRememberDeviceEnabled : (current.twoFactorRememberDeviceEnabled ?? true)),
    allowedAuthMethods: (settings.allowedAuthMethods as any) || current.allowedAuthMethods || 'both',
    loginVisualMode: (settings.loginVisualMode === 'image' || settings.loginVisualMode === 'animation')
      ? settings.loginVisualMode
      : (current.loginVisualMode || 'animation'),
    loginAnimationType: (settings.loginAnimationType === 'milky_way' || settings.loginAnimationType === 'globe' || settings.loginAnimationType === 'matrix')
      ? settings.loginAnimationType
      : (current.loginAnimationType || 'globe'),
    loginImageMode: (settings.loginImageMode === 'random' || settings.loginImageMode === 'selected')
      ? settings.loginImageMode
      : (current.loginImageMode || 'selected'),
    loginSelectedImageId: settings.loginSelectedImageId !== undefined
      ? String(settings.loginSelectedImageId)
      : (current.loginSelectedImageId || ''),
    loginUploadedImages: Array.isArray(settings.loginUploadedImages)
      ? settings.loginUploadedImages
      : (Array.isArray(current.loginUploadedImages) ? current.loginUploadedImages : []),
    serverTimezone: settings.serverTimezone !== undefined ? String(settings.serverTimezone).trim() : (current.serverTimezone || 'Asia/Tehran'),
    serverNtpServer: settings.serverNtpServer !== undefined ? String(settings.serverNtpServer).trim() : (current.serverNtpServer || 'ir.pool.ntp.org'),
    serverNtpEnabled: settings.serverNtpEnabled !== undefined ? Boolean(settings.serverNtpEnabled) : (current.serverNtpEnabled !== false),
    timeFormat: (settings.timeFormat as any) || current.timeFormat || '24h',
    updatedAt: new Date().toISOString(),
    updatedBy,
  };
  store.general_settings = updated;
  saveFallbackStore(store);

  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO panel_general_settings (id, settings, updated_at, updated_by)
         VALUES ('default', $1, CURRENT_TIMESTAMP, $2)
         ON CONFLICT (id) DO UPDATE SET
           settings = EXCLUDED.settings,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = EXCLUDED.updated_by`,
        [JSON.stringify(updated), updatedBy]
      );
    } catch (e) {
      console.error('[DB] Error saving general_settings to PostgreSQL:', e);
    }
  }

  generalSettingsRamCache = { data: updated, expiresAt: Date.now() + HOT_META_CACHE_TTL_MS };
  return updated;
}

// -------------------------------------------------------------
// Outgoing Email (SMTP) Configuration Storage
// -------------------------------------------------------------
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

export const DEFAULT_EMAIL_CONFIG: EmailConfig = {
  smtp_host: '',
  smtp_port: 587,
  smtp_secure: 'tls',
  smtp_user: '',
  smtp_pass: '',
  has_password: false,
  from_email: '',
  from_name: 'NetTopology Alerts',
  require_auth: true,
  reject_unauthorized: false,
  allow_self_signed: true,
  auth_method: 'auto',
};

export async function getEmailConfig(): Promise<EmailConfig> {
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query("SELECT config_data FROM email_config WHERE id = 'primary' LIMIT 1");
      if (res.rows.length > 0 && res.rows[0].config_data) {
        const raw = res.rows[0].config_data;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const allowSelfSigned = parsed.allow_self_signed !== undefined
          ? Boolean(parsed.allow_self_signed)
          : (parsed.reject_unauthorized !== undefined ? !parsed.reject_unauthorized : true);
        return {
          ...DEFAULT_EMAIL_CONFIG,
          ...parsed,
          allow_self_signed: allowSelfSigned,
          reject_unauthorized: !allowSelfSigned,
          auth_method: parsed.auth_method || 'auto',
          has_password: Boolean(parsed.smtp_pass && parsed.smtp_pass.trim().length > 0),
        };
      }
    } catch (e) {
      console.warn('[DB] Fallback to file store for email_config:', e);
    }
  }

  const store = loadFallbackStore();
  const cfg = store.email_config || DEFAULT_EMAIL_CONFIG;
  const allowSelfSigned = cfg.allow_self_signed !== undefined
    ? Boolean(cfg.allow_self_signed)
    : (cfg.reject_unauthorized !== undefined ? !cfg.reject_unauthorized : true);
  return {
    ...DEFAULT_EMAIL_CONFIG,
    ...cfg,
    allow_self_signed: allowSelfSigned,
    reject_unauthorized: !allowSelfSigned,
    auth_method: cfg.auth_method || 'auto',
    has_password: Boolean(cfg.smtp_pass && cfg.smtp_pass.trim().length > 0),
  };
}

export async function saveEmailConfig(config: Partial<EmailConfig>, updatedBy: string = 'admin'): Promise<EmailConfig> {
  const current = await getEmailConfig();
  const store = loadFallbackStore();

  // If new password is not provided or empty string, preserve current password
  let resolvedPassword = current.smtp_pass || '';
  if (config.smtp_pass !== undefined && config.smtp_pass !== null && config.smtp_pass.trim().length > 0) {
    resolvedPassword = config.smtp_pass.trim();
  }

  const allowSelfSigned = config.allow_self_signed !== undefined
    ? !!config.allow_self_signed
    : (config.reject_unauthorized !== undefined ? !config.reject_unauthorized : (current.allow_self_signed !== undefined ? !!current.allow_self_signed : !current.reject_unauthorized));

  const updated: EmailConfig = {
    smtp_host: config.smtp_host !== undefined ? config.smtp_host.trim() : current.smtp_host,
    smtp_port: Number(config.smtp_port) || current.smtp_port || 587,
    smtp_secure: config.smtp_secure || current.smtp_secure || 'tls',
    smtp_user: config.smtp_user !== undefined ? config.smtp_user.trim() : current.smtp_user,
    smtp_pass: resolvedPassword,
    has_password: Boolean(resolvedPassword && resolvedPassword.length > 0),
    from_email: config.from_email !== undefined ? config.from_email.trim() : current.from_email,
    from_name: config.from_name !== undefined ? config.from_name.trim() : current.from_name,
    require_auth: config.require_auth !== undefined ? !!config.require_auth : current.require_auth,
    reject_unauthorized: !allowSelfSigned,
    allow_self_signed: allowSelfSigned,
    auth_method: config.auth_method || current.auth_method || 'auto',
    updated_at: new Date().toISOString(),
    updated_by: updatedBy,
  };

  store.email_config = updated;
  saveFallbackStore(store);

  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO email_config (id, config_data, updated_at, updated_by)
         VALUES ('primary', $1, CURRENT_TIMESTAMP, $2)
         ON CONFLICT (id) DO UPDATE SET
           config_data = EXCLUDED.config_data,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = EXCLUDED.updated_by`,
        [JSON.stringify(updated), updatedBy]
      );
    } catch (e) {
      console.error('[DB] Error saving email_config to PostgreSQL:', e);
    }
  }

  return updated;
}

// -------------------------------------------------------------
// Telegram Alert & Incident Notification Configuration
// -------------------------------------------------------------

export interface TelegramAlertConfig {
  enabled: boolean;
  bot_token?: string;
  has_token?: boolean;
  chat_id: string; // @channel_username, -100xxx (channel/group), or numeric user id
  proxy_url?: string; // e.g. socks5://127.0.0.1:1080, http://proxy:8080, or custom reverse proxy URL
  notify_on_host_down: boolean;
  notify_on_port_down: boolean;
  notify_on_high_cpu: boolean;
  notify_on_backup_failure: boolean;
  notify_on_security_events: boolean;
  anti_flap_damping_sec: number; // default: 60 sec
  updated_at?: string;
  updated_by?: string;
}

export const DEFAULT_TELEGRAM_CONFIG: TelegramAlertConfig = {
  enabled: false,
  bot_token: '',
  has_token: false,
  chat_id: '',
  proxy_url: '',
  notify_on_host_down: true,
  notify_on_port_down: true,
  notify_on_high_cpu: true,
  notify_on_backup_failure: true,
  notify_on_security_events: true,
  anti_flap_damping_sec: 60,
  updated_at: '',
  updated_by: 'system',
};

export async function getTelegramConfig(): Promise<TelegramAlertConfig> {
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query("SELECT config_data FROM telegram_alert_config WHERE id = 'primary' LIMIT 1");
      if (res.rows.length > 0 && res.rows[0].config_data) {
        const raw = res.rows[0].config_data;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        let decryptedToken = '';
        if (parsed.encrypted_bot_token) {
          try {
            decryptedToken = decryptServerSecret(parsed.encrypted_bot_token);
          } catch {
            decryptedToken = parsed.encrypted_bot_token;
          }
        } else if (parsed.bot_token) {
          decryptedToken = parsed.bot_token;
        }

        return {
          ...DEFAULT_TELEGRAM_CONFIG,
          ...parsed,
          bot_token: decryptedToken,
          has_token: Boolean(decryptedToken && decryptedToken.trim().length > 0),
        };
      }
    } catch (e) {
      console.warn('[DB] Fallback to file store for telegram_config:', e);
    }
  }

  const store = loadFallbackStore();
  const cfg = store.telegram_config || DEFAULT_TELEGRAM_CONFIG;
  let decryptedToken = '';
  if ((cfg as any).encrypted_bot_token) {
    try {
      decryptedToken = decryptServerSecret((cfg as any).encrypted_bot_token);
    } catch {
      decryptedToken = (cfg as any).encrypted_bot_token;
    }
  } else if (cfg.bot_token) {
    decryptedToken = cfg.bot_token;
  }

  return {
    ...DEFAULT_TELEGRAM_CONFIG,
    ...cfg,
    bot_token: decryptedToken,
    has_token: Boolean(decryptedToken && decryptedToken.trim().length > 0),
  };
}

export async function saveTelegramConfig(config: Partial<TelegramAlertConfig>, updatedBy: string = 'admin'): Promise<TelegramAlertConfig> {
  const current = await getTelegramConfig();
  const store = loadFallbackStore();

  // If new token is not provided or empty string, preserve current token
  let resolvedToken = current.bot_token || '';
  if (config.bot_token !== undefined && config.bot_token !== null && config.bot_token.trim().length > 0) {
    resolvedToken = config.bot_token.trim();
  }

  // Encrypt token for zero-leak secure persistence at rest
  let encryptedToken = '';
  if (resolvedToken) {
    try {
      encryptedToken = encryptServerSecret(resolvedToken);
    } catch {
      encryptedToken = resolvedToken;
    }
  }

  const updated: TelegramAlertConfig = {
    enabled: config.enabled !== undefined ? Boolean(config.enabled) : current.enabled,
    bot_token: resolvedToken,
    has_token: Boolean(resolvedToken && resolvedToken.length > 0),
    chat_id: config.chat_id !== undefined ? String(config.chat_id).trim() : current.chat_id,
    proxy_url: config.proxy_url !== undefined ? String(config.proxy_url).trim() : (current.proxy_url || ''),
    notify_on_host_down: config.notify_on_host_down !== undefined ? Boolean(config.notify_on_host_down) : current.notify_on_host_down,
    notify_on_port_down: config.notify_on_port_down !== undefined ? Boolean(config.notify_on_port_down) : current.notify_on_port_down,
    notify_on_high_cpu: config.notify_on_high_cpu !== undefined ? Boolean(config.notify_on_high_cpu) : current.notify_on_high_cpu,
    notify_on_backup_failure: config.notify_on_backup_failure !== undefined ? Boolean(config.notify_on_backup_failure) : current.notify_on_backup_failure,
    notify_on_security_events: config.notify_on_security_events !== undefined ? Boolean(config.notify_on_security_events) : current.notify_on_security_events,
    anti_flap_damping_sec: Number(config.anti_flap_damping_sec) || current.anti_flap_damping_sec || 60,
    updated_at: new Date().toISOString(),
    updated_by: updatedBy,
  };

  // In stored JSON, store encrypted_bot_token and remove plain bot_token
  const recordToStore: any = {
    ...updated,
    encrypted_bot_token: encryptedToken,
  };
  delete recordToStore.bot_token;

  store.telegram_config = recordToStore;
  saveFallbackStore(store);

  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO telegram_alert_config (id, config_data, updated_at, updated_by)
         VALUES ('primary', $1, CURRENT_TIMESTAMP, $2)
         ON CONFLICT (id) DO UPDATE SET
           config_data = EXCLUDED.config_data,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = EXCLUDED.updated_by`,
        [JSON.stringify(recordToStore), updatedBy]
      );
    } catch (e) {
      console.error('[DB] Error saving telegram_alert_config to PostgreSQL:', e);
    }
  }

  return updated;
}

const DEFAULT_HELPDESK_NOTIFICATION_CONFIG: HelpdeskNotificationConfig = {
  enabled: false,
  sendEmail: false,
  sendInboxNotification: false,
  notifyOnConnectionFailure: true,
  notifyOnUnauthorizedAttempt: true,
  notifyOnRateLimitTripped: true,
  recipientMode: 'selected_users',
  recipientUserIds: [],
  recipientGroupIds: [],
  customEmails: [],
};

function normalizeHelpdeskNotificationConfig(raw: any): HelpdeskNotificationConfig {
  const modeRaw = String(raw?.recipientMode || DEFAULT_HELPDESK_NOTIFICATION_CONFIG.recipientMode);
  const recipientMode: HelpdeskNotificationRecipientMode =
    modeRaw === 'super_admins' ||
    modeRaw === 'selected_users' ||
    modeRaw === 'custom_emails' ||
    modeRaw === 'selected_and_custom'
      ? modeRaw
      : 'selected_users';

  const cleanStrList = (arr: any, maxItems = 100): string[] => {
    if (!Array.isArray(arr)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of arr) {
      const s = String(item || '').trim().slice(0, 200);
      if (!s) continue;
      const key = s.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(s);
      if (out.length >= maxItems) break;
    }
    return out;
  };

  const cleanEmailList = (arr: any): string[] => {
    return cleanStrList(arr, 50).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  };

  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_HELPDESK_NOTIFICATION_CONFIG.enabled,
    sendEmail: raw?.sendEmail !== undefined ? Boolean(raw.sendEmail) : DEFAULT_HELPDESK_NOTIFICATION_CONFIG.sendEmail,
    sendInboxNotification:
      raw?.sendInboxNotification !== undefined
        ? Boolean(raw.sendInboxNotification)
        : DEFAULT_HELPDESK_NOTIFICATION_CONFIG.sendInboxNotification,
    notifyOnConnectionFailure:
      raw?.notifyOnConnectionFailure !== undefined
        ? Boolean(raw.notifyOnConnectionFailure)
        : DEFAULT_HELPDESK_NOTIFICATION_CONFIG.notifyOnConnectionFailure,
    notifyOnUnauthorizedAttempt:
      raw?.notifyOnUnauthorizedAttempt !== undefined
        ? Boolean(raw.notifyOnUnauthorizedAttempt)
        : DEFAULT_HELPDESK_NOTIFICATION_CONFIG.notifyOnUnauthorizedAttempt,
    notifyOnRateLimitTripped:
      raw?.notifyOnRateLimitTripped !== undefined
        ? Boolean(raw.notifyOnRateLimitTripped)
        : DEFAULT_HELPDESK_NOTIFICATION_CONFIG.notifyOnRateLimitTripped,
    recipientMode,
    recipientUserIds: cleanStrList(raw?.recipientUserIds),
    recipientGroupIds: cleanStrList(raw?.recipientGroupIds),
    customEmails: cleanEmailList(raw?.customEmails),
    updated_at: raw?.updated_at ? String(raw.updated_at) : undefined,
    updated_by: raw?.updated_by ? String(raw.updated_by) : undefined,
  };
}

export async function getHelpdeskNotificationConfig(): Promise<HelpdeskNotificationConfig> {
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query(
        "SELECT config_data FROM helpdesk_notification_config WHERE id = 'primary' LIMIT 1"
      );
      if (res.rows.length > 0 && res.rows[0].config_data) {
        const raw = res.rows[0].config_data;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return normalizeHelpdeskNotificationConfig(parsed);
      }
    } catch (e) {
      console.warn('[DB] Fallback to file store for helpdesk_notification_config:', e);
    }
  }

  const store = loadFallbackStore();
  if (store.helpdesk_notification_config) {
    return normalizeHelpdeskNotificationConfig(store.helpdesk_notification_config);
  }
  return { ...DEFAULT_HELPDESK_NOTIFICATION_CONFIG };
}

export async function saveHelpdeskNotificationConfig(
  config: Partial<HelpdeskNotificationConfig>,
  updatedBy: string = 'admin'
): Promise<HelpdeskNotificationConfig> {
  const current = await getHelpdeskNotificationConfig();
  const merged = normalizeHelpdeskNotificationConfig({
    ...current,
    ...config,
    updated_at: new Date().toISOString(),
    updated_by: updatedBy,
  });

  const store = loadFallbackStore();
  store.helpdesk_notification_config = merged;
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO helpdesk_notification_config (id, config_data, updated_at, updated_by)
         VALUES ('primary', $1, CURRENT_TIMESTAMP, $2)
         ON CONFLICT (id) DO UPDATE SET
           config_data = EXCLUDED.config_data,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = EXCLUDED.updated_by`,
        [JSON.stringify(merged), updatedBy]
      );
    } catch (e) {
      console.error('[DB] Error saving helpdesk_notification_config to PostgreSQL:', e);
    }
  }

  return merged;
}

// -------------------------------------------------------------
// Automated Audit & Command Logs Scheduled Reporting Configuration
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
  selectedCategories: string[];
  includeCommands: boolean;
  minSeverity: 'all' | 'notice' | 'warning' | 'critical';
  statusFilter: 'all' | 'failed_only' | 'success_and_failed';
  timeframeHours: number;
  attachCsv: boolean;
  // Server Fleet Audit & Command Configuration
  includeServerCommands?: boolean;
  selectedServerChannels?: string[];
  selectedServerModules?: string[];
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

export const DEFAULT_AUDIT_EMAIL_IMAGICLE_CONFIG: AuditEmailImagicleConfig = {
  connectorId: '',
  connectorName: '',
  range: 'yesterday',
  from: '',
  to: '',
  scopeType: 'organization',
  departments: [],
  userKeys: [],
  callScopeFilter: 'all',
  callStatusFilter: 'all',
  minDurationSec: 0,
  includeZeroCallUsers: true,
  departmentSortBy: 'totalCalls',
  leaderboardTopN: 10,
  leaderboardMinInbound: 0,
  maxCallLogRows: 200,
  theme: 'executive_light',
  notes: '',
  attachHtml: true,
  sections: {
    executiveKpis: true,
    weeklyTrendChart: true,
    hourlyPeakChart: true,
    callBreakdownChart: true,
    departmentRanking: true,
    userLeaderboards: true,
    fullUsersDirectory: true,
    topExternalOrContacts: true,
    detailedCallLogs: true,
  },
};

export function sanitizeAuditEmailImagicleConfig(raw: any): AuditEmailImagicleConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const validRanges = new Set(['today', 'yesterday', '7d', '30d', '90d', '180d', 'custom']);
  const validScopes = new Set(['organization', 'departments', 'users']);
  const validCallScopes = new Set(['all', 'internal', 'external', 'external_outbound', 'external_inbound']);
  const validStatuses = new Set(['all', 'answered', 'missed']);
  const validDeptSorts = new Set(['totalCalls', 'missedRatePct', 'totalDurationSec', 'externalOutboundCalls']);
  const validThemes = new Set(['executive_light', 'dark_noc']);

  const range = validRanges.has(String(src.range || ''))
    ? (String(src.range) as AuditEmailImagicleConfig['range'])
    : DEFAULT_AUDIT_EMAIL_IMAGICLE_CONFIG.range;
  const scopeType = validScopes.has(String(src.scopeType || ''))
    ? (String(src.scopeType) as AuditEmailImagicleConfig['scopeType'])
    : DEFAULT_AUDIT_EMAIL_IMAGICLE_CONFIG.scopeType;
  const callScopeFilter = validCallScopes.has(String(src.callScopeFilter || ''))
    ? (String(src.callScopeFilter) as AuditEmailImagicleConfig['callScopeFilter'])
    : 'all';
  const callStatusFilter = validStatuses.has(String(src.callStatusFilter || ''))
    ? (String(src.callStatusFilter) as AuditEmailImagicleConfig['callStatusFilter'])
    : 'all';
  const departmentSortBy = validDeptSorts.has(String(src.departmentSortBy || ''))
    ? (String(src.departmentSortBy) as AuditEmailImagicleConfig['departmentSortBy'])
    : 'totalCalls';
  const theme = validThemes.has(String(src.theme || ''))
    ? (String(src.theme) as AuditEmailImagicleConfig['theme'])
    : 'executive_light';

  const cleanDate = (v: unknown): string => {
    const s = String(v || '').trim().slice(0, 32);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
  };

  const clampInt = (v: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };

  const cleanList = (arr: unknown, maxItems: number): string[] => {
    if (!Array.isArray(arr)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of arr) {
      const s = String(item || '').trim().slice(0, 120);
      if (!s || seen.has(s)) continue;
      seen.add(s);
      out.push(s);
      if (out.length >= maxItems) break;
    }
    return out;
  };

  const rawSec = src.sections && typeof src.sections === 'object' ? src.sections : {};
  const defSec = DEFAULT_AUDIT_EMAIL_IMAGICLE_CONFIG.sections;

  return {
    connectorId: String(src.connectorId || '').trim().slice(0, 120),
    connectorName: String(src.connectorName || '').trim().slice(0, 160),
    range,
    from: range === 'custom' ? cleanDate(src.from) : '',
    to: range === 'custom' ? cleanDate(src.to) : '',
    scopeType,
    departments: cleanList(src.departments, 100),
    userKeys: cleanList(src.userKeys, 50),
    callScopeFilter,
    callStatusFilter,
    minDurationSec: clampInt(src.minDurationSec, 0, 86400, 0),
    includeZeroCallUsers: src.includeZeroCallUsers !== undefined ? Boolean(src.includeZeroCallUsers) : true,
    departmentSortBy,
    leaderboardTopN: clampInt(src.leaderboardTopN, 5, 50, 10),
    leaderboardMinInbound: clampInt(src.leaderboardMinInbound, 0, 500, 0),
    maxCallLogRows: clampInt(src.maxCallLogRows, 25, 1000, 200),
    theme,
    notes: String(src.notes || '').trim().slice(0, 1000),
    attachHtml: src.attachHtml !== undefined ? Boolean(src.attachHtml) : true,
    sections: {
      executiveKpis: rawSec.executiveKpis !== undefined ? Boolean(rawSec.executiveKpis) : defSec.executiveKpis,
      weeklyTrendChart: rawSec.weeklyTrendChart !== undefined ? Boolean(rawSec.weeklyTrendChart) : defSec.weeklyTrendChart,
      hourlyPeakChart: rawSec.hourlyPeakChart !== undefined ? Boolean(rawSec.hourlyPeakChart) : defSec.hourlyPeakChart,
      callBreakdownChart: rawSec.callBreakdownChart !== undefined ? Boolean(rawSec.callBreakdownChart) : defSec.callBreakdownChart,
      departmentRanking: rawSec.departmentRanking !== undefined ? Boolean(rawSec.departmentRanking) : defSec.departmentRanking,
      userLeaderboards: rawSec.userLeaderboards !== undefined ? Boolean(rawSec.userLeaderboards) : defSec.userLeaderboards,
      fullUsersDirectory: rawSec.fullUsersDirectory !== undefined ? Boolean(rawSec.fullUsersDirectory) : defSec.fullUsersDirectory,
      topExternalOrContacts: rawSec.topExternalOrContacts !== undefined ? Boolean(rawSec.topExternalOrContacts) : defSec.topExternalOrContacts,
      detailedCallLogs: rawSec.detailedCallLogs !== undefined ? Boolean(rawSec.detailedCallLogs) : defSec.detailedCallLogs,
    },
  };
}

export const DEFAULT_AUDIT_EMAIL_TICKETING_CONFIG: AuditEmailTicketingConfig = {
  connectorId: '',
  connectorName: '',
  dateRangePreset: '7d',
  dateField: 'created',
  dateFrom: '',
  dateTo: '',
  technicians: [],
  statuses: [],
  priorities: [],
  groups: [],
  search: '',
  hideClosed: false,
  overdueOnly: false,
  unassignedOnly: false,
  unansweredOnly: false,
  maxTicketRows: 60,
  attachHtml: true,
  attachCsv: false,
  notes: '',
  sections: {
    executiveKpis: true,
    technicianRanking: true,
    statusAndPriorityBreakdown: true,
    tagsSummary: true,
    overdueAndReopened: true,
    topTimeConsuming: true,
    recentTicketsTable: true,
  },
};

export const DEFAULT_AUDIT_EMAIL_ASSETS_CONFIG: AuditEmailAssetsConfig = {
  connectorId: '',
  connectorName: '',
  dataSourceMode: 'auto',
  assetTypes: [],
  states: [],
  departments: [],
  sites: [],
  assignedUsers: [],
  assignmentFilter: 'all',
  warrantyFilter: 'all',
  search: '',
  maxAssetRows: 100,
  attachHtml: true,
  attachCsv: false,
  notes: '',
  sections: {
    executiveKpis: true,
    stateBreakdown: true,
    assetTypesBreakdown: true,
    departmentBreakdown: true,
    topAssetHolders: true,
    warrantyAlerts: true,
    assetsInventoryTable: true,
  },
};

export function normalizeAuditEmailReportType(raw: unknown): AuditEmailReportType {
  if (raw === 'voip_imagicle') return 'voip_imagicle';
  if (raw === 'servicedesk_tickets') return 'servicedesk_tickets';
  if (raw === 'servicedesk_assets') return 'servicedesk_assets';
  return 'audit_fleet';
}

export function sanitizeAuditEmailTicketingConfig(raw: any): AuditEmailTicketingConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const validRanges = new Set(['today', 'yesterday', '7d', '14d', '30d', '90d', '180d', '1y', 'all', 'custom']);
  const dateRangePreset = validRanges.has(String(src.dateRangePreset || ''))
    ? (String(src.dateRangePreset) as AuditEmailTicketingConfig['dateRangePreset'])
    : DEFAULT_AUDIT_EMAIL_TICKETING_CONFIG.dateRangePreset;
  const dateField: 'created' | 'lastResponse' =
    src.dateField === 'lastResponse' ? 'lastResponse' : 'created';

  const cleanDate = (v: unknown): string => {
    const s = String(v || '').trim().slice(0, 32);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
  };

  const clampInt = (v: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };

  const cleanList = (arr: unknown, maxItems: number): string[] => {
    if (!Array.isArray(arr)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of arr) {
      const s = String(item || '').trim().slice(0, 120);
      if (!s || seen.has(s)) continue;
      seen.add(s);
      out.push(s);
      if (out.length >= maxItems) break;
    }
    return out;
  };

  const rawSec = src.sections && typeof src.sections === 'object' ? src.sections : {};
  const defSec = DEFAULT_AUDIT_EMAIL_TICKETING_CONFIG.sections;

  return {
    connectorId: String(src.connectorId || '').trim().slice(0, 120),
    connectorName: String(src.connectorName || '').trim().slice(0, 160),
    dateRangePreset,
    dateField,
    dateFrom: dateRangePreset === 'custom' ? cleanDate(src.dateFrom) : '',
    dateTo: dateRangePreset === 'custom' ? cleanDate(src.dateTo) : '',
    technicians: cleanList(src.technicians, 100),
    statuses: cleanList(src.statuses, 50),
    priorities: cleanList(src.priorities, 30),
    groups: cleanList(src.groups, 50),
    search: String(src.search || '').trim().slice(0, 160),
    hideClosed: Boolean(src.hideClosed),
    overdueOnly: Boolean(src.overdueOnly),
    unassignedOnly: Boolean(src.unassignedOnly),
    unansweredOnly: Boolean(src.unansweredOnly),
    maxTicketRows: clampInt(src.maxTicketRows, 10, 300, 60),
    attachHtml: src.attachHtml !== undefined ? Boolean(src.attachHtml) : true,
    attachCsv: Boolean(src.attachCsv),
    notes: String(src.notes || '').trim().slice(0, 1000),
    sections: {
      executiveKpis: rawSec.executiveKpis !== undefined ? Boolean(rawSec.executiveKpis) : defSec.executiveKpis,
      technicianRanking: rawSec.technicianRanking !== undefined ? Boolean(rawSec.technicianRanking) : defSec.technicianRanking,
      statusAndPriorityBreakdown:
        rawSec.statusAndPriorityBreakdown !== undefined
          ? Boolean(rawSec.statusAndPriorityBreakdown)
          : defSec.statusAndPriorityBreakdown,
      tagsSummary: rawSec.tagsSummary !== undefined ? Boolean(rawSec.tagsSummary) : defSec.tagsSummary,
      overdueAndReopened: rawSec.overdueAndReopened !== undefined ? Boolean(rawSec.overdueAndReopened) : defSec.overdueAndReopened,
      topTimeConsuming: rawSec.topTimeConsuming !== undefined ? Boolean(rawSec.topTimeConsuming) : defSec.topTimeConsuming,
      recentTicketsTable: rawSec.recentTicketsTable !== undefined ? Boolean(rawSec.recentTicketsTable) : defSec.recentTicketsTable,
    },
  };
}

export function sanitizeAuditEmailAssetsConfig(raw: any): AuditEmailAssetsConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const validSources = new Set(['auto', 'live_sdp', 'database_cache']);
  const validAssign = new Set(['all', 'assigned', 'unassigned']);
  const validWarranty = new Set(['all', 'expired', 'expiring_soon', 'expired_or_soon']);

  const dataSourceMode = validSources.has(String(src.dataSourceMode || ''))
    ? (String(src.dataSourceMode) as AuditEmailAssetsConfig['dataSourceMode'])
    : 'auto';
  const assignmentFilter = validAssign.has(String(src.assignmentFilter || ''))
    ? (String(src.assignmentFilter) as AuditEmailAssetsConfig['assignmentFilter'])
    : 'all';
  const warrantyFilter = validWarranty.has(String(src.warrantyFilter || ''))
    ? (String(src.warrantyFilter) as AuditEmailAssetsConfig['warrantyFilter'])
    : 'all';

  const clampInt = (v: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };

  const cleanList = (arr: unknown, maxItems: number): string[] => {
    if (!Array.isArray(arr)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of arr) {
      const s = String(item || '').trim().slice(0, 120);
      if (!s || seen.has(s)) continue;
      seen.add(s);
      out.push(s);
      if (out.length >= maxItems) break;
    }
    return out;
  };

  const rawSec = src.sections && typeof src.sections === 'object' ? src.sections : {};
  const defSec = DEFAULT_AUDIT_EMAIL_ASSETS_CONFIG.sections;

  return {
    connectorId: String(src.connectorId || '').trim().slice(0, 120),
    connectorName: String(src.connectorName || '').trim().slice(0, 160),
    dataSourceMode,
    assetTypes: cleanList(src.assetTypes, 100),
    states: cleanList(src.states, 50),
    departments: cleanList(src.departments, 100),
    sites: cleanList(src.sites, 100),
    assignedUsers: cleanList(src.assignedUsers, 100),
    assignmentFilter,
    warrantyFilter,
    search: String(src.search || '').trim().slice(0, 160),
    maxAssetRows: clampInt(src.maxAssetRows, 10, 500, 100),
    attachHtml: src.attachHtml !== undefined ? Boolean(src.attachHtml) : true,
    attachCsv: Boolean(src.attachCsv),
    notes: String(src.notes || '').trim().slice(0, 1000),
    sections: {
      executiveKpis: rawSec.executiveKpis !== undefined ? Boolean(rawSec.executiveKpis) : defSec.executiveKpis,
      stateBreakdown: rawSec.stateBreakdown !== undefined ? Boolean(rawSec.stateBreakdown) : defSec.stateBreakdown,
      assetTypesBreakdown: rawSec.assetTypesBreakdown !== undefined ? Boolean(rawSec.assetTypesBreakdown) : defSec.assetTypesBreakdown,
      departmentBreakdown: rawSec.departmentBreakdown !== undefined ? Boolean(rawSec.departmentBreakdown) : defSec.departmentBreakdown,
      topAssetHolders: rawSec.topAssetHolders !== undefined ? Boolean(rawSec.topAssetHolders) : defSec.topAssetHolders,
      warrantyAlerts: rawSec.warrantyAlerts !== undefined ? Boolean(rawSec.warrantyAlerts) : defSec.warrantyAlerts,
      assetsInventoryTable: rawSec.assetsInventoryTable !== undefined ? Boolean(rawSec.assetsInventoryTable) : defSec.assetsInventoryTable,
    },
  };
}

export const DEFAULT_AUDIT_REPORT_SCHEDULE: AuditReportScheduleConfig = {
  reportType: 'audit_fleet',
  reportLanguage: 'en',
  enabled: false,
  recipients: [],
  frequency: 'daily',
  timeOfDay: '08:00',
  dayOfWeek: 1, // Monday
  dayOfMonth: 1,
  reportTitle: 'NetTopology Enterprise Audit & Activity Report',
  selectedCategories: [
    'user_management',
    'rbac_policy',
    'device_inventory',
    'backup_recovery',
    'topology_network',
    'port_interface',
    'system_auth',
  ],
  includeCommands: true,
  minSeverity: 'all',
  statusFilter: 'all',
  timeframeHours: 24,
  attachCsv: false,
  includeServerCommands: true,
  selectedServerChannels: [
    'SSH_SHELL',
    'REMOTE_DESKTOP_RDP',
    'REMOTE_DESKTOP_VNC',
    '3DOTS_ACTION',
    'API_DISPATCH',
  ],
  selectedServerModules: [],
  selectedServerIds: [],
  serverRiskFilter: 'all',
  imagicleConfig: { ...DEFAULT_AUDIT_EMAIL_IMAGICLE_CONFIG },
  ticketingConfig: { ...DEFAULT_AUDIT_EMAIL_TICKETING_CONFIG },
  assetsConfig: { ...DEFAULT_AUDIT_EMAIL_ASSETS_CONFIG },
};

export async function getAllAuditEmailReports(): Promise<AuditReportScheduleConfig[]> {
  const reportsMap = new Map<string, AuditReportScheduleConfig>();

  if (isPostgresReady && pool) {
    try {
      const res = await pool.query(
        "SELECT id, config_data, updated_at, updated_by FROM audit_report_schedule ORDER BY updated_at DESC"
      );
      for (const row of res.rows) {
        if (!row.config_data) continue;
        const raw = row.config_data;
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const reportId = row.id || parsed.id || 'primary';
        const reportType: AuditEmailReportType = normalizeAuditEmailReportType(parsed.reportType);
        reportsMap.set(reportId, {
          ...DEFAULT_AUDIT_REPORT_SCHEDULE,
          ...parsed,
          id: reportId,
          reportType,
          reportLanguage: parsed.reportLanguage === 'fa' ? 'fa' : parsed.reportLanguage === 'en' ? 'en' : undefined,
          imagicleConfig: parsed.imagicleConfig
            ? sanitizeAuditEmailImagicleConfig(parsed.imagicleConfig)
            : { ...DEFAULT_AUDIT_EMAIL_IMAGICLE_CONFIG },
          ticketingConfig: parsed.ticketingConfig
            ? sanitizeAuditEmailTicketingConfig(parsed.ticketingConfig)
            : { ...DEFAULT_AUDIT_EMAIL_TICKETING_CONFIG },
          assetsConfig: parsed.assetsConfig
            ? sanitizeAuditEmailAssetsConfig(parsed.assetsConfig)
            : { ...DEFAULT_AUDIT_EMAIL_ASSETS_CONFIG },
          recipients: Array.isArray(parsed.recipients) ? parsed.recipients : [],
          selectedCategories: Array.isArray(parsed.selectedCategories)
            ? parsed.selectedCategories
            : DEFAULT_AUDIT_REPORT_SCHEDULE.selectedCategories,
          updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : parsed.updated_at,
          updated_by: row.updated_by || parsed.updated_by || 'admin',
        });
      }
    } catch (e) {
      console.warn('[DB] Error querying audit_report_schedule from PostgreSQL:', e);
    }
  }

  // Load from fallback store
  const store = loadFallbackStore();
  const fallbackList: any[] = Array.isArray(store.audit_email_reports)
    ? store.audit_email_reports
    : store.audit_report_schedule
    ? [store.audit_report_schedule]
    : [];

  for (const item of fallbackList) {
    const reportId = item.id || 'primary';
    if (!reportsMap.has(reportId)) {
      const reportType: AuditEmailReportType = normalizeAuditEmailReportType(item.reportType);
      reportsMap.set(reportId, {
        ...DEFAULT_AUDIT_REPORT_SCHEDULE,
        ...item,
        id: reportId,
        reportType,
        reportLanguage: item.reportLanguage === 'fa' ? 'fa' : item.reportLanguage === 'en' ? 'en' : undefined,
        imagicleConfig: item.imagicleConfig
          ? sanitizeAuditEmailImagicleConfig(item.imagicleConfig)
          : { ...DEFAULT_AUDIT_EMAIL_IMAGICLE_CONFIG },
        ticketingConfig: item.ticketingConfig
          ? sanitizeAuditEmailTicketingConfig(item.ticketingConfig)
          : { ...DEFAULT_AUDIT_EMAIL_TICKETING_CONFIG },
        assetsConfig: item.assetsConfig
          ? sanitizeAuditEmailAssetsConfig(item.assetsConfig)
          : { ...DEFAULT_AUDIT_EMAIL_ASSETS_CONFIG },
        recipients: Array.isArray(item.recipients) ? item.recipients : [],
        selectedCategories: Array.isArray(item.selectedCategories)
          ? item.selectedCategories
          : DEFAULT_AUDIT_REPORT_SCHEDULE.selectedCategories,
      });
    }
  }

  if (reportsMap.size === 0) {
    reportsMap.set('primary', { ...DEFAULT_AUDIT_REPORT_SCHEDULE, id: 'primary' });
  }

  return Array.from(reportsMap.values());
}

export async function getAuditEmailReportById(id: string): Promise<AuditReportScheduleConfig | null> {
  const all = await getAllAuditEmailReports();
  return all.find((r) => r.id === id) || null;
}

export async function saveAuditEmailReport(
  config: Partial<AuditReportScheduleConfig>,
  updatedBy: string = 'admin'
): Promise<AuditReportScheduleConfig> {
  const store = loadFallbackStore();
  const id = (config.id && config.id.trim().length > 0)
    ? config.id.trim().slice(0, 120)
    : `report-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

  const existing = (await getAuditEmailReportById(id)) || DEFAULT_AUDIT_REPORT_SCHEDULE;
  const resolvedReportType: AuditEmailReportType =
    config.reportType !== undefined
      ? normalizeAuditEmailReportType(config.reportType)
      : normalizeAuditEmailReportType(existing.reportType);

  const resolvedLanguage: 'fa' | 'en' | undefined =
    config.reportLanguage === 'fa' || config.reportLanguage === 'en'
      ? config.reportLanguage
      : existing.reportLanguage;

  const validFrequencies = new Set(['hourly', 'daily', 'weekly', 'monthly']);
  const resolvedFrequency = validFrequencies.has(String(config.frequency || ''))
    ? (String(config.frequency) as AuditReportScheduleConfig['frequency'])
    : existing.frequency;

  const rawTime = String(config.timeOfDay ?? existing.timeOfDay ?? '08:00').trim();
  const resolvedTimeOfDay = /^([01]\d|2[0-3]):[0-5]\d$/.test(rawTime) ? rawTime : '08:00';
  const resolvedDayOfWeek = Math.min(6, Math.max(0, Math.round(Number(config.dayOfWeek ?? existing.dayOfWeek ?? 1) || 0)));
  const resolvedDayOfMonth = Math.min(31, Math.max(1, Math.round(Number(config.dayOfMonth ?? existing.dayOfMonth ?? 1) || 1)));

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const resolvedRecipients = Array.isArray(config.recipients)
    ? Array.from(
        new Set(
          config.recipients
            .map((r: any) => String(r || '').trim().replace(/[\r\n]+/g, ''))
            .filter((r: string) => r.length <= 254 && emailRegex.test(r))
        )
      ).slice(0, 50)
    : existing.recipients;

  const cleanTitle = config.reportTitle !== undefined
    ? String(config.reportTitle || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200)
    : existing.reportTitle;

  const updated: AuditReportScheduleConfig = {
    ...existing,
    ...config,
    id,
    reportType: resolvedReportType,
    reportLanguage: resolvedLanguage,
    frequency: resolvedFrequency,
    timeOfDay: resolvedTimeOfDay,
    dayOfWeek: resolvedDayOfWeek,
    dayOfMonth: resolvedDayOfMonth,
    reportTitle: cleanTitle,
    recipients: resolvedRecipients,
    selectedCategories: Array.isArray(config.selectedCategories)
      ? config.selectedCategories
      : existing.selectedCategories,
    includeServerCommands: config.includeServerCommands !== undefined
      ? Boolean(config.includeServerCommands)
      : (existing.includeServerCommands !== undefined ? existing.includeServerCommands : true),
    selectedServerChannels: Array.isArray(config.selectedServerChannels)
      ? config.selectedServerChannels.map((c: any) => String(c).trim()).filter(Boolean)
      : (existing.selectedServerChannels || ['SSH_SHELL', 'REMOTE_DESKTOP_RDP', 'REMOTE_DESKTOP_VNC', '3DOTS_ACTION', 'API_DISPATCH']),
    selectedServerModules: Array.isArray(config.selectedServerModules)
      ? config.selectedServerModules.map((m: any) => String(m).trim()).filter(Boolean)
      : (existing.selectedServerModules || []),
    selectedServerIds: Array.isArray(config.selectedServerIds)
      ? config.selectedServerIds.map((s: any) => String(s).trim()).filter(Boolean)
      : (existing.selectedServerIds || []),
    serverRiskFilter: config.serverRiskFilter || existing.serverRiskFilter || 'all',
    imagicleConfig: config.imagicleConfig !== undefined
      ? sanitizeAuditEmailImagicleConfig(config.imagicleConfig)
      : existing.imagicleConfig
      ? sanitizeAuditEmailImagicleConfig(existing.imagicleConfig)
      : { ...DEFAULT_AUDIT_EMAIL_IMAGICLE_CONFIG },
    ticketingConfig: config.ticketingConfig !== undefined
      ? sanitizeAuditEmailTicketingConfig(config.ticketingConfig)
      : existing.ticketingConfig
      ? sanitizeAuditEmailTicketingConfig(existing.ticketingConfig)
      : { ...DEFAULT_AUDIT_EMAIL_TICKETING_CONFIG },
    assetsConfig: config.assetsConfig !== undefined
      ? sanitizeAuditEmailAssetsConfig(config.assetsConfig)
      : existing.assetsConfig
      ? sanitizeAuditEmailAssetsConfig(existing.assetsConfig)
      : { ...DEFAULT_AUDIT_EMAIL_ASSETS_CONFIG },
    updated_at: new Date().toISOString(),
    updated_by: updatedBy,
  };

  if (!Array.isArray(store.audit_email_reports)) {
    store.audit_email_reports = [];
  }
  const idx = store.audit_email_reports.findIndex((r: any) => r.id === id);
  if (idx >= 0) {
    store.audit_email_reports[idx] = updated;
  } else {
    store.audit_email_reports.unshift(updated);
  }

  if (id === 'primary' || store.audit_email_reports.length === 1) {
    store.audit_report_schedule = updated;
  }

  saveFallbackStore(store);

  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO audit_report_schedule (id, config_data, updated_at, updated_by)
         VALUES ($1, $2, CURRENT_TIMESTAMP, $3)
         ON CONFLICT (id) DO UPDATE SET
           config_data = EXCLUDED.config_data,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = EXCLUDED.updated_by`,
        [id, JSON.stringify(updated), updatedBy]
      );
    } catch (e) {
      console.error('[DB] Error saving audit email report to PostgreSQL:', e);
    }
  }

  return updated;
}

export async function deleteAuditEmailReport(id: string): Promise<boolean> {
  const store = loadFallbackStore();
  if (Array.isArray(store.audit_email_reports)) {
    store.audit_email_reports = store.audit_email_reports.filter((r: any) => r.id !== id);
  }
  if (store.audit_report_schedule && store.audit_report_schedule.id === id) {
    store.audit_report_schedule = store.audit_email_reports?.[0] || DEFAULT_AUDIT_REPORT_SCHEDULE;
  }
  saveFallbackStore(store);

  if (isPostgresReady && pool) {
    try {
      await pool.query('DELETE FROM audit_report_schedule WHERE id = $1', [id]);
    } catch (e) {
      console.error('[DB] Error deleting audit email report from PostgreSQL:', e);
    }
  }

  return true;
}

export async function getAuditReportSchedule(): Promise<AuditReportScheduleConfig> {
  const all = await getAllAuditEmailReports();
  return all[0] || DEFAULT_AUDIT_REPORT_SCHEDULE;
}

export async function saveAuditReportSchedule(
  config: Partial<AuditReportScheduleConfig>,
  updatedBy: string = 'admin'
): Promise<AuditReportScheduleConfig> {
  return saveAuditEmailReport({ ...config, id: config.id || 'primary' }, updatedBy);
}

// -------------------------------------------------------------
// Audit Logs Storage
// -------------------------------------------------------------
export async function getAuditLogs(limit: number = 100): Promise<any[]> {
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT $1', [limit]);
      return res.rows;
    } catch (e) {
      console.error('[DB Query Error]', e);
    }
  }
  const store = loadFallbackStore();
  return store.audit_logs.slice(-limit).reverse();
}

export async function addAuditLog(log: any): Promise<void> {
  const record = {
    id: log.id || `log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: log.timestamp || new Date().toISOString(),
    user_name: log.userName || log.user_name || 'System',
    action: log.action || 'Event',
    category: log.category || 'general',
    target: log.target || '',
    status: log.status || 'info',
    details: typeof log.details === 'object' ? JSON.stringify(log.details) : String(log.details || ''),
    ip_address: log.ipAddress || log.ip_address || '127.0.0.1',
    user_agent: log.userAgent || log.user_agent || '',
  };

  const store = loadFallbackStore();
  store.audit_logs.push(record);
  if (store.audit_logs.length > 2000) {
    store.audit_logs = store.audit_logs.slice(-2000);
  }
  saveFallbackStore(store);

  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO audit_logs (id, timestamp, user_name, action, category, target, status, details, ip_address, user_agent)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          record.id,
          record.timestamp,
          record.user_name,
          record.action,
          record.category,
          record.target,
          record.status,
          record.details,
          record.ip_address,
          record.user_agent,
        ]
      );
    } catch (e) {
      console.error('[DB Query Error]', e);
    }
  }
}

export type LoginAuditOutcome =
  | 'login_success'
  | 'login_failed'
  | 'login_blocked'
  | '2fa_challenge'
  | 'logout';

export type LoginAuditAuthMethod = 'local' | 'ad' | '2fa' | 'trusted_device';

export interface ParsedUserAgentInfo {
  browserName: string;
  browserVersion: string;
  browserLabel: string;
  osName: string;
  osVersion: string;
  osLabel: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'api_client' | 'unknown';
  rawUserAgent: string;
}

export function normalizeAuditIpAddress(rawIp: string | null | undefined): string {
  if (!rawIp || typeof rawIp !== 'string') return 'Unknown';
  const first = rawIp.split(',')[0].trim();
  if (!first) return 'Unknown';
  if (first.startsWith('::ffff:')) {
    return first.slice(7);
  }
  return first;
}

export function parseUserAgentDetails(rawUa: string | null | undefined): ParsedUserAgentInfo {
  const ua = (rawUa || '').trim();
  if (!ua) {
    return {
      browserName: 'Unknown',
      browserVersion: '',
      browserLabel: 'Unknown',
      osName: 'Unknown',
      osVersion: '',
      osLabel: 'Unknown',
      deviceType: 'unknown',
      rawUserAgent: '',
    };
  }

  // 1. Detect OS & Device Type
  let osName = 'Unknown';
  let osVersion = '';
  let deviceType: ParsedUserAgentInfo['deviceType'] = 'desktop';

  if (/iPad/i.test(ua)) {
    osName = 'iPadOS';
    const m = ua.match(/OS (\d+[_\.]\d+)/i);
    if (m) osVersion = m[1].replace(/_/g, '.');
    deviceType = 'tablet';
  } else if (/iPhone|iPod/i.test(ua)) {
    osName = 'iOS';
    const m = ua.match(/OS (\d+[_\.]\d+)/i);
    if (m) osVersion = m[1].replace(/_/g, '.');
    deviceType = 'mobile';
  } else if (/Android/i.test(ua)) {
    osName = 'Android';
    const m = ua.match(/Android\s+(\d+(?:\.\d+)?)/i);
    if (m) osVersion = m[1];
    deviceType = /Mobile/i.test(ua) ? 'mobile' : 'tablet';
  } else if (/Windows NT 10\.0/i.test(ua)) {
    osName = 'Windows';
    osVersion = '10/11';
    deviceType = 'desktop';
  } else if (/Windows NT 6\.3/i.test(ua)) {
    osName = 'Windows';
    osVersion = '8.1';
    deviceType = 'desktop';
  } else if (/Windows NT 6\.2/i.test(ua)) {
    osName = 'Windows';
    osVersion = '8';
    deviceType = 'desktop';
  } else if (/Windows NT 6\.1/i.test(ua)) {
    osName = 'Windows';
    osVersion = '7';
    deviceType = 'desktop';
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    osName = 'macOS';
    const m = ua.match(/Mac OS X\s+(\d+[_\.]\d+(?:[_\.]\d+)?)/i);
    if (m) osVersion = m[1].replace(/_/g, '.');
    deviceType = 'desktop';
  } else if (/CrOS/i.test(ua)) {
    osName = 'ChromeOS';
    deviceType = 'desktop';
  } else if (/Ubuntu/i.test(ua)) {
    osName = 'Ubuntu Linux';
    deviceType = 'desktop';
  } else if (/Linux/i.test(ua)) {
    osName = 'Linux';
    deviceType = 'desktop';
  }

  // 2. Detect Browser / Client
  let browserName = 'Unknown';
  let browserVersion = '';

  const edg = ua.match(/EdgA?\/(\d+(?:\.\d+)?)/);
  const opr = ua.match(/(?:OPR|Opera)\/(\d+(?:\.\d+)?)/);
  const samsung = ua.match(/SamsungBrowser\/(\d+(?:\.\d+)?)/);
  const yandex = ua.match(/YaBrowser\/(\d+(?:\.\d+)?)/);
  const firefox = ua.match(/(?:Firefox|FxiOS)\/(\d+(?:\.\d+)?)/);
  const chrome = ua.match(/(?:Chrome|CriOS)\/(\d+(?:\.\d+)?)/);
  const safariVer = ua.match(/Version\/(\d+(?:\.\d+)?).*Safari\//);
  const curlMatch = ua.match(/curl\/(\d+(?:\.\d+)?)/i);
  const postmanMatch = ua.match(/PostmanRuntime\/(\d+(?:\.\d+)?)/i);
  const pythonMatch = ua.match(/python-requests\/(\d+(?:\.\d+)?)/i);
  const nodeMatch = ua.match(/(?:node-fetch|undici|axios)(?:\/(\d+(?:\.\d+)?))?/i);

  if (edg) {
    browserName = 'Microsoft Edge';
    browserVersion = edg[1];
  } else if (opr) {
    browserName = 'Opera';
    browserVersion = opr[1];
  } else if (samsung) {
    browserName = 'Samsung Internet';
    browserVersion = samsung[1];
  } else if (yandex) {
    browserName = 'Yandex Browser';
    browserVersion = yandex[1];
  } else if (firefox) {
    browserName = 'Mozilla Firefox';
    browserVersion = firefox[1];
  } else if (chrome && !/Chromium/i.test(ua)) {
    browserName = 'Google Chrome';
    browserVersion = chrome[1];
  } else if (/Chromium\/(\d+(?:\.\d+)?)/.test(ua)) {
    browserName = 'Chromium';
    browserVersion = ua.match(/Chromium\/(\d+(?:\.\d+)?)/)?.[1] || '';
  } else if (safariVer) {
    browserName = 'Apple Safari';
    browserVersion = safariVer[1];
  } else if (/Safari\//i.test(ua)) {
    browserName = 'Apple Safari';
  } else if (curlMatch) {
    browserName = 'cURL CLI';
    browserVersion = curlMatch[1];
    deviceType = 'api_client';
    if (osName === 'Unknown') osName = 'CLI / Shell';
  } else if (postmanMatch) {
    browserName = 'Postman';
    browserVersion = postmanMatch[1];
    deviceType = 'api_client';
  } else if (pythonMatch) {
    browserName = 'Python Client';
    browserVersion = pythonMatch[1];
    deviceType = 'api_client';
  } else if (nodeMatch) {
    browserName = 'Node HTTP Client';
    browserVersion = nodeMatch[1] || '';
    deviceType = 'api_client';
    if (osName === 'Unknown') osName = 'Node.js';
  } else if (/NetTopology/i.test(ua)) {
    browserName = 'NetTopology Service';
    deviceType = 'api_client';
  } else {
    browserName = ua.slice(0, 36);
  }

  const browserLabel = browserVersion ? `${browserName} ${browserVersion.split('.')[0]}` : browserName;
  const osLabel = osVersion ? `${osName} ${osVersion}` : osName;

  return {
    browserName,
    browserVersion,
    browserLabel,
    osName,
    osVersion,
    osLabel,
    deviceType,
    rawUserAgent: ua,
  };
}

function classifyAuthAuditRow(row: any): {
  outcome: LoginAuditOutcome | null;
  authMethod: LoginAuditAuthMethod;
  trustedBypass: boolean;
} {
  const action = String(row?.action || '');
  const actionLower = action.toLowerCase();
  const targetLower = String(row?.target || '').toLowerCase();
  const detailsLower = String(row?.details || '').toLowerCase();

  const isAuthTarget =
    targetLower === 'auth gateway' ||
    targetLower.startsWith('ad dc') ||
    actionLower.includes('login') ||
    actionLower.includes('logout') ||
    actionLower.includes('two-factor') ||
    actionLower.includes('ورود') ||
    actionLower.includes('اکتیو دایرکتوری');

  if (!isAuthTarget) {
    return { outcome: null, authMethod: 'local', trustedBypass: false };
  }

  let authMethod: LoginAuditAuthMethod = 'local';
  const trustedBypass =
    actionLower.includes('trusted device') || detailsLower.includes('trusted device');

  if (trustedBypass) {
    authMethod = targetLower.startsWith('ad dc') || actionLower.includes('ad)') ? 'ad' : 'trusted_device';
  } else if (
    targetLower.startsWith('ad dc') ||
    actionLower.includes('active directory') ||
    actionLower.includes('اکتیو دایرکتوری')
  ) {
    authMethod = 'ad';
  } else if (actionLower.includes('two-factor') || actionLower.includes('2fa')) {
    authMethod = '2fa';
  }

  // Note: ignore redundant "Trusted Device (2FA Bypassed)" log when immediately paired or classify clearly
  if (actionLower === 'user logout') {
    return { outcome: 'logout', authMethod, trustedBypass: false };
  }

  if (
    actionLower.includes('blocked') ||
    actionLower.includes('rate limit') ||
    actionLower.includes('مسدودسازی')
  ) {
    return { outcome: 'login_blocked', authMethod, trustedBypass: false };
  }

  if (
    actionLower.includes('failed') ||
    actionLower.includes('ناموفق')
  ) {
    return { outcome: 'login_failed', authMethod, trustedBypass: false };
  }

  if (actionLower.includes('challenge initiated')) {
    return { outcome: '2fa_challenge', authMethod: '2fa', trustedBypass: false };
  }

  if (
    actionLower.includes('successful user login') ||
    actionLower.includes('user login success') ||
    actionLower.includes('active directory login success') ||
    actionLower.includes('successful two-factor authentication login') ||
    actionLower.includes('resilient authentication') ||
    actionLower.includes('احراز هویت منعطف')
  ) {
    return { outcome: 'login_success', authMethod, trustedBypass };
  }

  // Bypass notification itself precedes User Login Success / Active Directory Login Success by <1ms; treat it separately or fold cleanly
  if (actionLower.includes('trusted device (2fa bypassed')) {
    return { outcome: null, authMethod, trustedBypass: true };
  }

  return { outcome: null, authMethod, trustedBypass: false };
}

export async function getUserLoginReports(options: {
  timeframe?: 'all' | '1h' | '24h' | '7d' | '30d';
  username?: string;
  outcome?: string;
  authMethod?: string;
  search?: string;
  limit?: number;
} = {}): Promise<{
  summary: {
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
  };
  users: Array<{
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
    ips: Array<{
      ip: string;
      count: number;
      successCount: number;
      failedCount: number;
      lastSeenAt: string;
    }>;
    browsers: Array<{
      label: string;
      browserName: string;
      osLabel: string;
      deviceType: string;
      count: number;
      lastSeenAt: string;
    }>;
    authMethods: LoginAuditAuthMethod[];
  }>;
  events: Array<{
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
    deviceType: ParsedUserAgentInfo['deviceType'];
    rawUserAgent: string;
  }>;
}> {
  await ensurePostgresConnection();

  const scanLimit = Math.min(Math.max(Number(options.limit) || 5000, 100), 10000);
  let rawRows: any[] = [];

  if (isPostgresReady && pool) {
    try {
      const res = await pool.query(
        `SELECT id, timestamp, user_name, action, category, target, status, details, ip_address, user_agent
         FROM audit_logs
         WHERE category = 'security'
            OR target = 'Auth Gateway'
            OR target LIKE 'AD DC%'
         ORDER BY timestamp DESC
         LIMIT $1`,
        [scanLimit]
      );
      rawRows = res.rows || [];
    } catch (e) {
      console.error('[DB Query Error in getUserLoginReports]', e);
    }
  }

  if (rawRows.length === 0) {
    const store = loadFallbackStore();
    rawRows = [...(store.audit_logs || [])]
      .filter((r: any) => {
        if (!r) return false;
        const cat = String(r.category || '').toLowerCase();
        const tgt = String(r.target || '');
        return cat === 'security' || tgt === 'Auth Gateway' || tgt.startsWith('AD DC');
      })
      .sort((a: any, b: any) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime())
      .slice(0, scanLimit);
  }

  // Enrich with safe identity metadata from local + AD directory (zero secrets)
  const directoryMap = new Map<string, { username: string; fullName: string; role: string; userType: 'local' | 'ad'; status: string }>();
  try {
    const localUsers = await getAllUsers();
    for (const u of localUsers || []) {
      if (!u?.username) continue;
      directoryMap.set(String(u.username).trim().toLowerCase(), {
        username: String(u.username).trim(),
        fullName: u.fullName || u.username,
        role: u.role || 'Operator',
        userType: u.userType === 'ad' ? 'ad' : 'local',
        status: u.status || 'active',
      });
    }
  } catch {}

  try {
    const adCfg = await getActiveDirectoryConfig();
    const synced: any[] = Array.isArray(adCfg?.syncedUsers) ? adCfg.syncedUsers : [];
    for (const u of synced) {
      const keys = [u?.email, u?.samAccountName, u?.dn].filter((x) => typeof x === 'string' && x.trim());
      for (const k of keys) {
        const lower = String(k).trim().toLowerCase();
        if (!directoryMap.has(lower)) {
          directoryMap.set(lower, {
            username: u.email || u.samAccountName || String(k),
            fullName: u.displayName || u.samAccountName || String(k),
            role: u.title || 'Domain User (AD)',
            userType: 'ad',
            status: u.enabled === false ? 'disabled' : 'active',
          });
        }
      }
    }
  } catch {}

  // Timeframe window
  const nowMs = Date.now();
  const tf = options.timeframe || 'all';
  let cutoffMs = 0;
  if (tf === '1h') cutoffMs = nowMs - 3600 * 1000;
  else if (tf === '24h') cutoffMs = nowMs - 24 * 3600 * 1000;
  else if (tf === '7d') cutoffMs = nowMs - 7 * 24 * 3600 * 1000;
  else if (tf === '30d') cutoffMs = nowMs - 30 * 24 * 3600 * 1000;

  const parsedEvents: Array<{
    id: string;
    timestamp: string;
    username: string;
    fullName: string;
    role: string;
    userType: 'local' | 'ad' | 'unknown';
    accountStatus: string;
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
    deviceType: ParsedUserAgentInfo['deviceType'];
    rawUserAgent: string;
  }> = [];

  for (const row of rawRows) {
    const classified = classifyAuthAuditRow(row);
    if (!classified.outcome) continue;

    const tsIso =
      row.timestamp instanceof Date
        ? row.timestamp.toISOString()
        : String(row.timestamp || new Date().toISOString());
    const tsMs = new Date(tsIso).getTime();
    if (cutoffMs > 0 && (!Number.isFinite(tsMs) || tsMs < cutoffMs)) {
      continue;
    }

    const rawUsername = String(row.user_name || row.userName || 'Unknown').trim() || 'Unknown';
    const cleanLookupKey = rawUsername.toLowerCase();
    const baseLookupKey = cleanLookupKey.includes('@')
      ? cleanLookupKey.split('@')[0]
      : cleanLookupKey.includes('\\')
      ? cleanLookupKey.split('\\')[1]
      : cleanLookupKey;
    const dirMatch = directoryMap.get(cleanLookupKey) || directoryMap.get(baseLookupKey);

    const ipAddress = normalizeAuditIpAddress(row.ip_address || row.ipAddress);
    const uaInfo = parseUserAgentDetails(row.user_agent || row.userAgent);

    parsedEvents.push({
      id: String(row.id || `auth-${tsMs}-${Math.random().toString(36).slice(2, 6)}`),
      timestamp: tsIso,
      username: dirMatch?.username || rawUsername,
      fullName: dirMatch?.fullName || rawUsername,
      role: dirMatch?.role || (classified.authMethod === 'ad' ? 'Domain User (AD)' : 'Unregistered / External'),
      userType: dirMatch?.userType || (classified.authMethod === 'ad' ? 'ad' : 'unknown'),
      accountStatus: dirMatch?.status || 'active',
      outcome: classified.outcome,
      authMethod: classified.authMethod,
      trustedBypass: classified.trustedBypass,
      status: String(row.status || 'info'),
      action: String(row.action || ''),
      target: String(row.target || 'Auth Gateway'),
      details: String(row.details || ''),
      ipAddress,
      browserName: uaInfo.browserName,
      browserVersion: uaInfo.browserVersion,
      browserLabel: uaInfo.browserLabel,
      osName: uaInfo.osName,
      osVersion: uaInfo.osVersion,
      osLabel: uaInfo.osLabel,
      deviceType: uaInfo.deviceType,
      rawUserAgent: uaInfo.rawUserAgent,
    });
  }

  // Apply optional filters (username, outcome, authMethod, search)
  const filterUsername = (options.username || '').trim().toLowerCase();
  const filterOutcome = (options.outcome || '').trim().toLowerCase();
  const filterMethod = (options.authMethod || '').trim().toLowerCase();
  const filterSearch = (options.search || '').trim().toLowerCase();

  const filteredEvents = parsedEvents.filter((ev) => {
    if (filterUsername && filterUsername !== 'all' && ev.username.toLowerCase() !== filterUsername) {
      return false;
    }
    if (filterOutcome && filterOutcome !== 'all') {
      if (filterOutcome === 'failed_or_blocked') {
        if (ev.outcome !== 'login_failed' && ev.outcome !== 'login_blocked') return false;
      } else if (ev.outcome !== filterOutcome) {
        return false;
      }
    }
    if (filterMethod && filterMethod !== 'all' && ev.authMethod !== filterMethod) {
      return false;
    }
    if (filterSearch) {
      const hay = [
        ev.username,
        ev.fullName,
        ev.role,
        ev.ipAddress,
        ev.browserLabel,
        ev.osLabel,
        ev.action,
        ev.details,
        ev.rawUserAgent,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(filterSearch)) return false;
    }
    return true;
  });

  // Aggregate per user across filtered events
  const userMap = new Map<
    string,
    {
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
      ipMap: Map<string, { ip: string; count: number; successCount: number; failedCount: number; lastSeenAt: string }>;
      browserMap: Map<string, { label: string; browserName: string; osLabel: string; deviceType: string; count: number; lastSeenAt: string }>;
      authMethodsSet: Set<LoginAuditAuthMethod>;
    }
  >();

  const uniqueIpsSet = new Set<string>();
  const uniqueBrowsersSet = new Set<string>();
  let successfulLogins = 0;
  let failedAttempts = 0;
  let blockedAttempts = 0;
  let twoFactorChallenges = 0;
  let logoutEvents = 0;

  for (const ev of filteredEvents) {
    if (ev.ipAddress && ev.ipAddress !== 'Unknown') uniqueIpsSet.add(ev.ipAddress);
    if (ev.browserLabel && ev.browserLabel !== 'Unknown') uniqueBrowsersSet.add(ev.browserLabel);

    if (ev.outcome === 'login_success') successfulLogins += 1;
    else if (ev.outcome === 'login_failed') failedAttempts += 1;
    else if (ev.outcome === 'login_blocked') blockedAttempts += 1;
    else if (ev.outcome === '2fa_challenge') twoFactorChallenges += 1;
    else if (ev.outcome === 'logout') logoutEvents += 1;

    const uKey = ev.username.toLowerCase();
    let entry = userMap.get(uKey);
    if (!entry) {
      entry = {
        username: ev.username,
        fullName: ev.fullName,
        role: ev.role,
        userType: ev.userType,
        accountStatus: ev.accountStatus,
        totalLogins: 0,
        failedAttempts: 0,
        blockedAttempts: 0,
        twoFactorChallenges: 0,
        trustedBypassCount: 0,
        logoutCount: 0,
        totalEvents: 0,
        firstLoginAt: null,
        lastLoginAt: null,
        lastEventAt: ev.timestamp,
        lastFailedAt: null,
        lastIp: ev.ipAddress,
        lastBrowser: ev.browserLabel,
        lastOs: ev.osLabel,
        lastDeviceType: ev.deviceType,
        lastUserAgent: ev.rawUserAgent,
        lastAuthMethod: ev.authMethod,
        lastOutcome: ev.outcome,
        lastAction: ev.action,
        ipMap: new Map(),
        browserMap: new Map(),
        authMethodsSet: new Set(),
      };
      userMap.set(uKey, entry);
    }

    entry.totalEvents += 1;
    entry.authMethodsSet.add(ev.authMethod);

    if (new Date(ev.timestamp).getTime() > new Date(entry.lastEventAt).getTime()) {
      entry.lastEventAt = ev.timestamp;
      entry.lastIp = ev.ipAddress;
      entry.lastBrowser = ev.browserLabel;
      entry.lastOs = ev.osLabel;
      entry.lastDeviceType = ev.deviceType;
      entry.lastUserAgent = ev.rawUserAgent;
      entry.lastAuthMethod = ev.authMethod;
      entry.lastOutcome = ev.outcome;
      entry.lastAction = ev.action;
    }

    if (ev.outcome === 'login_success') {
      entry.totalLogins += 1;
      if (ev.trustedBypass) entry.trustedBypassCount += 1;
      if (!entry.lastLoginAt || new Date(ev.timestamp).getTime() > new Date(entry.lastLoginAt).getTime()) {
        entry.lastLoginAt = ev.timestamp;
        entry.lastIp = ev.ipAddress;
        entry.lastBrowser = ev.browserLabel;
        entry.lastOs = ev.osLabel;
        entry.lastDeviceType = ev.deviceType;
        entry.lastUserAgent = ev.rawUserAgent;
      }
      if (!entry.firstLoginAt || new Date(ev.timestamp).getTime() < new Date(entry.firstLoginAt).getTime()) {
        entry.firstLoginAt = ev.timestamp;
      }
    } else if (ev.outcome === 'login_failed') {
      entry.failedAttempts += 1;
      if (!entry.lastFailedAt || new Date(ev.timestamp).getTime() > new Date(entry.lastFailedAt).getTime()) {
        entry.lastFailedAt = ev.timestamp;
      }
    } else if (ev.outcome === 'login_blocked') {
      entry.blockedAttempts += 1;
      if (!entry.lastFailedAt || new Date(ev.timestamp).getTime() > new Date(entry.lastFailedAt).getTime()) {
        entry.lastFailedAt = ev.timestamp;
      }
    } else if (ev.outcome === '2fa_challenge') {
      entry.twoFactorChallenges += 1;
    } else if (ev.outcome === 'logout') {
      entry.logoutCount += 1;
    }

    // Track distinct IPs for this user
    let ipEntry = entry.ipMap.get(ev.ipAddress);
    if (!ipEntry) {
      ipEntry = {
        ip: ev.ipAddress,
        count: 0,
        successCount: 0,
        failedCount: 0,
        lastSeenAt: ev.timestamp,
      };
      entry.ipMap.set(ev.ipAddress, ipEntry);
    }
    ipEntry.count += 1;
    if (ev.outcome === 'login_success') ipEntry.successCount += 1;
    if (ev.outcome === 'login_failed' || ev.outcome === 'login_blocked') ipEntry.failedCount += 1;
    if (new Date(ev.timestamp).getTime() > new Date(ipEntry.lastSeenAt).getTime()) {
      ipEntry.lastSeenAt = ev.timestamp;
    }

    // Track distinct Browser + OS combinations for this user
    const browserKey = `${ev.browserLabel} | ${ev.osLabel}`;
    let bEntry = entry.browserMap.get(browserKey);
    if (!bEntry) {
      bEntry = {
        label: ev.browserLabel,
        browserName: ev.browserName,
        osLabel: ev.osLabel,
        deviceType: ev.deviceType,
        count: 0,
        lastSeenAt: ev.timestamp,
      };
      entry.browserMap.set(browserKey, bEntry);
    }
    bEntry.count += 1;
    if (new Date(ev.timestamp).getTime() > new Date(bEntry.lastSeenAt).getTime()) {
      bEntry.lastSeenAt = ev.timestamp;
    }
  }

  const users = Array.from(userMap.values())
    .map((u) => ({
      username: u.username,
      fullName: u.fullName,
      role: u.role,
      userType: u.userType,
      accountStatus: u.accountStatus,
      totalLogins: u.totalLogins,
      failedAttempts: u.failedAttempts,
      blockedAttempts: u.blockedAttempts,
      twoFactorChallenges: u.twoFactorChallenges,
      trustedBypassCount: u.trustedBypassCount,
      logoutCount: u.logoutCount,
      totalEvents: u.totalEvents,
      firstLoginAt: u.firstLoginAt,
      lastLoginAt: u.lastLoginAt,
      lastEventAt: u.lastEventAt,
      lastFailedAt: u.lastFailedAt,
      lastIp: u.lastIp,
      lastBrowser: u.lastBrowser,
      lastOs: u.lastOs,
      lastDeviceType: u.lastDeviceType,
      lastUserAgent: u.lastUserAgent,
      lastAuthMethod: u.lastAuthMethod,
      lastOutcome: u.lastOutcome,
      lastAction: u.lastAction,
      ips: Array.from(u.ipMap.values()).sort(
        (a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime()
      ),
      browsers: Array.from(u.browserMap.values()).sort(
        (a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime()
      ),
      authMethods: Array.from(u.authMethodsSet),
    }))
    .sort((a, b) => {
      const aTime = new Date(a.lastLoginAt || a.lastEventAt).getTime();
      const bTime = new Date(b.lastLoginAt || b.lastEventAt).getTime();
      return bTime - aTime;
    });

  const uniqueLoggedInUsers = users.filter((u) => u.totalLogins > 0).length;

  return {
    summary: {
      totalEvents: filteredEvents.length,
      successfulLogins,
      failedAttempts,
      blockedAttempts,
      twoFactorChallenges,
      logoutEvents,
      uniqueUsers: users.length,
      uniqueLoggedInUsers,
      uniqueIps: uniqueIpsSet.size,
      uniqueBrowsers: uniqueBrowsersSet.size,
    },
    users,
    events: filteredEvents.map(({ accountStatus: _acc, ...rest }) => rest),
  };
}

// -------------------------------------------------------------
// 11.A2. Authentication IP & User Blocklist (Authoritative PG + Fallback)
// -------------------------------------------------------------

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

export function extractBaseUsernameForBlockMatch(raw: string): string {
  const clean = (raw || '').trim().toLowerCase();
  if (!clean) return '';
  if (clean.includes('\\')) {
    const parts = clean.split('\\');
    return (parts[parts.length - 1] || '').trim();
  }
  if (clean.includes('@')) {
    return (clean.split('@')[0] || '').trim();
  }
  return clean;
}

export function normalizeAndValidateBlockTarget(
  targetType: AuthBlockTargetType,
  rawValue: string
): { valid: boolean; targetValue: string; displayValue: string; error?: string; errorFa?: string } {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      targetValue: '',
      displayValue: '',
      error: targetType === 'ip' ? 'IP address is required.' : 'Username is required.',
      errorFa: targetType === 'ip' ? 'وارد کردن آدرس IP الزامی است.' : 'وارد کردن نام کاربری الزامی است.',
    };
  }

  if (targetType === 'ip') {
    const normalized = normalizeAuditIpAddress(trimmed);
    if (!normalized || normalized === 'Unknown' || net.isIP(normalized) === 0) {
      return {
        valid: false,
        targetValue: normalized,
        displayValue: trimmed,
        error: `Invalid IP address format: "${trimmed}". Provide a valid IPv4 or IPv6 address.`,
        errorFa: `فرمت آدرس IP نامعتبر است: «${trimmed}». لطفاً یک آدرس IPv4 یا IPv6 معتبر وارد کنید.`,
      };
    }
    return {
      valid: true,
      targetValue: normalized.toLowerCase(),
      displayValue: normalized,
    };
  }

  // 'user'
  if (trimmed.toLowerCase() === 'unknown' || trimmed.length > 200) {
    return {
      valid: false,
      targetValue: '',
      displayValue: trimmed,
      error: `Invalid username target: "${trimmed}".`,
      errorFa: `شناسه کاربری نامعتبر است: «${trimmed}».`,
    };
  }

  return {
    valid: true,
    targetValue: trimmed.toLowerCase(),
    displayValue: trimmed,
  };
}

function mapBlocklistRowToEntry(row: any, nowMs: number = Date.now()): AuthBlocklistEntry {
  const rawActive = row.is_active !== undefined ? Boolean(row.is_active) : Boolean(row.isActive);
  const expiresAtIso = row.expires_at
    ? new Date(row.expires_at).toISOString()
    : row.expiresAt
    ? new Date(row.expiresAt).toISOString()
    : null;
  const isExpired = Boolean(expiresAtIso && new Date(expiresAtIso).getTime() <= nowMs);
  const isActive = rawActive && !isExpired;
  const status: 'active' | 'unblocked' | 'expired' = isActive
    ? 'active'
    : isExpired && rawActive
    ? 'expired'
    : 'unblocked';

  return {
    id: String(row.id),
    targetType: (row.target_type || row.targetType) === 'ip' ? 'ip' : 'user',
    targetValue: String(row.target_value || row.targetValue || '').toLowerCase(),
    displayValue: String(row.display_value || row.displayValue || row.target_value || row.targetValue || ''),
    reason: String(row.reason || ''),
    blockedBy: String(row.blocked_by || row.blockedBy || 'Administrator'),
    blockedByRole: String(row.blocked_by_role || row.blockedByRole || 'Administrator'),
    blockedAt: row.blocked_at
      ? new Date(row.blocked_at).toISOString()
      : row.blockedAt
      ? new Date(row.blockedAt).toISOString()
      : new Date().toISOString(),
    expiresAt: expiresAtIso,
    isActive,
    status,
    hitCount: Number(row.hit_count ?? row.hitCount ?? 0) || 0,
    lastHitAt: row.last_hit_at
      ? new Date(row.last_hit_at).toISOString()
      : row.lastHitAt
      ? new Date(row.lastHitAt).toISOString()
      : null,
    unblockedBy: row.unblocked_by ?? row.unblockedBy ?? (status === 'expired' ? 'System (Auto-Expired)' : null),
    unblockedAt: row.unblocked_at
      ? new Date(row.unblocked_at).toISOString()
      : row.unblockedAt
      ? new Date(row.unblockedAt).toISOString()
      : status === 'expired'
      ? expiresAtIso
      : null,
    unblockReason:
      row.unblock_reason ??
      row.unblockReason ??
      (status === 'expired' ? 'Temporary block duration expired' : null),
    createdAt: row.created_at
      ? new Date(row.created_at).toISOString()
      : row.createdAt
      ? new Date(row.createdAt).toISOString()
      : new Date().toISOString(),
    updatedAt: row.updated_at
      ? new Date(row.updated_at).toISOString()
      : row.updatedAt
      ? new Date(row.updatedAt).toISOString()
      : new Date().toISOString(),
  };
}

function doesBlockEntryMatchUser(blockedTargetLower: string, candidateUsername: string): boolean {
  const cleanCandidate = (candidateUsername || '').trim().toLowerCase();
  if (!cleanCandidate || !blockedTargetLower) return false;
  if (blockedTargetLower === cleanCandidate) return true;

  const blockedHasDomain = blockedTargetLower.includes('@') || blockedTargetLower.includes('\\');
  const candidateHasDomain = cleanCandidate.includes('@') || cleanCandidate.includes('\\');
  const blockedBase = extractBaseUsernameForBlockMatch(blockedTargetLower);
  const candidateBase = extractBaseUsernameForBlockMatch(cleanCandidate);

  if (!blockedBase || !candidateBase) return false;
  // Match if base matches and at least one side has no domain qualifier (e.g. admin block `j.doe` blocks `j.doe@corp` or `CORP\j.doe`)
  if ((!blockedHasDomain || !candidateHasDomain) && blockedBase === candidateBase) {
    return true;
  }
  return false;
}

async function expireOutdatedAuthBlocksInternal(): Promise<void> {
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `UPDATE auth_blocklist
         SET is_active = FALSE,
             unblocked_by = COALESCE(unblocked_by, 'System (Auto-Expired)'),
             unblocked_at = COALESCE(unblocked_at, expires_at),
             unblock_reason = COALESCE(unblock_reason, 'Temporary block duration expired'),
             updated_at = $1
         WHERE is_active = TRUE AND expires_at IS NOT NULL AND expires_at <= $1`,
        [nowIso]
      );
    } catch {}
  }

  try {
    const store = loadFallbackStore();
    if (Array.isArray(store.auth_blocklist)) {
      let dirty = false;
      for (const item of store.auth_blocklist) {
        if (!item) continue;
        const active = item.is_active !== undefined ? Boolean(item.is_active) : Boolean(item.isActive);
        const exp = item.expires_at || item.expiresAt;
        if (active && exp && new Date(exp).getTime() <= nowMs) {
          item.is_active = false;
          item.unblocked_by = item.unblocked_by || 'System (Auto-Expired)';
          item.unblocked_at = item.unblocked_at || exp;
          item.unblock_reason = item.unblock_reason || 'Temporary block duration expired';
          item.updated_at = nowIso;
          dirty = true;
        }
      }
      if (dirty) saveFallbackStore(store);
    }
  } catch {}
}

export async function listAuthBlocklist(options: {
  status?: 'active' | 'history' | 'all';
  targetType?: 'ip' | 'user' | 'all';
  search?: string;
} = {}): Promise<{
  entries: AuthBlocklistEntry[];
  summary: {
    activeTotal: number;
    activeUsers: number;
    activeIps: number;
    historyTotal: number;
    totalHitsPrevented: number;
  };
}> {
  await ensurePostgresConnection();
  await expireOutdatedAuthBlocksInternal();

  let rawRows: any[] = [];
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM auth_blocklist ORDER BY blocked_at DESC LIMIT 2000');
      rawRows = res.rows || [];
    } catch (err: any) {
      console.error('[DB listAuthBlocklist PG error]', err?.message);
    }
  }

  if (rawRows.length === 0) {
    const store = loadFallbackStore();
    rawRows = Array.isArray(store.auth_blocklist) ? [...store.auth_blocklist] : [];
  }

  const nowMs = Date.now();
  const allEntries = rawRows
    .filter(Boolean)
    .map((r) => mapBlocklistRowToEntry(r, nowMs))
    .sort((a, b) => new Date(b.blockedAt).getTime() - new Date(a.blockedAt).getTime());

  const activeEntries = allEntries.filter((e) => e.isActive);
  const historyEntries = allEntries.filter((e) => !e.isActive);
  const totalHitsPrevented = allEntries.reduce((sum, e) => sum + (e.hitCount || 0), 0);

  let filtered = allEntries;
  const st = options.status || 'all';
  if (st === 'active') filtered = filtered.filter((e) => e.isActive);
  else if (st === 'history') filtered = filtered.filter((e) => !e.isActive);

  const tt = options.targetType || 'all';
  if (tt === 'ip' || tt === 'user') {
    filtered = filtered.filter((e) => e.targetType === tt);
  }

  if (options.search && options.search.trim()) {
    const q = options.search.trim().toLowerCase();
    filtered = filtered.filter((e) =>
      [e.targetValue, e.displayValue, e.reason, e.blockedBy, e.unblockedBy || '', e.unblockReason || '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }

  return {
    entries: filtered,
    summary: {
      activeTotal: activeEntries.length,
      activeUsers: activeEntries.filter((e) => e.targetType === 'user').length,
      activeIps: activeEntries.filter((e) => e.targetType === 'ip').length,
      historyTotal: historyEntries.length,
      totalHitsPrevented,
    },
  };
}

const ACTIVE_BLOCKLIST_CACHE_TTL_MS = 5_000;
let activeAuthBlocklistRamCache: { entries: AuthBlocklistEntry[]; expiresAt: number } | null = null;

export async function checkAuthBlocklist(
  rawIp: string,
  rawUsername: string = '',
  incrementHit: boolean = false
): Promise<{ blocked: boolean; entry?: AuthBlocklistEntry }> {
  const nowMs = Date.now();
  let entries: AuthBlocklistEntry[];
  if (activeAuthBlocklistRamCache && activeAuthBlocklistRamCache.expiresAt > nowMs) {
    entries = activeAuthBlocklistRamCache.entries.filter(
      (e) => e.isActive && (!e.expiresAt || new Date(e.expiresAt).getTime() > nowMs)
    );
  } else {
    await ensurePostgresConnection();
    await expireOutdatedAuthBlocksInternal();
    const res = await listAuthBlocklist({ status: 'active' });
    entries = res.entries;
    activeAuthBlocklistRamCache = {
      entries,
      expiresAt: Date.now() + ACTIVE_BLOCKLIST_CACHE_TTL_MS,
    };
  }

  const normalizedIp = normalizeAuditIpAddress(rawIp).toLowerCase();
  const cleanUser = (rawUsername || '').trim().toLowerCase();

  // Priority: check user block first or IP block
  let matched: AuthBlocklistEntry | undefined;
  if (cleanUser) {
    matched = entries.find(
      (e) => e.isActive && e.targetType === 'user' && doesBlockEntryMatchUser(e.targetValue, cleanUser)
    );
  }
  if (!matched && normalizedIp && normalizedIp !== 'unknown') {
    matched = entries.find(
      (e) => e.isActive && e.targetType === 'ip' && e.targetValue === normalizedIp
    );
  }

  if (!matched) {
    return { blocked: false };
  }

  if (incrementHit) {
    const nowIso = new Date().toISOString();
    matched.hitCount += 1;
    matched.lastHitAt = nowIso;
    matched.updatedAt = nowIso;

    let pgUpdated = false;
    if (isPostgresReady && pool) {
      try {
        await pool.query(
          'UPDATE auth_blocklist SET hit_count = hit_count + 1, last_hit_at = $1, updated_at = $1 WHERE id = $2',
          [nowIso, matched.id]
        );
        pgUpdated = true;
      } catch {}
    }

    if (!pgUpdated) {
      try {
        const store = loadFallbackStore();
        if (Array.isArray(store.auth_blocklist)) {
          const idx = store.auth_blocklist.findIndex((r: any) => r && r.id === matched!.id);
          if (idx !== -1) {
            store.auth_blocklist[idx].hit_count = Number(store.auth_blocklist[idx].hit_count || 0) + 1;
            store.auth_blocklist[idx].last_hit_at = nowIso;
            store.auth_blocklist[idx].updated_at = nowIso;
            saveFallbackStore(store);
          }
        }
      } catch {}
    }
  }

  return { blocked: true, entry: matched };
}

export async function createAuthBlocklistEntry(input: {
  targetType: AuthBlockTargetType;
  targetValue: string;
  reason?: string;
  expiresAt?: string | null;
  blockedBy: string;
  blockedByRole?: string;
}): Promise<{ entry: AuthBlocklistEntry; alreadyBlocked: boolean }> {
  activeAuthBlocklistRamCache = null;
  await ensurePostgresConnection();
  await expireOutdatedAuthBlocksInternal();

  const validated = normalizeAndValidateBlockTarget(input.targetType, input.targetValue);
  if (!validated.valid) {
    throw new Error(validated.error || 'Invalid block target');
  }

  const nowIso = new Date().toISOString();
  const expiresAtIso = input.expiresAt ? new Date(input.expiresAt).toISOString() : null;
  const reasonClean = (input.reason || '').trim();

  // Check if an active block already exists for the exact same (targetType, targetValue)
  const { entries: activeEntries } = await listAuthBlocklist({ status: 'active', targetType: input.targetType });
  const existingActive = activeEntries.find((e) => e.targetValue === validated.targetValue);

  if (existingActive) {
    const updatedRow = {
      id: existingActive.id,
      target_type: existingActive.targetType,
      target_value: existingActive.targetValue,
      display_value: validated.displayValue,
      reason: reasonClean || existingActive.reason,
      blocked_by: input.blockedBy,
      blocked_by_role: input.blockedByRole || 'Administrator',
      blocked_at: existingActive.blockedAt,
      expires_at: expiresAtIso !== undefined ? expiresAtIso : existingActive.expiresAt,
      is_active: true,
      hit_count: existingActive.hitCount,
      last_hit_at: existingActive.lastHitAt,
      unblocked_by: null,
      unblocked_at: null,
      unblock_reason: null,
      created_at: existingActive.createdAt,
      updated_at: nowIso,
    };

    if (isPostgresReady && pool) {
      try {
        await pool.query(
          `UPDATE auth_blocklist
           SET reason = $1, blocked_by = $2, blocked_by_role = $3, expires_at = $4, updated_at = $5
           WHERE id = $6`,
          [updatedRow.reason, updatedRow.blocked_by, updatedRow.blocked_by_role, updatedRow.expires_at, nowIso, updatedRow.id]
        );
      } catch (err: any) {
        console.error('[DB update existing auth_blocklist error]', err?.message);
      }
    }

    const store = loadFallbackStore();
    if (!Array.isArray(store.auth_blocklist)) store.auth_blocklist = [];
    const idx = store.auth_blocklist.findIndex((r: any) => r && r.id === updatedRow.id);
    if (idx !== -1) store.auth_blocklist[idx] = updatedRow;
    else store.auth_blocklist.unshift(updatedRow);
    saveFallbackStore(store);

    activeAuthBlocklistRamCache = null;
    return { entry: mapBlocklistRowToEntry(updatedRow), alreadyBlocked: true };
  }

  const newRow = {
    id: `blk-${input.targetType}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    target_type: input.targetType,
    target_value: validated.targetValue,
    display_value: validated.displayValue,
    reason: reasonClean,
    blocked_by: input.blockedBy,
    blocked_by_role: input.blockedByRole || 'Administrator',
    blocked_at: nowIso,
    expires_at: expiresAtIso,
    is_active: true,
    hit_count: 0,
    last_hit_at: null,
    unblocked_by: null,
    unblocked_at: null,
    unblock_reason: null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO auth_blocklist (
          id, target_type, target_value, display_value, reason,
          blocked_by, blocked_by_role, blocked_at, expires_at, is_active,
          hit_count, last_hit_at, unblocked_by, unblocked_at, unblock_reason,
          created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [
          newRow.id,
          newRow.target_type,
          newRow.target_value,
          newRow.display_value,
          newRow.reason,
          newRow.blocked_by,
          newRow.blocked_by_role,
          newRow.blocked_at,
          newRow.expires_at,
          newRow.is_active,
          newRow.hit_count,
          newRow.last_hit_at,
          newRow.unblocked_by,
          newRow.unblocked_at,
          newRow.unblock_reason,
          newRow.created_at,
          newRow.updated_at,
        ]
      );
    } catch (err: any) {
      console.error('[DB createAuthBlocklistEntry PG error]', err?.message);
    }
  }

  const store = loadFallbackStore();
  if (!Array.isArray(store.auth_blocklist)) store.auth_blocklist = [];
  store.auth_blocklist.unshift(newRow);
  saveFallbackStore(store);

  activeAuthBlocklistRamCache = null;
  return { entry: mapBlocklistRowToEntry(newRow), alreadyBlocked: false };
}

export async function unblockAuthBlocklistEntry(
  id: string,
  input: { unblockedBy: string; unblockReason?: string }
): Promise<AuthBlocklistEntry | null> {
  activeAuthBlocklistRamCache = null;
  await ensurePostgresConnection();
  const nowIso = new Date().toISOString();
  const reasonClean = (input.unblockReason || '').trim() || 'Unblocked by administrator';

  let updatedRow: any = null;

  if (isPostgresReady && pool) {
    try {
      const res = await pool.query(
        `UPDATE auth_blocklist
         SET is_active = FALSE,
             unblocked_by = $1,
             unblocked_at = $2,
             unblock_reason = $3,
             updated_at = $2
         WHERE id = $4
         RETURNING *`,
        [input.unblockedBy, nowIso, reasonClean, id]
      );
      if (res.rows.length > 0) {
        updatedRow = res.rows[0];
      }
    } catch (err: any) {
      console.error('[DB unblockAuthBlocklistEntry PG error]', err?.message);
    }
  }

  const store = loadFallbackStore();
  if (!Array.isArray(store.auth_blocklist)) store.auth_blocklist = [];
  const idx = store.auth_blocklist.findIndex((r: any) => r && r.id === id);
  if (idx !== -1) {
    store.auth_blocklist[idx] = {
      ...store.auth_blocklist[idx],
      is_active: false,
      unblocked_by: input.unblockedBy,
      unblocked_at: nowIso,
      unblock_reason: reasonClean,
      updated_at: nowIso,
    };
    if (!updatedRow) updatedRow = store.auth_blocklist[idx];
    saveFallbackStore(store);
  } else if (updatedRow) {
    store.auth_blocklist.unshift(updatedRow);
    saveFallbackStore(store);
  }

  activeAuthBlocklistRamCache = null;
  return updatedRow ? mapBlocklistRowToEntry(updatedRow) : null;
}

// -------------------------------------------------------------
// 11.B. Remote Servers & Automation Fleet Command & Audit Logs
// -------------------------------------------------------------

export async function getServerCommandLogs(options: {
  limit?: number;
  offset?: number;
  serverId?: string;
  userName?: string;
  channel?: string;
  actionModule?: string;
  search?: string;
} = {}): Promise<any[]> {
  const { limit = 1000, offset = 0, serverId, userName, channel, actionModule, search } = options;
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const conditions: string[] = [];
      const values: any[] = [];
      let idx = 1;

      if (serverId) {
        conditions.push(`server_id = $${idx++}`);
        values.push(serverId);
      }
      if (userName) {
        conditions.push(`user_name = $${idx++}`);
        values.push(userName);
      }
      if (channel) {
        conditions.push(`channel = $${idx++}`);
        values.push(channel);
      }
      if (actionModule) {
        conditions.push(`action_module = $${idx++}`);
        values.push(actionModule);
      }
      if (search) {
        conditions.push(`(server_name ILIKE $${idx} OR server_ip ILIKE $${idx} OR action_name ILIKE $${idx} OR action_name_en ILIKE $${idx} OR command ILIKE $${idx} OR output_summary ILIKE $${idx})`);
        values.push(`%${search}%`);
        idx++;
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      values.push(limit);
      const limitParam = `$${idx++}`;
      values.push(offset);
      const offsetParam = `$${idx++}`;

      const res = await pool.query(
        `SELECT * FROM server_command_audit_logs ${whereClause} ORDER BY timestamp DESC LIMIT ${limitParam} OFFSET ${offsetParam}`,
        values
      );
      return res.rows.map((r: any) => ({
        id: r.id,
        timestamp: r.timestamp ? new Date(r.timestamp).toISOString() : new Date().toISOString(),
        userId: r.user_id,
        actor: {
          username: r.user_name,
          role: r.user_role || 'Super Administrator',
          ipAddress: r.client_ip || '127.0.0.1',
        },
        serverId: r.server_id,
        serverName: r.server_name,
        serverIp: r.server_ip,
        osType: r.os_type,
        osDistro: r.os_distro,
        serverEnvironment: r.server_environment,
        channel: r.channel,
        actionModule: r.action_module,
        actionName: r.action_name,
        actionNameEn: r.action_name_en,
        command: r.command,
        parameters: r.parameters || {},
        riskLevel: r.risk_level,
        status: r.status,
        outputSummary: r.output_summary,
        outputSummaryEn: r.output_summary_en,
        durationMs: r.duration_ms,
        metadata: r.metadata || {},
      }));
    } catch (e) {
      console.error('[DB Query Error in getServerCommandLogs]', e);
    }
  }

  // Fallback store
  const store = loadFallbackStore();
  let logs = (store.server_command_audit_logs || []).map((r: any) => ({
    id: r.id,
    timestamp: r.timestamp || new Date().toISOString(),
    userId: r.user_id || r.userId,
    actor: r.actor || {
      username: r.user_name || 'admin',
      role: r.user_role || 'Super Administrator',
      ipAddress: r.client_ip || '127.0.0.1',
    },
    serverId: r.server_id || r.serverId,
    serverName: r.server_name || r.serverName,
    serverIp: r.server_ip || r.serverIp,
    osType: r.os_type || r.osType || 'linux',
    osDistro: r.os_distro || r.osDistro,
    serverEnvironment: r.server_environment || r.serverEnvironment,
    channel: r.channel,
    actionModule: r.action_module || r.actionModule,
    actionName: r.action_name || r.actionName,
    actionNameEn: r.action_name_en || r.actionNameEn,
    command: r.command,
    parameters: r.parameters || {},
    riskLevel: r.risk_level || r.riskLevel || 'low',
    status: r.status || 'SUCCESS',
    outputSummary: r.output_summary || r.outputSummary,
    outputSummaryEn: r.output_summary_en || r.outputSummaryEn,
    durationMs: r.duration_ms || r.durationMs || 0,
    metadata: r.metadata || {},
  }));

  if (serverId) logs = logs.filter((l: any) => l.serverId === serverId);
  if (userName) logs = logs.filter((l: any) => l.actor?.username === userName);
  if (channel) logs = logs.filter((l: any) => l.channel === channel);
  if (actionModule) logs = logs.filter((l: any) => l.actionModule === actionModule);
  if (search) {
    const q = search.toLowerCase();
    logs = logs.filter((l: any) =>
      (l.serverName || '').toLowerCase().includes(q) ||
      (l.serverIp || '').toLowerCase().includes(q) ||
      (l.actionName || '').toLowerCase().includes(q) ||
      (l.command || '').toLowerCase().includes(q)
    );
  }
  return logs.slice(-limit).reverse();
}

export async function addServerCommandLog(log: any): Promise<any> {
  const record = {
    id: log.id || `srv-cmd-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    user_id: log.userId || log.user_id || '',
    user_name: log.userName || log.user_name || log.actor?.username || 'admin',
    user_role: log.userRole || log.user_role || log.actor?.role || 'Super Administrator',
    client_ip: log.clientIp || log.client_ip || log.actor?.ipAddress || '127.0.0.1',
    server_id: log.serverId || log.server_id || '',
    server_name: log.serverName || log.server_name || '',
    server_ip: log.serverIp || log.server_ip || '',
    os_type: log.osType || log.os_type || 'linux',
    os_distro: log.osDistro || log.os_distro || '',
    server_environment: log.serverEnvironment || log.server_environment || '',
    channel: log.channel || '3DOTS_ACTION',
    action_module: log.actionModule || log.action_module || 'GENERAL_FLEET_ACTION',
    action_name: log.actionName || log.action_name || '',
    action_name_en: log.actionNameEn || log.action_name_en || '',
    command: log.command || '',
    parameters: typeof log.parameters === 'object' ? log.parameters : {},
    risk_level: log.riskLevel || log.risk_level || 'low',
    status: log.status || 'SUCCESS',
    output_summary: log.outputSummary || log.output_summary || '',
    output_summary_en: log.outputSummaryEn || log.output_summary_en || '',
    duration_ms: Number(log.durationMs || log.duration_ms) || 0,
    metadata: typeof log.metadata === 'object' ? log.metadata : {},
    timestamp: log.timestamp || new Date().toISOString(),
  };

  const store = loadFallbackStore();
  if (!Array.isArray(store.server_command_audit_logs)) {
    store.server_command_audit_logs = [];
  }
  store.server_command_audit_logs.push(record);
  if (store.server_command_audit_logs.length > 2000) {
    store.server_command_audit_logs = store.server_command_audit_logs.slice(-2000);
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO server_command_audit_logs (
          id, user_id, user_name, user_role, client_ip, server_id, server_name, server_ip,
          os_type, os_distro, server_environment, channel, action_module, action_name,
          action_name_en, command, parameters, risk_level, status, output_summary,
          output_summary_en, duration_ms, metadata, timestamp
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24
        )`,
        [
          record.id,
          record.user_id,
          record.user_name,
          record.user_role,
          record.client_ip,
          record.server_id,
          record.server_name,
          record.server_ip,
          record.os_type,
          record.os_distro,
          record.server_environment,
          record.channel,
          record.action_module,
          record.action_name,
          record.action_name_en,
          record.command,
          JSON.stringify(record.parameters),
          record.risk_level,
          record.status,
          record.output_summary,
          record.output_summary_en,
          record.duration_ms,
          JSON.stringify(record.metadata),
          record.timestamp,
        ]
      );
    } catch (e) {
      console.error('[DB Insert Error in addServerCommandLog]', e);
    }
  }

  return {
    id: record.id,
    timestamp: record.timestamp,
    userId: record.user_id,
    actor: {
      username: record.user_name,
      role: record.user_role,
      ipAddress: record.client_ip,
    },
    serverId: record.server_id,
    serverName: record.server_name,
    serverIp: record.server_ip,
    osType: record.os_type,
    osDistro: record.os_distro,
    serverEnvironment: record.server_environment,
    channel: record.channel,
    actionModule: record.action_module,
    actionName: record.action_name,
    actionNameEn: record.action_name_en,
    command: record.command,
    parameters: record.parameters,
    riskLevel: record.risk_level,
    status: record.status,
    outputSummary: record.output_summary,
    outputSummaryEn: record.output_summary_en,
    durationMs: record.duration_ms,
    metadata: record.metadata,
  };
}

// -------------------------------------------------------------
// 11.C. Device Command Audit Logs (Cisco, MikroTik, Linux Network Devices)
// -------------------------------------------------------------

export async function getDeviceCommandLogs(options: {
  limit?: number;
  offset?: number;
  deviceId?: string;
  operatorUsername?: string;
  riskLevel?: string;
  channel?: string;
  search?: string;
} = {}): Promise<any[]> {
  const { limit = 1000, offset = 0, deviceId, operatorUsername, riskLevel, channel, search } = options;
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const conditions: string[] = [];
      const values: any[] = [];
      let idx = 1;

      if (deviceId) {
        conditions.push(`device_id = $${idx++}`);
        values.push(deviceId);
      }
      if (operatorUsername) {
        conditions.push(`operator_username = $${idx++}`);
        values.push(operatorUsername);
      }
      if (riskLevel && riskLevel !== 'all') {
        conditions.push(`risk_level = $${idx++}`);
        values.push(riskLevel);
      }
      if (channel && channel !== 'all') {
        conditions.push(`channel = $${idx++}`);
        values.push(channel);
      }
      if (search) {
        conditions.push(`(device_name ILIKE $${idx} OR device_ip ILIKE $${idx} OR command ILIKE $${idx} OR output_summary ILIKE $${idx})`);
        values.push(`%${search}%`);
        idx++;
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      values.push(limit);
      const limitParam = `$${idx++}`;
      values.push(offset);
      const offsetParam = `$${idx++}`;

      const res = await pool.query(
        `SELECT * FROM device_command_audit_logs ${whereClause} ORDER BY timestamp DESC LIMIT ${limitParam} OFFSET ${offsetParam}`,
        values
      );
      return res.rows.map((r: any) => ({
        id: r.id,
        timestamp: r.timestamp ? new Date(r.timestamp).toISOString() : new Date().toISOString(),
        actor: {
          username: r.operator_username,
          role: r.operator_role || 'Super Administrator',
          ipAddress: r.operator_ip || '127.0.0.1',
        },
        deviceId: r.device_id,
        deviceName: r.device_name,
        deviceIp: r.device_ip,
        deviceVendor: r.device_vendor || 'cisco',
        deviceModel: r.device_model || undefined,
        deviceLocation: r.device_location || '',
        channel: r.channel || 'terminal_interactive',
        command: r.command,
        riskLevel: r.risk_level || 'low',
        status: r.status || 'success',
        outputSummary: r.output_summary || undefined,
        durationMs: r.duration_ms || 0,
        notes: r.notes || undefined,
        metadata: r.metadata || {},
      }));
    } catch (e) {
      console.error('[DB Query Error in getDeviceCommandLogs]', e);
    }
  }

  // Fallback store
  const store = loadFallbackStore();
  let logs: any[] = (store.device_command_audit_logs || []).map((r: any) => ({
    id: r.id,
    timestamp: r.timestamp || new Date().toISOString(),
    actor: r.actor || {
      username: r.operator_username || 'admin',
      role: r.operator_role || 'Super Administrator',
      ipAddress: r.operator_ip || '127.0.0.1',
    },
    deviceId: r.device_id || r.deviceId || '',
    deviceName: r.device_name || r.deviceName || '',
    deviceIp: r.device_ip || r.deviceIp || '',
    deviceVendor: r.device_vendor || r.deviceVendor || 'cisco',
    deviceModel: r.device_model || r.deviceModel,
    deviceLocation: r.device_location || r.deviceLocation || '',
    channel: r.channel || 'terminal_interactive',
    command: r.command || '',
    riskLevel: r.risk_level || r.riskLevel || 'low',
    status: r.status || 'success',
    outputSummary: r.output_summary || r.outputSummary,
    durationMs: r.duration_ms || r.durationMs || 0,
    notes: r.notes,
    metadata: r.metadata || {},
  }));

  if (deviceId) logs = logs.filter((l: any) => l.deviceId === deviceId);
  if (operatorUsername) logs = logs.filter((l: any) => l.actor?.username === operatorUsername);
  if (riskLevel && riskLevel !== 'all') logs = logs.filter((l: any) => l.riskLevel === riskLevel);
  if (channel && channel !== 'all') logs = logs.filter((l: any) => l.channel === channel);
  if (search) {
    const q = search.toLowerCase();
    logs = logs.filter((l: any) =>
      (l.deviceName || '').toLowerCase().includes(q) ||
      (l.deviceIp || '').toLowerCase().includes(q) ||
      (l.command || '').toLowerCase().includes(q)
    );
  }
  return logs.slice(offset, offset + limit);
}

export async function addDeviceCommandLog(log: any): Promise<any> {
  const actor = log.actor || {
    username: log.operator_username || log.operatorUsername || 'admin',
    role: log.operator_role || log.operatorRole || 'Super Administrator',
    ipAddress: log.operator_ip || log.operatorIp || '127.0.0.1',
  };

  const record = {
    id: log.id || `dev-cmd-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    device_id: log.deviceId || log.device_id || '',
    device_name: log.deviceName || log.device_name || '',
    device_ip: log.deviceIp || log.device_ip || '',
    device_vendor: log.deviceVendor || log.device_vendor || 'cisco',
    device_model: log.deviceModel || log.device_model || null,
    device_location: log.deviceLocation || log.device_location || '',
    operator_username: actor.username,
    operator_role: actor.role,
    operator_ip: actor.ipAddress || '127.0.0.1',
    channel: log.channel || 'terminal_interactive',
    command: log.command || '',
    risk_level: log.riskLevel || log.risk_level || 'low',
    status: log.status || 'success',
    output_summary: log.outputSummary || log.output_summary || null,
    duration_ms: Number(log.durationMs || log.duration_ms) || 0,
    notes: log.notes || null,
    metadata: typeof log.metadata === 'object' ? log.metadata : {},
    timestamp: log.timestamp || new Date().toISOString(),
  };

  const store = loadFallbackStore();
  if (!Array.isArray(store.device_command_audit_logs)) {
    store.device_command_audit_logs = [];
  }
  store.device_command_audit_logs.unshift(record);
  if (store.device_command_audit_logs.length > 5000) {
    store.device_command_audit_logs = store.device_command_audit_logs.slice(0, 5000);
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO device_command_audit_logs (
          id, device_id, device_name, device_ip, device_vendor, device_model,
          device_location, operator_username, operator_role, operator_ip,
          channel, command, risk_level, status, output_summary, duration_ms,
          notes, metadata, timestamp
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
        [
          record.id,
          record.device_id,
          record.device_name,
          record.device_ip,
          record.device_vendor,
          record.device_model,
          record.device_location,
          record.operator_username,
          record.operator_role,
          record.operator_ip,
          record.channel,
          record.command,
          record.risk_level,
          record.status,
          record.output_summary,
          record.duration_ms,
          record.notes,
          JSON.stringify(record.metadata),
          record.timestamp,
        ]
      );
    } catch (e) {
      console.error('[DB Insert Error in addDeviceCommandLog]', e);
    }
  }

  return {
    id: record.id,
    timestamp: record.timestamp,
    actor,
    deviceId: record.device_id,
    deviceName: record.device_name,
    deviceIp: record.device_ip,
    deviceVendor: record.device_vendor,
    deviceModel: record.device_model || undefined,
    deviceLocation: record.device_location,
    channel: record.channel,
    command: record.command,
    riskLevel: record.risk_level,
    status: record.status,
    outputSummary: record.output_summary || undefined,
    durationMs: record.duration_ms,
    notes: record.notes || undefined,
  };
}

export async function clearDeviceCommandLogs(deviceId?: string): Promise<{ deleted: number }> {
  let count = 0;
  const store = loadFallbackStore();
  if (Array.isArray(store.device_command_audit_logs)) {
    if (deviceId) {
      const before = store.device_command_audit_logs.length;
      store.device_command_audit_logs = store.device_command_audit_logs.filter((l: any) => l.device_id !== deviceId && l.deviceId !== deviceId);
      count = before - store.device_command_audit_logs.length;
    } else {
      count = store.device_command_audit_logs.length;
      store.device_command_audit_logs = [];
    }
    saveFallbackStore(store);
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      if (deviceId) {
        const res = await pool.query('DELETE FROM device_command_audit_logs WHERE device_id = $1', [deviceId]);
        count = res.rowCount || count;
      } else {
        const res = await pool.query('DELETE FROM device_command_audit_logs');
        count = res.rowCount || count;
      }
    } catch (e) {
      console.error('[DB Delete Error in clearDeviceCommandLogs]', e);
    }
  }
  return { deleted: count };
}

// -------------------------------------------------------------
// 11.D. Portal Audit & System Change Event Logs
// -------------------------------------------------------------

export async function getPortalAuditLogs(options: {
  limit?: number;
  offset?: number;
  category?: string;
  severity?: string;
  status?: string;
  search?: string;
} = {}): Promise<any[]> {
  const { limit = 1000, offset = 0, category, severity, status, search } = options;
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const conditions: string[] = [];
      const values: any[] = [];
      let idx = 1;

      if (category && category !== 'all') {
        conditions.push(`category = $${idx++}`);
        values.push(category);
      }
      if (severity && severity !== 'all') {
        conditions.push(`severity = $${idx++}`);
        values.push(severity);
      }
      if (status && status !== 'all') {
        conditions.push(`status = $${idx++}`);
        values.push(status);
      }
      if (search) {
        conditions.push(`(title ILIKE $${idx} OR title_en ILIKE $${idx} OR details ILIKE $${idx} OR details_en ILIKE $${idx} OR user_name ILIKE $${idx} OR target_name ILIKE $${idx})`);
        values.push(`%${search}%`);
        idx++;
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      values.push(limit);
      const limitParam = `$${idx++}`;
      values.push(offset);
      const offsetParam = `$${idx++}`;

      const res = await pool.query(
        `SELECT * FROM portal_audit_logs ${whereClause} ORDER BY timestamp DESC LIMIT ${limitParam} OFFSET ${offsetParam}`,
        values
      );
      return res.rows.map((r: any) => ({
        id: r.id,
        timestamp: r.timestamp ? new Date(r.timestamp).toISOString() : new Date().toISOString(),
        category: r.category,
        action: r.action,
        title: r.title,
        title_en: r.title_en,
        actor: {
          username: r.user_name,
          role: r.user_role || 'Super Administrator',
          ipAddress: r.client_ip || '127.0.0.1',
        },
        target: {
          type: r.target_type || 'device',
          id: r.target_id || undefined,
          name: r.target_name || '',
          location: r.target_location || undefined,
          ...(typeof r.target_data === 'object' ? r.target_data : {}),
        },
        severity: r.severity || 'info',
        status: r.status || 'success',
        details: r.details || '',
        details_en: r.details_en || '',
        changesDiff: Array.isArray(r.changes_diff) ? r.changes_diff : undefined,
      }));
    } catch (e) {
      console.error('[DB Query Error in getPortalAuditLogs]', e);
    }
  }

  // Fallback store
  const store = loadFallbackStore();
  let logs: any[] = (store.portal_audit_logs || []).map((r: any) => ({
    id: r.id,
    timestamp: r.timestamp || new Date().toISOString(),
    category: r.category,
    action: r.action,
    title: r.title,
    title_en: r.title_en || r.title,
    actor: r.actor || {
      username: r.user_name || 'admin',
      role: r.user_role || 'Super Administrator',
      ipAddress: r.client_ip || '127.0.0.1',
    },
    target: r.target
      ? {
          ...(typeof r.target_data === 'object' && r.target_data ? r.target_data : {}),
          ...r.target,
        }
      : {
          type: r.target_type || 'device',
          id: r.target_id,
          name: r.target_name || '',
          location: r.target_location,
          ...(typeof r.target_data === 'object' && r.target_data ? r.target_data : {}),
        },
    severity: r.severity || 'info',
    status: r.status || 'success',
    details: r.details || r.description || '',
    details_en: r.details_en || r.detailsEn || r.description_en || '',
    changesDiff: r.changes_diff || r.changesDiff,
  }));

  if (category && category !== 'all') logs = logs.filter((l: any) => l.category === category);
  if (severity && severity !== 'all') logs = logs.filter((l: any) => l.severity === severity);
  if (status && status !== 'all') logs = logs.filter((l: any) => l.status === status);
  if (search) {
    const q = search.toLowerCase();
    logs = logs.filter((l: any) =>
      (l.title || '').toLowerCase().includes(q) ||
      (l.title_en || '').toLowerCase().includes(q) ||
      (l.details || '').toLowerCase().includes(q) ||
      (l.details_en || '').toLowerCase().includes(q)
    );
  }
  return logs.slice(offset, offset + limit);
}

type AuditAlertHook = (record: any) => Promise<void> | void;
let commsAuditAlertHook: AuditAlertHook | null = null;

export function registerCommsAuditAlertHook(hook: AuditAlertHook): void {
  commsAuditAlertHook = hook;
}

export async function addPortalAuditLog(log: any): Promise<any> {
  const actor = log.actor || {
    username: log.user_name || log.userName || 'admin',
    role: log.user_role || log.userRole || 'Super Administrator',
    ipAddress: log.client_ip || log.ipAddress || log.clientIp || '127.0.0.1',
  };

  const target = log.target || {};
  const rawMeta =
    typeof target.metadata === 'object' && target.metadata !== null
      ? target.metadata
      : typeof log.metadata === 'object' && log.metadata !== null
      ? log.metadata
      : typeof log.target_data === 'object' && log.target_data !== null
      ? log.target_data
      : {};
  const resolvedIp = target.ip || log.targetIp || rawMeta.ip || rawMeta.targetIp || undefined;
  const normalizedTargetData = resolvedIp ? { ...rawMeta, ip: resolvedIp } : rawMeta;

  const record = {
    id: log.id || `log-portal-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    category: log.category || 'system_auth',
    action: log.action || 'EVENT',
    title: log.title || '',
    title_en: log.title_en || log.titleEn || log.title || '',
    user_name: actor.username,
    user_role: actor.role,
    client_ip: actor.ipAddress || '127.0.0.1',
    target_type: target.type || log.target_type || 'device',
    target_id: target.id || log.target_id || null,
    target_name: target.name || log.target_name || log.targetName || '',
    target_location: target.location || log.target_location || null,
    target_data: normalizedTargetData,
    severity: log.severity || 'info',
    status: log.status || 'success',
    details: log.details || log.description || '',
    details_en: log.details_en || log.detailsEn || log.description_en || log.descriptionEn || '',
    changes_diff: Array.isArray(log.changesDiff) ? log.changesDiff : (Array.isArray(log.changes_diff) ? log.changes_diff : []),
    timestamp: log.timestamp || new Date().toISOString(),
  };

  const store = loadFallbackStore();
  if (!Array.isArray(store.portal_audit_logs)) {
    store.portal_audit_logs = [];
  }
  store.portal_audit_logs.unshift(record);
  if (store.portal_audit_logs.length > 5000) {
    store.portal_audit_logs = store.portal_audit_logs.slice(0, 5000);
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO portal_audit_logs (
          id, category, action, title, title_en, user_name, user_role, client_ip,
          target_type, target_id, target_name, target_location, target_data,
          severity, status, details, details_en, changes_diff, timestamp
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
        [
          record.id,
          record.category,
          record.action,
          record.title,
          record.title_en,
          record.user_name,
          record.user_role,
          record.client_ip,
          record.target_type,
          record.target_id,
          record.target_name,
          record.target_location,
          JSON.stringify(record.target_data),
          record.severity,
          record.status,
          record.details,
          record.details_en,
          JSON.stringify(record.changes_diff),
          record.timestamp,
        ]
      );
    } catch (e) {
      console.error('[DB Insert Error in addPortalAuditLog]', e);
    }
  }

  if (commsAuditAlertHook && record.category !== 'communications') {
    const hookFn = commsAuditAlertHook;
    setImmediate(() => {
      Promise.resolve(hookFn(record)).catch(() => {});
    });
  }

  return {
    id: record.id,
    timestamp: record.timestamp,
    category: record.category,
    action: record.action,
    title: record.title,
    title_en: record.title_en,
    actor,
    target: {
      type: record.target_type,
      id: record.target_id || undefined,
      name: record.target_name,
      location: record.target_location || undefined,
      metadata: record.target_data,
    },
    severity: record.severity,
    status: record.status,
    details: record.details,
    details_en: record.details_en,
    changesDiff: record.changes_diff,
  };
}

export async function clearPortalAuditLogs(): Promise<{ deleted: number }> {
  let count = 0;
  const store = loadFallbackStore();
  if (Array.isArray(store.portal_audit_logs)) {
    count = store.portal_audit_logs.length;
    store.portal_audit_logs = [];
    saveFallbackStore(store);
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('DELETE FROM portal_audit_logs');
      count = res.rowCount || count;
    } catch (e) {
      console.error('[DB Delete Error in clearPortalAuditLogs]', e);
    }
  }
  return { deleted: count };
}

// -------------------------------------------------------------
// 11.E. Database Log Retention, Purge Policy & Storage Telemetry Engine
// -------------------------------------------------------------

export const DEFAULT_LOG_RETENTION_CONFIG = {
  id: 'primary',
  retentionDays: 90,
  autoPurgeEnabled: true,
  backupBeforePurge: true,
  purgeScheduleTime: '02:00',
  lastCleanupTimestamp: null as string | null,
  lastCleanupDeletedCount: 0,
};

export async function getLogRetentionConfig(): Promise<any> {
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query("SELECT config_data FROM log_retention_config WHERE id = 'primary'");
      if (res.rows.length > 0 && res.rows[0].config_data) {
        return {
          ...DEFAULT_LOG_RETENTION_CONFIG,
          ...res.rows[0].config_data,
          id: 'primary',
        };
      }
    } catch (e) {
      console.error('[DB Query Error in getLogRetentionConfig]', e);
    }
  }

  const store = loadFallbackStore();
  return {
    ...DEFAULT_LOG_RETENTION_CONFIG,
    ...(store.log_retention_config || {}),
    id: 'primary',
  };
}

export async function saveLogRetentionConfig(config: any, updatedBy: string = 'admin'): Promise<any> {
  const current = await getLogRetentionConfig();
  const merged = {
    ...current,
    ...config,
    id: 'primary',
    updated_at: new Date().toISOString(),
    updated_by: updatedBy,
  };

  const store = loadFallbackStore();
  store.log_retention_config = merged;
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO log_retention_config (id, config_data, updated_at, updated_by)
         VALUES ('primary', $1, CURRENT_TIMESTAMP, $2)
         ON CONFLICT (id) DO UPDATE SET
           config_data = $1,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = $2`,
        [JSON.stringify(merged), updatedBy]
      );
    } catch (e) {
      console.error('[DB Save Error in saveLogRetentionConfig]', e);
    }
  }

  return merged;
}

export async function getAuditStorageStats(): Promise<any> {
  let devCount = 0;
  let srvCount = 0;
  let portalCount = 0;
  let secCount = 0;
  let totalBytes = 0;
  let oldest: string | null = null;
  let newest: string | null = null;

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const countsRes = await pool.query(`
        SELECT
          (SELECT COUNT(*) FROM device_command_audit_logs) AS dev_count,
          (SELECT COUNT(*) FROM server_command_audit_logs) AS srv_count,
          (SELECT COUNT(*) FROM portal_audit_logs) AS portal_count,
          (SELECT COUNT(*) FROM audit_logs) AS sec_count
      `);
      if (countsRes.rows.length > 0) {
        devCount = parseInt(countsRes.rows[0].dev_count || '0', 10);
        srvCount = parseInt(countsRes.rows[0].srv_count || '0', 10);
        portalCount = parseInt(countsRes.rows[0].portal_count || '0', 10);
        secCount = parseInt(countsRes.rows[0].sec_count || '0', 10);
      }

      const sizeRes = await pool.query(`
        SELECT SUM(pg_total_relation_size(c.oid)) AS total_bytes
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname IN ('device_command_audit_logs', 'server_command_audit_logs', 'portal_audit_logs', 'audit_logs')
      `);
      if (sizeRes.rows.length > 0 && sizeRes.rows[0].total_bytes) {
        totalBytes = parseInt(sizeRes.rows[0].total_bytes, 10);
      }

      const rangeRes = await pool.query(`
        SELECT
          LEAST(
            (SELECT MIN(timestamp) FROM device_command_audit_logs),
            (SELECT MIN(timestamp) FROM server_command_audit_logs),
            (SELECT MIN(timestamp) FROM portal_audit_logs),
            (SELECT MIN(timestamp) FROM audit_logs)
          ) AS oldest_ts,
          GREATEST(
            (SELECT MAX(timestamp) FROM device_command_audit_logs),
            (SELECT MAX(timestamp) FROM server_command_audit_logs),
            (SELECT MAX(timestamp) FROM portal_audit_logs),
            (SELECT MAX(timestamp) FROM audit_logs)
          ) AS newest_ts
      `);
      if (rangeRes.rows.length > 0) {
        if (rangeRes.rows[0].oldest_ts) oldest = new Date(rangeRes.rows[0].oldest_ts).toISOString();
        if (rangeRes.rows[0].newest_ts) newest = new Date(rangeRes.rows[0].newest_ts).toISOString();
      }
    } catch (e) {
      console.error('[DB Query Error in getAuditStorageStats]', e);
    }
  } else {
    const store = loadFallbackStore();
    devCount = (store.device_command_audit_logs || []).length;
    srvCount = (store.server_command_audit_logs || []).length;
    portalCount = (store.portal_audit_logs || []).length;
    secCount = (store.audit_logs || []).length;

    const jsonStr = JSON.stringify({
      dev: store.device_command_audit_logs,
      srv: store.server_command_audit_logs,
      portal: store.portal_audit_logs,
      sec: store.audit_logs,
    });
    totalBytes = Buffer.byteLength(jsonStr, 'utf-8');

    const allTs = [
      ...(store.device_command_audit_logs || []).map((x: any) => x.timestamp),
      ...(store.server_command_audit_logs || []).map((x: any) => x.timestamp),
      ...(store.portal_audit_logs || []).map((x: any) => x.timestamp),
      ...(store.audit_logs || []).map((x: any) => x.timestamp),
    ].filter(Boolean).sort();

    if (allTs.length > 0) {
      oldest = allTs[0];
      newest = allTs[allTs.length - 1];
    }
  }

  const config = await getLogRetentionConfig();
  const formatSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return {
    totalRecords: devCount + srvCount + portalCount + secCount,
    deviceCommandLogsCount: devCount,
    serverCommandLogsCount: srvCount,
    portalLogsCount: portalCount,
    securityLogsCount: secCount,
    totalSizeBytes: totalBytes,
    totalSizeFormatted: formatSize(totalBytes),
    oldestLogTimestamp: oldest,
    newestLogTimestamp: newest,
    lastCleanupTimestamp: config.lastCleanupTimestamp || null,
    lastCleanupDeletedCount: config.lastCleanupDeletedCount || 0,
  };
}

export async function purgeOldLogs(retentionDays: number): Promise<any> {
  const startTime = Date.now();
  if (retentionDays <= 0) {
    return {
      success: true,
      retentionDays: 0,
      deletedDeviceLogs: 0,
      deletedServerLogs: 0,
      deletedPortalLogs: 0,
      deletedAuditLogs: 0,
      totalDeleted: 0,
      cutoffDate: new Date().toISOString(),
      durationMs: 0,
      timestamp: new Date().toISOString(),
    };
  }

  const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const cutoffIso = cutoffDate.toISOString();

  let devDeleted = 0;
  let srvDeleted = 0;
  let portalDeleted = 0;
  let secDeleted = 0;

  const store = loadFallbackStore();
  if (Array.isArray(store.device_command_audit_logs)) {
    const b = store.device_command_audit_logs.length;
    store.device_command_audit_logs = store.device_command_audit_logs.filter((l: any) => new Date(l.timestamp || 0) >= cutoffDate);
    devDeleted = b - store.device_command_audit_logs.length;
  }
  if (Array.isArray(store.server_command_audit_logs)) {
    const b = store.server_command_audit_logs.length;
    store.server_command_audit_logs = store.server_command_audit_logs.filter((l: any) => new Date(l.timestamp || 0) >= cutoffDate);
    srvDeleted = b - store.server_command_audit_logs.length;
  }
  if (Array.isArray(store.portal_audit_logs)) {
    const b = store.portal_audit_logs.length;
    store.portal_audit_logs = store.portal_audit_logs.filter((l: any) => new Date(l.timestamp || 0) >= cutoffDate);
    portalDeleted = b - store.portal_audit_logs.length;
  }
  if (Array.isArray(store.audit_logs)) {
    const b = store.audit_logs.length;
    store.audit_logs = store.audit_logs.filter((l: any) => new Date(l.timestamp || 0) >= cutoffDate);
    secDeleted = b - store.audit_logs.length;
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const devRes = await pool.query('DELETE FROM device_command_audit_logs WHERE timestamp < $1', [cutoffIso]);
      devDeleted = devRes.rowCount ?? devDeleted;

      const srvRes = await pool.query('DELETE FROM server_command_audit_logs WHERE timestamp < $1', [cutoffIso]);
      srvDeleted = srvRes.rowCount ?? srvDeleted;

      const portalRes = await pool.query('DELETE FROM portal_audit_logs WHERE timestamp < $1', [cutoffIso]);
      portalDeleted = portalRes.rowCount ?? portalDeleted;

      const secRes = await pool.query('DELETE FROM audit_logs WHERE timestamp < $1', [cutoffIso]);
      secDeleted = secRes.rowCount ?? secDeleted;
    } catch (e) {
      console.error('[DB Purge Error in purgeOldLogs]', e);
    }
  }

  const total = devDeleted + srvDeleted + portalDeleted + secDeleted;
  const duration = Date.now() - startTime;

  try {
    await saveLogRetentionConfig({
      lastCleanupTimestamp: new Date().toISOString(),
      lastCleanupDeletedCount: total,
    }, 'System / Retention Purge Engine');
  } catch {}

  return {
    success: true,
    retentionDays,
    deletedDeviceLogs: devDeleted,
    deletedServerLogs: srvDeleted,
    deletedPortalLogs: portalDeleted,
    deletedAuditLogs: secDeleted,
    totalDeleted: total,
    cutoffDate: cutoffIso,
    durationMs: duration,
    timestamp: new Date().toISOString(),
  };
}

export async function exportAllAuditLogsPackage(): Promise<{
  packageType: string;
  version: string;
  exportedAt: string;
  stats: any;
  deviceCommandLogs: any[];
  serverCommandLogs: any[];
  portalLogs: any[];
  securityLogs: any[];
  retentionConfig: any;
}> {
  await ensurePostgresConnection();
  let devLogs: any[] = [];
  let srvLogs: any[] = [];
  let portalLogs: any[] = [];
  let secLogs: any[] = [];

  if (isPostgresReady && pool) {
    try {
      const devRes = await pool.query('SELECT * FROM device_command_audit_logs ORDER BY timestamp DESC');
      devLogs = devRes.rows.map((r: any) => ({
        id: r.id,
        timestamp: r.timestamp ? new Date(r.timestamp).toISOString() : new Date().toISOString(),
        actor: {
          username: r.operator_username,
          role: r.operator_role || 'Super Administrator',
          ipAddress: r.operator_ip || '127.0.0.1',
        },
        deviceId: r.device_id,
        deviceName: r.device_name,
        deviceIp: r.device_ip,
        deviceVendor: r.device_vendor || 'cisco',
        deviceModel: r.device_model || undefined,
        deviceLocation: r.device_location || '',
        channel: r.channel || 'terminal_interactive',
        command: r.command,
        riskLevel: r.risk_level || 'low',
        status: r.status || 'success',
        outputSummary: r.output_summary || undefined,
        durationMs: r.duration_ms || 0,
        notes: r.notes || undefined,
        metadata: r.metadata || {},
      }));

      const srvRes = await pool.query('SELECT * FROM server_command_audit_logs ORDER BY timestamp DESC');
      srvLogs = srvRes.rows.map((r: any) => ({
        id: r.id,
        timestamp: r.timestamp ? new Date(r.timestamp).toISOString() : new Date().toISOString(),
        serverId: r.server_id,
        serverName: r.server_name,
        serverHost: r.server_host,
        operatorUsername: r.operator_username,
        operatorRole: r.operator_role,
        operatorIp: r.operator_ip,
        command: r.command,
        riskLevel: r.risk_level,
        status: r.status,
        channel: r.channel,
        durationMs: r.duration_ms,
        outputSummary: r.output_summary,
      }));

      const portalRes = await pool.query('SELECT * FROM portal_audit_logs ORDER BY timestamp DESC');
      portalLogs = portalRes.rows.map((r: any) => ({
        id: r.id,
        timestamp: r.timestamp ? new Date(r.timestamp).toISOString() : new Date().toISOString(),
        category: r.category,
        action: r.action,
        title: r.title,
        title_en: r.title_en,
        actor: {
          username: r.user_name,
          role: r.user_role || 'Super Administrator',
          ipAddress: r.client_ip || '127.0.0.1',
        },
        target: {
          type: r.target_type || 'device',
          id: r.target_id || undefined,
          name: r.target_name || '',
          location: r.target_location || undefined,
          ...(typeof r.target_data === 'object' ? r.target_data : {}),
        },
        severity: r.severity || 'info',
        status: r.status || 'success',
        details: r.details || '',
        details_en: r.details_en || '',
        changesDiff: Array.isArray(r.changes_diff) ? r.changes_diff : undefined,
      }));

      const secRes = await pool.query('SELECT * FROM audit_logs ORDER BY timestamp DESC');
      secLogs = secRes.rows;
    } catch (e) {
      console.error('[DB Query Error in exportAllAuditLogsPackage]', e);
    }
  }

  const store = loadFallbackStore();
  if (devLogs.length === 0 && Array.isArray(store.device_command_audit_logs)) {
    devLogs = store.device_command_audit_logs;
  }
  if (srvLogs.length === 0 && Array.isArray(store.server_command_audit_logs)) {
    srvLogs = store.server_command_audit_logs;
  }
  if (portalLogs.length === 0 && Array.isArray(store.portal_audit_logs)) {
    portalLogs = store.portal_audit_logs;
  }
  if (secLogs.length === 0 && Array.isArray(store.audit_logs)) {
    secLogs = store.audit_logs;
  }

  const stats = await getAuditStorageStats();
  const retentionConfig = await getLogRetentionConfig();

  return {
    packageType: 'NETTOPOLOGY_STANDALONE_AUDIT_LOGS_BACKUP',
    version: '1.400.0',
    exportedAt: new Date().toISOString(),
    stats,
    deviceCommandLogs: devLogs,
    serverCommandLogs: srvLogs,
    portalLogs: portalLogs,
    securityLogs: secLogs,
    retentionConfig,
  };
}

// -------------------------------------------------------------
// 12. Device Sticky Notes & Canvas Map Linking
// -------------------------------------------------------------
export async function getDeviceStickyNotes(): Promise<any[]> {
  let pgNotes: any[] = [];
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM device_sticky_notes ORDER BY updated_at DESC');
      pgNotes = res.rows.map((r: any) => ({
        id: r.id,
        linkedDeviceId: r.device_id,
        title: r.title || '',
        content: r.content || '',
        color: r.color || 'yellow',
        x: Number(r.x) || 100,
        y: Number(r.y) || 100,
        width: Number(r.width) || 230,
        viewMode: r.view_mode || 'card',
        createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
        updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
      }));
    } catch (e) {
      console.error('[DB Query Error in getDeviceStickyNotes]', e);
    }
  }

  const store = loadFallbackStore();
  const fallbackNotes = Array.isArray(store.device_sticky_notes) ? store.device_sticky_notes : [];

  // Also collect any sticky notes in custom maps that have a linkedDeviceId
  const maps = Array.isArray(store.custom_maps) ? store.custom_maps : [];
  const mapNotes: any[] = [];
  for (const m of maps) {
    if (Array.isArray(m.stickyNotes)) {
      for (const sn of m.stickyNotes) {
        if (sn && sn.linkedDeviceId) {
          mapNotes.push({
            id: sn.id,
            linkedDeviceId: sn.linkedDeviceId,
            title: sn.title || '',
            content: sn.content || '',
            color: sn.color || 'yellow',
            x: Number(sn.x) || 100,
            y: Number(sn.y) || 100,
            width: Number(sn.width) || 230,
            viewMode: sn.viewMode || 'card',
            createdAt: sn.createdAt || new Date().toISOString(),
            updatedAt: sn.updatedAt || new Date().toISOString(),
          });
        }
      }
    }
  }

  // Deduplicate and prioritize most recent
  const noteMap = new Map<string, any>();
  for (const n of mapNotes) {
    if (n && (n.linkedDeviceId || n.id)) {
      noteMap.set(n.linkedDeviceId || n.id, n);
    }
  }
  for (const n of fallbackNotes) {
    if (n && (n.linkedDeviceId || n.id)) {
      noteMap.set(n.linkedDeviceId || n.id, n);
    }
  }
  for (const n of pgNotes) {
    if (n && (n.linkedDeviceId || n.id)) {
      noteMap.set(n.linkedDeviceId || n.id, n);
    }
  }

  return Array.from(noteMap.values());
}

export async function saveDeviceStickyNote(note: any, previousDeviceId?: string): Promise<any> {
  if (!note) throw new Error('Invalid note data');
  const id = note.id || `note-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const deviceId = note.linkedDeviceId || note.deviceId;
  if (!deviceId) throw new Error('Device ID is required for device sticky note');

  const cleanDeviceId = deviceId.replace(/^hw-/, '');
  const hwDeviceId = 'hw-' + cleanDeviceId;

  const cleanPrev = previousDeviceId ? previousDeviceId.replace(/^hw-/, '') : undefined;
  const hwPrev = cleanPrev ? 'hw-' + cleanPrev : undefined;

  const normalizedNote = {
    id,
    linkedDeviceId: deviceId,
    title: note.title || '',
    content: note.content || '',
    color: note.color || 'yellow',
    x: Number(note.x) || 100,
    y: Number(note.y) || 100,
    width: Number(note.width) || 230,
    viewMode: note.viewMode || 'card',
    createdAt: note.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const store = loadFallbackStore();
  if (!Array.isArray(store.device_sticky_notes)) {
    store.device_sticky_notes = [];
  }

  // If reassigning from another device, clean up old device record in fallback store
  if (previousDeviceId && previousDeviceId !== deviceId) {
    store.device_sticky_notes = store.device_sticky_notes.filter(
      (n: any) =>
        n &&
        n.linkedDeviceId !== previousDeviceId &&
        n.linkedDeviceId !== cleanPrev &&
        n.linkedDeviceId !== hwPrev
    );
  }

  const existingIdx = store.device_sticky_notes.findIndex(
    (n: any) =>
      n.id === id ||
      n.linkedDeviceId === deviceId ||
      n.linkedDeviceId === cleanDeviceId ||
      n.linkedDeviceId === hwDeviceId
  );
  if (existingIdx >= 0) {
    normalizedNote.id = store.device_sticky_notes[existingIdx].id || normalizedNote.id;
    store.device_sticky_notes[existingIdx] = normalizedNote;
  } else {
    store.device_sticky_notes.push(normalizedNote);
  }

  // Update or attach in custom maps in fallback store
  if (Array.isArray(store.custom_maps)) {
    for (const m of store.custom_maps) {
      if (!Array.isArray(m.stickyNotes)) m.stickyNotes = [];
      const snIdx = m.stickyNotes.findIndex(
        (sn: any) =>
          sn.id === normalizedNote.id ||
          sn.linkedDeviceId === deviceId ||
          sn.linkedDeviceId === cleanDeviceId ||
          sn.linkedDeviceId === hwDeviceId
      );
      if (snIdx >= 0) {
        m.stickyNotes[snIdx] = {
          ...m.stickyNotes[snIdx],
          id: normalizedNote.id,
          title: normalizedNote.title,
          content: normalizedNote.content,
          color: normalizedNote.color,
          linkedDeviceId: normalizedNote.linkedDeviceId,
          updatedAt: normalizedNote.updatedAt,
        };
      } else {
        const hasDevice =
          (Array.isArray(m.deviceIds) &&
            (m.deviceIds.includes(deviceId) || m.deviceIds.includes(cleanDeviceId) || m.deviceIds.includes(hwDeviceId))) ||
          (m.devicePositions &&
            (m.devicePositions[deviceId] || m.devicePositions[cleanDeviceId] || m.devicePositions[hwDeviceId]));

        if (hasDevice) {
          const devPos =
            (m.devicePositions &&
              (m.devicePositions[deviceId] || m.devicePositions[cleanDeviceId] || m.devicePositions[hwDeviceId])) ||
            { x: 200, y: 150 };
          m.stickyNotes.push({
            ...normalizedNote,
            x: (devPos.x || 200) + 80,
            y: (devPos.y || 150) + 40,
          });
        }
      }
    }
  }

  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      // If reassigning from another device, clean up old device record in PostgreSQL
      if (previousDeviceId && previousDeviceId !== deviceId) {
        await pool.query(
          'DELETE FROM device_sticky_notes WHERE device_id = $1 OR device_id = $2',
          [previousDeviceId, cleanPrev]
        );
      }

      // Find if this device or id already has a record in device_sticky_notes table
      const existingRes = await pool.query(
        'SELECT id FROM device_sticky_notes WHERE id = $1 OR device_id = $2 OR device_id = $3 LIMIT 1',
        [id, deviceId, cleanDeviceId]
      );
      const targetId = existingRes.rows.length > 0 ? existingRes.rows[0].id : normalizedNote.id;
      normalizedNote.id = targetId;

      await pool.query(
        `INSERT INTO device_sticky_notes (id, device_id, title, content, color, x, y, width, view_mode, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (id) DO UPDATE SET
           device_id = EXCLUDED.device_id,
           title = EXCLUDED.title,
           content = EXCLUDED.content,
           color = EXCLUDED.color,
           x = EXCLUDED.x,
           y = EXCLUDED.y,
           width = EXCLUDED.width,
           view_mode = EXCLUDED.view_mode,
           updated_at = EXCLUDED.updated_at`,
        [
          targetId,
          normalizedNote.linkedDeviceId,
          normalizedNote.title,
          normalizedNote.content,
          normalizedNote.color,
          normalizedNote.x,
          normalizedNote.y,
          normalizedNote.width,
          normalizedNote.viewMode,
          normalizedNote.createdAt,
          normalizedNote.updatedAt,
        ]
      );

      // Also synchronize PostgreSQL custom_maps table
      try {
        const mapsRes = await pool.query('SELECT id, map_data FROM custom_maps');
        for (const row of mapsRes.rows) {
          const mapData = typeof row.map_data === 'string' ? JSON.parse(row.map_data) : (row.map_data || {});
          let stickyNotes = Array.isArray(mapData.stickyNotes) ? mapData.stickyNotes : [];
          const snIdx = stickyNotes.findIndex(
            (sn: any) =>
              sn.id === normalizedNote.id ||
              sn.linkedDeviceId === deviceId ||
              sn.linkedDeviceId === cleanDeviceId ||
              sn.linkedDeviceId === hwDeviceId
          );

          let updated = false;
          if (snIdx >= 0) {
            stickyNotes[snIdx] = {
              ...stickyNotes[snIdx],
              id: normalizedNote.id,
              title: normalizedNote.title,
              content: normalizedNote.content,
              color: normalizedNote.color,
              linkedDeviceId: normalizedNote.linkedDeviceId,
              updatedAt: normalizedNote.updatedAt,
            };
            updated = true;
          } else {
            const hasDev =
              (Array.isArray(mapData.deviceIds) &&
                (mapData.deviceIds.includes(deviceId) || mapData.deviceIds.includes(cleanDeviceId) || mapData.deviceIds.includes(hwDeviceId))) ||
              (mapData.devicePositions &&
                (mapData.devicePositions[deviceId] || mapData.devicePositions[cleanDeviceId] || mapData.devicePositions[hwDeviceId]));
            if (hasDev) {
              const devPos =
                (mapData.devicePositions &&
                  (mapData.devicePositions[deviceId] || mapData.devicePositions[cleanDeviceId] || mapData.devicePositions[hwDeviceId])) ||
                { x: 200, y: 150 };
              stickyNotes.push({
                ...normalizedNote,
                x: (devPos.x || 200) + 80,
                y: (devPos.y || 150) + 40,
              });
              updated = true;
            }
          }

          if (updated) {
            mapData.stickyNotes = stickyNotes;
            mapData.updatedAt = new Date().toISOString();
            await pool.query(
              'UPDATE custom_maps SET map_data = $1, updated_at = NOW() WHERE id = $2',
              [JSON.stringify(mapData), row.id]
            );
          }
        }
      } catch (mapSyncErr) {
        console.warn('[PostgreSQL custom_maps sync warning in saveDeviceStickyNote]', mapSyncErr);
      }
    } catch (e) {
      console.error('[DB Save Error in saveDeviceStickyNote]', e);
    }
  }

  return normalizedNote;
}

export async function deleteDeviceStickyNote(noteId: string, deviceId?: string, keepInMap: boolean = false): Promise<void> {
  const store = loadFallbackStore();
  let effectiveDeviceId = deviceId;

  // If effectiveDeviceId not provided, check fallbackStore and DB for matching note
  if (!effectiveDeviceId && Array.isArray(store.device_sticky_notes)) {
    const found = store.device_sticky_notes.find((n: any) => n.id === noteId);
    if (found?.linkedDeviceId) {
      effectiveDeviceId = found.linkedDeviceId;
    }
  }

  const cleanDeviceId = effectiveDeviceId ? effectiveDeviceId.replace(/^hw-/, '') : undefined;
  const hwDeviceId = cleanDeviceId ? 'hw-' + cleanDeviceId : undefined;

  const matchesTarget = (sn: any) => {
    if (!sn) return false;
    if (noteId && sn.id === noteId) return true;
    if (effectiveDeviceId && (sn.linkedDeviceId === effectiveDeviceId || sn.linkedDeviceId === cleanDeviceId || sn.linkedDeviceId === hwDeviceId)) return true;
    if (noteId && sn.linkedDeviceId === noteId) return true;
    return false;
  };

  if (Array.isArray(store.device_sticky_notes)) {
    store.device_sticky_notes = store.device_sticky_notes.filter((n: any) => !matchesTarget(n));
  }

  if (Array.isArray(store.custom_maps)) {
    for (const m of store.custom_maps) {
      if (Array.isArray(m.stickyNotes)) {
        if (keepInMap) {
          // Only unlink the note from device, retain the sticky note on the canvas
          m.stickyNotes = m.stickyNotes.map((sn: any) => {
            if (matchesTarget(sn)) {
              const updated = { ...sn };
              delete updated.linkedDeviceId;
              delete updated.device_id;
              return updated;
            }
            return sn;
          });
        } else {
          // Permanently remove the sticky note from the map
          m.stickyNotes = m.stickyNotes.filter((sn: any) => !matchesTarget(sn));
        }
      }
    }
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      if (!effectiveDeviceId) {
        try {
          const lookup = await pool.query('SELECT device_id FROM device_sticky_notes WHERE id = $1 LIMIT 1', [noteId]);
          if (lookup.rows.length > 0 && lookup.rows[0].device_id) {
            effectiveDeviceId = lookup.rows[0].device_id;
          }
        } catch {}
      }

      const cleanDev = effectiveDeviceId ? effectiveDeviceId.replace(/^hw-/, '') : null;
      const hwDev = cleanDev ? 'hw-' + cleanDev : null;

      await pool.query(
        `DELETE FROM device_sticky_notes 
         WHERE id = $1 
            OR device_id = $1 
            OR ($2::text IS NOT NULL AND (device_id = $2 OR device_id = $3 OR device_id = $4))`,
        [noteId, effectiveDeviceId || null, cleanDev || null, hwDev || null]
      );

      // Also synchronize PostgreSQL custom_maps table
      try {
        const mapsRes = await pool.query('SELECT id, map_data FROM custom_maps');
        for (const row of mapsRes.rows) {
          const mapData = typeof row.map_data === 'string' ? JSON.parse(row.map_data) : (row.map_data || {});
          if (Array.isArray(mapData.stickyNotes)) {
            let changed = false;
            if (keepInMap) {
              mapData.stickyNotes = mapData.stickyNotes.map((sn: any) => {
                if (matchesTarget(sn)) {
                  changed = true;
                  const updated = { ...sn };
                  delete updated.linkedDeviceId;
                  delete updated.device_id;
                  return updated;
                }
                return sn;
              });
            } else {
              const origLen = mapData.stickyNotes.length;
              mapData.stickyNotes = mapData.stickyNotes.filter((sn: any) => !matchesTarget(sn));
              if (mapData.stickyNotes.length !== origLen) changed = true;
            }

            if (changed) {
              mapData.updatedAt = new Date().toISOString();
              await pool.query(
                'UPDATE custom_maps SET map_data = $1, updated_at = NOW() WHERE id = $2',
                [JSON.stringify(mapData), row.id]
              );
            }
          }
        }
      } catch (mapErr) {
        console.warn('[PostgreSQL custom_maps cleanup warning in deleteDeviceStickyNote]', mapErr);
      }
    } catch (e) {
      console.error('[DB Delete Error in deleteDeviceStickyNote]', e);
    }
  }
}

// ==========================================
// REMOTE SERVERS FLEET CRUD & TAG OPERATIONS
// ==========================================

function rowToRemoteServer(r: any): RemoteServer {
  return {
    id: r.id,
    name: r.name || r.id,
    hostname: r.hostname || '',
    ip: r.ip || '',
    os_type: (r.os_type || 'linux').toLowerCase() as 'linux' | 'windows',
    os_distro: r.os_distro || (r.os_type === 'windows' ? 'Windows Server 2022' : 'Ubuntu 24.04 LTS'),
    environment: r.environment || 'Production',
    category: r.category || 'Application Server',
    role: r.role || 'General Server',
    tags: Array.isArray(r.tags) ? r.tags : (typeof r.tags === 'string' ? JSON.parse(r.tags || '[]') : []),
    ssh_port: Number(r.ssh_port) || 22,
    ssh_username: r.ssh_username || 'root',
    ssh_password: r.ssh_password || '',
    ssh_password_set: Boolean(r.ssh_password && String(r.ssh_password).trim().length > 0),
    ssh_vault_item_id: r.ssh_vault_item_id || undefined,
    ssh_key_path: r.ssh_key_path || '',
    default_shell: (r.default_shell || 'bash') as 'bash' | 'zsh' | 'sh',
    win_protocol: (r.win_protocol || 'rdp') as 'rdp' | 'powershell' | 'winrm',
    win_port: Number(r.win_port) || 3389,
    win_username: r.win_username || 'Administrator',
    win_password: r.win_password || '',
    win_password_set: Boolean(r.win_password && String(r.win_password).trim().length > 0),
    win_vault_item_id: r.win_vault_item_id || undefined,
    win_domain: r.win_domain && r.win_domain !== 'CORP.INTERNAL' ? r.win_domain : '',
    rdp_security: (['any', 'nla', 'tls', 'rdp'].includes(String(r.rdp_security || '').toLowerCase())
      ? String(r.rdp_security).toLowerCase()
      : 'any') as 'any' | 'nla' | 'tls' | 'rdp',
    prompt_password_on_connect: Boolean(r.prompt_password_on_connect),
    recording_policy: (['inherit', 'always', 'disabled'].includes(String(r.recording_policy || '').toLowerCase())
      ? String(r.recording_policy).toLowerCase()
      : 'inherit') as 'inherit' | 'always' | 'disabled',
    installed_web_servers: Array.isArray(r.installed_web_servers)
      ? r.installed_web_servers
      : (typeof r.installed_web_servers === 'string' ? JSON.parse(r.installed_web_servers || '[]') : []),
    installed_databases: Array.isArray(r.installed_databases)
      ? r.installed_databases
      : (typeof r.installed_databases === 'string' ? JSON.parse(r.installed_databases || '[]') : []),
    has_apache: Boolean(r.has_apache ?? (Array.isArray(r.installed_web_servers) ? r.installed_web_servers.includes('apache') : false)),
    has_nginx: Boolean(r.has_nginx ?? (Array.isArray(r.installed_web_servers) ? r.installed_web_servers.includes('nginx') : false)),
    has_postgresql: Boolean(r.has_postgresql ?? (Array.isArray(r.installed_databases) ? r.installed_databases.includes('postgresql') : false)),
    has_mysql: Boolean(r.has_mysql ?? (Array.isArray(r.installed_databases) ? r.installed_databases.includes('mysql') : false)),
    server_type: r.server_type || (r.has_postgresql && !r.has_nginx && !r.has_apache ? 'postgresql' : r.has_mysql && !r.has_nginx && !r.has_apache ? 'mysql' : r.has_nginx && !r.has_apache ? 'nginx' : r.has_apache && !r.has_nginx ? 'apache' : r.os_type || 'linux'),
    web_http_port: r.web_http_port ? Number(r.web_http_port) : 80,
    web_https_port: r.web_https_port ? Number(r.web_https_port) : 443,
    postgres_port: r.postgres_port ? Number(r.postgres_port) : 5432,
    postgres_user: r.postgres_user || 'postgres',
    postgres_password: r.postgres_password || '',
    postgres_password_set: Boolean(r.postgres_password && String(r.postgres_password).trim().length > 0),
    postgres_database: r.postgres_database || 'postgres',
    db_vault_item_id: r.db_vault_item_id || undefined,
    mysql_port: r.mysql_port ? Number(r.mysql_port) : 3306,
    mysql_user: r.mysql_user || 'root',
    mysql_password: r.mysql_password || '',
    mysql_password_set: Boolean(r.mysql_password && String(r.mysql_password).trim().length > 0),
    mysql_database: r.mysql_database || 'mysql',
    status: (r.status || 'untested') as 'online' | 'offline' | 'unreachable' | 'untested',
    cpu_cores: r.cpu_cores !== undefined && r.cpu_cores !== null && Number(r.cpu_cores) > 0 ? Number(r.cpu_cores) : undefined,
    ram_gb: r.ram_gb !== undefined && r.ram_gb !== null && Number(r.ram_gb) > 0 ? Number(r.ram_gb) : undefined,
    disk_gb: r.disk_gb !== undefined && r.disk_gb !== null && Number(r.disk_gb) > 0 ? Number(r.disk_gb) : undefined,
    uptime_str: r.uptime_str || '',
    location: r.location || 'Datacenter A',
    notes: r.notes || '',
    created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
    updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
  };
}

/**
 * Scrubs sensitive PostgreSQL passwords and credentials before sending server objects to frontend API consumers.
 * Indicates `postgres_password_set: true` so UI knows a password is saved on server.
 */
export function sanitizeRemoteServerForClient(s: RemoteServer): RemoteServer {
  return {
    ...s,
    win_password_set: Boolean(
      s.win_password_set || s.win_vault_item_id || (s.win_password && String(s.win_password).trim().length > 0)
    ),
    win_password: '', // Stripped to ensure zero-leak credential confidentiality
    ssh_password_set: Boolean(
      s.ssh_password_set || s.ssh_vault_item_id || (s.ssh_password && String(s.ssh_password).trim().length > 0)
    ),
    ssh_password: '', // Stripped to ensure zero-leak credential confidentiality
    postgres_password_set: Boolean(
      s.postgres_password_set || s.db_vault_item_id || (s.postgres_password && String(s.postgres_password).trim().length > 0)
    ),
    postgres_password: '', // Stripped to ensure zero-leak credential confidentiality
    mysql_password_set: Boolean(
      s.mysql_password_set || s.db_vault_item_id || (s.mysql_password && String(s.mysql_password).trim().length > 0)
    ),
    mysql_password: '', // Stripped to ensure zero-leak credential confidentiality
  };
}

export async function getAllRemoteServers(): Promise<RemoteServer[]> {
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM remote_servers ORDER BY created_at DESC');
      if (res.rows && res.rows.length > 0) {
        const store = loadFallbackStore();
        const existingById = new Map<string, any>();
        if (Array.isArray(store.remote_servers)) {
          for (const existing of store.remote_servers) {
            if (existing?.id) existingById.set(existing.id, existing);
          }
        }
        const list = res.rows.map((r: any) => {
          const mapped = rowToRemoteServer(r);
          const local = existingById.get(mapped.id);
          if (local) {
            if (!mapped.win_password && local.win_password) {
              mapped.win_password = local.win_password;
              pool?.query('UPDATE remote_servers SET win_password = $1 WHERE id = $2', [local.win_password, mapped.id]).catch(() => {});
            }
            if ((!mapped.rdp_security || mapped.rdp_security === 'any') && local.rdp_security) {
              mapped.rdp_security = local.rdp_security;
            }
          }
          return mapped;
        });
        // Keep fallback store synchronized with PostgreSQL
        try {
          store.remote_servers = list;
          saveFallbackStore(store);
        } catch {
          // ignore fallback sync error
        }
        return list;
      }
    } catch (e) {
      console.warn('[DB Error getAllRemoteServers, falling back to local store]', e);
    }
  }

  const store = loadFallbackStore();
  if (!Array.isArray(store.remote_servers)) {
    store.remote_servers = [];
    saveFallbackStore(store);
  }
  return store.remote_servers;
}

export async function getRemoteServerById(id: string): Promise<RemoteServer | null> {
  const cleanId = (id || '').trim();
  if (!cleanId) return null;

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query(
        'SELECT * FROM remote_servers WHERE id = $1 OR LOWER(id) = LOWER($1) OR ip = $1 LIMIT 1',
        [cleanId]
      );
      if (res.rows && res.rows.length > 0) {
        const srv = rowToRemoteServer(res.rows[0]);
        // Also ensure fallback store is populated with this server
        try {
          const store = loadFallbackStore();
          if (!Array.isArray(store.remote_servers)) {
            store.remote_servers = [];
          }
          const fIdx = store.remote_servers.findIndex(
            (s) => s.id === srv.id || s.id.toLowerCase() === srv.id.toLowerCase()
          );
          if (fIdx >= 0) {
            const local = store.remote_servers[fIdx];
            if (!srv.win_password && local.win_password) {
              srv.win_password = local.win_password;
              pool?.query('UPDATE remote_servers SET win_password = $1 WHERE id = $2', [local.win_password, srv.id]).catch(() => {});
            }
            if ((!srv.rdp_security || srv.rdp_security === 'any') && local.rdp_security) {
              srv.rdp_security = local.rdp_security;
            }
            store.remote_servers[fIdx] = srv;
          } else {
            store.remote_servers.push(srv);
          }
          saveFallbackStore(store);
        } catch {
          // ignore
        }
        return srv;
      }
    } catch (e) {
      console.warn('[DB Error getRemoteServerById, falling back to local store]', e);
    }
  }

  const store = loadFallbackStore();
  const found = (store.remote_servers || []).find(
    (s) => s.id === cleanId || s.id.toLowerCase() === cleanId.toLowerCase() || s.ip === cleanId
  );
  if (found) return found;

  const defaultFound = DEFAULT_REMOTE_SERVERS.find(
    (s) => s.id === cleanId || s.id.toLowerCase() === cleanId.toLowerCase() || s.ip === cleanId
  );
  return defaultFound ? { ...defaultFound } : null;
}

export const getServerById = getRemoteServerById;
export const getAllServers = getAllRemoteServers;

export async function createRemoteServer(data: Partial<RemoteServer>): Promise<RemoteServer> {
  const newServer: RemoteServer = {
    id: data.id || `srv-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
    name: data.name?.trim() || 'New Server',
    hostname: data.hostname?.trim() || '',
    ip: data.ip?.trim() || '127.0.0.1',
    os_type: data.os_type || 'linux',
    os_distro: data.os_distro || (data.os_type === 'windows' ? 'Windows Server 2022' : 'Ubuntu 24.04 LTS'),
    environment: data.environment || 'Production',
    category: data.category || 'Application Server',
    role: data.role || 'General Server',
    tags: Array.isArray(data.tags) ? data.tags.map((t) => t.trim()).filter(Boolean) : [],
    ssh_port: Number(data.ssh_port) || 22,
    ssh_username: (data.ssh_username || (data as any).ssh_user)?.trim() || (data.os_type === 'windows' ? 'Administrator' : 'root'),
    ssh_password: data.prompt_password_on_connect ? '' : (data.ssh_password || (data as any).ssh_pass || ''),
    ssh_password_set: Boolean(!data.prompt_password_on_connect && (data.ssh_password || (data as any).ssh_pass) && String(data.ssh_password || (data as any).ssh_pass).trim().length > 0),
    ssh_key_path: data.ssh_key_path || '',
    default_shell: data.default_shell || 'bash',
    win_protocol: data.win_protocol || 'rdp',
    win_port: Number(data.win_port) || 3389,
    win_username: (data.win_username || (data as any).win_user)?.trim() || 'Administrator',
    win_password: data.prompt_password_on_connect ? '' : (data.win_password || (data as any).win_pass || ''),
    win_password_set: Boolean(!data.prompt_password_on_connect && (data.win_password || (data as any).win_pass) && String(data.win_password || (data as any).win_pass).trim().length > 0),
    win_domain: data.win_domain?.trim() && data.win_domain.trim() !== 'CORP.INTERNAL' ? data.win_domain.trim() : '',
    rdp_security: (['any', 'nla', 'tls', 'rdp'].includes(String(data.rdp_security || '').toLowerCase())
      ? String(data.rdp_security).toLowerCase()
      : 'any') as 'any' | 'nla' | 'tls' | 'rdp',
    vnc_port: Number(data.vnc_port) || 5900,
    vnc_username: data.vnc_username?.trim() || '',
    vnc_password: data.prompt_password_on_connect ? '' : (data.vnc_password || ''),
    prompt_password_on_connect: Boolean(data.prompt_password_on_connect),
    recording_policy: (['inherit', 'always', 'disabled'].includes(String((data as any).recording_policy || '').toLowerCase())
      ? String((data as any).recording_policy).toLowerCase()
      : 'inherit') as 'inherit' | 'always' | 'disabled',
    installed_web_servers: Array.isArray(data.installed_web_servers) ? data.installed_web_servers : (
      [
        ...(data.has_apache ? ['apache'] : []),
        ...(data.has_nginx ? ['nginx'] : [])
      ]
    ),
    installed_databases: Array.isArray(data.installed_databases) ? data.installed_databases : (
      [
        ...(data.has_postgresql ? ['postgresql'] : []),
        ...(data.has_mysql ? ['mysql'] : [])
      ]
    ),
    has_apache: Boolean(data.has_apache ?? (Array.isArray(data.installed_web_servers) ? data.installed_web_servers.includes('apache') : false)),
    has_nginx: Boolean(data.has_nginx ?? (Array.isArray(data.installed_web_servers) ? data.installed_web_servers.includes('nginx') : false)),
    has_postgresql: Boolean(data.has_postgresql ?? (Array.isArray(data.installed_databases) ? data.installed_databases.includes('postgresql') : false)),
    has_mysql: Boolean(data.has_mysql ?? (Array.isArray(data.installed_databases) ? data.installed_databases.includes('mysql') : false)),
    server_type: data.server_type || (data.has_postgresql && !data.has_nginx && !data.has_apache ? 'postgresql' : data.has_mysql && !data.has_nginx && !data.has_apache ? 'mysql' : data.has_nginx && !data.has_apache ? 'nginx' : data.has_apache && !data.has_nginx ? 'apache' : data.os_type || 'linux'),
    web_http_port: data.web_http_port ? Number(data.web_http_port) : 80,
    web_https_port: data.web_https_port ? Number(data.web_https_port) : 443,
    postgres_port: data.postgres_port ? Number(data.postgres_port) : 5432,
    postgres_user: data.postgres_user?.trim() || 'postgres',
    postgres_password: data.postgres_password ? encryptServerSecret(data.postgres_password.trim()) : '',
    postgres_password_set: Boolean(data.postgres_password && data.postgres_password.trim().length > 0),
    postgres_database: data.postgres_database?.trim() || 'postgres',
    mysql_port: data.mysql_port ? Number(data.mysql_port) : 3306,
    mysql_user: data.mysql_user?.trim() || 'root',
    mysql_password: data.mysql_password ? encryptServerSecret(data.mysql_password.trim()) : '',
    mysql_password_set: Boolean(data.mysql_password && data.mysql_password.trim().length > 0),
    mysql_database: data.mysql_database?.trim() || 'mysql',
    status: data.status || 'untested',
    cpu_cores: data.cpu_cores !== undefined && data.cpu_cores !== null && Number(data.cpu_cores) > 0 ? Number(data.cpu_cores) : undefined,
    ram_gb: data.ram_gb !== undefined && data.ram_gb !== null && Number(data.ram_gb) > 0 ? Number(data.ram_gb) : undefined,
    disk_gb: data.disk_gb !== undefined && data.disk_gb !== null && Number(data.disk_gb) > 0 ? Number(data.disk_gb) : undefined,
    uptime_str: data.uptime_str || '',
    location: data.location?.trim() || 'Datacenter A',
    notes: data.notes?.trim() || '',
    ssh_vault_item_id: data.ssh_vault_item_id?.trim() || undefined,
    win_vault_item_id: data.win_vault_item_id?.trim() || undefined,
    db_vault_item_id: data.db_vault_item_id?.trim() || undefined,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  // Always update JSON fallback store
  const store = loadFallbackStore();
  if (!Array.isArray(store.remote_servers)) {
    store.remote_servers = [];
  }
  store.remote_servers.push(newServer);
  saveFallbackStore(store);

  // PostgreSQL write
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO remote_servers (
          id, name, hostname, ip, os_type, os_distro, environment, category, role, tags,
          ssh_port, ssh_username, ssh_password, ssh_key_path, default_shell,
          win_protocol, win_port, win_username, win_password, win_domain, rdp_security,
          status, cpu_cores, ram_gb, disk_gb, uptime_str, location, notes,
          prompt_password_on_connect,
          installed_web_servers, installed_databases, has_apache, has_nginx, has_postgresql, has_mysql,
          postgres_port, postgres_user, postgres_password, postgres_database,
          server_type, mysql_port, mysql_user, mysql_password, mysql_database, web_http_port, web_https_port,
          ssh_vault_item_id, win_vault_item_id, db_vault_item_id,
          created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35, $36, $37, $38, $39, $40, $41, $42, $43, $44, $45, $46, $47, $48, $49, $50, $51)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          hostname = EXCLUDED.hostname,
          ip = EXCLUDED.ip,
          os_type = EXCLUDED.os_type,
          os_distro = EXCLUDED.os_distro,
          environment = EXCLUDED.environment,
          category = EXCLUDED.category,
          role = EXCLUDED.role,
          tags = EXCLUDED.tags,
          ssh_port = EXCLUDED.ssh_port,
          ssh_username = EXCLUDED.ssh_username,
          ssh_password = EXCLUDED.ssh_password,
          ssh_key_path = EXCLUDED.ssh_key_path,
          default_shell = EXCLUDED.default_shell,
          win_protocol = EXCLUDED.win_protocol,
          win_port = EXCLUDED.win_port,
          win_username = EXCLUDED.win_username,
          win_password = EXCLUDED.win_password,
          win_domain = EXCLUDED.win_domain,
          rdp_security = EXCLUDED.rdp_security,
          status = EXCLUDED.status,
          cpu_cores = EXCLUDED.cpu_cores,
          ram_gb = EXCLUDED.ram_gb,
          disk_gb = EXCLUDED.disk_gb,
          uptime_str = EXCLUDED.uptime_str,
          location = EXCLUDED.location,
          notes = EXCLUDED.notes,
          prompt_password_on_connect = EXCLUDED.prompt_password_on_connect,
          installed_web_servers = EXCLUDED.installed_web_servers,
          installed_databases = EXCLUDED.installed_databases,
          has_apache = EXCLUDED.has_apache,
          has_nginx = EXCLUDED.has_nginx,
          has_postgresql = EXCLUDED.has_postgresql,
          has_mysql = EXCLUDED.has_mysql,
          postgres_port = EXCLUDED.postgres_port,
          postgres_user = EXCLUDED.postgres_user,
          postgres_password = EXCLUDED.postgres_password,
          postgres_database = EXCLUDED.postgres_database,
          server_type = EXCLUDED.server_type,
          mysql_port = EXCLUDED.mysql_port,
          mysql_user = EXCLUDED.mysql_user,
          mysql_password = EXCLUDED.mysql_password,
          mysql_database = EXCLUDED.mysql_database,
          web_http_port = EXCLUDED.web_http_port,
          web_https_port = EXCLUDED.web_https_port,
          ssh_vault_item_id = EXCLUDED.ssh_vault_item_id,
          win_vault_item_id = EXCLUDED.win_vault_item_id,
          db_vault_item_id = EXCLUDED.db_vault_item_id,
          updated_at = NOW()`,
        [
          newServer.id,
          newServer.name,
          newServer.hostname || '',
          newServer.ip,
          newServer.os_type,
          newServer.os_distro || '',
          newServer.environment,
          newServer.category,
          newServer.role,
          JSON.stringify(newServer.tags),
          newServer.ssh_port || 22,
          newServer.ssh_username || 'root',
          newServer.ssh_password || '',
          newServer.ssh_key_path || '',
          newServer.default_shell || 'bash',
          newServer.win_protocol || 'rdp',
          newServer.win_port || 3389,
          newServer.win_username || 'Administrator',
          newServer.win_password || '',
          newServer.win_domain || '',
          newServer.rdp_security || 'any',
          newServer.status,
          newServer.cpu_cores ?? null,
          newServer.ram_gb ?? null,
          newServer.disk_gb ?? null,
          newServer.uptime_str || null,
          newServer.location || '',
          newServer.notes || '',
          Boolean(newServer.prompt_password_on_connect),
          JSON.stringify(newServer.installed_web_servers || []),
          JSON.stringify(newServer.installed_databases || []),
          Boolean(newServer.has_apache),
          Boolean(newServer.has_nginx),
          Boolean(newServer.has_postgresql),
          Boolean(newServer.has_mysql),
          newServer.postgres_port || 5432,
          newServer.postgres_user || 'postgres',
          newServer.postgres_password || '',
          newServer.postgres_database || 'postgres',
          newServer.server_type || 'linux',
          newServer.mysql_port || 3306,
          newServer.mysql_user || 'root',
          newServer.mysql_password || '',
          newServer.mysql_database || 'mysql',
          newServer.web_http_port || 80,
          newServer.web_https_port || 443,
          newServer.ssh_vault_item_id || null,
          newServer.win_vault_item_id || null,
          newServer.db_vault_item_id || null,
          newServer.created_at,
          newServer.updated_at,
        ]
      );
      await updateServerRecordingPolicyColumn(newServer.id, newServer.recording_policy || 'inherit');
    } catch (e) {
      console.error('[DB Error createRemoteServer in PostgreSQL]', e);
    }
  }

  return newServer;
}

export async function updateRemoteServer(id: string, updates: Partial<RemoteServer>): Promise<RemoteServer | null> {
  const cleanId = (id || updates.id || '').trim();
  if (!cleanId) return null;

  // 1. Fetch current existing server from PostgreSQL, fallback store, or defaults
  let current = await getRemoteServerById(cleanId);
  const store = loadFallbackStore();
  if (!Array.isArray(store.remote_servers)) {
    store.remote_servers = [];
  }
  let storeIdx = store.remote_servers.findIndex(
    (s) => s.id === cleanId || s.id.toLowerCase() === cleanId.toLowerCase() || (updates.ip && s.ip === updates.ip)
  );
  if (!current && storeIdx >= 0) {
    current = store.remote_servers[storeIdx];
  }
  if (!current) {
    const defaultFound = DEFAULT_REMOTE_SERVERS.find(
      (s) => s.id === cleanId || s.id.toLowerCase() === cleanId.toLowerCase() || (updates.ip && s.ip === updates.ip)
    );
    if (defaultFound) {
      current = { ...defaultFound };
    }
  }

  if (!current) {
    console.warn(`[updateRemoteServer] Server not found for ID "${cleanId}"`);
    return null;
  }

  const targetId = current.id || cleanId;
  const updated: RemoteServer = {
    ...current,
    ...updates,
    id: targetId,
    name: updates.name !== undefined ? updates.name.trim() : current.name,
    hostname: updates.hostname !== undefined ? updates.hostname.trim() : (current.hostname || ''),
    ip: updates.ip !== undefined ? updates.ip.trim() : current.ip,
    os_type: updates.os_type !== undefined ? updates.os_type : current.os_type,
    os_distro: updates.os_distro !== undefined ? updates.os_distro.trim() : current.os_distro,
    environment: updates.environment !== undefined ? updates.environment : current.environment,
    category: updates.category !== undefined ? updates.category : current.category,
    role: updates.role !== undefined ? updates.role : current.role,
    tags: Array.isArray(updates.tags) ? updates.tags : (current.tags || []),
    ssh_port: updates.ssh_port !== undefined ? Number(updates.ssh_port) : current.ssh_port,
    ssh_username: updates.ssh_username !== undefined
      ? updates.ssh_username.trim()
      : (updates as any).ssh_user !== undefined
      ? (updates as any).ssh_user.trim()
      : current.ssh_username,
    ssh_password: updates.prompt_password_on_connect
      ? ''
      : (updates.ssh_password !== undefined && updates.ssh_password.trim() !== ''
          ? updates.ssh_password.trim()
          : (current.ssh_password || '')),
    ssh_password_set: Boolean(
      (updates.ssh_password !== undefined && updates.ssh_password.trim().length > 0) ||
      (!updates.prompt_password_on_connect && (current.ssh_password && String(current.ssh_password).trim().length > 0))
    ),
    ssh_key_path: updates.ssh_key_path !== undefined ? updates.ssh_key_path : current.ssh_key_path,
    default_shell: updates.default_shell !== undefined ? updates.default_shell : current.default_shell,
    win_protocol: updates.win_protocol !== undefined ? updates.win_protocol : current.win_protocol,
    win_port: updates.win_port !== undefined ? Number(updates.win_port) : current.win_port,
    win_username: updates.win_username !== undefined
      ? updates.win_username.trim()
      : (updates as any).win_user !== undefined
      ? (updates as any).win_user.trim()
      : current.win_username,
    win_password: updates.prompt_password_on_connect
      ? ''
      : (updates.win_password !== undefined && updates.win_password.trim() !== ''
          ? updates.win_password.trim()
          : ((current as any).win_password || '')),
    win_password_set: Boolean(
      (updates.win_password !== undefined && updates.win_password.trim().length > 0) ||
      (!updates.prompt_password_on_connect && ((current as any).win_password && String((current as any).win_password).trim().length > 0))
    ),
    win_domain: updates.win_domain !== undefined ? updates.win_domain.trim() : (current.win_domain && current.win_domain !== 'CORP.INTERNAL' ? current.win_domain : ''),
    rdp_security: (updates.rdp_security !== undefined
      ? (['any', 'nla', 'tls', 'rdp'].includes(String(updates.rdp_security).toLowerCase()) ? String(updates.rdp_security).toLowerCase() : 'any')
      : (current.rdp_security || 'any')) as 'any' | 'nla' | 'tls' | 'rdp',
    vnc_port: updates.vnc_port !== undefined ? Number(updates.vnc_port) : (current as any).vnc_port,
    vnc_username: updates.vnc_username !== undefined ? updates.vnc_username.trim() : (current as any).vnc_username,
    vnc_password: updates.prompt_password_on_connect
      ? ''
      : (updates.vnc_password !== undefined ? updates.vnc_password : (current as any).vnc_password || ''),
    prompt_password_on_connect: updates.prompt_password_on_connect !== undefined
      ? Boolean(updates.prompt_password_on_connect)
      : (current.prompt_password_on_connect ?? false),
    recording_policy: (updates as any).recording_policy !== undefined
      ? (['inherit', 'always', 'disabled'].includes(String((updates as any).recording_policy).toLowerCase())
          ? String((updates as any).recording_policy).toLowerCase()
          : 'inherit') as 'inherit' | 'always' | 'disabled'
      : ((current as any).recording_policy || 'inherit'),
    installed_web_servers: updates.installed_web_servers !== undefined
      ? updates.installed_web_servers
      : (updates.has_apache !== undefined || updates.has_nginx !== undefined
          ? [
              ...((updates.has_apache ?? current.has_apache) ? ['apache'] : []),
              ...((updates.has_nginx ?? current.has_nginx) ? ['nginx'] : [])
            ]
          : (current.installed_web_servers || [])),
    installed_databases: updates.installed_databases !== undefined
      ? updates.installed_databases
      : (updates.has_postgresql !== undefined || updates.has_mysql !== undefined
          ? [
              ...((updates.has_postgresql ?? current.has_postgresql) ? ['postgresql'] : []),
              ...((updates.has_mysql ?? current.has_mysql) ? ['mysql'] : [])
            ]
          : (current.installed_databases || [])),
    has_apache: updates.has_apache !== undefined
      ? Boolean(updates.has_apache)
      : (Array.isArray(updates.installed_web_servers) ? updates.installed_web_servers.includes('apache') : (current.has_apache ?? false)),
    has_nginx: updates.has_nginx !== undefined
      ? Boolean(updates.has_nginx)
      : (Array.isArray(updates.installed_web_servers) ? updates.installed_web_servers.includes('nginx') : (current.has_nginx ?? false)),
    has_postgresql: updates.has_postgresql !== undefined
      ? Boolean(updates.has_postgresql)
      : (Array.isArray(updates.installed_databases) ? updates.installed_databases.includes('postgresql') : (current.has_postgresql ?? false)),
    has_mysql: updates.has_mysql !== undefined
      ? Boolean(updates.has_mysql)
      : (Array.isArray(updates.installed_databases) ? updates.installed_databases.includes('mysql') : (current.has_mysql ?? false)),
    postgres_port: updates.postgres_port !== undefined ? (Number(updates.postgres_port) || 5432) : (current.postgres_port || 5432),
    postgres_user: updates.postgres_user !== undefined ? updates.postgres_user.trim() : (current.postgres_user || 'postgres'),
    postgres_password: updates.postgres_password !== undefined && updates.postgres_password.trim() !== ''
      ? encryptServerSecret(updates.postgres_password.trim())
      : (current.postgres_password || ''),
    postgres_password_set: Boolean(
      (updates.postgres_password !== undefined && updates.postgres_password.trim().length > 0) ||
      (current.postgres_password && current.postgres_password.length > 0)
    ),
    postgres_database: updates.postgres_database !== undefined ? updates.postgres_database.trim() : (current.postgres_database || 'postgres'),
    server_type: updates.server_type !== undefined
      ? updates.server_type
      : current.server_type,
    web_http_port: updates.web_http_port !== undefined ? Number(updates.web_http_port) : current.web_http_port,
    web_https_port: updates.web_https_port !== undefined ? Number(updates.web_https_port) : current.web_https_port,
    mysql_port: updates.mysql_port !== undefined ? (Number(updates.mysql_port) || 3306) : (current.mysql_port || 3306),
    mysql_user: updates.mysql_user !== undefined ? updates.mysql_user.trim() : (current.mysql_user || 'root'),
    mysql_password: updates.mysql_password !== undefined && updates.mysql_password.trim() !== ''
      ? encryptServerSecret(updates.mysql_password.trim())
      : (current.mysql_password || ''),
    mysql_password_set: Boolean(
      (updates.mysql_password !== undefined && updates.mysql_password.trim().length > 0) ||
      (current.mysql_password && current.mysql_password.length > 0)
    ),
    mysql_database: updates.mysql_database !== undefined ? updates.mysql_database.trim() : (current.mysql_database || 'mysql'),
    status: updates.status !== undefined ? updates.status : (current.status || 'untested'),
    cpu_cores: updates.cpu_cores !== undefined ? (updates.cpu_cores !== null && Number(updates.cpu_cores) > 0 ? Number(updates.cpu_cores) : undefined) : current.cpu_cores,
    ram_gb: updates.ram_gb !== undefined ? (updates.ram_gb !== null && Number(updates.ram_gb) > 0 ? Number(updates.ram_gb) : undefined) : current.ram_gb,
    disk_gb: updates.disk_gb !== undefined ? (updates.disk_gb !== null && Number(updates.disk_gb) > 0 ? Number(updates.disk_gb) : undefined) : current.disk_gb,
    uptime_str: updates.uptime_str !== undefined ? updates.uptime_str : current.uptime_str,
    location: updates.location !== undefined ? updates.location.trim() : current.location,
    notes: updates.notes !== undefined ? updates.notes.trim() : (updates.description !== undefined ? updates.description.trim() : (current.notes || current.description || '')),
    description: updates.description !== undefined ? updates.description.trim() : (updates.notes !== undefined ? updates.notes.trim() : (current.description || current.notes || '')),
    ssh_vault_item_id: updates.ssh_vault_item_id !== undefined ? (updates.ssh_vault_item_id ? updates.ssh_vault_item_id.trim() : undefined) : current.ssh_vault_item_id,
    win_vault_item_id: updates.win_vault_item_id !== undefined ? (updates.win_vault_item_id ? updates.win_vault_item_id.trim() : undefined) : current.win_vault_item_id,
    db_vault_item_id: updates.db_vault_item_id !== undefined ? (updates.db_vault_item_id ? updates.db_vault_item_id.trim() : undefined) : current.db_vault_item_id,
    updated_at: new Date().toISOString(),
  };

  // 2. Persist in fallback store
  if (storeIdx >= 0) {
    store.remote_servers[storeIdx] = updated;
  } else {
    const existingIdx = store.remote_servers.findIndex((s) => s.id === targetId);
    if (existingIdx >= 0) {
      store.remote_servers[existingIdx] = updated;
    } else {
      store.remote_servers.push(updated);
    }
  }
  saveFallbackStore(store);

  // 3. Upsert / Update in PostgreSQL
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO remote_servers (
          id, name, hostname, ip, os_type, os_distro, environment, category, role, tags,
          ssh_port, ssh_username, ssh_password, ssh_key_path, default_shell,
          win_protocol, win_port, win_username, win_password, win_domain, rdp_security,
          status, cpu_cores, ram_gb, disk_gb, uptime_str, location, notes,
          prompt_password_on_connect,
          installed_web_servers, installed_databases, has_apache, has_nginx, has_postgresql, has_mysql,
          postgres_port, postgres_user, postgres_password, postgres_database,
          server_type, mysql_port, mysql_user, mysql_password, mysql_database, web_http_port, web_https_port,
          ssh_vault_item_id, win_vault_item_id, db_vault_item_id,
          created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35, $36, $37, $38, $39, $40, $41, $42, $43, $44, $45, $46, $47, $48, $49, $50, $51)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          hostname = EXCLUDED.hostname,
          ip = EXCLUDED.ip,
          os_type = EXCLUDED.os_type,
          os_distro = EXCLUDED.os_distro,
          environment = EXCLUDED.environment,
          category = EXCLUDED.category,
          role = EXCLUDED.role,
          tags = EXCLUDED.tags,
          ssh_port = EXCLUDED.ssh_port,
          ssh_username = EXCLUDED.ssh_username,
          ssh_password = EXCLUDED.ssh_password,
          ssh_key_path = EXCLUDED.ssh_key_path,
          default_shell = EXCLUDED.default_shell,
          win_protocol = EXCLUDED.win_protocol,
          win_port = EXCLUDED.win_port,
          win_username = EXCLUDED.win_username,
          win_password = EXCLUDED.win_password,
          win_domain = EXCLUDED.win_domain,
          rdp_security = EXCLUDED.rdp_security,
          status = EXCLUDED.status,
          cpu_cores = EXCLUDED.cpu_cores,
          ram_gb = EXCLUDED.ram_gb,
          disk_gb = EXCLUDED.disk_gb,
          uptime_str = EXCLUDED.uptime_str,
          location = EXCLUDED.location,
          notes = EXCLUDED.notes,
          prompt_password_on_connect = EXCLUDED.prompt_password_on_connect,
          installed_web_servers = EXCLUDED.installed_web_servers,
          installed_databases = EXCLUDED.installed_databases,
          has_apache = EXCLUDED.has_apache,
          has_nginx = EXCLUDED.has_nginx,
          has_postgresql = EXCLUDED.has_postgresql,
          has_mysql = EXCLUDED.has_mysql,
          postgres_port = EXCLUDED.postgres_port,
          postgres_user = EXCLUDED.postgres_user,
          postgres_password = EXCLUDED.postgres_password,
          postgres_database = EXCLUDED.postgres_database,
          server_type = EXCLUDED.server_type,
          mysql_port = EXCLUDED.mysql_port,
          mysql_user = EXCLUDED.mysql_user,
          mysql_password = EXCLUDED.mysql_password,
          mysql_database = EXCLUDED.mysql_database,
          web_http_port = EXCLUDED.web_http_port,
          web_https_port = EXCLUDED.web_https_port,
          ssh_vault_item_id = EXCLUDED.ssh_vault_item_id,
          win_vault_item_id = EXCLUDED.win_vault_item_id,
          db_vault_item_id = EXCLUDED.db_vault_item_id,
          updated_at = NOW()`,
        [
          updated.id,
          updated.name,
          updated.hostname || '',
          updated.ip,
          updated.os_type,
          updated.os_distro || '',
          updated.environment,
          updated.category,
          updated.role || 'General Server',
          JSON.stringify(updated.tags || []),
          updated.ssh_port,
          updated.ssh_username,
          updated.ssh_password,
          updated.ssh_key_path,
          updated.default_shell,
          updated.win_protocol,
          updated.win_port,
          updated.win_username,
          updated.win_password || '',
          updated.win_domain || '',
          updated.rdp_security || 'any',
          updated.status,
          updated.cpu_cores,
          updated.ram_gb,
          updated.disk_gb,
          updated.uptime_str,
          updated.location,
          updated.notes,
          Boolean(updated.prompt_password_on_connect),
          JSON.stringify(updated.installed_web_servers || []),
          JSON.stringify(updated.installed_databases || []),
          Boolean(updated.has_apache),
          Boolean(updated.has_nginx),
          Boolean(updated.has_postgresql),
          Boolean(updated.has_mysql),
          updated.postgres_port || 5432,
          updated.postgres_user || 'postgres',
          updated.postgres_password || '',
          updated.postgres_database || 'postgres',
          updated.server_type || 'linux',
          updated.mysql_port || 3306,
          updated.mysql_user || 'root',
          updated.mysql_password || '',
          updated.mysql_database || 'mysql',
          updated.web_http_port || 80,
          updated.web_https_port || 443,
          updated.ssh_vault_item_id || null,
          updated.win_vault_item_id || null,
          updated.db_vault_item_id || null,
          updated.created_at || new Date().toISOString(),
          updated.updated_at,
        ]
      );
      await updateServerRecordingPolicyColumn(updated.id, updated.recording_policy || 'inherit');
    } catch (e) {
      console.error('[DB Error updateRemoteServer in PostgreSQL]', e);
    }
  }

  return updated;
}

export async function deleteRemoteServer(id: string): Promise<boolean> {
  const cleanId = (id || '').trim();
  if (!cleanId) return false;

  const store = loadFallbackStore();
  if (!Array.isArray(store.remote_servers)) {
    store.remote_servers = [];
  }
  const prevLen = store.remote_servers.length;
  store.remote_servers = store.remote_servers.filter(
    (s) => s.id !== cleanId && s.id.toLowerCase() !== cleanId.toLowerCase()
  );
  if (store.remote_servers.length !== prevLen) {
    saveFallbackStore(store);
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query('DELETE FROM remote_servers WHERE id = $1 OR LOWER(id) = LOWER($1)', [cleanId]);
    } catch (e) {
      console.error('[DB Error deleteRemoteServer in PostgreSQL]', e);
    }
  }
  return true;
}

export async function updateRemoteServerTags(id: string, tags: string[]): Promise<RemoteServer | null> {
  const cleanTags = Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean)));
  return updateRemoteServer(id, { tags: cleanTags });
}

export async function getRemoteServerTagsSummary(): Promise<{ tag: string; count: number }[]> {
  const servers = await getAllRemoteServers();
  const counts: Record<string, number> = {};
  for (const s of servers) {
    if (Array.isArray(s.tags)) {
      for (const t of s.tags) {
        if (t) {
          counts[t] = (counts[t] || 0) + 1;
        }
      }
    }
  }
  return Object.entries(counts)
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);
}

// ==========================================
// SERVER CATEGORIES CRUD & REASSIGN OPERATIONS
// ==========================================

export async function getAllServerCategories(): Promise<ServerCategory[]> {
  const store = loadFallbackStore();
  if (!Array.isArray(store.server_categories) || store.server_categories.length === 0) {
    store.server_categories = [...DEFAULT_SERVER_CATEGORIES];
    saveFallbackStore(store);
  }

  // Live count calculation
  const allServers = await getAllRemoteServers();
  const countsByName: Record<string, number> = {};
  for (const s of allServers) {
    const cat = (s.category || 'Uncategorized').trim().toLowerCase();
    countsByName[cat] = (countsByName[cat] || 0) + 1;
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query('SELECT * FROM server_categories ORDER BY is_default DESC, name ASC');
      if (res.rows && res.rows.length > 0) {
        return res.rows.map((r: any) => ({
          id: r.id,
          name: r.name,
          name_fa: r.name_fa || r.name,
          description: r.description || '',
          color: r.color || 'indigo',
          is_default: Boolean(r.is_default),
          serverCount: countsByName[r.name.trim().toLowerCase()] || 0,
          created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
          updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
        }));
      }
    } catch (e) {
      console.warn('[DB Error getAllServerCategories, falling back to local store]', e);
    }
  }

  return store.server_categories.map((c) => ({
    ...c,
    serverCount: countsByName[c.name.trim().toLowerCase()] || 0,
  }));
}

export async function getServerCategoryById(id: string): Promise<ServerCategory | null> {
  const cleanId = (id || '').trim();
  if (!cleanId) return null;

  const cats = await getAllServerCategories();
  return cats.find((c) => c.id === cleanId || c.name.toLowerCase() === cleanId.toLowerCase()) || null;
}

export async function createServerCategory(data: Partial<ServerCategory>): Promise<ServerCategory> {
  const rawName = (data.name || '').trim();
  if (!rawName) {
    throw new Error('Category name is required');
  }

  const existing = await getAllServerCategories();
  const duplicate = existing.find((c) => c.name.toLowerCase() === rawName.toLowerCase());
  if (duplicate) {
    throw new Error(`Category "${rawName}" already exists`);
  }

  const slug = rawName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || Date.now().toString(36);
  const id = `cat-${slug}-${Date.now().toString(36).slice(-4)}`;
  const now = new Date().toISOString();

  const newCat: ServerCategory = {
    id,
    name: rawName,
    name_fa: data.name_fa?.trim() || rawName,
    description: data.description?.trim() || '',
    color: data.color?.trim() || 'indigo',
    is_default: false,
    serverCount: 0,
    created_at: now,
    updated_at: now,
  };

  const store = loadFallbackStore();
  if (!Array.isArray(store.server_categories)) {
    store.server_categories = [...DEFAULT_SERVER_CATEGORIES];
  }
  store.server_categories.push(newCat);
  saveFallbackStore(store);

  // PostgreSQL write
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO server_categories (id, name, name_fa, description, color, is_default, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           name_fa = EXCLUDED.name_fa,
           description = EXCLUDED.description,
           color = EXCLUDED.color,
           updated_at = EXCLUDED.updated_at`,
        [newCat.id, newCat.name, newCat.name_fa, newCat.description, newCat.color, newCat.is_default, newCat.created_at, newCat.updated_at]
      );
    } catch (e) {
      console.error('[DB Error createServerCategory in PostgreSQL]', e);
    }
  }

  return newCat;
}

export async function updateServerCategory(id: string, updates: Partial<ServerCategory>): Promise<ServerCategory | null> {
  const cleanId = (id || '').trim();
  const store = loadFallbackStore();
  if (!Array.isArray(store.server_categories)) {
    store.server_categories = [...DEFAULT_SERVER_CATEGORIES];
  }

  const idx = store.server_categories.findIndex((c) => c.id === cleanId || c.name.toLowerCase() === cleanId.toLowerCase());
  if (idx < 0) {
    return null;
  }

  const current = store.server_categories[idx];
  const oldName = current.name;
  const newName = updates.name !== undefined ? updates.name.trim() : current.name;

  if (!newName) {
    throw new Error('Category name cannot be empty');
  }

  // If renaming, check for name collision
  if (newName.toLowerCase() !== oldName.toLowerCase()) {
    const duplicate = store.server_categories.find(
      (c) => c.id !== current.id && c.name.toLowerCase() === newName.toLowerCase()
    );
    if (duplicate) {
      throw new Error(`Category name "${newName}" is already in use`);
    }
  }

  const now = new Date().toISOString();
  const updated: ServerCategory = {
    ...current,
    name: newName,
    name_fa: updates.name_fa !== undefined ? updates.name_fa.trim() : current.name_fa,
    description: updates.description !== undefined ? updates.description.trim() : current.description,
    color: updates.color !== undefined ? updates.color.trim() : current.color,
    updated_at: now,
  };

  store.server_categories[idx] = updated;

  // CASCADE: If the category was renamed, update all servers using the old name!
  let serversUpdated = 0;
  if (newName !== oldName && Array.isArray(store.remote_servers)) {
    for (const s of store.remote_servers) {
      if (s.category && s.category.toLowerCase() === oldName.toLowerCase()) {
        s.category = newName;
        s.updated_at = now;
        serversUpdated++;
      }
    }
  }

  saveFallbackStore(store);

  // PostgreSQL update
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `UPDATE server_categories SET
           name = $1, name_fa = $2, description = $3, color = $4, updated_at = $5
         WHERE id = $6`,
        [updated.name, updated.name_fa, updated.description, updated.color, updated.updated_at, updated.id]
      );
      if (newName !== oldName && serversUpdated > 0) {
        await pool.query('UPDATE remote_servers SET category = $1 WHERE LOWER(category) = LOWER($2)', [newName, oldName]);
      }
    } catch (e) {
      console.error('[DB Error updateServerCategory in PostgreSQL]', e);
    }
  }

  const count = (await getAllRemoteServers()).filter((s) => s.category?.toLowerCase() === updated.name.toLowerCase()).length;
  return { ...updated, serverCount: count };
}

export async function deleteServerCategory(
  id: string,
  reassignTo?: string
): Promise<{ success: boolean; reassignedCount: number; targetCategory: string }> {
  const cleanId = (id || '').trim();
  const store = loadFallbackStore();
  if (!Array.isArray(store.server_categories)) {
    store.server_categories = [...DEFAULT_SERVER_CATEGORIES];
  }

  const catToDelete = store.server_categories.find(
    (c) => c.id === cleanId || c.name.toLowerCase() === cleanId.toLowerCase()
  );
  if (!catToDelete) {
    throw new Error('Category not found');
  }

  // Protection: Do not allow deleting "Uncategorized" as it's the core system fallback!
  if (catToDelete.name.toLowerCase() === 'uncategorized') {
    throw new Error('The default "Uncategorized" system category cannot be deleted.');
  }

  // Determine target category for reassigning any assigned servers
  let targetCatName = (reassignTo || '').trim();
  if (!targetCatName) {
    targetCatName = 'Uncategorized';
  }

  // Check if target category exists, if not ensure Uncategorized is available
  let targetCat = store.server_categories.find(
    (c) => c.name.toLowerCase() === targetCatName.toLowerCase()
  );
  if (!targetCat) {
    targetCat = store.server_categories.find((c) => c.name.toLowerCase() === 'uncategorized');
    if (!targetCat) {
      targetCat = {
        id: 'cat-uncategorized',
        name: 'Uncategorized',
        name_fa: 'دسته‌بندی‌نشده',
        description: 'Default fallback category',
        color: 'slate',
        is_default: true,
      };
      store.server_categories.push(targetCat);
    }
    targetCatName = targetCat.name;
  }

  // Reassign all servers that belonged to the deleted category
  const now = new Date().toISOString();
  let reassignedCount = 0;
  if (Array.isArray(store.remote_servers)) {
    for (const s of store.remote_servers) {
      if (s.category && s.category.toLowerCase() === catToDelete.name.toLowerCase()) {
        s.category = targetCatName;
        s.updated_at = now;
        reassignedCount++;
      }
    }
  }

  // Remove category from store
  store.server_categories = store.server_categories.filter((c) => c.id !== catToDelete.id);
  saveFallbackStore(store);

  // PostgreSQL operations
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      if (reassignedCount > 0) {
        await pool.query(
          'UPDATE remote_servers SET category = $1 WHERE LOWER(category) = LOWER($2)',
          [targetCatName, catToDelete.name]
        );
      }
      await pool.query('DELETE FROM server_categories WHERE id = $1', [catToDelete.id]);
    } catch (e) {
      console.error('[DB Error deleteServerCategory in PostgreSQL]', e);
    }
  }

  return { success: true, reassignedCount, targetCategory: targetCatName };
}

// =============================================================================
// SYSTEM SECURITY KEYCHAIN DATABASE MANAGEMENT (PERSISTENT CIPHER MASTER KEYS)
// =============================================================================

// In-memory cache for ultra-fast crypto resolution across high-throughput connections
let cachedSecurityKeychain: SecurityKeychain | null = null;

export function getCachedSecurityKeychain(): SecurityKeychain | null {
  return cachedSecurityKeychain;
}

export async function getDatabaseSecurityKeys(keyName: string = 'vault_master'): Promise<SecurityKeychain> {
  // If cached and valid, return cache
  if (cachedSecurityKeychain && cachedSecurityKeychain.masterKey) {
    return cachedSecurityKeychain;
  }

  await ensurePostgresConnection();

  if (isPostgresReady && pool) {
    try {
      const res = await pool.query(
        'SELECT key_name, master_key, legacy_keys, created_at, updated_at FROM system_security_keys WHERE key_name = $1 LIMIT 1',
        [keyName]
      );
      if (res && res.rows.length > 0) {
        const row = res.rows[0];
        let legacy: string[] = [];
        if (Array.isArray(row.legacy_keys)) {
          legacy = row.legacy_keys;
        } else if (typeof row.legacy_keys === 'string') {
          try { legacy = JSON.parse(row.legacy_keys); } catch {}
        }
        cachedSecurityKeychain = {
          masterKey: row.master_key,
          legacyKeys: Array.isArray(legacy) ? legacy : [],
        };
        return cachedSecurityKeychain;
      }
    } catch (err: any) {
      console.warn('[Security Keychain DB Warning]', err.message);
    }
  }

  // Fallback file-backed store
  const store = loadFallbackStore();
  const list = Array.isArray(store.system_security_keys) ? store.system_security_keys : [];
  const found = list.find((k) => k.key_name === keyName);
  if (found) {
    cachedSecurityKeychain = {
      masterKey: found.master_key,
      legacyKeys: Array.isArray(found.legacy_keys) ? found.legacy_keys : [],
    };
    return cachedSecurityKeychain;
  }

  return {
    masterKey: '',
    legacyKeys: [],
  };
}

export async function saveDatabaseSecurityKeys(
  keyName: string = 'vault_master',
  masterKey: string,
  legacyKeys: string[] = []
): Promise<SecurityKeychain> {
  const cleanLegacies = Array.from(new Set(legacyKeys.filter(Boolean)));
  cachedSecurityKeychain = {
    masterKey,
    legacyKeys: cleanLegacies,
  };

  await ensurePostgresConnection();

  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO system_security_keys (key_name, master_key, legacy_keys, updated_at)
         VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
         ON CONFLICT (key_name) DO UPDATE SET
           master_key = EXCLUDED.master_key,
           legacy_keys = EXCLUDED.legacy_keys,
           updated_at = CURRENT_TIMESTAMP`,
        [keyName, masterKey, JSON.stringify(cleanLegacies)]
      );
    } catch (err: any) {
      console.warn('[Save Security Keychain DB Warning]', err.message);
    }
  }

  // Persist to fallback store as well
  const store = loadFallbackStore();
  if (!Array.isArray(store.system_security_keys)) {
    store.system_security_keys = [];
  }
  const idx = store.system_security_keys.findIndex((k) => k.key_name === keyName);
  const nowIso = new Date().toISOString();
  if (idx >= 0) {
    store.system_security_keys[idx].master_key = masterKey;
    store.system_security_keys[idx].legacy_keys = cleanLegacies;
    store.system_security_keys[idx].updated_at = nowIso;
  } else {
    store.system_security_keys.push({
      key_name: keyName,
      master_key: masterKey,
      legacy_keys: cleanLegacies,
      created_at: nowIso,
      updated_at: nowIso,
    });
  }
  saveFallbackStore(store);

  return cachedSecurityKeychain;
}

/**
 * Initializes and synchronizes the authoritative security keychain in the database.
 * If no master key exists in PostgreSQL, it creates one seeded from .env (or random bytes),
 * and permanently anchors it in the database so that future panel updates never lose credentials.
 * Also captures any environment secrets into the database legacy keychain.
 */
export async function initOrLoadSystemSecurityKeys(client?: PoolClient): Promise<SecurityKeychain> {
  const keyName = 'vault_master';
  let existingMaster = '';
  let existingLegacies: string[] = [];

  // Check PostgreSQL first
  if (client) {
    try {
      const res = await client.query(
        'SELECT key_name, master_key, legacy_keys FROM system_security_keys WHERE key_name = $1 LIMIT 1',
        [keyName]
      );
      if (res && res.rows.length > 0) {
        existingMaster = res.rows[0].master_key;
        const rawLeg = res.rows[0].legacy_keys;
        existingLegacies = Array.isArray(rawLeg) ? rawLeg : typeof rawLeg === 'string' ? JSON.parse(rawLeg) : [];
      }
    } catch (err: any) {
      console.warn('[initOrLoadSystemSecurityKeys DB Error]', err.message);
    }
  }

  // If not found in PG, check fallback store
  if (!existingMaster) {
    const store = loadFallbackStore();
    const list = Array.isArray(store.system_security_keys) ? store.system_security_keys : [];
    const found = list.find((k) => k.key_name === keyName);
    if (found) {
      existingMaster = found.master_key;
      existingLegacies = Array.isArray(found.legacy_keys) ? found.legacy_keys : [];
    }
  }

  // Candidate legacy keys from known hardcoded defaults and environment
  const envCandidates = [
    process.env.VAULT_SECRET,
    process.env.JWT_SECRET,
    process.env.SESSION_SECRET,
    'nettopology_vault_master_key_2026_aes256gcm_safe',
    'nettopology_super_secret_jwt_key_2026_cisco_ops',
  ].filter((k): k is string => Boolean(k && typeof k === 'string' && k.trim().length > 0));

  let finalMaster = existingMaster;
  if (!finalMaster) {
    // First-time initialization: Pick best candidate from env, or generate a cryptographically secure 32-byte master key
    finalMaster =
      process.env.VAULT_SECRET ||
      process.env.JWT_SECRET ||
      crypto.randomBytes(32).toString('hex');
  }

  // Merge all candidates into legacy_keys list (excluding finalMaster)
  const mergedLegacies = Array.from(
    new Set([
      ...existingLegacies,
      ...envCandidates,
    ].filter((k) => Boolean(k) && k !== finalMaster))
  );

  // Anchor authoritatively in PostgreSQL
  if (client) {
    try {
      await client.query(
        `INSERT INTO system_security_keys (key_name, master_key, legacy_keys, updated_at)
         VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
         ON CONFLICT (key_name) DO UPDATE SET
           master_key = EXCLUDED.master_key,
           legacy_keys = EXCLUDED.legacy_keys,
           updated_at = CURRENT_TIMESTAMP`,
        [keyName, finalMaster, JSON.stringify(mergedLegacies)]
      );
    } catch (err: any) {
      console.warn('[initOrLoadSystemSecurityKeys Anchor Error]', err.message);
    }
  }

  // Also persist to fallback store
  const store = loadFallbackStore();
  if (!Array.isArray(store.system_security_keys)) {
    store.system_security_keys = [];
  }
  const idx = store.system_security_keys.findIndex((k) => k.key_name === keyName);
  const nowIso = new Date().toISOString();
  if (idx >= 0) {
    store.system_security_keys[idx].master_key = finalMaster;
    store.system_security_keys[idx].legacy_keys = mergedLegacies;
    store.system_security_keys[idx].updated_at = nowIso;
  } else {
    store.system_security_keys.push({
      key_name: keyName,
      master_key: finalMaster,
      legacy_keys: mergedLegacies,
      created_at: nowIso,
      updated_at: nowIso,
    });
  }
  saveFallbackStore(store);

  cachedSecurityKeychain = {
    masterKey: finalMaster,
    legacyKeys: mergedLegacies,
  };

  console.log(`[Security Keychain] Authoritative database keychain initialized (Master Key anchored, ${mergedLegacies.length} legacy keys retained).`);
  return cachedSecurityKeychain;
}

/**
 * Authoritative alias functions matching the Database Keychain specification
 */
export const loadSecurityKeysFromDb = getDatabaseSecurityKeys;
export const syncSecurityKeyToDb = initOrLoadSystemSecurityKeys;

// =============================================================================
// USER PASSWORD VAULT CRUD (PER-USER ISOLATED)
// =============================================================================

export async function getUserVaultItems(userId: string): Promise<UserVaultItem[]> {
  if (!userId) return [];
  await ensurePostgresConnection();

  if (isPostgresReady && pool) {
    try {
      const res = await pool.query(
        'SELECT * FROM user_password_vault WHERE user_id = $1 ORDER BY updated_at DESC',
        [userId]
      );
      if (res && Array.isArray(res.rows)) {
        return res.rows.map((r: any) => ({
          id: r.id,
          user_id: r.user_id,
          name: r.name,
          username: r.username || '',
          encrypted_password: r.encrypted_password,
          iv: r.iv,
          tag: r.tag,
          password_hash: r.password_hash || undefined,
          password_salt: r.password_salt || undefined,
          category: r.category || 'general',
          target_host: r.target_host || '',
          notes: r.notes || '',
          tags: Array.isArray(r.tags) ? r.tags : typeof r.tags === 'string' ? JSON.parse(r.tags || '[]') : [],
          strength: r.strength || 'strong',
          created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
          updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
        }));
      }
    } catch (e: any) {
      console.warn('[DB Error getUserVaultItems from PostgreSQL, fallback used]:', e.message);
    }
  }

  const store = loadFallbackStore();
  const list = Array.isArray(store.user_password_vault) ? store.user_password_vault : [];
  return list.filter((item) => item.user_id === userId);
}

export async function getUserVaultItemById(id: string, userId: string): Promise<UserVaultItem | null> {
  if (!id || !userId) return null;
  await ensurePostgresConnection();

  if (isPostgresReady && pool) {
    try {
      const res = await pool.query(
        'SELECT * FROM user_password_vault WHERE id = $1 AND user_id = $2 LIMIT 1',
        [id, userId]
      );
      if (res && res.rows.length > 0) {
        const r = res.rows[0];
        return {
          id: r.id,
          user_id: r.user_id,
          name: r.name,
          username: r.username || '',
          encrypted_password: r.encrypted_password,
          iv: r.iv,
          tag: r.tag,
          password_hash: r.password_hash || undefined,
          password_salt: r.password_salt || undefined,
          category: r.category || 'general',
          target_host: r.target_host || '',
          notes: r.notes || '',
          tags: Array.isArray(r.tags) ? r.tags : typeof r.tags === 'string' ? JSON.parse(r.tags || '[]') : [],
          strength: r.strength || 'strong',
          created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
          updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
        };
      }
      return null;
    } catch (e: any) {
      console.warn('[DB Error getUserVaultItemById from PostgreSQL, fallback used]:', e.message);
    }
  }

  const store = loadFallbackStore();
  const list = Array.isArray(store.user_password_vault) ? store.user_password_vault : [];
  const found = list.find((item) => item.id === id && item.user_id === userId);
  return found || null;
}

export async function saveUserVaultItem(item: UserVaultItem): Promise<UserVaultItem> {
  const store = loadFallbackStore();
  if (!Array.isArray(store.user_password_vault)) {
    store.user_password_vault = [];
  }

  const now = new Date().toISOString();
  const normalized: UserVaultItem = {
    id: item.id || `vault_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    user_id: item.user_id,
    name: item.name.trim(),
    username: (item.username || '').trim(),
    encrypted_password: item.encrypted_password,
    iv: item.iv,
    tag: item.tag,
    password_hash: item.password_hash || undefined,
    password_salt: item.password_salt || undefined,
    category: item.category || 'general',
    target_host: (item.target_host || '').trim(),
    notes: (item.notes || '').trim(),
    tags: Array.isArray(item.tags) ? item.tags : [],
    strength: item.strength || 'strong',
    created_at: item.created_at || now,
    updated_at: now,
  };

  const existingIdx = store.user_password_vault.findIndex(
    (x) => x.id === normalized.id && x.user_id === normalized.user_id
  );

  if (existingIdx >= 0) {
    store.user_password_vault[existingIdx] = normalized;
  } else {
    store.user_password_vault.unshift(normalized);
  }

  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `INSERT INTO user_password_vault (
          id, user_id, name, username, encrypted_password, iv, tag, password_hash, password_salt, category, target_host, notes, tags, strength, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          username = EXCLUDED.username,
          encrypted_password = EXCLUDED.encrypted_password,
          iv = EXCLUDED.iv,
          tag = EXCLUDED.tag,
          password_hash = EXCLUDED.password_hash,
          password_salt = EXCLUDED.password_salt,
          category = EXCLUDED.category,
          target_host = EXCLUDED.target_host,
          notes = EXCLUDED.notes,
          tags = EXCLUDED.tags,
          strength = EXCLUDED.strength,
          updated_at = EXCLUDED.updated_at`,
        [
          normalized.id,
          normalized.user_id,
          normalized.name,
          normalized.username,
          normalized.encrypted_password,
          normalized.iv,
          normalized.tag,
          normalized.password_hash || '',
          normalized.password_salt || '',
          normalized.category,
          normalized.target_host,
          normalized.notes,
          JSON.stringify(normalized.tags),
          normalized.strength,
          normalized.created_at,
          normalized.updated_at,
        ]
      );
    } catch (e: any) {
      console.error('[DB Error saveUserVaultItem in PostgreSQL]', e.message);
    }
  }

  return normalized;
}

export async function deleteUserVaultItem(id: string, userId: string): Promise<boolean> {
  const store = loadFallbackStore();
  if (!Array.isArray(store.user_password_vault)) {
    store.user_password_vault = [];
  }

  const initialLen = store.user_password_vault.length;
  store.user_password_vault = store.user_password_vault.filter(
    (x) => !(x.id === id && x.user_id === userId)
  );

  const deletedInFallback = store.user_password_vault.length < initialLen;

  // Safely nullify references in fallback store devices
  if (Array.isArray(store.devices)) {
    for (const d of store.devices) {
      if (d.ssh_vault_item_id === id) d.ssh_vault_item_id = undefined;
      if (d.enable_vault_item_id === id) d.enable_vault_item_id = undefined;
      if (d.snmp_community_vault_item_id === id) d.snmp_community_vault_item_id = undefined;
      if (d.snmp_v3_auth_vault_item_id === id) d.snmp_v3_auth_vault_item_id = undefined;
      if (d.snmp_v3_priv_vault_item_id === id) d.snmp_v3_priv_vault_item_id = undefined;
    }
  }

  // Safely nullify references in fallback store remote_servers
  if (Array.isArray(store.remote_servers)) {
    for (const s of store.remote_servers) {
      if (s.ssh_vault_item_id === id) s.ssh_vault_item_id = undefined;
      if (s.win_vault_item_id === id) s.win_vault_item_id = undefined;
      if (s.db_vault_item_id === id) s.db_vault_item_id = undefined;
    }
  }

  if (deletedInFallback) {
    saveFallbackStore(store);
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(
        `UPDATE devices SET
          ssh_vault_item_id = CASE WHEN ssh_vault_item_id = $1 THEN NULL ELSE ssh_vault_item_id END,
          enable_vault_item_id = CASE WHEN enable_vault_item_id = $1 THEN NULL ELSE enable_vault_item_id END,
          snmp_community_vault_item_id = CASE WHEN snmp_community_vault_item_id = $1 THEN NULL ELSE snmp_community_vault_item_id END,
          snmp_v3_auth_vault_item_id = CASE WHEN snmp_v3_auth_vault_item_id = $1 THEN NULL ELSE snmp_v3_auth_vault_item_id END,
          snmp_v3_priv_vault_item_id = CASE WHEN snmp_v3_priv_vault_item_id = $1 THEN NULL ELSE snmp_v3_priv_vault_item_id END
        WHERE ssh_vault_item_id = $1 OR enable_vault_item_id = $1 OR snmp_community_vault_item_id = $1 OR snmp_v3_auth_vault_item_id = $1 OR snmp_v3_priv_vault_item_id = $1`,
        [id]
      );
      await pool.query(
        `UPDATE remote_servers SET
          ssh_vault_item_id = CASE WHEN ssh_vault_item_id = $1 THEN NULL ELSE ssh_vault_item_id END,
          win_vault_item_id = CASE WHEN win_vault_item_id = $1 THEN NULL ELSE win_vault_item_id END,
          db_vault_item_id = CASE WHEN db_vault_item_id = $1 THEN NULL ELSE db_vault_item_id END
        WHERE ssh_vault_item_id = $1 OR win_vault_item_id = $1 OR db_vault_item_id = $1`,
        [id]
      );

      const res = await pool.query(
        'DELETE FROM user_password_vault WHERE id = $1 AND user_id = $2',
        [id, userId]
      );
      return (res && (res.rowCount || 0) > 0) || deletedInFallback;
    } catch (e: any) {
      console.error('[DB Error deleteUserVaultItem in PostgreSQL]', e.message);
    }
  }

  return deletedInFallback;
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

/**
 * Retrieves a vault item authoritatively by its unique identifier across users.
 * Checks PostgreSQL first, with seamless fallback to database_store.
 */
export async function getVaultItemById(id: string): Promise<UserVaultItem | null> {
  if (!id || typeof id !== 'string') return null;
  const cleanId = id.trim();
  if (!cleanId) return null;

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const res = await pool.query(
        'SELECT * FROM user_password_vault WHERE id = $1 LIMIT 1',
        [cleanId]
      );
      if (res && res.rows.length > 0) {
        const r = res.rows[0];
        return {
          id: r.id,
          user_id: r.user_id,
          name: r.name,
          username: r.username || '',
          encrypted_password: r.encrypted_password,
          iv: r.iv,
          tag: r.tag,
          password_hash: r.password_hash || undefined,
          password_salt: r.password_salt || undefined,
          category: r.category || 'general',
          target_host: r.target_host || '',
          notes: r.notes || '',
          tags: Array.isArray(r.tags) ? r.tags : typeof r.tags === 'string' ? JSON.parse(r.tags || '[]') : [],
          strength: r.strength || 'strong',
          created_at: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
          updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : new Date().toISOString(),
        };
      }
    } catch (e: any) {
      console.warn('[DB Error getVaultItemById from PostgreSQL, fallback used]:', e.message);
    }
  }

  const store = loadFallbackStore();
  const list = Array.isArray(store.user_password_vault) ? store.user_password_vault : [];
  const found = list.find((item: any) => item.id === cleanId);
  return found || null;
}

/**
 * Real-time Dynamic Credential Resolver:
 * Directly fetches the authentic, live encrypted secret from the vault record and
 * decrypts it in-flight using AES-256-GCM. Ensures zero staleness and zero plain-text storage.
 */
export async function resolveDynamicVaultPassword(
  vaultItemId: string | undefined | null
): Promise<string | null> {
  if (!vaultItemId || typeof vaultItemId !== 'string') return null;
  const cleanId = vaultItemId.trim();
  if (!cleanId) return null;

  try {
    const item = await getVaultItemById(cleanId);
    if (!item || !item.encrypted_password || !item.iv || !item.tag) {
      return null;
    }
    const decryptResult = decryptVaultSecretWithMeta(item.encrypted_password, item.iv, item.tag, item.user_id);
    if (decryptResult.isLegacyKey && decryptResult.newPayload) {
      saveUserVaultItem({
        ...item,
        encrypted_password: decryptResult.newPayload.ciphertext,
        iv: decryptResult.newPayload.iv,
        tag: decryptResult.newPayload.tag,
        password_hash: decryptResult.newPayload.hash,
        password_salt: decryptResult.newPayload.salt,
        updated_at: new Date().toISOString(),
      }).catch(() => {});
    }
    return decryptResult.plainText || null;
  } catch (err: any) {
    console.warn(`[resolveDynamicVaultPassword] Decryption failure for vault item "${cleanId}":`, err.message);
    return null;
  }
}

/**
 * Resolves authentic credentials for a network device (Cisco, MikroTik, switch, router).
 * Inspects dynamic vault binding for SSH/Telnet and enable modes first.
 */
export async function resolveDeviceCredentials(device: any): Promise<{
  username: string;
  password: string;
  enablePassword: string;
  isPasswordFromVault: boolean;
  isEnableFromVault: boolean;
  vaultItemName?: string;
  enableVaultItemName?: string;
}> {
  let username = device?.ssh_username || device?.connection?.username || 'admin';
  let password = '';
  let enablePassword = '';
  let isPasswordFromVault = false;
  let isEnableFromVault = false;
  let vaultItemName: string | undefined;
  let enableVaultItemName: string | undefined;

  // 1. Resolve SSH Password: Dynamic Vault First
  if (device?.ssh_vault_item_id) {
    const vaultItem = await getVaultItemById(device.ssh_vault_item_id);
    if (vaultItem) {
      vaultItemName = vaultItem.name;
      if (vaultItem.username && (!device.ssh_username || device.ssh_username === 'admin')) {
        username = vaultItem.username;
      }
      try {
        const decResult = decryptVaultSecretWithMeta(
          vaultItem.encrypted_password,
          vaultItem.iv,
          vaultItem.tag,
          vaultItem.user_id
        );
        if (decResult.plainText) {
          password = decResult.plainText;
          isPasswordFromVault = true;
          if (decResult.isLegacyKey && decResult.newPayload) {
            console.log(`[Device Vault Auto-Heal] Upgrading legacy SSH vault credential for "${vaultItem.name}" to active database master key.`);
            saveUserVaultItem({
              ...vaultItem,
              encrypted_password: decResult.newPayload.ciphertext,
              iv: decResult.newPayload.iv,
              tag: decResult.newPayload.tag,
              password_hash: decResult.newPayload.hash,
              password_salt: decResult.newPayload.salt,
              updated_at: new Date().toISOString(),
            }).catch((healErr: any) => console.warn(`[Vault Auto-Heal Notice] Could not persist re-encrypted vault item:`, healErr.message));
          }
        }
      } catch (err: any) {
        console.warn(`[resolveDeviceCredentials] Error resolving vault secret for device ${device?.id}:`, err.message);
      }
    }
  }

  // Fallback to stored device password if not resolved from vault
  if (!password) {
    const raw = device?.ssh_password || device?.connection?.password || '';
    if (raw) {
      const res = decryptServerSecretWithMeta(raw);
      password = res.plainText;
      if (res.isLegacyKey && res.newEncryptedString && device?.id) {
        console.log(`[Device Auto-Heal] Upgrading legacy SSH credential for device "${device.name || device.id}" to active database master key.`);
        updateDevice(device.id, {
          ssh_password: res.newEncryptedString,
          connection: {
            ...(device.connection || {}),
            password: res.newEncryptedString,
          },
        }).catch((err: any) => console.warn(`[Device Auto-Heal Notice] Device SSH re-encryption notice:`, err.message));
      }
    }
  }

  // 2. Resolve Enable Password: Dynamic Vault First
  if (device?.enable_vault_item_id) {
    const enableItem = await getVaultItemById(device.enable_vault_item_id);
    if (enableItem) {
      enableVaultItemName = enableItem.name;
      try {
        const decResult = decryptVaultSecretWithMeta(
          enableItem.encrypted_password,
          enableItem.iv,
          enableItem.tag,
          enableItem.user_id
        );
        if (decResult.plainText) {
          enablePassword = decResult.plainText;
          isEnableFromVault = true;
          if (decResult.isLegacyKey && decResult.newPayload) {
            console.log(`[Device Vault Auto-Heal] Upgrading legacy enable vault credential for "${enableItem.name}" to active database master key.`);
            saveUserVaultItem({
              ...enableItem,
              encrypted_password: decResult.newPayload.ciphertext,
              iv: decResult.newPayload.iv,
              tag: decResult.newPayload.tag,
              password_hash: decResult.newPayload.hash,
              password_salt: decResult.newPayload.salt,
              updated_at: new Date().toISOString(),
            }).catch((healErr: any) => console.warn(`[Vault Auto-Heal Notice] Could not persist re-encrypted vault item:`, healErr.message));
          }
        }
      } catch (err: any) {
        console.warn(`[resolveDeviceCredentials] Error resolving enable vault secret for device ${device?.id}:`, err.message);
      }
    }
  }

  // Fallback to stored enable password if not resolved from vault
  if (!enablePassword) {
    const raw = device?.enable_password || '';
    if (raw) {
      const res = decryptServerSecretWithMeta(raw);
      enablePassword = res.plainText;
      if (res.isLegacyKey && res.newEncryptedString && device?.id) {
        console.log(`[Device Auto-Heal] Upgrading legacy enable credential for device "${device.name || device.id}" to active database master key.`);
        updateDevice(device.id, {
          enable_password: res.newEncryptedString,
        }).catch((err: any) => console.warn(`[Device Auto-Heal Notice] Device enable re-encryption notice:`, err.message));
      }
    }
  }

  return {
    username,
    password,
    enablePassword,
    isPasswordFromVault,
    isEnableFromVault,
    vaultItemName,
    enableVaultItemName,
  };
}

/**
 * Resolves authentic credentials for a remote server (Linux, Windows, Database).
 * Dynamically decodes live secrets from linked vault records.
 */
export async function resolveServerCredentials(
  server: any,
  authType: 'ssh' | 'win' | 'db' = 'ssh'
): Promise<{
  username: string;
  password: string;
  isFromVault: boolean;
  vaultItemName?: string;
}> {
  let username = '';
  let password = '';
  let isFromVault = false;
  let vaultItemName: string | undefined;

  if (authType === 'ssh') {
    username = server?.ssh_username || 'root';
    if (server?.ssh_vault_item_id) {
      const vaultItem = await getVaultItemById(server.ssh_vault_item_id);
      if (vaultItem) {
        vaultItemName = vaultItem.name;
        if (vaultItem.username && (!server.ssh_username || server.ssh_username === 'root')) {
          username = vaultItem.username;
        }
        try {
          const decResult = decryptVaultSecretWithMeta(
            vaultItem.encrypted_password,
            vaultItem.iv,
            vaultItem.tag,
            vaultItem.user_id
          );
          if (decResult.plainText) {
            password = decResult.plainText;
            isFromVault = true;
            if (decResult.isLegacyKey && decResult.newPayload) {
              console.log(`[Server Vault Auto-Heal] Upgrading legacy server SSH vault credential for "${vaultItem.name}" to active database master key.`);
              saveUserVaultItem({
                ...vaultItem,
                encrypted_password: decResult.newPayload.ciphertext,
                iv: decResult.newPayload.iv,
                tag: decResult.newPayload.tag,
                password_hash: decResult.newPayload.hash,
                password_salt: decResult.newPayload.salt,
                updated_at: new Date().toISOString(),
              }).catch((healErr: any) => console.warn(`[Vault Auto-Heal Notice] Could not persist re-encrypted vault item:`, healErr.message));
            }
          }
        } catch (err: any) {
          console.warn(`[resolveServerCredentials:ssh] Vault decryption error for server ${server?.id}:`, err.message);
        }
      }
    }
    if (!password && server?.ssh_password) {
      const res = decryptServerSecretWithMeta(server.ssh_password);
      password = res.plainText;
      if (res.isLegacyKey && res.newEncryptedString && server?.id) {
        console.log(`[Server Auto-Heal] Upgrading legacy SSH credential for server "${server.name || server.id}" to active database master key.`);
        updateRemoteServer(server.id, {
          ssh_password: res.newEncryptedString,
        }).catch((err: any) => console.warn(`[Server Auto-Heal Notice] Server SSH re-encryption notice:`, err.message));
      }
    }
  } else if (authType === 'win') {
    username = server?.win_username || 'Administrator';
    if (server?.win_vault_item_id) {
      const vaultItem = await getVaultItemById(server.win_vault_item_id);
      if (vaultItem) {
        vaultItemName = vaultItem.name;
        if (vaultItem.username && (!server.win_username || server.win_username === 'Administrator')) {
          username = vaultItem.username;
        }
        try {
          const decResult = decryptVaultSecretWithMeta(
            vaultItem.encrypted_password,
            vaultItem.iv,
            vaultItem.tag,
            vaultItem.user_id
          );
          if (decResult.plainText) {
            password = decResult.plainText;
            isFromVault = true;
            if (decResult.isLegacyKey && decResult.newPayload) {
              console.log(`[Server Vault Auto-Heal] Upgrading legacy server Windows vault credential for "${vaultItem.name}" to active database master key.`);
              saveUserVaultItem({
                ...vaultItem,
                encrypted_password: decResult.newPayload.ciphertext,
                iv: decResult.newPayload.iv,
                tag: decResult.newPayload.tag,
                password_hash: decResult.newPayload.hash,
                password_salt: decResult.newPayload.salt,
                updated_at: new Date().toISOString(),
              }).catch((healErr: any) => console.warn(`[Vault Auto-Heal Notice] Could not persist re-encrypted vault item:`, healErr.message));
            }
          }
        } catch (err: any) {
          console.warn(`[resolveServerCredentials:win] Vault decryption error for server ${server?.id}:`, err.message);
        }
      }
    }
    if (!password && server?.win_password) {
      const res = decryptServerSecretWithMeta(server.win_password);
      password = res.plainText;
      if (res.isLegacyKey && res.newEncryptedString && server?.id) {
        console.log(`[Server Auto-Heal] Upgrading legacy Windows credential for server "${server.name || server.id}" to active database master key.`);
        updateRemoteServer(server.id, {
          win_password: res.newEncryptedString,
        }).catch((err: any) => console.warn(`[Server Auto-Heal Notice] Server Windows re-encryption notice:`, err.message));
      }
    }
  } else if (authType === 'db') {
    username = server?.postgres_user || server?.mysql_user || 'postgres';
    if (server?.db_vault_item_id) {
      const vaultItem = await getVaultItemById(server.db_vault_item_id);
      if (vaultItem) {
        vaultItemName = vaultItem.name;
        try {
          const decResult = decryptVaultSecretWithMeta(
            vaultItem.encrypted_password,
            vaultItem.iv,
            vaultItem.tag,
            vaultItem.user_id
          );
          if (decResult.plainText) {
            password = decResult.plainText;
            isFromVault = true;
            if (decResult.isLegacyKey && decResult.newPayload) {
              console.log(`[Server Vault Auto-Heal] Upgrading legacy server DB vault credential for "${vaultItem.name}" to active database master key.`);
              saveUserVaultItem({
                ...vaultItem,
                encrypted_password: decResult.newPayload.ciphertext,
                iv: decResult.newPayload.iv,
                tag: decResult.newPayload.tag,
                password_hash: decResult.newPayload.hash,
                password_salt: decResult.newPayload.salt,
                updated_at: new Date().toISOString(),
              }).catch((healErr: any) => console.warn(`[Vault Auto-Heal Notice] Could not persist re-encrypted vault item:`, healErr.message));
            }
          }
        } catch (err: any) {
          console.warn(`[resolveServerCredentials:db] Vault decryption error for server ${server?.id}:`, err.message);
        }
      }
    }
    if (!password) {
      const raw = server?.postgres_password || server?.mysql_password || '';
      if (raw) {
        const res = decryptServerSecretWithMeta(raw);
        password = res.plainText;
        if (res.isLegacyKey && res.newEncryptedString && server?.id) {
          console.log(`[Server Auto-Heal] Upgrading legacy database credential for server "${server.name || server.id}" to active database master key.`);
          const updates: any = {};
          if (server.postgres_password) updates.postgres_password = res.newEncryptedString;
          if (server.mysql_password) updates.mysql_password = res.newEncryptedString;
          updateRemoteServer(server.id, updates).catch((err: any) =>
            console.warn(`[Server Auto-Heal Notice] Server DB re-encryption notice:`, err.message)
          );
        }
      }
    }
  }

  return { username, password, isFromVault, vaultItemName };
}

/**
 * Returns all network devices and remote servers actively bound to a given vault item.
 * Used for Vault Insights in UI and Cascade Synchronization safety audits.
 */
export async function getVaultLinkedTargets(vaultItemId: string): Promise<{
  devices: Array<{ id: string; name: string; ip?: string; role?: string; type: 'ssh' | 'enable' | 'both' }>;
  servers: Array<{ id: string; name: string; ip?: string; os_type: string; type: 'ssh' | 'win' | 'db' }>;
}> {
  if (!vaultItemId || typeof vaultItemId !== 'string') {
    return { devices: [], servers: [] };
  }
  const cleanId = vaultItemId.trim();

  const linkedDevices: Array<{ id: string; name: string; ip?: string; role?: string; type: 'ssh' | 'enable' | 'both' }> = [];
  const linkedServers: Array<{ id: string; name: string; ip?: string; os_type: string; type: 'ssh' | 'win' | 'db' }> = [];

  // 1. Check devices in PostgreSQL
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const devRes = await pool.query(
        'SELECT id, name, ip, role, ssh_vault_item_id, enable_vault_item_id FROM devices WHERE ssh_vault_item_id = $1 OR enable_vault_item_id = $1',
        [cleanId]
      );
      if (devRes && Array.isArray(devRes.rows)) {
        for (const row of devRes.rows) {
          const isSsh = row.ssh_vault_item_id === cleanId;
          const isEnable = row.enable_vault_item_id === cleanId;
          linkedDevices.push({
            id: row.id,
            name: row.name || row.id,
            ip: row.ip,
            role: row.role,
            type: isSsh && isEnable ? 'both' : isSsh ? 'ssh' : 'enable',
          });
        }
      }

      const srvRes = await pool.query(
        'SELECT id, name, ip, os_type, ssh_vault_item_id, win_vault_item_id, db_vault_item_id FROM remote_servers WHERE ssh_vault_item_id = $1 OR win_vault_item_id = $1 OR db_vault_item_id = $1',
        [cleanId]
      );
      if (srvRes && Array.isArray(srvRes.rows)) {
        for (const row of srvRes.rows) {
          const isSsh = row.ssh_vault_item_id === cleanId;
          const isWin = row.win_vault_item_id === cleanId;
          const isDb = row.db_vault_item_id === cleanId;
          const t: 'ssh' | 'win' | 'db' = isWin ? 'win' : isDb ? 'db' : 'ssh';
          linkedServers.push({
            id: row.id,
            name: row.name || row.id,
            ip: row.ip,
            os_type: row.os_type || 'linux',
            type: t,
          });
        }
      }
    } catch (e: any) {
      console.warn('[getVaultLinkedTargets PostgreSQL query notice]:', e.message);
    }
  }

  // 2. If PostgreSQL returned empty, check fallback store
  if (linkedDevices.length === 0 && linkedServers.length === 0) {
    const store = loadFallbackStore();
    const allDevices = Array.isArray(store.devices) ? store.devices : [];
    for (const d of allDevices) {
      const isSsh = d.ssh_vault_item_id === cleanId;
      const isEnable = d.enable_vault_item_id === cleanId;
      if (isSsh || isEnable) {
        linkedDevices.push({
          id: d.id,
          name: d.name || d.id,
          ip: d.ip,
          role: d.role,
          type: isSsh && isEnable ? 'both' : isSsh ? 'ssh' : 'enable',
        });
      }
    }

    const allServers = Array.isArray(store.remote_servers) ? store.remote_servers : [];
    for (const s of allServers) {
      const isSsh = s.ssh_vault_item_id === cleanId;
      const isWin = s.win_vault_item_id === cleanId;
      const isDb = s.db_vault_item_id === cleanId;
      if (isSsh || isWin || isDb) {
        linkedServers.push({
          id: s.id,
          name: s.name || s.id,
          ip: s.ip,
          os_type: s.os_type || 'linux',
          type: isWin ? 'win' : isDb ? 'db' : 'ssh',
        });
      }
    }
  }

  return { devices: linkedDevices, servers: linkedServers };
}

/**
 * Returns a complete map of all vault item IDs and their actively bound network devices and servers.
 * Used for instant Vault Insights across all cards in the password vault UI without N+1 HTTP calls.
 */
export async function getAllVaultLinkedTargetsSummary(): Promise<Record<string, {
  devices: Array<{ id: string; name: string; ip?: string; role?: string; type: 'ssh' | 'enable' | 'both' }>;
  servers: Array<{ id: string; name: string; ip?: string; os_type: string; type: 'ssh' | 'win' | 'db' }>;
  totalCount: number;
}>> {
  const result: Record<string, {
    devices: Array<{ id: string; name: string; ip?: string; role?: string; type: 'ssh' | 'enable' | 'both' }>;
    servers: Array<{ id: string; name: string; ip?: string; os_type: string; type: 'ssh' | 'win' | 'db' }>;
    totalCount: number;
  }> = {};

  const ensureEntry = (id: string) => {
    if (!result[id]) {
      result[id] = { devices: [], servers: [], totalCount: 0 };
    }
    return result[id];
  };

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      const devRes = await pool.query(
        'SELECT id, name, ip, role, ssh_vault_item_id, enable_vault_item_id FROM devices WHERE ssh_vault_item_id IS NOT NULL OR enable_vault_item_id IS NOT NULL'
      );
      if (devRes && Array.isArray(devRes.rows)) {
        for (const row of devRes.rows) {
          const sshId = row.ssh_vault_item_id ? String(row.ssh_vault_item_id).trim() : '';
          const enableId = row.enable_vault_item_id ? String(row.enable_vault_item_id).trim() : '';
          
          if (sshId && enableId && sshId === enableId) {
            const entry = ensureEntry(sshId);
            if (!entry.devices.some((d) => d.id === row.id)) {
              entry.devices.push({ id: row.id, name: row.name || row.id, ip: row.ip, role: row.role, type: 'both' });
              entry.totalCount++;
            }
          } else {
            if (sshId) {
              const entry = ensureEntry(sshId);
              if (!entry.devices.some((d) => d.id === row.id)) {
                entry.devices.push({ id: row.id, name: row.name || row.id, ip: row.ip, role: row.role, type: 'ssh' });
                entry.totalCount++;
              }
            }
            if (enableId) {
              const entry = ensureEntry(enableId);
              if (!entry.devices.some((d) => d.id === row.id)) {
                entry.devices.push({ id: row.id, name: row.name || row.id, ip: row.ip, role: row.role, type: 'enable' });
                entry.totalCount++;
              }
            }
          }
        }
      }

      const srvRes = await pool.query(
        'SELECT id, name, ip, os_type, ssh_vault_item_id, win_vault_item_id, db_vault_item_id FROM remote_servers WHERE ssh_vault_item_id IS NOT NULL OR win_vault_item_id IS NOT NULL OR db_vault_item_id IS NOT NULL'
      );
      if (srvRes && Array.isArray(srvRes.rows)) {
        for (const row of srvRes.rows) {
          const sshId = row.ssh_vault_item_id ? String(row.ssh_vault_item_id).trim() : '';
          const winId = row.win_vault_item_id ? String(row.win_vault_item_id).trim() : '';
          const dbId = row.db_vault_item_id ? String(row.db_vault_item_id).trim() : '';

          if (sshId) {
            const entry = ensureEntry(sshId);
            if (!entry.servers.some((s) => s.id === row.id && s.type === 'ssh')) {
              entry.servers.push({ id: row.id, name: row.name || row.id, ip: row.ip, os_type: row.os_type || 'linux', type: 'ssh' });
              entry.totalCount++;
            }
          }
          if (winId) {
            const entry = ensureEntry(winId);
            if (!entry.servers.some((s) => s.id === row.id && s.type === 'win')) {
              entry.servers.push({ id: row.id, name: row.name || row.id, ip: row.ip, os_type: row.os_type || 'windows', type: 'win' });
              entry.totalCount++;
            }
          }
          if (dbId) {
            const entry = ensureEntry(dbId);
            if (!entry.servers.some((s) => s.id === row.id && s.type === 'db')) {
              entry.servers.push({ id: row.id, name: row.name || row.id, ip: row.ip, os_type: row.os_type || 'linux', type: 'db' });
              entry.totalCount++;
            }
          }
        }
      }
    } catch (e: any) {
      console.warn('[getAllVaultLinkedTargetsSummary PostgreSQL query notice]:', e.message);
    }
  }

  // Also verify fallback store
  try {
    const store = loadFallbackStore();
    const allDevices = Array.isArray(store.devices) ? store.devices : [];
    for (const d of allDevices) {
      const sshId = d.ssh_vault_item_id ? String(d.ssh_vault_item_id).trim() : '';
      const enableId = d.enable_vault_item_id ? String(d.enable_vault_item_id).trim() : '';
      if (sshId && !result[sshId]?.devices.some((x) => x.id === d.id)) {
        const entry = ensureEntry(sshId);
        entry.devices.push({ id: d.id, name: d.name || d.id, ip: d.ip, role: d.role, type: sshId === enableId ? 'both' : 'ssh' });
        entry.totalCount++;
      }
      if (enableId && enableId !== sshId && !result[enableId]?.devices.some((x) => x.id === d.id)) {
        const entry = ensureEntry(enableId);
        entry.devices.push({ id: d.id, name: d.name || d.id, ip: d.ip, role: d.role, type: 'enable' });
        entry.totalCount++;
      }
    }

    const allServers = Array.isArray(store.remote_servers) ? store.remote_servers : [];
    for (const s of allServers) {
      const sshId = s.ssh_vault_item_id ? String(s.ssh_vault_item_id).trim() : '';
      const winId = s.win_vault_item_id ? String(s.win_vault_item_id).trim() : '';
      const dbId = s.db_vault_item_id ? String(s.db_vault_item_id).trim() : '';
      if (sshId && !result[sshId]?.servers.some((x) => x.id === s.id && x.type === 'ssh')) {
        const entry = ensureEntry(sshId);
        entry.servers.push({ id: s.id, name: s.name || s.id, ip: s.ip, os_type: s.os_type || 'linux', type: 'ssh' });
        entry.totalCount++;
      }
      if (winId && !result[winId]?.servers.some((x) => x.id === s.id && x.type === 'win')) {
        const entry = ensureEntry(winId);
        entry.servers.push({ id: s.id, name: s.name || s.id, ip: s.ip, os_type: s.os_type || 'windows', type: 'win' });
        entry.totalCount++;
      }
      if (dbId && !result[dbId]?.servers.some((x) => x.id === s.id && x.type === 'db')) {
        const entry = ensureEntry(dbId);
        entry.servers.push({ id: s.id, name: s.name || s.id, ip: s.ip, os_type: s.os_type || 'linux', type: 'db' });
        entry.totalCount++;
      }
    }
  } catch (err: any) {
    console.warn('[getAllVaultLinkedTargetsSummary fallback store notice]:', err.message);
  }

  return result;
}

/**
 * Automatic Cascade Synchronization Engine:
 * When a user updates or changes a password in the vault, this engine automatically
 * finds all connected network devices (switches, routers) and remote servers (Linux, Windows, DB)
 * bound to this vault item ID, updates their encrypted credentials at rest with AES-256-GCM,
 * and maintains 100% database synchronization.
 */
export async function cascadeSyncVaultItem(
  vaultItemId: string,
  newPlainTextPassword: string,
  vaultItemName?: string
): Promise<CascadeSyncResult> {
  const cleanId = (vaultItemId || '').trim();
  const cleanPass = (newPlainTextPassword || '').trim();
  const name = vaultItemName || cleanId;

  const result: CascadeSyncResult = {
    vaultItemId: cleanId,
    vaultItemName: name,
    affectedDevices: [],
    affectedServers: [],
    totalDevicesCount: 0,
    totalServersCount: 0,
  };

  if (!cleanId || !cleanPass) return result;

  // 1. Generate new AES-256-GCM encrypted server secret for storage at rest
  const encryptedServerSecret = encryptServerSecret(cleanPass);

  // 2. Discover linked targets
  const linked = await getVaultLinkedTargets(cleanId);
  result.affectedDevices = linked.devices;
  result.affectedServers = linked.servers;
  result.totalDevicesCount = linked.devices.length;
  result.totalServersCount = linked.servers.length;

  // 3. PostgreSQL Database Synchronization
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      // Cascade to devices
      for (const dev of linked.devices) {
        if (dev.type === 'both') {
          await pool.query(
            'UPDATE devices SET ssh_password = $1, enable_password = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [encryptedServerSecret, dev.id]
          );
        } else if (dev.type === 'ssh') {
          await pool.query(
            'UPDATE devices SET ssh_password = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [encryptedServerSecret, dev.id]
          );
        } else if (dev.type === 'enable') {
          await pool.query(
            'UPDATE devices SET enable_password = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [encryptedServerSecret, dev.id]
          );
        }
      }

      // Cascade to remote servers
      for (const srv of linked.servers) {
        if (srv.type === 'ssh') {
          await pool.query(
            'UPDATE remote_servers SET ssh_password = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [encryptedServerSecret, srv.id]
          );
        } else if (srv.type === 'win') {
          await pool.query(
            'UPDATE remote_servers SET win_password = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [encryptedServerSecret, srv.id]
          );
        } else if (srv.type === 'db') {
          await pool.query(
            'UPDATE remote_servers SET postgres_password = $1, mysql_password = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
            [encryptedServerSecret, srv.id]
          );
        }
      }
    } catch (pgErr: any) {
      console.error('[cascadeSyncVaultItem PostgreSQL sync error]:', pgErr.message);
    }
  }

  // 4. Memory & Fallback Store Synchronization
  const store = loadFallbackStore();
  let storeDirty = false;

  if (Array.isArray(store.devices)) {
    for (const d of store.devices) {
      if (d.ssh_vault_item_id === cleanId) {
        d.ssh_password = encryptedServerSecret;
        storeDirty = true;
      }
      if (d.enable_vault_item_id === cleanId) {
        d.enable_password = encryptedServerSecret;
        storeDirty = true;
      }
    }
  }

  if (Array.isArray(store.remote_servers)) {
    for (const s of store.remote_servers) {
      if (s.ssh_vault_item_id === cleanId) {
        s.ssh_password = encryptedServerSecret;
        s.ssh_password_set = true;
        storeDirty = true;
      }
      if (s.win_vault_item_id === cleanId) {
        s.win_password = encryptedServerSecret;
        s.win_password_set = true;
        storeDirty = true;
      }
      if (s.db_vault_item_id === cleanId) {
        s.postgres_password = encryptedServerSecret;
        s.postgres_password_set = true;
        s.mysql_password = encryptedServerSecret;
        s.mysql_password_set = true;
        storeDirty = true;
      }
    }
  }

  if (storeDirty) {
    saveFallbackStore(store);
  }

  // 5. Sync to backend/network_data.json
  try {
    const netPath = path.join(process.cwd(), 'backend', 'network_data.json');
    if (fs.existsSync(netPath)) {
      const netData = JSON.parse(fs.readFileSync(netPath, 'utf-8'));
      let netDirty = false;
      if (Array.isArray(netData.devices)) {
        for (const d of netData.devices) {
          if (d.ssh_vault_item_id === cleanId) {
            d.ssh_password = encryptedServerSecret;
            netDirty = true;
          }
          if (d.enable_vault_item_id === cleanId) {
            d.enable_password = encryptedServerSecret;
            netDirty = true;
          }
        }
      }
      if (netDirty) {
        fs.writeFileSync(netPath, JSON.stringify(netData, null, 2), 'utf-8');
      }
    }
  } catch (netErr: any) {
    console.warn('[cascadeSyncVaultItem network_data.json sync notice]:', netErr.message);
  }

  return result;
}

export async function getBulkServerReports(): Promise<any[]> {
  const store = loadFallbackStore();
  const fallbackReports = Array.isArray(store.bulk_server_reports) ? store.bulk_server_reports : [];

  if (isPostgresConnected() && pool) {
    try {
      const res = await pool.query(`
        SELECT 
          id,
          job_id as "jobId",
          template_id as "templateId",
          template_title as "templateTitle",
          template_title_en as "templateTitleEn",
          category,
          icon,
          status,
          operator_user as "operatorUser",
          duration_ms as "durationMs",
          total_servers as "totalServers",
          success_count as "successCount",
          failed_count as "failedCount",
          skipped_count as "skippedCount",
          server_summaries as "serverSummaries",
          impact_analysis as "impactAnalysis",
          parameters,
          results,
          logs,
          created_at as "createdAt",
          finished_at as "finishedAt"
        FROM bulk_server_reports
        ORDER BY created_at DESC
        LIMIT 300
      `);

      if (res && res.rows && res.rows.length > 0) {
        return res.rows;
      }
    } catch (e: any) {
      console.error('[DB Error getBulkServerReports in PostgreSQL]', e.message);
    }
  }

  return [...fallbackReports].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function getBulkServerReportById(id: string): Promise<any | null> {
  if (isPostgresConnected() && pool) {
    try {
      const res = await pool.query(`
        SELECT 
          id,
          job_id as "jobId",
          template_id as "templateId",
          template_title as "templateTitle",
          template_title_en as "templateTitleEn",
          category,
          icon,
          status,
          operator_user as "operatorUser",
          duration_ms as "durationMs",
          total_servers as "totalServers",
          success_count as "successCount",
          failed_count as "failedCount",
          skipped_count as "skippedCount",
          server_summaries as "serverSummaries",
          impact_analysis as "impactAnalysis",
          parameters,
          results,
          logs,
          created_at as "createdAt",
          finished_at as "finishedAt"
        FROM bulk_server_reports
        WHERE id = $1 OR job_id = $1
        LIMIT 1
      `, [id]);

      if (res && res.rows && res.rows.length > 0) {
        return res.rows[0];
      }
    } catch (e: any) {
      console.error('[DB Error getBulkServerReportById in PostgreSQL]', e.message);
    }
  }

  const store = loadFallbackStore();
  const reports = Array.isArray(store.bulk_server_reports) ? store.bulk_server_reports : [];
  return reports.find((r: any) => r.id === id || r.jobId === id) || null;
}

export async function saveBulkServerReport(report: any): Promise<void> {
  if (!report || (!report.id && !report.jobId)) return;
  const reportId = report.id || `report-${report.jobId || Date.now()}`;
  const normalizedReport = {
    ...report,
    id: reportId,
    jobId: report.jobId || reportId,
    createdAt: report.createdAt || Date.now(),
    finishedAt: report.finishedAt || Date.now(),
  };

  // 1. Persist to Fallback JSON store (backend/database_store.json)
  const store = loadFallbackStore();
  if (!Array.isArray(store.bulk_server_reports)) {
    store.bulk_server_reports = [];
  }
  const idx = store.bulk_server_reports.findIndex((r: any) => r.id === reportId || r.jobId === normalizedReport.jobId);
  if (idx >= 0) {
    store.bulk_server_reports[idx] = normalizedReport;
  } else {
    store.bulk_server_reports.unshift(normalizedReport);
  }
  if (store.bulk_server_reports.length > 300) {
    store.bulk_server_reports = store.bulk_server_reports.slice(0, 300);
  }
  saveFallbackStore(store);

  // 2. Persist to relational PostgreSQL table if available
  if (isPostgresConnected() && pool) {
    try {
      await pool.query(
        `INSERT INTO bulk_server_reports (
          id, job_id, template_id, template_title, template_title_en, category, icon,
          status, operator_user, duration_ms, total_servers, success_count, failed_count, skipped_count,
          server_summaries, impact_analysis, parameters, results, logs, created_at, finished_at, updated_at_dt
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, CURRENT_TIMESTAMP)
        ON CONFLICT (id) DO UPDATE SET
          job_id = EXCLUDED.job_id,
          template_id = EXCLUDED.template_id,
          template_title = EXCLUDED.template_title,
          template_title_en = EXCLUDED.template_title_en,
          category = EXCLUDED.category,
          icon = EXCLUDED.icon,
          status = EXCLUDED.status,
          operator_user = EXCLUDED.operator_user,
          duration_ms = EXCLUDED.duration_ms,
          total_servers = EXCLUDED.total_servers,
          success_count = EXCLUDED.success_count,
          failed_count = EXCLUDED.failed_count,
          skipped_count = EXCLUDED.skipped_count,
          server_summaries = EXCLUDED.server_summaries,
          impact_analysis = EXCLUDED.impact_analysis,
          parameters = EXCLUDED.parameters,
          results = EXCLUDED.results,
          logs = EXCLUDED.logs,
          created_at = EXCLUDED.created_at,
          finished_at = EXCLUDED.finished_at,
          updated_at_dt = CURRENT_TIMESTAMP`,
        [
          reportId,
          normalizedReport.jobId,
          normalizedReport.templateId || 'custom',
          normalizedReport.templateTitle || 'Bulk Configuration',
          normalizedReport.templateTitleEn || normalizedReport.templateTitle || 'Bulk Configuration',
          normalizedReport.category || 'general',
          normalizedReport.icon || 'Server',
          normalizedReport.status || 'completed',
          normalizedReport.operatorUser || 'Administrator',
          normalizedReport.durationMs || 0,
          normalizedReport.totalServers || 0,
          normalizedReport.successCount || 0,
          normalizedReport.failedCount || 0,
          normalizedReport.skippedCount || 0,
          JSON.stringify(normalizedReport.serverSummaries || []),
          JSON.stringify(normalizedReport.impactAnalysis || {}),
          JSON.stringify(normalizedReport.parameters || {}),
          JSON.stringify(normalizedReport.results || {}),
          JSON.stringify(normalizedReport.logs || []),
          normalizedReport.createdAt,
          normalizedReport.finishedAt
        ]
      );
    } catch (e: any) {
      console.error('[DB Error saveBulkServerReport in PostgreSQL]', e.message);
    }
  }
}

export async function deleteBulkServerReport(id: string): Promise<boolean> {
  const store = loadFallbackStore();
  let deletedInFallback = false;
  if (Array.isArray(store.bulk_server_reports)) {
    const initialLen = store.bulk_server_reports.length;
    store.bulk_server_reports = store.bulk_server_reports.filter((r: any) => r.id !== id && r.jobId !== id);
    if (store.bulk_server_reports.length < initialLen) {
      saveFallbackStore(store);
      deletedInFallback = true;
    }
  }

  if (isPostgresConnected() && pool) {
    try {
      const res = await pool.query(
        'DELETE FROM bulk_server_reports WHERE id = $1 OR job_id = $1',
        [id]
      );
      return (res && (res.rowCount || 0) > 0) || deletedInFallback;
    } catch (e: any) {
      console.error('[DB Error deleteBulkServerReport in PostgreSQL]', e.message);
    }
  }

  return deletedInFallback;
}

export async function clearAllBulkServerReports(): Promise<boolean> {
  const store = loadFallbackStore();
  store.bulk_server_reports = [];
  saveFallbackStore(store);

  if (isPostgresConnected() && pool) {
    try {
      await pool.query('DELETE FROM bulk_server_reports');
      return true;
    } catch (e: any) {
      console.error('[DB Error clearAllBulkServerReports in PostgreSQL]', e.message);
    }
  }

  return true;
}

export async function getBulkServerReportsStorageStats(): Promise<{
  storageType: 'postgresql' | 'json_store';
  totalReports: number;
  isPostgresReady: boolean;
}> {
  if (isPostgresConnected() && pool) {
    try {
      const res = await pool.query('SELECT count(*) as count FROM bulk_server_reports');
      const count = parseInt(res.rows[0]?.count || '0', 10);
      return {
        storageType: 'postgresql',
        totalReports: count,
        isPostgresReady: true,
      };
    } catch (e: any) {
      console.error('[DB Error getBulkServerReportsStorageStats]', e.message);
    }
  }

  const store = loadFallbackStore();
  const reports = Array.isArray(store.bulk_server_reports) ? store.bulk_server_reports : [];
  return {
    storageType: 'json_store',
    totalReports: reports.length,
    isPostgresReady: false,
  };
}

// ==============================================================================
// Scheduled Backup Jobs (PostgreSQL & Fallback Store)
// ==============================================================================

export async function getAllScheduledBackupJobs(): Promise<ScheduledBackupJob[]> {
  if (isPostgresConnected() && pool) {
    try {
      const res = await pool.query('SELECT * FROM scheduled_backup_jobs ORDER BY created_at ASC');
      if (res.rows.length > 0) {
        return res.rows.map((row: any) => ({
          ...row,
          days_of_week: typeof row.days_of_week === 'string' ? JSON.parse(row.days_of_week) : (row.days_of_week || [0, 1, 2, 3, 4, 5, 6]),
        }));
      }
    } catch (e: any) {
      console.warn('[DB Error getAllScheduledBackupJobs, falling back to local store]', e.message);
    }
  }

  const store = loadFallbackStore();
  return Array.isArray(store.scheduled_backup_jobs) ? store.scheduled_backup_jobs : [...DEFAULT_SCHEDULED_BACKUP_JOBS];
}

export async function getScheduledBackupJobById(id: string): Promise<ScheduledBackupJob | null> {
  const all = await getAllScheduledBackupJobs();
  return all.find((j) => j.id === id) || null;
}

export async function saveScheduledBackupJob(job: ScheduledBackupJob): Promise<ScheduledBackupJob> {
  if (!job.id) {
    job.id = `job-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  }
  const now = new Date().toISOString();
  if (!job.created_at) job.created_at = now;
  job.updated_at = now;

  if (isPostgresConnected() && pool) {
    try {
      await pool.query(
        `INSERT INTO scheduled_backup_jobs (
           id, name, enabled, schedule_type, run_time, days_of_week, interval_minutes,
           scope, encrypt, passphrase, sanitize, retention_count, retention_days,
           last_run_at, next_run_at, last_status, last_result_details, last_backup_file,
           created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10, $11, $12, $13,
           $14, $15, $16, $17, $18,
           COALESCE($19, CURRENT_TIMESTAMP), CURRENT_TIMESTAMP
         ) ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           enabled = EXCLUDED.enabled,
           schedule_type = EXCLUDED.schedule_type,
           run_time = EXCLUDED.run_time,
           days_of_week = EXCLUDED.days_of_week,
           interval_minutes = EXCLUDED.interval_minutes,
           scope = EXCLUDED.scope,
           encrypt = EXCLUDED.encrypt,
           passphrase = EXCLUDED.passphrase,
           sanitize = EXCLUDED.sanitize,
           retention_count = EXCLUDED.retention_count,
           retention_days = EXCLUDED.retention_days,
           last_run_at = EXCLUDED.last_run_at,
           next_run_at = EXCLUDED.next_run_at,
           last_status = EXCLUDED.last_status,
           last_result_details = EXCLUDED.last_result_details,
           last_backup_file = EXCLUDED.last_backup_file,
           updated_at = CURRENT_TIMESTAMP`,
        [
          job.id,
          job.name,
          job.enabled,
          job.schedule_type || 'daily',
          job.run_time || '02:00',
          JSON.stringify(job.days_of_week || [0, 1, 2, 3, 4, 5, 6]),
          job.interval_minutes || 1440,
          job.scope || 'full',
          !!job.encrypt,
          job.passphrase || '',
          !!job.sanitize,
          job.retention_count || 10,
          job.retention_days || 30,
          job.last_run_at || null,
          job.next_run_at || null,
          job.last_status || 'idle',
          job.last_result_details || null,
          job.last_backup_file || null,
          job.created_at || null,
        ]
      );
    } catch (e: any) {
      console.error('[DB Error saveScheduledBackupJob in PostgreSQL]', e.message);
    }
  }

  const store = loadFallbackStore();
  if (!Array.isArray(store.scheduled_backup_jobs)) {
    store.scheduled_backup_jobs = [];
  }
  const idx = store.scheduled_backup_jobs.findIndex((j) => j.id === job.id);
  if (idx !== -1) {
    store.scheduled_backup_jobs[idx] = job;
  } else {
    store.scheduled_backup_jobs.push(job);
  }
  saveFallbackStore(store);

  return job;
}

export async function deleteScheduledBackupJob(id: string): Promise<boolean> {
  if (isPostgresConnected() && pool) {
    try {
      await pool.query('DELETE FROM scheduled_backup_jobs WHERE id = $1', [id]);
    } catch (e: any) {
      console.error('[DB Error deleteScheduledBackupJob in PostgreSQL]', e.message);
    }
  }

  const store = loadFallbackStore();
  if (Array.isArray(store.scheduled_backup_jobs)) {
    store.scheduled_backup_jobs = store.scheduled_backup_jobs.filter((j) => j.id !== id);
    saveFallbackStore(store);
  }
  return true;
}

// ============================================================================
// 18. Network Equipment Configuration Templates & Patterns (PostgreSQL & Database Store)
// ============================================================================

export interface ConfigTemplateRecord {
  id: string;
  name: string;
  vendor: 'cisco' | 'mikrotik' | 'juniper' | 'huawei' | string;
  target_type: 'switch' | 'router' | 'firewall' | 'all' | string;
  target_platform?: string;
  category?: string;
  role: string;
  description: string;
  default_cli_mode?: string;
  commands: string;
  variables: any[];
  author?: string;
  created_at?: string;
  updated_at?: string;
  is_builtin?: boolean;
}

export function syncTemplatesToNetworkDataJson(templates: any[]): void {
  try {
    const netPath = path.join(process.cwd(), 'backend', 'network_data.json');
    let data: any = {};
    if (fs.existsSync(netPath)) {
      const raw = fs.readFileSync(netPath, 'utf-8');
      data = JSON.parse(raw);
    }
    data.templates = templates;
    fs.writeFileSync(netPath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('[syncTemplatesToNetworkDataJson error]', err);
  }
}

export async function getConfigTemplates(): Promise<ConfigTemplateRecord[]> {
  if (isPostgresConnected() && pool) {
    try {
      const res = await pool.query('SELECT * FROM config_templates ORDER BY created_at ASC');
      if (res.rows.length > 0) {
        return res.rows.map((r: any) => ({
          ...r,
          variables: typeof r.variables === 'string' ? JSON.parse(r.variables) : (r.variables || []),
          is_builtin: Boolean(r.is_builtin),
        }));
      }
    } catch (err: any) {
      console.warn('[DB getConfigTemplates PG warning, falling back to local store]', err.message);
    }
  }

  const store = loadFallbackStore();
  if (Array.isArray(store.config_templates) && store.config_templates.length > 0) {
    try {
      if (fs.existsSync(FALLBACK_FILE)) {
        const raw = fs.readFileSync(FALLBACK_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed.config_templates) || parsed.config_templates.length === 0) {
          parsed.config_templates = store.config_templates;
          saveFallbackStore(parsed);
        }
      } else {
        saveFallbackStore(store);
      }
    } catch {}
    return store.config_templates;
  }

  // Fallback to network_data.json if store empty
  try {
    const netPath = path.join(process.cwd(), 'backend', 'network_data.json');
    if (fs.existsSync(netPath)) {
      const raw = fs.readFileSync(netPath, 'utf-8');
      const data = JSON.parse(raw);
      if (Array.isArray(data.templates) && data.templates.length > 0) {
        store.config_templates = data.templates;
        saveFallbackStore(store);
        return data.templates;
      }
    }
  } catch {}

  return [];
}

export async function getConfigTemplateById(id: string): Promise<ConfigTemplateRecord | null> {
  if (isPostgresConnected() && pool) {
    try {
      const res = await pool.query('SELECT * FROM config_templates WHERE id = $1', [id]);
      if (res.rows.length > 0) {
        const r = res.rows[0];
        return {
          ...r,
          variables: typeof r.variables === 'string' ? JSON.parse(r.variables) : (r.variables || []),
          is_builtin: Boolean(r.is_builtin),
        };
      }
    } catch (err: any) {
      console.warn('[DB getConfigTemplateById PG warning]', err.message);
    }
  }

  const store = loadFallbackStore();
  const list = store.config_templates || [];
  return list.find((t: any) => t && t.id === id) || null;
}

export async function createConfigTemplate(templateData: Partial<ConfigTemplateRecord>): Promise<ConfigTemplateRecord> {
  const newId = templateData.id || `tmpl-${templateData.vendor || 'custom'}-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();
  const tmpl: ConfigTemplateRecord = {
    id: newId,
    name: templateData.name || 'New Template',
    vendor: templateData.vendor || 'cisco',
    target_type: templateData.target_type || 'switch',
    target_platform: templateData.target_platform || undefined,
    category: templateData.category || undefined,
    role: templateData.role || 'Access Switch',
    description: templateData.description || '',
    default_cli_mode: templateData.default_cli_mode || 'GLOBAL_CONFIG',
    commands: templateData.commands || '',
    variables: Array.isArray(templateData.variables) ? templateData.variables : [],
    author: templateData.author || 'Network Administrator',
    is_builtin: Boolean(templateData.is_builtin),
    created_at: templateData.created_at || now,
    updated_at: now,
  };

  if (isPostgresConnected() && pool) {
    try {
      await pool.query(
        `INSERT INTO config_templates (
          id, name, vendor, target_type, target_platform, category, role, description,
          default_cli_mode, commands, variables, author, is_builtin, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          vendor = EXCLUDED.vendor,
          target_type = EXCLUDED.target_type,
          target_platform = EXCLUDED.target_platform,
          category = EXCLUDED.category,
          role = EXCLUDED.role,
          description = EXCLUDED.description,
          default_cli_mode = EXCLUDED.default_cli_mode,
          commands = EXCLUDED.commands,
          variables = EXCLUDED.variables,
          author = EXCLUDED.author,
          updated_at = EXCLUDED.updated_at`,
        [
          tmpl.id,
          tmpl.name,
          tmpl.vendor,
          tmpl.target_type,
          tmpl.target_platform || null,
          tmpl.category || null,
          tmpl.role,
          tmpl.description,
          tmpl.default_cli_mode,
          tmpl.commands,
          JSON.stringify(tmpl.variables),
          tmpl.author,
          tmpl.is_builtin,
          tmpl.created_at,
          tmpl.updated_at,
        ]
      );
    } catch (err: any) {
      console.error('[DB createConfigTemplate PG error]', err.message);
    }
  }

  // Update fallback store
  const store = loadFallbackStore();
  if (!Array.isArray(store.config_templates)) {
    store.config_templates = [];
  }
  const existingIdx = store.config_templates.findIndex((t: any) => t && t.id === tmpl.id);
  if (existingIdx !== -1) {
    store.config_templates[existingIdx] = tmpl;
  } else {
    store.config_templates.push(tmpl);
  }
  saveFallbackStore(store);

  // Sync to network_data.json
  syncTemplatesToNetworkDataJson(store.config_templates);

  return tmpl;
}

export async function updateConfigTemplate(id: string, updates: Partial<ConfigTemplateRecord>): Promise<ConfigTemplateRecord | null> {
  const existing = await getConfigTemplateById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const updated: ConfigTemplateRecord = {
    ...existing,
    ...updates,
    id: existing.id,
    variables: Array.isArray(updates.variables) ? updates.variables : existing.variables,
    updated_at: now,
  };

  if (isPostgresConnected() && pool) {
    try {
      await pool.query(
        `UPDATE config_templates SET
          name = $1,
          vendor = $2,
          target_type = $3,
          target_platform = $4,
          category = $5,
          role = $6,
          description = $7,
          default_cli_mode = $8,
          commands = $9,
          variables = $10,
          author = $11,
          updated_at = $12
        WHERE id = $13`,
        [
          updated.name,
          updated.vendor,
          updated.target_type,
          updated.target_platform || null,
          updated.category || null,
          updated.role,
          updated.description,
          updated.default_cli_mode,
          updated.commands,
          JSON.stringify(updated.variables),
          updated.author,
          updated.updated_at,
          id,
        ]
      );
    } catch (err: any) {
      console.error('[DB updateConfigTemplate PG error]', err.message);
    }
  }

  // Update fallback store
  const store = loadFallbackStore();
  if (!Array.isArray(store.config_templates)) {
    store.config_templates = [];
  }
  const idx = store.config_templates.findIndex((t: any) => t && t.id === id);
  if (idx !== -1) {
    store.config_templates[idx] = updated;
  } else {
    store.config_templates.push(updated);
  }
  saveFallbackStore(store);

  // Sync to network_data.json
  syncTemplatesToNetworkDataJson(store.config_templates);

  return updated;
}

export async function deleteConfigTemplate(id: string): Promise<boolean> {
  if (isPostgresConnected() && pool) {
    try {
      await pool.query('DELETE FROM config_templates WHERE id = $1', [id]);
    } catch (err: any) {
      console.error('[DB deleteConfigTemplate PG error]', err.message);
    }
  }

  const store = loadFallbackStore();
  if (Array.isArray(store.config_templates)) {
    store.config_templates = store.config_templates.filter((t: any) => t && t.id !== id);
    saveFallbackStore(store);
    syncTemplatesToNetworkDataJson(store.config_templates);
  }
  return true;
}

export async function saveConfigTemplatesBulk(templates: ConfigTemplateRecord[]): Promise<number> {
  let count = 0;
  for (const tmpl of templates) {
    if (!tmpl || !tmpl.name) continue;
    await createConfigTemplate(tmpl);
    count++;
  }
  return count;
}

export interface StoredUpdateChannelRecord {
  encryptedRepoUrl: string;
  encryptedToken: string;
  branch: string;
  source: 'key_file' | 'installer' | 'env';
  filename?: string;
  keyFingerprint: string;
  verified: boolean;
  configuredAt: string;
  configuredBy: string;
  verifiedAt?: string | null;
}

export async function getUpdateChannelConfigRecord(): Promise<StoredUpdateChannelRecord | null> {
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS update_channel_config (
          id VARCHAR(64) PRIMARY KEY,
          config_data JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_by VARCHAR(128)
        )
      `);
      const res = await pool.query(`SELECT config_data FROM update_channel_config WHERE id = 'primary'`);
      if (res.rows.length > 0 && res.rows[0].config_data) {
        return res.rows[0].config_data as StoredUpdateChannelRecord;
      }
    } catch (e: any) {
      console.warn('[DB] Fallback to file store for update_channel_config:', e?.message || e);
    }
  }
  const store = loadFallbackStore();
  if (store.update_channel_config && typeof store.update_channel_config === 'object') {
    return store.update_channel_config as StoredUpdateChannelRecord;
  }
  return null;
}

export async function saveUpdateChannelConfigRecord(
  record: StoredUpdateChannelRecord,
  updatedBy: string = 'admin'
): Promise<StoredUpdateChannelRecord> {
  const store = loadFallbackStore();
  store.update_channel_config = record;
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS update_channel_config (
          id VARCHAR(64) PRIMARY KEY,
          config_data JSONB NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_by VARCHAR(128)
        )
      `);
      await pool.query(
        `INSERT INTO update_channel_config (id, config_data, updated_at, updated_by)
         VALUES ('primary', $1, CURRENT_TIMESTAMP, $2)
         ON CONFLICT (id) DO UPDATE SET
           config_data = $1,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = $2`,
        [JSON.stringify(record), updatedBy]
      );
    } catch (e: any) {
      console.error('[DB Save Error in saveUpdateChannelConfigRecord]', e?.message || e);
    }
  }
  return record;
}

export async function deleteUpdateChannelConfigRecord(): Promise<boolean> {
  const store = loadFallbackStore();
  if ('update_channel_config' in store) {
    delete store.update_channel_config;
    saveFallbackStore(store);
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(`DELETE FROM update_channel_config WHERE id = 'primary'`);
    } catch (e: any) {
      console.error('[DB Delete Error in deleteUpdateChannelConfigRecord]', e?.message || e);
    }
  }
  return true;
}

// ============================================================
// Remote Session Recording & Playback Persistence (PostgreSQL + Fallback)
// ============================================================

export interface StoredSessionRecording {
  id: string;
  sessionId: string;
  serverId: string;
  serverName: string;
  serverIp: string;
  osType: string;
  serverEnvironment: string;
  protocol: 'ssh' | 'rdp' | 'vnc';
  userId?: string | null;
  username: string;
  userRole: string;
  clientIp?: string | null;
  startedAt: string;
  endedAt?: string | null;
  durationSeconds: number;
  status: 'recording' | 'queued_transcode' | 'transcoding' | 'ready' | 'partial' | 'failed';
  rawFilePath?: string | null;
  videoFilePath?: string | null;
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
}

export interface StoredSessionRecordingMarker {
  id: string;
  recordingId: string;
  offsetMs: number;
  markerType: 'command' | 'resize' | 'session_start' | 'session_end' | 'note';
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  label: string;
  commandText?: string;
  createdAt?: string;
}

let sessionRecTablesEnsured = false;
async function ensureSessionRecordingTables(): Promise<void> {
  if (sessionRecTablesEnsured || !isPostgresReady || !pool) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS session_recording_settings (
        id VARCHAR(64) PRIMARY KEY,
        config_data JSONB NOT NULL,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_by VARCHAR(128)
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS remote_session_recordings (
        id VARCHAR(128) PRIMARY KEY,
        session_id VARCHAR(128) NOT NULL,
        server_id VARCHAR(128) NOT NULL,
        server_name VARCHAR(255) NOT NULL,
        server_ip VARCHAR(128) NOT NULL,
        os_type VARCHAR(64) DEFAULT 'linux',
        server_environment VARCHAR(128) DEFAULT 'Production',
        protocol VARCHAR(16) NOT NULL,
        user_id VARCHAR(128),
        username VARCHAR(128) NOT NULL,
        user_role VARCHAR(128) DEFAULT 'Operator',
        client_ip VARCHAR(128),
        started_at TIMESTAMP WITH TIME ZONE NOT NULL,
        ended_at TIMESTAMP WITH TIME ZONE,
        duration_seconds INT NOT NULL DEFAULT 0,
        status VARCHAR(32) NOT NULL DEFAULT 'recording',
        raw_file_path TEXT,
        video_file_path TEXT,
        video_format VARCHAR(32) DEFAULT 'mp4',
        quality_preset VARCHAR(32) DEFAULT 'balanced',
        file_size_bytes BIGINT NOT NULL DEFAULT 0,
        raw_size_bytes BIGINT NOT NULL DEFAULT 0,
        video_size_bytes BIGINT NOT NULL DEFAULT 0,
        command_count INT NOT NULL DEFAULT 0,
        max_risk_level VARCHAR(16) DEFAULT 'low',
        sha256_hash VARCHAR(128),
        encrypted BOOLEAN NOT NULL DEFAULT FALSE,
        legal_hold BOOLEAN NOT NULL DEFAULT FALSE,
        legal_hold_reason TEXT,
        legal_hold_by VARCHAR(128),
        legal_hold_at TIMESTAMP WITH TIME ZONE,
        expires_at TIMESTAMP WITH TIME ZONE,
        error_message TEXT,
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS session_recording_markers (
        id VARCHAR(128) PRIMARY KEY,
        recording_id VARCHAR(128) NOT NULL REFERENCES remote_session_recordings(id) ON DELETE CASCADE,
        offset_ms INT NOT NULL DEFAULT 0,
        marker_type VARCHAR(32) NOT NULL DEFAULT 'command',
        risk_level VARCHAR(16) DEFAULT 'low',
        label TEXT,
        command_text TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      )
    `);
    sessionRecTablesEnsured = true;
  } catch (err: any) {
    console.warn('[DB] ensureSessionRecordingTables warning:', err?.message || err);
  }
}

export async function updateServerRecordingPolicyColumn(serverId: string, policy: 'inherit' | 'always' | 'disabled'): Promise<void> {
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await pool.query(`ALTER TABLE remote_servers ADD COLUMN IF NOT EXISTS recording_policy VARCHAR(16) DEFAULT 'inherit'`);
      await pool.query(`UPDATE remote_servers SET recording_policy = $1 WHERE id = $2`, [policy, serverId]);
    } catch (e: any) {
      console.warn('[DB] updateServerRecordingPolicyColumn warning:', e?.message || e);
    }
  }
}

function mapRecordingRow(r: any): StoredSessionRecording {
  return {
    id: r.id,
    sessionId: r.session_id || r.sessionId || '',
    serverId: r.server_id || r.serverId || '',
    serverName: r.server_name || r.serverName || '',
    serverIp: r.server_ip || r.serverIp || '',
    osType: r.os_type || r.osType || 'linux',
    serverEnvironment: r.server_environment || r.serverEnvironment || 'Production',
    protocol: (r.protocol || 'ssh') as 'ssh' | 'rdp' | 'vnc',
    userId: r.user_id ?? r.userId ?? null,
    username: r.username || 'unknown',
    userRole: r.user_role || r.userRole || 'Operator',
    clientIp: r.client_ip ?? r.clientIp ?? null,
    startedAt: r.started_at instanceof Date ? r.started_at.toISOString() : (r.started_at || r.startedAt || new Date().toISOString()),
    endedAt: r.ended_at instanceof Date ? r.ended_at.toISOString() : (r.ended_at ?? r.endedAt ?? null),
    durationSeconds: Number(r.duration_seconds ?? r.durationSeconds ?? 0),
    status: (r.status || 'ready') as StoredSessionRecording['status'],
    rawFilePath: r.raw_file_path ?? r.rawFilePath ?? null,
    videoFilePath: r.video_file_path ?? r.videoFilePath ?? null,
    videoFormat: r.video_format || r.videoFormat || 'mp4',
    qualityPreset: r.quality_preset || r.qualityPreset || 'balanced',
    fileSizeBytes: Number(r.file_size_bytes ?? r.fileSizeBytes ?? 0),
    rawSizeBytes: Number(r.raw_size_bytes ?? r.rawSizeBytes ?? 0),
    videoSizeBytes: Number(r.video_size_bytes ?? r.videoSizeBytes ?? 0),
    commandCount: Number(r.command_count ?? r.commandCount ?? 0),
    maxRiskLevel: (r.max_risk_level || r.maxRiskLevel || 'low') as StoredSessionRecording['maxRiskLevel'],
    sha256Hash: r.sha256_hash ?? r.sha256Hash ?? null,
    encrypted: Boolean(r.encrypted),
    legalHold: Boolean(r.legal_hold ?? r.legalHold),
    legalHoldReason: r.legal_hold_reason ?? r.legalHoldReason ?? null,
    legalHoldBy: r.legal_hold_by ?? r.legalHoldBy ?? null,
    legalHoldAt: r.legal_hold_at instanceof Date ? r.legal_hold_at.toISOString() : (r.legal_hold_at ?? r.legalHoldAt ?? null),
    expiresAt: r.expires_at instanceof Date ? r.expires_at.toISOString() : (r.expires_at ?? r.expiresAt ?? null),
    errorMessage: r.error_message ?? r.errorMessage ?? null,
    metadata: typeof r.metadata === 'string' ? JSON.parse(r.metadata || '{}') : (r.metadata || {}),
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : (r.created_at || r.createdAt || undefined),
  };
}

export async function getSessionRecordingSettingsRecord(): Promise<any | null> {
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSessionRecordingTables();
      const res = await pool.query(`SELECT config_data FROM session_recording_settings WHERE id = 'primary'`);
      if (res.rows.length > 0 && res.rows[0].config_data) {
        return res.rows[0].config_data;
      }
    } catch (e: any) {
      console.warn('[DB] getSessionRecordingSettingsRecord fallback:', e?.message || e);
    }
  }
  const store = loadFallbackStore();
  return store.session_recording_settings || null;
}

export async function saveSessionRecordingSettingsRecord(config: any, updatedBy: string = 'admin'): Promise<any> {
  const store = loadFallbackStore();
  store.session_recording_settings = config;
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSessionRecordingTables();
      await pool.query(
        `INSERT INTO session_recording_settings (id, config_data, updated_at, updated_by)
         VALUES ('primary', $1, CURRENT_TIMESTAMP, $2)
         ON CONFLICT (id) DO UPDATE SET
           config_data = $1,
           updated_at = CURRENT_TIMESTAMP,
           updated_by = $2`,
        [JSON.stringify(config), updatedBy]
      );
    } catch (e: any) {
      console.error('[DB] saveSessionRecordingSettingsRecord error:', e?.message || e);
    }
  }
  return config;
}

export async function createSessionRecordingRecord(rec: StoredSessionRecording): Promise<StoredSessionRecording> {
  const store = loadFallbackStore();
  const list = Array.isArray(store.remote_session_recordings) ? store.remote_session_recordings : [];
  store.remote_session_recordings = [rec, ...list.filter((r: any) => r.id !== rec.id)].slice(0, 5000);
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSessionRecordingTables();
      await pool.query(
        `INSERT INTO remote_session_recordings (
          id, session_id, server_id, server_name, server_ip, os_type, server_environment,
          protocol, user_id, username, user_role, client_ip, started_at, ended_at,
          duration_seconds, status, raw_file_path, video_file_path, video_format, quality_preset,
          file_size_bytes, raw_size_bytes, video_size_bytes, command_count, max_risk_level,
          sha256_hash, encrypted, legal_hold, legal_hold_reason, legal_hold_by, legal_hold_at,
          expires_at, error_message, metadata
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
          $21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34
        )
        ON CONFLICT (id) DO NOTHING`,
        [
          rec.id, rec.sessionId, rec.serverId, rec.serverName, rec.serverIp, rec.osType, rec.serverEnvironment,
          rec.protocol, rec.userId || null, rec.username, rec.userRole, rec.clientIp || null,
          rec.startedAt, rec.endedAt || null, rec.durationSeconds || 0, rec.status,
          rec.rawFilePath || null, rec.videoFilePath || null, rec.videoFormat, rec.qualityPreset,
          rec.fileSizeBytes || 0, rec.rawSizeBytes || 0, rec.videoSizeBytes || 0,
          rec.commandCount || 0, rec.maxRiskLevel || 'low', rec.sha256Hash || null,
          Boolean(rec.encrypted), Boolean(rec.legalHold), rec.legalHoldReason || null,
          rec.legalHoldBy || null, rec.legalHoldAt || null, rec.expiresAt || null,
          rec.errorMessage || null, JSON.stringify(rec.metadata || {}),
        ]
      );
    } catch (e: any) {
      console.error('[DB] createSessionRecordingRecord error:', e?.message || e);
    }
  }
  return rec;
}

export async function updateSessionRecordingRecord(
  id: string,
  patch: Partial<StoredSessionRecording>
): Promise<StoredSessionRecording | null> {
  const store = loadFallbackStore();
  const list = Array.isArray(store.remote_session_recordings) ? store.remote_session_recordings : [];
  let updatedFallback: StoredSessionRecording | null = null;
  store.remote_session_recordings = list.map((item: any) => {
    if (item.id === id) {
      updatedFallback = { ...item, ...patch, metadata: patch.metadata !== undefined ? { ...(item.metadata || {}), ...patch.metadata } : item.metadata };
      return updatedFallback;
    }
    return item;
  });
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSessionRecordingTables();
      const colMap: Record<string, string> = {
        endedAt: 'ended_at',
        durationSeconds: 'duration_seconds',
        status: 'status',
        rawFilePath: 'raw_file_path',
        videoFilePath: 'video_file_path',
        videoFormat: 'video_format',
        qualityPreset: 'quality_preset',
        fileSizeBytes: 'file_size_bytes',
        rawSizeBytes: 'raw_size_bytes',
        videoSizeBytes: 'video_size_bytes',
        commandCount: 'command_count',
        maxRiskLevel: 'max_risk_level',
        sha256Hash: 'sha256_hash',
        encrypted: 'encrypted',
        legalHold: 'legal_hold',
        legalHoldReason: 'legal_hold_reason',
        legalHoldBy: 'legal_hold_by',
        legalHoldAt: 'legal_hold_at',
        expiresAt: 'expires_at',
        errorMessage: 'error_message',
        metadata: 'metadata',
      };
      const sets: string[] = [];
      const vals: any[] = [];
      let idx = 1;
      for (const [key, col] of Object.entries(colMap)) {
        if (Object.prototype.hasOwnProperty.call(patch, key)) {
          const val = (patch as any)[key];
          if (key === 'metadata') {
            sets.push(`${col} = COALESCE(${col}, '{}'::jsonb) || $${idx}::jsonb`);
            vals.push(JSON.stringify(val || {}));
          } else {
            sets.push(`${col} = $${idx}`);
            vals.push(val === undefined ? null : val);
          }
          idx++;
        }
      }
      if (sets.length > 0) {
        vals.push(id);
        const res = await pool.query(
          `UPDATE remote_session_recordings SET ${sets.join(', ')} WHERE id = $${idx} RETURNING *`,
          vals
        );
        if (res.rows.length > 0) {
          return mapRecordingRow(res.rows[0]);
        }
      }
    } catch (e: any) {
      console.error('[DB] updateSessionRecordingRecord error:', e?.message || e);
    }
  }
  return updatedFallback;
}

export async function getSessionRecordingById(id: string): Promise<StoredSessionRecording | null> {
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSessionRecordingTables();
      const res = await pool.query(`SELECT * FROM remote_session_recordings WHERE id = $1`, [id]);
      if (res.rows.length > 0) return mapRecordingRow(res.rows[0]);
    } catch (e: any) {
      console.warn('[DB] getSessionRecordingById fallback:', e?.message || e);
    }
  }
  const store = loadFallbackStore();
  const found = (store.remote_session_recordings || []).find((r: any) => r.id === id);
  return found ? mapRecordingRow(found) : null;
}

export async function addSessionRecordingMarker(marker: StoredSessionRecordingMarker): Promise<void> {
  const store = loadFallbackStore();
  const list = Array.isArray(store.session_recording_markers) ? store.session_recording_markers : [];
  store.session_recording_markers = [...list, marker].slice(-30000);
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSessionRecordingTables();
      await pool.query(
        `INSERT INTO session_recording_markers (id, recording_id, offset_ms, marker_type, risk_level, label, command_text)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        [
          marker.id,
          marker.recordingId,
          marker.offsetMs || 0,
          marker.markerType || 'command',
          marker.riskLevel || 'low',
          marker.label || '',
          marker.commandText || '',
        ]
      );
    } catch (e: any) {
      console.warn('[DB] addSessionRecordingMarker warning:', e?.message || e);
    }
  }
}

export async function getSessionRecordingMarkers(recordingId: string): Promise<StoredSessionRecordingMarker[]> {
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSessionRecordingTables();
      const res = await pool.query(
        `SELECT * FROM session_recording_markers WHERE recording_id = $1 ORDER BY offset_ms ASC`,
        [recordingId]
      );
      return res.rows.map((r: any) => ({
        id: r.id,
        recordingId: r.recording_id,
        offsetMs: Number(r.offset_ms || 0),
        markerType: r.marker_type || 'command',
        riskLevel: r.risk_level || 'low',
        label: r.label || '',
        commandText: r.command_text || '',
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
      }));
    } catch (e: any) {
      console.warn('[DB] getSessionRecordingMarkers fallback:', e?.message || e);
    }
  }
  const store = loadFallbackStore();
  return (store.session_recording_markers || [])
    .filter((m: any) => m.recordingId === recordingId)
    .sort((a: any, b: any) => (a.offsetMs || 0) - (b.offsetMs || 0));
}

export interface ListSessionRecordingsQuery {
  search?: string;
  protocol?: string;
  serverId?: string;
  username?: string;
  riskLevel?: string;
  status?: string;
  legalHold?: 'all' | 'true' | 'false';
  dateFrom?: string;
  dateTo?: string;
  allowedServerIds?: string[] | null;
  page?: number;
  pageSize?: number;
}

export async function listSessionRecordings(query: ListSessionRecordingsQuery = {}): Promise<{
  items: StoredSessionRecording[];
  total: number;
  summary: {
    totalCount: number;
    sshCount: number;
    rdpCount: number;
    vncCount: number;
    totalBytes: number;
    legalHoldCount: number;
    highRiskCount: number;
    transcodingCount: number;
  };
}> {
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(query.pageSize) || 25));

  let allRows: StoredSessionRecording[] = [];
  let markerMatchesByRecId: Set<string> | null = null;

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSessionRecordingTables();
      const res = await pool.query(`SELECT * FROM remote_session_recordings ORDER BY started_at DESC LIMIT 5000`);
      allRows = res.rows.map(mapRecordingRow);

      if (query.search && query.search.trim()) {
        const qLike = `%${query.search.trim().toLowerCase()}%`;
        const mRes = await pool.query(
          `SELECT DISTINCT recording_id FROM session_recording_markers WHERE LOWER(COALESCE(command_text, '')) LIKE $1 OR LOWER(COALESCE(label, '')) LIKE $1`,
          [qLike]
        );
        markerMatchesByRecId = new Set(mRes.rows.map((r: any) => String(r.recording_id)));
      }
    } catch (e: any) {
      console.warn('[DB] listSessionRecordings fallback:', e?.message || e);
      const store = loadFallbackStore();
      allRows = (store.remote_session_recordings || []).map(mapRecordingRow);
    }
  } else {
    const store = loadFallbackStore();
    allRows = (store.remote_session_recordings || []).map(mapRecordingRow);
    if (query.search && query.search.trim()) {
      const qLower = query.search.trim().toLowerCase();
      markerMatchesByRecId = new Set(
        (store.session_recording_markers || [])
          .filter(
            (m: any) =>
              String(m.commandText || '').toLowerCase().includes(qLower) ||
              String(m.label || '').toLowerCase().includes(qLower)
          )
          .map((m: any) => String(m.recordingId))
      );
    }
  }

  // Enforce server target scope RBAC first
  const scopedRows =
    Array.isArray(query.allowedServerIds)
      ? allRows.filter((r) => query.allowedServerIds!.includes(r.serverId))
      : allRows;

  // Compute summary stats over scoped rows
  const summary = {
    totalCount: scopedRows.length,
    sshCount: scopedRows.filter((r) => r.protocol === 'ssh').length,
    rdpCount: scopedRows.filter((r) => r.protocol === 'rdp').length,
    vncCount: scopedRows.filter((r) => r.protocol === 'vnc').length,
    totalBytes: scopedRows.reduce((acc, r) => acc + (Number(r.fileSizeBytes) || 0), 0),
    legalHoldCount: scopedRows.filter((r) => r.legalHold).length,
    highRiskCount: scopedRows.filter((r) => r.maxRiskLevel === 'high' || r.maxRiskLevel === 'critical').length,
    transcodingCount: scopedRows.filter((r) => r.status === 'queued_transcode' || r.status === 'transcoding').length,
  };

  // Apply interactive filters
  const qSearch = (query.search || '').trim().toLowerCase();
  const filtered = scopedRows.filter((r) => {
    if (query.protocol && query.protocol !== 'all' && r.protocol !== query.protocol) return false;
    if (query.serverId && query.serverId !== 'all' && r.serverId !== query.serverId) return false;
    if (query.username && query.username !== 'all' && r.username.toLowerCase() !== query.username.toLowerCase()) return false;
    if (query.riskLevel && query.riskLevel !== 'all') {
      if (query.riskLevel === 'high_or_critical') {
        if (r.maxRiskLevel !== 'high' && r.maxRiskLevel !== 'critical') return false;
      } else if (r.maxRiskLevel !== query.riskLevel) {
        return false;
      }
    }
    if (query.status && query.status !== 'all' && r.status !== query.status) return false;
    if (query.legalHold === 'true' && !r.legalHold) return false;
    if (query.legalHold === 'false' && r.legalHold) return false;
    if (query.dateFrom) {
      const fromTs = new Date(query.dateFrom).getTime();
      if (!isNaN(fromTs) && new Date(r.startedAt).getTime() < fromTs) return false;
    }
    if (query.dateTo) {
      const toTs = new Date(query.dateTo).getTime();
      if (!isNaN(toTs) && new Date(r.startedAt).getTime() > toTs + 86399999) return false;
    }
    if (qSearch) {
      const hay = `${r.serverName} ${r.serverIp} ${r.username} ${r.clientIp || ''} ${r.protocol} ${r.sessionId} ${r.legalHoldReason || ''} ${r.sha256Hash || ''}`.toLowerCase();
      const matchedMarker = markerMatchesByRecId ? markerMatchesByRecId.has(r.id) : false;
      if (!hay.includes(qSearch) && !matchedMarker) return false;
    }
    return true;
  });

  filtered.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  const total = filtered.length;
  const offset = (page - 1) * pageSize;
  return {
    items: filtered.slice(offset, offset + pageSize),
    total,
    summary,
  };
}

export async function deleteSessionRecordingRecord(id: string): Promise<boolean> {
  const store = loadFallbackStore();
  store.remote_session_recordings = (store.remote_session_recordings || []).filter((r: any) => r.id !== id);
  store.session_recording_markers = (store.session_recording_markers || []).filter((m: any) => m.recordingId !== id);
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSessionRecordingTables();
      await pool.query(`DELETE FROM session_recording_markers WHERE recording_id = $1`, [id]);
      await pool.query(`DELETE FROM remote_session_recordings WHERE id = $1`, [id]);
    } catch (e: any) {
      console.error('[DB] deleteSessionRecordingRecord error:', e?.message || e);
    }
  }
  return true;
}

export async function getAllSessionRecordingsForCleanup(): Promise<StoredSessionRecording[]> {
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSessionRecordingTables();
      const res = await pool.query(`SELECT * FROM remote_session_recordings ORDER BY started_at ASC`);
      return res.rows.map(mapRecordingRow);
    } catch (e: any) {
      console.warn('[DB] getAllSessionRecordingsForCleanup fallback:', e?.message || e);
    }
  }
  const store = loadFallbackStore();
  return (store.remote_session_recordings || [])
    .map(mapRecordingRow)
    .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());
}

// =========================================================================
// SSL / TLS Certificates PostgreSQL + Fallback Persistence
// =========================================================================

async function ensureSslCertificatesTable(): Promise<void> {
  if (!isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ssl_certificates (
      id VARCHAR(128) PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

export async function getSslCertificatesFromDb(): Promise<any[]> {
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSslCertificatesTable();
      const res = await pool.query(`SELECT data FROM ssl_certificates ORDER BY updated_at DESC`);
      const rows = res.rows.map((r: any) => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data));
      if (rows.length > 0) return rows;
      // Migrate any existing fallback records into PostgreSQL on first read
      const fallback = loadFallbackStore();
      if (Array.isArray(fallback.ssl_certificates) && fallback.ssl_certificates.length > 0) {
        for (const item of fallback.ssl_certificates) {
          if (item?.id) {
            await pool.query(
              `INSERT INTO ssl_certificates (id, data, updated_at)
               VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
               ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP`,
              [String(item.id), JSON.stringify(item)]
            );
          }
        }
        return fallback.ssl_certificates;
      }
      return [];
    } catch (e: any) {
      console.warn('[DB] getSslCertificatesFromDb fallback:', e?.message || e);
    }
  }
  const store = loadFallbackStore();
  return Array.isArray(store.ssl_certificates) ? store.ssl_certificates : [];
}

export async function getSslCertificateByIdFromDb(id: string): Promise<any | null> {
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSslCertificatesTable();
      const res = await pool.query(`SELECT data FROM ssl_certificates WHERE id = $1 LIMIT 1`, [id]);
      if (res.rows.length > 0) {
        const raw = res.rows[0].data;
        return typeof raw === 'string' ? JSON.parse(raw) : raw;
      }
      return null;
    } catch (e: any) {
      console.warn('[DB] getSslCertificateByIdFromDb fallback:', e?.message || e);
    }
  }
  const store = loadFallbackStore();
  const list = Array.isArray(store.ssl_certificates) ? store.ssl_certificates : [];
  return list.find((c: any) => c.id === id) || null;
}

export async function upsertSslCertificateInDb(cert: any): Promise<any> {
  const store = loadFallbackStore();
  if (!Array.isArray(store.ssl_certificates)) store.ssl_certificates = [];
  const idx = store.ssl_certificates.findIndex((c: any) => c.id === cert.id);
  if (idx >= 0) {
    store.ssl_certificates[idx] = cert;
  } else {
    store.ssl_certificates.unshift(cert);
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureSslCertificatesTable();
      await pool.query(
        `INSERT INTO ssl_certificates (id, data, updated_at)
         VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = CURRENT_TIMESTAMP`,
        [String(cert.id), JSON.stringify(cert)]
      );
    } catch (e: any) {
      console.error('[DB] upsertSslCertificateInDb error:', e?.message || e);
    }
  }
  return cert;
}

export async function deleteSslCertificateFromDb(id: string): Promise<boolean> {
  const store = loadFallbackStore();
  const beforeLen = Array.isArray(store.ssl_certificates) ? store.ssl_certificates.length : 0;
  store.ssl_certificates = (store.ssl_certificates || []).filter((c: any) => c.id !== id);
  saveFallbackStore(store);

  await ensurePostgresConnection();
  let deletedInPg = false;
  if (isPostgresReady && pool) {
    try {
      await ensureSslCertificatesTable();
      const res = await pool.query(`DELETE FROM ssl_certificates WHERE id = $1`, [id]);
      deletedInPg = (res.rowCount || 0) > 0;
    } catch (e: any) {
      console.error('[DB] deleteSslCertificateFromDb error:', e?.message || e);
    }
  }
  return deletedInPg || store.ssl_certificates.length < beforeLen;
}

// ============================================================================
// HelpDesk Connection History (PostgreSQL + Fallback Store, Zero Passwords!)
// ============================================================================

async function ensureHelpdeskConnectionHistoryTable(): Promise<void> {
  if (!isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS helpdesk_connection_history (
      id VARCHAR(128) PRIMARY KEY,
      data JSONB NOT NULL,
      connected_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(
    "CREATE INDEX IF NOT EXISTS idx_helpdesk_conn_history_ts ON helpdesk_connection_history(connected_at DESC)"
  );
}

export async function addHelpdeskConnectionHistoryInDb(
  entry: Omit<HelpdeskConnectionHistoryRecord, 'id' | 'connectedAt'> & {
    id?: string;
    connectedAt?: string;
  }
): Promise<HelpdeskConnectionHistoryRecord> {
  const rec: HelpdeskConnectionHistoryRecord = {
    id: entry.id || `hdhist_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    targetIp: String(entry.targetIp || '').trim(),
    hostname: String(entry.hostname || '').trim(),
    osName: String(entry.osName || '').trim(),
    osFamily:
      entry.osFamily === 'windows' || entry.osFamily === 'linux' ? entry.osFamily : 'unknown',
    loggedInUser: String(entry.loggedInUser || '').trim(),
    sessionUsername: String(entry.sessionUsername || '').trim(),
    protocolRequested: String(entry.protocolRequested || 'auto').trim(),
    protocolUsed: String(entry.protocolUsed || '').trim(),
    portUsed: Number(entry.portUsed || 0),
    jeaConfigName: entry.jeaConfigName ? String(entry.jeaConfigName).trim() : '',
    status: entry.status === 'failed' ? 'failed' : 'success',
    errorMessage: entry.errorMessage ? String(entry.errorMessage).slice(0, 300) : '',
    actorName: String(entry.actorName || '').trim(),
    actorRole: String(entry.actorRole || '').trim(),
    connectedAt: entry.connectedAt || new Date().toISOString(),
  };

  const store = loadFallbackStore();
  if (!Array.isArray(store.helpdesk_connection_history)) {
    store.helpdesk_connection_history = [];
  }
  store.helpdesk_connection_history.unshift(rec);
  if (store.helpdesk_connection_history.length > 2000) {
    store.helpdesk_connection_history = store.helpdesk_connection_history.slice(0, 2000);
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskConnectionHistoryTable();
      await pool.query(
        `INSERT INTO helpdesk_connection_history (id, data, connected_at)
         VALUES ($1, $2::jsonb, $3::timestamptz)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, connected_at = EXCLUDED.connected_at`,
        [rec.id, JSON.stringify(rec), rec.connectedAt]
      );
    } catch (e: any) {
      console.warn('[DB] addHelpdeskConnectionHistoryInDb error:', e?.message || e);
    }
  }
  return rec;
}

function normalizeActorMatchSet(actorAliases?: string[]): Set<string> | null {
  if (!Array.isArray(actorAliases) || actorAliases.length === 0) return null;
  const set = new Set<string>();
  for (const raw of actorAliases) {
    const clean = String(raw || '').trim().toLowerCase();
    if (clean) set.add(clean);
  }
  return set.size > 0 ? set : null;
}

export async function queryHelpdeskConnectionHistoryFromDb(params: {
  search?: string;
  status?: 'all' | 'success' | 'failed';
  protocol?: string;
  page?: number;
  pageSize?: number;
  actorAliases?: string[];
}): Promise<{
  items: HelpdeskConnectionHistoryRecord[];
  total: number;
  page: number;
  pageSize: number;
  stats: {
    totalConnections: number;
    uniqueHosts: number;
    successCount: number;
    failedCount: number;
    lastConnectedAt: string | null;
    lastTargetIp: string | null;
    lastHostname: string | null;
  };
}> {
  let allRecords: HelpdeskConnectionHistoryRecord[] = [];
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskConnectionHistoryTable();
      const res = await pool.query(
        `SELECT data FROM helpdesk_connection_history ORDER BY connected_at DESC LIMIT 2000`
      );
      allRecords = res.rows.map((r: any) => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data));
      if (allRecords.length === 0) {
        const fb = loadFallbackStore();
        if (Array.isArray(fb.helpdesk_connection_history) && fb.helpdesk_connection_history.length > 0) {
          allRecords = fb.helpdesk_connection_history;
          for (const item of allRecords.slice(0, 500)) {
            if (item?.id) {
              await pool.query(
                `INSERT INTO helpdesk_connection_history (id, data, connected_at)
                 VALUES ($1, $2::jsonb, $3::timestamptz)
                 ON CONFLICT (id) DO NOTHING`,
                [String(item.id), JSON.stringify(item), item.connectedAt || new Date().toISOString()]
              );
            }
          }
        }
      }
    } catch (e: any) {
      console.warn('[DB] queryHelpdeskConnectionHistoryFromDb fallback:', e?.message || e);
      const fb = loadFallbackStore();
      allRecords = Array.isArray(fb.helpdesk_connection_history) ? fb.helpdesk_connection_history : [];
    }
  } else {
    const fb = loadFallbackStore();
    allRecords = Array.isArray(fb.helpdesk_connection_history) ? fb.helpdesk_connection_history : [];
  }

  // Sort newest first deterministically
  allRecords = [...allRecords].sort(
    (a, b) => new Date(b.connectedAt || 0).getTime() - new Date(a.connectedAt || 0).getTime()
  );

  // Enforce per-user scoping unless caller explicitly requests unscoped (Super Admin)
  const scopedOwn = params.actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(params.actorAliases);
  if (scopedOwn) {
    allRecords = actorSet
      ? allRecords.filter((r) => actorSet.has(String(r.actorName || '').trim().toLowerCase()))
      : [];
  }

  const uniqueSet = new Set<string>();
  let successCount = 0;
  let failedCount = 0;
  for (const r of allRecords) {
    if (r.targetIp) uniqueSet.add(String(r.targetIp).toLowerCase());
    if (r.status === 'failed') failedCount++;
    else successCount++;
  }

  const q = String(params.search || '').trim().toLowerCase();
  const statusFilter = params.status || 'all';
  const protoFilter = String(params.protocol || 'all').trim().toLowerCase();

  const filtered = allRecords.filter((r) => {
    if (statusFilter === 'success' && r.status !== 'success') return false;
    if (statusFilter === 'failed' && r.status !== 'failed') return false;
    if (protoFilter && protoFilter !== 'all') {
      const used = String(r.protocolUsed || r.protocolRequested || '').toLowerCase();
      if (used !== protoFilter) return false;
    }
    if (!q) return true;
    return (
      String(r.targetIp || '').toLowerCase().includes(q) ||
      String(r.hostname || '').toLowerCase().includes(q) ||
      String(r.loggedInUser || '').toLowerCase().includes(q) ||
      String(r.sessionUsername || '').toLowerCase().includes(q) ||
      String(r.actorName || '').toLowerCase().includes(q) ||
      String(r.osName || '').toLowerCase().includes(q) ||
      String(r.protocolUsed || '').toLowerCase().includes(q)
    );
  });

  const pageSize = Math.max(5, Math.min(100, Number(params.pageSize) || 15));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Number(params.page) || 1));
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    stats: {
      totalConnections: allRecords.length,
      uniqueHosts: uniqueSet.size,
      successCount,
      failedCount,
      lastConnectedAt: allRecords[0]?.connectedAt || null,
      lastTargetIp: allRecords[0]?.targetIp || null,
      lastHostname: allRecords[0]?.hostname || null,
    },
  };
}

export async function deleteHelpdeskConnectionHistoryFromDb(
  id: string,
  actorAliases?: string[]
): Promise<{ deleted: boolean; forbidden?: boolean }> {
  const scopedOwn = actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(actorAliases);
  if (scopedOwn && !actorSet) {
    return { deleted: false, forbidden: true };
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool && actorSet) {
    try {
      await ensureHelpdeskConnectionHistoryTable();
      const chk = await pool.query(`SELECT data FROM helpdesk_connection_history WHERE id = $1`, [id]);
      if (chk.rows.length > 0) {
        const rec = typeof chk.rows[0].data === 'string' ? JSON.parse(chk.rows[0].data) : chk.rows[0].data;
        const owner = String(rec?.actorName || '').trim().toLowerCase();
        if (!actorSet.has(owner)) {
          return { deleted: false, forbidden: true };
        }
      }
    } catch {}
  }

  const store = loadFallbackStore();
  const list: any[] = Array.isArray(store.helpdesk_connection_history) ? store.helpdesk_connection_history : [];
  const fbMatch = list.find((h: any) => h.id === id);
  if (fbMatch && actorSet && !actorSet.has(String(fbMatch.actorName || '').trim().toLowerCase())) {
    return { deleted: false, forbidden: true };
  }

  const beforeLen = list.length;
  store.helpdesk_connection_history = list.filter((h: any) => h.id !== id);
  saveFallbackStore(store);

  let deletedInPg = false;
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskConnectionHistoryTable();
      const res = await pool.query(`DELETE FROM helpdesk_connection_history WHERE id = $1`, [id]);
      deletedInPg = (res.rowCount || 0) > 0;
    } catch (e: any) {
      console.warn('[DB] deleteHelpdeskConnectionHistoryFromDb error:', e?.message || e);
    }
  }
  return { deleted: deletedInPg || store.helpdesk_connection_history.length < beforeLen };
}

export async function clearHelpdeskConnectionHistoryFromDb(actorAliases?: string[]): Promise<number> {
  const scopedOwn = actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(actorAliases);
  if (scopedOwn && !actorSet) {
    return 0;
  }
  const store = loadFallbackStore();
  const list: any[] = Array.isArray(store.helpdesk_connection_history) ? store.helpdesk_connection_history : [];
  let fbRemoved = 0;

  if (actorSet) {
    store.helpdesk_connection_history = list.filter((h: any) => {
      const owned = actorSet.has(String(h?.actorName || '').trim().toLowerCase());
      if (owned) fbRemoved++;
      return !owned;
    });
  } else {
    fbRemoved = list.length;
    store.helpdesk_connection_history = [];
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskConnectionHistoryTable();
      if (actorSet) {
        const res = await pool.query(
          `DELETE FROM helpdesk_connection_history WHERE LOWER(COALESCE(data->>'actorName', '')) = ANY($1::text[])`,
          [Array.from(actorSet)]
        );
        return Math.max(fbRemoved, res.rowCount || 0);
      } else {
        const res = await pool.query(`DELETE FROM helpdesk_connection_history`);
        return Math.max(fbRemoved, res.rowCount || 0);
      }
    } catch (e: any) {
      console.warn('[DB] clearHelpdeskConnectionHistoryFromDb error:', e?.message || e);
    }
  }
  return fbRemoved;
}

// ============================================================================
// HelpDesk Target User Check History (PostgreSQL + Fallback Store, Zero Passwords!)
// ============================================================================

async function ensureHelpdeskUserHistoryTable(): Promise<void> {
  if (!isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS helpdesk_user_history (
      id VARCHAR(128) PRIMARY KEY,
      data JSONB NOT NULL,
      checked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(
    "CREATE INDEX IF NOT EXISTS idx_helpdesk_user_history_ts ON helpdesk_user_history(checked_at DESC)"
  );
}

export async function addHelpdeskUserHistoryInDb(
  entry: Omit<HelpdeskUserHistoryRecord, 'id' | 'checkedAt'> & {
    id?: string;
    checkedAt?: string;
  }
): Promise<HelpdeskUserHistoryRecord> {
  const rec: HelpdeskUserHistoryRecord = {
    id: entry.id || `hduhist_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    queryTarget: String(entry.queryTarget || '').trim(),
    samAccountName: String(entry.samAccountName || '').trim(),
    displayName: String(entry.displayName || '').trim(),
    department: String(entry.department || '').trim(),
    jobTitle: String(entry.jobTitle || '').trim(),
    primaryEmail: String(entry.primaryEmail || '').trim(),
    domainName: String(entry.domainName || '').trim(),
    domainController: String(entry.domainController || '').trim(),
    methodUsed:
      entry.methodUsed === 'ldaps' || entry.methodUsed === 'ldap' || entry.methodUsed === 'winrm_adsi'
        ? entry.methodUsed
        : 'unknown',
    portUsed: Number(entry.portUsed || 0),
    accountEnabled: typeof entry.accountEnabled === 'boolean' ? entry.accountEnabled : null,
    accountLocked: typeof entry.accountLocked === 'boolean' ? entry.accountLocked : null,
    passwordExpired: typeof entry.passwordExpired === 'boolean' ? entry.passwordExpired : null,
    mailboxUsedBytes:
      typeof entry.mailboxUsedBytes === 'number' && Number.isFinite(entry.mailboxUsedBytes)
        ? entry.mailboxUsedBytes
        : null,
    mailboxQuotaBytes:
      typeof entry.mailboxQuotaBytes === 'number' && Number.isFinite(entry.mailboxQuotaBytes)
        ? entry.mailboxQuotaBytes
        : null,
    mailboxUsedPercent:
      typeof entry.mailboxUsedPercent === 'number' && Number.isFinite(entry.mailboxUsedPercent)
        ? entry.mailboxUsedPercent
        : null,
    status: entry.status === 'failed' ? 'failed' : 'success',
    errorMessage: entry.errorMessage ? String(entry.errorMessage).slice(0, 300) : '',
    actionType: entry.actionType === 'unlock' ? 'unlock' : 'inspect',
    actorName: String(entry.actorName || '').trim(),
    actorRole: String(entry.actorRole || '').trim(),
    checkedAt: entry.checkedAt || new Date().toISOString(),
  };

  const store = loadFallbackStore();
  if (!Array.isArray(store.helpdesk_user_history)) {
    store.helpdesk_user_history = [];
  }
  store.helpdesk_user_history.unshift(rec);
  if (store.helpdesk_user_history.length > 2000) {
    store.helpdesk_user_history = store.helpdesk_user_history.slice(0, 2000);
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskUserHistoryTable();
      await pool.query(
        `INSERT INTO helpdesk_user_history (id, data, checked_at)
         VALUES ($1, $2::jsonb, $3::timestamptz)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, checked_at = EXCLUDED.checked_at`,
        [rec.id, JSON.stringify(rec), rec.checkedAt]
      );
    } catch (e: any) {
      console.warn('[DB] addHelpdeskUserHistoryInDb error:', e?.message || e);
    }
  }
  return rec;
}

export async function updateHelpdeskUserHistoryMailboxInDb(params: {
  historyId: string;
  actorAliases?: string[];
  mailboxUsedBytes: number | null;
  mailboxQuotaBytes: number | null;
  mailboxUsedPercent: number | null;
}): Promise<boolean> {
  const id = String(params.historyId || '').trim();
  if (!id) return false;
  const scopedOwn = params.actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(params.actorAliases);
  if (scopedOwn && !actorSet) return false;

  const applyPatch = (rec: HelpdeskUserHistoryRecord): HelpdeskUserHistoryRecord => ({
    ...rec,
    mailboxUsedBytes:
      typeof params.mailboxUsedBytes === 'number' && Number.isFinite(params.mailboxUsedBytes)
        ? params.mailboxUsedBytes
        : rec.mailboxUsedBytes,
    mailboxQuotaBytes:
      typeof params.mailboxQuotaBytes === 'number' && Number.isFinite(params.mailboxQuotaBytes)
        ? params.mailboxQuotaBytes
        : rec.mailboxQuotaBytes,
    mailboxUsedPercent:
      typeof params.mailboxUsedPercent === 'number' && Number.isFinite(params.mailboxUsedPercent)
        ? params.mailboxUsedPercent
        : rec.mailboxUsedPercent,
  });

  let updated = false;
  const store = loadFallbackStore();
  if (Array.isArray(store.helpdesk_user_history)) {
    const idx = store.helpdesk_user_history.findIndex((h) => h.id === id);
    if (idx >= 0) {
      const target = store.helpdesk_user_history[idx];
      if (!actorSet || actorSet.has(String(target.actorName || '').trim().toLowerCase())) {
        store.helpdesk_user_history[idx] = applyPatch(target);
        saveFallbackStore(store);
        updated = true;
      }
    }
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskUserHistoryTable();
      const chk = await pool.query(`SELECT data, checked_at FROM helpdesk_user_history WHERE id = $1`, [id]);
      if (chk.rows.length > 0) {
        const rec: HelpdeskUserHistoryRecord =
          typeof chk.rows[0].data === 'string' ? JSON.parse(chk.rows[0].data) : chk.rows[0].data;
        if (!actorSet || actorSet.has(String(rec.actorName || '').trim().toLowerCase())) {
          const next = applyPatch(rec);
          await pool.query(
            `UPDATE helpdesk_user_history SET data = $2::jsonb WHERE id = $1`,
            [id, JSON.stringify(next)]
          );
          updated = true;
        }
      }
    } catch (e: any) {
      console.warn('[DB] updateHelpdeskUserHistoryMailboxInDb error:', e?.message || e);
    }
  }

  return updated;
}

export async function queryHelpdeskUserHistoryFromDb(params: {
  search?: string;
  status?: 'all' | 'success' | 'failed';
  actionType?: 'all' | 'inspect' | 'unlock';
  page?: number;
  pageSize?: number;
  actorAliases?: string[];
}): Promise<{
  items: HelpdeskUserHistoryRecord[];
  total: number;
  page: number;
  pageSize: number;
  stats: {
    totalChecks: number;
    uniqueUsers: number;
    successCount: number;
    failedCount: number;
    lockedSeenCount: number;
    lastCheckedAt: string | null;
    lastSamAccountName: string | null;
  };
}> {
  let allRecords: HelpdeskUserHistoryRecord[] = [];
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskUserHistoryTable();
      const res = await pool.query(
        `SELECT data FROM helpdesk_user_history ORDER BY checked_at DESC LIMIT 2000`
      );
      allRecords = res.rows.map((r: any) => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data));
      if (allRecords.length === 0) {
        const fb = loadFallbackStore();
        if (Array.isArray(fb.helpdesk_user_history) && fb.helpdesk_user_history.length > 0) {
          allRecords = fb.helpdesk_user_history;
          for (const item of allRecords.slice(0, 500)) {
            if (item?.id) {
              await pool.query(
                `INSERT INTO helpdesk_user_history (id, data, checked_at)
                 VALUES ($1, $2::jsonb, $3::timestamptz)
                 ON CONFLICT (id) DO NOTHING`,
                [String(item.id), JSON.stringify(item), item.checkedAt || new Date().toISOString()]
              );
            }
          }
        }
      }
    } catch (e: any) {
      console.warn('[DB] queryHelpdeskUserHistoryFromDb fallback:', e?.message || e);
      const fb = loadFallbackStore();
      allRecords = Array.isArray(fb.helpdesk_user_history) ? fb.helpdesk_user_history : [];
    }
  } else {
    const fb = loadFallbackStore();
    allRecords = Array.isArray(fb.helpdesk_user_history) ? fb.helpdesk_user_history : [];
  }

  allRecords = [...allRecords].sort(
    (a, b) => new Date(b.checkedAt || 0).getTime() - new Date(a.checkedAt || 0).getTime()
  );

  // Fail-closed per-operator scoping unless caller explicitly requests unscoped (Super Admin)
  const scopedOwn = params.actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(params.actorAliases);
  if (scopedOwn) {
    allRecords = actorSet
      ? allRecords.filter((r) => actorSet.has(String(r.actorName || '').trim().toLowerCase()))
      : [];
  }

  const uniqueSet = new Set<string>();
  let successCount = 0;
  let failedCount = 0;
  let lockedSeenCount = 0;
  for (const r of allRecords) {
    const key = (r.samAccountName || r.queryTarget || '').toLowerCase();
    if (key) uniqueSet.add(key);
    if (r.status === 'failed') failedCount++;
    else successCount++;
    if (r.accountLocked) lockedSeenCount++;
  }

  const q = String(params.search || '').trim().toLowerCase();
  const statusFilter = params.status || 'all';
  const actionFilter = params.actionType || 'all';

  const filtered = allRecords.filter((r) => {
    if (statusFilter === 'success' && r.status !== 'success') return false;
    if (statusFilter === 'failed' && r.status !== 'failed') return false;
    if (actionFilter !== 'all' && r.actionType !== actionFilter) return false;
    if (!q) return true;
    return (
      String(r.samAccountName || '').toLowerCase().includes(q) ||
      String(r.queryTarget || '').toLowerCase().includes(q) ||
      String(r.displayName || '').toLowerCase().includes(q) ||
      String(r.department || '').toLowerCase().includes(q) ||
      String(r.jobTitle || '').toLowerCase().includes(q) ||
      String(r.primaryEmail || '').toLowerCase().includes(q) ||
      String(r.domainName || '').toLowerCase().includes(q) ||
      String(r.domainController || '').toLowerCase().includes(q) ||
      String(r.actorName || '').toLowerCase().includes(q)
    );
  });

  const pageSize = Math.max(5, Math.min(100, Number(params.pageSize) || 15));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Number(params.page) || 1));
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    stats: {
      totalChecks: allRecords.length,
      uniqueUsers: uniqueSet.size,
      successCount,
      failedCount,
      lockedSeenCount,
      lastCheckedAt: allRecords[0]?.checkedAt || null,
      lastSamAccountName: allRecords[0]?.samAccountName || allRecords[0]?.queryTarget || null,
    },
  };
}

export async function deleteHelpdeskUserHistoryFromDb(
  id: string,
  actorAliases?: string[]
): Promise<{ deleted: boolean; forbidden?: boolean }> {
  const scopedOwn = actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(actorAliases);
  if (scopedOwn && !actorSet) {
    return { deleted: false, forbidden: true };
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool && actorSet) {
    try {
      await ensureHelpdeskUserHistoryTable();
      const chk = await pool.query(`SELECT data FROM helpdesk_user_history WHERE id = $1`, [id]);
      if (chk.rows.length > 0) {
        const rec = typeof chk.rows[0].data === 'string' ? JSON.parse(chk.rows[0].data) : chk.rows[0].data;
        const owner = String(rec?.actorName || '').trim().toLowerCase();
        if (!actorSet.has(owner)) {
          return { deleted: false, forbidden: true };
        }
      }
    } catch {}
  }

  const store = loadFallbackStore();
  const list: any[] = Array.isArray(store.helpdesk_user_history) ? store.helpdesk_user_history : [];
  const fbMatch = list.find((h: any) => h.id === id);
  if (fbMatch && actorSet && !actorSet.has(String(fbMatch.actorName || '').trim().toLowerCase())) {
    return { deleted: false, forbidden: true };
  }

  const beforeLen = list.length;
  store.helpdesk_user_history = list.filter((h: any) => h.id !== id);
  saveFallbackStore(store);

  let deletedInPg = false;
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskUserHistoryTable();
      const res = await pool.query(`DELETE FROM helpdesk_user_history WHERE id = $1`, [id]);
      deletedInPg = (res.rowCount || 0) > 0;
    } catch (e: any) {
      console.warn('[DB] deleteHelpdeskUserHistoryFromDb error:', e?.message || e);
    }
  }
  return { deleted: deletedInPg || store.helpdesk_user_history.length < beforeLen };
}

export async function clearHelpdeskUserHistoryFromDb(actorAliases?: string[]): Promise<number> {
  const scopedOwn = actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(actorAliases);
  if (scopedOwn && !actorSet) {
    return 0;
  }
  const store = loadFallbackStore();
  const list: any[] = Array.isArray(store.helpdesk_user_history) ? store.helpdesk_user_history : [];
  let fbRemoved = 0;

  if (actorSet) {
    store.helpdesk_user_history = list.filter((h: any) => {
      const owned = actorSet.has(String(h?.actorName || '').trim().toLowerCase());
      if (owned) fbRemoved++;
      return !owned;
    });
  } else {
    fbRemoved = list.length;
    store.helpdesk_user_history = [];
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskUserHistoryTable();
      if (actorSet) {
        const res = await pool.query(
          `DELETE FROM helpdesk_user_history WHERE LOWER(COALESCE(data->>'actorName', '')) = ANY($1::text[])`,
          [Array.from(actorSet)]
        );
        return Math.max(fbRemoved, res.rowCount || 0);
      } else {
        const res = await pool.query(`DELETE FROM helpdesk_user_history`);
        return Math.max(fbRemoved, res.rowCount || 0);
      }
    } catch (e: any) {
      console.warn('[DB] clearHelpdeskUserHistoryFromDb error:', e?.message || e);
    }
  }
  return fbRemoved;
}

// ============================================================================
// HelpDesk Target AD Group Check History (PostgreSQL + Fallback Store, Zero Passwords!)
// ============================================================================

async function ensureHelpdeskGroupHistoryTable(): Promise<void> {
  if (!isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS helpdesk_group_history (
      id VARCHAR(128) PRIMARY KEY,
      data JSONB NOT NULL,
      checked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(
    "CREATE INDEX IF NOT EXISTS idx_helpdesk_group_history_ts ON helpdesk_group_history(checked_at DESC)"
  );
}

export async function addHelpdeskGroupHistoryInDb(
  entry: Omit<HelpdeskGroupHistoryRecord, 'id' | 'checkedAt'> & {
    id?: string;
    checkedAt?: string;
  }
): Promise<HelpdeskGroupHistoryRecord> {
  const rec: HelpdeskGroupHistoryRecord = {
    id: entry.id || `hdghist_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    queryTarget: String(entry.queryTarget || '').trim(),
    samAccountName: String(entry.samAccountName || '').trim(),
    cn: String(entry.cn || '').trim(),
    distinguishedName: String(entry.distinguishedName || '').trim(),
    organizationalUnit: String(entry.organizationalUnit || '').trim(),
    groupScope:
      entry.groupScope === 'DomainLocal' ||
      entry.groupScope === 'Global' ||
      entry.groupScope === 'Universal' ||
      entry.groupScope === 'BuiltinLocal'
        ? entry.groupScope
        : 'Unknown',
    groupCategory: entry.groupCategory === 'Distribution' ? 'Distribution' : 'Security',
    domainName: String(entry.domainName || '').trim(),
    domainController: String(entry.domainController || '').trim(),
    methodUsed:
      entry.methodUsed === 'ldaps' || entry.methodUsed === 'ldap' || entry.methodUsed === 'winrm_adsi'
        ? entry.methodUsed
        : 'unknown',
    portUsed: Number(entry.portUsed || 0),
    memberCount: typeof entry.memberCount === 'number' && Number.isFinite(entry.memberCount) ? entry.memberCount : null,
    nestedGroupCount:
      typeof entry.nestedGroupCount === 'number' && Number.isFinite(entry.nestedGroupCount)
        ? entry.nestedGroupCount
        : null,
    parentGroupCount:
      typeof entry.parentGroupCount === 'number' && Number.isFinite(entry.parentGroupCount)
        ? entry.parentGroupCount
        : null,
    isPrivileged: Boolean(entry.isPrivileged),
    adminCount: Boolean(entry.adminCount),
    whenCreated: entry.whenCreated || null,
    creatorDisplay: String(entry.creatorDisplay || '').trim(),
    status: entry.status === 'failed' ? 'failed' : 'success',
    errorMessage: entry.errorMessage ? String(entry.errorMessage).slice(0, 300) : '',
    actionType:
      entry.actionType === 'add_member' || entry.actionType === 'remove_member' ? entry.actionType : 'inspect',
    actionTargetMember: entry.actionTargetMember ? String(entry.actionTargetMember).trim() : '',
    actorName: String(entry.actorName || '').trim(),
    actorRole: String(entry.actorRole || '').trim(),
    checkedAt: entry.checkedAt || new Date().toISOString(),
  };

  const store = loadFallbackStore();
  if (!Array.isArray(store.helpdesk_group_history)) {
    store.helpdesk_group_history = [];
  }
  store.helpdesk_group_history.unshift(rec);
  if (store.helpdesk_group_history.length > 2000) {
    store.helpdesk_group_history = store.helpdesk_group_history.slice(0, 2000);
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskGroupHistoryTable();
      await pool.query(
        `INSERT INTO helpdesk_group_history (id, data, checked_at)
         VALUES ($1, $2::jsonb, $3::timestamptz)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, checked_at = EXCLUDED.checked_at`,
        [rec.id, JSON.stringify(rec), rec.checkedAt]
      );
    } catch (e: any) {
      console.warn('[DB] addHelpdeskGroupHistoryInDb error:', e?.message || e);
    }
  }
  return rec;
}

export async function updateHelpdeskGroupHistoryMetricsInDb(params: {
  historyId: string;
  actorAliases?: string[];
  memberCount?: number | null;
  nestedGroupCount?: number | null;
  parentGroupCount?: number | null;
  creatorDisplay?: string;
}): Promise<boolean> {
  const id = String(params.historyId || '').trim();
  if (!id) return false;
  const scopedOwn = params.actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(params.actorAliases);
  if (scopedOwn && !actorSet) return false;

  const applyPatch = (rec: HelpdeskGroupHistoryRecord): HelpdeskGroupHistoryRecord => ({
    ...rec,
    memberCount:
      typeof params.memberCount === 'number' && Number.isFinite(params.memberCount)
        ? params.memberCount
        : rec.memberCount,
    nestedGroupCount:
      typeof params.nestedGroupCount === 'number' && Number.isFinite(params.nestedGroupCount)
        ? params.nestedGroupCount
        : rec.nestedGroupCount,
    parentGroupCount:
      typeof params.parentGroupCount === 'number' && Number.isFinite(params.parentGroupCount)
        ? params.parentGroupCount
        : rec.parentGroupCount,
    creatorDisplay:
      typeof params.creatorDisplay === 'string' && params.creatorDisplay.trim()
        ? params.creatorDisplay.trim()
        : rec.creatorDisplay,
  });

  let updated = false;
  const store = loadFallbackStore();
  if (Array.isArray(store.helpdesk_group_history)) {
    const idx = store.helpdesk_group_history.findIndex((h) => h.id === id);
    if (idx >= 0) {
      const target = store.helpdesk_group_history[idx];
      if (!actorSet || actorSet.has(String(target.actorName || '').trim().toLowerCase())) {
        store.helpdesk_group_history[idx] = applyPatch(target);
        saveFallbackStore(store);
        updated = true;
      }
    }
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskGroupHistoryTable();
      const chk = await pool.query(`SELECT data FROM helpdesk_group_history WHERE id = $1`, [id]);
      if (chk.rows.length > 0) {
        const rec: HelpdeskGroupHistoryRecord =
          typeof chk.rows[0].data === 'string' ? JSON.parse(chk.rows[0].data) : chk.rows[0].data;
        if (!actorSet || actorSet.has(String(rec.actorName || '').trim().toLowerCase())) {
          const next = applyPatch(rec);
          await pool.query(
            `UPDATE helpdesk_group_history SET data = $2::jsonb WHERE id = $1`,
            [id, JSON.stringify(next)]
          );
          updated = true;
        }
      }
    } catch (e: any) {
      console.warn('[DB] updateHelpdeskGroupHistoryMetricsInDb error:', e?.message || e);
    }
  }

  return updated;
}

export async function queryHelpdeskGroupHistoryFromDb(params: {
  search?: string;
  status?: 'all' | 'success' | 'failed';
  actionType?: 'all' | 'inspect' | 'add_member' | 'remove_member';
  page?: number;
  pageSize?: number;
  actorAliases?: string[];
}): Promise<{
  items: HelpdeskGroupHistoryRecord[];
  total: number;
  page: number;
  pageSize: number;
  stats: {
    totalChecks: number;
    uniqueGroups: number;
    successCount: number;
    failedCount: number;
    privilegedSeenCount: number;
    lastCheckedAt: string | null;
    lastGroupName: string | null;
  };
}> {
  let allRecords: HelpdeskGroupHistoryRecord[] = [];
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskGroupHistoryTable();
      const res = await pool.query(
        `SELECT data FROM helpdesk_group_history ORDER BY checked_at DESC LIMIT 2000`
      );
      allRecords = res.rows.map((r: any) => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data));
      if (allRecords.length === 0) {
        const fb = loadFallbackStore();
        if (Array.isArray(fb.helpdesk_group_history) && fb.helpdesk_group_history.length > 0) {
          allRecords = fb.helpdesk_group_history;
          for (const item of allRecords.slice(0, 500)) {
            if (item?.id) {
              await pool.query(
                `INSERT INTO helpdesk_group_history (id, data, checked_at)
                 VALUES ($1, $2::jsonb, $3::timestamptz)
                 ON CONFLICT (id) DO NOTHING`,
                [String(item.id), JSON.stringify(item), item.checkedAt || new Date().toISOString()]
              );
            }
          }
        }
      }
    } catch (e: any) {
      console.warn('[DB] queryHelpdeskGroupHistoryFromDb fallback:', e?.message || e);
      const fb = loadFallbackStore();
      allRecords = Array.isArray(fb.helpdesk_group_history) ? fb.helpdesk_group_history : [];
    }
  } else {
    const fb = loadFallbackStore();
    allRecords = Array.isArray(fb.helpdesk_group_history) ? fb.helpdesk_group_history : [];
  }

  allRecords = [...allRecords].sort(
    (a, b) => new Date(b.checkedAt || 0).getTime() - new Date(a.checkedAt || 0).getTime()
  );

  const scopedOwn = params.actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(params.actorAliases);
  if (scopedOwn) {
    allRecords = actorSet
      ? allRecords.filter((r) => actorSet.has(String(r.actorName || '').trim().toLowerCase()))
      : [];
  }

  const uniqueSet = new Set<string>();
  let successCount = 0;
  let failedCount = 0;
  let privilegedSeenCount = 0;
  for (const r of allRecords) {
    const key = (r.samAccountName || r.cn || r.queryTarget || '').toLowerCase();
    if (key) uniqueSet.add(key);
    if (r.status === 'failed') failedCount++;
    else successCount++;
    if (r.isPrivileged) privilegedSeenCount++;
  }

  const q = String(params.search || '').trim().toLowerCase();
  const statusFilter = params.status || 'all';
  const actionFilter = params.actionType || 'all';

  const filtered = allRecords.filter((r) => {
    if (statusFilter === 'success' && r.status !== 'success') return false;
    if (statusFilter === 'failed' && r.status !== 'failed') return false;
    if (actionFilter !== 'all' && r.actionType !== actionFilter) return false;
    if (!q) return true;
    return (
      String(r.samAccountName || '').toLowerCase().includes(q) ||
      String(r.cn || '').toLowerCase().includes(q) ||
      String(r.queryTarget || '').toLowerCase().includes(q) ||
      String(r.organizationalUnit || '').toLowerCase().includes(q) ||
      String(r.creatorDisplay || '').toLowerCase().includes(q) ||
      String(r.domainName || '').toLowerCase().includes(q) ||
      String(r.domainController || '').toLowerCase().includes(q) ||
      String(r.actorName || '').toLowerCase().includes(q)
    );
  });

  const pageSize = Math.max(5, Math.min(100, Number(params.pageSize) || 15));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Number(params.page) || 1));
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    stats: {
      totalChecks: allRecords.length,
      uniqueGroups: uniqueSet.size,
      successCount,
      failedCount,
      privilegedSeenCount,
      lastCheckedAt: allRecords[0]?.checkedAt || null,
      lastGroupName: allRecords[0]?.samAccountName || allRecords[0]?.cn || allRecords[0]?.queryTarget || null,
    },
  };
}

export async function deleteHelpdeskGroupHistoryFromDb(
  id: string,
  actorAliases?: string[]
): Promise<{ deleted: boolean; forbidden?: boolean }> {
  const scopedOwn = actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(actorAliases);
  if (scopedOwn && !actorSet) {
    return { deleted: false, forbidden: true };
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool && actorSet) {
    try {
      await ensureHelpdeskGroupHistoryTable();
      const chk = await pool.query(`SELECT data FROM helpdesk_group_history WHERE id = $1`, [id]);
      if (chk.rows.length > 0) {
        const rec = typeof chk.rows[0].data === 'string' ? JSON.parse(chk.rows[0].data) : chk.rows[0].data;
        const owner = String(rec?.actorName || '').trim().toLowerCase();
        if (!actorSet.has(owner)) {
          return { deleted: false, forbidden: true };
        }
      }
    } catch {}
  }

  const store = loadFallbackStore();
  const list: any[] = Array.isArray(store.helpdesk_group_history) ? store.helpdesk_group_history : [];
  const fbMatch = list.find((h: any) => h.id === id);
  if (fbMatch && actorSet && !actorSet.has(String(fbMatch.actorName || '').trim().toLowerCase())) {
    return { deleted: false, forbidden: true };
  }

  const beforeLen = list.length;
  store.helpdesk_group_history = list.filter((h: any) => h.id !== id);
  saveFallbackStore(store);

  let deletedInPg = false;
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskGroupHistoryTable();
      const res = await pool.query(`DELETE FROM helpdesk_group_history WHERE id = $1`, [id]);
      deletedInPg = (res.rowCount || 0) > 0;
    } catch (e: any) {
      console.warn('[DB] deleteHelpdeskGroupHistoryFromDb error:', e?.message || e);
    }
  }
  return { deleted: deletedInPg || store.helpdesk_group_history.length < beforeLen };
}

export async function clearHelpdeskGroupHistoryFromDb(actorAliases?: string[]): Promise<number> {
  const scopedOwn = actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(actorAliases);
  if (scopedOwn && !actorSet) {
    return 0;
  }
  const store = loadFallbackStore();
  const list: any[] = Array.isArray(store.helpdesk_group_history) ? store.helpdesk_group_history : [];
  let fbRemoved = 0;

  if (actorSet) {
    store.helpdesk_group_history = list.filter((h: any) => {
      const owned = actorSet.has(String(h?.actorName || '').trim().toLowerCase());
      if (owned) fbRemoved++;
      return !owned;
    });
  } else {
    fbRemoved = list.length;
    store.helpdesk_group_history = [];
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskGroupHistoryTable();
      if (actorSet) {
        const res = await pool.query(
          `DELETE FROM helpdesk_group_history WHERE LOWER(COALESCE(data->>'actorName', '')) = ANY($1::text[])`,
          [Array.from(actorSet)]
        );
        return Math.max(fbRemoved, res.rowCount || 0);
      } else {
        const res = await pool.query(`DELETE FROM helpdesk_group_history`);
        return Math.max(fbRemoved, res.rowCount || 0);
      }
    } catch (e: any) {
      console.warn('[DB] clearHelpdeskGroupHistoryFromDb error:', e?.message || e);
    }
  }
  return fbRemoved;
}

// ============================================================================
// HelpDesk Connection Exceptions / Blocklist (PostgreSQL Authoritative + Fallback)
// ============================================================================

async function ensureHelpdeskExceptionsTable(): Promise<void> {
  if (!isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS helpdesk_exceptions (
      id VARCHAR(128) PRIMARY KEY,
      data JSONB NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(
    "CREATE INDEX IF NOT EXISTS idx_helpdesk_exceptions_updated ON helpdesk_exceptions(updated_at DESC)"
  );
}

function normalizeHelpdeskExceptionRecord(raw: any): HelpdeskExceptionRecord {
  const validTypes: HelpdeskExceptionRuleType[] = ['ip', 'local_user', 'ad_user', 'ad_group'];
  const ruleType: HelpdeskExceptionRuleType = validTypes.includes(raw?.ruleType) ? raw.ruleType : 'ip';
  const nowIso = new Date().toISOString();
  return {
    id: String(raw?.id || `hdexc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`),
    ruleType,
    targetValue: String(raw?.targetValue || '').trim(),
    domainName: raw?.domainName ? String(raw.domainName).trim() : '',
    description: raw?.description ? String(raw.description).trim() : '',
    enabled: raw?.enabled !== false,
    createdBy: String(raw?.createdBy || 'Administrator').trim(),
    createdByRole: raw?.createdByRole ? String(raw.createdByRole).trim() : 'Administrator',
    createdAt: raw?.createdAt || nowIso,
    updatedAt: raw?.updatedAt || nowIso,
  };
}

export async function listHelpdeskExceptionsFromDb(): Promise<HelpdeskExceptionRecord[]> {
  let items: HelpdeskExceptionRecord[] = [];
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskExceptionsTable();
      const res = await pool.query(
        `SELECT data FROM helpdesk_exceptions ORDER BY updated_at DESC, created_at DESC LIMIT 2000`
      );
      items = res.rows.map((r: any) =>
        normalizeHelpdeskExceptionRecord(typeof r.data === 'string' ? JSON.parse(r.data) : r.data)
      );
      if (items.length === 0) {
        const fb = loadFallbackStore();
        if (Array.isArray(fb.helpdesk_exceptions) && fb.helpdesk_exceptions.length > 0) {
          items = fb.helpdesk_exceptions.map(normalizeHelpdeskExceptionRecord);
          for (const rec of items) {
            await pool.query(
              `INSERT INTO helpdesk_exceptions (id, data, created_at, updated_at)
               VALUES ($1, $2::jsonb, $3::timestamptz, $4::timestamptz)
               ON CONFLICT (id) DO NOTHING`,
              [rec.id, JSON.stringify(rec), rec.createdAt, rec.updatedAt]
            );
          }
        }
      }
    } catch (e: any) {
      console.warn('[DB] listHelpdeskExceptionsFromDb fallback:', e?.message || e);
      const fb = loadFallbackStore();
      items = Array.isArray(fb.helpdesk_exceptions)
        ? fb.helpdesk_exceptions.map(normalizeHelpdeskExceptionRecord)
        : [];
    }
  } else {
    const fb = loadFallbackStore();
    items = Array.isArray(fb.helpdesk_exceptions)
      ? fb.helpdesk_exceptions.map(normalizeHelpdeskExceptionRecord)
      : [];
  }

  return [...items].sort(
    (a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime()
  );
}

export async function createHelpdeskExceptionInDb(input: {
  ruleType: HelpdeskExceptionRuleType;
  targetValue: string;
  domainName?: string;
  description?: string;
  enabled?: boolean;
  createdBy: string;
  createdByRole?: string;
}): Promise<HelpdeskExceptionRecord> {
  const existing = await listHelpdeskExceptionsFromDb();
  const normTarget = String(input.targetValue || '').trim().toLowerCase();
  const normDomain = String(input.domainName || '').trim().toLowerCase();
  const dup = existing.find(
    (r) =>
      r.ruleType === input.ruleType &&
      r.targetValue.trim().toLowerCase() === normTarget &&
      String(r.domainName || '').trim().toLowerCase() === normDomain
  );
  if (dup) {
    throw new Error('An identical HelpDesk exception rule already exists.');
  }

  const nowIso = new Date().toISOString();
  const rec = normalizeHelpdeskExceptionRecord({
    id: `hdexc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    ruleType: input.ruleType,
    targetValue: String(input.targetValue || '').trim(),
    domainName: input.domainName ? String(input.domainName).trim() : '',
    description: input.description ? String(input.description).trim() : '',
    enabled: input.enabled !== false,
    createdBy: input.createdBy,
    createdByRole: input.createdByRole || 'Administrator',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const store = loadFallbackStore();
  if (!Array.isArray(store.helpdesk_exceptions)) store.helpdesk_exceptions = [];
  store.helpdesk_exceptions.unshift(rec);
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskExceptionsTable();
      await pool.query(
        `INSERT INTO helpdesk_exceptions (id, data, created_at, updated_at)
         VALUES ($1, $2::jsonb, $3::timestamptz, $4::timestamptz)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
        [rec.id, JSON.stringify(rec), rec.createdAt, rec.updatedAt]
      );
    } catch (e: any) {
      console.warn('[DB] createHelpdeskExceptionInDb error:', e?.message || e);
    }
  }
  return rec;
}

export async function updateHelpdeskExceptionInDb(
  id: string,
  patch: Partial<Pick<HelpdeskExceptionRecord, 'ruleType' | 'targetValue' | 'domainName' | 'description' | 'enabled'>>
): Promise<HelpdeskExceptionRecord | null> {
  const existing = await listHelpdeskExceptionsFromDb();
  const current = existing.find((r) => r.id === id);
  if (!current) return null;

  const updated = normalizeHelpdeskExceptionRecord({
    ...current,
    ...(patch.ruleType !== undefined ? { ruleType: patch.ruleType } : {}),
    ...(patch.targetValue !== undefined ? { targetValue: String(patch.targetValue).trim() } : {}),
    ...(patch.domainName !== undefined ? { domainName: String(patch.domainName || '').trim() } : {}),
    ...(patch.description !== undefined ? { description: String(patch.description || '').trim() } : {}),
    ...(patch.enabled !== undefined ? { enabled: Boolean(patch.enabled) } : {}),
    updatedAt: new Date().toISOString(),
  });

  const normTarget = updated.targetValue.toLowerCase();
  const normDomain = String(updated.domainName || '').toLowerCase();
  const dup = existing.find(
    (r) =>
      r.id !== id &&
      r.ruleType === updated.ruleType &&
      r.targetValue.trim().toLowerCase() === normTarget &&
      String(r.domainName || '').trim().toLowerCase() === normDomain
  );
  if (dup) {
    throw new Error('Another HelpDesk exception rule with the same type, target, and domain already exists.');
  }

  const store = loadFallbackStore();
  if (!Array.isArray(store.helpdesk_exceptions)) store.helpdesk_exceptions = [];
  const idx = store.helpdesk_exceptions.findIndex((r: any) => r?.id === id);
  if (idx !== -1) store.helpdesk_exceptions[idx] = updated;
  else store.helpdesk_exceptions.unshift(updated);
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskExceptionsTable();
      await pool.query(
        `INSERT INTO helpdesk_exceptions (id, data, created_at, updated_at)
         VALUES ($1, $2::jsonb, $3::timestamptz, $4::timestamptz)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at`,
        [updated.id, JSON.stringify(updated), updated.createdAt, updated.updatedAt]
      );
    } catch (e: any) {
      console.warn('[DB] updateHelpdeskExceptionInDb error:', e?.message || e);
    }
  }
  return updated;
}

export async function deleteHelpdeskExceptionInDb(id: string): Promise<boolean> {
  const store = loadFallbackStore();
  const beforeLen = Array.isArray(store.helpdesk_exceptions) ? store.helpdesk_exceptions.length : 0;
  store.helpdesk_exceptions = (store.helpdesk_exceptions || []).filter((r: any) => r?.id !== id);
  saveFallbackStore(store);

  await ensurePostgresConnection();
  let deletedInPg = false;
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskExceptionsTable();
      const res = await pool.query(`DELETE FROM helpdesk_exceptions WHERE id = $1`, [id]);
      deletedInPg = (res.rowCount || 0) > 0;
    } catch (e: any) {
      console.warn('[DB] deleteHelpdeskExceptionInDb error:', e?.message || e);
    }
  }
  return deletedInPg || store.helpdesk_exceptions.length < beforeLen;
}

// ============================================================================
// HelpDesk Physical Switch Port & Path Locator History (Zero Passwords!)
// ============================================================================

async function ensureHelpdeskSwitchLocatorHistoryTable(): Promise<void> {
  if (!isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS helpdesk_switch_locator_history (
      id VARCHAR(128) PRIMARY KEY,
      data JSONB NOT NULL,
      checked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(
    "CREATE INDEX IF NOT EXISTS idx_helpdesk_switch_locator_history_ts ON helpdesk_switch_locator_history(checked_at DESC)"
  );
}

export async function addHelpdeskSwitchLocatorHistoryInDb(
  entry: Omit<HelpdeskSwitchLocatorHistoryRecord, 'id' | 'checkedAt'> & {
    id?: string;
    checkedAt?: string;
  }
): Promise<HelpdeskSwitchLocatorHistoryRecord> {
  const rec: HelpdeskSwitchLocatorHistoryRecord = {
    id: entry.id || `hdswloc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    targetQuery: String(entry.targetQuery || '').trim(),
    queryType: entry.queryType === 'mac' ? 'mac' : 'ipv4',
    resolvedIp: String(entry.resolvedIp || '').trim(),
    resolvedMac: String(entry.resolvedMac || '').trim(),
    endpointHostname: String(entry.endpointHostname || '').trim(),
    macSource:
      entry.macSource === 'endpoint_live' ||
      entry.macSource === 'client_cached' ||
      entry.macSource === 'direct_mac'
        ? entry.macSource
        : 'switch_arp_fallback',
    vendorName: String(entry.vendorName || '').trim(),
    matchedSwitchId: String(entry.matchedSwitchId || '').trim(),
    matchedSwitchName: String(entry.matchedSwitchName || '').trim(),
    matchedSwitchIp: String(entry.matchedSwitchIp || '').trim(),
    matchedPort: String(entry.matchedPort || '').trim(),
    vlan: String(entry.vlan || '').trim(),
    reasonCode: String(entry.reasonCode || '').trim(),
    traceStrategyUsed: entry.traceStrategyUsed === 'full_parallel' ? 'full_parallel' : 'fast_hop',
    switchesScannedCount: Number(entry.switchesScannedCount || 0),
    switchesActiveCount: Number(entry.switchesActiveCount || 0),
    durationMs: Number(entry.durationMs || 0),
    status:
      entry.status === 'failed'
        ? 'failed'
        : entry.status === 'not_found'
        ? 'not_found'
        : 'success',
    errorMessage: entry.errorMessage ? String(entry.errorMessage).slice(0, 300) : '',
    actorName: String(entry.actorName || '').trim(),
    actorRole: String(entry.actorRole || '').trim(),
    checkedAt: entry.checkedAt || new Date().toISOString(),
  };

  const store = loadFallbackStore();
  if (!Array.isArray(store.helpdesk_switch_locator_history)) {
    store.helpdesk_switch_locator_history = [];
  }
  store.helpdesk_switch_locator_history.unshift(rec);
  if (store.helpdesk_switch_locator_history.length > 2000) {
    store.helpdesk_switch_locator_history = store.helpdesk_switch_locator_history.slice(0, 2000);
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskSwitchLocatorHistoryTable();
      await pool.query(
        `INSERT INTO helpdesk_switch_locator_history (id, data, checked_at)
         VALUES ($1, $2::jsonb, $3::timestamptz)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, checked_at = EXCLUDED.checked_at`,
        [rec.id, JSON.stringify(rec), rec.checkedAt]
      );
    } catch (e: any) {
      console.warn('[DB] addHelpdeskSwitchLocatorHistoryInDb error:', e?.message || e);
    }
  }
  return rec;
}

export async function queryHelpdeskSwitchLocatorHistoryFromDb(params: {
  search?: string;
  status?: 'all' | 'success' | 'not_found' | 'failed';
  queryType?: 'all' | 'ipv4' | 'mac';
  page?: number;
  pageSize?: number;
  actorAliases?: string[];
}): Promise<{
  items: HelpdeskSwitchLocatorHistoryRecord[];
  total: number;
  page: number;
  pageSize: number;
  stats: {
    totalLookups: number;
    uniqueTargets: number;
    foundCount: number;
    notFoundCount: number;
    failedCount: number;
    lastCheckedAt: string | null;
    lastTargetQuery: string | null;
  };
}> {
  let allRecords: HelpdeskSwitchLocatorHistoryRecord[] = [];
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskSwitchLocatorHistoryTable();
      const res = await pool.query(
        `SELECT data FROM helpdesk_switch_locator_history ORDER BY checked_at DESC LIMIT 2000`
      );
      allRecords = res.rows.map((r: any) => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data));
      if (allRecords.length === 0) {
        const fb = loadFallbackStore();
        if (
          Array.isArray(fb.helpdesk_switch_locator_history) &&
          fb.helpdesk_switch_locator_history.length > 0
        ) {
          allRecords = fb.helpdesk_switch_locator_history;
          for (const item of allRecords.slice(0, 500)) {
            if (item?.id) {
              await pool.query(
                `INSERT INTO helpdesk_switch_locator_history (id, data, checked_at)
                 VALUES ($1, $2::jsonb, $3::timestamptz)
                 ON CONFLICT (id) DO NOTHING`,
                [String(item.id), JSON.stringify(item), item.checkedAt || new Date().toISOString()]
              );
            }
          }
        }
      }
    } catch (e: any) {
      console.warn('[DB] queryHelpdeskSwitchLocatorHistoryFromDb fallback:', e?.message || e);
      const fb = loadFallbackStore();
      allRecords = Array.isArray(fb.helpdesk_switch_locator_history)
        ? fb.helpdesk_switch_locator_history
        : [];
    }
  } else {
    const fb = loadFallbackStore();
    allRecords = Array.isArray(fb.helpdesk_switch_locator_history)
      ? fb.helpdesk_switch_locator_history
      : [];
  }

  allRecords = [...allRecords].sort(
    (a, b) => new Date(b.checkedAt || 0).getTime() - new Date(a.checkedAt || 0).getTime()
  );

  const scopedOwn = params.actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(params.actorAliases);
  if (scopedOwn) {
    allRecords = actorSet
      ? allRecords.filter((r) => actorSet.has(String(r.actorName || '').trim().toLowerCase()))
      : [];
  }

  const uniqueTargets = new Set<string>();
  let foundCount = 0;
  let notFoundCount = 0;
  let failedCount = 0;
  for (const r of allRecords) {
    const k = (r.resolvedMac || r.resolvedIp || r.targetQuery || '').toLowerCase();
    if (k) uniqueTargets.add(k);
    if (r.status === 'failed') failedCount++;
    else if (r.status === 'not_found') notFoundCount++;
    else foundCount++;
  }

  const q = String(params.search || '').trim().toLowerCase();
  const statusFilter = params.status || 'all';
  const typeFilter = params.queryType || 'all';

  const filtered = allRecords.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (typeFilter !== 'all' && r.queryType !== typeFilter) return false;
    if (!q) return true;
    return (
      String(r.targetQuery || '').toLowerCase().includes(q) ||
      String(r.resolvedIp || '').toLowerCase().includes(q) ||
      String(r.resolvedMac || '').toLowerCase().includes(q) ||
      String(r.endpointHostname || '').toLowerCase().includes(q) ||
      String(r.matchedSwitchName || '').toLowerCase().includes(q) ||
      String(r.matchedSwitchIp || '').toLowerCase().includes(q) ||
      String(r.matchedPort || '').toLowerCase().includes(q) ||
      String(r.vlan || '').toLowerCase().includes(q) ||
      String(r.vendorName || '').toLowerCase().includes(q) ||
      String(r.actorName || '').toLowerCase().includes(q)
    );
  });

  const pageSize = Math.max(5, Math.min(100, Number(params.pageSize) || 15));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Number(params.page) || 1));
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    stats: {
      totalLookups: allRecords.length,
      uniqueTargets: uniqueTargets.size,
      foundCount,
      notFoundCount,
      failedCount,
      lastCheckedAt: allRecords[0]?.checkedAt || null,
      lastTargetQuery: allRecords[0]?.targetQuery || null,
    },
  };
}

export async function deleteHelpdeskSwitchLocatorHistoryFromDb(
  id: string,
  actorAliases?: string[]
): Promise<{ deleted: boolean; forbidden?: boolean }> {
  const scopedOwn = actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(actorAliases);
  if (scopedOwn && !actorSet) {
    return { deleted: false, forbidden: true };
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool && actorSet) {
    try {
      await ensureHelpdeskSwitchLocatorHistoryTable();
      const chk = await pool.query(
        `SELECT data FROM helpdesk_switch_locator_history WHERE id = $1`,
        [id]
      );
      if (chk.rows.length > 0) {
        const rec =
          typeof chk.rows[0].data === 'string' ? JSON.parse(chk.rows[0].data) : chk.rows[0].data;
        const owner = String(rec?.actorName || '').trim().toLowerCase();
        if (!actorSet.has(owner)) {
          return { deleted: false, forbidden: true };
        }
      }
    } catch {}
  }

  const store = loadFallbackStore();
  const list: any[] = Array.isArray(store.helpdesk_switch_locator_history)
    ? store.helpdesk_switch_locator_history
    : [];
  const fbMatch = list.find((h: any) => h.id === id);
  if (
    fbMatch &&
    actorSet &&
    !actorSet.has(String(fbMatch.actorName || '').trim().toLowerCase())
  ) {
    return { deleted: false, forbidden: true };
  }

  const beforeLen = list.length;
  store.helpdesk_switch_locator_history = list.filter((h: any) => h.id !== id);
  saveFallbackStore(store);

  let deletedInPg = false;
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskSwitchLocatorHistoryTable();
      const res = await pool.query(`DELETE FROM helpdesk_switch_locator_history WHERE id = $1`, [id]);
      deletedInPg = (res.rowCount || 0) > 0;
    } catch (e: any) {
      console.warn('[DB] deleteHelpdeskSwitchLocatorHistoryFromDb error:', e?.message || e);
    }
  }
  return { deleted: deletedInPg || store.helpdesk_switch_locator_history.length < beforeLen };
}

export async function clearHelpdeskSwitchLocatorHistoryFromDb(
  actorAliases?: string[]
): Promise<number> {
  const scopedOwn = actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(actorAliases);
  if (scopedOwn && !actorSet) {
    return 0;
  }
  const store = loadFallbackStore();
  const list: any[] = Array.isArray(store.helpdesk_switch_locator_history)
    ? store.helpdesk_switch_locator_history
    : [];
  let fbRemoved = 0;

  if (actorSet) {
    store.helpdesk_switch_locator_history = list.filter((h: any) => {
      const owned = actorSet.has(String(h?.actorName || '').trim().toLowerCase());
      if (owned) fbRemoved++;
      return !owned;
    });
  } else {
    fbRemoved = list.length;
    store.helpdesk_switch_locator_history = [];
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskSwitchLocatorHistoryTable();
      if (actorSet) {
        const res = await pool.query(
          `DELETE FROM helpdesk_switch_locator_history WHERE LOWER(COALESCE(data->>'actorName', '')) = ANY($1::text[])`,
          [Array.from(actorSet)]
        );
        return Math.max(fbRemoved, res.rowCount || 0);
      } else {
        const res = await pool.query(`DELETE FROM helpdesk_switch_locator_history`);
        return Math.max(fbRemoved, res.rowCount || 0);
      }
    } catch (e: any) {
      console.warn('[DB] clearHelpdeskSwitchLocatorHistoryFromDb error:', e?.message || e);
    }
  }
  return fbRemoved;
}

// ============================================================================
// HelpDesk FortiGate Inspection History (PostgreSQL + FallbackStore)
// ============================================================================

async function ensureHelpdeskFortigateHistoryTable(): Promise<void> {
  if (!isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS helpdesk_fortigate_history (
      id VARCHAR(128) PRIMARY KEY,
      data JSONB NOT NULL,
      checked_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(
    "CREATE INDEX IF NOT EXISTS idx_helpdesk_fortigate_history_ts ON helpdesk_fortigate_history(checked_at DESC)"
  );
}

export async function addHelpdeskFortigateHistoryInDb(
  entry: Omit<HelpdeskFortigateHistoryRecord, 'id' | 'checkedAt'> & {
    id?: string;
    checkedAt?: string;
  }
): Promise<HelpdeskFortigateHistoryRecord> {
  const rec: HelpdeskFortigateHistoryRecord = {
    id: entry.id || `hdfgt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    connectorId: String(entry.connectorId || '').trim(),
    connectorName: String(entry.connectorName || '').trim(),
    fortigateHost: String(entry.fortigateHost || '').trim(),
    vdom: String(entry.vdom || '').trim(),
    targetIp: String(entry.targetIp || '').trim(),
    targetUsername: String(entry.targetUsername || '').trim(),
    resolvedIp: String(entry.resolvedIp || '').trim(),
    resolvedUsername: String(entry.resolvedUsername || '').trim(),
    deviceHostname: String(entry.deviceHostname || '').trim(),
    deviceMac: String(entry.deviceMac || '').trim(),
    deviceOs: String(entry.deviceOs || '').trim(),
    isAuthenticated: Boolean(entry.isAuthenticated),
    authMethod: String(entry.authMethod || '').trim(),
    vpnActive: Boolean(entry.vpnActive),
    vpnType: String(entry.vpnType || '').trim(),
    vpnTunnelIp: String(entry.vpnTunnelIp || '').trim(),
    activeSessionCount: Number(entry.activeSessionCount || 0),
    matchedPolicyCount: Number(entry.matchedPolicyCount || 0),
    totalTxBytes: Number(entry.totalTxBytes || 0),
    totalRxBytes: Number(entry.totalRxBytes || 0),
    internalPathsCount: Number(entry.internalPathsCount || 0),
    durationMs: Number(entry.durationMs || 0),
    status:
      entry.status === 'failed'
        ? 'failed'
        : entry.status === 'not_found'
        ? 'not_found'
        : 'success',
    errorMessage: entry.errorMessage ? String(entry.errorMessage).slice(0, 300) : '',
    actorName: String(entry.actorName || '').trim(),
    actorRole: String(entry.actorRole || '').trim(),
    checkedAt: entry.checkedAt || new Date().toISOString(),
  };

  const store = loadFallbackStore();
  if (!Array.isArray(store.helpdesk_fortigate_history)) {
    store.helpdesk_fortigate_history = [];
  }
  store.helpdesk_fortigate_history.unshift(rec);
  if (store.helpdesk_fortigate_history.length > 2000) {
    store.helpdesk_fortigate_history = store.helpdesk_fortigate_history.slice(0, 2000);
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskFortigateHistoryTable();
      await pool.query(
        `INSERT INTO helpdesk_fortigate_history (id, data, checked_at)
         VALUES ($1, $2::jsonb, $3::timestamptz)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, checked_at = EXCLUDED.checked_at`,
        [rec.id, JSON.stringify(rec), rec.checkedAt]
      );
    } catch (e: any) {
      console.warn('[DB] addHelpdeskFortigateHistoryInDb error:', e?.message || e);
    }
  }
  return rec;
}

export async function queryHelpdeskFortigateHistoryFromDb(params: {
  search?: string;
  status?: 'all' | 'success' | 'not_found' | 'failed';
  page?: number;
  pageSize?: number;
  actorAliases?: string[];
}): Promise<{
  items: HelpdeskFortigateHistoryRecord[];
  total: number;
  page: number;
  pageSize: number;
  stats: {
    totalInspections: number;
    uniqueTargets: number;
    authenticatedCount: number;
    vpnActiveCount: number;
    failedCount: number;
    lastCheckedAt: string | null;
  };
}> {
  let allRecords: HelpdeskFortigateHistoryRecord[] = [];
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskFortigateHistoryTable();
      const res = await pool.query(
        `SELECT data FROM helpdesk_fortigate_history ORDER BY checked_at DESC LIMIT 2000`
      );
      allRecords = res.rows.map((r: any) => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data));
      if (allRecords.length === 0) {
        const fb = loadFallbackStore();
        if (
          Array.isArray(fb.helpdesk_fortigate_history) &&
          fb.helpdesk_fortigate_history.length > 0
        ) {
          allRecords = fb.helpdesk_fortigate_history;
          for (const item of allRecords.slice(0, 500)) {
            if (item?.id) {
              await pool.query(
                `INSERT INTO helpdesk_fortigate_history (id, data, checked_at)
                 VALUES ($1, $2::jsonb, $3::timestamptz)
                 ON CONFLICT (id) DO NOTHING`,
                [String(item.id), JSON.stringify(item), item.checkedAt || new Date().toISOString()]
              );
            }
          }
        }
      }
    } catch (e: any) {
      console.warn('[DB] queryHelpdeskFortigateHistoryFromDb fallback:', e?.message || e);
      const fb = loadFallbackStore();
      allRecords = Array.isArray(fb.helpdesk_fortigate_history)
        ? fb.helpdesk_fortigate_history
        : [];
    }
  } else {
    const fb = loadFallbackStore();
    allRecords = Array.isArray(fb.helpdesk_fortigate_history)
      ? fb.helpdesk_fortigate_history
      : [];
  }

  allRecords = [...allRecords].sort(
    (a, b) => new Date(b.checkedAt || 0).getTime() - new Date(a.checkedAt || 0).getTime()
  );

  const scopedOwn = params.actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(params.actorAliases);
  if (scopedOwn) {
    allRecords = actorSet
      ? allRecords.filter((r) => actorSet.has(String(r.actorName || '').trim().toLowerCase()))
      : [];
  }

  const uniqueTargets = new Set<string>();
  let authenticatedCount = 0;
  let vpnActiveCount = 0;
  let failedCount = 0;
  for (const r of allRecords) {
    const k = (r.resolvedUsername || r.resolvedIp || r.targetUsername || r.targetIp || '').toLowerCase();
    if (k) uniqueTargets.add(k);
    if (r.isAuthenticated) authenticatedCount++;
    if (r.vpnActive) vpnActiveCount++;
    if (r.status === 'failed') failedCount++;
  }

  const q = String(params.search || '').trim().toLowerCase();
  const statusFilter = params.status || 'all';

  const filtered = allRecords.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (!q) return true;
    return (
      String(r.targetIp || '').toLowerCase().includes(q) ||
      String(r.targetUsername || '').toLowerCase().includes(q) ||
      String(r.resolvedIp || '').toLowerCase().includes(q) ||
      String(r.resolvedUsername || '').toLowerCase().includes(q) ||
      String(r.connectorName || '').toLowerCase().includes(q) ||
      String(r.deviceHostname || '').toLowerCase().includes(q) ||
      String(r.vpnTunnelIp || '').toLowerCase().includes(q) ||
      String(r.actorName || '').toLowerCase().includes(q)
    );
  });

  const pageSize = Math.max(5, Math.min(100, Number(params.pageSize) || 15));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Number(params.page) || 1));
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    stats: {
      totalInspections: allRecords.length,
      uniqueTargets: uniqueTargets.size,
      authenticatedCount,
      vpnActiveCount,
      failedCount,
      lastCheckedAt: allRecords[0]?.checkedAt || null,
    },
  };
}

export async function deleteHelpdeskFortigateHistoryFromDb(
  id: string,
  actorAliases?: string[]
): Promise<{ deleted: boolean; forbidden?: boolean }> {
  const scopedOwn = actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(actorAliases);
  if (scopedOwn && !actorSet) {
    return { deleted: false, forbidden: true };
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool && actorSet) {
    try {
      await ensureHelpdeskFortigateHistoryTable();
      const chk = await pool.query(
        `SELECT data FROM helpdesk_fortigate_history WHERE id = $1`,
        [id]
      );
      if (chk.rows.length > 0) {
        const rec =
          typeof chk.rows[0].data === 'string' ? JSON.parse(chk.rows[0].data) : chk.rows[0].data;
        const owner = String(rec?.actorName || '').trim().toLowerCase();
        if (!actorSet.has(owner)) {
          return { deleted: false, forbidden: true };
        }
      }
    } catch {}
  }

  const store = loadFallbackStore();
  const list: any[] = Array.isArray(store.helpdesk_fortigate_history)
    ? store.helpdesk_fortigate_history
    : [];
  const fbMatch = list.find((h: any) => h.id === id);
  if (
    fbMatch &&
    actorSet &&
    !actorSet.has(String(fbMatch.actorName || '').trim().toLowerCase())
  ) {
    return { deleted: false, forbidden: true };
  }

  const beforeLen = list.length;
  store.helpdesk_fortigate_history = list.filter((h: any) => h.id !== id);
  saveFallbackStore(store);

  let deletedInPg = false;
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskFortigateHistoryTable();
      const res = await pool.query(`DELETE FROM helpdesk_fortigate_history WHERE id = $1`, [id]);
      deletedInPg = (res.rowCount || 0) > 0;
    } catch (e: any) {
      console.warn('[DB] deleteHelpdeskFortigateHistoryFromDb error:', e?.message || e);
    }
  }
  return { deleted: deletedInPg || store.helpdesk_fortigate_history.length < beforeLen };
}

export async function clearHelpdeskFortigateHistoryFromDb(
  actorAliases?: string[]
): Promise<number> {
  const scopedOwn = actorAliases !== undefined;
  const actorSet = normalizeActorMatchSet(actorAliases);
  if (scopedOwn && !actorSet) {
    return 0;
  }
  const store = loadFallbackStore();
  const list: any[] = Array.isArray(store.helpdesk_fortigate_history)
    ? store.helpdesk_fortigate_history
    : [];
  let fbRemoved = 0;

  if (actorSet) {
    store.helpdesk_fortigate_history = list.filter((h: any) => {
      const owned = actorSet.has(String(h?.actorName || '').trim().toLowerCase());
      if (owned) fbRemoved++;
      return !owned;
    });
  } else {
    fbRemoved = list.length;
    store.helpdesk_fortigate_history = [];
  }
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskFortigateHistoryTable();
      if (actorSet) {
        const res = await pool.query(
          `DELETE FROM helpdesk_fortigate_history WHERE LOWER(COALESCE(data->>'actorName', '')) = ANY($1::text[])`,
          [Array.from(actorSet)]
        );
        return Math.max(fbRemoved, res.rowCount || 0);
      } else {
        const res = await pool.query(`DELETE FROM helpdesk_fortigate_history`);
        return Math.max(fbRemoved, res.rowCount || 0);
      }
    } catch (e: any) {
      console.warn('[DB] clearHelpdeskFortigateHistoryFromDb error:', e?.message || e);
    }
  }
  return fbRemoved;
}

// ============================================================================
// External API Integrations Registry (PostgreSQL + Fallback + AES-256-GCM)
// ============================================================================

async function ensureExternalApiIntegrationsTable(): Promise<void> {
  if (!isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS external_api_integrations (
      id VARCHAR(128) PRIMARY KEY,
      name VARCHAR(160) NOT NULL,
      slug VARCHAR(128) NOT NULL,
      provider VARCHAR(64) NOT NULL DEFAULT 'custom_rest',
      base_url TEXT NOT NULL,
      auth_type VARCHAR(32) NOT NULL DEFAULT 'bearer',
      header_name VARCHAR(128) DEFAULT 'Authorization',
      query_param_name VARCHAR(128) DEFAULT '',
      username VARCHAR(256) DEFAULT '',
      encrypted_secret TEXT DEFAULT '',
      encrypted_api_token TEXT DEFAULT '',
      oauth_config JSONB DEFAULT '{}'::jsonb,
      encrypted_oauth_secrets JSONB DEFAULT '{}'::jsonb,
      verify_ssl BOOLEAN NOT NULL DEFAULT TRUE,
      timeout_ms INT NOT NULL DEFAULT 15000,
      enabled BOOLEAN NOT NULL DEFAULT TRUE,
      default_headers JSONB DEFAULT '[]'::jsonb,
      health_path VARCHAR(256) DEFAULT '',
      health_method VARCHAR(16) DEFAULT 'GET',
      tags JSONB DEFAULT '[]'::jsonb,
      description TEXT DEFAULT '',
      last_test_status VARCHAR(32) DEFAULT 'untested',
      last_test_http_code INT,
      last_test_latency_ms INT,
      last_test_message TEXT DEFAULT '',
      last_test_error_category VARCHAR(64) DEFAULT '',
      last_tested_at TIMESTAMP WITH TIME ZONE,
      created_by VARCHAR(128) DEFAULT 'admin',
      updated_by VARCHAR(128) DEFAULT 'admin',
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  // Safe idempotent column migrations for existing deployments (backward-compatible)
  await pool.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS query_param_name VARCHAR(128) DEFAULT ''");
  await pool.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS health_method VARCHAR(16) DEFAULT 'GET'");
  await pool.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS oauth_config JSONB DEFAULT '{}'::jsonb");
  await pool.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS encrypted_oauth_secrets JSONB DEFAULT '{}'::jsonb");
  await pool.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS last_test_error_category VARCHAR(64) DEFAULT ''");
  await pool.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS login_domain VARCHAR(128) DEFAULT ''");
  await pool.query("ALTER TABLE external_api_integrations ADD COLUMN IF NOT EXISTS encrypted_api_token TEXT DEFAULT ''");
  await pool.query(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_external_api_integrations_slug ON external_api_integrations(slug)"
  );
  await pool.query(
    "CREATE INDEX IF NOT EXISTS idx_external_api_integrations_provider ON external_api_integrations(provider)"
  );
}

const VALID_API_PROVIDERS: ExternalApiProvider[] = [
  'fortigate',
  'fortimanager',
  'mikrotik_rest',
  'zabbix',
  'prtg',
  'vmware_vcenter',
  'manageengine_sdp',
  'jira_itsm',
  'imagicle',
  'custom_rest',
];

const VALID_API_AUTH_TYPES: ExternalApiAuthType[] = [
  'none',
  'basic',
  'api_key_header',
  'api_key_query',
  'bearer',
  'oauth2',
];

const VALID_API_HTTP_METHODS: ExternalApiHttpMethod[] = [
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
];

export function normalizeExternalApiSlug(raw: string, fallbackSeed?: string): string {
  const base = String(raw || fallbackSeed || 'api-connector')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || `api-${crypto.randomBytes(3).toString('hex')}`;
}

function normalizeExternalApiHeaders(raw: any): ExternalApiHeaderPair[] {
  if (!Array.isArray(raw)) return [];
  const out: ExternalApiHeaderPair[] = [];
  for (const item of raw) {
    const key = String(item?.key || '').trim();
    const value = String(item?.value ?? '').trim();
    if (!key) continue;
    out.push({ key: key.slice(0, 128), value: value.slice(0, 1024) });
    if (out.length >= 25) break;
  }
  return out;
}

function normalizeExternalApiTags(raw: any): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((t) => String(t || '').trim().slice(0, 48))
    .filter(Boolean)
    .slice(0, 16);
}

function normalizeHttpMethod(raw: any): ExternalApiHttpMethod {
  const upper = String(raw || 'GET').trim().toUpperCase() as ExternalApiHttpMethod;
  return VALID_API_HTTP_METHODS.includes(upper) ? upper : 'GET';
}

function normalizeOAuthConfig(raw: any): ExternalApiOAuthConfig {
  let obj: any = raw ?? {};
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj);
    } catch {
      obj = {};
    }
  }
  if (!obj || typeof obj !== 'object') obj = {};
  return {
    clientId: String(obj.clientId ?? obj.client_id ?? '').trim().slice(0, 512),
    tokenUrl: String(obj.tokenUrl ?? obj.token_url ?? '').trim().slice(0, 1024),
    scope: String(obj.scope ?? '').trim().slice(0, 512),
  };
}

function normalizeEncryptedOAuthSecrets(raw: any): ExternalApiEncryptedOAuthSecrets {
  let obj: any = raw ?? {};
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj);
    } catch {
      obj = {};
    }
  }
  if (!obj || typeof obj !== 'object') obj = {};
  const out: ExternalApiEncryptedOAuthSecrets = {};
  if (typeof obj.clientSecret === 'string' && obj.clientSecret.trim()) {
    out.clientSecret = obj.clientSecret.trim();
  }
  if (typeof obj.accessToken === 'string' && obj.accessToken.trim()) {
    out.accessToken = obj.accessToken.trim();
  }
  if (typeof obj.refreshToken === 'string' && obj.refreshToken.trim()) {
    out.refreshToken = obj.refreshToken.trim();
  }
  return out;
}

function normalizeExternalApiRow(row: any): ExternalApiIntegrationRecord {
  const nowIso = new Date().toISOString();
  const provider: ExternalApiProvider = VALID_API_PROVIDERS.includes(row?.provider)
    ? row.provider
    : 'custom_rest';
  const authType: ExternalApiAuthType = VALID_API_AUTH_TYPES.includes(row?.authType || row?.auth_type)
    ? (row?.authType || row?.auth_type)
    : 'bearer';

  let parsedHeaders: any = row?.defaultHeaders ?? row?.default_headers ?? [];
  if (typeof parsedHeaders === 'string') {
    try {
      parsedHeaders = JSON.parse(parsedHeaders);
    } catch {
      parsedHeaders = [];
    }
  }
  let parsedTags: any = row?.tags ?? [];
  if (typeof parsedTags === 'string') {
    try {
      parsedTags = JSON.parse(parsedTags);
    } catch {
      parsedTags = [];
    }
  }

  const rawStatus = String(row?.lastTestStatus ?? row?.last_test_status ?? 'untested');
  const lastTestStatus: 'untested' | 'ok' | 'error' =
    rawStatus === 'ok' || rawStatus === 'error' ? rawStatus : 'untested';

  const headerName =
    String(row?.headerName ?? row?.header_name ?? 'Authorization').trim().slice(0, 128) || 'Authorization';
  const rawQueryParam = String(row?.queryParamName ?? row?.query_param_name ?? '').trim().slice(0, 128);
  // Preserve backward compatibility for legacy api_key_query rows that stored param name in header_name
  const queryParamName =
    rawQueryParam || (authType === 'api_key_query' ? headerName : 'access_token');

  return {
    id: String(row?.id || `extapi_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`),
    name: String(row?.name || '').trim().slice(0, 160),
    slug: normalizeExternalApiSlug(row?.slug || '', row?.name || ''),
    provider,
    baseUrl: String(row?.baseUrl ?? row?.base_url ?? '').trim(),
    authType,
    headerName,
    queryParamName,
    username: String(row?.username || '').trim().slice(0, 256),
    loginDomain: String(row?.loginDomain ?? row?.login_domain ?? '').trim().slice(0, 128),
    encryptedSecret: String(row?.encryptedSecret ?? row?.encrypted_secret ?? ''),
    encryptedApiToken: String(row?.encryptedApiToken ?? row?.encrypted_api_token ?? ''),
    oauthConfig: normalizeOAuthConfig(row?.oauthConfig ?? row?.oauth_config),
    encryptedOauthSecrets: normalizeEncryptedOAuthSecrets(
      row?.encryptedOauthSecrets ?? row?.encrypted_oauth_secrets
    ),
    verifySsl: row?.verifySsl !== undefined ? Boolean(row.verifySsl) : row?.verify_ssl !== undefined ? Boolean(row.verify_ssl) : true,
    timeoutMs: Math.min(60000, Math.max(1000, Number(row?.timeoutMs ?? row?.timeout_ms ?? 15000) || 15000)),
    enabled: row?.enabled !== false,
    defaultHeaders: normalizeExternalApiHeaders(parsedHeaders),
    healthPath: String(row?.healthPath ?? row?.health_path ?? '').trim().slice(0, 256),
    healthMethod: normalizeHttpMethod(row?.healthMethod ?? row?.health_method),
    tags: normalizeExternalApiTags(parsedTags),
    description: String(row?.description || '').trim().slice(0, 1000),
    lastTestStatus,
    lastTestHttpCode:
      row?.lastTestHttpCode !== undefined && row?.lastTestHttpCode !== null
        ? Number(row.lastTestHttpCode)
        : row?.last_test_http_code !== undefined && row?.last_test_http_code !== null
        ? Number(row.last_test_http_code)
        : null,
    lastTestLatencyMs:
      row?.lastTestLatencyMs !== undefined && row?.lastTestLatencyMs !== null
        ? Number(row.lastTestLatencyMs)
        : row?.last_test_latency_ms !== undefined && row?.last_test_latency_ms !== null
        ? Number(row.last_test_latency_ms)
        : null,
    lastTestMessage: String(row?.lastTestMessage ?? row?.last_test_message ?? '').trim().slice(0, 500),
    lastTestErrorCategory: String(
      row?.lastTestErrorCategory ?? row?.last_test_error_category ?? ''
    ).trim().slice(0, 64),
    lastTestedAt: row?.lastTestedAt
      ? new Date(row.lastTestedAt).toISOString()
      : row?.last_tested_at
      ? new Date(row.last_tested_at).toISOString()
      : null,
    createdBy: String(row?.createdBy ?? row?.created_by ?? 'admin').trim(),
    updatedBy: String(row?.updatedBy ?? row?.updated_by ?? 'admin').trim(),
    createdAt: row?.createdAt
      ? new Date(row.createdAt).toISOString()
      : row?.created_at
      ? new Date(row.created_at).toISOString()
      : nowIso,
    updatedAt: row?.updatedAt
      ? new Date(row.updatedAt).toISOString()
      : row?.updated_at
      ? new Date(row.updated_at).toISOString()
      : nowIso,
  };
}

export function sanitizeExternalApiForClient(
  rec: ExternalApiIntegrationRecord
): ExternalApiIntegrationClientView {
  const hasSecret = Boolean(rec.encryptedSecret && rec.encryptedSecret.trim().length > 0);
  const hasApiToken = Boolean(rec.encryptedApiToken && rec.encryptedApiToken.trim().length > 0);
  const oauthSec = rec.encryptedOauthSecrets || {};
  const hasClientSecret = Boolean(oauthSec.clientSecret && oauthSec.clientSecret.trim().length > 0);
  const hasAccessToken = Boolean(oauthSec.accessToken && oauthSec.accessToken.trim().length > 0);
  const hasRefreshToken = Boolean(oauthSec.refreshToken && oauthSec.refreshToken.trim().length > 0);

  return {
    id: rec.id,
    name: rec.name,
    slug: rec.slug,
    provider: rec.provider,
    baseUrl: rec.baseUrl,
    authType: rec.authType,
    headerName: rec.headerName,
    queryParamName: rec.queryParamName || (rec.authType === 'api_key_query' ? rec.headerName : 'access_token'),
    username: rec.username,
    loginDomain: rec.loginDomain || '',
    hasSecret,
    secretMasked: hasSecret ? '••••••••••••••••' : '',
    hasApiToken,
    apiTokenMasked: hasApiToken ? '••••••••••••••••' : '',
    oauthConfig: {
      clientId: rec.oauthConfig?.clientId || '',
      tokenUrl: rec.oauthConfig?.tokenUrl || '',
      scope: rec.oauthConfig?.scope || '',
      hasClientSecret,
      clientSecretMasked: hasClientSecret ? '••••••••••••••••' : '',
      hasAccessToken,
      accessTokenMasked: hasAccessToken ? '••••••••••••••••' : '',
      hasRefreshToken,
      refreshTokenMasked: hasRefreshToken ? '••••••••••••••••' : '',
    },
    verifySsl: rec.verifySsl,
    timeoutMs: rec.timeoutMs,
    enabled: rec.enabled,
    defaultHeaders: rec.defaultHeaders || [],
    healthPath: rec.healthPath || '',
    healthMethod: rec.healthMethod || 'GET',
    tags: rec.tags || [],
    description: rec.description || '',
    lastTestStatus: rec.lastTestStatus || 'untested',
    lastTestHttpCode: rec.lastTestHttpCode ?? null,
    lastTestLatencyMs: rec.lastTestLatencyMs ?? null,
    lastTestMessage: rec.lastTestMessage || '',
    lastTestErrorCategory: rec.lastTestErrorCategory || '',
    lastTestedAt: rec.lastTestedAt || null,
    createdBy: rec.createdBy || 'admin',
    updatedBy: rec.updatedBy || 'admin',
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

async function upsertExternalApiRowToPg(rec: ExternalApiIntegrationRecord): Promise<void> {
  if (!isPostgresReady || !pool) return;
  await ensureExternalApiIntegrationsTable();
  await pool.query(
    `INSERT INTO external_api_integrations (
       id, name, slug, provider, base_url, auth_type, header_name, query_param_name, username, login_domain,
       encrypted_secret, encrypted_api_token, oauth_config, encrypted_oauth_secrets,
       verify_ssl, timeout_ms, enabled, default_headers,
       health_path, health_method, tags, description, last_test_status, last_test_http_code,
       last_test_latency_ms, last_test_message, last_test_error_category, last_tested_at,
       created_by, updated_by, created_at, updated_at
     ) VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
       $11, $12, $13::jsonb, $14::jsonb,
       $15, $16, $17, $18::jsonb,
       $19, $20, $21::jsonb, $22, $23, $24,
       $25, $26, $27, $28::timestamptz,
       $29, $30, $31::timestamptz, $32::timestamptz
     )
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       slug = EXCLUDED.slug,
       provider = EXCLUDED.provider,
       base_url = EXCLUDED.base_url,
       auth_type = EXCLUDED.auth_type,
       header_name = EXCLUDED.header_name,
       query_param_name = EXCLUDED.query_param_name,
       username = EXCLUDED.username,
       login_domain = EXCLUDED.login_domain,
       encrypted_secret = EXCLUDED.encrypted_secret,
       encrypted_api_token = EXCLUDED.encrypted_api_token,
       oauth_config = EXCLUDED.oauth_config,
       encrypted_oauth_secrets = EXCLUDED.encrypted_oauth_secrets,
       verify_ssl = EXCLUDED.verify_ssl,
       timeout_ms = EXCLUDED.timeout_ms,
       enabled = EXCLUDED.enabled,
       default_headers = EXCLUDED.default_headers,
       health_path = EXCLUDED.health_path,
       health_method = EXCLUDED.health_method,
       tags = EXCLUDED.tags,
       description = EXCLUDED.description,
       last_test_status = EXCLUDED.last_test_status,
       last_test_http_code = EXCLUDED.last_test_http_code,
       last_test_latency_ms = EXCLUDED.last_test_latency_ms,
       last_test_message = EXCLUDED.last_test_message,
       last_test_error_category = EXCLUDED.last_test_error_category,
       last_tested_at = EXCLUDED.last_tested_at,
       updated_by = EXCLUDED.updated_by,
       updated_at = EXCLUDED.updated_at`,
    [
      rec.id,
      rec.name,
      rec.slug,
      rec.provider,
      rec.baseUrl,
      rec.authType,
      rec.headerName,
      rec.queryParamName || '',
      rec.username,
      rec.loginDomain || '',
      rec.encryptedSecret,
      rec.encryptedApiToken || '',
      JSON.stringify(rec.oauthConfig || {}),
      JSON.stringify(rec.encryptedOauthSecrets || {}),
      rec.verifySsl,
      rec.timeoutMs,
      rec.enabled,
      JSON.stringify(rec.defaultHeaders || []),
      rec.healthPath || '',
      rec.healthMethod || 'GET',
      JSON.stringify(rec.tags || []),
      rec.description || '',
      rec.lastTestStatus,
      rec.lastTestHttpCode,
      rec.lastTestLatencyMs,
      rec.lastTestMessage || '',
      rec.lastTestErrorCategory || '',
      rec.lastTestedAt,
      rec.createdBy,
      rec.updatedBy,
      rec.createdAt,
      rec.updatedAt,
    ]
  );
}

export async function listExternalApiIntegrationsRawFromDb(): Promise<ExternalApiIntegrationRecord[]> {
  let items: ExternalApiIntegrationRecord[] = [];
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureExternalApiIntegrationsTable();
      const res = await pool.query(
        `SELECT * FROM external_api_integrations ORDER BY updated_at DESC, created_at DESC LIMIT 500`
      );
      items = res.rows.map(normalizeExternalApiRow);
      if (items.length === 0) {
        const fb = loadFallbackStore();
        if (Array.isArray(fb.external_api_integrations) && fb.external_api_integrations.length > 0) {
          items = fb.external_api_integrations.map(normalizeExternalApiRow);
          for (const rec of items) {
            await upsertExternalApiRowToPg(rec);
          }
        }
      }
    } catch (e: any) {
      console.warn('[DB] listExternalApiIntegrationsRawFromDb fallback:', e?.message || e);
      const fb = loadFallbackStore();
      items = Array.isArray(fb.external_api_integrations)
        ? fb.external_api_integrations.map(normalizeExternalApiRow)
        : [];
    }
  } else {
    const fb = loadFallbackStore();
    items = Array.isArray(fb.external_api_integrations)
      ? fb.external_api_integrations.map(normalizeExternalApiRow)
      : [];
  }

  return [...items].sort(
    (a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime()
  );
}

export async function getExternalApiIntegrationByIdOrSlugFromDb(
  idOrSlug: string
): Promise<ExternalApiIntegrationRecord | null> {
  const key = String(idOrSlug || '').trim().toLowerCase();
  if (!key) return null;
  const all = await listExternalApiIntegrationsRawFromDb();
  return (
    all.find((r) => r.id.toLowerCase() === key || r.slug.toLowerCase() === key) || null
  );
}

export interface ExternalApiOAuthInputPatch {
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

export async function createExternalApiIntegrationInDb(input: {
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
  apiToken?: string;
  oauthConfig?: ExternalApiOAuthInputPatch;
  verifySsl?: boolean;
  timeoutMs?: number;
  enabled?: boolean;
  defaultHeaders?: ExternalApiHeaderPair[];
  healthPath?: string;
  healthMethod?: ExternalApiHttpMethod;
  tags?: string[];
  description?: string;
  actorName: string;
}): Promise<ExternalApiIntegrationRecord> {
  const existing = await listExternalApiIntegrationsRawFromDb();
  let slug = normalizeExternalApiSlug(input.slug || '', input.name);
  if (existing.some((r) => r.slug.toLowerCase() === slug.toLowerCase())) {
    if (input.slug && input.slug.trim()) {
      throw new Error(`An API integration with slug "${slug}" already exists.`);
    }
    slug = `${slug.slice(0, 54)}-${crypto.randomBytes(3).toString('hex')}`;
  }

  const nowIso = new Date().toISOString();
  const rawSecret = String(input.secret || '');
  const encryptedSecret =
    input.authType !== 'none' && input.authType !== 'oauth2' && rawSecret.length > 0
      ? encryptServerSecret(rawSecret)
      : '';
  const rawApiToken = String(input.apiToken || '').trim();
  const encryptedApiToken =
    input.authType !== 'none' && rawApiToken.length > 0
      ? encryptServerSecret(rawApiToken)
      : '';

  const oauthPatch = input.oauthConfig || {};
  const oauthConfig: ExternalApiOAuthConfig = {
    clientId: String(oauthPatch.clientId || '').trim(),
    tokenUrl: String(oauthPatch.tokenUrl || '').trim(),
    scope: String(oauthPatch.scope || '').trim(),
  };
  const encryptedOauthSecrets: ExternalApiEncryptedOAuthSecrets = {};
  if (input.authType === 'oauth2') {
    if (oauthPatch.clientSecret && oauthPatch.clientSecret.trim()) {
      encryptedOauthSecrets.clientSecret = encryptServerSecret(oauthPatch.clientSecret.trim());
    }
    if (oauthPatch.accessToken && oauthPatch.accessToken.trim()) {
      encryptedOauthSecrets.accessToken = encryptServerSecret(oauthPatch.accessToken.trim());
    }
    if (oauthPatch.refreshToken && oauthPatch.refreshToken.trim()) {
      encryptedOauthSecrets.refreshToken = encryptServerSecret(oauthPatch.refreshToken.trim());
    }
  }

  const resolvedQueryParam =
    String(input.queryParamName || '').trim() ||
    (input.authType === 'api_key_query' ? String(input.headerName || '').trim() : '') ||
    'access_token';
  const resolvedHeaderName =
    String(input.headerName || '').trim() ||
    (input.authType === 'api_key_header'
      ? input.provider === 'manageengine_sdp'
        ? 'authtoken'
        : 'X-API-Key'
      : input.authType === 'api_key_query'
      ? resolvedQueryParam
      : 'Authorization');

  const rec = normalizeExternalApiRow({
    id: `extapi_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    name: input.name,
    slug,
    provider: input.provider,
    baseUrl: input.baseUrl,
    authType: input.authType,
    headerName: resolvedHeaderName,
    queryParamName: resolvedQueryParam,
    username: input.authType === 'basic' || input.provider === 'fortigate' || input.provider === 'fortimanager' || input.provider === 'imagicle'
      ? String(input.username || '')
      : '',
    loginDomain: input.authType === 'basic' ? String(input.loginDomain || '').trim() : '',
    encryptedSecret,
    encryptedApiToken,
    oauthConfig,
    encryptedOauthSecrets,
    verifySsl: input.verifySsl !== undefined ? input.verifySsl : true,
    timeoutMs: input.timeoutMs ?? 15000,
    enabled: input.enabled !== false,
    defaultHeaders: input.defaultHeaders || [],
    healthPath: input.healthPath || '',
    healthMethod: input.healthMethod || 'GET',
    tags: input.tags || [],
    description: input.description || '',
    lastTestStatus: 'untested',
    lastTestHttpCode: null,
    lastTestLatencyMs: null,
    lastTestMessage: '',
    lastTestErrorCategory: '',
    lastTestedAt: null,
    createdBy: input.actorName || 'admin',
    updatedBy: input.actorName || 'admin',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const store = loadFallbackStore();
  if (!Array.isArray(store.external_api_integrations)) store.external_api_integrations = [];
  store.external_api_integrations.unshift(rec);
  saveFallbackStore(store);

  await ensurePostgresConnection();
  try {
    await upsertExternalApiRowToPg(rec);
  } catch (e: any) {
    console.warn('[DB] createExternalApiIntegrationInDb pg error:', e?.message || e);
  }
  return rec;
}

export async function updateExternalApiIntegrationInDb(
  id: string,
  patch: {
    name?: string;
    slug?: string;
    provider?: ExternalApiProvider;
    baseUrl?: string;
    authType?: ExternalApiAuthType;
    headerName?: string;
    queryParamName?: string;
    username?: string;
    loginDomain?: string;
    secret?: string;
    clearSecret?: boolean;
    apiToken?: string;
    clearApiToken?: boolean;
    oauthConfig?: ExternalApiOAuthInputPatch;
    verifySsl?: boolean;
    timeoutMs?: number;
    enabled?: boolean;
    defaultHeaders?: ExternalApiHeaderPair[];
    healthPath?: string;
    healthMethod?: ExternalApiHttpMethod;
    tags?: string[];
    description?: string;
    actorName: string;
  }
): Promise<ExternalApiIntegrationRecord | null> {
  const existing = await listExternalApiIntegrationsRawFromDb();
  const current = existing.find((r) => r.id === id);
  if (!current) return null;

  let nextSlug = current.slug;
  if (patch.slug !== undefined && patch.slug.trim()) {
    nextSlug = normalizeExternalApiSlug(patch.slug, current.name);
    if (existing.some((r) => r.id !== id && r.slug.toLowerCase() === nextSlug.toLowerCase())) {
      throw new Error(`Another API integration with slug "${nextSlug}" already exists.`);
    }
  }

  const nextAuthType = patch.authType !== undefined ? patch.authType : current.authType;
  let nextEncryptedSecret = current.encryptedSecret;
  if (nextAuthType === 'none' || patch.clearSecret === true) {
    nextEncryptedSecret = '';
  } else if (patch.secret !== undefined && patch.secret.length > 0) {
    nextEncryptedSecret = encryptServerSecret(patch.secret);
  }

  let nextEncryptedApiToken = current.encryptedApiToken || '';
  if (nextAuthType === 'none' || patch.clearApiToken === true) {
    nextEncryptedApiToken = '';
  } else if (patch.apiToken !== undefined && patch.apiToken.trim().length > 0) {
    nextEncryptedApiToken = encryptServerSecret(patch.apiToken.trim());
  }

  let nextOauthConfig: ExternalApiOAuthConfig = { ...(current.oauthConfig || { clientId: '', tokenUrl: '', scope: '' }) };
  let nextEncryptedOauthSecrets: ExternalApiEncryptedOAuthSecrets = { ...(current.encryptedOauthSecrets || {}) };

  if (nextAuthType === 'none') {
    nextOauthConfig = { clientId: '', tokenUrl: '', scope: '' };
    nextEncryptedOauthSecrets = {};
  } else if (patch.oauthConfig) {
    const op = patch.oauthConfig;
    if (op.clientId !== undefined) nextOauthConfig.clientId = String(op.clientId || '').trim();
    if (op.tokenUrl !== undefined) nextOauthConfig.tokenUrl = String(op.tokenUrl || '').trim();
    if (op.scope !== undefined) nextOauthConfig.scope = String(op.scope || '').trim();

    if (op.clearClientSecret) {
      delete nextEncryptedOauthSecrets.clientSecret;
    } else if (op.clientSecret !== undefined && op.clientSecret.trim().length > 0) {
      nextEncryptedOauthSecrets.clientSecret = encryptServerSecret(op.clientSecret.trim());
    }

    if (op.clearAccessToken) {
      delete nextEncryptedOauthSecrets.accessToken;
    } else if (op.accessToken !== undefined && op.accessToken.trim().length > 0) {
      nextEncryptedOauthSecrets.accessToken = encryptServerSecret(op.accessToken.trim());
    }

    if (op.clearRefreshToken) {
      delete nextEncryptedOauthSecrets.refreshToken;
    } else if (op.refreshToken !== undefined && op.refreshToken.trim().length > 0) {
      nextEncryptedOauthSecrets.refreshToken = encryptServerSecret(op.refreshToken.trim());
    }
  }

  let nextQueryParamName = current.queryParamName;
  if (patch.queryParamName !== undefined) {
    nextQueryParamName = String(patch.queryParamName || '').trim() || 'access_token';
  } else if (nextAuthType === 'api_key_query' && patch.headerName !== undefined) {
    nextQueryParamName = String(patch.headerName || '').trim() || 'access_token';
  }

  const updated = normalizeExternalApiRow({
    ...current,
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    slug: nextSlug,
    ...(patch.provider !== undefined ? { provider: patch.provider } : {}),
    ...(patch.baseUrl !== undefined ? { baseUrl: patch.baseUrl } : {}),
    authType: nextAuthType,
    ...(patch.headerName !== undefined ? { headerName: patch.headerName } : {}),
    queryParamName: nextQueryParamName,
    ...(patch.username !== undefined ? { username: patch.username } : {}),
    ...(patch.loginDomain !== undefined ? { loginDomain: String(patch.loginDomain || '').trim() } : {}),
    encryptedSecret: nextEncryptedSecret,
    encryptedApiToken: nextEncryptedApiToken,
    oauthConfig: nextOauthConfig,
    encryptedOauthSecrets: nextEncryptedOauthSecrets,
    ...(patch.verifySsl !== undefined ? { verifySsl: patch.verifySsl } : {}),
    ...(patch.timeoutMs !== undefined ? { timeoutMs: patch.timeoutMs } : {}),
    ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
    ...(patch.defaultHeaders !== undefined ? { defaultHeaders: patch.defaultHeaders } : {}),
    ...(patch.healthPath !== undefined ? { healthPath: patch.healthPath } : {}),
    ...(patch.healthMethod !== undefined ? { healthMethod: patch.healthMethod } : {}),
    ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
    ...(patch.description !== undefined ? { description: patch.description } : {}),
    updatedBy: patch.actorName || current.updatedBy,
    updatedAt: new Date().toISOString(),
  });

  const store = loadFallbackStore();
  if (!Array.isArray(store.external_api_integrations)) store.external_api_integrations = [];
  const idx = store.external_api_integrations.findIndex((r: any) => r?.id === id);
  if (idx !== -1) store.external_api_integrations[idx] = updated;
  else store.external_api_integrations.unshift(updated);
  saveFallbackStore(store);

  await ensurePostgresConnection();
  try {
    await upsertExternalApiRowToPg(updated);
  } catch (e: any) {
    console.warn('[DB] updateExternalApiIntegrationInDb pg error:', e?.message || e);
  }
  return updated;
}

export async function recordExternalApiTestResultInDb(
  id: string,
  result: {
    status: 'ok' | 'error';
    httpCode: number | null;
    latencyMs: number;
    message: string;
    errorCategory?: string;
    testedAt: string;
  }
): Promise<ExternalApiIntegrationRecord | null> {
  const existing = await listExternalApiIntegrationsRawFromDb();
  const current = existing.find((r) => r.id === id);
  if (!current) return null;

  const updated = normalizeExternalApiRow({
    ...current,
    lastTestStatus: result.status,
    lastTestHttpCode: result.httpCode,
    lastTestLatencyMs: result.latencyMs,
    lastTestMessage: String(result.message || '').slice(0, 500),
    lastTestErrorCategory: String(result.errorCategory || '').slice(0, 64),
    lastTestedAt: result.testedAt,
  });

  const store = loadFallbackStore();
  if (!Array.isArray(store.external_api_integrations)) store.external_api_integrations = [];
  const idx = store.external_api_integrations.findIndex((r: any) => r?.id === id);
  if (idx !== -1) store.external_api_integrations[idx] = updated;
  saveFallbackStore(store);

  await ensurePostgresConnection();
  try {
    await upsertExternalApiRowToPg(updated);
  } catch (e: any) {
    console.warn('[DB] recordExternalApiTestResultInDb pg error:', e?.message || e);
  }
  return updated;
}

export async function deleteExternalApiIntegrationInDb(id: string): Promise<boolean> {
  const store = loadFallbackStore();
  const beforeLen = Array.isArray(store.external_api_integrations)
    ? store.external_api_integrations.length
    : 0;
  store.external_api_integrations = (store.external_api_integrations || []).filter(
    (r: any) => r?.id !== id
  );
  saveFallbackStore(store);

  await ensurePostgresConnection();
  let deletedInPg = false;
  if (isPostgresReady && pool) {
    try {
      await ensureExternalApiIntegrationsTable();
      const res = await pool.query(`DELETE FROM external_api_integrations WHERE id = $1`, [id]);
      deletedInPg = (res.rowCount || 0) > 0;
    } catch (e: any) {
      console.warn('[DB] deleteExternalApiIntegrationInDb pg error:', e?.message || e);
    }
  }
  return deletedInPg || store.external_api_integrations.length < beforeLen;
}

// ============================================================================
// HelpDesk Mapped Network Drives Registry Backups (Strictly HKU\<SID>\Network)
// ============================================================================

let helpdeskNetworkDriveBackupsTableReady = false;

async function ensureHelpdeskNetworkDriveBackupsTable(): Promise<void> {
  if (helpdeskNetworkDriveBackupsTableReady || !isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS helpdesk_network_drive_backups (
      id VARCHAR(128) PRIMARY KEY,
      data JSONB NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS idx_helpdesk_nd_backups_ts ON helpdesk_network_drive_backups(created_at DESC)`
  );
  helpdeskNetworkDriveBackupsTableReady = true;
}

export async function saveHelpdeskNetworkDriveBackupToDb(
  record: HelpdeskMappedShareRegistryBackupRecord
): Promise<HelpdeskMappedShareRegistryBackupRecord> {
  const store = loadFallbackStore();
  if (!Array.isArray(store.helpdesk_network_drive_backups)) {
    store.helpdesk_network_drive_backups = [];
  }
  store.helpdesk_network_drive_backups = [
    record,
    ...store.helpdesk_network_drive_backups.filter((r) => r?.id !== record.id),
  ].slice(0, 500);
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskNetworkDriveBackupsTable();
      await pool.query(
        `INSERT INTO helpdesk_network_drive_backups (id, data, created_at)
         VALUES ($1, $2::jsonb, $3::timestamptz)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, created_at = EXCLUDED.created_at`,
        [record.id, JSON.stringify(record), record.createdAt || new Date().toISOString()]
      );
    } catch (e: any) {
      console.warn('[DB] saveHelpdeskNetworkDriveBackupToDb pg error:', e?.message || e);
    }
  }
  return record;
}

export async function listHelpdeskNetworkDriveBackupsFromDb(params?: {
  targetIp?: string;
  actorAliases?: string[];
  limit?: number;
}): Promise<HelpdeskMappedShareRegistryBackupRecord[]> {
  let rows: HelpdeskMappedShareRegistryBackupRecord[] = [];
  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskNetworkDriveBackupsTable();
      const res = await pool.query(
        `SELECT data FROM helpdesk_network_drive_backups ORDER BY created_at DESC LIMIT 500`
      );
      rows = res.rows.map((r: any) => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data));
      if (rows.length === 0) {
        const fb = loadFallbackStore();
        if (Array.isArray(fb.helpdesk_network_drive_backups) && fb.helpdesk_network_drive_backups.length > 0) {
          rows = fb.helpdesk_network_drive_backups;
          for (const item of rows.slice(0, 200)) {
            if (item?.id) {
              await pool.query(
                `INSERT INTO helpdesk_network_drive_backups (id, data, created_at)
                 VALUES ($1, $2::jsonb, $3::timestamptz)
                 ON CONFLICT (id) DO NOTHING`,
                [String(item.id), JSON.stringify(item), item.createdAt || new Date().toISOString()]
              );
            }
          }
        }
      }
    } catch (e: any) {
      console.warn('[DB] listHelpdeskNetworkDriveBackupsFromDb pg fallback:', e?.message || e);
      const fb = loadFallbackStore();
      rows = Array.isArray(fb.helpdesk_network_drive_backups) ? fb.helpdesk_network_drive_backups : [];
    }
  } else {
    const fb = loadFallbackStore();
    rows = Array.isArray(fb.helpdesk_network_drive_backups) ? fb.helpdesk_network_drive_backups : [];
  }

  rows = [...rows].sort(
    (a, b) => new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime()
  );

  if (params?.actorAliases !== undefined) {
    const actorSet = normalizeActorMatchSet(params.actorAliases);
    rows = actorSet
      ? rows.filter((r) => actorSet.has(String(r?.actorName || '').trim().toLowerCase()))
      : [];
  }

  const targetIpFilter = String(params?.targetIp || '').trim().toLowerCase();
  if (targetIpFilter) {
    rows = rows.filter(
      (r) =>
        String(r?.targetIp || '').trim().toLowerCase() === targetIpFilter ||
        String(r?.hostname || '').trim().toLowerCase() === targetIpFilter
    );
  }

  const limit = Math.max(1, Math.min(200, Number(params?.limit || 100)));
  return rows.slice(0, limit);
}

export async function getHelpdeskNetworkDriveBackupByIdFromDb(
  id: string,
  actorAliases?: string[]
): Promise<HelpdeskMappedShareRegistryBackupRecord | null> {
  const all = await listHelpdeskNetworkDriveBackupsFromDb({ actorAliases, limit: 500 });
  return all.find((r) => r.id === id) || null;
}

export async function markHelpdeskNetworkDriveBackupRestoredInDb(
  id: string,
  restoredBy: string
): Promise<void> {
  const restoredAt = new Date().toISOString();
  const store = loadFallbackStore();
  if (Array.isArray(store.helpdesk_network_drive_backups)) {
    const idx = store.helpdesk_network_drive_backups.findIndex((r) => r?.id === id);
    if (idx >= 0) {
      store.helpdesk_network_drive_backups[idx] = {
        ...store.helpdesk_network_drive_backups[idx],
        lastRestoredAt: restoredAt,
        lastRestoredBy: restoredBy,
      };
      saveFallbackStore(store);
    }
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskNetworkDriveBackupsTable();
      const chk = await pool.query(`SELECT data FROM helpdesk_network_drive_backups WHERE id = $1`, [id]);
      if (chk.rows.length > 0) {
        const rec = typeof chk.rows[0].data === 'string' ? JSON.parse(chk.rows[0].data) : chk.rows[0].data;
        const next = { ...rec, lastRestoredAt: restoredAt, lastRestoredBy: restoredBy };
        await pool.query(
          `UPDATE helpdesk_network_drive_backups SET data = $2::jsonb WHERE id = $1`,
          [id, JSON.stringify(next)]
        );
      }
    } catch (e: any) {
      console.warn('[DB] markHelpdeskNetworkDriveBackupRestoredInDb pg error:', e?.message || e);
    }
  }
}

export async function deleteHelpdeskNetworkDriveBackupFromDb(
  id: string,
  actorAliases?: string[]
): Promise<{ deleted: boolean }> {
  const actorSet = actorAliases !== undefined ? normalizeActorMatchSet(actorAliases) : null;
  if (actorAliases !== undefined && !actorSet) {
    return { deleted: false };
  }

  const store = loadFallbackStore();
  const list = Array.isArray(store.helpdesk_network_drive_backups)
    ? store.helpdesk_network_drive_backups
    : [];
  const beforeLen = list.length;
  store.helpdesk_network_drive_backups = list.filter((r) => {
    if (r?.id !== id) return true;
    if (actorSet && !actorSet.has(String(r?.actorName || '').trim().toLowerCase())) {
      return true;
    }
    return false;
  });
  const deletedInFallback = store.helpdesk_network_drive_backups.length < beforeLen;
  if (deletedInFallback) {
    saveFallbackStore(store);
  }

  await ensurePostgresConnection();
  let deletedInPg = false;
  if (isPostgresReady && pool) {
    try {
      await ensureHelpdeskNetworkDriveBackupsTable();
      if (actorSet) {
        const chk = await pool.query(
          `SELECT data FROM helpdesk_network_drive_backups WHERE id = $1`,
          [id]
        );
        if (chk.rows.length > 0) {
          const rec = typeof chk.rows[0].data === 'string' ? JSON.parse(chk.rows[0].data) : chk.rows[0].data;
          if (!actorSet.has(String(rec?.actorName || '').trim().toLowerCase())) {
            return { deleted: false };
          }
        }
      }
      const res = await pool.query(
        `DELETE FROM helpdesk_network_drive_backups WHERE id = $1`,
        [id]
      );
      deletedInPg = (res.rowCount || 0) > 0;
    } catch (e: any) {
      console.warn('[DB] deleteHelpdeskNetworkDriveBackupFromDb pg error:', e?.message || e);
    }
  }
  return { deleted: deletedInPg || deletedInFallback };
}

// ============================================================================
// PER-USER CUSTOM HOME DASHBOARD LAYOUTS (PostgreSQL-Authoritative)
// ============================================================================

async function ensureUserDashboardLayoutsTable(): Promise<void> {
  if (!isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_dashboard_layouts (
      user_key VARCHAR(160) PRIMARY KEY,
      layout JSONB NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

export async function getUserDashboardLayoutFromDb(userKey: string): Promise<any | null> {
  const cleanKey = String(userKey || '').trim().toLowerCase().slice(0, 160);
  if (!cleanKey) return null;

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureUserDashboardLayoutsTable();
      const res = await pool.query(
        `SELECT layout, updated_at FROM user_dashboard_layouts WHERE user_key = $1 LIMIT 1`,
        [cleanKey]
      );
      if (res.rows.length > 0 && res.rows[0].layout) {
        const parsed =
          typeof res.rows[0].layout === 'string'
            ? JSON.parse(res.rows[0].layout)
            : res.rows[0].layout;
        return parsed;
      }
      return null;
    } catch (e: any) {
      console.warn('[DB] getUserDashboardLayoutFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  return store.user_dashboard_layouts?.[cleanKey] || null;
}

export async function saveUserDashboardLayoutInDb(userKey: string, layout: any): Promise<any> {
  const cleanKey = String(userKey || '').trim().toLowerCase().slice(0, 160);
  if (!cleanKey) {
    throw new Error('User dashboard layout key is required.');
  }

  const store = loadFallbackStore();
  if (!store.user_dashboard_layouts || typeof store.user_dashboard_layouts !== 'object') {
    store.user_dashboard_layouts = {};
  }
  store.user_dashboard_layouts[cleanKey] = layout;
  saveFallbackStore(store);

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureUserDashboardLayoutsTable();
      await pool.query(
        `INSERT INTO user_dashboard_layouts (user_key, layout, updated_at)
         VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
         ON CONFLICT (user_key)
         DO UPDATE SET layout = EXCLUDED.layout, updated_at = CURRENT_TIMESTAMP`,
        [cleanKey, JSON.stringify(layout)]
      );
    } catch (e: any) {
      console.warn('[DB] saveUserDashboardLayoutInDb pg error:', e?.message || e);
    }
  }
  return layout;
}

export async function deleteUserDashboardLayoutFromDb(userKey: string): Promise<boolean> {
  const cleanKey = String(userKey || '').trim().toLowerCase().slice(0, 160);
  if (!cleanKey) return false;

  const store = loadFallbackStore();
  let removedLocal = false;
  if (store.user_dashboard_layouts && Object.prototype.hasOwnProperty.call(store.user_dashboard_layouts, cleanKey)) {
    delete store.user_dashboard_layouts[cleanKey];
    saveFallbackStore(store);
    removedLocal = true;
  }

  await ensurePostgresConnection();
  let removedPg = false;
  if (isPostgresReady && pool) {
    try {
      await ensureUserDashboardLayoutsTable();
      const res = await pool.query(`DELETE FROM user_dashboard_layouts WHERE user_key = $1`, [cleanKey]);
      removedPg = (res.rowCount || 0) > 0;
    } catch (e: any) {
      console.warn('[DB] deleteUserDashboardLayoutFromDb pg error:', e?.message || e);
    }
  }
  return removedPg || removedLocal;
}

// ============================================================================
// PER-USER HOME DASHBOARD COLLECTED TELEMETRY SNAPSHOT CACHE
// ============================================================================

export interface UserDashboardTelemetryCacheEntry {
  policySignature: string;
  results: Record<string, any>;
  collectedAt: string | null;
  updatedAt: string;
}

const dashboardTelemetryRamCache = new Map<string, UserDashboardTelemetryCacheEntry>();
const dashboardTelemetryWriteQueue = new Map<string, Promise<void>>();

async function ensureUserDashboardTelemetryCacheTable(): Promise<void> {
  if (!isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_dashboard_telemetry_cache (
      user_key VARCHAR(160) PRIMARY KEY,
      policy_signature VARCHAR(128) NOT NULL DEFAULT '',
      results JSONB NOT NULL DEFAULT '{}'::jsonb,
      collected_at TIMESTAMP WITH TIME ZONE,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

function enqueueDashboardTelemetryWrite(cleanKey: string, task: () => Promise<void>): Promise<void> {
  const prev = dashboardTelemetryWriteQueue.get(cleanKey) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(task)
    .finally(() => {
      if (dashboardTelemetryWriteQueue.get(cleanKey) === next) {
        dashboardTelemetryWriteQueue.delete(cleanKey);
      }
    });
  dashboardTelemetryWriteQueue.set(cleanKey, next);
  return next;
}

export async function getUserDashboardTelemetryCacheFromDb(
  userKey: string
): Promise<UserDashboardTelemetryCacheEntry | null> {
  const cleanKey = String(userKey || '').trim().toLowerCase().slice(0, 160);
  if (!cleanKey) return null;

  const pending = dashboardTelemetryWriteQueue.get(cleanKey);
  if (pending) {
    await pending.catch(() => {});
  }

  const ramHit = dashboardTelemetryRamCache.get(cleanKey);
  if (ramHit) {
    return ramHit;
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureUserDashboardTelemetryCacheTable();
      const res = await pool.query(
        `SELECT policy_signature, results, collected_at, updated_at FROM user_dashboard_telemetry_cache WHERE user_key = $1 LIMIT 1`,
        [cleanKey]
      );
      if (res.rows.length > 0) {
        const row = res.rows[0];
        const parsedResults =
          typeof row.results === 'string'
            ? JSON.parse(row.results)
            : row.results && typeof row.results === 'object'
            ? row.results
            : {};
        const entry: UserDashboardTelemetryCacheEntry = {
          policySignature: String(row.policy_signature || ''),
          results: parsedResults,
          collectedAt: row.collected_at ? new Date(row.collected_at).toISOString() : null,
          updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
        };
        dashboardTelemetryRamCache.set(cleanKey, entry);
        return entry;
      }
      return null;
    } catch (e: any) {
      console.warn('[DB] getUserDashboardTelemetryCacheFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const raw = store.user_dashboard_telemetry_cache?.[cleanKey];
  if (raw && typeof raw === 'object') {
    const entry: UserDashboardTelemetryCacheEntry = {
      policySignature: String(raw.policySignature || ''),
      results: raw.results && typeof raw.results === 'object' ? raw.results : {},
      collectedAt: raw.collectedAt ? String(raw.collectedAt) : null,
      updatedAt: raw.updatedAt ? String(raw.updatedAt) : new Date().toISOString(),
    };
    dashboardTelemetryRamCache.set(cleanKey, entry);
    return entry;
  }
  return null;
}

export async function mergeUserDashboardTelemetryCacheInDb(
  userKey: string,
  policySignature: string,
  newResults: Record<string, any>,
  collectedAt: string
): Promise<void> {
  const cleanKey = String(userKey || '').trim().toLowerCase().slice(0, 160);
  if (!cleanKey || !newResults || typeof newResults !== 'object') return;
  const entries = Object.entries(newResults).filter(([, v]) => v && typeof v === 'object');
  if (entries.length === 0) return;

  await enqueueDashboardTelemetryWrite(cleanKey, async () => {
    const existing = await (async (): Promise<UserDashboardTelemetryCacheEntry | null> => {
      const ram = dashboardTelemetryRamCache.get(cleanKey);
      if (ram) return ram;
      await ensurePostgresConnection();
      if (isPostgresReady && pool) {
        try {
          await ensureUserDashboardTelemetryCacheTable();
          const res = await pool.query(
            `SELECT policy_signature, results, collected_at, updated_at FROM user_dashboard_telemetry_cache WHERE user_key = $1 LIMIT 1`,
            [cleanKey]
          );
          if (res.rows.length > 0) {
            const row = res.rows[0];
            return {
              policySignature: String(row.policy_signature || ''),
              results:
                typeof row.results === 'string'
                  ? JSON.parse(row.results)
                  : row.results && typeof row.results === 'object'
                  ? row.results
                  : {},
              collectedAt: row.collected_at ? new Date(row.collected_at).toISOString() : null,
              updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
            };
          }
        } catch {}
      }
      const store = loadFallbackStore();
      const raw = store.user_dashboard_telemetry_cache?.[cleanKey];
      if (raw && typeof raw === 'object') {
        return {
          policySignature: String(raw.policySignature || ''),
          results: raw.results && typeof raw.results === 'object' ? raw.results : {},
          collectedAt: raw.collectedAt ? String(raw.collectedAt) : null,
          updatedAt: raw.updatedAt ? String(raw.updatedAt) : new Date().toISOString(),
        };
      }
      return null;
    })();

    const samePolicy = Boolean(existing && existing.policySignature === policySignature);
    const mergedResults: Record<string, any> = samePolicy && existing?.results ? { ...existing.results } : {};
    let changed = !samePolicy;

    for (const [instanceId, widgetResult] of entries) {
      if (widgetResult.status === 'ok' || widgetResult.status === 'unconfigured') {
        mergedResults[instanceId] = widgetResult;
        changed = true;
      }
    }

    if (!changed && existing) {
      return;
    }

    const nowIso = new Date().toISOString();
    const nextEntry: UserDashboardTelemetryCacheEntry = {
      policySignature,
      results: mergedResults,
      collectedAt: collectedAt || existing?.collectedAt || nowIso,
      updatedAt: nowIso,
    };

    dashboardTelemetryRamCache.set(cleanKey, nextEntry);

    let persistedToPg = false;
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      try {
        await ensureUserDashboardTelemetryCacheTable();
        await pool.query(
          `INSERT INTO user_dashboard_telemetry_cache (user_key, policy_signature, results, collected_at, updated_at)
           VALUES ($1, $2, $3::jsonb, $4::timestamptz, CURRENT_TIMESTAMP)
           ON CONFLICT (user_key)
           DO UPDATE SET policy_signature = EXCLUDED.policy_signature,
                         results = EXCLUDED.results,
                         collected_at = EXCLUDED.collected_at,
                         updated_at = CURRENT_TIMESTAMP`,
          [cleanKey, policySignature, JSON.stringify(mergedResults), nextEntry.collectedAt]
        );
        persistedToPg = true;
      } catch (e: any) {
        console.warn('[DB] mergeUserDashboardTelemetryCacheInDb pg warning:', e?.message || e);
      }
    }

    if (!persistedToPg) {
      try {
        const store = loadFallbackStore();
        if (!store.user_dashboard_telemetry_cache || typeof store.user_dashboard_telemetry_cache !== 'object') {
          store.user_dashboard_telemetry_cache = {};
        }
        store.user_dashboard_telemetry_cache[cleanKey] = nextEntry;
        saveFallbackStore(store);
      } catch (e: any) {
        console.warn('[DB] mergeUserDashboardTelemetryCacheInDb fallback warning:', e?.message || e);
      }
    }
  });
}

export async function pruneUserDashboardTelemetryCacheInDb(
  userKey: string,
  keepInstanceIds: string[]
): Promise<void> {
  const cleanKey = String(userKey || '').trim().toLowerCase().slice(0, 160);
  if (!cleanKey) return;
  const keepSet = new Set(keepInstanceIds);

  await enqueueDashboardTelemetryWrite(cleanKey, async () => {
    const existing = dashboardTelemetryRamCache.get(cleanKey) || loadFallbackStore().user_dashboard_telemetry_cache?.[cleanKey] || null;
    if (!existing || !existing.results) return;
    const nextResults: Record<string, any> = {};
    let removedAny = false;
    for (const [k, v] of Object.entries(existing.results)) {
      if (keepSet.has(k)) {
        nextResults[k] = v;
      } else {
        removedAny = true;
      }
    }
    if (!removedAny) return;

    const nextEntry: UserDashboardTelemetryCacheEntry = {
      policySignature: String(existing.policySignature || ''),
      results: nextResults,
      collectedAt: existing.collectedAt || null,
      updatedAt: new Date().toISOString(),
    };
    dashboardTelemetryRamCache.set(cleanKey, nextEntry);

    try {
      const store = loadFallbackStore();
      if (!store.user_dashboard_telemetry_cache || typeof store.user_dashboard_telemetry_cache !== 'object') {
        store.user_dashboard_telemetry_cache = {};
      }
      store.user_dashboard_telemetry_cache[cleanKey] = nextEntry;
      saveFallbackStore(store);
    } catch {}

    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      try {
        await ensureUserDashboardTelemetryCacheTable();
        await pool.query(
          `UPDATE user_dashboard_telemetry_cache SET results = $2::jsonb, updated_at = CURRENT_TIMESTAMP WHERE user_key = $1`,
          [cleanKey, JSON.stringify(nextResults)]
        );
      } catch {}
    }
  });
}

export async function deleteUserDashboardTelemetryCacheFromDb(userKey: string): Promise<void> {
  const cleanKey = String(userKey || '').trim().toLowerCase().slice(0, 160);
  if (!cleanKey) return;

  await enqueueDashboardTelemetryWrite(cleanKey, async () => {
    dashboardTelemetryRamCache.delete(cleanKey);
    try {
      const store = loadFallbackStore();
      if (store.user_dashboard_telemetry_cache && Object.prototype.hasOwnProperty.call(store.user_dashboard_telemetry_cache, cleanKey)) {
        delete store.user_dashboard_telemetry_cache[cleanKey];
        saveFallbackStore(store);
      }
    } catch {}

    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      try {
        await ensureUserDashboardTelemetryCacheTable();
        await pool.query(`DELETE FROM user_dashboard_telemetry_cache WHERE user_key = $1`, [cleanKey]);
      } catch {}
    }
  });
}

// ============================================================================
// MANAGEENGINE SDP ASSETS PERSISTENT CACHE, SYNC SETTINGS & CUSTODY HISTORY
// ============================================================================

export interface ManageEngineAssetSyncSettingsRecord {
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
}

export interface ManageEngineAssetCustodyHistoryRecord {
  id: string;
  connectorId: string;
  assetId: string;
  assetTag: string;
  assetName: string;
  timestamp: string | null;
  timestampMs: number | null;
  displayTime: string;
  action: string;
  changedBy: string;
  fieldName: string;
  fromValue: string;
  toValue: string;
  isOwnershipChange: boolean;
  source: string;
  details: string;
}

const meAssetsSyncSettingsRamCache = new Map<string, ManageEngineAssetSyncSettingsRecord>();
const meAssetsWriteQueue = new Map<string, Promise<void>>();
let meAssetsTablesEnsured = false;

function buildDefaultMeSyncSettings(connectorId: string): ManageEngineAssetSyncSettingsRecord {
  return {
    connectorId,
    autoSyncEnabled: true,
    syncIntervalMinutes: 15,
    maxRetryAttempts: 3,
    lastSyncStartedAt: null,
    lastSyncCompletedAt: null,
    lastSyncStatus: 'idle',
    lastSyncTrigger: 'auto',
    lastSyncError: null,
    lastSyncDurationMs: 0,
    lastSyncedCount: 0,
    totalAvailableInSdp: 0,
    consecutiveFailures: 0,
    nextSyncAt: null,
    updatedBy: null,
    updatedAt: new Date().toISOString(),
  };
}

function enqueueMeAssetsWrite(connectorId: string, task: () => Promise<void>): Promise<void> {
  const key = String(connectorId || '__default__').trim();
  const prev = meAssetsWriteQueue.get(key) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(task)
    .finally(() => {
      if (meAssetsWriteQueue.get(key) === next) {
        meAssetsWriteQueue.delete(key);
      }
    });
  meAssetsWriteQueue.set(key, next);
  return next;
}

async function ensureManageEngineAssetsTables(): Promise<void> {
  if (meAssetsTablesEnsured || !isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS manageengine_asset_sync_settings (
      connector_id VARCHAR(128) PRIMARY KEY,
      auto_sync_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      sync_interval_minutes INTEGER NOT NULL DEFAULT 15,
      max_retry_attempts INTEGER NOT NULL DEFAULT 3,
      last_sync_started_at TIMESTAMP WITH TIME ZONE,
      last_sync_completed_at TIMESTAMP WITH TIME ZONE,
      last_sync_status VARCHAR(32) NOT NULL DEFAULT 'idle',
      last_sync_trigger VARCHAR(32) NOT NULL DEFAULT 'auto',
      last_sync_error TEXT,
      last_sync_duration_ms INTEGER NOT NULL DEFAULT 0,
      last_synced_count INTEGER NOT NULL DEFAULT 0,
      total_available_in_sdp INTEGER NOT NULL DEFAULT 0,
      consecutive_failures INTEGER NOT NULL DEFAULT 0,
      next_sync_at TIMESTAMP WITH TIME ZONE,
      updated_by VARCHAR(128),
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS manageengine_assets_cache (
      id VARCHAR(256) PRIMARY KEY,
      connector_id VARCHAR(128) NOT NULL,
      asset_id VARCHAR(128) NOT NULL,
      name TEXT NOT NULL,
      asset_tag TEXT NOT NULL DEFAULT '',
      barcode TEXT NOT NULL DEFAULT '',
      serial_number TEXT NOT NULL DEFAULT '',
      asset_type TEXT NOT NULL DEFAULT '',
      product_name TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      state_name TEXT NOT NULL DEFAULT '',
      state_bucket VARCHAR(32) NOT NULL DEFAULT 'other',
      assigned_user_id VARCHAR(160) NOT NULL DEFAULT '__unassigned__',
      assigned_user_name TEXT NOT NULL DEFAULT 'Unassigned',
      assigned_user_email TEXT NOT NULL DEFAULT '',
      is_assigned BOOLEAN NOT NULL DEFAULT FALSE,
      department TEXT NOT NULL DEFAULT '',
      site TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      ip_address TEXT NOT NULL DEFAULT '',
      mac_address TEXT NOT NULL DEFAULT '',
      updated_at_ms BIGINT,
      payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      first_seen_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      last_synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      is_active BOOLEAN NOT NULL DEFAULT TRUE
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS manageengine_asset_custody_history (
      id VARCHAR(256) PRIMARY KEY,
      connector_id VARCHAR(128) NOT NULL,
      asset_id VARCHAR(128) NOT NULL,
      asset_tag TEXT NOT NULL DEFAULT '',
      asset_name TEXT NOT NULL DEFAULT '',
      event_time TIMESTAMP WITH TIME ZONE,
      event_time_ms BIGINT,
      display_time TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL DEFAULT 'Updated',
      changed_by TEXT NOT NULL DEFAULT 'System',
      field_name TEXT NOT NULL DEFAULT '',
      from_value TEXT NOT NULL DEFAULT '',
      to_value TEXT NOT NULL DEFAULT '',
      is_ownership_change BOOLEAN NOT NULL DEFAULT FALSE,
      source VARCHAR(48) NOT NULL DEFAULT 'sdp_audit',
      details TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  meAssetsTablesEnsured = true;
}

function normalizeMeSyncSettingsRow(connectorId: string, row: any): ManageEngineAssetSyncSettingsRecord {
  const base = buildDefaultMeSyncSettings(connectorId);
  if (!row || typeof row !== 'object') return base;
  const intervalRaw = Number(row.sync_interval_minutes ?? row.syncIntervalMinutes ?? base.syncIntervalMinutes);
  const retriesRaw = Number(row.max_retry_attempts ?? row.maxRetryAttempts ?? base.maxRetryAttempts);
  const statusRaw = String(row.last_sync_status ?? row.lastSyncStatus ?? 'idle').trim();
  const triggerRaw = String(row.last_sync_trigger ?? row.lastSyncTrigger ?? 'auto').trim();
  return {
    connectorId,
    autoSyncEnabled:
      row.auto_sync_enabled !== undefined
        ? Boolean(row.auto_sync_enabled)
        : row.autoSyncEnabled !== undefined
        ? Boolean(row.autoSyncEnabled)
        : true,
    syncIntervalMinutes:
      Number.isFinite(intervalRaw) && intervalRaw >= 0
        ? Math.min(1440, Math.round(intervalRaw))
        : 15,
    maxRetryAttempts:
      Number.isFinite(retriesRaw) && retriesRaw >= 1 ? Math.min(5, Math.round(retriesRaw)) : 3,
    lastSyncStartedAt:
      row.last_sync_started_at || row.lastSyncStartedAt
        ? new Date(row.last_sync_started_at || row.lastSyncStartedAt).toISOString()
        : null,
    lastSyncCompletedAt:
      row.last_sync_completed_at || row.lastSyncCompletedAt
        ? new Date(row.last_sync_completed_at || row.lastSyncCompletedAt).toISOString()
        : null,
    lastSyncStatus: (['idle', 'running', 'success', 'partial', 'error'].includes(statusRaw)
      ? statusRaw
      : 'idle') as ManageEngineAssetSyncSettingsRecord['lastSyncStatus'],
    lastSyncTrigger: (['auto', 'manual', 'startup'].includes(triggerRaw)
      ? triggerRaw
      : 'auto') as ManageEngineAssetSyncSettingsRecord['lastSyncTrigger'],
    lastSyncError: row.last_sync_error ?? row.lastSyncError ?? null,
    lastSyncDurationMs: Math.max(0, Number(row.last_sync_duration_ms ?? row.lastSyncDurationMs ?? 0) || 0),
    lastSyncedCount: Math.max(0, Number(row.last_synced_count ?? row.lastSyncedCount ?? 0) || 0),
    totalAvailableInSdp: Math.max(
      0,
      Number(row.total_available_in_sdp ?? row.totalAvailableInSdp ?? 0) || 0
    ),
    consecutiveFailures: Math.max(
      0,
      Number(row.consecutive_failures ?? row.consecutiveFailures ?? 0) || 0
    ),
    nextSyncAt:
      row.next_sync_at || row.nextSyncAt
        ? new Date(row.next_sync_at || row.nextSyncAt).toISOString()
        : null,
    updatedBy: row.updated_by ?? row.updatedBy ?? null,
    updatedAt:
      row.updated_at || row.updatedAt
        ? new Date(row.updated_at || row.updatedAt).toISOString()
        : new Date().toISOString(),
  };
}

export async function getManageEngineAssetSyncSettingsFromDb(
  connectorId: string
): Promise<ManageEngineAssetSyncSettingsRecord> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return buildDefaultMeSyncSettings('default');

  const ram = meAssetsSyncSettingsRamCache.get(cleanId);
  if (ram) return ram;

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureManageEngineAssetsTables();
      const res = await pool.query(
        `SELECT * FROM manageengine_asset_sync_settings WHERE connector_id = $1 LIMIT 1`,
        [cleanId]
      );
      if (res.rows.length > 0) {
        const normalized = normalizeMeSyncSettingsRow(cleanId, res.rows[0]);
        meAssetsSyncSettingsRamCache.set(cleanId, normalized);
        return normalized;
      }
    } catch (e: any) {
      console.warn('[DB] getManageEngineAssetSyncSettingsFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const raw = store.manageengine_asset_sync_settings?.[cleanId];
  const normalized = normalizeMeSyncSettingsRow(cleanId, raw);
  meAssetsSyncSettingsRamCache.set(cleanId, normalized);
  return normalized;
}

const ME_ASSETS_RAM_TTL_MS = 30_000;
const ME_ASSETS_COUNT_TTL_MS = 15_000;
const meAssetsCacheRamCache = new Map<string, { assets: any[]; lastSyncedAt: string | null; expiresAt: number }>();
const meAssetsCountRamCache = new Map<string, { count: number; expiresAt: number }>();

export async function upsertManageEngineAssetSyncSettingsInDb(
  connectorId: string,
  patch: Partial<ManageEngineAssetSyncSettingsRecord>
): Promise<ManageEngineAssetSyncSettingsRecord> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return buildDefaultMeSyncSettings('default');

  let result = buildDefaultMeSyncSettings(cleanId);
  await enqueueMeAssetsWrite(`sync-settings:${cleanId}`, async () => {
    const current = await getManageEngineAssetSyncSettingsFromDb(cleanId);
    const merged = normalizeMeSyncSettingsRow(cleanId, {
      ...current,
      ...patch,
      connectorId: cleanId,
      updatedAt: new Date().toISOString(),
    });
    result = merged;
    meAssetsSyncSettingsRamCache.set(cleanId, merged);

    let persistedToPg = false;
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      try {
        await ensureManageEngineAssetsTables();
        await pool.query(
          `INSERT INTO manageengine_asset_sync_settings (
             connector_id, auto_sync_enabled, sync_interval_minutes, max_retry_attempts,
             last_sync_started_at, last_sync_completed_at, last_sync_status, last_sync_trigger,
             last_sync_error, last_sync_duration_ms, last_synced_count, total_available_in_sdp,
             consecutive_failures, next_sync_at, updated_by, updated_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,CURRENT_TIMESTAMP)
           ON CONFLICT (connector_id) DO UPDATE SET
             auto_sync_enabled = EXCLUDED.auto_sync_enabled,
             sync_interval_minutes = EXCLUDED.sync_interval_minutes,
             max_retry_attempts = EXCLUDED.max_retry_attempts,
             last_sync_started_at = EXCLUDED.last_sync_started_at,
             last_sync_completed_at = EXCLUDED.last_sync_completed_at,
             last_sync_status = EXCLUDED.last_sync_status,
             last_sync_trigger = EXCLUDED.last_sync_trigger,
             last_sync_error = EXCLUDED.last_sync_error,
             last_sync_duration_ms = EXCLUDED.last_sync_duration_ms,
             last_synced_count = EXCLUDED.last_synced_count,
             total_available_in_sdp = EXCLUDED.total_available_in_sdp,
             consecutive_failures = EXCLUDED.consecutive_failures,
             next_sync_at = EXCLUDED.next_sync_at,
             updated_by = EXCLUDED.updated_by,
             updated_at = CURRENT_TIMESTAMP`,
          [
            merged.connectorId,
            merged.autoSyncEnabled,
            merged.syncIntervalMinutes,
            merged.maxRetryAttempts,
            merged.lastSyncStartedAt,
            merged.lastSyncCompletedAt,
            merged.lastSyncStatus,
            merged.lastSyncTrigger,
            merged.lastSyncError,
            merged.lastSyncDurationMs,
            merged.lastSyncedCount,
            merged.totalAvailableInSdp,
            merged.consecutiveFailures,
            merged.nextSyncAt,
            merged.updatedBy,
          ]
        );
        persistedToPg = true;
      } catch (e: any) {
        console.warn('[DB] upsertManageEngineAssetSyncSettingsInDb pg warning:', e?.message || e);
      }
    }

    if (!persistedToPg) {
      try {
        const store = loadFallbackStore();
        if (!store.manageengine_asset_sync_settings || typeof store.manageengine_asset_sync_settings !== 'object') {
          store.manageengine_asset_sync_settings = {};
        }
        store.manageengine_asset_sync_settings[cleanId] = merged;
        saveFallbackStore(store);
      } catch (e: any) {
        console.warn('[DB] upsertManageEngineAssetSyncSettingsInDb fallback warning:', e?.message || e);
      }
    }
  });
  return result;
}

export async function getManageEngineAssetsCacheCountFromDb(connectorId: string): Promise<number> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return 0;

  const cachedCount = meAssetsCountRamCache.get(cleanId);
  if (cachedCount && cachedCount.expiresAt > Date.now()) {
    return cachedCount.count;
  }

  const cachedAssets = meAssetsCacheRamCache.get(cleanId);
  if (cachedAssets && cachedAssets.expiresAt > Date.now()) {
    const cnt = cachedAssets.assets.length;
    meAssetsCountRamCache.set(cleanId, { count: cnt, expiresAt: Date.now() + ME_ASSETS_COUNT_TTL_MS });
    return cnt;
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureManageEngineAssetsTables();
      const res = await pool.query(
        `SELECT COUNT(*)::int AS cnt FROM manageengine_assets_cache WHERE connector_id = $1 AND is_active = TRUE`,
        [cleanId]
      );
      const cnt = Number(res.rows[0]?.cnt || 0);
      meAssetsCountRamCache.set(cleanId, { count: cnt, expiresAt: Date.now() + ME_ASSETS_COUNT_TTL_MS });
      return cnt;
    } catch (e: any) {
      console.warn('[DB] getManageEngineAssetsCacheCountFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const rows = Array.isArray(store.manageengine_assets_cache?.[cleanId])
    ? store.manageengine_assets_cache[cleanId]
    : [];
  let cnt = 0;
  for (const r of rows) {
    if (!r || r.isActive === false) continue;
    const payload = r.payload && typeof r.payload === 'object' ? r.payload : r;
    if (payload && payload.id) cnt++;
  }
  meAssetsCountRamCache.set(cleanId, { count: cnt, expiresAt: Date.now() + ME_ASSETS_COUNT_TTL_MS });
  return cnt;
}

export async function getManageEngineAssetsCacheFromDb(connectorId: string): Promise<{
  assets: any[];
  lastSyncedAt: string | null;
}> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return { assets: [], lastSyncedAt: null };

  const ram = meAssetsCacheRamCache.get(cleanId);
  if (ram && ram.expiresAt > Date.now()) {
    return { assets: ram.assets, lastSyncedAt: ram.lastSyncedAt };
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureManageEngineAssetsTables();
      const res = await pool.query(
        `SELECT payload, last_synced_at
         FROM manageengine_assets_cache
         WHERE connector_id = $1 AND is_active = TRUE
         ORDER BY updated_at_ms DESC NULLS LAST, name ASC`,
        [cleanId]
      );
      let latestIso: string | null = null;
      const assets: any[] = [];
      for (const row of res.rows) {
        const parsed =
          typeof row.payload === 'string'
            ? JSON.parse(row.payload)
            : row.payload && typeof row.payload === 'object'
            ? row.payload
            : null;
        if (parsed && parsed.id) {
          assets.push(parsed);
        }
        if (row.last_synced_at) {
          const iso = new Date(row.last_synced_at).toISOString();
          if (!latestIso || iso > latestIso) latestIso = iso;
        }
      }
      meAssetsCacheRamCache.set(cleanId, { assets, lastSyncedAt: latestIso, expiresAt: Date.now() + ME_ASSETS_RAM_TTL_MS });
      meAssetsCountRamCache.set(cleanId, { count: assets.length, expiresAt: Date.now() + ME_ASSETS_COUNT_TTL_MS });
      return { assets, lastSyncedAt: latestIso };
    } catch (e: any) {
      console.warn('[DB] getManageEngineAssetsCacheFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const rows = Array.isArray(store.manageengine_assets_cache?.[cleanId])
    ? store.manageengine_assets_cache[cleanId]
    : [];
  let latestIso: string | null = null;
  const assets: any[] = [];
  for (const r of rows) {
    if (!r || r.isActive === false) continue;
    const payload = r.payload && typeof r.payload === 'object' ? r.payload : r;
    if (payload && payload.id) assets.push(payload);
    const ts = r.lastSyncedAt || r.last_synced_at;
    if (ts && (!latestIso || ts > latestIso)) latestIso = ts;
  }
  meAssetsCacheRamCache.set(cleanId, { assets, lastSyncedAt: latestIso, expiresAt: Date.now() + ME_ASSETS_RAM_TTL_MS });
  meAssetsCountRamCache.set(cleanId, { count: assets.length, expiresAt: Date.now() + ME_ASSETS_COUNT_TTL_MS });
  return { assets, lastSyncedAt: latestIso };
}

export async function upsertManageEngineAssetsCacheInDb(
  connectorId: string,
  assets: any[],
  opts?: { markMissingInactive?: boolean }
): Promise<{ upsertedCount: number; syncedAt: string }> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  const nowIso = new Date().toISOString();
  if (!cleanId || !Array.isArray(assets) || assets.length === 0) {
    return { upsertedCount: 0, syncedAt: nowIso };
  }

  const normalizedMap = new Map<string, any>();
  for (const asset of assets) {
    const aid = String(asset?.id || '').trim();
    if (!aid) continue;
    normalizedMap.set(aid, asset);
  }
  const uniqueAssets = Array.from(normalizedMap.values());
  if (uniqueAssets.length === 0) {
    return { upsertedCount: 0, syncedAt: nowIso };
  }

  await enqueueMeAssetsWrite(`assets:${cleanId}`, async () => {
    meAssetsCacheRamCache.delete(cleanId);
    meAssetsCountRamCache.delete(cleanId);

    // 1. Persist atomically to PostgreSQL in batched multi-row inserts (100 rows per statement)
    let persistedToPg = false;
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      const client = await pool.connect();
      try {
        await ensureManageEngineAssetsTables();
        await client.query('BEGIN');

        const CHUNK = 100;
        for (let i = 0; i < uniqueAssets.length; i += CHUNK) {
          const chunk = uniqueAssets.slice(i, i + CHUNK);
          const params: any[] = [nowIso];
          const valuePlaceholders: string[] = [];
          for (const a of chunk) {
            const base = params.length;
            params.push(
              `${cleanId}::${a.id}`,
              cleanId,
              a.id,
              String(a.name || '').slice(0, 500),
              String(a.assetTag || '').slice(0, 250),
              String(a.barcode || '').slice(0, 250),
              String(a.serialNumber || '').slice(0, 250),
              String(a.assetType || '').slice(0, 250),
              String(a.productName || '').slice(0, 250),
              String(a.category || '').slice(0, 250),
              String(a.state?.name || '').slice(0, 120),
              String(a.state?.bucket || 'other').slice(0, 32),
              String(a.assignedUser?.id || '__unassigned__').slice(0, 160),
              String(a.assignedUser?.name || 'Unassigned').slice(0, 250),
              String(a.assignedUser?.email || '').slice(0, 250),
              Boolean(a.assignedUser?.isAssigned),
              String(a.department || '').slice(0, 250),
              String(a.site || '').slice(0, 250),
              String(a.location || '').slice(0, 250),
              String(a.ipAddress || '').slice(0, 120),
              String(a.macAddress || '').slice(0, 120),
              typeof a.updatedAtMs === 'number' && Number.isFinite(a.updatedAtMs) ? Math.round(a.updatedAtMs) : null,
              JSON.stringify(a)
            );
            valuePlaceholders.push(
              `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11},$${base + 12},$${base + 13},$${base + 14},$${base + 15},$${base + 16},$${base + 17},$${base + 18},$${base + 19},$${base + 20},$${base + 21},$${base + 22},$${base + 23}::jsonb,$1,$1,TRUE)`
            );
          }

          await client.query(
            `INSERT INTO manageengine_assets_cache (
               id, connector_id, asset_id, name, asset_tag, barcode, serial_number,
               asset_type, product_name, category, state_name, state_bucket,
               assigned_user_id, assigned_user_name, assigned_user_email, is_assigned,
               department, site, location, ip_address, mac_address, updated_at_ms,
               payload, first_seen_at, last_synced_at, is_active
             ) VALUES ${valuePlaceholders.join(',')}
             ON CONFLICT (id) DO UPDATE SET
               name = EXCLUDED.name,
               asset_tag = EXCLUDED.asset_tag,
               barcode = EXCLUDED.barcode,
               serial_number = EXCLUDED.serial_number,
               asset_type = EXCLUDED.asset_type,
               product_name = EXCLUDED.product_name,
               category = EXCLUDED.category,
               state_name = EXCLUDED.state_name,
               state_bucket = EXCLUDED.state_bucket,
               assigned_user_id = EXCLUDED.assigned_user_id,
               assigned_user_name = EXCLUDED.assigned_user_name,
               assigned_user_email = EXCLUDED.assigned_user_email,
               is_assigned = EXCLUDED.is_assigned,
               department = EXCLUDED.department,
               site = EXCLUDED.site,
               location = EXCLUDED.location,
               ip_address = EXCLUDED.ip_address,
               mac_address = EXCLUDED.mac_address,
               updated_at_ms = EXCLUDED.updated_at_ms,
               payload = EXCLUDED.payload,
               last_synced_at = EXCLUDED.last_synced_at,
               is_active = TRUE`,
            params
          );
        }

        if (opts?.markMissingInactive) {
          const activeIds = uniqueAssets.map((a) => String(a.id));
          await client.query(
            `UPDATE manageengine_assets_cache
             SET is_active = FALSE
             WHERE connector_id = $1 AND NOT (asset_id = ANY($2::text[]))`,
            [cleanId, activeIds]
          );
        }

        await client.query('COMMIT');
        persistedToPg = true;
      } catch (e: any) {
        await client.query('ROLLBACK').catch(() => {});
        console.warn('[DB] upsertManageEngineAssetsCacheInDb pg error:', e?.message || e);
      } finally {
        client.release();
      }
    }

    // 2. Persist to FallbackStore ONLY when PostgreSQL is unavailable (avoids bloating database_store.json & blocking event loop)
    if (!persistedToPg) {
      try {
        const store = loadFallbackStore();
        if (!store.manageengine_assets_cache || typeof store.manageengine_assets_cache !== 'object') {
          store.manageengine_assets_cache = {};
        }
        const existingList = Array.isArray(store.manageengine_assets_cache[cleanId])
          ? store.manageengine_assets_cache[cleanId]
          : [];
        const existingById = new Map<string, any>();
        for (const row of existingList) {
          const aid = String(row?.assetId || row?.payload?.id || row?.id || '').trim();
          if (aid) existingById.set(aid, row);
        }

        if (opts?.markMissingInactive) {
          for (const [aid, row] of existingById.entries()) {
            if (!normalizedMap.has(aid)) {
              row.isActive = false;
            }
          }
        }

        for (const asset of uniqueAssets) {
          const prev = existingById.get(asset.id);
          existingById.set(asset.id, {
            id: `${cleanId}::${asset.id}`,
            connectorId: cleanId,
            assetId: asset.id,
            lastSyncedAt: nowIso,
            firstSeenAt: prev?.firstSeenAt || nowIso,
            isActive: true,
            payload: asset,
          });
        }

        store.manageengine_assets_cache[cleanId] = Array.from(existingById.values());
        saveFallbackStore(store);
      } catch (e: any) {
        console.warn('[DB] upsertManageEngineAssetsCacheInDb fallback warning:', e?.message || e);
      }
    }

    meAssetsCacheRamCache.delete(cleanId);
    meAssetsCountRamCache.delete(cleanId);
  });

  return { upsertedCount: uniqueAssets.length, syncedAt: nowIso };
}

export async function appendManageEngineAssetCustodyEventsInDb(
  connectorId: string,
  events: ManageEngineAssetCustodyHistoryRecord[]
): Promise<void> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId || !Array.isArray(events) || events.length === 0) return;

  const dedupedMap = new Map<string, ManageEngineAssetCustodyHistoryRecord>();
  for (const ev of events) {
    if (!ev || !ev.id) continue;
    dedupedMap.set(String(ev.id).slice(0, 256), ev);
  }
  const uniqueEvents = Array.from(dedupedMap.values());
  if (uniqueEvents.length === 0) return;

  await enqueueMeAssetsWrite(`custody:${cleanId}`, async () => {
    let persistedToPg = false;
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      const client = await pool.connect();
      try {
        await ensureManageEngineAssetsTables();
        await client.query('BEGIN');
        const CHUNK = 100;
        for (let i = 0; i < uniqueEvents.length; i += CHUNK) {
          const chunk = uniqueEvents.slice(i, i + CHUNK);
          const params: any[] = [cleanId];
          const valuePlaceholders: string[] = [];
          for (const ev of chunk) {
            const base = params.length;
            params.push(
              String(ev.id).slice(0, 256),
              String(ev.assetId || '').slice(0, 128),
              String(ev.assetTag || '').slice(0, 250),
              String(ev.assetName || '').slice(0, 400),
              ev.timestamp || null,
              typeof ev.timestampMs === 'number' && Number.isFinite(ev.timestampMs) ? Math.round(ev.timestampMs) : null,
              String(ev.displayTime || '').slice(0, 160),
              String(ev.action || 'Updated').slice(0, 160),
              String(ev.changedBy || 'System').slice(0, 200),
              String(ev.fieldName || '').slice(0, 200),
              String(ev.fromValue || '').slice(0, 400),
              String(ev.toValue || '').slice(0, 400),
              Boolean(ev.isOwnershipChange),
              String(ev.source || 'sdp_audit').slice(0, 48),
              String(ev.details || '').slice(0, 2000)
            );
            valuePlaceholders.push(
              `($${base + 1},$1,$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11},$${base + 12},$${base + 13},$${base + 14},$${base + 15})`
            );
          }
          await client.query(
            `INSERT INTO manageengine_asset_custody_history (
               id, connector_id, asset_id, asset_tag, asset_name,
               event_time, event_time_ms, display_time, action, changed_by,
               field_name, from_value, to_value, is_ownership_change, source, details
             ) VALUES ${valuePlaceholders.join(',')}
             ON CONFLICT (id) DO UPDATE SET
               asset_tag = COALESCE(NULLIF(EXCLUDED.asset_tag, ''), manageengine_asset_custody_history.asset_tag),
               asset_name = COALESCE(NULLIF(EXCLUDED.asset_name, ''), manageengine_asset_custody_history.asset_name),
               from_value = COALESCE(NULLIF(EXCLUDED.from_value, ''), manageengine_asset_custody_history.from_value),
               to_value = COALESCE(NULLIF(EXCLUDED.to_value, ''), manageengine_asset_custody_history.to_value),
               is_ownership_change = manageengine_asset_custody_history.is_ownership_change OR EXCLUDED.is_ownership_change,
               details = COALESCE(NULLIF(EXCLUDED.details, ''), manageengine_asset_custody_history.details)`,
            params
          );
        }
        await client.query('COMMIT');
        persistedToPg = true;
      } catch (e: any) {
        await client.query('ROLLBACK').catch(() => {});
        console.warn('[DB] appendManageEngineAssetCustodyEventsInDb pg warning:', e?.message || e);
      } finally {
        client.release();
      }
    }

    if (!persistedToPg) {
      try {
        const store = loadFallbackStore();
        if (!store.manageengine_asset_custody_history || typeof store.manageengine_asset_custody_history !== 'object') {
          store.manageengine_asset_custody_history = {};
        }
        const existing = Array.isArray(store.manageengine_asset_custody_history[cleanId])
          ? store.manageengine_asset_custody_history[cleanId]
          : [];
        const byId = new Map<string, ManageEngineAssetCustodyHistoryRecord>();
        for (const r of existing) {
          if (r && r.id) byId.set(r.id, r);
        }
        for (const ev of uniqueEvents) {
          byId.set(ev.id, ev);
        }
        const nextList = Array.from(byId.values()).sort(
          (a, b) => (b.timestampMs ?? 0) - (a.timestampMs ?? 0)
        );
        store.manageengine_asset_custody_history[cleanId] = nextList.slice(0, 25000);
        saveFallbackStore(store);
      } catch (e: any) {
        console.warn('[DB] appendManageEngineAssetCustodyEventsInDb fallback warning:', e?.message || e);
      }
    }
  });
}

export async function getManageEngineAssetCustodyEventsFromDb(
  connectorId: string,
  assetId: string
): Promise<ManageEngineAssetCustodyHistoryRecord[]> {
  const cleanConn = String(connectorId || '').trim().slice(0, 128);
  const cleanAsset = String(assetId || '').trim().slice(0, 128);
  if (!cleanConn || !cleanAsset) return [];

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureManageEngineAssetsTables();
      const res = await pool.query(
        `SELECT id, connector_id, asset_id, asset_tag, asset_name, event_time, event_time_ms,
                display_time, action, changed_by, field_name, from_value, to_value,
                is_ownership_change, source, details
         FROM manageengine_asset_custody_history
         WHERE connector_id = $1 AND asset_id = $2
         ORDER BY event_time_ms DESC NULLS LAST, created_at DESC`,
        [cleanConn, cleanAsset]
      );
      return res.rows.map((r: any) => ({
        id: String(r.id),
        connectorId: String(r.connector_id),
        assetId: String(r.asset_id),
        assetTag: String(r.asset_tag || ''),
        assetName: String(r.asset_name || ''),
        timestamp: r.event_time ? new Date(r.event_time).toISOString() : null,
        timestampMs: r.event_time_ms !== null && r.event_time_ms !== undefined ? Number(r.event_time_ms) : null,
        displayTime: String(r.display_time || ''),
        action: String(r.action || 'Updated'),
        changedBy: String(r.changed_by || 'System'),
        fieldName: String(r.field_name || ''),
        fromValue: String(r.from_value || ''),
        toValue: String(r.to_value || ''),
        isOwnershipChange: Boolean(r.is_ownership_change),
        source: String(r.source || 'sdp_audit'),
        details: String(r.details || ''),
      }));
    } catch (e: any) {
      console.warn('[DB] getManageEngineAssetCustodyEventsFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const list = Array.isArray(store.manageengine_asset_custody_history?.[cleanConn])
    ? store.manageengine_asset_custody_history[cleanConn]
    : [];
  return list
    .filter((r: any) => r && String(r.assetId) === cleanAsset)
    .sort((a: any, b: any) => (b.timestampMs ?? 0) - (a.timestampMs ?? 0));
}

export async function getManageEngineCustodySummaryByConnectorFromDb(
  connectorId: string
): Promise<Record<string, { pastHolders: string[]; transferCount: number }>> {
  const cleanConn = String(connectorId || '').trim().slice(0, 128);
  if (!cleanConn) return {};

  const buildSummary = (rows: Array<{ assetId: string; fromValue: string; toValue: string }>) => {
    const out: Record<string, { holderSet: Set<string>; transferCount: number }> = {};
    const addHolder = (aid: string, val: string) => {
      const v = String(val || '').trim();
      if (!v || /^(none|unassigned|-|null|n\/a)$/i.test(v)) return;
      if (!out[aid]) out[aid] = { holderSet: new Set(), transferCount: 0 };
      out[aid].holderSet.add(v);
    };
    for (const r of rows) {
      const aid = String(r.assetId || '').trim();
      if (!aid) continue;
      if (!out[aid]) out[aid] = { holderSet: new Set(), transferCount: 0 };
      out[aid].transferCount++;
      addHolder(aid, r.fromValue);
      addHolder(aid, r.toValue);
    }
    const finalMap: Record<string, { pastHolders: string[]; transferCount: number }> = {};
    for (const [aid, entry] of Object.entries(out)) {
      finalMap[aid] = {
        pastHolders: Array.from(entry.holderSet),
        transferCount: entry.transferCount,
      };
    }
    return finalMap;
  };

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureManageEngineAssetsTables();
      const res = await pool.query(
        `SELECT asset_id, from_value, to_value
         FROM manageengine_asset_custody_history
         WHERE connector_id = $1 AND is_ownership_change = TRUE
         ORDER BY event_time_ms DESC NULLS LAST`,
        [cleanConn]
      );
      return buildSummary(
        res.rows.map((r: any) => ({
          assetId: String(r.asset_id || ''),
          fromValue: String(r.from_value || ''),
          toValue: String(r.to_value || ''),
        }))
      );
    } catch (e: any) {
      console.warn('[DB] getManageEngineCustodySummaryByConnectorFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const list = Array.isArray(store.manageengine_asset_custody_history?.[cleanConn])
    ? store.manageengine_asset_custody_history[cleanConn]
    : [];
  return buildSummary(
    list
      .filter((r: any) => r && r.isOwnershipChange)
      .map((r: any) => ({
        assetId: String(r.assetId || ''),
        fromValue: String(r.fromValue || ''),
        toValue: String(r.toValue || ''),
      }))
  );
}

// ============================================================================
// Imagicle Direct Backend SOAP — PostgreSQL Historical Storage & Incremental Sync
// ============================================================================

export interface ImagicleSyncSettingsRecord {
  connectorId: string;
  autoSyncEnabled: boolean;
  syncIntervalMinutes: number;
  initialBackfillDays: number;
  maxRetryAttempts: number;
  lastSyncStartedAt: string | null;
  lastSyncCompletedAt: string | null;
  lastSyncStatus: 'idle' | 'running' | 'success' | 'error';
  lastSyncMode: 'incremental' | 'full';
  lastSyncTrigger: 'auto' | 'manual' | 'startup';
  lastSyncError: string | null;
  lastSyncDurationMs: number;
  lastSyncedNewCount: number;
  totalStoredCalls: number;
  totalStoredSummarySnapshots: number;
  watermarkCallMs: number | null;
  earliestCallMs: number | null;
  lastSourceLabel: string;
  lastIsSummaryOnly: boolean;
  consecutiveFailures: number;
  nextSyncAt: string | null;
  parserRevision: number;
  cdrTimezoneMode: 'auto' | 'panel' | 'utc';
  updatedBy: string | null;
  updatedAt: string;
}

export interface ImagicleStoredSummarySnapshotRecord {
  id: string;
  connectorId: string;
  windowKey: string;
  fromMs: number;
  toMs: number;
  operationName: string;
  sourceLabel: string;
  rowsCount: number;
  rows: any[];
  syncedAtMs: number;
  syncedAt: string;
}

const imagicleWriteQueue = new Map<string, Promise<unknown>>();
const imagicleSyncSettingsRamCache = new Map<string, ImagicleSyncSettingsRecord>();
let imagicleTablesEnsured = false;

function enqueueImagicleWrite<T>(key: string, task: () => Promise<T>): Promise<T> {
  const prev = imagicleWriteQueue.get(key) || Promise.resolve();
  const next = prev.catch(() => undefined).then(task);
  imagicleWriteQueue.set(key, next);
  next.finally(() => {
    if (imagicleWriteQueue.get(key) === next) {
      imagicleWriteQueue.delete(key);
    }
  });
  return next;
}

function buildDefaultImagicleSyncSettings(connectorId: string): ImagicleSyncSettingsRecord {
  return {
    connectorId,
    autoSyncEnabled: true,
    syncIntervalMinutes: 15,
    initialBackfillDays: 90,
    maxRetryAttempts: 3,
    lastSyncStartedAt: null,
    lastSyncCompletedAt: null,
    lastSyncStatus: 'idle',
    lastSyncMode: 'incremental',
    lastSyncTrigger: 'auto',
    lastSyncError: null,
    lastSyncDurationMs: 0,
    lastSyncedNewCount: 0,
    totalStoredCalls: 0,
    totalStoredSummarySnapshots: 0,
    watermarkCallMs: null,
    earliestCallMs: null,
    lastSourceLabel: '',
    lastIsSummaryOnly: false,
    consecutiveFailures: 0,
    nextSyncAt: null,
    parserRevision: 0,
    cdrTimezoneMode: 'auto',
    updatedBy: null,
    updatedAt: new Date().toISOString(),
  };
}

function normalizeImagicleSyncSettingsRow(connectorId: string, row: any): ImagicleSyncSettingsRecord {
  const base = buildDefaultImagicleSyncSettings(connectorId);
  if (!row || typeof row !== 'object') return base;
  const intervalRaw = Number(row.sync_interval_minutes ?? row.syncIntervalMinutes ?? base.syncIntervalMinutes);
  const backfillRaw = Number(row.initial_backfill_days ?? row.initialBackfillDays ?? base.initialBackfillDays);
  const retriesRaw = Number(row.max_retry_attempts ?? row.maxRetryAttempts ?? base.maxRetryAttempts);
  const statusRaw = String(row.last_sync_status ?? row.lastSyncStatus ?? 'idle').trim();
  const modeRaw = String(row.last_sync_mode ?? row.lastSyncMode ?? 'incremental').trim();
  const triggerRaw = String(row.last_sync_trigger ?? row.lastSyncTrigger ?? 'auto').trim();
  const wmRaw = row.watermark_call_ms ?? row.watermarkCallMs;
  const earliestRaw = row.earliest_call_ms ?? row.earliestCallMs;

  return {
    connectorId,
    autoSyncEnabled:
      row.auto_sync_enabled !== undefined
        ? Boolean(row.auto_sync_enabled)
        : row.autoSyncEnabled !== undefined
        ? Boolean(row.autoSyncEnabled)
        : true,
    syncIntervalMinutes:
      Number.isFinite(intervalRaw) && intervalRaw >= 0
        ? Math.min(1440, Math.round(intervalRaw))
        : 15,
    initialBackfillDays:
      Number.isFinite(backfillRaw) && backfillRaw >= 1
        ? Math.min(365, Math.round(backfillRaw))
        : 90,
    maxRetryAttempts:
      Number.isFinite(retriesRaw) && retriesRaw >= 1 ? Math.min(5, Math.round(retriesRaw)) : 3,
    lastSyncStartedAt:
      row.last_sync_started_at || row.lastSyncStartedAt
        ? new Date(row.last_sync_started_at || row.lastSyncStartedAt).toISOString()
        : null,
    lastSyncCompletedAt:
      row.last_sync_completed_at || row.lastSyncCompletedAt
        ? new Date(row.last_sync_completed_at || row.lastSyncCompletedAt).toISOString()
        : null,
    lastSyncStatus: (['idle', 'running', 'success', 'error'].includes(statusRaw)
      ? statusRaw
      : 'idle') as ImagicleSyncSettingsRecord['lastSyncStatus'],
    lastSyncMode: (modeRaw === 'full' ? 'full' : 'incremental') as ImagicleSyncSettingsRecord['lastSyncMode'],
    lastSyncTrigger: (['auto', 'manual', 'startup'].includes(triggerRaw)
      ? triggerRaw
      : 'auto') as ImagicleSyncSettingsRecord['lastSyncTrigger'],
    lastSyncError: row.last_sync_error ?? row.lastSyncError ?? null,
    lastSyncDurationMs: Math.max(0, Number(row.last_sync_duration_ms ?? row.lastSyncDurationMs ?? 0) || 0),
    lastSyncedNewCount: Math.max(0, Number(row.last_synced_new_count ?? row.lastSyncedNewCount ?? 0) || 0),
    totalStoredCalls: Math.max(0, Number(row.total_stored_calls ?? row.totalStoredCalls ?? 0) || 0),
    totalStoredSummarySnapshots: Math.max(
      0,
      Number(row.total_stored_summary_snapshots ?? row.totalStoredSummarySnapshots ?? 0) || 0
    ),
    watermarkCallMs:
      wmRaw !== null && wmRaw !== undefined && Number.isFinite(Number(wmRaw)) && Number(wmRaw) > 0
        ? Number(wmRaw)
        : null,
    earliestCallMs:
      earliestRaw !== null && earliestRaw !== undefined && Number.isFinite(Number(earliestRaw)) && Number(earliestRaw) > 0
        ? Number(earliestRaw)
        : null,
    lastSourceLabel: String(row.last_source_label ?? row.lastSourceLabel ?? ''),
    lastIsSummaryOnly: Boolean(row.last_is_summary_only ?? row.lastIsSummaryOnly ?? false),
    consecutiveFailures: Math.max(0, Number(row.consecutive_failures ?? row.consecutiveFailures ?? 0) || 0),
    nextSyncAt:
      row.next_sync_at || row.nextSyncAt
        ? new Date(row.next_sync_at || row.nextSyncAt).toISOString()
        : null,
    parserRevision: Math.max(0, Number(row.parser_revision ?? row.parserRevision ?? 0) || 0),
    cdrTimezoneMode: (() => {
      const tzRaw = String(row.cdr_timezone_mode ?? row.cdrTimezoneMode ?? 'auto').trim().toLowerCase();
      return tzRaw === 'utc' ? 'utc' : tzRaw === 'panel' ? 'panel' : 'auto';
    })(),
    updatedBy: row.updated_by ?? row.updatedBy ?? null,
    updatedAt:
      row.updated_at || row.updatedAt
        ? new Date(row.updated_at || row.updatedAt).toISOString()
        : new Date().toISOString(),
  };
}

async function ensureImagicleTables(): Promise<void> {
  if (imagicleTablesEnsured || !isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS imagicle_sync_settings (
      connector_id VARCHAR(128) PRIMARY KEY,
      auto_sync_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      sync_interval_minutes INTEGER NOT NULL DEFAULT 15,
      initial_backfill_days INTEGER NOT NULL DEFAULT 90,
      max_retry_attempts INTEGER NOT NULL DEFAULT 3,
      last_sync_started_at TIMESTAMP WITH TIME ZONE,
      last_sync_completed_at TIMESTAMP WITH TIME ZONE,
      last_sync_status VARCHAR(32) NOT NULL DEFAULT 'idle',
      last_sync_mode VARCHAR(32) NOT NULL DEFAULT 'incremental',
      last_sync_trigger VARCHAR(32) NOT NULL DEFAULT 'auto',
      last_sync_error TEXT,
      last_sync_duration_ms INTEGER NOT NULL DEFAULT 0,
      last_synced_new_count INTEGER NOT NULL DEFAULT 0,
      total_stored_calls INTEGER NOT NULL DEFAULT 0,
      total_stored_summary_snapshots INTEGER NOT NULL DEFAULT 0,
      watermark_call_ms BIGINT,
      earliest_call_ms BIGINT,
      last_source_label TEXT NOT NULL DEFAULT '',
      last_is_summary_only BOOLEAN NOT NULL DEFAULT FALSE,
      consecutive_failures INTEGER NOT NULL DEFAULT 0,
      next_sync_at TIMESTAMP WITH TIME ZONE,
      parser_revision INTEGER NOT NULL DEFAULT 0,
      cdr_timezone_mode VARCHAR(32) NOT NULL DEFAULT 'auto',
      updated_by VARCHAR(128),
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(
    `ALTER TABLE imagicle_sync_settings ADD COLUMN IF NOT EXISTS parser_revision INTEGER NOT NULL DEFAULT 0`
  );
  await pool.query(
    `ALTER TABLE imagicle_sync_settings ADD COLUMN IF NOT EXISTS cdr_timezone_mode VARCHAR(32) NOT NULL DEFAULT 'auto'`
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS imagicle_call_records (
      id VARCHAR(256) PRIMARY KEY,
      connector_id VARCHAR(128) NOT NULL,
      record_key VARCHAR(192) NOT NULL,
      started_at TIMESTAMP WITH TIME ZONE NOT NULL,
      started_at_ms BIGINT NOT NULL,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      ring_duration_sec INTEGER NOT NULL DEFAULT 0,
      caller_number TEXT NOT NULL DEFAULT '',
      caller_name TEXT NOT NULL DEFAULT '',
      caller_department TEXT NOT NULL DEFAULT '',
      callee_number TEXT NOT NULL DEFAULT '',
      callee_name TEXT NOT NULL DEFAULT '',
      callee_department TEXT NOT NULL DEFAULT '',
      owner_key TEXT NOT NULL DEFAULT '',
      owner_display_name TEXT NOT NULL DEFAULT '',
      owner_department TEXT NOT NULL DEFAULT '',
      direction VARCHAR(24) NOT NULL DEFAULT 'outbound',
      scope VARCHAR(24) NOT NULL DEFAULT 'external',
      status VARCHAR(24) NOT NULL DEFAULT 'answered',
      cost DOUBLE PRECISION NOT NULL DEFAULT 0,
      currency VARCHAR(16) NOT NULL DEFAULT '',
      trunk TEXT NOT NULL DEFAULT '',
      site TEXT NOT NULL DEFAULT '',
      payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      first_synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      last_synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS idx_imagicle_calls_conn_time ON imagicle_call_records(connector_id, started_at_ms DESC)`
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS imagicle_summary_snapshots (
      id VARCHAR(256) PRIMARY KEY,
      connector_id VARCHAR(128) NOT NULL,
      window_key VARCHAR(160) NOT NULL,
      from_ms BIGINT NOT NULL,
      to_ms BIGINT NOT NULL,
      operation_name TEXT NOT NULL DEFAULT '',
      source_label TEXT NOT NULL DEFAULT '',
      rows_count INTEGER NOT NULL DEFAULT 0,
      rows_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      synced_at_ms BIGINT NOT NULL,
      synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS idx_imagicle_summary_conn_time ON imagicle_summary_snapshots(connector_id, synced_at_ms DESC)`
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS imagicle_directory_cache (
      connector_id VARCHAR(128) PRIMARY KEY,
      users_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  imagicleTablesEnsured = true;
}

export async function getImagicleSyncSettingsFromDb(
  connectorId: string
): Promise<ImagicleSyncSettingsRecord> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return buildDefaultImagicleSyncSettings('default');

  const ram = imagicleSyncSettingsRamCache.get(cleanId);
  if (ram) return ram;

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureImagicleTables();
      const res = await pool.query(
        `SELECT * FROM imagicle_sync_settings WHERE connector_id = $1 LIMIT 1`,
        [cleanId]
      );
      if (res.rows.length > 0) {
        const normalized = normalizeImagicleSyncSettingsRow(cleanId, res.rows[0]);
        imagicleSyncSettingsRamCache.set(cleanId, normalized);
        return normalized;
      }
    } catch (e: any) {
      console.warn('[DB] getImagicleSyncSettingsFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const raw = store.imagicle_sync_settings?.[cleanId];
  const normalized = normalizeImagicleSyncSettingsRow(cleanId, raw);
  imagicleSyncSettingsRamCache.set(cleanId, normalized);
  return normalized;
}

export async function upsertImagicleSyncSettingsInDb(
  connectorId: string,
  patch: Partial<ImagicleSyncSettingsRecord>
): Promise<ImagicleSyncSettingsRecord> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return buildDefaultImagicleSyncSettings('default');

  let result = buildDefaultImagicleSyncSettings(cleanId);
  await enqueueImagicleWrite(`sync-settings:${cleanId}`, async () => {
    const current = await getImagicleSyncSettingsFromDb(cleanId);
    const merged = normalizeImagicleSyncSettingsRow(cleanId, {
      ...current,
      ...patch,
      connectorId: cleanId,
      updatedAt: new Date().toISOString(),
    });
    result = merged;
    imagicleSyncSettingsRamCache.set(cleanId, merged);

    let persistedToPg = false;
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      try {
        await ensureImagicleTables();
        await pool.query(
          `INSERT INTO imagicle_sync_settings (
             connector_id, auto_sync_enabled, sync_interval_minutes, initial_backfill_days, max_retry_attempts,
             last_sync_started_at, last_sync_completed_at, last_sync_status, last_sync_mode, last_sync_trigger,
             last_sync_error, last_sync_duration_ms, last_synced_new_count, total_stored_calls,
              total_stored_summary_snapshots, watermark_call_ms, earliest_call_ms, last_source_label,
               last_is_summary_only, consecutive_failures, next_sync_at, parser_revision, cdr_timezone_mode, updated_by, updated_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,CURRENT_TIMESTAMP)
           ON CONFLICT (connector_id) DO UPDATE SET
             auto_sync_enabled = EXCLUDED.auto_sync_enabled,
             sync_interval_minutes = EXCLUDED.sync_interval_minutes,
             initial_backfill_days = EXCLUDED.initial_backfill_days,
             max_retry_attempts = EXCLUDED.max_retry_attempts,
             last_sync_started_at = EXCLUDED.last_sync_started_at,
             last_sync_completed_at = EXCLUDED.last_sync_completed_at,
             last_sync_status = EXCLUDED.last_sync_status,
             last_sync_mode = EXCLUDED.last_sync_mode,
             last_sync_trigger = EXCLUDED.last_sync_trigger,
             last_sync_error = EXCLUDED.last_sync_error,
             last_sync_duration_ms = EXCLUDED.last_sync_duration_ms,
             last_synced_new_count = EXCLUDED.last_synced_new_count,
             total_stored_calls = EXCLUDED.total_stored_calls,
             total_stored_summary_snapshots = EXCLUDED.total_stored_summary_snapshots,
             watermark_call_ms = EXCLUDED.watermark_call_ms,
             earliest_call_ms = EXCLUDED.earliest_call_ms,
             last_source_label = EXCLUDED.last_source_label,
             last_is_summary_only = EXCLUDED.last_is_summary_only,
             consecutive_failures = EXCLUDED.consecutive_failures,
             next_sync_at = EXCLUDED.next_sync_at,
             parser_revision = EXCLUDED.parser_revision,
             cdr_timezone_mode = EXCLUDED.cdr_timezone_mode,
             updated_by = EXCLUDED.updated_by,
             updated_at = CURRENT_TIMESTAMP`,
          [
            merged.connectorId,
            merged.autoSyncEnabled,
            merged.syncIntervalMinutes,
            merged.initialBackfillDays,
            merged.maxRetryAttempts,
            merged.lastSyncStartedAt,
            merged.lastSyncCompletedAt,
            merged.lastSyncStatus,
            merged.lastSyncMode,
            merged.lastSyncTrigger,
            merged.lastSyncError,
            merged.lastSyncDurationMs,
            merged.lastSyncedNewCount,
            merged.totalStoredCalls,
            merged.totalStoredSummarySnapshots,
            merged.watermarkCallMs,
            merged.earliestCallMs,
            merged.lastSourceLabel,
            merged.lastIsSummaryOnly,
            merged.consecutiveFailures,
            merged.nextSyncAt,
            merged.parserRevision,
            merged.cdrTimezoneMode,
            merged.updatedBy,
          ]
        );
        persistedToPg = true;
      } catch (e: any) {
        console.warn('[DB] upsertImagicleSyncSettingsInDb pg warning:', e?.message || e);
      }
    }

    if (!persistedToPg) {
      try {
        const store = loadFallbackStore();
        if (!store.imagicle_sync_settings || typeof store.imagicle_sync_settings !== 'object') {
          store.imagicle_sync_settings = {};
        }
        store.imagicle_sync_settings[cleanId] = merged;
        saveFallbackStore(store);
      } catch (e: any) {
        console.warn('[DB] upsertImagicleSyncSettingsInDb fallback warning:', e?.message || e);
      }
    }
  });
  return result;
}

export async function getImagicleCallRecordsBoundsFromDb(connectorId: string): Promise<{
  totalCount: number;
  earliestCallMs: number | null;
  watermarkCallMs: number | null;
  storageBackend: 'postgresql' | 'local_store';
}> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) {
    return { totalCount: 0, earliestCallMs: null, watermarkCallMs: null, storageBackend: 'local_store' };
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureImagicleTables();
      const res = await pool.query(
        `SELECT COUNT(*)::int AS cnt, MIN(started_at_ms) AS min_ms, MAX(started_at_ms) AS max_ms
         FROM imagicle_call_records
         WHERE connector_id = $1`,
        [cleanId]
      );
      const row = res.rows[0] || {};
      return {
        totalCount: Number(row.cnt || 0),
        earliestCallMs: row.min_ms ? Number(row.min_ms) : null,
        watermarkCallMs: row.max_ms ? Number(row.max_ms) : null,
        storageBackend: 'postgresql',
      };
    } catch (e: any) {
      console.warn('[DB] getImagicleCallRecordsBoundsFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const list = Array.isArray(store.imagicle_call_records?.[cleanId])
    ? store.imagicle_call_records[cleanId]
    : [];
  let minMs: number | null = null;
  let maxMs: number | null = null;
  for (const r of list) {
    const ms = Number(r?.startedAtMs || 0);
    if (!Number.isFinite(ms) || ms <= 0) continue;
    if (minMs === null || ms < minMs) minMs = ms;
    if (maxMs === null || ms > maxMs) maxMs = ms;
  }
  return {
    totalCount: list.length,
    earliestCallMs: minMs,
    watermarkCallMs: maxMs,
    storageBackend: 'local_store',
  };
}

export async function cleanupImagicleSyntheticRecordsInRangeFromDb(
  connectorId: string,
  fromMs: number,
  toMs: number
): Promise<number> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId || !Number.isFinite(fromMs) || !Number.isFinite(toMs)) return 0;

  let deletedCount = 0;
  await enqueueImagicleWrite(`calls:${cleanId}`, async () => {
    let handledPg = false;
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      try {
        await ensureImagicleTables();
        const res = await pool.query(
          `DELETE FROM imagicle_call_records
           WHERE connector_id = $1
             AND record_key LIKE 'cdr_%'
             AND started_at_ms >= $2
             AND started_at_ms <= $3`,
          [cleanId, Math.floor(fromMs), Math.ceil(toMs)]
        );
        deletedCount = Number(res.rowCount || 0);
        handledPg = true;
      } catch (e: any) {
        console.warn('[DB] cleanupImagicleSyntheticRecordsInRangeFromDb pg warning:', e?.message || e);
      }
    }

    if (!handledPg) {
      const store = loadFallbackStore();
      const list = Array.isArray(store.imagicle_call_records?.[cleanId])
        ? store.imagicle_call_records[cleanId]
        : [];
      const kept = list.filter((r: any) => {
        const key = String(r?.id || '');
        const ms = Number(r?.startedAtMs || 0);
        const isSyntheticInRange = key.startsWith('cdr_') && ms >= fromMs && ms <= toMs;
        if (isSyntheticInRange) deletedCount++;
        return !isSyntheticInRange;
      });
      if (deletedCount > 0) {
        if (!store.imagicle_call_records || typeof store.imagicle_call_records !== 'object') {
          store.imagicle_call_records = {};
        }
        store.imagicle_call_records[cleanId] = kept;
        saveFallbackStore(store);
      }
    }
  });
  return deletedCount;
}

export async function cleanupAllImagicleSyntheticRecordsFromDb(connectorId: string): Promise<number> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return 0;

  let deletedCount = 0;
  await enqueueImagicleWrite(`calls:${cleanId}`, async () => {
    let handledPg = false;
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      try {
        await ensureImagicleTables();
        const res = await pool.query(
          `DELETE FROM imagicle_call_records
           WHERE connector_id = $1
             AND record_key LIKE 'cdr_%'`,
          [cleanId]
        );
        deletedCount = Number(res.rowCount || 0);
        handledPg = true;
      } catch (e: any) {
        console.warn('[DB] cleanupAllImagicleSyntheticRecordsFromDb pg warning:', e?.message || e);
      }
    }

    if (!handledPg) {
      const store = loadFallbackStore();
      const list = Array.isArray(store.imagicle_call_records?.[cleanId])
        ? store.imagicle_call_records[cleanId]
        : [];
      const kept = list.filter((r: any) => {
        const key = String(r?.id || '');
        const isSynthetic = key.startsWith('cdr_');
        if (isSynthetic) deletedCount++;
        return !isSynthetic;
      });
      if (deletedCount > 0) {
        if (!store.imagicle_call_records || typeof store.imagicle_call_records !== 'object') {
          store.imagicle_call_records = {};
        }
        store.imagicle_call_records[cleanId] = kept;
        saveFallbackStore(store);
      }
    }
  });
  return deletedCount;
}

export async function upsertImagicleCallRecordsInDb(
  connectorId: string,
  records: Array<{
    id: string;
    startedAt: string;
    startedAtMs: number;
    durationSec: number;
    ringDurationSec: number;
    callerNumber: string;
    callerName: string;
    callerDepartment: string;
    calleeNumber: string;
    calleeName: string;
    calleeDepartment: string;
    ownerKey: string;
    ownerDisplayName: string;
    ownerDepartment: string;
    direction: string;
    scope: string;
    status: string;
    cost: number;
    currency: string;
    trunk: string;
    site: string;
  }>
): Promise<{
  insertedCount: number;
  updatedCount: number;
  totalStoredCount: number;
  earliestCallMs: number | null;
  watermarkCallMs: number | null;
  storageBackend: 'postgresql' | 'local_store';
}> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) {
    return {
      insertedCount: 0,
      updatedCount: 0,
      totalStoredCount: 0,
      earliestCallMs: null,
      watermarkCallMs: null,
      storageBackend: 'local_store',
    };
  }

  let outcome = {
    insertedCount: 0,
    updatedCount: 0,
    totalStoredCount: 0,
    earliestCallMs: null as number | null,
    watermarkCallMs: null as number | null,
    storageBackend: 'local_store' as 'postgresql' | 'local_store',
  };

  await enqueueImagicleWrite(`calls:${cleanId}`, async () => {
    const dedupMap = new Map<string, (typeof records)[number]>();
    for (const r of records) {
      if (!r || !r.id || !Number.isFinite(r.startedAtMs) || r.startedAtMs <= 0) continue;
      const recKey = String(r.id).trim().slice(0, 190);
      dedupMap.set(recKey, { ...r, id: recKey });
    }
    const dedupList = Array.from(dedupMap.values());

    let persistedToPg = false;
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      const client = await pool.connect();
      try {
        await ensureImagicleTables();
        await client.query('BEGIN');

        let inserted = 0;
        let updated = 0;
        const BATCH_SIZE = 200;
        for (let i = 0; i < dedupList.length; i += BATCH_SIZE) {
          const batch = dedupList.slice(i, i + BATCH_SIZE);
          for (const r of batch) {
            const pk = `${cleanId}::${r.id}`.slice(0, 255);
            const res = await client.query(
              `INSERT INTO imagicle_call_records (
                 id, connector_id, record_key, started_at, started_at_ms, duration_sec, ring_duration_sec,
                 caller_number, caller_name, caller_department, callee_number, callee_name, callee_department,
                 owner_key, owner_display_name, owner_department, direction, scope, status, cost, currency,
                 trunk, site, payload, first_synced_at, last_synced_at
               ) VALUES (
                 $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24::jsonb,
                 CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
               )
               ON CONFLICT (id) DO UPDATE SET
                 started_at = EXCLUDED.started_at,
                 started_at_ms = EXCLUDED.started_at_ms,
                 duration_sec = EXCLUDED.duration_sec,
                 ring_duration_sec = EXCLUDED.ring_duration_sec,
                 caller_name = COALESCE(NULLIF(EXCLUDED.caller_name, ''), imagicle_call_records.caller_name),
                 caller_department = COALESCE(NULLIF(EXCLUDED.caller_department, ''), imagicle_call_records.caller_department),
                 callee_name = COALESCE(NULLIF(EXCLUDED.callee_name, ''), imagicle_call_records.callee_name),
                 callee_department = COALESCE(NULLIF(EXCLUDED.callee_department, ''), imagicle_call_records.callee_department),
                 owner_key = COALESCE(NULLIF(EXCLUDED.owner_key, ''), imagicle_call_records.owner_key),
                 owner_display_name = COALESCE(NULLIF(EXCLUDED.owner_display_name, ''), imagicle_call_records.owner_display_name),
                 owner_department = COALESCE(NULLIF(EXCLUDED.owner_department, ''), imagicle_call_records.owner_department),
                 direction = EXCLUDED.direction,
                 scope = EXCLUDED.scope,
                 status = EXCLUDED.status,
                 cost = EXCLUDED.cost,
                 currency = COALESCE(NULLIF(EXCLUDED.currency, ''), imagicle_call_records.currency),
                 trunk = COALESCE(NULLIF(EXCLUDED.trunk, ''), imagicle_call_records.trunk),
                 site = COALESCE(NULLIF(EXCLUDED.site, ''), imagicle_call_records.site),
                 payload = EXCLUDED.payload,
                 last_synced_at = CURRENT_TIMESTAMP
               RETURNING (xmax = 0) AS inserted`,
              [
                pk,
                cleanId,
                r.id,
                r.startedAt,
                r.startedAtMs,
                Math.max(0, Math.round(r.durationSec || 0)),
                Math.max(0, Math.round(r.ringDurationSec || 0)),
                String(r.callerNumber || ''),
                String(r.callerName || ''),
                String(r.callerDepartment || ''),
                String(r.calleeNumber || ''),
                String(r.calleeName || ''),
                String(r.calleeDepartment || ''),
                String(r.ownerKey || ''),
                String(r.ownerDisplayName || ''),
                String(r.ownerDepartment || ''),
                String(r.direction || 'outbound').slice(0, 24),
                String(r.scope || 'external').slice(0, 24),
                String(r.status || 'answered').slice(0, 24),
                Number.isFinite(r.cost) ? r.cost : 0,
                String(r.currency || '').slice(0, 16),
                String(r.trunk || ''),
                String(r.site || ''),
                JSON.stringify(r),
              ]
            );
            if (res.rows[0]?.inserted) inserted++;
            else updated++;
          }
        }

        const boundsRes = await client.query(
          `SELECT COUNT(*)::int AS cnt, MIN(started_at_ms) AS min_ms, MAX(started_at_ms) AS max_ms
           FROM imagicle_call_records
           WHERE connector_id = $1`,
          [cleanId]
        );
        await client.query('COMMIT');
        const b = boundsRes.rows[0] || {};
        outcome = {
          insertedCount: inserted,
          updatedCount: updated,
          totalStoredCount: Number(b.cnt || 0),
          earliestCallMs: b.min_ms ? Number(b.min_ms) : null,
          watermarkCallMs: b.max_ms ? Number(b.max_ms) : null,
          storageBackend: 'postgresql',
        };
        persistedToPg = true;
      } catch (e: any) {
        await client.query('ROLLBACK').catch(() => {});
        console.warn('[DB] upsertImagicleCallRecordsInDb pg warning:', e?.message || e);
      } finally {
        client.release();
      }
    }

    if (!persistedToPg) {
      const store = loadFallbackStore();
      if (!store.imagicle_call_records || typeof store.imagicle_call_records !== 'object') {
        store.imagicle_call_records = {};
      }
      const existing = Array.isArray(store.imagicle_call_records[cleanId])
        ? store.imagicle_call_records[cleanId]
        : [];
      const byId = new Map<string, any>();
      for (const row of existing) {
        if (row?.id) byId.set(String(row.id), row);
      }
      let inserted = 0;
      let updated = 0;
      for (const r of dedupList) {
        if (byId.has(r.id)) updated++;
        else inserted++;
        byId.set(r.id, r);
      }
      const merged = Array.from(byId.values())
        .sort((a, b) => Number(b.startedAtMs || 0) - Number(a.startedAtMs || 0))
        .slice(0, 100_000);
      store.imagicle_call_records[cleanId] = merged;
      saveFallbackStore(store);

      let minMs: number | null = null;
      let maxMs: number | null = null;
      for (const r of merged) {
        const ms = Number(r?.startedAtMs || 0);
        if (!Number.isFinite(ms) || ms <= 0) continue;
        if (minMs === null || ms < minMs) minMs = ms;
        if (maxMs === null || ms > maxMs) maxMs = ms;
      }
      outcome = {
        insertedCount: inserted,
        updatedCount: updated,
        totalStoredCount: merged.length,
        earliestCallMs: minMs,
        watermarkCallMs: maxMs,
        storageBackend: 'local_store',
      };
    }
  });

  return outcome;
}

export async function queryImagicleCallRecordsFromDb(
  connectorId: string,
  fromMs: number,
  toMs: number
): Promise<any[]> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return [];

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureImagicleTables();
      const res = await pool.query(
        `SELECT record_key, started_at, started_at_ms, duration_sec, ring_duration_sec,
                caller_number, caller_name, caller_department,
                callee_number, callee_name, callee_department,
                owner_key, owner_display_name, owner_department,
                direction, scope, status, cost, currency, trunk, site
         FROM imagicle_call_records
         WHERE connector_id = $1 AND started_at_ms >= $2 AND started_at_ms <= $3
         ORDER BY started_at_ms DESC
         LIMIT 200000`,
        [cleanId, Math.floor(fromMs), Math.ceil(toMs)]
      );
      return res.rows.map((r: any) => ({
        id: String(r.record_key || ''),
        startedAt: r.started_at ? new Date(r.started_at).toISOString() : new Date(Number(r.started_at_ms || 0)).toISOString(),
        startedAtMs: Number(r.started_at_ms || 0),
        durationSec: Number(r.duration_sec || 0),
        ringDurationSec: Number(r.ring_duration_sec || 0),
        callerNumber: String(r.caller_number || 'Unknown'),
        callerName: String(r.caller_name || r.caller_number || 'Unknown'),
        callerDepartment: String(r.caller_department || ''),
        calleeNumber: String(r.callee_number || 'Unknown'),
        calleeName: String(r.callee_name || r.callee_number || 'Unknown'),
        calleeDepartment: String(r.callee_department || ''),
        ownerKey: String(r.owner_key || 'unknown'),
        ownerDisplayName: String(r.owner_display_name || 'Unknown'),
        ownerDepartment: String(r.owner_department || ''),
        direction: String(r.direction || 'outbound'),
        scope: String(r.scope || 'external'),
        status: String(r.status || 'answered'),
        cost: Number(r.cost || 0),
        currency: String(r.currency || ''),
        trunk: String(r.trunk || ''),
        site: String(r.site || ''),
      }));
    } catch (e: any) {
      console.warn('[DB] queryImagicleCallRecordsFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const list = Array.isArray(store.imagicle_call_records?.[cleanId])
    ? store.imagicle_call_records[cleanId]
    : [];
  return list
    .filter((r: any) => {
      const ms = Number(r?.startedAtMs || 0);
      return ms >= fromMs && ms <= toMs;
    })
    .sort((a: any, b: any) => Number(b.startedAtMs || 0) - Number(a.startedAtMs || 0));
}

export interface ImagicleKnownHistoricalMember {
  extension: string;
  displayName: string;
  department: string;
}

/**
 * Extracts all historically known internal organization members (extension + name + department)
 * across the entire stored history of `imagicle_call_records` for a connector so selecting a
 * department in any date window also lists members who had 0 calls during that window.
 */
export async function getImagicleKnownMembersFromDb(
  connectorId: string
): Promise<ImagicleKnownHistoricalMember[]> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return [];

  const isInternalExt = (v: string) => /^[1-9]\d{1,4}$/.test(v);
  const memberMap = new Map<string, ImagicleKnownHistoricalMember>();
  const register = (rawExt: unknown, rawName: unknown, rawDept: unknown) => {
    const ext = String(rawExt || '').trim();
    if (!isInternalExt(ext)) return;
    const name = String(rawName || '').trim();
    const dept = String(rawDept || '').trim();
    const key = ext.toLowerCase();
    const prev = memberMap.get(key);
    if (!prev) {
      memberMap.set(key, {
        extension: ext,
        displayName: name && name !== 'Unknown' ? name : ext,
        department: dept,
      });
    } else {
      if ((!prev.displayName || prev.displayName === prev.extension) && name && name !== ext && name !== 'Unknown') {
        prev.displayName = name;
      }
      if (!prev.department && dept) {
        prev.department = dept;
      }
    }
  };

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureImagicleTables();
      const res = await pool.query(
        `SELECT ext, MAX(NULLIF(NULLIF(name, ''), 'Unknown')) AS display_name,
                MAX(NULLIF(dept, '')) AS department
         FROM (
           SELECT caller_number AS ext, caller_name AS name, caller_department AS dept
           FROM imagicle_call_records
           WHERE connector_id = $1 AND caller_number ~ '^[1-9][0-9]{1,4}$'
           UNION ALL
           SELECT callee_number AS ext, callee_name AS name, callee_department AS dept
           FROM imagicle_call_records
           WHERE connector_id = $1 AND callee_number ~ '^[1-9][0-9]{1,4}$'
         ) m
         GROUP BY ext
         LIMIT 20000`,
        [cleanId]
      );
      for (const r of res.rows) {
        register(r.ext, r.display_name, r.department);
      }
      return Array.from(memberMap.values());
    } catch (e: any) {
      console.warn('[DB] getImagicleKnownMembersFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const list = Array.isArray(store.imagicle_call_records?.[cleanId])
    ? store.imagicle_call_records[cleanId]
    : [];
  for (const r of list) {
    register(r?.callerNumber, r?.callerName, r?.callerDepartment);
    register(r?.calleeNumber, r?.calleeName, r?.calleeDepartment);
  }
  return Array.from(memberMap.values());
}

export async function upsertImagicleSummarySnapshotInDb(
  connectorId: string,
  input: {
    windowKey: string;
    fromMs: number;
    toMs: number;
    operationName: string;
    sourceLabel: string;
    rows: any[];
  }
): Promise<{ totalSnapshots: number }> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  const cleanWin = String(input.windowKey || 'default').trim().slice(0, 160);
  if (!cleanId) return { totalSnapshots: 0 };

  let totalSnapshots = 0;
  await enqueueImagicleWrite(`summary:${cleanId}`, async () => {
    const pk = `${cleanId}::${cleanWin}`.slice(0, 255);
    const syncedAtMs = Date.now();
    const syncedAtIso = new Date(syncedAtMs).toISOString();

    let persistedToPg = false;
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      try {
        await ensureImagicleTables();
        await pool.query(
          `INSERT INTO imagicle_summary_snapshots (
             id, connector_id, window_key, from_ms, to_ms, operation_name, source_label,
             rows_count, rows_json, synced_at_ms, synced_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,CURRENT_TIMESTAMP)
           ON CONFLICT (id) DO UPDATE SET
             from_ms = EXCLUDED.from_ms,
             to_ms = EXCLUDED.to_ms,
             operation_name = EXCLUDED.operation_name,
             source_label = EXCLUDED.source_label,
             rows_count = EXCLUDED.rows_count,
             rows_json = EXCLUDED.rows_json,
             synced_at_ms = EXCLUDED.synced_at_ms,
             synced_at = CURRENT_TIMESTAMP`,
          [
            pk,
            cleanId,
            cleanWin,
            Math.floor(input.fromMs),
            Math.ceil(input.toMs),
            String(input.operationName || ''),
            String(input.sourceLabel || ''),
            Array.isArray(input.rows) ? input.rows.length : 0,
            JSON.stringify(Array.isArray(input.rows) ? input.rows : []),
            syncedAtMs,
          ]
        );
        const cntRes = await pool.query(
          `SELECT COUNT(*)::int AS cnt FROM imagicle_summary_snapshots WHERE connector_id = $1`,
          [cleanId]
        );
        totalSnapshots = Number(cntRes.rows[0]?.cnt || 0);
        persistedToPg = true;
      } catch (e: any) {
        console.warn('[DB] upsertImagicleSummarySnapshotInDb pg warning:', e?.message || e);
      }
    }

    if (!persistedToPg) {
      const store = loadFallbackStore();
      if (!store.imagicle_summary_snapshots || typeof store.imagicle_summary_snapshots !== 'object') {
        store.imagicle_summary_snapshots = {};
      }
      const list = Array.isArray(store.imagicle_summary_snapshots[cleanId])
        ? store.imagicle_summary_snapshots[cleanId]
        : [];
      const filtered = list.filter((s: any) => s?.windowKey !== cleanWin);
      filtered.unshift({
        id: pk,
        connectorId: cleanId,
        windowKey: cleanWin,
        fromMs: Math.floor(input.fromMs),
        toMs: Math.ceil(input.toMs),
        operationName: String(input.operationName || ''),
        sourceLabel: String(input.sourceLabel || ''),
        rowsCount: Array.isArray(input.rows) ? input.rows.length : 0,
        rows: Array.isArray(input.rows) ? input.rows : [],
        syncedAtMs,
        syncedAt: syncedAtIso,
      });
      store.imagicle_summary_snapshots[cleanId] = filtered.slice(0, 60);
      saveFallbackStore(store);
      totalSnapshots = store.imagicle_summary_snapshots[cleanId].length;
    }
  });
  return { totalSnapshots };
}

export async function getImagicleSummarySnapshotFromDb(
  connectorId: string,
  windowKey: string
): Promise<ImagicleStoredSummarySnapshotRecord | null> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  const cleanWin = String(windowKey || '').trim().slice(0, 160);
  if (!cleanId || !cleanWin) return null;

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureImagicleTables();
      const res = await pool.query(
        `SELECT * FROM imagicle_summary_snapshots WHERE connector_id = $1 AND window_key = $2 LIMIT 1`,
        [cleanId, cleanWin]
      );
      if (res.rows.length > 0) {
        const r = res.rows[0];
        return {
          id: String(r.id || ''),
          connectorId: cleanId,
          windowKey: String(r.window_key || cleanWin),
          fromMs: Number(r.from_ms || 0),
          toMs: Number(r.to_ms || 0),
          operationName: String(r.operation_name || ''),
          sourceLabel: String(r.source_label || ''),
          rowsCount: Number(r.rows_count || 0),
          rows: Array.isArray(r.rows_json) ? r.rows_json : [],
          syncedAtMs: Number(r.synced_at_ms || 0),
          syncedAt: r.synced_at ? new Date(r.synced_at).toISOString() : new Date(Number(r.synced_at_ms || 0)).toISOString(),
        };
      }
    } catch (e: any) {
      console.warn('[DB] getImagicleSummarySnapshotFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const list = Array.isArray(store.imagicle_summary_snapshots?.[cleanId])
    ? store.imagicle_summary_snapshots[cleanId]
    : [];
  const hit = list.find((s: any) => s?.windowKey === cleanWin);
  if (!hit) return null;
  return {
    id: String(hit.id || ''),
    connectorId: cleanId,
    windowKey: String(hit.windowKey || cleanWin),
    fromMs: Number(hit.fromMs || 0),
    toMs: Number(hit.toMs || 0),
    operationName: String(hit.operationName || ''),
    sourceLabel: String(hit.sourceLabel || ''),
    rowsCount: Number(hit.rowsCount || 0),
    rows: Array.isArray(hit.rows) ? hit.rows : [],
    syncedAtMs: Number(hit.syncedAtMs || 0),
    syncedAt: String(hit.syncedAt || new Date().toISOString()),
  };
}

export async function getImagicleDirectoryCacheFromDb(connectorId: string): Promise<any[]> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return [];

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureImagicleTables();
      const res = await pool.query(
        `SELECT users_json FROM imagicle_directory_cache WHERE connector_id = $1 LIMIT 1`,
        [cleanId]
      );
      if (res.rows.length > 0 && Array.isArray(res.rows[0].users_json)) {
        return res.rows[0].users_json;
      }
    } catch (e: any) {
      console.warn('[DB] getImagicleDirectoryCacheFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  return Array.isArray(store.imagicle_directory_cache?.[cleanId])
    ? store.imagicle_directory_cache[cleanId]
    : [];
}

export async function saveImagicleDirectoryCacheInDb(
  connectorId: string,
  users: any[]
): Promise<void> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return;

  await enqueueImagicleWrite(`dir:${cleanId}`, async () => {
    const cleanUsers = Array.isArray(users) ? users : [];
    let persistedToPg = false;
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      try {
        await ensureImagicleTables();
        await pool.query(
          `INSERT INTO imagicle_directory_cache (connector_id, users_json, updated_at)
           VALUES ($1, $2::jsonb, CURRENT_TIMESTAMP)
           ON CONFLICT (connector_id) DO UPDATE SET
             users_json = EXCLUDED.users_json,
             updated_at = CURRENT_TIMESTAMP`,
          [cleanId, JSON.stringify(cleanUsers)]
        );
        persistedToPg = true;
      } catch (e: any) {
        console.warn('[DB] saveImagicleDirectoryCacheInDb pg warning:', e?.message || e);
      }
    }

    if (!persistedToPg) {
      const store = loadFallbackStore();
      if (!store.imagicle_directory_cache || typeof store.imagicle_directory_cache !== 'object') {
        store.imagicle_directory_cache = {};
      }
      store.imagicle_directory_cache[cleanId] = cleanUsers;
      saveFallbackStore(store);
    }
  });
}

export async function purgeImagicleConnectorCacheInDb(connectorId: string): Promise<void> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return;
  imagicleSyncSettingsRamCache.delete(cleanId);

  await enqueueImagicleWrite(`purge:${cleanId}`, async () => {
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      try {
        await ensureImagicleTables();
        await pool.query(`DELETE FROM imagicle_call_records WHERE connector_id = $1`, [cleanId]);
        await pool.query(`DELETE FROM imagicle_summary_snapshots WHERE connector_id = $1`, [cleanId]);
        await pool.query(`DELETE FROM imagicle_directory_cache WHERE connector_id = $1`, [cleanId]);
        await pool.query(`DELETE FROM imagicle_sync_settings WHERE connector_id = $1`, [cleanId]);
      } catch (e: any) {
        console.warn('[DB] purgeImagicleConnectorCacheInDb pg warning:', e?.message || e);
      }
    }
    try {
      const store = loadFallbackStore();
      if (store.imagicle_call_records) delete store.imagicle_call_records[cleanId];
      if (store.imagicle_summary_snapshots) delete store.imagicle_summary_snapshots[cleanId];
      if (store.imagicle_directory_cache) delete store.imagicle_directory_cache[cleanId];
      if (store.imagicle_sync_settings) delete store.imagicle_sync_settings[cleanId];
      saveFallbackStore(store);
    } catch {}
  });
}

// ============================================================================
// MANAGEENGINE SDP TICKETS PERSISTENT CACHE & CHUNKED SYNC STATE
// ============================================================================

export interface ManageEngineSdpTicketSyncStateRecord {
  connectorId: string;
  targetMaxTickets: number;
  status: 'idle' | 'syncing' | 'cooldown' | 'completed' | 'paused' | 'partial' | 'error';
  loadedCount: number;
  totalAvailableInSdp: number;
  currentPage: number;
  effectivePageSize: number;
  nextStartIndex: number;
  rateLimitPerMin: number;
  cooldownUntilMs: number | null;
  syncedSinceMs: number | null;
  lastError: string | null;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string;
}

const meSdpTicketsSyncStateRamCache = new Map<string, ManageEngineSdpTicketSyncStateRecord>();
const meSdpTicketsCacheRamCache = new Map<
  string,
  { tickets: any[]; lastSyncedAt: string | null; expiresAt: number }
>();
const meSdpTicketsCountRamCache = new Map<string, { count: number; expiresAt: number }>();
const meSdpTicketsWriteQueue = new Map<string, Promise<void>>();
let meSdpTicketsTablesEnsured = false;

function buildDefaultMeSdpTicketSyncState(connectorId: string): ManageEngineSdpTicketSyncStateRecord {
  return {
    connectorId,
    targetMaxTickets: 100,
    status: 'idle',
    loadedCount: 0,
    totalAvailableInSdp: 0,
    currentPage: 0,
    effectivePageSize: 100,
    nextStartIndex: 1,
    rateLimitPerMin: 150,
    cooldownUntilMs: null,
    syncedSinceMs: null,
    lastError: null,
    startedAt: null,
    completedAt: null,
    updatedAt: new Date().toISOString(),
  };
}

function enqueueMeSdpTicketsWrite(key: string, task: () => Promise<void>): Promise<void> {
  const prev = meSdpTicketsWriteQueue.get(key) || Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(task)
    .finally(() => {
      if (meSdpTicketsWriteQueue.get(key) === next) {
        meSdpTicketsWriteQueue.delete(key);
      }
    });
  meSdpTicketsWriteQueue.set(key, next);
  return next;
}

async function ensureManageEngineSdpTicketsTables(): Promise<void> {
  if (meSdpTicketsTablesEnsured || !isPostgresReady || !pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS manageengine_sdp_ticket_sync_state (
      connector_id VARCHAR(128) PRIMARY KEY,
      target_max_tickets INTEGER NOT NULL DEFAULT 100,
      status VARCHAR(32) NOT NULL DEFAULT 'idle',
      loaded_count INTEGER NOT NULL DEFAULT 0,
      total_available_in_sdp INTEGER NOT NULL DEFAULT 0,
      current_page INTEGER NOT NULL DEFAULT 0,
      effective_page_size INTEGER NOT NULL DEFAULT 100,
      next_start_index INTEGER NOT NULL DEFAULT 1,
      rate_limit_per_min INTEGER NOT NULL DEFAULT 150,
      cooldown_until_ms BIGINT,
      synced_since_ms BIGINT,
      last_error TEXT,
      started_at TIMESTAMP WITH TIME ZONE,
      completed_at TIMESTAMP WITH TIME ZONE,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS manageengine_sdp_tickets_cache (
      id VARCHAR(256) PRIMARY KEY,
      connector_id VARCHAR(128) NOT NULL,
      ticket_id VARCHAR(128) NOT NULL,
      created_at_ms BIGINT,
      last_updated_at_ms BIGINT,
      last_response_at_ms BIGINT,
      is_closed BOOLEAN NOT NULL DEFAULT FALSE,
      payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      last_synced_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(
    'CREATE INDEX IF NOT EXISTS idx_me_sdp_tickets_conn_created ON manageengine_sdp_tickets_cache(connector_id, created_at_ms DESC NULLS LAST, ticket_id DESC)'
  );
  await pool.query(
    'CREATE INDEX IF NOT EXISTS idx_me_sdp_tickets_conn_updated ON manageengine_sdp_tickets_cache(connector_id, last_updated_at_ms DESC NULLS LAST)'
  );
  meSdpTicketsTablesEnsured = true;
}

function normalizeMeSdpTicketSyncStateRow(
  connectorId: string,
  row: any
): ManageEngineSdpTicketSyncStateRecord {
  const base = buildDefaultMeSdpTicketSyncState(connectorId);
  if (!row || typeof row !== 'object') return base;
  const statusRaw = String(row.status ?? 'idle').trim();
  const allowedStatuses = new Set(['idle', 'syncing', 'cooldown', 'completed', 'paused', 'partial', 'error']);
  const rawTarget = Number(row.target_max_tickets ?? row.targetMaxTickets ?? 100);
  const rawRate = Number(row.rate_limit_per_min ?? row.rateLimitPerMin ?? 150);
  const rawPageSize = Number(row.effective_page_size ?? row.effectivePageSize ?? 100);
  const rawCooldown = row.cooldown_until_ms ?? row.cooldownUntilMs;
  const rawSyncedSince = row.synced_since_ms ?? row.syncedSinceMs;
  return {
    connectorId,
    targetMaxTickets: Number.isFinite(rawTarget) ? (rawTarget <= 0 ? -1 : Math.round(rawTarget)) : 100,
    status: (allowedStatuses.has(statusRaw)
      ? statusRaw
      : 'idle') as ManageEngineSdpTicketSyncStateRecord['status'],
    loadedCount: Math.max(0, Number(row.loaded_count ?? row.loadedCount ?? 0) || 0),
    totalAvailableInSdp: Math.max(
      0,
      Number(row.total_available_in_sdp ?? row.totalAvailableInSdp ?? 0) || 0
    ),
    currentPage: Math.max(0, Number(row.current_page ?? row.currentPage ?? 0) || 0),
    effectivePageSize:
      Number.isFinite(rawPageSize) && rawPageSize >= 25 ? Math.min(500, Math.round(rawPageSize)) : 100,
    nextStartIndex: Math.max(1, Number(row.next_start_index ?? row.nextStartIndex ?? 1) || 1),
    rateLimitPerMin:
      Number.isFinite(rawRate) && rawRate >= 30 ? Math.min(180, Math.round(rawRate)) : 150,
    cooldownUntilMs:
      rawCooldown !== null && rawCooldown !== undefined && Number.isFinite(Number(rawCooldown))
        ? Number(rawCooldown)
        : null,
    syncedSinceMs:
      rawSyncedSince !== null && rawSyncedSince !== undefined && Number.isFinite(Number(rawSyncedSince))
        ? Number(rawSyncedSince)
        : null,
    lastError: row.last_error ?? row.lastError ?? null,
    startedAt:
      row.started_at || row.startedAt
        ? new Date(row.started_at || row.startedAt).toISOString()
        : null,
    completedAt:
      row.completed_at || row.completedAt
        ? new Date(row.completed_at || row.completedAt).toISOString()
        : null,
    updatedAt:
      row.updated_at || row.updatedAt
        ? new Date(row.updated_at || row.updatedAt).toISOString()
        : new Date().toISOString(),
  };
}

export async function getManageEngineSdpTicketSyncStateFromDb(
  connectorId: string
): Promise<ManageEngineSdpTicketSyncStateRecord> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return buildDefaultMeSdpTicketSyncState('default');

  const ram = meSdpTicketsSyncStateRamCache.get(cleanId);
  if (ram) return ram;

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureManageEngineSdpTicketsTables();
      const res = await pool.query(
        `SELECT * FROM manageengine_sdp_ticket_sync_state WHERE connector_id = $1 LIMIT 1`,
        [cleanId]
      );
      if (res.rows.length > 0) {
        const normalized = normalizeMeSdpTicketSyncStateRow(cleanId, res.rows[0]);
        meSdpTicketsSyncStateRamCache.set(cleanId, normalized);
        return normalized;
      }
    } catch (e: any) {
      console.warn('[DB] getManageEngineSdpTicketSyncStateFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const raw = store.manageengine_sdp_ticket_sync_state?.[cleanId];
  const normalized = normalizeMeSdpTicketSyncStateRow(cleanId, raw);
  meSdpTicketsSyncStateRamCache.set(cleanId, normalized);
  return normalized;
}

export async function upsertManageEngineSdpTicketSyncStateInDb(
  connectorId: string,
  patch: Partial<ManageEngineSdpTicketSyncStateRecord>
): Promise<ManageEngineSdpTicketSyncStateRecord> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return buildDefaultMeSdpTicketSyncState('default');

  let result = buildDefaultMeSdpTicketSyncState(cleanId);
  await enqueueMeSdpTicketsWrite(`state:${cleanId}`, async () => {
    const current = await getManageEngineSdpTicketSyncStateFromDb(cleanId);
    const merged = normalizeMeSdpTicketSyncStateRow(cleanId, {
      ...current,
      ...patch,
      connectorId: cleanId,
      updatedAt: new Date().toISOString(),
    });
    result = merged;
    meSdpTicketsSyncStateRamCache.set(cleanId, merged);

    let persistedToPg = false;
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      try {
        await ensureManageEngineSdpTicketsTables();
        await pool.query(
          `INSERT INTO manageengine_sdp_ticket_sync_state (
             connector_id, target_max_tickets, status, loaded_count, total_available_in_sdp,
             current_page, effective_page_size, next_start_index, rate_limit_per_min,
             cooldown_until_ms, synced_since_ms, last_error, started_at, completed_at, updated_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,CURRENT_TIMESTAMP)
           ON CONFLICT (connector_id) DO UPDATE SET
             target_max_tickets = EXCLUDED.target_max_tickets,
             status = EXCLUDED.status,
             loaded_count = EXCLUDED.loaded_count,
             total_available_in_sdp = EXCLUDED.total_available_in_sdp,
             current_page = EXCLUDED.current_page,
             effective_page_size = EXCLUDED.effective_page_size,
             next_start_index = EXCLUDED.next_start_index,
             rate_limit_per_min = EXCLUDED.rate_limit_per_min,
             cooldown_until_ms = EXCLUDED.cooldown_until_ms,
             synced_since_ms = EXCLUDED.synced_since_ms,
             last_error = EXCLUDED.last_error,
             started_at = EXCLUDED.started_at,
             completed_at = EXCLUDED.completed_at,
             updated_at = CURRENT_TIMESTAMP`,
          [
            merged.connectorId,
            merged.targetMaxTickets,
            merged.status,
            merged.loadedCount,
            merged.totalAvailableInSdp,
            merged.currentPage,
            merged.effectivePageSize,
            merged.nextStartIndex,
            merged.rateLimitPerMin,
            merged.cooldownUntilMs,
            merged.syncedSinceMs,
            merged.lastError,
            merged.startedAt,
            merged.completedAt,
          ]
        );
        persistedToPg = true;
      } catch (e: any) {
        console.warn('[DB] upsertManageEngineSdpTicketSyncStateInDb pg warning:', e?.message || e);
      }
    }

    if (!persistedToPg) {
      try {
        const store = loadFallbackStore();
        if (!store.manageengine_sdp_ticket_sync_state || typeof store.manageengine_sdp_ticket_sync_state !== 'object') {
          store.manageengine_sdp_ticket_sync_state = {};
        }
        store.manageengine_sdp_ticket_sync_state[cleanId] = merged;
        saveFallbackStore(store);
      } catch {}
    }
  });

  return result;
}

export async function getManageEngineSdpTicketsCacheCountFromDb(connectorId: string): Promise<number> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return 0;

  const cachedCnt = meSdpTicketsCountRamCache.get(cleanId);
  if (cachedCnt && cachedCnt.expiresAt > Date.now()) {
    return cachedCnt.count;
  }

  const cachedRows = meSdpTicketsCacheRamCache.get(cleanId);
  if (cachedRows && cachedRows.expiresAt > Date.now()) {
    meSdpTicketsCountRamCache.set(cleanId, {
      count: cachedRows.tickets.length,
      expiresAt: Date.now() + 15_000,
    });
    return cachedRows.tickets.length;
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureManageEngineSdpTicketsTables();
      const res = await pool.query(
        `SELECT COUNT(*)::int AS cnt FROM manageengine_sdp_tickets_cache WHERE connector_id = $1`,
        [cleanId]
      );
      const cnt = Number(res.rows[0]?.cnt || 0);
      meSdpTicketsCountRamCache.set(cleanId, { count: cnt, expiresAt: Date.now() + 15_000 });
      return cnt;
    } catch (e: any) {
      console.warn('[DB] getManageEngineSdpTicketsCacheCountFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const rows = Array.isArray(store.manageengine_sdp_tickets_cache?.[cleanId])
    ? store.manageengine_sdp_tickets_cache[cleanId]
    : [];
  const cnt = rows.length;
  meSdpTicketsCountRamCache.set(cleanId, { count: cnt, expiresAt: Date.now() + 15_000 });
  return cnt;
}

export async function getManageEngineSdpTicketsCacheFromDb(
  connectorId: string,
  opts?: { limit?: number }
): Promise<{
  tickets: any[];
  totalCached: number;
  lastSyncedAt: string | null;
}> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return { tickets: [], totalCached: 0, lastSyncedAt: null };
  const limitNum =
    opts?.limit !== undefined && Number.isFinite(Number(opts.limit)) && Number(opts.limit) > 0
      ? Math.round(Number(opts.limit))
      : null;

  const ram = meSdpTicketsCacheRamCache.get(cleanId);
  if (ram && ram.expiresAt > Date.now()) {
    return {
      tickets: limitNum ? ram.tickets.slice(0, limitNum) : ram.tickets,
      totalCached: ram.tickets.length,
      lastSyncedAt: ram.lastSyncedAt,
    };
  }

  await ensurePostgresConnection();
  if (isPostgresReady && pool) {
    try {
      await ensureManageEngineSdpTicketsTables();
      const res = await pool.query(
        `SELECT payload, last_synced_at
         FROM manageengine_sdp_tickets_cache
         WHERE connector_id = $1
         ORDER BY created_at_ms DESC NULLS LAST, ticket_id DESC`,
        [cleanId]
      );
      let latestIso: string | null = null;
      const tickets: any[] = [];
      for (const row of res.rows) {
        const parsed =
          typeof row.payload === 'string'
            ? JSON.parse(row.payload)
            : row.payload && typeof row.payload === 'object'
            ? row.payload
            : null;
        if (parsed && parsed.id) {
          tickets.push(parsed);
        }
        if (row.last_synced_at) {
          const iso = new Date(row.last_synced_at).toISOString();
          if (!latestIso || iso > latestIso) latestIso = iso;
        }
      }
      // Keep at most 2 connectors in RAM cache to bound memory on large datasets
      if (meSdpTicketsCacheRamCache.size >= 2 && !meSdpTicketsCacheRamCache.has(cleanId)) {
        const oldestKey = meSdpTicketsCacheRamCache.keys().next().value;
        if (oldestKey) meSdpTicketsCacheRamCache.delete(oldestKey);
      }
      meSdpTicketsCacheRamCache.set(cleanId, {
        tickets,
        lastSyncedAt: latestIso,
        expiresAt: Date.now() + 25_000,
      });
      meSdpTicketsCountRamCache.set(cleanId, {
        count: tickets.length,
        expiresAt: Date.now() + 15_000,
      });
      return {
        tickets: limitNum ? tickets.slice(0, limitNum) : tickets,
        totalCached: tickets.length,
        lastSyncedAt: latestIso,
      };
    } catch (e: any) {
      console.warn('[DB] getManageEngineSdpTicketsCacheFromDb pg error:', e?.message || e);
    }
  }

  const store = loadFallbackStore();
  const rows = Array.isArray(store.manageengine_sdp_tickets_cache?.[cleanId])
    ? store.manageengine_sdp_tickets_cache[cleanId]
    : [];
  let latestIso: string | null = null;
  const tickets: any[] = [];
  for (const r of rows) {
    const payload = r?.payload && typeof r.payload === 'object' ? r.payload : r;
    if (payload && payload.id) tickets.push(payload);
    const ts = r?.lastSyncedAt || r?.last_synced_at;
    if (ts && (!latestIso || ts > latestIso)) latestIso = ts;
  }
  tickets.sort((a, b) => (b?.createdAtMs || 0) - (a?.createdAtMs || 0));
  meSdpTicketsCacheRamCache.set(cleanId, {
    tickets,
    lastSyncedAt: latestIso,
    expiresAt: Date.now() + 25_000,
  });
  meSdpTicketsCountRamCache.set(cleanId, {
    count: tickets.length,
    expiresAt: Date.now() + 15_000,
  });
  return {
    tickets: limitNum ? tickets.slice(0, limitNum) : tickets,
    totalCached: tickets.length,
    lastSyncedAt: latestIso,
  };
}

function hasApprovalPeople(a: any): boolean {
  if (!a || typeof a !== 'object') return false;
  return Boolean(
    (Array.isArray(a.pendingApprovers) && a.pendingApprovers.length > 0) ||
      (Array.isArray(a.approvedBy) && a.approvedBy.length > 0) ||
      (Array.isArray(a.rejectedBy) && a.rejectedBy.length > 0) ||
      (Array.isArray(a.approvers) && a.approvers.length > 0)
  );
}

function mergePreservedSdpTicketFields(prev: any, next: any): any {
  if (!prev || typeof prev !== 'object') return next;
  if (!next || typeof next !== 'object') return prev;
  const merged = { ...next };

  const prevRespMs =
    typeof prev.lastResponseAtMs === 'number' && Number.isFinite(prev.lastResponseAtMs)
      ? prev.lastResponseAtMs
      : 0;
  const nextRespMs =
    typeof next.lastResponseAtMs === 'number' && Number.isFinite(next.lastResponseAtMs)
      ? next.lastResponseAtMs
      : 0;
  const prevHasResp = Boolean(prevRespMs > 0 || prev.lastResponseAt || prev.lastResponseDisplay);
  const nextHasResp = Boolean(nextRespMs > 0 || next.lastResponseAt || next.lastResponseDisplay);

  if (prevHasResp && (!nextHasResp || (prevRespMs > 0 && prevRespMs > nextRespMs))) {
    merged.lastResponseAt = prev.lastResponseAt ?? merged.lastResponseAt ?? null;
    merged.lastResponseAtMs = prev.lastResponseAtMs ?? merged.lastResponseAtMs ?? null;
    merged.lastResponseDisplay = prev.lastResponseDisplay || merged.lastResponseDisplay || '';
    merged.lastResponseSource = prev.lastResponseSource || merged.lastResponseSource || 'none';
    merged.hasUnrepliedResponse = false;
  }

  if (prev.hasConversation) merged.hasConversation = true;
  if (prev.hasNotes) merged.hasNotes = true;
  if (merged.hasConversation) merged.hasUnrepliedResponse = false;

  const prevApp = prev.approvalStatus;
  const nextApp = next.approvalStatus;
  if (prevApp && !nextApp) {
    merged.approvalStatus = prevApp;
  } else if (prevApp && nextApp) {
    const sameOrUnknown =
      prevApp.state === nextApp.state || !nextApp.state || nextApp.state === 'unknown';
    if (sameOrUnknown && hasApprovalPeople(prevApp) && !hasApprovalPeople(nextApp)) {
      merged.approvalStatus = {
        ...prevApp,
        ...nextApp,
        state: nextApp.state && nextApp.state !== 'unknown' ? nextApp.state : prevApp.state,
        label: nextApp.label || prevApp.label,
        pendingApprovers: prevApp.pendingApprovers,
        approvedBy: prevApp.approvedBy,
        rejectedBy: prevApp.rejectedBy,
        approvers: prevApp.approvers,
        stageName: nextApp.stageName || prevApp.stageName,
        totalCount: nextApp.totalCount ?? prevApp.totalCount,
        approvedCount: nextApp.approvedCount ?? prevApp.approvedCount,
        pendingCount: nextApp.pendingCount ?? prevApp.pendingCount,
        rejectedCount: nextApp.rejectedCount ?? prevApp.rejectedCount,
      };
    }
  }

  return merged;
}

export async function upsertManageEngineSdpTicketsCacheInDb(
  connectorId: string,
  tickets: any[]
): Promise<{ upsertedCount: number; totalCached: number; syncedAt: string }> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  const nowIso = new Date().toISOString();
  if (!cleanId || !Array.isArray(tickets) || tickets.length === 0) {
    const existingCnt = cleanId ? await getManageEngineSdpTicketsCacheCountFromDb(cleanId) : 0;
    return { upsertedCount: 0, totalCached: existingCnt, syncedAt: nowIso };
  }

  const normalizedMap = new Map<string, any>();
  for (const tk of tickets) {
    const tid = String(tk?.id || '').trim();
    if (!tid) continue;
    normalizedMap.set(tid, tk);
  }
  const uniqueTickets = Array.from(normalizedMap.values());
  if (uniqueTickets.length === 0) {
    const existingCnt = await getManageEngineSdpTicketsCacheCountFromDb(cleanId);
    return { upsertedCount: 0, totalCached: existingCnt, syncedAt: nowIso };
  }

  let totalCached = uniqueTickets.length;

  await enqueueMeSdpTicketsWrite(`tickets:${cleanId}`, async () => {
    meSdpTicketsCacheRamCache.delete(cleanId);
    meSdpTicketsCountRamCache.delete(cleanId);

    let persistedToPg = false;
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      const client = await pool.connect();
      try {
        await ensureManageEngineSdpTicketsTables();
        await client.query('BEGIN');

        const CHUNK = 200;
        for (let i = 0; i < uniqueTickets.length; i += CHUNK) {
          const chunk = uniqueTickets.slice(i, i + CHUNK);
          const rowIds = chunk.map((tk) => `${cleanId}::${String(tk.id).slice(0, 128)}`);
          const existingPayloadByRowId = new Map<string, any>();
          try {
            const existRes = await client.query(
              `SELECT id, payload FROM manageengine_sdp_tickets_cache WHERE id = ANY($1::text[])`,
              [rowIds]
            );
            for (const row of existRes.rows) {
              const parsed =
                typeof row.payload === 'string'
                  ? JSON.parse(row.payload)
                  : row.payload && typeof row.payload === 'object'
                  ? row.payload
                  : null;
              if (parsed) existingPayloadByRowId.set(String(row.id), parsed);
            }
          } catch {
            // Non-fatal: proceed with incoming payloads if read-before-merge fails
          }

          const params: any[] = [nowIso];
          const placeholders: string[] = [];
          for (const tkRaw of chunk) {
            const rowId = `${cleanId}::${String(tkRaw.id).slice(0, 128)}`;
            const tk = mergePreservedSdpTicketFields(existingPayloadByRowId.get(rowId), tkRaw);
            const base = params.length;
            const createdMs =
              typeof tk.createdAtMs === 'number' && Number.isFinite(tk.createdAtMs)
                ? Math.round(tk.createdAtMs)
                : null;
            const updatedMs =
              typeof tk.lastUpdatedAtMs === 'number' && Number.isFinite(tk.lastUpdatedAtMs)
                ? Math.round(tk.lastUpdatedAtMs)
                : null;
            const respMs =
              typeof tk.lastResponseAtMs === 'number' && Number.isFinite(tk.lastResponseAtMs)
                ? Math.round(tk.lastResponseAtMs)
                : null;
            params.push(
              rowId,
              cleanId,
              String(tk.id).slice(0, 128),
              createdMs,
              updatedMs,
              respMs,
              Boolean(tk.status?.isClosed),
              JSON.stringify(tk)
            );
            placeholders.push(
              `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8}::jsonb,$1)`
            );
          }

          await client.query(
            `INSERT INTO manageengine_sdp_tickets_cache (
               id, connector_id, ticket_id, created_at_ms, last_updated_at_ms,
               last_response_at_ms, is_closed, payload, last_synced_at
             ) VALUES ${placeholders.join(',')}
             ON CONFLICT (id) DO UPDATE SET
               created_at_ms = COALESCE(EXCLUDED.created_at_ms, manageengine_sdp_tickets_cache.created_at_ms),
               last_updated_at_ms = COALESCE(EXCLUDED.last_updated_at_ms, manageengine_sdp_tickets_cache.last_updated_at_ms),
               last_response_at_ms = COALESCE(EXCLUDED.last_response_at_ms, manageengine_sdp_tickets_cache.last_response_at_ms),
               is_closed = EXCLUDED.is_closed,
               payload = EXCLUDED.payload,
               last_synced_at = EXCLUDED.last_synced_at`,
            params
          );
        }

        const cntRes = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM manageengine_sdp_tickets_cache WHERE connector_id = $1`,
          [cleanId]
        );
        totalCached = Number(cntRes.rows[0]?.cnt || uniqueTickets.length);
        await client.query('COMMIT');
        persistedToPg = true;
      } catch (e: any) {
        await client.query('ROLLBACK').catch(() => {});
        console.warn('[DB] upsertManageEngineSdpTicketsCacheInDb pg error:', e?.message || e);
      } finally {
        client.release();
      }
    }

    if (!persistedToPg) {
      try {
        const store = loadFallbackStore();
        if (!store.manageengine_sdp_tickets_cache || typeof store.manageengine_sdp_tickets_cache !== 'object') {
          store.manageengine_sdp_tickets_cache = {};
        }
        const existingList = Array.isArray(store.manageengine_sdp_tickets_cache[cleanId])
          ? store.manageengine_sdp_tickets_cache[cleanId]
          : [];
        const byId = new Map<string, any>();
        for (const row of existingList) {
          const tid = String(row?.ticketId || row?.payload?.id || row?.id || '').trim();
          if (tid) byId.set(tid, row);
        }
        for (const tk of uniqueTickets) {
          const prevRow = byId.get(String(tk.id));
          const mergedPayload = mergePreservedSdpTicketFields(prevRow?.payload, tk);
          byId.set(String(tk.id), {
            id: `${cleanId}::${tk.id}`,
            connectorId: cleanId,
            ticketId: String(tk.id),
            lastSyncedAt: nowIso,
            payload: mergedPayload,
          });
        }
        const mergedList = Array.from(byId.values()).sort(
          (a, b) => (b?.payload?.createdAtMs || 0) - (a?.payload?.createdAtMs || 0)
        );
        // Keep fallback JSON safely bounded to 25,000 tickets if PG is down
        store.manageengine_sdp_tickets_cache[cleanId] = mergedList.slice(0, 25_000);
        totalCached = store.manageengine_sdp_tickets_cache[cleanId].length;
        saveFallbackStore(store);
      } catch (e: any) {
        console.warn('[DB] upsertManageEngineSdpTicketsCacheInDb fallback warning:', e?.message || e);
      }
    }

    meSdpTicketsCacheRamCache.delete(cleanId);
    meSdpTicketsCountRamCache.set(cleanId, {
      count: totalCached,
      expiresAt: Date.now() + 15_000,
    });
  });

  return { upsertedCount: uniqueTickets.length, totalCached, syncedAt: nowIso };
}

export async function clearManageEngineSdpTicketsCacheInDb(connectorId: string): Promise<void> {
  const cleanId = String(connectorId || '').trim().slice(0, 128);
  if (!cleanId) return;
  meSdpTicketsCacheRamCache.delete(cleanId);
  meSdpTicketsCountRamCache.delete(cleanId);

  await enqueueMeSdpTicketsWrite(`tickets:${cleanId}`, async () => {
    await ensurePostgresConnection();
    if (isPostgresReady && pool) {
      try {
        await ensureManageEngineSdpTicketsTables();
        await pool.query(`DELETE FROM manageengine_sdp_tickets_cache WHERE connector_id = $1`, [cleanId]);
      } catch (e: any) {
        console.warn('[DB] clearManageEngineSdpTicketsCacheInDb pg warning:', e?.message || e);
      }
    }
    try {
      const store = loadFallbackStore();
      if (store.manageengine_sdp_tickets_cache) {
        delete store.manageengine_sdp_tickets_cache[cleanId];
        saveFallbackStore(store);
      }
    } catch {}
    meSdpTicketsCacheRamCache.delete(cleanId);
    meSdpTicketsCountRamCache.delete(cleanId);
  });
}





