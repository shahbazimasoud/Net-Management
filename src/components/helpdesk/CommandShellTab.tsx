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
  Trash2,
  Download,
  FolderOpen,
  Sparkles,
  Server,
  Monitor,
  Timer,
  ChevronRight,
  Folder,
  FileText,
  History as HistoryIcon,
  Zap,
  X,
} from 'lucide-react';
import {
  HelpdeskRemoteShellType,
  HelpdeskRemoteExecutionContext,
  HelpdeskRemoteCompletionResult,
} from '../../services/api';
import { HelpdeskRemoteCommandHistoryItem } from '../../services/helpdeskRamSession';
import { FieldInfoTooltip } from '../common/FieldInfoTooltip';
import { TimeoutAntivirusHint } from './TimeoutAntivirusHint';
import {
  TerminalSuggestionItem,
  TerminalSuggestionKind,
  applyCompletionToLine,
  findLongestCommonPrefix,
  getLocalCompletions,
} from './terminalIntellisense';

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
  onCompleteCommand?: (params: {
    shell: HelpdeskRemoteShellType;
    executionContext: HelpdeskRemoteExecutionContext;
    line: string;
    cursorPosition: number;
    workingDirectory?: string;
    signal?: AbortSignal;
  }) => Promise<HelpdeskRemoteCompletionResult | null>;
  onClearHistory: () => void;
  onNavigateToSecurityAv: () => void;
}

interface QuickSnippetItem {
  id: string;
  labelEn: string;
  labelFa: string;
  command: string;
}

