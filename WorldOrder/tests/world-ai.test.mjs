import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountryModel } from '../src/country.js';
import { createWorldState } from '../src/world-state.js';
import { setDiplomaticRelation } from '../src/diplomacy.js';
import { advanceWorldAIMonth } from '../src/world-ai.js';

const makeWorld = () => createWorldState([
  createCountryModel({ properties: { id: '036', name: 'Australia' } }),
  createCountryModel({ properties: { id: '276', name: 'Germany' } }),
  createCountryModel({ properties: { id: '616', name: 'Poland' } })
]);

function addFiscalBaselines(country) {
  Object.assign(country.economy, { gdp: 100_000_000_000, growth: 2, growthBaseline: 2, unemployment: 5 });
  Object.assign(country.economy.fiscal, { taxRevenueSharePct: 20, expenditureSharePct: 25, publicDebtSharePct: 45, monthlyRevenue: 1_666_666_667, monthlyBalance: 0 });
}

test('independent governments adapt fiscal and infrastructure priorities to observed recession signals', () => {
  const world = makeWorld();
  const country = world.countries['036'];
  addFiscalBaselines(country);
  country.economy.growth = -3;
  country.economy.unemployment = 12;
  const initialInfrastructure = country.economy.fiscal.ministryShares.infrastructure;
  advanceWorldAIMonth(world, '2025-02');
  assert.ok(country.economy.fiscal.spendingMultiplier > 1);
  assert.ok(country.economy.fiscal.taxMultiplier < 1);
  assert.ok(country.economy.fiscal.ministryShares.welfare > 0.16);
  assert.ok(country.ai.decisions.some((item) => item.action === 'counter-cyclical budget'));
  assert.ok(country.economy.fiscal.ministryShares.infrastructure < initialInfrastructure);
});

test('countries initiate diplomacy among themselves and remember the reasons for policy choices', () => {
  const world = makeWorld();
  advanceWorldAIMonth(world, '2025-02');
  assert.ok(world.diplomacy.embassies.length > 0);
  assert.ok(world.diplomacy.history.some((item) => item.type === 'embassy-opened'));
  assert.ok(Object.values(world.countries).some((country) => country.ai.decisions.some((item) => item.action === 'open embassy')));
  assert.ok(Object.values(world.countries).every((country) => country.ai.lastDecisionMonth === '2025-02'));
});

test('trusted, solvent governments provide bounded aid to partners facing severe recession', () => {
  const world = makeWorld();
  const donor = world.countries['036'];
  const recipient = world.countries['276'];
  addFiscalBaselines(donor);
  donor.economy.fiscal.monthlyBalance = 5_000_000;
  recipient.economy.growth = -5;
  setDiplomaticRelation(world, donor.id, recipient.id, 50);
  advanceWorldAIMonth(world, '2025-02');
  assert.equal(world.diplomacy.aidTransfers.length, 1);
  assert.equal(world.diplomacy.aidTransfers[0].donorId, donor.id);
  assert.ok(world.diplomacy.aidTransfers[0].amountUsd <= donor.economy.fiscal.monthlyRevenue * 0.1);
  assert.ok(donor.ai.decisions.some((item) => item.action === 'provide crisis aid'));
});

test('AI is deterministic, advances once per month, and leaves missing baselines untouched', () => {
  const first = makeWorld();
  const second = makeWorld();
  advanceWorldAIMonth(first, '2025-02');
  advanceWorldAIMonth(second, '2025-02');
  assert.deepEqual(first, second);
  const untouched = first.countries['616'];
  assert.equal(untouched.economy.fiscal.taxMultiplier, 1);
  const before = JSON.stringify(first);
  assert.deepEqual(advanceWorldAIMonth(first, '2025-02'), []);
  assert.equal(JSON.stringify(first), before);
  assert.equal(first.countries['616'].ai.lastDecisionMonth, '2025-02');
});
