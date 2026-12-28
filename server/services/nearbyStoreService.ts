import { GoogleGenAI } from '@google/genai';
import { TTLCache } from '../cache.ts';
import { isValidSafeUrl } from '../store.ts';

export interface NearbyStoreResult {
  name: string;
  address: string;
  distanceKm: number | null;
  rating: number | null;
  reviewCount: number | null;
  openNow: boolean | null;
  directionsUrl: string;
  websiteUrl: string | null;
  phoneNumber: string | null;
  offerNote?: string | null;
  offerVerified?: boolean;
  categoryLabel?: string | null;
  sourceLabel?: string;
  lastCheckedAt?: string;
}

export interface NearbyStoreResponse {
  configured: boolean;
  status: 'ok' | 'unconfigured' | 'empty' | 'unavailable';
  message: string;
  stores: NearbyStoreResult[];
  checkedAt: string;
  mode: 'places' | 'web_local' | 'none';
}

const storeCache = new TTLCache<NearbyStoreResponse>(120);
const STORE_CACHE_TTL_MS = 1000 * 60 * 15; // 15 minutes
const PLACES_TIMEOUT_MS = 10_000;
const GROUNDED_TIMEOUT_MS = 13_000;

const CATEGORY_TO_STORE_TYPE: Record<string, string> = {
  all: 'shopping mall and electronics store',
  'shopping malls': 'shopping mall',
  electronics: 'electronics store',
  supermarkets: 'supermarket',
  clothing: 'clothing store',
  'mobile phones': 'mobile phone store',
  'laptops & computers': 'computer store',
  'audio & headphones': 'electronics store',
  'home appliances': 'appliance store',
  footwear: 'shoe store',
  groceries: 'supermarket',
  'beauty & personal care': 'cosmetics store',
  'sports & fitness': 'sporting goods store',
  'books & media': 'book store',
  'furniture & home': 'furniture store',
  accessories: 'department store',
};

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function extractTextFromInteraction(interaction: unknown): string {
  const rec = interaction as {
    outputs?: Array<{ type?: string; text?: string }>;
    text?: string;
  };
  if (Array.isArray(rec?.outputs)) {
    return rec.outputs
      .filter((o) => o && (o.type === 'text' || typeof o.text === 'string'))
      .map((o) => o.text || '')
      .join('\n')
      .trim();
  }
  return typeof rec?.text === 'string' ? rec.text.trim() : '';
}

function parseJsonPayload<T>(raw: string): T | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      try {
        return JSON.parse(fenced[1].trim()) as T;
      } catch {
        // continue
      }
    }
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function isNearbyStoreConfigured(): boolean {
  return Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim());
}

