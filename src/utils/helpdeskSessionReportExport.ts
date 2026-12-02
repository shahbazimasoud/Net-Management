import type {
  HelpdeskBrowserHistoryResult,
  HelpdeskBrowserManageInspectResult,
  HelpdeskConnectionHistoryItem,
  HelpdeskConnectionHistoryResponse,
  HelpdeskCredentialsInspectResult,
  HelpdeskSwitchPortResult,
  HelpdeskUserProfilesResult,
  HelpdeskVirtualMemoryResult,
  HelpdeskReliabilityMonitorData,
  HelpdeskCertificatesListResult,
} from '../services/api';
import type { HelpdeskSubTab } from '../services/helpdeskRamSession';
import { renderHtmlTelLinks } from './phoneLinks';

export type HelpdeskReportSectionId = HelpdeskSubTab;

export type HelpdeskReportSectionCategory =
  | 'core_sessions'
  | 'storage_hardware'
  | 'network_security'
  | 'software_diagnostics'
  | 'history_logs';

export interface HelpdeskReportSectionCatalogItem {
  id: HelpdeskReportSectionId;
  category: HelpdeskReportSectionCategory;
  labelEn: string;
  labelFa: string;
  descEn: string;
  descFa: string;
  whatEn: string;
  whatFa: string;
  whyEn: string;
  whyFa: string;
  exampleEn: string;
  exampleFa: string;
  rbacGate?: 'events' | 'credentials' | 'browser_history' | 'certificates';
}

export const HELPDESK_REPORT_CATEGORIES: Array<{
  id: HelpdeskReportSectionCategory;
  labelEn: string;
  labelFa: string;
}> = [
  {
    id: 'core_sessions',
    labelEn: 'Core Telemetry & Active User Sessions',
    labelFa: 'سلامت سیستم و نشست‌های کاربران',
  },
  {
    id: 'storage_hardware',
    labelEn: 'Storage, Profiles & Physical Hardware',
    labelFa: 'فضای ذخیره‌سازی، پروفایل‌ها و سخت‌افزار',
  },
  {
    id: 'network_security',
    labelEn: 'Network, Switch Path & Endpoint Security',
    labelFa: 'شبکه، مسیر سوئیچ و امنیت کلاینت',
  },
  {
    id: 'software_diagnostics',
    labelEn: 'Software, Services, Updates & Diagnostics',
    labelFa: 'نرم‌افزارها، سرویس‌ها، آپدیت و عیب‌یابی',
  },
  {
    id: 'history_logs',
    labelEn: 'Connection History & Audit Context',
    labelFa: 'تاریخچه اتصالات و سوابق پشتیبانی',
  },
];

