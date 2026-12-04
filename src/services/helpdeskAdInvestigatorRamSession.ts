import {
  AdInvestigatorRequestPayload,
  AdInvestigatorResult,
  AdInvestigatorUserSearchItem,
  runAdLockoutInvestigator,
  searchAdInvestigatorUsersApi,
} from './api';

export type HelpdeskAdInvestigatorSubTab =
  | 'lockout_4740'
  | 'restrictions_hygiene'
  | 'group_changes';

export interface HelpdeskAdInvestigatorRamState {
  ownerUserId: string | null;
  targetUsername: string;
  domainController: string;
  ldapProtocol: 'auto' | 'ldaps' | 'ldap';
  winrmProtocol: 'auto' | 'winrm_https' | 'winrm_http' | 'smb_rpc';
  useCustomAdminCreds: boolean;
  adminUsername: string;
  adminPassword: string;
  lookbackHours: number;
  showAdvancedConn: boolean;
  activeSubTab: HelpdeskAdInvestigatorSubTab;

  loading: boolean;
  error: string | null;
  errorFa: string | null;
  result: AdInvestigatorResult | null;
  canViewGroupChangesFromServer: boolean;

  userSearchLoading: boolean;
  userSearchResults: AdInvestigatorUserSearchItem[];
  userSearchError: string | null;
}

function createInitialState(): HelpdeskAdInvestigatorRamState {
  return {
    ownerUserId: null,
    targetUsername: '',
    domainController: '',
    ldapProtocol: 'auto',
    winrmProtocol: 'auto',
    useCustomAdminCreds: false,
    adminUsername: '',
    adminPassword: '',
    lookbackHours: 168,
    showAdvancedConn: false,
    activeSubTab: 'lockout_4740',

    loading: false,
    error: null,
    errorFa: null,
    result: null,
    canViewGroupChangesFromServer: true,

    userSearchLoading: false,
    userSearchResults: [],
    userSearchError: null,
  };
}

let ramState: HelpdeskAdInvestigatorRamState = createInitialState();
const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

export function subscribeHelpdeskAdInvestigatorRam(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getHelpdeskAdInvestigatorRamSnapshot(): HelpdeskAdInvestigatorRamState {
  return ramState;
}

export function patchHelpdeskAdInvestigatorRamSnapshot(
  patch: Partial<HelpdeskAdInvestigatorRamState>
): void {
  ramState = { ...ramState, ...patch };
  emitChange();
}

export function bindHelpdeskAdInvestigatorRamOwner(userId: string | null | undefined): void {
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

export function wipeHelpdeskAdInvestigatorRamSession(): void {
  const owner = ramState.ownerUserId;
  ramState = { ...createInitialState(), ownerUserId: owner };
  emitChange();
}

export function wipeHelpdeskAdInvestigatorRamOnLogout(): void {
  ramState = createInitialState();
  emitChange();
}

function buildPayloadFromRam(overrideUsername?: string): AdInvestigatorRequestPayload {
  const target =
    overrideUsername !== undefined ? overrideUsername.trim() : ramState.targetUsername.trim();
  return {
    targetUsername: target,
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
    lookbackHours: ramState.lookbackHours,
  };
}

export async function searchAdInvestigatorUsersFromRam(query: string): Promise<void> {
  ramState = {
    ...ramState,
    userSearchLoading: true,
    userSearchError: null,
  };
  emitChange();

  try {
    const res = await searchAdInvestigatorUsersApi({
      query: query.trim(),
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
      limit: 15,
    });
    ramState = {
      ...ramState,
      userSearchLoading: false,
      userSearchResults: res.data.items,
      userSearchError: null,
    };
    emitChange();
  } catch (err: any) {
    ramState = {
      ...ramState,
      userSearchLoading: false,
      userSearchResults: [],
      userSearchError: String(err?.message || 'AD user search failed.'),
    };
    emitChange();
  }
}

export async function runAdInvestigateFromRam(overrideUsername?: string): Promise<void> {
  const nextUsername =
    overrideUsername !== undefined ? overrideUsername.trim() : ramState.targetUsername.trim();
  ramState = {
    ...ramState,
    targetUsername: nextUsername,
    loading: true,
    error: null,
    errorFa: null,
  };
  emitChange();

  try {
    const res = await runAdLockoutInvestigator(buildPayloadFromRam(nextUsername));
    ramState = {
      ...ramState,
      loading: false,
      result: res.data,
      canViewGroupChangesFromServer:
        res.permissions?.canViewHelpdeskAdGroupChanges !== false,
      error: null,
      errorFa: null,
    };
    emitChange();
  } catch (err: any) {
    ramState = {
      ...ramState,
      loading: false,
      error: String(err?.message || 'Active Directory lockout & audit investigation failed.'),
      errorFa: String(
        err?.errorFa || err?.message || 'بررسی منشأ قفل و رویدادهای کاربر اکتیودایرکتوری ناموفق بود.'
      ),
    };
    emitChange();
  }
}

export function handoffAndInvestigateFromAdAudit(username?: string): void {
  const clean = String(username || '').trim();
  patchHelpdeskAdInvestigatorRamSnapshot({
    targetUsername: clean,
    activeSubTab: 'lockout_4740',
  });
  void runAdInvestigateFromRam(clean);
}
