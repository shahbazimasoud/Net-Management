import fs from 'fs';
import path from 'path';

export type SupportedErrorCode = 403 | 404 | 500 | 502 | 503 | 504;

export interface RenderHtmlErrorOptions {
  statusCode: SupportedErrorCode | number;
  requestedPath?: string;
  errorMessage?: string;
  errorDetails?: string;
  defaultLang?: 'en' | 'fa';
}

interface HtmlErrorSpec {
  code: SupportedErrorCode;
  reason: string;
  accent: string;
  secondary: string;
  glow: string;
  titleEn: string;
  titleFa: string;
  subtitleEn: string;
  subtitleFa: string;
  hintsEn: string[];
  hintsFa: string[];
  tagEn: string;
  tagFa: string;
  autoProbe: boolean;
}

export const SUPPORTED_ERROR_CODES: SupportedErrorCode[] = [403, 404, 500, 502, 503, 504];

const SPECS: Record<SupportedErrorCode, HtmlErrorSpec> = {
  404: {
    code: 404,
    reason: 'NOT FOUND',
    accent: '#06b6d4',
    secondary: '#38bdf8',
    glow: 'rgba(6, 182, 212, 0.18)',
    titleEn: 'Route Not Found in Topology',
    titleFa: 'مسیر درخواستی در شبکه یافت نشد',
    subtitleEn:
      'The requested endpoint or interface path does not match any active route on this server.',
    subtitleFa:
      'نشانی یا مسیر واردشده با هیچ‌یک از صفحات یا درگاه‌های فعال این سرور مدیریتی مطابقت ندارد.',
    hintsEn: [
      'Verify the URL spelling or remove outdated bookmarks.',
      'Return to the main dashboard to access active management tools.',
    ],
    hintsFa: [
      'املای نشانی را بررسی کنید یا بوکمارک‌های قدیمی را اصلاح نمایید.',
      'برای دسترسی به بخش‌های فعال به داشبورد اصلی بازگردید.',
    ],
    tagEn: 'EDGE_ROUTER · ROUTE_MISS',
    tagFa: 'مسیریاب لبه · مسیر نامعتبر',
    autoProbe: false,
  },
  502: {
    code: 502,
    reason: 'BAD GATEWAY',
    accent: '#f59e0b',
    secondary: '#fb923c',
    glow: 'rgba(245, 158, 11, 0.18)',
    titleEn: 'Bad Gateway · Upstream Link Interrupted',
    titleFa: 'اختلال دروازه (502) · قطع ارتباط موقت با هسته سرویس',
    subtitleEn:
      'The reverse proxy did not receive a valid handshake from the upstream application service.',
    subtitleFa:
      'پروکسی دروازه نتوانست پاسخ معتبری از سرویس پشتیبان یا موتور پردازش شبکه دریافت کند.',
    hintsEn: [
      'The upstream service may be restarting after maintenance or an update.',
      'Live recovery probe automatically monitors /api/health every 5 seconds.',
    ],
    hintsFa: [
      'ممکن است سرویس پشتیبان در حال راه‌اندازی مجدد یا بارگذاری بروزرسانی باشد.',
      'پایشگر خودکار سلامت هر ۵ ثانیه وضعیت بازگشت سرویس را بررسی می‌کند.',
    ],
    tagEn: 'REVERSE_PROXY · UPSTREAM_502',
    tagFa: 'پروکسی دروازه · خطای آپستریم ۵۰۲',
    autoProbe: true,
  },
  503: {
    code: 503,
    reason: 'SERVICE UNAVAILABLE',
    accent: '#6366f1',
    secondary: '#38bdf8',
    glow: 'rgba(99, 102, 241, 0.18)',
    titleEn: 'Service Temporarily Unavailable',
    titleFa: 'سرویس موقتاً در حال آماده‌سازی یا نگهداری است',
    subtitleEn:
      'Core engines are warming up connection pools or completing controlled maintenance.',
    subtitleFa:
      'موتورهای مرکزی سامانه در حال آماده‌سازی مخازن اتصال یا انجام عملیات نگهداری هستند.',
    hintsEn: [
      'Database or Python topology workers are initializing.',
      'The page will automatically reload as soon as /api/health responds OK.',
    ],
    hintsFa: [
      'سرویس‌های پایگاه داده یا پردازشگرهای توپولوژی در حال راه‌اندازی هستند.',
      'به محض دریافت پاسخ سالم از /api/health، صفحه به‌صورت خودکار بارگذاری می‌شود.',
    ],
    tagEn: 'CLUSTER_POOL · WARMING_UP',
    tagFa: 'کلاستر مرکزی · در حال آماده‌سازی',
    autoProbe: true,
  },
  500: {
    code: 500,
    reason: 'INTERNAL SERVER ERROR',
    accent: '#f43f5e',
    secondary: '#fb7185',
    glow: 'rgba(244, 63, 94, 0.18)',
    titleEn: 'Internal Processing Exception',
    titleFa: 'خطای غیرمنتظره در پردازش داخلی سرور',
    subtitleEn:
      'An unexpected server condition interrupted request processing cleanly without exposing internal state.',
    subtitleFa:
      'یک خطای غیرمنتظره پردازش درخواست فعلی را متوقف کرد و وضعیت داخلی ایمن باقی ماند.',
    hintsEn: [
      'Retry the request or navigate back to the clean dashboard.',
      'Copy the technical trace below when reporting to system operations.',
    ],
    hintsFa: [
      'درخواست را مجدداً امتحان کنید یا به داشبورد اصلی بازگردید.',
      'در صورت تکرار، ردیابی فنی زیر را برای تیم عملیات کپی نمایید.',
    ],
    tagEn: 'RUNTIME_GUARD · FAULT_ISOLATED',
    tagFa: 'حفاظ اجرا · ایزوله‌سازی خطا',
    autoProbe: false,
  },
  403: {
    code: 403,
    reason: 'FORBIDDEN',
    accent: '#ef4444',
    secondary: '#f59e0b',
    glow: 'rgba(239, 68, 68, 0.18)',
    titleEn: 'Access Denied by Security Policy',
    titleFa: 'دسترسی به این بخش توسط پالیسی امنیتی محدود شده است',
    subtitleEn:
      'Your active role or network policy does not permit access to this protected resource.',
    subtitleFa:
      'سطح دسترسی یا پالیسی امنیتی فعلی مجوز مشاهده یا اجرای این منبع محافظت‌شده را ندارد.',
    hintsEn: [
      'Verify account permissions or request elevation from a Super Admin.',
      'Return to the primary dashboard to continue authorized work.',
    ],
    hintsFa: [
      'مجوزهای حساب کاربری خود را بررسی کنید یا از مدیر ارشد درخواست دسترسی نمایید.',
      'برای ادامه کار با بخش‌های مجاز به داشبورد بازگردید.',
    ],
    tagEn: 'RBAC_ENFORCER · ACCESS_DENIED',
    tagFa: 'موتور دسترسی · عدم مجوز',
    autoProbe: false,
  },
  504: {
    code: 504,
    reason: 'GATEWAY TIMEOUT',
    accent: '#14b8a6',
    secondary: '#f59e0b',
    glow: 'rgba(20, 184, 166, 0.18)',
    titleEn: 'Gateway Timeout · Response Exceeded SLA',
    titleFa: 'اتمام مهلت زمانی پاسخ دروازه شبکه (504)',
    subtitleEn:
      'The upstream backend did not answer within the reverse proxy timeout window.',
    subtitleFa:
      'سرویس پشتیبان در بازه زمانی مجاز پروکسی دروازه پاسخی ارسال نکرد و اتصال به‌صورت امن بسته شد.',
    hintsEn: [
      'Verify backend load or long-running discovery operations.',
      'Automatic health probe checks availability every 5 seconds.',
    ],
    hintsFa: [
      'بار پردازشی سرور یا عملیات طولانی کشف شبکه را بررسی نمایید.',
      'تست سلامت دروازه هر ۵ ثانیه دسترس‌پذیری مجدد را می‌سنجد.',
    ],
    tagEn: 'GATEWAY_TIMER · SLA_EXPIRED',
    tagFa: 'زمان‌سنج دروازه · اتمام مهلت پاسخ',
    autoProbe: true,
  },
};

