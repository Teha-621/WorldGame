import { createClock, INITIAL_DATE, isValidDate, SIMULATION_SPEEDS } from './clock.js?v=13';
import { createCountryModel } from './country.js?v=15';
import { MINISTRIES } from './economy.js?v=15';
import { createTradeState } from './trade.js?v=15';
import { createDiplomacyState, initializeDiplomacy } from './diplomacy.js?v=14';
import { createDevelopmentState } from './development.js?v=3';
import { createNewsState } from './world-news.js?v=4';
import { buildCountrySecurityStructure } from './security-data.js?v=1';
import { createExpansionState, ensureExpansionState, ensureOrganizations, stripStatecraftDerived, restoreStatecraftDerived } from './statecraft.js?v=3';
import { applyWorldBaseline, applyBaselineRelationships, createDataRefreshState, ensureDataRefreshState, ensureRelationshipState, WORLD_BASELINE_VERSION, BASELINE_AS_OF } from './world-baseline.js?v=2';
import { createSimulationState, ensureSimulationState } from './world-simulation.js?v=2';
import { createPoliticalState } from './politics.js?v=19';

export const SAVE_FORMAT_VERSION = 12;
const PROJECT_STATUSES = ['proposal', 'feasibility', 'approval', 'funding', 'construction', 'operating', 'delayed', 'suspended', 'cancelled', 'completed'];

export function createWorldState(countryModels, options = {}) {
  const countries = Object.fromEntries(countryModels.map((country) => [country.id, country]));
  const ids = Object.keys(countries);
  if (options.baseline) applyWorldBaseline(countryModels, { month: options.month || null });
  initializeDiplomacy(countryModels);
  const world = {
    clock: createClock(INITIAL_DATE, true, 1),
    countries,
    ownership: Object.fromEntries(ids.map((id) => [id, id])),
    events: [],
    crises: [],
    mission: null,
    eventState: { lastUpdatedMonth: null, nextId: 1 },
    conflicts: [],
    infrastructure: { projects: [] },
    developmentState: createDevelopmentState(),
    news: createNewsState(),
    trade: createTradeState(),
    diplomacy: createDiplomacyState(),
    internalSecurity: { incidents: [], operations: [], reports: [], alerts: [], nextIncidentId: 1, nextOperationId: 1, nextReportId: 1, nextAlertId: 1, lastUpdatedMonth: null },
    expansion: createExpansionState(),
    dataRefresh: createDataRefreshState(),
    simulation: createSimulationState(),
    politics: createPoliticalState(),
    baseline: {
      version: WORLD_BASELINE_VERSION,
      asOf: BASELINE_AS_OF,
      applied: Boolean(options.baseline),
      asOfDate: options.date || null
    },
    selectedCountryId: null
  };
  ensureOrganizations(world);
  ensureDataRefreshState(world);
  if (options.baseline) {
    ensureRelationshipState(world);
    applyBaselineRelationships(world);
  }
  return world;
}

const SAVE_ENCODING = 'security-baseline';

function securityBaselineFor(country) {
  return new Map(buildCountrySecurityStructure(String(country.id), country.identity?.name || '').entities.map((entity) => [entity.id, entity]));
}

function compactSecurityInstitutions(world) {
  for (const country of Object.values(world?.countries || {})) {
    const ns = country.nationalSecurity;
    if (!ns || !Array.isArray(ns.institutions)) continue;
    const baseline = securityBaselineFor(country);
    ns.institutions = ns.institutions.map((inst) => {
      if (!inst || inst.custom) return inst;
      const base = baseline.get(inst.id);
      if (!base) return inst;
      const delta = {};
      for (const [key, value] of Object.entries(inst)) {
        if (!(key in base) || JSON.stringify(value) !== JSON.stringify(base[key])) delta[key] = value;
      }
      return { __baseline: true, id: inst.id, ...delta };
    });
  }
}

