import React, { useMemo, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Eye, EyeOff, X } from 'lucide-react';
import { COUNTRIES, CURRENCIES, GENDER_OPTIONS, PROFESSION_OPTIONS, RELIGION_OPTIONS, getCountryByCode } from '../data/countries';
import { apiRequest } from '../lib/api';
import { auth, googleProvider } from '../lib/firebase';
import { createFirestoreUserProfile, getFirestoreUserProfile, logFirestoreActivity } from '../lib/firestore';
import { useLanguage } from '../i18n';
import { UserProfile } from '../types';
import { NexoraLogoMark } from './NexoraBrand';
import { SearchableSelect } from './SearchableSelect';

type AuthMode = 'login' | 'register' | 'forgot';

interface AuthModalProps {
  open: boolean;
  initialMode: 'login' | 'register';
  onClose: () => void;
  onAuthenticated: (token: string, user: UserProfile, provider?: 'firebase' | 'legacy') => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode,
  onClose,
  onAuthenticated,
}) => {
  const { t } = useLanguage();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [countryCode, setCountryCode] = useState('US');
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [gender, setGender] = useState('');
  const [profession, setProfession] = useState('Employee');
  const [age, setAge] = useState('');
  const [religion, setReligion] = useState('');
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

  const handleGoogleSignIn = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const fbUser = cred.user;
      const idToken = await fbUser.getIdToken();
      let profile = await getFirestoreUserProfile(fbUser.uid, fbUser.email || '');
      let isNew = false;
      if (!profile) {
        isNew = true;
        const parsedAge = age.trim() === '' ? null : Number(age);
        const validAge =
          parsedAge !== null && Number.isFinite(parsedAge) && parsedAge >= 1 && parsedAge <= 120
            ? Math.floor(parsedAge)
            : null;
        profile = await createFirestoreUserProfile({
          uid: fbUser.uid,
          email: fbUser.email || '',
          fullName: fbUser.displayName || (fbUser.email || 'Nexora User').split('@')[0],
          countryCode,
          currencyCode,
          gender,
          profession,
          age: validAge,
          religion,
          theme: 'dark',
          emailVerified: fbUser.emailVerified,
          initialActivityDescription: 'Created Nexora fin-calculator account via Google',
        });
      } else {
        void logFirestoreActivity(fbUser.uid, 'account', 'Signed in to Nexora fin-calculator via Google');
      }

      if (profile) {
        if (fbUser.photoURL) profile.avatarDataUrl = fbUser.photoURL;
        onAuthenticated(idToken, profile, 'firebase');
        if (isNew) {
          void apiRequest('/api/email/send', {
            method: 'POST',
            headers: { Authorization: `Bearer ${idToken}` },
            body: JSON.stringify({ kind: 'welcome' }),
          }).catch(() => undefined);
        }
      }
    } catch (err) {
      const code = (err as { code?: string }).code;
      const msg = err instanceof Error ? err.message : String(err);
      if (code === 'auth/popup-closed-by-user') {
        setError(t('auth.googleClosed'));
      } else if (
        msg.toLowerCase().includes('client is offline') ||
        msg.toLowerCase().includes('could not reach cloud firestore')
      ) {
        setError(t('auth.offlineError'));
      } else {
        setError(err instanceof Error ? err.message : t('errors.generic'));
      }
    } finally {
      setLoading(false);
    }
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
        onAuthenticated(res.token, res.user, 'legacy');
      } else if (mode === 'register') {
        if (password !== confirmPassword) {
          throw new Error(t('auth.passwordMismatch'));
        }
        if (!termsAccepted) {
          throw new Error(t('auth.acceptTermsError'));
        }
        const parsedAge = age.trim() === '' ? null : Number(age);
        if (parsedAge !== null && (!Number.isFinite(parsedAge) || parsedAge < 1 || parsedAge > 120)) {
          throw new Error('Please enter a valid age between 1 and 120.');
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
            age: parsedAge === null ? null : Math.floor(parsedAge),
            religion,
            termsAccepted,
          }),
        });
        onAuthenticated(res.token, res.user, 'legacy');
      } else {
        const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setNotice(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.generic'));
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
          aria-label={t('common.close')}
          className="absolute end-4 top-4 rounded-lg p-2 text-[var(--nx-text-secondary)] hover:bg-[var(--nx-bg-secondary)] hover:text-[var(--nx-text)]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3 pe-8">
          <NexoraLogoMark size={32} />
          <div>
            <h2 id="auth-modal-title" className="text-lg font-bold text-[var(--nx-text)]">
              {mode === 'login'
                ? t('auth.signInTitle')
                : mode === 'register'
                ? t('auth.registerTitle')
                : t('auth.forgotTitle')}
            </h2>
            <p className="text-xs text-[var(--nx-text-secondary)]">
              {mode === 'login'
                ? t('auth.signInSubtitle')
                : mode === 'register'
                ? t('auth.registerSubtitle')
                : t('auth.forgotSubtitle')}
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
              {t('common.signIn')}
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
              {t('common.createAccount')}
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

        {mode !== 'forgot' && (
          <div className="mt-4">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-4 text-sm font-semibold text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] disabled:opacity-60"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>{t('auth.continueWithGoogle')}</span>
            </button>
            <div className="my-3.5 flex items-center gap-3 text-[11px] text-[var(--nx-text-muted)]">
              <span className="h-px flex-1 bg-[var(--nx-border-subtle)]" />
              <span>{t('auth.orEmail')}</span>
              <span className="h-px flex-1 bg-[var(--nx-border-subtle)]" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-2 space-y-4 max-h-[58vh] overflow-y-auto pe-1">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-fullname" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                {t('auth.fullName')}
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
              {t('auth.email')}
            </label>
            <input
              id="auth-email"
              type="email"
              dir="ltr"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-start text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
            />
          </div>

          {mode !== 'forgot' && (
            <div className={mode === 'register' ? 'grid gap-4 sm:grid-cols-2' : ''}>
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="auth-password" className="text-xs font-medium text-[var(--nx-text-secondary)]">
                    {t('auth.password')}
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
                      {t('auth.forgotPassword')}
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
                    placeholder="••••••••"
                    className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] ps-3 pe-10 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute end-2 top-1/2 -translate-y-1/2 p-1.5 text-[var(--nx-text-muted)] hover:text-[var(--nx-text)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label htmlFor="auth-confirm-password" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                    {t('auth.confirmPassword')}
                  </label>
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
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
                  label={t('auth.countryLabel')}
                  value={countryCode}
                  onChange={handleCountryChange}
                  options={countryOptions}
                  searchPlaceholder={t('common.search')}
                />
                <SearchableSelect
                  id="auth-currency"
                  label={t('auth.currencyLabel')}
                  value={currencyCode}
                  onChange={setCurrencyCode}
                  options={currencyOptions}
                  searchPlaceholder={t('common.search')}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <SearchableSelect
                  id="auth-profession"
                  label={t('auth.professionLabel')}
                  value={profession}
                  onChange={setProfession}
                  options={professionOptions}
                  searchPlaceholder={t('common.search')}
                />
                <div>
                  <label htmlFor="auth-gender" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                    {t('auth.genderLabel')}
                  </label>
                  <select
                    id="auth-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  >
                    <option value="">{t('auth.selectOptional')}</option>
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="auth-age" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                    Age
                  </label>
                  <input
                    id="auth-age"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={120}
                    step={1}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="e.g. 22"
                    className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  />
                </div>
                <div>
                  <label htmlFor="auth-religion" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                    Religion
                  </label>
                  <select
                    id="auth-religion"
                    value={religion}
                    onChange={(e) => setReligion(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  >
                    <option value="">{t('auth.selectOptional')}</option>
                    {RELIGION_OPTIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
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
                <span>{t('auth.termsText')}</span>
              </label>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] w-full rounded-lg bg-[var(--nx-emerald)] px-4 py-2.5 text-sm font-semibold text-[#080C0A] transition-colors hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60"
          >
            {loading
              ? t('common.pleaseWait')
              : mode === 'login'
              ? t('common.signIn')
              : mode === 'register'
              ? t('common.createAccount')
              : t('auth.sendReset')}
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
              {t('auth.backToSignIn')}
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
