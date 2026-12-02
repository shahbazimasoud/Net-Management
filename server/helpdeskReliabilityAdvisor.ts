// ============================================================================
// HelpDesk System Reliability Knowledge Base & Error Code Advisor (Phase 2)
// Deterministic, bilingual (EN + FA) root-cause & remediation advisor engine
// tailored for real Windows & Linux reliability exception signatures.
// ============================================================================

export type HelpdeskAdvisorCategory =
  | 'app_crash'
  | 'app_hang'
  | 'os_bsod_power'
  | 'hardware_disk'
  | 'update_install'
  | 'service_failure';

export type HelpdeskAdvisorSeverity = 'critical' | 'error' | 'warning' | 'info';

export type HelpdeskAdvisorCodeKind =
  | 'hex_exception'
  | 'bugcheck_stop'
  | 'hresult_wu'
  | 'ntstatus'
  | 'event_signature'
  | 'linux_signal'
  | 'systemd_unit';

export type HelpdeskAdvisorTargetTab =
  | 'health'
  | 'disks_shares'
  | 'hardware'
  | 'network'
  | 'events'
  | 'programs'
  | 'services_startup'
  | 'security_av'
  | 'updates'
  | 'maintenance'
  | 'hardware_domain';

export interface HelpdeskReliabilityJumpAction {
  tab: HelpdeskAdvisorTargetTab;
  sectionId: string;
  labelEn: string;
  labelFa: string;
  hintEn?: string;
  hintFa?: string;
}

export interface HelpdeskReliabilityAdvice {
  matchedRuleId: string;
  isKnownCode: boolean;
  titleEn: string;
  titleFa: string;
  meaningEn: string;
  meaningFa: string;
  likelyCausesEn: string[];
  likelyCausesFa: string[];
  troubleshootingChecklistEn: string[];
  troubleshootingChecklistFa: string[];
  remediationCommands: string[];
  suggestedActions: HelpdeskReliabilityJumpAction[];
}

export interface ReliabilityAdviceInput {
  normalizedCode: string;
  codeKind: HelpdeskAdvisorCodeKind;
  category: HelpdeskAdvisorCategory;
  severity: HelpdeskAdvisorSeverity;
  culpritApp: string;
  faultingModule: string;
  providers: string[];
  eventIds: number[];
  sampleMessage: string;
  osFamily?: 'windows' | 'linux';
}

interface StaticAdviceTemplate {
  id: string;
  titleEn: string;
  titleFa: string;
  meaningEn: string;
  meaningFa: string;
  likelyCausesEn: string[];
  likelyCausesFa: string[];
  checklistEn: string[];
  checklistFa: string[];
  commands?: string[];
  actions: HelpdeskReliabilityJumpAction[];
}

const ACTION_SFC_DISM: HelpdeskReliabilityJumpAction = {
  tab: 'maintenance',
  sectionId: 'hd-section-sfc-dism',
  labelEn: 'SFC / DISM System Repair',
  labelFa: 'تعمیر فایل‌های ویندوز (SFC / DISM)',
};

const ACTION_EVENT_VIEWER: HelpdeskReliabilityJumpAction = {
  tab: 'events',
  sectionId: 'hd-section-event-viewer',
  labelEn: 'Inspect Full Event Viewer Logs',
  labelFa: 'بررسی کامل لاگ‌های Event Viewer',
};

const ACTION_WINDOWS_UPDATES: HelpdeskReliabilityJumpAction = {
  tab: 'updates',
  sectionId: 'hd-section-windows-updates',
  labelEn: 'Windows Updates & HotFixes',
  labelFa: 'مدیریت آپدیت‌ها و KBهای ویندوز',
};

const ACTION_DRIVERS_HARDWARE: HelpdeskReliabilityJumpAction = {
  tab: 'hardware',
  sectionId: 'hd-section-hardware-peripherals',
  labelEn: 'Hardware & Device Drivers',
  labelFa: 'سخت‌افزار و درایورها',
};

const ACTION_DISK_HEALTH: HelpdeskReliabilityJumpAction = {
  tab: 'disks_shares',
  sectionId: 'hd-section-health-storage',
  labelEn: 'Storage Volumes & Disk Health',
  labelFa: 'سلامت هارد و فضای دیسک‌ها',
};

const ACTION_TEMP_CLEANUP: HelpdeskReliabilityJumpAction = {
  tab: 'disks_shares',
  sectionId: 'hd-section-temp-cleanup',
  labelEn: 'Clean Temp & Recycle Bin',
  labelFa: 'پاک‌سازی Temp و سطل زباله',
};

const ACTION_VIRTUAL_MEMORY: HelpdeskReliabilityJumpAction = {
  tab: 'disks_shares',
  sectionId: 'hd-section-virtual-memory',
  labelEn: 'Pagefile / Virtual Memory',
  labelFa: 'تنظیمات حافظه مجازی (Pagefile)',
};

const ACTION_PROCESSES: HelpdeskReliabilityJumpAction = {
  tab: 'health',
  sectionId: 'hd-section-health-processes',
  labelEn: 'Process & Resource Monitor',
  labelFa: 'کنترل پروسس‌ها و منابع',
};

const ACTION_RESOURCES: HelpdeskReliabilityJumpAction = {
  tab: 'health',
  sectionId: 'hd-section-health-resources',
  labelEn: 'CPU / RAM / System Health',
  labelFa: 'پایش زنده CPU و RAM',
};

const ACTION_SERVICES: HelpdeskReliabilityJumpAction = {
  tab: 'services_startup',
  sectionId: 'hd-section-services-startup',
  labelEn: 'Windows Services & Startup',
  labelFa: 'مدیریت سرویس‌ها و Startup',
};

const ACTION_PROGRAMS: HelpdeskReliabilityJumpAction = {
  tab: 'programs',
  sectionId: 'hd-section-installed-programs',
  labelEn: 'Installed Apps & Repair/Uninstall',
  labelFa: 'نرم‌افزارهای نصب‌شده',
};

const ACTION_SECURITY_AV: HelpdeskReliabilityJumpAction = {
  tab: 'security_av',
  sectionId: 'hd-section-security-av',
  labelEn: 'Antivirus & Firewall Controls',
  labelFa: 'آنتی‌ویروس و فایروال',
};

const ACTION_NETWORK_ADAPTERS: HelpdeskReliabilityJumpAction = {
  tab: 'network',
  sectionId: 'hd-section-network-adapters',
  labelEn: 'Network & Proxy Diagnostics',
  labelFa: 'تنظیمات شبکه و پروکسی',
};

