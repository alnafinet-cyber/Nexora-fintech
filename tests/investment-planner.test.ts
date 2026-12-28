import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInvestmentPlan,
  calculateRecommendedPercentages,
  computeAllocationAmounts,
  getCountryInvestmentGuide,
  normalizePercentages,
  PRESET_BUDGET_USD_STYLE,
  rebalancePercentages,
} from '../src/lib/investmentPlanner.ts';
import { isSafeExternalHttpUrl } from '../server/agent-validation.ts';

const fmt = (amt: number, cur: string) => `${cur} ${amt.toFixed(2)}`;

test('every preset budget ($1 to $100,000+) reconciles amounts strictly to budget and 100%', () => {
  for (const budget of PRESET_BUDGET_USD_STYLE) {
    const plan = buildInvestmentPlan(
      {
        budget,
        countryCode: 'US',
        currencyCode: 'USD',
        riskComfort: 'balanced',
        goal: 'long-term-wealth',
        horizon: 'long',
        hasEmergencyFund: true,
        hasHighInterestDebt: false,
      },
      'United States',
      fmt
    );

    const pctSum = plan.percentages.safe + plan.percentages.balanced + plan.percentages.growth;
    assert.equal(pctSum, 100, `Expected 100% for budget=${budget}, got ${pctSum}`);

    const amtSum =
      Math.round((plan.amounts.safe + plan.amounts.balanced + plan.amounts.growth) * 100) / 100;
    assert.equal(amtSum, budget, `Expected ${budget} total for budget=${budget}, got ${amtSum}`);
    assert.equal(plan.categories.length, 3);
  }
});

test('local zero-decimal currencies (JPY, KRW) reconcile cleanly to integer total', () => {
  const amounts = computeAllocationAmounts(10000, { safe: 33, balanced: 33, growth: 34 }, 0);
  assert.equal(amounts.safe + amounts.balanced + amounts.growth, 10000);
  assert.equal(Number.isInteger(amounts.safe), true);
  assert.equal(Number.isInteger(amounts.balanced), true);
  assert.equal(Number.isInteger(amounts.growth), true);
});

test('normalizePercentages always sums strictly to 100 for arbitrary weights', () => {
  const cases = [
    { safe: 1, balanced: 1, growth: 1 },
    { safe: 0, balanced: 0, growth: 0 },
    { safe: 70, balanced: 20, growth: 25 },
    { safe: 15, balanced: 10, growth: 5 },
  ];
  for (const c of cases) {
    const n = normalizePercentages(c);
    assert.equal(n.safe + n.balanced + n.growth, 100);
    assert.ok(n.safe >= 0 && n.balanced >= 0 && n.growth >= 0);
  }
});

test('rebalancePercentages preserves 100% sum across slider drags', () => {
  const initial = { safe: 45, balanced: 35, growth: 20 };
  const afterSafe = rebalancePercentages(initial, 'safe', 70);
  assert.equal(afterSafe.safe, 70);
  assert.equal(afterSafe.safe + afterSafe.balanced + afterSafe.growth, 100);

  const afterGrowth = rebalancePercentages(afterSafe, 'growth', 100);
  assert.deepEqual(afterGrowth, { safe: 0, balanced: 0, growth: 100 });

  const afterZero = rebalancePercentages(afterGrowth, 'growth', 0);
  assert.equal(afterZero.safe + afterZero.balanced + afterZero.growth, 100);
});

test('emergency fund and high-interest debt trigger honest readiness alerts and tilt safer', () => {
  const healthy = calculateRecommendedPercentages({
    riskComfort: 'balanced',
    goal: 'long-term-wealth',
    horizon: 'very-long',
    hasEmergencyFund: true,
    hasHighInterestDebt: false,
  });
  const riskyDebt = calculateRecommendedPercentages({
    riskComfort: 'balanced',
    goal: 'long-term-wealth',
    horizon: 'very-long',
    hasEmergencyFund: false,
    hasHighInterestDebt: true,
  });
  assert.ok(
    riskyDebt.safe > healthy.safe,
    `Expected safer tilt without emergency fund & with high-interest debt (${riskyDebt.safe} vs ${healthy.safe})`
  );

  const plan = buildInvestmentPlan(
    {
      budget: 500,
      countryCode: 'BD',
      currencyCode: 'BDT',
      riskComfort: 'balanced',
      goal: 'long-term-wealth',
      horizon: 'long',
      hasEmergencyFund: false,
      hasHighInterestDebt: true,
    },
    'Bangladesh',
    fmt
  );
  assert.ok(plan.readinessAlerts.some((a) => /debt/i.test(a.title)));
  assert.ok(plan.readinessAlerts.some((a) => /emergency/i.test(a.title)));
});

test('Bangladesh guide exposes official BB, BSEC, DSE, and CSE regulators with safe URLs', () => {
  const guide = getCountryInvestmentGuide('BD', 'Bangladesh', 'BDT');
  const acronyms = guide.regulators.map((r) => r.acronym);
  assert.ok(acronyms.includes('BB'));
  assert.ok(acronyms.includes('BSEC'));
  assert.ok(acronyms.includes('DSE'));
  assert.ok(acronyms.includes('CSE'));
  for (const r of guide.regulators) {
    assert.equal(isSafeExternalHttpUrl(r.url), true, `Unsafe URL for ${r.acronym}: ${r.url}`);
  }
  for (const p of guide.products) {
    assert.equal(isSafeExternalHttpUrl(p.officialUrl), true);
  }
});

test('small USD budgets flag unaffordable categories as save_up_first instead of recommending directly', () => {
  const plan = buildInvestmentPlan(
    {
      budget: 5,
      countryCode: 'US',
      currencyCode: 'USD',
      riskComfort: 'balanced',
      goal: 'long-term-wealth',
      horizon: 'long',
    },
    'United States',
    fmt
  );
  const safeCat = plan.categories.find((c) => c.id === 'safe')!;
  assert.equal(safeCat.feasibility, 'save_up_first');
  assert.match(safeCat.feasibilityNote, /accumulat/i);
});

test('planner never emits misleading guaranteed-profit claims', () => {
  const plan = buildInvestmentPlan(
    {
      budget: 100,
      countryCode: 'BD',
      currencyCode: 'BDT',
      riskComfort: 'balanced',
      goal: 'long-term-wealth',
      horizon: 'long',
    },
    'Bangladesh',
    fmt
  );
  const textBlob = JSON.stringify(plan);
  assert.doesNotMatch(textBlob, /guaranteed profit|risk-free return|stable returns/i);
});
