import { Router, Request, Response } from 'express';
import { verifyToken } from './auth';
import {
  addPortalAuditLog,
  createExternalApiIntegrationInDb,
  deleteExternalApiIntegrationInDb,
  ExternalApiAuthType,
  ExternalApiHttpMethod,
  ExternalApiProvider,
  findUserById,
  findUserByUsername,
  getEffectivePolicyForUser,
  getExternalApiIntegrationByIdOrSlugFromDb,
  listExternalApiIntegrationsRawFromDb,
  purgeImagicleConnectorCacheInDb,
  sanitizeExternalApiForClient,
  updateExternalApiIntegrationInDb,
} from './db';
import { invalidateImagicleCache } from './imagicleService';
import {
  MANAGEENGINE_SDP_ENDPOINTS,
  buildTargetUrlWithPath,
  clearConnectorSessionCaches,
  testExternalApiConnector,
  validateExternalApiUrl,
} from './externalApiService';
import { getAuthenticationProvider } from './apiAuthProvider';
import { resolveConnectorCredentialsServerSide, scrubConnectorCredentialsMemory } from './apiRequestBuilder';

export const externalApiRouter = Router();

type SuperAdminAuthResult =
  | {
      ok: true;
      actorName: string;
      actorRole: string;
      clientIp: string;
    }
  | {
      ok: false;
      statusCode: number;
      error: string;
      errorFa: string;
    };

function sendAuthFail(res: Response, auth: SuperAdminAuthResult) {
  if (!auth.ok) {
    const fail = auth as { ok: false; statusCode: number; error: string; errorFa: string };
    return res.status(fail.statusCode).json({ success: false, error: fail.error, errorFa: fail.errorFa });
  }
  return res.status(403).json({ success: false, error: 'Forbidden' });
}

async function requireSuperAdminApiAuth(
  req: Request
): Promise<SuperAdminAuthResult> {
  const rawIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket.remoteAddress ||
    '127.0.0.1';
  const clientIp = rawIp.replace(/^::ffff:/, '') || '127.0.0.1';

  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Authentication required to manage External API settings.',
      errorFa: 'برای دسترسی به تنظیمات API احراز هویت الزامی است.',
    };
  }

  const payload = verifyToken(token);
  if (!payload) {
    return {
      ok: false,
      statusCode: 401,
      error: 'Invalid or expired authentication session.',
      errorFa: 'نشست کاربری نامعتبر یا منقضی شده است.',
    };
  }

  const userRecord =
    (await findUserById(payload.userId)) || (await findUserByUsername(payload.username));
  if (userRecord && userRecord.status === 'disabled') {
    return {
      ok: false,
      statusCode: 403,
      error: 'User account is disabled.',
      errorFa: 'حساب کاربری غیرفعال است.',
    };
  }

  const effectivePolicy = await getEffectivePolicyForUser(userRecord || payload);
  const cleanUsername = String(userRecord?.username || payload.username || '').toLowerCase();
  const cleanRole = String(userRecord?.role || payload.role || '').toLowerCase();
  const simulatedHeader = String(req.headers['x-simulated-role'] || '');

  const isSuper =
    (cleanUsername === 'admin' ||
      cleanRole.includes('super admin') ||
      cleanRole.includes('administrator') ||
      effectivePolicy?.id === 'policy-super-admin') &&
    (!simulatedHeader || simulatedHeader === 'actual-user');

  if (!isSuper) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Forbidden: Only Super Administrator can view or modify External API integrations.',
      errorFa: 'عدم دسترسی: مدیریت تنظیمات API منحصراً در اختیار مدیر ارشد (Super Admin) است.',
    };
  }

  return {
    ok: true,
    actorName: String(userRecord?.username || payload.username || 'admin'),
    actorRole: String(userRecord?.role || payload.role || 'Super Administrator'),
    clientIp,
  };
}

