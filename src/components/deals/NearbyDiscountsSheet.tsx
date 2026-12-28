import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Star,
  Store,
  X,
} from 'lucide-react';
import {
  formatRelativeCheckTime,
  locateUserArea,
  sanitizeSafeExternalUrl,
  searchNearbyDiscounts,
  type NearbyStoreItem,
} from '../../services/dealSearchService';
import { isAbortOrCancelError } from '../../lib/api';

interface NearbyDiscountsSheetProps {
  open: boolean;
  onClose: () => void;
  countryCode: string;
  countryName: string;
  initialQuery?: string;
}

const NEARBY_CATEGORIES = [
  'All',
  'Shopping Malls',
  'Electronics',
  'Supermarkets',
  'Clothing',
] as const;

const COUNTRY_CITIES: Record<string, string[]> = {
  BD: ['Dhaka', 'Chattogram', 'Sylhet', 'Rajshahi', 'Khulna'],
  PK: ['Karachi', 'Lahore', 'Islamabad', 'Rawalpindi'],
  IN: ['Mumbai', 'Delhi', 'Bengaluru', 'Kolkata'],
  GB: ['London', 'Manchester', 'Birmingham', 'Leeds'],
  US: ['New York', 'Los Angeles', 'Chicago', 'Houston'],
  CA: ['Toronto', 'Vancouver', 'Montreal'],
  AU: ['Sydney', 'Melbourne', 'Brisbane'],
  AE: ['Dubai', 'Abu Dhabi', 'Sharjah'],
  SA: ['Riyadh', 'Jeddah', 'Dammam'],
  DE: ['Berlin', 'Munich', 'Hamburg'],
  FR: ['Paris', 'Lyon', 'Marseille'],
  JP: ['Tokyo', 'Osaka', 'Yokohama'],
  NP: ['Kathmandu', 'Pokhara', 'Lalitpur'],
  LK: ['Colombo', 'Kandy', 'Galle'],
};

