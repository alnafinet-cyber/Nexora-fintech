import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface StoredUser {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  passwordSalt: string;
  countryCode: string;
  currencyCode: string;
  gender: string;
  profession: string;
  age?: number | null;
  religion?: string;
  avatarDataUrl: string | null;
  emailVerified: boolean;
  termsAcceptedAt: string;
  theme: 'dark' | 'light';
  notifications: {
    accountAlerts: boolean;
    productPriceAlerts: boolean;
    investmentUpdates: boolean;
    calculatorSummaries: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
}

export interface StoredPasswordReset {
  tokenHash: string;
  userId: string;
  expiresAt: string;
  used: boolean;
}

export interface CalculatorRecord {
  id: string;
  userId: string;
  calculatorType: 'income-expense' | 'budget' | 'savings' | 'compound-interest' | 'loan' | 'net-worth';
  title: string;
  currencyCode: string;
  inputs: Record<string, unknown>;
  summary: Record<string, string | number>;
  createdAt: string;
}

export interface SavedProduct {
  id: string;
  userId: string;
  name: string;
  retailer: string;
  priceText: string;
  originalPriceText?: string;
  savingsText?: string;
  url?: string;
  notes?: string;
  countryCode: string;
  currencyCode: string;
  verifiedAt: string;
  createdAt: string;
}

export interface SavedInvestment {
  id: string;
  userId: string;
  assetName: string;
  symbol?: string;
  category: 'Stocks' | 'ETFs' | 'Mutual Funds' | 'Gold' | 'Cryptocurrency';
  riskLevel: string;
  horizon?: string;
  notes?: string;
  sourceUrl?: string;
  createdAt: string;
}

export interface ActivityItem {
  id: string;
  userId: string;
  category: 'account' | 'calculate' | 'discount' | 'investment';
  description: string;
  createdAt: string;
}

export interface TrackedDiscountRecord {
  id: string;
  userId: string;
  name: string;
  category: string;
  originalPrice: number;
  currentPrice: number;
  targetBudget: number;
  qualityScore: number;
  storeName: string;
  storeUrl: string;
  location: string;
  currencyCode?: string;
  imageUrl?: string;
  lastUpdated: string;
}

interface StoreShape {
  users: StoredUser[];
  sessions: StoredSession[];
  passwordResets: StoredPasswordReset[];
  calculatorHistory: CalculatorRecord[];
  savedProducts: SavedProduct[];
  trackedDiscounts: TrackedDiscountRecord[];
  savedInvestments: SavedInvestment[];
  activity: ActivityItem[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'nexora-store.json');

const EMPTY_STORE: StoreShape = {
  users: [],
  sessions: [],
  passwordResets: [],
  calculatorHistory: [],
  savedProducts: [],
  trackedDiscounts: [],
  savedInvestments: [],
  activity: [],
};

function ensureStoreFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(EMPTY_STORE, null, 2), { mode: 0o600 });
  }
}

export function readStore(): StoreShape {
  ensureStoreFile();
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreShape>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      passwordResets: Array.isArray(parsed.passwordResets) ? parsed.passwordResets : [],
      calculatorHistory: Array.isArray(parsed.calculatorHistory) ? parsed.calculatorHistory : [],
      savedProducts: Array.isArray(parsed.savedProducts) ? parsed.savedProducts : [],
      trackedDiscounts: Array.isArray(parsed.trackedDiscounts) ? parsed.trackedDiscounts : [],
      savedInvestments: Array.isArray(parsed.savedInvestments) ? parsed.savedInvestments : [],
      activity: Array.isArray(parsed.activity) ? parsed.activity : [],
    };
  } catch {
    return { ...EMPTY_STORE };
  }
}

export function writeStore(store: StoreShape): void {
  ensureStoreFile();
  const tmpPath = path.resolve(DATA_DIR, `nexora-store.${crypto.randomBytes(6).toString('hex')}.tmp`);
  if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
}

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createRawToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function sanitizeUser(user: StoredUser) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    countryCode: user.countryCode,
    currencyCode: user.currencyCode,
    gender: user.gender,
    profession: user.profession,
    age: typeof user.age === 'number' ? user.age : null,
    religion: user.religion || '',
    avatarDataUrl: user.avatarDataUrl,
    emailVerified: user.emailVerified,
    theme: user.theme,
    notifications: user.notifications,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function recordActivity(
  store: StoreShape,
  userId: string,
  category: ActivityItem['category'],
  description: string
): void {
  store.activity.unshift({
    id: crypto.randomUUID(),
    userId,
    category,
    description: description.slice(0, 220),
    createdAt: new Date().toISOString(),
  });
  const userItems = store.activity.filter((a) => a.userId === userId);
  if (userItems.length > 60) {
    const keepIds = new Set(userItems.slice(0, 60).map((i) => i.id));
    store.activity = store.activity.filter((a) => a.userId !== userId || keepIds.has(a.id));
  }
}

export function isValidSafeUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2000) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
