import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Terminal,
  Loader2,
  ShieldCheck,
  UserCheck,
  AlertTriangle,
  AlertCircle,
  Copy,
  Check,
  Download,
  FolderOpen,
  Sparkles,
  Server,
  Monitor,
  Plug,
  PowerOff,
  RotateCcw,
  Maximize2,
  Zap,
  X,
} from 'lucide-react';
import { ITheme } from '@xterm/xterm';
import {
  HelpdeskProtocol,
  HelpdeskRemoteShellType,
  HelpdeskRemoteExecutionContext,
} from '../../services/api';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import { TimeoutAntivirusHint } from './TimeoutAntivirusHint';
import { XtermTerminal, XtermTerminalHandle } from '../terminal/XtermTerminal';

export interface CommandShellTabProps {
  isLightMode: boolean;
  isEn: boolean;
  targetIp: string;
  hostname?: string;
  osFamily?: 'windows' | 'linux' | 'unknown';
  protocol: HelpdeskProtocol;
  port?: number;
  jeaConfigName?: string;
  sessionUsername: string;
  sessionPassword: string;
  detectedLoggedInUser: string;
  hasCredentials: boolean;
  canExecuteCommands: boolean;
  canViewSecurityAv: boolean;
  canControlAntivirus: boolean;
  selectedShell: HelpdeskRemoteShellType;
  selectedContext: HelpdeskRemoteExecutionContext;
  workingDirectory: string;
  onChangeShell: (shell: HelpdeskRemoteShellType) => void;
  onChangeContext: (ctx: HelpdeskRemoteExecutionContext) => void;
  onChangeWorkingDirectory: (dir: string) => void;
  onConnectionStateChange?: (connected: boolean) => void;
  onNavigateToSecurityAv: () => void;
}

type ConnectionState = 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error';
type ViewportPreset = 'compact' | 'standard' | 'tall';

interface QuickSnippetItem {
  id: string;
  labelEn: string;
  labelFa: string;
  command: string;
}

interface SessionReadyMeta {
  host: string;
  hostname: string;
  osFamily: 'windows' | 'linux';
  protocolUsed: string;
  portUsed: number;
  shell: HelpdeskRemoteShellType;
  executionContext: HelpdeskRemoteExecutionContext;
  executedAs: string;
  loggedInUser: string;
  resolvedWorkingDirectory: string;
  mode: 'conpty' | 'ssh_pty' | 'pipe_pty';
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
      command:
        'Get-NetIPConfiguration | Select-Object InterfaceAlias, IPv4Address, IPv4DefaultGateway, DNSServer | Format-List',
    },
    {
      id: 'ps_drives',
      labelEn: 'Drives & Shares',
      labelFa: 'درایوها و شیرفولدرها',
      command:
        'Get-PSDrive -PSProvider FileSystem | Select-Object Name, Root, @{N="FreeGB";E={[math]::Round($_.Free/1GB,2)}}, DisplayRoot | Format-Table -AutoSize',
    },
    {
      id: 'ps_top_proc',
      labelEn: 'Top CPU Processes',
      labelFa: 'پروسس‌های پرمصرف CPU',
      command:
        'Get-Process | Sort-Object CPU -Descending | Select-Object -First 12 Name, Id, @{N="CPU_s";E={[math]::Round($_.CPU,1)}}, @{N="RAM_MB";E={[math]::Round($_.WorkingSet64/1MB,1)}} | Format-Table -AutoSize',
    },
    {
      id: 'ps_klist',
      labelEn: 'Kerberos Tickets',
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
      labelEn: 'net use',
      labelFa: 'درایوهای شبکه (net use)',
      command: 'net use',
    },
    {
      id: 'cmd_net_user',
      labelEn: 'net user /domain',
      labelFa: 'اطلاعات اکانت دامین',
      command: 'net user /domain %USERNAME%',
    },
    {
      id: 'cmd_route',
      labelEn: 'route print -4',
      labelFa: 'جدول مسیریابی (route)',
      command: 'route print -4',
    },
  ],
  bash: [
    {
      id: 'sh_whoami',
      labelEn: 'whoami && id',
      labelFa: 'هویت کاربر و گروه‌ها',
      command: 'whoami && id',
    },
    {
      id: 'sh_uname',
      labelEn: 'uname -a && uptime',
      labelFa: 'کرنل و آپتایم',
      command: 'uname -a && uptime',
    },
    {
      id: 'sh_ip',
      labelEn: 'ip -br a && ip route',
      labelFa: 'اینترفیس‌های شبکه',
      command: 'ip -br a && ip route',
    },
    {
      id: 'sh_df',
      labelEn: 'df -h',
      labelFa: 'فضای دیسک‌ها',
      command: 'df -h',
    },
    {
      id: 'sh_failed',
      labelEn: 'systemctl --failed',
      labelFa: 'سرویس‌های خطادار',
      command: 'systemctl --failed --no-pager',
    },
  ],
};

function readPortalJwtToken(): string {
  try {
    return (
      sessionStorage.getItem('nettopology_auth_token_v1') ||
      localStorage.getItem('nettopology_auth_token_v1') ||
      ''
    );
  } catch {
    return '';
  }
}

