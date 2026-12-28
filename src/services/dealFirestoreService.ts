import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEAL_CACHE_TTL_MS,
  QUALITY_LEVELS,
  sanitizeSafeExternalUrl,
  sanitizeSafeMediaUrl,
  type CachedDealSearch,
  type DealListing,
  type QualityLevel,
} from './dealSearchService';

export interface SavedDealRecord {
  id: string;
  userId: string;
  title: string;
  originalPrice: number;
  priceDisplay: string;
  currencyCode: string;
  shopName: string;
  productUrl: string;
  imageUrl: string;
  qualityLevel: QualityLevel;
  rating: number | null;
  reviewCount: number | null;
  savedAt: string;
}

const LOCAL_SAVED_KEY = 'nexora_saved_deals_v2';

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function makeDocId(prefix: string, seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return `${prefix}_${Math.abs(hash).toString(36)}`.slice(0, 64);
}

function canUseFirestore(isFirebaseUser: boolean, userId?: string): boolean {
  return Boolean(isFirebaseUser && userId && auth.currentUser?.uid === userId);
}

function sanitizeForCache(item: DealListing): Record<string, unknown> {
  return {
    id: String(item.id || '').slice(0, 80),
    title: String(item.title || '').slice(0, 200),
    originalPrice: Math.max(0, Math.round((Number(item.originalPrice) || 0) * 100) / 100),
    priceDisplay: String(item.priceDisplay || '').slice(0, 48),
    currencyCode: String(item.currencyCode || 'USD').toUpperCase().slice(0, 3),
    shopName: String(item.shopName || 'Online Store').slice(0, 120),
    productUrl: sanitizeSafeExternalUrl(item.productUrl),
    imageUrl: sanitizeSafeMediaUrl(item.imageUrl),
    fallbackImageUrl: sanitizeSafeMediaUrl(item.fallbackImageUrl),
    qualityLevel: QUALITY_LEVELS.includes(item.qualityLevel) ? item.qualityLevel : 'High Quality',
    rating:
      typeof item.rating === 'number' && Number.isFinite(item.rating)
        ? Math.min(5, Math.max(0, item.rating))
        : null,
    reviewCount:
      typeof item.reviewCount === 'number' && Number.isFinite(item.reviewCount)
        ? Math.max(0, Math.round(item.reviewCount))
        : null,
  };
}

// ---------- 1. SEARCH CACHE (keyed by product + budget + quality, 6h TTL) ----------

export async function readSearchCache(
  cacheKey: string,
  isFirebaseUser: boolean,
  userId?: string
): Promise<CachedDealSearch | null> {
  if (!canUseFirestore(isFirebaseUser, userId)) return null;
  try {
    const snap = await getDoc(doc(db, 'search_cache', cacheKey));
    if (!snap.exists()) return null;
    const d = snap.data();
    const createdAtMs = tsToMs(d.createdAt);
    if (!createdAtMs || Date.now() - createdAtMs >= DEAL_CACHE_TTL_MS) return null;
    if (!Array.isArray(d.results) || d.results.length === 0) return null;

    const results: DealListing[] = d.results
      .map((r: Record<string, unknown>) => ({
        id: String(r.id || ''),
        title: String(r.title || ''),
        originalPrice: typeof r.originalPrice === 'number' ? r.originalPrice : 0,
        priceDisplay: String(r.priceDisplay || ''),
        currencyCode: String(r.currencyCode || 'USD'),
        shopName: String(r.shopName || 'Online Store'),
        productUrl: sanitizeSafeExternalUrl(String(r.productUrl || '')),
        imageUrl: sanitizeSafeMediaUrl(String(r.imageUrl || '')),
        fallbackImageUrl: r.fallbackImageUrl
          ? sanitizeSafeMediaUrl(String(r.fallbackImageUrl))
          : undefined,
        qualityLevel: (QUALITY_LEVELS.includes(r.qualityLevel as QualityLevel)
          ? r.qualityLevel
          : 'High Quality') as QualityLevel,
        rating: typeof r.rating === 'number' ? r.rating : null,
        reviewCount: typeof r.reviewCount === 'number' ? r.reviewCount : null,
      }))
      .filter((item: DealListing) => Boolean(item.title && item.productUrl && item.originalPrice >= 0));

    if (results.length === 0) return null;

    return {
      cacheKey,
      product: String(d.product || ''),
      budget: typeof d.budget === 'number' ? d.budget : 0,
      qualityLevel: (QUALITY_LEVELS.includes(d.qualityLevel as QualityLevel)
        ? d.qualityLevel
        : 'High Quality') as QualityLevel,
      currencyCode: String(d.currencyCode || 'USD'),
      results,
      createdAtMs,
    };
  } catch {
    return null;
  }
}

