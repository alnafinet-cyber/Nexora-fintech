import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_LIMITS,
  TARGET_COUNTRIES,
  isSafeExternalHttpUrl,
  isValidConversationId,
  sanitizeConversationHistory,
  sanitizeMemoryPatch,
  validateUserMessage,
} from '../server/agent-validation.ts';
import { executeAgentTool, type AgentToolContext } from '../server/agent-tools.ts';
import {
  appendConversationTurn,
  clearUserAgentMemory,
  createUserConversation,
  deleteUserConversation,
  getUserAgentMemory,
  getUserConversation,
  updateUserAgentMemory,
} from '../server/agent-memory.ts';

const TEST_CTX: AgentToolContext = {
  userId: 'test_user_a',
  countryCode: 'US',
  currencyCode: 'USD',
  memory: {
    preferredCountry: 'US',
    preferredCurrency: 'USD',
    language: 'English',
    riskPreference: 'Medium',
    financialGoals: ['Emergency fund'],
    updatedAt: new Date().toISOString(),
  },
};

test('validation: target countries include all 12 required markets', () => {
  const expected = ['BD', 'US', 'IN', 'PK', 'GB', 'ES', 'IT', 'FR', 'CN', 'BR', 'JP', 'KR'];
  for (const code of expected) {
    assert.ok(TARGET_COUNTRIES.includes(code as (typeof TARGET_COUNTRIES)[number]), `Missing ${code}`);
  }
  assert.equal(TARGET_COUNTRIES.length, 12);
});

test('validation: blocks unsafe URLs and SSRF hosts', () => {
  assert.equal(isSafeExternalHttpUrl('https://www.amazon.com/dp/B00000'), true);
  assert.equal(isSafeExternalHttpUrl('http://example.com/item'), true);
  assert.equal(isSafeExternalHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalHttpUrl('data:text/html,<h1>x</h1>'), false);
  assert.equal(isSafeExternalHttpUrl('http://localhost:3000/api'), false);
  assert.equal(isSafeExternalHttpUrl('http://127.0.0.1/secret'), false);
  assert.equal(isSafeExternalHttpUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafeExternalHttpUrl('http://10.0.0.5/internal'), false);
  assert.equal(isSafeExternalHttpUrl('http://192.168.1.1/admin'), false);
  assert.equal(isSafeExternalHttpUrl('https://user:pass@example.com'), false);
  assert.equal(isSafeExternalHttpUrl('http://[::1]/test'), false);
});

test('validation: enforces message limits, ID format, and bounded history', () => {
  assert.equal(validateUserMessage('').ok, false);
  assert.equal(validateUserMessage('   ').ok, false);
  assert.equal(validateUserMessage('a'.repeat(AGENT_LIMITS.MAX_MESSAGE_LENGTH + 1)).ok, false);
  assert.equal(validateUserMessage('Hello Nexora AI').ok, true);

  assert.equal(isValidConversationId('conv_abc12345'), true);
  assert.equal(isValidConversationId('../etc/passwd'), false);
  assert.equal(isValidConversationId('a'), false);

  const longHistory = Array.from({ length: 20 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `msg ${i}`,
  }));
  const trimmed = sanitizeConversationHistory(longHistory);
  assert.equal(trimmed.length, AGENT_LIMITS.MAX_HISTORY_TURNS);

  const mem = sanitizeMemoryPatch({
    preferredCountry: 'bd',
    preferredCurrency: 'bdt',
    riskPreference: 'Safe',
    financialGoals: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7'],
  });
  assert.equal(mem.preferredCountry, 'BD');
  assert.equal(mem.preferredCurrency, 'BDT');
  assert.equal(mem.riskPreference, 'Safe');
  assert.equal(mem.financialGoals?.length, 5);
});

