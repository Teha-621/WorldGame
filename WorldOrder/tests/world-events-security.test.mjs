import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountryModel } from '../src/country.js';
import { advanceEconomicMonth } from '../src/economy.js';
import { createWorldState } from '../src/world-state.js';
import { advanceWorldEventsMonth, createScenarioEvent, refreshWorldEventEffects } from '../src/world-events.js';
import { advanceWorldSecurityMonth, deescalateConflict, openConflict, resolveConflict, setSecurityPolicy } from '../src/security.js';
import { setDiplomaticRelation } from '../src/diplomacy.js';

const makeWorld = () => createWorldState([
  createCountryModel({ properties: { id: '036', name: 'Australia' } }),
  createCountryModel({ properties: { id: '276', name: 'Germany' } }),
  createCountryModel({ properties: { id: '616', name: 'Poland' } })
]);

function addFiscalBaselines(country) {
  Object.assign(country.economy, { gdp: 100_000_000_000, gdpYear: 2024, growth: 2, growthBaseline: 2, inflation: 3, inflationBaseline: 3, unemployment: 5 });
  Object.assign(country.economy.fiscal, { taxRevenueSharePct: 20, expenditureSharePct: 25, publicDebtSharePct: 45, publicDebtYear: 2024 });
}

test('scenario events have varied exposure and consequences that flow into monthly economies', () => {
  const world = makeWorld();
  for (const country of Object.values(world.countries)) addFiscalBaselines(country);
  world.countries['036'].trade.merchandiseImports = 50_000_000_000;
  world.countries['276'].trade.merchandiseImports = 5_000_000_000;
  const event = createScenarioEvent(world, 'global-financial-crisis', '036', '2025-02');
  assert.equal(event.source, 'scenario model');
  assert.ok(event.affectedCountries.length === 3);
  assert.notEqual(event.affectedCountries.find((item) => item.countryId === '036').exposure, event.affectedCountries.find((item) => item.countryId === '276').exposure);
  advanceWorldEventsMonth(world, '2025-02');
  const model = world.countries['036'];
  assert.ok(model.economy.eventGrowthImpulsePct < 0);
  const before = model.economy.gdp;
  advanceEconomicMonth(model, '2025-02-01');
  assert.ok(model.economy.growth < 2);
  assert.ok(model.economy.gdp !== before);
});

test('scenario event effects expire and do not overwrite historical source values', () => {
  const world = makeWorld();
  const country = world.countries['616'];
  country.economy.growth = 4;
  country.economy.growthBaseline = 4;
  const event = createScenarioEvent(world, 'natural-disaster', country.id, '2025-02');
  event.expiresMonth = '2025-02';
  refreshWorldEventEffects(world, '2025-02');
  assert.ok(country.economy.eventGrowthImpulsePct < 0);
  refreshWorldEventEffects(world, '2025-03');
  assert.equal(event.status, 'ended');
  assert.equal(country.economy.eventGrowthImpulsePct, 0);
  assert.equal(country.economy.growthBaseline, 4);
});

test('monthly world event generation is deterministic and runs once per month', () => {
  const first = makeWorld();
  const second = makeWorld();
  const a = advanceWorldEventsMonth(first, '2025-01');
  const b = advanceWorldEventsMonth(second, '2025-01');
  assert.deepEqual(a, b);
  const before = JSON.stringify(first);
  assert.deepEqual(advanceWorldEventsMonth(first, '2025-01'), []);
  assert.equal(JSON.stringify(first), before);
});

test('national security derives budget from modeled defense allocation and posture affects readiness', () => {
  const world = makeWorld();
  const country = world.countries['036'];
  addFiscalBaselines(country);
  setSecurityPolicy(country, 'deterrence');
  const previousReadiness = country.security.readiness;
  advanceWorldSecurityMonth(world, '2025-02');
  assert.ok(country.security.securityBudgetMonthly > 0);
  assert.ok(country.security.readiness > previousReadiness);
  assert.throws(() => setSecurityPolicy(country, 'invented'));
});

test('conflicts require hostile relations, preserve map ownership, and resolve through de-escalation', () => {
  const world = makeWorld();
  const originalOwner = world.ownership['036'];
  assert.equal(openConflict(world, '036', '276', '2025-02').accepted, false);
  setDiplomaticRelation(world, '036', '276', -50);
  const started = openConflict(world, '036', '276', '2025-02');
  assert.equal(started.accepted, true);
  assert.equal(world.countries['036'].security.conflictStatus, 'active conflict');
  assert.equal(world.ownership['036'], originalOwner);
  assert.equal(deescalateConflict(world, '036', '276', '2025-03').accepted, true);
  const resolved = deescalateConflict(world, '036', '276', '2025-04');
  assert.equal(resolved.accepted, true);
  assert.equal(started.conflict.status, 'resolved');
  assert.equal(started.conflict.outcome, 'negotiated ceasefire');
  assert.equal(world.countries['036'].security.conflictStatus, 'post-conflict recovery');
  assert.equal(resolveConflict(world, started.conflict.id, '2025-04').accepted, false);
});
