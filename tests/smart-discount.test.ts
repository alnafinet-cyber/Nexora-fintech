import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCountryShoppingConfig,
  isRetailerAllowedForCountry,
  isTrustedCountryRetailer,
} from '../src/data/countryRetailers.ts';
import {
  evaluateDiscountHonesty,
  extractProductSpecs,
  inferBrandFromText,
  isNonProductPage,
  parseSearchIntentDeterministic,
  rankAndFilterSmartDeals,
  type SmartDealCandidate,
} from '../server/services/smartDiscountEngine.ts';

test('typo correction resolves "Dll lapto" to Dell laptop', () => {
  const intent = parseSearchIntentDeterministic('Dll lapto');
  assert.equal(intent.wasCorrected, true);
  assert.match(intent.correctedQuery.toLowerCase(), /dell/);
  assert.match(intent.correctedQuery.toLowerCase(), /laptop/);
  assert.ok(intent.detectedBrands.includes('Dell'));
  assert.equal(intent.detectedCategory, 'laptop');
});

test('typo correction handles common shopping misspellings', () => {
  const phone = parseSearchIntentDeterministic('iphon 15');
  assert.match(phone.correctedQuery.toLowerCase(), /iphone 15/);
  assert.equal(phone.detectedCategory, 'smartphone');

  const audio = parseSearchIntentDeterministic('wireles headphons for travel');
  assert.match(audio.correctedQuery.toLowerCase(), /wireless headphones/);
  assert.equal(audio.detectedCategory, 'headphones');
});

test('UK user sees UK retailers only and excludes foreign-only stores', () => {
  const uk = getCountryShoppingConfig('GB');
  const names = uk.retailers.map((r) => r.name);
  assert.ok(names.includes('Amazon UK'));
  assert.ok(names.includes('Argos'));
  assert.ok(names.includes('Currys'));
  assert.ok(names.includes('eBay UK'));

  assert.equal(isRetailerAllowedForCountry('https://www.amazon.co.uk/dp/B01234', 'GB'), true);
  assert.equal(isRetailerAllowedForCountry('https://www.argos.co.uk/product/123', 'GB'), true);
  assert.equal(isTrustedCountryRetailer('https://www.currys.co.uk/products/test', 'GB'), true);

  assert.equal(isRetailerAllowedForCountry('https://www.daraz.com.bd/products/abc', 'GB'), false);
  assert.equal(isRetailerAllowedForCountry('https://www.flipkart.com/item/p/123', 'GB'), false);
  assert.equal(isRetailerAllowedForCountry('https://www.walmart.com/ip/123', 'GB'), false);
  assert.equal(isRetailerAllowedForCountry('https://www.bestbuy.com/site/123', 'GB'), false);
});

test('Bangladesh user sees Bangladesh retailers only and excludes UK/US stores', () => {
  const bd = getCountryShoppingConfig('BD');
  const names = bd.retailers.map((r) => r.name);
  assert.ok(names.includes('Daraz Bangladesh'));
  assert.ok(names.includes('Pickaboo'));
  assert.ok(names.includes('Rokomari'));

  assert.equal(isRetailerAllowedForCountry('https://www.daraz.com.bd/products/laptop', 'BD'), true);
  assert.equal(isRetailerAllowedForCountry('https://www.pickaboo.com/product/phone', 'BD'), true);
  assert.equal(isRetailerAllowedForCountry('https://www.startech.com.bd/dell-laptop', 'BD'), true);

  assert.equal(isRetailerAllowedForCountry('https://www.argos.co.uk/product/123', 'BD'), false);
  assert.equal(isRetailerAllowedForCountry('https://www.currys.co.uk/products/abc', 'BD'), false);
  assert.equal(isRetailerAllowedForCountry('https://www.bestbuy.com/site/laptop', 'BD'), false);
});

