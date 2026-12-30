import { setDiplomaticRelation } from './diplomacy.js?v=14';
import { chargeTreasury } from './economy.js?v=15';
import { damageInfrastructure } from './development.js?v=3';

export const WORLD_EVENT_TYPES = Object.freeze([
  ['global-financial-crisis', 'Global financial crisis'], ['energy-shortage', 'Energy shortage'],
  ['food-shortage', 'Food shortage'], ['natural-disaster', 'Natural disaster'],
  ['political-instability', 'Political instability'], ['trade-disruption', 'Trade disruption'],
  ['refugee-crisis', 'Refugee crisis'], ['pandemic', 'Pandemic scenario'],
  ['technology-breakthrough', 'Technology breakthrough'], ['economic-boom', 'Economic boom'],
  ['diplomatic-crisis', 'Diplomatic crisis']
]);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
function hash32(input) {
  let hash = 2166136261;
  for (const char of String(input)) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  return hash >>> 0;
}
const pairKey = (a, b) => [String(a), String(b)].sort().join(':');

function exposureFor(country, type, isOrigin, eventId) {
  if (type === 'natural-disaster') return isOrigin ? 1 : 0;
  const tradeRatio = Number.isFinite(country.trade?.merchandiseImports) && Number.isFinite(country.economy.gdp) && country.economy.gdp > 0
    ? clamp(country.trade.merchandiseImports / country.economy.gdp, 0, 1) : 0.25;
  const urban = Number.isFinite(country.population.urbanization) ? country.population.urbanization / 100 : 0.5;
  const older = Number.isFinite(country.population.ageDistribution?.olderPct) ? country.population.ageDistribution.olderPct / 100 : 0.15;
  let structuralExposure = 0.25;
  if (['global-financial-crisis', 'trade-disruption', 'energy-shortage', 'food-shortage', 'refugee-crisis'].includes(type)) structuralExposure += tradeRatio * 0.55;
  if (type === 'pandemic') structuralExposure += urban * 0.45 + older * 0.25;
  if (type === 'technology-breakthrough') structuralExposure += (country.economy.fiscal.ministryShares.science || 0) * 0.8;
  if (type === 'political-instability') structuralExposure += (100 - (country.government.stability ?? 50)) / 250;
  const variation = 0.7 + (hash32(`${eventId}|${country.id}`) % 61) / 100;
  return clamp(structuralExposure * variation, 0.08, 1);
}

function scenarioDescription(type, name) {
  return `${name} scenario. Simulated effects vary by national exposure and response capacity; this is not a report of a real-world event.`;
}

export function createScenarioEvent(world, type, originCountryId, simulationMonth) {
  if (!WORLD_EVENT_TYPES.some(([id]) => id === type)) throw new TypeError(`Unknown world event type: ${type}`);
  if (!world.countries[originCountryId]) throw new Error('Choose a valid event origin country');
  const [id, name] = WORLD_EVENT_TYPES.find(([eventId]) => eventId === type);
  const sequence = world.eventState.nextId++;
  const eventId = `evt-${sequence}`;
  const seed = hash32(`${eventId}|${simulationMonth}|${originCountryId}`);
  const severity = 1 + seed % 5;
  const durationMonths = 2 + (seed >>> 4) % 5;
  const expiresMonth = new Date(Date.UTC(Number(simulationMonth.slice(0, 4)), Number(simulationMonth.slice(5, 7)) - 1 + durationMonths - 1, 1)).toISOString().slice(0, 7);
  const affectedCountries = Object.values(world.countries).map((country) => {
    const exposure = exposureFor(country, type, country.id === originCountryId, eventId);
    return exposure > 0 ? { countryId: country.id, exposure, outcomeFactor: 0.65 + (hash32(`${eventId}|outcome|${country.id}`) % 71) / 100 } : null;
  }).filter(Boolean);
  const event = { id: eventId, type, name, description: scenarioDescription(type, name), originCountryId, month: simulationMonth, expiresMonth, durationMonths, severity, status: 'active', source: 'scenario model', affectedCountries };
  world.events.push(event);
  return event;
}