async function findNearbyStoresGrounded(params: {
  ai: GoogleGenAI;
  mappedTerm: string;
  cityArea: string;
  countryName?: string;
  query?: string;
  latitude?: number | null;
  longitude?: number | null;
  checkedAt: string;
}): Promise<NearbyStoreResponse | null> {
  const locationParts: string[] = [];
  if (params.cityArea.trim()) locationParts.push(params.cityArea.trim());
  if (params.countryName?.trim() && !params.cityArea.toLowerCase().includes(params.countryName.toLowerCase())) {
    locationParts.push(params.countryName.trim());
  }
  if (
    locationParts.length === 0 &&
    typeof params.latitude === 'number' &&
    typeof params.longitude === 'number'
  ) {
    locationParts.push(`near coordinates ${params.latitude.toFixed(4)}, ${params.longitude.toFixed(4)}`);
  }
  const locationText = locationParts.join(', ');
  if (!locationText) return null;

  const subject = params.query?.trim()
    ? `${params.query.trim()} (${params.mappedTerm})`
    : params.mappedTerm;

  try {
    const interaction = await Promise.race([
      params.ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        store: false,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'minimal' },
        system_instruction: [
          'You find real physical stores, shopping malls, supermarkets, and retail outlets from web search.',
          'NEVER invent store names, addresses, discounts, phone numbers, or ratings.',
          'Only include offerNote if a real public promotion was actually found in search results; otherwise set offerNote to null and offerVerified to false.',
          'Return STRICT JSON only: {"stores":[{"name":string,"address":string,"categoryLabel":string|null,"rating":number|null,"websiteUrl":string|null,"offerNote":string|null,"offerVerified":boolean}]}',
        ].join(' '),
        input: `Find up to 6 real ${subject} in or near ${locationText}. Include accurate street addresses where available.`,
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), GROUNDED_TIMEOUT_MS)),
    ]);

    const rawText = extractTextFromInteraction(interaction);
    const parsed = parseJsonPayload<{
      stores?: Array<{
        name?: string;
        address?: string;
        categoryLabel?: string | null;
        rating?: number | null;
        websiteUrl?: string | null;
        offerNote?: string | null;
        offerVerified?: boolean;
      }>;
    }>(rawText);

    if (!Array.isArray(parsed?.stores) || parsed.stores.length === 0) {
      return null;
    }

    const stores: NearbyStoreResult[] = [];
    for (const s of parsed.stores) {
      const name = typeof s.name === 'string' ? s.name.trim().slice(0, 140) : '';
      const address = typeof s.address === 'string' ? s.address.trim().slice(0, 260) : '';
      if (!name || !address) continue;
      stores.push({
        name,
        address,
        distanceKm: null,
        rating:
          typeof s.rating === 'number' && Number.isFinite(s.rating) && s.rating > 0 && s.rating <= 5
            ? Math.round(s.rating * 10) / 10
            : null,
        reviewCount: null,
        openNow: null,
        directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
          `${name}, ${address}`
        )}`,
        websiteUrl: isValidSafeUrl(s.websiteUrl) ? s.websiteUrl : null,
        phoneNumber: null,
        offerNote:
          typeof s.offerNote === 'string' && s.offerNote.trim()
            ? s.offerNote.trim().slice(0, 140)
            : null,
        offerVerified: Boolean(s.offerVerified && s.offerNote),
        categoryLabel:
          typeof s.categoryLabel === 'string' && s.categoryLabel.trim()
            ? s.categoryLabel.trim().slice(0, 60)
            : params.mappedTerm,
        sourceLabel: 'Public web listing',
        lastCheckedAt: params.checkedAt,
      });
    }

    if (stores.length === 0) return null;

    return {
      configured: true,
      status: 'ok',
      message: `Found ${stores.length} local retailer${stores.length === 1 ? '' : 's'} near ${locationText}. Verify active in-store promotions before visiting.`,
      stores: stores.slice(0, 8),
      checkedAt: params.checkedAt,
      mode: 'web_local',
    };
  } catch {
    return null;
  }
}

export async function findNearbyStores(params: {
  category: string;
  cityArea: string;
  countryName?: string;
  query?: string;
  latitude?: number | null;
  longitude?: number | null;
  ai?: GoogleGenAI | null;
}): Promise<NearbyStoreResponse> {
  const checkedAt = new Date().toISOString();
  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  const mappedTerm =
    CATEGORY_TO_STORE_TYPE[params.category.trim().toLowerCase()] ||
    `${params.category.trim() || 'retail'} store`;

  const hasCoords =
    typeof params.latitude === 'number' &&
    typeof params.longitude === 'number' &&
    Number.isFinite(params.latitude) &&
    Number.isFinite(params.longitude) &&
    Math.abs(params.latitude) <= 90 &&
    Math.abs(params.longitude) <= 180;

  const textQueryParts = [
    params.query?.trim() || '',
    mappedTerm,
    params.cityArea.trim() ? `in ${params.cityArea.trim()}` : '',
    params.countryName?.trim() && !params.cityArea.toLowerCase().includes(params.countryName.toLowerCase())
      ? params.countryName.trim()
      : '',
  ].filter(Boolean);
  const textQuery = textQueryParts.join(' ');

  const cacheKey = `${textQuery.toLowerCase()}|${hasCoords ? `${params.latitude!.toFixed(2)},${params.longitude!.toFixed(2)}` : 'manual'}`;
  const cached = storeCache.get(cacheKey);
  if (cached) return cached;

  // Path 1: Real Google Places API when configured
  if (apiKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PLACES_TIMEOUT_MS);

    try {
      const body: Record<string, unknown> = {
        textQuery,
        maxResultCount: 8,
      };
      if (hasCoords) {
        body.locationBias = {
          circle: {
            center: { latitude: params.latitude, longitude: params.longitude },
            radius: 15000.0,
          },
        };
      }

      const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.currentOpeningHours.openNow,places.googleMapsUri,places.websiteUri,places.nationalPhoneNumber',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (res.ok) {
        const data = (await res.json()) as {
          places?: Array<{
            displayName?: { text?: string };
            formattedAddress?: string;
            location?: { latitude?: number; longitude?: number };
            rating?: number;
            userRatingCount?: number;
            currentOpeningHours?: { openNow?: boolean };
            googleMapsUri?: string;
            websiteUri?: string;
            nationalPhoneNumber?: string;
          }>;
        };

        const places = Array.isArray(data.places) ? data.places : [];
        const stores: NearbyStoreResult[] = places
          .filter((p) => p.displayName?.text && p.formattedAddress)
          .map((p) => {
            const name = String(p.displayName!.text).slice(0, 140);
            const address = String(p.formattedAddress).slice(0, 260);
            const pLat = p.location?.latitude;
            const pLng = p.location?.longitude;
            const distanceKm =
              hasCoords && typeof pLat === 'number' && typeof pLng === 'number'
                ? haversineKm(params.latitude!, params.longitude!, pLat, pLng)
                : null;
            const fallbackDir = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
              `${name}, ${address}`
            )}`;
            const directionsUrl = isValidSafeUrl(p.googleMapsUri) ? p.googleMapsUri : fallbackDir;

            return {
              name,
              address,
              distanceKm,
              rating: typeof p.rating === 'number' && Number.isFinite(p.rating) ? p.rating : null,
              reviewCount:
                typeof p.userRatingCount === 'number' && Number.isFinite(p.userRatingCount)
                  ? Math.round(p.userRatingCount)
                  : null,
              openNow:
                typeof p.currentOpeningHours?.openNow === 'boolean'
                  ? p.currentOpeningHours.openNow
                  : null,
              directionsUrl,
              websiteUrl: isValidSafeUrl(p.websiteUri) ? p.websiteUri : null,
              phoneNumber:
                typeof p.nationalPhoneNumber === 'string' && p.nationalPhoneNumber.trim()
                  ? p.nationalPhoneNumber.trim().slice(0, 40)
                  : null,
              offerNote: null,
              offerVerified: false,
              categoryLabel: params.category || 'Retail',
              sourceLabel: 'Verified map directory',
              lastCheckedAt: checkedAt,
            };
          });

        if (stores.length > 0) {
          const response: NearbyStoreResponse = {
            configured: true,
            status: 'ok',
            message: `Showing ${stores.length} nearby store${stores.length === 1 ? '' : 's'}.`,
            stores,
            checkedAt,
            mode: 'places',
          };
          storeCache.set(cacheKey, response, STORE_CACHE_TTL_MS);
          return response;
        }
      }
    } catch {
      // Fall through to grounded web discovery if available
    } finally {
      clearTimeout(timer);
    }
  }

  // Path 2: Live web-grounded local retailer lookup (honest, never invents shops or fake promos)
  if (params.ai && process.env.GEMINI_API_KEY?.trim()) {
    const grounded = await findNearbyStoresGrounded({
      ai: params.ai,
      mappedTerm,
      cityArea: params.cityArea,
      countryName: params.countryName,
      query: params.query,
      latitude: params.latitude,
      longitude: params.longitude,
      checkedAt,
    });
    if (grounded) {
      storeCache.set(cacheKey, grounded, STORE_CACHE_TTL_MS);
      return grounded;
    }
  }

  // Path 3: Free OpenStreetMap Nominatim bounded POI lookup (no API key needed; real physical places)
  const osmResult = await findNearbyStoresOpenStreetMap({
    category: params.category,
    mappedTerm,
    cityArea: params.cityArea,
    countryName: params.countryName,
    query: params.query,
    latitude: hasCoords ? params.latitude! : null,
    longitude: hasCoords ? params.longitude! : null,
    checkedAt,
  });
  if (osmResult && osmResult.stores.length > 0) {
    storeCache.set(cacheKey, osmResult, STORE_CACHE_TTL_MS);
    return osmResult;
  }

  if (!apiKey && !(params.ai && process.env.GEMINI_API_KEY?.trim())) {
    return {
      configured: true,
      status: 'empty',
      message: 'No matching local retailers were found for that area. Try a major city or neighborhood name.',
      stores: [],
      checkedAt,
      mode: 'web_local',
    };
  }

  return {
    configured: true,
    status: 'empty',
    message: 'No matching local retailers were found for that area. Try a broader city or neighborhood name.',
    stores: [],
    checkedAt,
    mode: apiKey ? 'places' : 'web_local',
  };
}

