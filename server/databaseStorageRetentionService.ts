import fs from 'fs';
import path from 'path';
import {
  getDbConfig,
  getPgPool,
  isPostgresConnected,
  ensurePostgresConnection,
  getLogRetentionConfig,
  saveLogRetentionConfig,
  loadFallbackStore,
  saveFallbackStore,
} from './db';
import type {
  DatabaseDatasetCategory,
  DatabaseDatasetPolicy,
  DatabaseDatasetStorageInfo,
  DatabaseDatasetTableRef,
  DatabaseStorageInventoryResponse,
  DatabaseStorageLocationInfo,
  DatabaseTableStorageInfo,
  DatasetPurgeResult,
} from '../src/types';

interface DatasetTableSpec {
  tableName: string;
  primaryKey: string;
  timestampExpr: string;
  timestampLabel: string;
  extraWhere?: string;
  inactiveOnlyWhere?: string;
  fallbackStoreKey?: string;
  fallbackTsField?: string;
}

interface DatasetDefinition {
  datasetId: string;
  category: DatabaseDatasetCategory;
  titleEn: string;
  titleFa: string;
  descriptionEn: string;
  descriptionFa: string;
  defaultRetentionDays: number;
  defaultMaxRows: number;
  defaultAutoPurgeEnabled: boolean;
  defaultInactiveOnly?: boolean;
  supportsInactiveOnly?: boolean;
  isAuditCore?: boolean;
  tables: DatasetTableSpec[];
}

