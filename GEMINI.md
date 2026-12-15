# AI Coding Agent Directives & Mandatory Rules (قوانین و دستورالعمل‌های اجباری هوش مصنوعی)

> [!CRITICAL]
> **قانون قطعی و اجباری تغییر و ارتقای نسخه در هر تغییر (MANDATORY VERSION BUMPING RULE)**
> **هر هوش مصنوعی یا توسعه‌دهنده‌ای که در این پروژه تغییری ایجاد می‌کند، موظف است نسخه برنامه (Version) را بر اساس اندازه و نوع تغییر ارتقا دهد.**
> 
> Any AI agent or developer making ANY change in this codebase MUST increment the application version based on the size and type of the change before committing and completing the task.

---

## 1. قوانین تعیین شماره نسخه (Semantic Versioning Rules)

شماره نسخه پروژه از استاندارد `MAJOR.MINOR.PATCH` پیروی می‌کند:

1. **PATCH (`x.y.Z + 1`) - تغییرات کوچک و رفع باگ (Bugfixes & Minor Tweaks)**:
   - رفع باگ‌ها و مشکلات عملکردی جزئی (Bug fixes)
   - بهبودهای استایل، رنگ‌بندی، تایپوگرافی یا فاصله‌ها (CSS/UI styling adjustments)
   - رفع خطاهای تایپی و ترجمه (Typo & localization fixes)
   - *مثال*: ارتقا از `1.16.0` به `1.16.1`

2. **MINOR (`x.Y + 1.0`) - قابلیت‌ها و فیچرهای جدید (New Features & Modules)**:
   - افزودن فیچر، کامپوننت، ویو یا مدال جدید (New feature / component / modal)
   - افزودن پروتکل یا درایورهای جدید (مانند پروتکل‌های جدید VPN، ماژول‌های تجهیزات)
   - توسعه و ارتقای چشمگیر در منطق کاری یا ابزارهای نرم‌افزار
   - ریست شدن بخش PATCH به صفر (مانند `1.16.x` به `1.17.0`)
   - *مثال*: ارتقا از `1.16.4` به `1.17.0`

3. **MAJOR (`X + 1.0.0`) - تغییرات ساختاری بنیادین و بازنویسی اساسی (Breaking Changes)**:
   - بازنویسی کامل معماری نرم‌افزار یا بخش اعظمی از سیستم
   - تغییرات ساختاری که با نسخه‌های پیشین ناسازگار است
   - ریست شدن بخش‌های MINOR و PATCH به صفر
   - *مثال*: ارتقا از `1.x.x` به `2.0.0`

---

## 2. فایل‌هایی که در هر ارتقای نسخه باید همگام‌سازی شوند (Mandatory Files to Update)

هنگام اعمال هر تغییر، دو فایل زیر **حتماً و بدون استثنا** باید همگام شوند:

### الف) فایل `/package.json`:
فیلد `"version"` باید به شماره نسخه جدید به‌روزرسانی شود:
```json
{
  "name": "nettopology",
  "version": "1.16.0",
  ...
}
```

### ب) فایل `/src/version.ts`:
1. مقدار ثابت `APP_VERSION` تغییر یابد:
   ```typescript
   export const APP_VERSION = '1.16.0';
   ```
2. یک آبجکت جدید از نوع `ReleaseNote` در ابتدای آرایه `RELEASE_HISTORY` ثبت شود شامل:
   - `version`: شماره نسخه جدید (مطابق با `package.json`)
   - `releaseDate`: تاریخ انتشار به فرمت `YYYY-MM-DD`
   - `type`: یکی از مقادیر `'major' | 'minor' | 'patch'`
   - `title`: عنوان تغییر به زبان فارسی
   - `title_en`: عنوان تغییر به زبان انگلیسی
   - `changes`: لیست تغییرات و جزئیات اعمال شده به زبان فارسی
   - `changes_en`: لیست تغییرات و جزئیات اعمال شده به زبان انگلیسی

---

## 3. چک‌لیست اعتبارسنجی قبل از کامیت (Pre-Commit Validation)
قبل از ارسال کامیت و پوش:
1. اجرای `tsc --noEmit` یا `npm run lint` جهت اطمینان از صحت انواع و عدم خطای تایپ اسکریپت
2. ساخت پروژه بدون خطا (`npm run build`)
3. درج شماره نسخه یا تگ متعارف در پیام کامیت، برای مثال:
   `feat(vpn): add full mikrotik vpn suite (v1.16.0)`
   یا
   `fix(sidebar): resolve child accordion collapse (v1.16.1)`

---

## 4. قانون قطعی رعایت کامل زبان انتخابی و چندزبانگی (Mandatory Strict i18n & Localization Rule)

> [!CRITICAL]
> **قانون ممنوعیت نمایش متن فارسی در حالت انگلیسی (NO PERSIAN TEXT IN ENGLISH MODE)**
> وقتی زبان پنل روی انگلیسی (`en`) تنظیم است، **هیچ متنی** (پیام‌ها، عناوین، اعلان‌ها، کارت‌ها، لاگ‌ها، متن‌های آپدیت، وضعیت‌ها و دکمه‌ها) نباید به زبان فارسی نمایش داده شود مگر اینکه زبان پنل صراحتاً فارسی (`fa`) باشد.
> تمامی پیام‌ها، خطاها، توضیحات ریلیز، پیام‌های مدال، نوتیفیکیشن‌ها و پاپ‌آپ‌ها باید صددرصد وابسته به زبان فعال پنل (`language` / `isEn`) باشند:
> - اگر زبان انگلیسی است (`isEn === true`): تمامی متون، تایتل‌ها، توضیحات و لاگ‌ها باید به انگلیسی نمایش داده شوند و برای داده‌های نسخه از فیلدهای `title_en` و `changes_en` استفاده شود.
> - اگر زبان فارسی است: از متون فارسی (`title` و `changes`) استفاده شود.
> - نوشتن پیام‌های هاردکدشده یا فالبک‌های صرفاً فارسی بدون شرط زبان اکیداً ممنوع است.

---

## 5. قانون قطعی پشتیبانی از قابلیت مینیمایز در تمامی مودال‌ها (Mandatory Universal Modal Minimization Rule)

> [!CRITICAL]
> **قانون تجهیز هر مودال به دکمه و امکان مینیمایز (UNIVERSAL MODAL MINIMIZE RULE)**
> هر مودالی که در این برنامه باز می‌شود یا در آینده ایجاد می‌گردد، **باید حتماً امکان مینیمایز شدن (Minimize) داشته باشد**:
> 1. دکمه مینیمایز (`Minus` از کتابخانه `lucide-react`) باید در هدر کنار دکمه بستن (`X`) قرار گیرد.
> 2. با زدن دکمه مینیمایز، مودال بسته شده اما استیت آن حفظ می‌گردد و تب آن در نوار داک پایین صفحه (`ToolsDock`) در کنار سایر تب‌ها می‌نشیند (بدون افتادن روی یکدیگر).
> 3. در صورت افزایش تعداد تب‌ها یا پر شدن عرض صفحه، تب‌ها به طور خودکار قابل دسته‌بندی (`tools`, `device`, `terminal`, `system`, `config`) و فیلتر کردن هستند.
> 4. توسعه‌دهندگان باید دستورالعمل مندرج در `MODAL_GUIDELINES.md` را در طراحی هر مودال جدید رعایت کنند.

---

## 6. قانون قطعی ارسال و پوش مستقیم به برنچ مستر (Mandatory Push to Master Branch Rule)

> [!CRITICAL]
> **قانون ارسال همیشگی تغییرات به برنچ master (ALWAYS PUSH TO MASTER BRANCH)**
> تمام کامیت‌ها و پوش‌های گیت در این پروژه باید **همیشه و منحصراً بر روی برنچ `master`** انجام و ارسال شوند (`git push origin master`).
> برنچ پیش‌فرض و اصلی ریپازیتوری `master` است و هرگونه پوش یا فعال‌سازی شاخه‌های متفرقه بدون هدایت به `master` اکیداً ممنوع است.

---

## 7. قانون قطعی و جامع استاندارد ساخت تمامی مودال‌ها (Mandatory Universal Modal Architectural Standards)