function applyEventConsequences(country, event, affected) {
  const force = event.severity * affected.exposure * affected.outcomeFactor;
  const economy = country.economy;
  if (event.type === 'global-financial-crisis') { economy.eventGrowthImpulsePct -= force * 0.34; economy.eventInflationImpulsePct += force * 0.09; }
  if (event.type === 'energy-shortage') { economy.eventGrowthImpulsePct -= force * 0.2; economy.eventInflationImpulsePct += force * 0.3; }
  if (event.type === 'food-shortage') { economy.eventGrowthImpulsePct -= force * 0.12; economy.eventInflationImpulsePct += force * 0.26; }
  if (event.type === 'natural-disaster') { economy.eventGrowthImpulsePct -= force * 0.4; }
  if (event.type === 'political-instability') { economy.eventGrowthImpulsePct -= force * 0.16; country.government.eventStabilityImpulse += force * 0.5; }
  if (event.type === 'trade-disruption') { economy.eventGrowthImpulsePct -= force * 0.3; economy.eventInflationImpulsePct += force * 0.08; }
  if (event.type === 'refugee-crisis') { economy.eventGrowthImpulsePct -= force * 0.08; country.population.eventMigrationImpulseAnnual += force * 80; }
  if (event.type === 'pandemic') { economy.eventGrowthImpulsePct -= force * 0.24; country.population.eventDeathImpulsePer1000 += force * 0.04; }
  if (event.type === 'technology-breakthrough') { economy.eventGrowthImpulsePct += force * 0.2; }
  if (event.type === 'economic-boom') { economy.eventGrowthImpulsePct += force * 0.28; }
  if (event.type === 'diplomatic-crisis') {
    economy.eventGrowthImpulsePct -= force * 0.08;
    const counterpartId = country.diplomacy.relations[event.originCountryId] === undefined ? null : event.originCountryId;
    if (counterpartId && country.id !== counterpartId) {
      const current = country.diplomacy.relations[counterpartId];
      setDiplomaticRelation(affected.world, country.id, counterpartId, current - force * 0.2);
    }
  }
  country.security.eventThreat = clamp(country.security.eventThreat + force * 2, 0, 100);
}

function refreshEventImpacts(world, simulationMonth) {
  for (const country of Object.values(world.countries)) {
    country.economy.eventGrowthImpulsePct = 0;
    country.economy.eventInflationImpulsePct = 0;
    country.population.eventMigrationImpulseAnnual = 0;
    country.population.eventDeathImpulsePer1000 = 0;
    country.government.eventStabilityImpulse = 0;
    country.security.eventThreat = 0;
  }
  for (const event of world.events) {
    if (event.status === 'active' && event.expiresMonth < simulationMonth) {
      event.status = 'ended';
      event.endedMonth = simulationMonth;
    }
    if (event.status !== 'active' || event.month > simulationMonth || event.expiresMonth < simulationMonth) continue;
    for (const affected of event.affectedCountries || []) {
      const country = world.countries[affected.countryId];
      if (country) applyEventConsequences(country, event, { ...affected, world });
    }
  }
  if (world.events.length > 200) {
    const inactive = world.events.filter((event) => event.status !== 'active');
    while (world.events.length > 200 && inactive.length) world.events.splice(world.events.indexOf(inactive.shift()), 1);
  }
}

function monthlyScenario(world, simulationMonth) {
  const ids = Object.keys(world.countries).sort();
  if (!ids.length || hash32(`${ids.join(',')}|${simulationMonth}|world-events`) % 100 >= 18) return null;
  const source = Object.values(world.countries).filter((country) => Number.isFinite(country.economy.growth) && country.economy.growth < -4)
    .sort((a, b) => a.economy.growth - b.economy.growth || String(a.id).localeCompare(String(b.id)))[0];
  const seed = hash32(`${simulationMonth}|world-event-type`);
  const type = source ? 'global-financial-crisis' : WORLD_EVENT_TYPES[seed % WORLD_EVENT_TYPES.length][0];
  const originId = source?.id || ids[hash32(`${simulationMonth}|world-event-origin`) % ids.length];
  return createScenarioEvent(world, type, originId, simulationMonth);
}

