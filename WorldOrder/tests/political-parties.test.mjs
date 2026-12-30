import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountryModel } from '../src/country.js';
import { LEADER_DATA } from '../src/world-baseline-data.js';
import { ISO3_TO_NUMERIC } from '../src/statecraft-utils.js';
import {
  createWorldState, makeSaveEnvelope, parseSave, restoreWorldState, SAVE_FORMAT_VERSION
} from '../src/world-state.js';
import * as Politics from '../src/politics.js?v=19';
import { hydrateWorldStatecraft } from '../src/statecraft.js?v=3';
import { createProposal, decideProposal } from '../src/statecraft-governance.js?v=3';
import { advanceWorldNewsMonth } from '../src/world-news.js';
import { windowDefinitions } from '../src/ui/windows/index.js?v=42';

function modelFor(iso, id = ISO3_TO_NUMERIC[iso]) {
  const model = createCountryModel({ properties: { id: id || `syn-${iso}`, name: LEADER_DATA[iso].country } });
  model.identity.iso3 = iso;
  return model;
}

// Keep behavior tests independent from the changing real-world party snapshot.
// The full baseline and sourced party data are covered by global-strategy tests.
function installPoliticalTestScenario(country, iso) {
  const scenarios = {
    DEU: {
      population: 80_000_000,
      coalition: ['deu-cdu'],
      leaderParty: 'CDU',
      parties: [
        { id: 'deu-cdu', name: 'CDU', abbreviation: 'CDU', leader: 'Friedrich Merz', ideology: 'conservative', ideologyPosition: 30, supportPct: 46.43, seats: 130, role: 'governing' },
        { id: 'deu-reform-coalition', name: 'Reform Coalition', abbreviation: 'RC', leader: 'Reform Coalition nominee', leaderModeled: true, ideology: 'social democracy', ideologyPosition: -20, supportPct: 30.71, seats: 86, role: 'opposition' },
        { id: 'deu-civic-opposition', name: 'Civic Opposition', abbreviation: 'CO', leader: 'Civic Opposition nominee', leaderModeled: true, ideology: 'social liberalism', ideologyPosition: -5, supportPct: 22.86, seats: 64, role: 'opposition' }
      ]
    },
    USA: {
      population: 330_000_000,
      coalition: ['usa-republican-party'],
      leaderParty: 'Republican Party',
      parties: [
        { id: 'usa-republican-party', name: 'Republican Party', abbreviation: 'GOP', leader: 'Donald Trump', ideologyPosition: 35, supportPct: 54, seats: 270, role: 'governing' },
        { id: 'usa-reform-coalition', name: 'Reform Coalition', abbreviation: 'RC', leader: 'Reform Coalition nominee', ideologyPosition: -15, supportPct: 46, seats: 180, role: 'opposition' }
      ]
    },
    CHN: {
      population: 1_400_000_000,
      coalition: ['chn-chinese-communist-party'],
      leaderParty: 'Chinese Communist Party',
      parties: [
        { id: 'chn-chinese-communist-party', name: 'Chinese Communist Party', abbreviation: 'CCP', leader: 'Xi Jinping', ideologyPosition: 35, supportPct: 100, seats: 3000, role: 'governing' }
      ]
    }
  };
  const scenario = scenarios[iso];
  if (!scenario) return;
  const government = country.government;
  country.population.total = scenario.population;
  government.parties = scenario.parties.map((party) => ({ ...party, eligible: true, modeled: true }));
  government.coalitionPartyIds = [...scenario.coalition];
  government.leaderParty = scenario.leaderParty;
  government.parliament = {
    name: government.legislature || 'Parliament',
    system: iso === 'USA' ? 'presidential' : 'parliamentary',
    seats: null,
    seatsModeled: true,
    composition: scenario.parties.map((party) => ({ partyId: party.id, partyName: party.name, seats: party.seats, votePct: party.supportPct }))
  };
  government.lastElectionDate = '2025-02-01';
  government.electionCalendar = [{ type: 'legislative', method: 'proportional', competitive: iso !== 'CHN', nextDate: '2029-02-01', status: 'scheduled' }];
}

function worldFor(isos = ['DEU']) {
  const world = createWorldState(isos.map((iso) => modelFor(iso)), { baseline: true, date: '2026-01-01', month: '2026-01' });
  for (const iso of isos) installPoliticalTestScenario(world.countries[ISO3_TO_NUMERIC[iso]], iso);
  return world;
}

function bill(overrides = {}) {
  return {
    title: 'Reform Bill',
    ministryId: 'finance',
    issue: 'taxation',
    policyPosition: 80,
    sponsor: 'government',
    sponsorPartyId: 'deu-cdu',
    explanation: 'Cut taxes for households and firms',
    politicalExplanation: 'The government argues lower taxes will raise investment and growth.',
    financialImpact: { costUsd: 20, summary: 'Tax cut of 20 billion USD' },
    expectedConsequences: ['Higher investment', 'Lower revenue in the short term'],
    effects: { approval: -0.5, growth: 0.3 },
    ...overrides
  };
}

function setBadConditions(country) {
  country.government.approval = 20;
  country.government.stability = 28;
  country.government.integrity = 38;
  country.economy.growth = -3;
  country.economy.inflation = 11;
  country.economy.unemployment = 12;
}

test('1. every multi-party system exposes complete AI party records and detailed profiles', () => {
  const world = worldFor(['DEU', 'USA', 'CHN', 'SAU']);
  for (const [iso, id] of [['DEU', '276'], ['USA', '840'], ['CHN', '156']]) {
    const ov = Politics.getPoliticalPartiesOverview(world, id);
    assert.ok(ov, `${iso} overview exists`);
    assert.equal(ov.countryId, id);
    assert.ok(ov.parties.length >= 1, `${iso} has parties`);
    for (const party of ov.parties) {
      for (const key of ['id', 'name', 'abbreviation', 'leader', 'ideologyPosition', 'ideologyLabel', 'platformSummary',
        'supportPct', 'seats', 'unity', 'campaignFundsUsd', 'politicalInfluence', 'inGovernment', 'coalitionPartnerIds',
        'rivals', 'primaryObjective', 'eligible']) {
        assert.ok(key in party, `${iso} ${party.name} exposes ${key}`);
      }
      assert.equal(typeof party.supportPct, 'number');
      assert.equal(typeof party.seats, 'number');
      assert.equal(typeof party.unity, 'number');
      assert.ok(party.campaignFundsUsd >= 0);
      assert.ok(party.politicalInfluence >= 0 && party.politicalInfluence <= 100);
      assert.ok(Array.isArray(party.coalitionPartnerIds));
      assert.ok(Array.isArray(party.rivals));
      assert.equal(typeof party.primaryObjective, 'string');
    }
    assert.ok(ov.totalSupport >= 99 && ov.totalSupport <= 101, `${iso} active support totals about 100%`);
  }

  const sa = Politics.getPoliticalPartiesOverview(world, '682');
  assert.equal(sa.parties.length, 0);
  assert.equal(sa.system.competitiveLegislature, false);

  const profile = Politics.getPartyProfile(world, '276', 'deu-cdu');
  assert.ok(profile);
  assert.equal(profile.id, 'deu-cdu');
  assert.equal(profile.countryName, 'Germany');
  assert.ok(profile.abbreviation);
  assert.ok(profile.leader);
  assert.ok(profile.platform && typeof profile.platform.economicAxis === 'number' && typeof profile.platform.socialAxis === 'number');
  assert.ok(profile.platform.economy && profile.platform.society);
  assert.ok(profile.electionPromises.length >= 2);
  assert.ok(profile.voterDemographics.modeled, 'demographics are explicitly modeled');
  assert.match(profile.voterDemographics.source, /not survey data/i);
  assert.ok(profile.voterDemographics.groups.length >= 3);
  assert.ok(profile.voterDemographics.ageSupport && profile.voterDemographics.regionalSupport);
  assert.ok(profile.leadership && profile.leadership.parliamentaryGroupLeader);
  assert.ok(profile.internalFactions.length >= 2);
  assert.ok(profile.objectives && profile.objectives.primary && profile.objectives.goals.length >= 2);
  assert.ok(profile.relationships.length >= 2);
  assert.ok(profile.relationships.every((rel) => rel.otherParty && typeof rel.score === 'number'));
  assert.equal(profile.modeled, true, 'baseline party has modeled fields flagged');
});