export const DATABASE_RETENTION_DATASETS: DatasetDefinition[] = [
  {
    datasetId: 'imagicle_calls',
    category: 'voip_imagicle',
    titleEn: 'Imagicle VoIP Call Records (CDR)',
    titleFa: 'سوابق تماس‌های ایمجیکل (Imagicle CDR)',
    descriptionEn:
      'Historical telephone call detail records synchronized from Imagicle SOAP services for user/department analytics.',
    descriptionFa:
      'تاریخچه ریز تماس‌های تلفنی همگام‌سازی‌شده از وب‌سرویس SOAP ایمجیکل برای تحلیل عملکرد کاربران و واحدها.',
    defaultRetentionDays: 0,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    tables: [
      {
        tableName: 'imagicle_call_records',
        primaryKey: 'id',
        timestampExpr: 'started_at',
        timestampLabel: 'started_at',
      },
    ],
  },
  {
    datasetId: 'imagicle_snapshots',
    category: 'voip_imagicle',
    titleEn: 'Imagicle Summary Snapshots',
    titleFa: 'اسنپ‌شات‌های تجمیعی ایمجیکل',
    descriptionEn:
      'Aggregated summary windows fetched when Imagicle returns summary-mode statistics.',
    descriptionFa:
      'بسته‌های خلاصه آماری ذخیره‌شده هنگام همگام‌سازی در حالت تجمیعی از سرور ایمجیکل.',
    defaultRetentionDays: 0,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    tables: [
      {
        tableName: 'imagicle_summary_snapshots',
        primaryKey: 'id',
        timestampExpr: 'synced_at',
        timestampLabel: 'synced_at',
      },
    ],
  },
  {
    datasetId: 'assets_cache',
    category: 'assets_itsm',
    titleEn: 'ManageEngine Assets Cache',
    titleFa: 'کش دارایی‌ها و تجهیزات (ManageEngine Assets)',
    descriptionEn:
      'Cached inventory of IT assets synced from ManageEngine ServiceDesk Plus. Use "Inactive Only" to keep active inventory intact while removing stale retired rows.',
    descriptionFa:
      'کش دارایی‌ها و اموال IT همگام‌سازی‌شده از ManageEngine ServiceDesk Plus. با گزینه «فقط رکوردهای غیرفعال» دارایی‌های فعال دست‌نخورده می‌مانند.',
    defaultRetentionDays: 0,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    defaultInactiveOnly: true,
    supportsInactiveOnly: true,
    tables: [
      {
        tableName: 'manageengine_assets_cache',
        primaryKey: 'id',
        timestampExpr: 'last_synced_at',
        timestampLabel: 'last_synced_at',
        inactiveOnlyWhere: 'is_active = FALSE',
      },
    ],
  },
  {
    datasetId: 'assets_custody_history',
    category: 'assets_itsm',
    titleEn: 'Assets Custody & Ownership History',
    titleFa: 'تاریخچه تحویل و تغییر مالکیت دارایی‌ها (Assets History)',
    descriptionEn:
      'Historical audit trail of asset reassignments, ownership transfers, and field changes synchronized from ServiceDesk Plus.',
    descriptionFa:
      'تاریخچه انتقال اموال، تغییر تحویل‌گیرنده و تغییرات ثبت‌شده روی دارایی‌ها در دیتابیس پنل.',
    defaultRetentionDays: 0,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    tables: [
      {
        tableName: 'manageengine_asset_custody_history',
        primaryKey: 'id',
        timestampExpr: 'COALESCE(event_time, created_at)',
        timestampLabel: 'event_time / created_at',
      },
    ],
  },
  {
    datasetId: 'audit_device_commands',
    category: 'audit_logs',
    titleEn: 'Network Device Command Audit Logs',
    titleFa: 'لاگ دستورات تجهیزات شبکه',
    descriptionEn:
      'Every CLI/SSH/Telnet command executed against switches, routers, firewalls, and access points.',
    descriptionFa:
      'تمام فرامین اجراشده از طریق ترمینال و ابزارها روی سوییچ‌ها، روترها، فایروال‌ها و تجهیزات شبکه.',
    defaultRetentionDays: 90,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    isAuditCore: true,
    tables: [
      {
        tableName: 'device_command_audit_logs',
        primaryKey: 'id',
        timestampExpr: 'timestamp',
        timestampLabel: 'timestamp',
        fallbackStoreKey: 'device_command_audit_logs',
        fallbackTsField: 'timestamp',
      },
    ],
  },
  {
    datasetId: 'audit_server_commands',
    category: 'audit_logs',
    titleEn: 'Remote Server Command Audit Logs',
    titleFa: 'لاگ دستورات سرورهای ریموت',
    descriptionEn:
      'Commands and administrative actions executed on Linux and Windows remote servers.',
    descriptionFa:
      'فرامین و عملیات مدیریتی اجراشده روی سرورهای لینوکسی و ویندوزی ثبت‌شده در پنل.',
    defaultRetentionDays: 90,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    isAuditCore: true,
    tables: [
      {
        tableName: 'server_command_audit_logs',
        primaryKey: 'id',
        timestampExpr: 'timestamp',
        timestampLabel: 'timestamp',
        fallbackStoreKey: 'server_command_audit_logs',
        fallbackTsField: 'timestamp',
      },
    ],
  },
  {
    datasetId: 'audit_portal_events',
    category: 'audit_logs',
    titleEn: 'Portal Lifecycle & Settings Audit Logs',
    titleFa: 'لاگ رویدادها و تغییرات پورتال',
    descriptionEn:
      'User logins, RBAC changes, settings updates, and administrative actions inside the panel.',
    descriptionFa:
      'رویدادهای ورود کاربران، تغییرات دسترسی (RBAC)، تغییر تنظیمات و عملیات مدیریتی داخل پنل.',
    defaultRetentionDays: 90,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    isAuditCore: true,
    tables: [
      {
        tableName: 'portal_audit_logs',
        primaryKey: 'id',
        timestampExpr: 'timestamp',
        timestampLabel: 'timestamp',
        fallbackStoreKey: 'portal_audit_logs',
        fallbackTsField: 'timestamp',
      },
    ],
  },
  {
    datasetId: 'audit_security_events',
    category: 'audit_logs',
    titleEn: 'Core Security Audit Logs',
    titleFa: 'لاگ‌های امنیتی هسته سیستم',
    descriptionEn:
      'Authentication outcomes, security alerts, and system-level security audit trails.',
    descriptionFa:
      'گزارش‌های احراز هویت، هشدارهای امنیتی و ممیزی سطح هسته سامانه.',
    defaultRetentionDays: 90,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    isAuditCore: true,
    tables: [
      {
        tableName: 'audit_logs',
        primaryKey: 'id',
        timestampExpr: 'timestamp',
        timestampLabel: 'timestamp',
        fallbackStoreKey: 'audit_logs',
        fallbackTsField: 'timestamp',
      },
    ],
  },
  {
    datasetId: 'helpdesk_history',
    category: 'helpdesk',
    titleEn: 'HelpDesk Diagnostics & Lookup History',
    titleFa: 'تاریخچه بررسی‌ها و عملیات هلپ‌دسک',
    descriptionEn:
      'Connection lookups, AD user/group inspections, switch port locator runs, FortiGate checks, and network drive backups.',
    descriptionFa:
      'تاریخچه اتصالات هلپ‌دسک، بررسی کاربران و گروه‌های AD، ردیابی پورت سوییچ، بررسی فورتی‌گیت و بکاپ درایوهای شبکه.',
    defaultRetentionDays: 60,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    tables: [
      {
        tableName: 'helpdesk_connection_history',
        primaryKey: 'id',
        timestampExpr: 'connected_at',
        timestampLabel: 'connected_at',
      },
      {
        tableName: 'helpdesk_user_history',
        primaryKey: 'id',
        timestampExpr: 'checked_at',
        timestampLabel: 'checked_at',
      },
      {
        tableName: 'helpdesk_group_history',
        primaryKey: 'id',
        timestampExpr: 'checked_at',
        timestampLabel: 'checked_at',
      },
      {
        tableName: 'helpdesk_switch_locator_history',
        primaryKey: 'id',
        timestampExpr: 'checked_at',
        timestampLabel: 'checked_at',
      },
      {
        tableName: 'helpdesk_fortigate_history',
        primaryKey: 'id',
        timestampExpr: 'checked_at',
        timestampLabel: 'checked_at',
      },
      {
        tableName: 'helpdesk_network_drive_backups',
        primaryKey: 'id',
        timestampExpr: 'created_at',
        timestampLabel: 'created_at',
      },
    ],
  },
  {
    datasetId: 'bulk_server_reports',
    category: 'helpdesk',
    titleEn: 'Bulk Server Execution Reports',
    titleFa: 'گزارش‌های اجرای گروهی روی سرورها',
    descriptionEn:
      'Stored output payloads and summaries generated by multi-server bulk script/template executions.',
    descriptionFa:
      'گزارش‌ها و خروجی‌های ذخیره‌شده از اجرای گروهی اسکریپت‌ها و قالب‌ها روی سرورها.',
    defaultRetentionDays: 90,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    tables: [
      {
        tableName: 'bulk_server_reports',
        primaryKey: 'id',
        timestampExpr: 'created_at_dt',
        timestampLabel: 'created_at_dt',
      },
    ],
  },
  {
    datasetId: 'panel_sessions',
    category: 'system_cache',
    titleEn: 'Closed & Expired Panel Sessions',
    titleFa: 'نشست‌های بسته و منقضی‌شده کاربران پنل',
    descriptionEn:
      'Historical logged-out and expired web sessions. Active live user sessions are strictly preserved.',
    descriptionFa:
      'تاریخچه نشست‌های خروج‌شده و منقضی‌شده پنل. نشست‌های فعال و آنلاین کاربران هرگز حذف نمی‌شوند.',
    defaultRetentionDays: 30,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    tables: [
      {
        tableName: 'panel_user_sessions',
        primaryKey: 'session_id',
        timestampExpr: 'last_activity_at',
        timestampLabel: 'last_activity_at',
        extraWhere: "status <> 'active'",
      },
    ],
  },
  {
    datasetId: 'dashboard_cache',
    category: 'system_cache',
    titleEn: 'Home Dashboard Telemetry Cache',
    titleFa: 'کش تلمتری ویجت‌های داشبورد',
    descriptionEn:
      'Cached widget telemetry snapshots persisted across logins to accelerate Home Dashboard loading.',
    descriptionFa:
      'اسنپ‌شات‌های کش‌شده تلمتری ویجت‌های صفحه اصلی برای بارگذاری سریع داشبورد.',
    defaultRetentionDays: 14,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    tables: [
      {
        tableName: 'user_dashboard_telemetry_cache',
        primaryKey: 'user_key',
        timestampExpr: 'updated_at',
        timestampLabel: 'updated_at',
      },
    ],
  },
  {
    datasetId: 'comms_history',
    category: 'comms',
    titleEn: 'Internal Team Messages & Notifications',
    titleFa: 'پیام‌های داخلی تیم و اعلان‌ها',
    descriptionEn:
      'Internal operator channel messages and alert notifications persisted in PostgreSQL.',
    descriptionFa:
      'تاریخچه پیام‌های کانال‌های داخلی اپراتورها و اعلان‌های ذخیره‌شده در پایگاه داده.',
    defaultRetentionDays: 0,
    defaultMaxRows: 0,
    defaultAutoPurgeEnabled: false,
    tables: [
      {
        tableName: 'comms_messages',
        primaryKey: 'id',
        timestampExpr: 'created_at',
        timestampLabel: 'created_at',
      },
      {
        tableName: 'comms_notifications',
        primaryKey: 'id',
        timestampExpr: 'created_at',
        timestampLabel: 'created_at',
      },
    ],
  },
];