test('finance tools: deterministic compound interest, loan, savings, budget, cash flow, net worth', async () => {
  const compound = await executeAgentTool(
    'calculate_compound_interest',
    { initialPrincipal: 1000, monthlyContribution: 100, annualRatePct: 0, years: 1, compoundsPerYear: 12 },
    TEST_CTX
  );
  assert.equal(compound.ok, true);
  assert.equal(compound.output.futureValue, 2200);
  assert.equal(compound.output.totalInterest, 0);
  assert.equal(compound.cards[0].kind, 'finance');

  const loan = await executeAgentTool(
    'calculate_loan_payment',
    { principal: 12000, annualRatePct: 0, years: 1 },
    TEST_CTX
  );
  assert.equal(loan.ok, true);
  assert.equal(loan.output.monthlyPayment, 1000);
  assert.equal(loan.output.totalInterest, 0);

  const savings = await executeAgentTool(
    'calculate_savings_goal',
    { initialSavings: 500, monthlyContribution: 250, targetAmount: 1500 },
    TEST_CTX
  );
  assert.equal(savings.ok, true);
  assert.equal(savings.output.remainingAmount, 1000);
  assert.equal(savings.output.monthsToTarget, 4);

  const budget = await executeAgentTool('calculate_budget', { monthlyIncome: 4000 }, TEST_CTX);
  assert.equal(budget.ok, true);
  assert.equal(budget.output.needs, 2000);
  assert.equal(budget.output.wants, 1200);
  assert.equal(budget.output.savings, 800);

  const ie = await executeAgentTool(
    'calculate_income_expenses',
    {
      incomeItems: [{ label: 'Salary', amount: 5000 }],
      expenseItems: [
        { label: 'Rent', amount: 1500 },
        { label: 'Food', amount: 500 },
      ],
    },
    TEST_CTX
  );
  assert.equal(ie.ok, true);
  assert.equal(ie.output.netCashFlow, 3000);
  assert.equal(ie.output.savingsRate, 60);

  const nw = await executeAgentTool(
    'calculate_net_worth',
    {
      assets: [{ label: 'Cash', value: 10000 }],
      liabilities: [{ label: 'Loan', value: 2500 }],
    },
    TEST_CTX
  );
  assert.equal(nw.ok, true);
  assert.equal(nw.output.netWorth, 7500);

  const cmp = await executeAgentTool(
    'compare_financial_scenarios',
    {
      mode: 'loan',
      scenarios: [
        { name: '3 yrs', amount: 10000, annualRatePct: 6, years: 3 },
        { name: '5 yrs', amount: 10000, annualRatePct: 6, years: 5 },
      ],
    },
    TEST_CTX
  );
  assert.equal(cmp.ok, true);
});

test('investment tools: enforce budget bounds and return risk disclaimers', async () => {
  const invalidBudget = await executeAgentTool(
    'create_investment_budget_plan',
    { availableMoney: 1000, investmentBudget: 2000, periodValue: 5, riskLevel: 'Medium' },
    TEST_CTX
  );
  assert.equal(invalidBudget.ok, false);

  const validBudget = await executeAgentTool(
    'create_investment_budget_plan',
    { availableMoney: 5000, investmentBudget: 3000, periodValue: 5, periodUnit: 'years', riskLevel: 'Medium' },
    TEST_CTX
  );
  assert.equal(validBudget.ok, true);
  assert.equal(validBudget.output.cashKeptUnallocated, 2000);
  assert.ok(validBudget.cards[0].disclaimer?.toLowerCase().includes('never guaranteed'));

  const readiness = await executeAgentTool(
    'analyze_investment_budget',
    { availableMoney: 10000, proposedInvestment: 8000, monthlyExpenses: 2000 },
    TEST_CTX
  );
  assert.equal(readiness.ok, true);
  assert.equal(readiness.output.emergencyMonths, 1);

  const edu = await executeAgentTool('investment_education', { concept: 'ETF' }, TEST_CTX);
  assert.equal(edu.ok, true);
  assert.equal(edu.output.concept, 'etf');

  const risk = await executeAgentTool('explain_investment_risks', { topic: 'Crypto' }, TEST_CTX);
  assert.equal(risk.ok, true);
});

test('discount tools: status check, query validation, and unknown tool rejection', async () => {
  const status = await executeAgentTool('get_discount_search_status', {}, TEST_CTX);
  assert.equal(status.ok, true);
  assert.equal(Array.isArray(status.output.supportedMarkets), true);

  const badQuery = await executeAgentTool('search_discount_products', { product: 'a' }, TEST_CTX);
  assert.equal(badQuery.ok, false);

  const unknown = await executeAgentTool('execute_arbitrary_shell', { cmd: 'ls' }, TEST_CTX);
  assert.equal(unknown.ok, false);
});

test('memory & conversations: strict per-user owner isolation', () => {
  const ownerA = `test_owner_a_${Date.now()}`;
  const ownerB = `test_owner_b_${Date.now()}`;
  const conv = createUserConversation(ownerA, 'Budget check');
  try {
    appendConversationTurn(ownerA, conv.id, 'My budget is $3000', 'Here is a breakdown.', [], []);
    assert.ok(getUserConversation(ownerA, conv.id));
    assert.equal(getUserConversation(ownerB, conv.id), null, 'Owner B must never read Owner A chat');
    assert.equal(deleteUserConversation(ownerB, conv.id), false, 'Owner B must never delete Owner A chat');

    const memA = updateUserAgentMemory(ownerA, { preferredCountry: 'JP', preferredCurrency: 'JPY', riskPreference: 'Safe' });
    assert.equal(memA.preferredCountry, 'JP');
    const memB = getUserAgentMemory(ownerB, 'US', 'USD');
    assert.equal(memB.preferredCountry, 'US', 'Memory must stay isolated per user');
  } finally {
    deleteUserConversation(ownerA, conv.id);
    clearUserAgentMemory(ownerA);
    clearUserAgentMemory(ownerB);
  }
});
