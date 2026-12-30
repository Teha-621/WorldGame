const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function updatePopulationPolicy(country, key, value) {
  if (!Number.isFinite(value)) throw new TypeError('Population policy must be a finite number');
  if (!['migrationPolicyPct', 'familyPolicyPct'].includes(key)) throw new TypeError(`Unknown population policy: ${key}`);
  country.population[key] = clamp(value, -100, 100);
  return country.population[key];
}

export function initializePopulationGroups(population) {
  if (population.total == null || !Number.isFinite(population.total) || !population.ageDistribution) return null;
  const { childrenPct, workingAgePct, olderPct } = population.ageDistribution;
  if (![childrenPct, workingAgePct, olderPct].every(Number.isFinite)) return null;
  const shares = [childrenPct, workingAgePct, olderPct];
  const sum = shares.reduce((total, share) => total + share, 0);
  if (sum <= 0) return null;
  population.ageDistribution.childrenCount = population.total * childrenPct / sum;
  population.ageDistribution.workingAgeCount = population.total * workingAgePct / sum;
  population.ageDistribution.olderCount = population.total * olderPct / sum;
  population.workingAgeBaseline ??= population.ageDistribution.workingAgeCount;
  return population.ageDistribution;
}

/**
 * Causal migration pressure derived from live country conditions. Only active
 * once real economic/security observations exist, so synthetic test fixtures
 * without baselines keep their observed migration flows.
 */
export function causalMigrationFactors(country, world, populationTotal) {
  const total = Number(populationTotal) || 0;
  if (!(total > 0)) return { total: 0, factors: {} };
  const eco = country.economy || {};
  const gov = country.government || {};
  const hasBaseline = Number.isFinite(eco.unemployment) || Number.isFinite(eco.inflation) || Number.isFinite(eco.gdpPerCapita);
  if (!hasBaseline) return { total: 0, factors: {} };
  const factors = {};
  let annualRate = 0;
  if (Number.isFinite(eco.unemployment)) {
    const gap = Math.max(0, eco.unemployment - 6);
    if (gap > 0) { factors.unemployment = -Math.min(0.012, gap / 100 * 0.35); annualRate += factors.unemployment; }
    else if (eco.unemployment < 4) { factors.laborDemand = 0.0008 + (4 - eco.unemployment) * 0.0004; annualRate += factors.laborDemand; }
  }
  if (Number.isFinite(eco.inflation) && eco.inflation > 10) {
    factors.inflation = -Math.min(0.01, (eco.inflation - 10) / 100 * 0.12);
    annualRate += factors.inflation;
  }
  if (Number.isFinite(eco.gdpPerCapita)) {
    if (eco.gdpPerCapita < 2500) { factors.livingConditions = -Math.min(0.008, (2500 - eco.gdpPerCapita) / 2500 * 0.006); annualRate += factors.livingConditions; }
    else if (eco.gdpPerCapita > 28000) { factors.livingConditions = Math.min(0.004, Math.log10(eco.gdpPerCapita / 28000 + 1) * 0.006); annualRate += factors.livingConditions; }
  }
  if (Number.isFinite(gov.stability) && gov.stability < 40) {
    factors.politicalInstability = -Math.min(0.015, (40 - gov.stability) / 100 * 0.04);
    annualRate += factors.politicalInstability;
  }
  const atWar = String(country.security?.conflictStatus || 'peace') !== 'peace';
  const conflictActive = atWar || (world?.conflicts || []).some((c) => c.status === 'active' && (c.countryIds || []).some((id) => String(id) === String(country.id)));
  if (conflictActive) {
    factors.conflict = -0.008;
    annualRate += factors.conflict;
  }
  if (Number.isFinite(country.development?.healthcare) && country.development.healthcare < 35) {
    factors.healthcare = -Math.min(0.003, (35 - country.development.healthcare) / 100 * 0.01);
    annualRate += factors.healthcare;
  }
  const bounded = clamp(annualRate, -0.035, 0.02);
  return { total: total * bounded / 12, factors };
}