const DATASET_BY_ID = new Map<string, DatasetDefinition>(
  DATABASE_RETENTION_DATASETS.map((d) => [d.datasetId, d])
);

const TABLE_TO_DATASET = new Map<string, { datasetId: string; category: DatabaseDatasetCategory }>();
for (const def of DATABASE_RETENTION_DATASETS) {
  for (const t of def.tables) {
    TABLE_TO_DATASET.set(t.tableName, { datasetId: def.datasetId, category: def.category });
  }
}

export function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function classifyTableModule(tableName: string): DatabaseDatasetCategory {
  const mapped = TABLE_TO_DATASET.get(tableName);
  if (mapped) return mapped.category;
  if (tableName.startsWith('imagicle_')) return 'voip_imagicle';
  if (tableName.startsWith('manageengine_')) return 'assets_itsm';
  if (tableName.includes('audit') || tableName.includes('log_retention')) return 'audit_logs';
  if (tableName.startsWith('helpdesk_') || tableName === 'bulk_server_reports') return 'helpdesk';
  if (tableName.startsWith('comms_')) return 'comms';
  if (tableName.includes('cache') || tableName.includes('session')) return 'system_cache';
  return 'core';
}

function buildEffectivePolicy(
  def: DatasetDefinition,
  savedMap: Record<string, any> | undefined
): DatabaseDatasetPolicy {
  const saved = savedMap && typeof savedMap === 'object' ? savedMap[def.datasetId] : undefined;
  const retentionDays =
    saved && Number.isFinite(Number(saved.retentionDays))
      ? Math.max(0, Math.min(3650, Math.floor(Number(saved.retentionDays))))
      : def.defaultRetentionDays;
  const maxRows =
    saved && Number.isFinite(Number(saved.maxRows))
      ? Math.max(0, Math.min(50000000, Math.floor(Number(saved.maxRows))))
      : def.defaultMaxRows;
  const autoPurgeEnabled =
    saved && typeof saved.autoPurgeEnabled === 'boolean'
      ? saved.autoPurgeEnabled
      : def.defaultAutoPurgeEnabled;
  const inactiveOnly = def.supportsInactiveOnly
    ? saved && typeof saved.inactiveOnly === 'boolean'
      ? saved.inactiveOnly
      : Boolean(def.defaultInactiveOnly)
    : undefined;

  return {
    datasetId: def.datasetId,
    autoPurgeEnabled,
    retentionDays,
    maxRows,
    ...(def.supportsInactiveOnly ? { inactiveOnly } : {}),
    lastCleanupTimestamp:
      typeof saved?.lastCleanupTimestamp === 'string' ? saved.lastCleanupTimestamp : null,
    lastCleanupDeletedCount: Number.isFinite(Number(saved?.lastCleanupDeletedCount))
      ? Math.max(0, Math.floor(Number(saved.lastCleanupDeletedCount)))
      : 0,
    notes: typeof saved?.notes === 'string' ? saved.notes.slice(0, 300) : '',
  };
}