function readSimulatedRoleHeader(): string {
  try {
    const val =
      sessionStorage.getItem('nettopology_simulated_role_v1') ||
      localStorage.getItem('nettopology_simulated_role_v1') ||
      '';
    return val && val !== 'actual-user' && val !== 'none' ? val : '';
  } catch {
    return '';
  }
}

export const CommandShellTab: React.FC<CommandShellTabProps> = ({
  isLightMode,
  isEn,
  targetIp,
  hostname,
  osFamily = 'unknown',
  protocol,
  port,
  jeaConfigName,
  sessionUsername,
  sessionPassword,
  detectedLoggedInUser,
  hasCredentials,
  canExecuteCommands,
  canViewSecurityAv,
  canControlAntivirus,
  selectedShell,
  selectedContext,
  workingDirectory,
  onChangeShell,
  onChangeContext,
  onChangeWorkingDirectory,
  onConnectionStateChange,
  onNavigateToSecurityAv,
}) => {
  const [connState, setConnState] = useState<ConnectionState>('idle');
  const [connError, setConnError] = useState<string | null>(null);
  const [sessionMeta, setSessionMeta] = useState<SessionReadyMeta | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showSnippetsBar, setShowSnippetsBar] = useState<boolean>(false);
  const [showCwdEditor, setShowCwdEditor] = useState<boolean>(false);
  const [cwdDraft, setCwdDraft] = useState<string>(workingDirectory);
  const [viewportPreset, setViewportPreset] = useState<ViewportPreset>('standard');

  const xtermRef = useRef<XtermTerminalHandle | null>(null);
  const termBoxRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const connIdRef = useRef<number>(0);
  const manualDisconnectRef = useRef<boolean>(false);
  const pendingCommandQueueRef = useRef<string[]>([]);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dimsRef = useRef<{ cols: number; rows: number }>({ cols: 120, rows: 30 });

  const cardSurface = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/85 border-slate-800 shadow-lg';
  const textSecondary = isLightMode ? 'text-slate-600' : 'text-slate-300';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const snippets = useMemo(
    () => QUICK_SNIPPETS[selectedShell] || QUICK_SNIPPETS.powershell,
    [selectedShell]
  );

  const effectiveHostLabel = useMemo(
    () => (sessionMeta?.hostname || hostname || targetIp || 'WORKSTATION').trim(),
    [sessionMeta?.hostname, hostname, targetIp]
  );

  const effectiveUserLabel = useMemo(() => {
    if (sessionMeta?.executedAs) return sessionMeta.executedAs;
    if (selectedContext === 'current_user') {
      return (detectedLoggedInUser || 'Current User').replace(/^.*\\/, '');
    }
    return (sessionUsername || 'Administrator').replace(/^.*\\/, '');
  }, [sessionMeta?.executedAs, selectedContext, detectedLoggedInUser, sessionUsername]);

  const displayCwd = useMemo(() => {
    if (workingDirectory.trim()) return workingDirectory.trim();
    if (sessionMeta?.resolvedWorkingDirectory) return sessionMeta.resolvedWorkingDirectory;
    return osFamily === 'linux' || selectedShell === 'bash' ? '~' : 'C:\\Windows\\System32';
  }, [workingDirectory, sessionMeta?.resolvedWorkingDirectory, osFamily, selectedShell]);

  useEffect(() => {
    setCwdDraft(workingDirectory);
  }, [workingDirectory]);

  // Authentic shell palettes for xterm.js + chrome header
  const terminalPalette = useMemo((): {
    frameBorder: string;
    titleBarBg: string;
    activeTabBg: string;
    canvasHex: string;
    statusBg: string;
    tabTitle: string;
    badgeText: string;
    badgeStyle: string;
    xtermTheme: ITheme;
  } => {
    if (selectedShell === 'powershell') {
      return {
        frameBorder: isLightMode ? 'border-slate-700' : 'border-sky-500/35',
        titleBarBg: 'bg-[#1c2331] border-b border-[#2b374d]',
        activeTabBg: 'bg-[#012456] text-white border-t-2 border-t-sky-400',
        canvasHex: '#012456',
        statusBg: 'bg-[#011a3d] border-t border-sky-900/60',
        tabTitle: `${selectedContext === 'current_user' ? effectiveUserLabel : 'Administrator'}: Windows PowerShell`,
        badgeText: 'PS',
        badgeStyle: 'bg-sky-500 text-slate-950',
        xtermTheme: {
          background: '#012456',
          foreground: '#f1f5f9',
          cursor: '#38bdf8',
          cursorAccent: '#012456',
          selectionBackground: 'rgba(56, 189, 248, 0.35)',
          black: '#0c0c0c',
          red: '#c50f1f',
          green: '#13a10e',
          yellow: '#c19c00',
          blue: '#0037da',
          magenta: '#881798',
          cyan: '#3a96dd',
          white: '#cccccc',
          brightBlack: '#767676',
          brightRed: '#e74856',
          brightGreen: '#16c60c',
          brightYellow: '#f9f1a5',
          brightBlue: '#3b78ff',
          brightMagenta: '#b4009e',
          brightCyan: '#61d6d6',
          brightWhite: '#f2f2f2',
        },
      };
    }
    if (selectedShell === 'cmd') {
      return {
        frameBorder: isLightMode ? 'border-slate-800' : 'border-slate-700',
        titleBarBg: 'bg-[#1f1f1f] border-b border-[#333333]',
        activeTabBg: 'bg-[#0c0c0c] text-slate-100 border-t-2 border-t-amber-400',
        canvasHex: '#0c0c0c',
        statusBg: 'bg-[#141414] border-t border-[#2a2a2a]',
        tabTitle: `${selectedContext === 'current_user' ? effectiveUserLabel : 'Administrator'}: Command Prompt`,
        badgeText: 'C:\\>',
        badgeStyle: 'bg-amber-400 text-slate-950',
        xtermTheme: {
          background: '#0c0c0c',
          foreground: '#cccccc',
          cursor: '#ffffff',
          cursorAccent: '#0c0c0c',
          selectionBackground: 'rgba(255, 255, 255, 0.28)',
          black: '#0c0c0c',
          red: '#c50f1f',
          green: '#13a10e',
          yellow: '#c19c00',
          blue: '#0037da',
          magenta: '#881798',
          cyan: '#3a96dd',
          white: '#cccccc',
          brightBlack: '#767676',
          brightRed: '#e74856',
          brightGreen: '#16c60c',
          brightYellow: '#f9f1a5',
          brightBlue: '#3b78ff',
          brightMagenta: '#b4009e',
          brightCyan: '#61d6d6',
          brightWhite: '#f2f2f2',
        },
      };
    }
    return {
      frameBorder: isLightMode ? 'border-slate-800' : 'border-emerald-500/35',
      titleBarBg: 'bg-[#181b20] border-b border-[#2a303b]',
      activeTabBg: 'bg-[#0c0f14] text-emerald-100 border-t-2 border-t-emerald-400',
      canvasHex: '#0c0f14',
      statusBg: 'bg-[#11161d] border-t border-slate-800',
      tabTitle: `${effectiveUserLabel}@${effectiveHostLabel}: ~`,
      badgeText: '$_',
      badgeStyle: 'bg-emerald-500 text-slate-950',
      xtermTheme: {
        background: '#0c0f14',
        foreground: '#e2e8f0',
        cursor: '#34d399',
        cursorAccent: '#0c0f14',
        selectionBackground: 'rgba(52, 211, 153, 0.3)',
      },
    };
  }, [selectedShell, isLightMode, selectedContext, effectiveUserLabel, effectiveHostLabel]);

  const stopHeartbeat = useCallback(() => {
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  }, []);

  const closeActiveSocket = useCallback(
    (markDisconnected = true) => {
      connIdRef.current += 1;
      stopHeartbeat();
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'close' }));
          }
        } catch {}
        try {
          ws.close(1000, 'Session closed');
        } catch {}
      }
      if (markDisconnected) {
        setConnState('disconnected');
        setSessionMeta(null);
      }
    },
    [stopHeartbeat]
  );

  const onConnectionStateChangeRef = useRef(onConnectionStateChange);
  onConnectionStateChangeRef.current = onConnectionStateChange;

  const isConnActive = connState === 'connected' || connState === 'connecting';

  // Sync connection active flag to HelpDeskView tab badge without re-firing on callback identity changes
  useEffect(() => {
    onConnectionStateChangeRef.current?.(isConnActive);
  }, [isConnActive]);

  useEffect(() => {
    return () => {
      onConnectionStateChangeRef.current?.(false);
    };
  }, []);

  // Strictly fit xterm inside fixed viewport height whenever container size or preset changes
  useEffect(() => {
    const el = termBoxRef.current;
    if (!el) return;
    let rafId: number | null = null;
    const fitOnce = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        xtermRef.current?.fit();
      });
    };
    fitOnce();

    let obs: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      obs = new ResizeObserver(() => fitOnce());
      obs.observe(el);
    }
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      obs?.disconnect();
    };
  }, [viewportPreset]);

  const connectPersistentSession = useCallback(
    (overrideWorkingDir?: string) => {
      if (!canExecuteCommands || !hasCredentials || !targetIp.trim() || !sessionUsername.trim() || !sessionPassword) {
        return;
      }

      manualDisconnectRef.current = false;
      closeActiveSocket(false);
      const myConnId = ++connIdRef.current;
      setConnState('connecting');
      setConnError(null);
      setSessionMeta(null);

      xtermRef.current?.fit();
      const term = xtermRef.current?.getTerminal();
      const cols = Math.max(40, term?.cols || dimsRef.current.cols || 120);
      const rows = Math.max(10, term?.rows || dimsRef.current.rows || 30);
      dimsRef.current = { cols, rows };

      xtermRef.current?.writeln(
        `\x1b[90m[${isEn ? 'Connecting persistent shell' : 'در حال برقراری نشست پایدار ترمینال'}: ${selectedShell.toUpperCase()} (${selectedContext}) → ${targetIp.trim()} ...]\x1b[0m`
      );

      const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = readPortalJwtToken();
      const simRole = readSimulatedRoleHeader();
      const q = new URLSearchParams();
      if (token) q.set('token', token);
      if (simRole) q.set('simulatedRole', simRole);
      const wsUrl = `${wsProto}//${window.location.host}/ws/helpdesk-shell${q.toString() ? `?${q.toString()}` : ''}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (myConnId !== connIdRef.current) {
          try {
            ws.close();
          } catch {}
          return;
        }
        const effectiveWd =
          overrideWorkingDir !== undefined ? overrideWorkingDir.trim() : workingDirectory.trim();
        ws.send(
          JSON.stringify({
            type: 'init',
            token,
            simulatedRole: simRole || undefined,
            targetIp: targetIp.trim(),
            protocol,
            port,
            jeaConfigName: jeaConfigName?.trim() || undefined,
            username: sessionUsername.trim(),
            password: sessionPassword,
            shell: selectedShell,
            executionContext: selectedContext,
            workingDirectory: effectiveWd || undefined,
            cols,
            rows,
            lang: isEn ? 'en' : 'fa',
          })
        );

        stopHeartbeat();
        heartbeatRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'ping' }));
            } catch {}
          }
        }, 25000);
      };

      ws.onmessage = (ev) => {
        if (myConnId !== connIdRef.current) return;
        let msg: any;
        try {
          msg = JSON.parse(String(ev.data || ''));
        } catch {
          return;
        }
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'output' && typeof msg.data === 'string') {
          xtermRef.current?.write(msg.data);
          return;
        }

        if (msg.type === 'ready') {
          setConnState('connected');
          setConnError(null);
          setSessionMeta({
            host: String(msg.host || targetIp),
            hostname: String(msg.hostname || hostname || targetIp),
            osFamily: msg.osFamily === 'linux' ? 'linux' : 'windows',
            protocolUsed: String(msg.protocolUsed || ''),
            portUsed: Number(msg.portUsed || 0),
            shell: (msg.shell || selectedShell) as HelpdeskRemoteShellType,
            executionContext: (msg.executionContext || selectedContext) as HelpdeskRemoteExecutionContext,
            executedAs: String(msg.executedAs || ''),
            loggedInUser: String(msg.loggedInUser || ''),
            resolvedWorkingDirectory: String(msg.resolvedWorkingDirectory || ''),
            mode: msg.mode || 'conpty',
          });
          xtermRef.current?.clear();
          xtermRef.current?.fit();
          xtermRef.current?.focus();

          if (pendingCommandQueueRef.current.length > 0) {
            const queued = [...pendingCommandQueueRef.current];
            pendingCommandQueueRef.current = [];
            for (const cmd of queued) {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'input', data: cmd }));
              }
            }
          }
          return;
        }

        if (msg.type === 'error') {
          const errText =
            (isEn ? msg.error : msg.errorFa || msg.error) ||
            (isEn ? 'Interactive terminal connection error.' : 'خطا در اتصال زنده ترمینال.');
          setConnError(errText);
          setConnState('error');
          xtermRef.current?.writeln(`\r\n\x1b[31m[ERROR] ${errText}\x1b[0m`);
          return;
        }

        if (msg.type === 'exit') {
          stopHeartbeat();
          if (wsRef.current === ws) {
            wsRef.current = null;
          }
          setConnState('disconnected');
          setSessionMeta(null);
          xtermRef.current?.writeln(
            `\r\n\x1b[33m[${isEn ? 'Session closed' : 'نشست بسته شد'}${msg.code !== undefined ? ` (exit ${msg.code})` : ''}]\x1b[0m`
          );
        }
      };

      ws.onerror = () => {
        if (myConnId !== connIdRef.current) return;
        stopHeartbeat();
        setConnState((prev) => (prev === 'connected' ? 'error' : prev));
        setConnError((prev) =>
          prev ||
          (isEn
            ? 'WebSocket terminal connection dropped or could not reach backend gateway.'
            : 'ارتباط وب‌سوکت ترمینال قطع شد یا به سرور متصل نشد.')
        );
      };

      ws.onclose = (ev) => {
        if (myConnId !== connIdRef.current) return;
        stopHeartbeat();
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        setSessionMeta(null);
        setConnState((prev) => {
          if (prev === 'error') return 'error';
          return 'disconnected';
        });
        if (ev.code !== 1000 && ev.reason) {
          xtermRef.current?.writeln(`\r\n\x1b[90m[Disconnected: ${ev.reason}]\x1b[0m`);
        }
      };
    },
    [
      canExecuteCommands,
      hasCredentials,
      targetIp,
      sessionUsername,
      sessionPassword,
      closeActiveSocket,
      isEn,
      selectedShell,
      selectedContext,
      workingDirectory,
      protocol,
      port,
      jeaConfigName,
      stopHeartbeat,
      hostname,
    ]
  );

  // Reset manual disconnect flag if target IP changes
  useEffect(() => {
    manualDisconnectRef.current = false;
  }, [targetIp]);

  // Connect ONCE cleanly when tab mounts or target/shell/context changes (never on keystroke!)
  useEffect(() => {
    if (!canExecuteCommands || !hasCredentials || !targetIp.trim() || !sessionUsername.trim() || !sessionPassword) {
      closeActiveSocket(true);
      setConnState('idle');
      return;
    }
    if (manualDisconnectRef.current) {
      return;
    }
    connectPersistentSession();
    return () => {
      closeActiveSocket(false);
    };
    // Intentionally connect once per target/shell/context/protocol triple;
    // changing working directory manually reconnects explicitly on Enter/OK.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetIp, protocol, port, jeaConfigName, sessionUsername, sessionPassword, selectedShell, selectedContext, canExecuteCommands, hasCredentials]);

  // Stream raw keystrokes straight into the persistent WebSocket PTY
  const handleTerminalData = useCallback((data: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'input', data }));
    }
  }, []);

  // Propagate real terminal cols/rows changes to Windows ConPTY / SSH PTY
  const handleTerminalResize = useCallback((cols: number, rows: number) => {
    dimsRef.current = { cols, rows };
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'resize', cols, rows }));
    }
  }, []);

  const handleDisconnectClick = () => {
    manualDisconnectRef.current = true;
    closeActiveSocket(true);
    xtermRef.current?.writeln(`\r\n\x1b[90m[${isEn ? 'Disconnected by operator' : 'اتصال توسط کاربر قطع شد'}]\x1b[0m`);
  };

  const handleReconnectClick = () => {
    manualDisconnectRef.current = false;
    connectPersistentSession();
  };

  const handleClearConsole = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && connState === 'connected') {
      const cmd = selectedShell === 'bash' ? 'clear\n' : 'cls\r';
      ws.send(JSON.stringify({ type: 'input', data: cmd }));
    } else {
      xtermRef.current?.clear();
    }
    xtermRef.current?.focus();
  }, [connState, selectedShell]);

  const handleSnippetRun = (snippetCommand: string) => {
    const eol = selectedShell === 'bash' ? '\n' : '\r';
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && connState === 'connected') {
      ws.send(JSON.stringify({ type: 'input', data: snippetCommand + eol }));
      xtermRef.current?.focus();
    } else if (hasCredentials && canExecuteCommands) {
      pendingCommandQueueRef.current.push(snippetCommand + eol);
      if (connState !== 'connecting') {
        handleReconnectClick();
      }
    }
  };

  const handleCopyBuffer = async () => {
    const sel = xtermRef.current?.getSelection();
    const content = sel && sel.length > 0 ? sel : xtermRef.current?.getRecentLines(10000) || '';
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId('buffer');
      setTimeout(() => setCopiedId((p) => (p === 'buffer' ? null : p)), 1800);
    } catch {}
  };

  const handleExportTranscript = () => {
    const text = xtermRef.current?.getRecentLines(10000) || '';
    if (!text.trim()) return;
    const header = [
      '================================================================',
      'Net-Management HelpDesk Interactive Terminal Transcript',
      `Endpoint IP : ${targetIp}`,
      `Hostname    : ${effectiveHostLabel}`,
      `Shell / Ctx : ${selectedShell.toUpperCase()} | ${selectedContext} (${effectiveUserLabel})`,
      `Transport   : ${sessionMeta?.protocolUsed || protocol} (${sessionMeta?.mode || 'pty'})`,
      `Exported At : ${new Date().toISOString()}`,
      '================================================================',
      '',
    ].join('\n');
    const blob = new Blob([header + text + '\n'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `terminal_${(targetIp || 'endpoint').replace(/[^a-zA-Z0-9.-]/g, '_')}_${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const viewportHeightClass =
    viewportPreset === 'compact'
      ? 'h-[380px]'
      : viewportPreset === 'tall'
      ? 'h-[640px]'
      : 'h-[500px]';

  const statusPill = (() => {
    if (connState === 'connected') {
      const modeBadge =
        sessionMeta?.mode === 'conpty'
          ? 'ConPTY'
          : sessionMeta?.mode === 'ssh_pty'
          ? 'SSH PTY'
          : 'Pipe PTY';
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>{isEn ? `Connected • ${modeBadge}` : `متصل • ${modeBadge}`}</span>
        </span>
      );
    }
    if (connState === 'connecting') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[10px] font-bold">
          <Loader2 className="w-3 h-3 animate-spin" />
          <span>{isEn ? 'Connecting...' : 'در حال اتصال...'}</span>
        </span>
      );
    }
    if (connState === 'error') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold">
          <AlertCircle className="w-3 h-3" />
          <span>{isEn ? 'Connection Failed' : 'خطای اتصال'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-500/20 border border-slate-500/35 text-slate-300 text-[10px] font-bold">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
        <span>{isEn ? 'Disconnected' : 'قطع'}</span>
      </span>
    );
  })();

  return (
    <div className="space-y-3">
      {/* Compact Terminal Session Controls Toolbar */}
      <div className={`rounded-2xl border p-3.5 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Context, Shell, Connect/Disconnect */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Execution Context Switcher */}
            <div className="flex items-center gap-1">
              <div
                className={`inline-flex rounded-xl p-0.5 border ${
                  isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onChangeContext('domain_admin')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    selectedContext === 'domain_admin'
                      ? 'bg-cyan-600 text-white shadow-sm'
                      : `${textSecondary} hover:bg-white/10`
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEn ? 'Domain Admin' : 'دامین ادمین'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeContext('current_user')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    selectedContext === 'current_user'
                      ? 'bg-violet-600 text-white shadow-sm'
                      : `${textSecondary} hover:bg-white/10`
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isEn ? 'Current User' : 'کاربر جاری'}
                    {detectedLoggedInUser ? ` (${detectedLoggedInUser.replace(/^.*\\/, '')})` : ''}
                  </span>
                </button>
              </div>
              <FieldInfoTooltip
                title={isEn ? 'Execution Identity Context' : 'سطح دسترسی نشست ترمینال'}
                whatIsIt={
                  isEn
                    ? 'Determines whether the persistent ConPTY/SSH shell session starts under your elevated credentials or inside the active desktop user session.'
                    : 'تعیین می‌کند نشست پایدار ترمینال (ConPTY / SSH) با دسترسی ادمین دامین باز شود یا در نشست تعاملی کاربر جاری.'
                }
                whyNeeded={
                  isEn
                    ? 'User variables (%USERPROFILE%, HKCU, mapped network drives, Kerberos tickets) only match the user session under Current User.'
                    : 'درایوهای شبکه مپ‌شده، رجیستری HKCU و تیکت‌های کربروس کاربر فقط در حالت کاربر جاری در دسترس هستند.'
                }
                example={
                  isEn
                    ? 'Use Domain Admin for services/GPO/SFC; use Current User for "net use", "whoami /groups", and user drive issues.'
                    : 'برای بررسی سرویس‌ها و رجیستری سیستم از Domain Admin و برای بررسی درایوهای کاربر از Current User استفاده کنید.'
                }
                isLightMode={isLightMode}
                isEn={isEn}
              />
            </div>

            {/* Shell Selector (PowerShell / Command Prompt / Bash) */}
            <div className="flex items-center gap-1">
              <div
                className={`inline-flex rounded-xl p-0.5 border ${
                  isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onChangeShell('powershell')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    selectedShell === 'powershell'
                      ? 'bg-[#012456] text-sky-200 ring-1 ring-sky-400/60 shadow-sm'
                      : `${textSecondary} hover:bg-white/10`
                  }`}
                >
                  <span className="font-mono text-[10px] px-1 rounded bg-sky-500/20 text-sky-300">PS</span>
                  <span>PowerShell</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeShell('cmd')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    selectedShell === 'cmd'
                      ? 'bg-[#0c0c0c] text-amber-300 ring-1 ring-amber-400/50 shadow-sm'
                      : `${textSecondary} hover:bg-white/10`
                  }`}
                >
                  <span className="font-mono text-[10px] px-1 rounded bg-amber-500/20 text-amber-300">C:\&gt;</span>
                  <span>Command Prompt</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeShell('bash')}
                  disabled={osFamily === 'windows'}
                  title={
                    osFamily === 'windows'
                      ? isEn
                        ? 'Bash is intended for Linux endpoints'
                        : 'پوسته Bash مخصوص سیستم‌های لینوکسی است'
                      : undefined
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                    osFamily === 'windows' ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                  } ${
                    selectedShell === 'bash'
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : `${textSecondary} hover:bg-white/10`
                  }`}
                >
                  <span className="font-mono text-[10px]">$_</span>
                  <span>Bash</span>
                </button>
              </div>
              <FieldInfoTooltip
                title={isEn ? 'Persistent Terminal Engine (xterm.js)' : 'موتور ترمینال تعاملی زنده (xterm.js)'}
                whatIsIt={
                  isEn
                    ? 'Connects once over WebSocket to a persistent Windows ConPTY (WinRM 5985/5986 or Domain Admin SMB/RPC 445) or OpenSSH PTY session.'
                    : 'یک بار از طریق WebSocket به نشست واقعی و پیوسته ConPTY ویندوز (از طریق WinRM یا پورت ۴۴۵ SMB/RPC) یا OpenSSH PTY متصل می‌شود.'
                }
                whyNeeded={
                  isEn
                    ? 'Maintains directory state (cd), variables, native remote Tab completion, Up/Down history, Ctrl+C interrupt, and fixed viewport scrolling.'
                    : 'مسیر جاری (cd)، متغیرها، تکمیل بومی کلید Tab، تاریخچه ↑/↓ و Ctrl+C را دقیقاً مشابه ترمینال واقعی و بدون بزرگ‌شدن ارتفاع صفحه نگه می‌دارد.'
                }
                example={
                  isEn
                    ? 'Press Tab directly in the xterm canvas to complete paths/cmdlets remotely, or run interactive commands without reconnecting.'
                    : 'کلید Tab را مستقیماً در صفحه ترمینال بزنید تا مسیرها و دستورات سیستم مقصد تکمیل شوند.'
                }
                isLightMode={isLightMode}
                isEn={isEn}
              />
            </div>

            {/* Fixed Viewport Height Selector */}
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] ${
                isLightMode ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-950 border-slate-800 text-slate-200'
              }`}
              title={isEn ? 'Terminal Viewport Fixed Height' : 'ارتفاع ثابت کادر ترمینال'}
            >
              <Maximize2 className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
              <select
                value={viewportPreset}
                onChange={(e) => setViewportPreset(e.target.value as ViewportPreset)}
                aria-label={isEn ? 'Terminal Viewport Height' : 'ارتفاع صفحه ترمینال'}
                className="bg-transparent font-mono font-semibold focus:outline-none cursor-pointer"
              >
                <option value="compact" className="bg-slate-900 text-white">380px</option>
                <option value="standard" className="bg-slate-900 text-white">500px</option>
                <option value="tall" className="bg-slate-900 text-white">640px</option>
              </select>
            </div>
          </div>

          {/* Right: Connect / Disconnect / Snippets / Copy / Export / Clear */}
          <div className="flex flex-wrap items-center gap-1.5">
            {connState === 'connected' || connState === 'connecting' ? (
              <>
                <button
                  type="button"
                  onClick={handleReconnectClick}
                  title={isEn ? 'Reconnect persistent shell session' : 'اتصال مجدد نشست ترمینال'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                    isLightMode
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Reconnect' : 'اتصال مجدد'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectClick}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                    isLightMode
                      ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                      : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/35 text-rose-300'
                  }`}
                >
                  <PowerOff className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Disconnect' : 'قطع اتصال'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleReconnectClick}
                disabled={!hasCredentials || !canExecuteCommands}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                  !hasCredentials || !canExecuteCommands
                    ? 'opacity-45 cursor-not-allowed bg-slate-700 text-slate-300'
                    : 'cursor-pointer bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                }`}
              >
                <Plug className="w-3.5 h-3.5" />
                <span>{isEn ? 'Connect Terminal' : 'اتصال ترمینال'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowSnippetsBar((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                showSnippetsBar
                  ? isLightMode
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                  : isLightMode
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{isEn ? 'Quick Commands' : 'الگوهای آماده'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyBuffer}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                isLightMode
                  ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              {copiedId === 'buffer' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedId === 'buffer' ? (isEn ? 'Copied' : 'کپی شد') : isEn ? 'Copy' : 'کپی'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportTranscript}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                isLightMode
                  ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isEn ? 'Export .TXT' : 'خروجی .TXT'}</span>
            </button>

            <button
              type="button"
              onClick={handleClearConsole}
              title={isEn ? 'Clear terminal screen (cls)' : 'پاک کردن صفحه ترمینال (cls)'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                isLightMode
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>cls</span>
            </button>
          </div>
        </div>

        {/* Collapsible Quick Diagnostic Snippets Strip */}
        {showSnippetsBar && (
          <div
            className={`mt-3 pt-3 border-t flex flex-wrap items-center gap-1.5 ${
              isLightMode ? 'border-slate-200' : 'border-slate-800'
            }`}
          >
            <span className={`text-[10px] font-bold uppercase tracking-wider me-1 ${textMuted}`}>
              {isEn ? 'Send to live shell:' : 'اجرا در ترمینال زنده:'}
            </span>
            {snippets.map((snip) => (
              <button
                key={snip.id}
                type="button"
                onClick={() => handleSnippetRun(snip.command)}
                title={snip.command}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                  isLightMode
                    ? 'bg-slate-50 hover:bg-cyan-50 border-slate-200 hover:border-cyan-300 text-slate-700 hover:text-cyan-800'
                    : 'bg-slate-950 hover:bg-cyan-500/15 border-slate-800 hover:border-cyan-500/40 text-slate-200 hover:text-cyan-200'
                }`}
              >
                <Zap className="w-3 h-3 text-amber-500 shrink-0" />
                <span>{isEn ? snip.labelEn : snip.labelFa}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Missing Credentials Banner */}
      {!hasCredentials && (
        <div
          className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
            isLightMode
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
          <span>
            {isEn
              ? 'Enter Target IP and Domain Admin / Remote credentials in the connection header above to open a persistent interactive terminal session.'
              : 'برای باز کردن نشست زنده ترمینال، آدرس IP مقصد و نام‌کاربری/رمز را در کادر اتصال بالا وارد کنید.'}
          </span>
        </div>
      )}

      {/* Connection Error Banner */}
      {connError && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
            isLightMode
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
          }`}
        >
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0 whitespace-pre-wrap break-words">{connError}</div>
        </div>
      )}

      {/* =================================================================== */}
      {/* AUTHENTIC FIXED-HEIGHT XTERM.JS WINDOWS TERMINAL CONSOLE            */}
      {/* =================================================================== */}
      <div
        className={`rounded-xl border overflow-hidden shadow-2xl ${terminalPalette.frameBorder}`}
        dir="ltr"
      >
        {/* Windows Terminal Titlebar & Tab Header */}
        <div className={`flex flex-wrap items-center justify-between gap-2 px-2.5 pt-2 ${terminalPalette.titleBarBg}`}>
          <div className="flex items-center gap-1.5 min-w-0">
            <div
              className={`flex items-center gap-2 px-3.5 py-2 rounded-t-lg text-xs font-medium min-w-0 max-w-md ${terminalPalette.activeTabBg}`}
            >
              <span
                className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold shrink-0 ${terminalPalette.badgeStyle}`}
              >
                {terminalPalette.badgeText}
              </span>
              <span className="truncate">{terminalPalette.tabTitle}</span>
              <span className="text-[10px] text-slate-400 font-mono truncate hidden sm:inline">
                — {effectiveHostLabel}
              </span>
            </div>

            <div className="hidden md:flex items-center gap-1 pb-1 px-1">
              {selectedShell !== 'powershell' && (
                <button
                  type="button"
                  onClick={() => onChangeShell('powershell')}
                  className="px-2 py-1 rounded text-[11px] font-mono text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  + PowerShell
                </button>
              )}
              {selectedShell !== 'cmd' && (
                <button
                  type="button"
                  onClick={() => onChangeShell('cmd')}
                  className="px-2 py-1 rounded text-[11px] font-mono text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  + Command Prompt
                </button>
              )}
            </div>
          </div>

          {/* Right Header Metadata: Status Pill, Working Directory, Target */}
          <div className="flex items-center gap-2 pb-1.5">
            {statusPill}

            {showCwdEditor ? (
              <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-md px-2 py-0.5">
                <FolderOpen className="w-3 h-3 text-amber-400 shrink-0" />
                <input
                  type="text"
                  value={cwdDraft}
                  onChange={(e) => setCwdDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const nextWd = cwdDraft.trim();
                      onChangeWorkingDirectory(nextWd);
                      setShowCwdEditor(false);
                      if (hasCredentials && canExecuteCommands) {
                        connectPersistentSession(nextWd);
                      }
                    } else if (e.key === 'Escape') {
                      setCwdDraft(workingDirectory);
                      setShowCwdEditor(false);
                    }
                  }}
                  placeholder={osFamily === 'linux' ? '/var/log' : 'C:\\Windows\\System32'}
                  className="w-44 bg-transparent text-[11px] font-mono text-slate-100 focus:outline-none"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    const nextWd = cwdDraft.trim();
                    onChangeWorkingDirectory(nextWd);
                    setShowCwdEditor(false);
                    if (hasCredentials && canExecuteCommands) {
                      connectPersistentSession(nextWd);
                    }
                  }}
                  className="text-emerald-400 hover:text-emerald-300 text-[10px] font-bold px-1 cursor-pointer"
                >
                  OK
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCwdDraft(workingDirectory);
                    setShowCwdEditor(false);
                  }}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCwdDraft(workingDirectory);
                  setShowCwdEditor(true);
                }}
                title={
                  isEn
                    ? 'Click to change initial working directory (applies immediately on OK)'
                    : 'برای تغییر مسیر شروع ترمینال کلیک کنید'
                }
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono text-slate-300 max-w-[200px] truncate cursor-pointer transition"
              >
                <FolderOpen className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="truncate">{displayCwd}</span>
              </button>
            )}

            <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded bg-white/5 border border-white/10 text-[10px] font-mono text-slate-300">
              {selectedContext === 'current_user' ? (
                <Monitor className="w-3 h-3 text-violet-400" />
              ) : (
                <Server className="w-3 h-3 text-cyan-400" />
              )}
              <span>{targetIp || 'No IP'}</span>
            </span>
          </div>
        </div>

        {/* Fixed-Height Scrollable Xterm.js Viewport (NEVER expands page vertically) */}
        <div
          ref={termBoxRef}
          className={`w-full ${viewportHeightClass} overflow-hidden p-2 transition-[height] duration-150`}
          style={{ backgroundColor: terminalPalette.canvasHex }}
          onClick={() => xtermRef.current?.focus()}
        >
          <XtermTerminal
            ref={xtermRef}
            onData={handleTerminalData}
            onResize={handleTerminalResize}
            theme={terminalPalette.xtermTheme}
            fontSize={13}
            fontFamily="'Cascadia Mono', 'Cascadia Code', 'Consolas', 'JetBrains Mono', monospace"
            autoFocus={true}
            className="w-full h-full"
          />
        </div>

        {/* Bottom Windows Terminal Status Bar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 text-[10px] font-mono text-slate-400 ${terminalPalette.statusBg}`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Shell: <strong className="text-slate-200 uppercase">{selectedShell}</strong>
            </span>
            <span>
              User:{' '}
              <strong className={selectedContext === 'current_user' ? 'text-violet-300' : 'text-cyan-300'}>
                {effectiveUserLabel}
              </strong>
            </span>
            {sessionMeta?.protocolUsed && (
              <span>
                Transport:{' '}
                <strong className="text-emerald-300">
                  {sessionMeta.protocolUsed}:{sessionMeta.portUsed}
                </strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span>
              {isEn
                ? 'Tab: Native Shell Completion • Ctrl+C: Copy/Interrupt • Right-Click: Paste'
                : 'Tab: تکمیل بومی شل • Ctrl+C: کپی/لغو • راست‌کلیک: چسباندن'}
            </span>
          </div>
        </div>
      </div>

      {/* Antivirus / Port Hint if connection fails or times out */}
      {connError && /timed?\s*out|timeout|blocked|antivirus|unreachable|refused|winrm/i.test(connError) && (
        <TimeoutAntivirusHint
          isLightMode={isLightMode}
          isEn={isEn}
          errorText={connError}
          canViewSecurityAv={canViewSecurityAv}
          canControlAntivirus={canControlAntivirus}
          onGoToAntivirus={onNavigateToSecurityAv}
        />
      )}
    </div>
  );
};
