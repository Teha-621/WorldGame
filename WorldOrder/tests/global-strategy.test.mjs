import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountryModel } from '../src/country.js';
import {
  createWorldState, makeCompactSaveEnvelope, makeSaveEnvelope, parseSave, restoreWorldState, SAVE_FORMAT_VERSION
} from '../src/world-state.js';
import { LEADER_DATA, BASELINE_META } from '../src/world-baseline-data.js';
import { ISO3_TO_NUMERIC, NUMERIC_ISO3 } from '../src/statecraft-utils.js';
import {
  RELATIONSHIP_DIMENSIONS, applyReferenceRefresh, getDataRefreshStatus
} from '../src/world-baseline.js';
import { createMission } from '../src/game-rules.js';
import {
  getElectionProcedure, getElectionCalendar, holdElection, advanceWorldPoliticsRange
} from '../src/politics.js';
import {
  AGREEMENT_CATALOG, getDiplomaticStatus, proposeAgreementNegotiation, respondAgreementNegotiation,
  generateAIAgreementProposals, advanceAgreementNegotiations, advanceDiplomacy, advanceDiplomacyRange
} from '../src/diplomacy.js';
import {
  hydrateWorldStatecraft, advanceWorldStatecraftMonth, advanceWorldStatecraftRange,
  getStatecraftNotifications, runAIGovernment
} from '../src/statecraft.js';
import {
  estimateTradePackageValue, getTradeMarketUnitPrice, proposeTradePackage, evaluateTradePackage,
  respondTradeOffer, advanceTradeMonth, getTradeOverview, getProductionOverview
} from '../src/statecraft-economy.js';
import {
  getAuthority, getCabinetOverview, getMinister, setCabinetBudgetShare, setMinistryPriority,
  setMinistrySpendingLimit, delegateMinistryAuthority, setNationalPriorities, createProposal, holdCabinetMeeting
} from '../src/statecraft-governance.js';
import { advanceWorldEconomy } from '../src/economy.js';
import { advanceWorldPopulationRange } from '../src/population.js';
import { advanceWorldTradeRange } from '../src/trade.js';
import { advanceWorldNewsMonth } from '../src/world-news.js';
import { advanceWorldSimulationDaily, getWorldSimulationSummary } from '../src/world-simulation.js';
import { windowDefinitions } from '../src/ui/windows/index.js';

const P20 = ['USA', 'GBR', 'FRA', 'DEU', 'CHN', 'JPN', 'IND', 'BRA', 'CAN', 'AUS', 'MEX', 'KOR', 'RUS', 'SAU', 'IRN', 'UKR', 'ITA', 'ESP', 'NLD', 'TUR'];
const ALL_ISO3 = Object.keys(LEADER_DATA);

function modelFor(iso, id = ISO3_TO_NUMERIC[iso]) {
  const model = createCountryModel({ properties: { id: id || `syn-${iso}`, name: LEADER_DATA[iso].country } });
  model.identity.iso3 = iso;
  return model;
}

function baselineWorld(isos = P20, options = {}) {
  const { date = '2026-01-01', month = '2026-01', clock = date, mission = true, hydrate = true, activeCount = 12 } = options;
  const models = isos.map((iso) => modelFor(iso));
  const world = createWorldState(models, { baseline: true, date, month });
  world.clock.date = clock;
  if (mission) createMission(world, '840', 25, 'ascendancy');
  if (hydrate) hydrateWorldStatecraft(world, { playerCountryId: '840', activeCount });
  return world;
}

function installGermanElectionScenario(country) {
  country.population.total = 80_000_000;
  country.government.parties = [
    { id: 'deu-cdu', name: 'CDU', abbreviation: 'CDU', leader: 'Friedrich Merz', ideology: 'conservative', ideologyPosition: 30, supportPct: 46.43, role: 'governing', eligible: true },
    { id: 'deu-reform-coalition', name: 'Reform Coalition', abbreviation: 'RC', leader: 'Reform Coalition nominee', leaderModeled: true, ideology: 'social democracy', ideologyPosition: -20, supportPct: 30.71, role: 'opposition', eligible: true },
    { id: 'deu-civic-opposition', name: 'Civic Opposition', abbreviation: 'CO', leader: 'Civic Opposition nominee', leaderModeled: true, ideology: 'social liberalism', ideologyPosition: -5, supportPct: 22.86, role: 'opposition', eligible: true }
  ];
  country.government.coalitionPartyIds = ['deu-cdu'];
  country.government.leaderParty = 'CDU';
  country.government.lastElectionDate = '2025-02-01';
  country.government.parliament = {
    name: country.government.legislature || 'Parliament',
    seats: null,
    seatsModeled: true,
    composition: [
      { partyId: 'deu-cdu', partyName: 'CDU', seats: 130, votePct: 46.43 },
      { partyId: 'deu-reform-coalition', partyName: 'Reform Coalition', seats: 86, votePct: 30.71 },
      { partyId: 'deu-civic-opposition', partyName: 'Civic Opposition', seats: 64, votePct: 22.86 }
    ]
  };
  country.government.electionCalendar = [{ type: 'legislative', method: 'proportional', competitive: true, nextDate: '2029-02-01', status: 'scheduled' }];
}

const marketLeg = (world, direction, productId, quantity, extra = {}) => ({
  direction, productId, quantity,
  unitPrice: getTradeMarketUnitPrice(world, productId),
  deliverySchedule: 'quarterly', paymentTerms: 'on-delivery', ...extra
});

test('1. every country starts with a dated, sourced 2026 baseline and no invented values', () => {
  const models = ALL_ISO3.map((iso) => modelFor(iso, `syn-${iso}`));
  const world = createWorldState(models, { baseline: true, date: '2026-01-01', month: '2026-01' });
  const countries = Object.values(world.countries);
  assert.equal(countries.length, 196);
  assert.equal(BASELINE_META.asOf, '2026-01-01');
  let missingHog = [];
  let noProvenance = 0;
  const confidences = new Set();
  let gdpPositive = 0;
  let popPositive = 0;
  let verified = 0;
  let estimated = 0;
  let missingCurrency = 0;
  let missingCentralBank = 0;
  let missingLegislature = 0;
  for (const country of countries) {
    assert.ok(country.identity.iso3, 'iso3 set');
    assert.ok(country.government.baseline, `${country.identity.iso3} baseline metadata`);
    const b = country.government.baseline;
    assert.equal(b.asOf, '2026-01-01');
    assert.ok(b.source && b.source.length > 0);
    assert.ok(['high', 'medium', 'low'].includes(b.confidence));
    confidences.add(b.confidence);
    if (!b.verified && !b.estimated) noProvenance += 1;
    if (b.verified) verified += 1;
    if (b.estimated) estimated += 1;
    assert.ok(country.government.headOfState?.name, `${country.identity.iso3} head of state is present`);
    if (!country.government.headOfGovernment?.name) missingHog.push(country.identity.iso3);
    if (country.government.nextElectionDate) assert.ok(country.government.nextElectionDate > '2026-01-01');
    if (Number(country.economy.gdp) > 0) gdpPositive += 1;
    if (Number(country.population.total) > 0) popPositive += 1;
    if (!country.identity.currency) missingCurrency += 1;
    if (!country.identity.centralBank) missingCentralBank += 1;
    if (!country.identity.legislature) missingLegislature += 1;
  }
  assert.deepEqual(missingHog, ['SMR'], 'only San Marino head of government is absent rather than invented');
  assert.equal(noProvenance, 0, 'every baseline records verified or estimated provenance');
  assert.deepEqual([...confidences].sort(), ['high', 'low', 'medium']);
  assert.equal(verified, 192);
  assert.equal(estimated, 15);
  assert.equal(gdpPositive, 190);
  assert.equal(popPositive, 193);
  assert.equal(missingCurrency, 0);
  assert.equal(missingCentralBank, 16);
  assert.equal(missingLegislature, 2);
  for (const iso of ['CHE', 'UKR', 'EGY', 'BRN']) {
    const country = countries.find((c) => c.identity.iso3 === iso);
    assert.equal(country.government.nextElectionDate, null, `${iso} has no confident scheduled date instead of a guessed one`);
  }
  const byIso = (iso) => countries.find((c) => c.identity.iso3 === iso);
  assert.match(byIso('USA').government.headOfGovernment.name, /Donald Trump/);
  assert.match(byIso('GBR').government.headOfState.name, /Charles III/);
  assert.match(byIso('GBR').government.headOfGovernment.name, /Keir Starmer/);
  assert.match(byIso('FRA').government.headOfState.name, /Macron/);
  assert.match(byIso('FRA').government.headOfGovernment.name, /Lecornu/);
  assert.match(byIso('DEU').government.headOfState.name, /Steinmeier/);
  assert.match(byIso('DEU').government.headOfGovernment.name, /Merz/);
  assert.match(byIso('CHN').government.headOfState.name, /Xi Jinping/);
  assert.match(byIso('CHN').government.headOfGovernment.name, /Li Qiang/);
  assert.match(byIso('SAU').government.headOfState.name, /Salman/);
  assert.equal(byIso('USA').population.total, 341784857);
  assert.equal(byIso('USA').economy.gdp, 30770000000000);
  assert.equal(byIso('USA').economy.gdpYear, 2025);
  assert.equal(byIso('USA').population.year, 2025);
});

