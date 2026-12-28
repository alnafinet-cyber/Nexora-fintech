import React, { useMemo, useRef, useState, useEffect } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';
import { useLanguage } from '../i18n';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
  leading?: string;
  keywords?: string;
}

interface SearchableSelectProps {
  id?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  id,
  label,
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder,
  disabled = false,
}) => {
  const { t } = useLanguage();
  const resolvedPlaceholder = placeholder || t('ui.select.placeholder');
  const resolvedSearchPlaceholder = searchPlaceholder || t('ui.select.searchPlaceholder');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q)) ||
        (opt.keywords && opt.keywords.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full">
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
          {label}
        </label>
      )}
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!disabled) {
            setOpen((prev) => !prev);
            setQuery('');
          }
        }}
        className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 py-2 text-left text-sm text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-emerald)] disabled:opacity-50"
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          {selected ? (
            <>
              {selected.leading && <span className="shrink-0 text-base leading-none">{selected.leading}</span>}
              <span className="truncate font-medium">{selected.label}</span>
              {selected.sublabel && (
                <span className="truncate text-xs text-[var(--nx-text-secondary)]">{selected.sublabel}</span>
              )}
            </>
          ) : (
            <span className="text-[var(--nx-text-muted)]">{resolvedPlaceholder}</span>
          )}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--nx-text-secondary)] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] shadow-lg">
          <div className="flex items-center gap-2 border-b border-[var(--nx-border)] px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--nx-text-muted)]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={resolvedSearchPlaceholder}
              className="w-full bg-transparent text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:outline-none"
            />
          </div>
          <ul role="listbox" className="max-h-60 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-3 text-center text-xs text-[var(--nx-text-muted)]">{t('ui.select.noMatches')}</li>
            ) : (
              filtered.map((opt) => {
                const active = opt.value === value;
                return (
                  <li key={opt.value} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
                        active
                          ? 'bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)]'
                          : 'text-[var(--nx-text)] hover:bg-[var(--nx-bg-secondary)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2 truncate">
                        {opt.leading && <span className="shrink-0 text-base leading-none">{opt.leading}</span>}
                        <span className="truncate font-medium">{opt.label}</span>
                        {opt.sublabel && (
                          <span className="truncate text-xs text-[var(--nx-text-secondary)]">{opt.sublabel}</span>
                        )}
                      </span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--nx-emerald)]" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
