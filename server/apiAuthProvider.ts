import net from 'net';
import {
  ExternalApiAuthType,
  ExternalApiHeaderPair,
  ExternalApiHttpMethod,
} from './db';

export const BLOCKED_HOP_HEADERS = new Set([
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

export interface DecryptedConnectorCredentials {
  username: string;
  secret: string;
  apiToken?: string;
  oauth: {
    clientId: string;
    clientSecret: string;
    tokenUrl: string;
    scope: string;
    accessToken: string;
    refreshToken: string;
  };
}

export interface AuthConfigInput {
  authType: ExternalApiAuthType;
  headerName?: string;
  queryParamName?: string;
  provider?: string;
}

export interface AuthExistingSecretFlags {
  hasSecret?: boolean;
  hasApiToken?: boolean;
  hasClientSecret?: boolean;
  hasAccessToken?: boolean;
  hasRefreshToken?: boolean;
}

export interface AuthValidationResult {
  valid: boolean;
  error?: string;
  errorFa?: string;
}

export interface AuthApplicationResult {
  applied: boolean;
  authType: ExternalApiAuthType;
  redactedQueryParams: string[];
  warnings: string[];
}

export interface AuthenticationProvider {
  readonly type: ExternalApiAuthType;
  validateConfig(params: {
    config: AuthConfigInput;
    credentials: DecryptedConnectorCredentials;
    existingFlags?: AuthExistingSecretFlags;
    requireCredentialsPresent?: boolean;
  }): AuthValidationResult;
  apply(params: {
    config: AuthConfigInput;
    credentials: DecryptedConnectorCredentials;
    url: URL;
    headers: Record<string, string>;
  }): AuthApplicationResult;
}

// ============================================================================
// URL Validation, Sanitization & Secret Redaction Helpers
// ============================================================================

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
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) return trimmed;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return trimmed;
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
    throw new Error('Invalid Base URL format. Example: https://ticket.yourdomain.com');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS protocols are permitted for API integrations.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Do not embed credentials inside the URL. Use the dedicated Authentication fields instead.');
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

  // Query-only relative override (e.g. "?WSDL" or "?op=WsGetGroupQueryByCondition")
  if (rel.startsWith('?')) {
    const baseClean = new URL(baseParsed.toString());
    baseClean.search = rel;
    baseClean.hash = '';
    return validateExternalApiUrl(baseClean.toString());
  }

  const cleanRel = rel.startsWith('/') ? rel : `/${rel}`;
  // Never leave trailing query params (?op=...) or fragments attached before appending a path
  baseParsed.search = '';
  baseParsed.hash = '';

  // If Base URL points to a specific SOAP/service endpoint file (e.g. .../fwbib/WsPublicServices.asmx),
  // strip the service file / overlapping Imagicle root before joining a new endpoint path.
  if (/\.(?:asmx|ashx|svc)$/i.test(baseParsed.pathname)) {
    if (/^\/(?:fwbib|fw|api|WsPublicServices\.asmx)/i.test(cleanRel)) {
      baseParsed.pathname =
        baseParsed.pathname.replace(/\/(?:fwbib\/WsPublicServices\.asmx|fw\/Apps\/.*|WsPublicServices\.asmx)$/i, '') ||
        '/';
    }
    if (/\.(?:asmx|ashx|svc)$/i.test(baseParsed.pathname)) {
      baseParsed.pathname = baseParsed.pathname.replace(/\/[^/]+\.(?:asmx|ashx|svc)$/i, '') || '/';
    }
  }

  // Deduplicate if Base URL already contains /api/v2 or /api/v3 (never mutate stored Base URL)
  if (/^\/api\/v2(?:\/|$)/i.test(cleanRel) && /\/api\/v2(?:\/.*)?$/i.test(baseParsed.pathname)) {
    baseParsed.pathname = baseParsed.pathname.replace(/\/api\/v2(?:\/.*)?$/i, '') || '/';
  }
  if (/^\/api\/v3(?:\/|$)/i.test(cleanRel) && /\/api\/v3(?:\/.*)?$/i.test(baseParsed.pathname)) {
    baseParsed.pathname = baseParsed.pathname.replace(/\/api\/v3(?:\/.*)?$/i, '') || '/';
  }
  const cleanBase = baseParsed.toString().replace(/\/+$/, '');
  return validateExternalApiUrl(`${cleanBase}${cleanRel}`);
}

