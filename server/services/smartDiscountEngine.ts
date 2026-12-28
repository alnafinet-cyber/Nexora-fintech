import { GoogleGenAI } from '@google/genai';
import {
  getCountryShoppingConfig,
  isRetailerAllowedForCountry,
  isTrustedCountryRetailer,
} from '../../src/data/countryRetailers.ts';
import { isValidSafeUrl } from '../store.ts';

export type VerificationStatus = 'verified' | 'estimated' | 'unverified';
export type DealSortMode = 'best_deal' | 'relevance' | 'lowest_price';

export interface ProductSpecs {
  display?: string | null;
  processor?: string | null;
  ram?: string | null;
  storage?: string | null;
  camera?: string | null;
  battery?: string | null;
  network?: string | null;
  extras?: string | null;
}

export interface ParsedSearchIntent {
  rawQuery: string;
  normalizedQuery: string;
  correctedQuery: string;
  wasCorrected: boolean;
  detectedBrands: string[];
  detectedCategory: string | null;
  synonyms: string[];
  mustIncludeTokens: string[];
  excludeAccessoryTokens: boolean;
  searchKeywords: string[];
  qualityHint: 'Standard' | 'High Quality' | 'Premium';
  maxBudget: number | null;
  summary: string;
}

export interface SmartDealCandidate {
  id: string;
  title: string;
  brand?: string | null;
  category?: string | null;
  currentPrice: number | null;
  originalListPrice: number | null;
  priceDisplay: string;
  currencyCode: string;
  shopName: string;
  productUrl: string;
  imageUrl: string;
  fallbackImageUrl?: string;
  qualityLevel: 'Standard' | 'High Quality' | 'Premium';
  rating: number | null;
  reviewCount: number | null;
  availability?: string | null;
  deliveryNote?: string | null;
  verificationStatus: VerificationStatus;
  lastVerifiedAt: string;
  sourceKind: 'structured' | 'grounded_web' | 'web_catalog';
  specBullets?: string[];
  descriptionBullets?: string[];
  sellerLocation?: string | null;
  specs?: ProductSpecs;
  whyThisPrice?: string | null;
}

export interface RankedSmartDeal extends SmartDealCandidate {
  originalPrice: number; // kept in sync with currentPrice ?? 0 for backward compat with DealListing
  discountPercent: number;
  savingsAmount: number;
  relevanceScore: number;
  dealScore: number;
  countryCode: string;
  trustedRetailer: boolean;
  flags: string[];
  reason: string;
  specs: ProductSpecs;
  highlights: string[];
  whyThisPrice: string;
  withinBudget: boolean | null;
  budgetDelta: number | null;
}

const KNOWN_BRANDS: Record<string, string[]> = {
  dell: ['dell', 'dll', 'inspiron', 'xps', 'latitude', 'alienware', 'vostro'],
  hp: ['hp', 'hewlett', 'pavilion', 'envy', 'spectre', 'omen', 'victus', 'elitebook'],
  lenovo: ['lenovo', 'lenvo', 'lenov', 'thinkpad', 'ideapad', 'legion', 'yoga'],
  asus: ['asus', 'asuz', 'zenbook', 'vivobook', 'rog', 'tuf'],
  acer: ['acer', 'ascer', 'predator', 'nitro', 'aspire', 'swift'],
  apple: ['apple', 'iphone', 'macbook', 'ipad', 'airpods', 'iwatch'],
  samsung: ['samsung', 'galaxy'],
  sony: ['sony', 'wh-1000xm', 'wf-1000xm', 'bravia', 'playstation', 'ps5'],
  bose: ['bose', 'quietcomfort'],
  jbl: ['jbl'],
  anker: ['anker', 'soundcore'],
  nike: ['nike', 'air max', 'jordan', 'pegasus'],
  adidas: ['adidas', 'ultraboost'],
  xiaomi: ['xiaomi', 'redmi', 'poco'],
  oneplus: ['oneplus', 'one plus'],
  google: ['google pixel', 'pixel 6', 'pixel 7', 'pixel 8', 'pixel 9', 'pixel 10'],
  motorola: ['motorola', 'moto g', 'moto e', 'moto a', 'moto edge', 'razr'],
  nokia: ['nokia'],
  symphony: ['symphony'],
  infinix: ['infinix', 'hot ', 'note ', 'smart '],
  tecno: ['tecno', 'camon', 'spark', 'pova'],
  itel: ['itel'],
  honor: ['honor'],
  nothing: ['nothing phone', 'cmf phone'],
  logitech: ['logitech', 'mx master'],
  lg: ['lg'],
  canon: ['canon', 'eos'],
  nikon: ['nikon'],
  garmin: ['garmin'],
  msi: ['msi', 'katana', 'stealth'],
  razer: ['razer', 'blade'],
  sennheiser: ['sennheiser'],
  beats: ['beats'],
  huawei: ['huawei'],
  oppo: ['oppo', 'reno'],
  vivo: ['vivo', 'iqoo'],
  realme: ['realme', 'narzo'],
  walton: ['walton', 'primo'],
  philips: ['philips'],
  dyson: ['dyson'],
};

const BRAND_MATCH_STOP_EXCLUDE = new Set(['models', 'model', 'delivery', 'delete', 'delta', 'deluxe', 'delay', 'note', 'smart', 'hot']);

function matchesWordBoundary(haystack: string, term: string): boolean {
  const clean = term.trim().toLowerCase();
  if (!clean) return false;
  if (BRAND_MATCH_STOP_EXCLUDE.has(clean)) return false;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(haystack);
}

const TYPO_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bdll\b/gi, 'dell'],
  [/\bdel\b(?=\s+(?:lapto|laptop|pc|xps|inspiron|notebook|monitor))/gi, 'dell'],
  [/\blapto(p?s?)?\b/gi, 'laptop'],
  [/\blaptt?op\b/gi, 'laptop'],
  [/\blapop\b/gi, 'laptop'],
  [/\blptop\b/gi, 'laptop'],
  [/\blabtop\b/gi, 'laptop'],
  [/\bgamingg?\b/gi, 'gaming'],
  [/\bgamin\b/gi, 'gaming'],
  [/\bgamng\b/gi, 'gaming'],
  [/\biph[o0]n(?!e)\b/gi, 'iphone'],
  [/\biphoen\b/gi, 'iphone'],
  [/\bifone\b/gi, 'iphone'],
  [/\bsamsn?g\b/gi, 'samsung'],
  [/\bsamsug\b/gi, 'samsung'],
  [/\bsamung\b/gi, 'samsung'],
  [/\bheadphons?\b/gi, 'headphones'],
  [/\bhedphones?\b/gi, 'headphones'],
  [/\bheaphones?\b/gi, 'headphones'],
  [/\bheadfone?s?\b/gi, 'headphones'],
  [/\bwireles\b/gi, 'wireless'],
  [/\bwirless\b/gi, 'wireless'],
  [/\bwirles\b/gi, 'wireless'],
  [/\bearbud\b/gi, 'earbuds'],
  [/\beabuds\b/gi, 'earbuds'],
  [/\bearpds\b/gi, 'earbuds'],
  [/\bairpod(?!s)\b/gi, 'airpods'],
  [/\bsmartwach\b/gi, 'smartwatch'],
  [/\bsmartwacth\b/gi, 'smartwatch'],
  [/\bmacbok\b/gi, 'macbook'],
  [/\bmakbook\b/gi, 'macbook'],
  [/\bcamra\b/gi, 'camera'],
  [/\bcamerea\b/gi, 'camera'],
  [/\bmoniter\b/gi, 'monitor'],
  [/\bmonitr\b/gi, 'monitor'],
  [/\bsneekers\b/gi, 'sneakers'],
  [/\bsneekrs\b/gi, 'sneakers'],
  [/\bshos\b/gi, 'shoes'],
  [/\bshoos\b/gi, 'shoes'],
  [/\btrvel\b/gi, 'travel'],
  [/\btravelling\b/gi, 'travel'],
  [/\btraveling\b/gi, 'travel'],
  [/\bphne\b/gi, 'phone'],
  [/\bphon\b/gi, 'phone'],
  [/\bmobail\b/gi, 'mobile'],
  [/\bmobil\b/gi, 'mobile'],
  [/\bsmartphne\b/gi, 'smartphone'],
  [/\baddidas\b/gi, 'adidas'],
  [/\badidass\b/gi, 'adidas'],
  [/\blenvo\b/gi, 'lenovo'],
  [/\basuz\b/gi, 'asus'],
  [/\baple\b/gi, 'apple'],
  [/\bapel\b/gi, 'apple'],
  [/\bphillips\b/gi, 'philips'],
  [/\bkeybord\b/gi, 'keyboard'],
  [/\bkeyboad\b/gi, 'keyboard'],
  [/\bbudget\b/gi, 'budget'],
  [/\bchep\b/gi, 'cheap'],
  [/\boffice\s+chare?\b/gi, 'office chair'],
  [/\bchar\b(?=\s|$)/gi, 'chair'],
];