test('2. constitutional systems produce distinct election procedures and calendars', () => {
  const world = baselineWorld(['USA', 'GBR', 'FRA', 'DEU', 'CHN', 'SAU'], { mission: false, hydrate: false });
  const c = (id) => world.countries[id];
  const procedures = {
    USA: getElectionProcedure(c('840')),
    GBR: getElectionProcedure(c('826')),
    FRA: getElectionProcedure(c('250')),
    DEU: getElectionProcedure(c('276')),
    CHN: getElectionProcedure(c('156')),
    SAU: getElectionProcedure(c('682'))
  };
  const procShape = (p) => ({
    system: p.system, competitive: p.competitive, executive: p.executive, primaryRace: p.primaryRace,
    headOfStateMethod: p.headOfStateMethod, headOfGovernmentMethod: p.headOfGovernmentMethod,
    termYears: p.termYears, coalitionRule: p.coalitionRule, electionType: p.electionType, legislativeMethod: p.legislativeMethod
  });
  assert.deepEqual(procShape(procedures.USA), { system: 'presidential', competitive: true, executive: 'president', primaryRace: 'presidential', headOfStateMethod: 'popular-election', headOfGovernmentMethod: 'same-as-head-of-state', termYears: 4, coalitionRule: 'president-party', electionType: 'presidential', legislativeMethod: 'single-member-districts' });
  assert.deepEqual(procShape(procedures.GBR), { system: 'constitutional-monarchy', competitive: true, executive: 'parliament', primaryRace: 'legislative', headOfStateMethod: 'hereditary-succession', headOfGovernmentMethod: 'parliamentary-confidence', termYears: 5, coalitionRule: 'parliamentary-majority', electionType: 'parliamentary', legislativeMethod: 'first-past-the-post' });
  assert.deepEqual(procShape(procedures.FRA), { system: 'semi-presidential', competitive: true, executive: 'dual', primaryRace: 'presidential', headOfStateMethod: 'popular-election', headOfGovernmentMethod: 'parliamentary-confidence', termYears: 5, coalitionRule: 'parliamentary-majority', electionType: 'presidential', legislativeMethod: 'two-round' });
  assert.deepEqual(procShape(procedures.DEU), { system: 'parliamentary', competitive: true, executive: 'parliament', primaryRace: 'legislative', headOfStateMethod: 'indirect-or-ceremonial', headOfGovernmentMethod: 'parliamentary-confidence', termYears: 4, coalitionRule: 'parliamentary-majority', electionType: 'parliamentary', legislativeMethod: 'mixed-member-proportional' });
  assert.deepEqual(procShape(procedures.CHN), { system: 'one-party', competitive: false, executive: 'party-state', primaryRace: 'none', headOfStateMethod: 'party-or-appointed', headOfGovernmentMethod: 'party-or-appointed', termYears: 5, coalitionRule: 'ruling-party', electionType: 'none', legislativeMethod: 'appointed-electoral' });
  assert.deepEqual(procShape(procedures.SAU), { system: 'absolute-monarchy', competitive: false, executive: 'monarch', primaryRace: 'none', headOfStateMethod: 'hereditary-succession', headOfGovernmentMethod: 'same-as-head-of-state', termYears: 4, coalitionRule: 'none', electionType: 'none', legislativeMethod: 'appointed' });

  const usCal = getElectionCalendar(c('840')).calendar;
  assert.ok(usCal.some((r) => r.type === 'presidential' && r.nextDate === '2028-11-07' && r.termYears === 4 && r.method === 'electoral-college'));
  assert.ok(usCal.some((r) => r.type === 'legislative' && r.nextDate === '2026-11-03' && r.termYears === 2 && r.method === 'single-member-districts'));
  assert.equal(getElectionCalendar(c('826')).calendar.find((r) => r.type === 'legislative').nextDate, '2029-07-04');
  const frCal = getElectionCalendar(c('250')).calendar;
  assert.equal(frCal.find((r) => r.type === 'presidential').nextDate, '2027-04-11');
  assert.equal(frCal.find((r) => r.type === 'legislative').nextDate, '2029-06-30');
  assert.equal(getElectionCalendar(c('276')).calendar.find((r) => r.type === 'legislative').nextDate, '2029-02-25');
  const cnCal = getElectionCalendar(c('156')).calendar;
  assert.equal(cnCal.find((r) => r.type === 'legislative').nextDate, '2028-03-05');
  assert.equal(cnCal.find((r) => r.type === 'legislative').competitive, false);
  assert.equal(c('156').government.nextElectionDate, null);
  assert.equal(c('682').government.nextElectionDate, null);

  for (const id of ['156', '682']) {
    const attempt = holdElection(c(id), id === '156' ? '2028-03-05' : '2026-06-01', { early: true, scheduled: id === '156', worldState: world });
    assert.equal(attempt.held, false);
    assert.equal(attempt.reason, 'The constitutional system does not provide for competitive national elections.');
  }
});

