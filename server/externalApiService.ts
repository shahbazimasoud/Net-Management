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

// ============================================================================
// ManageEngine ServiceDesk Plus v14/v15+ Web Session Engine (j_security_check)
// Enables authenticating scoped SDP Username+Password accounts safely server-side
// ============================================================================

const MANAGEENGINE_SDP_ACCEPT_V3 = 'application/vnd.manageengine.sdp.v3+json';

interface ManageEngineSdpWebSession {
  cookieHeader: string;
  csrfToken: string;
  createdAt: number;
}

type ManageEngineSdpSessionResult =
  | { ok: true; session: ManageEngineSdpWebSession }
  | { ok: false; httpCode: number; reasonEn: string; reasonFa: string };

const MANAGEENGINE_SDP_SESSION_CACHE = new Map<string, ManageEngineSdpWebSession>();
const MANAGEENGINE_SDP_SESSION_TTL_MS = 8 * 60_000;

export function clearConnectorSessionCaches(connectorId?: string): void {
  if (!connectorId) {
    FORTIGATE_SESSION_CACHE.clear();
    MANAGEENGINE_SDP_SESSION_CACHE.clear();
    return;
  }
  FORTIGATE_SESSION_CACHE.delete(connectorId);
  for (const key of MANAGEENGINE_SDP_SESSION_CACHE.keys()) {
    if (key === connectorId || key.startsWith(`${connectorId}::`)) {
      MANAGEENGINE_SDP_SESSION_CACHE.delete(key);
    }
  }
}

function ensureManageEngineAcceptHeader(headers: Record<string, string>): Record<string, string> {
  const hasAccept = Object.keys(headers).some((k) => k.toLowerCase() === 'accept');
  if (hasAccept) return headers;
  return {
    ...headers,
    Accept: MANAGEENGINE_SDP_ACCEPT_V3,
  };
}

function mergeSetCookiesIntoJar(
  jar: Map<string, string>,
  setCookieHeaders: string | string[] | undefined
): void {
  const list = Array.isArray(setCookieHeaders)
    ? setCookieHeaders
    : typeof setCookieHeaders === 'string'
    ? [setCookieHeaders]
    : [];
  for (const raw of list) {
    const firstSeg = String(raw || '').split(';')[0].trim();
    if (!firstSeg || !firstSeg.includes('=')) continue;
    const eqIdx = firstSeg.indexOf('=');
    const key = firstSeg.slice(0, eqIdx).trim();
    const val = firstSeg.slice(eqIdx + 1).trim();
    if (!key) continue;
    if (/max-age=0/i.test(raw) || val === '""' || val === '') {
      jar.delete(key);
    } else {
      jar.set(key, val);
    }
  }
}