const NON_PRODUCT_URL_PATTERNS = [
  '/newsroom',
  '/news/',
  '/blog/',
  '/blogs/',
  '/article',
  '/articles/',
  '/questions/',
  '/forum',
  '/forums/',
  '/review',
  '/reviews/',
  '/compare',
  '/guide/',
  '/guides/',
  '/spec',
  '/specs',
  '/press/',
  '/wiki/',
  'news18.com',
  'rvmobileinternet.com',
  'gsmarena.com',
  'phonearena.com',
  'kimovil.com',
  '91mobiles.com',
  'techradar.com',
  'theverge.com',
  'cnet.com',
  'tomsguide.com',
  'wikipedia.org',
  'reddit.com',
  'quora.com',
  'youtube.com',
  'youtu.be',
  'facebook.com',
  'instagram.com',
  'tiktok.com',
  'pinterest.',
  'pricehistory',
  '/collections/',
  '/category/',
  '/buying-guide',
  '/buyers-guide',
];

const NON_PRODUCT_TITLE_PATTERNS = [
  /\bquestions and answers\b/i,
  /\bnewsroom\b/i,
  /\bsale frenzy\b/i,
  /\bmassive queues\b/i,
  /\bget ready to (upgrade|discover)\b/i,
  /\bcellular evolution\b/i,
  /\bleaks?\b/i,
  /\brumors?\b/i,
  /\bhere(?:'s| is) (?:why|how|what)\b/i,
  /\btop \d+ best\b/i,
  /\bbest .+ (?:in|of|for) 202\d\b/i,
  /\breview\s*[:|–-]/i,
  /\bvs\.?\s/i,
  /\blatest .+ models\b/i,
  /\bshop new apple iphones at\b/i,
  /\bbuying guide\b/i,
  /\bbuyer'?s guide\b/i,
  /\bsmartphones\s*&\s*devices\b/i,
  /^products\s*\|\s*/i,
];

export function isNonProductPage(title: string, url: string): boolean {
  const lowerUrl = (url || '').toLowerCase();
  if (NON_PRODUCT_URL_PATTERNS.some((p) => lowerUrl.includes(p))) return true;
  if (NON_PRODUCT_TITLE_PATTERNS.some((re) => re.test(title))) return true;
  if (/^iphone$|^samsung$|^mobile phone$/i.test(title.trim())) return true;
  return false;
}

interface CategorySpec {
  id: string;
  label: string;
  queryTerms: string[];
  matchTerms: string[];
  accessoryRejectTerms: string[];
  synonyms: string[];
}

const CATEGORY_SPECS: CategorySpec[] = [
  {
    id: 'laptop',
    label: 'Laptops',
    queryTerms: ['laptop', 'laptops', 'notebook', 'macbook', 'ultrabook', 'chromebook', 'thinkpad', 'xps', 'inspiron', 'ideapad', 'legion', 'zenbook', 'vivobook', 'pavilion', 'envy', 'spectre', 'alienware', 'omen', 'victus'],
    matchTerms: ['laptop', 'notebook', 'macbook', 'ultrabook', 'chromebook', 'thinkpad', 'xps', 'inspiron', 'ideapad', 'legion', 'zenbook', 'vivobook', 'pavilion', 'envy', 'spectre', 'alienware', 'omen', 'victus', 'latitude', 'vostro', 'rog', 'tuf', 'nitro', 'predator', 'aspire', 'katana', 'blade'],
    accessoryRejectTerms: ['sleeve', 'bag', 'backpack', 'case', 'cover', 'skin', 'sticker', 'charger', 'adapter', 'battery replacement', 'cooling pad', 'stand', 'mousepad', 'keyboard cover', 'screen protector', 'hub', 'docking', 'cable', 'decal', 'wrist rest'],
    synonyms: ['laptop', 'notebook', 'portable computer'],
  },
  {
    id: 'smartphone',
    label: 'Mobile Phones',
    queryTerms: ['phone', 'phones', 'smartphone', 'smartphones', 'iphone', 'mobile', 'mobiles', 'android', 'galaxy', 'pixel', 'redmi', 'oneplus', 'handset', 'cell phone'],
    matchTerms: [
      'phone', 'smartphone', 'iphone', 'galaxy', 'pixel', 'redmi', 'oneplus', 'poco', 'realme',
      'oppo', 'vivo', 'handset', '5g', 'mobile', 'infinix', 'tecno', 'itel', 'motorola', 'moto',
      'nokia', 'symphony', 'honor', 'walton', 'primo', 'huawei', 'nothing phone', 'cmf',
    ],
    accessoryRejectTerms: [
      'phone case', 'clear case', 'silicone case', 'case', 'cover', 'back cover', 'bumper',
      'tempered glass', 'screen protector', 'cable', 'charger', 'power bank', 'tripod', 'ring light',
      'video rig', 'gimbal', 'car mount', 'holder', 'lanyard', 'lens protector', 'cover for',
      'case for', 'skin for', 'buds', 'earbuds', 'earphone', 'earphones', 'headphone', 'headphones',
      'airpods', 'watch', 'smartwatch', 'tab', 'tablet', 'ipad', 'pad', 'redmi pad', 'xiaomi pad',
      'oneplus pad', 'honor pad', 'matepad', 'galaxy tab', 'lenovo tab', 'laptop', 'macbook', 'speaker',
      'adapter', 'microsd', 'sd card', 'selfie stick', 'stylus', 'cooling fan', 'repair', 'display panel',
      'sim card', 'plan', 'prepaid card', 'recharge',
    ],
    synonyms: ['smartphone', 'mobile phone', 'phone'],
  },
  {
    id: 'headphones',
    label: 'Audio & Headphones',
    queryTerms: ['headphones', 'headphone', 'earbuds', 'earphones', 'airpods', 'headset', 'earbud', 'buds', 'anc', 'noise cancelling', 'noise canceling'],
    matchTerms: ['headphone', 'headphones', 'earbud', 'earbuds', 'earphone', 'earphones', 'airpods', 'headset', 'buds', 'wh-1000', 'wf-1000', 'quietcomfort', 'anc', 'over-ear', 'in-ear', 'tws'],
    accessoryRejectTerms: ['ear pad', 'earpad', 'replacement pad', 'cushion', 'case for airpods', 'airpods case', 'silicone cover', 'ear tip', 'charging cable', 'headphone stand', 'hook', 'pouch'],
    synonyms: ['headphones', 'earbuds', 'wireless audio'],
  },
  {
    id: 'smartwatch',
    label: 'Smartwatches',
    queryTerms: ['smartwatch', 'watch', 'apple watch', 'garmin', 'fitness tracker', 'wearable'],
    matchTerms: ['smartwatch', 'watch', 'band', 'tracker', 'garmin', 'wearable', 'fitbit'],
    accessoryRejectTerms: ['watch strap', 'replacement band', 'screen protector', 'case for watch', 'charging dock', 'watch charger', 'bumper'],
    synonyms: ['smartwatch', 'fitness watch'],
  },
  {
    id: 'tablet',
    label: 'Tablets',
    queryTerms: ['tablet', 'ipad', 'galaxy tab', 'kindle'],
    matchTerms: ['tablet', 'ipad', 'tab', 'kindle', 'e-reader'],
    accessoryRejectTerms: ['folio case', 'tablet cover', 'stylus tip', 'screen protector', 'keyboard case', 'sleeve'],
    synonyms: ['tablet', 'slate'],
  },
  {
    id: 'monitor',
    label: 'Monitors',
    queryTerms: ['monitor', 'display', 'screen'],
    matchTerms: ['monitor', 'display', 'ips', 'oled', '144hz', '240hz', '4k', 'ultrawide', 'qhd'],
    accessoryRejectTerms: ['monitor arm', 'monitor stand', 'hdmi cable', 'displayport cable', 'privacy filter', 'cleaning kit', 'light bar'],
    synonyms: ['monitor', 'pc display'],
  },
  {
    id: 'camera',
    label: 'Cameras',
    queryTerms: ['camera', 'dslr', 'mirrorless', 'webcam', 'gopro'],
    matchTerms: ['camera', 'dslr', 'mirrorless', 'webcam', 'gopro', 'eos', 'alpha', 'lumix'],
    accessoryRejectTerms: ['camera bag', 'lens cap', 'strap', 'tripod', 'sd card', 'memory card', 'battery charger', 'screen film'],
    synonyms: ['camera', 'digital camera'],
  },
  {
    id: 'shoes',
    label: 'Footwear',
    queryTerms: ['shoes', 'shoe', 'sneakers', 'sneaker', 'running shoes', 'trainers', 'boots', 'sandals'],
    matchTerms: ['shoe', 'shoes', 'sneaker', 'sneakers', 'trainer', 'trainers', 'boot', 'boots', 'runner', 'running', 'sandal', 'air max', 'ultraboost', 'pegasus'],
    accessoryRejectTerms: ['shoelace', 'insole', 'shoe cleaner', 'shoe tree', 'socks', 'spray', 'horn'],
    synonyms: ['shoes', 'sneakers', 'footwear'],
  },
  {
    id: 'chair',
    label: 'Chairs & Furniture',
    queryTerms: ['chair', 'office chair', 'gaming chair', 'desk chair', 'ergonomic chair'],
    matchTerms: ['chair', 'ergonomic', 'mesh', 'lumbar', 'swivel', 'recliner'],
    accessoryRejectTerms: ['caster', 'wheel replacement', 'armrest cover', 'chair mat', 'slipcover', 'pillow cover'],
    synonyms: ['chair', 'seating'],
  },
  {
    id: 'coffee',
    label: 'Coffee & Kitchen',
    queryTerms: ['coffee maker', 'espresso', 'coffee machine', 'air fryer', 'blender', 'kettle', 'toaster'],
    matchTerms: ['coffee', 'espresso', 'brewer', 'air fryer', 'blender', 'kettle', 'toaster', 'barista', 'keurig', 'nespresso'],
    accessoryRejectTerms: ['filter paper', 'descaler', 'replacement carafe', 'coffee beans', 'pods pack', 'capsule holder', 'cleaning tablet'],
    synonyms: ['kitchen appliance', 'coffee machine'],
  },
];

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'for', 'with', 'and', 'or', 'of', 'in', 'to', 'on', 'at', 'by', 'is', 'my',
  'me', 'i', 'best', 'good', 'great', 'top', 'cheap', 'budget', 'affordable', 'deal', 'deals',
  'discount', 'sale', 'offer', 'buy', 'find', 'search', 'looking', 'under', 'below', 'less',
  'than', 'around', 'near', 'quality', 'new', 'please', 'need', 'want', 'price', 'her', 'his',
]);

