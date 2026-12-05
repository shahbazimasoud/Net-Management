import http from 'http';
import https from 'https';
import net from 'net';
import {
  ExternalApiAuthType,
  ExternalApiHeaderPair,
  ExternalApiIntegrationRecord,
  ExternalApiProvider,
  getExternalApiIntegrationByIdOrSlugFromDb,
  recordExternalApiTestResultInDb,
} from './db';
import { decryptServerSecret } from './vaultCrypto';

const BLOCKED_HOP_HEADERS = new Set([
  'host',
  'content-length',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
]);

export function isPrivateOrLocalHost(hostname: string): boolean {
  const clean = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return false;
  if (clean === 'localhost' || clean === '127.0.0.1' || clean === '::1' || clean.endsWith('.local')) {
    return true;
  }
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map((n) => Number(n));
    if (parts.length === 4) {
      if (parts[0] === 10) return true;
      if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
      if (parts[0] === 192 && parts[1] === 168) return true;
      if (parts[0] === 127) return true;
      if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    }
  }
  return false;
}

export function normalizeExternalApiUrlInput(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  // Preserve non-HTTP schemes like ftp://, file://, etc. so validateExternalApiUrl rejects them explicitly
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) return trimmed;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return trimmed;
  // Bare IP or host[:port] (e.g. 192.168.1.99 or 192.168.1.99:8443) -> default to HTTPS
  return `https://${trimmed}`;
}

export function validateExternalApiUrl(rawUrl: string): URL {
  const trimmed = normalizeExternalApiUrlInput(rawUrl);
  if (!trimmed) {
    throw new Error('Base URL or IP is required.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid Base URL format. Example: https://192.168.10.1:8443');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS protocols are permitted for API integrations.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Do not embed credentials inside the URL. Use the Username and Secret fields instead.');
  }

  const hostLower = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    hostLower === 'metadata.google.internal' ||
    hostLower === 'metadata' ||
    hostLower === '169.254.169.254' ||
    hostLower === 'fd00:ec2::254'
  ) {
    throw new Error('Access to cloud metadata endpoints is strictly prohibited.');
  }
  if (net.isIPv4(hostLower) && hostLower.startsWith('169.254.')) {
    throw new Error('Link-local metadata addresses (169.254.0.0/16) are not permitted.');
  }
  if (net.isIPv6(hostLower) && hostLower.startsWith('fe80:')) {
    throw new Error('Link-local IPv6 addresses are not permitted.');
  }
  return parsed;
}

export function sanitizeApiHeaders(rawHeaders?: ExternalApiHeaderPair[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (!Array.isArray(rawHeaders)) return out;
  for (const h of rawHeaders) {
    const key = String(h?.key || '').trim();
    const val = String(h?.value ?? '').trim();
    if (!key) continue;
    if (!/^[A-Za-z0-9-]+$/.test(key)) continue;
    if (BLOCKED_HOP_HEADERS.has(key.toLowerCase())) continue;
    if (/[\r\n\0]/.test(val)) continue;
    out[key] = val.slice(0, 1024);
  }
  return out;
}

export function buildTargetUrlWithPath(baseUrl: string, relativePath?: string): URL {
  const baseParsed = validateExternalApiUrl(baseUrl);
  const rel = String(relativePath || '').trim();
  if (!rel) return baseParsed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rel) || rel.startsWith('//')) {
    throw new Error('Relative path must not contain a scheme or external host.');
  }
  if (/[\r\n\0]/.test(rel)) {
    throw new Error('Path contains disallowed characters.');
  }
  const cleanRel = rel.startsWith('/') ? rel : `/${rel}`;
  // Guard against accidental /api/v2 duplication if the user pasted a full /api/v2/... path in Base URL
  if (/^\/api\/v2(?:\/|$)/i.test(cleanRel) && /\/api\/v2(?:\/.*)?$/i.test(baseParsed.pathname)) {
    baseParsed.pathname = baseParsed.pathname.replace(/\/api\/v2(?:\/.*)?$/i, '') || '/';
    baseParsed.search = '';
  }
  // Guard against accidental /api/v3 duplication (e.g. ManageEngine ServiceDesk Plus API v3 URLs)
  if (/^\/api\/v3(?:\/|$)/i.test(cleanRel) && /\/api\/v3(?:\/.*)?$/i.test(baseParsed.pathname)) {
    baseParsed.pathname = baseParsed.pathname.replace(/\/api\/v3(?:\/.*)?$/i, '') || '/';
    baseParsed.search = '';
  }
  const cleanBase = baseParsed.toString().replace(/\/+$/, '');
  return validateExternalApiUrl(`${cleanBase}${cleanRel}`);
}

function redactSecretInUrl(urlObj: URL, queryKey?: string): string {
  const copy = new URL(urlObj.toString());
  if (queryKey && copy.searchParams.has(queryKey)) {
    copy.searchParams.set(queryKey, '******');
  }
  return copy.toString();
}

