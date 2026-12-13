export interface ImagicleServerTimeZoneInfo {
  timeZone: string;
  utcOffsetMinutes: number;
  label: string;
}

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function formatUtcOffsetString(utcOffsetMinutes: number): string {
  const totalMin = Math.round(Number(utcOffsetMinutes || 0));
  const sign = totalMin >= 0 ? '+' : '-';
  const abs = Math.abs(totalMin);
  const hh = Math.floor(abs / 60);
  const mm = abs % 60;
  return `UTC${sign}${pad2(hh)}:${pad2(mm)}`;
}

/**
 * Resolves the IANA timezone and current UTC offset of the panel host machine.
 * On the backend Node process this reflects the OS / TZ where the panel is installed.
 */
export function getPanelServerTimeZoneInfo(atMs: number = Date.now()): ImagicleServerTimeZoneInfo {
  const safeMs = Number.isFinite(atMs) ? atMs : Date.now();
  const d = new Date(safeMs);

  let timeZone = '';
  try {
    const envTz =
      typeof process !== 'undefined' && process.env && typeof process.env.TZ === 'string'
        ? process.env.TZ.trim()
        : '';
    if (envTz) {
      // Validate TZ against Intl so non-IANA strings like ":UTC" still fall back gracefully if needed
      new Intl.DateTimeFormat('en-US', { timeZone: envTz }).format(d);
      timeZone = envTz;
    }
  } catch {
    timeZone = '';
  }

  if (!timeZone) {
    try {
      timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      timeZone = '';
    }
  }

  const fallbackOffset = -d.getTimezoneOffset();
  let utcOffsetMinutes = fallbackOffset === 0 ? 0 : fallbackOffset;
  if (timeZone) {
    const zp = getZonedDateParts(safeMs, timeZone);
    if (zp) {
      const wallAsUtcMs = Date.UTC(zp.year, zp.month - 1, zp.day, zp.hour, zp.minute, zp.second, 0);
      const epochSecMs = Math.floor(safeMs / 1000) * 1000;
      const computed = Math.round((wallAsUtcMs - epochSecMs) / 60_000);
      if (Number.isFinite(computed) && Math.abs(computed) <= 840) {
        utcOffsetMinutes = computed === 0 ? 0 : computed;
      }
    }
  }

  const offsetLabel = formatUtcOffsetString(utcOffsetMinutes);
  const label = timeZone ? `${timeZone} (${offsetLabel})` : offsetLabel;

  return {
    timeZone,
    utcOffsetMinutes,
    label,
  };
}

function getZonedPartsFormatter(timeZone: string): Intl.DateTimeFormat | null {
  const clean = String(timeZone || '').trim();
  if (!clean) return null;
  const cached = partsFormatterCache.get(clean);
  if (cached) return cached;
  try {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: clean,
      hourCycle: 'h23',
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    partsFormatterCache.set(clean, fmt);
    return fmt;
  } catch {
    return null;
  }
}

export interface ImagicleZonedDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dow: number;
  dateKey: string;
}

/**
 * Extracts calendar and wall-clock components of `ms` inside the given IANA `timeZone`
 * (or fixed UTC offset fallback in minutes if `timeZone` is unavailable/unrecognized).
 */
export function getZonedDateParts(
  ms: number,
  timeZone?: string | null,
  fallbackOffsetMinutes?: number | null
): ImagicleZonedDateParts | null {
  if (!Number.isFinite(ms)) return null;

  if (timeZone) {
    const fmt = getZonedPartsFormatter(timeZone);
    if (fmt) {
      try {
        const parts = fmt.formatToParts(new Date(ms));
        let year = 0;
        let month = 0;
        let day = 0;
        let hour = 0;
        let minute = 0;
        let second = 0;
        let dow = 0;

        for (const p of parts) {
          if (p.type === 'year') year = Number(p.value);
          else if (p.type === 'month') month = Number(p.value);
          else if (p.type === 'day') day = Number(p.value);
          else if (p.type === 'hour') {
            const h = Number(p.value);
            hour = h === 24 ? 0 : h;
          } else if (p.type === 'minute') minute = Number(p.value);
          else if (p.type === 'second') second = Number(p.value);
          else if (p.type === 'weekday') {
            dow = WEEKDAY_MAP[p.value] ?? 0;
          }
        }

        if (year > 0 && month > 0 && day > 0) {
          return {
            year,
            month,
            day,
            hour,
            minute,
            second,
            dow,
            dateKey: `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`,
          };
        }
      } catch {
        // Fall through to offset arithmetic
      }
    }
  }

  const d = new Date(ms);
  const offsetMin =
    fallbackOffsetMinutes !== undefined &&
    fallbackOffsetMinutes !== null &&
    Number.isFinite(fallbackOffsetMinutes)
      ? fallbackOffsetMinutes
      : -d.getTimezoneOffset();

  const shifted = new Date(ms + offsetMin * 60_000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();
  const dow = shifted.getUTCDay();

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dow,
    dateKey: `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`,
  };
}

/**
 * Converts a wall-clock date & time in the specified IANA `timeZone` (or fixed UTC offset fallback)
 * into a UTC epoch millisecond timestamp, handling half-hour offsets and DST transitions cleanly.
 */
