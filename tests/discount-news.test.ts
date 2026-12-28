import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISCOUNT_NEWS_LIMITS,
  VALID_NEWS_CATEGORIES,
  formatNewsPublishedDate,
  getSourceDomainLabel,
  inferNewsHasDiscount,
  isAuthorizedNewsAdmin,
  isPriceOrDiscountNewsItem,
  matchesCountryFilter,
  mergeDiscountNewsStreams,
  normalizeCountryCode,
  parseDiscountNewsJsonImport,
  sanitizeNewsSourceUrl,
  validateDiscountNewsDraft,
} from '../src/lib/discountNewsValidation.ts';

test('discount_news supports exactly the 3 required categories', () => {
  assert.deepEqual([...VALID_NEWS_CATEGORIES], ['ecommerce', 'market', 'grocery']);
});

test('sanitizeNewsSourceUrl allows only http and https URLs', () => {
  assert.equal(sanitizeNewsSourceUrl('https://www.reuters.com/markets/'), 'https://www.reuters.com/markets/');
  assert.equal(sanitizeNewsSourceUrl('http://example.com/news'), 'http://example.com/news');
  assert.equal(sanitizeNewsSourceUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeNewsSourceUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeNewsSourceUrl('not-a-url'), null);
  assert.equal(sanitizeNewsSourceUrl(''), null);
});

test('validateDiscountNewsDraft enforces required fields and Firestore bounds', () => {
  const valid = validateDiscountNewsDraft({
    title: '  Regional grocery chains lower cooking oil prices by 8%  ',
    summary: '  Retailers updated shelf pricing following lower wholesale import costs.  ',
    category: 'grocery',
    country: 'bd',
    impactTag: '  -8% Cooking Oil  ',
    sourceUrl: 'https://example.com/update/cooking-oil',
  });
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.normalized.country, 'BD');
    assert.equal(valid.normalized.title, 'Regional grocery chains lower cooking oil prices by 8%');
    assert.equal(valid.normalized.impactTag, '-8% Cooking Oil');
  }

  const badUrl = validateDiscountNewsDraft({
    title: 'Test headline',
    summary: 'Test summary',
    category: 'ecommerce',
    country: 'US',
    impactTag: '-15%',
    sourceUrl: 'javascript:void(0)',
  });
  assert.equal(badUrl.valid, false);

  const clamped = validateDiscountNewsDraft({
    title: 'x'.repeat(DISCOUNT_NEWS_LIMITS.titleMax + 50),
    summary: 'y'.repeat(DISCOUNT_NEWS_LIMITS.summaryMax + 50),
    category: 'market',
    country: 'global',
    impactTag: 'z'.repeat(DISCOUNT_NEWS_LIMITS.impactTagMax + 20),
    sourceUrl: 'https://example.com/article',
  });
  assert.equal(clamped.valid, true);
  if (clamped.valid) {
    assert.equal(clamped.normalized.title.length, DISCOUNT_NEWS_LIMITS.titleMax);
    assert.equal(clamped.normalized.summary.length, DISCOUNT_NEWS_LIMITS.summaryMax);
    assert.equal(clamped.normalized.impactTag.length, DISCOUNT_NEWS_LIMITS.impactTagMax);
    assert.equal(clamped.normalized.country, 'GLOBAL');
  }
});

test('normalizeCountryCode and matchesCountryFilter handle ALL and GLOBAL correctly', () => {
  assert.equal(normalizeCountryCode('us'), 'US');
  assert.equal(normalizeCountryCode('all'), 'GLOBAL');
  assert.equal(normalizeCountryCode(''), 'GLOBAL');
  assert.equal(matchesCountryFilter('BD', 'BD'), true);
  assert.equal(matchesCountryFilter('GLOBAL', 'BD'), true);
  assert.equal(matchesCountryFilter('US', 'BD'), false);
  assert.equal(matchesCountryFilter('US', 'ALL'), true);
});

