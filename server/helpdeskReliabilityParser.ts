// ============================================================================
// HelpDesk System Reliability Monitor & Exception Code Extractor (Phase 1 + Phase 2 Advisor)
// Pure, deterministic telemetry parser & classifier for live Windows & Linux data.
// Strictly follows Zero Fake/Simulated Data policy.
// ============================================================================

import {
  HelpdeskReliabilityAdvice,
  HelpdeskReliabilityJumpAction,
  resolveReliabilityCodeAdvice,
} from './helpdeskReliabilityAdvisor';

export type { HelpdeskReliabilityAdvice, HelpdeskReliabilityJumpAction };
export { resolveReliabilityCodeAdvice };

export type HelpdeskReliabilityCategory =
  | 'app_crash'
  | 'app_hang'
  | 'os_bsod_power'
  | 'hardware_disk'
  | 'update_install'
  | 'service_failure';

export type HelpdeskReliabilitySeverity = 'critical' | 'error' | 'warning' | 'info';

export type HelpdeskReliabilityEventSource =
  | 'rac_record'
  | 'win_event_application'
  | 'win_event_system'
  | 'win_event_setup'
  | 'win_event_wu'
  | 'linux_journal'
  | 'linux_systemd'
  | 'linux_dmesg';

export type HelpdeskReliabilityRacStatus =
  | 'active'
  | 'empty_or_disabled'
  | 'unsupported_os'
  | 'linux_journal';

export type HelpdeskReliabilityCodeKind =
  | 'hex_exception'
  | 'bugcheck_stop'
  | 'hresult_wu'
  | 'ntstatus'
  | 'event_signature'
  | 'linux_signal'
  | 'systemd_unit';

export interface RawWinStabilityDay {
  date?: string;
  index?: number | null;
}

export interface RawWinRacRecord {
  sourceName?: string;
  productName?: string;
  eventId?: number;
  recordNumber?: number;
  timeGenerated?: string;
  insertionStrings?: string[];
  message?: string;
  user?: string;
}

export interface RawWinEventItem {
  channel?: string;
  eventId?: number;
  recordId?: number;
  level?: number | string;
  provider?: string;
  timeCreated?: string;
  message?: string;
  bugcheckCodeRaw?: string;
  properties?: string[];
}

export interface RawWinCrashDumpFile {
  fileName?: string;
  fullPath?: string;
  sizeKb?: number;
  modifiedAt?: string;
}

export interface RawWinCrashDumpSummary {
  minidumpCount?: number;
  latestDumpAt?: string | null;
  memoryDumpExists?: boolean;
  memoryDumpSizeMb?: number | null;
  memoryDumpAt?: string | null;
  crashDumpSetting?: number | null;
  files?: RawWinCrashDumpFile[];
}

export interface RawLinuxFailedUnit {
  unit: string;
  load?: string;
  active?: string;
  sub?: string;
  description?: string;
}

export interface RawLinuxJournalEntry {
  unit?: string;
  identifier?: string;
  priority?: number;
  timeCreated?: string;
  message?: string;
}

export interface RawWindowsReliabilityPayload {
  osFamily: 'windows';
  hostname?: string;
  osName?: string;
  loggedInUser?: string;
  periodDays?: number;
  racMetrics?: RawWinStabilityDay[];
  racRecords?: RawWinRacRecord[];
  racTaskEnabled?: boolean | null;
  events?: RawWinEventItem[];
  crashDumps?: RawWinCrashDumpSummary;
}

export interface RawLinuxReliabilityPayload {
  osFamily: 'linux';
  hostname?: string;
  osName?: string;
  loggedInUser?: string;
  periodDays?: number;
  failedUnits?: RawLinuxFailedUnit[];
  journalEntries?: RawLinuxJournalEntry[];
  pendingReboot?: boolean;
}

export type RawReliabilityPayload = RawWindowsReliabilityPayload | RawLinuxReliabilityPayload;

export interface HelpdeskReliabilityDailyPoint {
  date: string; // YYYY-MM-DD
  stabilityIndex: number | null;
  eventCount: number;
  criticalCount: number;
  crashCount: number;
  hangCount: number;
  updateFailCount: number;
  warningCount: number;
  source: 'rac_wmi' | 'event_derived' | 'linux_journal';
}

export interface HelpdeskReliabilityRawOccurrence {
  id: string;
  timestamp: string;
  sourceType: HelpdeskReliabilityEventSource;
  channel: string;
  provider: string;
  eventId: number | null;
  recordId: number | null;
  severity: HelpdeskReliabilitySeverity;
  category: HelpdeskReliabilityCategory;
  normalizedCode: string;
  codeKind: HelpdeskReliabilityCodeKind;
  applicationName: string;
  faultingModule: string;
  faultOffset: string;
  moduleVersion: string;
  applicationVersion: string;
  message: string;
}

export interface HelpdeskReliabilityGroupedError {
  groupKey: string;
  normalizedCode: string;
  codeKind: HelpdeskReliabilityCodeKind;
  category: HelpdeskReliabilityCategory;
  severity: HelpdeskReliabilitySeverity;
  culpritApp: string;
  faultingModule: string;
  providers: string[];
  eventIds: number[];
  count: number;
  firstSeen: string;
  latestTimestamp: string;
  sampleMessage: string;
  occurrences: HelpdeskReliabilityRawOccurrence[];
  advice: HelpdeskReliabilityAdvice;
}

export interface HelpdeskReliabilityAnalysis {
  osFamily: 'windows' | 'linux';
  racStatus: HelpdeskReliabilityRacStatus;
  racScheduledTaskEnabled: boolean | null;
  racMetricsAvailable: boolean;
  currentStabilityIndex: number | null;
  previousStabilityIndex: number | null;
  stabilityDelta: number | null;
  lowestStabilityIndex: number | null;
  periodDays: number;
  collectedAt: string;
  summaryCounts: {
    totalEvents: number;
    uniqueErrorCodes: number;
    appCrashes: number;
    appHangs: number;
    osBsodPower: number;
    hardwareDisk: number;
    updateInstall: number;
    serviceFailures: number;
    criticalCount: number;
    errorCount: number;
    warningCount: number;
  };
  crashDumps: {
    minidumpCount: number;
    latestDumpAt: string | null;
    memoryDumpExists: boolean;
    memoryDumpSizeMb: number | null;
    memoryDumpAt: string | null;
    crashDumpSetting: number | null;
    files: Array<{ fileName: string; fullPath: string; sizeKb: number; modifiedAt: string }>;
  };
  failedSystemdUnits: RawLinuxFailedUnit[];
  dailyTrend: HelpdeskReliabilityDailyPoint[];
  groupedErrors: HelpdeskReliabilityGroupedError[];
  recentEvents: HelpdeskReliabilityRawOccurrence[];
  noteEn: string;
  noteFa: string;
}