test('3. elections change leadership according to outcomes and leave the player in control', () => {
  const deBadWorld = baselineWorld(['DEU', 'RUS'], { mission: false, hydrate: false });
  const de = deBadWorld.countries['276'];
  installGermanElectionScenario(de);
  de.government.approval = 18;
  de.government.stability = 22;
  de.economy.inflation = 11;
  de.economy.unemployment = 12;
  de.economy.growth = -3;
  const relationBefore = getDiplomaticStatus(deBadWorld, '276', '643').relation;
  const bad = holdElection(de, '2026-04-12', { early: true, worldState: deBadWorld });
  assert.equal(bad.held, true);
  assert.equal(bad.electionType, 'legislative');
  assert.equal(bad.winner.name, 'Reform Coalition');
  assert.equal(bad.totalSeats, 280);
  assert.equal(bad.seatsModeled, true);
  assert.equal(bad.leadershipChanged, true);
  assert.equal(bad.changedOffice, 'head-of-government');
  assert.equal(de.government.headOfGovernment.name, 'Reform Coalition nominee');
  assert.equal(de.government.headOfState.name, 'Frank-Walter Steinmeier');
  assert.equal(de.government.cabinet.ministers.length, 13);
  assert.deepEqual(de.government.coalitionPartyIds, ['deu-reform-coalition', 'deu-civic-opposition']);
  assert.equal(de.government.nextElectionDate, '2030-04-12');
  assert.equal(de.government.baseline.lockedFromRefresh, true);
  assert.equal(de.government.electionResults.length, 1);
  const result = de.government.electionResults[0];
  assert.equal(result.winnerPartyName, 'Reform Coalition');
  assert.equal(result.winnerCandidate, 'Reform Coalition nominee');
  assert.equal(result.totalSeats, 280);
  assert.equal(result.seatsModeled, true);
  assert.deepEqual(Object.keys(result).sort(), ['date', 'early', 'id', 'month', 'office', 'results', 'round', 'seatsModeled', 'system', 'totalSeats', 'turnoutPct', 'type', 'winnerCandidate', 'winnerPartyId', 'winnerPartyName', 'coalitionPartyIds'].sort());
  assert.deepEqual(Object.keys(result.results[0]).sort(), ['candidate', 'modeledCandidate', 'partyId', 'seats', 'votePct'].sort());
  assert.ok(de.government.history.some((h) => h.type === 'leadership-transition'));
  assert.ok(de.government.history.some((h) => h.type === 'election-held'));
  assert.ok(de.government.history.some((h) => h.type === 'cabinet-formed'));
  assert.ok(getDiplomaticStatus(deBadWorld, '276', '643').relation < relationBefore, 'leadership change shifts bilateral relations');
  advanceWorldNewsMonth(deBadWorld, '2026-04');
  assert.ok(deBadWorld.news.articles.some((a) => a.category === 'politics' && /Reform Coalition wins Germany parliamentary election/.test(a.headline)));

  const deBase = baselineWorld(['DEU'], { mission: false, hydrate: false }).countries['276'];
  installGermanElectionScenario(deBase);
  const base = holdElection(deBase, '2026-04-12', { early: true, worldState: deBadWorld });
  assert.equal(base.winner.name, 'CDU');
  assert.equal(deBase.government.headOfGovernment.name, 'Friedrich Merz');
  assert.ok(base.winner.seats >= 120, 'the incumbent party retains a clear plurality under normal conditions');

  const deGoodWorld = baselineWorld(['DEU'], { mission: false, hydrate: false });
  const deGood = deGoodWorld.countries['276'];
  installGermanElectionScenario(deGood);
  deGood.government.approval = 75;
  deGood.government.stability = 80;
  deGood.economy.inflation = 1.8;
  deGood.economy.unemployment = 3.5;
  deGood.economy.growth = 4;
  const good = holdElection(deGood, '2026-04-12', { early: true, worldState: deGoodWorld });
  assert.equal(good.winner.name, 'CDU');
  assert.equal(deGood.government.headOfGovernment.name, 'Friedrich Merz');
  assert.ok(good.winner.seats > base.winner.seats, 'stronger economic and approval conditions improve the incumbent result');

  const frWorld = baselineWorld(['FRA'], { mission: false, hydrate: false });
  const fr = frWorld.countries['250'];
  const frHog = fr.government.headOfGovernment.name;
  const frRes = holdElection(fr, '2026-06-01', { early: true, electionType: 'presidential', worldState: frWorld });
  assert.equal(frRes.held, true);
  assert.equal(frRes.electionType, 'presidential');
  assert.equal(frRes.changedOffice, 'head-of-state');
  assert.equal(fr.government.headOfState.name, 'Emmanuel Macron');
  assert.equal(fr.government.headOfGovernment.name, frHog);
  assert.equal(fr.government.nextElectionDate, '2031-06-01');
  assert.deepEqual(getElectionCalendar(fr).calendar.map((r) => `${r.type}:${r.nextDate}`), ['presidential:2031-06-01', 'legislative:2029-06-30']);

  const gbrWorld = baselineWorld(['GBR'], { mission: false, hydrate: false });
  const gbr = gbrWorld.countries['826'];
  const gbrRes = holdElection(gbr, '2026-06-01', { early: true, worldState: gbrWorld });
  assert.equal(gbrRes.held, true);
  assert.equal(gbrRes.electionType, 'legislative');
  assert.equal(gbrRes.winner.name, 'Labour Party');
  assert.equal(gbr.government.headOfState.name, 'Charles III');
  assert.equal(gbr.government.headOfGovernment.name, 'Keir Starmer');
  assert.equal(gbr.government.cabinet.ministers.length, 13);
  assert.equal(gbr.government.nextElectionDate, '2031-06-01');
  assert.equal(gbr.government.electionResults.length, 1);

  const schedWorld = baselineWorld(['USA', 'RUS', 'GBR', 'FRA', 'DEU'], { mission: false, hydrate: false });
  advanceWorldPoliticsRange(schedWorld, '2026-01-01', '2026-12-01');
  const usa = schedWorld.countries['840'];
  assert.equal(usa.government.headOfState.name, 'Donald Trump');
  assert.equal(usa.government.headOfGovernment.name, 'Donald Trump');
  assert.equal(usa.government.electionResults.length, 1);
  const midterm = usa.government.electionResults[0];
  assert.equal(midterm.date, '2026-11-03');
  assert.equal(midterm.type, 'legislative');
  assert.equal(midterm.winnerPartyName, 'Republican Party');
  assert.equal(midterm.totalSeats, 435);
  assert.equal(midterm.seatsModeled, false);
  assert.equal(midterm.results[0].seats, 224);
  assert.equal(usa.government.parliament.composition.reduce((s, p) => s + p.seats, 0), 435);
  assert.equal(usa.government.parliament.composition.find((p) => p.partyName === 'Republican Party').seats, 224);
  assert.deepEqual(usa.government.coalitionPartyIds, ['usa-republican-party']);
  assert.equal(usa.government.nextElectionDate, '2028-11-03');
  assert.equal(usa.government.nextElectionType, 'legislative');
  assert.ok(usa.government.history.some((h) => h.type === 'election-held'));
  const rus = schedWorld.countries['643'];
  assert.equal(rus.government.electionResults.length, 1);
  assert.equal(rus.government.electionResults[0].date, '2026-09-20');
  for (const id of ['826', '250', '276']) assert.equal(schedWorld.countries[id].government.electionResults.length, 0, 'no fixed replacement without a due election');
});

test('4. AI countries negotiate and execute trade independently while player offers wait for approval', () => {
  const world = baselineWorld();
  assert.deepEqual(getStatecraftNotifications(world, '840'), []);
  const result = advanceWorldStatecraftMonth(world, '2026-02', { playerCountryId: '840' });
  const trade = world.expansion.trade;
  const offers = trade.offers;
  const aiAccepted = offers.filter((o) => o.status === 'accepted' && o.origin === 'ai');
  assert.ok(aiAccepted.some((o) => o.fromCountryId === '036' && o.toCountryId === '410' && o.productId === 'natural-gas'));
  assert.ok(aiAccepted.some((o) => o.fromCountryId === '724' && o.toCountryId === '682' && o.productId === 'vehicles'));
  const toPlayer = offers.find((o) => o.id === 'offer-3');
  assert.equal(toPlayer.kind, 'package');
  assert.equal(toPlayer.fromCountryId, '682');
  assert.equal(toPlayer.toCountryId, '840');
  assert.equal(toPlayer.status, 'pending');
  assert.equal(toPlayer.origin, 'ai');
  const contracts = trade.contracts;
  assert.equal(contracts.find((k) => k.id === 'trade-1').sellerId, '036');
  assert.equal(contracts.find((k) => k.id === 'trade-1').buyerId, '410');
  assert.equal(contracts.find((k) => k.id === 'trade-1').status, 'active');
  assert.equal(contracts.find((k) => k.id === 'trade-2').sellerId, '724');
  assert.equal(contracts.find((k) => k.id === 'trade-2').buyerId, '682');
  assert.equal(contracts.find((k) => k.id === 'trade-2').status, 'active');

  advanceTradeMonth(world, '2026-03', { playerCountryId: '840' });
  assert.equal(trade.offers.find((o) => o.id === 'offer-3').status, 'pending', 'AI proposal to player is never auto-signed');
  assert.equal(trade.offers.filter((o) => o.fromCountryId === '840').length, 0, 'player offers are not generated for the player');
  assert.equal(trade.contracts.filter((k) => k.sellerId === '840').length, 0);

  const notifications = getStatecraftNotifications(world, '840');
  const offerNote = notifications.find((n) => n.id === 'sc-trade-offer-3');
  assert.ok(offerNote, 'pending AI offer creates a notification');
  assert.equal(offerNote.kind, 'trade');
  assert.equal(offerNote.offerId, 'offer-3');
  assert.deepEqual(offerNote.actions, ['accept', 'reject', 'negotiate', 'view-country', 'contract-details']);
  assert.match(offerNote.title, /Saudi Arabia has submitted a reciprocal trade agreement proposal/);

  const aiGov = result.aiGovernment;
  assert.equal(aiGov.countries, 11);
  assert.ok(aiGov.actions.length > 0);
  for (const action of aiGov.actions) {
    assert.notEqual(action.countryId, '840', 'player government is not automated');
    assert.equal(typeof action.ok, 'boolean');
    assert.ok(action.title && action.title.length > 0);
    if (!action.ok) assert.ok(action.reason && action.reason.length > 0);
  }
  assert.ok(aiGov.actions.some((a) => a.kind === 'judiciary' && a.title === 'Judicial independence reform' && a.ok === true && a.reason === null));
  assert.ok(aiGov.actions.some((a) => a.ok === true && a.reason === null));
});

