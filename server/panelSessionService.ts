import crypto from 'crypto';
import {
  ensurePostgresConnection,
  getGeneralSettings,
  getPgPool,
  isPostgresConnected,
  loadFallbackStore,
  normalizeAuditIpAddress,
  PanelGeneralSettings,
  parseUserAgentDetails,
  saveFallbackStore,
} from './db';
import {
  generateToken,
  registerSessionValidator,
  TokenVerifyOptions,
  UserSessionPayload,
} from './auth';
import {
  UserPanelSessionItem,
  UserPanelSessionsSummary,
  UserPanelSessionStatus,
} from '../src/types';

export interface SessionActorIdentity {
  userId: string;
  username: string;
  fullName?: string;
  email?: string;
  role?: string;
  userType?: 'local' | 'ad' | string;
}

export interface StoredPanelUserSession {
  sessionId: string;
  sessionKey: string;
  userId: string;
  username: string;
  fullName: string;
  role: string;
  userType: 'local' | 'ad' | string;
  ipAddress: string;
  userAgent: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'api_client' | 'unknown';
  browserLabel: string;
  osLabel: string;
  rememberMe: boolean;
  timeoutMinutes: number;
  timeoutMode: 'idle' | 'fixed';
  status: UserPanelSessionStatus;
  loggedInAt: string;
  loggedInAtMs: number;
  lastActivityAt: string;
  lastActivityAtMs: number;
  expiresAt: string | null;
  expiresAtMs: number | null;
  closedAt: string | null;
  closedBy: string | null;
  closeReason: string | null;
}

export interface LiveSocketSessionSummary {
  sessionId: string;
  sessionKey: string;
  isOnlineNow: boolean;
  presence: 'online' | 'idle' | 'offline';
  tabCount: number;
  lastActivityAtMs: number;
  connectedAtMs: number;
  ipAddress: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'api_client' | 'unknown';
  browserLabel: string;
  osLabel: string;
}

interface CommsSessionBridge {
  getLiveSocketsForUser: (actor: { userId?: string; username?: string }) => LiveSocketSessionSummary[];
  disconnectBySessionId: (sessionId: string, reason?: string) => number;
  disconnectBySessionKey: (sessionKey: string, reason?: string) => number;
}

let commsBridge: CommsSessionBridge | null = null;

export function registerCommsSessionBridge(bridge: CommsSessionBridge): void {
  commsBridge = bridge;
}

const sessionCache = new Map<string, StoredPanelUserSession>();
let fallbackBootstrapped = false;
let pgCacheHydrated = false;
const lastPersistedActivityAtBySession = new Map<string, number>();
const pendingActivityPersistTimers = new Map<string, ReturnType<typeof setTimeout>>();

const ACTIVITY_PERSIST_THROTTLE_MS = 30_000;
const MAX_SESSIONS_PER_USER_HISTORY = 100;

function resolveActorIdentifiers(actor: Partial<SessionActorIdentity> | null | undefined): string[] {
  const ids = new Set<string>();
  const add = (val?: string | null) => {
    if (!val || typeof val !== 'string') return;
    const clean = val.trim().toLowerCase();
    if (!clean) return;
    ids.add(clean);
    if (clean.includes('@')) {
      ids.add(clean.split('@')[0]);
    }
    if (clean.includes('\\')) {
      const parts = clean.split('\\');
      if (parts[1]) ids.add(parts[1]);
    }
  };
  if (actor) {
    add(actor.userId);
    add((actor as any).id);
    add(actor.username);
  }
  return Array.from(ids);
}

function sessionMatchesActor(
  sess: { userId?: string; username?: string },
  actorIdentifiers: Set<string>
): boolean {
  const sessIds = resolveActorIdentifiers({
    userId: sess.userId,
    username: sess.username,
  });
  return sessIds.some((k) => actorIdentifiers.has(k));
}

function parseTsMs(raw: unknown, fallbackMs: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (raw instanceof Date && Number.isFinite(raw.getTime())) return raw.getTime();
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallbackMs;
}

