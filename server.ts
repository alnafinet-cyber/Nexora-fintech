import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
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

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length >= 20 ? token : null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const rawToken = getBearerToken(req);
  if (!rawToken) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const tokenHash = hashToken(rawToken);
  const store = readStore();
  const now = Date.now();
  const session = store.sessions.find(
    (s) => s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > now
  );
  if (!session) {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
  const user = store.users.find((u) => u.id === session.userId);
  if (!user) {
    return res.status(401).json({ error: 'Account not found. Please sign in again.' });
  }
  req.user = user;
  req.sessionTokenHash = tokenHash;
  return next();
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
    return { status: 502, message: 'Live research service credentials are unavailable or invalid. Please check your API key in Settings > Secrets.' };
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
  const { fullName, email, password, confirmPassword, countryCode, currencyCode, gender, profession, termsAccepted } = req.body ?? {};

  const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanCountry = typeof countryCode === 'string' ? countryCode.trim().toUpperCase().slice(0, 3) : 'US';
  const cleanCurrency = typeof currencyCode === 'string' ? currencyCode.trim().toUpperCase().slice(0, 3) : 'USD';
  const cleanGender = typeof gender === 'string' ? gender.trim().slice(0, 40) : '';
  const cleanProfession = typeof profession === 'string' ? profession.trim().slice(0, 60) : 'Employee';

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
  recordActivity(store, newUser.id, 'account', 'Created Nexora Financial account');
  writeStore(store);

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
  recordActivity(store, user.id, 'account', 'Signed in to Nexora FinFlow');
  writeStore(store);

  return res.json({
    token: rawToken,
    user: sanitizeUser(user),
  });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  const store = readStore();
  store.sessions = store.sessions.filter((s) => s.tokenHash !== req.sessionTokenHash);
  writeStore(store);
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
  const { fullName, countryCode, currencyCode, gender, profession, theme, notifications } = req.body ?? {};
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

app.post('/api/discount/discover', requireAuth, async (req: AuthedRequest, res: Response) => {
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
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'Live product discovery requires a configured GEMINI_API_KEY on the server.',
    });
  }

  try {
    const verifiedAt = new Date().toISOString();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: [
        'You are the product search engine for Nexora Financial.',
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
      ? parsed.products.slice(0, 6).map((p) => ({
          name: typeof p.name === 'string' ? p.name : 'Unknown product',
          retailer: typeof p.retailer === 'string' ? p.retailer : 'Store not verified',
          currentPrice: typeof p.currentPrice === 'string' ? p.currentPrice : 'Not verified',
          qualityInfo: typeof p.qualityInfo === 'string' ? p.qualityInfo : 'Quality details unavailable',
          imageUrl: isValidSafeUrl(p.imageUrl) ? p.imageUrl : null,
          retailerUrl: isValidSafeUrl(p.retailerUrl) ? p.retailerUrl : null,
          withinBudget: typeof p.withinBudget === 'boolean' ? p.withinBudget : undefined,
          lastVerifiedAt: verifiedAt,
        }))
      : [];

    const store = readStore();
    recordActivity(store, req.user!.id, 'discount', `Searched "${cleanQuery}" (${cleanQuality}, max ${cleanBudget} ${cleanCurrency})`);
    writeStore(store);

    return res.json({
      summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      limitations: typeof parsed.limitations === 'string' ? parsed.limitations : '',
      products: safeProducts,
      sources: citations,
      verifiedAt,
    });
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
      error: 'Local retailer lookup requires a configured GEMINI_API_KEY on the server.',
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

// ---------- PILLAR 03: INVESTMENT RESEARCH & BUDGET-BASED SYSTEM ----------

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
      error: 'Live investment research requires a configured GEMINI_API_KEY on the server.',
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
      model: 'gemini-helium',
      system_instruction: [
        'You are the Nexora Financial budget-based investment analysis engine.',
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
    recordActivity(store, req.user!.id, 'investment', `Analyzed ${cleanRisk} budget plan (${budget} ${cleanCurrency}, ${pVal} ${cleanUnit})`);
    writeStore(store);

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
      error: 'Live investment research requires a configured GEMINI_API_KEY on the server.',
    });
  }

  try {
    const updatedAt = new Date().toISOString();
    const prompt = cleanQuery
      ? `Research ${cleanQuery} in the ${cleanCat} asset class for an everyday investor based in ${cleanCountry} (preferred currency ${cleanCurrency}). Provide up to 4 relevant assets or instruments.`
      : `Provide an objective educational overview of 4 widely researched, well-established examples in the ${cleanCat} asset class accessible to everyday investors in ${cleanCountry} (reference currency ${cleanCurrency}).`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: [
        'You are a responsible financial research educator for Nexora Financial.',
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
    recordActivity(store, req.user!.id, 'investment', `Researched ${cleanCat}${cleanQuery ? `: ${cleanQuery}` : ''}`);
    writeStore(store);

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
      error: 'The AI Investment Research Assistant requires a configured GEMINI_API_KEY on the server.',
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
      model: 'gemini-helium',
      system_instruction: [
        'You are the Nexora Financial AI Investment Research Assistant.',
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

// Unknown API routes return clean JSON 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const srcAssets = path.resolve(distDir, 'src/assets');
    if (fs.existsSync(srcAssets)) {
      app.use('/src/assets', express.static(srcAssets));
    }
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nexora Financial server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Nexora Financial server:', err);
  process.exit(1);
});