export const HELPDESK_REPORT_SECTIONS_CATALOG: HelpdeskReportSectionCatalogItem[] = [
  {
    id: 'health',
    category: 'core_sessions',
    labelEn: 'Health & Safe Process Control',
    labelFa: 'سلامت سیستم و کنترل پروسس‌ها',
    descEn: 'CPU, RAM, uptime, disks overview, AV/Firewall status, GPUs, audio & top running processes.',
    descFa: 'وضعیت پردازنده، رم، آپتایم، خلاصه دیسک‌ها، امنیت پایه، گرافیک و پروسس‌های فعال.',
    whatEn: 'Captures live OS identity, resource utilization, hardware GPUs/audio summary, and running processes.',
    whatFa: 'هویت سیستم‌عامل، مصرف لحظه‌ای CPU و RAM، کارت گرافیک/صدا و لیست پروسس‌های در حال اجرا را ثبت می‌کند.',
    whyEn: 'Forms the executive baseline section of any workstation troubleshooting report.',
    whyFa: 'بخش پایه و ضروری هر گزارش وضعیت فنی برای ارزیابی سلامت لحظه‌ای سیستم کاربر است.',
    exampleEn: 'PC-FIN-14 · CPU 18% · RAM 9.4 / 16 GB · Up 3d 4h',
    exampleFa: 'PC-FIN-14 · CPU 18% · RAM 9.4/16 GB · آپتایم 3 روز',
  },
  {
    id: 'logins',
    category: 'core_sessions',
    labelEn: 'User Logins, Sessions & Power',
    labelFa: 'ورود کاربران، نشست و پاور',
    descEn: 'Currently logged-in user, lock screen state, active RDP/console sessions, and recent logon events.',
    descFa: 'کاربر لاگین‌شده فعلی، وضعیت قفل صفحه، نشست‌های کنسول/RDP و رویدادهای ورود/خروج.',
    whatEn: 'Includes active sessions, per-user logon statistics, and authentication events within the selected window.',
    whatFa: 'شامل نشست‌های فعال فعلی، خلاصه حساب‌های کاربری و لاگ رویدادهای ورود و خروج است.',
    whyEn: 'Documents who accessed the workstation, from which IP, and whether failed logons occurred.',
    whyFa: 'مستند می‌کند چه کاربری، در چه زمانی و از چه IP به این سیستم متصل یا دچار خطای ورود شده است.',
    exampleEn: 'CORP\\a.rezaei · Active Console · 0 Failed Logons (24h)',
    exampleFa: 'CORP\\a.rezaei · نشست فعال کنسول · ۰ خطای ورود',
  },
  {
    id: 'disks_shares',
    category: 'storage_hardware',
    labelEn: 'Disk, Drives & Shared Folders',
    labelFa: 'دیسک، درایوها و پوشه‌های اشتراکی',
    descEn: 'Logical volumes, SMART media health, mapped network drives, temp/Recycle Bin reclaimable size & Pagefile.',
    descFa: 'پارتیشن‌ها، وضعیت دیسک، درایوهای مپ‌شده شبکه، حجم فایل‌های Temp/سطل زباله و حافظه مجازی.',
    whatEn: 'Combines partition usage, SSD/HDD health, mapped SMB shares, temp cleanup scan, and Pagefile/Swap state.',
    whatFa: 'ترکیب اطلاعات فضا و سلامت دیسک‌ها، مپ‌درایوها، حجم قابل آزادسازی Temp و تنظیمات Pagefile.',
    whyEn: 'Essential for resolving low-disk warnings, missing network drives, or virtual memory exhaustion.',
    whyFa: 'برای پیگیری خطاهای کمبود فضا، قطعی درایوهای اشتراکی و کمبود Commit حافظه حیاتی است.',
    exampleEn: 'C: 112/238 GB free (NVMe Healthy) · Z: \\\\FS01\\Dept · Temp 1.4 GB',
    exampleFa: 'درایو C آزاد 112 GB · درایو شبکه Z متصل · Temp 1.4 GB',
  },
  {
    id: 'user_profiles',
    category: 'storage_hardware',
    labelEn: 'User Profiles',
    labelFa: 'یوزر پروفایل',
    descEn: 'Windows/Linux user profiles, profile sizes, TEMP/.bak corruption flags, and NTUSER.DAT state.',
    descFa: 'پروفایل‌های کاربری سیستم، حجم هر پروفایل، تشخیص پروفایل موقت یا خراب (.bak) و NTUSER.DAT.',
    whatEn: 'Lists every profile registered on the workstation with folder breakdowns and corruption flags.',
    whatFa: 'تمام پروفایل‌های کاربران روی سیستم را همراه با حجم، مسیر و وضعیت سلامت رجیستری نمایش می‌دهد.',
    whyEn: 'Explains temporary profile sign-ins and large profile folders consuming C: drive space.',
    whyFa: 'علت ورود با پروفایل موقت یا پر شدن درایو ویندوز توسط پروفایل‌های قدیمی را مستند می‌کند.',
    exampleEn: '4 Profiles · 18.4 GB total · 0 .bak corrupted',
    exampleFa: '۴ پروفایل · مجموع 18.4 GB · بدون پروفایل خراب',
  },
  {
    id: 'hardware',
    category: 'storage_hardware',
    labelEn: 'Hardware & Peripherals',
    labelFa: 'سخت‌افزار و تجهیزات متصل',
    descEn: 'System serial/UUID, motherboard/BIOS, CPU, RAM DIMM slots, GPUs, monitors, physical disks & PnP peripherals.',
    descFa: 'مدل و سریال سیستم، مادربرد و BIOS، ماژول‌های رم، گرافیک، مانیتور، دیسک فیزیکی و دستگاه‌های جانبی.',
    whatEn: 'Detailed physical inventory including RAM slots, BIOS version, serial numbers, and PnP devices.',
    whatFa: 'لیست کامل قطعات سخت‌افزاری شامل مدل مادربرد، اسلات‌های رم، مانیتورها و تجهیزات USB/PnP.',
    whyEn: 'Required for asset auditing, warranty lookup, and RAM/hardware upgrade planning.',
    whyFa: 'برای ممیزی دارایی‌های IT، استعلام گارانتی و برنامه‌ریزی ارتقای سخت‌افزار ضروری است.',
    exampleEn: 'Dell OptiPlex 7010 · i7-13700 · 16 GB DDR4 (2/4 slots)',
    exampleFa: 'Dell OptiPlex 7010 · i7-13700 · 16 GB DDR4 (۲ از ۴ اسلات)',
  },
  {
    id: 'hardware_domain',
    category: 'storage_hardware',
    labelEn: 'Battery Health',
    labelFa: 'گزارش سلامت باتری',
    descEn: 'Laptop battery design vs full-charge capacity (mWh), wear level, cycle count & capacity history.',
    descFa: 'ظرفیت کارخانه در برابر ظرفیت شارژ فعلی باتری لپ‌تاپ (mWh)، درصد سلامت، Cycle Count و تاریخچه.',
    whatEn: 'Summarizes detected laptop batteries, wear percentage, cycle counts, and historical capacity.',
    whatFa: 'ظرفیت طراحی و فعلی باتری، درصد سلامت، تعداد سیکل شارژ و وضعیت AC را گزارش می‌دهد.',
    whyEn: 'Justifies battery replacement requests for field laptops with objective powercfg/WMI data.',
    whyFa: 'برای مستندسازی نیاز به تعویض باتری لپ‌تاپ‌ها با داده‌های دقیق و واقعی کاربرد دارد.',
    exampleEn: 'DELL Battery · Health 84% · Cycles: 192 · Condition: Good',
    exampleFa: 'باتری DELL · سلامت ۸۴٪ · سیکل: ۱۹۲ · وضعیت مناسب',
  },
  {
    id: 'network',
    category: 'network_security',
    labelEn: 'Network & Safe Reset',
    labelFa: 'عیب‌یابی شبکه و ریست امن',
    descEn: 'Network adapters (IP/Gateway/DNS/MAC), WinINet & WinHTTP proxy, hosts file, routes & VPN profiles.',
    descFa: 'کارت‌های شبکه (IP/گیت‌وی/DNS/MAC)، تنظیمات پروکسی، فایل hosts، جدول روت‌ها و اتصالات VPN.',
    whatEn: 'Captures active NIC parameters, proxy state, custom hosts entries, routing table, and VPN profiles.',
    whatFa: 'پیکربندی کارت‌های شبکه، وضعیت پروکسی، ورودی‌های فایل hosts، جدول مسیریابی و پروفایل‌های VPN.',
    whyEn: 'Diagnoses DNS/gateway misconfigurations, proxy hijacks, or routing conflicts.',
    whyFa: 'برای عیب‌یابی مشکلات DNS، پروکسی‌های باقی‌مانده یا تداخل مسیرهای شبکه ضروری است.',
    exampleEn: 'Ethernet Up (1 Gbps) · 192.168.10.45 · DNS 192.168.10.10 · No Proxy',
    exampleFa: 'Ethernet متصل (1 Gbps) · 192.168.10.45 · بدون پروکسی',
  },
  {
    id: 'switch_port',
    category: 'network_security',
    labelEn: 'Switch Port & Path',
    labelFa: 'پورت سوئیچ و مسیر شبکه',
    descEn: 'Resolved MAC address, access switch edge port, VLAN, uplink filtering & switch-to-switch path hops.',
    descFa: 'آدرس MAC نهایی، پورت سوئیچ دسترسی (Edge Port)، VLAN، فیلتر آپ‌لینک و مسیر گام‌به‌گام سوئیچ‌ها.',
    whatEn: 'Identifies exact physical switch port and VLAN serving the endpoint along with path hops.',
    whatFa: 'نام سوئیچ، شماره پورت دقیق، VLAN و مسیر فیزیکی اتصال کلاینت تا سوئیچ لایه دسترسی را ثبت می‌کند.',
    whyEn: 'Pinpoints physical port, VLAN assignment, and duplex/cable drops without walking to the rack.',
    whyFa: 'پورت فیزیکی، VLAN و سوئیچ متصل به سیستم را بدون مراجعه حضوری به رک مستند می‌سازد.',
    exampleEn: 'SW-FL2-ACC01 · Port Gi1/0/18 · VLAN 20 (Users)',
    exampleFa: 'SW-FL2-ACC01 · پورت Gi1/0/18 · VLAN 20',
  },
  {
    id: 'printers',
    category: 'network_security',
    labelEn: 'Printers & Spooler',
    labelFa: 'پرینترها و Spooler',
    descEn: 'Print Spooler service state, installed local/network printers & active print queue jobs.',
    descFa: 'وضعیت سرویس Print Spooler، لیست پرینترهای محلی و شبکه‌ای نصب‌شده و صف چاپ (Print Queue).',
    whatEn: 'Documents Spooler status, driver/port mappings for every installed printer, and pending print jobs.',
    whatFa: 'وضعیت سرویس Spooler، درایور و پورت تمام پرینترها و کارهای در صف انتظار چاپ را ثبت می‌کند.',
    whyEn: 'Helps resolve stuck queues, default printer mismatches, or SMB print driver issues.',
    whyFa: 'برای پیگیری گیر کردن صف چاپ یا بررسی درایور و مسیر پرینترهای اشتراکی استفاده می‌شود.',
    exampleEn: 'Spooler: Running · 3 Printers (HP LaserJet Default) · 0 Jobs',
    exampleFa: 'Spooler: فعال · ۳ پرینتر (پیش‌فرض HP LaserJet) · ۰ صف',
  },
  {
    id: 'security_av',
    category: 'network_security',
    labelEn: 'Firewall & Antivirus',
    labelFa: 'فایروال و آنتی‌ویروس',
    descEn: 'Firewall profiles (Domain/Private/Public), active firewall rules & Defender/third-party AV protection.',
    descFa: 'وضعیت پروفایل‌های فایروال (Domain/Private/Public)، رول‌ها و وضعیت آنتی‌ویروس و Defender.',
    whatEn: 'Reports Firewall engine, profile states, rule counts, and installed AV/EDR engines with signature age.',
    whatFa: 'وضعیت موتور فایروال، پروفایل‌های شبکه و تمام آنتی‌ویروس‌های نصب‌شده همراه با آپدیت امضا را نشان می‌دهد.',
    whyEn: 'Verifies compliance and identifies disabled protection or outdated signatures on endpoints.',
    whyFa: 'انطباق امنیتی سیستم و تشخیص غیرفعال بودن محافظت لحظه‌ای یا قدیمی بودن آپدیت آنتی‌ویروس را نشان می‌دهد.',
    exampleEn: 'Defender Active (RTP On) · Firewall Domain/Private/Public ON',
    exampleFa: 'Defender فعال · فایروال در هر ۳ پروفایل روشن',
  },
  {
    id: 'certificates',
    category: 'network_security',
    labelEn: 'Windows Certificates & PKI Store',
    labelFa: 'گواهی‌نامه‌های ویندوز و مخزن PKI',
    descEn: 'Machine & User X.509 certificates, exact days until expiry, Root/CA trust anchors & certificate purpose.',
    descFa: 'گواهی‌نامه‌های سیستم و کاربر، شمارش روزهای باقی‌مانده تا انقضا، Root/CAهای مورد اعتماد و کاربرد هر گواهی.',
    whatEn: 'Inventories LocalMachine and CurrentUser certificate stores with expiration countdowns and plain-language purposes.',
    whatFa: 'فهرست گواهی‌نامه‌های LocalMachine و CurrentUser همراه با تاریخ و شمارش روزهای باقی‌مانده تا انقضا و شرح کاربرد را ثبت می‌کند.',
    whyEn: 'Catches expired VPN/802.1X client certs or missing corporate Root CAs before users suffer TLS/HTTPS outages.',
    whyFa: 'گواهی‌های منقضی‌شده VPN و کلاینت یا نبود Root CAهای داخلی سازمان را پیش از بروز اختلال شناسایی می‌کند.',
    exampleEn: '42 Certs · 0 Expired · 1 Expiring <= 30d · Corp Root CA Trusted',
    exampleFa: '۴۲ گواهی · ۰ منقضی · ۱ گواهی نزدیک به انقضا · Root CA سازمانی فعال',
    rbacGate: 'certificates',
  },
  {
    id: 'credentials',
    category: 'network_security',
    labelEn: 'Credentials (Metadata Only)',
    labelFa: 'کردنشیال (فقط فراداده بدون رمز)',
    descEn: 'Zero-password Windows Credential Manager entries, stale alerts, Kerberos tickets & SMB mappings.',
    descFa: 'لیست هدف‌های ذخیره‌شده Credential Manager (بدون هیچ رمز عبور)، هشدارهای قدیمی، Kerberos و SMB.',
    whatEn: 'Audits saved credential target metadata, stale status, and active SMB sessions without exposing secrets.',
    whatFa: 'فراداده کردنشیال‌های ذخیره‌شده، موارد منقضی/قدیمی و اتصالات SMB فعال را بدون نمایش رمز عبور ثبت می‌کند.',
    whyEn: 'Detects cached stale SMB/M365 credentials causing repeated AD account lockouts.',
    whyFa: 'اعتبارنامه‌های قدیمی ذخیره‌شده که باعث قفل شدن مکرر اکانت کاربر در اکتیو دایرکتوری می‌شوند را مشخص می‌کند.',
    exampleEn: '6 Stored Entries · 1 Stale SMB Entry · Zero Passwords Exposed',
    exampleFa: '۶ ورودی ذخیره‌شده · ۱ ورودی قدیمی · بدون نمایش رمز عبور',
    rbacGate: 'credentials',
  },
  {
    id: 'browser_manage',
    category: 'network_security',
    labelEn: 'Browser Management & Extensions',
    labelFa: 'مدیریت مرورگر و افزونه‌ها',
    descEn: 'Default browser, installed browsers/versions, profiles, extensions, policies & WinINet/Firefox proxies.',
    descFa: 'مرورگر پیش‌فرض، نسخه‌های نصب‌شده، پروفایل‌ها، افزونه‌ها (Extensions) و سیاست‌ها/پروکسی مرورگرها.',
    whatEn: 'Captures browser versions, user profiles, installed extensions, GPO policies, and proxy settings.',
    whatFa: 'مرورگرهای نصب‌شده، پروفایل‌های کاربری، لیست افزونه‌ها، پالیسی‌های مرورگر و تنظیمات پروکسی را گزارش می‌دهد.',
    whyEn: 'Identifies rogue browser extensions, bloated caches, or conflicting proxy policies.',
    whyFa: 'افزونه‌های مشکوک یا ناسازگار و پالیسی‌های نادرست مرورگر کاربر را آشکار می‌سازد.',
    exampleEn: 'Default: Edge · 2 Profiles · 4 Extensions · Cache 640 MB',
    exampleFa: 'پیش‌فرض: Edge · ۲ پروفایل · ۴ افزونه · کش 640 MB',
  },
  {
    id: 'browser_history',
    category: 'network_security',
    labelEn: 'Web Browser History',
    labelFa: 'تاریخچه مرورگر وب',
    descEn: 'Collected web visit statistics, top visited domains, browser breakdown & recent URL log.',
    descFa: 'آمار بازدیدهای وب، دامنه‌های پربازدید، تفکیک مرورگرها و لیست تاریخچه URLها.',
    whatEn: 'Includes top visited domains, browser visit breakdown, and recent inspected navigation records.',
    whatFa: 'شامل فهرست دامنه‌های پربازدید، سهم مرورگرها و رکوردهای اخیر تاریخچه وب جمع‌آوری‌شده است.',
    whyEn: 'Supports authorized security incident audits and acceptable-use verification.',
    whyFa: 'برای مستندسازی بررسی‌های مجاز امنیتی و رخدادهای وب به کار می‌رود.',
    exampleEn: '342 Entries (24h) · 48 Unique Domains · 2 Profiles',
    exampleFa: '۳۴۲ رکورد (۲۴ ساعت) · ۴۸ دامنه یکتا · ۲ پروفایل',
    rbacGate: 'browser_history',
  },
  {
    id: 'programs',
    category: 'software_diagnostics',
    labelEn: 'Add / Remove Programs',
    labelFa: 'برنامه‌های نصب‌شده (Add/Remove)',
    descEn: 'Machine & user-scoped installed applications with publisher, version, install date & disk footprint.',
    descFa: 'لیست نرم‌افزارهای نصب‌شده سیستمی و کاربری همراه با ناشر، نسخه، تاریخ نصب و حجم.',
    whatEn: 'Enumerates installed applications from HKLM/HKCU or Linux packages with versions and publishers.',
    whatFa: 'تمام برنامه‌های نصب‌شده ویندوز یا بسته‌های لینوکس را به تفکیک نسخه، ناشر و تاریخ نصب فهرست می‌کند.',
    whyEn: 'Essential for software license tracking, unauthorized app audits, and conflict troubleshooting.',
    whyFa: 'برای ممیزی نرم‌افزارهای نصب‌شده، پیگیری لایسنس و بررسی تداخل نسخه‌ها ضروری است.',
    exampleEn: '84 Programs (72 Machine / 12 User) · 14.2 GB Total',
    exampleFa: '۸۴ برنامه (۷۲ سیستمی / ۱۲ کاربری) · مجموع 14.2 GB',
  },
  {
    id: 'services_startup',
    category: 'software_diagnostics',
    labelEn: 'Services, Startup, MSConfig & Env',
    labelFa: 'سرویس‌ها، استارت‌آپ، MSConfig و Env',
    descEn: 'OS services state, startup items (Run/Tasks), BCD/boot configuration & system/user environment variables.',
    descFa: 'وضعیت سرویس‌ها، برنامه‌های استارت‌آپ، تنظیمات بوت MSConfig و متغیرهای محیطی سیستم/کاربر.',
    whatEn: 'Combines service status counts/tables, startup entries, boot timeouts/SafeBoot flags, and ENV variables.',
    whatFa: 'شامل وضعیت سرویس‌ها، آیتم‌های استارت‌آپ، تنظیمات BCD/MSConfig و متغیرهای محیطی PATH/ENV است.',
    whyEn: 'Reveals disabled critical services, heavy startup items, or corrupted PATH/SafeBoot flags.',
    whyFa: 'سرویس‌های متوقف‌شده، برنامه‌های کندکننده بوت و تغییرات اشتباه PATH یا SafeBoot را نشان می‌دهد.',
    exampleEn: '214 Services (98 Running) · 11 Startup Items · Boot Timeout 30s',
    exampleFa: '۲۱۴ سرویس (۹۸ در حال اجرا) · ۱۱ استارت‌آپ · تایم‌اوت بوت 30s',
  },
  {
    id: 'region_fonts',
    category: 'software_diagnostics',
    labelEn: 'Region, Time, Languages & Fonts',
    labelFa: 'ریجن، ساعت، زبان‌ها و فونت',
    descEn: 'System clock/timezone/NTP sync, locale/culture, user keyboard languages & installed font inventory.',
    descFa: 'ساعت سیستم، منطقه زمانی و NTP، تنظیمات Locale، زبان‌های کیبورد و فهرست فونت‌های نصب‌شده.',
    whatEn: 'Documents clock/NTP sync status, system locale, user input languages, and font inventory counts.',
    whatFa: 'وضعیت همگام‌سازی زمان با NTP، منطقه زمانی، زبان‌های ورودی و موجودی فونت‌های سیستم را ثبت می‌کند.',
    whyEn: 'Explains Kerberos clock-skew errors, Persian/Unicode rendering issues, or missing corporate fonts.',
    whyFa: 'خطاهای اختلاف ساعت Kerberos، مشکل حروف فارسی و نبود فونت‌های اداری روی سیستم را مستند می‌کند.',
    exampleEn: 'Asia/Tehran · NTP Active · fa-IR / en-US · 312 Fonts',
    exampleFa: 'Asia/Tehran · NTP فعال · فارسی/انگلیسی · ۳۱۲ فونت',
  },
  {
    id: 'updates',
    category: 'software_diagnostics',
    labelEn: 'Updates, WSUS & System Info',
    labelFa: 'آپدیت ویندوز، WSUS و مشخصات سیستم',
    descEn: 'Detailed OS build/BIOS/install date, WSUS vs Microsoft Update policy, pending updates & installed KBs.',
    descFa: 'مشخصات دقیق بیلد ویندوز و BIOS، وضعیت WSUS، آپدیت‌های در انتظار و تاریخچه KBهای نصب‌شده.',
    whatEn: 'Combines systeminfo details, WSUS configuration, pending reboot reasons, pending updates, and HotFixes.',
    whatFa: 'شامل بیلد دقیق سیستم‌عامل، تنظیمات سرور WSUS، وضعیت ری‌استارت معلق، آپدیت‌های جدید و پچ‌های نصب‌شده.',
    whyEn: 'Verifies patch compliance and exposes pending reboots or broken WSUS policies.',
    whyFa: 'وضعیت به‌روزرسانی امنیتی، پچ‌های KB و نیاز سیستم به ری‌استارت را مستند می‌کند.',
    exampleEn: 'Win 11 23H2 (22631.4169) · WSUS Configured · 2 Pending Updates',
    exampleFa: 'Win 11 23H2 · متصل به WSUS · ۲ آپدیت در انتظار',
  },
  {
    id: 'diagnostics',
    category: 'software_diagnostics',
    labelEn: 'Diagnostics & System Reliability',
    labelFa: 'دیاگنوستیک و پایداری سیستم',
    descEn: 'Results of all 15 diagnostic checks, System Reliability stability history, crash dumps & grouped error codes.',
    descFa: 'نتایج ۱۵ تست عیب‌یابی، تاریخچه پایداری سیستم (Reliability Monitor)، فایل‌های Minidump و کد خطاهای استخراج‌شده.',
    whatEn: 'Summarizes every executed diagnostic probe with pass/warn/fail badges, timings, and remediation advice.',
    whatFa: 'نتیجه تک‌تک تست‌های عیب‌یابی را همراه با وضعیت، متریک‌های اندازه‌گیری‌شده و راهنمای رفع خطا ثبت می‌کند.',
    whyEn: 'Provides a single structured pass/fail scorecard suitable for management or ticket closure.',
    whyFa: 'یک کارنامه دقیق سالم/هشدار/خطا برای پیوست به تیکت پشتیبانی و مستندسازی عیب‌یابی ارائه می‌دهد.',
    exampleEn: '12 Passed · 2 Warnings · 0 Failures (1.8s total)',
    exampleFa: '۱۲ سالم · ۲ هشدار · ۰ خطا (زمان کل 1.8 ثانیه)',
  },
  {
    id: 'maintenance',
    category: 'software_diagnostics',
    labelEn: 'System Repair, GPO & AD Account',
    labelFa: 'تعمیر سیستم، GPO و حساب AD',
    descEn: 'Applied computer/user GPOs, last GPUpdate, SMART/disk repair health & inspected AD domain user details.',
    descFa: 'گروپ‌پالیسی‌های اعمال‌شده، آخرین زمان GPUpdate، وضعیت دیسک/تعمیرات SFC و اطلاعات کاربر دامین.',
    whatEn: 'Combines GPO status, volume/SSD health checks, SFC/DISM repair summary, and domain account state.',
    whatFa: 'وضعیت GPOهای سیستم و کاربر، سلامت دیسک‌ها، خروجی تعمیرات و وضعیت حساب کاربری در اکتیو دایرکتوری.',
    whyEn: 'Confirms GPO application, password expiry/lockout status, and OS image integrity.',
    whyFa: 'اعمال شدن پالیسی‌ها، قفل بودن یا انقضای رمز کاربر دامین و سلامت فایل‌های سیستمی را ثابت می‌کند.',
    exampleEn: 'Domain Joined · 8 Computer GPOs · User Account Active',
    exampleFa: 'عضو دامین · ۸ GPO سیستم · حساب کاربر فعال',
  },
  {
    id: 'events',
    category: 'history_logs',
    labelEn: 'Event Viewer & BSOD Analysis',
    labelFa: 'Event Viewer و تحلیل BSOD',
    descEn: 'Critical/Error/Warning system & application events, top recurring issue & BSOD crash dump insights.',
    descFa: 'رویدادهای بحرانی، خطا و هشدار System/Application، پرتکرارترین خطا و تحلیل صفحه آبی (BSOD).',
    whatEn: 'Includes event severity breakdown, BSOD analysis (if present), and decoded event descriptions.',
    whatFa: 'تعداد خطاها به تفکیک سطح بحران، تحلیل صفحه آبی و شرح انسانی رویدادهای مهم Event Viewer را می‌آورد.',
    whyEn: 'Provides root-cause logs for application crashes, unexpected shutdowns, and BSODs.',
    whyFa: 'علت ری‌استارت ناگهانی، کرش نرم‌افزارها یا خطاهای درایور را با استناد به لاگ واقعی نشان می‌دهد.',
    exampleEn: '3 Critical · 18 Errors · Top Issue: Event 41 Kernel-Power',
    exampleFa: '۳ بحرانی · ۱۸ خطا · خطای پرتکرار: Event 41 Kernel-Power',
    rbacGate: 'events',
  },
  {
    id: 'history',
    category: 'history_logs',
    labelEn: 'Connection History & Audit Summary',
    labelFa: 'تاریخچه اتصالات و سوابق پشتیبانی',
    descEn: 'Session connection statistics and recent recorded HelpDesk connections (non-secret metadata).',
    descFa: 'آمار کل اتصالات ثبت‌شده و تاریخچه اتصالات اخیر هلپ‌دسک (فقط اطلاعات غیرمحرمانه).',
    whatEn: 'Exports aggregate connection counts and non-secret session log rows loaded in the HelpDesk history tab.',
    whatFa: 'آمار اتصالات و جدول تاریخچه اتصالات غیرمحرمانه بارگذاری‌شده در تب تاریخچه را گزارش می‌دهد.',
    whyEn: 'Keeps traceability of support touchpoints alongside the endpoint diagnostic snapshot.',
    whyFa: 'سابقه مراجعات و اتصالات پشتیبانی روی سیستم‌ها را در کنار وضعیت فعلی سیستم مستند می‌کند.',
    exampleEn: '24 Connections · 18 Unique Hosts · 92% Success Rate',
    exampleFa: '۲۴ اتصال · ۱۸ سیستم یکتا · ۹۲٪ نرخ موفقیت',
  },
];

