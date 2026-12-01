export interface HelpdeskMappedShareRegistryEntry {
  orderIndex: number;
  sid: string;
  ownerUser: string;
  profileState: 'loaded' | 'offline';
  driveLetter: string; // Always normalized e.g. 'Z:'
  remotePath: string; // e.g. '\\fileserver\Finance'
  userName: string;
  providerName: string;
  providerType: number;
  connectionType: number;
  deferFlags: number;
  registryPath: string; // Strictly HKEY_USERS\<SID>\Network\<Letter>
}

export interface HelpdeskMappedShareRegistryBackupRecord {
  id: string;
  targetIp: string;
  hostname: string;
  loggedInUser: string;
  loggedInUserSid: string;
  actorName: string;
  note?: string;
  includeOfflineProfiles: boolean;
  entryCount: number;
  entries: HelpdeskMappedShareRegistryEntry[];
  regContent: string;
  createdAt: string;
  lastRestoredAt?: string;
  lastRestoredBy?: string;
}

export interface HelpdeskMappedShareRestorePlanItem {
  orderIndex: number;
  sid: string;
  ownerUser?: string;
  originalDriveLetter: string;
  targetDriveLetter: string;
  remotePath: string;
  userName?: string;
  providerName?: string;
  providerType?: number;
  connectionType?: number;
  deferFlags?: number;
  enabled: boolean;
}

export const ACTIVE_USER_SID_SENTINEL = 'ACTIVE_USER';

export function normalizeStrictDriveLetterColon(raw: unknown): string {
  const clean = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/:$/, '');
  if (!/^[D-Z]$/.test(clean)) {
    throw new Error(
      `Invalid drive letter "${String(raw || '').trim()}". Only network drive letters D: through Z: are permitted (OS/system drives A:-C: are blocked).`
    );
  }
  return `${clean}:`;
}

export function validateStrictShareRegistrySid(
  raw: unknown,
  allowActiveSentinel = false
): string {
  const sid = String(raw || '').trim();
  if (allowActiveSentinel && sid === ACTIVE_USER_SID_SENTINEL) {
    return ACTIVE_USER_SID_SENTINEL;
  }
  if (!/^S-1-5-21-[0-9-]{6,120}$/.test(sid)) {
    throw new Error(`Invalid Windows user profile SID "${sid || 'empty'}".`);
  }
  return sid;
}

export function validateStrictShareUncPath(rawUnc: unknown): string {
  const raw = String(rawUnc || '')
    .trim()
    .replace(/\//g, '\\')
    .replace(/\\+$/, '');
  if (!raw || raw.length > 260) {
    throw new Error('UNC share path is required and must be at most 260 characters.');
  }
  if (/[\r\n\0"`$|;&<>]/.test(raw)) {
    throw new Error('UNC share path contains forbidden characters.');
  }
  const m = raw.match(/^\\\\([^\\]+)\\([^\\]+)(?:\\(.*))?$/);
  if (!m) {
    throw new Error(
      `UNC share path "${raw}" must follow \\\\Server\\ShareName format.`
    );
  }
  const server = m[1].trim();
  const shareName = m[2].trim();
  const subPath = m[3] ? m[3].trim().replace(/^\\+|\\+$/g, '') : '';
  if (!server || /\s/.test(server) || server.length > 180) {
    throw new Error(`Invalid file server name "${server}" in UNC path.`);
  }
  if (!shareName || shareName === '.' || shareName === '..') {
    throw new Error(`Invalid share folder name "${shareName}" in UNC path.`);
  }
  return subPath ? `\\\\${server}\\${shareName}\\${subPath}` : `\\\\${server}\\${shareName}`;
}

function escapeRegSz(val: string): string {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\r\n\0]/g, '');
}

function unescapeRegSz(val: string): string {
  let out = '';
  for (let i = 0; i < val.length; i++) {
    const ch = val[i];
    if (ch === '\\' && i + 1 < val.length) {
      const nxt = val[i + 1];
      if (nxt === '\\' || nxt === '"') {
        out += nxt;
        i++;
        continue;
      }
    }
    out += ch;
  }
  return out;
}