function expandSaveEnvelope(envelope) {
  if (!envelope || envelope.saveEncoding !== SAVE_ENCODING || !envelope.world?.countries) return envelope;
  const world = JSON.parse(JSON.stringify(envelope.world));
  for (const country of Object.values(world.countries)) {
    const ns = country.nationalSecurity;
    if (!ns || !Array.isArray(ns.institutions)) continue;
    const baseline = securityBaselineFor(country);
    ns.institutions = ns.institutions.map((inst) => {
      if (!inst || !inst.__baseline) return inst;
      const base = baseline.get(inst.id);
      if (!base) return inst;
      const { __baseline, ...rest } = inst;
      return { ...JSON.parse(JSON.stringify(base)), ...rest };
    });
  }
  restoreStatecraftDerived(world);
  const { saveEncoding, ...rest } = envelope;
  return { ...rest, world };
}

export function makeSaveEnvelope(worldState, savedAt = new Date().toISOString()) {
  return { formatVersion: SAVE_FORMAT_VERSION, savedAt, world: JSON.parse(JSON.stringify(worldState)) };
}

export function makeCompactSaveEnvelope(worldState, savedAt = new Date().toISOString()) {
  const world = JSON.parse(JSON.stringify(worldState));
  compactSecurityInstitutions(world);
  stripStatecraftDerived(world);
  return { formatVersion: SAVE_FORMAT_VERSION, savedAt, saveEncoding: SAVE_ENCODING, world };
}