export async function getDatabaseStorageInventory(): Promise<DatabaseStorageInventoryResponse> {
  const nowIso = new Date().toISOString();
  const retentionConfig = await getLogRetentionConfig();
  const savedPolicies =
    retentionConfig?.datasetPolicies && typeof retentionConfig.datasetPolicies === 'object'
      ? retentionConfig.datasetPolicies
      : {};

  const dbCfg = getDbConfig();
  await ensurePostgresConnection();
  const pool = getPgPool();

  if (isPostgresConnected() && pool) {
    let databaseName = String(dbCfg.database || 'postgres');
    let schemaName = 'public';
    let totalDatabaseSizeBytes = 0;
    let serverVersion = 'PostgreSQL';
    let dataDirectory = 'Restricted (non-superuser role)';
    let defaultTablespace = 'pg_default';

    try {
      const metaRes = await pool.query(`
        SELECT
          current_database() AS db_name,
          current_schema() AS schema_name,
          pg_database_size(current_database())::bigint AS db_size_bytes,
          current_setting('server_version') AS server_version,
          current_setting('default_tablespace') AS default_ts
      `);
      if (metaRes.rows[0]) {
        databaseName = String(metaRes.rows[0].db_name || databaseName);
        schemaName = String(metaRes.rows[0].schema_name || 'public');
        totalDatabaseSizeBytes = parseInt(String(metaRes.rows[0].db_size_bytes || '0'), 10) || 0;
        serverVersion = `PostgreSQL ${metaRes.rows[0].server_version || ''}`.trim();
        defaultTablespace = String(metaRes.rows[0].default_ts || '').trim() || 'pg_default';
      }
    } catch (err: any) {
      console.warn('[DB Storage Inventory] Failed to read DB metadata:', err?.message);
    }

    try {
      const dirRes = await pool.query('SHOW data_directory');
      if (dirRes.rows[0]?.data_directory) {
        dataDirectory = String(dirRes.rows[0].data_directory);
      }
    } catch {
      // Non-superuser PostgreSQL roles cannot inspect data_directory; keep graceful indicator.
    }

    // Read every physical table in public schema
    const tablesRes = await pool.query(`
      SELECT
        n.nspname AS schema_name,
        c.relname AS table_name,
        COALESCE(t.spcname, 'pg_default') AS tablespace_name,
        pg_total_relation_size(c.oid)::bigint AS total_bytes,
        pg_table_size(c.oid)::bigint AS table_bytes,
        pg_indexes_size(c.oid)::bigint AS index_bytes,
        COALESCE(s.n_live_tup, 0)::bigint AS est_live_rows,
        COALESCE(s.n_dead_tup, 0)::bigint AS dead_tuples,
        s.last_autovacuum AS last_autovacuum
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN pg_tablespace t ON t.oid = c.reltablespace
      LEFT JOIN pg_stat_user_tables s ON s.relid = c.oid
      WHERE n.nspname = 'public'
        AND c.relkind IN ('r', 'p')
      ORDER BY pg_total_relation_size(c.oid) DESC, c.relname ASC
    `);

    const physicalTableMap = new Map<
      string,
      {
        schemaName: string;
        tableName: string;
        tablespace: string;
        totalBytes: number;
        tableBytes: number;
        indexBytes: number;
        estLiveRows: number;
        deadTuples: number;
        lastAutovacuum: string | null;
      }
    >();

    for (const r of tablesRes.rows) {
      const tName = String(r.table_name);
      physicalTableMap.set(tName, {
        schemaName: String(r.schema_name || 'public'),
        tableName: tName,
        tablespace: String(r.tablespace_name || 'pg_default'),
        totalBytes: parseInt(String(r.total_bytes || '0'), 10) || 0,
        tableBytes: parseInt(String(r.table_bytes || '0'), 10) || 0,
        indexBytes: parseInt(String(r.index_bytes || '0'), 10) || 0,
        estLiveRows: parseInt(String(r.est_live_rows || '0'), 10) || 0,
        deadTuples: parseInt(String(r.dead_tuples || '0'), 10) || 0,
        lastAutovacuum: r.last_autovacuum ? new Date(r.last_autovacuum).toISOString() : null,
      });
    }

    // Exact row count + oldest/newest timestamps for allowlisted dataset tables
    const exactTableStats = new Map<
      string,
      { rowCount: number; oldestTimestamp: string | null; newestTimestamp: string | null }
    >();

    for (const def of DATABASE_RETENTION_DATASETS) {
      for (const spec of def.tables) {
        if (!physicalTableMap.has(spec.tableName)) continue;
        try {
          // Safe: spec.tableName and spec.timestampExpr are hardcoded static allowlist constants
          const q = await pool.query(
            `SELECT COUNT(*)::bigint AS cnt, MIN(${spec.timestampExpr}) AS oldest_ts, MAX(${spec.timestampExpr}) AS newest_ts FROM ${spec.tableName}`
          );
          const row = q.rows[0];
          exactTableStats.set(spec.tableName, {
            rowCount: parseInt(String(row?.cnt || '0'), 10) || 0,
            oldestTimestamp: row?.oldest_ts ? new Date(row.oldest_ts).toISOString() : null,
            newestTimestamp: row?.newest_ts ? new Date(row.newest_ts).toISOString() : null,
          });
        } catch (err: any) {
          console.warn(
            `[DB Storage Inventory] Exact stats fallback for ${spec.tableName}:`,
            err?.message
          );
          const phys = physicalTableMap.get(spec.tableName);
          exactTableStats.set(spec.tableName, {
            rowCount: phys?.estLiveRows || 0,
            oldestTimestamp: null,
            newestTimestamp: null,
          });
        }
      }
    }

    const sizeDenominator = Math.max(
      totalDatabaseSizeBytes,
      Array.from(physicalTableMap.values()).reduce((sum, t) => sum + t.totalBytes, 0),
      1
    );

    // Build curated datasets list
    const datasets: DatabaseDatasetStorageInfo[] = DATABASE_RETENTION_DATASETS.map((def) => {
      let totalRows = 0;
      let totalBytes = 0;
      let oldestMs: number | null = null;
      let newestMs: number | null = null;

      const tableRefs: DatabaseDatasetTableRef[] = def.tables.map((spec) => {
        const phys = physicalTableMap.get(spec.tableName);
        const exact = exactTableStats.get(spec.tableName);
        const rowCount = exact ? exact.rowCount : phys?.estLiveRows || 0;
        const tTotalBytes = phys?.totalBytes || 0;
        const tTableBytes = phys?.tableBytes || 0;
        const tIndexBytes = phys?.indexBytes || 0;

        totalRows += rowCount;
        totalBytes += tTotalBytes;

        if (exact?.oldestTimestamp) {
          const ms = new Date(exact.oldestTimestamp).getTime();
          if (Number.isFinite(ms) && (oldestMs === null || ms < oldestMs)) oldestMs = ms;
        }
        if (exact?.newestTimestamp) {
          const ms = new Date(exact.newestTimestamp).getTime();
          if (Number.isFinite(ms) && (newestMs === null || ms > newestMs)) newestMs = ms;
        }

        return {
          tableName: spec.tableName,
          fullName: `${phys?.schemaName || 'public'}.${spec.tableName}`,
          tablespace: phys?.tablespace || defaultTablespace,
          timestampColumn: spec.timestampLabel,
          rowCount,
          totalBytes: tTotalBytes,
          tableBytes: tTableBytes,
          indexBytes: tIndexBytes,
          totalFormatted: formatBytesHuman(tTotalBytes),
          exists: Boolean(phys),
          oldestTimestamp: exact?.oldestTimestamp || null,
          newestTimestamp: exact?.newestTimestamp || null,
        };
      });

      const shareOfDbPct = Number(((totalBytes / sizeDenominator) * 100).toFixed(2));

      return {
        datasetId: def.datasetId,
        category: def.category,
        titleEn: def.titleEn,
        titleFa: def.titleFa,
        descriptionEn: def.descriptionEn,
        descriptionFa: def.descriptionFa,
        supportsInactiveOnly: def.supportsInactiveOnly,
        isAuditCore: def.isAuditCore,
        tables: tableRefs,
        totalRows,
        totalBytes,
        totalFormatted: formatBytesHuman(totalBytes),
        shareOfDbPct,
        oldestTimestamp: oldestMs !== null ? new Date(oldestMs).toISOString() : null,
        newestTimestamp: newestMs !== null ? new Date(newestMs).toISOString() : null,
        policy: buildEffectivePolicy(def, savedPolicies),
      };
    });

    // Build complete physical tables list
    const allTables: DatabaseTableStorageInfo[] = Array.from(physicalTableMap.values()).map((t) => {
      const link = TABLE_TO_DATASET.get(t.tableName);
      const exact = exactTableStats.get(t.tableName);
      const rowCount = exact ? exact.rowCount : t.estLiveRows;
      return {
        schemaName: t.schemaName,
        tableName: t.tableName,
        fullName: `${t.schemaName}.${t.tableName}`,
        tablespace: t.tablespace,
        moduleKey: classifyTableModule(t.tableName),
        datasetId: link?.datasetId || null,
        rowCount,
        totalBytes: t.totalBytes,
        tableBytes: t.tableBytes,
        indexBytes: t.indexBytes,
        totalFormatted: formatBytesHuman(t.totalBytes),
        tableFormatted: formatBytesHuman(t.tableBytes),
        indexFormatted: formatBytesHuman(t.indexBytes),
        shareOfDbPct: Number(((t.totalBytes / sizeDenominator) * 100).toFixed(2)),
        deadTuples: t.deadTuples,
        lastAutovacuum: t.lastAutovacuum,
        isProtected: !link,
        exists: true,
      };
    });

    const totalLiveRows = allTables.reduce((sum, t) => sum + t.rowCount, 0);

    const location: DatabaseStorageLocationInfo = {
      engine: 'PostgreSQL',
      connected: true,
      databaseName,
      schemaName,
      host: String(dbCfg.host || 'localhost'),
      port: Number(dbCfg.port || 5432),
      serverVersion,
      dataDirectory,
      defaultTablespace,
      totalDatabaseSizeBytes,
      totalDatabaseSizeFormatted: formatBytesHuman(totalDatabaseSizeBytes),
      totalTablesCount: allTables.length,
      totalLiveRows,
      collectedAt: nowIso,
    };

    return {
      success: true,
      location,
      datasets,
      allTables,
    };
  }

  // Transparent fallback when PostgreSQL is genuinely disconnected
  const fallbackPath = path.resolve(process.cwd(), 'backend', 'database_store.json');
  let fallbackSize = 0;
  try {
    if (fs.existsSync(fallbackPath)) {
      fallbackSize = fs.statSync(fallbackPath).size;
    }
  } catch {
    fallbackSize = 0;
  }

  const store = loadFallbackStore() as Record<string, any>;
  const datasets: DatabaseDatasetStorageInfo[] = DATABASE_RETENTION_DATASETS.map((def) => {
    let totalRows = 0;
    let totalBytes = 0;
    const tableRefs: DatabaseDatasetTableRef[] = def.tables.map((spec) => {
      const arr = spec.fallbackStoreKey && Array.isArray(store[spec.fallbackStoreKey])
        ? store[spec.fallbackStoreKey]
        : [];
      const bytes = arr.length > 0 ? Buffer.byteLength(JSON.stringify(arr), 'utf-8') : 0;
      totalRows += arr.length;
      totalBytes += bytes;
      return {
        tableName: spec.tableName,
        fullName: `fallback.${spec.tableName}`,
        tablespace: 'local_json',
        timestampColumn: spec.timestampLabel,
        rowCount: arr.length,
        totalBytes: bytes,
        tableBytes: bytes,
        indexBytes: 0,
        totalFormatted: formatBytesHuman(bytes),
        exists: Boolean(spec.fallbackStoreKey && Array.isArray(store[spec.fallbackStoreKey])),
        oldestTimestamp: null,
        newestTimestamp: null,
      };
    });

    return {
      datasetId: def.datasetId,
      category: def.category,
      titleEn: def.titleEn,
      titleFa: def.titleFa,
      descriptionEn: def.descriptionEn,
      descriptionFa: def.descriptionFa,
      supportsInactiveOnly: def.supportsInactiveOnly,
      isAuditCore: def.isAuditCore,
      tables: tableRefs,
      totalRows,
      totalBytes,
      totalFormatted: formatBytesHuman(totalBytes),
      shareOfDbPct: fallbackSize > 0 ? Number(((totalBytes / fallbackSize) * 100).toFixed(2)) : 0,
      oldestTimestamp: null,
      newestTimestamp: null,
      policy: buildEffectivePolicy(def, savedPolicies),
    };
  });

  const location: DatabaseStorageLocationInfo = {
    engine: 'Fallback JSON',
    connected: false,
    databaseName: String(dbCfg.database || 'nettopology'),
    schemaName: 'fallback',
    host: String(dbCfg.host || 'localhost'),
    port: Number(dbCfg.port || 5432),
    serverVersion: 'PostgreSQL Offline (Fallback Store)',
    dataDirectory: fallbackPath,
    defaultTablespace: 'local_json',
    totalDatabaseSizeBytes: fallbackSize,
    totalDatabaseSizeFormatted: formatBytesHuman(fallbackSize),
    totalTablesCount: 0,
    totalLiveRows: datasets.reduce((sum, d) => sum + d.totalRows, 0),
    collectedAt: nowIso,
  };

  return {
    success: true,
    location,
    datasets,
    allTables: [],
  };
}

