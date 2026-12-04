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
    <div className="space-y-2.5" dir={isEn ? 'ltr' : 'rtl'}>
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
            className={`group rounded-lg px-2 py-1.5 transition-colors ${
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
              className={`h-2.5 w-full rounded-sm overflow-hidden ${
                isLightMode ? 'bg-slate-200/85' : 'bg-slate-800'
              }`}
            >
              <svg
                width="100%"
                height="10"
                viewBox="0 0 100 10"
                preserveAspectRatio="none"
                className="block w-full h-full"
                aria-label={`${label}: ${item.displayValue ?? item.value}`}
              >
                <rect
                  x={isEn ? 0 : 100 - pct}
                  y={0}
                  width={pct}
                  height={10}
                  rx={2}
                  fill={item.color}
                  opacity={isHovered ? 1 : 0.88}
                />
              </svg>
            </div>
          </div>
        );
      })}
    </div>
  );
};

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
    <div
      className="flex flex-col sm:flex-row items-center gap-5 py-1"
      dir={isEn ? 'ltr' : 'rtl'}
    >
      <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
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
            className={`text-xl font-bold font-mono tabular-nums leading-tight ${
              isLightMode ? 'text-slate-900' : 'text-white'
            }`}
          >
            {activeHovered
              ? activeHovered.displayValue ?? `${activeHovered.value.toLocaleString(isEn ? 'en-US' : 'fa-IR')}${normalizedUnit}`
              : typeof centerValue === 'number'
              ? centerValue.toLocaleString(isEn ? 'en-US' : 'fa-IR')
              : centerValue}
          </span>
          <span
            className={`text-[11px] truncate max-w-[92px] mt-0.5 ${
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

      <div className="flex-1 min-w-0 w-full space-y-1.5">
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
              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                <span className={isLightMode ? 'text-slate-900 font-semibold' : 'text-slate-100 font-semibold'}>
                  {item.displayValue ?? `${item.value.toLocaleString(isEn ? 'en-US' : 'fa-IR')}${normalizedUnit}`}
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
  );
};
