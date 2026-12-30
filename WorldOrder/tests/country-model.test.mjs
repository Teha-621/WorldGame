import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEconomicObservations, createCountryModel, formatNumber, mapWorldBankCountries } from '../src/country.js';

const feature = (id, name) => ({ properties: { id, name } });

test('creates independent country models with stable map IDs and unknowns left empty', () => {
  const poland = createCountryModel(feature('616', 'Poland'));
  const germany = createCountryModel(feature('276', 'Germany'));
  assert.equal(poland.id, '616');
  assert.notEqual(poland.economy, germany.economy);
  assert.equal(poland.economy.gdp, null);
  assert.equal(poland.government.type, null);
});

test('bridges recognized Natural Earth name variants to World Bank country records', () => {
  const models = [createCountryModel(feature('840', 'United States of America')), createCountryModel(feature('180', 'Dem. Rep. Congo'))];
  const records = [
    { id: 'USA', name: 'United States', iso2Code: 'US', capitalCity: 'Washington D.C.', region: { id: 'NAC', value: 'North America' }, incomeLevel: { value: 'High income' } },
    { id: 'COD', name: 'Congo, Dem. Rep.', iso2Code: 'CD', capitalCity: 'Kinshasa', region: { id: 'SSF', value: 'Sub-Saharan Africa' }, incomeLevel: { value: 'Low income' } }
  ];
  assert.deepEqual(mapWorldBankCountries(models, records), []);
  assert.equal(models[0].identity.iso3, 'USA');
  assert.equal(models[1].identity.capital, 'Kinshasa');
});

test('uses the latest available year per indicator and preserves source gaps', () => {
  const model = createCountryModel(feature('616', 'Poland'));
  model.identity.iso3 = 'POL';
  applyEconomicObservations([model], [
    { countryiso3code: 'POL', indicator: { id: 'NY.GDP.MKTP.CD' }, date: '2022', value: 700 },
    { countryiso3code: 'POL', indicator: { id: 'NY.GDP.MKTP.CD' }, date: '2023', value: 800 },
    { countryiso3code: 'POL', indicator: { id: 'SP.POP.TOTL' }, date: '2023', value: 40000000 },
    { countryiso3code: 'POL', indicator: { id: 'NY.GDP.PCAP.CD' }, date: '2023', value: null }
  ]);
  assert.equal(model.economy.gdp, 800);
  assert.equal(model.economy.gdpYear, 2023);
  assert.equal(model.population.total, 40000000);
  assert.equal(model.economy.gdpPerCapita, null);
});

test('formats missing numerical values without inventing a baseline', () => {
  assert.equal(formatNumber(null), 'No data');
});

test('stores fiscal and price indicators with independent reported years', () => {
  const model = createCountryModel(feature('616', 'Poland'));
  model.identity.iso3 = 'POL';
  applyEconomicObservations([model], [
    { countryiso3code: 'POL', indicator: { id: 'GC.TAX.TOTL.GD.ZS' }, date: '2021', value: 18.5 },
    { countryiso3code: 'POL', indicator: { id: 'GC.XPN.TOTL.GD.ZS' }, date: '2023', value: 42.1 },
    { countryiso3code: 'POL', indicator: { id: 'GC.DOD.TOTL.GD.ZS' }, date: '2022', value: 48.8 },
    { countryiso3code: 'POL', indicator: { id: 'FP.CPI.TOTL.ZG' }, date: '2024', value: 3.2 },
    { countryiso3code: 'POL', indicator: { id: 'SL.UEM.TOTL.ZS' }, date: '2023', value: 2.9 }
  ]);
  assert.deepEqual([model.economy.fiscal.taxRevenueSharePct, model.economy.fiscal.taxRevenueYear], [18.5, 2021]);
  assert.deepEqual([model.economy.fiscal.expenditureSharePct, model.economy.fiscal.expenditureYear], [42.1, 2023]);
  assert.deepEqual([model.economy.fiscal.publicDebtSharePct, model.economy.fiscal.publicDebtYear], [48.8, 2022]);
  assert.deepEqual([model.economy.inflation, model.economy.inflationYear], [3.2, 2024]);
  assert.deepEqual([model.economy.unemployment, model.economy.unemploymentYear], [2.9, 2023]);
});

test('stores sourced demographic baselines and WGI governance estimates by observation year', () => {
  const model = createCountryModel(feature('616', 'Poland'));
  model.identity.iso3 = 'POL';
  applyEconomicObservations([model], [
    { countryiso3code: 'POL', indicator: { id: 'SP.POP.TOTL' }, date: '2023', value: 40000000 },
    { countryiso3code: 'POL', indicator: { id: 'SP.DYN.CBRT.IN' }, date: '2022', value: 9.2 },
    { countryiso3code: 'POL', indicator: { id: 'SP.DYN.CDRT.IN' }, date: '2023', value: 10.1 },
    { countryiso3code: 'POL', indicator: { id: 'SM.POP.NETM' }, date: '2024', value: 12000 },
    { countryiso3code: 'POL', indicator: { id: 'SP.POP.0014.TO.ZS' }, date: '2023', value: 15 },
    { countryiso3code: 'POL', indicator: { id: 'SP.POP.1564.TO.ZS' }, date: '2023', value: 67 },
    { countryiso3code: 'POL', indicator: { id: 'SP.POP.65UP.TO.ZS' }, date: '2023', value: 18 },
    { countryiso3code: 'POL', indicator: { id: 'SP.URB.TOTL.IN.ZS' }, date: '2022', value: 60 },
    { countryiso3code: 'POL', indicator: { id: 'SP.DYN.LE00.IN' }, date: '2021', value: 77 },
    { countryiso3code: 'POL', indicator: { id: 'SL.TLF.TOTL.IN' }, date: '2022', value: 17000000 },
    { countryiso3code: 'POL', indicator: { id: 'NY.GDP.TOTL.RT.ZS' }, date: '2021', value: 11.4 },
    { countryiso3code: 'POL', indicator: { id: 'PV.EST' }, date: '2023', value: 0.5 },
    { countryiso3code: 'POL', indicator: { id: 'CC.EST' }, date: '2023', value: 1.0 }
  ]);
  assert.deepEqual([model.population.birthRatePer1000, model.population.birthRateYear], [9.2, 2022]);
  assert.equal(model.population.baselineAgeDistribution.workingAgePct, 67);
  assert.equal(model.population.ageDistribution.olderPct, 18);
  assert.equal(model.population.workforceBaseline, 17000000);
  assert.equal(model.population.workingAgeBaseline, 26800000);
  assert.equal(model.government.stability, 60);
  assert.equal(model.government.integrity, 70);
  assert.deepEqual([model.economy.naturalResourceRentsPct, model.economy.naturalResourceRentsYear], [11.4, 2021]);
});

