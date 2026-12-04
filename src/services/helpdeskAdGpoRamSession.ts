import {
  AdGpoReportConnectionPayload,
  AdGpoReportResult,
  runAdGpoReport,
} from './api';

export type HelpdeskAdGpoSubTab =
  | 'all'
  | 'new'
  | 'modified'
  | 'deleted'
  | 'ou_links';

export interface HelpdeskAdGpoRamState {
  ownerUserId: string | null;
  domainController: string;
  ldapProtocol: 'auto' | 'ldaps' | 'ldap';
  winrmProtocol: 'auto' | 'winrm_https' | 'winrm_http' | 'smb_rpc';
  useCustomAdminCreds: boolean;
  adminUsername: string;
  adminPassword: string;
  lookbackDays: number;
  includeSecurityEvents: boolean;
  showAdvancedConn: boolean;
  activeSubTab: HelpdeskAdGpoSubTab;

  reportData: AdGpoReportResult | null;
  loading: boolean;
  error: string | null;
  errorFa: string | null;
}

function createInitialState(): HelpdeskAdGpoRamState {
  return {
    ownerUserId: null,
    domainController: '',
    ldapProtocol: 'auto',
    winrmProtocol: 'auto',
    useCustomAdminCreds: false,
    adminUsername: '',
    adminPassword: '',
    lookbackDays: 30,
    includeSecurityEvents: true,
    showAdvancedConn: false,
    activeSubTab: 'all',

    reportData: null,
    loading: false,
    error: null,
    errorFa: null,
  };
}

let ramState: HelpdeskAdGpoRamState = createInitialState();
const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

export function subscribeHelpdeskAdGpoRam(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getHelpdeskAdGpoRamSnapshot(): HelpdeskAdGpoRamState {
  return ramState;
}

export function patchHelpdeskAdGpoRamSnapshot(patch: Partial<HelpdeskAdGpoRamState>): void {
  ramState = { ...ramState, ...patch };
  emitChange();
}

export function bindHelpdeskAdGpoRamOwner(userId: string | null | undefined): void {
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

export function wipeHelpdeskAdGpoRamSession(): void {
  const owner = ramState.ownerUserId;
  ramState = { ...createInitialState(), ownerUserId: owner };
  emitChange();
}

export function wipeHelpdeskAdGpoRamOnLogout(): void {
  ramState = createInitialState();
  emitChange();
}

function buildPayloadFromRam(): AdGpoReportConnectionPayload {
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
    lookbackDays: ramState.lookbackDays,
    includeSecurityEvents: ramState.includeSecurityEvents,
  };
}

export async function runAdGpoReportFromRam(): Promise<void> {
  ramState = {
    ...ramState,
    loading: true,
    error: null,
    errorFa: null,
  };
  emitChange();

  try {
    const res = await runAdGpoReport(buildPayloadFromRam());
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
      error: String(err?.message || 'Active Directory Group Policy (GPO) report failed.'),
      errorFa: String(err?.errorFa || err?.message || 'تهیه گزارش Group Policy (GPO) ناموفق بود.'),
    };
    emitChange();
  }
}
