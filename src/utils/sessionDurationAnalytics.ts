export type SessionStateKind = 'logged_in' | 'locked' | 'logged_off';
export type SessionSubStateKind = 'active' | 'locked' | 'rdp_disconnected' | 'logged_off';

export interface SessionInterval {
  id: string;
  userKey: string;
  displayName: string;
  state: SessionStateKind;
  subState: SessionSubStateKind;
  startMs: number;
  endMs: number;
  durationMs: number;
  startReason: string;
  endReason: string;
  isOngoing: boolean;
  isUnclosedFallback?: boolean;
}

export interface ComputedUserSessionBreakdown {
  userKey: string;
  displayName: string;
  isCurrentlyLoggedIn: boolean;
  currentState: 'active' | 'locked' | 'disconnected' | 'offline';
  loggedInMs: number;
  lockedMs: number;
  screenLockedMs: number;
  rdpDisconnectedMs: number;
  loggedOffMs: number;
  totalTrackedMs: number;
  loggedInPct: number;
  lockedPct: number;
  screenLockedPct: number;
  rdpDisconnectedPct: number;
  loggedOffPct: number;
  loginCount: number;
  lockCount: number;
  screenLockCount: number;
  rdpDisconnectCount: number;
  logoffCount: number;
  failedCount: number;
  currentSessionDurationMs: number;
  hasAuditLockEvents: boolean;
  unlockOnlyCount: number;
  hasMissingLogoffGap: boolean;
  intervals: SessionInterval[];
}

export interface SessionDurationAnalyticsResult {
  windowStartMs: number;
  windowEndMs: number;
  windowHours: number;
  primaryConsoleKey: string;
  endpointCollectedAtUsed: boolean;
  clockSkewDetectedMs: number;
  auditLockPolicyEnabled: boolean | null;
  securityLogOldestMs: number | null;
  profiles: ComputedUserSessionBreakdown[];
}

export function parseIdleDurationMs(rawIdle: any): number | null {
  const s = String(rawIdle || '').trim().toLowerCase();
  if (!s || s === '.' || s === 'none' || s === '0m' || s === '0') return 0;
  if (s === 'old') return null;

  // Format: D+HH:MM (quser days + hours:minutes)
  const dayMatch = s.match(/^(\d+)\+(\d{1,2}):(\d{2})$/);
  if (dayMatch) {
    const days = Number(dayMatch[1]);
    const hrs = Number(dayMatch[2]);
    const mins = Number(dayMatch[3]);
    return (days * 86400 + hrs * 3600 + mins * 60) * 1000;
  }

  // Format: HH:MM
  const hmMatch = s.match(/^(\d{1,3}):(\d{2})$/);
  if (hmMatch) {
    const hrs = Number(hmMatch[1]);
    const mins = Number(hmMatch[2]);
    return (hrs * 3600 + mins * 60) * 1000;
  }

  // Format: integer minutes from quser (e.g. "14") or "14m"
  const minMatch = s.match(/^(\d+)m?$/);
  if (minMatch) {
    return Number(minMatch[1]) * 60_000;
  }

  return null;
}