function formatRegDword(num: unknown, fallback: number): string {
  const parsed = typeof num === 'number' && Number.isFinite(num) && num >= 0
    ? Math.floor(num) >>> 0
    : fallback >>> 0;
  return `dword:${parsed.toString(16).padStart(8, '0')}`;
}

function sanitizeOptionalRegString(raw: unknown, maxLen = 200): string {
  const s = String(raw || '').replace(/[\r\n\0]/g, '').trim();
  return s.slice(0, maxLen);
}

export function normalizeShareRegistryEntry(
  raw: any,
  orderIndex: number
): HelpdeskMappedShareRegistryEntry {
  const sid = validateStrictShareRegistrySid(raw?.sid);
  const driveLetter = normalizeStrictDriveLetterColon(raw?.driveLetter);
  const letterOnly = driveLetter.slice(0, 1);
  const remotePath = validateStrictShareUncPath(raw?.remotePath);
  const providerName =
    sanitizeOptionalRegString(raw?.providerName, 160) || 'Microsoft Windows Network';
  const userName = sanitizeOptionalRegString(raw?.userName, 160);
  const ownerUser = sanitizeOptionalRegString(raw?.ownerUser, 180) || sid;
  const providerType =
    typeof raw?.providerType === 'number' && Number.isFinite(raw.providerType)
      ? Math.floor(raw.providerType)
      : Number.isFinite(Number(raw?.providerType)) && raw?.providerType !== ''
      ? Math.floor(Number(raw.providerType))
      : 131072;
  const connectionType =
    typeof raw?.connectionType === 'number' && Number.isFinite(raw.connectionType)
      ? Math.floor(raw.connectionType)
      : Number.isFinite(Number(raw?.connectionType)) && raw?.connectionType !== ''
      ? Math.floor(Number(raw.connectionType))
      : 1;
  const deferFlags =
    typeof raw?.deferFlags === 'number' && Number.isFinite(raw.deferFlags)
      ? Math.floor(raw.deferFlags)
      : Number.isFinite(Number(raw?.deferFlags)) && raw?.deferFlags !== ''
      ? Math.floor(Number(raw.deferFlags))
      : 4;

  return {
    orderIndex,
    sid,
    ownerUser,
    profileState: raw?.profileState === 'offline' ? 'offline' : 'loaded',
    driveLetter,
    remotePath,
    userName,
    providerName,
    providerType,
    connectionType,
    deferFlags,
    registryPath: `HKEY_USERS\\${sid}\\Network\\${letterOnly}`,
  };
}

export function buildMappedSharesRegContent(
  entries: HelpdeskMappedShareRegistryEntry[],
  meta?: { hostname?: string; targetIp?: string; createdAt?: string }
): string {
  const ordered = [...entries].sort((a, b) => a.orderIndex - b.orderIndex);
  const lines: string[] = [
    'Windows Registry Editor Version 5.00',
    '; NetTopology Agentless HelpDesk - Mapped Network Drives Registry Backup',
    '; Scope: Strictly HKEY_USERS\\<SID>\\Network\\<DriveLetter> ONLY',
  ];
  if (meta?.hostname || meta?.targetIp) {
    lines.push(`; Host: ${meta.hostname || ''} (${meta.targetIp || ''})`);
  }
  if (meta?.createdAt) {
    lines.push(`; CreatedAt: ${meta.createdAt}`);
  }
  lines.push('');

  for (const entry of ordered) {
    const letterOnly = normalizeStrictDriveLetterColon(entry.driveLetter).slice(0, 1);
    const sidClean = validateStrictShareRegistrySid(entry.sid, true);
    const keyRoot =
      sidClean === ACTIVE_USER_SID_SENTINEL
        ? `HKEY_CURRENT_USER\\Network\\${letterOnly}`
        : `HKEY_USERS\\${sidClean}\\Network\\${letterOnly}`;

    lines.push(
      `; #${entry.orderIndex} | User: ${sanitizeOptionalRegString(entry.ownerUser || sidClean, 120)} | ${letterOnly}: -> ${entry.remotePath}`
    );
    lines.push(`[${keyRoot}]`);
    lines.push(`"RemotePath"="${escapeRegSz(entry.remotePath)}"`);
    lines.push(`"UserName"="${escapeRegSz(entry.userName || '')}"`);
    lines.push(
      `"ProviderName"="${escapeRegSz(entry.providerName || 'Microsoft Windows Network')}"`
    );
    lines.push(`"ProviderType"=${formatRegDword(entry.providerType, 131072)}`);
    lines.push(`"ConnectionType"=${formatRegDword(entry.connectionType, 1)}`);
    lines.push(`"DeferFlags"=${formatRegDword(entry.deferFlags, 4)}`);
    lines.push('');
  }

  return lines.join('\r\n');
}