test('isAuthorizedNewsAdmin requires verified Firebase admin email', () => {
  assert.equal(
    isAuthorizedNewsAdmin({ email: 'abha6535@gmail.com', emailVerified: true }, true),
    true
  );
  assert.equal(
    isAuthorizedNewsAdmin({ email: 'abha6535@gmail.com', emailVerified: false }, true),
    false
  );
  assert.equal(
    isAuthorizedNewsAdmin({ email: 'abha6535@gmail.com', emailVerified: true }, false),
    false
  );
  assert.equal(
    isAuthorizedNewsAdmin({ email: 'other@example.com', emailVerified: true }, true),
    false
  );
});

test('inferNewsHasDiscount distinguishes discount alerts from general market news', () => {
  assert.equal(inferNewsHasDiscount(true, 'General retail report', 'No promo', 'Market News'), true);
  assert.equal(inferNewsHasDiscount(false, '25% off sale announced', 'Big discount', 'Sale'), false);
  assert.equal(inferNewsHasDiscount(undefined, 'Retail chain launches 20% off weekend sale', 'Prices cut', '-20%'), true);
  assert.equal(inferNewsHasDiscount(undefined, 'Central bank notes steady food inflation', 'Wholesale grain unchanged', 'Market News'), false);
});

test('mergeDiscountNewsStreams merges both streams and deduplicates by URL and title', () => {
  const merged = mergeDiscountNewsStreams(
    [
      {
        id: 'fs_1',
        title: 'Holiday sale cuts laptop prices',
        summary: 'Major online retailers announced 18% off laptops.',
        category: 'ecommerce',
        country: 'US',
        impactTag: '-18% Laptops',
        sourceUrl: 'https://example.com/laptops',
        publishedAt: '2026-12-25T10:00:00Z',
      },
    ],
    [
      {
        id: 'live_dup',
        title: 'Holiday sale cuts laptop prices',
        summary: 'Duplicate live item.',
        category: 'ecommerce',
        country: 'US',
        impactTag: '-18% Laptops',
        sourceUrl: 'https://example.com/laptops',
        publishedAt: '2026-12-25T10:05:00Z',
      },
      {
        id: 'live_general',
        title: 'Supermarket supply report tracks winter produce pricing',
        summary: 'Wholesale logistics update with steady staple costs.',
        category: 'grocery',
        country: 'US',
        impactTag: 'Market News',
        hasDiscount: false,
        sourceUrl: 'https://example.com/produce-report',
        publishedAt: '2026-12-25T11:00:00Z',
      },
    ]
  );

  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'live_general');
  assert.equal(merged[0].hasDiscount, false);
  assert.equal(merged[0].source, 'live_web');
  assert.equal(merged[1].id, 'fs_1');
  assert.equal(merged[1].hasDiscount, true);
  assert.equal(merged[1].source, 'firestore');
});

test('getSourceDomainLabel and formatNewsPublishedDate return clean text', () => {
  assert.equal(getSourceDomainLabel('https://www.bbc.com/news/business'), 'bbc.com');
  assert.equal(getSourceDomainLabel('javascript:alert(1)'), 'Source');
  assert.equal(formatNewsPublishedDate(new Date().toISOString()), 'Just now');
  assert.equal(formatNewsPublishedDate('invalid-date'), 'Recent');
});