test('5. trade packages require approval, support negotiation and enforce validation', () => {
  const world = baselineWorld();
  const estimate = estimateTradePackageValue({
    currency: 'EUR', durationMonths: 24,
    legs: [
      { direction: 'export', productId: 'agricultural-products', quantity: 100, unitPrice: 50 },
      { direction: 'import', productId: 'food-products', quantity: 20, unitPrice: 30 }
    ]
  });
  assert.equal(estimate.fxRateUsd, 1.08);
  assert.equal(estimate.legs[0].annualValueLocal, 5000);
  assert.equal(estimate.legs[0].annualValueUsd, 5400);
  assert.equal(estimate.legs[0].totalValueUsd, 10800);
  assert.equal(estimate.legs[1].annualValueLocal, 600);
  assert.equal(estimate.legs[1].annualValueUsd, 648);
  assert.equal(estimate.legs[1].totalValueUsd, 1296);
  assert.equal(estimate.totalTradeValueUsd, 12096);
  assert.equal(estimate.netAnnualValueUsd, 4752);

  const input = {
    toCountryId: '276', mode: 'reciprocal', currency: 'USD', durationMonths: 24,
    legs: [
      { direction: 'export', productId: 'agricultural-products', quantity: 10, unitPrice: 430000000, deliverySchedule: 'quarterly', paymentTerms: 'on-delivery' },
      { direction: 'import', productId: 'food-products', quantity: 5, unitPrice: 2400000000, deliverySchedule: 'quarterly', paymentTerms: 'on-delivery' }
    ]
  };
  assert.equal(estimateTradePackageValue(input).totalTradeValueUsd, 32600000000);
  const proposal = proposeTradePackage(world, '840', input, '2026-01');
  assert.equal(proposal.ok, true);
  assert.equal(proposal.offer.status, 'pending');
  assert.equal(proposal.offer.totalValueUsd, 32600000000);
  assert.equal(proposal.offer.fromCountryId, '840');
  assert.equal(proposal.offer.toCountryId, '276');
  const evaluation = evaluateTradePackage(world, proposal.offer, '276');
  assert.equal(evaluation.score, 11);
  assert.equal(evaluation.recommendation, 'counter');
  assert.equal(world.expansion.trade.contracts.length, 0, 'pending offer is not a contract');

  const sanctionsWorld = baselineWorld();
  const blockedOffer = proposeTradePackage(sanctionsWorld, '840', { toCountryId: '364', mode: 'export-only', durationMonths: 12, legs: [marketLeg(sanctionsWorld, 'export', 'machinery', 1)] }, '2026-01');
  assert.equal(blockedOffer.ok, true);
  const blocked = respondTradeOffer(sanctionsWorld, blockedOffer.offer.id, '364', 'accept', {}, '2026-01');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'Active sanctions prohibit this agreement.');

  const rulesWorld = baselineWorld();
  const badExport = proposeTradePackage(rulesWorld, '840', { toCountryId: '276', mode: 'export-only', durationMonths: 12, legs: [marketLeg(rulesWorld, 'export', 'agricultural-products', 1), marketLeg(rulesWorld, 'import', 'food-products', 1)] }, '2026-01');
  assert.equal(badExport.ok, false);
  assert.equal(badExport.reason, 'Export-only agreements cannot include import legs.');
  const badImport = proposeTradePackage(rulesWorld, '840', { toCountryId: '276', mode: 'import-only', durationMonths: 12, legs: [marketLeg(rulesWorld, 'export', 'agricultural-products', 1)] }, '2026-01');
  assert.equal(badImport.ok, false);
  assert.equal(badImport.reason, 'Import-only agreements cannot include export legs.');
  const badReciprocal = proposeTradePackage(rulesWorld, '840', { toCountryId: '276', mode: 'reciprocal', durationMonths: 12, legs: [marketLeg(rulesWorld, 'export', 'agricultural-products', 1)] }, '2026-01');
  assert.equal(badReciprocal.ok, false);
  assert.equal(badReciprocal.reason, 'Reciprocal agreements need at least one export leg and one import leg.');
  const badMulti = proposeTradePackage(rulesWorld, '840', { toCountryId: '276', mode: 'multi-product', durationMonths: 12, legs: [marketLeg(rulesWorld, 'export', 'agricultural-products', 1), marketLeg(rulesWorld, 'export', 'agricultural-products', 2)] }, '2026-01');
  assert.equal(badMulti.ok, false);
  assert.equal(badMulti.reason, 'Multi-product agreements need at least two different products.');
  const market = getTradeMarketUnitPrice(rulesWorld, 'agricultural-products');
  const badPrice = proposeTradePackage(rulesWorld, '840', { toCountryId: '276', mode: 'export-only', durationMonths: 12, legs: [{ direction: 'export', productId: 'agricultural-products', quantity: 1, unitPrice: market * 10 }] }, '2026-01');
  assert.equal(badPrice.ok, false);
  assert.match(badPrice.reason, /plausible negotiating range/);

  const counterWorld = baselineWorld();
  const prop = proposeTradePackage(counterWorld, '840', { toCountryId: '276', mode: 'export-only', durationMonths: 12, legs: [marketLeg(counterWorld, 'export', 'agricultural-products', 10)] }, '2026-01');
  assert.equal(prop.ok, true);
  const nonParty = respondTradeOffer(counterWorld, prop.offer.id, '826', 'accept', {}, '2026-01');
  assert.equal(nonParty.ok, false);
  assert.equal(nonParty.reason, 'Only a party to the package may respond.');
  const selfAccept = respondTradeOffer(counterWorld, prop.offer.id, '840', 'accept', {}, '2026-01');
  assert.equal(selfAccept.ok, false);
  assert.equal(selfAccept.reason, 'Only the recipient can accept an unchanged proposal.');
  const counter = respondTradeOffer(counterWorld, prop.offer.id, '276', 'counter', { unitPrice: getTradeMarketUnitPrice(counterWorld, 'agricultural-products') * 0.9 }, '2026-01');
  assert.equal(counter.ok, true);
  const doubleCounter = respondTradeOffer(counterWorld, prop.offer.id, '276', 'counter', { unitPrice: getTradeMarketUnitPrice(counterWorld, 'agricultural-products') * 0.9 }, '2026-01');
  assert.equal(doubleCounter.ok, false);
  assert.equal(doubleCounter.reason, 'A party cannot counter its own counteroffer.');
  const accepted = respondTradeOffer(counterWorld, prop.offer.id, '840', 'accept', {}, '2026-01');
  assert.equal(accepted.ok, true);
  assert.equal(accepted.contracts.length, 1);
  assert.equal(accepted.contracts[0].status, 'active');
});