export function levenshtein(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  const dp = new Array<number>(t.length + 1);
  for (let j = 0; j <= t.length; j += 1) dp[j] = j;
  for (let i = 1; i <= s.length; i += 1) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const temp = dp[j];
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[t.length];
}

function titleCaseToken(word: string): string {
  const special: Record<string, string> = {
    iphone: 'iPhone',
    ipad: 'iPad',
    macbook: 'MacBook',
    airpods: 'AirPods',
    hp: 'HP',
    lg: 'LG',
    msi: 'MSI',
    jbl: 'JBL',
    dell: 'Dell',
    sony: 'Sony',
    samsung: 'Samsung',
    apple: 'Apple',
    lenovo: 'Lenovo',
    asus: 'ASUS',
    acer: 'Acer',
    nike: 'Nike',
    adidas: 'Adidas',
    bose: 'Bose',
    anker: 'Anker',
    xiaomi: 'Xiaomi',
    oneplus: 'OnePlus',
    dyson: 'Dyson',
    philips: 'Philips',
    logitech: 'Logitech',
    canon: 'Canon',
    nikon: 'Nikon',
    garmin: 'Garmin',
    razer: 'Razer',
    sennheiser: 'Sennheiser',
    motorola: 'Motorola',
    nokia: 'Nokia',
    symphony: 'Symphony',
    infinix: 'Infinix',
    tecno: 'Tecno',
    itel: 'itel',
    honor: 'HONOR',
    nothing: 'Nothing',
    google: 'Google',
    huawei: 'Huawei',
    oppo: 'OPPO',
    vivo: 'vivo',
    realme: 'realme',
    walton: 'Walton',
  };
  return special[word.toLowerCase()] || word.charAt(0).toUpperCase() + word.slice(1);
}

const FUZZY_VOCABULARY = Array.from(
  new Set([
    ...Object.keys(KNOWN_BRANDS),
    'laptop', 'gaming', 'notebook', 'macbook', 'iphone', 'samsung', 'galaxy',
    'headphones', 'wireless', 'earbuds', 'earphones', 'airpods', 'smartwatch',
    'camera', 'monitor', 'tablet', 'shoes', 'sneakers', 'chair', 'office',
    'ergonomic', 'bluetooth', 'keyboard', 'mouse', 'speaker', 'printer', 'router',
    'blender', 'coffee', 'espresso', 'microwave', 'television', 'vacuum', 'travel',
    'student', 'portable', 'waterproof', 'battery', 'mobile', 'phone', 'smartphone',
  ])
);