const SEVERITY_RANK: Record<HelpdeskReliabilitySeverity, number> = {
  critical: 4,
  error: 3,
  warning: 2,
  info: 1,
};

export function normalizeHexCode(raw: string): string | null {
  const clean = String(raw || '').trim();
  if (!clean) return null;
  const match = clean.match(/^(?:0x)?([0-9a-fA-F]{1,8})$/);
  if (!match) return null;
  const num = parseInt(match[1], 16);
  if (!Number.isFinite(num) || num === 0) return null;
  return `0x${num.toString(16).padStart(8, '0').toLowerCase()}`;
}

export function normalizeBugcheckDecimalOrHex(raw: string): string | null {
  const clean = String(raw || '').trim();
  if (!clean || clean === '0') return null;
  if (/^0x[0-9a-fA-F]{1,8}$/i.test(clean)) {
    return normalizeHexCode(clean);
  }
  if (/^\d{1,10}$/.test(clean)) {
    const n = Number(clean);
    if (!Number.isFinite(n) || n <= 0 || n > 0xffffffff) return null;
    return `0x${(n >>> 0).toString(16).padStart(8, '0').toLowerCase()}`;
  }
  return null;
}

export function extractFirstHexCodeFromText(text: string): string | null {
  const s = String(text || '');
  if (!s) return null;
  const explicitMatch = s.match(
    /(?:exception code|bugcheck(?:\s+was)?|error code|faulting\s+code|result(?:code)?|hresult|status|code)\s*[:=#]?\s*(0x[0-9a-fA-F]{4,8}|[cCeE8][0-9a-fA-F]{7})\b/i
  );
  if (explicitMatch && explicitMatch[1]) {
    const norm = normalizeHexCode(explicitMatch[1]);
    if (norm) return norm;
  }
  const allHex = s.match(/\b0x[0-9a-fA-F]{6,8}\b/g) || [];
  for (const h of allHex) {
    const norm = normalizeHexCode(h);
    if (norm) return norm;
  }
  return null;
}

function normalizeIsoTimestamp(raw: string | undefined): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const ts = Date.parse(s);
  if (!Number.isNaN(ts)) {
    return new Date(ts).toISOString();
  }
  const ymd = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (ymd) return `${ymd[1]}T00:00:00.000Z`;
  return s;
}

function extractDateKey(isoOrRaw: string | undefined): string {
  const norm = normalizeIsoTimestamp(isoOrRaw);
  const m = norm.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}

function cleanFieldValue(val: string | undefined, maxLen = 120): string {
  const s = String(val || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!s || /^(unknown|none|n\/a|-|null)$/i.test(s)) return '';
  return s.length > maxLen ? `${s.slice(0, maxLen)}...` : s;
}

function classifyCodeKind(code: string, eventId: number | null, sourceType: HelpdeskReliabilityEventSource): HelpdeskReliabilityCodeKind {
  if (sourceType === 'linux_systemd' || code === 'SYSTEMD_FAILED') return 'systemd_unit';
  if (sourceType === 'linux_journal' || sourceType === 'linux_dmesg') {
    if (/^(SIGSEGV|SIGABRT|OOM_KILLER|KERNEL_PANIC|LINUX_|PKG_)/i.test(code)) return 'linux_signal';
  }
  if (/^0x00000[0-9a-f]{3}$/i.test(code) && (eventId === 1001 || eventId === 41)) {
    return 'bugcheck_stop';
  }
  if (/^0x8[0-9a-f]{7}$/i.test(code) || /^0xc19[0-9a-f]{5}$/i.test(code)) {
    return 'hresult_wu';
  }
  if (/^0x[0-9a-f]{8}$/i.test(code)) {
    return /^0xc0[0-9a-f]{6}$/i.test(code) || /^0xe0[0-9a-f]{6}$/i.test(code)
      ? 'hex_exception'
      : 'ntstatus';
  }
  return 'event_signature';
}

function mapEventLevelToSeverity(level: number | string | undefined, fallback: HelpdeskReliabilitySeverity): HelpdeskReliabilitySeverity {
  if (typeof level === 'number') {
    if (level === 1) return 'critical';
    if (level === 2) return 'error';
    if (level === 3) return 'warning';
    if (level >= 4) return 'info';
  }
  const s = String(level || '').trim().toLowerCase();
  if (s === 'critical' || s === '1') return 'critical';
  if (s === 'error' || s === '2') return 'error';
  if (s === 'warning' || s === 'warn' || s === '3') return 'warning';
  if (s === 'info' || s === 'information' || s === '4') return 'info';
  return fallback;
}