export function redactUrlParameters(urlObj: URL, paramNames: string[] = []): string {
  const copy = new URL(urlObj.toString());
  for (const qp of paramNames) {
    if (qp && copy.searchParams.has(qp)) {
      copy.searchParams.set(qp, '******');
    }
  }
  // Always redact well-known sensitive query keys
  for (const known of ['access_token', 'apitoken', 'api_key', 'apikey', 'token', 'authtoken', 'client_secret']) {
    if (copy.searchParams.has(known)) {
      copy.searchParams.set(known, '******');
    }
  }
  return copy.toString();
}

export function collectSecretsForScrubbing(creds?: DecryptedConnectorCredentials | null): string[] {
  if (!creds) return [];
  const raw = [
    creds.secret,
    creds.apiToken,
    creds.oauth?.clientSecret,
    creds.oauth?.accessToken,
    creds.oauth?.refreshToken,
  ];
  const out: string[] = [];
  for (const s of raw) {
    const val = String(s || '').trim();
    if (val.length >= 3 && !out.includes(val)) {
      out.push(val);
    }
  }
  if (creds.username && creds.secret) {
    const basicPair = Buffer.from(`${creds.username}:${creds.secret}`, 'utf8').toString('base64');
    if (basicPair.length >= 4 && !out.includes(basicPair)) {
      out.push(basicPair);
    }
  }
  return out;
}