function parseNullableTsMs(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (raw instanceof Date && Number.isFinite(raw.getTime())) return raw.getTime();
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizeRowToStored(row: any): StoredPanelUserSession | null {
  const sessionId = String(row?.sessionId || row?.session_id || '').trim();
  if (!sessionId) return null;
  const nowMs = Date.now();
  const loggedInAtMs = parseTsMs(row?.loggedInAt || row?.logged_in_at, nowMs);
  const lastActivityAtMs = parseTsMs(row?.lastActivityAt || row?.last_activity_at, loggedInAtMs);
  const expiresAtMs = parseNullableTsMs(row?.expiresAt ?? row?.expires_at);
  const closedAtMs = parseNullableTsMs(row?.closedAt ?? row?.closed_at);
  const statusRaw = String(row?.status || 'active').toLowerCase();
  const status: UserPanelSessionStatus =
    statusRaw === 'logged_out' || statusRaw === 'revoked' || statusRaw === 'expired'
      ? statusRaw
      : 'active';

  const timeoutMinRaw = Number(row?.timeoutMinutes ?? row?.timeout_minutes ?? 60);
  const timeoutMinutes = Number.isFinite(timeoutMinRaw) && timeoutMinRaw >= 0 ? Math.round(timeoutMinRaw) : 60;
  const modeRaw = String(row?.timeoutMode || row?.timeout_mode || 'idle').toLowerCase();
  const timeoutMode: 'idle' | 'fixed' = modeRaw === 'fixed' ? 'fixed' : 'idle';

  const rawUa = String(row?.userAgent ?? row?.user_agent ?? '');
  const uaParsed = parseUserAgentDetails(rawUa);

  return {
    sessionId,
    sessionKey: String(row?.sessionKey || row?.session_key || sessionId.slice(0, 14)),
    userId: String(row?.userId || row?.user_id || ''),
    username: String(row?.username || ''),
    fullName: String(row?.fullName || row?.full_name || row?.username || ''),
    role: String(row?.role || 'Operator'),
    userType: String(row?.userType || row?.user_type || 'local'),
    ipAddress: normalizeAuditIpAddress(row?.ipAddress || row?.ip_address || '127.0.0.1'),
    userAgent: rawUa,
    deviceType: (row?.deviceType || row?.device_type || uaParsed.deviceType || 'unknown') as any,
    browserLabel: String(row?.browserLabel || row?.browser_label || uaParsed.browserLabel || 'Unknown'),
    osLabel: String(row?.osLabel || row?.os_label || uaParsed.osLabel || 'Unknown'),
    rememberMe: Boolean(row?.rememberMe ?? row?.remember_me),
    timeoutMinutes,
    timeoutMode,
    status,
    loggedInAt: new Date(loggedInAtMs).toISOString(),
    loggedInAtMs,
    lastActivityAt: new Date(lastActivityAtMs).toISOString(),
    lastActivityAtMs,
    expiresAt: expiresAtMs ? new Date(expiresAtMs).toISOString() : null,
    expiresAtMs,
    closedAt: closedAtMs ? new Date(closedAtMs).toISOString() : null,
    closedBy: row?.closedBy ?? row?.closed_by ?? null,
    closeReason: row?.closeReason ?? row?.close_reason ?? null,
  };
}

function ensureFallbackBootstrapped(): void {
  if (fallbackBootstrapped) return;
  fallbackBootstrapped = true;
  try {
    const store = loadFallbackStore();
    const list = Array.isArray(store.panel_user_sessions) ? store.panel_user_sessions : [];
    for (const raw of list) {
      const normalized = normalizeRowToStored(raw);
      if (normalized) {
        sessionCache.set(normalized.sessionId, normalized);
      }
    }
  } catch (err) {
    console.warn('[PanelSessions] Fallback bootstrap warning:', err);
  }
}

function toSerializableRow(s: StoredPanelUserSession) {
  return {
    sessionId: s.sessionId,
    sessionKey: s.sessionKey,
    userId: s.userId,
    username: s.username,
    fullName: s.fullName,
    role: s.role,
    userType: s.userType,
    ipAddress: s.ipAddress,
    userAgent: s.userAgent,
    deviceType: s.deviceType,
    browserLabel: s.browserLabel,
    osLabel: s.osLabel,
    rememberMe: s.rememberMe,
    timeoutMinutes: s.timeoutMinutes,
    timeoutMode: s.timeoutMode,
    status: s.status,
    loggedInAt: s.loggedInAt,
    lastActivityAt: s.lastActivityAt,
    expiresAt: s.expiresAt,
    closedAt: s.closedAt,
    closedBy: s.closedBy,
    closeReason: s.closeReason,
  };
}

function saveSessionToFallbackStore(session: StoredPanelUserSession): void {
  try {
    const store = loadFallbackStore();
    if (!Array.isArray(store.panel_user_sessions)) {
      store.panel_user_sessions = [];
    }
    const serialized = toSerializableRow(session);
    const idx = store.panel_user_sessions.findIndex(
      (r: any) => r && (r.sessionId === session.sessionId || r.session_id === session.sessionId)
    );
    if (idx >= 0) {
      store.panel_user_sessions[idx] = serialized;
    } else {
      store.panel_user_sessions.unshift(serialized);
    }
    if (store.panel_user_sessions.length > 2500) {
      store.panel_user_sessions = store.panel_user_sessions.slice(0, 2500);
    }
    saveFallbackStore(store);
  } catch (err) {
    console.warn('[PanelSessions] Fallback save warning:', err);
  }
}

async function ensurePanelUserSessionsTable(pool: NonNullable<ReturnType<typeof getPgPool>>): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS panel_user_sessions (
      session_id VARCHAR(128) PRIMARY KEY,
      session_key VARCHAR(255) NOT NULL,
      user_id VARCHAR(160) NOT NULL,
      username VARCHAR(160) NOT NULL,
      full_name VARCHAR(255),
      role VARCHAR(120),
      user_type VARCHAR(32) DEFAULT 'local',
      ip_address VARCHAR(128) DEFAULT 'unknown',
      user_agent TEXT,
      device_type VARCHAR(32) DEFAULT 'unknown',
      browser_label VARCHAR(128),
      os_label VARCHAR(128),
      remember_me BOOLEAN DEFAULT FALSE,
      timeout_minutes INTEGER DEFAULT 60,
      timeout_mode VARCHAR(16) DEFAULT 'idle',
      status VARCHAR(32) DEFAULT 'active',
      logged_in_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_activity_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      expires_at TIMESTAMPTZ,
      closed_at TIMESTAMPTZ,
      closed_by VARCHAR(160),
      close_reason TEXT
    )
  `);
}

async function upsertSessionToPostgres(session: StoredPanelUserSession): Promise<boolean> {
  await ensurePostgresConnection();
  const pool = getPgPool();
  if (!isPostgresConnected() || !pool) return false;
  const runUpsert = () =>
    pool.query(
      `INSERT INTO panel_user_sessions (
        session_id, session_key, user_id, username, full_name, role, user_type,
        ip_address, user_agent, device_type, browser_label, os_label,
        remember_me, timeout_minutes, timeout_mode, status,
        logged_in_at, last_activity_at, expires_at, closed_at, closed_by, close_reason
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,
        $8,$9,$10,$11,$12,
        $13,$14,$15,$16,
        $17,$18,$19,$20,$21,$22
      )
      ON CONFLICT (session_id) DO UPDATE SET
        timeout_minutes = EXCLUDED.timeout_minutes,
        timeout_mode = EXCLUDED.timeout_mode,
        status = EXCLUDED.status,
        last_activity_at = EXCLUDED.last_activity_at,
        expires_at = EXCLUDED.expires_at,
        closed_at = EXCLUDED.closed_at,
        closed_by = EXCLUDED.closed_by,
        close_reason = EXCLUDED.close_reason`,
      [
        session.sessionId,
        session.sessionKey,
        session.userId,
        session.username,
        session.fullName,
        session.role,
        session.userType,
        session.ipAddress,
        session.userAgent,
        session.deviceType,
        session.browserLabel,
        session.osLabel,
        Boolean(session.rememberMe),
        session.timeoutMinutes,
        session.timeoutMode,
        session.status,
        session.loggedInAt,
        session.lastActivityAt,
        session.expiresAt,
        session.closedAt,
        session.closedBy,
        session.closeReason,
      ]
    );

  try {
    await runUpsert();
    return true;
  } catch (err: any) {
    if (err?.code === '42P01' || String(err?.message || '').includes('panel_user_sessions')) {
      try {
        await ensurePanelUserSessionsTable(pool);
        await runUpsert();
        return true;
      } catch (retryErr: any) {
        console.warn('[PanelSessions] PostgreSQL upsert retry warning:', retryErr?.message || retryErr);
        return false;
      }
    }
    console.warn('[PanelSessions] PostgreSQL upsert warning:', err?.message || err);
    return false;
  }
}

async function persistSessionRecord(session: StoredPanelUserSession): Promise<void> {
  const persistedToPg = await upsertSessionToPostgres(session);
  if (!persistedToPg) {
    saveSessionToFallbackStore(session);
  }
  lastPersistedActivityAtBySession.set(session.sessionId, Date.now());
}

function scheduleThrottledActivityPersist(session: StoredPanelUserSession): void {
  const lastSaved = lastPersistedActivityAtBySession.get(session.sessionId) || 0;
  const elapsed = Date.now() - lastSaved;
  if (elapsed >= ACTIVITY_PERSIST_THROTTLE_MS) {
    lastPersistedActivityAtBySession.set(session.sessionId, Date.now());
    void persistSessionRecord(session).catch(() => {});
    return;
  }
  if (pendingActivityPersistTimers.has(session.sessionId)) return;
  const delay = Math.max(1000, ACTIVITY_PERSIST_THROTTLE_MS - elapsed);
  const timer = setTimeout(() => {
    pendingActivityPersistTimers.delete(session.sessionId);
    const current = sessionCache.get(session.sessionId);
    if (current && current.status === 'active') {
      void persistSessionRecord(current).catch(() => {});
    }
  }, delay);
  if (typeof timer.unref === 'function') timer.unref();
  pendingActivityPersistTimers.set(session.sessionId, timer);
}

function evaluateAndMutateExpiration(session: StoredPanelUserSession, nowMs: number = Date.now()): boolean {
  if (session.status !== 'active') return false;
  if (session.timeoutMinutes > 0) {
    if (session.timeoutMode === 'idle') {
      const idleLimitMs = session.timeoutMinutes * 60_000;
      if (nowMs - session.lastActivityAtMs > idleLimitMs) {
        session.status = 'expired';
        session.closedAt = new Date(nowMs).toISOString();
        session.closedBy = 'system';
        session.closeReason = 'Inactivity timeout elapsed';
        void persistSessionRecord(session).catch(() => {});
        return false;
      }
    } else if (session.expiresAtMs && nowMs > session.expiresAtMs) {
      session.status = 'expired';
      session.closedAt = new Date(nowMs).toISOString();
      session.closedBy = 'system';
      session.closeReason = 'Fixed session duration expired';
      void persistSessionRecord(session).catch(() => {});
      return false;
    }
  }
  return true;
}

function validateSessionSync(payload: UserSessionPayload, options?: TokenVerifyOptions): boolean {
  if (!payload.sessionId) {
    return true;
  }
  ensureFallbackBootstrapped();
  const sess = sessionCache.get(payload.sessionId);
  if (!sess) {
    // If PG cache hasn't hydrated yet (or pre-upgrade token), avoid blocking until known invalid
    return !pgCacheHydrated;
  }

  const nowMs = Date.now();
  if (!evaluateAndMutateExpiration(sess, nowMs)) {
    return false;
  }

  if (!options?.skipActivityTouch) {
    sess.lastActivityAtMs = nowMs;
    sess.lastActivityAt = new Date(nowMs).toISOString();
    if (sess.timeoutMode === 'idle' && sess.timeoutMinutes > 0) {
      sess.expiresAtMs = nowMs + sess.timeoutMinutes * 60_000;
      sess.expiresAt = new Date(sess.expiresAtMs).toISOString();
    }
    scheduleThrottledActivityPersist(sess);
  }

  return true;
}

function extractSessionIdFromToken(token?: string | null): string | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0]) return null;
  try {
    const jsonStr = Buffer.from(parts[0], 'base64url').toString('utf-8');
    const payload = JSON.parse(jsonStr) as Partial<UserSessionPayload>;
    const sid = typeof payload?.sessionId === 'string' ? payload.sessionId.trim() : '';
    return sid || null;
  } catch {
    return null;
  }
}

export async function ensurePanelSessionLoadedForToken(token?: string | null): Promise<void> {
  const sessionId = extractSessionIdFromToken(token);
  if (!sessionId) return;

  ensureFallbackBootstrapped();
  if (sessionCache.has(sessionId)) return;

  try {
    await ensurePostgresConnection();
    const pool = getPgPool();
    if (isPostgresConnected() && pool) {
      const res = await pool.query(
        `SELECT * FROM panel_user_sessions WHERE session_id = $1 LIMIT 1`,
        [sessionId]
      );
      if (res.rows[0]) {
        const normalized = normalizeRowToStored(res.rows[0]);
        if (normalized) {
          sessionCache.set(normalized.sessionId, normalized);
          return;
        }
      }
    }
  } catch (err: any) {
    console.warn('[PanelSessions] On-demand PG session lookup warning:', err?.message || err);
  }

  try {
    const store = loadFallbackStore();
    const list = Array.isArray(store.panel_user_sessions) ? store.panel_user_sessions : [];
    const match = list.find(
      (r: any) => r && (r.sessionId === sessionId || r.session_id === sessionId)
    );
    if (match) {
      const normalized = normalizeRowToStored(match);
      if (normalized) {
        sessionCache.set(normalized.sessionId, normalized);
      }
    }
  } catch {}
}

// Register validator immediately so verifyToken uses live cache everywhere
registerSessionValidator(validateSessionSync);

export async function initPanelSessionsService(): Promise<void> {
  ensureFallbackBootstrapped();
  await ensurePostgresConnection();
  const pool = getPgPool();
  if (isPostgresConnected() && pool) {
    try {
      const res = await pool.query(
        `SELECT * FROM panel_user_sessions ORDER BY logged_in_at DESC LIMIT 3000`
      );
      for (const row of res.rows) {
        const normalized = normalizeRowToStored(row);
        if (normalized) {
          sessionCache.set(normalized.sessionId, normalized);
        }
      }
      pgCacheHydrated = true;
    } catch (err: any) {
      console.warn('[PanelSessions] PostgreSQL cache hydration warning:', err?.message || err);
    }
  }
}

export async function getUserCustomSessionTimeoutFromDb(
  actor: Partial<SessionActorIdentity>
): Promise<number | null> {
  const identifiers = resolveActorIdentifiers(actor);
  if (identifiers.length === 0) return null;

  await ensurePostgresConnection();
  const pool = getPgPool();
  if (isPostgresConnected() || pool) {
    if (pool) {
      try {
        const res = await pool.query(
          `SELECT session_timeout_minutes FROM user_security_profiles
           WHERE LOWER(user_id) = ANY($1::text[]) OR LOWER(username) = ANY($1::text[])
           LIMIT 1`,
          [identifiers]
        );
        if (res.rows[0]) {
          const val = res.rows[0].session_timeout_minutes;
          if (val === null || val === undefined) return null;
          const n = Math.round(Number(val));
          return Number.isFinite(n) && n >= 0 ? n : null;
        }
      } catch {}
    }
  }

  const store = loadFallbackStore();
  const idSet = new Set(identifiers);
  const match = (store.user_security_profiles || []).find(
    (p: any) =>
      p &&
      (idSet.has(String(p.user_id || '').toLowerCase()) ||
        idSet.has(String(p.username || '').toLowerCase()))
  );
  if (!match || match.session_timeout_minutes === null || match.session_timeout_minutes === undefined) {
    return null;
  }
  const n = Math.round(Number(match.session_timeout_minutes));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function computeEffectiveSessionMinutes(params: {
  globalTimeoutMinutes: number;
  userCustomMinutes: number | null;
  allowUserOverride: boolean;
  maxUserTimeoutMinutes: number;
}): number {
  const globalMin = Number.isFinite(params.globalTimeoutMinutes) && params.globalTimeoutMinutes >= 0
    ? Math.round(params.globalTimeoutMinutes)
    : 60;

  if (!params.allowUserOverride || params.userCustomMinutes === null || params.userCustomMinutes === undefined) {
    return globalMin;
  }

  const customMin = Math.round(Number(params.userCustomMinutes));
  if (!Number.isFinite(customMin) || customMin < 0) return globalMin;

  const maxCap = Number.isFinite(params.maxUserTimeoutMinutes) && params.maxUserTimeoutMinutes > 0
    ? Math.round(params.maxUserTimeoutMinutes)
    : 0;

  if (customMin === 0) {
    return maxCap > 0 ? maxCap : 0;
  }
  const clamped = Math.max(5, customMin);
  return maxCap > 0 ? Math.min(clamped, maxCap) : clamped;
}

export async function resolveEffectiveUserSessionPolicy(
  actor: Partial<SessionActorIdentity>,
  generalOverride?: PanelGeneralSettings | null
): Promise<{
  effectiveTimeoutMinutes: number;
  userCustomMinutes: number | null;
  globalTimeoutMinutes: number;
  timeoutMode: 'idle' | 'fixed';
  allowOverride: boolean;
  maxUserTimeoutMinutes: number;
}> {
  const general = generalOverride || (await getGeneralSettings().catch(() => null));
  const rawGlobalMin = general?.sessionInactivityTimeoutMin as unknown;
  const globalTimeoutMinutes =
    rawGlobalMin !== null && rawGlobalMin !== undefined && rawGlobalMin !== '' && Number.isFinite(Number(rawGlobalMin))
      ? Math.max(0, Math.round(Number(rawGlobalMin)))
      : 60;
  const timeoutMode: 'idle' | 'fixed' = general?.sessionTimeoutMode === 'fixed' ? 'fixed' : 'idle';
  const allowOverride = general?.allowUserSessionTimeoutOverride !== false;
  const rawMaxUserMin = general?.maxUserSessionTimeoutMin as unknown;
  const maxUserTimeoutMinutes =
    rawMaxUserMin !== null && rawMaxUserMin !== undefined && rawMaxUserMin !== '' && Number.isFinite(Number(rawMaxUserMin))
      ? Math.max(0, Math.round(Number(rawMaxUserMin)))
      : 10080;

  const userCustomMinutes = await getUserCustomSessionTimeoutFromDb(actor);
  const effectiveTimeoutMinutes = computeEffectiveSessionMinutes({
    globalTimeoutMinutes,
    userCustomMinutes,
    allowUserOverride: allowOverride,
    maxUserTimeoutMinutes,
  });

  return {
    effectiveTimeoutMinutes,
    userCustomMinutes,
    globalTimeoutMinutes,
    timeoutMode,
    allowOverride,
    maxUserTimeoutMinutes,
  };
}

export async function createIssuedUserSession(input: {
  userId: string;
  username: string;
  fullName?: string;
  email?: string;
  role?: string;
  userType?: 'local' | 'ad';
  policyId?: string;
  groups?: string[];
  rememberMe?: boolean;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{
  token: string;
  sessionId: string;
  effectiveTimeoutMinutes: number;
  timeoutMode: 'idle' | 'fixed';
  expiresAt: string | null;
}> {
  ensureFallbackBootstrapped();

  const policy = await resolveEffectiveUserSessionPolicy({
    userId: input.userId,
    username: input.username,
  });

  const sessionId = `sess_${crypto.randomUUID().replace(/-/g, '')}`;
  const rememberMe = Boolean(input.rememberMe);

  // Cryptographic token ceiling: long enough so active 'idle' sessions or custom extensions work seamlessly
  const baseEnvelopeMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
  const requestedMs =
    policy.effectiveTimeoutMinutes > 0
      ? policy.effectiveTimeoutMinutes * 60_000
      : 30 * 24 * 60 * 60 * 1000;
  const envelopeMs = Math.max(baseEnvelopeMs, requestedMs);

  const token = generateToken(
    {
      userId: input.userId,
      username: input.username,
      fullName: input.fullName || input.username,
      email: input.email || '',
      role: input.role || 'Operator',
      userType: input.userType === 'ad' ? 'ad' : 'local',
      policyId: input.policyId,
      groups: input.groups,
      sessionId,
    },
    rememberMe,
    envelopeMs
  );

  const sessionKey = crypto.createHash('sha256').update(token).digest('hex').slice(0, 14);
  const nowMs = Date.now();
  const uaStr = String(input.userAgent || '');
  const uaInfo = parseUserAgentDetails(uaStr);
  const expiresAtMs =
    policy.effectiveTimeoutMinutes > 0
      ? nowMs + policy.effectiveTimeoutMinutes * 60_000
      : null;

  const stored: StoredPanelUserSession = {
    sessionId,
    sessionKey,
    userId: input.userId,
    username: input.username,
    fullName: input.fullName || input.username,
    role: input.role || 'Operator',
    userType: input.userType || 'local',
    ipAddress: normalizeAuditIpAddress(input.ipAddress || '127.0.0.1'),
    userAgent: uaStr,
    deviceType: uaInfo.deviceType,
    browserLabel: uaInfo.browserLabel,
    osLabel: uaInfo.osLabel,
    rememberMe,
    timeoutMinutes: policy.effectiveTimeoutMinutes,
    timeoutMode: policy.timeoutMode,
    status: 'active',
    loggedInAt: new Date(nowMs).toISOString(),
    loggedInAtMs: nowMs,
    lastActivityAt: new Date(nowMs).toISOString(),
    lastActivityAtMs: nowMs,
    expiresAt: expiresAtMs ? new Date(expiresAtMs).toISOString() : null,
    expiresAtMs,
    closedAt: null,
    closedBy: null,
    closeReason: null,
  };

  sessionCache.set(sessionId, stored);
  await persistSessionRecord(stored);

  return {
    token,
    sessionId,
    effectiveTimeoutMinutes: policy.effectiveTimeoutMinutes,
    timeoutMode: policy.timeoutMode,
    expiresAt: stored.expiresAt,
  };
}

export async function markPanelSessionLoggedOut(sessionId?: string | null): Promise<void> {
  if (!sessionId) return;
  ensureFallbackBootstrapped();
  const sess = sessionCache.get(sessionId);
  if (!sess || sess.status !== 'active') return;
  const nowIso = new Date().toISOString();
  sess.status = 'logged_out';
  sess.closedAt = nowIso;
  sess.closedBy = sess.username;
  sess.closeReason = 'User logged out';
  await persistSessionRecord(sess);
}

export function touchPanelSessionFromWs(sessionId?: string | null): void {
  if (!sessionId) return;
  ensureFallbackBootstrapped();
  const sess = sessionCache.get(sessionId);
  if (!sess) return;
  const nowMs = Date.now();
  if (!evaluateAndMutateExpiration(sess, nowMs)) {
    commsBridge?.disconnectBySessionId(sessionId, 'Session expired');
    return;
  }
  sess.lastActivityAtMs = nowMs;
  sess.lastActivityAt = new Date(nowMs).toISOString();
  if (sess.timeoutMode === 'idle' && sess.timeoutMinutes > 0) {
    sess.expiresAtMs = nowMs + sess.timeoutMinutes * 60_000;
    sess.expiresAt = new Date(sess.expiresAtMs).toISOString();
  }
  scheduleThrottledActivityPersist(sess);
}

export function getActiveSessionSnapshotById(sessionId?: string | null): StoredPanelUserSession | null {
  if (!sessionId) return null;
  ensureFallbackBootstrapped();
  return sessionCache.get(sessionId) || null;
}

export async function onUserTimeoutPreferenceUpdated(
  actor: SessionActorIdentity,
  generalOverride?: PanelGeneralSettings | null
): Promise<void> {
  ensureFallbackBootstrapped();
  const policy = await resolveEffectiveUserSessionPolicy(actor, generalOverride);
  const idSet = new Set(resolveActorIdentifiers(actor));
  const nowMs = Date.now();

  const updatedSessions: StoredPanelUserSession[] = [];
  for (const sess of sessionCache.values()) {
    if (sess.status !== 'active') continue;
    if (!sessionMatchesActor(sess, idSet)) continue;

    sess.timeoutMinutes = policy.effectiveTimeoutMinutes;
    sess.timeoutMode = policy.timeoutMode;

    if (policy.effectiveTimeoutMinutes === 0) {
      sess.expiresAtMs = null;
      sess.expiresAt = null;
    } else if (policy.timeoutMode === 'idle') {
      sess.expiresAtMs = Math.max(nowMs, sess.lastActivityAtMs) + policy.effectiveTimeoutMinutes * 60_000;
      sess.expiresAt = new Date(sess.expiresAtMs).toISOString();
    } else {
      sess.expiresAtMs = sess.loggedInAtMs + policy.effectiveTimeoutMinutes * 60_000;
      sess.expiresAt = new Date(sess.expiresAtMs).toISOString();
    }

    evaluateAndMutateExpiration(sess, nowMs);
    updatedSessions.push(sess);
  }

  for (const s of updatedSessions) {
    await persistSessionRecord(s);
    if (s.status === 'expired') {
      commsBridge?.disconnectBySessionId(s.sessionId, 'Session expired');
    }
  }
}

export async function onGlobalSessionSettingsUpdated(
  settings: PanelGeneralSettings
): Promise<void> {
  ensureFallbackBootstrapped();
  const nowMs = Date.now();
  const userPolicyCache = new Map<string, number>();

  for (const sess of sessionCache.values()) {
    if (sess.status !== 'active') continue;
    const uKey = `${sess.userId}::${sess.username}`.toLowerCase();
    let effectiveMin = userPolicyCache.get(uKey);
    if (effectiveMin === undefined) {
      const policy = await resolveEffectiveUserSessionPolicy(
        { userId: sess.userId, username: sess.username },
        settings
      );
      effectiveMin = policy.effectiveTimeoutMinutes;
      userPolicyCache.set(uKey, effectiveMin);
    }

    const mode: 'idle' | 'fixed' = settings.sessionTimeoutMode === 'fixed' ? 'fixed' : 'idle';
    sess.timeoutMinutes = effectiveMin;
    sess.timeoutMode = mode;

    if (effectiveMin === 0) {
      sess.expiresAtMs = null;
      sess.expiresAt = null;
    } else if (mode === 'idle') {
      sess.expiresAtMs = Math.max(nowMs, sess.lastActivityAtMs) + effectiveMin * 60_000;
      sess.expiresAt = new Date(sess.expiresAtMs).toISOString();
    } else {
      sess.expiresAtMs = sess.loggedInAtMs + effectiveMin * 60_000;
      sess.expiresAt = new Date(sess.expiresAtMs).toISOString();
    }

    const stillActive = evaluateAndMutateExpiration(sess, nowMs);
    await persistSessionRecord(sess);
    if (!stillActive) {
      commsBridge?.disconnectBySessionId(sess.sessionId, 'Session expired');
    }
  }
}

export async function listUserPanelSessions(
  actor: SessionActorIdentity,
  currentSessionId?: string | null,
  currentSessionKey?: string | null
): Promise<{
  sessions: UserPanelSessionItem[];
  summary: UserPanelSessionsSummary;
}> {
  ensureFallbackBootstrapped();
  const identifiers = resolveActorIdentifiers(actor);
  const idSet = new Set(identifiers);

  // Pull fresh rows from PostgreSQL if connected so multi-worker / restarts stay accurate
  await ensurePostgresConnection();
  const pool = getPgPool();
  if (isPostgresConnected() && pool && identifiers.length > 0) {
    try {
      const res = await pool.query(
        `SELECT * FROM panel_user_sessions
         WHERE LOWER(user_id) = ANY($1::text[]) OR LOWER(username) = ANY($1::text[])
         ORDER BY logged_in_at DESC
         LIMIT $2`,
        [identifiers, MAX_SESSIONS_PER_USER_HISTORY]
      );
      for (const row of res.rows) {
        const normalized = normalizeRowToStored(row);
        if (normalized) {
          const cached = sessionCache.get(normalized.sessionId);
          if (!cached || cached.lastActivityAtMs < normalized.lastActivityAtMs || normalized.status !== 'active') {
            sessionCache.set(normalized.sessionId, normalized);
          }
        }
      }
    } catch (err: any) {
      console.warn('[PanelSessions] listUserPanelSessions PG warning:', err?.message || err);
    }
  }

  const nowMs = Date.now();
  const liveSockets = commsBridge
    ? commsBridge.getLiveSocketsForUser({ userId: actor.userId, username: actor.username })
    : [];

  const liveBySessionId = new Map<string, LiveSocketSessionSummary>();
  const liveBySessionKey = new Map<string, LiveSocketSessionSummary>();
  for (const ls of liveSockets) {
    if (ls.sessionId) liveBySessionId.set(ls.sessionId, ls);
    if (ls.sessionKey) liveBySessionKey.set(ls.sessionKey, ls);
  }

  const userSessions: StoredPanelUserSession[] = [];
  const seenKeys = new Set<string>();

  for (const sess of sessionCache.values()) {
    if (!sessionMatchesActor(sess, idSet)) continue;
    evaluateAndMutateExpiration(sess, nowMs);
    userSessions.push(sess);
    seenKeys.add(sess.sessionKey);
  }

  const items: UserPanelSessionItem[] = userSessions.map((sess) => {
    const live =
      liveBySessionId.get(sess.sessionId) || liveBySessionKey.get(sess.sessionKey);
    const isActive = sess.status === 'active';
    const isOnlineNow = Boolean(isActive && live && live.tabCount > 0);
    const livePresence: 'online' | 'idle' | 'offline' = !isActive
      ? 'offline'
      : live
      ? live.presence
      : nowMs - sess.lastActivityAtMs < 150_000
      ? 'online'
      : 'idle';

    const effectiveLastActivityMs =
      live && live.lastActivityAtMs > sess.lastActivityAtMs
        ? live.lastActivityAtMs
        : sess.lastActivityAtMs;
    const endTimeMs = sess.closedAt ? parseTsMs(sess.closedAt, nowMs) : nowMs;
    const durationSec = Math.max(0, Math.floor((endTimeMs - sess.loggedInAtMs) / 1000));
    const isCurrentSession = Boolean(
      (currentSessionId && sess.sessionId === currentSessionId) ||
        (currentSessionKey && sess.sessionKey === currentSessionKey)
    );

    return {
      sessionId: sess.sessionId,
      sessionKey: sess.sessionKey,
      userId: sess.userId,
      username: sess.username,
      ipAddress:
        sess.ipAddress === 'Unknown' && live?.ipAddress && live.ipAddress !== 'Unknown'
          ? live.ipAddress
          : sess.ipAddress,
      userAgent: sess.userAgent || null,
      deviceType:
        sess.deviceType === 'unknown' && live?.deviceType && live.deviceType !== 'unknown'
          ? live.deviceType
          : sess.deviceType,
      browserLabel:
        sess.browserLabel === 'Unknown' && live?.browserLabel && live.browserLabel !== 'Unknown'
          ? live.browserLabel
          : sess.browserLabel,
      osLabel:
        sess.osLabel === 'Unknown' && live?.osLabel && live.osLabel !== 'Unknown'
          ? live.osLabel
          : sess.osLabel,
      authMethod: sess.userType,
      rememberMe: sess.rememberMe,
      status: sess.status,
      isOnlineNow: isOnlineNow || (isActive && livePresence === 'online'),
      livePresence,
      activeTabsCount: isActive && live ? live.tabCount : 0,
      timeoutMinutes: sess.timeoutMinutes,
      timeoutMode: sess.timeoutMode,
      loggedInAt: sess.loggedInAt,
      lastActivityAt: new Date(effectiveLastActivityMs).toISOString(),
      expiresAt: sess.expiresAt,
      closedAt: sess.closedAt,
      closedBy: sess.closedBy,
      closeReason: sess.closeReason,
      durationSec,
      isCurrentSession,
    };
  });

  // Sort: Current & Active/Online first, then active/idle, then newest closed/expired
  items.sort((a, b) => {
    const rank = (x: UserPanelSessionItem) => {
      if (x.isCurrentSession && x.status === 'active') return 0;
      if (x.status === 'active' && x.isOnlineNow) return 1;
      if (x.status === 'active') return 2;
      return 3;
    };
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    return Date.parse(b.lastActivityAt) - Date.parse(a.lastActivityAt);
  });

  const limited = items.slice(0, MAX_SESSIONS_PER_USER_HISTORY);
  const uniqueIps = new Set<string>();
  let activeCount = 0;
  let onlineNowCount = 0;
  let openTabsCount = 0;

  for (const s of limited) {
    if (s.ipAddress && s.ipAddress !== 'Unknown') uniqueIps.add(s.ipAddress);
    if (s.status === 'active') {
      activeCount += 1;
      if (s.isOnlineNow) onlineNowCount += 1;
      openTabsCount += s.activeTabsCount;
    }
  }

  return {
    sessions: limited,
    summary: {
      totalCount: limited.length,
      activeCount,
      onlineNowCount,
      openTabsCount,
      uniqueIpsCount: uniqueIps.size,
    },
  };
}

export async function revokeUserPanelSessionById(
  actor: SessionActorIdentity,
  sessionId: string
): Promise<{ found: boolean; authorized: boolean; revoked: boolean; session?: StoredPanelUserSession }> {
  ensureFallbackBootstrapped();
  const cleanId = (sessionId || '').trim();
  if (!cleanId) return { found: false, authorized: false, revoked: false };

  let sess = sessionCache.get(cleanId) || null;
  if (!sess) {
    await ensurePostgresConnection();
    const pool = getPgPool();
    if (isPostgresConnected() && pool) {
      try {
        const res = await pool.query(
          `SELECT * FROM panel_user_sessions WHERE session_id = $1 LIMIT 1`,
          [cleanId]
        );
        if (res.rows[0]) {
          sess = normalizeRowToStored(res.rows[0]);
          if (sess) sessionCache.set(sess.sessionId, sess);
        }
      } catch {}
    }
  }

  if (!sess) {
    return { found: false, authorized: false, revoked: false };
  }

  const actorIds = new Set(resolveActorIdentifiers(actor));
  if (!sessionMatchesActor(sess, actorIds)) {
    return { found: true, authorized: false, revoked: false };
  }

  const nowIso = new Date().toISOString();
  const alreadyClosed = sess.status !== 'active';
  sess.status = 'revoked';
  if (!sess.closedAt) sess.closedAt = nowIso;
  sess.closedBy = actor.username;
  sess.closeReason = 'Terminated by user from Profile & Security';

  await persistSessionRecord(sess);
  commsBridge?.disconnectBySessionId(sess.sessionId, 'Session closed by user');
  commsBridge?.disconnectBySessionKey(sess.sessionKey, 'Session closed by user');

  return { found: true, authorized: true, revoked: !alreadyClosed, session: sess };
}

export async function revokeAllOtherUserPanelSessions(
  actor: SessionActorIdentity,
  currentSessionId?: string | null,
  includeCurrent: boolean = false
): Promise<{ closedCount: number }> {
  ensureFallbackBootstrapped();
  const actorIds = new Set(resolveActorIdentifiers(actor));
  const nowIso = new Date().toISOString();
  let closedCount = 0;

  for (const sess of sessionCache.values()) {
    if (sess.status !== 'active') continue;
    if (!sessionMatchesActor(sess, actorIds)) continue;
    if (!includeCurrent && currentSessionId && sess.sessionId === currentSessionId) continue;

    sess.status = 'revoked';
    sess.closedAt = nowIso;
    sess.closedBy = actor.username;
    sess.closeReason = includeCurrent
      ? 'All user sessions terminated from Profile & Security'
      : 'Other active sessions closed from Profile & Security';
    await persistSessionRecord(sess);
    commsBridge?.disconnectBySessionId(sess.sessionId, 'Session closed by user');
    commsBridge?.disconnectBySessionKey(sess.sessionKey, 'Session closed by user');
    closedCount += 1;
  }

  return { closedCount };
}