> [!CRITICAL]
> **قانون الزامی و تخطی‌ناپذیر ساخت و پیاده‌سازی مودال‌ها (UNIVERSAL MODAL SPECIFICATION RULE)**
> هر مودالی که در این برنامه ساخته شده یا در آینده ایجاد می‌گردد، **باید حتماً و بدون استثنا تمامی ۵ شرط زیر را دارا باشد**:
> 
> 1. **دکمه‌های سه‌گانه کنترلی هدر (بستن، مینیمایز، تمام‌صفحه)**:
>    - در هدر هر مودال (در بخش دکمه‌های کنترل بالا) باید هر ۳ دکمه تعبیه شوند:
>      - دکمه بستن (`Close` - آیکون `X`)
>      - دکمه مینیمایز (`Minimize` - آیکون `Minus`) برای ارسال و نگهداری تب در نوار ابزار پایین (`ToolsDock`)
>      - دکمه تمام‌صفحه و خروج از آن (`Fullscreen / Exit Fullscreen` - آیکون‌های `Maximize2` و `Minimize2` با استیت `isMaximized`)
> 
> 2. **رفتار دقیق لبه، حفظ حریم همیشگی فوتر و اولویت مطلق منو و تمامی مودال‌های ابزارها (Strict Universal Footer Clearance & Tools Modals Super-Priority)**:
>    - **حفظ مرز فوتر در تمامی حالات (بزرگ‌نمایی و عادی)**: کادر بیرونی، پوشش پس‌زمینه (overlay) و کانتینر مودال چه در حالت عادی و چه در حالت تمام‌صفحه (`isMaximized`) باید **دقیقاً تا لبه بالایی فوتر (فاصله `bottom-8` از پایین صفحه)** مهار شود (`fixed top-0 left-0 right-0 bottom-8 z-[9999]`).
>    - مودال و بک‌دراپ آن به هیچ عنوان نباید روی فوتر، اطلاعات تلمتری شبکه، دکمه‌های وضعیت یا نوار داک پایین (`ToolsDock`) بیفتد یا آن را تیره و غیرقابل کلیک نماید؛ فوتر همیشه باید آزاد، روشن و کلیک‌پذیر باشد.
>    - **اولویت مطلق منوی ابزارها (Tools Menu Above All Modals)**: هنگامی که منوی ابزارها (`NetworkToolsMenu`) از دکمه `tools` در فوتر باز می‌شود، باید **بالاتر از تمامی مودال‌ها و پنجره‌ها (حتی ترمینال و فایل اکسپلورر در حالت تمام‌صفحه)** باز شود. این منو باید مستقیماً با `createPortal` در `document.body` و با لایه فوقانی `z-[999999]` رندر شود تا هیچ پنجره یا مودالی نتواند روی آن قرار گیرد.
>    - **قانون قطعی برتری لایه‌ای تمامی مودال‌های ابزارها بر کل پنجره‌ها (Tools Modals Above All Windows)**:
>      - تمامی مودال‌های ابزارهای شبکه (شامل `IpSubnetModal`, `PasswordGeneratorModal`, `PortScannerModal`, `DnsUtilitiesModal`, `TracerouteModal`, `CertLookupModal`, `HeaderAnalyzerModal`, `UpsCalculatorModal`, `HostCheckerModal`, `PasswordVaultModal` و هر مودال ابزار جدیدی که در آینده توسعه یابد) **باید همواره و بدون استثنا بالاتر از تمامی مودال‌ها و پنجره‌ها (شامل کاوشگر فایل `LinuxFileExplorerModal`، ترمینال لینوکس `LinuxTerminalModal`، ترمینال چندگانه `MultiTerminalWorkspace`، ترمینال میکروتیک، ریموت دسکتاپ و پنجره‌های تنظیمات سرور و تجهیزات)** باز شوند و به هیچ وجه نباید زیر آنها قرار گیرند.
>      - **معماری رندرینگ پورتال و سلسله‌مراتب z-index الزامی برای ابزارها**:
>        ۱. هر مودال ابزار باید مستقیماً با `createPortal(..., document.body)` در ریشه سند رندر شود تا در هیچ Stacking Context یا والد با overflow محدودکننده محبوس نگردد.
>        ۲. لایه z-index پایه تمام مودال‌های ابزارها باید روی **`z-[999990]`** تنظیم شود تا بالاتر از پنجره‌های سرور و ترمینال (`z-[9999]` و کادرهای داخلی `z-[99999]`) قرار گیرد.
>        ۳. پنجره‌ها و دیالوگ‌های داخلی درون ابزارها (مانند پیش‌نمایش کد در مبدل سرتیفیکیت یا تایید رمز در ولت) روی **`z-[999995]`** تنظیم شوند.
>        ۴. نوار داک ابزارها (`ToolsDock`) روی **`z-[999995]`** و پاپ‌اور منوی آن روی **`z-[1000000]`** قرار دارد.
>        ۵. منوی ابزارها (`NetworkToolsMenu`) که از دکمه فوتر باز می‌شود با لایه **`z-[999999]`** بر فراز تمام پنجره‌ها باز می‌گردد.
>        ۶. کادرهای راهنمای Info (`FieldInfoTooltip`) همواره روی لایه **`z-[1000005]`** قرار می‌گیرند تا روی همه المان‌ها شناور باشند.
>      - تعریف هرگونه مودال سرور، ترمینال، دستگاه یا صفحه عادی با لایه z-index بزرگتر از `99999` که باعث پوشاندن مودال‌های ابزارها شود، اکیداً ممنوع و نقض صریح معماری سیستم محسوب می‌شود.
> 
> 3. **انطباق کامل با تم تیره و تم روشن (Theme Adaptability & Strict Contrast)**:
>    - ظاهر مودال و اجزای داخلی آن باید با تم فعال پنل (تیره یا روشن) ۱۰۰٪ همخوانی داشته باشند (`isLightMode`).
>    - **در تم تیره**: استفاده از پس‌زمینه‌های تیره و مات (`bg-slate-950` یا `bg-slate-900`)، کادرهای مرزی ملایم (`border-slate-800` یا `border-cyan-500/30`)، و متون سفید/روشن باکنتراست بالا (`text-slate-100` / `text-white`).
>    - **در تم روشن**: استفاده از پس‌زمینه‌های روشن، بدون کدورت یا تیرگی زننده (`bg-slate-50` یا `bg-white`)، کادرهای تفکیک‌شده (`border-slate-200`)، و متون خوانا با بالاترین کنتراست ارگونومیک (`text-slate-800` / `text-slate-900`).
> 
> 4. **همگام‌سازی صددرصدی با زبان فعال پنل (Strict Bilingual i18n)**:
>    - زبان تمامی متون، عناوین، برچسب‌ها، دکمه‌ها، اعلان‌ها و توضیحات داخل مودال باید دقیقاً بر اساس زبان انتخابی پنل (`language` / `isEn`) تنظیم شود.
>    - در حالت انگلیسی (`isEn === true`)، نمایش هرگونه متن یا کاراکتر فارسی اکیداً ممنوع است.
>    - در حالت فارسی (`isEn === false`)، تمام متون باید کاملاً به فارسی روان و خوانا باشد.
> 
> 5. **تجهیز آیتم‌ها به کادر راهنمای Info با ساختار سه‌گانه و جلوگیری قطعی از خروج از صفحه (Boundary-Safe 3-Part Field Info Tooltip)**:
>    - کنار آیتم‌ها، گزینه‌ها و فیلدهای تنظیماتی باید دکمه/آیکون Info وجود داشته باشد که شامل ۳ بخش مجزا و شفاف باشد:
>      - **این چیست؟ (What is it?)**: تعریف مختصر و شفاف مفهوم یا فیلد.
>      - **چرا لازم است؟ (Why is it needed?)**: علت الزام یا کاربرد مهندسی آن در شبکه.
>      - **مثال کاربردی (Practical Example / Recommended Value)**: نمونه مقدار استاندارد یا سناریوی واقعی.
>    - **جلوگیری از خروج از کادر (4-Way Boundary Clamping)**: تمامی پاپ‌آپ‌های بازشونده Info باید با `createPortal` در `document.body` رندر شده و دارای الگوریتم سنجش موقعیت و چرخش خودکار (Auto-Flip) باشند تا از هیچ‌یک از ۴ جهت صفحه (بالا، پایین، چپ و راست) از کادر مانیتور یا پنجره خارج یا بریده نشوند (حفظ حداقل ۱۲ پیکسل فاصله ایمن از هر لبه).

---

## 8. Absolute Prohibition of Fake or Simulated Data (No Fake/Simulated Data — Ever)

> [!CRITICAL]
> **ABSOLUTE PROHIBITION ON MOCK, FAKE, OR SIMULATED DATA**
> Every component or module in this panel that communicates with or represents a real device (switches, routers, firewalls, Linux servers, Windows servers) — whether over SSH, Telnet, WinBox, RDP, VNC, SNMP, REST API, or any other protocol — **MUST ALWAYS AND ONLY** display authentic, live data received directly from the physical or virtual target device.
> 
> 1. **Zero Fake Generation**: Generating, mocking, synthesizing, simulating, hardcoding, or rendering any form of "plausible-looking fake data" in place of genuine device output is **STRICTLY AND UNCONDITIONALLY FORBIDDEN**. This applies under all circumstances, even as a temporary fallback to prevent a blank or unpopulated screen.
> 2. **Failure Transparency**: If real device data is unreachable or delayed (e.g., due to network timeout, authentication rejection, connection drop, protocol negotiation failure, or device offline status), the application must display an authentic loading state or an explicit, accurate error message (e.g., `"No response from device"`, `"Connection timed out"`, `"SSH authentication failed"`). Never mask or substitute connection failures with fake telemetry, mock logs, or simulated responses.

---

## 9. Claim "Resolved" Only After Real Testing with Concrete Proof (Evidence-Based Resolution)

