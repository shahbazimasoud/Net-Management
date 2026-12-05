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
} from 'lucide-react';
import {
  ExternalApiAuthType,
  ExternalApiHeaderPair,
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
  defaultHealthPath: string;
  placeholderUrl: string;
  badgeColor: string;
}

const PROVIDER_PRESETS: ProviderPresetMeta[] = [
  {
    id: 'fortigate',
    labelEn: 'FortiGate (FortiOS 6.x & 7.x REST)',
    labelFa: 'فایروال فورتی‌گیت (FortiOS 6.x و 7.x)',
    defaultAuthType: 'bearer',
    defaultHeaderName: 'Authorization',
    defaultHealthPath: '/api/v2/monitor/system/status',
    placeholderUrl: 'https://192.168.1.99:8443',
    badgeColor: 'rose',
  },
  {
    id: 'fortimanager',
    labelEn: 'FortiManager (JSON-RPC)',
    labelFa: 'فورتی‌منیجر (FortiManager)',
    defaultAuthType: 'bearer',
    defaultHeaderName: 'Authorization',
    defaultHealthPath: '/jsonrpc',
    placeholderUrl: 'https://192.168.1.98',
    badgeColor: 'orange',
  },
  {
    id: 'mikrotik_rest',
    labelEn: 'MikroTik RouterOS v7 REST',
    labelFa: 'میکروتیک REST API',
    defaultAuthType: 'basic',
    defaultHeaderName: 'Authorization',
    defaultHealthPath: '/rest/system/resource',
    placeholderUrl: 'https://10.0.0.1',
    badgeColor: 'sky',
  },
  {
    id: 'zabbix',
    labelEn: 'Zabbix API',
    labelFa: 'مانیتورینگ Zabbix',
    defaultAuthType: 'bearer',
    defaultHeaderName: 'Authorization',
    defaultHealthPath: '/api_jsonrpc.php',
    placeholderUrl: 'https://zabbix.company.local',
    badgeColor: 'red',
  },
  {
    id: 'prtg',
    labelEn: 'PRTG Network Monitor',
    labelFa: 'مانیتورینگ PRTG',
    defaultAuthType: 'api_key_query',
    defaultHeaderName: 'apitoken',
    defaultHealthPath: '/api/table.json?content=sensors&count=1',
    placeholderUrl: 'https://prtg.company.local',
    badgeColor: 'indigo',
  },
  {
    id: 'vmware_vcenter',
    labelEn: 'VMware vCenter / ESXi',
    labelFa: 'مجازی‌ساز VMware vCenter',
    defaultAuthType: 'api_key_header',
    defaultHeaderName: 'vmware-api-session-id',
    defaultHealthPath: '/api/appliance/health/system',
    placeholderUrl: 'https://vcenter.company.local',
    badgeColor: 'cyan',
  },
  {
    id: 'manageengine_sdp',
    labelEn: 'ManageEngine ServiceDesk Plus (REST API v3)',
    labelFa: 'تیکتینگ ManageEngine ServiceDesk Plus (API v3)',
    defaultAuthType: 'api_key_header',
    defaultHeaderName: 'authtoken',
    defaultHealthPath: '/api/v3/requests',
    placeholderUrl: 'https://servicedesk.company.local:8080',
    badgeColor: 'teal',
  },
  {
    id: 'jira_itsm',
    labelEn: 'Jira / HelpDesk ITSM',
    labelFa: 'سیستم تیکتینگ Jira / ITSM',
    defaultAuthType: 'bearer',
    defaultHeaderName: 'Authorization',
    defaultHealthPath: '/rest/api/2/serverInfo',
    placeholderUrl: 'https://jira.company.local',
    badgeColor: 'blue',
  },
  {
    id: 'custom_rest',
    labelEn: 'Custom REST / HTTPS API',
    labelFa: 'سرویس REST / HTTPS سفارشی',
    defaultAuthType: 'bearer',
    defaultHeaderName: 'Authorization',
    defaultHealthPath: '/',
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
    default:
      return <Globe className={className} />;
  }
}