test('2. constitutional systems differ and opposition reacts contextually instead of automatically', () => {
  const de = worldFor(['DEU']).countries['276'];
  const us = worldFor(['USA']).countries['840'];
  const gb = worldFor(['GBR']).countries['826'];
  const fr = worldFor(['FRA']).countries['250'];
  const cn = worldFor(['CHN']).countries['156'];
  const sa = worldFor(['SAU']).countries['682'];
  const caps = Object.fromEntries(Object.entries({ de, us, gb, fr, cn, sa }).map(([key, country]) => [key, Politics.getPoliticalCapabilities(country)]));
  assert.equal(caps.de.system, 'parliamentary');
  assert.equal(caps.us.system, 'presidential');
  assert.equal(caps.gb.system, 'constitutional-monarchy');
  assert.equal(caps.fr.system, 'semi-presidential');
  assert.equal(caps.cn.system, 'one-party');
  assert.equal(caps.sa.system, 'absolute-monarchy');
  assert.equal(caps.de.canNoConfidence, true);
  assert.equal(caps.gb.canNoConfidence, true);
  assert.equal(caps.fr.canNoConfidence, true);
  assert.equal(caps.us.canNoConfidence, false);
  assert.equal(caps.cn.canNoConfidence, false);
  assert.equal(caps.sa.canNoConfidence, false);
  assert.equal(caps.us.parliamentaryConfidence, false);
  assert.equal(caps.de.parliamentaryConfidence, true);
  assert.equal(caps.us.competitiveLegislature, true);
  assert.equal(caps.cn.competitiveLegislature, false);
  assert.equal(caps.sa.competitiveLegislature, false);
  assert.equal(caps.us.coalitionModel, 'legislative-coalition');
  assert.equal(caps.de.coalitionModel, 'governing-coalition');
  assert.equal(caps.cn.coalitionModel, 'non-competitive');

  const good = worldFor(['DEU']);
  const goodDe = good.countries['276'];
  Object.assign(goodDe.government, { approval: 78, stability: 82, integrity: 72 });
  Object.assign(goodDe.economy, { growth: 4, inflation: 2, unemployment: 3 });
  for (const party of goodDe.government.parties) if (!goodDe.government.coalitionPartyIds.includes(party.id)) party.ideologyPosition = 20;
  const supportive = Politics.evaluateOppositionActions(good, '276', '2026-03');
  assert.ok(supportive.length >= 2);
  assert.ok(supportive.every((action) => action.type === 'support' && action.tone === 'support'));
  assert.ok(supportive.every((action) => /welcomes the government's direction/i.test(action.statement)));
  assert.equal(Politics.getOppositionOverview(good, '276').competitive, true);

  const bad = worldFor(['DEU']);
  const badDe = bad.countries['276'];
  setBadConditions(badDe);
  const critical = Politics.evaluateOppositionActions(bad, '276', '2026-03');
  assert.ok(critical.length >= 2);
  assert.ok(critical.every((action) => action.type === 'criticize' && action.tone === 'opposition'));
  assert.ok(critical.every((action) => /criticises/i.test(action.statement)));
  assert.notEqual(critical[0].partyId, critical[1].partyId, 'each opposition party acts independently');

  const preMature = Politics.evaluateOppositionActions(bad, '276', '2026-12', { allowNoConfidence: false });
  assert.ok(preMature.every((action) => action.type !== 'no-confidence'), 'no-confidence is not automatic');
  const mature = Politics.evaluateOppositionActions(bad, '276', '2027-02', { mature: true, allowNoConfidence: true });
  assert.ok(mature.some((action) => action.type === 'no-confidence'));
  const state = Politics.politicalCountryState(bad, '276');
  assert.ok(state.confidenceVotes.some((vote) => vote.type === 'no-confidence' && vote.passed === true && vote.governmentSurvives === false));
  assert.ok(badDe.government.history.some((entry) => entry.type === 'government-resigned'));
  assert.ok(bad.events.some((event) => event.type === 'no-confidence-vote' && event.passed === true));

  const usWorld = worldFor(['USA']);
  const usCountry = usWorld.countries['840'];
  setBadConditions(usCountry);
  const usActions = Politics.evaluateOppositionActions(usWorld, '840', '2027-02', { mature: true, allowNoConfidence: true });
  assert.ok(usActions.length >= 1);
  assert.ok(usActions.every((action) => action.type !== 'no-confidence'), 'presidential system never generates a no-confidence motion');
  const usVote = Politics.callConfidenceVote(usWorld, '840', '2027-02');
  assert.equal(usVote.called, false);
  assert.match(usVote.reason, /Presidential systems separate the executive from parliamentary confidence/i);

  const cnWorld = worldFor(['CHN']);
  assert.deepEqual(Politics.evaluateOppositionActions(cnWorld, '156', '2027-02', { mature: true, allowNoConfidence: true }), []);
  const cnVote = Politics.callConfidenceVote(cnWorld, '156', '2027-02');
  assert.equal(cnVote.called, false);
  assert.match(cnVote.reason, /single-party/i);
  const saVote = Politics.callConfidenceVote(worldFor(['SAU']), '682', '2027-02');
  assert.equal(saVote.called, false);
  assert.match(saVote.reason, /absolute monarchy/i);

  const deWorld = worldFor(['DEU']);
  Politics.getPoliticalPartiesOverview(deWorld, '276');
  const confidence = Politics.callConfidenceVote(deWorld, '276', '2026-03');
  assert.equal(confidence.called, true);
  assert.equal(confidence.vote.type, 'confidence');
  assert.equal(confidence.vote.targetLeader, 'Friedrich Merz');
  assert.equal(confidence.passed, false);
  assert.equal(confidence.governmentSurvives, true);
  assert.ok(confidence.vote.partyVotes.length >= 3);
  assert.ok(deWorld.countries['276'].government.history.some((entry) => entry.type === 'confidence-vote-survived'));
});

test('3. AI parties act autonomously every month and mature effects wait for the 12-month gate', () => {
  const world = worldFor(['DEU', 'USA', 'CHN']);
  for (let i = 0; i < 13; i += 1) {
    const year = 2026 + Math.floor(i / 12);
    const month = `${year}-${String((i % 12) + 1).padStart(2, '0')}`;
    for (const country of Object.values(world.countries)) Politics.advancePoliticalMonth(world, country, month);
  }
  const deState = Politics.politicalCountryState(world, '276');
  const usState = Politics.politicalCountryState(world, '840');
  const cnState = Politics.politicalCountryState(world, '156');
  assert.equal(deState.initializedMonth, '2026-01');
  assert.equal(deState.lastAiMonth, '2027-01');
  assert.equal(deState.approvalHistory.length, 13);
  assert.equal(usState.approvalHistory.length, 13);
  assert.equal(cnState.approvalHistory.length, 13);
  assert.ok(deState.statements.length >= 3, 'routine party statements are published');
  assert.ok(deState.oppositionActions.length >= 10, 'opposition monitors every month');
  assert.ok(deState.oppositionActions.every((action) => action.source === 'AI opposition monitoring'));
  assert.ok(world.countries['276'].government.history.some((entry) => String(entry.type).startsWith('opposition-')));
  assert.ok(usState.oppositionActions.length >= 10);
  assert.equal(usState.confidenceVotes.length, 0, 'USA never gets parliamentary confidence motions');
  assert.equal(cnState.oppositionActions.length, 0, 'one-party system has no competitive opposition AI');
  assert.deepEqual(world.countries['156'].government.coalitionPartyIds, ['chn-chinese-communist-party']);
  assert.equal(Politics.getPoliticalPartiesOverview(world, '276').partyChangeCount, 0, 'party creation/splits stay rare in routine months');
  const cdu = Politics.getPartyProfile(world, '276', 'deu-cdu');
  assert.ok(cdu.recentActivities.length >= 1, 'party activity is recorded');
  assert.ok(cdu.recentActivities.every((activity) => activity.month));
  const deParties = Politics.getPoliticalPartiesOverview(world, '276').parties;
  assert.deepEqual(deParties.map((party) => party.seats).sort((a, b) => b - a), [130, 86, 64], 'routine months preserve pinned 2026 baseline seats');

  const crisisWorld = worldFor(['DEU']);
  const crisisDe = crisisWorld.countries['276'];
  Object.assign(crisisDe.government, { approval: 18, stability: 25, integrity: 35 });
  Object.assign(crisisDe.economy, { growth: -3, inflation: 11, unemployment: 13 });
  for (let i = 0; i < 12; i += 1) Politics.advancePoliticalMonth(crisisWorld, crisisDe, `2026-${String(i + 1).padStart(2, '0')}`);
  const crisisState = Politics.politicalCountryState(crisisWorld, '276');
  assert.equal(crisisState.confidenceVotes.length, 0, 'no-confidence stays blocked before the maturity gate');
  assert.ok(crisisState.oppositionActions.every((action) => action.type !== 'support' && action.type !== 'no-confidence'));
  for (const month of ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05']) {
    Politics.advancePoliticalMonth(crisisWorld, crisisDe, month);
  }
  assert.ok(crisisState.confidenceVotes.some((vote) => vote.type === 'no-confidence' && vote.passed === true));
  assert.ok(crisisState.oppositionActions.some((action) => action.type === 'no-confidence'));
  const types = crisisDe.government.history.map((entry) => entry.type);
  for (const type of ['no-confidence-vote', 'government-resigned', 'coalition-formed', 'cabinet-formed', 'parliamentary-vote']) {
    assert.ok(types.includes(type), `crisis produced ${type}`);
  }
  assert.ok(crisisState.votes.length >= 1);
  const aiBill = crisisState.votes.find((vote) => vote.sponsor === 'government');
  assert.ok(aiBill && aiBill.title && aiBill.responsibleMinister && aiBill.politicalExplanation && aiBill.financialImpact);
  assert.ok(aiBill.partyVotes.length >= 3);
  assert.equal(aiBill.source, 'Parliamentary vote model');
  assert.ok(crisisDe.government.coalitionPartyIds.length >= 2, 'a new coalition is negotiated after the government resigns');
});

test('4. parliamentary votes record full bills, parties decide independently and the government does not auto-pass', () => {
  const world = worldFor(['DEU']);
  const de = world.countries['276'];
  Politics.getPoliticalPartiesOverview(world, '276');
  const approvalBefore = de.government.approval;
  const rejected = Politics.runParliamentaryVote(world, de, bill(), '2026-03');
  assert.equal(rejected.title, 'Reform Bill');
  assert.equal(rejected.ministryId, 'finance');
  assert.ok(rejected.responsibleMinister);
  assert.equal(rejected.department, 'Finance');
  assert.equal(rejected.politicalExplanation, bill().politicalExplanation);
  assert.equal(rejected.financialImpact.costUsd, 20);
  assert.deepEqual(rejected.expectedConsequences, bill().expectedConsequences);
  assert.equal(rejected.passed, false);
  assert.equal(rejected.result, 'rejected');
  assert.equal(rejected.yesSeats, 130);
  assert.equal(rejected.noSeats, 150);
  assert.equal(rejected.totalSeats, 280);
  assert.equal(rejected.majorityThreshold, 141);
  assert.equal(rejected.partyVotes.length, 3);
  const cduVote = rejected.partyVotes.find((entry) => entry.partyId === 'deu-cdu');
  const reformVote = rejected.partyVotes.find((entry) => entry.partyId === 'deu-reform-coalition');
  const civicVote = rejected.partyVotes.find((entry) => entry.partyId === 'deu-civic-opposition');
  assert.equal(cduVote.vote, 'yes');
  assert.equal(reformVote.vote, 'no');
  assert.equal(civicVote.vote, 'no');
  assert.notEqual(cduVote.reason, reformVote.reason, 'parties justify votes independently');
  assert.ok(rejected.supportingParties.some((entry) => entry.partyId === 'deu-cdu'));
  assert.ok(rejected.opposingParties.some((entry) => entry.partyId === 'deu-reform-coalition'));
  assert.ok(rejected.opposingParties.some((entry) => entry.partyId === 'deu-civic-opposition'));
  assert.ok(de.government.approval < approvalBefore, 'defeat reduces government approval');
  assert.ok(de.government.history.some((entry) => entry.type === 'government-defeat' && entry.title === 'Reform Bill'));
  assert.ok(world.events.some((event) => event.type === 'parliamentary-vote' && event.passed === false));
  assert.ok(!de.government.laws.some((law) => law.title === 'Reform Bill'), 'rejected bill is not enacted');

  const compromise = Politics.runParliamentaryVote(world, de, bill({
    title: 'Family Support Package', policyPosition: -20, issue: 'welfare', explanation: 'Moderate welfare package'
  }), '2026-04');
  assert.equal(compromise.passed, true);
  assert.equal(compromise.result, 'passed');
  assert.equal(compromise.yesSeats, 280);
  assert.equal(compromise.noSeats, 0);
  assert.ok(de.government.laws.some((law) => law.title === 'Family Support Package' && law.status === 'enacted'));
  const historyEntry = de.government.history.find((entry) => entry.type === 'parliamentary-vote' && entry.title === 'Family Support Package');
  assert.ok(historyEntry && historyEntry.explanation && historyEntry.financialImpact && historyEntry.expectedConsequences.length);
  assert.ok(Politics.getParliamentaryVotes(world, '276').some((vote) => vote.title === 'Family Support Package'));
});

test('5. statecraft proposals go through real parliamentary votes, with a documented fallback when no parties exist', () => {
  const world = worldFor(['DEU']);
  const de = world.countries['276'];
  hydrateWorldStatecraft(world, { playerCountryId: '840', activeCount: 12 });
  const created = createProposal(world, '276', {
    ministryId: 'finance', title: 'Deregulation package', costUsd: 0, analysis: 'Cuts regulation',
    recommendation: 'Approve', effects: { taxCut: 80, growth: 0.4, approval: -0.3 }, authorityRequired: 'parliament'
  }, '2026-02');
  assert.equal(created.ok, true);
  const decision = decideProposal(world, created.proposal.id, 'accept', {}, '2026-02');
  assert.equal(decision.ok, false);
  assert.equal(decision.proposal.status, 'rejected');
  assert.match(decision.reason, /Rejected by 150 votes to 130/);
  assert.match(decision.reason, /must negotiate, amend the proposal or seek a new majority/i);
  assert.equal(decision.vote.source, 'Parliamentary party vote model');
  assert.equal(decision.vote.yesSeats, 130);
  assert.equal(decision.vote.noSeats, 150);
  assert.equal(decision.vote.partyVotes.length, 3);
  assert.equal(decision.proposal.parliamentVote.source, 'Parliamentary party vote model');

  const supported = createProposal(world, '276', {
    ministryId: 'health', title: 'Hospital funding', costUsd: 25, analysis: 'Fund hospitals',
    recommendation: 'Approve', effects: { spending: { health: 25 }, healthcare: 0.9, approval: 0.2 }, authorityRequired: 'parliament'
  }, '2026-02');
  const approved = decideProposal(world, supported.proposal.id, 'accept', {}, '2026-02');
  assert.equal(approved.ok, true);
  assert.equal(approved.proposal.status, 'approved');
  assert.equal(approved.proposal.parliamentVote.source, 'Parliamentary party vote model');
  assert.equal(approved.proposal.parliamentVote.yesSeats, 280);
  assert.equal(approved.proposal.parliamentVote.noSeats, 0);
  assert.ok(approved.proposal.parliamentVote.partyVotes.length >= 3);
  assert.equal(de.government.parties.length, 3);

  const saudiWorld = worldFor(['SAU']);
  hydrateWorldStatecraft(saudiWorld, { playerCountryId: '682', activeCount: 12 });
  const saudiProposal = createProposal(saudiWorld, '682', {
    ministryId: 'finance', title: 'Deregulation package', costUsd: 0, analysis: 'Cuts regulation',
    recommendation: 'Approve', effects: { taxCut: 80, growth: 0.4, approval: -0.3 }, authorityRequired: 'parliament'
  }, '2026-02');
  const saudiDecision = decideProposal(saudiWorld, saudiProposal.proposal.id, 'accept', {}, '2026-02');
  assert.equal(saudiDecision.proposal.status, 'rejected');
  assert.equal(saudiDecision.vote.source, 'Fallback chamber model (no parties registered)');
  assert.equal(saudiDecision.vote.passed, false);
  assert.match(saudiDecision.reason, /Parliament rejected the proposal/i);
  assert.ok(!('partyVotes' in saudiDecision.vote) || !saudiDecision.vote.partyVotes, 'fallback does not invent party votes');
});

test('6. coalition negotiation, presidential differences and collapse with renegotiation work', () => {
  const world = worldFor(['DEU']);
  const de = world.countries['276'];
  Politics.getPoliticalPartiesOverview(world, '276');
  const options = Politics.getCoalitionOptions(de);
  assert.ok(options.length >= 2);
  assert.ok(options.every((option) => Array.isArray(option.partyIds) && typeof option.seats === 'number' && typeof option.majority === 'boolean'));
  assert.ok(options.some((option) => option.majority));
  const negotiation = Politics.negotiateCoalition(world, '276', '2026-03', {
    partyIds: ['deu-reform-coalition', 'deu-civic-opposition'], initiatedBy: 'ai-parties'
  });
  assert.equal(negotiation.ok, true);
  assert.deepEqual(negotiation.agreement.coalitionPartyIds, ['deu-reform-coalition', 'deu-civic-opposition']);
  assert.equal(negotiation.agreement.confidenceVoteRequired, true);
  assert.equal(negotiation.agreement.majority, true);
  assert.equal(negotiation.agreement.coalitionSeats, 150);
  assert.equal(negotiation.agreement.totalSeats, 280);
  assert.ok(negotiation.agreement.confidenceScore >= 0 && negotiation.agreement.confidenceScore <= 100);
  assert.ok(negotiation.agreement.policyCommitments.length >= 2);
  assert.ok(negotiation.agreement.terms.length >= 3);
  assert.ok(negotiation.agreement.portfolioAllocation.length >= 2);
  assert.ok(negotiation.negotiation.rounds.length >= 1);
  assert.match(negotiation.negotiation.constitutionalNote, /parliamentary confidence/i);
  assert.equal(de.government.leader, 'Reform Coalition nominee');
  assert.equal(de.government.headOfGovernment.name, 'Reform Coalition nominee');
  assert.ok(negotiation.cabinet.ministers.length > 0);
  assert.ok(de.government.history.some((entry) => entry.type === 'coalition-formed'));
  assert.ok(world.events.some((event) => event.type === 'coalition-formed'));

  const usWorld = worldFor(['USA']);
  const us = usWorld.countries['840'];
  Politics.getPoliticalPartiesOverview(usWorld, '840');
  const usNegotiation = Politics.negotiateCoalition(usWorld, '840', '2026-03', {
    partyIds: ['usa-republican-party', 'usa-reform-coalition'], initiatedBy: 'ai-parties'
  });
  assert.equal(usNegotiation.ok, true);
  assert.equal(usNegotiation.agreement.confidenceVoteRequired, false);
  assert.equal(usNegotiation.agreement.majority, true);
  assert.match(usNegotiation.negotiation.constitutionalNote, /does not create a parliamentary confidence requirement/i);
  assert.equal(us.government.leader, 'Donald Trump');
  assert.equal(us.government.headOfGovernment.name, 'Donald Trump');

  const cnWorld = worldFor(['CHN']);
  Politics.getPoliticalPartiesOverview(cnWorld, '156');
  const cnOptions = Politics.getCoalitionOptions(cnWorld.countries['156']);
  assert.equal(cnOptions.length, 1);
  assert.match(cnOptions[0].note, /Non-competitive/i);

  const oldId = negotiation.agreement.id;
  const civic = de.government.parties.find((party) => party.id === 'deu-civic-opposition');
  civic.unity = 40;
  civic.coalitionLoyalty = 30;
  for (let i = 0; i < 3; i += 1) {
    const vote = Politics.runParliamentaryVote(world, de, bill({
      title: `Budget Discipline Bill ${i + 1}`, policyPosition: 100, sponsorPartyId: 'deu-reform-coalition',
      effects: { approval: -0.5 }
    }), `2026-0${4 + i}`);
    assert.equal(vote.passed, true);
    assert.equal(vote.yesSeats, 216);
    assert.equal(vote.noSeats, 64);
    const civicChoice = vote.partyVotes.find((entry) => entry.partyId === 'deu-civic-opposition');
    assert.equal(civicChoice.vote, 'no');
    assert.equal(civicChoice.rebellion, true);
  }
  de.government.approval = 26;
  const immature = Politics.checkCoalitionStability(world, de, '2026-07', { mature: false });
  assert.equal(immature.stable, true);
  const stability = Politics.checkCoalitionStability(world, de, '2026-07', { mature: true });
  assert.equal(stability.stable, false);
  assert.equal(stability.collapsed, true);
  assert.equal(stability.violations, 3);
  assert.match(stability.reason, /violations of the coalition agreement/i);
  assert.equal(stability.outcome.ok, true);
  assert.notEqual(de.government.coalitionAgreement.id, oldId, 'a new coalition agreement replaces the collapsed one');
  assert.ok(de.government.history.some((entry) => entry.type === 'coalition-collapsed' && entry.coalitionId === oldId));
  assert.ok(world.events.some((event) => event.type === 'coalition-collapsed' && event.coalitionId === oldId));
  advanceWorldNewsMonth(world, '2026-07');
  assert.ok(world.news.articles.some((article) => article.eventRef?.type === 'coalition-collapsed' && /Coalition collapses in Germany/.test(article.headline)));
});

test('7. new parties start with limited influence and zero seats, then win seats only through an election', () => {
  const world = worldFor(['DEU']);
  const de = world.countries['276'];
  Politics.getPoliticalPartiesOverview(world, '276');
  const before = Politics.getParliamentInfo(de);
  const created = Politics.createNewPoliticalParty(world, '276', {
    name: 'Civic Future', leader: 'A. Leader', position: 10, supportPct: 2.5, month: '2026-02',
    reason: 'Public dissatisfaction with the main parties', region: 'Bavaria'
  });
  assert.equal(created.ok, true);
  assert.equal(created.party.name, 'Civic Future');
  assert.ok(created.party.abbreviation);
  assert.equal(created.party.leader, 'A. Leader');
  assert.equal(created.party.seats, 0);
  assert.equal(created.party.unrepresentedUntilElection, true);
  assert.ok(created.party.supportPct > 0 && created.party.supportPct <= 8);
  assert.ok(created.party.politicalInfluence <= 20, 'new party has limited initial influence');
  assert.ok(created.party.campaignFundsUsd > 0);
  assert.equal(created.movement.type, 'regional-movement');
  assert.equal(created.movement.founder, 'A. Leader');
  assert.match(created.movement.reason, /dissatisfaction/i);
  const after = Politics.getParliamentInfo(de);
  assert.equal(after.totalSeats, before.totalSeats);
  assert.equal(after.composition.find((entry) => entry.partyId === created.party.id).seats, 0);
  assert.equal(Politics.getParliamentOverview(world, '276').hasMajority, before.hasMajority, 'new party cannot change the majority before an election');
  assert.ok(Politics.politicalCountryState(world, '276').partyChanges.some((change) => change.type === 'new-party' && change.partyName === 'Civic Future'));
  assert.ok(de.government.history.some((entry) => entry.type === 'party-founded' && entry.name === 'Civic Future'));
  assert.ok(world.events.some((event) => event.type === 'party-founded' && event.name === 'Civic Future'));
  assert.ok(Politics.getPoliticalMovements(world, '276').movements.some((movement) => movement.partyId === created.party.id));

  const duplicate = Politics.createNewPoliticalParty(world, '276', {
    name: 'Civic Future', leader: 'B. Leader', position: -10, supportPct: 1.5, month: '2026-03', reason: 'A second movement'
  });
  assert.equal(duplicate.ok, true);
  assert.notEqual(duplicate.party.name, created.party.name, 'party names stay unique');
  assert.notEqual(duplicate.party.abbreviation, created.party.abbreviation, 'party abbreviations stay unique');

  const election = Politics.holdElection(de, '2026-06-01', { early: true, worldState: world });
  assert.equal(election.held, true);
  const result = election.results.find((entry) => String(entry.partyId) === String(created.party.id));
  assert.ok(result, 'new party contests the election');
  assert.ok(result.seats > 0, 'election legitimately allocates seats to the new party');
  const elected = Politics.getPoliticalPartiesOverview(world, '276').parties.find((party) => party.id === created.party.id);
  assert.equal(elected.seats, result.seats);
  assert.equal(elected.unrepresentedUntilElection, false);
  assert.equal(Politics.getParliamentInfo(de).composition.reduce((sum, entry) => sum + entry.seats, 0), Politics.getParliamentInfo(de).totalSeats);

  const cnWorld = worldFor(['CHN']);
  const refused = Politics.createNewPoliticalParty(cnWorld, '156', { name: 'Reform Movement', month: '2026-02' });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /non-competitive constitutional system/i);
  const saWorld = worldFor(['SAU']);
  const saRefused = Politics.createNewPoliticalParty(saWorld, '682', { name: 'Reform Movement', month: '2026-02' });
  assert.equal(saRefused.ok, false);
});

test('8. splits, merges, leadership, platform, factions, alliances and dissolution change support, seats and stability', () => {
  const world = worldFor(['DEU']);
  const de = world.countries['276'];
  Politics.getPoliticalPartiesOverview(world, '276');
  de.government.stability = 60;
  const reformBefore = de.government.parties.find((party) => party.id === 'deu-reform-coalition');
  const reformSupportBefore = reformBefore.supportPct;
  const reformUnityBefore = reformBefore.unity;
  const split = Politics.splitPoliticalParty(world, '276', 'deu-reform-coalition', { month: '2026-03' });
  assert.equal(split.ok, true);
  assert.notEqual(split.newParty.id, split.party.id);
  assert.ok(split.newParty.name.startsWith('Reform Coalition'));
  assert.ok(split.newParty.leader);
  assert.ok(split.newParty.supportPct > 0 && split.newParty.supportPct < reformSupportBefore);
  assert.equal(split.newParty.seats, 0, 'a split party has no parliamentary seats until an election');
  assert.equal(split.newParty.unrepresentedUntilElection, true);
  assert.ok(split.party.supportPct < reformSupportBefore);
  assert.ok(split.party.unity < reformUnityBefore);
  assert.ok(de.government.stability < 60);
  assert.equal(split.movement.type, 'party-split-movement');
  assert.ok(split.movement.parentPartyName === 'Reform Coalition');
  assert.equal(Politics.getParliamentInfo(de).composition.reduce((sum, entry) => sum + entry.seats, 0), 280);
  assert.equal(Politics.getParliamentInfo(de).composition.find((entry) => entry.partyId === split.newParty.id).seats, 0);
  assert.ok(Politics.politicalCountryState(world, '276').partyChanges.some((change) => change.type === 'party-split' && change.newPartyName === split.newParty.name));
  assert.ok(de.government.history.some((entry) => entry.type === 'party-split' && entry.newPartyId === split.newParty.id));
  assert.ok(world.events.some((event) => event.type === 'party-split' && event.newPartyId === split.newParty.id));
  assert.ok(Politics.getPoliticalMovements(world, '276').movements.some((movement) => movement.type === 'party-split-movement' && movement.partyId === split.newParty.id));

  const mergeWorld = worldFor(['DEU']);
  const mergeDe = mergeWorld.countries['276'];
  Politics.getPoliticalPartiesOverview(mergeWorld, '276');
  const reformPre = mergeDe.government.parties.find((party) => party.id === 'deu-reform-coalition');
  const civicPre = mergeDe.government.parties.find((party) => party.id === 'deu-civic-opposition');
  const combinedSupport = reformPre.supportPct + civicPre.supportPct;
  const combinedSeats = reformPre.seats + civicPre.seats;
  const merged = Politics.mergePoliticalParties(mergeWorld, '276', ['deu-reform-coalition', 'deu-civic-opposition'], { month: '2026-05' });
  assert.equal(merged.ok, true);
  assert.ok(Math.abs(merged.party.supportPct - combinedSupport) < 0.5, 'merged support is combined');
  assert.ok(merged.party.seats >= combinedSeats, 'merged party consolidates the representation of its components');
  assert.equal(merged.mergedParties.length, 1);
  const gone = merged.mergedParties[0];
  assert.equal(gone.dissolved, true);
  assert.equal(gone.eligible, false);
  assert.equal(gone.seats, 0);
  assert.equal(gone.supportPct, 0);
  assert.equal(gone.mergedInto, merged.party.id);
  assert.ok(mergeDe.government.parties.filter((party) => party.eligible !== false).reduce((sum, party) => sum + party.seats, 0) >= 280);
  assert.ok(Politics.politicalCountryState(mergeWorld, '276').partyChanges.some((change) => change.type === 'party-merged' && change.survivorId === merged.party.id));
  assert.ok(mergeWorld.events.some((event) => event.type === 'party-merged' && event.survivorId === merged.party.id));

  const leaderWorld = worldFor(['DEU']);
  const leaderDe = leaderWorld.countries['276'];
  Politics.getPoliticalPartiesOverview(leaderWorld, '276');
  const reformLeader = leaderDe.government.parties.find((party) => party.id === 'deu-reform-coalition');
  const unityBeforeLeader = reformLeader.unity;
  const leaderChange = Politics.changePartyLeader(leaderWorld, '276', 'deu-reform-coalition', 'Anna Keller', { month: '2026-03' });
  assert.equal(leaderChange.ok, true);
  assert.equal(leaderChange.newLeader, 'Anna Keller');
  assert.ok(leaderChange.previousLeader);
  assert.equal(leaderChange.governmentChanged, false, 'opposition leader change does not change the executive');
  assert.equal(reformLeader.leader, 'Anna Keller');
  assert.ok(reformLeader.unity < unityBeforeLeader);
  assert.ok(Politics.getPartyLeadershipOverview(leaderWorld, '276').leadershipCrises.some((change) => change.type === 'leadership-change' && change.newLeader === 'Anna Keller'));
  assert.ok(leaderDe.government.history.some((entry) => entry.type === 'party-leadership-change' && entry.newLeader === 'Anna Keller'));
  const governingLeader = Politics.changePartyLeader(leaderWorld, '276', 'deu-cdu', 'New CDU Leader', { month: '2026-04' });
  assert.equal(governingLeader.ok, true);
  assert.equal(governingLeader.governmentChanged, true, 'governing party leader becomes head of government in a parliamentary system');
  assert.equal(leaderDe.government.leader, 'New CDU Leader');
  assert.equal(leaderDe.government.headOfGovernment.name, 'New CDU Leader');

  const platformWorld = worldFor(['DEU']);
  const platformDe = platformWorld.countries['276'];
  Politics.getPoliticalPartiesOverview(platformWorld, '276');
  const platformParty = platformDe.government.parties.find((party) => party.id === 'deu-reform-coalition');
  const unityBeforePlatform = platformParty.unity;
  const platformChange = Politics.changePartyPlatform(platformWorld, '276', 'deu-reform-coalition', 35, { month: '2026-03' });
  assert.equal(platformChange.ok, true);
  assert.equal(platformChange.previousPosition, -20);
  assert.equal(platformChange.newPosition, 35);
  assert.equal(platformParty.ideologyPosition, 35);
  assert.equal(typeof platformChange.supportShift, 'number');
  assert.ok(platformParty.unity < unityBeforePlatform);
  assert.ok(Politics.politicalCountryState(platformWorld, '276').partyChanges.some((change) => change.type === 'platform-change' && change.newPosition === 35));
  assert.ok(platformDe.government.history.some((entry) => entry.type === 'party-platform-change' && entry.newPosition === 35));

  const factionWorld = worldFor(['DEU']);
  const factionDe = factionWorld.countries['276'];
  Politics.getPoliticalPartiesOverview(factionWorld, '276');
  const factionParty = factionDe.government.parties.find((party) => party.id === 'deu-reform-coalition');
  const factionCountBefore = factionParty.internalFactions.length;
  const supportBeforeFaction = factionParty.supportPct;
  const expelled = Politics.expelPartyFaction(factionWorld, '276', 'deu-reform-coalition', { month: '2026-03' });
  assert.equal(expelled.ok, true);
  assert.ok(expelled.faction && expelled.faction.name);
  assert.ok(expelled.supportLossPct > 0);
  assert.ok(factionParty.supportPct < supportBeforeFaction);
  assert.ok(factionParty.internalFactions.length <= factionCountBefore);
  assert.equal(expelled.movement.type, 'expelled-faction');
  assert.ok(factionWorld.events.some((event) => event.type === 'faction-expelled'));

  const allianceWorld = worldFor(['DEU']);
  const allianceDe = allianceWorld.countries['276'];
  Politics.getPoliticalPartiesOverview(allianceWorld, '276');
  const reformAlly = allianceDe.government.parties.find((party) => party.id === 'deu-reform-coalition');
  const civicAlly = allianceDe.government.parties.find((party) => party.id === 'deu-civic-opposition');
  const allianceSupportBefore = reformAlly.supportPct + civicAlly.supportPct;
  const alliance = Politics.formElectoralAlliance(allianceWorld, '276', ['deu-reform-coalition', 'deu-civic-opposition'], { month: '2026-03' });
  assert.equal(alliance.ok, true);
  assert.ok(alliance.alliance.combinedSupportPct >= allianceSupportBefore - 0.2);
  assert.equal(alliance.alliance.combinedSeats, reformAlly.seats + civicAlly.seats);
  assert.equal(alliance.alliance.status, 'active');
  assert.ok(alliance.supportBonus > 0);
  assert.ok(reformAlly.electionAlliances.some((entry) => entry.status === 'active'));
  assert.ok(allianceWorld.events.some((event) => event.type === 'electoral-alliance'));
  assert.ok(Politics.getPoliticalMovements(allianceWorld, '276').alliances.some((entry) => entry.id === alliance.alliance.id));

  const dissolveWorld = worldFor(['DEU']);
  const dissolveDe = dissolveWorld.countries['276'];
  Politics.getPoliticalPartiesOverview(dissolveWorld, '276');
  const dissolved = Politics.dissolvePoliticalParty(dissolveWorld, '276', 'deu-civic-opposition', { month: '2026-03' });
  assert.equal(dissolved.ok, true);
  assert.ok(dissolved.previousSupportPct > 0);
  assert.ok(dissolved.previousSeats > 0);
  const afterDissolve = Politics.getPoliticalPartiesOverview(dissolveWorld, '276').parties;
  const inactive = afterDissolve.find((party) => party.id === 'deu-civic-opposition');
  assert.equal(inactive.eligible, false);
  assert.equal(inactive.dissolved, true);
  assert.equal(inactive.seats, 0);
  assert.equal(inactive.supportPct, 0);
  assert.ok(Math.abs(afterDissolve.filter((party) => party.eligible).reduce((sum, party) => sum + party.supportPct, 0) - 100) < 0.5, 'dissolved party support is redistributed');
  assert.ok(dissolveWorld.events.some((event) => event.type === 'party-dissolved'));
  const chnWorld = worldFor(['CHN']);
  Politics.getPoliticalPartiesOverview(chnWorld, '156');
  const lastParty = Politics.dissolvePoliticalParty(chnWorld, '156', 'chn-chinese-communist-party', { force: true });
  assert.equal(lastParty.ok, false);
  assert.match(lastParty.reason, /last active party/i);
});

test('9. the player-controlled party is protected from AI structural changes', () => {
  const world = worldFor(['DEU']);
  const de = world.countries['276'];
  Politics.getPoliticalPartiesOverview(world, '276');
  const chosen = Politics.setPlayerControlledParty(world, '276', 'deu-reform-coalition');
  assert.equal(chosen.ok, true);
  const ov = Politics.getPoliticalPartiesOverview(world, '276');
  assert.equal(ov.parties.filter((party) => party.playerControlled).length, 1);
  assert.equal(ov.parties.find((party) => party.id === 'deu-reform-coalition').playerControlled, true);
  const profile = Politics.getPartyProfile(world, '276', 'deu-reform-coalition');
  assert.equal(profile.playerControlled, true);
  const leaderBefore = de.government.parties.find((entry) => entry.id === 'deu-reform-coalition').leader;

  const attempts = [
    ['split', Politics.splitPoliticalParty(world, '276', 'deu-reform-coalition', { month: '2026-03' })],
    ['merge', Politics.mergePoliticalParties(world, '276', ['deu-reform-coalition', 'deu-cdu'], { month: '2026-03' })],
    ['leadership', Politics.changePartyLeader(world, '276', 'deu-reform-coalition', 'AI Leader', { month: '2026-03' })],
    ['platform', Politics.changePartyPlatform(world, '276', 'deu-reform-coalition', 40, { month: '2026-03' })],
    ['faction', Politics.expelPartyFaction(world, '276', 'deu-reform-coalition', { month: '2026-03' })],
    ['dissolution', Politics.dissolvePoliticalParty(world, '276', 'deu-reform-coalition', { month: '2026-03' })],
    ['alliance', Politics.formElectoralAlliance(world, '276', ['deu-reform-coalition', 'deu-cdu'], { month: '2026-03' })]
  ];
  for (const [label, result] of attempts) {
    assert.equal(result.ok, false, `${label} is blocked for the player-controlled party`);
    assert.match(result.reason, /player-controlled/i, `${label} explains the protection`);
  }
  const party = de.government.parties.find((entry) => entry.id === 'deu-reform-coalition');
  assert.equal(party.leader, leaderBefore);
  assert.equal(party.dissolved, undefined);
  assert.notEqual(party.eligible, false);
  assert.ok(party.seats > 0);
});

test('10. political news is generated from real simulation events, not fictional headlines', () => {
  const world = worldFor(['DEU']);
  const de = world.countries['276'];
  Politics.createNewPoliticalParty(world, '276', {
    name: 'Civic Future', leader: 'A. Leader', position: 10, supportPct: 2.5, month: '2026-02',
    reason: 'Public dissatisfaction with the main parties'
  });
  advanceWorldNewsMonth(world, '2026-02');
  const foundedArticle = world.news.articles.find((article) => article.eventRef?.type === 'party-founded' && article.primaryCountryId === '276');
  assert.ok(foundedArticle);
  assert.equal(foundedArticle.category, 'politics');
  assert.match(foundedArticle.headline, /Civic Future founded in Germany/);
  assert.ok(foundedArticle.countryIds.includes('276'));

  Politics.runParliamentaryVote(world, de, bill({ title: 'Reform Bill', ministryId: 'finance', policyPosition: 80 }), '2026-03');
  advanceWorldNewsMonth(world, '2026-03');
  const voteArticle = world.news.articles.find((article) => article.eventRef?.type === 'parliamentary-vote' && article.primaryCountryId === '276');
  const defeatArticle = world.news.articles.find((article) => article.eventRef?.type === 'government-defeat' && article.primaryCountryId === '276');
  assert.ok(voteArticle);
  assert.match(voteArticle.headline, /Germany parliament rejected "Reform Bill"/);
  assert.match(voteArticle.summary, /130-150/);
  assert.ok(defeatArticle);
  assert.match(defeatArticle.headline, /Germany government defeated in parliament over "Reform Bill"/);
  assert.ok(defeatArticle.breaking);
  assert.ok(voteArticle.fullArticle.includes('Responsible department:'));
  assert.ok(voteArticle.fullArticle.includes('Financial impact:'));
  assert.ok(voteArticle.fullArticle.includes('Supporting parties:'));
  assert.ok(voteArticle.fullArticle.includes('Opposing parties:'));

  setBadConditions(de);
  Politics.evaluateOppositionActions(world, '276', '2026-04');
  advanceWorldNewsMonth(world, '2026-04');
  const criticism = world.news.articles.find((article) => article.eventRef?.type === 'opposition-criticism' && article.primaryCountryId === '276');
  assert.ok(criticism);
  assert.match(criticism.headline, /criticises Government record in Germany/);
  assert.ok(criticism.tags.includes('opposition'));
  const politicalArticles = world.news.articles.filter((article) => article.category === 'politics');
  assert.ok(politicalArticles.every((article) => article.primaryCountryId === '276' && article.eventRef && article.sourceId));
});

test('11. political windows render every tab and expose party profiles, opposition, parliament and coalition actions', () => {
  const world = worldFor(['DEU']);
  const de = world.countries['276'];
  const created = Politics.createNewPoliticalParty(world, '276', {
    name: 'Civic Future', leader: 'A. Leader', position: 10, supportPct: 2.5, month: '2026-02',
    reason: 'Public dissatisfaction with the main parties'
  });
  Politics.runParliamentaryVote(world, de, bill({ title: 'Reform Bill' }), '2026-03');
  setBadConditions(de);
  Politics.evaluateOppositionActions(world, '276', '2026-04');
  Politics.getPoliticalPartiesOverview(world, '276');
  const ctx = { world, activeId: '276', month: '2026-05' };
  const byId = Object.fromEntries(windowDefinitions.map((definition) => [definition.id, definition]));
  for (const id of ['parties', 'partyProfile', 'opposition', 'parliament']) assert.ok(byId[id], `${id} window registered`);
  assert.equal(new Set(windowDefinitions.map((definition) => definition.id)).size, windowDefinitions.length);

  const cases = [
    ['parties', { countryId: '276' }, {}],
    ['partyProfile', { countryId: '276', partyId: 'deu-cdu' }, { partyId: 'deu-cdu' }],
    ['opposition', { countryId: '276' }, {}],
    ['parliament', { countryId: '276' }, {}]
  ];
  for (const [id, st, params] of cases) {
    const definition = byId[id];
    for (const tab of definition.tabs) {
      const html = definition.render(ctx, st, params, tab.id);
      assert.equal(typeof html, 'string');
      assert.ok(html.length > 500, `${id}/${tab.id} renders content`);
      assert.doesNotMatch(html, /\bundefined\b/, `${id}/${tab.id} has no undefined values`);
      assert.doesNotMatch(html, /\bNaN\b/, `${id}/${tab.id} has no NaN values`);
    }
    const tags = definition.headerTags(ctx, st, params);
    assert.equal(typeof tags, 'string');
    assert.ok(tags.length > 0, `${id} header tags render`);
  }
  assert.equal(byId.partyProfile.title(ctx, { countryId: '276' }, { partyId: 'deu-cdu' }), 'CDU · Party Profile');
  assert.match(byId.parties.render(ctx, { countryId: '276' }, {}, 'parties'), /Civic Future/);
  assert.match(byId.parties.render(ctx, { countryId: '276' }, {}, 'leadership'), /Friedrich Merz|CDU|cdu/i);
  assert.match(byId.parties.render(ctx, { countryId: '276' }, {}, 'movements'), /Civic Future/);
  assert.match(byId.partyProfile.render(ctx, { countryId: '276', partyId: 'deu-cdu' }, { partyId: 'deu-cdu' }, 'platform'), /Economic|Tax|economic/i);
  assert.match(byId.partyProfile.render(ctx, { countryId: '276', partyId: 'deu-cdu' }, { partyId: 'deu-cdu' }, 'overview'), /Set as player-controlled party/);
  assert.match(byId.opposition.render(ctx, { countryId: '276' }, {}, 'opposition'), /criticis/i);
  assert.match(byId.parliament.render(ctx, { countryId: '276' }, {}, 'votes'), /Reform Bill/);

  const opened = byId.parties.actions['open-party'](ctx, { countryId: '276' }, { party: 'deu-cdu' });
  assert.equal(opened.open, 'partyProfile');
  assert.equal(opened.openOptions.key, 'party:276:deu-cdu');
  assert.deepEqual(opened.openOptions.params, { partyId: 'deu-cdu' });
  assert.equal(opened.openOptions.state.tab, 'overview');
  assert.equal(byId.parties.actions['open-parties'](ctx, {}).open, 'parties');
  assert.equal(byId.opposition.actions['open-parliament'](ctx, {}).open, 'parliament');

  const controlled = byId.partyProfile.actions['set-player-party'](ctx, { countryId: '276' }, { party: created.party.id });
  assert.equal(controlled.kind, 'ok');
  assert.match(controlled.message, /player-controlled|directly controlled/i);
  assert.equal(Politics.getPartyProfile(world, '276', created.party.id).playerControlled, true);

  const coalitions = Politics.getCoalitionOptions(de);
  const optionIndex = coalitions.findIndex((option) => option.partyIds.length === 3 && option.majority);
  assert.ok(optionIndex >= 0);
  const negotiated = byId.parliament.actions['negotiate-coalition'](ctx, { countryId: '276' }, { option: String(optionIndex) });
  assert.equal(negotiated.kind, 'ok');
  assert.match(negotiated.message, /Coalition negotiation concluded/);
  assert.equal(de.government.coalitionPartyIds.length, 3);
  assert.ok(Politics.getCoalitionOverview(world, '276').negotiations.length >= 1);
});

test('12. political state survives full save/load, migrates from v11 and rejects malformed politics data safely', () => {
  const world = worldFor(['DEU']);
  const de = world.countries['276'];
  Politics.createNewPoliticalParty(world, '276', {
    name: 'Civic Future', leader: 'A. Leader', position: 10, supportPct: 2.5, month: '2026-02',
    reason: 'Public dissatisfaction with the main parties'
  });
  Politics.runParliamentaryVote(world, de, bill({ title: 'Reform Bill' }), '2026-03');
  const ids = Object.keys(world.countries);
  const envelope = makeSaveEnvelope(world);
  assert.equal(envelope.formatVersion, SAVE_FORMAT_VERSION);
  const parsed = parseSave(JSON.stringify(envelope), ids);
  assert.equal(parsed.valid, true, JSON.stringify(parsed.errors));
  assert.equal(parsed.envelope.formatVersion, SAVE_FORMAT_VERSION);
  const restored = restoreWorldState(parsed.envelope, ids);
  const restoredState = Politics.politicalCountryState(restored, '276');
  assert.equal(restoredState.votes.length, 1);
  assert.equal(restoredState.votes[0].title, 'Reform Bill');
  assert.equal(restored.countries['276'].government.parties.length, 4);
  const restoredNew = Politics.getPoliticalPartiesOverview(restored, '276').parties.find((party) => party.name === 'Civic Future');
  assert.ok(restoredNew);
  assert.equal(restoredNew.leader, 'A. Leader');
  assert.equal(restoredNew.seats, 0);
  assert.equal(restoredNew.unrepresentedUntilElection, true);
  assert.equal(Politics.getPoliticalPartiesOverview(restored, '276').parties.length, 4);
  assert.equal(Politics.getPartyProfile(restored, '276', 'deu-cdu').leadership.leaderName, 'Friedrich Merz');

  const legacy = makeSaveEnvelope(worldFor(['DEU']));
  legacy.formatVersion = 11;
  delete legacy.world.politics;
  const migrated = parseSave(JSON.stringify(legacy), ['276']);
  assert.equal(migrated.valid, true, JSON.stringify(migrated.errors));
  assert.equal(migrated.envelope.formatVersion, SAVE_FORMAT_VERSION);
  assert.equal(migrated.envelope.world.politics.version, 1);
  assert.ok(migrated.envelope.world.politics.countries);
  const migratedWorld = restoreWorldState(migrated.envelope, ['276']);
  const migratedOverview = Politics.getPoliticalPartiesOverview(migratedWorld, '276');
  assert.equal(migratedOverview.parties.length, 3);
  assert.equal(migratedOverview.parliament.totalSeats, 280);

  const malformed = makeSaveEnvelope(worldFor(['DEU']));
  malformed.world.politics = 'oops';
  const rejected = parseSave(JSON.stringify(malformed), ['276']);
  assert.equal(rejected.valid, false);
  assert.ok(rejected.errors.includes('Political party AI state is invalid'));
});

test('13. the player can register only one own party while AI manages all other party registration', () => {
  const world = worldFor(['DEU', 'CHN', 'SAU']);
  const de = world.countries['276'];
  Politics.getPoliticalPartiesOverview(world, '276');
  const beforeCount = de.government.parties.length;
  const created = Politics.registerPlayerParty(world, '276', { name: 'My Civic Party', leader: 'Nino Beridze', position: -15, month: '2026-02' });
  assert.equal(created.ok, true, created.reason);
  assert.equal(created.party.playerControlled, true);
  assert.equal(created.party.source, 'Player-registered party');
  assert.equal(created.party.unrepresentedUntilElection, true);
  assert.ok(created.party.supportPct > 0 && created.party.supportPct <= 8);
  assert.equal(created.party.seats, 0);
  assert.equal(de.government.parties.length, beforeCount + 1);
  assert.equal(de.government.parties.filter((party) => party.playerControlled).length, 1);
  const profile = Politics.getPartyProfile(world, '276', created.party.id);
  assert.equal(profile.playerControlled, true);
  assert.equal(profile.playerRegistered, true);
  assert.equal(profile.leaderModeled, false);
  const total = Politics.getPoliticalPartiesOverview(world, '276').totalSupport;
  assert.ok(total >= 99 && total <= 101, 'support is rebalanced across the party system');

  const second = Politics.registerPlayerParty(world, '276', { name: 'Second Party', leader: 'Someone Else', position: 20, month: '2026-03' });
  assert.equal(second.ok, false);
  assert.match(second.reason, /only one player party|already have your own party/i);
  assert.equal(de.government.parties.length, beforeCount + 1);

  const switchParty = Politics.setPlayerControlledParty(world, '276', 'deu-reform-coalition');
  assert.equal(switchParty.ok, false);
  assert.match(switchParty.reason, /only one player party|already have your own party/i);
  assert.equal(de.government.parties.find((party) => party.id === created.party.id).playerControlled, true);
  assert.equal(de.government.parties.find((party) => party.id === 'deu-reform-coalition').playerControlled, false);

  const ai = Politics.createNewPoliticalParty(world, '276', {
    name: 'AI Reform Bloc', leader: 'AI Leader', position: 30, supportPct: 2, month: '2026-04', source: 'AI political movement'
  });
  assert.equal(ai.ok, true, ai.reason);
  assert.equal(ai.party.playerControlled, false);
  assert.equal(ai.party.source, 'AI political movement');
  assert.equal(de.government.parties.filter((party) => party.playerControlled).length, 1);
  assert.equal(de.government.parties.filter((party) => party.source === 'Player-registered party').length, 1);

  const chn = Politics.registerPlayerParty(world, '156', { name: 'My China Party', leader: 'Leader', position: 0 });
  assert.equal(chn.ok, false);
  assert.match(chn.reason, /non-competitive|constitutional/i);
  const sau = Politics.registerPlayerParty(world, '682', { name: 'My Saudi Party', leader: 'Leader', position: 0 });
  assert.equal(sau.ok, false);
  assert.match(sau.reason, /non-competitive|constitutional/i);

  const byId = Object.fromEntries(windowDefinitions.map((definition) => [definition.id, definition]));
  const gov = byId.government;
  const uiWorld = worldFor(['DEU']);
  const ctx = { world: uiWorld, activeId: '276', month: '2026-02', country: uiWorld.countries['276'] };
  const before = gov.render(ctx, { ...gov.defaultState() }, {}, 'parliament');
  assert.match(before, /Register your own party/);
  const action = gov.actions['form-party'](ctx, { partyName: 'UI Party', partyLeader: 'UI Leader', partyIdeology: 10 }, {});
  assert.equal(action.kind, 'ok', action.message);
  assert.match(action.message, /registered as your own party/i);
  const after = gov.render(ctx, { ...gov.defaultState() }, {}, 'parliament');
  assert.doesNotMatch(after, /Register your own party/);
  assert.match(after, /UI Party/);
  assert.match(after, /only have one party/i);
  const again = gov.actions['form-party'](ctx, { ...gov.defaultState() }, {});
  assert.equal(again.kind, 'err');
  assert.match(again.message, /only one player party|already have your own party/i);
  const profileHtml = byId.partyProfile.render({ world: uiWorld, activeId: '276', month: '2026-02' }, { countryId: '276', partyId: 'deu-cdu' }, { partyId: 'deu-cdu' }, 'overview');
  assert.doesNotMatch(profileHtml, /data-action="set-player-party"/);
  assert.match(profileHtml, /Your party: UI Party/);
});
