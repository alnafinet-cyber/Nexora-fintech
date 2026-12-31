import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { initializeApp as initializeAdminApp, getApps as getAdminApps, getApp as getAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { GoogleGenAI } from '@google/genai';
import {
  readStore,
  writeStore,
  hashPassword,
  verifyPassword,
  hashToken,
  createRawToken,
  sanitizeUser,
  recordActivity,
  isValidSafeUrl,
  type StoredUser,
  type CalculatorRecord,
} from './server/store.ts';
import { TTLCache, createRateLimiter } from './server/cache.ts';
import { isEmailConfigured, sendNexoraEmail, type NexoraEmailKind } from './server/email.ts';
import { fetchMarketSnapshot, getMarketProviderStatus, normalizeSymbol } from './server/market.ts';
import { isProductFeedConfigured, searchStructuredProducts } from './server/products.ts';
import { discoverOnlineDeals, isDealDiscoveryConfigured } from './server/services/dealDiscoveryService.ts';
import {
  findNearbyStores,
  isNearbyStoreConfigured,
  resolveApproximateLocationByIp,
  reverseGeocodeCoordinates,
} from './server/services/nearbyStoreService.ts';
import { generateDealVerdict, isAiVerdictConfigured } from './server/services/aiVerdictService.ts';
import { isElasticsearchProxyConfigured, queryElasticsearchProxy } from './server/services/searchProxyService.ts';
import { runUnifiedPriceLookup } from './server/services/unifiedProductTrackerService.ts';
import { getMultiSourceProviderStatus, searchMultiSourceDeals, type QualityLevel } from './server/services/multiSourceDealService.ts';
import {
  attachWebImagesToDeals,
  discoverGroundedDealsWithAI,
  enhanceIntentWithAI,
  parseSearchIntentDeterministic,
  rankAndFilterSmartDeals,
  type DealSortMode,
  type SmartDealCandidate,
} from './server/services/smartDiscountEngine.ts';
import {
  fetchLiveProductPageDetails,
  searchLiveCountryRetailers,
} from './server/services/liveRetailerService.ts';
import { fetchLiveDiscountAndPriceNews } from './server/services/liveDiscountNewsService.ts';
import { fetchLiveMarketNews } from './server/services/liveMarketNewsService.ts';
import { getCountryShoppingConfig } from './src/data/countryRetailers.ts';
import { AgentServiceError, runNexoraAgent } from './server/agent.ts';
import {
  appendConversationTurn,
  clearUserAgentMemory,
  createUserConversation,
  deleteUserConversation,
  getUserAgentMemory,
  getUserConversation,
  listUserConversations,
  updateUserAgentMemory,
} from './server/agent-memory.ts';
import {
  isValidConversationId,
  sanitizeConversationHistory,
  sanitizeText,
  validateUserMessage,
} from './server/agent-validation.ts';
import { generateSmartInvestmentPlan } from './server/investment-planner.ts';
import {
  TranslationValidationError,
  detectLanguages,
  getTranslationUsageSummary,
  translateTexts,
} from './server/translation.ts';
import { GLOSSARY_VERSION, getGlossaryEntries } from './server/translation-glossary.ts';
import { translateUiStrings } from './server/services/uiTranslationService.ts';
import {
  getCountryEssentialsCatalog,
  researchProductForCountry,
} from './server/services/countryEssentialsService.ts';
import { isLanguageCode } from './src/i18n/languages.ts';

// Load Firebase projectId (no IAM required for verifyIdToken)
let firebaseProjectId = '';
try {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const rawCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    if (rawCfg.projectId && rawCfg.projectId !== 'remixed-project-id') {
      firebaseProjectId = rawCfg.projectId;
    }
  }
} catch {
  firebaseProjectId = '';
}
const adminApp = firebaseProjectId
  ? getAdminApps().length
    ? getAdminApp()
    : initializeAdminApp({ projectId: firebaseProjectId })
  : null;

const searchResponseCache = new TTLCache<unknown>(200);
const rateLimitSearch = createRateLimiter({ windowMs: 60_000, maxRequests: 20, keyPrefix: 'search' });
const rateLimitEmail = createRateLimiter({ windowMs: 60_000 * 5, maxRequests: 5, keyPrefix: 'email' });
const rateLimitMarket = createRateLimiter({ windowMs: 60_000, maxRequests: 30, keyPrefix: 'market' });
const rateLimitAgentChat = createRateLimiter({ windowMs: 60_000, maxRequests: 15, keyPrefix: 'agent-chat' });
const rateLimitAgentCrud = createRateLimiter({ windowMs: 60_000, maxRequests: 45, keyPrefix: 'agent-crud' });
const rateLimitTranslate = createRateLimiter({ windowMs: 60_000, maxRequests: 30, keyPrefix: 'translate' });
const rateLimitUiTranslate = createRateLimiter({ windowMs: 60_000, maxRequests: 90, keyPrefix: 'ui-translate' });
const rateLimitEssentials = createRateLimiter({ windowMs: 60_000, maxRequests: 40, keyPrefix: 'essentials' });
const SESSION_COOKIE_NAME = 'nexora_session';

const PORT = Number(process.env.PORT || 3000);
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const RESET_TTL_MS = 1000 * 60 * 30; // 30 minutes

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface AuthedRequest extends Request {
  user?: StoredUser;
  sessionTokenHash?: string;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '3mb' }));

// Private API & user-scoped routes must never be cached by shared proxies/CDNs
app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
  res.set({
    'Cache-Control': 'private, max-age=0, no-store',
    Pragma: 'no-cache',
    Vary: 'Authorization',
  });
  next();
});

// Minimal in-memory rate limiter for sensitive auth routes
const authAttempts = new Map<string, { count: number; resetAt: number }>();
function rateLimitAuth(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const bucket = authAttempts.get(key);
  if (!bucket || bucket.resetAt < now) {
    authAttempts.set(key, { count: 1, resetAt: now + 60_000 });
    return next();
  }
  if (bucket.count >= 25) {
    return res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
  }
  bucket.count += 1;
  return next();
}

function parseSessionCookie(req: Request): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      const value = decodeURIComponent(part.slice(idx + 1).trim());
      return value.length >= 20 ? value : null;
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return req.secure || proto === 'https';
}

function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const https = isHttpsRequest(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
    ...(https ? ['Secure', 'Partitioned'] : []),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
    ...(https ? ['Secure', 'Partitioned'] : []),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function isValidMutationOrigin(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'NexoraFintech') return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.get('host') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length >= 20 ? token : null;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const bearerToken = getBearerToken(req);
  const cookieToken = !bearerToken ? parseSessionCookie(req) : null;
  const rawToken = bearerToken || cookieToken;
  if (!rawToken) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  // Enforce CSRF protection on cookie-authenticated mutations
  if (cookieToken && !isValidMutationOrigin(req)) {
    return res.status(403).json({ error: 'Request origin validation failed.' });
  }

  // 1. Check legacy custom session token (preserves existing users & data)
  const tokenHash = hashToken(rawToken);
  const store = readStore();
  const now = Date.now();
  const session = store.sessions.find(
    (s) => s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > now
  );
  if (session) {
    const user = store.users.find((u) => u.id === session.userId);
    if (user) {
      req.user = user;
      req.sessionTokenHash = tokenHash;
      return next();
    }
  }

  // 2. Verify Firebase Auth ID token (no IAM required)
  if (adminApp && rawToken.split('.').length === 3) {
    try {
      const decoded = await getAdminAuth(adminApp).verifyIdToken(rawToken);
      const headerCountry = typeof req.headers['x-nexora-country'] === 'string' ? req.headers['x-nexora-country'].toUpperCase().slice(0, 3) : 'US';
      const headerCurrency = typeof req.headers['x-nexora-currency'] === 'string' ? req.headers['x-nexora-currency'].toUpperCase().slice(0, 3) : 'USD';
      const safeCountry = /^[A-Z]{2,3}$/.test(headerCountry) ? headerCountry : 'US';
      const safeCurrency = /^[A-Z]{3}$/.test(headerCurrency) ? headerCurrency : 'USD';
      req.user = {
        id: decoded.uid,
        email: decoded.email || '',
        fullName: (typeof decoded.name === 'string' && decoded.name.trim()) ? decoded.name.trim() : (decoded.email || 'Nexora User').split('@')[0],
        passwordHash: '',
        passwordSalt: '',
        countryCode: safeCountry,
        currencyCode: safeCurrency,
        gender: '',
        profession: '',
        avatarDataUrl: typeof decoded.picture === 'string' ? decoded.picture : null,
        emailVerified: Boolean(decoded.email_verified),
        termsAcceptedAt: new Date().toISOString(),
        theme: 'dark',
        notifications: {
          accountAlerts: true,
          productPriceAlerts: true,
          investmentUpdates: true,
          calculatorSummaries: false,
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired authentication token. Please sign in again.' });
    }
  }

  return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
}

function extractCitations(steps: unknown): Array<{ url: string; title: string }> {
  const seen = new Map<string, { url: string; title: string }>();
  if (!Array.isArray(steps)) return [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as { type?: string; content?: Array<{ type?: string; annotations?: Array<{ type?: string; url?: string; title?: string; name?: string }> }>; result?: Array<{ places?: Array<{ url?: string; name?: string }> }> };
    if (s.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if ((ann?.type === 'url_citation' || ann?.type === 'place_citation') && isValidSafeUrl(ann.url)) {
              if (!seen.has(ann.url)) {
                seen.set(ann.url, {
                  url: ann.url,
                  title: (ann.title || ann.name || new URL(ann.url).hostname).slice(0, 120),
                });
              }
            }
          }
        }
      }
    } else if (s.type === 'google_maps_result' && Array.isArray(s.result)) {
      for (const r of s.result) {
        if (!Array.isArray(r?.places)) continue;
        for (const place of r.places) {
          if (isValidSafeUrl(place?.url) && !seen.has(place.url)) {
            seen.set(place.url, {
              url: place.url,
              title: (place.name || 'Google Maps Place').slice(0, 120),
            });
          }
        }
      }
    }
  }
  return Array.from(seen.values());
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(msg)) {
    return { status: 502, message: 'Live research service is temporarily unavailable. Please try again shortly.' };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
    return { status: 429, message: 'Live research rate limit reached. Please wait a moment and try again.' };
  }
  return { status: 502, message: 'Unable to retrieve live research data right now. Please try again shortly.' };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

// ---------- AUTH ROUTES ----------

app.post('/api/auth/register', rateLimitAuth, (req: Request, res: Response) => {
  const { fullName, email, password, confirmPassword, countryCode, currencyCode, gender, profession, age, religion, termsAccepted } = req.body ?? {};

  const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanCountry = typeof countryCode === 'string' ? countryCode.trim().toUpperCase().slice(0, 3) : 'US';
  const cleanCurrency = typeof currencyCode === 'string' ? currencyCode.trim().toUpperCase().slice(0, 3) : 'USD';
  const cleanGender = typeof gender === 'string' ? gender.trim().slice(0, 40) : '';
  const cleanProfession = typeof profession === 'string' ? profession.trim().slice(0, 60) : 'Employee';
  const parsedAge = age === '' || age === null || age === undefined ? null : Number(age);
  if (parsedAge !== null && (!Number.isFinite(parsedAge) || parsedAge < 1 || parsedAge > 120)) {
    return res.status(400).json({ error: 'Age must be between 1 and 120.' });
  }
  const cleanAge = parsedAge === null ? null : Math.floor(parsedAge);
  const cleanReligion = typeof religion === 'string' ? religion.trim().slice(0, 60) : '';

  if (cleanName.length < 2 || cleanName.length > 100) {
    return res.status(400).json({ error: 'Please enter your full name (2 to 100 characters).' });
  }
  if (!isValidEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({ error: 'Passwords do not match.' });
  }
  if (termsAccepted !== true) {
    return res.status(400).json({ error: 'You must accept the Terms and Conditions to create an account.' });
  }

  const store = readStore();
  if (store.users.some((u) => u.email === cleanEmail)) {
    return res.status(409).json({ error: 'An account with this email address already exists.' });
  }

  const now = new Date().toISOString();
  const { hash, salt } = hashPassword(password);
  const newUser: StoredUser = {
    id: crypto.randomUUID(),
    email: cleanEmail,
    fullName: cleanName,
    passwordHash: hash,
    passwordSalt: salt,
    countryCode: cleanCountry || 'US',
    currencyCode: cleanCurrency || 'USD',
    gender: cleanGender,
    profession: cleanProfession || 'Employee',
    age: cleanAge,
    religion: cleanReligion,
    avatarDataUrl: null,
    emailVerified: false,
    termsAcceptedAt: now,
    theme: 'dark',
    notifications: {
      accountAlerts: true,
      productPriceAlerts: true,
      investmentUpdates: true,
      calculatorSummaries: false,
    },
    createdAt: now,
    updatedAt: now,
  };

  const rawToken = createRawToken();
  store.users.push(newUser);
  store.sessions.push({
    tokenHash: hashToken(rawToken),
    userId: newUser.id,
    createdAt: now,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
  });
  recordActivity(store, newUser.id, 'account', 'Created Nexora fin-calculator account');
  writeStore(store);
  setSessionCookie(req, res, rawToken);

  return res.status(201).json({
    token: rawToken,
    user: sanitizeUser(newUser),
  });
});

