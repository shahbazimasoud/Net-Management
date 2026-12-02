import React, { useMemo, useRef, useState } from 'react';
import {
  Terminal,
  Play,
  Loader2,
  ShieldCheck,
  UserCheck,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Trash2,
  Download,
  RotateCcw,
  FolderOpen,
  Sparkles,
  Server,
  Monitor,
  Timer,
} from 'lucide-react';
import {
  HelpdeskRemoteShellType,
  HelpdeskRemoteExecutionContext,
} from '../../services/api';
import { HelpdeskRemoteCommandHistoryItem } from '../../services/helpdeskRamSession';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import { TimeoutAntivirusHint } from './TimeoutAntivirusHint';

export interface CommandShellTabProps {
  isLightMode: boolean;
  isEn: boolean;
  targetIp: string;
  hostname?: string;
  osFamily?: 'windows' | 'linux' | 'unknown';
  sessionUsername: string;
  detectedLoggedInUser: string;
  hasCredentials: boolean;
  canExecuteCommands: boolean;
  canViewSecurityAv: boolean;
  canControlAntivirus: boolean;
  selectedShell: HelpdeskRemoteShellType;
  selectedContext: HelpdeskRemoteExecutionContext;
  workingDirectory: string;
  timeoutSeconds: number;
  history: HelpdeskRemoteCommandHistoryItem[];
  running: boolean;
  error: string | null;
  onChangeShell: (shell: HelpdeskRemoteShellType) => void;
  onChangeContext: (ctx: HelpdeskRemoteExecutionContext) => void;
  onChangeWorkingDirectory: (dir: string) => void;
  onChangeTimeoutSeconds: (sec: number) => void;
  onExecute: (command: string) => Promise<void>;
  onClearHistory: () => void;
  onNavigateToSecurityAv: () => void;
}

interface QuickSnippetItem {
  id: string;
  labelEn: string;
  labelFa: string;
  command: string;
}

const QUICK_SNIPPETS: Record<HelpdeskRemoteShellType, QuickSnippetItem[]> = {
  powershell: [
    {
      id: 'ps_whoami',
      labelEn: 'Identity & Groups',
      labelFa: 'هویت و دسترسی‌ها (whoami)',
      command: 'whoami /all',
    },
    {
      id: 'ps_sys',
      labelEn: 'OS & Host Summary',
      labelFa: 'مشخصات سیستم‌عامل',
      command:
        'Get-CimInstance Win32_OperatingSystem | Select-Object CSName, Caption, Version, BuildNumber, LastBootUpTime | Format-List',
    },
    {
      id: 'ps_net',
      labelEn: 'IP & DNS Config',
      labelFa: 'تنظیمات IP و DNS',
      command: 'Get-NetIPConfiguration | Select-Object InterfaceAlias, IPv4Address, IPv4DefaultGateway, DNSServer | Format-List',
    },
    {
      id: 'ps_drives',
      labelEn: 'Drives & Mapped Shares',
      labelFa: 'درایوها و شیرفولدرها',
      command: 'Get-PSDrive -PSProvider FileSystem | Select-Object Name, Root, @{N="FreeGB";E={[math]::Round($_.Free/1GB,2)}}, DisplayRoot | Format-Table -AutoSize',
    },
    {
      id: 'ps_top_proc',
      labelEn: 'Top CPU Processes',
      labelFa: 'پروسس‌های پرمصرف CPU',
      command: 'Get-Process | Sort-Object CPU -Descending | Select-Object -First 12 Name, Id, @{N="CPU_s";E={[math]::Round($_.CPU,1)}}, @{N="RAM_MB";E={[math]::Round($_.WorkingSet64/1MB,1)}} | Format-Table -AutoSize',
    },
    {
      id: 'ps_klist',
      labelEn: 'Kerberos Tickets (klist)',
      labelFa: 'تیکت‌های Kerberos',
      command: 'klist',
    },
  ],
  cmd: [
    {
      id: 'cmd_whoami',
      labelEn: 'whoami /all',
      labelFa: 'هویت کاربر (whoami /all)',
      command: 'whoami /all',
    },
    {
      id: 'cmd_ipconfig',
      labelEn: 'ipconfig /all',
      labelFa: 'پیکربندی شبکه (ipconfig)',
      command: 'ipconfig /all',
    },
    {
      id: 'cmd_gpresult',
      labelEn: 'gpresult /r',
      labelFa: 'پالیسی‌های گروهی (gpresult)',
      command: 'gpresult /r',
    },
    {
      id: 'cmd_net_use',
      labelEn: 'Mapped Drives (net use)',
      labelFa: 'درایوهای شبکه (net use)',
      command: 'net use',
    },
    {
      id: 'cmd_net_user',
      labelEn: 'Domain Account Info',
      labelFa: 'اطلاعات اکانت دامین',
      command: 'net user /domain %USERNAME%',
    },
    {
      id: 'cmd_route',
      labelEn: 'Routing Table (route print)',
      labelFa: 'جدول مسیریابی (route)',
      command: 'route print -4',
    },
  ],
  bash: [
    {
      id: 'sh_whoami',
      labelEn: 'User & Groups (id)',
      labelFa: 'هویت کاربر و گروه‌ها',
      command: 'whoami && id',
    },
    {
      id: 'sh_uname',
      labelEn: 'Kernel & Uptime',
      labelFa: 'کرنل و آپتایم',
      command: 'uname -a && uptime',
    },
    {
      id: 'sh_ip',
      labelEn: 'Network Interfaces',
      labelFa: 'اینترفیس‌های شبکه',
      command: 'ip -br a && ip route',
    },
    {
      id: 'sh_df',
      labelEn: 'Disk Usage (df -h)',
      labelFa: 'فضای دیسک‌ها',
      command: 'df -h',
    },
    {
      id: 'sh_failed',
      labelEn: 'Failed Services',
      labelFa: 'سرویس‌های خطادار',
      command: 'systemctl --failed --no-pager',
    },
  ],
};

