import { Router, Request, Response } from 'express';
import { verifyToken } from './auth';
import {
  addPortalAuditLog,
  createExternalApiIntegrationInDb,
  deleteExternalApiIntegrationInDb,
  ExternalApiAuthType,
  ExternalApiProvider,
  findUserById,
  findUserByUsername,
  getEffectivePolicyForUser,
  listExternalApiIntegrationsRawFromDb,
  sanitizeExternalApiForClient,
  updateExternalApiIntegrationInDb,
} from './db';
import {
  buildTargetUrlWithPath,
  testExternalApiConnector,
  validateExternalApiUrl,
} from './externalApiService';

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
    return res.json({ success: true, integrations });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Failed to load external API integrations.',
    });
  }
});

// POST /api/settings/external-apis - Create new external API integration (Secret encrypted AES-256-GCM at rest)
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

    const created = await createExternalApiIntegrationInDb({
      name,
      slug: body.slug ? String(body.slug) : undefined,
      provider: (body.provider || 'custom_rest') as ExternalApiProvider,
      baseUrl: parsedUrl.toString().replace(/\/+$/, ''),
      authType: (body.authType || 'bearer') as ExternalApiAuthType,
      headerName: body.headerName ? String(body.headerName) : undefined,
      username: body.username ? String(body.username) : '',
      secret: body.secret ? String(body.secret) : '',
      verifySsl: body.verifySsl !== undefined ? Boolean(body.verifySsl) : true,
      timeoutMs: body.timeoutMs !== undefined ? Number(body.timeoutMs) : 15000,
      enabled: body.enabled !== false,
      defaultHeaders: Array.isArray(body.defaultHeaders) ? body.defaultHeaders : [],
      healthPath: body.healthPath ? String(body.healthPath).trim() : '',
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

// PUT /api/settings/external-apis/:id - Update external API integration
externalApiRouter.put('/settings/external-apis/:id', async (req: Request, res: Response) => {
  const auth = await requireSuperAdminApiAuth(req);
  if (!auth.ok) {
    return sendAuthFail(res, auth);
  }

  try {
    const id = String(req.params.id || '').trim();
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

    const updated = await updateExternalApiIntegrationInDb(id, {
      ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
      ...(body.slug !== undefined ? { slug: String(body.slug) } : {}),
      ...(body.provider !== undefined ? { provider: body.provider as ExternalApiProvider } : {}),
      ...(normalizedBaseUrl !== undefined ? { baseUrl: normalizedBaseUrl } : {}),
      ...(body.authType !== undefined ? { authType: body.authType as ExternalApiAuthType } : {}),
      ...(body.headerName !== undefined ? { headerName: String(body.headerName) } : {}),
      ...(body.username !== undefined ? { username: String(body.username) } : {}),
      ...(body.secret !== undefined ? { secret: String(body.secret) } : {}),
      ...(body.clearSecret !== undefined ? { clearSecret: Boolean(body.clearSecret) } : {}),
      ...(body.verifySsl !== undefined ? { verifySsl: Boolean(body.verifySsl) } : {}),
      ...(body.timeoutMs !== undefined ? { timeoutMs: Number(body.timeoutMs) } : {}),
      ...(body.enabled !== undefined ? { enabled: Boolean(body.enabled) } : {}),
      ...(body.defaultHeaders !== undefined ? { defaultHeaders: Array.isArray(body.defaultHeaders) ? body.defaultHeaders : [] } : {}),
      ...(body.healthPath !== undefined ? { healthPath: String(body.healthPath).trim() } : {}),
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

    await addPortalAuditLog({
      category: 'settings',
      action: 'external_api_update',
      title: `ویرایش کانکتور API: ${updated.name}`,
      title_en: `Updated External API Connector: ${updated.name}`,
      details: `شناسه: ${updated.slug} | وضعیت: ${updated.enabled ? 'فعال' : 'غیرفعال'}`,
      details_en: `Slug: ${updated.slug} | Enabled: ${updated.enabled}`,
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
        username: body.username ? String(body.username) : '',
        secret: body.secret ? String(body.secret) : undefined,
        clearSecret: Boolean(body.clearSecret),
        verifySsl: body.verifySsl !== undefined ? Boolean(body.verifySsl) : true,
        timeoutMs: body.timeoutMs !== undefined ? Number(body.timeoutMs) : 15000,
        defaultHeaders: Array.isArray(body.defaultHeaders) ? body.defaultHeaders : [],
        healthPath: body.healthPath ? String(body.healthPath) : '',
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
    const result = await testExternalApiConnector({ id });
    return res.json({ success: true, result });
  } catch (err: any) {
    const msg = String(err?.message || 'Failed to test API connector.');
    return res.status(/not found/i.test(msg) ? 404 : 500).json({
      success: false,
      error: msg,
    });
  }
});
