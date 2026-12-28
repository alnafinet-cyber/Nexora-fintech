import React from 'react';
import { ExternalLink, MapPin, Navigation, Phone, Star } from 'lucide-react';
import { sanitizeHttpUrl, type NearbyStore } from '../../lib/discountMath';

interface NearbyStoreCardProps {
  store: NearbyStore;
}

export const NearbyStoreCard: React.FC<NearbyStoreCardProps> = ({ store }) => {
  const safeDirections = sanitizeHttpUrl(store.directionsUrl);
  const safeWebsite = sanitizeHttpUrl(store.websiteUrl);

  return (
    <article className="flex flex-col justify-between rounded-xl border border-[var(--nx-border)] bg-[var(--nx-card)] p-4 gap-3">
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <h4 className="text-sm font-semibold text-[var(--nx-text)] leading-snug">
            {store.name}
          </h4>
          {store.openNow !== null && (
            <span
              className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                store.openNow
                  ? 'border-[var(--nx-emerald)]/40 bg-[var(--nx-emerald-soft)] text-[var(--nx-emerald)]'
                  : 'border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] text-[var(--nx-text-muted)]'
              }`}
            >
              {store.openNow ? 'Open now' : 'Closed'}
            </span>
          )}
        </div>

        <p className="flex items-start gap-1.5 text-xs text-[var(--nx-text-secondary)]">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--nx-emerald)]" />
          <span>{store.address}</span>
        </p>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {store.distanceKm !== null && (
            <span className="font-mono-num text-[var(--nx-text)] font-medium">
              ~{store.distanceKm.toFixed(1)} km away
            </span>
          )}
          {store.rating !== null && (
            <span className="inline-flex items-center gap-1 text-[var(--nx-text-secondary)]">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <span className="font-mono-num font-semibold text-[var(--nx-text)]">
                {store.rating.toFixed(1)}
              </span>
              {store.reviewCount !== null && (
                <span className="text-[var(--nx-text-muted)]">
                  ({store.reviewCount.toLocaleString()})
                </span>
              )}
            </span>
          )}
        </div>

        {store.phoneNumber && (
          <p className="inline-flex items-center gap-1.5 text-xs text-[var(--nx-text-muted)]">
            <Phone className="h-3.5 w-3.5 shrink-0" />
            {store.phoneNumber}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--nx-border-subtle)] pt-3 text-xs">
        {safeDirections && (
          <a
            href={safeDirections}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[var(--nx-emerald)] px-3 font-semibold text-[#080C0A] hover:bg-[var(--nx-emerald-hover)]"
          >
            <Navigation className="h-3.5 w-3.5" />
            Directions
          </a>
        )}
        {safeWebsite && (
          <a
            href={safeWebsite}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[var(--nx-emerald)] hover:underline"
          >
            Website
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </article>
  );
};