// GET /api/settings/external-apis - List all configured external API connectors (Secrets NEVER returned)
externalApiRouter.get('/settings/external-apis', async (req: Request, res: Response) => {
  const auth = await requireSuperAdminApiAuth(req);
  if (!auth.ok) {
    return sendAuthFail(res, auth);
  }
  try {
    const rawList = await listExternalApiIntegrationsRawFromDb();
    const integrations = rawList.map(sanitizeExternalApiForClient);
    return res.json({
      success: true,
      integrations,
      presets: {
        manageengine_sdp: MANAGEENGINE_SDP_ENDPOINTS,
      },
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to load external API integrations.',
    });
  }
});

// POST /api/settings/external-apis - Create new external API integration (Secrets encrypted AES-256-GCM at rest)
externalApiRouter.post('/settings/external-apis', async (req: Request, res: Response) => {
  const auth = await requireSuperAdminApiAuth(req);
  if (!auth.ok) {
    return sendAuthFail(res, auth);
  }

  try {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) {
      return res.status(400).json({
        success: false,
        error: 'API connector name is required.',
        errorFa: 'نام وب‌سرویس (API) الزامی است.',
      });
    }

    const parsedUrl = validateExternalApiUrl(String(body.baseUrl || ''));
    if (body.healthPath) {
      buildTargetUrlWithPath(parsedUrl.toString(), String(body.healthPath));
    }

    const authType = (body.authType || 'bearer') as ExternalApiAuthType;
    const provider = (body.provider || 'custom_rest') as ExternalApiProvider;
    const queryParamName =
      body.queryParamName !== undefined
        ? String(body.queryParamName).trim()
        : authType === 'api_key_query' && body.headerName
        ? String(body.headerName).trim()
        : 'access_token';
    const headerName =
      body.headerName !== undefined
        ? String(body.headerName).trim()
        : authType === 'api_key_header'
        ? provider === 'manageengine_sdp'
          ? 'authtoken'
          : 'X-API-Key'
        : 'Authorization';

    const resolvedCreds = resolveConnectorCredentialsServerSide(null, {
      username: body.username ? String(body.username) : '',
      secret: body.secret ? String(body.secret) : '',
      apiToken: body.apiToken ? String(body.apiToken) : '',
      oauthConfig: body.oauthConfig,
    });
    try {
      const authProvider = getAuthenticationProvider(authType);
      const authValidation = authProvider.validateConfig({
        config: { authType, headerName, queryParamName, provider },
        credentials: resolvedCreds.credentials,
        requireCredentialsPresent: true,
      });
      if (!authValidation.valid) {
        return res.status(400).json({
          success: false,
          error: authValidation.error || 'Invalid authentication configuration.',
          errorFa: authValidation.errorFa || 'تنظیمات احراز هویت نامعتبر یا ناقص است.',
        });
      }
    } finally {
      scrubConnectorCredentialsMemory(resolvedCreds.credentials);
    }

    const created = await createExternalApiIntegrationInDb({
      name,
      slug: body.slug ? String(body.slug) : undefined,
      provider,
      baseUrl: parsedUrl.toString().replace(/\/+$/, ''),
      authType,
      headerName,
      queryParamName,
      username: body.username ? String(body.username) : '',
      loginDomain: body.loginDomain ? String(body.loginDomain) : '',
      secret: body.secret ? String(body.secret) : '',
      apiToken: body.apiToken ? String(body.apiToken) : '',
      oauthConfig: body.oauthConfig,
      verifySsl: body.verifySsl !== undefined ? Boolean(body.verifySsl) : true,
      timeoutMs: body.timeoutMs !== undefined ? Number(body.timeoutMs) : 15000,
      enabled: body.enabled !== false,
      defaultHeaders: Array.isArray(body.defaultHeaders) ? body.defaultHeaders : [],
      healthPath: body.healthPath ? String(body.healthPath).trim() : '',
      healthMethod: (body.healthMethod || 'GET') as ExternalApiHttpMethod,
      tags: Array.isArray(body.tags) ? body.tags : [],
      description: body.description ? String(body.description) : '',
      actorName: auth.actorName,
    });

    await addPortalAuditLog({
      category: 'settings',
      action: 'external_api_create',
      title: `ایجاد کانکتور API جدید: ${created.name} (${created.provider})`,
      title_en: `Created External API Connector: ${created.name} (${created.provider})`,
      details: `شناسه: ${created.slug} | نشانی: ${created.baseUrl} | نوع احراز هویت: ${created.authType}`,
      details_en: `Slug: ${created.slug} | Base URL: ${created.baseUrl} | Auth: ${created.authType}`,
      userName: auth.actorName,
      userRole: auth.actorRole,
      status: 'success',
      severity: 'info',
      clientIp: auth.clientIp,
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      integration: sanitizeExternalApiForClient(created),
    });
  } catch (err: any) {
    const msg = String(err?.message || 'Failed to create API integration.');
    return res.status(/required|invalid|prohibited|already exists|permitted/i.test(msg) ? 400 : 500).json({
      success: false,
      error: msg,
      errorFa: msg,
    });
  }
});

