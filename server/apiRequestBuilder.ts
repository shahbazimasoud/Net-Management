import http from 'http';
import https from 'https';
import {
  AuthConfigInput,
  AuthExistingSecretFlags,
  DecryptedConnectorCredentials,
  ExternalApiErrorCategory,
  collectSecretsForScrubbing,
  getAuthenticationProvider,
  isPrivateOrLocalHost,
  redactSecretsFromString,
  redactUrlParameters,
  sanitizeApiHeaders,
  unwrapNetworkError,
  validateExternalApiUrl,
  BLOCKED_HOP_HEADERS,
  buildTargetUrlWithPath,
} from './apiAuthProvider';
import {
  ExternalApiAuthType,
  ExternalApiHeaderPair,
  ExternalApiHttpMethod,
  ExternalApiIntegrationRecord,
  ExternalApiOAuthInputPatch,
} from './db';
import { decryptServerSecret } from './vaultCrypto';

export interface LowLevelHttpResult {
  httpCode: number;
  statusMessage: string;
  headers: http.IncomingHttpHeaders;
  bodyText: string;
  latencyMs: number;
}

export interface ConnectorSecretDraftPatch {
  username?: string;
  secret?: string;
  clearSecret?: boolean;
  apiToken?: string;
  clearApiToken?: boolean;
  oauthConfig?: ExternalApiOAuthInputPatch;
}

export interface ResolvedConnectorRuntimeCredentials {
  credentials: DecryptedConnectorCredentials;
  existingFlags: AuthExistingSecretFlags;
}

/**
 * Resolves connector credentials strictly inside server memory by combining any
 * unsaved form draft fields with encrypted secrets stored in PostgreSQL/JSON store.
 * Plain-text secrets never leave the server process.
 */
export function resolveConnectorCredentialsServerSide(
  existing?: ExternalApiIntegrationRecord | null,
  draft?: ConnectorSecretDraftPatch
): ResolvedConnectorRuntimeCredentials {
  const existingHasSecret = Boolean(existing?.encryptedSecret && existing.encryptedSecret.trim().length > 0);
  const existingHasApiToken = Boolean(existing?.encryptedApiToken && existing.encryptedApiToken.trim().length > 0);
  const existingOAuthSec = existing?.encryptedOauthSecrets || {};
  const existingHasClientSecret = Boolean(existingOAuthSec.clientSecret?.trim());
  const existingHasAccessToken = Boolean(existingOAuthSec.accessToken?.trim());
  const existingHasRefreshToken = Boolean(existingOAuthSec.refreshToken?.trim());

  let secret = '';
  if (draft?.clearSecret) {
    secret = '';
  } else if (draft?.secret && draft.secret.length > 0) {
    secret = draft.secret;
  } else if (existing?.encryptedSecret) {
    secret = decryptServerSecret(existing.encryptedSecret);
  }

  let apiToken = '';
  if (draft?.clearApiToken) {
    apiToken = '';
  } else if (draft?.apiToken && draft.apiToken.trim().length > 0) {
    apiToken = draft.apiToken.trim();
  } else if (existing?.encryptedApiToken) {
    apiToken = decryptServerSecret(existing.encryptedApiToken).trim();
  }

  const draftOAuth = draft?.oauthConfig;
  let clientSecret = '';
  if (draftOAuth?.clearClientSecret) {
    clientSecret = '';
  } else if (draftOAuth?.clientSecret && draftOAuth.clientSecret.trim().length > 0) {
    clientSecret = draftOAuth.clientSecret.trim();
  } else if (existingOAuthSec.clientSecret) {
    clientSecret = decryptServerSecret(existingOAuthSec.clientSecret);
  }

  let accessToken = '';
  if (draftOAuth?.clearAccessToken) {
    accessToken = '';
  } else if (draftOAuth?.accessToken && draftOAuth.accessToken.trim().length > 0) {
    accessToken = draftOAuth.accessToken.trim();
  } else if (existingOAuthSec.accessToken) {
    accessToken = decryptServerSecret(existingOAuthSec.accessToken);
  }

  let refreshToken = '';
  if (draftOAuth?.clearRefreshToken) {
    refreshToken = '';
  } else if (draftOAuth?.refreshToken && draftOAuth.refreshToken.trim().length > 0) {
    refreshToken = draftOAuth.refreshToken.trim();
  } else if (existingOAuthSec.refreshToken) {
    refreshToken = decryptServerSecret(existingOAuthSec.refreshToken);
  }

  const username = draft?.username !== undefined ? String(draft.username || '') : existing?.username || '';
  const clientId =
    draftOAuth?.clientId !== undefined
      ? String(draftOAuth.clientId || '').trim()
      : existing?.oauthConfig?.clientId || '';
  const tokenUrl =
    draftOAuth?.tokenUrl !== undefined
      ? String(draftOAuth.tokenUrl || '').trim()
      : existing?.oauthConfig?.tokenUrl || '';
  const scope =
    draftOAuth?.scope !== undefined
      ? String(draftOAuth.scope || '').trim()
      : existing?.oauthConfig?.scope || '';

  return {
    credentials: {
      username,
      secret,
      apiToken,
      oauth: {
        clientId,
        clientSecret,
        tokenUrl,
        scope,
        accessToken,
        refreshToken,
      },
    },
    existingFlags: {
      hasSecret: existingHasSecret && !draft?.clearSecret,
      hasApiToken: existingHasApiToken && !draft?.clearApiToken,
      hasClientSecret: existingHasClientSecret && !draftOAuth?.clearClientSecret,
      hasAccessToken: existingHasAccessToken && !draftOAuth?.clearAccessToken,
      hasRefreshToken: existingHasRefreshToken && !draftOAuth?.clearRefreshToken,
    },
  };
}

