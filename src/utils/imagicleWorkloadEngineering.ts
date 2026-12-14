import type {
  ImagicleDepartmentSummary,
  ImagicleOverviewSnapshot,
  ImagicleUserSummary,
} from '../services/api';
import { formatImagicleDateKeyInTimeZone } from './imagicleTimeZone';

export type ImagicleWorkDaysBasis = 'active_call_days' | 'calendar_days' | 'custom';

export interface ImagicleWorkloadConfig {
  /** Standard working hours per shift/day (e.g., 8h standard, 7.33h, 9h). */
  hoursPerWorkDay: number;
  /** How working days in the selected report range are determined. */
  workDaysBasis: ImagicleWorkDaysBasis;
  /** Manual working days count when workDaysBasis === 'custom'. */
  customWorkDays: number;
  /** After-Call Work / wrap-up handling overhead seconds per answered call (0 = pure talk time). */
  acwSecondsPerCall: number;
  /** Target sustainable voice occupancy % for practical FTE sizing (e.g. 80% vs 100% raw math). */
  occupancyPct: number;
}

export const DEFAULT_IMAGICLE_WORKLOAD_CONFIG: ImagicleWorkloadConfig = {
  hoursPerWorkDay: 8,
  workDaysBasis: 'active_call_days',
  customWorkDays: 22,
  acwSecondsPerCall: 0,
  occupancyPct: 80,
};

export interface ImagicleWorkloadCategoryShare {
  key: 'internal' | 'external_outbound' | 'external_inbound';
  calls: number;
  answeredCalls: number;
  pureTalkSec: number;
  effectiveHours: number;
  personDays: number;
  sharePct: number;
}

export interface ImagicleDepartmentWorkloadRow {
  department: string;
  userCount: number;
  totalCalls: number;
  answeredCalls: number;
  pureTalkSec: number;
  pureTalkHours: number;
  effectivePersonHours: number;
  personDays: number;
  rawFte100: number;
  engineeredFte: number;
  avgHoursPerStaff: number;
  sharePct: number;
}

export interface ImagicleUserWorkloadRow {
  key: string;
  displayName: string;
  primaryExtension: string;
  department: string;
  totalCalls: number;
  handledCalls: number;
  pureTalkSec: number;
  effectivePersonHours: number;
  personDays: number;
  dailyAvgHours: number;
  shiftSharePct: number;
}

export interface ImagicleWorkloadAnalysis {
  config: ImagicleWorkloadConfig;
  calendarDays: number;
  activeCallDays: number;
  effectiveWorkDays: number;
  hasDailyActivityData: boolean;
  totalCalls: number;
  answeredCalls: number;
  missedCalls: number;
  activeUsersCount: number;
  pureTalkSec: number;
  pureTalkHours: number;
  acwTotalSec: number;
  acwHours: number;
  effectiveTotalSec: number;
  effectivePersonHours: number;
  personDays: number;
  capacityHoursPerFte: number;
  rawFte100: number;
  engineeredFte: number;
  avgPersonHoursPerActiveUser: number;
  avgDailyHoursPerActiveUser: number;
  avgUserShiftSharePct: number;
  avgEffectiveMinutesPerAnsweredCall: number;
  participantTalkHours: number;
  hasExactCategoryBreakdown: boolean;
  categoryBreakdown: ImagicleWorkloadCategoryShare[];
  departmentRows: ImagicleDepartmentWorkloadRow[];
  userRows: ImagicleUserWorkloadRow[];
}

