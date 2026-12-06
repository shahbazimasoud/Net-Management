import React, { useState } from 'react';

export interface HomeChartDatum {
  key: string;
  labelEn: string;
  labelFa: string;
  value: number;
  displayValue?: string;
  color: string;
  subLabelEn?: string;
  subLabelFa?: string;
}

export interface HomeKpiStatItem {
  key: string;
  labelEn: string;
  labelFa: string;
  value: string | number;
  color?: string;
  subLabelEn?: string;
  subLabelFa?: string;
  onClick?: () => void;
}

export interface HomeStatusTileItem {
  key: string;
  label: string;
  meta?: string;
  color: string;
  statusLabelEn: string;
  statusLabelFa: string;
}

/* ============================================================================
 * 1. RADIAL PROGRESS GAUGE RING
 * ========================================================================== */

interface HomeRadialGaugeProps {
  value: number;
  max?: number;
  displayValue?: string;
  labelEn: string;
  labelFa: string;
  color: string;
  isLightMode: boolean;
  isEn: boolean;
  size?: 'sm' | 'md';
  onClick?: () => void;
}

export const HomeRadialGauge: React.FC<HomeRadialGaugeProps> = ({
  value,
  max = 100,
  displayValue,
  labelEn,
  labelFa,
  color,
  isLightMode,
  isEn,
  size = 'md',
  onClick,
}) => {
  const safeMax = max > 0 ? max : 100;
  const pct = Math.max(0, Math.min(100, (value / safeMax) * 100));
  const radius = 38;
  const strokeWidth = 9;
  const circumference = 2 * Math.PI * radius;
  const dashLen = (pct / 100) * circumference;

  const boxSize = size === 'sm' ? 'w-20 h-20' : 'w-24 h-24';

  return (
    <div
      onClick={onClick}
      className={`relative ${boxSize} shrink-0 flex items-center justify-center ${
        onClick ? 'cursor-pointer hover:scale-[1.03] transition-transform' : ''
      }`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={isLightMode ? '#E2E8F0' : '#1E293B'}
          strokeWidth={strokeWidth}
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${dashLen} ${circumference}`}
          className="transition-all duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
        <span
          className={`font-bold font-mono tabular-nums leading-none ${
            size === 'sm' ? 'text-sm' : 'text-base'
          } ${isLightMode ? 'text-slate-900' : 'text-white'}`}
        >
          {displayValue ?? `${Math.round(pct)}%`}
        </span>
        <span
          className={`text-[10px] mt-1 truncate max-w-[66px] ${
            isLightMode ? 'text-slate-500' : 'text-slate-400'
          }`}
        >
          {isEn ? labelEn : labelFa}
        </span>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. PROPORTIONAL STACKED BAR
 * ========================================================================== */

interface HomeStackedBarProps {
  items: HomeChartDatum[];
  isLightMode: boolean;
  isEn: boolean;
  showLegend?: boolean;
  onItemClick?: (item: HomeChartDatum) => void;
}

export const HomeStackedBar: React.FC<HomeStackedBarProps> = ({
  items,
  isLightMode,
  isEn,
  showLegend = true,
  onItemClick,
}) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const total = items.reduce((acc, i) => acc + Math.max(0, i.value), 0);

  return (
    <div className="space-y-2" dir={isEn ? 'ltr' : 'rtl'}>
      <div
        className={`h-2.5 w-full rounded-sm overflow-hidden flex gap-px ${
          isLightMode ? 'bg-slate-200' : 'bg-slate-800'
        }`}
      >
        {total === 0 ? (
          <div className="w-full h-full opacity-30" />
        ) : (
          items
            .filter((i) => i.value > 0)
            .map((item) => {
              const pct = (item.value / total) * 100;
              const isHovered = hoveredKey === item.key;
              return (
                <div
                  key={item.key}
                  style={{
                    width: `${Math.max(pct, 2)}%`,
                    backgroundColor: item.color,
                  }}
                  onMouseEnter={() => setHoveredKey(item.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => onItemClick?.(item)}
                  title={`${isEn ? item.labelEn : item.labelFa}: ${item.displayValue ?? item.value} (${Math.round(pct * 10) / 10}%)`}
                  className={`h-full transition-opacity ${
                    onItemClick ? 'cursor-pointer' : ''
                  } ${hoveredKey && !isHovered ? 'opacity-45' : 'opacity-95'}`}
                />
              );
            })
        )}
      </div>

      {showLegend && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
          {items.map((item) => {
            const pct = total > 0 ? Math.round((Math.max(0, item.value) / total) * 100) : 0;
            const isHovered = hoveredKey === item.key;
            return (
              <div
                key={item.key}
                onMouseEnter={() => setHoveredKey(item.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => onItemClick?.(item)}
                className={`inline-flex items-center gap-1.5 transition-opacity ${
                  onItemClick ? 'cursor-pointer hover:underline' : ''
                } ${hoveredKey && !isHovered ? 'opacity-50' : 'opacity-100'}`}
              >
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <span className={isLightMode ? 'text-slate-600' : 'text-slate-400'}>
                  {isEn ? item.labelEn : item.labelFa}
                </span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    isLightMode ? 'text-slate-900' : 'text-slate-100'
                  }`}
                >
                  {item.displayValue ?? item.value.toLocaleString(isEn ? 'en-US' : 'fa-IR')}
                </span>
                {total > 0 && (
                  <span
                    className={`font-mono tabular-nums text-[10px] ${
                      isLightMode ? 'text-slate-500' : 'text-slate-500'
                    }`}
                  >
                    ({pct}%)
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 3. EXECUTIVE KPI HERO STRIP (NO NESTED CARD BORDERS)
 * ========================================================================== */

interface HomeKpiHeroProps {
  stats: HomeKpiStatItem[];
  gauge?: {
    value: number;
    max?: number;
    displayValue?: string;
    labelEn: string;
    labelFa: string;
    color: string;
  };
  stackedItems?: HomeChartDatum[];
  isLightMode: boolean;
  isEn: boolean;
  onSegmentClick?: (item: HomeChartDatum) => void;
}

export const HomeKpiHero: React.FC<HomeKpiHeroProps> = ({
  stats,
  gauge,
  stackedItems,
  isLightMode,
  isEn,
  onSegmentClick,
}) => {
  const dividerClass = isLightMode ? 'divide-slate-200' : 'divide-slate-800';

  return (
    <div className="@container space-y-4" dir={isEn ? 'ltr' : 'rtl'}>
      <div className="flex flex-col @[330px]:flex-row items-center gap-3 @[330px]:gap-4">
        {gauge && (
          <HomeRadialGauge
            value={gauge.value}
            max={gauge.max}
            displayValue={gauge.displayValue}
            labelEn={gauge.labelEn}
            labelFa={gauge.labelFa}
            color={gauge.color}
            isLightMode={isLightMode}
            isEn={isEn}
          />
        )}

        <div
          className={`w-full @[330px]:flex-1 min-w-0 grid ${
            stats.length === 2
              ? 'grid-cols-2'
              : stats.length >= 3
              ? 'grid-cols-3'
              : 'grid-cols-1'
          } ${isEn ? 'divide-x' : 'divide-x divide-x-reverse'} ${dividerClass}`}
        >
          {stats.map((st, idx) => (
            <div
              key={st.key}
              onClick={st.onClick}
              className={`${idx > 0 ? 'px-2 @[330px]:px-3' : 'pe-2 @[330px]:pe-3'} py-1 min-w-0 ${
                st.onClick
                  ? `cursor-pointer rounded transition-colors ${
                      isLightMode ? 'hover:bg-slate-50' : 'hover:bg-slate-800/40'
                    }`
                  : ''
              }`}
            >
              <div
                className={`text-[11px] font-medium truncate ${
                  isLightMode ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                {isEn ? st.labelEn : st.labelFa}
              </div>
              <div
                className="text-lg @[330px]:text-2xl font-bold font-mono tabular-nums mt-1 truncate"
                style={{
                  color: st.color || (isLightMode ? '#0F172A' : '#F8FAFC'),
                }}
              >
                {typeof st.value === 'number'
                  ? st.value.toLocaleString(isEn ? 'en-US' : 'fa-IR')
                  : st.value}
              </div>
              {(st.subLabelEn || st.subLabelFa) && (
                <div
                  className={`text-[10px] font-mono tabular-nums truncate mt-0.5 ${
                    isLightMode ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {isEn ? st.subLabelEn : st.subLabelFa}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {stackedItems && stackedItems.length > 0 && (
        <div className={`pt-3 border-t ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
          <HomeStackedBar
            items={stackedItems}
            isLightMode={isLightMode}
            isEn={isEn}
            onItemClick={onSegmentClick}
          />
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 4. HORIZONTAL BAR CHART
 * ========================================================================== */

interface HomeBarChartProps {
  items: HomeChartDatum[];
  isLightMode: boolean;
  isEn: boolean;
  unitLabel?: string;
  emptyLabelEn?: string;
  emptyLabelFa?: string;
  onItemClick?: (item: HomeChartDatum) => void;
}

export const HomeBarChart: React.FC<HomeBarChartProps> = ({
  items,
  isLightMode,
  isEn,
  unitLabel = '',
  emptyLabelEn = 'No live metrics available',
  emptyLabelFa = 'داده‌ای برای نمایش موجود نیست',
  onItemClick,
}) => {
  const normalizedUnit = unitLabel ? (unitLabel.startsWith(' ') ? unitLabel : ` ${unitLabel}`) : '';
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const maxVal = Math.max(1, ...items.map((i) => i.value));

  if (items.length === 0) {
    return (
      <div className={`py-8 text-center text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
        {isEn ? emptyLabelEn : emptyLabelFa}
      </div>
    );
  }

  return (
    <div className="space-y-2" dir={isEn ? 'ltr' : 'rtl'}>
      {items.map((item) => {
        const pct = Math.max(item.value > 0 ? 3 : 0, Math.min(100, (item.value / maxVal) * 100));
        const isHovered = hoveredKey === item.key;
        const label = isEn ? item.labelEn : item.labelFa;
        const sub = isEn ? item.subLabelEn : item.subLabelFa;
        return (
          <div
            key={item.key}
            onMouseEnter={() => setHoveredKey(item.key)}
            onMouseLeave={() => setHoveredKey(null)}
            onClick={() => onItemClick?.(item)}
            className={`group rounded-lg px-2 py-1 transition-colors ${
              onItemClick ? 'cursor-pointer' : ''
            } ${
              isHovered
                ? isLightMode
                  ? 'bg-slate-100/90'
                  : 'bg-slate-800/70'
                : 'bg-transparent'
            }`}
          >
            <div className="flex items-baseline justify-between gap-3 text-xs mb-1">
              <div className="min-w-0 truncate flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <span
                  className={`font-medium truncate ${
                    isLightMode ? 'text-slate-800' : 'text-slate-200'
                  }`}
                >
                  {label}
                </span>
                {sub && (
                  <span
                    className={`text-[11px] truncate ${
                      isLightMode ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    · {sub}
                  </span>
                )}
              </div>
              <span
                className={`font-mono tabular-nums font-semibold shrink-0 ${
                  isLightMode ? 'text-slate-900' : 'text-slate-100'
                }`}
              >
                {item.displayValue ?? `${item.value.toLocaleString(isEn ? 'en-US' : 'fa-IR')}${normalizedUnit}`}
              </span>
            </div>

            <div
              className={`h-2 w-full rounded-sm overflow-hidden ${
                isLightMode ? 'bg-slate-200/85' : 'bg-slate-800'
              }`}
            >
              <svg
                width="100%"
                height="8"
                viewBox="0 0 100 8"
                preserveAspectRatio="none"
                className="block w-full h-full"
                aria-label={`${label}: ${item.displayValue ?? item.value}`}
              >
                <rect
                  x={isEn ? 0 : 100 - pct}
                  y={0}
                  width={pct}
                  height={8}
                  rx={2}
                  fill={item.color}
                  opacity={isHovered ? 1 : 0.9}
                />
              </svg>
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* ============================================================================
 * 5. VERTICAL COLUMN CHART
 * ========================================================================== */

interface HomeColumnChartProps {
  items: HomeChartDatum[];
  isLightMode: boolean;
  isEn: boolean;
  unitLabel?: string;
  emptyLabelEn?: string;
  emptyLabelFa?: string;
  onItemClick?: (item: HomeChartDatum) => void;
}

export const HomeColumnChart: React.FC<HomeColumnChartProps> = ({
  items,
  isLightMode,
  isEn,
  unitLabel = '',
  emptyLabelEn = 'No data available',
  emptyLabelFa = 'داده‌ای برای نمایش وجود نیست',
  onItemClick,
}) => {
  const normalizedUnit = unitLabel ? (unitLabel.startsWith(' ') ? unitLabel : ` ${unitLabel}`) : '';
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const visibleItems = items.slice(0, 8);
  const maxVal = Math.max(1, ...visibleItems.map((i) => i.value));

  if (visibleItems.length === 0) {
    return (
      <div className={`py-8 text-center text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
        {isEn ? emptyLabelEn : emptyLabelFa}
      </div>
    );
  }

  return (
    <div className="space-y-2" dir={isEn ? 'ltr' : 'rtl'}>
      <div
        className={`h-36 flex items-end justify-between gap-2 pt-4 pb-1 px-1 border-b ${
          isLightMode ? 'border-slate-200' : 'border-slate-800'
        }`}
      >
        {visibleItems.map((item) => {
          const heightPct = Math.max(item.value > 0 ? 8 : 3, Math.min(100, (item.value / maxVal) * 100));
          const isHovered = hoveredKey === item.key;
          const label = isEn ? item.labelEn : item.labelFa;
          const formatted =
            item.displayValue ?? `${item.value.toLocaleString(isEn ? 'en-US' : 'fa-IR')}${normalizedUnit}`;
          return (
            <div
              key={item.key}
              onMouseEnter={() => setHoveredKey(item.key)}
              onMouseLeave={() => setHoveredKey(null)}
              onClick={() => onItemClick?.(item)}
              title={`${label}: ${formatted}`}
              className={`flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1 ${
                onItemClick ? 'cursor-pointer' : ''
              }`}
            >
              <span
                className={`text-[10px] font-mono tabular-nums font-semibold truncate max-w-full ${
                  isHovered
                    ? isLightMode
                      ? 'text-slate-900'
                      : 'text-white'
                    : isLightMode
                    ? 'text-slate-700'
                    : 'text-slate-300'
                }`}
              >
                {formatted}
              </span>
              <div className="w-full max-w-[36px] flex-1 flex items-end justify-center">
                <div
                  className="w-full rounded-t-md transition-all duration-200"
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor: item.color,
                    opacity: hoveredKey && !isHovered ? 0.45 : item.value > 0 ? 0.92 : 0.25,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-start justify-between gap-2 px-1">
        {visibleItems.map((item) => {
          const label = isEn ? item.labelEn : item.labelFa;
          return (
            <div
              key={item.key}
              className={`flex-1 min-w-0 text-center text-[10px] font-medium truncate ${
                isLightMode ? 'text-slate-600' : 'text-slate-400'
              }`}
              title={label}
            >
              {label}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. COMPACT COLOR-CODED STATUS MATRIX (VISUAL TILES, ZERO TEXT TABLES)
 * ========================================================================== */

interface HomeStatusMatrixProps {
  items: HomeStatusTileItem[];
  isLightMode: boolean;
  isEn: boolean;
  emptyLabelEn?: string;
  emptyLabelFa?: string;
  onTileClick?: (item: HomeStatusTileItem) => void;
}

export const HomeStatusMatrix: React.FC<HomeStatusMatrixProps> = ({
  items,
  isLightMode,
  isEn,
  emptyLabelEn = 'No items reported',
  emptyLabelFa = 'موردی ثبت نشده است',
  onTileClick,
}) => {
  const [hovered, setHovered] = useState<HomeStatusTileItem | null>(null);

  if (items.length === 0) {
    return (
      <div className={`py-4 text-center text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
        {isEn ? emptyLabelEn : emptyLabelFa}
      </div>
    );
  }

  return (
    <div className="space-y-2" dir={isEn ? 'ltr' : 'rtl'}>
      <div className="flex flex-wrap gap-1.5">
        {items.slice(0, 64).map((tile) => (
          <button
            key={tile.key}
            type="button"
            onMouseEnter={() => setHovered(tile)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onTileClick?.(tile)}
            title={`${tile.label} — ${isEn ? tile.statusLabelEn : tile.statusLabelFa}${tile.meta ? ` (${tile.meta})` : ''}`}
            aria-label={`${tile.label}: ${isEn ? tile.statusLabelEn : tile.statusLabelFa}`}
            className={`w-3.5 h-3.5 rounded-[3px] transition-transform hover:scale-125 ${
              onTileClick ? 'cursor-pointer' : 'cursor-default'
            }`}
            style={{ backgroundColor: tile.color }}
          />
        ))}
      </div>

      <div
        className={`min-h-[18px] flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${
          isLightMode ? 'text-slate-600' : 'text-slate-400'
        }`}
      >
        {hovered ? (
          <>
            <span className={`truncate font-semibold ${isLightMode ? 'text-slate-900' : 'text-slate-100'}`}>
              {hovered.label}
            </span>
            <span className="shrink-0">
              {isEn ? hovered.statusLabelEn : hovered.statusLabelFa}
              {hovered.meta ? ` · ${hovered.meta}` : ''}
            </span>
          </>
        ) : (
          <span className="text-[10px] opacity-75">
            {isEn
              ? `Showing ${Math.min(items.length, 64)} visual indicators · Hover tile to inspect`
              : `نمایش ${Math.min(items.length, 64)} نشانگر وضعیت · برای جزئیات نشانگر را نگه دارید`}
          </span>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. DONUT CHART
 * ========================================================================== */

interface HomeDonutChartProps {
  items: HomeChartDatum[];
  centerValue: string | number;
  centerLabelEn: string;
  centerLabelFa: string;
  isLightMode: boolean;
  isEn: boolean;
  unitLabel?: string;
  onItemClick?: (item: HomeChartDatum) => void;
}

export const HomeDonutChart: React.FC<HomeDonutChartProps> = ({
  items,
  centerValue,
  centerLabelEn,
  centerLabelFa,
  isLightMode,
  isEn,
  unitLabel = '',
  onItemClick,
}) => {
  const normalizedUnit = unitLabel ? (unitLabel.startsWith(' ') ? unitLabel : ` ${unitLabel}`) : '';
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const total = items.reduce((acc, item) => acc + Math.max(0, item.value), 0);

  const radius = 56;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  let offsetAcc = 0;
  const segments = items
    .filter((i) => i.value > 0)
    .map((item) => {
      const fraction = total > 0 ? item.value / total : 0;
      const dashLen = fraction * circumference;
      const dashOffset = -offsetAcc;
      offsetAcc += dashLen;
      return {
        ...item,
        fraction,
        pct: Math.round(fraction * 1000) / 10,
        dashLen,
        dashOffset,
      };
    });

  const activeHovered = segments.find((s) => s.key === hoveredKey) || null;

  return (
    <div className="@container py-1" dir={isEn ? 'ltr' : 'rtl'}>
      <div className="flex flex-col @[320px]:flex-row items-center gap-3 @[320px]:gap-5">
      <div className="relative w-28 h-28 @[320px]:w-32 @[320px]:h-32 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90">
          <circle
            cx="75"
            cy="75"
            r={radius}
            fill="none"
            stroke={isLightMode ? '#E2E8F0' : '#1E293B'}
            strokeWidth={strokeWidth}
          />
          {segments.map((seg) => {
            const isHovered = hoveredKey === seg.key;
            return (
              <circle
                key={seg.key}
                cx="75"
                cy="75"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={isHovered ? strokeWidth + 3 : strokeWidth}
                strokeDasharray={`${seg.dashLen} ${circumference}`}
                strokeDashoffset={seg.dashOffset}
                className="transition-all duration-150 cursor-pointer"
                opacity={hoveredKey && !isHovered ? 0.5 : 1}
                onMouseEnter={() => setHoveredKey(seg.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => onItemClick?.(seg)}
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
          <span
            className={`text-lg font-bold font-mono tabular-nums leading-tight ${
              isLightMode ? 'text-slate-900' : 'text-white'
            }`}
          >
            {activeHovered
              ? activeHovered.displayValue ??
                `${activeHovered.value.toLocaleString(isEn ? 'en-US' : 'fa-IR')}${normalizedUnit}`
              : typeof centerValue === 'number'
              ? centerValue.toLocaleString(isEn ? 'en-US' : 'fa-IR')
              : centerValue}
          </span>
          <span
            className={`text-[10px] truncate max-w-[82px] mt-0.5 ${
              isLightMode ? 'text-slate-500' : 'text-slate-400'
            }`}
          >
            {activeHovered
              ? isEn
                ? activeHovered.labelEn
                : activeHovered.labelFa
              : isEn
              ? centerLabelEn
              : centerLabelFa}
          </span>
        </div>
      </div>

      <div className="flex-1 min-w-0 w-full space-y-1">
        {items.map((item) => {
          const pct = total > 0 ? Math.round((Math.max(0, item.value) / total) * 1000) / 10 : 0;
          const isHovered = hoveredKey === item.key;
          return (
            <div
              key={item.key}
              onMouseEnter={() => setHoveredKey(item.key)}
              onMouseLeave={() => setHoveredKey(null)}
              onClick={() => onItemClick?.(item)}
              className={`flex items-center justify-between gap-2 px-2 py-1 rounded-md text-xs transition-colors ${
                onItemClick ? 'cursor-pointer' : ''
              } ${
                isHovered
                  ? isLightMode
                    ? 'bg-slate-100'
                    : 'bg-slate-800/80'
                  : ''
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                <span
                  className={`truncate font-medium ${
                    isLightMode ? 'text-slate-800' : 'text-slate-200'
                  }`}
                >
                  {isEn ? item.labelEn : item.labelFa}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                <span
                  className={
                    isLightMode ? 'text-slate-900 font-semibold' : 'text-slate-100 font-semibold'
                  }
                >
                  {item.displayValue ??
                    `${item.value.toLocaleString(isEn ? 'en-US' : 'fa-IR')}${normalizedUnit}`}
                </span>
                <span className={`text-[11px] ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                  · {pct}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
};
