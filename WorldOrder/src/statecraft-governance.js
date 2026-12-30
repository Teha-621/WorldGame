import {
  MINISTRY_DEFS, AUTHORITY_MODELS, NAME_POOLS, REGION_NAME_POOL, LEGACY_GROUPS
} from './statecraft-data.js?v=1';
import {
  clamp, round, hash32, seeded, monthIndex, addMonths, diffMonths, currentMonth,
  resolveCountry, countryName, countryIso3, countryRegion, getCountryProfile, determineSystemId
} from './statecraft-utils.js?v=2';
import { MINISTRIES, calculateMonthlyBudget, chargeTreasury } from './economy.js?v=15';
import {
  ensureInternalSecurityState, pendingIncidentsForCountry, getAvailableOptions,
  getEligibleResponders, respondToIncident, canAuthorizeExceptional
} from './national-security.js?v=1';
import { parliamentaryVoteForProposal } from './politics.js?v=19';

export const CABINET_PRIORITIES = Object.freeze([
  'Economic growth', 'Fiscal stability', 'Public health', 'Education & skills', 'Energy security',
  'Climate resilience', 'Internal security', 'Social cohesion', 'Infrastructure', 'Innovation'
]);

const LEGACY_SPLITS = Object.freeze({
  defense: { defense: 1 },
  education: { education: 1 },
  healthcare: { health: 1 },
  infrastructure: { infrastructure: 1 },
  transportation: { transport: 1 },
  energy: { energy: 0.85, environment: 0.15 },
  agriculture: { agriculture: 1 },
  science: { science: 1 },
  welfare: {
    finance: 0.15, economy: 0.15, 'foreign-affairs': 0.12, 'internal-affairs': 0.12,
    justice: 0.1, migration: 0.12, culture: 0.14, tourism: 0.1
  }
});

const RESPONSIBILITIES = Object.freeze({
  finance: ['prepare the national budget', 'manage public debt and treasury', 'oversee tax administration'],
  economy: ['industrial and trade policy', 'business and investment climate', 'competition and consumer policy'],
  'foreign-affairs': ['bilateral and multilateral diplomacy', 'treaty negotiation', 'consular services'],
  defense: ['armed forces readiness', 'defense procurement and modernization', 'alliance commitments'],
  'internal-affairs': ['civilian policing and public order', 'border and civil emergency coordination', 'police accountability'],
  justice: ['court administration and prosecutorial policy', 'legislative drafting', 'rule-of-law reform'],
  education: ['schools, universities and vocational training', 'teacher workforce', 'education quality and access'],
  health: ['hospitals and primary care', 'public health and epidemic preparedness', 'medical workforce'],
  energy: ['electricity and fuel security', 'grid and generation infrastructure', 'energy transition'],
  infrastructure: ['regional development and public works', 'water and digital infrastructure', 'project delivery'],
  environment: ['pollution control and water management', 'climate adaptation and disaster prevention', 'ecosystem restoration'],
  agriculture: ['food security and farm incomes', 'irrigation and rural development', 'agricultural trade'],
  transport: ['roads, rail, ports and airports', 'road safety', 'logistics connectivity'],
  science: ['research funding and universities', 'innovation and technology policy', 'international research partnerships'],
  tourism: ['visitor promotion and visa facilitation', 'accommodation and attractions', 'air connectivity'],
  culture: ['cultural exports and language', 'heritage and museums', 'international cultural exchanges'],
  migration: ['immigration, asylum and refugee reception', 'labor migration and integration', 'humanitarian assistance']
});

const PRIORITY_BY_DOMAIN = Object.freeze({
  environment: (profile) => profile.waterStress > 60 ? 'Water resilience' : profile.climateRisk > 55 ? 'Disaster prevention' : 'Pollution control',
  energy: (profile) => profile.energyDependency > 60 ? 'Energy security' : 'Renewable transition',
  health: () => 'Primary care access',
  education: () => 'Teacher quality',
  finance: (country) => (country.economy?.fiscal?.publicDebtSharePct || 0) > 75 ? 'Debt sustainability' : 'Budget transparency',
  defense: () => 'Readiness & maintenance',
  science: () => 'Research funding',
  migration: () => 'Reception capacity',
  tourism: () => 'Visitor connectivity',
  culture: () => 'Cultural exports',
  media: () => 'Media literacy & public information',
  judiciary: () => 'Rule of law',
  interior: () => 'Public order'
});

let effectExecutor = null;
export function setStatecraftEffectExecutor(fn) {
  effectExecutor = typeof fn === 'function' ? fn : null;
}

export function createExpansionState() {
  return {
    version: 1,
    governance: { proposals: [], meetings: [], history: [], nextProposalId: 1, nextMeetingId: 1, lastUpdatedMonth: null },
    trade: { offers: [], contracts: [], nextOfferId: 1, nextContractId: 1, lastUpdatedMonth: null },
    markets: {},
    investment: { proposals: [], projects: [], nextProposalId: 1, nextProjectId: 1, lastUpdatedMonth: null },
    centralBanks: {},
    climateAgreements: [],
    nextId: 1,
    lastUpdatedMonth: null
  };
}

export function ensureExpansionState(world) {
  if (!world) return null;
  if (!world.expansion || typeof world.expansion !== 'object') world.expansion = createExpansionState();
  const e = world.expansion;
  e.governance ||= { proposals: [], meetings: [], history: [], nextProposalId: 1, nextMeetingId: 1, lastUpdatedMonth: null };
  for (const key of ['proposals', 'meetings', 'history']) if (!Array.isArray(e.governance[key])) e.governance[key] = [];
  if (!Number.isInteger(e.governance.nextProposalId) || e.governance.nextProposalId < 1) e.governance.nextProposalId = 1;
  if (!Number.isInteger(e.governance.nextMeetingId) || e.governance.nextMeetingId < 1) e.governance.nextMeetingId = 1;
  e.governance.lastUpdatedMonth ??= null;
  e.trade ||= { offers: [], contracts: [], nextOfferId: 1, nextContractId: 1, lastUpdatedMonth: null };
  for (const key of ['offers', 'contracts']) if (!Array.isArray(e.trade[key])) e.trade[key] = [];
  for (const key of ['nextOfferId', 'nextContractId']) if (!Number.isInteger(e.trade[key]) || e.trade[key] < 1) e.trade[key] = 1;
  e.trade.lastUpdatedMonth ??= null;
  e.markets ||= {};
  e.investment ||= { proposals: [], projects: [], nextProposalId: 1, nextProjectId: 1, lastUpdatedMonth: null };
  for (const key of ['proposals', 'projects']) if (!Array.isArray(e.investment[key])) e.investment[key] = [];
  for (const key of ['nextProposalId', 'nextProjectId']) if (!Number.isInteger(e.investment[key]) || e.investment[key] < 1) e.investment[key] = 1;
  e.investment.lastUpdatedMonth ??= null;
  e.centralBanks ||= {};
  if (!Array.isArray(e.climateAgreements)) e.climateAgreements = [];
  if (!Number.isInteger(e.nextId) || e.nextId < 1) e.nextId = 1;
  e.lastUpdatedMonth ??= null;
  return e;
}

export function nextExpansionId(world, prefix) {
  const e = ensureExpansionState(world);
  return `${prefix}-${e.nextId++}`;
}

export function buildAuthority(country) {
  const systemId = determineSystemId(country);
  const model = AUTHORITY_MODELS[systemId] || AUTHORITY_MODELS.other;
  return {
    ...model,
    systemId: model.id,
    systemLabel: model.label,
    playerTitle: model.playerRole,
    canSetBudget: true,
    canProposeLegislation: true,
    canRequestReports: true,
    canOverruleMinisters: model.canOverrule,
    canAuthorizeSpecialUnits: model.specialUnitAuthorization !== 'prohibited',
    centralBankControl: model.canDirectCentralBank ? 'government direction permitted by statute' : 'independent monetary authority',
    countryId: String(country.id)
  };
}

export function getAuthority(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return AUTHORITY_MODELS.other;
  const state = ensureStatecraft(world, country);
  const fresh = buildAuthority(country);
  if (!state.authority || state.authority.systemId !== fresh.systemId) state.authority = fresh;
  return state.authority;
}

function splitLegacyShares(legacyShares = {}) {
  const result = Object.fromEntries(MINISTRY_DEFS.map((def) => [def.id, 0]));
  for (const def of MINISTRY_DEFS) {
    const legacyKey = def.legacyGroup;
    const legacyValue = Math.max(0, Number(legacyShares[legacyKey]) || 0);
    const split = LEGACY_SPLITS[legacyKey] || {};
    result[def.id] = legacyValue * (split[def.id] ?? 0);
  }
  const total = Object.values(result).reduce((sum, value) => sum + value, 0);
  if (total <= 0) for (const def of MINISTRY_DEFS) result[def.id] = 1 / MINISTRY_DEFS.length;
  else for (const key of Object.keys(result)) result[key] /= total;
  return result;
}

export function syncLegacySharesFromCabinet(country) {
  const state = country?.statecraft;
  const fiscal = country?.economy?.fiscal;
  if (!state || !fiscal?.ministryShares) return;
  const shares = Object.fromEntries(MINISTRIES.map(([key]) => [key, 0]));
  let total = 0;
  for (const def of MINISTRY_DEFS) {
    const share = Math.max(0, Number(state.ministries.find((m) => m.ministryId === def.id)?.budgetShare) || 0);
    shares[def.legacyGroup] = (shares[def.legacyGroup] || 0) + share;
    total += share;
  }
  const norm = total > 0 ? total : 1;
  for (const key of Object.keys(shares)) shares[key] = shares[key] / norm;
  fiscal.ministryShares = shares;
}