export interface HelpdeskSessionReportSnapshot {
  targetIp: string;
  protocolRequested: string;
  sessionUsername: string;
  operatorName: string;
  collectedAtIso?: string;
  healthData: any | null;
  healthError?: string | null;
  logonsData: any | null;
  logonsError?: string | null;
  sharesData: any | null;
  sharesError?: string | null;
  diskHealthData: any | null;
  diskHealthError?: string | null;
  tempScanData: any | null;
  tempError?: string | null;
  virtualMemoryData: HelpdeskVirtualMemoryResult | null;
  virtualMemoryError?: string | null;
  userProfilesData: HelpdeskUserProfilesResult | null;
  userProfilesError?: string | null;
  hardwareData: any | null;
  hardwareError?: string | null;
  networkData: any | null;
  networkError?: string | null;
  switchPortData: HelpdeskSwitchPortResult | null;
  switchPortError?: string | null;
  printerData: any | null;
  printerError?: string | null;
  eventData: any | null;
  eventError?: string | null;
  programsData: any | null;
  programsError?: string | null;
  regionFontsData: any | null;
  regionFontsError?: string | null;
  securityAvData: any | null;
  securityAvError?: string | null;
  certificatesData?: HelpdeskCertificatesListResult | null;
  certificatesError?: string | null;
  credentialsData: HelpdeskCredentialsInspectResult | null;
  credentialsError?: string | null;
  browserManageData: HelpdeskBrowserManageInspectResult | null;
  browserManageError?: string | null;
  browserHistoryData: HelpdeskBrowserHistoryResult | null;
  browserHistoryError?: string | null;
  gpoData: any | null;
  gpoError?: string | null;
  domainUserData: any | null;
  domainUserError?: string | null;
  repairResult?: any | null;
  repairError?: string | null;
  batteryData: any | null;
  batteryError?: string | null;
  servicesStartupData: any | null;
  servicesStartupError?: string | null;
  msconfigEnvData: any | null;
  msconfigEnvError?: string | null;
  diagnosticsData: any | null;
  diagnosticsError?: string | null;
  reliabilityData?: HelpdeskReliabilityMonitorData | null;
  reliabilityError?: string | null;
  sysInfoData: any | null;
  sysInfoError?: string | null;
  updateStatusData: any | null;
  updateStatusError?: string | null;
  historyItems: HelpdeskConnectionHistoryItem[];
  historyTotal: number;
  historyStats: HelpdeskConnectionHistoryResponse['stats'] | null;
  historyError?: string | null;
}

export interface HelpdeskReportSectionStatus {
  hasData: boolean;
  hasError: boolean;
  errorMessage?: string;
  badgeEn: string;
  badgeFa: string;
}

export function getHelpdeskReportSectionStatus(
  id: HelpdeskReportSectionId,
  s: HelpdeskSessionReportSnapshot
): HelpdeskReportSectionStatus {
  switch (id) {
    case 'health': {
      const hasData = Boolean(s.healthData);
      const err = s.healthError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.healthData?.processes?.length || s.healthData?.totalProcessCount || 0} proc`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.healthData?.processes?.length || s.healthData?.totalProcessCount || 0} پروسس`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'logins': {
      const hasData = Boolean(s.logonsData);
      const err = s.logonsError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.logonsData?.events?.length || 0} events`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.logonsData?.events?.length || 0} رویداد`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'disks_shares': {
      const hasData = Boolean(
        (s.healthData?.disks?.length || 0) > 0 ||
          s.diskHealthData ||
          s.sharesData ||
          s.tempScanData ||
          s.virtualMemoryData
      );
      const err =
        [s.sharesError, s.diskHealthError, s.tempError, s.virtualMemoryError]
          .filter(Boolean)
          .join(' | ') || undefined;
      const count =
        (s.diskHealthData?.volumes?.length || s.healthData?.disks?.length || 0) +
        (s.sharesData?.shares?.length || 0);
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData ? `${count} items` : err ? 'Error' : 'Not fetched',
        badgeFa: hasData ? `${count} مورد` : err ? 'خطا' : 'دریافت‌نشده',
      };
    }
    case 'user_profiles': {
      const hasData = Boolean(s.userProfilesData);
      const err = s.userProfilesError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.userProfilesData?.profiles?.length || 0} profiles`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.userProfilesData?.profiles?.length || 0} پروفایل`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'hardware': {
      const hasData = Boolean(s.hardwareData);
      const err = s.hardwareError || undefined;
      const devCount =
        (s.hardwareData?.disks?.length || 0) +
        (s.hardwareData?.gpus?.length || 0) +
        (s.hardwareData?.connectedDevices?.length || 0);
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData ? `${devCount} devices` : err ? 'Error' : 'Not fetched',
        badgeFa: hasData ? `${devCount} قطعه` : err ? 'خطا' : 'دریافت‌نشده',
      };
    }
    case 'hardware_domain': {
      const hasData = Boolean(s.batteryData);
      const err = s.batteryError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? s.batteryData?.hasBattery
            ? `${s.batteryData?.batteries?.length || 1} battery`
            : 'No battery'
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? s.batteryData?.hasBattery
            ? `${s.batteryData?.batteries?.length || 1} باتری`
            : 'بدون باتری'
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'network': {
      const hasData = Boolean(s.networkData);
      const err = s.networkError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.networkData?.adapters?.length || 0} NICs`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.networkData?.adapters?.length || 0} کارت شبکه`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'switch_port': {
      const hasData = Boolean(s.switchPortData);
      const err = s.switchPortError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? s.switchPortData?.tracker?.finalEdgePort
            ? `${s.switchPortData.tracker.finalEdgePort.switchName}:${s.switchPortData.tracker.finalEdgePort.port}`
            : `${s.switchPortData?.tracker?.camEntries?.length || 0} CAM`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? s.switchPortData?.tracker?.finalEdgePort
            ? `${s.switchPortData.tracker.finalEdgePort.switchName}:${s.switchPortData.tracker.finalEdgePort.port}`
            : `${s.switchPortData?.tracker?.camEntries?.length || 0} رکورد CAM`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'printers': {
      const hasData = Boolean(s.printerData);
      const err = s.printerError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.printerData?.printers?.length || 0} printers`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.printerData?.printers?.length || 0} پرینتر`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'security_av': {
      const hasData = Boolean(s.securityAvData);
      const err = s.securityAvError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.securityAvData?.antivirus?.products?.length || 0} AV`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.securityAvData?.antivirus?.products?.length || 0} آنتی‌ویروس`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'certificates': {
      const hasData = Boolean(s.certificatesData);
      const err = s.certificatesError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.certificatesData?.summary?.total || 0} certs (${s.certificatesData?.summary?.expired || 0} exp)`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.certificatesData?.summary?.total || 0} گواهی (${s.certificatesData?.summary?.expired || 0} منقضی)`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'credentials': {
      const hasData = Boolean(s.credentialsData);
      const err = s.credentialsError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.credentialsData?.totalCount || 0} entries`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.credentialsData?.totalCount || 0} ورودی`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'browser_manage': {
      const hasData = Boolean(s.browserManageData);
      const err = s.browserManageError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.browserManageData?.profiles?.length || 0} profiles`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.browserManageData?.profiles?.length || 0} پروفایل`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'browser_history': {
      const hasData = Boolean(s.browserHistoryData);
      const err = s.browserHistoryError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.browserHistoryData?.totalEntries || 0} entries`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.browserHistoryData?.totalEntries || 0} بازدید`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'programs': {
      const hasData = Boolean(s.programsData);
      const err = s.programsError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.programsData?.totalCount || s.programsData?.programs?.length || 0} apps`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.programsData?.totalCount || s.programsData?.programs?.length || 0} برنامه`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'services_startup': {
      const hasData = Boolean(s.servicesStartupData || s.msconfigEnvData);
      const err =
        [s.servicesStartupError, s.msconfigEnvError].filter(Boolean).join(' | ') || undefined;
      const svcCount = s.servicesStartupData?.summary?.totalServices || s.servicesStartupData?.services?.length || 0;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData ? `${svcCount} services` : err ? 'Error' : 'Not fetched',
        badgeFa: hasData ? `${svcCount} سرویس` : err ? 'خطا' : 'دریافت‌نشده',
      };
    }
    case 'region_fonts': {
      const hasData = Boolean(s.regionFontsData);
      const err = s.regionFontsError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.regionFontsData?.summary?.totalFonts || s.regionFontsData?.fonts?.length || 0} fonts`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.regionFontsData?.summary?.totalFonts || s.regionFontsData?.fonts?.length || 0} فونت`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'updates': {
      const hasData = Boolean(s.sysInfoData || s.updateStatusData);
      const err = [s.sysInfoError, s.updateStatusError].filter(Boolean).join(' | ') || undefined;
      const pending = s.updateStatusData?.pendingUpdates?.length || 0;
      const kbs = s.sysInfoData?.hotfixes?.length || 0;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData ? `${pending} pending · ${kbs} KB` : err ? 'Error' : 'Not fetched',
        badgeFa: hasData ? `${pending} منتظر · ${kbs} KB` : err ? 'خطا' : 'دریافت‌نشده',
      };
    }
    case 'diagnostics': {
      const hasData = Boolean(s.diagnosticsData || s.reliabilityData);
      const err = [s.diagnosticsError, s.reliabilityError].filter(Boolean).join(' | ') || undefined;
      const chkCount = s.diagnosticsData?.summary?.totalChecked || s.diagnosticsData?.checks?.length || 0;
      const errCount = s.reliabilityData?.summaryCounts?.uniqueErrorCodes ?? 0;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? [chkCount ? `${chkCount} checks` : '', s.reliabilityData ? `${errCount} err codes` : '']
              .filter(Boolean)
              .join(' · ')
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? [chkCount ? `${chkCount} تست` : '', s.reliabilityData ? `${errCount} کد خطا` : '']
              .filter(Boolean)
              .join(' · ')
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'maintenance': {
      const hasData = Boolean(s.gpoData || s.domainUserData || s.diskHealthData || s.repairResult);
      const err = [s.gpoError, s.domainUserError, s.diskHealthError, s.repairError].filter(Boolean).join(' | ') || undefined;
      const gpos = (s.gpoData?.computerGpos?.length || 0) + (s.gpoData?.userGpos?.length || 0);
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData ? `${gpos} GPOs` : err ? 'Error' : 'Not fetched',
        badgeFa: hasData ? `${gpos} GPO` : err ? 'خطا' : 'دریافت‌نشده',
      };
    }
    case 'events': {
      const hasData = Boolean(s.eventData);
      const err = s.eventError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.eventData?.summary?.total ?? s.eventData?.events?.length ?? 0} events`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.eventData?.summary?.total ?? s.eventData?.events?.length ?? 0} رویداد`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
    case 'history': {
      const hasData = Boolean(s.historyStats?.totalConnections || s.historyItems.length > 0);
      const err = s.historyError || undefined;
      return {
        hasData,
        hasError: Boolean(err),
        errorMessage: err,
        badgeEn: hasData
          ? `${s.historyStats?.totalConnections ?? s.historyItems.length} logs`
          : err
          ? 'Error'
          : 'Not fetched',
        badgeFa: hasData
          ? `${s.historyStats?.totalConnections ?? s.historyItems.length} رکورد`
          : err
          ? 'خطا'
          : 'دریافت‌نشده',
      };
    }
  }
}

function esc(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmt(value: unknown, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;
  return esc(value);
}

function fmtBool(value: unknown, isEn: boolean): string {
  if (value === null || value === undefined) return '—';
  if (value) {
    return `<span class="badge badge-ok">${isEn ? 'Yes / Enabled' : 'بله / فعال'}</span>`;
  }
  return `<span class="badge badge-muted">${isEn ? 'No / Disabled' : 'خیر / غیرفعال'}</span>`;
}

function fmtNum(value: unknown, unit = '', decimals = 1): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  const rounded = Number.isInteger(n) ? String(n) : n.toFixed(decimals);
  return esc(unit ? `${rounded} ${unit}` : rounded);
}

function emptyStateHtml(isEn: boolean, error?: string | null, notFetched = false): string {
  if (error) {
    return `<div class="notice notice-err"><strong>${isEn ? 'Collection Error:' : 'خطا در جمع‌آوری داده:'}</strong> <span dir="ltr">${esc(error)}</span></div>`;
  }
  if (notFetched) {
    return `<div class="notice notice-warn">${
      isEn
        ? 'This section was not inspected yet during the current workstation session. No fabricated values are displayed.'
        : 'این بخش هنوز در نشست فعلی سیستم پایش یا دریافت نشده است؛ بنابراین داده‌ای برای نمایش وجود ندارد.'
    }</div>`;
  }
  return `<div class="notice notice-muted">${
    isEn ? 'No records reported by the endpoint.' : 'هیچ رکوردی توسط سیستم هدف گزارش نشد.'
  }</div>`;
}

function kvGrid(items: Array<{ label: string; valueHtml: string; ltr?: boolean }>): string {
  return `<div class="kv-grid">${items
    .map(
      (item) =>
        `<div class="kv-card"><div class="kv-label">${esc(item.label)}</div><div class="kv-value"${
          item.ltr ? ' dir="ltr"' : ''
        }>${item.valueHtml}</div></div>`
    )
    .join('')}</div>`;
}

function renderTable(
  headers: string[],
  rows: string[][],
  ltrCols: number[] = [],
  capNote?: string
): string {
  const ltrSet = new Set(ltrCols);
  const thead = `<thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>`;
  const tbody = `<tbody>${rows
    .map(
      (cols) =>
        `<tr>${cols
          .map((cell, idx) => `<td${ltrSet.has(idx) ? ' dir="ltr" class="mono"' : ''}>${cell}</td>`)
          .join('')}</tr>`
    )
    .join('')}</tbody>`;
  return `${capNote ? `<div class="cap-note">${esc(capNote)}</div>` : ''}<div class="table-wrap"><table>${thead}${tbody}</table></div>`;
}

function capRows<T>(arr: T[] | undefined | null, limit: number, isEn: boolean): {
  items: T[];
  note?: string;
} {
  const list = Array.isArray(arr) ? arr : [];
  if (list.length <= limit) return { items: list };
  return {
    items: list.slice(0, limit),
    note: isEn
      ? `Showing ${limit} of ${list.length} collected rows (switch Detail Level to Full List to include up to 1,000 rows).`
      : `نمایش ${limit} ردیف از مجموع ${list.length} رکورد دریافت‌شده (برای نمایش بیشتر حالت «جزئیات کامل» را انتخاب کنید).`,
  };
}

