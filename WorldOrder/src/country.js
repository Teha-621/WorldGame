export const INDICATORS = Object.freeze({
  population: 'SP.POP.TOTL',
  gdp: 'NY.GDP.MKTP.CD',
  gdpPerCapita: 'NY.GDP.PCAP.CD',
  gdpGrowth: 'NY.GDP.MKTP.KD.ZG',
  taxRevenueShare: 'GC.TAX.TOTL.GD.ZS',
  expenditureShare: 'GC.XPN.TOTL.GD.ZS',
  publicDebtShare: 'GC.DOD.TOTL.GD.ZS',
  inflation: 'FP.CPI.TOTL.ZG',
  unemployment: 'SL.UEM.TOTL.ZS',
  merchandiseExports: 'TX.VAL.MRCH.CD.WT',
  merchandiseImports: 'TM.VAL.MRCH.CD.WT',
  naturalResourceRents: 'NY.GDP.TOTL.RT.ZS',
  populationGrowth: 'SP.POP.GROW',
  birthRate: 'SP.DYN.CBRT.IN',
  deathRate: 'SP.DYN.CDRT.IN',
  netMigration: 'SM.POP.NETM',
  childrenShare: 'SP.POP.0014.TO.ZS',
  workingAgeShare: 'SP.POP.1564.TO.ZS',
  olderShare: 'SP.POP.65UP.TO.ZS',
  urbanShare: 'SP.URB.TOTL.IN.ZS',
  lifeExpectancy: 'SP.DYN.LE00.IN',
  laborForce: 'SL.TLF.TOTL.IN',
  politicalStability: 'PV.EST',
  corruptionControl: 'CC.EST'
});

const normalize = (name) => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const NAME_ALIASES = new Map([
  ['united states of america', 'united states'], ['dem. rep. congo', 'congo, dem. rep.'],
  ['congo', 'congo, rep.'], ['central african rep.', 'central african republic'],
  ['eq. guinea', 'equatorial guinea'], ['côte d’ivoire', 'cote d ivoire'],
  ['côte d ivoire', 'cote d ivoire'], ['ivory coast', 'cote d ivoire'],
  ['korea', 'korea, rep.'], ['south korea', 'korea, rep.'],
  ['dem. rep. korea', 'korea, dem. people s rep.'], ['north korea', 'korea, dem. people s rep.'],
  ['lao pdr', 'lao pdr'], ['syria', 'syrian arab republic'], ['vietnam', 'viet nam'],
  ['brunei', 'brunei darussalam'], ['gambia', 'gambia, the'], ['bahamas', 'bahamas, the'],
  ['micronesia', 'micronesia, fed. sts.'], ['iran', 'iran, islamic rep.'],
  ['egypt', 'egypt, arab rep.'], ['yemen', 'yemen, rep.'], ['venezuela', 'venezuela, rb'],
  ['russia', 'russian federation'], ['moldova', 'moldova'], ['turkey', 'turkiye'],
  ['antigua and barb.', 'antigua and barbuda'], ['bosnia and herz.', 'bosnia and herzegovina'],
  ['dominican rep.', 'dominican republic'], ['solomon is.', 'solomon islands'],
  ['kyrgyzstan', 'kyrgyz republic'], ['slovakia', 'slovak republic'],
  ['palestine', 'west bank and gaza'], ['cape verde', 'cabo verde'],
  ['swaziland', 'eswatini'], ['burma', 'myanmar'], ['macedonia', 'north macedonia']
].map(([name, target]) => [normalize(name), target]));
const normalizeWorldBankName = (name) => normalize(NAME_ALIASES.get(normalize(name)) || name);

import { createNationalSecurityState } from './national-security.js?v=1';