function normalizePercentages(parts: number[]): number[] {
  const total = parts.reduce((sum, v) => sum + Math.max(0, v), 0);
  if (total <= 0) return parts.map((_, idx) => (idx === parts.length - 1 ? 100 : 0));

  // Work in tenths of a percent (total = 1000 tenths = 100.0%)
  const exactTenths = parts.map((v) => (Math.max(0, v) / total) * 1000);
  const floored = exactTenths.map((x) => Math.floor(x));
  let remainder = 1000 - floored.reduce((sum, x) => sum + x, 0);

  const rankedIndices = exactTenths
    .map((x, idx) => ({ idx, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < rankedIndices.length && remainder > 0; i += 1) {
    floored[rankedIndices[i].idx] += 1;
    remainder -= 1;
  }

  return floored.map((t) => Math.round(t) / 10);
}

const EVENT_PRIORITY: Record<string, number> = {
  shutdown: 1,
  logoff: 2,
  boot: 3,
  sleep: 4,
  wake: 5,
  logon: 6,
  lock: 7,
  rdp_disconnect: 8,
  unlock: 9,
  rdp_reconnect: 10,
};

function isAuxiliaryInteractiveLogon(ev: any): boolean {
  if (Number(ev?.eventId) !== 4624 || Number(ev?.logonTypeCode) !== 2) return false;
  const logonProc = String(ev?.logonProcess || '').trim();
  const procName = String(ev?.processName || '').trim();
  if (/^advapi/i.test(logonProc)) return true;
  if (
    procName &&
    procName !== '-' &&
    !/winlogon\.exe$/i.test(procName) &&
    !/^(User32|Negotiate|CredPro)/i.test(logonProc)
  ) {
    return true;
  }
  return false;
}

export function computeSessionDurationAnalytics(
  logonsData: any,
  fallbackHoursBack = 168
): SessionDurationAnalyticsResult | null {
  if (!logonsData) return null;

  const serverCollectedParsed = logonsData.collectedAt ? new Date(logonsData.collectedAt).getTime() : NaN;
  const endpointCollectedParsed = logonsData.endpointCollectedAt
    ? new Date(logonsData.endpointCollectedAt).getTime()
    : NaN;
  const endpointCollectedAtUsed = !Number.isNaN(endpointCollectedParsed);
  const windowEndMs = endpointCollectedAtUsed
    ? endpointCollectedParsed
    : !Number.isNaN(serverCollectedParsed)
    ? serverCollectedParsed
    : Date.now();
  const clockSkewDetectedMs =
    endpointCollectedAtUsed && !Number.isNaN(serverCollectedParsed)
      ? serverCollectedParsed - endpointCollectedParsed
      : 0;

  const windowHours = Math.max(1, Number(logonsData.hoursBack || fallbackHoursBack || 168));
  const windowStartMs = windowEndMs - windowHours * 3600_000;

  const auditLockPolicyEnabled: boolean | null =
    typeof logonsData.auditLockPolicyEnabled === 'boolean' ? logonsData.auditLockPolicyEnabled : null;
  const parsedOldestSec = logonsData.securityLogOldestTime
    ? new Date(logonsData.securityLogOldestTime).getTime()
    : NaN;
  const securityLogOldestMs = Number.isNaN(parsedOldestSec) ? null : parsedOldestSec;

  const normKey = (raw: string) => {
    const s = String(raw || '').trim();
    if (!s) return '';
    const short = s.includes('\\') ? s.split('\\').pop() || s : s;
    return short.trim().toLowerCase();
  };

  const userDisplayMap = new Map<string, string>();
  const registerDisplay = (rawUser: string, rawDomain?: string) => {
    const k = normKey(rawUser);
    if (!k || k.endsWith('$')) return '';
    const candidate =
      rawDomain && !rawUser.includes('\\') ? `${rawDomain}\\${rawUser}` : String(rawUser || '').trim();
    const prev = userDisplayMap.get(k);
    if (!prev || (candidate.includes('\\') && !prev.includes('\\'))) {
      userDisplayMap.set(k, candidate);
    }
    return k;
  };

  const activeSessions: any[] = Array.isArray(logonsData.activeSessions) ? logonsData.activeSessions : [];
  const userSummaries: any[] = Array.isArray(logonsData.userSummaries) ? logonsData.userSummaries : [];
  const allEvents: any[] = Array.isArray(logonsData.events) ? logonsData.events : [];
  const preWindowEventsRaw: any[] = Array.isArray(logonsData.preWindowEvents) ? logonsData.preWindowEvents : [];
  const systemEventsRaw: any[] = Array.isArray(logonsData.systemEvents) ? logonsData.systemEvents : [];

  for (const as of activeSessions) registerDisplay(as.username, as.domain);
  for (const us of userSummaries) registerDisplay(us.username);
  for (const ev of allEvents) registerDisplay(ev.username, ev.domain);
  for (const pev of preWindowEventsRaw) registerDisplay(pev.username, pev.domain);

  const activeByUser = new Map<string, any>();
  const sessPriority: Record<string, number> = { active: 4, locked: 3, disconnected: 2, idle: 1 };
  for (const as of activeSessions) {
    const k = normKey(as.username);
    if (!k) continue;
    const existing = activeByUser.get(k);
    if (!existing || (sessPriority[as.state] || 0) > (sessPriority[existing.state] || 0)) {
      activeByUser.set(k, as);
    }
  }

  const summaryByUser = new Map<string, any>();
  for (const us of userSummaries) {
    const k = normKey(us.username);
    if (k && !summaryByUser.has(k)) summaryByUser.set(k, us);
  }

  // First pass: collect auxiliary non-desktop LogonIds (Scheduled Tasks / Advapi / RunAs LT 2) across pre-window and window
  const auxIgnoredLogonIds = new Set<string>();
  for (const ev of [...preWindowEventsRaw, ...allEvents]) {
    if (isAuxiliaryInteractiveLogon(ev)) {
      const lid = String(ev?.logonId || '').trim().toLowerCase();
      if (lid) auxIgnoredLogonIds.add(lid);
    }
  }

  const eventsByUser = new Map<string, any[]>();
  const failedCountByUser = new Map<string, number>();
  for (const ev of allEvents) {
    const k = normKey(ev.username);
    if (!k) continue;
    if (ev.eventType === 'failed') {
      failedCountByUser.set(k, (failedCountByUser.get(k) || 0) + 1);
      continue;
    }
    if (isAuxiliaryInteractiveLogon(ev)) continue;
    const lid = String(ev.logonId || '').trim().toLowerCase();
    if (
      ev.eventType === 'logoff' &&
      Number(ev.eventId) === 4634 &&
      (![2, 10, 11].includes(Number(ev.logonTypeCode)) || (lid && auxIgnoredLogonIds.has(lid)))
    ) {
      continue;
    }
    const tsMs = ev.timestamp ? new Date(ev.timestamp).getTime() : NaN;
    if (Number.isNaN(tsMs)) continue;
    const list = eventsByUser.get(k) || [];
    list.push({ ...ev, tsMs, kind: 'user' });
    eventsByUser.set(k, list);
  }

  const preEventsByUser = new Map<string, any[]>();
  for (const pev of preWindowEventsRaw) {
    const k = normKey(pev.username);
    if (!k || pev.eventType === 'failed') continue;
    if (isAuxiliaryInteractiveLogon(pev)) continue;
    const lid = String(pev.logonId || '').trim().toLowerCase();
    if (
      pev.eventType === 'logoff' &&
      Number(pev.eventId) === 4634 &&
      (![2, 10, 11].includes(Number(pev.logonTypeCode)) || (lid && auxIgnoredLogonIds.has(lid)))
    ) {
      continue;
    }
    const tsMs = pev.timestamp ? new Date(pev.timestamp).getTime() : NaN;
    if (Number.isNaN(tsMs)) continue;
    const list = preEventsByUser.get(k) || [];
    list.push({ ...pev, tsMs, kind: 'user' });
    preEventsByUser.set(k, list);
  }

  const parsedSystemEvents = systemEventsRaw
    .map((sev: any) => {
      const tsMs = sev.timestamp ? new Date(sev.timestamp).getTime() : NaN;
      if (Number.isNaN(tsMs)) return null;
      return { ...sev, tsMs, kind: 'system' };
    })
    .filter((x): x is any => Boolean(x))
    .filter((x) => x.tsMs <= windowEndMs + 120_000)
    .sort((a, b) => {
      if (a.tsMs !== b.tsMs) return a.tsMs - b.tsMs;
      return (EVENT_PRIORITY[a.eventType] || 99) - (EVENT_PRIORITY[b.eventType] || 99);
    });

  const preSysEvents = parsedSystemEvents.filter((s) => s.tsMs < windowStartMs);
  const inWindowSysEvents = parsedSystemEvents.filter(
    (s) => s.tsMs >= windowStartMs - 1000 && s.tsMs <= windowEndMs + 120_000
  );

  const mapEventToState = (evType: string): { state: SessionStateKind; sub: SessionSubStateKind } => {
    switch (evType) {
      case 'lock':
      case 'sleep':
        return { state: 'locked', sub: 'locked' };
      case 'rdp_disconnect':
        return { state: 'locked', sub: 'rdp_disconnected' };
      case 'logoff':
      case 'shutdown':
      case 'boot':
        return { state: 'logged_off', sub: 'logged_off' };
      default:
        return { state: 'logged_in', sub: 'active' };
    }
  };

  const describeReason = (ev: any): string => {
    if (!ev) return '—';
    if (ev.kind === 'system') {
      if (ev.eventType === 'shutdown') return ev.detail || `System Shutdown (ID ${ev.eventId || 1074})`;
      if (ev.eventType === 'boot') return ev.detail || `System Boot (ID ${ev.eventId || 6005})`;
      if (ev.eventType === 'sleep') return ev.detail || `System Sleep (ID ${ev.eventId || 42})`;
      if (ev.eventType === 'wake') return ev.detail || `System Wake (ID ${ev.eventId || 1})`;
    }
    if (ev.eventType === 'logon') return `Logon (ID ${ev.eventId || 4624})`;
    if (ev.eventType === 'unlock') return `Unlock (ID ${ev.eventId || 4801})`;
    if (ev.eventType === 'rdp_reconnect') return `RDP Reconnect (ID ${ev.eventId || 4778})`;
    if (ev.eventType === 'lock') return `Lock (ID ${ev.eventId || 4800})`;
    if (ev.eventType === 'rdp_disconnect') return `RDP Disconnect (ID ${ev.eventId || 4779})`;
    if (ev.eventType === 'logoff') return `Logoff (ID ${ev.eventId || 4647})`;
    return String(ev.eventType || 'Event');
  };

  const profiles: ComputedUserSessionBreakdown[] = [];

  for (const [uKey, displayName] of userDisplayMap.entries()) {
    const activeSess = activeByUser.get(uKey);
    const uSummary = summaryByUser.get(uKey);
    const userWindowEvs = (eventsByUser.get(uKey) || [])
      .filter((e) => e.tsMs >= windowStartMs - 1000 && e.tsMs <= windowEndMs + 120_000)
      .sort((a, b) => a.tsMs - b.tsMs);
    const userPreEvs = [
      ...(preEventsByUser.get(uKey) || []),
      ...(eventsByUser.get(uKey) || []).filter((e) => e.tsMs < windowStartMs - 1000),
    ].sort((a, b) => a.tsMs - b.tsMs);

    // Union-Find map for UAC split-token pairs (TargetLogonId <-> TargetLinkedLogonId)
    const logonAliasParent = new Map<string, string>();
    const findRoot = (id: string): string => {
      if (!id) return '';
      let cur = id;
      let steps = 0;
      while (logonAliasParent.has(cur) && logonAliasParent.get(cur) !== cur && steps < 10) {
        cur = logonAliasParent.get(cur)!;
        steps += 1;
      }
      return cur;
    };
    const registerLogonPair = (lid?: string, linked?: string) => {
      const a = String(lid || '').trim().toLowerCase();
      const b = String(linked || '').trim().toLowerCase();
      if (!a) return '';
      if (!logonAliasParent.has(a)) logonAliasParent.set(a, a);
      if (b) {
        if (!logonAliasParent.has(b)) logonAliasParent.set(b, b);
        const ra = findRoot(a);
        const rb = findRoot(b);
        const canonical = ra <= rb ? ra : rb;
        logonAliasParent.set(ra, canonical);
        logonAliasParent.set(rb, canonical);
      }
      return findRoot(a);
    };

    for (const ev of [...userPreEvs, ...userWindowEvs]) {
      registerLogonPair(ev.logonId, ev.linkedLogonId);
    }

    const timelineEvents = [...userWindowEvs, ...inWindowSysEvents].sort((a, b) => {
      if (a.tsMs !== b.tsMs) return a.tsMs - b.tsMs;
      const pa = EVENT_PRIORITY[a.eventType] || 50;
      const pb = EVENT_PRIORITY[b.eventType] || 50;
      if (pa !== pb) return pa - pb;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

    const intervals: SessionInterval[] = [];
    let loginCount = 0;
    let screenLockCount = 0;
    let rdpDisconnectCount = 0;
    let logoffCount = 0;
    let unlockOnlyCount = 0;
    let hasScreenLockAuditEvents = false;
    let hasMissingLogoffGap = false;
    const activeSessionGroups = new Set<string>();
    let lastRdpDisconnectMs = -Infinity;
    let lastLockEventMs = -Infinity;
    let lastLogonTransitionMs = -Infinity;
    let lockedBySleep = false;

    const pushInterval = (
      state: SessionStateKind,
      subState: SessionSubStateKind,
      startMs: number,
      endMs: number,
      startReason: string,
      endReason: string,
      isOngoing: boolean,
      isUnclosedFallback = false
    ) => {
      const s = Math.max(windowStartMs, Math.min(windowEndMs, startMs));
      const e = Math.max(s, Math.min(windowEndMs, endMs));
      if (e <= s) return;
      const last = intervals[intervals.length - 1];
      if (
        last &&
        last.state === state &&
        last.subState === subState &&
        Math.abs(last.endMs - s) <= 2000 &&
        !last.isUnclosedFallback &&
        !isUnclosedFallback
      ) {
        last.endMs = e;
        last.durationMs = last.endMs - last.startMs;
        last.endReason = endReason;
        last.isOngoing = isOngoing;
        return;
      }
      intervals.push({
        id: `${uKey}-${intervals.length}-${s}`,
        userKey: uKey,
        displayName,
        state,
        subState,
        startMs: s,
        endMs: e,
        durationMs: e - s,
        startReason,
        endReason,
        isOngoing,
        isUnclosedFallback,
      });
    };

    const hasEventDrivenTimeline = userWindowEvs.length > 0;
    const latestPreEv = userPreEvs.length > 0 ? userPreEvs[userPreEvs.length - 1] : null;
    const latestPreSysShutdownOrBoot =
      [...preSysEvents]
        .filter((s) => s.eventType === 'shutdown' || s.eventType === 'boot')
        .pop() || null;

    if (hasEventDrivenTimeline || latestPreEv || inWindowSysEvents.length > 0) {
      let curState: SessionStateKind = 'logged_off';
      let curSub: SessionSubStateKind = 'logged_off';
      let curReason = 'Window Start (Offline)';

      const liveLogonMs = activeSess?.logonTime ? new Date(activeSess.logonTime).getTime() : NaN;
      const liveStartedBeforeWindow = !Number.isNaN(liveLogonMs) && liveLogonMs < windowStartMs;
      const preSysAfterLiveLogon =
        latestPreSysShutdownOrBoot && liveStartedBeforeWindow && latestPreSysShutdownOrBoot.tsMs > liveLogonMs;

      if (userPreEvs.length > 0) {
        // Replay ALL pre-window user + system events chronologically to reconstruct authentic state at windowStartMs
        const preTimeline = [...userPreEvs, ...preSysEvents].sort((a, b) => {
          if (a.tsMs !== b.tsMs) return a.tsMs - b.tsMs;
          return (EVENT_PRIORITY[a.eventType] || 50) - (EVENT_PRIORITY[b.eventType] || 50);
        });
        for (const pev of preTimeline) {
          if (pev.kind === 'system') {
            if (pev.eventType === 'shutdown' || pev.eventType === 'boot') {
              curState = 'logged_off';
              curSub = 'logged_off';
              curReason = 'Window Start (Offline After Reboot/Shutdown)';
              activeSessionGroups.clear();
              lockedBySleep = false;
            } else if (pev.eventType === 'sleep' && curState === 'logged_in') {
              curState = 'locked';
              curSub = 'locked';
              curReason = `Window Start (${describeReason(pev)} Before Window)`;
              lockedBySleep = true;
            }
            continue;
          }
          const grp = registerLogonPair(pev.logonId, pev.linkedLogonId);
          if (pev.eventType === 'logon') {
            if (grp) activeSessionGroups.add(grp);
            curState = 'logged_in';
            curSub = 'active';
            curReason = `Window Start (${describeReason(pev)} Before Window)`;
            lockedBySleep = false;
          } else if (pev.eventType === 'unlock' || pev.eventType === 'rdp_reconnect') {
            curState = 'logged_in';
            curSub = 'active';
            curReason = `Window Start (${describeReason(pev)} Before Window)`;
            lockedBySleep = false;
          } else if (pev.eventType === 'lock') {
            curState = 'locked';
            curSub = 'locked';
            curReason = `Window Start (${describeReason(pev)} Before Window)`;
            lockedBySleep = false;
          } else if (pev.eventType === 'rdp_disconnect') {
            curState = 'locked';
            curSub = 'rdp_disconnected';
            curReason = `Window Start (${describeReason(pev)} Before Window)`;
            lockedBySleep = false;
          } else if (pev.eventType === 'logoff') {
            if (Number(pev.eventId) === 4634 && grp && activeSessionGroups.size > 0) {
              activeSessionGroups.delete(grp);
              if (activeSessionGroups.size > 0) continue;
            } else {
              activeSessionGroups.clear();
            }
            curState = 'logged_off';
            curSub = 'logged_off';
            curReason = 'Window Start (Offline)';
            lockedBySleep = false;
          }
        }
        // Cross-check with live active session if liveLogonMs predates windowStart & came after pre-sys boot
        if (curState === 'logged_off' && liveStartedBeforeWindow && !preSysAfterLiveLogon) {
          curState = 'logged_in';
          curSub = 'active';
          curReason = 'Window Start (Active Session)';
        }
      } else if (liveStartedBeforeWindow && !preSysAfterLiveLogon) {
        curState = 'logged_in';
        curSub = 'active';
        curReason = 'Window Start (Active Session)';
      } else if (userWindowEvs.length > 0) {
        const firstUserEv = userWindowEvs[0];
        const hasBootOrShutdownBeforeFirst = inWindowSysEvents.some(
          (s) => (s.eventType === 'boot' || s.eventType === 'shutdown') && s.tsMs < firstUserEv.tsMs
        );
        if (!hasBootOrShutdownBeforeFirst) {
          if (
            firstUserEv.eventType === 'lock' ||
            firstUserEv.eventType === 'logoff' ||
            firstUserEv.eventType === 'rdp_disconnect'
          ) {
            curState = 'logged_in';
            curSub = 'active';
            curReason = 'Window Start (Active Session)';
          } else if (firstUserEv.eventType === 'unlock' || firstUserEv.eventType === 'rdp_reconnect') {
            curState = 'locked';
            curSub = firstUserEv.eventType === 'rdp_reconnect' ? 'rdp_disconnected' : 'locked';
            curReason = 'Window Start (Locked/Disconnected)';
          }
        }
      }

      let curStart = windowStartMs;

      for (let evIdx = 0; evIdx < timelineEvents.length; evIdx += 1) {
        const ev = timelineEvents[evIdx];
        const evTs = Math.max(windowStartMs, Math.min(windowEndMs, ev.tsMs));
        const evDesc = describeReason(ev);

        if (ev.kind === 'system') {
          if (ev.eventType === 'shutdown' || ev.eventType === 'boot') {
            if (curState !== 'logged_off') {
              pushInterval(curState, curSub, curStart, evTs, curReason, evDesc, false);
              curState = 'logged_off';
              curSub = 'logged_off';
              curStart = evTs;
              curReason = evDesc;
            }
            activeSessionGroups.clear();
            lockedBySleep = false;
          } else if (ev.eventType === 'sleep') {
            if (curState === 'logged_in') {
              pushInterval(curState, curSub, curStart, evTs, curReason, evDesc, false);
              curState = 'locked';
              curSub = 'locked';
              curStart = evTs;
              curReason = evDesc;
              screenLockCount += 1;
              lockedBySleep = true;
            }
          } else if (ev.eventType === 'wake') {
            // If system woke from sleep without password/lock audit and active usage continued (not immediately sleeping/shutting down), recover logged_in
            if (curState === 'locked' && lockedBySleep) {
              let hasUnlockWithin5m = false;
              let nextNonWake: any = null;
              for (let j = evIdx + 1; j < timelineEvents.length; j += 1) {
                const nxt = timelineEvents[j];
                if (nxt.kind === 'system' && nxt.eventType === 'wake') continue;
                if (!nextNonWake) nextNonWake = nxt;
                if (
                  nxt.kind === 'user' &&
                  (nxt.eventType === 'unlock' ||
                    nxt.eventType === 'rdp_reconnect' ||
                    nxt.eventType === 'lock' ||
                    nxt.eventType === 'logoff' ||
                    nxt.eventType === 'rdp_disconnect') &&
                  nxt.tsMs - ev.tsMs <= 5 * 60_000
                ) {
                  hasUnlockWithin5m = true;
                  break;
                }
                if (nxt.tsMs - ev.tsMs > 5 * 60_000) break;
              }
              const nextIsImmediateSleepOrShutdown =
                nextNonWake &&
                nextNonWake.kind === 'system' &&
                (nextNonWake.eventType === 'sleep' || nextNonWake.eventType === 'shutdown') &&
                nextNonWake.tsMs - ev.tsMs <= 10 * 60_000;
              const liveActiveAfterThis = !nextNonWake && activeSess && activeSess.state === 'active';
              const laterActivityAfterWake =
                nextNonWake &&
                nextNonWake.kind === 'user' &&
                (nextNonWake.eventType === 'lock' ||
                  nextNonWake.eventType === 'logoff' ||
                  nextNonWake.eventType === 'rdp_disconnect');

              if (!hasUnlockWithin5m && !nextIsImmediateSleepOrShutdown && (liveActiveAfterThis || laterActivityAfterWake)) {
                pushInterval(curState, curSub, curStart, evTs, curReason, evDesc, false);
                curState = 'logged_in';
                curSub = 'active';
                curStart = evTs;
                curReason = evDesc;
                lockedBySleep = false;
                lastLogonTransitionMs = evTs;
              }
            }
          }
          continue;
        }

        if (Number(ev.eventId) === 4800 || Number(ev.eventId) === 4801) {
          hasScreenLockAuditEvents = true;
        }

        const grp = registerLogonPair(ev.logonId, ev.linkedLogonId);

        if (ev.eventType === 'logon') {
          const isDuplicateSplitOrLsm =
            (grp && activeSessionGroups.has(grp)) ||
            (curState === 'logged_in' && evTs - lastLogonTransitionMs <= 15_000);
          if (!isDuplicateSplitOrLsm) {
            loginCount += 1;
            lastLogonTransitionMs = evTs;
          }
          if (grp) activeSessionGroups.add(grp);
          lockedBySleep = false;
        } else if (ev.eventType === 'rdp_reconnect') {
          if (curState !== 'logged_in' || evTs - lastLogonTransitionMs > 15_000) {
            loginCount += 1;
            lastLogonTransitionMs = evTs;
          }
          lockedBySleep = false;
        } else if (ev.eventType === 'unlock') {
          if (curState !== 'locked') {
            unlockOnlyCount += 1;
          }
          lockedBySleep = false;
        } else if (ev.eventType === 'lock') {
          // Windows commonly fires 4800 Lock 0-5s after 4779 RDP Disconnect; keep single rdp_disconnected interval
          if (
            curState === 'locked' &&
            curSub === 'rdp_disconnected' &&
            evTs - lastRdpDisconnectMs <= 5000
          ) {
            continue;
          }
          lastLockEventMs = evTs;
          screenLockCount += 1;
          lockedBySleep = false;
        } else if (ev.eventType === 'rdp_disconnect') {
          // Upgrade immediately prior 4800 Lock (<= 5s) into rdp_disconnected rather than double-counting
          if (curState === 'locked' && curSub === 'locked' && evTs - lastLockEventMs <= 5000) {
            curSub = 'rdp_disconnected';
            curReason = evDesc;
            screenLockCount = Math.max(0, screenLockCount - 1);
            rdpDisconnectCount += 1;
            lastRdpDisconnectMs = evTs;
            lockedBySleep = false;
            continue;
          }
          lastRdpDisconnectMs = evTs;
          rdpDisconnectCount += 1;
          lockedBySleep = false;
        } else if (ev.eventType === 'logoff') {
          if (
            Number(ev.eventId) === 4647 ||
            ev.channel === 'TerminalServices-LSM' ||
            ev.channel === 'wtmp'
          ) {
            activeSessionGroups.clear();
          } else if (Number(ev.eventId) === 4634 && grp && activeSessionGroups.size > 0) {
            activeSessionGroups.delete(grp);
            if (activeSessionGroups.size > 0) {
              continue;
            }
          }
          if (curState !== 'logged_off') {
            logoffCount += 1;
          }
          lockedBySleep = false;
        }

        const mapped = mapEventToState(ev.eventType);
        if (mapped.state !== curState || (mapped.state === 'locked' && mapped.sub !== curSub)) {
          pushInterval(curState, curSub, curStart, evTs, curReason, evDesc, false);
          curState = mapped.state;
          curSub = mapped.sub;
          curStart = evTs;
          curReason = evDesc;
        }
      }

      // Trailing interval up to windowEndMs
      if (activeSess) {
        const liveState: SessionStateKind =
          activeSess.state === 'locked' || activeSess.state === 'disconnected' ? 'locked' : 'logged_in';
        const liveSub: SessionSubStateKind =
          activeSess.state === 'locked'
            ? 'locked'
            : activeSess.state === 'disconnected'
            ? 'rdp_disconnected'
            : 'active';

        if (curState === liveState) {
          if (curState === 'locked' && curSub !== liveSub) {
            pushInterval(curState, curSub, curStart, windowEndMs, curReason, 'Current Live Session', true);
          } else {
            pushInterval(
              liveState,
              curState === 'locked' ? curSub : liveSub,
              curStart,
              windowEndMs,
              curReason,
              'Current Live Session',
              true
            );
          }
        } else if (curState === 'logged_off') {
          if (!Number.isNaN(liveLogonMs) && liveLogonMs > curStart && liveLogonMs < windowEndMs) {
            pushInterval('logged_off', 'logged_off', curStart, liveLogonMs, curReason, 'Live Session Logon', false);
            pushInterval(liveState, liveSub, liveLogonMs, windowEndMs, 'Live Session Logon', 'Current Live Session', true);
          } else {
            pushInterval(liveState, liveSub, curStart, windowEndMs, 'Active Live Session', 'Current Live Session', true);
          }
        } else if (curState === 'logged_in' && liveState === 'locked') {
          // Prefer authentic LogonUI.exe CreationDate (lockStartTime) from OS process table before falling back to quser idleTime
          const lockStartMs = activeSess.lockStartTime ? new Date(activeSess.lockStartTime).getTime() : NaN;
          const hasValidLockStart =
            liveSub === 'locked' &&
            !Number.isNaN(lockStartMs) &&
            lockStartMs >= curStart - 2000 &&
            lockStartMs < windowEndMs;
          const idleMs = parseIdleDurationMs(activeSess.idleTime);
          const spanMs = windowEndMs - curStart;

          if (hasValidLockStart) {
            const transitionMs = Math.max(curStart, Math.min(windowEndMs, lockStartMs));
            if (transitionMs - curStart > 1000) {
              pushInterval('logged_in', 'active', curStart, transitionMs, curReason, 'Live Screen Lock (LogonUI)', false);
            }
            pushInterval('locked', 'locked', transitionMs, windowEndMs, 'Live Screen Lock (LogonUI)', 'Current Live State', true);
            screenLockCount += 1;
          } else if (idleMs !== null && idleMs > 0 && idleMs < spanMs) {
            const transitionMs = Math.max(curStart, windowEndMs - idleMs);
            const estReason =
              liveSub === 'rdp_disconnected'
                ? 'Live RDP Disconnect (Idle Estimate)'
                : 'Live Screen Lock (Idle Estimate)';
            pushInterval('logged_in', 'active', curStart, transitionMs, curReason, estReason, false);
            pushInterval('locked', liveSub, transitionMs, windowEndMs, estReason, 'Current Live State', true);
          } else if (spanMs > 60_000) {
            const cutMs = windowEndMs - 1000;
            pushInterval('logged_in', 'active', curStart, cutMs, curReason, 'Active Until Live Check', false);
            pushInterval('locked', liveSub, cutMs, windowEndMs, 'Live State Check (4800 Audit Missing)', 'Current Live State', true);
          } else {
            pushInterval('locked', liveSub, curStart, windowEndMs, curReason, 'Current Live State', true);
          }
        } else {
          // curState === 'locked' && liveState === 'logged_in' (4801/LT7 unlock missing)
          const spanMs = windowEndMs - curStart;
          if (spanMs > 60_000) {
            const cutMs = windowEndMs - 60_000;
            pushInterval(curState, curSub, curStart, cutMs, curReason, 'Locked Until Live Check', false);
            pushInterval('logged_in', 'active', cutMs, windowEndMs, 'Live Active Check (4801 Audit Missing)', 'Current Live State', true);
          } else {
            pushInterval('logged_in', 'active', curStart, windowEndMs, curReason, 'Current Live State', true);
          }
        }
      } else {
        // User is currently offline
        if (curState === 'logged_off') {
          pushInterval('logged_off', 'logged_off', curStart, windowEndMs, curReason, 'Currently Offline', true);
        } else {
          const unloadMs = uSummary?.lastLogoffTime ? new Date(uSummary.lastLogoffTime).getTime() : NaN;
          if (!Number.isNaN(unloadMs) && unloadMs > curStart && unloadMs <= windowEndMs) {
            pushInterval(curState, curSub, curStart, unloadMs, curReason, 'Profile Unload / Logoff', false);
            pushInterval('logged_off', 'logged_off', unloadMs, windowEndMs, 'Profile Unload / Logoff', 'Currently Offline', true);
          } else {
            hasMissingLogoffGap = true;
            pushInterval(
              'logged_off',
              'logged_off',
              curStart,
              windowEndMs,
              'Unrecorded Sign-Off / Log Rotation',
              'Currently Offline',
              true,
              true
            );
          }
        }
      }
    } else {
      // Zero state events & zero preWindow/system events: infer from activeSessions & ProfileList timestamps
      if (activeSess) {
        const liveState: SessionStateKind =
          activeSess.state === 'locked' || activeSess.state === 'disconnected' ? 'locked' : 'logged_in';
        const liveSub: SessionSubStateKind =
          activeSess.state === 'locked'
            ? 'locked'
            : activeSess.state === 'disconnected'
            ? 'rdp_disconnected'
            : 'active';
        const rawStart = activeSess.logonTime ? new Date(activeSess.logonTime).getTime() : NaN;
        const sessionStart =
          !Number.isNaN(rawStart) && rawStart > windowStartMs && rawStart < windowEndMs
            ? rawStart
            : windowStartMs;

        if (sessionStart > windowStartMs) {
          pushInterval('logged_off', 'logged_off', windowStartMs, sessionStart, 'Window Start (Offline)', 'Live Session Logon', false);
          loginCount = Math.max(loginCount, 1);
        }

        if (liveState === 'locked') {
          const lockStartMs = activeSess.lockStartTime ? new Date(activeSess.lockStartTime).getTime() : NaN;
          const hasValidLockStart =
            liveSub === 'locked' &&
            !Number.isNaN(lockStartMs) &&
            lockStartMs >= sessionStart &&
            lockStartMs < windowEndMs;
          const idleMs = parseIdleDurationMs(activeSess.idleTime);
          const spanMs = windowEndMs - sessionStart;
          if (hasValidLockStart) {
            if (lockStartMs - sessionStart > 1000) {
              pushInterval(
                'logged_in',
                'active',
                sessionStart,
                lockStartMs,
                sessionStart > windowStartMs ? 'Live Session Logon' : 'Active Before Window',
                'Live Screen Lock (LogonUI)',
                false
              );
            }
            pushInterval('locked', 'locked', lockStartMs, windowEndMs, 'Live Screen Lock (LogonUI)', 'Current Live Session', true);
            screenLockCount = Math.max(screenLockCount, 1);
          } else if (idleMs !== null && idleMs > 0 && idleMs < spanMs) {
            const transitionMs = Math.max(sessionStart, windowEndMs - idleMs);
            const estReason =
              liveSub === 'rdp_disconnected'
                ? 'Live RDP Disconnect (Idle Estimate)'
                : 'Live Screen Lock (Idle Estimate)';
            pushInterval(
              'logged_in',
              'active',
              sessionStart,
              transitionMs,
              sessionStart > windowStartMs ? 'Live Session Logon' : 'Active Before Window',
              estReason,
              false
            );
            pushInterval('locked', liveSub, transitionMs, windowEndMs, estReason, 'Current Live Session', true);
          } else {
            pushInterval(
              'locked',
              liveSub,
              sessionStart,
              windowEndMs,
              sessionStart > windowStartMs ? 'Live Session Logon' : 'Active Before Window',
              'Current Live Session',
              true
            );
          }
        } else {
          pushInterval(
            'logged_in',
            'active',
            sessionStart,
            windowEndMs,
            sessionStart > windowStartMs ? 'Live Session Logon' : 'Active Before Window',
            'Current Live Session',
            true
          );
        }
      } else {
        const onMs = uSummary?.lastLogonTime ? new Date(uSummary.lastLogonTime).getTime() : NaN;
        const offMs = uSummary?.lastLogoffTime ? new Date(uSummary.lastLogoffTime).getTime() : NaN;
        if (!Number.isNaN(onMs) && !Number.isNaN(offMs) && offMs > onMs && offMs > windowStartMs && onMs < windowEndMs) {
          const s = Math.max(windowStartMs, onMs);
          const e = Math.min(windowEndMs, offMs);
          if (s > windowStartMs) {
            pushInterval('logged_off', 'logged_off', windowStartMs, s, 'Window Start (Offline)', 'Profile Load', false);
          }
          pushInterval('logged_in', 'active', s, e, 'Profile Load', 'Profile Unload', false);
          if (e < windowEndMs) {
            pushInterval('logged_off', 'logged_off', e, windowEndMs, 'Profile Unload', 'Currently Offline', true);
          }
          loginCount = Math.max(loginCount, 1);
          logoffCount = Math.max(logoffCount, 1);
        } else {
          pushInterval('logged_off', 'logged_off', windowStartMs, windowEndMs, 'Window Start (Offline)', 'Currently Offline', true);
        }
      }
    }

    let loggedInMs = 0;
    let screenLockedMs = 0;
    let rdpDisconnectedMs = 0;
    let loggedOffMs = 0;
    for (const iv of intervals) {
      if (iv.state === 'logged_in') {
        loggedInMs += iv.durationMs;
      } else if (iv.state === 'locked') {
        if (iv.subState === 'rdp_disconnected') rdpDisconnectedMs += iv.durationMs;
        else screenLockedMs += iv.durationMs;
      } else {
        loggedOffMs += iv.durationMs;
      }
    }
    const lockedMs = screenLockedMs + rdpDisconnectedMs;
    const totalTrackedMs = Math.max(1, loggedInMs + lockedMs + loggedOffMs);
    const [loggedInPct, screenLockedPct, rdpDisconnectedPct, loggedOffPct] = normalizePercentages([
      loggedInMs,
      screenLockedMs,
      rdpDisconnectedMs,
      loggedOffMs,
    ]);
    const lockedPct = Math.round((screenLockedPct + rdpDisconnectedPct) * 10) / 10;

    const lastInterval = intervals[intervals.length - 1];
    const currentSessionDurationMs = lastInterval?.isOngoing ? lastInterval.durationMs : 0;

    const currentState: ComputedUserSessionBreakdown['currentState'] = activeSess
      ? activeSess.state === 'locked'
        ? 'locked'
        : activeSess.state === 'disconnected'
        ? 'disconnected'
        : 'active'
      : uSummary?.isCurrentlyLoggedIn
      ? uSummary.currentState || 'active'
      : 'offline';

    const lockCount = screenLockCount + rdpDisconnectCount;

    profiles.push({
      userKey: uKey,
      displayName,
      isCurrentlyLoggedIn: Boolean(activeSess || uSummary?.isCurrentlyLoggedIn),
      currentState,
      loggedInMs,
      lockedMs,
      screenLockedMs,
      rdpDisconnectedMs,
      loggedOffMs,
      totalTrackedMs,
      loggedInPct,
      lockedPct,
      screenLockedPct,
      rdpDisconnectedPct,
      loggedOffPct,
      loginCount,
      lockCount,
      screenLockCount,
      rdpDisconnectCount,
      logoffCount,
      failedCount: failedCountByUser.get(uKey) || Number(uSummary?.failedCountInWindow || 0),
      currentSessionDurationMs,
      hasAuditLockEvents: hasScreenLockAuditEvents || auditLockPolicyEnabled === true,
      unlockOnlyCount,
      hasMissingLogoffGap,
      intervals: [...intervals].sort((a, b) => b.startMs - a.startMs),
    });
  }

  profiles.sort((a, b) => {
    if (a.isCurrentlyLoggedIn !== b.isCurrentlyLoggedIn) return a.isCurrentlyLoggedIn ? -1 : 1;
    if (b.loggedInMs + b.lockedMs !== a.loggedInMs + a.lockedMs) {
      return b.loggedInMs + b.lockedMs - (a.loggedInMs + a.lockedMs);
    }
    return a.displayName.localeCompare(b.displayName);
  });

  const primaryConsoleKey = normKey(logonsData.activeLoggedInUser || activeSessions[0]?.username || '');
  return {
    windowStartMs,
    windowEndMs,
    windowHours,
    primaryConsoleKey,
    endpointCollectedAtUsed,
    clockSkewDetectedMs,
    auditLockPolicyEnabled,
    securityLogOldestMs,
    profiles,
  };
}
