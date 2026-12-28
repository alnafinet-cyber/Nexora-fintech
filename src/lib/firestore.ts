import {
  collection,
  deleteDoc,
  doc,
  documentId,
  enableNetwork,
  getDoc,
  getDocFromCache,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  Timestamp,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db, handleFirestoreError, isFirestoreOfflineError, OperationType } from './firebase';
import type {
  ActivityItem,
  CalculatorRecord,
  NotificationSettings,
  SavedInvestment,
  SavedProduct,
  UserProfile,
} from '../types';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function sanitizeOptionalHttpUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) return null;
  return trimmed.slice(0, 1000);
}

export interface PaginatedResult<T> {
  items: T[];
  hasMore: boolean;
  cursor: QueryDocumentSnapshot<DocumentData> | null;
}

export const WORKSPACE_LIMITS = {
  calculatorHistory: 20,
  savedProducts: 24,
  savedInvestments: 24,
  activityLogs: 20,
} as const;

const DEFAULT_NOTIFICATIONS: NotificationSettings = {
  accountAlerts: true,
  productPriceAlerts: true,
  investmentUpdates: true,
  calculatorSummaries: false,
  pushEnabled: false,
  marketUpdates: true,
};

function mapUserProfileDoc(uid: string, d: DocumentData, fallbackEmail: string): UserProfile {
  return {
    id: uid,
    email: String(d.email || fallbackEmail),
    fullName: String(d.fullName || 'Nexora User'),
    countryCode: String(d.countryCode || 'US'),
    currencyCode: String(d.currencyCode || 'USD'),
    gender: String(d.gender || ''),
    profession: String(d.profession || ''),
    age: typeof d.age === 'number' && Number.isFinite(d.age) && d.age >= 1 && d.age <= 120 ? Math.floor(d.age) : null,
    religion: String(d.religion || ''),
    avatarDataUrl: null,
    emailVerified: Boolean(d.emailVerified),
    theme: d.theme === 'light' ? 'light' : 'dark',
    notifications: {
      ...DEFAULT_NOTIFICATIONS,
      ...(typeof d.notifications === 'object' && d.notifications ? d.notifications : {}),
    },
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

export async function getFirestoreUserProfile(uid: string, fallbackEmail: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return mapUserProfileDoc(uid, snap.data(), fallbackEmail);
  } catch (err) {
    if (isFirestoreOfflineError(err)) {
      // 1) Serve locally cached profile immediately if available
      try {
        const cached = await getDocFromCache(ref);
        if (cached.exists()) {
          return mapUserProfileDoc(uid, cached.data(), fallbackEmail);
        }
      } catch {
        // Not in cache yet — retry network once below
      }
      // 2) Re-enable network transport and retry once before surfacing error
      try {
        await enableNetwork(db);
        const retrySnap = await getDoc(ref);
        if (!retrySnap.exists()) return null;
        return mapUserProfileDoc(uid, retrySnap.data(), fallbackEmail);
      } catch (retryErr) {
        if (isFirestoreOfflineError(retryErr)) {
          throw retryErr;
        }
        handleFirestoreError(retryErr, OperationType.GET, path);
      }
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createFirestoreUserProfile(params: {
  uid: string;
  email: string;
  fullName: string;
  countryCode: string;
  currencyCode: string;
  gender?: string;
  profession?: string;
  age?: number | null;
  religion?: string;
  theme: 'dark' | 'light';
  emailVerified: boolean;
  initialActivityDescription?: string;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  const email = params.email.trim().slice(0, 254);
  const fullName = params.fullName.trim().slice(0, 120) || 'Nexora User';
  const countryCode = params.countryCode.toUpperCase().slice(0, 3);
  const currencyCode = params.currencyCode.toUpperCase().slice(0, 3);
  const gender = (params.gender || '').slice(0, 60);
  const profession = (params.profession || '').slice(0, 80);
  const age =
    typeof params.age === 'number' && Number.isFinite(params.age) && params.age >= 1 && params.age <= 120
      ? Math.floor(params.age)
      : null;
  const religion = (params.religion || '').trim().slice(0, 60);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', params.uid), {
      userId: params.uid,
      email,
      fullName,
      countryCode,
      currencyCode,
      gender,
      profession,
      age,
      religion,
      theme: params.theme,
      emailVerified: params.emailVerified,
      notifications: DEFAULT_NOTIFICATIONS,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (params.initialActivityDescription) {
      const logId = makeDocId('log');
      batch.set(doc(db, 'users', params.uid, 'activityLogs', logId), {
        userId: params.uid,
        category: 'account',
        description: params.initialActivityDescription.slice(0, 280),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    const nowIso = new Date().toISOString();
    return {
      id: params.uid,
      email,
      fullName,
      countryCode,
      currencyCode,
      gender,
      profession,
      age,
      religion,
      avatarDataUrl: null,
      emailVerified: params.emailVerified,
      theme: params.theme,
      notifications: { ...DEFAULT_NOTIFICATIONS },
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateFirestoreUserProfile(
  uid: string,
  patch: Partial<{
    fullName: string;
    gender: string;
    profession: string;
    age: number | null;
    religion: string;
    countryCode: string;
    currencyCode: string;
    theme: 'dark' | 'light';
    notifications: NotificationSettings;
  }>
): Promise<void> {
  const path = `users/${uid}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.fullName !== undefined) clean.fullName = patch.fullName.trim().slice(0, 120);
  if (patch.gender !== undefined) clean.gender = patch.gender.slice(0, 60);
  if (patch.profession !== undefined) clean.profession = patch.profession.slice(0, 80);
  if (patch.age !== undefined) {
    clean.age =
      typeof patch.age === 'number' && Number.isFinite(patch.age) && patch.age >= 1 && patch.age <= 120
        ? Math.floor(patch.age)
        : null;
  }
  if (patch.religion !== undefined) clean.religion = patch.religion.trim().slice(0, 60);
  if (patch.countryCode !== undefined) clean.countryCode = patch.countryCode.toUpperCase().slice(0, 3);
  if (patch.currencyCode !== undefined) clean.currencyCode = patch.currencyCode.toUpperCase().slice(0, 3);
  if (patch.theme !== undefined) clean.theme = patch.theme;
  if (patch.notifications !== undefined) {
    clean.notifications = {
      accountAlerts: Boolean(patch.notifications.accountAlerts),
      productPriceAlerts: Boolean(patch.notifications.productPriceAlerts),
      investmentUpdates: Boolean(patch.notifications.investmentUpdates),
      calculatorSummaries: Boolean(patch.notifications.calculatorSummaries),
      pushEnabled: Boolean(patch.notifications.pushEnabled),
      marketUpdates: Boolean(patch.notifications.marketUpdates),
    };
  }
  try {
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

function mapCalculatorDoc(uid: string, snap: QueryDocumentSnapshot<DocumentData>): CalculatorRecord {
  const d = snap.data();
  return {
    id: snap.id,
    userId: uid,
    calculatorType: d.calculatorType,
    title: String(d.title || ''),
    currencyCode: String(d.currencyCode || 'USD'),
    inputs: (d.inputs || {}) as Record<string, unknown>,
    summary: (d.summary || {}) as Record<string, string | number>,
    createdAt: tsToIso(d.createdAt),
  };
}

function mapProductDoc(uid: string, snap: QueryDocumentSnapshot<DocumentData>): SavedProduct {
  const d = snap.data();
  return {
    id: snap.id,
    userId: uid,
    name: String(d.name || ''),
    retailer: String(d.retailer || ''),
    priceText: String(d.priceText || ''),
    numericPrice: typeof d.numericPrice === 'number' ? d.numericPrice : undefined,
    targetPrice: typeof d.targetPrice === 'number' ? d.targetPrice : undefined,
    originalPriceText: d.originalPriceText ? String(d.originalPriceText) : undefined,
    savingsText: d.savingsText ? String(d.savingsText) : undefined,
    category: d.category ? String(d.category) : undefined,
    url: d.url ? String(d.url) : undefined,
    imageUrl: d.imageUrl ? String(d.imageUrl) : undefined,
    notes: d.notes ? String(d.notes) : undefined,
    countryCode: String(d.countryCode || 'US'),
    currencyCode: String(d.currencyCode || 'USD'),
    priceAlertEnabled: Boolean(d.priceAlertEnabled),
    verifiedAt: String(d.verifiedAt || ''),
    createdAt: tsToIso(d.createdAt),
  };
}

function mapInvestmentDoc(uid: string, snap: QueryDocumentSnapshot<DocumentData>): SavedInvestment {
  const d = snap.data();
  return {
    id: snap.id,
    userId: uid,
    assetName: String(d.assetName || ''),
    symbol: d.symbol ? String(d.symbol) : undefined,
    category: d.category,
    riskLevel: String(d.riskLevel || ''),
    horizon: d.horizon ? String(d.horizon) : undefined,
    notes: d.notes ? String(d.notes) : undefined,
    sourceUrl: d.sourceUrl ? String(d.sourceUrl) : undefined,
    targetBuyPrice: typeof d.targetBuyPrice === 'number' ? d.targetBuyPrice : undefined,
    priceAlertEnabled: Boolean(d.priceAlertEnabled),
    createdAt: tsToIso(d.createdAt),
  };
}

function mapActivityDoc(uid: string, snap: QueryDocumentSnapshot<DocumentData>): ActivityItem {
  const d = snap.data();
  return {
    id: snap.id,
    userId: uid,
    category: d.category,
    description: String(d.description || ''),
    createdAt: tsToIso(d.createdAt),
  };
}

const MAX_QUERY_LIMIT = 50;

async function listOwnerSubcollection<T>(
  uid: string,
  subcollection: string,
  pageSize: number,
  mapper: (uid: string, docSnap: QueryDocumentSnapshot<DocumentData>) => T,
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<T>> {
  const colPath = `users/${uid}/${subcollection}`;
  const size = Number.isFinite(pageSize)
    ? Math.min(MAX_QUERY_LIMIT, Math.max(1, Math.floor(pageSize)))
    : WORKSPACE_LIMITS.calculatorHistory;
  try {
    const base = [
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
    ];
    const q = cursor
      ? query(collection(db, colPath), ...base, startAfter(cursor), limit(size + 1))
      : query(collection(db, colPath), ...base, limit(size + 1));
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > size;
    const docs = hasMore ? snap.docs.slice(0, size) : snap.docs;
    return {
      items: docs.map((d) => mapper(uid, d)),
      hasMore,
      cursor: docs.length > 0 ? docs[docs.length - 1] : null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export function listCalculatorHistory(
  uid: string,
  pageSize: number = WORKSPACE_LIMITS.calculatorHistory,
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<CalculatorRecord>> {
  return listOwnerSubcollection(uid, 'calculatorHistory', pageSize, mapCalculatorDoc, cursor);
}

export function listSavedProducts(
  uid: string,
  pageSize: number = WORKSPACE_LIMITS.savedProducts,
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<SavedProduct>> {
  return listOwnerSubcollection(uid, 'savedProducts', pageSize, mapProductDoc, cursor);
}

export function listSavedInvestments(
  uid: string,
  pageSize: number = WORKSPACE_LIMITS.savedInvestments,
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<SavedInvestment>> {
  return listOwnerSubcollection(uid, 'savedInvestments', pageSize, mapInvestmentDoc, cursor);
}

export function listActivityLogs(
  uid: string,
  pageSize: number = WORKSPACE_LIMITS.activityLogs,
  cursor?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedResult<ActivityItem>> {
  return listOwnerSubcollection(uid, 'activityLogs', pageSize, mapActivityDoc, cursor);
}

export async function loadFirestoreWorkspace(uid: string): Promise<{
  calculatorHistory: CalculatorRecord[];
  savedProducts: SavedProduct[];
  savedInvestments: SavedInvestment[];
  activity: ActivityItem[];
}> {
  // Activity logs are intentionally excluded from boot reads since no boot screen displays them.
  const [calcPage, prodPage, invPage] = await Promise.all([
    listCalculatorHistory(uid, WORKSPACE_LIMITS.calculatorHistory),
    listSavedProducts(uid, WORKSPACE_LIMITS.savedProducts),
    listSavedInvestments(uid, WORKSPACE_LIMITS.savedInvestments),
  ]);

  return {
    calculatorHistory: calcPage.items,
    savedProducts: prodPage.items,
    savedInvestments: invPage.items,
    activity: [],
  };
}

export async function saveFirestoreProduct(uid: string, item: Omit<SavedProduct, 'id' | 'userId' | 'createdAt'>): Promise<SavedProduct> {
  const id = makeDocId('prod');
  const path = `users/${uid}/savedProducts/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'savedProducts', id), {
      userId: uid,
      name: item.name.slice(0, 200),
      retailer: item.retailer.slice(0, 120),
      priceText: item.priceText.slice(0, 64),
      numericPrice: typeof item.numericPrice === 'number' ? item.numericPrice : null,
      targetPrice: typeof item.targetPrice === 'number' ? item.targetPrice : null,
      originalPriceText: item.originalPriceText ? item.originalPriceText.slice(0, 64) : null,
      savingsText: item.savingsText ? item.savingsText.slice(0, 64) : null,
      category: item.category ? item.category.slice(0, 80) : null,
      url: sanitizeOptionalHttpUrl(item.url),
      imageUrl: sanitizeOptionalHttpUrl(item.imageUrl),
      notes: item.notes ? item.notes.slice(0, 500) : null,
      countryCode: item.countryCode.toUpperCase().slice(0, 3),
      currencyCode: item.currencyCode.toUpperCase().slice(0, 3),
      priceAlertEnabled: Boolean(item.priceAlertEnabled),
      verifiedAt: item.verifiedAt.slice(0, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ...item, id, userId: uid, createdAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateFirestoreProductAlert(
  uid: string,
  productId: string,
  patch: { targetPrice: number | null; priceAlertEnabled: boolean }
): Promise<void> {
  const path = `users/${uid}/savedProducts/${productId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'savedProducts', productId), {
      targetPrice: patch.targetPrice,
      priceAlertEnabled: patch.priceAlertEnabled,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteFirestoreProduct(uid: string, productId: string): Promise<void> {
  const path = `users/${uid}/savedProducts/${productId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedProducts', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveFirestoreInvestment(uid: string, item: Omit<SavedInvestment, 'id' | 'userId' | 'createdAt'>): Promise<SavedInvestment> {
  const id = makeDocId('inv');
  const path = `users/${uid}/savedInvestments/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'savedInvestments', id), {
      userId: uid,
      assetName: item.assetName.slice(0, 160),
      symbol: item.symbol ? item.symbol.slice(0, 24) : null,
      category: item.category,
      riskLevel: item.riskLevel.slice(0, 60),
      horizon: item.horizon ? item.horizon.slice(0, 60) : null,
      notes: item.notes ? item.notes.slice(0, 500) : null,
      sourceUrl: sanitizeOptionalHttpUrl(item.sourceUrl),
      targetBuyPrice: typeof item.targetBuyPrice === 'number' ? item.targetBuyPrice : null,
      priceAlertEnabled: Boolean(item.priceAlertEnabled),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ...item, id, userId: uid, createdAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteFirestoreInvestment(uid: string, investmentId: string): Promise<void> {
  const path = `users/${uid}/savedInvestments/${investmentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedInvestments', investmentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveFirestoreFcmToken(uid: string, token: string): Promise<void> {
  const tokenId = `web_${token.slice(-16).replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const path = `users/${uid}/fcmTokens/${tokenId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'fcmTokens', tokenId), {
      userId: uid,
      token: token.slice(0, 4096),
      platform: 'web',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function logFirestoreActivity(
  uid: string,
  category: ActivityItem['category'],
  description: string
): Promise<void> {
  const id = makeDocId('log');
  const path = `users/${uid}/activityLogs/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'activityLogs', id), {
      userId: uid,
      category,
      description: description.slice(0, 280),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log write
  }
}