export async function saveDatabaseDatasetPolicies(
  incomingPolicies: Record<string, Partial<DatabaseDatasetPolicy>>,
  updatedBy: string = 'admin'
): Promise<Record<string, DatabaseDatasetPolicy>> {
  const currentConfig = await getLogRetentionConfig();
  const existingMap: Record<string, DatabaseDatasetPolicy> =
    currentConfig?.datasetPolicies && typeof currentConfig.datasetPolicies === 'object'
      ? { ...currentConfig.datasetPolicies }
      : {};

  const sanitizedMap: Record<string, DatabaseDatasetPolicy> = {};

  for (const def of DATABASE_RETENTION_DATASETS) {
    const base = buildEffectivePolicy(def, existingMap);
    const patch =
      incomingPolicies && typeof incomingPolicies === 'object'
        ? incomingPolicies[def.datasetId]
        : undefined;

    if (patch && typeof patch === 'object') {
      const retentionDays =
        patch.retentionDays !== undefined && Number.isFinite(Number(patch.retentionDays))
          ? Math.max(0, Math.min(3650, Math.floor(Number(patch.retentionDays))))
          : base.retentionDays;
      const maxRows =
        patch.maxRows !== undefined && Number.isFinite(Number(patch.maxRows))
          ? Math.max(0, Math.min(50000000, Math.floor(Number(patch.maxRows))))
          : base.maxRows || 0;
      const autoPurgeEnabled =
        typeof patch.autoPurgeEnabled === 'boolean'
          ? patch.autoPurgeEnabled
          : base.autoPurgeEnabled;
      const inactiveOnly = def.supportsInactiveOnly
        ? typeof patch.inactiveOnly === 'boolean'
          ? patch.inactiveOnly
          : Boolean(base.inactiveOnly)
        : undefined;
      const notes =
        typeof patch.notes === 'string' ? patch.notes.trim().slice(0, 300) : base.notes || '';

      sanitizedMap[def.datasetId] = {
        ...base,
        datasetId: def.datasetId,
        retentionDays,
        maxRows,
        autoPurgeEnabled,
        ...(def.supportsInactiveOnly ? { inactiveOnly } : {}),
        notes,
      };
    } else {
      sanitizedMap[def.datasetId] = base;
    }
  }

  await saveLogRetentionConfig({ datasetPolicies: sanitizedMap }, updatedBy);
  return sanitizedMap;
}