function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeCode(code: number): SupportedErrorCode {
  if (code === 403 || code === 404 || code === 500 || code === 502 || code === 503 || code === 504) {
    return code;
  }
  return 500;
}

function buildSvgIllustration(spec: HtmlErrorSpec): string {
  const { code, accent, secondary } = spec;
  if (code === 404) {
    return `
      <svg viewBox="0 0 360 190" class="art-svg" role="img" aria-label="HTTP 404 Route Missing">
        <defs>
          <radialGradient id="g404" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="${accent}" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="180" cy="95" r="82" fill="url(#g404)"/>
        <circle cx="180" cy="95" r="66" fill="none" class="ring-muted" stroke-width="1" stroke-dasharray="3 5"/>
        <rect x="28" y="67" width="64" height="56" rx="12" class="node-box" stroke-width="1.5"/>
        <circle cx="44" cy="83" r="3" fill="${accent}"/>
        <rect x="52" y="81" width="26" height="4" rx="2" class="bar-muted"/>
        <rect x="42" y="95" width="36" height="4" rx="2" class="bar-muted"/>
        <text x="60" y="114" text-anchor="middle" class="svg-sub" font-size="9" font-family="monospace">GATEWAY</text>
        <line x1="92" y1="95" x2="152" y2="95" stroke="${accent}" stroke-width="2" stroke-dasharray="5 4"/>
        <line x1="208" y1="95" x2="266" y2="95" class="ring-muted" stroke-width="1.5" stroke-dasharray="4 5"/>
        <circle cx="102" cy="95" r="4.5" fill="${accent}" class="anim-hop-x"/>
        <g class="anim-pulse-center">
          <circle cx="180" cy="95" r="22" class="node-box-accent" stroke="${accent}" stroke-width="2"/>
          <text x="180" y="101" text-anchor="middle" fill="${accent}" font-size="18" font-weight="700" font-family="monospace">?</text>
        </g>
        <rect x="268" y="67" width="64" height="56" rx="12" class="node-box" stroke-width="1.5" stroke-dasharray="4 4" opacity="0.72"/>
        <text x="300" y="96" text-anchor="middle" class="svg-sub" font-size="12" font-weight="700" font-family="monospace">NULL</text>
        <text x="300" y="112" text-anchor="middle" class="svg-sub" font-size="8.5" font-family="monospace">UNREACHED</text>
      </svg>`;
  }

  if (code === 502) {
    return `
      <svg viewBox="0 0 360 190" class="art-svg" role="img" aria-label="HTTP 502 Bad Gateway">
        <defs>
          <radialGradient id="g502" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="${accent}" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="180" cy="95" r="82" fill="url(#g502)"/>
        <circle cx="180" cy="95" r="66" fill="none" class="ring-muted" stroke-width="1" stroke-dasharray="3 5"/>
        <rect x="26" y="64" width="76" height="62" rx="12" class="node-box" stroke="${accent}" stroke-width="1.6"/>
        <text x="64" y="88" text-anchor="middle" class="svg-title" font-size="11" font-weight="700" font-family="monospace">PROXY</text>
        <text x="64" y="104" text-anchor="middle" class="svg-sub" font-size="8.5" font-family="monospace">TLS · L7</text>
        <rect x="44" y="112" width="40" height="3" rx="1.5" fill="${accent}" opacity="0.75"/>
        <rect x="258" y="64" width="76" height="62" rx="12" class="node-box" stroke-width="1.5"/>
        <text x="296" y="88" text-anchor="middle" class="svg-title" font-size="11" font-weight="700" font-family="monospace">UPSTREAM</text>
        <text x="296" y="104" text-anchor="middle" class="svg-sub" font-size="8.5" font-family="monospace">NODE / PY</text>
        <rect x="276" y="112" width="40" height="3" rx="1.5" fill="${secondary}" opacity="0.55"/>
        <line x1="102" y1="95" x2="154" y2="95" stroke="${accent}" stroke-width="2.2"/>
        <line x1="206" y1="95" x2="258" y2="95" class="ring-muted" stroke-width="2" stroke-dasharray="4 4"/>
        <circle cx="180" cy="95" r="24" fill="none" stroke="${accent}" stroke-width="1.6" class="anim-ripple"/>
        <g class="anim-float-y">
          <polygon points="180,71 204,95 180,119 156,95" class="node-box-accent" stroke="${accent}" stroke-width="2"/>
          <path d="M173 88 L187 102 M187 88 L173 102" stroke="${accent}" stroke-width="2.4" stroke-linecap="round"/>
        </g>
      </svg>`;
  }

  if (code === 503) {
    return `
      <svg viewBox="0 0 360 190" class="art-svg" role="img" aria-label="HTTP 503 Service Unavailable">
        <defs>
          <radialGradient id="g503" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="${accent}" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="180" cy="95" r="82" fill="url(#g503)"/>
        <circle cx="180" cy="95" r="52" fill="none" stroke="${accent}" stroke-width="1.8" stroke-dasharray="24 14" class="anim-spin"/>
        <rect x="122" y="62" width="116" height="18" rx="5" class="node-box" stroke-width="1.4"/>
        <circle cx="134" cy="71" r="3" fill="${accent}"/>
        <rect x="144" y="69" width="54" height="4" rx="2" class="bar-muted"/>
        <rect x="206" y="69" width="20" height="4" rx="2" fill="${accent}" class="anim-blink-1"/>
        <rect x="122" y="86" width="116" height="18" rx="5" class="node-box" stroke-width="1.4"/>
        <circle cx="134" cy="95" r="3" fill="${secondary}"/>
        <rect x="144" y="93" width="54" height="4" rx="2" class="bar-muted"/>
        <rect x="206" y="93" width="20" height="4" rx="2" fill="${accent}" class="anim-blink-2"/>
        <rect x="122" y="110" width="116" height="18" rx="5" class="node-box" stroke-width="1.4"/>
        <circle cx="134" cy="119" r="3" fill="${accent}"/>
        <rect x="144" y="117" width="54" height="4" rx="2" class="bar-muted"/>
        <rect x="206" y="117" width="20" height="4" rx="2" fill="${accent}" class="anim-blink-3"/>
      </svg>`;
  }

  if (code === 403) {
    return `
      <svg viewBox="0 0 360 190" class="art-svg" role="img" aria-label="HTTP 403 Forbidden">
        <defs>
          <radialGradient id="g403" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="${accent}" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="180" cy="95" r="82" fill="url(#g403)"/>
        <line x1="36" y1="95" x2="128" y2="95" stroke="${secondary}" stroke-width="1.8" stroke-dasharray="4 4"/>
        <line x1="232" y1="95" x2="324" y2="95" class="ring-muted" stroke-width="1.5" stroke-dasharray="4 4"/>
        <circle cx="52" cy="95" r="4" fill="${secondary}" class="anim-deflect"/>
        <g class="anim-pulse-center">
          <path d="M180 50 L220 66 V98 C220 123 198 139 180 146 C162 139 140 123 140 98 V66 Z" class="node-box-accent" stroke="${accent}" stroke-width="2.2"/>
          <rect x="166" y="90" width="28" height="22" rx="4" fill="none" stroke="${accent}" stroke-width="2"/>
          <path d="M172 90 V83 C172 78.5 175.5 75 180 75 C184.5 75 188 78.5 188 83 V90" fill="none" stroke="${accent}" stroke-width="2"/>
          <circle cx="180" cy="101" r="2.5" fill="${accent}"/>
        </g>
      </svg>`;
  }

  if (code === 504) {
    return `
      <svg viewBox="0 0 360 190" class="art-svg" role="img" aria-label="HTTP 504 Gateway Timeout">
        <defs>
          <radialGradient id="g504" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="${accent}" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="180" cy="95" r="82" fill="url(#g504)"/>
        <circle cx="180" cy="95" r="46" class="node-box" stroke-width="2"/>
        <circle cx="180" cy="95" r="38" fill="none" stroke="${accent}" stroke-width="2" stroke-dasharray="165 75" opacity="0.85"/>
        <line x1="180" y1="54" x2="180" y2="60" class="ring-muted" stroke-width="2"/>
        <line x1="180" y1="130" x2="180" y2="136" class="ring-muted" stroke-width="2"/>
        <line x1="139" y1="95" x2="145" y2="95" class="ring-muted" stroke-width="2"/>
        <line x1="215" y1="95" x2="221" y2="95" class="ring-muted" stroke-width="2"/>
        <line x1="180" y1="95" x2="180" y2="66" stroke="${secondary}" stroke-width="2.4" stroke-linecap="round" class="anim-spin-hand"/>
        <circle cx="180" cy="95" r="4" fill="${accent}"/>
        <text x="180" y="121" text-anchor="middle" class="svg-sub" font-size="8.5" font-weight="700" font-family="monospace">TIMEOUT</text>
      </svg>`;
  }

  // 500
  return `
    <svg viewBox="0 0 360 190" class="art-svg" role="img" aria-label="HTTP 500 Internal Server Error">
      <defs>
        <radialGradient id="g500" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${accent}" stop-opacity="0.24"/>
          <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <circle cx="180" cy="95" r="82" fill="url(#g500)"/>
      <path d="M58 65 H118 L138 85 H156" fill="none" class="ring-muted" stroke-width="1.6"/>
      <path d="M58 125 H118 L138 105 H156" fill="none" class="ring-muted" stroke-width="1.6"/>
      <path d="M302 65 H242 L222 85 H204" fill="none" class="ring-muted" stroke-width="1.6"/>
      <path d="M302 125 H242 L222 105 H204" fill="none" class="ring-muted" stroke-width="1.6"/>
      <circle cx="180" cy="95" r="34" fill="none" stroke="${accent}" stroke-width="1.5" class="anim-ripple"/>
      <polygon points="180,61 210,78 210,112 180,129 150,112 150,78" class="node-box-accent" stroke="${accent}" stroke-width="2"/>
      <line x1="180" y1="79" x2="180" y2="99" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="180" cy="109" r="2.2" fill="${accent}"/>
    </svg>`;
}

