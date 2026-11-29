import {
  HelpdeskFortigateConnectorOption,
  HelpdeskFortigateInspectionResult,
  inspectHelpdeskFortigate,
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
}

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
  autoPollMs: 0 | 5000 | 10000;
  loading: boolean;
  polling: boolean;
  error: string | null;
  errorFa: string | null;
  data: HelpdeskFortigateInspectionResult | null;
  bandwidthSamples: FortigateBandwidthSample[];
  lastHistoryId: string | null;
  rateLimit: any | null;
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
    autoPollMs: 0,
    loading: false,
    polling: false,
    error: null,
    errorFa: null,
    data: null,
    bandwidthSamples: [],
    lastHistoryId: null,
    rateLimit: null,
  };
}

let ramState: HelpdeskFortigateRamState = createInitialHelpdeskFortigateRamState();
let activeRunToken = 0;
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

export function bindHelpdeskFortigateRamOwner(
  userId: string | null | undefined,
  defaultUsername?: string | null
): void {
  const normalized = userId ? String(userId) : null;
  if (ramState.ownerUserId && ramState.ownerUserId !== normalized) {
    activeRunToken += 1;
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
  ramState = createInitialHelpdeskFortigateRamState();
  notifyListeners();
}

function appendRealBandwidthSample(
  prevSamples: FortigateBandwidthSample[],
  result: HelpdeskFortigateInspectionResult,
  sameTargetQuery: boolean
): FortigateBandwidthSample[] {
  const nowMs = Date.now();
  const baseSamples = sameTargetQuery ? prevSamples : [];
  const prev = baseSamples.length > 0 ? baseSamples[baseSamples.length - 1] : null;
  const currTx = Math.max(0, Number(result.trafficSummary.totalTxBytes || 0));
  const currRx = Math.max(0, Number(result.trafficSummary.totalRxBytes || 0));

  let txBps: number | null = null;
  let rxBps: number | null = null;
  if (prev) {
    const dtSec = (nowMs - prev.timestampMs) / 1000;
    if (dtSec >= 0.8) {
      const deltaTx = Math.max(0, currTx - prev.totalTxBytes);
      const deltaRx = Math.max(0, currRx - prev.totalRxBytes);
      txBps = (deltaTx * 8) / dtSec;
      rxBps = (deltaRx * 8) / dtSec;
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
    },
  ].slice(-24);
}

export async function runHelpdeskFortigateInspect(opts?: {
  connectorId?: string;
  targetIp?: string;
  targetUsername?: string;
  vdom?: string;
  isLivePoll?: boolean;
}): Promise<HelpdeskFortigateInspectionResult | null> {
  const connectorId = String(opts?.connectorId ?? ramState.connectorId).trim();
  const targetIp = String(opts?.targetIp ?? ramState.targetIp).trim();
  const targetUsername = String(opts?.targetUsername ?? ramState.targetUsername).trim();
  const vdom = String(opts?.vdom ?? ramState.vdom).trim();
  const opUser = String(ramState.operatorUsername || '').trim();
  const opPass = String(ramState.operatorPassword || '');
  const isLivePoll = Boolean(opts?.isLivePoll);

  if (!connectorId) {
    patchHelpdeskFortigateRamSnapshot({
      autoPollMs: 0,
      error: 'Please select a configured FortiGate API firewall connector.',
      errorFa: 'لطفاً ابتدا یکی از فایروال‌های فورتی‌گیت تعریف‌شده در تنظیمات API را انتخاب کنید.',
    });
    return null;
  }

  if (!opUser || !opPass) {
    patchHelpdeskFortigateRamSnapshot({
      autoPollMs: 0,
      error: 'Please enter your HelpDesk operator username and password (kept in RAM only).',
      errorFa: 'برای استعلام، وارد کردن نام کاربری و رمز عبور خود اپراتور (فقط در حافظه موقت RAM) الزامی است.',
    });
    return null;
  }

  if (!targetIp && !targetUsername) {
    patchHelpdeskFortigateRamSnapshot({
      autoPollMs: 0,
      error: 'Enter at least a Target IPv4 Address or Target Username.',
      errorFa: 'حداقل آدرس IP هدف یا نام کاربری هدف (یا هر دو) را وارد کنید.',
    });
    return null;
  }

  const ipv4Regex =
    /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
  if (targetIp && !ipv4Regex.test(targetIp)) {
    patchHelpdeskFortigateRamSnapshot({
      autoPollMs: 0,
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

  patchHelpdeskFortigateRamSnapshot({
    loading: !isLivePoll,
    polling: isLivePoll,
    error: null,
    errorFa: null,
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
    });

    if (isCancelled()) return null;

    const payload = res.data;
    patchHelpdeskFortigateRamSnapshot((prev) => ({
      loading: false,
      polling: false,
      data: payload,
      bandwidthSamples: appendRealBandwidthSample(prev.bandwidthSamples, payload, sameQueryAsLoaded),
      lastHistoryId: res.historyId ?? prev.lastHistoryId,
      rateLimit: res.rateLimit ?? prev.rateLimit,
    }));
    return payload;
  } catch (err: any) {
    if (isCancelled()) return null;
    const msg = String(err?.message || 'Failed to inspect FortiGate user & traffic');
    const msgFa = String(err?.errorFa || msg);
    patchHelpdeskFortigateRamSnapshot({
      loading: false,
      polling: false,
      ...(isLivePoll ? { autoPollMs: 0 } : {}),
      error: msg,
      errorFa: msgFa,
    });
    return null;
  }
}