export function parseSearchIntentDeterministic(
  rawQuery: string,
  optionalBudget?: number | null
): ParsedSearchIntent {
  const trimmed = rawQuery.replace(/\s+/g, ' ').trim().slice(0, 180);
  const lowerRaw = trimmed.toLowerCase();

  let corrected = lowerRaw;
  for (const [pattern, replacement] of TYPO_REPLACEMENTS) {
    corrected = corrected.replace(pattern, replacement);
  }

  // Fuzzy single-token correction against high-value shopping vocabulary
  const tokens = corrected.split(/\s+/).filter(Boolean);
  const fixedTokens = tokens.map((tok) => {
    const alpha = tok.replace(/[^a-z0-9]/g, '');
    if (alpha.length < 3 || /^\d+$/.test(alpha) || STOP_WORDS.has(alpha)) return tok;
    if (FUZZY_VOCABULARY.includes(alpha)) return tok;
    let bestWord = '';
    let bestDist = Infinity;
    for (const candidate of FUZZY_VOCABULARY) {
      if (Math.abs(candidate.length - alpha.length) > 2) continue;
      const dist = levenshtein(alpha, candidate);
      const maxAllowed = alpha.length <= 4 ? 1 : 2;
      if (dist <= maxAllowed && dist < bestDist) {
        bestDist = dist;
        bestWord = candidate;
      }
    }
    if (bestWord) {
      return tok.replace(alpha, bestWord);
    }
    return tok;
  });

  const correctedLower = fixedTokens.join(' ').replace(/\s+/g, ' ').trim();
  const displayCorrected = correctedLower
    .split(/\s+/)
    .map((w) => (STOP_WORDS.has(w) ? w : titleCaseToken(w)))
    .join(' ');

  const detectedBrands: string[] = [];
  for (const [brand, aliases] of Object.entries(KNOWN_BRANDS)) {
    if (aliases.some((alias) => matchesWordBoundary(correctedLower, alias))) {
      detectedBrands.push(titleCaseToken(brand));
    }
  }

  let matchedCategory: CategorySpec | null = null;
  for (const spec of CATEGORY_SPECS) {
    if (
      spec.queryTerms.some((term) =>
        term.includes(' ')
          ? correctedLower.includes(term)
          : matchesWordBoundary(correctedLower, term)
      )
    ) {
      matchedCategory = spec;
      break;
    }
  }

  const userAskedForAccessory = /\b(case|cover|sleeve|bag|backpack|charger|adapter|cable|strap|band|screen protector|tempered glass|stand|mount|pad|earpad|cushion|filter|tripod|ring light|video rig)\b/i.test(
    correctedLower
  );

  let parsedBudget: number | null =
    typeof optionalBudget === 'number' && Number.isFinite(optionalBudget) && optionalBudget > 0
      ? Math.round(optionalBudget * 100) / 100
      : null;

  if (parsedBudget === null) {
    const budgetMatch = correctedLower.match(/(?:under|below|max|budget|less than|within)\s*(?:[$£€₹৳]|usd|gbp|eur|bdt|inr|pkr|rs\.?)?\s*(\d[\d,]*(?:\.\d{1,2})?)/i);
    if (budgetMatch) {
      const val = Number(budgetMatch[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val > 0) parsedBudget = val;
    }
  }

  const qualityHint: ParsedSearchIntent['qualityHint'] =
    /\b(premium|flagship|pro|ultra|best|luxury|studio|high[- ]end)\b/i.test(correctedLower)
      ? 'Premium'
      : /\b(cheap|budget|affordable|value|entry|starter)\b/i.test(correctedLower)
      ? 'Standard'
      : 'High Quality';

  const searchKeywords = correctedLower
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));

  const mustIncludeTokens = Array.from(
    new Set([
      ...detectedBrands.map((b) => b.toLowerCase()),
      ...(matchedCategory
        ? matchedCategory.queryTerms.filter((t) => matchesWordBoundary(correctedLower, t)).slice(0, 1)
        : []),
    ])
  );

  const wasCorrected = correctedLower !== lowerRaw;
  const summaryParts: string[] = [];
  if (wasCorrected) summaryParts.push(`Corrected to "${displayCorrected}"`);
  if (detectedBrands.length > 0) summaryParts.push(`Brand: ${detectedBrands.join(', ')}`);
  if (matchedCategory) summaryParts.push(`Category: ${matchedCategory.label}`);

  return {
    rawQuery: trimmed,
    normalizedQuery: lowerRaw,
    correctedQuery: wasCorrected ? displayCorrected : trimmed,
    wasCorrected,
    detectedBrands,
    detectedCategory: matchedCategory ? matchedCategory.id : null,
    synonyms: matchedCategory ? matchedCategory.synonyms : [],
    mustIncludeTokens,
    excludeAccessoryTokens: Boolean(matchedCategory && !userAskedForAccessory),
    searchKeywords: Array.from(new Set(searchKeywords)),
    qualityHint,
    maxBudget: parsedBudget,
    summary: summaryParts.join(' · '),
  };
}

function getCategorySpec(categoryId: string | null): CategorySpec | null {
  if (!categoryId) return null;
  return CATEGORY_SPECS.find((s) => s.id === categoryId) || null;
}

/**
 * Word-boundary safe brand inference — prevents false matches like "models" -> "Dell"!
 */
export function inferBrandFromText(title: string): string | null {
  const clean = (title || '').replace(/[^\w\s+-]/g, ' ');
  for (const [brand, aliases] of Object.entries(KNOWN_BRANDS)) {
    if (aliases.some((alias) => matchesWordBoundary(clean, alias))) {
      return titleCaseToken(brand);
    }
  }
  return null;
}

function decodeBasicEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;/gi, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts real, structured hardware specs strictly from title & retailer spec bullets.
 * Never fabricates missing values.
 */
