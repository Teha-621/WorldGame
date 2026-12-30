import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountryModel } from '../src/country.js';
import { createWorldState, makeCompactSaveEnvelope, makeSaveEnvelope, parseSave } from '../src/world-state.js';
import {
  hydrateWorldStatecraft, advanceWorldStatecraftMonth, getOrganizationOverview, applyToOrganization,
  inviteToOrganization, respondOrganizationInvitation, castOrganizationVote, foundOrganization,
  advanceOrganizationsMonth
} from '../src/statecraft.js?v=3';
import {
  getCabinetOverview, createProposal, decideProposal, getAuthority, setCabinetBudgetShare,
  setMinistrySpendingLimit, appointMinister, dismissMinister, overruleMinistryDecision,
  getOrdinarilyHandledByMinister, getPendingPresidentialSecurityDecisions, authorizeSpecialUnitResponse
} from '../src/statecraft-governance.js?v=3';
import {
  getProductionOverview, getTradeOverview, proposeTradeOffer, respondTradeOffer, advanceTradeMonth,
  createInvestmentProposal, respondInvestmentProposal, advanceInvestments,
  decideCentralBankPolicy, requestCentralBankReview, advanceCentralBanks, getCentralBankOverview
} from '../src/statecraft-economy.js?v=3';
import {
  quoteProcurement, orderMilitaryProcurement, advanceMilitaryMonth, getMilitaryOverview
} from '../src/statecraft-military.js?v=2';
import {
  setMediaPolicy, getMediaOverview, advanceMediaMonth, fileMajorCase, attemptCourtInterference,
  resolveMajorCase, getJudiciaryOverview, launchSocietyProgram
} from '../src/statecraft-society.js?v=2';
import { generateInternalIncident, canAuthorizeExceptional, getEligibleResponders } from '../src/national-security.js?v=1';
import { windowDefinitions } from '../src/ui/windows/index.js?v=42';

const SPECS = {
  '840': ['United States', 'North America', 'USA'],
  '276': ['Germany', 'Europe', 'DEU'],
  '643': ['Russia', 'Europe', 'RUS'],
  '156': ['China', 'Asia', 'CHN'],
  '356': ['India', 'Asia', 'IND'],
  '250': ['France', 'Europe', 'FRA'],
  '826': ['United Kingdom', 'Europe', 'GBR'],
  '392': ['Japan', 'Asia', 'JPN']
};
const GDP = 800_000_000_000;

function makeWorld(playerId = '840') {
  const models = Object.entries(SPECS).map(([id, [name, region, iso3]]) => {
    const c = createCountryModel({ properties: { id, name } });
    c.identity.region = region;
    c.identity.iso3 = iso3;
    c.identity.capital = name;
    c.identity.incomeLevel = 'High income';
    Object.assign(c.economy, { gdp: GDP, gdpPerCapita: 30_000, growth: 2, growthBaseline: 2, inflation: 2.5, inflationBaseline: 2.5, unemployment: 5 });
    Object.assign(c.economy.fiscal, {
      taxRevenueSharePct: 22, expenditureSharePct: 22, publicDebtSharePct: 50, publicDebtYear: 2024, gdpYear: 2024,
      treasuryStock: GDP * 0.3, debtStock: GDP * 0.4, cumulativeBalance: 0, taxMultiplier: 1, spendingMultiplier: 1,
      monthlyRevenue: GDP * 0.22 / 12, monthlySpending: GDP * 0.22 / 12, monthlyBalance: 0
    });
    c.government.approval = 55;
    c.government.stability = 62;
    c.government.integrity = 55;
    c.government.regimeClassification = 'Democracy';
    c.government.leader = `${name} Leader`;
    c.population.total = 60_000_000;
    c.population.urbanization = 70;
    c.population.workforce = 30_000_000;
    c.population.growth = 0.5;
    c.development.infrastructure = 60;
    c.trade.merchandiseExports = 200_000_000_000;
    c.trade.merchandiseImports = 180_000_000_000;
    c.security.threatLevel = 10;
    c.security.conflictStatus = 'peace';
    return c;
  });
  const world = createWorldState(models);
  world.clock.date = '2025-01-01';
  world.mission = null;
  hydrateWorldStatecraft(world, { playerCountryId: playerId, activeCount: 8 });
  return world;
}

