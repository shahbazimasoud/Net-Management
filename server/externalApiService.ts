import http from 'http';
import https from 'https';
import net from 'net';
import {
  ExternalApiAuthType,
  ExternalApiHeaderPair,
  ExternalApiIntegrationRecord,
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

export function validateExternalApiUrl(rawUrl: string): URL {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new Error('Base URL is required.');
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
    throw new Error('Do not embed credentials inside the URL. Use the Auth Type and Secret fields instead.');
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
  const cleanBase = baseParsed.toString().replace(/\/+$/, '');
  const cleanRel = rel.startsWith('/') ? rel : `/${rel}`;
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

function executeNodeHttpRequest(
  urlObj: URL,
  options: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    verifySsl: boolean;
    timeoutMs: number;
  }
): Promise<LowLevelHttpResult> {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const isHttps = urlObj.protocol === 'https:';
    const transport = isHttps ? https : http;

    const reqHeaders: Record<string, string> = {
      Accept: 'application/json, text/plain, */*',
      'User-Agent': 'NetTopology-API-Connector/1.0',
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
      timeout: options.timeoutMs,
      ...(isHttps ? { rejectUnauthorized: options.verifySsl !== false } : {}),
    };

    let settled = false;
    const req = transport.request(reqOptions, (res) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      const maxBytes = 4 * 1024 * 1024; // 4MB safety cap

      res.on('data', (chunk: Buffer) => {
        if (totalBytes < maxBytes) {
          chunks.push(chunk);
          totalBytes += chunk.length;
        }
      });

      res.on('end', () => {
        if (settled) return;
        settled = true;
        const bodyText = Buffer.concat(chunks).toString('utf8');
        resolve({
          httpCode: res.statusCode || 0,
          statusMessage: res.statusMessage || '',
          headers: res.headers,
          bodyText,
          latencyMs: Math.max(1, Date.now() - startedAt),
        });
      });
    });

    req.on('timeout', () => {
      if (settled) return;
      settled = true;
      req.destroy(new Error(`Request timed out after ${options.timeoutMs} ms`));
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });

    if (options.body !== undefined) {
      req.write(options.body);
    }
    req.end();
  });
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

  let plainSecret = '';
  if (connector.authType !== 'none' && connector.encryptedSecret) {
    plainSecret = decryptServerSecret(connector.encryptedSecret);
  }

  applyAuthToRequest(
    connector.authType,
    connector.headerName,
    connector.username,
    plainSecret,
    targetUrl,
    headers
  );

  // Clear local secret reference promptly after headers/URL assembly
  plainSecret = '';

  const serializedBody =
    options.body === undefined
      ? undefined
      : typeof options.body === 'string'
      ? options.body
      : JSON.stringify(options.body);

  const res = await executeNodeHttpRequest(targetUrl, {
    method: options.method || 'GET',
    headers,
    body: serializedBody,
    verifySsl: connector.verifySsl,
    timeoutMs: Math.min(60000, Math.max(1000, options.timeoutMs || connector.timeoutMs || 15000)),
  });

  let parsedData: T | null = null;
  if (res.bodyText) {
    try {
      parsedData = JSON.parse(res.bodyText) as T;
    } catch {
      parsedData = null;
    }
  }

  return {
    ok: res.httpCode >= 200 && res.httpCode < 300,
    httpCode: res.httpCode,
    latencyMs: res.latencyMs,
    connectorId: connector.id,
    connectorSlug: connector.slug,
    connectorName: connector.name,
    provider: connector.provider,
    data: parsedData,
    rawText: res.bodyText,
  };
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
  const timeoutMs = Math.min(
    60000,
    Math.max(1000, Number(params.draft?.timeoutMs ?? existing?.timeoutMs ?? 15000) || 15000)
  );
  const healthPath = params.draft?.healthPath ?? existing?.healthPath ?? '';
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
  if (authType !== 'none') {
    if (params.draft?.clearSecret) {
      plainSecret = '';
    } else if (params.draft?.secret && params.draft.secret.length > 0) {
      plainSecret = params.draft.secret;
    } else if (existing?.encryptedSecret) {
      plainSecret = decryptServerSecret(existing.encryptedSecret);
    }
  }

  const headers = sanitizeApiHeaders(rawDefaultHeaders);
  const { redactedUrl } = applyAuthToRequest(
    authType,
    headerName,
    username,
    plainSecret,
    targetUrl,
    headers
  );
  plainSecret = '';

  const testedAt = new Date().toISOString();
  try {
    const res = await executeNodeHttpRequest(targetUrl, {
      method: 'GET',
      headers,
      verifySsl,
      timeoutMs,
    });

    const isOk = res.httpCode >= 200 && res.httpCode < 400;
    const preview = res.bodyText
      ? res.bodyText.replace(/\s+/g, ' ').trim().slice(0, 220)
      : '';

    const message = isOk
      ? `Connected successfully (HTTP ${res.httpCode}${res.statusMessage ? ` ${res.statusMessage}` : ''}, ${res.latencyMs} ms).`
      : `Endpoint responded with HTTP ${res.httpCode}${res.statusMessage ? ` ${res.statusMessage}` : ''} (${res.latencyMs} ms).`;

    const messageFa = isOk
      ? `اتصال موفق (کد HTTP ${res.httpCode}، زمان پاسخ ${res.latencyMs} میلی‌ثانیه).`
      : `اندپوینت پاسخ HTTP ${res.httpCode} برگرداند (${res.latencyMs} میلی‌ثانیه) — لطفاً توکن، مسیر سلامت یا مجوزها را بررسی کنید.`;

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
      testedUrl: redactedUrl,
      message,
      messageFa,
      ...(preview ? { responsePreview: preview } : {}),
      testedAt,
    };
  } catch (err: any) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const errMsg = String(err?.message || 'Connection failed');
    const isTlsErr = /certificate|CERT|SSL|TLS|self signed/i.test(errMsg);
    const message = isTlsErr
      ? `TLS/SSL verification failed (${errMsg}). For appliances with internal self-signed certificates, disable "Verify SSL Certificate" or trust the CA.`
      : `Connection failed: ${errMsg}`;
    const messageFa = isTlsErr
      ? `خطای تایید گواهی SSL/TLS (${errMsg}). برای تجهیزاتی با گواهی Self-Signed می‌توانید گزینه بررسی SSL را غیرفعال کنید.`
      : `خطا در برقراری ارتباط: ${errMsg}`;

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
      testedUrl: redactedUrl,
      message,
      messageFa,
      testedAt,
    };
  }
}