function getAuthLabel(authType: ExternalApiAuthType, isEn: boolean): string {
  switch (authType) {
    case 'bearer':
      return isEn ? 'Bearer Token' : 'توکن Bearer';
    case 'api_key_header':
      return isEn ? 'API Key (Header)' : 'کلید در هدر (API Key)';
    case 'api_key_query':
      return isEn ? 'API Key (Query Param)' : 'کلید در پارامتر URL';
    case 'basic':
      return isEn ? 'Basic Auth (User/Pass)' : 'احراز هویت Basic';
    case 'none':
      return isEn ? 'No Auth' : 'بدون احراز هویت';
    default:
      return authType;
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
  username: string;
  secret: string;
  hasExistingSecret: boolean;
  clearSecret: boolean;
  verifySsl: boolean;
  timeoutMs: number;
  enabled: boolean;
  healthPath: string;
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
    username: '',
    secret: '',
    hasExistingSecret: false,
    clearSecret: false,
    verifySsl: provider === 'fortigate' || provider === 'fortimanager' || provider === 'vmware_vcenter' ? false : true,
    timeoutMs: 15000,
    enabled: true,
    healthPath: preset.defaultHealthPath,
    defaultHeaders: [{ key: 'Accept', value: 'application/json' }],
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
      headerName: item.headerName || 'Authorization',
      username: item.username || '',
      secret: '',
      hasExistingSecret: item.hasSecret,
      clearSecret: false,
      verifySsl: item.verifySsl,
      timeoutMs: item.timeoutMs || 15000,
      enabled: item.enabled,
      healthPath: item.healthPath || '',
      defaultHeaders: Array.isArray(item.defaultHeaders) ? item.defaultHeaders : [],
      tagsText: (item.tags || []).join(', '),
      description: item.description || '',
    });
    setShowSecretInput(false);
    setModalError(null);
    setDraftTestResult(null);
    setIsModalMinimized(false);
    setIsModalOpen(true);
  };

  const handleProviderChange = (nextProvider: ExternalApiProvider) => {
    const preset = getProviderMeta(nextProvider);
    setDraft((prev) => {
      // Only auto-apply preset defaults when creating a new record and fields are still empty or unchanged
      if (prev.id) {
        return { ...prev, provider: nextProvider };
      }
      return {
        ...prev,
        provider: nextProvider,
        authType: preset.defaultAuthType,
        headerName: preset.defaultHeaderName,
        healthPath: preset.defaultHealthPath,
        verifySsl:
          nextProvider === 'fortigate' ||
          nextProvider === 'fortimanager' ||
          nextProvider === 'vmware_vcenter'
            ? false
            : true,
      };
    });
  };

  const normalizeDraftUrl = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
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
        username: draft.username.trim(),
        secret: draft.secret || undefined,
        clearSecret: draft.clearSecret,
        verifySsl: draft.verifySsl,
        timeoutMs: Number(draft.timeoutMs) || 15000,
        defaultHeaders: draft.defaultHeaders.filter((h) => h.key.trim()),
        healthPath: draft.healthPath.trim(),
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
      headerName: draft.headerName.trim() || 'Authorization',
      username: draft.username.trim(),
      ...(draft.secret ? { secret: draft.secret } : {}),
      ...(draft.clearSecret ? { clearSecret: true } : {}),
      verifySsl: draft.verifySsl,
      timeoutMs: Math.min(60000, Math.max(1000, Number(draft.timeoutMs) || 15000)),
      enabled: draft.enabled,
      defaultHeaders: draft.defaultHeaders.filter((h) => h.key.trim()),
      healthPath: draft.healthPath.trim(),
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
                          {item.baseUrl}
                          {item.healthPath ? (
                            <span className={textMuted}>{item.healthPath}</span>
                          ) : null}
                        </span>

                        <span className={`inline-flex items-center gap-1 ${textMuted}`}>
                          <KeyRound className="w-3 h-3 text-amber-500" />
                          {getAuthLabel(item.authType, isEn)}
                          {item.username ? (
                            <span className="font-mono text-[10px] opacity-85">
                              • {item.username}
                            </span>
                          ) : null}
                          {item.hasSecret && (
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
                    className={`p-3.5 rounded-xl border space-y-1 ${
                      draftTestResult.success
                        ? isLightMode
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
                        : isLightMode
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      {draftTestResult.success ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
                      )}
                      <span>{isEn ? draftTestResult.message : draftTestResult.messageFa}</span>
                    </div>
                    <div className={`text-[11px] font-mono break-all ${textMuted}`}>
                      URL: {draftTestResult.testedUrl}
                    </div>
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

                {/* Row 1: Provider & Name & Slug */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="font-semibold flex items-center gap-1.5">
                      <span>{isEn ? 'Service / Device Provider' : 'نوع سرویس یا تجهیز (Provider)'}</span>
                      <FieldInfoTooltip
                        isEn={isEn}
                        isLightMode={isLightMode}
                        title={isEn ? 'API Provider' : 'نوع سرویس API'}
                        infoWhatEn="Identifies the target platform type (e.g., FortiGate FortiOS REST API, FortiManager, MikroTik REST, Zabbix, or Custom REST)."
                        infoWhatFa="نوع پلتفرم یا تجهیز مقصد (مانند فایروال FortiGate، فورتی‌منیجر، میکروتیک، زبیکس یا REST سفارشی) را مشخص می‌کند."
                        infoWhyEn="Future pages (such as a dedicated FortiGate page) filter connectors by Provider and apply provider-specific endpoint schemas."
                        infoWhyFa="ماژول‌های بعدی پنل (مانند صفحه اختصاصی فورتی‌گیت) بر اساس این نوع، کانکتورهای مرتبط را به‌صورت خودکار شناسایی می‌کنند."
                        infoExampleEn="FortiGate (FortiOS REST)"
                        infoExampleFa="FortiGate (فایروال فورتی‌گیت)"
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
                      placeholder={isEn ? 'e.g. Core FortiGate 200F HQ' : 'مثال: فایروال مرکزی FortiGate HQ'}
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
                        infoWhyFa="حتی در صورت تغییر نام فارسی یا نمایشی سرویس در آینده، ارتباط صفحات با این شناسه ثابت و پایدار باقی می‌ماند."
                        infoExampleEn="fortigate-hq (leave blank to auto-generate)"
                        infoExampleFa="fortigate-hq (در صورت خالی بودن خودکار ساخته می‌شود)"
                      />
                    </label>
                    <input
                      type="text"
                      value={draft.slug}
                      onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                      placeholder="fortigate-hq"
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
                        infoWhatEn="IP address (with optional port) or full http/https URL of the target appliance without API paths."
                        infoWhatFa="آدرس IP (به‌همراه پورت در صورت نیاز) یا نشانی کامل http/https فایروال یا سرور مقصد بدون مسیر اندپوینت."
                        infoWhyEn="If you enter only an IP (e.g. 192.168.10.1 or 192.168.10.1:8443), the panel automatically connects via HTTPS."
                        infoWhyFa="اگر فقط IP وارد کنید (مثلاً 192.168.10.1 یا 192.168.10.1:8443)، پنل به‌صورت خودکار پروتکل https:// را به ابتدای آن اضافه می‌کند."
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
                          ? 'Keep Auth Method = Bearer Token: the panel tries modern Bearer header (FortiOS 7.x) first and automatically falls back to ?access_token= for FortiOS < 7.0 (e.g. 6.4.15).'
                          : 'روش احراز هویت را روی Bearer Token بگذارید: پنل ابتدا Bearer (مخصوص FortiOS 7.x) را می‌زند و برای نسخه‌های زیر ۷ (مثل 6.4.15) به‌صورت خودکار به ?access_token= سوئیچ می‌کند.'}
                      </li>
                      <li>
                        {isEn
                          ? 'Self-Signed SSL certs are accepted when "Verify SSL/TLS Certificate" is OFF (with automatic legacy TLS fallback for older FortiOS).'
                          : 'گواهی‌های Self-Signed با خاموش بودن گزینه «بررسی گواهی SSL» به‌صورت خودکار (حتی با TLS نسخه‌های قدیمی‌تر) پذیرفته می‌شوند.'}
                      </li>
                      <li>
                        {isEn
                          ? 'Verify this panel server IP is permitted in Trusted Hosts on the FortiGate REST API Admin user.'
                          : 'مطمئن شوید IP همین سرور پنل در بخش Trusted Hosts کاربر REST API Admin روی فورتی‌گیت مجاز شده باشد.'}
                      </li>
                    </ul>
                  </div>
                )}

                {/* ManageEngine ServiceDesk Plus (API v3) Guidance Banner */}
                {draft.provider === 'manageengine_sdp' && (
                  <div
                    className={`p-3.5 rounded-xl border text-[11px] space-y-2 ${
                      isLightMode
                        ? 'bg-teal-50/80 border-teal-200 text-teal-950'
                        : 'bg-teal-950/25 border-teal-500/30 text-teal-100'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs">
                      <Ticket className="w-4 h-4 text-teal-500 shrink-0" />
                      <span>
                        {isEn
                          ? 'ManageEngine ServiceDesk Plus (REST API v3) Setup'
                          : 'راهنمای اتصال به ManageEngine ServiceDesk Plus (API v3)'}
                      </span>
                    </div>
                    <ul className="space-y-1 list-disc list-inside opacity-90 leading-relaxed">
                      <li>
                        {isEn
                          ? 'On-Premise SDP: keep Auth Method = API Key (Header) with Header Name "authtoken" and paste your Technician API Key. (For SDP Cloud OAuth, use Bearer Token).'
                          : 'در نسخه On-Premise: روش احراز هویت را روی «کلید در هدر (API Key)» با نام هدر authtoken بگذارید و کلید Technician Key را وارد کنید. (در نسخه Cloud از Bearer Token استفاده کنید).'}
                      </li>
                      <li>
                        {isEn
                          ? 'Enter only the server root in Base URL (e.g. https://servicedesk.company.local:8080) without appending /api/v3.'
                          : 'در فیلد آدرس پایه فقط آدرس اصلی سرور (مثل https://servicedesk.company.local:8080) را بدون /api/v3 وارد نمایید.'}
                      </li>
                      <li>
                        {isEn
                          ? 'Turn OFF "Verify SSL/TLS Certificate" if your internal ServiceDesk server uses a self-signed or internal CA certificate.'
                          : 'اگر سرور ServiceDesk دارای گواهی Self-Signed یا داخلی است، تیک «بررسی اعتبار گواهی SSL/TLS» را بردارید.'}
                      </li>
                    </ul>
                  </div>
                )}

                {/* Row 3: Auth Type & Header/Param & Username/Secret */}
                <div className={`p-4 rounded-xl border space-y-4 ${subCardBg}`}>
                  <div className="flex items-center gap-2 font-bold text-xs">
                    <KeyRound className="w-4 h-4 text-amber-500" />
                    <span>{isEn ? 'Authentication & Encrypted Credentials' : 'تنظیمات احراز هویت و توکن امنیتی'}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="font-semibold flex items-center gap-1.5">
                        <span>{isEn ? 'Authentication Method' : 'روش احراز هویت'}</span>
                        <FieldInfoTooltip
                          isEn={isEn}
                          isLightMode={isLightMode}
                          title={isEn ? 'Auth Method' : 'روش احراز هویت'}
                          infoWhatEn="How the panel attaches credentials when calling this API (Bearer header, custom API-Key header, URL query param, Basic Auth, or None)."
                          infoWhatFa="نحوه ارسال توکن یا رمز عبور در هر درخواست (هدر Bearer، هدر اختصاصی API Key، پارامتر Query، احراز هویت Basic یا بدون احراز هویت)."
                          infoWhyEn="FortiGate REST API Admins typically use Bearer Token in the Authorization header (or ?access_token= query parameter on older FortiOS)."
                          infoWhyFa="برای FortiGate مدرن معمولاً از Bearer Token و در برخی سرویس‌های دیگر از هدر X-API-Key یا Basic استفاده می‌شود."
                          infoExampleEn="Bearer Token for FortiOS v7+"
                          infoExampleFa="Bearer Token برای FortiOS 7+"
                        />
                      </label>
                      <select
                        value={draft.authType}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            authType: e.target.value as ExternalApiAuthType,
                            headerName:
                              e.target.value === 'api_key_header'
                                ? draft.provider === 'manageengine_sdp'
                                  ? 'authtoken'
                                  : 'X-API-Key'
                                : e.target.value === 'api_key_query'
                                ? draft.provider === 'prtg'
                                  ? 'apitoken'
                                  : 'access_token'
                                : 'Authorization',
                          })
                        }
                        className={inputCls}
                      >
                        <option value="bearer">{getAuthLabel('bearer', isEn)}</option>
                        <option value="api_key_header">{getAuthLabel('api_key_header', isEn)}</option>
                        <option value="api_key_query">{getAuthLabel('api_key_query', isEn)}</option>
                        <option value="basic">{getAuthLabel('basic', isEn)}</option>
                        <option value="none">{getAuthLabel('none', isEn)}</option>
                      </select>
                    </div>

                    {(draft.authType === 'api_key_header' || draft.authType === 'api_key_query') && (
                      <div className="space-y-1.5">
                        <label className="font-semibold">
                          {draft.authType === 'api_key_header'
                            ? isEn
                              ? 'Header Name'
                              : 'نام هدر HTTP'
                            : isEn
                            ? 'Query Parameter Name'
                            : 'نام پارامتر Query'}
                        </label>
                        <input
                          type="text"
                          value={draft.headerName}
                          onChange={(e) => setDraft({ ...draft, headerName: e.target.value })}
                          placeholder={
                            draft.authType === 'api_key_header'
                              ? draft.provider === 'manageengine_sdp'
                                ? 'authtoken'
                                : 'X-API-Key'
                              : 'access_token'
                          }
                          dir="ltr"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    )}

                    {(draft.authType === 'basic' ||
                      draft.provider === 'fortigate' ||
                      draft.provider === 'fortimanager') && (
                      <div className="space-y-1.5">
                        <label className="font-semibold flex items-center gap-1.5">
                          <span>
                            {draft.provider === 'fortigate' || draft.provider === 'fortimanager'
                              ? isEn
                                ? 'REST API Admin Username'
                                : 'نام کاربری ادمین API'
                              : isEn
                              ? 'API Username'
                              : 'نام کاربری API'}
                          </span>
                          <FieldInfoTooltip
                            isEn={isEn}
                            isLightMode={isLightMode}
                            title={isEn ? 'API Username' : 'نام کاربری API'}
                            infoWhatEn="The REST API Admin account name configured on FortiGate (or username for Basic Authentication)."
                            infoWhatFa="نام کاربری ادمین REST API تعریف‌شده روی فورتی‌گیت (یا نام کاربری در حالت Basic Auth)."
                            infoWhyEn="Stored alongside the encrypted API Key for audit traceability and FortiOS administrator identification."
                            infoWhyFa="برای شناسایی دقیق کاربر API در فورتی‌گیت، مستندسازی و ممیزی در کنار توکن رمزنگاری‌شده ذخیره می‌شود."
                            infoExampleEn="nettopology-api"
                            infoExampleFa="nettopology-api"
                          />
                        </label>
                        <input
                          type="text"
                          value={draft.username}
                          onChange={(e) => setDraft({ ...draft, username: e.target.value })}
                          placeholder="nettopology-api"
                          dir="ltr"
                          className={`${inputCls} font-mono`}
                        />
                      </div>
                    )}
                  </div>

                  {draft.authType !== 'none' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="font-semibold flex items-center gap-1.5">
                          <span>
                            {draft.authType === 'basic'
                              ? isEn
                                ? 'Password / Secret'
                                : 'رمز عبور'
                              : isEn
                              ? 'API Token / Secret Key'
                              : 'توکن یا کلید API'}
                          </span>
                          {draft.id && draft.hasExistingSecret && !draft.clearSecret && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-bold">
                              {isEn ? 'Stored Encrypted (AES-256-GCM)' : 'ذخیره شده با رمزنگاری'}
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
                            <span>{isEn ? 'Clear stored secret' : 'حذف توکن ذخیره‌شده'}</span>
                          </label>
                        )}
                      </div>

                      <div className="relative">
                        <input
                          type={showSecretInput ? 'text' : 'password'}
                          value={draft.secret}
                          disabled={draft.clearSecret}
                          onChange={(e) => setDraft({ ...draft, secret: e.target.value })}
                          placeholder={
                            draft.id && draft.hasExistingSecret && !draft.clearSecret
                              ? isEn
                                ? 'Leave blank to keep existing encrypted token unchanged'
                                : 'برای حفظ توکن قبلی، این فیلد را خالی بگذارید'
                              : isEn
                              ? 'Paste API token or password (will be encrypted immediately)...'
                              : 'توکن یا کلید API را وارد کنید (بلافاصله رمزنگاری می‌شود)...'
                          }
                          dir="ltr"
                          className={`${inputCls} font-mono pe-10 disabled:opacity-50`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecretInput((p) => !p)}
                          className={`absolute end-2.5 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer ${textMuted}`}
                        >
                          {showSecretInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Row 4: Health Path, Timeout, SSL & Enabled Toggles */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="font-semibold flex items-center gap-1.5">
                      <span>{isEn ? 'Health Check / Test Path' : 'مسیر تست اتصال (Health Endpoint)'}</span>
                      <FieldInfoTooltip
                        isEn={isEn}
                        isLightMode={isLightMode}
                        title={isEn ? 'Health Path' : 'مسیر تست سلامت'}
                        infoWhatEn="Relative GET endpoint path appended to Base URL when clicking Test Connection."
                        infoWhatFa="مسیر نسبی (با متد GET) که هنگام زدن دکمه «تست اتصال» به انتهای آدرس پایه اضافه و بررسی می‌شود."
                        infoWhyEn="Verifies both network reachability and API token validity against a real read-only endpoint."
                        infoWhyFa="هم دسترسی شبکه‌ای و هم معتبر بودن توکن را با یک درخواست واقعی فقط‌خواندنی بررسی می‌کند."
                        infoExampleEn={presetMeta.defaultHealthPath}
                        infoExampleFa={presetMeta.defaultHealthPath}
                      />
                    </label>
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
                          {isEn ? 'FortiOS 7 Presets:' : 'مسیرهای پیشنهادی FortiOS 7:'}
                        </span>
                        {[
                          { path: '/api/v2/monitor/system/status', label: 'System Status' },
                          { path: '/api/v2/monitor/system/status?vdom=root', label: 'VDOM root' },
                          { path: '/api/v2/cmdb/system/global', label: 'CMDB Global' },
                        ].map((opt) => (
                          <button
                            key={opt.path}
                            type="button"
                            onClick={() => setDraft({ ...draft, healthPath: opt.path })}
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
                          {isEn ? 'ServiceDesk Plus v3 Presets:' : 'مسیرهای پیشنهادی SDP API v3:'}
                        </span>
                        {[
                          { path: '/api/v3/requests', label: 'Requests' },
                          { path: '/api/v3/technicians', label: 'Technicians' },
                          { path: '/api/v3/departments', label: 'Departments' },
                          { path: '/api/v3/categories', label: 'Categories' },
                        ].map((opt) => (
                          <button
                            key={opt.path}
                            type="button"
                            onClick={() => setDraft({ ...draft, healthPath: opt.path })}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-mono cursor-pointer transition ${
                              draft.healthPath === opt.path
                                ? 'bg-teal-500/20 border-teal-500/40 text-teal-400 font-semibold'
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
                      {isEn ? 'Request Timeout (ms)' : 'تایم‌اوت درخواست (میلی‌ثانیه)'}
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