test('ministers decide routine delegated proposals and record their decisions', () => {
  const world = makeWorld('840');
  const usa = world.countries['840'];
  const created = createProposal(world, '840', {
    ministryId: 'health', title: 'Clinic staffing programme', costUsd: 50_000_000, ministerDecides: true,
    effects: { approval: 0.5 }, authorityRequired: 'minister'
  }, '2025-01');
  assert.equal(created.ok, true);
  assert.equal(created.proposal.status, 'delegated');
  const minister = usa.statecraft.ministries.find((m) => m.ministryId === 'health');
  assert.ok(minister.currentDecisions.some((d) => d.type === 'program' && d.title === 'Clinic staffing programme'));
  const overview = getCabinetOverview(world, '840');
  assert.equal(overview.pendingProposals.some((p) => p.id === created.proposal.id), false);
  assert.equal(appointMinister(world, '840', 'finance', 0, '2025-01').ok, true);
  assert.equal(dismissMinister(world, '840', 'finance', '2025-01').ok, true);
});

test('the president retains constitutionally defined authority while parliamentary systems block unilateral overrule', () => {
  const world = makeWorld('840');
  const usa = world.countries['840'];
  const usAuthority = getAuthority(world, usa);
  assert.equal(usAuthority.systemId, 'presidential');
  assert.equal(usAuthority.canOverrule, true);
  assert.equal(usAuthority.canAuthorizeSpecialUnits, true);
  const created = createProposal(world, '840', {
    ministryId: 'finance', title: 'Major infrastructure bond', costUsd: 2_000_000_000, effects: { growth: 0.2 }
  }, '2025-01');
  assert.notEqual(created.proposal.authorityRequired, 'parliament');
  const decision = decideProposal(world, created.proposal.id, 'accept', {}, '2025-01');
  assert.equal(decision.ok, true);
  assert.equal(decision.proposal.status, 'approved');

  const germany = world.countries['276'];
  const deAuthority = getAuthority(world, germany);
  assert.equal(deAuthority.systemId, 'parliamentary');
  assert.equal(deAuthority.canOverrule, false);
  const deMinister = germany.statecraft.ministries.find((m) => m.ministryId === 'health');
  createProposal(world, '276', { ministryId: 'health', title: 'Local clinics', costUsd: 10_000_000, ministerDecides: true }, '2025-01');
  const deDecision = deMinister.currentDecisions.find((d) => d.type === 'program');
  const blocked = overruleMinistryDecision(world, '276', 'health', deDecision.id, '2025-01');
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason, /does not grant unilateral overrule/i);
});