export async function writeSearchCache(
  payload: Omit<CachedDealSearch, 'createdAtMs'>,
  isFirebaseUser: boolean,
  userId?: string
): Promise<void> {
  if (!canUseFirestore(isFirebaseUser, userId) || !userId) return;
  try {
    await setDoc(doc(db, 'search_cache', payload.cacheKey), {
      cacheKey: payload.cacheKey.slice(0, 128),
      product: payload.product.slice(0, 180),
      budget: Math.max(0, Math.round(payload.budget * 100) / 100),
      qualityLevel: payload.qualityLevel,
      currencyCode: payload.currencyCode.toUpperCase().slice(0, 3),
      results: payload.results.slice(0, 16).map(sanitizeForCache),
      updatedBy: userId,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal (e.g., fresh cache owned by another user)
  }
}

// ---------- 2. SAVED DEALS ----------

function readLocalSaved(userId: string): SavedDealRecord[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_SAVED_KEY}_${userId}`);
    return raw ? (JSON.parse(raw) as SavedDealRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalSaved(userId: string, items: SavedDealRecord[]): void {
  try {
    localStorage.setItem(`${LOCAL_SAVED_KEY}_${userId}`, JSON.stringify(items.slice(0, 50)));
  } catch {
    // ignore storage quota errors
  }
}

function mapSavedDealDoc(id: string, fallbackUid: string, d: Record<string, unknown>): SavedDealRecord {
  return {
    id,
    userId: String(d.userId || fallbackUid),
    title: String(d.title || ''),
    originalPrice: typeof d.originalPrice === 'number' ? d.originalPrice : 0,
    priceDisplay: String(d.priceDisplay || ''),
    currencyCode: String(d.currencyCode || 'USD'),
    shopName: String(d.shopName || 'Online Store'),
    productUrl: sanitizeSafeExternalUrl(String(d.productUrl || '')),
    imageUrl: sanitizeSafeMediaUrl(String(d.imageUrl || '')),
    qualityLevel: (QUALITY_LEVELS.includes(d.qualityLevel as QualityLevel)
      ? d.qualityLevel
      : 'High Quality') as QualityLevel,
    rating: typeof d.rating === 'number' ? d.rating : null,
    reviewCount: typeof d.reviewCount === 'number' ? d.reviewCount : null,
    savedAt: tsToIso(d.savedAt),
  };
}

export async function listSavedDeals(
  userId: string,
  isFirebaseUser: boolean,
  maxItems = 30
): Promise<SavedDealRecord[]> {
  if (!userId) return [];
  if (!canUseFirestore(isFirebaseUser, userId)) {
    return readLocalSaved(userId);
  }
  const safeLimit = Math.min(50, Math.max(1, Math.floor(maxItems)));
  try {
    const q = query(
      collection(db, 'saved_deals'),
      where('userId', '==', userId),
      orderBy('savedAt', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => mapSavedDealDoc(docSnap.id, userId, docSnap.data()));
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('index') || msg.includes('failed-precondition')) {
      try {
        const fallbackQ = query(
          collection(db, 'saved_deals'),
          where('userId', '==', userId),
          limit(safeLimit)
        );
        const snap = await getDocs(fallbackQ);
        return snap.docs
          .map((docSnap) => mapSavedDealDoc(docSnap.id, userId, docSnap.data()))
          .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt));
      } catch (inner) {
        handleFirestoreError(inner, OperationType.LIST, 'saved_deals');
      }
    }
    return readLocalSaved(userId);
  }
}

export async function saveDealBookmark(
  userId: string,
  isFirebaseUser: boolean,
  listing: DealListing
): Promise<SavedDealRecord> {
  const safeUrl = sanitizeSafeExternalUrl(listing.productUrl);
  const safeImg = sanitizeSafeMediaUrl(listing.imageUrl);
  const id = makeDocId('deal', `${userId}:${listing.title}:${listing.shopName}:${safeUrl}`);
  const record: SavedDealRecord = {
    id,
    userId,
    title: listing.title.slice(0, 200),
    originalPrice: Math.max(0, Math.round((Number(listing.originalPrice) || 0) * 100) / 100),
    priceDisplay: listing.priceDisplay.slice(0, 48),
    currencyCode: (listing.currencyCode || 'USD').toUpperCase().slice(0, 3),
    shopName: listing.shopName.slice(0, 120),
    productUrl: safeUrl,
    imageUrl: safeImg,
    qualityLevel: QUALITY_LEVELS.includes(listing.qualityLevel) ? listing.qualityLevel : 'High Quality',
    rating: listing.rating,
    reviewCount: listing.reviewCount,
    savedAt: new Date().toISOString(),
  };

  if (!canUseFirestore(isFirebaseUser, userId)) {
    const existing = readLocalSaved(userId).filter((i) => i.id !== id);
    writeLocalSaved(userId, [record, ...existing]);
    return record;
  }

  try {
    await setDoc(doc(db, 'saved_deals', id), {
      userId,
      title: record.title,
      originalPrice: record.originalPrice,
      priceDisplay: record.priceDisplay,
      currencyCode: record.currencyCode,
      shopName: record.shopName,
      productUrl: record.productUrl,
      imageUrl: record.imageUrl,
      qualityLevel: record.qualityLevel,
      rating: record.rating,
      reviewCount: record.reviewCount,
      savedAt: serverTimestamp(),
    });
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `saved_deals/${id}`);
  }
}

export async function removeSavedDeal(
  userId: string,
  isFirebaseUser: boolean,
  savedDealId: string
): Promise<void> {
  if (!canUseFirestore(isFirebaseUser, userId)) {
    writeLocalSaved(
      userId,
      readLocalSaved(userId).filter((i) => i.id !== savedDealId)
    );
    return;
  }
  try {
    await deleteDoc(doc(db, 'saved_deals', savedDealId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `saved_deals/${savedDealId}`);
  }
}
