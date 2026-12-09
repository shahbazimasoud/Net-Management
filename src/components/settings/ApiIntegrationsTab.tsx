import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Webhook,
  Plus,
  Search,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Clock,
  Pencil,
  Trash2,
  Play,
  Lock,
  Unlock,
  KeyRound,
  Copy,
  Check,
  X,
  Minus,
  Maximize2,
  Minimize2,
  Flame,
  Server,
  Router,
  Activity,
  Sliders,
  Globe,
  Eye,
  EyeOff,
  Loader2,
  Power,
  Ticket,
  PhoneCall,
} from 'lucide-react';
import {
  ExternalApiAuthType,
  ExternalApiErrorCategory,
  ExternalApiHeaderPair,
  ExternalApiHttpMethod,
  ExternalApiIntegration,
  ExternalApiIntegrationPayload,
  ExternalApiProvider,
  ExternalApiTestResult,
} from '../../types';
import {
  createExternalApiApi,
  deleteExternalApiApi,
  fetchExternalApisApi,
  testExternalApiApi,
  testExternalApiDraftApi,
  updateExternalApiApi,
} from '../../services/api';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';

export interface ApiIntegrationsTabProps {
  isLightMode?: boolean;
  isEn: boolean;
}

interface ProviderPresetMeta {
  id: ExternalApiProvider;
  labelEn: string;
  labelFa: string;
  defaultAuthType: ExternalApiAuthType;
  defaultHeaderName: string;
  defaultQueryParamName: string;
  defaultHealthPath: string;
  defaultHttpMethod: ExternalApiHttpMethod;
  defaultHeaders: ExternalApiHeaderPair[];
  placeholderUrl: string;
  badgeColor: string;
}

const MANAGEENGINE_SDP_ACCEPT_HEADER = 'application/vnd.manageengine.sdp.v3+json';

const MANAGEENGINE_SDP_ENDPOINT_PRESETS: Array<{
  id: string;
  path: string;
  labelEn: string;
  labelFa: string;
  method: ExternalApiHttpMethod;
}> = [
  { id: 'requests', path: '/api/v3/requests', labelEn: 'Requests', labelFa: 'درخواست‌ها (Requests)', method: 'GET' },
  { id: 'technicians', path: '/api/v3/technicians', labelEn: 'Technicians', labelFa: 'تکنسین‌ها (Technicians)', method: 'GET' },
  { id: 'departments', path: '/api/v3/departments', labelEn: 'Departments', labelFa: 'دپارتمان‌ها (Departments)', method: 'GET' },
  { id: 'categories', path: '/api/v3/categories', labelEn: 'Categories', labelFa: 'دسته‌بندی‌ها (Categories)', method: 'GET' },
];

const PROVIDER_PRESETS: ProviderPresetMeta[] = [
  {
    id: 'fortigate',
    labelEn: 'FortiGate (FortiOS 6.x & 7.x REST)',
    labelFa: 'فایروال فورتی‌گیت (FortiOS 6.x و 7.x)',
    defaultAuthType: 'bearer',
    defaultHeaderName: 'Authorization',
    defaultQueryParamName: 'access_token',
    defaultHealthPath: '/api/v2/monitor/system/status',
    defaultHttpMethod: 'GET',
    defaultHeaders: [{ key: 'Accept', value: 'application/json' }],
    placeholderUrl: 'https://192.168.1.99:8443',
    badgeColor: 'rose',
  },
  {
    id: 'fortimanager',
    labelEn: 'FortiManager (JSON-RPC)',
    labelFa: 'فورتی‌منیجر (FortiManager)',
    defaultAuthType: 'bearer',
    defaultHeaderName: 'Authorization',
    defaultQueryParamName: 'access_token',
    defaultHealthPath: '/jsonrpc',
    defaultHttpMethod: 'POST',
    defaultHeaders: [{ key: 'Accept', value: 'application/json' }],
    placeholderUrl: 'https://192.168.1.98',
    badgeColor: 'orange',
  },
  {
    id: 'mikrotik_rest',
    labelEn: 'MikroTik RouterOS v7 REST',
    labelFa: 'میکروتیک REST API',
    defaultAuthType: 'basic',
    defaultHeaderName: 'Authorization',
    defaultQueryParamName: 'access_token',
    defaultHealthPath: '/rest/system/resource',
    defaultHttpMethod: 'GET',
    defaultHeaders: [{ key: 'Accept', value: 'application/json' }],
    placeholderUrl: 'https://10.0.0.1',
    badgeColor: 'sky',
  },
  {
    id: 'zabbix',
    labelEn: 'Zabbix API',
    labelFa: 'مانیتورینگ Zabbix',
    defaultAuthType: 'bearer',
    defaultHeaderName: 'Authorization',
    defaultQueryParamName: 'access_token',
    defaultHealthPath: '/api_jsonrpc.php',
    defaultHttpMethod: 'POST',
    defaultHeaders: [{ key: 'Accept', value: 'application/json' }],
    placeholderUrl: 'https://zabbix.company.local',
    badgeColor: 'red',
  },
  {
    id: 'prtg',
    labelEn: 'PRTG Network Monitor',
    labelFa: 'مانیتورینگ PRTG',
    defaultAuthType: 'api_key_query',
    defaultHeaderName: 'apitoken',
    defaultQueryParamName: 'apitoken',
    defaultHealthPath: '/api/table.json?content=sensors&count=1',
    defaultHttpMethod: 'GET',
    defaultHeaders: [{ key: 'Accept', value: 'application/json' }],
    placeholderUrl: 'https://prtg.company.local',
    badgeColor: 'indigo',
  },
  {
    id: 'vmware_vcenter',
    labelEn: 'VMware vCenter / ESXi',
    labelFa: 'مجازی‌ساز VMware vCenter',
    defaultAuthType: 'api_key_header',
    defaultHeaderName: 'vmware-api-session-id',
    defaultQueryParamName: 'access_token',
    defaultHealthPath: '/api/appliance/health/system',
    defaultHttpMethod: 'GET',
    defaultHeaders: [{ key: 'Accept', value: 'application/json' }],
    placeholderUrl: 'https://vcenter.company.local',
    badgeColor: 'cyan',
  },
  {
    id: 'manageengine_sdp',
    labelEn: 'ManageEngine ServiceDesk Plus (REST API v3)',
    labelFa: 'تیکتینگ ManageEngine ServiceDesk Plus (API v3)',
    defaultAuthType: 'api_key_header',
    defaultHeaderName: 'authtoken',
    defaultQueryParamName: 'authtoken',
    defaultHealthPath: '/api/v3/requests',
    defaultHttpMethod: 'GET',
    defaultHeaders: [{ key: 'Accept', value: MANAGEENGINE_SDP_ACCEPT_HEADER }],
    placeholderUrl: 'https://ticket.yourdomain.com',
    badgeColor: 'teal',
  },
  {
    id: 'jira_itsm',
    labelEn: 'Jira / HelpDesk ITSM',
    labelFa: 'سیستم تیکتینگ Jira / ITSM',
    defaultAuthType: 'bearer',
    defaultHeaderName: 'Authorization',
    defaultQueryParamName: 'access_token',
    defaultHealthPath: '/rest/api/2/serverInfo',
    defaultHttpMethod: 'GET',
    defaultHeaders: [{ key: 'Accept', value: 'application/json' }],
    placeholderUrl: 'https://jira.company.local',
    badgeColor: 'blue',
  },
  {
    id: 'imagicle',
    labelEn: 'Imagicle UCX Suite / Call Analytics (rel. 2025.6.2 & All Versions)',
    labelFa: 'تلفن‌گو و گزارش تماس Imagicle (نسخه 2025.6.2 و همه نسخه‌ها)',
    defaultAuthType: 'basic',
    defaultHeaderName: 'Authorization',
    defaultQueryParamName: 'access_token',
    defaultHealthPath: '/fw/Apps/ApplicationSuite/WebAPI/UsersManagement/Users',
    defaultHttpMethod: 'GET',
    defaultHeaders: [{ key: 'Accept', value: 'application/json' }],
    placeholderUrl: 'https://imagicle.company.local',
    badgeColor: 'sky',
  },
  {
    id: 'custom_rest',
    labelEn: 'Custom REST / HTTPS API',
    labelFa: 'سرویس REST / HTTPS سفارشی',
    defaultAuthType: 'bearer',
    defaultHeaderName: 'Authorization',
    defaultQueryParamName: 'access_token',
    defaultHealthPath: '/',
    defaultHttpMethod: 'GET',
    defaultHeaders: [{ key: 'Accept', value: 'application/json' }],
    placeholderUrl: 'https://api.internal.local',
    badgeColor: 'slate',
  },
];

function getProviderMeta(provider: ExternalApiProvider): ProviderPresetMeta {
  return PROVIDER_PRESETS.find((p) => p.id === provider) || PROVIDER_PRESETS[PROVIDER_PRESETS.length - 1];
}

function renderProviderIcon(provider: ExternalApiProvider, className = 'w-4 h-4') {
  switch (provider) {
    case 'fortigate':
    case 'fortimanager':
      return <Flame className={className} />;
    case 'mikrotik_rest':
      return <Router className={className} />;
    case 'zabbix':
    case 'prtg':
      return <Activity className={className} />;
    case 'vmware_vcenter':
      return <Server className={className} />;
    case 'manageengine_sdp':
      return <Ticket className={className} />;
    case 'jira_itsm':
      return <Sliders className={className} />;
    case 'imagicle':
      return <PhoneCall className={className} />;
    default:
      return <Globe className={className} />;
  }
}

function getAuthLabel(
  authType: ExternalApiAuthType,
  isEn: boolean,
  provider?: ExternalApiProvider
): string {
  switch (authType) {
    case 'none':
      return isEn ? 'No Authentication' : 'بدون احراز هویت (No Auth)';
    case 'basic':
      if (provider === 'manageengine_sdp') {
        return isEn
          ? 'SDP User Login Session (User/Pass or API Token)'
          : 'نشست کاربری SDP (نام کاربری/رمز یا توکن API)';
      }
      return isEn ? 'Basic Authentication' : 'احراز هویت Basic';
    case 'api_key_header':
      return isEn ? 'API Key (Header)' : 'کلید API در هدر (Header)';
    case 'api_key_query':
      return isEn ? 'API Key (Query Parameter)' : 'کلید API در پارامتر URL (Query)';
    case 'bearer':
      return isEn ? 'Bearer Token' : 'توکن Bearer';
    case 'oauth2':
      return isEn ? 'OAuth 2.0' : 'احراز هویت OAuth 2.0';
    default:
      return authType;
  }
}

function getErrorCategoryLabel(cat: ExternalApiErrorCategory | undefined, httpCode: number | null, isEn: boolean): string {
  if (!cat || cat === 'none') return '';
  switch (cat) {
    case 'auth_failed':
      return isEn ? 'Authentication Failed (401)' : 'خطای احراز هویت (401)';
    case 'forbidden':
      return isEn ? 'Insufficient Permissions (403)' : 'عدم دسترسی مجاز (403)';
    case 'not_found':
      return isEn ? 'Endpoint Not Found (404)' : 'اندپوینت یافت نشد (404)';
    case 'timeout':
      return isEn ? 'Request Timeout (408 / Network)' : 'اتمام مهلت پاسخگویی (Timeout)';
    case 'rate_limited':
      return isEn ? 'Rate Limit Exceeded (429)' : 'سقف مجاز درخواست (429)';
    case 'server_error':
      return isEn ? `Remote Server Error (${httpCode || '5xx'})` : `خطای سرور مقصد (${httpCode || '5xx'})`;
    case 'ssl_error':
      return isEn ? 'SSL/TLS Certificate Validation Failure' : 'خطای اعتبارسنجی گواهی SSL/TLS';
    case 'missing_credentials':
      return isEn ? 'Missing Credentials' : 'نقص اطلاعات احراز هویت';
    case 'connection_refused':
      return isEn ? 'Connection Refused' : 'رد اتصال توسط سرور';
    case 'dns_error':
      return isEn ? 'DNS Resolution Failed' : 'خطای ترجمه DNS';
    case 'invalid_url':
      return isEn ? 'Invalid URL' : 'نشانی نامعتبر';
    default:
      return isEn ? 'Connection / API Error' : 'خطای ارتباطی یا API';
  }
}

interface FormDraftState {
  id?: string;
  name: string;
  slug: string;
  provider: ExternalApiProvider;
  baseUrl: string;
  authType: ExternalApiAuthType;
  headerName: string;
  queryParamName: string;
  username: string;
  loginDomain: string;
  secret: string;
  hasExistingSecret: boolean;
  clearSecret: boolean;
  apiToken: string;
  hasExistingApiToken: boolean;
  clearApiToken: boolean;
  oauthClientId: string;
  oauthTokenUrl: string;
  oauthScope: string;
  oauthClientSecret: string;
  hasExistingOauthClientSecret: boolean;
  clearOauthClientSecret: boolean;
  oauthAccessToken: string;
  hasExistingOauthAccessToken: boolean;
  clearOauthAccessToken: boolean;
  oauthRefreshToken: string;
  hasExistingOauthRefreshToken: boolean;
  clearOauthRefreshToken: boolean;
  verifySsl: boolean;
  timeoutMs: number;
  enabled: boolean;
  healthPath: string;
  healthMethod: ExternalApiHttpMethod;
  defaultHeaders: ExternalApiHeaderPair[];
  tagsText: string;
  description: string;
}

function createEmptyDraft(provider: ExternalApiProvider = 'fortigate'): FormDraftState {
  const preset = getProviderMeta(provider);
  return {
    name: '',
    slug: '',
    provider,
    baseUrl: '',
    authType: preset.defaultAuthType,
    headerName: preset.defaultHeaderName,
    queryParamName: preset.defaultQueryParamName,
    username: '',
    loginDomain: '',
    secret: '',
    hasExistingSecret: false,
    clearSecret: false,
    apiToken: '',
    hasExistingApiToken: false,
    clearApiToken: false,
    oauthClientId: '',
    oauthTokenUrl: '',
    oauthScope: '',
    oauthClientSecret: '',
    hasExistingOauthClientSecret: false,
    clearOauthClientSecret: false,
    oauthAccessToken: '',
    hasExistingOauthAccessToken: false,
    clearOauthAccessToken: false,
    oauthRefreshToken: '',
    hasExistingOauthRefreshToken: false,
    clearOauthRefreshToken: false,
    verifySsl:
      provider === 'fortigate' ||
      provider === 'fortimanager' ||
      provider === 'vmware_vcenter' ||
      provider === 'imagicle'
        ? false
        : true,
    timeoutMs: 15000,
    enabled: true,
    healthPath: preset.defaultHealthPath,
    healthMethod: preset.defaultHttpMethod,
    defaultHeaders: preset.defaultHeaders.map((h) => ({ ...h })),
    tagsText: '',
    description: '',
  };
}