function extractAppCrashMetadataFromText(
  msg: string,
  inserts: string[] = []
): {
  appName: string;
  appVersion: string;
  faultingModule: string;
  moduleVersion: string;
  exceptionCode: string | null;
  faultOffset: string;
} {
  let appName = '';
  let appVersion = '';
  let faultingModule = '';
  let moduleVersion = '';
  let exceptionCode: string | null = null;
  let faultOffset = '';

  // Event ID 1000 standard insertion order:
  // [0]=AppName [1]=AppVer [2]=AppTS [3]=ModName [4]=ModVer [5]=ModTS [6]=ExceptionCode [7]=Offset
  if (inserts.length >= 7 && inserts[0]) {
    appName = cleanFieldValue(inserts[0], 100);
    appVersion = cleanFieldValue(inserts[1], 48);
    faultingModule = cleanFieldValue(inserts[3], 100);
    moduleVersion = cleanFieldValue(inserts[4], 48);
    exceptionCode = normalizeHexCode(inserts[6]);
    const offRaw = cleanFieldValue(inserts[7], 40);
    if (/^(?:0x)?[0-9a-fA-F]{1,16}$/.test(offRaw)) {
      faultOffset = offRaw.toLowerCase().startsWith('0x') ? offRaw.toLowerCase() : `0x${offRaw.toLowerCase()}`;
    }
  }

  const mApp = msg.match(/Faulting application name:\s*([^,\r\n]+)/i);
  if (!appName && mApp) appName = cleanFieldValue(mApp[1], 100);

  const mAppVer = msg.match(/Faulting application name:[^,\r\n]+,\s*version:\s*([^,\r\n]+)/i);
  if (!appVersion && mAppVer) appVersion = cleanFieldValue(mAppVer[1], 48);

  const mMod = msg.match(/Faulting module name:\s*([^,\r\n]+)/i);
  if (!faultingModule && mMod) faultingModule = cleanFieldValue(mMod[1], 100);

  const mModVer = msg.match(/Faulting module name:[^,\r\n]+,\s*version:\s*([^,\r\n]+)/i);
  if (!moduleVersion && mModVer) moduleVersion = cleanFieldValue(mModVer[1], 48);

  const mEx = msg.match(/Exception code:\s*(0x[0-9a-fA-F]{4,8}|[0-9a-fA-F]{8})/i);
  if (!exceptionCode && mEx) exceptionCode = normalizeHexCode(mEx[1]);

  const mOff = msg.match(/Fault offset:\s*(0x[0-9a-fA-F]{1,16}|[0-9a-fA-F]{6,16})/i);
  if (!faultOffset && mOff) {
    const o = mOff[1].trim().toLowerCase();
    faultOffset = o.startsWith('0x') ? o : `0x${o}`;
  }

  return { appName, appVersion, faultingModule, moduleVersion, exceptionCode, faultOffset };
}