const STATIC_CODE_KB: Record<string, StaticAdviceTemplate> = {
  // --------------------------------------------------------------------------
  // Windows User-Mode Exception Codes
  // --------------------------------------------------------------------------
  '0xc0000005': {
    id: 'win_ex_access_violation',
    titleEn: 'Access Violation (0xc0000005 — Memory Read/Write Fault)',
    titleFa: 'خطای دسترسی غیرمجاز به حافظه (0xc0000005 / Access Violation)',
    meaningEn:
      'The application attempted to read from or write to an invalid, freed, or protected memory address. This is the single most common Windows user-mode crash signature.',
    meaningFa:
      'برنامه قصد خواندن یا نوشتن در یک آدرس نامعتبر یا آزادشده از حافظه (RAM) را داشته و ویندوز برای جلوگیری از خرابی داده، برنامه را فوراً متوقف کرده است.',
    likelyCausesEn: [
      'Buggy or mismatched DLL / plugin / COM add-in loaded inside the process.',
      'Faulty GPU driver or Hardware Acceleration conflict inside browsers, Office, or Electron apps.',
      'Antivirus / EDR API hooking or memory protection blocking DLL injection.',
      'Corrupted Visual C++ Redistributable runtime, application cache, or failing physical RAM.',
    ],
    likelyCausesFa: [
      'خرابی یا ناسازگاری فایل DLL، افزونه (Add-in) یا پلاگین بارگذاری‌شده درون برنامه.',
      'ناسازگاری درایور کارت گرافیک یا قابلیت Hardware Acceleration در مرورگرها و آفیس.',
      'تداخل ماژول محافظت حافظه آنتی‌ویروس / EDR هنگام تزریق هوک به پروسس.',
      'خرابی بسته‌های Visual C++ Redistributable، کش برنامه یا ایراد فیزیکی در ماژول RAM.',
    ],
    checklistEn: [
      'Check the Faulting Module name (e.g. ntdll.dll, GPU driver DLL, or a 3rd-party plugin DLL).',
      'Test launching the application with extensions/add-ins or Hardware Acceleration disabled (e.g. Safe Mode).',
      'Repair or reinstall the matching Microsoft Visual C++ Redistributable (x64 & x86) and update the app.',
      'Run SFC / DISM if the faulting module belongs to C:\\Windows\\System32.',
      'If 0xc0000005 appears across multiple unrelated applications, schedule a RAM test (mdsched.exe).',
    ],
    checklistFa: [
      'نام ماژول معیوب (Faulting Module) را بررسی کنید تا مشخص شود کرش از فایل خود برنامه، سیستم‌عامل (مثل ntdll.dll) یا یک افزونه جانبی است.',
      'برنامه را بدون افزونه‌ها (Safe Mode) یا با غیرفعال‌سازی Hardware Acceleration تست کنید.',
      'بسته‌های Microsoft Visual C++ Redistributable (نسخه x86 و x64) و خود نرم‌افزار را Repair یا بروزرسانی کنید.',
      'اگر ماژول خطا داخل پوشه Windows\\System32 قرار دارد، دستورات SFC / DISM را اجرا نمایید.',
      'در صورت تکرار هم‌زمان 0xc0000005 در چند برنامه مختلف، سلامت رم (RAM) را با mdsched تست کنید.',
    ],
    commands: ['sfc /scannow', 'DISM /Online /Cleanup-Image /RestoreHealth'],
    actions: [ACTION_PROGRAMS, ACTION_SFC_DISM, ACTION_SECURITY_AV, ACTION_DRIVERS_HARDWARE],
  },

  '0xc0000409': {
    id: 'win_ex_stack_buffer_overrun',
    titleEn: 'Stack Buffer Overrun / Fail-Fast Abort (0xc0000409)',
    titleFa: 'خطای محافظت پشته و توقف فوری امنیتی (0xc0000409 / Stack Buffer Overrun)',
    meaningEn:
      'Windows terminated the process immediately via a __fastfail / security check because stack corruption, an invalid parameter, or a fatal internal assertion was detected.',
    meaningFa:
      'ویندوز به دلیل تشخیص خرابی در Stack، نقض امنیتی یا خطای داخلی Fail-Fast (در مرورگرها، Explorer و سرویس‌های جدید) اجرای برنامه را بدون بازگشت متوقف کرده است.',
    likelyCausesEn: [
      'Outdated shell extension or corrupt Explorer/Edge/Chrome/Teams cache.',
      'Broken security check (/GS) caused by an incompatible third-party hook or DLL.',
      'Damaged system runtime files or outdated Windows OS cumulative update.',
    ],
    likelyCausesFa: [
      'خرابی افزونه پوسته ویندوز (Shell Extension) یا کش خراب در Edge / Chrome / Teams / Explorer.',
      'تداخل هوک نرم‌افزارهای امنیتی یا درایورهای جانبی با مکانیزم حفاظتی /GS.',
      'آسیب‌دیدگی فایل‌های سیستمی ویندوز یا نیاز به نصب آخرین آپدیت تجمعی.',
    ],
    checklistEn: [
      'Inspect the Faulting Module and Application Version to determine if it is Explorer.exe, Edge, or a line-of-business app.',
      'Run DISM /RestoreHealth and sfc /scannow if Explorer.exe or a Windows system binary is crashing.',
      'Clear corrupted user profile cache for the affected app or test under a fresh Windows user profile.',
      'Check if recent Windows Updates or antivirus updates preceded the crash.',
    ],
    checklistFa: [
      'نام برنامه و ماژول خطادهنده را بررسی کنید (بسیار رایج در Explorer.exe، مرورگر Edge/Chrome و اپ‌های مدرن).',
      'در صورت کرش Explorer یا فایل‌های سیستمی، تعمیر DISM و SFC را اجرا کنید.',
      'کش پروفایل برنامه را پاک کنید یا رفتار آن را روی یک پروفایل کاربری تازه بررسی نمایید.',
      'بررسی کنید آیا پس از آپدیت اخیر ویندوز یا آنتی‌ویروس این خطا شروع شده است یا خیر.',
    ],
    commands: ['sfc /scannow', 'DISM /Online /Cleanup-Image /RestoreHealth'],
    actions: [ACTION_SFC_DISM, ACTION_WINDOWS_UPDATES, ACTION_PROGRAMS],
  },

  '0xc0000374': {
    id: 'win_ex_heap_corruption',
    titleEn: 'Heap Corruption (0xc0000374 — STATUS_HEAP_CORRUPTION)',
    titleFa: 'خطای تخریب حافظه Heap (0xc0000374 / Heap Corruption)',
    meaningEn:
      'The Windows heap manager detected corrupted memory metadata blocks inside the process (typically double-free or out-of-bounds write by a loaded DLL).',
    meaningFa:
      'مدیریت حافظه ویندوز متوجه خرابی ساختار بلاک‌های Heap در برنامه شده است (معمولاً به دلیل نوشتن خارج از محدوده یا آزادسازی تکراری حافظه توسط یک DLL تزریق‌شده).',
    likelyCausesEn: [
      'Corrupted third-party shell extension (WinRAR/7-Zip/PDF/Cloud sync overlay) or printer driver.',
      'Antivirus/DLP DLL injection conflict inside the crashing process.',
      'Faulty plugin/add-in or buggy version of the application.',
    ],
    likelyCausesFa: [
      'افزونه معیوب (مانند Shell Extension فایل‌منیجر، همگام‌ساز ابری یا درایور پرینتر).',
      'تداخل تزریق DLL نرم‌افزار آنتی‌ویروس یا DLP درون پروسس هدف.',
      'خرابی پلاگین داخلی یا باگ در نسخه فعلی نرم‌افزار.',
    ],
    checklistEn: [
      'Identify whether the Faulting Module is ntdll.dll (often triggered earlier by another DLL) or a vendor DLL.',
      'Temporarily test with non-Microsoft add-ins/plugins or AV real-time protection disabled.',
      'Repair or upgrade the affected application and printer/audio drivers if applicable.',
    ],
    checklistFa: [
      'بررسی کنید آیا Faulting Module روی ntdll.dll افتاده (که معمولاً قربانی خطای ماژول دیگری است) یا یک DLL خاص.',
      'افزونه‌های جانبی برنامه را غیرفعال و با غیرفعال‌سازی موقت آنتی‌ویروس تست کنید.',
      'نسخه جدیدتر برنامه را نصب یا درایورهای مرتبط (پرینتر/صدا/گرافیک) را بروزرسانی کنید.',
    ],
    actions: [ACTION_PROGRAMS, ACTION_SECURITY_AV, ACTION_SFC_DISM],
  },

  '0xc00000fd': {
    id: 'win_ex_stack_overflow',
    titleEn: 'Stack Overflow (0xc00000fd — STATUS_STACK_OVERFLOW)',
    titleFa: 'سرریز پشته پردازش (0xc00000fd / Stack Overflow)',
    meaningEn:
      'A thread inside the application exhausted its allocated call-stack space due to infinite/excessive recursion or a deeply nested hook chain.',
    meaningFa:
      'یکی از رشته‌های برنامه به دلیل فراخوانی بازگشتی بی‌نهایت یا زنجیره عمیق هوک‌های DLL، کل فضای Stack خود را پر کرده و متوقف شده است.',
    likelyCausesEn: [
      'Application bug triggered by malformed input/project/document.',
      'Recursive antivirus/filter hook or conflicting overlay/accessibility tool.',
    ],
    likelyCausesFa: [
      'باگ نرم‌افزاری هنگام باز کردن یک فایل/پروژه خاص یا حلقه بازگشتی بی‌پایان.',
      'تداخل زنجیره هوک آنتی‌ویروس یا نرم‌افزارهای Overlay/کمکی.',
    ],
    checklistEn: [
      'Check if the crash happens only on a specific file, template, or URL.',
      'Test updating the application and disabling conflicting third-party overlays/plugins.',
    ],
    checklistFa: [
      'بررسی کنید آیا کرش فقط هنگام باز کردن یک فایل یا صفحه خاص رخ می‌دهد یا دائمی است.',
      'نرم‌افزار را بروزرسانی کرده و افزونه‌ها/Overlayهای جانبی را غیرفعال کنید.',
    ],
    actions: [ACTION_PROGRAMS, ACTION_SECURITY_AV],
  },

  '0xc0000135': {
    id: 'win_ex_dll_not_found',
    titleEn: 'Missing Required DLL / Runtime (0xc0000135 — STATUS_DLL_NOT_FOUND)',
    titleFa: 'نبود فایل DLL یا پیش‌نیاز اجرایی (0xc0000135 / DLL Not Found)',
    meaningEn:
      'The application failed to start because a mandatory dynamic-link library (DLL) or runtime component could not be found in PATH or WinSxS.',
    meaningFa:
      'برنامه نتوانست اجرا شود زیرا یکی از فایل‌های DLL الزامی یا پیش‌نیازهای Runtime آن روی سیستم یافت نشد یا توسط آنتی‌ویروس قرنطینه شده است.',
    likelyCausesEn: [
      'Missing Visual C++ Redistributable, .NET Desktop Runtime, or DirectX files.',
      'Antivirus quarantined a needed application DLL or broken partial update.',
    ],
    likelyCausesFa: [
      'نصب نبودن یا خرابی Visual C++ Redistributable، .NET Runtime یا پیش‌نیازها.',
      'قرنطینه شدن فایل DLL برنامه توسط آنتی‌ویروس یا نصب ناقص آپدیت نرم‌افزار.',
    ],
    checklistEn: [
      'Check Antivirus Quarantine history for recently blocked application DLLs.',
      'Reinstall/Repair the target application and Microsoft Visual C++ Redistributable.',
      'Run sfc /scannow if the missing DLL is a Windows component.',
    ],
    checklistFa: [
      'بخش Quarantine آنتی‌ویروس را برای بازیابی احتمالی DLL بررسی کنید.',
      'نرم‌افزار هدف و بسته‌های Visual C++ / .NET را مجدداً نصب یا Repair نمایید.',
      'در صورت سیستمی بودن فایل مفقود، SFC / DISM را اجرا کنید.',
    ],
    actions: [ACTION_PROGRAMS, ACTION_SECURITY_AV, ACTION_SFC_DISM],
  },

  '0xc000007b': {
    id: 'win_ex_invalid_image_format',
    titleEn: '32-bit / 64-bit DLL Mismatch or Corrupted Image (0xc000007b)',
    titleFa: 'عدم تطابق معماری 32/64 بیت یا خرابی فایل اجرایی (0xc000007b)',
    meaningEn:
      'The application attempted to load a DLL built for the wrong processor architecture (x86 vs x64) or a corrupted executable/DLL file.',
    meaningFa:
      'برنامه هنگام اجرا یک فایل DLL با معماری اشتباه (مثلاً 32 بیتی به جای 64 بیتی) یا فایل باینری آسیب‌دیده را بارگذاری کرده است.',
    likelyCausesEn: [
      'Corrupted Visual C++ Redistributable or .NET Framework installation.',
      'Manually copied DLLs placed incorrectly into C:\\Windows\\System32 or SysWOW64.',
    ],
    likelyCausesFa: [
      'خرابی نصب Visual C++ Redistributable یا .NET Framework.',
      'کپی دستی اشتباه فایل‌های DLL در مسیر System32 یا SysWOW64.',
    ],
    checklistEn: [
      'Repair both x86 and x64 Visual C++ Redistributable packages.',
      'Reinstall the failing application cleanly and run sfc /scannow.',
    ],
    checklistFa: [
      'هر دو نسخه x86 و x64 بسته Visual C++ Redistributable را Repair یا نصب مجدد کنید.',
      'برنامه را دوباره نصب کرده و دستور sfc /scannow را اجرا کنید.',
    ],
    actions: [ACTION_PROGRAMS, ACTION_SFC_DISM],
  },

  '0xc0000142': {
    id: 'win_ex_dll_init_failed',
    titleEn: 'DLL Initialization Failed (0xc0000142)',
    titleFa: 'خطا در مقداردهی اولیه DLL هنگام اجرا (0xc0000142)',
    meaningEn:
      'Windows failed to initialize one of the DLLs required by the application during startup (commonly blocked by security policy, unsigned driver/DLL, or corrupted system files).',
    meaningFa:
      'ویندوز هنگام راه‌اندازی برنامه نتوانست یکی از DLLهای موردنیاز آن را Initialize کند؛ این خطا معمولاً به دلیل بلاک امنیتی، درایور گرافیک یا خرابی فایل‌های سیستمی رخ می‌دهد.',
    likelyCausesEn: [
      'AppLocker, WDAC, or Antivirus blocked a dependency DLL.',
      'Corrupted system files or incompatible GPU/hook DLL.',
    ],
    likelyCausesFa: [
      'مسدود شدن یکی از فایل‌های وابسته توسط آنتی‌ویروس یا پالیسی امنیتی.',
      'خرابی فایل‌های ویندوز یا تداخل درایور کارت گرافیک.',
    ],
    checklistEn: [
      'Check Security/Antivirus logs and Repair the target program.',
      'Run DISM and SFC to verify Windows system DLL integrity.',
    ],
    checklistFa: [
      'آنتی‌ویروس و لاگ مسدودسازی را بررسی و برنامه را Repair کنید.',
      'با DISM و SFC سلامت فایل‌های ویندوز را ترمیم نمایید.',
    ],
    actions: [ACTION_SECURITY_AV, ACTION_SFC_DISM, ACTION_PROGRAMS],
  },

  '0xc000027b': {
    id: 'win_ex_stowed_uwp',
    titleEn: 'Modern UWP / Windows App Stowed Exception (0xc000027b)',
    titleFa: 'خطای داخلی در اپلیکیشن‌های مدرن ویندوز / UWP (0xc000027b)',
    meaningEn:
      'A Universal Windows Platform (UWP) component—such as Start Menu, ShellExperienceHost, Photos, New Teams, or Store—encountered an unhandled stowed WinRT exception.',
    meaningFa:
      'یکی از برنامه‌های UWP / WinRT ویندوز (مثل منوی استارت، SearchHost، Photos یا نسخه جدید Teams) با خطای داخلی کنترل‌نشده مواجه شده است.',
    likelyCausesEn: [
      'Corrupted Appx package registration or user AppData cache.',
      'Pending Windows cumulative update or broken component store.',
    ],
    likelyCausesFa: [
      'خرابی رجیستر بسته Appx در ویندوز یا کش پروفایل کاربر.',
      'نقص در فایل‌های ویندوز یا نیاز به نصب آپدیت تجمعی.',
    ],
    checklistEn: [
      'Repair/Reset the affected UWP app or re-register built-in Appx packages if Start/Shell apps fail.',
      'Run SFC / DISM repair and install pending Windows Updates.',
    ],
    checklistFa: [
      'در صورت خرابی اپ‌های Store یا منوی استارت، بسته Appx مربوطه را Reset/Re-register کنید.',
      'فرایند DISM / SFC را اجرا و آپدیت‌های معوق ویندوز را نصب نمایید.',
    ],
    actions: [ACTION_SFC_DISM, ACTION_WINDOWS_UPDATES],
  },

  '0xc0000006': {
    id: 'win_ex_in_page_error',
    titleEn: 'In-Page I/O Error (0xc0000006 — Disk / Network Share Drop)',
    titleFa: 'خطای خواندن صفحه از دیسک یا شبکه (0xc0000006 / In-Page Error)',
    meaningEn:
      'Windows tried to page executable code or memory-mapped data from storage or a mapped network drive, and the underlying read failed (often due to SMB disconnect or bad disk blocks).',
    meaningFa:
      'ویندوز هنگام خواندن بخشی از کد یا فایل برنامه از هارد دیسک یا درایو شبکه (Mapped Drive) با قطع ارتباط یا خطای I/O روبه‌رو شده است.',
    likelyCausesEn: [
      'Application was launched from a network share (\\\\server\\share) and SMB connection dropped.',
      'Failing SSD/HDD sector or storage controller dropout during execution.',
    ],
    likelyCausesFa: [
      'اجرای برنامه از روی شیرفولدر شبکه و قطع لحظه‌ای اتصال شبکه / SMB.',
      'بدسکتور یا خطای فیزیکی روی SSD/HDD هنگام خواندن فایل اجرایی.',
    ],
    checklistEn: [
      'Check if the executable runs from a mapped network drive or UNC path and inspect network/NIC stability.',
      'Inspect Storage Health and Disk Event IDs (Disk 7 / NTFS 55 / StorNVMe).',
    ],
    checklistFa: [
      'بررسی کنید آیا برنامه از روی درایو شبکه اجرا می‌شود و پایداری لینک شبکه را چک کنید.',
      'سلامت هارد دیسک و خطاهای Disk/NTFS را در تب دیسک‌ها و لاگ‌ها بررسی نمایید.',
    ],
    actions: [ACTION_DISK_HEALTH, ACTION_NETWORK_ADAPTERS, ACTION_EVENT_VIEWER],
  },

  '0xc000001d': {
    id: 'win_ex_illegal_instruction',
    titleEn: 'Illegal CPU Instruction (0xc000001d)',
    titleFa: 'دستورالعمل نامعتبر پردازنده (0xc000001d / Illegal Instruction)',
    meaningEn:
      'The CPU attempted to execute an unsupported or corrupted machine instruction (e.g., AVX2/AVX-512 code on an older CPU/hypervisor, or binary corruption).',
    meaningFa:
      'پردازنده با یک دستورالعمل نامعتبر یا پشتیبانی‌نشده (مثل کدهای AVX2 روی CPU/VM قدیمی‌تر یا خرابی فایل اجرایی) روبه‌رو شده است.',
    likelyCausesEn: [
      'Program build requires newer CPU instructions (AVX/AVX2) not exposed by hardware or VM.',
      'Corrupted executable/DLL file or unstable CPU/RAM.',
    ],
    likelyCausesFa: [
      'نیاز نسخه جدید نرم‌افزار به دستورالعمل‌های جدیدتر CPU یا تنظیمات EVC/Hypervisor در ماشین مجازی.',
      'خرابی فایل برنامه یا ناپایداری سخت‌افزاری.',
    ],
    checklistEn: [
      'Verify CPU model and virtualization CPU compatibility mode if running inside a VM.',
      'Reinstall the application and verify Windows system files.',
    ],
    checklistFa: [
      'مدل پردازنده یا تنظیمات CPU در ماشین مجازی را بررسی کنید.',
      'نرم‌افزار را مجدداً نصب کنید.',
    ],
    actions: [ACTION_DRIVERS_HARDWARE, ACTION_PROGRAMS],
  },

  '0xe0434352': {
    id: 'win_ex_dotnet_clr',
    titleEn: '.NET CLR Unhandled Managed Exception (0xe0434352)',
    titleFa: 'خطای مدیریت‌نشده در فریم‌ورک دات‌نت (0xe0434352 / .NET CLR)',
    meaningEn:
      'A .NET Framework or .NET Core/6/8 application threw an unhandled managed exception (such as NullReferenceException, FileNotFoundException, UnauthorizedAccessException, or OutOfMemoryException).',
    meaningFa:
      'یک نرم‌افزار مبتنی بر .NET Framework یا .NET با یک Exception مدیریت‌نشده (مثل کمبود حافظه، خطای دسترسی فایل یا خرابی فایل Config) مواجه و متوقف شده است.',
    likelyCausesEn: [
      'Missing or damaged .NET Framework / .NET Desktop Runtime installation.',
      'Corrupted user.config / AppData configuration XML or insufficient NTFS folder permissions.',
      '32-bit .NET process reaching 2 GB / 4 GB virtual memory limit (OutOfMemoryException).',
    ],
    likelyCausesFa: [
      'خرابی یا ناقص بودن .NET Framework یا .NET Desktop Runtime.',
      'خرابی فایل تنظیمات XML برنامه در پوشه AppData یا نبود دسترسی NTFS روی مسیر کاری.',
      'پر شدن محدودیت حافظه در برنامه‌های 32 بیتی دات‌نت (OutOfMemoryException).',
    ],
    checklistEn: [
      'Inspect paired .NET Runtime Event ID 1026 in Event Viewer to see the exact exception class and stack trace.',
      'Run the Microsoft .NET Framework Repair Tool or reinstall the target .NET Desktop Runtime.',
      'Enable/repair .NET Framework features and check Windows Update for .NET patches.',
    ],
    checklistFa: [
      'رویداد همراه Event ID 1026 (از منبع .NET Runtime) را در Event Viewer بخوانید تا نام دقیق Exception (مثلاً FileNotFound یا OutOfMemory) مشخص شود.',
      'بسته .NET Framework یا .NET Runtime را تعمیر/نصب مجدد کنید.',
      'فایل تنظیمات برنامه در AppData کاربر را بررسی و آپدیت‌های ویندوز برای .NET را نصب نمایید.',
    ],
    actions: [ACTION_EVENT_VIEWER, ACTION_PROGRAMS, ACTION_WINDOWS_UPDATES],
  },

  '0xe06d7363': {
    id: 'win_ex_msvc_cpp',
    titleEn: 'Unhandled Microsoft C++ Exception (0xe06d7363)',
    titleFa: 'خطای مدیریت‌نشده C++ مایکروسافت (0xe06d7363)',
    meaningEn:
      'A native C++ application threw an internal C++ exception (`throw`) that was never caught by an exception handler.',
    meaningFa:
      'برنامه بومی C++ یک خطای داخلی (Exception) پرتاب کرده که توسط کد برنامه مدیریت نشده و منجر به بسته شدن پروسس شده است.',
    likelyCausesEn: [
      'Corrupted Visual C++ Redistributable runtime or missing dependency file.',
      'Corrupt user profile data, registry key, or unexpected response from external API/database.',
    ],
    likelyCausesFa: [
      'نقص در بسته Visual C++ Redistributable یا فایل‌های کمکی برنامه.',
      'خرابی تنظیمات کاربر در رجیستری/AppData یا پاسخ غیرمنتظره از سرویس جانبی.',
    ],
    checklistEn: [
      'Repair Microsoft Visual C++ Redistributables and update/reinstall the crashing software.',
      'Check if Antivirus or folder permissions are blocking files the app tries to open.',
    ],
    checklistFa: [
      'بسته Visual C++ Redistributable را Repair و برنامه را آپدیت کنید.',
      'دسترسی پوشه‌ها و لاگ آنتی‌ویروس را بررسی نمایید.',
    ],
    actions: [ACTION_PROGRAMS, ACTION_SECURITY_AV],
  },

  '0x80000003': {
    id: 'win_ex_breakpoint_renderer',
    titleEn: 'Breakpoint / Renderer Process Abort (0x80000003)',
    titleFa: 'توقف اضطراری پردازشگر مرورگر یا اپ الکترون (0x80000003 / Breakpoint)',
    meaningEn:
      'Commonly triggered by Chromium-based browsers (Chrome, Edge), Microsoft Teams, or Electron apps when a renderer hits an Out-Of-Memory condition or GPU sandbox failure.',
    meaningFa:
      'این کد در مرورگرهای مبتنی بر Chromium (مثل Chrome و Edge)، Teams و برنامه‌های Electron معمولاً هنگام کمبود حافظه RAM یا خطای شتاب‌دهنده گرافیکی رخ می‌دهد.',
    likelyCausesEn: [
      'Browser/Teams tab or process exceeded memory limits or system RAM/Pagefile is exhausted.',
      'GPU hardware acceleration crash or faulty graphics driver.',
    ],
    likelyCausesFa: [
      'کمبود رم فیزیکی سیستم یا پر شدن Pagefile و محدودیت حافظه مرورگر/Teams.',
      'کرش پردازشگر GPU (Hardware Acceleration) یا درایور قدیمی کارت گرافیک.',
    ],
    checklistEn: [
      'Check available RAM and Pagefile sizing in Health & Disks tabs.',
      'Update graphics drivers and test disabling Hardware Acceleration inside the browser/Teams settings.',
    ],
    checklistFa: [
      'میزان RAM آزاد و فضای Pagefile (حافظه مجازی) سیستم را بررسی کنید.',
      'درایور کارت گرافیک را آپدیت و گزینه Hardware Acceleration را در تنظیمات مرورگر تست کنید.',
    ],
    actions: [ACTION_RESOURCES, ACTION_VIRTUAL_MEMORY, ACTION_DRIVERS_HARDWARE],
  },

  // --------------------------------------------------------------------------
  // Windows Update & Installer HRESULT Codes
  // --------------------------------------------------------------------------
  '0x80070005': {
    id: 'win_wu_access_denied',
    titleEn: 'Access Denied During Update or Install (0x80070005 / E_ACCESSDENIED)',
    titleFa: 'عدم دسترسی مجاز حین آپدیت یا نصب برنامه (0x80070005)',
    meaningEn:
      'Windows Update, Store, or an installer could not modify required files or registry keys due to missing permissions or a third-party file lock.',
    meaningFa:
      'ویندوز آپدیت یا نصب‌کننده برنامه به دلیل محدودیت دسترسی NTFS/Registry یا قفل فایل توسط آنتی‌ویروس اجازه تغییر فایل‌ها را نداشته است.',
    likelyCausesEn: [
      'Third-party Antivirus or Endpoint Protection blocking SoftwareDistribution / WinSxS writes.',
      'Corrupted permissions on C:\\Windows\\SoftwareDistribution or user AppData.',
    ],
    likelyCausesFa: [
      'جلوگیری آنتی‌ویروس یا نرم‌افزار امنیتی از تغییر فایل‌های پوشه SoftwareDistribution یا رجیستری.',
      'بهم‌ریختگی دسترسی‌ها (Permissions) یا نیاز به دسترسی Administrator.',
    ],
    checklistEn: [
      'Check if an Antivirus/AV tamper lock is interfering, or temporarily pause real-time shield during update.',
      'Reset Windows Update components (SoftwareDistribution / Catroot2) and run SFC / DISM.',
    ],
    checklistFa: [
      'وضعیت آنتی‌ویروس را در تب فایروال و آنتی‌ویروس بررسی و در صورت لزوم حین نصب موقتاً کنترل کنید.',
      'سرویس‌های Windows Update را ریست و دستور SFC / DISM را اجرا نمایید.',
    ],
    actions: [ACTION_SECURITY_AV, ACTION_WINDOWS_UPDATES, ACTION_SFC_DISM],
  },

  '0x80070002': {
    id: 'win_wu_file_not_found',
    titleEn: 'Update Payload Missing (0x80070002 / ERROR_FILE_NOT_FOUND)',
    titleFa: 'مفقود شدن فایل‌های موقت آپدیت ویندوز (0x80070002)',
    meaningEn:
      'Windows Update downloaded or staged an update, but one or more referenced files inside SoftwareDistribution were missing or corrupted.',
    meaningFa:
      'ویندوز آپدیت فایل‌های دانلودشده را در مسیر کش پیدا نکرده یا فایل‌های دانلودی آسیب دیده‌اند.',
    likelyCausesEn: [
      'Corrupted Windows Update cache in C:\\Windows\\SoftwareDistribution\\Download.',
      'Incomplete WSUS sync or interrupted network download.',
    ],
    likelyCausesFa: [
      'خرابی کش دانلود آپدیت در پوشه SoftwareDistribution.',
      'قطع شدن دانلود یا نقص فایل در سرور WSUS.',
    ],
    checklistEn: [
      'Clear SoftwareDistribution cache via Temp Cleanup / Maintenance or restart wuauserv & BITS.',
      'Retry Windows Update check against WSUS or Microsoft Update.',
    ],
    checklistFa: [
      'کش Windows Update Cache را از بخش پاک‌سازی پاک کرده و سرویس wuauserv را ری‌استارت کنید.',
      'مجدداً در تب آپدیت ویندوز وضعیت دریافت را بررسی نمایید.',
    ],
    actions: [ACTION_TEMP_CLEANUP, ACTION_WINDOWS_UPDATES],
  },

  '0x80070070': {
    id: 'win_wu_disk_full',
    titleEn: 'Insufficient Disk Space (0x80070070 / ERROR_DISK_FULL)',
    titleFa: 'کمبود فضای خالی دیسک برای عملیات یا آپدیت (0x80070070)',
    meaningEn:
      'There is not enough free space on the system drive (usually C:) to stage, extract, or install the update or software package.',
    meaningFa:
      'فضای خالی کافی روی درایو سیستم (معمولاً درایو C) برای استخراج و نصب آپدیت یا برنامه وجود ندارد.',
    likelyCausesEn: [
      'Full OS volume (C:) due to Temp files, Recycle Bin, Windows Update cache, or large user downloads.',
    ],
    likelyCausesFa: [
      'پر شدن درایو C به علت انباشت فایل‌های Temp، سطل زباله (Recycle Bin) یا کش آپدیت‌ها.',
    ],
    checklistEn: [
      'Free up at least 10–20 GB on C: using Temp & Recycle Bin Cleanup in Disks & Shares.',
      'Inspect large user profiles or stale Windows.old / WinSxS cleanup.',
    ],
    checklistFa: [
      'از تب دیسک‌ها و اشتراک‌گذاری فایل‌های Temp و سطل زباله را پاک‌سازی کنید تا حداقل ۱۰ تا ۲۰ گیگابایت فضای آزاد ایجاد شود.',
    ],
    actions: [ACTION_TEMP_CLEANUP, ACTION_DISK_HEALTH, ACTION_WINDOWS_UPDATES],
  },

  '0x800705b4': {
    id: 'win_wu_timeout',
    titleEn: 'Operation / Update Timed Out (0x800705b4 / ERROR_TIMEOUT)',
    titleFa: 'پایان مهلت زمانی عملیات ویندوز یا آپدیت (0x800705b4)',
    meaningEn:
      'Windows Update, Defender signature update, or a driver/service install timed out waiting for a component or server response.',
    meaningFa:
      'سرویس آپدیت ویندوز، دیفندر یا نصب درایور پس از مدت طولانی بدون پاسخ باقی ماند و Timeout داد.',
    likelyCausesEn: [
      'Slow or overloaded disk I/O or unresponsive WSUS/Proxy server.',
      'Conflicting security agent or stuck TrustedInstaller / Windows Update service.',
    ],
    likelyCausesFa: [
      'کندی شدید دیسک، تاخیر پروکسی/WSUS یا قطع ارتباط وسط دانلود.',
      'گیر کردن سرویس TrustedInstaller / wuauserv یا تداخل آنتی‌ویروس.',
    ],
    checklistEn: [
      'Verify Network Proxy/DNS connectivity and WSUS reachability.',
      'Restart Windows Update / TrustedInstaller services and retry.',
    ],
    checklistFa: [
      'وضعیت شبکه، پروکسی و دسترسی به سرور WSUS/اینترنت را چک کنید.',
      'سرویس‌های Windows Update و TrustedInstaller را ری‌استارت و مجدد امتحان کنید.',
    ],
    actions: [ACTION_WINDOWS_UPDATES, ACTION_NETWORK_ADAPTERS, ACTION_SERVICES],
  },

  '0x80070643': {
    id: 'win_wu_msi_fatal',
    titleEn: 'Fatal Installer / MSI Error During Update (0x80070643)',
    titleFa: 'خطای بحرانی حین نصب آپدیت یا بسته MSI (0x80070643)',
    meaningEn:
      'A Windows Installer (.msi) package, .NET update, Defender platform update, or WinRE partition resize failed during installation.',
    meaningFa:
      'نصب بسته MSI (مثل آپدیت .NET، آفیس، دیفندر یا آپدیت WinRE) در مرحله اجرا با شکست مواجه شده است.',
    likelyCausesEn: [
      'Corrupted .NET Framework installation or damaged Windows Installer cache.',
      'Too-small Windows Recovery (WinRE) partition (common on recent Win10/11 Security Updates like KB5034441).',
    ],
    likelyCausesFa: [
      'خرابی نصب قبلی .NET Framework یا سرویس Windows Installer.',
      'کمبود فضای پارتیشن ریکاوری (WinRE) در آپدیت‌های امنیتی اخیر ویندوز ۱۰/۱۱.',
    ],
    checklistEn: [
      'Read the KB description in the raw message (if WinRE KB5034441, check recovery partition free space; if .NET, repair .NET).',
      'Run SFC / DISM to repair Windows servicing components.',
    ],
    checklistFa: [
      'شماره KB داخل پیام خطا را بررسی کنید (برای آپدیت WinRE فضای پارتیشن ریکاوری و برای دات‌نت ابزار Repair .NET لازم است).',
      'دستورات SFC و DISM را اجرا نمایید.',
    ],
    actions: [ACTION_WINDOWS_UPDATES, ACTION_SFC_DISM, ACTION_DISK_HEALTH],
  },

  '0x800f081f': {
    id: 'win_cbs_source_missing',
    titleEn: 'Component Store Source Not Found (0x800f081f / CBS_E_SOURCE_MISSING)',
    titleFa: 'نبود فایل مرجع در مخزن ویندوز برای نصب آپدیت (0x800f081f)',
    meaningEn:
      'Windows Servicing (CBS/DISM) could not find required component source files in WinSxS to install an update or optional feature (.NET 3.5).',
    meaningFa:
      'مخزن اجزای ویندوز (WinSxS) فاقد فایل مرجع سالم برای تکمیل نصب آپدیت یا قابلیت اضافه (مثل .NET 3.5) است.',
    likelyCausesEn: [
      'Corrupted WinSxS Component Store.',
      'WSUS GPO blocks downloading Repair / Optional Feature payloads directly from Microsoft Update.',
    ],
    likelyCausesFa: [
      'خرابی مخزن WinSxS ویندوز.',
      'محدودیت WSUS که دانلود فایل‌های تعمیر و ویژگی‌های اختیاری را مسدود کرده است.',
    ],
    checklistEn: [
      'Run DISM /Online /Cleanup-Image /RestoreHealth and sfc /scannow from the Maintenance tab.',
      'Temporarily switch update source or supply a clean Windows ISO /install.wim source if WSUS is isolated.',
    ],
    checklistFa: [
      'در تب تعمیر سیستم، ابزار DISM RestoreHealth سپس sfc /scannow را اجرا کنید.',
      'در شبکه دارای WSUS، تنظیم سیاست دریافت از Microsoft Update را در تب آپدیت/GPO بررسی کنید.',
    ],
    commands: ['DISM /Online /Cleanup-Image /RestoreHealth', 'sfc /scannow'],
    actions: [ACTION_SFC_DISM, ACTION_WINDOWS_UPDATES],
  },

  '0x800f0922': {
    id: 'win_cbs_rollback',
    titleEn: 'Update Rollback / Commit Failure (0x800f0922)',
    titleFa: 'عدم امکان اعمال آپدیت و بازگشت خودکار تغییرات (0x800f0922)',
    meaningEn:
      'Windows Update failed to commit changes during install or reboot (common when System Reserved partition is tight, VPN interferes, or .NET/SecureBoot component stalls).',
    meaningFa:
      'نصب آپدیت ویندوز در مرحله نهایی یا هنگام ری‌استارت ناتمام ماند و تغییرات بازگردانی (Undo/Rollback) شدند.',
    likelyCausesEn: [
      'Low free space in EFI / System Reserved partition.',
      'Active VPN connection or third-party security driver interfering during update staging.',
      'Disabled App Readiness service or damaged component store.',
    ],
    likelyCausesFa: [
      'پر بودن پارتیشن EFI / System Reserved.',
      'فعال بودن VPN یا قفل آنتی‌ویروس حین آپدیت.',
      'غیرفعال بودن سرویس App Readiness یا خرابی مخزن WinSxS.',
    ],
    checklistEn: [
      'Verify App Readiness service is Manual/Started and disconnect VPN before retrying.',
      'Run DISM /RestoreHealth & sfc /scannow.',
    ],
    checklistFa: [
      'از فعال/آزاد بودن سرویس App Readiness اطمینان حاصل کرده و هنگام آپدیت VPN را قطع کنید.',
      'فرایند تعمیر DISM و SFC را اجرا کنید.',
    ],
    actions: [ACTION_SFC_DISM, ACTION_WINDOWS_UPDATES, ACTION_SERVICES],
  },

  '0x800f0988': {
    id: 'win_cbs_corrupt_package',
    titleEn: 'Corrupted Servicing Manifest / Missing SxS File (0x800f0988)',
    titleFa: 'خرابی مانیفست مخزن آپدیت ویندوز (0x800f0988)',
    meaningEn:
      'One or more superseded system component manifests needed for the cumulative update are missing from C:\\Windows\\WinSxS.',
    meaningFa:
      'فایل‌های پایه‌ای موردنیاز برای نصب آپدیت تجمعی در پوشه WinSxS ناقص یا آسیب‌دیده هستند.',
    likelyCausesEn: ['Incomplete previous cleanup or servicing stack mismatch.'],
    likelyCausesFa: ['پاک‌سازی ناقص قبلی WinSxS یا خرابی Servicing Stack.'],
    checklistEn: [
      'Run DISM /Online /Cleanup-Image /StartComponentCleanup followed by DISM /RestoreHealth.',
      'Install the latest Servicing Stack Update (SSU) or in-place repair if corruption persists.',
    ],
    checklistFa: [
      'ابتدا DISM RestoreHealth و sfc /scannow را از تب تعمیر سیستم اجرا کنید.',
      'در صورت تداوم خطا، آخرین SSU یا تعمیر In-Place Upgrade بررسی شود.',
    ],
    commands: ['DISM /Online /Cleanup-Image /RestoreHealth', 'sfc /scannow'],
    actions: [ACTION_SFC_DISM, ACTION_WINDOWS_UPDATES],
  },

  '0x8024402f': {
    id: 'win_wu_network_proxy_fail',
    titleEn: 'Windows Update Server Connection Interrupted (0x8024402f)',
    titleFa: 'اختلال ارتباط با سرور آپدیت ویندوز / WSUS (0x8024402f)',
    meaningEn:
      'The Windows Update client could not reach or complete the HTTP/HTTPS request to Microsoft Update or the configured WSUS server.',
    meaningFa:
      'کلاینت آپدیت ویندوز نتوانست ارتباط شبکه یا درخواست HTTP/HTTPS به سرور آپدیت مایکروسافت یا WSUS را کامل کند.',
    likelyCausesEn: [
      'Misconfigured WinHTTP/WinINet Proxy, SSL inspection blocking, or DNS timeout.',
      'Offline or misconfigured internal WSUS URL.',
    ],
    likelyCausesFa: [
      'تنظیم اشتباه پروکسی (WinHTTP/WinINet)، اختلال SSL Inspection فایروال یا مشکل DNS.',
      'عدم دسترسی به آدرس سرور WSUS داخلی.',
    ],
    checklistEn: [
      'Check Proxy status & DNS connectivity inside the Network tab.',
      'Inspect whether WSUS or Microsoft Update is configured in Windows Updates tab.',
    ],
    checklistFa: [
      'در تب شبکه تنظیمات Proxy و DNS و تست ارتباط را بررسی کنید.',
      'در تب آپدیت ویندوز منبع دریافت (WSUS یا اینترنت مستقیم) را چک کنید.',
    ],
    actions: [ACTION_NETWORK_ADAPTERS, ACTION_WINDOWS_UPDATES],
  },

  '0x80240017': {
    id: 'win_wu_not_applicable',
    titleEn: 'Update Not Applicable to OS Edition/Build (0x80240017)',
    titleFa: 'عدم تطابق بسته آپدیت با نسخه سیستم‌عامل (0x80240017)',
    meaningEn:
      'An update package or standalone MSU installer does not apply to the installed Windows edition, architecture, or already-installed build.',
    meaningFa:
      'بسته آپدیت یا فایل MSU انتخابی با نسخه، بیلد یا معماری فعلی ویندوز سیستم همخوانی ندارد یا قبلاً جایگزین شده است.',
    likelyCausesEn: ['Wrong KB architecture (x86 vs x64), wrong Windows build, or missing prerequisite SSU.'],
    likelyCausesFa: ['انتخاب اشتباه نسخه x64/x86، عدم تطابق بیلد ویندوز یا نیاز به پیش‌نیاز SSU.'],
    checklistEn: ['Verify exact OS Build & installed HotFixes in Updates tab before applying manual KBs.'],
    checklistFa: ['قبل از نصب دستی KB، بیلد دقیق سیستم و لیست HotFixهای نصب‌شده را در تب آپدیت چک کنید.'],
    actions: [ACTION_WINDOWS_UPDATES],
  },

  '0x80240034': {
    id: 'win_wu_download_failed',
    titleEn: 'Windows Update Download Failed (0x80240034)',
    titleFa: 'شکست در دانلود فایل آپدیت ویندوز (0x80240034)',
    meaningEn: 'The Windows Update Agent failed to download the update payload cleanly.',
    meaningFa: 'دانلود فایل‌های آپدیت ویندوز توسط سرویس WU با خطا یا قطعی مواجه شد.',
    likelyCausesEn: ['Network drop, proxy timeout, or corrupted BITS/SoftwareDistribution queue.'],
    likelyCausesFa: ['قطعی ارتباط شبکه، مشکل پروکسی یا خرابی صف سرویس BITS.'],
    checklistEn: [
      'Check network/internet probes and proxy configuration.',
      'Verify BITS & Windows Update services in Services tab.',
    ],
    checklistFa: [
      'اتصال اینترنت و پروکسی سیستم را بررسی کنید.',
      'سرویس‌های BITS و Windows Update را ری‌استارت نمایید.',
    ],
    actions: [ACTION_NETWORK_ADAPTERS, ACTION_SERVICES, ACTION_WINDOWS_UPDATES],
  },

  // --------------------------------------------------------------------------
  // BSOD / Kernel-Power / Stop Codes
  // --------------------------------------------------------------------------
  KERNEL_POWER_41: {
    id: 'win_bsod_kernel_power_41',
    titleEn: 'Unexpected Power Loss / Unclean Reboot (Kernel-Power Event 41)',
    titleFa: 'خاموشی ناگهانی یا قطع برق بدون Shutdown استاندارد (Kernel-Power 41)',
    meaningEn:
      'Windows detected that the system restarted without shutting down cleanly (BugcheckCode = 0 indicates sudden power cut, battery/PSU failure, thermal shutdown, or hard reset while frozen).',
    meaningFa:
      'ویندوز بدون طی مراحل استاندارد Shutdown ری‌استارت شده است (وقتی BugcheckCode=0 باشد معمولاً ناشی از قطع برق، خرابی آداپتور/پاور، داغ شدن بیش‌ازحد یا نگه داشتن دکمه پاور هنگام فریز سیستم است).',
    likelyCausesEn: [
      'Sudden AC power interruption, loose power cable, failing PSU, or dead laptop battery.',
      'Thermal trip (CPU/VRM overheating) or user holding the power button during a system hang.',
      'Silent BSOD where BugCheck crash dump could not be written (check volmgr / storage events).',
    ],
    likelyCausesFa: [
      'قطع برق شهری، خرابی پاور/آداپتور/UPS یا خراب شدن باتری لپ‌تاپ.',
      'دمای بیش‌ازحد CPU/مادربرد یا فشردن اجباری دکمه پاور هنگام هنگ کردن سیستم.',
      'صفحه آبی لحظه‌ای بدون ذخیره Dump به دلیل قطعی ناگهانی SSD/NVMe.',
    ],
    checklistEn: [
      'Check if BugCheck 1001 or Minidump files exist around the same timestamp.',
      'Verify physical power supply, UPS, battery health, and cooling fans/CPU thermals.',
      'Verify Pagefile is enabled on C: so future crashes capture crash dumps.',
    ],
    checklistFa: [
      'بررسی کنید آیا هم‌زمان با این رویداد فایل Minidump یا خطای BugCheck 1001 ثبت شده است.',
      'کابل برق، آداپتور، باتری و دمای پردازنده/فن‌ها را بررسی نمایید.',
      'اطمینان حاصل کنید Pagefile روی درایو C فعال باشد تا در دفعات بعد Dump ثبت شود.',
    ],
    actions: [ACTION_EVENT_VIEWER, ACTION_DRIVERS_HARDWARE, ACTION_VIRTUAL_MEMORY],
  },

  UNEXPECTED_SHUTDOWN_6008: {
    id: 'win_unexpected_shutdown_6008',
    titleEn: 'Previous System Shutdown Was Unexpected (Event ID 6008)',
    titleFa: 'ثبت خاموشی غیرعادی در بوت قبلی سیستم (Event ID 6008)',
    meaningEn:
      'The EventLog service noted at boot time that the prior Windows session ended abruptly instead of shutting down cleanly.',
    meaningFa:
      'سرویس EventLog در ابتدای راه‌اندازی ویندوز ثبت کرده که نشست قبلی سیستم به شکل غیرمنتظره و بدون Shutdown عادی متوقف شده است.',
    likelyCausesEn: [
      'Power failure, forced hardware reset, or BSOD reboot.',
    ],
    likelyCausesFa: [
      'قطع برق، ریست دستی کیس یا ری‌استارت ناشی از صفحه آبی (BSOD).',
    ],
    checklistEn: [
      'Check events 5–10 minutes prior to the reported shutdown timestamp in Event Viewer.',
      'Correlate with Kernel-Power 41 and BugCheck 1001 events.',
    ],
    checklistFa: [
      'لاگ‌های ۵ تا ۱۰ دقیقه قبل از زمان ثبت‌شده در متن این رویداد را در Event Viewer بررسی کنید.',
      'همبستگی آن را با رویدادهای Kernel-Power 41 و BugCheck 1001 چک کنید.',
    ],
    actions: [ACTION_EVENT_VIEWER, ACTION_RESOURCES],
  },

  '0x0000009f': {
    id: 'win_bsod_0x9f',
    titleEn: 'BSOD: DRIVER_POWER_STATE_FAILURE (0x0000009f)',
    titleFa: 'صفحه آبی ویندوز: گیر کردن درایور در تغییر وضعیت برق (0x0000009f)',
    meaningEn:
      'A hardware driver (commonly Wi-Fi, Bluetooth, Thunderbolt/Dock, GPU, or USB controller) failed to complete a power-state transition (Sleep / Hibernate / Shutdown) within the kernel timeout.',
    meaningFa:
      'یکی از درایورهای سخت‌افزاری (به‌ویژه وای‌فای، کارت گرافیک، USB یا داک لپ‌تاپ) هنگام رفتن سیستم به حالت Sleep، Hibernate یا Shutdown پاسخ نداده و کرش هسته رخ داده است.',
    likelyCausesEn: [
      'Outdated Wi-Fi/Bluetooth, chipset, GPU, or USB dock driver.',
      'Windows Fast Startup / Modern Standby conflict with hardware firmware.',
    ],
    likelyCausesFa: [
      'قدیمی یا ناسازگار بودن درایور Wi-Fi، کارت گرافیک، چیپ‌ست یا داک USB-C.',
      'تداخل قابلیت Fast Startup یا Sleep ویندوز با فیرم‌ور دستگاه.',
    ],
    checklistEn: [
      'Update Wi-Fi, Chipset, GPU, and Docking Station drivers plus laptop BIOS/UEFI firmware.',
      'Check Hardware & Peripherals for any PnP devices showing warning codes.',
      'Consider disabling Fast Startup (`powercfg /h off` or power settings) if BSOD occurs specifically on Shutdown/Sleep.',
    ],
    checklistFa: [
      'درایورهای Wi-Fi، چیپ‌ست، کارت گرافیک و BIOS دستگاه را بروزرسانی کنید.',
      'در تب سخت‌افزار وضعیت درایورها و خطاهای Device Manager را بررسی نمایید.',
      'اگر کرش هنگام خاموش یا Sleep کردن رخ می‌دهد، تست غیرفعال‌سازی Fast Startup توصیه می‌شود.',
    ],
    actions: [ACTION_DRIVERS_HARDWARE, ACTION_EVENT_VIEWER, ACTION_WINDOWS_UPDATES],
  },

  '0x000000d1': {
    id: 'win_bsod_0xd1',
    titleEn: 'BSOD: DRIVER_IRQL_NOT_LESS_OR_EQUAL (0x000000d1)',
    titleFa: 'صفحه آبی ویندوز: دسترسی نامعتبر درایور به حافظه (0x000000d1)',
    meaningEn:
      'A kernel-mode driver attempted to access pageable or invalid memory while running at an elevated interrupt request level (IRQL).',
    meaningFa:
      'یک درایور سطح هسته (معمولاً کارت شبکه، وای‌فای، VPN، آنتی‌ویروس یا استوریج) در سطح وقفه بالا به حافظه نامعتبر دسترسی پیدا کرده است.',
    likelyCausesEn: [
      'Buggy network (NDIS/Wi-Fi), VPN filter, storage controller, or third-party antivirus kernel driver (.sys).',
      'Hardware RAM instability corrupting driver pointers.',
    ],
    likelyCausesFa: [
      'باگ در درایور کارت شبکه/وای‌فای، کلاینت VPN، کنترلر دیسک یا درایور کرنل آنتی‌ویروس (.sys).',
      'خطای حافظه RAM سیستم.',
    ],
    checklistEn: [
      'Check whether a `.sys` file is listed in the BugCheck details or analyze C:\\Windows\\Minidump.',
      'Update NIC, Wi-Fi, Storage drivers and any installed VPN/Endpoint Security clients.',
    ],
    checklistFa: [
      'نام فایل درایور `.sys` در متن رویداد یا فایل Minidump را بررسی کنید.',
      'درایور کارت شبکه، وای‌فای، دیسک و کلاینت VPN / آنتی‌ویروس را بروزرسانی کنید.',
    ],
    actions: [ACTION_DRIVERS_HARDWARE, ACTION_SECURITY_AV, ACTION_EVENT_VIEWER],
  },

  '0x0000000a': {
    id: 'win_bsod_0x0a',
    titleEn: 'BSOD: IRQL_NOT_LESS_OR_EQUAL (0x0000000a)',
    titleFa: 'صفحه آبی ویندوز: خطای سطح وقفه کرنل (0x0000000a)',
    meaningEn:
      'Windows kernel or a driver touched an invalid memory address at an elevated IRQL.',
    meaningFa:
      'هسته ویندوز یا یک درایور سخت‌افزاری در سطح وقفه بالا به آدرس حافظه غیرمجاز مراجعه کرده است.',
    likelyCausesEn: [
      'Incompatible or corrupted hardware driver.',
      'Faulty RAM stick or unstable CPU overclock/XMP profile.',
    ],
    likelyCausesFa: [
      'درایور ناسازگار یا آسیب‌دیده.',
      'خرابی ماژول RAM یا ناپایداری تنظیمات بایوس/XMP.',
    ],
    checklistEn: [
      'Update recently changed device drivers and inspect Hardware & Device Manager.',
      'Run Windows Memory Diagnostic (`mdsched.exe`) and SFC / DISM.',
    ],
    checklistFa: [
      'درایورهای سخت‌افزاری و تغییرات اخیر درایور را بررسی و بروزرسانی کنید.',
      'تست سلامت حافظه RAM و تعمیر SFC / DISM را انجام دهید.',
    ],
    actions: [ACTION_DRIVERS_HARDWARE, ACTION_SFC_DISM, ACTION_EVENT_VIEWER],
  },

  '0x0000001a': {
    id: 'win_bsod_0x1a',
    titleEn: 'BSOD: MEMORY_MANAGEMENT (0x0000001a)',
    titleFa: 'صفحه آبی ویندوز: خطای مدیریت حافظه (0x0000001a / MEMORY_MANAGEMENT)',
    meaningEn:
      'A severe memory management error occurred in kernel space—most often pointing directly to defective physical RAM, corrupted Pagefile/SSD, or a bad storage driver.',
    meaningFa:
      'خطای بحرانی در مدیریت حافظه سیستم رخ داده که اغلب نشانه خرابی فیزیکی ماژول RAM، خرابی Pagefile روی دیسک یا باگ درایور ذخیره‌سازی است.',
    likelyCausesEn: [
      'Failing physical RAM stick or bad DIMM contact.',
      'Corrupted pagefile.sys or failing NVMe/SSD.',
      'Incompatible third-party filter driver or corrupted OS files.',
    ],
    likelyCausesFa: [
      'خرابی فیزیکی رم (RAM) یا کثیفی اسلات حافظه.',
      'خرابی فایل Pagefile یا خطا در درایو SSD/NVMe.',
      'خرابی فایل‌های هسته ویندوز.',
    ],
    checklistEn: [
      'Run Windows Memory Diagnostic / MemTest86 on the endpoint as top priority.',
      'Check Disk SMART & Event Viewer storage errors and verify Pagefile settings.',
      'Run SFC / DISM to verify OS kernel binaries.',
    ],
    checklistFa: [
      'تست سلامت رم (Windows Memory Diagnostic / MemTest) را در اولویت اول اجرا کنید.',
      'سلامت هارد/SSD و تنظیمات Pagefile (حافظه مجازی) را بررسی نمایید.',
      'دستورات SFC و DISM را جهت ترمیم فایل‌های سیستمی اجرا کنید.',
    ],
    actions: [ACTION_DISK_HEALTH, ACTION_VIRTUAL_MEMORY, ACTION_SFC_DISM],
  },

  '0x00000050': {
    id: 'win_bsod_0x50',
    titleEn: 'BSOD: PAGE_FAULT_IN_NONPAGED_AREA (0x00000050)',
    titleFa: 'صفحه آبی ویندوز: خطای صفحه حافظه در ناحیه غیرصفحه‌ای (0x00000050)',
    meaningEn:
      'Invalid system memory was referenced by a driver, antivirus module, or failing RAM/NTFS volume.',
    meaningFa:
      'یک درایور، آنتی‌ویروس یا هسته سیستم به آدرس حافظه نامعتبر ارجاع داده است (مرتبط با درایور، آنتی‌ویروس، RAM یا خطای دیسک NTFS).',
    likelyCausesEn: [
      'Buggy antivirus or hardware driver referencing freed kernel pool memory.',
      'Defective physical RAM or NTFS filesystem corruption.',
    ],
    likelyCausesFa: [
      'باگ درایور سخت‌افزاری یا ماژول کرنل آنتی‌ویروس.',
      'خرابی RAM یا آسیب‌دیدگی فایل‌سیستم NTFS.',
    ],
    checklistEn: [
      'Check recent antivirus/driver updates and test disabling third-party AV briefly if reproducible.',
      'Inspect Disk/NTFS logs and run RAM + SFC/DISM checks.',
    ],
    checklistFa: [
      'درایورها و نسخه آنتی‌ویروس را بررسی و آپدیت کنید.',
      'سلامت دیسک/NTFS، حافظه RAM و دستورات SFC/DISM را بررسی نمایید.',
    ],
    actions: [ACTION_SECURITY_AV, ACTION_DRIVERS_HARDWARE, ACTION_DISK_HEALTH],
  },

  '0x0000003b': {
    id: 'win_bsod_0x3b',
    titleEn: 'BSOD: SYSTEM_SERVICE_EXCEPTION (0x0000003b)',
    titleFa: 'صفحه آبی ویندوز: خطا در سرویس هسته سیستم (0x0000003b)',
    meaningEn:
      'An exception occurred while executing a routine that transitions from non-privileged user code to privileged kernel code (very often GPU, audio, or security drivers).',
    meaningFa:
      'هنگام فراخوانی سرویس سطح هسته از سمت یک برنامه (اغلب درایور گرافیک، صدا یا آنتی‌ویروس) خطای کنترل‌نشده رخ داده است.',
    likelyCausesEn: ['Outdated GPU/display driver or corrupt Windows system files.', 'Incompatible security/virtualization driver.'],
    likelyCausesFa: ['خرابی یا قدیمی بودن درایور گرافیک یا فایل‌های سیستمی ویندوز.', 'تداخل درایور امنیتی یا مجازی‌ساز.'],
    checklistEn: [
      'Update graphics/chipset drivers and install Windows Updates.',
      'Run SFC / DISM system integrity repair.',
    ],
    checklistFa: [
      'درایور کارت گرافیک و چیپ‌ست را بروزرسانی و آپدیت‌های ویندوز را نصب کنید.',
      'تعمیر فایل‌های سیستم با SFC / DISM را اجرا نمایید.',
    ],
    actions: [ACTION_DRIVERS_HARDWARE, ACTION_SFC_DISM, ACTION_WINDOWS_UPDATES],
  },

  '0x0000007e': {
    id: 'win_bsod_0x7e',
    titleEn: 'BSOD: SYSTEM_THREAD_EXCEPTION_NOT_HANDLED (0x0000007e)',
    titleFa: 'صفحه آبی ویندوز: خطای کنترل‌نشده در رشته هسته (0x0000007e)',
    meaningEn:
      'A system kernel thread generated an unhandled exception (commonly GPU, storage, chipset driver, or BIOS/firmware bug).',
    meaningFa:
      'یک Thread در سطح کرنل ویندوز دچار خطای مدیریت‌نشده شد که معمولاً ناشی از درایور گرافیک، دیسک یا باگ BIOS است.',
    likelyCausesEn: ['Faulty GPU/storage/network driver or outdated BIOS/UEFI.'],
    likelyCausesFa: ['خرابی درایور گرافیک/دیسک/شبکه یا نیاز به آپدیت بایوس.'],
    checklistEn: [
      'Update hardware drivers and check Device Manager for errors.',
      'Run SFC / DISM and check disk space on OS drive.',
    ],
    checklistFa: [
      'درایورها را بروزرسانی و خطاهای Device Manager را بررسی کنید.',
      'فضای درایو C و سلامت فایل‌ها با SFC/DISM را چک نمایید.',
    ],
    actions: [ACTION_DRIVERS_HARDWARE, ACTION_SFC_DISM, ACTION_DISK_HEALTH],
  },

  '0x000000ef': {
    id: 'win_bsod_0xef',
    titleEn: 'BSOD: CRITICAL_PROCESS_DIED (0x000000ef)',
    titleFa: 'صفحه آبی ویندوز: توقف اجباری پروسس حیاتی سیستم (0x000000ef)',
    meaningEn:
      'A critical Windows system process (such as csrss.exe, wininit.exe, smss.exe, or lsass.exe) terminated unexpectedly, forcing an immediate system bugcheck.',
    meaningFa:
      'یکی از پروسس‌های حیاتی سیستم‌عامل (مانند csrss.exe، wininit.exe یا lsass.exe) ناگهانی متوقف شد و ویندوز صفحه آبی داد.',
    likelyCausesEn: ['Corrupted OS system files, failing SSD/NVMe dropping I/O, or damaged registry hive.'],
    likelyCausesFa: ['خرابی شدید فایل‌های سیستمی ویندوز، قطعی SSD/NVMe یا خرابی رجیستری.'],
    checklistEn: [
      'Check Disk Health and Storage Event IDs immediately (SSD dropouts frequently trigger 0xEF).',
      'Run DISM /RestoreHealth & sfc /scannow.',
    ],
    checklistFa: [
      'فوراً سلامت SSD/HDD و لاگ‌های Disk/StorNVMe را بررسی کنید.',
      'دستورات DISM RestoreHealth و sfc /scannow را اجرا نمایید.',
    ],
    actions: [ACTION_DISK_HEALTH, ACTION_SFC_DISM],
  },

  '0x00000116': {
    id: 'win_bsod_0x116_tdr',
    titleEn: 'BSOD: VIDEO_TDR_FAILURE (0x00000116 — GPU Driver Timeout)',
    titleFa: 'صفحه آبی ویندوز: قفل شدن و عدم پاسخ پردازنده گرافیکی (0x00000116)',
    meaningEn:
      'Windows attempted to reset the display driver (TDR) after the GPU stopped responding, and the GPU failed to recover in time.',
    meaningFa:
      'کارت گرافیک به دستورات رندر پاسخ نداد و حتی پس از تلاش ویندوز برای ریست درایور (TDR)، کارت گرافیک بازیابی نشد و صفحه آبی رخ داد.',
    likelyCausesEn: ['Corrupted or outdated NVIDIA/AMD/Intel GPU driver, GPU overheating, or failing GPU hardware/PSU rail.'],
    likelyCausesFa: ['خرابی یا قدیمی بودن درایور کارت گرافیک، دمای بالای GPU یا ضعف پاور/خرابی سخت‌افزاری گرافیک.'],
    checklistEn: [
      'Clean-reinstall the GPU driver (WHQL release) and verify GPU temperatures/fans.',
      'Inspect Hardware & Peripherals for Display error codes (Code 43 / TDR 4101).',
    ],
    checklistFa: [
      'درایور کارت گرافیک را به‌صورت کامل حذف و نسخه رسمی WHQL را نصب کنید.',
      'دمای گرافیک و سلامت فن‌ها و خطاهای بخش Hardware را بررسی نمایید.',
    ],
    actions: [ACTION_DRIVERS_HARDWARE, ACTION_EVENT_VIEWER],
  },

  TDR_4101: {
    id: 'win_tdr_4101',
    titleEn: 'Display Driver Stopped Responding and Recovered (TDR Event 4101)',
    titleFa: 'قفل موقت و بازیابی درایور کارت گرافیک (TDR / Event 4101)',
    meaningEn:
      'The display driver froze for >2 seconds; Windows TDR reset the GPU and recovered without a full BSOD (causing brief black screens or app crashes).',
    meaningFa:
      'درایور کارت گرافیک بیش از ۲ ثانیه فریز شده و ویندوز بدون صفحه آبی آن را ریست کرده است (معمولاً با سیاه شدن لحظه‌ای تصویر یا کرش مرورگر/برنامه همراه است).',
    likelyCausesEn: ['Outdated GPU driver, browser/CAD/Teams GPU workload conflict, or GPU overheating.'],
    likelyCausesFa: ['درایور قدیمی گرافیک، فشار سنگین رندرینگ یا داغ شدن چیپ گرافیک.'],
    checklistEn: [
      'Update Intel/NVIDIA/AMD graphics driver to latest WHQL version.',
      'Inspect Hardware & Peripherals and check correlated browser/app 0xc0000005 / 0x80000003 crashes.',
    ],
    checklistFa: [
      'درایور کارت گرافیک را به آخرین نسخه پایدار آپدیت کنید.',
      'در صورت تکرار، شتاب‌دهنده سخت‌افزاری مرورگر/برنامه را تست کنید.',
    ],
    actions: [ACTION_DRIVERS_HARDWARE, ACTION_RESOURCES],
  },

  '0x00000124': {
    id: 'win_bsod_0x124_whea',
    titleEn: 'BSOD: WHEA_UNCORRECTABLE_ERROR (0x00000124 — Fatal Hardware Error)',
    titleFa: 'صفحه آبی ویندوز: خطای سخت‌افزاری بحرانی پردازنده/مادربرد (0x00000124)',
    meaningEn:
      'The Windows Hardware Error Architecture (WHEA) reported a fatal hardware fault in CPU cache/cores, PCIe bus (NVMe/GPU), memory controller, or voltage/thermals.',
    meaningFa:
      'معماری پایش سخت‌افزار ویندوز (WHEA) یک خطای سخت‌افزاری غیرقابل ترمیم در CPU، گذرگاه PCIe (اس‌اس‌دی NVMe یا گرافیک)، کنترلر حافظه یا تغذیه/دما گزارش کرده است.',
    likelyCausesEn: [
      'CPU/chipset overheating, degraded PSU/VRM voltage, or failing NVMe/PCIe card.',
      'Aggressive overclock/undervolt or outdated BIOS microcode.',
    ],
    likelyCausesFa: [
      'داغ شدن بیش‌ازحد CPU، خرابی فن/خمیر حرارتی، یا افت ولتاژ پاور.',
      'خرابی SSD NVMe / کارت PCIe یا نیاز به آپدیت BIOS/Microcode و بازگردانی تنظیمات به حالت پیش‌فرض.',
    ],
    checklistEn: [
      'Correlate with WHEA-Logger Event IDs 17, 18, 19, or 47 to see exact APIC/PCIe component.',
      'Check CPU cooling, reseat RAM/NVMe SSD, update BIOS/UEFI, and reset any BIOS overclocking.',
    ],
    checklistFa: [
      'لاگ‌های WHEA-Logger (کدهای 17/18/19/47) را بررسی کنید تا مشخص شود خطا روی CPU یا اسلات PCIe/NVMe بوده است.',
      'سیستم خنک‌کننده CPU، جایگذاری صحیح رم و NVMe و آپدیت BIOS را بررسی کنید.',
    ],
    actions: [ACTION_EVENT_VIEWER, ACTION_DRIVERS_HARDWARE, ACTION_DISK_HEALTH],
  },

  '0x00000133': {
    id: 'win_bsod_0x133_dpc',
    titleEn: 'BSOD: DPC_WATCHDOG_VIOLATION (0x00000133)',
    titleFa: 'صفحه آبی ویندوز: تأخیر بیش‌ازحد درایور در صف DPC (0x00000133)',
    meaningEn:
      'A kernel driver held a Deferred Procedure Call (DPC) for longer than the watchdog limit without yielding—frequently caused by SSD firmware/StorNVMe, StorAHCI, or Realtek/Intel Wi-Fi/NIC drivers.',
    meaningFa:
      'یک درایور سطح هسته بیش از زمان مجاز CPU را در صف DPC قفل نگه داشته است؛ بسیار رایج در باگ فیرم‌ور SSD، درایور StorAHCI/StorNVMe یا درایور وای‌فای/شبکه.',
    likelyCausesEn: [
      'Outdated NVMe/SATA storage controller driver or SSD firmware.',
      'Buggy Wi-Fi / LAN / Audio driver stalling interrupt handling.',
    ],
    likelyCausesFa: [
      'قدیمی بودن درایور کنترلر هارد (StorAHCI/NVMe) یا فیرم‌ور SSD.',
      'باگ درایور کارت شبکه بی‌سیم (Wi-Fi) یا صدا.',
    ],
    checklistEn: [
      'Update SATA/NVMe storage drivers, SSD firmware, and Wi-Fi/Ethernet drivers.',
      'Inspect Disk I/O errors in Event Viewer and Hardware tab.',
    ],
    checklistFa: [
      'درایور کنترلر دیسک (AHCI/NVMe)، فیرم‌ور SSD و درایورهای شبکه/وای‌فای را بروزرسانی کنید.',
    ],
    actions: [ACTION_DRIVERS_HARDWARE, ACTION_DISK_HEALTH, ACTION_EVENT_VIEWER],
  },

  '0x00000139': {
    id: 'win_bsod_0x139',
    titleEn: 'BSOD: KERNEL_SECURITY_CHECK_FAILURE (0x00000139)',
    titleFa: 'صفحه آبی ویندوز: نقض بررسی امنیتی هسته سیستم (0x00000139)',
    meaningEn:
      'The kernel detected corruption of a critical kernel data structure (list entry, stack cookie, or security check).',
    meaningFa:
      'هسته ویندوز متوجه دستکاری یا خرابی یک ساختار حیاتی حافظه کرنل توسط درایور جانبی یا RAM معیوب شده است.',
    likelyCausesEn: ['Incompatible third-party antivirus/anti-cheat driver, corrupt driver, or failing RAM.'],
    likelyCausesFa: ['تداخل درایور آنتی‌ویروس قدیمی با بیلد جدید ویندوز، درایور خراب یا مشکل RAM.'],
    checklistEn: [
      'Update Antivirus/Endpoint Security agent and all system drivers.',
      'Run SFC / DISM and Windows Memory Diagnostic.',
    ],
    checklistFa: [
      'آنتی‌ویروس و تمام درایورهای سیستم را بروزرسانی کنید.',
      'تست رم و تعمیر فایل‌های سیستم با SFC/DISM را انجام دهید.',
    ],
    actions: [ACTION_SECURITY_AV, ACTION_DRIVERS_HARDWARE, ACTION_SFC_DISM],
  },

  BUGCHECK_1001: {
    id: 'win_bsod_bugcheck_generic',
    titleEn: 'Windows Kernel BugCheck Reboot (Event ID 1001)',
    titleFa: 'ری‌استارت سیستم بر اثر صفحه آبی ویندوز (BugCheck 1001)',
    meaningEn:
      'Windows rebooted from a fatal kernel Stop Error (BSOD) and logged BugCheck Event ID 1001 along with crash dump status.',
    meaningFa:
      'سیستم بر اثر یک خطای صفحه آبی (BSOD) ری‌استارت شده و گزارش آن در Event ID 1001 و پوشه Minidump ثبت گردیده است.',
    likelyCausesEn: ['Buggy hardware driver, failing RAM/SSD, recent OS/driver update conflict.'],
    likelyCausesFa: ['خرابی درایور سخت‌افزاری، ایراد RAM/SSD یا تداخل آپدیت اخیر.'],
    checklistEn: [
      'Check the raw message & Minidump file timestamp to inspect exact stop code parameters.',
      'Review recent driver updates and run SFC / DISM.',
    ],
    checklistFa: [
      'متن کامل رویداد و فایل Minidump را بررسی کنید و سلامت درایورها و فایل‌های ویندوز را چک نمایید.',
    ],
    actions: [ACTION_EVENT_VIEWER, ACTION_DRIVERS_HARDWARE, ACTION_SFC_DISM],
  },

  // --------------------------------------------------------------------------
  // App Hangs, Services, Disk/WHEA
  // --------------------------------------------------------------------------
  APP_HANG_1002: {
    id: 'win_app_hang_1002',
    titleEn: 'Application Hang / UI Freeze (Event ID 1002)',
    titleFa: 'هنگ و توقف پاسخ‌دهی برنامه (Application Hang / 1002)',
    meaningEn:
      'The application stopped pumping Windows UI messages for >5 seconds, causing "Not Responding" freezes until closed or killed.',
    meaningFa:
      'برنامه برای بیش از ۵ ثانیه به پیام‌های رابط کاربری پاسخ نداده (Not Responding) و کاربر یا سیستم مجبور به بستن آن شده است.',
    likelyCausesEn: [
      'Synchronous wait on an unreachable network share (\\\\server\\share), printer, or slow database.',
      'High Disk Queue / 100% Disk usage or low RAM causing heavy paging.',
      'Blocking Antivirus real-time scan hook or hung COM add-in (common in Outlook/Excel).',
    ],
    likelyCausesFa: [
      'انتظار برنامه برای درایو شبکه/شیرفولدر قطع‌شده، پرینتر آفلاین یا دیتابیس کند.',
      'اشغال ۱۰۰٪ دیسک یا کمبود RAM و Swap شدید.',
      'قفل شدن افزونه (Add-in) در آفیس یا تداخل اسکن زنده آنتی‌ویروس.',
    ],
    checklistEn: [
      'Check CPU / RAM / Disk Active Time in System Health tab.',
      'Verify mapped network drives and printers are reachable (stale offline drives freeze File Dialogs).',
      'End orphaned hung processes safely or test application without add-ins.',
    ],
    checklistFa: [
      'مصرف CPU، RAM و دیسک را در تب سلامت سیستم بررسی کنید.',
      'در تب دیسک‌ها و اشتراک‌گذاری بررسی کنید درایو شبکه قطع‌شده (Disconnected) باعث قفل شدن پنجره فایل نشده باشد.',
      'پروسس‌های هنگ‌کرده را کنترل یا برنامه را بدون افزونه تست نمایید.',
    ],
    actions: [ACTION_PROCESSES, ACTION_RESOURCES, ACTION_DISK_HEALTH],
  },

  DISK_7: {
    id: 'win_disk_bad_block',
    titleEn: 'Physical Disk Bad Block Detected (Disk Event 7)',
    titleFa: 'شناسایی بدسکتور فیزیکی روی هارد دیسک یا SSD (Disk 7)',
    meaningEn:
      'The physical disk reported a bad sector/block during a read or write operation—an early warning of hardware storage failure.',
    meaningFa:
      'دیسک فیزیکی هنگام خواندن یا نوشتن یک سکتور معیوب (Bad Block) گزارش کرده است؛ این خطا نشانه جدی خرابی قریب‌الوقوع هارد یا SSD است.',
    likelyCausesEn: ['Degrading HDD magnetic platters or failing SSD NAND flash blocks.'],
    likelyCausesFa: ['استهلاک فیزیکی هد/صفحه هارد یا فرسودگی سلول‌های حافظه SSD.'],
    checklistEn: [
      'URGENT: Back up all critical user data immediately.',
      'Check SMART & Storage Volume health in Disks tab and inspect drive replacement plan.',
    ],
    checklistFa: [
      'فوری: همین الان از اطلاعات مهم کاربر روی شبکه یا دیسک دیگر بکاپ بگیرید.',
      'وضعیت SMART و دیسک‌ها را در تب دیسک‌ها بررسی و برای تعویض هارد/SSD برنامه‌ریزی کنید.',
    ],
    commands: ['chkdsk C: /scan'],
    actions: [ACTION_DISK_HEALTH, ACTION_EVENT_VIEWER],
  },

  NTFS_55: {
    id: 'win_ntfs_corruption_55',
    titleEn: 'NTFS File System Corruption Detected (Ntfs Event 55)',
    titleFa: 'خرابی ساختار فایل‌سیستم NTFS روی درایو (Ntfs Event 55)',
    meaningEn:
      'Windows NTFS driver detected corrupt metadata on a volume and recommends running chkdsk.',
    meaningFa:
      'درایور فایل‌سیستم NTFS متوجه خرابی ساختار فایل‌ها یا جداول MFT روی یکی از پارتیشن‌ها شده است.',
    likelyCausesEn: ['Unexpected power outage (Kernel-Power 41), dirty shutdown, or failing SSD/HDD.'],
    likelyCausesFa: ['قطع ناگهانی برق هنگام نوشتن روی دیسک یا خرابی سخت‌افزاری هارد/SSD.'],
    checklistEn: [
      'Back up important files before running offline disk repair.',
      'Verify Dirty Bit / volume health in Disks & Maintenance tabs and schedule `chkdsk /f`.',
    ],
    checklistFa: [
      'پیش از تعمیر دیسک از فایل‌های حساس بکاپ بگیرید.',
      'وضعیت درایو و Dirty Bit را بررسی کرده و `chkdsk /scan` یا اصلاح بوت را انجام دهید.',
    ],
    commands: ['chkdsk C: /scan', 'fsutil dirty query C:'],
    actions: [ACTION_DISK_HEALTH, ACTION_SFC_DISM],
  },

  WHEA_18: {
    id: 'win_whea_18_fatal',
    titleEn: 'Fatal Hardware Processor / Machine Check Error (WHEA Event 18)',
    titleFa: 'خطای سخت‌افزاری بحرانی هسته پردازنده / کش (WHEA Event 18)',
    meaningEn:
      'The CPU Machine Check Architecture (MCA) reported a fatal hardware error (APIC ID / Cache Hierarchy / Bus Interconnect).',
    meaningFa:
      'پردازنده سیستم (CPU) یک خطای سخت‌افزاری سطح پایین در کش یا هسته خود (Machine Check Error) ثبت کرده که معمولاً باعث ریست ناگهانی می‌شود.',
    likelyCausesEn: ['CPU overheating or failing cooling, unstable PSU voltage, failing CPU/motherboard VRM, or outdated BIOS AGESA/microcode.'],
    likelyCausesFa: ['داغ شدن شدید CPU، ضعف یا نوسان پاور/VRM مادربرد، یا نیاز به آپدیت BIOS و ریست تنظیمات ولتاژ/اورکلاک.'],
    checklistEn: [
      'Check CPU temperatures, cooling fan RPM, and PSU health.',
      'Update motherboard BIOS/UEFI firmware and disable XMP/overclocking to isolate stability.',
    ],
    checklistFa: [
      'دمای پردازنده، فن خنک‌کننده و سلامت پاور را بررسی کنید.',
      'بایوس مادربرد را بروزرسانی کرده و تنظیمات XMP/Overclock را موقتاً غیرفعال نمایید.',
    ],
    actions: [ACTION_DRIVERS_HARDWARE, ACTION_EVENT_VIEWER],
  },

  WHEA_17: {
    id: 'win_whea_17_pcie',
    titleEn: 'Corrected Hardware Error on PCIe / NVMe / GPU Link (WHEA Event 17)',
    titleFa: 'خطای سخت‌افزاری قابل‌اصلاح روی گذرگاه PCIe (WHEA Event 17)',
    meaningEn:
      'Windows detected recurring corrected PCI Express bus errors—usually pointing to an NVMe SSD, Wi-Fi card, or GPU PCIe connection.',
    meaningFa:
      'ویندوز خطاهای تکرارشونده روی گذرگاه PCI Express را گزارش کرده که اغلب مربوط به SSD NVMe، کارت وای‌فای یا اسلات کارت گرافیک است.',
    likelyCausesEn: ['Reseating needed on M.2/PCIe device, PCIe Link State Power Management (ASPM) bug, or degrading NVMe SSD.'],
    likelyCausesFa: ['نیاز به جازدن مجدد M.2 / کارت گرافیک، تداخل مدیریت مصرف برق PCIe (ASPM) یا ضعف اس‌اس‌دی NVMe.'],
    checklistEn: [
      'Check PCIe device details in the raw log, update chipset/NVMe drivers and BIOS.',
      'Physically reseat the M.2 NVMe SSD or PCIe expansion card if errors flood logs.',
    ],
    checklistFa: [
      'جزئیات قطعه PCIe را در متن رویداد بخوانید و درایور چیپ‌ست/NVMe و BIOS را آپدیت کنید.',
      'در صورت تداوم خطا، کارت PCIe یا SSD M.2 را فیزیکی چک و جاگذاری کنید.',
    ],
    actions: [ACTION_DRIVERS_HARDWARE, ACTION_DISK_HEALTH],
  },

  // --------------------------------------------------------------------------
  // Linux Signals & Systemd Failures
  // --------------------------------------------------------------------------
  OOM_KILLER: {
    id: 'linux_oom_killer',
    titleEn: 'Linux Kernel OOM-Killer Invoked (Out of Memory)',
    titleFa: 'فعال شدن OOM-Killer کرنل لینوکس بر اثر اتمام حافظه RAM',
    meaningEn:
      'The Linux kernel completely ran out of physical RAM and swap space and forcefully killed a process to prevent the entire OS from locking up.',
    meaningFa:
      'حافظه RAM و Swap سرور لینوکسی کاملاً پر شده و کرنل لینوکس برای جلوگیری از قفل شدن کامل سیستم، یک پروسس پرمصرف را به اجبار Kill کرده است.',
    likelyCausesEn: [
      'Memory leak in application/container or under-provisioned RAM / missing swapfile.',
      'Java/Node/Python heap limit exceeding host memory.',
    ],
    likelyCausesFa: [
      'نشت حافظه (Memory Leak) در سرویس/کانتینر یا کم بودن رم/نبود فضای Swap.',
      'تنظیم نبودن محدودیت حافظه (Heap/Cgroup) نسبت به رم واقعی سرور.',
    ],
    checklistEn: [
      'Check current memory/top RAM processes in Health tab (`free -h`, `ps aux --sort=-%mem`).',
      'Inspect killed service configuration, memory limits, or add swap / RAM.',
    ],
    checklistFa: [
      'میزان RAM آزاد و پروسس‌های پرمصرف را در تب سلامت سیستم بررسی کنید.',
      'محدودیت حافظه سرویس قربانی یا نیاز به افزایش RAM/Swap را تنظیم نمایید.',
    ],
    commands: ['free -h', 'dmesg -T | grep -i -E "oom|killed process" | tail -n 20'],
    actions: [ACTION_RESOURCES, ACTION_PROCESSES, ACTION_SERVICES],
  },

  SIGSEGV: {
    id: 'linux_sigsegv',
    titleEn: 'Linux Segmentation Fault (SIGSEGV / Signal 11)',
    titleFa: 'خطای دسترسی نامعتبر حافظه در لینوکس (SIGSEGV / Signal 11)',
    meaningEn:
      'A Linux binary attempted an invalid memory access and received Signal 11 (SIGSEGV) from the kernel, terminating immediately.',
    meaningFa:
      'یک برنامه در لینوکس به آدرس حافظه غیرمجاز دسترسی پیدا کرده و با سیگنال 11 (SIGSEGV) توسط کرنل متوقف شده است.',
    likelyCausesEn: [
      'Incompatible shared library (.so) upgrade, corrupted binary, or bug in native C/C++ daemon.',
      'Failing ECC/non-ECC RAM on physical server.',
    ],
    likelyCausesFa: [
      'ناسازگاری کتابخانه‌های اشتراکی (`.so`) پس از آپدیت یا باگ در فایل باینری برنامه.',
      'احتمال خطای سخت‌افزاری RAM در صورت وقوع روی چند سرویس متفاوت.',
    ],
    checklistEn: [
      'Check the faulting library (`.so`) in the log message and verify package integrity (`dpkg -V` / `rpm -V`).',
      'Inspect systemd service logs via `journalctl -xeu <service>` and check hardware memory errors if widespread.',
    ],
    checklistFa: [
      'نام کتابخانه (`.so`) داخل لاگ و سلامت پکیج نصب‌شده را بررسی کنید.',
      'وضعیت سرویس را در تب سرویس‌ها و لاگ `journalctl` کنترل نمایید.',
    ],
    actions: [ACTION_SERVICES, ACTION_EVENT_VIEWER],
  },

  SIGABRT: {
    id: 'linux_sigabrt',
    titleEn: 'Linux Process Abort (SIGABRT / Core Dump)',
    titleFa: 'توقف اضطراری و Core Dump برنامه در لینوکس (SIGABRT)',
    meaningEn:
      'A process explicitly called `abort()` due to a fatal assertion failure, double-free check in glibc, or unhandled panic.',
    meaningFa:
      'برنامه در لینوکس به دلیل Assertion ناموفق، خطای حافظه glibc یا خطای داخلی کنترل‌نشده با سیگنال SIGABRT متوقف شده است.',
    likelyCausesEn: ['Assertion failure, invalid configuration/permissions, or heap corruption detected by glibc.'],
    likelyCausesFa: ['خطای پیکربندی/دسترسی فایل، یا خرابی حافظه تشخیص‌داده‌شده توسط glibc.'],
    checklistEn: ['Check journalctl logs right before the abort timestamp and verify config files & disk space.'],
    checklistFa: ['لاگ‌های دقیقه‌های قبل از توقف را در `journalctl` و فضای خالی دیسک را بررسی کنید.'],
    actions: [ACTION_EVENT_VIEWER, ACTION_DISK_HEALTH, ACTION_SERVICES],
  },

  KERNEL_PANIC: {
    id: 'linux_kernel_panic',
    titleEn: 'Linux Kernel Panic / Oops / BUG',
    titleFa: 'خطای بحرانی کرنل لینوکس (Kernel Panic / Oops)',
    meaningEn:
      'The Linux kernel encountered an unrecoverable internal fault or kernel Oops.',
    meaningFa:
      'کرنل لینوکس با یک خطای سطح پایین غیرقابل‌جبران (Panic/Oops) مواجه شده است.',
    likelyCausesEn: ['Faulty kernel module/driver, corrupted filesystem, or failing hardware (CPU/RAM).'],
    likelyCausesFa: ['باگ ماژول کرنل/درایور، خرابی فایل‌سیستم یا ایراد سخت‌افزاری CPU/RAM.'],
    checklistEn: ['Review full kernel stack trace (`journalctl -k -p 0..3`) and consider booting previous known-good kernel if caused by a kernel upgrade.'],
    checklistFa: ['لاگ کامل کرنل (`journalctl -k`) را بررسی کرده و در صورت بروز بعد از آپدیت کرنل، نسخه کرنل قبلی را تست کنید.'],
    actions: [ACTION_EVENT_VIEWER, ACTION_RESOURCES],
  },

  LINUX_DISK_IO: {
    id: 'linux_disk_io_fs',
    titleEn: 'Linux Disk / Filesystem I/O Error (EXT4 / XFS / NVMe)',
    titleFa: 'خطای خواندن و نوشتن دیسک یا فایل‌سیستم لینوکس (I/O / EXT4 / XFS)',
    meaningEn:
      'The Linux kernel reported storage I/O failures or filesystem errors—which can switch filesystems into Read-Only mode.',
    meaningFa:
      'کرنل لینوکس خطای I/O روی دیسک یا فایل‌سیستم (EXT4/XFS/NVMe) ثبت کرده که ممکن است پارتیشن را به حالت Read-Only ببرد.',
    likelyCausesEn: ['Failing SSD/HDD, virtual disk datastore dropout, or filesystem metadata corruption.'],
    likelyCausesFa: ['خرابی دیسک فیزیکی، قطع ارتباط استوریج سرور مجازی یا خرابی فایل‌سیستم.'],
    checklistEn: [
      'Back up critical data immediately and inspect disk space / mount read-only status (`mount`, `df -h`).',
      'Run `smartctl -a` on physical drives and schedule `fsck` / `xfs_repair` offline.',
    ],
    checklistFa: [
      'بکاپ فوری تهیه کنید و وضعیت Mount و فضای دیسک‌ها را در تب دیسک‌ها چک نمایید.',
      'سلامت SMART دیسک را بررسی و در زمان مناسب `fsck` / `xfs_repair` را اجرا کنید.',
    ],
    commands: ['df -h', 'dmesg -T | grep -iE "i/o error|ext4-fs|xfs|nvme" | tail -n 25'],
    actions: [ACTION_DISK_HEALTH, ACTION_EVENT_VIEWER],
  },

  LINUX_MCE_HW: {
    id: 'linux_mce_hw',
    titleEn: 'Linux Hardware Machine Check Error (MCE)',
    titleFa: 'خطای سخت‌افزاری پردازنده یا حافظه در لینوکس (MCE)',
    meaningEn:
      'The hardware reported Machine Check Exceptions (CPU/Memory ECC errors) to the Linux kernel.',
    meaningFa:
      'سخت‌افزار سرور خطاهای سطح پایین پردازنده یا حافظه ECC را به کرنل لینوکس گزارش کرده است.',
    likelyCausesEn: ['ECC memory failures, CPU thermal throttling, or power supply instability.'],
    likelyCausesFa: ['خرابی ماژول رم ECC، دمای بیش‌ازحد پردازنده یا نوسان تغذیه سرور.'],
    checklistEn: ['Inspect hardware sensors / IPMI / BMC SEL logs and schedule RAM/CPU hardware inspection.'],
    checklistFa: ['لاگ سخت‌افزار سرور (IPMI/iLO/iDRAC) و دما/ماژول‌های RAM را بررسی نمایید.'],
    actions: [ACTION_EVENT_VIEWER, ACTION_RESOURCES],
  },

  SYSTEMD_FAILED: {
    id: 'linux_systemd_failed',
    titleEn: 'Failed Systemd Service Unit',
    titleFa: 'متوقف شدن یا خطای استارت سرویس Systemd در لینوکس',
    meaningEn:
      'One or more systemd service units entered the `failed` state.',
    meaningFa:
      'یک یا چند سرویس سیستمی در `systemd` در وضعیت `failed` قرار دارند و اجرا نشده‌اند.',
    likelyCausesEn: ['Invalid unit configuration, missing dependency/port conflict, or permission error.'],
    likelyCausesFa: ['خطای فایل کانفیگ سرویس، اشغال بودن پورت، نبود فایل وابسته یا مشکل دسترسی.'],
    checklistEn: [
      'Inspect the unit status and restart it from the Services & Startup tab if configuration is valid.',
      'Check `journalctl -xeu <unit>` for exact exit status details.',
    ],
    checklistFa: [
      'از تب سرویس‌ها وضعیت سرویس را بررسی و پس از رفع علت کانفیگ آن را Restart کنید.',
      'خروجی `journalctl -xeu <unit>` را برای علت دقیق توقف مطالعه کنید.',
    ],
    actions: [ACTION_SERVICES, ACTION_EVENT_VIEWER],
  },

  PKG_UPDATE_ERR: {
    id: 'linux_pkg_update_err',
    titleEn: 'Linux Package Manager / Update Error (APT / DNF / DPKG)',
    titleFa: 'خطا در مدیر بسته یا آپدیت سیستم لینوکس (APT / DNF)',
    meaningEn:
      'Package installation or OS update failed due to broken dependencies, repository timeout, or lock contention.',
    meaningFa:
      'نصب بسته یا بروزرسانی بسته‌ها به دلیل نقص پیش‌نیازها، قطعی مخزن (Repo) یا قفل بودن مدیر بسته ناموفق بوده است.',
    likelyCausesEn: ['Unreachable repo/DNS, broken dpkg state, or full `/boot` / `/` filesystem.'],
    likelyCausesFa: ['عدم دسترسی به مخزن/DNS، خرابی وضعیت dpkg یا پر بودن دیسک `/boot` / `/`.'],
    checklistEn: ['Check disk space on `/` and network/DNS connectivity before running `dpkg --configure -a`.'],
    checklistFa: ['فضای خالی دیسک و اتصال شبکه/DNS را چک کرده و سلامت بسته‌ها را ترمیم کنید.'],
    actions: [ACTION_DISK_HEALTH, ACTION_NETWORK_ADAPTERS],
  },
};

