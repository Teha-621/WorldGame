import {
  ORG_SEEDS, ORG_SEED_BY_ID, ORG_TYPES, CLIMATE_AGREEMENTS, SCIENCE_CATEGORIES,
  ENVIRONMENT_PROGRAMS, HEALTH_PROGRAMS, EDUCATION_PROGRAMS, MIGRATION_PROGRAMS,
  TOURISM_PROGRAMS, MEDIA_PROGRAMS, JUDICIARY_REFORMS, CULTURE_PROGRAMS, MINISTRY_DEFS
} from './statecraft-data.js?v=1';
import {
  clamp, round, hash32, seeded, addMonths, monthIndex, currentMonth,
  resolveCountry, countryName, countryIso3, countryRegion, findCountryIdByIso3, getCountryProfile
} from './statecraft-utils.js?v=2';
import {
  setStatecraftEffectExecutor, createExpansionState, ensureExpansionState, nextExpansionId,
  ensureStatecraft, getAuthority, getPendingProposals, getProposal, decideProposal,
  getCabinetOverview, getPendingPresidentialSecurityDecisions, getMinistries, getMinister
} from './statecraft-governance.js?v=3';
import {
  ensureEconomyState, ensureCentralBanks, ensureMarkets, advanceEconomyMonth, applyEnergyProgram,
  launchEnergyProgram, takeEnergyAction, generateAITradeOffers, generateAIInvestments,
  getEnergyOverview, getProductionOverview, getTradeOverview, getInvestmentOverview,
  getCentralBankOverview, setEnergyPolicy, proposeTradeOffer, respondTradeOffer, respondInvestmentProposal,
  respondRenegotiation, decideCentralBankPolicy, requestCentralBankReview, formatUsdShort,
  proposeTradePackage, evaluateTradePackage, evaluateTradeOffer, estimateTradePackageValue,
  getPartnerTradeProfile, generateAITradePackages, buildPackageCounterLegs, TRADE_CURRENCIES, TRADE_CURRENCY_NOTE, TRADE_PACKAGE_MODES
} from './statecraft-economy.js?v=3';
import {
  ensureSocietyState, applySocietyEffects, advanceSocietyMonth, launchSocietyProgram,
  launchRegionalProgram, setRegionalBudget, joinClimateAgreement, withdrawClimateAgreement,
  triggerClimateEvent, triggerHealthEmergency, respondToHealthEmergency, triggerMigrationCrisis,
  takeMigrationAction, launchScienceProject, establishSciencePartnership, setVisaPolicy,
  setMediaPolicy, fileMajorCase, resolveMajorCase, attemptCourtInterference, introduceLegislation,
  getEnvironmentOverview, getHealthcareOverview, getEducationOverview, getMigrationOverview,
  getScienceOverview, getTourismOverview, getMediaOverview, getJudiciaryOverview, getCultureOverview,
  getRegionalOverview
} from './statecraft-society.js?v=2';
import {
  ensureMilitaryState, applyMilitaryEffects, advanceMilitaryMonth, getAIMilitaryRecommendations,
  orderMilitaryProcurement, cancelMilitaryProcurement, modernizeMilitaryFleet, retireMilitaryEquipment,
  fundDefenseIndustry, launchDefenseResearch, signSupportContract, proposeDefenseCooperation,
  quoteProcurement, getForceReadiness, getMilitaryOverview
} from './statecraft-military.js?v=2';
import {
  createDiplomacyState, createInternationalOrganization,
  setDiplomaticRelation, agreementDefinition
} from './diplomacy.js?v=14';
import { chargeTreasury } from './economy.js?v=15';

const DEFAULT_ACTIVE_COUNT = 12;
const MAX_ACTIVE_COUNT = 24;
const ORG_TYPE_LABEL = Object.freeze(Object.fromEntries((ORG_TYPES || []).map((t) => [t.id, t.label || t.id])));

/* ------------------------------------------------------------------ */
/* Effect executor                                                     */
/* ------------------------------------------------------------------ */

export function applyStatecraftEffects(world, country, effects, meta = {}, month = null) {
  if (!country || !effects || typeof effects !== 'object') return;
  const now = month || meta?.month || meta?.proposal?.executedMonth || currentMonth(world);
  const factor = meta?.option?.id === 'scaled' ? 0.5 : 1;
  ensureSocietyState(world, country);
  ensureMilitaryState(world, country);

  if (effects.energyProgram) {
    const ep = effects.energyProgram;
    const payload = factor === 1 ? ep : {
      ...ep,
      capacityPct: round((ep.capacityPct || 0) * factor, 2),
      efficiencyPct: round((ep.efficiencyPct || 0) * factor, 2),
      importReliefPct: round((ep.importReliefPct || 0) * factor, 2),
      mixShift: Object.fromEntries(Object.entries(ep.mixShift || {}).map(([k, v]) => [k, round((Number(v) || 0) * factor, 2)]))
    };
    applyEnergyProgram(world, country, { ...payload, proposalId: meta?.proposal?.id }, now);
  }

  applySocietyEffects(world, country, effects, meta, now);
  applyMilitaryEffects(world, country, effects, meta, now);
}

setStatecraftEffectExecutor(applyStatecraftEffects);

/* ------------------------------------------------------------------ */
/* Activation & lifecycle                                              */
/* ------------------------------------------------------------------ */

function countryGdp(country) {
  return Math.max(0, Number(country?.economy?.gdp) || Number(getCountryProfile(country).gdp) || 0);
}

export function getPlayerCountryId(world, opts = {}) {
  const id = opts.playerCountryId ?? world?.mission?.playerCountryId ?? world?.selectedCountryId ?? null;
  return id != null && world?.countries?.[String(id)] ? String(id) : null;
}

export function resolveActiveCountryIds(world, opts = {}) {
  ensureExpansionState(world);
  const playerId = getPlayerCountryId(world, opts);
  const activeCount = Math.max(0, Number(opts.activeCount ?? DEFAULT_ACTIVE_COUNT));
  const countries = Object.values(world?.countries || {});
  const sorted = countries.slice().sort((a, b) => countryGdp(b) - countryGdp(a) || String(a.id).localeCompare(String(b.id)));
  const ids = new Set();
  if (playerId) ids.add(playerId);
  for (const country of sorted.slice(0, activeCount)) ids.add(String(country.id));
  for (const id of opts.countryIds || []) if (world.countries[String(id)]) ids.add(String(id));
  for (const country of sorted) {
    if (ids.size >= MAX_ACTIVE_COUNT) break;
    if (country.statecraft) ids.add(String(country.id));
  }
  return [...ids];
}

export function activateCountryStatecraft(world, countryOrId, opts = {}) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  ensureExpansionState(world);
  const state = ensureStatecraft(world, country);
  ensureEconomyState(world, country);
  ensureSocietyState(world, country);
  ensureMilitaryState(world, country);
  return state;
}

export function hydrateWorldStatecraft(world, opts = {}) {
  if (!world || !world.countries) return [];
  const expansion = ensureExpansionState(world);
  ensureOrganizations(world);
  ensureMarkets(world);
  ensureCentralBanks(world);
  const playerId = getPlayerCountryId(world, opts);
  const ids = resolveActiveCountryIds(world, opts);
  const active = [];
  for (const id of ids) {
    const country = world.countries[id];
    if (!country) continue;
    if (String(id) !== playerId && !(countryGdp(country) > 0)) continue;
    activateCountryStatecraft(world, country, opts);
    active.push(String(id));
  }
  expansion.activeCountryIds = active;
  expansion.lastHydratedMonth = currentMonth(world);
  return active;
}

export function advanceWorldStatecraftMonth(world, month = null, opts = {}) {
  const now = month || currentMonth(world);
  const playerId = getPlayerCountryId(world, opts);
  const activeIds = hydrateWorldStatecraft(world, { ...opts, playerCountryId: playerId });
  const economy = advanceEconomyMonth(world, now, { ...opts, playerCountryId: playerId });
  const tradeOffers = generateAITradeOffers(world, now, { playerCountryId: playerId, maxOffers: opts.maxOffers ?? 2 });
  const investmentProposals = generateAIInvestments(world, now, {
    playerCountryId: playerId, maxNew: opts.maxNew ?? 2, maxPlayerIncoming: opts.maxPlayerIncoming ?? 3
  });
  const society = advanceSocietyMonth(world, now, { ...opts, playerCountryId: playerId });
  const military = advanceMilitaryMonth(world, now, { ...opts, playerCountryId: playerId });
  const organizations = advanceOrganizationsMonth(world, now, { ...opts, playerCountryId: playerId, activeIds });
  const aiGovernment = runAIGovernment(world, now, { ...opts, playerCountryId: playerId, activeIds });
  const expansion = ensureExpansionState(world);
  expansion.lastUpdatedMonth = now;
  return {
    month: now, activeCountryIds: activeIds, economy, tradeOffers, investmentProposals,
    society, military, organizations, aiGovernment
  };
}

export function advanceWorldStatecraftRange(world, previousDate, currentDate, opts = {}) {
  const updates = [];
  if (!previousDate || !currentDate) return updates;
  // Iterate the date window; monthly statecraft runs when the UTC day is the 1st.
  const start = new Date(`${previousDate}T00:00:00Z`);
  const end = new Date(`${currentDate}T00:00:00Z`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start) return updates;
  const cursorDate = new Date(start.getTime());
  let guard = 0;
  while (cursorDate <= end && guard < 400) {
    guard += 1;
    if (cursorDate.getUTCDate() === 1) {
      const month = cursorDate.toISOString().slice(0, 7);
      if (month !== previousDate.slice(0, 7) || previousDate.slice(8, 10) !== '01') {
        updates.push(advanceWorldStatecraftMonth(world, month, opts));
      }
    }
    cursorDate.setUTCDate(cursorDate.getUTCDate() + 1);
  }
  return updates;
}

/* ------------------------------------------------------------------ */
/* Compact save helpers                                               */
/* ------------------------------------------------------------------ */

export function stripStatecraftDerived(world) {
  if (!world?.countries) return 0;
  let stripped = 0;
  for (const country of Object.values(world.countries)) {
    const production = country.statecraft?.production;
    if (production && production.sectors && Object.keys(production.sectors).length) {
      production.sectors = {};
      production._sectorsStripped = true;
      stripped += 1;
    }
  }
  if (world.expansion) world.expansion.strippedProductionCountries = stripped;
  return stripped;
}

export function restoreStatecraftDerived(world) {
  if (!world?.countries) return 0;
  let restored = 0;
  for (const country of Object.values(world.countries)) {
    const production = country.statecraft?.production;
    if (production?._sectorsStripped) {
      delete production._sectorsStripped;
      restored += 1;
    }
  }
  if (world.expansion) delete world.expansion.strippedProductionCountries;
  return restored;
}

/* ------------------------------------------------------------------ */
/* International organizations (seeded + custom)                      */
/* ------------------------------------------------------------------ */

function relationBetween(world, a, b) {
  const direct = world.countries?.[String(a)]?.diplomacy?.relations?.[String(b)];
  if (Number.isFinite(direct)) return direct;
  const reverse = world.countries?.[String(b)]?.diplomacy?.relations?.[String(a)];
  return Number.isFinite(reverse) ? reverse : 0;
}

function changeRelation(world, a, b, delta) {
  if (String(a) === String(b)) return;
  const next = clamp(round(relationBetween(world, a, b) + delta, 2), -100, 100);
  for (const [x, y] of [[a, b], [b, a]]) {
    const country = world.countries?.[String(x)];
    if (!country) continue;
    country.diplomacy ||= { relations: {} };
    country.diplomacy.relations ||= {};
    country.diplomacy.relations[String(y)] = next;
  }
}