// PUT /api/settings/external-apis/:id - Update external API integration (Partial updates preserve secrets!)
externalApiRouter.put('/settings/external-apis/:id', async (req: Request, res: Response) => {
  const auth = await requireSuperAdminApiAuth(req);
  if (!auth.ok) {
    return sendAuthFail(res, auth);
  }

  try {
    const id = String(req.params.id || '').trim();
    const existing = await getExternalApiIntegrationByIdOrSlugFromDb(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        error: 'External API connector not found.',
        errorFa: 'کانکتور API مورد نظر یافت نشد.',
      });
    }

    const body = req.body || {};
    if (body.name !== undefined && !String(body.name || '').trim()) {
      return res.status(400).json({
        success: false,
        error: 'API connector name cannot be empty.',
        errorFa: 'نام وب‌سرویس (API) نمی‌تواند خالی باشد.',
      });
    }

    let normalizedBaseUrl: string | undefined;
    if (body.baseUrl !== undefined) {
      const parsed = validateExternalApiUrl(String(body.baseUrl));
      normalizedBaseUrl = parsed.toString().replace(/\/+$/, '');
      if (body.healthPath) {
        buildTargetUrlWithPath(normalizedBaseUrl, String(body.healthPath));
      }
    } else if (body.healthPath) {
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(String(body.healthPath)) || String(body.healthPath).startsWith('//')) {
        return res.status(400).json({
          success: false,
          error: 'Health path must be a relative path starting with /.',
          errorFa: 'مسیر بررسی سلامت باید یک مسیر نسبی با شروع / باشد.',
        });
      }
    }

    const effectiveAuthType = (body.authType ?? existing.authType) as ExternalApiAuthType;
    const effectiveHeaderName =
      body.headerName !== undefined ? String(body.headerName).trim() : existing.headerName;
    const effectiveQueryParam =
      body.queryParamName !== undefined
        ? String(body.queryParamName).trim()
        : effectiveAuthType === 'api_key_query' && body.headerName !== undefined
        ? String(body.headerName).trim()
        : existing.queryParamName;

    const effectiveProvider = (body.provider ?? existing.provider) as ExternalApiProvider;

    // Validate full effective auth state only when user modifies auth config / credentials or switches authType
    const isModifyingAuth =
      body.provider !== undefined ||
      body.authType !== undefined ||
      body.headerName !== undefined ||
      body.queryParamName !== undefined ||
      body.username !== undefined ||
      body.secret !== undefined ||
      body.clearSecret !== undefined ||
      body.apiToken !== undefined ||
      body.clearApiToken !== undefined ||
      body.oauthConfig !== undefined;

    if (isModifyingAuth) {
      const resolvedCreds = resolveConnectorCredentialsServerSide(existing, {
        username: body.username !== undefined ? String(body.username) : undefined,
        secret: body.secret !== undefined ? String(body.secret) : undefined,
        clearSecret: Boolean(body.clearSecret),
        apiToken: body.apiToken !== undefined ? String(body.apiToken) : undefined,
        clearApiToken: Boolean(body.clearApiToken),
        oauthConfig: body.oauthConfig,
      });
      try {
        const authProvider = getAuthenticationProvider(effectiveAuthType);
        const authValidation = authProvider.validateConfig({
          config: {
            authType: effectiveAuthType,
            headerName: effectiveHeaderName,
            queryParamName: effectiveQueryParam,
            provider: effectiveProvider,
          },
          credentials: resolvedCreds.credentials,
          existingFlags: resolvedCreds.existingFlags,
          requireCredentialsPresent: true,
        });
        if (!authValidation.valid) {
          return res.status(400).json({
            success: false,
            error: authValidation.error || 'Invalid authentication configuration.',
            errorFa: authValidation.errorFa || 'تنظیمات احراز هویت نامعتبر یا ناقص است.',
          });
        }
      } finally {
        scrubConnectorCredentialsMemory(resolvedCreds.credentials);
      }
    }

    const updated = await updateExternalApiIntegrationInDb(id, {
      ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
      ...(body.slug !== undefined ? { slug: String(body.slug) } : {}),
      ...(body.provider !== undefined ? { provider: body.provider as ExternalApiProvider } : {}),
      ...(normalizedBaseUrl !== undefined ? { baseUrl: normalizedBaseUrl } : {}),
      ...(body.authType !== undefined ? { authType: body.authType as ExternalApiAuthType } : {}),
      ...(body.headerName !== undefined ? { headerName: String(body.headerName) } : {}),
      ...(body.queryParamName !== undefined ? { queryParamName: String(body.queryParamName) } : {}),
      ...(body.username !== undefined ? { username: String(body.username) } : {}),
      ...(body.loginDomain !== undefined ? { loginDomain: String(body.loginDomain) } : {}),
      ...(body.secret !== undefined ? { secret: String(body.secret) } : {}),
      ...(body.clearSecret !== undefined ? { clearSecret: Boolean(body.clearSecret) } : {}),
      ...(body.apiToken !== undefined ? { apiToken: String(body.apiToken) } : {}),
      ...(body.clearApiToken !== undefined ? { clearApiToken: Boolean(body.clearApiToken) } : {}),
      ...(body.oauthConfig !== undefined ? { oauthConfig: body.oauthConfig } : {}),
      ...(body.verifySsl !== undefined ? { verifySsl: Boolean(body.verifySsl) } : {}),
      ...(body.timeoutMs !== undefined ? { timeoutMs: Number(body.timeoutMs) } : {}),
      ...(body.enabled !== undefined ? { enabled: Boolean(body.enabled) } : {}),
      ...(body.defaultHeaders !== undefined ? { defaultHeaders: Array.isArray(body.defaultHeaders) ? body.defaultHeaders : [] } : {}),
      ...(body.healthPath !== undefined ? { healthPath: String(body.healthPath).trim() } : {}),
      ...(body.healthMethod !== undefined ? { healthMethod: String(body.healthMethod).toUpperCase() as ExternalApiHttpMethod } : {}),
      ...(body.tags !== undefined ? { tags: Array.isArray(body.tags) ? body.tags : [] } : {}),
      ...(body.description !== undefined ? { description: String(body.description) } : {}),
      actorName: auth.actorName,
    });

    if (!updated) {
      return res.status(404).json({
        success: false,
        error: 'External API connector not found.',
        errorFa: 'کانکتور API مورد نظر یافت نشد.',
      });
    }

    clearConnectorSessionCaches(updated.id);
    invalidateImagicleCache(updated.id);

    await addPortalAuditLog({
      category: 'settings',
      action: 'external_api_update',
      title: `ویرایش کانکتور API: ${updated.name}`,
      title_en: `Updated External API Connector: ${updated.name}`,
      details: `شناسه: ${updated.slug} | احراز هویت: ${updated.authType} | وضعیت: ${updated.enabled ? 'فعال' : 'غیرفعال'}`,
      details_en: `Slug: ${updated.slug} | Auth: ${updated.authType} | Enabled: ${updated.enabled}`,
      userName: auth.actorName,
      userRole: auth.actorRole,
      status: 'success',
      severity: 'info',
      clientIp: auth.clientIp,
    }).catch(() => {});

    return res.json({
      success: true,
      integration: sanitizeExternalApiForClient(updated),
    });
  } catch (err: any) {
    const msg = String(err?.message || 'Failed to update API integration.');
    return res.status(/required|invalid|prohibited|already exists|permitted/i.test(msg) ? 400 : 500).json({
      success: false,
      error: msg,
      errorFa: msg,
    });
  }
});