app.post('/api/auth/login', rateLimitAuth, (req: Request, res: Response) => {
  const { email, password } = req.body ?? {};
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!isValidEmail(cleanEmail) || typeof password !== 'string' || password.length === 0) {
    return res.status(400).json({ error: 'Please enter both your email address and password.' });
  }

  const store = readStore();
  const user = store.users.find((u) => u.email === cleanEmail);
  if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email address or password.' });
  }

  const now = new Date().toISOString();
  const rawToken = createRawToken();
  store.sessions = store.sessions.filter((s) => new Date(s.expiresAt).getTime() > Date.now());
  store.sessions.push({
    tokenHash: hashToken(rawToken),
    userId: user.id,
    createdAt: now,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
  });
  recordActivity(store, user.id, 'account', 'Signed in to Nexora fin-calculator');
  writeStore(store);
  setSessionCookie(req, res, rawToken);

  return res.json({
    token: rawToken,
    user: sanitizeUser(user),
  });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  const store = readStore();
  store.sessions = store.sessions.filter((s) => s.tokenHash !== req.sessionTokenHash);
  writeStore(store);
  clearSessionCookie(req, res);
  return res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  return res.json({ user: sanitizeUser(req.user!) });
});

app.post('/api/auth/forgot-password', rateLimitAuth, (req: Request, res: Response) => {
  const cleanEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!isValidEmail(cleanEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  const store = readStore();
  const user = store.users.find((u) => u.email === cleanEmail);
  if (!user) {
    // Generic message prevents account enumeration
    return res.json({
      message: 'If an account matches this email, password reset instructions have been prepared. Email delivery requires SMTP/Auth provider configuration.',
    });
  }
  const resetToken = createRawToken();
  store.passwordResets.push({
    tokenHash: hashToken(resetToken),
    userId: user.id,
    expiresAt: new Date(Date.now() + RESET_TTL_MS).toISOString(),
    used: false,
  });
  writeStore(store);

  return res.json({
    message: 'Reset request recorded. Outbound email delivery requires a configured email provider (e.g., Supabase Auth / SMTP).',
  });
});

app.post('/api/auth/reset-password', rateLimitAuth, (req: Request, res: Response) => {
  const { token, newPassword, confirmPassword } = req.body ?? {};
  if (typeof token !== 'string' || token.length < 20) {
    return res.status(400).json({ error: 'Invalid or expired reset token.' });
  }
  if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
  }
  if (newPassword !== confirmPassword) {
    return res.status(400).json({ error: 'Passwords do not match.' });
  }
  const tokenHash = hashToken(token);
  const store = readStore();
  const record = store.passwordResets.find(
    (r) => r.tokenHash === tokenHash && !r.used && new Date(r.expiresAt).getTime() > Date.now()
  );
  if (!record) {
    return res.status(400).json({ error: 'Invalid or expired reset token.' });
  }
  const user = store.users.find((u) => u.id === record.userId);
  if (!user) {
    return res.status(404).json({ error: 'Account not found.' });
  }
  const { hash, salt } = hashPassword(newPassword);
  user.passwordHash = hash;
  user.passwordSalt = salt;
  user.updatedAt = new Date().toISOString();
  record.used = true;
  store.sessions = store.sessions.filter((s) => s.userId !== user.id);
  recordActivity(store, user.id, 'account', 'Updated account password');
  writeStore(store);

  return res.json({ ok: true, message: 'Password updated successfully. Please sign in again.' });
});

// ---------- PROFILE & SETTINGS ROUTES ----------

app.patch('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const { fullName, countryCode, currencyCode, gender, profession, age, religion, theme, notifications } = req.body ?? {};
  const store = readStore();
  const user = store.users.find((u) => u.id === req.user!.id);
  if (!user) return res.status(404).json({ error: 'Account not found.' });

  if (typeof fullName === 'string') {
    const clean = fullName.trim();
    if (clean.length < 2 || clean.length > 100) {
      return res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
    }
    user.fullName = clean;
  }
  if (typeof countryCode === 'string' && countryCode.trim().length >= 2) {
    user.countryCode = countryCode.trim().toUpperCase().slice(0, 3);
  }
  if (typeof currencyCode === 'string' && currencyCode.trim().length === 3) {
    user.currencyCode = currencyCode.trim().toUpperCase();
  }
  if (typeof gender === 'string') {
    user.gender = gender.trim().slice(0, 40);
  }
  if (typeof profession === 'string') {
    user.profession = profession.trim().slice(0, 60);
  }
  if (age !== undefined) {
    if (age === '' || age === null) {
      user.age = null;
    } else {
      const parsedAge = Number(age);
      if (!Number.isFinite(parsedAge) || parsedAge < 1 || parsedAge > 120) {
        return res.status(400).json({ error: 'Age must be between 1 and 120.' });
      }
      user.age = Math.floor(parsedAge);
    }
  }
  if (typeof religion === 'string') {
    user.religion = religion.trim().slice(0, 60);
  }
  if (theme === 'dark' || theme === 'light') {
    user.theme = theme;
  }
  if (notifications && typeof notifications === 'object') {
    user.notifications = {
      accountAlerts: Boolean(notifications.accountAlerts),
      productPriceAlerts: Boolean(notifications.productPriceAlerts),
      investmentUpdates: Boolean(notifications.investmentUpdates),
      calculatorSummaries: Boolean(notifications.calculatorSummaries),
    };
  }
  user.updatedAt = new Date().toISOString();
  recordActivity(store, user.id, 'account', 'Updated profile or account preferences');
  writeStore(store);

  return res.json({ user: sanitizeUser(user) });
});

app.post('/api/profile/avatar', requireAuth, (req: AuthedRequest, res: Response) => {
  const { dataUrl } = req.body ?? {};
  if (dataUrl !== null) {
    if (typeof dataUrl !== 'string' || !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
      return res.status(400).json({ error: 'Please upload a valid PNG, JPEG, or WebP image.' });
    }
    if (dataUrl.length > 2_000_000) {
      return res.status(400).json({ error: 'Profile picture must be smaller than 1.5 MB.' });
    }
  }
  const store = readStore();
  const user = store.users.find((u) => u.id === req.user!.id);
  if (!user) return res.status(404).json({ error: 'Account not found.' });

  user.avatarDataUrl = dataUrl;
  user.updatedAt = new Date().toISOString();
  recordActivity(store, user.id, 'account', dataUrl ? 'Updated profile picture' : 'Removed profile picture');
  writeStore(store);

  return res.json({ user: sanitizeUser(user) });
});

// ---------- USER DATA ROUTES ----------

app.get('/api/user/data', requireAuth, (req: AuthedRequest, res: Response) => {
  const store = readStore();
  const uid = req.user!.id;
  return res.json({
    calculatorHistory: store.calculatorHistory.filter((r) => r.userId === uid).slice(0, 40),
    savedProducts: store.savedProducts.filter((p) => p.userId === uid).slice(0, 50),
    savedInvestments: store.savedInvestments.filter((i) => i.userId === uid).slice(0, 50),
    activity: store.activity.filter((a) => a.userId === uid).slice(0, 25),
  });
});

app.post('/api/calculators/history', requireAuth, (req: AuthedRequest, res: Response) => {
  const { calculatorType, title, currencyCode, inputs, summary } = req.body ?? {};
  const allowed = ['income-expense', 'budget', 'savings', 'compound-interest', 'loan', 'net-worth'];
  if (!allowed.includes(calculatorType)) {
    return res.status(400).json({ error: 'Invalid calculator type.' });
  }
  const store = readStore();
  const record: CalculatorRecord = {
    id: crypto.randomUUID(),
    userId: req.user!.id,
    calculatorType,
    title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 100) : calculatorType,
    currencyCode: typeof currencyCode === 'string' ? currencyCode.toUpperCase().slice(0, 3) : req.user!.currencyCode,
    inputs: inputs && typeof inputs === 'object' ? inputs : {},
    summary: summary && typeof summary === 'object' ? summary : {},
    createdAt: new Date().toISOString(),
  };
  store.calculatorHistory.unshift(record);
  const mine = store.calculatorHistory.filter((r) => r.userId === req.user!.id);
  if (mine.length > 50) {
    const keep = new Set(mine.slice(0, 50).map((m) => m.id));
    store.calculatorHistory = store.calculatorHistory.filter((r) => r.userId !== req.user!.id || keep.has(r.id));
  }
  recordActivity(store, req.user!.id, 'calculate', `Saved ${record.title}`);
  writeStore(store);
  return res.status(201).json({ record });
});

app.delete('/api/calculators/history/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const store = readStore();
  const before = store.calculatorHistory.length;
  store.calculatorHistory = store.calculatorHistory.filter(
    (r) => !(r.id === req.params.id && r.userId === req.user!.id)
  );
  if (store.calculatorHistory.length === before) {
    return res.status(404).json({ error: 'Calculation record not found.' });
  }
  writeStore(store);
  return res.json({ ok: true });
});

app.post('/api/discounts/saved', requireAuth, (req: AuthedRequest, res: Response) => {
  const { name, retailer, priceText, originalPriceText, savingsText, url, notes, countryCode, currencyCode, verifiedAt } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim() || typeof retailer !== 'string' || !retailer.trim()) {
    return res.status(400).json({ error: 'Product name and retailer are required.' });
  }
  if (url && !isValidSafeUrl(url)) {
    return res.status(400).json({ error: 'Invalid retailer URL.' });
  }
  const store = readStore();
  const item = {
    id: crypto.randomUUID(),
    userId: req.user!.id,
    name: name.trim().slice(0, 140),
    retailer: retailer.trim().slice(0, 100),
    priceText: typeof priceText === 'string' ? priceText.trim().slice(0, 40) : 'Price unverified',
    originalPriceText: typeof originalPriceText === 'string' ? originalPriceText.trim().slice(0, 40) : undefined,
    savingsText: typeof savingsText === 'string' ? savingsText.trim().slice(0, 40) : undefined,
    url: url || undefined,
    notes: typeof notes === 'string' ? notes.trim().slice(0, 300) : undefined,
    countryCode: typeof countryCode === 'string' ? countryCode.toUpperCase().slice(0, 3) : req.user!.countryCode,
    currencyCode: typeof currencyCode === 'string' ? currencyCode.toUpperCase().slice(0, 3) : req.user!.currencyCode,
    verifiedAt: typeof verifiedAt === 'string' ? verifiedAt : new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  store.savedProducts.unshift(item);
  recordActivity(store, req.user!.id, 'discount', `Saved product: ${item.name}`);
  writeStore(store);
  return res.status(201).json({ item });
});

app.delete('/api/discounts/saved/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const store = readStore();
  store.savedProducts = store.savedProducts.filter((p) => !(p.id === req.params.id && p.userId === req.user!.id));
  writeStore(store);
  return res.json({ ok: true });
});

app.post('/api/investments/saved', requireAuth, (req: AuthedRequest, res: Response) => {
  const { assetName, symbol, category, riskLevel, horizon, notes, sourceUrl } = req.body ?? {};
  const allowedCats = ['Stocks', 'ETFs', 'Mutual Funds', 'Gold', 'Cryptocurrency'];
  if (typeof assetName !== 'string' || !assetName.trim() || !allowedCats.includes(category)) {
    return res.status(400).json({ error: 'Valid asset name and category are required.' });
  }
  if (sourceUrl && !isValidSafeUrl(sourceUrl)) {
    return res.status(400).json({ error: 'Invalid source URL.' });
  }
  const store = readStore();
  const item = {
    id: crypto.randomUUID(),
    userId: req.user!.id,
    assetName: assetName.trim().slice(0, 120),
    symbol: typeof symbol === 'string' ? symbol.trim().slice(0, 20) : undefined,
    category,
    riskLevel: typeof riskLevel === 'string' ? riskLevel.trim().slice(0, 40) : 'Moderate',
    horizon: typeof horizon === 'string' ? horizon.trim().slice(0, 60) : undefined,
    notes: typeof notes === 'string' ? notes.trim().slice(0, 300) : undefined,
    sourceUrl: sourceUrl || undefined,
    createdAt: new Date().toISOString(),
  };
  store.savedInvestments.unshift(item);
  recordActivity(store, req.user!.id, 'investment', `Saved investment idea: ${item.assetName}`);
  writeStore(store);
  return res.status(201).json({ item });
});

