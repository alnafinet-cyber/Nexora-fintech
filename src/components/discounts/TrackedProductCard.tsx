import React, { useState } from 'react';
import {
  Check,
  Edit3,
  ExternalLink,
  MapPin,
  Package,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  calculateDiscountMetrics,
  formatFriendlyDate,
  parseRequiredNumber,
  sanitizeHttpUrl,
  type TrackedDiscount,
} from '../../lib/discountMath';
import { formatMoney } from '../../lib/money';

interface TrackedProductCardProps {
  item: TrackedDiscount;
  defaultCurrencyCode: string;
  onUpdatePrice: (id: string, newPrice: number) => Promise<void>;
  onRefreshPrice: (item: TrackedDiscount) => Promise<{ updated: boolean; message: string }>;
  onDelete: (id: string) => Promise<void>;
}

export const TrackedProductCard: React.FC<TrackedProductCardProps> = ({
  item,
  defaultCurrencyCode,
  onUpdatePrice,
  onRefreshPrice,
  onDelete,
}) => {
  const [imgBroken, setImgBroken] = useState(false);
  const [editing, setEditing] = useState(false);
  const [priceDraft, setPriceDraft] = useState(String(item.currentPrice));
  const [priceError, setPriceError] = useState('');
  const [savingPrice, setSavingPrice] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const [refreshNote, setRefreshNote] = useState<string | null>(null);

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const currency = item.currencyCode || defaultCurrencyCode || 'USD';
  const metrics = calculateDiscountMetrics({
    originalPrice: item.originalPrice,
    currentPrice: item.currentPrice,
    targetBudget: item.targetBudget,
  });
  const safeUrl = sanitizeHttpUrl(item.storeUrl);
  const safeImg = sanitizeHttpUrl(item.imageUrl);

  const budgetDiff =
    Number.isFinite(item.currentPrice) && Number.isFinite(item.targetBudget)
      ? Math.round((item.currentPrice - item.targetBudget) * 100) / 100
      : null;

  const handleSavePrice = async (e: React.FormEvent) => {
    e.preventDefault();
    setPriceError('');
    const num = parseRequiredNumber(priceDraft, { allowZero: true, min: 0 });
    if (num === null) {
      setPriceError('Enter a valid price (0 or greater).');
      return;
    }
    setSavingPrice(true);
    try {
      await onUpdatePrice(item.id, num);
      setEditing(false);
    } catch {
      setPriceError('Could not update price right now. Please try again.');
    } finally {
      setSavingPrice(false);
    }
  };

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshNote(null);
    try {
      const res = await onRefreshPrice(item);
      setRefreshNote(res.message);
    } finally {
      setRefreshing(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(item.id);
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  };

  return (
    <article className="flex flex-col justify-between overflow-hidden rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)]">
      <div>
        {/* Product Image / Fallback */}
        <div className="relative flex h-36 w-full items-center justify-center overflow-hidden border-b border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)]">
          {safeImg && !imgBroken ? (
            <img
              src={safeImg}
              alt={item.name}
              referrerPolicy="no-referrer"
              onError={() => setImgBroken(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-[var(--nx-text-muted)]">
              <Package className="h-6 w-6 opacity-55" />
              <span className="text-[11px]">{item.category}</span>
            </div>
          )}

          {metrics.discountPercent !== null && metrics.discountPercent > 0 && (
            <span className="font-mono-num absolute right-2.5 top-2.5 rounded-md border border-[var(--nx-emerald)]/40 bg-[#080C0A]/85 px-2 py-0.5 text-[11px] font-bold text-[#00C982]">
              -{metrics.discountPercent}%
            </span>
          )}
        </div>

        <div className="p-4 space-y-3">
          {/* Status & Source Label */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                metrics.targetMet
                  ? 'border-[var(--nx-emerald)]/45 bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)]'
                  : 'border-[var(--nx-warning)]/40 bg-[var(--nx-warning-soft)] text-[var(--nx-warning)]'
              }`}
            >
              {metrics.targetMet ? 'Target Met' : 'Above Target'}
            </span>
            <span className="text-[11px] font-medium text-[var(--nx-text-muted)] truncate max-w-[140px]">
              {safeUrl ? 'Store linked' : 'Unverified entry'}
            </span>
          </div>

          <h3 className="text-sm font-semibold leading-snug text-[var(--nx-text)] line-clamp-2">
            {item.name}
          </h3>

          {/* Pricing Block */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-mono-num text-lg font-bold text-[var(--nx-emerald)]">
                {formatMoney(item.currentPrice, currency)}
              </span>
              {item.originalPrice > item.currentPrice && (
                <span className="font-mono-num text-xs text-[var(--nx-text-muted)] line-through">
                  {formatMoney(item.originalPrice, currency)}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--nx-text-secondary)]">
              <span>
                Target:{' '}
                <strong className="font-mono-num text-[var(--nx-text)]">
                  {formatMoney(item.targetBudget, currency)}
                </strong>
              </span>
              <span>
                Quality:{' '}
                <strong className="font-mono-num text-[var(--nx-text)]">
                  {item.qualityScore}/10
                </strong>
              </span>
            </div>

            {/* Budget difference */}
            {budgetDiff !== null && (
              <p
                className={`text-xs font-medium ${
                  budgetDiff <= 0 ? 'text-[var(--nx-emerald)]' : 'text-[var(--nx-warning)]'
                }`}
              >
                {budgetDiff < 0
                  ? `${formatMoney(Math.abs(budgetDiff), currency)} under target`
                  : budgetDiff === 0
                  ? 'Matches your target budget'
                  : `${formatMoney(budgetDiff, currency)} above target`}
              </p>
            )}

            {metrics.savingsAmount !== null && metrics.savingsAmount > 0 && (
              <p className="text-xs text-[var(--nx-text-secondary)]">
                Discount savings:{' '}
                <span className="font-mono-num font-semibold text-[var(--nx-emerald)]">
                  {formatMoney(metrics.savingsAmount, currency)}
                </span>
                {metrics.discountPercent !== null ? ` (${metrics.discountPercent}% off)` : ''}
              </p>
            )}
          </div>

          {/* Store / Location */}
          {(item.storeName || item.location || safeUrl) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--nx-text-muted)]">
              {item.storeName && (
                <span className="truncate max-w-[150px] font-medium text-[var(--nx-text-secondary)]">
                  {item.storeName}
                </span>
              )}
              {item.location && (
                <span className="inline-flex items-center gap-1 truncate max-w-[150px]">
                  <MapPin className="h-3 w-3 shrink-0" />
                  {item.location}
                </span>
              )}
              {safeUrl && (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--nx-emerald)] hover:underline"
                >
                  Open store
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}

          <p className="text-[10px] text-[var(--nx-text-muted)]">
            Updated {formatFriendlyDate(item.lastUpdated)}
          </p>

          {refreshNote && (
            <p className="rounded-md border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-2.5 py-1.5 text-[11px] text-[var(--nx-text-secondary)]">
              {refreshNote}
            </p>
          )}

          {/* Inline Price Update Form */}
          {editing && (
            <form
              onSubmit={handleSavePrice}
              className="rounded-lg border border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] p-2.5 space-y-2"
            >
              <label
                htmlFor={`upd-${item.id}`}
                className="block text-[11px] font-semibold text-[var(--nx-text)]"
              >
                New current price ({currency})
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id={`upd-${item.id}`}
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={priceDraft}
                  onChange={(e) => setPriceDraft(e.target.value)}
                  className="font-mono-num min-h-[36px] flex-1 min-w-0 rounded-md border border-[var(--nx-border)] bg-[var(--nx-card)] px-2.5 text-xs text-[var(--nx-text)]"
                />
                <button
                  type="submit"
                  disabled={savingPrice}
                  aria-label="Confirm price update"
                  className="inline-flex min-h-[36px] items-center justify-center rounded-md bg-[var(--nx-emerald)] px-2.5 text-[#080C0A] hover:bg-[var(--nx-emerald-hover)] disabled:opacity-60"
                >
                  <Check className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setPriceDraft(String(item.currentPrice));
                    setPriceError('');
                  }}
                  aria-label="Cancel price update"
                  className="inline-flex min-h-[36px] items-center justify-center rounded-md border border-[var(--nx-border)] px-2.5 text-[var(--nx-text-secondary)] hover:text-[var(--nx-text)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {priceError && (
                <p className="text-[11px] text-[var(--nx-error)]">{priceError}</p>
              )}
            </form>
          )}

          {/* Delete Confirmation (in-card) */}
          {confirmingDelete && (
            <div className="rounded-lg border border-[var(--nx-error)]/40 bg-[var(--nx-error-soft)] p-2.5 text-xs space-y-2">
              <p className="font-medium text-[var(--nx-text)]">
                Remove this tracked product?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="min-h-[32px] rounded-md bg-[var(--nx-error)] px-3 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                >
                  {deleting ? 'Removing…' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="min-h-[32px] rounded-md border border-[var(--nx-border)] bg-[var(--nx-card)] px-3 text-[11px] font-medium text-[var(--nx-text)]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Unified Compact Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--nx-border-subtle)] px-4 py-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setEditing((prev) => !prev);
              setPriceDraft(String(item.currentPrice));
              setConfirmingDelete(false);
            }}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--nx-border)] px-2.5 text-[11px] font-semibold text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] hover:text-[var(--nx-emerald)]"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Update price
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            aria-label="Check latest price"
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--nx-border)] px-2.5 text-[11px] font-medium text-[var(--nx-text-secondary)] transition-colors hover:border-[var(--nx-emerald)] hover:text-[var(--nx-emerald)] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Checking…' : 'Check price'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setConfirmingDelete((prev) => !prev);
            setEditing(false);
          }}
          aria-label="Remove tracked product"
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--nx-border)] px-2.5 text-[11px] font-semibold text-[var(--nx-error)] transition-colors hover:border-[var(--nx-error)] hover:bg-[var(--nx-error-soft)]"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Remove
        </button>
      </div>
    </article>
  );
};
