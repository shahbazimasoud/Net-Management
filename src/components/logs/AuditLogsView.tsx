import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ScrollText,
  Terminal,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Search,
  Filter,
  Download,
  Trash2,
  RefreshCw,
  Clock,
  User,
  MapPin,
  Server,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ChevronRight,
  ExternalLink,
  Code2,
  Copy,
  Check,
  Layers,
  Database,
  Lock,
  Calendar,
  Eye,
  X,
  FileSpreadsheet,
  FileJson,
  SlidersHorizontal,
  ChevronDown,
  Monitor,
  Activity,
  ArrowRight,
  Sparkles,
  Sliders,
  Maximize2,
  Mail,
  Send,
  Plus,
  Edit3,
  Trash,
  FileText,
  ToggleLeft,
  ToggleRight,
  Play,
  LogIn,
  Ban,
  Video,
  PhoneCall,
  FileCode2,
} from 'lucide-react';
import { AuditEmailReportModal } from './AuditEmailReportModal';
import { ServerCommandLogsSection } from './ServerCommandLogsSection';
import { SessionRecordingsSection } from './SessionRecordingsSection';
import { UserLoginReportsSection } from './UserLoginReportsSection';
import { BlockedAccessManagementSection } from './BlockedAccessManagementSection';
import { BlockAuthTargetModal } from './BlockAuthTargetModal';
import {
  PortalAuditLogEntry,
  DeviceCommandLogEntry,
  ServerCommandAuditLogEntry,
  UserLoginReportsResponse,
  AuthBlockTargetType,
  AuthBlocklistEntry,
  AuthBlocklistSummary,
  AuditLogCategory,
  AuditLogSeverity,
  CommandRiskLevel,
  CommandChannel,
  AuditReportScheduleConfig,
  AuditStorageStats,
  AccessPolicy,
} from '../../types';
import {
  isUserSuperAdmin,
  canUserViewAuditSessionRecordings,
  canUserViewSessionRecordings,
} from '../../utils/rbac';
import {
  loadPortalAuditLogs,
  loadDeviceCommandLogs,
  fetchPortalAuditLogs,
  fetchDeviceCommandLogs,
  fetchUserLoginReports,
  loadServerCommandLogs,
  exportPortalLogsAsCsv,
  exportCommandLogsAsCsv,
  exportServerCommandLogsAsCsv,
  exportLoginReportsAsCsv,
  exportAuthBlocklistAsCsv,
  exportAllLogsAsJson,
  clearPortalLogs,
  clearCommandLogs,
  clearServerCommandLogs,
  AUDIT_LOG_UPDATED_EVENT
} from '../../services/auditLogger';
import {
  getAuditEmailReportsListApi,
  deleteAuditEmailReportApi,
  toggleAuditEmailReportApi,
  sendAuditEmailReportByIdNowApi,
  fetchAuditStorageStatsApi,
  fetchAuthBlocklistApi,
} from '../../services/api';
import { useLanguage } from '../../i18n/LanguageContext';

type ActiveLogSection = 'commands' | 'server_commands' | 'recordings' | 'portal' | 'logins' | 'blocked' | 'reports';
type CommandGroupMode = 'device' | 'user' | 'timeline';

interface WatchLogSession {
  targetDeviceName: string;
  targetDeviceId: string;
  targetDeviceIp: string;
  targetDeviceVendor: string;
  targetDeviceModel?: string;
  targetDeviceLocation?: string;
  operatorUsername: string;
  operatorRole: string;
  operatorIp?: string;
  activityDates: string[];
  commands: DeviceCommandLogEntry[];
}

export interface AuditLogsViewProps {
  isLightMode?: boolean;
  onNavigateToRetentionSettings?: () => void;
  onNavigateToRecordingSettings?: () => void;
  initialSection?: ActiveLogSection | null;
  initialServerFilter?: string;
  initialApprovalRequestId?: string;
  onConsumeInitialFilter?: () => void;
  effectivePolicy?: AccessPolicy | any | null;
  currentUser?: any | null;
}

