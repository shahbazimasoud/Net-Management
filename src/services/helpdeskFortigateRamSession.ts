import {
  HelpdeskFortigateConnectorOption,
  HelpdeskFortigateInspectionResult,
  HelpdeskUserSearchHit,
  inspectHelpdeskFortigate,
  searchHelpdeskDomainUsers,
} from './api';

export type HelpdeskFortigateSubTab =
  | 'overview'
  | 'bandwidth'
  | 'policies_sessions'
  | 'vpn_paths'
  | 'history';

export interface FortigateBandwidthSample {
  timestampMs: number;
  label: string;
  totalTxBytes: number;
  totalRxBytes: number;
  txBps: number | null;
  rxBps: number | null;
  activeSessionCount: number;
  sessionBytesByKey: Record<string, { tx: number; rx: number }>;
  vpnTxBytes: number;
  vpnRxBytes: number;
  rateSource: 'sessions' | 'vpn_tunnel' | 'none';
}

export type FortigatePollIntervalMs = 0 | 2000 | 5000 | 10000;

export interface HelpdeskFortigateRamState {
  ownerUserId: string | null;
  operatorUsername: string;
  operatorPassword: string;
  connectorId: string;
  connectors: HelpdeskFortigateConnectorOption[];
  targetIp: string;
  targetUsername: string;
  vdom: string;
  activeSubTab: HelpdeskFortigateSubTab;
  autoPollMs: FortigatePollIntervalMs;
  userManualPollOff: boolean;
  consecutivePollErrors: number;
  loading: boolean;
  polling: boolean;
  error: string | null;
  errorFa: string | null;
  data: HelpdeskFortigateInspectionResult | null;
  bandwidthSamples: FortigateBandwidthSample[];
  lastHistoryId: string | null;
  rateLimit: any | null;

  // Ephemeral RAM-only Active Directory user finder state
  adDomainController: string;
  adUseSeparateCreds: boolean;
  adSearchUsername: string;
  adSearchPassword: string;
  adSearching: boolean;
  adSearchError: string | null;
  adSearchErrorFa: string | null;
  adSearchResults: HelpdeskUserSearchHit[];
  adSearchMeta: { domainController: string; domainName: string } | null;
}

function createInitialHelpdeskFortigateRamState(): HelpdeskFortigateRamState {
  return {
    ownerUserId: null,
    operatorUsername: '',
    operatorPassword: '',
    connectorId: '',
    connectors: [],
    targetIp: '',
    targetUsername: '',
    vdom: '',
    activeSubTab: 'overview',
    autoPollMs: 5000,
    userManualPollOff: false,
    consecutivePollErrors: 0,
    loading: false,
    polling: false,
    error: null,
    errorFa: null,
    data: null,
    bandwidthSamples: [],
    lastHistoryId: null,
    rateLimit: null,
    adDomainController: '',
    adUseSeparateCreds: false,
    adSearchUsername: '',
    adSearchPassword: '',
    adSearching: false,
    adSearchError: null,
    adSearchErrorFa: null,
    adSearchResults: [],
    adSearchMeta: null,
  };
}

let ramState: HelpdeskFortigateRamState = createInitialHelpdeskFortigateRamState();
let activeRunToken = 0;
let pollInFlight = false;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {}
  });
}

export function getHelpdeskFortigateRamSnapshot(): HelpdeskFortigateRamState {
  return ramState;
}