interface LocalConsoleNotice {
  id: string;
  afterHistoryCount: number;
  prompt: string;
  text: string;
  kind: 'interrupt' | 'info' | 'error';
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

function mapRemoteResultType(rawType: string): TerminalSuggestionKind {
  switch (rawType) {
    case 'ProviderContainer':
      return 'ProviderContainer';
    case 'ProviderItem':
      return 'ProviderItem';
    case 'ParameterName':
    case 'ParameterValue':
      return 'Parameter';
    case 'Variable':
      return 'Variable';
    case 'Type':
    case 'Namespace':
      return 'Class';
    case 'Cmdlet':
      return 'Cmdlet';
    default:
      return 'Command';
  }
}

function buildPromptText(
  shell: HelpdeskRemoteShellType,
  cwd: string,
  userLabel: string,
  hostLabel: string,
  osFamily: 'windows' | 'linux' | 'unknown'
): string {
  const cleanDir = cwd || (osFamily === 'linux' || shell === 'bash' ? '~' : 'C:\\Windows\\System32');
  if (shell === 'powershell') return `PS ${cleanDir}>`;
  if (shell === 'cmd') return `${cleanDir}>`;
  return `${userLabel || 'user'}@${hostLabel || 'host'}:${cleanDir}$`;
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
  onCompleteCommand,
  onClearHistory,
  onNavigateToSecurityAv,
}) => {
  const [commandInput, setCommandInput] = useState<string>('');
  const [cursorPos, setCursorPos] = useState<number>(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showSnippetsBar, setShowSnippetsBar] = useState<boolean>(false);
  const [showCwdEditor, setShowCwdEditor] = useState<boolean>(false);
  const [cwdDraft, setCwdDraft] = useState<string>(workingDirectory);
  const [clearedBeforeCount, setClearedBeforeCount] = useState<number>(0);
  const [localNotices, setLocalNotices] = useState<LocalConsoleNotice[]>([]);

  // Up/Down command history navigation
  const [historyNavIdx, setHistoryNavIdx] = useState<number>(-1);
  const [historyDraftBackup, setHistoryDraftBackup] = useState<string>('');

  // IntelliSense / Tab Completion state
  const [suggestions, setSuggestions] = useState<TerminalSuggestionItem[]>([]);
  const [completionRange, setCompletionRange] = useState<{ index: number; length: number }>({
    index: 0,
    length: 0,
  });
  const [selectedSuggestionIdx, setSelectedSuggestionIdx] = useState<number>(0);
  const [isPopupOpen, setIsPopupOpen] = useState<boolean>(false);
  const [loadingRemoteComplete, setLoadingRemoteComplete] = useState<boolean>(false);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const completeAbortRef = useRef<AbortController | null>(null);
  const completeSeqRef = useRef<number>(0);
  const lastAppliedTabRef = useRef<{ value: string; index: number } | null>(null);

  const cardSurface = isLightMode
    ? 'bg-white border-slate-200 shadow-sm'
    : 'bg-slate-900/85 border-slate-800 shadow-lg';
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-slate-100';
  const textSecondary = isLightMode ? 'text-slate-600' : 'text-slate-300';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-slate-400';

  const snippets = useMemo(
    () => QUICK_SNIPPETS[selectedShell] || QUICK_SNIPPETS.powershell,
    [selectedShell]
  );

  // Chronological order (oldest -> newest) for genuine terminal transcript flow
  const chronologicalAll = useMemo(() => [...history].reverse(), [history]);
  const visibleHistory = useMemo(() => {
    const safeOffset = Math.min(clearedBeforeCount, chronologicalAll.length);
    return chronologicalAll.slice(safeOffset);
  }, [chronologicalAll, clearedBeforeCount]);

  // Distinct recent command strings (newest first) for Up/Down & IntelliSense history recall
  const recentCommandStrings = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of history) {
      const cmd = String(item.result?.command || '').trim();
      if (cmd && !seen.has(cmd)) {
        seen.add(cmd);
        out.push(cmd);
      }
    }
    return out;
  }, [history]);

  const effectiveHostLabel = useMemo(
    () => (hostname || history[0]?.result?.hostname || targetIp || 'WORKSTATION').trim(),
    [hostname, history, targetIp]
  );

  const effectiveUserLabel = useMemo(() => {
    if (selectedContext === 'current_user') {
      return (detectedLoggedInUser || history[0]?.result?.loggedInUser || 'user').replace(/^.*\\/, '');
    }
    return (sessionUsername || 'Administrator').replace(/^.*\\/, '');
  }, [selectedContext, detectedLoggedInUser, history, sessionUsername]);

  const displayCwd = useMemo(() => {
    if (workingDirectory.trim()) return workingDirectory.trim();
    const lastResolved = history[0]?.result?.resolvedWorkingDirectory;
    if (lastResolved) return lastResolved;
    return osFamily === 'linux' || selectedShell === 'bash' ? '~' : 'C:\\Windows\\System32';
  }, [workingDirectory, history, osFamily, selectedShell]);

  const activePrompt = useMemo(
    () => buildPromptText(selectedShell, displayCwd, effectiveUserLabel, effectiveHostLabel, osFamily),
    [selectedShell, displayCwd, effectiveUserLabel, effectiveHostLabel, osFamily]
  );

  useEffect(() => {
    setCwdDraft(workingDirectory);
  }, [workingDirectory]);

  // Auto-reset clear offset if parent clears history array completely
  useEffect(() => {
    if (history.length === 0) {
      setClearedBeforeCount(0);
      setLocalNotices([]);
    }
  }, [history.length]);

  // Auto-resize multiline terminal input cleanly
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(180, Math.max(22, el.scrollHeight))}px`;
  }, [commandInput]);

  // Auto-scroll terminal viewport to bottom when new output, notices, or prompt changes occur
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    vp.scrollTop = vp.scrollHeight;
  }, [visibleHistory.length, localNotices.length, running, error, isPopupOpen]);

  const focusTerminalInput = useCallback(() => {
    const sel = window.getSelection?.()?.toString();
    if (sel && sel.length > 0) return;
    inputRef.current?.focus();
  }, []);

  const handleCopy = async (token: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(token);
      setTimeout(() => {
        setCopiedId((prev) => (prev === token ? null : prev));
      }, 1800);
    } catch {}
  };

  const refreshLocalIntelliSense = useCallback(
    (line: string, cursor: number, openIfMatched: boolean) => {
      const lookup = getLocalCompletions(selectedShell, line, cursor, recentCommandStrings);
      setCompletionRange({ index: lookup.replacementIndex, length: lookup.replacementLength });
      setSuggestions(lookup.items);
      setSelectedSuggestionIdx(0);
      if (openIfMatched) {
        setIsPopupOpen(lookup.items.length > 0);
      } else if (!line.trim()) {
        setIsPopupOpen(false);
      }
      return lookup;
    },
    [selectedShell, recentCommandStrings]
  );

  // Live inline ghost text when cursor is at the end of input
  const inlineGhostSuffix = useMemo(() => {
    if (!commandInput || cursorPos !== commandInput.length) return '';
    const top = suggestions[selectedSuggestionIdx] || suggestions[0];
    if (!top) return '';
    if (top.source === 'history') {
      if (top.completionText.toLowerCase().startsWith(commandInput.toLowerCase())) {
        return top.completionText.slice(commandInput.length);
      }
      return '';
    }
    const tokenSlice = commandInput.slice(completionRange.index, cursorPos);
    if (!tokenSlice && !commandInput.endsWith(' ')) return '';
    if (tokenSlice && top.completionText.toLowerCase().startsWith(tokenSlice.toLowerCase())) {
      return top.completionText.slice(tokenSlice.length);
    }
    return '';
  }, [commandInput, cursorPos, suggestions, selectedSuggestionIdx, completionRange.index]);

  const acceptSuggestion = useCallback(
    (item: TerminalSuggestionItem, repIdx = completionRange.index, repLen = completionRange.length) => {
      const { nextLine, nextCursor } = applyCompletionToLine(
        commandInput,
        cursorPos,
        item,
        repIdx,
        repLen
      );
      setCommandInput(nextLine);
      setCursorPos(nextCursor);
      setIsPopupOpen(false);
      setSuggestions([]);
      lastAppliedTabRef.current = null;
      requestAnimationFrame(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.setSelectionRange(nextCursor, nextCursor);
        }
      });
    },
    [commandInput, cursorPos, completionRange.index, completionRange.length]
  );

  const fetchAndMergeRemoteCompletions = useCallback(
    async (line: string, cursor: number, applyFirstOrPrefixOnReturn: boolean) => {
      if (!onCompleteCommand || !hasCredentials || !canExecuteCommands) return null;
      if (completeAbortRef.current) {
        completeAbortRef.current.abort();
      }
      const controller = new AbortController();
      completeAbortRef.current = controller;
      const reqId = ++completeSeqRef.current;
      setLoadingRemoteComplete(true);
      try {
        const res = await onCompleteCommand({
          shell: selectedShell,
          executionContext: selectedContext,
          line,
          cursorPosition: cursor,
          workingDirectory: workingDirectory.trim() || undefined,
          signal: controller.signal,
        });
        if (reqId !== completeSeqRef.current || controller.signal.aborted) return null;
        if (!res) return null;

        const remoteItems: TerminalSuggestionItem[] = (res.items || [])
          .filter((it) => it.completionText)
          .map((it, idx) => ({
            id: `remote:${idx}:${it.completionText}`,
            completionText: it.completionText,
            listItemText: it.listItemText || it.completionText,
            kind: mapRemoteResultType(it.resultType),
            detail: it.toolTip,
            source: 'remote',
          }));

        const localLookup = getLocalCompletions(selectedShell, line, cursor, recentCommandStrings);
        const merged: TerminalSuggestionItem[] = [];
        const seen = new Set<string>();
        // Prioritize live remote endpoint matches when completing arguments/paths, merge cleanly with local catalog
        for (const r of remoteItems) {
          const k = r.completionText.toLowerCase();
          if (!seen.has(k)) {
            seen.add(k);
            merged.push(r);
          }
        }
        for (const l of localLookup.items) {
          const k = l.completionText.toLowerCase();
          if (!seen.has(k)) {
            seen.add(k);
            merged.push(l);
          }
        }

        const repIndex = remoteItems.length > 0 ? res.replacementIndex : localLookup.replacementIndex;
        const repLength = remoteItems.length > 0 ? res.replacementLength : localLookup.replacementLength;

        if (applyFirstOrPrefixOnReturn && merged.length === 1) {
          const { nextLine, nextCursor } = applyCompletionToLine(
            line,
            cursor,
            merged[0],
            repIndex,
            repLength
          );
          setCommandInput(nextLine);
          setCursorPos(nextCursor);
          setSuggestions([]);
          setIsPopupOpen(false);
          requestAnimationFrame(() => {
            inputRef.current?.setSelectionRange(nextCursor, nextCursor);
          });
          return merged;
        }

        if (merged.length > 0) {
          setCompletionRange({ index: repIndex, length: repLength });
          setSuggestions(merged.slice(0, 28));
          setSelectedSuggestionIdx(0);
          setIsPopupOpen(true);
        }
        return merged;
      } catch {
        return null;
      } finally {
        if (reqId === completeSeqRef.current) {
          setLoadingRemoteComplete(false);
        }
      }
    },
    [
      onCompleteCommand,
      hasCredentials,
      canExecuteCommands,
      selectedShell,
      selectedContext,
      workingDirectory,
      recentCommandStrings,
    ]
  );

  const handleTabTrigger = useCallback(
    async (reverse: boolean) => {
      // 1. If completion popup is already open: cycle or accept
      if (isPopupOpen && suggestions.length > 0) {
        if (suggestions.length === 1) {
          acceptSuggestion(suggestions[0]);
          return;
        }
        const nextIdx = reverse
          ? (selectedSuggestionIdx - 1 + suggestions.length) % suggestions.length
          : (selectedSuggestionIdx + 1) % suggestions.length;
        setSelectedSuggestionIdx(nextIdx);

        // Apply longest common prefix once if we haven't extended the token yet
        const tokenSlice = commandInput.slice(completionRange.index, completionRange.index + completionRange.length);
        const nonHistoryCandidates = suggestions
          .filter((s) => s.source !== 'history')
          .map((s) => s.completionText);
        const lcp = findLongestCommonPrefix(nonHistoryCandidates);
        if (lcp && lcp.length > tokenSlice.length && !reverse && lastAppliedTabRef.current?.value !== commandInput) {
          const before = commandInput.slice(0, completionRange.index);
          const after = commandInput.slice(Math.max(cursorPos, completionRange.index + completionRange.length));
          const updated = before + lcp + after;
          const nextCur = before.length + lcp.length;
          lastAppliedTabRef.current = { value: updated, index: nextIdx };
          setCommandInput(updated);
          setCursorPos(nextCur);
          setCompletionRange({ index: completionRange.index, length: lcp.length });
          requestAnimationFrame(() => {
            inputRef.current?.setSelectionRange(nextCur, nextCur);
          });
        } else {
          // Accept selected item on Tab when already expanded or navigated
          acceptSuggestion(suggestions[selectedSuggestionIdx]);
        }
        return;
      }

      // 2. Fresh Tab press: get synchronous local suggestions first
      const localLookup = getLocalCompletions(
        selectedShell,
        commandInput,
        cursorPos,
        recentCommandStrings
      );

      // Check whether token looks like a path / argument where live endpoint completion shines
      const beforeCursor = commandInput.slice(0, cursorPos);
      const isLikelyRemoteTarget =
        beforeCursor.includes('\\') ||
        beforeCursor.includes('/') ||
        beforeCursor.includes(':') ||
        beforeCursor.includes(' ') ||
        beforeCursor.includes('-');

      if (localLookup.items.length === 1 && !isLikelyRemoteTarget) {
        acceptSuggestion(localLookup.items[0], localLookup.replacementIndex, localLookup.replacementLength);
        return;
      }

      if (localLookup.items.length > 0) {
        const nonHist = localLookup.items
          .filter((s) => s.source !== 'history')
          .map((s) => s.completionText);
        const lcp = findLongestCommonPrefix(nonHist);
        const tokSlice = commandInput.slice(
          localLookup.replacementIndex,
          localLookup.replacementIndex + localLookup.replacementLength
        );
        if (lcp && lcp.length > tokSlice.length && localLookup.items.length > 1) {
          const before = commandInput.slice(0, localLookup.replacementIndex);
          const after = commandInput.slice(
            Math.max(cursorPos, localLookup.replacementIndex + localLookup.replacementLength)
          );
          const nextLine = before + lcp + after;
          const nextCur = before.length + lcp.length;
          setCommandInput(nextLine);
          setCursorPos(nextCur);
          setCompletionRange({ index: localLookup.replacementIndex, length: lcp.length });
          setSuggestions(localLookup.items);
          setSelectedSuggestionIdx(0);
          setIsPopupOpen(true);
          requestAnimationFrame(() => {
            inputRef.current?.setSelectionRange(nextCur, nextCur);
          });
        } else {
          setCompletionRange({ index: localLookup.replacementIndex, length: localLookup.replacementLength });
          setSuggestions(localLookup.items);
          setSelectedSuggestionIdx(0);
          setIsPopupOpen(true);
        }
      }

      // 3. Query real remote PowerShell TabExpansion2 / CMD / Bash filesystem completions
      if (onCompleteCommand && hasCredentials && canExecuteCommands) {
        void fetchAndMergeRemoteCompletions(
          commandInput,
          cursorPos,
          localLookup.items.length === 0
        );
      }
    },
    [
      isPopupOpen,
      suggestions,
      selectedSuggestionIdx,
      acceptSuggestion,
      commandInput,
      cursorPos,
      completionRange.index,
      completionRange.length,
      selectedShell,
      recentCommandStrings,
      onCompleteCommand,
      hasCredentials,
      canExecuteCommands,
      fetchAndMergeRemoteCompletions,
    ]
  );

  const handleClearConsole = useCallback(() => {
    setClearedBeforeCount(chronologicalAll.length);
    setLocalNotices([]);
    setIsPopupOpen(false);
    inputRef.current?.focus();
  }, [chronologicalAll.length]);

  const handleRunCommand = useCallback(async () => {
    const clean = commandInput.trim();
    if (!clean) return;

    // Built-in local console commands: cls / clear
    if (/^(cls|clear)$/i.test(clean)) {
      setCommandInput('');
      setCursorPos(0);
      setHistoryNavIdx(-1);
      handleClearConsole();
      return;
    }

    if (running || !hasCredentials || !canExecuteCommands) return;

    const executedStr = commandInput;
    setIsPopupOpen(false);
    setSuggestions([]);
    setCommandInput('');
    setCursorPos(0);
    setHistoryNavIdx(-1);
    setHistoryDraftBackup('');
    lastAppliedTabRef.current = null;
    await onExecute(executedStr);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, [commandInput, running, hasCredentials, canExecuteCommands, onExecute, handleClearConsole]);

  const handleExportTranscript = () => {
    if (!history.length) return;
    const lines: string[] = [
      `================================================================`,
      `Net-Management HelpDesk Windows Terminal Transcript`,
      `Endpoint IP : ${targetIp}`,
      `Hostname    : ${effectiveHostLabel}`,
      `Executed By : ${sessionUsername || '-'}`,
      `Exported At : ${new Date().toISOString()}`,
      `================================================================`,
      '',
    ];
    for (const item of chronologicalAll) {
      const r = item.result;
      const pText = buildPromptText(
        r.shell,
        r.resolvedWorkingDirectory || r.workingDirectory,
        r.executedAs,
        r.hostname || targetIp,
        r.osFamily
      );
      lines.push(`[${r.executedAt}] [${r.shell.toUpperCase()} | ${r.executionContext} | whoami: ${r.executedAs} | Exit: ${r.exitCode} | ${r.durationMs}ms]`);
      lines.push(`${pText} ${r.command}`);
      if (r.stdout) lines.push(r.stdout.trimEnd());
      if (r.stderr) lines.push(`[STDERR]\n${r.stderr.trimEnd()}`);
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `terminal_${(targetIp || 'endpoint').replace(/[^a-zA-Z0-9.-]/g, '_')}_${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyFullTranscript = () => {
    const transcript = visibleHistory
      .map(({ result: r }) => {
        const p = buildPromptText(
          r.shell,
          r.resolvedWorkingDirectory || r.workingDirectory,
          r.executedAs,
          r.hostname || targetIp,
          r.osFamily
        );
        return [
          `${p} ${r.command}`,
          r.stdout?.trimEnd(),
          r.stderr ? `[STDERR]\n${r.stderr.trimEnd()}` : '',
        ]
          .filter(Boolean)
          .join('\n');
      })
      .join('\n\n');
    if (transcript) void handleCopy('full_transcript', transcript);
  };

  // Authentic Windows Terminal palette by shell
  const terminalTheme = useMemo(() => {
    if (selectedShell === 'powershell') {
      return {
        frameBorder: isLightMode ? 'border-slate-700' : 'border-sky-500/30',
        titleBarBg: 'bg-[#1c2331] border-b border-[#2b374d]',
        activeTabBg: 'bg-[#012456] text-white border-t-2 border-t-sky-400',
        canvasBg: 'bg-[#012456]',
        promptPrefixColor: 'text-sky-300',
        promptPathColor: 'text-slate-100',
        cmdColor: 'text-amber-200',
        stdoutColor: 'text-slate-100',
        bannerColor: 'text-sky-200/80',
        statusBg: 'bg-[#011a3d] border-t border-sky-900/60',
        tabTitle: `${selectedContext === 'current_user' ? effectiveUserLabel : 'Administrator'}: Windows PowerShell`,
        badgeText: 'PS',
        badgeStyle: 'bg-sky-500 text-slate-950',
      };
    }
    if (selectedShell === 'cmd') {
      return {
        frameBorder: isLightMode ? 'border-slate-800' : 'border-slate-700',
        titleBarBg: 'bg-[#1f1f1f] border-b border-[#333333]',
        activeTabBg: 'bg-[#0c0c0c] text-slate-100 border-t-2 border-t-amber-400',
        canvasBg: 'bg-[#0c0c0c]',
        promptPrefixColor: 'text-slate-200',
        promptPathColor: 'text-slate-200',
        cmdColor: 'text-white',
        stdoutColor: 'text-[#cccccc]',
        bannerColor: 'text-slate-400',
        statusBg: 'bg-[#141414] border-t border-[#2a2a2a]',
        tabTitle: `${selectedContext === 'current_user' ? effectiveUserLabel : 'Administrator'}: Command Prompt`,
        badgeText: 'C:\\>',
        badgeStyle: 'bg-amber-400 text-slate-950',
      };
    }
    return {
      frameBorder: isLightMode ? 'border-slate-800' : 'border-emerald-500/30',
      titleBarBg: 'bg-[#181b20] border-b border-[#2a303b]',
      activeTabBg: 'bg-[#0c0f14] text-emerald-100 border-t-2 border-t-emerald-400',
      canvasBg: 'bg-[#0c0f14]',
      promptPrefixColor: 'text-emerald-400',
      promptPathColor: 'text-sky-300',
      cmdColor: 'text-slate-100',
      stdoutColor: 'text-slate-200',
      bannerColor: 'text-emerald-300/75',
      statusBg: 'bg-[#11161d] border-t border-slate-800',
      tabTitle: `${effectiveUserLabel}@${effectiveHostLabel}: ~`,
      badgeText: '$_',
      badgeStyle: 'bg-emerald-500 text-slate-950',
    };
  }, [selectedShell, isLightMode, selectedContext, effectiveUserLabel, effectiveHostLabel]);

  const anyTimedOut = useMemo(() => history.some((h) => h.result.timedOut), [history]);

  return (
    <div className="space-y-3">
      {/* Compact Terminal Session Controls Toolbar */}
      <div className={`rounded-2xl border p-3.5 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Context & Shell Switchers */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Execution Context Switcher (Domain Admin vs Current Logged-In User) */}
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
                title={isEn ? 'Execution Identity Context' : 'سطح دسترسی اجرای دستور'}
                whatIsIt={
                  isEn
                    ? 'Determines whether terminal commands execute under your elevated Domain/Session credentials or inside the active desktop user session.'
                    : 'تعیین می‌کند دستورات ترمینال با دسترسی ادمین دامین اجرا شوند یا در نشست تعاملی کاربر فعلی لاگین‌شده.'
                }
                whyNeeded={
                  isEn
                    ? 'User environment variables (%USERPROFILE%, HKCU, mapped drives, Kerberos tickets) only match the user session when run as Current User.'
                    : 'متغیرهای محیطی کاربر، درایوهای مپ‌شده، رجیستری HKCU و تیکت‌های کربروس فقط در حالت کاربر جاری قابل بررسی دقیق هستند.'
                }
                example={
                  isEn
                    ? 'Use Domain Admin for system services/GPO/SFC; use Current User for "net use", "whoami /groups", and HKCU troubleshooting.'
                    : 'برای سرویس‌ها و GPO از Domain Admin و برای بررسی "net use" یا "whoami" کاربر از Current User استفاده کنید.'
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
                title={isEn ? 'Windows Terminal Shell Engine' : 'موتور پوسته ترمینال ویندوز'}
                whatIsIt={
                  isEn
                    ? 'Switches the terminal between Windows PowerShell (powershell.exe), Command Prompt (cmd.exe), or Linux Bash.'
                    : 'پوسته ترمینال را بین Windows PowerShell، Command Prompt (cmd.exe) و Bash لینوکس جابه‌جا می‌کند.'
                }
                whyNeeded={
                  isEn
                    ? 'Tab IntelliSense, prompt style, and execution wrapper adapt automatically to the selected shell.'
                    : 'هوش مصنوعی تکمیل دستور (Tab IntelliSense)، ظاهر پرامت و نحوه اجرا دقیقاً بر اساس پوسته انتخابی تغییر می‌کند.'
                }
                example={
                  isEn
                    ? 'Press Tab in PowerShell for live TabExpansion2 cmdlets/paths, or Tab in CMD for folder/executable completion.'
                    : 'در PowerShell کلید Tab دستورات و پارامترها را تکمیل می‌کند و در CMD مسیر فایل‌ها و ابزارها را پیشنهاد می‌دهد.'
                }
                isLightMode={isLightMode}
                isEn={isEn}
              />
            </div>

            {/* Timeout Compact Selector */}
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] ${
                isLightMode ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-slate-950 border-slate-800 text-slate-200'
              }`}
            >
              <Timer className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <select
                value={timeoutSeconds}
                onChange={(e) => onChangeTimeoutSeconds(Number(e.target.value) || 30)}
                aria-label={isEn ? 'Command Timeout' : 'زمان انتظار دستور'}
                className="bg-transparent font-mono font-semibold focus:outline-none cursor-pointer"
              >
                <option value={15} className="bg-slate-900 text-white">15s</option>
                <option value={30} className="bg-slate-900 text-white">30s</option>
                <option value={60} className="bg-slate-900 text-white">60s</option>
                <option value={120} className="bg-slate-900 text-white">120s</option>
              </select>
            </div>
          </div>

          {/* Right: Quick Templates Drawer, Export, Clear */}
          <div className="flex flex-wrap items-center gap-1.5">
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
              onClick={handleCopyFullTranscript}
              disabled={visibleHistory.length === 0}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition ${
                visibleHistory.length === 0 ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
              } ${
                isLightMode
                  ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              {copiedId === 'full_transcript' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedId === 'full_transcript' ? (isEn ? 'Copied' : 'کپی شد') : isEn ? 'Copy' : 'کپی'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportTranscript}
              disabled={history.length === 0}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition ${
                history.length === 0 ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
              } ${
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
              title={isEn ? 'Clear terminal display (Ctrl+L or type cls)' : 'پاک کردن صفحه ترمینال (Ctrl+L یا cls)'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                isLightMode
                  ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>cls</span>
            </button>

            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                title={isEn ? 'Purge session command history' : 'حذف کامل تاریخچه دستورات نشست'}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                  isLightMode
                    ? 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                    : 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/35 text-rose-300'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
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
              {isEn ? 'Insert into prompt:' : 'درج در ترمینال:'}
            </span>
            {snippets.map((snip) => (
              <button
                key={snip.id}
                type="button"
                onClick={() => {
                  setCommandInput(snip.command);
                  setCursorPos(snip.command.length);
                  setIsPopupOpen(false);
                  requestAnimationFrame(() => {
                    inputRef.current?.focus();
                    inputRef.current?.setSelectionRange(snip.command.length, snip.command.length);
                  });
                }}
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
              ? 'Enter Target IP and Domain Admin / Remote credentials in the connection header above to execute commands and enable live endpoint Tab IntelliSense. Built-in syntax autocomplete remains active.'
              : 'برای اجرای دستورات و تکمیل زنده مسیرهای سیستم مقصد، IP مقصد و نام‌کاربری/رمز را در کادر اتصال بالا وارد کنید. تکمیل هوشمند سینتکس همچنان فعال است.'}
          </span>
        </div>
      )}

      {/* =================================================================== */}
      {/* AUTHENTIC WINDOWS TERMINAL CONSOLE                                  */}
      {/* =================================================================== */}
      <div
        className={`rounded-xl border overflow-hidden shadow-2xl ${terminalTheme.frameBorder}`}
        dir="ltr"
      >
        {/* Windows Terminal Titlebar & Tab Header */}
        <div className={`flex flex-wrap items-center justify-between gap-2 px-2.5 pt-2 ${terminalTheme.titleBarBg}`}>
          <div className="flex items-center gap-1.5 min-w-0">
            {/* Active Windows Terminal Tab */}
            <div
              className={`flex items-center gap-2 px-3.5 py-2 rounded-t-lg text-xs font-medium min-w-0 max-w-md ${terminalTheme.activeTabBg}`}
            >
              <span
                className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-extrabold shrink-0 ${terminalTheme.badgeStyle}`}
              >
                {terminalTheme.badgeText}
              </span>
              <span className="truncate">{terminalTheme.tabTitle}</span>
              <span className="text-[10px] text-slate-400 font-mono truncate hidden sm:inline">
                — {effectiveHostLabel}
              </span>
            </div>

            {/* Quick Shell Tabs inside Windows Terminal Header */}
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

          {/* Right Header Metadata: Live CWD Jump & Endpoint Status */}
          <div className="flex items-center gap-2 pb-1.5">
            {showCwdEditor ? (
              <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-md px-2 py-0.5">
                <FolderOpen className="w-3 h-3 text-amber-400 shrink-0" />
                <input
                  type="text"
                  value={cwdDraft}
                  onChange={(e) => setCwdDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      onChangeWorkingDirectory(cwdDraft.trim());
                      setShowCwdEditor(false);
                      inputRef.current?.focus();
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
                    onChangeWorkingDirectory(cwdDraft.trim());
                    setShowCwdEditor(false);
                    inputRef.current?.focus();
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
                title={isEn ? 'Click to set initial Working Directory manually' : 'برای تنظیم دستی مسیر کاری کلیک کنید'}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono text-slate-300 max-w-[220px] truncate cursor-pointer transition"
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

        {/* Terminal Viewport (Interactive Console Canvas) */}
        <div
          ref={viewportRef}
          onClick={focusTerminalInput}
          className={`relative ${terminalTheme.canvasBg} px-4 py-3.5 font-mono text-[13px] leading-[1.48] min-h-[430px] max-h-[600px] overflow-y-auto cursor-text select-text`}
        >
          {/* Authentic Shell Header Banner */}
          <div className={`mb-3 text-xs select-none space-y-0.5 ${terminalTheme.bannerColor}`}>
            {selectedShell === 'powershell' ? (
              <>
                <div className="font-semibold text-slate-100">Windows PowerShell (Remote Agentless Session)</div>
                <div>
                  Host: <span className="text-white">{effectiveHostLabel}</span> ({targetIp || 'unconnected'}) • Context:{' '}
                  <span className="text-sky-300 font-semibold">
                    {selectedContext === 'current_user'
                      ? `Current User (${effectiveUserLabel})`
                      : `Domain Admin (${effectiveUserLabel})`}
                  </span>
                </div>
              </>
            ) : selectedShell === 'cmd' ? (
              <>
                <div className="text-slate-200">Microsoft Windows Command Prompt [Agentless Remote Console]</div>
                <div>
                  Target: <span className="text-white">{effectiveHostLabel}</span> ({targetIp || 'unconnected'}) • Context:{' '}
                  <span className="text-amber-300 font-semibold">
                    {selectedContext === 'current_user'
                      ? `Current User (${effectiveUserLabel})`
                      : `Domain Admin (${effectiveUserLabel})`}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="text-emerald-200 font-semibold">Linux Remote Interactive Shell ({selectedShell})</div>
                <div>
                  Target: <span className="text-white">{effectiveHostLabel}</span> ({targetIp || 'unconnected'})
                </div>
              </>
            )}
            <div className="text-[11px] opacity-80">
              {isEn
                ? 'Press Tab for IntelliSense autocomplete • Up/Down for command history • Ctrl+L or "cls" to clear • Ctrl+C to cancel line.'
                : 'Tab: تکمیل هوشمند دستور • ↑/↓: تاریخچه دستورات • Ctrl+L یا cls: پاک کردن صفحه • Ctrl+C: لغو خط فعلی.'}
            </div>
          </div>

          {/* Chronological Command & Output Stream */}
          <div className="space-y-3">
            {visibleHistory.map((entry, idx) => {
              const r = entry.result;
              const entryPrompt = buildPromptText(
                r.shell,
                r.workingDirectory || r.resolvedWorkingDirectory,
                r.executedAs,
                r.hostname || effectiveHostLabel,
                r.osFamily
              );
              const isEntryCopied = copiedId === entry.id;
              const combineEntry = [
                `${entryPrompt} ${r.command}`,
                r.stdout?.trimEnd(),
                r.stderr ? `[STDERR]\n${r.stderr.trimEnd()}` : '',
              ]
                .filter(Boolean)
                .join('\n');

              const noticesHere = localNotices.filter((n) => n.afterHistoryCount === clearedBeforeCount + idx);

              return (
                <React.Fragment key={entry.id}>
                  {noticesHere.map((n) => (
                    <div key={n.id} className="whitespace-pre-wrap break-all">
                      <span className={terminalTheme.promptPathColor}>{n.prompt} </span>
                      <span className={n.kind === 'interrupt' ? 'text-amber-300' : 'text-slate-400'}>{n.text}</span>
                    </div>
                  ))}

                  <div className="group space-y-1">
                    {/* Executed Prompt Line + Subtle Hover Actions */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0 whitespace-pre-wrap break-all">
                        <span className={`font-semibold select-none ${terminalTheme.promptPrefixColor}`}>
                          {entryPrompt}{' '}
                        </span>
                        <span className={terminalTheme.cmdColor}>{r.command}</span>
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity select-none text-[10px]">
                        <span
                          className={`px-1.5 py-0.5 rounded font-semibold ${
                            r.timedOut
                              ? 'bg-amber-500/25 text-amber-300'
                              : r.exitCode === 0
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/25 text-rose-300'
                          }`}
                        >
                          {r.timedOut ? 'TIMEOUT' : `exit ${r.exitCode}`} • {r.durationMs}ms
                        </span>
                        {r.executedAs && (
                          <span className="hidden sm:inline text-slate-400">{r.executedAs}</span>
                        )}
                        <span className="hidden md:inline text-slate-500">
                          {formatTimeShort(r.executedAt, isEn)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleCopy(entry.id, combineEntry);
                          }}
                          title="Copy output"
                          className="p-1 rounded hover:bg-white/10 text-slate-300 cursor-pointer"
                        >
                          {isEntryCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>

                    {/* STDOUT */}
                    {r.stdout ? (
                      <pre className={`whitespace-pre-wrap break-words font-mono text-[13px] leading-[1.45] ${terminalTheme.stdoutColor}`}>
                        {r.stdout.replace(/\n$/, '')}
                      </pre>
                    ) : null}
                    {r.stdoutTruncated && (
                      <div className="text-[11px] text-amber-300">[STDOUT truncated at 128 KB]</div>
                    )}

                    {/* STDERR */}
                    {r.stderr ? (
                      <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-[1.45] text-[#ff6b6b]">
                        {r.stderr.replace(/\n$/, '')}
                      </pre>
                    ) : null}
                    {r.stderrTruncated && (
                      <div className="text-[11px] text-amber-300">[STDERR truncated at 128 KB]</div>
                    )}

                    {/* CWD Update Note when directory changed */}
                    {r.resolvedWorkingDirectory &&
                      r.workingDirectory &&
                      r.resolvedWorkingDirectory.toLowerCase() !== r.workingDirectory.toLowerCase() && (
                        <div className="text-[11px] text-sky-300/80">
                          ↳ Working directory changed to: {r.resolvedWorkingDirectory}
                        </div>
                      )}

                    {/* Non-zero / empty output hint */}
                    {!r.stdout && !r.stderr && r.timedOut && (
                      <div className="text-xs text-amber-300">
                        Command timed out after {timeoutSeconds}s with no console output.
                      </div>
                    )}
                    {!r.stdout && !r.stderr && !r.timedOut && r.exitCode !== 0 && (
                      <div className="text-xs text-rose-300">
                        Command exited with code {r.exitCode} and produced no output.
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            })}

            {/* Trailing local notices (^C etc.) after latest command */}
            {localNotices
              .filter((n) => n.afterHistoryCount >= clearedBeforeCount + visibleHistory.length)
              .map((n) => (
                <div key={n.id} className="whitespace-pre-wrap break-all">
                  <span className={terminalTheme.promptPathColor}>{n.prompt} </span>
                  <span className={n.kind === 'interrupt' ? 'text-amber-300' : 'text-slate-400'}>{n.text}</span>
                </div>
              ))}

            {/* Execution Error Inline Console Line */}
            {error && (
              <div className="rounded border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="whitespace-pre-wrap break-words">{error}</span>
              </div>
            )}
          </div>

          {/* =============================================================== */}
          {/* LIVE INTERACTIVE PROMPT ROW + INTELLISENSE POPUP                */}
          {/* =============================================================== */}
          <div className="relative mt-3 pt-1">
            {/* Floating IntelliSense Completion Menu */}
            {isPopupOpen && suggestions.length > 0 && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mb-2 rounded-lg border border-slate-700 bg-[#181c24]/98 shadow-2xl overflow-hidden max-w-2xl"
              >
                <div className="flex items-center justify-between px-2.5 py-1 bg-[#202632] border-b border-slate-700/80 text-[10px] text-slate-300">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sky-300">IntelliSense</span>
                    <span>
                      ({suggestions.length} {suggestions.length === 1 ? 'match' : 'matches'})
                    </span>
                    {loadingRemoteComplete && (
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Loader2 className="w-2.5 h-2.5 animate-spin" />
                        querying endpoint...
                      </span>
                    )}
                  </div>
                  <span className="text-slate-400 hidden sm:inline">
                    Tab: insert • ↑↓: choose • Enter: execute • Esc: close
                  </span>
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-slate-800/70">
                  {suggestions.map((item, sIdx) => {
                    const active = sIdx === selectedSuggestionIdx;
                    const badgeColor =
                      item.kind === 'Cmdlet'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/35'
                        : item.kind === 'Parameter'
                        ? 'bg-violet-500/20 text-violet-300 border-violet-500/35'
                        : item.kind === 'ProviderContainer'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                        : item.kind === 'ProviderItem'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                        : item.kind === 'History'
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/35'
                        : 'bg-slate-700/60 text-slate-200 border-slate-600';

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          acceptSuggestion(item);
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                          active ? 'bg-sky-600/30 text-white' : 'hover:bg-white/5 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {item.kind === 'ProviderContainer' ? (
                            <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          ) : item.kind === 'ProviderItem' ? (
                            <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : item.kind === 'History' ? (
                            <HistoryIcon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          )}
                          <span className="font-mono font-semibold truncate">{item.listItemText}</span>
                          <span className={`px-1.5 py-0.2 rounded border text-[9px] font-bold uppercase shrink-0 ${badgeColor}`}>
                            {item.kind === 'ProviderContainer'
                              ? 'DIR'
                              : item.kind === 'ProviderItem'
                              ? 'FILE'
                              : item.kind}
                          </span>
                          {item.source === 'remote' && (
                            <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-bold uppercase shrink-0">
                              LIVE
                            </span>
                          )}
                        </div>
                        {item.detail && (
                          <span className="text-[11px] text-slate-400 truncate max-w-[260px]">
                            {item.detail}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {running ? (
              <div className="flex items-center gap-2 text-sky-300 text-xs py-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>
                  Executing on {targetIp} as {selectedContext === 'current_user' ? 'Current Logged-In User' : 'Domain Admin'}...
                </span>
              </div>
            ) : (
              <div className="flex items-start gap-2">
                <span className={`font-semibold select-none shrink-0 pt-[1px] ${terminalTheme.promptPrefixColor}`}>
                  {activePrompt}
                </span>

                <div className="relative flex-1 min-w-0">
                  {/* Inline Ghost Suggestion Overlay (for single-line cursor-at-end completion) */}
                  {inlineGhostSuffix && !commandInput.includes('\n') && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 font-mono text-[13px] leading-[1.48] whitespace-pre overflow-hidden"
                    >
                      <span className="invisible">{commandInput}</span>
                      <span className="text-white/35">{inlineGhostSuffix}</span>
                    </div>
                  )}

                  <textarea
                    ref={inputRef}
                    rows={1}
                    value={commandInput}
                    disabled={!canExecuteCommands}
                    onChange={(e) => {
                      const val = e.target.value;
                      const pos = e.target.selectionStart ?? val.length;
                      setCommandInput(val);
                      setCursorPos(pos);
                      setHistoryNavIdx(-1);
                      lastAppliedTabRef.current = null;
                      refreshLocalIntelliSense(val, pos, false);
                    }}
                    onClick={(e) => {
                      const pos = (e.target as HTMLTextAreaElement).selectionStart ?? commandInput.length;
                      setCursorPos(pos);
                    }}
                    onKeyUp={(e) => {
                      const pos = (e.target as HTMLTextAreaElement).selectionStart ?? commandInput.length;
                      setCursorPos(pos);
                    }}
                    onKeyDown={(e) => {
                      // Tab / Shift+Tab: IntelliSense Trigger & Accept
                      if (e.key === 'Tab') {
                        e.preventDefault();
                        void handleTabTrigger(e.shiftKey);
                        return;
                      }

                      // Ctrl+Space: Force IntelliSense Popup + Remote Completion
                      if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
                        e.preventDefault();
                        const pos = (e.target as HTMLTextAreaElement).selectionStart ?? commandInput.length;
                        refreshLocalIntelliSense(commandInput, pos, true);
                        void fetchAndMergeRemoteCompletions(commandInput, pos, false);
                        return;
                      }

                      // Ctrl+L: Clear Console Screen
                      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
                        e.preventDefault();
                        handleClearConsole();
                        return;
                      }

                      // Ctrl+C: Cancel current line when no text selected
                      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
                        const sel = window.getSelection?.()?.toString();
                        if (!sel) {
                          e.preventDefault();
                          setLocalNotices((prev) => [
                            ...prev,
                            {
                              id: `cc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                              afterHistoryCount: chronologicalAll.length,
                              prompt: activePrompt,
                              text: `${commandInput}^C`,
                              kind: 'interrupt',
                            },
                          ]);
                          setCommandInput('');
                          setCursorPos(0);
                          setIsPopupOpen(false);
                          setHistoryNavIdx(-1);
                        }
                        return;
                      }

                      // Escape: Close IntelliSense popup
                      if (e.key === 'Escape') {
                        if (isPopupOpen) {
                          e.preventDefault();
                          setIsPopupOpen(false);
                        }
                        return;
                      }

                      // RightArrow at end of line: Accept inline ghost suggestion
                      if (
                        e.key === 'ArrowRight' &&
                        inlineGhostSuffix &&
                        cursorPos === commandInput.length &&
                        !commandInput.includes('\n')
                      ) {
                        const top = suggestions[selectedSuggestionIdx] || suggestions[0];
                        if (top) {
                          e.preventDefault();
                          acceptSuggestion(top);
                          return;
                        }
                      }

                      // ArrowUp / ArrowDown: Popup navigation OR Command History Recall
                      if (e.key === 'ArrowUp') {
                        if (isPopupOpen && suggestions.length > 0) {
                          e.preventDefault();
                          setSelectedSuggestionIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
                          return;
                        }
                        if (!commandInput.includes('\n') && recentCommandStrings.length > 0) {
                          e.preventDefault();
                          if (historyNavIdx === -1) {
                            setHistoryDraftBackup(commandInput);
                          }
                          const nextHistIdx = Math.min(recentCommandStrings.length - 1, historyNavIdx + 1);
                          const chosen = recentCommandStrings[nextHistIdx];
                          if (chosen !== undefined) {
                            setHistoryNavIdx(nextHistIdx);
                            setCommandInput(chosen);
                            setCursorPos(chosen.length);
                            requestAnimationFrame(() => {
                              inputRef.current?.setSelectionRange(chosen.length, chosen.length);
                            });
                          }
                          return;
                        }
                      }

                      if (e.key === 'ArrowDown') {
                        if (isPopupOpen && suggestions.length > 0) {
                          e.preventDefault();
                          setSelectedSuggestionIdx((i) => (i + 1) % suggestions.length);
                          return;
                        }
                        if (!commandInput.includes('\n') && historyNavIdx >= 0) {
                          e.preventDefault();
                          const nextHistIdx = historyNavIdx - 1;
                          if (nextHistIdx < 0) {
                            setHistoryNavIdx(-1);
                            setCommandInput(historyDraftBackup);
                            setCursorPos(historyDraftBackup.length);
                            requestAnimationFrame(() => {
                              inputRef.current?.setSelectionRange(historyDraftBackup.length, historyDraftBackup.length);
                            });
                          } else {
                            const chosen = recentCommandStrings[nextHistIdx] || '';
                            setHistoryNavIdx(nextHistIdx);
                            setCommandInput(chosen);
                            setCursorPos(chosen.length);
                            requestAnimationFrame(() => {
                              inputRef.current?.setSelectionRange(chosen.length, chosen.length);
                            });
                          }
                          return;
                        }
                      }

                      // Enter executes command; Shift+Enter adds newline
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleRunCommand();
                      }
                    }}
                    placeholder={
                      !hasCredentials
                        ? 'Connect endpoint above to run commands (Tab autocomplete ready)...'
                        : 'Type command... (Tab for IntelliSense, Enter to run, Shift+Enter for newline)'
                    }
                    spellCheck={false}
                    autoCapitalize="off"
                    autoComplete="off"
                    autoCorrect="off"
                    className={`w-full resize-none overflow-hidden bg-transparent font-mono text-[13px] leading-[1.48] focus:outline-none placeholder:text-white/30 caret-white ${terminalTheme.cmdColor}`}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Windows Terminal Status Bar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 text-[10px] font-mono text-slate-400 ${terminalTheme.statusBg}`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Shell:{' '}
              <strong className="text-slate-200 uppercase">{selectedShell}</strong>
            </span>
            <span>
              Mode:{' '}
              <strong className={selectedContext === 'current_user' ? 'text-violet-300' : 'text-cyan-300'}>
                {selectedContext === 'current_user' ? 'Current Logged-In User' : 'Domain Admin'}
              </strong>
            </span>
            {inlineGhostSuffix && (
              <span className="text-sky-300">
                → Ghost completion ready (press Tab or →)
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span>
              {loadingRemoteComplete
                ? 'Syncing endpoint completions...'
                : hasCredentials
                ? 'Tab: Live Endpoint + Local IntelliSense'
                : 'Tab: Local Syntax IntelliSense'}
            </span>
            <span>Shift+Enter: Newline</span>
          </div>
        </div>
      </div>

      {/* Antivirus Hint on Timeout */}
      {(anyTimedOut || (error && /timed?\s*out|timeout|blocked|antivirus/i.test(error))) && (
        <TimeoutAntivirusHint
          isLightMode={isLightMode}
          isEn={isEn}
          errorText={error || (anyTimedOut ? 'timeout' : '')}
          canViewSecurityAv={canViewSecurityAv}
          canControlAntivirus={canControlAntivirus}
          onGoToAntivirus={onNavigateToSecurityAv}
        />
      )}
    </div>
  );
};