function applyAuthToRequest(
  authType: ExternalApiAuthType,
  headerName: string,
  username: string,
  plainSecret: string,
  urlObj: URL,
  headers: Record<string, string>
): { redactedUrl: string } {
  const cleanHeader = /^[A-Za-z0-9_-]+$/.test(String(headerName || '').trim())
    ? String(headerName).trim()
    : authType === 'api_key_query'
    ? 'access_token'
    : authType === 'api_key_header'
    ? 'X-API-Key'
    : 'Authorization';

  let redactedQueryParam: string | undefined;

  if (authType === 'bearer' && plainSecret) {
    headers['Authorization'] = `Bearer ${plainSecret}`;
  } else if (authType === 'api_key_header' && plainSecret) {
    headers[cleanHeader] = plainSecret;
  } else if (authType === 'api_key_query' && plainSecret) {
    urlObj.searchParams.set(cleanHeader, plainSecret);
    redactedQueryParam = cleanHeader;
  } else if (authType === 'basic' && (username || plainSecret)) {
    const encoded = Buffer.from(`${username}:${plainSecret}`, 'utf8').toString('base64');
    headers['Authorization'] = `Basic ${encoded}`;
  }

  return {
    redactedUrl: redactSecretInUrl(urlObj, redactedQueryParam),
  };
}

export interface LowLevelHttpResult {
  httpCode: number;
  statusMessage: string;
  headers: http.IncomingHttpHeaders;
  bodyText: string;
  latencyMs: number;
}

export function unwrapNetworkError(err: any): { code: string; message: string } {
  const rawCode = String(err?.code || '').trim();
  const rawMessage = String(err?.message || '').trim();
  const nested = Array.isArray(err?.errors) ? err.errors : [];
  if (rawMessage) {
    return { code: rawCode, message: rawMessage };
  }
  const nestedMessages: string[] = [];
  let resolvedCode = rawCode;
  for (const sub of nested) {
    if (!resolvedCode && sub?.code) {
      resolvedCode = String(sub.code).trim();
    }
    const subMsg = String(sub?.message || '').trim();
    if (subMsg) {
      nestedMessages.push(subMsg);
    } else if (sub?.code) {
      nestedMessages.push(
        `${String(sub.code)}${sub?.address ? ` ${sub.address}` : ''}${sub?.port ? `:${sub.port}` : ''}`
      );
    }
  }
  if (nestedMessages.length > 0) {
    return {
      code: resolvedCode,
      message: nestedMessages.slice(0, 2).join('; '),
    };
  }
  if (resolvedCode) {
    return { code: resolvedCode, message: resolvedCode };
  }
  return { code: '', message: 'Network connection failed' };
}

function executeNodeHttpRequest(
  urlObj: URL,
  options: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    verifySsl: boolean;
    timeoutMs: number;
    legacyTls?: boolean;
  }
): Promise<LowLevelHttpResult> {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const isHttps = urlObj.protocol === 'https:';
    const transport = isHttps ? https : http;
    const effectiveTimeoutMs = Math.min(60000, Math.max(1000, Number(options.timeoutMs) || 15000));

    const reqHeaders: Record<string, string> = {
      Accept: 'application/json, text/plain, */*',
      'User-Agent': 'NetTopology-API-Connector/1.0',
      Connection: 'close',
      ...options.headers,
    };

    if (options.body !== undefined && !reqHeaders['Content-Type']) {
      reqHeaders['Content-Type'] = 'application/json';
    }
    if (options.body !== undefined) {
      reqHeaders['Content-Length'] = String(Buffer.byteLength(options.body, 'utf8'));
    }

    const reqOptions: https.RequestOptions = {
      method: options.method,
      hostname: urlObj.hostname,
      port: urlObj.port ? Number(urlObj.port) : isHttps ? 443 : 80,
      path: `${urlObj.pathname}${urlObj.search}`,
      headers: reqHeaders,
      agent: false,
      timeout: effectiveTimeoutMs,
      ...(isHttps
        ? {
            rejectUnauthorized: options.verifySsl !== false,
            ...(options.verifySsl === false ? { checkServerIdentity: () => undefined } : {}),
            ...(options.legacyTls
              ? {
                  minVersion: 'TLSv1' as any,
                  ciphers: 'DEFAULT:@SECLEVEL=0',
                }
              : {}),
          }
        : {}),
    };

    let settled = false;
    let req: http.ClientRequest | null = null;
    let hardTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (hardTimer) {
        clearTimeout(hardTimer);
        hardTimer = null;
      }
    };

    const finishResolve = (result: LowLevelHttpResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const finishReject = (err: any) => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        req?.destroy();
      } catch {}
      const unwrapped = unwrapNetworkError(err);
      if (err instanceof Error && err.message && !Array.isArray((err as any).errors)) {
        reject(err);
        return;
      }
      const wrapped: any = new Error(unwrapped.message);
      if (unwrapped.code) wrapped.code = unwrapped.code;
      reject(wrapped);
    };

    // Hard deadline covers DNS lookup, TCP handshake, TLS handshake, and response body
    // so an unreachable target NEVER stalls the Express route until reverse proxy 504s.
    hardTimer = setTimeout(() => {
      const timeoutErr: any = new Error(`Connection timed out after ${effectiveTimeoutMs} ms`);
      timeoutErr.code = 'ETIMEDOUT';
      finishReject(timeoutErr);
    }, effectiveTimeoutMs + 250);

    req = transport.request(reqOptions, (res) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      const maxBytes = 4 * 1024 * 1024; // 4MB safety cap

      res.on('data', (chunk: Buffer) => {
        if (totalBytes < maxBytes) {
          chunks.push(chunk);
          totalBytes += chunk.length;
        }
      });

      res.on('error', (err) => {
        finishReject(err);
      });

      res.on('end', () => {
        const bodyText = Buffer.concat(chunks).toString('utf8');
        finishResolve({
          httpCode: res.statusCode || 0,
          statusMessage: res.statusMessage || '',
          headers: res.headers,
          bodyText,
          latencyMs: Math.max(1, Date.now() - startedAt),
        });
      });
    });

    req.on('timeout', () => {
      const timeoutErr: any = new Error(`Request timed out after ${effectiveTimeoutMs} ms`);
      timeoutErr.code = 'ETIMEDOUT';
      finishReject(timeoutErr);
    });

    req.on('error', (err) => {
      finishReject(err);
    });

    if (options.body !== undefined) {
      req.write(options.body);
    }
    req.end();
  });
}