function formatTimeShort(iso: string, isEn: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleTimeString(isEn ? 'en-US' : 'fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return d.toISOString().slice(11, 19);
  }
}

export const CommandShellTab: React.FC<CommandShellTabProps> = ({
  isLightMode,
  isEn,
  targetIp,
  hostname,
  osFamily = 'unknown',
  sessionUsername,
  detectedLoggedInUser,
  hasCredentials,
  canExecuteCommands,
  canViewSecurityAv,
  canControlAntivirus,
  selectedShell,
  selectedContext,
  workingDirectory,
  timeoutSeconds,
  history,
  running,
  error,
  onChangeShell,
  onChangeContext,
  onChangeWorkingDirectory,
  onChangeTimeoutSeconds,
  onExecute,
  onClearHistory,
  onNavigateToSecurityAv,
}) => {
  const [commandInput, setCommandInput] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const cardSurface = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/85 border-slate-800 shadow-lg';
  const subSurface = isLightMode
    ? 'bg-slate-50 border-slate-200'
    : 'bg-slate-950/75 border-slate-800';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textSecondary = isLightMode ? 'text-slate-600' : 'text-slate-300';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const snippets = useMemo(() => QUICK_SNIPPETS[selectedShell] || QUICK_SNIPPETS.powershell, [selectedShell]);

  const handleCopy = async (token: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(token);
      setTimeout(() => {
        setCopiedId((prev) => (prev === token ? null : prev));
      }, 1800);
    } catch {}
  };

  const handleRun = async () => {
    const clean = commandInput.trim();
    if (!clean || running || !hasCredentials || !canExecuteCommands) return;
    await onExecute(commandInput);
  };

  const handleExportTranscript = () => {
    if (history.length === 0) return;
    const lines: string[] = [];
    lines.push(
      `=== Agentless Endpoint HelpDesk — Command Execution Transcript ===`,
      `Target Endpoint : ${targetIp || 'Unknown'}${hostname ? ` (${hostname})` : ''}`,
      `Exported At     : ${new Date().toISOString()}`,
      `Total Entries   : ${history.length}`,
      `==================================================================`,
      ''
    );
    [...history].reverse().forEach((item, idx) => {
      const r = item.result;
      lines.push(
        `[#${idx + 1}] ${r.executedAt} | Shell: ${r.shell.toUpperCase()} | Context: ${
          r.executionContext === 'current_user' ? 'Current Logged-In User' : 'Domain Admin / Session'
        } | Executed As: ${r.executedAs || '-'} | Dir: ${r.resolvedWorkingDirectory || '-'} | Exit: ${r.exitCode}${
          r.timedOut ? ' (TIMEOUT)' : ''
        } | ${r.durationMs}ms | ${r.protocolUsed}`,
        `$ ${r.command}`,
        ...(r.stdout ? ['--- STDOUT ---', r.stdout.trimEnd()] : []),
        ...(r.stderr ? ['--- STDERR ---', r.stderr.trimEnd()] : []),
        ''
      );
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `helpdesk-shell-${(hostname || targetIp || 'endpoint').replace(/[^a-zA-Z0-9._-]/g, '_')}-${new Date()
      .toISOString()
      .slice(0, 19)
      .replace(/[:T]/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header & Execution Policy Summary Banner */}
      <div className={`rounded-2xl border p-4 sm:p-5 ${cardSurface}`}>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`p-2.5 rounded-xl border shrink-0 ${
                isLightMode
                  ? 'bg-teal-50 border-teal-200 text-teal-700'
                  : 'bg-teal-500/15 border-teal-500/35 text-teal-300'
              }`}
            >
              <Terminal className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`text-base font-bold ${textPrimary}`}>
                  {isEn ? 'Command Prompt & PowerShell' : 'خط فرمان (Command Prompt و PowerShell)'}
                </h3>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                    isLightMode
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>{isEn ? 'Full Audit Logged' : 'ثبت کامل در Audit Log'}</span>
                </span>
              </div>
              <p className={`text-xs leading-relaxed ${textMuted}`}>
                {isEn
                  ? 'Run authentic live CMD or PowerShell commands directly on the endpoint either as Domain Admin (workstation session credentials) or inside the currently logged-in interactive user desktop session.'
                  : 'اجرای مستقیم دستورات واقعی Command Prompt و PowerShell روی سیستم کاربر؛ با قابلیت انتخاب اجرای دستور با دسترسی دامین ادمین (نشست متصل‌شده) یا داخل نشست کاربری لاگین‌شده فعلی سیستم.'}
              </p>
            </div>
          </div>

          {/* Target & Active Identity Badges */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs ${subSurface}`}
              dir="ltr"
            >
              <Server className="w-3.5 h-3.5 text-teal-500 shrink-0" />
              <span className={`font-mono font-semibold ${textPrimary}`}>
                {targetIp.trim() || '—'}
                {hostname ? ` (${hostname})` : ''}
              </span>
            </div>
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs ${subSurface}`}
              dir="ltr"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
              <span className={textMuted}>Admin:</span>
              <span className={`font-mono font-semibold ${textPrimary}`}>{sessionUsername.trim() || '—'}</span>
            </div>
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs ${subSurface}`}
              dir="ltr"
            >
              <Monitor className="w-3.5 h-3.5 text-violet-500 shrink-0" />
              <span className={textMuted}>Active User:</span>
              <span className={`font-mono font-semibold ${detectedLoggedInUser ? textPrimary : textMuted}`}>
                {detectedLoggedInUser || (isEn ? 'Not detected' : 'تشخیص داده نشده')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Credentials / RBAC Warning if missing */}
      {!hasCredentials && (
        <div
          className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs ${
            isLightMode
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-amber-950/35 border-amber-500/40 text-amber-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <span>
            {isEn
              ? 'Enter the target workstation IP and ephemeral admin/session credentials in the connection bar above before executing remote commands.'
              : 'برای اجرای دستور روی سیستم کاربر، ابتدا IP سیستم مقصد و نام کاربری/رمز نشست را در کادر بالای صفحه وارد کنید.'}
          </span>
        </div>
      )}

      {/* Shell & Execution Identity Control Panel */}
      <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${cardSurface}`}>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* 1. Shell Engine Selector */}
          <div className={`rounded-xl border p-3.5 space-y-2.5 ${subSurface}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Terminal className="w-4 h-4 text-teal-500 shrink-0" />
                <span className={`text-xs font-bold ${textPrimary}`}>
                  {isEn ? '1. Command Shell Interpreter' : '۱. انتخاب پوسته دستوری (Shell)'}
                </span>
                <FieldInfoTooltip
                  isEn={isEn}
                  isLightMode={isLightMode}
                  title={isEn ? 'Shell Interpreter' : 'انتخاب پوسته دستوری'}
                  infoWhatEn="Choose whether your command runs through Windows PowerShell (powershell.exe), Windows Command Prompt (cmd.exe), or Linux Bash."
                  infoWhatFa="تعیین می‌کند دستور شما توسط موتور Windows PowerShell، خط فرمان کلاسیک Command Prompt (CMD) یا پوسته Bash لینوکس اجرا شود."
                  infoWhyEn="Some troubleshooting utilities and batch syntax (like net use, %USERNAME%, chkdsk flags) behave differently in CMD vs PowerShell object pipelines."
                  infoWhyFa="برخی دستورات قدیمی، متغیرهای %ENV% و اسکریپت‌های مدیریتی در CMD یا PowerShell رفتار و سینتکس متفاوتی دارند."
                  infoExampleEn="PowerShell: Get-Service Spooler | CMD: gpresult /r"
                  infoExampleFa="PowerShell: Get-Service Spooler | CMD: gpresult /r"
                />
              </div>
              {osFamily !== 'unknown' && (
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${
                    osFamily === 'linux'
                      ? isLightMode
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : isLightMode
                      ? 'bg-sky-50 border-sky-200 text-sky-700'
                      : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                  }`}
                >
                  {osFamily === 'linux' ? 'Linux Target' : 'Windows Target'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                {
                  id: 'powershell' as HelpdeskRemoteShellType,
                  titleEn: 'PowerShell',
                  titleFa: 'PowerShell',
                  subEn: osFamily === 'linux' ? 'pwsh (if installed)' : 'powershell.exe',
                  subFa: osFamily === 'linux' ? 'pwsh (در صورت نصب)' : 'powershell.exe',
                  activeCls: isLightMode
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-indigo-500/25 text-indigo-200 border-indigo-400/60 shadow-sm',
                },
                {
                  id: 'cmd' as HelpdeskRemoteShellType,
                  titleEn: 'Command Prompt',
                  titleFa: 'Command Prompt (CMD)',
                  subEn: 'cmd.exe /d /c',
                  subFa: 'cmd.exe /d /c',
                  activeCls: isLightMode
                    ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                    : 'bg-amber-500/25 text-amber-200 border-amber-400/60 shadow-sm',
                },
                {
                  id: 'bash' as HelpdeskRemoteShellType,
                  titleEn: 'Bash (Linux)',
                  titleFa: 'Bash (لینوکس)',
                  subEn: '/bin/bash -lc',
                  subFa: '/bin/bash -lc',
                  activeCls: isLightMode
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                    : 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60 shadow-sm',
                },
              ].map((opt) => {
                const isSelected = selectedShell === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={running}
                    onClick={() => onChangeShell(opt.id)}
                    className={`text-start px-3 py-2.5 rounded-xl border transition cursor-pointer disabled:opacity-60 ${
                      isSelected
                        ? opt.activeCls
                        : isLightMode
                        ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                        : 'bg-slate-900/70 hover:bg-slate-800 border-slate-800 text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-bold truncate">{isEn ? opt.titleEn : opt.titleFa}</div>
                    <div
                      className={`text-[10px] font-mono truncate mt-0.5 ${
                        isSelected ? 'opacity-90' : textMuted
                      }`}
                      dir="ltr"
                    >
                      {isEn ? opt.subEn : opt.subFa}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Execution Access Context Selector (Domain Admin vs Current Logged-In User) */}
          <div className={`rounded-xl border p-3.5 space-y-2.5 ${subSurface}`}>
            <div className="flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-teal-500 shrink-0" />
              <span className={`text-xs font-bold ${textPrimary}`}>
                {isEn ? '2. Execution Access Context (Run As)' : '۲. سطح دسترسی اجرای دستور (Run As)'}
              </span>
              <FieldInfoTooltip
                isEn={isEn}
                isLightMode={isLightMode}
                title={isEn ? 'Execution Access Context' : 'سطح دسترسی اجرای دستور'}
                infoWhatEn="Controls whether the command runs with the remote Domain Admin / elevated session account or inside the active desktop user session on the workstation."
                infoWhatFa="مشخص می‌کند دستور با حساب دامین ادمین (اعتبار نشست مدیریتی) اجرا شود یا مستقیم در نشست کاربری که هم‌اکنون پشت سیستم لاگین است."
                infoWhyEn="User-scoped diagnostics (gpresult /r user policies, HKCU registry, mapped network drives, %APPDATA%, Kerberos tickets) must run as the Current Logged-In User to reflect what the user actually experiences."
                infoWhyFa="بررسی مشکلات مختص کاربر (مثل درایوهای مپ‌شده، رجیستری HKCU، پوشه AppData، تیکت Kerberos یا GPO کاربر) فقط در حالت «کاربر جاری» نتیجه واقعی می‌دهد، در حالی که تعمیرات سیستمی نیازمند «دامین ادمین» است."
                infoExampleEn="Current User: net use / klist | Domain Admin: sc query / netsh"
                infoExampleFa="کاربر جاری: net use / klist | دامین ادمین: netsh / sfc"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={running}
                onClick={() => onChangeContext('domain_admin')}
                className={`text-start px-3.5 py-2.5 rounded-xl border transition cursor-pointer disabled:opacity-60 ${
                  selectedContext === 'domain_admin'
                    ? isLightMode
                      ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                      : 'bg-teal-500/25 text-teal-100 border-teal-400/60 shadow-sm'
                    : isLightMode
                    ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                    : 'bg-slate-900/70 hover:bg-slate-800 border-slate-800 text-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEn ? 'Domain Admin / Session Admin' : 'دامین ادمین (دسترسی نشست)'}</span>
                </div>
                <div
                  className={`text-[10px] font-mono truncate mt-0.5 ${
                    selectedContext === 'domain_admin' ? 'opacity-90' : textMuted
                  }`}
                  dir="ltr"
                >
                  {sessionUsername.trim() || (isEn ? 'Elevated session account' : 'حساب ادمین نشست')}
                </div>
              </button>

              <button
                type="button"
                disabled={running}
                onClick={() => onChangeContext('current_user')}
                className={`text-start px-3.5 py-2.5 rounded-xl border transition cursor-pointer disabled:opacity-60 ${
                  selectedContext === 'current_user'
                    ? isLightMode
                      ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                      : 'bg-violet-500/25 text-violet-100 border-violet-400/60 shadow-sm'
                    : isLightMode
                    ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                    : 'bg-slate-900/70 hover:bg-slate-800 border-slate-800 text-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEn ? 'Current Logged-In User' : 'کاربر جاری سیستم (Active User)'}</span>
                </div>
                <div
                  className={`text-[10px] font-mono truncate mt-0.5 ${
                    selectedContext === 'current_user' ? 'opacity-90' : textMuted
                  }`}
                  dir="ltr"
                >
                  {detectedLoggedInUser || (isEn ? 'Detected live on endpoint' : 'تشخیص خودکار کاربر فعال')}
                </div>
              </button>
            </div>

            {selectedContext === 'current_user' && !detectedLoggedInUser && (
              <div
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-1.5 ${
                  isLightMode
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-amber-950/30 border-amber-500/35 text-amber-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>
                  {isEn
                    ? 'Active desktop user has not been cached yet — it will be verified live on the endpoint when you execute.'
                    : 'نام کاربر لاگین‌شده هنوز کش نشده است؛ هنگام اجرای دستور به صورت زنده روی سیستم بررسی می‌شود (در صورت عدم لاگین کاربر، خطا برگردانده می‌شود).'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Optional Working Directory + Timeout Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-8 space-y-1">
            <div className="flex items-center gap-1.5">
              <FolderOpen className="w-3.5 h-3.5 text-teal-500 shrink-0" />
              <label className={`text-[11px] font-semibold ${textSecondary}`}>
                {isEn ? 'Working Directory (Optional)' : 'مسیر کاری / پوشه شروع دستور (اختیاری)'}
              </label>
              <FieldInfoTooltip
                isEn={isEn}
                isLightMode={isLightMode}
                title={isEn ? 'Working Directory' : 'مسیر کاری (Working Directory)'}
                infoWhatEn="Optional folder path where CMD or PowerShell begins executing the command on the endpoint. Leave empty for the target account default profile directory."
                infoWhatFa="مسیر پوشه‌ای که دستور از داخل آن روی سیستم مقصد اجرا می‌شود. اگر خالی بگذارید به‌طور پیش‌فرض از پروفایل حساب اجراکننده استفاده می‌شود."
                infoWhyEn="Remote commands execute statelessly per run; setting a working directory avoids needing manual cd prefixes."
                infoWhyFa="هر اجرا به صورت مستقل انجام می‌شود؛ با تعیین این مسیر دیگر نیازی به نوشتن دستور cd در ابتدای هر فرمان نخواهید داشت."
                infoExampleEn="C:\\Windows\\System32 or %USERPROFILE%\\Desktop or /var/log"
                infoExampleFa="C:\\Windows\\System32 یا %USERPROFILE%\\Desktop یا /var/log"
              />
            </div>
            <input
              type="text"
              dir="ltr"
              value={workingDirectory}
              disabled={running}
              onChange={(e) => onChangeWorkingDirectory(e.target.value)}
              placeholder={
                selectedShell === 'bash'
                  ? isEn
                    ? 'Default user home (e.g. /var/log or /opt)'
                    : 'پیش‌فرض دایرکتوری کاربر (مثلاً /var/log)'
                  : isEn
                  ? 'Default profile folder (e.g. C:\\Windows\\System32 or %USERPROFILE%)'
                  : 'پیش‌فرض پروفایل کاربر (مثلاً C:\\Windows\\System32 یا %USERPROFILE%)'
              }
              className={`w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none transition ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-teal-500'
                  : 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-teal-400'
              }`}
            />
          </div>

          <div className="md:col-span-4 space-y-1">
            <div className="flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5 text-teal-500 shrink-0" />
              <label className={`text-[11px] font-semibold ${textSecondary}`}>
                {isEn ? 'Execution Timeout (5–120 sec)' : 'محدودیت زمان اجرا (۵ تا ۱۲۰ ثانیه)'}
              </label>
              <FieldInfoTooltip
                isEn={isEn}
                isLightMode={isLightMode}
                title={isEn ? 'Execution Timeout' : 'محدودیت زمان اجرا'}
                infoWhatEn="Maximum seconds the endpoint waits for your command before forcefully terminating the child process tree and returning partial output."
                infoWhatFa="حداکثر زمان مجاز به ثانیه برای اتمام دستور؛ در صورت طولانی شدن، پروسس متوقف شده و خروجی تا آن لحظه همراه با کد ۱۲۴ برگردانده می‌شود."
                infoWhyEn="Prevents hanging interactive prompts or endless commands (like ping -t) from locking the remote session."
                infoWhyFa="از قفل شدن نشست یا بی‌نهایت ماندن دستوراتی مثل ping -t جلوگیری می‌کند."
                infoExampleEn="30s for quick checks, 90–120s for gpresult / dism queries"
                infoExampleFa="۳۰ ثانیه برای دستورات سریع، ۹۰ تا ۱۲۰ ثانیه برای دستورات زمان‌بر"
              />
            </div>
            <select
              value={timeoutSeconds}
              disabled={running}
              onChange={(e) => onChangeTimeoutSeconds(Number(e.target.value) || 30)}
              className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold outline-none transition cursor-pointer ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-900 focus:border-teal-500'
                  : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-teal-400'
              }`}
            >
              {[15, 30, 60, 90, 120].map((sec) => (
                <option key={sec} value={sec}>
                  {sec} {isEn ? 'seconds' : 'ثانیه'}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Diagnostic Command Snippets */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className={`text-[11px] font-semibold ${textMuted}`}>
              {isEn
                ? 'Quick Diagnostic Templates (click to insert into editor):'
                : 'الگوهای آماده عیب‌یابی (با کلیک در کادر دستور قرار می‌گیرد):'}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {snippets.map((snip) => (
              <button
                key={snip.id}
                type="button"
                disabled={running}
                onClick={() => {
                  setCommandInput(snip.command);
                  setTimeout(() => textareaRef.current?.focus(), 0);
                }}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer disabled:opacity-50 ${
                  isLightMode
                    ? 'bg-slate-50 hover:bg-teal-50 border-slate-200 hover:border-teal-300 text-slate-700 hover:text-teal-800'
                    : 'bg-slate-950/70 hover:bg-teal-950/40 border-slate-800 hover:border-teal-500/40 text-slate-300 hover:text-teal-200'
                }`}
                title={snip.command}
              >
                {isEn ? snip.labelEn : snip.labelFa}
              </button>
            ))}
          </div>
        </div>

        {/* Command Prompt / PowerShell Input Box */}
        <div className="space-y-2">
          <div
            className={`rounded-xl border overflow-hidden ${
              isLightMode ? 'border-slate-300 bg-slate-950' : 'border-slate-700/80 bg-slate-950'
            }`}
          >
            <div
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-slate-800 bg-slate-900/90 text-[11px] font-mono text-slate-300"
              dir="ltr"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                    selectedShell === 'powershell'
                      ? 'bg-indigo-500/25 text-indigo-300 border border-indigo-500/40'
                      : selectedShell === 'cmd'
                      ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                      : 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                  }`}
                >
                  {selectedShell}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                    selectedContext === 'current_user'
                      ? 'bg-violet-500/25 text-violet-200 border border-violet-500/40'
                      : 'bg-cyan-500/25 text-cyan-200 border border-cyan-500/40'
                  }`}
                >
                  {selectedContext === 'current_user'
                    ? `Current User: ${detectedLoggedInUser || 'Active Desktop Session'}`
                    : `Domain Admin: ${sessionUsername || 'Session Admin'}`}
                </span>
                {workingDirectory.trim() && (
                  <span className="text-slate-400 truncate max-w-[240px]">{workingDirectory.trim()}</span>
                )}
              </div>
              <span className="text-[10px] text-slate-400">
                {isEn ? 'Ctrl+Enter to Execute • Stateless Shell' : 'Ctrl+Enter برای اجرا • اجرای مستقل هر دستور'}
              </span>
            </div>

            <textarea
              ref={textareaRef}
              dir="ltr"
              rows={4}
              disabled={running}
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleRun();
                }
              }}
              placeholder={
                selectedShell === 'powershell'
                  ? 'PS> Get-Process | Sort-Object CPU -Descending | Select-Object -First 10'
                  : selectedShell === 'cmd'
                  ? 'C:\\> ipconfig /all && whoami'
                  : '$ whoami && uname -a'
              }
              className="w-full p-3.5 bg-slate-950 text-emerald-300 placeholder:text-slate-600 font-mono text-xs leading-relaxed outline-none resize-y min-h-[96px]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={`text-[11px] ${textMuted}`}>
              {isEn
                ? 'Note: Each execution starts a clean non-interactive shell; avoid commands that pause waiting for keyboard input.'
                : 'نکته: هر فرمان در یک پوسته غیرتعاملی تازه اجرا می‌شود؛ از اجرای دستوراتی که منتظر ورودی صفحه‌کلید (مثل pause) می‌مانند خودداری کنید.'}
            </p>
            <div className="flex items-center gap-2">
              {commandInput.length > 0 && (
                <button
                  type="button"
                  disabled={running}
                  onClick={() => setCommandInput('')}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer disabled:opacity-50 ${
                    isLightMode
                      ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                >
                  {isEn ? 'Clear Input' : 'پاک کردن کادر'}
                </button>
              )}
              <button
                type="button"
                disabled={running || !commandInput.trim() || !hasCredentials || !canExecuteCommands}
                onClick={handleRun}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white shadow-md shadow-teal-500/20 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                <span>
                  {running
                    ? isEn
                      ? 'Executing on Endpoint...'
                      : 'در حال اجرا روی سیستم...'
                    : isEn
                    ? 'Execute Command'
                    : 'اجرای دستور'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Inline Execution Error Banner + Antivirus Timeout Helper */}
        {error && (
          <div
            className={`rounded-xl border p-3.5 text-xs space-y-2 ${
              isLightMode
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-rose-950/35 border-rose-500/40 text-rose-200'
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span className="leading-relaxed font-medium">{error}</span>
            </div>
            <TimeoutAntivirusHint
              errorText={error}
              isEn={isEn}
              isLightMode={isLightMode}
              canViewSecurityAv={canViewSecurityAv}
              canControlAntivirus={canControlAntivirus}
              onGoToAntivirus={onNavigateToSecurityAv}
            />
          </div>
        )}
      </div>

      {/* Live Execution Output Console Transcript */}
      <div className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-teal-500 shrink-0" />
            <h4 className={`text-sm font-bold ${textPrimary}`}>
              {isEn ? 'Execution Output & Session Console History' : 'خروجی دستورات و تاریخچه نشست فعلی'}
            </h4>
            <span
              className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold ${
                isLightMode
                  ? 'bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              {history.length}
            </span>
          </div>

          {history.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportTranscript}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  isLightMode
                    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isEn ? 'Export .TXT' : 'خروجی TXT'}</span>
              </button>
              <button
                type="button"
                onClick={onClearHistory}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  isLightMode
                    ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                    : 'bg-rose-950/35 hover:bg-rose-900/45 border-rose-500/35 text-rose-300'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Clear Console' : 'پاک‌سازی تاریخچه'}</span>
              </button>
            </div>
          )}
        </div>

        {history.length === 0 ? (
          <div
            className={`rounded-xl border border-dashed p-8 text-center space-y-2 ${
              isLightMode ? 'border-slate-300 bg-slate-50/70' : 'border-slate-800 bg-slate-950/40'
            }`}
          >
            <Terminal className={`w-8 h-8 mx-auto opacity-45 ${textMuted}`} />
            <div className={`text-xs font-semibold ${textSecondary}`}>
              {isEn ? 'No commands executed in this session yet.' : 'هنوز دستوری در این نشست اجرا نشده است.'}
            </div>
            <p className={`text-[11px] max-w-md mx-auto ${textMuted}`}>
              {isEn
                ? 'Choose CMD or PowerShell, pick Domain Admin or Current Logged-In User, and run any diagnostic command to inspect real endpoint output here.'
                : 'نوع پوسته (CMD یا PowerShell) و سطح دسترسی (دامین ادمین یا کاربر جاری) را انتخاب کرده و دستور خود را اجرا کنید تا خروجی واقعی سیستم اینجا نمایش داده شود.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((entry) => {
              const r = entry.result;
              const combinedCopy = [
                `$ ${r.command}`,
                r.stdout ? r.stdout.trimEnd() : '',
                r.stderr ? `[STDERR]\n${r.stderr.trimEnd()}` : '',
              ]
                .filter(Boolean)
                .join('\n\n');
              const isCopied = copiedId === entry.id;

              return (
                <div
                  key={entry.id}
                  className={`rounded-xl border overflow-hidden ${
                    r.timedOut
                      ? isLightMode
                        ? 'border-amber-300 bg-white'
                        : 'border-amber-500/40 bg-slate-950/85'
                      : r.success
                      ? isLightMode
                        ? 'border-slate-200 bg-white'
                        : 'border-slate-800 bg-slate-950/85'
                      : isLightMode
                      ? 'border-rose-200 bg-white'
                      : 'border-rose-500/40 bg-slate-950/85'
                  }`}
                >
                  {/* Entry Metadata Bar */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b text-[11px] ${
                      isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/90 border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded font-mono font-bold uppercase border ${
                          r.shell === 'powershell'
                            ? isLightMode
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/35'
                            : r.shell === 'cmd'
                            ? isLightMode
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                            : isLightMode
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                        }`}
                      >
                        {r.shell}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-semibold border ${
                          r.executionContext === 'current_user'
                            ? isLightMode
                              ? 'bg-violet-50 text-violet-800 border-violet-200'
                              : 'bg-violet-500/20 text-violet-300 border-violet-500/35'
                            : isLightMode
                            ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
                            : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/35'
                        }`}
                      >
                        {r.executionContext === 'current_user' ? (
                          <UserCheck className="w-3 h-3" />
                        ) : (
                          <ShieldCheck className="w-3 h-3" />
                        )}
                        <span>
                          {r.executionContext === 'current_user'
                            ? isEn
                              ? 'Current User'
                              : 'کاربر جاری'
                            : isEn
                            ? 'Domain Admin'
                            : 'دامین ادمین'}
                        </span>
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono font-bold border ${
                          r.timedOut
                            ? isLightMode
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                            : r.exitCode === 0
                            ? isLightMode
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                            : isLightMode
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-rose-500/20 text-rose-300 border-rose-500/35'
                        }`}
                        dir="ltr"
                      >
                        {r.timedOut ? (
                          <>
                            <Clock className="w-3 h-3" />
                            <span>TIMEOUT (124)</span>
                          </>
                        ) : r.exitCode === 0 ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Exit 0</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="w-3 h-3" />
                            <span>Exit {r.exitCode}</span>
                          </>
                        )}
                      </span>

                      <span className={`font-mono ${textSecondary}`} dir="ltr">
                        whoami: <strong>{r.executedAs || '—'}</strong>
                      </span>

                      <span className={`font-mono ${textMuted}`} dir="ltr">
                        • {r.durationMs}ms • {r.protocolUsed}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className={`font-mono text-[10px] ${textMuted}`} dir="ltr">
                        {formatTimeShort(r.executedAt, isEn)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeShell(r.shell);
                          onChangeContext(r.executionContext);
                          if (r.workingDirectory) onChangeWorkingDirectory(r.workingDirectory);
                          setCommandInput(r.command);
                          setTimeout(() => textareaRef.current?.focus(), 0);
                        }}
                        title={isEn ? 'Load command back into editor' : 'بارگذاری مجدد دستور در ویرایشگر'}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold transition cursor-pointer ${
                          isLightMode
                            ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{isEn ? 'Reuse' : 'استفاده مجدد'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(entry.id, combinedCopy)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold transition cursor-pointer ${
                          isLightMode
                            ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                      >
                        {isCopied ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{isCopied ? (isEn ? 'Copied' : 'کپی شد') : isEn ? 'Copy' : 'کپی'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Executed Command + Working Dir */}
                  <div
                    className="px-3.5 py-2.5 bg-slate-950 text-slate-100 font-mono text-xs border-b border-slate-800/80"
                    dir="ltr"
                  >
                    <div className="text-[10px] text-slate-400 mb-1 truncate">
                      {r.resolvedWorkingDirectory || (r.osFamily === 'linux' ? '~' : 'C:\\')}
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-teal-400 font-bold select-none shrink-0">
                        {r.shell === 'powershell' ? 'PS>' : r.shell === 'cmd' ? 'C:\\>' : '$'}
                      </span>
                      <pre className="whitespace-pre-wrap break-all text-sky-300 font-mono text-xs flex-1">
                        {r.command}
                      </pre>
                    </div>
                  </div>

                  {/* STDOUT / STDERR Output */}
                  <div className="bg-slate-950 px-3.5 py-3 space-y-2.5 font-mono text-xs" dir="ltr">
                    {r.stdout ? (
                      <div className="space-y-1">
                        <pre className="whitespace-pre-wrap break-words text-slate-100 leading-relaxed max-h-[420px] overflow-y-auto">
                          {r.stdout}
                        </pre>
                        {r.stdoutTruncated && (
                          <div className="text-[10px] text-amber-400">
                            [Output truncated at 128 KB to protect session payload limits]
                          </div>
                        )}
                      </div>
                    ) : null}

                    {r.stderr ? (
                      <div className="rounded-lg border border-rose-500/35 bg-rose-950/35 p-2.5 space-y-1">
                        <div className="text-[10px] font-bold uppercase text-rose-400">STDERR</div>
                        <pre className="whitespace-pre-wrap break-words text-rose-200 leading-relaxed max-h-[260px] overflow-y-auto">
                          {r.stderr}
                        </pre>
                        {r.stderrTruncated && (
                          <div className="text-[10px] text-amber-400">
                            [Error stream truncated at 128 KB]
                          </div>
                        )}
                      </div>
                    ) : null}

                    {!r.stdout && !r.stderr && (
                      <div className="text-[11px] text-slate-400 italic">
                        {r.timedOut
                          ? isEn
                            ? '(Command timed out with no console output produced.)'
                            : '(زمان اجرای دستور به پایان رسید و خروجی متنی تولید نشد.)'
                          : isEn
                          ? `(Completed with exit code ${r.exitCode}; no console output returned.)`
                          : `(دستور با کد خروج ${r.exitCode} به پایان رسید؛ خروجی متنی نداشت.)`}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
