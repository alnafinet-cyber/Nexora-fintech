import test from 'node:test';
import assert from 'node:assert/strict';
import { computeQuickCompoundCardAsync, parseCompoundPrompt } from '../src/lib/quickCalc.ts';

test('parses exact user compound prompt example accurately', async () => {
  const prompt = 'Calculate the return on 5 years at 7% nominal (12x/yr) for $10,000';
  const parsed = parseCompoundPrompt(prompt, 'USD');
  assert.ok(parsed);
  assert.equal(parsed.years, 5);
  assert.equal(parsed.annualRatePct, 7);
  assert.equal(parsed.compoundsPerYear, 12);
  assert.equal(parsed.initialPrincipal, 10000);
  assert.equal(parsed.currencyCode, 'USD');

  const asyncRes = await computeQuickCompoundCardAsync(prompt, 'USD');
  assert.ok(asyncRes);
  assert.equal(asyncRes.card.kind, 'finance');
  assert.ok(asyncRes.summary.includes('$14,176.25'));
  assert.ok(asyncRes.summary.includes('$4,176.25'));
  assert.ok(asyncRes.summary.includes('7.229%'));
});

test('supports local currencies and frequency keywords cleanly', () => {
  const bd = parseCompoundPrompt('How much will BDT 50,000 grow in 3 years at 9% quarterly?', 'BDT');
  assert.ok(bd);
  assert.equal(bd.currencyCode, 'BDT');
  assert.equal(bd.initialPrincipal, 50000);
  assert.equal(bd.years, 3);
  assert.equal(bd.annualRatePct, 9);
  assert.equal(bd.compoundsPerYear, 4);

  const uk = parseCompoundPrompt('Compound £2,500 at 5% annually for 10 years', 'GBP');
  assert.ok(uk);
  assert.equal(uk.currencyCode, 'GBP');
  assert.equal(uk.compoundsPerYear, 1);
});

test('ignores loan prompts and unrelated questions cleanly', () => {
  assert.equal(parseCompoundPrompt('Monthly payment for a $10,000 loan at 7% for 3 years'), null);
  assert.equal(parseCompoundPrompt('Find best wireless earbuds under $50'), null);
  assert.equal(parseCompoundPrompt(''), null);
});