export function reconcileCabinetWithLegacy(country) {
  const state = country?.statecraft;
  const legacy = country?.economy?.fiscal?.ministryShares;
  if (!state || !legacy) return;
  const byId = new Map(state.ministries.map((m) => [m.ministryId, m]));
  for (const [legacyKey, groupIds] of Object.entries(LEGACY_GROUPS)) {
    const group = groupIds.map((id) => byId.get(id)).filter(Boolean);
    if (!group.length) continue;
    const target = Math.max(0, Number(legacy[legacyKey]) || 0);
    const current = group.reduce((sum, m) => sum + Math.max(0, Number(m.budgetShare) || 0), 0);
    if (Math.abs(current - target) < 1e-7) continue;
    if (current <= 1e-9) {
      for (const m of group) m.budgetShare = target / group.length;
    } else {
      for (const m of group) m.budgetShare = Math.max(0, m.budgetShare) * target / current;
    }
  }
  const total = state.ministries.reduce((sum, m) => sum + Math.max(0, m.budgetShare), 0);
  if (total > 0 && Math.abs(total - 1) > 1e-6) {
    for (const m of state.ministries) m.budgetShare /= total;
  } else if (total <= 0) {
    for (const m of state.ministries) m.budgetShare = 1 / state.ministries.length;
  }
}

function namePoolFor(country) {
  const region = countryRegion(country);
  const key = REGION_NAME_POOL[region] || 'west';
  return NAME_POOLS[key] || NAME_POOLS.west;
}

function fictionalName(country, ministryId, index = 0) {
  const pool = namePoolFor(country);
  const first = pool.first[hash32(`${country.id}|${ministryId}|${index}|first`) % pool.first.length];
  const last = pool.last[hash32(`${country.id}|${ministryId}|${index}|last`) % pool.last.length];
  return `${first} ${last}`;
}

function partyContext(country, authority) {
  const parties = Array.isArray(country.government?.parties) ? country.government.parties.filter((p) => p && p.name) : [];
  const coalition = Array.isArray(country.government?.coalitionPartyIds) ? country.government.coalitionPartyIds : [];
  const coalitionParties = parties.filter((p) => coalition.length === 0 || coalition.includes(p.id) || coalition.includes(String(p.id)));
  if (coalitionParties.length) {
    return coalitionParties.map((p) => ({ partyId: String(p.id), partyName: p.name, affiliation: `${p.name}${p.ideology ? ` · ${p.ideology}` : ''}` }));
  }
  if (parties.length) {
    return parties.map((p) => ({ partyId: String(p.id), partyName: p.name, affiliation: `${p.name}${p.ideology ? ` · ${p.ideology}` : ''}` }));
  }
  if (authority.systemId === 'single-party') return [{ partyId: null, partyName: 'Ruling party', affiliation: 'Ruling party appointee' }];
  if (authority.systemId === 'military') return [{ partyId: null, partyName: 'Armed forces', affiliation: 'Military council appointee' }];
  if (authority.systemId === 'absolute-monarchy' || authority.systemId === 'constitutional-monarchy') return [{ partyId: null, partyName: 'Crown / technocratic', affiliation: 'Non-partisan ministerial appointee' }];
  return [{ partyId: null, partyName: 'Non-partisan', affiliation: 'Technocratic / non-partisan appointee' }];
}

function choosePriorities(def, profile, country, authority, seed) {
  const top = PRIORITY_BY_DOMAIN[def.domain]?.(profile, country);
  const pool = def.priorityPool || [];
  const priorities = [];
  if (top) priorities.push(top);
  let cursor = hash32(`${seed}|${def.id}`) % Math.max(1, pool.length);
  for (let i = 0; i < pool.length && priorities.length < 3; i += 1) {
    const item = pool[(cursor + i) % pool.length];
    if (!priorities.includes(item)) priorities.push(item);
  }
  if (!priorities.length) priorities.push('Core ministerial delivery');
  return priorities;
}

function domainBaselineScore(def, profile, country) {
  const map = {
    finance: 100 - profile.corruption * 0.4,
    economy: profile.industry * 0.7 + (100 - profile.corruption) * 0.3,
    'foreign-affairs': 45 + profile.softPower * 0.4,
    defense: 38 + profile.defenseIndustry * 0.35 + (100 - profile.corruption) * 0.15,
    'internal-affairs': 50 - profile.corruption * 0.2 + (country.government?.stability ?? 50) * 0.2,
    justice: profile.judicialIndependence * 0.6 + (100 - profile.corruption) * 0.4,
    education: profile.education * 0.7 + (country.development?.policyOutcomes?.humanCapital || 0) * 0.3,
    health: profile.healthcare * 0.65 + (country.development?.policyOutcomes?.healthCapacity || 0) * 0.35,
    energy: 100 - profile.energyDependency * 0.45,
    infrastructure: profile.infrastructure * 0.7 + (country.development?.policyOutcomes?.infrastructure || 0) * 0.3,
    environment: 100 - profile.climateRisk * 0.35 - profile.waterStress * 0.25,
    agriculture: 60 + (profile.specialization.has('agricultural-products') ? 10 : 0),
    transport: profile.infrastructure * 0.65,
    science: profile.researchCapacity * 0.8,
    tourism: Math.min(90, 35 + profile.tourismArrivalsM * 0.9),
    culture: profile.softPower * 0.7 + profile.mediaFreedom * 0.2,
    migration: 52 + (100 - profile.corruption) * 0.15
  };
  return map[def.id] ?? 55;
}

function buildMinister(country, def, context) {
  const { authority, profile, share, now, parties, seed } = context;
  const party = parties[hash32(`${seed}|${def.id}|party`) % parties.length] || parties[0];
  const priorities = choosePriorities(def, profile, country, authority, seed);
  const base = clamp(domainBaselineScore(def, profile, country) + seeded(`${seed}|${def.id}|score`, -7, 7), 18, 92);
  const appointedMonth = addMonths(now, -Math.floor(seeded(`${seed}|${def.id}|tenure`, 0, 18)));
  const minister = {
    id: `min-${country.id}-${def.id}`,
    countryId: String(country.id),
    countryName: countryName(country),
    ministryId: def.id,
    ministryName: def.name,
    title: `Minister of ${def.name}`,
    name: fictionalName(country, def.id, 0),
    partyId: party?.partyId ?? null,
    partyName: party?.partyName ?? 'Non-partisan',
    affiliation: party?.affiliation ?? 'Non-partisan appointee',
    appointedMonth,
    appointedBy: authority.playerTitle,
    responsibilities: [...(RESPONSIBILITIES[def.id] || ['administer the ministry portfolio'])],
    priorities,
    priority: priorities[0],
    budgetShare: share,
    spendingLimitPct: null,
    delegatedRoutine: true,
    delegatedMajor: false,
    performance: {
      delivery: round(base),
      publicApproval: round(clamp(42 + seeded(`${seed}|${def.id}|approval`, -12, 18) + (country.government?.approval ?? 50) * 0.15, 15, 90)),
      efficiency: round(clamp(base + seeded(`${seed}|${def.id}|eff`, -8, 8), 20, 95)),
      integrity: round(clamp(80 - profile.corruption * 0.45 + seeded(`${seed}|${def.id}|integrity`, -8, 8), 15, 95)),
      programsDelivered: 0
    },
    activePrograms: [],
    currentDecisions: [],
    interim: false,
    competentScore: base
  };
  return minister;
}

export function ensureStatecraft(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  ensureExpansionState(world);
  if (!country.statecraft || typeof country.statecraft !== 'object') {
    const now = currentMonth(world);
    const profile = getCountryProfile(country);
    const authority = buildAuthority(country);
    const shares = splitLegacyShares(country.economy?.fiscal?.ministryShares);
    const parties = partyContext(country, authority);
    const seed = `${country.id}|${now}`;
    const ministries = MINISTRY_DEFS.map((def) => buildMinister(country, def, {
      authority, profile, share: shares[def.id] ?? 1 / MINISTRY_DEFS.length, now, parties, seed
    }));
    country.statecraft = {
      version: 1,
      countryId: String(country.id),
      createdAtMonth: now,
      authority,
      ministries,
      cabinet: {
        lastMeetingMonth: null,
        nextMeetingMonth: addMonths(now, 3),
        priorities: defaultNationalPriorities(country, profile),
        agenda: []
      },
      governance: { proposalsHandled: 0, delegated: {}, history: [], lastReport: null },
      regional: { budgetShares: { capital: 0.45, secondary: 0.35, rural: 0.2 }, programs: [], lastUpdatedMonth: null },
      environment: { lastUpdatedMonth: null },
      healthcare: { lastUpdatedMonth: null },
      education: { lastUpdatedMonth: null },
      migration: { lastUpdatedMonth: null },
      science: { projects: [], partnerships: [], lastUpdatedMonth: null },
      tourism: { programs: [], lastUpdatedMonth: null },
      media: { lastUpdatedMonth: null },
      judiciary: { lastUpdatedMonth: null },
      culture: { programs: [], lastUpdatedMonth: null },
      energy: { projects: [], lastUpdatedMonth: null },
      production: { sectors: {}, capacityBonus: {}, resourceFactor: {}, lastUpdatedMonth: null },
      finance: { lastUpdatedMonth: null, monetaryGrowthImpulsePct: 0, monetaryInflationImpulsePct: 0 },
      military: { inventory: [], procurement: [], supportContracts: [], defenseIndustry: { capacity: 35, investmentUsdBn: 0, contracts: [], researchLevel: 35, manufacturingCostIndex: 100, backlogMonths: 0 }, lastUpdatedMonth: null }
    };
  }
  const state = country.statecraft;
  state.authority = buildAuthority(country);
  if (!Array.isArray(state.ministries) || state.ministries.length !== MINISTRY_DEFS.length) {
    const profile = getCountryProfile(country);
    const shares = splitLegacyShares(country.economy?.fiscal?.ministryShares);
    const parties = partyContext(country, state.authority);
    state.ministries = MINISTRY_DEFS.map((def) => buildMinister(country, def, {
      authority: state.authority, profile, share: shares[def.id] ?? 1 / MINISTRY_DEFS.length,
      now: currentMonth(world), parties, seed: `${country.id}|${currentMonth(world)}`
    }));
  }
  state.cabinet ||= { lastMeetingMonth: null, nextMeetingMonth: addMonths(currentMonth(world), 3), priorities: defaultNationalPriorities(country, getCountryProfile(country)), agenda: [] };
  if (!Array.isArray(state.cabinet.priorities)) state.cabinet.priorities = defaultNationalPriorities(country, getCountryProfile(country));
  state.governance ||= { proposalsHandled: 0, delegated: {}, history: [], lastReport: null };
  if (!Array.isArray(state.governance.history)) state.governance.history = [];
  state.governance.delegated ||= {};
  return state;
}