function renderSectionBody(
  id: HelpdeskReportSectionId,
  s: HelpdeskSessionReportSnapshot,
  isEn: boolean,
  detailMode: 'standard' | 'full'
): string {
  const rowCap = detailMode === 'full' ? 1000 : 60;
  const smallCap = detailMode === 'full' ? 300 : 30;

  switch (id) {
    case 'health': {
      const h = s.healthData;
      if (!h) return emptyStateHtml(isEn, s.healthError, !s.healthError);
      const kvs = kvGrid([
        { label: isEn ? 'Hostname' : 'نام سیستم', valueHtml: fmt(h.hostname), ltr: true },
        { label: isEn ? 'Target IP / Primary IP' : 'آدرس IP سیستم', valueHtml: `${fmt(h.targetIp)} / ${fmt(h.primaryIp)}`, ltr: true },
        { label: isEn ? 'Operating System' : 'سیستم‌عامل', valueHtml: `${fmt(h.osName)} ${h.osDisplayVersion ? `(${esc(h.osDisplayVersion)})` : ''}`, ltr: true },
        { label: isEn ? 'Domain / Logged User' : 'دامین / کاربر فعال', valueHtml: `${fmt(h.domain)} · ${fmt(h.loggedInUser)}`, ltr: true },
        ...(Array.isArray(h.loggedInUserExtensions) && h.loggedInUserExtensions.length > 0
          ? [
              {
                label: isEn ? 'Internal Extensions' : 'شماره داخلی',
                valueHtml: renderHtmlTelLinks(h.loggedInUserExtensions, '—'),
                ltr: true,
              },
            ]
          : []),
        ...(Array.isArray(h.loggedInUserMobiles) && h.loggedInUserMobiles.length > 0
          ? [
              {
                label: isEn ? 'Mobile Numbers' : 'شماره موبایل',
                valueHtml: renderHtmlTelLinks(h.loggedInUserMobiles, '—'),
                ltr: true,
              },
            ]
          : []),
        { label: isEn ? 'CPU Utilization' : 'مصرف پردازنده (CPU)', valueHtml: `${fmtNum(h.cpu?.usagePercent, '%')} (${fmt(h.cpu?.cores)}C/${fmt(h.cpu?.logicalProcessors)}T)` },
        { label: isEn ? 'Memory Utilization' : 'مصرف حافظه (RAM)', valueHtml: `${fmtNum(h.memory?.usedPercent, '%')} (${fmtNum(h.memory?.usedGb, 'GB')} / ${fmtNum(h.memory?.totalGb, 'GB')})` },
        { label: isEn ? 'System Uptime' : 'مدت روشن بودن (Uptime)', valueHtml: fmt(h.uptimeText), ltr: true },
        { label: isEn ? 'Transport Protocol' : 'پروتکل اتصال', valueHtml: `${fmt(h.protocolUsed)} : ${fmt(h.portUsed)}`, ltr: true },
      ]);
      const procs = capRows<any>(h.processes, rowCap, isEn);
      const procTable =
        procs.items.length > 0
          ? `<h4 class="sub-h">${isEn ? `Running Processes (${h.totalProcessCount || procs.items.length})` : `پروسس‌های فعال (${h.totalProcessCount || procs.items.length})`}</h4>` +
            renderTable(
              [isEn ? 'PID' : 'شناسه PID', isEn ? 'Process Name' : 'نام پروسس', isEn ? 'CPU' : 'CPU', isEn ? 'Memory (MB)' : 'حافظه (MB)', isEn ? 'User' : 'کاربر'],
              procs.items.map((p: any) => [
                fmt(p.pid),
                fmt(p.name),
                fmtNum(p.cpuSeconds ?? p.cpuPercent, p.cpuPercent !== undefined ? '%' : 's'),
                fmtNum(p.memoryMb, 'MB'),
                fmt(p.user || p.owner),
              ]),
              [0, 1, 2, 3, 4],
              procs.note
            )
          : '';
      const disksTable =
        Array.isArray(h.disks) && h.disks.length > 0
          ? `<h4 class="sub-h">${isEn ? 'Logical Drives Summary' : 'خلاصه درایوهای سیستم'}</h4>` +
            renderTable(
              [isEn ? 'Drive' : 'درایو', isEn ? 'Label' : 'برچسب', isEn ? 'FS' : 'فایل‌سیستم', isEn ? 'Total' : 'کل', isEn ? 'Free' : 'آزاد', isEn ? 'Used %' : 'درصد پر'],
              h.disks.map((d: any) => [
                fmt(d.drive),
                fmt(d.label),
                fmt(d.fileSystem),
                fmtNum(d.totalGb, 'GB'),
                fmtNum(d.freeGb, 'GB'),
                fmtNum(d.usedPercent, '%'),
              ]),
              [0, 2, 3, 4, 5]
            )
          : '';
      return kvs + disksTable + procTable;
    }

    case 'logins': {
      const l = s.logonsData;
      if (!l) return emptyStateHtml(isEn, s.logonsError, !s.logonsError);
      const kvs = kvGrid([
        { label: isEn ? 'Anyone Logged In?' : 'آیا کاربری لاگین است؟', valueHtml: fmtBool(l.isAnyoneLoggedIn, isEn) },
        { label: isEn ? 'Current Active User' : 'کاربر فعال فعلی', valueHtml: fmt(l.activeLoggedInUser), ltr: true },
        { label: isEn ? 'Screen Locked?' : 'وضعیت قفل صفحه', valueHtml: fmtBool(l.isScreenLocked, isEn) },
        { label: isEn ? 'History Window' : 'بازه بررسی', valueHtml: fmtNum(l.hoursBack, isEn ? 'hours' : 'ساعت', 0) },
        { label: isEn ? 'Active Sessions / Disconnected' : 'نشست فعال / قطع‌شده', valueHtml: `${fmt(l.summary?.activeUsersCount ?? 0)} / ${fmt(l.summary?.disconnectedCount ?? 0)}` },
        { label: isEn ? 'Logon / Failed Events' : 'ورود موفق / ناموفق', valueHtml: `${fmt(l.summary?.totalLogonEvents ?? 0)} / ${fmt(l.summary?.totalFailedEvents ?? 0)}` },
      ]);
      const sessionsHtml =
        Array.isArray(l.activeSessions) && l.activeSessions.length > 0
          ? `<h4 class="sub-h">${isEn ? 'Active Endpoint Sessions' : 'نشست‌های فعال روی سیستم'}</h4>` +
            renderTable(
              [isEn ? 'User' : 'کاربر', isEn ? 'Session' : 'نشست', isEn ? 'State' : 'وضعیت', isEn ? 'Logon Time' : 'زمان ورود', isEn ? 'Source IP' : 'IP مبدأ'],
              l.activeSessions.map((a: any) => [
                fmt(a.username),
                fmt(a.sessionName),
                fmt(a.stateLabel || a.state),
                fmt(a.logonTimeDisplay || a.logonTime),
                fmt(a.sourceIp),
              ]),
              [0, 1, 3, 4]
            )
          : '';
      const evs = capRows<any>(l.events, rowCap, isEn);
      const evHtml =
        evs.items.length > 0
          ? `<h4 class="sub-h">${isEn ? 'Logon / Logoff Events' : 'تاریخچه رویدادهای ورود و خروج'}</h4>` +
            renderTable(
              [isEn ? 'Timestamp' : 'زمان', isEn ? 'Type' : 'نوع رویداد', isEn ? 'User' : 'کاربر', isEn ? 'Logon Method' : 'روش ورود', isEn ? 'Source IP / Host' : 'IP / هاست مبدأ'],
              evs.items.map((e: any) => [
                fmt(e.timestamp),
                `${fmt(e.eventType)} (#${fmt(e.eventId)})`,
                fmt(e.username),
                fmt(isEn ? e.logonTypeLabel : e.logonTypeLabelFa || e.logonTypeLabel),
                `${fmt(e.sourceIp)} ${e.sourceHost ? `(${esc(e.sourceHost)})` : ''}`,
              ]),
              [0, 1, 2, 4],
              evs.note
            )
          : '';
      return kvs + sessionsHtml + evHtml;
    }

    case 'disks_shares': {
      const hasAny = Boolean(
        (s.healthData?.disks?.length || 0) > 0 ||
          s.diskHealthData ||
          s.sharesData ||
          s.tempScanData ||
          s.virtualMemoryData
      );
      if (!hasAny) {
        return emptyStateHtml(
          isEn,
          [s.sharesError, s.diskHealthError, s.tempError, s.virtualMemoryError].filter(Boolean).join(' | '),
          true
        );
      }
      const blocks: string[] = [];
      const volumes = s.diskHealthData?.volumes || s.healthData?.disks || [];
      if (volumes.length > 0) {
        blocks.push(
          `<h4 class="sub-h">${isEn ? 'Volumes & Media Health' : 'پارتیشن‌ها و سلامت دیسک'}</h4>` +
            renderTable(
              [isEn ? 'Drive' : 'درایو', isEn ? 'Label' : 'برچسب', isEn ? 'Media / Bus' : 'نوع / گذرگاه', isEn ? 'Free / Total' : 'آزاد / کل', isEn ? 'Health / Dirty' : 'سلامت'],
              volumes.map((v: any) => [
                fmt(v.driveLetter || v.drive),
                fmt(v.label),
                `${fmt(v.mediaType)} ${v.busType ? `(${esc(v.busType)})` : ''}`,
                `${fmtNum(v.freeGb, 'GB')} / ${fmtNum(v.sizeGb ?? v.totalGb, 'GB')} (${fmtNum(v.usedPercent, '%')})`,
                `${fmt(v.healthStatus)} ${v.isDirty ? '(Dirty!)' : ''}`,
              ]),
              [0, 2, 3]
            )
        );
      }
      if (s.sharesData?.shares) {
        const sh = s.sharesData.shares;
        blocks.push(
          `<h4 class="sub-h">${isEn ? `Mapped Network Drives (${sh.length})` : `درایوهای اشتراکی شبکه (${sh.length})`}</h4>` +
            (sh.length > 0
              ? renderTable(
                  [isEn ? 'Drive' : 'درایو', isEn ? 'UNC Remote Path' : 'مسیر شبکه', isEn ? 'Owner User' : 'کاربر مالک', isEn ? 'Status' : 'وضعیت', isEn ? 'Persistent' : 'دائمی'],
                  sh.map((m: any) => [
                    fmt(m.driveLetter),
                    fmt(m.remotePath),
                    fmt(m.ownerUser),
                    fmt(m.status),
                    fmtBool(m.persistent, isEn),
                  ]),
                  [0, 1, 2]
                )
              : emptyStateHtml(isEn, s.sharesError, false))
        );
      }
      if (s.tempScanData) {
        const t = s.tempScanData;
        blocks.push(
          `<h4 class="sub-h">${isEn ? 'Temp & Recycle Bin Audit' : 'بررسی فایل‌های موقت و سطل زباله'}</h4>` +
            kvGrid([
              { label: isEn ? 'Total Reclaimable' : 'فضای قابل آزادسازی', valueHtml: fmtNum(t.totalReclaimableMb, 'MB') },
              { label: isEn ? 'Temp File Count' : 'تعداد فایل‌های Temp', valueHtml: fmt(t.totalFileCount) },
              { label: isEn ? 'Recycle Bin Size / Items' : 'حجم / تعداد سطل زباله', valueHtml: `${fmtNum(t.recycleBin?.sizeMb, 'MB')} (${fmt(t.recycleBin?.itemCount ?? 0)})` },
            ])
        );
      }
      if (s.virtualMemoryData) {
        const vm = s.virtualMemoryData;
        blocks.push(
          `<h4 class="sub-h">${isEn ? 'Virtual Memory / Pagefile / Swap' : 'حافظه مجازی (Pagefile / Swap)'}</h4>` +
            kvGrid([
              { label: isEn ? 'Physical RAM' : 'رم فیزیکی', valueHtml: `${fmtNum(vm.physicalRamTotalGb, 'GB')} (${isEn ? 'Auto Managed' : 'مدیریت خودکار'}: ${vm.automaticManagedPagefile ? 'Yes' : 'No'})` },
              { label: isEn ? 'Virtual Allocated / Used' : 'تخصیص‌یافته / مصرفی', valueHtml: `${fmtNum(vm.totalVirtualAllocatedMb, 'MB', 0)} / ${fmtNum(vm.totalVirtualUsedMb, 'MB', 0)}` },
              { label: isEn ? 'Commit Total / Limit' : 'سقف / مصرف Commit', valueHtml: `${fmtNum(vm.commitTotalMb, 'MB', 0)} / ${fmtNum(vm.commitLimitMb, 'MB', 0)}` },
            ]) +
            (vm.allocations.length > 0
              ? renderTable(
                  [isEn ? 'Drive/Mount' : 'درایو/مسیر', isEn ? 'Mode' : 'حالت', isEn ? 'Initial / Max (MB)' : 'حداقل / حداکثر', isEn ? 'Current Allocated / Used' : 'تخصیص / مصرف فعلی'],
                  vm.allocations.map((a) => [
                    fmt(a.filePath || a.driveOrMount),
                    fmt(a.managementMode),
                    `${fmtNum(a.initialSizeMb, 'MB', 0)} / ${fmtNum(a.maximumSizeMb, 'MB', 0)}`,
                    `${fmtNum(a.currentAllocatedMb, 'MB', 0)} / ${fmtNum(a.currentUsedMb, 'MB', 0)} (${fmtNum(a.usagePercent, '%')})`,
                  ]),
                  [0, 1, 2, 3]
                )
              : '')
        );
      }
      return blocks.join('');
    }

    case 'user_profiles': {
      const up = s.userProfilesData;
      if (!up) return emptyStateHtml(isEn, s.userProfilesError, !s.userProfilesError);
      const kvs = kvGrid([
        { label: isEn ? 'OS Drive Free / Total' : 'فضای آزاد / کل درایو OS', valueHtml: `${fmtNum(up.osDriveFreeGb, 'GB')} / ${fmtNum(up.osDriveTotalGb, 'GB')}` },
        { label: isEn ? 'Total Profiles Size' : 'حجم کل پروفایل‌ها', valueHtml: fmtNum(up.totalProfilesSizeMb, 'MB') },
        { label: isEn ? 'Reclaimable Profile Temp' : 'فضای Temp قابل پاکسازی', valueHtml: fmtNum(up.totalReclaimableTempMb, 'MB') },
        { label: isEn ? 'Profile Count' : 'تعداد پروفایل‌ها', valueHtml: fmt(up.profiles.length) },
      ]);
      const rows = capRows(up.profiles, rowCap, isEn);
      return (
        kvs +
        (rows.items.length > 0
          ? renderTable(
              [isEn ? 'Username' : 'نام کاربری', isEn ? 'Type' : 'نوع', isEn ? 'Status' : 'وضعیت', isEn ? 'Path' : 'مسیر', isEn ? 'Size (MB)' : 'حجم (MB)', isEn ? 'Last Use' : 'آخرین استفاده'],
              rows.items.map((p) => [
                fmt(p.username),
                fmt(p.accountType),
                fmt(p.statusCode),
                fmt(p.profilePath),
                fmtNum(p.sizeMb, 'MB'),
                fmt(p.lastUseTime),
              ]),
              [0, 3, 4, 5],
              rows.note
            )
          : emptyStateHtml(isEn, null, false))
      );
    }

    case 'hardware': {
      const hw = s.hardwareData;
      if (!hw) return emptyStateHtml(isEn, s.hardwareError, !s.hardwareError);
      const kvs = kvGrid([
        { label: isEn ? 'Manufacturer & Model' : 'سازنده و مدل', valueHtml: `${fmt(hw.system?.manufacturer)} ${fmt(hw.system?.model, '')}`, ltr: true },
        { label: isEn ? 'Serial Number' : 'شماره سریال', valueHtml: fmt(hw.system?.serialNumber), ltr: true },
        { label: isEn ? 'Motherboard / BIOS' : 'مادربرد / بایوس', valueHtml: `${fmt(hw.motherboard?.manufacturer)} ${fmt(hw.motherboard?.product, '')} (${fmt(hw.motherboard?.biosVersion)})`, ltr: true },
        { label: isEn ? 'Processor (CPU)' : 'پردازنده', valueHtml: fmt(hw.cpu?.name || hw.cpu?.identifier), ltr: true },
        { label: isEn ? 'RAM Layout' : 'حافظه رم', valueHtml: `${fmtNum(hw.memory?.totalGb, 'GB')} ${fmt(hw.memory?.memoryType, '')} · ${fmt(hw.memory?.populatedSlots)}/${fmt(hw.memory?.totalSlots)} slots` },
        { label: isEn ? 'Connected Peripherals' : 'تجهیزات جانبی متصل', valueHtml: fmt(hw.connectedDevices?.length ?? 0) },
      ]);
      const parts: string[] = [kvs];
      if (Array.isArray(hw.memory?.modules) && hw.memory.modules.length > 0) {
        parts.push(
          `<h4 class="sub-h">${isEn ? 'RAM DIMM Modules' : 'ماژول‌های رم'}</h4>` +
            renderTable(
              [isEn ? 'Slot' : 'اسلات', isEn ? 'Manufacturer' : 'سازنده', isEn ? 'Capacity' : 'ظرفیت', isEn ? 'Speed' : 'فرکانس', isEn ? 'Part Number' : 'پارت نامبر'],
              hw.memory.modules.map((m: any) => [
                fmt(m.deviceLocator || m.bankLabel),
                fmt(m.manufacturer),
                fmtNum(m.capacityGb, 'GB'),
                fmtNum(m.speedMhz, 'MHz', 0),
                fmt(m.partNumber),
              ]),
              [0, 2, 3, 4]
            )
        );
      }
      if (Array.isArray(hw.disks) && hw.disks.length > 0) {
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Physical Disks' : 'دیسک‌های فیزیکی'}</h4>` +
            renderTable(
              [isEn ? 'Model' : 'مدل', isEn ? 'Size' : 'ظرفیت', isEn ? 'Media / Bus' : 'نوع / رابط', isEn ? 'Serial' : 'سریال', isEn ? 'Health' : 'سلامت'],
              hw.disks.map((d: any) => [
                fmt(d.model),
                fmtNum(d.sizeGb, 'GB'),
                `${fmt(d.mediaType)} / ${fmt(d.busType)}`,
                fmt(d.serialNumber),
                fmt(d.healthStatus),
              ]),
              [0, 1, 2, 3]
            )
        );
      }
      if (Array.isArray(hw.gpus) && hw.gpus.length > 0) {
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Graphics Adapters (GPU)' : 'کارت‌های گرافیک'}</h4>` +
            renderTable(
              [isEn ? 'Name' : 'نام', isEn ? 'Driver Version' : 'نسخه درایور', isEn ? 'Resolution' : 'رزولوشن', isEn ? 'VRAM' : 'حافظه گرافیکی'],
              hw.gpus.map((g: any) => [fmt(g.name), fmt(g.driverVersion), fmt(g.resolution), fmtNum(g.vramMb ?? g.vramTotalMb, 'MB', 0)]),
              [0, 1, 2, 3]
            )
        );
      }
      if (Array.isArray(hw.connectedDevices) && hw.connectedDevices.length > 0) {
        const per = capRows<any>(hw.connectedDevices, smallCap, isEn);
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Peripherals & PnP Devices' : 'تجهیزات جانبی و PnP'}</h4>` +
            renderTable(
              [isEn ? 'Device Name' : 'نام دستگاه', isEn ? 'Category' : 'دسته‌بندی', isEn ? 'Manufacturer' : 'سازنده', isEn ? 'Status' : 'وضعیت'],
              per.items.map((c: any) => [fmt(c.name), fmt(c.category), fmt(c.manufacturer), fmt(c.status)]),
              [0, 1],
              per.note
            )
        );
      }
      return parts.join('');
    }

    case 'hardware_domain': {
      const b = s.batteryData;
      if (!b) return emptyStateHtml(isEn, s.batteryError, !s.batteryError);
      if (!b.hasBattery || !Array.isArray(b.batteries) || b.batteries.length === 0) {
        return `<div class="notice notice-muted">${
          isEn
            ? `No battery detected on ${esc(b.hostname || s.targetIp)} (desktop workstation or VM).`
            : `هیچ باتری روی ${esc(b.hostname || s.targetIp)} شناسایی نشد (احتمالاً سیستم رومیزی یا ماشین مجازی است).`
        }</div>`;
      }
      return renderTable(
        [isEn ? 'Battery' : 'باتری', isEn ? 'Manufacturer' : 'سازنده', isEn ? 'Health %' : 'سلامت', isEn ? 'Design (mWh)' : 'ظرفیت کارخانه', isEn ? 'Full Charge (mWh)' : 'ظرفیت فعلی', isEn ? 'Cycles' : 'تعداد شارژ', isEn ? 'Condition' : 'وضعیت'],
        b.batteries.map((bat: any) => [
          fmt(bat.name),
          fmt(bat.manufacturer),
          fmtNum(bat.healthPercent, '%'),
          fmtNum(bat.designCapacityMwh, 'mWh', 0),
          fmtNum(bat.fullChargeCapacityMwh, 'mWh', 0),
          fmt(bat.cycleCount),
          fmt(bat.condition),
        ]),
        [0, 2, 3, 4, 5]
      );
    }

    case 'network': {
      const n = s.networkData;
      if (!n) return emptyStateHtml(isEn, s.networkError, !s.networkError);
      const parts: string[] = [];
      parts.push(
        kvGrid([
          { label: isEn ? 'WinINet Proxy' : 'پروکسی مرورگر (WinINet)', valueHtml: n.proxy?.enabled ? esc(n.proxy.server || 'Enabled') : isEn ? 'Direct (Disabled)' : 'مستقیم (غیرفعال)', ltr: true },
          { label: isEn ? 'WinHTTP Proxy' : 'پروکسی سیستم (WinHTTP)', valueHtml: n.proxy?.winhttpDirect === false ? esc(n.proxy.winhttpServer || 'Configured') : isEn ? 'Direct' : 'مستقیم', ltr: true },
          { label: isEn ? 'Hosts Entries' : 'تعداد ورودی hosts', valueHtml: fmt(n.hostsEntries?.length ?? 0) },
          { label: isEn ? 'VPN Profiles / ARP Entries' : 'پروفایل VPN / جدول ARP', valueHtml: `${fmt(n.vpnConnections?.length ?? 0)} / ${fmt(n.arpSummaryCount ?? 0)}` },
        ])
      );
      if (Array.isArray(n.adapters) && n.adapters.length > 0) {
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Network Adapters' : 'کارت‌های شبکه'}</h4>` +
            renderTable(
              [isEn ? 'Adapter' : 'نام آداپتور', isEn ? 'Status' : 'وضعیت', isEn ? 'IPv4' : 'آدرس IPv4', isEn ? 'Gateway' : 'گیت‌وی', isEn ? 'DNS Servers' : 'سرورهای DNS', isEn ? 'MAC / Speed' : 'MAC / سرعت'],
              n.adapters.map((a: any) => [
                `${fmt(a.name)}<br/><small>${fmt(a.description)}</small>`,
                fmt(a.status),
                fmt((a.ipv4Addresses || []).join(', ')),
                fmt((a.defaultGateways || []).join(', ')),
                fmt((a.dnsServers || []).join(', ')),
                `${fmt(a.macAddress)} (${fmt(a.linkSpeed)})`,
              ]),
              [0, 2, 3, 4, 5]
            )
        );
      }
      if (Array.isArray(n.routes) && n.routes.length > 0) {
        const r = capRows<any>(n.routes, smallCap, isEn);
        parts.push(
          `<h4 class="sub-h">${isEn ? 'IPv4 Routing Table' : 'جدول مسیریابی IPv4'}</h4>` +
            renderTable(
              [isEn ? 'Destination' : 'مقصد', isEn ? 'Gateway' : 'گیت‌وی', isEn ? 'Interface' : 'اینترفیس', isEn ? 'Metric' : 'متریک', isEn ? 'Persistent' : 'ماندگار'],
              r.items.map((rt: any) => [
                `${fmt(rt.destination)}/${fmt(rt.prefixLength)}`,
                fmt(rt.gateway),
                fmt(rt.interfaceName),
                fmt(rt.metric),
                fmtBool(rt.persistent, isEn),
              ]),
              [0, 1, 2, 3],
              r.note
            )
        );
      }
      if (Array.isArray(n.vpnConnections) && n.vpnConnections.length > 0) {
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Configured VPN Connections' : 'اتصالات VPN تعریف‌شده'}</h4>` +
            renderTable(
              [isEn ? 'Name' : 'نام', isEn ? 'Server' : 'سرور', isEn ? 'Tunnel Type' : 'نوع تونل', isEn ? 'Status' : 'وضعیت'],
              n.vpnConnections.map((v: any) => [fmt(v.name), fmt(v.serverAddress), fmt(v.tunnelType), fmt(v.connectionStatus)]),
              [0, 1, 2]
            )
        );
      }
      return parts.join('');
    }

    case 'switch_port': {
      const sp = s.switchPortData;
      if (!sp) return emptyStateHtml(isEn, s.switchPortError, !s.switchPortError);
      const t = sp.tracker;
      const edge = t?.finalEdgePort;
      const kvs = kvGrid([
        { label: isEn ? 'Resolved IP / MAC' : 'IP و MAC شناسایی‌شده', valueHtml: `${fmt(t?.resolvedIp || sp.targetIp)} · ${fmt(t?.resolvedMac)}`, ltr: true },
        { label: isEn ? 'NIC Vendor' : 'سازنده کارت شبکه', valueHtml: fmt(t?.vendor?.vendor), ltr: true },
        { label: isEn ? 'Final Edge Switch' : 'سوئیچ دسترسی نهایی', valueHtml: fmt(edge?.switchName || t?.edgeSummary?.finalSwitchName), ltr: true },
        { label: isEn ? 'Physical Port / VLAN' : 'پورت فیزیکی / VLAN', valueHtml: `${fmt(edge?.port || t?.edgeSummary?.finalPort)} · VLAN ${fmt(edge?.vlan || t?.edgeSummary?.vlan)}`, ltr: true },
        { label: isEn ? 'Confidence' : 'درجه اطمینان', valueHtml: fmt(t?.edgeSummary?.confidence) },
        { label: isEn ? 'Explanation' : 'تحلیل مسیر', valueHtml: esc(isEn ? t?.edgeSummary?.explanationEn : t?.edgeSummary?.explanationFa) },
      ]);
      const camTable =
        t?.camEntries && t.camEntries.length > 0
          ? `<h4 class="sub-h">${isEn ? 'Switch CAM Table Sightings' : 'مشاهدات در جدول MAC سوئیچ‌ها'}</h4>` +
            renderTable(
              [isEn ? 'Switch' : 'سوئیچ', isEn ? 'Port' : 'پورت', isEn ? 'VLAN' : 'VLAN', isEn ? 'Role / Uplink?' : 'نقش / آپ‌لینک', isEn ? 'Peer Device' : 'دستگاه همسایه'],
              t.camEntries.map((c) => [
                `${fmt(c.switchName)} (${fmt(c.switchIp)})`,
                fmt(c.port),
                fmt(c.vlan),
                c.isFinalEdgePort ? (isEn ? 'Final Edge Port' : 'پورت نهایی کاربر') : c.isUplink ? (isEn ? 'Uplink' : 'آپ‌لینک') : fmt(c.switchRole),
                c.peerDeviceName ? `${fmt(c.peerDeviceName)} ${c.peerPort ? `(${esc(c.peerPort)})` : ''}` : '—',
              ]),
              [0, 1, 2, 4]
            )
          : '';
      return kvs + camTable;
    }

    case 'printers': {
      const pr = s.printerData;
      if (!pr) return emptyStateHtml(isEn, s.printerError, !s.printerError);
      const kvs = kvGrid([
        { label: isEn ? 'Spooler Service' : 'سرویس Print Spooler', valueHtml: `${fmt(pr.spooler?.status)} (${fmt(pr.spooler?.startType)})`, ltr: true },
        { label: isEn ? 'Installed Printers' : 'پرینترهای نصب‌شده', valueHtml: fmt(pr.printers?.length ?? 0) },
        { label: isEn ? 'Active Print Jobs' : 'کارهای در صف چاپ', valueHtml: fmt(pr.jobs?.length ?? 0) },
      ]);
      const prTable =
        Array.isArray(pr.printers) && pr.printers.length > 0
          ? renderTable(
              [isEn ? 'Printer Name' : 'نام پرینتر', isEn ? 'Default' : 'پیش‌فرض', isEn ? 'Driver' : 'درایور', isEn ? 'Port' : 'پورت', isEn ? 'Status / Jobs' : 'وضعیت / صف'],
              pr.printers.map((p: any) => [
                fmt(p.name),
                fmtBool(p.isDefault, isEn),
                fmt(p.driverName),
                fmt(p.portName),
                `${fmt(p.status)} (${fmt(p.jobCount ?? 0)})`,
              ]),
              [0, 2, 3]
            )
          : emptyStateHtml(isEn, null, false);
      return kvs + prTable;
    }

    case 'security_av': {
      const sa = s.securityAvData;
      if (!sa) return emptyStateHtml(isEn, s.securityAvError, !s.securityAvError);
      const parts: string[] = [];
      parts.push(
        kvGrid([
          { label: isEn ? 'Firewall Engine' : 'موتور فایروال', valueHtml: fmt(sa.firewall?.engine), ltr: true },
          { label: isEn ? 'Firewall Rules (Enabled / Total)' : 'قوانین فایروال (فعال / کل)', valueHtml: `${fmt(sa.firewall?.enabledRules ?? 0)} / ${fmt(sa.firewall?.totalRules ?? 0)}` },
          { label: isEn ? 'Active AV Protection' : 'محافظت فعال آنتی‌ویروس', valueHtml: fmtBool(sa.antivirus?.anyActiveProtection, isEn) },
          { label: isEn ? 'Unprotected Warning' : 'هشدار عدم محافظت', valueHtml: fmtBool(sa.antivirus?.unprotectedWarning, isEn) },
        ])
      );
      if (Array.isArray(sa.antivirus?.products) && sa.antivirus.products.length > 0) {
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Installed Antivirus / EDR Products' : 'محصولات آنتی‌ویروس و EDR'}</h4>` +
            renderTable(
              [isEn ? 'Product' : 'نام محصول', isEn ? 'Vendor' : 'سازنده', isEn ? 'Enabled' : 'فعال', isEn ? 'Service Running' : 'اجرای سرویس', isEn ? 'Definitions Updated' : 'آپدیت امضا', isEn ? 'Status' : 'وضعیت'],
              sa.antivirus.products.map((p: any) => [
                fmt(p.productName),
                fmt(p.vendor),
                fmtBool(p.enabled, isEn),
                fmtBool(p.serviceRunning, isEn),
                fmtBool(p.definitionsUpToDate, isEn),
                fmt(p.statusText),
              ]),
              [0, 1]
            )
        );
      }
      if (Array.isArray(sa.firewall?.profiles) && sa.firewall.profiles.length > 0) {
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Firewall Profiles' : 'پروفایل‌های فایروال'}</h4>` +
            renderTable(
              [isEn ? 'Profile' : 'پروفایل', isEn ? 'Enabled' : 'فعال', isEn ? 'Inbound' : 'ورودی', isEn ? 'Outbound' : 'خروجی'],
              sa.firewall.profiles.map((pf: any) => [
                fmt(pf.name || pf.profile),
                fmtBool(pf.enabled, isEn),
                fmt(pf.defaultInboundAction),
                fmt(pf.defaultOutboundAction),
              ]),
              [0, 2, 3]
            )
        );
      }
      return parts.join('');
    }

    case 'certificates': {
      const cd = s.certificatesData;
      if (!cd) return emptyStateHtml(isEn, s.certificatesError, !s.certificatesError);
      const sm = cd.summary;
      const kvs = kvGrid([
        { label: isEn ? 'Total Certificates' : 'کل گواهی‌نامه‌ها', valueHtml: `${fmt(sm.total)} (${sm.machineCount} Machine · ${sm.userCount} User)` },
        { label: isEn ? 'Expired / Critical <= 14d' : 'منقضی‌شده / بحرانی <= ۱۴ روز', valueHtml: `${fmt(sm.expired)} / ${fmt(sm.critical)}` },
        { label: isEn ? 'Expiring <= 60d / Healthy' : 'هشدار <= ۶۰ روز / سالم', valueHtml: `${fmt(sm.warning)} / ${fmt(sm.healthy)}` },
        { label: isEn ? 'With Private Key / Root CAs' : 'دارای کلید خصوصی / Root CA', valueHtml: `${fmt(sm.withPrivateKey)} / ${fmt(sm.caRoots)}` },
      ]);
      const certs = capRows(cd.certificates, rowCap, isEn);
      return (
        kvs +
        (certs.items.length > 0
          ? renderTable(
              [
                isEn ? 'Subject CN' : 'نام گواهی (Subject)',
                isEn ? 'Scope / Store' : 'دامنه / مخزن',
                isEn ? 'Purpose' : 'کاربرد گواهی',
                isEn ? 'Days Left' : 'روز باقی‌مانده',
                isEn ? 'Expires' : 'تاریخ انقضا',
                isEn ? 'Issuer' : 'صادرکننده',
              ],
              certs.items.map((c) => [
                fmt(c.subjectCn || c.friendlyName || c.thumbprint),
                `${fmt(c.scope)}\\${fmt(c.storeName)}`,
                esc(isEn ? c.purposeTitleEn : c.purposeTitleFa),
                c.daysRemaining < 0
                  ? isEn
                    ? `Expired ${Math.abs(c.daysRemaining)}d ago`
                    : `${Math.abs(c.daysRemaining)} روز گذشته`
                  : isEn
                  ? `${c.daysRemaining}d left`
                  : `${c.daysRemaining} روز`,
                fmt(c.notAfterIso ? c.notAfterIso.slice(0, 10) : ''),
                fmt(c.issuerCn || c.issuer),
              ]),
              [0, 1, 4, 5],
              certs.note
            )
          : emptyStateHtml(isEn, null, false))
      );
    }

    case 'credentials': {
      const cr = s.credentialsData;
      if (!cr) return emptyStateHtml(isEn, s.credentialsError, !s.credentialsError);
      const kvs = kvGrid([
        { label: isEn ? 'Session State / Account Source' : 'وضعیت نشست / منشأ حساب', valueHtml: `${fmt(cr.sessionState)} · ${fmt(cr.accountSource)}`, ltr: true },
        { label: isEn ? 'Stored Entries / Stale' : 'کل ورودی‌ها / قدیمی', valueHtml: `${fmt(cr.totalCount)} / ${fmt(cr.staleCount)}` },
        { label: isEn ? 'Kerberos Tickets / SMB Mappings' : 'تیکت‌های Kerberos / SMB', valueHtml: `${fmt(cr.kerberosTicketCount)} / ${fmt(cr.smbConnections?.length ?? 0)}` },
        { label: isEn ? 'Security Mode' : 'سیاست امنیتی', valueHtml: isEn ? 'Zero-Password Metadata Audit Only' : 'ممیزی فراداده بدون نمایش هیچ رمز عبوری' },
      ]);
      const ent = capRows(cr.entries, rowCap, isEn);
      return (
        kvs +
        (ent.items.length > 0
          ? renderTable(
              [isEn ? 'Target Name' : 'نام هدف (Target)', isEn ? 'Username' : 'نام کاربری', isEn ? 'Category' : 'دسته', isEn ? 'Persistence' : 'نوع ماندگاری', isEn ? 'Stale?' : 'قدیمی؟'],
              ent.items.map((e) => [
                fmt(e.targetName),
                fmt(e.userName),
                fmt(e.category),
                fmt(e.persistLabel),
                fmtBool(e.isStale, isEn),
              ]),
              [0, 1, 2, 3],
              ent.note
            )
          : '')
      );
    }

    case 'browser_manage': {
      const bm = s.browserManageData;
      if (!bm) return emptyStateHtml(isEn, s.browserManageError, !s.browserManageError);
      const parts: string[] = [];
      parts.push(
        kvGrid([
          { label: isEn ? 'Default Browser' : 'مرورگر پیش‌فرض', valueHtml: fmt(bm.defaultBrowserRaw), ltr: true },
          { label: isEn ? 'Installed Browsers / Profiles' : 'مرورگرها / پروفایل‌ها', valueHtml: `${fmt(bm.browsers.filter((b) => b.installed).length)} / ${fmt(bm.profiles.length)}` },
          { label: isEn ? 'Detected Extensions' : 'تعداد افزونه‌ها', valueHtml: fmt(bm.extensions.length) },
          { label: isEn ? 'WinINet Proxy' : 'پروکسی کاربر', valueHtml: bm.proxy?.winInet?.enabled ? esc(bm.proxy.winInet.server || 'Enabled') : isEn ? 'Direct' : 'مستقیم', ltr: true },
        ])
      );
      if (bm.browsers.length > 0) {
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Installed Browsers' : 'مرورگرهای نصب‌شده'}</h4>` +
            renderTable(
              [isEn ? 'Browser' : 'مرورگر', isEn ? 'Installed' : 'نصب‌شده', isEn ? 'Version' : 'نسخه', isEn ? 'Default' : 'پیش‌فرض', isEn ? 'Active Processes / RAM' : 'پروسس / مصرف رم'],
              bm.browsers.map((b) => [
                fmt(b.browserLabel),
                fmtBool(b.installed, isEn),
                fmt(b.version),
                fmtBool(b.isDefaultBrowser, isEn),
                `${fmt(b.processCount)} · ${fmtNum(b.totalMemoryMb, 'MB')}`,
              ]),
              [0, 2, 4]
            )
        );
      }
      if (bm.extensions.length > 0) {
        const ex = capRows(bm.extensions, rowCap, isEn);
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Browser Extensions' : 'افزونه‌های مرورگر'}</h4>` +
            renderTable(
              [isEn ? 'Browser' : 'مرورگر', isEn ? 'Profile' : 'پروفایل', isEn ? 'Extension Name' : 'نام افزونه', isEn ? 'Version' : 'نسخه', isEn ? 'Enabled' : 'فعال'],
              ex.items.map((e) => [fmt(e.browserLabel), fmt(`${e.osUser} / ${e.profileName}`), fmt(e.name), fmt(e.version), fmtBool(e.enabled, isEn)]),
              [0, 1, 2, 3],
              ex.note
            )
        );
      }
      return parts.join('');
    }

    case 'browser_history': {
      const bh = s.browserHistoryData;
      if (!bh) return emptyStateHtml(isEn, s.browserHistoryError, !s.browserHistoryError);
      const parts: string[] = [];
      parts.push(
        kvGrid([
          { label: isEn ? 'Timeframe' : 'بازه زمانی', valueHtml: fmtNum(bh.hoursBack, isEn ? 'hours' : 'ساعت', 0) },
          { label: isEn ? 'Total Entries' : 'کل بازدیدها', valueHtml: fmt(bh.totalEntries) },
          { label: isEn ? 'Unique Domains' : 'دامنه‌های یکتا', valueHtml: fmt(bh.uniqueDomains) },
          { label: isEn ? 'Profiles Scanned' : 'پروفایل‌های اسکن‌شده', valueHtml: fmt(bh.profilesScanned) },
        ])
      );
      if (bh.topDomains.length > 0) {
        const td = capRows(bh.topDomains, 25, isEn);
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Top Visited Domains' : 'دامنه‌های پربازدید'}</h4>` +
            renderTable(
              [isEn ? 'Domain' : 'دامنه', isEn ? 'Visits' : 'تعداد بازدید', isEn ? 'Last Visit' : 'آخرین بازدید'],
              td.items.map((d) => [fmt(d.domain), fmt(d.visits), fmt(d.lastVisitedAt)]),
              [0, 1, 2],
              td.note
            )
        );
      }
      if (bh.entries.length > 0) {
        const en = capRows(bh.entries, rowCap, isEn);
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Browser History Entries' : 'سوابق تاریخچه وب'}</h4>` +
            renderTable(
              [isEn ? 'Time' : 'زمان', isEn ? 'Browser / User' : 'مرورگر / کاربر', isEn ? 'Title' : 'عنوان صفحه', isEn ? 'URL' : 'آدرس URL'],
              en.items.map((e) => [fmt(e.visitedAt), `${fmt(e.browserLabel)} · ${fmt(e.osUser)}`, fmt(e.title), fmt(e.url)]),
              [0, 1, 3],
              en.note
            )
        );
      }
      return parts.join('');
    }

    case 'programs': {
      const pg = s.programsData;
      if (!pg) return emptyStateHtml(isEn, s.programsError, !s.programsError);
      const kvs = kvGrid([
        { label: isEn ? 'Total Installed Programs' : 'تعداد کل برنامه‌ها', valueHtml: fmt(pg.totalCount ?? pg.programs?.length ?? 0) },
        { label: isEn ? 'Machine / User Scope' : 'سیستمی / کاربری', valueHtml: `${fmt(pg.machineCount ?? 0)} / ${fmt(pg.userCount ?? 0)}` },
        { label: isEn ? 'Estimated Disk Footprint' : 'فضای اشغال‌شده تقریبی', valueHtml: fmtNum(pg.totalSizeMb, 'MB') },
      ]);
      const rows = capRows<any>(pg.programs, rowCap, isEn);
      return (
        kvs +
        (rows.items.length > 0
          ? renderTable(
              [isEn ? 'Program Name' : 'نام برنامه', isEn ? 'Version' : 'نسخه', isEn ? 'Publisher' : 'ناشر', isEn ? 'Install Date' : 'تاریخ نصب', isEn ? 'Scope' : 'محدوده', isEn ? 'Size (MB)' : 'حجم (MB)'],
              rows.items.map((p: any) => [
                fmt(p.name),
                fmt(p.version),
                fmt(p.publisher),
                fmt(p.installDate),
                fmt(p.scope),
                fmtNum(p.sizeMb, 'MB'),
              ]),
              [0, 1, 2, 3, 5],
              rows.note
            )
          : emptyStateHtml(isEn, null, false))
      );
    }

    case 'services_startup': {
      if (!s.servicesStartupData && !s.msconfigEnvData) {
        return emptyStateHtml(isEn, [s.servicesStartupError, s.msconfigEnvError].filter(Boolean).join(' | '), true);
      }
      const parts: string[] = [];
      if (s.servicesStartupData) {
        const ss = s.servicesStartupData;
        parts.push(
          kvGrid([
            { label: isEn ? 'Total Services' : 'کل سرویس‌ها', valueHtml: fmt(ss.summary?.totalServices ?? ss.services?.length ?? 0) },
            { label: isEn ? 'Running / Stopped' : 'در حال اجرا / متوقف', valueHtml: `${fmt(ss.summary?.runningServices ?? 0)} / ${fmt(ss.summary?.stoppedServices ?? 0)}` },
            { label: isEn ? 'Automatic / Disabled' : 'خودکار / غیرفعال', valueHtml: `${fmt(ss.summary?.automaticServices ?? 0)} / ${fmt(ss.summary?.disabledServices ?? 0)}` },
            { label: isEn ? 'Startup Items (Enabled/Total)' : 'آیتم استارت‌آپ (فعال/کل)', valueHtml: `${fmt(ss.summary?.enabledStartupItems ?? 0)} / ${fmt(ss.summary?.totalStartupItems ?? 0)}` },
          ])
        );
        if (Array.isArray(ss.startupItems) && ss.startupItems.length > 0) {
          const st = capRows<any>(ss.startupItems, smallCap, isEn);
          parts.push(
            `<h4 class="sub-h">${isEn ? 'Startup Items' : 'برنامه‌های استارت‌آپ'}</h4>` +
              renderTable(
                [isEn ? 'Name' : 'نام', isEn ? 'Scope / Source' : 'محدوده / منبع', isEn ? 'Enabled' : 'فعال', isEn ? 'Command' : 'دستور اجرا'],
                st.items.map((item: any) => [fmt(item.name), `${fmt(item.scope)} · ${fmt(item.locationLabel || item.sourceType)}`, fmtBool(item.enabled, isEn), fmt(item.command)]),
                [0, 1, 3],
                st.note
              )
          );
        }
        if (Array.isArray(ss.services) && ss.services.length > 0) {
          const sv = capRows<any>(ss.services, rowCap, isEn);
          parts.push(
            `<h4 class="sub-h">${isEn ? 'System Services' : 'سرویس‌های سیستم'}</h4>` +
              renderTable(
                [isEn ? 'Service Name' : 'نام سرویس', isEn ? 'Display Name' : 'نام نمایشی', isEn ? 'Status' : 'وضعیت', isEn ? 'Startup Type' : 'نوع شروع', isEn ? 'PID' : 'PID'],
                sv.items.map((svc: any) => [fmt(svc.name), fmt(svc.displayName), fmt(svc.status), fmt(svc.startType), fmt(svc.pid)]),
                [0, 1, 2, 3, 4],
                sv.note
              )
          );
        }
      }
      if (s.msconfigEnvData) {
        const mc = s.msconfigEnvData;
        parts.push(
          `<h4 class="sub-h">${isEn ? 'MSConfig Boot & Environment Summary' : 'خلاصه تنظیمات بوت MSConfig و متغیرهای محیطی'}</h4>` +
            kvGrid([
              { label: isEn ? 'Boot Timeout / SafeBoot' : 'تایم‌اوت بوت / SafeBoot', valueHtml: `${fmtNum(mc.msconfig?.bootTimeoutSeconds, 's', 0)} · ${fmt(mc.msconfig?.safeBootMode)}`, ltr: true },
              { label: isEn ? 'System / User Env Vars' : 'متغیرهای محیطی سیستم/کاربر', valueHtml: `${fmt(mc.summary?.systemEnvCount ?? 0)} / ${fmt(mc.summary?.userEnvCount ?? 0)}` },
              { label: isEn ? 'Boot Entries' : 'ورودی‌های بوت', valueHtml: fmt(mc.summary?.bootEntriesCount ?? 0) },
            ])
        );
      }
      return parts.join('');
    }

    case 'region_fonts': {
      const rf = s.regionFontsData;
      if (!rf) return emptyStateHtml(isEn, s.regionFontsError, !s.regionFontsError);
      const parts: string[] = [];
      parts.push(
        kvGrid([
          { label: isEn ? 'Local Date & Time' : 'ساعت و تاریخ سیستم', valueHtml: `${fmt(rf.clock?.localDate)} ${fmt(rf.clock?.localTime, '')} (${fmt(rf.clock?.dayOfWeek)})`, ltr: true },
          { label: isEn ? 'Timezone & NTP' : 'منطقه زمانی و NTP', valueHtml: `${fmt(rf.clock?.timezoneId)} · NTP: ${rf.clock?.ntpEnabled ? esc(rf.clock.ntpServer || 'Enabled') : 'Disabled'}`, ltr: true },
          { label: isEn ? 'System Locale / Culture' : 'زبان سیستم / Culture', valueHtml: `${fmt(rf.region?.systemLocale)} · ${fmt(rf.region?.currentCulture)}`, ltr: true },
          { label: isEn ? 'Fonts (Total / System / User)' : 'فونت‌ها (کل / سیستم / کاربر)', valueHtml: `${fmt(rf.summary?.totalFonts ?? 0)} (${fmt(rf.summary?.systemFonts ?? 0)} / ${fmt(rf.summary?.userFonts ?? 0)})` },
        ])
      );
      if (Array.isArray(rf.userLanguages) && rf.userLanguages.length > 0) {
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Configured Input Languages' : 'زبان‌های پیکربندی‌شده کاربر'}</h4>` +
            renderTable(
              [isEn ? 'Tag' : 'کد زبان', isEn ? 'English Name' : 'نام انگلیسی', isEn ? 'Native Name' : 'نام بومی', isEn ? 'Source' : 'منبع'],
              rf.userLanguages.map((lg: any) => [fmt(lg.languageTag), fmt(lg.englishName), fmt(lg.nativeName), fmt(lg.source)]),
              [0, 1]
            )
        );
      }
      if (Array.isArray(rf.fonts) && rf.fonts.length > 0) {
        const fn = capRows<any>(rf.fonts, smallCap, isEn);
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Installed Fonts' : 'فونت‌های نصب‌شده'}</h4>` +
            renderTable(
              [isEn ? 'Font Name' : 'نام فونت', isEn ? 'File' : 'نام فایل', isEn ? 'Format' : 'فرمت', isEn ? 'Scope' : 'محدوده'],
              fn.items.map((f: any) => [fmt(f.displayName), fmt(f.fileName), fmt(f.format), fmt(f.scope)]),
              [0, 1, 2],
              fn.note
            )
        );
      }
      return parts.join('');
    }

    case 'updates': {
      if (!s.sysInfoData && !s.updateStatusData) {
        return emptyStateHtml(isEn, [s.sysInfoError, s.updateStatusError].filter(Boolean).join(' | '), true);
      }
      const parts: string[] = [];
      if (s.sysInfoData) {
        const si = s.sysInfoData;
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Detailed System & BIOS Identity' : 'مشخصات دقیق سیستم و BIOS'}</h4>` +
            kvGrid([
              { label: isEn ? 'OS Version & Build' : 'نسخه و بیلد سیستم‌عامل', valueHtml: `${fmt(si.osName)} ${fmt(si.osDisplayVersion, '')} (Build ${fmt(si.osBuild)})`, ltr: true },
              { label: isEn ? 'Install Date / Last Boot' : 'تاریخ نصب / آخرین بوت', valueHtml: `${fmt(si.installDate)} · ${fmt(si.lastBootTime)}`, ltr: true },
              { label: isEn ? 'Manufacturer / Model / Serial' : 'مدل / سریال', valueHtml: `${fmt(si.manufacturer)} ${fmt(si.model, '')} · ${fmt(si.serialNumber)}`, ltr: true },
              { label: isEn ? 'BIOS Version' : 'نسخه BIOS', valueHtml: fmt(si.biosVersion), ltr: true },
            ])
        );
      }
      if (s.updateStatusData) {
        const us = s.updateStatusData;
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Windows Update & WSUS Policy' : 'وضعیت آپدیت ویندوز و سرور WSUS'}</h4>` +
            kvGrid([
              { label: isEn ? 'Update Source / WSUS Server' : 'منبع آپدیت / سرور WSUS', valueHtml: us.wsusPolicy?.useWuServer ? `WSUS: ${fmt(us.wsusPolicy.wuServer)}` : fmt(us.sourceScanned), ltr: true },
              { label: isEn ? 'Pending Reboot Required' : 'نیاز به ری‌استارت دارد؟', valueHtml: fmtBool(us.pendingReboot?.required, isEn) },
              { label: isEn ? 'Last Check / Last Install' : 'آخرین بررسی / آخرین نصب', valueHtml: `${fmt(us.lastCheckTime)} · ${fmt(us.lastInstallTime)}`, ltr: true },
              { label: isEn ? 'Pending Updates Count' : 'تعداد آپدیت‌های در انتظار', valueHtml: fmt(us.pendingUpdates?.length ?? 0) },
            ])
        );
        if (Array.isArray(us.pendingUpdates) && us.pendingUpdates.length > 0) {
          parts.push(
            renderTable(
              [isEn ? 'Update Title' : 'عنوان آپدیت', isEn ? 'KB IDs' : 'شماره KB', isEn ? 'Severity' : 'شدت', isEn ? 'Size' : 'حجم', isEn ? 'Reboot Required' : 'نیاز به ری‌استارت'],
              us.pendingUpdates.map((u: any) => [
                fmt(u.title),
                fmt((u.kbIds || []).join(', ')),
                fmt(u.severity),
                fmtNum(u.sizeMb, 'MB'),
                fmtBool(u.rebootRequired, isEn),
              ]),
              [0, 1, 3]
            )
          );
        }
      }
      if (Array.isArray(s.sysInfoData?.hotfixes) && s.sysInfoData.hotfixes.length > 0) {
        const hf = capRows<any>(s.sysInfoData.hotfixes, smallCap, isEn);
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Installed HotFixes (KBs)' : 'بسته‌های امنیتی و آپدیت‌های نصب‌شده'}</h4>` +
            renderTable(
              [isEn ? 'HotFix ID' : 'شناسه KB', isEn ? 'Description' : 'توضیحات', isEn ? 'Installed On' : 'تاریخ نصب', isEn ? 'Installed By' : 'نصب‌کننده'],
              hf.items.map((k: any) => [fmt(k.hotfixId), fmt(k.description), fmt(k.installedOn), fmt(k.installedBy)]),
              [0, 2, 3],
              hf.note
            )
        );
      }
      return parts.join('');
    }

    case 'diagnostics': {
      const dg = s.diagnosticsData;
      const rel = s.reliabilityData;
      if (!dg && !rel) {
        return emptyStateHtml(
          isEn,
          [s.diagnosticsError, s.reliabilityError].filter(Boolean).join(' | '),
          !s.diagnosticsError && !s.reliabilityError
        );
      }
      const blocks: string[] = [];
      if (dg) {
        const kvs = kvGrid([
          { label: isEn ? 'Overall Health Status' : 'وضعیت کلی عیب‌یابی', valueHtml: fmt(dg.summary?.overallStatus), ltr: true },
          { label: isEn ? 'Checks Executed' : 'تعداد تست‌های اجراشده', valueHtml: fmt(dg.summary?.totalChecked ?? dg.checks?.length ?? 0) },
          { label: isEn ? 'Passed / Warnings / Failures' : 'سالم / هشدار / خطا', valueHtml: `${fmt(dg.summary?.passed ?? 0)} / ${fmt(dg.summary?.warnings ?? 0)} / ${fmt(dg.summary?.failures ?? 0)}` },
          { label: isEn ? 'Execution Duration' : 'مدت زمان اجرا', valueHtml: fmtNum(dg.totalDurationMs, 'ms', 0) },
        ]);
        const checksTable =
          Array.isArray(dg.checks) && dg.checks.length > 0
            ? renderTable(
                [isEn ? 'Check' : 'نام تست', isEn ? 'Status' : 'وضعیت', isEn ? 'Summary' : 'نتیجه خلاصه', isEn ? 'Recommendation' : 'توصیه فنی'],
                dg.checks.map((c: any) => [
                  fmt(isEn ? c.titleEn : c.titleFa || c.titleEn),
                  `<span class="badge ${
                    c.status === 'pass'
                      ? 'badge-ok'
                      : c.status === 'warn'
                      ? 'badge-warn'
                      : c.status === 'fail'
                      ? 'badge-err'
                      : 'badge-muted'
                  }">${fmt(isEn ? c.statusLabelEn : c.statusLabelFa || c.status)}</span>`,
                  fmt(isEn ? c.summaryEn : c.summaryFa || c.summaryEn),
                  fmt(isEn ? c.recommendationEn : c.recommendationFa || c.recommendationEn),
                ]),
                []
              )
            : '';
        blocks.push(kvs + checksTable);
      }
      if (rel) {
        const idxText =
          rel.racMetricsAvailable && rel.currentStabilityIndex !== null
            ? `${rel.currentStabilityIndex.toFixed(1)} / 10`
            : rel.osFamily === 'linux'
            ? isEn
              ? 'Linux Journal Mode'
              : 'حالت ژورنال لینوکس'
            : isEn
            ? 'RAC Inactive (Event Logs)'
            : 'RAC غیرفعال (لاگ واقعی)';
        blocks.push(
          `<h4 class="sub-h">${isEn ? `System Reliability Monitor (${rel.periodDays}d)` : `پایش قابلیت اطمینان سیستم (${rel.periodDays} روز)`}</h4>` +
            kvGrid([
              { label: isEn ? 'Stability Index' : 'شاخص پایداری', valueHtml: fmt(idxText), ltr: rel.racMetricsAvailable },
              { label: isEn ? 'Total Events / Unique Codes' : 'کل رویدادها / کد مجزا', valueHtml: `${fmt(rel.summaryCounts.totalEvents)} / ${fmt(rel.summaryCounts.uniqueErrorCodes)}` },
              { label: isEn ? 'App Crash / Hang' : 'کرش / هنگ برنامه', valueHtml: `${fmt(rel.summaryCounts.appCrashes)} / ${fmt(rel.summaryCounts.appHangs)}` },
              { label: isEn ? 'BSOD / Disk / Minidumps' : 'BSOD / دیسک / Minidump', valueHtml: `${fmt(rel.summaryCounts.osBsodPower)} / ${fmt(rel.summaryCounts.hardwareDisk)} / ${fmt(rel.crashDumps.minidumpCount)}` },
            ]) +
            (rel.groupedErrors.length > 0
              ? renderTable(
                  [
                    isEn ? 'Code' : 'کد خطا',
                    isEn ? 'Severity' : 'شدت',
                    isEn ? 'Count' : 'تکرار',
                    isEn ? 'Culprit App / Module' : 'برنامه / ماژول مسبب',
                    isEn ? 'Advisor Summary' : 'تحلیل فنی و راهنما',
                  ],
                  rel.groupedErrors.slice(0, detailMode === 'full' ? 40 : 15).map((g) => [
                    fmt(g.normalizedCode),
                    `<span class="badge ${
                      g.severity === 'critical'
                        ? 'badge-err'
                        : g.severity === 'error'
                        ? 'badge-warn'
                        : 'badge-muted'
                    }">${fmt(g.severity.toUpperCase())}</span>`,
                    fmt(g.count),
                    fmt([g.culpritApp, g.faultingModule].filter(Boolean).join(' · ') || '—'),
                    fmt(isEn ? `${g.advice?.titleEn} — ${g.advice?.meaningEn}` : `${g.advice?.titleFa} — ${g.advice?.meaningFa}`),
                  ]),
                  [0, 3]
                )
              : '')
        );
      }
      return blocks.join('');
    }

    case 'maintenance': {
      if (!s.gpoData && !s.domainUserData && !s.diskHealthData && !s.repairResult) {
        return emptyStateHtml(
          isEn,
          [s.gpoError, s.domainUserError, s.diskHealthError, s.repairError].filter(Boolean).join(' | '),
          true
        );
      }
      const parts: string[] = [];
      if (s.gpoData) {
        const g = s.gpoData;
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Group Policy (GPO) Status' : 'وضعیت گروپ پالیسی (GPO)'}</h4>` +
            kvGrid([
              { label: isEn ? 'Domain Joined' : 'عضویت در دامین', valueHtml: fmtBool(g.domainJoined, isEn) },
              { label: isEn ? 'Pending Reboot' : 'نیاز به ری‌استارت', valueHtml: fmtBool(g.pendingReboot, isEn) },
              { label: isEn ? 'Last GPO Refresh' : 'آخرین بروزرسانی GPO', valueHtml: fmt(g.lastGpoRefresh), ltr: true },
              { label: isEn ? 'Applied Computer / User GPOs' : 'تعداد GPO سیستم / کاربر', valueHtml: `${fmt(g.computerGpos?.length ?? 0)} / ${fmt(g.userGpos?.length ?? 0)}` },
            ]) +
            ((g.computerGpos?.length || 0) + (g.userGpos?.length || 0) > 0
              ? renderTable(
                  [isEn ? 'Scope' : 'سطح اعمال', isEn ? 'GPO Name' : 'نام پالیسی'],
                  [
                    ...(g.computerGpos || []).map((name: string) => [isEn ? 'Computer' : 'سیستم (Computer)', fmt(name)]),
                    ...(g.userGpos || []).map((name: string) => [isEn ? 'User' : 'کاربر (User)', fmt(name)]),
                  ],
                  [1]
                )
              : '')
        );
      }
      if (s.domainUserData) {
        const du = s.domainUserData;
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Active Directory Domain Account Inspection' : 'وضعیت حساب کاربری در اکتیو دایرکتوری'}</h4>` +
            kvGrid([
              { label: isEn ? 'Username / Full Name' : 'نام کاربری / نام کامل', valueHtml: `${fmt(du.username)} · ${fmt(du.fullName)}`, ltr: true },
              { label: isEn ? 'Account Active / Locked' : 'فعال / قفل‌شده', valueHtml: `${fmt(du.accountActive)} · Locked: ${du.accountLocked ? 'YES' : 'No'}`, ltr: true },
              { label: isEn ? 'Password Status / Expires' : 'وضعیت رمز / انقضا', valueHtml: `${fmt(du.passwordStatus)} · ${fmt(du.passwordExpires)}`, ltr: true },
              { label: isEn ? 'Last Logon / Department' : 'آخرین لاگین / واحد', valueHtml: `${fmt(du.lastLogon)} · ${fmt(du.department)}`, ltr: true },
            ])
        );
      }
      if (s.repairResult) {
        const rr = s.repairResult;
        parts.push(
          `<h4 class="sub-h">${isEn ? 'Last System Repair Execution' : 'آخرین عملیات تعمیر سیستم'}</h4>` +
            kvGrid([
              { label: isEn ? 'Mode' : 'حالت اجرا', valueHtml: fmt(rr.mode), ltr: true },
              { label: isEn ? 'Status' : 'وضعیت', valueHtml: fmt(rr.statusCode), ltr: true },
              { label: isEn ? 'Summary' : 'خلاصه نتیجه', valueHtml: fmt(isEn ? rr.summaryEn : rr.summaryFa || rr.summaryEn) },
            ])
        );
      }
      return parts.join('');
    }

    case 'events': {
      const ev = s.eventData;
      if (!ev) return emptyStateHtml(isEn, s.eventError, !s.eventError);
      const kvs = kvGrid([
        { label: isEn ? 'Channels / Timeframe' : 'کانال / بازه زمانی', valueHtml: `${fmt(ev.channelRequested)} · ${fmtNum(ev.hoursBack, 'h', 0)}` },
        { label: isEn ? 'Critical / Error / Warning' : 'بحرانی / خطا / هشدار', valueHtml: `${fmt(ev.summary?.critical ?? 0)} / ${fmt(ev.summary?.error ?? 0)} / ${fmt(ev.summary?.warning ?? 0)}` },
        { label: isEn ? 'Top Recurring Issue' : 'پرتکرارترین خطا', valueHtml: ev.summary?.topIssue ? `#${fmt(ev.summary.topIssue.eventId)} (${fmt(ev.summary.topIssue.count)}×)` : '—', ltr: true },
      ]);
      const rows = capRows<any>(ev.events, rowCap, isEn);
      return (
        kvs +
        (rows.items.length > 0
          ? renderTable(
              [isEn ? 'Time' : 'زمان', isEn ? 'Level / ID' : 'سطح / کد', isEn ? 'Channel / Source' : 'کانال / منبع', isEn ? 'Human Guide Summary' : 'تحلیل خطا'],
              rows.items.map((e: any) => [
                fmt(e.timeCreated),
                `${fmt(isEn ? e.levelLabelEn : e.levelLabelFa || e.level)} (#${fmt(e.eventId)})`,
                `${fmt(e.channel)} · ${fmt(e.source)}`,
                fmt(isEn ? e.explanation?.titleEn || e.rawMessage : e.explanation?.titleFa || e.explanation?.titleEn || e.rawMessage),
              ]),
              [0, 2],
              rows.note
            )
          : emptyStateHtml(isEn, null, false))
      );
    }

    case 'history': {
      if (!s.historyStats && s.historyItems.length === 0) {
        return emptyStateHtml(isEn, s.historyError, !s.historyError);
      }
      const kvs = s.historyStats
        ? kvGrid([
            { label: isEn ? 'Total Recorded Connections' : 'کل اتصالات ثبت‌شده', valueHtml: fmt(s.historyStats.totalConnections) },
            { label: isEn ? 'Unique Endpoints' : 'سیستم‌های یکتا', valueHtml: fmt(s.historyStats.uniqueHosts) },
            { label: isEn ? 'Successful / Failed' : 'موفق / ناموفق', valueHtml: `${fmt(s.historyStats.successCount)} / ${fmt(s.historyStats.failedCount)}` },
            { label: isEn ? 'Last Connected Host' : 'آخرین سیستم متصل‌شده', valueHtml: `${fmt(s.historyStats.lastHostname)} (${fmt(s.historyStats.lastTargetIp)})`, ltr: true },
          ])
        : '';
      const rows = capRows(s.historyItems, rowCap, isEn);
      return (
        kvs +
        (rows.items.length > 0
          ? renderTable(
              [isEn ? 'Connected At' : 'زمان اتصال', isEn ? 'Target IP / Hostname' : 'IP / نام سیستم', isEn ? 'Logged User' : 'کاربر فعال', isEn ? 'Protocol' : 'پروتکل', isEn ? 'Status' : 'وضعیت', isEn ? 'Operator' : 'اپراتور'],
              rows.items.map((h) => [
                fmt(h.connectedAt),
                `${fmt(h.targetIp)} · ${fmt(h.hostname)}`,
                fmt(h.loggedInUser),
                `${fmt(h.protocolUsed)}:${fmt(h.portUsed)}`,
                h.status === 'success'
                  ? `<span class="badge badge-ok">${isEn ? 'Success' : 'موفق'}</span>`
                  : `<span class="badge badge-err">${isEn ? 'Failed' : 'ناموفق'}</span>`,
                fmt(h.actorName),
              ]),
              [0, 1, 2, 3],
              rows.note
            )
          : '')
      );
    }
  }
}

