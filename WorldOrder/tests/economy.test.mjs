import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountryModel } from '../src/country.js';
import { advanceEconomicMonth, advanceWorldEconomy, calculateMonthlyBudget, MINISTRIES, updateFiscalPolicy, updateMinistryShare } from '../src/economy.js';

const country = () => {
  const model = createCountryModel({ properties: { id: '616', name: 'Poland' } });
  model.economy.gdp = 1_200_000_000;
  model.economy.gdpYear = 2024;
  model.economy.growth = 2;
  model.economy.growthBaseline = 2;
  model.economy.inflation = 3;
  model.economy.unemployment = 5;
  model.economy.fiscal.taxRevenueSharePct = 12;
  model.economy.fiscal.expenditureSharePct = 24;
  model.economy.fiscal.publicDebtSharePct = 60;
  model.economy.fiscal.publicDebtYear = 2024;
  model.population.total = 40_000_000;
  return model;
};

test('calculates monthly revenue, spending, deficit and ministry allocations from observed GDP shares', () => {
  const model = country();
  const budget = calculateMonthlyBudget(model);
  assert.equal(budget.monthlyRevenue, 12_000_000);
  assert.equal(budget.monthlySpending, 24_000_000);
  assert.equal(budget.monthlyBalance, -12_000_000);
  assert.ok(Math.abs(Object.values(budget.ministries).reduce((sum, value) => sum + value, 0) - budget.monthlySpending) < 1e-6);
});

test('fiscal policy and ministry shares change modeled monthly results', () => {
  const model = country();
  updateFiscalPolicy(model, 'taxMultiplier', 1.5);
  updateFiscalPolicy(model, 'spendingMultiplier', 0.5);
  const revised = calculateMonthlyBudget(model);
  assert.equal(revised.monthlyRevenue, 18_000_000);
  assert.equal(revised.monthlySpending, 12_000_000);
  updateMinistryShare(model, 'education', 0.3);
  assert.equal(model.economy.fiscal.ministryShares.education, 0.3);
  assert.ok(Math.abs(Object.values(model.economy.fiscal.ministryShares).reduce((sum, value) => sum + value, 0) - 1) < 1e-9);
  assert.throws(() => updateFiscalPolicy(model, 'madeUp', 1));
});

test('monthly economic step updates deficit, comparable debt, prices, output and gradual outcomes', () => {
  const model = country();
  model.economy.fiscal.spendingMultiplier = 1.1;
  // Set treasury to 0 so deficit adds to debt (otherwise 2% GDP treasury covers it)
  model.economy.fiscal.treasuryStock = 0;
  const originalGdp = model.economy.gdp;
  const result = advanceEconomicMonth(model, '2025-02-01');
  assert.equal(result.advanced, true);
  assert.ok(Math.abs(model.economy.fiscal.debtStock - (originalGdp * 0.6 + 14_400_000)) < 1e-6);
  assert.ok(Math.abs(model.economy.fiscal.cumulativeBalance + 14_400_000) < 1e-6);
  assert.ok(model.economy.gdp > originalGdp);
  assert.ok(model.economy.inflation > 3);
  assert.ok(model.economy.growth > 2);
  assert.ok(model.development.policyOutcomes.humanCapital > 0);
  assert.equal(model.economy.lastSimulatedMonth, '2025-02');
});

test('does not simulate a fiscal baseline from missing source data', () => {
  const model = country();
  model.economy.fiscal.taxRevenueSharePct = null;
  assert.equal(calculateMonthlyBudget(model), null);
  assert.equal(advanceEconomicMonth(model).advanced, false);
  assert.equal(model.economy.fiscal.cumulativeBalance, 0);
});

test('world economy advances at month boundaries, once per month crossed', () => {
  const model = country();
  const state = { countries: { '616': model } };
  const result = advanceWorldEconomy(state, '2025-01-30', '2025-03-02');
  assert.equal(result.filter((row) => row.advanced).length, 2);
  assert.equal(model.economy.lastSimulatedMonth, '2025-03');
  assert.equal(MINISTRIES.length, 9);
});

test('measured workforce growth contributes to modeled annual GDP growth', () => {
  const withWorkforceGrowth = country();
  const withoutWorkforceGrowth = country();
  withWorkforceGrowth.population.workforceGrowthImpulsePct = 1.5;
  advanceEconomicMonth(withWorkforceGrowth, '2025-02-01');
  advanceEconomicMonth(withoutWorkforceGrowth, '2025-02-01');
  assert.ok(Math.abs(withWorkforceGrowth.economy.growth - withoutWorkforceGrowth.economy.growth - 0.3) < 1e-9);
});