export function clampWorkloadConfig(
  raw: Partial<ImagicleWorkloadConfig>
): ImagicleWorkloadConfig {
  const hoursRaw = Number(raw.hoursPerWorkDay);
  const hoursPerWorkDay = Number.isFinite(hoursRaw)
    ? Math.min(24, Math.max(1, Math.round(hoursRaw * 100) / 100))
    : DEFAULT_IMAGICLE_WORKLOAD_CONFIG.hoursPerWorkDay;

  const workDaysBasis: ImagicleWorkDaysBasis =
    raw.workDaysBasis === 'calendar_days' || raw.workDaysBasis === 'custom'
      ? raw.workDaysBasis
      : 'active_call_days';

  const customDaysRaw = Number(raw.customWorkDays);
  const customWorkDays = Number.isFinite(customDaysRaw)
    ? Math.min(3650, Math.max(1, Math.round(customDaysRaw)))
    : DEFAULT_IMAGICLE_WORKLOAD_CONFIG.customWorkDays;

  const acwRaw = Number(raw.acwSecondsPerCall);
  const acwSecondsPerCall = Number.isFinite(acwRaw)
    ? Math.min(600, Math.max(0, Math.round(acwRaw)))
    : DEFAULT_IMAGICLE_WORKLOAD_CONFIG.acwSecondsPerCall;

  const occRaw = Number(raw.occupancyPct);
  const occupancyPct = Number.isFinite(occRaw)
    ? Math.min(100, Math.max(20, Math.round(occRaw)))
    : DEFAULT_IMAGICLE_WORKLOAD_CONFIG.occupancyPct;

  return {
    hoursPerWorkDay,
    workDaysBasis,
    customWorkDays,
    acwSecondsPerCall,
    occupancyPct,
  };
}

function parseYmdToUtcDayMs(ymd: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return null;
  return Date.UTC(y, mo - 1, d, 0, 0, 0, 0);
}

export function computeImagicleCalendarDays(snapshot: ImagicleOverviewSnapshot): number {
  const fromKey = formatImagicleDateKeyInTimeZone(
    snapshot.fromIso,
    snapshot.serverTimeZone,
    snapshot.serverUtcOffsetMinutes
  );
  const toKey = formatImagicleDateKeyInTimeZone(
    snapshot.toIso,
    snapshot.serverTimeZone,
    snapshot.serverUtcOffsetMinutes
  );

  const fromUtc = parseYmdToUtcDayMs(fromKey);
  const toUtc = parseYmdToUtcDayMs(toKey);
  if (fromUtc !== null && toUtc !== null && toUtc >= fromUtc) {
    return Math.max(1, Math.round((toUtc - fromUtc) / 86_400_000) + 1);
  }

  const fromMs = Date.parse(snapshot.fromIso);
  const toMs = Date.parse(snapshot.toIso);
  if (Number.isFinite(fromMs) && Number.isFinite(toMs) && toMs >= fromMs) {
    return Math.max(1, Math.ceil((toMs - fromMs) / 86_400_000));
  }
  return 1;
}

