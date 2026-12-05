import {
  ExternalApiErrorCategory,
  MANAGEENGINE_SDP_ENDPOINTS,
  buildTargetUrlWithPath,
  collectSecretsForScrubbing,
  getAuthenticationProvider,
  isPrivateOrLocalHost,
  normalizeExternalApiUrlInput,
  parseManageEngineResponseMeta,
  redactSecretsFromString,
  redactUrlParameters,
  sanitizeApiHeaders,
  unwrapNetworkError,
  validateExternalApiUrl,
} from './apiAuthProvider';
import {
  LowLevelHttpResult,
  buildAuthenticatedHttpRequest,
  classifyHttpErrorStatus,
  classifyTransportException,
  executeNodeHttpAdaptive,
  resolveConnectorCredentialsServerSide,
  resolveOAuth2AccessToken,
  scrubConnectorCredentialsMemory,
} from './apiRequestBuilder';
import {
  ExternalApiAuthType,
  ExternalApiHeaderPair,
  ExternalApiHttpMethod,
  ExternalApiIntegrationRecord,
  ExternalApiOAuthInputPatch,
  ExternalApiProvider,
  getExternalApiIntegrationByIdOrSlugFromDb,
  recordExternalApiTestResultInDb,
} from './db';

export {
  MANAGEENGINE_SDP_ENDPOINTS,
  buildTargetUrlWithPath,
  isPrivateOrLocalHost,
  normalizeExternalApiUrlInput,
  parseManageEngineResponseMeta,
  sanitizeApiHeaders,
  unwrapNetworkError,
  validateExternalApiUrl,
};
export type { ExternalApiErrorCategory, LowLevelHttpResult };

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
  method?: ExternalApiHttpMethod;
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
 * Reusable server-side API invocation client.
 * Uses the centralized request builder + extensible authentication providers, decrypting
 * stored secrets solely inside server memory and scrubbing them on exit.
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

  const effectiveTimeoutMs = Math.min(
    60000,
    Math.max(1000, options.timeoutMs || connector.timeoutMs || 15000)
  );
  const method = (options.method || 'GET').toUpperCase() as ExternalApiHttpMethod;

  const { credentials } = resolveConnectorCredentialsServerSide(connector);
  let res: LowLevelHttpResult;

  try {
    if (connector.authType === 'oauth2' && !credentials.oauth.accessToken) {
      const tokenAttempt = await resolveOAuth2AccessToken({
        credentials,
        verifySsl: connector.verifySsl,
        timeoutMs: effectiveTimeoutMs,
      });
      if (tokenAttempt.accessToken) {
        credentials.oauth.accessToken = tokenAttempt.accessToken;
      }
    }

    const built = buildAuthenticatedHttpRequest({
      baseUrl: connector.baseUrl,
      relativePath: options.relativePath,
      method,
      query: options.query,
      defaultHeaders: connector.defaultHeaders,
      overrideHeaders: options.headers,
      body: options.body,
      authConfig: {
        authType: connector.authType,
        headerName: connector.headerName,
        queryParamName: connector.queryParamName,
      },
      credentials,
    });

    if (
      connector.provider === 'fortigate' &&
      connector.authType === 'basic' &&
      credentials.username &&
      credentials.secret
    ) {
      const baseHeadersWithoutAuth = { ...built.headers };
      delete baseHeadersWithoutAuth['Authorization'];
      delete baseHeadersWithoutAuth['authorization'];

      const session = await getOrEstablishFortiWebSession({
        cacheKey: connector.id,
        baseUrl: connector.baseUrl,
        username: credentials.username,
        password: credentials.secret,
        verifySsl: connector.verifySsl,
        timeoutMs: effectiveTimeoutMs,
      });
      if (session) {
        res = await executeNodeHttpAdaptive(built.url, {
          method,
          headers: {
            ...baseHeadersWithoutAuth,
            Cookie: session.cookieHeader,
            ...(session.csrfToken ? { 'X-CSRFTOKEN': session.csrfToken } : {}),
          },
          body: built.body,
          verifySsl: connector.verifySsl,
          timeoutMs: effectiveTimeoutMs,
        });
        if (res.httpCode === 401 || res.httpCode === 403) {
          const fresh = await getOrEstablishFortiWebSession({
            cacheKey: connector.id,
            baseUrl: connector.baseUrl,
            username: credentials.username,
            password: credentials.secret,
            verifySsl: connector.verifySsl,
            timeoutMs: effectiveTimeoutMs,
            forceRefresh: true,
          });
          if (fresh) {
            res = await executeNodeHttpAdaptive(built.url, {
              method,
              headers: {
                ...baseHeadersWithoutAuth,
                Cookie: fresh.cookieHeader,
                ...(fresh.csrfToken ? { 'X-CSRFTOKEN': fresh.csrfToken } : {}),
              },
              body: built.body,
              verifySsl: connector.verifySsl,
              timeoutMs: effectiveTimeoutMs,
            });
          }
        }
      } else {
        res = await executeNodeHttpAdaptive(built.url, {
          method,
          headers: built.headers,
          body: built.body,
          verifySsl: connector.verifySsl,
          timeoutMs: effectiveTimeoutMs,
        });
      }
    } else {
      res = await executeNodeHttpAdaptive(built.url, {
        method,
        headers: built.headers,
        body: built.body,
        verifySsl: connector.verifySsl,
        timeoutMs: effectiveTimeoutMs,
      });

      // Adaptive FortiOS < 7.0 fallback when configured with Bearer Token
      if (
        connector.provider === 'fortigate' &&
        connector.authType === 'bearer' &&
        credentials.secret &&
        res.httpCode === 401
      ) {
        const fallbackUrl = new URL(built.url.toString());
        fallbackUrl.searchParams.set('access_token', credentials.secret);
        const fallbackHeaders = { ...built.headers };
        delete fallbackHeaders['Authorization'];
        delete fallbackHeaders['authorization'];
        res = await executeNodeHttpAdaptive(fallbackUrl, {
          method,
          headers: fallbackHeaders,
          body: built.body,
          verifySsl: connector.verifySsl,
          timeoutMs: effectiveTimeoutMs,
        });
      }
    }
  } finally {
    scrubConnectorCredentialsMemory(credentials);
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

export interface TestExternalApiResult {
  success: boolean;
  status: 'ok' | 'error';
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

export async function testExternalApiConnector(params: {
  id?: string;
  overrideHealthPath?: string;
  overrideHttpMethod?: ExternalApiHttpMethod;
  draft?: {
    provider?: ExternalApiProvider;
    baseUrl: string;
    authType: ExternalApiAuthType;
    headerName?: string;
    queryParamName?: string;
    username?: string;
    secret?: string;
    clearSecret?: boolean;
    oauthConfig?: ExternalApiOAuthInputPatch;
    verifySsl?: boolean;
    timeoutMs?: number;
    defaultHeaders?: ExternalApiHeaderPair[];
    healthPath?: string;
    healthMethod?: ExternalApiHttpMethod;
  };
}): Promise<TestExternalApiResult> {
  const startedAt = Date.now();
  const testedAt = new Date().toISOString();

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
  const queryParamName =
    params.draft?.queryParamName ??
    existing?.queryParamName ??
    (authType === 'api_key_query' ? headerName : 'access_token');
  const httpMethod = (
    params.overrideHttpMethod ||
    params.draft?.healthMethod ||
    existing?.healthMethod ||
    'GET'
  ).toUpperCase() as ExternalApiHttpMethod;
  const verifySsl =
    params.draft?.verifySsl !== undefined
      ? Boolean(params.draft.verifySsl)
      : existing?.verifySsl !== undefined
      ? existing.verifySsl
      : true;
  const configuredTimeoutMs = Number(params.draft?.timeoutMs ?? existing?.timeoutMs ?? 15000) || 15000;
  const timeoutMs = Math.min(25000, Math.max(1000, configuredTimeoutMs));

  const rawHealthPath =
    params.overrideHealthPath !== undefined
      ? params.overrideHealthPath
      : params.draft?.healthPath ?? existing?.healthPath ?? '';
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
    const errMsg = err?.message || 'Invalid target URL';
    return {
      success: false,
      status: 'error',
      httpCode: null,
      latencyMs: 0,
      testedUrl: String(baseUrl || ''),
      authMethod: authType,
      httpMethod,
      errorCategory: 'invalid_url',
      errorDetail: errMsg,
      message: errMsg,
      messageFa: `نشانی URL نامعتبر است: ${errMsg}`,
      testedAt,
    };
  }

  const { credentials, existingFlags } = resolveConnectorCredentialsServerSide(existing, {
    username: params.draft?.username,
    secret: params.draft?.secret,
    clearSecret: params.draft?.clearSecret,
    oauthConfig: params.draft?.oauthConfig,
  });

  const secretsToScrub = collectSecretsForScrubbing(credentials);
  let finalRedactedUrl = targetUrl.toString();

  try {
    // 1. Validate authentication configuration via registered provider BEFORE calling remote API
    const authProvider = getAuthenticationProvider(authType);
    const authConfig = { authType, headerName, queryParamName };
    const validation = authProvider.validateConfig({
      config: authConfig,
      credentials,
      existingFlags,
      requireCredentialsPresent: true,
    });
    if (!validation.valid) {
      const msgEn = validation.error || 'Missing or invalid authentication credentials.';
      const msgFa = validation.errorFa || 'اطلاعات احراز هویت ناقص یا نامعتبر است.';
      if (existing && !params.draft) {
        await recordExternalApiTestResultInDb(existing.id, {
          status: 'error',
          httpCode: null,
          latencyMs: 1,
          message: msgEn,
          errorCategory: 'missing_credentials',
          testedAt,
        });
      }
      return {
        success: false,
        status: 'error',
        httpCode: null,
        latencyMs: 1,
        testedUrl: finalRedactedUrl,
        authMethod: authType,
        httpMethod,
        errorCategory: 'missing_credentials',
        errorDetail: msgEn,
        message: msgEn,
        messageFa: msgFa,
        testedAt,
      };
    }

    // 2. If OAuth 2.0 has no direct Access Token, perform client_credentials / refresh_token acquisition
    if (authType === 'oauth2' && !credentials.oauth.accessToken) {
      const tokenAttempt = await resolveOAuth2AccessToken({
        credentials,
        verifySsl,
        timeoutMs,
      });
      if (!tokenAttempt.accessToken) {
        const latencyMs = Math.max(1, Date.now() - startedAt);
        const msgEn = tokenAttempt.error || 'OAuth 2.0 Access Token acquisition failed.';
        const msgFa = `دریافت توکن OAuth 2.0 ناموفق بود: ${msgEn}`;
        return {
          success: false,
          status: 'error',
          httpCode: null,
          latencyMs,
          testedUrl: finalRedactedUrl,
          authMethod: authType,
          httpMethod,
          errorCategory: 'auth_failed',
          errorDetail: msgEn,
          message: msgEn,
          messageFa: msgFa,
          testedAt,
        };
      }
      credentials.oauth.accessToken = tokenAttempt.accessToken;
      secretsToScrub.push(tokenAttempt.accessToken);
    }

    // 3. Build authenticated HTTP request via centralized request builder
    const built = buildAuthenticatedHttpRequest({
      baseUrl,
      relativePath: healthPath,
      method: httpMethod,
      defaultHeaders: rawDefaultHeaders,
      authConfig,
      credentials,
    });
    finalRedactedUrl = built.redactedUrl;

    let res = await executeNodeHttpAdaptive(built.url, {
      method: built.method,
      headers: built.headers,
      verifySsl,
      timeoutMs,
    });

    let usedLegacyFortiQueryFallback = false;
    let triedLegacyFortiQueryFallback = false;

    // 4. Adaptive FortiGate pre-7.0 fallback when configured with Bearer Token
    if (
      provider === 'fortigate' &&
      authType === 'bearer' &&
      credentials.secret &&
      res.httpCode === 401
    ) {
      triedLegacyFortiQueryFallback = true;
      const legacyUrl = new URL(built.url.toString());
      legacyUrl.searchParams.set('access_token', credentials.secret);
      const legacyHeaders = sanitizeApiHeaders(rawDefaultHeaders);
      delete legacyHeaders['Authorization'];
      delete legacyHeaders['authorization'];

      const legacyRes = await executeNodeHttpAdaptive(legacyUrl, {
        method: built.method,
        headers: legacyHeaders,
        verifySsl,
        timeoutMs,
      });

      const legacyFortiInfo = extractFortiOsSummary(legacyRes.bodyText);
      const legacyOk =
        legacyRes.httpCode >= 200 && legacyRes.httpCode < 400 && !legacyFortiInfo.detectedError;

      if (legacyOk || legacyRes.httpCode !== 401) {
        res = legacyRes;
        usedLegacyFortiQueryFallback = true;
        finalRedactedUrl = redactSecretsFromString(
          redactUrlParameters(legacyUrl, ['access_token']),
          secretsToScrub
        );
      }
    } else if (
      provider === 'fortigate' &&
      authType === 'basic' &&
      credentials.username &&
      credentials.secret &&
      (res.httpCode === 401 || res.httpCode === 403)
    ) {
      const session = await getOrEstablishFortiWebSession({
        cacheKey: existing?.id || `draft:${baseUrl}:${credentials.username}`,
        baseUrl,
        username: credentials.username,
        password: credentials.secret,
        verifySsl,
        timeoutMs,
        forceRefresh: true,
      });
      if (session) {
        const sessHeaders = sanitizeApiHeaders(rawDefaultHeaders);
        sessHeaders['Cookie'] = session.cookieHeader;
        if (session.csrfToken) sessHeaders['X-CSRFTOKEN'] = session.csrfToken;
        const sessRes = await executeNodeHttpAdaptive(built.url, {
          method: built.method,
          headers: sessHeaders,
          verifySsl,
          timeoutMs,
        });
        if (sessRes.httpCode >= 200 && sessRes.httpCode < 400) {
          res = sessRes;
        }
      }
    }

    // 5. Response parsing & structured error mapping
    const fortiInfo =
      provider === 'fortigate' ? extractFortiOsSummary(res.bodyText) : { detectedError: false };
    const sdpInfo =
      provider === 'manageengine_sdp'
        ? parseManageEngineResponseMeta(res.bodyText)
        : { detectedError: false };

    const isOk =
      res.httpCode >= 200 &&
      res.httpCode < 400 &&
      !fortiInfo.detectedError &&
      !sdpInfo.detectedError;

    const preview = redactSecretsFromString(
      res.bodyText ? res.bodyText.replace(/\s+/g, ' ').trim().slice(0, 260) : '',
      secretsToScrub
    );

    let errorCategory: ExternalApiErrorCategory = 'none';
    let errorDetail = '';
    let message: string;
    let messageFa: string;
    const parsedSummary = fortiInfo.summaryEn || sdpInfo.summaryEn || undefined;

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
      errorCategory = res.httpCode === 401 ? 'auth_failed' : res.httpCode === 403 ? 'forbidden' : 'api_error';
      errorDetail = redactSecretsFromString(sdpInfo.errorDetail || 'ServiceDesk Plus API error', secretsToScrub);
      message = `ManageEngine ServiceDesk Plus API error (${res.latencyMs} ms): ${errorDetail}`;
      messageFa = `سرویس ManageEngine ServiceDesk Plus خطای API برگرداند (${res.latencyMs} میلی‌ثانیه): ${errorDetail}`;
    } else {
      const classified = classifyHttpErrorStatus(res.httpCode, res.latencyMs, res.statusMessage);
      errorCategory = classified.category;
      errorDetail = classified.messageEn;

      if (provider === 'manageengine_sdp' && (res.httpCode === 401 || res.httpCode === 403 || res.httpCode === 412)) {
        errorCategory = res.httpCode === 403 ? 'forbidden' : 'auth_failed';
        message =
          res.httpCode === 403
            ? `Authenticated to ManageEngine ServiceDesk Plus, but insufficient permissions (HTTP 403, ${res.latencyMs} ms). Check Technician REST API v3 role permissions.`
            : `ManageEngine ServiceDesk Plus authentication failed (HTTP ${res.httpCode}, ${res.latencyMs} ms). Verify Header Name "${headerName || 'authtoken'}" and your Technician API Token.`;
        messageFa =
          res.httpCode === 403
            ? `احراز هویت با ManageEngine ServiceDesk Plus انجام شد اما مجوز دسترسی کافی نیست (HTTP 403، ${res.latencyMs} میلی‌ثانیه).`
            : `خطای احراز هویت در ManageEngine ServiceDesk Plus (HTTP ${res.httpCode}، ${res.latencyMs} میلی‌ثانیه). نام هدر «${headerName || 'authtoken'}» و توکن تکنسین را بررسی کنید.`;
        errorDetail = message;
      } else if (provider === 'fortigate' && res.httpCode === 401) {
        const triedNoteEn = triedLegacyFortiQueryFallback
          ? ' (Tried both Bearer header for FortiOS 7+ and ?access_token= for FortiOS 6.x)'
          : '';
        const triedNoteFa = triedLegacyFortiQueryFallback
          ? ' (هر دو روش Bearer و ?access_token= بررسی شد)'
          : '';
        message = `FortiGate authentication failed (HTTP 401, ${res.latencyMs} ms)${triedNoteEn}. Check REST API Key and Trusted Hosts.`;
        messageFa = `خطای احراز هویت فورتی‌گیت (HTTP 401، ${res.latencyMs} میلی‌ثانیه)${triedNoteFa}. کلید API و Trusted Hosts را بررسی کنید.`;
        errorDetail = message;
      } else if (provider === 'fortigate' && res.httpCode === 403) {
        message = `Authenticated to FortiGate, but insufficient permissions (HTTP 403, ${res.latencyMs} ms) on "${targetUrl.pathname}".`;
        messageFa = `احراز هویت انجام شد اما سطح دسترسی کافی در فورتی‌گیت وجود ندارد (HTTP 403، ${res.latencyMs} میلی‌ثانیه).`;
        errorDetail = message;
      } else {
        message = classified.messageEn;
        messageFa = classified.messageFa;
      }
    }

    if (existing && !params.draft && !params.overrideHealthPath && !params.overrideHttpMethod) {
      await recordExternalApiTestResultInDb(existing.id, {
        status: isOk ? 'ok' : 'error',
        httpCode: res.httpCode,
        latencyMs: res.latencyMs,
        message: redactSecretsFromString(message, secretsToScrub),
        errorCategory,
        testedAt,
      });
    }

    return {
      success: isOk,
      status: isOk ? 'ok' : 'error',
      httpCode: res.httpCode,
      latencyMs: res.latencyMs,
      testedUrl: finalRedactedUrl,
      authMethod: authType,
      httpMethod,
      ...(isOk
        ? {}
        : {
            errorCategory,
            errorDetail: redactSecretsFromString(errorDetail, secretsToScrub),
          }),
      message: redactSecretsFromString(message, secretsToScrub),
      messageFa: redactSecretsFromString(messageFa, secretsToScrub),
      ...(parsedSummary ? { parsedSummary } : {}),
      ...(sdpInfo.paginationInfo ? { paginationInfo: sdpInfo.paginationInfo } : {}),
      ...(preview ? { responsePreview: preview } : {}),
      testedAt,
    };
  } catch (err: any) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const classifiedErr = classifyTransportException(err, targetUrl, latencyMs, secretsToScrub);

    if (existing && !params.draft && !params.overrideHealthPath && !params.overrideHttpMethod) {
      await recordExternalApiTestResultInDb(existing.id, {
        status: 'error',
        httpCode: null,
        latencyMs,
        message: classifiedErr.messageEn,
        errorCategory: classifiedErr.category,
        testedAt,
      });
    }

    return {
      success: false,
      status: 'error',
      httpCode: null,
      latencyMs,
      testedUrl: redactSecretsFromString(finalRedactedUrl, secretsToScrub),
      authMethod: authType,
      httpMethod,
      errorCategory: classifiedErr.category,
      errorDetail: classifiedErr.errorDetail,
      message: classifiedErr.messageEn,
      messageFa: classifiedErr.messageFa,
      testedAt,
    };
  } finally {
    scrubConnectorCredentialsMemory(credentials);
  }
}
