import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Minus,
  Maximize2,
  Minimize2,
  Search,
  Plus,
  Check,
  Network,
  Server,
  LayoutGrid,
  BarChart3,
  PieChart,
  Hash,
  BarChart2,
  Lock,
  CalendarClock,
  KeyRound,
  Activity,
  Users,
  ShieldCheck,
  Clock,
  Gauge,
  Mail,
  Cpu,
  Shield,
  FileText,
  Award,
  Timer,
  Headphones,
  UserCheck,
  LogIn,
  ShieldAlert,
  PhoneCall,
  ListFilter,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import {
  DEFAULT_HOME_WIDGET_REFRESH_SECONDS,
  HOME_WIDGET_REFRESH_OPTIONS,
  HomeDashboardPermissions,
  HomeFortigateConnectorOption,
  HomeImagicleConnectorOption,
  HomeImagicleLeaderboardTab,
  HomeImagicleScope,
  HomeImagicleTimeRange,
  HomeSdpConnectorOption,
  HomeWidgetCategory,
  HomeWidgetChartMode,
  HomeWidgetId,
  HomeWidgetSize,
  ManageEngineSdpDateRangePreset,
} from '../../types';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import { SDP_COMPETITIVE_TIMEFRAMES, SDP_TIMEFRAME_PRESETS } from '../../utils/sdpDatePresets';
import { isSdpCompetitiveWidgetId, resolveDefaultSdpWidgetTimeframe } from './SdpCompetitiveWidgets';

export interface HomeWidgetDefinition {
  widgetId: HomeWidgetId;
  category: HomeWidgetCategory;
  titleEn: string;
  titleFa: string;
  descriptionEn: string;
  descriptionFa: string;
  supportedModes: HomeWidgetChartMode[];
  defaultMode: HomeWidgetChartMode;
  defaultSize: HomeWidgetSize;
  icon: React.ComponentType<{ className?: string }>;
}