export function renderStandaloneErrorHtml(options: RenderHtmlErrorOptions): string {
  const code = normalizeCode(Number(options.statusCode));
  const spec = SPECS[code];
  const requestedPath = escapeHtml(options.requestedPath || '/');
  const timestamp = new Date().toISOString();
  const extraMsg = options.errorMessage ? escapeHtml(options.errorMessage) : '';
  const extraDetails = options.errorDetails ? escapeHtml(options.errorDetails) : '';
  const defaultLang = options.defaultLang === 'fa' ? 'fa' : 'en';
  const svgMarkup = buildSvgIllustration(spec);

  const clientData = JSON.stringify({
    code: spec.code,
    reason: spec.reason,
    autoProbe: spec.autoProbe,
    requestedPath: options.requestedPath || '/',
    timestamp,
    defaultLang,
    en: {
      title: spec.titleEn,
      subtitle: extraMsg || spec.subtitleEn,
      hints: spec.hintsEn,
      tag: spec.tagEn,
      retry: spec.autoProbe ? 'Retry & Probe Health' : 'Health Check',
      probing: 'Checking Gateway...',
      home: 'Return to Dashboard',
      back: 'Go Back',
      trace: 'Technical Trace',
      copy: 'Copy',
      copied: 'Copied',
      healthyReload: 'Gateway healthy — reloading workspace...',
      unhealthyPrefix: 'Gateway unreachable or still warming up',
      autoProbeLabel: 'Auto-probe in',
      langBtn: 'FA',
    },
    fa: {
      title: spec.titleFa,
      subtitle: extraMsg || spec.subtitleFa,
      hints: spec.hintsFa,
      tag: spec.tagFa,
      retry: spec.autoProbe ? 'تلاش مجدد و تست زنده دروازه' : 'تست سلامت',
      probing: 'در حال بررسی دروازه...',
      home: 'بازگشت به داشبورد',
      back: 'صفحه قبلی',
      trace: 'ردیابی فنی',
      copy: 'کپی',
      copied: 'کپی شد',
      healthyReload: 'سرویس بازیابی شد — در حال بارگذاری مجدد...',
      unhealthyPrefix: 'دروازه هنوز در دسترس نیست یا در حال راه‌اندازی است',
      autoProbeLabel: 'بررسی خودکار تا',
      langBtn: 'EN',
    },
  });

  return `<!doctype html>
<html lang="${defaultLang}" dir="${defaultLang === 'fa' ? 'rtl' : 'ltr'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>HTTP ${spec.code} · ${spec.reason}</title>
  <script>
    (function () {
      try {
        var lang = localStorage.getItem('panel_language') || localStorage.getItem('nettopology_language') || '${defaultLang}';
        if (lang !== 'fa' && lang !== 'en') lang = '${defaultLang}';
        document.documentElement.lang = lang;
        document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
        var theme = localStorage.getItem('panel_theme') || localStorage.getItem('theme_mode') || 'dark';
        if (theme === 'light') {
          document.documentElement.classList.add('light');
        }
      } catch (e) {}
    })();
  </script>
  <style>
    :root {
      --bg: #060911;
      --card: rgba(10, 15, 28, 0.88);
      --border: rgba(255, 255, 255, 0.11);
      --text: #f1f5f9;
      --muted: #94a3b8;
      --subtle: #334155;
      --grid: rgba(148, 163, 184, 0.055);
      --node-bg: #0b1220;
      --node-stroke: #334155;
      --btn-sec-bg: #0f172a;
      --btn-sec-hover: #1e293b;
      --trace-bg: rgba(0, 0, 0, 0.45);
      --accent: ${spec.accent};
      --secondary: ${spec.secondary};
      --glow: ${spec.glow};
    }
    html.light {
      --bg: #f8fafc;
      --card: rgba(255, 255, 255, 0.96);
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #475569;
      --subtle: #cbd5e1;
      --grid: rgba(148, 163, 184, 0.13);
      --node-bg: #ffffff;
      --node-stroke: #94a3b8;
      --btn-sec-bg: #ffffff;
      --btn-sec-hover: #f1f5f9;
      --trace-bg: #f8fafc;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      max-width: 100%;
      overflow-x: hidden;
    }
    body {
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 24px 16px;
      font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif;
      color: var(--text);
      background-color: var(--bg);
      background-image:
        radial-gradient(720px circle at 50% 16%, var(--glow), transparent 72%),
        linear-gradient(to right, var(--grid) 1px, transparent 1px),
        linear-gradient(to bottom, var(--grid) 1px, transparent 1px);
      background-size: 100% 100%, 40px 40px, 40px 40px;
      line-height: 1.5;
    }
    .card {
      width: 100%;
      max-width: 680px;
      min-width: 0;
      margin: auto;
      overflow: hidden;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 28px;
      backdrop-filter: blur(18px);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
      animation: cardEnter 0.28s cubic-bezier(0.16, 1, 0.3, 1);
    }
    @media (max-width: 480px) {
      .card { padding: 18px; border-radius: 14px; }
    }
    html.light .card { box-shadow: 0 20px 50px rgba(15, 23, 42, 0.08); }
    .meta-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--border);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      min-width: 0;
      max-width: 100%;
    }
    .meta-left {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-width: 0;
      max-width: 100%;
    }
    .meta-code { color: var(--accent); font-weight: 700; letter-spacing: 0.04em; flex-shrink: 0; }
    .meta-sep { color: var(--subtle); flex-shrink: 0; }
    .meta-muted {
      color: var(--muted);
      font-size: 11px;
      min-width: 0;
      max-width: 100%;
      overflow-wrap: anywhere;
      word-wrap: break-word;
    }
    .meta-tools {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      min-width: 0;
      max-width: 100%;
    }
    .chip-btn {
      background: transparent;
      border: 1px solid var(--border);
      color: var(--muted);
      border-radius: 8px;
      padding: 4px 8px;
      font-size: 11px;
      font-family: ui-monospace, monospace;
      cursor: pointer;
      flex-shrink: 0;
    }
    .chip-btn:hover { background: var(--btn-sec-hover); color: var(--text); }
    .grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 24px;
      padding: 26px 0;
      align-items: center;
      min-width: 0;
      max-width: 100%;
    }
    @media (min-width: 640px) {
      .grid { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); }
    }
    .grid > div {
      min-width: 0;
      max-width: 100%;
    }
    .art-svg {
      width: 100%;
      max-width: 300px;
      height: auto;
      display: block;
      margin: 0 auto;
      overflow: hidden;
    }
    .node-box { fill: var(--node-bg); stroke: var(--node-stroke); }
    .node-box-accent { fill: var(--node-bg); }
    .ring-muted { stroke: var(--subtle); }
    .bar-muted { fill: var(--subtle); }
    .svg-title { fill: var(--text); }
    .svg-sub { fill: var(--muted); }
    .code-num {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 56px;
      line-height: 1;
      font-weight: 800;
      letter-spacing: -0.03em;
      font-variant-numeric: tabular-nums;
      color: var(--accent);
      margin-bottom: 10px;
      max-width: 100%;
    }
    h1 {
      font-size: 20px;
      font-weight: 700;
      line-height: 1.4;
      margin-bottom: 8px;
      color: var(--text);
      overflow-wrap: anywhere;
      word-wrap: break-word;
      max-width: 100%;
    }
    .subtitle {
      font-size: 13px;
      color: var(--muted);
      margin-bottom: 14px;
      overflow-wrap: anywhere;
      word-wrap: break-word;
      max-width: 100%;
    }
    .hints {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
      max-width: 100%;
    }
    .hints li {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      font-size: 12px;
      color: var(--muted);
      min-width: 0;
      max-width: 100%;
    }
    .hints li > span:last-child {
      min-width: 0;
      flex: 1;
      overflow-wrap: anywhere;
      word-wrap: break-word;
    }
    .hint-dot { width: 6px; height: 6px; border-radius: 999px; background: var(--accent); margin-top: 7px; flex-shrink: 0; }
    .probe-bar {
      display: none;
      flex-wrap: wrap;
      margin-bottom: 16px;
      padding: 10px 14px;
      border-radius: 11px;
      border: 1px solid var(--border);
      font-size: 12px;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      min-width: 0;
      max-width: 100%;
    }
    .probe-bar.visible { display: flex; }
    #probeMsg {
      min-width: 0;
      flex: 1 1 200px;
      overflow-wrap: anywhere;
      word-wrap: break-word;
    }
    #probeCountdown { flex-shrink: 0; }
    .probe-bar.ok { border-color: rgba(16, 185, 129, 0.4); background: rgba(16, 185, 129, 0.12); color: #34d399; }
    html.light .probe-bar.ok { color: #047857; }
    .probe-bar.err { border-color: rgba(245, 158, 11, 0.4); background: rgba(245, 158, 11, 0.12); color: #fbbf24; }
    html.light .probe-bar.err { color: #b45309; }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-top: 18px;
      border-top: 1px solid var(--border);
      min-width: 0;
      max-width: 100%;
    }
    .btn-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      min-width: 0;
      max-width: 100%;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      padding: 10px 16px;
      border-radius: 11px;
      font-size: 12px;
      font-weight: 700;
      line-height: 1.35;
      text-align: center;
      white-space: normal;
      max-width: 100%;
      overflow-wrap: anywhere;
      word-wrap: break-word;
      cursor: pointer;
      border: 1px solid transparent;
      text-decoration: none;
      transition: transform 0.15s ease, opacity 0.15s ease, background-color 0.15s ease;
    }
    .btn:active { transform: scale(0.98); }
    .btn-primary { background: var(--accent); color: #ffffff !important; box-shadow: 0 8px 20px var(--glow); }
    .btn-primary:hover { opacity: 0.92; }
    .btn-secondary { background: var(--btn-sec-bg); border-color: var(--border); color: var(--text); font-weight: 600; }
    .btn-secondary:hover { background: var(--btn-sec-hover); }
    .btn-ghost { background: transparent; color: var(--muted); font-weight: 500; padding: 8px 10px; }
    .btn-ghost:hover { color: var(--text); background: var(--btn-sec-hover); }
    .trace {
      display: none;
      margin-top: 14px;
      padding: 12px;
      border-radius: 11px;
      border: 1px solid var(--border);
      background: var(--trace-bg);
      font-family: ui-monospace, monospace;
      font-size: 11px;
      color: var(--muted);
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
    }
    .trace.open { display: block; }
    .trace-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      min-width: 0;
      max-width: 100%;
    }
    .trace-head > span {
      min-width: 0;
      flex: 1 1 200px;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .trace-pre {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--border);
      white-space: pre-wrap;
      word-break: break-all;
      overflow-wrap: anywhere;
      max-width: 100%;
      overflow-x: auto;
      font-size: 10.5px;
    }

    @keyframes cardEnter { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes hopX { 0%, 100% { transform: translateX(0); opacity: 0.4; } 50% { transform: translateX(46px); opacity: 1; } }
    @keyframes pulseCenter { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.06); } }
    @keyframes rippleOut { 0% { transform: scale(0.85); opacity: 0.72; } 100% { transform: scale(1.48); opacity: 0; } }
    @keyframes floatY { 0%, 100% { transform: translateY(-2px); } 50% { transform: translateY(3px); } }
    @keyframes spinOrbit { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    @keyframes blinkWave { 0%, 100% { opacity: 0.25; } 50% { opacity: 1; } }
    @keyframes deflectX { 0% { transform: translateX(0); opacity: 0.4; } 55% { transform: translateX(74px); opacity: 1; } 100% { transform: translateX(26px); opacity: 0; } }

    .anim-hop-x { animation: hopX 2.2s ease-in-out infinite; }
    .anim-pulse-center { transform-origin: 180px 95px; animation: pulseCenter 2.4s ease-in-out infinite; }
    .anim-ripple { transform-origin: 180px 95px; animation: rippleOut 2s ease-out infinite; }
    .anim-float-y { animation: floatY 2.8s ease-in-out infinite; }
    .anim-spin { transform-origin: 180px 95px; animation: spinOrbit 14s linear infinite; }
    .anim-spin-hand { transform-origin: 180px 95px; animation: spinOrbit 6s linear infinite; }
    .anim-blink-1 { animation: blinkWave 1.5s ease-in-out 0s infinite; }
    .anim-blink-2 { animation: blinkWave 1.5s ease-in-out 0.25s infinite; }
    .anim-blink-3 { animation: blinkWave 1.5s ease-in-out 0.5s infinite; }
    .anim-deflect { animation: deflectX 2s ease-out infinite; }

    @media (prefers-reduced-motion: reduce) {
      .card, .anim-hop-x, .anim-pulse-center, .anim-ripple, .anim-float-y, .anim-spin, .anim-spin-hand, .anim-blink-1, .anim-blink-2, .anim-blink-3, .anim-deflect {
        animation: none !important;
      }
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="meta-bar">
      <div class="meta-left">
        <span class="meta-code">HTTP ${spec.code}</span>
        <span class="meta-sep">·</span>
        <span class="meta-muted">${spec.reason}</span>
      </div>
      <div class="meta-tools">
        <span id="metaTag" class="meta-muted">${escapeHtml(defaultLang === 'fa' ? spec.tagFa : spec.tagEn)}</span>
        <button id="themeToggle" type="button" class="chip-btn" aria-label="Toggle theme">◐</button>
        <button id="langToggle" type="button" class="chip-btn">${defaultLang === 'fa' ? 'EN' : 'FA'}</button>
      </div>
    </div>

    <div class="grid">
      <div>${svgMarkup}</div>
      <div>
        <div class="code-num">${spec.code}</div>
        <h1 id="errTitle">${escapeHtml(defaultLang === 'fa' ? spec.titleFa : spec.titleEn)}</h1>
        <p id="errSubtitle" class="subtitle">${escapeHtml(extraMsg || (defaultLang === 'fa' ? spec.subtitleFa : spec.subtitleEn))}</p>
        <ul id="errHints" class="hints">
          ${(defaultLang === 'fa' ? spec.hintsFa : spec.hintsEn)
            .map((h) => `<li><span class="hint-dot"></span><span>${escapeHtml(h)}</span></li>`)
            .join('')}
        </ul>
      </div>
    </div>

    <div id="probeBar" class="probe-bar">
      <span id="probeMsg"></span>
      <span id="probeCountdown" class="meta-muted"></span>
    </div>

    <div class="actions">
      <div class="btn-row">
        ${
          spec.autoProbe
            ? `<button id="retryBtn" type="button" class="btn btn-primary">${escapeHtml(defaultLang === 'fa' ? 'تلاش مجدد و تست زنده دروازه' : 'Retry & Probe Health')}</button>
               <a id="homeBtn" href="/" class="btn btn-secondary">${escapeHtml(defaultLang === 'fa' ? 'بازگشت به داشبورد' : 'Return to Dashboard')}</a>`
            : `<a id="homeBtn" href="/" class="btn btn-primary">${escapeHtml(defaultLang === 'fa' ? 'بازگشت به داشبورد' : 'Return to Dashboard')}</a>
               <button id="backBtn" type="button" class="btn btn-secondary">${escapeHtml(defaultLang === 'fa' ? 'صفحه قبلی' : 'Go Back')}</button>
               <button id="retryBtn" type="button" class="btn btn-secondary">${escapeHtml(defaultLang === 'fa' ? 'تست سلامت' : 'Health Check')}</button>`
        }
      </div>
      <button id="traceBtn" type="button" class="btn btn-ghost">${escapeHtml(defaultLang === 'fa' ? 'ردیابی فنی' : 'Technical Trace')}</button>
    </div>

    <div id="traceBox" class="trace">
      <div class="trace-head">
        <span>PATH: ${requestedPath} · UTC: ${timestamp}</span>
        <button id="copyBtn" type="button" class="chip-btn">${defaultLang === 'fa' ? 'کپی' : 'Copy'}</button>
      </div>
      ${extraDetails ? `<pre class="trace-pre">${extraDetails}</pre>` : ''}
    </div>
  </main>

  <script>
    (function () {
      var DATA = ${clientData};
      var lang = document.documentElement.lang === 'fa' ? 'fa' : 'en';
      var titleEl = document.getElementById('errTitle');
      var subEl = document.getElementById('errSubtitle');
      var hintsEl = document.getElementById('errHints');
      var tagEl = document.getElementById('metaTag');
      var retryBtn = document.getElementById('retryBtn');
      var homeBtn = document.getElementById('homeBtn');
      var backBtn = document.getElementById('backBtn');
      var traceBtn = document.getElementById('traceBtn');
      var traceBox = document.getElementById('traceBox');
      var copyBtn = document.getElementById('copyBtn');
      var probeBar = document.getElementById('probeBar');
      var probeMsg = document.getElementById('probeMsg');
      var probeCountdown = document.getElementById('probeCountdown');
      var langToggle = document.getElementById('langToggle');
      var themeToggle = document.getElementById('themeToggle');

      function applyLang(nextLang) {
        lang = nextLang === 'fa' ? 'fa' : 'en';
        var copy = DATA[lang];
        document.documentElement.lang = lang;
        document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
        titleEl.textContent = copy.title;
        subEl.textContent = copy.subtitle;
        tagEl.textContent = copy.tag;
        hintsEl.innerHTML = '';
        copy.hints.forEach(function (h) {
          var li = document.createElement('li');
          var dot = document.createElement('span');
          dot.className = 'hint-dot';
          var txt = document.createElement('span');
          txt.textContent = h;
          li.appendChild(dot);
          li.appendChild(txt);
          hintsEl.appendChild(li);
        });
        if (retryBtn) retryBtn.textContent = copy.retry;
        if (homeBtn) homeBtn.textContent = copy.home;
        if (backBtn) backBtn.textContent = copy.back;
        if (traceBtn) traceBtn.textContent = copy.trace;
        if (copyBtn) copyBtn.textContent = copy.copy;
        if (langToggle) langToggle.textContent = copy.langBtn;
      }

      applyLang(lang);

      if (langToggle) {
        langToggle.addEventListener('click', function () {
          applyLang(lang === 'fa' ? 'en' : 'fa');
        });
      }
      if (themeToggle) {
        themeToggle.addEventListener('click', function () {
          document.documentElement.classList.toggle('light');
        });
      }
      if (backBtn) {
        backBtn.addEventListener('click', function () {
          if (window.history.length > 1) window.history.back();
          else window.location.assign('/');
        });
      }
      if (traceBtn && traceBox) {
        traceBtn.addEventListener('click', function () {
          traceBox.classList.toggle('open');
        });
      }
      if (copyBtn) {
        copyBtn.addEventListener('click', function () {
          var payload = JSON.stringify({
            httpStatus: DATA.code,
            reason: DATA.reason,
            path: window.location.pathname || DATA.requestedPath,
            timestamp: DATA.timestamp
          }, null, 2);
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(payload).then(function () {
              copyBtn.textContent = DATA[lang].copied;
              setTimeout(function () { copyBtn.textContent = DATA[lang].copy; }, 1600);
            });
          }
        });
      }

      function runProbe(autoReloadOnOk) {
        var copy = DATA[lang];
        if (retryBtn) retryBtn.textContent = copy.probing;
        var started = performance.now();
        fetch('/api/health', { cache: 'no-store' })
          .then(function (res) {
            var ms = Math.max(1, Math.round(performance.now() - started));
            if (res.ok) {
              probeBar.className = 'probe-bar visible ok';
              probeMsg.textContent = copy.healthyReload + ' (' + ms + ' ms)';
              probeCountdown.textContent = '200 OK';
              if (autoReloadOnOk) {
                setTimeout(function () {
                  window.location.replace(window.location.pathname.indexOf('/error/') === 0 ? '/' : window.location.href);
                }, 900);
              }
            } else {
              probeBar.className = 'probe-bar visible err';
              probeMsg.textContent = copy.unhealthyPrefix + ' (HTTP ' + res.status + ' · ' + ms + ' ms)';
            }
          })
          .catch(function () {
            probeBar.className = 'probe-bar visible err';
            probeMsg.textContent = copy.unhealthyPrefix;
          })
          .finally(function () {
            if (retryBtn) retryBtn.textContent = DATA[lang].retry;
          });
      }

      if (retryBtn) {
        retryBtn.addEventListener('click', function () { runProbe(true); });
      }

      if (DATA.autoProbe && window.location.pathname.indexOf('/error/') !== 0) {
        var sec = 5;
        probeBar.className = 'probe-bar visible err';
        probeMsg.textContent = DATA[lang].unhealthyPrefix;
        probeCountdown.textContent = DATA[lang].autoProbeLabel + ' ' + sec + 's';
        setInterval(function () {
          sec -= 1;
          if (sec <= 0) {
            sec = 5;
            runProbe(true);
          }
          probeCountdown.textContent = DATA[lang].autoProbeLabel + ' ' + sec + 's';
        }, 1000);
      }
    })();
  </script>
</body>
</html>`;
}

export function ensureStaticErrorPages(projectRoot: string): string {
  const targetDir = path.join(projectRoot, 'public', 'errors');
  try {
    fs.mkdirSync(targetDir, { recursive: true });
    for (const code of SUPPORTED_ERROR_CODES) {
      const html = renderStandaloneErrorHtml({
        statusCode: code,
        requestedPath: '/',
      });
      fs.writeFileSync(path.join(targetDir, `${code}.html`), html, 'utf-8');
    }
  } catch (err) {
    console.warn('[ErrorPages] Could not write static public/errors HTML files:', err);
  }
  return targetDir;
}