app.delete('/api/investments/saved/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const store = readStore();
  store.savedInvestments = store.savedInvestments.filter((i) => !(i.id === req.params.id && i.userId === req.user!.id));
  writeStore(store);
  return res.json({ ok: true });
});

// ---------- PILLAR 02: LIVE PRODUCT DISCOVERY (GOOGLE SEARCH & MAPS GROUNDED) ----------

const COUNTRY_NAME_MAP: Record<string, string> = {
  US: 'United States', GB: 'United Kingdom', CA: 'Canada', AU: 'Australia',
  IN: 'India', BD: 'Bangladesh', PK: 'Pakistan', DE: 'Germany', FR: 'France',
  JP: 'Japan', CN: 'China', SG: 'Singapore', AE: 'United Arab Emirates',
  SA: 'Saudi Arabia', MY: 'Malaysia', ID: 'Indonesia', PH: 'Philippines',
  BR: 'Brazil', MX: 'Mexico', ZA: 'South Africa', NG: 'Nigeria', KE: 'Kenya',
  EG: 'Egypt', TR: 'Turkey', IT: 'Italy', ES: 'Spain', NL: 'Netherlands',
  SE: 'Sweden', NO: 'Norway', CH: 'Switzerland', NZ: 'New Zealand', KR: 'South Korea',
};

function resolveCountryName(code: string, fallback?: unknown): string {
  if (COUNTRY_NAME_MAP[code]) return COUNTRY_NAME_MAP[code];
  if (typeof fallback === 'string' && fallback.trim()) return fallback.trim().slice(0, 80);
  return code || 'Global';
}

app.get('/api/integrations/status', requireAuth, (_req: AuthedRequest, res: Response) => {
  const market = getMarketProviderStatus();
  return res.json({
    emailConfigured: isEmailConfigured(),
    marketDataConfigured: market.configured,
    marketProviders: market.providers,
    productFeedConfigured: isProductFeedConfigured(),
    dealDiscoveryConfigured: isDealDiscoveryConfigured(),
    nearbyStoresConfigured: isNearbyStoreConfigured(),
    aiVerdictConfigured: isAiVerdictConfigured(),
    elasticsearchProxyConfigured: isElasticsearchProxyConfigured(),
    multiSourceConfigured: getMultiSourceProviderStatus().anyConfigured,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    pushConfigured: Boolean(process.env.VITE_FIREBASE_VAPID_KEY?.trim()),
  });
});

app.post('/api/email/send', requireAuth, rateLimitEmail, async (req: AuthedRequest, res: Response) => {
  const { kind, detailText } = req.body ?? {};
  const allowedKinds: NexoraEmailKind[] = [
    'welcome',
    'email-verification',
    'password-reset',
    'security-alert',
    'account-update',
  ];
  if (!allowedKinds.includes(kind)) {
    return res.status(400).json({ error: 'Invalid email notification type.' });
  }
  if (!req.user?.email) {
    return res.status(400).json({ error: 'No verified email address is associated with this session.' });
  }
  const result = await sendNexoraEmail({
    to: req.user.email,
    kind,
    fullName: req.user.fullName,
    detailText: typeof detailText === 'string' ? detailText.slice(0, 400) : undefined,
  });
  return res.status(result.sent ? 200 : result.configured ? 502 : 200).json(result);
});

app.get('/api/market/snapshot', requireAuth, rateLimitMarket, async (req: AuthedRequest, res: Response) => {
  const rawSym = typeof req.query.symbol === 'string' ? req.query.symbol : '';
  const symbol = normalizeSymbol(rawSym);
  if (!symbol) {
    return res.status(400).json({ error: 'Please enter a valid ticker symbol (e.g., AAPL, MSFT, VOO, GLD).' });
  }
  const snapshot = await fetchMarketSnapshot(symbol);
  return res.json(snapshot);
});

app.post('/api/discount/discover', requireAuth, rateLimitSearch, async (req: AuthedRequest, res: Response) => {
  const { budget, qualityLevel, productQuery, countryName } = req.body ?? {};
  const cleanQuery = typeof productQuery === 'string' ? productQuery.trim().slice(0, 200) : '';
  const cleanBudget = Number(budget);
  const allowedQuality = ['High', 'Medium', 'Low'];
  const cleanQuality = allowedQuality.includes(qualityLevel) ? qualityLevel : 'Medium';
  const cleanCurrency = req.user!.currencyCode || 'USD';
  const cleanCountry = resolveCountryName(req.user!.countryCode, countryName);

  if (!cleanQuery || cleanQuery.length < 2) {
    return res.status(400).json({ error: 'Please enter what product or item you want to search for.' });
  }
  if (!Number.isFinite(cleanBudget) || cleanBudget <= 0) {
    return res.status(400).json({ error: 'Please enter a valid positive budget.' });
  }

  const verifiedAt = new Date().toISOString();

  // 1. Try structured Google Shopping feed (SerpAPI) if configured
  if (isProductFeedConfigured()) {
    const feedResult = await searchStructuredProducts({
      query: `${cleanQuery} ${cleanQuality === 'High' ? 'premium' : ''}`.trim(),
      countryCode: req.user!.countryCode || 'US',
      currencyCode: cleanCurrency,
      budget: cleanBudget,
    });
    if (feedResult.products.length > 0) {
      const store = readStore();
      if (store.users.some((u) => u.id === req.user!.id)) {
        recordActivity(store, req.user!.id, 'discount', `Compared "${cleanQuery}" via shopping feed (max ${cleanBudget} ${cleanCurrency})`);
        writeStore(store);
      }
      return res.json({
        summary: `Found ${feedResult.products.length} verified store listings matching "${cleanQuery}" under ${cleanBudget} ${cleanCurrency}.`,
        limitations: 'Availability and final checkout prices can change quickly on retailer websites.',
        products: feedResult.products,
        sources: feedResult.products
          .filter((p) => p.retailerUrl)
          .slice(0, 6)
          .map((p) => ({ url: p.retailerUrl!, title: p.retailer })),
        verifiedAt,
        provider: 'serpapi',
      });
    }
  }

  // 2. Check TTL cache for identical grounded searches
  const cacheKey = `disc:${req.user!.countryCode}:${cleanCurrency}:${cleanQuality}:${Math.round(cleanBudget)}:${cleanQuery.toLowerCase()}`;
  const cached = searchResponseCache.get(cacheKey);
  if (cached) {
    return res.json(cached);
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Live product discovery is currently unavailable. Please try again shortly.',
    });
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: [
        'You are the product search engine for Nexora fin-calculator.',
        'Search ONLY for real, currently available products sold by legitimate stores or official retailers in the specified country.',
        'Match the requested Quality Level (High, Medium, or Low) and keep items within the user maximum budget whenever prices are verified.',
        'NEVER fabricate prices, discounts, stores, ratings, product images, or URLs.',
        'NEVER include coupon codes or sponsored filler.',
        'If an exact price, image URL, or retailer URL cannot be verified from live search results, set it to "Not verified" (or empty string for URLs).',
        'Return clean JSON matching the requested schema.',
      ].join(' '),
      input: `Search for up to 6 real matching products for: "${cleanQuery}".\nCountry: ${cleanCountry}\nMaximum Budget: ${cleanBudget} ${cleanCurrency}\nQuality Level: ${cleanQuality}\n\nFor each matching product return: name, retailer (store/seller name), currentPrice (actual verified price in ${cleanCurrency} or "Not verified"), qualityInfo (concise verified build/quality notes matching ${cleanQuality}), imageUrl (verified https product image URL only if returned in search, else ""), retailerUrl (verified https link to product/store page, else ""), withinBudget (boolean).`,
      tools: [{ type: 'google_search' }],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            limitations: { type: 'string' },
            products: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  retailer: { type: 'string' },
                  currentPrice: { type: 'string' },
                  qualityInfo: { type: 'string' },
                  imageUrl: { type: 'string' },
                  retailerUrl: { type: 'string' },
                  withinBudget: { type: 'boolean' },
                },
                required: ['name', 'retailer', 'currentPrice', 'qualityInfo'],
              },
            },
          },
          required: ['summary', 'products'],
        },
      },
      store: false,
    });

    const citations = extractCitations(interaction.steps);
    let parsed: { summary?: string; limitations?: string; products?: Array<Record<string, unknown>> } = { products: [] };
    try {
      parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    } catch {
      return res.status(502).json({
        error: 'Received an unexpected response format from the product search service. Please try again.',
      });
    }

    const safeProducts = Array.isArray(parsed.products)
      ? parsed.products.slice(0, 6).map((p) => {
          const priceStr = typeof p.currentPrice === 'string' ? p.currentPrice : 'Not verified';
          const numMatch = priceStr.replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/);
          return {
            name: typeof p.name === 'string' ? p.name : 'Unknown product',
            retailer: typeof p.retailer === 'string' ? p.retailer : 'Store not verified',
            currentPrice: priceStr,
            numericPrice: numMatch ? Number(numMatch[0]) : null,
            originalPriceText: null,
            savingsText: null,
            rating: null,
            qualityInfo: typeof p.qualityInfo === 'string' ? p.qualityInfo : 'Quality details unavailable',
            imageUrl: isValidSafeUrl(p.imageUrl) ? p.imageUrl : null,
            retailerUrl: isValidSafeUrl(p.retailerUrl) ? p.retailerUrl : null,
            withinBudget: typeof p.withinBudget === 'boolean' ? p.withinBudget : undefined,
            lastVerifiedAt: verifiedAt,
            source: 'grounded-search',
          };
        })
      : [];

    const store = readStore();
    if (store.users.some((u) => u.id === req.user!.id)) {
      recordActivity(store, req.user!.id, 'discount', `Searched "${cleanQuery}" (${cleanQuality}, max ${cleanBudget} ${cleanCurrency})`);
      writeStore(store);
    }

    const payload = {
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      limitations: typeof parsed.limitations === 'string' ? parsed.limitations : '',
      products: safeProducts,
      sources: citations,
      verifiedAt,
      provider: 'grounded-search',
    };
    searchResponseCache.set(cacheKey, payload, 1000 * 60 * 10);
    return res.json(payload);
  } catch (err) {
    const info = extractGeminiError(err);
    return res.status(info.status).json({ error: info.message });
  }
});

app.post('/api/discount/local-retailers', requireAuth, async (req: AuthedRequest, res: Response) => {
  const { productQuery, countryName, city, latitude, longitude } = req.body ?? {};
  const cleanQuery = typeof productQuery === 'string' ? productQuery.trim().slice(0, 140) : '';
  const cleanLocation = [typeof city === 'string' ? city.trim() : '', typeof countryName === 'string' ? countryName.trim() : '']
    .filter(Boolean)
    .join(', ')
    .slice(0, 120);

  if (!cleanQuery) {
    return res.status(400).json({ error: 'Please specify a product to locate nearby retailers.' });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Local retailer lookup is currently unavailable. Please try again shortly.',
    });
  }

  try {
    const mapsTool: { type: 'google_maps'; latitude?: number; longitude?: number } = { type: 'google_maps' };
    if (Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))) {
      mapsTool.latitude = Number(latitude);
      mapsTool.longitude = Number(longitude);
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `List reputable physical authorized retailers where a buyer can inspect and buy "${cleanQuery}" ${cleanLocation ? `near ${cleanLocation}` : 'locally'}. Summarize briefly why each retailer is relevant without fabricating prices or stock counts.`,
      tools: [mapsTool],
      store: false,
    });

    const places = extractCitations(interaction.steps);
    return res.json({
      markdown: interaction.output_text || 'No local retailer summary was returned.',
      places,
      verifiedAt: new Date().toISOString(),
    });
  } catch (err) {
    const info = extractGeminiError(err);
    return res.status(info.status).json({ error: info.message });
  }
});

// ---------- SMART DISCOUNT TRACKER API ----------

