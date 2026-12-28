import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadAgentMemory, saveAgentMemory } from '../services/agentService';
import { formatCompactNumber, formatMoney } from '../lib/money';
import type { UserProfile } from '../types';
import {
  DEFAULT_LANGUAGE,
  detectBrowserLanguage,
  getDictionary,
  getLanguageInfo,
  normalizeLanguageCode,
  translate,
  type LanguageCode,
  type LanguageInfo,
  type TextDirection,
  type TranslationDictionary,
} from './index';

const STORAGE_KEY = 'nexora_language_v1';

interface LanguageContextValue {
  language: LanguageCode;
  languageInfo: LanguageInfo;
  dir: TextDirection;
  locale: string;
  dict: TranslationDictionary;
  isRtl: boolean;
  isSelectorOpen: boolean;
  toastMessage: string | null;
  t: (key: string, vars?: Record<string, string | number>) => string;
  setLanguage: (next: LanguageCode, options?: { syncRemote?: boolean; showToast?: boolean }) => void;
  openLanguageSelector: () => void;
  closeLanguageSelector: () => void;
  formatCurrency: (amount: number, currencyCode: string, decimals?: number) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCompact: (value: number) => string;
  formatPercent: (value: number, decimals?: number) => string;
  formatDate: (input: string | number | Date, options?: Intl.DateTimeFormatOptions) => string;
  formatDateTime: (input: string | number | Date) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readStoredLanguage(): LanguageCode | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizeLanguageCode(raw);
  } catch {
    return null;
  }
}

function writeStoredLanguage(code: LanguageCode): void {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // ignore storage quota/privacy errors
  }
}

interface LanguageProviderProps {
  user: UserProfile | null;
  isFirebaseUser: boolean;
  children: React.ReactNode;
}