function parseWindowsEventOrRac(
  opts: {
    id: string;
    sourceType: HelpdeskReliabilityEventSource;
    channel: string;
    provider: string;
    rawEventId: number;
    recordId: number | null;
    timestamp: string;
    level?: number | string;
    message: string;
    inserts?: string[];
    productName?: string;
    bugcheckCodeRaw?: string;
  }
): HelpdeskReliabilityRawOccurrence | null {
  const eventId = opts.rawEventId > 0xffff ? opts.rawEventId & 0xffff : opts.rawEventId;
  const prov = cleanFieldValue(opts.provider, 120) || opts.channel || 'Windows';
  const msg = String(opts.message || '').replace(/\s+/g, ' ').trim();
  const inserts = Array.isArray(opts.inserts) ? opts.inserts.map((x) => String(x || '').trim()) : [];
  const provLower = prov.toLowerCase();
  const chanLower = opts.channel.toLowerCase();

  let category: HelpdeskReliabilityCategory = 'app_crash';
  let severity: HelpdeskReliabilitySeverity = mapEventLevelToSeverity(opts.level, 'error');
  let normalizedCode = '';
  let applicationName = cleanFieldValue(opts.productName, 100);
  let applicationVersion = '';
  let faultingModule = '';
  let moduleVersion = '';
  let faultOffset = '';

  // 1. Kernel-Power Event 41 (Unexpected reboot / power loss / silent BSOD)
  if (provLower.includes('kernel-power') && eventId === 41) {
    category = 'os_bsod_power';
    severity = 'critical';
    const bcHex =
      normalizeBugcheckDecimalOrHex(opts.bugcheckCodeRaw || '') ||
      (() => {
        const m = msg.match(/BugcheckCode\s*[:=]?\s*(\d+|0x[0-9a-fA-F]+)/i);
        return m ? normalizeBugcheckDecimalOrHex(m[1]) : null;
      })();
    normalizedCode = bcHex || 'KERNEL_POWER_41';
    applicationName = applicationName || 'Windows Kernel Power';
  }
  // 2. BugCheck 1001 or WER System Error Reporting 1001
  else if ((provLower.includes('bugcheck') || provLower.includes('wer-systemerrorreporting')) && eventId === 1001) {
    category = 'os_bsod_power';
    severity = 'critical';
    const bcMatch = msg.match(/bugcheck(?:\s+was)?\s*[:=]?\s*(0x[0-9a-fA-F]{1,8}|\d{1,10})/i);
    normalizedCode =
      normalizeBugcheckDecimalOrHex(opts.bugcheckCodeRaw || '') ||
      (bcMatch ? normalizeBugcheckDecimalOrHex(bcMatch[1]) : null) ||
      extractFirstHexCodeFromText(msg) ||
      'BUGCHECK_1001';
    const sysMatch = msg.match(/\b([a-zA-Z0-9_.-]+\.sys)\b/i);
    if (sysMatch) faultingModule = cleanFieldValue(sysMatch[1], 80);
    applicationName = applicationName || 'Windows OS Kernel (BSOD)';
  }
  // 3. Unexpected Shutdown EventLog 6008
  else if (provLower === 'eventlog' && eventId === 6008) {
    category = 'os_bsod_power';
    severity = 'error';
    normalizedCode = 'UNEXPECTED_SHUTDOWN_6008';
    applicationName = applicationName || 'Windows OS Shutdown Monitor';
  }
  // 4. Hardware WHEA-Logger (17, 18, 19, 47)
  else if (provLower.includes('whea-logger')) {
    category = 'hardware_disk';
    severity = eventId === 18 || eventId === 47 ? 'critical' : 'warning';
    normalizedCode = extractFirstHexCodeFromText(msg) || `WHEA_${eventId || 'ERR'}`;
    applicationName = applicationName || 'Hardware / CPU / PCIe (WHEA)';
  }
  // 5. Disk / NTFS / NVMe / Storage I/O errors
  else if (
    provLower === 'disk' ||
    provLower === 'ntfs' ||
    provLower.includes('storahci') ||
    provLower.includes('stornvme') ||
    provLower.includes('partmgr') ||
    provLower.includes('volsnap')
  ) {
    category = 'hardware_disk';
    severity = eventId === 7 || eventId === 55 || eventId === 98 ? 'critical' : 'error';
    normalizedCode = `${provLower.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_${eventId || 'ERR'}`;
    const devMatch = msg.match(/(\\Device\\Harddisk[^\s,.;]+|[A-Z]:)/i);
    applicationName = applicationName || (devMatch ? devMatch[1] : `Storage (${prov})`);
  }
  // 6. Display Driver TDR Reset (4101)
  else if ((provLower === 'display' || provLower.includes('nvlddmkm') || provLower.includes('amdkmdag')) && (eventId === 4101 || eventId === 0)) {
    category = 'hardware_disk';
    severity = 'warning';
    normalizedCode = 'TDR_4101';
    const drvMatch = msg.match(/Display driver\s+([^\s]+)\s+stopped responding/i);
    faultingModule = drvMatch ? cleanFieldValue(drvMatch[1], 60) : prov;
    applicationName = applicationName || 'Display Driver (TDR)';
  }
  // 7. Service Control Manager Failures (7000, 7001, 7023, 7024, 7031, 7034)
  else if (provLower.includes('service control manager') || eventId === 7031 || eventId === 7034 || eventId === 7023 || eventId === 7024 || eventId === 7000) {
    category = 'service_failure';
    severity = eventId === 7031 || eventId === 7034 ? 'error' : 'warning';
    const svcMatch = msg.match(/The\s+(.+?)\s+service\s+(?:terminated|failed|hung|entered)/i);
    const svcName = cleanFieldValue(inserts[0] || (svcMatch ? svcMatch[1] : ''), 100);
    applicationName = svcName || applicationName || 'Windows Service';
    normalizedCode = extractFirstHexCodeFromText(msg) || `SCM_${eventId}`;
  }
  // 8. Windows Update / Installer Failures
  else if (
    provLower.includes('windowsupdateclient') ||
    provLower.includes('msiinstaller') ||
    provLower.includes('wusa') ||
    chanLower.includes('windowsupdateclient') ||
    chanLower === 'setup'
  ) {
    category = 'update_install';
    severity = levelIsWarningOrInfo(opts.level) ? 'warning' : 'error';
    const kbMatch = msg.match(/\b(KB\d{6,8})\b/i);
    const hex = extractFirstHexCodeFromText(msg);
    normalizedCode = hex || (kbMatch ? `UPDATE_FAIL_${kbMatch[1].toUpperCase()}` : `UPDATE_EVENT_${eventId}`);
    applicationName = applicationName || (kbMatch ? `Windows Update ${kbMatch[1].toUpperCase()}` : prov);
  }
  // 9. Application Hang (Event ID 1002 / Application Hang)
  else if (provLower.includes('application hang') || eventId === 1002) {
    category = 'app_hang';
    severity = 'error';
    const hangAppMatch = msg.match(/The program\s+([^\s]+)\s+version\s+([^\s]+)\s+stopped interacting/i);
    applicationName = cleanFieldValue(inserts[0] || (hangAppMatch ? hangAppMatch[1] : applicationName), 100) || 'Hung Application';
    applicationVersion = cleanFieldValue(inserts[1] || (hangAppMatch ? hangAppMatch[2] : ''), 48);
    normalizedCode = extractFirstHexCodeFromText(msg) || 'APP_HANG_1002';
  }
  // 10. .NET Runtime Crash (Event ID 1026)
  else if (provLower.includes('.net runtime') || eventId === 1026) {
    category = 'app_crash';
    severity = 'error';
    const netAppMatch = msg.match(/Application:\s*([^\r\n]+)/i);
    const netExMatch = msg.match(/Exception Info:\s*([^\s\r\n:]+)/i);
    applicationName = cleanFieldValue(netAppMatch ? netAppMatch[1] : applicationName, 100) || '.NET Application';
    normalizedCode = extractFirstHexCodeFromText(msg) || (netExMatch ? `DOTNET_${cleanFieldValue(netExMatch[1], 48)}` : '0xe0434352');
    faultingModule = cleanFieldValue(netExMatch ? netExMatch[1] : '', 80);
  }
  // 11. Application Error (Event ID 1000) & Windows Error Reporting (Event ID 1001) & RAC Records
  else if (
    provLower.includes('application error') ||
    provLower.includes('windows error reporting') ||
    eventId === 1000 ||
    eventId === 1001 ||
    opts.sourceType === 'rac_record'
  ) {
    const parsed = extractAppCrashMetadataFromText(msg, inserts);
    const eventNameMatch = msg.match(/Event Name:\s*([^\r\n\s]+)/i);
    const evName = (eventNameMatch ? eventNameMatch[1] : '').toLowerCase();

    if (evName.includes('hang') || evName.includes('apphang')) {
      category = 'app_hang';
    } else if (evName.includes('bluescreen') || evName.includes('livekernelevent')) {
      category = 'os_bsod_power';
      severity = 'critical';
    } else if (/windowsupdate|wcp|cbs|update/i.test(evName) || /0x8007|0x8024|0x800f/i.test(parsed.exceptionCode || '')) {
      category = 'update_install';
    } else {
      category = 'app_crash';
    }

    // For WER Event 1001, P1 / P4 / P7 are sometimes embedded in message or inserts
    let werApp = '';
    let werMod = '';
    let werCode: string | null = null;
    if (eventId === 1001 || provLower.includes('error reporting')) {
      const p1 = msg.match(/P1:\s*([^\s\r\n]+)/i);
      const p4 = msg.match(/P4:\s*([^\s\r\n]+)/i);
      const p7 = msg.match(/P7:\s*(0x[0-9a-fA-F]{4,8}|[cCeE8][0-9a-fA-F]{7})/i);
      if (p1) werApp = cleanFieldValue(p1[1], 100);
      if (p4) werMod = cleanFieldValue(p4[1], 100);
      if (p7) werCode = normalizeHexCode(p7[1]);
      if (!werApp && inserts.length >= 6 && /^P/i.test(String(inserts[4] || '')) === false) {
        // Common WER bucket inserts: [0]=BucketId [1]=BucketType [2]=EventName [3]=Response [4]=CabId [5]=P1
        if (inserts[5] && /\.(exe|dll|sys)$/i.test(inserts[5])) werApp = cleanFieldValue(inserts[5], 100);
        if (inserts[8] && /\.(dll|sys|exe)$/i.test(inserts[8])) werMod = cleanFieldValue(inserts[8], 100);
        if (inserts[11]) werCode = normalizeHexCode(inserts[11]);
      }
    }

    applicationName = parsed.appName || werApp || applicationName || prov;
    applicationVersion = parsed.appVersion;
    faultingModule = parsed.faultingModule || werMod;
    moduleVersion = parsed.moduleVersion;
    faultOffset = parsed.faultOffset;
    normalizedCode =
      parsed.exceptionCode ||
      werCode ||
      extractFirstHexCodeFromText(msg) ||
      (evName ? `WER_${evName.toUpperCase().slice(0, 24)}` : `EVENT_${eventId || 'APP'}`);
  } else {
    // Generic fallback for any other captured error
    normalizedCode = extractFirstHexCodeFromText(msg) || `${prov.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 20)}_${eventId || 0}`;
    applicationName = applicationName || prov;
  }

  const ts = normalizeIsoTimestamp(opts.timestamp);
  if (!ts) return null;

  return {
    id: `${opts.sourceType}:${opts.recordId ?? 'x'}:${eventId}:${ts}`,
    timestamp: ts,
    sourceType: opts.sourceType,
    channel: opts.channel,
    provider: prov,
    eventId: Number.isFinite(eventId) ? eventId : null,
    recordId: opts.recordId ?? null,
    severity,
    category,
    normalizedCode,
    codeKind: classifyCodeKind(normalizedCode, Number.isFinite(eventId) ? eventId : null, opts.sourceType),
    applicationName: applicationName || 'Windows Component',
    faultingModule,
    faultOffset,
    moduleVersion,
    applicationVersion,
    message: msg.slice(0, 500),
  };
}