function defaultNationalPriorities(country, profile) {
  if (profile.lowIncome) return ['Economic growth', 'Public health', 'Education & skills'];
  if (profile.energyDependency > 65) return ['Energy security', 'Economic growth', 'Climate resilience'];
  if (country.economy?.fiscal?.publicDebtSharePct > 95) return ['Fiscal stability', 'Economic growth', 'Infrastructure'];
  if (profile.climateRisk > 60) return ['Climate resilience', 'Public health', 'Infrastructure'];
  if (profile.mediaFreedom > 60) return ['Economic growth', 'Innovation', 'Social cohesion'];
  return ['Economic growth', 'Infrastructure', 'Internal security'];
}

export function getMinistries(world, countryOrId) {
  const state = ensureStatecraft(world, countryOrId);
  return state ? state.ministries : [];
}

export function getMinister(world, countryOrId, ministryId) {
  return getMinistries(world, countryOrId).find((m) => m.ministryId === ministryId) || null;
}

export function getMinisterCandidates(world, countryId, ministryId, count = 3) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  const def = MINISTRY_DEFS.find((d) => d.id === ministryId);
  if (!country || !state || !def) return [];
  const profile = getCountryProfile(country);
  const parties = partyContext(country, state.authority);
  const incumbent = state.ministries.find((m) => m.ministryId === ministryId);
  return Array.from({ length: count }, (_, index) => {
    const seed = `${country.id}|${ministryId}|candidate|${index}|${state.createdAtMonth}`;
    const party = parties[hash32(`${seed}|party`) % parties.length];
    const base = clamp(domainBaselineScore(def, profile, country) + seeded(`${seed}|score`, -14, 16), 25, 95);
    const priorities = choosePriorities(def, profile, country, state.authority, seed);
    return {
      index, ministryId,
      name: index === 0 && incumbent && !incumbent.interim ? incumbent.name : fictionalName(country, ministryId, index + 1),
      partyName: party?.partyName ?? 'Non-partisan',
      affiliation: party?.affiliation ?? 'Non-partisan appointee',
      competence: round(base),
      priorities,
      bio: `${round(base)}/100 modeled delivery profile · priorities: ${priorities.slice(0, 2).join(', ')}`
    };
  });
}

export function appointMinister(world, countryId, ministryId, candidateIndex = 0, month = null) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  if (!country || !state) return { ok: false, reason: 'Country not found.' };
  const authority = getAuthority(world, country);
  if (!authority.canAppoint) return { ok: false, reason: `${authority.label} does not grant appointment authority to the ${authority.playerTitle}.` };
  const minister = state.ministries.find((m) => m.ministryId === ministryId);
  if (!minister) return { ok: false, reason: 'Ministry not found.' };
  const candidates = getMinisterCandidates(world, country.id, ministryId, Math.max(3, candidateIndex + 1));
  const candidate = candidates[candidateIndex] || candidates[0];
  const now = month || currentMonth(world);
  minister.name = candidate.name;
  minister.partyName = candidate.partyName;
  minister.affiliation = candidate.affiliation;
  minister.priorities = [...candidate.priorities];
  minister.priority = candidate.priorities[0];
  minister.appointedMonth = now;
  minister.appointedBy = authority.playerTitle;
  minister.interim = false;
  minister.performance.delivery = candidate.competence;
  minister.performance.efficiency = candidate.competence;
  minister.appointedByPlayer = true;
  pushMinisterDecision(country, minister, {
    month: now, type: 'appointment', title: `${minister.title} appointed`,
    detail: `${candidate.name} appointed with a modeled delivery profile of ${candidate.competence}/100.`,
    effects: { approval: 0 }
  });
  return { ok: true, minister, candidate, message: `${candidate.name} appointed as ${minister.title}.` };
}

export function dismissMinister(world, countryId, ministryId, month = null) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  if (!country || !state) return { ok: false, reason: 'Country not found.' };
  const authority = getAuthority(world, country);
  if (!authority.canDismiss) return { ok: false, reason: `The ${authority.label} does not grant dismissal authority to the ${authority.playerTitle}.` };
  const minister = state.ministries.find((m) => m.ministryId === ministryId);
  if (!minister) return { ok: false, reason: 'Ministry not found.' };
  const now = month || currentMonth(world);
  const wasName = minister.name;
  minister.interim = true;
  minister.appointedMonth = now;
  minister.appointedBy = authority.playerTitle;
  minister.performance.delivery = round(Math.max(20, minister.performance.delivery - 12));
  pushMinisterDecision(country, minister, {
    month: now, type: 'dismissal', title: `Leadership change at ${minister.title}`,
    detail: `${wasName} dismissed; ministry operating under an interim caretaker until a new appointment.`
  });
  return { ok: true, minister, message: `${wasName} dismissed. ${minister.title} is now in caretaker status.` };
}

export function getMinistryBudget(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  const state = ensureStatecraft(world, country);
  if (!country || !state) return null;
  const budget = calculateMonthlyBudget(country);
  const base = budget?.monthlySpending || 0;
  return Object.fromEntries(state.ministries.map((m) => {
    const limit = Number.isFinite(m.spendingLimitPct) ? m.spendingLimitPct / 100 : 1;
    const budgetMonthly = base * m.budgetShare * limit;
    return [m.ministryId, { budgetShare: m.budgetShare, budgetMonthly, plannedMonthly: base * m.budgetShare }];
  }));
}

export function setCabinetBudgetShare(world, countryId, ministryId, requestedShare, month = null) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  if (!country || !state) return { ok: false, reason: 'Country not found.' };
  const authority = getAuthority(world, country);
  if (!authority.canSetBudget) return { ok: false, reason: 'This system does not permit unilateral budget reallocation.' };
  const share = Number(requestedShare);
  if (!Number.isFinite(share)) return { ok: false, reason: 'Share must be a finite number.' };
  const next = clamp(share, 0, 1);
  const target = state.ministries.find((m) => m.ministryId === ministryId);
  if (!target) return { ok: false, reason: 'Ministry not found.' };
  const others = state.ministries.filter((m) => m.ministryId !== ministryId);
  const priorOthers = others.reduce((sum, m) => sum + Math.max(0, m.budgetShare), 0);
  target.budgetShare = next;
  for (const m of others) {
    m.budgetShare = priorOthers > 0.000001
      ? Math.max(0, m.budgetShare) * (1 - next) / priorOthers
      : (1 - next) / others.length;
  }
  const total = state.ministries.reduce((sum, m) => sum + m.budgetShare, 0) || 1;
  for (const m of state.ministries) m.budgetShare /= total;
  syncLegacySharesFromCabinet(country);
  const now = month || currentMonth(world);
  pushMinisterDecision(country, target, {
    month: now, type: 'budget', title: `Cabinet reallocated budget to ${target.ministryName}`,
    detail: `Budget share set to ${round(target.budgetShare * 100, 1)}% of the national spending envelope.`,
    effects: { budgetShare: round(target.budgetShare, 4) }
  });
  return { ok: true, ministry: target, budget: getMinistryBudget(world, country), message: `${target.ministryName} budget share set to ${round(target.budgetShare * 100, 1)}%.` };
}