test('6. accepted trade agreements change production, revenue, budgets, markets and diplomacy', () => {
  const world = baselineWorld();
  const relationBefore = getDiplomaticStatus(world, '840', '276').relation;
  const usTreasuryBefore = world.countries['840'].economy.fiscal.treasuryStock;
  const deTreasuryBefore = world.countries['276'].economy.fiscal.treasuryStock;
  const usAgriBefore = world.countries['840'].statecraft.production.sectors['agricultural-products'].exportAvailable;
  const deFoodBefore = world.countries['276'].statecraft.production.sectors['food-products'].exportAvailable;
  const proposal = proposeTradePackage(world, '840', {
    toCountryId: '276', mode: 'reciprocal', currency: 'USD', durationMonths: 24,
    legs: [
      { direction: 'export', productId: 'agricultural-products', quantity: 10, unitPrice: 430000000, deliverySchedule: 'quarterly', paymentTerms: 'on-delivery' },
      { direction: 'import', productId: 'food-products', quantity: 5, unitPrice: 2400000000, deliverySchedule: 'quarterly', paymentTerms: 'on-delivery' }
    ]
  }, '2026-01');
  assert.equal(proposal.ok, true);
  const signed = respondTradeOffer(world, proposal.offer.id, '276', 'accept', {}, '2026-01');
  assert.equal(signed.ok, true);
  assert.equal(signed.contracts.length, 2);
  const exportContract = signed.contracts.find((k) => k.sellerId === '840');
  const importContract = signed.contracts.find((k) => k.sellerId === '276');
  assert.equal(exportContract.productId, 'agricultural-products');
  assert.equal(exportContract.buyerId, '276');
  assert.equal(exportContract.totalValueUsd, 8600000000);
  assert.equal(exportContract.status, 'active');
  assert.equal(exportContract.packageId, proposal.offer.id);
  assert.equal(exportContract.packageMode, 'reciprocal');
  assert.equal(importContract.productId, 'food-products');
  assert.equal(importContract.buyerId, '840');
  assert.equal(importContract.totalValueUsd, 24000000000);
  assert.equal(importContract.status, 'active');
  assert.ok(getDiplomaticStatus(world, '840', '276').relation > relationBefore, 'signed reciprocal agreement improves relations');

  for (const month of ['2026-02', '2026-03', '2026-04']) advanceTradeMonth(world, month, { playerCountryId: '840' });
  for (const contract of [exportContract, importContract]) {
    assert.equal(contract.monthsElapsed, 3);
    assert.equal(contract.deliveriesCompleted, 1);
    assert.equal(contract.deliveriesTotal, 8);
    assert.equal(contract.lastDeliveryMonth, '2026-04');
    assert.equal(contract.complianceScore, 100);
    assert.equal(contract.pendingPayments?.length ?? contract.pendingPayments, 0);
    const types = contract.history.map((h) => h.action || h.type);
    assert.ok(types.includes('signed'));
    assert.ok(types.includes('delivery'));
    assert.ok(types.includes('payment'));
  }
  const usTreasuryAfter = world.countries['840'].economy.fiscal.treasuryStock;
  const deTreasuryAfter = world.countries['276'].economy.fiscal.treasuryStock;
  assert.equal(usTreasuryAfter - usTreasuryBefore, -1925000000, 'net food importer pays more on the first quarterly delivery');
  assert.equal(deTreasuryAfter - deTreasuryBefore, 1925000000);
  const usAgriAfter = world.countries['840'].statecraft.production.sectors['agricultural-products'].exportAvailable;
  const deFoodAfter = world.countries['276'].statecraft.production.sectors['food-products'].exportAvailable;
  assert.ok(Math.abs((usAgriBefore - usAgriAfter) - 2.5) < 4, 'US agricultural export availability drops by the quarterly delivery');
  assert.ok(Math.abs((deFoodBefore - deFoodAfter) - 1.25) < 4, 'German food export availability drops by the quarterly delivery');
  const overview = getTradeOverview(world, '840');
  for (const key of ['countryId', 'incomingOffers', 'outgoingOffers', 'offers', 'contracts', 'activeContracts', 'sectors', 'markets', 'exportsValue', 'importsValue', 'tradeBalance', 'tariffRatePct', 'lastUpdatedMonth', 'deliverySchedules', 'paymentTerms', 'currencies', 'currencyNote', 'packageModes']) {
    assert.ok(key in overview, `trade overview exposes ${key}`);
  }
  assert.equal(getProductionOverview(world, '840').sectors.length, 17);
  assert.ok(world.expansion.trade.contracts.filter((k) => k.status === 'active').length >= 2);
});

test('7. diplomacy uses country-specific multi-dimensional 2026 baselines, sanctions and treaties', () => {
  assert.deepEqual([...RELATIONSHIP_DIMENSIONS], ['political', 'economic', 'security', 'publicPosition', 'treatyCommitments']);
  const world = baselineWorld(['USA', 'GBR', 'IRN', 'MEX', 'RUS', 'UKR'], { mission: true, hydrate: true });
  const usGbr = getDiplomaticStatus(world, '840', '826');
  assert.equal(usGbr.relation, 84);
  assert.deepEqual(usGbr.dimensions, { political: 86, economic: 72, security: 88, publicPosition: 78, treatyCommitments: 92 });
  assert.equal(usGbr.recognition.recognized, true);
  assert.equal(usGbr.recognition.status, 'full-diplomatic-relations');
  assert.equal(usGbr.historicalContext, 'Special relationship, NATO and Five Eyes.');
  assert.ok(usGbr.treaties.some((t) => t.name === 'NATO collective-defence membership'));
  assert.ok(usGbr.treaties.some((t) => t.name === 'Five Eyes intelligence partnership'));
  assert.deepEqual(usGbr.tradeAgreements, []);
  assert.deepEqual(usGbr.disagreements, []);
  assert.equal(usGbr.sanctions, null);
  assert.equal(usGbr.baseline.asOf, '2026-01-01');
  assert.equal(usGbr.baseline.anchor, 'curated-pair');
  assert.equal(usGbr.baseline.scalarAnchor, 84);
  assert.equal(usGbr.baseline.confidence, 'medium');
  assert.equal(usGbr.baseline.source, 'Curated 2026 diplomatic baseline from documented public relationships');
  assert.equal(usGbr.baseline.verified, false);
  assert.equal(usGbr.baseline.estimated, true);
  assert.equal(usGbr.baseline.applied, true);
  assert.equal(usGbr.baseline.appliedAtMonth, '2025-01');
  assert.equal(getDiplomaticStatus(world, '826', '840').relation, 84, 'relation is symmetric');

  const usIrn = getDiplomaticStatus(world, '840', '364');
  assert.equal(usIrn.relation, -74);
  assert.deepEqual(usIrn.dimensions, { political: -78, economic: -62, security: -84, publicPosition: -76, treatyCommitments: -68 });
  assert.equal(usIrn.historicalContext, 'Sanctions, nuclear dispute and regional proxy confrontation.');
  assert.equal(usIrn.disagreements.length, 1);
  assert.equal(usIrn.disagreements[0].severity, 'high');
  assert.equal(usIrn.sanctions.key, '364:840');
  assert.equal(usIrn.sanctions.status, 'active');
  assert.equal(usIrn.sanctions.imposedMonth, '2022-02');
  assert.equal(usIrn.sanctions.tradeRestrictionPct, 20);
  assert.equal(usIrn.sanctions.baseline, true);

  const usMex = getDiplomaticStatus(world, '840', '484');
  assert.equal(usMex.relation, 60);
  assert.equal(usMex.historicalContext, 'USMCA partners with migration and security friction.');
  assert.ok(usMex.tradeAgreements.some((t) => t.name === 'USMCA' && t.asOf === '2026-01-01' && t.source === 'Trade agreement membership' && t.confidence === 'high'));
  assert.ok(JSON.stringify(usMex.treaties).includes('USMCA'));

  const rusUkr = getDiplomaticStatus(world, '643', '804');
  assert.equal(rusUkr.relation, -90);
  assert.equal(rusUkr.historicalContext, 'Full-scale war since 2022; diplomatic relations severed; extensive sanctions and contested occupied territories.');
  assert.equal(rusUkr.sanctions.status, 'active');
  assert.ok(world.diplomacy.sanctions.some((s) => s.key === '364:840' && s.status === 'active' && s.tradeRestrictionPct === 20));
  assert.ok(world.diplomacy.sanctions.some((s) => s.key === '643:804' && s.status === 'active'));

  const alliance = proposeAgreementNegotiation(world, '840', '826', 'alliance', { durationMonths: 60 }, '2026-02');
  assert.equal(alliance.ok, true);
  assert.equal(alliance.evaluation.score, 92);
  assert.equal(alliance.evaluation.recommendation, 'accept');
  const selfAccept = respondAgreementNegotiation(world, alliance.negotiation.id, '840', 'accept', {}, '2026-02');
  assert.equal(selfAccept.ok, false);
  assert.equal(selfAccept.reason, 'The proposing country cannot accept its own proposal; await the counterparty.');
  const accepted = respondAgreementNegotiation(world, alliance.negotiation.id, '826', 'accept', {}, '2026-02');
  assert.equal(accepted.ok, true);
  assert.equal(accepted.accepted, true);
  assert.equal(accepted.agreement.type, 'alliance');
  assert.equal(accepted.agreement.status, 'active');
  assert.equal(accepted.agreement.durationMonths, 60);
  assert.ok(accepted.agreement.participants.includes('840'));
  assert.ok(accepted.agreement.participants.includes('826'));

  const blockedAlliance = proposeAgreementNegotiation(world, '840', '364', 'alliance', { durationMonths: 48 }, '2026-02');
  assert.equal(blockedAlliance.ok, false);
  assert.equal(blockedAlliance.reason, 'Active bilateral sanctions block this agreement.');
  const blockedTrade = proposeAgreementNegotiation(world, '840', '364', 'trade', { durationMonths: 24 }, '2026-02');
  assert.equal(blockedTrade.ok, false);
  assert.equal(blockedTrade.reason, 'Active bilateral sanctions block this agreement.');
  const peace = proposeAgreementNegotiation(world, '840', '364', 'peace', { durationMonths: 24 }, '2026-02');
  assert.equal(peace.ok, true);
  assert.equal(peace.evaluation.score, 1);
  assert.equal(peace.evaluation.recommendation, 'accept');
  const tradeWithMexico = proposeAgreementNegotiation(world, '840', '484', 'trade', { durationMonths: 36 }, '2026-02');
  assert.equal(tradeWithMexico.ok, true);
  assert.equal(tradeWithMexico.evaluation.score, 68);
  assert.equal(AGREEMENT_CATALOG.length, 13, 'all diplomatic agreement types are defined');
});