export const LanguageProvider: React.FC<LanguageProviderProps> = ({
  user,
  isFirebaseUser,
  children,
}) => {
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const stored = readStoredLanguage();
    if (stored) return stored;
    return detectBrowserLanguage() || DEFAULT_LANGUAGE;
  });
  const [isSelectorOpen, setIsSelectorOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const syncedUserRef = useRef<string | null>(null);
  const manualChangedRef = useRef(false);

  const languageInfo = useMemo(() => getLanguageInfo(language), [language]);
  const dict = useMemo(() => getDictionary(language), [language]);

  // Immediately update <html lang="..." dir="..."> whenever language changes
  useEffect(() => {
    const root = document.documentElement;
    root.lang = languageInfo.code;
    root.dir = languageInfo.dir;
    writeStoredLanguage(languageInfo.code);
  }, [languageInfo]);

  // Hydrate persisted language preference from Firestore / API memory for signed-in users
  useEffect(() => {
    if (!user?.id) {
      syncedUserRef.current = null;
      return;
    }
    if (syncedUserRef.current === user.id) return;
    syncedUserRef.current = user.id;

    let cancelled = false;
    void loadAgentMemory({
      userId: user.id,
      isFirebaseUser,
      countryCode: user.countryCode || 'US',
      currencyCode: user.currencyCode || 'USD',
    })
      .then((mem) => {
        if (cancelled || manualChangedRef.current) return;
        const storedLocal = readStoredLanguage();
        if (mem.language && mem.language.trim()) {
          const remoteCode = normalizeLanguageCode(mem.language);
          if (mem.language.toLowerCase() !== 'english' || !storedLocal) {
            setLanguageState(remoteCode);
          }
        }
      })
      .catch(() => {
        // Keep local preference silently when offline
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.countryCode, user?.currencyCode, isFirebaseUser]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const setLanguage = useCallback(
    (next: LanguageCode, options?: { syncRemote?: boolean; showToast?: boolean }) => {
      manualChangedRef.current = true;
      const normalized = normalizeLanguageCode(next);
      const nextInfo = getLanguageInfo(normalized);
      setLanguageState(normalized);
      writeStoredLanguage(normalized);

      if (options?.showToast !== false) {
        const msg = translate(normalized, 'languageSelector.savedToast', {
          language: nextInfo.nativeName,
        });
        setToastMessage(msg);
        if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2600);
      }

      // Sync to existing Firestore aiMemory/preferences.language (or legacy cookie API) without altering currency/country
      if (options?.syncRemote !== false && user?.id) {
        void (async () => {
          try {
            const existing = await loadAgentMemory({
              userId: user.id,
              isFirebaseUser,
              countryCode: user.countryCode || 'US',
              currencyCode: user.currencyCode || 'USD',
            });
            await saveAgentMemory({
              userId: user.id,
              isFirebaseUser,
              preferences: {
                ...existing,
                language: nextInfo.name,
              },
            });
          } catch {
            // Keep local language active even if offline
          }
        })();
      }
    },
    [user?.id, user?.countryCode, user?.currencyCode, isFirebaseUser]
  );

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => translate(language, key, vars),
    [language]
  );

  // Strictly locale-only formatting: NEVER overrides or mutates currencyCode!
  const formatCurrency = useCallback(
    (amount: number, currencyCode: string, decimals = 2) =>
      formatMoney(amount, currencyCode, decimals, languageInfo.locale),
    [languageInfo.locale]
  );

  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) => {
      if (!Number.isFinite(value)) return '0';
      try {
        return new Intl.NumberFormat(languageInfo.locale, options).format(value);
      } catch {
        return new Intl.NumberFormat('en-US', options).format(value);
      }
    },
    [languageInfo.locale]
  );

  const formatCompact = useCallback(
    (value: number) => formatCompactNumber(value, languageInfo.locale),
    [languageInfo.locale]
  );

  const formatPercent = useCallback(
    (value: number, decimals = 1) => {
      if (!Number.isFinite(value)) return '0%';
      try {
        return new Intl.NumberFormat(languageInfo.locale, {
          style: 'percent',
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        }).format(value / 100);
      } catch {
        return `${value.toFixed(decimals)}%`;
      }
    },
    [languageInfo.locale]
  );

  const formatDate = useCallback(
    (input: string | number | Date, options?: Intl.DateTimeFormatOptions) => {
      const date = input instanceof Date ? input : new Date(input);
      if (Number.isNaN(date.getTime())) return '';
      try {
        return new Intl.DateTimeFormat(
          languageInfo.locale,
          options || { year: 'numeric', month: 'short', day: 'numeric' }
        ).format(date);
      } catch {
        return date.toLocaleDateString('en-US', options);
      }
    },
    [languageInfo.locale]
  );

  const formatDateTime = useCallback(
    (input: string | number | Date) => {
      const date = input instanceof Date ? input : new Date(input);
      if (Number.isNaN(date.getTime())) return '';
      try {
        return new Intl.DateTimeFormat(languageInfo.locale, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(date);
      } catch {
        return date.toLocaleString('en-US');
      }
    },
    [languageInfo.locale]
  );

  const openLanguageSelector = useCallback(() => setIsSelectorOpen(true), []);
  const closeLanguageSelector = useCallback(() => setIsSelectorOpen(false), []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      languageInfo,
      dir: languageInfo.dir,
      locale: languageInfo.locale,
      dict,
      isRtl: languageInfo.dir === 'rtl',
      isSelectorOpen,
      toastMessage,
      t,
      setLanguage,
      openLanguageSelector,
      closeLanguageSelector,
      formatCurrency,
      formatNumber,
      formatCompact,
      formatPercent,
      formatDate,
      formatDateTime,
    }),
    [
      language,
      languageInfo,
      dict,
      isSelectorOpen,
      toastMessage,
      t,
      setLanguage,
      openLanguageSelector,
      closeLanguageSelector,
      formatCurrency,
      formatNumber,
      formatCompact,
      formatPercent,
      formatDate,
      formatDateTime,
    ]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