export function generateHelpdeskSessionHtmlReport(options: {
  isEn: boolean;
  selectedSections: HelpdeskReportSectionId[];
  snapshot: HelpdeskSessionReportSnapshot;
  detailMode?: 'standard' | 'full';
  reportTitle?: string;
  operatorNotes?: string;
  formatMode?: 'html' | 'pdf';
}): { html: string; filenameBase: string } {
  const {
    isEn,
    selectedSections,
    snapshot,
    detailMode = 'standard',
    reportTitle,
    operatorNotes,
    formatMode = 'html',
  } = options;

  const catalogMap = new Map(HELPDESK_REPORT_SECTIONS_CATALOG.map((item) => [item.id, item]));
  const orderedSections = selectedSections
    .map((id) => catalogMap.get(id))
    .filter((x): x is HelpdeskReportSectionCatalogItem => Boolean(x));

  const generatedIso = snapshot.collectedAtIso || new Date().toISOString();
  const hostname =
    snapshot.healthData?.hostname ||
    snapshot.sysInfoData?.hostname ||
    snapshot.hardwareData?.hostname ||
    snapshot.networkData?.hostname ||
    snapshot.logonsData?.hostname ||
    snapshot.targetIp ||
    'endpoint';

  const safeFileSlug = String(hostname)
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'endpoint';
  const dateSlug = generatedIso.slice(0, 19).replace(/[:T]/g, '-');
  const filenameBase = `endpoint-helpdesk-report_${safeFileSlug}_${dateSlug}`;

  const titleText =
    (reportTitle && reportTitle.trim()) ||
    (isEn
      ? `Agentless Endpoint HelpDesk Report — ${hostname}`
      : `گزارش وضعیت سیستم کاربر (Agentless HelpDesk) — ${hostname}`);

  const loadedCount = orderedSections.filter(
    (item) => getHelpdeskReportSectionStatus(item.id, snapshot).hasData
  ).length;

  const osLabel =
    snapshot.healthData?.osName ||
    snapshot.sysInfoData?.osName ||
    snapshot.diagnosticsData?.osName ||
    '—';
  const activeUserLabel =
    snapshot.healthData?.loggedInUser ||
    snapshot.logonsData?.activeLoggedInUser ||
    '—';
  const protoLabel =
    snapshot.healthData?.protocolUsed
      ? `${snapshot.healthData.protocolUsed}:${snapshot.healthData.portUsed || ''}`
      : snapshot.protocolRequested || 'auto';

  const tocHtml = orderedSections
    .map((sec, index) => {
      const st = getHelpdeskReportSectionStatus(sec.id, snapshot);
      const badgeCls = st.hasData ? 'badge-ok' : st.hasError ? 'badge-err' : 'badge-muted';
      const badgeText = isEn ? st.badgeEn : st.badgeFa;
      return `<a class="toc-chip" href="#sec-${esc(sec.id)}"><span class="toc-idx">${index + 1}.</span> <span>${esc(
        isEn ? sec.labelEn : sec.labelFa
      )}</span> <span class="badge ${badgeCls}">${esc(badgeText)}</span></a>`;
    })
    .join('');

  const sectionsHtml = orderedSections
    .map((sec, index) => {
      const st = getHelpdeskReportSectionStatus(sec.id, snapshot);
      const badgeCls = st.hasData ? 'badge-ok' : st.hasError ? 'badge-err' : 'badge-muted';
      const badgeText = isEn ? st.badgeEn : st.badgeFa;
      const bodyHtml = renderSectionBody(sec.id, snapshot, isEn, detailMode);
      return `
        <section id="sec-${esc(sec.id)}" class="report-section">
          <div class="sec-head">
            <div>
              <div class="sec-num">${isEn ? `Section ${index + 1}` : `بخش ${index + 1}`}</div>
              <h2>${esc(isEn ? sec.labelEn : sec.labelFa)}</h2>
              <p class="sec-desc">${esc(isEn ? sec.descEn : sec.descFa)}</p>
            </div>
            <span class="badge ${badgeCls}">${esc(badgeText)}</span>
          </div>
          <div class="sec-body">${bodyHtml}</div>
        </section>`;
    })
    .join('\n');

  const interactiveScript =
    formatMode === 'html'
      ? `<script>
(function(){
  var q = document.getElementById('rep-filter');
  if(!q) return;
  q.addEventListener('input', function(){
    var term = (q.value || '').trim().toLowerCase();
    var secs = document.querySelectorAll('.report-section');
    for(var i=0;i<secs.length;i++){
      var txt = (secs[i].textContent || '').toLowerCase();
      secs[i].style.display = (!term || txt.indexOf(term) !== -1) ? '' : 'none';
    }
  });
})();
</script>`
      : '';

  const toolbarHtml =
    formatMode === 'html'
      ? `<div class="toolbar no-print">
          <input id="rep-filter" type="search" placeholder="${esc(
            isEn ? 'Filter sections or values in report...' : 'جستجو در بخش‌ها و داده‌های گزارش...'
          )}" />
          <button type="button" onclick="window.print()">${esc(
            isEn ? 'Print / Save PDF' : 'چاپ / ذخیره PDF'
          )}</button>
        </div>`
      : '';

  const notesHtml =
    operatorNotes && operatorNotes.trim()
      ? `<div class="notes-box"><div class="notes-title">${esc(
          isEn ? 'Operator Notes' : 'یادداشت اپراتور پشتیبانی'
        )}</div><div class="notes-body">${esc(operatorNotes.trim()).replace(/\n/g, '<br/>')}</div></div>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${isEn ? 'ltr' : 'rtl'}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(titleText)}</title>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --surface-alt: #f1f5f9;
      --border: #cbd5e1;
      --text: #0f172a;
      --muted: #475569;
      --accent: #0284c7;
      --ok-bg: #dcfce7;
      --ok-fg: #166534;
      --warn-bg: #fef3c7;
      --warn-fg: #92400e;
      --err-bg: #fee2e2;
      --err-fg: #991b1b;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: ${isEn ? 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' : 'Vazirmatn, Tahoma, system-ui, -apple-system, sans-serif'};
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
      font-size: 13px;
    }
    .container { max-width: 1180px; margin: 0 auto; }
    .hero {
      background: linear-gradient(135deg, #0f172a 0%, #0c4a6e 100%);
      color: #ffffff;
      border-radius: 14px;
      padding: 22px 24px;
      margin-bottom: 18px;
    }
    .hero h1 { margin: 0 0 6px 0; font-size: 20px; font-weight: 700; }
    .hero-sub { font-size: 12px; color: #cbd5e1; margin-bottom: 14px; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
      gap: 10px;
    }
    .meta-box {
      background: rgba(255,255,255,0.1);
      border: 1px solid rgba(255,255,255,0.18);
      border-radius: 9px;
      padding: 8px 11px;
    }
    .meta-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; color: #bae6fd; }
    .meta-val { font-size: 12px; font-weight: 600; color: #ffffff; margin-top: 2px; word-break: break-word; }
    .toolbar {
      display: flex;
      gap: 10px;
      align-items: center;
      margin-bottom: 14px;
    }
    .toolbar input {
      flex: 1;
      padding: 9px 12px;
      border: 1px solid var(--border);
      border-radius: 8px;
      font-size: 13px;
      background: var(--surface);
      color: var(--text);
    }
    .toolbar button {
      padding: 9px 16px;
      border: 0;
      border-radius: 8px;
      background: var(--accent);
      color: #ffffff;
      font-weight: 600;
      font-size: 12px;
      cursor: pointer;
    }
    .notes-box {
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 10px;
      padding: 12px 14px;
      margin-bottom: 16px;
    }
    .notes-title { font-size: 11px; font-weight: 700; color: #1e40af; margin-bottom: 4px; }
    .notes-body { font-size: 12px; color: #1e3a8a; }
    .toc-wrap {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px;
      margin-bottom: 18px;
    }
    .toc-title { font-size: 12px; font-weight: 700; color: var(--muted); margin-bottom: 10px; }
    .toc-list { display: flex; flex-wrap: wrap; gap: 8px; }
    .toc-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 9px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface-alt);
      color: var(--text);
      text-decoration: none;
      font-size: 11.5px;
      font-weight: 500;
    }
    .toc-idx { font-weight: 700; color: var(--accent); }
    .report-section {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      margin-bottom: 18px;
      overflow: hidden;
    }
    .sec-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      padding: 14px 18px;
      background: var(--surface-alt);
      border-bottom: 1px solid var(--border);
    }
    .sec-num { font-size: 10.5px; font-weight: 700; color: var(--accent); text-transform: uppercase; }
    .sec-head h2 { margin: 2px 0; font-size: 15px; font-weight: 700; color: var(--text); }
    .sec-desc { margin: 0; font-size: 11.5px; color: var(--muted); }
    .sec-body { padding: 15px 18px; }
    .sub-h { margin: 14px 0 8px 0; font-size: 12.5px; font-weight: 700; color: var(--text); border-bottom: 1px dashed var(--border); padding-bottom: 4px; }
    .kv-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 10px;
      margin-bottom: 12px;
    }
    .kv-card {
      background: var(--surface-alt);
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 8px 11px;
    }
    .kv-label { font-size: 10.5px; color: var(--muted); font-weight: 600; }
    .kv-value { font-size: 12.5px; font-weight: 700; color: var(--text); margin-top: 2px; word-break: break-word; }
    .table-wrap { width: 100%; overflow-x: auto; margin-top: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: start; vertical-align: top; word-break: break-word; }
    th { background: #f1f5f9; font-weight: 700; color: #334155; }
    tr:nth-child(even) td { background: #fafafa; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px; }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .badge-ok { background: var(--ok-bg); color: var(--ok-fg); }
    .badge-warn { background: var(--warn-bg); color: var(--warn-fg); }
    .badge-err { background: var(--err-bg); color: var(--err-fg); }
    .badge-muted { background: #e2e8f0; color: #475569; }
    .notice {
      padding: 10px 12px;
      border-radius: 8px;
      font-size: 12px;
      border: 1px solid transparent;
    }
    .notice-warn { background: var(--warn-bg); color: var(--warn-fg); border-color: #fde68a; }
    .notice-err { background: var(--err-bg); color: var(--err-fg); border-color: #fecaca; }
    .notice-muted { background: var(--surface-alt); color: var(--muted); border-color: var(--border); }
    .cap-note { font-size: 11px; color: var(--muted); margin: 4px 0; font-style: italic; }
    .footer-meta {
      text-align: center;
      font-size: 11px;
      color: var(--muted);
      margin-top: 18px;
      padding-top: 12px;
      border-top: 1px solid var(--border);
    }
    @page { size: A4 landscape; margin: 12mm; }
    @media print {
      body { background: #ffffff; padding: 0; font-size: 11px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .no-print { display: none !important; }
      .hero { break-inside: avoid; }
      .toc-wrap { break-inside: avoid; }
      .report-section { break-inside: auto; page-break-inside: auto; margin-bottom: 12px; }
      .sec-head { break-after: avoid; page-break-after: avoid; }
      .kv-card, tr { break-inside: avoid; page-break-inside: avoid; }
      .table-wrap { overflow: visible; }
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="hero">
      <h1>${esc(titleText)}</h1>
      <div class="hero-sub">${esc(
        isEn
          ? 'Generated exclusively from authentic live Agentless Endpoint HelpDesk telemetry (zero mock data · zero exposed credentials).'
          : 'تولیدشده صرفاً بر اساس داده‌های واقعی جمع‌آوری‌شده در نشست HelpDesk بدون ذخیره رمز عبور یا داده ساختگی.'
      )}</div>
      <div class="meta-grid">
        <div class="meta-box">
          <div class="meta-label">${esc(isEn ? 'Target Host / IP' : 'سیستم هدف / IP')}</div>
          <div class="meta-val" dir="ltr">${fmt(hostname)} (${fmt(snapshot.targetIp)})</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">${esc(isEn ? 'Operating System' : 'سیستم‌عامل')}</div>
          <div class="meta-val" dir="ltr">${fmt(osLabel)}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">${esc(isEn ? 'Active Logged User / Session User' : 'کاربر فعال / کاربر نشست')}</div>
          <div class="meta-val" dir="ltr">${fmt(activeUserLabel)} · ${fmt(snapshot.sessionUsername)}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">${esc(isEn ? 'Protocol & Operator' : 'پروتکل و اپراتور')}</div>
          <div class="meta-val" dir="ltr">${fmt(protoLabel)} · ${fmt(snapshot.operatorName)}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">${esc(isEn ? 'Generated At (ISO)' : 'زمان تولید گزارش')}</div>
          <div class="meta-val" dir="ltr">${fmt(generatedIso)}</div>
        </div>
        <div class="meta-box">
          <div class="meta-label">${esc(isEn ? 'Selected Sections' : 'بخش‌های انتخاب‌شده')}</div>
          <div class="meta-val">${orderedSections.length} (${loadedCount} ${isEn ? 'with live data' : 'دارای داده'})</div>
        </div>
      </div>
    </header>

    ${toolbarHtml}
    ${notesHtml}

    <nav class="toc-wrap">
      <div class="toc-title">${esc(isEn ? 'Included Report Sections' : 'فهرست بخش‌های گزارش')}</div>
      <div class="toc-list">${tocHtml}</div>
    </nav>

    ${sectionsHtml}

    <footer class="footer-meta">
      ${esc(
        isEn
          ? `Agentless Endpoint HelpDesk Report · Host: ${hostname} (${snapshot.targetIp || 'N/A'}) · ${generatedIso}`
          : `گزارش سیستم کاربر HelpDesk · سیستم: ${hostname} (${snapshot.targetIp || 'نامشخص'}) · ${generatedIso}`
      )}
    </footer>
  </div>
  ${interactiveScript}
</body>
</html>`;

  return { html, filenameBase };
}

