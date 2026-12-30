import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountryModel } from '../src/country.js';
import { createWorldState, makeSaveEnvelope, validateSaveEnvelope, parseSave, restoreWorldState } from '../src/world-state.js';
import { updateMinistryShare } from '../src/economy.js';
import { applyDecisionConsequences } from '../src/decision-center.js';
import { advanceWorldAIMonth } from '../src/world-ai.js';
import { CURATED_COUNTRY_COUNT, getPublicUnitCatalog, buildCountrySecurityStructure } from '../src/security-data.js';
import {
  INCIDENT_RULES,
  NATIONAL_OPERATIONS,
  createCustomUnit,
  calculateCustomUnitInitialCost,
  computeFinancials,
  monthlyCostOfInstitution,
  annualCostOfInstitution,
  calculateCustomUnitInitialCost as initialCostOf,
  getEligibleResponders,
  getAvailableOptions,
  generateInternalIncident,
  respondToIncident,
  rejectIneligibleResponder,
  startNationalOperation,
  advanceWorldInternalSecurityMonth,
  planNationalSecurityAI,
  ensureNationalSecurity,
  canAuthorizeExceptional
} from '../src/national-security.js';

function addFiscal(country, { gdp = 100_000_000_000, tax = 20, expenditure = 25, defense = 0.12 } = {}) {
  Object.assign(country.economy, { gdp, growth: 2, growthBaseline: 2, inflation: 2, unemployment: 5 });
  Object.assign(country.economy.fiscal, {
    taxRevenueSharePct: tax,
    expenditureSharePct: expenditure,
    publicDebtSharePct: 45,
    publicDebtYear: 2024,
    gdpYear: 2024,
    treasuryStock: gdp * 0.05,
    debtStock: gdp * 0.4,
    cumulativeBalance: 0,
    taxMultiplier: 1,
    spendingMultiplier: 1
  });
  updateMinistryShare(country, 'defense', defense);
  country.government.approval = 55;
  country.government.stability = 60;
  country.government.integrity = 50;
  country.development.infrastructure = 55;
}

function makeWorld(playerId = '840') {
  const world = createWorldState([
    createCountryModel({ properties: { id: '840', name: 'United States' } }),
    createCountryModel({ properties: { id: '276', name: 'Germany' } }),
    createCountryModel({ properties: { id: '643', name: 'Russia' } }),
    createCountryModel({ properties: { id: '999', name: 'Testland' } })
  ]);
  if (playerId) world.mission = { playerCountryId: playerId };
  return world;
}

function validCustomInput(overrides = {}) {
  return {
    name: 'Capital Public Order Unit',
    designation: 'CPOU-1',
    categoryId: 'special-police-unit',
    parentId: 'independent',
    mission: 'Lawful public-order policing and emergency support in the capital under civilian oversight.',
    jurisdiction: 'capital',
    responsibilities: ['public-order', 'tactical-response'],
    limitations: ['no-political-policing', 'proportional-force-only', 'civilian-oversight', 'judicial-warrant-required', 'parliamentary-reporting'],
    personnelSize: 800,
    annualBudget: 120_000_000,
    infrastructureLevel: 3,
    trainingLevel: 3,
    recruitmentLevel: 3,
    equipmentLevel: 3,
    oversightAuthority: 'Parliamentary interior committee',
    activationConditions: 'Lawful public-order tasking under statutory authority.',
    ...overrides
  };
}

test('country security structures are country-specific and distinguish public baselines from modeled templates', () => {
  assert.equal(CURATED_COUNTRY_COUNT, 51);

  const world = makeWorld();
  const usa = world.countries['840'];
  const germany = world.countries['276'];
  const russia = world.countries['643'];
  const testland = world.countries['999'];

  const us = ensureNationalSecurity(world, usa);
  const de = ensureNationalSecurity(world, germany);
  const ru = ensureNationalSecurity(world, russia);
  const tl = ensureNationalSecurity(world, testland);

  assert.equal(us.structureSource, 'public-baseline');
  assert.equal(de.structureSource, 'public-baseline');
  assert.equal(tl.structureSource, 'modeled-template');
  assert.equal(us.legalFrameworkCode, 'democratic');
  assert.equal(de.legalFrameworkCode, 'democratic');
  assert.equal(ru.legalFrameworkCode, 'authoritarian');
  assert.ok(['democratic', 'hybrid', 'authoritarian'].includes(tl.legalFrameworkCode));
  assert.notEqual(tl.legalFrameworkCode, us.legalFrameworkCode);

  const usNames = us.institutions.map((item) => item.name);
  const deNames = de.institutions.map((item) => item.name);
  assert.ok(usNames.some((name) => name.includes('Federal Bureau of Investigation (FBI)')));
  assert.ok(usNames.some((name) => name.includes('Navy SEALs')));
  assert.ok(usNames.some((name) => name.includes('Delta Force')));
  assert.ok(usNames.some((name) => name.includes('Metropolitan Police Department')));
  assert.ok(usNames.some((name) => name.includes('Federal Emergency Management Agency')));
  assert.ok(deNames.some((name) => name.includes('GSG 9')));
  assert.ok(deNames.some((name) => name.includes('Bundespolizei')));
  assert.notDeepEqual(usNames, deNames);

  assert.ok(tl.institutions.length >= 8);
  assert.ok(tl.institutions.every((item) => item.name.startsWith('Testland')));
  const tlTypes = new Set(tl.institutions.map((item) => item.type));
  for (const required of ['national-police', 'criminal-investigation', 'border-security', 'intelligence', 'emergency-response', 'military-sof']) {
    assert.ok(tlTypes.has(required), `fallback structure includes ${required}`);
  }

  const fbi = us.institutions.find((item) => item.name.includes('Federal Bureau of Investigation (FBI)'));
  assert.equal(fbi.establishedYear, 1908);
  assert.equal(fbi.sourceType, 'public-baseline');
  assert.ok(fbi.responsibilities.length > 0);
  assert.ok(fbi.mission.length > 10);
  assert.ok(fbi.structureSummary.length > 5);
  assert.ok(fbi.readiness >= 0 && fbi.readiness <= 100);
  assert.equal(fbi.annualCostEstimate, null);
  assert.match(fbi.annualCostNote, /not publicly disclosed|modeled/i);
  assert.ok(fbi.costGdpShare > 0);
  assert.equal(fbi.custom, false);

  const modeled = tl.institutions[0];
  assert.equal(modeled.sourceType, 'modeled-template');
  assert.match(modeled.source, /Modeled|modeled/);

  const catalog = getPublicUnitCatalog('840');
  assert.ok(catalog.some((item) => item.name.includes('FBI')));
  assert.ok(catalog.some((item) => item.name.includes('SWAT')));
  assert.equal(buildCountrySecurityStructure('840').sourceType, 'public-baseline');
  assert.equal(buildCountrySecurityStructure('999').sourceType, 'modeled-template');
  assert.deepEqual(INCIDENT_RULES.demonstration.eligibleTypes.sort(), ['gendarmerie', 'national-police']);
});