function bumpReputation(country, delta) {
  if (!country?.diplomacy) return;
  country.diplomacy.reputation = clamp(round((country.diplomacy.reputation ?? 50) + delta, 2), 0, 100);
}

function countryBrief(world, id) {
  const country = world.countries?.[String(id)];
  if (!country) return { id: String(id), name: 'Unknown', iso3: null, region: null };
  return { id: String(country.id), name: countryName(country), iso3: countryIso3(country), region: countryRegion(country) };
}

function resolveSeedMembers(world, iso3List) {
  const result = [];
  for (const iso of iso3List || []) {
    const id = findCountryIdByIso3(world, iso);
    if (id != null && !result.includes(String(id))) result.push(String(id));
  }
  return result;
}

function buildSeededOrganization(world, seed) {
  const all = Object.values(world.countries || {});
  let memberIds = [];
  if (seed.memberFilter?.includeAll) {
    const excluded = new Set((seed.memberFilter.exclude || []).map((iso) => String(iso).toUpperCase()));
    memberIds = all.filter((country) => {
      const iso = countryIso3(country);
      return iso ? !excluded.has(iso) : true;
    }).map((country) => String(country.id));
  } else if (Array.isArray(seed.memberFilter?.iso3)) {
    memberIds = resolveSeedMembers(world, seed.memberFilter.iso3);
  }
  const partnerIds = resolveSeedMembers(world, seed.partnerIso3).filter((id) => !memberIds.includes(id));
  const observerIds = resolveSeedMembers(world, seed.observerIso3).filter((id) => !memberIds.includes(id) && !partnerIds.includes(id));
  return {
    id: seed.id,
    seedId: seed.id,
    custom: false,
    name: seed.name,
    abbreviation: seed.abbreviation || '',
    foundedMonth: seed.foundedMonth || '1945-01',
    foundedYear: seed.foundedYear ?? Number(String(seed.foundedMonth || '1945').slice(0, 4)) ?? 1945,
    headquarters: seed.headquarters || '',
    type: seed.type || 'political',
    typeLabel: ORG_TYPE_LABEL[seed.type] || seed.type || 'International organization',
    category: seed.category || seed.type || 'political',
    objectives: seed.objectives || '',
    structure: seed.structure || '',
    membershipRequirements: seed.membershipRequirements || '',
    decisionRule: seed.decisionRule || 'majority',
    votingThreshold: Number.isFinite(seed.votingThreshold) ? seed.votingThreshold : 0.5,
    feePctGdp: Number(seed.feePctGdp) || 0,
    commonBudgetUsdBn: Number(seed.commonBudgetUsdBn) || 0,
    leadership: seed.leadership || '',
    economic: Boolean(seed.economic),
    currencyUnion: Boolean(seed.currencyUnion),
    founderId: null,
    memberIds,
    partnerIds,
    observerIds,
    invitations: [],
    applications: [],
    votes: [],
    meetings: [],
    decisions: [],
    history: [],
    ledger: [],
    memberStates: {},
    cohesion: seed.decisionRule === 'consensus' ? 58 : 64,
    lastMeetingMonth: null,
    nextMeetingMonth: addMonths(seed.foundedMonth && seed.foundedMonth > '2025-01' ? seed.foundedMonth : '2025-01', 3 + (hash32(seed.id) % 4)),
    foundedByModel: true
  };
}

function normalizeOrganization(world, org) {
  if (!org || typeof org !== 'object') return null;
  if (!org.id) org.id = nextExpansionId(world, 'org');
  if (org.seedId === undefined) {
    if (ORG_SEED_BY_ID[org.id]) org.seedId = org.id;
    else org.seedId = null;
  }
  if (org.custom == null) org.custom = !org.seedId;
  for (const key of ['memberIds', 'partnerIds', 'observerIds', 'invitations', 'applications', 'votes', 'meetings', 'decisions', 'history', 'ledger']) {
    if (!Array.isArray(org[key])) org[key] = [];
  }
  org.memberIds = org.memberIds.map(String);
  org.partnerIds = org.partnerIds.map(String);
  org.observerIds = org.observerIds.map(String);
  if (org.custom) {
    org.founderId = org.founderId != null ? String(org.founderId) : null;
    if (!org.memberIds.length && org.founderId) org.memberIds.push(org.founderId);
    org.decisionRule ||= 'majority';
    org.votingThreshold = Number.isFinite(org.votingThreshold) ? org.votingThreshold : 0.5;
    org.feePctGdp = Number(org.feePctGdp) || 0;
    org.economic ??= false;
    org.type ||= 'political';
  }
  org.typeLabel ||= ORG_TYPE_LABEL[org.type] || org.type || 'International organization';
  if (!org.memberStates || typeof org.memberStates !== 'object') org.memberStates = {};
  org.cohesion = Number.isFinite(org.cohesion) ? org.cohesion : 62;
  org.commonBudgetUsdBn = Number(org.commonBudgetUsdBn) || 0;
  org.objectives ||= '';
  org.structure ||= '';
  org.membershipRequirements ||= '';
  org.leadership ||= '';
  org.headquarters ||= '';
  org.foundedMonth ||= '1945-01';
  org.foundedYear ||= Number(String(org.foundedMonth).slice(0, 4)) || 1945;
  org.applications = org.applications.slice(0, 30);
  org.votes = org.votes.slice(0, 30);
  org.meetings = org.meetings.slice(0, 14);
  org.decisions = org.decisions.slice(0, 20);
  org.history = org.history.slice(0, 36);
  org.ledger = org.ledger.slice(0, 40);
  return org;
}

