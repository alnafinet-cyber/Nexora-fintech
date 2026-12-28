import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Globe, Search, ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { SUPPORTED_LANGUAGES, useLanguage, type LanguageCode } from '../i18n';

interface LanguagePickerPanelProps {
  /** Called immediately after a language is chosen (e.g. to close a modal) */
  onSelected?: (code: LanguageCode) => void;
  /** Compact layout when rendered inside SettingsModal */
  embedded?: boolean;
}

export const LanguagePickerPanel: React.FC<LanguagePickerPanelProps> = ({
  onSelected,
  embedded = false,
}) => {
  const { language, languageInfo, setLanguage, t } = useLanguage();
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!embedded && typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches) {
      const timer = window.setTimeout(() => {
        searchRef.current?.focus({ preventScroll: true });
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [embedded]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SUPPORTED_LANGUAGES;
    return SUPPORTED_LANGUAGES.filter(
      (lang) =>
        lang.name.toLowerCase().includes(q) ||
        lang.nativeName.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q) ||
        lang.keywords.some((kw) => kw.toLowerCase().includes(q))
    );
  }, [query]);

  const quickLanguages = useMemo(
    () =>
      (['en', 'bn', 'hi', 'ar'] as LanguageCode[])
        .map((code) => SUPPORTED_LANGUAGES.find((l) => l.code === code))
        .filter((l): l is (typeof SUPPORTED_LANGUAGES)[number] => Boolean(l)),
    []
  );

  const handleSelect = (code: LanguageCode) => {
    setLanguage(code, { syncRemote: true, showToast: true });
    onSelected?.(code);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col space-y-3.5">
      {embedded && (
        <div>
          <h3 className="text-base font-semibold text-[var(--nx-text)]">
            {t('languageSelector.title')}
          </h3>
          <p className="mt-1 text-xs text-[var(--nx-text-secondary)]">
            {t('languageSelector.subtitle')}
          </p>
        </div>
      )}

      {/* Active language indicator & 1-tap quick switches */}
      <div className="space-y-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-[var(--nx-text-secondary)]">
            {t('languageSelector.current')}
          </span>
          <span
            translate="no"
            data-no-translate="true"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--nx-emerald)]/45 bg-[var(--nx-emerald-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--nx-emerald)]"
          >
            <span aria-hidden="true">{languageInfo.flag}</span>
            <span>{languageInfo.nativeName}</span>
            <span className="opacity-75">({languageInfo.code.toUpperCase()})</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" translate="no" data-no-translate="true">
          {quickLanguages.map((ql) => {
            const active = ql.code === language;
            return (
              <button
                key={ql.code}
                type="button"
                onClick={() => handleSelect(ql.code)}
                className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[var(--nx-emerald)] bg-[var(--nx-emerald)] text-[#041810]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-card)] text-[var(--nx-text)] hover:border-[var(--nx-emerald)]/70'
                }`}
              >
                <span aria-hidden="true">{ql.flag}</span>
                <span dir={ql.dir} className="truncate">
                  {ql.nativeName}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search field */}
      <div className="relative shrink-0">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--nx-text-muted)]" />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('languageSelector.searchPlaceholder')}
          aria-label={t('languageSelector.searchPlaceholder')}
          className="min-h-[44px] w-full rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] ps-10 pe-9 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={t('common.clear')}
            className="absolute end-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Currency independence notice */}
      <div className="flex shrink-0 items-start gap-2.5 rounded-xl border border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)] px-3.5 py-2.5 text-xs text-[var(--nx-text-secondary)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nx-emerald)]" />
        <div className="space-y-0.5">
          <p className="leading-relaxed">{t('languageSelector.currencyNote')}</p>
          <p className="text-[11px] text-[var(--nx-text-muted)]">
            {t('languageSelector.aiLanguageHint')}
          </p>
        </div>
      </div>

      {/* Language grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-4 py-8 text-center text-sm text-[var(--nx-text-muted)]">
          {t('languageSelector.noResults')}
        </div>
      ) : (
        <div
          role="radiogroup"
          aria-label={t('languageSelector.title')}
          className={`grid min-h-0 flex-1 gap-2 overflow-y-auto pe-1 ${
            embedded ? 'max-h-[380px] sm:grid-cols-2' : 'grid-cols-1 max-h-[42dvh] sm:grid-cols-2'
          }`}
        >
          {filtered.map((lang) => {
            const isActive = lang.code === language;
            return (
              <motion.button
                key={lang.code}
                type="button"
                role="radio"
                aria-checked={isActive}
                whileTap={{ scale: 0.98 }}
                onClick={() => handleSelect(lang.code)}
                className={`group flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nx-emerald)] ${
                  isActive
                    ? 'border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)]'
                    : 'border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] hover:border-[var(--nx-emerald)]/60 hover:bg-[var(--nx-card-elevated)]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="shrink-0 text-xl leading-none" aria-hidden="true">
                    {lang.flag}
                  </span>
                  <div className="min-w-0" translate="no" data-no-translate="true">
                    <div className="flex items-center gap-1.5">
                      <span
                        dir={lang.dir}
                        className={`truncate text-sm font-semibold ${
                          isActive ? 'text-[var(--nx-emerald)]' : 'text-[var(--nx-text)]'
                        }`}
                      >
                        {lang.nativeName}
                      </span>
                      {lang.dir === 'rtl' && (
                        <span className="rounded border border-[var(--nx-border)] px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--nx-text-muted)]">
                          {t('languageSelector.rtlBadge')}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-[var(--nx-text-muted)]">
                      {lang.name} · {lang.code.toUpperCase()}
                    </p>
                  </div>
                </div>

                {isActive ? (
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--nx-emerald)] text-[#041810]">
                    <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
                  </span>
                ) : (
                  <span className="h-5 w-5 shrink-0 rounded-full border border-[var(--nx-border)] group-hover:border-[var(--nx-emerald)]/60" />
                )}
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const LanguageSelectorModal: React.FC = () => {
  const { isSelectorOpen, closeLanguageSelector, t } = useLanguage();

  useEffect(() => {
    if (!isSelectorOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLanguageSelector();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isSelectorOpen, closeLanguageSelector]);

  return (
    <AnimatePresence>
      {isSelectorOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="nexora-lang-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={closeLanguageSelector}
            className="fixed inset-0 bg-black/70 backdrop-blur-[2px]"
            aria-hidden="true"
          />
          <motion.div
            initial={{ y: 36, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-5 shadow-2xl pb-safe sm:rounded-2xl sm:p-6"
          >
            <div className="mb-4 flex shrink-0 items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)]">
                  <Globe className="h-4.5 w-4.5" />
                </span>
                <div>
                  <h2
                    id="nexora-lang-modal-title"
                    className="text-base font-bold text-[var(--nx-text)]"
                  >
                    {t('languageSelector.title')}
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--nx-text-secondary)]">
                    {t('languageSelector.subtitle')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeLanguageSelector}
                aria-label={t('common.close')}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-[var(--nx-text-secondary)] transition-colors hover:border-[var(--nx-emerald)] hover:text-[var(--nx-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <LanguagePickerPanel onSelected={() => closeLanguageSelector()} />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export const LanguageToast: React.FC = () => {
  const { toastMessage } = useLanguage();
  return (
    <AnimatePresence>
      {toastMessage && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.18 }}
          className="fixed bottom-20 left-1/2 z-[70] -translate-x-1/2 rounded-full border border-[var(--nx-emerald)]/60 bg-[var(--nx-card-elevated)] px-4 py-2 text-xs font-semibold text-[var(--nx-text)] shadow-xl backdrop-blur-md md:bottom-6"
        >
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <Globe className="h-3.5 w-3.5 text-[var(--nx-emerald)]" />
            {toastMessage}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