test('creating a custom institution updates the national budget, commitments, oversight effects, and reports', () => {
  const world = makeWorld('840');
  const usa = world.countries['840'];
  addFiscal(usa, { gdp: 25_000_000_000_000 });
  const ns = ensureNationalSecurity(world, usa);
  const input = validCustomInput();
  const expectedInitial = calculateCustomUnitInitialCost(input.annualBudget, input);
  const before = {
    treasury: usa.economy.fiscal.treasuryStock,
    balance: usa.economy.fiscal.cumulativeBalance,
    metrics: { ...ns.metrics },
    approval: usa.government.approval,
    reports: world.internalSecurity.reports.length
  };

  const result = createCustomUnit(world, usa, input, '2025-02');
  assert.equal(result.ok, true, result.ok ? '' : result.reason);
  assert.ok(result.initialCost > 0);
  assert.equal(result.initialCost, expectedInitial.total);
  assert.equal(result.monthlyOperatingCost, input.annualBudget / 12);
  assert.equal(result.annualOperatingCost, input.annualBudget);
  assert.equal(result.costPressure, false);
  assert.equal(usa.economy.fiscal.cumulativeBalance, before.balance - result.initialCost);
  assert.equal(usa.economy.fiscal.treasuryStock, before.treasury - result.initialCost);
  assert.equal(result.charge.charged, result.initialCost);
  assert.equal(ns.finance.totalSpent, result.initialCost);
  assert.equal(ns.finance.customMonthlyCommitment, input.annualBudget / 12);
  assert.equal(result.financials.customMonthly, input.annualBudget / 12);
  assert.equal(result.financials.annualCustomCommitment, input.annualBudget);
  assert.ok(result.financials.totalPlanned > result.financials.customMonthly);
  assert.ok(result.financials.categories.personnel > 0);
  assert.ok(Object.values(result.financials.categories).every((value) => value >= 0));

  const inst = ns.institutions.find((item) => item.id === result.institution.id);
  assert.ok(inst);
  assert.equal(inst.custom, true);
  assert.equal(inst.status, 'active');
  assert.equal(inst.createdBy, 'player');
  assert.equal(inst.annualBudget, input.annualBudget);
  assert.equal(inst.monthlyOperatingCost, input.annualBudget / 12);
  assert.equal(inst.annualOperatingCost, input.annualBudget);
  assert.deepEqual(inst.responsibilities, input.responsibilities);
  assert.deepEqual(inst.limitations, input.limitations);
  assert.equal(inst.jurisdiction, 'capital');
  assert.ok(inst.oversightAuthority.includes('Parliamentary'));
  assert.ok(inst.activationConditions.length > 5);
  assert.ok(inst.readiness > 30 && inst.readiness <= 90);

  assert.ok(ns.metrics.publicSafety > before.metrics.publicSafety);
  assert.ok(ns.metrics.publicTrustPolice > before.metrics.publicTrustPolice);
  assert.ok(ns.metrics.institutionalLegitimacy > before.metrics.institutionalLegitimacy);
  assert.ok(ns.metrics.civilLiberties > before.metrics.civilLiberties);
  assert.ok(usa.government.approval > before.approval);
  assert.equal(world.internalSecurity.reports.length, before.reports + 1);
  const report = world.internalSecurity.reports[world.internalSecurity.reports.length - 1];
  assert.equal(report.kind, 'institution-created');
  assert.equal(report.institutionId, inst.id);
  assert.equal(report.initialCost, result.initialCost);
  assert.equal(report.monthlyOperatingCost, input.annualBudget / 12);
  assert.equal(report.accurate, true);

  const duplicate = createCustomUnit(world, usa, input, '2025-02');
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.reason, /already exists/i);

  const badResponsibility = createCustomUnit(world, usa, validCustomInput({ name: 'Unlawful Border Squad', responsibilities: ['border-control'] }), '2025-02');
  assert.equal(badResponsibility.ok, false);
  assert.match(badResponsibility.reason, /lawful/i);

  const badLimitations = createCustomUnit(world, usa, validCustomInput({ name: 'Unchecked Unit', limitations: [] }), '2025-02');
  assert.equal(badLimitations.ok, false);
  assert.match(badLimitations.reason, /limitation/i);

  const badMilitary = createCustomUnit(world, usa, validCustomInput({
    name: 'Domestic Commando Force',
    categoryId: 'military-sof-unit',
    responsibilities: ['special-operations'],
    limitations: ['civilian-oversight']
  }), '2025-02');
  assert.equal(badMilitary.ok, false);
  assert.match(badMilitary.reason, /exceptional-authorization-only/i);

  const tooExpensive = createCustomUnit(world, usa, validCustomInput({ name: 'Overbudget Agency', annualBudget: usa.economy.gdp * 0.06 }), '2025-02');
  assert.equal(tooExpensive.ok, false);
  assert.match(tooExpensive.reason, /5% of national GDP/i);

  const badParent = createCustomUnit(world, usa, validCustomInput({ name: 'Orphan Unit', parentId: 'missing-parent' }), '2025-02');
  assert.equal(badParent.ok, false);
  assert.match(badParent.reason, /parent/i);

  const badSize = createCustomUnit(world, usa, validCustomInput({ name: 'Tiny Unit', personnelSize: 5 }), '2025-02');
  assert.equal(badSize.ok, false);
  assert.match(badSize.reason, /personnel/i);
});