test('8. AI governments propose, evaluate and sign alliances without auto-signing player proposals', () => {
  const world = baselineWorld();
  const created = generateAIAgreementProposals(world, '2026-02', { maxProposals: 10 });
  assert.equal(created.length, 10);
  const signed = created.filter((item) => item.agreement);
  const pending = created.filter((item) => item.pendingPlayer);
  assert.equal(signed.length, 8);
  assert.equal(pending.length, 2);
  for (const item of signed) {
    const agreement = item.agreement;
    assert.equal(agreement.status, 'active');
    assert.ok(!agreement.participants.includes('840'));
    for (const key of ['type', 'participants', 'signedMonth', 'durationMonths', 'endMonth', 'reviewMonth', 'objectives', 'obligations', 'conditions', 'financialCommitments', 'approvalRequirements', 'ratificationRequirements', 'terms', 'history']) {
      assert.ok(key in agreement, `AI agreement exposes ${key}`);
    }
    assert.equal(agreement.ratification.status, 'ratified');
    assert.equal(item.negotiation.origin, 'ai');
  }
  assert.ok(new Set(signed.map((item) => item.agreement.type)).size >= 2, 'AI countries pursue different agreement types');
  assert.ok(signed.some((item) => item.agreement.type === 'regional'));
  assert.ok(signed.some((item) => item.agreement.type === 'security-cooperation'));
  for (const item of pending) {
    const n = item.negotiation;
    assert.equal(n.status, 'pending');
    assert.equal(n.targetId, '840');
    assert.equal(n.origin, 'ai');
    for (const key of ['objectives', 'obligations', 'conditions', 'financialCommitments', 'approvalRequirements', 'ratificationRequirements', 'note', 'history', 'lastEvaluation']) {
      assert.ok(key in n, `pending proposal exposes ${key}`);
    }
  }
  assert.ok(pending.some((item) => item.negotiation.proposerId === '682'));
  assert.ok(pending.some((item) => item.negotiation.proposerId === '826'));

  const notifications = getStatecraftNotifications(world, '840');
  for (const item of pending) {
    const note = notifications.find((nt) => nt.kind === 'agreement' && nt.negotiationId === item.negotiation.id);
    assert.ok(note, `pending agreement ${item.negotiation.id} notifies player`);
    assert.deepEqual(note.actions, ['negotiate', 'view-country']);
  }
  const beforeAgreements = world.diplomacy.agreements.length;
  advanceAgreementNegotiations(world, '2026-03');
  advanceDiplomacy(world, '2026-03');
  assert.ok(world.diplomacy.agreements.length > beforeAgreements, 'advancing diplomacy signs additional AI agreements');
  for (const item of pending) {
    const current = world.diplomacy.agreementNegotiations.find((n) => n.id === item.negotiation.id);
    assert.equal(current.status, 'pending', 'player-facing proposal waits for approval');
  }
  const saudi = world.diplomacy.agreementNegotiations.find((n) => n.targetId === '840' && n.proposerId === '682' && n.type === 'security-cooperation');
  assert.ok(saudi);
  const accepted = respondAgreementNegotiation(world, saudi.id, '840', 'accept', {}, '2026-03');
  assert.equal(accepted.ok, true);
  assert.equal(accepted.accepted, true);
  assert.equal(accepted.agreement.type, 'security-cooperation');
  assert.equal(accepted.agreement.status, 'active');
  assert.ok(accepted.agreement.participants.includes('840'));
  assert.ok(accepted.agreement.participants.includes('682'));
});

test('9. ministers and institutions execute configured priorities and AI governments act through the same system', () => {
  const world = baselineWorld(P20, { activeCount: 20 });
  hydrateWorldStatecraft(world, { playerCountryId: '840', activeCount: 20 });
  const authority = getAuthority(world, '840');
  assert.equal(authority.id, 'presidential');
  assert.equal(authority.canSetBudget, true);
  const overview0 = getCabinetOverview(world, '840');
  assert.equal(overview0.ministries.length, 17);
  for (const key of ['country', 'authority', 'ministries', 'nationalBudget', 'priorities', 'pendingProposals', 'meetings', 'history', 'securityQueue', 'nextMeetingMonth', 'lastMeetingMonth', 'lastReport']) {
    assert.ok(key in overview0, `cabinet overview exposes ${key}`);
  }
  const share = setCabinetBudgetShare(world, '840', 'health', 0.2, '2026-02');
  assert.equal(share.ok, true);
  const healthShare = getCabinetOverview(world, '840').ministries.find((m) => m.ministryId === 'health' || m.id === 'health');
  assert.ok(healthShare);
  assert.ok(Math.abs((healthShare.budgetShare ?? healthShare.share) - 0.2) < 0.001);
  const shares = getCabinetOverview(world, '840').ministries.reduce((sum, m) => sum + (m.budgetShare ?? m.share ?? 0), 0);
  assert.ok(Math.abs(shares - 1) < 0.001);
  const priority = setMinistryPriority(world, '840', 'health', 'Expand primary care', '2026-02');
  assert.equal(priority.ok, true);
  assert.equal(getMinister(world, '840', 'health').priority, 'Expand primary care');
  assert.ok(getMinister(world, '840', 'health').priorities.includes('Expand primary care'));
  const limit = setMinistrySpendingLimit(world, '840', 'health', 120, '2026-02');
  assert.equal(limit.ok, true);
  assert.equal(getMinister(world, '840', 'health').spendingLimitPct, 120);
  const delegate = delegateMinistryAuthority(world, '840', 'health', true, '2026-02');
  assert.equal(delegate.ok, true);
  assert.equal(world.countries['840'].statecraft.governance.delegated.health, true);
  const priorities = setNationalPriorities(world, '840', ['economic growth', 'health'], '2026-02');
  assert.equal(priorities.ok, true);
  assert.deepEqual(world.countries['840'].statecraft.cabinet.priorities, ['economic growth', 'health']);
  assert.deepEqual(getCabinetOverview(world, '840').priorities, ['economic growth', 'health']);
  const proposal = createProposal(world, '840', {
    ministryId: 'health', title: 'Clinic expansion', costUsd: 2e9, ministerDecides: true,
    effects: { approval: 0.5 }, authorityRequired: 'minister'
  }, '2026-02');
  assert.equal(proposal.ok, true);
  assert.equal(proposal.proposal.id, 'prop-1');
  assert.equal(proposal.proposal.status, 'delegated');
  assert.equal(proposal.proposal.authorityRequired, 'minister');
  const minister = getMinister(world, '840', 'health');
  assert.ok((minister.currentDecisions || []).some((d) => d.title === 'Clinic expansion'));
  const overview1 = getCabinetOverview(world, '840');
  assert.ok(!overview1.pendingProposals.some((p) => p.id === 'prop-1'), 'delegated proposal is executed by the minister, not pending presidential sign-off');
  assert.deepEqual(overview1.priorities, ['economic growth', 'health']);

  const meeting = holdCabinetMeeting(world, '840', '2026-02');
  assert.equal(meeting.ok, true);
  assert.equal(meeting.meeting.status, 'open');
  assert.deepEqual(meeting.meeting.priorities, ['economic growth', 'health']);
  assert.ok(meeting.meeting.agenda.length > 0);
  for (const item of meeting.meeting.agenda) {
    for (const key of ['id', 'ministryId', 'topic', 'finding', 'recommendation', 'costUsd', 'effects', 'priority', 'status', 'createdMonth']) {
      assert.ok(key in item, `agenda item exposes ${key}`);
    }
  }

  const ai = runAIGovernment(world, '2026-03', { playerCountryId: '840', activeIds: Object.keys(world.countries) });
  assert.equal(ai.countries, 19);
  assert.ok(ai.actions.length > 0);
  for (const action of ai.actions) {
    assert.notEqual(action.countryId, '840');
    assert.equal(action.ok, true);
    assert.ok(action.title);
    assert.equal(action.reason, null);
  }
});

