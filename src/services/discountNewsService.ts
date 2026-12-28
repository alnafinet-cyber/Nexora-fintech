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
  startAfter,
  where,
  writeBatch,
  Timestamp,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, isFirestoreOfflineError, OperationType } from '../lib/firebase';
import {
  CATEGORY_META,
  DISCOUNT_NEWS_COLLECTION,
  DISCOUNT_NEWS_LIMITS,
  VALID_NEWS_CATEGORIES,
  formatNewsPublishedDate,
  getSourceDomainLabel,
  inferNewsHasDiscount,
  isAuthorizedNewsAdmin,
  isPriceOrDiscountNewsItem,
  isValidFirestoreDocId,
  isValidNewsCategory,
  matchesCountryFilter,
  mergeDiscountNewsStreams,
  normalizeCountryCode,
  parseDiscountNewsJsonImport,
  sanitizeNewsSourceUrl,
  validateDiscountNewsDraft,
  type DiscountNewsDraft,
} from '../lib/discountNewsValidation';
import type { DiscountNewsCategory, DiscountNewsItem } from '../types';

export {
  CATEGORY_META,
  DISCOUNT_NEWS_COLLECTION,
  DISCOUNT_NEWS_LIMITS,
  VALID_NEWS_CATEGORIES,
  formatNewsPublishedDate,
  getSourceDomainLabel,
  inferNewsHasDiscount,
  isAuthorizedNewsAdmin,
  isPriceOrDiscountNewsItem,
  isValidFirestoreDocId,
  isValidNewsCategory,
  matchesCountryFilter,
  mergeDiscountNewsStreams,
  normalizeCountryCode,
  parseDiscountNewsJsonImport,
  sanitizeNewsSourceUrl,
  validateDiscountNewsDraft,
  type DiscountNewsDraft,
};

export interface DiscountNewsPage {
  items: DiscountNewsItem[];
  hasMore: boolean;
  cursor: QueryDocumentSnapshot<DocumentData> | null;
}

export interface LiveDiscountNewsApiResponse {
  items: DiscountNewsItem[];
  countryCode: string;
  countryName: string;
  fetchedAt: string;
  fromCache?: boolean;
  liveConfigured: boolean;
  error?: string;
}

function parsePublishedAt(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && !Number.isNaN(Date.parse(val))) {
    return new Date(val).toISOString();
  }
  return new Date().toISOString();
}

function mapDiscountNewsDoc(snap: QueryDocumentSnapshot<DocumentData>): DiscountNewsItem | null {
  const d = snap.data();
  if (!isValidNewsCategory(d.category)) return null;
  const sourceUrl = sanitizeNewsSourceUrl(typeof d.sourceUrl === 'string' ? d.sourceUrl : null);
  if (!sourceUrl) return null;

  const title = String(d.title || '').trim();
  const summary = String(d.summary || '').trim();
  const impactTag = String(d.impactTag || 'Price Update').trim();
  const sourceName =
    typeof d.sourceName === 'string' && d.sourceName.trim()
      ? d.sourceName.trim().slice(0, DISCOUNT_NEWS_LIMITS.sourceNameMax)
      : getSourceDomainLabel(sourceUrl);

  return {
    id: snap.id,
    title,
    summary,
    category: d.category,
    country: normalizeCountryCode(typeof d.country === 'string' ? d.country : 'GLOBAL'),
    impactTag,
    sourceUrl,
    source: 'firestore',
    sourceName,
    hasDiscount: inferNewsHasDiscount(undefined, title, summary, impactTag),
    publishedAt: parsePublishedAt(d.publishedAt),
  };
}

function sortByNewest(items: DiscountNewsItem[]): DiscountNewsItem[] {
  return [...items].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
}

