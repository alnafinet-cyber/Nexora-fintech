import test from 'node:test';
import assert from 'node:assert/strict';
import { ESSENTIALS_CATALOG } from '../src/data/essentialsCatalog.ts';
import {
  computeShoppingListTotals,
  createSampleHouseholdList,
  getCurrencyDecimals,
  getEstimatedUnitPrice,
  getValueLabel,
  recommendEssentials,
} from '../src/lib/essentialsEngine.ts';

test('getCurrencyDecimals handles zero-decimal and two-decimal currencies', () => {
  assert.equal(getCurrencyDecimals('BDT'), 0);
  assert.equal(getCurrencyDecimals('INR'), 0);
  assert.equal(getCurrencyDecimals('JPY'), 0);
  assert.equal(getCurrencyDecimals('USD'), 2);
  assert.equal(getCurrencyDecimals('GBP'), 2);
  assert.equal(getCurrencyDecimals('EUR'), 2);
});

test('getEstimatedUnitPrice uses local overrides and FX fallback cleanly', () => {
  const miniket = ESSENTIALS_CATALOG.find((p) => p.id === 'rice-balanced-miniket');
  assert.ok(miniket, 'Expected Miniket rice product in catalog');

  // Local overrides
  assert.equal(getEstimatedUnitPrice(miniket, 'BDT'), 78);
  assert.equal(getEstimatedUnitPrice(miniket, 'GBP'), 1.65);

  // Fallback currency without direct override
  const cadPrice = getEstimatedUnitPrice(miniket, 'CAD');
  assert.ok(cadPrice > 0 && Number.isFinite(cadPrice));
  assert.equal(getEstimatedUnitPrice(miniket, 'USD'), miniket.usdUnitPrice);
});

test('createSampleHouseholdList matches Rice 5kg, Oil 2L, Eggs 12pcs, Milk 2L, Vegetables 3kg', () => {
  const list = createSampleHouseholdList('BDT');
  assert.equal(list.length, 5);

  const byId = new Map(list.map((item) => [item.productId, item]));
  assert.equal(byId.get('rice-balanced-miniket')?.quantity, 5);
  assert.equal(byId.get('oil-fortified-soybean')?.quantity, 2);
  assert.equal(byId.get('eggs-farm-brown')?.quantity, 12);
  assert.equal(byId.get('milk-pasteurized-liquid')?.quantity, 2);
  assert.equal(byId.get('veg-seasonal-mix')?.quantity, 3);

  const totals = computeShoppingListTotals(list, 1500);
  // 5*78 + 2*185 + 12*12 + 2*95 + 3*58 = 390 + 370 + 144 + 190 + 174 = 1268
  assert.equal(totals.estimatedTotal, 1268);
  assert.equal(totals.budgetStatus, 'under');
  assert.equal(totals.budgetDelta, 232);
  assert.equal(totals.remainingTotal, 1268);
  assert.equal(totals.checkedCount, 0);
});

test('computeShoppingListTotals updates checked, remaining, category breakdown, and budget status', () => {
  const items = [
    {
      id: 'a',
      name: 'Rice',
      category: 'rice_staples' as const,
      unitShort: 'kg',
      quantity: 5,
      unitPrice: 80,
      checked: true,
    },
    {
      id: 'b',
      name: 'Oil',
      category: 'cooking_oil' as const,
      unitShort: 'L',
      quantity: 2,
      unitPrice: 200,
      checked: false,
    },
  ];

  const nearTotals = computeShoppingListTotals(items, 900);
  assert.equal(nearTotals.estimatedTotal, 800);
  assert.equal(nearTotals.checkedTotal, 400);
  assert.equal(nearTotals.remainingTotal, 400);
  assert.equal(nearTotals.checkedCount, 1);
  assert.equal(nearTotals.budgetStatus, 'near');
  assert.equal(nearTotals.byCategory.length, 2);
  assert.equal(nearTotals.byCategory[0].sharePct, 50);

  const overTotals = computeShoppingListTotals(items, 700);
  assert.equal(overTotals.budgetStatus, 'over');
  assert.equal(overTotals.budgetDelta, -100);

  const noneTotals = computeShoppingListTotals(items, null);
  assert.equal(noneTotals.budgetStatus, 'none');
  assert.equal(noneTotals.budget, null);
});

test('recommendEssentials prioritizes quality & value over cheapest low-quality pick', () => {
  const result = recommendEssentials({
    currencyCode: 'BDT',
    budget: 1500,
    household: 'family',
    priority: 'value',
    category: 'rice_staples',
  });

  const miniketIdx = result.recommendations.findIndex(
    (r) => r.product.id === 'rice-balanced-miniket'
  );
  const coarseIdx = result.recommendations.findIndex(
    (r) => r.product.id === 'rice-budget-coarse'
  );

  assert.ok(miniketIdx >= 0 && coarseIdx >= 0);
  assert.ok(
    miniketIdx < coarseIdx,
    'Balanced high-value Miniket rice should rank above cheap low-quality coarse rice'
  );

  const coarseRec = result.recommendations[coarseIdx];
  assert.ok(coarseRec.qualityWarning, 'Low-quality budget option should include a quality warning');
  assert.ok(result.starterBundleTotal <= 1500);
});

test('getValueLabel classifies value and quality accurately', () => {
  assert.equal(getValueLabel(4.9, 4.6), 'Best Value');
  assert.equal(getValueLabel(4.6, 4.3), 'Strong Value');
  assert.equal(getValueLabel(4.0, 4.8), 'Premium Quality');
  assert.equal(getValueLabel(3.5, 3.1), 'Budget Basic');
  assert.equal(getValueLabel(4.3, 4.2), 'Balanced Pick');
});