export function subscribeHelpdeskFortigateRam(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function patchHelpdeskFortigateRamSnapshot(
  patch:
    | Partial<HelpdeskFortigateRamState>
    | ((prev: HelpdeskFortigateRamState) => Partial<HelpdeskFortigateRamState>)
): void {
  const delta = typeof patch === 'function' ? patch(ramState) : patch;
  ramState = { ...ramState, ...delta };
  notifyListeners();
}

export function setHelpdeskFortigateAutoPoll(ms: FortigatePollIntervalMs): void {
  patchHelpdeskFortigateRamSnapshot({
    autoPollMs: ms,
    userManualPollOff: ms === 0,
  });
}

export function bindHelpdeskFortigateRamOwner(
  userId: string | null | undefined,
  defaultUsername?: string | null
): void {
  const normalized = userId ? String(userId) : null;
  if (ramState.ownerUserId && ramState.ownerUserId !== normalized) {
    activeRunToken += 1;
    pollInFlight = false;
    ramState = createInitialHelpdeskFortigateRamState();
    ramState.ownerUserId = normalized;
    if (defaultUsername) ramState.operatorUsername = String(defaultUsername).trim();
    notifyListeners();
    return;
  }
  const updates: Partial<HelpdeskFortigateRamState> = {};
  if (!ramState.ownerUserId && normalized) updates.ownerUserId = normalized;
  if (!ramState.operatorUsername && defaultUsername) {
    updates.operatorUsername = String(defaultUsername).trim();
  }
  if (Object.keys(updates).length > 0) {
    ramState = { ...ramState, ...updates };
    notifyListeners();
  }
}

export function wipeHelpdeskFortigateRamSession(): void {
  activeRunToken += 1;
  pollInFlight = false;
  const owner = ramState.ownerUserId;
  const connectors = ramState.connectors;
  const opUser = ramState.operatorUsername;
  ramState = {
    ...createInitialHelpdeskFortigateRamState(),
    ownerUserId: owner,
    operatorUsername: opUser,
    connectors,
    connectorId: connectors[0]?.id || '',
  };
  notifyListeners();
}

export function wipeHelpdeskFortigateRamOnLogout(): void {
  activeRunToken += 1;
  pollInFlight = false;
  ramState = createInitialHelpdeskFortigateRamState();
  notifyListeners();
}

export function appendRealBandwidthSample(
  prevSamples: FortigateBandwidthSample[],
  result: HelpdeskFortigateInspectionResult,
  sameTargetQuery: boolean,
  nowMsOverride?: number
): FortigateBandwidthSample[] {
  const nowMs = typeof nowMsOverride === 'number' ? nowMsOverride : Date.now();
  const baseSamples = sameTargetQuery ? prevSamples : [];
  const prev = baseSamples.length > 0 ? baseSamples[baseSamples.length - 1] : null;
  const currTx = Math.max(0, Number(result.trafficSummary.totalTxBytes || 0));
  const currRx = Math.max(0, Number(result.trafficSummary.totalRxBytes || 0));

  const currSessionMap: Record<string, { tx: number; rx: number }> = {};
  for (const s of result.sessions || []) {
    if (!s?.sessionId) continue;
    const sTx = Math.max(0, Number(s.txBytes || 0));
    const sRx = Math.max(0, Number(s.rxBytes || 0));
    const existing = currSessionMap[s.sessionId];
    currSessionMap[s.sessionId] = existing
      ? { tx: existing.tx + sTx, rx: existing.rx + sRx }
      : { tx: sTx, rx: sRx };
  }

  const currVpnTunnelTx = (result.vpnStatus?.tunnels || []).reduce(
    (sum, t) => sum + Math.max(0, Number(t.txBytes || 0)),
    0
  );
  const currVpnTunnelRx = (result.vpnStatus?.tunnels || []).reduce(
    (sum, t) => sum + Math.max(0, Number(t.rxBytes || 0)),
    0
  );

  let txBps: number | null = null;
  let rxBps: number | null = null;
  let rateSource: 'sessions' | 'vpn_tunnel' | 'none' = 'none';

  if (prev) {
    const dtSec = (nowMs - prev.timestampMs) / 1000;
    if (dtSec >= 0.8) {
      let deltaTx = 0;
      let deltaRx = 0;
      const prevMap = prev.sessionBytesByKey || {};
      const sessions = result.sessions || [];
      const seenInDelta = new Set<string>();

      for (const s of sessions) {
        if (!s?.sessionId || seenInDelta.has(s.sessionId)) continue;
        seenInDelta.add(s.sessionId);
        const curEntry = currSessionMap[s.sessionId];
        if (!curEntry) continue;
        const prevEntry = prevMap[s.sessionId];
        if (prevEntry) {
          deltaTx += Math.max(0, curEntry.tx - prevEntry.tx);
          deltaRx += Math.max(0, curEntry.rx - prevEntry.rx);
        } else if (s.durationSec === null || s.durationSec === undefined || s.durationSec <= dtSec + 8) {
          // Brand-new short session opened within this poll window -> include its transferred bytes
          deltaTx += curEntry.tx;
          deltaRx += curEntry.rx;
        }
      }

      if (deltaTx > 0 || deltaRx > 0 || sessions.length > 0) {
        txBps = (deltaTx * 8) / dtSec;
        rxBps = (deltaRx * 8) / dtSec;
        rateSource = 'sessions';
      }

      // Real fallback to monotonic VPN tunnel counter deltas when active session rows yielded 0 delta bytes
      if (
        deltaTx === 0 &&
        deltaRx === 0 &&
        (result.vpnStatus?.tunnels?.length || 0) > 0 &&
        currVpnTunnelTx >= prev.vpnTxBytes &&
        currVpnTunnelRx >= prev.vpnRxBytes &&
        (currVpnTunnelTx > prev.vpnTxBytes || currVpnTunnelRx > prev.vpnRxBytes)
      ) {
        const vpnDeltaTx = currVpnTunnelTx - prev.vpnTxBytes;
        const vpnDeltaRx = currVpnTunnelRx - prev.vpnRxBytes;
        txBps = (vpnDeltaTx * 8) / dtSec;
        rxBps = (vpnDeltaRx * 8) / dtSec;
        rateSource = 'vpn_tunnel';
      } else if (txBps === null && rxBps === null) {
        // Explicit 0 bps measurement only if both previous & current real telemetry had valid counters
        txBps = 0;
        rxBps = 0;
        rateSource = sessions.length > 0 ? 'sessions' : (result.vpnStatus?.tunnels?.length || 0) > 0 ? 'vpn_tunnel' : 'sessions';
      }
    }
  }

  const d = new Date(nowMs);
  const label = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;

  return [
    ...baseSamples,
    {
      timestampMs: nowMs,
      label,
      totalTxBytes: currTx,
      totalRxBytes: currRx,
      txBps,
      rxBps,
      activeSessionCount: Number(result.trafficSummary.activeSessionCount || 0),
      sessionBytesByKey: currSessionMap,
      vpnTxBytes: currVpnTunnelTx,
      vpnRxBytes: currVpnTunnelRx,
      rateSource,
    },
  ].slice(-30);
}

function mergeHistoricalDestinations(
  prevHist: HelpdeskFortigateInspectionResult['trafficSummary']['historicalTopDestinations'],
  nextHist: HelpdeskFortigateInspectionResult['trafficSummary']['historicalTopDestinations'],
  liveDests: HelpdeskFortigateInspectionResult['trafficSummary']['topDestinations'],
  observedAt: string
): HelpdeskFortigateInspectionResult['trafficSummary']['historicalTopDestinations'] {
  const map = new Map<
    string,
    HelpdeskFortigateInspectionResult['trafficSummary']['historicalTopDestinations'][number]
  >();

  for (const item of [...(prevHist || []), ...(nextHist || [])]) {
    if (!item?.dstIp) continue;
    const cur = map.get(item.dstIp);
    if (!cur) {
      map.set(item.dstIp, { ...item });
    } else {
      map.set(item.dstIp, {
        ...cur,
        dstHostname: cur.dstHostname || item.dstHostname,
        dstAddressLabel: cur.dstAddressLabel || item.dstAddressLabel,
        samplePorts: Array.from(new Set([...(cur.samplePorts || []), ...(item.samplePorts || [])])).slice(0, 6),
        sessionCount: Math.max(cur.sessionCount, item.sessionCount),
        txBytes: Math.max(cur.txBytes, item.txBytes),
        rxBytes: Math.max(cur.rxBytes, item.rxBytes),
        totalBytes: Math.max(cur.totalBytes, item.totalBytes),
        lastSeen: item.lastSeen && (!cur.lastSeen || item.lastSeen > cur.lastSeen) ? item.lastSeen : cur.lastSeen,
      });
    }
  }

  for (const live of liveDests || []) {
    if (!live?.dstIp) continue;
    const cur = map.get(live.dstIp);
    if (!cur) {
      map.set(live.dstIp, { ...live, lastSeen: observedAt });
    } else {
      map.set(live.dstIp, {
        ...cur,
        dstHostname: live.dstHostname || cur.dstHostname,
        dstAddressLabel: live.dstAddressLabel || cur.dstAddressLabel,
        samplePorts: Array.from(new Set([...(cur.samplePorts || []), ...(live.samplePorts || [])])).slice(0, 6),
        sessionCount: Math.max(cur.sessionCount, live.sessionCount),
        txBytes: Math.max(cur.txBytes, live.txBytes),
        rxBytes: Math.max(cur.rxBytes, live.rxBytes),
        totalBytes: Math.max(cur.totalBytes, live.totalBytes),
        lastSeen: observedAt,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.totalBytes - a.totalBytes)
    .slice(0, 30);
}

function mergeHistoricalApplications(
  prevHist: HelpdeskFortigateInspectionResult['trafficSummary']['historicalTopApplications'],
  nextHist: HelpdeskFortigateInspectionResult['trafficSummary']['historicalTopApplications'],
  liveApps: HelpdeskFortigateInspectionResult['trafficSummary']['topApplications'],
  observedAt: string
): HelpdeskFortigateInspectionResult['trafficSummary']['historicalTopApplications'] {
  const map = new Map<
    string,
    HelpdeskFortigateInspectionResult['trafficSummary']['historicalTopApplications'][number]
  >();

  const mergeHostArrays = (
    aHosts: HelpdeskFortigateInspectionResult['trafficSummary']['topApplications'][number]['topHosts'],
    bHosts: HelpdeskFortigateInspectionResult['trafficSummary']['topApplications'][number]['topHosts']
  ) => {
    const hMap = new Map<string, { ip: string; address: string; port: number | null; bytes: number }>();
    for (const h of [...(aHosts || []), ...(bHosts || [])]) {
      if (!h?.ip) continue;
      const k = `${h.ip}:${h.port ?? ''}`;
      const ex = hMap.get(k);
      if (!ex) {
        hMap.set(k, { ...h });
      } else {
        hMap.set(k, {
          ip: h.ip,
          address: h.address || ex.address,
          port: h.port ?? ex.port,
          bytes: Math.max(ex.bytes, h.bytes),
        });
      }
    }
    return Array.from(hMap.values())
      .sort((x, y) => y.bytes - x.bytes)
      .slice(0, 6);
  };

  for (const item of [...(prevHist || []), ...(nextHist || [])]) {
    if (!item?.name) continue;
    const cur = map.get(item.name);
    if (!cur) {
      map.set(item.name, { ...item, topHosts: [...(item.topHosts || [])] });
    } else {
      map.set(item.name, {
        ...cur,
        sessionCount: Math.max(cur.sessionCount, item.sessionCount),
        txBytes: Math.max(cur.txBytes, item.txBytes),
        rxBytes: Math.max(cur.rxBytes, item.rxBytes),
        totalBytes: Math.max(cur.totalBytes, item.totalBytes),
        lastSeen: item.lastSeen && (!cur.lastSeen || item.lastSeen > cur.lastSeen) ? item.lastSeen : cur.lastSeen,
        topHosts: mergeHostArrays(cur.topHosts, item.topHosts),
      });
    }
  }

  for (const live of liveApps || []) {
    if (!live?.name) continue;
    const cur = map.get(live.name);
    if (!cur) {
      map.set(live.name, { ...live, lastSeen: observedAt, topHosts: [...(live.topHosts || [])] });
    } else {
      map.set(live.name, {
        ...cur,
        sessionCount: Math.max(cur.sessionCount, live.sessionCount),
        txBytes: Math.max(cur.txBytes, live.txBytes),
        rxBytes: Math.max(cur.rxBytes, live.rxBytes),
        totalBytes: Math.max(cur.totalBytes, live.totalBytes),
        lastSeen: observedAt,
        topHosts: mergeHostArrays(cur.topHosts, live.topHosts),
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.totalBytes - a.totalBytes)
    .slice(0, 30);
}

function mergeHistoricalVpnPaths(
  prevHist: HelpdeskFortigateInspectionResult['vpnStatus']['historicalInternalPaths'],
  nextHist: HelpdeskFortigateInspectionResult['vpnStatus']['historicalInternalPaths'],
  livePaths: HelpdeskFortigateInspectionResult['vpnStatus']['internalPaths'],
  observedAt: string
): HelpdeskFortigateInspectionResult['vpnStatus']['historicalInternalPaths'] {
  const map = new Map<
    string,
    HelpdeskFortigateInspectionResult['vpnStatus']['historicalInternalPaths'][number]
  >();

  for (const item of [...(prevHist || []), ...(nextHist || [])]) {
    if (!item?.destinationIp) continue;
    const k = `${item.srcTunnelIp}->${item.destinationIp}:${item.dstInterface}`;
    const cur = map.get(k);
    if (!cur) {
      map.set(k, { ...item });
    } else {
      map.set(k, {
        ...cur,
        destinationHostname: cur.destinationHostname || item.destinationHostname,
        destinationAddressLabel: cur.destinationAddressLabel || item.destinationAddressLabel,
        dnsRecords: Array.from(new Set([...(cur.dnsRecords || []), ...(item.dnsRecords || [])])).slice(0, 10),
        recordType: cur.recordType || item.recordType,
        recordSource: cur.recordSource || item.recordSource,
        destinationPorts: Array.from(new Set([...(cur.destinationPorts || []), ...(item.destinationPorts || [])])).sort((a, b) => a - b),
        services: Array.from(new Set([...(cur.services || []), ...(item.services || [])])),
        applications: Array.from(new Set([...(cur.applications || []), ...(item.applications || [])])),
        policyNames: Array.from(new Set([...(cur.policyNames || []), ...(item.policyNames || [])])),
        sessionCount: Math.max(cur.sessionCount, item.sessionCount),
        txBytes: Math.max(cur.txBytes, item.txBytes),
        rxBytes: Math.max(cur.rxBytes, item.rxBytes),
        totalBytes: Math.max(cur.totalBytes, item.totalBytes),
        lastSeen: item.lastSeen && (!cur.lastSeen || item.lastSeen > cur.lastSeen) ? item.lastSeen : cur.lastSeen,
      });
    }
  }

  for (const live of livePaths || []) {
    if (!live?.destinationIp) continue;
    const k = `${live.srcTunnelIp}->${live.destinationIp}:${live.dstInterface}`;
    const cur = map.get(k);
    if (!cur) {
      map.set(k, { ...live, lastSeen: observedAt });
    } else {
      map.set(k, {
        ...cur,
        destinationHostname: live.destinationHostname || cur.destinationHostname,
        destinationAddressLabel: live.destinationAddressLabel || cur.destinationAddressLabel,
        dnsRecords: Array.from(new Set([...(live.dnsRecords || []), ...(cur.dnsRecords || [])])).slice(0, 10),
        recordType: live.recordType || cur.recordType,
        recordSource: live.recordSource || cur.recordSource,
        destinationPorts: Array.from(new Set([...(cur.destinationPorts || []), ...(live.destinationPorts || [])])).sort((a, b) => a - b),
        services: Array.from(new Set([...(cur.services || []), ...(live.services || [])])),
        applications: Array.from(new Set([...(cur.applications || []), ...(live.applications || [])])),
        policyNames: Array.from(new Set([...(cur.policyNames || []), ...(live.policyNames || [])])),
        sessionCount: Math.max(cur.sessionCount, live.sessionCount),
        txBytes: Math.max(cur.txBytes, live.txBytes),
        rxBytes: Math.max(cur.rxBytes, live.rxBytes),
        totalBytes: Math.max(cur.totalBytes, live.totalBytes),
        lastSeen: observedAt,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.totalBytes - a.totalBytes || b.sessionCount - a.sessionCount)
    .slice(0, 40);
}

function mergeRetainedTrafficLogs(
  prevLogs: HelpdeskFortigateInspectionResult['retainedTrafficLogs'],
  nextLogs: HelpdeskFortigateInspectionResult['retainedTrafficLogs'],
  isLiveSkippedLogs: boolean,
  liveSessions: HelpdeskFortigateInspectionResult['sessions'],
  observedAt: string
): HelpdeskFortigateInspectionResult['retainedTrafficLogs'] {
  const map = new Map<
    string,
    HelpdeskFortigateInspectionResult['retainedTrafficLogs'][number]
  >();

  const getLogKey = (l: HelpdeskFortigateInspectionResult['retainedTrafficLogs'][number]): string => {
    if (l.logSource === 'live_session') {
      return l.logId;
    }
    return `fg:${l.logId || ''}|${l.timestamp}|${l.srcIp}:${l.srcPort ?? ''}|${l.dstIp}:${l.dstPort ?? ''}|${l.action}|${l.policyId ?? ''}`;
  };

  for (const prev of prevLogs || []) {
    if (!prev) continue;
    map.set(getLogKey(prev), { ...prev });
  }

  if (!isLiveSkippedLogs) {
    for (const nxt of nextLogs || []) {
      if (!nxt) continue;
      const k = getLogKey(nxt);
      const ex = map.get(k);
      if (!ex) {
        map.set(k, { ...nxt });
      } else {
        map.set(k, {
          ...nxt,
          dstHostname: nxt.dstHostname || ex.dstHostname,
          dstAddressLabel: nxt.dstAddressLabel || ex.dstAddressLabel,
          txBytes: Math.max(ex.txBytes, nxt.txBytes),
          rxBytes: Math.max(ex.rxBytes, nxt.rxBytes),
          totalBytes: Math.max(ex.totalBytes, nxt.totalBytes),
        });
      }
    }
  }

  // Always record every active firewall session seen live into Retained History so closed flows never vanish
  for (const s of liveSessions || []) {
    if (!s) continue;
    const liveKey = `live:${s.srcIp}:${s.srcPort ?? ''}->${s.dstIp}:${s.dstPort ?? ''}/${s.protocol}/${s.policyId ?? ''}`;
    const ex = map.get(liveKey);
    const txBytes = Math.max(ex?.txBytes || 0, Number(s.txBytes || 0));
    const rxBytes = Math.max(ex?.rxBytes || 0, Number(s.rxBytes || 0));
    map.set(liveKey, {
      logId: liveKey,
      timestamp: observedAt,
      action: 'accept',
      utmAction: ex?.utmAction || '',
      srcIp: s.srcIp,
      srcPort: s.srcPort,
      dstIp: s.dstIp,
      dstPort: s.dstPort,
      dstHostname: s.dstHostname || ex?.dstHostname || '',
      dstAddressLabel: s.dstAddressLabel || ex?.dstAddressLabel || '',
      url: ex?.url || '',
      protocol: s.protocol,
      service: s.service,
      application: s.application,
      appCategory: s.appCategory,
      username: s.username,
      srcInterface: s.srcInterface,
      dstInterface: s.dstInterface,
      policyId: s.policyId,
      policyName: s.policyName,
      isVpnTraffic: s.isVpnTraffic,
      isInternalDestination: s.isInternalDestination,
      txBytes,
      rxBytes,
      totalBytes: Math.max(ex?.totalBytes || 0, txBytes + rxBytes),
      durationSec: s.durationSec ?? ex?.durationSec ?? null,
      logSource: 'live_session',
    });
  }

  return Array.from(map.values())
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, 400);
}

function mergeMatchedPoliciesWithHistory(
  prevPolicies: HelpdeskFortigateInspectionResult['matchedPolicies'],
  nextPolicies: HelpdeskFortigateInspectionResult['matchedPolicies'],
  isLiveSkippedLogs: boolean,
  observedAt: string
): HelpdeskFortigateInspectionResult['matchedPolicies'] {
  const prevMap = new Map(
    (prevPolicies || []).map((p) => [p.policyId, p])
  );
  const nextIds = new Set((nextPolicies || []).map((p) => p.policyId));

  const merged = (nextPolicies || []).map((np) => {
    const oldP = prevMap.get(np.policyId);
    const liveSeen = np.sessionCount > 0;
    const prevHistCount = oldP ? Math.max(oldP.historicalSessionCount || 0, oldP.sessionCount > 0 ? oldP.sessionCount : 0) : 0;
    const baseNextHist = isLiveSkippedLogs ? prevHistCount : Math.max(prevHistCount, np.historicalSessionCount || 0);
    const mergedHistCount = Math.max(baseNextHist, liveSeen ? np.sessionCount : 0);

    const mergedHistTx = Math.max(
      oldP?.historicalTxBytes || 0,
      isLiveSkippedLogs ? 0 : np.historicalTxBytes || 0,
      liveSeen ? np.txBytes || 0 : 0
    );
    const mergedHistRx = Math.max(
      oldP?.historicalRxBytes || 0,
      isLiveSkippedLogs ? 0 : np.historicalRxBytes || 0,
      liveSeen ? np.rxBytes || 0 : 0
    );

    const mergedLastTs = liveSeen
      ? observedAt
      : !isLiveSkippedLogs && np.lastHistoricalTimestamp
      ? np.lastHistoricalTimestamp
      : oldP?.lastHistoricalTimestamp || np.lastHistoricalTimestamp || null;

    const matchSource: 'live' | 'historical' | 'both' =
      liveSeen && (mergedHistCount > 0 || (oldP && (oldP.historicalSessionCount > 0 || oldP.sessionCount > 0)))
        ? 'both'
        : liveSeen
        ? 'live'
        : 'historical';

    return {
      ...np,
      matchSource,
      historicalSessionCount: mergedHistCount,
      historicalTxBytes: mergedHistTx,
      historicalRxBytes: mergedHistRx,
      lastHistoricalTimestamp: mergedLastTs,
      fortigateHitCount:
        np.fortigateHitCount !== null && np.fortigateHitCount !== undefined
          ? np.fortigateHitCount
          : oldP?.fortigateHitCount ?? null,
      fortigateTotalBytes:
        np.fortigateTotalBytes !== null && np.fortigateTotalBytes !== undefined
          ? np.fortigateTotalBytes
          : oldP?.fortigateTotalBytes ?? null,
      fortigateLastUsed: np.fortigateLastUsed || oldP?.fortigateLastUsed || null,
      blockedCount: Math.max(oldP?.blockedCount || 0, np.blockedCount || 0),
    };
  });

  // Preserve any previously matched policy (either from disk logs OR seen live earlier) even after live sessions close
  for (const oldP of prevPolicies || []) {
    if (!nextIds.has(oldP.policyId) && (oldP.historicalSessionCount > 0 || oldP.sessionCount > 0 || oldP.matchSource === 'historical' || oldP.matchSource === 'both')) {
      merged.push({
        ...oldP,
        matchSource: 'historical',
        historicalSessionCount: Math.max(oldP.historicalSessionCount || 0, oldP.sessionCount || 0),
        historicalTxBytes: Math.max(oldP.historicalTxBytes || 0, oldP.txBytes || 0),
        historicalRxBytes: Math.max(oldP.historicalRxBytes || 0, oldP.rxBytes || 0),
        sessionCount: 0,
        txBytes: 0,
        rxBytes: 0,
        totalBytes: 0,
        blockedCount: oldP.blockedCount ?? 0,
      });
    }
  }

  return merged.sort(
    (a, b) =>
      b.totalBytes +
      (b.historicalTxBytes + b.historicalRxBytes) -
      (a.totalBytes + (a.historicalTxBytes + a.historicalRxBytes))
  );
}

/**
 * Preserves FortiGate's retained logs / policy hits across lightweight `live_metrics` polls AND
 * accumulates real live flows seen during the current inspection session (including sessions and matched policies)
 * so closed flows remain inspectable in Retained History views.
 */
function mergeLiveMetricsWithRetainedHistory(
  prevData: HelpdeskFortigateInspectionResult | null,
  nextData: HelpdeskFortigateInspectionResult,
  sameTargetQuery: boolean
): HelpdeskFortigateInspectionResult {
  const prevRef = sameTargetQuery ? prevData : null;
  const isLiveSkippedLogs = nextData.retainedLogsMeta?.source === 'skipped_live_poll';
  const observedAt = nextData.collectedAt
    ? nextData.collectedAt.replace('T', ' ').slice(0, 19)
    : new Date().toISOString().replace('T', ' ').slice(0, 19);

  const mergedHistoricalDestinations = mergeHistoricalDestinations(
    prevRef?.trafficSummary?.historicalTopDestinations || [],
    nextData.trafficSummary?.historicalTopDestinations || [],
    nextData.trafficSummary?.topDestinations || [],
    observedAt
  );

  const mergedHistoricalApplications = mergeHistoricalApplications(
    prevRef?.trafficSummary?.historicalTopApplications || [],
    nextData.trafficSummary?.historicalTopApplications || [],
    nextData.trafficSummary?.topApplications || [],
    observedAt
  );

  const mergedHistoricalVpnPaths = mergeHistoricalVpnPaths(
    prevRef?.vpnStatus?.historicalInternalPaths || [],
    nextData.vpnStatus?.historicalInternalPaths || [],
    nextData.vpnStatus?.internalPaths || [],
    observedAt
  );

  const mergedRetainedLogs = mergeRetainedTrafficLogs(
    prevRef?.retainedTrafficLogs || [],
    nextData.retainedTrafficLogs || [],
    Boolean(prevRef && isLiveSkippedLogs),
    nextData.sessions || [],
    observedAt
  );

  const mergedPolicies = mergeMatchedPoliciesWithHistory(
    prevRef?.matchedPolicies || [],
    nextData.matchedPolicies || [],
    Boolean(prevRef && isLiveSkippedLogs),
    observedAt
  );

  const baseMeta =
    prevRef && isLiveSkippedLogs ? prevRef.retainedLogsMeta : nextData.retainedLogsMeta;

  return {
    ...nextData,
    adDirectoryProfile: nextData.adDirectoryProfile ?? prevRef?.adDirectoryProfile,
    authServers:
      nextData.authServers && nextData.authServers.length > 0
        ? nextData.authServers
        : prevRef?.authServers || [],
    trafficSummary: {
      ...nextData.trafficSummary,
      matchedPoliciesCount: mergedPolicies.length,
      historicalTopDestinations: mergedHistoricalDestinations,
      historicalTopApplications: mergedHistoricalApplications,
    },
    vpnStatus: {
      ...nextData.vpnStatus,
      historicalInternalPaths: mergedHistoricalVpnPaths,
      configuredDnsServers:
        nextData.vpnStatus?.configuredDnsServers && nextData.vpnStatus.configuredDnsServers.length > 0
          ? nextData.vpnStatus.configuredDnsServers
          : prevRef?.vpnStatus?.configuredDnsServers || [],
    },
    matchedPolicies: mergedPolicies,
    retainedTrafficLogs: mergedRetainedLogs,
    retainedLogsMeta: {
      ...baseMeta,
      available: baseMeta.available || mergedRetainedLogs.length > 0,
      recordCount: mergedRetainedLogs.length,
    },
  };
}

export async function runHelpdeskFortigateInspect(opts?: {
  connectorId?: string;
  targetIp?: string;
  targetUsername?: string;
  vdom?: string;
  isLivePoll?: boolean;
}): Promise<HelpdeskFortigateInspectionResult | null> {
  const isLivePoll = Boolean(opts?.isLivePoll);
  if (isLivePoll && pollInFlight) {
    return null;
  }

  const connectorId = String(opts?.connectorId ?? ramState.connectorId).trim();
  const targetIp = String(opts?.targetIp ?? ramState.targetIp).trim();
  const targetUsername = String(opts?.targetUsername ?? ramState.targetUsername).trim();
  const vdom = String(opts?.vdom ?? ramState.vdom).trim();
  const opUser = String(ramState.operatorUsername || '').trim();
  const opPass = String(ramState.operatorPassword || '');

  if (!connectorId) {
    patchHelpdeskFortigateRamSnapshot({
      error: 'Please select a configured FortiGate API firewall connector.',
      errorFa: 'لطفاً ابتدا یکی از فایروال‌های فورتی‌گیت تعریف‌شده در تنظیمات API را انتخاب کنید.',
    });
    return null;
  }

  if (!opUser || !opPass) {
    patchHelpdeskFortigateRamSnapshot({
      error: 'Please enter your HelpDesk operator username and password (kept in RAM only).',
      errorFa: 'برای استعلام، وارد کردن نام کاربری و رمز عبور خود اپراتور (فقط در حافظه موقت RAM) الزامی است.',
    });
    return null;
  }

  if (!targetIp && !targetUsername) {
    patchHelpdeskFortigateRamSnapshot({
      error: 'Enter at least a Target IPv4 Address or Target Username.',
      errorFa: 'حداقل آدرس IP هدف یا نام کاربری هدف (یا هر دو) را وارد کنید.',
    });
    return null;
  }

  const ipv4Regex =
    /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
  if (targetIp && !ipv4Regex.test(targetIp)) {
    patchHelpdeskFortigateRamSnapshot({
      error: `Invalid IPv4 address "${targetIp}".`,
      errorFa: `فرمت آدرس IP نامعتبر است: «${targetIp}».`,
    });
    return null;
  }

  if (opts?.targetIp !== undefined || opts?.targetUsername !== undefined || opts?.connectorId !== undefined) {
    patchHelpdeskFortigateRamSnapshot({
      connectorId,
      targetIp,
      targetUsername,
      vdom,
    });
  }

  const myToken = isLivePoll ? activeRunToken : (activeRunToken += 1);
  const isCancelled = () => myToken !== activeRunToken;

  const sameQueryAsLoaded = Boolean(
    ramState.data &&
      ramState.data.connector.id === connectorId &&
      ramState.data.query.targetIp === targetIp &&
      ramState.data.query.targetUsername.toLowerCase() === targetUsername.toLowerCase()
  );

  if (isLivePoll) pollInFlight = true;

  patchHelpdeskFortigateRamSnapshot({
    loading: !isLivePoll,
    polling: isLivePoll,
    error: null,
    errorFa: null,
    ...(!isLivePoll && !ramState.userManualPollOff && ramState.autoPollMs === 0
      ? { autoPollMs: 5000 }
      : {}),
  });

  try {
    const res = await inspectHelpdeskFortigate({
      connectorId,
      targetIp: targetIp || undefined,
      targetUsername: targetUsername || undefined,
      vdom: vdom || undefined,
      operatorUsername: opUser,
      operatorPassword: opPass,
      skipHistory: isLivePoll,
      pollMode: isLivePoll ? 'live_metrics' : 'full',
    });

    if (isCancelled()) return null;

    const mergedPayload = mergeLiveMetricsWithRetainedHistory(
      ramState.data,
      res.data,
      sameQueryAsLoaded
    );

    patchHelpdeskFortigateRamSnapshot((prev) => ({
      loading: false,
      polling: false,
      consecutivePollErrors: 0,
      data: mergedPayload,
      bandwidthSamples: appendRealBandwidthSample(
        prev.bandwidthSamples,
        mergedPayload,
        sameQueryAsLoaded
      ),
      lastHistoryId: res.historyId ?? prev.lastHistoryId,
      rateLimit: res.data.rateGuard ?? res.rateLimit ?? prev.rateLimit,
    }));
    return mergedPayload;
  } catch (err: any) {
    if (isCancelled()) return null;
    const msg = String(err?.message || 'Failed to inspect FortiGate user & traffic');
    const msgFa = String(err?.errorFa || msg);
    const status = Number(err?.status || err?.statusCode || 0);
    const isAuthOrRateFatal =
      status === 401 ||
      status === 403 ||
      /unauthorized|forbidden|http\s*40[13]|invalid\s+password|rate\s+limit/i.test(msg);

    patchHelpdeskFortigateRamSnapshot((prev) => {
      const nextErrCount = isLivePoll ? prev.consecutivePollErrors + 1 : 0;
      const shouldStopPoll = isLivePoll && (isAuthOrRateFatal || nextErrCount >= 3);
      return {
        loading: false,
        polling: false,
        consecutivePollErrors: nextErrCount,
        ...(shouldStopPoll ? { autoPollMs: 0 } : {}),
        error: msg,
        errorFa: msgFa,
      };
    });
    return null;
  } finally {
    if (isLivePoll) pollInFlight = false;
  }
}

export async function runHelpdeskFortigateAdUserSearch(
  query: string
): Promise<HelpdeskUserSearchHit[]> {
  const adminUsername = (
    ramState.adUseSeparateCreds ? ramState.adSearchUsername : ramState.operatorUsername
  ).trim();
  const adminPassword = ramState.adUseSeparateCreds
    ? ramState.adSearchPassword
    : ramState.operatorPassword;

  if (!adminUsername || !adminPassword) {
    patchHelpdeskFortigateRamSnapshot({
      adSearchError:
        'Enter Operator Username and Password above (or separate AD credentials) to search Active Directory.',
      adSearchErrorFa:
        'برای جستجو در Active Directory ابتدا نام کاربری و رمز اپراتور بالا (یا حساب مجزای AD) را وارد کنید.',
    });
    return [];
  }

  patchHelpdeskFortigateRamSnapshot({
    adSearching: true,
    adSearchError: null,
    adSearchErrorFa: null,
  });

  try {
    const res = await searchHelpdeskDomainUsers({
      query: String(query || '').trim() || undefined,
      adminUsername,
      adminPassword,
      domainController: ramState.adDomainController.trim() || undefined,
      ldapProtocol: 'auto',
      limit: 50,
    });
    patchHelpdeskFortigateRamSnapshot({
      adSearching: false,
      adSearchResults: res.data.users || [],
      adSearchMeta: {
        domainController: res.data.domainController,
        domainName: res.data.domainName,
      },
      rateLimit: res.rateLimit ?? ramState.rateLimit,
    });
    return res.data.users || [];
  } catch (err: any) {
    const msg = String(err?.message || 'Active Directory user search failed.');
    const msgFa = String(err?.errorFa || err?.message || 'جستجوی کاربران در Active Directory ناموفق بود.');
    patchHelpdeskFortigateRamSnapshot({
      adSearching: false,
      adSearchError: msg,
      adSearchErrorFa: msgFa,
    });
    return [];
  }
}