test('domestic police incidents are handled by the internal affairs minister and special units follow the legal authority model', () => {
  const world = makeWorld('840');
  const usa = world.countries['840'];
  const demo = generateInternalIncident(world, usa, '2025-01', { type: 'demonstration', severity: 2, area: 'capital' });
  assert.ok(demo);
  const handled = getOrdinarilyHandledByMinister(world, usa, '2025-01');
  assert.equal(handled.length, 1);
  assert.equal(handled[0].incident.id, demo.id);
  assert.equal(demo.handledByMinister, 'internal-affairs');
  const interior = usa.statecraft.ministries.find((m) => m.ministryId === 'internal-affairs');
  assert.ok(interior.currentDecisions.some((d) => d.type === 'security-response'));
  assert.equal(demo.exceptionalAuthorization, undefined);

  const terror = generateInternalIncident(world, usa, '2025-01', { type: 'terrorism-threat', severity: 5, area: 'capital' });
  const queue = getPendingPresidentialSecurityDecisions(world, '840');
  assert.ok(queue.some((entry) => entry.incident.id === terror.id));
  assert.equal(canAuthorizeExceptional(usa, terror), true);
  const ns = usa.nationalSecurity;
  const delta = ns.institutions.find((inst) => inst.name.includes('Delta Force'));
  assert.ok(delta);
  const exceptionalOption = terror.options.find((o) => o.id === 'exceptional-military');
  const eligible = getEligibleResponders(world, usa, terror, exceptionalOption);
  assert.ok(eligible.some((entry) => entry.institution.id === delta.id), 'Delta Force is legally eligible for an exceptional response to a severity-5 terrorism threat');
  const authorized = authorizeSpecialUnitResponse(world, '840', terror.id, 'exceptional-military', delta.id, '2025-01');
  assert.equal(authorized.ok, true, authorized.ok ? '' : authorized.reason);
  assert.ok(terror.exceptionalAuthorization);
  assert.equal(terror.exceptionalAuthorization.authorizedBy, 'President');
  assert.equal(terror.awaitingExecutiveAuthorization, false);

  const unrest = generateInternalIncident(world, usa, '2025-01', { type: 'civil-unrest', severity: 5, area: 'capital' });
  assert.equal(canAuthorizeExceptional(usa, unrest), false);
  const blocked = authorizeSpecialUnitResponse(world, '840', unrest.id, 'exceptional-military', delta.id, '2025-01');
  assert.equal(blocked.ok, false);
});

test('national budgets update correctly when cabinet shares and spending limits change', () => {
  const world = makeWorld('840');
  const before = getCabinetOverview(world, '840');
  const beforeDefense = before.ministries.find((m) => m.ministryId === 'defense');
  const result = setCabinetBudgetShare(world, '840', 'defense', 0.2, '2025-01');
  assert.equal(result.ok, true);
  const after = getCabinetOverview(world, '840');
  const totalShare = after.ministries.reduce((sum, m) => sum + m.budgetShare, 0);
  assert.ok(Math.abs(totalShare - 1) < 1e-6);
  const defense = after.ministries.find((m) => m.ministryId === 'defense');
  assert.ok(Math.abs(defense.budgetShare - 0.2) < 1e-6);
  assert.ok(defense.budgetMonthly > beforeDefense.budgetMonthly);
  assert.ok(Math.abs(after.nationalBudget.monthlySpending - before.nationalBudget.monthlySpending) < 1);
  const limit = setMinistrySpendingLimit(world, '840', 'defense', 60, '2025-01');
  assert.equal(limit.ok, true);
  const limited = getCabinetOverview(world, '840').ministries.find((m) => m.ministryId === 'defense');
  assert.ok(limited.spendingLimitPct === 60);
  assert.ok(limited.budgetMonthly <= defense.budgetMonthly * 0.61);
});

test('production output, consumption, exports and imports are calculated consistently', () => {
  const world = makeWorld('840');
  const production = getProductionOverview(world, '840');
  assert.equal(production.sectors.length, 17);
  for (const sector of production.sectors) {
    const expectedExport = Math.max(0, sector.output - sector.consumption);
    const expectedImport = Math.max(0, sector.consumption - sector.output);
    assert.ok(Math.abs(sector.exportAvailable - expectedExport) < 0.02, `${sector.id} exportAvailable`);
    assert.ok(Math.abs(sector.importNeed - expectedImport) < 0.02, `${sector.id} importNeed`);
    assert.ok(sector.output >= 0 && sector.consumption >= 0);
  }
  assert.ok(production.sectors.some((s) => s.exportAvailable > 0.5));
  assert.ok(production.sectors.some((s) => s.importNeed > 0.5));
  assert.ok(production.totalOutputValue > 0);
});

