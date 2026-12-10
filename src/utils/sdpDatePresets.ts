import { ManageEngineSdpDateRangePreset } from '../types';

export interface SdpDatePresetOption {
  id: ManageEngineSdpDateRangePreset;
  labelEn: string;
  labelFa: string;
  shortEn: string;
  shortFa: string;
}

export const SDP_TIMEFRAME_PRESETS: SdpDatePresetOption[] = [
  { id: 'all', labelEn: 'All Time (Up to Today)', labelFa: 'از ابتدا تا امروز (همه)', shortEn: 'All', shortFa: 'همه' },
  { id: 'today', labelEn: 'Today', labelFa: 'امروز', shortEn: 'Today', shortFa: 'امروز' },
  { id: 'yesterday', labelEn: 'Yesterday', labelFa: 'دیروز', shortEn: 'Yest.', shortFa: 'دیروز' },
  { id: '7d', labelEn: 'Last 7 Days', labelFa: '۷ روز گذشته', shortEn: '7d', shortFa: '۷ روز' },
  { id: '14d', labelEn: 'Last 14 Days', labelFa: '۱۴ روز گذشته', shortEn: '14d', shortFa: '۱۴ روز' },
  { id: '30d', labelEn: 'Last 30 Days', labelFa: '۳۰ روز گذشته', shortEn: '30d', shortFa: '۳۰ روز' },
  { id: '60d', labelEn: 'Last 60 Days', labelFa: '۶۰ روز گذشته', shortEn: '60d', shortFa: '۶۰ روز' },
  { id: '90d', labelEn: 'Last 90 Days', labelFa: '۹۰ روز گذشته', shortEn: '90d', shortFa: '۹۰ روز' },
  { id: '180d', labelEn: 'Last 180 Days', labelFa: '۱۸۰ روز گذشته', shortEn: '180d', shortFa: '۱۸۰ روز' },
  { id: '1y', labelEn: 'Last 1 Year', labelFa: '۱ سال گذشته', shortEn: '1y', shortFa: '۱ سال' },
];

export const SDP_COMPETITIVE_TIMEFRAMES: SdpDatePresetOption[] = SDP_TIMEFRAME_PRESETS.filter(
  (p) => p.id !== 'all'
);

export function computeSdpClientDateBounds(
  preset: ManageEngineSdpDateRangePreset,
  dateFrom?: string,
  dateTo?: string
): { minDateMs: number | null; maxDateMs: number | null } {
  const nowMs = Date.now();
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayStartMs = startOfToday.getTime();

  let minDateMs: number | null = null;
  let maxDateMs: number | null = null;

  switch (preset) {
    case 'today':
      minDateMs = todayStartMs;
      break;
    case 'yesterday':
      minDateMs = todayStartMs - 86_400_000;
      maxDateMs = todayStartMs - 1;
      break;
    case '7d':
      minDateMs = nowMs - 7 * 86_400_000;
      break;
    case '14d':
      minDateMs = nowMs - 14 * 86_400_000;
      break;
    case '30d':
      minDateMs = nowMs - 30 * 86_400_000;
      break;
    case '60d':
      minDateMs = nowMs - 60 * 86_400_000;
      break;
    case '90d':
      minDateMs = nowMs - 90 * 86_400_000;
      break;
    case '180d':
      minDateMs = nowMs - 180 * 86_400_000;
      break;
    case '1y':
      minDateMs = nowMs - 365 * 86_400_000;
      break;
    case 'custom':
      if (dateFrom) {
        const d = Date.parse(`${dateFrom}T00:00:00`);
        if (Number.isFinite(d)) minDateMs = d;
      }
      if (dateTo) {
        const d = Date.parse(`${dateTo}T23:59:59.999`);
        if (Number.isFinite(d)) maxDateMs = d;
      }
      break;
    case 'all':
    default:
      break;
  }

  return { minDateMs, maxDateMs };
}

export function getSdpPresetLabel(
  preset: ManageEngineSdpDateRangePreset | string | undefined,
  isEn: boolean
): string {
  const found = SDP_TIMEFRAME_PRESETS.find((p) => p.id === preset);
  if (found) return isEn ? found.labelEn : found.labelFa;
  if (preset === 'custom') return isEn ? 'Custom Range' : 'بازه دلخواه';
  return isEn ? 'All Time' : 'از ابتدا تا امروز';
}