test('gaming laptop search rejects accessories and unrelated products', () => {
  const intent = parseSearchIntentDeterministic('Gaming laptop');
  const now = new Date().toISOString();
  const candidates: SmartDealCandidate[] = [
    {
      id: 'lap_1',
      title: 'ASUS TUF Gaming Laptop 15.6 inch RTX 4060',
      currentPrice: 899,
      originalListPrice: 1199,
      priceDisplay: '£899',
      currencyCode: 'GBP',
      shopName: 'Currys',
      productUrl: 'https://www.currys.co.uk/products/asus-tuf-gaming-laptop-1',
      imageUrl: '',
      qualityLevel: 'High Quality',
      rating: 4.6,
      reviewCount: 120,
      verificationStatus: 'estimated',
      lastVerifiedAt: now,
      sourceKind: 'grounded_web',
    },
    {
      id: 'acc_1',
      title: 'Neoprene Laptop Sleeve Case Bag for 15.6 inch',
      currentPrice: 19,
      originalListPrice: 29,
      priceDisplay: '£19',
      currencyCode: 'GBP',
      shopName: 'Amazon UK',
      productUrl: 'https://www.amazon.co.uk/dp/B0SLEEVE',
      imageUrl: '',
      qualityLevel: 'Standard',
      rating: 4.4,
      reviewCount: 80,
      verificationStatus: 'estimated',
      lastVerifiedAt: now,
      sourceKind: 'grounded_web',
    },
    {
      id: 'other_1',
      title: 'Sony Wireless Bluetooth Headphones WH-1000XM5',
      currentPrice: 249,
      originalListPrice: 329,
      priceDisplay: '£249',
      currencyCode: 'GBP',
      shopName: 'Amazon UK',
      productUrl: 'https://www.amazon.co.uk/dp/B0SONY',
      imageUrl: '',
      qualityLevel: 'Premium',
      rating: 4.8,
      reviewCount: 900,
      verificationStatus: 'estimated',
      lastVerifiedAt: now,
      sourceKind: 'grounded_web',
    },
    {
      id: 'foreign_1',
      title: 'MSI Gaming Laptop RTX 4050',
      currentPrice: 799,
      originalListPrice: 999,
      priceDisplay: '£799',
      currencyCode: 'GBP',
      shopName: 'Best Buy',
      productUrl: 'https://www.bestbuy.com/site/msi-gaming-laptop',
      imageUrl: '',
      qualityLevel: 'High Quality',
      rating: 4.5,
      reviewCount: 40,
      verificationStatus: 'estimated',
      lastVerifiedAt: now,
      sourceKind: 'grounded_web',
    },
  ];

  const ranked = rankAndFilterSmartDeals({
    candidates,
    intent,
    countryCode: 'GB',
    sortBy: 'best_deal',
  });

  assert.equal(ranked.items.length, 1);
  assert.equal(ranked.items[0].id, 'lap_1');
  assert.equal(ranked.items[0].verificationStatus, 'verified');
  assert.equal(ranked.items[0].discountPercent, 25);
  assert.equal(ranked.rejectedForeignCount, 1);
  assert.equal(ranked.rejectedIrrelevantCount, 2);
});

test('discount honesty flags inflated fake discounts and keeps unverified listings honest', () => {
  const inflated = evaluateDiscountHonesty({
    currentPrice: 29,
    originalListPrice: 599,
    sourceKind: 'structured',
    trustedRetailer: true,
    hasUrl: true,
  });
  assert.ok(inflated.flags.includes('possible_inflated_price'));
  assert.notEqual(inflated.verificationStatus, 'verified');

  const noDiscount = evaluateDiscountHonesty({
    currentPrice: 150,
    originalListPrice: 120,
    sourceKind: 'structured',
    trustedRetailer: true,
    hasUrl: true,
  });
  assert.equal(noDiscount.discountPercent, 0);
  assert.equal(noDiscount.savingsAmount, 0);

  const webOnly = evaluateDiscountHonesty({
    currentPrice: null,
    originalListPrice: null,
    sourceKind: 'web_catalog',
    trustedRetailer: false,
    hasUrl: true,
  });
  assert.equal(webOnly.verificationStatus, 'unverified');
});

test('optional budget filter allows empty, small, and very large budgets', () => {
  const now = new Date().toISOString();
  const base: SmartDealCandidate[] = [
    {
      id: 'd1',
      title: 'Dell Inspiron 15 Laptop',
      currentPrice: 550,
      originalListPrice: 699,
      priceDisplay: '£550',
      currencyCode: 'GBP',
      shopName: 'Argos',
      productUrl: 'https://www.argos.co.uk/product/dell-1',
      imageUrl: '',
      qualityLevel: 'High Quality',
      rating: 4.5,
      reviewCount: 45,
      verificationStatus: 'estimated',
      lastVerifiedAt: now,
      sourceKind: 'grounded_web',
    },
    {
      id: 'd2',
      title: 'Dell XPS 15 OLED Laptop',
      currentPrice: 2200,
      originalListPrice: 2499,
      priceDisplay: '£2,200',
      currencyCode: 'GBP',
      shopName: 'Currys',
      productUrl: 'https://www.currys.co.uk/products/dell-xps-15',
      imageUrl: '',
      qualityLevel: 'Premium',
      rating: 4.8,
      reviewCount: 92,
      verificationStatus: 'estimated',
      lastVerifiedAt: now,
      sourceKind: 'grounded_web',
    },
  ];

  const noBudget = rankAndFilterSmartDeals({
    candidates: base,
    intent: parseSearchIntentDeterministic('Dell laptop', null),
    countryCode: 'GB',
  });
  assert.equal(noBudget.items.length, 2);

  const capped = rankAndFilterSmartDeals({
    candidates: base,
    intent: parseSearchIntentDeterministic('Dell laptop', 1000),
    countryCode: 'GB',
  });
  assert.equal(capped.items.length, 1);
  assert.equal(capped.items[0].id, 'd1');

  const highBudget = rankAndFilterSmartDeals({
    candidates: base,
    intent: parseSearchIntentDeterministic('Dell laptop', 500000),
    countryCode: 'GB',
  });
  assert.equal(highBudget.items.length, 2);
});