export function ensureOrganizations(world) {
  if (!world) return [];
  if (!world.diplomacy || typeof world.diplomacy !== 'object') {
    world.diplomacy = createDiplomacyState();
  }
  const dip = world.diplomacy;
  if (!Array.isArray(dip.organizations)) dip.organizations = [];
  if (!Number.isInteger(dip.nextRecordId) || dip.nextRecordId < 1) {
    const maxId = dip.organizations.reduce((max, org) => {
      const m = /^org-(\d+)$/.exec(String(org.id || ''));
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0);
    dip.nextRecordId = maxId + 1;
  }
  const existing = new Map(dip.organizations.map((org) => [String(org.id), org]));
  for (const seed of ORG_SEEDS) {
    let org = existing.get(seed.id);
    if (!org) {
      org = buildSeededOrganization(world, seed);
      dip.organizations.push(org);
      existing.set(seed.id, org);
    }
  }
  for (const org of dip.organizations) normalizeOrganization(world, org);
  return dip.organizations;
}

export function getOrganization(world, orgId) {
  ensureOrganizations(world);
  return world.diplomacy.organizations.find((org) => String(org.id) === String(orgId)) || null;
}

function orgStatus(org, countryId) {
  const id = String(countryId);
  if (org.memberIds.includes(id)) return 'member';
  if (org.partnerIds.includes(id)) return 'partner';
  if (org.observerIds.includes(id)) return 'observer';
  return 'none';
}

function eligibleVoters(org) {
  return org.memberIds.filter((id) => {
    const ms = org.memberStates?.[id];
    return !(ms && ms.votingRights === false);
  }).map((id) => String(id));
}

function voteWeight(world, org, vote, countryId) {
  if (!vote.weighted) return 1;
  const country = world.countries?.[String(countryId)];
  return Math.max(1, countryGdp(country));
}

export function tallyOrganizationVote(world, org, vote) {
  const eligible = eligibleVoters(org);
  let totalWeight = 0;
  let yesWeight = 0;
  let noWeight = 0;
  let abstainWeight = 0;
  let votedCount = 0;
  const byCountry = {};
  for (const id of eligible) {
    const weight = voteWeight(world, org, vote, id);
    totalWeight += weight;
    const cast = vote.votes?.[id]?.choice;
    if (cast) {
      votedCount += 1;
      if (cast === 'yes') yesWeight += weight;
      else if (cast === 'no') noWeight += weight;
      else abstainWeight += weight;
    }
    byCountry[id] = { choice: cast || null, weight };
  }
  const yesPct = totalWeight > 0 ? round((yesWeight / totalWeight) * 100, 1) : 0;
  const threshold = Number.isFinite(vote.threshold) ? vote.threshold : (org.votingThreshold ?? 0.5);
  const allVoted = eligible.length > 0 && votedCount >= eligible.length;
  return {
    eligible, eligibleCount: eligible.length, votedCount, totalWeight, yesWeight, noWeight, abstainWeight,
    yesPct, threshold, thresholdPct: round(threshold * 100, 1), weighted: Boolean(vote.weighted), allVoted,
    passed: allVoted && yesPct >= threshold * 100, byCountry
  };
}

function createOrganizationVote(world, org, input, month) {
  const now = input.createdMonth || month || currentMonth(world);
  const vote = {
    id: nextExpansionId(world, 'ovote'),
    orgId: org.id,
    type: input.type || 'resolution',
    title: input.title || 'Organization motion',
    description: input.description || '',
    applicantId: input.applicantId != null ? String(input.applicantId) : null,
    targetCountryId: input.targetCountryId != null ? String(input.targetCountryId) : null,
    motion: input.motion || null,
    applicationId: input.applicationId || null,
    sponsorId: input.sponsorId != null ? String(input.sponsorId) : null,
    createdMonth: now,
    deadlineMonth: input.deadlineMonth || addMonths(now, 2),
    threshold: Number.isFinite(input.threshold) ? input.threshold : (org.votingThreshold ?? 0.5),
    weighted: org.decisionRule === 'weighted',
    status: 'open',
    votes: {},
    resolvedMonth: null,
    result: null,
    yesPct: null,
    tally: null,
    outcome: null
  };
  if (vote.sponsorId && org.memberIds.includes(vote.sponsorId) && eligibleVoters(org).includes(vote.sponsorId) && !(vote.type === 'admission' && vote.applicantId === vote.sponsorId)) {
    vote.votes[vote.sponsorId] = { choice: 'yes', weight: voteWeight(world, org, vote, vote.sponsorId), month: now };
  }
  org.votes.unshift(vote);
  if (org.votes.length > 30) org.votes.length = 30;
  return vote;
}

function pushOrgHistory(world, org, entry) {
  org.history.unshift({ id: nextExpansionId(world, 'ohist'), ...entry });
  if (org.history.length > 36) org.history.length = 36;
}

export function applyToOrganization(world, countryId, orgId, month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const org = getOrganization(world, orgId);
  if (!org) return { ok: false, reason: 'Organization not found.' };
  const now = month || currentMonth(world);
  const id = String(country.id);
  const status = orgStatus(org, id);
  if (status === 'member') return { ok: false, reason: `${countryName(country)} is already a member.` };
  if (org.applications.some((app) => app.countryId === id && app.status === 'pending')) {
    return { ok: false, reason: 'An application is already pending.' };
  }
  if (org.applications.some((app) => app.countryId === id && app.status === 'accepted')) {
    return { ok: false, reason: 'Membership was already approved for this country.' };
  }
  if (org.seedId && !aiEligibleForOrg(org, country)) {
    return { ok: false, reason: `${countryName(country)} does not meet the geographic or membership criteria for ${org.name}.` };
  }
  const sponsorId = opts.sponsorId != null && org.memberIds.includes(String(opts.sponsorId)) ? String(opts.sponsorId) : null;
  const application = {
    id: nextExpansionId(world, 'oapp'),
    orgId: org.id,
    countryId: id,
    sponsorCountryId: sponsorId,
    submittedMonth: now,
    status: 'pending',
    voteId: null,
    decidedMonth: null,
    note: String(opts.note || '').slice(0, 200)
  };
  org.applications.unshift(application);
  const vote = createOrganizationVote(world, org, {
    type: 'admission',
    title: `Admission of ${countryName(country)}`,
    description: `${countryName(country)} applied for membership of ${org.name}${sponsorId ? `, sponsored by ${countryName(world.countries[sponsorId])}` : ''}.`,
    applicantId: id,
    targetCountryId: id,
    applicationId: application.id,
    sponsorId,
    createdMonth: now
  }, now);
  application.voteId = vote.id;
  pushOrgHistory(world, org, {
    month: now, type: 'application', title: `${countryName(country)} applied for membership`,
    detail: `Application ${application.id} tabled for a membership vote until ${vote.deadlineMonth}.`
  });
  return {
    ok: true, application, vote, org,
    message: `Application submitted to ${org.name}; members will vote before ${vote.deadlineMonth}.`
  };
}

function acceptInvitationRecord(world, org, invitation, month, accept) {
  const now = month || currentMonth(world);
  if (invitation.status !== 'pending') return { ok: false, reason: 'Invitation is no longer pending.' };
  invitation.status = accept ? 'accepted' : 'declined';
  invitation.respondedMonth = now;
  if (!accept) {
    pushOrgHistory(world, org, {
      month: now, type: 'invitation', title: `Invitation declined`,
      detail: `${countryName(world.countries[invitation.inviteeId])} declined the invitation to apply to ${org.name}.`
    });
    return { ok: true, status: 'declined', message: 'Invitation declined.' };
  }
  const result = applyToOrganization(world, invitation.inviteeId, org.id, now, {
    sponsorId: invitation.inviterId, note: 'Accepted an invitation to apply for membership.'
  });
  if (!result.ok) return result;
  invitation.applicationId = result.application.id;
  pushOrgHistory(world, org, {
    month: now, type: 'invitation', title: `Invitation accepted`,
    detail: `${countryName(world.countries[invitation.inviteeId])} accepted the invitation; membership application now goes to a vote.`
  });
  return { ...result, status: 'accepted' };
}

export function acceptOrganizationInvitation(world, invitationId, accept = true, month = null) {
  ensureOrganizations(world);
  for (const org of world.diplomacy.organizations) {
    const invitation = org.invitations.find((inv) => String(inv.id) === String(invitationId));
    if (invitation) return acceptInvitationRecord(world, org, invitation, month, accept);
  }
  return { ok: false, reason: 'Invitation not found.' };
}

export function inviteToOrganization(world, orgId, inviterId, inviteeId, month = null, opts = {}) {
  const org = getOrganization(world, orgId);
  if (!org) return { ok: false, reason: 'Organization not found.' };
  const inviter = resolveCountry(world, inviterId);
  const invitee = resolveCountry(world, inviteeId);
  const now = month || currentMonth(world);
  if (!inviter || !invitee) return { ok: false, reason: 'Choose valid inviter and invitee countries.' };
  if (String(inviter.id) === String(invitee.id)) return { ok: false, reason: 'Choose a different invitee country.' };
  if (!org.memberIds.includes(String(inviter.id))) return { ok: false, reason: 'Only member countries may invite new applicants.' };
  if (orgStatus(org, invitee.id) !== 'none') return { ok: false, reason: `${countryName(invitee)} already has a relationship with this organization.` };
  if (org.applications.some((app) => app.countryId === String(invitee.id) && app.status === 'pending')) {
    return { ok: false, reason: `${countryName(invitee)} already has a pending application.` };
  }
  if (org.invitations.some((inv) => inv.inviteeId === String(invitee.id) && inv.status === 'pending')) {
    return { ok: false, reason: 'An invitation is already pending.' };
  }
  const invitation = {
    id: nextExpansionId(world, 'oinv'), orgId: org.id, inviterId: String(inviter.id), inviteeId: String(invitee.id),
    createdMonth: now, status: 'pending', note: String(opts.note || '').slice(0, 180), respondedMonth: null, applicationId: null
  };
  org.invitations.unshift(invitation);
  if (org.invitations.length > 24) org.invitations.length = 24;
  const playerId = String(opts.playerCountryId ?? world.mission?.playerCountryId ?? '');
  if (String(invitee.id) !== playerId && opts.autoAccept !== false) {
    const relation = relationBetween(world, inviter.id, invitee.id);
    const accept = relation >= 18 || seeded(`${org.id}|${inviter.id}|${invitee.id}|${now}|invite`, 0, 1) < 0.35;
    const response = acceptInvitationRecord(world, org, invitation, now, accept);
    if (response.ok) {
      pushOrgHistory(world, org, {
        month: now, type: 'invitation', title: `${countryName(inviter)} invited ${countryName(invitee)}`,
        detail: accept ? 'The invitee agreed to apply; membership is subject to a vote.' : 'The invitee declined to apply.'
      });
    }
    return { ...response, invitation, pending: false, org };
  }
  pushOrgHistory(world, org, {
    month: now, type: 'invitation', title: `${countryName(inviter)} invited ${countryName(invitee)}`,
    detail: 'Invitation sent; awaiting the invitee government response.'
  });
  return { ok: true, accepted: false, pending: true, invitation, org, message: `Invitation sent to ${countryName(invitee)}.` };
}

export function respondOrganizationInvitation(world, invitationId, countryId, accept = true, month = null) {
  ensureOrganizations(world);
  for (const org of world.diplomacy.organizations) {
    const invitation = org.invitations.find((inv) => String(inv.id) === String(invitationId));
    if (!invitation) continue;
    if (String(invitation.inviteeId) !== String(countryId)) return { ok: false, reason: 'This invitation is addressed to another country.' };
    const result = acceptInvitationRecord(world, org, invitation, month, accept);
    return { ...result, org, invitation };
  }
  return { ok: false, reason: 'Invitation not found.' };
}

export function castOrganizationVote(world, orgId, voteId, countryId, choice, month = null) {
  const org = getOrganization(world, orgId);
  if (!org) return { ok: false, reason: 'Organization not found.' };
  const vote = org.votes.find((v) => String(v.id) === String(voteId));
  if (!vote) return { ok: false, reason: 'Vote not found.' };
  if (vote.status !== 'open') return { ok: false, reason: `Vote is already ${vote.status}.` };
  const id = String(countryId);
  if (!org.memberIds.includes(id)) return { ok: false, reason: 'Only member countries may vote.' };
  if (!eligibleVoters(org).includes(id)) return { ok: false, reason: 'Voting rights are suspended for non-payment of assessed contributions.' };
  const clean = String(choice || '').toLowerCase();
  if (!['yes', 'no', 'abstain'].includes(clean)) return { ok: false, reason: 'Choose yes, no or abstain.' };
  const now = month || currentMonth(world);
  vote.votes ||= {};
  vote.votes[id] = { choice: clean, weight: voteWeight(world, org, vote, id), month: now };
  const tally = tallyOrganizationVote(world, org, vote);
  if (tally.allVoted || now >= vote.deadlineMonth) {
    const resolved = resolveOrganizationVote(world, org, vote, now);
    return { ok: true, vote: resolved, org, tally, resolved: true, message: `Vote recorded; ${vote.title} ${vote.result}.` };
  }
  return { ok: true, vote, org, tally, resolved: false, message: `Vote recorded (${clean}).` };
}

export function proposeOrganizationVote(world, orgId, sponsorId, input = {}, month = null) {
  const org = getOrganization(world, orgId);
  if (!org) return { ok: false, reason: 'Organization not found.' };
  const sponsor = resolveCountry(world, sponsorId);
  const now = month || currentMonth(world);
  if (!sponsor) return { ok: false, reason: 'Country not found.' };
  if (!org.memberIds.includes(String(sponsor.id))) return { ok: false, reason: 'Only member countries may table a motion.' };
  if (!eligibleVoters(org).includes(String(sponsor.id))) return { ok: false, reason: 'Voting rights are suspended for non-payment of assessed contributions.' };
  if (org.votes.filter((v) => v.status === 'open').length >= 6) return { ok: false, reason: 'Too many open votes; wait for current ballots to close.' };
  const motion = String(input.motion || 'statement');
  if (motion === 'admission') {
    if (!input.targetCountryId) return { ok: false, reason: 'Choose a country to invite or admit.' };
    const invitee = resolveCountry(world, input.targetCountryId);
    if (!invitee) return { ok: false, reason: 'Country not found.' };
    if (orgStatus(org, invitee.id) !== 'none') return { ok: false, reason: 'Country already has a relationship with this organization.' };
    const result = applyToOrganization(world, invitee.id, org.id, now, { sponsorId: String(sponsor.id), note: `Motion tabled by ${countryName(sponsor)}.` });
    return result;
  }
  if (!['condemn', 'endorse', 'statement'].includes(motion)) return { ok: false, reason: 'Unknown motion type.' };
  const target = input.targetCountryId != null ? resolveCountry(world, input.targetCountryId) : null;
  if ((motion === 'condemn' || motion === 'endorse') && !target) return { ok: false, reason: 'Choose a target country.' };
  const targetLabel = target ? countryName(target) : '';
  const title = input.title || (motion === 'condemn' ? `Resolution condemning ${targetLabel}` : motion === 'endorse' ? `Resolution endorsing ${targetLabel}` : `Resolution: ${String(input.statement || 'Joint statement').slice(0, 60)}`);
  const vote = createOrganizationVote(world, org, {
    type: 'resolution',
    title,
    description: String(input.description || input.statement || '').slice(0, 300),
    targetCountryId: target ? String(target.id) : null,
    motion,
    sponsorId: String(sponsor.id),
    createdMonth: now
  }, now);
  pushOrgHistory(world, org, {
    month: now, type: 'motion', title: `Motion tabled: ${title}`,
    detail: `Tabled by ${countryName(sponsor)}; voting closes ${vote.deadlineMonth}.`
  });
  return { ok: true, vote, org, message: `Motion tabled in ${org.name}; voting closes ${vote.deadlineMonth}.` };
}

export function resolveOrganizationVote(world, orgOrId, voteOrId, month = null) {
  const org = typeof orgOrId === 'string' ? getOrganization(world, orgOrId) : orgOrId;
  if (!org) return null;
  const vote = typeof voteOrId === 'string' ? org.votes.find((v) => String(v.id) === String(voteOrId)) : voteOrId;
  if (!vote) return null;
  if (vote.status !== 'open') return vote;
  const now = month || currentMonth(world);
  const tally = tallyOrganizationVote(world, org, vote);
  const passed = tally.eligibleCount > 0 && tally.yesPct >= tally.threshold * 100 && (tally.allVoted || now >= vote.deadlineMonth);
  vote.status = passed ? 'passed' : 'rejected';
  vote.resolvedMonth = now;
  vote.result = vote.status;
  vote.yesPct = tally.yesPct;
  vote.tally = { eligibleCount: tally.eligibleCount, votedCount: tally.votedCount, yesPct: tally.yesPct, thresholdPct: tally.thresholdPct, weighted: tally.weighted };
  vote.outcome = passed
    ? `${vote.title} passed with ${tally.yesPct}% support (threshold ${tally.thresholdPct}%).`
    : `${vote.title} did not pass (${tally.yesPct}% support; threshold ${tally.thresholdPct}%).`;

  if (vote.type === 'admission') {
    const application = org.applications.find((app) => String(app.id) === String(vote.applicationId));
    const applicantId = String(vote.applicantId);
    const applicant = world.countries?.[applicantId];
    if (application) {
      application.status = passed ? 'accepted' : 'rejected';
      application.decidedMonth = now;
    }
    if (passed && applicant) {
      if (!org.memberIds.includes(applicantId)) org.memberIds.push(applicantId);
      org.partnerIds = org.partnerIds.filter((id) => id !== applicantId);
      org.observerIds = org.observerIds.filter((id) => id !== applicantId);
      org.memberStates[applicantId] = { status: 'member', joinedMonth: now, votingRights: true, feesPaidUsd: 0, arrearsMonths: 0 };
      bumpReputation(applicant, 2);
      const supporters = Object.entries(vote.votes || {}).filter(([, v]) => v.choice === 'yes').map(([id]) => id).slice(0, 8);
      for (const supporterId of supporters) changeRelation(world, applicantId, supporterId, 2);
      if (vote.sponsorId) changeRelation(world, applicantId, vote.sponsorId, 2);
      if (applicant.statecraft) {
        applicant.government.approval = clamp(round((applicant.government.approval ?? 50) + 0.3, 2), 0, 100);
      }
    } else if (applicant) {
      if (vote.sponsorId && vote.sponsorId !== applicantId) changeRelation(world, applicantId, vote.sponsorId, -1);
    }
    org.decisions.unshift({
      id: nextExpansionId(world, 'odec'), voteId: vote.id, month: now, type: 'admission',
      title: vote.title, result: vote.result, detail: vote.outcome, countryId: applicantId
    });
  } else if (vote.type === 'resolution') {
    const targetId = vote.targetCountryId ? String(vote.targetCountryId) : null;
    const target = targetId ? world.countries?.[targetId] : null;
    if (passed && target) {
      if (vote.motion === 'condemn') {
        bumpReputation(target, -3);
        target.government.approval = clamp(round((target.government.approval ?? 50) - 0.5, 2), 0, 100);
        const supporters = Object.entries(vote.votes || {}).filter(([, v]) => v.choice === 'yes').map(([id]) => id).slice(0, 10);
        for (const memberId of supporters) changeRelation(world, targetId, memberId, -3);
      } else if (vote.motion === 'endorse') {
        bumpReputation(target, 2);
        const supporters = Object.entries(vote.votes || {}).filter(([, v]) => v.choice === 'yes').map(([id]) => id).slice(0, 10);
        for (const memberId of supporters) changeRelation(world, targetId, memberId, 2);
      } else {
        for (const memberId of org.memberIds.slice(0, 10)) bumpReputation(world.countries?.[memberId], 0.2);
      }
    }
    org.decisions.unshift({
      id: nextExpansionId(world, 'odec'), voteId: vote.id, month: now, type: 'resolution', motion: vote.motion,
      title: vote.title, result: vote.result, detail: vote.outcome, targetCountryId: targetId
    });
  }
  if (org.decisions.length > 20) org.decisions.length = 20;
  pushOrgHistory(world, org, {
    month: now, type: 'vote-result', title: vote.title,
    detail: vote.outcome
  });
  return vote;
}

export function holdOrganizationMeeting(world, orgId, month = null, opts = {}) {
  const org = getOrganization(world, orgId);
  if (!org) return { ok: false, reason: 'Organization not found.' };
  const now = month || currentMonth(world);
  const members = org.memberIds;
  const eligible = eligibleVoters(org);
  const paid = members.filter((id) => {
    const ms = org.memberStates?.[id];
    return !ms || ms.arrearsMonths === 0;
  });
  const openVotes = org.votes.filter((v) => v.status === 'open');
  const votedCount = openVotes.reduce((sum, vote) => sum + Object.keys(vote.votes || {}).filter((id) => eligible.includes(id)).length, 0);
  const possibleVotes = Math.max(1, openVotes.length * eligible.length);
  const voteParticipation = openVotes.length ? votedCount / possibleVotes : 0;
  const attendancePct = round(clamp((paid.length / Math.max(1, members.length)) * 60 + voteParticipation * 40, 0, 100), 0);
  const recentlyResolved = org.votes.filter((v) => v.resolvedMonth && monthIndex(v.resolvedMonth) <= monthIndex(now) && monthIndex(v.resolvedMonth) > monthIndex(now) - 6).slice(0, 5);
  const agenda = [];
  if (Array.isArray(opts.agenda)) for (const item of opts.agenda.slice(0, 4)) agenda.push(String(item));
  for (const vote of openVotes.slice(0, 3)) agenda.push(`Ballot open: ${vote.title} (closes ${vote.deadlineMonth})`);
  for (const app of org.applications.filter((a) => a.status === 'pending').slice(0, 2)) agenda.push(`Membership application: ${countryName(world.countries?.[app.countryId])}`);
  if (!agenda.length) agenda.push(`Review of ${org.abbreviation || org.name} work programme and assessed contributions`);
  const decisions = recentlyResolved.map((vote) => `${vote.title}: ${vote.result} (${vote.yesPct}% support)`);
  const meeting = {
    id: nextExpansionId(world, 'omeet'),
    orgId: org.id,
    title: opts.title || `${org.abbreviation || org.name} plenary meeting`,
    month: now,
    requestedBy: opts.requestedBy != null ? String(opts.requestedBy) : null,
    agenda: agenda.slice(0, 6),
    decisions,
    attendancePct,
    summary: `${org.name} met with ${attendancePct}% weighted attendance; ${openVotes.length} open ballot(s), ${decisions.length} recent decision(s) noted.`
  };
  org.meetings.unshift(meeting);
  if (org.meetings.length > 14) org.meetings.length = 14;
  org.lastMeetingMonth = now;
  org.nextMeetingMonth = addMonths(now, 6);
  org.cohesion = round(clamp((org.cohesion ?? 62) + (attendancePct >= 60 ? 0.8 : -0.4), 20, 95), 1);
  pushOrgHistory(world, org, { month: now, type: 'meeting', title: meeting.title, detail: meeting.summary });
  return { ok: true, meeting, org, message: `${meeting.title} held (attendance ${attendancePct}%).` };
}

export function foundOrganization(world, founderId, input = {}, month = null) {
  ensureOrganizations(world);
  const founder = resolveCountry(world, founderId);
  if (!founder) return { ok: false, reason: 'Founder country not found.' };
  const now = month || currentMonth(world);
  const name = String(input.name || '').trim().replace(/\s+/g, ' ');
  const created = createInternationalOrganization(world, String(founder.id), name, now);
  if (!created.accepted) return { ok: false, reason: created.reason };
  const org = normalizeOrganization(world, created.organization);
  org.custom = true;
  org.seedId = null;
  org.abbreviation = String(input.abbreviation || '').slice(0, 10).toUpperCase();
  org.type = input.type || 'political';
  org.typeLabel = ORG_TYPE_LABEL[org.type] || org.type;
  org.category = input.type || 'political';
  org.objectives = String(input.objectives || 'Voluntary cooperation among member governments.').slice(0, 400);
  org.structure = String(input.structure || 'Assembly of member governments with a rotating chair.').slice(0, 300);
  org.membershipRequirements = String(input.membershipRequirements || 'Open to states that accept the charter and pay assessed contributions.').slice(0, 240);
  org.decisionRule = input.decisionRule || 'majority';
  org.votingThreshold = Number.isFinite(Number(input.votingThreshold)) ? clamp(Number(input.votingThreshold), 0.3, 1) : (org.decisionRule === 'consensus' ? 0.75 : 0.5);
  org.feePctGdp = clamp(Number(input.feePctGdp) || 0.002, 0, 0.05);
  org.headquarters = String(input.headquarters || countryName(founder)).slice(0, 80);
  org.leadership = 'Founding chair rotates among member governments';
  org.foundedMonth = now;
  org.foundedYear = Number(String(now).slice(0, 4)) || 2025;
  org.founderId = String(founder.id);
  org.economic = ['economic', 'economic-union', 'trade', 'regional-development'].includes(org.type);
  org.foundedByModel = false;
  if (!org.memberIds.includes(String(founder.id))) org.memberIds.push(String(founder.id));
  org.memberStates[String(founder.id)] = { status: 'member', joinedMonth: now, votingRights: true, feesPaidUsd: 0, arrearsMonths: 0 };
  pushOrgHistory(world, org, {
    month: now, type: 'founded', title: `${org.name} founded`,
    detail: `${countryName(founder)} founded ${org.name} in ${org.headquarters}. Decision rule: ${org.decisionRule}.`
  });
  return { ok: true, organization: org, org, message: `${org.name} founded.` };
}

function aiVoteChoice(world, org, vote, voterId) {
  const roll = seeded(`${org.id}|${vote.id}|${voterId}|aivote`, 0, 1);
  if (vote.type === 'admission') {
    const targetId = String(vote.applicantId);
    const rel = relationBetween(world, voterId, targetId);
    const sponsorRel = vote.sponsorId ? relationBetween(world, voterId, vote.sponsorId) : 0;
    let pYes = rel >= 35 ? 0.86 : rel >= 15 ? 0.64 : rel >= -5 ? 0.38 : 0.12;
    if (sponsorRel >= 30) pYes += 0.12;
    if (org.type === 'security' || org.id === 'org-nato' || org.id === 'org-eu') {
      pYes = rel >= 25 ? Math.max(pYes, 0.72) : Math.min(pYes, 0.2);
    }
    if (org.decisionRule === 'consensus') pYes *= 0.9;
    pYes = clamp(pYes, 0.03, 0.93);
    if (roll < pYes) return 'yes';
    if (roll < pYes + 0.12) return 'abstain';
    return 'no';
  }
  const targetId = vote.targetCountryId ? String(vote.targetCountryId) : null;
  const rel = targetId ? relationBetween(world, voterId, targetId) : 0;
  if (vote.motion === 'condemn') {
    const pYes = rel <= -15 ? 0.78 : rel < 5 ? 0.32 : 0.08;
    if (roll < pYes) return 'yes';
    if (roll < pYes + 0.2) return 'abstain';
    return 'no';
  }
  if (vote.motion === 'endorse') {
    const pYes = rel >= 20 ? 0.8 : rel >= 0 ? 0.48 : 0.14;
    if (roll < pYes) return 'yes';
    if (roll < pYes + 0.15) return 'abstain';
    return 'no';
  }
  if (roll < 0.62) return 'yes';
  if (roll < 0.82) return 'abstain';
  return 'no';
}

function aiVoteForOpenBallots(world, org, now, playerId) {
  for (const vote of org.votes) {
    if (vote.status !== 'open') continue;
    const eligible = eligibleVoters(org);
    for (const voterId of eligible) {
      if (playerId && voterId === playerId) continue;
      if (vote.votes?.[voterId]) continue;
      if (!world.countries?.[voterId]) continue;
      const choice = aiVoteChoice(world, org, vote, voterId);
      vote.votes ||= {};
      vote.votes[voterId] = { choice, weight: voteWeight(world, org, vote, voterId), month: now };
    }
    const tally = tallyOrganizationVote(world, org, vote);
    if (tally.allVoted || now >= vote.deadlineMonth) resolveOrganizationVote(world, org, vote, now);
  }
}

function chargeOrganizationFees(world, orgs, activeIds, month) {
  const active = new Set(activeIds.map(String));
  let collected = 0;
  for (const org of orgs) {
    if (!(org.feePctGdp > 0)) continue;
    for (const memberId of org.memberIds) {
      if (!active.has(String(memberId))) continue;
      const country = world.countries?.[memberId];
      if (!country?.statecraft) continue;
      const gdp = countryGdp(country);
      if (!(gdp > 0)) continue;
      const monthly = Math.round(gdp * (org.feePctGdp / 100) / 12);
      if (monthly <= 0) continue;
      const ms = org.memberStates[memberId] || (org.memberStates[memberId] = {
        status: 'member', joinedMonth: org.foundedMonth || '2025-01', votingRights: true, feesPaidUsd: 0, arrearsMonths: 0
      });
      ms.status = 'member';
      let charge = { charged: 0, debtAdded: 0 };
      try { charge = chargeTreasury(country, monthly) || charge; } catch { /* treasury baseline may be missing in tiny worlds */ }
      const charged = Math.max(0, Number(charge.charged) || 0);
      const debtAdded = Math.max(0, Number(charge.debtAdded) || 0);
      ms.feesPaidUsd = round((ms.feesPaidUsd || 0) + charged, 0);
      ms.lastPaymentMonth = month;
      const shortfall = debtAdded > monthly * 0.5 || charged < monthly * 0.5;
      if (shortfall) {
        ms.arrearsMonths = (ms.arrearsMonths || 0) + 1;
        if (ms.arrearsMonths >= 2 && ms.votingRights !== false) {
          ms.votingRights = false;
          ms.suspendedMonth = month;
          pushOrgHistory(world, org, {
            month, type: 'arrears', title: `${countryName(country)} voting rights suspended`,
            detail: `${org.name}: two consecutive shortfalls on assessed contributions. Voting rights restore after payment resumes.`
          });
        }
      } else {
        ms.arrearsMonths = Math.max(0, (ms.arrearsMonths || 0) - 1);
        if (ms.votingRights === false && ms.arrearsMonths === 0) {
          ms.votingRights = true;
          delete ms.suspendedMonth;
          pushOrgHistory(world, org, {
            month, type: 'contribution', title: `${countryName(country)} voting rights restored`,
            detail: `Assessed contributions resumed for ${org.name}.`
          });
        }
      }
      collected += charged;
      org.ledger.unshift({
        id: nextExpansionId(world, 'oled'), month, countryId: String(memberId), countryName: countryName(country),
        amountUsd: charged, assessedUsd: monthly, shortfallUsd: debtAdded,
        note: shortfall ? 'Assessed contribution partly financed by borrowing; arrears recorded.' : 'Assessed contribution paid.'
      });
      if (org.ledger.length > 40) org.ledger.length = 40;
    }
  }
  return collected;
}

function aiEligibleForOrg(org, country) {
  const region = String(countryRegion(country) || '');
  const iso = countryIso3(country);
  if (!iso) return false;
  if (org.seedId && (org.partnerIds.includes(String(country.id)) || org.observerIds.includes(String(country.id)))) return true;
  if (org.id === 'org-un' || org.id === 'org-wto' || org.id === 'org-imf' || org.id === 'org-worldbank') return true;
  if (org.id === 'org-eu') return /Europe/.test(region);
  if (org.id === 'org-nato') return /Europe|North America/.test(region);
  if (org.id === 'org-au') return /Africa/.test(region);
  if (org.id === 'org-asean') return /East Asia|Pacific|South Asia/.test(region);
  if (org.id === 'org-mercosur') return /Latin America|Caribbean/.test(region);
  if (org.id === 'org-gcc') return /Middle East/.test(region);
  if (org.id === 'org-eaeu') return /Europe|Central Asia/.test(region);
  if (org.id === 'org-usmca') return /North America/.test(region);
  if (org.id === 'org-cptpp') return /East Asia|Pacific|North America|Latin America/.test(region);
  if (org.id === 'org-sco') return /Europe|Central Asia|South Asia|East Asia/.test(region);
  if (org.id === 'org-opec') return Boolean(getCountryProfile(country).energyExports);
  if (org.id === 'org-brics') return countryGdp(country) > 2e11;
  if (org.id === 'org-g20') return countryGdp(country) > 4e11;
  if (org.id === 'org-eurozone') return org.memberIds.includes(String(country.id));
  return true;
}

function averageMemberRelation(world, org, countryId) {
  const members = org.memberIds.filter((id) => String(id) !== String(countryId)).slice(0, 16);
  if (!members.length) return 0;
  return members.reduce((sum, id) => sum + relationBetween(world, countryId, id), 0) / members.length;
}

function bestSponsor(world, org, countryId) {
  let bestId = null;
  let bestRel = -Infinity;
  for (const memberId of org.memberIds) {
    if (String(memberId) === String(countryId)) continue;
    const rel = relationBetween(world, countryId, memberId);
    if (rel > bestRel) { bestRel = rel; bestId = memberId; }
  }
  return bestRel >= 20 ? bestId : null;
}

function aiOrganizationActivity(world, orgs, activeIds, month, playerId) {
  const active = activeIds.map(String).filter((id) => id !== playerId && world.countries?.[id]);
  let applications = 0;
  let created = 0;
  for (const countryId of active) {
    if (applications >= 3) break;
    const country = world.countries[countryId];
    if (country.ai?.enabled === false) continue;
    if (seeded(`${countryId}|${month}|orgapply`, 0, 1) > 0.09) continue;
    const candidates = orgs.filter((org) => {
      if (orgStatus(org, countryId) !== 'none') return false;
      if (org.applications.some((app) => app.countryId === countryId && app.status === 'pending')) return false;
      if (org.invitations.some((inv) => inv.inviteeId === countryId && inv.status === 'pending')) return false;
      if (!aiEligibleForOrg(org, country)) return false;
      const partnerOrObserver = org.partnerIds.includes(countryId) || org.observerIds.includes(countryId);
      return partnerOrObserver || averageMemberRelation(world, org, countryId) >= 8;
    });
    if (!candidates.length) continue;
    candidates.sort((a, b) => {
      const pa = (a.partnerIds.includes(countryId) || a.observerIds.includes(countryId) ? 2 : 0) + averageMemberRelation(world, a, countryId) / 100 + seeded(`${countryId}|${month}|${a.id}`, 0, 0.4);
      const pb = (b.partnerIds.includes(countryId) || b.observerIds.includes(countryId) ? 2 : 0) + averageMemberRelation(world, b, countryId) / 100 + seeded(`${countryId}|${month}|${b.id}`, 0, 0.4);
      return pb - pa;
    });
    const org = candidates[0];
    const result = applyToOrganization(world, countryId, org.id, month, { sponsorId: bestSponsor(world, org, countryId), note: 'Government submitted a membership application.' });
    if (result.ok) { applications += 1; created += 1; }
  }
  // Members occasionally invite highly aligned non-members into regional/economic organizations.
  for (const org of orgs) {
    if (created >= 5) break;
    if (!['regional-development', 'economic', 'economic-union', 'political', 'trade'].includes(org.type)) continue;
    if (seeded(`${org.id}|${month}|invite`, 0, 1) > 0.035) continue;
    const inviterId = active.find((id) => org.memberIds.includes(id) && !(org.memberStates?.[id]?.votingRights === false));
    if (!inviterId) continue;
    const candidate = active.concat(playerId ? [playerId] : []).find((id) => {
      if (orgStatus(org, id) !== 'none') return false;
      if (org.invitations.some((inv) => inv.inviteeId === id && inv.status === 'pending')) return false;
      if (id === playerId && seeded(`${org.id}|${month}|inviteplayer`, 0, 1) > 0.35) return false;
      return relationBetween(world, inviterId, id) >= 35;
    });
    if (!candidate) continue;
    const result = inviteToOrganization(world, org.id, inviterId, candidate, month, { playerCountryId: playerId });
    if (result.ok) created += 1;
  }
  return { applications, events: created };
}

export function advanceOrganizationsMonth(world, month = null, opts = {}) {
  const now = month || currentMonth(world);
  const orgs = ensureOrganizations(world);
  const expansion = ensureExpansionState(world);
  const playerId = opts.playerCountryId != null ? String(opts.playerCountryId) : getPlayerCountryId(world, opts);
  const activeIds = opts.activeIds || expansion.activeCountryIds || resolveActiveCountryIds(world, { ...opts, playerCountryId: playerId });
  const feesCollected = chargeOrganizationFees(world, orgs, activeIds, now);
  const activity = aiOrganizationActivity(world, orgs, activeIds, now, playerId);
  let votesResolved = 0;
  for (const org of orgs) {
    const before = org.votes.filter((v) => v.resolvedMonth === now).length;
    aiVoteForOpenBallots(world, org, now, playerId);
    votesResolved += Math.max(0, org.votes.filter((v) => v.resolvedMonth === now).length - before);
    if (!org.lastMeetingMonth || monthIndex(now) - monthIndex(org.lastMeetingMonth) >= 6) {
      holdOrganizationMeeting(world, org.id, now, { auto: true });
    }
  }
  expansion.organizationsLastUpdatedMonth = now;
  return {
    month: now, organizationCount: orgs.length, activeMembers: activeIds.length,
    feesCollected, applications: activity.applications, events: activity.events, votesResolved
  };
}

export function payOrganizationArrears(world, countryId, orgId, month = null) {
  const country = resolveCountry(world, countryId);
  const org = getOrganization(world, orgId);
  if (!country || !org) return { ok: false, reason: 'Country or organization not found.' };
  const ms = org.memberStates?.[String(country.id)];
  if (!ms) return { ok: false, reason: 'No assessed contribution record found.' };
  if ((ms.arrearsMonths || 0) <= 0 && ms.votingRights !== false) return { ok: false, reason: 'Assessed contributions are current.' };
  const now = month || currentMonth(world);
  const gdp = countryGdp(country);
  const annual = gdp * (org.feePctGdp / 100);
  const monthly = Math.round(annual / 12);
  const arrearsUsd = Math.max(monthly, monthly * Math.max(1, ms.arrearsMonths || 1) * 2);
  const charge = chargeTreasury(country, arrearsUsd);
  ms.feesPaidUsd = round((ms.feesPaidUsd || 0) + (charge.charged || 0), 0);
  if ((charge.debtAdded || 0) > arrearsUsd * 0.5) {
    return { ok: false, reason: 'Treasury could not cover arrears without heavy borrowing.', charge, arrearsUsd };
  }
  ms.arrearsMonths = 0;
  ms.votingRights = true;
  delete ms.suspendedMonth;
  ms.lastPaymentMonth = now;
  org.ledger.unshift({
    id: nextExpansionId(world, 'oled'), month: now, countryId: String(country.id), countryName: countryName(country),
    amountUsd: charge.charged || arrearsUsd, assessedUsd: arrearsUsd, shortfallUsd: charge.debtAdded || 0,
    note: 'Arrears settled; voting rights restored.'
  });
  if (org.ledger.length > 40) org.ledger.length = 40;
  pushOrgHistory(world, org, { month: now, type: 'contribution', title: `${countryName(country)} settled arrears`, detail: `Paid ${formatUsdShort(charge.charged || arrearsUsd)}; voting rights restored.` });
  return { ok: true, org, paidUsd: charge.charged || arrearsUsd, message: `Arrears settled; ${countryName(country)} regained voting rights in ${org.name}.` };
}

export function getOrganizationOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const orgs = ensureOrganizations(world);
  const activeId = String(country.id);
  const gdp = countryGdp(country);
  const organizations = orgs.map((org) => {
    const status = orgStatus(org, activeId);
    const ms = org.memberStates?.[activeId] || null;
    const openVotes = org.votes.filter((v) => v.status === 'open').map((vote) => {
      const tally = tallyOrganizationVote(world, org, vote);
      const canVote = status === 'member' && eligibleVoters(org).includes(activeId) && !vote.votes?.[activeId];
      return {
        ...vote, tally,
        canVote,
        myVote: vote.votes?.[activeId]?.choice || null,
        applicantName: vote.applicantId ? countryName(world.countries?.[vote.applicantId]) : null,
        targetName: vote.targetCountryId ? countryName(world.countries?.[vote.targetCountryId]) : null,
        sponsorName: vote.sponsorId ? countryName(world.countries?.[vote.sponsorId]) : null
      };
    });
    const resolvedVotes = org.votes.filter((v) => v.status !== 'open').slice(0, 6).map((vote) => ({
      ...vote,
      applicantName: vote.applicantId ? countryName(world.countries?.[vote.applicantId]) : null,
      targetName: vote.targetCountryId ? countryName(world.countries?.[vote.targetCountryId]) : null
    }));
    const pendingApplication = org.applications.find((app) => app.countryId === activeId && app.status === 'pending') || null;
    const pendingInvitation = org.invitations.find((inv) => inv.inviteeId === activeId && inv.status === 'pending') || null;
    const monthlyFeeUsd = org.feePctGdp > 0 && status === 'member' ? Math.round(gdp * (org.feePctGdp / 100) / 12) : 0;
    return {
      id: org.id,
      seedId: org.seedId,
      custom: Boolean(org.custom),
      name: org.name,
      abbreviation: org.abbreviation || '',
      type: org.type,
      typeLabel: org.typeLabel || ORG_TYPE_LABEL[org.type] || org.type,
      category: org.category || org.type,
      foundedMonth: org.foundedMonth,
      foundedYear: org.foundedYear,
      headquarters: org.headquarters || '',
      objectives: org.objectives || '',
      structure: org.structure || '',
      membershipRequirements: org.membershipRequirements || '',
      decisionRule: org.decisionRule || 'majority',
      votingThreshold: org.votingThreshold ?? 0.5,
      feePctGdp: org.feePctGdp || 0,
      commonBudgetUsdBn: org.commonBudgetUsdBn || 0,
      leadership: org.leadership || '',
      economic: Boolean(org.economic),
      currencyUnion: Boolean(org.currencyUnion),
      founderId: org.founderId ? String(org.founderId) : null,
      founderName: org.founderId ? countryName(world.countries?.[org.founderId]) : null,
      memberIds: org.memberIds,
      partnerIds: org.partnerIds,
      observerIds: org.observerIds,
      members: org.memberIds.map((id) => ({ ...countryBrief(world, id), status: 'member', votingRights: org.memberStates?.[id]?.votingRights !== false, arrearsMonths: org.memberStates?.[id]?.arrearsMonths || 0 })),
      partners: org.partnerIds.map((id) => countryBrief(world, id)),
      observers: org.observerIds.map((id) => countryBrief(world, id)),
      memberCount: org.memberIds.length,
      partnerCount: org.partnerIds.length,
      observerCount: org.observerIds.length,
      myStatus: status,
      myMembership: ms,
      myFeeMonthlyUsd: monthlyFeeUsd,
      myFeeAnnualUsd: monthlyFeeUsd * 12,
      myVotingRights: status === 'member' ? ms?.votingRights !== false : false,
      myArrearsMonths: ms?.arrearsMonths || 0,
      openVotes,
      resolvedVotes,
      decisions: org.decisions.slice(0, 10),
      meetings: org.meetings.slice(0, 8),
      history: org.history.slice(0, 12),
      ledger: org.ledger.slice(0, 8),
      applications: status === 'member' ? org.applications.filter((app) => app.status === 'pending').slice(0, 8) : [],
      pendingApplication,
      pendingInvitation,
      invitations: org.invitations.filter((inv) => inv.status === 'pending' && (status === 'member' || inv.inviteeId === activeId)).slice(0, 8),
      canApply: status === 'none' && !pendingApplication && !pendingInvitation && (!org.seedId || aiEligibleForOrg(org, country)),
      canInvite: status === 'member' && ms?.votingRights !== false,
      canPropose: status === 'member' && ms?.votingRights !== false,
      lastMeetingMonth: org.lastMeetingMonth,
      nextMeetingMonth: org.nextMeetingMonth,
      cohesion: org.cohesion
    };
  });
  const openVotes = [];
  const offerings = [];
  for (const org of organizations) {
    for (const vote of org.openVotes) {
      if (vote.canVote) openVotes.push({ ...vote, orgId: org.id, orgName: org.name, orgAbbreviation: org.abbreviation });
    }
    if (org.pendingInvitation) offerings.push({ kind: 'invitation', orgId: org.id, orgName: org.name, invitation: org.pendingInvitation });
    if (org.pendingApplication) offerings.push({ kind: 'application', orgId: org.id, orgName: org.name, application: org.pendingApplication });
  }
  return {
    countryId: activeId,
    organizations,
    openVotes,
    offerings,
    totals: {
      organizations: organizations.length,
      memberships: organizations.filter((org) => org.myStatus === 'member').length,
      partnerships: organizations.filter((org) => org.myStatus === 'partner').length,
      observer: organizations.filter((org) => org.myStatus === 'observer').length,
      monthlyFeesUsd: organizations.reduce((sum, org) => sum + org.myFeeMonthlyUsd, 0),
      openVotes: organizations.reduce((sum, org) => sum + org.openVotes.length, 0)
    },
    note: 'Seeded organizations use a documented 2025 baseline membership. Membership, fees, votes, meetings and relations are simulated; assessed contribution rates are modelled planning assumptions, not billed amounts.'
  };
}