test('10. reference data refresh never overwrites simulation history and falls back offline', () => {
  const world = baselineWorld(P20, { date: '2026-04-12', month: '2026-04', clock: '2026-04-12' });
  const de = world.countries['276'];
  installGermanElectionScenario(de);
  de.government.approval = 18;
  de.government.stability = 22;
  de.economy.inflation = 11;
  de.economy.unemployment = 12;
  de.economy.growth = -3;
  const election = holdElection(de, '2026-04-12', { early: true, worldState: world });
  assert.equal(election.held, true);
  const tradeProp = proposeTradePackage(world, '840', {
    toCountryId: '276', mode: 'reciprocal', currency: 'USD', durationMonths: 24,
    legs: [
      { direction: 'export', productId: 'agricultural-products', quantity: 10, unitPrice: 430000000, deliverySchedule: 'quarterly', paymentTerms: 'on-delivery' },
      { direction: 'import', productId: 'food-products', quantity: 5, unitPrice: 2400000000, deliverySchedule: 'quarterly', paymentTerms: 'on-delivery' }
    ]
  }, '2026-04');
  assert.equal(tradeProp.ok, true);
  const trade = respondTradeOffer(world, tradeProp.offer.id, '276', 'accept', {}, '2026-04');
  assert.equal(trade.ok, true);
  const alliance = proposeAgreementNegotiation(world, '840', '826', 'alliance', { durationMonths: 60 }, '2026-04');
  assert.equal(alliance.ok, true);
  const signed = respondAgreementNegotiation(world, alliance.negotiation.id, '826', 'accept', {}, '2026-04');
  assert.equal(signed.ok, true);
  const deSnapshot = JSON.stringify({
    hog: de.government.headOfGovernment,
    hos: de.government.headOfState,
    results: de.government.electionResults,
    cabinet: de.government.cabinet,
    coalition: de.government.coalitionPartyIds
  });
  assert.equal(de.government.headOfGovernment.name, 'Reform Coalition nominee');
  assert.equal(de.government.electionResults.length, 1);
  assert.equal(de.government.cabinet.ministers.length, 13);

  const payload = {
    asOf: '2026-12-01',
    countries: {
      DEU: { currency: 'refresh-euro', centralBank: 'Refresh Bank', legislature: 'Refresh Parliament', headOfState: 'Refresh Leader', provenance: { asOf: '2026-12-01', retrieved: '2026-12-02', source: 'refresh-test', confidence: 'high' } },
      USA: { currency: 'refresh-dollar', provenance: { asOf: '2026-12-01', retrieved: '2026-12-02', source: 'refresh-test', confidence: 'high' } },
      ITA: { currency: 'refresh-lira', provenance: { asOf: '2026-12-01', retrieved: '2026-12-02', source: 'refresh-test', confidence: 'high' } }
    }
  };
  const applied = applyReferenceRefresh(world, payload, '2026-12');
  assert.equal(applied.ok, true);
  assert.equal(applied.status, 'refreshed-reference-only');
  assert.equal(applied.preservedSimulationHistory, true);
  assert.deepEqual(applied.updated.map((u) => u.iso3), ['DEU', 'USA', 'ITA']);
  assert.deepEqual(applied.updated[0].fields, []);
  assert.equal(applied.updated[0].preservedSimulationChanges, true);
  assert.equal(applied.updated[1].preservedSimulationChanges, false);
  assert.equal(applied.updated[2].preservedSimulationChanges, false);
  assert.equal(de.government.headOfGovernment.name, 'Reform Coalition nominee');
  assert.equal(de.government.headOfState.name, 'Frank-Walter Steinmeier');
  assert.equal(de.government.electionResults.length, 1);
  assert.equal(de.government.cabinet.ministers.length, 13);
  assert.equal(de.identity.currency, 'euro');
  assert.equal(de.government.currency, 'euro');
  assert.equal(world.countries['840'].identity.currency, 'United States dollar');
  assert.equal(de.government.referenceData.asOf, '2026-12-01');
  assert.equal(de.government.referenceData.retrieved, '2026-12-02');
  assert.equal(de.government.referenceData.source, 'refresh-test');
  assert.equal(de.government.referenceData.confidence, 'high');
  assert.equal(de.government.referenceData.refreshedMonth, '2026-12');
  assert.equal(de.government.referenceData.simulationValuesPreserved, true);
  assert.equal(JSON.stringify({
    hog: de.government.headOfGovernment,
    hos: de.government.headOfState,
    results: de.government.electionResults,
    cabinet: de.government.cabinet,
    coalition: de.government.coalitionPartyIds
  }), deSnapshot);

  const status = getDataRefreshStatus(world);
  assert.equal(status.status, 'refreshed-reference-only');
  assert.equal(status.asOf, '2026-12-01');
  assert.equal(status.lastSuccessMonth, '2026-12');
  assert.equal(status.countriesWithBaseline, 20);
  assert.equal(status.countryCount, 20);
  assert.equal(status.baselineVersion, '2026.1');
  assert.equal(status.baselineAsOf, '2026-01-01');
  assert.deepEqual(status.snapshots.map((s) => s.kind), ['historical-baseline', 'current-reference']);
  assert.equal(status.simulationHistoryCounts.elections, 1);
  assert.equal(status.simulationHistoryCounts.tradeContracts, 2);
  assert.ok(status.simulationHistoryCounts.agreements >= 1);
  assert.ok(status.simulationHistoryCounts.negotiations >= 1);
  const snapshotCount = status.snapshots.length;

  const offline = applyReferenceRefresh(world, null, '2027-01');
  assert.deepEqual(offline, { ok: false, status: 'offline-using-stored-baseline', updated: [], preservedSimulationHistory: true });
  const statusAfter = getDataRefreshStatus(world);
  assert.equal(statusAfter.status, 'offline-using-stored-baseline');
  assert.equal(statusAfter.error, 'Reference source unavailable; bundled baseline retained.');
  assert.equal(statusAfter.snapshots.length, snapshotCount);
  assert.equal(statusAfter.simulationHistoryCounts.elections, 1);
  assert.equal(statusAfter.simulationHistoryCounts.tradeContracts, 2);
  assert.equal(de.government.headOfGovernment.name, 'Reform Coalition nominee');
  assert.equal(de.government.cabinet.ministers.length, 13);
});

test('11. all systems advance on consistent simulation time', () => {
  const world = baselineWorld(P20, { date: '2026-04-01', month: '2026-04', clock: '2026-04-01' });
  const prev = '2026-03-31';
  const curr = '2026-04-01';
  advanceWorldEconomy(world, prev, curr);
  advanceWorldPopulationRange(world, prev, curr);
  advanceWorldTradeRange(world, prev, curr);
  advanceDiplomacyRange(world, prev, curr);
  advanceWorldStatecraftRange(world, prev, curr, { playerCountryId: '840' });
  advanceWorldPoliticsRange(world, prev, curr);
  advanceWorldNewsMonth(world, '2026-04');
  advanceWorldSimulationDaily(world, curr);
  assert.equal(world.clock.date, '2026-04-01');
  assert.equal(world.expansion.trade.lastUpdatedMonth, '2026-04');
  assert.equal(world.diplomacy.lastUpdatedMonth, '2026-04');
  assert.equal(world.expansion.lastUpdatedMonth, '2026-04');
  assert.equal(world.news.lastProcessedMonth, '2026-04');
  assert.equal(world.simulation.lastDailyDate, '2026-04-01');
  assert.equal(getWorldSimulationSummary(world).indicators.month, '2026-04');
  const countries = Object.values(world.countries);
  for (const country of countries) {
    assert.equal(country.government.lastSimulatedMonth, '2026-04', `${country.identity.iso3} government time`);
    assert.equal(country.population.lastSimulatedMonth, '2026-04', `${country.identity.iso3} population time`);
  }
  assert.deepEqual(Object.keys(getWorldSimulationSummary(world)), ['indicators', 'lastDailyDate', 'lastWeeklyMonday', 'lastQuarterlyMonth', 'lastAnnualYear', 'latestWeekly', 'latestQuarterly', 'latestAnnual', 'dailyPoints', 'reports']);
  const economies = countries.map((c) => [c.identity.iso3, c.economy.lastSimulatedMonth]);
  const missingFiscal = economies.filter(([, m]) => m !== '2026-04').map(([iso]) => iso).sort();
  assert.deepEqual(missingFiscal, ['CHN', 'IRN', 'JPN'], 'only countries without fiscal baseline are skipped rather than simulated with invented budgets');
  assert.equal(economies.filter(([, m]) => m === '2026-04').length, 17);
});