export function createCountryModel(feature) {
  const { id, name } = feature.properties;
  return {
    id,
    nationalSecurity: createNationalSecurityState(id, name),
    identity: { name, iso2: null, iso3: null, flag: null, capital: null, region: null, incomeLevel: null, currency: null },
    economy: { gdp: null, gdpYear: null, gdpPerCapita: null, gdpPerCapitaYear: null, growth: null, growthYear: null, growthBaseline: null, inflation: null, inflationYear: null, inflationBaseline: null, unemployment: null, unemploymentYear: null, naturalResourceRentsPct: null, naturalResourceRentsYear: null, treasury: null, debt: null, taxation: null, interestRate: null,
      fiscal: { taxRevenueSharePct: null, taxRevenueYear: null, expenditureSharePct: null, expenditureYear: null, publicDebtSharePct: null, publicDebtYear: null, taxMultiplier: 1, spendingMultiplier: 1, ministryShares: { defense: 0.12, education: 0.12, healthcare: 0.12, infrastructure: 0.12, transportation: 0.10, energy: 0.09, agriculture: 0.09, science: 0.08, welfare: 0.16 }, monthlyRevenue: null, monthlySpending: null, monthlyBalance: null, cumulativeBalance: 0, debtStock: null, debtStockYear: null, treasuryStock: null }, eventGrowthImpulsePct: 0, eventInflationImpulsePct: 0 },
    population: { total: null, year: null, growth: null, growthBaseline: null, growthYear: null, birthRatePer1000: null, birthRateYear: null, deathRatePer1000: null, deathRateYear: null, netMigrationAnnual: null, netMigrationYear: null, ageDistribution: null, baselineAgeDistribution: null, urbanization: null, urbanizationYear: null, lifeExpectancy: null, lifeExpectancyYear: null, workforce: null, workforceBaseline: null, workforceYear: null, workingAgeBaseline: null, workforceGrowthImpulsePct: 0, migrationPolicyPct: 0, familyPolicyPct: 0, monthlyBirths: 0, monthlyDeaths: 0, monthlyNetMigration: 0, lastSimulatedMonth: null },
    government: { type: null, politicalSystem: null, politicalSystemLabel: null, regimeClassification: null, regimeYear: null, regimeSource: null, formOfGovernment: null, leader: null, leaderTitle: null, leaderParty: null, leaderSinceYear: null, headOfState: null, headOfGovernment: null, stability: null, stabilityYear: null, approval: 50, integrity: null, integrityYear: null, electionCycleYears: null, electionCalendar: [], nextElectionDate: null, nextElectionType: null, lastElectionDate: null, lastElectionYear: null, electionResults: [], parties: [], coalitionPartyIds: [], cabinet: null, cabinetHistory: [], laws: [], reformOutcomes: { democraticOpening: 0, antiCorruption: 0, laborRights: 0 }, history: [], protests: 0, lastProtestMonth: null, monthlyPoliticalPressure: 0 },
      development: { education: null, healthcare: null, infrastructure: null, resources: [], industry: null,
        policyOutcomes: { humanCapital: 0, infrastructure: 0, healthCapacity: 0, energyCapacity: 0, agricultureCapacity: 0, technologyCapacity: 0 } },
      diplomacy: { relations: {}, alliances: [], agreements: [], reputation: 50, interests: ['economic stability', 'sovereignty', 'development'], memory: [], aidGivenUsd: 0, aidReceivedUsd: 0 },
    trade: { merchandiseExports: null, exportsYear: null, merchandiseImports: null, importsYear: null, tariffRatePct: 0, monthlyExports: null, monthlyImports: null, monthlyTariffRevenue: 0, cumulativeTariffRevenue: 0, growthImpulsePct: 0, gdpAnchor: null, commodities: {} },
    ai: { enabled: true, lastDecisionMonth: null, lastAction: 'Monitoring national conditions', decisions: [], lastDiplomacyMonth: null },
    security: { policy: 'balanced', readiness: 50, securityBudgetMonthly: null, defenseInfrastructure: 0, threatLevel: 0, conflictStatus: 'peace', conflictIds: [], territorialControlPct: 100, recoveryProgress: 0, lastUpdatedMonth: null }
  };
}

export function applyWorldBankCountryMetadata(model, record) {
  if (!model.identity.iso2) model.identity.iso2 = record.iso2Code || null;
  if (!model.identity.iso3) model.identity.iso3 = record.id || null;
  if (!model.identity.capital) model.identity.capital = record.capitalCity || null;
  if (!model.identity.region) model.identity.region = record.region?.value || null;
  if (!model.identity.incomeLevel) model.identity.incomeLevel = record.incomeLevel?.value || null;
  return model;
}

export function latestObservationsByCountry(records) {
  const result = new Map();
  for (const observation of records || []) {
    const iso3 = observation.countryiso3code;
    const indicator = observation.indicator?.id;
    if (!iso3 || !indicator || observation.value == null) continue;
    const year = Number(observation.date);
    const country = result.get(iso3) || {};
    if (!country[indicator] || year > country[indicator].year) country[indicator] = { value: observation.value, year };
    result.set(iso3, country);
  }
  return result;
}