test('trade offers require player approval and accepted contracts update both economies', () => {
  const world = makeWorld('840');
  const usa = world.countries['840'];
  const france = world.countries['250'];
  const usProd = getProductionOverview(world, '840');
  const exportable = usProd.sectors.find((s) => s.exportAvailable > 1 && s.id !== 'electricity' && s.id !== 'military-equipment');
  assert.ok(exportable);
  const quantity = Math.min(exportable.exportAvailable * 0.4, 20);
  const sent = proposeTradeOffer(world, '840', {
    toCountryId: '250', productId: exportable.id, quantity, deliverySchedule: 'quarterly', paymentTerms: 'on-delivery', durationMonths: 12
  }, '2025-01');
  assert.equal(sent.ok, true, sent.ok ? '' : sent.reason);
  assert.equal(sent.offer.status, 'pending');
  // An offer addressed to the player is never auto-approved by the simulation.
  const aiOffer = proposeTradeOffer(world, '250', { toCountryId: '840', productId: 'agricultural-products', quantity: 1 }, '2025-01');
  assert.equal(aiOffer.ok, true, aiOffer.ok ? '' : aiOffer.reason);
  advanceTradeMonth(world, '2025-02', { playerCountryId: '840' });
  assert.equal(aiOffer.offer.status, 'pending');
  assert.equal(respondTradeOffer(world, aiOffer.offer.id, '250', 'accept', {}, '2025-02').ok, false);
  const accepted = respondTradeOffer(world, sent.offer.id, '250', 'accept', {}, '2025-01');
  assert.equal(accepted.ok, true, accepted.ok ? '' : accepted.reason);
  const contract = accepted.contract;
  assert.equal(contract.status, 'active');
  const usTreasuryBefore = usa.economy.fiscal.treasuryStock;
  const frTreasuryBefore = france.economy.fiscal.treasuryStock;
  const usSectorBefore = getProductionOverview(world, '840').sectors.find((s) => s.id === exportable.id).exportAvailable;
  advanceTradeMonth(world, '2025-02', { playerCountryId: '840' });
  advanceTradeMonth(world, '2025-03', { playerCountryId: '840' });
  advanceTradeMonth(world, '2025-04', { playerCountryId: '840' });
  assert.ok(contract.deliveriesCompleted >= 1);
  assert.ok(contract.lastDeliveryMonth === '2025-04');
  const usSectorAfter = getProductionOverview(world, '840').sectors.find((s) => s.id === exportable.id).exportAvailable;
  assert.ok(usSectorAfter < usSectorBefore);
  assert.ok(usa.economy.fiscal.treasuryStock > usTreasuryBefore);
  assert.ok(france.economy.fiscal.treasuryStock < frTreasuryBefore);
});

test('central banks resist direct instructions when independent, answer review requests, and affect monetary indicators', () => {
  const world = makeWorld('840');
  const usBank = getCentralBankOverview(world, '840');
  assert.ok(usBank.independence >= 60);
  assert.equal(usBank.canDirect, false);
  const blocked = decideCentralBankPolicy(world, '840', 'ease', null, '2025-01');
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason, /independent/i);
  const review = requestCentralBankReview(world, '840', 'Inflation is below target; review the stance.', '2025-01');
  assert.equal(review.ok, true);
  assert.equal(getCentralBankOverview(world, '840').reviewPending, true);
  const inflationBefore = world.countries['840'].economy.inflation;
  advanceCentralBanks(world, '2025-02', { playerCountryId: '840' });
  const afterReview = getCentralBankOverview(world, '840');
  assert.ok(afterReview.reviewPending === false || afterReview.history.some((h) => h.type === 'review-response' || h.source === 'review-response'));
  assert.ok(afterReview.finance, 'monetary finance indicators updated');
  assert.ok(typeof afterReview.finance.lendingRatePct === 'number');
  assert.notEqual(world.countries['840'].economy.inflation, inflationBefore);

  const china = world.countries['156'];
  const cnBank = getCentralBankOverview(world, '156');
  assert.equal(cnBank.canDirect, true);
  const inflationCnBefore = china.economy.inflation;
  const tightened = decideCentralBankPolicy(world, '156', 'set-rate', 8, '2025-01');
  assert.equal(tightened.ok, true);
  assert.equal(tightened.policyRate, 8);
  assert.ok(tightened.credibilityDelta <= 0);
  advanceCentralBanks(world, '2025-02', { playerCountryId: '840' });
  const cnAfter = getCentralBankOverview(world, '156');
  assert.ok(china.economy.inflation < inflationCnBefore);
  assert.ok(cnAfter.finance.monetaryInflationImpulsePct < 0);
});

