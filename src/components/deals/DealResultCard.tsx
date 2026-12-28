import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  ImageOff,
  Loader2,
  Star,
  Store,
} from 'lucide-react';
import {
  formatDealCurrency,
  formatRelativeCheckTime,
  sanitizeSafeExternalUrl,
  sanitizeSafeMediaUrl,
  type DealListing,
} from '../../services/dealSearchService';
import { useLanguage } from '../../i18n';
import { translateDynamicTexts } from '../../services/translationService';

interface DealResultCardProps {
  listing: DealListing;
  isSaved: boolean;
  isSaving?: boolean;
  onToggleSave: (listing: DealListing) => void;
  onInspectDetails?: (listing: DealListing) => void;
}

export const DealResultCard: React.FC<DealResultCardProps> = ({
  listing,
  isSaved,
  isSaving = false,
  onToggleSave,
  onInspectDetails,
}) => {
  const { t, language, languageInfo } = useLanguage();
  const safeProductUrl = sanitizeSafeExternalUrl(listing.productUrl);
  const primaryImageUrl = sanitizeSafeMediaUrl(listing.imageUrl);
  const fallbackImageUrl = sanitizeSafeMediaUrl(listing.fallbackImageUrl);

  const [imgStage, setImgStage] = useState<'primary' | 'fallback' | 'failed'>('primary');
  const [translatedTitle, setTranslatedTitle] = useState<string | null>(null);
  const [showTranslatedTitle, setShowTranslatedTitle] = useState(false);
  const [translatingTitle, setTranslatingTitle] = useState(false);
  const [translateNotice, setTranslateNotice] = useState('');

  useEffect(() => {
    setImgStage(primaryImageUrl ? 'primary' : fallbackImageUrl ? 'fallback' : 'failed');
  }, [primaryImageUrl, fallbackImageUrl]);

  useEffect(() => {
    setTranslatedTitle(null);
    setShowTranslatedTitle(false);
    setTranslateNotice('');
  }, [listing.id, listing.title, language]);

  const handleToggleTitleTranslation = async () => {
    if (language === 'en') return;
    setTranslateNotice('');
    if (translatedTitle !== null) {
      setShowTranslatedTitle((prev) => !prev);
      return;
    }
    setTranslatingTitle(true);
    try {
      const res = await translateDynamicTexts({
        texts: [listing.title],
        targetLanguage: language,
      });
      const item = res.items[0];
      if (item && !item.fallback && item.translatedText) {
        setTranslatedTitle(item.translatedText);
        setShowTranslatedTitle(true);
      } else {
        setTranslateNotice(t('ui.learn.apiKeyNeeded'));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const isAuthError =
        msg.includes('sign in') ||
        msg.includes('authentication') ||
        msg.includes('unauthorized') ||
        msg.includes('session');
      setTranslateNotice(
        isAuthError ? t('ui.learn.signInToTranslate') : t('ui.learn.apiKeyNeeded')
      );
    } finally {
      setTranslatingTitle(false);
    }
  };

  const activeImageUrl =
    imgStage === 'primary'
      ? primaryImageUrl
      : imgStage === 'fallback'
      ? fallbackImageUrl
      : '';

  const handleImageError = () => {
    if (imgStage === 'primary' && fallbackImageUrl && fallbackImageUrl !== primaryImageUrl) {
      setImgStage('fallback');
    } else {
      setImgStage('failed');
    }
  };

  const currentPrice =
    typeof listing.currentPrice === 'number' && listing.currentPrice > 0
      ? listing.currentPrice
      : listing.originalPrice > 0
      ? listing.originalPrice
      : null;

  const hasExactPrice = currentPrice !== null && currentPrice > 0;
  const priceText = hasExactPrice
    ? listing.priceDisplay || formatDealCurrency(currentPrice, listing.currencyCode)
    : t('ui.deal.seePrice');

  const hasInflatedFlag = Boolean(listing.flags?.includes('possible_inflated_price'));
  const hasGenuineDiscount =
    hasExactPrice &&
    typeof listing.originalListPrice === 'number' &&
    listing.originalListPrice > currentPrice &&
    typeof listing.discountPercent === 'number' &&
    listing.discountPercent >= 2 &&
    !hasInflatedFlag;

  const status = listing.verificationStatus || (hasExactPrice ? 'estimated' : 'unverified');
  const isVerified = status === 'verified';

  const formattedReviews =
    listing.reviewCount !== null && listing.reviewCount > 0
      ? listing.reviewCount >= 1000
        ? `${(listing.reviewCount / 1000).toFixed(listing.reviewCount >= 10000 ? 0 : 1)}k`
        : String(listing.reviewCount)
      : null;

  const specSummary =
    (listing.highlights || []).slice(0, 3).join(' · ') ||
    (listing.descriptionBullets || []).find(
      (b) => b.length >= 8 && b.length <= 72 && b.toLowerCase() !== listing.title.toLowerCase()
    ) ||
    '';

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#10141C] transition-colors duration-200 hover:border-white/[0.2]">
      {/* Studio padded product image frame */}
      <button
        type="button"
        onClick={() => onInspectDetails?.(listing)}
        className="relative flex aspect-[4/3] w-full shrink-0 items-center justify-center overflow-hidden border-b border-white/[0.06] bg-[#F4F5F7] p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#10B981]"
        aria-label={`View details for ${listing.title}`}
      >
        {activeImageUrl && imgStage !== 'failed' ? (
          <img
            src={activeImageUrl}
            alt={listing.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={handleImageError}
            className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400">
            <ImageOff className="h-6 w-6 opacity-50" />
            <span className="max-w-full truncate px-3 text-center text-[11px] font-medium text-slate-500">
              {listing.shopName}
            </span>
          </div>
        )}

        {hasGenuineDiscount && (
          <span className="absolute left-3 top-3 rounded bg-[#10B981] px-2 py-0.5 font-mono-num text-[11px] font-bold text-[#06110D] shadow-sm">
            -{listing.discountPercent}%
          </span>
        )}
      </button>

      {/* Editorial body */}
      <div className="flex flex-1 flex-col p-4">
        {/* Brand kicker + honest status */}
        <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.1em]">
          <span className="truncate text-slate-400">
            {listing.brand || listing.shopName}
          </span>
          {hasInflatedFlag ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-amber-400">
              <AlertTriangle className="h-3 w-3" />
              Check Price
            </span>
          ) : isVerified ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-[#10B981]">
              <CheckCircle2 className="h-3 w-3" />
              Verified
            </span>
          ) : status === 'estimated' ? (
            <span className="shrink-0 text-slate-300">Estimated</span>
          ) : (
            <span className="shrink-0 text-slate-500">Price on Site</span>
          )}
        </div>

        {/* Title + optional language translate button */}
        <div className="mt-1.5 flex min-h-[2.6rem] items-start gap-1.5">
          <button
            type="button"
            onClick={() => onInspectDetails?.(listing)}
            className="flex-1 text-left focus-visible:outline-none focus-visible:underline"
          >
            <h3 className="overflow-hidden text-[14px] font-semibold leading-snug tracking-[-0.01em] text-white line-clamp-2 group-hover:text-slate-100">
              {showTranslatedTitle && translatedTitle ? translatedTitle : listing.title}
            </h3>
          </button>
          {language !== 'en' && (
            <button
              type="button"
              onClick={() => void handleToggleTitleTranslation()}
              disabled={translatingTitle}
              title={
                showTranslatedTitle
                  ? t('ui.deal.showOriginalTitle')
                  : t('ui.deal.translateTitleTo', { language: languageInfo.nativeName })
              }
              aria-label={
                showTranslatedTitle
                  ? t('ui.deal.showOriginalTitle')
                  : t('ui.deal.translateTitleTo', { language: languageInfo.nativeName })
              }
              className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors ${
                showTranslatedTitle
                  ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                  : 'border-white/[0.1] text-slate-400 hover:border-white/25 hover:text-white'
              }`}
            >
              {translatingTitle ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Globe className="h-3 w-3" />
              )}
            </button>
          )}
        </div>

        {translateNotice && (
          <p className="mt-1 text-[10px] leading-tight text-amber-300" role="status">
            {translateNotice}
          </p>
        )}

        {/* Concise real hardware highlights */}
        {specSummary && (
          <p className="mt-2 truncate text-[11px] font-medium text-slate-300">
            {specSummary}
          </p>
        )}

        {/* Short factual rationale */}
        {listing.whyThisPrice && (
          <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
            {listing.whyThisPrice}
          </p>
        )}

        {/* Price + budget fit + merchant anchored at bottom */}
        <div className="mt-auto pt-3.5">
          <div className="flex flex-wrap items-baseline gap-2">
            <span
              className={`font-mono-num font-bold tracking-tight ${
                hasExactPrice ? 'text-lg text-white' : 'text-sm text-slate-200'
              }`}
            >
              {priceText}
            </span>
            {hasGenuineDiscount && listing.originalListPrice && (
              <span className="font-mono-num text-xs text-slate-500 line-through">
                {formatDealCurrency(listing.originalListPrice, listing.currencyCode)}
              </span>
            )}
          </div>

          {hasExactPrice && typeof listing.budgetDelta === 'number' && listing.budgetDelta >= 0 && (
            <p className="mt-0.5 font-mono-num text-[11px] font-medium text-[#10B981]">
              {listing.budgetDelta > 0
                ? `${formatDealCurrency(listing.budgetDelta, listing.currencyCode)} under budget`
                : 'Exact budget match'}
            </p>
          )}

          {/* Retailer, rating & last checked */}
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-[11px] text-slate-400">
            <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
              <Store className="h-3 w-3 shrink-0 text-slate-500" />
              <span className="truncate font-medium text-slate-300">{listing.shopName}</span>
            </span>
            {listing.rating !== null ? (
              <span className="inline-flex shrink-0 items-center gap-1">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                <span className="font-mono-num font-semibold text-slate-200">
                  {listing.rating.toFixed(1)}
                </span>
                {formattedReviews && <span className="font-mono-num text-slate-500">({formattedReviews})</span>}
              </span>
            ) : listing.lastVerifiedAt ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-slate-500">
                <Clock className="h-2.5 w-2.5" />
                <span>{formatRelativeCheckTime(listing.lastVerifiedAt).replace('Checked ', '')}</span>
              </span>
            ) : null}
          </div>

          {/* Actions row */}
          <div className="mt-3 flex items-center gap-2">
            {onInspectDetails ? (
              <button
                type="button"
                onClick={() => onInspectDetails(listing)}
                className="inline-flex h-9 flex-1 items-center justify-center rounded-lg bg-[#10B981] px-3 text-xs font-semibold text-[#06110D] transition-colors hover:bg-[#34D399] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
              >
                Details
              </button>
            ) : safeProductUrl ? (
              <a
                href={safeProductUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#10B981] px-3 text-xs font-semibold text-[#06110D] transition-colors hover:bg-[#34D399]"
              >
                <span>{t('ui.deal.viewShop')}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            ) : null}

            {onInspectDetails && safeProductUrl && (
              <a
                href={safeProductUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={`Open at ${listing.shopName}`}
                aria-label={`Open at ${listing.shopName}`}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-[#090C12] text-slate-300 transition-colors hover:border-white/25 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={() =>
                onToggleSave(
                  activeImageUrl && activeImageUrl !== listing.imageUrl
                    ? { ...listing, imageUrl: activeImageUrl }
                    : listing
                )
              }
              disabled={isSaving}
              aria-pressed={isSaved}
              aria-label={isSaved ? t('discount.removeDeal') : t('discount.saveDeal')}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] disabled:opacity-60 ${
                isSaved
                  ? 'border-[#10B981]/60 bg-[#10B981]/10 text-[#10B981]'
                  : 'border-white/[0.1] bg-[#090C12] text-slate-400 hover:border-white/25 hover:text-white'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
