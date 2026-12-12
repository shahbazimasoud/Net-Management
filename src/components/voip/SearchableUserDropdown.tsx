import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, UserCheck, X } from 'lucide-react';
import { ImagicleUserSummary } from '../../services/api';

function normalizeSearchText(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ');
}

export function filterImagicleDropdownUsers(
  users: ImagicleUserSummary[],
  query: string
): ImagicleUserSummary[] {
  const tokens = normalizeSearchText(query).split(' ').filter(Boolean);
  if (tokens.length === 0) return users;
  return users.filter((u) => {
    const haystack = normalizeSearchText(
      [
        u.displayName,
        u.username,
        u.primaryExtension,
        ...(Array.isArray(u.extensions) ? u.extensions : []),
        u.department,
      ]
        .filter(Boolean)
        .join(' ')
    );
    return tokens.every((tok) => haystack.includes(tok));
  });
}

export interface SearchableUserDropdownProps {
  users: ImagicleUserSummary[];
  selectedKey?: string;
  onSelect: (userKey: string) => void;
  isLightMode: boolean;
  isEn: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  buttonClassName?: string;
  portalZIndex?: number;
}

interface PopoverGeometry {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  listMaxHeight: number;
}

export const SearchableUserDropdown: React.FC<SearchableUserDropdownProps> = ({
  users,
  selectedKey = '',
  onSelect,
  isLightMode,
  isEn,
  placeholder,
  ariaLabel,
  className = '',
  buttonClassName = '',
  portalZIndex = 10050,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [geometry, setGeometry] = useState<PopoverGeometry | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  const selectedUser = useMemo(
    () => (selectedKey ? users.find((u) => u.key === selectedKey) || null : null),
    [users, selectedKey]
  );

  const filteredUsers = useMemo(
    () => filterImagicleDropdownUsers(users, query),
    [users, query]
  );

  const recomputePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const margin = 12;
    const footerClearance = 40;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const desiredWidth = Math.min(
      Math.max(rect.width, 300),
      Math.min(380, Math.max(240, vw - margin * 2))
    );

    let left = isEn ? rect.left : rect.right - desiredWidth;
    left = Math.max(margin, Math.min(left, vw - desiredWidth - margin));

    const spaceBelow = vh - footerClearance - rect.bottom - 6;
    const spaceAbove = rect.top - margin - 6;
    const headerChromeHeight = 92;

    if (spaceBelow >= 230 || spaceBelow >= spaceAbove) {
      const availableList = Math.max(120, Math.min(280, spaceBelow - headerChromeHeight));
      setGeometry({
        top: Math.max(margin, rect.bottom + 6),
        left,
        width: desiredWidth,
        listMaxHeight: availableList,
      });
    } else {
      const availableList = Math.max(120, Math.min(280, spaceAbove - headerChromeHeight));
      setGeometry({
        bottom: Math.max(footerClearance, vh - rect.top + 6),
        left,
        width: desiredWidth,
        listMaxHeight: availableList,
      });
    }
  }, [isEn]);

  useLayoutEffect(() => {
    if (!open) return;
    recomputePosition();
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    });
    const onResizeOrScroll = () => recomputePosition();
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [open, recomputePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (triggerRef.current?.contains(target) || popoverRef.current?.contains(target))
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open || !listContainerRef.current) return;
    const activeEl = listContainerRef.current.querySelector<HTMLElement>(
      `[data-user-idx="${highlightIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [highlightIndex, open]);

  const handleSelectUser = (userKey: string) => {
    setOpen(false);
    setQuery('');
    onSelect(userKey);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredUsers.length > 0) {
        setHighlightIndex((prev) => (prev + 1) % filteredUsers.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredUsers.length > 0) {
        setHighlightIndex((prev) => (prev - 1 + filteredUsers.length) % filteredUsers.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredUsers[highlightIndex] || filteredUsers[0];
      if (target) handleSelectUser(target.key);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  const triggerLabel = selectedUser
    ? `${selectedUser.displayName}${selectedUser.primaryExtension ? ` (${selectedUser.primaryExtension})` : ''}`
    : placeholder ||
      (isEn
        ? `Inspect User (${users.length})...`
        : `انتخاب و بررسی تک‌کاربر (${users.length})...`);

  const baseTriggerCls = isLightMode
    ? 'bg-slate-50 border-slate-300 text-slate-900 hover:border-sky-400 focus:border-sky-500'
    : 'bg-slate-950/80 border-slate-700 text-slate-100 hover:border-sky-500/60 focus:border-sky-400';

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel || (isEn ? 'Inspect Single User' : 'انتخاب و بررسی تک‌کاربر')}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={`w-full px-3 py-2 rounded-xl border text-xs outline-none transition flex items-center justify-between gap-2 cursor-pointer font-semibold ${baseTriggerCls} ${buttonClassName}`}
      >
        <span className="flex items-center gap-1.5 min-w-0 truncate">
          <UserCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />
          <span className="truncate">{triggerLabel}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open &&
        geometry &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            dir={isEn ? 'ltr' : 'rtl'}
            role="listbox"
            aria-label={ariaLabel || (isEn ? 'Users list' : 'فهرست کاربران')}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: geometry.top,
              bottom: geometry.bottom,
              left: geometry.left,
              width: geometry.width,
              zIndex: portalZIndex,
            }}
            className={`rounded-xl border shadow-2xl overflow-hidden ${
              isLightMode
                ? 'bg-white border-slate-300 text-slate-900'
                : 'bg-slate-900 border-slate-700 text-slate-100'
            }`}
          >
            {/* Search Box */}
            <div
              className={`p-2 border-b space-y-1.5 ${
                isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/80 border-slate-800'
              }`}
            >
              <div className="relative flex items-center">
                <Search
                  className={`w-3.5 h-3.5 absolute start-2.5 pointer-events-none ${
                    isLightMode ? 'text-slate-400' : 'text-slate-500'
                  }`}
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={
                    isEn
                      ? 'Search name, extension, username, dept...'
                      : 'جستجوی نام، داخلی، نام کاربری یا واحد...'
                  }
                  className={`w-full ps-8 pe-7 py-1.5 rounded-lg border text-xs outline-none transition ${
                    isLightMode
                      ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-sky-500'
                      : 'bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-sky-400'
                  }`}
                />
                {query && (
                  <button
                    type="button"
                    aria-label={isEn ? 'Clear search' : 'پاک کردن جستجو'}
                    onClick={() => {
                      setQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className={`absolute end-2 p-0.5 rounded hover:bg-slate-500/20 cursor-pointer ${
                      isLightMode ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div
                className={`flex items-center justify-between px-1 text-[11px] ${
                  isLightMode ? 'text-slate-500' : 'text-slate-400'
                }`}
              >
                <span>
                  {isEn
                    ? `${filteredUsers.length} of ${users.length} users`
                    : `${filteredUsers.length} از ${users.length} کاربر`}
                </span>
                {selectedUser && (
                  <span className="truncate max-w-[160px] text-sky-500 font-medium">
                    {selectedUser.displayName}
                  </span>
                )}
              </div>
            </div>

            {/* Scrollable Options */}
            <div
              ref={listContainerRef}
              style={{ maxHeight: geometry.listMaxHeight }}
              className="overflow-y-auto p-1.5 space-y-0.5"
            >
              {filteredUsers.length === 0 ? (
                <div className="py-6 px-3 text-center space-y-2">
                  <div className={`text-xs ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                    {isEn ? 'No matching user found' : 'کاربری با این مشخصات یافت نشد'}
                  </div>
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        searchInputRef.current?.focus();
                      }}
                      className="text-xs font-semibold text-sky-500 hover:underline cursor-pointer"
                    >
                      {isEn ? 'Reset search' : 'نمایش همه کاربران'}
                    </button>
                  )}
                </div>
              ) : (
                filteredUsers.map((u, idx) => {
                  const isSelected = Boolean(selectedKey && u.key === selectedKey);
                  const isHighlighted = idx === highlightIndex;
                  const extLabel =
                    u.primaryExtension ||
                    (Array.isArray(u.extensions) && u.extensions[0]) ||
                    u.username ||
                    '—';

                  return (
                    <button
                      key={u.key}
                      data-user-idx={idx}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightIndex(idx)}
                      onClick={() => handleSelectUser(u.key)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-start transition cursor-pointer ${
                        isSelected
                          ? isLightMode
                            ? 'bg-sky-50 text-sky-900 border border-sky-200 font-semibold'
                            : 'bg-sky-500/20 text-sky-200 border border-sky-500/30 font-semibold'
                          : isHighlighted
                          ? isLightMode
                            ? 'bg-slate-100 text-slate-900'
                            : 'bg-slate-800 text-slate-100'
                          : isLightMode
                          ? 'hover:bg-slate-100 text-slate-800'
                          : 'hover:bg-slate-800/80 text-slate-200'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isSelected && <Check className="w-3.5 h-3.5 text-sky-500 shrink-0" />}
                          <span className="truncate font-semibold">{u.displayName}</span>
                        </div>
                        <div
                          className={`text-[11px] truncate mt-0.5 ${
                            isLightMode ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          <span className="font-mono" dir="ltr">
                            {extLabel}
                          </span>
                          {u.department ? ` · ${u.department}` : ''}
                        </div>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono tabular-nums shrink-0 ${
                          isLightMode
                            ? 'bg-slate-100 text-slate-700 border border-slate-200'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                        title={isEn ? 'Total calls' : 'تعداد کل تماس‌ها'}
                      >
                        {u.totalCalls.toLocaleString()}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
