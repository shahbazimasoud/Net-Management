import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, Loader2 } from 'lucide-react';

export type ReportExportOptionTone =
  | 'emerald'
  | 'sky'
  | 'indigo'
  | 'amber'
  | 'violet'
  | 'rose'
  | 'slate';

export interface ReportExportMenuOption {
  id: string;
  label: string;
  description?: string;
  icon: React.ReactNode;
  tone?: ReportExportOptionTone;
  badge?: string;
  disabled?: boolean;
  onSelect: () => void | Promise<void>;
}

export interface ReportExportScopeOption {
  id: string;
  label: string;
  count?: number;
}

export interface ReportExportMenuButtonProps {
  label: string;
  menuTitle?: string;
  statusBadge?: string;
  isLightMode: boolean;
  isRtl?: boolean;
  disabled?: boolean;
  busy?: boolean;
  busyLabel?: string;
  options: ReportExportMenuOption[];
  scopeOptions?: ReportExportScopeOption[];
  activeScopeId?: string;
  onScopeChange?: (scopeId: string) => void;
  scopeLabel?: string;
  footerNote?: string;
  align?: 'end' | 'start';
  size?: 'sm' | 'md';
  className?: string;
}

function getToneClasses(tone: ReportExportOptionTone | undefined, isLightMode: boolean): {
  hover: string;
  iconWrap: string;
} {
  switch (tone) {
    case 'emerald':
      return {
        hover: isLightMode ? 'hover:bg-emerald-50' : 'hover:bg-emerald-500/10',
        iconWrap: isLightMode
          ? 'bg-emerald-100 text-emerald-700'
          : 'bg-emerald-500/15 text-emerald-300',
      };
    case 'sky':
      return {
        hover: isLightMode ? 'hover:bg-sky-50' : 'hover:bg-sky-500/10',
        iconWrap: isLightMode ? 'bg-sky-100 text-sky-700' : 'bg-sky-500/15 text-sky-300',
      };
    case 'indigo':
      return {
        hover: isLightMode ? 'hover:bg-indigo-50' : 'hover:bg-indigo-500/10',
        iconWrap: isLightMode
          ? 'bg-indigo-100 text-indigo-700'
          : 'bg-indigo-500/15 text-indigo-300',
      };
    case 'amber':
      return {
        hover: isLightMode ? 'hover:bg-amber-50' : 'hover:bg-amber-500/10',
        iconWrap: isLightMode
          ? 'bg-amber-100 text-amber-700'
          : 'bg-amber-500/15 text-amber-300',
      };
    case 'violet':
      return {
        hover: isLightMode ? 'hover:bg-violet-50' : 'hover:bg-violet-500/10',
        iconWrap: isLightMode
          ? 'bg-violet-100 text-violet-700'
          : 'bg-violet-500/15 text-violet-300',
      };
    case 'rose':
      return {
        hover: isLightMode ? 'hover:bg-rose-50' : 'hover:bg-rose-500/10',
        iconWrap: isLightMode ? 'bg-rose-100 text-rose-700' : 'bg-rose-500/15 text-rose-300',
      };
    default:
      return {
        hover: isLightMode ? 'hover:bg-slate-100' : 'hover:bg-slate-800/80',
        iconWrap: isLightMode ? 'bg-slate-100 text-slate-700' : 'bg-slate-800 text-slate-200',
      };
  }
}

/**
 * Unified Report Export Dropdown Button (Imagicle-style standard across NetTopology).
 * Clicking opens a clean format selection menu (HTML, CSV, JSON, Print/PDF, etc.)
 * with an optional export scope selector (e.g., Filtered vs All rows).
 */