export function parseMappedSharesBackupImport(
  rawInput: string
): {
  format: 'json' | 'reg';
  hostname?: string;
  targetIp?: string;
  entries: HelpdeskMappedShareRegistryEntry[];
} {
  // Normalize UTF-8/UTF-16 BOM and strip null padding from UTF-16LE .reg uploads decoded as Latin1/UTF8
  let text = String(rawInput || '')
    .replace(/^\uFEFF/, '')
    .replace(/\u0000/g, '')
    .trim();

  if (!text) {
    throw new Error('Backup content is empty.');
  }

  if (text.startsWith('{') || text.startsWith('[')) {
    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('Invalid JSON backup file.');
    }
    const rawList: any[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.entries)
      ? parsed.entries
      : [];
    if (rawList.length === 0) {
      throw new Error('JSON backup contains no mapped network drive entries.');
    }
    const entries: HelpdeskMappedShareRegistryEntry[] = rawList.map((item, idx) => {
      const sid = validateStrictShareRegistrySid(item?.sid, true);
      const driveLetter = normalizeStrictDriveLetterColon(item?.driveLetter);
      const letterOnly = driveLetter.slice(0, 1);
      const remotePath = validateStrictShareUncPath(item?.remotePath);
      return {
        orderIndex:
          typeof item?.orderIndex === 'number' && item.orderIndex > 0
            ? Math.floor(item.orderIndex)
            : idx + 1,
        sid,
        ownerUser: sanitizeOptionalRegString(item?.ownerUser, 180) || sid,
        profileState: item?.profileState === 'offline' ? 'offline' : 'loaded',
        driveLetter,
        remotePath,
        userName: sanitizeOptionalRegString(item?.userName, 160),
        providerName:
          sanitizeOptionalRegString(item?.providerName, 160) || 'Microsoft Windows Network',
        providerType: Number.isFinite(Number(item?.providerType))
          ? Math.floor(Number(item.providerType))
          : 131072,
        connectionType: Number.isFinite(Number(item?.connectionType))
          ? Math.floor(Number(item.connectionType))
          : 1,
        deferFlags: Number.isFinite(Number(item?.deferFlags))
          ? Math.floor(Number(item.deferFlags))
          : 4,
        registryPath:
          sid === ACTIVE_USER_SID_SENTINEL
            ? `HKEY_CURRENT_USER\\Network\\${letterOnly}`
            : `HKEY_USERS\\${sid}\\Network\\${letterOnly}`,
      };
    });
    return {
      format: 'json',
      hostname: parsed?.hostname ? String(parsed.hostname) : undefined,
      targetIp: parsed?.targetIp ? String(parsed.targetIp) : undefined,
      entries: entries.sort((a, b) => a.orderIndex - b.orderIndex),
    };
  }

  // .reg format parsing (strictly Network keys ONLY)
  const rawLines = text.split(/\r?\n/);
  // Join line continuations (`\`) if exported by regedit
  const lines: string[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    let line = rawLines[i];
    while (line.endsWith('\\') && i + 1 < rawLines.length) {
      line = line.slice(0, -1) + rawLines[++i].trimStart();
    }
    lines.push(line);
  }

  const headerIdx = lines.findIndex((l) => l.trim().length > 0 && !l.trim().startsWith(';'));
  if (
    headerIdx < 0 ||
    !/^(Windows Registry Editor Version 5\.00|REGEDIT4)$/i.test(lines[headerIdx].trim())
  ) {
    throw new Error(
      'Invalid registry backup file. Expected Windows Registry Editor Version 5.00 (.reg) or NetTopology JSON export.'
    );
  }

  type PendingKey = {
    sid: string;
    driveLetter: string;
    ownerUser: string;
    registryPath: string;
    isContainerOnly: boolean;
    values: Record<string, string | number>;
  };

  const sections: PendingKey[] = [];
  let current: PendingKey | null = null;
  let nextCommentOwner = '';

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    if (trimmed.startsWith(';')) {
      const mOwner = /\|\s*User:\s*([^|]+?)\s*\|/i.exec(trimmed);
      if (mOwner) nextCommentOwner = mOwner[1].trim();
      continue;
    }

    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      const keyName = trimmed.slice(1, -1).trim();
      // Reject deletion sections like [-HKEY_...]
      if (keyName.startsWith('-')) {
        throw new Error(
          `Rejected registry deletion directive "[${keyName}]". Only additive HKEY_USERS\\<SID>\\Network\\<DriveLetter> keys are permitted.`
        );
      }

      const hkuContainer = /^HKEY_USERS\\(S-1-5-21-[0-9-]{6,120})\\Network$/i.exec(keyName);
      const hkcuContainer = /^HKEY_CURRENT_USER\\Network$/i.test(keyName);
      if (hkuContainer || hkcuContainer) {
        current = {
          sid: hkuContainer ? hkuContainer[1] : ACTIVE_USER_SID_SENTINEL,
          driveLetter: '',
          ownerUser: '',
          registryPath: keyName,
          isContainerOnly: true,
          values: {},
        };
        sections.push(current);
        nextCommentOwner = '';
        continue;
      }

      const hkuSub = /^HKEY_USERS\\(S-1-5-21-[0-9-]{6,120})\\Network\\([A-Za-z])$/i.exec(
        keyName
      );
      const hkcuSub = /^HKEY_CURRENT_USER\\Network\\([A-Za-z])$/i.exec(keyName);
      if (!hkuSub && !hkcuSub) {
        throw new Error(
          `Rejected out-of-scope registry key "[${keyName}]". Only HKEY_USERS\\<SID>\\Network\\<DriveLetter> (or HKEY_CURRENT_USER\\Network\\<DriveLetter>) keys are permitted.`
        );
      }

      const sid = hkuSub ? hkuSub[1] : ACTIVE_USER_SID_SENTINEL;
      const letterRaw = hkuSub ? hkuSub[2] : hkcuSub![1];
      const driveLetter = normalizeStrictDriveLetterColon(letterRaw);
      current = {
        sid,
        driveLetter,
        ownerUser:
          nextCommentOwner ||
          (sid === ACTIVE_USER_SID_SENTINEL ? 'Active Logged-In User (HKCU)' : sid),
        registryPath: keyName,
        isContainerOnly: false,
        values: {},
      };
      sections.push(current);
      nextCommentOwner = '';
      continue;
    }

    if (!current) {
      throw new Error(`Unexpected registry content outside key section at line ${i + 1}.`);
    }
    if (current.isContainerOnly) {
      throw new Error(
        `Rejected values inside container key "[${current.registryPath}]". Values are only allowed under Network\\<DriveLetter>.`
      );
    }

    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const rawNamePart = trimmed.slice(0, eqIdx).trim();
    const rawValPart = trimmed.slice(eqIdx + 1).trim();
    if (!rawNamePart.startsWith('"') || !rawNamePart.endsWith('"')) continue;
    const valName = unescapeRegSz(rawNamePart.slice(1, -1));

    if (rawValPart.startsWith('"') && rawValPart.endsWith('"')) {
      current.values[valName] = unescapeRegSz(rawValPart.slice(1, -1));
    } else if (/^dword:([0-9a-fA-F]{1,8})$/i.test(rawValPart)) {
      const hex = rawValPart.slice(6);
      current.values[valName] = parseInt(hex, 16);
    }
  }

  const entries: HelpdeskMappedShareRegistryEntry[] = [];
  let order = 1;
  for (const sec of sections) {
    if (sec.isContainerOnly) continue;
    const remoteRaw = sec.values['RemotePath'];
    if (!remoteRaw || typeof remoteRaw !== 'string') {
      throw new Error(
        `Registry key "[${sec.registryPath}]" is missing a valid "RemotePath" value.`
      );
    }
    const remotePath = validateStrictShareUncPath(remoteRaw);
    entries.push({
      orderIndex: order++,
      sid: sec.sid,
      ownerUser: sec.ownerUser,
      profileState: 'loaded',
      driveLetter: sec.driveLetter,
      remotePath,
      userName: sanitizeOptionalRegString(sec.values['UserName'] || '', 160),
      providerName:
        sanitizeOptionalRegString(sec.values['ProviderName'] || '', 160) ||
        'Microsoft Windows Network',
      providerType:
        typeof sec.values['ProviderType'] === 'number'
          ? sec.values['ProviderType']
          : 131072,
      connectionType:
        typeof sec.values['ConnectionType'] === 'number'
          ? sec.values['ConnectionType']
          : 1,
      deferFlags:
        typeof sec.values['DeferFlags'] === 'number' ? sec.values['DeferFlags'] : 4,
      registryPath: sec.registryPath,
    });
  }

  if (entries.length === 0) {
    throw new Error(
      'No Network mapped drive subkeys (Network\\<DriveLetter>) found inside this .reg file.'
    );
  }

  return { format: 'reg', entries };
}