function validateTrackedPayload(body: Record<string, unknown>, isPartial = false): {
  valid: boolean;
  error?: string;
  data?: {
    name?: string;
    category?: string;
    originalPrice?: number;
    currentPrice?: number;
    targetBudget?: number;
    qualityScore?: number;
    storeName?: string;
    storeUrl?: string;
    location?: string;
    currencyCode?: string;
    imageUrl?: string;
  };
} {
  const out: Record<string, unknown> = {};
  const parseNum = (v: unknown, allowZero = true, min?: number, max?: number): number | null => {
    if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) return null;
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    if (allowZero ? n < 0 : n <= 0) return null;
    if (min !== undefined && n < min) return null;
    if (max !== undefined && n > max) return null;
    return Math.round(n * 100) / 100;
  };

  if (!isPartial || body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 200) : '';
    if (!name) return { valid: false, error: 'Please enter a product name.' };
    out.name = name;
  }
  if (!isPartial || body.category !== undefined) {
    const category = typeof body.category === 'string' ? body.category.trim().slice(0, 80) : '';
    if (!category) return { valid: false, error: 'Please choose a category.' };
    out.category = category;
  }
  if (!isPartial || body.originalPrice !== undefined) {
    const orig = parseNum(body.originalPrice, false, 0.01, 1_000_000_000_000);
    if (orig === null) return { valid: false, error: 'Please enter a valid original price greater than 0.' };
    out.originalPrice = orig;
  }
  if (!isPartial || body.currentPrice !== undefined) {
    const curr = parseNum(body.currentPrice, true, 0, 1_000_000_000_000);
    if (curr === null) return { valid: false, error: 'Please enter a valid current price.' };
    out.currentPrice = curr;
  }
  if (!isPartial || body.targetBudget !== undefined) {
    const target = parseNum(body.targetBudget, true, 0, 1_000_000_000_000);
    if (target === null) return { valid: false, error: 'Please enter a valid target budget.' };
    out.targetBudget = target;
  }
  if (!isPartial || body.qualityScore !== undefined) {
    const q = parseNum(body.qualityScore, false, 1, 10);
    if (q === null) return { valid: false, error: 'Quality score must be between 1 and 10.' };
    out.qualityScore = q;
  }
  if (!isPartial || body.storeName !== undefined) {
    out.storeName = typeof body.storeName === 'string' ? body.storeName.trim().slice(0, 120) : '';
  }
  if (!isPartial || body.storeUrl !== undefined) {
    const rawUrl = typeof body.storeUrl === 'string' ? body.storeUrl.trim() : '';
    if (rawUrl && !isValidSafeUrl(rawUrl)) {
      return { valid: false, error: 'Please enter a valid website URL starting with https:// or http://.' };
    }
    out.storeUrl = rawUrl.slice(0, 1000);
  }
  if (!isPartial || body.location !== undefined) {
    out.location = typeof body.location === 'string' ? body.location.trim().slice(0, 160) : '';
  }
  if (body.currencyCode !== undefined && typeof body.currencyCode === 'string' && /^[A-Za-z]{3}$/.test(body.currencyCode.trim())) {
    out.currencyCode = body.currencyCode.trim().toUpperCase();
  }
  if (body.imageUrl !== undefined) {
    const rawImg = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
    if (!rawImg) {
      out.imageUrl = '';
    } else if (isValidSafeUrl(rawImg)) {
      out.imageUrl = rawImg.slice(0, 1000);
    }
  }
  return { valid: true, data: out };
}

app.get('/api/discounts/tracked', requireAuth, (req: AuthedRequest, res: Response) => {
  const limitRaw = Number(req.query.limit ?? 20);
  const pageRaw = Number(req.query.page ?? 1);
  const pageSize = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, Math.round(limitRaw))) : 20;
  const page = Number.isFinite(pageRaw) ? Math.max(1, Math.round(pageRaw)) : 1;

  const store = readStore();
  const mine = store.trackedDiscounts
    .filter((d) => d.userId === req.user!.id)
    .sort((a, b) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime());

  const start = (page - 1) * pageSize;
  const items = mine.slice(start, start + pageSize);
  return res.json({
    items,
    total: mine.length,
    page,
    pageSize,
    hasMore: start + pageSize < mine.length,
  });
});

app.post('/api/discounts/tracked', requireAuth, (req: AuthedRequest, res: Response) => {
  const checked = validateTrackedPayload((req.body ?? {}) as Record<string, unknown>, false);
  if (!checked.valid || !checked.data) {
    return res.status(400).json({ error: checked.error || 'Invalid product details.' });
  }
  const d = checked.data;
  const store = readStore();
  const item = {
    id: crypto.randomUUID(),
    userId: req.user!.id,
    name: d.name!,
    category: d.category!,
    originalPrice: d.originalPrice!,
    currentPrice: d.currentPrice!,
    targetBudget: d.targetBudget!,
    qualityScore: d.qualityScore!,
    storeName: d.storeName || '',
    storeUrl: d.storeUrl || '',
    location: d.location || '',
    currencyCode: d.currencyCode || req.user!.currencyCode || 'USD',
    imageUrl: d.imageUrl || undefined,
    lastUpdated: new Date().toISOString(),
  };
  store.trackedDiscounts.unshift(item);
  recordActivity(store, req.user!.id, 'discount', `Tracked "${item.name}" at ${item.currentPrice} ${item.currencyCode}`);
  writeStore(store);
  return res.status(201).json({ item });
});

app.patch('/api/discounts/tracked/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = String(req.params.id || '').trim();
  const checked = validateTrackedPayload((req.body ?? {}) as Record<string, unknown>, true);
  if (!checked.valid || !checked.data) {
    return res.status(400).json({ error: checked.error || 'Invalid update details.' });
  }
  const store = readStore();
  const idx = store.trackedDiscounts.findIndex((item) => item.id === id && item.userId === req.user!.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Tracked product not found.' });
  }
  const updated = {
    ...store.trackedDiscounts[idx],
    ...checked.data,
    lastUpdated: new Date().toISOString(),
  };
  store.trackedDiscounts[idx] = updated;
  recordActivity(store, req.user!.id, 'discount', `Updated price for "${updated.name}"`);
  writeStore(store);
  return res.json({ item: updated });
});

app.delete('/api/discounts/tracked/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const id = String(req.params.id || '').trim();
  const store = readStore();
  const before = store.trackedDiscounts.length;
  store.trackedDiscounts = store.trackedDiscounts.filter(
    (item) => !(item.id === id && item.userId === req.user!.id)
  );
  if (store.trackedDiscounts.length === before) {
    return res.status(404).json({ error: 'Tracked product not found.' });
  }
  writeStore(store);
  return res.json({ deleted: true });
});

app.post('/api/discounts/search', requireAuth, rateLimitSearch, async (req: AuthedRequest, res: Response) => {
  const { query, maxBudget, minQuality, sortBy, pageSize } = req.body ?? {};
  const cleanQuery = typeof query === 'string' ? query.trim().slice(0, 140) : '';
  const parsedMax =
    maxBudget !== undefined && maxBudget !== null && String(maxBudget).trim() !== ''
      ? Number(maxBudget)
      : null;
  const parsedMinQ =
    minQuality !== undefined && minQuality !== null && String(minQuality).trim() !== ''
      ? Number(minQuality)
      : null;

  const result = await queryElasticsearchProxy({
    userId: req.user!.id,
    query: cleanQuery,
    maxBudget: parsedMax !== null && Number.isFinite(parsedMax) && parsedMax >= 0 ? parsedMax : null,
    minQuality: parsedMinQ !== null && Number.isFinite(parsedMinQ) ? parsedMinQ : null,
    sortBy: typeof sortBy === 'string' ? sortBy : 'newest',
    pageSize: typeof pageSize === 'number' ? pageSize : 20,
  });
  return res.json(result);
});

app.post('/api/discounts/discover-deals', requireAuth, rateLimitSearch, async (req: AuthedRequest, res: Response) => {
  const { productName, maxBudget, minQuality, countryName, countryCode, currencyCode } = req.body ?? {};
  const cleanName = typeof productName === 'string' ? productName.trim().slice(0, 180) : '';
  const budgetNum = Number(maxBudget);
  const qualityNum = Number(minQuality);

  if (cleanName.length < 2) {
    return res.status(400).json({ error: 'Please enter a product name to search online deals.' });
  }
  if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
    return res.status(400).json({ error: 'Please enter a valid positive budget.' });
  }
  const safeQuality = Number.isFinite(qualityNum) ? Math.min(10, Math.max(1, qualityNum)) : 6;
  const safeCountryCode =
    typeof countryCode === 'string' && /^[A-Z]{2,3}$/i.test(countryCode.trim())
      ? countryCode.trim().toUpperCase()
      : req.user!.countryCode || 'US';
  const safeCurrency =
    typeof currencyCode === 'string' && /^[A-Z]{3}$/i.test(currencyCode.trim())
      ? currencyCode.trim().toUpperCase()
      : req.user!.currencyCode || 'USD';
  const country = resolveCountryName(safeCountryCode, countryName);

  const result = await discoverOnlineDeals({
    productName: cleanName,
    maxBudget: budgetNum,
    minQuality: safeQuality,
    currencyCode: safeCurrency,
    countryName: country,
    countryCode: safeCountryCode,
  });
  return res.json(result);
});

app.post('/api/discounts/find-best-price', requireAuth, rateLimitSearch, async (req: AuthedRequest, res: Response) => {
  const { productName, targetBudget, minQuality, countryName, countryCode, currencyCode } = req.body ?? {};
  const cleanName = typeof productName === 'string' ? productName.trim().slice(0, 180) : '';
  const budgetNum = Number(targetBudget);
  const qualityNum = Number(minQuality);

  if (cleanName.length < 2) {
    return res.status(400).json({ error: 'Please enter a product name.' });
  }
  if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
    return res.status(400).json({ error: 'Please enter a valid target budget.' });
  }
  const safeQuality = Number.isFinite(qualityNum) ? Math.min(10, Math.max(1, qualityNum)) : 6;
  const safeCountryCode =
    typeof countryCode === 'string' && /^[A-Z]{2,3}$/i.test(countryCode.trim())
      ? countryCode.trim().toUpperCase()
      : req.user!.countryCode || 'US';
  const safeCurrency =
    typeof currencyCode === 'string' && /^[A-Z]{3}$/i.test(currencyCode.trim())
      ? currencyCode.trim().toUpperCase()
      : req.user!.currencyCode || 'USD';
  const country = resolveCountryName(safeCountryCode, countryName);

  const result = await runUnifiedPriceLookup({
    productName: cleanName,
    targetBudget: budgetNum,
    minQuality: safeQuality,
    countryCode: safeCountryCode,
    countryName: country,
    currencyCode: safeCurrency,
  });
  return res.json(result);
});

app.post('/api/discounts/nearby-stores', requireAuth, rateLimitSearch, async (req: AuthedRequest, res: Response) => {
  const { category, cityArea, latitude, longitude, query, countryName } = req.body ?? {};
  const cleanCategory = typeof category === 'string' ? category.trim().slice(0, 80) : 'Electronics';
  const cleanCity = typeof cityArea === 'string' ? cityArea.trim().slice(0, 120) : '';
  const cleanQuery = typeof query === 'string' ? query.trim().slice(0, 120) : '';
  const lat = latitude !== undefined && latitude !== null ? Number(latitude) : null;
  const lng = longitude !== undefined && longitude !== null ? Number(longitude) : null;

  if (!cleanCity && (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng))) {
    return res.status(400).json({ error: 'Please enter your city or allow location access to find nearby stores.' });
  }

  const resolvedCountry = resolveCountryName(req.user!.countryCode || 'US', countryName);
  const result = await findNearbyStores({
    category: cleanCategory,
    cityArea: cleanCity,
    countryName: resolvedCountry,
    query: cleanQuery,
    latitude: lat !== null && Number.isFinite(lat) ? lat : null,
    longitude: lng !== null && Number.isFinite(lng) ? lng : null,
    ai,
  });
  return res.json(result);
});

app.post('/api/discounts/verdict', requireAuth, rateLimitSearch, async (req: AuthedRequest, res: Response) => {
  const { name, category, originalPrice, currentPrice, targetBudget, qualityScore, storeName, currencyCode, notes } =
    req.body ?? {};
  const cleanName = typeof name === 'string' ? name.trim().slice(0, 200) : '';
  const orig = Number(originalPrice);
  const curr = Number(currentPrice);
  const target = Number(targetBudget);
  const qual = Number(qualityScore);

  if (!cleanName || !Number.isFinite(orig) || !Number.isFinite(curr) || !Number.isFinite(target)) {
    return res.status(400).json({ error: 'Missing required product details for a verdict.' });
  }

  const result = await generateDealVerdict({
    name: cleanName,
    category: typeof category === 'string' ? category.trim().slice(0, 80) : 'General',
    originalPrice: Math.max(0, orig),
    currentPrice: Math.max(0, curr),
    targetBudget: Math.max(0, target),
    qualityScore: Number.isFinite(qual) ? Math.min(10, Math.max(1, qual)) : 5,
    currencyCode:
      typeof currencyCode === 'string' && /^[A-Z]{3}$/i.test(currencyCode.trim())
        ? currencyCode.trim().toUpperCase()
        : req.user!.currencyCode || 'USD',
    storeName: typeof storeName === 'string' ? storeName.trim().slice(0, 120) : undefined,
    notes: typeof notes === 'string' ? notes.trim().slice(0, 200) : undefined,
  });
  return res.json(result);
});