function makeNewsDocId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `news_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function isMissingIndexError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return code === 'failed-precondition' || msg.includes('requires an index');
}

export async function listDiscountNews(
  options: {
    category?: DiscountNewsCategory;
    pageSize?: number;
    cursor?: QueryDocumentSnapshot<DocumentData> | null;
  } = {}
): Promise<DiscountNewsPage> {
  const size = Number.isFinite(options.pageSize)
    ? Math.min(DISCOUNT_NEWS_LIMITS.maxFetch, Math.max(1, Math.floor(options.pageSize!)))
    : DISCOUNT_NEWS_LIMITS.pageSize;

  const colRef = collection(db, DISCOUNT_NEWS_COLLECTION);
  const categoryClause = options.category
    ? where('category', '==', options.category)
    : where('category', 'in', [...VALID_NEWS_CATEGORIES]);

  try {
    const constraints = [
      categoryClause,
      orderBy('publishedAt', 'desc'),
      orderBy(documentId(), 'desc'),
    ];
    const q = options.cursor
      ? query(colRef, ...constraints, startAfter(options.cursor), limit(size + 1))
      : query(colRef, ...constraints, limit(size + 1));

    const snap = await getDocs(q);
    const hasMore = snap.docs.length > size;
    const docs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    const items = docs
      .map(mapDiscountNewsDoc)
      .filter((item): item is DiscountNewsItem => Boolean(item && item.title));

    return {
      items,
      hasMore,
      cursor: docs.length > 0 ? docs[docs.length - 1] : null,
    };
  } catch (err) {
    if (isMissingIndexError(err)) {
      try {
        const fallbackQuery = query(colRef, categoryClause, limit(DISCOUNT_NEWS_LIMITS.maxFetch));
        const snap = await getDocs(fallbackQuery);
        const items = sortByNewest(
          snap.docs
            .map(mapDiscountNewsDoc)
            .filter((item): item is DiscountNewsItem => Boolean(item && item.title))
        );
        return {
          items,
          hasMore: false,
          cursor: null,
        };
      } catch (fallbackErr) {
        if (isFirestoreOfflineError(fallbackErr)) throw fallbackErr;
        handleFirestoreError(fallbackErr, OperationType.LIST, DISCOUNT_NEWS_COLLECTION);
      }
    }
    if (isFirestoreOfflineError(err)) throw err;
    handleFirestoreError(err, OperationType.LIST, DISCOUNT_NEWS_COLLECTION);
  }
}

export async function fetchLiveDiscountNews(params: {
  countryCode: string;
  refresh?: boolean;
  signal?: AbortSignal;
}): Promise<LiveDiscountNewsApiResponse> {
  const code = normalizeCountryCode(params.countryCode);
  const res = await fetch('/api/discount-news/live', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      countryCode: code,
      refresh: Boolean(params.refresh),
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    throw new Error(`Live news request failed (${res.status})`);
  }

  const data = (await res.json()) as LiveDiscountNewsApiResponse;
  const items = Array.isArray(data.items)
    ? data.items
        .map((entry): DiscountNewsItem | null => {
          if (!isValidNewsCategory(entry.category)) return null;
          const safeUrl = sanitizeNewsSourceUrl(entry.sourceUrl);
          if (!safeUrl || !entry.title) return null;
          return {
            ...entry,
            country: normalizeCountryCode(entry.country),
            sourceUrl: safeUrl,
            source: 'live_web',
            sourceName: entry.sourceName || getSourceDomainLabel(safeUrl),
            hasDiscount: inferNewsHasDiscount(
              entry.hasDiscount,
              entry.title,
              entry.summary,
              entry.impactTag
            ),
          };
        })
        .filter((item): item is DiscountNewsItem => item !== null)
    : [];

  return {
    ...data,
    items,
  };
}

export async function checkUserIsAdminDoc(uid: string | undefined): Promise<boolean> {
  if (!uid) return false;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function createDiscountNewsItem(
  draft: DiscountNewsDraft
): Promise<DiscountNewsItem> {
  const checked = validateDiscountNewsDraft(draft);
  if (!checked.valid) {
    throw new Error(checked.error);
  }
  const id = checked.normalized.id && isValidFirestoreDocId(checked.normalized.id)
    ? checked.normalized.id
    : makeNewsDocId();
  const path = `${DISCOUNT_NEWS_COLLECTION}/${id}`;
  const payload: Record<string, unknown> = {
    title: checked.normalized.title,
    summary: checked.normalized.summary,
    category: checked.normalized.category,
    country: checked.normalized.country,
    impactTag: checked.normalized.impactTag,
    sourceUrl: checked.normalized.sourceUrl,
    publishedAt: serverTimestamp(),
  };
  if (checked.normalized.sourceName) {
    payload.sourceName = checked.normalized.sourceName;
  }

  try {
    await setDoc(doc(db, DISCOUNT_NEWS_COLLECTION, id), payload);
    return {
      id,
      title: checked.normalized.title,
      summary: checked.normalized.summary,
      category: checked.normalized.category,
      country: checked.normalized.country,
      impactTag: checked.normalized.impactTag,
      sourceUrl: checked.normalized.sourceUrl,
      source: 'firestore',
      sourceName:
        checked.normalized.sourceName || getSourceDomainLabel(checked.normalized.sourceUrl),
      hasDiscount: inferNewsHasDiscount(
        undefined,
        checked.normalized.title,
        checked.normalized.summary,
        checked.normalized.impactTag
      ),
      publishedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function importDiscountNewsBatch(
  drafts: DiscountNewsDraft[]
): Promise<DiscountNewsItem[]> {
  if (!drafts.length) return [];
  if (drafts.length > DISCOUNT_NEWS_LIMITS.maxImportBatch) {
    throw new Error(`Import up to ${DISCOUNT_NEWS_LIMITS.maxImportBatch} items per batch.`);
  }

  const batch = writeBatch(db);
  const createdItems: DiscountNewsItem[] = [];
  const nowIso = new Date().toISOString();

  for (const rawDraft of drafts) {
    const checked = validateDiscountNewsDraft(rawDraft);
    if (!checked.valid) {
      throw new Error(checked.error);
    }
    const id = checked.normalized.id && isValidFirestoreDocId(checked.normalized.id)
      ? checked.normalized.id
      : makeNewsDocId();

    const payload: Record<string, unknown> = {
      title: checked.normalized.title,
      summary: checked.normalized.summary,
      category: checked.normalized.category,
      country: checked.normalized.country,
      impactTag: checked.normalized.impactTag,
      sourceUrl: checked.normalized.sourceUrl,
      publishedAt: serverTimestamp(),
    };
    if (checked.normalized.sourceName) {
      payload.sourceName = checked.normalized.sourceName;
    }

    batch.set(doc(db, DISCOUNT_NEWS_COLLECTION, id), payload);
    createdItems.push({
      id,
      title: checked.normalized.title,
      summary: checked.normalized.summary,
      category: checked.normalized.category,
      country: checked.normalized.country,
      impactTag: checked.normalized.impactTag,
      sourceUrl: checked.normalized.sourceUrl,
      source: 'firestore',
      sourceName:
        checked.normalized.sourceName || getSourceDomainLabel(checked.normalized.sourceUrl),
      hasDiscount: inferNewsHasDiscount(
        undefined,
        checked.normalized.title,
        checked.normalized.summary,
        checked.normalized.impactTag
      ),
      publishedAt: nowIso,
    });
  }

  try {
    await batch.commit();
    return createdItems;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, DISCOUNT_NEWS_COLLECTION);
  }
}

export async function deleteDiscountNewsItem(newsId: string): Promise<void> {
  const safeId = newsId.trim();
  const path = `${DISCOUNT_NEWS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, DISCOUNT_NEWS_COLLECTION, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