test('investments create actual economic effects after approval', () => {
  const world = makeWorld('840');
  const usa = world.countries['840'];
  const proposed = createInvestmentProposal(world, '840', {
    sponsorCountryId: '840', sponsorKind: 'domestic-public', type: 'infrastructure', amountUsd: 5_000_000_000,
    durationMonths: 24, equitySharePct: 60, expectedReturnPct: 8, note: 'Test corridor'
  }, '2025-01');
  assert.equal(proposed.ok, true, proposed.ok ? '' : proposed.reason);
  assert.equal(proposed.proposal.status, 'pending');
  const approved = respondInvestmentProposal(world, proposed.proposal.id, '840', 'accept', {}, '2025-01');
  assert.equal(approved.ok, true, approved.ok ? '' : approved.reason);
  const project = approved.project;
  assert.equal(project.status, 'active');
  const growthBefore = usa.economy.growth;
  const treasuryBefore = usa.economy.fiscal.treasuryStock;
  advanceInvestments(world, '2025-02', { playerCountryId: '840' });
  assert.equal(project.monthsElapsed, 1);
  assert.ok(usa.economy.growth > growthBefore, 'investment disbursement lifts growth');
  assert.ok(project.monthlyDisbursement > 0);
  assert.ok(project.disbursedUsd === undefined || project.disbursedUsd >= 0);
  if (project.sponsorKind === 'domestic-public') assert.ok(usa.economy.fiscal.treasuryStock < treasuryBefore);
});

test('military procurement requires approval, charges the treasury, and delivers equipment into inventory', () => {
  const world = makeWorld('840');
  const usa = world.countries['840'];
  const before = getMilitaryOverview(world, '840');
  const category = before.procurementCatalog.find((c) => c.id === 'armour') || before.procurementCatalog[0];
  const supplierIso3 = before.suppliers.find((s) => s.domestic)?.iso3 || 'USA';
  const quote = quoteProcurement(world, '840', { categoryId: category.id, quantity: 2, supplierIso3 });
  assert.equal(quote.ok, true, quote.ok ? '' : quote.reason);
  const ordered = orderMilitaryProcurement(world, '840', { categoryId: category.id, quantity: 2, supplierIso3, name: 'Test brigade' }, '2025-01');
  assert.equal(ordered.ok, true, ordered.ok ? '' : ordered.reason);
  assert.equal(ordered.proposal.status, 'pending');
  const pending = getCabinetOverview(world, '840').pendingProposals;
  assert.ok(pending.some((p) => p.id === ordered.proposal.id));
  const treasuryBefore = usa.economy.fiscal.treasuryStock;
  const approved = decideProposal(world, ordered.proposal.id, 'accept', {}, '2025-01');
  assert.equal(approved.ok, true, approved.ok ? '' : approved.reason);
  const afterOrder = getMilitaryOverview(world, '840');
  const order = afterOrder.procurement.find((o) => o.name === 'Test brigade');
  assert.ok(order);
  assert.equal(order.status, 'active');
  assert.equal(order.quantity, 2);
  assert.ok(order.paidUsd >= order.monthlyPaymentUsd);
  assert.ok(usa.economy.fiscal.treasuryStock < treasuryBefore);
  const qtyBefore = afterOrder.inventory.filter((i) => i.categoryId === category.id).reduce((sum, i) => sum + (i.quantity || 0), 0);
  order.deliveryMonthsRemaining = 1;
  const treasuryAfterFirst = usa.economy.fiscal.treasuryStock;
  advanceMilitaryMonth(world, '2025-02', { playerCountryId: '840' });
  const afterDelivery = getMilitaryOverview(world, '840');
  const qtyAfter = afterDelivery.inventory.filter((i) => i.categoryId === category.id).reduce((sum, i) => sum + (i.quantity || 0), 0);
  assert.equal(qtyAfter, qtyBefore + 2);
  assert.ok(['delivered', 'completed'].includes(order.status));
  assert.ok(usa.economy.fiscal.treasuryStock < treasuryAfterFirst);
  const delivered = afterDelivery.inventory.find((i) => i.source === 'procurement' || i.id.includes(order.id) || (i.confidence === 'delivered-programme' && i.categoryId === category.id));
  if (delivered) assert.equal(delivered.confidence, 'delivered-programme');
});