export function setMinistryPriority(world, countryId, ministryId, priority, month = null) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  const minister = state?.ministries.find((m) => m.ministryId === ministryId);
  if (!country || !state || !minister) return { ok: false, reason: 'Ministry not found.' };
  const authority = getAuthority(world, country);
  if (!authority.canAppoint && !state.authority.canSetBudget) return { ok: false, reason: 'Authority does not permit setting ministry priorities.' };
  const def = MINISTRY_DEFS.find((d) => d.id === ministryId);
  const text = String(priority || '').trim();
  if (!text) return { ok: false, reason: 'Choose a priority.' };
  if (def && !def.priorityPool.includes(text) && !minister.priorities.includes(text)) {
    minister.priorities = [text, ...minister.priorities.slice(0, 2)];
  } else if (!minister.priorities.includes(text)) {
    minister.priorities = [text, ...minister.priorities.slice(0, 2)];
  }
  minister.priority = text;
  const now = month || currentMonth(world);
  pushMinisterDecision(country, minister, {
    month: now, type: 'priority', title: `Priority set for ${minister.ministryName}`,
    detail: `Head of government directed the ministry to prioritise: ${text}.`
  });
  return { ok: true, minister, message: `${minister.ministryName} priority set to “${text}”.` };
}

export function setMinistrySpendingLimit(world, countryId, ministryId, limitPct, month = null) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  const minister = state?.ministries.find((m) => m.ministryId === ministryId);
  if (!minister) return { ok: false, reason: 'Ministry not found.' };
  if (limitPct === null || limitPct === '' || Number.isNaN(Number(limitPct))) {
    minister.spendingLimitPct = null;
  } else {
    minister.spendingLimitPct = clamp(Number(limitPct), 25, 150);
  }
  const now = month || currentMonth(world);
  pushMinisterDecision(country, minister, {
    month: now, type: 'spending-limit',
    title: `Spending limit ${minister.spendingLimitPct == null ? 'removed' : `set to ${minister.spendingLimitPct}%`}`,
    detail: minister.spendingLimitPct == null ? 'Ministry returns to its full cabinet allocation.' : `Ministry programme spending is capped at ${minister.spendingLimitPct}% of its formula allocation.`
  });
  return { ok: true, minister, message: minister.spendingLimitPct == null ? 'Spending limit removed.' : `Spending limit set to ${minister.spendingLimitPct}%.` };
}

export function delegateMinistryAuthority(world, countryId, ministryId, delegated = true, month = null) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  const minister = state?.ministries.find((m) => m.ministryId === ministryId);
  if (!minister) return { ok: false, reason: 'Ministry not found.' };
  const authority = getAuthority(world, country);
  minister.delegatedMajor = Boolean(delegated);
  state.governance.delegated[ministryId] = Boolean(delegated);
  const now = month || currentMonth(world);
  pushMinisterDecision(country, minister, {
    month: now, type: 'delegation',
    title: delegated ? `Major-project authority delegated to ${minister.ministryName}` : `Delegated authority withdrawn from ${minister.ministryName}`,
    detail: delegated ? 'The minister may decide routine and bounded major programmes within the spending limit.' : `Major proposals now return to the ${authority.playerTitle}.`
  });
  return { ok: true, minister, message: delegated ? `${minister.ministryName} delegated bounded programme authority.` : 'Delegated authority withdrawn.' };
}

export function pushMinisterDecision(country, minister, entry) {
  if (!minister) return;
  const seq = (minister.decisionSeq = (Number.isInteger(minister.decisionSeq) ? minister.decisionSeq : 0) + 1);
  const record = {
    id: `${minister.id}-dec-${seq}`,
    month: entry.month || '2025-01',
    type: entry.type || 'routine',
    title: entry.title || 'Ministerial decision',
    detail: entry.detail || '',
    effects: entry.effects || {},
    overruled: false
  };
  minister.currentDecisions ||= [];
  minister.currentDecisions.unshift(record);
  if (minister.currentDecisions.length > 12) minister.currentDecisions.length = 12;
  if (minister.performance) minister.performance.programsDelivered = (minister.performance.programsDelivered || 0) + (entry.type === 'program' ? 1 : 0);
  const state = country.statecraft;
  if (state) {
    state.governance ||= { history: [] };
    state.governance.history ||= [];
    state.governance.history.unshift({ ...record, ministryId: minister.ministryId, ministryName: minister.ministryName, countryId: String(country.id) });
    if (state.governance.history.length > 80) state.governance.history.length = 80;
  }
  return record;
}

function proposalAuthority(state, authority, costUsd, country, options = {}) {
  if (options.ministerDecides || state.governance.delegated[options.ministryId]) return 'minister';
  if (authority.majorApproval === 'executive') return 'executive';
  if (authority.majorApproval === 'parliament') return 'parliament';
  if (authority.majorApproval === 'joint') return 'joint';
  return 'head-of-government';
}

function makeOptions(costUsd, effects) {
  const cost = Math.max(0, Number(costUsd) || 0);
  const fullEffects = {};
  for (const [key, value] of Object.entries(effects || {})) fullEffects[key] = value;
  const halfEffects = {};
  for (const [key, value] of Object.entries(effects || {})) {
    if (typeof value === 'number') halfEffects[key] = key === 'approval' || key === 'stability' || key === 'trust' || key === 'reputation' ? round(value * 0.6, 2) : round(value * 0.5, 2);
    else halfEffects[key] = value;
  }
  return [
    { id: 'approve', label: 'Approve full programme', description: `Commit ${cost > 0 ? 'the full cost' : 'no direct outlay'} and deliver the full modelled effect.`, costUsd: cost, effects: fullEffects },
    { id: 'scaled', label: 'Approve at 50% scale', description: 'Pilot or half-scale programme with reduced cost and effect.', costUsd: round(cost * 0.5, 0), effects: halfEffects }
  ];
}

export function createProposal(world, countryId, input = {}, month = null) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  if (!country || !state) return { ok: false, reason: 'Country not found.' };
  const now = month || currentMonth(world);
  const authority = getAuthority(world, country);
  const ministryId = input.ministryId || 'finance';
  if (!state.ministries.some((m) => m.ministryId === ministryId)) return { ok: false, reason: 'Unknown ministry.' };
  const costUsd = Math.max(0, Number(input.costUsd) || 0);
  const options = Array.isArray(input.options) && input.options.length ? input.options : makeOptions(costUsd, input.effects || {});
  const required = input.authorityRequired || proposalAuthority(state, authority, costUsd, country, { ministryId, ministerDecides: input.ministerDecides });
  const deadlineMonths = input.deadlineMonths ?? (costUsd > 0 ? 3 : 2);
  const expansion = ensureExpansionState(world);
  const proposal = {
    id: `prop-${expansion.governance.nextProposalId++}`,
    countryId: String(country.id),
    ministryId,
    title: input.title || 'Ministerial proposal',
    issue: input.issue || '',
    analysis: input.analysis || '',
    recommendation: input.recommendation || '',
    options,
    costUsd,
    effects: input.effects || {},
    program: input.program || null,
    authorityRequired: required,
    status: required === 'minister' ? 'delegated' : 'pending',
    createdMonth: now,
    deadlineMonth: addMonths(now, deadlineMonths),
    source: input.source || 'ministerial-workflow',
    priority: input.priority || 'normal',
    revisionCount: 0,
    infoReported: false,
    modificationNote: null,
    decidedMonth: null,
    executedMonth: null,
    chosenOptionId: null,
    outcome: null,
    parliamentVote: null
  };
  if (input.id) proposal.id = input.id;
  expansion.governance.proposals.push(proposal);
  if (proposal.status === 'delegated') {
    executeProposal(world, country, proposal, options[0], now, { delegated: true });
  }
  return { ok: true, proposal };
}

export function getProposal(world, proposalId) {
  ensureExpansionState(world);
  return world.expansion.governance.proposals.find((p) => p.id === proposalId) || null;
}

export function getPendingProposals(world, countryId) {
  ensureExpansionState(world);
  return world.expansion.governance.proposals.filter((p) => String(p.countryId) === String(countryId) && p.status === 'pending');
}

function simulateParliamentVote(world, country, proposal, month) {
  const state = ensureStatecraft(world, country);
  const parties = (country.government?.parties || []).filter((party) => party && party.eligible !== false && !party.dissolved);
  if (parties.length >= 1) {
    const detailed = parliamentaryVoteForProposal(world, country, proposal, month, { applyEffects: false });
    return {
      ...detailed,
      yesVotes: detailed.yesSeats,
      noVotes: detailed.noSeats,
      abstainVotes: detailed.abstainSeats,
      note: detailed.passed
        ? `Parliament approved the proposal by ${detailed.yesSeats} seats to ${detailed.noSeats} (${detailed.supportPct}% of the chamber).`
        : `${detailed.note} The executive must negotiate, amend the proposal or seek a new majority.`,
      source: 'Parliamentary party vote model'
    };
  }
  const approval = Number.isFinite(country.government?.approval) ? country.government.approval : 50;
  const stability = Number.isFinite(country.government?.stability) ? country.government.stability : 50;
  const supportBase = 38 + approval * 0.35 + stability * 0.15;
  const partyBoost = Array.isArray(country.government?.parties) && country.government.parties.length
    ? Math.min(18, country.government.parties.length * 2 + (country.government.coalitionPartyIds?.length || 1) * 2)
    : 4;
  const minister = state.ministries.find((m) => m.ministryId === proposal.ministryId);
  const delivery = minister?.performance?.delivery ?? 50;
  const chance = clamp(supportBase + partyBoost + delivery * 0.1 - (proposal.revisionCount ? 5 : 0), 10, 92);
  const roll = hash32(`${proposal.id}|${month}|parliament`) % 100;
  const passed = roll < chance;
  return {
    passed, supportPct: round(chance, 1), yesVotes: Math.round(chance), noVotes: Math.round(100 - chance),
    note: passed ? 'Parliament approved the programme.' : 'Parliament rejected the programme.',
    source: 'Fallback chamber model (no parties registered)'
  };
}