function serializeCookieJar(jar: Map<string, string>): string {
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function extractSdpCsrfFromJar(jar: Map<string, string>): string {
  for (const [k, v] of jar.entries()) {
    if (/^(?:sdpcsrftoken|sdpcsrfparam|_zcsr_tmp|csrftoken)$/i.test(k) && v) {
      return v.replace(/^"+|"+$/g, '');
    }
  }
  return '';
}

function resolveSameOriginRedirect(currentUrl: URL, locationHeader: string | string[] | undefined): URL | null {
  const rawLoc = Array.isArray(locationHeader) ? locationHeader[0] : locationHeader;
  const loc = String(rawLoc || '').trim();
  if (!loc) return null;
  try {
    const nextUrl = new URL(loc, currentUrl);
    if (nextUrl.origin !== currentUrl.origin) {
      return null;
    }
    return validateExternalApiUrl(nextUrl.toString());
  } catch {
    return null;
  }
}

function parseSdpUsernameAndDomain(rawUsername: string, explicitDomain?: string): {
  username: string;
  domain: string;
} {
  const cleanUser = String(rawUsername || '').trim();
  const cleanDomain = String(explicitDomain || '').trim();
  if (cleanDomain) {
    return { username: cleanUser, domain: cleanDomain };
  }
  const slashMatch = cleanUser.match(/^([^\\]+)\\(.+)$/);
  if (slashMatch) {
    return { username: slashMatch[2].trim(), domain: slashMatch[1].trim() };
  }
  return { username: cleanUser, domain: '' };
}

function parseSdpLoginPageHints(html: string): {
  formAction: string;
  hiddenFields: Record<string, string>;
  csrfFieldName: string;
  csrfFieldValue: string;
  localAuthLabel: string;
} {
  let formAction = '/j_security_check';
  const hiddenFields: Record<string, string> = {};
  let csrfFieldName = '';
  let csrfFieldValue = '';
  let localAuthLabel = 'Local Authentication';

  if (!html) {
    return { formAction, hiddenFields, csrfFieldName, csrfFieldValue, localAuthLabel };
  }

  const formMatch = html.match(/<form\b[^>]*action=["']([^"']*j_security_check[^"']*)["'][^>]*>/i);
  if (formMatch?.[1]) {
    formAction = formMatch[1].trim();
  }

  const inputRegex = /<input\b([^>]+)>/gi;
  let match: RegExpExecArray | null;
  while ((match = inputRegex.exec(html)) !== null) {
    const attrs = match[1];
    const typeMatch = attrs.match(/\btype=["']([^"']+)["']/i);
    if (!typeMatch || typeMatch[1].toLowerCase() !== 'hidden') continue;
    const nameMatch = attrs.match(/\bname=["']([^"']+)["']/i);
    const valMatch = attrs.match(/\bvalue=["']([^"']*)["']/i);
    const name = nameMatch?.[1]?.trim() || '';
    const val = valMatch?.[1] ?? '';
    if (!name || name === 'j_username' || name === 'j_password') continue;
    hiddenFields[name] = val;
    if (/csrf/i.test(name) && val) {
      csrfFieldName = name;
      csrfFieldValue = val;
    }
  }

  const localOptMatch = html.match(/<option\b[^>]*value=["']([^"']*(?:local|احراز هویت محلی)[^"']*)["']/i);
  if (localOptMatch?.[1]) {
    localAuthLabel = localOptMatch[1].trim();
  }

  return { formAction, hiddenFields, csrfFieldName, csrfFieldValue, localAuthLabel };
}

function buildManageEngineSessionHeaders(
  baseHeaders: Record<string, string>,
  session: ManageEngineSdpWebSession
): Record<string, string> {
  const out = ensureManageEngineAcceptHeader({ ...baseHeaders });
  for (const key of Object.keys(out)) {
    if (key.toLowerCase() === 'authorization' || key.toLowerCase() === 'cookie') {
      delete out[key];
    }
  }
  out['Cookie'] = session.cookieHeader;
  out['X-Requested-With'] = 'XMLHttpRequest';
  if (session.csrfToken) {
    out['X-CSRF-Token'] = session.csrfToken;
    out['sdpcsrfparam'] = session.csrfToken;
  }
  return out;
}

async function getOrEstablishManageEngineSdpSession(params: {
  cacheKey: string;
  baseUrl: string;
  username: string;
  loginDomain?: string;
  password: string;
  verifySsl: boolean;
  timeoutMs: number;
  forceRefresh?: boolean;
}): Promise<ManageEngineSdpSessionResult> {
  const { username, domain } = parseSdpUsernameAndDomain(params.username, params.loginDomain);
  if (!username || !params.password) {
    return {
      ok: false,
      httpCode: 400,
      reasonEn: 'Username and Password are required for ManageEngine SDP user session login.',
      reasonFa: 'برای ورود کاربری به ManageEngine SDP وارد کردن نام کاربری و رمز عبور الزامی است.',
    };
  }

  const fullCacheKey = `${params.cacheKey}::${username}::${domain}`;
  const cached = !params.forceRefresh ? MANAGEENGINE_SDP_SESSION_CACHE.get(fullCacheKey) : undefined;
  if (cached && Date.now() - cached.createdAt < MANAGEENGINE_SDP_SESSION_TTL_MS) {
    return { ok: true, session: cached };
  }

  const stepTimeoutMs = Math.min(params.timeoutMs, 12000);
  const jar = new Map<string, string>();

  // Step 1: Load SDP entry/login page to obtain initial JSESSIONID + SDPCSRFTOKEN cookies
  let currentUrl = buildTargetUrlWithPath(params.baseUrl, '/');
  let loginPageHtml = '';
  for (let hop = 0; hop < 4; hop++) {
    const getRes = await executeNodeHttpAdaptive(currentUrl, {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        ...(jar.size > 0 ? { Cookie: serializeCookieJar(jar) } : {}),
      },
      verifySsl: params.verifySsl,
      timeoutMs: stepTimeoutMs,
    });
    mergeSetCookiesIntoJar(jar, getRes.headers['set-cookie']);
    if (getRes.httpCode >= 300 && getRes.httpCode < 400) {
      const nextUrl = resolveSameOriginRedirect(currentUrl, getRes.headers.location);
      if (nextUrl) {
        currentUrl = nextUrl;
        continue;
      }
    }
    loginPageHtml = getRes.bodyText || '';
    break;
  }

  const hints = parseSdpLoginPageHints(loginPageHtml);
  const actionUrl = hints.formAction.startsWith('http')
    ? resolveSameOriginRedirect(currentUrl, hints.formAction) ||
      buildTargetUrlWithPath(params.baseUrl, '/j_security_check')
    : buildTargetUrlWithPath(
        params.baseUrl,
        hints.formAction.startsWith('/') ? hints.formAction : `/${hints.formAction}`
      );

  // Step 2: Submit credentials to /j_security_check (Java EE / ManageEngine SDP form login)
  const formParams = new URLSearchParams();
  for (const [k, v] of Object.entries(hints.hiddenFields)) {
    formParams.set(k, v);
  }
  formParams.set('j_username', username);
  formParams.set('j_password', params.password);
  if (domain) {
    formParams.set('DOMAIN_NAME', domain);
    formParams.set('domainName', domain);
    formParams.set('logonDomainName', domain);
    formParams.set('LOCAL_AUTH', 'false');
  } else {
    formParams.set('DOMAIN_NAME', hints.localAuthLabel || 'Local Authentication');
    formParams.set('LOCAL_AUTH', 'true');
  }

  const initialCsrf = extractSdpCsrfFromJar(jar) || hints.csrfFieldValue;
  if (initialCsrf && !formParams.has('sdpcsrfparam')) {
    formParams.set('sdpcsrfparam', initialCsrf);
  }

  let postRes = await executeNodeHttpAdaptive(actionUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'text/html,application/xhtml+xml,application/json,*/*;q=0.8',
      Referer: currentUrl.toString(),
      Origin: currentUrl.origin,
      ...(jar.size > 0 ? { Cookie: serializeCookieJar(jar) } : {}),
      ...(initialCsrf ? { 'X-CSRF-Token': initialCsrf } : {}),
    },
    body: formParams.toString(),
    verifySsl: params.verifySsl,
    timeoutMs: stepTimeoutMs,
  });
  mergeSetCookiesIntoJar(jar, postRes.headers['set-cookie']);

  // Step 3: Follow same-origin post-login redirects to capture final authenticated JSESSIONID / SDPCSRFTOKEN
  let finalUrl = actionUrl;
  let finalBody = postRes.bodyText || '';
  let finalHttpCode = postRes.httpCode;

  for (let hop = 0; hop < 4 && postRes.httpCode >= 300 && postRes.httpCode < 400; hop++) {
    const nextUrl = resolveSameOriginRedirect(finalUrl, postRes.headers.location);
    if (!nextUrl) break;
    finalUrl = nextUrl;
    postRes = await executeNodeHttpAdaptive(finalUrl, {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/json,*/*;q=0.8',
        Referer: currentUrl.toString(),
        ...(jar.size > 0 ? { Cookie: serializeCookieJar(jar) } : {}),
      },
      verifySsl: params.verifySsl,
      timeoutMs: stepTimeoutMs,
    });
    mergeSetCookiesIntoJar(jar, postRes.headers['set-cookie']);
    finalBody = postRes.bodyText || '';
    finalHttpCode = postRes.httpCode;
  }

  const loweredPath = `${finalUrl.pathname}${finalUrl.search}`.toLowerCase();
  const stillOnLoginForm =
    /login_failed|invalid_user|auth_failed|error_msg|j_security_check/i.test(loweredPath) ||
    /<form\b[^>]*action=["'][^"']*j_security_check/i.test(finalBody) ||
    /invalid\s+username\s+or\s+password|incorrect\s+username|نام کاربری یا رمز عبور/i.test(finalBody);

  if (finalHttpCode === 401 || finalHttpCode === 403 || stillOnLoginForm || jar.size === 0) {
    MANAGEENGINE_SDP_SESSION_CACHE.delete(fullCacheKey);
    return {
      ok: false,
      httpCode: finalHttpCode === 403 ? 403 : 401,
      reasonEn:
        'ManageEngine ServiceDesk Plus rejected the Username/Password web session login. Verify the user credentials, Login Domain (blank for Local Authentication or exact AD domain), and that login permission is enabled — or switch to API Key (Header: authtoken).',
      reasonFa:
        'ورود کاربری (Web Session) به ManageEngine ServiceDesk Plus رد شد. نام کاربری، رمز عبور، دامنه ورود (Login Domain) و فعال بودن مجوز لاگین کاربر در منیج‌انجین را بررسی کنید — یا از روش «کلید API در هدر (authtoken)» استفاده نمایید.',
    };
  }

  const csrfToken = extractSdpCsrfFromJar(jar) || initialCsrf;
  const session: ManageEngineSdpWebSession = {
    cookieHeader: serializeCookieJar(jar),
    csrfToken,
    createdAt: Date.now(),
  };
  MANAGEENGINE_SDP_SESSION_CACHE.set(fullCacheKey, session);
  return { ok: true, session };
}

function shouldRetryManageEngineSessionResponse(res: LowLevelHttpResult): boolean {
  if (res.httpCode === 401 || res.httpCode === 403 || res.httpCode === 412) {
    return true;
  }
  const meta = parseManageEngineResponseMeta(res.bodyText);
  return Boolean(meta.isAuthError || meta.isHtmlLoginPage);
}

type SdpSessionAuthMode =
  | 'sdp_token'
  | 'sdp_token_oauth'
  | 'sdp_token_legacy'
  | 'sdp_session_and_token'
  | 'sdp_session';

interface SdpSessionExecutionResult {
  res: LowLevelHttpResult;
  mode: SdpSessionAuthMode;
  sessionLoginFailure?: { httpCode: number; reasonEn: string; reasonFa: string };
}

function stripHeaderCaseInsensitive(headers: Record<string, string>, targetKey: string): void {
  const lower = targetKey.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) {
      delete headers[key];
    }
  }
}

async function executeManageEngineSdpSessionRequest(params: {
  cacheKey: string;
  baseUrl: string;
  url: URL;
  method: string;
  baseHeaders: Record<string, string>;
  body?: string;
  username: string;
  loginDomain?: string;
  password: string;
  apiToken?: string;
  verifySsl: boolean;
  timeoutMs: number;
  forceSessionRefresh?: boolean;
}): Promise<SdpSessionExecutionResult> {
  const cleanHeaders = ensureManageEngineAcceptHeader({ ...params.baseHeaders });
  stripHeaderCaseInsensitive(cleanHeaders, 'authorization');

  const cleanToken = String(params.apiToken || '').trim();
  const hasUserPass = Boolean(String(params.username || '').trim() && params.password);

  let tokenFailureRes: LowLevelHttpResult | null = null;

  // 1. Auto-detect & prioritize API Token / AuthToken when provided in SDP User Login Session
  if (cleanToken) {
    const isJsessionCookie = /^jsessionid=/i.test(cleanToken);
    const tokenHeaders: Record<string, string> = { ...cleanHeaders };
    if (isJsessionCookie) {
      stripHeaderCaseInsensitive(tokenHeaders, 'cookie');
      tokenHeaders['Cookie'] = cleanToken;
    } else {
      stripHeaderCaseInsensitive(tokenHeaders, 'authtoken');
      tokenHeaders['authtoken'] = cleanToken;
    }

    const tokenRes = await executeNodeHttpAdaptive(params.url, {
      method: params.method,
      headers: tokenHeaders,
      body: params.body,
      verifySsl: params.verifySsl,
      timeoutMs: params.timeoutMs,
    });

    if (!shouldRetryManageEngineSessionResponse(tokenRes)) {
      return { res: tokenRes, mode: 'sdp_token' };
    }
    tokenFailureRes = tokenRes;
  }

  // 2. If Username & Password are also present, establish/refresh Web Session (/j_security_check)
  let sessionLoginFailure: { httpCode: number; reasonEn: string; reasonFa: string } | undefined;
  if (hasUserPass) {
    const sessAttempt = await getOrEstablishManageEngineSdpSession({
      cacheKey: params.cacheKey,
      baseUrl: params.baseUrl,
      username: params.username,
      loginDomain: params.loginDomain,
      password: params.password,
      verifySsl: params.verifySsl,
      timeoutMs: params.timeoutMs,
      forceRefresh: params.forceSessionRefresh,
    });

    if (sessAttempt.ok === false) {
      sessionLoginFailure = {
        httpCode: sessAttempt.httpCode,
        reasonEn: sessAttempt.reasonEn,
        reasonFa: sessAttempt.reasonFa,
      };
    } else {
      const tryWithSession = async (session: ManageEngineSdpWebSession) => {
        if (cleanToken && !/^jsessionid=/i.test(cleanToken)) {
          const comboHeaders = buildManageEngineSessionHeaders(cleanHeaders, session);
          stripHeaderCaseInsensitive(comboHeaders, 'authtoken');
          comboHeaders['authtoken'] = cleanToken;
          const comboRes = await executeNodeHttpAdaptive(params.url, {
            method: params.method,
            headers: comboHeaders,
            body: params.body,
            verifySsl: params.verifySsl,
            timeoutMs: params.timeoutMs,
          });
          if (!shouldRetryManageEngineSessionResponse(comboRes)) {
            return { res: comboRes, mode: 'sdp_session_and_token' as const };
          }
        }

        const sessOnlyRes = await executeNodeHttpAdaptive(params.url, {
          method: params.method,
          headers: buildManageEngineSessionHeaders(cleanHeaders, session),
          body: params.body,
          verifySsl: params.verifySsl,
          timeoutMs: params.timeoutMs,
        });
        return { res: sessOnlyRes, mode: 'sdp_session' as const };
      };

      let sessExec = await tryWithSession(sessAttempt.session);
      if (shouldRetryManageEngineSessionResponse(sessExec.res) && !params.forceSessionRefresh) {
        const refreshed = await getOrEstablishManageEngineSdpSession({
          cacheKey: params.cacheKey,
          baseUrl: params.baseUrl,
          username: params.username,
          loginDomain: params.loginDomain,
          password: params.password,
          verifySsl: params.verifySsl,
          timeoutMs: params.timeoutMs,
          forceRefresh: true,
        });
        if (refreshed.ok) {
          sessExec = await tryWithSession(refreshed.session);
        }
      }

      if (!shouldRetryManageEngineSessionResponse(sessExec.res) || !cleanToken) {
        return { res: sessExec.res, mode: sessExec.mode };
      }
    }
  }

  // 3. Adaptive Token-only fallbacks for Zoho-oauthtoken (SDP Cloud) and ?TECHNICIAN_KEY= (Legacy SDP)
  if (cleanToken && !/^jsessionid=/i.test(cleanToken)) {
    const zohoHeaders: Record<string, string> = { ...cleanHeaders };
    stripHeaderCaseInsensitive(zohoHeaders, 'authtoken');
    zohoHeaders['Authorization'] = `Zoho-oauthtoken ${cleanToken}`;
    const zohoRes = await executeNodeHttpAdaptive(params.url, {
      method: params.method,
      headers: zohoHeaders,
      body: params.body,
      verifySsl: params.verifySsl,
      timeoutMs: params.timeoutMs,
    });
    if (!shouldRetryManageEngineSessionResponse(zohoRes)) {
      return { res: zohoRes, mode: 'sdp_token_oauth', sessionLoginFailure };
    }

    const legacyUrl = new URL(params.url.toString());
    legacyUrl.searchParams.set('TECHNICIAN_KEY', cleanToken);
    const legacyHeaders: Record<string, string> = { ...cleanHeaders };
    stripHeaderCaseInsensitive(legacyHeaders, 'authtoken');
    const legacyRes = await executeNodeHttpAdaptive(legacyUrl, {
      method: params.method,
      headers: legacyHeaders,
      body: params.body,
      verifySsl: params.verifySsl,
      timeoutMs: params.timeoutMs,
    });
    if (!shouldRetryManageEngineSessionResponse(legacyRes)) {
      return { res: legacyRes, mode: 'sdp_token_legacy', sessionLoginFailure };
    }
  }

  if (tokenFailureRes) {
    return { res: tokenFailureRes, mode: 'sdp_token', sessionLoginFailure };
  }

  const fail = sessionLoginFailure || {
    httpCode: 401,
    reasonEn:
      'ManageEngine ServiceDesk Plus rejected authentication. Provide a valid API Token (authtoken) or Username/Password.',
    reasonFa:
      'احراز هویت ManageEngine ServiceDesk Plus رد شد. یک توکن API (authtoken) معتبر یا نام کاربری و رمز عبور وارد کنید.',
  };
  return {
    res: {
      httpCode: fail.httpCode,
      statusMessage: 'Unauthorized',
      headers: {},
      bodyText: JSON.stringify({
        response_status: {
          status_code: 4000,
          status: 'failed',
          messages: [{ status_code: 4000, type: 'failed', message: fail.reasonEn }],
        },
      }),
      latencyMs: 1,
    },
    mode: 'sdp_session',
    sessionLoginFailure: fail,
  };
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
        provider: connector.provider,
      },
      credentials,
    });

    if (connector.provider === 'manageengine_sdp') {
      Object.assign(built.headers, ensureManageEngineAcceptHeader(built.headers));
    }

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
    } else if (
      connector.provider === 'manageengine_sdp' &&
      connector.authType === 'basic' &&
      (Boolean(credentials.apiToken?.trim()) || (Boolean(credentials.username) && Boolean(credentials.secret)))
    ) {
      const sdpExec = await executeManageEngineSdpSessionRequest({
        cacheKey: connector.id,
        baseUrl: connector.baseUrl,
        url: built.url,
        method,
        baseHeaders: built.headers,
        body: built.body,
        username: credentials.username,
        loginDomain: connector.loginDomain,
        password: credentials.secret,
        apiToken: credentials.apiToken,
        verifySsl: connector.verifySsl,
        timeoutMs: effectiveTimeoutMs,
      });
      res = sdpExec.res;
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
      } else if (
        connector.provider === 'manageengine_sdp' &&
        connector.authType === 'oauth2' &&
        credentials.oauth.accessToken &&
        shouldRetryManageEngineSessionResponse(res)
      ) {
        // Adaptive ManageEngine SDP Cloud / Zoho OAuth prefix fallback (Zoho-oauthtoken)
        const zohoHeaders = { ...built.headers };
        delete zohoHeaders['Authorization'];
        delete zohoHeaders['authorization'];
        zohoHeaders['Authorization'] = `Zoho-oauthtoken ${credentials.oauth.accessToken}`;
        const zohoRes = await executeNodeHttpAdaptive(built.url, {
          method,
          headers: zohoHeaders,
          body: built.body,
          verifySsl: connector.verifySsl,
          timeoutMs: effectiveTimeoutMs,
        });
        if (!shouldRetryManageEngineSessionResponse(zohoRes) || zohoRes.httpCode < 400) {
          res = zohoRes;
        }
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

export interface ImagicleUrlContext {
  rootBaseUrl: string;
  explicitAsmxPath: string | null;
  explicitSoapOp: string | null;
  isSoapUrl: boolean;
}

export function extractImagicleUrlContext(
  baseUrl: string,
  healthPath?: string,
  endpointOverride?: string
): ImagicleUrlContext {
  let rootBaseUrl = String(baseUrl || '').trim();
  let explicitAsmxPath: string | null = null;
  let explicitSoapOp: string | null = null;
  let isSoapUrl = false;

  const inspectRaw = (raw: string, isFullUrl: boolean) => {
    const clean = String(raw || '').trim();
    if (!clean) return;
    if (/\.asmx\b|wspublicservices|wsdl/i.test(clean)) {
      isSoapUrl = true;
    }
    try {
      const parsed = isFullUrl
        ? validateExternalApiUrl(clean)
        : new URL(clean.startsWith('/') ? `https://placeholder.local${clean}` : `https://placeholder.local/${clean}`);
      const opParam = parsed.searchParams.get('op') || parsed.searchParams.get('OP');
      if (opParam && opParam.trim()) {
        explicitSoapOp = opParam.trim();
        isSoapUrl = true;
      }
      const asmxBoundaryMatch = parsed.pathname.match(/^(.*?\.asmx)(?:\/.*|[^/?#]*)?$/i);
      if (asmxBoundaryMatch?.[1]) {
        const cleanAsmx = asmxBoundaryMatch[1].startsWith('/')
          ? asmxBoundaryMatch[1]
          : `/${asmxBoundaryMatch[1]}`;
        explicitAsmxPath = cleanAsmx;
        isSoapUrl = true;
      } else if (/wspublicservices/i.test(parsed.pathname)) {
        const normalized = parsed.pathname.replace(/wspublicservices(?:\.asmx)?.*$/i, 'WsPublicServices.asmx');
        explicitAsmxPath = normalized.startsWith('/') ? normalized : `/${normalized}`;
        isSoapUrl = true;
      }
      if (isFullUrl) {
        const cleanRoot = new URL(parsed.toString());
        cleanRoot.search = '';
        cleanRoot.hash = '';
        if (/\.asmx/i.test(cleanRoot.pathname) || /\/fwbib\b/i.test(cleanRoot.pathname)) {
          cleanRoot.pathname =
            cleanRoot.pathname.replace(/\/(?:fwbib\/WsPublicServices\.asmx.*|fwbib\b.*|[^/]*\.asmx.*)$/i, '') || '/';
        } else if (/\/fw\/Apps\//i.test(cleanRoot.pathname)) {
          cleanRoot.pathname = cleanRoot.pathname.replace(/\/fw\/Apps\/.*$/i, '') || '/';
        }
        rootBaseUrl = cleanRoot.toString().replace(/\/+$/, '');
      }
    } catch {
      // Ignore unparseable fragment
    }
  };

  inspectRaw(baseUrl, true);
  if (healthPath) inspectRaw(healthPath, false);
  if (endpointOverride) inspectRaw(endpointOverride, /^https?:\/\//i.test(endpointOverride));

  return {
    rootBaseUrl,
    explicitAsmxPath,
    explicitSoapOp,
    isSoapUrl,
  };
}

export async function invokeImagicleSoapEndpoint(params: {
  connectorId: string;
  relativePath: string;
  method?: 'GET' | 'POST';
  soapVersion?: '1.1' | '1.2';
  soapAction?: string;
  buildSoapXml?: (creds: { username: string; password: string; apiToken: string }) => string;
  timeoutMs?: number;
}): Promise<{
  ok: boolean;
  httpCode: number;
  latencyMs: number;
  headers: Record<string, string | string[] | undefined>;
  rawText: string;
  testedUrl: string;
}> {
  const connector = await getExternalApiIntegrationByIdOrSlugFromDb(params.connectorId);
  if (!connector) {
    throw new Error(`External API connector "${params.connectorId}" was not found.`);
  }
  if (!connector.enabled) {
    throw new Error(`External API connector "${connector.name}" is currently disabled.`);
  }

  const effectiveTimeoutMs = Math.min(60000, Math.max(1000, params.timeoutMs || connector.timeoutMs || 20000));
  const { credentials } = resolveConnectorCredentialsServerSide(connector);

  try {
    const ctx = extractImagicleUrlContext(connector.baseUrl, connector.healthPath);
    const targetUrl = buildTargetUrlWithPath(ctx.rootBaseUrl || connector.baseUrl, params.relativePath);
    const httpMethod = params.method || 'POST';
    const soapVer = params.soapVersion || '1.1';

    const headers: Record<string, string> = {
      ...sanitizeApiHeaders(connector.defaultHeaders),
    };
    if (httpMethod === 'GET') {
      headers['Accept'] = 'text/xml, application/xml, */*';
    } else if (soapVer === '1.2') {
      headers['Content-Type'] = params.soapAction
        ? `application/soap+xml; charset=utf-8; action="${params.soapAction}"`
        : 'application/soap+xml; charset=utf-8';
      headers['Accept'] = 'application/soap+xml, text/xml, application/xml, */*';
      delete headers['SOAPAction'];
      delete headers['soapaction'];
    } else {
      headers['Content-Type'] = 'text/xml; charset=utf-8';
      headers['Accept'] = 'text/xml, application/xml, */*';
      if (params.soapAction) {
        headers['SOAPAction'] = `"${params.soapAction}"`;
      }
    }

    if (connector.authType === 'basic' && credentials.username && credentials.secret) {
      headers['Authorization'] = `Basic ${Buffer.from(`${credentials.username}:${credentials.secret}`, 'utf8').toString('base64')}`;
    } else if (connector.authType === 'bearer' && (credentials.secret || credentials.oauth?.accessToken)) {
      headers['Authorization'] = `Bearer ${credentials.secret || credentials.oauth.accessToken}`;
    } else if (connector.authType === 'api_key_header' && connector.headerName && credentials.secret) {
      headers[connector.headerName] = credentials.secret;
    }

    const soapBody =
      httpMethod === 'POST' && params.buildSoapXml
        ? params.buildSoapXml({
            username: credentials.username || '',
            password: credentials.secret || credentials.oauth?.accessToken || '',
            apiToken: credentials.apiToken || '',
          })
        : undefined;

    const res = await executeNodeHttpAdaptive(targetUrl, {
      method: httpMethod,
      headers,
      ...(soapBody !== undefined ? { body: soapBody } : {}),
      verifySsl: connector.verifySsl,
      timeoutMs: effectiveTimeoutMs,
    });

    return {
      ok: res.httpCode >= 200 && res.httpCode < 300,
      httpCode: res.httpCode,
      latencyMs: res.latencyMs,
      headers: res.headers as Record<string, string | string[] | undefined>,
      rawText: res.bodyText || '',
      testedUrl: targetUrl.toString(),
    };
  } finally {
    scrubConnectorCredentialsMemory(credentials);
  }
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

function extractImagicleSummary(bodyText: string): {
  detectedError: boolean;
  summaryEn?: string;
  summaryFa?: string;
  errorDetail?: string;
} {
  if (!bodyText) return { detectedError: false };
  const trimmed = bodyText.trim();
  if (!trimmed) return { detectedError: false };

  // Detect WSDL / SOAP response (Billy Blue WsPublicServices.asmx)
  if (/<\s*(?:\w+:)?definitions\b/i.test(trimmed) && /WsPublicServices|WsGetCallList|WsGetGroupQuery|GetCallList/i.test(trimmed)) {
    const opNames = Array.from(trimmed.matchAll(/<wsdl:operation\s+name=["']([^"']+)["']/gi))
      .map((m) => m[1])
      .filter((v, i, a) => v && a.indexOf(v) === i)
      .slice(0, 6);
    const opHint = opNames.length > 0 ? ` (${opNames.join(', ')})` : '';
    return {
      detectedError: false,
      summaryEn: `Imagicle Billy Blue SOAP/ASMX WSDL${opHint}`,
      summaryFa: `وب‌سرویس Imagicle Billy Blue (SOAP/ASMX WSDL)${opHint}`,
    };
  }
  if (/<\s*(?:\w+:)?Fault\b/i.test(trimmed)) {
    const faultMatch = trimmed.match(/<(?:faultstring|Reason|Text)[^>]*>([\s\S]*?)<\/(?:faultstring|Reason|Text)>/i);
    return {
      detectedError: true,
      errorDetail: faultMatch?.[1]?.replace(/<[^>]+>/g, '').trim().slice(0, 220) || 'SOAP Fault from Imagicle',
    };
  }
  // Detect ASMX .NET Web Service HTML help page (e.g. ?op=WsGetGroupQueryByCondition)
  if (/<html\b/i.test(trimmed) && /WsPublicServices|WsGetGroupQueryByCondition|WsGetCallList|SOAP\s*1\.1/i.test(trimmed)) {
    return {
      detectedError: false,
      summaryEn: 'Imagicle ASMX SOAP Service Page Ready',
      summaryFa: 'صفحه سرویس SOAP/ASMX ایمجیکل در دسترس است',
    };
  }

  // Try JSON payload (UCX Suite rel. 2025.6.2 / ApplicationSuite WebAPI / Cloud API)
  try {
    const json = JSON.parse(trimmed);
    if (Array.isArray(json)) {
      return {
        detectedError: false,
        summaryEn: `Imagicle REST API Ready (${json.length} records)`,
        summaryFa: `رابط REST ایمجیکل آماده (${json.length} رکورد)`,
      };
    }
    if (json && typeof json === 'object') {
      if (json.error || json.Error || json.errorMessage || json.ExceptionMessage) {
        return {
          detectedError: true,
          errorDetail: String(
            json.error_description || json.errorMessage || json.ExceptionMessage || json.Message || json.error || 'Imagicle API Error'
          ).slice(0, 220),
        };
      }
      const list =
        (Array.isArray(json.users) && json.users) ||
        (Array.isArray(json.Users) && json.Users) ||
        (Array.isArray(json.items) && json.items) ||
        (Array.isArray(json.Items) && json.Items) ||
        (Array.isArray(json.data) && json.data) ||
        (Array.isArray(json.calls) && json.calls) ||
        (Array.isArray(json.Calls) && json.Calls) ||
        (Array.isArray(json.results) && json.results) ||
        null;
      const ver = json.version || json.Version || json.release || json.Release || '';
      const total = typeof json.total === 'number' ? json.total : typeof json.totalCount === 'number' ? json.totalCount : list ? list.length : null;
      const parts: string[] = [];
      if (ver) parts.push(`v${String(ver)}`);
      if (total !== null) parts.push(`${total} items`);
      if (parts.length > 0) {
        return {
          detectedError: false,
          summaryEn: `Imagicle UCX API (${parts.join(' • ')})`,
          summaryFa: `رابط Imagicle UCX (${parts.join(' • ')})`,
        };
      }
      return {
        detectedError: false,
        summaryEn: 'Imagicle REST API Connected',
        summaryFa: 'اتصال موفق به رابط REST ایمجیکل',
      };
    }
  } catch {
    // Check non-JSON XML payloads (e.g. ArrayOfUser / DataSet)
    if (trimmed.startsWith('<') && !/<html\b/i.test(trimmed)) {
      return {
        detectedError: false,
        summaryEn: 'Imagicle XML WebAPI Ready',
        summaryFa: 'رابط XML وب‌سرویس ایمجیکل آماده',
      };
    }
  }
  return { detectedError: false };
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
    loginDomain?: string;
    secret?: string;
    clearSecret?: boolean;
    apiToken?: string;
    clearApiToken?: boolean;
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
  const loginDomain =
    params.draft?.loginDomain !== undefined
      ? String(params.draft.loginDomain || '').trim()
      : existing?.loginDomain || '';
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

  const imagicleCtx =
    provider === 'imagicle' ? extractImagicleUrlContext(baseUrl, params.draft?.healthPath ?? existing?.healthPath ?? '') : null;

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
      : provider === 'imagicle'
      ? imagicleCtx?.isSoapUrl && imagicleCtx.explicitAsmxPath
        ? `${imagicleCtx.explicitAsmxPath}?WSDL`
        : '/fw/Apps/ApplicationSuite/WebAPI/UsersManagement/Users'
      : '');
  const effectiveTestBaseUrl =
    provider === 'imagicle' && imagicleCtx?.isSoapUrl && imagicleCtx.rootBaseUrl
      ? imagicleCtx.rootBaseUrl
      : baseUrl;
  const rawDefaultHeaders = params.draft?.defaultHeaders ?? existing?.defaultHeaders ?? [];

  let targetUrl: URL;
  try {
    targetUrl = buildTargetUrlWithPath(effectiveTestBaseUrl, healthPath);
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
    apiToken: params.draft?.apiToken,
    clearApiToken: params.draft?.clearApiToken,
    oauthConfig: params.draft?.oauthConfig,
  });

  const secretsToScrub = collectSecretsForScrubbing(credentials);
  let finalRedactedUrl = targetUrl.toString();

  try {
    // 1. Validate authentication configuration via registered provider BEFORE calling remote API
    const authProvider = getAuthenticationProvider(authType);
    const authConfig = { authType, headerName, queryParamName, provider };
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
      baseUrl: effectiveTestBaseUrl,
      relativePath: healthPath,
      method: httpMethod,
      defaultHeaders: rawDefaultHeaders,
      authConfig,
      credentials,
    });
    if (provider === 'manageengine_sdp') {
      Object.assign(built.headers, ensureManageEngineAcceptHeader(built.headers));
    }
    finalRedactedUrl = built.redactedUrl;

    let res: LowLevelHttpResult;
    let usedLegacyFortiQueryFallback = false;
    let triedLegacyFortiQueryFallback = false;
    let sdpAuthMode: SdpSessionAuthMode | null = null;
    let usedZohoOAuthPrefix = false;

    if (
      provider === 'manageengine_sdp' &&
      authType === 'basic' &&
      (Boolean(credentials.apiToken?.trim()) || (Boolean(credentials.username) && Boolean(credentials.secret)))
    ) {
      const sdpExec = await executeManageEngineSdpSessionRequest({
        cacheKey: existing?.id || `draft:${baseUrl}:${credentials.username || 'token'}`,
        baseUrl,
        url: built.url,
        method: built.method,
        baseHeaders: built.headers,
        body: built.body,
        username: credentials.username,
        loginDomain,
        password: credentials.secret,
        apiToken: credentials.apiToken,
        verifySsl,
        timeoutMs,
        forceSessionRefresh: true,
      });
      res = sdpExec.res;
      sdpAuthMode = sdpExec.mode;

      if (sdpExec.sessionLoginFailure && !credentials.apiToken?.trim()) {
        const fail = sdpExec.sessionLoginFailure;
        const latencyMs = Math.max(1, Date.now() - startedAt);
        const errorCategory: ExternalApiErrorCategory =
          fail.httpCode === 403 ? 'forbidden' : 'auth_failed';
        if (existing && !params.draft && !params.overrideHealthPath && !params.overrideHttpMethod) {
          await recordExternalApiTestResultInDb(existing.id, {
            status: 'error',
            httpCode: fail.httpCode,
            latencyMs,
            message: fail.reasonEn,
            errorCategory,
            testedAt,
          });
        }
        return {
          success: false,
          status: 'error',
          httpCode: fail.httpCode,
          latencyMs,
          testedUrl: finalRedactedUrl,
          authMethod: authType,
          httpMethod,
          errorCategory,
          errorDetail: fail.reasonEn,
          message: fail.reasonEn,
          messageFa: fail.reasonFa,
          testedAt,
        };
      }
    } else {
      res = await executeNodeHttpAdaptive(built.url, {
        method: built.method,
        headers: built.headers,
        verifySsl,
        timeoutMs,
      });

      // 4. Adaptive FortiGate pre-7.0 / FortiGate Web Session / SDP Zoho OAuth fallbacks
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
      } else if (
        provider === 'manageengine_sdp' &&
        authType === 'oauth2' &&
        credentials.oauth.accessToken &&
        shouldRetryManageEngineSessionResponse(res)
      ) {
        const zohoHeaders = { ...built.headers };
        delete zohoHeaders['Authorization'];
        delete zohoHeaders['authorization'];
        zohoHeaders['Authorization'] = `Zoho-oauthtoken ${credentials.oauth.accessToken}`;
        const zohoRes = await executeNodeHttpAdaptive(built.url, {
          method: built.method,
          headers: zohoHeaders,
          verifySsl,
          timeoutMs,
        });
        if (!shouldRetryManageEngineSessionResponse(zohoRes) || zohoRes.httpCode < 400) {
          res = zohoRes;
          usedZohoOAuthPrefix = true;
        }
      } else if (
        provider === 'imagicle' &&
        !params.overrideHealthPath &&
        (res.httpCode === 404 ||
          res.httpCode === 405 ||
          (res.httpCode === 200 &&
            (/<html\b[^>]*>[\s\S]*<(?:form|title)[^>]*(?:login|sign in|imagicle)/i.test(res.bodyText || '') ||
              (/<html\b/i.test(res.bodyText || '') && /WsPublicServices|SOAP\s*1\.1/i.test(res.bodyText || '')))))
      ) {
        // Multi-version Imagicle probing across Billy Blue ASMX WSDL, UCX Suite rel. 2025.x, legacy ApplicationSuite, and Cloud REST
        const soapWdslCandidate = imagicleCtx?.explicitAsmxPath
          ? `${imagicleCtx.explicitAsmxPath}?WSDL`
          : '/fwbib/WsPublicServices.asmx?WSDL';
        const fallbackCandidates = [
          ...(imagicleCtx?.isSoapUrl ? [soapWdslCandidate, '/fwbib/WsPublicServices.asmx?WSDL'] : []),
          '/fw/Apps/ApplicationSuite/WebAPI/UsersManagement/Users',
          '/fw/Apps/ApplicationSuite/WebAPI/UsersManagement',
          '/fw/Apps/CallAnalytics/WebAPI/Calls?limit=1',
          '/fw/Apps/BillyBlue/WebAPI/Calls?limit=1',
          '/fwbib/WsPublicServices.asmx?WSDL',
          '/fw/Apps/BillyBlue/WsPublicServices.asmx?WSDL',
          '/api/v1/users',
          '/api/v1/calls',
        ];
        for (const candidatePath of fallbackCandidates) {
          if (candidatePath === healthPath) continue;
          try {
            const altBuilt = buildAuthenticatedHttpRequest({
              baseUrl: effectiveTestBaseUrl,
              relativePath: candidatePath,
              method: 'GET',
              defaultHeaders: rawDefaultHeaders,
              authConfig,
              credentials,
            });
            const altRes = await executeNodeHttpAdaptive(altBuilt.url, {
              method: 'GET',
              headers: altBuilt.headers,
              verifySsl,
              timeoutMs: Math.min(timeoutMs, 8000),
            });
            const altSummary = extractImagicleSummary(altRes.bodyText);
            const looksLikeHtmlLogin = /<html\b/i.test(altRes.bodyText || '') && /login|sign\s*in/i.test(altRes.bodyText || '');
            if (altRes.httpCode >= 200 && altRes.httpCode < 300 && !altSummary.detectedError && !looksLikeHtmlLogin) {
              res = altRes;
              finalRedactedUrl = altBuilt.redactedUrl;
              break;
            }
          } catch {
            // Try next version endpoint
          }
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
    const imagicleInfo =
      provider === 'imagicle'
        ? extractImagicleSummary(res.bodyText)
        : { detectedError: false };

    const isOk =
      res.httpCode >= 200 &&
      res.httpCode < 400 &&
      !fortiInfo.detectedError &&
      !sdpInfo.detectedError &&
      !imagicleInfo.detectedError;

    const preview = redactSecretsFromString(
      res.bodyText ? res.bodyText.replace(/\s+/g, ' ').trim().slice(0, 260) : '',
      secretsToScrub
    );

    let errorCategory: ExternalApiErrorCategory = 'none';
    let errorDetail = '';
    let message: string;
    let messageFa: string;
    const parsedSummary = fortiInfo.summaryEn || sdpInfo.summaryEn || imagicleInfo.summaryEn || undefined;

    const usedSdpWebSession =
      sdpAuthMode === 'sdp_session' || sdpAuthMode === 'sdp_session_and_token';
    const usedSdpTokenMode =
      sdpAuthMode === 'sdp_token' ||
      sdpAuthMode === 'sdp_token_oauth' ||
      sdpAuthMode === 'sdp_token_legacy';

    if (isOk) {
      const modeTagEn = usedLegacyFortiQueryFallback
        ? ' [FortiOS < 7.0 ?access_token fallback]'
        : sdpAuthMode === 'sdp_token'
        ? ' [SDP API Token (authtoken)]'
        : sdpAuthMode === 'sdp_token_oauth'
        ? ' [SDP Token (Zoho-oauthtoken)]'
        : sdpAuthMode === 'sdp_token_legacy'
        ? ' [SDP Token (?TECHNICIAN_KEY)]'
        : sdpAuthMode === 'sdp_session_and_token'
        ? ' [SDP User Session + API Token]'
        : sdpAuthMode === 'sdp_session'
        ? ' [SDP User Web Session]'
        : usedZohoOAuthPrefix
        ? ' [Zoho-oauthtoken]'
        : '';
      const modeTagFa = usedLegacyFortiQueryFallback
        ? ' [با سازگاری خودکار FortiOS زیر 7]'
        : sdpAuthMode === 'sdp_token'
        ? ' [توکن API منیج‌انجین (authtoken)]'
        : sdpAuthMode === 'sdp_token_oauth'
        ? ' [توکن SDP (Zoho-oauthtoken)]'
        : sdpAuthMode === 'sdp_token_legacy'
        ? ' [توکن SDP (?TECHNICIAN_KEY)]'
        : sdpAuthMode === 'sdp_session_and_token'
        ? ' [نشست کاربری SDP + توکن API]'
        : sdpAuthMode === 'sdp_session'
        ? ' [نشست کاربری SDP]'
        : usedZohoOAuthPrefix
        ? ' [Zoho-oauthtoken]'
        : '';
      if (fortiInfo.summaryEn) {
        message = `Connected to FortiGate (${fortiInfo.summaryEn}) in ${res.latencyMs} ms.${modeTagEn}`;
        messageFa = `اتصال موفق به فورتی‌گیت (${fortiInfo.summaryFa}) در ${res.latencyMs} میلی‌ثانیه.${modeTagFa}`;
      } else if (sdpInfo.summaryEn) {
        message = `Connected to ManageEngine ServiceDesk Plus (${sdpInfo.summaryEn}) in ${res.latencyMs} ms.${modeTagEn}`;
        messageFa = `اتصال موفق به ManageEngine ServiceDesk Plus (${sdpInfo.summaryFa}) در ${res.latencyMs} میلی‌ثانیه.${modeTagFa}`;
      } else if (imagicleInfo.summaryEn) {
        message = `Connected to ${imagicleInfo.summaryEn} in ${res.latencyMs} ms.`;
        messageFa = `اتصال موفق به ${imagicleInfo.summaryFa} در ${res.latencyMs} میلی‌ثانیه.`;
      } else {
        message = `Connected successfully (HTTP ${res.httpCode}${res.statusMessage ? ` ${res.statusMessage}` : ''}, ${res.latencyMs} ms).${modeTagEn}`;
        messageFa = `اتصال موفق (کد HTTP ${res.httpCode}، زمان پاسخ ${res.latencyMs} میلی‌ثانیه).${modeTagFa}`;
      }
    } else if (provider === 'imagicle' && imagicleInfo.detectedError) {
      errorCategory = 'api_error';
      errorDetail = redactSecretsFromString(imagicleInfo.errorDetail || 'Imagicle API Error', secretsToScrub);
      message = `Imagicle API returned an error (${res.latencyMs} ms): ${errorDetail}`;
      messageFa = `سرور Imagicle خطای API برگرداند (${res.latencyMs} میلی‌ثانیه): ${errorDetail}`;
    } else if (provider === 'manageengine_sdp' && sdpInfo.detectedError) {
      errorCategory =
        res.httpCode === 403
          ? 'forbidden'
          : res.httpCode === 401 || sdpInfo.isAuthError
          ? 'auth_failed'
          : 'api_error';
      errorDetail = redactSecretsFromString(sdpInfo.errorDetail || 'ServiceDesk Plus API error', secretsToScrub);
      if (usedSdpTokenMode && sdpInfo.isAuthError) {
        message = `ManageEngine ServiceDesk Plus rejected the API Token (${res.latencyMs} ms): ${errorDetail}. Verify the Technician/Integration Authtoken (or enter Username + Password for Web Session).`;
        messageFa = `سرور ManageEngine ServiceDesk Plus توکن API واردشده را نپذیرفت (${res.latencyMs} میلی‌ثانیه): ${errorDetail}. توکن تکنسین/Integration Key را بررسی کنید یا نام کاربری و رمز عبور نشست را نیز وارد نمایید.`;
      } else if (usedSdpWebSession && sdpInfo.isAuthError) {
        message = `ManageEngine ServiceDesk Plus rejected REST API v3 session access (${res.latencyMs} ms): ${errorDetail}. Enter the user's Technician/Integration API Token in the Token field above (generated in SDP under Profile -> Generate Authtoken or Admin -> Developer Space -> Integration Key).`;
        messageFa = `سرور ManageEngine ServiceDesk Plus دسترسی نشست کاربری به API v3 را نپذیرفت (${res.latencyMs} میلی‌ثانیه): ${errorDetail}. توکن API تکنسین را در فیلد توکن همین بخش وارد کنید (ساخت کلید در SDP از مسیر Profile -> Generate Authtoken یا Admin -> Developer Space -> Integration Key).`;
      } else {
        message = `ManageEngine ServiceDesk Plus API error (${res.latencyMs} ms): ${errorDetail}`;
        messageFa = `سرویس ManageEngine ServiceDesk Plus خطای API برگرداند (${res.latencyMs} میلی‌ثانیه): ${errorDetail}`;
      }
    } else {
      const classified = classifyHttpErrorStatus(res.httpCode, res.latencyMs, res.statusMessage);
      errorCategory = classified.category;
      errorDetail = classified.messageEn;

      if (provider === 'manageengine_sdp' && (res.httpCode === 401 || res.httpCode === 403 || res.httpCode === 412)) {
        errorCategory = res.httpCode === 403 ? 'forbidden' : 'auth_failed';
        if (usedSdpTokenMode) {
          message =
            res.httpCode === 403
              ? `API Token accepted by ManageEngine SDP, but this user lacks REST API v3 permissions (HTTP 403, ${res.latencyMs} ms).`
              : `ManageEngine ServiceDesk Plus rejected the API Token (HTTP ${res.httpCode}, ${res.latencyMs} ms). Check the Token value or also provide Username/Password.`;
          messageFa =
            res.httpCode === 403
              ? `توکن API تایید شد اما این کاربر مجوز کافی در REST API v3 ندارد (HTTP 403، ${res.latencyMs} میلی‌ثانیه).`
              : `توکن API در ManageEngine ServiceDesk Plus نامعتبر تشخیص داده شد (HTTP ${res.httpCode}، ${res.latencyMs} میلی‌ثانیه). مقدار توکن را بررسی کنید.`;
        } else if (usedSdpWebSession) {
          message =
            res.httpCode === 403
              ? `Signed into ManageEngine ServiceDesk Plus, but this user lacks REST API v3 permissions (HTTP 403, ${res.latencyMs} ms).`
              : `ManageEngine ServiceDesk Plus rejected User Session authentication on API v3 (HTTP ${res.httpCode}, ${res.latencyMs} ms). Verify user permissions/domain or enter the API Token (authtoken) in the field above.`;
          messageFa =
            res.httpCode === 403
              ? `ورود کاربری به ManageEngine ServiceDesk Plus انجام شد اما این کاربر مجوز کافی برای این بخش ندارد (HTTP 403، ${res.latencyMs} میلی‌ثانیه).`
              : `احراز هویت نشست کاربری در API v3 منیج‌انجین رد شد (HTTP ${res.httpCode}، ${res.latencyMs} میلی‌ثانیه). سطح دسترسی کاربر را بررسی کنید یا توکن API (authtoken) را در فیلد توکن وارد نمایید.`;
        } else {
          message =
            res.httpCode === 403
              ? `Authenticated to ManageEngine ServiceDesk Plus, but insufficient permissions (HTTP 403, ${res.latencyMs} ms). Check Technician REST API v3 role permissions.`
              : `ManageEngine ServiceDesk Plus authentication failed (HTTP ${res.httpCode}, ${res.latencyMs} ms). Verify Header Name "${headerName || 'authtoken'}" and your Technician/Integration API Token.`;
          messageFa =
            res.httpCode === 403
              ? `احراز هویت با ManageEngine ServiceDesk Plus انجام شد اما مجوز دسترسی کافی نیست (HTTP 403، ${res.latencyMs} میلی‌ثانیه).`
              : `خطای احراز هویت در ManageEngine ServiceDesk Plus (HTTP ${res.httpCode}، ${res.latencyMs} میلی‌ثانیه). نام هدر «${headerName || 'authtoken'}» و توکن تکنسین/Integration Key را بررسی کنید.`;
        }
        errorDetail = message;
      } else if (provider === 'imagicle' && (res.httpCode === 401 || res.httpCode === 403)) {
        errorCategory = res.httpCode === 403 ? 'forbidden' : 'auth_failed';
        message =
          res.httpCode === 403
            ? `Imagicle credentials accepted, but this user lacks Call Analytics / WebAPI permissions (HTTP 403, ${res.latencyMs} ms). Grant Administrator or Call Analytics WebAPI permissions in Imagicle UCX Suite.`
            : `Imagicle authentication failed (HTTP 401, ${res.latencyMs} ms). Verify Basic Auth username/password (or Bearer/OAuth2 credentials) and IIS authentication settings.`;
        messageFa =
          res.httpCode === 403
            ? `اطلاعات ورود به Imagicle تایید شد اما کاربر مجوز WebAPI یا Call Analytics ندارد (HTTP 403، ${res.latencyMs} میلی‌ثانیه). دسترسی کاربر را در Imagicle UCX Suite بررسی کنید.`
            : `احراز هویت در سرور Imagicle ناموفق بود (HTTP 401، ${res.latencyMs} میلی‌ثانیه). نام کاربری/رمز Basic یا توکن Bearer/OAuth2 را بررسی کنید.`;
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
