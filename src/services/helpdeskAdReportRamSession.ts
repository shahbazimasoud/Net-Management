import {
  AdReportFilterRule,
  AdReportQuerySpec,
  AdReportSavedPreset,
  AdReportScanPayload,
  AdReportScanResult,
  AdReportUserRecord,
  fetchAdReportPresets,
  runAdCustomReportScan,
  saveAdReportPresetsApi,
} from './api';

export interface HelpdeskAdReportRamState {
  ownerUserId: string | null;
  domainController: string;
  ldapProtocol: 'auto' | 'ldaps' | 'ldap';
  useCustomAdminCreds: boolean;
  adminUsername: string;
  adminPassword: string;
  showAdvancedConn: boolean;
  includeAllSchemaAttributes: boolean;
  excludeComputerAccounts: boolean;
  excludeSystemAccounts: boolean;
  extraAttributesText: string;

  // Query Builder State
  selectedDepartments: string[];
  selectedOus: string[];
  excludedOus: string[];
  accountStatus: 'all' | 'enabled' | 'disabled' | 'locked';
  filterLogic: 'AND' | 'OR';
  rules: AdReportFilterRule[];
  selectedColumns: string[];
  activePresetId: string | null;

  reportData: AdReportScanResult | null;
  savedPresets: AdReportSavedPreset[];
  presetsLoaded: boolean;
  loading: boolean;
  savingPreset: boolean;
  error: string | null;
  errorFa: string | null;
}

export const DEFAULT_AD_REPORT_COLUMNS: string[] = [
  'displayName',
  'samAccountName',
  'department',
  'title',
  'mail',
  'telephoneNumber',
  'ipPhone',
  'mobile',
  'accountEnabled',
  'passwordNeverExpires',
  'lastLogon',
];

function createInitialState(): HelpdeskAdReportRamState {
  return {
    ownerUserId: null,
    domainController: '',
    ldapProtocol: 'auto',
    useCustomAdminCreds: false,
    adminUsername: '',
    adminPassword: '',
    showAdvancedConn: false,
    includeAllSchemaAttributes: false,
    excludeComputerAccounts: true,
    excludeSystemAccounts: false,
    extraAttributesText: '',

    selectedDepartments: [],
    selectedOus: [],
    excludedOus: [],
    accountStatus: 'all',
    filterLogic: 'AND',
    rules: [],
    selectedColumns: [...DEFAULT_AD_REPORT_COLUMNS],
    activePresetId: null,

    reportData: null,
    savedPresets: [],
    presetsLoaded: false,
    loading: false,
    savingPreset: false,
    error: null,
    errorFa: null,
  };
}

let ramState: HelpdeskAdReportRamState = createInitialState();
const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

export function subscribeHelpdeskAdReportRam(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getHelpdeskAdReportRamSnapshot(): HelpdeskAdReportRamState {
  return ramState;
}

export function patchHelpdeskAdReportRamSnapshot(
  patch: Partial<HelpdeskAdReportRamState>
): void {
  ramState = { ...ramState, ...patch };
  emitChange();
}

export function bindHelpdeskAdReportRamOwner(userId: string | null | undefined): void {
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

export function wipeHelpdeskAdReportRamSession(): void {
  const owner = ramState.ownerUserId;
  const presets = ramState.savedPresets;
  const presetsLoaded = ramState.presetsLoaded;
  ramState = {
    ...createInitialState(),
    ownerUserId: owner,
    savedPresets: presets,
    presetsLoaded,
  };
  emitChange();
}

export function wipeHelpdeskAdReportRamOnLogout(): void {
  ramState = createInitialState();
  emitChange();
}

export function parseExtraAttributesInput(text: string): string[] {
  return String(text || '')
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => /^[a-zA-Z0-9-]+$/.test(s))
    .slice(0, 40);
}

function buildPayloadFromRam(): AdReportScanPayload {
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
    extraAttributes: parseExtraAttributesInput(ramState.extraAttributesText),
    includeAllSchemaAttributes: ramState.includeAllSchemaAttributes,
    excludeComputerAccounts: ramState.excludeComputerAccounts,
    excludeSystemAccounts: ramState.excludeSystemAccounts,
    querySpec: {
      departments: ramState.selectedDepartments,
      ous: ramState.selectedOus,
      excludedOus: ramState.excludedOus,
      accountStatus: ramState.accountStatus,
      filterLogic: ramState.filterLogic,
      rules: ramState.rules,
    },
  };
}