export function decideProposal(world, proposalId, action, payload = {}, month = null) {
  const proposal = getProposal(world, proposalId);
  if (!proposal) return { ok: false, reason: 'Proposal not found.' };
  const country = resolveCountry(world, proposal.countryId);
  const state = ensureStatecraft(world, country);
  if (!country || !state) return { ok: false, reason: 'Country not found.' };
  if (proposal.status !== 'pending') return { ok: false, reason: `Proposal is already ${proposal.status}.` };
  const now = month || currentMonth(world);
  const authority = getAuthority(world, country);
  const minister = state.ministries.find((m) => m.ministryId === proposal.ministryId);
  const act = String(action || payload.action || '').toLowerCase();

  if (act === 'reject' || act === 'decline') {
    proposal.status = 'rejected';
    proposal.decidedMonth = now;
    proposal.outcome = payload.reason || 'Rejected by the head of government.';
    pushMinisterDecision(country, minister, { month: now, type: 'proposal', title: `Proposal rejected: ${proposal.title}`, detail: proposal.outcome });
    return { ok: true, proposal, message: 'Proposal rejected.' };
  }
  if (act === 'request-modifications' || act === 'modify') {
    proposal.revisionCount = (proposal.revisionCount || 0) + 1;
    proposal.modificationNote = payload.note || 'Revise scope and cost with stronger delivery safeguards.';
    for (const option of proposal.options) {
      if (option.id === 'approve' || option.id === 'scaled') {
        option.costUsd = round((option.costUsd || 0) * 0.9, 0);
        option.description = `${option.description} Revised after executive feedback (10% cost reduction).`;
      }
    }
    proposal.costUsd = round((proposal.costUsd || 0) * 0.9, 0);
    proposal.concessions ||= [];
    const concession = proposal.modificationNote;
    if (!proposal.concessions.includes(concession)) proposal.concessions.push(concession);
    proposal.negotiationBonus = clamp((proposal.negotiationBonus || 0) + 4, 0, 16);
    proposal.analysis = `${proposal.analysis || ''}${proposal.analysis ? ' ' : ''}Revision ${proposal.revisionCount}: ${proposal.modificationNote}`.trim();
    if (minister) minister.performance.efficiency = clamp(round(minister.performance.efficiency - 1), 0, 100);
    pushMinisterDecision(country, minister, { month: now, type: 'proposal', title: `Revision requested: ${proposal.title}`, detail: proposal.modificationNote });
    return { ok: true, proposal, status: 'pending', message: `${minister?.title || 'Minister'} asked to revise the proposal; cost reduced by 10% in the revised draft.` };
  }
  if (act === 'request-information' || act === 'request-info') {
    proposal.infoReported = true;
    proposal.analysis = `${proposal.analysis || ''}${proposal.analysis ? ' ' : ''}Information requested: cost breakdown, delivery timeline and performance indicators reviewed by the ministry.`.trim();
    pushMinisterDecision(country, minister, { month: now, type: 'proposal', title: `Report supplied: ${proposal.title}`, detail: 'Ministry supplied the requested analysis; proposal remains pending.' });
    return { ok: true, proposal, status: 'pending', message: `${minister?.title || 'Minister'} supplied the requested report.` };
  }
  if (act === 'delegate') {
    state.governance.delegated[proposal.ministryId] = true;
    if (minister) minister.delegatedMajor = true;
    proposal.authorityRequired = 'minister';
    executeProposal(world, country, proposal, proposal.options.find((o) => o.id === (payload.optionId || 'approve')) || proposal.options[0], now, { delegated: true });
    pushMinisterDecision(country, minister, { month: now, type: 'delegation', title: `Delegated decision: ${proposal.title}`, detail: `Authority delegated to ${minister?.title || 'the minister'} to execute the programme within the spending envelope.` });
    return { ok: true, proposal, message: 'Authority delegated; the minister will decide and execute within the limit.' };
  }
  if (act === 'set-priority') {
    return setMinistryPriority(world, country.id, proposal.ministryId, payload.priority, now);
  }
  if (act === 'set-spending-limit') {
    return setMinistrySpendingLimit(world, country.id, proposal.ministryId, payload.limitPct, now);
  }
  if (act !== 'accept' && act !== 'approve' && act !== 'execute') {
    return { ok: false, reason: `Unknown proposal action: ${action}.` };
  }
  const option = proposal.options.find((o) => o.id === (payload.optionId || 'approve')) || proposal.options[0];
  if (!option) return { ok: false, reason: 'Proposal has no options.' };
  const required = proposal.authorityRequired;
  if (required === 'parliament' || required === 'joint') {
    const vote = simulateParliamentVote(world, country, proposal, now);
    proposal.parliamentVote = vote;
    if (!vote.passed) {
      proposal.status = 'rejected';
      proposal.decidedMonth = now;
      proposal.outcome = vote.note;
      pushMinisterDecision(country, minister, { month: now, type: 'proposal', title: `Parliament rejected: ${proposal.title}`, detail: `Vote: ${vote.yesSeats ?? vote.yesVotes} seats in favour, ${vote.noSeats ?? vote.noVotes} against (${vote.supportPct}% support).` });
      return { ok: false, proposal, vote, reason: vote.detailed === false || !vote.partyVotes ? `Parliament rejected the proposal (${vote.supportPct}% modelled likelihood of passage).` : vote.note };
    }
  } else if (!authority.canOverrule && required === 'head-of-government' && authority.systemId === 'parliamentary') {
    return { ok: false, reason: 'A parliamentary system requires a parliamentary decision for this proposal.' };
  }
  executeProposal(world, country, proposal, option, now);
  return { ok: true, proposal, option, message: `${proposal.title} approved and executed.` };
}

export function executeProposal(world, country, proposal, option, month, meta = {}) {
  if (!proposal || !option) return null;
  const state = ensureStatecraft(world, country);
  const minister = state.ministries.find((m) => m.ministryId === proposal.ministryId);
  const costUsd = Math.max(0, Number(option.costUsd) || 0);
  let charge = { charged: 0, debtAdded: 0 };
  if (costUsd > 0) {
    try { charge = chargeTreasury(country, costUsd); } catch { charge = { charged: 0, debtAdded: 0 }; }
  }
  const effects = option.effects || proposal.effects || {};
  applyCoreProposalEffects(world, country, state, minister, proposal, option, effects, month);
  if (effectExecutor) {
    try { effectExecutor(world, country, effects, { proposal, option, ministryId: proposal.ministryId, month, source: 'proposal' }); } catch { /* domain executor must not break budget updates */ }
  }
  proposal.status = meta.delegated ? 'delegated' : 'approved';
  proposal.chosenOptionId = option.id;
  proposal.decidedMonth ||= month;
  proposal.executedMonth = month;
  proposal.outcome = `${option.label}: committed ${costUsd > 0 ? 'budgeted funds' : 'ministerial authority'}; head-of-government decision recorded.`;
  state.governance.proposalsHandled = (state.governance.proposalsHandled || 0) + 1;
  if (minister) {
    minister.performance.delivery = clamp(round(minister.performance.delivery + 1.5), 0, 100);
    minister.activePrograms ||= [];
    minister.activePrograms.unshift({ id: `prog-${proposal.id}`, name: proposal.title, startedMonth: month, costUsd, effects });
    if (minister.activePrograms.length > 8) minister.activePrograms.length = 8;
  }
  pushMinisterDecision(country, minister, {
    month, type: 'program', title: proposal.title,
    detail: `${option.label}. ${proposal.issue || ''}`.trim(), effects
  });
  state.governance.history.unshift({
    id: `${proposal.id}-executed`, month, countryId: String(country.id), ministryId: proposal.ministryId,
    type: 'proposal-executed', title: proposal.title, detail: proposal.outcome, effects
  });
  if (state.governance.history.length > 80) state.governance.history.length = 80;
  return { charge, effects };
}

function applyCoreProposalEffects(world, country, state, minister, proposal, option, effects, month) {
  if (!effects) return;
  if (Number.isFinite(effects.approval)) country.government.approval = clamp(round((country.government.approval ?? 50) + effects.approval * 0.4, 1), 0, 100);
  if (Number.isFinite(effects.stability)) country.government.stability = clamp(round((country.government.stability ?? 50) + effects.stability * 0.5, 1), 0, 100);
  if (Number.isFinite(effects.reputation) && country.diplomacy) country.diplomacy.reputation = clamp(round((country.diplomacy.reputation ?? 50) + effects.reputation * 0.5, 1), 0, 100);
  if (Number.isFinite(effects.growth) && Number.isFinite(country.economy?.growth)) country.economy.growth = round(country.economy.growth + effects.growth, 3);
  if (Number.isFinite(effects.inflation) && Number.isFinite(country.economy?.inflation)) country.economy.inflation = round(country.economy.inflation + effects.inflation * 0.3, 3);
  if (Number.isFinite(effects.corruption) && country.government?.integrity != null) {
    country.government.integrity = clamp(round(country.government.integrity - effects.corruption * 0.02, 3), -2.5, 2.5);
  }
  if (minister && Number.isFinite(effects.approval)) {
    minister.performance.publicApproval = clamp(round(minister.performance.publicApproval + effects.approval * 0.5), 0, 100);
  }
  if (proposal.ministerId) {
    /* reserved for domain-specific links */
  }
}