test('cost pressure is detected for large custom commitments and affects political approval', () => {
  const world = makeWorld('840');
  const germany = world.countries['276'];
  addFiscal(germany, { gdp: 4_000_000_000_000 });
  const beforeApproval = germany.government.approval;
  const result = createCustomUnit(world, germany, validCustomInput({
    name: 'Federal Strategic Reserve Command',
    designation: 'FSRC-1',
    annualBudget: 30_000_000_000,
    personnelSize: 4000
  }), '2025-02');
  assert.equal(result.ok, true, result.ok ? '' : result.reason);
  assert.equal(result.costPressure, true);
  assert.ok(result.effects.approval < 0);
  assert.ok(germany.government.approval < beforeApproval);
});

test('monthly operating expenses are charged once per month and catalog costs follow modeled GDP shares', () => {
  const world = makeWorld('840');
  const usa = world.countries['840'];
  addFiscal(usa, { gdp: 25_000_000_000_000 });
  const ns = ensureNationalSecurity(world, usa);
  const created = createCustomUnit(world, usa, validCustomInput({
    name: 'Treasury Cost Verification Unit',
    designation: 'TCVU-1',
    annualBudget: 120_000_000
  }), '2025-02');
  assert.equal(created.ok, true);
  const custom = created.institution;
  const catalogInst = ns.institutions.find((item) => !item.custom && item.costGdpShare > 0);
  assert.ok(catalogInst);
  assert.equal(monthlyCostOfInstitution(usa, custom), 10_000_000);
  assert.equal(annualCostOfInstitution(usa, custom), 120_000_000);
  assert.ok(Math.abs(monthlyCostOfInstitution(usa, catalogInst) - usa.economy.gdp * catalogInst.costGdpShare / 12) < 1e-6);

  const beforeTreasury = usa.economy.fiscal.treasuryStock;
  const beforeBalance = usa.economy.fiscal.cumulativeBalance;
  const result = advanceWorldInternalSecurityMonth(world, '2025-03');
  assert.equal(result.skipped, false);
  assert.equal(usa.economy.fiscal.cumulativeBalance, beforeBalance - 10_000_000);
  assert.equal(usa.economy.fiscal.treasuryStock, beforeTreasury - 10_000_000);
  assert.equal(custom.lastFundedMonth, '2025-03');
  assert.ok(['adequate', 'surplus'].includes(custom.fundingStatus));
  const monthEntry = ns.finance.months.find((entry) => entry.month === '2025-03');
  assert.ok(monthEntry);
  assert.equal(monthEntry.customCharged, 10_000_000);
  assert.equal(monthEntry.charged, 10_000_000);
  assert.ok(monthEntry.envelope > 0);
  assert.ok(monthEntry.categories.personnel > 0);
  assert.ok(ns.finance.totalSpent >= created.initialCost + 10_000_000);

  const afterBalance = usa.economy.fiscal.cumulativeBalance;
  const skipped = advanceWorldInternalSecurityMonth(world, '2025-03');
  assert.equal(skipped.skipped, true);
  assert.equal(usa.economy.fiscal.cumulativeBalance, afterBalance);
});