export const HOME_WIDGET_CATALOG: HomeWidgetDefinition[] = [
  {
    widgetId: 'panel_host_resources',
    category: 'infra',
    titleEn: 'Panel Server Resources (CPU, RAM, DB Disk & Network)',
    titleFa: 'منابع سرور میزبان پنل (CPU، رم، دیسک دیتابیس و شبکه)',
    descriptionEn:
      'Live CPU utilization, RAM consumption, storage usage on the database disk partition, and real-time Rx/Tx network bandwidth of the server hosting this panel.',
    descriptionFa:
      'نمایش لحظه‌ای مصرف پردازنده (CPU)، حافظه رم (RAM)، فضای پارتیشن میزبان دیتابیس و پهنای باند دریافت و ارسال شبکه سرور نصب‌شده.',
    supportedModes: ['number', 'bar', 'donut', 'table'],
    defaultMode: 'number',
    defaultSize: '2',
    icon: Cpu,
  },
  {
    widgetId: 'devices_status',
    category: 'infra',
    titleEn: 'Added Network Devices & Online Status',
    titleFa: 'تجهیزات شبکه اضافه‌شده و وضعیت آنلاین',
    descriptionEn:
      'Live count of enrolled switches, routers, APs, and firewalls split by online/offline reachability.',
    descriptionFa:
      'نمایش تعداد کل سوییچ‌ها، روترها، اکسس‌پوینت‌ها و فایروال‌های ثبت‌شده به تفکیک برخط و آفلاین.',
    supportedModes: ['donut', 'bar', 'number', 'table'],
    defaultMode: 'donut',
    defaultSize: '1',
    icon: Network,
  },
  {
    widgetId: 'servers_fleet',
    category: 'infra',
    titleEn: 'Windows & Linux Servers Fleet',
    titleFa: 'تعداد سرورهای ویندوزی و لینوکسی',
    descriptionEn:
      'Distribution of enrolled remote servers across Windows and Linux operating systems with service tags.',
    descriptionFa:
      'تفکیک سرورهای ریموت ثبت‌شده به تفکیک سیستم‌عامل ویندوز و لینوکس همراه با وضعیت و سرویس‌ها.',
    supportedModes: ['bar', 'donut', 'number', 'table'],
    defaultMode: 'bar',
    defaultSize: '1',
    icon: Server,
  },
  {
    widgetId: 'ad_locked_users',
    category: 'ad',
    titleEn: 'AD Currently Locked-Out Users',
    titleFa: 'کاربران قفل‌شده (Locked-Out) اکتیودایرکتوری',
    descriptionEn:
      'Live count and list of Active Directory accounts currently locked out plus imminent pre-lockout risk, with direct jump to Event 4740 Investigator.',
    descriptionFa:
      'تعداد و لیست زنده اکانت‌های قفل‌شده در Active Directory همراه با هشدار آستانه قفل شدن و ارجاع مستقیم به ردیاب Event 4740.',
    supportedModes: ['donut', 'bar', 'number', 'table'],
    defaultMode: 'donut',
    defaultSize: '1',
    icon: Lock,
  },
  {
    widgetId: 'ad_password_expiring',
    category: 'ad',
    titleEn: 'AD Passwords Expiring (3 / 7 / 30 Days)',
    titleFa: 'انقضای رمز عبور AD در ۳، ۷ و ۳۰ روز آینده',
    descriptionEn:
      'Tracks active domain users whose passwords will expire within the next 3, 7, and 30 days so HelpDesk can prevent lockouts proactively.',
    descriptionFa:
      'شمارش و فهرست کاربران فعالی که رمز عبورشان ظرف ۳، ۷ یا ۳۰ روز آینده منقضی می‌شود جهت پیشگیری از قطع دسترسی.',
    supportedModes: ['bar', 'donut', 'number', 'table'],
    defaultMode: 'bar',
    defaultSize: '2',
    icon: CalendarClock,
  },
  {
    widgetId: 'ad_password_expired',
    category: 'ad',
    titleEn: 'AD Expired Passwords',
    titleFa: 'رمزهای منقضی‌شده اکتیودایرکتوری',
    descriptionEn:
      'Visual breakdown and compliance gauge for active accounts with aged-out passwords or forced logon reset flags.',
    descriptionFa:
      'نمودار، شاخص سلامت و تفکیک عددی حساب‌های فعالی که رمز عبورشان منقضی یا نیازمند تغییر در ورود بعدی است.',
    supportedModes: ['donut', 'bar', 'number', 'table'],
    defaultMode: 'donut',
    defaultSize: '1',
    icon: KeyRound,
  },
  {
    widgetId: 'exchange_mailboxes_over_5gb',
    category: 'ad',
    titleEn: 'Exchange Mailboxes > 5 GB',
    titleFa: 'میل‌باکس‌های بالای ۵ گیگابایت (Exchange)',
    descriptionEn:
      'Displays total count of Exchange users whose mailbox usage exceeds 5 GB along with the last 7 heaviest mailbox usernames.',
    descriptionFa:
      'نمایش تعداد کل کاربران با مصرف میل‌باکس بالای ۵ گیگابایت در سرور Exchange همراه با نام کاربری و حجم ۷ کاربر آخر.',
    supportedModes: ['number', 'bar', 'donut', 'table'],
    defaultMode: 'number',
    defaultSize: '2',
    icon: Mail,
  },
  {
    widgetId: 'fortigate_ports',
    category: 'fortigate',
    titleEn: 'FortiGate Port & Link Health',
    titleFa: 'وضعیت پورت‌ها و ترافیک FortiGate',
    descriptionEn:
      'Live link health gauge, port status matrix, and Rx/Tx throughput charts for monitored firewall interfaces.',
    descriptionFa:
      'گیج سلامت لینک‌ها، ماتریس رنگی وضعیت پورت‌ها و نمودار پهنای باند دریافت/ارسال اینترفیس‌های فورتی‌گیت.',
    supportedModes: ['bar', 'donut', 'number', 'table'],
    defaultMode: 'bar',
    defaultSize: '2',
    icon: Activity,
  },
  {
    widgetId: 'fortigate_auth_users',
    category: 'fortigate',
    titleEn: 'FortiGate Authenticated Users',
    titleFa: 'کاربران احرازهویت‌شده فورتی‌گیت',
    descriptionEn:
      'KPI counter and visual breakdown of active Firewall Auth and FSSO sessions across groups.',
    descriptionFa:
      'آمار لحظه‌ای و نمودار تفکیک کاربران احرازهویت‌شده در فایروال (Firewall Auth و FSSO) بر اساس گروه.',
    supportedModes: ['donut', 'bar', 'number', 'table'],
    defaultMode: 'donut',
    defaultSize: '1',
    icon: Users,
  },
  {
    widgetId: 'forticlient_vpn_users',
    category: 'fortigate',
    titleEn: 'Connected FortiClient VPN',
    titleFa: 'کاربران متصل FortiClient / VPN',
    descriptionEn:
      'Active VPN tunnel count, SSL-VPN vs IPsec ratio split, and group distribution charts.',
    descriptionFa:
      'آمار کلی متصلین VPN و نمودار نسبت تونل‌های SSL-VPN به IPsec و تفکیک گروه‌های کاربری.',
    supportedModes: ['donut', 'bar', 'number', 'table'],
    defaultMode: 'donut',
    defaultSize: '1',
    icon: ShieldCheck,
  },
  {
    widgetId: 'forticlient_top_durations',
    category: 'fortigate',
    titleEn: 'Longest VPN Session Durations',
    titleFa: 'طولانی‌ترین زمان‌های اتصال VPN',
    descriptionEn:
      'Ranked visual bar and column charts of longest active FortiClient VPN durations with longest/average KPIs.',
    descriptionFa:
      'نمودار رتبه‌بندی طولانی‌ترین نشست‌های فعال VPN به همراه آمار بیشترین و میانگین مدت اتصال.',
    supportedModes: ['bar', 'table', 'donut', 'number'],
    defaultMode: 'bar',
    defaultSize: '2',
    icon: Clock,
  },
  {
    widgetId: 'fortigate_top_bandwidth',
    category: 'fortigate',
    titleEn: 'Top Bandwidth Consumers',
    titleFa: 'پر‌مصرف‌ترین کاربران پهنای باند',
    descriptionEn:
      'Visual charts and KPI totals of top firewall traffic consumers and real-time throughput.',
    descriptionFa:
      'نمودار ستونی، میله‌ای و دایره‌ای پرمصرف‌ترین کاربران ترافیک فایروال و سرعت لحظه‌ای کل.',
    supportedModes: ['bar', 'donut', 'table', 'number'],
    defaultMode: 'bar',
    defaultSize: '2',
    icon: Gauge,
  },
  {
    widgetId: 'ssl_certificates',
    category: 'governance',
    titleEn: 'SSL/TLS Certificates Lifecycle',
    titleFa: 'وضعیت و انقضای گواهینامه‌های SSL',
    descriptionEn:
      'Real-time health breakdown of monitored SSL/TLS certificates across valid, expiring soon, critical (≤7d), expired, and failed TLS checks.',
    descriptionFa:
      'نمایش لحظه‌ای وضعیت گواهینامه‌های SSL/TLS دامنه و سروری به تفکیک معتبر، نزدیک انقضا، بحرانی (≤۷ روز)، منقضی‌شده و خطای بررسی.',
    supportedModes: ['donut', 'number', 'bar', 'table'],
    defaultMode: 'donut',
    defaultSize: '1',
    icon: Shield,
  },
  {
    widgetId: 'contracts_overview',
    category: 'governance',
    titleEn: 'Contracts & SLA Repository',
    titleFa: 'خلاصه قراردادها و SLA',
    descriptionEn:
      'Active, in-renewal, expiring soon (≤45d), and expired vendor contracts with committed totals and upcoming renewal schedule.',
    descriptionFa:
      'پایش وضعیت قراردادهای فعال، در حال تمدید، نزدیک به پایان مهلت (≤۴۵ روز) و منقضی‌شده همراه با ارزش مالی و سررسیدهای پیش‌رو.',
    supportedModes: ['number', 'donut', 'bar', 'table'],
    defaultMode: 'number',
    defaultSize: '1',
    icon: FileText,
  },
  {
    widgetId: 'licenses_overview',
    category: 'governance',
    titleEn: 'Hardware & Software Licenses',
    titleFa: 'مدیریت لایسنس‌ها و اشتراک‌ها',
    descriptionEn:
      'Tracks active, expiring soon (≤30d), expired, and suspended device/server licenses with vendor distribution and renewal deadlines.',
    descriptionFa:
      'نمایش وضعیت لایسنس‌های فعال، در شرف انقضا (≤۳۰ روز)، منقضی‌شده و معلق تجهیزات و سرورها به تفکیک سازنده و سررسید تمدید.',
    supportedModes: ['number', 'donut', 'bar', 'table'],
    defaultMode: 'number',
    defaultSize: '1',
    icon: Award,
  },
  {
    widgetId: 'sdp_technician_ticket_load',
    category: 'itsm',
    titleEn: 'Ticket Load by Technician & Status',
    titleFa: 'تعداد تیکت‌های هر کارشناس و وضعیت تیکت‌ها',
    descriptionEn:
      'Real-time ManageEngine ServiceDesk Plus ticket distribution across technicians broken down by Open, In Progress, On Hold, SLA Overdue, and Closed statuses.',
    descriptionFa:
      'نمایش لحظه‌ای بار کاری و تعداد تیکت‌های هر کارشناس ManageEngine ServiceDesk Plus به تفکیک وضعیت‌های باز، در حال انجام، تعلیق، تاخیر SLA و بسته‌شده.',
    supportedModes: ['bar', 'table', 'donut', 'number'],
    defaultMode: 'bar',
    defaultSize: '2',
    icon: Headphones,
  },
  {
    widgetId: 'sdp_queue_status_competition',
    category: 'itsm',
    titleEn: 'Staff Queue & Ticket Status',
    titleFa: 'وضعیت کارتابل کارکنان',
    descriptionEn:
      'TV monitor widget counting tickets across custom-selected SDP statuses and technicians with visual workload bars and status alerts.',
    descriptionFa:
      'نمایش مانیتوری تعداد تیکت‌های کارشناسان انتخابی بر اساس وضعیت‌های دلخواه شما جهت رصد دقیق و توازن کارتابل کارکنان.',
    supportedModes: ['number', 'bar', 'table', 'donut'],
    defaultMode: 'number',
    defaultSize: '2',
    icon: ListFilter,
  },
  {
    widgetId: 'sdp_resolution_speed',
    category: 'itsm',
    titleEn: 'SDP Resolution Speed (Last N Tickets)',
    titleFa: 'سرعت حل تیکت (ثبت تا مرتفع‌شدن · N تیکت آخر)',
    descriptionEn:
      'Measures elapsed time from ticket creation to resolution across the last N resolved tickets for selected technicians, spotlighting fastest vs slowest.',
    descriptionFa:
      'محاسبه زمان دقیق حل تیکت از لحظه ثبت تا مرتفع‌شدن در N تیکت آخر کارشناسان انتخابی همراه با نشان سریع‌ترین و کندترین کارشناس.',
    supportedModes: ['number', 'bar', 'table', 'donut'],
    defaultMode: 'number',
    defaultSize: '2',
    icon: Clock,
  },
  {
    widgetId: 'sdp_most_resolved',
    category: 'itsm',
    titleEn: 'SDP Most Resolved Tickets by Technician',
    titleFa: 'برترین کارشناسان حل تیکت (بیشترین حل‌شده)',
    descriptionEn:
      'Performance ranking showing selected technicians by resolved & closed tickets within Today, Yesterday, 7d, 14d, 30d, 60d, 90d, 180d, or 1y.',
    descriptionFa:
      'جدول عملکرد بیشترین تیکت‌های حل‌شده و بسته‌شده برای کارشناسان انتخابی در بازه زمانی دلخواه از امروز تا یک سال گذشته.',
    supportedModes: ['number', 'bar', 'table', 'donut'],
    defaultMode: 'number',
    defaultSize: '2',
    icon: Trophy,
  },
  {
    widgetId: 'sdp_reopened_tickets',
    category: 'itsm',
    titleEn: 'SDP Reopened Tickets Watch',
    titleFa: 'پایش تیکت‌های بازگشایی‌شده (Reopened)',
    descriptionEn:
      'Identifies technicians whose resolved tickets were reopened inside your chosen timeframe alongside zero-reopen quality champions.',
    descriptionFa:
      'شناسایی کارشناسانی که تیکت‌هایشان در بازه زمانی انتخابی مجدداً باز شده همراه با معرفی برترین‌های بدون بازگشایی.',
    supportedModes: ['number', 'bar', 'table', 'donut'],
    defaultMode: 'number',
    defaultSize: '2',
    icon: RotateCcw,
  },
  {
    widgetId: 'sdp_first_response_sla',
    category: 'itsm',
    titleEn: 'SDP First Response & SLA Discipline',
    titleFa: 'سرعت پاسخ اولیه و انضباط SLA کارشناسان',
    descriptionEn:
      'Tracks technician speed of first response and SLA compliance rate to drive faster initial triage and highlight breach risks on wallboards.',
    descriptionFa:
      'پایش سرعت اولین پاسخ به کاربر و نرخ رعایت SLA برای کارشناسان انتخابی جهت نمایش ریسک تاخیر و سریع‌ترین پاسخ‌دهندگان.',
    supportedModes: ['number', 'bar', 'table', 'donut'],
    defaultMode: 'number',
    defaultSize: '2',
    icon: Timer,
  },
  {
    widgetId: 'sdp_technician_arena',
    category: 'itsm',
    titleEn: 'Top ServiceDesk Performers Index',
    titleFa: 'شاخص برترین کارشناسان سرویس‌دسک',
    descriptionEn:
      'Executive wallboard scoring technicians from 0 to 100 by combining resolved volume, resolution speed, SLA compliance, and low reopen rate.',
    descriptionFa:
      'تابلوی جامع ارزیابی برترین کارشناسان سرویس‌دسک با ترکیب حجم حل تیکت، سرعت عمل، پایبندی به SLA و نرخ بازگشایی پایین روی مانیتور تیم.',
    supportedModes: ['number', 'table', 'bar', 'donut'],
    defaultMode: 'number',
    defaultSize: '2',
    icon: Award,
  },
  {
    widgetId: 'panel_active_sessions',
    category: 'audit',
    titleEn: 'Active Panel Users & Multi-Device Sessions',
    titleFa: 'کاربران آنلاین و نشست‌های فعال پنل',
    descriptionEn:
      'Live list of users currently logged into the panel with login start time, duration, online/idle status, IP, browser, OS, and per-device sessions (desktop, mobile, tablet).',
    descriptionFa:
      'نمایش لحظه‌ای تعداد و لیست کاربران لاگین‌شده در پنل، زمان شروع ورود، مدت حضور، وضعیت آنلاین/کم‌فعال و تفکیک نشست‌های چنددستگاهی (دسکتاپ، موبایل، تبلت).',
    supportedModes: ['number', 'table', 'donut', 'bar'],
    defaultMode: 'table',
    defaultSize: '2',
    icon: UserCheck,
  },
  {
    widgetId: 'panel_login_activity_24h',
    category: 'audit',
    titleEn: 'Panel Login Reports & Auth Summary',
    titleFa: 'گزارش ورود کاربران پنل و روش‌های احراز هویت',
    descriptionEn:
      'Audit summary from User Login Reports (1h / 24h / 7d / 30d): successful logins, unique users, IPs, browsers, Local/AD/2FA/Trusted methods, and device types.',
    descriptionFa:
      'خلاصه گزارشات ورود کاربران (۱ ساعته، ۲۴ ساعته، ۷ روزه، ۳۰ روزه): تعداد لاگین موفق، کاربران یکتا، IPها، مرورگرها، روش‌های احراز هویت و نوع دستگاه‌ها.',
    supportedModes: ['donut', 'bar', 'number', 'table'],
    defaultMode: 'donut',
    defaultSize: '2',
    icon: LogIn,
  },
  {
    widgetId: 'panel_failed_logins_blocked',
    category: 'audit',
    titleEn: 'Failed Logins & Blocked Users / IPs',
    titleFa: 'ورودهای ناموفق و کاربران / IPهای مسدودشده',
    descriptionEn:
      'Tracks failed login attempts, blocked login hits, active blacklist rules (IPs & users), top offending source IPs, and recent security alerts.',
    descriptionFa:
      'پایش تلاش‌های ناموفق ورود، درخواست‌های مسدودشده، لیست سیاه فعال کاربران و IPها، آدرس‌های پرخطر و رویدادهای اخیر امنیتی پنل.',
    supportedModes: ['number', 'bar', 'donut', 'table'],
    defaultMode: 'number',
    defaultSize: '2',
    icon: ShieldAlert,
  },
  {
    widgetId: 'imagicle_total_calls',
    category: 'voip',
    titleEn: 'Imagicle Total Calls (Organization or Department)',
    titleFa: 'تعداد تماس‌های کل ایمجیکل (کل سازمان یا واحد خاص)',
    descriptionEn:
      'Live Imagicle VoIP call volume, answer/missed ratio, internal vs external breakdown, and talk duration. Add multiple instances to monitor different departments side by side.',
    descriptionFa:
      'نمایش تعداد تماس‌های کل ایمجیکل، نرخ پاسخ/بی‌پاسخ، تفکیک تماس داخلی و بیرون سازمان و مدت مکالمه. می‌توانید چند نمونه مجزا برای واحدهای مختلف اضافه کنید.',
    supportedModes: ['number', 'donut', 'bar', 'table'],
    defaultMode: 'number',
    defaultSize: '1',
    icon: PhoneCall,
  },
  {
    widgetId: 'imagicle_user_leaderboard',
    category: 'voip',
    titleEn: 'Imagicle User Performance Leaderboard',
    titleFa: 'رتبه‌بندی عملکرد کاربران ایمجیکل',
    descriptionEn:
      'Configurable VoIP user ranking widget: multi-select one or more metrics (Inbound, Internal, External, Self Calls, Highest Missed Rate), scope to Whole Organization or a specific Department with global cross-department user search, toggle user counts, and add multiple instances.',
    descriptionFa:
      'ویجت رتبه‌بندی عملکرد کاربران ایمجیکل با قابلیت انتخاب تکی یا چندگانه معیارها (ورودی، داخلی، بیرون سازمان، تماس با خود، نرخ بی‌پاسخ)، محدوده کل سازمان یا دپارتمان خاص همراه با جستجوی کاربران در کل سازمان فارغ از دپارتمان، تنظیم حداقل تماس ورودی و افزودن چند نمونه مجزا.',
    supportedModes: ['table', 'bar', 'donut', 'number'],
    defaultMode: 'table',
    defaultSize: '2',
    icon: Award,
  },
];