> [!CRITICAL]
> **EMPIRICAL PROOF REQUIRED FOR ANY RESOLUTION CLAIM**
> No defect, bug, regression, or requested capability shall EVER be declared or announced as "Resolved", "Fixed", or "Completed" unless verified through actual testing in the real execution environment, accompanied by tangible empirical proof.
> 
> 1. **Tangible Evidence**: Proof must consist of actual runtime execution logs, real command output, terminal captures, or verifiable runtime behavior — not theoretical speculation.
> 2. **No Theoretical Assumptions**: Theoretical reasoning explaining "why this fix should work" does NOT qualify as verification.
> 3. **Honesty Regarding Environment Constraints**: If real-world testing cannot be performed from inside the execution environment (e.g., due to isolated container boundaries, network sandboxing, or absent physical hardware), the AI agent MUST explicitly and honestly declare that it could not be tested against real hardware and request the user to test and verify — rather than claiming or assuming it works.

---

## 10. Strict Zero-Regression Mandate (No Regression on Existing Working Capabilities)

> [!CRITICAL]
> **PRESERVE ALL EXISTING WORKING FUNCTIONALITY**
> Any new fix, refactoring, or feature addition must not break, degrade, or regress any feature, workflow, or code path that was previously working.
> 
> 1. **Shared Logic Impact Assessment**: When a fix requires altering shared code or infrastructure used across multiple areas (e.g., SSH connection logic, WebSocket tunnels, authentication managers, state stores, or modal docking mechanics), the developer or AI agent must thoroughly evaluate, verify, and report the impact across all dependent modules before applying the change.
> 2. **Preserve Surrounding Workflows**: Fixing one specific edge case must never compromise adjacent or broader system capabilities.

---

## 11. Atomic Commits, Granular Pushes & Mandatory Versioning per Independent Item

> [!CRITICAL]
> **SEPARATE COMMIT AND PUSH PER INDEPENDENT ITEM**
> When a user request comprises multiple independent bugs, features, or tasks, each distinct item **MUST** be committed and pushed separately to the `master` branch (`git commit` followed by `git push origin master`). Monolithic "batch" commits combining multiple unrelated changes are prohibited.
> 
> 1. **Independent History**: Each commit must focus strictly on its designated single concern, ensuring clear git bisecting and auditability.
> 2. **Mandatory Version Synchronization**: After each independent commit, the project version MUST be incremented following semantic versioning guidelines (`MAJOR.MINOR.PATCH`) and synchronized across both `/package.json` and `/src/version.ts` with descriptive bilingual release notes.

---

## 12. Adaptive Multi-Generation Device & Protocol Management (Modern First, Graceful Legacy Fallback)

> [!CRITICAL]
> **ADAPTIVE PROTOCOL NEGOTIATION (MODERN BY DEFAULT, AUTOMATIC LEGACY FALLBACK)**
> All connection and management protocols (SSH, RDP, VNC, WinBox, Telnet, etc.) must be implemented adaptively rather than hardcoded to a single generation:
> 
> 1. **Modern Protocol Priority**: Always initiate connection attempts using modern, secure, standard algorithms and ciphers (e.g., modern TLS, Ed25519/RSA-SHA2, AES-GCM, standard RDP security).
> 2. **Graceful Automatic Fallback**: If, and ONLY IF, the modern connection genuinely fails due to protocol/cipher incompatibility, automatically and seamlessly retry with legacy-compatible algorithms (e.g., `ssh-rsa`, `diffie-hellman-group1-sha1`, legacy key exchanges, or compatible RDP security layers) — without forcing the user to manually classify whether the target device is old or new.
> 3. **Non-Restrictive User Choices**: Any manual user configuration (such as selecting an OS type or protocol preference in a device registration form) must be treated as a "first priority" preference, not as an exclusive hard lock that prevents attempting compatible alternatives.

---

## 13. Root-Cause Engineering vs. Superficial Symptom Patching

> [!CRITICAL]
> **INVESTIGATE AND FIX THE ROOT CAUSE, NOT JUST THE SYMPTOM**
> When a bug or failure is reported, the underlying root cause must be diagnosed, identified, and addressed at its source.
> 
> 1. **No Superficial Patches**: Altering an error string, suppressing warnings, swallowing exceptions with silent `try/catch` blocks, or adding arbitrary fallbacks without understanding why the failure occurred is strictly unacceptable.
> 2. **Clear Technical Explanation**: The actual root cause must be explained clearly and technically before or alongside the solution.

---

## 14. Zero-Leak Credential Security & In-Flight Cryptography

> [!CRITICAL]
> **CREDENTIAL CONFIDENTIALITY & SERVER-SIDE ONLY DECRYPTION**
> Device passwords, private keys, API tokens, and sensitive authentication secrets must **NEVER** be stored in plain text anywhere in the database, local files, or browser storage.
> 
> 1. **Encrypted at Rest**: All credentials must be stored encrypted using robust, industry-standard cryptography (e.g., AES-256-GCM with secure key derivation).
> 2. **Server-Side Decryption Only**: Decryption of device credentials must occur exclusively on the backend server at the exact instant of establishing the connection, and immediately scrubbed from working memory once the session is established.
> 3. **Zero Frontend/Client Leakage**: Plain-text credentials and passwords must **NEVER** be transmitted to the frontend/browser client or exposed in API response payloads, audit log parameters, or error traces.

---

## 15. Mandatory PostgreSQL-Authoritative RBAC & Access Control (No Security in LocalStorage)

> [!CRITICAL]
> **قانون قطعی و اجباری کنترل دسترسی و ذخیره‌سازی صددرصدی در پایگاه داده پستگرس (MANDATORY POSTGRESQL-AUTHORITATIVE RBAC & ACCESS CONTROL RULE)**
> **تمامی تنظیمات امنیتی، سطوح دسترسی (RBAC)، پالیسی‌های دسترسی، هویت‌ها، گروه‌ها، محدوده‌های دسترسی به تجهیزات (Device Target Scope & Device Grouping) و توکن‌های احراز هویت باید منحصراً و بدون استثنا در پایگاه داده PostgreSQL سرور ذخیره، مدیریت و ارزیابی شوند.**
> 
> All access control policies, permissions, subject assignments, device scopes, device grouping associations, roles, and session validations MUST be stored in and authoritatively calculated by the PostgreSQL database on the server.
> 
> 1. **ممنوعیت مطلق ذخیره یا ارزیابی مسائل امنیتی در لوکال استوریج (Zero Security in LocalStorage)**:
>    - ذخیره‌سازی پالیسی‌های دسترسی، لیست کاربران، گروه‌های کاربری، گروه‌های تجهیزات و تصمیم‌گیری‌های کنترلی در `localStorage` مرورگر اکیداً و بدون قید و شرط ممنوع است. تمام ارزیابی‌های امنیتی باید در سمت سرور و مستقیماً متکی به دیتابیس PostgreSQL باشد.
> 2. **فیلترسازی مبتنی بر دیتابیس در زمان لاگین کاربر (Database-Authoritative Device Scope on User Login)**:
>    - هنگامی که هر کاربری وارد سامانه می‌شود، سرور بر اساس پالیسی مؤثر (Effective Policy) ثبت‌شده در دیتابیس، محدوده تجهیزات مجاز (`targetScope`, `targetGroupIds`, `targetDeviceIds`) را استخراج کرده و اندپوینت‌های دریافت تجهیزات (`/api/devices`) و توپولوژی (`/api/topology`) را به گونه‌ای فیلتر می‌کند که کاربر **فقط و فقط** تجهیزات متعلق به گروه‌ها یا دامنه‌های مجاز خود را دریافت کند.
> 3. **ممانعت سمت سرور از دسترسی مستقیم (Server-Side Endpoint Enforcement)**:
>    - هرگونه درخواست برای مشاهده یا اجرای دستور روی دیوایسی که خارج از محدوده گروه انتخابی در پالیسی دیتابیس باشد، باید بلافاصله با خطای `403 Forbidden` در بک‌اند متوقف گردد.

---

## 16. Mandatory Zero-Day RBAC Permission Binding & Audit Logging for All New Features (قانون قطعی و الزامی اتصال هر فیچر یا بخش جدید به سیستم کنترل دسترسی RBAC و لاگ‌گیری حسابرسی از بدو پیاده‌سازی)