// Direct product deal search proxy (returns exact original source image, price, shop & URL)
app.post('/api/deals/search', rateLimitSearch, async (req: Request, res: Response) => {
  const { product, budget, qualityLevel, countryCode, currencyCode } = req.body ?? {};
  const cleanProduct = typeof product === 'string' ? product.trim().slice(0, 180) : '';
  if (cleanProduct.length < 2) {
    return res.status(400).json({ error: 'Please enter a product name.' });
  }
  const parsedBudget = Number(budget);
  if (!Number.isFinite(parsedBudget) || parsedBudget <= 0 || parsedBudget > 1_000_000) {
    return res.status(400).json({ error: 'Please enter a valid positive budget.' });
  }
  const allowedQuality: QualityLevel[] = ['Standard', 'High Quality', 'Premium'];
  const safeQuality: QualityLevel = allowedQuality.includes(qualityLevel)
    ? (qualityLevel as QualityLevel)
    : 'High Quality';
  const safeCountryCode =
    typeof countryCode === 'string' && /^[A-Z]{2,3}$/i.test(countryCode.trim())
      ? countryCode.trim().toUpperCase()
      : 'US';
  const safeCurrencyCode =
    typeof currencyCode === 'string' && /^[A-Z]{3}$/i.test(currencyCode.trim())
      ? currencyCode.trim().toUpperCase()
      : 'USD';

  try {
    const result = await searchMultiSourceDeals({
      product: cleanProduct,
      budget: Math.round(parsedBudget * 100) / 100,
      qualityLevel: safeQuality,
      countryCode: safeCountryCode,
      currencyCode: safeCurrencyCode,
    });
    return res.json(result);
  } catch {
    return res.status(502).json({ error: 'Product search is temporarily unavailable.' });
  }
});

// Smart country-aware universal discount search (fuzzy/typo correction, intent, verification, optional budget)
const smartSearchCache = new TTLCache<Record<string, unknown>>(120);
const liveIntelCache = new TTLCache<Record<string, unknown>>(40);
const liveDiscountNewsCache = new TTLCache<Record<string, unknown>>(30);
const liveMarketNewsCache = new TTLCache<Record<string, unknown>>(40);

app.get('/api/market/news', rateLimitSearch, async (req: Request, res: Response) => {
  const rawScope = typeof req.query.scope === 'string' ? req.query.scope.trim().toLowerCase() : 'global';
  const scope = rawScope === 'country' ? 'country' : rawScope === 'prices' ? 'prices' : 'global';
  const rawCountry = typeof req.query.country === 'string' ? req.query.country.trim().toUpperCase() : 'US';
  const safeCountry = /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : 'US';
  const rawCategory = typeof req.query.category === 'string' ? req.query.category.trim() : 'All';
  const rawPriceTag = typeof req.query.priceTag === 'string' ? req.query.priceTag.trim() : 'All';
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100).toLowerCase() : '';
  const refresh = req.query.refresh === '1' || req.query.refresh === 'true';

  const cacheKey = `market-news:${scope}:${scope === 'global' ? 'GLOBAL' : safeCountry}`;
  let payload = !refresh ? liveMarketNewsCache.get(cacheKey) : null;
  const fromCache = Boolean(payload);

  if (!payload) {
    try {
      const result = await fetchLiveMarketNews({ scope, countryCode: safeCountry });
      payload = result as unknown as Record<string, unknown>;
      if (result.items.length > 0) {
        liveMarketNewsCache.set(cacheKey, payload, 1000 * 60 * 10);
      }
    } catch {
      return res.status(502).json({
        items: [],
        scope,
        countryCode: scope === 'global' ? 'GLOBAL' : safeCountry,
        countryName: scope === 'global' ? 'Global' : getCountryShoppingConfig(safeCountry).countryName,
        fetchedAt: new Date().toISOString(),
        sourceMode: 'live',
        error: 'Unable to reach live market news right now.',
      });
    }
  }

  const allItems = Array.isArray(payload.items)
    ? (payload.items as Array<{
        category?: string;
        priceTag?: string;
        title?: string;
        summary?: string;
        source?: string;
      }>)
    : [];

  const filtered = allItems.filter((item) => {
    const matchCat = !rawCategory || rawCategory === 'All' || item.category === rawCategory;
    if (!matchCat) return false;
    const matchPriceTag =
      !rawPriceTag || rawPriceTag === 'All' || item.priceTag === rawPriceTag;
    if (!matchPriceTag) return false;
    if (!rawQuery) return true;
    return `${item.title || ''} ${item.summary || ''} ${item.source || ''} ${item.category || ''} ${item.priceTag || ''}`
      .toLowerCase()
      .includes(rawQuery);
  });

  return res.json({
    ...payload,
    items: filtered,
    fromCache,
  });
});

app.post('/api/discount-news/live', rateLimitSearch, async (req: Request, res: Response) => {
  const { countryCode, refresh } = req.body ?? {};
  const raw = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : 'GLOBAL';
  const safeCode = /^[A-Z]{2,6}$/.test(raw) ? raw : 'GLOBAL';
  const cacheKey = `discount-news:${safeCode}`;

  if (!refresh) {
    const cached = liveDiscountNewsCache.get(cacheKey);
    if (cached) {
      return res.json({ ...cached, fromCache: true });
    }
  }

  try {
    const result = await fetchLiveDiscountAndPriceNews({ ai, countryCode: safeCode });
    if (result.items.length > 0) {
      liveDiscountNewsCache.set(cacheKey, result as unknown as Record<string, unknown>, 1000 * 60 * 12);
    }
    return res.json(result);
  } catch {
    return res.status(502).json({
      items: [],
      countryCode: safeCode,
      countryName: safeCode === 'GLOBAL' ? 'Global' : getCountryShoppingConfig(safeCode).countryName,
      fetchedAt: new Date().toISOString(),
      liveConfigured: Boolean(process.env.GEMINI_API_KEY),
      error: 'Unable to reach live news right now.',
    });
  }
});

app.post('/api/deals/smart-search', rateLimitSearch, async (req: Request, res: Response) => {
  const { query, budget, countryCode, currencyCode, sortBy, qualityLevel, refresh } = req.body ?? {};
  const cleanQuery = typeof query === 'string' ? query.trim().slice(0, 180) : '';
  if (cleanQuery.length < 2) {
    return res.status(400).json({ error: 'Please enter a product name, brand, or idea to search.' });
  }

  let parsedBudget: number | null = null;
  if (budget !== undefined && budget !== null && String(budget).trim() !== '') {
    const num = Number(budget);
    if (!Number.isFinite(num) || num <= 0) {
      return res.status(400).json({ error: 'Please enter a valid positive budget or leave it empty.' });
    }
    parsedBudget = Math.round(num * 100) / 100;
  }

  const safeCountryCode =
    typeof countryCode === 'string' && /^[A-Z]{2}$/i.test(countryCode.trim())
      ? countryCode.trim().toUpperCase()
      : 'GB';
  const countryCfg = getCountryShoppingConfig(safeCountryCode);
  const safeCurrencyCode =
    typeof currencyCode === 'string' && /^[A-Z]{3}$/i.test(currencyCode.trim())
      ? currencyCode.trim().toUpperCase()
      : countryCfg.currencyCode;
  const safeSort: DealSortMode =
    sortBy === 'relevance' || sortBy === 'lowest_price' ? sortBy : 'best_deal';
  const allowedQuality: QualityLevel[] = ['Standard', 'High Quality', 'Premium'];
  const requestedQuality: QualityLevel | undefined = allowedQuality.includes(qualityLevel)
    ? (qualityLevel as QualityLevel)
    : undefined;

  const cacheKey = `smart:${safeCountryCode}:${safeCurrencyCode}:${safeSort}:${requestedQuality || 'auto'}:${parsedBudget ?? 'any'}:${cleanQuery.toLowerCase()}`;
  if (!refresh) {
    const cached = smartSearchCache.get(cacheKey);
    if (cached) {
      return res.json({ ...cached, fromCache: true });
    }
  }

  try {
    const baseIntent = parseSearchIntentDeterministic(cleanQuery, parsedBudget);
    const intent = await enhanceIntentWithAI(ai, cleanQuery, baseIntent, countryCfg.countryName);
    const effectiveQuality = requestedQuality || intent.qualityHint;
    const effectiveQuery = intent.correctedQuery || cleanQuery;
    const checkedAt = new Date().toISOString();

    // Run live country retailer feeds + structured/web discovery + grounded web research in parallel
    const [liveRetailerItems, multiRes, groundedCandidates] = await Promise.all([
      searchLiveCountryRetailers({
        intent,
        countryCode: safeCountryCode,
        refresh: Boolean(refresh),
      }).catch(() => [] as SmartDealCandidate[]),
      searchMultiSourceDeals({
        product: effectiveQuery,
        budget: intent.maxBudget,
        qualityLevel: effectiveQuality,
        countryCode: safeCountryCode,
        currencyCode: safeCurrencyCode,
      }).catch(() => ({
        items: [],
        liveConfigured: false,
        providersUsed: [] as string[],
        searchedAt: checkedAt,
      })),
      discoverGroundedDealsWithAI({
        ai,
        intent,
        countryCode: safeCountryCode,
        currencyCode: safeCurrencyCode,
        maxResults: 10,
      }).catch(() => [] as SmartDealCandidate[]),
    ]);

    const multiCandidates: SmartDealCandidate[] = multiRes.items.map((item) => ({
      id: item.id,
      title: item.title,
      brand: null,
      category: intent.detectedCategory,
      currentPrice: item.originalPrice > 0 ? item.originalPrice : null,
      originalListPrice: item.originalListPrice ?? null,
      priceDisplay: item.originalPrice > 0 ? item.priceDisplay : 'See price on site',
      currencyCode: item.currencyCode || safeCurrencyCode,
      shopName: item.shopName,
      productUrl: item.productUrl,
      imageUrl: item.imageUrl,
      fallbackImageUrl: item.fallbackImageUrl,
      qualityLevel: item.qualityLevel,
      rating: item.rating,
      reviewCount: item.reviewCount,
      availability: null,
      deliveryNote: null,
      verificationStatus:
        item.source === 'serper_shopping' || item.source === 'serpapi_shopping'
          ? 'verified'
          : 'unverified',
      lastVerifiedAt: multiRes.searchedAt || checkedAt,
      sourceKind:
        item.source === 'serper_shopping' || item.source === 'serpapi_shopping'
          ? 'structured'
          : 'web_catalog',
    }));

    const combined = [...liveRetailerItems, ...groundedCandidates, ...multiCandidates];
    const rankedResult = rankAndFilterSmartDeals({
      candidates: combined,
      intent,
      countryCode: safeCountryCode,
      sortBy: safeSort,
      limit: 18,
      strictCountry: true,
    });

    // Attach real matching web photos to grounded listings that lacked direct image URLs
    const enrichedItems = attachWebImagesToDeals(
      rankedResult.items,
      multiRes.items.map((w) => ({
        title: w.title,
        imageUrl: w.imageUrl,
        fallbackImageUrl: w.fallbackImageUrl,
        productUrl: w.productUrl,
      }))
    );

    const verifiedCount = enrichedItems.filter((i) => i.verificationStatus === 'verified').length;
    const estimatedCount = enrichedItems.filter((i) => i.verificationStatus === 'estimated').length;
    const unverifiedCount = enrichedItems.filter((i) => i.verificationStatus === 'unverified').length;
    const payload = {
      intent: {
        rawQuery: intent.rawQuery,
        correctedQuery: intent.correctedQuery,
        wasCorrected: intent.wasCorrected,
        detectedBrands: intent.detectedBrands,
        detectedCategory: intent.detectedCategory,
        maxBudget: intent.maxBudget,
        summary: intent.summary,
      },
      countryCode: safeCountryCode,
      countryName: countryCfg.countryName,
      currencyCode: safeCurrencyCode,
      sortBy: safeSort,
      items: enrichedItems,
      counts: {
        total: enrichedItems.length,
        verified: verifiedCount,
        estimated: estimatedCount,
        unverified: unverifiedCount,
        excludedForeign: rankedResult.rejectedForeignCount,
        excludedIrrelevant: rankedResult.rejectedIrrelevantCount,
        rejectedOverBudget: rankedResult.rejectedOverBudgetCount,
        removedDuplicates: rankedResult.removedDuplicatesCount,
        flaggedSuspiciousDiscounts: rankedResult.flaggedFakeDiscountCount,
      },
      checkedAt,
      fromCache: false,
      liveStatus:
        enrichedItems.length > 0
          ? verifiedCount > 0
            ? 'verified_results'
            : 'web_results'
          : 'no_matches',
    };

    if (enrichedItems.length > 0) {
      smartSearchCache.set(cacheKey, payload, 1000 * 60 * 30); // 30 minutes
    }
    return res.json(payload);
  } catch {
    return res.status(502).json({
      error: 'Deal search is temporarily unavailable. Please try again shortly.',
    });
  }
});