export async function runAdReportScanFromRam(): Promise<void> {
  ramState = {
    ...ramState,
    loading: true,
    error: null,
    errorFa: null,
  };
  emitChange();

  try {
    const res = await runAdCustomReportScan(buildPayloadFromRam());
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
      error: String(err?.message || 'Active Directory Report scan failed.'),
      errorFa: String(err?.errorFa || err?.message || 'اجرای گزارش‌ساز اکتیو دایرکتوری ناموفق بود.'),
    };
    emitChange();
  }
}

export async function loadAdReportPresetsIntoRam(): Promise<void> {
  try {
    const res = await fetchAdReportPresets();
    ramState = {
      ...ramState,
      savedPresets: Array.isArray(res.presets) ? res.presets : [],
      presetsLoaded: true,
    };
    emitChange();
  } catch {
    ramState = {
      ...ramState,
      presetsLoaded: true,
    };
    emitChange();
  }
}

export async function saveAdReportPresetsFromRam(
  nextPresets: AdReportSavedPreset[]
): Promise<boolean> {
  ramState = { ...ramState, savingPreset: true };
  emitChange();
  try {
    const res = await saveAdReportPresetsApi(nextPresets);
    ramState = {
      ...ramState,
      savedPresets: Array.isArray(res.presets) ? res.presets : nextPresets,
      savingPreset: false,
    };
    emitChange();
    return true;
  } catch {
    ramState = { ...ramState, savingPreset: false };
    emitChange();
    return false;
  }
}

// ============================================================================
// PURE RULE & FIELD EVALUATION HELPERS FOR LIVE UI & EXPORT PARITY
// ============================================================================

export function getAdReportUserFieldValueClient(
  user: AdReportUserRecord,
  attrKey: string
): unknown {
  const raw = String(attrKey || '').trim();
  if (!raw) return '';
  if (raw in user && raw !== 'attributes') {
    return (user as any)[raw];
  }
  const low = raw.toLowerCase();
  for (const [k, v] of Object.entries(user)) {
    if (k !== 'attributes' && k.toLowerCase() === low) {
      return v;
    }
  }
  if (user.attributes && user.attributes[low] !== undefined) {
    return user.attributes[low];
  }
  return '';
}

function isEmptyVal(val: unknown): boolean {
  if (val === undefined || val === null) return true;
  if (typeof val === 'string') return val.trim() === '';
  if (Array.isArray(val)) return val.length === 0;
  return false;
}

function toComparableStr(val: unknown): string {
  if (val === undefined || val === null) return '';
  if (Array.isArray(val)) return val.join(', ');
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  return String(val);
}