test('funding shortages reduce readiness and trust, and restored funding allows recovery', () => {
  const world = makeWorld('840');
  const germany = world.countries['276'];
  addFiscal(germany, { gdp: 4_000_000_000_000 });
  const ns = ensureNationalSecurity(world, germany);
  const created = createCustomUnit(world, germany, validCustomInput({
    name: 'National Surge Capability',
    designation: 'NSC-1',
    annualBudget: 100_000_000_000,
    personnelSize: 12000
  }), '2025-02');
  assert.equal(created.ok, true, created.ok ? '' : created.reason);
  const custom = created.institution;
  const baseReadiness = custom.baseReadiness;
  const beforeTrust = ns.metrics.publicTrustPolice;

  advanceWorldInternalSecurityMonth(world, '2025-03');
  const financials = computeFinancials(world, germany);
  assert.ok(financials.fundingRatio < 0.85);
  assert.ok(['shortage', 'critical-shortage'].includes(custom.fundingStatus));
  assert.ok(custom.readiness < baseReadiness);
  assert.ok(custom.efficiency < 80);
  assert.ok(ns.finance.totalShortfallMonths >= 1);
  assert.ok(ns.metrics.publicTrustPolice < beforeTrust);
  const shortageEntry = ns.finance.months.find((entry) => entry.month === '2025-03');
  assert.ok(shortageEntry.shortage > 0);
  assert.ok(shortageEntry.fundingRatio < 0.85);

  germany.economy.fiscal.expenditureSharePct = 90;
  updateMinistryShare(germany, 'defense', 0.5);
  const shortageReadiness = custom.readiness;
  advanceWorldInternalSecurityMonth(world, '2025-04');
  const recovered = computeFinancials(world, germany);
  assert.ok(recovered.fundingRatio > 1.1);
  assert.ok(['adequate', 'surplus'].includes(custom.fundingStatus));
  assert.ok(custom.readiness > shortageReadiness);
  assert.equal(ns.finance.totalShortfallMonths, 1);
});

test('player incidents generate linked government decisions and resolve through the decision centre', () => {
  const world = makeWorld('840');
  const usa = world.countries['840'];
  addFiscal(usa, { gdp: 25_000_000_000_000 });
  const ns = ensureNationalSecurity(world, usa);
  const incident = generateInternalIncident(world, usa, '2025-02', { type: 'demonstration', severity: 2, area: 'capital' });
  assert.ok(incident);
  assert.equal(incident.status, 'pending');
  assert.equal(incident.severity, 2);
  assert.equal(incident.area, 'capital');
  assert.equal(incident.countryId, '840');
  assert.equal(incident.deadlineMonth, '2025-03');
  assert.ok(incident.options.length >= 3);
  assert.ok(incident.options.every((option) => option.effects?.success && option.effects?.failure));
  assert.ok(incident.responsibleInstitutionIds.length > 0);
  assert.ok(world.internalSecurity.incidents.some((item) => item.id === incident.id));

  const decision = world.decisions.find((item) => item.id === `decision-${incident.id}`);
  assert.ok(decision);
  assert.equal(decision.category, 'security');
  assert.equal(decision.status, 'pending');
  assert.equal(decision.incidentId, incident.id);
  assert.equal(decision.deadlineDate, '2025-04-01');
  assert.equal(incident.decisionId, decision.id);
  assert.ok(decision.options.length > 0);
  const available = getAvailableOptions(world, usa, incident);
  for (const option of decision.options) {
    const source = available.find((item) => item.id === option.id);
    assert.ok(source && source.available, `decision option ${option.id} is legally available`);
    assert.ok(source.eligibleCount > 0, `decision option ${option.id} has an eligible responder`);
  }

  const beforeMetrics = { ...ns.metrics };
  const beforeReports = world.internalSecurity.reports.length;
  const choice = decision.options.find((item) => item.id === 'dialogue-mediation') || decision.options[0];
  const outcome = applyDecisionConsequences(usa, decision, choice.id, world);
  assert.equal(outcome.success, true, outcome.success ? '' : outcome.reason);
  assert.ok(outcome.incidentResult);
  assert.equal(incident.status === 'resolved' || incident.status === 'failed', true);
  assert.equal(decision.status, 'resolved');
  assert.equal(decision.chosenOption, choice.id);
  assert.ok(decision.outcome.responderName);
  assert.ok(incident.responderId);
  assert.ok(incident.responderName);
  assert.ok(incident.outcome);
  assert.ok(incident.chance >= 12 && incident.chance <= 95);
  assert.equal(world.internalSecurity.reports.length > beforeReports, true);
  const responseReport = world.internalSecurity.reports.find((item) => item.kind === 'incident-response' && item.incidentId === incident.id);
  assert.ok(responseReport);
  assert.equal(responseReport.institutionId, incident.responderId);
  const anyMetricChanged = Object.keys(beforeMetrics).some((key) => ns.metrics[key] !== beforeMetrics[key]);
  assert.ok(anyMetricChanged);
  assert.ok(world.timeline.some((entry) => entry.type === 'decision' && entry.countryId === '840'));
});