export function scrubConnectorCredentialsMemory(creds?: DecryptedConnectorCredentials | null): void {
  if (!creds) return;
  creds.secret = '';
  creds.apiToken = '';
  creds.username = '';
  if (creds.oauth) {
    creds.oauth.clientSecret = '';
    creds.oauth.accessToken = '';
    creds.oauth.refreshToken = '';
  }
}

export function executeNodeHttpRequest(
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

    const hasAccept = Object.keys(options.headers || {}).some((k) => k.toLowerCase() === 'accept');
    const reqHeaders: Record<string, string> = {
      ...(hasAccept ? {} : { Accept: 'application/json, text/plain, */*' }),
      'User-Agent': 'NetTopology-API-Connector/2.0',
      Connection: 'close',
      ...options.headers,
    };

    const hasContentType = Object.keys(reqHeaders).some((k) => k.toLowerCase() === 'content-type');
    if (options.body !== undefined && !hasContentType) {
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

    hardTimer = setTimeout(() => {
      const timeoutErr: any = new Error(`Connection timed out after ${effectiveTimeoutMs} ms`);
      timeoutErr.code = 'ETIMEDOUT';
      finishReject(timeoutErr);
    }, effectiveTimeoutMs + 250);

    req = transport.request(reqOptions, (res) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      const maxBytes = 4 * 1024 * 1024;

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

export function isTlsCompatError(err: any): boolean {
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

export function isSslValidationFailure(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  return (
    /CERT|SSL|TLS|UNABLE_TO_VERIFY|SELF_SIGNED|DEPTH_ZERO|HOSTNAME_MISMATCH|ERR_TLS/i.test(code) ||
    /certificate|CERT_|SSL|TLS|self[- ]signed|unable to verify|hostname.*mismatch|EPROTO|WRONG_VERSION_NUMBER/i.test(
      msg
    )
  );
}

/**
 * Adaptive TLS transport: modern TLS first; if verifySsl=false and legacy appliance
 * rejects modern OpenSSL cipher suites, retries once with permissive legacy TLS parameters.
 */
export async function executeNodeHttpAdaptive(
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

/**
 * OAuth 2.0 Token Exchange Helper (ready for dynamic Client Credentials & Refresh Token grants).
 * When an explicit Access Token is already present, returns it immediately without network roundtrip.
 */
export async function resolveOAuth2AccessToken(params: {
  credentials: DecryptedConnectorCredentials;
  verifySsl: boolean;
  timeoutMs: number;
}): Promise<{ accessToken: string; acquiredLive: boolean; error?: string }> {
  const { oauth } = params.credentials;
  if (oauth.accessToken && oauth.accessToken.trim()) {
    return { accessToken: oauth.accessToken.trim(), acquiredLive: false };
  }
  if (!oauth.tokenUrl || !oauth.clientId) {
    return {
      accessToken: '',
      acquiredLive: false,
      error: 'No OAuth 2.0 Access Token configured and Token URL / Client ID missing.',
    };
  }

  let tokenEndpointUrl: URL;
  try {
    tokenEndpointUrl = validateExternalApiUrl(oauth.tokenUrl);
  } catch (err: any) {
    return {
      accessToken: '',
      acquiredLive: false,
      error: `Invalid OAuth Token URL: ${err?.message || 'invalid'}`,
    };
  }

  const formParams = new URLSearchParams();
  if (oauth.refreshToken && oauth.refreshToken.trim()) {
    formParams.set('grant_type', 'refresh_token');
    formParams.set('refresh_token', oauth.refreshToken.trim());
  } else {
    formParams.set('grant_type', 'client_credentials');
  }
  formParams.set('client_id', oauth.clientId);
  if (oauth.clientSecret) {
    formParams.set('client_secret', oauth.clientSecret);
  }
  if (oauth.scope) {
    formParams.set('scope', oauth.scope);
  }

  try {
    const tokenRes = await executeNodeHttpAdaptive(tokenEndpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: formParams.toString(),
      verifySsl: params.verifySsl,
      timeoutMs: Math.min(params.timeoutMs, 12000),
    });

    if (tokenRes.httpCode < 200 || tokenRes.httpCode >= 300) {
      return {
        accessToken: '',
        acquiredLive: false,
        error: `OAuth 2.0 Token Endpoint returned HTTP ${tokenRes.httpCode}.`,
      };
    }

    const json = JSON.parse(tokenRes.bodyText || '{}');
    const resolved = String(json?.access_token || '').trim();
    if (!resolved) {
      return {
        accessToken: '',
        acquiredLive: false,
        error: 'OAuth 2.0 Token Endpoint did not return an access_token.',
      };
    }
    return { accessToken: resolved, acquiredLive: true };
  } catch (err: any) {
    const scrubbedErr = redactSecretsFromString(
      unwrapNetworkError(err).message || 'Token request failed',
      collectSecretsForScrubbing(params.credentials)
    );
    return {
      accessToken: '',
      acquiredLive: false,
      error: `OAuth 2.0 token acquisition failed: ${scrubbedErr}`,
    };
  }
}

export interface BuiltExternalRequest {
  url: URL;
  redactedUrl: string;
  headers: Record<string, string>;
  method: ExternalApiHttpMethod;
  body?: string;
  authType: ExternalApiAuthType;
  redactedQueryParams: string[];
  secretsToScrub: string[];
}

/**
 * Centralized Request Builder:
 * 1. Constructs target URL cleanly without modifying Base URL
 * 2. Merges default headers + request headers (blocking hop-by-hop headers)
 * 3. Resolves and applies independent AuthenticationProvider
 * 4. Produces scrubbed URL & secret scrub list so secrets never leak to UI/logs
 */
export function buildAuthenticatedHttpRequest(params: {
  baseUrl: string;
  relativePath?: string;
  method?: ExternalApiHttpMethod;
  query?: Record<string, string | number | boolean | undefined>;
  defaultHeaders?: ExternalApiHeaderPair[];
  overrideHeaders?: Record<string, string>;
  body?: unknown;
  authConfig: AuthConfigInput;
  credentials: DecryptedConnectorCredentials;
}): BuiltExternalRequest {
  const targetUrl = buildTargetUrlWithPath(params.baseUrl, params.relativePath);
  if (params.query) {
    for (const [qk, qv] of Object.entries(params.query)) {
      if (qv !== undefined && qv !== null) {
        targetUrl.searchParams.set(qk, String(qv));
      }
    }
  }

  const headers = sanitizeApiHeaders(params.defaultHeaders);
  if (params.overrideHeaders) {
    for (const [hk, hv] of Object.entries(params.overrideHeaders)) {
      if (!/^[A-Za-z0-9-]+$/.test(hk)) continue;
      if (BLOCKED_HOP_HEADERS.has(hk.toLowerCase())) continue;
      if (/[\r\n\0]/.test(String(hv))) continue;
      headers[hk] = String(hv);
    }
  }

  const serializedBody =
    params.body === undefined
      ? undefined
      : typeof params.body === 'string'
      ? params.body
      : JSON.stringify(params.body);

  const authProvider = getAuthenticationProvider(params.authConfig.authType);
  const authResult = authProvider.apply({
    config: params.authConfig,
    credentials: params.credentials,
    url: targetUrl,
    headers,
  });

  const secretsToScrub = collectSecretsForScrubbing(params.credentials);
  const redactedUrl = redactSecretsFromString(
    redactUrlParameters(targetUrl, authResult.redactedQueryParams),
    secretsToScrub
  );

  return {
    url: targetUrl,
    redactedUrl,
    headers,
    method: (params.method || 'GET').toUpperCase() as ExternalApiHttpMethod,
    body: serializedBody,
    authType: params.authConfig.authType,
    redactedQueryParams: authResult.redactedQueryParams,
    secretsToScrub,
  };
}

export function classifyHttpErrorStatus(
  httpCode: number,
  latencyMs: number,
  statusMessage?: string
): {
  category: ExternalApiErrorCategory;
  messageEn: string;
  messageFa: string;
} {
  if (httpCode === 401) {
    return {
      category: 'auth_failed',
      messageEn: `Authentication failed (HTTP 401${statusMessage ? ` ${statusMessage}` : ''}, ${latencyMs} ms). Verify credentials or token configuration.`,
      messageFa: `احراز هویت ناموفق بود (HTTP 401، ${latencyMs} میلی‌ثانیه). توکن، نام کاربری/رمز یا کلید API را بررسی کنید.`,
    };
  }
  if (httpCode === 403) {
    return {
      category: 'forbidden',
      messageEn: `Authenticated but insufficient permissions (HTTP 403${statusMessage ? ` ${statusMessage}` : ''}, ${latencyMs} ms).`,
      messageFa: `احراز هویت انجام شد اما سطح دسترسی کافی نیست (HTTP 403، ${latencyMs} میلی‌ثانیه).`,
    };
  }
  if (httpCode === 404) {
    return {
      category: 'not_found',
      messageEn: `Endpoint not found (HTTP 404, ${latencyMs} ms). Check the Health Check / Endpoint path and Base URL.`,
      messageFa: `مسیر یا اندپوینت مورد نظر یافت نشد (HTTP 404، ${latencyMs} میلی‌ثانیه). آدرس Base URL و مسیر اندپوینت را بررسی کنید.`,
    };
  }
  if (httpCode === 408) {
    return {
      category: 'timeout',
      messageEn: `Request timeout (HTTP 408, ${latencyMs} ms).`,
      messageFa: `اتمام مهلت زمانی درخواست (HTTP 408، ${latencyMs} میلی‌ثانیه).`,
    };
  }
  if (httpCode === 429) {
    return {
      category: 'rate_limited',
      messageEn: `Rate limit exceeded (HTTP 429, ${latencyMs} ms). Wait before retrying.`,
      messageFa: `سقف مجاز درخواست‌ها (Rate Limit) تکمیل شده است (HTTP 429، ${latencyMs} میلی‌ثانیه).`,
    };
  }
  if (httpCode >= 500) {
    return {
      category: 'server_error',
      messageEn: `Remote server error (HTTP ${httpCode}${statusMessage ? ` ${statusMessage}` : ''}, ${latencyMs} ms).`,
      messageFa: `خطای داخلی سرور مقصد (HTTP ${httpCode}، ${latencyMs} میلی‌ثانیه).`,
    };
  }
  return {
    category: 'http_error',
    messageEn: `Endpoint responded with HTTP ${httpCode}${statusMessage ? ` ${statusMessage}` : ''} (${latencyMs} ms).`,
    messageFa: `اندپوینت کد HTTP ${httpCode} برگرداند (${latencyMs} میلی‌ثانیه).`,
  };
}

export function classifyTransportException(
  err: any,
  targetUrl: URL,
  latencyMs: number,
  secretsToScrub: string[]
): {
  category: ExternalApiErrorCategory;
  errorDetail: string;
  messageEn: string;
  messageFa: string;
} {
  const unwrapped = unwrapNetworkError(err);
  const cleanMsg = redactSecretsFromString(unwrapped.message || 'Connection failed', secretsToScrub);
  const errCode = unwrapped.code;
  const isPrivateTarget = isPrivateOrLocalHost(targetUrl.hostname);
  const isTimeout = errCode === 'ETIMEDOUT' || /timed out|timeout/i.test(cleanMsg);
  const isRefused = errCode === 'ECONNREFUSED';
  const isDns = errCode === 'ENOTFOUND';
  const isUnreach = errCode === 'EHOSTUNREACH' || errCode === 'ENETUNREACH';
  const isTlsErr = isSslValidationFailure(err);

  if (isTlsErr) {
    return {
      category: 'ssl_error',
      errorDetail: cleanMsg,
      messageEn: `Certificate validation failure (${cleanMsg}). Verify the server SSL/TLS certificate or disable "Verify SSL/TLS Certificate" for internal self-signed certificates.`,
      messageFa: `خطا در اعتبارسنجی گواهی SSL/TLS (${cleanMsg}). برای سرورهای داخلی با گواهی Self-Signed گزینه تایید گواهی SSL را خاموش کنید.`,
    };
  }
  if (isTimeout || isUnreach) {
    const lanHintEn = isPrivateTarget
      ? ' Note: Private LAN targets require the NetTopology backend to reside on the internal network.'
      : '';
    const lanHintFa = isPrivateTarget
      ? ' نکته: دسترسی به آی‌پی‌های شبکه داخلی نیازمند اجرای سرور پنل در همان شبکه است.'
      : '';
    return {
      category: 'timeout',
      errorDetail: cleanMsg,
      messageEn: `Request timeout connecting to ${targetUrl.host} after ${latencyMs} ms (${cleanMsg}).${lanHintEn}`,
      messageFa: `عدم پاسخ (Timeout) از ${targetUrl.host} پس از ${latencyMs} میلی‌ثانیه (${cleanMsg}).${lanHintFa}`,
    };
  }
  if (isRefused) {
    return {
      category: 'connection_refused',
      errorDetail: cleanMsg,
      messageEn: `Connection refused by ${targetUrl.host} (${latencyMs} ms). Verify host, port, and firewall rules.`,
      messageFa: `اتصال توسط ${targetUrl.host} رد شد (Connection Refused - ${latencyMs}ms). پورت و دسترسی شبکه را بررسی کنید.`,
    };
  }
  if (isDns) {
    return {
      category: 'dns_error',
      errorDetail: cleanMsg,
      messageEn: `Hostname "${targetUrl.hostname}" could not be resolved via DNS.`,
      messageFa: `نام هاست «${targetUrl.hostname}» توسط DNS قابل ترجمه نیست.`,
    };
  }
  return {
    category: 'http_error',
    errorDetail: cleanMsg,
    messageEn: `Connection failed: ${cleanMsg}`,
    messageFa: `خطا در برقراری ارتباط: ${cleanMsg}`,
  };
}