// Live Deal Intelligence feed (real backend scan for selected country — never fabricates counts)
app.post('/api/deals/live-intelligence', rateLimitSearch, async (req: Request, res: Response) => {
  const { countryCode, currencyCode, refresh } = req.body ?? {};
  const safeCountryCode =
    typeof countryCode === 'string' && /^[A-Z]{2}$/i.test(countryCode.trim())
      ? countryCode.trim().toUpperCase()
      : 'GB';
  const countryCfg = getCountryShoppingConfig(safeCountryCode);
  const safeCurrencyCode =
    typeof currencyCode === 'string' && /^[A-Z]{3}$/i.test(currencyCode.trim())
      ? currencyCode.trim().toUpperCase()
      : countryCfg.currencyCode;

  const cacheKey = `live-intel:${safeCountryCode}:${safeCurrencyCode}`;
  if (!refresh) {
    const cached = liveIntelCache.get(cacheKey);
    if (cached) {
      return res.json({ ...cached, fromCache: true });
    }
  }

  try {
    const checkedAt = new Date().toISOString();
    const phoneIntent = parseSearchIntentDeterministic('mobile phone', null);
    const broadIntent = parseSearchIntentDeterministic('popular electronics deals laptop headphones smartphone', null);
    broadIntent.detectedCategory = null;
    broadIntent.excludeAccessoryTokens = true;
    broadIntent.searchKeywords = [];

    const [liveRetailerItems, grounded, webCatalog] = await Promise.all([
      searchLiveCountryRetailers({
        intent: phoneIntent,
        countryCode: safeCountryCode,
        refresh: Boolean(refresh),
      }).catch(() => [] as SmartDealCandidate[]),
      discoverGroundedDealsWithAI({
        ai,
        intent: { ...broadIntent, correctedQuery: `best verified discounts electronics ${countryCfg.countryName}` },
        countryCode: safeCountryCode,
        currencyCode: safeCurrencyCode,
        maxResults: 8,
      }).catch(() => [] as SmartDealCandidate[]),
      searchMultiSourceDeals({
        product: 'wireless earbuds headphones laptop smartwatch deals',
        budget: null,
        qualityLevel: 'High Quality',
        countryCode: safeCountryCode,
        currencyCode: safeCurrencyCode,
      }).catch(() => ({
        items: [],
        liveConfigured: false,
        providersUsed: [] as string[],
        searchedAt: checkedAt,
      })),
    ]);

    const ranked = rankAndFilterSmartDeals({
      candidates: [...liveRetailerItems, ...grounded],
      intent: liveRetailerItems.length > 0 && grounded.length === 0 ? phoneIntent : broadIntent,
      countryCode: safeCountryCode,
      sortBy: 'best_deal',
      limit: 7,
      strictCountry: true,
    });

    const enriched = attachWebImagesToDeals(
      ranked.items,
      webCatalog.items.map((w) => ({
        title: w.title,
        imageUrl: w.imageUrl,
        fallbackImageUrl: w.fallbackImageUrl,
        productUrl: w.productUrl,
      }))
    );

    const payload = {
      countryCode: safeCountryCode,
      countryName: countryCfg.countryName,
      currencyCode: safeCurrencyCode,
      featuredDeal: enriched[0] || null,
      deals: enriched,
      checkedAt,
      fromCache: false,
      totalFound: enriched.length,
    };

    if (enriched.length > 0) {
      liveIntelCache.set(cacheKey, payload, 1000 * 60 * 20); // 20 minutes
    }
    return res.json(payload);
  } catch {
    return res.status(502).json({
      error: 'Could not refresh live deals right now.',
    });
  }
});

// Public nearby stores & local discounts discovery (never requests location without user action)
app.post('/api/deals/nearby', rateLimitSearch, async (req: Request, res: Response) => {
  const { category, cityArea, countryCode, countryName, query, latitude, longitude } = req.body ?? {};
  const cleanCategory = typeof category === 'string' ? category.trim().slice(0, 80) : 'Electronics';
  const cleanCity = typeof cityArea === 'string' ? cityArea.trim().slice(0, 120) : '';
  const cleanQuery = typeof query === 'string' ? query.trim().slice(0, 120) : '';
  const safeCountryCode =
    typeof countryCode === 'string' && /^[A-Z]{2}$/i.test(countryCode.trim())
      ? countryCode.trim().toUpperCase()
      : 'GB';
  const lat = latitude !== undefined && latitude !== null ? Number(latitude) : null;
  const lng = longitude !== undefined && longitude !== null ? Number(longitude) : null;

  if (!cleanCity && (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng))) {
    return res.status(400).json({
      error: 'Enter your city or neighborhood, or tap "Use My Location" to discover nearby shops.',
    });
  }

  const resolvedCountry = resolveCountryName(safeCountryCode, countryName);
  const result = await findNearbyStores({
    category: cleanCategory,
    cityArea: cleanCity,
    countryName: resolvedCountry,
    query: cleanQuery,
    latitude: lat !== null && Number.isFinite(lat) ? lat : null,
    longitude: lng !== null && Number.isFinite(lng) ? lng : null,
    ai,
  });
  return res.json(result);
});

// On-demand live product page detail enrichment (full spec table, price, brand, description)
app.post('/api/deals/product-details', rateLimitSearch, async (req: Request, res: Response) => {
  const { productUrl } = req.body ?? {};
  const cleanUrl = typeof productUrl === 'string' ? productUrl.trim() : '';
  if (!cleanUrl || !isValidSafeUrl(cleanUrl)) {
    return res.status(400).json({ error: 'Valid product URL is required.' });
  }
  const details = await fetchLiveProductPageDetails(cleanUrl);
  if (!details) {
    return res.json({ details: null });
  }
  return res.json({ details });
});

// Explicit user-triggered location resolver (reverse-geocodes GPS coords, or safe public-IP approx fallback)
app.post('/api/deals/locate', rateLimitSearch, async (req: Request, res: Response) => {
  const { latitude, longitude } = req.body ?? {};
  const lat = latitude !== undefined && latitude !== null ? Number(latitude) : null;
  const lng = longitude !== undefined && longitude !== null ? Number(longitude) : null;

  if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
    const resolved = await reverseGeocodeCoordinates(lat, lng);
    return res.json(resolved);
  }

  const ipHeader = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
  const approx = await resolveApproximateLocationByIp(ipHeader);
  return res.json(approx);
});

// ---------- PILLAR 03: INVESTMENT RESEARCH & BUDGET-BASED SYSTEM ----------

app.post('/api/investment/smart-plan', requireAuth, rateLimitSearch, async (req: AuthedRequest, res: Response) => {
  const result = await generateSmartInvestmentPlan(ai, req.body ?? {}, resolveCountryName);
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  const store = readStore();
  if (store.users.some((u) => u.id === req.user!.id)) {
    recordActivity(
      store,
      req.user!.id,
      'investment',
      `Built investment plan (${result.data.plan.budget} ${result.data.plan.currencyCode}, ${result.data.plan.countryName})`
    );
    writeStore(store);
  }
  return res.json(result.data);
});

app.post('/api/investment/budget-plan', requireAuth, async (req: AuthedRequest, res: Response) => {
  const { availableMoney, investmentBudget, periodValue, periodUnit, riskLevel, goalNote, countryName } = req.body ?? {};
  const available = Number(availableMoney);
  const budget = Number(investmentBudget);
  const pVal = Number(periodValue);
  const cleanUnit = periodUnit === 'months' ? 'months' : 'years';
  const allowedRisks = ['Safe', 'Medium', 'High Risk'];
  const cleanRisk = allowedRisks.includes(riskLevel) ? riskLevel : null;
  const cleanGoal = typeof goalNote === 'string' ? goalNote.trim().slice(0, 200) : '';
  const cleanCurrency = req.user!.currencyCode || 'USD';
  const cleanCountry = resolveCountryName(req.user!.countryCode, countryName);

  if (!Number.isFinite(available) || available <= 0) {
    return res.status(400).json({ error: 'Please enter a valid available investment amount.' });
  }
  if (!Number.isFinite(budget) || budget <= 0) {
    return res.status(400).json({ error: 'Please enter a valid investment budget.' });
  }
  if (budget > available) {
    return res.status(400).json({ error: 'Investment budget cannot exceed your available investment money.' });
  }
  if (!Number.isFinite(pVal) || pVal <= 0 || pVal > 600) {
    return res.status(400).json({ error: 'Please enter a valid investment period.' });
  }
  if (!cleanRisk) {
    return res.status(400).json({ error: 'Please choose one of the three risk levels: Safe, Medium, or High Risk.' });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Live investment research is currently unavailable. Please try again shortly.',
    });
  }

  try {
    const updatedAt = new Date().toISOString();
    const reserve = Math.round((available - budget) * 100) / 100;
    const riskInstructions =
      cleanRisk === 'Safe'
        ? 'Focus ONLY on lower-risk options appropriate for capital preservation (e.g., treasury bills, high-yield savings/money market funds, sovereign savings bonds, investment-grade short-duration bond ETFs). Explain inflation risk, liquidity limits, and modest upside clearly. Never promise returns.'
        : cleanRisk === 'Medium'
        ? 'Focus on moderate-risk diversified options (e.g., broad market index ETFs, balanced multi-asset funds, diversified dividend ETFs, partial bond allocation, physical gold ETFs). Clearly explain market drawdowns alongside historical diversification benefits. Never promise returns.'
        : 'Focus on higher-risk, higher-volatility options (e.g., individual growth equities, sector/small-cap ETFs, emerging market funds, cryptocurrency where regulated). Clearly emphasize severe volatility and real possibility of substantial or total loss. Never promise returns.';

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      generation_config: { thinking_level: 'minimal' },
      system_instruction: [
        'You are the Nexora fin-calculator budget-based investment analysis engine.',
        'Provide strictly educational, objective investment options that FIT WITHIN the stated Investment Budget.',
        'Do NOT recommend any single product or lot whose minimum entry exceeds the Investment Budget.',
        'Do NOT fabricate market prices, live yields, past returns, or expense ratios. If unverified, explicitly state "Not verified from live quote".',
        'Clearly distinguish verified current/historical facts from illustrative budget allocation estimates.',
        'Do NOT guarantee profit or returns. Do NOT include motivational fluff or unrelated financial advice.',
        'Return clean JSON matching the requested schema.',
      ].join(' '),
      input: `Analyze suitable ${cleanRisk} investment options for a user in ${cleanCountry} (${cleanCurrency}).\nAvailable money: ${available} ${cleanCurrency}\nInvestment budget: ${budget} ${cleanCurrency}\nCash kept unallocated: ${reserve} ${cleanCurrency}\nPreferred investment period: ${pVal} ${cleanUnit}\nOptional goal: ${cleanGoal || 'General budget allocation'}\nRisk guidelines: ${riskInstructions}\n\nProvide 3 to 4 realistic options strictly accessible within ${budget} ${cleanCurrency}.`,
      tools: [{ type: 'google_search' }],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            analysisSummary: { type: 'string' },
            riskDisclosure: { type: 'string' },
            options: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  symbol: { type: 'string' },
                  category: { type: 'string' },
                  minimumEntry: { type: 'string' },
                  suggestedAllocation: { type: 'string' },
                  estimatedRangeNote: { type: 'string' },
                  verifiedFacts: { type: 'string' },
                  potentialBenefits: { type: 'string' },
                  risksAndLimitations: { type: 'string' },
                  horizonFit: { type: 'string' },
                  fees: { type: 'string' },
                  sourceLabel: { type: 'string' },
                },
                required: [
                  'name',
                  'symbol',
                  'category',
                  'minimumEntry',
                  'suggestedAllocation',
                  'verifiedFacts',
                  'risksAndLimitations',
                  'potentialBenefits',
                  'horizonFit',
                ],
              },
            },
          },
          required: ['analysisSummary', 'riskDisclosure', 'options'],
        },
      },
      store: false,
    });

    const citations = extractCitations(interaction.steps);
    let parsed: {
      analysisSummary?: string;
      riskDisclosure?: string;
      options?: Array<Record<string, unknown>>;
    } = { options: [] };
    try {
      parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    } catch {
      return res.status(502).json({
        error: 'Received an unexpected response format from the investment analysis service. Please try again.',
      });
    }

    const store = readStore();
    if (store.users.some((u) => u.id === req.user!.id)) {
      recordActivity(store, req.user!.id, 'investment', `Analyzed ${cleanRisk} budget plan (${budget} ${cleanCurrency}, ${pVal} ${cleanUnit})`);
      writeStore(store);
    }

    return res.json({
      analysisSummary: typeof parsed.analysisSummary === 'string' ? parsed.analysisSummary : '',
      riskDisclosure:
        typeof parsed.riskDisclosure === 'string'
          ? parsed.riskDisclosure
          : 'Educational estimate only — returns are never guaranteed and investments can lose value.',
      options: Array.isArray(parsed.options) ? parsed.options.slice(0, 5) : [],
      sources: citations,
      updatedAt,
    });
  } catch (err) {
    const info = extractGeminiError(err);
    return res.status(info.status).json({ error: info.message });
  }
});