function levelIsWarningOrInfo(level: number | string | undefined): boolean {
  if (typeof level === 'number') return level >= 3;
  const s = String(level || '').toLowerCase();
  return s === 'warning' || s === 'warn' || s === 'info' || s === 'information' || s === '3' || s === '4';
}

function parseLinuxUnitEntry(u: RawLinuxFailedUnit, nowIso: string): HelpdeskReliabilityRawOccurrence | null {
  const unitName = cleanFieldValue(u.unit, 120);
  if (!unitName) return null;
  return {
    id: `linux_systemd:${unitName}`,
    timestamp: nowIso,
    sourceType: 'linux_systemd',
    channel: 'systemd',
    provider: unitName,
    eventId: null,
    recordId: null,
    severity: 'error',
    category: 'service_failure',
    normalizedCode: 'SYSTEMD_FAILED',
    codeKind: 'systemd_unit',
    applicationName: unitName,
    faultingModule: '',
    faultOffset: '',
    moduleVersion: '',
    applicationVersion: '',
    message: cleanFieldValue(u.description || `${unitName} (${u.active || 'failed'} / ${u.sub || 'failed'})`, 400),
  };
}

function parseLinuxJournalItem(item: RawLinuxJournalEntry, index: number): HelpdeskReliabilityRawOccurrence | null {
  const msg = String(item.message || '').replace(/\s+/g, ' ').trim();
  const unit = cleanFieldValue(item.unit || item.identifier || 'kernel', 100) || 'kernel';
  const prio = Number(item.priority ?? 3);
  const ts = normalizeIsoTimestamp(item.timeCreated);
  if (!msg || !ts) return null;

  let severity: HelpdeskReliabilitySeverity = prio <= 2 ? 'critical' : prio === 3 ? 'error' : 'warning';
  let category: HelpdeskReliabilityCategory = 'service_failure';
  let normalizedCode = '';
  let appName = unit;
  let faultingModule = '';

  const lower = msg.toLowerCase();
  if (/out of memory|oom-killer|invoked oom-killer|killed process \d+/i.test(msg)) {
    category = 'os_bsod_power';
    severity = 'critical';
    normalizedCode = 'OOM_KILLER';
    const mProc = msg.match(/killed process \d+\s*\(([^)]+)\)/i);
    if (mProc) appName = cleanFieldValue(mProc[1], 80) || appName;
  } else if (/kernel panic|unable to handle kernel|oops:|bug:\s+unable/i.test(msg)) {
    category = 'os_bsod_power';
    severity = 'critical';
    normalizedCode = 'KERNEL_PANIC';
    appName = 'Linux Kernel';
  } else if (/segfault at|sigsegv|general protection fault|traps:.*general protection/i.test(msg)) {
    category = 'app_crash';
    severity = 'error';
    normalizedCode = 'SIGSEGV';
    const mSeg = msg.match(/^([^\[\s:]+)\[\d+\]:\s*segfault.*?\bin\s+([^\s\[]+)/i) || msg.match(/traps:\s*([^\[\s]+)\[\d+\]/i);
    if (mSeg) {
      appName = cleanFieldValue(mSeg[1], 80) || appName;
      if (mSeg[2]) faultingModule = cleanFieldValue(mSeg[2], 80);
    }
  } else if (/sigabrt|aborted \(core dumped\)|process \d+ \([^)]+\) dumped core/i.test(msg)) {
    category = 'app_crash';
    severity = 'error';
    normalizedCode = 'SIGABRT';
    const mCore = msg.match(/process \d+ \(([^)]+)\) dumped core/i);
    if (mCore) appName = cleanFieldValue(mCore[1], 80) || appName;
  } else if (/i\/o error|ext4-fs error|xfs.*error|nvme.*error|blk_update_request|ata\d+\.\d+:.*error/i.test(msg)) {
    category = 'hardware_disk';
    severity = 'critical';
    normalizedCode = 'LINUX_DISK_IO';
  } else if (/mce:|hardware error|machine check events/i.test(msg)) {
    category = 'hardware_disk';
    severity = 'critical';
    normalizedCode = 'LINUX_MCE_HW';
  } else if (/(apt|dpkg|dnf|yum).*error|failed to fetch|broken packages/i.test(lower)) {
    category = 'update_install';
    severity = 'error';
    normalizedCode = 'PKG_UPDATE_ERR';
  } else {
    category = prio <= 2 ? 'os_bsod_power' : 'service_failure';
    const cleanUnitSlug = unit.replace(/\.service$/i, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 20) || 'SYS';
    normalizedCode = prio <= 2 ? `JOURNAL_CRIT_${cleanUnitSlug}` : `JOURNAL_ERR_${cleanUnitSlug}`;
  }

  return {
    id: `linux_journal:${index}:${ts}`,
    timestamp: ts,
    sourceType: 'linux_journal',
    channel: 'journalctl',
    provider: unit,
    eventId: null,
    recordId: index,
    severity,
    category,
    normalizedCode,
    codeKind: classifyCodeKind(normalizedCode, null, 'linux_journal'),
    applicationName: appName,
    faultingModule,
    faultOffset: '',
    moduleVersion: '',
    applicationVersion: '',
    message: msg.slice(0, 500),
  };
}