> [!CRITICAL]
> **قانون الزام پیاده‌سازی همزمان کنترل دسترسی و لاگ‌گیری برای هر ماژول یا فیچر جدید (ZERO-DAY RBAC BINDING & AUDIT LOGGING RULE)**
> هر هوش مصنوعی یا توسعه‌دهنده‌ای که امکان، بخش، تب، مدال، دکمه کنترلی یا ابزار جدیدی به هر کجای پنل (از جمله تنظیمات، تجهیزات، پورت‌ها، ترمینال، ریموت، ابزارهای شبکه، بکاپ یا مانیتورینگ) اضافه می‌کند، **موظف است از همان ابتدای پیاده‌سازی و بدون استثنا تمامی الزامات امنیتی و لاگ‌گیری زیر را تعبیه نماید**:
> 
> 1. **اتصال ساختاری به سیستم کنترل دسترسی (Granular Multi-Vendor Access Control / RBAC Binding)**:
>    - هر قابلیت یا بخش جدید بر اساس جایگاه و کارکرد خود باید دارای شناسه پرمیشن (Permission Key) مشخص در تایپ‌ها (`AccessPolicy`, `PERMISSIONS`) باشد.
>    - دسترسی، مشاهده یا اجرای آن بخش باید مستقیماً با پالیسی مؤثر کاربر (`effectivePolicy` / `canAccess`) اعتبارسنجی شود.
>    - اگر کاربری فاقد پرمیشن مربوطه باشد، دکمه، منو، تب یا مدال آن بخش باید طبق دسترسی پنهان یا غیرفعال گردد و اندپوینت‌های بک‌اند مربوطه نیز باید با خطای `403 Forbidden` مانع از اجرای درخواست شوند.
> 
> 2. **لاگ‌گیری حسابرسی جامع از همان ابتدا (Comprehensive Audit Trail from Day One)**:
>    - تمامی عملیات‌ها، تغییرات پیکربندی، کلیک روی دکمه‌های اعمال/ذخیره/حذف، و اجرای دستورات در فیچر جدید باید بلافاصله در سیستم ثبت وقایع حسابرسی سرور (`audit_logs` و `device_command_audit_logs`) با جزئیات کامل ذخیره شوند:
>      - شناسه و نام کاربری (`username` / `userId`)
>      - آدرس IP درخواست‌دهنده (`ipAddress` / `clientIp`)
>      - تایم‌استمپ دقیق رخداد به فرمت ISO UTC
>      - نوع عملیات و بخش هدف (`category`, `action`, `target`)
>      - وضعیت انجام عملیات (`status: success | failure`) و توضیحات فنی شفاف (`details`)
>    - هیچ فیچر عملیاتی یا مدیریتی نباید بدون ردپای مانیتورینگ و لاگ حسابرسی (Audit Trail) ایجاد یا مستقر شود.
> 
> ---
> 
> **English Directive:**
> 1. **Granular Multi-Vendor RBAC Integration**: Whenever any new feature, tab, module, modal, or action is created in any part of the panel, corresponding granular permissions MUST be registered in the RBAC schema (`AccessPolicy`, `PERMISSIONS`). Access must be verified against `effectivePolicy` in the UI and authoritatively enforced with `403 Forbidden` on backend endpoints.
> 2. **Day-One Audit Logging Enforcement**: All interactions, state modifications, command dispatches, and configurations performed in the new module MUST immediately emit structured audit logs to the server audit system (`audit_logs` / `device_command_audit_logs`) including user identity, IP address, timestamp, action target, execution status, and technical details.

---

## 17. Mandatory 3-Dots Action Menu for All Tables and Lists (قانون قطعی و اجباری تجمیع ۱۰۰٪ اکشن‌ها و امکانات جدید در منوی سه‌نقطه)

> [!CRITICAL]
> **قانون الزام تجمیع اکشن‌های جداول و لیست‌ها در منوی ۳ نقطه به‌جای دکمه‌های ردیفی (MANDATORY 3-DOTS ACTION MENU FOR ALL LISTS & TABLES)**
> هر هوش مصنوعی یا توسعه‌دهنده‌ای که در این پروژه صفحه‌ای، تبی، ماژولی یا ویویی حاوی جدول یا فهرستی از آیتم‌ها (نظیر لایسنس‌ها، قراردادها، کاربران، تجهیزات، خط‌مشی‌ها، لاگ‌ها، بکاپ‌ها و ...) ایجاد یا ویرایش می‌کند که برای آیتم‌های آن تعدادی عملیات یا امکان جدید (اکشن نظیر فعال/غیرفعال‌سازی، ویرایش، حذف، تمدید، ارسال تست، تاریخچه، کپی، جابجایی و ...) تعریف می‌شود، **موظف است به جای قرار دادن دکمه در سطر جدول، منحصراً تمامی امکانات را به درون منوی ۳ نقطه هدایت نماید**:
> 
> 1. **ممنوعیت مطلق قرار دادن دکمه‌های بیرونی در سطر جدول (Strict Zero External In-Row Buttons)**:
>    - هر امکانی که اضافه می‌شود باید **منحصراً درون منوی سه‌نقطه (`MoreVertical`)** قرار گیرد و هیچ دکمه‌ای (اعم از تاگل فعال/غیرفعال، تست، سوییچ، کپی و ...) نباید بیرون در ستون عملیات جدول گذاشته شود، مگر اینکه کاربر صراحتاً و به طور مستقیم دستور دهد که دکمه خاصی بیرون باشد.
>    - ستون عملیات («Actions») باید تمیز و یکپارچه بوده و فقط و فقط شامل تک دکمه ۳-نقطه باشد.
> 
> 2. **استفاده اجباری از دکمه ۳ نقطه (`MoreVertical`):**
>    - در ستون «عملیات / Actions» باید یک دکمه واحد، مینیمال و استاندارد با آیکون سه نقطه عمودی (`MoreVertical` از کتابخانه `lucide-react`) قرار گیرد.
> 
> 3. **معماری منوی دراپ‌داون مبتنی بر پورتال (Portal-Rendered Context Menu):**
>    - منوی بازشونده با کلیک روی دکمه ۳ نقطه باید از طریق `createPortal(..., document.body)` مستقیماً در ریشه سند رندر شود تا در استایل‌های `overflow-hidden` جدول یا والد محبوس نشود.
>    - محاسبه خودکار موقعیت باز شدن (بالا یا پایین دکمه بر اساس فاصله تا پایین پنجره جهت جلوگیری از خروج از صفحه).
>    - تعبیه پوشش پس‌زمینه شفاف (Backdrop) جهت بستن خودکار منو با کلیک در بیرون (`onClick={() => setActionMenuAnchor(null)}`).
>    - گزینه‌های منو باید دارای آیکون شفاف، عنوان دوزبانه (`isEn`)، سازگاری کامل با تم روشن و تاریک، رعایت پرمیشن‌های دسترسی (RBAC) و تفکیک رنگی دکمه‌های خطر (مانند حذف با تم قرمز `text-rose-400`).
> 
> 4. **تاییدیه برای عملیات حساس درون منو (Confirmation for Sensitive Actions)**:
>    - برای اقدامات حساس نظیر غیرفعال‌سازی، حذف، یا ریست از درون منوی سه نقطه، باید ابتدا مودال تایید اختصاصی به کاربر نمایش داده شود و پس از تایید اعمال گردد (فعال‌سازی نیازی به تایید ندارد).
> 
> ---
> 
> **English Directive:**
> 1. **Strict 3-Dots Encapsulation**: Whenever building or modifying any page, view, or tab containing a data table, list, or grid, ALL capabilities, toggles, features, and actions (e.g., Activate/Deactivate, Edit, Delete, Renew, Send Test Alert, History, Copy) MUST be placed strictly inside the 3-dots action menu (`MoreVertical`). Under NO circumstances should standalone action buttons be rendered outside in the table row/Actions column unless the user explicitly and specifically instructs to place a button outside.
> 2. **Single Clean Trigger**: The table Actions column must contain ONLY the single 3-dots icon button.
> 3. **Portal-Rendered Dropdown**: The menu must be rendered via `createPortal(..., document.body)` with auto-positioning, outside-click dismissal, bilingual labels, light/dark contrast, and RBAC enforcement.
> 4. **Confirmation for Sensitive Actions**: Critical state mutations initiated from the menu (such as Deactivating an asset or Deleting) must prompt for confirmation via a dedicated modal before proceeding.
> 
> ---

## 18. Mandatory Universal Deletion Confirmation Modal Rule (قانون قطعی و اجباری تایید حذف با مودال استاندارد DeleteConfirmModal برای کلیه موجودیت‌ها)