app.post('/api/investment/research', requireAuth, async (req: AuthedRequest, res: Response) => {
  const { category, query, countryName, currencyCode } = req.body ?? {};
  const allowedCats = ['Stocks', 'ETFs', 'Mutual Funds', 'Gold', 'Cryptocurrency'];
  const cleanCat = allowedCats.includes(category) ? category : 'ETFs';
  const cleanQuery = typeof query === 'string' ? query.trim().slice(0, 180) : '';
  const cleanCountry = typeof countryName === 'string' ? countryName.trim().slice(0, 80) : 'Global';
  const cleanCurrency = typeof currencyCode === 'string' ? currencyCode.toUpperCase().slice(0, 3) : req.user!.currencyCode;

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Live investment research is currently unavailable. Please try again shortly.',
    });
  }

  try {
    const updatedAt = new Date().toISOString();
    const prompt = cleanQuery
      ? `Research ${cleanQuery} in the ${cleanCat} asset class for an everyday investor based in ${cleanCountry} (preferred currency ${cleanCurrency}). Provide up to 4 relevant assets or instruments.`
      : `Provide an objective educational overview of 4 widely researched, well-established examples in the ${cleanCat} asset class accessible to everyday investors in ${cleanCountry} (reference currency ${cleanCurrency}).`;

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      generation_config: { thinking_level: 'minimal' },
      system_instruction: [
        'You are a responsible financial research educator for Nexora fin-calculator.',
        'Use Google Search to retrieve real, current market facts where available.',
        'Clearly distinguish verified historical/current information from general educational analysis.',
        'NEVER fabricate current prices, performance numbers, expense ratios, or yields. If unverified, state "Not verified from live quote".',
        'NEVER guarantee profits, promise returns, or issue personalized buy/sell orders.',
        'Always include balanced advantages, key disadvantages, risk level, typical investment horizon, and fees when verified.',
        'Return clean JSON matching the requested schema.',
      ].join(' '),
      input: prompt,
      tools: [{ type: 'google_search' }],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            overview: { type: 'string' },
            disclaimer: { type: 'string' },
            assets: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  symbol: { type: 'string' },
                  category: { type: 'string' },
                  currentPrice: { type: 'string' },
                  historicalPerformance: { type: 'string' },
                  riskLevel: { type: 'string' },
                  advantages: { type: 'array', items: { type: 'string' } },
                  disadvantages: { type: 'array', items: { type: 'string' } },
                  investmentHorizon: { type: 'string' },
                  fees: { type: 'string' },
                  sourceLabel: { type: 'string' },
                },
                required: ['name', 'symbol', 'riskLevel', 'advantages', 'disadvantages', 'investmentHorizon'],
              },
            },
          },
          required: ['overview', 'assets'],
        },
      },
      store: false,
    });

    const citations = extractCitations(interaction.steps);
    let parsed: { overview?: string; disclaimer?: string; assets?: Array<Record<string, unknown>> } = { assets: [] };
    try {
      parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    } catch {
      return res.status(502).json({
        error: 'Received an unexpected response format from the research service. Please try again.',
      });
    }

    const store = readStore();
    if (store.users.some((u) => u.id === req.user!.id)) {
      recordActivity(store, req.user!.id, 'investment', `Researched ${cleanCat}${cleanQuery ? `: ${cleanQuery}` : ''}`);
      writeStore(store);
    }

    return res.json({
      overview: typeof parsed.overview === 'string' ? parsed.overview : '',
      disclaimer:
        typeof parsed.disclaimer === 'string'
          ? parsed.disclaimer
          : 'Educational research only — not personalized financial advice. Historical performance does not guarantee future results.',
      assets: Array.isArray(parsed.assets) ? parsed.assets.slice(0, 6) : [],
      sources: citations,
      updatedAt,
    });
  } catch (err) {
    const info = extractGeminiError(err);
    return res.status(info.status).json({ error: info.message });
  }
});

app.post('/api/investment/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
  const { messages } = req.body ?? {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'Please enter a question to research.' });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'The AI Investment Research Assistant is currently unavailable. Please try again shortly.',
    });
  }

  const safeHistory = messages
    .slice(-10)
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({
      role: m.role as 'user' | 'assistant',
      text: m.content.trim().slice(0, 1500),
    }))
    .filter((m) => m.text.length > 0);

  if (safeHistory.length === 0) {
    return res.status(400).json({ error: 'Please enter a valid question.' });
  }

  try {
    const transcript = safeHistory
      .map((m) => `${m.role === 'user' ? 'User' : 'Nexora Research Educator'}: ${m.text}`)
      .join('\n\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      generation_config: { thinking_level: 'minimal' },
      system_instruction: [
        'You are the Nexora fin-calculator AI Investment Research Assistant.',
        'Help everyday people understand investing concepts, financial terminology, asset comparisons, diversification, risk management, volatility, and time horizons in plain, calm, beginner-friendly language.',
        'Explicitly separate Verified Facts (from Google Search) from AI Educational Analysis whenever quoting market figures.',
        'Never guarantee profits, never promise future returns, never fabricate prices or statistics, and never give personalized guaranteed financial advice.',
        'Keep responses structured, clear, concise, and respectful of risk.',
      ].join(' '),
      input: `Conversation context (user country: ${req.user!.countryCode}, currency: ${req.user!.currencyCode}):\n\n${transcript}\n\nProvide the next helpful educational response.`,
      tools: [{ type: 'google_search' }],
      store: false,
    });

    const citations = extractCitations(interaction.steps);
    return res.json({
      reply: interaction.output_text || 'I could not generate a research explanation right now. Please try rephrasing your question.',
      sources: citations,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const info = extractGeminiError(err);
    return res.status(info.status).json({ error: info.message });
  }
});

// ---------- CENTRAL NEXORA AI AGENT ROUTES ----------

app.post('/api/agent/chat', requireAuth, rateLimitAgentChat, async (req: AuthedRequest, res: Response) => {
  const { message, history, conversationId, persistServerSide, memory: clientMemory } = req.body ?? {};
  const check = validateUserMessage(message);
  if (!check.ok) {
    return res.status(400).json({ error: check.error });
  }

  const user = req.user!;
  const serverMemory = getUserAgentMemory(user.id, user.countryCode, user.currencyCode);
  // Allow client-passed Firestore preferences strictly sanitized when available
  const effectiveMemory =
    clientMemory && typeof clientMemory === 'object'
      ? {
          ...serverMemory,
          preferredCountry:
            typeof clientMemory.preferredCountry === 'string' && /^[A-Z]{2,3}$/i.test(clientMemory.preferredCountry)
              ? clientMemory.preferredCountry.toUpperCase()
              : serverMemory.preferredCountry,
          preferredCurrency:
            typeof clientMemory.preferredCurrency === 'string' && /^[A-Z]{3}$/i.test(clientMemory.preferredCurrency)
              ? clientMemory.preferredCurrency.toUpperCase()
              : serverMemory.preferredCurrency,
          language:
            typeof clientMemory.language === 'string' && clientMemory.language.trim()
              ? sanitizeText(clientMemory.language, 40)
              : serverMemory.language,
          riskPreference:
            clientMemory.riskPreference === 'Safe' ||
            clientMemory.riskPreference === 'Medium' ||
            clientMemory.riskPreference === 'High Risk' ||
            clientMemory.riskPreference === 'Unspecified'
              ? clientMemory.riskPreference
              : serverMemory.riskPreference,
          financialGoals: Array.isArray(clientMemory.financialGoals)
            ? clientMemory.financialGoals
                .map((g: unknown) => sanitizeText(g, 100))
                .filter(Boolean)
                .slice(0, 5)
            : serverMemory.financialGoals,
        }
      : serverMemory;

  // Build compacted history: prefer explicit client history, else load saved server conversation
  let safeHistory = sanitizeConversationHistory(history);
  if (safeHistory.length === 0 && typeof conversationId === 'string' && isValidConversationId(conversationId)) {
    const existingConv = getUserConversation(user.id, conversationId);
    if (existingConv) {
      safeHistory = sanitizeConversationHistory(
        existingConv.messages.map((m) => ({ role: m.role, content: m.content }))
      );
    }
  }

  try {
    const result = await runNexoraAgent({
      message: check.text,
      history: safeHistory,
      context: {
        userId: user.id,
        countryCode: user.countryCode || 'US',
        currencyCode: user.currencyCode || 'USD',
        memory: effectiveMemory,
      },
    });

    let savedConversationId =
      typeof conversationId === 'string' && isValidConversationId(conversationId) ? conversationId : undefined;
    let conversationTitle: string | undefined;

    if (persistServerSide !== false) {
      const saved = appendConversationTurn(
        user.id,
        savedConversationId,
        check.text,
        result.reply,
        result.cards,
        result.sources
      );
      savedConversationId = saved.id;
      conversationTitle = saved.title;
    }

    return res.json({
      conversationId: savedConversationId,
      conversationTitle,
      reply: result.reply,
      cards: result.cards,
      sources: result.sources,
      generatedAt: result.generatedAt,
    });
  } catch (err) {
    if (err instanceof AgentServiceError) {
      return res.status(err.status).json({ error: err.message });
    }
    return res.status(502).json({ error: 'Nexora AI is temporarily unavailable. Please try again.' });
  }
});

app.get('/api/agent/conversations', requireAuth, rateLimitAgentCrud, (req: AuthedRequest, res: Response) => {
  const limitRaw = Number(req.query.limit ?? 30);
  const limit = Number.isFinite(limitRaw) ? limitRaw : 30;
  return res.json({
    conversations: listUserConversations(req.user!.id, limit),
  });
});

app.post('/api/agent/conversations', requireAuth, rateLimitAgentCrud, (req: AuthedRequest, res: Response) => {
  const title = sanitizeText(req.body?.title, 80);
  const conv = createUserConversation(req.user!.id, title);
  return res.status(201).json({ conversation: conv });
});

app.get('/api/agent/conversations/:id', requireAuth, rateLimitAgentCrud, (req: AuthedRequest, res: Response) => {
  const id = String(req.params.id || '');
  if (!isValidConversationId(id)) {
    return res.status(400).json({ error: 'Invalid conversation ID.' });
  }
  const conv = getUserConversation(req.user!.id, id);
  if (!conv) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  return res.json({ conversation: conv });
});

app.delete('/api/agent/conversations/:id', requireAuth, rateLimitAgentCrud, (req: AuthedRequest, res: Response) => {
  const id = String(req.params.id || '');
  if (!isValidConversationId(id)) {
    return res.status(400).json({ error: 'Invalid conversation ID.' });
  }
  const deleted = deleteUserConversation(req.user!.id, id);
  if (!deleted) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  return res.json({ deleted: true });
});

app.get('/api/agent/memory', requireAuth, rateLimitAgentCrud, (req: AuthedRequest, res: Response) => {
  const memory = getUserAgentMemory(req.user!.id, req.user!.countryCode, req.user!.currencyCode);
  return res.json({ memory });
});

app.patch('/api/agent/memory', requireAuth, rateLimitAgentCrud, (req: AuthedRequest, res: Response) => {
  const memory = updateUserAgentMemory(
    req.user!.id,
    req.body,
    req.user!.countryCode,
    req.user!.currencyCode
  );
  return res.json({ memory });
});

app.delete('/api/agent/memory', requireAuth, rateLimitAgentCrud, (req: AuthedRequest, res: Response) => {
  clearUserAgentMemory(req.user!.id);
  const memory = getUserAgentMemory(req.user!.id, req.user!.countryCode, req.user!.currencyCode);
  return res.json({ deleted: true, memory });
});

// Centralized Google Cloud Translation API v2 routes (authenticated & quota-guarded)
app.post('/api/translate', requireAuth, rateLimitTranslate, async (req: AuthedRequest, res: Response) => {
  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      texts?: unknown;
      text?: unknown;
      targetLanguage?: unknown;
      sourceLanguage?: unknown;
    };
    const textsInput = Array.isArray(body.texts)
      ? body.texts
      : typeof body.text === 'string'
      ? [body.text]
      : undefined;

    const result = await translateTexts({
      texts: textsInput,
      targetLanguage: body.targetLanguage,
      sourceLanguage: body.sourceLanguage,
    });
    return res.json(result);
  } catch (err) {
    if (err instanceof TranslationValidationError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return res.status(502).json({ error: 'Translation service is temporarily unavailable.' });
  }
});