function isTlsCompatError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  return (
    code === 'EPROTO' ||
    code.startsWith('ERR_SSL_') ||
    /EE_KEY_TOO_SMALL|WRONG_VERSION_NUMBER|UNSUPPORTED_PROTOCOL|HANDSHAKE_FAILURE|NO_CIPHERS_AVAILABLE|legacy renegotiation/i.test(
      msg
    )
  );
}

/**
 * Adaptive TLS transport: uses modern TLS first; if verifySsl=false and the remote appliance
 * rejects modern OpenSSL defaults (e.g. legacy FortiOS 6.x self-signed 1024-bit certs / TLS 1.1),
 * gracefully retries once with permissive legacy TLS ciphers.
 */
async function executeNodeHttpAdaptive(
  urlObj: URL,
  options: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    verifySsl: boolean;
    timeoutMs: number;
  }
): Promise<LowLevelHttpResult> {
  try {
    return await executeNodeHttpRequest(urlObj, options);
  } catch (err: any) {
    if (urlObj.protocol === 'https:' && options.verifySsl === false && isTlsCompatError(err)) {
      return await executeNodeHttpRequest(urlObj, { ...options, legacyTls: true });
    }
    throw err;
  }
}

interface FortigateWebSession {
  cookieHeader: string;
  csrfToken: string;
  createdAt: number;
}
const FORTIGATE_SESSION_CACHE = new Map<string, FortigateWebSession>();
const FORTIGATE_SESSION_TTL_MS = 4 * 60_000;

function extractFortiSessionFromSetCookie(setCookieHeaders: string | string[] | undefined): {
  cookieHeader: string;
  csrfToken: string;
} | null {
  const list = Array.isArray(setCookieHeaders)
    ? setCookieHeaders
    : typeof setCookieHeaders === 'string'
    ? [setCookieHeaders]
    : [];
  const pairs: string[] = [];
  let csrfToken = '';
  let hasAuthCookie = false;

  for (const raw of list) {
    const firstSeg = String(raw || '').split(';')[0].trim();
    if (!firstSeg || !firstSeg.includes('=')) continue;
    const eqIdx = firstSeg.indexOf('=');
    const k = firstSeg.slice(0, eqIdx).trim();
    const v = firstSeg.slice(eqIdx + 1).trim();
    if (!k) continue;
    pairs.push(`${k}=${v}`);
    if (/^APSCOOKIE/i.test(k) && v && v !== '0%260') {
      hasAuthCookie = true;
    }
    if (/^ccsrftoken/i.test(k) && v) {
      csrfToken = v.replace(/^"+|"+$/g, '');
    }
  }
  if (!hasAuthCookie || pairs.length === 0) return null;
  return { cookieHeader: pairs.join('; '), csrfToken };
}

async function getOrEstablishFortiWebSession(params: {
  cacheKey: string;
  baseUrl: string;
  username: string;
  password: string;
  verifySsl: boolean;
  timeoutMs: number;
  forceRefresh?: boolean;
}): Promise<FortigateWebSession | null> {
  if (!params.username || !params.password) return null;
  const cached = !params.forceRefresh ? FORTIGATE_SESSION_CACHE.get(params.cacheKey) : undefined;
  if (cached && Date.now() - cached.createdAt < FORTIGATE_SESSION_TTL_MS) {
    return cached;
  }

  const loginUrl = buildTargetUrlWithPath(params.baseUrl, '/logincheck');
  const formBody = `username=${encodeURIComponent(params.username)}&secretkey=${encodeURIComponent(params.password)}&ajax=1`;
  const loginRes = await executeNodeHttpAdaptive(loginUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formBody,
    verifySsl: params.verifySsl,
    timeoutMs: Math.min(params.timeoutMs, 10000),
  });

  if (loginRes.httpCode < 200 || loginRes.httpCode >= 400) {
    return null;
  }
  const parsed = extractFortiSessionFromSetCookie(loginRes.headers['set-cookie']);
  if (!parsed) return null;

  const session: FortigateWebSession = {
    cookieHeader: parsed.cookieHeader,
    csrfToken: parsed.csrfToken,
    createdAt: Date.now(),
  };
  FORTIGATE_SESSION_CACHE.set(params.cacheKey, session);
  return session;
}

export interface InvokeExternalApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  relativePath?: string;
  query?: Record<string, string | number | boolean | undefined>;
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
}

export interface InvokeExternalApiResponse<T = any> {
  ok: boolean;
  httpCode: number;
  latencyMs: number;
  responseDateMs?: number;
  connectorId: string;
  connectorSlug: string;
  connectorName: string;
  provider: ExternalApiIntegrationRecord['provider'];
  data: T | null;
  rawText: string;
}

