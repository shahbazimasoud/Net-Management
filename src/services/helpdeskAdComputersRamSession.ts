import {
  AdComputerReportResult,
  AdComputersConnectionPayload,
  runAdComputersReport,
} from './api';

export type HelpdeskAdComputersSubTab =
  | 'all'
  | 'inactive'
  | 'created'
  | 'modified'
  | 'deleted'
  | 'workstations';

export interface HelpdeskAdComputersRamState {
  ownerUserId: string | null;
  domainController: string;
  ldapProtocol: 'auto' | 'ldaps' | 'ldap';
  winrmProtocol: 'auto' | 'winrm_https' | 'winrm_http' | 'smb_rpc';
  useCustomAdminCreds: boolean;
  adminUsername: string;
  adminPassword: string;
  inactiveDays: number;
  recentDays: number;
  includeSecurityEvents: boolean;
  showAdvancedConn: boolean;
  activeSubTab: HelpdeskAdComputersSubTab;

  reportData: AdComputerReportResult | null;
  loading: boolean;
  error: string | null;
  errorFa: string | null;
}

function createInitialState(): HelpdeskAdComputersRamState {
  return {
    ownerUserId: null,
    domainController: '',
    ldapProtocol: 'auto',
    winrmProtocol: 'auto',
    useCustomAdminCreds: false,
    adminUsername: '',
    adminPassword: '',
    inactiveDays: 90,
    recentDays: 30,
    includeSecurityEvents: true,
    showAdvancedConn: false,
    activeSubTab: 'all',

    reportData: null,
    loading: false,
    error: null,
    errorFa: null,
  };
}

let ramState: HelpdeskAdComputersRamState = createInitialState();
const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

export function subscribeHelpdeskAdComputersRam(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getHelpdeskAdComputersRamSnapshot(): HelpdeskAdComputersRamState {
  return ramState;
}

export function patchHelpdeskAdComputersRamSnapshot(
  patch: Partial<HelpdeskAdComputersRamState>
): void {
  ramState = { ...ramState, ...patch };
  emitChange();
}

export function bindHelpdeskAdComputersRamOwner(userId: string | null | undefined): void {
  const next = userId ? String(userId) : null;
  if (ramState.ownerUserId && next && ramState.ownerUserId !== next) {
    ramState = { ...createInitialState(), ownerUserId: next };
    emitChange();
    return;
  }
  if (!next && ramState.ownerUserId) {
    ramState = createInitialState();
    emitChange();
    return;
  }
  if (ramState.ownerUserId !== next) {
    ramState = { ...ramState, ownerUserId: next };
    emitChange();
  }
}

export function wipeHelpdeskAdComputersRamSession(): void {
  const owner = ramState.ownerUserId;
  ramState = { ...createInitialState(), ownerUserId: owner };
  emitChange();
}

export function wipeHelpdeskAdComputersRamOnLogout(): void {
  ramState = createInitialState();
  emitChange();
}

function buildPayloadFromRam(): AdComputersConnectionPayload {
  return {
    domainController: ramState.domainController.trim() || undefined,
    ldapProtocol: ramState.ldapProtocol,
    winrmProtocol: ramState.winrmProtocol,
    adminUsername:
      ramState.useCustomAdminCreds && ramState.adminUsername.trim()
        ? ramState.adminUsername.trim()
        : undefined,
    adminPassword:
      ramState.useCustomAdminCreds && ramState.adminPassword
        ? ramState.adminPassword
        : undefined,
    inactiveDays: ramState.inactiveDays,
    recentDays: ramState.recentDays,
    includeSecurityEvents: ramState.includeSecurityEvents,
  };
}

export async function runAdComputersReportFromRam(): Promise<void> {
  ramState = {
    ...ramState,
    loading: true,
    error: null,
    errorFa: null,
  };
  emitChange();

  try {
    const res = await runAdComputersReport(buildPayloadFromRam());
    ramState = {
      ...ramState,
      loading: false,
      reportData: res.data,
      error: null,
      errorFa: null,
    };
    emitChange();
  } catch (err: any) {
    ramState = {
      ...ramState,
      loading: false,
      error: String(err?.message || 'Active Directory Computer report failed.'),
      errorFa: String(err?.errorFa || err?.message || 'تهیه گزارش کامپیوترهای اکتیو دایرکتوری ناموفق بود.'),
    };
    emitChange();
  }
}
