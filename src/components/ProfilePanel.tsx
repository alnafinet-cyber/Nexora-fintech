import React, { useMemo, useRef, useState } from 'react';
import { Check, Pencil, Trash2, Upload, X } from 'lucide-react';
import {
  COUNTRIES,
  CURRENCIES,
  GENDER_OPTIONS,
  PROFESSION_OPTIONS,
  RELIGION_OPTIONS,
  getCountryByCode,
  getCurrencyByCode,
} from '../data/countries';
import { useLanguage } from '../i18n';
import { apiRequest } from '../lib/api';
import { updateFirestoreUserProfile } from '../lib/firestore';
import { UserProfile } from '../types';
import { SearchableSelect } from './SearchableSelect';

interface ProfilePanelProps {
  open: boolean;
  user: UserProfile;
  isFirebaseUser?: boolean;
  onClose: () => void;
  onUserUpdated: (user: UserProfile) => void;
}

export const ProfilePanel: React.FC<ProfilePanelProps> = ({
  open,
  user,
  isFirebaseUser = false,
  onClose,
  onUserUpdated,
}) => {
  const { t } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(user.fullName);
  const [gender, setGender] = useState(user.gender || '');
  const [profession, setProfession] = useState(user.profession || '');
  const [age, setAge] = useState(typeof user.age === 'number' ? String(user.age) : '');
  const [religion, setReligion] = useState(user.religion || '');
  const [countryCode, setCountryCode] = useState(user.countryCode);
  const [currencyCode, setCurrencyCode] = useState(user.currencyCode);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setEditing(false);
      setFullName(user.fullName);
      setGender(user.gender || '');
      setProfession(user.profession || '');
      setAge(typeof user.age === 'number' ? String(user.age) : '');
      setReligion(user.religion || '');
      setCountryCode(user.countryCode);
      setCurrencyCode(user.currencyCode);
      setError('');
      setSavedNotice('');
    }
  }, [open, user]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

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

  const countryInfo = getCountryByCode(user.countryCode);
  const currencyInfo = getCurrencyByCode(user.currencyCode);
  const initials = user.fullName
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedNotice('');
    try {
      const parsedAge = age.trim() === '' ? null : Number(age);
      if (parsedAge !== null && (!Number.isFinite(parsedAge) || parsedAge < 1 || parsedAge > 120)) {
        throw new Error('Please enter a valid age between 1 and 120.');
      }
      const cleanAge = parsedAge === null ? null : Math.floor(parsedAge);
      const cleanReligion = religion.trim().slice(0, 60);

      if (isFirebaseUser) {
        await updateFirestoreUserProfile(user.id, {
          fullName,
          gender,
          profession,
          age: cleanAge,
          religion: cleanReligion,
          countryCode,
          currencyCode,
        });
        onUserUpdated({
          ...user,
          fullName,
          gender,
          profession,
          age: cleanAge,
          religion: cleanReligion,
          countryCode,
          currencyCode,
          updatedAt: new Date().toISOString(),
        });
      } else {
        const res = await apiRequest<{ user: UserProfile }>('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            fullName,
            gender,
            profession,
            age: cleanAge,
            religion: cleanReligion,
            countryCode,
            currencyCode,
          }),
        });
        onUserUpdated(res.user);
      }
      setEditing(false);
      setSavedNotice(t('profile.updatedNotice'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('profile.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError(t('profile.invalidImage'));
      return;
    }
    setUploading(true);
    setError('');
    setSavedNotice('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error(t('errors.loadFailed')));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error(t('profile.invalidImage')));
          img.onload = () => {
            const size = 256;
            const canvas = document.createElement('canvas');
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext('2d');
            if (!ctx) return reject(new Error(t('errors.generic')));
            const scale = Math.max(size / img.width, size / img.height);
            const w = img.width * scale;
            const h = img.height * scale;
            ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
            resolve(canvas.toDataURL('image/webp', 0.85));
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });
      const res = await apiRequest<{ user: UserProfile }>('/api/profile/avatar', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });
      onUserUpdated(res.user);
      setSavedNotice(t('profile.photoUpdated'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.saveFailed'));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    setUploading(true);
    setError('');
    setSavedNotice('');
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/profile/avatar', {
        method: 'POST',
        body: JSON.stringify({ dataUrl: null }),
      });
      onUserUpdated(res.user);
      setSavedNotice(t('profile.photoRemoved'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.saveFailed'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="nexora-profile-title"
        className="relative my-auto w-full max-w-md overflow-hidden rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--nx-border)] px-5 py-4">
          <h2 id="nexora-profile-title" className="text-base font-bold text-[var(--nx-text)]">
            {t('profile.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] hover:text-[var(--nx-emerald)] shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[78vh] overflow-y-auto p-5 sm:p-6">
          <div className="flex flex-col items-center text-center">
            {user.avatarDataUrl ? (
              <img
                src={user.avatarDataUrl}
                alt={user.fullName}
                className="h-24 w-24 rounded-full border-2 border-[var(--nx-border)] object-cover sm:h-28 sm:w-28"
              />
            ) : (
              <div className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[var(--nx-border)] bg-[var(--nx-emerald-soft)] text-2xl font-bold text-[var(--nx-emerald)] sm:h-28 sm:w-28">
                {initials}
              </div>
            )}

            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarChange}
              className="hidden"
            />
            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3.5 text-xs font-medium text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading ? t('profile.uploading') : t('profile.changePhoto')}
              </button>
              {user.avatarDataUrl && (
                <button
                  type="button"
                  disabled={uploading}
                  onClick={handleRemoveAvatar}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--nx-border)] px-3.5 text-xs font-medium text-[var(--nx-error)] transition-colors hover:bg-[var(--nx-error-soft)] disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('profile.removePhoto')}
                </button>
              )}
            </div>
          </div>

          {error && (
            <div role="alert" className="mt-4 rounded-lg border border-[var(--nx-error)] bg-[var(--nx-error-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--nx-error)]">
              {error}
            </div>
          )}
          {savedNotice && (
            <div role="status" className="mt-4 rounded-lg border border-[var(--nx-emerald)] bg-[var(--nx-emerald-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--nx-text)]">
              {savedNotice}
            </div>
          )}

          {!editing ? (
            <div className="mt-6 space-y-4">
              <dl className="divide-y divide-[var(--nx-border-subtle)] rounded-xl border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)]">
                <InfoRow label={t('profile.fullName')} value={user.fullName} />
                <InfoRow label={t('profile.emailAddress')} value={user.email} ltr />
                <InfoRow label={t('profile.gender')} value={user.gender || t('profile.notSpecified')} />
                <InfoRow
                  label="Age"
                  value={typeof user.age === 'number' ? String(user.age) : t('profile.notSpecified')}
                />
                <InfoRow
                  label="Religion"
                  value={user.religion || t('profile.notSpecified')}
                />
                <InfoRow label={t('profile.profession')} value={user.profession || t('profile.notSpecified')} />
                <InfoRow label={t('profile.country')} value={`${countryInfo.flag} ${countryInfo.name}`} />
                <InfoRow
                  label={t('profile.preferredCurrency')}
                  value={`${currencyInfo.code} (${currencyInfo.symbol}) · ${currencyInfo.name}`}
                />
              </dl>

              <p className="text-center text-[11px] text-[var(--nx-text-muted)]">
                {t('profile.separateNote')}
              </p>

              <button
                type="button"
                onClick={() => {
                  setEditing(true);
                  setError('');
                  setSavedNotice('');
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-sm font-medium text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)]"
              >
                <Pencil className="h-4 w-4" />
                {t('profile.editButton')}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSave} className="mt-6 space-y-4">
              <div>
                <label htmlFor="prof-name" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                  {t('profile.fullName')}
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                />
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-[var(--nx-text-secondary)]">
                  {t('profile.emailAddress')}
                </p>
                <p
                  dir="ltr"
                  className="min-h-[42px] flex items-center rounded-lg border border-[var(--nx-border-subtle)] bg-[var(--nx-bg)] px-3 text-sm text-[var(--nx-text-muted)] break-all"
                >
                  {user.email}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="prof-gender" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                    {t('profile.gender')}
                  </label>
                  <select
                    id="prof-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  >
                    <option value="">{t('profile.notSpecified')}</option>
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>

                <SearchableSelect
                  id="prof-profession"
                  label={t('profile.profession')}
                  value={profession}
                  onChange={setProfession}
                  options={professionOptions}
                  searchPlaceholder={t('common.search')}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="prof-age" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                    Age
                  </label>
                  <input
                    id="prof-age"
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
                  <label htmlFor="prof-religion" className="mb-1.5 block text-xs font-medium text-[var(--nx-text-secondary)]">
                    Religion
                  </label>
                  <select
                    id="prof-religion"
                    value={religion}
                    onChange={(e) => setReligion(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
                  >
                    <option value="">{t('profile.notSpecified')}</option>
                    {RELIGION_OPTIONS.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>

              <SearchableSelect
                id="prof-country"
                label={t('profile.country')}
                value={countryCode}
                onChange={(code) => {
                  setCountryCode(code);
                  setCurrencyCode(getCountryByCode(code).currencyCode);
                }}
                options={countryOptions}
                searchPlaceholder={t('common.search')}
              />

              <SearchableSelect
                id="prof-currency"
                label={t('profile.preferredCurrency')}
                value={currencyCode}
                onChange={setCurrencyCode}
                options={currencyOptions}
                searchPlaceholder={t('common.search')}
              />

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setFullName(user.fullName);
                    setGender(user.gender || '');
                    setProfession(user.profession || '');
                    setAge(typeof user.age === 'number' ? String(user.age) : '');
                    setReligion(user.religion || '');
                    setCountryCode(user.countryCode);
                    setCurrencyCode(user.currencyCode);
                    setError('');
                  }}
                  className="min-h-[44px] flex-1 rounded-lg border border-[var(--nx-border)] text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-bg-secondary)]"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--nx-emerald)] text-sm font-semibold text-[#080C0A] hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60"
                >
                  <Check className="h-4 w-4" />
                  {saving ? t('common.saving') : t('common.save')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

const InfoRow: React.FC<{ label: string; value: string; ltr?: boolean }> = ({ label, value, ltr }) => (
  <div className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
    <dt className="text-xs font-medium text-[var(--nx-text-secondary)] shrink-0">{label}</dt>
    <dd
      dir={ltr ? 'ltr' : undefined}
      className="text-sm font-medium text-[var(--nx-text)] break-words sm:text-end"
    >
      {value}
    </dd>
  </div>
);