export function redactSecretsFromString(input: string, secrets: string[]): string {
  let text = String(input || '');
  if (!text || secrets.length === 0) return text;
  for (const secret of secrets) {
    if (!secret || secret.length < 3) continue;
    if (text.includes(secret)) {
      text = text.split(secret).join('******');
    }
    try {
      const encoded = encodeURIComponent(secret);
      if (encoded !== secret && encoded.length >= 4 && text.includes(encoded)) {
        text = text.split(encoded).join('******');
      }
    } catch {}
  }
  return text;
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

// ============================================================================
// Pluggable Authentication Providers
// ============================================================================

function deleteCaseInsensitiveHeader(headers: Record<string, string>, headerName: string): void {
  const target = headerName.toLowerCase();
  for (const k of Object.keys(headers)) {
    if (k.toLowerCase() === target) {
      delete headers[k];
    }
  }
}

export class NoAuthProvider implements AuthenticationProvider {
  readonly type = 'none' as const;

  validateConfig(): AuthValidationResult {
    return { valid: true };
  }

  apply(): AuthApplicationResult {
    return {
      applied: false,
      authType: this.type,
      redactedQueryParams: [],
      warnings: [],
    };
  }
}

export class BasicAuthProvider implements AuthenticationProvider {
  readonly type = 'basic' as const;

  validateConfig({
    config,
    credentials,
    existingFlags,
    requireCredentialsPresent = true,
  }: {
    config: AuthConfigInput;
    credentials: DecryptedConnectorCredentials;
    existingFlags?: AuthExistingSecretFlags;
    requireCredentialsPresent?: boolean;
  }): AuthValidationResult {
    const hasUser = Boolean(credentials.username?.trim());
    const hasPass = Boolean(credentials.secret?.length) || Boolean(existingFlags?.hasSecret);
    const hasApiToken = Boolean(credentials.apiToken?.trim()) || Boolean(existingFlags?.hasApiToken);

    if (config.provider === 'manageengine_sdp') {
      if (requireCredentialsPresent && !hasApiToken && (!hasUser || !hasPass)) {
        return {
          valid: false,
          error:
            'For ManageEngine SDP User Login Session, provide either an API Token (authtoken) or Username and Password.',
          errorFa:
            'برای نشست کاربری ManageEngine SDP، وارد کردن توکن API (authtoken) یا نام کاربری و رمز عبور الزامی است.',
        };
      }
      return { valid: true };
    }

    if (requireCredentialsPresent && (!hasUser || !hasPass)) {
      return {
        valid: false,
        error: 'Both Username and Password are required for Basic Authentication.',
        errorFa: 'برای احراز هویت Basic، وارد کردن نام کاربری و رمز عبور الزامی است.',
      };
    }
    return { valid: true };
  }

  apply({
    credentials,
    headers,
  }: {
    config: AuthConfigInput;
    credentials: DecryptedConnectorCredentials;
    url: URL;
    headers: Record<string, string>;
  }): AuthApplicationResult {
    if (!credentials.username && !credentials.secret) {
      return {
        applied: false,
        authType: this.type,
        redactedQueryParams: [],
        warnings: ['Missing Basic Authentication credentials'],
      };
    }
    const encoded = Buffer.from(
      `${credentials.username || ''}:${credentials.secret || ''}`,
      'utf8'
    ).toString('base64');
    deleteCaseInsensitiveHeader(headers, 'Authorization');
    headers['Authorization'] = `Basic ${encoded}`;
    return {
      applied: true,
      authType: this.type,
      redactedQueryParams: [],
      warnings: [],
    };
  }
}

export class ApiKeyHeaderProvider implements AuthenticationProvider {
  readonly type = 'api_key_header' as const;

  validateConfig({
    config,
    credentials,
    existingFlags,
    requireCredentialsPresent = true,
  }: {
    config: AuthConfigInput;
    credentials: DecryptedConnectorCredentials;
    existingFlags?: AuthExistingSecretFlags;
    requireCredentialsPresent?: boolean;
  }): AuthValidationResult {
    const headerName = String(config.headerName || '').trim();
    if (!headerName) {
      return {
        valid: false,
        error: 'HTTP Header Name is required for API Key (Header) authentication (e.g., authtoken or X-API-Key).',
        errorFa: 'نام هدر HTTP برای احراز هویت API Key (Header) الزامی است (مانند authtoken یا X-API-Key).',
      };
    }
    if (!/^[A-Za-z0-9_-]+$/.test(headerName) || BLOCKED_HOP_HEADERS.has(headerName.toLowerCase())) {
      return {
        valid: false,
        error: 'Header Name contains disallowed characters or reserved HTTP hop-by-hop header name.',
        errorFa: 'نام هدر وارد شده نامعتبر یا غیرمجاز است.',
      };
    }
    const hasSecret = Boolean(credentials.secret?.trim()) || Boolean(existingFlags?.hasSecret);
    if (requireCredentialsPresent && !hasSecret) {
      return {
        valid: false,
        error: `API Key Value is required for Header "${headerName}".`,
        errorFa: `مقدار کلید API برای هدر «${headerName}» الزامی است.`,
      };
    }
    return { valid: true };
  }

  apply({
    config,
    credentials,
    headers,
  }: {
    config: AuthConfigInput;
    credentials: DecryptedConnectorCredentials;
    url: URL;
    headers: Record<string, string>;
  }): AuthApplicationResult {
    const rawHeader = String(config.headerName || '').trim();
    const cleanHeader = /^[A-Za-z0-9_-]+$/.test(rawHeader) ? rawHeader : 'X-API-Key';
    if (!credentials.secret) {
      return {
        applied: false,
        authType: this.type,
        redactedQueryParams: [],
        warnings: [`Missing API Key value for header "${cleanHeader}"`],
      };
    }
    deleteCaseInsensitiveHeader(headers, cleanHeader);
    headers[cleanHeader] = credentials.secret;
    return {
      applied: true,
      authType: this.type,
      redactedQueryParams: [],
      warnings: [],
    };
  }
}

export class ApiKeyQueryProvider implements AuthenticationProvider {
  readonly type = 'api_key_query' as const;

  validateConfig({
    config,
    credentials,
    existingFlags,
    requireCredentialsPresent = true,
  }: {
    config: AuthConfigInput;
    credentials: DecryptedConnectorCredentials;
    existingFlags?: AuthExistingSecretFlags;
    requireCredentialsPresent?: boolean;
  }): AuthValidationResult {
    const paramName = String(config.queryParamName || config.headerName || '').trim();
    if (!paramName) {
      return {
        valid: false,
        error: 'Query Parameter Name is required for API Key (Query Parameter) authentication.',
        errorFa: 'نام پارامتر Query برای احراز هویت کلید در پارامتر URL الزامی است.',
      };
    }
    if (!/^[A-Za-z0-9_.-]+$/.test(paramName)) {
      return {
        valid: false,
        error: 'Query Parameter Name may only contain letters, numbers, underscores, dots, or hyphens.',
        errorFa: 'نام پارامتر Query تنها می‌تواند شامل حروف، اعداد، خط تیره، نقطه و زیرخط باشد.',
      };
    }
    const hasSecret = Boolean(credentials.secret?.trim()) || Boolean(existingFlags?.hasSecret);
    if (requireCredentialsPresent && !hasSecret) {
      return {
        valid: false,
        error: `API Key Value is required for query parameter "${paramName}".`,
        errorFa: `مقدار کلید API برای پارامتر «${paramName}» الزامی است.`,
      };
    }
    return { valid: true };
  }

  apply({
    config,
    credentials,
    url,
  }: {
    config: AuthConfigInput;
    credentials: DecryptedConnectorCredentials;
    url: URL;
    headers: Record<string, string>;
  }): AuthApplicationResult {
    const rawParam = String(config.queryParamName || config.headerName || '').trim();
    const cleanParam = /^[A-Za-z0-9_.-]+$/.test(rawParam) ? rawParam : 'access_token';
    if (!credentials.secret) {
      return {
        applied: false,
        authType: this.type,
        redactedQueryParams: [cleanParam],
        warnings: [`Missing API Key value for query parameter "${cleanParam}"`],
      };
    }
    url.searchParams.set(cleanParam, credentials.secret);
    return {
      applied: true,
      authType: this.type,
      redactedQueryParams: [cleanParam],
      warnings: [],
    };
  }
}

export class BearerTokenProvider implements AuthenticationProvider {
  readonly type = 'bearer' as const;

  validateConfig({
    credentials,
    existingFlags,
    requireCredentialsPresent = true,
  }: {
    config: AuthConfigInput;
    credentials: DecryptedConnectorCredentials;
    existingFlags?: AuthExistingSecretFlags;
    requireCredentialsPresent?: boolean;
  }): AuthValidationResult {
    const hasToken = Boolean(credentials.secret?.trim()) || Boolean(existingFlags?.hasSecret);
    if (requireCredentialsPresent && !hasToken) {
      return {
        valid: false,
        error: 'Bearer Token is required for Bearer Token authentication.',
        errorFa: 'وارد کردن مقدار Bearer Token برای این روش احراز هویت الزامی است.',
      };
    }
    return { valid: true };
  }

  apply({
    credentials,
    headers,
  }: {
    config: AuthConfigInput;
    credentials: DecryptedConnectorCredentials;
    url: URL;
    headers: Record<string, string>;
  }): AuthApplicationResult {
    if (!credentials.secret) {
      return {
        applied: false,
        authType: this.type,
        redactedQueryParams: [],
        warnings: ['Missing Bearer Token'],
      };
    }
    deleteCaseInsensitiveHeader(headers, 'Authorization');
    headers['Authorization'] = `Bearer ${credentials.secret}`;
    return {
      applied: true,
      authType: this.type,
      redactedQueryParams: [],
      warnings: [],
    };
  }
}

export class OAuth2AuthProvider implements AuthenticationProvider {
  readonly type = 'oauth2' as const;

  validateConfig({
    credentials,
    existingFlags,
    requireCredentialsPresent = true,
  }: {
    config: AuthConfigInput;
    credentials: DecryptedConnectorCredentials;
    existingFlags?: AuthExistingSecretFlags;
    requireCredentialsPresent?: boolean;
  }): AuthValidationResult {
    const oauth = credentials.oauth;
    if (oauth.tokenUrl) {
      try {
        validateExternalApiUrl(oauth.tokenUrl);
      } catch (err: any) {
        return {
          valid: false,
          error: `Invalid OAuth 2.0 Token URL: ${err?.message || 'invalid URL'}`,
          errorFa: `آدرس Token URL در تنظیمات OAuth 2.0 نامعتبر است: ${err?.message || ''}`,
        };
      }
    }

    const hasAccessToken =
      Boolean(oauth.accessToken?.trim()) || Boolean(existingFlags?.hasAccessToken);
    const hasClientId = Boolean(oauth.clientId?.trim());
    const hasClientSecret =
      Boolean(oauth.clientSecret?.trim()) || Boolean(existingFlags?.hasClientSecret);
    const hasRefreshToken =
      Boolean(oauth.refreshToken?.trim()) || Boolean(existingFlags?.hasRefreshToken);
    const hasTokenFlow = Boolean(oauth.tokenUrl) && hasClientId && (hasClientSecret || hasRefreshToken);

    if (requireCredentialsPresent && !hasAccessToken && !hasTokenFlow) {
      return {
        valid: false,
        error:
          'OAuth 2.0 requires either an Access Token, or Client ID + Client Secret/Refresh Token + Token URL.',
        errorFa:
          'برای احراز هویت OAuth 2.0 وارد کردن Access Token یا تکمیل Client ID + Client Secret/Refresh Token + Token URL الزامی است.',
      };
    }
    return { valid: true };
  }

  apply({
    credentials,
    headers,
  }: {
    config: AuthConfigInput;
    credentials: DecryptedConnectorCredentials;
    url: URL;
    headers: Record<string, string>;
  }): AuthApplicationResult {
    const token = String(credentials.oauth?.accessToken || credentials.secret || '').trim();
    if (!token) {
      return {
        applied: false,
        authType: this.type,
        redactedQueryParams: [],
        warnings: ['No OAuth 2.0 Access Token resolved'],
      };
    }
    deleteCaseInsensitiveHeader(headers, 'Authorization');
    headers['Authorization'] = `Bearer ${token}`;
    return {
      applied: true,
      authType: this.type,
      redactedQueryParams: [],
      warnings: [],
    };
  }
}

// ============================================================================
// Extensible Authentication Provider Registry
// ============================================================================

const AUTH_PROVIDER_REGISTRY = new Map<ExternalApiAuthType, AuthenticationProvider>();

export function registerAuthenticationProvider(provider: AuthenticationProvider): void {
  AUTH_PROVIDER_REGISTRY.set(provider.type, provider);
}

registerAuthenticationProvider(new NoAuthProvider());
registerAuthenticationProvider(new BasicAuthProvider());
registerAuthenticationProvider(new ApiKeyHeaderProvider());
registerAuthenticationProvider(new ApiKeyQueryProvider());
registerAuthenticationProvider(new BearerTokenProvider());
registerAuthenticationProvider(new OAuth2AuthProvider());

export function getAuthenticationProvider(authType: ExternalApiAuthType): AuthenticationProvider {
  return AUTH_PROVIDER_REGISTRY.get(authType) || AUTH_PROVIDER_REGISTRY.get('none')!;
}

// ============================================================================
// ManageEngine ServiceDesk Plus API v3 Metadata & Response/Pagination Helpers
// (Provider helper metadata only - never hardcoded inside generic auth logic)
// ============================================================================

export interface ProviderEndpointPreset {
  id: string;
  labelEn: string;
  labelFa: string;
  path: string;
  defaultMethod: ExternalApiHttpMethod;
}

export const MANAGEENGINE_SDP_ENDPOINTS: ProviderEndpointPreset[] = [
  {
    id: 'requests',
    labelEn: 'Requests',
    labelFa: 'درخواست‌ها (Requests)',
    path: '/api/v3/requests',
    defaultMethod: 'GET',
  },
  {
    id: 'technicians',
    labelEn: 'Technicians',
    labelFa: 'تکنسین‌ها (Technicians)',
    path: '/api/v3/technicians',
    defaultMethod: 'GET',
  },
  {
    id: 'departments',
    labelEn: 'Departments',
    labelFa: 'دپارتمان‌ها (Departments)',
    path: '/api/v3/departments',
    defaultMethod: 'GET',
  },
  {
    id: 'categories',
    labelEn: 'Categories',
    labelFa: 'دسته‌بندی‌ها (Categories)',
    path: '/api/v3/categories',
    defaultMethod: 'GET',
  },
];

export interface ManageEngineParsedResponseMeta {
  detectedError: boolean;
  statusCode?: number;
  isAuthError?: boolean;
  isHtmlLoginPage?: boolean;
  errorDetail?: string;
  summaryEn?: string;
  summaryFa?: string;
  paginationInfo?: {
    rowCount?: number;
    startIndex?: number;
    hasMoreRows?: boolean;
    totalCount?: number;
    returnedItems?: number;
  };
}

export function parseManageEngineResponseMeta(bodyText: string): ManageEngineParsedResponseMeta {
  if (!bodyText) return { detectedError: false };
  const trimmed = bodyText.trim();
  if (/^<(?:!doctype|html|head|body|script)\b/i.test(trimmed)) {
    const looksLikeLogin =
      /j_security_check|j_username|j_password|login\.do|sdp_login|servicedesk\s+plus/i.test(trimmed);
    if (looksLikeLogin) {
      return {
        detectedError: true,
        isAuthError: true,
        isHtmlLoginPage: true,
        errorDetail: 'ServiceDesk Plus redirected to the web login page instead of returning API v3 JSON.',
      };
    }
    return {
      detectedError: true,
      isHtmlLoginPage: true,
      errorDetail: 'ServiceDesk Plus returned an HTML page instead of API v3 JSON.',
    };
  }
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
      const isAuthError =
        statusCode === 4000 ||
        statusCode === 4001 ||
        statusCode === 4012 ||
        /authtoken|technician_key|authentication|unauthoriz|invalid token|احراز هویت|نامعتبر/i.test(
          firstMsg
        );
      return {
        detectedError: true,
        ...(Number.isFinite(statusCode) && statusCode > 0 ? { statusCode } : {}),
        isAuthError,
        errorDetail:
          firstMsg || (statusCode ? `SDP status_code ${statusCode}` : 'ServiceDesk Plus API failed'),
      };
    }

    const listInfo = json.list_info && typeof json.list_info === 'object' ? json.list_info : null;
    const collectionKeys = ['requests', 'technicians', 'departments', 'categories'] as const;
    let collectionLabel = '';
    let returnedItems: number | undefined;
    for (const k of collectionKeys) {
      if (Array.isArray(json[k])) {
        collectionLabel = k.charAt(0).toUpperCase() + k.slice(1);
        returnedItems = json[k].length;
        break;
      }
    }

    const paginationInfo =
      listInfo || returnedItems !== undefined
        ? {
            ...(listInfo?.row_count !== undefined ? { rowCount: Number(listInfo.row_count) } : {}),
            ...(listInfo?.start_index !== undefined ? { startIndex: Number(listInfo.start_index) } : {}),
            ...(listInfo?.has_more_rows !== undefined ? { hasMoreRows: Boolean(listInfo.has_more_rows) } : {}),
            ...(listInfo?.total_count !== undefined ? { totalCount: Number(listInfo.total_count) } : {}),
            ...(returnedItems !== undefined ? { returnedItems } : {}),
          }
        : undefined;

    const parts: string[] = [];
    if (statusText === 'success' || statusCode === 2000) {
      parts.push('API v3 OK');
    }
    if (collectionLabel && returnedItems !== undefined) {
      parts.push(`${collectionLabel}: ${returnedItems}`);
    }
    if (paginationInfo?.totalCount !== undefined) {
      parts.push(`Total: ${paginationInfo.totalCount}`);
    }
    if (paginationInfo?.hasMoreRows !== undefined) {
      parts.push(paginationInfo.hasMoreRows ? 'More pages available' : 'End of list');
    }

    if (parts.length > 0) {
      return {
        detectedError: false,
        summaryEn: parts.join(' • '),
        summaryFa: parts.join(' • '),
        paginationInfo,
      };
    }
    return { detectedError: false, ...(paginationInfo ? { paginationInfo } : {}) };
  } catch {
    return { detectedError: false };
  }
}
