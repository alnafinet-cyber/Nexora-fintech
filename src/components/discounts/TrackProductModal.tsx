import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  DISCOUNT_CATEGORIES,
  QUALITY_SCORE_OPTIONS,
  calculateDiscountMetrics,
  mapValidationMessage,
  parseRequiredNumber,
  sanitizeHttpUrl,
  type TrackedDiscountInput,
} from '../../lib/discountMath';
import { formatMoney } from '../../lib/money';

interface TrackProductModalProps {
  open: boolean;
  currencyCode: string;
  currencySymbol: string;
  initialValues?: Partial<TrackedDiscountInput>;
  onClose: () => void;
  onSave: (input: TrackedDiscountInput) => Promise<void>;
}

export const TrackProductModal: React.FC<TrackProductModalProps> = ({
  open,
  currencyCode,
  currencySymbol,
  initialValues,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(DISCOUNT_CATEGORIES[0]);
  const [originalPrice, setOriginalPrice] = useState('');
  const [currentPrice, setCurrentPrice] = useState('');
  const [targetBudget, setTargetBudget] = useState('');
  const [qualityScore, setQualityScore] = useState('7');
  const [storeName, setStoreName] = useState('');
  const [storeUrl, setStoreUrl] = useState('');
  const [location, setLocation] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(initialValues?.name || '');
    setCategory(initialValues?.category || DISCOUNT_CATEGORIES[0]);
    setOriginalPrice(
      initialValues?.originalPrice !== undefined && initialValues.originalPrice > 0
        ? String(initialValues.originalPrice)
        : ''
    );
    setCurrentPrice(
      initialValues?.currentPrice !== undefined && initialValues.currentPrice >= 0
        ? String(initialValues.currentPrice)
        : ''
    );
    setTargetBudget(
      initialValues?.targetBudget !== undefined && initialValues.targetBudget >= 0
        ? String(initialValues.targetBudget)
        : ''
    );
    setQualityScore(
      initialValues?.qualityScore !== undefined ? String(initialValues.qualityScore) : '7'
    );
    setStoreName(initialValues?.storeName || '');
    setStoreUrl(initialValues?.storeUrl || '');
    setLocation(initialValues?.location || '');
    setImageUrl(initialValues?.imageUrl || '');
    setError('');
  }, [open, initialValues]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const previewOrig = parseRequiredNumber(originalPrice, { allowZero: false });
  const previewCurr = parseRequiredNumber(currentPrice, { allowZero: true });
  const previewTarget = parseRequiredNumber(targetBudget, { allowZero: true });
  const previewMetrics =
    previewOrig !== null && previewCurr !== null && previewTarget !== null
      ? calculateDiscountMetrics({
          originalPrice: previewOrig,
          currentPrice: previewCurr,
          targetBudget: previewTarget,
        })
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter a product name.');
      return;
    }
    const origNum = parseRequiredNumber(originalPrice, { allowZero: false, min: 0.01 });
    const currNum = parseRequiredNumber(currentPrice, { allowZero: true, min: 0 });
    const targetNum = parseRequiredNumber(targetBudget, { allowZero: true, min: 0 });
    const qualNum = parseRequiredNumber(qualityScore, { allowZero: false, min: 1, max: 10 });

    if (origNum === null) {
      setError('Please enter a valid original price greater than 0.');
      return;
    }
    if (currNum === null) {
      setError('Please enter a valid current price.');
      return;
    }
    if (targetNum === null) {
      setError('Please enter a valid target budget.');
      return;
    }
    if (qualNum === null) {
      setError('Please select a quality score between 1 and 10.');
      return;
    }

    const rawUrl = storeUrl.trim();
    const safeUrl = rawUrl ? sanitizeHttpUrl(rawUrl) : '';
    if (rawUrl && !safeUrl) {
      setError('Please enter a valid website link starting with https:// or http://.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave({
        name: trimmedName,
        category,
        originalPrice: origNum,
        currentPrice: currNum,
        targetBudget: targetNum,
        qualityScore: qualNum,
        storeName: storeName.trim() || undefined,
        storeUrl: safeUrl || undefined,
        location: location.trim() || undefined,
        currencyCode,
        imageUrl: sanitizeHttpUrl(imageUrl) || undefined,
      });
      onClose();
    } catch (err) {
      setError(mapValidationMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="track-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="relative flex max-h-[92vh] w-full flex-col rounded-t-2xl border border-[var(--nx-border)] bg-[var(--nx-card)] sm:max-w-lg sm:rounded-xl">
        <div className="flex items-center justify-between border-b border-[var(--nx-border-subtle)] px-5 py-4">
          <h2 id="track-modal-title" className="text-base font-bold text-[var(--nx-text)]">
            Track New Item
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[var(--nx-text-secondary)] hover:bg-[var(--nx-bg-secondary)] hover:text-[var(--nx-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--nx-error)] bg-[var(--nx-error-soft)] px-3.5 py-2.5 text-xs text-[var(--nx-error)]"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="tm-name"
              className="mb-1 block text-xs font-semibold text-[var(--nx-text)]"
            >
              Product name *
            </label>
            <input
              id="tm-name"
              type="text"
              required
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sony WH-1000XM5 Headphones"
              className="min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3.5 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)] focus:border-[var(--nx-emerald)] focus:outline-none focus:ring-1 focus:ring-[var(--nx-emerald)]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="tm-category"
                className="mb-1 block text-xs font-semibold text-[var(--nx-text)]"
              >
                Category *
              </label>
              <select
                id="tm-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)]"
              >
                {DISCOUNT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="tm-quality"
                className="mb-1 block text-xs font-semibold text-[var(--nx-text)]"
              >
                Minimum quality *
              </label>
              <select
                id="tm-quality"
                value={qualityScore}
                onChange={(e) => setQualityScore(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)]"
              >
                {QUALITY_SCORE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={String(opt.value)}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
            <div>
              <label
                htmlFor="tm-orig"
                className="mb-1 block text-xs font-semibold text-[var(--nx-text)]"
              >
                Original price *
              </label>
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-2.5 text-[11px] font-semibold text-[var(--nx-text-muted)]">
                  {currencySymbol}
                </span>
                <input
                  id="tm-orig"
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="0.00"
                  className="font-mono-num min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] pl-8 pr-2.5 text-sm text-[var(--nx-text)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="tm-curr"
                className="mb-1 block text-xs font-semibold text-[var(--nx-text)]"
              >
                Current price *
              </label>
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-2.5 text-[11px] font-semibold text-[var(--nx-text-muted)]">
                  {currencySymbol}
                </span>
                <input
                  id="tm-curr"
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={currentPrice}
                  onChange={(e) => setCurrentPrice(e.target.value)}
                  placeholder="0.00"
                  className="font-mono-num min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] pl-8 pr-2.5 text-sm text-[var(--nx-text)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="tm-target"
                className="mb-1 block text-xs font-semibold text-[var(--nx-text)]"
              >
                Target budget *
              </label>
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-2.5 text-[11px] font-semibold text-[var(--nx-text-muted)]">
                  {currencySymbol}
                </span>
                <input
                  id="tm-target"
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={targetBudget}
                  onChange={(e) => setTargetBudget(e.target.value)}
                  placeholder="0.00"
                  className="font-mono-num min-h-[44px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] pl-8 pr-2.5 text-sm text-[var(--nx-text)]"
                />
              </div>
            </div>
          </div>

          {/* Live Smart Discount Calculator Preview */}
          {previewMetrics && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3.5 py-2.5 text-xs">
              <div className="space-x-3">
                <span className="font-mono-num font-semibold text-[var(--nx-text)]">
                  {previewMetrics.discountPercent !== null
                    ? `${previewMetrics.discountPercent}% off`
                    : '—'}
                </span>
                {previewMetrics.savingsAmount !== null && previewMetrics.savingsAmount > 0 && (
                  <span className="text-[var(--nx-emerald)]">
                    Save {formatMoney(previewMetrics.savingsAmount, currencyCode)}
                  </span>
                )}
              </div>
              <span
                className={`font-bold uppercase tracking-wide ${
                  previewMetrics.targetMet
                    ? 'text-[var(--nx-emerald)]'
                    : 'text-[var(--nx-warning)]'
                }`}
              >
                {previewMetrics.targetStatus}
              </span>
            </div>
          )}

          {/* Optional Fields */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="tm-store"
                className="mb-1 block text-xs font-medium text-[var(--nx-text-secondary)]"
              >
                Store name (optional)
              </label>
              <input
                id="tm-store"
                type="text"
                maxLength={120}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="e.g. Best Buy, Daraz"
                className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)]"
              />
            </div>

            <div>
              <label
                htmlFor="tm-loc"
                className="mb-1 block text-xs font-medium text-[var(--nx-text-secondary)]"
              >
                Location (optional)
              </label>
              <input
                id="tm-loc"
                type="text"
                maxLength={160}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="City or area"
                className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="tm-url"
              className="mb-1 block text-xs font-medium text-[var(--nx-text-secondary)]"
            >
              Store URL (optional)
            </label>
            <input
              id="tm-url"
              type="url"
              maxLength={1000}
              value={storeUrl}
              onChange={(e) => setStoreUrl(e.target.value)}
              placeholder="https://example.com/product"
              className="min-h-[42px] w-full rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-3 text-sm text-[var(--nx-text)] placeholder:text-[var(--nx-text-muted)]"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-[var(--nx-border)] px-4 text-sm font-medium text-[var(--nx-text)] hover:bg-[var(--nx-bg-secondary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-lg bg-[var(--nx-emerald)] px-5 text-sm font-semibold text-[#080C0A] hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60"
            >
              {submitting ? 'Saving…' : 'Save item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