/* ------------------------------------------------------------------ */
/* AI government                                                       */
/* ------------------------------------------------------------------ */

function isAICountry(world, country, playerId) {
  if (!country || !country.statecraft) return false;
  if (playerId && String(country.id) === playerId) return false;
  if (country.ai?.enabled === false) return false;
  return true;
}

function chooseProgramForDomain(domain, country, state, profile) {
  const soc = state;
  if (domain === 'health') {
    const h = soc.healthcare;
    if (!h) return null;
    if (h.capacity < 48 && !(h.programs || []).some((p) => p.programId === 'hospital-construction')) return 'hospital-construction';
    if (h.access < 52) return 'primary-care';
    if (h.emergencyPreparedness < 48) return 'emergency-reserve';
    if (h.quality < 50) return 'medical-research';
    return 'vaccination-campaign';
  }
  if (domain === 'education') {
    const e = soc.education;
    if (!e) return null;
    if (e.quality < 48) return 'teacher-funding';
    if (e.access < 55 || e.enrollmentPct < 70) return 'school-construction';
    if (e.vocationalPct < 30) return 'vocational';
    if (e.higherEducationPct < 32) return 'scholarships';
    return 'curriculum-reform';
  }
  if (domain === 'environment') {
    const env = soc.environment;
    if (!env) return null;
    if (env.waterStress > 58) return 'water-infrastructure';
    if (env.pollutionIndex > 54) return 'pollution-cleanup';
    if (env.climateRiskIndex > 55 || env.climateResilience < 42) return 'carbon-adaptation';
    if (env.disasterPreparedness < 45) return 'disaster-preparedness';
    if ((env.renewableSharePct || 0) < 25) return 'renewable-buildout';
    return 'reforestation';
  }
  if (domain === 'migration') {
    const m = soc.migration;
    if (!m) return null;
    if (m.crisis?.active) return 'reception-centres';
    if (m.receptionCapacity < 42) return 'reception-centres';
    if (m.borderCapacity < 42) return 'border-capacity';
    if (m.integrationIndex < 48) return 'integration-programme';
    return 'labor-matching';
  }
  if (domain === 'tourism') {
    const t = soc.tourism;
    if (!t) return null;
    if (t.promotionIndex < 42) return 'promotion-campaign';
    if (t.hotelCapacityIndex < 45) return 'hotel-capacity';
    if (t.attractionsIndex < 45) return 'attractions';
    if (t.connectivity < 45) return 'airport-expansion';
    return 'sustainable-tourism';
  }
  if (domain === 'media') {
    const m = soc.media;
    if (!m) return null;
    if (m.mediaFreedom < 48) return 'public-broadcaster';
    if (m.transparencyIndex < 45) return 'transparency-portal';
    if (m.informationIntegrity < 52) return 'media-literacy';
    return 'independent-journalism';
  }
  if (domain === 'judiciary') {
    const j = soc.judiciary;
    if (!j) return null;
    if (j.judicialIndependence < 52) return 'judicial-independence';
    if (j.corruptionIndex > 55) return 'anti-corruption-taskforce';
    if (j.caseBacklogIndex > 55) return 'court-digitization';
    if (j.accessToJustice < 46) return 'legal-aid';
    return 'judicial-training';
  }
  if (domain === 'culture') {
    const c = soc.culture;
    if (!c) return null;
    if (c.softPower < 48) return 'cultural-exports';
    if (c.languageReach < 38) return 'language-institutes';
    if (c.heritageIndex < 48) return 'heritage';
    return 'exchanges';
  }
  return null;
}