function deduplicateOccurrences(items: HelpdeskReliabilityRawOccurrence[]): HelpdeskReliabilityRawOccurrence[] {
  const byBucket = new Map<string, HelpdeskReliabilityRawOccurrence>();
  for (const item of items) {
    const tsMs = Date.parse(item.timestamp);
    // Bucket within 3 seconds so WMI RAC records and WinEvent copies of the exact same crash coalesce cleanly
    const secBucket = Number.isNaN(tsMs) ? item.timestamp : String(Math.floor(tsMs / 3000));
    const key = `${secBucket}::${item.normalizedCode}::${item.applicationName.toLowerCase()}`;
    const existing = byBucket.get(key);
    if (!existing) {
      byBucket.set(key, item);
      continue;
    }
    // Keep the one with richer diagnostics metadata (faulting module / offset / event channel)
    const existingScore =
      (existing.faultingModule ? 2 : 0) +
      (existing.faultOffset ? 1 : 0) +
      (existing.sourceType !== 'rac_record' ? 1 : 0) +
      SEVERITY_RANK[existing.severity];
    const nextScore =
      (item.faultingModule ? 2 : 0) +
      (item.faultOffset ? 1 : 0) +
      (item.sourceType !== 'rac_record' ? 1 : 0) +
      SEVERITY_RANK[item.severity];
    if (nextScore > existingScore) {
      byBucket.set(key, {
        ...item,
        faultingModule: item.faultingModule || existing.faultingModule,
        faultOffset: item.faultOffset || existing.faultOffset,
        moduleVersion: item.moduleVersion || existing.moduleVersion,
        applicationVersion: item.applicationVersion || existing.applicationVersion,
      });
    }
  }
  return Array.from(byBucket.values()).sort((a, b) => {
    const ta = Date.parse(a.timestamp) || 0;
    const tb = Date.parse(b.timestamp) || 0;
    return tb - ta;
  });
}

function buildGroupedErrors(
  occurrences: HelpdeskReliabilityRawOccurrence[],
  osFamily: 'windows' | 'linux'
): HelpdeskReliabilityGroupedError[] {
  const groups = new Map<
    string,
    {
      normalizedCode: string;
      codeKind: HelpdeskReliabilityCodeKind;
      category: HelpdeskReliabilityCategory;
      severity: HelpdeskReliabilitySeverity;
      culpritApp: string;
      faultingModule: string;
      providers: Set<string>;
      eventIds: Set<number>;
      occurrences: HelpdeskReliabilityRawOccurrence[];
      firstSeen: string;
      latestTimestamp: string;
      sampleMessage: string;
    }
  >();

  for (const occ of occurrences) {
    const appKey = occ.applicationName.toLowerCase();
    const modKey = occ.faultingModule ? occ.faultingModule.toLowerCase() : '';
    const groupKey = `${occ.normalizedCode}::${appKey}::${modKey}`;
    const existing = groups.get(groupKey);
    if (!existing) {
      groups.set(groupKey, {
        normalizedCode: occ.normalizedCode,
        codeKind: occ.codeKind,
        category: occ.category,
        severity: occ.severity,
        culpritApp: occ.applicationName,
        faultingModule: occ.faultingModule,
        providers: new Set(occ.provider ? [occ.provider] : []),
        eventIds: new Set(occ.eventId !== null ? [occ.eventId] : []),
        occurrences: [occ],
        firstSeen: occ.timestamp,
        latestTimestamp: occ.timestamp,
        sampleMessage: occ.message,
      });
      continue;
    }

    if (SEVERITY_RANK[occ.severity] > SEVERITY_RANK[existing.severity]) {
      existing.severity = occ.severity;
    }
    if (occ.provider) existing.providers.add(occ.provider);
    if (occ.eventId !== null) existing.eventIds.add(occ.eventId);
    if (occ.timestamp < existing.firstSeen) existing.firstSeen = occ.timestamp;
    if (occ.timestamp > existing.latestTimestamp) {
      existing.latestTimestamp = occ.timestamp;
      if (occ.message) existing.sampleMessage = occ.message;
    }
    if (existing.occurrences.length < 15) {
      existing.occurrences.push(occ);
    }
  }

  return Array.from(groups.entries())
    .map(([groupKey, g]) => {
      const providers = Array.from(g.providers);
      const eventIds = Array.from(g.eventIds);
      return {
        groupKey,
        normalizedCode: g.normalizedCode,
        codeKind: g.codeKind,
        category: g.category,
        severity: g.severity,
        culpritApp: g.culpritApp,
        faultingModule: g.faultingModule,
        providers,
        eventIds,
        count: occurrences.filter(
          (o) =>
            `${o.normalizedCode}::${o.applicationName.toLowerCase()}::${o.faultingModule ? o.faultingModule.toLowerCase() : ''}` ===
            groupKey
        ).length,
        firstSeen: g.firstSeen,
        latestTimestamp: g.latestTimestamp,
        sampleMessage: g.sampleMessage,
        occurrences: g.occurrences,
        advice: resolveReliabilityCodeAdvice({
          normalizedCode: g.normalizedCode,
          codeKind: g.codeKind,
          category: g.category,
          severity: g.severity,
          culpritApp: g.culpritApp,
          faultingModule: g.faultingModule,
          providers,
          eventIds,
          sampleMessage: g.sampleMessage,
          osFamily,
        }),
      };
    })
    .sort((a, b) => {
      const sevDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
      if (sevDiff !== 0) return sevDiff;
      const cntDiff = b.count - a.count;
      if (cntDiff !== 0) return cntDiff;
      return (Date.parse(b.latestTimestamp) || 0) - (Date.parse(a.latestTimestamp) || 0);
    });
}