export function evaluateAdReportRuleClient(
  user: AdReportUserRecord,
  rule: AdReportFilterRule
): boolean {
  const val = getAdReportUserFieldValueClient(user, rule.attribute);
  const strVal = toComparableStr(val).trim();
  const strLow = strVal.toLowerCase();
  const target = String(rule.value ?? '').trim();
  const targetLow = target.toLowerCase();

  switch (rule.operator) {
    case 'exists':
      if (typeof val === 'boolean') return val === true;
      return !isEmptyVal(val);
    case 'missing':
      if (typeof val === 'boolean') return val === false;
      return isEmptyVal(val);
    case 'is_true':
      return val === true || strLow === 'true' || strLow === '1' || strLow === 'yes';
    case 'is_false':
      return val === false || strLow === 'false' || strLow === '0' || strLow === 'no' || strLow === '';
    case 'equals':
      return strLow === targetLow;
    case 'not_equals':
      return strLow !== targetLow;
    case 'contains':
      return targetLow === '' ? true : strLow.includes(targetLow);
    case 'not_contains':
      return targetLow === '' ? true : !strLow.includes(targetLow);
    case 'starts_with':
      return targetLow === '' ? true : strLow.startsWith(targetLow);
    case 'gt': {
      const a = Number(val);
      const b = Number(target);
      if (Number.isFinite(a) && Number.isFinite(b) && !isEmptyVal(val) && target !== '') {
        return a > b;
      }
      return strLow > targetLow;
    }
    case 'lt': {
      const a = Number(val);
      const b = Number(target);
      if (Number.isFinite(a) && Number.isFinite(b) && !isEmptyVal(val) && target !== '') {
        return a < b;
      }
      return strLow < targetLow;
    }
    default:
      return true;
  }
}

export function filterAdReportUsersClient(
  users: AdReportUserRecord[],
  spec: AdReportQuerySpec,
  searchQuery = ''
): AdReportUserRecord[] {
  const deptSet =
    Array.isArray(spec.departments) && spec.departments.length > 0
      ? new Set(spec.departments.map((d) => String(d || '').trim().toLowerCase()))
      : null;
  const ouSet =
    Array.isArray(spec.ous) && spec.ous.length > 0
      ? new Set(spec.ous.map((o) => String(o || '').trim().toLowerCase()))
      : null;
  const excludedOuSet =
    Array.isArray(spec.excludedOus) && spec.excludedOus.length > 0
      ? new Set(spec.excludedOus.map((o) => String(o || '').trim().toLowerCase()))
      : null;
  const rules = Array.isArray(spec.rules)
    ? spec.rules.filter((r) => Boolean(r && r.attribute && r.operator))
    : [];
  const logic = spec.filterLogic === 'OR' ? 'OR' : 'AND';
  const qLower = searchQuery.trim().toLowerCase();

  return users.filter((u) => {
    if (deptSet) {
      const uDept = (u.department || '').trim().toLowerCase() || '__empty__';
      if (!deptSet.has(uDept)) return false;
    }
    if (ouSet) {
      const uOu = (u.ouPath || '').trim().toLowerCase();
      if (!ouSet.has(uOu)) return false;
    }
    if (excludedOuSet) {
      const uOu = (u.ouPath || '').trim().toLowerCase();
      if (excludedOuSet.has(uOu)) return false;
    }
    if (spec.accountStatus === 'enabled' && !u.accountEnabled) return false;
    if (spec.accountStatus === 'disabled' && u.accountEnabled) return false;
    if (spec.accountStatus === 'locked' && !u.accountLocked) return false;

    if (rules.length > 0) {
      const matched =
        logic === 'OR'
          ? rules.some((r) => evaluateAdReportRuleClient(u, r))
          : rules.every((r) => evaluateAdReportRuleClient(u, r));
      if (!matched) return false;
    }

    if (!qLower) return true;
    return (
      u.displayName.toLowerCase().includes(qLower) ||
      u.samAccountName.toLowerCase().includes(qLower) ||
      u.userPrincipalName.toLowerCase().includes(qLower) ||
      u.department.toLowerCase().includes(qLower) ||
      u.title.toLowerCase().includes(qLower) ||
      u.mail.toLowerCase().includes(qLower) ||
      u.telephoneNumber.toLowerCase().includes(qLower) ||
      u.ipPhone.toLowerCase().includes(qLower) ||
      u.mobile.toLowerCase().includes(qLower) ||
      u.employeeID.toLowerCase().includes(qLower) ||
      u.ouPath.toLowerCase().includes(qLower) ||
      Object.values(u.attributes || {}).some((v) => v.toLowerCase().includes(qLower))
    );
  });
}