function getContextualModuleNote(
  culpritApp: string,
  faultingModule: string
): { en: string; fa: string; extraActions: HelpdeskReliabilityJumpAction[] } {
  const app = culpritApp.toLowerCase();
  const mod = faultingModule.toLowerCase();
  const extraActions: HelpdeskReliabilityJumpAction[] = [];
  const notesEn: string[] = [];
  const notesFa: string[] = [];

  if (/(nvwgf|nvlddmkm|atidxx|amdkmdag|igdum|igfx|d3d11|dxgi|opengl)/i.test(mod)) {
    notesEn.push(`Faulting module "${faultingModule}" is graphics/DirectX related—prioritize GPU driver update or disabling Hardware Acceleration.`);
    notesFa.push(`ماژول خطا («${faultingModule}») مرتبط با درایور گرافیک/DirectX است؛ آپدیت درایور کارت گرافیک یا غیرفعال‌سازی Hardware Acceleration را در اولویت بگذارید.`);
    extraActions.push(ACTION_DRIVERS_HARDWARE);
  } else if (/(ntdll|kernelbase|ucrtbase|msvcrt|vcruntime|msvcp)/i.test(mod)) {
    notesEn.push(`Faulting module "${faultingModule}" is a core Windows/C-runtime DLL—often triggered earlier by a 3rd-party plugin, AV hook, or VC++ Redistributable mismatch.`);
    notesFa.push(`ماژول «${faultingModule}» از کتابخانه‌های هسته‌ای ویندوز/C++ است که معمولاً توسط افزونه‌های جانبی، هوک آنتی‌ویروس یا خرابی VC++ Redistributable به خطا می‌افتد.`);
    extraActions.push(ACTION_SFC_DISM, ACTION_SECURITY_AV);
  } else if (/(clr|coreclr|mscor)/i.test(mod)) {
    notesEn.push(`Faulting module "${faultingModule}" belongs to the .NET runtime—inspect Event ID 1026 and repair .NET Framework/Runtime.`);
    notesFa.push(`ماژول «${faultingModule}» متعلق به موتور اجرای .NET است؛ رویداد 1026 را چک کرده و .NET Runtime را تعمیر کنید.`);
  }

  if (/(outlook|winword|excel|powerpnt|mso)/i.test(app + ' ' + mod)) {
    notesEn.push(`Microsoft Office crash detected (${culpritApp})—test in Safe Mode (\`/safe\`) to rule out COM Add-ins or corrupt OST/PST.`);
    notesFa.push(`کرش نرم‌افزار آفیس (${culpritApp}) شناسایی شد؛ برای بررسی تداخل افزونه‌های COM یا خرابی فایل OST/پروفایل، برنامه را با \`/safe\` تست کنید.`);
    extraActions.push(ACTION_PROGRAMS);
  } else if (/(chrome|msedge|firefox|teams|slack|code)/i.test(app)) {
    notesEn.push(`Browser/Electron app (${culpritApp})—corrupt cache, GPU acceleration, or excessive tab RAM usage are common triggers.`);
    notesFa.push(`برنامه مرورگر/الکترون (${culpritApp})؛ خرابی کش، شتاب‌دهنده گرافیکی یا مصرف بالای RAM از علل متداول است.`);
    extraActions.push(ACTION_RESOURCES);
  } else if (/explorer\.exe/i.test(app)) {
    notesEn.push(`Windows Explorer crash often stems from a third-party Shell Extension (archive, PDF, or cloud sync) or corrupt Start/Shell files.`);
    notesFa.push(`کرش Explorer.exe اغلب ناشی از Shell Extensionهای جانبی (فایل‌منیجر/ابری/PDF) یا خرابی فایل‌های پوسته ویندوز است.`);
    extraActions.push(ACTION_SFC_DISM);
  }

  return {
    en: notesEn.join(' '),
    fa: notesFa.join(' '),
    extraActions,
  };
}