test('unanswered incidents escalate at their deadline, expire linked decisions, and apply consequences', () => {
  const world = makeWorld('840');
  const usa = world.countries['840'];
  addFiscal(usa, { gdp: 25_000_000_000_000 });
  const ns = ensureNationalSecurity(world, usa);
  const incident = generateInternalIncident(world, usa, '2025-02', { type: 'demonstration', severity: 4, area: 'capital' });
  assert.equal(incident.deadlineMonth, '2025-02');
  const decision = world.decisions.find((item) => item.id === `decision-${incident.id}`);
  assert.equal(decision.deadlineDate, '2025-03-01');
  const beforeApproval = usa.government.approval;
  const beforeStability = usa.government.stability;
  const beforeReports = world.internalSecurity.reports.length;

  advanceWorldInternalSecurityMonth(world, '2025-03');
  assert.equal(incident.status, 'escalated');
  assert.equal(incident.resolvedMonth, '2025-03');
  assert.equal(decision.status, 'expired');
  assert.ok(world.internalSecurity.reports.some((item) => item.kind === 'incident-escalated' && item.incidentId === incident.id));
  assert.ok(world.internalSecurity.reports.length > beforeReports);
  assert.ok(usa.government.approval < beforeApproval);
  assert.ok(usa.government.stability < beforeStability);
});

test('only legally eligible institutions can respond; military forces require declared exceptional authorization', () => {
  const world = makeWorld('840');
  const usa = world.countries['840'];
  addFiscal(usa, { gdp: 25_000_000_000_000 });
  const ns = ensureNationalSecurity(world, usa);
  const find = (text) => ns.institutions.find((item) => item.name.includes(text));
  const mpd = find('Metropolitan Police Department');
  const swat = find('SWAT');
  const fbi = find('Federal Bureau of Investigation');
  const delta = find('Delta Force');
  const fema = find('Federal Emergency Management Agency');
  const borderPatrol = find('U.S. Border Patrol');
  assert.ok(mpd && swat && fbi && delta && fema && borderPatrol);

  const demo = generateInternalIncident(world, usa, '2025-02', { type: 'demonstration', severity: 3, area: 'capital' });
  for (const option of demo.options) {
    const eligible = getEligibleResponders(world, usa, demo, option).map((item) => item.institution.id);
    assert.ok(eligible.includes(mpd.id), `ordinary police eligible for ${option.id}`);
    assert.ok(!eligible.includes(swat.id), `SWAT not used for ordinary demonstration ${option.id}`);
    assert.ok(!eligible.includes(delta.id), `military not used for demonstration ${option.id}`);
  }
  const escalateDemo = demo.options.find((item) => item.id === 'disperse');
  const swatReject = rejectIneligibleResponder(world, usa, demo, escalateDemo, swat.id);
  assert.match(swatReject, /not legally eligible/i);
  const failedResponse = respondToIncident(world, usa, demo.id, escalateDemo.id, swat.id, '2025-02');
  assert.equal(failedResponse.ok, false);
  assert.match(failedResponse.reason, /not legally eligible/i);
  assert.ok(failedResponse.eligibleInstitutionIds.includes(mpd.id));
  assert.equal(demo.status, 'pending');
  const success = respondToIncident(world, usa, demo.id, 'dialogue-mediation', mpd.id, '2025-02');
  assert.equal(success.ok, true, success.ok ? '' : success.reason);
  assert.equal(success.institution.id, mpd.id);
  assert.equal(demo.status === 'resolved' || demo.status === 'failed', true);

  const civilUnrest = generateInternalIncident(world, usa, '2025-03', { type: 'civil-unrest', severity: 5, area: 'capital' });
  const exceptional = civilUnrest.options.find((item) => item.id === 'exceptional-military');
  const available = getAvailableOptions(world, usa, civilUnrest);
  const exceptionalStatus = available.find((item) => item.id === 'exceptional-military');
  assert.ok(exceptional);
  assert.equal(exceptionalStatus.available, false);
  assert.match(exceptionalStatus.reason, /democratic legal framework prohibits/i);
  assert.equal(canAuthorizeExceptional(usa, civilUnrest), false);
  const civilDecision = world.decisions.find((item) => item.incidentId === civilUnrest.id);
  assert.ok(civilDecision);
  assert.ok(!civilDecision.options.some((item) => item.id === 'exceptional-military'));
  const proportional = civilUnrest.options.find((item) => item.id === 'proportional-public-order');
  const proportionalEligible = getEligibleResponders(world, usa, civilUnrest, proportional).map((item) => item.institution.id);
  assert.ok(proportionalEligible.includes(mpd.id));
  assert.ok(!proportionalEligible.includes(swat.id));
  assert.equal(respondToIncident(world, usa, civilUnrest.id, proportional.id, swat.id, '2025-03').ok, false);

  const terrorism = generateInternalIncident(world, usa, '2025-03', { type: 'terrorism-threat', severity: 5, area: 'capital' });
  const ctOption = terrorism.options.find((item) => item.id === 'ct-operation');
  const ctEligible = getEligibleResponders(world, usa, terrorism, ctOption).map((item) => item.institution.id);
  assert.ok(ctEligible.length > 0);
  assert.ok(ctEligible.every((id) => ns.institutions.find((item) => item.id === id).type !== 'military-sof'));
  const milExceptional = terrorism.options.find((item) => item.id === 'exceptional-military');
  const milAvailable = getAvailableOptions(world, usa, terrorism).find((item) => item.id === 'exceptional-military');
  assert.equal(milAvailable.available, true);
  assert.equal(canAuthorizeExceptional(usa, terrorism), true);
  const milEligible = getEligibleResponders(world, usa, terrorism, milExceptional);
  assert.ok(milEligible.length > 0);
  assert.ok(milEligible.every((item) => item.institution.type === 'military-sof'));
  assert.ok(milEligible.some((item) => item.institution.id === delta.id));
  const lowTerror = generateInternalIncident(world, usa, '2025-03', { type: 'terrorism-threat', severity: 2, area: 'capital' });
  assert.equal(getAvailableOptions(world, usa, lowTerror).find((item) => item.id === 'exceptional-military').available, false);

  const corruption = generateInternalIncident(world, usa, '2025-03', { type: 'corruption-scandal', severity: 3, area: 'capital' });
  const investigation = corruption.options.find((item) => item.id === 'independent-investigation');
  const invEligible = getEligibleResponders(world, usa, corruption, investigation).map((item) => item.institution.id);
  assert.ok(invEligible.includes(fbi.id));
  assert.ok(!invEligible.includes(fema.id));
  assert.ok(!invEligible.includes(delta.id));

  const border = generateInternalIncident(world, usa, '2025-03', { type: 'border-incident', severity: 3, area: 'border' });
  const borderOption = border.options.find((item) => item.id === 'border-diplomacy');
  const borderEligible = getEligibleResponders(world, usa, border, borderOption).map((item) => item.institution.id);
  assert.ok(borderEligible.includes(borderPatrol.id));
  assert.ok(!borderEligible.includes(delta.id));
});