test('normalizeCountryCode maps full country names and parseDiscountNewsJsonImport validates batch', () => {
  assert.equal(normalizeCountryCode('Bangladesh'), 'BD');
  assert.equal(normalizeCountryCode('United Kingdom'), 'GB');
  assert.equal(normalizeCountryCode('United States'), 'US');
  assert.equal(matchesCountryFilter('Bangladesh', 'BD'), true);

  const sampleJson = JSON.stringify([
    {
      id: 'ecom-dec-2026-001',
      title: 'Year-End Electronics Sale Launches Across Major Online Platforms',
      summary: 'Leading e-commerce marketplaces in Bangladesh have announced discounts of up to 25%.',
      category: 'ecommerce',
      country: 'Bangladesh',
      impactTag: 'Up to 25% Off',
      sourceName: 'Tech & Market News',
      sourceUrl: 'https://example.com/news/year-end-electronics-sale-2026',
      publishedAt: '2026-12-25T10:30:00Z',
    },
    {
      id: 'market-dec-2026-002',
      title: 'Major Supermarket Chains Introduce Winter Bundle Discounts',
      summary: 'Several retail chains are offering 10% to 15% flat discounts on packaged staples.',
      category: 'market',
      country: 'Bangladesh',
      impactTag: '10%–15% Flat Off',
      sourceName: 'Retail Update BD',
      sourceUrl: 'https://example.com/news/supermarket-winter-discounts-2026',
      publishedAt: '2026-12-24T14:15:00Z',
    },
    {
      id: 'grocery-dec-2026-003',
      title: 'Winter Vegetable Prices Drop by Around 12% in Local Markets',
      summary: 'Increased seasonal supply has lowered retail prices across kitchen markets.',
      category: 'grocery',
      country: 'Bangladesh',
      impactTag: 'Price Drop: -12%',
      sourceName: 'Daily Market Bulletin',
      sourceUrl: 'https://example.com/news/winter-vegetable-prices-drop-2026',
      publishedAt: '2026-12-25T07:00:00Z',
    },
  ]);

  const parsed = parseDiscountNewsJsonImport(sampleJson);
  assert.equal(parsed.valid, true);
  if (parsed.valid) {
    assert.equal(parsed.items.length, 3);
    assert.equal(parsed.items[0].id, 'ecom-dec-2026-001');
    assert.equal(parsed.items[0].country, 'BD');
    assert.equal(parsed.items[0].sourceName, 'Tech & Market News');
    assert.equal(parsed.items[2].category, 'grocery');
  }

  assert.equal(parseDiscountNewsJsonImport('{bad json').valid, false);
});

test('isPriceOrDiscountNewsItem keeps only discount prices and real market price updates', () => {
  // Real discount news -> KEEP
  assert.equal(
    isPriceOrDiscountNewsItem({
      title: 'Year-End Electronics Sale Launches With Up to 25% Off',
      summary: 'Online marketplaces announced discounts on laptops and phones.',
      impactTag: 'Up to 25% Off',
    }),
    true
  );
  // Real market price news -> KEEP
  assert.equal(
    isPriceOrDiscountNewsItem({
      title: 'Winter Vegetable Prices Rise to Tk 80 per kg in Local Markets',
      summary: 'Retail kitchen-market rates increased across Dhaka this week.',
      impactTag: 'Tk 80/kg',
    }),
    true
  );
  assert.equal(
    isPriceOrDiscountNewsItem({
      title: 'Egg and rice prices steady in retail grocery markets',
      summary: 'Weekly commodity update tracks consumer food prices.',
      impactTag: 'Market Price',
    }),
    true
  );

  // Off-topic general news -> REJECT
  assert.equal(
    isPriceOrDiscountNewsItem({
      title: 'Daraz summit spotlights growth, innovation',
      summary: 'Industry leaders gathered for an annual forum.',
      impactTag: 'E-Commerce News',
    }),
    false
  );
  assert.equal(
    isPriceOrDiscountNewsItem({
      title: 'Bangladesh Bank finds server flaws at 13 banks after attacks',
      summary: 'Security audit flags cybersecurity risks.',
      impactTag: 'Market News',
    }),
    false
  );
  assert.equal(
    isPriceOrDiscountNewsItem({
      title: 'A 5-year farm bill to expand ethanol in gasoline',
      summary: 'Congress debates agricultural legislation.',
      impactTag: 'Price Update',
    }),
    false
  );
  assert.equal(
    isPriceOrDiscountNewsItem({
      title: 'TESO Life opening weekend draws a crowd at Alderwood Mall',
      summary: 'Shoppers lined up for the grand opening event.',
      impactTag: 'Market News',
    }),
    false
  );
});
