import React, { useState } from 'react';
import { Bell, HelpCircle, Info, Moon, Palette, Shield, Sun, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { NotificationSettings, SettingsTab, UserProfile } from '../types';
import { PWAInstallButton } from './PWAControls';

interface SettingsModalProps {
  open: boolean;
  initialTab: SettingsTab;
  user: UserProfile;
  theme: 'dark' | 'light';
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onThemeChange: (next: 'dark' | 'light') => void;
}

const TABS: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'help', label: 'Help', icon: HelpCircle },
  { id: 'about', label: 'About Nexora', icon: Info },
  { id: 'legal', label: 'Privacy & Terms', icon: Shield },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab,
  user,
  theme,
  onClose,
  onUserUpdated,
  onThemeChange,
}) => {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [notifications, setNotifications] = useState<NotificationSettings>(user.notifications);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setNotifications(user.notifications);
      setMessage('');
      setError('');
    }
  }, [open, initialTab, user]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSaveNotifications = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ notifications, theme }),
      });
      onUserUpdated(res.user);
      setMessage('Notification preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="relative my-auto grid w-full max-w-3xl overflow-hidden rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] md:grid-cols-[200px_1fr] max-h-[88vh]"
      >
        {/* Sidebar tabs */}
        <nav className="border-b border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4 md:border-b-0 md:border-r">
          <div className="mb-3 flex items-center justify-between md:mb-5">
            <h2 id="settings-title" className="text-sm font-bold text-[var(--nx-text)]">
              Settings & Info
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="rounded-lg p-1.5 text-[var(--nx-text-secondary)] md:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex gap-1 overflow-x-auto md:flex-col">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setMessage('');
                    setError('');
                  }}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    tab === t.id
                      ? 'bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)]'
                      : 'text-[var(--nx-text-secondary)] hover:bg-[var(--nx-card)] hover:text-[var(--nx-text)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Content pane */}
        <div className="flex flex-col overflow-y-auto p-5 sm:p-6">
          <div className="hidden justify-end md:flex">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="rounded-lg p-1.5 text-[var(--nx-text-secondary)] hover:bg-[var(--nx-bg-secondary)] hover:text-[var(--nx-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {error && (
            <div role="alert" className="mb-4 rounded-lg border border-[var(--nx-error)] bg-[var(--nx-error-soft)] px-3.5 py-2.5 text-xs text-[var(--nx-error)]">
              {error}
            </div>
          )}
          {message && (
            <div role="status" className="mb-4 rounded-lg border border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)] px-3.5 py-2.5 text-xs text-[var(--nx-text)]">
              {message}
            </div>
          )}

          {tab === 'appearance' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-base font-semibold text-[var(--nx-text)]">Appearance</h3>
                <p className="mt-1 text-xs text-[var(--nx-text-secondary)]">
                  Choose between Nexora Dark Mode and Light Mode. Both themes follow the Nexora emerald identity.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onThemeChange('dark')}
                  className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors ${
                    theme === 'dark'
                      ? 'border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] hover:border-[var(--nx-emerald)]'
                  }`}
                >
                  <Moon className="h-5 w-5 text-[var(--nx-emerald)]" />
                  <div>
                    <p className="text-sm font-semibold text-[var(--nx-text)]">Dark Mode</p>
                    <p className="text-xs text-[var(--nx-text-secondary)]">Deep obsidian #080C0A canvas</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onThemeChange('light')}
                  className={`flex items-center gap-3 rounded-xl border p-4 text-left transition-colors ${
                    theme === 'light'
                      ? 'border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)]'
                      : 'border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] hover:border-[var(--nx-emerald)]'
                  }`}
                >
                  <Sun className="h-5 w-5 text-[var(--nx-emerald)]" />
                  <div>
                    <p className="text-sm font-semibold text-[var(--nx-text)]">Light Mode</p>
                    <p className="text-xs text-[var(--nx-text-secondary)]">Crisp alabaster & emerald accents</p>
                  </div>
                </button>
              </div>
              <div className="pt-2">
                <PWAInstallButton variant="full" />
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-base font-semibold text-[var(--nx-text)]">Notification preferences</h3>
                <p className="mt-1 text-xs text-[var(--nx-text-secondary)]">
                  Control which updates Nexora tracks for your account.
                </p>
              </div>
              {(
                [
                  ['accountAlerts', 'Account security alerts', 'Sign-ins, password resets, and profile updates'],
                  ['productPriceAlerts', 'Saved product updates', 'Reminders to re-verify saved retail comparisons'],
                  ['investmentUpdates', 'Investment research notices', 'Updates to educational research materials'],
                  ['calculatorSummaries', 'Calculation summaries', 'Periodic snapshots of saved calculator logs'],
                ] as const
              ).map(([key, title, desc]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4"
                >
                  <div>
                    <p className="text-sm font-medium text-[var(--nx-text)]">{title}</p>
                    <p className="mt-0.5 text-xs text-[var(--nx-text-secondary)]">{desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifications[key]}
                    onChange={(e) =>
                      setNotifications((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="mt-1 h-4 w-4 accent-[var(--nx-emerald)]"
                  />
                </label>
              ))}
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveNotifications}
                  className="rounded-lg bg-[var(--nx-emerald)] px-5 py-2.5 text-sm font-semibold text-[#080C0A] hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60"
                >
                  {saving ? 'Saving…' : 'Save preferences'}
                </button>
              </div>
            </div>
          )}

          {tab === 'help' && (
            <div className="space-y-4 text-sm text-[var(--nx-text-secondary)]">
              <h3 className="text-base font-semibold text-[var(--nx-text)]">Help & Support</h3>
              <p>
                Open <strong className="text-[var(--nx-text)]">Tools</strong> in the main navigation for quick access to Calculate Money, Find Discounts, and Investment Ideas. Your country and preferred currency are saved from registration and automatically reused across all tools.
              </p>
              <div className="space-y-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-4 text-xs">
                <p>
                  <strong className="text-[var(--nx-text)]">Updating country or currency:</strong> Tap your Profile picture and edit your saved personal information.
                </p>
                <p>
                  <strong className="text-[var(--nx-text)]">Product verification:</strong> Live prices and store links come from search grounding. Always confirm final price and warranty on the seller website before purchasing.
                </p>
              </div>
            </div>
          )}

          {tab === 'about' && (
            <div className="space-y-3 text-sm text-[var(--nx-text-secondary)]">
              <h3 className="text-base font-semibold text-[var(--nx-text)]">About Nexora Financial</h3>
              <p>
                Nexora Financial (Nexora FinFlow) helps everyday people calculate accurately, spend thoughtfully within their budget, and evaluate investments responsibly.
              </p>
              <p>
                Slogan: <strong className="text-[var(--nx-text)]">Smarter money. Better decisions.</strong>
              </p>
              <p className="text-xs text-[var(--nx-text-muted)]">
                Three core services: Calculate Money · Find Discounts · Investment Ideas
              </p>
            </div>
          )}

          {tab === 'legal' && (
            <div className="space-y-4 text-xs leading-relaxed text-[var(--nx-text-secondary)]">
              <div>
                <h3 className="text-base font-semibold text-[var(--nx-text)]">Privacy Policy</h3>
                <p className="mt-1.5">
                  Account credentials are stored exclusively as salted scrypt hashes. Saved calculations, products, and investment options remain scoped to your authenticated user ID. External product and investment search requests run strictly on the server without exposing credentials to the browser.
                </p>
              </div>
              <div className="border-t border-[var(--nx-border-subtle)] pt-4">
                <h3 className="text-base font-semibold text-[var(--nx-text)]">Terms & Financial Disclaimer</h3>
                <p className="mt-1.5">
                  All calculator outputs are mathematical estimates based solely on your entered inputs. Investment analyses are educational only and never guarantee profits or constitute personalized financial, tax, or legal advice.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