export function zonedWallClockToUtcMs(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  ms = 0,
  timeZone?: string | null,
  fallbackOffsetMinutes?: number | null
): number {
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  let candidate = targetAsUtc;
  for (let pass = 0; pass < 2; pass++) {
    const zp = getZonedDateParts(candidate, timeZone, fallbackOffsetMinutes);
    if (!zp) {
      return new Date(year, month - 1, day, hour, minute, second, ms).getTime();
    }
    const renderedAsUtc = Date.UTC(zp.year, zp.month - 1, zp.day, zp.hour, zp.minute, zp.second, ms);
    const diff = targetAsUtc - renderedAsUtc;
    if (diff === 0) break;
    candidate += diff;
  }
  return candidate;
}

export function getIsoWeekInfoInTimeZone(
  ms: number,
  timeZone?: string | null,
  fallbackOffsetMinutes?: number | null
): {
  weekKey: string;
  weekLabel: string;
  startDate: string;
  endDate: string;
} {
  const parts = getZonedDateParts(ms, timeZone, fallbackOffsetMinutes);
  const fallbackDate = new Date(ms);
  const year = parts?.year ?? fallbackDate.getFullYear();
  const month = parts?.month ?? fallbackDate.getMonth() + 1;
  const day = parts?.day ?? fallbackDate.getDate();

  const utc = new Date(Date.UTC(year, month - 1, day));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const weekYear = utc.getUTCFullYear();
  const weekKey = `${weekYear}-W${String(weekNo).padStart(2, '0')}`;

  const monday = new Date(Date.UTC(year, month - 1, day));
  const curDay = monday.getUTCDay() || 7;
  monday.setUTCDate(monday.getUTCDate() - (curDay - 1));
  const sunday = new Date(monday.getTime() + 6 * 86400000);

  const fmtShort = (dt: Date) => dt.toISOString().slice(0, 10);
  const startDate = fmtShort(monday);
  const endDate = fmtShort(sunday);
  return {
    weekKey,
    weekLabel: `${weekKey} (${startDate.slice(5)}..${endDate.slice(5)})`,
    startDate,
    endDate,
  };
}

function toTimestampMs(isoOrMs: string | number | null | undefined): number {
  if (isoOrMs === null || isoOrMs === undefined || isoOrMs === '') return NaN;
  if (typeof isoOrMs === 'number') return Number.isFinite(isoOrMs) ? isoOrMs : NaN;
  const parsed = Date.parse(String(isoOrMs));
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function formatImagicleDateTimeInTimeZone(
  isoOrMs: string | number | null | undefined,
  isEn: boolean,
  timeZone?: string | null,
  fallbackOffsetMinutes?: number | null,
  includeSeconds = false
): string {
  if (isoOrMs === null || isoOrMs === undefined || isoOrMs === '') return '—';
  const ms = toTimestampMs(isoOrMs);
  if (!Number.isFinite(ms)) return String(isoOrMs);
  const d = new Date(ms);

  const cleanTz = timeZone ? String(timeZone).trim() : '';
  if (cleanTz) {
    try {
      return new Intl.DateTimeFormat(isEn ? 'en-US' : 'fa-IR', {
        timeZone: cleanTz,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        ...(includeSeconds ? { second: '2-digit' } : {}),
      }).format(d);
    } catch {
      // Fall through to offset-shifted formatting
    }
  }

  if (
    fallbackOffsetMinutes !== undefined &&
    fallbackOffsetMinutes !== null &&
    Number.isFinite(fallbackOffsetMinutes)
  ) {
    try {
      const shifted = new Date(ms + fallbackOffsetMinutes * 60_000);
      return new Intl.DateTimeFormat(isEn ? 'en-US' : 'fa-IR', {
        timeZone: 'UTC',
        hourCycle: 'h23',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        ...(includeSeconds ? { second: '2-digit' } : {}),
      }).format(shifted);
    } catch {
      const parts = getZonedDateParts(ms, null, fallbackOffsetMinutes);
      if (parts) {
        return includeSeconds
          ? `${parts.dateKey} ${pad2(parts.hour)}:${pad2(parts.minute)}:${pad2(parts.second)}`
          : `${parts.dateKey} ${pad2(parts.hour)}:${pad2(parts.minute)}`;
      }
    }
  }

  try {
    return d.toLocaleString(isEn ? 'en-US' : 'fa-IR', {
      hourCycle: 'h23',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      ...(includeSeconds ? { second: '2-digit' } : {}),
    });
  } catch {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
}

export function formatImagicleDateKeyInTimeZone(
  isoOrMs: string | number | null | undefined,
  timeZone?: string | null,
  fallbackOffsetMinutes?: number | null
): string {
  const ms = toTimestampMs(isoOrMs);
  if (!Number.isFinite(ms)) return '';
  const parts = getZonedDateParts(ms, timeZone, fallbackOffsetMinutes);
  return parts?.dateKey || '';
}

export function formatImagicleYmdHmsInTimeZone(
  isoOrMs: string | number | null | undefined,
  timeZone?: string | null,
  fallbackOffsetMinutes?: number | null
): string {
  const ms = toTimestampMs(isoOrMs);
  if (!Number.isFinite(ms)) return isoOrMs ? String(isoOrMs) : '';
  const parts = getZonedDateParts(ms, timeZone, fallbackOffsetMinutes);
  if (!parts) return String(isoOrMs);
  return `${parts.dateKey} ${pad2(parts.hour)}:${pad2(parts.minute)}:${pad2(parts.second)}`;
}