export function overruleMinistryDecision(world, countryId, ministryId, decisionId, month = null, note = '') {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  if (!country || !state) return { ok: false, reason: 'Country not found.' };
  const authority = getAuthority(world, country);
  if (!authority.canOverrule) {
    return { ok: false, reason: `The ${authority.label} does not grant unilateral overrule authority to the ${authority.playerTitle}.` };
  }
  const minister = state.ministries.find((m) => m.ministryId === ministryId);
  const decision = minister?.currentDecisions?.find((d) => d.id === decisionId);
  if (!decision) return { ok: false, reason: 'Ministerial decision not found.' };
  decision.overruled = true;
  decision.overruledMonth = month || currentMonth(world);
  decision.overruledBy = authority.playerTitle;
  decision.overruleNote = note || 'Overruled under constitutional executive authority.';
  pushMinisterDecision(country, minister, {
    month: month || currentMonth(world), type: 'overrule',
    title: `Executive overrule: ${decision.title}`,
    detail: decision.overruleNote
  });
  return { ok: true, decision, message: `Decision overruled under ${authority.label} authority.` };
}

export function requestMinistryReport(world, countryId, ministryId, month = null) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  const minister = state?.ministries.find((m) => m.ministryId === ministryId);
  if (!country || !state || !minister) return { ok: false, reason: 'Ministry not found.' };
  const now = month || currentMonth(world);
  const budget = getMinistryBudget(world, country)?.[ministryId] || { budgetMonthly: 0 };
  const countryBudget = calculateMonthlyBudget(country);
  const gdp = Number.isFinite(country.economy?.gdp) ? country.economy.gdp : 0;
  const indicators = {
    gdpGrowth: country.economy?.growth ?? null,
    inflation: country.economy?.inflation ?? null,
    unemployment: country.economy?.unemployment ?? null,
    approval: country.government?.approval ?? null,
    stability: country.government?.stability ?? null,
    energyDependency: state.energy?.importDependencyPct ?? null,
    mediaFreedom: state.media?.freedom ?? null,
    judiciaryIndependence: state.judiciary?.independence ?? null
  };
  const report = {
    id: `report-${country.id}-${ministryId}-${now}`,
    month: now,
    countryId: String(country.id),
    ministryId,
    title: `${minister.ministryName} — ministerial report`,
    minister: minister.name,
    priority: minister.priority,
    performance: { ...minister.performance },
    budgetShare: minister.budgetShare,
    budgetMonthly: budget.budgetMonthly,
    plannedMonthly: budget.plannedMonthly,
    shareOfNationalSpending: countryBudget?.monthlySpending ? round(budget.budgetMonthly / countryBudget.monthlySpending * 100, 1) : null,
    activePrograms: (minister.activePrograms || []).map((p) => ({ name: p.name, startedMonth: p.startedMonth })),
    recentDecisions: (minister.currentDecisions || []).slice(0, 5).map((d) => ({ title: d.title, month: d.month, overruled: d.overruled })),
    indicators,
    note: 'Report assembled from live simulation state; ministerial performance is a modelled index.'
  };
  state.governance.lastReport = report;
  minister.performance.efficiency = clamp(round(minister.performance.efficiency + 1), 0, 100);
  pushMinisterDecision(country, minister, { month: now, type: 'report', title: `Performance report submitted: ${minister.ministryName}`, detail: `Priority: ${minister.priority}. Monthly allocation: ${round(budget.budgetMonthly / 1e6, 1)}m USD-equivalent.` });
  return { ok: true, report, message: `${minister.title} submitted a performance report.` };
}

function issueCandidates(world, country, state, profile, month) {
  const gdp = Math.max(1, Number(country.economy?.gdp) || 0);
  const debt = Number(country.economy?.fiscal?.publicDebtSharePct) || 0;
  const balance = Number(country.economy?.fiscal?.monthlyBalance) || 0;
  const growth = Number(country.economy?.growth) || 0;
  const unemployment = Number(country.economy?.unemployment) || 0;
  const approval = Number(country.government?.approval) || 50;
  const stability = Number(country.government?.stability) || 50;
  const candidates = [];
  const add = (ministryId, title, issue, analysis, recommendation, costShare, effects, priority = 'normal', program = null) => {
    candidates.push({ ministryId, title, issue, analysis, recommendation, costUsd: gdp * costShare, effects, priority, program, source: 'ministerial-workflow' });
  };
  if (debt > 78 || (balance < 0 && debt > 55)) {
    add('finance', 'Debt sustainability & revenue package', `Public debt is ${round(debt, 1)}% of GDP and the monthly budget is in deficit.`,
      'Finance models interest pressure and refinancing risk. Consolidation reduces borrowing but can slow near-term growth.',
      'Rationalise low-priority spending, improve tax administration and protect capital investment.', 0.0002,
      { debtReductionPct: 2.2, approval: -1.2, stability: 0.6, growth: -0.05 }, 'high');
  }
  if (growth < 1 || unemployment > 9) {
    add('economy', 'Growth & jobs accelerator', `Growth is ${round(growth, 1)}% with unemployment at ${round(unemployment, 1)}%.`,
      'Economy ministry identifies weak private investment and credit access as binding constraints.',
      'Expand SME credit guarantees, streamline permits and co-finance industrial upgrading.', 0.0025,
      { growth: 0.28, unemployment: -0.5, approval: 1.4, industry: 2.5, stability: 0.6 }, 'high');
  }
  if ((state.energy?.importDependencyPct ?? profile.energyDependency) > 55) {
    add('energy', 'Energy security & grid resilience programme', `Import dependency is ${round(state.energy?.importDependencyPct ?? profile.energyDependency, 1)}%; supply disruptions remain a macro risk.`,
      'Energy ministry models fuel import exposure, reserve margins and renewable buildout options.',
      'Diversify supply, modernise grid storage and accelerate renewable capacity.', 0.005,
      { energyDependency: -5, renewableShare: 4, energyCapacity: 2, inflation: -0.15, growth: 0.08 }, 'high');
  }
  if ((state.healthcare?.capacity ?? profile.healthcare) < 58 || state.healthcare?.emergency) {
    add('health', 'Health capacity & primary-care package', `Health capacity score is ${round(state.healthcare?.capacity ?? profile.healthcare, 1)}; access gaps persist in underserved regions.`,
      'Health ministry cites workforce gaps, hospital congestion and emergency preparedness.',
      'Fund primary-care centres, emergency reserves and medical workforce retention.', 0.003,
      { healthCapacity: 3, publicHealth: 4, approval: 1.5, access: 5 }, 'high');
  }
  if ((state.education?.quality ?? profile.education) < 60 || profile.lowIncome) {
    add('education', 'Teacher & vocational skills compact', `Education quality index is ${round(state.education?.quality ?? profile.education, 1)}.`,
      'Education ministry links teacher shortages and limited vocational pathways to low productivity growth.',
      'Recruit and retain teachers, expand vocational training and link curricula to labor demand.', 0.0024,
      { education: 4, humanCapital: 2.2, growth: 0.06, approval: 0.8 }, 'normal');
  }
  if ((state.environment?.waterStress ?? profile.waterStress) > 55 || (state.environment?.pollution ?? 40) > 55) {
    add('environment', 'Water resilience & pollution control package', `Water stress is ${round(state.environment?.waterStress ?? profile.waterStress, 1)} and pollution pressure is ${round(state.environment?.pollution ?? 40, 1)}.`,
      'Environment ministry links water stress and pollution to health costs and agricultural losses.',
      'Invest in water efficiency, pollution regulation and restoration of vulnerable catchments.', 0.003,
      { waterStress: -5, pollution: -4, healthCapacity: 1.2, agricultureCapacity: 1.2, approval: 0.6 }, 'normal');
  }
  if ((state.science?.capacity ?? profile.researchCapacity) < 65) {
    add('science', 'Research & innovation fund', `Research capacity is ${round(state.science?.capacity ?? profile.researchCapacity, 1)}; innovation links to universities remain thin.`,
      'Science ministry proposes competitive grants in AI, energy, agriculture and medicine with university partnerships.',
      'Launch a multi-year research fund and joint industry-university laboratories.', 0.0018,
      { technologyCapacity: 2.2, humanCapital: 1, growth: 0.08, softPower: 1 }, 'normal');
  }
  if ((state.migration?.receptionCapacity ?? 55) < 50 || (state.migration?.refugees ?? 0) > 150000) {
    add('migration', 'Reception & integration capacity programme', `Reception capacity score is ${round(state.migration?.receptionCapacity ?? 55, 1)}; humanitarian pressure is elevated.`,
      'Migration ministry models shelter, screening and labor-market integration needs.',
      'Expand reception centres, accelerate asylum processing and fund language and credential integration.', 0.0022,
      { receptionCapacity: 6, integration: 4, humanitarian: 3, workforce: 0.6, approval: 0.4 }, 'normal');
  }
  if ((country.security?.threatLevel ?? 0) > 12 || (country.security?.readiness ?? 50) < 48) {
    add('defense', 'Defense readiness & maintenance package', `Force readiness is ${round(country.security?.readiness ?? 50, 1)} with threat level ${round(country.security?.threatLevel ?? 0, 1)}.`,
      'Defense ministry identifies maintenance backlogs and low readiness as immediate risks.',
      'Fund maintenance, munitions reserves and priority modernization within the defense envelope.', 0.004,
      { defenseReadiness: 4, defenseIndustry: 1.5, stability: 0.6, approval: 0.2 }, 'high');
  }
  if (approval < 42 || stability < 45) {
    add('internal-affairs', 'Community safety & trust programme', `Government approval is ${round(approval, 1)} and stability ${round(stability, 1)}.`,
      'Internal affairs proposes community policing, transparent oversight and public-order readiness.',
      'Invest in community policing, civilian oversight and local mediation capacity.', 0.0012,
      { approval: 1.2, stability: 1.8, policeTrust: 4, corruption: -0.4 }, 'high');
  }
  if (profile.tourismArrivalsM > 8 || profile.specialization.has('agricultural-products')) {
    add('tourism', 'Visitor connectivity & promotion compact', `Tourism anchors ${round(profile.tourismRevenueBn, 1)}bn USD in modelled revenue across ${round(profile.tourismArrivalsM, 1)}m arrivals.`,
      'Tourism ministry models infrastructure, visa friction and destination promotion constraints.',
      'Streamline visas, co-fund promotion and improve airport and heritage access.', 0.0012,
      { arrivals: 4, tourismRevenue: 4, approval: 0.4, softPower: 1 }, 'normal');
  }
  const rotation = monthIndex(month) % 4;
  if (rotation === 0 && (state.tourism?.visaPolicy === 'restricted' || profile.mediaFreedom < 55)) {
    add('media', 'Press freedom & transparency initiative', `Press freedom index is ${round(state.media?.freedom ?? profile.mediaFreedom, 1)}.`,
      'Independent journalism and access-to-information reforms improve information integrity and investor confidence.',
      'Fund independent local journalism, media literacy and an open government portal.', 0.0007,
      { mediaFreedom: 4, informationIntegrity: 4, trustInstitutions: 2, corruption: -0.5 }, 'normal');
  }
  if (rotation === 1 && profile.judicialIndependence < 65) {
    add('judiciary', 'Rule-of-law & court efficiency package', `Judicial independence is ${round(profile.judicialIndependence, 1)}; court backlogs slow contract enforcement.`,
      'Justice ministry identifies case management and judicial appointment transparency as bottlenecks.',
      'Digitise courts, fund independent appointments and expand legal aid.', 0.0015,
      { judicialIndependence: 4, ruleOfLaw: 3, corruption: -0.6, investmentClimate: 1.2 }, 'normal');
  }
  if (rotation === 2) {
    add('culture', 'Cultural diplomacy & exchange fund', `Soft power score is ${round(profile.softPower, 1)}.`,
      'Culture ministry proposes language institutes, exchange programmes and cultural exports.',
      'Fund cultural exports, heritage and international exchanges to build long-run soft power.', 0.0009,
      { softPower: 3, reputation: 1.2, tourismAppeal: 1.5, approval: 0.3 }, 'normal');
  }
  if (rotation === 3 && (profile.infrastructure < 60)) {
    add('regional', 'Regional infrastructure & public services programme', `Infrastructure capacity is ${round(profile.infrastructure, 1)}; regional gaps persist.`,
      'Infrastructure ministry proposes targeted projects in lagging regions.',
      'Fund transport, water and public-service works in the lowest-capacity regions.', 0.003,
      { infrastructure: 2.5, regionalGap: -3, approval: 0.8, growth: 0.06 }, 'normal');
  }
  return candidates;
}

