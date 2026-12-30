import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountryModel } from '../src/country.js';
import { advancePoliticalMonth, applyPoliticalRegimeCsv, createPoliticalParty, enactPoliticalReform, holdElection, loadPoliticalBaselines, setElectionCycle, setGovernmentForm } from '../src/politics.js';
import { createWorldState } from '../src/world-state.js';

const makeCountry = () => createCountryModel({ properties: { id: '616', name: 'Poland' } });

test('applies the newest ISO3-matched political regime observation without overwriting absent countries', () => {
  const poland = makeCountry();
  poland.identity.iso3 = 'POL';
  const germany = createCountryModel({ properties: { id: '276', name: 'Germany' } });
  germany.identity.iso3 = 'DEU';
  const csv = 'Entity,Code,Year,Regimes of the World classification\nPoland,POL,2024,Electoral democracy\nPoland,POL,2025,Liberal democracy\nGermany,DEU,2024,Electoral democracy';
  const result = applyPoliticalRegimeCsv([poland, germany], csv);
  assert.equal(result.matchedCountries, 2);
  assert.equal(poland.government.regimeClassification, 'Liberal democracy');
  assert.equal(poland.government.regimeYear, 2025);
  assert.equal(germany.government.simulatedRegime, 'Electoral democracy');
});

test('loads political regime observations through the public CSV endpoint', async () => {
  const country = makeCountry();
  country.identity.iso3 = 'POL';
  const response = { ok: true, text: async () => 'Entity,Code,Year,Regime\nPoland,POL,2025,Electoral democracy' };
  const result = await loadPoliticalBaselines([country], async () => response);
  assert.equal(result.matchedCountries, 1);
  assert.equal(country.government.politicalSystem, 'Electoral democracy');
});

test('elections require an electoral classification, a schedule, and competing parties', () => {
  const country = makeCountry();
  country.government.simulatedRegime = 'Electoral democracy';
  const first = createPoliticalParty(country, 'Civic Future', 'Ada Nowak', 20);
  createPoliticalParty(country, 'Common Ground', 'Jan Kowal', -10);
  setElectionCycle(country, 4, '2025-01-01');
  assert.equal(country.government.nextElectionDate, '2029-01-01');
  assert.equal(holdElection(country, '2028-12-01').held, false);
  const result = holdElection(country, '2029-01-01');
  assert.equal(result.held, true);
  assert.equal(country.government.leader, result.winner.leader);
  assert.equal(result.winner.termsWon, 1);
  assert.ok(country.government.coalitionPartyIds.includes(first.id));
  const autocracy = makeCountry();
  autocracy.government.simulatedRegime = 'Closed autocracy';
  createPoliticalParty(autocracy, 'Party A', 'Leader A', 0);
  createPoliticalParty(autocracy, 'Party B', 'Leader B', 0);
  assert.equal(holdElection(autocracy, '2029-01-01', { early: true }).held, false);
});

test('reforms can open competitive elections and forms remain explicit scenario choices', () => {
  const country = makeCountry();
  country.government.simulatedRegime = 'Electoral autocracy';
  const opening = enactPoliticalReform(country, 'democraticOpening');
  assert.equal(opening.progress, 25);
  enactPoliticalReform(country, 'democraticOpening');
  enactPoliticalReform(country, 'democraticOpening');
  assert.equal(enactPoliticalReform(country, 'democraticOpening').completed, true);
  assert.equal(country.government.simulatedRegime, 'Electoral democracy');
  assert.equal(setGovernmentForm(country, 'Parliamentary republic'), 'Parliamentary republic');
});

test('political stress can generate bounded, persistent public protest events', () => {
  const country = makeCountry();
  country.government.approval = 20;
  country.economy.inflation = 60;
  country.economy.unemployment = 25;
  const world = createWorldState([country]);
  advancePoliticalMonth(world, country, '2025-02');
  assert.equal(world.events.length, 1);
  assert.equal(world.events[0].type, 'public-protest');
  const stability = country.government.stability;
  advancePoliticalMonth(world, country, '2025-03');
  assert.equal(world.events.length, 1);
  advancePoliticalMonth(world, country, '2025-05');
  assert.equal(world.events.length, 2);
  assert.ok(country.government.stability < stability);
});