export function validateMappedShareRestorePlan(
  rawItems: unknown
): HelpdeskMappedShareRestorePlanItem[] {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error('At least one mapped share entry is required to restore.');
  }

  const normalized: HelpdeskMappedShareRestorePlanItem[] = [];
  const seenEnabledTargetBySid = new Set<string>();

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i] as any;
    const enabled = item?.enabled !== false;
    const sid = validateStrictShareRegistrySid(item?.sid, true);
    const targetDriveLetter = normalizeStrictDriveLetterColon(item?.targetDriveLetter);
    const originalDriveLetter = item?.originalDriveLetter
      ? normalizeStrictDriveLetterColon(item.originalDriveLetter)
      : targetDriveLetter;
    const remotePath = validateStrictShareUncPath(item?.remotePath);
    const orderIndex =
      typeof item?.orderIndex === 'number' && Number.isFinite(item.orderIndex) && item.orderIndex > 0
        ? Math.floor(item.orderIndex)
        : i + 1;

    if (enabled) {
      const dedupeKey = `${sid}|${targetDriveLetter}`;
      if (seenEnabledTargetBySid.has(dedupeKey)) {
        throw new Error(
          `Duplicate target drive letter "${targetDriveLetter}" assigned for user "${item?.ownerUser || sid}". Each enabled share per user profile must use a unique drive letter.`
        );
      }
      seenEnabledTargetBySid.add(dedupeKey);
    }

    normalized.push({
      orderIndex,
      sid,
      ownerUser: sanitizeOptionalRegString(item?.ownerUser, 180) || sid,
      originalDriveLetter,
      targetDriveLetter,
      remotePath,
      userName: sanitizeOptionalRegString(item?.userName, 160),
      providerName:
        sanitizeOptionalRegString(item?.providerName, 160) || 'Microsoft Windows Network',
      providerType: Number.isFinite(Number(item?.providerType))
        ? Math.floor(Number(item.providerType))
        : 131072,
      connectionType: Number.isFinite(Number(item?.connectionType))
        ? Math.floor(Number(item.connectionType))
        : 1,
      deferFlags: Number.isFinite(Number(item?.deferFlags))
        ? Math.floor(Number(item.deferFlags))
        : 4,
      enabled,
    });
  }

  normalized.sort((a, b) => a.orderIndex - b.orderIndex);
  const enabledCount = normalized.filter((x) => x.enabled).length;
  if (enabledCount === 0) {
    throw new Error('Select at least one mapped drive entry to restore.');
  }
  return normalized;
}
