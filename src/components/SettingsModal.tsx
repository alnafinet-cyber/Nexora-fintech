import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkCheck,
  Check,
  Database,
  Download,
  Lock,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { getCountryByCode, getCurrencyByCode } from '../data/countries';
import { useLanguage } from '../i18n';
import { auth } from '../lib/firebase';
import {
  AppSettingsPrefs,
  clearNexoraLocalCache,
  exportNexoraBackup,
  importNexoraBackup,
  loadAppSettings,
  measureLocalStorage,
  saveAppSettings,
  type LocalStorageMetrics,
} from '../lib/appPreferences';
import type { SettingsTab, UserProfile } from '../types';

interface SettingsModalProps {
  open: boolean;
  initialTab: SettingsTab;
  user: UserProfile | null;
  theme: 'dark' | 'light';
  isFirebaseUser?: boolean;
  savedCounts: {
    calculations: number;
    products: number;
    investments: number;
  };
  onClose: () => void;
  onThemeChange: (next: 'dark' | 'light') => void;
  onOpenProfile: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

const TABS: Array<{
  id: SettingsTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'core-options', label: '3 Major Options', icon: SlidersHorizontal },
  { id: 'appearance', label: 'Dark / Light', icon: Sun },
  { id: 'security', label: 'Security', icon: Lock },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'save', label: 'Save', icon: BookmarkCheck },
  { id: 'storage', label: 'Backup Storage', icon: Database },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab,
  user,
  theme,
  isFirebaseUser = false,
  savedCounts,
  onClose,
  onThemeChange,
  onOpenProfile,
  onOpenAuth,
}) => {
  const { t } = useLanguage();
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [prefs, setPrefs] = useState<AppSettingsPrefs>(() => loadAppSettings());
  const [storageInfo, setStorageInfo] = useState<LocalStorageMetrics>(() => measureLocalStorage());
  const [confirmClear, setConfirmClear] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const importRef = useRef<HTMLInputElement>(null);
  const scrollPaneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setPrefs(loadAppSettings());
      setStorageInfo(measureLocalStorage());
      setConfirmClear(false);
      setMessage('');
      setError('');
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (scrollPaneRef.current) {
      scrollPaneRef.current.scrollTop = 0;
    }
  }, [tab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeTabMeta = TABS.find((item) => item.id === tab) || TABS[0];

  const handleSavePrefs = () => {
    saveAppSettings(prefs);
    setStorageInfo(measureLocalStorage());
    setError('');
    setMessage('Settings saved successfully.');
  };

  const handleSendPasswordReset = async () => {
    if (!user?.email) {
      setError('Sign in with your account email to request a password reset.');
      return;
    }
    setResetLoading(true);
    setError('');
    setMessage('');
    try {
      if (isFirebaseUser) {
        await sendPasswordResetEmail(auth, user.email);
        setMessage(`Password reset link sent to ${user.email}.`);
      } else {
        setMessage('Password reset is managed through your account sign-in provider.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send password reset email right now.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleExportBackup = () => {
    try {
      const data = exportNexoraBackup();
      const blob = new Blob([data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexora-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setError('');
      setMessage('Backup file downloaded.');
    } catch {
      setError('Unable to export backup file.');
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setMessage('');
    try {
      const text = await file.text();
      const { restoredKeys } = importNexoraBackup(text);
      setPrefs(loadAppSettings());
      setStorageInfo(measureLocalStorage());
      setMessage(`Restored ${restoredKeys} backup setting${restoredKeys === 1 ? '' : 's'}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore backup file.');
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  };

  const handleClearCache = () => {
    const removed = clearNexoraLocalCache();
    setConfirmClear(false);
    setPrefs(loadAppSettings());
    setStorageInfo(measureLocalStorage());
    setError('');
    setMessage(`Cleared ${removed} cached item${removed === 1 ? '' : 's'}. Theme and language were kept.`);
  };

  const countryInfo = user ? getCountryByCode(user.countryCode) : null;
  const currencyInfo = user ? getCurrencyByCode(user.currencyCode) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-5 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Fixed-height responsive frame so switching tabs never jumps or clips */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="flex h-[min(86dvh,640px)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] shadow-2xl md:flex-row"
      >
        {/* Navigation rail: clean 2x3/3x2 grid on mobile, fixed sidebar on desktop */}
        <nav className="shrink-0 border-b border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-3.5 md:flex md:w-[216px] md:flex-col md:border-b-0 md:border-e md:p-4">
          <div className="mb-3 flex items-center justify-between md:mb-4">
            <h2 id="settings-title" className="text-sm font-bold text-[var(--nx-text)]">
              Settings
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] text-[var(--nx-text-secondary)] hover:border-[var(--nx-emerald)] hover:text-[var(--nx-text)] md:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:flex md:flex-col md:gap-1">
            {TABS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setConfirmClear(false);
                    setMessage('');
                    setError('');
                  }}
                  className={`flex min-h-[40px] w-full min-w-0 items-center gap-2 rounded-lg px-2.5 py-2 text-start text-xs font-semibold transition-colors md:px-3 ${
                    active
                      ? 'bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)] ring-1 ring-[var(--nx-emerald)]/30'
                      : 'text-[var(--nx-text-secondary)] hover:bg-[var(--nx-card)] hover:text-[var(--nx-text)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 leading-tight break-words">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Right content column with fixed header + independently scrolling body */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Sticky tab header bar */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--nx-border-subtle)] px-4 py-3 sm:px-6">
            <h3 className="truncate text-sm font-bold text-[var(--nx-text)] sm:text-base">
              {activeTabMeta.label}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-[var(--nx-text-secondary)] transition-colors hover:border-[var(--nx-emerald)] hover:text-[var(--nx-text)] md:inline-flex"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Independently scrollable content area */}
          <div
            ref={scrollPaneRef}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6"
          >
            {error && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-[var(--nx-error)] bg-[var(--nx-error-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--nx-error)]"
              >
                {error}
              </div>
            )}
            {message && (
              <div
                role="status"
                className="mb-4 flex items-center gap-2 rounded-lg border border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--nx-text)]"
              >
                <Check className="h-3.5 w-3.5 shrink-0 text-[var(--nx-emerald)]" />
                <span className="min-w-0 break-words">{message}</span>
              </div>
            )}

            {/* 1. 3 Major Options */}
            {tab === 'core-options' && (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-[var(--nx-text-secondary)]">
                  Default preferences for Money Calculated, Shopping Calculator, and Investment Calculator.
                </p>

                <div className="space-y-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#059669] dark:text-[#34E89E]">
                    1. Money Calculated
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block min-w-0 space-y-1 text-xs">
                      <span className="font-medium text-[var(--nx-text-secondary)]">Default Period</span>
                      <select
                        value={prefs.coreOptions.moneyDefaultPeriod}
                        onChange={(e) =>
                          setPrefs((prev) => ({
                            ...prev,
                            coreOptions: {
                              ...prev.coreOptions,
                              moneyDefaultPeriod: e.target.value as 'monthly' | 'weekly' | 'daily',
                            },
                          }))
                        }
                        className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 text-xs font-medium text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none"
                      >
                        <option value="monthly">Monthly</option>
                        <option value="weekly">Weekly</option>
                        <option value="daily">Daily</option>
                      </select>
                    </label>
                    <label className="block min-w-0 space-y-1 text-xs">
                      <span className="font-medium text-[var(--nx-text-secondary)]">Default Profile Type</span>
                      <select
                        value={prefs.coreOptions.moneyDefaultPersona}
                        onChange={(e) =>
                          setPrefs((prev) => ({
                            ...prev,
                            coreOptions: {
                              ...prev.coreOptions,
                              moneyDefaultPersona: e.target.value as
                                | 'student'
                                | 'part-time'
                                | 'job-holder'
                                | 'professional',
                            },
                          }))
                        }
                        className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 text-xs font-medium text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none"
                      >
                        <option value="student">Student</option>
                        <option value="part-time">Part-Time Worker</option>
                        <option value="job-holder">Job Holder</option>
                        <option value="professional">Professional</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#0284C7] dark:text-[#38BDF8]">
                    2. Shopping Calculator
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block min-w-0 space-y-1 text-xs">
                      <span className="font-medium text-[var(--nx-text-secondary)]">Compare Mode</span>
                      <select
                        value={prefs.coreOptions.shoppingCompareMode}
                        onChange={(e) =>
                          setPrefs((prev) => ({
                            ...prev,
                            coreOptions: {
                              ...prev.coreOptions,
                              shoppingCompareMode: e.target.value as 'best-value' | 'lowest-price',
                            },
                          }))
                        }
                        className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 text-xs font-medium text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none"
                      >
                        <option value="best-value">Best Value</option>
                        <option value="lowest-price">Lowest Price</option>
                      </select>
                    </label>
                    <label className="flex min-h-[42px] cursor-pointer items-center justify-between gap-3 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 py-2 text-xs sm:self-end">
                      <span className="min-w-0 font-medium text-[var(--nx-text)]">Auto-calculate total</span>
                      <input
                        type="checkbox"
                        checked={prefs.coreOptions.shoppingAutoTotal}
                        onChange={(e) =>
                          setPrefs((prev) => ({
                            ...prev,
                            coreOptions: {
                              ...prev.coreOptions,
                              shoppingAutoTotal: e.target.checked,
                            },
                          }))
                        }
                        className="h-4 w-4 shrink-0 accent-[var(--nx-emerald)]"
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#D97706] dark:text-[#FBBF24]">
                    3. Investment Calculator
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block min-w-0 space-y-1 text-xs">
                      <span className="font-medium text-[var(--nx-text-secondary)]">Default Risk Comfort</span>
                      <select
                        value={prefs.coreOptions.investDefaultRisk}
                        onChange={(e) =>
                          setPrefs((prev) => ({
                            ...prev,
                            coreOptions: {
                              ...prev.coreOptions,
                              investDefaultRisk: e.target.value as 'conservative' | 'balanced' | 'growth',
                            },
                          }))
                        }
                        className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 text-xs font-medium text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none"
                      >
                        <option value="conservative">Safe / Conservative</option>
                        <option value="balanced">Medium / Balanced</option>
                        <option value="growth">High / Growth</option>
                      </select>
                    </label>
                    <label className="block min-w-0 space-y-1 text-xs">
                      <span className="font-medium text-[var(--nx-text-secondary)]">Default Horizon</span>
                      <select
                        value={prefs.coreOptions.investDefaultHorizon}
                        onChange={(e) =>
                          setPrefs((prev) => ({
                            ...prev,
                            coreOptions: {
                              ...prev.coreOptions,
                              investDefaultHorizon: e.target.value as 'short' | 'medium' | 'long',
                            },
                          }))
                        }
                        className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 text-xs font-medium text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none"
                      >
                        <option value="short">Short (1–2 years)</option>
                        <option value="medium">Medium (3–5 years)</option>
                        <option value="long">Long (5+ years)</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleSavePrefs}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--nx-emerald)] px-5 text-xs font-bold text-[#051810] transition-colors hover:bg-[var(--nx-emerald-hover)] sm:w-auto"
                  >
                    <Check className="h-4 w-4 shrink-0" />
                    <span>Save Options</span>
                  </button>
                </div>
              </div>
            )}

            {/* 2. Dark / Light */}
            {tab === 'appearance' && (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-[var(--nx-text-secondary)]">
                  Switch the entire Nexora app between Dark Mode and Light Mode instantly.
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      onThemeChange('dark');
                      setMessage('Dark Mode applied across the full app.');
                    }}
                    className={`flex min-h-[76px] w-full items-center gap-3.5 rounded-xl border p-4 text-start transition-all ${
                      theme === 'dark'
                        ? 'border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)] ring-1 ring-[var(--nx-emerald)]/30'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] hover:border-[var(--nx-emerald)]'
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#05080F] text-[#34E89E] ring-1 ring-white/10">
                      <Moon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--nx-text)]">Dark Mode</p>
                      <p className="text-xs text-[var(--nx-text-secondary)]">Obsidian, emerald &amp; gold</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onThemeChange('light');
                      setMessage('Light Mode applied across the full app.');
                    }}
                    className={`flex min-h-[76px] w-full items-center gap-3.5 rounded-xl border p-4 text-start transition-all ${
                      theme === 'light'
                        ? 'border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)] ring-1 ring-[var(--nx-emerald)]/30'
                        : 'border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] hover:border-[var(--nx-emerald)]'
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#1D4ED8] ring-1 ring-slate-200">
                      <Sun className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--nx-text)]">Light Mode</p>
                      <p className="text-xs text-[var(--nx-text-secondary)]">Arctic pearl, teal &amp; sapphire</p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* 3. Security */}
            {tab === 'security' && (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-[var(--nx-text-secondary)]">
                  Manage account protection, verification, and password recovery.
                </p>

                {user ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4">
                      <div className="flex min-w-0 items-start gap-3">
                        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--nx-emerald)]" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--nx-text)]">Account Verification</p>
                          <p className="mt-0.5 truncate text-xs text-[var(--nx-text-secondary)]">
                            {user.email}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-[var(--nx-emerald-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--nx-emerald)]">
                        {user.emailVerified ? 'Verified' : 'Standard'}
                      </span>
                    </div>

                    <div className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--nx-text)]">Password Reset</p>
                        <p className="mt-0.5 text-xs text-[var(--nx-text-secondary)]">
                          Send a secure password reset link to your email.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={resetLoading}
                        onClick={handleSendPasswordReset}
                        className="min-h-[42px] w-full shrink-0 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-card)] px-4 text-xs font-semibold text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] disabled:opacity-60 sm:w-auto"
                      >
                        {resetLoading ? 'Sending…' : 'Send Reset Email'}
                      </button>
                    </div>

                    <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4 text-xs leading-relaxed text-[var(--nx-text-secondary)]">
                      <p className="font-semibold text-[var(--nx-text)]">Private Data Protection</p>
                      <p className="mt-1">
                        Your saved calculations, shopping items, and investment watchlists are isolated strictly to your authenticated account.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-5 text-center">
                    <Lock className="mx-auto h-8 w-8 text-[var(--nx-emerald)]" />
                    <div>
                      <p className="text-sm font-bold text-[var(--nx-text)]">Sign in to manage Security</p>
                      <p className="mt-1 text-xs text-[var(--nx-text-secondary)]">
                        Access verification status and password recovery after signing in.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAuth('login');
                      }}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[var(--nx-emerald)] px-6 text-xs font-bold text-[#051810] hover:bg-[var(--nx-emerald-hover)]"
                    >
                      Sign In
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 4. Profile */}
            {tab === 'profile' && (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-[var(--nx-text-secondary)]">
                  Your saved personal details, country, and currency used across Nexora.
                </p>

                {user ? (
                  <div className="space-y-4">
                    <div className="divide-y divide-[var(--nx-border-subtle)] rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)]">
                      <div className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                        <span className="shrink-0 text-[var(--nx-text-secondary)]">Full Name</span>
                        <span className="min-w-0 truncate font-semibold text-[var(--nx-text)]">{user.fullName}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                        <span className="shrink-0 text-[var(--nx-text-secondary)]">Email</span>
                        <span className="min-w-0 truncate font-medium text-[var(--nx-text)]">{user.email}</span>
                      </div>
                      <div className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                        <span className="shrink-0 text-[var(--nx-text-secondary)]">Profession</span>
                        <span className="min-w-0 truncate font-medium text-[var(--nx-text)]">
                          {user.profession || 'Not specified'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                        <span className="shrink-0 text-[var(--nx-text-secondary)]">Age</span>
                        <span className="min-w-0 truncate font-medium text-[var(--nx-text)]">
                          {typeof user.age === 'number' ? user.age : 'Not specified'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                        <span className="shrink-0 text-[var(--nx-text-secondary)]">Religion</span>
                        <span className="min-w-0 truncate font-medium text-[var(--nx-text)]">
                          {user.religion || 'Not specified'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                        <span className="shrink-0 text-[var(--nx-text-secondary)]">Country</span>
                        <span className="min-w-0 truncate font-medium text-[var(--nx-text)]">
                          {countryInfo?.flag} {countryInfo?.name}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
                        <span className="shrink-0 text-[var(--nx-text-secondary)]">Currency</span>
                        <span className="min-w-0 truncate font-semibold text-[var(--nx-text)]">
                          {currencyInfo?.code} ({currencyInfo?.symbol})
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProfile();
                      }}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--nx-emerald)] px-4 text-xs font-bold text-[#051810] hover:bg-[var(--nx-emerald-hover)]"
                    >
                      <User className="h-4 w-4 shrink-0" />
                      <span>Edit Full Profile</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-5 text-center">
                    <User className="mx-auto h-8 w-8 text-[var(--nx-emerald)]" />
                    <div>
                      <p className="text-sm font-bold text-[var(--nx-text)]">No Profile Signed In</p>
                      <p className="mt-1 text-xs text-[var(--nx-text-secondary)]">
                        Sign in or create an account to save your personal profile, country, and currency.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAuth('login');
                      }}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[var(--nx-emerald)] px-6 text-xs font-bold text-[#051810] hover:bg-[var(--nx-emerald-hover)]"
                    >
                      Sign In
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 5. Save */}
            {tab === 'save' && (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-[var(--nx-text-secondary)]">
                  Control what Nexora automatically saves while you use the app.
                </p>

                <div className="space-y-2.5">
                  {(
                    [
                      [
                        'autoSaveCalculations',
                        'Auto-save calculation history',
                        'Keep your recent Money Calculated entries ready.',
                      ],
                      [
                        'autoSaveShoppingList',
                        'Auto-save shopping lists',
                        'Preserve grocery & essentials items on this device.',
                      ],
                      [
                        'autoSaveInvestmentDrafts',
                        'Auto-save investment drafts',
                        'Remember your Investment Calculator inputs.',
                      ],
                      [
                        'rememberLastPage',
                        'Remember last opened tool',
                        'Reopen your last used section when returning.',
                      ],
                    ] as const
                  ).map(([key, title, desc]) => (
                    <label
                      key={key}
                      className="flex min-h-[60px] cursor-pointer items-center justify-between gap-4 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--nx-text)]">{title}</p>
                        <p className="mt-0.5 text-xs text-[var(--nx-text-secondary)]">{desc}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={prefs.save[key]}
                        onChange={(e) =>
                          setPrefs((prev) => ({
                            ...prev,
                            save: { ...prev.save, [key]: e.target.checked },
                          }))
                        }
                        className="h-4 w-4 shrink-0 accent-[var(--nx-emerald)]"
                      />
                    </label>
                  ))}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleSavePrefs}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[var(--nx-emerald)] px-5 text-xs font-bold text-[#051810] hover:bg-[var(--nx-emerald-hover)] sm:w-auto"
                  >
                    <Check className="h-4 w-4 shrink-0" />
                    <span>Save Preferences</span>
                  </button>
                </div>
              </div>
            )}

            {/* 6. Backup Storage */}
            {tab === 'storage' && (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-[var(--nx-text-secondary)]">
                  Inspect saved records, export a local backup file, restore data, or clear cached entries.
                </p>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-3 text-center">
                    <p className="font-mono-num text-base font-bold text-[var(--nx-text)] sm:text-lg">
                      {formatBytes(storageInfo.bytesUsed)}
                    </p>
                    <p className="text-[11px] text-[var(--nx-text-secondary)]">Local Storage</p>
                  </div>
                  <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-3 text-center">
                    <p className="font-mono-num text-base font-bold text-[var(--nx-text)] sm:text-lg">
                      {savedCounts.calculations}
                    </p>
                    <p className="text-[11px] text-[var(--nx-text-secondary)]">Calculations</p>
                  </div>
                  <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-3 text-center">
                    <p className="font-mono-num text-base font-bold text-[var(--nx-text)] sm:text-lg">
                      {savedCounts.products}
                    </p>
                    <p className="text-[11px] text-[var(--nx-text-secondary)]">Shopping</p>
                  </div>
                  <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-3 text-center">
                    <p className="font-mono-num text-base font-bold text-[var(--nx-text)] sm:text-lg">
                      {savedCounts.investments}
                    </p>
                    <p className="text-[11px] text-[var(--nx-text-secondary)]">Watchlist</p>
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-4 text-xs font-semibold text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)]"
                  >
                    <Download className="h-4 w-4 shrink-0 text-[var(--nx-emerald)]" />
                    <span>Export Backup</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => importRef.current?.click()}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-4 text-xs font-semibold text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)]"
                  >
                    <Upload className="h-4 w-4 shrink-0 text-[var(--nx-emerald)]" />
                    <span>Restore Backup</span>
                  </button>
                  <input
                    ref={importRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportBackup}
                    className="hidden"
                  />
                </div>

                <div className="rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4">
                  {!confirmClear ? (
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--nx-text)]">Clear Local Cache</p>
                        <p className="mt-0.5 text-xs text-[var(--nx-text-secondary)]">
                          Removes temporary app data ({storageInfo.nexoraKeys.length} saved items). Theme &amp; language stay safe.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(true)}
                        className="inline-flex min-h-[40px] w-full shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--nx-error)]/60 px-4 text-xs font-semibold text-[var(--nx-error)] transition-colors hover:bg-[var(--nx-error-soft)] sm:w-auto"
                      >
                        <Trash2 className="h-3.5 w-3.5 shrink-0" />
                        <span>Clear Cache</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <p className="text-xs font-medium text-[var(--nx-error)]">
                        Clear all local cached Nexora data?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmClear(false)}
                          className="min-h-[38px] flex-1 rounded-lg border border-[var(--nx-border)] px-3 text-xs font-medium text-[var(--nx-text)] hover:bg-[var(--nx-card)] sm:flex-none"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleClearCache}
                          className="min-h-[38px] flex-1 rounded-lg bg-[var(--nx-error)] px-3 text-xs font-bold text-white sm:flex-none"
                        >
                          Confirm Clear
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
