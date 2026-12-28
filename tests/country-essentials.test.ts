import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGroceryCategory,
  extractObservedPrice,
  getCountryEssentialsCatalog,
  researchProductForCountry,
} from '../server/services/countryEssentialsService.ts';

test('extractObservedPrice captures BDT, INR, USD, and GBP unit price strings accurately', () => {
  const bd = extractObservedPrice('Miniket rice selling at Tk 78/kg in Dhaka markets');
  assert.equal(bd.text, 'Tk 78/kg');
  assert.equal(bd.numeric, 78);

  const us = extractObservedPrice('Eggs average $3.49/dozen across US supermarkets');
  assert.equal(us.text, '$3.49/dozen');
  assert.equal(us.numeric, 3.49);

  const gb = extractObservedPrice('Semi-skimmed milk priced at £1.28');
  assert.equal(gb.text, '£1.28');
  assert.equal(gb.numeric, 1.28);

  const none = extractObservedPrice('No price mentioned in this update');
  assert.equal(none.text, undefined);
  assert.equal(none.numeric, undefined);

  const delta = extractObservedPrice('Soybean oil raised by Tk 5 per litre, now Tk 185 per litre');
  assert.equal(delta.text, 'Tk 185 per litre');
  assert.equal(delta.numeric, 185);
});

test('classifyGroceryCategory categorizes staples accurately', () => {
  assert.equal(classifyGroceryCategory('Miniket rice retail price eases'), 'rice_staples');
  assert.equal(classifyGroceryCategory('Fortified soybean oil price cut'), 'cooking_oil');
  assert.equal(classifyGroceryCategory('Winter potato and onion prices drop'), 'vegetables');
  assert.equal(classifyGroceryCategory('Farm brown eggs and liquid milk'), 'dairy_eggs');
  assert.equal(classifyGroceryCategory('Daily bath soap and toothpaste pack'), 'personal_care');
  assert.equal(classifyGroceryCategory('Concentrated laundry detergent refill'), 'household');
  assert.equal(classifyGroceryCategory('Retail weekend update'), 'general');
});

test('getCountryEssentialsCatalog adapts product names, availability, stores, and currency per country', async () => {
  const bd = await getCountryEssentialsCatalog({ countryCode: 'BD', currencyCode: 'BDT' });
  const us = await getCountryEssentialsCatalog({ countryCode: 'US', currencyCode: 'USD' });

  assert.equal(bd.countryCode, 'BD');
  assert.equal(bd.currencyCode, 'BDT');
  assert.ok(bd.localStores.includes('Chaldal'));
  assert.ok(bd.products.some((p) => p.name.includes('Miniket')));
  assert.ok(bd.products.every((p) => p.availabilityLabel.includes('Bangladesh')));

  assert.equal(us.countryCode, 'US');
  assert.equal(us.currencyCode, 'USD');
  assert.ok(us.localStores.includes('Walmart'));
  assert.ok(us.products.some((p) => p.name.includes('Canola')));
  assert.ok(!us.products.some((p) => p.id === 'oil-loose-blend'));
  assert.ok(us.products.every((p) => p.availabilityLabel.includes('United States')));
});

test('researchProductForCountry rejects too-short query and returns country-scoped data', async () => {
  await assert.rejects(
    () => researchProductForCountry({ query: 'a', countryCode: 'BD', currencyCode: 'BDT' }),
    /at least 2/i
  );

  const res = await researchProductForCountry({
    query: 'Miniket rice',
    countryCode: 'BD',
    currencyCode: 'BDT',
  });
  assert.equal(res.countryCode, 'BD');
  assert.equal(res.currencyCode, 'BDT');
  assert.equal(res.availableInCountry, true);
  assert.ok(res.commonLocalStores.length > 0);
  assert.ok(res.qualitySummary.length > 10);
});
