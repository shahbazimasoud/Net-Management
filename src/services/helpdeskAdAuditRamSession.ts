import {
  AdAuditConnectionPayload,
  AdSecurityAndHygieneAuditResult,
  AdUserGroupDrilldownResult,
  fetchAdAuditUserGroupDrilldown,
  runAdSecurityAndHygieneAudit,
} from './api';

export type HelpdeskAdAuditSubTab =
  | 'privileged'
  | 'failed_logons'
  | 'expiring'
  | 'uac_flags'
  | 'password_age'
  | 'restrictions'
  | 'hygiene';

export interface HelpdeskAdAuditRamState {
  ownerUserId: string | null;
  domainController: string;
  ldapProtocol: 'auto' | 'ldaps' | 'ldap';
  useCustomAdminCreds: boolean;
  adminUsername: string;
  adminPassword: string;
  expiringWithinDays: number;
  stalePasswordMonths: number;
  multiDcEnabled: boolean;
  showAdvancedConn: boolean;
  activeSubTab: HelpdeskAdAuditSubTab;

  auditData: AdSecurityAndHygieneAuditResult | null;
  loading: boolean;
  error: string | null;
  errorFa: string | null;

  drilldownOpen: boolean;
  drilldownMinimized: boolean;
  drilldownLoading: boolean;
  drilldownError: string | null;
  drilldownTargetLabel: string;
  drilldownTargetSam: string;
  drilldownTargetDn: string;
  drilldownData: AdUserGroupDrilldownResult | null;
}

function createInitialState(): HelpdeskAdAuditRamState {
  return {
    ownerUserId: null,
    domainController: '',
    ldapProtocol: 'auto',
    useCustomAdminCreds: false,
    adminUsername: '',
    adminPassword: '',
    expiringWithinDays: 30,
    stalePasswordMonths: 6,
    multiDcEnabled: true,
    showAdvancedConn: false,
    activeSubTab: 'privileged',

    auditData: null,
    loading: false,
    error: null,
    errorFa: null,

    drilldownOpen: false,
    drilldownMinimized: false,
    drilldownLoading: false,
    drilldownError: null,
    drilldownTargetLabel: '',
    drilldownTargetSam: '',
    drilldownTargetDn: '',
    drilldownData: null,
  };
}

let ramState: HelpdeskAdAuditRamState = createInitialState();
const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

export function subscribeHelpdeskAdAuditRam(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getHelpdeskAdAuditRamSnapshot(): HelpdeskAdAuditRamState {
  return ramState;
}

export function patchHelpdeskAdAuditRamSnapshot(patch: Partial<HelpdeskAdAuditRamState>): void {
  ramState = { ...ramState, ...patch };
  emitChange();
}

export function bindHelpdeskAdAuditRamOwner(userId: string | null | undefined): void {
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

export function wipeHelpdeskAdAuditRamSession(): void {
  const owner = ramState.ownerUserId;
  ramState = { ...createInitialState(), ownerUserId: owner };
  emitChange();
}

export function wipeHelpdeskAdAuditRamOnLogout(): void {
  ramState = createInitialState();
  emitChange();
}

function buildPayloadFromRam(): AdAuditConnectionPayload {
  return {
    domainController: ramState.domainController.trim() || undefined,
    ldapProtocol: ramState.ldapProtocol,
    adminUsername:
      ramState.useCustomAdminCreds && ramState.adminUsername.trim()
        ? ramState.adminUsername.trim()
        : undefined,
    adminPassword:
      ramState.useCustomAdminCreds && ramState.adminPassword
        ? ramState.adminPassword
        : undefined,
    expiringWithinDays: ramState.expiringWithinDays,
    stalePasswordMonths: ramState.stalePasswordMonths,
    multiDcEnabled: ramState.multiDcEnabled,
  };
}

export async function runAdAuditScanFromRam(): Promise<void> {
  ramState = {
    ...ramState,
    loading: true,
    error: null,
    errorFa: null,
  };
  emitChange();

  try {
    const res = await runAdSecurityAndHygieneAudit(buildPayloadFromRam());
    ramState = {
      ...ramState,
      loading: false,
      auditData: res.data,
      error: null,
      errorFa: null,
    };
    emitChange();
  } catch (err: any) {
    ramState = {
      ...ramState,
      loading: false,
      error: String(err?.message || 'Active Directory security audit scan failed.'),
      errorFa: String(err?.errorFa || err?.message || 'اسکن امنیتی اکتیودایرکتوری ناموفق بود.'),
    };
    emitChange();
  }
}

export async function openAdAuditUserGroupsDrilldown(target: {
  distinguishedName: string;
  samAccountName: string;
  displayName?: string;
}): Promise<void> {
  ramState = {
    ...ramState,
    drilldownOpen: true,
    drilldownMinimized: false,
    drilldownLoading: true,
    drilldownError: null,
    drilldownTargetLabel: target.displayName || target.samAccountName,
    drilldownTargetSam: target.samAccountName,
    drilldownTargetDn: target.distinguishedName,
    drilldownData: null,
  };
  emitChange();

  try {
    const res = await fetchAdAuditUserGroupDrilldown({
      ...buildPayloadFromRam(),
      distinguishedName: target.distinguishedName,
      samAccountName: target.samAccountName,
    });
    ramState = {
      ...ramState,
      drilldownLoading: false,
      drilldownData: res.data,
      drilldownError: null,
    };
    emitChange();
  } catch (err: any) {
    ramState = {
      ...ramState,
      drilldownLoading: false,
      drilldownError: String(err?.message || 'Failed to retrieve AD user group memberships.'),
    };
    emitChange();
  }
}