test('international organization membership and assessed contributions are recorded', () => {
  const world = makeWorld('840');
  const overview = getOrganizationOverview(world, '840');
  const un = overview.organizations.find((o) => o.id === 'org-un');
  assert.equal(un.myStatus, 'member');
  assert.ok(un.memberIds.includes('840'));
  assert.ok(un.myFeeMonthlyUsd > 0);
  assert.equal(un.members.find((m) => m.id === '840').status, 'member');
  const org = world.diplomacy.organizations.find((o) => o.id === 'org-un');
  const result = advanceOrganizationsMonth(world, '2025-02', { playerCountryId: '840', activeIds: ['840'] });
  assert.ok(result.feesCollected > 0);
  assert.ok(org.ledger.some((entry) => entry.countryId === '840' && entry.month === '2025-02'));
  // Ineligible regional organizations are not offered to the player as viable applications.
  const ger = getOrganizationOverview(world, '276');
  assert.equal(ger.organizations.find((o) => o.id === 'org-au').canApply, false);
  const brics = getOrganizationOverview(world, '840').organizations.find((o) => o.id === 'org-brics');
  assert.equal(brics.canApply, true);
  const applied = applyToOrganization(world, '840', 'org-brics', '2025-02');
  assert.equal(applied.ok, true, applied.ok ? '' : applied.reason);
  assert.ok(getOrganizationOverview(world, '840').organizations.find((o) => o.id === 'org-brics').pendingApplication);
});

test('custom organizations support founding, invitations, applications and membership votes', () => {
  const world = makeWorld('840');
  const founded = foundOrganization(world, '840', {
    name: 'Atlantic Technology Compact', abbreviation: 'ATC', type: 'economic', headquarters: 'Washington',
    objectives: 'Standards, research and trade coordination', structure: 'Council of ministers',
    membershipRequirements: 'Open to democratic market economies', decisionRule: 'majority', votingThreshold: 0.5, feePctGdp: 0.002
  }, '2025-01');
  assert.equal(founded.ok, true, founded.ok ? '' : founded.reason);
  const org = founded.org;
  assert.equal(org.custom, true);
  assert.ok(org.memberIds.includes('840'));
  assert.ok(org.memberStates['840']);

  const invite = inviteToOrganization(world, org.id, '840', '276', '2025-01', { playerCountryId: '276' });
  assert.equal(invite.ok, true, invite.ok ? '' : invite.reason);
  assert.equal(invite.pending, true);
  assert.equal(invite.invitation.status, 'pending');
  assert.ok(getOrganizationOverview(world, '276').offerings.some((o) => o.kind === 'invitation' && o.orgId === org.id));

  const accepted = respondOrganizationInvitation(world, invite.invitation.id, '276', true, '2025-01');
  assert.equal(accepted.ok, true, accepted.ok ? '' : accepted.reason);
  assert.ok(accepted.application);
  assert.ok(accepted.vote);
  const vote = castOrganizationVote(world, org.id, accepted.vote.id, '840', 'yes', '2025-01');
  assert.equal(vote.ok, true, vote.ok ? '' : vote.reason);
  assert.equal(vote.resolved, true);
  assert.equal(vote.vote.status, 'passed');
  assert.ok(org.memberIds.includes('276'));
  const de = getOrganizationOverview(world, '276').organizations.find((o) => o.id === org.id);
  assert.equal(de.myStatus, 'member');
  assert.equal(de.myVotingRights, true);
  assert.ok(de.myFeeAnnualUsd > 0);
});

