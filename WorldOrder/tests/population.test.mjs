import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountryModel } from '../src/country.js';
import { advancePopulationMonth, advanceWorldPopulationRange, initializePopulationGroups, updatePopulationPolicy } from '../src/population.js';

const makeCountry = () => {
  const country = createCountryModel({ properties: { id: '616', name: 'Poland' } });
  Object.assign(country.population, {
    total: 10_000_000, year: 2024, birthRatePer1000: 20, deathRatePer1000: 8,
    netMigrationAnnual: 12_000, workforce: 4_000_000, ageDistribution: { childrenPct: 20, workingAgePct: 65, olderPct: 15, year: 2024 }
  });
  country.population.workingAgeBaseline = 6_500_000;
  return country;
};

test('population advances from observed births, deaths, migration, and age shares', () => {
  const country = makeCountry();
  initializePopulationGroups(country.population);
  const before = country.population.total;
  const result = advancePopulationMonth(country, '2025-02');
  assert.equal(result.advanced, true);
  assert.ok(country.population.total > before);
  assert.ok(country.population.monthlyBirths > 0);
  assert.ok(country.population.monthlyDeaths > 0);
  assert.equal(country.population.lastSimulatedMonth, '2025-02');
  assert.ok(Math.abs(country.population.ageDistribution.childrenPct + country.population.ageDistribution.workingAgePct + country.population.ageDistribution.olderPct - 100) < 1e-8);
  assert.ok(Number.isFinite(country.population.workforceGrowthImpulsePct));
});

test('family and migration policies change simulated flows within bounded ranges', () => {
  const country = makeCountry();
  updatePopulationPolicy(country, 'familyPolicyPct', 100);
  updatePopulationPolicy(country, 'migrationPolicyPct', 100);
  const result = advancePopulationMonth(country, '2025-02');
  assert.equal(country.population.familyPolicyPct, 100);
  assert.equal(country.population.migrationPolicyPct, 100);
  assert.ok(result.netMigration > country.population.netMigrationAnnual / 12);
  assert.throws(() => updatePopulationPolicy(country, 'invented', 1));
  assert.equal(updatePopulationPolicy(country, 'migrationPolicyPct', 500), 100);
});

test('missing demographic baselines do not create a population forecast', () => {
  const country = createCountryModel({ properties: { id: '000', name: 'Unknown' } });
  assert.equal(advancePopulationMonth(country, '2025-02').advanced, false);
  assert.equal(country.population.total, null);
});

test('population advances at each crossed month boundary', () => {
  const country = makeCountry();
  const world = { countries: { '616': country } };
  const updates = advanceWorldPopulationRange(world, '2025-01-30', '2025-03-02');
  assert.equal(updates.filter((item) => item.advanced).length, 2);
  assert.equal(country.population.lastSimulatedMonth, '2025-03');
});
