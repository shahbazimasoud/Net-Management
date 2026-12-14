import type {
  ImagicleCallRecord,
  ImagicleDailyPoint,
  ImagicleDepartmentSummary,
  ImagicleDurationBucket,
  ImagicleDurationBucketDetailPayload,
  ImagicleDurationBucketKey,
  ImagicleDurationBucketUserRow,
  ImagicleExternalNumberDetailPayload,
  ImagicleExternalNumberStat,
  ImagicleHourBucketDetailPayload,
  ImagicleHourlyPoint,
  ImagicleOverviewSnapshot,
  ImagicleUserSummary,
  ImagicleWeekdayPoint,
  ImagicleWeeklyPoint,
} from '../services/api';
import type {
  ImagicleDirectionFilter,
  ImagicleStatusFilter,
} from '../services/imagicleSessionCache';
import {
  getIsoWeekInfoInTimeZone,
  getZonedDateParts,
} from './imagicleTimeZone';

export interface ImagicleClientFilters {
  department: string;
  direction: ImagicleDirectionFilter;
  status: ImagicleStatusFilter;
  q: string;
}

export function matchesImagicleUserSearch(u: ImagicleUserSummary, term: string): boolean {
  return (
    u.displayName.toLowerCase().includes(term) ||
    u.username.toLowerCase().includes(term) ||
    u.primaryExtension.toLowerCase().includes(term) ||
    u.department.toLowerCase().includes(term) ||
    u.extensions.some((ex) => ex.toLowerCase().includes(term))
  );
}

function looksLikeInternalExtension(
  num: string,
  knownExtSet: Set<string>
): boolean {
  const clean = String(num || '').trim();
  if (!clean || clean === 'Unknown') return false;
  if (knownExtSet.has(clean.toLowerCase())) return true;
  if (/^\d{2,6}$/.test(clean) && !clean.startsWith('0')) return true;
  return false;
}