test('AI countries use the same statecraft simulation systems', () => {
  const world = makeWorld('840');
  const result = advanceWorldStatecraftMonth(world, '2025-02', { playerCountryId: '840' });
  assert.ok(result.aiGovernment.countries >= 1);
  assert.ok(result.aiGovernment.actions.length > 0);
  assert.ok(result.aiGovernment.actions.some((action) => action.countryId !== '840'));
  const aiIds = Object.keys(SPECS).filter((id) => id !== '840');
  assert.ok(aiIds.every((id) => world.countries[id].statecraft), 'AI countries have statecraft state');
  const aiProposals = world.expansion.governance.proposals.filter((p) => p.countryId !== '840');
  assert.ok(aiProposals.length > 0, 'AI governments create proposals through the shared proposal system');
  assert.ok(aiProposals.some((p) => p.status === 'approved' || p.status === 'delegated'));
  assert.ok(world.countries['156'].statecraft.military, 'AI military state exists');
  assert.ok(Object.keys(world.expansion.markets || {}).length > 0 || world.expansion.trade.offers.length > 0);
});

test('expression protections and judicial independence operate as independent institutions', () => {
  const world = makeWorld('840');
  const beforeFreedom = getMediaOverview(world, '840').media.mediaFreedom;
  const policy = setMediaPolicy(world, '840', 'protected', '2025-01');
  assert.equal(policy.ok, true, policy.ok ? '' : policy.reason);
  const applied = decideProposal(world, policy.proposal.id, 'accept', {}, '2025-01');
  assert.equal(applied.ok, true, applied.ok ? '' : applied.reason);
  const afterAccept = getMediaOverview(world, '840');
  assert.equal(afterAccept.currentPolicy.id, 'protected');
  assert.ok(afterAccept.media.mediaFreedom > beforeFreedom);
  assert.match(afterAccept.media.criticismNote, /criticism/i);
  advanceMediaMonth(world, world.countries['840'], '2025-02');
  const afterMedia = getMediaOverview(world, '840');
  assert.equal(afterMedia.currentPolicy.id, 'protected');
  assert.ok(afterMedia.media.mediaFreedom >= afterAccept.media.mediaFreedom);
  advanceWorldStatecraftMonth(world, '2025-03', { playerCountryId: '840' });
  for (const id of Object.keys(SPECS).filter((x) => x !== '840')) {
    const pol = getMediaOverview(world, id).currentPolicy.id;
    assert.ok(['plural', 'protected'].includes(pol), `AI country ${id} never restricts media (policy: ${pol})`);
  }

  const filed = fileMajorCase(world, '840', { title: 'Constitutional review of emergency powers', type: 'constitutional', description: 'Review of executive limits.', publicInterest: 85 }, '2025-01');
  assert.equal(filed.ok, true);
  const caseId = filed.case.id;
  const approvalBefore = world.countries['840'].government.approval;
  const interference = attemptCourtInterference(world, '840', caseId, '2025-01');
  assert.equal(interference.ok, true);
  assert.equal(interference.backfired, true);
  assert.ok(world.countries['840'].government.approval < approvalBefore);
  assert.equal(interference.case.verdict, null, 'executive pressure never dictates the verdict');
  const ruling = resolveMajorCase(world, '840', caseId, '2025-02');
  assert.equal(ruling.ok, true);
  assert.equal(ruling.independent, true);
  assert.ok(['upheld', 'partially-upheld', 'dismissed'].includes(ruling.verdict));
  assert.match(ruling.case.decidedBy, /Independent court/i);
  assert.ok(getJudiciaryOverview(world, '840').decidedCases.length >= 1);
});

