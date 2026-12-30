import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountryModel } from '../src/country.js';
import { makeSaveEnvelope, parseSave, restoreWorldState, validateSaveEnvelope, createWorldState, SAVE_FORMAT_VERSION } from '../src/world-state.js';

const feature = (id, name) => ({ properties: { id, name } });
const makeWorld = () => createWorldState([createCountryModel(feature('616', 'Poland')), createCountryModel(feature('276', 'Germany'))]);

test('save stores simulation records and restores them without geometry', () => {
  const world = makeWorld();
  world.clock = { date: '2025-02-01', paused: false, speed: 5 };
  world.countries['616'].economy.gdp = 123456;
  world.countries['616'].diplomacy.relations['276'] = 35;
  world.events.push({ id: 'event-1', type: 'storm' });
  world.infrastructure.projects.push({
    id: 'project-1',
    countryId: '616',
    name: 'Test Project',
    status: 'construction',
    monthsRemaining: 12,
    totalCost: 1000000,
    monthlyCost: 83333,
    monthlyMaintenance: 50000,
    outcome: 'infrastructure',
    effect: 5,
    completionApplied: false
  });
  world.ownership['616'] = '276';
  world.selectedCountryId = '616';
  const envelope = makeSaveEnvelope(world, '2025-02-01T00:00:00.000Z');
  assert.equal(validateSaveEnvelope(envelope, ['616', '276']).valid, true);
  const restored = restoreWorldState(envelope, ['616', '276']);
  assert.deepEqual(restored, world);
  assert.equal('geometry' in restored.countries['616'], false);
  restored.countries['616'].economy.gdp = 9;
  assert.equal(envelope.world.countries['616'].economy.gdp, 123456);
});

test('rejects saves with missing, duplicated, or foreign country IDs', () => {
  const envelope = makeSaveEnvelope(makeWorld());
  assert.equal(parseSave(JSON.stringify(envelope), ['616', '276']).valid, true);
  assert.equal(validateSaveEnvelope(envelope, ['616', '276', '840']).valid, false);
  envelope.world.ownership['616'] = '840';
  assert.equal(validateSaveEnvelope(envelope, ['616', '276']).valid, false);
});

test('rejects malformed JSON, unsupported versions, and invalid simulation dates', () => {
  assert.equal(parseSave('{', ['616']).valid, false);
  const envelope = makeSaveEnvelope(makeWorld());
  envelope.formatVersion = SAVE_FORMAT_VERSION + 1;
  assert.equal(validateSaveEnvelope(envelope, ['616', '276']).valid, false);
  const invalidDate = makeSaveEnvelope(makeWorld());
  invalidDate.world.clock.date = '2025-02-30';
  assert.equal(validateSaveEnvelope(invalidDate, ['616', '276']).valid, false);
});

test('migrates the previous country-profile save schema without geometry data', () => {
  const prior = makeSaveEnvelope(makeWorld());
  prior.formatVersion = 2;
  delete prior.world.events;
  delete prior.world.infrastructure;
  for (const country of Object.values(prior.world.countries)) {
    delete country.economy.fiscal;
    delete country.development.policyOutcomes;
  }
  const migrated = parseSave(JSON.stringify(prior), ['616', '276']);
  assert.equal(migrated.valid, true);
  assert.equal(migrated.envelope.formatVersion, SAVE_FORMAT_VERSION);
  assert.ok(migrated.envelope.world.countries['616'].economy.fiscal);
  assert.deepEqual(migrated.envelope.world.events, []);
  assert.deepEqual(migrated.envelope.world.infrastructure, { projects: [] });
  assert.ok(migrated.envelope.world.trade.markets.crudeOil);
});

test('migrates the original save schema and supplies new economy and trade records', () => {
  const prior = makeSaveEnvelope(makeWorld());
  prior.formatVersion = 1;
  delete prior.world.events;
  delete prior.world.infrastructure;
  delete prior.world.trade;
  for (const country of Object.values(prior.world.countries)) {
    delete country.economy.fiscal;
    delete country.development.policyOutcomes;
    delete country.trade;
  }
  const migrated = parseSave(JSON.stringify(prior), ['616', '276']);
  assert.equal(migrated.valid, true);
  assert.ok(migrated.envelope.world.countries['616'].trade.commodities);
  assert.ok(migrated.envelope.world.trade.markets.crudeOil);
});

test('migrates the previous trade save schema and initializes diplomatic state', () => {
  const prior = makeSaveEnvelope(makeWorld());
  prior.formatVersion = 3;
  delete prior.world.diplomacy;
  for (const country of Object.values(prior.world.countries)) delete country.diplomacy;
  const migrated = parseSave(JSON.stringify(prior), ['616', '276']);
  assert.equal(migrated.valid, true);
  assert.equal(migrated.envelope.formatVersion, SAVE_FORMAT_VERSION);
  assert.deepEqual(migrated.envelope.world.diplomacy.agreements, []);
  assert.equal(migrated.envelope.world.countries['616'].diplomacy.relations['276'], 0);
});

test('migrates the Phase 6 diplomacy schema and supplies Phase 7 political and demographic fields', () => {
  const prior = makeSaveEnvelope(makeWorld());
  prior.formatVersion = 4;
  for (const country of Object.values(prior.world.countries)) {
    delete country.population.birthRatePer1000;
    delete country.population.baselineAgeDistribution;
    delete country.government.regimeClassification;
    delete country.government.reformOutcomes;
  }
  const migrated = parseSave(JSON.stringify(prior), ['616', '276']);
  assert.equal(migrated.valid, true);
  assert.equal(migrated.envelope.formatVersion, SAVE_FORMAT_VERSION);
  assert.equal(migrated.envelope.world.countries['616'].population.birthRatePer1000, null);
  assert.deepEqual(migrated.envelope.world.countries['616'].government.reformOutcomes, { democraticOpening: 0, antiCorruption: 0, laborRights: 0 });
  assert.ok(Array.isArray(migrated.envelope.world.countries['616'].government.parties));
});

test('migrates Phase 7 saves to include persistent independent country AI state', () => {
  const prior = makeSaveEnvelope(makeWorld());
  prior.formatVersion = 5;
  for (const country of Object.values(prior.world.countries)) delete country.ai;
  const migrated = parseSave(JSON.stringify(prior), ['616', '276']);
  assert.equal(migrated.valid, true);
  assert.equal(migrated.envelope.formatVersion, SAVE_FORMAT_VERSION);
  assert.equal(migrated.envelope.world.countries['616'].ai.enabled, true);
  assert.deepEqual(migrated.envelope.world.countries['616'].ai.decisions, []);
});

test('migrates Phase 8 saves to include event, conflict, and security state', () => {
  const prior = makeSaveEnvelope(makeWorld());
  prior.formatVersion = 6;
  delete prior.world.eventState;
  delete prior.world.conflicts;
  for (const country of Object.values(prior.world.countries)) delete country.security;
  const migrated = parseSave(JSON.stringify(prior), ['616', '276']);
  assert.equal(migrated.valid, true);
  assert.equal(migrated.envelope.formatVersion, SAVE_FORMAT_VERSION);
  assert.deepEqual(migrated.envelope.world.eventState, { lastUpdatedMonth: null, nextId: 1 });
  assert.deepEqual(migrated.envelope.world.conflicts, []);
  assert.equal(migrated.envelope.world.countries['616'].security.territorialControlPct, 100);
});