function domainNeedScore(domain, country, state, profile, priorities) {
  const priorityBoost = (label) => (priorities || []).some((p) => p === label) ? 0.25 : 0;
  if (domain === 'health') {
    const h = state.healthcare;
    return { score: clamp((70 - (h?.capacity ?? 50)) / 70, 0, 1) + ((h?.emergencies || []).some((e) => e.status === 'active') ? 0.35 : 0) + priorityBoost('Public health'), label: 'Public health' };
  }
  if (domain === 'education') {
    const e = state.education;
    return { score: clamp((68 - (e?.quality ?? 48)) / 70, 0, 1) + priorityBoost('Education & skills'), label: 'Education & skills' };
  }
  if (domain === 'environment') {
    const env = state.environment;
    const risk = Math.max(env?.waterStress ?? 30, env?.pollutionIndex ?? 35, env?.climateRiskIndex ?? 30) / 100;
    return { score: risk * 0.8 + priorityBoost('Climate resilience'), label: 'Climate resilience' };
  }
  if (domain === 'migration') {
    const m = state.migration;
    return { score: clamp((60 - (m?.receptionCapacity ?? 45)) / 70, 0, 0.7) + (m?.crisis?.active ? 0.4 : 0) + priorityBoost('Humanitarian'), label: 'Humanitarian' };
  }
  if (domain === 'tourism') {
    const t = state.tourism;
    return { score: clamp((55 - (t?.hotelCapacityIndex ?? 45)) / 100, 0, 0.5) + (profile.tourismArrivalsM > 5 ? 0.08 : 0), label: 'Tourism' };
  }
  if (domain === 'media') {
    const m = state.media;
    return { score: clamp((62 - (m?.mediaFreedom ?? 50)) / 90, 0, 0.7) + priorityBoost('Social cohesion'), label: 'Social cohesion' };
  }
  if (domain === 'judiciary') {
    const j = state.judiciary;
    return { score: clamp((j?.corruptionIndex ?? 45) / 120, 0, 0.65) + clamp((50 - (j?.judicialIndependence ?? 50)) / 90, 0, 0.45), label: 'Rule of law' };
  }
  if (domain === 'culture') {
    const c = state.culture;
    return { score: clamp((58 - (c?.softPower ?? 50)) / 100, 0, 0.55), label: 'Cultural diplomacy' };
  }
  if (domain === 'science') {
    return { score: clamp((66 - (state.science?.researchOutput ?? 45)) / 100, 0, 0.55) + priorityBoost('Innovation'), label: 'Innovation' };
  }
  return { score: 0, label: domain };
}