test('save and load compatibility preserves statecraft state, including compact saves and older formats', () => {
  const world = makeWorld('840');
  advanceWorldStatecraftMonth(world, '2025-02', { playerCountryId: '840' });
  const compact = makeCompactSaveEnvelope(world);
  const parsed = parseSave(JSON.stringify(compact), Object.keys(SPECS));
  assert.equal(parsed.valid, true);
  assert.equal(parsed.envelope.formatVersion, 12);
  const restored = parsed.envelope.world;
  hydrateWorldStatecraft(restored, { playerCountryId: '840' });
  assert.equal(getOrganizationOverview(restored, '840').organizations.length, getOrganizationOverview(world, '840').organizations.length);
  assert.equal(getMilitaryOverview(restored, '840').inventory.length, getMilitaryOverview(world, '840').inventory.length);
  assert.equal(getCabinetOverview(restored, '840').ministries.length, 17);
  assert.ok(restored.countries['840'].statecraft.healthcare);
  assert.ok(getProductionOverview(restored, '840').sectors.length === 17);
  const legacy = makeSaveEnvelope(world);
  legacy.formatVersion = 10;
  const migrated = parseSave(JSON.stringify(legacy), Object.keys(SPECS));
  assert.equal(migrated.valid, true);
  assert.equal(migrated.envelope.formatVersion, 12);
});

test('all existing and expanded windows remain registered without duplicates', () => {
  const ids = windowDefinitions.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
  const original = ['overview', 'government', 'economy', 'diplomacy', 'military', 'security', 'population', 'infrastructure', 'technology', 'news', 'crisis', 'crisisDetail', 'projects', 'history'];
  const added = ['cabinet', 'production', 'trade', 'investment', 'centralBank', 'energy', 'organizations', 'militaryInventory', 'militaryProcurement', 'healthcare', 'education', 'migration', 'environment', 'science', 'tourism', 'media', 'judiciary', 'culture', 'regions', 'parties', 'partyProfile', 'opposition', 'parliament'];
  for (const id of [...original, ...added]) assert.ok(ids.includes(id), `window ${id} registered`);
  assert.equal(ids.length, original.length + added.length);
  for (const def of windowDefinitions) assert.equal(typeof def.render, 'function', `${def.id} renderable`);
});

test('monthly statecraft advancement is deterministic for identical starting worlds', () => {
  const digest = (world) => JSON.stringify({
    proposals: world.expansion.governance.proposals.map((p) => [p.id, p.countryId, p.status]),
    orgs: world.diplomacy.organizations.map((o) => [o.id, o.cohesion, o.votes.length, o.meetings.length]),
    inventory: world.countries['840'].statecraft.military.inventory.map((i) => [i.id, i.quantity, i.readiness]),
    offers: world.expansion.trade.offers.map((o) => [o.id, o.fromCountryId, o.toCountryId, o.status]),
    investments: world.expansion.investment.proposals.map((p) => [p.id, p.targetCountryId, p.status])
  });
  const w1 = makeWorld('840');
  const w2 = makeWorld('840');
  for (const month of ['2025-02', '2025-03']) {
    w1.clock.date = `${month}-01`;
    w2.clock.date = `${month}-01`;
    advanceWorldStatecraftMonth(w1, month, { playerCountryId: '840' });
    advanceWorldStatecraftMonth(w2, month, { playerCountryId: '840' });
  }
  assert.equal(digest(w1), digest(w2));
});
