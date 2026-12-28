import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { apiRequest } from '../lib/api';
import {
  calculateDiscountMetrics,
  parseRequiredNumber,
  sanitizeHttpUrl,
  type TrackedDiscount,
  type TrackedDiscountInput,
} from '../lib/discountMath';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';

const COLLECTION = 'tracked_discounts';
export const TRACKED_PAGE_SIZE = 12;

function resolveFirebaseUid(fallbackUid: string): string {
  return auth.currentUser?.uid || fallbackUid;
}

function isMissingIndexError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
  return (
    code === 'failed-precondition' ||
    /requires an index|failed-precondition|missing index/i.test(msg)
  );
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function makeDocId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `td_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function docToTracked(snap: QueryDocumentSnapshot<DocumentData>): TrackedDiscount {
  const d = snap.data();
  return {
    id: snap.id,
    userId: String(d.userId || ''),
    name: String(d.name || ''),
    category: String(d.category || 'Other'),
    originalPrice: Number.isFinite(Number(d.originalPrice)) ? Number(d.originalPrice) : 0,
    currentPrice: Number.isFinite(Number(d.currentPrice)) ? Number(d.currentPrice) : 0,
    targetBudget: Number.isFinite(Number(d.targetBudget)) ? Number(d.targetBudget) : 0,
    qualityScore: Number.isFinite(Number(d.qualityScore)) ? Number(d.qualityScore) : 5,
    storeName: String(d.storeName || ''),
    storeUrl: sanitizeHttpUrl(d.storeUrl),
    location: String(d.location || ''),
    currencyCode: typeof d.currencyCode === 'string' ? d.currencyCode : undefined,
    imageUrl: sanitizeHttpUrl(d.imageUrl) || undefined,
    lastUpdated: toIso(d.lastUpdated),
  };
}

export interface TrackedPageResult {
  items: TrackedDiscount[];
  hasMore: boolean;
  cursor: QueryDocumentSnapshot<DocumentData> | null;
  pageNumber: number;
}

export function normalizeAndValidateInput(raw: TrackedDiscountInput): TrackedDiscountInput {
  const name = raw.name.trim().slice(0, 200);
  const category = raw.category.trim().slice(0, 80);
  if (!name) throw new Error('Please enter a product name.');
  if (!category) throw new Error('Please select a product category.');

  const originalPrice = parseRequiredNumber(raw.originalPrice, { allowZero: false, min: 0.01 });
  const currentPrice = parseRequiredNumber(raw.currentPrice, { allowZero: true, min: 0 });
  const targetBudget = parseRequiredNumber(raw.targetBudget, { allowZero: true, min: 0 });
  const qualityScore = parseRequiredNumber(raw.qualityScore, { allowZero: false, min: 1, max: 10 });

  if (originalPrice === null) throw new Error('Please enter a valid original price greater than 0.');
  if (currentPrice === null) throw new Error('Please enter a valid current price.');
  if (targetBudget === null) throw new Error('Please enter a valid target budget.');
  if (qualityScore === null) throw new Error('Quality score must be between 1 and 10.');

  const rawUrl = (raw.storeUrl || '').trim();
  const safeUrl = rawUrl ? sanitizeHttpUrl(rawUrl) : '';
  if (rawUrl && !safeUrl) {
    throw new Error('Store URL must start with https:// or http://.');
  }

  return {
    name,
    category,
    originalPrice,
    currentPrice,
    targetBudget,
    qualityScore,
    storeName: (raw.storeName || '').trim().slice(0, 120),
    storeUrl: safeUrl,
    location: (raw.location || '').trim().slice(0, 160),
    currencyCode: raw.currencyCode ? raw.currencyCode.toUpperCase().slice(0, 3) : undefined,
    imageUrl: raw.imageUrl ? sanitizeHttpUrl(raw.imageUrl) : undefined,
  };
}

export async function listTrackedDiscounts(params: {
  userId: string;
  isFirebaseUser: boolean;
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  pageNumber?: number;
}): Promise<TrackedPageResult> {
  const size = Math.min(50, Math.max(1, params.pageSize ?? TRACKED_PAGE_SIZE));
  const pageNumber = params.pageNumber ?? 1;

  if (!params.isFirebaseUser) {
    const res = await apiRequest<{ items: TrackedDiscount[]; hasMore: boolean }>(
      `/api/discounts/tracked?page=${pageNumber}&limit=${size}`
    );
    return {
      items: res.items || [],
      hasMore: Boolean(res.hasMore),
      cursor: null,
      pageNumber,
    };
  }

  const uid = resolveFirebaseUid(params.userId);

  try {
    const baseConstraints = [
      where('userId', '==', uid),
      orderBy('lastUpdated', 'desc'),
      orderBy(documentId(), 'desc'),
    ];
    const q = params.cursor
      ? query(collection(db, COLLECTION), ...baseConstraints, startAfter(params.cursor), limit(size + 1))
      : query(collection(db, COLLECTION), ...baseConstraints, limit(size + 1));

    const snap = await getDocs(q);
    const hasMore = snap.docs.length > size;
    const docs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    return {
      items: docs.map(docToTracked),
      hasMore,
      cursor: docs.length > 0 ? docs[docs.length - 1] : null,
      pageNumber,
    };
  } catch (err) {
    if (isMissingIndexError(err)) {
      // Graceful fallback when composite index has not been created yet in Firestore Console
      try {
        const fallbackLimit = Math.min(50, pageNumber * size + 1);
        const fallbackQuery = query(
          collection(db, COLLECTION),
          where('userId', '==', uid),
          limit(fallbackLimit)
        );
        const snap = await getDocs(fallbackQuery);
        const allItems = snap.docs
          .map(docToTracked)
          .sort((a, b) => {
            const diff = new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime();
            return diff !== 0 ? diff : b.id.localeCompare(a.id);
          });
        const start = (pageNumber - 1) * size;
        const pageItems = allItems.slice(start, start + size);
        return {
          items: pageItems,
          hasMore: start + size < allItems.length,
          cursor: null,
          pageNumber,
        };
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, COLLECTION);
      }
    }
    handleFirestoreError(err, OperationType.LIST, COLLECTION);
  }
}

export async function createTrackedDiscount(params: {
  userId: string;
  isFirebaseUser: boolean;
  input: TrackedDiscountInput;
}): Promise<TrackedDiscount> {
  const valid = normalizeAndValidateInput(params.input);

  if (!params.isFirebaseUser) {
    const res = await apiRequest<{ item: TrackedDiscount }>('/api/discounts/tracked', {
      method: 'POST',
      body: JSON.stringify(valid),
    });
    return res.item;
  }

  const uid = resolveFirebaseUid(params.userId);
  const id = makeDocId();
  const path = `${COLLECTION}/${id}`;
  const payload: Record<string, unknown> = {
    userId: uid,
    name: valid.name,
    category: valid.category,
    originalPrice: valid.originalPrice,
    currentPrice: valid.currentPrice,
    targetBudget: valid.targetBudget,
    qualityScore: valid.qualityScore,
    storeName: valid.storeName || '',
    storeUrl: valid.storeUrl || '',
    location: valid.location || '',
    lastUpdated: serverTimestamp(),
  };
  if (valid.currencyCode && /^[A-Z]{3}$/.test(valid.currencyCode)) {
    payload.currencyCode = valid.currencyCode;
  }
  if (valid.imageUrl) {
    payload.imageUrl = valid.imageUrl;
  }

  try {
    await setDoc(doc(db, COLLECTION, id), payload);
    return {
      id,
      userId: uid,
      name: valid.name,
      category: valid.category,
      originalPrice: valid.originalPrice,
      currentPrice: valid.currentPrice,
      targetBudget: valid.targetBudget,
      qualityScore: valid.qualityScore,
      storeName: valid.storeName || '',
      storeUrl: valid.storeUrl || '',
      location: valid.location || '',
      currencyCode: valid.currencyCode,
      imageUrl: valid.imageUrl,
      lastUpdated: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateTrackedDiscount(params: {
  userId: string;
  isFirebaseUser: boolean;
  id: string;
  patch: Partial<TrackedDiscountInput>;
}): Promise<{ currentPrice?: number; originalPrice?: number; targetBudget?: number; lastUpdated: string }> {
  const cleanPatch: Record<string, unknown> = {};
  if (params.patch.currentPrice !== undefined) {
    const num = parseRequiredNumber(params.patch.currentPrice, { allowZero: true, min: 0 });
    if (num === null) throw new Error('Please enter a valid current price.');
    cleanPatch.currentPrice = num;
  }
  if (params.patch.originalPrice !== undefined) {
    const num = parseRequiredNumber(params.patch.originalPrice, { allowZero: false, min: 0.01 });
    if (num === null) throw new Error('Please enter a valid original price greater than 0.');
    cleanPatch.originalPrice = num;
  }
  if (params.patch.targetBudget !== undefined) {
    const num = parseRequiredNumber(params.patch.targetBudget, { allowZero: true, min: 0 });
    if (num === null) throw new Error('Please enter a valid target budget.');
    cleanPatch.targetBudget = num;
  }
  if (params.patch.qualityScore !== undefined) {
    const num = parseRequiredNumber(params.patch.qualityScore, { allowZero: false, min: 1, max: 10 });
    if (num === null) throw new Error('Quality score must be between 1 and 10.');
    cleanPatch.qualityScore = num;
  }
  if (params.patch.storeName !== undefined) {
    cleanPatch.storeName = params.patch.storeName.trim().slice(0, 120);
  }
  if (params.patch.storeUrl !== undefined) {
    const raw = params.patch.storeUrl.trim();
    const safe = raw ? sanitizeHttpUrl(raw) : '';
    if (raw && !safe) throw new Error('Store URL must start with https:// or http://.');
    cleanPatch.storeUrl = safe;
  }
  if (params.patch.location !== undefined) {
    cleanPatch.location = params.patch.location.trim().slice(0, 160);
  }

  if (!params.isFirebaseUser) {
    const res = await apiRequest<{ item: TrackedDiscount }>(
      `/api/discounts/tracked/${encodeURIComponent(params.id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(cleanPatch),
      }
    );
    return {
      currentPrice: res.item.currentPrice,
      originalPrice: res.item.originalPrice,
      targetBudget: res.item.targetBudget,
      lastUpdated: res.item.lastUpdated,
    };
  }

  const path = `${COLLECTION}/${params.id}`;
  try {
    await updateDoc(doc(db, COLLECTION, params.id), {
      ...cleanPatch,
      lastUpdated: serverTimestamp(),
    });
    return {
      currentPrice: typeof cleanPatch.currentPrice === 'number' ? cleanPatch.currentPrice : undefined,
      originalPrice: typeof cleanPatch.originalPrice === 'number' ? cleanPatch.originalPrice : undefined,
      targetBudget: typeof cleanPatch.targetBudget === 'number' ? cleanPatch.targetBudget : undefined,
      lastUpdated: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTrackedDiscount(params: {
  isFirebaseUser: boolean;
  id: string;
}): Promise<void> {
  if (!params.isFirebaseUser) {
    await apiRequest(`/api/discounts/tracked/${encodeURIComponent(params.id)}`, {
      method: 'DELETE',
    });
    return;
  }

  const path = `${COLLECTION}/${params.id}`;
  try {
    await deleteDoc(doc(db, COLLECTION, params.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function batchDeleteTrackedDiscounts(params: {
  isFirebaseUser: boolean;
  ids: string[];
}): Promise<void> {
  const uniqueIds = Array.from(new Set(params.ids.filter((id) => Boolean(id?.trim()))));
  if (uniqueIds.length === 0) return;

  if (!params.isFirebaseUser) {
    await Promise.all(
      uniqueIds.map((id) =>
        apiRequest(`/api/discounts/tracked/${encodeURIComponent(id)}`, { method: 'DELETE' })
      )
    );
    return;
  }

  // Keep each batch safely below Firestore's 500-operation writeBatch limit
  const BATCH_CHUNK = 450;
  try {
    for (let i = 0; i < uniqueIds.length; i += BATCH_CHUNK) {
      const batch = writeBatch(db);
      for (const id of uniqueIds.slice(i, i + BATCH_CHUNK)) {
        batch.delete(doc(db, COLLECTION, id));
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, COLLECTION);
  }
}

export { calculateDiscountMetrics };