function buildDailyTrend(
  osFamily: 'windows' | 'linux',
  racMetrics: RawWinStabilityDay[],
  occurrences: HelpdeskReliabilityRawOccurrence[],
  periodDays: number
): HelpdeskReliabilityDailyPoint[] {
  const byDay = new Map<string, HelpdeskReliabilityDailyPoint>();

  // Seed with RAC WMI daily stability metrics when present
  for (const row of racMetrics) {
    const dk = extractDateKey(row.date);
    if (!dk) continue;
    const rawIdx = typeof row.index === 'number' && Number.isFinite(row.index) ? row.index : null;
    const bounded = rawIdx !== null ? Math.round(Math.max(1, Math.min(10, rawIdx)) * 100) / 100 : null;
    const prev = byDay.get(dk);
    if (!prev || bounded !== null) {
      byDay.set(dk, {
        date: dk,
        stabilityIndex: bounded,
        eventCount: prev?.eventCount ?? 0,
        criticalCount: prev?.criticalCount ?? 0,
        crashCount: prev?.crashCount ?? 0,
        hangCount: prev?.hangCount ?? 0,
        updateFailCount: prev?.updateFailCount ?? 0,
        warningCount: prev?.warningCount ?? 0,
        source: 'rac_wmi',
      });
    }
  }

  for (const occ of occurrences) {
    const dk = extractDateKey(occ.timestamp);
    if (!dk) continue;
    const cur = byDay.get(dk) || {
      date: dk,
      stabilityIndex: null,
      eventCount: 0,
      criticalCount: 0,
      crashCount: 0,
      hangCount: 0,
      updateFailCount: 0,
      warningCount: 0,
      source: osFamily === 'linux' ? ('linux_journal' as const) : ('event_derived' as const),
    };
    cur.eventCount += 1;
    if (occ.severity === 'critical') cur.criticalCount += 1;
    if (occ.severity === 'warning') cur.warningCount += 1;
    if (occ.category === 'app_crash') cur.crashCount += 1;
    if (occ.category === 'app_hang') cur.hangCount += 1;
    if (occ.category === 'update_install') cur.updateFailCount += 1;
    byDay.set(dk, cur);
  }

  return Array.from(byDay.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-Math.max(14, Math.min(30, periodDays || 30)));
}