export function extractProductSpecs(title: string, bullets: string[] = []): ProductSpecs {
  const decodedBullets = bullets.map((b) => decodeBasicEntities(b)).filter(Boolean);
  const fullText = [decodeBasicEntities(title), ...decodedBullets].join(' | ');

  const specs: ProductSpecs = {};

  for (const b of decodedBullets) {
    if (!specs.display && /^display\s*:/i.test(b)) specs.display = b.replace(/^display\s*:/i, '').trim();
    if (!specs.processor && /^(?:processor|cpu|chipset)\s*:/i.test(b)) specs.processor = b.replace(/^(?:processor|cpu|chipset)\s*:/i, '').trim();
    if (!specs.camera && /^camera\s*:/i.test(b)) specs.camera = b.replace(/^camera\s*:/i, '').trim();
    if (!specs.battery && /^battery\s*:/i.test(b)) specs.battery = b.replace(/^battery\s*:/i, '').trim();
    if (!specs.ram && /\b(\d{1,2}\s*GB\s*RAM)\b/i.test(b)) specs.ram = b.match(/\b(\d{1,2}\s*GB\s*RAM)\b/i)?.[1] || null;
    if (!specs.storage && /\b((?:32|64|128|256|512)\s*GB|1\s*TB)\s*(?:ROM|Storage|SSD)?\b/i.test(b)) {
      specs.storage = b.match(/\b((?:32|64|128|256|512)\s*GB|1\s*TB)\b/i)?.[1] || null;
    }
    if (!specs.extras && /^features?\s*:/i.test(b)) {
      const feat = b.replace(/^features?\s*:/i, '').trim();
      specs.extras = feat;
      if (!specs.battery && /\b\d{4}\s*mAh\b/i.test(feat)) {
        specs.battery = feat.match(/\b(\d{4,5}\s*mAh(?:\s*,?\s*\d{2,3}W[^,]*)?)/i)?.[1] || null;
      }
    }
  }

  // Fallback extraction from title text (Amazon/retailer titles pack RAM/Storage/Screen/Camera)
  if (!specs.display) {
    const m = fullText.match(/\b([4-7]\.\d{1,2}(?:"|”|\s*inch|\s*-inch)?\s*(?:Super\s*AMOLED|AMOLED|OLED|IPS\s*LCD|PLS\s*LCD|LCD|LTPO|HD\+|FHD\+|QHD\+)?(?:\s*,?\s*(?:90Hz|120Hz|144Hz))?)/i);
    if (m && (m[0].includes('"') || m[0].includes('”') || /inch|amoled|oled|lcd|hz/i.test(m[0]))) {
      specs.display = m[0].trim();
    }
  }
  if (!specs.storage) {
    const m = fullText.match(/\b(32|64|128|256|512)\s*GB\b|\b(1|2)\s*TB\b/i);
    if (m) specs.storage = m[0].replace(/\s+/g, '').toUpperCase();
  }
  if (!specs.ram) {
    const m = fullText.match(/\b(2|3|4|6|8|12|16|24)\s*GB\s*(?:RAM|Memory)\b/i)
      || title.match(/\(\s*(?:\d+GB\s*[,+/]\s*)(\d{1,2}GB)\s*\)/i)
      || title.match(/(\d{1,2}\s*GB)\s*\/\s*(?:64|128|256|512)\s*GB/i);
    if (m) specs.ram = `${(m[1] || m[0]).replace(/ram|memory/gi, '').trim().toUpperCase()} RAM`.replace(/GB\s+GB/i, 'GB');
  }
  if (!specs.camera) {
    const m = fullText.match(/\b(\d{2,3}\s*MP(?:\s*\+\s*\d{1,2}\s*MP)*[^|,;]{0,24})/i);
    if (m) specs.camera = m[1].trim();
  }
  if (!specs.battery) {
    const m = fullText.match(/\b(\d{4,5}\s*mAh(?:\s*(?:battery|,?\s*\d{2,3}W[^|,;]{0,16}))?)/i);
    if (m) specs.battery = m[1].trim();
  }
  if (!specs.network) {
    if (/\b5G\b/i.test(fullText)) specs.network = '5G';
    else if (/\b4G|LTE|VoLTE\b/i.test(fullText)) specs.network = '4G LTE';
  }

  return specs;
}

function tidySnippet(raw: string, maxLen: number): string {
  const cleaned = raw.replace(/\s+/g, ' ').replace(/[,;:\s–-]+$/g, '').trim();
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return cut.replace(/[,;:\s–-]+$/g, '').trim();
}

export function specsToHighlights(specs: ProductSpecs): string[] {
  const parts: string[] = [];
  if (specs.ram && specs.storage) parts.push(`${specs.ram.replace(/\s*RAM/i, '')} / ${specs.storage}`);
  else if (specs.storage) parts.push(specs.storage);
  else if (specs.ram) parts.push(specs.ram);
  if (specs.display) parts.push(tidySnippet(specs.display, 34));
  if (specs.camera) parts.push(tidySnippet(specs.camera, 32));
  if (specs.battery) parts.push(tidySnippet(specs.battery, 30));
  else if (specs.network) parts.push(specs.network);
  return parts.filter(Boolean).slice(0, 4);
}

const CURRENCY_SYM_MAP: Record<string, string> = {
  USD: '$',
  GBP: '£',
  EUR: '€',
  BDT: '৳',
  INR: '₹',
  PKR: 'Rs ',
  CAD: 'CA$',
  AUD: 'A$',
  AED: 'AED ',
};

function fmtPrice(amount: number, currencyCode: string): string {
  const code = (currencyCode || 'USD').toUpperCase();
  const sym = CURRENCY_SYM_MAP[code] || `${code} `;
  const decimals = amount % 1 === 0 ? 0 : 2;
  return `${sym}${amount.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

/**
 * Produces a concise, honest, fact-grounded explanation of why this specific product
 * fits this price point & budget — strictly using verified listing attributes.
 */
export function buildValueExplanation(params: {
  brand: string | null;
  shopName: string;
  currentPrice: number | null;
  discountPercent: number;
  savingsAmount: number;
  currencyCode: string;
  budget: number | null;
  specs: ProductSpecs;
  rating: number | null;
  reviewCount: number | null;
  categoryLabel: string | null;
}): string {
  const sentences: string[] = [];
  const label = params.brand || params.shopName;

  if (params.currentPrice !== null && params.currentPrice > 0) {
    if (params.budget !== null && params.budget >= params.currentPrice) {
      const remaining = Math.round((params.budget - params.currentPrice) * 100) / 100;
      if (remaining > 0) {
        sentences.push(
          `Fits your budget with ${fmtPrice(remaining, params.currencyCode)} left over at ${params.shopName}.`
        );
      } else {
        sentences.push(`Matches your exact ${fmtPrice(params.budget, params.currencyCode)} budget at ${params.shopName}.`);
      }
    } else if (params.discountPercent >= 3 && params.savingsAmount > 0) {
      sentences.push(
        `Priced ${params.discountPercent}% below list at ${params.shopName}, saving ${fmtPrice(params.savingsAmount, params.currencyCode)}.`
      );
    } else {
      sentences.push(`Listed by ${params.shopName} at ${fmtPrice(params.currentPrice, params.currencyCode)}.`);
    }
  } else {
    sentences.push(`Direct ${label} listing on ${params.shopName}; confirm live checkout price on the store page.`);
  }

  const specBits: string[] = [];
  if (params.specs.ram) specBits.push(params.specs.ram);
  if (params.specs.storage) specBits.push(`${params.specs.storage} storage`);
  if (params.specs.display) specBits.push(tidySnippet(params.specs.display, 36));
  if (params.specs.processor) specBits.push(tidySnippet(params.specs.processor, 36));
  if (params.specs.camera) specBits.push(tidySnippet(params.specs.camera, 32));
  if (params.specs.battery) specBits.push(tidySnippet(params.specs.battery, 30));

  if (specBits.length > 0) {
    sentences.push(`Notable hardware: ${specBits.slice(0, 3).join(', ')}.`);
  } else if (params.categoryLabel === 'Mobile Phones') {
    sentences.push('Check the retailer page for exact RAM, storage variant, and warranty details.');
  }

  if (params.rating !== null && params.reviewCount && params.reviewCount > 0) {
    sentences.push(`Rated ${params.rating.toFixed(1)}/5 across ${params.reviewCount.toLocaleString('en-US')} buyer ratings.`);
  }

  return sentences.slice(0, 2).join(' ');
}

export function evaluateDiscountHonesty(input: {
  currentPrice: number | null;
  originalListPrice: number | null;
  sourceKind: SmartDealCandidate['sourceKind'];
  trustedRetailer: boolean;
  hasUrl: boolean;
}): {
  discountPercent: number;
  savingsAmount: number;
  verificationStatus: VerificationStatus;
  flags: string[];
} {
  const flags: string[] = [];
  const curr =
    typeof input.currentPrice === 'number' && Number.isFinite(input.currentPrice) && input.currentPrice > 0
      ? Math.round(input.currentPrice * 100) / 100
      : null;
  const orig =
    typeof input.originalListPrice === 'number' && Number.isFinite(input.originalListPrice) && input.originalListPrice > 0
      ? Math.round(input.originalListPrice * 100) / 100
      : null;

  if (!input.hasUrl || curr === null) {
    return {
      discountPercent: 0,
      savingsAmount: 0,
      verificationStatus: 'unverified',
      flags: curr === null ? ['price_check_required'] : ['missing_link'],
    };
  }

  let discountPercent = 0;
  let savingsAmount = 0;
  if (orig !== null && orig > curr) {
    const rawSavings = Math.round((orig - curr) * 100) / 100;
    const rawPct = Math.round((rawSavings / orig) * 100);
    if (rawPct >= 82) {
      flags.push('possible_inflated_price');
      discountPercent = rawPct;
      savingsAmount = rawSavings;
    } else if (rawPct >= 2) {
      discountPercent = rawPct;
      savingsAmount = rawSavings;
    }
  }

  const hasInflatedFlag = flags.includes('possible_inflated_price');
  let verificationStatus: VerificationStatus = 'unverified';

  if (input.sourceKind === 'structured' && !hasInflatedFlag) {
    verificationStatus = 'verified';
  } else if (input.sourceKind === 'grounded_web' && input.trustedRetailer && !hasInflatedFlag) {
    verificationStatus = 'verified';
  } else if (input.sourceKind === 'grounded_web') {
    verificationStatus = 'estimated';
  } else {
    verificationStatus = 'unverified';
  }

  return {
    discountPercent,
    savingsAmount,
    verificationStatus,
    flags,
  };
}

export function scoreRelevanceForIntent(
  candidate: { title: string; brand?: string | null; shopName: string; productUrl: string },
  intent: ParsedSearchIntent
): { score: number; rejected: boolean; reason: string } {
  // Always reject non-product pages (news articles, blogs, Q&A forums, press releases)
  if (isNonProductPage(candidate.title, candidate.productUrl)) {
    return { score: 0, rejected: true, reason: 'Non-product article or forum excluded' };
  }

  const haystack = `${candidate.title} ${candidate.brand || ''}`.toLowerCase();
  const catSpec = getCategorySpec(intent.detectedCategory);

  // Strict accessory rejection for primary devices (phones, laptops, headphones, etc.)
  if (catSpec && intent.excludeAccessoryTokens) {
    const isAccessory = catSpec.accessoryRejectTerms.some((term) =>
      term.includes(' ')
        ? haystack.includes(term)
        : matchesWordBoundary(haystack, term)
    );
    if (isAccessory) {
      return { score: 0, rejected: true, reason: `Non-${catSpec.label.toLowerCase()} accessory excluded` };
    }
  }

  let score = 0;

  if (catSpec) {
    const matchesCat = catSpec.matchTerms.some((t) =>
      t.includes(' ')
        ? haystack.includes(t)
        : matchesWordBoundary(haystack, t)
    );
    if (!matchesCat) {
      return { score: 0, rejected: true, reason: `Not in ${catSpec.label} category` };
    }
    score += 36;
  }

  // Brand matching using word boundaries
  if (intent.detectedBrands.length > 0) {
    const brandMatched = intent.detectedBrands.some((b) => {
      const aliases = KNOWN_BRANDS[b.toLowerCase()] || [b.toLowerCase()];
      return aliases.some((a) => matchesWordBoundary(haystack, a));
    });
    if (brandMatched) {
      score += 34;
    } else {
      return { score: 0, rejected: true, reason: `Different brand from ${intent.detectedBrands.join('/')}` };
    }
  }

  const keywords = intent.searchKeywords.filter(
    (kw) => !['phone', 'mobile', 'smartphone', 'laptop', 'computer'].includes(kw) || !catSpec
  );
  if (keywords.length > 0) {
    let matchedCount = 0;
    for (const kw of keywords) {
      if (matchesWordBoundary(haystack, kw) || haystack.includes(kw)) matchedCount += 1;
    }
    const coverage = matchedCount / keywords.length;
    score += Math.round(coverage * 30);
    if (matchedCount === 0 && !catSpec) {
      return { score: 0, rejected: true, reason: 'No query keyword match' };
    }
  } else {
    score += 24;
  }

  if (intent.correctedQuery.length >= 3 && haystack.includes(intent.correctedQuery.toLowerCase())) {
    score += 10;
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    rejected: score < 24,
    reason: score >= 65 ? 'Strong match' : 'Relevant match',
  };
}

export function normalizeDedupKey(title: string, shopName: string, price: number | null): string {
  const cleanTitle = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 7)
    .join(' ');
  const cleanShop = shopName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const priceBucket = price && price > 0 ? Math.round(price) : 0;
  return `${cleanShop}|${cleanTitle}|${priceBucket}`;
}

export function rankAndFilterSmartDeals(params: {
  candidates: SmartDealCandidate[];
  intent: ParsedSearchIntent;
  countryCode: string;
  sortBy?: DealSortMode;
  limit?: number;
  strictCountry?: boolean;
}): {
  items: RankedSmartDeal[];
  rejectedForeignCount: number;
  rejectedIrrelevantCount: number;
  removedDuplicatesCount: number;
  flaggedFakeDiscountCount: number;
  rejectedOverBudgetCount: number;
} {
  const {
    candidates,
    intent,
    countryCode,
    sortBy = 'best_deal',
    limit = 20,
    strictCountry = true,
  } = params;

  const seenKeys = new Set<string>();
  const seenUrls = new Set<string>();
  const ranked: RankedSmartDeal[] = [];
  let rejectedForeignCount = 0;
  let rejectedIrrelevantCount = 0;
  let removedDuplicatesCount = 0;
  let flaggedFakeDiscountCount = 0;
  let rejectedOverBudgetCount = 0;
  const catSpec = getCategorySpec(intent.detectedCategory);

  for (const cand of candidates) {
    const safeUrl = isValidSafeUrl(cand.productUrl) ? cand.productUrl : '';
    if (!safeUrl || !cand.title.trim()) continue;

    if (strictCountry && !isRetailerAllowedForCountry(safeUrl, countryCode)) {
      rejectedForeignCount += 1;
      continue;
    }

    const urlKey = safeUrl.split('#')[0].replace(/\/$/, '').toLowerCase();
    const dedupKey = normalizeDedupKey(cand.title, cand.shopName, cand.currentPrice);
    if (seenUrls.has(urlKey) || seenKeys.has(dedupKey)) {
      removedDuplicatesCount += 1;
      continue;
    }

    const inferredBrand = cand.brand || inferBrandFromText(cand.title);
    const rel = scoreRelevanceForIntent(
      {
        title: cand.title,
        brand: inferredBrand,
        shopName: cand.shopName,
        productUrl: safeUrl,
      },
      intent
    );
    if (rel.rejected) {
      rejectedIrrelevantCount += 1;
      continue;
    }

    // Strict budget enforcement when user provides a budget and price is known
    let withinBudget: boolean | null = null;
    let budgetDelta: number | null = null;
    if (intent.maxBudget !== null && cand.currentPrice !== null && cand.currentPrice > 0) {
      if (cand.currentPrice > intent.maxBudget) {
        rejectedOverBudgetCount += 1;
        continue;
      }
      withinBudget = true;
      budgetDelta = Math.round((intent.maxBudget - cand.currentPrice) * 100) / 100;
    }

    const trustedRetailer = isTrustedCountryRetailer(safeUrl, countryCode);
    const honesty = evaluateDiscountHonesty({
      currentPrice: cand.currentPrice,
      originalListPrice: cand.originalListPrice,
      sourceKind: cand.sourceKind,
      trustedRetailer,
      hasUrl: Boolean(safeUrl),
    });

    if (honesty.flags.includes('possible_inflated_price')) {
      flaggedFakeDiscountCount += 1;
    }

    seenUrls.add(urlKey);
    seenKeys.add(dedupKey);

    const allBullets = [...(cand.specBullets || []), ...(cand.descriptionBullets || [])];
    const extracted = extractProductSpecs(cand.title, allBullets);
    const mergedSpecs: ProductSpecs = { ...extracted, ...(cand.specs || {}) };
    const highlights = specsToHighlights(mergedSpecs);

    const statusBonus =
      honesty.verificationStatus === 'verified'
        ? 26
        : honesty.verificationStatus === 'estimated'
        ? 10
        : 0;
    const ratingBonus = cand.rating !== null ? Math.round((cand.rating / 5) * 12) : 0;
    const discountBonus =
      honesty.flags.includes('possible_inflated_price')
        ? -12
        : Math.min(24, Math.round(honesty.discountPercent * 0.7));
    const trustBonus = trustedRetailer ? 14 : 0;
    const priceKnownBonus = cand.currentPrice !== null && cand.currentPrice > 0 ? 16 : 0;
    const specsBonus = highlights.length >= 2 ? 8 : 0;

    const dealScore = Math.max(
      0,
      Math.min(
        100,
        Math.round(rel.score * 0.4 + statusBonus + ratingBonus + discountBonus + trustBonus + priceKnownBonus + specsBonus)
      )
    );

    const reasons: string[] = [];
    if (honesty.verificationStatus === 'verified' && honesty.discountPercent >= 4) {
      reasons.push(`Verified ${honesty.discountPercent}% below list price`);
    } else if (honesty.flags.includes('possible_inflated_price')) {
      reasons.push('Unusually high claimed discount — verify seller history');
    } else if (trustedRetailer) {
      reasons.push(`Official ${getCountryShoppingConfig(countryCode).countryName} retailer`);
    } else {
      reasons.push(rel.reason);
    }

    const whyThisPrice =
      cand.whyThisPrice?.trim() ||
      buildValueExplanation({
        brand: inferredBrand,
        shopName: cand.shopName,
        currentPrice: cand.currentPrice,
        discountPercent: honesty.discountPercent,
        savingsAmount: honesty.savingsAmount,
        currencyCode: cand.currencyCode,
        budget: intent.maxBudget,
        specs: mergedSpecs,
        rating: cand.rating,
        reviewCount: cand.reviewCount,
        categoryLabel: catSpec?.label || null,
      });

    ranked.push({
      ...cand,
      title: decodeBasicEntities(cand.title),
      brand: inferredBrand,
      category: cand.category || catSpec?.label || null,
      productUrl: safeUrl,
      originalPrice: cand.currentPrice ?? 0,
      discountPercent: honesty.discountPercent,
      savingsAmount: honesty.savingsAmount,
      verificationStatus: honesty.verificationStatus,
      relevanceScore: rel.score,
      dealScore,
      countryCode: countryCode.toUpperCase(),
      trustedRetailer,
      flags: honesty.flags,
      reason: reasons[0],
      specs: mergedSpecs,
      highlights,
      whyThisPrice,
      withinBudget,
      budgetDelta,
    });
  }

  ranked.sort((a, b) => {
    // Always prioritize listings that have confirmed prices above "See price on site"
    const aHasPrice = a.currentPrice !== null && a.currentPrice > 0 ? 1 : 0;
    const bHasPrice = b.currentPrice !== null && b.currentPrice > 0 ? 1 : 0;
    if (sortBy === 'lowest_price') {
      const ap = aHasPrice ? a.currentPrice! : Number.POSITIVE_INFINITY;
      const bp = bHasPrice ? b.currentPrice! : Number.POSITIVE_INFINITY;
      if (ap !== bp) return ap - bp;
      return b.relevanceScore - a.relevanceScore;
    }
    if (aHasPrice !== bHasPrice) return bHasPrice - aHasPrice;
    if (sortBy === 'relevance') {
      if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore;
      return b.dealScore - a.dealScore;
    }
    if (b.dealScore !== a.dealScore) return b.dealScore - a.dealScore;
    if (b.discountPercent !== a.discountPercent) return b.discountPercent - a.discountPercent;
    return b.relevanceScore - a.relevanceScore;
  });

  return {
    items: ranked.slice(0, limit),
    rejectedForeignCount,
    rejectedIrrelevantCount,
    removedDuplicatesCount,
    flaggedFakeDiscountCount,
    rejectedOverBudgetCount,
  };
}

// Fast cooldown guard so a 429 quota error never blocks every search for 14-32s
let geminiCooldownUntilMs = 0;

function extractTextFromInteraction(interaction: unknown): string {
  const rec = interaction as {
    outputs?: Array<{ type?: string; text?: string }>;
    text?: string;
  };
  if (Array.isArray(rec?.outputs)) {
    const joined = rec.outputs
      .filter((o) => o && (o.type === 'text' || typeof o.text === 'string'))
      .map((o) => o.text || '')
      .join('\n')
      .trim();
    if (joined) return joined;
  }
  return typeof rec?.text === 'string' ? rec.text.trim() : '';
}

function extractJsonBlock<T>(raw: string): T | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const match = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (match) {
      try {
        return JSON.parse(match[1].trim()) as T;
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

export async function enhanceIntentWithAI(
  ai: GoogleGenAI | null,
  rawQuery: string,
  baseIntent: ParsedSearchIntent,
  countryName: string
): Promise<ParsedSearchIntent> {
  if (!ai || !process.env.GEMINI_API_KEY?.trim() || Date.now() < geminiCooldownUntilMs) {
    return baseIntent;
  }
  const wordCount = rawQuery.trim().split(/\s+/).length;
  if (wordCount <= 4 && (baseIntent.detectedBrands.length > 0 || baseIntent.detectedCategory)) {
    return baseIntent;
  }

  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        store: false,
        system_instruction:
          'You parse e-commerce product searches. Return STRICT JSON only: {"correctedQuery":string,"detectedBrands":string[],"detectedCategory":string|null,"searchKeywords":string[],"excludeAccessoryTokens":boolean}. Do not invent fake brands. Allowed category IDs: laptop, smartphone, headphones, smartwatch, tablet, monitor, camera, shoes, chair, coffee, or null.',
        input: `Country: ${countryName}\nQuery: ${rawQuery}\nCurrent parse: ${baseIntent.correctedQuery}`,
        generation_config: { thinking_level: 'minimal' },
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 3500)),
    ]);

    const rawText = extractTextFromInteraction(interaction);
    const parsed = extractJsonBlock<{
      correctedQuery?: string;
      detectedBrands?: string[];
      detectedCategory?: string | null;
      searchKeywords?: string[];
      excludeAccessoryTokens?: boolean;
    }>(rawText);

    if (!parsed || !parsed.correctedQuery) return baseIntent;

    const cleanCorrected = String(parsed.correctedQuery).trim().slice(0, 120);
    const brands = Array.isArray(parsed.detectedBrands)
      ? parsed.detectedBrands.filter((b): b is string => typeof b === 'string' && b.trim().length > 0).slice(0, 4)
      : baseIntent.detectedBrands;
    const validCatIds = new Set(CATEGORY_SPECS.map((c) => c.id));
    const cat =
      typeof parsed.detectedCategory === 'string' && validCatIds.has(parsed.detectedCategory)
        ? parsed.detectedCategory
        : baseIntent.detectedCategory;
    const keywords = Array.isArray(parsed.searchKeywords)
      ? Array.from(
          new Set([
            ...baseIntent.searchKeywords,
            ...parsed.searchKeywords
              .filter((k): k is string => typeof k === 'string' && k.trim().length >= 2)
              .map((k) => k.trim().toLowerCase()),
          ])
        ).slice(0, 10)
      : baseIntent.searchKeywords;

    const wasCorrected = cleanCorrected.toLowerCase() !== rawQuery.trim().toLowerCase();
    return {
      ...baseIntent,
      correctedQuery: cleanCorrected || baseIntent.correctedQuery,
      wasCorrected: wasCorrected || baseIntent.wasCorrected,
      detectedBrands: brands.length > 0 ? brands : baseIntent.detectedBrands,
      detectedCategory: cat,
      searchKeywords: keywords,
      excludeAccessoryTokens:
        typeof parsed.excludeAccessoryTokens === 'boolean'
          ? parsed.excludeAccessoryTokens
          : baseIntent.excludeAccessoryTokens,
    };
  } catch (err) {
    const status = (err as { status?: number; statusCode?: number })?.status ?? (err as { statusCode?: number })?.statusCode;
    const msg = err instanceof Error ? err.message : '';
    if (status === 429) {
      geminiCooldownUntilMs = Date.now() + 5 * 60 * 1000;
    } else if (msg === 'timeout') {
      geminiCooldownUntilMs = Date.now() + 60 * 1000;
    }
    return baseIntent;
  }
}

export async function discoverGroundedDealsWithAI(params: {
  ai: GoogleGenAI | null;
  intent: ParsedSearchIntent;
  countryCode: string;
  currencyCode: string;
  maxResults?: number;
}): Promise<SmartDealCandidate[]> {
  const { ai, intent, countryCode, currencyCode, maxResults = 8 } = params;
  if (!ai || !process.env.GEMINI_API_KEY?.trim() || Date.now() < geminiCooldownUntilMs) {
    return [];
  }

  const config = getCountryShoppingConfig(countryCode, undefined, currencyCode);
  const retailerDomains = config.retailers.flatMap((r) => r.domains).join(', ');
  const retailerNames = config.retailers.map((r) => r.name).join(', ');
  const budgetLine =
    intent.maxBudget !== null
      ? `Maximum budget: ${intent.maxBudget} ${config.currencyCode}.`
      : 'No budget limit specified.';
  const checkedAt = new Date().toISOString();

  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        store: false,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'minimal' },
        system_instruction: [
          'You are a strict live product deal researcher.',
          'Search ONLY real, currently accessible product pages from trusted retailers in the requested country.',
          'NEVER invent prices, original prices, ratings, discounts, specs, or URLs.',
          'Return STRICT JSON ONLY: {"deals":[{"title":string,"brand":string|null,"currentPrice":number|null,"originalListPrice":number|null,"currencyCode":string,"shopName":string,"productUrl":string,"availability":string|null,"rating":number|null,"reviewCount":number|null,"specs":{"display":string|null,"processor":string|null,"ram":string|null,"storage":string|null,"camera":string|null,"battery":string|null,"network":string|null},"whyThisPrice":string|null}]}',
        ].join(' '),
        input: [
          `Find up to ${maxResults} real matching product listings for: "${intent.correctedQuery}"`,
          `Country: ${config.countryName} (${config.countryCode}), Currency: ${config.currencyCode}`,
          `Preferred local retailers: ${retailerNames} (domains: ${retailerDomains})`,
          budgetLine,
          intent.excludeAccessoryTokens
            ? 'Exclude unrelated accessories like cases, sleeves, chargers, earbuds, or articles.'
            : 'Match the user query closely.',
          'Only include real URLs returned by search results.',
        ].join('\n'),
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 9000)),
    ]);

    const rawText = extractTextFromInteraction(interaction);
    const parsed = extractJsonBlock<{
      deals?: Array<{
        title?: string;
        brand?: string | null;
        currentPrice?: number | string | null;
        originalListPrice?: number | string | null;
        currencyCode?: string;
        shopName?: string;
        productUrl?: string;
        availability?: string | null;
        rating?: number | null;
        reviewCount?: number | null;
        specs?: ProductSpecs;
        whyThisPrice?: string | null;
      }>;
    }>(rawText);

    if (!Array.isArray(parsed?.deals)) return [];

    const results: SmartDealCandidate[] = [];
    for (const d of parsed.deals) {
      const title = typeof d.title === 'string' ? d.title.trim().slice(0, 200) : '';
      const productUrl = typeof d.productUrl === 'string' ? d.productUrl.trim() : '';
      if (!title || !productUrl || !isValidSafeUrl(productUrl)) continue;

      const parseNum = (val: unknown): number | null => {
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
          return Math.round(val * 100) / 100;
        }
        if (typeof val === 'string') {
          const m = val.replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/);
          if (m) {
            const n = Number(m[0]);
            return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
          }
        }
        return null;
      };

      const currentPrice = parseNum(d.currentPrice);
      const originalListPrice = parseNum(d.originalListPrice);
      const currCode =
        typeof d.currencyCode === 'string' && /^[A-Z]{3}$/i.test(d.currencyCode.trim())
          ? d.currencyCode.trim().toUpperCase()
          : config.currencyCode;

      const shopName =
        typeof d.shopName === 'string' && d.shopName.trim()
          ? d.shopName.trim().slice(0, 100)
          : (() => {
              try {
                return new URL(productUrl).hostname.replace(/^www\./, '');
              } catch {
                return 'Retailer';
              }
            })();

      const rating =
        typeof d.rating === 'number' && Number.isFinite(d.rating) && d.rating > 0 && d.rating <= 5
          ? Math.round(d.rating * 10) / 10
          : null;
      const reviewCount =
        typeof d.reviewCount === 'number' && Number.isFinite(d.reviewCount) && d.reviewCount > 0
          ? Math.round(d.reviewCount)
          : null;

      let hash = 0;
      const seed = `gd:${title.toLowerCase()}:${productUrl}`;
      for (let i = 0; i < seed.length; i += 1) {
        hash = (hash * 31 + seed.charCodeAt(i)) | 0;
      }

      results.push({
        id: `gd_${Math.abs(hash).toString(36)}`,
        title,
        brand: typeof d.brand === 'string' && d.brand.trim() ? d.brand.trim().slice(0, 60) : inferBrandFromText(title),
        category: intent.detectedCategory,
        currentPrice,
        originalListPrice: originalListPrice && currentPrice && originalListPrice > currentPrice ? originalListPrice : null,
        priceDisplay:
          currentPrice !== null ? fmtPrice(currentPrice, currCode) : 'See price on site',
        currencyCode: currCode,
        shopName,
        productUrl,
        imageUrl: '',
        qualityLevel: intent.qualityHint,
        rating,
        reviewCount,
        availability: typeof d.availability === 'string' && d.availability.trim() ? d.availability.trim().slice(0, 48) : null,
        deliveryNote: null,
        verificationStatus: 'estimated',
        lastVerifiedAt: checkedAt,
        sourceKind: 'grounded_web',
        specs: d.specs && typeof d.specs === 'object' ? d.specs : undefined,
        whyThisPrice: typeof d.whyThisPrice === 'string' ? d.whyThisPrice.trim().slice(0, 240) : null,
      });
    }

    return results.slice(0, maxResults);
  } catch (err) {
    const status = (err as { status?: number; statusCode?: number })?.status ?? (err as { statusCode?: number })?.statusCode;
    const msg = err instanceof Error ? err.message : '';
    if (status === 429) {
      geminiCooldownUntilMs = Date.now() + 5 * 60 * 1000;
    } else if (msg === 'timeout') {
      geminiCooldownUntilMs = Date.now() + 60 * 1000;
    }
    return [];
  }
}

export function attachWebImagesToDeals(
  groundedDeals: RankedSmartDeal[],
  webItems: Array<{ title: string; imageUrl: string; fallbackImageUrl?: string; productUrl: string }>
): RankedSmartDeal[] {
  if (webItems.length === 0) return groundedDeals;
  return groundedDeals.map((deal) => {
    if (deal.imageUrl) return deal;
    const tokens = deal.title
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3);

    let bestImg = '';
    let bestFallback: string | undefined;
    let bestOverlap = 0;

    for (const w of webItems) {
      if (!w.imageUrl) continue;
      if (w.productUrl && deal.productUrl && w.productUrl.split('?')[0] === deal.productUrl.split('?')[0]) {
        bestImg = w.imageUrl;
        bestFallback = w.fallbackImageUrl;
        break;
      }
      const wTitle = w.title.toLowerCase();
      let overlap = 0;
      for (const t of tokens) {
        if (wTitle.includes(t)) overlap += 1;
      }
      const ratio = tokens.length > 0 ? overlap / Math.min(tokens.length, 5) : 0;
      if (overlap >= 2 && ratio >= 0.45 && overlap > bestOverlap) {
        bestOverlap = overlap;
        bestImg = w.imageUrl;
        bestFallback = w.fallbackImageUrl;
      }
    }

    if (!bestImg) return deal;
    return {
      ...deal,
      imageUrl: bestImg,
      fallbackImageUrl: bestFallback,
    };
  });
}