test('12. save/load preserves leaders, elections, contracts, alliances and configurations with migration', () => {
  const world = baselineWorld(P20, { date: '2026-04-12', month: '2026-04', clock: '2026-04-12' });
  const de = world.countries['276'];
  installGermanElectionScenario(de);
  de.government.approval = 18;
  de.government.stability = 22;
  de.economy.inflation = 11;
  de.economy.unemployment = 12;
  de.economy.growth = -3;
  const election = holdElection(de, '2026-04-12', { early: true, worldState: world });
  assert.equal(election.held, true);
  const tradeProp = proposeTradePackage(world, '840', {
    toCountryId: '276', mode: 'reciprocal', currency: 'USD', durationMonths: 24,
    legs: [
      { direction: 'export', productId: 'agricultural-products', quantity: 10, unitPrice: 430000000, deliverySchedule: 'quarterly', paymentTerms: 'on-delivery' },
      { direction: 'import', productId: 'food-products', quantity: 5, unitPrice: 2400000000, deliverySchedule: 'quarterly', paymentTerms: 'on-delivery' }
    ]
  }, '2026-04');
  assert.equal(tradeProp.ok, true);
  const acceptedTrade = respondTradeOffer(world, tradeProp.offer.id, '276', 'accept', {}, '2026-04');
  assert.equal(acceptedTrade.ok, true);
  assert.equal(acceptedTrade.contracts.length, 2);
  const pendingPackage = proposeTradePackage(world, '682', {
    toCountryId: '840', mode: 'export-only', currency: 'USD', durationMonths: 12,
    legs: [{ direction: 'export', productId: 'crude-oil', quantity: 50, unitPrice: getTradeMarketUnitPrice(world, 'crude-oil'), deliverySchedule: 'quarterly', paymentTerms: 'on-delivery' }]
  }, '2026-04');
  assert.equal(pendingPackage.ok, true);
  const alliance = proposeAgreementNegotiation(world, '840', '826', 'alliance', { durationMonths: 60 }, '2026-04');
  assert.equal(alliance.ok, true);
  const signedAlliance = respondAgreementNegotiation(world, alliance.negotiation.id, '826', 'accept', {}, '2026-04');
  assert.equal(signedAlliance.ok, true);
  const pendingAgreement = proposeAgreementNegotiation(world, '682', '840', 'security-cooperation', { durationMonths: 48 }, '2026-04');
  assert.equal(pendingAgreement.ok, true);
  assert.equal(setCabinetBudgetShare(world, '840', 'health', 0.2, '2026-04').ok, true);
  assert.equal(setMinistryPriority(world, '840', 'health', 'Expand primary care', '2026-04').ok, true);
  assert.equal(setMinistrySpendingLimit(world, '840', 'health', 120, '2026-04').ok, true);
  assert.equal(delegateMinistryAuthority(world, '840', 'health', true, '2026-04').ok, true);
  assert.equal(setNationalPriorities(world, '840', ['economic growth', 'health'], '2026-04').ok, true);

  const contractCount = world.expansion.trade.contracts.length;
  const agreementCount = world.diplomacy.agreements.length;
  const ids = Object.keys(world.countries);
  const full = makeSaveEnvelope(world);
  const compact = makeCompactSaveEnvelope(world);
  assert.equal(compact.saveEncoding, 'security-baseline');
  assert.ok(JSON.stringify(compact).length < JSON.stringify(full).length, 'compact save is smaller than a full save');
  const parsed = parseSave(JSON.stringify(compact), ids);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.envelope.formatVersion, SAVE_FORMAT_VERSION);
  assert.equal(parsed.envelope.formatVersion, 12);
  const restored = restoreWorldState(parsed.envelope, ids);
  hydrateWorldStatecraft(restored, { playerCountryId: '840', activeCount: 12 });
  assert.equal(restored.clock.date, '2026-04-12');
  assert.equal(restored.mission.playerCountryId, '840');
  const rDe = restored.countries['276'];
  assert.equal(rDe.government.headOfGovernment.name, 'Reform Coalition nominee');
  assert.equal(rDe.government.headOfState.name, 'Frank-Walter Steinmeier');
  assert.equal(rDe.government.electionResults.length, 1);
  assert.equal(rDe.government.cabinet.ministers.length, 13);
  assert.deepEqual(rDe.government.coalitionPartyIds, ['deu-reform-coalition', 'deu-civic-opposition']);
  assert.equal(rDe.government.baseline.lockedFromRefresh, true);
  assert.equal(restored.expansion.trade.contracts.length, contractCount);
  assert.equal(restored.expansion.trade.offers.find((o) => o.id === pendingPackage.offer.id).status, 'pending');
  assert.equal(restored.expansion.trade.offers.find((o) => o.id === tradeProp.offer.id).status, 'accepted');
  assert.equal(restored.diplomacy.agreements.length, agreementCount);
  assert.ok(restored.diplomacy.agreements.some((a) => a.type === 'alliance' && a.status === 'active' && a.participants.includes('840') && a.participants.includes('826')));
  assert.ok(restored.diplomacy.agreementNegotiations.some((n) => n.id === pendingAgreement.negotiation.id && n.status === 'pending' && n.targetId === '840'));
  const cabinet = getCabinetOverview(restored, '840');
  const health = cabinet.ministries.find((m) => m.ministryId === 'health' || m.id === 'health');
  assert.ok(Math.abs((health.budgetShare ?? health.share) - 0.2) < 0.001);
  assert.equal(getMinister(restored, '840', 'health').priority, 'Expand primary care');
  assert.equal(getMinister(restored, '840', 'health').spendingLimitPct, 120);
  assert.equal(getMinister(restored, '840', 'health').delegatedMajor, true);
  assert.equal(restored.countries['840'].statecraft.governance.delegated.health, true);
  assert.deepEqual(restored.countries['840'].statecraft.cabinet.priorities, ['economic growth', 'health']);

  const legacy = makeSaveEnvelope(world);
  legacy.formatVersion = 10;
  const migrated = parseSave(JSON.stringify(legacy), ids);
  assert.equal(migrated.valid, true);
  assert.equal(migrated.envelope.formatVersion, 12);
});

test('13. map and existing window systems remain registered and functional', () => {
  const ids = windowDefinitions.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
  const original = ['overview', 'government', 'economy', 'diplomacy', 'military', 'security', 'population', 'infrastructure', 'technology', 'news', 'crisis', 'crisisDetail', 'projects', 'history'];
  const added = ['cabinet', 'production', 'trade', 'investment', 'centralBank', 'energy', 'organizations', 'militaryInventory', 'militaryProcurement', 'healthcare', 'education', 'migration', 'environment', 'science', 'tourism', 'media', 'judiciary', 'culture', 'regions', 'parties', 'partyProfile', 'opposition', 'parliament'];
  for (const id of [...original, ...added]) assert.ok(ids.includes(id), `window ${id} registered`);
  assert.equal(ids.length, original.length + added.length);
  for (const def of windowDefinitions) {
    assert.equal(typeof def.render, 'function', `${def.id} renders with the shared window contract`);
    assert.ok(def.title || def.label, `${def.id} has a title`);
  }
  assert.ok(typeof NUMERIC_ISO3['840'] === 'string');
  assert.equal(ISO3_TO_NUMERIC.USA, '840');
  assert.equal(Object.keys(LEADER_DATA).length, 196);
});