export const NearbyDiscountsSheet: React.FC<NearbyDiscountsSheetProps> = ({
  open,
  onClose,
  countryCode,
  countryName,
  initialQuery = '',
}) => {
  const [cityArea, setCityArea] = useState('');
  const [category, setCategory] = useState<(typeof NEARBY_CATEGORIES)[number]>('All');
  const [queryText, setQueryText] = useState(initialQuery);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [locationNotice, setLocationNotice] = useState('');
  const [message, setMessage] = useState('');
  const [stores, setStores] = useState<NearbyStoreItem[]>([]);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const popularCities = useMemo(
    () => COUNTRY_CITIES[(countryCode || '').toUpperCase()] || [],
    [countryCode]
  );

  const cityPlaceholder = useMemo(() => {
    if (popularCities.length >= 2) {
      return `City or area in ${countryName} (e.g. ${popularCities[0]}, ${popularCities[1]})`;
    }
    return `City or area in ${countryName}`;
  }, [countryName, popularCities]);

  useEffect(() => {
    setQueryText(initialQuery);
  }, [initialQuery, open]);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
    } else {
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }
  }, [open, onClose]);

  if (!open) return null;

  const runLookup = async (opts?: {
    overrideCity?: string;
    overrideCoords?: { lat: number; lng: number } | null;
    overrideCategory?: (typeof NEARBY_CATEGORIES)[number];
  }) => {
    const activeCity = (opts?.overrideCity !== undefined ? opts.overrideCity : cityArea).trim();
    const activeCoords = opts?.overrideCoords !== undefined ? opts.overrideCoords : coords;
    const activeCategory = opts?.overrideCategory || category;

    if (!activeCity && !activeCoords) {
      setError('Enter your city or neighborhood above, or tap "Use My Location".');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError('');
    setMessage('');

    try {
      const res = await searchNearbyDiscounts({
        category: activeCategory,
        cityArea: activeCity,
        countryCode,
        countryName,
        query: queryText.trim(),
        latitude: activeCoords?.lat ?? null,
        longitude: activeCoords?.lng ?? null,
        signal: controller.signal,
      });

      setStores(res.stores || []);
      setCheckedAt(res.checkedAt || new Date().toISOString());
      setMessage(res.message || '');
      if (res.status === 'unavailable' || res.status === 'unconfigured') {
        setError(res.message);
      }
    } catch (err) {
      if (isAbortOrCancelError(err)) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load nearby shops right now. Please try again.'
      );
      setStores([]);
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  };

  const tryApproximateLocation = async (fallbackReason: string) => {
    try {
      const approx = await locateUserArea();
      if (approx.found && approx.city) {
        const nextCity = approx.city;
        const nextCoords =
          approx.latitude !== null && approx.longitude !== null
            ? { lat: approx.latitude, lng: approx.longitude }
            : null;
        setCityArea(nextCity);
        setCoords(nextCoords);
        setError('');
        setLocationNotice(
          `GPS wasn't available — showing approximate area: ${approx.areaLabel || approx.city}. Change city above anytime.`
        );
        setLocating(false);
        void runLookup({ overrideCity: nextCity, overrideCoords: nextCoords });
        return;
      }
    } catch {
      // fall through to clear manual prompt
    }
    setLocating(false);
    setLocationNotice('');
    setError(fallbackReason);
  };

  const handleUseMyLocation = () => {
    setLocating(true);
    setError('');
    setLocationNotice('');

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      void tryApproximateLocation(
        'Location access is unavailable in this browser. Enter or tap a city above to find local stores.'
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(next);
        void locateUserArea({ latitude: next.lat, longitude: next.lng })
          .then((resolved) => {
            if (resolved.found && (resolved.areaLabel || resolved.city)) {
              const display = resolved.areaLabel || resolved.city!;
              setCityArea(display);
              setLocationNotice(`Using your current location: ${display}`);
              void runLookup({ overrideCity: resolved.city || display, overrideCoords: next });
            } else {
              setLocationNotice('Using your current GPS coordinates.');
              void runLookup({ overrideCoords: next });
            }
          })
          .catch(() => {
            setLocationNotice('Using your current GPS coordinates.');
            void runLookup({ overrideCoords: next });
          })
          .finally(() => {
            setLocating(false);
          });
      },
      (geoErr) => {
        const msg =
          geoErr.code === 1
            ? 'Browser location permission is blocked. Tap a quick city above or allow location for this site in your browser settings.'
            : geoErr.code === 3
            ? 'Location request timed out. Tap a quick city above or type your neighborhood.'
            : 'Could not determine your GPS position. Tap a quick city above or type your neighborhood.';
        void tryApproximateLocation(msg);
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 120_000 }
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLookup();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nearby-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-white/[0.1] bg-[#0D1117] text-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#10141C] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-[#090C12] text-[#10B981]">
              <MapPin className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 id="nearby-sheet-title" className="truncate text-base font-semibold text-white">
                Nearby Stores in {countryName}
              </h2>
              <p className="text-xs text-slate-400">
                Real physical malls, electronics stores &amp; supermarkets.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close nearby stores"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-[#090C12] text-slate-400 transition-colors hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search controls */}
        <form
          onSubmit={handleSubmit}
          className="shrink-0 space-y-3 border-b border-white/[0.08] bg-[#10141C]/60 px-5 py-4"
        >
          {/* Row 1: City input + Use My Location */}
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative w-full sm:flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={cityArea}
                onChange={(e) => setCityArea(e.target.value)}
                placeholder={cityPlaceholder}
                aria-label={`City or area in ${countryName}`}
                className="h-11 w-full shrink-0 rounded-lg border border-white/[0.1] bg-[#090C12] pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-[#10B981] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating || loading}
              className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-[#090C12] px-4 text-xs font-semibold text-slate-100 transition-colors hover:border-white/30 disabled:opacity-60 sm:w-auto"
            >
              {locating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#10B981]" />
              ) : (
                <Navigation className="h-3.5 w-3.5 text-[#10B981]" />
              )}
              <span>{coords ? 'Location Active' : 'Use My Location'}</span>
            </button>
          </div>

          {/* 1-tap popular cities for the user's country */}
          {popularCities.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-medium text-slate-500">Quick cities:</span>
              {popularCities.map((city) => {
                const selected = cityArea.trim().toLowerCase() === city.toLowerCase();
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => {
                      setCityArea(city);
                      setCoords(null);
                      setLocationNotice('');
                      void runLookup({ overrideCity: city, overrideCoords: null });
                    }}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      selected
                        ? 'border-[#10B981]/60 bg-[#10B981]/12 text-[#10B981]'
                        : 'border-white/[0.08] bg-[#090C12] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {city}
                  </button>
                );
              })}
            </div>
          )}

          {/* Row 2: Optional product/store keyword + Find Shops */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Optional keyword (e.g. mobile, laptop, shoes)"
              aria-label="Optional product or store keyword"
              className="h-11 w-full shrink-0 rounded-lg border border-white/[0.1] bg-[#090C12] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#10B981] focus:outline-none sm:flex-1"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg bg-[#10B981] px-5 text-xs font-semibold text-[#06110D] transition-colors hover:bg-[#34D399] disabled:opacity-60 sm:w-auto"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />}
              <span>Find Shops</span>
            </button>
          </div>

          {/* Category filter row (clean wrap, zero scrollbar clutter) */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {NEARBY_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategory(cat);
                    if (cityArea.trim() || coords) {
                      void runLookup({ overrideCategory: cat });
                    }
                  }}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-[#10B981]/60 bg-[#10B981]/12 text-[#10B981]'
                      : 'border-white/[0.08] bg-[#090C12] text-slate-400 hover:border-white/20 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </form>

        {/* Results */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {locationNotice && !error && (
            <div className="mb-3 flex items-start gap-2 rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0]">
              <Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981]" />
              <span>{locationNotice}</span>
            </div>
          )}

          {error && (
            <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-xl border border-white/[0.06] bg-[#10141C]"
                />
              ))}
            </div>
          ) : stores.length > 0 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>{message}</span>
                {checkedAt && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatRelativeCheckTime(checkedAt)}
                  </span>
                )}
              </div>

              {stores.map((store, idx) => {
                const dirUrl = sanitizeSafeExternalUrl(store.directionsUrl);
                const webUrl = sanitizeSafeExternalUrl(store.websiteUrl);
                return (
                  <article
                    key={`${store.name}-${idx}`}
                    className="rounded-xl border border-white/[0.08] bg-[#10141C] p-4 transition-colors hover:border-white/[0.2]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-white">{store.name}</h3>
                          {store.openNow !== null && (
                            <span
                              className={`text-[10px] font-semibold uppercase tracking-wide ${
                                store.openNow ? 'text-[#10B981]' : 'text-rose-400'
                              }`}
                            >
                              {store.openNow ? 'Open Now' : 'Closed'}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">{store.address}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                          {store.distanceKm !== null && (
                            <span className="font-mono-num font-medium text-[#10B981]">
                              {store.distanceKm.toFixed(1)} km away
                            </span>
                          )}
                          {store.rating !== null && (
                            <span className="inline-flex items-center gap-1 text-slate-200">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {store.rating.toFixed(1)}
                              {store.reviewCount ? ` (${store.reviewCount})` : ''}
                            </span>
                          )}
                          {store.categoryLabel && <span>{store.categoryLabel}</span>}
                        </div>
                      </div>
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#090C12] text-[#10B981]">
                        <Store className="h-4 w-4" />
                      </span>
                    </div>

                    {store.offerNote && (
                      <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-[#10B981]/25 bg-[#10B981]/10 px-3 py-1.5 text-xs text-[#6EE7B7]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {store.offerNote}
                          {!store.offerVerified && ' (check in store)'}
                        </span>
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {dirUrl && (
                        <a
                          href={dirUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 text-xs font-semibold text-[#06110D] transition-colors hover:bg-[#34D399]"
                        >
                          <MapPin className="h-3.5 w-3.5" />
                          <span>Directions</span>
                        </a>
                      )}
                      {webUrl && (
                        <a
                          href={webUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#090C12] px-3.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white"
                        >
                          <span>Website</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {store.sourceLabel && (
                        <span className="ml-auto text-[10px] text-slate-500">
                          {store.sourceLabel}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#10141C] text-[#10B981]">
                <MapPin className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-white">
                Find real stores in {countryName}
              </p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-400">
                Tap a quick city above, type your neighborhood, or use your location to see real
                shopping malls, electronics stores, and supermarkets.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