const OSM_CATEGORY_KEYWORDS: Record<string, string[]> = {
  all: ['shopping mall', 'electronics', 'supermarket'],
  'shopping malls': ['shopping mall'],
  electronics: ['electronics', 'computer', 'mobile'],
  supermarkets: ['supermarket'],
  clothing: ['clothing', 'fashion'],
};

async function findNearbyStoresOpenStreetMap(params: {
  category: string;
  mappedTerm: string;
  cityArea: string;
  countryName?: string;
  query?: string;
  latitude: number | null;
  longitude: number | null;
  checkedAt: string;
}): Promise<NearbyStoreResponse | null> {
  const headers = {
    'User-Agent': 'NexoraFintech/1.0 (https://nexorafintech.app)',
    'Accept-Language': 'en',
  };
  try {
    let centerLat = params.latitude;
    let centerLng = params.longitude;
    let locationLabel = params.cityArea.trim() || params.countryName?.trim() || '';

    // Geocode city/area to bounding coordinates when GPS isn't provided
    if (centerLat === null || centerLng === null) {
      const geoQuery = [params.cityArea.trim(), params.countryName?.trim()].filter(Boolean).join(', ');
      if (!geoQuery) return null;
      const geoCtrl = new AbortController();
      const geoTimer = setTimeout(() => geoCtrl.abort(), 6000);
      const geoRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(geoQuery)}&limit=1&accept-language=en`,
        { headers, signal: geoCtrl.signal }
      );
      clearTimeout(geoTimer);
      if (!geoRes.ok) return null;
      const geoData = (await geoRes.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>;
      if (!geoData[0]?.lat || !geoData[0]?.lon) return null;
      centerLat = Number(geoData[0].lat);
      centerLng = Number(geoData[0].lon);
      if (!Number.isFinite(centerLat) || !Number.isFinite(centerLng)) return null;
    }

    const delta = 0.14; // ~15km radius bounding box
    const viewbox = `${(centerLng - delta).toFixed(4)},${(centerLat + delta).toFixed(4)},${(centerLng + delta).toFixed(4)},${(centerLat - delta).toFixed(4)}`;

    const catKey = params.category.trim().toLowerCase();
    const keywords = params.query?.trim()
      ? [params.query.trim(), ...(OSM_CATEGORY_KEYWORDS[catKey] || ['shopping mall']).slice(0, 1)]
      : OSM_CATEGORY_KEYWORDS[catKey] || ['shopping mall'];

    const settled = await Promise.allSettled(
      keywords.slice(0, 2).map(async (kw) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 6000);
        try {
          const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(kw)}&viewbox=${viewbox}&bounded=1&limit=8&addressdetails=1&accept-language=en`;
          const res = await fetch(url, { headers, signal: ctrl.signal });
          if (!res.ok) return [];
          return (await res.json()) as Array<{
            name?: string;
            display_name?: string;
            lat?: string;
            lon?: string;
            type?: string;
          }>;
        } finally {
          clearTimeout(timer);
        }
      })
    );

    const stores: NearbyStoreResult[] = [];
    const seen = new Set<string>();

    for (const s of settled) {
      if (s.status !== 'fulfilled') continue;
      for (const p of s.value) {
        const fullAddr = typeof p.display_name === 'string' ? p.display_name.trim() : '';
        const name = (typeof p.name === 'string' && p.name.trim()) || fullAddr.split(',')[0]?.trim() || '';
        if (!name || !fullAddr) continue;
        const key = `${name.toLowerCase().slice(0, 32)}|${Math.round(Number(p.lat) * 1000)}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const pLat = Number(p.lat);
        const pLng = Number(p.lon);
        const dist =
          Number.isFinite(pLat) && Number.isFinite(pLng)
            ? haversineKm(centerLat, centerLng, pLat, pLng)
            : null;

        stores.push({
          name: name.slice(0, 120),
          address: fullAddr.slice(0, 240),
          distanceKm: dist,
          rating: null,
          reviewCount: null,
          openNow: null,
          directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
            Number.isFinite(pLat) && Number.isFinite(pLng) ? `${pLat},${pLng}` : `${name}, ${fullAddr}`
          )}`,
          websiteUrl: null,
          phoneNumber: null,
          offerNote: null,
          offerVerified: false,
          categoryLabel:
            typeof p.type === 'string' && p.type.trim()
              ? p.type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
              : params.mappedTerm,
          sourceLabel: 'OpenStreetMap directory',
          lastCheckedAt: params.checkedAt,
        });
      }
    }

    stores.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
    const trimmed = stores.slice(0, 8);
    if (trimmed.length === 0) return null;

    return {
      configured: true,
      status: 'ok',
      message: `Showing ${trimmed.length} real local store${trimmed.length === 1 ? '' : 's'} near ${locationLabel || 'your area'}.`,
      stores: trimmed,
      checkedAt: params.checkedAt,
      mode: 'web_local',
    };
  } catch {
    return null;
  }
}