export function parseReliabilityTelemetry(payload: RawReliabilityPayload): HelpdeskReliabilityAnalysis {
  const collectedAt = new Date().toISOString();
  const periodDays = Math.max(7, Math.min(30, Number(payload.periodDays) || 30));

  if (payload.osFamily === 'linux') {
    const rawUnits = Array.isArray(payload.failedUnits) ? payload.failedUnits : [];
    const rawJournal = Array.isArray(payload.journalEntries) ? payload.journalEntries : [];

    const occurrences: HelpdeskReliabilityRawOccurrence[] = [];
    for (const u of rawUnits) {
      const occ = parseLinuxUnitEntry(u, collectedAt);
      if (occ) occurrences.push(occ);
    }
    rawJournal.forEach((j, idx) => {
      const occ = parseLinuxJournalItem(j, idx + 1);
      if (occ) occurrences.push(occ);
    });

    const deduped = deduplicateOccurrences(occurrences);
    const groupedErrors = buildGroupedErrors(deduped, 'linux');
    const dailyTrend = buildDailyTrend('linux', [], deduped, periodDays);

    const summaryCounts = {
      totalEvents: deduped.length,
      uniqueErrorCodes: groupedErrors.length,
      appCrashes: deduped.filter((o) => o.category === 'app_crash').length,
      appHangs: deduped.filter((o) => o.category === 'app_hang').length,
      osBsodPower: deduped.filter((o) => o.category === 'os_bsod_power').length,
      hardwareDisk: deduped.filter((o) => o.category === 'hardware_disk').length,
      updateInstall: deduped.filter((o) => o.category === 'update_install').length,
      serviceFailures: deduped.filter((o) => o.category === 'service_failure').length,
      criticalCount: deduped.filter((o) => o.severity === 'critical').length,
      errorCount: deduped.filter((o) => o.severity === 'error').length,
      warningCount: deduped.filter((o) => o.severity === 'warning').length,
    };

    return {
      osFamily: 'linux',
      racStatus: 'linux_journal',
      racScheduledTaskEnabled: null,
      racMetricsAvailable: false,
      currentStabilityIndex: null,
      previousStabilityIndex: null,
      stabilityDelta: null,
      lowestStabilityIndex: null,
      periodDays,
      collectedAt,
      summaryCounts,
      crashDumps: {
        minidumpCount: 0,
        latestDumpAt: null,
        memoryDumpExists: false,
        memoryDumpSizeMb: null,
        memoryDumpAt: null,
        crashDumpSetting: null,
        files: [],
      },
      failedSystemdUnits: rawUnits,
      dailyTrend,
      groupedErrors,
      recentEvents: deduped.slice(0, 60),
      noteEn:
        deduped.length === 0
          ? 'No failed systemd units or critical/error journal entries (OOM/Segfault/I-O/Panic) detected in the inspected window.'
          : `Collected ${deduped.length} real reliability events from systemd and journalctl across ${groupedErrors.length} distinct error signature(s).`,
      noteFa:
        deduped.length === 0
          ? 'در بازه بررسی‌شده هیچ سرویس متوقف‌شده systemd یا خطای بحرانی/کرش در journalctl لینوکس یافت نشد.'
          : `${deduped.length} رویداد واقعی پایداری از systemd و journalctl در قالب ${groupedErrors.length} الگوی خطای مجزا استخراج شد.`,
    };
  }

  // Windows path
  const rawMetrics = Array.isArray(payload.racMetrics) ? payload.racMetrics : [];
  const rawRacRecords = Array.isArray(payload.racRecords) ? payload.racRecords : [];
  const rawEvents = Array.isArray(payload.events) ? payload.events : [];

  const occurrences: HelpdeskReliabilityRawOccurrence[] = [];

  for (let i = 0; i < rawRacRecords.length; i++) {
    const rec = rawRacRecords[i];
    const occ = parseWindowsEventOrRac({
      id: `rac:${rec.recordNumber ?? i}`,
      sourceType: 'rac_record',
      channel: 'ReliabilityMonitor',
      provider: String(rec.sourceName || 'Windows Reliability Monitor'),
      rawEventId: Number(rec.eventId || 0),
      recordId: typeof rec.recordNumber === 'number' ? rec.recordNumber : null,
      timestamp: String(rec.timeGenerated || ''),
      message: String(rec.message || ''),
      inserts: rec.insertionStrings,
      productName: rec.productName,
    });
    if (occ) occurrences.push(occ);
  }

  for (let i = 0; i < rawEvents.length; i++) {
    const ev = rawEvents[i];
    const ch = String(ev.channel || 'System');
    const chLower = ch.toLowerCase();
    const sourceType: HelpdeskReliabilityEventSource = chLower.includes('application')
      ? 'win_event_application'
      : chLower.includes('windowsupdate')
      ? 'win_event_wu'
      : chLower === 'setup'
      ? 'win_event_setup'
      : 'win_event_system';
    const occ = parseWindowsEventOrRac({
      id: `${sourceType}:${ev.recordId ?? i}`,
      sourceType,
      channel: ch,
      provider: String(ev.provider || ch),
      rawEventId: Number(ev.eventId || 0),
      recordId: typeof ev.recordId === 'number' ? ev.recordId : null,
      timestamp: String(ev.timeCreated || ''),
      level: ev.level,
      message: String(ev.message || ''),
      inserts: ev.properties,
      bugcheckCodeRaw: ev.bugcheckCodeRaw,
    });
    if (occ) occurrences.push(occ);
  }

  const deduped = deduplicateOccurrences(occurrences);
  const groupedErrors = buildGroupedErrors(deduped, 'windows');
  const dailyTrend = buildDailyTrend('windows', rawMetrics, deduped, periodDays);

  const racNumericPoints = dailyTrend
    .map((d) => d.stabilityIndex)
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  const racMetricsAvailable = racNumericPoints.length > 0;
  const currentStabilityIndex = racMetricsAvailable ? racNumericPoints[racNumericPoints.length - 1] : null;
  const previousStabilityIndex =
    racNumericPoints.length >= 2 ? racNumericPoints[racNumericPoints.length - 2] : null;
  const stabilityDelta =
    currentStabilityIndex !== null && previousStabilityIndex !== null
      ? Math.round((currentStabilityIndex - previousStabilityIndex) * 100) / 100
      : null;
  const lowestStabilityIndex = racMetricsAvailable ? Math.min(...racNumericPoints) : null;

  const racStatus: HelpdeskReliabilityRacStatus = racMetricsAvailable
    ? 'active'
    : 'empty_or_disabled';

  const summaryCounts = {
    totalEvents: deduped.length,
    uniqueErrorCodes: groupedErrors.length,
    appCrashes: deduped.filter((o) => o.category === 'app_crash').length,
    appHangs: deduped.filter((o) => o.category === 'app_hang').length,
    osBsodPower: deduped.filter((o) => o.category === 'os_bsod_power').length,
    hardwareDisk: deduped.filter((o) => o.category === 'hardware_disk').length,
    updateInstall: deduped.filter((o) => o.category === 'update_install').length,
    serviceFailures: deduped.filter((o) => o.category === 'service_failure').length,
    criticalCount: deduped.filter((o) => o.severity === 'critical').length,
    errorCount: deduped.filter((o) => o.severity === 'error').length,
    warningCount: deduped.filter((o) => o.severity === 'warning').length,
  };

  const cd = payload.crashDumps || {};
  const dumpFiles = Array.isArray(cd.files)
    ? cd.files.slice(0, 15).map((f) => ({
        fileName: String(f.fileName || ''),
        fullPath: String(f.fullPath || ''),
        sizeKb: Number(f.sizeKb || 0),
        modifiedAt: normalizeIsoTimestamp(f.modifiedAt),
      }))
    : [];

  let noteEn = '';
  let noteFa = '';
  if (racMetricsAvailable) {
    noteEn = `Live Windows Reliability Monitor (RAC) index is ${currentStabilityIndex}/10 across ${racNumericPoints.length} measured day(s), merged with Windows Event Logs (${deduped.length} real events).`;
    noteFa = `شاخص زنده قابلیت اطمینان ویندوز (RAC) برابر ${currentStabilityIndex} از ۱۰ در ${racNumericPoints.length} روز ثبت‌شده است و با لاگ‌های واقعی ویندوز (${deduped.length} رویداد) ترکیب شد.`;
  } else {
    noteEn = `Windows Reliability Monitor (RAC) WMI history is empty or disabled on this host; showing authentic crash/error telemetry directly from Windows Event Logs (${deduped.length} real events).`;
    noteFa = `سرویس/تاریخچه Reliability Monitor (RAC) روی این سیستم غیرفعال یا خالی است؛ خطاها مستقیماً از لاگ‌های واقعی ویندوز (${deduped.length} رویداد) استخراج شدند.`;
  }

  return {
    osFamily: 'windows',
    racStatus,
    racScheduledTaskEnabled:
      typeof payload.racTaskEnabled === 'boolean' ? payload.racTaskEnabled : null,
    racMetricsAvailable,
    currentStabilityIndex,
    previousStabilityIndex,
    stabilityDelta,
    lowestStabilityIndex,
    periodDays,
    collectedAt,
    summaryCounts,
    crashDumps: {
      minidumpCount: Number(cd.minidumpCount || dumpFiles.length || 0),
      latestDumpAt: cd.latestDumpAt ? normalizeIsoTimestamp(cd.latestDumpAt) : dumpFiles[0]?.modifiedAt || null,
      memoryDumpExists: Boolean(cd.memoryDumpExists),
      memoryDumpSizeMb: typeof cd.memoryDumpSizeMb === 'number' ? cd.memoryDumpSizeMb : null,
      memoryDumpAt: cd.memoryDumpAt ? normalizeIsoTimestamp(cd.memoryDumpAt) : null,
      crashDumpSetting: typeof cd.crashDumpSetting === 'number' ? cd.crashDumpSetting : null,
      files: dumpFiles,
    },
    failedSystemdUnits: [],
    dailyTrend,
    groupedErrors,
    recentEvents: deduped.slice(0, 60),
    noteEn,
    noteFa,
  };
}