export function advancePopulationMonth(country, simulationMonth, world = null, options = {}) {
  const population = country.population;
  if (![population.total, population.birthRatePer1000, population.deathRatePer1000].every(Number.isFinite) || population.total <= 0) {
    population.workforceGrowthImpulsePct = 0;
    return { advanced: false, reason: 'Missing population, birth-rate, or death-rate baseline' };
  }
  initializePopulationGroups(population);
  const priorTotal = population.total;
  const priorWorkforce = population.workforce;
  const familyEffect = (population.familyPolicyPct || 0) * 0.01;
  const healthCapacity = country.development?.policyOutcomes?.healthCapacity || 0;
  const birthRate = Math.max(0, population.birthRatePer1000 + familyEffect);
  const deathRate = Math.max(0.1, population.deathRatePer1000 - healthCapacity * 0.005 + (population.eventDeathImpulsePer1000 || 0));
  const births = priorTotal * birthRate / 1000 / 12;
  const deaths = priorTotal * deathRate / 1000 / 12;
  const observedMigration = (Number.isFinite(population.netMigrationAnnual) ? population.netMigrationAnnual : 0) / 12 + (population.eventMigrationImpulseAnnual || 0) / 12;
  // The policy impulse is an explicit scenario assumption: +/-0.5% of population annually at the slider limits.
  const policyMigration = priorTotal * (population.migrationPolicyPct || 0) / 100 * 0.005 / 12;
  const causal = options.causal === false ? { total: 0, factors: {} } : causalMigrationFactors(country, world, priorTotal);
  const migration = observedMigration + policyMigration + causal.total;
  population.causalMigrationFactors = causal.factors;
  const nextTotal = Math.max(1, priorTotal + births - deaths + migration);
  population.monthlyBirths = births;
  population.monthlyDeaths = deaths;
  population.monthlyNetMigration = migration;
  population.monthlyObservedMigration = observedMigration;
  population.monthlyCausalMigration = causal.total;
  population.total = nextTotal;
  population.growth = ((nextTotal / priorTotal) ** 12 - 1) * 100;

  const groups = population.ageDistribution;
  if (groups && [groups.childrenCount, groups.workingAgeCount, groups.olderCount].every(Number.isFinite)) {
    const ageOut = groups.childrenCount / 180;
    const seniorOut = groups.workingAgeCount / 600;
    const childShare = groups.childrenCount / priorTotal;
    const workingShare = groups.workingAgeCount / priorTotal;
    const olderShare = groups.olderCount / priorTotal;
    groups.childrenCount = Math.max(0, groups.childrenCount + births - ageOut - deaths * childShare + migration * childShare);
    groups.workingAgeCount = Math.max(0, groups.workingAgeCount + ageOut - seniorOut - deaths * workingShare + migration * workingShare);
    groups.olderCount = Math.max(0, groups.olderCount + seniorOut - deaths * olderShare + migration * olderShare);
    const groupTotal = groups.childrenCount + groups.workingAgeCount + groups.olderCount;
    if (groupTotal > 0) {
      groups.childrenCount *= nextTotal / groupTotal;
      groups.workingAgeCount *= nextTotal / groupTotal;
      groups.olderCount *= nextTotal / groupTotal;
    } else {
      const baseline = population.baselineAgeDistribution || { childrenPct: 20, workingAgePct: 65, olderPct: 15 };
      const shareTotal = baseline.childrenPct + baseline.workingAgePct + baseline.olderPct;
      groups.childrenCount = nextTotal * baseline.childrenPct / shareTotal;
      groups.workingAgeCount = nextTotal * baseline.workingAgePct / shareTotal;
      groups.olderCount = nextTotal * baseline.olderPct / shareTotal;
    }
    groups.childrenPct = groups.childrenCount / nextTotal * 100;
    groups.workingAgePct = groups.workingAgeCount / nextTotal * 100;
    groups.olderPct = groups.olderCount / nextTotal * 100;
  }
  if (Number.isFinite(priorWorkforce) && priorWorkforce > 0 && Number.isFinite(population.workforceBaseline) && Number.isFinite(population.workingAgeBaseline) && population.workingAgeBaseline > 0) {
    const currentWorking = groups?.workingAgeCount;
    if (Number.isFinite(currentWorking)) {
      population.workforce = population.workforceBaseline * currentWorking / population.workingAgeBaseline;
      population.workforceGrowthImpulsePct = clamp(((population.workforce / priorWorkforce) ** 12 - 1) * 100, -5, 5);
    } else population.workforceGrowthImpulsePct = 0;
  } else population.workforceGrowthImpulsePct = 0;
  population.lastSimulatedMonth = simulationMonth;
  return { advanced: true, births, deaths, netMigration: migration, growthPct: population.growth, workforceGrowthImpulsePct: population.workforceGrowthImpulsePct };
}

export function advanceWorldPopulationRange(worldState, previousDate, currentDate) {
  const date = new Date(`${previousDate}T00:00:00.000Z`);
  const stop = new Date(`${currentDate}T00:00:00.000Z`);
  const updates = [];
  while (date < stop) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDate() === 1) {
      const month = date.toISOString().slice(0, 7);
      for (const country of Object.values(worldState.countries)) updates.push({ countryId: country.id, ...advancePopulationMonth(country, month, worldState) });
    }
  }
  return updates;
}