/**
 * Reusable server-side API invocation client for future modules (e.g., FortiGate, Zabbix, etc.).
 * Decrypts connector secrets strictly inside server memory and never exposes credentials to clients.
 */
export async function invokeExternalApiConnector<T = any>(
  idOrSlug: string,
  options: InvokeExternalApiOptions = {}
): Promise<InvokeExternalApiResponse<T>> {
  const connector = await getExternalApiIntegrationByIdOrSlugFromDb(idOrSlug);
  if (!connector) {
    throw new Error(`External API connector "${idOrSlug}" was not found.`);
  }
  if (!connector.enabled) {
    throw new Error(`External API connector "${connector.name}" is currently disabled.`);
  }

  const targetUrl = buildTargetUrlWithPath(connector.baseUrl, options.relativePath);
  if (options.query) {
    for (const [qk, qv] of Object.entries(options.query)) {
      if (qv !== undefined && qv !== null) {
        targetUrl.searchParams.set(qk, String(qv));
      }
    }
  }

  const headers = sanitizeApiHeaders(connector.defaultHeaders);
  if (options.headers) {
    for (const [hk, hv] of Object.entries(options.headers)) {
      if (!/^[A-Za-z0-9-]+$/.test(hk)) continue;
      if (BLOCKED_HOP_HEADERS.has(hk.toLowerCase())) continue;
      if (/[\r\n\0]/.test(String(hv))) continue;
      headers[hk] = String(hv);
    }
  }

  const serializedBody =
    options.body === undefined
      ? undefined
      : typeof options.body === 'string'
      ? options.body
      : JSON.stringify(options.body);

  const effectiveTimeoutMs = Math.min(
    60000,
    Math.max(1000, options.timeoutMs || connector.timeoutMs || 15000)
  );

  let plainSecret = '';
  let res: LowLevelHttpResult;
  try {
    if (connector.authType !== 'none' && connector.encryptedSecret) {
      plainSecret = decryptServerSecret(connector.encryptedSecret);
    }

    const legacyCandidateHeaders = { ...headers };
    const method = options.method || 'GET';

    if (
      connector.provider === 'fortigate' &&
      connector.authType === 'basic' &&
      connector.username &&
      plainSecret
    ) {
      const session = await getOrEstablishFortiWebSession({
        cacheKey: connector.id,
        baseUrl: connector.baseUrl,
        username: connector.username,
        password: plainSecret,
        verifySsl: connector.verifySsl,
        timeoutMs: effectiveTimeoutMs,
      });
      if (session) {
        const sessHeaders = {
          ...legacyCandidateHeaders,
          Cookie: session.cookieHeader,
          ...(session.csrfToken ? { 'X-CSRFTOKEN': session.csrfToken } : {}),
        };
        res = await executeNodeHttpAdaptive(targetUrl, {
          method,
          headers: sessHeaders,
          body: serializedBody,
          verifySsl: connector.verifySsl,
          timeoutMs: effectiveTimeoutMs,
        });
        if (res.httpCode === 401 || res.httpCode === 403) {
          const fresh = await getOrEstablishFortiWebSession({
            cacheKey: connector.id,
            baseUrl: connector.baseUrl,
            username: connector.username,
            password: plainSecret,
            verifySsl: connector.verifySsl,
            timeoutMs: effectiveTimeoutMs,
            forceRefresh: true,
          });
          if (fresh) {
            res = await executeNodeHttpAdaptive(targetUrl, {
              method,
              headers: {
                ...legacyCandidateHeaders,
                Cookie: fresh.cookieHeader,
                ...(fresh.csrfToken ? { 'X-CSRFTOKEN': fresh.csrfToken } : {}),
              },
              body: serializedBody,
              verifySsl: connector.verifySsl,
              timeoutMs: effectiveTimeoutMs,
            });
          }
        }
      } else {
        applyAuthToRequest(
          connector.authType,
          connector.headerName,
          connector.username,
          plainSecret,
          targetUrl,
          headers
        );
        res = await executeNodeHttpAdaptive(targetUrl, {
          method,
          headers,
          body: serializedBody,
          verifySsl: connector.verifySsl,
          timeoutMs: effectiveTimeoutMs,
        });
      }
    } else {
      applyAuthToRequest(
        connector.authType,
        connector.headerName,
        connector.username,
        plainSecret,
        targetUrl,
        headers
      );

      res = await executeNodeHttpAdaptive(targetUrl, {
        method,
        headers,
        body: serializedBody,
        verifySsl: connector.verifySsl,
        timeoutMs: effectiveTimeoutMs,
      });

      // Adaptive FortiOS < 7.0 (e.g. 6.4.x / 6.2.x) fallback:
      // If Bearer token gets rejected with 401 (Apache/REST API on pre-7.0 requires ?access_token=),
      // automatically retry using ?access_token=<secret> without Authorization header.
      if (
        connector.provider === 'fortigate' &&
        connector.authType === 'bearer' &&
        plainSecret &&
        res.httpCode === 401
      ) {
        const fallbackUrl = new URL(targetUrl.toString());
        fallbackUrl.searchParams.set('access_token', plainSecret);
        delete legacyCandidateHeaders['Authorization'];
        delete legacyCandidateHeaders['authorization'];
        res = await executeNodeHttpAdaptive(fallbackUrl, {
          method,
          headers: legacyCandidateHeaders,
          body: serializedBody,
          verifySsl: connector.verifySsl,
          timeoutMs: effectiveTimeoutMs,
        });
      }
    }
  } finally {
    // Scrub local secret reference cleanly from memory
    plainSecret = '';
  }

  let parsedData: T | null = null;
  if (res.bodyText) {
    try {
      parsedData = JSON.parse(res.bodyText) as T;
    } catch {
      parsedData = null;
    }
  }

  const rawDateHeader = res.headers?.date;
  const dateHeaderStr = Array.isArray(rawDateHeader) ? rawDateHeader[0] : rawDateHeader;
  const parsedDateMs =
    typeof dateHeaderStr === 'string' && dateHeaderStr.trim()
      ? Date.parse(dateHeaderStr.trim())
      : NaN;
  const responseDateMs =
    Number.isFinite(parsedDateMs) && parsedDateMs > 946_684_800_000
      ? Math.round(parsedDateMs)
      : undefined;

  return {
    ok: res.httpCode >= 200 && res.httpCode < 300,
    httpCode: res.httpCode,
    latencyMs: res.latencyMs,
    ...(responseDateMs ? { responseDateMs } : {}),
    connectorId: connector.id,
    connectorSlug: connector.slug,
    connectorName: connector.name,
    provider: connector.provider,
    data: parsedData,
    rawText: res.bodyText,
  };
}

