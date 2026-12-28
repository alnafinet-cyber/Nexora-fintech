import type { FeedbackCategory } from '../types';

export const APP_PREFS_STORAGE_KEY = 'nexora_app_settings_v2';
export const FEEDBACK_STORAGE_KEY = 'nexora_user_feedback_v1';

export interface CoreOptionsPrefs {
  moneyDefaultPeriod: 'monthly' | 'weekly' | 'daily';
  moneyDefaultPersona: 'student' | 'part-time' | 'job-holder' | 'professional';
  shoppingAutoTotal: boolean;
  shoppingCompareMode: 'best-value' | 'lowest-price';
  investDefaultRisk: 'conservative' | 'balanced' | 'growth';
  investDefaultHorizon: 'short' | 'medium' | 'long';
}

export interface SavePrefs {
  autoSaveCalculations: boolean;
  autoSaveShoppingList: boolean;
  autoSaveInvestmentDrafts: boolean;
  rememberLastPage: boolean;
}

export interface AppSettingsPrefs {
  coreOptions: CoreOptionsPrefs;
  save: SavePrefs;
}

export const DEFAULT_APP_SETTINGS: AppSettingsPrefs = {
  coreOptions: {
    moneyDefaultPeriod: 'monthly',
    moneyDefaultPersona: 'student',
    shoppingAutoTotal: true,
    shoppingCompareMode: 'best-value',
    investDefaultRisk: 'balanced',
    investDefaultHorizon: 'medium',
  },
  save: {
    autoSaveCalculations: true,
    autoSaveShoppingList: true,
    autoSaveInvestmentDrafts: true,
    rememberLastPage: false,
  },
};

export function loadAppSettings(): AppSettingsPrefs {
  try {
    const raw = window.localStorage.getItem(APP_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettingsPrefs>;
    return {
      coreOptions: {
        ...DEFAULT_APP_SETTINGS.coreOptions,
        ...(parsed.coreOptions && typeof parsed.coreOptions === 'object' ? parsed.coreOptions : {}),
      },
      save: {
        ...DEFAULT_APP_SETTINGS.save,
        ...(parsed.save && typeof parsed.save === 'object' ? parsed.save : {}),
      },
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveAppSettings(prefs: AppSettingsPrefs): void {
  try {
    window.localStorage.setItem(APP_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export interface LocalStorageMetrics {
  keyCount: number;
  bytesUsed: number;
  nexoraKeys: string[];
}

export function measureLocalStorage(): LocalStorageMetrics {
  let keyCount = 0;
  let bytesUsed = 0;
  const nexoraKeys: string[] = [];
  try {
    keyCount = window.localStorage.length;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      const v = window.localStorage.getItem(k) || '';
      bytesUsed += (k.length + v.length) * 2;
      if (k.toLowerCase().includes('nexora')) {
        nexoraKeys.push(k);
      }
    }
  } catch {
    // ignore storage access issues
  }
  return { keyCount, bytesUsed, nexoraKeys };
}

export function exportNexoraBackup(): string {
  const entries: Record<string, string> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.toLowerCase().includes('nexora')) continue;
      const v = window.localStorage.getItem(k);
      if (v !== null) entries[k] = v;
    }
  } catch {
    // ignore
  }
  return JSON.stringify(
    {
      app: 'Nexora fin-calculator',
      version: 2,
      exportedAt: new Date().toISOString(),
      entries,
    },
    null,
    2
  );
}

export function importNexoraBackup(jsonText: string): { restoredKeys: number } {
  const parsed = JSON.parse(jsonText) as { entries?: Record<string, unknown> };
  if (!parsed || typeof parsed !== 'object' || !parsed.entries || typeof parsed.entries !== 'object') {
    throw new Error('Invalid Nexora backup file format.');
  }
  let restoredKeys = 0;
  for (const [k, v] of Object.entries(parsed.entries)) {
    if (!k.toLowerCase().includes('nexora')) continue;
    if (typeof v !== 'string') continue;
    window.localStorage.setItem(k, v);
    restoredKeys += 1;
  }
  return { restoredKeys };
}

export function clearNexoraLocalCache(): number {
  let removed = 0;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      // Preserve theme & language preferences unless cleared explicitly
      if (k === 'nexora-theme' || k.startsWith('nexora_lang')) continue;
      if (k.toLowerCase().includes('nexora')) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      window.localStorage.removeItem(k);
      removed += 1;
    }
  } catch {
    // ignore
  }
  return removed;
}

export interface StoredFeedbackReceipt {
  id: string;
  category: FeedbackCategory;
  rating: number;
  message: string;
  createdAt: string;
  savedOnServer: boolean;
}

export function loadLocalFeedbackReceipts(): StoredFeedbackReceipt[] {
  try {
    const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 10) : [];
  } catch {
    return [];
  }
}

export function appendLocalFeedbackReceipt(item: StoredFeedbackReceipt): StoredFeedbackReceipt[] {
  const current = loadLocalFeedbackReceipts();
  const next = [item, ...current].slice(0, 10);
  try {
    window.localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