test('duplicate listings are deduplicated cleanly', () => {
  const now = new Date().toISOString();
  const dup: SmartDealCandidate = {
    id: 'a1',
    title: 'Dell Inspiron 15 Laptop Core i7',
    currentPrice: 649,
    originalListPrice: 799,
    priceDisplay: '£649',
    currencyCode: 'GBP',
    shopName: 'Amazon UK',
    productUrl: 'https://www.amazon.co.uk/dp/B0DELL15',
    imageUrl: '',
    qualityLevel: 'High Quality',
    rating: 4.5,
    reviewCount: 30,
    verificationStatus: 'estimated',
    lastVerifiedAt: now,
    sourceKind: 'grounded_web',
  };
  const ranked = rankAndFilterSmartDeals({
    candidates: [dup, { ...dup, id: 'a2' }],
    intent: parseSearchIntentDeterministic('Dell laptop'),
    countryCode: 'GB',
  });
  assert.equal(ranked.items.length, 1);
  assert.equal(ranked.removedDuplicatesCount, 1);
});

test('brand inference uses strict word boundaries so "models" never matches Dell', () => {
  assert.equal(
    inferBrandFromText('Buy a New Apple iPhone | Latest iPhone Models | 2degrees'),
    'Apple'
  );
  assert.equal(
    inferBrandFromText('Latest Smartphone Models Comparison 2026'),
    null
  );
  assert.equal(
    inferBrandFromText('Dell Inspiron 15 Laptop Core i5'),
    'Dell'
  );
});

test('isNonProductPage rejects newsrooms, articles, Q&A forums, and collection pages', () => {
  assert.equal(
    isNonProductPage(
      'Apple introduces iPhone 16',
      'https://www.apple.com/newsroom/2024/09/apple-introduces-iphone-16/'
    ),
    true
  );
  assert.equal(
    isNonProductPage(
      'Best Phones Under 20000',
      'https://www.news18.com/tech/best-phones-under-20000-12345.html'
    ),
    true
  );
  assert.equal(
    isNonProductPage(
      'Questions & Answers: Samsung Galaxy A15',
      'https://www.bestbuy.com/site/questions/samsung-galaxy-a15/12345'
    ),
    true
  );
  assert.equal(
    isNonProductPage(
      'iPhones Collection',
      'https://xtrasure.store/collections/iphone'
    ),
    true
  );
  assert.equal(
    isNonProductPage(
      'Samsung Galaxy A07 (6/128GB)',
      'https://www.startech.com.bd/samsung-galaxy-a07'
    ),
    false
  );
  assert.equal(
    isNonProductPage(
      'Mobile Buying Guide | Smartphones & Devices | Samsung US',
      'https://www.samsung.com/us/smartphones/buying-guide/'
    ),
    true
  );
  assert.equal(
    isNonProductPage(
      'Products | Mobile Phones | au',
      'https://www.au.com/english/mobile/product/'
    ),
    true
  );
  assert.equal(
    isNonProductPage(
      'Samsung Galaxy M15 Price History',
      'https://pricehistory.app/p/samsung-galaxy-m15'
    ),
    true
  );
});