export interface ResolvedLocationResult {
  found: boolean;
  source: 'gps_reverse' | 'ip_approx' | 'none';
  city: string | null;
  areaLabel: string | null;
  countryName: string | null;
  countryCode: string | null;
  latitude: number | null;
  longitude: number | null;
}

const geoLabelCache = new TTLCache<ResolvedLocationResult>(120);

function isPublicClientIp(ip: string): boolean {
  const clean = ip.trim().replace(/^::ffff:/i, '');
  if (!clean || clean === '::1' || clean === '127.0.0.1' || clean === '0.0.0.0') return false;
  if (/^(10|127)\./.test(clean)) return false;
  if (/^192\.168\./.test(clean)) return false;
  if (/^169\.254\./.test(clean)) return false;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(clean)) return false;
  if (/^(fc|fd|fe80)/i.test(clean)) return false;
  return /^[0-9a-fA-F.:]+$/.test(clean);
}

/**
 * Converts exact GPS coordinates into a human-readable neighborhood/city label via OpenStreetMap Nominatim.
 */
export async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number
): Promise<ResolvedLocationResult> {
  const empty: ResolvedLocationResult = {
    found: false,
    source: 'none',
    city: null,
    areaLabel: null,
    countryName: null,
    countryCode: null,
    latitude,
    longitude,
  };
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return empty;
  }
  const cacheKey = `rev:${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  const cached = geoLabelCache.get(cacheKey);
  if (cached) return cached;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5500);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&accept-language=en`,
      {
        headers: {
          'User-Agent': 'NexoraFintech/1.0 (https://nexorafintech.app)',
          'Accept-Language': 'en',
        },
        signal: ctrl.signal,
      }
    );
    if (!res.ok) return empty;
    const data = (await res.json()) as {
      address?: {
        suburb?: string;
        neighbourhood?: string;
        quarter?: string;
        city?: string;
        town?: string;
        village?: string;
        state_district?: string;
        state?: string;
        country?: string;
        country_code?: string;
      };
    };
    const addr = data?.address;
    if (!addr) return empty;
    const city = addr.city || addr.town || addr.village || addr.state_district || addr.state || null;
    const hood = addr.neighbourhood || addr.suburb || addr.quarter || null;
    const areaLabel = [hood, city].filter(Boolean).join(', ') || city || null;
    const result: ResolvedLocationResult = {
      found: Boolean(areaLabel || city),
      source: 'gps_reverse',
      city,
      areaLabel,
      countryName: addr.country || null,
      countryCode: addr.country_code ? addr.country_code.toUpperCase() : null,
      latitude,
      longitude,
    };
    if (result.found) geoLabelCache.set(cacheKey, result, 1000 * 60 * 60);
    return result;
  } catch {
    return empty;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Resolves approximate city/area from the user's real public IP ONLY when browser GPS is unavailable.
 * Never falls back to the server's own IP address (avoids returning the hosting datacenter city).
 */
export async function resolveApproximateLocationByIp(
  rawIpHeader?: string | string[] | null
): Promise<ResolvedLocationResult> {
  const empty: ResolvedLocationResult = {
    found: false,
    source: 'none',
    city: null,
    areaLabel: null,
    countryName: null,
    countryCode: null,
    latitude: null,
    longitude: null,
  };
  const headerStr = Array.isArray(rawIpHeader) ? rawIpHeader[0] : rawIpHeader || '';
  const candidates = headerStr
    .split(',')
    .map((s) => s.trim())
    .filter(isPublicClientIp);
  const clientIp = candidates[0];
  if (!clientIp) return empty;

  const cacheKey = `ip:${clientIp}`;
  const cached = geoLabelCache.get(cacheKey);
  if (cached) return cached;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(clientIp)}`, {
      headers: {
        'User-Agent': 'NexoraFintech/1.0 (https://nexorafintech.app)',
      },
      signal: ctrl.signal,
    });
    if (!res.ok) return empty;
    const data = (await res.json()) as {
      success?: boolean;
      city?: string;
      region?: string;
      country?: string;
      country_code?: string;
      latitude?: number;
      longitude?: number;
    };
    if (!data?.success || !data.city) return empty;
    const areaLabel = [data.city, data.country].filter(Boolean).join(', ');
    const result: ResolvedLocationResult = {
      found: true,
      source: 'ip_approx',
      city: data.city,
      areaLabel,
      countryName: data.country || null,
      countryCode: data.country_code ? data.country_code.toUpperCase() : null,
      latitude: typeof data.latitude === 'number' && Number.isFinite(data.latitude) ? data.latitude : null,
      longitude: typeof data.longitude === 'number' && Number.isFinite(data.longitude) ? data.longitude : null,
    };
    geoLabelCache.set(cacheKey, result, 1000 * 60 * 30);
    return result;
  } catch {
    return empty;
  } finally {
    clearTimeout(timer);
  }
}