function decideAIProposal(world, country, result, month, profile) {
  if (!result?.proposal) return null;
  const proposal = result.proposal.status === 'pending' ? result.proposal : getProposal(world, result.proposal.id);
  if (!proposal || proposal.status !== 'pending') return { ok: true, auto: true, proposal: result.proposal };
  const debt = Number(country.economy?.fiscal?.publicDebtSharePct) || 0;
  const gdp = Math.max(1, countryGdp(country));
  const useScaled = (debt > 95 && proposal.costUsd > gdp * 0.0008) || (proposal.costUsd > gdp * 0.003 && seeded(`${country.id}|${proposal.id}|scale`, 0, 1) < 0.55);
  const optionId = useScaled ? 'scaled' : 'approve';
  const decision = decideProposal(world, proposal.id, 'accept', { optionId }, month);
  return decision;
}

function aiRespondHealth(world, country, month, actions) {
  const state = ensureSocietyState(world, country);
  const active = (state.healthcare?.emergencies || []).filter((e) => e.status === 'active');
  for (const emergency of active.slice(0, 2)) {
    const already = emergency.measures?.some((m) => m.month === month);
    if (already) continue;
    if (seeded(`${country.id}|${emergency.id}|${month}|health`, 0, 1) > 0.88) continue;
    let actionId = 'public-health-measures';
    if (emergency.severity >= 2.6) actionId = 'emergency-funding';
    else if (emergency.spreadIndex >= 55) actionId = 'public-health-measures';
    else if ((state.healthcare?.capacity || 0) < 58) actionId = 'regional-support';
    else actionId = 'public-communication';
    const result = respondToHealthEmergency(world, country.id, emergency.id, actionId, month);
    actions.push({ countryId: String(country.id), kind: 'health-emergency', title: `${emergency.label}: ${actionId}`, ok: result.ok, reason: result.reason || null });
  }
}

