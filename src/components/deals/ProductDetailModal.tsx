import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Battery,
  Bookmark,
  Camera,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  HardDrive,
  ImageOff,
  Info,
  Loader2,
  MemoryStick,
  MonitorSmartphone,
  ShieldCheck,
  Star,
  Store,
  Wifi,
  X,
} from 'lucide-react';
import {
  getCountryShoppingConfig,
  getRetailerSearchUrl,
} from '../../data/countryRetailers';
import {
  fetchProductDetails,
  formatDealCurrency,
  formatRelativeCheckTime,
  sanitizeSafeExternalUrl,
  sanitizeSafeMediaUrl,
  type DealListing,
  type LiveProductPageDetails,
} from '../../services/dealSearchService';
import { useLanguage } from '../../i18n';

interface ProductDetailModalProps {
  listing: DealListing | null;
  countryCode: string;
  searchedBudget: number | null;
  isSaved: boolean;
  isSaving?: boolean;
  onToggleSave: (listing: DealListing) => void;
  onClose: () => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  listing,
  countryCode,
  searchedBudget,
  isSaved,
  isSaving = false,
  onToggleSave,
  onClose,
}) => {
  const { t } = useLanguage();
  const [imgStage, setImgStage] = useState<'primary' | 'fallback' | 'failed'>('primary');
  const [liveDetails, setLiveDetails] = useState<LiveProductPageDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const primaryImageUrl = listing
    ? sanitizeSafeMediaUrl(listing.imageUrl || liveDetails?.imageUrl || '')
    : '';
  const fallbackImageUrl = listing ? sanitizeSafeMediaUrl(listing.fallbackImageUrl) : '';

  useEffect(() => {
    setImgStage(primaryImageUrl ? 'primary' : fallbackImageUrl ? 'fallback' : 'failed');
  }, [primaryImageUrl, fallbackImageUrl, listing?.id]);

  // Fetch full live product details (full specs table, live price, description, availability)
  useEffect(() => {
    if (!listing?.productUrl) {
      setLiveDetails(null);
      setDetailsLoading(false);
      return;
    }
    const controller = new AbortController();
    setLiveDetails(null);
    setDetailsLoading(true);
    void fetchProductDetails(listing.productUrl, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setLiveDetails(res);
        }
      })
      .catch(() => {
        // keep listing's existing data intact
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDetailsLoading(false);
        }
      });
    return () => controller.abort();
  }, [listing?.productUrl]);

  useEffect(() => {
    if (!listing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [listing, onClose]);

  if (!listing) return null;

  const safeProductUrl = sanitizeSafeExternalUrl(listing.productUrl);
  const activeImageUrl =
    imgStage === 'primary'
      ? primaryImageUrl
      : imgStage === 'fallback'
      ? fallbackImageUrl
      : '';

  const effectiveBrand = listing.brand || liveDetails?.brand || null;
  const effectiveCurrency = liveDetails?.currencyCode || listing.currencyCode;

  const listingPrice =
    typeof listing.currentPrice === 'number' && listing.currentPrice > 0
      ? listing.currentPrice
      : listing.originalPrice > 0
      ? listing.originalPrice
      : null;

  // Prefer verified listing price, else enrich with live product-page price!
  const currentPrice = listingPrice ?? liveDetails?.currentPrice ?? null;
  const effectiveOriginalList =
    listing.originalListPrice && currentPrice && listing.originalListPrice > currentPrice
      ? listing.originalListPrice
      : liveDetails?.originalListPrice && currentPrice && liveDetails.originalListPrice > currentPrice
      ? liveDetails.originalListPrice
      : null;

  const hasExactPrice = currentPrice !== null && currentPrice > 0;
  const hasInflatedFlag = Boolean(listing.flags?.includes('possible_inflated_price'));
  const computedDiscountPct =
    hasExactPrice && effectiveOriginalList && effectiveOriginalList > currentPrice
      ? Math.round(((effectiveOriginalList - currentPrice) / effectiveOriginalList) * 100)
      : listing.discountPercent || 0;
  const computedSavings =
    hasExactPrice && effectiveOriginalList && effectiveOriginalList > currentPrice
      ? Math.round((effectiveOriginalList - currentPrice) * 100) / 100
      : listing.savingsAmount || 0;

  const hasGenuineDiscount = Boolean(
    hasExactPrice &&
      effectiveOriginalList &&
      effectiveOriginalList > currentPrice &&
      computedDiscountPct >= 2 &&
      !hasInflatedFlag
  );

  const effectiveAvailability = listing.availability || liveDetails?.availability || null;
  const effectiveRating = listing.rating ?? liveDetails?.rating ?? null;
  const effectiveReviews = listing.reviewCount ?? liveDetails?.reviewCount ?? null;

  const status =
    listing.verificationStatus === 'verified' || (!listingPrice && liveDetails?.currentPrice)
      ? 'verified'
      : listing.verificationStatus || (hasExactPrice ? 'estimated' : 'unverified');
  const isVerified = status === 'verified';

  const specs = listing.specs || {};
  const specHighlights: Array<{ label: string; value: string; icon: React.ReactNode }> = [];
  if (specs.display) specHighlights.push({ label: 'Display', value: specs.display, icon: <MonitorSmartphone className="h-4 w-4 text-slate-400" /> });
  if (specs.processor) specHighlights.push({ label: 'Processor', value: specs.processor, icon: <Cpu className="h-4 w-4 text-slate-400" /> });
  if (specs.ram) specHighlights.push({ label: 'Memory (RAM)', value: specs.ram, icon: <MemoryStick className="h-4 w-4 text-slate-400" /> });
  if (specs.storage) specHighlights.push({ label: 'Storage', value: specs.storage, icon: <HardDrive className="h-4 w-4 text-slate-400" /> });
  if (specs.camera) specHighlights.push({ label: 'Camera', value: specs.camera, icon: <Camera className="h-4 w-4 text-slate-400" /> });
  if (specs.battery) specHighlights.push({ label: 'Battery & Charging', value: specs.battery, icon: <Battery className="h-4 w-4 text-slate-400" /> });
  if (specs.network) specHighlights.push({ label: 'Network', value: specs.network, icon: <Wifi className="h-4 w-4 text-slate-400" /> });
  if (specs.extras) specHighlights.push({ label: 'Additional Features', value: specs.extras, icon: <ShieldCheck className="h-4 w-4 text-slate-400" /> });

  const fullSpecRows = liveDetails?.specRows || [];
  const descriptionBullets = (listing.descriptionBullets || []).filter(
    (b) => b.trim().toLowerCase() !== listing.title.trim().toLowerCase()
  );

  const effectiveBudget = searchedBudget && searchedBudget > 0 ? searchedBudget : null;
  const computedBudgetDelta =
    hasExactPrice && effectiveBudget
      ? Math.round((effectiveBudget - currentPrice) * 100) / 100
      : listing.budgetDelta;
  const budgetPctUsed =
    hasExactPrice && effectiveBudget
      ? Math.min(100, Math.max(4, Math.round((currentPrice / effectiveBudget) * 100)))
      : null;

  const countryCfg = getCountryShoppingConfig(countryCode);
  const compareQuery = [effectiveBrand, listing.title.split('|')[0].split(',')[0].slice(0, 48)]
    .filter(Boolean)
    .join(' ')
    .trim();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nx-product-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-white/[0.1] bg-[#0D1117] text-white shadow-2xl sm:rounded-2xl">
        {/* Sticky Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#10141C] px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              {effectiveBrand || 'Product Details'}
            </span>
            <span className="text-slate-700">/</span>
            {hasInflatedFlag ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-amber-400">
                <AlertTriangle className="h-3 w-3" />
                Check price carefully
              </span>
            ) : isVerified ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#10B981]">
                <CheckCircle2 className="h-3 w-3" />
                Verified Price
              </span>
            ) : status === 'estimated' ? (
              <span className="text-[11px] font-medium text-slate-300">Estimated Price</span>
            ) : detailsLoading ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Loader2 className="h-3 w-3 animate-spin" />
                Checking price…
              </span>
            ) : (
              <span className="text-[11px] font-medium text-slate-400">See Price on Store</span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#090C12] text-slate-400 transition-colors hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[260px_1fr]">
            {/* Left studio image frame */}
            <div className="flex flex-col gap-3">
              <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#F4F5F7] p-5">
                {activeImageUrl && imgStage !== 'failed' ? (
                  <img
                    src={activeImageUrl}
                    alt={listing.title}
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (imgStage === 'primary' && fallbackImageUrl && fallbackImageUrl !== primaryImageUrl) {
                        setImgStage('fallback');
                      } else {
                        setImgStage('failed');
                      }
                    }}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-2 text-slate-400">
                    <ImageOff className="h-8 w-8 opacity-50" />
                    <span className="text-xs font-medium text-slate-500">{listing.shopName}</span>
                  </div>
                )}
              </div>

              {/* Store meta */}
              <div className="rounded-xl border border-white/[0.08] bg-[#10141C] p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex min-w-0 items-start gap-1.5 font-medium text-white">
                    <Store className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="break-words">{listing.shopName}</span>
                  </span>
                  {effectiveAvailability && (
                    <span
                      className={`shrink-0 font-medium ${
                        /out of stock/i.test(effectiveAvailability) ? 'text-rose-400' : 'text-[#10B981]'
                      }`}
                    >
                      {effectiveAvailability}
                    </span>
                  )}
                </div>

                {effectiveRating !== null && (
                  <div className="mt-2 flex items-center gap-1.5 text-slate-300">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    <span className="font-mono-num font-semibold text-white">
                      {effectiveRating.toFixed(1)}
                    </span>
                    {effectiveReviews !== null && effectiveReviews > 0 && (
                      <span className="font-mono-num text-slate-400">
                        ({effectiveReviews.toLocaleString('en-US')} reviews)
                      </span>
                    )}
                  </div>
                )}

                {listing.deliveryNote && (
                  <p className="mt-2 text-[11px] text-slate-400">{listing.deliveryNote}</p>
                )}

                {(liveDetails?.checkedAt || listing.lastVerifiedAt) && (
                  <div className="mt-2 flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3" />
                    <span>{formatRelativeCheckTime(liveDetails?.checkedAt || listing.lastVerifiedAt)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Right details column */}
            <div className="flex min-w-0 flex-col gap-5">
              <div>
                {effectiveBrand && (
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                    {effectiveBrand}
                  </p>
                )}
                <h2
                  id="nx-product-detail-title"
                  className="mt-1.5 text-xl font-semibold leading-snug tracking-[-0.015em] text-white sm:text-2xl"
                >
                  {listing.title}
                </h2>
              </div>

              {/* Price & Budget Fit */}
              <div className="rounded-xl border border-white/[0.08] bg-[#10141C] p-4">
                <div className="flex flex-wrap items-baseline gap-3">
                  <span
                    className={`font-mono-num text-2xl font-bold tracking-tight sm:text-3xl ${
                      hasExactPrice ? 'text-white' : 'text-lg text-slate-200'
                    }`}
                  >
                    {hasExactPrice
                      ? formatDealCurrency(currentPrice, effectiveCurrency)
                      : detailsLoading
                      ? 'Checking live price…'
                      : t('ui.deal.seePrice')}
                  </span>

                  {hasGenuineDiscount && effectiveOriginalList && (
                    <span className="font-mono-num text-sm text-slate-500 line-through">
                      {formatDealCurrency(effectiveOriginalList, effectiveCurrency)}
                    </span>
                  )}

                  {hasGenuineDiscount && computedSavings > 0 && (
                    <span className="rounded bg-[#10B981]/15 px-2 py-0.5 font-mono-num text-xs font-semibold text-[#10B981]">
                      Save {formatDealCurrency(computedSavings, effectiveCurrency)} ({computedDiscountPct}%)
                    </span>
                  )}
                </div>

                {effectiveBudget &&
                  hasExactPrice &&
                  computedBudgetDelta !== null &&
                  computedBudgetDelta !== undefined && (
                    <div className="mt-3.5 border-t border-white/[0.06] pt-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-400">
                          Against your {formatDealCurrency(effectiveBudget, effectiveCurrency)} budget
                        </span>
                        <span
                          className={`font-mono-num font-semibold ${
                            computedBudgetDelta >= 0 ? 'text-[#10B981]' : 'text-amber-400'
                          }`}
                        >
                          {computedBudgetDelta > 0
                            ? `${formatDealCurrency(computedBudgetDelta, effectiveCurrency)} left over`
                            : computedBudgetDelta === 0
                            ? 'Exact budget match'
                            : `${formatDealCurrency(Math.abs(computedBudgetDelta), effectiveCurrency)} over budget`}
                        </span>
                      </div>
                      {budgetPctUsed !== null && (
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                          <div
                            className={`h-full rounded-full transition-all ${
                              computedBudgetDelta >= 0 ? 'bg-[#10B981]' : 'bg-amber-400'
                            }`}
                            style={{ width: `${budgetPctUsed}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )}

                {hasInflatedFlag && (
                  <p className="mt-2.5 flex items-start gap-1.5 text-[11px] text-amber-300">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    The listed discount is unusually steep. Confirm final checkout price and warranty directly on {listing.shopName}.
                  </p>
                )}
              </div>

              {/* Why this product at this price */}
              {listing.whyThisPrice && (
                <div className="rounded-xl border border-white/[0.08] bg-[#10141C] p-4">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-300">
                    <Info className="h-3.5 w-3.5 text-[#10B981]" />
                    Why this product at this price
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    {listing.whyThisPrice}
                  </p>
                </div>
              )}

              {/* Live overview description (from retailer page) */}
              {liveDetails?.description && (
                <div className="rounded-xl border border-white/[0.08] bg-[#10141C] p-4">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    Overview
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    {liveDetails.description}
                  </p>
                </div>
              )}

              {/* Key Hardware Highlights */}
              {specHighlights.length > 0 && (
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    Key Highlights
                  </h3>
                  <dl className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {specHighlights.map((row) => (
                      <div
                        key={row.label}
                        className="flex items-start gap-2.5 rounded-lg border border-white/[0.07] bg-[#10141C] px-3 py-2.5"
                      >
                        <span className="mt-0.5 shrink-0">{row.icon}</span>
                        <div className="min-w-0">
                          <dt className="text-[10px] font-medium uppercase tracking-[0.08em] text-slate-500">
                            {row.label}
                          </dt>
                          <dd className="mt-0.5 text-xs font-medium leading-snug text-slate-100">
                            {row.value}
                          </dd>
                        </div>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {/* Full Live Specifications Table (fetched from retailer page) */}
              {(detailsLoading || fullSpecRows.length > 0) && (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      Full Specifications
                    </h3>
                    {detailsLoading && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Loader2 className="h-3 w-3 animate-spin text-[#10B981]" />
                        Loading full details…
                      </span>
                    )}
                  </div>

                  {fullSpecRows.length > 0 ? (
                    <div className="mt-2.5 overflow-hidden rounded-xl border border-white/[0.08] bg-[#10141C]">
                      <table className="w-full text-left text-xs">
                        <tbody className="divide-y divide-white/[0.06]">
                          {fullSpecRows.map((row) => (
                            <tr key={row.label}>
                              <th className="w-[38%] px-3.5 py-2.5 font-medium text-slate-400 align-top">
                                {row.label}
                              </th>
                              <td className="px-3.5 py-2.5 text-slate-100 align-top">
                                {row.value}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </div>
              )}

              {/* Store Description Bullets (Daraz / Star Tech bullets) */}
              {descriptionBullets.length > 0 && fullSpecRows.length === 0 && (
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                    Product Details
                  </h3>
                  <ul className="mt-2.5 space-y-1.5 rounded-xl border border-white/[0.08] bg-[#10141C] p-4 text-xs text-slate-300">
                    {descriptionBullets.map((bullet, i) => (
                      <li key={i} className="flex items-start gap-2 leading-relaxed">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#10B981]" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!detailsLoading &&
                specHighlights.length === 0 &&
                fullSpecRows.length === 0 &&
                descriptionBullets.length === 0 &&
                !liveDetails?.description && (
                  <p className="rounded-lg border border-white/[0.07] bg-[#10141C] px-3.5 py-3 text-xs text-slate-400">
                    Open the store page below for complete technical specifications and warranty options.
                  </p>
                )}

              {/* Primary actions */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {safeProductUrl ? (
                  <a
                    href={safeProductUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#10B981] px-5 text-sm font-semibold text-[#06110D] transition-colors hover:bg-[#34D399]"
                  >
                    <span>Open at {listing.shopName}</span>
                    <ExternalLink className="h-4 w-4 shrink-0" />
                  </a>
                ) : (
                  <span className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-white/[0.08] bg-[#10141C] px-4 text-xs text-slate-500">
                    {t('ui.deal.linkUnavailable')}
                  </span>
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
                  className={`inline-flex h-11 items-center justify-center gap-2 rounded-lg border px-4 text-xs font-semibold transition-colors disabled:opacity-60 ${
                    isSaved
                      ? 'border-[#10B981]/60 bg-[#10B981]/10 text-[#10B981]'
                      : 'border-white/[0.12] bg-[#10141C] text-slate-200 hover:border-white/30 hover:text-white'
                  }`}
                >
                  <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
                  <span>{isSaved ? 'Saved' : 'Save'}</span>
                </button>
              </div>

              {/* Compare across local stores */}
              <div className="border-t border-white/[0.08] pt-4">
                <p className="text-[11px] font-medium text-slate-400">
                  Compare prices on other {countryCfg.countryName} stores:
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {countryCfg.retailers.map((ret) => (
                    <a
                      key={ret.id}
                      href={getRetailerSearchUrl(ret, compareQuery)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#10141C] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
                    >
                      <span>{ret.shortLabel}</span>
                      <ExternalLink className="h-3 w-3 opacity-70" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