export async function purgeDatabaseDataset(
  datasetId: string,
  options: {
    retentionDays?: number;
    maxRows?: number;
    inactiveOnly?: boolean;
    updatedBy?: string;
  } = {}
): Promise<DatasetPurgeResult> {
  const startTime = Date.now();
  const def = DATASET_BY_ID.get(datasetId);
  if (!def) {
    throw new Error(`Unknown or protected database dataset: ${datasetId}`);
  }

  const currentConfig = await getLogRetentionConfig();
  const savedPolicy = buildEffectivePolicy(def, currentConfig?.datasetPolicies);

  const retentionDays =
    options.retentionDays !== undefined && Number.isFinite(Number(options.retentionDays))
      ? Math.max(0, Math.min(3650, Math.floor(Number(options.retentionDays))))
      : savedPolicy.retentionDays;
  const maxRows =
    options.maxRows !== undefined && Number.isFinite(Number(options.maxRows))
      ? Math.max(0, Math.min(50000000, Math.floor(Number(options.maxRows))))
      : savedPolicy.maxRows || 0;
  const inactiveOnly = def.supportsInactiveOnly
    ? typeof options.inactiveOnly === 'boolean'
      ? options.inactiveOnly
      : Boolean(savedPolicy.inactiveOnly)
    : false;

  const deletedByTable: Record<string, number> = {};
  let deletedTotal = 0;
  const cutoffDate =
    retentionDays > 0 ? new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000) : null;
  const cutoffIso = cutoffDate ? cutoffDate.toISOString() : null;

  if (retentionDays <= 0 && maxRows <= 0) {
    return {
      success: true,
      datasetId,
      retentionDays: 0,
      maxRows: 0,
      ...(def.supportsInactiveOnly ? { inactiveOnly } : {}),
      deletedTotal: 0,
      deletedByTable,
      cutoffDate: null,
      durationMs: Date.now() - startTime,
      timestamp: new Date().toISOString(),
    };
  }

  await ensurePostgresConnection();
  const pool = getPgPool();

  if (isPostgresConnected() && pool) {
    for (const spec of def.tables) {
      let tableDeleted = 0;
      const whereParts: string[] = [];
      if (spec.extraWhere) whereParts.push(`(${spec.extraWhere})`);
      if (inactiveOnly && spec.inactiveOnlyWhere) whereParts.push(`(${spec.inactiveOnlyWhere})`);

      // Verify table exists in public schema before deleting
      const existsRes = await pool.query(`SELECT to_regclass($1) AS reg`, [
        `public.${spec.tableName}`,
      ]);
      if (!existsRes.rows[0]?.reg) {
        deletedByTable[spec.tableName] = 0;
        continue;
      }

      // 1) Age-based cleanup (strictly parameterized $1)
      if (cutoffIso) {
        const ageConds = [...whereParts, `${spec.timestampExpr} < $1`];
        const sql = `DELETE FROM ${spec.tableName} WHERE ${ageConds.join(' AND ')}`;
        const res = await pool.query(sql, [cutoffIso]);
        tableDeleted += res.rowCount ?? 0;
      }

      // 2) Optional max-rows cap keeping newest $1 records
      if (maxRows > 0) {
        const scopeClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';
        const capSql = `
          DELETE FROM ${spec.tableName}
          WHERE ${spec.primaryKey} IN (
            SELECT ${spec.primaryKey}
            FROM ${spec.tableName}
            ${scopeClause}
            ORDER BY ${spec.timestampExpr} DESC NULLS LAST
            OFFSET $1
          )
        `;
        const res = await pool.query(capSql, [maxRows]);
        tableDeleted += res.rowCount ?? 0;
      }

      deletedByTable[spec.tableName] = tableDeleted;
      deletedTotal += tableDeleted;
    }

    // Post-purge metadata sync for Imagicle so stored call/snapshot counters stay exact
    if (datasetId === 'imagicle_calls') {
      try {
        await pool.query(`
          UPDATE imagicle_sync_settings s
          SET
            total_stored_calls = COALESCE(sub.cnt, 0),
            earliest_call_ms = sub.min_ms,
            updated_at = CURRENT_TIMESTAMP
          FROM (
            SELECT
              ss.connector_id,
              COUNT(c.id)::integer AS cnt,
              MIN(c.started_at_ms) AS min_ms
            FROM imagicle_sync_settings ss
            LEFT JOIN imagicle_call_records c ON c.connector_id = ss.connector_id
            GROUP BY ss.connector_id
          ) sub
          WHERE s.connector_id = sub.connector_id
        `);
      } catch (err: any) {
        console.warn('[DB Dataset Purge] Imagicle sync counter refresh warning:', err?.message);
      }
    } else if (datasetId === 'imagicle_snapshots') {
      try {
        await pool.query(`
          UPDATE imagicle_sync_settings s
          SET
            total_stored_summary_snapshots = COALESCE(sub.cnt, 0),
            updated_at = CURRENT_TIMESTAMP
          FROM (
            SELECT
              ss.connector_id,
              COUNT(sn.id)::integer AS cnt
            FROM imagicle_sync_settings ss
            LEFT JOIN imagicle_summary_snapshots sn ON sn.connector_id = ss.connector_id
            GROUP BY ss.connector_id
          ) sub
          WHERE s.connector_id = sub.connector_id
        `);
      } catch (err: any) {
        console.warn('[DB Dataset Purge] Imagicle snapshot counter refresh warning:', err?.message);
      }
    }
  } else {
    // Fallback store cleanup for audit tables when PG is offline
    const rawStore = loadFallbackStore();
    const store = rawStore as Record<string, any>;
    let mutated = false;
    for (const spec of def.tables) {
      if (!spec.fallbackStoreKey || !Array.isArray(store[spec.fallbackStoreKey])) {
        deletedByTable[spec.tableName] = 0;
        continue;
      }
      const before = store[spec.fallbackStoreKey].length;
      let rows = store[spec.fallbackStoreKey];
      if (cutoffDate && spec.fallbackTsField) {
        const tsField = spec.fallbackTsField;
        rows = rows.filter((item: any) => new Date(item?.[tsField] || 0) >= cutoffDate);
      }
      if (maxRows > 0 && rows.length > maxRows) {
        rows = rows.slice(-maxRows);
      }
      const removed = before - rows.length;
      if (removed > 0) {
        store[spec.fallbackStoreKey] = rows;
        mutated = true;
      }
      deletedByTable[spec.tableName] = removed;
      deletedTotal += removed;
    }
    if (mutated) saveFallbackStore(rawStore);
  }

  // Persist lastCleanupTimestamp & lastCleanupDeletedCount for this dataset policy
  const nowIso = new Date().toISOString();
  try {
    const existingMap: Record<string, DatabaseDatasetPolicy> =
      currentConfig?.datasetPolicies && typeof currentConfig.datasetPolicies === 'object'
        ? { ...currentConfig.datasetPolicies }
        : {};
    existingMap[datasetId] = {
      ...savedPolicy,
      lastCleanupTimestamp: nowIso,
      lastCleanupDeletedCount: deletedTotal,
    };
    await saveLogRetentionConfig(
      { datasetPolicies: existingMap },
      options.updatedBy || 'System / Dataset Retention Engine'
    );
  } catch (err: any) {
    console.warn('[DB Dataset Purge] Failed updating dataset lastCleanupTimestamp:', err?.message);
  }

  return {
    success: true,
    datasetId,
    retentionDays,
    maxRows,
    ...(def.supportsInactiveOnly ? { inactiveOnly } : {}),
    deletedTotal,
    deletedByTable,
    cutoffDate: cutoffIso,
    durationMs: Date.now() - startTime,
    timestamp: nowIso,
  };
}