export function downloadHelpdeskSessionHtmlReport(options: {
  isEn: boolean;
  selectedSections: HelpdeskReportSectionId[];
  snapshot: HelpdeskSessionReportSnapshot;
  detailMode?: 'standard' | 'full';
  reportTitle?: string;
  operatorNotes?: string;
}): { filename: string } {
  const { html, filenameBase } = generateHelpdeskSessionHtmlReport({
    ...options,
    formatMode: 'html',
  });
  const filename = `${filenameBase}.html`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }, 1500);
  return { filename };
}

export function printHelpdeskSessionPdfReport(options: {
  isEn: boolean;
  selectedSections: HelpdeskReportSectionId[];
  snapshot: HelpdeskSessionReportSnapshot;
  detailMode?: 'standard' | 'full';
  reportTitle?: string;
  operatorNotes?: string;
}): { filenameBase: string } {
  const { html, filenameBase } = generateHelpdeskSessionHtmlReport({
    ...options,
    formatMode: 'pdf',
  });

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => {
      try {
        iframe.remove();
      } catch {
        // ignore
      }
    }, 2000);
  };

  iframe.onload = () => {
    try {
      const win = iframe.contentWindow;
      if (win) {
        win.focus();
        win.print();
      }
    } catch {
      // ignore
    } finally {
      cleanup();
    }
  };
  iframe.srcdoc = html;
  return { filenameBase };
}