export function computeImagicleWorkloadAnalysis(
  snapshot: ImagicleOverviewSnapshot,
  rawConfig: Partial<ImagicleWorkloadConfig>
): ImagicleWorkloadAnalysis {
  const config = clampWorkloadConfig(rawConfig);
  const calendarDays = computeImagicleCalendarDays(snapshot);
  const hasDailyActivityData =
    !snapshot.isSummaryOnly &&
    Array.isArray(snapshot.dailyTrend) &&
    snapshot.dailyTrend.some((d) => d.totalCalls > 0);
  const activeCallDays = hasDailyActivityData
    ? Math.max(1, snapshot.dailyTrend.filter((d) => d.totalCalls > 0).length)
    : calendarDays;

  const effectiveWorkDays =
    config.workDaysBasis === 'calendar_days'
      ? calendarDays
      : config.workDaysBasis === 'custom'
      ? config.customWorkDays
      : activeCallDays;

  const totalCalls = Math.max(0, Number(snapshot.summary.totalCalls) || 0);
  const answeredCalls = Math.max(0, Number(snapshot.summary.answeredCalls) || 0);
  const missedCalls = Math.max(0, Number(snapshot.summary.missedCalls) || 0);
  const activeUsersList = snapshot.users.filter((u) => u.totalCalls > 0);
  const activeUsersCount =
    activeUsersList.length > 0
      ? activeUsersList.length
      : Math.max(0, Number(snapshot.summary.uniqueUsersCount) || 0);

  const pureTalkSec = Math.max(0, Number(snapshot.summary.totalDurationSec) || 0);
  const pureTalkHours = pureTalkSec / 3600;
  const acwTotalSec = answeredCalls * config.acwSecondsPerCall;
  const acwHours = acwTotalSec / 3600;
  const effectiveTotalSec = pureTalkSec + acwTotalSec;
  const effectivePersonHours = effectiveTotalSec / 3600;
  const personDays = effectivePersonHours / config.hoursPerWorkDay;

  const capacityHoursPerFte = effectiveWorkDays * config.hoursPerWorkDay;
  const rawFte100 = capacityHoursPerFte > 0 ? effectivePersonHours / capacityHoursPerFte : 0;
  const occRatio = config.occupancyPct / 100;
  const engineeredFte = occRatio > 0 ? rawFte100 / occRatio : rawFte100;

  const avgPersonHoursPerActiveUser =
    activeUsersCount > 0 ? effectivePersonHours / activeUsersCount : 0;
  const avgDailyHoursPerActiveUser =
    activeUsersCount > 0 && effectiveWorkDays > 0
      ? effectivePersonHours / (activeUsersCount * effectiveWorkDays)
      : 0;
  const avgUserShiftSharePct =
    config.hoursPerWorkDay > 0
      ? Math.min(999.9, (avgDailyHoursPerActiveUser / config.hoursPerWorkDay) * 100)
      : 0;
  const avgEffectiveMinutesPerAnsweredCall =
    answeredCalls > 0 ? effectiveTotalSec / answeredCalls / 60 : 0;

  // Sum of per-extension talk hours (reflects both parties on internal calls)
  const participantTalkSec = snapshot.users.reduce(
    (sum, u) => sum + Math.max(0, Number(u.totalDurationSec) || 0),
    0
  );
  const participantTalkHours = participantTalkSec / 3600;

  // Exact per-category talk duration breakdown (strictly only when full CDR set is present)
  const hasExactCategoryBreakdown = Boolean(
    !snapshot.isSummaryOnly &&
      snapshot.recentCalls.length > 0 &&
      snapshot.recentCalls.length >= totalCalls
  );

  const categoryBreakdown: ImagicleWorkloadCategoryShare[] = [];
  if (hasExactCategoryBreakdown) {
    const acc: Record<
      'internal' | 'external_outbound' | 'external_inbound',
      { calls: number; answeredCalls: number; pureTalkSec: number }
    > = {
      internal: { calls: 0, answeredCalls: 0, pureTalkSec: 0 },
      external_outbound: { calls: 0, answeredCalls: 0, pureTalkSec: 0 },
      external_inbound: { calls: 0, answeredCalls: 0, pureTalkSec: 0 },
    };

    for (const c of snapshot.recentCalls) {
      const bucketKey: 'internal' | 'external_outbound' | 'external_inbound' =
        c.scope === 'internal'
          ? 'internal'
          : c.direction === 'outbound'
          ? 'external_outbound'
          : 'external_inbound';
      const bucket = acc[bucketKey];
      bucket.calls += 1;
      if (c.status === 'answered') bucket.answeredCalls += 1;
      bucket.pureTalkSec += Math.max(0, Number(c.durationSec) || 0);
    }

    const keys: Array<'internal' | 'external_outbound' | 'external_inbound'> = [
      'external_inbound',
      'external_outbound',
      'internal',
    ];
    for (const key of keys) {
      const item = acc[key];
      const catEffectiveSec = item.pureTalkSec + item.answeredCalls * config.acwSecondsPerCall;
      const effectiveHours = catEffectiveSec / 3600;
      const sharePct =
        effectivePersonHours > 0
          ? Math.round((effectiveHours / effectivePersonHours) * 1000) / 10
          : 0;
      categoryBreakdown.push({
        key,
        calls: item.calls,
        answeredCalls: item.answeredCalls,
        pureTalkSec: item.pureTalkSec,
        effectiveHours,
        personDays: effectiveHours / config.hoursPerWorkDay,
        sharePct,
      });
    }
  }

  // Per-department person-hours & FTE breakdown
  const deptTotalEffHoursSum = snapshot.departmentStats.reduce((sum, d: ImagicleDepartmentSummary) => {
    const sec =
      Math.max(0, Number(d.totalDurationSec) || 0) +
      Math.max(0, Number(d.answeredCalls) || 0) * config.acwSecondsPerCall;
    return sum + sec / 3600;
  }, 0);

  const departmentRows: ImagicleDepartmentWorkloadRow[] = snapshot.departmentStats
    .map((d: ImagicleDepartmentSummary) => {
      const dPureSec = Math.max(0, Number(d.totalDurationSec) || 0);
      const dAnswered = Math.max(0, Number(d.answeredCalls) || 0);
      const dEffSec = dPureSec + dAnswered * config.acwSecondsPerCall;
      const dEffHours = dEffSec / 3600;
      const dPersonDays = dEffHours / config.hoursPerWorkDay;
      const dRawFte = capacityHoursPerFte > 0 ? dEffHours / capacityHoursPerFte : 0;
      const dEngFte = occRatio > 0 ? dRawFte / occRatio : dRawFte;
      const staff = Math.max(0, Number(d.userCount) || 0);
      const avgHoursPerStaff = staff > 0 ? dEffHours / staff : 0;
      const denom = deptTotalEffHoursSum > 0 ? deptTotalEffHoursSum : effectivePersonHours;
      const sharePct = denom > 0 ? Math.round((dEffHours / denom) * 1000) / 10 : 0;

      return {
        department: d.department,
        userCount: staff,
        totalCalls: d.totalCalls,
        answeredCalls: dAnswered,
        pureTalkSec: dPureSec,
        pureTalkHours: dPureSec / 3600,
        effectivePersonHours: dEffHours,
        personDays: dPersonDays,
        rawFte100: dRawFte,
        engineeredFte: dEngFte,
        avgHoursPerStaff,
        sharePct,
      };
    })
    .sort(
      (a, b) =>
        b.effectivePersonHours - a.effectivePersonHours ||
        b.totalCalls - a.totalCalls ||
        a.department.localeCompare(b.department)
    );

  // Per-user person-hours breakdown (top active users in current scope)
  const userRows: ImagicleUserWorkloadRow[] = activeUsersList
    .map((u: ImagicleUserSummary) => {
      const uPureSec = Math.max(0, Number(u.totalDurationSec) || 0);
      const handledCalls =
        Math.max(0, Number(u.answeredInboundCalls) || 0) +
        Math.max(0, Number(u.outboundCalls) || 0);
      const uEffSec = uPureSec + handledCalls * config.acwSecondsPerCall;
      const uEffHours = uEffSec / 3600;
      const uPersonDays = uEffHours / config.hoursPerWorkDay;
      const dailyAvgHours = effectiveWorkDays > 0 ? uEffHours / effectiveWorkDays : 0;
      const shiftSharePct =
        config.hoursPerWorkDay > 0
          ? Math.min(999.9, Math.round(((dailyAvgHours / config.hoursPerWorkDay) * 100) * 10) / 10)
          : 0;

      return {
        key: u.key,
        displayName: u.displayName,
        primaryExtension: u.primaryExtension,
        department: u.department,
        totalCalls: u.totalCalls,
        handledCalls,
        pureTalkSec: uPureSec,
        effectivePersonHours: uEffHours,
        personDays: uPersonDays,
        dailyAvgHours,
        shiftSharePct,
      };
    })
    .sort(
      (a, b) =>
        b.effectivePersonHours - a.effectivePersonHours ||
        b.totalCalls - a.totalCalls ||
        a.displayName.localeCompare(b.displayName)
    );

  return {
    config,
    calendarDays,
    activeCallDays,
    effectiveWorkDays,
    hasDailyActivityData,
    totalCalls,
    answeredCalls,
    missedCalls,
    activeUsersCount,
    pureTalkSec,
    pureTalkHours,
    acwTotalSec,
    acwHours,
    effectiveTotalSec,
    effectivePersonHours,
    personDays,
    capacityHoursPerFte,
    rawFte100,
    engineeredFte,
    avgPersonHoursPerActiveUser,
    avgDailyHoursPerActiveUser,
    avgUserShiftSharePct,
    avgEffectiveMinutesPerAnsweredCall,
    participantTalkHours,
    hasExactCategoryBreakdown,
    categoryBreakdown,
    departmentRows,
    userRows,
  };
}