export async function runScheduledDatasetPoliciesPurge(
  updatedBy = 'System / Auto Retention Daemon'
): Promise<Array<{ datasetId: string; deletedTotal: number }>> {
  const config = await getLogRetentionConfig();
  const savedMap =
    config?.datasetPolicies && typeof config.datasetPolicies === 'object'
      ? config.datasetPolicies
      : {};

  const summary: Array<{ datasetId: string; deletedTotal: number }> = [];

  for (const def of DATABASE_RETENTION_DATASETS) {
    const policy = buildEffectivePolicy(def, savedMap);
    if (!policy.autoPurgeEnabled) continue;
    if ((policy.retentionDays || 0) <= 0 && (policy.maxRows || 0) <= 0) continue;

    try {
      const res = await purgeDatabaseDataset(def.datasetId, {
        retentionDays: policy.retentionDays,
        maxRows: policy.maxRows,
        inactiveOnly: policy.inactiveOnly,
        updatedBy,
      });
      summary.push({ datasetId: def.datasetId, deletedTotal: res.deletedTotal });
    } catch (err: any) {
      console.error(
        `[Dataset Retention Daemon] Failed scheduled purge for ${def.datasetId}:`,
        err?.message
      );
    }
  }

  return summary;
}

export function hasAnyAutoPurgeDatasetPolicy(config: any): boolean {
  const savedMap =
    config?.datasetPolicies && typeof config.datasetPolicies === 'object'
      ? config.datasetPolicies
      : {};
  return DATABASE_RETENTION_DATASETS.some((def) => {
    const p = buildEffectivePolicy(def, savedMap);
    return p.autoPurgeEnabled && ((p.retentionDays || 0) > 0 || (p.maxRows || 0) > 0);
  });
}

export function isKnownDatabaseDatasetId(datasetId: string): boolean {
  return DATASET_BY_ID.has(datasetId);
}