export interface HomeWidgetAddExtras {
  connectorId?: string;
  refreshIntervalSeconds?: number;
  topLimit?: number;
  imagicleScope?: HomeImagicleScope;
  imagicleDepartment?: string;
  imagicleUsers?: string[];
  imagicleRange?: HomeImagicleTimeRange;
  imagicleLeaderboardTab?: HomeImagicleLeaderboardTab;
  imagicleLeaderboardTabs?: HomeImagicleLeaderboardTab[];
  imagicleShowUserCount?: boolean;
  imagicleMinInbound?: number;
  imagicleIncludeZeroCallUsers?: boolean;
  imagicleShowDuration?: boolean;
  imagicleShowDepartment?: boolean;
  imagicleShowTotalCalls?: boolean;
  sdpTimeframe?: ManageEngineSdpDateRangePreset;
  sdpRecentTicketCount?: number;
  sdpRecentScope?: 'per_tech' | 'overall';
  titleOverride?: string;
}

interface HomeWidgetCatalogModalProps {
  isOpen: boolean;
  isLightMode: boolean;
  isEn: boolean;
  permissions: HomeDashboardPermissions;
  existingWidgetIds: HomeWidgetId[];
  fortigateConnectors?: HomeFortigateConnectorOption[];
  sdpConnectors?: HomeSdpConnectorOption[];
  imagicleConnectors?: HomeImagicleConnectorOption[];
  onAddWidget: (
    def: HomeWidgetDefinition,
    mode: HomeWidgetChartMode,
    size: HomeWidgetSize,
    extras?: HomeWidgetAddExtras
  ) => void;
  onClose: () => void;
  onMinimize: () => void;
}