function selectIssueProposals(world, country, state, profile, month, limit = 2) {
  const already = new Set(getPendingProposals(world, country.id).map((p) => p.ministryId));
  const candidates = issueCandidates(world, country, state, profile, month)
    .filter((c) => !already.has(c.ministryId) && !state.ministries.find((m) => m.ministryId === c.ministryId)?.delegatedMajor)
    .sort((a, b) => (b.priority === 'high' ? 1 : 0) - (a.priority === 'high' ? 1 : 0));
  const chosen = [];
  const used = new Set();
  for (const candidate of candidates) {
    if (chosen.length >= limit) break;
    if (used.has(candidate.ministryId)) continue;
    used.add(candidate.ministryId);
    const created = createProposal(world, country.id, candidate, month);
    if (created.ok) chosen.push(created.proposal);
  }
  return chosen;
}

export function holdCabinetMeeting(world, countryId, month = null, options = {}) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  if (!country || !state) return { ok: false, reason: 'Country not found.' };
  const now = month || currentMonth(world);
  const expansion = ensureExpansionState(world);
  const existingOpen = expansion.governance.meetings.find((m) => String(m.countryId) === String(country.id) && m.status === 'open');
  if (existingOpen && !options.force) return { ok: true, meeting: existingOpen, existing: true };
  const profile = getCountryProfile(country);
  const gdp = Math.max(1, Number(country.economy?.gdp) || 0);
  const agenda = [];
  const addItem = (ministryId, topic, finding, recommendation, costShare, effects, priority = 'normal') => {
    agenda.push({
      id: `agenda-${agenda.length + 1}`, ministryId, topic, finding, recommendation,
      costUsd: round(gdp * costShare, 0), effects, priority, status: 'pending', createdMonth: now
    });
  };
  const debt = Number(country.economy?.fiscal?.publicDebtSharePct) || 0;
  const growth = Number(country.economy?.growth) || 0;
  const approval = Number(country.government?.approval) || 50;
  const pending = getPendingProposals(world, country.id);
  if (debt > 75) addItem('finance', 'Fiscal risk review', `Public debt stands at ${round(debt, 1)}% of GDP.`, 'Adopt debt-stabilising budget guidance and publish quarterly debt reports.', 0.0002, { debtReductionPct: 1.5, growth: -0.03, approval: -0.4 }, 'high');
  else if (growth < 1.5) addItem('economy', 'Growth coordination', `Real growth is ${round(growth, 1)}%; private investment is soft.`, 'Coordinate credit guarantees, permitting reform and infrastructure sequencing.', 0.0012, { growth: 0.15, industry: 1.2, approval: 0.4 });
  else addItem('finance', 'Budget execution review', 'Revenue and spending are within the modelled fiscal envelope.', 'Maintain the budget ceiling and protect high-return capital projects.', 0.0001, { approval: 0.3 });

  if ((state.energy?.importDependencyPct ?? profile.energyDependency) > 55) addItem('energy', 'Energy security', `Import dependency is ${round(state.energy?.importDependencyPct ?? profile.energyDependency, 1)}%.`, 'Approve reserve-margin and grid-modernisation measures.', 0.0022, { energyDependency: -2.5, renewableShare: 2, energyCapacity: 1 }, 'high');
  if ((state.healthcare?.capacity ?? profile.healthcare) < 58 || state.healthcare?.emergency) addItem('health', 'Health system pressure', `Health capacity score: ${round(state.healthcare?.capacity ?? profile.healthcare, 1)}.`, 'Add emergency staffing and regional referral capacity.', 0.0018, { healthCapacity: 2, publicHealth: 2, approval: 0.9 }, 'high');
  if ((state.environment?.waterStress ?? profile.waterStress) > 58) addItem('environment', 'Climate & water resilience', `Water stress index: ${round(state.environment?.waterStress ?? profile.waterStress, 1)}.`, 'Prioritise drought preparedness, water efficiency and restoration.', 0.0016, { waterStress: -2.5, climateRisk: -2, agricultureCapacity: 0.8 });
  if (pending.length) addItem(pending[0].ministryId, 'Pending ministerial proposal', `${pending.length} major proposal(s) await a decision, led by “${pending[0].title}”.`, `Schedule “${pending[0].title}” for a head-of-government decision.`, 0, { governanceReview: 1 }, 'high');
  if (approval < 45) addItem('internal-affairs', 'Public trust & order', `Government approval is ${round(approval, 1)}.`, 'Rebalance communication, community safety and local service delivery.', 0.0008, { approval: 0.9, stability: 1.2, policeTrust: 2 });

  const meeting = {
    id: `cab-${expansion.governance.nextMeetingId++}`,
    countryId: String(country.id),
    month: now,
    status: 'open',
    priorities: [...(state.cabinet.priorities || [])],
    agenda: agenda.slice(0, 4),
    notes: [],
    createdAt: now,
    closedMonth: null
  };
  expansion.governance.meetings.push(meeting);
  state.cabinet.lastMeetingMonth = now;
  state.cabinet.nextMeetingMonth = addMonths(now, 3);
  for (const m of state.ministries) {
    m.performance.delivery = clamp(round(m.performance.delivery + 0.4), 0, 100);
  }
  expansion.governance.history.unshift({ id: `${meeting.id}-open`, month: now, countryId: String(country.id), type: 'cabinet-meeting', title: `Cabinet meeting convened`, detail: `${meeting.agenda.length} agenda items reviewed under national priorities: ${meeting.priorities.join(', ')}.` });
  return { ok: true, meeting };
}