test('mobile phone budget search strictly returns phones with specs, whyThisPrice, and budgetDelta', () => {
  const now = new Date().toISOString();
  const intent = parseSearchIntentDeterministic('mobile phone', 25000);
  const specBullets = [
    'Display: 6.7" HD+ PLS LCD',
    'Processor: Mediatek Helio G99 (6 nm)',
    'Camera: Dual 50+2 MP on Rear, 8MP Selfie',
    'Battery: 5000mAh with 25W fast charging',
  ];
  const candidates: SmartDealCandidate[] = [
    {
      id: 'phone_ok',
      title: 'Samsung Galaxy A07 (6/128GB)',
      brand: 'Samsung',
      category: 'smartphone',
      currentPrice: 19850,
      originalListPrice: 21499,
      priceDisplay: '৳19,850',
      currencyCode: 'BDT',
      shopName: 'Star Tech',
      productUrl: 'https://www.startech.com.bd/samsung-galaxy-a07',
      imageUrl: 'https://www.startech.com.bd/image/cache/catalog/mobile/samsung/a07.webp',
      qualityLevel: 'Standard',
      rating: null,
      reviewCount: null,
      availability: 'In Stock',
      verificationStatus: 'verified',
      lastVerifiedAt: now,
      sourceKind: 'structured',
      specBullets,
      specs: extractProductSpecs('Samsung Galaxy A07 (6/128GB)', specBullets),
    },
    {
      id: 'phone_over',
      title: 'Samsung Galaxy A55 5G (8/256GB)',
      brand: 'Samsung',
      category: 'smartphone',
      currentPrice: 44999,
      originalListPrice: 49999,
      priceDisplay: '৳44,999',
      currencyCode: 'BDT',
      shopName: 'Star Tech',
      productUrl: 'https://www.startech.com.bd/samsung-galaxy-a55',
      imageUrl: '',
      qualityLevel: 'Premium',
      rating: null,
      reviewCount: null,
      availability: 'In Stock',
      verificationStatus: 'verified',
      lastVerifiedAt: now,
      sourceKind: 'structured',
    },
    {
      id: 'buds_bad',
      title: 'Samsung Galaxy Buds 3 Pro Wireless Earbuds',
      brand: 'Samsung',
      category: 'smartphone',
      currentPrice: 18500,
      originalListPrice: 22000,
      priceDisplay: '৳18,500',
      currencyCode: 'BDT',
      shopName: 'Star Tech',
      productUrl: 'https://www.startech.com.bd/samsung-galaxy-buds-3-pro',
      imageUrl: '',
      qualityLevel: 'High Quality',
      rating: null,
      reviewCount: null,
      verificationStatus: 'verified',
      lastVerifiedAt: now,
      sourceKind: 'structured',
    },
    {
      id: 'tab_bad',
      title: 'Samsung Galaxy Tab A11+ 11-inch Tablet',
      brand: 'Samsung',
      category: 'smartphone',
      currentPrice: 21000,
      originalListPrice: null,
      priceDisplay: '৳21,000',
      currencyCode: 'BDT',
      shopName: 'Star Tech',
      productUrl: 'https://www.startech.com.bd/samsung-galaxy-tab-a11',
      imageUrl: '',
      qualityLevel: 'Standard',
      rating: null,
      reviewCount: null,
      verificationStatus: 'verified',
      lastVerifiedAt: now,
      sourceKind: 'structured',
    },
    {
      id: 'rig_bad',
      title: 'Ulanzi Smartphone Video Rig with Ring Light',
      brand: null,
      category: 'smartphone',
      currentPrice: 3500,
      originalListPrice: null,
      priceDisplay: '৳3,500',
      currencyCode: 'BDT',
      shopName: 'Star Tech',
      productUrl: 'https://www.startech.com.bd/ulanzi-smartphone-rig',
      imageUrl: '',
      qualityLevel: 'Standard',
      rating: null,
      reviewCount: null,
      verificationStatus: 'verified',
      lastVerifiedAt: now,
      sourceKind: 'structured',
    },
  ];

  const ranked = rankAndFilterSmartDeals({
    candidates,
    intent,
    countryCode: 'BD',
    sortBy: 'best_deal',
    strictCountry: true,
  });

  assert.equal(ranked.items.length, 1);
  assert.equal(ranked.items[0].id, 'phone_ok');
  assert.equal(ranked.items[0].brand, 'Samsung');
  assert.equal(ranked.items[0].withinBudget, true);
  assert.equal(ranked.items[0].budgetDelta, 5150);
  assert.equal(ranked.rejectedOverBudgetCount, 1);
  assert.equal(ranked.rejectedIrrelevantCount, 3);
  assert.ok(ranked.items[0].specs.display?.includes('6.7"'));
  assert.ok(ranked.items[0].specs.processor?.includes('Helio G99'));
  assert.ok(ranked.items[0].specs.camera?.includes('50+2 MP'));
  assert.ok(ranked.items[0].whyThisPrice.length > 15);
});