> [!CRITICAL]
> **قانون الزام تخطی‌ناپذیر تایید حذف با مودال استاندارد DeleteConfirmModal برای هر نوع حذف (MANDATORY UNIVERSAL DELETION CONFIRMATION MODAL RULE)**
> در تمامی بخش‌ها، فرم‌ها، جداول، پنجره‌ها، لیست‌ها و ابزارهای سراسر سامانه، **حذف هر موجودیت، شیء یا رکوردی** (اعم از تجهیزات شبکه، رک‌ها، تجهیزات داخل رک، پورت‌ها، لینک‌ها، یادداشت‌های بوم، اسناد و فایل‌های پیوست قراردادها و لایسنس‌ها، خود قراردادها، لایسنس‌ها، کاربران، خط‌مشی‌های دسترسی RBAC، پشتیبان‌ها، سرورها و هر نوع آیتم دیگر) **باید منحصراً و بدون استثنا از طریق صفحه و پرامپت تایید حذف استاندارد (`DeleteConfirmModal`) با طراحی و استایل یکپارچه انجام شود**.
> 
> 1. **ممنوعیت مطلق تایید بومی مرورگر یا حذف آنی بدون تایید (Zero Raw window.confirm / Zero Silent Deletions)**:
>    - استفاده از توابع پیش‌فرض مرورگر نظیر `window.confirm`، `confirm(...)` یا هشدارهای متنی مرورگر اکیداً ممنوع و خلاف استانداردهای سیستم است.
>    - حذف مستقیم و بی‌درنگ هر موجودیت با یک کلیک ساده بدون باز شدن صفحه تایید رسمی، نقض قطعی تجربه کاربری و الزامات ایمنی سامانه است.
> 
> 2. **انطباق دقیق با استایل و ساختار مودال حذف تجهیزات (`DeleteConfirmModal`)**:
>    - هر پنجره تایید حذف باید دارای ساختار هماهنگ با حذف تجهیزات شبکه باشد:
>      - هدر هشداردهنده شامل آیکون نمادین مرتبط با موجودیت با پس‌زمینه رنگی متناسب، عنوان دوزبانه شفاف حذف (`Delete <Entity>` / `حذف <موجودیت>`) و زیرعنوان با مشخصات و متادیتا.
>      - بدنه پیام شامل باکس برجسته با بردر هشدار دهنده، پیام سوالی شفاف با ذکر نام دقیق آیتم، چیپ‌های متادیتای تکمیلی (نظیر حجم فایل، آدرس IP، شناسه، رک، یا آیتم والد).
>      - متن هشدار قرمز/رز در خصوص عواقب دائمی حذف و غیرقابل بازگشت بودن عملیات.
>      - فوتر اکشن‌ها شامل دکمه خاکستری «انصراف / Cancel» و دکمه اکشن مخرب قرمز رز (`bg-rose-600 hover:bg-rose-500`) با آیکون سطل زباله (`Trash2`).
> 
> 3. **معماری رندرینگ، حریم فوتر و تم‌پذیری**:
>    - **پورتال در بدنه سند**: مودال باید مستقیماً با `createPortal(..., document.body)` با لایه بسیار بالا (`z-[999995]`) رندر شود تا در هیچ والد با overflow یا استکینگ کانتکست محدود نشود.
>    - **حفظ حریم فوتر**: کانتینر مودال باید با فاصله `bottom-8` از پایین صفحه مهار گردد تا روی فوتر و نوار ابزار پایین نیفتد.
>    - **تم‌های تیره و روشن**: ظاهر مودال، کارت‌های داخلی، متون و دکمه‌ها باید کاملاً متناسب با تم فعال پنل (`isLightMode`) با بالاترین کنتراست ارگونومیک رندر شوند.
> 
> ---
> 
> **English Directive:**
> 1. **Zero Browser Native Prompts**: Never use raw `window.confirm()` or perform silent one-click deletions anywhere across the application.
> 2. **Mandatory DeleteConfirmModal**: Deleting ANY item (devices, racks, rack devices, links, canvas sticky notes, contract attachments, license attachments, contracts, licenses, users, RBAC policies, backup archives, etc.) MUST prompt the user via the unified, standard `DeleteConfirmModal` matching the exact device deletion design pattern.
> 3. **Required Design Components**: Header with contextual icon and dual-language title; warning alert box with entity name and chips (size, IP, parent item); non-reversible deletion disclaimer; and action buttons (Cancel vs. Destructive Rose Delete with `Trash2` icon).
> 4. **Portal & Footer Clearance**: Rendered directly via `createPortal(..., document.body)` with `z-[999995]`, `bottom-8` footer clearance, and strict dual dark/light theme contrast.

---

## 19. Mandatory Universal Data Loading & SWR Caching Architecture (قانون قطعی و اجباری الگوی استاندارد بارگذاری داده‌ها و کشینگ SWR در تمامی ماژول‌ها)

> [!CRITICAL]
> **قانون الزام بارگذاری بدون تأخیر و کشینگ هوشمند در سراسر سامانه (MANDATORY UNIVERSAL ZERO-DELAY DATA LOADING & SWR CACHING RULE)**
> کلیه صفحات، ویوها، تب‌ها و کامپوننت‌های موجود در سامانه و هر ماژول یا صفحه‌ای که در آینده توسعه می‌یابد، **باید منحصراً و بدون استثنا از الگوی بارگذاری آنی و کشینگ هوشمند (SWR: Stale-While-Revalidate) تبعیت نمایند**. تجربه بارگذاری روان و بی‌درنگ صفحه «Network Equipment Inventory» الگوی مرجع قطعی تمام صفحات است.
> 
> 1. **نمایش آنی داده‌های موجود بدون مسدودسازی رابط کاربری (Instant Zero-Delay Initial Render)**:
>    - هیچ صفحه‌ای نباید در هنگام ورود یا تعویض تب، رابط کاربری را با اسپینرهای سفید تمام‌صفحه یا بلاک‌کننده به تعویق بیندازد.
>    - در لحظه رندر اولیه، داده‌ها باید بلافاصله از کش حافظه (`appDataCache.getOptimistic`) خوانده شده و جدول یا لیست با اطلاعات قبلی موجود رندر گردد (`isLoading = false` در صورت وجود کش).
> 
> 2. **اعتبارسنجی و بهینه‌سازی درخواست‌ها در پس‌زمینه (Background Revalidation & Deduplication)**:
>    - استعلام آخرین وضعیت داده‌ها از سرور باید در پس‌زمینه انجام شده و داده‌های تازه بدون پرش یا لرزش رابط کاربری با استیت همگام شوند.
>    - تمامی فراخوانی‌ها باید از طریق متد `appDataCache.query` انجام شوند تا از ارسال درخواست‌های تکراری و موازی به سرور (Request Deduplication) جلوگیری به عمل آید.
> 
> 3. **تفکیک عملیات سنگین و پینگ زنده از نمایش اولیه مشخصات (Decoupling Heavy Probes from Specs)**:
>    - عملیات زمان‌بر نظیر پینگ زنده، تست پورت، هندشیک SSH یا پایش شبکه‌ای نباید مانع از نمایش فوری مشخصات پایه (نام، IP، مدل، دسته‌بندی و وضعیت قبلی) شوند.
>    - پایش‌های زنده باید به صورت تدریجی (Staggered Batches / Non-blocking) پس از رندر اولیه مشخصات در پس‌زمینه فعال شوند.
> 
> 4. **باطل‌سازی دقیق کش پس از هرگونه تغییر داده (Strict Invalidation on Mutation)**:
>    - پس از هرگونه ایجاد، ویرایش، حذف یا تمدید آیتم‌ها، کلید کش مربوطه باید فوراً با `appDataCache.invalidate(cacheKey)` نامعتبر شود تا از نمایش داده‌های قدیمی جلوگیری گردد.
> 
> ---
> 
> **English Directive:**
> 1. **Instant Optimistic Render**: All pages, tabs, and views must initialize their state with optimistic in-memory data using `appDataCache.getOptimistic()`. Never display blocking full-page loading spinners when moving between tabs.
> 2. **Silent Background Revalidation**: Network queries must execute quietly in the background via `appDataCache.query()` with built-in request deduplication and configurable TTL.
> 3. **Decouple Heavy Network Probes**: Live telemetry checks (such as ping, port probes, SSH connections) must never block the rendering of entity specs. They must execute in non-blocking staggered batches.
> 4. **Mutation-Driven Cache Invalidation**: Whenever an entity is added, updated, renewed, or deleted, agents must immediately call `appDataCache.invalidate(key)` to prevent stale data representation.

---

## 20. Mandatory Light Mode UI Contrast, CSS Specificity & Color Architecture Rule (قانون قطعی و اجباری استاندارد طراحی تم روشن، کنتراست فونت‌ها، دکمه‌ها و سلسله‌مراتب اختصاص‌پذیری CSS)