function formatIsoTime(iso: string | null | undefined, isEn: boolean): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export const ApiIntegrationsTab: React.FC<ApiIntegrationsTabProps> = ({
  isLightMode = false,
  isEn,
}) => {
  const [items, setItems] = useState<ExternalApiIntegration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [search, setSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState<'all' | ExternalApiProvider>('all');
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Modal state (Supports Minimize preserving state, Maximize, Close)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isModalMinimized, setIsModalMinimized] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [draft, setDraft] = useState<FormDraftState>(() => createEmptyDraft('fortigate'));
  const [showSecretInput, setShowSecretInput] = useState(false);
  const [showApiTokenInput, setShowApiTokenInput] = useState(false);
  const [showOauthClientSecret, setShowOauthClientSecret] = useState(false);
  const [showOauthAccessToken, setShowOauthAccessToken] = useState(false);
  const [showOauthRefreshToken, setShowOauthRefreshToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [testingDraft, setTestingDraft] = useState(false);
  const [draftTestResult, setDraftTestResult] = useState<ExternalApiTestResult | null>(null);

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<ExternalApiIntegration | null>(null);
  const [deleting, setDeleting] = useState(false);

  const cardBg = isLightMode
    ? 'bg-white/95 border-slate-200 shadow-slate-200/50'
    : 'bg-slate-950/65 border-white/10 shadow-black/40';
  const subCardBg = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-900/65 border-slate-800';
  const textMain = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';
  const inputCls = `w-full px-3.5 py-2 rounded-xl text-xs sm:text-sm border transition focus:outline-none focus:border-indigo-500 ${
    isLightMode
      ? 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400'
      : 'bg-slate-900 border-slate-700 text-white placeholder:text-slate-500'
  }`;

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchExternalApisApi();
      setItems(Array.isArray(res.integrations) ? res.integrations : []);
    } catch (err: any) {
      setError(
        err?.message ||
          (isEn ? 'Failed to load API integrations.' : 'خطا در دریافت لیست APIها از سرور.')
      );
    } finally {
      setLoading(false);
    }
  }, [isEn]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (!isModalOpen && !deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteTarget && !deleting) {
          setDeleteTarget(null);
        } else if (isModalOpen && !isModalMinimized && !saving && !testingDraft) {
          setIsModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, isModalMinimized, deleteTarget, deleting, saving, testingDraft]);

  const stats = useMemo(() => {
    const total = items.length;
    const enabled = items.filter((i) => i.enabled).length;
    const healthy = items.filter((i) => i.lastTestStatus === 'ok').length;
    const fortinet = items.filter((i) => i.provider === 'fortigate' || i.provider === 'fortimanager').length;
    return { total, enabled, healthy, fortinet };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (providerFilter !== 'all' && item.provider !== providerFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.baseUrl.toLowerCase().includes(q) ||
        item.provider.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [items, search, providerFilter]);

  const openCreateModal = (initialProvider: ExternalApiProvider = 'fortigate') => {
    setDraft(createEmptyDraft(initialProvider));
    setShowSecretInput(false);
    setShowApiTokenInput(false);
    setShowOauthClientSecret(false);
    setShowOauthAccessToken(false);
    setShowOauthRefreshToken(false);
    setModalError(null);
    setDraftTestResult(null);
    setIsModalMinimized(false);
    setIsModalOpen(true);
  };

  const openEditModal = (item: ExternalApiIntegration) => {
    setDraft({
      id: item.id,
      name: item.name,
      slug: item.slug,
      provider: item.provider,
      baseUrl: item.baseUrl,
      authType: item.authType,
      headerName:
        item.headerName ||
        (item.authType === 'api_key_header'
          ? item.provider === 'manageengine_sdp'
            ? 'authtoken'
            : 'X-API-Key'
          : 'Authorization'),
      queryParamName:
        item.queryParamName || (item.authType === 'api_key_query' ? item.headerName || 'access_token' : 'access_token'),
      username: item.username || '',
      loginDomain: item.loginDomain || '',
      secret: '',
      hasExistingSecret: item.hasSecret,
      clearSecret: false,
      apiToken: '',
      hasExistingApiToken: Boolean(item.hasApiToken),
      clearApiToken: false,
      oauthClientId: item.oauthConfig?.clientId || '',
      oauthTokenUrl: item.oauthConfig?.tokenUrl || '',
      oauthScope: item.oauthConfig?.scope || '',
      oauthClientSecret: '',
      hasExistingOauthClientSecret: Boolean(item.oauthConfig?.hasClientSecret),
      clearOauthClientSecret: false,
      oauthAccessToken: '',
      hasExistingOauthAccessToken: Boolean(item.oauthConfig?.hasAccessToken),
      clearOauthAccessToken: false,
      oauthRefreshToken: '',
      hasExistingOauthRefreshToken: Boolean(item.oauthConfig?.hasRefreshToken),
      clearOauthRefreshToken: false,
      verifySsl: item.verifySsl,
      timeoutMs: item.timeoutMs || 15000,
      enabled: item.enabled,
      healthPath: item.healthPath || '',
      healthMethod: item.healthMethod || 'GET',
      defaultHeaders: Array.isArray(item.defaultHeaders) ? item.defaultHeaders : [],
      tagsText: (item.tags || []).join(', '),
      description: item.description || '',
    });
    setShowSecretInput(false);
    setShowApiTokenInput(false);
    setShowOauthClientSecret(false);
    setShowOauthAccessToken(false);
    setShowOauthRefreshToken(false);
    setModalError(null);
    setDraftTestResult(null);
    setIsModalMinimized(false);
    setIsModalOpen(true);
  };

  const handleProviderChange = (nextProvider: ExternalApiProvider) => {
    const preset = getProviderMeta(nextProvider);
    setDraft((prev) => {
      if (prev.id) {
        return { ...prev, provider: nextProvider };
      }
      return {
        ...prev,
        provider: nextProvider,
        authType: preset.defaultAuthType,
        headerName: preset.defaultHeaderName,
        queryParamName: preset.defaultQueryParamName,
        healthPath: preset.defaultHealthPath,
        healthMethod: preset.defaultHttpMethod,
        defaultHeaders: preset.defaultHeaders.map((h) => ({ ...h })),
        verifySsl:
          nextProvider === 'fortigate' ||
          nextProvider === 'fortimanager' ||
          nextProvider === 'vmware_vcenter' ||
          nextProvider === 'imagicle'
            ? false
            : true,
      };
    });
  };

  const applyManageEngineAuthMode = (targetAuth: 'api_key_header' | 'basic' | 'oauth2') => {
    setDraft((prev) => {
      const cleanedBase = prev.baseUrl.replace(/\/api\/v3(?:\/.*)?$/i, '').replace(/\/+$/, '');
      const hasSdpAccept = prev.defaultHeaders.some(
        (h) => h.key.toLowerCase() === 'accept' && h.value.includes('vnd.manageengine.sdp.v3')
      );
      const nextHeaders = hasSdpAccept
        ? prev.defaultHeaders
        : [
            { key: 'Accept', value: MANAGEENGINE_SDP_ACCEPT_HEADER },
            ...prev.defaultHeaders.filter((h) => h.key.toLowerCase() !== 'accept'),
          ];
      return {
        ...prev,
        provider: 'manageengine_sdp',
        baseUrl: cleanedBase || prev.baseUrl,
        authType: targetAuth,
        headerName: targetAuth === 'api_key_header' ? 'authtoken' : 'Authorization',
        healthPath: prev.healthPath && prev.healthPath !== '/' ? prev.healthPath : '/api/v3/requests',
        healthMethod: 'GET',
        defaultHeaders: nextHeaders,
      };
    });
  };

  const applyManageEngineSdpDefaults = () => {
    applyManageEngineAuthMode('api_key_header');
  };

  const normalizeDraftUrl = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
  };

  const buildDraftOAuthPayload = () => {
    if (draft.authType !== 'oauth2') return undefined;
    return {
      clientId: draft.oauthClientId.trim(),
      tokenUrl: draft.oauthTokenUrl.trim(),
      scope: draft.oauthScope.trim(),
      ...(draft.oauthClientSecret.trim() ? { clientSecret: draft.oauthClientSecret.trim() } : {}),
      ...(draft.clearOauthClientSecret ? { clearClientSecret: true } : {}),
      ...(draft.oauthAccessToken.trim() ? { accessToken: draft.oauthAccessToken.trim() } : {}),
      ...(draft.clearOauthAccessToken ? { clearAccessToken: true } : {}),
      ...(draft.oauthRefreshToken.trim() ? { refreshToken: draft.oauthRefreshToken.trim() } : {}),
      ...(draft.clearOauthRefreshToken ? { clearRefreshToken: true } : {}),
    };
  };

  const validateAuthFieldsForDraft = (): string | null => {
    if (draft.authType === 'none') return null;
    if (draft.authType === 'basic') {
      const hasUser = Boolean(draft.username.trim());
      const hasPass = Boolean(draft.secret.trim()) || (draft.hasExistingSecret && !draft.clearSecret);
      const hasToken = Boolean(draft.apiToken.trim()) || (draft.hasExistingApiToken && !draft.clearApiToken);
      if (draft.provider === 'manageengine_sdp') {
        if (!hasToken && (!hasUser || !hasPass)) {
          return isEn
            ? 'For ManageEngine SDP User Login Session, provide either an API Token (authtoken) or Username and Password.'
            : 'برای نشست کاربری ManageEngine SDP، وارد کردن توکن API (authtoken) یا نام کاربری و رمز عبور الزامی است.';
        }
        return null;
      }
      if (!hasUser || !hasPass) {
        return isEn
          ? 'Both Username and Password are required for Basic Authentication.'
          : 'برای احراز هویت Basic، وارد کردن نام کاربری و رمز عبور الزامی است.';
      }
      return null;
    }
    if (draft.authType === 'api_key_header') {
      if (!draft.headerName.trim()) {
        return isEn
          ? 'HTTP Header Name is required (e.g., authtoken or X-API-Key).'
          : 'نام هدر HTTP الزامی است (مانند authtoken یا X-API-Key).';
      }
      const hasKey = Boolean(draft.secret.trim()) || (draft.hasExistingSecret && !draft.clearSecret);
      if (!hasKey) {
        return isEn
          ? `API Key Value is required for header "${draft.headerName.trim()}".`
          : `مقدار کلید API برای هدر «${draft.headerName.trim()}» الزامی است.`;
      }
      return null;
    }
    if (draft.authType === 'api_key_query') {
      if (!draft.queryParamName.trim()) {
        return isEn
          ? 'Query Parameter Name is required (e.g., access_token or apitoken).'
          : 'نام پارامتر Query الزامی است.';
      }
      const hasKey = Boolean(draft.secret.trim()) || (draft.hasExistingSecret && !draft.clearSecret);
      if (!hasKey) {
        return isEn
          ? `API Key Value is required for query parameter "${draft.queryParamName.trim()}".`
          : `مقدار کلید API برای پارامتر «${draft.queryParamName.trim()}» الزامی است.`;
      }
      return null;
    }
    if (draft.authType === 'bearer') {
      const hasTok = Boolean(draft.secret.trim()) || (draft.hasExistingSecret && !draft.clearSecret);
      if (!hasTok) {
        return isEn
          ? 'Bearer Token is required for Bearer Token authentication.'
          : 'وارد کردن Bearer Token الزامی است.';
      }
      return null;
    }
    if (draft.authType === 'oauth2') {
      const hasAccess =
        Boolean(draft.oauthAccessToken.trim()) ||
        (draft.hasExistingOauthAccessToken && !draft.clearOauthAccessToken);
      const hasClientSecret =
        Boolean(draft.oauthClientSecret.trim()) ||
        (draft.hasExistingOauthClientSecret && !draft.clearOauthClientSecret);
      const hasRefresh =
        Boolean(draft.oauthRefreshToken.trim()) ||
        (draft.hasExistingOauthRefreshToken && !draft.clearOauthRefreshToken);
      const hasFlow = Boolean(draft.oauthTokenUrl.trim()) && Boolean(draft.oauthClientId.trim()) && (hasClientSecret || hasRefresh);
      if (!hasAccess && !hasFlow) {
        return isEn
          ? 'OAuth 2.0 requires either an Access Token, or Client ID + Client Secret/Refresh Token + Token URL.'
          : 'برای OAuth 2.0 وارد کردن Access Token یا تکمیل Client ID + Client Secret/Refresh Token + Token URL الزامی است.';
      }
    }
    return null;
  };

  const handleTestDraft = async () => {
    setModalError(null);
    setDraftTestResult(null);
    const normalizedUrl = normalizeDraftUrl(draft.baseUrl);
    if (!normalizedUrl) {
      setModalError(
        isEn
          ? 'Please enter an IP or Base URL first.'
          : 'ابتدا آدرس IP یا نشانی Base URL را وارد کنید.'
      );
      return;
    }
    setTestingDraft(true);
    try {
      const res = await testExternalApiDraftApi({
        id: draft.id,
        provider: draft.provider,
        baseUrl: normalizedUrl,
        authType: draft.authType,
        headerName: draft.headerName.trim(),
        queryParamName: draft.queryParamName.trim(),
        username: draft.authType === 'basic' ? draft.username.trim() : '',
        loginDomain: draft.authType === 'basic' ? draft.loginDomain.trim() : '',
        secret: draft.secret || undefined,
        clearSecret: draft.clearSecret,
        apiToken: draft.apiToken.trim() || undefined,
        clearApiToken: draft.clearApiToken,
        oauthConfig: buildDraftOAuthPayload(),
        verifySsl: draft.verifySsl,
        timeoutMs: Number(draft.timeoutMs) || 15000,
        defaultHeaders: draft.defaultHeaders.filter((h) => h.key.trim()),
        healthPath: draft.healthPath.trim(),
        healthMethod: draft.healthMethod,
      });
      setDraftTestResult(res.result);
    } catch (err: any) {
      setModalError(err?.message || (isEn ? 'Connection test failed.' : 'تست ارتباط با خطا مواجه شد.'));
    } finally {
      setTestingDraft(false);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (!draft.name.trim()) {
      setModalError(isEn ? 'Please enter a name for this API connector.' : 'لطفاً نام API را وارد نمایید.');
      return;
    }
    const normalizedBaseUrl = normalizeDraftUrl(draft.baseUrl);
    if (!normalizedBaseUrl) {
      setModalError(isEn ? 'Please enter the API Base URL or IP.' : 'لطفاً آدرس پایه (Base URL) یا IP را وارد نمایید.');
      return;
    }

    const authValidationError = validateAuthFieldsForDraft();
    if (authValidationError) {
      setModalError(authValidationError);
      return;
    }

    const tags = draft.tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: ExternalApiIntegrationPayload = {
      name: draft.name.trim(),
      ...(draft.slug.trim() ? { slug: draft.slug.trim() } : {}),
      provider: draft.provider,
      baseUrl: normalizedBaseUrl,
      authType: draft.authType,
      headerName:
        draft.headerName.trim() ||
        (draft.authType === 'api_key_header'
          ? draft.provider === 'manageengine_sdp'
            ? 'authtoken'
            : 'X-API-Key'
          : 'Authorization'),
      queryParamName: draft.queryParamName.trim() || 'access_token',
      username: draft.authType === 'basic' ? draft.username.trim() : '',
      loginDomain: draft.authType === 'basic' ? draft.loginDomain.trim() : '',
      ...(draft.secret ? { secret: draft.secret } : {}),
      ...(draft.clearSecret ? { clearSecret: true } : {}),
      ...(draft.apiToken.trim() ? { apiToken: draft.apiToken.trim() } : {}),
      ...(draft.clearApiToken ? { clearApiToken: true } : {}),
      ...(draft.authType === 'oauth2' ? { oauthConfig: buildDraftOAuthPayload() } : {}),
      verifySsl: draft.verifySsl,
      timeoutMs: Math.min(60000, Math.max(1000, Number(draft.timeoutMs) || 15000)),
      enabled: draft.enabled,
      defaultHeaders: draft.defaultHeaders.filter((h) => h.key.trim()),
      healthPath: draft.healthPath.trim(),
      healthMethod: draft.healthMethod,
      tags,
      description: draft.description.trim(),
    };

    setSaving(true);
    try {
      if (draft.id) {
        const res = await updateExternalApiApi(draft.id, payload);
        setItems((prev) => prev.map((x) => (x.id === draft.id ? res.integration : x)));
        setFeedback({
          type: 'success',
          message: isEn
            ? `API connector "${res.integration.name}" updated and persisted to database.`
            : `تنظیمات API «${res.integration.name}» با موفقیت به‌روزرسانی و در دیتابیس ذخیره شد.`,
        });
      } else {
        const res = await createExternalApiApi(payload);
        setItems((prev) => [res.integration, ...prev]);
        setFeedback({
          type: 'success',
          message: isEn
            ? `API connector "${res.integration.name}" created with encrypted credentials in database.`
            : `کانکتور API «${res.integration.name}» با رمزنگاری کلیدها در دیتابیس ثبت شد.`,
        });
      }
      setIsModalOpen(false);
      setIsModalMinimized(false);
    } catch (err: any) {
      setModalError(
        err?.message || (isEn ? 'Failed to save API connector.' : 'خطا در ذخیره‌سازی اطلاعات API.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestSaved = async (item: ExternalApiIntegration) => {
    setTestingId(item.id);
    setFeedback(null);
    try {
      const res = await testExternalApiApi(item.id);
      await loadList();
      setFeedback({
        type: res.result.success ? 'success' : 'error',
        message: `${item.name}: ${isEn ? res.result.message : res.result.messageFa}`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: `${item.name}: ${err?.message || (isEn ? 'Test failed.' : 'تست اتصال ناموفق بود.')}`,
      });
    } finally {
      setTestingId(null);
    }
  };

  const handleToggleEnabled = async (item: ExternalApiIntegration) => {
    setTogglingId(item.id);
    try {
      const res = await updateExternalApiApi(item.id, { enabled: !item.enabled });
      setItems((prev) => prev.map((x) => (x.id === item.id ? res.integration : x)));
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || (isEn ? 'Failed to toggle status.' : 'خطا در تغییر وضعیت فعال‌سازی.'),
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteExternalApiApi(deleteTarget.id);
      setItems((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      setFeedback({
        type: 'success',
        message: isEn
          ? `Removed API connector "${deleteTarget.name}".`
          : `کانکتور API «${deleteTarget.name}» از دیتابیس حذف شد.`,
      });
      setDeleteTarget(null);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || (isEn ? 'Delete failed.' : 'خطا در حذف کانکتور API.'),
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleCopySlug = (slug: string) => {
    try {
      navigator.clipboard?.writeText(slug);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug((p) => (p === slug ? null : p)), 1500);
    } catch {}
  };

  const presetMeta = getProviderMeta(draft.provider);

  return (
    <div className="space-y-5 max-w-6xl mx-auto animate-fadeIn">
      {/* Intro & Action Header Card */}
      <div className={`p-5 sm:p-6 rounded-2xl border backdrop-blur-xl shadow-lg space-y-4 ${cardBg}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 text-white shadow-md shadow-indigo-500/20 shrink-0">
              <Webhook className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className={`text-base sm:text-lg font-bold ${textMain}`}>
                  {isEn ? 'External API Registry & Connectors' : 'معرفی و مدیریت APIهای خارجی'}
                </h2>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'External API Registry' : 'مخزن مرکزی APIهای پنل'}
                  infoWhatEn="Centralized, PostgreSQL-backed registry of external REST/HTTPS API endpoints and authentication tokens (e.g., FortiGate, FortiManager, MikroTik, Zabbix, custom systems)."
                  infoWhatFa="مخزن متمرکز ذخیره و مدیریت آدرس و توکن‌های وب‌سرویس‌های خارجی (مانند فورتی‌گیت، فورتی‌منیجر، میکروتیک، زبیکس و سیستم‌های سفارشی) در دیتابیس PostgreSQL."
                  infoWhyEn="Allows dedicated operational pages (like future FortiGate or automation modules) to invoke authorized external APIs via the backend without duplicating or exposing secrets in the browser."
                  infoWhyFa="باعث می‌شود صفحات عملیاتی آینده (مانند بخش اختصاصی فورتی‌گیت) مستقیماً از طریق بک‌اند به این سرویس‌ها متصل شوند، بدون اینکه توکن‌ها در مرورگر کلاینت لو بروند."
                  infoExampleEn="Slug: fortigate-hq | Provider: FortiGate | Auth: Bearer Token"
                  infoExampleFa="شناسه یکتا: fortigate-hq | نوع: FortiGate | توکن رمزنگاری‌شده AES-256-GCM"
                />
              </div>
              <p className={`text-xs ${textMuted}`}>
                {isEn
                  ? 'Register API endpoints, authentication tokens (encrypted with AES-256-GCM in PostgreSQL), SSL policies, and test live reachability for use across panel modules.'
                  : 'تعریف آدرس وب‌سرویس‌ها، توکن‌های احراز هویت (ذخیره‌سازی رمزنگاری‌شده AES-256-GCM در دیتابیس) و تست اتصال زنده برای استفاده در ماژول‌های بعدی پنل (مثل فورتی‌گیت).'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={loadList}
              disabled={loading}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                isLightMode
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
            </button>

            <button
              type="button"
              onClick={() => openCreateModal('fortigate')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white text-xs font-bold shadow-md shadow-indigo-600/25 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'Add New API' : 'معرفی API جدید'}</span>
            </button>
          </div>
        </div>

        {/* Security Assurance Banner */}
        <div
          className={`rounded-xl border px-3.5 py-2.5 flex items-center gap-2.5 text-xs ${
            isLightMode
              ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
              : 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
          }`}
        >
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>
            {isEn
              ? 'Server-Side Security Active: API tokens, keys, and passwords are encrypted at rest with AES-256-GCM in PostgreSQL and never sent back to the browser after saving.'
              : 'امنیت رمزنگاری فعال است: تمامی توکن‌ها و کلیدهای API با الگوریتم AES-256-GCM در دیتابیس ذخیره می‌شوند و پس از ثبت، هرگز در خروجی مرورگر برگردانده نمی‌شوند.'}
          </span>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs sm:text-sm ${
            feedback.type === 'success'
              ? isLightMode
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
              : isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded hover:bg-black/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-2.5 text-xs ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-950/40 border-rose-500/30 text-rose-200'
          }`}
        >
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`rounded-xl border p-3.5 ${cardBg}`}>
          <div className={`text-[11px] font-medium ${textMuted}`}>
            {isEn ? 'Configured APIs' : 'کل APIهای ثبت‌شده'}
          </div>
          <div className={`mt-1 text-xl font-bold font-mono tabular-nums ${textMain}`}>{stats.total}</div>
        </div>
        <div className={`rounded-xl border p-3.5 ${cardBg}`}>
          <div className={`text-[11px] font-medium ${textMuted}`}>
            {isEn ? 'Active / Enabled' : 'سرویس‌های فعال'}
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-sky-500">{stats.enabled}</div>
        </div>
        <div className={`rounded-xl border p-3.5 ${cardBg}`}>
          <div className={`text-[11px] font-medium ${textMuted}`}>
            {isEn ? 'Verified Healthy' : 'تست اتصال موفق'}
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-500">{stats.healthy}</div>
        </div>
        <div className={`rounded-xl border p-3.5 ${cardBg}`}>
          <div className={`text-[11px] font-medium ${textMuted}`}>
            {isEn ? 'Fortinet Connectors' : 'اتصالات فورتی‌نت'}
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-rose-500">{stats.fortinet}</div>
        </div>
      </div>

      {/* Filters & Connector List */}
      <div className={`p-5 rounded-2xl border backdrop-blur-xl shadow-lg space-y-4 ${cardBg}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setProviderFilter('all')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                providerFilter === 'all'
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : isLightMode
                  ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
              }`}
            >
              {isEn ? `All (${items.length})` : `همه (${items.length})`}
            </button>
            {PROVIDER_PRESETS.filter(
              (p) =>
                p.id === 'fortigate' ||
                p.id === 'manageengine_sdp' ||
                p.id === 'imagicle' ||
                items.some((i) => i.provider === p.id)
            ).map((p) => {
              const count = items.filter((i) => i.provider === p.id).length;
              const active = providerFilter === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setProviderFilter(p.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-500'
                      : isLightMode
                      ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  {renderProviderIcon(p.id, 'w-3 h-3')}
                  <span>{isEn ? p.labelEn.split(' (')[0] : p.labelFa.split(' (')[0]}</span>
                  <span className="font-mono opacity-80">({count})</span>
                </button>
              );
            })}
          </div>

          <div className="relative min-w-[220px]">
            <Search className={`w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 ${textMuted}`} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isEn ? 'Search API name, slug, URL...' : 'جستجو بر اساس نام، شناسه یا آدرس...'}
              className={`w-full ps-8 pe-3 py-1.5 rounded-xl border text-xs outline-none transition ${
                isLightMode
                  ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-indigo-500'
                  : 'bg-slate-900 border-slate-800 text-slate-100 focus:border-indigo-500'
              }`}
            />
          </div>
        </div>

        {loading && items.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-500 mx-auto" />
            <div className={`text-xs ${textMuted}`}>
              {isEn ? 'Loading API integrations...' : 'در حال بارگذاری تنظیمات API...'}
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className={`rounded-xl border p-8 text-center space-y-3 ${subCardBg}`}>
            <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500">
              <Webhook className="w-6 h-6" />
            </div>
            <div className={`text-sm font-bold ${textMain}`}>
              {items.length === 0
                ? isEn
                  ? 'No External APIs Registered Yet'
                  : 'هنوز هیچ API خارجی معرفی نشده است'
                : isEn
                ? 'No APIs Match Your Search'
                : 'موردی مطابق فیلتر جستجو یافت نشد'}
            </div>
            <p className={`text-xs max-w-md mx-auto ${textMuted}`}>
              {isEn
                ? 'Click "Add New API" to define your FortiGate, firewall, monitoring, or custom REST API connection securely in PostgreSQL.'
                : 'روی «معرفی API جدید» کلیک کنید تا سرویس‌های فورتی‌گیت، مانیتورینگ یا سایر وب‌سرویس‌های سازمانی را به‌صورت امن در دیتابیس ثبت نمایید.'}
            </p>
            {items.length === 0 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => openCreateModal('fortigate')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Add FortiGate / Custom API' : 'افزودن اولین API (مثلاً FortiGate)'}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {filteredItems.map((item) => {
              const pMeta = getProviderMeta(item.provider);
              const isTestingThis = testingId === item.id;
              const isTogglingThis = togglingId === item.id;

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 transition ${
                    item.enabled
                      ? subCardBg
                      : isLightMode
                      ? 'bg-slate-100/60 border-slate-200 opacity-75'
                      : 'bg-slate-950/50 border-slate-800/70 opacity-75'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    {/* Left Info */}
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
                          {renderProviderIcon(item.provider, 'w-4 h-4')}
                        </div>
                        <span className={`text-sm font-bold ${textMain}`}>{item.name}</span>

                        {/* Slug badge with copy */}
                        <button
                          type="button"
                          onClick={() => handleCopySlug(item.slug)}
                          title={isEn ? 'Copy API Slug Identifier' : 'کپی شناسه یکتا (Slug)'}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[11px] cursor-pointer transition ${
                            isLightMode
                              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                              : 'bg-slate-950 border-slate-700 text-cyan-300 hover:bg-slate-800'
                          }`}
                        >
                          <span>{item.slug}</span>
                          {copiedSlug === item.slug ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3 opacity-60" />
                          )}
                        </button>

                        {/* Provider badge */}
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                            item.provider === 'fortigate' || item.provider === 'fortimanager'
                              ? isLightMode
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              : item.provider === 'manageengine_sdp'
                              ? isLightMode
                                ? 'bg-teal-50 text-teal-800 border-teal-200'
                                : 'bg-teal-500/15 text-teal-300 border-teal-500/30'
                              : item.provider === 'imagicle'
                              ? isLightMode
                                ? 'bg-sky-50 text-sky-800 border-sky-200'
                                : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                              : isLightMode
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                          }`}
                        >
                          {isEn ? pMeta.labelEn : pMeta.labelFa}
                        </span>

                        {/* Enabled / Disabled badge */}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.enabled
                              ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                              : 'bg-slate-500/15 text-slate-400 border border-slate-500/30'
                          }`}
                        >
                          {item.enabled ? (isEn ? 'Enabled' : 'فعال') : isEn ? 'Disabled' : 'غیرفعال'}
                        </span>
                      </div>

                      {/* Endpoint & Security Meta Row */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                        <span className={`font-mono break-all ${isLightMode ? 'text-slate-700' : 'text-sky-300'}`}>
                          <span className="opacity-70 me-1">{item.healthMethod || 'GET'}</span>
                          {item.baseUrl}
                          {item.healthPath ? (
                            <span className={textMuted}>{item.healthPath}</span>
                          ) : null}
                        </span>

                        <span className={`inline-flex items-center gap-1 ${textMuted}`}>
                          <KeyRound className="w-3 h-3 text-amber-500" />
                          {getAuthLabel(item.authType, isEn, item.provider)}
                          {item.authType === 'api_key_header' && item.headerName && (
                            <span className="font-mono text-[10px] opacity-85">({item.headerName})</span>
                          )}
                          {item.authType === 'api_key_query' && (item.queryParamName || item.headerName) && (
                            <span className="font-mono text-[10px] opacity-85">
                              (?{item.queryParamName || item.headerName})
                            </span>
                          )}
                          {item.authType === 'basic' && item.username ? (
                            <span className="font-mono text-[10px] opacity-85">• {item.username}</span>
                          ) : null}
                          {item.authType === 'oauth2' && item.oauthConfig?.clientId ? (
                            <span className="font-mono text-[10px] opacity-85">• {item.oauthConfig.clientId}</span>
                          ) : null}
                          {(item.hasSecret ||
                            item.hasApiToken ||
                            item.oauthConfig?.hasAccessToken ||
                            item.oauthConfig?.hasClientSecret) && (
                            <span className="text-[10px] text-emerald-500 font-semibold">
                              ({isEn ? 'Encrypted' : 'رمزنگاری‌شده'})
                            </span>
                          )}
                        </span>

                        <span className={`inline-flex items-center gap-1 ${textMuted}`}>
                          {item.verifySsl ? (
                            <>
                              <Lock className="w-3 h-3 text-emerald-500" />
                              {isEn ? 'SSL Verified' : 'تایید SSL فعال'}
                            </>
                          ) : (
                            <>
                              <Unlock className="w-3 h-3 text-amber-500" />
                              {isEn ? 'Self-Signed SSL Allowed' : 'مجوز گواهی Self-Signed'}
                            </>
                          )}
                        </span>

                        <span className={`inline-flex items-center gap-1 font-mono text-[11px] ${textMuted}`}>
                          <Clock className="w-3 h-3" />
                          {Math.round(item.timeoutMs / 1000)}s
                        </span>
                      </div>

                      {item.description && (
                        <p className={`text-[11px] ${textMuted}`}>{item.description}</p>
                      )}

                      {/* Last Test Result Strip */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                        {item.lastTestStatus === 'ok' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            {isEn ? 'Connected' : 'متصل'}
                            {item.lastTestHttpCode ? ` • HTTP ${item.lastTestHttpCode}` : ''}
                            {item.lastTestLatencyMs ? ` • ${item.lastTestLatencyMs}ms` : ''}
                          </span>
                        ) : item.lastTestStatus === 'error' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/15 text-rose-500 font-semibold">
                            <ShieldAlert className="w-3 h-3" />
                            {isEn ? 'Last Test Failed' : 'خطا در آخرین تست'}
                            {item.lastTestHttpCode ? ` • HTTP ${item.lastTestHttpCode}` : ''}
                          </span>
                        ) : (
                          <span className={`inline-flex items-center gap-1 ${textMuted}`}>
                            {isEn ? 'Not tested yet' : 'هنوز تست نشده'}
                          </span>
                        )}

                        {item.lastTestedAt && (
                          <span className={textMuted}>
                            ({formatIsoTime(item.lastTestedAt, isEn)})
                          </span>
                        )}
                        {item.lastTestMessage && (
                          <span className={`truncate max-w-md ${textMuted}`} title={item.lastTestMessage}>
                            — {item.lastTestMessage}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right Actions */}
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        disabled={isTestingThis}
                        onClick={() => handleTestSaved(item)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                          isLightMode
                            ? 'bg-white hover:bg-emerald-50 border-slate-300 hover:border-emerald-300 text-slate-700 hover:text-emerald-700'
                            : 'bg-slate-950 hover:bg-emerald-500/15 border-slate-700 hover:border-emerald-500/40 text-slate-200 hover:text-emerald-300'
                        }`}
                      >
                        {isTestingThis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                        ) : (
                          <Play className="w-3.5 h-3.5 text-emerald-500" />
                        )}
                        <span>{isEn ? 'Test' : 'تست اتصال'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isTogglingThis}
                        onClick={() => handleToggleEnabled(item)}
                        title={
                          item.enabled
                            ? isEn
                              ? 'Disable connector'
                              : 'غیرفعال کردن'
                            : isEn
                            ? 'Enable connector'
                            : 'فعال کردن'
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                          item.enabled
                            ? isLightMode
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                            : isLightMode
                            ? 'bg-slate-100 border-slate-300 text-slate-600'
                            : 'bg-slate-900 border-slate-700 text-slate-400'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                          isLightMode
                            ? 'bg-white hover:bg-indigo-50 border-slate-300 hover:border-indigo-300 text-slate-700 hover:text-indigo-700'
                            : 'bg-slate-950 hover:bg-indigo-500/15 border-slate-700 hover:border-indigo-500/40 text-slate-200 hover:text-indigo-300'
                        }`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Edit' : 'ویرایش'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                          isLightMode
                            ? 'bg-white hover:bg-rose-50 border-slate-300 hover:border-rose-300 text-slate-700 hover:text-rose-700'
                            : 'bg-slate-950 hover:bg-rose-500/15 border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-300'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Minimized Docked Pill (if modal minimized, preserves complete unsaved draft state!) */}
      {isModalOpen &&
        isModalMinimized &&
        createPortal(
          <div className="fixed bottom-10 end-4 z-[9998]">
            <button
              type="button"
              onClick={() => setIsModalMinimized(false)}
              className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl border shadow-2xl text-xs font-bold cursor-pointer transition ${
                isLightMode
                  ? 'bg-white border-indigo-300 text-slate-800 hover:bg-indigo-50'
                  : 'bg-slate-900 border-indigo-500/50 text-white hover:bg-slate-800'
              }`}
            >
              <Webhook className="w-4 h-4 text-indigo-500" />
              <span>
                {draft.name.trim()
                  ? draft.name.trim()
                  : isEn
                  ? 'API Connector Draft'
                  : 'پیش‌نویس معرفی API'}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-400 text-[10px]">
                {isEn ? 'Restore' : 'بازکردن'}
              </span>
            </button>
          </div>,
          document.body
        )}

      {/* Add / Edit External API Modal (Constrained above footer bottom-8, 3 Header Controls) */}
      {isModalOpen &&
        !isModalMinimized &&
        createPortal(
          <div
            className={`fixed top-0 left-0 right-0 bottom-8 z-[9999] flex items-center justify-center transition-all duration-200 ${
              isMaximized ? 'p-0' : 'p-3 sm:p-5 bg-black/75 backdrop-blur-sm'
            }`}
            onClick={() => !saving && !testingDraft && setIsModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`flex flex-col border shadow-2xl overflow-hidden transition-all duration-200 ${
                isMaximized ? 'w-full h-full rounded-none' : 'w-full max-w-3xl max-h-full rounded-2xl'
              } ${
                isLightMode
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-slate-700 text-slate-100'
              }`}
            >
              {/* Modal Header with 3 Controls: Minimize, Maximize/Restore, Close */}
              <div
                className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-500 shrink-0">
                    <Webhook className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold truncate">
                      {draft.id
                        ? isEn
                          ? `Edit API Connector: ${draft.name}`
                          : `ویرایش تنظیمات API: ${draft.name}`
                        : isEn
                        ? 'Register New External API Connector'
                        : 'معرفی و ثبت API جدید'}
                    </h3>
                    <p className={`text-[11px] truncate ${textMuted}`}>
                      {isEn
                        ? 'Credentials are encrypted with AES-256-GCM before PostgreSQL storage.'
                        : 'توکن‌ها و اطلاعات احراز هویت پیش از ذخیره در دیتابیس با AES-256-GCM رمزنگاری می‌شوند.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsModalMinimized(true)}
                    title={isEn ? 'Minimize' : 'کوچک‌سازی'}
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      isLightMode
                        ? 'hover:bg-slate-200 text-slate-500'
                        : 'hover:bg-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMaximized((p) => !p)}
                    title={
                      isMaximized
                        ? isEn
                          ? 'Exit Fullscreen'
                          : 'خروج از تمام‌صفحه'
                        : isEn
                        ? 'Fullscreen'
                        : 'تمام‌صفحه'
                    }
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      isLightMode
                        ? 'hover:bg-slate-200 text-slate-500'
                        : 'hover:bg-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    disabled={saving || testingDraft}
                    onClick={() => setIsModalOpen(false)}
                    title={isEn ? 'Close' : 'بستن'}
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      isLightMode
                        ? 'hover:bg-rose-100 text-slate-500 hover:text-rose-600'
                        : 'hover:bg-rose-950/50 text-slate-400 hover:text-rose-400'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <form onSubmit={handleSaveModal} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
                {modalError && (
                  <div
                    className={`p-3 rounded-xl border flex items-start gap-2 ${
                      isLightMode
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>{modalError}</span>
                  </div>
                )}

                {draftTestResult && (
                  <div
                    className={`p-3.5 rounded-xl border space-y-2.5 ${
                      draftTestResult.success
                        ? isLightMode
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                          : 'bg-emerald-950/35 border-emerald-500/40 text-emerald-100'
                        : isLightMode
                        ? 'bg-rose-50 border-rose-200 text-rose-950'
                        : 'bg-rose-950/35 border-rose-500/40 text-rose-100'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold">
                        {draftTestResult.success ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
                        )}
                        <span>{isEn ? draftTestResult.message : draftTestResult.messageFa}</span>
                      </div>
                      {draftTestResult.errorCategory && draftTestResult.errorCategory !== 'none' && (
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                            isLightMode
                              ? 'bg-rose-100 border-rose-300 text-rose-800'
                              : 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                          }`}
                        >
                          {getErrorCategoryLabel(
                            draftTestResult.errorCategory,
                            draftTestResult.httpCode,
                            isEn
                          )}
                        </span>
                      )}
                    </div>

                    {/* Structured Test Telemetry Grid */}
                    <div
                      className={`grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-lg border text-[11px] ${
                        isLightMode ? 'bg-white/90 border-slate-200' : 'bg-slate-950/70 border-slate-800'
                      }`}
                    >
                      <div>
                        <div className={`text-[10px] ${textMuted}`}>{isEn ? 'Status' : 'وضعیت اتصال'}</div>
                        <div className="font-bold">
                          {draftTestResult.success
                            ? isEn
                              ? 'Connected'
                              : 'متصل (OK)'
                            : isEn
                            ? 'Failed'
                            : 'ناموفق'}
                        </div>
                      </div>
                      <div>
                        <div className={`text-[10px] ${textMuted}`}>{isEn ? 'HTTP Status' : 'کد HTTP'}</div>
                        <div className="font-mono font-bold">
                          {draftTestResult.httpMethod} •{' '}
                          {draftTestResult.httpCode !== null ? `HTTP ${draftTestResult.httpCode}` : 'N/A'}
                        </div>
                      </div>
                      <div>
                        <div className={`text-[10px] ${textMuted}`}>{isEn ? 'Response Time' : 'زمان پاسخ'}</div>
                        <div className="font-mono font-bold">{draftTestResult.latencyMs} ms</div>
                      </div>
                      <div>
                        <div className={`text-[10px] ${textMuted}`}>{isEn ? 'Auth Method' : 'روش احراز هویت'}</div>
                        <div className="font-semibold truncate">
                          {getAuthLabel(draftTestResult.authMethod, isEn)}
                        </div>
                      </div>
                    </div>

                    <div className={`text-[11px] font-mono break-all ${textMuted}`}>
                      {isEn ? 'Endpoint Tested:' : 'نشانی تست‌شده:'} {draftTestResult.testedUrl}
                    </div>

                    {draftTestResult.paginationInfo && (
                      <div className={`text-[11px] flex flex-wrap items-center gap-3 ${textMuted}`}>
                        {draftTestResult.paginationInfo.returnedItems !== undefined && (
                          <span>
                            {isEn ? 'Returned Items:' : 'تعداد آیتم بازگشتی:'}{' '}
                            <strong>{draftTestResult.paginationInfo.returnedItems}</strong>
                          </span>
                        )}
                        {draftTestResult.paginationInfo.rowCount !== undefined && (
                          <span>
                            {isEn ? 'Page Size:' : 'اندازه صفحه:'}{' '}
                            <strong>{draftTestResult.paginationInfo.rowCount}</strong>
                          </span>
                        )}
                        {draftTestResult.paginationInfo.totalCount !== undefined && (
                          <span>
                            {isEn ? 'Total Count:' : 'تعداد کل:'}{' '}
                            <strong>{draftTestResult.paginationInfo.totalCount}</strong>
                          </span>
                        )}
                        {draftTestResult.paginationInfo.hasMoreRows !== undefined && (
                          <span>
                            {isEn ? 'More Rows:' : 'صفحات بعدی:'}{' '}
                            <strong>{draftTestResult.paginationInfo.hasMoreRows ? 'Yes' : 'No'}</strong>
                          </span>
                        )}
                      </div>
                    )}

                    {draftTestResult.responsePreview && (
                      <div
                        className={`mt-1 p-2 rounded-lg font-mono text-[10px] break-all border ${
                          isLightMode ? 'bg-white border-slate-200' : 'bg-slate-950/70 border-slate-800'
                        }`}
                      >
                        {draftTestResult.responsePreview}
                      </div>
                    )}
                  </div>
                )}

                {/* Row 1: Provider & Name */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="font-semibold flex items-center gap-1.5">
                      <span>{isEn ? 'Service / Device Provider' : 'نوع سرویس یا تجهیز (Provider)'}</span>
                      <FieldInfoTooltip
                        isEn={isEn}
                        isLightMode={isLightMode}
                        title={isEn ? 'API Provider' : 'نوع سرویس API'}
                        infoWhatEn="Identifies the target platform type (e.g., ManageEngine ServiceDesk Plus, FortiGate REST API, MikroTik REST, or Custom REST)."
                        infoWhatFa="نوع پلتفرم یا تجهیز مقصد (مانند تیکتینگ ManageEngine ServiceDesk Plus، فایروال FortiGate، میکروتیک یا REST سفارشی) را مشخص می‌کند."
                        infoWhyEn="Panel modules filter connectors by Provider and apply provider-specific endpoint presets cleanly without hardcoding auth."
                        infoWhyFa="ماژول‌های پنل بر اساس نوع سرویس، کانکتور مرتبط را انتخاب و پیش‌تنظیم‌های اندپوینت آن را بارگذاری می‌کنند."
                        infoExampleEn="ManageEngine ServiceDesk Plus (REST API v3)"
                        infoExampleFa="ManageEngine ServiceDesk Plus (API v3)"
                      />
                    </label>
                    <select
                      value={draft.provider}
                      onChange={(e) => handleProviderChange(e.target.value as ExternalApiProvider)}
                      className={inputCls}
                    >
                      {PROVIDER_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {isEn ? p.labelEn : p.labelFa}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-semibold flex items-center gap-1.5">
                      <span>{isEn ? 'Display Name *' : 'نام نمایشی API *'}</span>
                    </label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      placeholder={
                        draft.provider === 'manageengine_sdp'
                          ? isEn
                            ? 'e.g. Corporate ServiceDesk Plus'
                            : 'مثال: تیکتینگ مرکزی ManageEngine'
                          : isEn
                          ? 'e.g. Core FortiGate 200F HQ'
                          : 'مثال: فایروال مرکزی FortiGate HQ'
                      }
                      className={inputCls}
                      required
                    />
                  </div>
                </div>

                {/* Row 2: Slug & Base URL */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="font-semibold flex items-center gap-1.5">
                      <span>{isEn ? 'Unique Slug ID' : 'شناسه یکتا (Slug)'}</span>
                      <FieldInfoTooltip
                        isEn={isEn}
                        isLightMode={isLightMode}
                        title={isEn ? 'Unique Slug' : 'شناسه یکتا (Slug)'}
                        infoWhatEn="A clean machine-readable identifier (letters, numbers, hyphens) used internally by backend modules."
                        infoWhatFa="شناسه فنی کوتاه و یکتا (شامل حروف انگلیسی، عدد و خط تیره) جهت فراخوانی مستقیم توسط ماژول‌های سرور."
                        infoWhyEn="Avoids breaking integrations if the display name is renamed later."
                        infoWhyFa="حتی در صورت تغییر نام نمایشی سرویس در آینده، ارتباط صفحات با این شناسه ثابت و پایدار باقی می‌ماند."
                        infoExampleEn="sdp-helpdesk (leave blank to auto-generate)"
                        infoExampleFa="sdp-helpdesk (در صورت خالی بودن خودکار ساخته می‌شود)"
                      />
                    </label>
                    <input
                      type="text"
                      value={draft.slug}
                      onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                      placeholder={
                        draft.provider === 'manageengine_sdp'
                          ? 'sdp-helpdesk'
                          : draft.provider === 'imagicle'
                          ? 'imagicle-ucx'
                          : 'fortigate-hq'
                      }
                      dir="ltr"
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="font-semibold flex items-center gap-1.5">
                      <span>{isEn ? 'Base URL or IP[:Port] *' : 'آدرس IP یا نشانی پایه API *'}</span>
                      <FieldInfoTooltip
                        isEn={isEn}
                        isLightMode={isLightMode}
                        title={isEn ? 'Base URL / IP' : 'آدرس پایه یا IP'}
                        infoWhatEn="Root host URL or IP[:Port] of the server without appending endpoint paths such as /api/v3."
                        infoWhatFa="نشانی ریشه سرور یا IP (به‌همراه پورت در صورت نیاز) بدون اضافه کردن مسیرهای اندپوینت مانند /api/v3."
                        infoWhyEn="Keeping Base URL clean lets presets and modules target any endpoint path reliably."
                        infoWhyFa="تمیز نگه داشتن Base URL باعث می‌شود پیش‌تنظیم‌ها و ماژول‌ها بدون تکرار مسیر به تمام اندپوینت‌ها متصل شوند."
                        infoExampleEn={presetMeta.placeholderUrl}
                        infoExampleFa={presetMeta.placeholderUrl}
                      />
                    </label>
                    <input
                      type="text"
                      value={draft.baseUrl}
                      onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                      placeholder={
                        draft.provider === 'fortigate'
                          ? '192.168.1.99 or https://192.168.1.99:8443'
                          : presetMeta.placeholderUrl
                      }
                      dir="ltr"
                      className={`${inputCls} font-mono`}
                      required
                    />
                  </div>
                </div>

                {/* FortiOS 6.x & 7.x Guidance Banner */}
                {draft.provider === 'fortigate' && (
                  <div
                    className={`p-3.5 rounded-xl border text-[11px] space-y-2 ${
                      isLightMode
                        ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                        : 'bg-rose-950/25 border-rose-500/30 text-rose-100'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs">
                      <Flame className="w-4 h-4 text-rose-500 shrink-0" />
                      <span>
                        {isEn
                          ? 'FortiOS 6.x & 7.x REST API Compatibility'
                          : 'سازگاری خودکار با فورتی‌گیت (FortiOS 6.x و 7.x)'}
                      </span>
                    </div>
                    <ul className="space-y-1 list-disc list-inside opacity-90 leading-relaxed">
                      <li>
                        {isEn
                          ? 'Keep Auth Method = Bearer Token: the panel tries Bearer header (FortiOS 7.x) first and falls back to ?access_token= for FortiOS < 7.0.'
                          : 'روش احراز هویت را روی Bearer Token بگذارید: پنل ابتدا Bearer (مخصوص FortiOS 7.x) و سپس برای نسخه‌های زیر ۷ ?access_token= را امتحان می‌کند.'}
                      </li>
                      <li>
                        {isEn
                          ? 'Self-Signed SSL certs are accepted when "Verify SSL/TLS Certificate" is OFF.'
                          : 'گواهی‌های Self-Signed با خاموش بودن گزینه «بررسی گواهی SSL» پذیرفته می‌شوند.'}
                      </li>
                    </ul>
                  </div>
                )}

                {/* Imagicle Direct Backend SOAP & PostgreSQL Historical Sync Guidance Banner */}
                {draft.provider === 'imagicle' && (
                  <div
                    className={`p-3.5 rounded-xl border text-[11px] space-y-2 ${
                      isLightMode
                        ? 'bg-sky-50/80 border-sky-200 text-sky-950'
                        : 'bg-sky-950/25 border-sky-500/30 text-sky-100'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs">
                      <PhoneCall className="w-4 h-4 text-sky-500 shrink-0" />
                      <span>
                        {isEn
                          ? 'Direct Backend SOAP & WebAPI Integration — No Python / FastAPI Intermediary Required'
                          : 'اتصال مستقیم SOAP از بک‌اند پنل — بدون نیاز به سرویس واسط Python یا FastAPI'}
                      </span>
                    </div>
                    <ul className="space-y-1.5 list-disc list-inside opacity-95 leading-relaxed">
                      <li>
                        {isEn
                          ? 'Direct Backend SOAP Execution & Credential Protection: Every SOAP/ASMX request is invoked directly from the panel backend server to Imagicle — never from browser JavaScript. Credentials stay encrypted on the server and CORS restrictions never interfere.'
                          : 'اجرای مستقیم SOAP روی بک‌اند و امنیت اطلاعات کاربری: تمام درخواست‌های SOAP مستقیماً از سمت سرور (Backend) پنل به Imagicle ارسال می‌شوند و هرگز از مرورگر اجرا نمی‌گردند؛ بنابراین نام کاربری و رمز عبور Imagicle افشا نمی‌شود و خطای CORS رخ نمی‌دهد.'}
                      </li>
                      <li>
                        {isEn
                          ? 'Enter Your Exact SOAP URL & Method: Paste the full ASMX operation URL (e.g. https://172.17.17.10/fwbib/WsPublicServices.asmx?op=WsGetGroupQueryByCondition or WsGetCallListByCondition) or the server base URL. The backend invokes your configured SOAP method directly first, inspects WSDL automatically, and parses XML/DiffGram responses.'
                          : 'وارد کردن مستقیم آدرس و متد SOAP: آدرس کامل سرویس و متد دلخواه را دقیقاً اینجا وارد کنید (مثلاً https://172.17.17.10/fwbib/WsPublicServices.asmx?op=WsGetGroupQueryByCondition یا WsGetCallListByCondition). بک‌اند پنل مستقیماً از همین متد شما استفاده کرده، WSDL را خوانده و خروجی XML/DiffGram را پردازش می‌کند.'}
                      </li>
                      <li>
                        {isEn
                          ? 'PostgreSQL Historical Storage & Incremental Sync (Just Like Assets): Initial sync archives historical Imagicle call records and summary snapshots in PostgreSQL. Subsequent syncs fetch only new records incrementally since the last stored watermark.'
                          : 'ذخیره اطلاعات تاریخی در دیتابیس پنل و همگام‌سازی افزایشی (مشابه صفحه Assets): در اولین اتصال، تاریخچه تماس‌ها و خلاصه‌ها در دیتابیس PostgreSQL پنل ذخیره می‌شود و در دفعات بعدی فقط اطلاعات جدید به‌صورت افزایشی از Imagicle دریافت می‌گردد.'}
                      </li>
                    </ul>
                  </div>
                )}

                {/* ManageEngine ServiceDesk Plus (v14/v15+ API v3) Guidance Banner & Quick Mode Switcher */}
                {draft.provider === 'manageengine_sdp' && (
                  <div
                    className={`p-3.5 rounded-xl border text-[11px] space-y-3 ${
                      isLightMode
                        ? 'bg-teal-50/85 border-teal-200 text-teal-950'
                        : 'bg-teal-950/25 border-teal-500/30 text-teal-100'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-xs">
                        <Ticket className="w-4 h-4 text-teal-500 shrink-0" />
                        <span>
                          {isEn
                            ? 'ManageEngine ServiceDesk Plus v15+ (REST API v3) Authentication Guide'
                            : 'راهنمای احراز هویت ManageEngine ServiceDesk Plus (نسخه ۱۵ به بالا — API v3)'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={applyManageEngineSdpDefaults}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition ${
                          isLightMode
                            ? 'bg-white border-teal-300 text-teal-800 hover:bg-teal-100'
                            : 'bg-teal-500/20 border-teal-500/40 text-teal-200 hover:bg-teal-500/30'
                        }`}
                      >
                        {isEn ? 'Apply Recommended v3 Settings' : 'اعمال تنظیمات استاندارد API v3'}
                      </button>
                    </div>

                    {/* 3 Clickable ManageEngine v15+ Auth Mode Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => applyManageEngineAuthMode('api_key_header')}
                        className={`text-start p-2.5 rounded-lg border transition cursor-pointer ${
                          draft.authType === 'api_key_header'
                            ? isLightMode
                              ? 'bg-white border-teal-500 ring-1 ring-teal-500/40 shadow-xs'
                              : 'bg-teal-500/20 border-teal-400 ring-1 ring-teal-400/40'
                            : isLightMode
                            ? 'bg-white/70 border-teal-200 hover:bg-white'
                            : 'bg-slate-900/50 border-slate-700/70 hover:border-teal-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-bold text-[11px] mb-1">
                          <span>
                            {isEn ? '1. API Key / Integration Key' : '۱. کلید API (authtoken)'}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-500 text-[9px] font-bold">
                            {isEn ? 'Recommended' : 'پیشنهادی'}
                          </span>
                        </div>
                        <p className="opacity-85 leading-relaxed text-[10px]">
                          {isEn
                            ? 'Best for SDP v15 On-Premises. Generate under Profile → Generate Authtoken, Technicians → API Key Details, or Admin → Developer Space → Integration Key.'
                            : 'بهترین روش برای نسخه ۱۵. کلید را در منیج‌انجین از پروفایل ← Generate Authtoken یا Admin ← Developer Space ← Integration Key بسازید.'}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => applyManageEngineAuthMode('basic')}
                        className={`text-start p-2.5 rounded-lg border transition cursor-pointer ${
                          draft.authType === 'basic'
                            ? isLightMode
                              ? 'bg-white border-teal-500 ring-1 ring-teal-500/40 shadow-xs'
                              : 'bg-teal-500/20 border-teal-400 ring-1 ring-teal-400/40'
                            : isLightMode
                            ? 'bg-white/70 border-teal-200 hover:bg-white'
                            : 'bg-slate-900/50 border-slate-700/70 hover:border-teal-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-bold text-[11px] mb-1">
                          <span>
                            {isEn ? '2. SDP User Login (Session / Token)' : '۲. نشست کاربری SDP (کاربر / توکن)'}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-400 text-[9px] font-bold">
                            {isEn ? 'Auto-Detect' : 'تشخیص خودکار'}
                          </span>
                        </div>
                        <p className="opacity-85 leading-relaxed text-[10px]">
                          {isEn
                            ? 'Enter Username + Password (+ optional Domain) and/or an API Token (authtoken). Server auto-detects and authenticates via Token or SDP web session (j_security_check).'
                            : 'نام کاربری و رمز عبور و/یا توکن API (authtoken) را وارد کنید. سرور به‌صورت خودکار از روی توکن یا نشست کاربری SDP احراز هویت را انجام می‌دهد.'}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => applyManageEngineAuthMode('oauth2')}
                        className={`text-start p-2.5 rounded-lg border transition cursor-pointer ${
                          draft.authType === 'oauth2'
                            ? isLightMode
                              ? 'bg-white border-teal-500 ring-1 ring-teal-500/40 shadow-xs'
                              : 'bg-teal-500/20 border-teal-400 ring-1 ring-teal-400/40'
                            : isLightMode
                            ? 'bg-white/70 border-teal-200 hover:bg-white'
                            : 'bg-slate-900/50 border-slate-700/70 hover:border-teal-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-bold text-[11px] mb-1">
                          <span>{isEn ? '3. OAuth 2.0 (Cloud / Zoho)' : '۳. احراز هویت OAuth 2.0'}</span>
                        </div>
                        <p className="opacity-85 leading-relaxed text-[10px]">
                          {isEn
                            ? 'For ServiceDesk Plus Cloud or OAuth gateways. Automatically adapts between Bearer and Zoho-oauthtoken headers.'
                            : 'مناسب نسخه Cloud یا درگاه‌های OAuth؛ با پشتیبانی خودکار از هدرهای Bearer و Zoho-oauthtoken.'}
                        </p>
                      </button>
                    </div>

                    <div className="opacity-85 leading-relaxed text-[10px]">
                      {isEn
                        ? 'Tip: Keep Base URL clean without /api/v3 (e.g. https://ticket.yourdomain.com). Header Accept: application/vnd.manageengine.sdp.v3+json is attached automatically.'
                        : 'نکته: نشانی Base URL را بدون /api/v3 وارد کنید (مثال: https://ticket.yourdomain.com). هدر Accept: application/vnd.manageengine.sdp.v3+json به‌صورت خودکار ارسال می‌شود.'}
                    </div>
                  </div>
                )}

                {/* Row 3: Dynamic Authentication Selector & Method-Specific Fields */}
                <div className={`p-4 rounded-xl border space-y-4 ${subCardBg}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-xs">
                      <KeyRound className="w-4 h-4 text-amber-500" />
                      <span>
                        {isEn
                          ? 'Authentication Method & Encrypted Credentials'
                          : 'روش احراز هویت و اطلاعات محرمانه (رمزنگاری AES-256-GCM)'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="font-semibold flex items-center gap-1.5">
                        <span>{isEn ? 'Authentication Method' : 'روش احراز هویت'}</span>
                        <FieldInfoTooltip
                          isEn={isEn}
                          isLightMode={isLightMode}
                          title={isEn ? 'Authentication Method' : 'روش احراز هویت'}
                          infoWhatEn="Selects how this connector authenticates: No Auth, Basic / SDP User Session, API Key (Header), API Key (Query Param), Bearer Token, or OAuth 2.0."
                          infoWhatFa="روش احراز هویت درخواست‌ها (بدون احراز هویت، Basic یا نشست کاربری SDP، کلید در هدر، کلید در Query، توکن Bearer یا OAuth 2.0) را مشخص می‌کند."
                          infoWhyEn="Only the credential fields required for the chosen method are shown and stored encrypted server-side."
                          infoWhyFa="تنها فیلدهای مرتبط با روش انتخاب‌شده نمایش داده می‌شوند و تمام مقادیر حساس روی سرور رمزنگاری می‌شوند."
                          infoExampleEn="API Key (Header: authtoken) or SDP User Login Session for ManageEngine v15+"
                          infoExampleFa="کلید API در هدر (authtoken) یا نشست کاربری SDP برای منیج‌انجین ۱۵ به بالا"
                        />
                      </label>
                      <select
                        value={draft.authType}
                        onChange={(e) => {
                          const nextAuth = e.target.value as ExternalApiAuthType;
                          setDraft((prev) => ({
                            ...prev,
                            authType: nextAuth,
                            headerName:
                              nextAuth === 'api_key_header'
                                ? prev.headerName && prev.headerName !== 'Authorization'
                                  ? prev.headerName
                                  : prev.provider === 'manageengine_sdp'
                                  ? 'authtoken'
                                  : 'X-API-Key'
                                : nextAuth === 'bearer' || nextAuth === 'basic'
                                ? 'Authorization'
                                : prev.headerName,
                            queryParamName:
                              nextAuth === 'api_key_query'
                                ? prev.queryParamName || (prev.provider === 'prtg' ? 'apitoken' : 'access_token')
                                : prev.queryParamName,
                          }));
                        }}
                        className={inputCls}
                      >
                        <option value="none">{getAuthLabel('none', isEn, draft.provider)}</option>
                        <option value="basic">{getAuthLabel('basic', isEn, draft.provider)}</option>
                        <option value="api_key_header">{getAuthLabel('api_key_header', isEn, draft.provider)}</option>
                        <option value="api_key_query">{getAuthLabel('api_key_query', isEn, draft.provider)}</option>
                        <option value="bearer">{getAuthLabel('bearer', isEn, draft.provider)}</option>
                        <option value="oauth2">{getAuthLabel('oauth2', isEn, draft.provider)}</option>
                      </select>
                    </div>

                    {/* API Key (Header) -> Header Name */}
                    {draft.authType === 'api_key_header' && (
                      <div className="space-y-1.5">
                        <label className="font-semibold flex items-center gap-1.5">
                          <span>{isEn ? 'Header Name *' : 'نام هدر HTTP *'}</span>
                          <FieldInfoTooltip
                            isEn={isEn}
                            isLightMode={isLightMode}
                            title={isEn ? 'API Key Header Name' : 'نام هدر کلید API'}
                            infoWhatEn="Exact HTTP header name expected by the target server."
                            infoWhatFa="نام دقیق هدر HTTP که سرور مقصد برای دریافت کلید API انتظار دارد."
                            infoWhyEn="ManageEngine ServiceDesk Plus expects 'authtoken'; many APIs use 'X-API-Key'."
                            infoWhyFa="سرویس ManageEngine SDP نام هدر authtoken را نیاز دارد."
                            infoExampleEn="authtoken"
                            infoExampleFa="authtoken"
                          />
                        </label>
                        <input
                          type="text"
                          value={draft.headerName}
                          onChange={(e) => setDraft({ ...draft, headerName: e.target.value })}
                          placeholder={draft.provider === 'manageengine_sdp' ? 'authtoken' : 'X-API-Key'}
                          dir="ltr"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    )}

                    {/* API Key (Query Parameter) -> Parameter Name */}
                    {draft.authType === 'api_key_query' && (
                      <div className="space-y-1.5">
                        <label className="font-semibold flex items-center gap-1.5">
                          <span>{isEn ? 'Parameter Name *' : 'نام پارامتر Query *'}</span>
                          <FieldInfoTooltip
                            isEn={isEn}
                            isLightMode={isLightMode}
                            title={isEn ? 'Query Parameter Name' : 'نام پارامتر URL'}
                            infoWhatEn="The URL query parameter key appended when sending API Key requests (value is masked in logs and test results)."
                            infoWhatFa="نام پارامتر Query در نشانی URL که کلید API در آن قرار می‌گیرد (مقدار در لاگ‌ها و خروجی تست ماسک می‌شود)."
                            infoWhyEn="Used by services like PRTG (?apitoken=...) or legacy FortiOS (?access_token=...)."
                            infoWhyFa="برای سرویس‌هایی مثل PRTG یا سامانه‌هایی که کلید را در Query String می‌گیرند."
                            infoExampleEn="access_token"
                            infoExampleFa="access_token"
                          />
                        </label>
                        <input
                          type="text"
                          value={draft.queryParamName}
                          onChange={(e) => setDraft({ ...draft, queryParamName: e.target.value })}
                          placeholder={draft.provider === 'prtg' ? 'apitoken' : 'access_token'}
                          dir="ltr"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    )}

                    {/* Basic Authentication / ManageEngine SDP User Session -> Username */}
                    {draft.authType === 'basic' && (
                      <div className="space-y-1.5">
                        <label className="font-semibold flex items-center gap-1.5">
                          <span>
                            {draft.provider === 'manageengine_sdp'
                              ? isEn
                                ? 'SDP Username (optional if Token provided)'
                                : 'نام کاربری SDP (اختیاری در صورت ورود توکن)'
                              : isEn
                              ? 'Username *'
                              : 'نام کاربری *'}
                          </span>
                          <FieldInfoTooltip
                            isEn={isEn}
                            isLightMode={isLightMode}
                            title={
                              draft.provider === 'manageengine_sdp'
                                ? isEn
                                  ? 'ManageEngine SDP Login Username'
                                  : 'نام کاربری ورود به ManageEngine SDP'
                                : isEn
                                ? 'Basic Auth Username'
                                : 'نام کاربری Basic Auth'
                            }
                            infoWhatEn={
                              draft.provider === 'manageengine_sdp'
                                ? 'The login username of the Technician or scoped API user created in ManageEngine ServiceDesk Plus v15+. Can be paired with API Token or omitted when using API Token alone.'
                                : 'Account username combined with Password in HTTP Basic Authorization header.'
                            }
                            infoWhatFa={
                              draft.provider === 'manageengine_sdp'
                                ? 'نام کاربری تکنسین یا کاربر ساخته‌شده در ManageEngine ServiceDesk Plus نسخه ۱۵. قابل استفاده همراه با توکن یا بدون نیاز به پرکردن در صورت ورود توکن.'
                                : 'نام کاربری که همراه با رمز عبور در هدر Basic Authorization ارسال می‌شود.'
                            }
                            infoWhyEn={
                              draft.provider === 'manageengine_sdp'
                                ? 'Used by the server to sign into ManageEngine SDP (/j_security_check) when no static API Token is used or when session cookies are needed.'
                                : 'Required solely when Basic Authentication is selected.'
                            }
                            infoWhyFa={
                              draft.provider === 'manageengine_sdp'
                                ? 'سرور برای ورود به نشست وب SDP (/j_security_check) در زمان عدم استفاده از توکن یا در ترکیب با آن استفاده می‌کند.'
                                : 'تنها زمانی که روش Basic انتخاب شده باشد کاربرد دارد.'
                            }
                            infoExampleEn={draft.provider === 'manageengine_sdp' ? 'sdp-api-user (or CORP\\sdp-api)' : 'api-user'}
                            infoExampleFa={draft.provider === 'manageengine_sdp' ? 'sdp-api-user یا CORP\\sdp-api' : 'api-user'}
                          />
                        </label>
                        <input
                          type="text"
                          value={draft.username}
                          onChange={(e) => setDraft({ ...draft, username: e.target.value })}
                          placeholder={draft.provider === 'manageengine_sdp' ? 'sdp-api-user' : 'api-user'}
                          dir="ltr"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    )}
                  </div>

                  {/* ManageEngine SDP User Session -> Optional Login Domain & API Token (Auto-Detected) */}
                  {draft.authType === 'basic' && draft.provider === 'manageengine_sdp' && (
                    <div className="space-y-3">
                      {/* SDP API Token / AuthToken Field */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <label className="font-semibold flex items-center gap-1.5">
                            <span>
                              {isEn
                                ? 'SDP API Token / AuthToken (Auto-Detected)'
                                : 'توکن API منیج‌انجین / AuthToken (تشخیص خودکار)'}
                            </span>
                            <FieldInfoTooltip
                              isEn={isEn}
                              isLightMode={isLightMode}
                              title={isEn ? 'SDP API Token (authtoken)' : 'توکن API در نشست SDP'}
                              infoWhatEn="Technician Authtoken, Developer Space Integration Key, or JSESSIONID cookie value for ManageEngine ServiceDesk Plus v14/v15+."
                              infoWhatFa="توکن تکنسین (Generate Authtoken)، کلید Integration Key یا توکن نشست برای ManageEngine ServiceDesk Plus."
                              infoWhyEn="When provided inside SDP User Login Session mode, the server automatically detects and uses this token (via authtoken header, Zoho-oauthtoken, ?TECHNICIAN_KEY, or combined with the user web session) without needing Basic Auth."
                              infoWhyFa="در صورت وارد کردن توکن در حالت نشست کاربری SDP، سرور به‌صورت خودکار توکن را تشخیص داده و برای احراز هویت API v3 (یا همراه با نشست کاربری) استفاده می‌کند."
                              infoExampleEn="Paste Technician Authtoken from SDP Profile -> Generate Authtoken (stored encrypted with AES-256-GCM)"
                              infoExampleFa="مقدار توکن دریافتی از پروفایل منیج‌انجین (ذخیره‌سازی رمزنگاری‌شده AES-256-GCM)"
                            />
                            {draft.id && draft.hasExistingApiToken && !draft.clearApiToken && (
                              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">
                                {isEn ? 'Stored Encrypted (AES-256-GCM)' : 'ذخیره‌شده با AES-256-GCM'}
                              </span>
                            )}
                          </label>
                          {draft.id && draft.hasExistingApiToken && (
                            <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer text-rose-400">
                              <input
                                type="checkbox"
                                checked={draft.clearApiToken}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    clearApiToken: e.target.checked,
                                    apiToken: e.target.checked ? '' : draft.apiToken,
                                  })
                                }
                              />
                              <span>{isEn ? 'Clear stored token' : 'حذف توکن ذخیره‌شده'}</span>
                            </label>
                          )}
                        </div>
                        <div className="relative">
                          <input
                            type={showApiTokenInput ? 'text' : 'password'}
                            value={draft.apiToken}
                            disabled={draft.clearApiToken}
                            autoComplete="new-password"
                            onChange={(e) => setDraft({ ...draft, apiToken: e.target.value })}
                            placeholder={
                              draft.id && draft.hasExistingApiToken && !draft.clearApiToken
                                ? isEn
                                  ? '•••••••• (leave blank to keep existing encrypted token)'
                                  : '•••••••• (برای حفظ توکن رمزنگاری‌شده فعلی خالی بگذارید)'
                                : isEn
                                ? 'Paste SDP Authtoken / Integration Key (auto-detected server-side)...'
                                : 'توکن AuthToken / Integration Key منیج‌انجین را اینجا وارد کنید (تشخیص خودکار)...'
                            }
                            dir="ltr"
                            className={`${inputCls} font-mono pe-10 disabled:opacity-50`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowApiTokenInput((p) => !p)}
                            aria-label={isEn ? 'Toggle token visibility' : 'نمایش/مخفی کردن توکن'}
                            className={`absolute end-2.5 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer ${textMuted}`}
                          >
                            {showApiTokenInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="font-semibold flex items-center gap-1.5">
                          <span>
                            {isEn
                              ? 'Login Domain (Optional — Leave blank for Local Authentication)'
                              : 'دامنه ورود / Login Domain (اختیاری — برای کاربر محلی خالی بگذارید)'}
                          </span>
                          <FieldInfoTooltip
                            isEn={isEn}
                            isLightMode={isLightMode}
                            title={isEn ? 'SDP Login Domain' : 'دامنه ورود در ServiceDesk Plus'}
                            infoWhatEn="Specifies whether the SDP user authenticates via Local Authentication or an Active Directory / LDAP domain configured in ServiceDesk Plus."
                            infoWhatFa="مشخص می‌کند کاربر ساخته‌شده در ServiceDesk Plus از نوع محلی (Local Authentication) است یا متعلق به دامنه Active Directory."
                            infoWhyEn="ManageEngine SDP's /j_security_check login form requires the exact DOMAIN_NAME when Active Directory authentication is enabled on the login screen."
                            infoWhyFa="در صورت فعال بودن ورود دامنه‌ای در صفحه لاگین منیج‌انجین، ارسال دقیق DOMAIN_NAME برای موفقیت لاگین نشست الزامی است."
                            infoExampleEn="Leave blank for Local Auth, or enter e.g. CORP.LOCAL"
                            infoExampleFa="برای کاربر محلی خالی بگذارید؛ برای AD نام دامنه مثل CORP.LOCAL را وارد کنید"
                          />
                        </label>
                        <input
                          type="text"
                          value={draft.loginDomain}
                          onChange={(e) => setDraft({ ...draft, loginDomain: e.target.value })}
                          placeholder={
                            isEn
                              ? 'Local Authentication (leave blank) or AD Domain e.g. CORP.LOCAL'
                              : 'خالی = Local Authentication | یا نام دامنه Active Directory مثل CORP.LOCAL'
                          }
                          dir="ltr"
                          className={`${inputCls} font-mono`}
                        />
                      </div>

                      <div
                        className={`px-3 py-2 rounded-lg border text-[11px] leading-relaxed ${
                          isLightMode
                            ? 'bg-sky-50 border-sky-200 text-sky-900'
                            : 'bg-sky-950/30 border-sky-500/30 text-sky-200'
                        }`}
                      >
                        {isEn
                          ? 'Smart Token & Session Bridge: If an API Token is entered, the server automatically detects it and authenticates /api/v3/* via authtoken (with adaptive Zoho-oauthtoken, ?TECHNICIAN_KEY, or /j_security_check Web Session combination if Username/Password are also provided).'
                          : 'تشخیص هوشمند توکن و نشست کاربری: در صورت وارد کردن توکن API، سرور به‌صورت خودکار آن را تشخیص داده و احراز هویت /api/v3/* را از طریق authtoken (و در صورت نیاز همراه با نشست کاربری /j_security_check) انجام می‌دهد.'}
                      </div>
                    </div>
                  )}

                  {/* No Authentication Notice */}
                  {draft.authType === 'none' && (
                    <div
                      className={`p-3 rounded-xl border text-[11px] flex items-center gap-2 ${
                        isLightMode
                          ? 'bg-white border-slate-200 text-slate-600'
                          : 'bg-slate-950/60 border-slate-800 text-slate-300'
                      }`}
                    >
                      <Unlock className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>
                        {isEn
                          ? 'No Authentication selected — no credential headers or query parameters will be attached.'
                          : 'حالت بدون احراز هویت انتخاب شده است — هیچ هدر یا پارامتر امنیتی به درخواست‌ها اضافه نخواهد شد.'}
                      </span>
                    </div>
                  )}

                  {/* Single-Secret Field for Basic Password / API Key Header / API Key Query / Bearer Token */}
                  {(draft.authType === 'basic' ||
                    draft.authType === 'api_key_header' ||
                    draft.authType === 'api_key_query' ||
                    draft.authType === 'bearer') && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="font-semibold flex items-center gap-1.5">
                          <span>
                            {draft.authType === 'basic'
                              ? draft.provider === 'manageengine_sdp'
                                ? isEn
                                  ? 'Password (optional if Token provided)'
                                  : 'رمز عبور (اختیاری در صورت ورود توکن)'
                                : isEn
                                ? 'Password *'
                                : 'رمز عبور *'
                              : draft.authType === 'bearer'
                              ? isEn
                                ? 'Bearer Token *'
                                : 'مقدار Bearer Token *'
                              : isEn
                              ? 'API Key Value *'
                              : 'مقدار کلید API *'}
                          </span>
                          {draft.id && draft.hasExistingSecret && !draft.clearSecret && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">
                              {isEn ? 'Stored Encrypted (AES-256-GCM)' : 'ذخیره‌شده با AES-256-GCM'}
                            </span>
                          )}
                        </label>
                        {draft.id && draft.hasExistingSecret && (
                          <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer text-rose-400">
                            <input
                              type="checkbox"
                              checked={draft.clearSecret}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  clearSecret: e.target.checked,
                                  secret: e.target.checked ? '' : draft.secret,
                                })
                              }
                            />
                            <span>{isEn ? 'Clear stored secret' : 'حذف مقدار ذخیره‌شده'}</span>
                          </label>
                        )}
                      </div>

                      <div className="relative">
                        <input
                          type={showSecretInput ? 'text' : 'password'}
                          value={draft.secret}
                          disabled={draft.clearSecret}
                          autoComplete="new-password"
                          onChange={(e) => setDraft({ ...draft, secret: e.target.value })}
                          placeholder={
                            draft.id && draft.hasExistingSecret && !draft.clearSecret
                              ? isEn
                                ? '•••••••• (leave blank to keep existing encrypted value)'
                                : '•••••••• (برای حفظ مقدار رمزنگاری‌شده فعلی خالی بگذارید)'
                              : draft.authType === 'basic'
                              ? isEn
                                ? 'Enter password (encrypted server-side)...'
                                : 'رمز عبور را وارد کنید (رمزنگاری در سرور)...'
                              : draft.authType === 'bearer'
                              ? isEn
                                ? 'Paste Bearer Token...'
                                : 'مقدار Bearer Token را وارد کنید...'
                              : isEn
                              ? 'Paste API Key value (e.g. Technician Token)...'
                              : 'مقدار کلید API (مثل Technician Token) را وارد کنید...'
                          }
                          dir="ltr"
                          className={`${inputCls} font-mono pe-10 disabled:opacity-50`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecretInput((p) => !p)}
                          aria-label={isEn ? 'Toggle secret visibility' : 'نمایش/مخفی کردن مقدار'}
                          className={`absolute end-2.5 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer ${textMuted}`}
                        >
                          {showSecretInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* OAuth 2.0 Dynamic Credential Suite */}
                  {draft.authType === 'oauth2' && (
                    <div className="space-y-4 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="font-semibold flex items-center gap-1.5">
                            <span>{isEn ? 'Client ID' : 'شناسه کلاینت (Client ID)'}</span>
                            <FieldInfoTooltip
                              isEn={isEn}
                              isLightMode={isLightMode}
                              title={isEn ? 'OAuth 2.0 Client ID' : 'Client ID در OAuth 2.0'}
                              infoWhatEn="Public application identifier issued by the OAuth 2.0 authorization server."
                              infoWhatFa="شناسه اپلیکیشن ثبت‌شده در سرور احراز هویت OAuth 2.0."
                              infoWhyEn="Used together with Client Secret and Token URL when minting or refreshing tokens."
                              infoWhyFa="برای دریافت یا تمدید توکن دسترسی از Token URL استفاده می‌شود."
                              infoExampleEn="1000.ABCD1234EFGH"
                              infoExampleFa="1000.ABCD1234EFGH"
                            />
                          </label>
                          <input
                            type="text"
                            value={draft.oauthClientId}
                            onChange={(e) => setDraft({ ...draft, oauthClientId: e.target.value })}
                            placeholder="client_id"
                            dir="ltr"
                            className={`${inputCls} font-mono`}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="font-semibold flex items-center gap-1.5">
                              <span>{isEn ? 'Client Secret' : 'کلید Client Secret'}</span>
                              {draft.id && draft.hasExistingOauthClientSecret && !draft.clearOauthClientSecret && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[9px] font-bold">
                                  {isEn ? 'Encrypted' : 'رمزنگاری‌شده'}
                                </span>
                              )}
                            </label>
                            {draft.id && draft.hasExistingOauthClientSecret && (
                              <label className="inline-flex items-center gap-1 text-[10px] cursor-pointer text-rose-400">
                                <input
                                  type="checkbox"
                                  checked={draft.clearOauthClientSecret}
                                  onChange={(e) =>
                                    setDraft({
                                      ...draft,
                                      clearOauthClientSecret: e.target.checked,
                                      oauthClientSecret: e.target.checked ? '' : draft.oauthClientSecret,
                                    })
                                  }
                                />
                                <span>{isEn ? 'Clear' : 'حذف'}</span>
                              </label>
                            )}
                          </div>
                          <div className="relative">
                            <input
                              type={showOauthClientSecret ? 'text' : 'password'}
                              value={draft.oauthClientSecret}
                              disabled={draft.clearOauthClientSecret}
                              autoComplete="new-password"
                              onChange={(e) => setDraft({ ...draft, oauthClientSecret: e.target.value })}
                              placeholder={
                                draft.id && draft.hasExistingOauthClientSecret && !draft.clearOauthClientSecret
                                  ? '•••••••• (keep existing)'
                                  : 'client_secret'
                              }
                              dir="ltr"
                              className={`${inputCls} font-mono pe-10 disabled:opacity-50`}
                            />
                            <button
                              type="button"
                              onClick={() => setShowOauthClientSecret((p) => !p)}
                              className={`absolute end-2.5 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer ${textMuted}`}
                            >
                              {showOauthClientSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <label className="font-semibold flex items-center gap-1.5">
                            <span>{isEn ? 'Token URL' : 'نشانی دریافت توکن (Token URL)'}</span>
                            <FieldInfoTooltip
                              isEn={isEn}
                              isLightMode={isLightMode}
                              title={isEn ? 'OAuth 2.0 Token URL' : 'آدرس Token URL'}
                              infoWhatEn="Authorization server endpoint used for client_credentials or refresh_token exchange."
                              infoWhatFa="آدرس اندپوینت دریافت و تمدید Access Token در سرور OAuth 2.0."
                              infoWhyEn="Allows automatic server-side token retrieval when no static Access Token is entered."
                              infoWhyFa="در صورت نبود Access Token، سرور می‌تواند به‌صورت خودکار توکن را دریافت یا تمدید کند."
                              infoExampleEn="https://accounts.example.com/oauth/v2/token"
                              infoExampleFa="https://accounts.example.com/oauth/v2/token"
                            />
                          </label>
                          <input
                            type="text"
                            value={draft.oauthTokenUrl}
                            onChange={(e) => setDraft({ ...draft, oauthTokenUrl: e.target.value })}
                            placeholder="https://auth.example.com/oauth/token"
                            dir="ltr"
                            className={`${inputCls} font-mono`}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="font-semibold">{isEn ? 'Scope' : 'محدوده دسترسی (Scope)'}</label>
                          <input
                            type="text"
                            value={draft.oauthScope}
                            onChange={(e) => setDraft({ ...draft, oauthScope: e.target.value })}
                            placeholder="SDPOnDemand.requests.ALL"
                            dir="ltr"
                            className={`${inputCls} font-mono`}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="font-semibold flex items-center gap-1.5">
                              <span>{isEn ? 'Access Token' : 'توکن دسترسی (Access Token)'}</span>
                              {draft.id && draft.hasExistingOauthAccessToken && !draft.clearOauthAccessToken && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[9px] font-bold">
                                  {isEn ? 'Encrypted' : 'رمزنگاری‌شده'}
                                </span>
                              )}
                            </label>
                            {draft.id && draft.hasExistingOauthAccessToken && (
                              <label className="inline-flex items-center gap-1 text-[10px] cursor-pointer text-rose-400">
                                <input
                                  type="checkbox"
                                  checked={draft.clearOauthAccessToken}
                                  onChange={(e) =>
                                    setDraft({
                                      ...draft,
                                      clearOauthAccessToken: e.target.checked,
                                      oauthAccessToken: e.target.checked ? '' : draft.oauthAccessToken,
                                    })
                                  }
                                />
                                <span>{isEn ? 'Clear' : 'حذف'}</span>
                              </label>
                            )}
                          </div>
                          <div className="relative">
                            <input
                              type={showOauthAccessToken ? 'text' : 'password'}
                              value={draft.oauthAccessToken}
                              disabled={draft.clearOauthAccessToken}
                              autoComplete="new-password"
                              onChange={(e) => setDraft({ ...draft, oauthAccessToken: e.target.value })}
                              placeholder={
                                draft.id && draft.hasExistingOauthAccessToken && !draft.clearOauthAccessToken
                                  ? '•••••••• (keep existing)'
                                  : 'Optional if Token URL + Client credentials provided'
                              }
                              dir="ltr"
                              className={`${inputCls} font-mono pe-10 disabled:opacity-50`}
                            />
                            <button
                              type="button"
                              onClick={() => setShowOauthAccessToken((p) => !p)}
                              className={`absolute end-2.5 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer ${textMuted}`}
                            >
                              {showOauthAccessToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <label className="font-semibold flex items-center gap-1.5">
                              <span>{isEn ? 'Refresh Token' : 'توکن تمدید (Refresh Token)'}</span>
                              {draft.id && draft.hasExistingOauthRefreshToken && !draft.clearOauthRefreshToken && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[9px] font-bold">
                                  {isEn ? 'Encrypted' : 'رمزنگاری‌شده'}
                                </span>
                              )}
                            </label>
                            {draft.id && draft.hasExistingOauthRefreshToken && (
                              <label className="inline-flex items-center gap-1 text-[10px] cursor-pointer text-rose-400">
                                <input
                                  type="checkbox"
                                  checked={draft.clearOauthRefreshToken}
                                  onChange={(e) =>
                                    setDraft({
                                      ...draft,
                                      clearOauthRefreshToken: e.target.checked,
                                      oauthRefreshToken: e.target.checked ? '' : draft.oauthRefreshToken,
                                    })
                                  }
                                />
                                <span>{isEn ? 'Clear' : 'حذف'}</span>
                              </label>
                            )}
                          </div>
                          <div className="relative">
                            <input
                              type={showOauthRefreshToken ? 'text' : 'password'}
                              value={draft.oauthRefreshToken}
                              disabled={draft.clearOauthRefreshToken}
                              autoComplete="new-password"
                              onChange={(e) => setDraft({ ...draft, oauthRefreshToken: e.target.value })}
                              placeholder={
                                draft.id && draft.hasExistingOauthRefreshToken && !draft.clearOauthRefreshToken
                                  ? '•••••••• (keep existing)'
                                  : 'refresh_token (optional)'
                              }
                              dir="ltr"
                              className={`${inputCls} font-mono pe-10 disabled:opacity-50`}
                            />
                            <button
                              type="button"
                              onClick={() => setShowOauthRefreshToken((p) => !p)}
                              className={`absolute end-2.5 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer ${textMuted}`}
                            >
                              {showOauthRefreshToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Row 4: Health Path, HTTP Method, Presets & Timeout */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="space-y-1.5">
                    <label className="font-semibold flex items-center gap-1.5">
                      <span>{isEn ? 'HTTP Method' : 'متد HTTP'}</span>
                      <FieldInfoTooltip
                        isEn={isEn}
                        isLightMode={isLightMode}
                        title={isEn ? 'HTTP Method' : 'متد HTTP تست'}
                        infoWhatEn="HTTP verb used when sending the Health Check / Test Connection probe."
                        infoWhatFa="متد HTTP (معمولاً GET) هنگام اجرای تست اتصال به اندپوینت سلامت."
                        infoWhyEn="Allows testing both read endpoints (GET) and RPC endpoints (POST) accurately."
                        infoWhyFa="امکان تست دقیق اندپوینت‌های خواندنی (GET) و سرویس‌های RPC (POST) را فراهم می‌کند."
                        infoExampleEn="GET"
                        infoExampleFa="GET"
                      />
                    </label>
                    <select
                      value={draft.healthMethod}
                      onChange={(e) => setDraft({ ...draft, healthMethod: e.target.value as ExternalApiHttpMethod })}
                      dir="ltr"
                      className={`${inputCls} font-mono`}
                    >
                      <option value="GET">GET</option>
                      <option value="POST">POST</option>
                      <option value="PUT">PUT</option>
                      <option value="PATCH">PATCH</option>
                      <option value="HEAD">HEAD</option>
                    </select>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="font-semibold flex items-center gap-1.5">
                        <span>{isEn ? 'Health Check / Test Endpoint Path' : 'مسیر تست اتصال (Endpoint)'}</span>
                        <FieldInfoTooltip
                          isEn={isEn}
                          isLightMode={isLightMode}
                          title={isEn ? 'Endpoint Path' : 'مسیر تست اندپوینت'}
                          infoWhatEn="Relative API endpoint path appended cleanly to Base URL (select a preset or enter a custom path)."
                          infoWhatFa="مسیر نسبی اندپوینت که بدون تغییر دادن Base URL برای تست اتصال فراخوانی می‌شود."
                          infoWhyEn="Verifies reachability, authentication, and permissions against a live endpoint."
                          infoWhyFa="دسترسی شبکه، صحت احراز هویت و مجوزهای اندپوینت مقصد را بررسی می‌کند."
                          infoExampleEn={presetMeta.defaultHealthPath}
                          infoExampleFa={presetMeta.defaultHealthPath}
                        />
                      </label>
                      {draft.provider === 'manageengine_sdp' && (
                        <select
                          aria-label={isEn ? 'ManageEngine API Presets' : 'مسیرهای آماده ManageEngine'}
                          value={
                            MANAGEENGINE_SDP_ENDPOINT_PRESETS.some((p) => p.path === draft.healthPath)
                              ? draft.healthPath
                              : '__custom__'
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val !== '__custom__') {
                              const found = MANAGEENGINE_SDP_ENDPOINT_PRESETS.find((p) => p.path === val);
                              setDraft({
                                ...draft,
                                healthPath: val,
                                healthMethod: found?.method || 'GET',
                              });
                            }
                          }}
                          className={`px-2 py-0.5 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                            isLightMode
                              ? 'bg-teal-50 border-teal-300 text-teal-800'
                              : 'bg-teal-950/50 border-teal-500/40 text-teal-200'
                          }`}
                        >
                          {MANAGEENGINE_SDP_ENDPOINT_PRESETS.map((p) => (
                            <option key={p.id} value={p.path}>
                              {isEn ? `Preset: ${p.labelEn}` : `پیش‌فرض: ${p.labelFa}`}
                            </option>
                          ))}
                          <option value="__custom__">
                            {isEn ? 'Custom Endpoint...' : 'مسیر سفارشی...'}
                          </option>
                        </select>
                      )}
                    </div>
                    <input
                      type="text"
                      value={draft.healthPath}
                      onChange={(e) => setDraft({ ...draft, healthPath: e.target.value })}
                      placeholder={presetMeta.defaultHealthPath}
                      dir="ltr"
                      className={`${inputCls} font-mono`}
                    />
                    {draft.provider === 'fortigate' && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className={`text-[10px] ${textMuted}`}>
                          {isEn ? 'FortiOS Presets:' : 'مسیرهای پیشنهادی FortiOS:'}
                        </span>
                        {[
                          { path: '/api/v2/monitor/system/status', label: 'System Status' },
                          { path: '/api/v2/monitor/system/status?vdom=root', label: 'VDOM root' },
                          { path: '/api/v2/cmdb/system/global', label: 'CMDB Global' },
                        ].map((opt) => (
                          <button
                            key={opt.path}
                            type="button"
                            onClick={() => setDraft({ ...draft, healthPath: opt.path, healthMethod: 'GET' })}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-mono cursor-pointer transition ${
                              draft.healthPath === opt.path
                                ? 'bg-rose-500/20 border-rose-500/40 text-rose-400 font-semibold'
                                : isLightMode
                                ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                    {draft.provider === 'manageengine_sdp' && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className={`text-[10px] ${textMuted}`}>
                          {isEn ? 'ManageEngine API v3 Presets:' : 'مسیرهای آماده SDP v3:'}
                        </span>
                        {MANAGEENGINE_SDP_ENDPOINT_PRESETS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setDraft({ ...draft, healthPath: opt.path, healthMethod: opt.method })}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-mono cursor-pointer transition ${
                              draft.healthPath === opt.path
                                ? 'bg-teal-500/20 border-teal-500/40 text-teal-400 font-semibold'
                                : isLightMode
                                ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {isEn ? opt.labelEn : opt.labelFa}
                          </button>
                        ))}
                      </div>
                    )}
                    {draft.provider === 'imagicle' && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className={`text-[10px] ${textMuted}`}>
                          {isEn ? 'Imagicle Endpoint Presets:' : 'مسیرهای آماده Imagicle:'}
                        </span>
                        {[
                          { path: '/fw/Apps/ApplicationSuite/WebAPI/UsersManagement/Users', label: 'UCX Users (2025.x)' },
                          { path: '/fw/Apps/CallAnalytics/WebAPI/Calls?limit=1', label: 'CallAnalytics REST' },
                          { path: '/fw/Apps/BillyBlue/WebAPI/Calls?limit=1', label: 'BillyBlue REST' },
                          { path: '/fwbib/WsPublicServices.asmx?WSDL', label: 'SOAP WSDL (/fwbib)' },
                          { path: '/fwbib/WsPublicServices.asmx?op=WsGetGroupQueryByCondition', label: 'SOAP Group Query' },
                        ].map((opt) => (
                          <button
                            key={opt.path}
                            type="button"
                            onClick={() => setDraft({ ...draft, healthPath: opt.path, healthMethod: 'GET' })}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-mono cursor-pointer transition ${
                              draft.healthPath === opt.path
                                ? 'bg-sky-500/20 border-sky-500/40 text-sky-400 font-semibold'
                                : isLightMode
                                ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-semibold">
                      {isEn ? 'Timeout (ms)' : 'تایم‌اوت (میلی‌ثانیه)'}
                    </label>
                    <input
                      type="number"
                      min={1000}
                      max={60000}
                      step={500}
                      value={draft.timeoutMs}
                      onChange={(e) => setDraft({ ...draft, timeoutMs: Number(e.target.value) || 15000 })}
                      dir="ltr"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer ${subCardBg}`}
                  >
                    <div className="flex items-center gap-2">
                      <Lock className={`w-4 h-4 ${draft.verifySsl ? 'text-emerald-500' : 'text-amber-500'}`} />
                      <div>
                        <div className="font-semibold flex items-center gap-1">
                          <span>{isEn ? 'Verify SSL/TLS Certificate' : 'بررسی اعتبار گواهی SSL/TLS'}</span>
                          <FieldInfoTooltip
                            isEn={isEn}
                            isLightMode={isLightMode}
                            title={isEn ? 'SSL Verification' : 'بررسی گواهی SSL'}
                            infoWhatEn="Validates the remote HTTPS server certificate chain against system Certificate Authorities."
                            infoWhatFa="زنجیره اعتبار گواهی HTTPS سرور مقصد را بررسی می‌کند."
                            infoWhyEn="Disable for internal appliances (such as FortiGate or vCenter on private LAN) that use self-signed factory certificates."
                            infoWhyFa="برای تجهیزاتی مثل فورتی‌گیت در شبکه داخلی که گواهی Self-Signed دارند، غیرفعال کردن این گزینه از خطای اتصال جلوگیری می‌کند."
                            infoExampleEn="OFF for internal FortiGate self-signed cert; ON for public CA."
                            infoExampleFa="خاموش برای گواهی Self-Signed فورتی‌گیت؛ روشن برای گواهی معتبر عمومی."
                          />
                        </div>
                        <div className={`text-[11px] ${textMuted}`}>
                          {draft.verifySsl
                            ? isEn
                              ? 'Strict CA trust required'
                              : 'نیازمند گواهی معتبر CA'
                            : isEn
                            ? 'Self-signed internal appliance certs accepted'
                            : 'پذیرش گواهی Self-Signed تجهیزات داخلی'}
                        </div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.verifySsl}
                      onChange={(e) => setDraft({ ...draft, verifySsl: e.target.checked })}
                      className="w-4 h-4 accent-indigo-600 cursor-pointer"
                    />
                  </label>

                  <label
                    className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer ${subCardBg}`}
                  >
                    <div className="flex items-center gap-2">
                      <Power className={`w-4 h-4 ${draft.enabled ? 'text-emerald-500' : 'text-slate-400'}`} />
                      <div>
                        <div className="font-semibold">
                          {isEn ? 'Connector Enabled' : 'وضعیت فعال بودن API'}
                        </div>
                        <div className={`text-[11px] ${textMuted}`}>
                          {draft.enabled
                            ? isEn
                              ? 'Available for panel modules'
                              : 'در دسترس برای ماژول‌های پنل'
                            : isEn
                            ? 'Temporarily paused'
                            : 'به‌طور موقت غیرفعال'}
                        </div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.enabled}
                      onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
                      className="w-4 h-4 accent-emerald-600 cursor-pointer"
                    />
                  </label>
                </div>

                {/* Custom Headers */}
                <div className={`p-4 rounded-xl border space-y-3 ${subCardBg}`}>
                  <div className="flex items-center justify-between">
                    <div className="font-semibold flex items-center gap-1.5">
                      <span>{isEn ? 'Default HTTP Headers (Optional)' : 'هدرهای پیش‌فرض HTTP (اختیاری)'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          defaultHeaders: [...draft.defaultHeaders, { key: '', value: '' }],
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-400 font-semibold text-[11px] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{isEn ? 'Add Header' : 'افزودن هدر'}</span>
                    </button>
                  </div>

                  {draft.defaultHeaders.length === 0 ? (
                    <div className={`text-[11px] ${textMuted}`}>
                      {isEn ? 'No custom headers configured.' : 'هدر سفارشی تعریف نشده است.'}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {draft.defaultHeaders.map((h, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={h.key}
                            onChange={(e) => {
                              const next = [...draft.defaultHeaders];
                              next[idx] = { ...next[idx], key: e.target.value };
                              setDraft({ ...draft, defaultHeaders: next });
                            }}
                            placeholder="Header-Name"
                            dir="ltr"
                            className={`${inputCls} font-mono flex-1`}
                          />
                          <input
                            type="text"
                            value={h.value}
                            onChange={(e) => {
                              const next = [...draft.defaultHeaders];
                              next[idx] = { ...next[idx], value: e.target.value };
                              setDraft({ ...draft, defaultHeaders: next });
                            }}
                            placeholder="Header-Value"
                            dir="ltr"
                            className={`${inputCls} font-mono flex-1`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                defaultHeaders: draft.defaultHeaders.filter((_, i) => i !== idx),
                              })
                            }
                            className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Tags & Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="font-semibold">
                      {isEn ? 'Tags (comma-separated)' : 'برچسب‌ها (با ویرگول جدا شود)'}
                    </label>
                    <input
                      type="text"
                      value={draft.tagsText}
                      onChange={(e) => setDraft({ ...draft, tagsText: e.target.value })}
                      placeholder={isEn ? 'firewall, hq, production' : 'firewall, hq, datacenter'}
                      className={inputCls}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="font-semibold">
                      {isEn ? 'Notes / Intended Usage' : 'توضیحات و کاربرد'}
                    </label>
                    <input
                      type="text"
                      value={draft.description}
                      onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                      placeholder={
                        isEn
                          ? 'e.g. Read/manage firewall policies & address objects'
                          : 'مثال: مدیریت پالیسی‌ها و گرفتن وضعیت فورتی‌گیت شعبه مرکزی'
                      }
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Modal Footer */}
                <div
                  className={`pt-4 border-t flex flex-wrap items-center justify-between gap-3 ${
                    isLightMode ? 'border-slate-200' : 'border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    disabled={testingDraft || saving}
                    onClick={handleTestDraft}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                      isLightMode
                        ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800'
                        : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300'
                    }`}
                  >
                    {testingDraft ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{isEn ? 'Test Connection' : 'تست اتصال قبل از ذخیره'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saving || testingDraft}
                      onClick={() => setIsModalOpen(false)}
                      className={`px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                        isLightMode
                          ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {isEn ? 'Cancel' : 'انصراف'}
                    </button>
                    <button
                      type="submit"
                      disabled={saving || testingDraft}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white text-xs font-bold shadow-md cursor-pointer disabled:opacity-50"
                    >
                      {saving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {draft.id
                          ? isEn
                            ? 'Save Changes'
                            : 'ذخیره تغییرات'
                          : isEn
                          ? 'Save API Connector'
                          : 'ثبت در دیتابیس'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Delete Confirmation Modal (Constrained above footer bottom-8) */}
      {deleteTarget &&
        createPortal(
          <div
            className="fixed top-0 left-0 right-0 bottom-8 z-[99990] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            onClick={() => !deleting && setDeleteTarget(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
                isLightMode
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-slate-700 text-slate-100'
              }`}
            >
              <div
                className={`px-5 py-3.5 border-b flex items-center justify-between ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-rose-500" />
                  <h4 className="text-sm font-bold">
                    {isEn ? 'Delete External API Connector?' : 'حذف کانکتور API؟'}
                  </h4>
                </div>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 text-xs space-y-2">
                <p>
                  {isEn
                    ? `Are you sure you want to permanently remove "${deleteTarget.name}" (${deleteTarget.slug}) and its encrypted secret from the database?`
                    : `آیا از حذف دائمی کانکتور «${deleteTarget.name}» (شناسه ${deleteTarget.slug}) و توکن رمزنگاری‌شده آن از دیتابیس اطمینان دارید؟`}
                </p>
              </div>
              <div
                className={`px-5 py-3 border-t flex items-center justify-end gap-2 ${
                  isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}
              >
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className={`px-3.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-700'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  {isEn ? 'Cancel' : 'انصراف'}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  <span>{isEn ? 'Delete Permanently' : 'حذف دائمی'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
