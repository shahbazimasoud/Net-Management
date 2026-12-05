import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Home,
  RefreshCw,
  ShieldAlert,
  Activity,
  ServerCrash,
  RouteOff,
  Clock,
  Server,
} from 'lucide-react';
import { useLanguage } from '../../i18n';

export type HttpErrorCode = 403 | 404 | 500 | 502 | 503 | 504;

export interface HttpErrorPageProps {
  statusCode?: HttpErrorCode | number;
  requestedPath?: string;
  errorTitle?: string;
  errorMessage?: string;
  errorDetails?: string;
  errorTimestamp?: string;
  isLightMode?: boolean;
  forceLanguage?: 'en' | 'fa';
  onGoHome?: () => void;
  onGoBack?: () => void;
  onRetry?: () => void | Promise<void>;
  showCodeSwitcher?: boolean;
  onSelectStatusCode?: (code: HttpErrorCode) => void;
  compactMode?: boolean;
}

interface ErrorSpec {
  code: HttpErrorCode;
  httpReason: string;
  accentHex: string;
  accentSecondaryHex: string;
  badgeTextClass: string;
  ctaBgClass: string;
  glowRgba: string;
  titleEn: string;
  titleFa: string;
  subtitleEn: string;
  subtitleFa: string;
  hintsEn: string[];
  hintsFa: string[];
  upstreamEn: string;
  upstreamFa: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const HTTP_ERROR_SPECS: Record<HttpErrorCode, ErrorSpec> = {
  404: {
    code: 404,
    httpReason: 'NOT FOUND',
    accentHex: '#06b6d4',
    accentSecondaryHex: '#38bdf8',
    badgeTextClass: 'text-cyan-400',
    ctaBgClass: 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-cyan-600/25',
    glowRgba: 'rgba(6, 182, 212, 0.16)',
    titleEn: 'Route Not Found in Topology',
    titleFa: 'مسیر درخواستی در شبکه یافت نشد',
    subtitleEn:
      'The requested endpoint or interface path does not match any active route on this management server.',
    subtitleFa:
      'نشانی یا مسیر واردشده با هیچ‌یک از صفحات یا درگاه‌های فعال این سرور مدیریتی مطابقت ندارد.',
    hintsEn: [
      'Verify the URL spelling or remove outdated bookmarks.',
      'Return to the primary dashboard to navigate active views.',
    ],
    hintsFa: [
      'املای نشانی را بررسی کنید یا بوکمارک‌های قدیمی را به‌روزرسانی نمایید.',
      'برای دسترسی به بخش‌های معتبر به داشبورد اصلی بازگردید.',
    ],
    upstreamEn: 'EDGE_ROUTER · ROUTE_MISS',
    upstreamFa: 'مسیریاب لبه · مسیر نامعتبر',
    icon: RouteOff,
  },
  502: {
    code: 502,
    httpReason: 'BAD GATEWAY',
    accentHex: '#f59e0b',
    accentSecondaryHex: '#fb923c',
    badgeTextClass: 'text-amber-400',
    ctaBgClass: 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-600/25',
    glowRgba: 'rgba(245, 158, 11, 0.16)',
    titleEn: 'Bad Gateway · Upstream Link Interrupted',
    titleFa: 'اختلال دروازه (502) · قطع ارتباط موقت با هسته سرویس',
    subtitleEn:
      'The reverse proxy could not receive a valid handshake from the upstream application or topology engine.',
    subtitleFa:
      'پروکسی دروازه نتوانست پاسخ معتبری از سرویس پشتیبان یا موتور پردازش شبکه دریافت کند.',
    hintsEn: [
      'Upstream Node.js or Python worker may be restarting cleanly.',
      'Run a live health probe below to verify recovery in real time.',
    ],
    hintsFa: [
      'ممکن است سرویس پشتیبان در حال راه‌اندازی مجدد یا بارگذاری آپدیت باشد.',
      'با دکمه بررسی زنده، وضعیت بازیابی دروازه و ارتباط سرور را هم‌اکنون تست کنید.',
    ],
    upstreamEn: 'REVERSE_PROXY · UPSTREAM_502',
    upstreamFa: 'پروکسی دروازه · خطای آپستریم ۵۰۲',
    icon: ServerCrash,
  },
  503: {
    code: 503,
    httpReason: 'SERVICE UNAVAILABLE',
    accentHex: '#6366f1',
    accentSecondaryHex: '#38bdf8',
    badgeTextClass: 'text-indigo-400',
    ctaBgClass: 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/25',
    glowRgba: 'rgba(99, 102, 241, 0.16)',
    titleEn: 'Service Temporarily Unavailable',
    titleFa: 'سرویس موقتاً در حال آماده‌سازی یا نگهداری است',
    subtitleEn:
      'Core engines are warming up telemetry pools or performing controlled maintenance.',
    subtitleFa:
      'موتورهای مرکزی سامانه در حال آماده‌سازی مخازن تلمتری یا انجام عملیات نگهداری هستند.',
    hintsEn: [
      'PostgreSQL or backend workers are synchronizing state.',
      'Automatic retry probe checks service readiness every few seconds.',
    ],
    hintsFa: [
      'سرویس‌های پایگاه داده یا پردازشگرها در حال همگام‌سازی وضعیت اولیه هستند.',
      'بررسی زنده سلامت به محض آماده‌شدن کامل، امکان ورود مجدد را فعال می‌کند.',
    ],
    upstreamEn: 'CLUSTER_POOL · WARMING_UP',
    upstreamFa: 'کلاستر مرکزی · در حال آماده‌سازی',
    icon: Server,
  },
  500: {
    code: 500,
    httpReason: 'INTERNAL SERVER ERROR',
    accentHex: '#f43f5e',
    accentSecondaryHex: '#fb7185',
    badgeTextClass: 'text-rose-400',
    ctaBgClass: 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/25',
    glowRgba: 'rgba(244, 63, 94, 0.16)',
    titleEn: 'Internal Processing Exception',
    titleFa: 'خطای غیرمنتظره در پردازش داخلی سیستم',
    subtitleEn:
      'An unexpected runtime condition interrupted the current execution pipeline. Protective isolation kept session data safe.',
    subtitleFa:
      'یک وضعیت غیرمنتظره اجرای عملیات فعلی را متوقف کرد. لایه محافظ سیستم از داده‌های نشست محافظت کرده است.',
    hintsEn: [
      'Retry the operation or reload the clean application shell.',
      'Copy the technical trace below if reporting to infrastructure ops.',
    ],
    hintsFa: [
      'عملیات را مجدداً امتحان کنید یا صفحه را از ریشه بارگذاری نمایید.',
      'در صورت تکرار، ردیابی فنی زیر را برای تیم عملیات کپی و ارسال کنید.',
    ],
    upstreamEn: 'RUNTIME_GUARD · FAULT_ISOLATED',
    upstreamFa: 'حفاظ اجرا · ایزوله‌سازی خطا',
    icon: Activity,
  },
  403: {
    code: 403,
    httpReason: 'FORBIDDEN',
    accentHex: '#ef4444',
    accentSecondaryHex: '#f59e0b',
    badgeTextClass: 'text-red-400',
    ctaBgClass: 'bg-red-600 hover:bg-red-500 text-white shadow-red-600/25',
    glowRgba: 'rgba(239, 68, 68, 0.16)',
    titleEn: 'Access Denied by Security Policy',
    titleFa: 'دسترسی به این بخش توسط پالیسی امنیتی محدود شده است',
    subtitleEn:
      'Your active role-based policy (RBAC) does not include authorization for this resource.',
    subtitleFa:
      'سطح دسترسی (RBAC) تخصیص‌یافته به حساب کاربری شما مجوز مشاهده یا اجرای این منبع را ندارد.',
    hintsEn: [
      'Request temporary JIT privilege or policy elevation from a Super Admin.',
      'Return to an authorized workspace module.',
    ],
    hintsFa: [
      'در صورت نیاز، درخواست ارتقای سطح دسترسی موقت از مدیر ارشد ثبت کنید.',
      'به بخش‌های مجاز در داشبورد مدیریتی بازگردید.',
    ],
    upstreamEn: 'RBAC_ENFORCER · ACCESS_DENIED',
    upstreamFa: 'موتور دسترسی RBAC · عدم مجوز',
    icon: ShieldAlert,
  },
  504: {
    code: 504,
    httpReason: 'GATEWAY TIMEOUT',
    accentHex: '#14b8a6',
    accentSecondaryHex: '#f59e0b',
    badgeTextClass: 'text-teal-400',
    ctaBgClass: 'bg-teal-600 hover:bg-teal-500 text-white shadow-teal-600/25',
    glowRgba: 'rgba(20, 184, 166, 0.16)',
    titleEn: 'Gateway Timeout · Response Exceeded SLA',
    titleFa: 'اتمام مهلت زمانی پاسخ دروازه شبکه (504)',
    subtitleEn:
      'The upstream endpoint did not respond within the gateway timeout threshold.',
    subtitleFa:
      'سرویس مقصد در بازه زمانی مجاز دروازه شبکه پاسخی ارسال نکرد و اتصال به‌صورت امن بسته شد.',
    hintsEn: [
      'Check target device reachability or heavy discovery/query backlog.',
      'Run a live health check before re-submitting the request.',
    ],
    hintsFa: [
      'دسترس‌پذیری سرور یا تجهیزات در حال اسکن و صف کوئری‌ها را بررسی کنید.',
      'پیش از ارسال مجدد درخواست، سلامت دروازه را تست نمایید.',
    ],
    upstreamEn: 'GATEWAY_TIMER · SLA_EXPIRED',
    upstreamFa: 'زمان‌سنج دروازه · اتمام مهلت پاسخ',
    icon: Clock,
  },
};

export const ORDERED_ERROR_CODES: HttpErrorCode[] = [404, 502, 503, 500, 403, 504];

function normalizeErrorCode(code?: number): HttpErrorCode {
  if (code === 403 || code === 404 || code === 500 || code === 502 || code === 503 || code === 504) {
    return code;
  }
  return 500;
}

const ErrorTopologyArtwork: React.FC<{
  code: HttpErrorCode;
  isLight: boolean;
  accent: string;
  secondary: string;
  reducedMotion: boolean;
}> = ({ code, isLight, accent, secondary, reducedMotion }) => {
  const strokeMuted = isLight ? '#cbd5e1' : '#1e293b';
  const nodeFill = isLight ? '#ffffff' : '#0b1220';
  const nodeBorder = isLight ? '#94a3b8' : '#334155';
  const textFill = isLight ? '#0f172a' : '#f1f5f9';
  const subTextFill = isLight ? '#475569' : '#94a3b8';

  return (
    <div className="relative w-full max-w-[310px] mx-auto select-none min-w-0 overflow-hidden">
      <svg
        viewBox="0 0 360 190"
        className="w-full max-w-full h-auto block overflow-hidden"
        role="img"
        aria-label={`HTTP ${code} topology visual`}
      >
        <defs>
          <radialGradient id={`errGlow-${code}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accent} stopOpacity={isLight ? '0.16' : '0.26'} />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Precision blueprint reticle */}
        <circle cx="180" cy="95" r="82" fill={`url(#errGlow-${code})`} />
        <circle
          cx="180"
          cy="95"
          r="66"
          fill="none"
          stroke={strokeMuted}
          strokeWidth="1"
          strokeDasharray="3 5"
        />

        {code === 404 && (
          <>
            {/* Source Switch Node */}
            <rect x="28" y="67" width="64" height="56" rx="12" fill={nodeFill} stroke={nodeBorder} strokeWidth="1.5" />
            <circle cx="44" cy="83" r="3" fill={accent} />
            <rect x="52" y="81" width="26" height="4" rx="2" fill={strokeMuted} />
            <rect x="42" y="95" width="36" height="4" rx="2" fill={strokeMuted} />
            <text x="60" y="114" textAnchor="middle" fill={subTextFill} fontSize="9" fontFamily="monospace">
              GATEWAY
            </text>

            {/* Broken uplink beam */}
            <line x1="92" y1="95" x2="152" y2="95" stroke={accent} strokeWidth="2" strokeDasharray="5 4" />
            <line x1="208" y1="95" x2="266" y2="95" stroke={strokeMuted} strokeWidth="1.5" strokeDasharray="4 5" />

            {/* Moving search packet */}
            {!reducedMotion && (
              <motion.circle
                cy="95"
                r="4.5"
                fill={accent}
                initial={{ cx: 98, opacity: 0.3 }}
                animate={{ cx: [98, 150, 98], opacity: [0.35, 1, 0.35] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
              />
            )}

            {/* Central gap / break marker */}
            <motion.g
              animate={reducedMotion ? undefined : { scale: [1, 1.06, 1], opacity: [0.85, 1, 0.85] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '180px 95px' }}
            >
              <circle cx="180" cy="95" r="22" fill={nodeFill} stroke={accent} strokeWidth="2" />
              <text x="180" y="101" textAnchor="middle" fill={accent} fontSize="18" fontWeight="700" fontFamily="monospace">
                ?
              </text>
            </motion.g>

            {/* Missing target node */}
            <rect
              x="268"
              y="67"
              width="64"
              height="56"
              rx="12"
              fill={nodeFill}
              stroke={nodeBorder}
              strokeWidth="1.5"
              strokeDasharray="4 4"
              opacity="0.7"
            />
            <text x="300" y="96" textAnchor="middle" fill={subTextFill} fontSize="12" fontWeight="700" fontFamily="monospace">
              NULL
            </text>
            <text x="300" y="112" textAnchor="middle" fill={subTextFill} fontSize="8.5" fontFamily="monospace">
              UNREACHED
            </text>
          </>
        )}

        {code === 502 && (
          <>
            {/* Reverse Proxy Edge (NGINX / Gateway) */}
            <rect x="26" y="64" width="76" height="62" rx="12" fill={nodeFill} stroke={accent} strokeWidth="1.6" />
            <text x="64" y="88" textAnchor="middle" fill={textFill} fontSize="11" fontWeight="700" fontFamily="monospace">
              PROXY
            </text>
            <text x="64" y="104" textAnchor="middle" fill={subTextFill} fontSize="8.5" fontFamily="monospace">
              TLS · L7
            </text>
            <rect x="44" y="112" width="40" height="3" rx="1.5" fill={accent} opacity="0.7" />

            {/* Upstream Engine */}
            <rect x="258" y="64" width="76" height="62" rx="12" fill={nodeFill} stroke={nodeBorder} strokeWidth="1.5" />
            <text x="296" y="88" textAnchor="middle" fill={textFill} fontSize="11" fontWeight="700" fontFamily="monospace">
              UPSTREAM
            </text>
            <text x="296" y="104" textAnchor="middle" fill={subTextFill} fontSize="8.5" fontFamily="monospace">
              NODE / PY
            </text>
            <rect x="276" y="112" width="40" height="3" rx="1.5" fill={secondary} opacity="0.55" />

            {/* Interrupted link arms */}
            <line x1="102" y1="95" x2="154" y2="95" stroke={accent} strokeWidth="2.2" />
            <line x1="206" y1="95" x2="258" y2="95" stroke={strokeMuted} strokeWidth="2" strokeDasharray="4 4" />

            {/* Re-sync pulse wave */}
            {!reducedMotion && (
              <motion.circle
                cx="180"
                cy="95"
                r="24"
                fill="none"
                stroke={accent}
                strokeWidth="1.5"
                initial={{ scale: 0.85, opacity: 0.7 }}
                animate={{ scale: 1.45, opacity: 0 }}
                transition={{ duration: 2, repeat: Infinity, ease: 'easeOut' }}
                style={{ transformOrigin: '180px 95px' }}
              />
            )}

            {/* Severed bridge diamond */}
            <motion.g
              animate={reducedMotion ? undefined : { y: [-2, 2, -2] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            >
              <polygon
                points="180,71 204,95 180,119 156,95"
                fill={nodeFill}
                stroke={accent}
                strokeWidth="2"
              />
              <path d="M173 88 L187 102 M187 88 L173 102" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
            </motion.g>
          </>
        )}

        {code === 503 && (
          <>
            {/* Orbital readiness ring */}
            <motion.circle
              cx="180"
              cy="95"
              r="52"
              fill="none"
              stroke={accent}
              strokeWidth="1.8"
              strokeDasharray="24 14"
              animate={reducedMotion ? undefined : { rotate: 360 }}
              transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
              style={{ transformOrigin: '180px 95px' }}
            />
            {/* Stacked blade cluster */}
            {[0, 1, 2].map((idx) => {
              const y = 62 + idx * 24;
              return (
                <g key={idx}>
                  <rect x="122" y={y} width="116" height="18" rx="5" fill={nodeFill} stroke={nodeBorder} strokeWidth="1.4" />
                  <circle cx="134" cy={y + 9} r="3" fill={idx === 1 ? secondary : accent} />
                  <rect x="144" y={y + 7} width="54" height="4" rx="2" fill={strokeMuted} />
                  {!reducedMotion && (
                    <motion.rect
                      x="206"
                      y={y + 7}
                      width="20"
                      height="4"
                      rx="2"
                      fill={accent}
                      animate={{ opacity: [0.25, 1, 0.25] }}
                      transition={{ duration: 1.5, delay: idx * 0.25, repeat: Infinity }}
                    />
                  )}
                </g>
              );
            })}
          </>
        )}

        {code === 500 && (
          <>
            {/* Circuit trace lines */}
            <path d="M58 65 H118 L138 85 H156" fill="none" stroke={strokeMuted} strokeWidth="1.6" />
            <path d="M58 125 H118 L138 105 H156" fill="none" stroke={strokeMuted} strokeWidth="1.6" />
            <path d="M302 65 H242 L222 85 H204" fill="none" stroke={strokeMuted} strokeWidth="1.6" />
            <path d="M302 125 H242 L222 105 H204" fill="none" stroke={strokeMuted} strokeWidth="1.6" />
            <circle cx="56" cy="65" r="4" fill={nodeBorder} />
            <circle cx="56" cy="125" r="4" fill={nodeBorder} />
            <circle cx="304" cy="65" r="4" fill={nodeBorder} />
            <circle cx="304" cy="125" r="4" fill={nodeBorder} />

            {/* Fault core hexagon */}
            {!reducedMotion && (
              <motion.circle
                cx="180"
                cy="95"
                r="34"
                fill="none"
                stroke={accent}
                strokeWidth="1.5"
                animate={{ scale: [0.92, 1.18, 0.92], opacity: [0.65, 0.15, 0.65] }}
                transition={{ duration: 2.3, repeat: Infinity, ease: 'easeInOut' }}
                style={{ transformOrigin: '180px 95px' }}
              />
            )}
            <polygon
              points="180,61 210,78 210,112 180,129 150,112 150,78"
              fill={nodeFill}
              stroke={accent}
              strokeWidth="2"
            />
            <line x1="180" y1="79" x2="180" y2="99" stroke={accent} strokeWidth="3" strokeLinecap="round" />
            <circle cx="180" cy="109" r="2.2" fill={accent} />
          </>
        )}

        {code === 403 && (
          <>
            {/* RBAC Perimeter Arc */}
            <line x1="36" y1="95" x2="128" y2="95" stroke={secondary} strokeWidth="1.8" strokeDasharray="4 4" />
            <line x1="232" y1="95" x2="324" y2="95" stroke={strokeMuted} strokeWidth="1.5" strokeDasharray="4 4" />

            {/* Incoming probe deflected */}
            {!reducedMotion && (
              <motion.circle
                cy="95"
                r="4"
                fill={secondary}
                animate={{ cx: [48, 126, 76], opacity: [0.4, 1, 0] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'easeOut' }}
              />
            )}

            {/* Shield Crest */}
            <motion.g
              animate={reducedMotion ? undefined : { scale: [1, 1.03, 1] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '180px 95px' }}
            >
              <path
                d="M180 50 L220 66 V98 C220 123 198 139 180 146 C162 139 140 123 140 98 V66 Z"
                fill={nodeFill}
                stroke={accent}
                strokeWidth="2.2"
              />
              <rect x="166" y="90" width="28" height="22" rx="4" fill="none" stroke={accent} strokeWidth="2" />
              <path d="M172 90 V83 C172 78.5 175.5 75 180 75 C184.5 75 188 78.5 188 83 V90" fill="none" stroke={accent} strokeWidth="2" />
              <circle cx="180" cy="101" r="2.5" fill={accent} />
            </motion.g>
          </>
        )}

        {code === 504 && (
          <>
            {/* SLA Chronometer dial */}
            <circle cx="180" cy="95" r="46" fill={nodeFill} stroke={nodeBorder} strokeWidth="2" />
            <circle cx="180" cy="95" r="38" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="165 75" opacity="0.85" />
            {/* Tick marks */}
            {[0, 90, 180, 270].map((deg) => (
              <line
                key={deg}
                x1="180"
                y1="54"
                x2="180"
                y2="60"
                stroke={subTextFill}
                strokeWidth="2"
                transform={`rotate(${deg} 180 95)`}
              />
            ))}
            {/* Sweeping clock hand */}
            <motion.line
              x1="180"
              y1="95"
              x2="180"
              y2="66"
              stroke={secondary}
              strokeWidth="2.4"
              strokeLinecap="round"
              animate={reducedMotion ? undefined : { rotate: 360 }}
              transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
              style={{ transformOrigin: '180px 95px' }}
            />
            <circle cx="180" cy="95" r="4" fill={accent} />
            <text x="180" y="121" textAnchor="middle" fill={subTextFill} fontSize="8.5" fontWeight="700" fontFamily="monospace">
              TIMEOUT
            </text>
          </>
        )}
      </svg>
    </div>
  );
};

export const HttpErrorPage: React.FC<HttpErrorPageProps> = ({
  statusCode = 404,
  requestedPath,
  errorTitle,
  errorMessage,
  errorDetails,
  errorTimestamp,
  isLightMode: isLightModeProp,
  forceLanguage,
  onGoHome,
  onGoBack,
  onRetry,
  showCodeSwitcher = false,
  onSelectStatusCode,
  compactMode = false,
}) => {
  const langCtx = useLanguage();
  const isEn = forceLanguage ? forceLanguage === 'en' : langCtx.isEn;
  const isRtl = !isEn;
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [selectedPreviewCode, setSelectedPreviewCode] = useState<HttpErrorCode>(() =>
    normalizeErrorCode(statusCode)
  );

  useEffect(() => {
    setSelectedPreviewCode(normalizeErrorCode(statusCode));
  }, [statusCode]);

  const activeCode = showCodeSwitcher ? selectedPreviewCode : normalizeErrorCode(statusCode);
  const spec = HTTP_ERROR_SPECS[activeCode];

  const [detectedLight, setDetectedLight] = useState<boolean>(() => {
    if (typeof isLightModeProp === 'boolean') return isLightModeProp;
    if (typeof document !== 'undefined') {
      return (
        document.documentElement.classList.contains('light') ||
        document.documentElement.classList.contains('theme-light')
      );
    }
    return false;
  });

  useEffect(() => {
    if (typeof isLightModeProp === 'boolean') {
      setDetectedLight(isLightModeProp);
    }
  }, [isLightModeProp]);

  const isLight = typeof isLightModeProp === 'boolean' ? isLightModeProp : detectedLight;

  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<{
    ok: boolean;
    latencyMs?: number;
    status?: number;
    message: string;
  } | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [copiedDiag, setCopiedDiag] = useState(false);

  const resolvedPath = useMemo(() => {
    if (requestedPath) return requestedPath;
    if (typeof window !== 'undefined') {
      return window.location.pathname + (window.location.search || '');
    }
    return '/';
  }, [requestedPath]);

  const resolvedTimestamp = useMemo(
    () => errorTimestamp || new Date().toISOString(),
    [errorTimestamp]
  );

  const handleSelectCode = (code: HttpErrorCode) => {
    setSelectedPreviewCode(code);
    setProbeResult(null);
    onSelectStatusCode?.(code);
  };

  const handleGoHome = () => {
    if (onGoHome) {
      onGoHome();
      return;
    }
    if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
  };

  const handleGoBack = () => {
    if (onGoBack) {
      onGoBack();
      return;
    }
    if (typeof window !== 'undefined') {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.assign('/');
      }
    }
  };

  const handleLiveRetry = useCallback(async () => {
    setProbing(true);
    setProbeResult(null);
    const started = performance.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch('/api/health', {
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const latencyMs = Math.max(1, Math.round(performance.now() - started));

      if (res.ok) {
        setProbeResult({
          ok: true,
          latencyMs,
          status: res.status,
          message: isEn
            ? `Gateway & backend healthy (${res.status} OK · ${latencyMs} ms).`
            : `دروازه و هسته سرور سالم است (${res.status} OK · ${latencyMs} ms).`,
        });
        if (onRetry) {
          await onRetry();
        }
      } else {
        setProbeResult({
          ok: false,
          latencyMs,
          status: res.status,
          message: isEn
            ? `Gateway responded with HTTP ${res.status} (${latencyMs} ms).`
            : `پاسخ دروازه سرور با کد HTTP ${res.status} دریافت شد (${latencyMs} ms).`,
        });
      }
    } catch (err: any) {
      const latencyMs = Math.max(1, Math.round(performance.now() - started));
      setProbeResult({
        ok: false,
        latencyMs,
        message: isEn
          ? `Probe unreachable (${err?.name === 'AbortError' ? 'Timeout 5000ms' : err?.message || 'Network error'}).`
          : `درخواست سلامت بی‌پاسخ ماند (${err?.name === 'AbortError' ? 'اتمام زمان ۵۰۰۰ میلی‌ثانیه' : err?.message || 'خطای شبکه'}).`,
      });
    } finally {
      setProbing(false);
    }
  }, [isEn, onRetry]);

  const diagnosticPayload = useMemo(
    () =>
      JSON.stringify(
        {
          httpStatus: activeCode,
          reason: spec.httpReason,
          path: resolvedPath,
          timestamp: resolvedTimestamp,
          message: errorMessage || (isEn ? spec.subtitleEn : spec.subtitleFa),
          details: errorDetails || undefined,
        },
        null,
        2
      ),
    [activeCode, spec, resolvedPath, resolvedTimestamp, errorMessage, errorDetails, isEn]
  );

  const handleCopyDiagnostics = async () => {
    try {
      await navigator.clipboard.writeText(diagnosticPayload);
      setCopiedDiag(true);
      setTimeout(() => setCopiedDiag(false), 1800);
    } catch {}
  };

  const titleText = errorTitle || (isEn ? spec.titleEn : spec.titleFa);
  const subtitleText = errorMessage || (isEn ? spec.subtitleEn : spec.subtitleFa);
  const hints = isEn ? spec.hintsEn : spec.hintsFa;
  const IconComp = spec.icon;
  const isGatewayFailure = activeCode === 502 || activeCode === 503 || activeCode === 504;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`relative w-full ${
        compactMode ? 'min-h-full py-5 px-3 sm:px-5' : 'min-h-[100dvh] py-8 sm:py-10 px-3 sm:px-6'
      } flex flex-col items-center overflow-x-hidden transition-colors duration-200 ${
        isLight
          ? 'bg-slate-50 text-slate-900'
          : 'bg-[#060911] text-slate-100'
      }`}
      style={{
        backgroundImage: isLight
          ? `radial-gradient(680px circle at 50% 18%, ${spec.glowRgba}, transparent 72%), linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)`
          : `radial-gradient(720px circle at 50% 16%, ${spec.glowRgba}, transparent 72%), linear-gradient(to right, rgba(148,163,184,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.05) 1px, transparent 1px)`,
        backgroundSize: '100% 100%, 40px 40px, 40px 40px',
      }}
    >
      <div className="w-full max-w-2xl my-auto flex flex-col items-center min-w-0">
        {/* Optional Segmented Switcher Bar for Preview Gallery */}
        {showCodeSwitcher && (
          <div
            className={`relative z-10 mb-5 max-w-full flex flex-wrap items-center justify-center gap-1 p-1 rounded-xl border ${
              isLight
                ? 'bg-white border-slate-200 shadow-sm'
                : 'bg-slate-900/80 border-white/10'
            }`}
          >
            {ORDERED_ERROR_CODES.map((codeOption) => {
              const optSpec = HTTP_ERROR_SPECS[codeOption];
              const isSelected = activeCode === codeOption;
              return (
                <button
                  key={codeOption}
                  type="button"
                  onClick={() => handleSelectCode(codeOption)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold tabular-nums transition-colors cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? `http-error-cta ${optSpec.ctaBgClass}`
                      : isLight
                      ? 'text-slate-700 hover:bg-slate-100'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span>{codeOption}</span>
                  <span className="hidden sm:inline font-sans text-[11px] opacity-90">
                    {codeOption === 404
                      ? isEn
                        ? 'Not Found'
                        : 'یافت نشد'
                      : codeOption === 502
                      ? isEn
                        ? 'Bad Gateway'
                        : 'دروازه'
                      : codeOption === 503
                      ? isEn
                        ? 'Unavailable'
                        : 'موقتی'
                      : codeOption === 500
                      ? isEn
                        ? 'Server'
                        : 'داخلی'
                      : codeOption === 403
                      ? isEn
                        ? 'Forbidden'
                        : 'محدود'
                      : isEn
                      ? 'Timeout'
                      : 'تایم‌اوت'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Main Precision Card */}
        <motion.section
          key={activeCode}
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className={`relative z-10 w-full max-w-2xl min-w-0 overflow-hidden rounded-2xl border backdrop-blur-xl ${
            isLight
              ? 'bg-white/95 border-slate-200 shadow-xl shadow-slate-200/60'
              : 'bg-slate-950/85 border-white/10 shadow-2xl shadow-black/60'
          } p-5 sm:p-8`}
        >
          {/* Clean Header Metadata Row (Zero-Pill Rule) */}
          <div
            className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pb-5 border-b min-w-0 ${
              isLight ? 'border-slate-200' : 'border-white/10'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums min-w-0 max-w-full">
              <div style={{ color: spec.accentHex }} className="flex items-center shrink-0">
                <IconComp className="w-4 h-4 shrink-0" />
              </div>
              <div
                className="font-bold tracking-wider shrink-0"
                style={{ color: spec.accentHex }}
              >
                HTTP {activeCode}
              </div>
              <div className={`shrink-0 ${isLight ? 'text-slate-300' : 'text-slate-700'}`}>·</div>
              <div className={`min-w-0 break-words [overflow-wrap:anywhere] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                {spec.httpReason}
              </div>
            </div>

            <div
              className={`font-mono text-[11px] tracking-wide min-w-0 max-w-full break-words [overflow-wrap:anywhere] ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              {isEn ? spec.upstreamEn : spec.upstreamFa}
            </div>
          </div>

          {/* Visual Centerpiece + Large Numeric Status */}
          <div className="py-6 sm:py-7 grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-center min-w-0">
            <div className="md:col-span-5 min-w-0 w-full flex flex-col items-center text-center overflow-hidden">
              <ErrorTopologyArtwork
                code={activeCode}
                isLight={isLight}
                accent={spec.accentHex}
                secondary={spec.accentSecondaryHex}
                reducedMotion={prefersReducedMotion}
              />
            </div>

            <div className="md:col-span-7 min-w-0 w-full space-y-3">
              <div
                className="font-mono text-5xl sm:text-6xl font-extrabold tracking-tight tabular-nums leading-none max-w-full"
                style={{ color: spec.accentHex }}
              >
                {activeCode}
              </div>

              <h1
                className={`text-lg sm:text-xl font-bold leading-snug break-words [overflow-wrap:anywhere] max-w-full ${
                  isLight ? 'text-slate-900' : 'text-slate-100'
                }`}
              >
                {titleText}
              </h1>

              <p
                className={`text-xs sm:text-sm leading-relaxed break-words [overflow-wrap:anywhere] max-w-full ${
                  isLight ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {subtitleText}
              </p>

              <ul className="space-y-1.5 pt-1 min-w-0 max-w-full">
                {hints.map((hint, idx) => (
                  <li
                    key={idx}
                    className={`flex items-start gap-2 text-xs leading-relaxed min-w-0 max-w-full ${
                      isLight ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    <span
                      className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: spec.accentHex }}
                    />
                    <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                      {hint}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Live Health Check Feedback Line (Zero-Pill Clean Bar) */}
          {probeResult && (
            <div
              className={`mb-5 px-3.5 py-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 min-w-0 max-w-full ${
                probeResult.ok
                  ? isLight
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                  : isLight
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-amber-950/40 border-amber-500/30 text-amber-300'
              }`}
            >
              <span className="font-medium min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                {probeResult.message}
              </span>
              {probeResult.ok && (
                <button
                  type="button"
                  onClick={handleGoHome}
                  className="font-semibold underline underline-offset-4 cursor-pointer shrink-0"
                >
                  {isEn ? 'Open Panel' : 'ورود به پنل'}
                </button>
              )}
            </div>
          )}

          {/* Primary & Secondary Actions */}
          <div
            className={`pt-5 border-t flex flex-wrap items-center justify-between gap-3 min-w-0 max-w-full ${
              isLight ? 'border-slate-200' : 'border-white/10'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2.5 min-w-0 max-w-full">
              {isGatewayFailure ? (
                <>
                  <button
                    type="button"
                    onClick={handleLiveRetry}
                    disabled={probing}
                    className={`http-error-cta inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg transition-all cursor-pointer disabled:opacity-60 max-w-full whitespace-normal text-center leading-snug ${spec.ctaBgClass}`}
                  >
                    <RefreshCw className={`w-4 h-4 shrink-0 ${probing ? 'animate-spin' : ''}`} />
                    <span className="min-w-0 break-words">
                      {probing
                        ? isEn
                          ? 'Checking Gateway...'
                          : 'در حال بررسی دروازه...'
                        : isEn
                        ? 'Retry & Probe Health'
                        : 'تلاش مجدد و تست زنده دروازه'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGoHome}
                    className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer max-w-full whitespace-normal text-center leading-snug ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                        : 'bg-slate-900 border-white/10 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <Home className="w-3.5 h-3.5 shrink-0" />
                    <span className="min-w-0 break-words">{isEn ? 'Return to Dashboard' : 'بازگشت به داشبورد'}</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleGoHome}
                    className={`http-error-cta inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg transition-all cursor-pointer max-w-full whitespace-normal text-center leading-snug ${spec.ctaBgClass}`}
                  >
                    <Home className="w-4 h-4 shrink-0" />
                    <span className="min-w-0 break-words">{isEn ? 'Return to Dashboard' : 'بازگشت به داشبورد'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGoBack}
                    className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer max-w-full whitespace-normal text-center leading-snug ${
                      isLight
                        ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                        : 'bg-slate-900 border-white/10 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {isRtl ? <ArrowRight className="w-3.5 h-3.5 shrink-0" /> : <ArrowLeft className="w-3.5 h-3.5 shrink-0" />}
                    <span className="min-w-0 break-words">{isEn ? 'Go Back' : 'صفحه قبلی'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLiveRetry}
                    disabled={probing}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer disabled:opacity-60 max-w-full whitespace-normal text-center leading-snug ${
                      isLight
                        ? 'border-slate-200 text-slate-600 hover:bg-slate-100'
                        : 'border-white/10 text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${probing ? 'animate-spin' : ''}`} />
                    <span className="min-w-0 break-words">{isEn ? 'Health Check' : 'تست سلامت'}</span>
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowDiagnostics((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                isLight
                  ? 'text-slate-600 hover:bg-slate-100'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
            >
              <span>{isEn ? 'Technical Trace' : 'ردیابی فنی'}</span>
              {showDiagnostics ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
            </button>
          </div>

          {/* Collapsible Technical Trace (Plain Typography, Zero Secret Leakage) */}
          {showDiagnostics && (
            <div
              className={`mt-4 p-3.5 rounded-xl border font-mono text-[11px] space-y-2 min-w-0 max-w-full overflow-hidden ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-800'
                  : 'bg-black/50 border-white/10 text-slate-300'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-current/10 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] tabular-nums min-w-0 flex-1 max-w-full">
                  <span className="min-w-0 max-w-full break-all [overflow-wrap:anywhere]">PATH: {resolvedPath}</span>
                  <span className="opacity-40 shrink-0">·</span>
                  <span className="min-w-0 max-w-full break-words">UTC: {resolvedTimestamp}</span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyDiagnostics}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-sans font-medium transition-colors cursor-pointer shrink-0 ${
                    isLight ? 'hover:bg-slate-200 text-slate-700' : 'hover:bg-white/10 text-slate-300'
                  }`}
                >
                  {copiedDiag ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedDiag ? (isEn ? 'Copied' : 'کپی شد') : isEn ? 'Copy' : 'کپی'}</span>
                </button>
              </div>
              {errorDetails && (
                <pre className="whitespace-pre-wrap break-all [overflow-wrap:anywhere] text-[10px] leading-relaxed max-h-36 max-w-full overflow-y-auto overflow-x-auto select-text opacity-90">
                  {errorDetails}
                </pre>
              )}
            </div>
          )}
        </motion.section>
      </div>
    </div>
  );
};