export function validateSaveEnvelope(envelope, expectedCountryIds) {
  const errors = [];
  const expected = [...expectedCountryIds].sort();
  envelope = expandSaveEnvelope(envelope);
  if (!envelope || typeof envelope !== 'object' || envelope.formatVersion !== SAVE_FORMAT_VERSION) {
    return { valid: false, errors: ['Unsupported save format'] };
  }
  if (typeof envelope.savedAt !== 'string' || !Number.isFinite(Date.parse(envelope.savedAt))) errors.push('Save timestamp is invalid');
  const world = envelope.world;
  if (!world || typeof world !== 'object' || !world.countries || !world.ownership || !world.clock || !Array.isArray(world.events) || !Array.isArray(world.crises) || !world.eventState || !Array.isArray(world.conflicts) || !world.infrastructure || !Array.isArray(world.infrastructure.projects) || !world.trade?.markets || !world.diplomacy || !Array.isArray(world.diplomacy.agreements) || !Array.isArray(world.diplomacy.embassies) || !Array.isArray(world.diplomacy.sanctions) || !Array.isArray(world.diplomacy.organizations) || !Array.isArray(world.diplomacy.aidTransfers) || !Array.isArray(world.diplomacy.history) || !world.internalSecurity || !Array.isArray(world.internalSecurity.incidents) || !Array.isArray(world.internalSecurity.operations) || !Array.isArray(world.internalSecurity.reports) || !Array.isArray(world.internalSecurity.alerts) || !world.developmentState || !world.news) {
    return { valid: false, errors: [...errors, 'Save is missing world state'] };
  }
  const development = world.developmentState;
  if (typeof development !== 'object' || !development.regions || typeof development.regions !== 'object' || !development.maintenance || typeof development.maintenance !== 'object' || !Array.isArray(development.loans) || !Array.isArray(development.programs) || !Array.isArray(development.foreignInvestments) || !Array.isArray(development.damageRecords) || !Array.isArray(development.history)) {
    errors.push('World development state is invalid');
  }
  for (const key of ['nextProjectId', 'nextLoanId', 'nextProgramId', 'nextDamageId']) {
    if (!Number.isInteger(development[key]) || development[key] < 1) errors.push('World development counters are invalid');
  }
  if (development.lastUpdatedMonth !== null && development.lastUpdatedMonth !== undefined && !/^\d{4}-\d{2}$/.test(development.lastUpdatedMonth)) errors.push('World development month is invalid');
  const newsState = world.news;
  if (!newsState || typeof newsState !== 'object' || !Array.isArray(newsState.articles) || !Array.isArray(newsState.seenKeys) || !Number.isInteger(newsState.nextId) || newsState.nextId < 1 || (newsState.lastProcessedMonth !== null && !/^\d{4}-\d{2}$/.test(newsState.lastProcessedMonth)) || !newsState.governmentSnapshots || typeof newsState.governmentSnapshots !== 'object') {
    errors.push('World news state is invalid');
  } else {
    for (const article of newsState.articles) {
      if (!article || typeof article.id !== 'string' || typeof article.headline !== 'string' || typeof article.summary !== 'string' || typeof article.fullArticle !== 'string' || !/^\d{4}-\d{2}$/.test(String(article.month || '')) || typeof article.category !== 'string' || !Array.isArray(article.countryIds) || !Array.isArray(article.relatedCountries) || !article.eventRef || typeof article.eventRef.type !== 'string' || typeof article.eventRef.id !== 'string' || !Number.isFinite(article.importance)) {
        errors.push('World news article state is invalid');
        break;
      }
    }
  }
  if (!Number.isInteger(world.eventState.nextId) || world.eventState.nextId < 1 || (world.eventState.lastUpdatedMonth !== null && !/^\d{4}-\d{2}$/.test(world.eventState.lastUpdatedMonth))) errors.push('World event state is invalid');
  const expansion = world.expansion;
  if (!expansion || typeof expansion !== 'object' || !expansion.governance || !Array.isArray(expansion.governance.proposals) || !Array.isArray(expansion.governance.meetings) || !Array.isArray(expansion.governance.history) || !expansion.trade || !Array.isArray(expansion.trade.offers) || !Array.isArray(expansion.trade.contracts) || !expansion.investment || !Array.isArray(expansion.investment.proposals) || !Array.isArray(expansion.investment.projects) || !expansion.markets || typeof expansion.markets !== 'object' || !expansion.centralBanks || typeof expansion.centralBanks !== 'object' || !Array.isArray(expansion.climateAgreements) || !Number.isInteger(expansion.nextId) || expansion.nextId < 1) {
    errors.push('World expansion state is invalid');
  }
  for (const org of world.diplomacy.organizations) {
    if (!org || typeof org.id !== 'string' || typeof org.name !== 'string' || !Array.isArray(org.memberIds)) {
      errors.push('World organization state is invalid');
      break;
    }
  }
  const internal = world.internalSecurity;
  for (const key of ['nextIncidentId', 'nextOperationId', 'nextReportId', 'nextAlertId']) {
    if (!Number.isInteger(internal[key]) || internal[key] < 1) errors.push('World internal security counters are invalid');
  }
  if (internal.lastUpdatedMonth !== null && internal.lastUpdatedMonth !== undefined && !/^\d{4}-\d{2}$/.test(internal.lastUpdatedMonth)) errors.push('World internal security month is invalid');
  for (const incident of internal.incidents) {
    if (!incident || typeof incident.id !== 'string' || typeof incident.countryId !== 'string' || !expected.includes(incident.countryId) || typeof incident.type !== 'string' || !/^\d{4}-\d{2}$/.test(incident.createdMonth) || !/^\d{4}-\d{2}$/.test(incident.deadlineMonth) || !['pending', 'resolved', 'failed', 'escalated'].includes(incident.status) || !Array.isArray(incident.options)) errors.push('Internal security incident state is invalid');
  }
  for (const operation of internal.operations) {
    if (!operation || typeof operation.id !== 'string' || typeof operation.countryId !== 'string' || !expected.includes(operation.countryId) || !['active', 'completed'].includes(operation.status) || !Number.isFinite(operation.totalBudget) || operation.totalBudget < 0 || !Number.isFinite(operation.monthlyBudget) || !Number.isInteger(operation.durationMonths) || operation.durationMonths < 1) errors.push('National operation state is invalid');
  }
  for (const report of [...internal.reports, ...internal.alerts]) {
    if (!report || typeof report.id !== 'string' || typeof report.countryId !== 'string' || !expected.includes(report.countryId)) errors.push('Security report state is invalid');
  }
  const countryIds = Object.keys(world.countries).sort();
  const ownershipIds = Object.keys(world.ownership).sort();
  if (JSON.stringify(countryIds) !== JSON.stringify(expected)) errors.push('Save country IDs do not match the loaded map');
  if (JSON.stringify(ownershipIds) !== JSON.stringify(expected)) errors.push('Ownership IDs do not match the loaded map');
  if (world.mission && (!expected.includes(world.mission.playerCountryId) || !isValidDate(world.mission.startDate) || !isValidDate(world.mission.endDate) || !Number.isInteger(world.mission.durationYears) || world.mission.durationYears < 5 || world.mission.durationYears > 100 || !['ascendancy', 'dominance'].includes(world.mission.victoryPath) || !['active', 'won', 'lost'].includes(world.mission.status) || !Array.isArray(world.mission.rivalGreatPowerIds) || !Array.isArray(world.mission.subjugatedCountryIds) || !world.mission.startMetrics)) errors.push('Campaign mission is invalid');
  for (const project of world.infrastructure.projects) {
    if (!project || typeof project.id !== 'string' || !expected.includes(project.countryId) || typeof project.name !== 'string' || !PROJECT_STATUSES.includes(project.status) || !Number.isInteger(project.monthsRemaining) || project.monthsRemaining < 0 || !Number.isFinite(project.totalCost) || project.totalCost < 0 || !Number.isFinite(project.monthlyCost) || project.monthlyCost < 0 || !Number.isFinite(project.monthlyMaintenance) || project.monthlyMaintenance < 0 || typeof project.outcome !== 'string' || !Number.isFinite(project.effect) || typeof project.completionApplied !== 'boolean') errors.push('Development project state is invalid');
  }
  for (const crisis of world.crises) {
    if (!crisis || typeof crisis.id !== 'string' || !expected.includes(crisis.countryId) || typeof crisis.title !== 'string' || !/^\d{4}-\d{2}$/.test(crisis.createdMonth) || !/^\d{4}-\d{2}$/.test(crisis.deadlineMonth) || !['pending', 'resolved', 'failed', 'escalated'].includes(crisis.status) || !Array.isArray(crisis.options)) errors.push('Crisis state is invalid');
  }
  for (const id of expected) {
    const country = world.countries[id];
    if (!country || country.id !== id || !country.identity || !country.economy?.fiscal || !country.population || !country.government || !country.development?.policyOutcomes || !country.diplomacy || !country.trade?.commodities || !country.ai?.decisions || !country.security?.conflictIds || !country.nationalSecurity || !Array.isArray(country.nationalSecurity.institutions) || !country.nationalSecurity.metrics) {
      errors.push(`Country state ${id} is incomplete`);
    }
    if (country?.nationalSecurity) {
      const ns = country.nationalSecurity;
      if (typeof ns.legalFrameworkCode !== 'string' || !ns.finance || !Array.isArray(ns.finance.months) || !Array.isArray(ns.oversightReviews) || !ns.counters) errors.push(`Country ${id} has invalid national security state`);
      for (const inst of ns.institutions || []) {
        if (!inst || typeof inst.id !== 'string' || typeof inst.name !== 'string' || typeof inst.type !== 'string' || !Number.isFinite(inst.readiness) || inst.readiness < 0 || inst.readiness > 100 || !Array.isArray(inst.responsibilities)) errors.push(`Country ${id} has an invalid security institution`);
        if (inst.custom && (!Number.isFinite(inst.annualBudget) || inst.annualBudget <= 0)) errors.push(`Country ${id} has a custom institution without a valid budget`);
      }
    }
    if (country?.economy?.fiscal) {
      const { taxMultiplier, spendingMultiplier, ministryShares } = country.economy.fiscal;
      if (!Number.isFinite(taxMultiplier) || taxMultiplier < 0.5 || taxMultiplier > 1.5 || !Number.isFinite(spendingMultiplier) || spendingMultiplier < 0.5 || spendingMultiplier > 1.5) errors.push(`Country ${id} has invalid fiscal policy`);
      const shares = MINISTRIES.map(([key]) => ministryShares?.[key]);
      if (shares.some((share) => !Number.isFinite(share) || share < 0) || Math.abs(shares.reduce((sum, share) => sum + (Number.isFinite(share) ? share : 0), 0) - 1) > 1e-6) errors.push(`Country ${id} has invalid ministry allocations`);
    }
    if (typeof world.ownership[id] !== 'string' || !expected.includes(world.ownership[id])) errors.push(`Country ${id} has an invalid owner`);
  }
  for (const conflict of world.conflicts) {
    if (!conflict || !Array.isArray(conflict.countryIds) || conflict.countryIds.length !== 2 || conflict.countryIds.some((id) => !expected.includes(id)) || !['active', 'resolved'].includes(conflict.status) || !Number.isFinite(conflict.escalationPct) || conflict.escalationPct < 0 || conflict.escalationPct > 100) errors.push('World conflict state is invalid');
  }
  if (world.dataRefresh && (typeof world.dataRefresh !== 'object' || !world.dataRefresh.baseline || !world.dataRefresh.reference || !Array.isArray(world.dataRefresh.snapshots) || !Array.isArray(world.dataRefresh.history))) errors.push('Data refresh state is invalid');
  const politics = world.politics;
  if (!politics || typeof politics !== 'object' || politics.version !== 1 || !politics.countries || typeof politics.countries !== 'object' || Array.isArray(politics.countries) || !Number.isInteger(politics.nextId) || politics.nextId < 1) {
    errors.push('Political party AI state is invalid');
  } else {
    for (const [id, entry] of Object.entries(politics.countries)) {
      if (!expected.includes(id) || !entry || typeof entry !== 'object' || !Array.isArray(entry.votes) || !Array.isArray(entry.oppositionActions) || !Array.isArray(entry.confidenceVotes) || !Array.isArray(entry.partyChanges)) {
        errors.push(`Political party AI state for ${id} is invalid`);
        break;
      }
    }
  }
  if (world.diplomacy.relationships && (typeof world.diplomacy.relationships !== 'object' || Array.isArray(world.diplomacy.relationships))) errors.push('Diplomatic relationship state is invalid');
  if (!isValidDate(world.clock.date) || typeof world.clock.paused !== 'boolean' || !SIMULATION_SPEEDS.includes(world.clock.speed)) errors.push('Simulation clock is invalid');
  if (world.selectedCountryId !== null && !expected.includes(world.selectedCountryId)) errors.push('Selected country is not on the loaded map');
  return { valid: errors.length === 0, errors };
}