function dedupeActions(list: HelpdeskReliabilityJumpAction[]): HelpdeskReliabilityJumpAction[] {
  const seen = new Set<string>();
  const out: HelpdeskReliabilityJumpAction[] = [];
  for (const act of list) {
    const key = `${act.tab}::${act.sectionId}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(act);
    }
  }
  return out;
}

export function resolveReliabilityCodeAdvice(input: ReliabilityAdviceInput): HelpdeskReliabilityAdvice {
  const code = String(input.normalizedCode || '').trim();
  const codeLower = code.toLowerCase();
  const codeUpper = code.toUpperCase();
  const app = input.culpritApp || 'Component';
  const mod = input.faultingModule || '';
  const ctx = getContextualModuleNote(app, mod);

  // 1. Direct normalized dictionary match
  const directMatch =
    STATIC_CODE_KB[codeLower] ||
    STATIC_CODE_KB[codeUpper] ||
    // Map normalized WHEA / Disk / Storage / SCM prefix patterns
    (/^DISK_(11|51|153)$/i.test(codeUpper)
      ? {
          id: 'win_disk_io_retry',
          titleEn: `Storage Controller Timeout / Disk I/O Retry (${codeUpper})`,
          titleFa: `تاخیر یا خطای ارتباط کنترلر با دیسک (${codeUpper})`,
          meaningEn: 'The disk or storage controller failed to respond promptly, causing system stutters, freezes, or I/O retries.',
          meaningFa: 'هارد یا کنترلر دیسک به موقع به درخواست خواندن/نوشتن پاسخ نداده و موجب فریز لحظه‌ای و تلاش مجدد I/O شده است.',
          likelyCausesEn: [
            'Loose SATA cable, failing SSD/HDD controller, or outdated StorAHCI/StorNVMe/chipset driver.',
          ],
          likelyCausesFa: [
            'شل بودن یا خرابی کابل SATA، ضعف کنترلر SSD/HDD یا قدیمی بودن درایور چیپ‌ست/NVMe.',
          ],
          checklistEn: [
            'Inspect Disk Usage & Health in Disks tab and prepare an immediate backup if frequency rises.',
            'Update motherboard chipset and storage controller drivers.',
          ],
          checklistFa: [
            'سلامت دیسک‌ها را بررسی کرده و در صورت تداوم خطا بکاپ بگیرید.',
            'درایور چیپ‌ست و کنترلر ذخیره‌سازی (AHCI/NVMe) را آپدیت کنید.',
          ],
          actions: [ACTION_DISK_HEALTH, ACTION_DRIVERS_HARDWARE, ACTION_EVENT_VIEWER],
        }
      : /^(STORAHCI|STORNVME|NVME|PARTMGR|VOLSNAP)_/i.test(codeUpper)
      ? {
          id: 'win_storage_controller_err',
          titleEn: `Storage Bus / Volume Subsystem Error (${codeUpper})`,
          titleFa: `خطای زیرسیستم ذخیره‌سازی و کنترلر دیسک (${codeUpper})`,
          meaningEn: 'The storage bus driver or volume manager recorded an operational fault on one of the endpoint drives.',
          meaningFa: 'درایور باس ذخیره‌سازی یا مدیریت حجم دیسک روی یکی از درایوهای سیستم خطای عملیاتی ثبت کرده است.',
          likelyCausesEn: ['Storage driver/firmware bug, NVMe power-state dropout, or degrading disk hardware.'],
          likelyCausesFa: ['باگ درایور یا فیرم‌ور SSD/NVMe، قطعی لحظه‌ای در مدیریت مصرف برق دیسک یا ضعف سخت‌افزار.'],
          checklistEn: [
            'Back up vital files and inspect Disk Health + Driver versions.',
          ],
          checklistFa: [
            'از اطلاعات مهم بکاپ گرفته و سلامت دیسک و نسخه درایورهای استوریج را بررسی کنید.',
          ],
          actions: [ACTION_DISK_HEALTH, ACTION_DRIVERS_HARDWARE],
        }
      : /^NTFS_/i.test(codeUpper)
      ? STATIC_CODE_KB['NTFS_55']
      : /^WHEA_(19|47)$/i.test(codeUpper)
      ? STATIC_CODE_KB['WHEA_18']
      : /^SCM_\d+$/i.test(codeUpper)
      ? {
          id: 'win_scm_service_failure',
          titleEn: `Windows Service Unexpected Termination / Failure (${codeUpper})`,
          titleFa: `توقف ناگهانی یا خطای راه‌اندازی سرویس ویندوز (${codeUpper})`,
          meaningEn: `Service Control Manager reported that service "${app}" crashed or failed to start cleanly.`,
          meaningFa: `مدیریت سرویس‌های ویندوز (SCM) گزارش کرده سرویس «${app}» به‌طور ناگهانی متوقف شده یا نتوانسته اجرا شود.`,
          likelyCausesEn: [
            'Damaged service binary or missing dependent Windows service.',
            'Changed service logon account password or insufficient permissions.',
            'Memory/crash inside the service executable.',
          ],
          likelyCausesFa: [
            'خرابی فایل اجرایی سرویس یا متوقف بودن یکی از سرویس‌های پیش‌نیاز آن.',
            'تغییر رمز اکانت لاگین سرویس یا نقص دسترسی.',
            'کرش داخلی در فایل اجرایی سرویس.',
          ],
          checklistEn: [
            `Open Services & Startup tab and verify status, startup type, and dependencies of "${app}".`,
            'Inspect preceding Application Error (1000) or .NET Runtime (1026) events matching the service binary.',
          ],
          checklistFa: [
            `در تب سرویس‌ها و Startup وضعیت، نوع اجرا و وابستگی‌های سرویس «${app}» را بررسی و مجدد Start کنید.`,
            'بررسی کنید آیا هم‌زمان با توقف سرویس، خطای 1000 یا 1026 برای آن ثبت شده است.',
          ],
          actions: [ACTION_SERVICES, ACTION_EVENT_VIEWER, ACTION_SFC_DISM],
        }
      : /^DOTNET_/i.test(codeUpper)
      ? STATIC_CODE_KB['0xe0434352']
      : undefined);

  if (directMatch) {
    const meaningEn = ctx.en ? `${directMatch.meaningEn} ${ctx.en}` : directMatch.meaningEn;
    const meaningFa = ctx.fa ? `${directMatch.meaningFa} ${ctx.fa}` : directMatch.meaningFa;
    return {
      matchedRuleId: directMatch.id,
      isKnownCode: true,
      titleEn: directMatch.titleEn,
      titleFa: directMatch.titleFa,
      meaningEn,
      meaningFa,
      likelyCausesEn: directMatch.likelyCausesEn,
      likelyCausesFa: directMatch.likelyCausesFa,
      troubleshootingChecklistEn: directMatch.checklistEn,
      troubleshootingChecklistFa: directMatch.checklistFa,
      remediationCommands: directMatch.commands || [],
      suggestedActions: dedupeActions([...ctx.extraActions, ...directMatch.actions]),
    };
  }

  // 2. Prefix / Family Rules (unlisted 0x8007/0x8024/0x800f/0xc000/0xc1900xxx)
  if (/^0x8007[0-9a-f]{4}$/i.test(codeLower) || /^0x8024[0-9a-f]{4}$/i.test(codeLower) || /^0x800f[0-9a-f]{4}$/i.test(codeLower) || /^0xc1900[0-9a-f]{3}$/i.test(codeLower)) {
    return {
      matchedRuleId: 'win_wu_generic_hresult',
      isKnownCode: true,
      titleEn: `Windows Update / Servicing HRESULT Error (${code})`,
      titleFa: `کد خطای آپدیت ویندوز یا نصب بسته (${code})`,
      meaningEn:
        `Windows returned HRESULT ${code} during update staging, component servicing, or installer execution on "${app}".`,
      meaningFa:
        `ویندوز هنگام دریافت، آماده‌سازی یا نصب آپدیت روی «${app}» کد خطای سیستمی ${code} را بازگردانده است.`,
      likelyCausesEn: [
        'Corrupted SoftwareDistribution download cache or CBS/WinSxS servicing files.',
        'WSUS/Proxy connectivity block, low disk space, or third-party antivirus interference.',
      ],
      likelyCausesFa: [
        'خرابی کش دانلود آپدیت (SoftwareDistribution) یا فایل‌های مخزن ویندوز (WinSxS).',
        'اختلال شبکه/WSUS/پروکسی، کمبود فضای درایو C یا تداخل آنتی‌ویروس.',
      ],
      troubleshootingChecklistEn: [
        'Verify free space on C: drive and check Network/Proxy/WSUS settings.',
        'Run DISM /RestoreHealth and sfc /scannow in Maintenance tab, then retry Windows Update.',
      ],
      troubleshootingChecklistFa: [
        'فضای خالی درایو C و تنظیمات شبکه/پروکسی/WSUS را بررسی کنید.',
        'در تب تعمیر سیستم دستور DISM /RestoreHealth و sfc /scannow را اجرا و آپدیت را مجدد تست نمایید.',
      ],
      remediationCommands: ['DISM /Online /Cleanup-Image /RestoreHealth', 'sfc /scannow'],
      suggestedActions: dedupeActions([ACTION_WINDOWS_UPDATES, ACTION_SFC_DISM, ACTION_TEMP_CLEANUP]),
    };
  }

  if (/^0x00000[0-9a-f]{3}$/i.test(codeLower) && (input.category === 'os_bsod_power' || input.codeKind === 'bugcheck_stop')) {
    return {
      matchedRuleId: 'win_bsod_stop_generic',
      isKnownCode: true,
      titleEn: `Windows Kernel Stop Code / BSOD (${code})`,
      titleFa: `کد توقف بحرانی هسته ویندوز / صفحه آبی (${code})`,
      meaningEn:
        `Windows experienced a kernel-mode BugCheck Stop Error (${code})${mod ? ` referencing module ${mod}` : ''}. Inspect C:\\Windows\\Minidump and correlated System events.`,
      meaningFa:
        `هسته ویندوز دچار خطای توقف صفحه آبی (${code})${mod ? ` با اشاره به ماژول ${mod}` : ''} شده است. فایل‌های Minidump و رویدادهای System مرتبط را بررسی کنید.`,
      likelyCausesEn: [
        'Incompatible or corrupted device driver (GPU, Network, Storage, or AV filter).',
        'Failing physical RAM or NVMe/SATA storage drop.',
      ],
      likelyCausesFa: [
        'درایور ناسازگار یا معیوب (گرافیک، شبکه، دیسک یا آنتی‌ویروس).',
        'خرابی فیزیکی RAM یا قطعی ارتباط دیسک.',
      ],
      troubleshootingChecklistEn: [
        'Update hardware drivers and verify there are no Device Manager errors.',
        'Run Windows Memory Diagnostic and SFC / DISM.',
      ],
      troubleshootingChecklistFa: [
        'درایورهای سخت‌افزاری و وضعیت Device Manager را بررسی و بروزرسانی کنید.',
        'تست سلامت حافظه RAM و دستورات SFC / DISM را اجرا نمایید.',
      ],
      remediationCommands: [],
      suggestedActions: dedupeActions([ACTION_EVENT_VIEWER, ACTION_DRIVERS_HARDWARE, ACTION_SFC_DISM]),
    };
  }

  // 3. Category-based smart fallback (never returns empty/generic fluff)
  const fallbackActionsMap: Record<HelpdeskAdvisorCategory, HelpdeskReliabilityJumpAction[]> = {
    app_crash: [ACTION_PROGRAMS, ACTION_EVENT_VIEWER, ACTION_SFC_DISM],
    app_hang: [ACTION_PROCESSES, ACTION_RESOURCES, ACTION_DISK_HEALTH],
    os_bsod_power: [ACTION_EVENT_VIEWER, ACTION_DRIVERS_HARDWARE, ACTION_SFC_DISM],
    hardware_disk: [ACTION_DISK_HEALTH, ACTION_DRIVERS_HARDWARE, ACTION_EVENT_VIEWER],
    update_install: [ACTION_WINDOWS_UPDATES, ACTION_SFC_DISM, ACTION_TEMP_CLEANUP],
    service_failure: [ACTION_SERVICES, ACTION_EVENT_VIEWER, ACTION_SFC_DISM],
  };

  const categoryTitles: Record<HelpdeskAdvisorCategory, { en: string; fa: string }> = {
    app_crash: { en: `Application Crash Signature (${code})`, fa: `امضای خطای کرش برنامه (${code})` },
    app_hang: { en: `Application Hang / Freeze (${code})`, fa: `خطای هنگ و توقف برنامه (${code})` },
    os_bsod_power: { en: `OS Critical Crash / Power Event (${code})`, fa: `رویداد بحرانی سیستم‌عامل یا برق (${code})` },
    hardware_disk: { en: `Hardware / Storage / Driver Fault (${code})`, fa: `خطای سخت‌افزار، دیسک یا درایور (${code})` },
    update_install: { en: `Update / Package Installation Failure (${code})`, fa: `خطای نصب آپدیت یا بسته نرم‌افزاری (${code})` },
    service_failure: { en: `System Service Failure (${code})`, fa: `خطا و توقف سرویس سیستمی (${code})` },
  };

  const provStr = input.providers.join(', ') || (input.osFamily === 'linux' ? 'systemd/journalctl' : 'Windows Log');

  return {
    matchedRuleId: `category_fallback_${input.category}`,
    isKnownCode: false,
    titleEn: categoryTitles[input.category].en,
    titleFa: categoryTitles[input.category].fa,
    meaningEn: `Recorded real reliability signature "${code}" from ${provStr} affecting "${app}"${mod ? ` (module: ${mod})` : ''}.${ctx.en ? ` ${ctx.en}` : ''}`,
    meaningFa: `رویداد واقعی با کد «${code}» از منبع ${provStr} برای «${app}»${mod ? ` (ماژول: ${mod})` : ''} ثبت شده است.${ctx.fa ? ` ${ctx.fa}` : ''}`,
    likelyCausesEn: [
      `Software/service defect or missing runtime dependency in "${app}".`,
      'Corrupted user cache, configuration file, or conflicting security/driver module.',
    ],
    likelyCausesFa: [
      `نقص یا باگ در نرم‌افزار/سرویس «${app}» یا فایل‌های وابسته آن.`,
      'خرابی فایل پیکربندی/کش کاربر یا تداخل ماژول‌های جانبی.',
    ],
    troubleshootingChecklistEn: [
      'Review the full raw occurrence message and timestamp correlation inside Event Viewer.',
      'Verify service status, disk health, and repair/update the affected component.',
    ],
    troubleshootingChecklistFa: [
      'متن کامل رویداد و خطاهای هم‌زمان قبل و بعد از آن را در بخش Event Viewer بررسی کنید.',
      'سلامت دیسک، وضعیت سرویس و آپدیت/تعمیر نرم‌افزار یا سرویس هدف را کنترل نمایید.',
    ],
    remediationCommands: [],
    suggestedActions: dedupeActions([...ctx.extraActions, ...fallbackActionsMap[input.category]]),
  };
}
