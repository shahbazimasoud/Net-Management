import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface SdpMultiFilterOption {
  value: string;
  label: string;
  subLabel?: string;
  count?: number;
  muted?: boolean;
}

export interface ManageEngineSdpMultiFilterDropdownProps {
  label: string;
  selectedValues: string[];
  options: SdpMultiFilterOption[];
  onChange: (next: string[]) => void;
  isLightMode: boolean;
  isEn: boolean;
  searchable?: boolean;
  loading?: boolean;
  dropdownWidthClass?: string;
}

export const ManageEngineSdpMultiFilterDropdown: React.FC<
  ManageEngineSdpMultiFilterDropdownProps
> = ({
  label,
  selectedValues,
  options,
  onChange,
  isLightMode,
  isEn,
  searchable = false,
  loading = false,
  dropdownWidthClass = 'w-64 sm:w-72',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const filteredOpts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.subLabel && o.subLabel.toLowerCase().includes(q)) ||
        o.value.toLowerCase().includes(q)
    );
  }, [options, query]);

  const toggleVal = (val: string) => {
    if (selectedValues.includes(val)) {
      onChange(selectedValues.filter((v) => v !== val));
    } else {
      onChange([...selectedValues, val]);
    }
  };

  const hasSelected = selectedValues.length > 0;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition whitespace-nowrap shrink-0 cursor-pointer ${
          hasSelected
            ? isLightMode
              ? 'bg-teal-50 border-teal-400 text-teal-800'
              : 'bg-teal-500/15 border-teal-500/50 text-teal-300'
            : isLightMode
            ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
        }`}
      >
        <span>{label}</span>
        {hasSelected && (
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums font-bold ${
              isLightMode ? 'bg-teal-600 text-white' : 'bg-teal-500 text-slate-950'
            }`}
          >
            {selectedValues.length}
          </span>
        )}
        <ChevronDown className="w-3.5 h-3.5 opacity-70" />
      </button>

      {open && (
        <div
          className={`absolute z-40 mt-1.5 ${dropdownWidthClass} max-w-[calc(100vw-2rem)] rounded-xl border shadow-xl overflow-hidden ${
            isEn ? 'left-0' : 'right-0'
          } ${
            isLightMode
              ? 'bg-white border-slate-200 text-slate-900'
              : 'bg-slate-900 border-slate-700 text-slate-100'
          }`}
        >
          {searchable && (
            <div className={`p-2 border-b ${isLightMode ? 'border-slate-200' : 'border-slate-800'}`}>
              <div className="relative">
                <Search
                  className={`w-3.5 h-3.5 text-slate-400 absolute top-2.5 ${
                    isEn ? 'left-2.5' : 'right-2.5'
                  }`}
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={isEn ? 'Search...' : 'جستجو...'}
                  className={`w-full py-1.5 rounded-lg border text-xs outline-none ${
                    isEn ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'
                  } ${
                    isLightMode
                      ? 'bg-slate-50 border-slate-200 text-slate-900 focus:border-teal-500'
                      : 'bg-slate-950 border-slate-700 text-slate-100 focus:border-teal-500'
                  }`}
                />
              </div>
            </div>
          )}

          <div
            className={`flex items-center justify-between px-3 py-1.5 border-b text-[11px] ${
              isLightMode ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                if (query.trim()) {
                  const nextSet = new Set(selectedValues);
                  for (const o of filteredOpts) nextSet.add(o.value);
                  onChange(Array.from(nextSet));
                } else {
                  onChange(options.map((o) => o.value));
                }
              }}
              className="text-teal-500 hover:text-teal-400 font-medium cursor-pointer"
            >
              {query.trim()
                ? isEn
                  ? `Select Filtered (${filteredOpts.length})`
                  : `انتخاب فیلترشده‌ها (${filteredOpts.length.toLocaleString('fa-IR')})`
                : isEn
                ? `Select All (${options.length})`
                : `انتخاب همه (${options.length.toLocaleString('fa-IR')})`}
            </button>
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-slate-400 hover:text-rose-400 font-medium cursor-pointer"
            >
              {isEn ? 'Clear' : 'پاک کردن'}
            </button>
          </div>

          <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5 custom-scrollbar">
            {loading ? (
              <div className="py-4 text-center text-xs text-slate-400">
                {isEn ? 'Loading options...' : 'در حال بارگذاری موارد...'}
              </div>
            ) : filteredOpts.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400">
                {isEn ? 'No matching options' : 'موردی یافت نشد'}
              </div>
            ) : (
              filteredOpts.map((opt) => {
                const checked = selectedValues.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleVal(opt.value)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-start transition cursor-pointer ${
                      checked
                        ? isLightMode
                          ? 'bg-teal-50 text-teal-900 font-semibold'
                          : 'bg-teal-500/15 text-teal-200 font-semibold'
                        : isLightMode
                        ? 'hover:bg-slate-100 text-slate-700'
                        : 'hover:bg-slate-800 text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-teal-500 border-teal-500 text-white'
                            : isLightMode
                            ? 'border-slate-300 bg-white'
                            : 'border-slate-600 bg-slate-950'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <span className="min-w-0">
                        <span className={`block truncate ${opt.muted ? 'text-amber-500' : ''}`}>
                          {opt.label}
                        </span>
                        {opt.subLabel && (
                          <span className="block truncate text-[10px] opacity-65 font-mono">
                            {opt.subLabel}
                          </span>
                        )}
                      </span>
                    </span>
                    {opt.count !== undefined && (
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {opt.count}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