export function decideCabinetItem(world, meetingId, itemId, decision, month = null) {
  const expansion = ensureExpansionState(world);
  const meeting = expansion.governance.meetings.find((m) => m.id === meetingId);
  if (!meeting) return { ok: false, reason: 'Cabinet meeting not found.' };
  const item = meeting.agenda.find((a) => a.id === itemId);
  if (!item) return { ok: false, reason: 'Agenda item not found.' };
  if (item.status !== 'pending') return { ok: false, reason: `Agenda item already ${item.status}.` };
  const country = resolveCountry(world, meeting.countryId);
  const state = ensureStatecraft(world, country);
  const now = month || currentMonth(world);
  if (String(decision).toLowerCase() === 'approve') {
    if (item.costUsd > 0) {
      try { chargeTreasury(country, item.costUsd); } catch { /* non-fiscal test models */ }
    }
    item.status = 'approved';
    item.decidedMonth = now;
    if (effectExecutor) {
      try { effectExecutor(world, country, item.effects || {}, { source: 'cabinet', ministryId: item.ministryId, month: now }); } catch { /* ignore */ }
    }
    const minister = state.ministries.find((m) => m.ministryId === item.ministryId);
    applyCoreProposalEffects(world, country, state, minister, { id: meeting.id, title: item.topic, issue: item.finding }, {}, item.effects || {}, now);
    if (minister) pushMinisterDecision(country, minister, { month: now, type: 'cabinet', title: `Cabinet approved: ${item.topic}`, detail: item.recommendation, effects: item.effects });
  } else {
    item.status = 'rejected';
    item.decidedMonth = now;
  }
  const allDone = meeting.agenda.every((a) => a.status !== 'pending');
  if (allDone) {
    meeting.status = 'closed';
    meeting.closedMonth = now;
  }
  expansion.governance.history.unshift({ id: `${meeting.id}-${item.id}-${item.status}`, month: now, countryId: String(country.id), type: 'cabinet-decision', title: `${item.topic}: ${item.status}`, detail: item.recommendation });
  return { ok: true, meeting, item, message: `Cabinet ${item.status} “${item.topic}”.` };
}

export function setNationalPriorities(world, countryId, priorities, month = null) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  if (!country || !state) return { ok: false, reason: 'Country not found.' };
  const list = (Array.isArray(priorities) ? priorities : String(priorities || '').split(',')).map((s) => String(s).trim()).filter(Boolean).slice(0, 4);
  if (!list.length) return { ok: false, reason: 'Choose at least one national priority.' };
  state.cabinet.priorities = list;
  const now = month || currentMonth(world);
  expansionLog(country, { month: now, type: 'priorities', title: 'National priorities updated', detail: list.join(', ') });
  return { ok: true, priorities: list, message: `National priorities: ${list.join(', ')}.` };
}

function expansionLog(country, entry) {
  const state = country.statecraft;
  if (!state) return;
  state.governance ||= { history: [] };
  state.governance.history ||= [];
  const seq = (state.governance.historySeq = (Number.isInteger(state.governance.historySeq) ? state.governance.historySeq : 0) + 1);
  state.governance.history.unshift({ id: `gov-${seq}`, countryId: String(country.id), ...entry });
  if (state.governance.history.length > 80) state.governance.history.length = 80;
}

export function getOrdinarilyHandledByMinister(world, country, month = null) {
  const now = month || currentMonth(world);
  const incidentList = pendingIncidentsForCountry(world, country.id);
  const handled = [];
  for (const incident of incidentList) {
    const available = getAvailableOptions(world, country, incident).filter((opt) => opt.available && !opt.requiresExceptional);
    if (!available.length) {
      if (incident.severity >= 4) incident.awaitingExecutiveAuthorization = true;
      continue;
    }
    if ((incident.severity || 1) >= 5 && incident.exceptionalEligible) {
      incident.awaitingExecutiveAuthorization = true;
      continue;
    }
    const preferred = available.find((o) => ['dialogue', 'deescalation', 'investigation', 'community'].includes(o.approach))
      || available.find((o) => (o.chance || 0) >= 50) || available[0];
    const eligible = getEligibleResponders(world, country, incident, preferred).filter((r) => !r.exceptional);
    if (!eligible.length) continue;
    const responder = eligible[0].institution;
    const response = respondToIncident(world, country, incident.id, preferred.id, responder.id, now);
    if (response?.ok === false) continue;
    incident.handledBy = 'internal-affairs';
    incident.handledByMinister = 'internal-affairs';
    incident.handledMonth = now;
    const state = ensureStatecraft(world, country);
    const minister = state.ministries.find((m) => m.ministryId === 'internal-affairs');
    if (minister) {
      pushMinisterDecision(country, minister, {
        month: now, type: 'security-response',
        title: `Police response authorized: ${incident.title || incident.label || incident.type}`,
        detail: `Ministerial authority used ${preferred.label} through ${responder.name}; outcome: ${incident.success ? 'resolved' : 'not resolved'}.`,
        effects: { policeTrust: incident.success ? 1 : -1 }
      });
      minister.performance.publicApproval = clamp(round(minister.performance.publicApproval + (incident.success ? 1 : -1.5)), 0, 100);
    }
    handled.push({ incident, response: { optionId: preferred.id, institutionId: responder.id, success: incident.success } });
  }
  return handled;
}

export const handleOrdinaryIncidentsByMinister = getOrdinarilyHandledByMinister;

export function authorizationRequiredForIncident(world, country, incident) {
  if (!incident) return false;
  const options = getAvailableOptions(world, country, incident);
  const ordinary = options.filter((o) => o.available && !o.requiresExceptional);
  if (!ordinary.length) return true;
  if ((incident.severity || 1) >= 5 && incident.exceptionalEligible) return true;
  return false;
}

export function authorizeSpecialUnitResponse(world, countryId, incidentId, optionId, institutionId, month = null) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  const authority = state ? getAuthority(world, country) : null;
  if (!country || !state) return { ok: false, reason: 'Country not found.' };
  if (!authority.canAuthorizeSpecialUnits) return { ok: false, reason: `${authority.label} does not provide an exceptional special-unit authorization channel.` };
  const internal = ensureInternalSecurityState(world);
  const incident = internal.incidents.find((i) => i.id === incidentId);
  if (!incident) return { ok: false, reason: 'Incident not found.' };
  if (String(incident.countryId) !== String(country.id)) return { ok: false, reason: 'Incident does not belong to this country.' };
  if (!canAuthorizeExceptional(country, incident)) return { ok: false, reason: 'Existing legal conditions for exceptional special-unit authorization are not met.' };
  const options = getAvailableOptions(world, country, incident);
  const chosenOption = options.find((o) => o.id === optionId) || options.find((o) => o.available && o.requiresExceptional);
  if (!chosenOption) return { ok: false, reason: 'No available response option for this incident.' };
  if (!chosenOption.available) return { ok: false, reason: chosenOption.reason || 'Response option is not legally available.' };
  if (authority.specialUnitAuthorization === 'cabinet' && !chosenOption.requiresExceptional) {
    return { ok: false, reason: 'Cabinet systems permit special-unit authorization only for exceptional legal grounds.' };
  }
  const response = respondToIncident(world, country, incident.id, chosenOption.id, institutionId, month || currentMonth(world));
  if (response.ok === false) return response;
  const now = month || currentMonth(world);
  incident.exceptionalAuthorization = {
    authorizedBy: authority.playerTitle, authority: authority.label, month: now,
    optionId: chosenOption.id, institutionId: institutionId || incident.responderId || null
  };
  incident.awaitingExecutiveAuthorization = false;
  const minister = state.ministries.find((m) => m.ministryId === 'defense' || m.ministryId === 'internal-affairs');
  if (minister) pushMinisterDecision(country, minister, {
    month: now, type: 'exceptional-authorization',
    title: `Exceptional special-unit authorization: ${incident.title || incident.label || incident.type}`,
    detail: `Authorized by the ${authority.playerTitle} under the existing legal framework; outcome: ${incident.success ? 'resolved' : 'not resolved'}.`
  });
  return { ...response, ok: true, exceptionalAuthorization: incident.exceptionalAuthorization };
}

export function getPendingPresidentialSecurityDecisions(world, countryId) {
  const country = resolveCountry(world, countryId);
  if (!country) return [];
  return pendingIncidentsForCountry(world, countryId).map((incident) => ({
    incident, requiresAuthorization: authorizationRequiredForIncident(world, country, incident)
  })).filter((entry) => entry.requiresAuthorization);
}

export function getCabinetOverview(world, countryId) {
  const country = resolveCountry(world, countryId);
  const state = ensureStatecraft(world, country);
  if (!country || !state) return null;
  const budget = getMinistryBudget(world, country);
  const nationalBudget = calculateMonthlyBudget(country);
  const pending = getPendingProposals(world, country.id);
  const meetings = ensureExpansionState(world).governance.meetings.filter((m) => String(m.countryId) === String(country.id)).slice(-6).reverse();
  const history = (state.governance.history || []).slice(0, 20);
  const securityQueue = getPendingPresidentialSecurityDecisions(world, country.id);
  return {
    country,
    authority: getAuthority(world, country),
    ministries: state.ministries.map((m) => ({
      ...m,
      budgetMonthly: budget?.[m.ministryId]?.budgetMonthly || 0,
      plannedMonthly: budget?.[m.ministryId]?.plannedMonthly || 0
    })),
    nationalBudget,
    priorities: [...(state.cabinet.priorities || [])],
    pendingProposals: pending,
    meetings,
    history,
    securityQueue,
    nextMeetingMonth: state.cabinet.nextMeetingMonth,
    lastMeetingMonth: state.cabinet.lastMeetingMonth,
    lastReport: state.governance.lastReport || null
  };
}

export function getExpansionWorldState(world) {
  return ensureExpansionState(world);
}

export function monthStamp(month) {
  return parseMonthSafe(month);
}

function parseMonthSafe(month) {
  const [y, m] = String(month || '2025-01').split('-').map(Number);
  return `${String(Number.isFinite(y) ? y : 2025).padStart(4, '0')}-${String(Number.isFinite(m) ? m : 1).padStart(2, '0')}`;
}