test('authoritarian frameworks permit exceptional military support for severe civil unrest, while democratic frameworks do not', () => {
  const world = makeWorld('840');
  const russia = world.countries['643'];
  addFiscal(russia, { gdp: 2_000_000_000_000, defense: 0.2 });
  const ns = ensureNationalSecurity(world, russia);
  const sso = ns.institutions.find((item) => item.name.includes('Special Operations Forces'));
  assert.ok(sso);
  const unrest = generateInternalIncident(world, russia, '2025-02', { type: 'civil-unrest', severity: 5, area: 'capital' });
  const exceptional = unrest.options.find((item) => item.id === 'exceptional-military');
  assert.equal(canAuthorizeExceptional(russia, unrest), true);
  const optionState = getAvailableOptions(world, russia, unrest).find((item) => item.id === 'exceptional-military');
  assert.equal(optionState.available, true);
  const eligible = getEligibleResponders(world, russia, unrest, exceptional);
  assert.ok(eligible.some((item) => item.institution.id === sso.id));
  assert.ok(eligible.every((item) => item.institution.type === 'military-sof'));
  const result = respondToIncident(world, russia, unrest.id, 'exceptional-military', sso.id, '2025-02');
  assert.equal(result.ok, true, result.ok ? '' : result.reason);
  assert.equal(result.institution.type, 'military-sof');
  assert.equal(unrest.status === 'resolved' || unrest.status === 'failed', true);
});

test('AI governments independently manage security operations, incidents, and capability gaps with logged reasons', () => {
  const world = makeWorld('840');
  const germany = world.countries['276'];
  addFiscal(germany, { gdp: 4_000_000_000_000 });
  const ns = ensureNationalSecurity(world, germany);
  ns.metrics.crimeIndex = 72;
  ns.metrics.corruptionRisk = 36;
  ns.metrics.publicSafety = 52;
  const actions = planNationalSecurityAI(world, germany, '2025-02');
  assert.ok(actions.some((item) => item.action === 'authorize national organized-crime investigation'));
  const op = world.internalSecurity.operations.find((item) => item.countryId === '276');
  assert.ok(op);
  assert.equal(op.status, 'active');
  assert.equal(op.type, 'organized-crime-investigation');
  assert.equal(op.createdBy, 'ai');
  assert.ok(op.participatingIds.length > 0);
  assert.ok(op.totalBudget > 0 && op.totalBudget <= germany.economy.gdp * 0.02);
  assert.ok(world.internalSecurity.reports.some((item) => item.kind === 'operation-authorized' && item.operationId === op.id));

  const playerActions = planNationalSecurityAI(world, world.countries['840'], '2025-02');
  assert.deepEqual(playerActions, []);
  assert.equal(world.internalSecurity.operations.filter((item) => item.countryId === '840').length, 0);

  const incidentWorld = makeWorld('840');
  const germany2 = incidentWorld.countries['276'];
  addFiscal(germany2, { gdp: 4_000_000_000_000 });
  const incident = generateInternalIncident(incidentWorld, germany2, '2025-02', { type: 'demonstration', severity: 3, area: 'capital' });
  assert.equal(incident.status, 'pending');
  advanceWorldAIMonth(incidentWorld, '2025-02');
  assert.equal(incident.status === 'resolved' || incident.status === 'failed', true);
  assert.ok(incident.responderId);
  assert.ok(germany2.ai.decisions.some((item) => item.action === 'respond to demonstration'));
  assert.ok(incidentWorld.internalSecurity.reports.some((item) => item.kind === 'incident-response' && item.incidentId === incident.id));

  const gapWorld = makeWorld('840');
  const germany3 = gapWorld.countries['276'];
  addFiscal(germany3, { gdp: 4_000_000_000_000 });
  const gapNs = ensureNationalSecurity(gapWorld, germany3);
  gapNs.institutions = gapNs.institutions.filter((item) => item.type !== 'intelligence');
  gapNs.metrics.civilLiberties = 30;
  gapNs.metrics.publicSafety = 52;
  gapNs.metrics.crimeIndex = 48;
  gapNs.metrics.corruptionRisk = 36;
  const gapActions = planNationalSecurityAI(gapWorld, germany3, '2025-02');
  assert.ok(gapActions.some((item) => item.action === 'establish intelligence agency'));
  const created = gapNs.institutions.find((item) => item.custom && item.type === 'intelligence');
  assert.ok(created);
  assert.equal(created.createdBy, 'ai');
  assert.equal(created.sourceType, 'custom');
  assert.ok(created.annualBudget > 0);
  assert.ok(gapNs.aiLastCreationMonth === '2025-02');
  assert.ok(gapWorld.internalSecurity.reports.some((item) => item.kind === 'institution-created' && item.institutionId === created.id));
  const report = gapWorld.internalSecurity.reports.find((item) => item.kind === 'institution-created' && item.institutionId === created.id);
  assert.match(created.source, /AI government/i);
  assert.equal(report.acquisitionMode, undefined);

  const deterministicA = makeWorld('840');
  const deterministicB = makeWorld('840');
  for (const w of [deterministicA, deterministicB]) {
    addFiscal(w.countries['276'], { gdp: 4_000_000_000_000 });
    ensureNationalSecurity(w, w.countries['276']).metrics.crimeIndex = 72;
  }
  advanceWorldAIMonth(deterministicA, '2025-02');
  advanceWorldAIMonth(deterministicB, '2025-02');
  assert.deepEqual(deterministicA.internalSecurity, deterministicB.internalSecurity);
  assert.deepEqual(deterministicA.countries['276'].ai.decisions, deterministicB.countries['276'].ai.decisions);
});