function extractFortiOsSummary(bodyText: string): {
  detectedError: boolean;
  summaryEn?: string;
  summaryFa?: string;
} {
  if (!bodyText) return { detectedError: false };
  try {
    const json = JSON.parse(bodyText);
    if (!json || typeof json !== 'object') return { detectedError: false };
    const statusStr = String(json.status || '').toLowerCase();
    const detectedError = statusStr === 'error';
    const r = json.results && typeof json.results === 'object' ? json.results : {};
    const model =
      r.model ||
      (r.model_name && r.model_number ? `${r.model_name}-${r.model_number}` : r.model_name || '');
    const version = json.version || r.version || '';
    const build = json.build || r.build || '';
    const hostname = r.hostname || '';
    const serial = json.serial || r.serial || '';
    const vdom = json.vdom || '';
    const parts: string[] = [];
    if (model) parts.push(String(model));
    if (version) parts.push(`FortiOS ${String(version)}${build ? ` build ${build}` : ''}`);
    if (hostname) parts.push(`Host: ${String(hostname)}`);
    if (serial) parts.push(`SN: ${String(serial)}`);
    if (vdom) parts.push(`VDOM: ${String(vdom)}`);
    if (parts.length > 0 && !detectedError) {
      return {
        detectedError: false,
        summaryEn: parts.join(' • '),
        summaryFa: parts.join(' • '),
      };
    }
    return { detectedError };
  } catch {
    return { detectedError: false };
  }
}

function extractServiceDeskSummary(bodyText: string): {
  detectedError: boolean;
  errorDetail?: string;
  summaryEn?: string;
  summaryFa?: string;
} {
  if (!bodyText) return { detectedError: false };
  try {
    const json = JSON.parse(bodyText);
    if (!json || typeof json !== 'object') return { detectedError: false };

    const respStatus =
      json.response_status && typeof json.response_status === 'object'
        ? json.response_status
        : null;
    const statusText = String(respStatus?.status || '').toLowerCase();
    const statusCode = Number(respStatus?.status_code || 0);
    const messagesList = Array.isArray(respStatus?.messages) ? respStatus.messages : [];
    const firstMsg = messagesList
      .map((m: any) => String(m?.message || m?.type || '').trim())
      .filter(Boolean)
      .join('; ');

    const detectedError = statusText === 'failed' || (Number.isFinite(statusCode) && statusCode >= 4000);
    if (detectedError) {
      return {
        detectedError: true,
        errorDetail: firstMsg || (statusCode ? `SDP status_code ${statusCode}` : 'ServiceDesk Plus API failed'),
      };
    }

    const parts: string[] = [];
    if (statusText === 'success' || statusCode === 2000) {
      parts.push('API v3 OK');
    }
    if (Array.isArray(json.requests)) {
      parts.push(`Requests returned: ${json.requests.length}`);
    } else if (Array.isArray(json.technicians)) {
      parts.push(`Technicians returned: ${json.technicians.length}`);
    } else if (json.list_info?.total_count !== undefined) {
      parts.push(`Total: ${json.list_info.total_count}`);
    }

    if (parts.length > 0) {
      return {
        detectedError: false,
        summaryEn: parts.join(' • '),
        summaryFa: parts.join(' • '),
      };
    }
    return { detectedError: false };
  } catch {
    return { detectedError: false };
  }
}

export interface TestExternalApiResult {
  success: boolean;
  status: 'ok' | 'error';
  httpCode: number | null;
  latencyMs: number;
  testedUrl: string;
  message: string;
  messageFa: string;
  responsePreview?: string;
  testedAt: string;
}