const CRISIS_RESPONSES = Object.freeze({
  'global-financial-crisis': [
    { id: 'liquidity', label: 'Provide emergency liquidity', cost: 0.0015, chance: 78, success: { growth: 0.35, stability: 1.5 }, failure: { growth: -0.3, stability: -1 } },
    { id: 'restraint', label: 'Protect the budget', cost: 0, chance: 67, success: { stability: 0.5 }, failure: { growth: -0.25, stability: -1.5 } }
  ],
  'energy-shortage': [
    { id: 'imports', label: 'Secure emergency energy imports', cost: 0.001, chance: 80, success: { growth: 0.25, inflation: -0.25, stability: 0.5 }, failure: { inflation: 0.3, stability: -1 } },
    { id: 'rationing', label: 'Introduce temporary rationing', cost: 0, chance: 72, success: { inflation: -0.15 }, failure: { growth: -0.2, stability: -1.5 } }
  ],
  'food-shortage': [
    { id: 'relief', label: 'Fund emergency food relief', cost: 0.001, chance: 82, success: { stability: 1.5, approval: 2 }, failure: { inflation: 0.25, approval: -1 } },
    { id: 'controls', label: 'Apply temporary price controls', cost: 0, chance: 62, success: { inflation: -0.2, approval: 1 }, failure: { growth: -0.3, stability: -1 } }
  ],
  'natural-disaster': [
    { id: 'rebuild', label: 'Launch a reconstruction fund', cost: 0.0015, chance: 78, success: { growth: 0.35, stability: 1 }, failure: { growth: -0.35, stability: -1 } },
    { id: 'relief', label: 'Prioritize emergency relief', cost: 0.0005, chance: 85, success: { stability: 1.5, approval: 2 }, failure: { stability: -1 } }
  ],
  'political-instability': [
    { id: 'dialogue', label: 'Open a national dialogue', cost: 0.0002, chance: 70, success: { stability: 2, approval: 2 }, failure: { stability: -2, approval: -2 } },
    { id: 'security', label: 'Deploy additional security forces', cost: 0.0004, chance: 76, success: { stability: 0.5, approval: -1 }, failure: { stability: -2, approval: -2 } }
  ],
  'trade-disruption': [
    { id: 'diversify', label: 'Diversify supply routes', cost: 0.0007, chance: 75, success: { growth: 0.3, inflation: -0.1 }, failure: { growth: -0.25 } },
    { id: 'retaliate', label: 'Use temporary trade restrictions', cost: 0, chance: 62, success: { stability: 0.5 }, failure: { growth: -0.3, inflation: 0.2 } }
  ],
  'refugee-crisis': [
    { id: 'support', label: 'Fund regional humanitarian support', cost: 0.0007, chance: 82, success: { stability: 1, approval: 1 }, failure: { stability: -1 } },
    { id: 'capacity', label: 'Expand border and reception capacity', cost: 0.0004, chance: 74, success: { stability: 0.5 }, failure: { approval: -1, stability: -1 } }
  ],
  pandemic: [
    { id: 'health', label: 'Fund emergency health services', cost: 0.001, chance: 78, success: { growth: 0.15, stability: 1.5 }, failure: { growth: -0.3, stability: -1 } },
    { id: 'containment', label: 'Use targeted containment measures', cost: 0.0003, chance: 73, success: { stability: 1 }, failure: { growth: -0.35, approval: -1 } }
  ],
  'technology-breakthrough': [
    { id: 'research', label: 'Invest in domestic research', cost: 0.0007, chance: 76, success: { growth: 0.45, approval: 0.5 }, failure: { growth: -0.1 } },
    { id: 'adopt', label: 'Adopt the technology quickly', cost: 0.0003, chance: 82, success: { growth: 0.25 }, failure: { growth: -0.15 } }
  ],
  'economic-boom': [
    { id: 'invest', label: 'Reinvest the windfall', cost: 0.0005, chance: 78, success: { growth: 0.4 }, failure: { growth: -0.1 } },
    { id: 'reserve', label: 'Save the temporary surplus', cost: 0, chance: 90, success: { stability: 0.5 }, failure: { stability: -0.5 } }
  ],
  'diplomatic-crisis': [
    { id: 'mediate', label: 'Request international mediation', cost: 0.0002, chance: 76, success: { stability: 0.5, approval: 1 }, failure: { stability: -1 } },
    { id: 'sanctions', label: 'Prepare targeted countermeasures', cost: 0.0003, chance: 66, success: { stability: 0.5 }, failure: { growth: -0.2, stability: -0.5 } }
  ]
});

function addMonths(month, count) {
  const [year, part] = month.split('-').map(Number);
  return new Date(Date.UTC(year, part - 1 + count, 1)).toISOString().slice(0, 7);
}

export function getPlayerCrises(world, includeResolved = false) {
  const playerId = world?.mission?.playerCountryId;
  if (!playerId || !world?.crises) return [];
  if (includeResolved) return world.crises.filter(c => c.countryId === playerId);
  return world.crises.filter(c => c.countryId === playerId && c.status === 'pending');
}

export function getActiveCrises(world) {
  return (world?.crises || []).filter(c => c.status === 'pending');
}

export function getResolvedCrises(world, limit = 10) {
  return (world?.crises || [])
    .filter(c => c.countryId && c.status !== 'pending')
    .sort((a, b) => (b.resolvedMonth || '').localeCompare(a.resolvedMonth || ''))
    .slice(0, limit);
}

export function getPlayerCrisisCount(world) {
  const playerId = world?.mission?.playerCountryId;
  if (!playerId || !world?.crises) return { pending: 0, resolved: 0, total: 0 };
  const pending = world.crises.filter(c => c.countryId === playerId && c.status === 'pending').length;
  const resolved = world.crises.filter(c => c.countryId === playerId && c.status !== 'pending').length;
  return { pending, resolved, total: pending + resolved };
}