test('national operations validate mandates and budgets, charge installments once, and produce final reports', () => {
  const world = makeWorld('840');
  const usa = world.countries['840'];
  addFiscal(usa, { gdp: 25_000_000_000_000 });
  const ns = ensureNationalSecurity(world, usa);
  const fbi = ns.institutions.find((item) => item.name.includes('Federal Bureau of Investigation'));
  const fema = ns.institutions.find((item) => item.name.includes('Federal Emergency Management Agency'));
  const gdp = usa.economy.gdp;
  const totalBudget = gdp * 0.0006;
  const duration = 4;
  const monthlyBudget = totalBudget / duration;
  const beforeBalance = usa.economy.fiscal.cumulativeBalance;
  const beforeMetrics = { ...ns.metrics };

  const started = startNationalOperation(world, usa, 'organized-crime-investigation', {
    month: '2025-02',
    durationMonths: duration,
    totalBudget,
    participatingIds: [fbi.id],
    oversightAuthority: 'Parliamentary security committee and judicial oversight'
  });
  assert.equal(started.ok, true, started.ok ? '' : started.reason);
  assert.equal(started.operation.status, 'active');
  assert.equal(started.operation.createdBy, 'player');
  assert.equal(started.operation.durationMonths, duration);
  assert.equal(started.monthlyBudget, monthlyBudget);
  assert.equal(started.operation.spent, monthlyBudget);
  assert.deepEqual(started.operation.participatingIds, [fbi.id]);
  assert.equal(started.operation.oversightAuthority, 'Parliamentary security committee and judicial oversight');
  assert.equal(started.operation.successCriteria, NATIONAL_OPERATIONS.find((item) => item.id === 'organized-crime-investigation').successCriteria);
  assert.equal(usa.economy.fiscal.cumulativeBalance, beforeBalance - monthlyBudget);
  assert.ok(ns.metrics.publicSafety > beforeMetrics.publicSafety);
  assert.equal(started.report.kind, 'operation-authorized');
  assert.equal(started.report.operationId, started.operation.id);
  assert.ok(started.report.findings.length >= 5);

  assert.equal(startNationalOperation(world, usa, 'unknown-operation', { month: '2025-02' }).ok, false);
  assert.equal(startNationalOperation(world, usa, 'organized-crime-investigation', { month: '2025-02', totalBudget: 0 }).ok, false);
  assert.equal(startNationalOperation(world, usa, 'organized-crime-investigation', { month: '2025-02', totalBudget: gdp * 0.00001 }).ok, false);
  assert.equal(startNationalOperation(world, usa, 'organized-crime-investigation', { month: '2025-02', totalBudget: gdp * 0.03 }).ok, false);
  const wrongMandate = startNationalOperation(world, usa, 'organized-crime-investigation', { month: '2025-02', participatingIds: [fema.id] });
  assert.equal(wrongMandate.ok, false);
  assert.match(wrongMandate.reason, /mandate|responsibility/i);

  const op = started.operation;
  const beforeAdvanceBalance = usa.economy.fiscal.cumulativeBalance;
  advanceWorldInternalSecurityMonth(world, '2025-03');
  assert.equal(op.monthsCompleted, 1);
  assert.ok(op.progress > 0);
  assert.equal(op.spent, monthlyBudget * 2);
  assert.equal(usa.economy.fiscal.cumulativeBalance, beforeAdvanceBalance - monthlyBudget);
  const afterMonthBalance = usa.economy.fiscal.cumulativeBalance;
  advanceWorldInternalSecurityMonth(world, '2025-03');
  assert.equal(usa.economy.fiscal.cumulativeBalance, afterMonthBalance);
  assert.equal(op.monthsCompleted, 1);

  advanceWorldInternalSecurityMonth(world, '2025-04');
  advanceWorldInternalSecurityMonth(world, '2025-05');
  assert.equal(op.monthsCompleted, 3);
  assert.equal(op.spent, totalBudget);
  assert.equal(op.status, 'active');
  const beforeFinalBalance = usa.economy.fiscal.cumulativeBalance;
  advanceWorldInternalSecurityMonth(world, '2025-06');
  assert.equal(op.status, 'completed');
  assert.equal(op.completedMonth, '2025-06');
  assert.equal(op.monthsCompleted, 4);
  assert.equal(op.spent, totalBudget);
  assert.ok(op.progress === 100);
  assert.equal(typeof op.success, 'boolean');
  assert.ok(['successful', 'limited'].includes(op.outcome));
  assert.ok(op.successChance >= 12 && op.successChance <= 92);
  assert.equal(op.finalReport.kind, 'operation-final');
  assert.equal(op.finalReport.operationId, op.id);
  assert.equal(op.finalReport.success, op.success);
  assert.equal(op.finalReport.spent, totalBudget);
  assert.equal(op.finalReport.totalBudget, totalBudget);
  assert.ok(op.finalReport.findings.length >= 5);
  assert.equal(ns.operationsCompleted, 1);
  assert.equal(usa.economy.fiscal.cumulativeBalance, beforeFinalBalance);
  assert.ok(world.internalSecurity.reports.some((item) => item.kind === 'operation-final' && item.operationId === op.id));
  assert.ok(fbi.readinessHistory.some((entry) => entry.month === '2025-06'));
});