export async function testExternalApiConnector(params: {
  id?: string;
  draft?: {
    provider?: ExternalApiProvider;
    baseUrl: string;
    authType: ExternalApiAuthType;
    headerName?: string;
    username?: string;
    secret?: string;
    clearSecret?: boolean;
    verifySsl?: boolean;
    timeoutMs?: number;
    defaultHeaders?: ExternalApiHeaderPair[];
    healthPath?: string;
  };
}): Promise<TestExternalApiResult> {
  const startedAt = Date.now();
  let existing: ExternalApiIntegrationRecord | null = null;
  if (params.id) {
    existing = await getExternalApiIntegrationByIdOrSlugFromDb(params.id);
    if (!existing && !params.draft) {
      throw new Error('External API connector not found.');
    }
  }

  const provider = params.draft?.provider ?? existing?.provider ?? 'custom_rest';
  const baseUrl = params.draft?.baseUrl ?? existing?.baseUrl ?? '';
  const authType = params.draft?.authType ?? existing?.authType ?? 'none';
  const headerName = params.draft?.headerName ?? existing?.headerName ?? 'Authorization';
  const username = params.draft?.username ?? existing?.username ?? '';
  const verifySsl =
    params.draft?.verifySsl !== undefined
      ? Boolean(params.draft.verifySsl)
      : existing?.verifySsl !== undefined
      ? existing.verifySsl
      : true;
  // Cap interactive test probes at 25s so reverse proxies (NGINX / ingress 30s-60s limits) never emit HTTP 504
  const configuredTimeoutMs = Number(params.draft?.timeoutMs ?? existing?.timeoutMs ?? 15000) || 15000;
  const timeoutMs = Math.min(25000, Math.max(1000, configuredTimeoutMs));
  const rawHealthPath = params.draft?.healthPath ?? existing?.healthPath ?? '';
  const healthPath =
    rawHealthPath ||
    (provider === 'fortigate'
      ? '/api/v2/monitor/system/status'
      : provider === 'manageengine_sdp'
      ? '/api/v3/requests'
      : '');
  const rawDefaultHeaders = params.draft?.defaultHeaders ?? existing?.defaultHeaders ?? [];

  let targetUrl: URL;
  try {
    targetUrl = buildTargetUrlWithPath(baseUrl, healthPath);
  } catch (err: any) {
    const testedAt = new Date().toISOString();
    const errMsg = err?.message || 'Invalid target URL';
    return {
      success: false,
      status: 'error',
      httpCode: null,
      latencyMs: 0,
      testedUrl: String(baseUrl || ''),
      message: errMsg,
      messageFa: `نشانی URL نامعتبر است: ${errMsg}`,
      testedAt,
    };
  }

  let plainSecret = '';
  const testedAt = new Date().toISOString();
  let finalRedactedUrl = targetUrl.toString();

  try {
    if (authType !== 'none') {
      if (params.draft?.clearSecret) {
        plainSecret = '';
      } else if (params.draft?.secret && params.draft.secret.length > 0) {
        plainSecret = params.draft.secret;
      } else if (existing?.encryptedSecret) {
        plainSecret = decryptServerSecret(existing.encryptedSecret);
      }
    }

    const baseHeaders = sanitizeApiHeaders(rawDefaultHeaders);
    const headers = { ...baseHeaders };
    const { redactedUrl } = applyAuthToRequest(
      authType,
      headerName,
      username,
      plainSecret,
      targetUrl,
      headers
    );
    finalRedactedUrl = redactedUrl;

    let res = await executeNodeHttpAdaptive(targetUrl, {
      method: 'GET',
      headers,
      verifySsl,
      timeoutMs,
    });

    let usedLegacyFortiQueryFallback = false;
    let triedLegacyFortiQueryFallback = false;

    // Adaptive FortiOS < 7.0 (e.g. v6.4.15, 6.2.x) fallback:
    // Pre-7.0 FortiOS Apache/REST rejects Authorization: Bearer with HTTP 401 HTML.
    // Automatically retry using ?access_token=<API_KEY> when 401 is received.
    if (
      provider === 'fortigate' &&
      authType === 'bearer' &&
      plainSecret &&
      res.httpCode === 401
    ) {
      triedLegacyFortiQueryFallback = true;
      const legacyUrl = new URL(targetUrl.toString());
      legacyUrl.searchParams.set('access_token', plainSecret);
      const legacyHeaders = { ...baseHeaders };
      delete legacyHeaders['Authorization'];
      delete legacyHeaders['authorization'];

      const legacyRes = await executeNodeHttpAdaptive(legacyUrl, {
        method: 'GET',
        headers: legacyHeaders,
        verifySsl,
        timeoutMs,
      });

      const legacyFortiInfo = extractFortiOsSummary(legacyRes.bodyText);
      const legacyOk =
        legacyRes.httpCode >= 200 && legacyRes.httpCode < 400 && !legacyFortiInfo.detectedError;

      // Prefer legacy response if it succeeded or returned a more specific status than Apache 401 HTML
      if (legacyOk || legacyRes.httpCode !== 401) {
        res = legacyRes;
        usedLegacyFortiQueryFallback = true;
        finalRedactedUrl = redactSecretInUrl(legacyUrl, 'access_token');
      }
    } else if (
      provider === 'fortigate' &&
      authType === 'basic' &&
      username &&
      plainSecret &&
      (res.httpCode === 401 || res.httpCode === 403)
    ) {
      const session = await getOrEstablishFortiWebSession({
        cacheKey: existing?.id || `draft:${baseUrl}:${username}`,
        baseUrl,
        username,
        password: plainSecret,
        verifySsl,
        timeoutMs,
        forceRefresh: true,
      });
      if (session) {
        const sessHeaders = {
          ...baseHeaders,
          Cookie: session.cookieHeader,
          ...(session.csrfToken ? { 'X-CSRFTOKEN': session.csrfToken } : {}),
        };
        delete sessHeaders['Authorization'];
        delete sessHeaders['authorization'];
        const sessRes = await executeNodeHttpAdaptive(targetUrl, {
          method: 'GET',
          headers: sessHeaders,
          verifySsl,
          timeoutMs,
        });
        if (sessRes.httpCode >= 200 && sessRes.httpCode < 400) {
          res = sessRes;
        }
      }
    }

    const fortiInfo =
      provider === 'fortigate' ? extractFortiOsSummary(res.bodyText) : { detectedError: false };
    const sdpInfo =
      provider === 'manageengine_sdp'
        ? extractServiceDeskSummary(res.bodyText)
        : { detectedError: false };
    const isOk =
      res.httpCode >= 200 &&
      res.httpCode < 400 &&
      !fortiInfo.detectedError &&
      !sdpInfo.detectedError;
    const preview = res.bodyText
      ? res.bodyText.replace(/\s+/g, ' ').trim().slice(0, 260)
      : '';

    let message: string;
    let messageFa: string;

    if (isOk) {
      const legacyTagEn = usedLegacyFortiQueryFallback
        ? ' [FortiOS < 7.0 ?access_token fallback]'
        : '';
      const legacyTagFa = usedLegacyFortiQueryFallback
        ? ' [با سازگاری خودکار FortiOS زیر 7]'
        : '';
      if (fortiInfo.summaryEn) {
        message = `Connected to FortiGate (${fortiInfo.summaryEn}) in ${res.latencyMs} ms.${legacyTagEn}`;
        messageFa = `اتصال موفق به فورتی‌گیت (${fortiInfo.summaryFa}) در ${res.latencyMs} میلی‌ثانیه.${legacyTagFa}`;
      } else if (sdpInfo.summaryEn) {
        message = `Connected to ManageEngine ServiceDesk Plus (${sdpInfo.summaryEn}) in ${res.latencyMs} ms.`;
        messageFa = `اتصال موفق به ManageEngine ServiceDesk Plus (${sdpInfo.summaryFa}) در ${res.latencyMs} میلی‌ثانیه.`;
      } else {
        message = `Connected successfully (HTTP ${res.httpCode}${res.statusMessage ? ` ${res.statusMessage}` : ''}, ${res.latencyMs} ms).${legacyTagEn}`;
        messageFa = `اتصال موفق (کد HTTP ${res.httpCode}، زمان پاسخ ${res.latencyMs} میلی‌ثانیه).${legacyTagFa}`;
      }
    } else if (provider === 'manageengine_sdp' && sdpInfo.detectedError) {
      message = `ManageEngine ServiceDesk Plus returned an API error (${res.latencyMs} ms): ${sdpInfo.errorDetail || 'Check Technician authtoken and API permissions.'}`;
      messageFa = `سرویس ManageEngine ServiceDesk Plus خطای API برگرداند (${res.latencyMs} میلی‌ثانیه): ${sdpInfo.errorDetail || 'کلید authtoken تکنسین و مجوزهای API v3 را بررسی کنید.'}`;
    } else if (provider === 'manageengine_sdp' && (res.httpCode === 401 || res.httpCode === 403 || res.httpCode === 412)) {
      message = `ManageEngine ServiceDesk Plus returned HTTP ${res.httpCode} (${res.latencyMs} ms). Verify Header Name "authtoken" (Technician API Key) or OAuth token and ensure REST API v3 permissions are enabled for this technician.`;
      messageFa = `سرویس ManageEngine ServiceDesk Plus خطای احراز هویت/دسترسی HTTP ${res.httpCode} برگرداند (${res.latencyMs} میلی‌ثانیه). هدر authtoken (کلید API تکنسین) و مجوز دسترسی REST API v3 را بررسی کنید.`;
    } else if (provider === 'fortigate' && res.httpCode === 401) {
      const triedNoteEn = triedLegacyFortiQueryFallback
        ? ' (Tried both Bearer header for FortiOS 7+ and ?access_token= for FortiOS 6.x)'
        : '';
      const triedNoteFa = triedLegacyFortiQueryFallback
        ? ' (هر دو روش Bearer مخصوص FortiOS 7 و ?access_token= مخصوص FortiOS 6 بررسی شد)'
        : '';
      message = `FortiGate returned HTTP 401 Unauthorized (${res.latencyMs} ms)${triedNoteEn}. Check: (1) REST API Key is exact (regenerate if copied from GUI before saving), (2) this NetTopology server IP is allowed in the REST API Admin "Trusted Hosts" (leave empty or include server IP/subnet), and (3) admin user is active.`;
      messageFa = `فورتی‌گیت خطای احراز هویت HTTP 401 برگرداند (${res.latencyMs} میلی‌ثانیه)${triedNoteFa}. بررسی کنید: ۱) کلید API دقیق باشد، ۲) آی‌پی سرور پنل در بخش Trusted Hosts کاربر REST API Admin مجاز شده باشد، ۳) کاربر API در فورتی‌گیت ذخیره و فعال شده باشد.`;
    } else if (provider === 'fortigate' && res.httpCode === 403) {
      message = `FortiGate returned HTTP 403 Forbidden (${res.latencyMs} ms). Check that the REST API Admin profile has System Read access on "${targetUrl.pathname}" and Trusted Hosts / VDOM permissions allow this source.`;
      messageFa = `فورتی‌گیت خطای عدم دسترسی HTTP 403 برگرداند (${res.latencyMs} میلی‌ثانیه). پروفایل دسترسی (Admin Profile) ادمین API باید مجوز خواندن مسیر «${targetUrl.pathname}» و دسترسی VDOM را داشته باشد.`;
    } else {
      message = `Endpoint responded with HTTP ${res.httpCode}${res.statusMessage ? ` ${res.statusMessage}` : ''} (${res.latencyMs} ms).`;
      messageFa = `اندپوینت پاسخ HTTP ${res.httpCode} برگرداند (${res.latencyMs} میلی‌ثانیه) — لطفاً توکن، مسیر سلامت یا مجوزها را بررسی کنید.`;
    }

    if (existing && !params.draft) {
      await recordExternalApiTestResultInDb(existing.id, {
        status: isOk ? 'ok' : 'error',
        httpCode: res.httpCode,
        latencyMs: res.latencyMs,
        message,
        testedAt,
      });
    }

    return {
      success: isOk,
      status: isOk ? 'ok' : 'error',
      httpCode: res.httpCode,
      latencyMs: res.latencyMs,
      testedUrl: finalRedactedUrl,
      message,
      messageFa,
      ...(preview ? { responsePreview: preview } : {}),
      testedAt,
    };
  } catch (err: any) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const unwrapped = unwrapNetworkError(err);
    const errMsg = unwrapped.message || 'Connection failed';
    const errCode = unwrapped.code;
    const isPrivateTarget = isPrivateOrLocalHost(targetUrl.hostname);
    const isTimeout = errCode === 'ETIMEDOUT' || /timed out|timeout/i.test(errMsg);
    const isRefused = errCode === 'ECONNREFUSED';
    const isDns = errCode === 'ENOTFOUND';
    const isUnreach = errCode === 'EHOSTUNREACH' || errCode === 'ENETUNREACH';
    const isTlsErr = /certificate|CERT|SSL|TLS|self signed|EPROTO|WRONG_VERSION_NUMBER/i.test(errMsg);

    let message = `Connection failed: ${errMsg}`;
    let messageFa = `خطا در برقراری ارتباط: ${errMsg}`;

    if (isTlsErr) {
      message = `TLS/SSL error (${errMsg}). Check that HTTPS is enabled on the target port (e.g., FortiGate uses https://IP:PORT; disabling "Verify SSL Certificate" accepts self-signed certs).`;
      messageFa = `خطای TLS/SSL (${errMsg}). مطمئن شوید روی پورت انتخابی سرویس HTTPS فعال است و در گواهی‌های Self-Signed گزینه تایید SSL را خاموش کنید.`;
    } else if (isTimeout || isUnreach) {
      const lanHintEn = isPrivateTarget
        ? ' Note: Private LAN IPs (10.x / 172.16-31.x / 192.168.x) are only reachable when the NetTopology server itself sits inside your internal network (not from an isolated cloud preview).'
        : '';
      const lanHintFa = isPrivateTarget
        ? ' نکته مهم: آی‌پی‌های شبکه داخلی (مثل 192.168.x یا 10.x) فقط زمانی قابل دسترسی هستند که پنل روی سرور داخل شبکه سازمان شما اجرا شود (از محیط تست ابری امکان رسیدن به شبکه داخلی نیست).'
        : '';
      message = `Timeout connecting to ${targetUrl.host} after ${latencyMs} ms. Check IP, HTTPS admin port (e.g. :443 or :8443), FortiGate Trusted Hosts / firewall policy.${lanHintEn}`;
      messageFa = `عدم پاسخ (Timeout) از ${targetUrl.host} پس از ${latencyMs} میلی‌ثانیه. آدرس IP، پورت HTTPS ادمین (مثلاً 443 یا 8443) و دسترسی فایروال / Trusted Hosts را بررسی کنید.${lanHintFa}`;
    } else if (isRefused) {
      message = `Connection refused by ${targetUrl.host} (${latencyMs} ms). Verify the target port (FortiGate Admin HTTPS port may be :8443 or :4443 instead of :443) and ensure HTTPS admin access is enabled on the interface.`;
      messageFa = `اتصال توسط ${targetUrl.host} رد شد (Connection Refused - ${latencyMs}ms). پورت HTTPS ادمین تجهیز (مثلاً 8443 یا 443) و فعال بودن Allowaccess HTTPS روی اینترفیس را بررسی کنید.`;
    } else if (isDns) {
      message = `Hostname "${targetUrl.hostname}" could not be resolved via DNS.`;
      messageFa = `نام دامنه/هاست «${targetUrl.hostname}» توسط DNS قابل ترجمه نیست؛ در صورت امکان از IP مستقیم استفاده کنید.`;
    }

    if (existing && !params.draft) {
      await recordExternalApiTestResultInDb(existing.id, {
        status: 'error',
        httpCode: null,
        latencyMs,
        message,
        testedAt,
      });
    }

    return {
      success: false,
      status: 'error',
      httpCode: null,
      latencyMs,
      testedUrl: finalRedactedUrl,
      message,
      messageFa,
      testedAt,
    };
  } finally {
    plainSecret = '';
  }
}