export function mapWorldBankCountries(models, countries) {
  const index = new Map();
  for (const record of countries || []) {
    if (!record.id || !record.name || record.region?.id === 'NA') continue;
    index.set(normalizeWorldBankName(record.name), record);
  }
  const unmatched = [];
  for (const model of models) {
    const record = index.get(normalizeWorldBankName(model.identity.name));
    if (record) applyWorldBankCountryMetadata(model, record);
    else unmatched.push(model.id);
  }
  return unmatched;
}

export function applyEconomicObservations(models, records) {
  const byCountry = latestObservationsByCountry(records);
  for (const model of models) {
    const values = byCountry.get(model.identity.iso3);
    if (!values) continue;
    for (const [field, indicator] of Object.entries(INDICATORS)) {
      const observation = values[indicator];
      if (!observation) continue;
      if (field === 'population' && model.population.total == null) { model.population.total = observation.value; model.population.year = observation.year; }
      if (field === 'populationGrowth' && model.population.growthBaseline == null) { model.population.growth = observation.value; model.population.growthBaseline = observation.value; model.population.growthYear = observation.year; }
      if (field === 'birthRate') { model.population.birthRatePer1000 = observation.value; model.population.birthRateYear = observation.year; }
      if (field === 'deathRate') { model.population.deathRatePer1000 = observation.value; model.population.deathRateYear = observation.year; }
      if (field === 'netMigration') { model.population.netMigrationAnnual = observation.value; model.population.netMigrationYear = observation.year; }
      if (field === 'childrenShare') { model.population.baselineAgeDistribution ||= {}; model.population.baselineAgeDistribution.childrenPct = observation.value; model.population.baselineAgeDistribution.year = observation.year; }
      if (field === 'workingAgeShare') { model.population.baselineAgeDistribution ||= {}; model.population.baselineAgeDistribution.workingAgePct = observation.value; model.population.baselineAgeDistribution.year = observation.year; }
      if (field === 'olderShare') { model.population.baselineAgeDistribution ||= {}; model.population.baselineAgeDistribution.olderPct = observation.value; model.population.baselineAgeDistribution.year = observation.year; }
      if (field === 'urbanShare') { model.population.urbanization = observation.value; model.population.urbanizationYear = observation.year; }
      if (field === 'lifeExpectancy') { model.population.lifeExpectancy = observation.value; model.population.lifeExpectancyYear = observation.year; }
      if (field === 'laborForce' && model.population.workforceBaseline == null) { model.population.workforce = observation.value; model.population.workforceBaseline = observation.value; model.population.workforceYear = observation.year; }
      if (field === 'politicalStability' && model.government.stabilityYear == null) { model.government.stability = Math.max(0, Math.min(100, (observation.value + 2.5) * 20)); model.government.stabilityYear = observation.year; }
      if (field === 'corruptionControl' && model.government.integrityYear == null) { model.government.integrity = Math.max(0, Math.min(100, (observation.value + 2.5) * 20)); model.government.integrityYear = observation.year; }
      if (field === 'gdp' && model.economy.gdp == null) { model.economy.gdp = observation.value; model.economy.gdpYear = observation.year; }
      if (field === 'gdpPerCapita' && model.economy.gdpPerCapita == null) { model.economy.gdpPerCapita = observation.value; model.economy.gdpPerCapitaYear = observation.year; }
      if (field === 'gdpGrowth' && model.economy.growthBaseline == null) { model.economy.growthBaseline = observation.value; model.economy.growth = observation.value; model.economy.growthYear = observation.year; }
      if (field === 'taxRevenueShare' && model.economy.fiscal.taxRevenueSharePct == null) { model.economy.fiscal.taxRevenueSharePct = observation.value; model.economy.fiscal.taxRevenueYear = observation.year; }
      if (field === 'expenditureShare' && model.economy.fiscal.expenditureSharePct == null) { model.economy.fiscal.expenditureSharePct = observation.value; model.economy.fiscal.expenditureYear = observation.year; }
      if (field === 'publicDebtShare' && model.economy.fiscal.publicDebtSharePct == null) { model.economy.fiscal.publicDebtSharePct = observation.value; model.economy.fiscal.publicDebtYear = observation.year; }
      if (field === 'inflation' && model.economy.inflationBaseline == null) { model.economy.inflationBaseline = observation.value; model.economy.inflation = observation.value; model.economy.inflationYear = observation.year; }
      if (field === 'unemployment' && model.economy.unemployment == null) { model.economy.unemployment = observation.value; model.economy.unemploymentYear = observation.year; }
      if (field === 'naturalResourceRents' && model.economy.naturalResourceRentsPct == null) { model.economy.naturalResourceRentsPct = observation.value; model.economy.naturalResourceRentsYear = observation.year; }
      if (field === 'merchandiseExports' && model.trade.merchandiseExports == null) { model.trade.merchandiseExports = observation.value; model.trade.exportsYear = observation.year; }
      if (field === 'merchandiseImports' && model.trade.merchandiseImports == null) { model.trade.merchandiseImports = observation.value; model.trade.importsYear = observation.year; }
    }
    if (model.trade.gdpAnchor == null && model.economy.gdp != null) model.trade.gdpAnchor = model.economy.gdp;
    if (model.population.workingAgeBaseline == null && model.population.total != null && Number.isFinite(model.population.ageDistribution?.workingAgePct)) model.population.workingAgeBaseline = model.population.total * model.population.ageDistribution.workingAgePct / 100;
    if (!model.population.ageDistribution && model.population.baselineAgeDistribution) model.population.ageDistribution = { ...model.population.baselineAgeDistribution };
    if (model.population.workingAgeBaseline == null && model.population.total != null && Number.isFinite(model.population.baselineAgeDistribution?.workingAgePct)) model.population.workingAgeBaseline = model.population.total * model.population.baselineAgeDistribution.workingAgePct / 100;
    if (model.economy.fiscal.treasuryStock == null && Number.isFinite(model.economy.gdp) && model.economy.gdp > 0) model.economy.fiscal.treasuryStock = model.economy.gdp * 0.02;
  }
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Data source returned ${response.status}`);
  return response.json();
}

async function fetchAllIndicatorPages(url) {
  const first = await fetchJson(`${url}&page=1`);
  if (!Array.isArray(first?.[1])) throw new Error('World Bank returned an unexpected indicator response');
  const pageCount = Number(first[0]?.pages) || 1;
  const otherPages = await Promise.all(Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) => fetchJson(`${url}&page=${index + 2}`)));
  return [
    ...first[1],
    ...otherPages.flatMap((page) => Array.isArray(page?.[1]) ? page[1] : [])
  ];
}

export async function loadCountryBaselines(models) {
  const countriesUrl = 'https://api.worldbank.org/v2/country?format=json&per_page=400';
  const wgiFields = new Set(['politicalStability', 'corruptionControl']);
  const wdiCodes = Object.entries(INDICATORS).filter(([field]) => !wgiFields.has(field)).map(([, code]) => code).join(';');
  const wgiCodes = Object.entries(INDICATORS).filter(([field]) => wgiFields.has(field)).map(([, code]) => code).join(';');
  const wdiUrl = `https://api.worldbank.org/v2/country/all/indicator/${wdiCodes}?source=2&date=1990:2024&format=json&per_page=20000`;
  const wgiUrl = `https://api.worldbank.org/v2/country/all/indicator/${wgiCodes}?date=1996:2024&format=json&per_page=20000`;

  const [countryResponse, observations] = await Promise.all([fetchJson(countriesUrl), fetchAllIndicatorPages(wdiUrl)]);
  if (!Array.isArray(countryResponse?.[1])) throw new Error('World Bank returned an unexpected country response');
  const unmatched = mapWorldBankCountries(models, countryResponse[1]);

  // WGI indicators (political stability, corruption) - fetch optionally, fallback gracefully
  let governanceObservations = [];
  try {
    governanceObservations = await fetchAllIndicatorPages(wgiUrl);
  } catch (e) {
    console.warn('WGI indicators unavailable, continuing without governance data:', e.message);
  }

  applyEconomicObservations(models, [...observations, ...governanceObservations]);
  return { unmatched };
}

export function formatNumber(value, maximumFractionDigits = 0) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'No data';
  return new Intl.NumberFormat(undefined, { maximumFractionDigits }).format(value);
}

export function formatUsd(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'No data';
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0, notation: 'compact' }).format(value);
}