test('saves validate security state and older save formats migrate without breaking existing systems', () => {
  const world = createWorldState([
    createCountryModel({ properties: { id: '840', name: 'United States' } }),
    createCountryModel({ properties: { id: '276', name: 'Germany' } })
  ]);
  addFiscal(world.countries['840'], { gdp: 25_000_000_000_000 });
  const created = createCustomUnit(world, world.countries['840'], validCustomInput(), '2025-02');
  assert.equal(created.ok, true);
  generateInternalIncident(world, world.countries['276'], '2025-02', { type: 'demonstration', severity: 2, area: 'capital' });
  const envelope = makeSaveEnvelope(world, '2025-03-01T00:00:00.000Z');
  const validation = validateSaveEnvelope(envelope, ['276', '840']);
  assert.equal(validation.valid, true, validation.errors.join('; '));
  const restored = restoreWorldState(envelope, ['276', '840']);
  assert.deepEqual(restored, envelope.world);
  assert.ok(restored.countries['840'].nationalSecurity.institutions.some((item) => item.custom));
  assert.equal(restored.internalSecurity.incidents.length, 1);

  const parsed = parseSave(JSON.stringify(envelope), ['276', '840']);
  assert.equal(parsed.valid, true, parsed.errors.join('; '));
  assert.equal(parsed.envelope.formatVersion, 12);

  for (const oldVersion of [8, 7]) {
    const oldWorld = JSON.parse(JSON.stringify(world));
    delete oldWorld.internalSecurity;
    oldWorld.events = [];
    oldWorld.crises = [];
    delete oldWorld.timeline;
    for (const country of Object.values(oldWorld.countries)) {
      delete country.nationalSecurity;
    }
    const oldEnvelope = { formatVersion: oldVersion, savedAt: '2025-01-01T00:00:00.000Z', world: oldWorld };
    const migrated = parseSave(JSON.stringify(oldEnvelope), ['276', '840']);
    assert.equal(migrated.valid, true, `v${oldVersion}: ${migrated.errors.join('; ')}`);
    assert.equal(migrated.envelope.formatVersion, 12);
    assert.ok(Array.isArray(migrated.envelope.world.internalSecurity.incidents));
    assert.ok(Array.isArray(migrated.envelope.world.internalSecurity.operations));
    assert.ok(Array.isArray(migrated.envelope.world.internalSecurity.reports));
    assert.ok(Array.isArray(migrated.envelope.world.internalSecurity.alerts));
    for (const id of ['840', '276']) {
      const ns = migrated.envelope.world.countries[id].nationalSecurity;
      assert.ok(ns);
      assert.ok(Array.isArray(ns.institutions) && ns.institutions.length > 0);
      assert.ok(ns.metrics.publicTrustPolice >= 0);
      assert.ok(ns.finance && Array.isArray(ns.finance.months));
      assert.ok(Array.isArray(ns.oversightReviews));
    }
  }

  const broken = JSON.parse(JSON.stringify(envelope));
  delete broken.world.internalSecurity;
  assert.equal(validateSaveEnvelope(broken, ['276', '840']).valid, false);
  const brokenIncident = JSON.parse(JSON.stringify(envelope));
  brokenIncident.world.internalSecurity.incidents[0].status = 'invented-status';
  assert.equal(validateSaveEnvelope(brokenIncident, ['276', '840']).valid, false);
  const brokenCountry = JSON.parse(JSON.stringify(envelope));
  delete brokenCountry.world.countries['840'].nationalSecurity;
  assert.equal(validateSaveEnvelope(brokenCountry, ['276', '840']).valid, false);
});
