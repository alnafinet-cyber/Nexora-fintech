import React, { useState } from 'react';
import { ExternalLink, Package, Plus } from 'lucide-react';
import { formatFriendlyDate, sanitizeHttpUrl, type OnlineDeal } from '../../lib/discountMath';

interface OnlineDealCardProps {
  deal: OnlineDeal;
  onTrackDeal: (deal: OnlineDeal) => void;
}

const STATUS_BADGES: Record<
  OnlineDeal['verificationStatus'],
  { label: string; className: string }
> = {
  verified: {
    label: 'Verified listed price',
    className:
      'border-[var(--nx-emerald)]/40 bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)]',
  },
  estimated: {
    label: 'Estimated price',
    className:
      'border-[var(--nx-warning)]/40 bg-[var(--nx-warning-soft)] text-[var(--nx-warning)]',
  },
  unverified: {
    label: 'Price unverified',
    className: 'border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-[var(--nx-text-muted)]',
  },
};

export const OnlineDealCard: React.FC<OnlineDealCardProps> = ({ deal, onTrackDeal }) => {
  const [imgBroken, setImgBroken] = useState(false);
  const badge = STATUS_BADGES[deal.verificationStatus];
  const safeProductUrl = sanitizeHttpUrl(deal.productUrl);
  const safeImageUrl = sanitizeHttpUrl(deal.imageUrl);

  return (
    <article className="flex flex-col justify-between overflow-hidden rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)]">
      <div>
        <div className="relative flex h-36 w-full items-center justify-center overflow-hidden border-b border-[var(--nx-border-subtle)] bg-[var(--nx-bg-secondary)]">
          {safeImageUrl && !imgBroken ? (
            <img
              src={safeImageUrl}
              alt={deal.name}
              referrerPolicy="no-referrer"
              onError={() => setImgBroken(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 px-3 text-center text-[var(--nx-text-muted)]">
              <Package className="h-6 w-6 opacity-55" />
              <span className="text-[11px]">No verified image</span>
            </div>
          )}
        </div>

        <div className="p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${badge.className}`}
            >
              {badge.label}
            </span>
            <span className="text-[11px] text-[var(--nx-text-muted)] truncate max-w-[140px]">
              {deal.sourceWebsite}
            </span>
          </div>

          <h4 className="text-sm font-semibold leading-snug text-[var(--nx-text)] line-clamp-2">
            {deal.name}
          </h4>

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="font-mono-num text-base font-bold text-[var(--nx-emerald)]">
                {deal.priceText}
              </span>
              {deal.originalPriceText && (
                <span className="font-mono-num text-xs text-[var(--nx-text-muted)] line-through">
                  {deal.originalPriceText}
                </span>
              )}
            </div>
            <span className="text-xs font-medium text-[var(--nx-text-secondary)] truncate max-w-[150px]">
              {deal.storeName}
            </span>
          </div>

          {deal.availability && (
            <p className="text-[11px] text-[var(--nx-text-secondary)]">{deal.availability}</p>
          )}
          <p className="text-xs leading-relaxed text-[var(--nx-text-muted)] line-clamp-2">
            {deal.notes}
          </p>
          <p className="text-[10px] text-[var(--nx-text-muted)]">
            Checked {formatFriendlyDate(deal.lastCheckedAt)}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--nx-border-subtle)] px-4 py-3">
        <button
          type="button"
          onClick={() => onTrackDeal(deal)}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--nx-border)] px-2.5 text-xs font-semibold text-[var(--nx-text)] transition-colors hover:border-[var(--nx-emerald)] hover:text-[var(--nx-emerald)]"
        >
          <Plus className="h-3.5 w-3.5" />
          Track item
        </button>

        {safeProductUrl ? (
          <a
            href={safeProductUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--nx-emerald)] hover:underline whitespace-nowrap"
          >
            View deal
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        ) : (
          <span className="text-[11px] text-[var(--nx-text-muted)]">Link unverified</span>
        )}
      </div>
    </article>
  );
};