export function parseSave(text, expectedCountryIds) {
  let envelope;
  try { envelope = JSON.parse(text); } catch { return { valid: false, errors: ['Save file is not valid JSON'] }; }
  envelope = expandSaveEnvelope(envelope);
  if ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].includes(envelope?.formatVersion)) envelope = migrateVersionOneSave(envelope);
  return { ...validateSaveEnvelope(envelope, expectedCountryIds), envelope };
}

export function migrateVersionOneSave(envelope) {
  if (!envelope || ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].includes(envelope.formatVersion) || !envelope.world?.countries) return envelope;
  const world = JSON.parse(JSON.stringify(envelope.world));
  for (const [id, savedCountry] of Object.entries(world.countries)) {
    const defaults = createCountryModel({ properties: { id, name: savedCountry.identity?.name || `Country ${id}` } });
    world.countries[id] = {
      ...defaults,
      ...savedCountry,
      identity: { ...defaults.identity, ...(savedCountry.identity || {}) },
      economy: {
        ...defaults.economy,
        ...(savedCountry.economy || {}),
        fiscal: { ...defaults.economy.fiscal, ...(savedCountry.economy?.fiscal || {}) }
      },
      population: { ...defaults.population, ...(savedCountry.population || {}) },
      government: { ...defaults.government, ...(savedCountry.government || {}) },
      development: {
        ...defaults.development,
        ...(savedCountry.development || {}),
        policyOutcomes: { ...defaults.development.policyOutcomes, ...(savedCountry.development?.policyOutcomes || {}) }
      },
      diplomacy: { ...defaults.diplomacy, ...(savedCountry.diplomacy || {}), relations: { ...defaults.diplomacy.relations, ...(savedCountry.diplomacy?.relations || {}) }, alliances: [...(savedCountry.diplomacy?.alliances || defaults.diplomacy.alliances)], agreements: [...(savedCountry.diplomacy?.agreements || defaults.diplomacy.agreements)], memory: [...(savedCountry.diplomacy?.memory || defaults.diplomacy.memory)] },
      trade: { ...defaults.trade, ...(savedCountry.trade || {}), commodities: { ...defaults.trade.commodities, ...(savedCountry.trade?.commodities || {}) } },
      ai: { ...defaults.ai, ...(savedCountry.ai || {}), decisions: [...(savedCountry.ai?.decisions || defaults.ai.decisions)] },
      security: { ...defaults.security, ...(savedCountry.security || {}), conflictIds: [...(savedCountry.security?.conflictIds || defaults.security.conflictIds)] },
      nationalSecurity: savedCountry.nationalSecurity
        ? {
            ...defaults.nationalSecurity,
            ...savedCountry.nationalSecurity,
            metrics: { ...defaults.nationalSecurity.metrics, ...(savedCountry.nationalSecurity.metrics || {}) },
            finance: { ...defaults.nationalSecurity.finance, ...(savedCountry.nationalSecurity.finance || {}), months: [...(savedCountry.nationalSecurity.finance?.months || [])] },
            oversightReviews: [...(savedCountry.nationalSecurity.oversightReviews || [])],
            counters: { ...defaults.nationalSecurity.counters, ...(savedCountry.nationalSecurity.counters || {}) },
            institutions: Array.isArray(savedCountry.nationalSecurity.institutions) ? savedCountry.nationalSecurity.institutions.map((inst) => ({ ...inst, responsibilities: [...(inst.responsibilities || [])], limitations: [...(inst.limitations || [])], capabilities: [...(inst.capabilities || [])], readinessHistory: [...(inst.readinessHistory || [])] })) : defaults.nationalSecurity.institutions
          }
        : defaults.nationalSecurity
    };
  }
  world.events ||= [];
  world.crises ||= [];
  world.mission ??= null;
  world.eventState ||= { lastUpdatedMonth: null, nextId: 1 };
  world.conflicts ||= [];
  world.infrastructure ||= { projects: [] };
  world.developmentState ||= createDevelopmentState();
  world.news ||= createNewsState();
  if (!Array.isArray(world.news.articles)) world.news.articles = [];
  if (!Array.isArray(world.news.seenKeys)) world.news.seenKeys = [];
  if (!Number.isInteger(world.news.nextId) || world.news.nextId < 1) world.news.nextId = 1;
  world.news.lastProcessedMonth ??= null;
  world.news.governmentSnapshots ||= {};
  for (const country of Object.values(world.countries)) {
    if (country.trade) country.trade.infrastructureMultiplier ??= 1;
  }
  world.trade ||= createTradeState();
  world.diplomacy ||= createDiplomacyState();
  world.diplomacy.relationships ||= {};
  world.diplomacy.relationshipOverrides ||= {};
  if (!Array.isArray(world.diplomacy.agreementNegotiations)) world.diplomacy.agreementNegotiations = [];
  world.internalSecurity ||= { incidents: [], operations: [], reports: [], alerts: [], nextIncidentId: 1, nextOperationId: 1, nextReportId: 1, nextAlertId: 1, lastUpdatedMonth: null };
  for (const key of ['incidents', 'operations', 'reports', 'alerts']) if (!Array.isArray(world.internalSecurity[key])) world.internalSecurity[key] = [];
  for (const key of ['nextIncidentId', 'nextOperationId', 'nextReportId', 'nextAlertId']) if (!Number.isInteger(world.internalSecurity[key]) || world.internalSecurity[key] < 1) world.internalSecurity[key] = 1;
  world.internalSecurity.lastUpdatedMonth ??= null;
  for (const country of Object.values(world.countries)) country.diplomacy.interests ||= ['economic stability', 'sovereignty', 'development'];
  initializeDiplomacy(Object.values(world.countries));
  world.expansion ||= createExpansionState();
  ensureExpansionState(world);
  ensureOrganizations(world);
  world.dataRefresh ||= createDataRefreshState();
  ensureSimulationState(world);
  if (world.politics === undefined || world.politics === null) world.politics = createPoliticalState();
  if (typeof world.politics === 'object' && !Array.isArray(world.politics)) {
    if (world.politics.version !== 1) world.politics.version = 1;
    if (!world.politics.countries || typeof world.politics.countries !== 'object' || Array.isArray(world.politics.countries)) world.politics.countries = {};
    if (!Number.isInteger(world.politics.nextId) || world.politics.nextId < 1) world.politics.nextId = 1;
    world.politics.lastProcessedMonth ??= null;
  }
  world.baseline ||= { version: WORLD_BASELINE_VERSION, asOf: BASELINE_AS_OF, applied: false, asOfDate: null };
  world.selectedCountryId ??= null;
  return { ...envelope, formatVersion: SAVE_FORMAT_VERSION, world };
}

export function restoreWorldState(envelope, expectedCountryIds) {
  envelope = expandSaveEnvelope(envelope);
  const validation = validateSaveEnvelope(envelope, expectedCountryIds);
  if (!validation.valid) throw new Error(validation.errors.join('; '));
  // The returned state contains simulation records only. The authoritative geometry layer is never loaded from a save.
  return JSON.parse(JSON.stringify(envelope.world));
}
