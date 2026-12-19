import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { COUNTRIES, CURRENCIES, GENDER_OPTIONS, PROFESSION_OPTIONS, getCountryByCode } from '../data/countries';
import { apiRequest } from '../lib/api';
import { UserProfile } from '../types';
import { NexoraLogoMark } from './NexoraBrand';
import { SearchableSelect } from './SearchableSelect';

type AuthMode = 'login' | 'register' | 'forgot';

interface AuthModalProps {
  open: boolean;
  initialMode: 'login' | 'register';
  onClose: () => void;
  onAuthenticated: (token: string, user: UserProfile) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode,
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [countryCode, setCountryCode] = useState('US');
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [gender, setGender] = useState('');
  const [profession, setProfession] = useState('Employee');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  React.useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError('');
      setNotice('');
    }
  }, [open, initialMode]);

  const countryOptions = useMemo(
    () =>
      COUNTRIES.map((c) => ({
        value: c.code,
        label: c.name,
        leading: c.flag,
        sublabel: c.currencyCode,
        keywords: `${c.code} ${c.currencyName}`,
      })),
    []
  );

  const currencyOptions = useMemo(
    () =>
      CURRENCIES.map((c) => ({
        value: c.code,
        label: `${c.code} · ${c.symbol}`,
        sublabel: c.name,
        keywords: c.countries.join(' '),
      })),
    []
  );

  const professionOptions = useMemo(
    () => PROFESSION_OPTIONS.map((p) => ({ value: p, label: p })),
    []
  );

  if (!open) return null;

  const handleCountryChange = (nextCode: string) => {
    setCountryCode(nextCode);
    const info = getCountryByCode(nextCode);
    setCurrencyCode(info.currencyCode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        onAuthenticated(res.token, res.user);
      } else if (mode === 'register') {
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        if (!termsAccepted) {
          throw new Error('Please accept the Terms and Conditions to continue.');
        }
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            email,
            password,
            confirmPassword,
            countryCode,
            currencyCode,
            gender,
            profession,
            termsAccepted,
          }),
        });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setNotice(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="relative my-auto w-full max-w-lg rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-6 sm:p-7"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close authentication modal"
          className="absolute right-4 top-4 rounded-lg p-2 text-[var(--nx-text-secondary)] hover:bg-[var(--nx-bg-secondary)] hover:text-[var(--nx-text)]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <NexoraLogoMark size={32} />
          <div>
            <h2 id="auth-modal-title" className="text-lg font-bold text-[var(--nx-text)]">
              {mode === 'login'
                ? 'Sign in to Nexora FinFlow'
                : mode === 'register'
                ? 'Create your Nexora account'
                : 'Reset your password'}
            </h2>
            <p className="text-xs text-[var(--nx-text-secondary)]">
              {mode === 'login'
                ? 'Enter directly into Calculate, Discount, and Investment tools.'
                : mode === 'register'
                ? 'Personalize your country, currency, and workspace preferences.'
                : 'Enter the email address registered with your account.'}
            </p>
          </div>
        </div>

        {/* Mode switch */}
        {mode !== 'forgot' && (
          <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-[var(--nx-bg-secondary)] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setNotice('');
              }}
              className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-[var(--nx-card)] text-[var(--nx-text)] shadow-sm'
                  : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
                setNotice('');
              }}
              className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-[var(--nx-card)] text-[var(--nx-text)] shadow-sm'
                  : 'text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]'
              }`}
            >
              Create account
            </button>
          </div>
        )}

        {error && (
          <div role="alert" className="mt-4 rounded-lg border border-[var(--nx-error)] bg-[var(--nx-error-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--nx-error)]">
            {error}
          </div>
        )}

        {notice && (
          <div role="status" className="mt-4 rounded-lg border border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--nx-text)]">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4 max-h-[65vh] overflow-y-auto pr-1">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-fullname" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                Full Name *
              </label>
              <input
                id="auth-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Amina Rahman"
                className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
              Email Address *
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
            />
          </div>

          {mode !== 'forgot' && (
            <div className={mode === 'register' ? 'grid gap-4 sm:grid-cols-2' : ''}>
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="auth-password" className="text-xs font-medium text-[var(--nx-text-secondary)]">
                    Password *
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setError('');
                        setNotice('');
                      }}
                      className="text-xs font-medium text-[var(--nx-emerald)] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter password'}
                    className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] pl-3 pr-10 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label htmlFor="auth-confirm-password" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                    Confirm Password *
                  </label>
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  />
                </div>
              )}
            </div>
          )}

          {mode === 'register' && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <SearchableSelect
                  id="auth-country"
                  label="Country (195 countries) *"
                  value={countryCode}
                  onChange={handleCountryChange}
                  options={countryOptions}
                  searchPlaceholder="Search country…"
                />
                <SearchableSelect
                  id="auth-currency"
                  label="Preferred Currency *"
                  value={currencyCode}
                  onChange={setCurrencyCode}
                  options={currencyOptions}
                  searchPlaceholder="Search ISO code or name…"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <SearchableSelect
                  id="auth-profession"
                  label="Profession"
                  value={profession}
                  onChange={setProfession}
                  options={professionOptions}
                  searchPlaceholder="Search profession…"
                />
                <div>
                  <label htmlFor="auth-gender" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                    Gender (optional)
                  </label>
                  <select
                    id="auth-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  >
                    <option value="">Select (optional)</option>
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[var(--nx-text-secondary)] cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[var(--nx-border)] accent-[var(--nx-emerald)]"
                />
                <span>
                  I accept the Nexora Financial Terms and Conditions and Privacy Policy. I understand that investment content is educational only.
                </span>
              </label>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] w-full rounded-lg bg-[var(--nx-emerald)] px-4 py-2.5 text-sm font-semibold text-[#080C0A] transition-colors hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60"
          >
            {loading
              ? 'Please wait…'
              : mode === 'login'
              ? 'Sign in'
              : mode === 'register'
              ? 'Create account'
              : 'Send reset request'}
          </button>

          {mode === 'forgot' && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setNotice('');
              }}
              className="w-full text-center text-xs font-medium text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]"
            >
              Back to sign in
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