app.post('/api/translate/detect', requireAuth, rateLimitTranslate, async (req: AuthedRequest, res: Response) => {
  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      texts?: unknown;
      text?: unknown;
    };
    const textsInput = Array.isArray(body.texts)
      ? body.texts
      : typeof body.text === 'string'
      ? [body.text]
      : undefined;

    const result = await detectLanguages({ texts: textsInput });
    return res.json(result);
  } catch (err) {
    if (err instanceof TranslationValidationError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return res.status(502).json({ error: 'Language detection service is temporarily unavailable.' });
  }
});

app.get('/api/translate/usage', requireAuth, (_req: AuthedRequest, res: Response) => {
  return res.json(getTranslationUsageSummary());
});

app.get('/api/translate/glossary', requireAuth, (req: AuthedRequest, res: Response) => {
  const rawLang = typeof req.query.targetLanguage === 'string' ? req.query.targetLanguage.trim().toLowerCase() : '';
  const targetLanguage = rawLang && isLanguageCode(rawLang) ? rawLang : undefined;
  return res.json({
    version: GLOSSARY_VERSION,
    targetLanguage: targetLanguage || null,
    entries: getGlossaryEntries(targetLanguage),
  });
});

// Public full-app UI & live-news translation route (works for both guests and signed-in users)
app.post('/api/translate/ui', rateLimitUiTranslate, async (req: Request, res: Response) => {
  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      texts?: unknown;
      targetLanguage?: unknown;
    };
    const result = await translateUiStrings({
      texts: body.texts,
      targetLanguage: body.targetLanguage,
    });
    return res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to translate text right now.';
    return res.status(400).json({ error: msg });
  }
});

// Country-specific everyday essentials catalog & live market price signals
app.get('/api/essentials/country-catalog', rateLimitEssentials, async (req: Request, res: Response) => {
  try {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getCountryEssentialsCatalog({
      countryCode: req.query.country,
      currencyCode: req.query.currency,
      forceRefresh,
    });
    return res.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to load country essentials right now.';
    return res.status(502).json({ error: msg });
  }
});

// On-demand product availability & current price research for the user's selected country
app.post('/api/essentials/research-product', rateLimitEssentials, async (req: Request, res: Response) => {
  try {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      query?: unknown;
      countryCode?: unknown;
      currencyCode?: unknown;
    };
    const data = await researchProductForCountry({
      ai,
      query: body.query,
      countryCode: body.countryCode,
      currencyCode: body.currencyCode,
    });
    return res.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to research product right now.';
    const status = /at least 2/i.test(msg) ? 400 : 502;
    return res.status(status).json({ error: msg });
  }
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

interface ServerRouteSeo {
  path: string;
  title: string;
  description: string;
  ogType: string;
}

const SEO_IMAGE_PATH = '/assets/aistudio/file_00000000d9d49211a720f32832f2906a_08af71e0.png';

const SEO_ROUTE_MAP: Record<string, ServerRouteSeo> = {
  '/': {
    path: '/',
    title: 'Nexora fin-calculator — Global Deal Search, Budgeting & Finance Tools',
    description:
      'Compare product prices across countries, track deals within your budget, use six precision finance calculators, and research investments with Nexora fin-calculator.',
    ogType: 'website',
  },
  '/deals': {
    path: '/deals',
    title: 'Global Product Deal Search & Price Tracker — Nexora fin-calculator',
    description:
      'Search product deals, compare verified prices across countries, set your target budget, and track automatic discount savings with Nexora fin-calculator.',
    ogType: 'website',
  },
  '/discounts': {
    path: '/discounts',
    title: 'Smart Discount Tracker & Price Comparison — Nexora fin-calculator',
    description:
      'Track product prices, match your purchasing budget, monitor verified discounts, and calculate real savings across global retailers with Nexora fin-calculator.',
    ogType: 'website',
  },
  '/calculate': {
    path: '/calculate',
    title: 'Financial Calculators & Budgeting Tools — Nexora fin-calculator',
    description:
      'Plan income and expenses, build budgets, project savings, calculate compound interest, estimate loans, and track net worth with Nexora fin-calculator.',
    ogType: 'website',
  },
  '/invest': {
    path: '/invest',
    title: 'Investment Research & Asset Comparison — Nexora fin-calculator',
    description:
      'Research stocks, ETFs, mutual funds, gold, and crypto with budget-based risk analysis, market context, and educational insights on Nexora fin-calculator.',
    ogType: 'website',
  },
  '/ai': {
    path: '/ai',
    title: 'Nexora AI — Intelligent Financial Assistant',
    description:
      'Ask Nexora AI to calculate loans and savings, compare product deals, and explore investment frameworks inside Nexora fin-calculator.',
    ogType: 'website',
  },
};

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const DEFAULT_SITE_ORIGIN = 'https://ais-pre-th27leuueq636xx3l5yljq-727281735815.asia-northeast1.run.app';
const SEO_SITEMAP_ENTRIES: Array<{ path: string; changefreq: string; priority: string }> = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/deals', changefreq: 'daily', priority: '0.9' },
  { path: '/discounts', changefreq: 'daily', priority: '0.9' },
  { path: '/calculate', changefreq: 'weekly', priority: '0.8' },
  { path: '/invest', changefreq: 'weekly', priority: '0.8' },
  { path: '/ai', changefreq: 'weekly', priority: '0.8' },
];
const SEO_LASTMOD = '2026-12-20';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function resolveSafeOrigin(req: Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && configured !== 'MY_APP_URL') {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // fall through to validated request host
    }
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const protocol = forwardedProto === 'https' || req.secure ? 'https' : 'http';
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const rawHost = forwardedHost || String(req.get('host') || '').trim();
  if (/^[a-zA-Z0-9.-]+(?::\d{1,5})?$/.test(rawHost)) {
    return `${protocol}://${rawHost}`;
  }
  return `http://localhost:${PORT}`;
}

function buildRobotsTxt(origin: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /deals',
    'Allow: /calculate',
    'Allow: /discounts',
    'Allow: /invest',
    'Disallow: /api/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

function buildSitemapXml(origin: string): string {
  const urls = SEO_SITEMAP_ENTRIES.map(
    (entry) =>
      `  <url>\n    <loc>${escapeXml(`${origin}${entry.path}`)}</loc>\n    <lastmod>${SEO_LASTMOD}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
  ).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

function injectRouteSeo(html: string, req: Request): string {
  const pathname = req.path === '/' ? '/' : req.path.replace(/\/+$/, '');
  const meta = SEO_ROUTE_MAP[pathname] || SEO_ROUTE_MAP['/'];
  const origin = resolveSafeOrigin(req);
  const canonicalUrl = `${origin}${meta.path}`;
  const imageUrl = `${origin}${SEO_IMAGE_PATH}`;

  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeCanonical = escapeHtmlAttr(canonicalUrl);
  const safeImage = escapeHtmlAttr(imageUrl);
  const safeOgType = escapeHtmlAttr(meta.ogType);

  let updated = html;
  updated = updated.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  updated = updated.replace(
    /<meta\s+name="description"[\s\S]*?content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  updated = updated.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${safeCanonical}" />`
  );
  updated = updated.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${safeOgType}" />`
  );
  updated = updated.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  updated = updated.replace(
    /<meta\s+property="og:description"[\s\S]*?content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  updated = updated.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${safeCanonical}" />`
  );
  updated = updated.replace(
    /<meta\s+property="og:image"[\s\S]*?content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${safeImage}" />`
  );
  updated = updated.replace(
    /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image:alt" content="${safeTitle}" />`
  );
  updated = updated.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  updated = updated.replace(
    /<meta\s+name="twitter:description"[\s\S]*?content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );
  updated = updated.replace(
    /<meta\s+name="twitter:image"[\s\S]*?content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${safeImage}" />`
  );
  updated = updated.replace(
    /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image:alt" content="${safeTitle}" />`
  );
  // Keep JSON-LD absolute URLs aligned with the active origin
  if (origin !== DEFAULT_SITE_ORIGIN) {
    updated = updated.replace(
      /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi,
      (_match, jsonBody: string) =>
        `<script type="application/ld+json">${jsonBody.split(DEFAULT_SITE_ORIGIN).join(origin)}</script>`
    );
  }
  return updated;
}

// User Feedback endpoint (supports both signed-in users and guests)
const feedbackRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 12, keyPrefix: 'feedback' });
app.post('/api/feedback', feedbackRateLimit, (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as {
      category?: unknown;
      rating?: unknown;
      message?: unknown;
      userEmail?: unknown;
      userName?: unknown;
      appPage?: unknown;
    };
    const allowedCategories = new Set(['bug', 'feature', 'improvement', 'general']);
    const category =
      typeof body.category === 'string' && allowedCategories.has(body.category)
        ? body.category
        : 'general';
    const rawRating = Number(body.rating);
    const rating = Number.isFinite(rawRating)
      ? Math.min(5, Math.max(1, Math.round(rawRating)))
      : 5;
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1500) : '';
    if (message.length < 4) {
      res.status(400).json({ error: 'Please write at least a few words of feedback.' });
      return;
    }

    const dataDir = path.resolve(process.cwd(), '.data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const feedbackPath = path.join(dataDir, 'feedback.json');
    let items: Array<Record<string, unknown>> = [];
    if (fs.existsSync(feedbackPath)) {
      try {
        const raw = fs.readFileSync(feedbackPath, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) items = parsed;
      } catch {
        items = [];
      }
    }

    const entry = {
      id: `fb_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      category,
      rating,
      message,
      userEmail: typeof body.userEmail === 'string' ? body.userEmail.trim().slice(0, 200) : '',
      userName: typeof body.userName === 'string' ? body.userName.trim().slice(0, 120) : '',
      appPage: typeof body.appPage === 'string' ? body.appPage.trim().slice(0, 60) : '',
      createdAt: new Date().toISOString(),
    };

    items.unshift(entry);
    fs.writeFileSync(feedbackPath, JSON.stringify(items.slice(0, 500), null, 2), 'utf8');
    res.status(201).json({ ok: true, id: entry.id, createdAt: entry.createdAt });
  } catch {
    res.status(500).json({ error: 'Unable to save feedback right now.' });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  // Serve dynamic robots.txt and sitemap.xml aligned with the active origin
  app.get('/robots.txt', (req: Request, res: Response) => {
    const origin = resolveSafeOrigin(req);
    res
      .status(200)
      .set({
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=60, s-maxage=600',
      })
      .send(buildRobotsTxt(origin));
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const origin = resolveSafeOrigin(req);
    res
      .status(200)
      .set({
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=60, s-maxage=600',
      })
      .send(buildSitemapXml(origin));
  });

  app.get('/googleca8e8f05b45f70a5.html', (_req: Request, res: Response) => {
    res
      .status(200)
      .set({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache, must-revalidate',
      })
      .send('google-site-verification: googleca8e8f05b45f70a5.html');
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.get(['/', '/deals', '/discounts', '/calculate', '/invest', '/ai', '/tools', '/learn'], async (req: Request, res: Response, next: NextFunction) => {
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        res
          .status(200)
          .set({
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'X-Robots-Tag': 'index, follow',
          })
          .end(injectRouteSeo(transformed, req));
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndexPath = path.resolve(distDir, 'index.html');
    const cachedDistIndex = fs.existsSync(distIndexPath) ? fs.readFileSync(distIndexPath, 'utf8') : '';
    const srcAssets = path.resolve(distDir, 'src/assets');
    if (fs.existsSync(srcAssets)) {
      app.use('/src/assets', express.static(srcAssets, { maxAge: '365d', immutable: true }));
    }
    const hashedAssets = path.resolve(distDir, 'assets');
    if (fs.existsSync(hashedAssets)) {
      app.use('/assets', express.static(hashedAssets, { maxAge: '365d', immutable: true }));
    }
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (/\.(js|css|jpg|jpeg|png|gif|svg|webp|woff2)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.use((req: Request, res: Response) => {
      const normalized = req.path === '/' ? '/' : req.path.replace(/\/+$/, '');
      const looksLikeStaticAsset =
        normalized.startsWith('/assets/') ||
        normalized.startsWith('/src/assets/') ||
        /\.(js|mjs|css|map|jpg|jpeg|png|gif|svg|webp|ico|woff|woff2|json|webmanifest)$/i.test(
          normalized
        );
      if (looksLikeStaticAsset) {
        res.status(404).set('Cache-Control', 'no-store').type('text/plain').send('Not found');
        return;
      }
      const isPublicSeoRoute = Boolean(SEO_ROUTE_MAP[normalized]);
      if (cachedDistIndex) {
        res
          .status(200)
          .set({
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache, must-revalidate',
            'X-Robots-Tag': isPublicSeoRoute ? 'index, follow' : 'noindex, follow',
          })
          .end(injectRouteSeo(cachedDistIndex, req));
        return;
      }
      res.set('Cache-Control', 'no-cache');
      res.sendFile(distIndexPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nexora fin-calculator server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Nexora fin-calculator server:', err);
  process.exit(1);
});