export const HomeWidgetCatalogModal: React.FC<HomeWidgetCatalogModalProps> = ({
  isOpen,
  isLightMode,
  isEn,
  permissions,
  existingWidgetIds,
  fortigateConnectors = [],
  sdpConnectors = [],
  imagicleConnectors = [],
  onAddWidget,
  onClose,
  onMinimize,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | HomeWidgetCategory>('all');
  const [selectedModes, setSelectedModes] = useState<Record<string, HomeWidgetChartMode>>({});
  const [selectedSizes, setSelectedSizes] = useState<Record<string, HomeWidgetSize>>({});
  const [selectedRefreshSeconds, setSelectedRefreshSeconds] = useState<Record<string, number>>({});
  const [selectedConnectors, setSelectedConnectors] = useState<Record<string, string>>({});
  const [selectedImagicleScopes, setSelectedImagicleScopes] = useState<
    Record<string, HomeImagicleScope>
  >({});
  const [selectedImagicleDepts, setSelectedImagicleDepts] = useState<Record<string, string>>({});
  const [selectedImagicleUsers, setSelectedImagicleUsers] = useState<Record<string, string[]>>({});
  const [imagicleCatalogUserSearch, setImagicleCatalogUserSearch] = useState<Record<string, string>>({});
  const [selectedImagicleRanges, setSelectedImagicleRanges] = useState<
    Record<string, HomeImagicleTimeRange>
  >({});
  const [selectedImagicleTabs, setSelectedImagicleTabs] = useState<
    Record<string, HomeImagicleLeaderboardTab>
  >({});
  const [selectedImagicleTabLists, setSelectedImagicleTabLists] = useState<
    Record<string, HomeImagicleLeaderboardTab[]>
  >({});
  const [selectedImagicleTopLimits, setSelectedImagicleTopLimits] = useState<
    Record<string, number>
  >({});
  const [selectedImagicleMinInbound, setSelectedImagicleMinInbound] = useState<
    Record<string, number>
  >({});
  const [selectedImagicleShowUserCount, setSelectedImagicleShowUserCount] = useState<
    Record<string, boolean>
  >({});
  const [selectedImagicleIncludeZero, setSelectedImagicleIncludeZero] = useState<
    Record<string, boolean>
  >({});
  const [selectedImagicleShowDuration, setSelectedImagicleShowDuration] = useState<
    Record<string, boolean>
  >({});
  const [selectedImagicleShowDept, setSelectedImagicleShowDept] = useState<
    Record<string, boolean>
  >({});
  const [selectedImagicleShowTotalCalls, setSelectedImagicleShowTotalCalls] = useState<
    Record<string, boolean>
  >({});
  const [selectedSdpTimeframes, setSelectedSdpTimeframes] = useState<
    Record<string, ManageEngineSdpDateRangePreset>
  >({});
  const [selectedSdpRecentCounts, setSelectedSdpRecentCounts] = useState<
    Record<string, number>
  >({});
  const [selectedSdpRecentScopes, setSelectedSdpRecentScopes] = useState<
    Record<string, 'per_tech' | 'overall'>
  >({});
  const [selectedTitleOverrides, setSelectedTitleOverrides] = useState<Record<string, string>>({});

  const canViewAnyGovernance =
    permissions.canViewSslWidget !== false ||
    permissions.canViewContractsWidget !== false ||
    permissions.canViewLicensesWidget !== false;

  const visibleWidgets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return HOME_WIDGET_CATALOG.filter((item) => {
      if (item.widgetId === 'devices_status' && !permissions.canViewDevicesWidget) return false;
      if (item.widgetId === 'servers_fleet' && !permissions.canViewServersWidget) return false;
      if (item.category === 'ad' && !permissions.canViewAdWidgets) return false;
      if (item.category === 'fortigate' && !permissions.canViewFortigateWidgets) return false;
      if (item.category === 'itsm' && !permissions.canViewSdpWidgets) return false;
      if (item.category === 'audit' && !permissions.canViewAuditWidgets) return false;
      if (item.category === 'voip' && !permissions.canViewImagicleWidgets) return false;
      if (item.widgetId === 'ssl_certificates' && permissions.canViewSslWidget === false) return false;
      if (item.widgetId === 'contracts_overview' && permissions.canViewContractsWidget === false) return false;
      if (item.widgetId === 'licenses_overview' && permissions.canViewLicensesWidget === false) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.titleEn.toLowerCase().includes(q) ||
        item.titleFa.toLowerCase().includes(q) ||
        item.descriptionEn.toLowerCase().includes(q) ||
        item.descriptionFa.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, categoryFilter, permissions]);

  if (!isOpen || typeof document === 'undefined') return null;

  const modeMeta: Record<HomeWidgetChartMode, { labelEn: string; labelFa: string; icon: any }> = {
    number: { labelEn: 'KPI & Gauge', labelFa: 'عددی و گیج', icon: Hash },
    bar: { labelEn: 'Bar Chart', labelFa: 'میله‌ای', icon: BarChart3 },
    donut: { labelEn: 'Donut Chart', labelFa: 'دایره‌ای', icon: PieChart },
    table: { labelEn: 'Column / Matrix', labelFa: 'ستونی / ماتریس', icon: BarChart2 },
  };

  return createPortal(
    <div
      dir={isEn ? 'ltr' : 'rtl'}
      className="fixed top-0 left-0 right-0 bottom-8 z-[999990] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex flex-col border overflow-hidden transition-all ${
          isMaximized
            ? 'w-full h-full rounded-none'
            : 'w-full max-w-4xl max-h-full rounded-2xl shadow-2xl'
        } ${
          isLightMode
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-slate-900 border-slate-800 text-slate-100'
        }`}
      >
        {/* Header with mandatory 3 controls (Minimize, Maximize/Restore, Close) */}
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 border-b shrink-0 ${
            isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/80 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-500 shrink-0">
              <LayoutGrid className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                {isEn ? 'Add Dashboard Widget' : 'افزودن ویجت به داشبورد'}
              </h3>
              <p className={`text-xs truncate ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                {isEn
                  ? 'Select live telemetry widgets and choose your preferred chart type.'
                  : 'ویجت‌های زنده مورد نیاز را انتخاب کرده و نوع نمایش عددی یا نمودار را تنظیم کنید.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onMinimize}
              title={isEn ? 'Minimize to Dock' : 'مینیمایز به نوار پایین'}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsMaximized((prev) => !prev)}
              title={
                isMaximized
                  ? isEn
                    ? 'Exit Fullscreen'
                    : 'خروج از تمام‌صفحه'
                  : isEn
                  ? 'Fullscreen'
                  : 'تمام‌صفحه'
              }
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              title={isEn ? 'Close' : 'بستن'}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-500/40'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div
          className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 ${
            isLightMode ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1">
              <Search
                className={`w-4 h-4 absolute top-2.5 ${isEn ? 'left-3' : 'right-3'} ${
                  isLightMode ? 'text-slate-400' : 'text-slate-500'
                }`}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isEn ? 'Search widgets...' : 'جستجو در لیست ویجت‌ها...'}
                className={`w-full ${isEn ? 'pl-9 pr-3' : 'pr-9 pl-3'} py-2 rounded-lg border text-xs outline-none ${
                  isLightMode
                    ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-indigo-500'
                    : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-indigo-500'
                }`}
              />
            </div>
            <FieldInfoTooltip
              isLightMode={isLightMode}
              isEn={isEn}
              title={isEn ? 'Widget Catalog Filtering' : 'فیلتر و انتخاب ویجت‌ها'}
              infoWhatEn="Search and filter widgets permitted by your PostgreSQL RBAC policy."
              infoWhatFa="ابزار جستجو و انتخاب ویجت‌های مجاز بر اساس سطح دسترسی شما در سیستم."
              infoWhyEn="Helps each operator tailor their personal Dashboard without unused metrics."
              infoWhyFa="امکان ساخت داشبورد اختصاصی برای هر کاربر مطابق وظایف روزانه را فراهم می‌کند."
              infoExampleEn="Choose Donut Chart for Device Status and Bar Chart for Windows/Linux Servers."
              infoExampleFa="برای مثال نمودار دایره‌ای برای تجهیزات آنلاین و نمودار میله‌ای برای تفکیک سرورها."
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-950">
            {(
              [
                { id: 'all', en: 'All', fa: 'همه' },
                { id: 'infra', en: 'Infrastructure', fa: 'زیرساخت و سرورها' },
                ...(canViewAnyGovernance
                  ? [{ id: 'governance' as const, en: 'SSL, Contracts & Licenses', fa: 'SSL، قرارداد و لایسنس' }]
                  : []),
                ...(permissions.canViewAdWidgets
                  ? [{ id: 'ad' as const, en: 'Active Directory', fa: 'اکتیودایرکتوری' }]
                  : []),
                ...(permissions.canViewFortigateWidgets
                  ? [{ id: 'fortigate' as const, en: 'FortiGate & VPN', fa: 'فورتی‌گیت و VPN' }]
                  : []),
                ...(permissions.canViewSdpWidgets
                  ? [{ id: 'itsm' as const, en: 'ServiceDesk / Tickets', fa: 'تیکتینگ / سرویستک' }]
                  : []),
                ...(permissions.canViewAuditWidgets
                  ? [{ id: 'audit' as const, en: 'Panel Logins & Audit', fa: 'ورودها و امنیت پنل' }]
                  : []),
                ...(permissions.canViewImagicleWidgets
                  ? [{ id: 'voip' as const, en: 'VoIP / Imagicle', fa: 'ایمجیکل / VoIP' }]
                  : []),
              ] as Array<{ id: 'all' | HomeWidgetCategory; en: string; fa: string }>
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                  categoryFilter === cat.id
                    ? isLightMode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'bg-indigo-600 text-white'
                    : isLightMode
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isEn ? cat.en : cat.fa}
              </button>
            ))}
          </div>
        </div>

        {/* Widget Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 custom-scrollbar">
          {visibleWidgets.length === 0 ? (
            <div
              className={`rounded-xl border p-8 text-center text-xs ${
                isLightMode ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-slate-950/60 border-slate-800 text-slate-400'
              }`}
            >
              {isEn
                ? 'No widgets match your filter or RBAC permissions.'
                : 'ویجتی متناسب با جستجو یا سطح دسترسی شما یافت نشد.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleWidgets.map((def) => {
                const Icon = def.icon;
                const activeMode = selectedModes[def.widgetId] || def.defaultMode;
                const activeSize = selectedSizes[def.widgetId] || def.defaultSize;
                const instanceCount = existingWidgetIds.filter((id) => id === def.widgetId).length;

                return (
                  <div
                    key={def.widgetId}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-4 ${
                      isLightMode
                        ? 'bg-slate-50/70 border-slate-200'
                        : 'bg-slate-950/70 border-slate-800'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold truncate">
                              {isEn ? def.titleEn : def.titleFa}
                            </h4>
                            <div
                              className={`text-[11px] flex items-center gap-1.5 ${
                                isLightMode ? 'text-slate-500' : 'text-slate-400'
                              }`}
                            >
                              <span>
                                {def.category === 'infra'
                                  ? isEn
                                    ? 'Infrastructure'
                                    : 'زیرساخت'
                                  : def.category === 'governance'
                                  ? isEn
                                    ? 'SSL / Contracts / Licenses'
                                    : 'SSL، قرارداد و لایسنس'
                                  : def.category === 'ad'
                                  ? 'Active Directory'
                                  : def.category === 'itsm'
                                  ? isEn
                                    ? 'ServiceDesk Plus'
                                    : 'سرویس‌دسک پلاس'
                                  : def.category === 'audit'
                                  ? isEn
                                    ? 'Panel Logins & Audit'
                                    : 'ورودها و امنیت پنل'
                                  : def.category === 'voip'
                                  ? isEn
                                    ? 'VoIP / Imagicle'
                                    : 'ایمجیکل / VoIP'
                                  : 'FortiGate'}
                              </span>
                              {instanceCount > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-500 font-medium">
                                    {isEn ? `Added (${instanceCount})` : `افزوده‌شده (${instanceCount})`}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      <p
                        className={`text-xs leading-relaxed ${
                          isLightMode ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {isEn ? def.descriptionEn : def.descriptionFa}
                      </p>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1 flex-wrap">
                          {def.supportedModes.map((mode) => {
                            const meta = modeMeta[mode];
                            const ModeIcon = meta.icon;
                            const isSel = activeMode === mode;
                            return (
                              <button
                                key={mode}
                                type="button"
                                onClick={() =>
                                  setSelectedModes((prev) => ({ ...prev, [def.widgetId]: mode }))
                                }
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer whitespace-nowrap shrink-0 ${
                                  isSel
                                    ? 'bg-indigo-600 border-indigo-600 text-white'
                                    : isLightMode
                                    ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                <ModeIcon className="w-3 h-3" />
                                <span>{isEn ? meta.labelEn : meta.labelFa}</span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-1">
                          {(['1', '2', '3', '4'] as HomeWidgetSize[]).map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() =>
                                setSelectedSizes((prev) => ({ ...prev, [def.widgetId]: sz }))
                              }
                              className={`px-2 py-1 rounded-md text-[11px] font-mono border cursor-pointer ${
                                activeSize === sz
                                  ? 'bg-cyan-600 border-cyan-600 text-white'
                                  : isLightMode
                                  ? 'bg-white border-slate-300 text-slate-600'
                                  : 'bg-slate-900 border-slate-700 text-slate-400'
                              }`}
                            >
                              {sz === '1'
                                ? isEn
                                  ? '1/4'
                                  : '۱ ستون'
                                : sz === '2'
                                ? isEn
                                  ? '2/4'
                                  : '۲ ستون'
                                : sz === '3'
                                ? isEn
                                  ? '3/4'
                                  : '۳ ستون'
                                : isEn
                                ? 'Full'
                                : 'تمام‌عرض'}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={`inline-flex items-center gap-1.5 ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`}>
                          <Timer className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                          {isEn ? 'Auto-Fetch Interval:' : 'بازه دریافت خودکار:'}
                        </span>
                        <select
                          value={
                            selectedRefreshSeconds[def.widgetId] ??
                            DEFAULT_HOME_WIDGET_REFRESH_SECONDS
                          }
                          onChange={(e) =>
                            setSelectedRefreshSeconds((prev) => ({
                              ...prev,
                              [def.widgetId]: Number(e.target.value),
                            }))
                          }
                          className={`px-2 py-1 rounded-md border text-xs font-mono outline-none cursor-pointer ${
                            isLightMode
                              ? 'bg-white border-slate-300 text-slate-800'
                              : 'bg-slate-900 border-slate-700 text-slate-200'
                          }`}
                        >
                          {HOME_WIDGET_REFRESH_OPTIONS.map((opt) => (
                            <option key={opt.seconds} value={opt.seconds}>
                              {isEn ? opt.labelEn : opt.labelFa}
                            </option>
                          ))}
                        </select>
                      </div>

                      {def.category === 'fortigate' && fortigateConnectors.length > 0 && (
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                            {isEn ? 'Firewall Connector:' : 'فایروال هدف:'}
                          </span>
                          <select
                            value={selectedConnectors[def.widgetId] || fortigateConnectors[0]?.id || ''}
                            onChange={(e) =>
                              setSelectedConnectors((prev) => ({
                                ...prev,
                                [def.widgetId]: e.target.value,
                              }))
                            }
                            className={`px-2 py-1 rounded-md border text-xs outline-none max-w-[200px] ${
                              isLightMode
                                ? 'bg-white border-slate-300 text-slate-800'
                                : 'bg-slate-900 border-slate-700 text-slate-200'
                            }`}
                          >
                            {fortigateConnectors.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {def.category === 'itsm' && (() => {
                        const isCompetitiveSdp = isSdpCompetitiveWidgetId(def.widgetId);
                        const allowAllTimeframe =
                          def.widgetId === 'sdp_queue_status_competition' ||
                          def.widgetId === 'sdp_resolution_speed';
                        const timeframeOptions = allowAllTimeframe
                          ? SDP_TIMEFRAME_PRESETS
                          : SDP_COMPETITIVE_TIMEFRAMES;
                        const activeSdpTimeframe: ManageEngineSdpDateRangePreset =
                          selectedSdpTimeframes[def.widgetId] ||
                          resolveDefaultSdpWidgetTimeframe(def.widgetId);
                        const activeRecentCount = selectedSdpRecentCounts[def.widgetId] ?? 20;
                        const activeRecentScope =
                          selectedSdpRecentScopes[def.widgetId] || 'per_tech';

                        return (
                          <div className="space-y-2 pt-1 border-t border-slate-200/60 dark:border-slate-800/80">
                            {sdpConnectors.length > 0 && (
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                  {isEn ? 'ServiceDesk Connector:' : 'کانکتور سرویس‌دسک:'}
                                </span>
                                <select
                                  value={selectedConnectors[def.widgetId] || sdpConnectors[0]?.id || ''}
                                  onChange={(e) =>
                                    setSelectedConnectors((prev) => ({
                                      ...prev,
                                      [def.widgetId]: e.target.value,
                                    }))
                                  }
                                  className={`px-2 py-1 rounded-md border text-xs outline-none max-w-[200px] ${
                                    isLightMode
                                      ? 'bg-white border-slate-300 text-slate-800'
                                      : 'bg-slate-900 border-slate-700 text-slate-200'
                                  }`}
                                >
                                  {sdpConnectors.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {isCompetitiveSdp && (
                              <>
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                    {isEn ? 'Time Window:' : 'بازه زمانی:'}
                                  </span>
                                  <select
                                    value={activeSdpTimeframe}
                                    onChange={(e) =>
                                      setSelectedSdpTimeframes((prev) => ({
                                        ...prev,
                                        [def.widgetId]: e.target.value as ManageEngineSdpDateRangePreset,
                                      }))
                                    }
                                    className={`px-2 py-1 rounded-md border text-xs outline-none max-w-[200px] ${
                                      isLightMode
                                        ? 'bg-white border-slate-300 text-slate-800'
                                        : 'bg-slate-900 border-slate-700 text-slate-200'
                                    }`}
                                  >
                                    {timeframeOptions.map((opt) => (
                                      <option key={opt.id} value={opt.id}>
                                        {isEn ? opt.labelEn : opt.labelFa}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                {def.widgetId === 'sdp_resolution_speed' && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <div className="flex items-center gap-1.5">
                                      <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                        {isEn ? 'Last N Tickets:' : 'N تیکت آخر:'}
                                      </span>
                                      <input
                                        type="number"
                                        min={1}
                                        max={500}
                                        value={activeRecentCount}
                                        onChange={(e) => {
                                          const num = Math.max(
                                            1,
                                            Math.min(500, Number(e.target.value) || 20)
                                          );
                                          setSelectedSdpRecentCounts((prev) => ({
                                            ...prev,
                                            [def.widgetId]: num,
                                          }));
                                        }}
                                        className={`w-16 px-2 py-1 rounded-md border text-xs font-mono tabular-nums outline-none ${
                                          isLightMode
                                            ? 'bg-white border-slate-300 text-slate-800'
                                            : 'bg-slate-900 border-slate-700 text-slate-200'
                                        }`}
                                      />
                                    </div>
                                    <div className="flex items-center gap-1">
                                      {(
                                        [
                                          { id: 'per_tech', en: 'Per Tech', fa: 'هر کارشناس' },
                                          { id: 'overall', en: 'Team Pool', fa: 'کل تیم' },
                                        ] as const
                                      ).map((sc) => (
                                        <button
                                          key={sc.id}
                                          type="button"
                                          onClick={() =>
                                            setSelectedSdpRecentScopes((prev) => ({
                                              ...prev,
                                              [def.widgetId]: sc.id,
                                            }))
                                          }
                                          className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition ${
                                            activeRecentScope === sc.id
                                              ? 'bg-indigo-600 border-indigo-600 text-white'
                                              : isLightMode
                                              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                          }`}
                                        >
                                          {isEn ? sc.en : sc.fa}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                    {isEn ? 'Custom Title:' : 'عنوان دلخواه:'}
                                  </span>
                                  <input
                                    type="text"
                                    value={selectedTitleOverrides[def.widgetId] || ''}
                                    onChange={(e) =>
                                      setSelectedTitleOverrides((prev) => ({
                                        ...prev,
                                        [def.widgetId]: e.target.value,
                                      }))
                                    }
                                    placeholder={isEn ? 'Optional...' : 'اختیاری...'}
                                    className={`px-2 py-1 rounded-md border text-xs outline-none max-w-[190px] ${
                                      isLightMode
                                        ? 'bg-white border-slate-300 text-slate-800'
                                        : 'bg-slate-900 border-slate-700 text-slate-200'
                                    }`}
                                  />
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })()}

                      {def.category === 'voip' && (() => {
                        const activeConnId =
                          selectedConnectors[def.widgetId] || imagicleConnectors[0]?.id || '';
                        const activeConn = imagicleConnectors.find((c) => c.id === activeConnId);
                        const deptList = activeConn?.departments || [];
                        const activeScope: HomeImagicleScope =
                          selectedImagicleScopes[def.widgetId] || 'org';
                        const activeDept = selectedImagicleDepts[def.widgetId] || deptList[0] || '';
                        const activeRange: HomeImagicleTimeRange =
                          selectedImagicleRanges[def.widgetId] || '30d';
                        return (
                          <div className="space-y-2 pt-1 border-t border-slate-200/60 dark:border-slate-800/80">
                            {imagicleConnectors.length > 0 && (
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                  {isEn ? 'Imagicle Server:' : 'کانکتور ایمجیکل:'}
                                </span>
                                <select
                                  value={activeConnId}
                                  onChange={(e) => {
                                    setSelectedConnectors((prev) => ({
                                      ...prev,
                                      [def.widgetId]: e.target.value,
                                    }));
                                    setSelectedImagicleUsers((prev) => ({
                                      ...prev,
                                      [def.widgetId]: [],
                                    }));
                                  }}
                                  className={`px-2 py-1 rounded-md border text-xs outline-none max-w-[190px] ${
                                    isLightMode
                                      ? 'bg-white border-slate-300 text-slate-800'
                                      : 'bg-slate-900 border-slate-700 text-slate-200'
                                  }`}
                                >
                                  {imagicleConnectors.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                {isEn ? 'Time Window:' : 'بازه زمانی:'}
                              </span>
                              <select
                                value={activeRange}
                                onChange={(e) =>
                                  setSelectedImagicleRanges((prev) => ({
                                    ...prev,
                                    [def.widgetId]: e.target.value as HomeImagicleTimeRange,
                                  }))
                                }
                                className={`px-2 py-1 rounded-md border text-xs outline-none max-w-[190px] ${
                                  isLightMode
                                    ? 'bg-white border-slate-300 text-slate-800'
                                    : 'bg-slate-900 border-slate-700 text-slate-200'
                                }`}
                              >
                                <option value="today">{isEn ? 'Today' : 'امروز'}</option>
                                <option value="yesterday">{isEn ? 'Yesterday' : 'دیروز'}</option>
                                <option value="7d">{isEn ? 'Last 7 Days' : '۷ روز گذشته'}</option>
                                <option value="30d">{isEn ? 'Last 30 Days' : '۳۰ روز گذشته'}</option>
                                <option value="90d">{isEn ? 'Last 90 Days' : '۹۰ روز گذشته'}</option>
                                <option value="180d">{isEn ? 'Last 180 Days' : '۱۸۰ روز گذشته'}</option>
                              </select>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                {isEn ? 'Scope:' : 'محدوده:'}
                              </span>
                              <div className="flex items-center gap-1">
                                {(
                                  [
                                    { id: 'org', en: 'Organization', fa: 'کل سازمان' },
                                    { id: 'department', en: 'Department', fa: 'واحد خاص' },
                                  ] as const
                                ).map((sc) => (
                                  <button
                                    key={sc.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedImagicleScopes((prev) => ({
                                        ...prev,
                                        [def.widgetId]: sc.id,
                                      }));
                                    }}
                                    className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition ${
                                      activeScope === sc.id
                                        ? 'bg-indigo-600 border-indigo-600 text-white'
                                        : isLightMode
                                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                    }`}
                                  >
                                    {isEn ? sc.en : sc.fa}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {activeScope === 'department' && (
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                  {isEn ? 'Department:' : 'واحد سازمانی:'}
                                </span>
                                {deptList.length > 0 ? (
                                  <select
                                    value={activeDept}
                                    onChange={(e) => {
                                      setSelectedImagicleDepts((prev) => ({
                                        ...prev,
                                        [def.widgetId]: e.target.value,
                                      }));
                                    }}
                                    className={`px-2 py-1 rounded-md border text-xs outline-none max-w-[190px] ${
                                      isLightMode
                                        ? 'bg-white border-slate-300 text-slate-800'
                                        : 'bg-slate-900 border-slate-700 text-slate-200'
                                    }`}
                                  >
                                    {deptList.map((dept) => (
                                      <option key={dept} value={dept}>
                                        {dept}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    value={selectedImagicleDepts[def.widgetId] || ''}
                                    onChange={(e) => {
                                      setSelectedImagicleDepts((prev) => ({
                                        ...prev,
                                        [def.widgetId]: e.target.value,
                                      }));
                                    }}
                                    placeholder={isEn ? 'Enter department name...' : 'نام واحد سازمانی...'}
                                    className={`px-2 py-1 rounded-md border text-xs outline-none max-w-[190px] ${
                                      isLightMode
                                        ? 'bg-white border-slate-300 text-slate-800'
                                        : 'bg-slate-900 border-slate-700 text-slate-200'
                                    }`}
                                  />
                                )}
                              </div>
                            )}

                            {def.widgetId === 'imagicle_user_leaderboard' && (() => {
                              const orgUserMap = new Map<
                                string,
                                { key: string; displayName: string; primaryExtension: string; department: string }
                              >();
                              const addOrgUser = (u: {
                                key: string;
                                displayName: string;
                                primaryExtension: string;
                                department: string;
                              }) => {
                                const dedup = (u.primaryExtension || u.key || u.displayName)
                                  .trim()
                                  .toLowerCase();
                                if (!dedup || orgUserMap.has(dedup)) return;
                                orgUserMap.set(dedup, u);
                              };
                              for (const u of activeConn?.allUsers || []) addOrgUser(u);
                              for (const members of Object.values(activeConn?.departmentMembers || {})) {
                                for (const m of members) addOrgUser(m);
                              }
                              const allOrgUsers = Array.from(orgUserMap.values()).sort((a, b) =>
                                a.displayName.localeCompare(b.displayName)
                              );
                              if (allOrgUsers.length === 0) return null;

                              const deptUsers =
                                activeScope === 'department' && activeDept
                                  ? activeConn?.departmentMembers?.[activeDept] || []
                                  : [];
                              const pickedUsers = selectedImagicleUsers[def.widgetId] || [];
                              const pickedSet = new Set(pickedUsers.map((x) => x.toLowerCase()));
                              const q = (imagicleCatalogUserSearch[def.widgetId] || '').trim().toLowerCase();

                              // Global cross-department search whenever user enters a query;
                              // when query is empty, show active department users (plus any picked cross-dept users) or org users
                              let displayUsers = q
                                ? allOrgUsers.filter(
                                    (u) =>
                                      u.displayName.toLowerCase().includes(q) ||
                                      u.primaryExtension.toLowerCase().includes(q) ||
                                      u.department.toLowerCase().includes(q)
                                  )
                                : activeScope === 'department' && deptUsers.length > 0
                                ? [
                                    ...allOrgUsers.filter(
                                      (u) =>
                                        pickedSet.has(u.key.toLowerCase()) &&
                                        !deptUsers.some((du) => du.key.toLowerCase() === u.key.toLowerCase())
                                    ),
                                    ...deptUsers,
                                  ]
                                : allOrgUsers.slice(0, 60);

                              const selectAllTarget = q ? displayUsers : activeScope === 'department' && deptUsers.length > 0 ? deptUsers : allOrgUsers;

                              return (
                                <div className="space-y-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-800/80 text-xs">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                      {isEn
                                        ? `Monitor Users (${pickedUsers.length || 'Scope Default'} · ${allOrgUsers.length} total):`
                                        : `کاربران مانیتور (${pickedUsers.length > 0 ? pickedUsers.length : 'کل محدوده'} · از ${allOrgUsers.length} کاربر):`}
                                    </span>
                                    <div className="flex items-center gap-2 text-[10px]">
                                      {pickedUsers.length > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setSelectedImagicleUsers((prev) => ({
                                              ...prev,
                                              [def.widgetId]: [],
                                            }))
                                          }
                                          className="text-indigo-500 hover:underline cursor-pointer"
                                        >
                                          {isEn ? 'Clear Selection' : 'پاک کردن انتخاب‌ها'}
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSelectedImagicleUsers((prev) => ({
                                            ...prev,
                                            [def.widgetId]: selectAllTarget.map((u) => u.key),
                                          }))
                                        }
                                        className="text-slate-500 hover:underline cursor-pointer"
                                      >
                                        {isEn ? 'Select Shown' : 'انتخاب نمایش‌داده‌شده‌ها'}
                                      </button>
                                    </div>
                                  </div>
                                  <input
                                    type="text"
                                    value={imagicleCatalogUserSearch[def.widgetId] || ''}
                                    onChange={(e) =>
                                      setImagicleCatalogUserSearch((prev) => ({
                                        ...prev,
                                        [def.widgetId]: e.target.value,
                                      }))
                                    }
                                    placeholder={
                                      isEn
                                        ? 'Search any user or ext across all departments...'
                                        : 'جستجوی نام، داخلی یا واحد در کل سازمان...'
                                    }
                                    className={`w-full px-2 py-1 rounded border text-[11px] outline-none ${
                                      isLightMode
                                        ? 'bg-white border-slate-300 text-slate-800'
                                        : 'bg-slate-900 border-slate-700 text-slate-200'
                                    }`}
                                  />
                                  <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto custom-scrollbar">
                                    {displayUsers.slice(0, 120).map((u) => {
                                      const checked = pickedSet.has(u.key.toLowerCase());
                                      return (
                                        <button
                                          key={u.primaryExtension || u.key}
                                          type="button"
                                          onClick={() => {
                                            const next = checked
                                              ? pickedUsers.filter((x) => x.toLowerCase() !== u.key.toLowerCase())
                                              : [...pickedUsers, u.key];
                                            setSelectedImagicleUsers((prev) => ({
                                              ...prev,
                                              [def.widgetId]: next,
                                            }));
                                          }}
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] cursor-pointer transition ${
                                            checked
                                              ? 'bg-indigo-600 border-indigo-600 text-white'
                                              : isLightMode
                                              ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                          }`}
                                        >
                                          {checked && <Check className="w-2.5 h-2.5 shrink-0" />}
                                          <span>{u.displayName}</span>
                                          {u.primaryExtension && (
                                            <span className="opacity-75 font-mono">({u.primaryExtension})</span>
                                          )}
                                          {u.department &&
                                            (activeScope !== 'department' ||
                                              u.department.toLowerCase() !== activeDept.toLowerCase()) && (
                                              <span className="opacity-70 text-[9px]">· {u.department}</span>
                                            )}
                                        </button>
                                      );
                                    })}
                                    {displayUsers.length === 0 && (
                                      <span className={`text-[10px] ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                                        {isEn ? 'No user matched search.' : 'کاربری با این جستجو یافت نشد.'}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })()}

                            {def.widgetId === 'imagicle_user_leaderboard' && (() => {
                              const activeTabs: HomeImagicleLeaderboardTab[] =
                                selectedImagicleTabLists[def.widgetId] &&
                                selectedImagicleTabLists[def.widgetId].length > 0
                                  ? selectedImagicleTabLists[def.widgetId]
                                  : [selectedImagicleTabs[def.widgetId] || 'callees'];
                              const activePrimaryTab: HomeImagicleLeaderboardTab =
                                selectedImagicleTabs[def.widgetId] &&
                                activeTabs.includes(selectedImagicleTabs[def.widgetId])
                                  ? selectedImagicleTabs[def.widgetId]
                                  : activeTabs[0];
                              const activeTopLimit = selectedImagicleTopLimits[def.widgetId] ?? 10;
                              const activeMinInbound = selectedImagicleMinInbound[def.widgetId] ?? 3;
                              const activeShowUserCount =
                                selectedImagicleShowUserCount[def.widgetId] ?? true;
                              const activeIncludeZero =
                                selectedImagicleIncludeZero[def.widgetId] ?? false;
                              const activeShowDuration =
                                selectedImagicleShowDuration[def.widgetId] ?? true;
                              const activeShowDept =
                                selectedImagicleShowDept[def.widgetId] ?? true;
                              const activeShowTotalCalls =
                                selectedImagicleShowTotalCalls[def.widgetId] ?? true;
                              const tabOptions: Array<{
                                id: HomeImagicleLeaderboardTab;
                                en: string;
                                fa: string;
                              }> = [
                                { id: 'callees', en: 'Inbound', fa: 'ورودی' },
                                { id: 'internal', en: 'Internal', fa: 'داخلی' },
                                { id: 'external', en: 'External', fa: 'بیرون سازمان' },
                                { id: 'self', en: 'Self Calls', fa: 'تماس با خود' },
                                { id: 'missed', en: 'Missed %', fa: 'نرخ بی‌پاسخ' },
                                { id: 'total', en: 'Total Calls', fa: 'کل تماس‌ها' },
                              ];
                              return (
                                <div className="space-y-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800/80">
                                  <div className="space-y-1.5 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                        {isEn ? 'Metrics (Multi-Select):' : 'معیارها (چندانتخابی):'}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const allIds: HomeImagicleLeaderboardTab[] = [
                                            'callees',
                                            'internal',
                                            'external',
                                            'self',
                                            'missed',
                                            'total',
                                          ];
                                          setSelectedImagicleTabLists((prev) => ({
                                            ...prev,
                                            [def.widgetId]: allIds,
                                          }));
                                          if (!activePrimaryTab) {
                                            setSelectedImagicleTabs((prev) => ({
                                              ...prev,
                                              [def.widgetId]: 'callees',
                                            }));
                                          }
                                        }}
                                        className="text-[10px] text-indigo-500 hover:underline cursor-pointer"
                                      >
                                        {isEn ? 'Select All 6' : 'انتخاب هر ۶ مورد'}
                                      </button>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1">
                                      {tabOptions.map((tb) => {
                                        const isOn = activeTabs.includes(tb.id);
                                        return (
                                          <button
                                            key={tb.id}
                                            type="button"
                                            onClick={() => {
                                              let nextTabs = isOn
                                                ? activeTabs.filter((t) => t !== tb.id)
                                                : [...activeTabs, tb.id];
                                              if (nextTabs.length === 0) {
                                                nextTabs = [tb.id];
                                              }
                                              setSelectedImagicleTabLists((prev) => ({
                                                ...prev,
                                                [def.widgetId]: nextTabs,
                                              }));
                                              if (!nextTabs.includes(activePrimaryTab)) {
                                                setSelectedImagicleTabs((prev) => ({
                                                  ...prev,
                                                  [def.widgetId]: nextTabs[0],
                                                }));
                                              }
                                            }}
                                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition ${
                                              isOn
                                                ? 'bg-indigo-600 border-indigo-600 text-white'
                                                : isLightMode
                                                ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                                                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                                            }`}
                                          >
                                            {isOn && <Check className="w-3 h-3 shrink-0" />}
                                            <span>{isEn ? tb.en : tb.fa}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                    {activeTabs.length > 1 && (
                                      <div className="flex items-center justify-between gap-2 pt-0.5">
                                        <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                          {isEn ? 'Sort By:' : 'مرتب‌سازی:'}
                                        </span>
                                        <select
                                          value={activePrimaryTab}
                                          onChange={(e) =>
                                            setSelectedImagicleTabs((prev) => ({
                                              ...prev,
                                              [def.widgetId]: e.target
                                                .value as HomeImagicleLeaderboardTab,
                                            }))
                                          }
                                          className={`px-2 py-0.5 rounded border text-[11px] outline-none ${
                                            isLightMode
                                              ? 'bg-white border-slate-300 text-slate-800'
                                              : 'bg-slate-900 border-slate-700 text-slate-200'
                                          }`}
                                        >
                                          {tabOptions
                                            .filter((tb) => activeTabs.includes(tb.id))
                                            .map((tb) => (
                                              <option key={tb.id} value={tb.id}>
                                                {isEn ? tb.en : tb.fa}
                                              </option>
                                            ))}
                                        </select>
                                      </div>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div className="flex items-center justify-between gap-1.5">
                                      <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                        {isEn ? 'Top Rows:' : 'تعداد نفرات:'}
                                      </span>
                                      <select
                                        value={activeTopLimit}
                                        onChange={(e) =>
                                          setSelectedImagicleTopLimits((prev) => ({
                                            ...prev,
                                            [def.widgetId]: Number(e.target.value),
                                          }))
                                        }
                                        className={`px-2 py-1 rounded-md border text-xs font-mono outline-none ${
                                          isLightMode
                                            ? 'bg-white border-slate-300 text-slate-800'
                                            : 'bg-slate-900 border-slate-700 text-slate-200'
                                        }`}
                                      >
                                        {[5, 10, 15, 20, 30, 50].map((n) => (
                                          <option key={n} value={n}>
                                            {n}
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    <div className="flex items-center justify-between gap-1.5">
                                      <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                        {isEn ? 'Min Inbound:' : 'حداقل ورودی:'}
                                      </span>
                                      <select
                                        value={activeMinInbound}
                                        onChange={(e) =>
                                          setSelectedImagicleMinInbound((prev) => ({
                                            ...prev,
                                            [def.widgetId]: Number(e.target.value),
                                          }))
                                        }
                                        className={`px-2 py-1 rounded-md border text-xs font-mono outline-none ${
                                          isLightMode
                                            ? 'bg-white border-slate-300 text-slate-800'
                                            : 'bg-slate-900 border-slate-700 text-slate-200'
                                        }`}
                                      >
                                        {[0, 1, 2, 3, 5, 10, 20].map((n) => (
                                          <option key={n} value={n}>
                                            {n}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedImagicleShowUserCount((prev) => ({
                                          ...prev,
                                          [def.widgetId]: !activeShowUserCount,
                                        }))
                                      }
                                      className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition ${
                                        activeShowUserCount
                                          ? 'bg-indigo-600 border-indigo-600 text-white'
                                          : isLightMode
                                          ? 'bg-white border-slate-300 text-slate-600'
                                          : 'bg-slate-900 border-slate-700 text-slate-400'
                                      }`}
                                    >
                                      {isEn ? 'Show User Count' : 'نمایش تعداد کاربران'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedImagicleIncludeZero((prev) => ({
                                          ...prev,
                                          [def.widgetId]: !activeIncludeZero,
                                        }))
                                      }
                                      className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition ${
                                        activeIncludeZero
                                          ? 'bg-indigo-600 border-indigo-600 text-white'
                                          : isLightMode
                                          ? 'bg-white border-slate-300 text-slate-600'
                                          : 'bg-slate-900 border-slate-700 text-slate-400'
                                      }`}
                                    >
                                      {isEn ? 'Include Zero-Call' : 'اعضای بدون تماس'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedImagicleShowDuration((prev) => ({
                                          ...prev,
                                          [def.widgetId]: !activeShowDuration,
                                        }))
                                      }
                                      className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition ${
                                        activeShowDuration
                                          ? 'bg-indigo-600 border-indigo-600 text-white'
                                          : isLightMode
                                          ? 'bg-white border-slate-300 text-slate-600'
                                          : 'bg-slate-900 border-slate-700 text-slate-400'
                                      }`}
                                    >
                                      {isEn ? 'Show Duration' : 'نمایش مدت مکالمه'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedImagicleShowDept((prev) => ({
                                          ...prev,
                                          [def.widgetId]: !activeShowDept,
                                        }))
                                      }
                                      className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition ${
                                        activeShowDept
                                          ? 'bg-indigo-600 border-indigo-600 text-white'
                                          : isLightMode
                                          ? 'bg-white border-slate-300 text-slate-600'
                                          : 'bg-slate-900 border-slate-700 text-slate-400'
                                      }`}
                                    >
                                      {isEn ? 'Show Dept' : 'نمایش واحد'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedImagicleShowTotalCalls((prev) => ({
                                          ...prev,
                                          [def.widgetId]: !activeShowTotalCalls,
                                        }))
                                      }
                                      className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition ${
                                        activeShowTotalCalls
                                          ? 'bg-indigo-600 border-indigo-600 text-white'
                                          : isLightMode
                                          ? 'bg-white border-slate-300 text-slate-600'
                                          : 'bg-slate-900 border-slate-700 text-slate-400'
                                      }`}
                                    >
                                      {isEn ? 'Show Call Count' : 'نمایش تعداد تماس'}
                                    </button>
                                  </div>
                                </div>
                              );
                            })()}

                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                                {isEn ? 'Custom Title:' : 'عنوان دلخواه:'}
                              </span>
                              <input
                                type="text"
                                value={selectedTitleOverrides[def.widgetId] || ''}
                                onChange={(e) =>
                                  setSelectedTitleOverrides((prev) => ({
                                    ...prev,
                                    [def.widgetId]: e.target.value,
                                  }))
                                }
                                placeholder={isEn ? 'Optional...' : 'اختیاری...'}
                                className={`px-2 py-1 rounded-md border text-xs outline-none max-w-[190px] ${
                                  isLightMode
                                    ? 'bg-white border-slate-300 text-slate-800'
                                    : 'bg-slate-900 border-slate-700 text-slate-200'
                                }`}
                              />
                            </div>
                          </div>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={() => {
                          const activeImagicleConnId =
                            selectedConnectors[def.widgetId] || imagicleConnectors[0]?.id;
                          const activeImagicleConn = imagicleConnectors.find(
                            (c) => c.id === activeImagicleConnId
                          );
                          const activeImagicleScope: HomeImagicleScope =
                            selectedImagicleScopes[def.widgetId] || 'org';
                          const activeImagicleDept =
                            selectedImagicleDepts[def.widgetId] ||
                            activeImagicleConn?.departments?.[0] ||
                            '';
                          const activeImagicleRange: HomeImagicleTimeRange =
                            selectedImagicleRanges[def.widgetId] || '30d';
                          const customTitle = (selectedTitleOverrides[def.widgetId] || '').trim();
                          const isImagicleLeaderboard =
                            def.widgetId === 'imagicle_user_leaderboard';

                          onAddWidget(def, activeMode, activeSize, {
                            refreshIntervalSeconds:
                              selectedRefreshSeconds[def.widgetId] ??
                              DEFAULT_HOME_WIDGET_REFRESH_SECONDS,
                            ...(def.category === 'fortigate' &&
                            (selectedConnectors[def.widgetId] || fortigateConnectors[0]?.id)
                              ? {
                                  connectorId:
                                    selectedConnectors[def.widgetId] || fortigateConnectors[0]?.id,
                                }
                              : def.category === 'itsm'
                              ? {
                                  ...((selectedConnectors[def.widgetId] || sdpConnectors[0]?.id)
                                    ? {
                                        connectorId:
                                          selectedConnectors[def.widgetId] || sdpConnectors[0]?.id,
                                      }
                                    : {}),
                                  ...(isSdpCompetitiveWidgetId(def.widgetId)
                                    ? {
                                        sdpTimeframe:
                                          selectedSdpTimeframes[def.widgetId] ||
                                          resolveDefaultSdpWidgetTimeframe(def.widgetId),
                                        ...(def.widgetId === 'sdp_resolution_speed'
                                          ? {
                                              sdpRecentTicketCount:
                                                selectedSdpRecentCounts[def.widgetId] ?? 20,
                                              sdpRecentScope:
                                                selectedSdpRecentScopes[def.widgetId] || 'per_tech',
                                            }
                                          : {}),
                                        ...(customTitle ? { titleOverride: customTitle } : {}),
                                      }
                                    : {}),
                                }
                              : def.category === 'voip'
                              ? {
                                  ...(activeImagicleConnId
                                    ? { connectorId: activeImagicleConnId }
                                    : {}),
                                  imagicleScope: activeImagicleScope,
                                  ...(activeImagicleScope === 'department' && activeImagicleDept
                                    ? { imagicleDepartment: activeImagicleDept }
                                    : {}),
                                  ...(selectedImagicleUsers[def.widgetId] &&
                                  selectedImagicleUsers[def.widgetId].length > 0
                                    ? { imagicleUsers: selectedImagicleUsers[def.widgetId] }
                                    : {}),
                                  imagicleRange: activeImagicleRange,
                                  ...(isImagicleLeaderboard
                                    ? (() => {
                                        const tabList =
                                          selectedImagicleTabLists[def.widgetId] &&
                                          selectedImagicleTabLists[def.widgetId].length > 0
                                            ? selectedImagicleTabLists[def.widgetId]
                                            : [selectedImagicleTabs[def.widgetId] || 'callees'];
                                        const primaryTab =
                                          selectedImagicleTabs[def.widgetId] &&
                                          tabList.includes(selectedImagicleTabs[def.widgetId])
                                            ? selectedImagicleTabs[def.widgetId]
                                            : tabList[0];
                                        return {
                                          topLimit: selectedImagicleTopLimits[def.widgetId] ?? 10,
                                          imagicleLeaderboardTab: primaryTab,
                                          imagicleLeaderboardTabs: tabList,
                                          imagicleShowUserCount:
                                            selectedImagicleShowUserCount[def.widgetId] ?? true,
                                          imagicleMinInbound:
                                            selectedImagicleMinInbound[def.widgetId] ?? 3,
                                          imagicleIncludeZeroCallUsers:
                                            selectedImagicleIncludeZero[def.widgetId] ?? false,
                                          imagicleShowDuration:
                                            selectedImagicleShowDuration[def.widgetId] ?? true,
                                          imagicleShowDepartment:
                                            selectedImagicleShowDept[def.widgetId] ?? true,
                                          imagicleShowTotalCalls:
                                            selectedImagicleShowTotalCalls[def.widgetId] ?? true,
                                        };
                                      })()
                                    : {}),
                                  ...(customTitle ? { titleOverride: customTitle } : {}),
                                }
                              : {}),
                          });
                        }}
                        className="w-full py-2 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        {instanceCount > 0 ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        <span>
                          {instanceCount > 0
                            ? isEn
                              ? 'Add Another Instance'
                              : 'افزودن یک نمونه دیگر به داشبورد'
                            : isEn
                            ? 'Add to My Dashboard'
                            : 'افزودن به داشبورد من'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