export const AuditLogsView: React.FC<AuditLogsViewProps> = ({
  isLightMode = false,
  onNavigateToRetentionSettings,
  onNavigateToRecordingSettings,
  initialSection = null,
  initialServerFilter = '',
  initialApprovalRequestId = '',
  onConsumeInitialFilter,
  effectivePolicy = null,
  currentUser = null,
}) => {
  const { t, isEn, isRtl } = useLanguage();
  const isSuper = isUserSuperAdmin(currentUser, effectivePolicy);
  const canViewGeneralAuditLogs = !effectivePolicy || isSuper || Boolean(effectivePolicy.canViewLogs);
  const canViewRecordingsTab =
    !effectivePolicy ||
    isSuper ||
    canUserViewAuditSessionRecordings(currentUser, effectivePolicy) ||
    canUserViewSessionRecordings(currentUser, effectivePolicy);

  const [activeSection, setActiveSection] = useState<ActiveLogSection>(() => {
    if (initialSection === 'recordings' && canViewRecordingsTab) return 'recordings';
    if (initialSection && initialSection !== 'recordings' && canViewGeneralAuditLogs) return initialSection;
    if (canViewGeneralAuditLogs) return 'commands';
    if (canViewRecordingsTab) return 'recordings';
    return 'commands';
  });

  useEffect(() => {
    if (initialSection === 'recordings' && canViewRecordingsTab) {
      setActiveSection('recordings');
      return;
    }
    if (initialSection && initialSection !== 'recordings' && canViewGeneralAuditLogs) {
      setActiveSection(initialSection);
      onConsumeInitialFilter?.();
      return;
    }
    if (!canViewGeneralAuditLogs && canViewRecordingsTab && activeSection !== 'recordings') {
      setActiveSection('recordings');
      return;
    }
    if (activeSection === 'recordings' && !canViewRecordingsTab && canViewGeneralAuditLogs) {
      setActiveSection('commands');
    }
  }, [initialSection, canViewGeneralAuditLogs, canViewRecordingsTab, activeSection, onConsumeInitialFilter]);
  const [commandGroupMode, setCommandGroupMode] = useState<CommandGroupMode>('device');

  // Logs state
  const [portalLogs, setPortalLogs] = useState<PortalAuditLogEntry[]>([]);
  const [commandLogs, setCommandLogs] = useState<DeviceCommandLogEntry[]>([]);
  const [serverLogs, setServerLogs] = useState<ServerCommandAuditLogEntry[]>([]);
  const [loginReports, setLoginReports] = useState<UserLoginReportsResponse | null>(null);
  const [isLoginReportsLoading, setIsLoginReportsLoading] = useState(false);
  const [loginReportsError, setLoginReportsError] = useState<string | null>(null);
  const [blocklistEntries, setBlocklistEntries] = useState<AuthBlocklistEntry[]>([]);
  const [blocklistSummary, setBlocklistSummary] = useState<AuthBlocklistSummary | null>(null);
  const [isBlocklistLoading, setIsBlocklistLoading] = useState(false);
  const [blocklistError, setBlocklistError] = useState<string | null>(null);
  const [blockModalState, setBlockModalState] = useState<{
    isOpen: boolean;
    targetType: AuthBlockTargetType;
    targetValue: string;
    lockTarget: boolean;
  }>({
    isOpen: false,
    targetType: 'ip',
    targetValue: '',
    lockTarget: false,
  });
  const [lastBlockBanner, setLastBlockBanner] = useState<{
    targetType: AuthBlockTargetType;
    displayValue: string;
  } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Automated Email Report Modal state
  const [isEmailReportModalOpen, setIsEmailReportModalOpen] = useState(false);
  const [reportsList, setReportsList] = useState<AuditReportScheduleConfig[]>([]);
  const [isReportsLoading, setIsReportsLoading] = useState(false);
  const [selectedReportForEdit, setSelectedReportForEdit] = useState<AuditReportScheduleConfig | null>(null);
  const [modalInitialMode, setModalInitialMode] = useState<'config' | 'preview'>('config');
  const [modalInitialReportType, setModalInitialReportType] = useState<'audit_fleet' | 'voip_imagicle'>('audit_fleet');
  const [reportToDelete, setReportToDelete] = useState<AuditReportScheduleConfig | null>(null);
  const [isDeletingReport, setIsDeletingReport] = useState(false);
  const [sendingReportId, setSendingReportId] = useState<string | null>(null);
  const [reportsFeedback, setReportsFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [smtpStatus, setSmtpStatus] = useState<{
    configured: boolean;
    from: string;
    host: string;
    port: number;
    secure: string;
  }>({
    configured: false,
    from: '',
    host: '',
    port: 587,
    secure: 'tls',
  });

  const loadReportsList = async () => {
    setIsReportsLoading(true);
    try {
      const res = await getAuditEmailReportsListApi();
      if (res.reports) {
        setReportsList(res.reports);
      }
      setSmtpStatus({
        configured: Boolean(res.smtpConfigured),
        from: res.smtpFrom || '',
        host: res.smtpHost || '',
        port: res.smtpPort || 587,
        secure: res.smtpSecure || 'tls',
      });
    } catch (err: any) {
      console.warn('Failed to load email reports list:', err);
    } finally {
      setIsReportsLoading(false);
    }
  };

  const handleDeleteReport = async () => {
    if (!reportToDelete?.id) return;
    setIsDeletingReport(true);
    try {
      const res = await deleteAuditEmailReportApi(reportToDelete.id);
      setReportsFeedback({
        type: 'success',
        message: isEn
          ? res.message || 'Email report deleted successfully.'
          : res.message_fa || 'گزارش ایمیل با موفقیت حذف شد.',
      });
      setReportToDelete(null);
      await loadReportsList();
    } catch (err: any) {
      setReportsFeedback({
        type: 'error',
        message: err.message || (isEn ? 'Failed to delete report.' : 'خطا در حذف گزارش ایمیل.'),
      });
    } finally {
      setIsDeletingReport(false);
    }
  };

  const handleToggleReport = async (report: AuditReportScheduleConfig) => {
    if (!report.id) return;
    try {
      const nextState = !report.enabled;
      await toggleAuditEmailReportApi(report.id, nextState);
      setReportsList((prev) =>
        prev.map((r) => (r.id === report.id ? { ...r, enabled: nextState } : r))
      );
      setReportsFeedback({
        type: 'info',
        message: isEn
          ? `Report '${report.reportTitle || report.id}' ${nextState ? 'enabled' : 'disabled'}.`
          : `گزارش '${report.reportTitle || report.id}' ${nextState ? 'فعال شد' : 'غیرفعال شد'}.`,
      });
    } catch (err: any) {
      setReportsFeedback({
        type: 'error',
        message: err.message || (isEn ? 'Failed to update report status.' : 'خطا در تغییر وضعیت گزارش.'),
      });
    }
  };

  const handleSendReportNow = async (report: AuditReportScheduleConfig) => {
    if (!report.id) return;
    setSendingReportId(report.id);
    setReportsFeedback(null);
    try {
      const res = await sendAuditEmailReportByIdNowApi(report.id, {
        portalLogs,
        commandLogs,
        isEn,
      });
      if (res.success) {
        setReportsFeedback({
          type: 'success',
          message: isEn
            ? `Report dispatched successfully! (Recipients: ${res.recipients?.length || 0})`
            : `گزارش با موفقیت به ${res.recipients?.length || 0} گیرنده ارسال گردید!`,
        });
        await loadReportsList();
      } else {
        setReportsFeedback({
          type: 'error',
          message: isEn
            ? `Dispatch failed: ${res.error || 'SMTP delivery issue'}`
            : `خطا در ارسال ایمیل: ${res.error || 'خطای درگاه SMTP'}`,
        });
      }
    } catch (err: any) {
      setReportsFeedback({
        type: 'error',
        message: err.message || (isEn ? 'Failed to send report.' : 'خطا در ارسال گزارش.'),
      });
    } finally {
      setSendingReportId(null);
    }
  };

  // Filters state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('all');
  const [selectedVendor, setSelectedVendor] = useState<string>('all');
  const [selectedTimeframe, setSelectedTimeframe] = useState<'all' | '1h' | '24h' | '7d' | '30d'>('all');
  const [selectedUser, setSelectedUser] = useState<string>('all');
  const [storageStats, setStorageStats] = useState<AuditStorageStats | null>(null);

  // Pagination state
  const [commandsPage, setCommandsPage] = useState<number>(1);
  const [commandsPageSize, setCommandsPageSize] = useState<number>(25);
  const [portalPage, setPortalPage] = useState<number>(1);
  const [portalPageSize, setPortalPageSize] = useState<number>(25);

  // Selected entities in Grouped views
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [selectedUsername, setSelectedUsername] = useState<string | null>(null);

  // Watch Log modal state
  const [activeWatchSession, setActiveWatchSession] = useState<WatchLogSession | null>(null);
  const [watchSearchQuery, setWatchSearchQuery] = useState('');

  // Modal inspection state for single items
  const [selectedPortalLog, setSelectedPortalLog] = useState<PortalAuditLogEntry | null>(null);
  const [selectedCommandLog, setSelectedCommandLog] = useState<DeviceCommandLogEntry | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isConfirmPurgeOpen, setIsConfirmPurgeOpen] = useState(false);

  // Concurrency guard and debounce timer to prevent overlapping fetches and number fluctuation
  const isRefreshingRef = useRef(false);
  const debounceTimerRef = useRef<any>(null);

  const loadLoginReports = async () => {
    setIsLoginReportsLoading(true);
    setLoginReportsError(null);
    try {
      const data = await fetchUserLoginReports({ limit: 5000 });
      if (data?.success) {
        setLoginReports(data);
      } else {
        setLoginReportsError(
          data?.error || (isEn ? 'Failed to fetch login audit reports.' : 'خطا در دریافت گزارشات ورود کاربران.')
        );
      }
    } catch (err: any) {
      setLoginReportsError(
        err?.message || (isEn ? 'Failed to fetch login audit reports.' : 'خطا در دریافت گزارشات ورود کاربران.')
      );
    } finally {
      setIsLoginReportsLoading(false);
    }
  };

  const loadBlocklist = async () => {
    setIsBlocklistLoading(true);
    setBlocklistError(null);
    try {
      const data = await fetchAuthBlocklistApi({ status: 'all' });
      if (data?.success) {
        setBlocklistEntries(Array.isArray(data.entries) ? data.entries : []);
        setBlocklistSummary(data.summary || null);
      } else {
        setBlocklistError(
          data?.error || (isEn ? 'Failed to fetch security blocklist.' : 'خطا در دریافت لیست مسدودی‌ها.')
        );
      }
    } catch (err: any) {
      setBlocklistError(
        err?.message || (isEn ? 'Failed to fetch security blocklist.' : 'خطا در دریافت لیست مسدودی‌ها.')
      );
    } finally {
      setIsBlocklistLoading(false);
    }
  };

  // Authoritative live refresh directly from PostgreSQL backend with optimistic cache fallback
  const refreshData = async () => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    try {
      const [pLogs, cLogs, sLogs, statsData, lReports, bList] = await Promise.all([
        fetchPortalAuditLogs(),
        fetchDeviceCommandLogs(),
        loadServerCommandLogs(),
        fetchAuditStorageStatsApi().catch(() => null),
        fetchUserLoginReports({ limit: 5000 }).catch((err: any) => {
          setLoginReportsError(
            err?.message || (isEn ? 'Failed to fetch login audit reports.' : 'خطا در دریافت گزارشات ورود کاربران.')
          );
          return null;
        }),
        fetchAuthBlocklistApi({ status: 'all' }).catch((err: any) => {
          setBlocklistError(
            err?.message || (isEn ? 'Failed to fetch security blocklist.' : 'خطا در دریافت لیست مسدودی‌ها.')
          );
          return null;
        }),
      ]);
      setPortalLogs(pLogs);
      setCommandLogs(cLogs);
      if (sLogs) setServerLogs(sLogs);
      if (statsData?.stats) setStorageStats(statsData.stats);
      if (lReports?.success) {
        setLoginReports(lReports);
        setLoginReportsError(null);
      }
      if (bList?.success) {
        setBlocklistEntries(Array.isArray(bList.entries) ? bList.entries : []);
        setBlocklistSummary(bList.summary || null);
        setBlocklistError(null);
      }
    } catch (err) {
      console.warn('[AuditLogsView] Failed to live-refresh audit logs from PostgreSQL:', err);
    } finally {
      isRefreshingRef.current = false;
      setTimeout(() => setIsRefreshing(false), 300);
    }
  };

  useEffect(() => {
    // 1. Instant optimistic load from local cache
    setPortalLogs(loadPortalAuditLogs());
    setCommandLogs(loadDeviceCommandLogs());
    // 2. Authoritative live fetch from PostgreSQL database
    refreshData();
    loadReportsList();

    const handleUpdate = () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        refreshData();
      }, 500);
    };

    window.addEventListener(AUDIT_LOG_UPDATED_EVENT, handleUpdate);
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      window.removeEventListener(AUDIT_LOG_UPDATED_EVENT, handleUpdate);
    };
  }, []);

  // Copy helper
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Derive unique users across all audit streams for filtering
  const uniqueUsers = useMemo(() => {
    const userSet = new Set<string>();
    portalLogs.forEach((p) => {
      if (p.actor?.username) userSet.add(p.actor.username);
    });
    commandLogs.forEach((c) => {
      if (c.actor?.username) userSet.add(c.actor.username);
    });
    serverLogs.forEach((s) => {
      if (s.actor?.username) userSet.add(s.actor.username);
    });
    return Array.from(userSet).sort();
  }, [portalLogs, commandLogs, serverLogs]);

  // Timeframe filter calculation
  const isWithinTimeframe = (timestamp: string): boolean => {
    if (selectedTimeframe === 'all') return true;
    const logTime = new Date(timestamp).getTime();
    const now = Date.now();
    const diff = now - logTime;
    if (selectedTimeframe === '1h') return diff <= 1000 * 60 * 60;
    if (selectedTimeframe === '24h') return diff <= 1000 * 60 * 60 * 24;
    if (selectedTimeframe === '7d') return diff <= 1000 * 60 * 60 * 24 * 7;
    if (selectedTimeframe === '30d') return diff <= 1000 * 60 * 60 * 24 * 30;
    return true;
  };

  // Reset pagination when any filter changes
  useEffect(() => {
    setCommandsPage(1);
  }, [searchQuery, selectedVendor, selectedSeverity, selectedCategory, selectedTimeframe, selectedUser, commandGroupMode]);

  useEffect(() => {
    setPortalPage(1);
  }, [searchQuery, selectedCategory, selectedSeverity, selectedTimeframe, selectedUser]);

  // Filtered portal logs
  const filteredPortalLogs = useMemo(() => {
    return portalLogs.filter((log) => {
      if (!isWithinTimeframe(log.timestamp)) return false;
      if (selectedUser !== 'all' && log.actor.username !== selectedUser) return false;
      if (selectedCategory !== 'all') {
        if (selectedCategory === 'helpdesk') {
          const isHd =
            log.category === 'helpdesk' ||
            (log.category === 'system' && String(log.action || '').toLowerCase().startsWith('helpdesk_'));
          if (!isHd) return false;
        } else if (log.category !== selectedCategory) {
          return false;
        }
      }
      if (selectedSeverity !== 'all' && log.severity !== selectedSeverity) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        log.title.toLowerCase().includes(q) ||
        log.title_en.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        log.details_en.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.actor.username.toLowerCase().includes(q) ||
        log.actor.role.toLowerCase().includes(q) ||
        log.target.name.toLowerCase().includes(q) ||
        (log.target.location && log.target.location.toLowerCase().includes(q)) ||
        (log.target.ip && log.target.ip.includes(q))
      );
    });
  }, [portalLogs, searchQuery, selectedCategory, selectedSeverity, selectedTimeframe, selectedUser]);

  // Paginated portal logs
  const totalPortalPages = Math.max(1, Math.ceil(filteredPortalLogs.length / portalPageSize));
  const paginatedPortalLogs = useMemo(() => {
    const start = (portalPage - 1) * portalPageSize;
    return filteredPortalLogs.slice(start, start + portalPageSize);
  }, [filteredPortalLogs, portalPage, portalPageSize]);

  // Filtered command logs
  const filteredCommandLogs = useMemo(() => {
    return commandLogs.filter((cmd) => {
      if (!isWithinTimeframe(cmd.timestamp)) return false;
      if (selectedUser !== 'all' && cmd.actor.username !== selectedUser) return false;
      if (selectedVendor !== 'all' && cmd.deviceVendor !== selectedVendor) return false;
      if (selectedSeverity !== 'all' && cmd.riskLevel !== selectedSeverity) return false;
      if (selectedCategory !== 'all' && cmd.channel !== selectedCategory) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        cmd.command.toLowerCase().includes(q) ||
        cmd.deviceName.toLowerCase().includes(q) ||
        cmd.deviceIp.includes(q) ||
        (cmd.deviceLocation && cmd.deviceLocation.toLowerCase().includes(q)) ||
        cmd.actor.username.toLowerCase().includes(q) ||
        cmd.actor.role.toLowerCase().includes(q) ||
        (cmd.notes && cmd.notes.toLowerCase().includes(q))
      );
    });
  }, [commandLogs, searchQuery, selectedVendor, selectedSeverity, selectedCategory, selectedTimeframe, selectedUser]);

  // Paginated command logs
  const totalCommandPages = Math.max(1, Math.ceil(filteredCommandLogs.length / commandsPageSize));
  const paginatedCommandLogs = useMemo(() => {
    const start = (commandsPage - 1) * commandsPageSize;
    return filteredCommandLogs.slice(start, start + commandsPageSize);
  }, [filteredCommandLogs, commandsPage, commandsPageSize]);

  // KPIs
  const stats = useMemo(() => {
    const totalPortal = portalLogs.length;
    const totalCommands = commandLogs.length;
    const deviceEvents = portalLogs.filter((p) => p.category === 'device_inventory').length;
    const criticalActions =
      portalLogs.filter((p) => p.severity === 'critical').length +
      commandLogs.filter((c) => c.riskLevel === 'critical' || c.status === 'denied').length;
    const blockedCount = commandLogs.filter((c) => c.status === 'denied').length;

    // Unique devices operated on
    const uniqueDevicesCount = new Set(commandLogs.map((c) => c.deviceName)).size;
    // Unique operators
    const uniqueUsersCount = new Set(commandLogs.map((c) => c.actor.username)).size;

    return { totalPortal, totalCommands, deviceEvents, criticalActions, blockedCount, uniqueDevicesCount, uniqueUsersCount };
  }, [portalLogs, commandLogs]);

  // Formatting date
  const formatDateTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch (e) {
      return iso;
    }
  };

  const formatDateOnly = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString(isEn ? 'en-US' : 'fa-IR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch (e) {
      return iso;
    }
  };

  // Grouped by Device Calculation
  const deviceGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        deviceId: string;
        deviceName: string;
        deviceIp: string;
        deviceVendor: 'cisco' | 'mikrotik' | 'linux' | 'generic';
        deviceModel?: string;
        deviceLocation?: string;
        totalCommands: number;
        lastActive: string;
        hasCritical: boolean;
        hasDenied: boolean;
        userMap: Map<
          string,
          {
            username: string;
            role: string;
            fullName?: string;
            ipAddress?: string;
            commands: DeviceCommandLogEntry[];
            activityDates: Set<string>;
          }
        >;
      }
    >();

    filteredCommandLogs.forEach((cmd) => {
      const key = cmd.deviceName || cmd.deviceId;
      if (!map.has(key)) {
        map.set(key, {
          deviceId: cmd.deviceId,
          deviceName: cmd.deviceName,
          deviceIp: cmd.deviceIp,
          deviceVendor: cmd.deviceVendor,
          deviceModel: cmd.deviceModel,
          deviceLocation: cmd.deviceLocation,
          totalCommands: 0,
          lastActive: cmd.timestamp,
          hasCritical: false,
          hasDenied: false,
          userMap: new Map(),
        });
      }

      const devEntry = map.get(key)!;
      devEntry.totalCommands += 1;
      if (new Date(cmd.timestamp) > new Date(devEntry.lastActive)) {
        devEntry.lastActive = cmd.timestamp;
      }
      if (cmd.riskLevel === 'critical') devEntry.hasCritical = true;
      if (cmd.status === 'denied') devEntry.hasDenied = true;

      const userKey = cmd.actor.username;
      if (!devEntry.userMap.has(userKey)) {
        devEntry.userMap.set(userKey, {
          username: cmd.actor.username,
          role: cmd.actor.role,
          ipAddress: cmd.actor.ipAddress,
          commands: [],
          activityDates: new Set(),
        });
      }

      const uEntry = devEntry.userMap.get(userKey)!;
      uEntry.commands.push(cmd);
      uEntry.activityDates.add(formatDateTime(cmd.timestamp));
    });

    return Array.from(map.values())
      .map((dev) => ({
        ...dev,
        users: Array.from(dev.userMap.values())
          .map((u) => ({
            username: u.username,
            role: u.role,
            ipAddress: u.ipAddress,
            commandsCount: u.commands.length,
            lastActive: u.commands[0]?.timestamp || '',
            hasCritical: u.commands.some((c) => c.riskLevel === 'critical'),
            hasDenied: u.commands.some((c) => c.status === 'denied'),
            activityDates: Array.from(u.activityDates),
            commands: u.commands.sort(
              (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
            ),
          }))
          .sort((a, b) => b.commandsCount - a.commandsCount),
      }))
      .sort((a, b) => new Date(b.lastActive).getTime() - new Date(a.lastActive).getTime());
  }, [filteredCommandLogs, isEn]);

  // Grouped by User Calculation
  const userGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        username: string;
        role: string;
        ipAddress?: string;
        totalCommands: number;
        lastActive: string;
        hasCritical: boolean;
        hasDenied: boolean;
        deviceMap: Map<
          string,
          {
            deviceId: string;
            deviceName: string;
            deviceIp: string;
            deviceVendor: 'cisco' | 'mikrotik' | 'linux' | 'generic';
            deviceModel?: string;
            deviceLocation?: string;
            commands: DeviceCommandLogEntry[];
            activityDates: Set<string>;
          }
        >;
      }
    >();

    filteredCommandLogs.forEach((cmd) => {
      const userKey = cmd.actor.username;
      if (!map.has(userKey)) {
        map.set(userKey, {
          username: cmd.actor.username,
          role: cmd.actor.role,
          ipAddress: cmd.actor.ipAddress,
          totalCommands: 0,
          lastActive: cmd.timestamp,
          hasCritical: false,
          hasDenied: false,
          deviceMap: new Map(),
        });
      }

      const userEntry = map.get(userKey)!;
      userEntry.totalCommands += 1;
      if (new Date(cmd.timestamp) > new Date(userEntry.lastActive)) {
        userEntry.lastActive = cmd.timestamp;
      }
      if (cmd.riskLevel === 'critical') userEntry.hasCritical = true;
      if (cmd.status === 'denied') userEntry.hasDenied = true;

      const devKey = cmd.deviceName || cmd.deviceId;
      if (!userEntry.deviceMap.has(devKey)) {
        userEntry.deviceMap.set(devKey, {
          deviceId: cmd.deviceId,
          deviceName: cmd.deviceName,
          deviceIp: cmd.deviceIp,
          deviceVendor: cmd.deviceVendor,
          deviceModel: cmd.deviceModel,
          deviceLocation: cmd.deviceLocation,
          commands: [],
          activityDates: new Set(),
        });
      }

      const devItem = userEntry.deviceMap.get(devKey)!;
      devItem.commands.push(cmd);
      devItem.activityDates.add(formatDateTime(cmd.timestamp));
    });

    return Array.from(map.values())
      .map((u) => ({
        ...u,
        devices: Array.from(u.deviceMap.values())
          .map((d) => ({
            deviceId: d.deviceId,
            deviceName: d.deviceName,
            deviceIp: d.deviceIp,
            deviceVendor: d.deviceVendor,
            deviceModel: d.deviceModel,
            deviceLocation: d.deviceLocation,
            commandsCount: d.commands.length,
            lastActive: d.commands[0]?.timestamp || '',
            hasCritical: d.commands.some((c) => c.riskLevel === 'critical'),
            hasDenied: d.commands.some((c) => c.status === 'denied'),
            activityDates: Array.from(d.activityDates),
            commands: d.commands.sort(
              (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
            ),
          }))
          .sort((a, b) => b.commandsCount - a.commandsCount),
      }))
      .sort((a, b) => new Date(b.lastActive).getTime() - new Date(a.lastActive).getTime());
  }, [filteredCommandLogs, isEn]);

  // Set default selected device / user when list changes
  useEffect(() => {
    if (deviceGroups.length > 0 && (!selectedDeviceId || !deviceGroups.some((d) => d.deviceName === selectedDeviceId))) {
      setSelectedDeviceId(deviceGroups[0].deviceName);
    }
  }, [deviceGroups, selectedDeviceId]);

  useEffect(() => {
    if (userGroups.length > 0 && (!selectedUsername || !userGroups.some((u) => u.username === selectedUsername))) {
      setSelectedUsername(userGroups[0].username);
    }
  }, [userGroups, selectedUsername]);

  // Currently selected device object
  const activeDeviceGroup = useMemo(() => {
    if (!selectedDeviceId) return deviceGroups[0] || null;
    return deviceGroups.find((d) => d.deviceName === selectedDeviceId) || deviceGroups[0] || null;
  }, [deviceGroups, selectedDeviceId]);

  // Currently selected user object
  const activeUserGroup = useMemo(() => {
    if (!selectedUsername) return userGroups[0] || null;
    return userGroups.find((u) => u.username === selectedUsername) || userGroups[0] || null;
  }, [userGroups, selectedUsername]);

  // Filtered commands inside the Watch Log modal
  const filteredWatchCommands = useMemo(() => {
    if (!activeWatchSession) return [];
    if (!watchSearchQuery.trim()) return activeWatchSession.commands;
    const q = watchSearchQuery.toLowerCase();
    return activeWatchSession.commands.filter(
      (c) =>
        c.command.toLowerCase().includes(q) ||
        (c.notes && c.notes.toLowerCase().includes(q)) ||
        (c.outputSummary && c.outputSummary.toLowerCase().includes(q)) ||
        c.riskLevel.toLowerCase().includes(q) ||
        c.status.toLowerCase().includes(q)
    );
  }, [activeWatchSession, watchSearchQuery]);

  // Badges
  const getSeverityBadge = (severity: AuditLogSeverity) => {
    switch (severity) {
      case 'critical':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
            <AlertCircle className="w-3 h-3" />
            {isEn ? 'CRITICAL' : 'بحرانی'}
          </span>
        );
      case 'warning':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
            <AlertTriangle className="w-3 h-3" />
            {isEn ? 'WARNING' : 'هشدار'}
          </span>
        );
      case 'notice':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30">
            <Shield className="w-3 h-3" />
            {isEn ? 'NOTICE' : 'توجه'}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/30">
            {isEn ? 'INFO' : 'اطلاع'}
          </span>
        );
    }
  };

  const getRiskBadge = (risk: CommandRiskLevel) => {
    switch (risk) {
      case 'critical':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
            <AlertCircle className="w-3 h-3" />
            {isEn ? 'CRITICAL' : 'بحرانی'}
          </span>
        );
      case 'high':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30">
            <AlertTriangle className="w-3 h-3" />
            {isEn ? 'HIGH RISK' : 'ریسک بالا'}
          </span>
        );
      case 'medium':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
            {isEn ? 'CONFIG WRITE' : 'تغییر کانفیگ'}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
            {isEn ? 'READ-ONLY' : 'خواندن / پایش'}
          </span>
        );
    }
  };

  const getVendorBadge = (vendor: string) => {
    switch (vendor.toLowerCase()) {
      case 'mikrotik':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
            MikroTik
          </span>
        );
      case 'linux':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
            Linux
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30">
            Cisco
          </span>
        );
    }
  };

  const getActionPill = (action: string) => {
    const up = action.toUpperCase();
    if (up.includes('DELETE') || up.includes('DENIED') || up.includes('FAILED') || up.includes('BLOCKED') || up.includes('DISCONNECT') || up.includes('TERMINATE') || up.includes('POWER_SHUTDOWN')) {
      return (
        <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-rose-500/20 text-rose-500 border border-rose-500/40">
          {action}
        </span>
      );
    }
    if (up.includes('CREATED') || up.includes('ADDED') || up.includes('INSTALL') || up.includes('MAP')) {
      return (
        <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-emerald-500/20 text-emerald-500 border border-emerald-500/40">
          {action}
        </span>
      );
    }
    if (up.startsWith('HELPDESK_')) {
      return (
        <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-sky-500/15 text-sky-400 border border-sky-500/35">
          {action}
        </span>
      );
    }
    if (up.includes('BACKUP')) {
      return (
        <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-purple-500/20 text-purple-400 border border-purple-500/40">
          {action}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded font-mono text-[10px] font-medium bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
        {action}
      </span>
    );
  };

  // Open Watch Log helper
  const handleOpenWatchLog = (
    deviceName: string,
    deviceId: string,
    deviceIp: string,
    deviceVendor: string,
    deviceModel: string | undefined,
    deviceLocation: string | undefined,
    user: {
      username: string;
      role: string;
      ipAddress?: string;
      activityDates: string[];
      commands: DeviceCommandLogEntry[];
    }
  ) => {
    setActiveWatchSession({
      targetDeviceName: deviceName,
      targetDeviceId: deviceId,
      targetDeviceIp: deviceIp,
      targetDeviceVendor: deviceVendor,
      targetDeviceModel: deviceModel,
      targetDeviceLocation: deviceLocation,
      operatorUsername: user.username,
      operatorRole: user.role,
      operatorIp: user.ipAddress,
      activityDates: user.activityDates,
      commands: user.commands,
    });
    setWatchSearchQuery('');
  };

  const renderPagination = (
    currentPage: number,
    totalPages: number,
    pageSize: number,
    totalItems: number,
    onPageChange: (p: number) => void,
    onPageSizeChange: (s: number) => void
  ) => {
    if (totalItems === 0) return null;
    const startItem = Math.min((currentPage - 1) * pageSize + 1, totalItems);
    const endItem = Math.min(currentPage * pageSize, totalItems);

    return (
      <div className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t text-xs ${
        isLightMode
          ? 'bg-slate-50 border-slate-200 text-slate-600'
          : 'bg-black/25 border-white/10 text-slate-400'
      }`}>
        <div className="flex items-center gap-3">
          <span>
            {isEn
              ? `Showing ${startItem}–${endItem} of ${totalItems} records`
              : `نمایش ${startItem} تا ${endItem} از مجموع ${totalItems} رکورد`}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] opacity-75">{isEn ? 'Per page:' : 'تعداد در صفحه:'}</span>
            <select
              value={pageSize}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
                onPageChange(1);
              }}
              className={`py-1 px-2 rounded-lg border text-xs focus:outline-none cursor-pointer ${
                isLightMode
                  ? 'bg-white border-slate-300 text-slate-800'
                  : 'bg-slate-900 border-white/10 text-white'
              }`}
            >
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => onPageChange(1)}
            disabled={currentPage <= 1}
            className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
              isLightMode
                ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
            }`}
            title={isEn ? 'First page' : 'صفحه نخست'}
          >
            «
          </button>
          <button
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
              isLightMode
                ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
            }`}
            title={isEn ? 'Previous page' : 'صفحه قبل'}
          >
            ‹
          </button>

          <span className={`px-3 py-1 rounded-lg font-mono font-bold text-xs ${
            isLightMode
              ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
              : 'bg-indigo-600/20 text-indigo-400 border border-indigo-500/30'
          }`}>
            {currentPage} / {totalPages}
          </span>

          <button
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
            className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
              isLightMode
                ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
            }`}
            title={isEn ? 'Next page' : 'صفحه بعد'}
          >
            ›
          </button>
          <button
            onClick={() => onPageChange(totalPages)}
            disabled={currentPage >= totalPages}
            className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
              isLightMode
                ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
            }`}
            title={isEn ? 'Last page' : 'صفحه آخر'}
          >
            »
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="p-3 sm:p-5 md:p-6 space-y-6 max-w-[1600px] mx-auto font-sans animate-fadeIn">
      {/* Dynamic Header Banner - Theme Harmonized with spatial-glass */}
      <div className="flex flex-col gap-4 p-5 rounded-2xl audit-glass-panel shadow-xl backdrop-blur-xl">
        {/* Top: Title, SIEM Badge and Subtitle */}
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="p-3 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 text-white shadow-lg shadow-indigo-500/30 border border-white/20 shrink-0">
            <ScrollText className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg md:text-xl font-bold text-white tracking-tight flex items-center gap-2 font-mono">
                <span>{isEn ? 'Audit & Command Logs' : 'مرکز ممیزی، لاگ‌ها و وقایع شبکه'}</span>
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                <span>SIEM Active</span>
              </span>

              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 flex items-center gap-1.5" title={isEn ? 'Authoritative persistent PostgreSQL storage' : 'ذخیره‌سازی دائمی و مستقیم در PostgreSQL'}>
                <Database className="w-3.5 h-3.5 text-indigo-400" />
                <span>{isEn ? 'PostgreSQL Live' : 'دیتابیس زنده'}</span>
                {storageStats?.totalSizeFormatted && (
                  <span className="px-1.5 py-0.2 rounded bg-indigo-500/30 text-white text-[10px] font-mono">
                    {storageStats.totalSizeFormatted}
                  </span>
                )}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-4xl leading-relaxed">
              {isEn
                ? 'Dual-stream operational audit trail: administrative lifecycle events, user actions, and device command execution with Watch Log inspection.'
                : 'ردیابی و ممیزی جامع وقایع پرتال، تغییرات تجهیزات و موجودی، و تفکیک فرامین اجرایی بر اساس دیوایس و اپراتور با قابلیت واچ لاگ.'}
            </p>
          </div>
        </div>

        {/* Bottom Line: Global Toolbar Buttons */}
        <div className="pt-3 border-t border-white/10 flex items-center justify-start sm:justify-end gap-2 flex-wrap">
          <button
            onClick={() => {
              if (activeSection !== 'reports') {
                setActiveSection('reports');
                loadReportsList();
              } else {
                setSelectedReportForEdit(null);
                setModalInitialMode('config');
                setIsEmailReportModalOpen(true);
              }
            }}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600/30 via-indigo-500/25 to-cyan-500/25 hover:from-indigo-600/50 hover:to-cyan-500/50 active:scale-95 text-indigo-200 hover:text-white border border-indigo-400/40 text-xs font-semibold flex items-center gap-1.5 transition shadow-sm cursor-pointer"
            title={isEn ? 'Manage email reports & schedules' : 'مدیریت و ایجاد گزارشات زمان‌بندی ایمیل'}
          >
            <Mail className="w-3.5 h-3.5 text-indigo-400" />
            <span>{isEn ? 'Email Reports' : 'گزارش‌گیری ایمیل'}</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-indigo-500/30 text-indigo-200 border border-indigo-400/30">
              {reportsList.length}
            </span>
          </button>

          {onNavigateToRetentionSettings && (
            <button
              onClick={onNavigateToRetentionSettings}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-600/30 via-sky-500/25 to-indigo-500/25 hover:from-sky-600/50 hover:to-indigo-500/50 active:scale-95 text-sky-200 hover:text-white border border-sky-400/40 text-xs font-semibold flex items-center gap-1.5 transition shadow-sm cursor-pointer"
              title={isEn ? 'Configure database log retention & purge policies' : 'تنظیمات نگهداری و پاکسازی خودکار دیتابیس'}
            >
              <Database className="w-3.5 h-3.5 text-sky-400" />
              <span>{isEn ? 'Retention Policies' : 'نگهداری لاگ‌ها'}</span>
            </button>
          )}

          <button
            onClick={refreshData}
            disabled={isRefreshing}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-white border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition shadow-sm cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-cyan-400' : 'text-slate-300'}`} />
            <span>{isEn ? 'Refresh' : 'بروزرسانی'}</span>
          </button>

          <button
            onClick={() => {
              if (activeSection === 'portal') exportPortalLogsAsCsv();
              else if (activeSection === 'server_commands') exportServerCommandLogsAsCsv();
              else if (activeSection === 'logins') exportLoginReportsAsCsv(loginReports?.events || []);
              else if (activeSection === 'blocked') exportAuthBlocklistAsCsv(blocklistEntries);
              else exportCommandLogsAsCsv();
            }}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-white border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition shadow-sm cursor-pointer"
            title={isEn ? 'Export active view to CSV' : 'استخراج به فایل CSV'}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            <span>{isEn ? 'Export CSV' : 'خروجی CSV'}</span>
          </button>

          <button
            onClick={() => exportAllLogsAsJson(loginReports?.events || [])}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-white border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition shadow-sm cursor-pointer"
            title={isEn ? 'Export all logs as JSON for SIEM integration' : 'خروجی کامل به فرمت JSON برای ممیزی و SIEM'}
          >
            <FileJson className="w-3.5 h-3.5 text-cyan-400" />
            <span>{isEn ? 'SIEM JSON' : 'خروجی JSON'}</span>
          </button>

          {activeSection !== 'logins' && activeSection !== 'blocked' && activeSection !== 'reports' && (
            <button
              onClick={() => setIsConfirmPurgeOpen(true)}
              className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 active:scale-95 text-rose-400 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              title={isEn ? 'Purge logs' : 'پاکسازی لاگ‌ها'}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isEn ? 'Clear' : 'پاکسازی'}</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards Row - Theme-Harmonized */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Portal Events */}
        <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              {isEn ? 'Portal Audit Events' : 'وقایع پرتال و سیستم'}
            </span>
            <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/20">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-white font-mono">{stats.totalPortal}</span>
            <span className="text-[11px] text-slate-400 font-medium">{isEn ? 'events' : 'رویداد'}</span>
          </div>
        </div>

        {/* Devices Operated */}
        <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              {isEn ? 'Devices with Activity' : 'دیوایس‌های دارای دستور'}
            </span>
            <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/20">
              <Server className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-cyan-400 font-mono">{stats.uniqueDevicesCount}</span>
            <span className="text-[11px] text-slate-400 font-medium">
              {isEn ? `from ${commandLogs.length} cmds` : `از ${commandLogs.length} دستور`}
            </span>
          </div>
        </div>

        {/* Active Operators */}
        <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              {isEn ? 'Active Operators' : 'اپراتورهای مجری دستور'}
            </span>
            <div className="p-2 rounded-xl bg-purple-500/15 text-purple-400 border border-purple-500/20">
              <User className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-purple-400 font-mono">{stats.uniqueUsersCount}</span>
            <span className="text-[11px] text-slate-400 font-medium">{isEn ? 'active users' : 'کاربر فعال'}</span>
          </div>
        </div>

        {/* Blocked / Security Violations */}
        <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg relative overflow-hidden flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300">
              {isEn ? 'RBAC Violations / Blocked' : 'فرامین مسدودشده امنیتی'}
            </span>
            <div className="p-2 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/20">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-rose-400 font-mono">{stats.blockedCount}</span>
            <span className="text-[11px] text-rose-400/80 font-medium">{isEn ? 'denied' : 'مسدود امنیتی'}</span>
          </div>
        </div>
      </div>

      {/* Main Section Navigation Switcher (Two Core Streams) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-1.5 audit-glass-panel rounded-2xl border border-white/10">
        <div className="flex items-center gap-2 flex-wrap flex-1">
          {canViewGeneralAuditLogs && (
            <>
          {/* Section 2 (Commands & Device Logs - Priority) */}
          <button
            onClick={() => {
              setActiveSection('commands');
              setSelectedCategory('all');
            }}
            className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeSection === 'commands'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25 border border-indigo-400/40'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Terminal className="w-4 h-4" />
            <span>{isEn ? 'Device Command & Execution Logs' : 'لاگ‌های فرامین و عملیات تجهیزات شبکه'}</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-black/20 text-white border border-white/10">
              {commandLogs.length}
            </span>
          </button>

          {/* Section 4: Server Command & Fleet Activity Logs (Phase 5) */}
          <button
            onClick={() => {
              setActiveSection('server_commands');
              setSelectedCategory('all');
            }}
            className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeSection === 'server_commands'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25 border border-indigo-400/40'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Server className="w-4 h-4 text-amber-400" />
            <span>{isEn ? 'Server Fleet Command & Activity Logs' : 'دستورات و وقایع سرورها'}</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-black/20 text-white border border-white/10">
              {serverLogs.length}
            </span>
          </button>

          {/* Section 1: Portal & System Audit */}
          <button
            onClick={() => {
              setActiveSection('portal');
              setSelectedCategory('all');
            }}
            className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeSection === 'portal'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25 border border-indigo-400/40'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>{isEn ? 'Portal & Administrative Events' : 'لاگ‌های ثبتی پورتال و سیستم'}</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-black/20 text-white border border-white/10">
              {portalLogs.length}
            </span>
          </button>

          {/* Section 5: User Login & Session Reports */}
          <button
            onClick={() => {
              setActiveSection('logins');
              setSelectedCategory('all');
              if (!loginReports) loadLoginReports();
            }}
            className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeSection === 'logins'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25 border border-indigo-400/40'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <LogIn className="w-4 h-4 text-emerald-400" />
            <span>{isEn ? 'User Login Reports' : 'گزارش‌های ورود کاربران'}</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-black/20 text-white border border-white/10">
              {loginReports?.summary?.successfulLogins ?? 0}
            </span>
          </button>

          {/* Section 6: Blocked Users & IPs Management */}
          <button
            onClick={() => {
              setActiveSection('blocked');
              setSelectedCategory('all');
              loadBlocklist();
            }}
            className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeSection === 'blocked'
                ? 'bg-rose-600 text-white shadow-lg shadow-rose-500/25 border border-rose-400/40'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Ban className={`w-4 h-4 ${activeSection === 'blocked' ? 'text-white' : 'text-rose-400'}`} />
            <span>{isEn ? 'Blocked Users & IPs' : 'کاربران و IPهای مسدودشده'}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-mono border ${
                (blocklistSummary?.activeTotal ?? 0) > 0
                  ? 'bg-rose-500/30 text-white border-rose-300/40'
                  : 'bg-black/20 text-white border-white/10'
              }`}
            >
              {blocklistSummary?.activeTotal ?? blocklistEntries.filter((e) => e.isActive).length}
            </span>
          </button>

          {/* Section 3: Email Reports & Multi-Schedules */}
          <button
            onClick={() => {
              setActiveSection('reports');
              loadReportsList();
            }}
            className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeSection === 'reports'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/25 border border-indigo-400/40'
                : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Mail className="w-4 h-4 text-cyan-300" />
            <span>{isEn ? 'Email Reports' : 'گزارش‌های ایمیل'}</span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono bg-black/20 text-white border border-white/10">
              {reportsList.length}
            </span>
          </button>
            </>
          )}

          {/* Session Recordings Archive (SSH / RDP / VNC) */}
          {canViewRecordingsTab && (
            <button
              onClick={() => setActiveSection('recordings')}
              className={`flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs md:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeSection === 'recordings'
                  ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-500/25 border border-cyan-400/40'
                  : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <Video className={`w-4 h-4 ${activeSection === 'recordings' ? 'text-white' : 'text-cyan-400'}`} />
              <span>{isEn ? 'Session Recordings' : 'ضبط جلسات ریموت'}</span>
            </button>
          )}
        </div>

        {/* Timeframe Presets */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 self-stretch sm:self-auto text-xs px-2 py-1 bg-black/20 rounded-xl border border-white/5 max-w-full">
          <span className="text-slate-400 text-[11px] hidden md:inline px-1 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>{isEn ? 'Timeframe:' : 'بازه:'}</span>
          </span>
          {(['all', '1h', '24h', '7d'] as const).map((period) => (
            <button
              key={period}
              onClick={() => setSelectedTimeframe(period)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                selectedTimeframe === period
                  ? 'bg-indigo-600 text-white font-bold shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
              }`}
            >
              {period === 'all'
                ? (isEn ? 'All' : 'کل')
                : period === '1h'
                ? (isEn ? '1h' : '۱ ساعت')
                : period === '24h'
                ? (isEn ? '24h' : '۲۴ ساعت')
                : (isEn ? '7d' : '۷ روز')}
            </button>
          ))}
        </div>
      </div>

      {!canViewGeneralAuditLogs && !canViewRecordingsTab && (
        <div className="p-8 rounded-2xl audit-glass-panel border border-rose-500/30 text-center space-y-2">
          <ShieldAlert className="w-8 h-8 text-rose-400 mx-auto" />
          <p className="text-sm font-bold text-rose-400">
            {isEn
              ? 'Access Denied (RBAC): Your Access Policy does not permit viewing Audit Logs or Session Recordings.'
              : 'عدم دسترسی (RBAC): پالیسی دسترسی شما مجوز مشاهده لاگ‌های ممیزی یا آرشیو ضبط جلسات را ندارد.'}
          </p>
        </div>
      )}

      {/* SECTION 2: DEVICE COMMANDS - With Categorization by Device or User */}
      {canViewGeneralAuditLogs && activeSection === 'commands' && (
        <div className="space-y-4">
          {/* Sub-toolbar: Grouping Mode Switcher & Filter Toolbar */}
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between p-3.5 rounded-2xl audit-glass-panel border border-white/10">
            {/* Grouping mode buttons */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-black/25 rounded-xl border border-white/5 max-w-full">
              <button
                onClick={() => setCommandGroupMode('device')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  commandGroupMode === 'device'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                <span>{isEn ? 'Group by Device' : 'دسته‌بندی بر اساس دیوایس'}</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/30 text-white">
                  {deviceGroups.length}
                </span>
              </button>

              <button
                onClick={() => setCommandGroupMode('user')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  commandGroupMode === 'user'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>{isEn ? 'Group by User' : 'دسته‌بندی بر اساس کاربر'}</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/30 text-white">
                  {userGroups.length}
                </span>
              </button>

              <button
                onClick={() => setCommandGroupMode('timeline')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                  commandGroupMode === 'timeline'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{isEn ? 'All Commands Timeline' : 'لیست جامع زمانی'}</span>
              </button>
            </div>

            {/* Search and Filters */}
            <div className="flex flex-wrap items-center gap-2 flex-1 w-full max-w-full xl:max-w-xl min-w-0">
              <div className="relative w-full sm:flex-1 min-w-0 sm:min-w-[160px]">
                <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 text-slate-400 ltr:left-3 rtl:right-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    commandGroupMode === 'device'
                      ? (isEn ? 'Search devices, IP, commands, user...' : 'جستجوی نام دیوایس، IP، کاربر، مکان، یا دستور...')
                      : commandGroupMode === 'user'
                      ? (isEn ? 'Search operator username, role, command...' : 'جستجوی نام کاربر، نقش، آی‌پی، یا دستور...')
                      : (isEn ? 'Search executed command text, device, user...' : 'جستجو در متن دستور، دیوایس، کاربر...')
                  }
                  className="w-full text-xs py-2 rounded-xl bg-black/20 hover:bg-black/30 focus:bg-black/30 border border-white/10 text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ltr:pl-9 ltr:pr-8 rtl:pr-9 rtl:pl-8"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute top-1/2 -translate-y-1/2 text-slate-400 hover:text-white ltr:right-2.5 rtl:left-2.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* User filter */}
              <select
                value={selectedUser}
                onChange={(e) => setSelectedUser(e.target.value)}
                className="text-xs py-2 px-2.5 rounded-xl bg-black/20 border border-white/10 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 max-w-full min-w-0 flex-1 sm:flex-initial"
              >
                <option value="all" className="bg-slate-900 text-white">{isEn ? 'All Users' : 'همه کاربران'}</option>
                {uniqueUsers.map((u) => (
                  <option key={u} value={u} className="bg-slate-900 text-white">{u}</option>
                ))}
              </select>

              {/* Vendor filter */}
              <select
                value={selectedVendor}
                onChange={(e) => setSelectedVendor(e.target.value)}
                className="text-xs py-2 px-2.5 rounded-xl bg-black/20 border border-white/10 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 max-w-full min-w-0 flex-1 sm:flex-initial"
              >
                <option value="all" className="bg-slate-900 text-white">{isEn ? 'All Vendors' : 'همه سازندگان'}</option>
                <option value="cisco" className="bg-slate-900 text-white">Cisco</option>
                <option value="mikrotik" className="bg-slate-900 text-white">MikroTik</option>
                <option value="linux" className="bg-slate-900 text-white">Linux</option>
              </select>
            </div>
          </div>

          {/* VIEW MODE 1: GROUP BY DEVICE (Requested primary view) */}
          {commandGroupMode === 'device' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left Column (5 cols): List of Devices with Activity */}
              <div className="lg:col-span-5 audit-glass-panel rounded-2xl border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-cyan-400" />
                    <h3 className="text-xs md:text-sm font-bold text-white">
                      {isEn ? 'Devices with Activity' : 'دیوایس‌های دارای سابقه عملیات'}
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-slate-300">
                    {deviceGroups.length} {isEn ? 'devices' : 'تجهیز'}
                  </span>
                </div>

                {/* Device Cards List */}
                <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1 custom-scrollbar">
                  {deviceGroups.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 space-y-2">
                      <Server className="w-8 h-8 mx-auto opacity-40 text-slate-400" />
                      <p className="text-xs">{isEn ? 'No devices found matching filters' : 'هیچ دیوایسی با این شرایط یافت نشد'}</p>
                    </div>
                  ) : (
                    deviceGroups.map((dev) => {
                      const isSelected = selectedDeviceId === dev.deviceName;
                      return (
                        <div
                          key={dev.deviceName}
                          onClick={() => setSelectedDeviceId(dev.deviceName)}
                          className={`p-3.5 rounded-xl border transition-all duration-200 cursor-pointer audit-card-item relative ${
                            isSelected
                              ? 'active ring-1 ring-indigo-500/50 shadow-lg'
                              : 'border-white/10 hover:border-white/20 bg-white/[0.02]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <div
                                className={`p-2 rounded-lg border ${
                                  isSelected
                                    ? 'bg-indigo-600 text-white border-indigo-400/40'
                                    : 'bg-white/5 text-slate-300 border-white/10'
                                }`}
                              >
                                <Server className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-sm text-white font-mono">
                                    {dev.deviceName}
                                  </span>
                                  {getVendorBadge(dev.deviceVendor)}
                                </div>
                                <span className="font-mono text-[11px] text-slate-300 block">
                                  {dev.deviceIp} {dev.deviceModel ? `• ${dev.deviceModel}` : ''}
                                </span>
                              </div>
                            </div>

                            {/* Badge count of commands */}
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                              {dev.totalCommands} {isEn ? 'cmds' : 'دستور'}
                            </span>
                          </div>

                          {/* Location & Meta info */}
                          {dev.deviceLocation && (
                            <div className="mt-2.5 pt-2 border-t border-white/5 flex items-center gap-1.5 text-[11px] text-slate-400">
                              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{dev.deviceLocation}</span>
                            </div>
                          )}

                          {/* Summary of operators and dates */}
                          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                            <span className="flex items-center gap-1">
                              <User className="w-3 h-3 text-slate-400" />
                              <span>{dev.users.length} {isEn ? 'operators' : 'کاربر مجری'}</span>
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                              {formatDateTime(dev.lastActive)}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Column (7 cols): Selected Device Details & Users List */}
              <div className="lg:col-span-7 audit-glass-panel rounded-2xl border border-white/10 p-5 space-y-4">
                {activeDeviceGroup ? (
                  <>
                    {/* Device Header Banner */}
                    <div className="p-4 rounded-xl bg-black/25 border border-white/10 space-y-3">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div>
                          <div className="flex items-center gap-2.5">
                            <h2 className="text-base font-bold text-white font-mono">
                              {activeDeviceGroup.deviceName}
                            </h2>
                            {getVendorBadge(activeDeviceGroup.deviceVendor)}
                            <span className="font-mono text-xs text-cyan-400 font-bold">
                              {activeDeviceGroup.deviceIp}
                            </span>
                          </div>
                          {activeDeviceGroup.deviceModel && (
                            <p className="text-xs text-slate-300 mt-0.5">
                              {activeDeviceGroup.deviceModel}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="text-left rtl:text-right">
                            <span className="text-[10px] text-slate-400 block">{isEn ? 'Total Commands' : 'مجموع فرامین'}</span>
                            <span className="font-mono font-bold text-white text-sm">{activeDeviceGroup.totalCommands}</span>
                          </div>
                          <div className="h-6 w-px bg-white/10 mx-1"></div>
                          <div className="text-left rtl:text-right">
                            <span className="text-[10px] text-slate-400 block">{isEn ? 'Distinct Users' : 'کاربران مجزا'}</span>
                            <span className="font-mono font-bold text-white text-sm">{activeDeviceGroup.users.length}</span>
                          </div>
                        </div>
                      </div>

                      {activeDeviceGroup.deviceLocation && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-300 bg-white/5 px-3 py-1.5 rounded-lg border border-white/5">
                          <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                          <span>{activeDeviceGroup.deviceLocation}</span>
                        </div>
                      )}
                    </div>

                    {/* Section Title */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-indigo-400" />
                        <h3 className="text-sm font-bold text-white">
                          {isEn ? 'Operators who executed commands on this device:' : 'کاربرانی که روی این دیوایس دستور اجرا کرده‌اند:'}
                        </h3>
                      </div>
                      <span className="text-xs font-mono text-slate-400">
                        {activeDeviceGroup.users.length} {isEn ? 'records' : 'کاربر'}
                      </span>
                    </div>

                    {/* Users list with prominent WATCH LOG button */}
                    <div className="space-y-3">
                      {activeDeviceGroup.users.map((userItem) => {
                        return (
                          <div
                            key={userItem.username}
                            className="p-4 rounded-xl border border-white/10 hover:border-indigo-500/40 bg-white/[0.03] transition-all space-y-3 audit-card-item shadow-sm"
                          >
                            <div className="flex items-start justify-between gap-3 flex-wrap">
                              {/* User identity */}
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600/30 to-purple-600/30 border border-indigo-500/30 flex items-center justify-center text-white font-bold text-sm shrink-0">
                                  {userItem.username.slice(0, 2).toUpperCase()}
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-white text-sm font-mono">
                                      {userItem.username}
                                    </span>
                                    {userItem.hasCritical && (
                                      <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                                        {isEn ? 'CRITICAL OPS' : 'عملیات بحرانی'}
                                      </span>
                                    )}
                                    {userItem.hasDenied && (
                                      <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                        {isEn ? 'BLOCKED OPS' : 'تلاش مسدودشده'}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-xs text-slate-400 block">
                                    {userItem.role} {userItem.ipAddress ? `• IP: ${userItem.ipAddress}` : ''}
                                  </span>
                                </div>
                              </div>

                              {/* Prominent WATCH LOG button */}
                              <button
                                onClick={() =>
                                  handleOpenWatchLog(
                                    activeDeviceGroup.deviceName,
                                    activeDeviceGroup.deviceId,
                                    activeDeviceGroup.deviceIp,
                                    activeDeviceGroup.deviceVendor,
                                    activeDeviceGroup.deviceModel,
                                    activeDeviceGroup.deviceLocation,
                                    userItem
                                  )
                                }
                                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white text-xs font-bold flex items-center gap-2 transition shadow-lg shadow-indigo-500/25 border border-indigo-400/40 cursor-pointer"
                                title={isEn ? 'Watch all commands executed by this user' : 'مشاهده لاگ تمام کامندهای اجرا شده'}
                              >
                                <Eye className="w-4 h-4" />
                                <span>{isEn ? 'Watch Log' : 'واچ لاگ'}</span>
                                <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180 text-white/70" />
                              </button>
                            </div>

                            {/* Activity dates & command overview */}
                            <div className="p-3 rounded-lg bg-black/20 border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 text-slate-300">
                                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>
                                  {isEn ? 'Active Timestamps:' : 'تاریخ‌ها و زمان‌های فعالیت:'}{' '}
                                  <span className="font-mono text-white text-[11px]">
                                    {userItem.activityDates.slice(0, 3).join(' ، ')}
                                    {userItem.activityDates.length > 3 ? ` و ${userItem.activityDates.length - 3} مورد دیگر` : ''}
                                  </span>
                                </span>
                              </div>

                              <div className="flex items-center gap-2 self-start sm:self-auto font-mono text-[11px] text-cyan-400">
                                <Code2 className="w-3.5 h-3.5" />
                                <span>
                                  {userItem.commandsCount} {isEn ? 'commands recorded' : 'دستور ثبت‌شده'}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="py-16 text-center text-slate-400">
                    <Server className="w-10 h-10 mx-auto opacity-30 mb-2" />
                    <p className="text-sm">{isEn ? 'Select a device from the left list' : 'لطفاً یک دیوایس را از لیست سمت چپ انتخاب نمایید'}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIEW MODE 2: GROUP BY USER */}
          {commandGroupMode === 'user' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left Column (5 cols): List of Users */}
              <div className="lg:col-span-5 audit-glass-panel rounded-2xl border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-purple-400" />
                    <h3 className="text-xs md:text-sm font-bold text-white">
                      {isEn ? 'Operators Active on Hardware' : 'کاربران مجری فرامین بر روی تجهیزات'}
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-slate-300">
                    {userGroups.length} {isEn ? 'operators' : 'اپراتور'}
                  </span>
                </div>

                <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1 custom-scrollbar">
                  {userGroups.map((u) => {
                    const isSelected = selectedUsername === u.username;
                    return (
                      <div
                        key={u.username}
                        onClick={() => setSelectedUsername(u.username)}
                        className={`p-3.5 rounded-xl border transition-all duration-200 cursor-pointer audit-card-item ${
                          isSelected
                            ? 'active ring-1 ring-indigo-500/50 shadow-lg'
                            : 'border-white/10 hover:border-white/20 bg-white/[0.02]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs border ${
                                isSelected
                                  ? 'bg-indigo-600 text-white border-indigo-400/40'
                                  : 'bg-white/5 text-slate-300 border-white/10'
                              }`}
                            >
                              {u.username.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <span className="font-bold text-sm text-white font-mono block">
                                {u.username}
                              </span>
                              <span className="text-[11px] text-slate-300 block truncate max-w-[170px]">
                                {u.role}
                              </span>
                            </div>
                          </div>

                          <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-purple-500/15 text-purple-400 border border-purple-500/30">
                            {u.totalCommands} {isEn ? 'cmds' : 'دستور'}
                          </span>
                        </div>

                        <div className="mt-2.5 pt-2 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-400">
                          <span className="flex items-center gap-1">
                            <Server className="w-3 h-3 text-slate-400" />
                            <span>{u.devices.length} {isEn ? 'devices managed' : 'تجهیز مختلف'}</span>
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {formatDateTime(u.lastActive)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column (7 cols): Selected User's Devices */}
              <div className="lg:col-span-7 audit-glass-panel rounded-2xl border border-white/10 p-5 space-y-4">
                {activeUserGroup ? (
                  <>
                    <div className="p-4 rounded-xl bg-black/25 border border-white/10 flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-cyan-500 flex items-center justify-center text-white font-bold text-base shadow-md">
                          {activeUserGroup.username.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-white font-mono">
                            {activeUserGroup.username}
                          </h2>
                          <span className="text-xs text-slate-300 block">
                            {activeUserGroup.role} {activeUserGroup.ipAddress ? `• IP: ${activeUserGroup.ipAddress}` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="text-left rtl:text-right">
                          <span className="text-[10px] text-slate-400 block">{isEn ? 'Devices Operated' : 'دیوایس‌های مدیریت‌شده'}</span>
                          <span className="font-mono font-bold text-white text-sm">{activeUserGroup.devices.length}</span>
                        </div>
                        <div className="h-6 w-px bg-white/10 mx-1"></div>
                        <div className="text-left rtl:text-right">
                          <span className="text-[10px] text-slate-400 block">{isEn ? 'Total Commands' : 'مجموع دستورات'}</span>
                          <span className="font-mono font-bold text-white text-sm">{activeUserGroup.totalCommands}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <Server className="w-4 h-4 text-cyan-400" />
                        <h3 className="text-sm font-bold text-white">
                          {isEn ? 'Devices operated by this user:' : 'تجهیزاتی که این کاربر روی آن‌ها عملیات انجام داده:'}
                        </h3>
                      </div>
                      <span className="text-xs font-mono text-slate-400">
                        {activeUserGroup.devices.length} {isEn ? 'devices' : 'تجهیز'}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {activeUserGroup.devices.map((devItem) => {
                        return (
                          <div
                            key={devItem.deviceName}
                            className="p-4 rounded-xl border border-white/10 hover:border-indigo-500/40 bg-white/[0.03] transition-all space-y-3 audit-card-item shadow-sm"
                          >
                            <div className="flex items-start justify-between gap-3 flex-wrap">
                              <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-cyan-400">
                                  <Server className="w-5 h-5" />
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-white text-sm font-mono">
                                      {devItem.deviceName}
                                    </span>
                                    {getVendorBadge(devItem.deviceVendor)}
                                    <span className="font-mono text-xs text-slate-400">
                                      {devItem.deviceIp}
                                    </span>
                                  </div>
                                  {devItem.deviceLocation && (
                                    <span className="text-xs text-slate-400 block mt-0.5">
                                      {devItem.deviceLocation}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                onClick={() =>
                                  handleOpenWatchLog(
                                    devItem.deviceName,
                                    devItem.deviceId,
                                    devItem.deviceIp,
                                    devItem.deviceVendor,
                                    devItem.deviceModel,
                                    devItem.deviceLocation,
                                    {
                                      username: activeUserGroup.username,
                                      role: activeUserGroup.role,
                                      ipAddress: activeUserGroup.ipAddress,
                                      activityDates: devItem.activityDates,
                                      commands: devItem.commands,
                                    }
                                  )
                                }
                                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white text-xs font-bold flex items-center gap-2 transition shadow-lg shadow-indigo-500/25 border border-indigo-400/40 cursor-pointer"
                                title={isEn ? 'Watch all commands executed on this device' : 'مشاهده لاگ دستورات اجرا شده روی این دیوایس'}
                              >
                                <Eye className="w-4 h-4" />
                                <span>{isEn ? 'Watch Log' : 'واچ لاگ'}</span>
                                <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180 text-white/70" />
                              </button>
                            </div>

                            <div className="p-3 rounded-lg bg-black/20 border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 text-slate-300">
                                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>
                                  {isEn ? 'Dates:' : 'تاریخ‌ها:'}{' '}
                                  <span className="font-mono text-white text-[11px]">
                                    {devItem.activityDates.slice(0, 3).join(' ، ')}
                                  </span>
                                </span>
                              </div>

                              <span className="font-mono text-[11px] text-cyan-400">
                                {devItem.commandsCount} {isEn ? 'commands recorded' : 'دستور ثبت‌شده'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="py-16 text-center text-slate-400">
                    <User className="w-10 h-10 mx-auto opacity-30 mb-2" />
                    <p className="text-sm">{isEn ? 'Select an operator from the left list' : 'لطفاً یک کاربر را از لیست انتخاب کنید'}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIEW MODE 3: TIMELINE (FLAT TABLE VIEW) */}
          {commandGroupMode === 'timeline' && (
            <div className="audit-glass-panel rounded-2xl border border-white/10 overflow-hidden shadow-lg">
              <div className="p-4 bg-white/[0.03] border-b border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-cyan-400" />
                  <h2 className="text-xs md:text-sm font-bold text-white">
                    {isEn ? 'Command Execution Raw Audit Records' : 'دفتر فرامین ارسالی: کلیه دستورات اجرا شده در ترمینال، تمپلیت و پورت‌ها'}
                  </h2>
                </div>
                <span className="text-xs font-mono text-slate-400">
                  {filteredCommandLogs.length} {isEn ? 'commands' : 'دستور'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left rtl:text-right border-collapse text-xs audit-table">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-300 font-semibold">
                      <th className="py-3 px-3.5 w-32">{isEn ? 'Timestamp' : 'زمان'}</th>
                      <th className="py-3 px-3.5 w-40">{isEn ? 'Operator' : 'کاربر / اپراتور'}</th>
                      <th className="py-3 px-3.5 w-44">{isEn ? 'Target Device' : 'دیوایس مقصد'}</th>
                      <th className="py-3 px-3.5">{isEn ? 'Executed Command & Location' : 'دستور ارسالی (CLI Command)'}</th>
                      <th className="py-3 px-3.5 w-28 text-center">{isEn ? 'Risk' : 'ریسک'}</th>
                      <th className="py-3 px-3.5 w-24 text-center">{isEn ? 'Status' : 'وضعیت'}</th>
                      <th className="py-3 px-3.5 w-20 text-center">{isEn ? 'Inspect' : 'مشاهده'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 font-sans">
                    {filteredCommandLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-400">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <Terminal className="w-8 h-8 opacity-40 text-slate-400" />
                            <span className="text-sm">{isEn ? 'No commands found matching criteria.' : 'دستوری یافت نشد.'}</span>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      paginatedCommandLogs.map((cmd) => {
                        const isDenied = cmd.status === 'denied';
                        return (
                          <tr key={cmd.id} className="hover:bg-white/[0.03] transition">
                            <td className="py-3 px-3.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                              {formatDateTime(cmd.timestamp)}
                            </td>
                            <td className="py-3 px-3.5">
                              <span className="font-bold text-white flex items-center gap-1">
                                <User className="w-3 h-3 text-slate-400" />
                                {cmd.actor.username}
                              </span>
                              <span className="text-[10px] text-slate-400 block truncate max-w-[130px]">
                                {cmd.actor.role}
                              </span>
                            </td>
                            <td className="py-3 px-3.5">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-white font-mono">{cmd.deviceName}</span>
                                {getVendorBadge(cmd.deviceVendor)}
                              </div>
                              <span className="font-mono text-[11px] text-slate-400 block">
                                {cmd.deviceIp}
                              </span>
                            </td>
                            <td className="py-3 px-3.5">
                              <div className="relative group/cmd max-w-xl">
                                <pre className="p-2 rounded-lg bg-black/40 text-slate-100 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap leading-relaxed border border-white/10">
                                  <span className="text-emerald-400 select-none">$ </span>
                                  {cmd.command}
                                </pre>
                                <button
                                  onClick={() => handleCopy(cmd.command, cmd.id)}
                                  className="absolute top-1.5 ltr:right-1.5 rtl:left-1.5 p-1 rounded bg-black/60 hover:bg-black text-slate-300 opacity-0 group-hover/cmd:opacity-100 transition text-[10px]"
                                  title={isEn ? 'Copy command' : 'کپی دستور'}
                                >
                                  {copiedId === cmd.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-3.5 text-center">
                              {getRiskBadge(cmd.riskLevel)}
                            </td>
                            <td className="py-3 px-3.5 text-center whitespace-nowrap">
                              {cmd.status === 'success' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/15 text-emerald-400">
                                  <CheckCircle2 className="w-3 h-3" />
                                  {isEn ? 'Success' : 'موفق'}
                                </span>
                              ) : isDenied ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-500/15 text-rose-400">
                                  <ShieldAlert className="w-3 h-3" />
                                  {isEn ? 'Blocked' : 'مسدود'}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-red-500/15 text-red-400">
                                  <XCircle className="w-3 h-3" />
                                  {isEn ? 'Failed' : 'خطا'}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3.5 text-center whitespace-nowrap">
                              <button
                                onClick={() => setSelectedCommandLog(cmd)}
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition cursor-pointer"
                                title={isEn ? 'View output details' : 'مشاهده جزئیات'}
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {renderPagination(
                commandsPage,
                totalCommandPages,
                commandsPageSize,
                filteredCommandLogs.length,
                setCommandsPage,
                setCommandsPageSize
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 4: SERVER COMMAND & FLEET ACTIVITY LOGS (PHASE 5) */}
      {canViewGeneralAuditLogs && activeSection === 'server_commands' && (
        <ServerCommandLogsSection
          isLightMode={isLightMode}
          isEn={isEn}
          isRtl={isRtl}
          serverLogs={serverLogs}
          selectedTimeframe={selectedTimeframe}
          isWithinTimeframe={isWithinTimeframe}
          formatDateTime={formatDateTime}
          formatDateOnly={formatDateOnly}
          onRefresh={refreshData}
          isRefreshing={isRefreshing}
          onExportCsv={exportServerCommandLogsAsCsv}
          onClearLogs={() => setIsConfirmPurgeOpen(true)}
          onOpenEmailReport={() => {
            setSelectedReportForEdit(null);
            setModalInitialMode('config');
            setIsEmailReportModalOpen(true);
          }}
        />
      )}

      {/* SECTION 1: PORTAL & SYSTEM AUDIT LOGS TABLE */}
      {canViewGeneralAuditLogs && activeSection === 'portal' && (
        <div className="space-y-4">
          {/* Filters Bar for Portal */}
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between p-3.5 rounded-2xl audit-glass-panel border border-white/10">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 text-slate-400 ltr:left-3 rtl:right-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isEn ? 'Search by user, action, device name, IP, location...' : 'جستجو در نام کاربر، عملیات، نام دیوایس، IP، موقعیت مکانی و رک...'}
                className="w-full text-xs py-2 rounded-xl bg-black/20 hover:bg-black/30 focus:bg-black/30 border border-white/10 text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ltr:pl-9 ltr:pr-8 rtl:pr-9 rtl:pl-8"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute top-1/2 -translate-y-1/2 text-slate-400 hover:text-white ltr:right-2.5 rtl:left-2.5">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap w-full md:w-auto max-w-full">
              {/* User filter */}
              <select
                value={selectedUser}
                onChange={(e) => setSelectedUser(e.target.value)}
                className="text-xs py-2 px-2.5 rounded-xl bg-black/20 border border-white/10 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 max-w-full min-w-0 flex-1 sm:flex-initial"
              >
                <option value="all" className="bg-slate-900 text-white">{isEn ? 'All Users' : 'همه کاربران'}</option>
                {uniqueUsers.map((u) => (
                  <option key={u} value={u} className="bg-slate-900 text-white">{u}</option>
                ))}
              </select>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="text-xs py-2 px-2.5 rounded-xl bg-black/20 border border-white/10 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 max-w-full min-w-0 flex-1 sm:flex-initial"
              >
                <option value="all" className="bg-slate-900 text-white">{isEn ? 'All Categories' : 'تمام دسته‌بندی‌ها'}</option>
                <option value="helpdesk" className="bg-slate-900 text-white">{isEn ? 'HelpDesk & Endpoint Support' : 'پشتیبانی سیستم کاربران (HelpDesk)'}</option>
                <option value="device_inventory" className="bg-slate-900 text-white">{isEn ? 'Device Inventory & Locations' : 'موجودی تجهیزات و رک‌ها'}</option>
                <option value="user_management" className="bg-slate-900 text-white">{isEn ? 'User & Identity Management' : 'مدیریت کاربران و هویت'}</option>
                <option value="rbac_policy" className="bg-slate-900 text-white">{isEn ? 'Access Control & Policies' : 'سطوح دسترسی و پالیسی RBAC'}</option>
                <option value="backup_recovery" className="bg-slate-900 text-white">{isEn ? 'Backup & Disaster Recovery' : 'پشتیبان‌گیری و بازیابی'}</option>
                <option value="port_interface" className="bg-slate-900 text-white">{isEn ? 'Port & Interface Operations' : 'عملیات پورت و اینترفیس'}</option>
                <option value="ssl_certificates" className="bg-slate-900 text-white">{isEn ? 'SSL / TLS Certificates' : 'گواهینامه‌های SSL / TLS'}</option>
                <option value="licenses" className="bg-slate-900 text-white">{isEn ? 'Licenses Management' : 'مدیریت لایسنس‌ها'}</option>
                <option value="contracts" className="bg-slate-900 text-white">{isEn ? 'Contracts & SLA' : 'مدیریت قراردادها'}</option>
                <option value="system" className="bg-slate-900 text-white">{isEn ? 'System Operations' : 'عملیات سیستمی'}</option>
              </select>

              <select
                value={selectedSeverity}
                onChange={(e) => setSelectedSeverity(e.target.value)}
                className="text-xs py-2 px-2.5 rounded-xl bg-black/20 border border-white/10 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 max-w-full min-w-0 flex-1 sm:flex-initial"
              >
                <option value="all" className="bg-slate-900 text-white">{isEn ? 'All Severities' : 'همه سطوح اهمیت'}</option>
                <option value="critical" className="bg-slate-900 text-white">{isEn ? 'Critical' : 'بحرانی'}</option>
                <option value="warning" className="bg-slate-900 text-white">{isEn ? 'Warning' : 'هشدار'}</option>
                <option value="notice" className="bg-slate-900 text-white">{isEn ? 'Notice' : 'توجه'}</option>
                <option value="info" className="bg-slate-900 text-white">{isEn ? 'Info' : 'اطلاع'}</option>
              </select>
            </div>
          </div>

          {/* Portal Records Table */}
          <div className="audit-glass-panel rounded-2xl border border-white/10 overflow-hidden shadow-lg">
            <div className="p-4 bg-white/[0.03] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-400" />
                <h2 className="text-xs md:text-sm font-bold text-white">
                  {isEn ? 'Administrative & Lifecycle Audit Records' : 'دفتر وقایع پرتال: کاربران، تغییرات سطوح دسترسی و تجهیزات'}
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-400">
                {filteredPortalLogs.length} {isEn ? 'matches' : 'رویداد'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left rtl:text-right border-collapse text-xs audit-table">
                <thead>
                  <tr className="border-b border-white/10 text-slate-300 font-semibold">
                    <th className="py-3 px-3.5 w-32">{isEn ? 'Timestamp' : 'زمان ثبت'}</th>
                    <th className="py-3 px-3.5 w-44">{isEn ? 'Operator' : 'کاربر / اپراتور'}</th>
                    <th className="py-3 px-3.5 w-36">{isEn ? 'Action Code' : 'شناسه عملیات'}</th>
                    <th className="py-3 px-3.5">{isEn ? 'Target Resource & Details' : 'هدف، محل استقرار و شرح تغییرات'}</th>
                    <th className="py-3 px-3.5 w-24 text-center">{isEn ? 'Severity' : 'سطح اهمیت'}</th>
                    <th className="py-3 px-3.5 w-20 text-center">{isEn ? 'Details' : 'جزئیات'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-sans">
                  {filteredPortalLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Layers className="w-8 h-8 opacity-40 text-slate-400" />
                          <span className="text-sm">{isEn ? 'No portal audit logs found.' : 'رویدادی با این مشخصات یافت نشد.'}</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedPortalLogs.map((log) => {
                      const isCritical = log.severity === 'critical';
                      return (
                        <tr key={log.id} className="hover:bg-white/[0.03] transition">
                          <td className="py-3 px-3.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                            {formatDateTime(log.timestamp)}
                          </td>
                          <td className="py-3 px-3.5">
                            <span className="font-bold text-white flex items-center gap-1">
                              <User className="w-3 h-3 text-slate-400" />
                              {log.actor.username}
                            </span>
                            <span className="text-[10px] text-slate-400 block truncate max-w-[140px]">
                              {log.actor.role}
                            </span>
                          </td>
                          <td className="py-3 px-3.5">
                            {getActionPill(log.action)}
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-white">
                                  {isEn ? log.title_en : log.title}
                                </span>
                                {log.target.ip && (
                                  <span className="font-mono text-[11px] px-1.5 py-0.2 rounded bg-white/5 text-cyan-400 border border-white/5">
                                    {log.target.ip}
                                  </span>
                                )}
                              </div>
                              <p className="text-slate-300 text-[11px] leading-relaxed">
                                {isEn ? log.details_en : log.details}
                              </p>
                              {log.target.location && (
                                <span className="text-slate-400 flex items-center gap-1 text-[10px]">
                                  <MapPin className="w-3 h-3 text-slate-400" />
                                  <span>{log.target.location}</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3.5 text-center">
                            {getSeverityBadge(log.severity)}
                          </td>
                          <td className="py-3 px-3.5 text-center whitespace-nowrap">
                            <button
                              onClick={() => setSelectedPortalLog(log)}
                              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition cursor-pointer"
                              title={isEn ? 'View audit details' : 'مشاهده جزئیات کامل'}
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {renderPagination(
              portalPage,
              totalPortalPages,
              portalPageSize,
              filteredPortalLogs.length,
              setPortalPage,
              setPortalPageSize
            )}
          </div>
        </div>
      )}

      {/* SECTION 5: USER LOGIN & SESSION AUDIT REPORTS */}
      {canViewGeneralAuditLogs && activeSection === 'logins' && (
        <UserLoginReportsSection
          isLightMode={isLightMode}
          isEn={isEn}
          isRtl={isRtl}
          loginReports={loginReports}
          isLoading={isLoginReportsLoading}
          loadError={loginReportsError}
          selectedTimeframe={selectedTimeframe}
          isWithinTimeframe={isWithinTimeframe}
          formatDateTime={formatDateTime}
          formatDateOnly={formatDateOnly}
          onRefresh={loadLoginReports}
          onExportCsv={(eventsToExport) => exportLoginReportsAsCsv(eventsToExport)}
          activeBlocklist={blocklistEntries}
          onOpenBlockModal={(targetType, targetValue) => {
            setBlockModalState({
              isOpen: true,
              targetType,
              targetValue,
              lockTarget: Boolean(targetValue),
            });
          }}
          onNavigateToBlockedPage={() => {
            setActiveSection('blocked');
            setLastBlockBanner(null);
            loadBlocklist();
          }}
          lastBlockBanner={lastBlockBanner}
          onDismissBlockBanner={() => setLastBlockBanner(null)}
        />
      )}

      {/* SECTION 6: BLOCKED USERS & IPs MANAGEMENT */}
      {canViewGeneralAuditLogs && activeSection === 'blocked' && (
        <BlockedAccessManagementSection
          isLightMode={isLightMode}
          isEn={isEn}
          isRtl={isRtl}
          entries={blocklistEntries}
          summary={blocklistSummary}
          isLoading={isBlocklistLoading}
          loadError={blocklistError}
          formatDateTime={formatDateTime}
          onRefresh={loadBlocklist}
          onOpenAddBlockModal={(targetType = 'ip', targetValue = '') => {
            setBlockModalState({
              isOpen: true,
              targetType,
              targetValue,
              lockTarget: false,
            });
          }}
          onUnblocked={async () => {
            await Promise.all([loadBlocklist(), loadLoginReports()]);
          }}
          onExportCsv={(entriesToExport) => exportAuthBlocklistAsCsv(entriesToExport)}
          onNavigateBackToLogins={() => {
            setActiveSection('logins');
            loadLoginReports();
          }}
        />
      )}

      {/* SESSION RECORDINGS ARCHIVE */}
      {canViewRecordingsTab && activeSection === 'recordings' && (
        <SessionRecordingsSection
          isLightMode={isLightMode}
          initialServerFilter={initialServerFilter}
          approvalRequestId={initialApprovalRequestId}
          onConsumeInitialFilter={onConsumeInitialFilter}
          onNavigateToSettings={onNavigateToRecordingSettings}
        />
      )}

      {/* SECTION 3: EMAIL REPORTS & MULTI-SCHEDULE MANAGEMENT */}
      {canViewGeneralAuditLogs && activeSection === 'reports' && (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* Section Header Banner */}
          <div className="p-5 rounded-2xl audit-glass-panel border border-white/10 shadow-xl relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 shrink-0">
                <Mail className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center gap-2">
                    <span>{isEn ? 'Automated & Custom Email Reports' : 'گزارشات زمان‌بندی‌شده و سفارشی ایمیل'}</span>
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                    {reportsList.length} {isEn ? 'Configured' : 'گزارش ثبت‌شده'}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                  {isEn
                    ? 'Create, manage, and schedule multiple distinct security summaries, operational digests, and executive audit reports with persistent database storage.'
                    : 'مدیریت و پیکربندی انواع گزارشات دوره‌ای ایمیل، خلاصه‌های اجرایی و هشدارهای امنیتی با ذخیره‌سازی دائمی در دیتابیس و پشتیبان‌گیری خودکار.'}
                </p>
              </div>
            </div>

            {/* Header Right Actions */}
            <div className="flex items-center gap-2.5 flex-wrap shrink-0">
              {/* SMTP Status Indicator */}
              {smtpStatus.configured ? (
                <div
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono flex items-center gap-2 shadow-sm"
                  title={isEn ? `Host: ${smtpStatus.host}:${smtpStatus.port} | From: ${smtpStatus.from}` : `سرور: ${smtpStatus.host}:${smtpStatus.port}`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span className="font-semibold">{isEn ? 'SMTP Gateway: Online' : 'درگاه SMTP: فعال'}</span>
                </div>
              ) : (
                <div
                  className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-mono flex items-center gap-2 shadow-sm"
                  title={isEn ? 'Please configure SMTP in Settings > Email Gateway' : 'لطفاً تنظیمات SMTP را در بخش تنظیمات درگاه ایمیل کامل نمایید'}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{isEn ? 'SMTP Not Configured' : 'درگاه SMTP تنظیم نشده'}</span>
                </div>
              )}

              <button
                onClick={loadReportsList}
                disabled={isReportsLoading}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-white border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                title={isEn ? 'Reload reports from database' : 'بارگذاری مجدد گزارشات از دیتابیس'}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isReportsLoading ? 'animate-spin text-cyan-400' : 'text-slate-300'}`} />
                <span className="hidden sm:inline">{isEn ? 'Refresh' : 'بروزرسانی'}</span>
              </button>

              <button
                onClick={() => {
                  setSelectedReportForEdit(null);
                  setModalInitialReportType('voip_imagicle');
                  setModalInitialMode('config');
                  setIsEmailReportModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-500 hover:from-sky-500 hover:to-cyan-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-sky-600/25 active:scale-95 transition cursor-pointer"
                title={isEn ? 'Create a scheduled Imagicle VoIP call analytics email report' : 'ایجاد گزارش ایمیل زمان‌بندی‌شده تماس‌های ایمجیکل'}
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>{isEn ? 'New Imagicle Report' : 'گزارش ایمیل ایمجیکل'}</span>
              </button>

              <button
                onClick={() => {
                  setSelectedReportForEdit(null);
                  setModalInitialReportType('audit_fleet');
                  setModalInitialMode('config');
                  setIsEmailReportModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-indigo-600/30 active:scale-95 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isEn ? 'New Email Report' : 'ایجاد گزارش جدید'}</span>
              </button>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg relative overflow-hidden flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  {isEn ? 'Total Reports' : 'کل گزارشات'}
                </span>
                <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/20">
                  <FileText className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-black text-white font-mono">{reportsList.length}</span>
                <span className="text-[11px] text-slate-400 font-medium">{isEn ? 'configs' : 'قالب'}</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg relative overflow-hidden flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  {isEn ? 'Active Schedules' : 'زمان‌بندی‌های فعال'}
                </span>
                <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-black text-emerald-400 font-mono">
                  {reportsList.filter((r) => r.enabled).length}
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  {isEn ? 'running' : 'فعال'}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg relative overflow-hidden flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  {isEn ? 'Recipients Reached' : 'مجموع گیرندگان'}
                </span>
                <div className="p-2 rounded-xl bg-purple-500/15 text-purple-400 border border-purple-500/20">
                  <Mail className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-black text-purple-400 font-mono">
                  {Array.from(new Set(reportsList.flatMap((r) => r.recipients || []))).length}
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  {isEn ? 'emails' : 'آدرس'}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl audit-glass-panel border border-white/10 shadow-lg relative overflow-hidden flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  {isEn ? 'CLI Command Auditing' : 'پوشش فرامین CLI'}
                </span>
                <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/20">
                  <Terminal className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-black text-cyan-400 font-mono">
                  {reportsList.filter((r) => r.includeCommands).length}
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  {isEn ? 'with CLI' : 'شامل ترمینال'}
                </span>
              </div>
            </div>
          </div>

          {/* Feedback Alert */}
          {reportsFeedback && (
            <div
              className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                reportsFeedback.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : reportsFeedback.type === 'error'
                  ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                  : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
              }`}
            >
              <div className="flex items-center gap-2">
                {reportsFeedback.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                {reportsFeedback.type === 'error' && <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />}
                {reportsFeedback.type === 'info' && <AlertCircle className="w-4 h-4 text-indigo-400 shrink-0" />}
                <span>{reportsFeedback.message}</span>
              </div>
              <button
                onClick={() => setReportsFeedback(null)}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Reports Loading Indicator */}
          {isReportsLoading && reportsList.length === 0 ? (
            <div className="p-12 text-center audit-glass-panel rounded-2xl border border-white/10 space-y-3">
              <RefreshCw className="w-8 h-8 mx-auto text-indigo-400 animate-spin" />
              <p className="text-xs text-slate-300 font-medium">
                {isEn ? 'Loading configured email reports from database...' : 'در حال بارگذاری گزارشات از پایگاه داده...'}
              </p>
            </div>
          ) : reportsList.length === 0 ? (
            /* Empty State */
            <div className="p-12 text-center audit-glass-panel rounded-2xl border border-white/10 space-y-4 max-w-2xl mx-auto shadow-xl">
              <div className="w-16 h-16 rounded-3xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400 mx-auto">
                <Mail className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-white">
                  {isEn ? 'No Email Reports Configured Yet' : 'هیچ گزارش ایمیلی تاکنون تعریف نشده است'}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed max-w-lg mx-auto">
                  {isEn
                    ? 'Configure your first automated email report to receive periodic executive summaries, security audit events, and CLI commands directly in your inbox.'
                    : 'اولین گزارش خودکار ایمیل خود را برای دریافت دوره‌ای خلاصه‌های امنیتی، وقایع ممیزی و فرامین اجراشده شبکه ایجاد نمایید.'}
                </p>
              </div>
              <button
                onClick={() => {
                  setSelectedReportForEdit(null);
                  setModalInitialMode('config');
                  setIsEmailReportModalOpen(true);
                }}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-white text-xs font-bold inline-flex items-center gap-2 shadow-lg shadow-indigo-600/30 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isEn ? 'Create Your First Email Report' : 'ایجاد اولین گزارش ایمیل'}</span>
              </button>
            </div>
          ) : (
            /* Reports Cards Grid */
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {reportsList.map((report) => {
                const recipients = Array.isArray(report.recipients) ? report.recipients : [];
                const categories = Array.isArray(report.selectedCategories) ? report.selectedCategories : [];
                const isSendingThis = sendingReportId === report.id;

                // Frequency label
                let frequencyText = '';
                if (report.frequency === 'hourly') {
                  frequencyText = isEn ? 'Every Hour' : 'هر یک ساعت';
                } else if (report.frequency === 'daily') {
                  frequencyText = isEn ? `Daily at ${report.timeOfDay || '08:00'}` : `روزانه ساعت ${report.timeOfDay || '08:00'}`;
                } else if (report.frequency === 'weekly') {
                  const daysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
                  const daysFa = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'];
                  const dayIdx = report.dayOfWeek !== undefined ? Number(report.dayOfWeek) : 1;
                  const dayLabel = isEn ? daysEn[dayIdx] : daysFa[dayIdx];
                  frequencyText = isEn ? `Weekly (${dayLabel}) at ${report.timeOfDay || '08:00'}` : `هفتگی (${dayLabel}) ساعت ${report.timeOfDay || '08:00'}`;
                } else if (report.frequency === 'monthly') {
                  frequencyText = isEn ? `Monthly (Day ${report.dayOfMonth || 1}) at ${report.timeOfDay || '08:00'}` : `ماهانه (روز ${report.dayOfMonth || 1}) ساعت ${report.timeOfDay || '08:00'}`;
                }

                const isImagicleRep = report.reportType === 'voip_imagicle';
                const imgCfg = report.imagicleConfig;
                const imagicleRangeLabels: Record<string, { en: string; fa: string }> = {
                  today: { en: 'Today', fa: 'امروز' },
                  yesterday: { en: 'Yesterday', fa: 'دیروز' },
                  '7d': { en: 'Last 7 Days', fa: '۷ روز گذشته' },
                  '30d': { en: 'Last 30 Days', fa: '۳۰ روز گذشته' },
                  '90d': { en: 'Last 90 Days', fa: '۹۰ روز گذشته' },
                  '180d': { en: 'Last 180 Days', fa: '۱۸۰ روز گذشته' },
                  custom: { en: 'Custom Range', fa: 'بازه سفارشی' },
                };
                const imgRangeMeta = imagicleRangeLabels[imgCfg?.range || 'yesterday'] || imagicleRangeLabels.yesterday;
                const imgScopeLabel =
                  imgCfg?.scopeType === 'departments' && (imgCfg.departments || []).length > 0
                    ? isEn
                      ? `Departments (${imgCfg.departments!.length})`
                      : `واحدهای منتخب (${imgCfg.departments!.length})`
                    : imgCfg?.scopeType === 'users' && (imgCfg.userKeys || []).length > 0
                    ? isEn
                      ? `Users (${imgCfg.userKeys!.length})`
                      : `کاربران منتخب (${imgCfg.userKeys!.length})`
                    : isEn
                    ? 'Whole Organization'
                    : 'کل سازمان';

                return (
                  <div
                    key={report.id || `rep-${Math.random()}`}
                    className={`p-5 rounded-2xl audit-glass-panel border shadow-xl transition flex flex-col justify-between gap-4 relative overflow-hidden group ${
                      isImagicleRep
                        ? 'border-sky-500/25 hover:border-sky-400/50'
                        : 'border-white/10 hover:border-indigo-500/40'
                    }`}
                  >
                    {/* Top Row: Title, ID & Enabled Toggle */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div
                          className={`p-2.5 rounded-xl border shrink-0 ${
                            isImagicleRep
                              ? 'bg-sky-500/15 text-sky-400 border-sky-500/30'
                              : 'bg-indigo-500/15 text-indigo-400 border-indigo-500/25'
                          }`}
                        >
                          {isImagicleRep ? <PhoneCall className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-white text-sm">
                              {report.reportTitle ||
                                (isImagicleRep
                                  ? isEn
                                    ? 'Imagicle VoIP Call Analytics Report'
                                    : 'گزارش تماس‌های ایمجیکل (VOIP)'
                                  : isEn
                                  ? 'Enterprise Audit Report'
                                  : 'گزارش ممیزی شبکه')}
                            </h3>
                            {isImagicleRep && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/35">
                                {isEn ? 'Imagicle VoIP' : 'ایمجیکل VOIP'}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <span>ID: {report.id}</span>
                          </span>
                        </div>
                      </div>

                      {/* Enable/Disable Toggle */}
                      <button
                        onClick={() => handleToggleReport(report)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border flex items-center gap-1.5 transition cursor-pointer ${
                          report.enabled
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-slate-500/15 text-slate-400 border-slate-500/30'
                        }`}
                        title={isEn ? 'Toggle active automated schedule' : 'فعال یا غیرفعال‌سازی ارسال خودکار'}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            report.enabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                          }`}
                        ></span>
                        <span>{report.enabled ? (isEn ? 'Active' : 'فعال') : (isEn ? 'Paused' : 'متوقف')}</span>
                      </button>
                    </div>

                    {/* Metadata Badges Row */}
                    <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-medium flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>{frequencyText}</span>
                      </span>

                      {isImagicleRep ? (
                        <>
                          <span className="px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/30 font-medium">
                            {isEn ? `Range: ${imgRangeMeta.en}` : `بازه: ${imgRangeMeta.fa}`}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-medium">
                            {imgScopeLabel}
                          </span>
                          {imgCfg?.attachHtml !== false && (
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium flex items-center gap-1">
                              <FileCode2 className="w-3 h-3" />
                              <span>{isEn ? '+HTML Report' : '+فایل HTML'}</span>
                            </span>
                          )}
                          {report.reportLanguage && (
                            <span className="px-2 py-0.5 rounded-lg bg-slate-500/15 text-slate-300 border border-slate-500/30 font-mono uppercase">
                              {report.reportLanguage}
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          <span className="px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-medium">
                            {isEn ? `Window: ${report.timeframeHours || 24}h` : `بازه: ${report.timeframeHours || 24} ساعت`}
                          </span>

                          {report.includeCommands && (
                            <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium flex items-center gap-1">
                              <Terminal className="w-3 h-3" />
                              <span>{isEn ? '+CLI Commands' : '+فرامین CLI'}</span>
                            </span>
                          )}

                          {report.includeServerCommands && (
                            <span className="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-medium flex items-center gap-1">
                              <Server className="w-3 h-3 text-amber-400" />
                              <span>{isEn ? '+Server Fleet' : '+ناوگان سرورها'}</span>
                            </span>
                          )}

                          {report.attachCsv && (
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-medium flex items-center gap-1">
                              <FileSpreadsheet className="w-3 h-3" />
                              <span>{isEn ? 'CSV' : 'فایل CSV'}</span>
                            </span>
                          )}

                          {report.minSeverity && report.minSeverity !== 'all' && (
                            <span className="px-2 py-0.5 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 font-medium">
                              {isEn ? `Min: ${report.minSeverity}` : `حداقل خطر: ${report.minSeverity}`}
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    {/* Recipients List */}
                    <div className="space-y-1.5 text-xs">
                      <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                        <Mail className="w-3 h-3" />
                        <span>{isEn ? `Recipients (${recipients.length}):` : `گیرندگان (${recipients.length}):`}</span>
                      </span>
                      {recipients.length === 0 ? (
                        <span className="text-amber-400 text-[11px] italic">
                          {isEn ? 'No destination emails configured' : 'آدرس گیرنده‌ای ثبت نشده است'}
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {recipients.map((email, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-slate-200 text-[11px] font-mono"
                            >
                              {email}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Scope / Categories Coverage */}
                    {isImagicleRep ? (
                      <div className="space-y-1 text-xs">
                        <span className="text-[11px] font-medium text-slate-400">
                          {isEn ? 'Imagicle Target & Sections:' : 'دامنه و بخش‌های فعال ایمجیکل:'}
                        </span>
                        <div className="flex items-center gap-1 flex-wrap">
                          {imgCfg?.connectorName && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-sky-500/10 border border-sky-500/20 text-sky-300 font-mono">
                              {imgCfg.connectorName}
                            </span>
                          )}
                          {imgCfg?.scopeType === 'departments' &&
                            (imgCfg.departments || []).slice(0, 5).map((dept, idx) => (
                              <span
                                key={idx}
                                className="px-1.5 py-0.5 rounded text-[10px] bg-white/[0.04] border border-white/5 text-slate-300"
                              >
                                {dept}
                              </span>
                            ))}
                          {imgCfg?.scopeType === 'users' &&
                            (imgCfg.userKeys || []).slice(0, 5).map((uk, idx) => (
                              <span
                                key={idx}
                                className="px-1.5 py-0.5 rounded text-[10px] bg-white/[0.04] border border-white/5 text-slate-300 font-mono"
                              >
                                {uk}
                              </span>
                            ))}
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-white/[0.04] border border-white/5 text-slate-400">
                            {Object.values(imgCfg?.sections || {}).filter(Boolean).length}{' '}
                            {isEn ? 'sections active' : 'بخش فعال'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1 text-xs">
                        <span className="text-[11px] font-medium text-slate-400">
                          {isEn ? `Categories (${categories.length}):` : `دسته‌بندی‌های تحت پوشش (${categories.length}):`}
                        </span>
                        <div className="flex items-center gap-1 flex-wrap">
                          {categories.map((cat, idx) => (
                            <span
                              key={idx}
                              className="px-1.5 py-0.5 rounded text-[10px] bg-white/[0.04] border border-white/5 text-slate-300 font-mono"
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Last Execution Info */}
                    <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-400 flex-wrap gap-2">
                      <div className="flex items-center gap-1.5">
                        <span>{isEn ? 'Last dispatched:' : 'آخرین ارسال:'}</span>
                        {report.lastSentAt ? (
                          <span className="font-mono text-slate-300">{new Date(report.lastSentAt).toLocaleString()}</span>
                        ) : (
                          <span className="text-slate-500 italic">{isEn ? 'Never' : 'تاکنون ارسال نشده'}</span>
                        )}
                      </div>

                      {report.lastSentAt && (
                        report.lastSendStatus === 'success' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{isEn ? 'Delivered' : 'موفق'}</span>
                          </span>
                        ) : (
                          <span
                            className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 flex items-center gap-1"
                            title={report.lastSendError}
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>{isEn ? 'Failed' : 'ناموفق'}</span>
                          </span>
                        )
                      )}
                    </div>

                    {/* Card Actions Toolbar */}
                    <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2 flex-wrap">
                      <button
                        onClick={() => handleSendReportNow(report)}
                        disabled={isSendingThis || recipients.length === 0}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/50 active:scale-95 text-indigo-200 hover:text-white border border-indigo-400/40 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                        title={isEn ? 'Trigger immediate email delivery to recipients' : 'ارسال فوری و بلادرنگ گزارش به آدرس‌های گیرنده'}
                      >
                        {isSendingThis ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                            <span>{isEn ? 'Dispatching...' : 'در حال ارسال...'}</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5 text-cyan-400" />
                            <span>{isEn ? 'Send Now' : 'ارسال فوری'}</span>
                          </>
                        )}
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={() => {
                            setSelectedReportForEdit(report);
                            setModalInitialMode('preview');
                            setIsEmailReportModalOpen(true);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 active:scale-95 text-slate-300 hover:text-white border border-white/10 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                          title={isEn ? 'Preview generated HTML email & executive summary' : 'پیش‌نمایش قالب HTML ایمیل'}
                        >
                          <Eye className="w-3.5 h-3.5 text-cyan-400" />
                          <span className="hidden sm:inline">{isEn ? 'Preview' : 'پیش‌نمایش'}</span>
                        </button>

                        <button
                          onClick={() => {
                            setSelectedReportForEdit(report);
                            setModalInitialMode('config');
                            setIsEmailReportModalOpen(true);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 active:scale-95 text-slate-300 hover:text-white border border-white/10 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                          title={isEn ? 'Edit report schedule, recipients and filters' : 'ویرایش زمان‌بندی و فیلترهای گزارش'}
                        >
                          <Edit3 className="w-3.5 h-3.5 text-indigo-400" />
                          <span className="hidden sm:inline">{isEn ? 'Edit' : 'ویرایش'}</span>
                        </button>

                        <button
                          onClick={() => setReportToDelete(report)}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 active:scale-95 text-rose-400 border border-rose-500/25 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                          title={isEn ? 'Delete report from database' : 'حذف این گزارش از دیتابیس'}
                        >
                          <Trash className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">{isEn ? 'Delete' : 'حذف'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* DEDICATED WATCH LOG INSPECTOR MODAL (Requested feature) */}
      {activeWatchSession && (
        <div className="fixed top-0 left-0 right-0 bottom-8 z-50 modal-glass-backdrop flex items-center justify-center p-3 sm:p-5">
          <div className="audit-glass-panel border border-white/15 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-white/10 bg-black/30 flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="p-2.5 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-400 text-white shadow-lg shrink-0">
                  <Terminal className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                      {isEn ? 'WATCH LOG SESSION' : 'واچ لاگ فرامین'}
                    </span>
                    <h3 className="text-base sm:text-lg font-bold text-white font-mono">
                      {activeWatchSession.operatorUsername} @ {activeWatchSession.targetDeviceName}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 flex items-center gap-2 flex-wrap">
                    <span>IP: <strong className="text-white font-mono">{activeWatchSession.targetDeviceIp}</strong></span>
                    <span>•</span>
                    <span>{isEn ? 'Role:' : 'نقش:'} <strong className="text-white">{activeWatchSession.operatorRole}</strong></span>
                    {activeWatchSession.targetDeviceLocation && (
                      <>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-slate-400">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          <span>{activeWatchSession.targetDeviceLocation}</span>
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    const allCmds = activeWatchSession.commands.map((c) => `[${c.timestamp}] (${c.actor.username}): ${c.command}`).join('\n\n');
                    handleCopy(allCmds, 'copy-all-session');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                  title={isEn ? 'Copy all commands in this session' : 'کپی متن تمام دستورات این نشست'}
                >
                  {copiedId === 'copy-all-session' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{isEn ? 'Copy All' : 'کپی کل دستورات'}</span>
                </button>

                <button
                  onClick={() => setActiveWatchSession(null)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Sub-bar: Search within this watch log & stats */}
            <div className="px-5 py-3 bg-white/[0.02] border-b border-white/5 flex items-center justify-between gap-3 flex-wrap">
              <div className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 text-slate-400 ltr:left-3 rtl:right-3" />
                <input
                  type="text"
                  value={watchSearchQuery}
                  onChange={(e) => setWatchSearchQuery(e.target.value)}
                  placeholder={isEn ? 'Filter within this session commands...' : 'جستجو در بین دستورات این اپراتور...'}
                  className="w-full text-xs py-1.5 rounded-lg bg-black/20 border border-white/10 text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 ltr:pl-8 ltr:pr-3 rtl:pr-8 rtl:pl-3"
                />
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-400">
                <span>
                  {isEn ? 'Commands count:' : 'تعداد کل دستورات:'}{' '}
                  <strong className="text-cyan-400 font-mono">{filteredWatchCommands.length}</strong>
                </span>
                <span>•</span>
                <span>
                  {isEn ? 'Successful:' : 'موفق:'}{' '}
                  <strong className="text-emerald-400 font-mono">
                    {filteredWatchCommands.filter((c) => c.status === 'success').length}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  {isEn ? 'Denied / Blocked:' : 'مسدود امنیتی:'}{' '}
                  <strong className="text-rose-400 font-mono">
                    {filteredWatchCommands.filter((c) => c.status === 'denied').length}
                  </strong>
                </span>
              </div>
            </div>

            {/* Modal Body: Chronological list of commands */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs max-h-[60vh] custom-scrollbar">
              {filteredWatchCommands.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <Code2 className="w-8 h-8 mx-auto opacity-30 mb-2" />
                  <p>{isEn ? 'No commands matching the search term.' : 'دستوری منطبق با عبارت جستجو یافت نشد.'}</p>
                </div>
              ) : (
                filteredWatchCommands.map((cmd, idx) => {
                  const isDenied = cmd.status === 'denied';
                  return (
                    <div
                      key={cmd.id}
                      className={`p-4 rounded-xl border transition-all space-y-2.5 ${
                        isDenied
                          ? 'bg-rose-500/[0.06] border-rose-500/30'
                          : cmd.riskLevel === 'critical'
                          ? 'bg-amber-500/[0.04] border-amber-500/30'
                          : 'bg-white/[0.02] border-white/10'
                      }`}
                    >
                      {/* Meta header of command */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-white/10 font-mono text-[10px] flex items-center justify-center text-slate-300 font-bold">
                            {idx + 1}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{formatDateTime(cmd.timestamp)}</span>
                          </span>
                          <span className="text-[10px] text-slate-400">
                            (
                            {cmd.channel === 'terminal_interactive'
                              ? isEn ? 'Interactive Terminal' : 'ترمینال تعاملی'
                              : cmd.channel === 'template_push'
                              ? isEn ? 'Template Apply' : 'اعمال الگو'
                              : cmd.channel === 'port_context_menu'
                              ? isEn ? 'Port Context Menu' : 'منوی راست‌کلیک پورت'
                              : isEn ? 'Batch Config' : 'پیکربندی گروهی'}
                            )
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {getRiskBadge(cmd.riskLevel)}

                          {cmd.status === 'success' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400">
                              <CheckCircle2 className="w-3 h-3" />
                              {isEn ? 'SUCCESS' : 'موفق'}
                            </span>
                          ) : isDenied ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400">
                              <ShieldAlert className="w-3 h-3" />
                              {isEn ? 'RBAC DENIED' : 'مسدود امنیتی'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/15 text-red-400">
                              <XCircle className="w-3 h-3" />
                              {isEn ? 'FAILED' : 'ناموفق'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Command Code Block */}
                      <div className="relative group/singlecmd">
                        <pre className="p-3 rounded-xl bg-black/60 text-emerald-300 font-mono text-xs overflow-x-auto whitespace-pre-wrap leading-relaxed border border-white/10">
                          <span className="text-slate-500 select-none">[{activeWatchSession.targetDeviceName}#] </span>
                          {cmd.command}
                        </pre>
                        <button
                          onClick={() => handleCopy(cmd.command, cmd.id)}
                          className="absolute top-2 ltr:right-2 rtl:left-2 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 text-[10px] flex items-center gap-1 transition cursor-pointer"
                          title={isEn ? 'Copy command' : 'کپی دستور'}
                        >
                          {copiedId === cmd.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{isEn ? 'Copy' : 'کپی'}</span>
                        </button>
                      </div>

                      {/* Output Summary & Notes */}
                      {cmd.outputSummary && (
                        <div className="space-y-1">
                          <span className="text-[10px] text-slate-400 font-bold block">{isEn ? 'Output / Response:' : 'پاسخ و خروجی تجهیز:'}</span>
                          <pre className="p-2.5 rounded-lg bg-black/30 text-slate-300 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap max-h-36 border border-white/5">
                            {cmd.outputSummary}
                          </pre>
                        </div>
                      )}

                      {cmd.notes && (
                        <div className="text-[11px] text-slate-400 italic flex items-center gap-1">
                          <span>یادداشت عملیات:</span>
                          <span className="text-slate-300">{cmd.notes}</span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-white/10 bg-black/30 flex items-center justify-between">
              <span className="text-xs text-slate-400 font-mono">
                Session ID: watch-{activeWatchSession.operatorUsername}-{activeWatchSession.targetDeviceId}
              </span>
              <button
                onClick={() => setActiveWatchSession(null)}
                className="px-5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer"
              >
                {isEn ? 'Close' : 'بستن پنجره'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PORTAL LOG DETAIL INSPECTION MODAL */}
      {selectedPortalLog && (
        <div className="fixed top-0 left-0 right-0 bottom-8 z-50 modal-glass-backdrop flex items-center justify-center p-4">
          <div className="audit-glass-panel border border-white/15 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-black/30">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
                  <ScrollText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    {isEn ? selectedPortalLog.title_en : selectedPortalLog.title}
                  </h3>
                  <span className="font-mono text-xs text-slate-400">
                    ID: {selectedPortalLog.id}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedPortalLog(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs custom-scrollbar">
              {/* Decommissioned Device Banner */}
              {selectedPortalLog.action.includes('DELETED') && (
                <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2">
                  <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
                    <Trash2 className="w-4 h-4" />
                    <span>{isEn ? 'Decommissioned Device Snapshot' : 'مشخصات شناسنامه‌ای تجهیز حذف‌شده'}</span>
                  </div>
                  <p className="text-slate-300">
                    {isEn
                      ? 'This device was deleted from inventory. Its full hardware identity and physical location were archived for audit compliance:'
                      : 'این تجهیز از موجودی سامانه حذف گردیده و مشخصات کامل سخت‌افزاری و محل استقرار آن جهت انطباق امنیتی در لاگ بایگانی شده است:'}
                  </p>
                  <div className="grid grid-cols-2 gap-2 mt-2 font-mono text-[11px] bg-black/30 p-3 rounded-lg border border-white/5">
                    <div>
                      <span className="text-slate-400 block">{isEn ? 'Device Name:' : 'نام دیوایس:'}</span>
                      <span className="font-bold text-white">{selectedPortalLog.target.name}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">{isEn ? 'IP Address:' : 'آدرس IP:'}</span>
                      <span className="font-bold text-white">{selectedPortalLog.target.ip || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">{isEn ? 'Model:' : 'مدل دستگاه:'}</span>
                      <span className="font-bold text-white">{selectedPortalLog.target.model || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">{isEn ? 'Total Ports:' : 'تعداد پورت‌ها:'}</span>
                      <span className="font-bold text-white">{selectedPortalLog.target.portsCount || 'N/A'}</span>
                    </div>
                    <div className="col-span-2 pt-1 border-t border-white/5">
                      <span className="text-indigo-400 font-sans font-semibold flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {isEn ? 'Physical Location at Deletion:' : 'محل استقرار فیزیکی هنگام حذف:'}
                      </span>
                      <span className="font-bold text-white block mt-0.5">
                        {selectedPortalLog.target.location || 'محل نامشخص'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Event Metadata Grid */}
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                <div>
                  <span className="text-slate-400 block text-[11px]">{isEn ? 'Operator:' : 'کاربر انجام‌دهنده:'}</span>
                  <span className="font-bold text-white">{selectedPortalLog.actor.username} ({selectedPortalLog.actor.role})</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">{isEn ? 'Operator IP:' : 'آدرس IP کاربر:'}</span>
                  <span className="font-mono text-slate-300">{selectedPortalLog.actor.ipAddress || '127.0.0.1'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">{isEn ? 'Timestamp:' : 'زمان دقیق:'}</span>
                  <span className="font-mono text-slate-300">{new Date(selectedPortalLog.timestamp).toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">{isEn ? 'Action Code:' : 'کد رویداد:'}</span>
                  <span className="font-mono text-slate-300">{selectedPortalLog.action}</span>
                </div>
              </div>

              {/* Full Description */}
              <div>
                <h4 className="text-xs font-bold text-slate-300 mb-1">
                  {isEn ? 'Full Description & Audit Record:' : 'شرح کامل رویداد:'}
                </h4>
                <div className="p-3 rounded-xl bg-black/30 border border-white/5 text-slate-200 leading-relaxed">
                  {isEn ? selectedPortalLog.details_en : selectedPortalLog.details}
                </div>
              </div>

              {/* Raw JSON Payload */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <h4 className="text-xs font-bold text-slate-300">
                    {isEn ? 'Target Metadata (JSON):' : 'متادیتای کامل آبجکت (JSON):'}
                  </h4>
                  <button
                    onClick={() => handleCopy(JSON.stringify(selectedPortalLog.target, null, 2), 'target-json')}
                    className="text-[11px] text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === 'target-json' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{isEn ? 'Copy JSON' : 'کپی متادیتا'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-black/60 text-emerald-400 font-mono text-[11px] overflow-x-auto max-h-48 border border-white/10">
                  {JSON.stringify(selectedPortalLog.target, null, 2)}
                </pre>
              </div>
            </div>

            <div className="p-4 border-t border-white/10 bg-black/30 flex justify-end">
              <button
                onClick={() => setSelectedPortalLog(null)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer"
              >
                {isEn ? 'Close' : 'بستن'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SINGLE COMMAND DETAIL INSPECTION MODAL */}
      {selectedCommandLog && (
        <div className="fixed top-0 left-0 right-0 bottom-8 z-50 modal-glass-backdrop flex items-center justify-center p-4">
          <div className="audit-glass-panel border border-white/15 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-black/30">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/20">
                  <Terminal className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    {isEn ? 'Executed Command Audit Record' : 'سند ممیزی اجرای فرمان سخت‌افزاری'}
                  </h3>
                  <span className="font-mono text-xs text-slate-400">
                    ID: {selectedCommandLog.id}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedCommandLog(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs custom-scrollbar">
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-white/[0.03] border border-white/10">
                <div>
                  <span className="text-slate-400 block text-[11px]">{isEn ? 'Device Name:' : 'نام دیوایس:'}</span>
                  <span className="font-bold text-white font-mono">{selectedCommandLog.deviceName}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">{isEn ? 'Device IP & Vendor:' : 'آدرس IP و سازنده:'}</span>
                  <span className="font-mono text-slate-200">{selectedCommandLog.deviceIp} ({selectedCommandLog.deviceVendor})</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">{isEn ? 'Operator:' : 'اپراتور:'}</span>
                  <span className="font-bold text-white">{selectedCommandLog.actor.username} ({selectedCommandLog.actor.role})</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">{isEn ? 'Timestamp:' : 'زمان دقیق:'}</span>
                  <span className="font-mono text-slate-200">{new Date(selectedCommandLog.timestamp).toLocaleString()}</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <h4 className="text-xs font-bold text-slate-300">
                    {isEn ? 'Executed CLI Command:' : 'دستور خط فرمان اجراشده:'}
                  </h4>
                  <button
                    onClick={() => handleCopy(selectedCommandLog.command, 'cli-copy')}
                    className="text-[11px] text-cyan-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === 'cli-copy' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{isEn ? 'Copy' : 'کپی دستور'}</span>
                  </button>
                </div>
                <pre className="p-3.5 rounded-xl bg-black/60 text-emerald-300 font-mono text-xs overflow-x-auto whitespace-pre-wrap leading-relaxed border border-white/10">
                  <span className="text-slate-500 select-none">$ </span>
                  {selectedCommandLog.command}
                </pre>
              </div>

              {selectedCommandLog.outputSummary && (
                <div>
                  <h4 className="text-xs font-bold text-slate-300 mb-1">
                    {isEn ? 'Execution Output Response:' : 'خروجی دریافتی از تجهیز:'}
                  </h4>
                  <pre className="p-3 rounded-xl bg-black/40 text-slate-300 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap max-h-48 border border-white/5">
                    {selectedCommandLog.outputSummary}
                  </pre>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-white/10 bg-black/30 flex justify-end">
              <button
                onClick={() => setSelectedCommandLog(null)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer"
              >
                {isEn ? 'Close' : 'بستن'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM PURGE MODAL */}
      {isConfirmPurgeOpen && (
        <div className="fixed top-0 left-0 right-0 bottom-8 z-50 modal-glass-backdrop flex items-center justify-center p-4">
          <div className="audit-glass-panel border border-rose-500/30 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/30">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-white">
                {isEn ? 'Purge Audit Logs' : 'پاکسازی دائمی لاگ‌ها'}
              </h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isEn
                ? 'Are you sure you want to purge the current audit logs? This action will reset storage to initial default records.'
                : 'آیا از پاکسازی لاگ‌های این بخش اطمینان دارید؟ این عمل غیرقابل برگشت است و لاگ‌ها را به تنظیمات اولیه بازمی‌گرداند.'}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setIsConfirmPurgeOpen(false)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white text-xs font-semibold cursor-pointer"
              >
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button
                onClick={() => {
                  if (activeSection === 'portal') clearPortalLogs();
                  else if (activeSection === 'server_commands') clearServerCommandLogs();
                  else if (activeSection === 'commands') clearCommandLogs();
                  setIsConfirmPurgeOpen(false);
                  refreshData();
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 cursor-pointer"
              >
                {isEn ? 'Confirm Purge' : 'تأیید و پاکسازی'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Report Confirmation Modal */}
      {reportToDelete && (
        <div className="fixed top-0 left-0 right-0 bottom-8 z-[99999] modal-glass-backdrop flex items-center justify-center p-4">
          <div className="audit-glass-panel border border-rose-500/30 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="p-3 rounded-xl bg-rose-500/20 border border-rose-500/30 shrink-0">
                <Trash className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-white text-base">
                  {isEn ? 'Delete Email Report?' : 'حذف گزارش ایمیل؟'}
                </h3>
                <p className="text-xs text-slate-400 font-mono mt-0.5 truncate max-w-[280px]">
                  {reportToDelete.reportTitle || reportToDelete.id}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {isEn
                ? 'Are you sure you want to permanently delete this email report schedule from the database? This action will remove it from future automated dispatches and backups.'
                : 'آیا از حذف دائمی این گزارش زمان‌بندی از پایگاه داده اطمینان دارید؟ این تنظیمات از زمان‌بندی‌های خودکار و پشتیبان‌گیری‌های بعدی حذف خواهد شد.'}
            </p>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setReportToDelete(null)}
                disabled={isDeletingReport}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-semibold transition cursor-pointer"
              >
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button
                type="button"
                onClick={handleDeleteReport}
                disabled={isDeletingReport}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30 flex items-center gap-1.5 transition cursor-pointer"
              >
                {isDeletingReport ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>{isEn ? 'Deleting...' : 'در حال حذف...'}</span>
                  </>
                ) : (
                  <>
                    <Trash className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Delete Report' : 'حذف گزارش'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Automated Email Reporting & Schedule Modal */}
      <AuditEmailReportModal
        isOpen={isEmailReportModalOpen}
        onClose={() => {
          setIsEmailReportModalOpen(false);
          setSelectedReportForEdit(null);
        }}
        portalLogs={portalLogs}
        commandLogs={commandLogs}
        serverLogs={serverLogs}
        isLightMode={isLightMode}
        reportToEdit={selectedReportForEdit}
        initialMode={modalInitialMode}
        initialReportType={modalInitialReportType}
        initialSmtpStatus={smtpStatus}
        onReportSaved={(_saved) => {
          loadReportsList();
        }}
      />

      {/* Block User / IP Modal (Rule 7 Compliant) */}
      <BlockAuthTargetModal
        isOpen={blockModalState.isOpen}
        onClose={() => setBlockModalState((prev) => ({ ...prev, isOpen: false }))}
        isLightMode={isLightMode}
        isEn={isEn}
        isRtl={isRtl}
        initialTargetType={blockModalState.targetType}
        initialTargetValue={blockModalState.targetValue}
        lockTarget={blockModalState.lockTarget}
        onBlocked={async (entry) => {
          setLastBlockBanner({
            targetType: entry.targetType,
            displayValue: entry.displayValue,
          });
          await Promise.all([loadBlocklist(), loadLoginReports()]);
        }}
      />
    </div>
  );
};