// DELETE /api/settings/external-apis/:id - Delete external API integration
externalApiRouter.delete('/settings/external-apis/:id', async (req: Request, res: Response) => {
  const auth = await requireSuperAdminApiAuth(req);
  if (!auth.ok) {
    return sendAuthFail(res, auth);
  }
  try {
    const id = String(req.params.id || '').trim();
    const deleted = await deleteExternalApiIntegrationInDb(id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: 'External API connector not found.',
        errorFa: 'کانکتور API مورد نظر یافت نشد.',
      });
    }
    clearConnectorSessionCaches(id);
    invalidateImagicleCache(id);
    await purgeImagicleConnectorCacheInDb(id).catch(() => {});

    await addPortalAuditLog({
      category: 'settings',
      action: 'external_api_delete',
      title: `حذف کانکتور API (${id})`,
      title_en: `Deleted External API Connector (${id})`,
      userName: auth.actorName,
      userRole: auth.actorRole,
      status: 'success',
      severity: 'warning',
      clientIp: auth.clientIp,
    }).catch(() => {});

    return res.json({ success: true, deletedId: id });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to delete API integration.',
    });
  }
});

// POST /api/settings/external-apis/test-draft - Test unsaved form settings cleanly before saving
externalApiRouter.post('/settings/external-apis/test-draft', async (req: Request, res: Response) => {
  const auth = await requireSuperAdminApiAuth(req);
  if (!auth.ok) {
    return sendAuthFail(res, auth);
  }
  try {
    const body = req.body || {};
    const result = await testExternalApiConnector({
      id: body.id ? String(body.id) : undefined,
      draft: {
        provider: body.provider ? (String(body.provider) as ExternalApiProvider) : undefined,
        baseUrl: String(body.baseUrl || ''),
        authType: (body.authType || 'bearer') as ExternalApiAuthType,
        headerName: body.headerName ? String(body.headerName) : undefined,
        queryParamName: body.queryParamName ? String(body.queryParamName) : undefined,
        username: body.username ? String(body.username) : '',
        loginDomain: body.loginDomain !== undefined ? String(body.loginDomain) : undefined,
        secret: body.secret ? String(body.secret) : undefined,
        clearSecret: Boolean(body.clearSecret),
        apiToken: body.apiToken ? String(body.apiToken) : undefined,
        clearApiToken: Boolean(body.clearApiToken),
        oauthConfig: body.oauthConfig,
        verifySsl: body.verifySsl !== undefined ? Boolean(body.verifySsl) : true,
        timeoutMs: body.timeoutMs !== undefined ? Number(body.timeoutMs) : 15000,
        defaultHeaders: Array.isArray(body.defaultHeaders) ? body.defaultHeaders : [],
        healthPath: body.healthPath ? String(body.healthPath) : '',
        healthMethod: body.healthMethod
          ? (String(body.healthMethod).toUpperCase() as ExternalApiHttpMethod)
          : 'GET',
      },
    });
    return res.json({ success: true, result });
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err?.message || 'Failed to test API connection.',
    });
  }
});

// POST /api/settings/external-apis/:id/test - Test connectivity against a saved external API connector
externalApiRouter.post('/settings/external-apis/:id/test', async (req: Request, res: Response) => {
  const auth = await requireSuperAdminApiAuth(req);
  if (!auth.ok) {
    return sendAuthFail(res, auth);
  }
  try {
    const id = String(req.params.id || '').trim();
    const body = req.body || {};
    const result = await testExternalApiConnector({
      id,
      ...(body.healthPath ? { overrideHealthPath: String(body.healthPath) } : {}),
      ...(body.healthMethod ? { overrideHttpMethod: String(body.healthMethod).toUpperCase() as ExternalApiHttpMethod } : {}),
    });
    return res.json({ success: true, result });
  } catch (err: any) {
    const msg = String(err?.message || 'Failed to test API connector.');
    return res.status(/not found/i.test(msg) ? 404 : 500).json({
      success: false,
      error: msg,
    });
  }
});