function aiMigrationCrisis(world, country, month, actions) {
  const state = ensureSocietyState(world, country);
  const crisis = state.migration?.crisis;
  if (!crisis?.active) return;
  const actionId = (state.migration.receptionCapacity || 0) < 45 ? 'asylum-processing' : (crisis.pressure || 0) >= 4 ? 'temporary-protection' : 'emergency-fund';
  const result = takeMigrationAction(world, country.id, actionId, month);
  actions.push({ countryId: String(country.id), kind: 'migration-crisis', title: actionId, ok: result.ok, reason: result.reason || null });
}

function runAIGovernmentCountry(world, country, month, activeIds, actions) {
  const profile = getCountryProfile(country);
  const state = ensureStatecraft(world, country);
  ensureEconomyState(world, country);
  ensureSocietyState(world, country);
  ensureMilitaryState(world, country);
  const priorities = state.cabinet?.priorities || [];
  const capacity = clamp((profile.researchCapacity * 0.5 + profile.industry * 0.35 + (country.government?.stability ?? 55) * 0.25) / 100, 0.3, 0.95);

  aiRespondHealth(world, country, month, actions);
  aiMigrationCrisis(world, country, month, actions);

  // Environment treaty accession for countries with open civic space and high climate exposure.
  const expansion = ensureExpansionState(world);
  const hasParis = expansion.climateAgreements.some((m) => m.countryId === String(country.id) && m.agreementId === 'paris-2015' && m.status === 'active');
  if (!hasParis && seeded(`${country.id}|${month}|paris`, 0, 1) < 0.05 + (profile.climateRisk > 50 ? 0.05 : 0)) {
    const result = joinClimateAgreement(world, country.id, 'paris-2015', {}, month);
    if (result.ok) {
      const decision = decideAIProposal(world, country, result, month, profile);
      actions.push({ countryId: String(country.id), kind: 'climate-agreement', title: result.proposal?.title, ok: Boolean(decision?.ok), reason: decision?.reason || null });
    }
  }

  const activityRoll = seeded(`${country.id}|${month}|aiact`, 0, 1);
  const actThreshold = 0.18 + capacity * 0.28;
  if (activityRoll > actThreshold) return;

  // Pick the most pressing social domain using real state indicators.
  const domains = ['health', 'education', 'environment', 'migration', 'tourism', 'media', 'judiciary', 'culture', 'science'];
  let bestDomain = null;
  let bestScore = 0;
  for (const domain of domains) {
    if (domain === 'health' && (state.healthcare?.emergencies || []).some((e) => e.status === 'active')) continue;
    const need = domainNeedScore(domain, country, state, profile, priorities);
    const jitter = seeded(`${country.id}|${month}|${domain}|need`, 0, 0.18);
    if (need.score + jitter > bestScore) { bestScore = need.score + jitter; bestDomain = domain; }
  }
  if (!bestDomain) return;
  if (bestScore < 0.22 && activityRoll > 0.08) return;

  if (bestDomain === 'science') {
    const cats = SCIENCE_CATEGORIES.map((cat) => ({ cat, level: state.science?.categories?.[cat.id]?.level ?? 30 }));
    cats.sort((a, b) => a.level - b.level);
    const pick = cats[hash32(`${country.id}|${month}|science`) % Math.min(4, cats.length)] || cats[0];
    const result = launchScienceProject(world, country.id, { categoryId: pick.cat.id, scale: capacity > 0.6 ? 1 : 0.75 }, month);
    if (result.ok) {
      const decision = decideAIProposal(world, country, result, month, profile);
      actions.push({ countryId: String(country.id), kind: 'science', title: result.proposal?.title, ok: Boolean(decision?.ok), reason: decision?.reason || null });
    }
    return;
  }

  const programId = chooseProgramForDomain(bestDomain, country, state, profile);
  if (!programId) return;
  const result = launchSocietyProgram(world, country.id, bestDomain, programId, month, {});
  if (!result.ok) return;
  const decision = decideAIProposal(world, country, result, month, profile);
  actions.push({ countryId: String(country.id), kind: bestDomain, title: result.proposal?.title, ok: Boolean(decision?.ok), reason: decision?.reason || null });

  // Media policy: AI governments with open institutions may strengthen expression protections, never restrict.
  if (bestDomain === 'media' && state.media && state.media.policy !== 'protected' && profile.mediaFreedom >= 55 && seeded(`${country.id}|${month}|mediapolicy`, 0, 1) < 0.35) {
    const policyResult = setMediaPolicy(world, country.id, 'protected', month);
    if (policyResult.ok) {
      const decision = decideAIProposal(world, country, policyResult, month, profile);
      actions.push({ countryId: String(country.id), kind: 'media-policy', title: policyResult.proposal?.title, ok: Boolean(decision?.ok), reason: decision?.reason || null });
    }
  }
}

function runAIGovernmentEconomy(world, country, month, actions) {
  const profile = getCountryProfile(country);
  const state = ensureStatecraft(world, country);
  ensureEconomyState(world, country);
  const energy = state.energy;
  const capacity = clamp((profile.researchCapacity * 0.5 + profile.industry * 0.35 + (country.government?.stability ?? 55) * 0.25) / 100, 0.3, 0.95);
  const priorities = state.cabinet?.priorities || [];

  // Energy programmes for import-dependent or transition-lagging economies.
  if (energy && seeded(`${country.id}|${month}|energy`, 0, 1) < 0.07 + capacity * 0.07) {
    const activeProgramIds = new Set((energy.programs || []).map((p) => p.programId));
    let programId = null;
    if (energy.importDependencyPct > 48 && !activeProgramIds.has('supplier-diversification')) programId = 'supplier-diversification';
    else if ((energy.policies?.renewableTargetPct || 0) - (energy.renewableSharePct || 0) > 12 && !activeProgramIds.has('renewable-buildout')) programId = 'renewable-buildout';
    else if (energy.efficiencyPct < 38 && !activeProgramIds.has('efficiency-drive')) programId = 'efficiency-drive';
    else if (energy.supplySecurityIndex < 48 && !activeProgramIds.has('grid-modernization')) programId = 'grid-modernization';
    if (programId) {
      const result = launchEnergyProgram(world, country.id, programId, month);
      if (result.ok) {
        const decision = decideAIProposal(world, country, result, month, profile);
        actions.push({ countryId: String(country.id), kind: 'energy', title: result.proposal?.title, ok: Boolean(decision?.ok), reason: decision?.reason || null });
      }
    }
  }

  // Regional investment in lagging rural regions.
  if (seeded(`${country.id}|${month}|region`, 0, 1) < 0.05 + capacity * 0.06) {
    const regional = getRegionalOverview(world, country.id);
    const rural = regional?.regions?.find((r) => r.type === 'rural');
    if (rural && rural.developmentLevel < 58) {
      const optionId = rural.accessibility < 45 ? 'infrastructure' : rural.condition < 45 ? 'water' : rural.quality < 45 ? 'public-services' : 'development';
      const result = launchRegionalProgram(world, country.id, { optionId, regionId: rural.id, scale: 0.8 }, month);
      if (result.ok) {
        const decision = decideAIProposal(world, country, result, month, profile);
        actions.push({ countryId: String(country.id), kind: 'regional', title: result.proposal?.title, ok: Boolean(decision?.ok), reason: decision?.reason || null });
      }
    }
  }

  // Visa facilitation for tourism-oriented economies with open institutions.
  if (state.tourism && profile.tourismArrivalsM > 2 && state.tourism.visaPolicy === 'standard' && profile.mediaFreedom >= 55 && seeded(`${country.id}|${month}|visa`, 0, 1) < 0.04) {
    const result = setVisaPolicy(world, country.id, 'facilitated', month);
    if (result.ok) {
      const decision = decideAIProposal(world, country, result, month, profile);
      actions.push({ countryId: String(country.id), kind: 'visa', title: result.proposal?.title, ok: Boolean(decision?.ok), reason: decision?.reason || null });
    }
  }

  // Science partnership for research-capable economies.
  if (state.science && profile.researchCapacity > 45 && seeded(`${country.id}|${month}|scipartner`, 0, 1) < 0.025) {
    const partners = activePartnerCandidates(world, country, 6);
    if (partners.length) {
      const partnerId = partners[hash32(`${country.id}|${month}|partner`) % partners.length];
      const category = SCIENCE_CATEGORIES[hash32(`${country.id}|${month}|scicat`) % SCIENCE_CATEGORIES.length];
      const exists = (state.science.partnerships || []).some((p) => p.partnerCountryId === String(partnerId) && p.categoryId === category.id && p.status === 'active');
      if (!exists) {
        const result = establishSciencePartnership(world, country.id, partnerId, category.id, month);
        if (result.ok) {
          const decision = decideAIProposal(world, country, result, month, profile);
          actions.push({ countryId: String(country.id), kind: 'science-partnership', title: result.proposal?.title, ok: Boolean(decision?.ok), reason: decision?.reason || null });
        }
      }
    }
  }
}

function activePartnerCandidates(world, country, limit = 6) {
  return Object.values(world.countries || {})
    .filter((other) => String(other.id) !== String(country.id) && countryGdp(other) > 2e10)
    .map((other) => ({ id: String(other.id), rel: relationBetween(world, country.id, other.id) }))
    .filter((item) => item.rel >= 15)
    .sort((a, b) => b.rel - a.rel)
    .slice(0, limit)
    .map((item) => item.id);
}

function runAIGovernmentMilitary(world, country, month, actions) {
  const profile = getCountryProfile(country);
  const state = ensureStatecraft(world, country);
  const cycle = monthIndex(month) % 4;
  const phase = hash32(`${country.id}|mil`) % 4;
  if (cycle !== phase) return;
  if (seeded(`${country.id}|${month}|military`, 0, 1) > 0.45) return;
  if (profile.defenseSpend < 4e8) return;
  const recs = getAIMilitaryRecommendations(world, country, month);
  if (!recs.length) return;
  const rec = recs.find((r) => r.priority === 'high') || recs[0];
  let result = null;
  let kind = rec.kind;
  if (rec.kind === 'modernize') {
    result = modernizeMilitaryFleet(world, country.id, { scale: 1 }, month);
  } else if (rec.kind === 'procure') {
    const input = { categoryId: rec.categoryId, quantity: Math.max(1, Math.round(rec.quantity * (profile.highIncome ? 1 : 0.5))), coProduction: false };
    if (!rec.domestic && rec.supplierIso3) input.supplierIso3 = rec.supplierIso3;
    result = orderMilitaryProcurement(world, country.id, input, month);
  } else if (rec.kind === 'support') {
    result = signSupportContract(world, country.id, { scopeId: rec.scopeId || 'fleet-sustainment', durationMonths: rec.durationMonths || 24 }, month);
  } else if (rec.kind === 'industry') {
    result = fundDefenseIndustry(world, country.id, { focus: rec.focus || 'domestic capacity', scale: rec.scale || 1 }, month);
    if (!result?.ok) result = launchDefenseResearch(world, country.id, { focus: 'industrial resilience', scale: 1 }, month);
  }
  if (result?.ok) {
    const decision = decideAIProposal(world, country, result, month, profile);
    actions.push({ countryId: String(country.id), kind: `military-${kind}`, title: result.proposal?.title || result.message, ok: Boolean(decision?.ok !== false), reason: decision?.reason || null });
  }
}