export const ReportExportMenuButton: React.FC<ReportExportMenuButtonProps> = ({
  label,
  menuTitle,
  statusBadge,
  isLightMode,
  isRtl = false,
  disabled = false,
  busy = false,
  busyLabel,
  options,
  scopeOptions,
  activeScopeId,
  onScopeChange,
  scopeLabel,
  footerNote,
  align = 'end',
  size = 'md',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const isTriggerDisabled = disabled || busy || options.length === 0;
  const triggerPadding = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs';
  const menuAlignClass = align === 'start' ? 'start-0' : 'end-0';

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        disabled={isTriggerDisabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 rounded-xl font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${triggerPadding} ${
          isLightMode
            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
            : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm shadow-emerald-950/40'
        }`}
      >
        {busy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : (
          <Download className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{busy && busyLabel ? busyLabel : label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          dir={isRtl ? 'rtl' : 'ltr'}
          className={`absolute top-full mt-1.5 ${menuAlignClass} w-[308px] sm:w-[348px] max-w-[calc(100vw-2rem)] rounded-xl border shadow-2xl z-50 p-2 ${
            isLightMode
              ? 'bg-white border-slate-200 text-slate-900'
              : 'bg-slate-900 border-slate-700 text-slate-100'
          }`}
        >
          {(menuTitle || statusBadge) && (
            <div
              className={`px-2.5 py-2 border-b mb-1.5 flex items-center justify-between gap-2 ${
                isLightMode ? 'border-slate-100' : 'border-slate-800'
              }`}
            >
              <span
                className={`text-[11px] font-bold ${
                  isLightMode ? 'text-slate-600' : 'text-slate-300'
                }`}
              >
                {menuTitle || label}
              </span>
              {statusBadge && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${
                    isLightMode
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                  }`}
                >
                  {statusBadge}
                </span>
              )}
            </div>
          )}

          {scopeOptions && scopeOptions.length > 1 && onScopeChange && (
            <div
              className={`px-2 pb-2 mb-1.5 border-b ${
                isLightMode ? 'border-slate-100' : 'border-slate-800'
              }`}
            >
              {scopeLabel && (
                <div
                  className={`text-[10px] font-semibold mb-1.5 ${
                    isLightMode ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {scopeLabel}
                </div>
              )}
              <div
                className={`grid grid-cols-2 gap-1 p-1 rounded-lg border ${
                  isLightMode
                    ? 'bg-slate-100 border-slate-200'
                    : 'bg-slate-950 border-slate-800'
                }`}
              >
                {scopeOptions.map((scope) => {
                  const active = scope.id === activeScopeId;
                  return (
                    <button
                      key={scope.id}
                      type="button"
                      onClick={() => onScopeChange(scope.id)}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                        active
                          ? isLightMode
                            ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                            : 'bg-slate-800 text-white border border-slate-700'
                          : isLightMode
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span className="truncate">{scope.label}</span>
                      {typeof scope.count === 'number' && (
                        <span
                          className={`font-mono tabular-nums text-[10px] ${
                            active
                              ? isLightMode
                                ? 'text-emerald-700'
                                : 'text-emerald-300'
                              : isLightMode
                                ? 'text-slate-400'
                                : 'text-slate-500'
                          }`}
                        >
                          ({scope.count.toLocaleString()})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1">
            {options.map((opt) => {
              const tone = getToneClasses(opt.tone, isLightMode);
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitem"
                  disabled={opt.disabled}
                  onClick={() => {
                    if (opt.disabled) return;
                    setOpen(false);
                    void opt.onSelect();
                  }}
                  className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-start transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${tone.hover}`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${tone.iconWrap}`}
                  >
                    {opt.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold truncate ${
                          isLightMode ? 'text-slate-900' : 'text-slate-100'
                        }`}
                      >
                        {opt.label}
                      </span>
                      {opt.badge && (
                        <span
                          className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                            isLightMode
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {opt.badge}
                        </span>
                      )}
                    </span>
                    {opt.description && (
                      <span
                        className={`block text-[11px] mt-0.5 leading-snug ${
                          isLightMode ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        {opt.description}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {footerNote && (
            <div
              className={`mt-1.5 pt-2 px-2.5 border-t text-[10px] leading-relaxed ${
                isLightMode
                  ? 'border-slate-100 text-slate-500'
                  : 'border-slate-800 text-slate-400'
              }`}
            >
              {footerNote}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ReportExportMenuButton;