function openPlayerCrisis(world, event) {
  const countryId = world.mission?.playerCountryId;
  if (!countryId || !event.affectedCountries?.some((affected) => affected.countryId === countryId)) return null;
  const options = CRISIS_RESPONSES[event.type];
  if (!options) return null;
  const crisis = {
    id: `crisis-${event.id}`, eventId: event.id, countryId, title: event.name,
    description: event.description, createdMonth: event.month, deadlineMonth: addMonths(event.month, 2),
    severity: event.severity, status: 'pending', options: options.map((option) => ({ ...option }))
  };
  world.crises.push(crisis);
  return crisis;
}

function applyCrisisEffects(country, effects) {
  if (Number.isFinite(effects.growth)) {
    const economy = country.economy;
    if (Number.isFinite(economy.growthBaseline)) economy.growthBaseline += effects.growth;
    if (Number.isFinite(economy.growth)) economy.growth += effects.growth;
  }
  if (Number.isFinite(effects.inflation) && Number.isFinite(country.economy.inflation)) country.economy.inflation = clamp(country.economy.inflation + effects.inflation, -20, 200);
  if (Number.isFinite(effects.stability)) country.government.stability = clamp((country.government.stability ?? 50) + effects.stability, 0, 100);
  if (Number.isFinite(effects.approval)) country.government.approval = clamp((country.government.approval ?? 50) + effects.approval, 0, 100);
}

export function answerPlayerCrisis(world, crisisId, responseId, simulationMonth) {
  const crisis = world.crises?.find((item) => item.id === crisisId && item.status === 'pending');
  if (!crisis) return { accepted: false, reason: 'This crisis is no longer awaiting a decision.' };
  if (simulationMonth > crisis.deadlineMonth) return { accepted: false, reason: 'The response deadline has passed.' };
  const country = world.countries[crisis.countryId];
  const response = crisis.options.find((item) => item.id === responseId);
  if (!country || !response) return { accepted: false, reason: 'The selected response is unavailable.' };
  if (response.cost > 0 && (!Number.isFinite(country.economy.gdp) || !Number.isFinite(country.economy.fiscal.taxRevenueSharePct))) return { accepted: false, reason: 'This response needs a complete GDP and fiscal baseline. Choose the no-cost response.' };
  const cost = Number.isFinite(country.economy.gdp) ? country.economy.gdp * response.cost : 0;
  if (cost > 0) chargeTreasury(country, cost);
  const success = hash32(`${crisis.id}|${response.id}|response`) % 100 < response.chance;
  applyCrisisEffects(country, success ? response.success : response.failure);
  crisis.status = success ? 'resolved' : 'failed';
  crisis.responseId = response.id;
  crisis.responseLabel = response.label;
  crisis.resolvedMonth = simulationMonth;
  crisis.success = success;
  crisis.cost = cost;
  crisis.outcome = success ? 'The response contained the crisis.' : 'The response failed and the crisis worsened.';
  return { accepted: true, success, crisis, cost, chance: response.chance };
}

function escalateExpiredCrises(world, simulationMonth) {
  for (const crisis of world.crises || []) {
    if (crisis.status !== 'pending' || crisis.deadlineMonth >= simulationMonth) continue;
    const country = world.countries[crisis.countryId];
    if (country) applyCrisisEffects(country, { growth: -0.35 * crisis.severity, stability: -1.5 * crisis.severity, approval: -crisis.severity });
    crisis.status = 'escalated';
    crisis.resolvedMonth = simulationMonth;
    crisis.outcome = 'No response before the deadline. The crisis escalated.';
  }
}

export function advanceWorldEventsMonth(world, simulationMonth) {
  if (world.eventState.lastUpdatedMonth === simulationMonth) return [];
  world.eventState.lastUpdatedMonth = simulationMonth;
  const previous = world.events.length;
  monthlyScenario(world, simulationMonth);
  const created = world.events.slice(previous);
  for (const event of created) {
    openPlayerCrisis(world, event);
    if (event.type === 'natural-disaster') damageInfrastructure(world, event.originCountryId, event.severity, simulationMonth, 'natural disaster');
  }
  escalateExpiredCrises(world, simulationMonth);
  refreshEventImpacts(world, simulationMonth);
  return world.events.slice(previous);
}

export function advanceWorldEventsRange(world, previousDate, currentDate) {
  const date = new Date(`${previousDate}T00:00:00.000Z`);
  const stop = new Date(`${currentDate}T00:00:00.000Z`);
  const updates = [];
  while (date < stop) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDate() === 1) updates.push(...advanceWorldEventsMonth(world, date.toISOString().slice(0, 7)));
  }
  return updates;
}

export function refreshWorldEventEffects(world, simulationMonth) {
  refreshEventImpacts(world, simulationMonth);
}