export function runAIGovernment(world, month = null, opts = {}) {
  const now = month || currentMonth(world);
  const playerId = getPlayerCountryId(world, opts);
  const activeIds = opts.activeIds || ensureExpansionState(world).activeCountryIds || resolveActiveCountryIds(world, { ...opts, playerCountryId: playerId });
  const actions = [];
  let countries = 0;
  for (const id of activeIds) {
    const country = world.countries?.[String(id)];
    if (!isAICountry(world, country, playerId)) continue;
    countries += 1;
    try {
      runAIGovernmentCountry(world, country, now, activeIds, actions);
      runAIGovernmentEconomy(world, country, now, actions);
      runAIGovernmentMilitary(world, country, now, actions);
    } catch {
      /* AI decision failure must not break monthly advancement */
    }
    if (actions.length > 90) break;
  }
  const expansion = ensureExpansionState(world);
  expansion.lastAIGovernmentMonth = now;
  return { month: now, countries, actions };
}

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

export function getStatecraftNotifications(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return [];
  const id = String(country.id);
  const state = ensureStatecraft(world, country);
  const expansion = ensureExpansionState(world);
  const list = [];

  for (const proposal of getPendingProposals(world, id).slice(0, 6)) {
    list.push({
      id: `sc-prop-${proposal.id}`, kind: 'proposal', window: 'government',
      title: `Proposal awaiting decision: ${proposal.title}`,
      detail: `${proposal.ministryId} · ${proposal.costUsd > 0 ? formatUsdShort(proposal.costUsd) : 'no direct outlay'} · due ${proposal.deadlineMonth}`,
      href: 'government'
    });
  }
  const tradeOffers = expansion.trade.offers || [];
  const awaitingPlayer = tradeOffers.filter((o) => {
    if (o.status !== 'pending') return false;
    const fromId = String(o.fromCountryId);
    const toId = String(o.toCountryId);
    if (toId === id) return String(o.lastCounterBy || '') !== id;
    if (fromId === id) return Boolean(o.lastCounterBy) && String(o.lastCounterBy) !== id;
    return false;
  });
  for (const offer of awaitingPlayer.slice(0, 5)) {
    const fromId = String(offer.fromCountryId);
    const toId = String(offer.toCountryId);
    const partnerId = fromId === id ? toId : fromId;
    const partnerName = countryName(resolveCountry(world, partnerId)) || 'Counterparty';
    const isPackage = offer.kind === 'package';
    const modeLabel = TRADE_PACKAGE_MODES.find((m) => m.id === offer.mode)?.label || (offer.mode || 'trade').replace(/-/g, ' ');
    const legProducts = isPackage ? (offer.legs || []).map((l) => l.productName || l.productId).filter(Boolean) : [];
    const productLabel = legProducts.length ? legProducts.slice(0, 2).join(', ') + (legProducts.length > 2 ? ` +${legProducts.length - 2} more` : '') : String(offer.productId || 'goods').replace(/-/g, ' ');
    const countered = Boolean(offer.lastCounterBy) && String(offer.lastCounterBy) === partnerId;
    let title;
    if (countered) title = `${partnerName} sent a counter-proposal on ${offer.id}: ${productLabel}`;
    else if (isPackage) title = `${partnerName} has submitted a ${modeLabel.toLowerCase()} proposal${legProducts.length ? `: ${productLabel}` : ''}`;
    else title = `${partnerName} has submitted a ${productLabel} trade proposal (${offer.quantity} units)`;
    const years = Math.max(0.5, Math.round(((offer.durationMonths || 12) / 12) * 10) / 10);
    const detail = `${offer.id} · ${isPackage ? `${(offer.legs || []).length} leg(s) · ${offer.currency || 'USD'}` : 'single product'} · ${formatUsdShort(offer.totalValueUsd)} · ${years} yr · expires ${offer.expiresMonth}`;
    list.push({
      id: `sc-trade-${offer.id}`, kind: 'trade', window: 'trade',
      title, detail, href: 'trade',
      key: `trade-${partnerId}`, tab: 'offers', partnerId, offerId: offer.id, packageKind: isPackage ? 'package' : 'single',
      actions: ['accept', 'reject', 'negotiate', 'view-country', 'contract-details']
    });
  }
  const recentContracts = (expansion.trade.contracts || [])
    .filter((c) => c.status === 'active' && (String(c.sellerId) === id || String(c.buyerId) === id))
    .slice(-2)
    .reverse();
  for (const c of recentContracts) {
    const partnerId = String(c.sellerId) === id ? String(c.buyerId) : String(c.sellerId);
    const partnerName = countryName(resolveCountry(world, partnerId)) || 'Counterparty';
    list.push({
      id: `sc-contract-${c.id}`, kind: 'trade-contract', window: 'trade',
      title: `Active trade contract ${c.id} with ${partnerName}`,
      detail: `${String(c.productId || '').replace(/-/g, ' ')} · ${formatUsdShort(c.totalValueUsd)} · deliveries ${c.deliveriesCompleted ?? 0}/${c.deliveriesTotal ?? 0} · compliance ${Math.round(c.complianceScore ?? 100)}%`,
      href: 'trade',
      key: `trade-${partnerId}`, tab: 'contracts', partnerId, contractId: c.id,
      actions: ['view-contract', 'view-country']
    });
  }
  const agreementNegotiations = (world.diplomacy?.agreementNegotiations || []).filter((n) => {
    if (n.status !== 'pending') return false;
    const participants = (n.participants || [n.proposerId, n.targetId]).map(String);
    if (!participants.includes(id)) return false;
    const lastCounter = n.lastCounterBy ? String(n.lastCounterBy) : '';
    if (lastCounter) return lastCounter !== id;
    return String(n.targetId) === id;
  });
  for (const negotiation of agreementNegotiations.slice(0, 4)) {
    const otherId = String(negotiation.proposerId) === id ? String(negotiation.targetId) : String(negotiation.proposerId);
    const otherName = countryName(resolveCountry(world, otherId)) || 'Counterparty';
    const def = agreementDefinition(negotiation.type);
    const countered = Boolean(negotiation.lastCounterBy);
    const title = countered
      ? `${otherName} sent a counter-proposal on ${def?.label || negotiation.type}`
      : `${otherName} proposes ${def?.label || negotiation.type}`;
    const years = Math.max(0.5, Math.round(((negotiation.durationMonths || 48) / 12) * 10) / 10);
    const detail = `${negotiation.id} · ${years} yr · ${(negotiation.objectives || []).slice(0, 1).join('') || def?.description || 'International agreement'} · expires ${negotiation.expiresMonth}`;
    list.push({
      id: `sc-agn-${negotiation.id}`, kind: 'agreement', window: 'diplomacy',
      title, detail, href: 'diplomacy',
      key: 'diplomacy', tab: 'agreements', partnerId: otherId, negotiationId: negotiation.id,
      actions: ['negotiate', 'view-country']
    });
  }
  for (const proposal of (expansion.investment.proposals || []).filter((p) => p.targetCountryId === id && p.status === 'pending').slice(0, 4)) {
    list.push({
      id: `sc-inv-${proposal.id}`, kind: 'investment', window: 'investment',
      title: `Investment proposal from ${proposal.sponsorName}`,
      detail: `${proposal.type} · ${formatUsdShort(proposal.amountUsd)} · ${proposal.equitySharePct}% equity`,
      href: 'investment'
    });
  }
  const society = ensureSocietyState(world, country);
  for (const emergency of (society.healthcare?.emergencies || []).filter((e) => e.status === 'active').slice(0, 3)) {
    list.push({
      id: `sc-health-${emergency.id}`, kind: 'health', window: 'healthcare',
      title: `${emergency.label} — severity ${emergency.severity}/5`,
      detail: `Spread index ${emergency.spreadIndex}; ${emergency.measures?.length || 0} measure(s) applied.`,
      href: 'healthcare'
    });
  }
  if (society.migration?.crisis?.active) {
    list.push({
      id: 'sc-migration-crisis', kind: 'migration', window: 'migration',
      title: 'Displacement crisis response required',
      detail: society.migration.crisis.origin,
      href: 'migration'
    });
  }
  const orgOverview = getOrganizationOverview(world, country);
  if (orgOverview) {
    for (const vote of orgOverview.openVotes.slice(0, 5)) {
      list.push({
        id: `sc-vote-${vote.id}`, kind: 'organization', window: 'organizations',
        title: `Vote in ${vote.orgName}: ${vote.title}`,
        detail: `Closes ${vote.deadlineMonth}; ${vote.tally.yesPct}% current support (threshold ${vote.tally.thresholdPct}%).`,
        href: 'organizations'
      });
    }
    for (const item of orgOverview.offerings) {
      if (item.kind === 'invitation') {
        list.push({
          id: `sc-invite-${item.invitation.id}`, kind: 'organization', window: 'organizations',
          title: `${item.orgName} invited ${countryName(country)} to apply`,
          detail: 'Response requested before tabling a membership vote.',
          href: 'organizations'
        });
      } else if (item.kind === 'application') {
        list.push({
          id: `sc-app-${item.application.id}`, kind: 'organization', window: 'organizations',
          title: `Membership application pending: ${item.orgName}`,
          detail: `Submitted ${item.application.submittedMonth}; decision by member vote.`,
          href: 'organizations'
        });
      }
    }
  }
  for (const decision of (getPendingPresidentialSecurityDecisions(world, id) || []).slice(0, 3)) {
    list.push({
      id: `sc-security-${decision.id || decision.incidentId}`, kind: 'security', window: 'security',
      title: `Exceptional authorization requested: ${decision.title || decision.incidentTitle || 'security incident'}`,
      detail: 'Constitutionally constrained decision for the head of government.',
      href: 'security'
    });
  }
  return list;
}

/* ------------------------------------------------------------------ */
/* Re-exports for UI and integration                                   */
/* ------------------------------------------------------------------ */

export {
  createExpansionState, ensureExpansionState, ensureStatecraft, getAuthority, getPendingProposals,
  getProposal, decideProposal, getCabinetOverview, getMinistries, getMinister,
  ensureEconomyState, advanceEconomyMonth, launchEnergyProgram, takeEnergyAction, setEnergyPolicy,
  proposeTradeOffer, respondTradeOffer, proposeTradePackage, evaluateTradePackage, evaluateTradeOffer,
  estimateTradePackageValue, getPartnerTradeProfile, generateAITradePackages, buildPackageCounterLegs,
  TRADE_CURRENCIES, TRADE_CURRENCY_NOTE, TRADE_PACKAGE_MODES, agreementDefinition, respondInvestmentProposal, respondRenegotiation,
  decideCentralBankPolicy, requestCentralBankReview, getEnergyOverview, getProductionOverview,
  getTradeOverview, getInvestmentOverview, getCentralBankOverview, formatUsdShort,
  ensureSocietyState, advanceSocietyMonth, launchSocietyProgram, launchRegionalProgram, setRegionalBudget,
  joinClimateAgreement, withdrawClimateAgreement, triggerClimateEvent, triggerHealthEmergency,
  respondToHealthEmergency, triggerMigrationCrisis, takeMigrationAction, launchScienceProject,
  establishSciencePartnership, setVisaPolicy, setMediaPolicy, fileMajorCase, resolveMajorCase,
  attemptCourtInterference, introduceLegislation, getEnvironmentOverview, getHealthcareOverview,
  getEducationOverview, getMigrationOverview, getScienceOverview, getTourismOverview,
  getMediaOverview, getJudiciaryOverview, getCultureOverview, getRegionalOverview,
  ensureMilitaryState, advanceMilitaryMonth, getAIMilitaryRecommendations, orderMilitaryProcurement,
  cancelMilitaryProcurement, modernizeMilitaryFleet, retireMilitaryEquipment, fundDefenseIndustry,
  launchDefenseResearch, signSupportContract, proposeDefenseCooperation, quoteProcurement,
  getForceReadiness, getMilitaryOverview
};