> [!CRITICAL]
> **قانون الزام یکپارچگی بصری، خوانایی مطلق و سلسله‌مراتب CSS در تم روشن (MANDATORY LIGHT MODE CONTRAST & CSS ARCHITECTURE RULE)**
> هر هوش مصنوعی یا توسعه‌دهنده‌ای که کامپوننت، صفحه، مودال، جدول، تب، دکمه، بج یا استایل جدیدی به سامانه اضافه یا ویرایش می‌کند، **موظف است بدون استثنا تمامی اصول ۶گانه طراحی تم روشن (`.theme-light`) در `src/index.css` و فایل‌های TSX را رعایت نماید**:
> 
> 1. **انضباط اختصاص‌پذیری CSS با `:where()` (Strict `:where()` Specificity Hygiene in `src/index.css`)**:
>    - قوانین پایه تم روشن برای متن‌ها و سطوح تیره (`.theme-light :where(h1..h6, p, span, label, .text-white, .text-slate-100):not(:where(...))`) باید **همواره** در بلوک کم‌وزن `:where()` و `:not(:where())` نوشته شوند (وزن `(0,1,0)`).
>    - زنجیره‌سازی مستقیم `:not(...)`های متعدد که وزن سلکتور را به `(0,4,0)+` افزایش می‌دهد و باعث مغلوب شدن استایل دکمه‌ها، بج‌ها و فیس‌پلیت سوئیچ‌ها می‌شود **اکیداً ممنوع** است.
>    - قوانین اولویت‌دار تم روشن (دکمه‌های اشباع‌شده، گرادینت‌ها، بج‌های پاستلی و بج‌های حالت پورت) باید با وزن بالاتر (نظیر `.theme-light.theme-light :where(...)` پس از قوانین `.text-*`) تعریف شوند تا کلاس‌های رنگی فرزندان (`text-slate-300`, `text-cyan-300`) متن یا آیکون درون دکمه را تیره نکنند.
> 
> 2. **دکمه‌ها و گرادینت‌های رنگی اشباع‌شده (Saturated Solid `-500/-600/-700` & Gradient CTAs -> Always Crisp `#FFFFFF`)**:
>    - کلیه دکمه‌ها و بج‌های رنگی اشباع‌شده (`indigo`, `purple`, `violet`, `blue`, `sky`, `cyan-600/700`, `teal`, `emerald-600/700`, `green-600/700`, `rose`, `red`, `pink`, `fuchsia`, `amber-600/700`, `orange`) و کلیه دکمه‌های گرادینت جامد (`bg-gradient-to-*` با `from-*-500/600/700` بدون شفافیت `/`) باید در تم روشن دارای **متن و آیکون کاملاً سفید شفاف (`#FFFFFF`)** باشند.
>    - نوشتن کلاس‌های متن تیره (`text-slate-950`, `text-slate-900`, `text-black`) روی دکمه‌ها یا بج‌های رنگی/گرادینت (`-500` تا `-700`) **ممنوع** است؛ استفاده از متن تیره فقط روی سطوح واقعاً روشن مثل `bg-amber-400`، `bg-yellow-300/400` یا بج‌های پاستلی مجاز است.
>    - شمارنده‌های نیمه‌شفاف تیره درون دکمه‌های اصلی (`[class*="bg-black/"]`) باید ظاهری نیمه‌شفاف با متن سفید حفظ کنند.
> 
> 3. **بج‌ها، فیلترها، تب‌ها و بنرهای نیمه‌شفاف (`/5` تا `/40` Translucent Pastel Rules)**:
>    - المان‌های دارای پس‌زمینه نیمه‌شفاف رنگی (مثل `bg-purple-500/20`، `bg-indigo-600/30`، `bg-cyan-500/10`، `bg-blue-600/40`، `bg-emerald-500/20`، `bg-rose-500/20`، `bg-amber-500/15`) باید در تم روشن به **پس‌زمینه پاستلی روشن همراه با بردر متمایز و متن تیره هم‌خانواده با کنتراست بالا** (مانند `#6b21a8`, `#3730a3`, `#0369a1`, `#1e40af`, `#15803d`, `#9f1239`, `#92400e`) تبدیل شوند. هرگز نباید متن سفید یا محو روی سطح پاستلی باقی بماند.
> 
> 4. **نرمال‌سازی سطوح تیره و محافظت قطعی از ویجت‌های سخت‌افزاری و ترمینال (Dark Surfaces vs. Protected Dark Widgets)**:
>    - سطوح معمولی پنل (`slate`/`gray`/`zinc` و `-900`/`-950` در کارت‌ها، جداول، دراپ‌داون‌ها، تب‌ها و بنرهای `from-slate-9*`) در تم روشن به سطوح روشن استاندارد (`#ffffff` / `#f8fafc` / `#f1f5f9`) با متن تیره (`#0f172a` / `#334155`) تبدیل می‌شوند.
>    - **ویجت‌های ذاتاً تیره** شامل فیس‌پلیت سوئیچ و پورت‌های گرافیکی (`.switch-faceplate-chassis`, `.switch-faceplate-grid`, `NetworkPortSvg`، برچسب‌های `TRK`، `[data-badge="vlan-tag"]`، تولتیپ `bg-slate-950`)، کابینت رک و تاور (`.rack-cabinet-dark`, `.tower-cabinet-dark`) و کادرها/دکمه‌های ترمینال و کد (`.xterm`, `.cisco-terminal-screen`, `.cisco-terminal-header-btn`, `.dark-terminal-box`, `.template-code-preview`, `pre[class*="bg-slate-9"]`) باید در تم روشن **همیشه ظاهر تیره اصیل و فونت روشن/سفید خود را حفظ کنند**.
>    - تعریف قوانین کلان با سلکتور `*` برای `background-color` (مانند `.bg-amber-500/20 *`) درون کانتینرها اکیداً ممنوع است تا رنگ پس‌زمینه روی بج‌ها و SVGهای فرزند نشت نکند.
> 
> 5. **بج‌های معنایی و انطباق دوتمی (Semantic Port/Vendor Badges)**:
>    - بج‌های مشخصات پورت و جدول (`.port-mode-badge-trunk` / `[data-badge="port-mode-trunk"]` به رنگ بنفش `#7c3aed`، `.port-mode-badge-access` / `[data-badge="port-mode-access"]` به رنگ نیلی `#4f46e5`، `[data-badge="vlan-tag"]` و `.vendor-badge-*`) باید استایل صریح و کنتراست کامل (فونت سفید بولد روی بج‌های جامد و متن تیره روی بج‌های وندور پاستلی) در هر دو تم تیره و روشن داشته باشند.
> 
> 6. **دکمه‌های سوییچ، تاگل‌های چک‌باکس، نوارهای انتخاب دو/چندحالته و ممنوعیت فونت سفید هاردکد (Segmented Switchers, Toggle Pills, Checkboxes & Zero Hardcoded Inline White)**:
>    - تمامی دکمه‌های سوییچ، فیلترها و کنترل‌های چندحالته دارای پس‌زمینه خنثی (`Card` / `Physical`، `Select` / `Cable`، `Schematic` / `Physical Topology`، تب‌های فیلتر `All / Up / Down` و نظایر آن) و دکمه‌ها/چک‌باکس‌های کنترلی (`Data Flow`، `Notes`، `Add Note`، `Show/Hide Toolbar` و چک‌باکس‌های فرم‌ها) **باید در تم روشن برای حالت غیرفعال و سطوح روشن/پاستلی همواره دارای متن و آیکون کاملاً تیره/مشکی (`#0f172a` / `#000000` یا هم‌خانواده بسیار تیره نظیر `#451a03` روی آمبر پاستلی `Add Note`) باشند** تا روی زمینه روشن زیرشان کاملاً خوانا و شارپ دیده شوند؛ متن سفید `#FFFFFF` فقط روی گزینه‌ی فعالِ دارای گرادینت یا رنگ اشباع‌شده (`-500`/`-600`/`-700`) مجاز است.
>    - درج `style={{ color: '#ffffff' }}`، کلاس اجباری `!text-white`، کلاس `text-white` ثابت روی حالت غیرفعال، یا اعمال `.force-white-text` / `.toolbar-dark-*` سفیدکننده درون `.theme-light` بر روی دکمه‌ها، سوییچ‌ها و چک‌باکس‌های سازگار با تم **اکیداً ممنوع** است (این روش فقط در ویجت‌های سخت‌افزاری ذاتاً تیره نظیر `NetworkPortSvg` و `RackCabinetSvg` مجاز است).
>    - در تم روشن، هاور دکمه‌های سوییچ غیرفعال دارای `hover:text-white` یا `hover:bg-white/10` نباید باعث سفید شدن متن روی زمینه روشن شود و باید با زمینه هاور ملایم (`#e2e8f0`) و متن مشکی/تیره (`#0f172a`) رندر شود.
> 
> ---
> 
> **English Directive:**
> 1. **CSS Specificity Hygiene (`:where()` Mandate)**: All global `.theme-light` dark-text and dark-surface fallback selectors in `src/index.css` MUST keep low specificity using `:where(...)` / `:not(:where(...))` (`(0,1,0)`). Never stack raw `:not(...)` chains on base rules, and use `.theme-light.theme-light :where(...)` after `.text-*` rules for intentional CTA/badge overrides so child text classes never darken white button labels or icons.
> 2. **Crisp `#FFFFFF` on Saturated Solid & Gradient CTAs**: Every solid saturated button/badge (`500`/`600`/`700` indigo, purple, violet, blue, sky, cyan-600/700, teal, emerald-600/700, green-600/700, rose, red, pink, amber-600/700, orange) and every solid `bg-gradient-to-*` (`from-*-500/600/700` without `/` opacity) MUST render `#FFFFFF` text and icons in Light Mode. Never hardcode `text-slate-950`, `text-slate-900`, or `text-black` on `-500`..`-700` CTAs/gradients (only on genuinely bright `bg-amber-400` / `bg-yellow-*` or light pastel fills).
> 3. **Light Pastel Conversion for Translucent Surfaces (`/5`–`/40`)**: Translucent tinted pills, filter tabs, and alert banners (`bg-*-500/10`..`bg-*-600/40`) must resolve in Light Mode to crisp light pastel fills paired with deep matching foreground text and clear borders.
> 4. **Protected Dark Hardware Widgets & Zero Wildcard Background Bleed**: While normal dark containers (`slate`/`gray`/`zinc` & `-900`/`-950`) flatten to Light Mode surfaces, intentionally dark widgets (`.switch-faceplate-chassis`, `NetworkPortSvg`, `.rack-cabinet-dark`, `.tower-cabinet-dark`, `.cisco-terminal-header-btn`, `.cisco-terminal-screen`, `.xterm`, `.dark-terminal-box`, `.template-code-preview`) MUST preserve dark backgrounds and bright/white typography. Never apply `background-color` to `*` descendants inside container rules.
> 5. **Explicit Dual-Theme Semantic Badges**: Structural badges (`.port-mode-badge-trunk`, `.port-mode-badge-access`, `[data-badge="vlan-tag"]`, `.vendor-badge-*`) must enforce explicit, high-contrast background, border, and font rules in both Dark and Light modes.
> 6. **Segmented Switchers, Toggle Pills, Checkboxes & Ban on Inline `#ffffff` / `!text-white` in Light Mode**: Inactive segmented switch buttons (`Card` / `Physical`, `Select` / `Cable`, `Schematic` / `Physical Topology`, filter pill bars), checkbox toggle pills (`Data Flow`, `Notes`), pastel toggle buttons (`Add Note`), and neutral toolbar toggles (`Show/Hide Toolbar`) sitting on light/lightened backgrounds MUST ALWAYS render crisp dark/black text & icons (`#0f172a` / `#000000`, or deep `#451a03` on pastel amber) in Light Mode — while ONLY active solid/gradient switched buttons keep `#FFFFFF`. Inline `style={{ color: '#ffffff' }}`, `!text-white`, unconditional `text-white` on inactive pills, and Light Mode white-forcing `.force-white-text` / `.toolbar-dark-*` overrides are STRICTLY FORBIDDEN on theme-adaptive controls (permitted only inside protected dark hardware widgets). Neutral `hover:text-white` on inactive pills must resolve to `#0f172a` on hover in `.theme-light`, and `<input type="checkbox">` must never be stripped of its checked fill by dark input overrides.