export function computeFilteredImagicleSnapshotClient(
  base: ImagicleOverviewSnapshot,
  filters: ImagicleClientFilters
): ImagicleOverviewSnapshot {
  const dept = String(filters.department || '').trim();
  const dir = filters.direction || 'all';
  const st = filters.status || 'all';
  const qLower = String(filters.q || '').trim().toLowerCase();

  if (!dept && dir === 'all' && st === 'all' && !qLower) {
    return base;
  }

  // Summary-only SOAP mode (no per-call CDR rows)
  if (base.isSummaryOnly && base.recentCalls.length === 0) {
    let fUsers = base.users.filter((u) => {
      if (dept && u.department !== dept) return false;
      if (qLower && !matchesImagicleUserSearch(u, qLower)) return false;
      return true;
    });
    let fDepts = base.departmentStats.filter((d) => {
      if (dept && d.department !== dept) return false;
      if (
        qLower &&
        !d.department.toLowerCase().includes(qLower) &&
        !(d.topUserName || '').toLowerCase().includes(qLower)
      ) {
        return false;
      }
      return true;
    });

    fUsers = fUsers.map((u) => {
      const incInternal = dir === 'all' || dir === 'internal';
      const incOutExt = dir === 'all' || dir === 'outbound';
      const incIn = dir === 'all' || dir === 'inbound';
      const intOut = incInternal ? u.internalOutboundCalls : 0;
      const extOut = incOutExt ? u.externalOutboundCalls : 0;
      const inAns = incIn && st !== 'missed' ? u.answeredInboundCalls : 0;
      const inMiss = incIn && st !== 'answered' ? u.missedInboundCalls : 0;
      const inTot = inAns + inMiss;
      const outTot = intOut + extOut;
      const totCalls = st === 'missed' ? inMiss : outTot + inTot;
      return {
        ...u,
        totalCalls: totCalls,
        outboundCalls: st === 'missed' ? 0 : outTot,
        internalOutboundCalls: st === 'missed' ? 0 : intOut,
        externalOutboundCalls: st === 'missed' ? 0 : extOut,
        inboundCalls: inTot,
        externalInboundCalls: inTot,
        answeredInboundCalls: inAns,
        missedInboundCalls: inMiss,
        missedRatePct: inTot > 0 ? Math.round((inMiss / inTot) * 1000) / 10 : 0,
      };
    });

    fDepts = fDepts.map((d) => {
      const intC = dir === 'all' || dir === 'internal' ? (st === 'missed' ? 0 : d.internalCalls) : 0;
      const extOutC = dir === 'all' || dir === 'outbound' ? (st === 'missed' ? 0 : d.externalOutboundCalls) : 0;
      const extInC = dir === 'all' || dir === 'inbound' ? d.externalInboundCalls : 0;
      const rawTot = intC + extOutC + extInC;
      const missC = st === 'answered' ? 0 : Math.min(d.missedCalls, rawTot);
      const ansC = st === 'missed' ? 0 : Math.max(0, rawTot - missC);
      const tot = st === 'missed' ? missC : st === 'answered' ? ansC : rawTot;
      return {
        ...d,
        totalCalls: tot,
        internalCalls: intC,
        externalOutboundCalls: extOutC,
        externalInboundCalls: extInC,
        answeredCalls: ansC,
        missedCalls: missC,
        missedRatePct: tot > 0 ? Math.round((missC / tot) * 1000) / 10 : 0,
      };
    });

    const sumFromDepts = !qLower && (!dept || fDepts.length > 0);
    const totalCalls = sumFromDepts
      ? fDepts.reduce((s, d) => s + d.totalCalls, 0)
      : fUsers.reduce((s, u) => s + u.totalCalls, 0);
    const answeredCalls = sumFromDepts
      ? fDepts.reduce((s, d) => s + d.answeredCalls, 0)
      : fUsers.reduce((s, u) => s + u.outboundCalls + u.answeredInboundCalls, 0);
    const missedCalls = sumFromDepts
      ? fDepts.reduce((s, d) => s + d.missedCalls, 0)
      : fUsers.reduce((s, u) => s + u.missedInboundCalls, 0);
    const internalCalls = sumFromDepts
      ? fDepts.reduce((s, d) => s + d.internalCalls, 0)
      : fUsers.reduce((s, u) => s + u.internalOutboundCalls, 0);
    const externalOutboundCalls = sumFromDepts
      ? fDepts.reduce((s, d) => s + d.externalOutboundCalls, 0)
      : fUsers.reduce((s, u) => s + u.externalOutboundCalls, 0);
    const externalInboundCalls = sumFromDepts
      ? fDepts.reduce((s, d) => s + d.externalInboundCalls, 0)
      : fUsers.reduce((s, u) => s + u.externalInboundCalls, 0);
    const externalCalls = externalOutboundCalls + externalInboundCalls;
    const totalDurationSec = fUsers.reduce((s, u) => s + u.totalDurationSec, 0);
    const maxDurationSec = fUsers.reduce((m, u) => Math.max(m, u.maxDurationSec), 0);
    const activeUsers = fUsers.filter((u) => u.totalCalls > 0);

    return {
      ...base,
      totalRawCallsFetched: totalCalls,
      summary: {
        ...base.summary,
        totalCalls,
        answeredCalls,
        missedCalls,
        answerRatePct: totalCalls > 0 ? Math.round((answeredCalls / totalCalls) * 1000) / 10 : 0,
        missedRatePct: totalCalls > 0 ? Math.round((missedCalls / totalCalls) * 1000) / 10 : 0,
        internalCalls,
        externalCalls,
        externalOutboundCalls,
        externalInboundCalls,
        totalDurationSec,
        avgDurationSec: totalCalls > 0 ? Math.round(totalDurationSec / totalCalls) : 0,
        maxDurationSec,
        uniqueUsersCount: activeUsers.length,
        uniqueDepartmentsCount: fDepts.filter((d) => d.totalCalls > 0).length,
      },
      topCallees: [...activeUsers].filter((u) => u.inboundCalls > 0).sort((a, b) => b.inboundCalls - a.inboundCalls).slice(0, 25),
      topInternalCallers: [...activeUsers].filter((u) => u.internalOutboundCalls > 0).sort((a, b) => b.internalOutboundCalls - a.internalOutboundCalls).slice(0, 25),
      topExternalCallers: [...activeUsers].filter((u) => u.externalOutboundCalls > 0).sort((a, b) => b.externalOutboundCalls - a.externalOutboundCalls).slice(0, 25),
      topCallers: [...activeUsers].filter((u) => u.outboundCalls > 0).sort((a, b) => b.outboundCalls - a.outboundCalls).slice(0, 25),
      highestMissedUsers: [...activeUsers].filter((u) => u.missedInboundCalls > 0).sort((a, b) => b.missedRatePct - a.missedRatePct || b.missedInboundCalls - a.missedInboundCalls).slice(0, 30),
      departmentStats: fDepts,
      users: fUsers.sort((a, b) => b.totalCalls - a.totalCalls || a.displayName.localeCompare(b.displayName)),
    };
  }

  // Build lookup by extension from known users
  const userByExt = new Map<string, ImagicleUserSummary>();
  const knownExtSet = new Set<string>();
  for (const u of base.users) {
    if (u.primaryExtension) {
      const k = u.primaryExtension.toLowerCase();
      userByExt.set(k, u);
      knownExtSet.add(k);
    }
    for (const ex of u.extensions || []) {
      if (ex) {
        const k = String(ex).toLowerCase();
        userByExt.set(k, u);
        knownExtSet.add(k);
      }
    }
  }

  const filteredCalls = base.recentCalls.filter((c) => {
    if (dept) {
      const cDept = c.callerDepartment || userByExt.get(c.callerNumber.toLowerCase())?.department || '';
      const dDept = c.calleeDepartment || userByExt.get(c.calleeNumber.toLowerCase())?.department || '';
      if (c.ownerDepartment !== dept && cDept !== dept && dDept !== dept) {
        return false;
      }
    }
    if (dir !== 'all' && c.direction !== dir) return false;
    if (st !== 'all' && c.status !== st) return false;
    if (qLower) {
      const dirLabel =
        c.direction === 'internal'
          ? 'internal داخلی سازمان'
          : c.direction === 'outbound'
          ? 'outbound external out خروجی بیرون سازمان'
          : c.scope === 'external'
          ? 'inbound external in ورودی بیرون سازمان'
          : 'inbound ورودی';
      const statusLabel =
        c.status === 'answered' ? 'answered پاسخ داده شده' : 'missed unanswered بی پاسخ بی‌پاسخ';
      const callerDirUser = userByExt.get(c.callerNumber.toLowerCase());
      const calleeDirUser = userByExt.get(c.calleeNumber.toLowerCase());
      const matches =
        c.callerNumber.toLowerCase().includes(qLower) ||
        c.callerName.toLowerCase().includes(qLower) ||
        c.calleeNumber.toLowerCase().includes(qLower) ||
        c.calleeName.toLowerCase().includes(qLower) ||
        c.ownerDisplayName.toLowerCase().includes(qLower) ||
        c.ownerDepartment.toLowerCase().includes(qLower) ||
        c.callerDepartment.toLowerCase().includes(qLower) ||
        c.calleeDepartment.toLowerCase().includes(qLower) ||
        c.trunk.toLowerCase().includes(qLower) ||
        (callerDirUser?.username || '').toLowerCase().includes(qLower) ||
        (callerDirUser?.displayName || '').toLowerCase().includes(qLower) ||
        (calleeDirUser?.username || '').toLowerCase().includes(qLower) ||
        (calleeDirUser?.displayName || '').toLowerCase().includes(qLower) ||
        dirLabel.includes(qLower) ||
        statusLabel.includes(qLower);
      if (!matches) return false;
    }
    return true;
  });

  // Pre-seed empty user buckets from base.users
  const userMap = new Map<string, ImagicleUserSummary>();
  const ensureUserBucket = (
    key: string,
    displayName: string,
    ext: string,
    department: string
  ): ImagicleUserSummary => {
    const k = key.toLowerCase();
    const matched = userByExt.get(ext.toLowerCase());
    const finalKey = matched?.key || k;
    let bucket = userMap.get(finalKey);
    if (!bucket) {
      bucket = {
        key: finalKey,
        displayName: matched?.displayName || displayName || ext || finalKey,
        username: matched?.username || '',
        primaryExtension: matched?.primaryExtension || ext || '',
        extensions: matched?.extensions ? [...matched.extensions] : ext ? [ext] : [],
        department: matched?.department || department || 'Unassigned',
        totalCalls: 0,
        outboundCalls: 0,
        internalOutboundCalls: 0,
        externalOutboundCalls: 0,
        selfCalls: 0,
        selfDurationSec: 0,
        inboundCalls: 0,
        internalInboundCalls: 0,
        externalInboundCalls: 0,
        answeredInboundCalls: 0,
        missedInboundCalls: 0,
        missedRatePct: 0,
        totalDurationSec: 0,
        outboundDurationSec: 0,
        inboundDurationSec: 0,
        avgDurationSec: 0,
        maxDurationSec: 0,
        totalCost: 0,
        lastCallAt: null,
        lastMissedAt: null,
      };
      userMap.set(finalKey, bucket);
    }
    return bucket;
  };

  for (const u of base.users) {
    ensureUserBucket(u.key, u.displayName, u.primaryExtension, u.department);
  }

  let answeredCalls = 0;
  let missedCalls = 0;
  let internalCalls = 0;
  let externalCalls = 0;
  let externalOutboundCalls = 0;
  let externalInboundCalls = 0;
  let totalDurationSec = 0;
  let maxDurationSec = 0;
  let totalCost = 0;
  let currency = base.summary.currency || '';

  const weekMap = new Map<string, ImagicleWeeklyPoint>();
  const dayMap = new Map<string, ImagicleDailyPoint>();
  const hourBuckets: ImagicleHourlyPoint[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    totalCalls: 0,
    answeredCalls: 0,
    missedCalls: 0,
    internalCalls: 0,
    externalCalls: 0,
  }));
  const weekdayBuckets: ImagicleWeekdayPoint[] = Array.from({ length: 7 }, (_, dayIndex) => ({
    dayIndex,
    totalCalls: 0,
    missedCalls: 0,
    internalCalls: 0,
    externalCalls: 0,
  }));
  const durationCounts = { lt1m: 0, '1to5m': 0, '5to15m': 0, gt15m: 0 };
  const extNumberMap = new Map<string, ImagicleExternalNumberStat>();

  const deptMap = new Map<
    string,
    {
      department: string;
      userKeys: Set<string>;
      userCallCounts: Map<string, { name: string; count: number }>;
      totalCalls: number;
      internalCalls: number;
      externalOutboundCalls: number;
      externalInboundCalls: number;
      answeredCalls: number;
      missedCalls: number;
      totalDurationSec: number;
      totalCost: number;
    }
  >();

  for (const u of userMap.values()) {
    const cleanDept = (u.department || '').trim();
    if (!cleanDept) continue;
    let d = deptMap.get(cleanDept);
    if (!d) {
      d = {
        department: cleanDept,
        userKeys: new Set<string>(),
        userCallCounts: new Map(),
        totalCalls: 0,
        internalCalls: 0,
        externalOutboundCalls: 0,
        externalInboundCalls: 0,
        answeredCalls: 0,
        missedCalls: 0,
        totalDurationSec: 0,
        totalCost: 0,
      };
      deptMap.set(cleanDept, d);
    }
    d.userKeys.add(u.key);
  }

  const touchDept = (
    deptName: string,
    userKey: string,
    userName: string,
    call: ImagicleCallRecord
  ) => {
    const cleanDept = deptName.trim() || 'Unassigned';
    let d = deptMap.get(cleanDept);
    if (!d) {
      d = {
        department: cleanDept,
        userKeys: new Set<string>(),
        userCallCounts: new Map(),
        totalCalls: 0,
        internalCalls: 0,
        externalOutboundCalls: 0,
        externalInboundCalls: 0,
        answeredCalls: 0,
        missedCalls: 0,
        totalDurationSec: 0,
        totalCost: 0,
      };
      deptMap.set(cleanDept, d);
    }
    if (userKey) {
      d.userKeys.add(userKey);
      const prev = d.userCallCounts.get(userKey) || { name: userName || userKey, count: 0 };
      prev.count += 1;
      d.userCallCounts.set(userKey, prev);
    }
    d.totalCalls += 1;
    if (call.scope === 'internal') d.internalCalls += 1;
    else if (call.direction === 'outbound') d.externalOutboundCalls += 1;
    else d.externalInboundCalls += 1;
    if (call.status === 'answered') d.answeredCalls += 1;
    else d.missedCalls += 1;
    d.totalDurationSec += call.durationSec;
    d.totalCost += call.cost;
  };

  for (const call of filteredCalls) {
    if (call.status === 'answered') answeredCalls += 1;
    else missedCalls += 1;

    if (call.scope === 'internal') {
      internalCalls += 1;
    } else {
      externalCalls += 1;
      if (call.direction === 'outbound') externalOutboundCalls += 1;
      else externalInboundCalls += 1;
    }

    totalDurationSec += call.durationSec;
    if (call.durationSec > maxDurationSec) maxDurationSec = call.durationSec;
    totalCost += call.cost;
    if (!currency && call.currency) currency = call.currency;

    if (call.durationSec < 60) durationCounts.lt1m += 1;
    else if (call.durationSec < 300) durationCounts['1to5m'] += 1;
    else if (call.durationSec < 900) durationCounts['5to15m'] += 1;
    else durationCounts.gt15m += 1;

    const ms = call.startedAtMs || Date.parse(call.startedAt);
    if (Number.isFinite(ms)) {
      const dt = new Date(ms);
      const zp = getZonedDateParts(ms, base.serverTimeZone, base.serverUtcOffsetMinutes);
      const hour = zp?.hour ?? dt.getHours();
      const dow = zp?.dow ?? dt.getDay();
      const dateKey =
        zp?.dateKey ??
        `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

      const hb = hourBuckets[hour];
      if (hb) {
        hb.totalCalls += 1;
        if (call.status === 'answered') hb.answeredCalls += 1;
        else hb.missedCalls += 1;
        if (call.scope === 'internal') hb.internalCalls += 1;
        else hb.externalCalls += 1;
      }

      const wbDay = weekdayBuckets[dow];
      if (wbDay) {
        wbDay.totalCalls += 1;
        if (call.status === 'missed') wbDay.missedCalls += 1;
        if (call.scope === 'internal') wbDay.internalCalls += 1;
        else wbDay.externalCalls += 1;
      }

      let dayPt = dayMap.get(dateKey);
      if (!dayPt) {
        dayPt = {
          date: dateKey,
          totalCalls: 0,
          answeredCalls: 0,
          missedCalls: 0,
          internalCalls: 0,
          externalCalls: 0,
          totalDurationSec: 0,
        };
        dayMap.set(dateKey, dayPt);
      }
      dayPt.totalCalls += 1;
      if (call.status === 'answered') dayPt.answeredCalls += 1;
      else dayPt.missedCalls += 1;
      if (call.scope === 'internal') dayPt.internalCalls += 1;
      else dayPt.externalCalls += 1;
      dayPt.totalDurationSec += call.durationSec;

      const wInfo = getIsoWeekInfoInTimeZone(ms, base.serverTimeZone, base.serverUtcOffsetMinutes);
      let wk = weekMap.get(wInfo.weekKey);
      if (!wk) {
        wk = {
          ...wInfo,
          totalCalls: 0,
          answeredCalls: 0,
          missedCalls: 0,
          internalCalls: 0,
          externalCalls: 0,
          externalOutboundCalls: 0,
          externalInboundCalls: 0,
          totalDurationSec: 0,
          rank: 0,
          isPeakWeek: false,
        };
        weekMap.set(wInfo.weekKey, wk);
      }
      wk.totalCalls += 1;
      if (call.status === 'answered') wk.answeredCalls += 1;
      else wk.missedCalls += 1;
      if (call.scope === 'internal') wk.internalCalls += 1;
      else {
        wk.externalCalls += 1;
        if (call.direction === 'outbound') wk.externalOutboundCalls += 1;
        else wk.externalInboundCalls += 1;
      }
      wk.totalDurationSec += call.durationSec;
    }

    if (call.scope === 'external') {
      const extPartyNum = call.direction === 'outbound' ? call.calleeNumber : call.callerNumber;
      const extPartyLabel = call.direction === 'outbound' ? call.calleeName : call.callerName;
      if (extPartyNum && extPartyNum !== 'Unknown') {
        const prev = extNumberMap.get(extPartyNum) || {
          number: extPartyNum,
          label: extPartyLabel !== extPartyNum ? extPartyLabel : '',
          totalCalls: 0,
          outboundCalls: 0,
          inboundCalls: 0,
          missedCalls: 0,
          totalDurationSec: 0,
          totalCost: 0,
        };
        prev.totalCalls += 1;
        if (call.direction === 'outbound') prev.outboundCalls += 1;
        else prev.inboundCalls += 1;
        if (call.status === 'missed') prev.missedCalls += 1;
        prev.totalDurationSec += call.durationSec;
        prev.totalCost += call.cost;
        extNumberMap.set(extPartyNum, prev);
      }
    }

    const callerInternal = looksLikeInternalExtension(call.callerNumber, knownExtSet);
    const calleeInternal = looksLikeInternalExtension(call.calleeNumber, knownExtSet);

    let callerBucket: ImagicleUserSummary | null = null;
    if (callerInternal && call.callerNumber !== 'Unknown') {
      const cKey = (
        userByExt.get(call.callerNumber.toLowerCase())?.key ||
        call.callerNumber ||
        call.callerName
      ).toLowerCase();
      callerBucket = ensureUserBucket(cKey, call.callerName, call.callerNumber, call.callerDepartment);
      callerBucket.totalCalls += 1;
      callerBucket.outboundCalls += 1;
      if (call.scope === 'internal') callerBucket.internalOutboundCalls += 1;
      else callerBucket.externalOutboundCalls += 1;
      callerBucket.totalDurationSec += call.durationSec;
      callerBucket.outboundDurationSec += call.durationSec;
      if (call.durationSec > callerBucket.maxDurationSec) callerBucket.maxDurationSec = call.durationSec;
      callerBucket.totalCost += call.cost;
      if (!callerBucket.lastCallAt || call.startedAt > callerBucket.lastCallAt) {
        callerBucket.lastCallAt = call.startedAt;
      }
    }

    let calleeBucket: ImagicleUserSummary | null = null;
    if (calleeInternal && call.calleeNumber !== 'Unknown') {
      const dKey = (
        userByExt.get(call.calleeNumber.toLowerCase())?.key ||
        call.calleeNumber ||
        call.calleeName
      ).toLowerCase();
      calleeBucket = ensureUserBucket(dKey, call.calleeName, call.calleeNumber, call.calleeDepartment);
      if (!callerBucket || callerBucket.key !== calleeBucket.key) {
        calleeBucket.totalCalls += 1;
        calleeBucket.totalDurationSec += call.durationSec;
        if (call.durationSec > calleeBucket.maxDurationSec) calleeBucket.maxDurationSec = call.durationSec;
      } else {
        callerBucket.selfCalls = (callerBucket.selfCalls || 0) + 1;
        callerBucket.selfDurationSec = (callerBucket.selfDurationSec || 0) + call.durationSec;
      }
      calleeBucket.inboundCalls += 1;
      if (call.scope === 'internal') calleeBucket.internalInboundCalls += 1;
      else calleeBucket.externalInboundCalls += 1;
      if (call.status === 'answered') calleeBucket.answeredInboundCalls += 1;
      else {
        calleeBucket.missedInboundCalls += 1;
        if (!calleeBucket.lastMissedAt || call.startedAt > calleeBucket.lastMissedAt) {
          calleeBucket.lastMissedAt = call.startedAt;
        }
      }
      calleeBucket.inboundDurationSec += call.durationSec;
      if (!calleeBucket.lastCallAt || call.startedAt > calleeBucket.lastCallAt) {
        calleeBucket.lastCallAt = call.startedAt;
      }
    }

    const cDept = callerBucket?.department || (callerInternal ? call.callerDepartment : '') || '';
    const dDept = calleeBucket?.department || (calleeInternal ? call.calleeDepartment : '') || '';
    if (call.scope === 'internal') {
      const primaryDept = cDept || dDept || call.ownerDepartment || 'Unassigned';
      touchDept(
        primaryDept,
        callerBucket?.key || calleeBucket?.key || '',
        callerBucket?.displayName || calleeBucket?.displayName || '',
        call
      );
      if (dDept && cDept && dDept !== cDept) {
        touchDept(dDept, calleeBucket?.key || '', calleeBucket?.displayName || '', call);
      }
    } else if (call.direction === 'outbound') {
      touchDept(
        cDept || call.ownerDepartment || 'Unassigned',
        callerBucket?.key || '',
        callerBucket?.displayName || '',
        call
      );
    } else {
      touchDept(
        dDept || call.ownerDepartment || 'Unassigned',
        calleeBucket?.key || '',
        calleeBucket?.displayName || '',
        call
      );
    }
  }

  let finalUsers = Array.from(userMap.values())
    .filter((u) => Boolean(u.username) || looksLikeInternalExtension(u.primaryExtension || u.key, knownExtSet))
    .map((u) => ({
      ...u,
      missedRatePct:
        u.inboundCalls > 0 ? Math.round((u.missedInboundCalls / u.inboundCalls) * 1000) / 10 : 0,
      avgDurationSec: u.totalCalls > 0 ? Math.round(u.totalDurationSec / u.totalCalls) : 0,
    }));

  if (dept) {
    finalUsers = finalUsers.filter((u) => u.department === dept);
  }
  if (qLower) {
    const directMatches = finalUsers.filter((u) => matchesImagicleUserSearch(u, qLower));
    if (directMatches.length > 0) {
      finalUsers = directMatches;
    } else {
      finalUsers = finalUsers.filter((u) => u.totalCalls > 0);
    }
  }
  if (dir !== 'all' || st !== 'all') {
    finalUsers = finalUsers.filter((u) => u.totalCalls > 0);
  }
  finalUsers.sort((a, b) => b.totalCalls - a.totalCalls || a.displayName.localeCompare(b.displayName));

  let finalDepts: ImagicleDepartmentSummary[] = Array.from(deptMap.values())
    .map((d) => {
      let topUserKey = '';
      let topUserName = '';
      let topUserCount = -1;
      for (const [uk, info] of d.userCallCounts.entries()) {
        if (info.count > topUserCount) {
          topUserCount = info.count;
          topUserKey = uk;
          topUserName = info.name;
        }
      }
      return {
        department: d.department,
        userCount: d.userKeys.size,
        totalCalls: d.totalCalls,
        internalCalls: d.internalCalls,
        externalOutboundCalls: d.externalOutboundCalls,
        externalInboundCalls: d.externalInboundCalls,
        answeredCalls: d.answeredCalls,
        missedCalls: d.missedCalls,
        missedRatePct: d.totalCalls > 0 ? Math.round((d.missedCalls / d.totalCalls) * 1000) / 10 : 0,
        totalDurationSec: d.totalDurationSec,
        avgDurationSec: d.totalCalls > 0 ? Math.round(d.totalDurationSec / d.totalCalls) : 0,
        totalCost: Math.round(d.totalCost * 100) / 100,
        topUserKey,
        topUserName,
      };
    })
    .sort((a, b) => b.totalCalls - a.totalCalls);

  if (dept) {
    finalDepts = finalDepts.filter((d) => d.department === dept);
  } else if (qLower) {
    const directDeptMatches = finalDepts.filter(
      (d) =>
        d.department.toLowerCase().includes(qLower) ||
        (d.topUserName || '').toLowerCase().includes(qLower)
    );
    if (directDeptMatches.length > 0) {
      finalDepts = directDeptMatches;
    } else {
      finalDepts = finalDepts.filter((d) => d.totalCalls > 0);
    }
  } else if (dir !== 'all' || st !== 'all') {
    finalDepts = finalDepts.filter((d) => d.totalCalls > 0);
  }

  const activeUsers = finalUsers.filter((u) => u.totalCalls > 0);
  const topCallees = [...activeUsers]
    .filter((u) => u.inboundCalls > 0)
    .sort((a, b) => b.inboundCalls - a.inboundCalls || b.totalDurationSec - a.totalDurationSec)
    .slice(0, 25);
  const topInternalCallers = [...activeUsers]
    .filter((u) => u.internalOutboundCalls > 0)
    .sort((a, b) => b.internalOutboundCalls - a.internalOutboundCalls || b.outboundDurationSec - a.outboundDurationSec)
    .slice(0, 25);
  const topExternalCallers = [...activeUsers]
    .filter((u) => u.externalOutboundCalls > 0)
    .sort((a, b) => b.externalOutboundCalls - a.externalOutboundCalls || b.outboundDurationSec - a.outboundDurationSec)
    .slice(0, 25);
  const topCallers = [...activeUsers]
    .filter((u) => u.outboundCalls > 0)
    .sort((a, b) => b.outboundCalls - a.outboundCalls || b.outboundDurationSec - a.outboundDurationSec)
    .slice(0, 25);
  const highestMissedUsers = [...activeUsers]
    .filter((u) => u.missedInboundCalls > 0 && u.inboundCalls > 0)
    .sort((a, b) => {
      const aQualified = a.inboundCalls >= 3 ? 1 : 0;
      const bQualified = b.inboundCalls >= 3 ? 1 : 0;
      if (aQualified !== bQualified) return bQualified - aQualified;
      if (b.missedRatePct !== a.missedRatePct) return b.missedRatePct - a.missedRatePct;
      return b.missedInboundCalls - a.missedInboundCalls;
    })
    .slice(0, 30);

  const weeklyChronological = Array.from(weekMap.values()).sort((a, b) => a.weekKey.localeCompare(b.weekKey));
  const rankedWeeks = [...weeklyChronological].sort((a, b) => b.totalCalls - a.totalCalls);
  rankedWeeks.forEach((wk, i) => {
    wk.rank = i + 1;
    wk.isPeakWeek = i === 0 && wk.totalCalls > 0;
  });
  const topPeakWeek = rankedWeeks[0] && rankedWeeks[0].totalCalls > 0 ? rankedWeeks[0] : null;
  const peakHourObj = [...hourBuckets].sort((a, b) => b.totalCalls - a.totalCalls)[0];

  const totalCalls = filteredCalls.length;
  const durationBuckets: ImagicleDurationBucket[] = (
    [
      ['lt1m', durationCounts.lt1m],
      ['1to5m', durationCounts['1to5m']],
      ['5to15m', durationCounts['5to15m']],
      ['gt15m', durationCounts.gt15m],
    ] as const
  ).map(([bucketKey, count]) => ({
    bucketKey,
    count,
    pct: totalCalls > 0 ? Math.round((count / totalCalls) * 1000) / 10 : 0,
  }));

  const topExternalNumbers = Array.from(extNumberMap.values())
    .sort((a, b) => b.totalCalls - a.totalCalls || b.totalDurationSec - a.totalDurationSec)
    .slice(0, 25);

  return {
    ...base,
    totalRawCallsFetched: totalCalls,
    summary: {
      totalCalls,
      answeredCalls,
      missedCalls,
      answerRatePct: totalCalls > 0 ? Math.round((answeredCalls / totalCalls) * 1000) / 10 : 0,
      missedRatePct: totalCalls > 0 ? Math.round((missedCalls / totalCalls) * 1000) / 10 : 0,
      internalCalls,
      externalCalls,
      externalOutboundCalls,
      externalInboundCalls,
      totalDurationSec,
      avgDurationSec: totalCalls > 0 ? Math.round(totalDurationSec / totalCalls) : 0,
      maxDurationSec,
      totalCost: Math.round(totalCost * 100) / 100,
      currency,
      uniqueUsersCount: activeUsers.length,
      uniqueDepartmentsCount: finalDepts.filter((d) => d.totalCalls > 0).length,
      peakWeek: topPeakWeek
        ? {
            weekKey: topPeakWeek.weekKey,
            weekLabel: topPeakWeek.weekLabel,
            startDate: topPeakWeek.startDate,
            endDate: topPeakWeek.endDate,
            totalCalls: topPeakWeek.totalCalls,
          }
        : null,
      peakHour:
        peakHourObj && peakHourObj.totalCalls > 0
          ? {
              hour: peakHourObj.hour,
              label: peakHourObj.label,
              totalCalls: peakHourObj.totalCalls,
            }
          : null,
    },
    topCallees,
    topInternalCallers,
    topExternalCallers,
    topCallers,
    highestMissedUsers,
    departmentStats: finalDepts,
    weeklyTrend: weeklyChronological,
    dailyTrend: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    hourlyDistribution: hourBuckets,
    weekdayDistribution: weekdayBuckets,
    durationBuckets,
    topExternalNumbers,
    users: finalUsers,
    recentCalls: [...filteredCalls].sort((a, b) => b.startedAtMs - a.startedAtMs),
  };
}

export function matchesImagicleDurationBucket(
  durationSec: number,
  bucketKey: ImagicleDurationBucketKey
): boolean {
  const sec = Math.max(0, Number(durationSec || 0));
  if (bucketKey === 'lt1m') return sec < 60;
  if (bucketKey === '1to5m') return sec >= 60 && sec < 300;
  if (bucketKey === '5to15m') return sec >= 300 && sec < 900;
  return sec >= 900;
}

function summarizeImagicleCallSliceClient(
  filteredSnapshot: ImagicleOverviewSnapshot,
  sliceCalls: ImagicleCallRecord[],
  filters?: Partial<ImagicleClientFilters>
): Omit<ImagicleDurationBucketDetailPayload, 'bucketKey'> {
  const dept = String(filters?.department || '').trim();
  const knownExtSet = new Set<string>();
  const userByExt = new Map<string, ImagicleUserSummary>();
  for (const u of filteredSnapshot.users) {
    if (u.primaryExtension) {
      knownExtSet.add(u.primaryExtension.toLowerCase());
      userByExt.set(u.primaryExtension.toLowerCase(), u);
    }
    for (const ex of u.extensions) {
      if (ex) {
        knownExtSet.add(ex.toLowerCase());
        userByExt.set(ex.toLowerCase(), u);
      }
    }
    if (u.key) userByExt.set(u.key.toLowerCase(), u);
    if (u.username) userByExt.set(u.username.toLowerCase(), u);
  }

  const userRows = new Map<string, ImagicleDurationBucketUserRow>();
  const ensureRow = (
    key: string,
    fallbackName: string,
    fallbackExt: string,
    fallbackDept: string
  ): ImagicleDurationBucketUserRow => {
    const cleanKey = key.toLowerCase();
    const existing = userRows.get(cleanKey);
    if (existing) return existing;
    const baseUser =
      userByExt.get(cleanKey) ||
      (fallbackExt ? userByExt.get(fallbackExt.toLowerCase()) : undefined);
    const created: ImagicleDurationBucketUserRow = {
      key: baseUser?.key || cleanKey,
      displayName: baseUser?.displayName || fallbackName || fallbackExt || cleanKey,
      username: baseUser?.username || '',
      primaryExtension: baseUser?.primaryExtension || fallbackExt || cleanKey,
      extensions: baseUser?.extensions?.length
        ? [...baseUser.extensions]
        : fallbackExt
        ? [fallbackExt]
        : [],
      department: baseUser?.department || fallbackDept || 'Unassigned',
      totalCalls: 0,
      answeredCalls: 0,
      missedCalls: 0,
      inboundCalls: 0,
      outboundCalls: 0,
      internalCalls: 0,
      externalCalls: 0,
      totalDurationSec: 0,
      avgDurationSec: 0,
      minDurationSec: 0,
      maxDurationSec: 0,
      sharePct: 0,
      totalCost: 0,
      lastCallAt: null,
    };
    userRows.set(cleanKey, created);
    return created;
  };

  let answeredCalls = 0;
  let missedCalls = 0;
  let internalCalls = 0;
  let externalCalls = 0;
  let totalDurationSec = 0;
  let maxDurationSec = 0;

  for (const call of sliceCalls) {
    if (call.status === 'answered') answeredCalls += 1;
    else missedCalls += 1;
    if (call.scope === 'internal') internalCalls += 1;
    else externalCalls += 1;
    totalDurationSec += call.durationSec;
    if (call.durationSec > maxDurationSec) maxDurationSec = call.durationSec;

    const callerInternal = looksLikeInternalExtension(call.callerNumber, knownExtSet);
    const calleeInternal = looksLikeInternalExtension(call.calleeNumber, knownExtSet);

    let callerRow: ImagicleDurationBucketUserRow | null = null;
    if (callerInternal && call.callerNumber !== 'Unknown') {
      const cKey = (
        userByExt.get(call.callerNumber.toLowerCase())?.key ||
        call.callerNumber ||
        call.callerName
      ).toLowerCase();
      callerRow = ensureRow(cKey, call.callerName, call.callerNumber, call.callerDepartment);
      callerRow.totalCalls += 1;
      callerRow.outboundCalls += 1;
      if (call.scope === 'internal') callerRow.internalCalls += 1;
      else callerRow.externalCalls += 1;
      if (call.status === 'answered') callerRow.answeredCalls += 1;
      else callerRow.missedCalls += 1;
      callerRow.totalDurationSec += call.durationSec;
      callerRow.minDurationSec =
        callerRow.minDurationSec === 0
          ? call.durationSec
          : Math.min(callerRow.minDurationSec, call.durationSec);
      if (call.durationSec > callerRow.maxDurationSec) {
        callerRow.maxDurationSec = call.durationSec;
      }
      callerRow.totalCost += call.cost;
      if (!callerRow.lastCallAt || call.startedAt > callerRow.lastCallAt) {
        callerRow.lastCallAt = call.startedAt;
      }
    }

    if (calleeInternal && call.calleeNumber !== 'Unknown') {
      const dKey = (
        userByExt.get(call.calleeNumber.toLowerCase())?.key ||
        call.calleeNumber ||
        call.calleeName
      ).toLowerCase();
      const calleeRow = ensureRow(dKey, call.calleeName, call.calleeNumber, call.calleeDepartment);
      if (!callerRow || callerRow.key !== calleeRow.key) {
        calleeRow.totalCalls += 1;
        if (call.scope === 'internal') calleeRow.internalCalls += 1;
        else calleeRow.externalCalls += 1;
        if (call.status === 'answered') calleeRow.answeredCalls += 1;
        else calleeRow.missedCalls += 1;
        calleeRow.totalDurationSec += call.durationSec;
        calleeRow.minDurationSec =
          calleeRow.minDurationSec === 0
            ? call.durationSec
            : Math.min(calleeRow.minDurationSec, call.durationSec);
        if (call.durationSec > calleeRow.maxDurationSec) {
          calleeRow.maxDurationSec = call.durationSec;
        }
      }
      calleeRow.inboundCalls += 1;
      if (!calleeRow.lastCallAt || call.startedAt > calleeRow.lastCallAt) {
        calleeRow.lastCallAt = call.startedAt;
      }
    }
  }

  const totalMatchingCalls = sliceCalls.length;
  const totalOrgCallsInScope = filteredSnapshot.summary.totalCalls;
  let finalUsers = Array.from(userRows.values())
    .filter((u) => Boolean(u.username) || looksLikeInternalExtension(u.primaryExtension || u.key, knownExtSet))
    .map((u) => ({
      ...u,
      avgDurationSec: u.totalCalls > 0 ? Math.round(u.totalDurationSec / u.totalCalls) : 0,
      sharePct:
        totalMatchingCalls > 0 ? Math.round((u.totalCalls / totalMatchingCalls) * 1000) / 10 : 0,
      totalCost: Math.round(u.totalCost * 100) / 100,
    }));

  if (dept) {
    finalUsers = finalUsers.filter((u) => u.department === dept);
  }
  finalUsers.sort(
    (a, b) =>
      b.totalCalls - a.totalCalls ||
      b.totalDurationSec - a.totalDurationSec ||
      a.displayName.localeCompare(b.displayName)
  );

  return {
    isSummaryOnly: false,
    totalMatchingCalls,
    totalOrgCallsInScope,
    pctOfCalls:
      totalOrgCallsInScope > 0
        ? Math.round((totalMatchingCalls / totalOrgCallsInScope) * 1000) / 10
        : 0,
    answeredCalls,
    missedCalls,
    internalCalls,
    externalCalls,
    totalDurationSec,
    avgDurationSec: totalMatchingCalls > 0 ? Math.round(totalDurationSec / totalMatchingCalls) : 0,
    maxDurationSec,
    uniqueUsersCount: finalUsers.length,
    users: finalUsers,
    calls: [...sliceCalls].sort((a, b) => b.startedAtMs - a.startedAtMs).slice(0, 1500),
  };
}

export function computeDurationBucketDetailClient(
  filteredSnapshot: ImagicleOverviewSnapshot,
  bucketKey: ImagicleDurationBucketKey,
  filters?: Partial<ImagicleClientFilters>
): ImagicleDurationBucketDetailPayload {
  const tzFields = {
    serverTimeZone: filteredSnapshot.serverTimeZone,
    serverUtcOffsetMinutes: filteredSnapshot.serverUtcOffsetMinutes,
    serverTimeZoneLabel: filteredSnapshot.serverTimeZoneLabel,
  };

  if (filteredSnapshot.isSummaryOnly && filteredSnapshot.recentCalls.length === 0) {
    return {
      bucketKey,
      isSummaryOnly: true,
      totalMatchingCalls: 0,
      totalOrgCallsInScope: filteredSnapshot.summary.totalCalls,
      pctOfCalls: 0,
      answeredCalls: 0,
      missedCalls: 0,
      internalCalls: 0,
      externalCalls: 0,
      totalDurationSec: 0,
      avgDurationSec: 0,
      maxDurationSec: 0,
      uniqueUsersCount: 0,
      users: [],
      calls: [],
      ...tzFields,
    };
  }

  const bucketCalls = filteredSnapshot.recentCalls.filter((c) =>
    matchesImagicleDurationBucket(c.durationSec, bucketKey)
  );

  return {
    bucketKey,
    ...summarizeImagicleCallSliceClient(filteredSnapshot, bucketCalls, filters),
    ...tzFields,
  };
}

export function computeHourBucketDetailClient(
  filteredSnapshot: ImagicleOverviewSnapshot,
  hour: number,
  filters?: Partial<ImagicleClientFilters>
): ImagicleHourBucketDetailPayload {
  const hr = Math.max(0, Math.min(23, Math.floor(Number(hour || 0))));
  const hourLabel = `${String(hr).padStart(2, '0')}:00 – ${String((hr + 1) % 24).padStart(2, '0')}:00`;
  const tzFields = {
    serverTimeZone: filteredSnapshot.serverTimeZone,
    serverUtcOffsetMinutes: filteredSnapshot.serverUtcOffsetMinutes,
    serverTimeZoneLabel: filteredSnapshot.serverTimeZoneLabel,
  };

  if (filteredSnapshot.isSummaryOnly && filteredSnapshot.recentCalls.length === 0) {
    return {
      hour: hr,
      hourLabel,
      isSummaryOnly: true,
      totalMatchingCalls: 0,
      totalOrgCallsInScope: filteredSnapshot.summary.totalCalls,
      pctOfCalls: 0,
      answeredCalls: 0,
      missedCalls: 0,
      internalCalls: 0,
      externalCalls: 0,
      totalDurationSec: 0,
      avgDurationSec: 0,
      maxDurationSec: 0,
      uniqueUsersCount: 0,
      users: [],
      calls: [],
      ...tzFields,
    };
  }

  const hourCalls = filteredSnapshot.recentCalls.filter((c) => {
    const ms = c.startedAtMs || Date.parse(c.startedAt);
    const zp = getZonedDateParts(
      ms,
      filteredSnapshot.serverTimeZone,
      filteredSnapshot.serverUtcOffsetMinutes
    );
    return (zp?.hour ?? new Date(ms).getHours()) === hr;
  });

  return {
    hour: hr,
    hourLabel,
    ...summarizeImagicleCallSliceClient(filteredSnapshot, hourCalls, filters),
    ...tzFields,
  };
}

export function computeExternalNumberDetailClient(
  filteredSnapshot: ImagicleOverviewSnapshot,
  externalNumber: string,
  filters?: Partial<ImagicleClientFilters>
): ImagicleExternalNumberDetailPayload {
  const targetNum = String(externalNumber || '').trim();
  const targetLower = targetNum.toLowerCase();
  const tzFields = {
    serverTimeZone: filteredSnapshot.serverTimeZone,
    serverUtcOffsetMinutes: filteredSnapshot.serverUtcOffsetMinutes,
    serverTimeZoneLabel: filteredSnapshot.serverTimeZoneLabel,
  };

  const matchedExternalStat = (filteredSnapshot.topExternalNumbers || []).find(
    (item) => String(item.number || '').trim().toLowerCase() === targetLower
  );

  if (filteredSnapshot.isSummaryOnly && filteredSnapshot.recentCalls.length === 0) {
    return {
      externalNumber: targetNum,
      externalLabel: matchedExternalStat?.label || '',
      isSummaryOnly: true,
      totalMatchingCalls: 0,
      totalOrgCallsInScope: filteredSnapshot.summary.totalCalls,
      pctOfCalls: 0,
      outboundCalls: 0,
      inboundCalls: 0,
      answeredCalls: 0,
      missedCalls: 0,
      internalCalls: 0,
      externalCalls: 0,
      totalDurationSec: 0,
      avgDurationSec: 0,
      maxDurationSec: 0,
      totalCost: 0,
      firstCallAt: null,
      lastCallAt: null,
      uniqueUsersCount: 0,
      users: [],
      calls: [],
      ...tzFields,
    };
  }

  const matchingCalls = filteredSnapshot.recentCalls.filter((call) => {
    if (call.scope !== 'external') return false;
    const extPartyNum = (call.direction === 'outbound' ? call.calleeNumber : call.callerNumber || '').trim().toLowerCase();
    if (extPartyNum === targetLower) return true;
    return (
      String(call.callerNumber || '').trim().toLowerCase() === targetLower ||
      String(call.calleeNumber || '').trim().toLowerCase() === targetLower
    );
  });

  let outboundCalls = 0;
  let inboundCalls = 0;
  let totalCost = 0;
  let firstCallMs = Infinity;
  let firstCallAt: string | null = null;
  let lastCallMs = -Infinity;
  let lastCallAt: string | null = null;
  let resolvedLabel = matchedExternalStat?.label || '';

  for (const call of matchingCalls) {
    if (call.direction === 'outbound') {
      outboundCalls += 1;
      if (!resolvedLabel && call.calleeName && call.calleeName.trim().toLowerCase() !== targetLower) {
        resolvedLabel = call.calleeName.trim();
      }
    } else {
      inboundCalls += 1;
      if (!resolvedLabel && call.callerName && call.callerName.trim().toLowerCase() !== targetLower) {
        resolvedLabel = call.callerName.trim();
      }
    }
    totalCost += Number(call.cost || 0);
    const ms = call.startedAtMs || Date.parse(call.startedAt);
    if (Number.isFinite(ms)) {
      if (ms < firstCallMs) {
        firstCallMs = ms;
        firstCallAt = call.startedAt;
      }
      if (ms > lastCallMs) {
        lastCallMs = ms;
        lastCallAt = call.startedAt;
      }
    }
  }

  return {
    externalNumber: targetNum,
    externalLabel: resolvedLabel,
    outboundCalls,
    inboundCalls,
    totalCost: Math.round(totalCost * 100) / 100,
    firstCallAt,
    lastCallAt,
    ...summarizeImagicleCallSliceClient(filteredSnapshot, matchingCalls, filters),
    ...tzFields,
  };
}