---

## 21. قانون قطعی حاکمیت دسترسی صفحات جدید و ایزوله‌سازی سخت‌گیرانه تاریخچه اپراتورها (Mandatory New-Page RBAC Exposure & Strict Super-Admin-Only Cross-Operator History Isolation)

> [!CRITICAL]
> **الزام دوتایی برای هر صفحه، زیرمنو یا ماژول جدید (NON-NEGOTIABLE GOVERNANCE & PER-OPERATOR HISTORY ISOLATION RULE)**
> هر هوش مصنوعی یا توسعه‌دهنده‌ای که صفحه، زیرصفحه، تب، ابزار یا ماژول عملیاتی جدیدی در این سامانه ایجاد یا ویرایش می‌کند، **موظف است بدون نیاز به یادآوری مجدد کاربر، هر دو اصل زیر را از همان کامیت نخست به‌صورت کامل پیاده‌سازی نماید**:
>
> 1. **تعریف کامل دسترسی در Access Policy (هم در تب Navigation و هم در تب Global & Templates + کنترل بک‌اند)**:
>    - برای هر صفحه یا زیرصفحه جدید باید یک کلید مجوز اختصاصی در تایپ‌ها و پالیسی‌های پایگاه داده PostgreSQL تعریف شود و کنترل روشن/خاموش کردن آن **حتماً هم‌زمان** در هر دو بخش:
>      - تب **Navigation & Views** (`AccessPolicyModal`) و لیست سایدبار/مسیرها (`isTabAllowed`)، **و**
>      - تب **Global & Templates** (`activeTab === 'global'` در `AccessPolicyModal` همراه با `setAllGlobalCapabilities` و نشانگر خلاصه در `AccessControlTab`)، **و**
>      - گاردهای سمت سرور در `server/routes.ts` (`resolveHelpdeskAuth` یا میان‌افزار اختصاصی API) با کادر راهنمای سه‌بخشی `FieldInfoTooltip`
>      تعبیه گردد تا مدیر سیستم بتواند دسترسی صفحه را هم از تب گلوبال و هم از تب ناوبری بدون هیچ خلأیی اعطا یا سلب کند.
>
> 2. **ایزوله‌سازی کامل تاریخچه استعلام‌ها و اتصالات به تفکیک اپراتور (Only Super Admin Sees All Operators' History)**:
>    - هر صفحه‌ای که دارای بخش **تاریخچه (`Inspection History` / `Connection History` / `Check History` / `Lookup History`)** یا سوابق عملیات ثبت‌شده است، **باید از روز اول با فیلتر قطعی سمت سرور و دیتابیس (`actorAliases` در `routes.ts` و گارد fail-closed `if (scopedOwn && !actorSet)` در `server/db.ts`)** ایزوله شود:
>      - تمامی کاربران و نقش‌های غیراز سوپرادمین (از جمله اپراتورهای عادی، دامین ادمین‌ها و رول‌های سفارشی) **منحصراً مجاز به مشاهده، جستجو، حذف تکی یا پاک‌سازی رکوردهای ثبت‌شده توسط خودشان** (`actorName` / `username`) هستند و به هیچ عنوان نباید تاریخچه سایر اپراتورها را ببینند یا حذف کنند (درخواست حذف رکورد دیگران باید `HTTP 403 Forbidden` برگرداند و آرایه خالی `actorAliases = []` باید fail-closed نتیجه صفر برگرداند).
>      - مشاهده و مدیریت **همه رکوردهای سایر اپراتورها** منحصراً در انحصار **`Super Admin` (`auth.isSuperAdmin`)** است.
>      - نام نمایشی (`fullName`) نباید به‌عنوان شناسه مالکیت استفاده شود تا احتمال تداخل نام دو اپراتور صفر باشد؛ و رابط کاربری (`historyScope`) باید بر اساس `canViewAllConnectionHistory` / `res.scope` سمت سرور وضعیت صحیح (`own` یا `all`) را نمایش دهد.
>
> ---
>
> **English Directive:**
> 1. **Full RBAC Exposure in Both `Navigation` and `Global & Templates` Tabs**: Every new page, sub-page, view, or operational workspace MUST register a PostgreSQL-persisted permission boolean exposed synchronously inside BOTH the **Navigation & Views** tab AND the **Global & Templates** tab of `AccessPolicyModal` (including `Select All`/`Deselect All` helpers, 3-part `FieldInfoTooltip`, and `AccessControlTab` summary badges), enforced cleanly across `Sidebar`/`isTabAllowed` and backend Express route guards (`server/routes.ts`).
> 2. **Strict Super-Admin-Only Cross-Operator History Visibility (Fail-Closed Per-Operator Isolation)**: Every page featuring an Inspection, Lookup, Check, or Connection History table/tab MUST enforce fail-closed server-side and database-layer per-operator isolation (`actorName`/`username` matching without `fullName` collisions; empty `actorAliases` strictly returning `0` rows / `403 Forbidden` via `scopedOwn && !actorSet` in `server/db.ts`). **ONLY `Super Admin` (`auth.isSuperAdmin`)** may view, delete, or clear other operators' history records (`scope: 'all'`); all other roles — including Domain Admins and custom policies — are strictly confined to their own records (`scope: 'own'`).

---

## 22. قانون قطعی تعریف دسترسی هر تب یا قابلیت جدید در Access Policy (Mandatory RBAC Exposure for Every New Tab & Feature)

> [!CRITICAL]
> **الزام تعریف دسترسی در Access Policy برای هر تب و زیرتب جدید (MANDATORY ACCESS POLICY PERMISSION FOR EVERY NEW TAB OR CAPABILITY)**
> هر زمان تب، زیرتب، یا قابلیت عملیاتی جدیدی به سامانه (به‌ویژه در ماژول **Agentless Endpoint HelpDesk** و صفحات آن) اضافه می‌شود، توسعه‌دهنده یا هوش مصنوعی **موظف است بدون نیاز به یادآوری، کنترل دسترسی آن را هم‌زمان در تمامی لایه‌های زیر تعریف و اعمال کند**:
>
> 1. **تعریف کلید مجوز اختصاصی در مدل پالیسی و PostgreSQL (`src/types.ts` + `server/db.ts` + `src/services/settingsStorage.ts`)**:
>    - افزودن فیلد boolean صریح به `AccessPolicy` (همراه با مقداردهی در پالیسی‌های پیش‌فرض و مایگریشن خودکار استارتاپ در `server/db.ts`).
> 2. **ارائه کنترل در تب اختصاصی Access Policy (`src/components/settings/AccessPolicyModal.tsx` و `AccessControlTab.tsx`)**:
>    - برای تب‌ها و عملیات هلپ‌دسک، کلید دسترسی و توضیحات دوزبانه آن به همراه کادر راهنمای سه‌بخشی `FieldInfoTooltip` باید حتماً در تب **`تب‌ها و دسترسی‌های هلپ‌دسک` (`activeTab === 'helpdesk_tabs'`)** و توابع `Select All / Deselect All` اضافه شود (و برای سایر بخش‌ها در تب مرتبط `Navigation` / `Global` / `Servers` / `Devices`).
> 3. **اعمال اقتدارگرایانه در بک‌اند و فرانت‌اند (`server/routes.ts` و کامپوننت هدف)**:
>    - بررسی مجوز در `resolveHelpdeskAuth` (و گارد مسیرهای API در `server/routes.ts`) و پنهان‌سازی/قفل کردن تب یا عملیات در رابط کاربری هنگام نداشتن دسترسی (`status 403` در صورت تلاش غیرمجاز).
>
> ---
>
> **English Directive:**
> Whenever ANY new tab, sub-tab, or operational feature is added to the application (especially inside **Agentless Endpoint HelpDesk**), its RBAC permission MUST be implemented simultaneously across all layers without waiting for a separate user prompt:
> 1. **PostgreSQL & Type Registration**: Define an explicit boolean permission flag on `AccessPolicy` (`src/types.ts`), seed built-in templates and startup migration backfill in `server/db.ts`, and mirror defaults in `src/services/settingsStorage.ts` and `AccessControlTab.tsx`.
> 2. **Dedicated Access Policy Tab UI**: Expose the toggle with 3-part bilingual `FieldInfoTooltip` and `Select All / Deselect All` wiring inside the dedicated **`HelpDesk Tabs & Access`** (`helpdesk_tabs`) tab of `AccessPolicyModal.tsx` (or the corresponding Navigation/Global/Server/Device tab for non-HelpDesk modules).
> 3. **Authoritative Backend & Frontend Enforcement**: Enforce the permission in `resolveHelpdeskAuth` and Express route guards (`server/routes.ts`, returning `403 Forbidden` with EN/FA messages) and expose it via `/api/helpdesk/status` so the frontend gates visibility and actions accurately.

---

## 23. قانون قطعی چیدمان عمودی هدر و توضیحات بالای نوار ابزارها و المنت‌ها (Mandatory Vertical Header-Above-Controls Stacking Rule)

> [!CRITICAL]
> **الزام چیدمان عمودی هدر کارت‌ها و صفحات روی نوار کنترل‌ها (MANDATORY HEADER-ON-TOP LAYOUT FOR SECTION & PAGE HEADERS)**
> در تمام صفحات، ویوها، کارت‌های گزارش‌گیری و پنل‌های عملیاتی سامانه که دارای **عنوان (`h1`/`h2`)، نشانگرهای وضعیت/بج‌ها (مانند `حالت مقایسه‌ای فعال` یا تعداد موارد فیلترشده)، و متن توضیحی/محدوده گزارش (`گزارش نمایش‌داده‌شده: ...`)** در کنار مجموعه‌ای از کنترل‌ها، فیلترها یا دکمه‌های عملیاتی (نظیر تغییر نوع نمودار، اجرای گزارش، خروجی HTML، چاپ/PDF، خروجی CSV و ...) هستند، رعایت اصول زیر **اجباری و غیرقابل تخطی** است:
>
> 1. **قرارگیری هدر و توضیحات در بالا با عرض کامل (Full-Width Stacked Header on Top)**:
>    - بلوک عنوان، بج‌های وضعیت و پاراگراف توضیح/اسکوپ گزارش باید **همواره به‌صورت تمام‌عرض در بالاترین بخش کارت یا صفحه** قرار گیرند (`flex-col`).
>    - قراردادن عنوان، بج‌های حالت مقایسه‌ای و پاراگراف توضیحی در کنار نوار ابزارهای چنددکمه‌ای در یک ردیف افقی (`xl:flex-row` یا `lg:flex-row` همراه با `justify-between`) که باعث فشردگی، شکستن نامنظم خطوط و شلوغی بصری می‌شود **اکیداً ممنوع** است.
> 2. **قرارگیری کنترل‌ها و اکشن‌ها در سطر جداگانه زیر هدر (Dedicated Controls Row Underneath)**:
>    - تمام دکمه‌ها، سوییچ‌ها، فیلترها و کنترل‌های عملیاتی مرتبط باید با یک خط جداکننده ظریف (`pt-3 border-t`) **در زیر بلوک هدر و توضیحات** قرار گیرند و با `flex-wrap` به‌صورت منظم چیده شوند تا هم متن هدر خوانا بماند و هم المنت‌های عملیاتی جای کافی در تمام رزولوشن‌ها (موبایل، تبلت، دسکتاپ و حالت RTL/LTR) داشته باشند.
> 3. **تفکیک منظم بج‌های متادیتا از عنوان اصلی**:
>    - بج‌های وضعیت فعال (مانند حالت مقایسه‌ای یا شمارش فیلترهای فعال) باید در ردیف زیر عنوان یا با حاشیه و کنتراست خوانا در هر دو تم تیره و روشن چیده شوند تا در کنار عنوان اصلی درهم‌ریختگی ایجاد نکنند.
>
> ---
>
> **English Directive:**
> Across ALL pages, views, report headers, and operational section cards that combine a heading (`h1`/`h2`), status/comparison badges, and descriptive/scope copy with an action or filter bar (chart toggles, Run/Refresh buttons, HTML/PDF/CSV exports, selectors, etc.):
> 1. **Full-Width Header Always Stacks On Top**: The title block, status/scope badges, and descriptive subtitle MUST occupy full width on top (`flex-col`), never squeezed horizontally side-by-side (`lg:flex-row`/`xl:flex-row`) alongside a multi-control toolbar.
> 2. **Dedicated Action/Controls Row Underneath**: All action buttons, mode switchers, and toolbar controls MUST sit cleanly BELOW the header + description block in their own `flex-wrap` strip separated by a subtle divider (`pt-3 border-t`), preserving clean visual hierarchy in both Dark/Light themes and RTL/LTR layouts.

---

## 24. قانون قطعی دکمه یکپارچه خروجی گزارش با منوی انتخاب فرمت (Mandatory Unified Single-Button Report Export Dropdown Standard)

> [!CRITICAL]
> **الزام استفاده از یک دکمه یکپارچه «خروجی» با منوی بازشونده انتخاب فرمت (MANDATORY UNIFIED EXPORT MENU BUTTON — IMAGICLE PATTERN)**
> در تمام صفحات، داشبوردها، جداول، مودال‌های جزئیات و بخش‌های گزارش‌گیری سامانه که کاربر درخواست یا نیاز به دریافت خروجی گزارش دارد، رعایت اصول زیر **اجباری و دائمی** است:
>
> 1. **ممنوعیت پراکندگی دکمه‌های خروجی متعدد در نوار ابزار**:
>    - قرار دادن دکمه‌های جداگانه و پراکنده مانند «خروجی HTML»، «خروجی CSV»، «خروجی PDF/چاپ»، «خروجی JSON» در کنار هم در نوار ابزار **اکیداً ممنوع** است.
> 2. **الزام استفاده از کامپوننت استاندارد `ReportExportMenuButton`**:
>    - باید همواره از **یک دکمه واحد و تمیز** (`src/components/common/ReportExportMenuButton.tsx` به سبک صفحه **VOIP Imagicle** با عنوان `خروجی` / `Export`، آیکون `Download`، فلش چرخان `ChevronDown` و رنگ سبز `bg-emerald-600 text-white`) استفاده شود.
>    - با کلیک روی این دکمه، یک منوی دراپ‌داون استاندارد (`z-50`، بسته شدن خودکار با کلیک بیرون یا `Escape`) باز می‌شود که کاربر می‌تواند از داخل آن:
>      - در صورت نیاز، **محدوده خروجی (`Scope`)** مانند «ردیف‌های فیلترشده» یا «همه رکوردها» را انتخاب کند، و
>      - **فرمت دلخواه خروجی** (مانند `گزارش تعاملی HTML`، `فایل اکسل / CSV`، `چاپ / ذخیره PDF` با `printHtmlViaHiddenFrame` و `داده کامل JSON`) را همراه با آیکون و توضیح کوتاه هر فرمت انتخاب نماید.
> 3. **کیفیت چاپ و PDF بدون `window.print()` خام**:
>    - گزینه چاپ/PDF در منوی خروجی باید سند HTML استاندارد و استایل‌شده را از طریق فریم مخفی (`printHtmlViaHiddenFrame`) چاپ کند و از `window.print()` مستقیم روی کل صفحه پرهیز شود.
>
> ---
>
> **English Directive:**
> Across ALL pages, dashboards, tables, drill-down modals, and reporting modules that provide report export capabilities:
> 1. **No Scattered Format Buttons**: NEVER place multiple separate export buttons (`Export HTML`, `Export CSV`, `Print/PDF`, `Export JSON`) side-by-side in a toolbar.
> 2. **Mandatory Single Unified Export Dropdown (`ReportExportMenuButton`)**: Always use a single standardized emerald Export button (`src/components/common/ReportExportMenuButton.tsx`, modeled after the VoIP Imagicle pattern with `Download` + `Export`/`خروجی` + rotating `ChevronDown`). Clicking opens a structured dropdown menu (`z-50`, click-outside and `Escape` dismissal) letting the user pick an optional export scope (e.g., Filtered vs All) and the desired output format (`Interactive HTML`, `Excel / CSV`, `Print / Save as PDF`, `JSON`, etc.) with icon tiles and concise descriptions.
> 3. **Clean PDF/Print Pipeline**: Print/PDF menu actions MUST render the styled standalone HTML report through `printHtmlViaHiddenFrame` instead of calling raw `window.print()` on the main app viewport.



