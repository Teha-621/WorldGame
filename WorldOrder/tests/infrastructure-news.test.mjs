import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCountryModel } from '../src/country.js';
import { createWorldState, makeSaveEnvelope, makeCompactSaveEnvelope, validateSaveEnvelope, parseSave, restoreWorldState } from '../src/world-state.js';
import { setDiplomaticRelation, imposeSanctions, liftSanctions } from '../src/diplomacy.js';
import { advanceWorldAIMonth } from '../src/world-ai.js';
import { advanceWorldEconomy } from '../src/economy.js';
import {
  startDevelopmentProject,
  advanceDevelopmentMonth,
  advanceDevelopmentRange,
  getCountryRegions,
  getRegion,
  getProjectProgress,
  getInfrastructureOverview,
  getInfrastructureCompositeScore,
  damageInfrastructure,
  proposeInternationalProject,
  launchDevelopmentProgram,
  setMaintenanceBudget,
  getMaintenanceBudgetPct,
  planInternationalProjectAI
} from '../src/development.js';
import {
  advanceWorldNewsMonth,
  getGlobalNews,
  getBreakingNews,
  getCountryNews,
  getRegionalNews,
  getEconomicNews,
  getInfrastructureNews,
  getNewsArticle,
  getNewsArchive,
  getNewsCountries,
  getNewsRegions,
  getHistoricalTimeline,
  createNewsFeed,
  generateNewsItem,
  getNewsSummary,
  resolveNewsItem
} from '../src/world-news.js';

const SPECS = {
  '840': { name: 'United States', region: 'North America', capital: 'Washington' },
  '276': { name: 'Germany', region: 'Europe', capital: 'Berlin' },
  '643': { name: 'Russia', region: 'Europe', capital: 'Moscow' },
  '999': { name: 'Testland', region: 'Europe', capital: 'Testburg' }
};

const GDP = 100_000_000_000;
const MONTHLY_REVENUE = GDP * 0.2 / 12;
const closeEnough = (actual, expected, tolerance = 1e-3) => Math.abs(actual - expected) < tolerance;

function buildCountry(id) {
  const spec = SPECS[id] || { name: `Country ${id}`, region: 'Other', capital: 'Capital' };
  const country = createCountryModel({ properties: { id, name: spec.name } });
  country.identity.region = spec.region;
  country.identity.capital = spec.capital;
  country.identity.incomeLevel = 'High income';
  Object.assign(country.economy, {
    gdp: GDP,
    gdpPerCapita: 50_000,
    growth: 2,
    growthBaseline: 2,
    inflation: 2,
    inflationBaseline: 2,
    unemployment: 5
  });
  Object.assign(country.economy.fiscal, {
    taxRevenueSharePct: 20,
    expenditureSharePct: 20,
    publicDebtSharePct: 45,
    publicDebtYear: 2024,
    gdpYear: 2024,
    treasuryStock: GDP * 0.25,
    debtStock: GDP * 0.35,
    cumulativeBalance: 0,
    taxMultiplier: 1,
    spendingMultiplier: 1,
    monthlyRevenue: MONTHLY_REVENUE,
    monthlySpending: MONTHLY_REVENUE,
    monthlyBalance: 0
  });
  country.government.approval = 55;
  country.government.stability = 60;
  country.government.integrity = 50;
  country.government.regimeClassification = 'Democracy';
  country.government.leader = `${spec.name} Leader`;
  country.population.total = 50_000_000;
  country.population.urbanization = 65;
  country.population.workforce = 25_000_000;
  country.population.growth = 1;
  country.development.infrastructure = 55;
  country.trade.merchandiseExports = 20_000_000_000;
  country.trade.merchandiseImports = 18_000_000_000;
  country.trade.infrastructureMultiplier = 1;
  country.trade.tradeCapacityBonusPct = 0;
  country.security.threatLevel = 0;
  country.security.conflictStatus = 'peace';
  return country;
}

function makeWorld(ids = ['840', '276', '643', '999']) {
  const world = createWorldState(ids.map((id) => buildCountry(id)));
  world.clock.date = '2025-01-01';
  return world;
}

function addMonths(month, count) {
  const [year, part] = month.split('-').map(Number);
  return new Date(Date.UTC(year, part - 1 + count, 1)).toISOString().slice(0, 7);
}

function advanceToOperating(world, project, { fromMonth, news = false, maxMonths = 220 } = {}) {
  let month = fromMonth || project.createdAtMonth || '2025-01';
  for (let i = 0; i < maxMonths && !['operating', 'completed', 'cancelled'].includes(project.status); i += 1) {
    month = addMonths(month, 1);
    advanceDevelopmentMonth(world, month);
    if (news) advanceWorldNewsMonth(world, month);
  }
  assert.equal(project.status, 'operating', `project did not reach operating status (ended as ${project.status})`);
  return month;
}

test('1. construction projects deduct the national budget while construction is underway', () => {
  const world = makeWorld(['840']);
  const country = world.countries['840'];
  const result = startDevelopmentProject(world, '840', 'roads', { month: '2025-01', financingMethod: 'national', scale: 1, regionId: 'secondary' });
  assert.equal(result.ok, true, result.reason);
  const project = result.project;
  assert.equal(project.totalCost, GDP * 0.0012);
  assert.ok(Math.abs(project.monthlyCost - project.totalCost / project.totalMonths) < 1e-6);
  assert.ok(closeEnough(project.monthlyMaintenance, project.totalCost * 0.012 / 12));

  const sequence = [
    ['2025-02', 'feasibility'],
    ['2025-03', 'approval'],
    ['2025-04', 'funding'],
    ['2025-05', 'construction']
  ];
  const treasuryBeforeStages = country.economy.fiscal.treasuryStock;
  for (const [month, expectedStatus] of sequence) {
    advanceDevelopmentMonth(world, month);
    assert.equal(project.status, expectedStatus);
  }
  assert.equal(country.economy.fiscal.treasuryStock, treasuryBeforeStages, 'planning stages before construction must not charge the treasury');

  const treasuryBefore = country.economy.fiscal.treasuryStock;
  const cumulativeBefore = country.economy.fiscal.cumulativeBalance;
  advanceDevelopmentMonth(world, '2025-06');
  assert.equal(project.status, 'construction');
  assert.ok(closeEnough(treasuryBefore - country.economy.fiscal.treasuryStock, project.monthlyCost));
  assert.ok(closeEnough(cumulativeBefore - country.economy.fiscal.cumulativeBalance, project.monthlyCost));
  assert.ok(closeEnough(project.spentToDate, project.monthlyCost));
  assert.equal(project.monthsRemaining, project.totalMonths - 1);

  const earlierTreasury = country.economy.fiscal.treasuryStock;
  advanceDevelopmentMonth(world, '2025-07');
  assert.ok(country.economy.fiscal.treasuryStock < earlierTreasury, 'further construction months keep drawing on the budget');
  assert.ok(project.spentToDate >= project.monthlyCost * 2 - 1e-2);
  assert.ok(getProjectProgress(project) > 15);
});

test('2. project progress advances with simulation time and monthly processing is idempotent', () => {
  const world = makeWorld(['840']);
  const result = startDevelopmentProject(world, '840', 'rail', { month: '2025-01', financingMethod: 'national', scale: 1, regionId: 'capital' });
  assert.equal(result.ok, true, result.reason);
  const project = result.project;
  assert.equal(project.status, 'proposal');
  assert.equal(getProjectProgress(project), 0);

  advanceDevelopmentMonth(world, '2025-02');
  assert.equal(project.status, 'feasibility');
  assert.equal(getProjectProgress(project), 5);
  advanceDevelopmentMonth(world, '2025-03');
  assert.equal(project.status, 'approval');
  assert.equal(getProjectProgress(project), 10);
  advanceDevelopmentMonth(world, '2025-04');
  assert.equal(project.status, 'funding');
  assert.equal(getProjectProgress(project), 15);
  advanceDevelopmentMonth(world, '2025-05');
  assert.equal(project.status, 'construction');
  assert.equal(project.constructionStartDate, '2025-05-01');
  assert.equal(getProjectProgress(project), 15);

  advanceDevelopmentMonth(world, '2025-06');
  const progressJune = getProjectProgress(project);
  assert.ok(progressJune > 15, 'construction completion percentage must rise after a construction month');
  const snapshot = JSON.stringify(world);
  const duplicate = advanceDevelopmentMonth(world, '2025-06');
  assert.equal(duplicate.skipped, true);
  assert.equal(JSON.stringify(world), snapshot, 'advancing the same month twice must not change state');

  let previousProgress = progressJune;
  let month = '2025-06';
  for (let i = 0; i < 220 && project.status !== 'operating'; i += 1) {
    month = addMonths(month, 1);
    advanceDevelopmentMonth(world, month);
    const progress = getProjectProgress(project);
    assert.ok(progress >= previousProgress, 'project progress must not go backwards');
    previousProgress = progress;
  }
  assert.equal(project.status, 'operating');
  assert.equal(getProjectProgress(project), 100);
  assert.equal(project.completionPct, 100);
  assert.equal(project.monthsRemaining, 0);
  assert.match(project.completionDate, /^\d{4}-\d{2}-01$/);
  assert.ok(project.history.some((entry) => entry.type === 'proposal'));
  assert.ok(project.history.some((entry) => entry.type === 'feasibility'));
  assert.ok(project.history.some((entry) => entry.type === 'approval'));
  assert.ok(project.history.some((entry) => entry.type === 'construction-start'));
  assert.ok(project.history.some((entry) => entry.type === 'completion'));

  const rangeWorld = makeWorld(['276']);
  const rangeResult = startDevelopmentProject(rangeWorld, '276', 'roads', { month: '2025-01', regionId: 'rural' });
  assert.equal(rangeResult.ok, true, rangeResult.reason);
  const updates = advanceDevelopmentRange(rangeWorld, '2025-01-01', '2025-05-01');
  assert.deepEqual(updates.map((entry) => entry.month), ['2025-02', '2025-03', '2025-04', '2025-05']);
  assert.equal(rangeResult.project.status, 'construction');
});

test('3. completed projects progressively improve economic and infrastructure statistics', () => {
  const world = makeWorld(['840']);
  const country = world.countries['840'];
  const initialOutcome = country.development.policyOutcomes.infrastructure;
  const initialMultiplier = country.trade.infrastructureMultiplier;
  const initialTradeBonus = country.trade.tradeCapacityBonusPct;
  const initialComposite = getInfrastructureCompositeScore(world, country);
  const initialRegionQuality = getRegion(world, '840', 'capital').quality;

  const result = startDevelopmentProject(world, '840', 'seaport', { month: '2025-01', financingMethod: 'national', scale: 1, regionId: 'capital' });
  assert.equal(result.ok, true, result.reason);
  const project = result.project;
  assert.equal(project.tradeCapacity, 0.06);

  let month = advanceToOperating(world, project, { fromMonth: '2025-01' });
  assert.equal(project.completionPct, 100);
  assert.ok(project.rampApplied > 0 && project.rampApplied < 1, 'benefits must start below full strength right after completion');
  assert.ok(country.development.policyOutcomes.infrastructure > initialOutcome);
  assert.ok(project.appliedEffect > 0 && project.appliedEffect < project.effect);
  assert.ok(country.trade.infrastructureMultiplier > initialMultiplier);
  assert.ok(country.trade.tradeCapacityBonusPct > initialTradeBonus);

  const immediateOutcome = country.development.policyOutcomes.infrastructure;
  for (let i = 0; i < 13; i += 1) {
    month = addMonths(month, 1);
    advanceDevelopmentMonth(world, month);
  }
  assert.equal(project.rampApplied, 1);
  assert.equal(project.completionApplied, true);
  assert.equal(project.condition, 100);
  assert.ok(country.development.policyOutcomes.infrastructure > immediateOutcome + 3, 'full operation must deliver a materially larger benefit than the first month');
  assert.ok(Math.abs(country.development.policyOutcomes.infrastructure - (initialOutcome + project.effect)) < 0.2);
  assert.ok(country.trade.tradeCapacityBonusPct > 5.5, `expected trade capacity bonus near 6%, got ${country.trade.tradeCapacityBonusPct}`);
  assert.ok(country.trade.infrastructureMultiplier > 1.05);
  assert.ok(getInfrastructureCompositeScore(world, country) > initialComposite);
  assert.ok(getRegion(world, '840', 'capital').quality > initialRegionQuality);
  assert.ok(Number.isFinite(country.development.capacityIndex));
  assert.ok(country.development.reliabilityIndex >= 99);
  const overview = getInfrastructureOverview(world, country);
  assert.ok(overview.categories.find((item) => item.id === 'seaports').operatingCount === 1);
  assert.ok(overview.categories.find((item) => item.id === 'seaports').tradeBonus > 5);
});

test('4. maintenance expenses are charged and underfunding degrades condition, reliability and capacity', () => {
  const world = makeWorld(['840']);
  const country = world.countries['840'];
  const result = startDevelopmentProject(world, '840', 'roads', { month: '2025-01', financingMethod: 'national', scale: 1, regionId: 'secondary' });
  assert.equal(result.ok, true, result.reason);
  const project = result.project;
  let month = advanceToOperating(world, project, { fromMonth: '2025-01' });

  month = addMonths(month, 1);
  const treasuryBeforeFull = country.economy.fiscal.treasuryStock;
  advanceDevelopmentMonth(world, month);
  const maintenanceRecord = world.developmentState.maintenance['840'];
  assert.ok(maintenanceRecord, 'maintenance record should exist once a project operates');
  assert.ok(closeEnough(treasuryBeforeFull - country.economy.fiscal.treasuryStock, project.monthlyMaintenance));
  assert.ok(closeEnough(maintenanceRecord.totalSpent, project.monthlyMaintenance));
  assert.equal(project.condition, 100);
  assert.ok(closeEnough(project.monthlyMaintenancePaid, project.monthlyMaintenance));
  assert.equal(project.maintenanceShortfall, 0);
  assert.equal(maintenanceRecord.shortfallMonths, 0);
  assert.equal(getMaintenanceBudgetPct(world, '840'), 100);

  const lowSet = setMaintenanceBudget(world, '840', 25);
  assert.equal(lowSet.ok, true);
  assert.equal(getMaintenanceBudgetPct(world, '840'), 25);
  const conditionBefore = project.condition;
  const reliabilityBefore = project.reliability;
  const treasuryBeforeLow = country.economy.fiscal.treasuryStock;
  const shortfallBefore = maintenanceRecord.shortfallMonths;
  const regionBefore = { ...getRegion(world, '840', 'secondary') };

  month = addMonths(month, 1);
  advanceDevelopmentMonth(world, month);
  assert.ok(project.condition < conditionBefore - 1, 'underfunded maintenance must degrade asset condition');
  assert.ok(project.reliability < reliabilityBefore, 'reliability must fall with condition and funding');
  assert.ok(project.capacityFactor < 1);
  assert.ok(closeEnough(project.monthlyMaintenancePaid, project.monthlyMaintenance * 0.25));
  assert.ok(project.maintenanceShortfall > 0);
  assert.equal(maintenanceRecord.shortfallMonths, shortfallBefore + 1);
  assert.ok(closeEnough(treasuryBeforeLow - country.economy.fiscal.treasuryStock, project.monthlyMaintenance * 0.25));
  const regionAfter = getRegion(world, '840', 'secondary');
  assert.ok(regionAfter.maintenanceRequiredMonthly > 0);
  assert.ok(regionAfter.maintenanceRequirement > regionBefore.maintenanceRequirement);
  assert.ok(regionAfter.condition < regionBefore.condition);

  assert.equal(setMaintenanceBudget(world, '840', 5).budgetPct, 25);
  assert.equal(setMaintenanceBudget(world, '840', 500).budgetPct, 100);
});

test('5. infrastructure damage creates repair requirements, emergency projects, spending and trade effects', () => {
  const world = makeWorld(['840']);
  const country = world.countries['840'];
  const result = startDevelopmentProject(world, '840', 'seaport', { month: '2025-01', financingMethod: 'national', scale: 1, regionId: 'capital' });
  assert.equal(result.ok, true, result.reason);
  const project = result.project;
  let month = advanceToOperating(world, project, { fromMonth: '2025-01' });
  for (let i = 0; i < 13; i += 1) {
    month = addMonths(month, 1);
    advanceDevelopmentMonth(world, month);
  }
  assert.ok(country.trade.tradeCapacityBonusPct > 5.5);
  const regionBefore = { ...getRegion(world, '840', 'capital') };
  const damageMonth = addMonths(month, 1);
  const record = damageInfrastructure(world, '840', 4, damageMonth, 'earthquake');
  assert.ok(record);
  assert.equal(record.countryId, '840');
  assert.ok(record.projects.length >= 1);
  assert.ok(record.estimatedRepairCost > 0);
  assert.ok(project.damage > 0);
  assert.ok(project.condition < 100);
  assert.equal(project.needsRepair, true);
  assert.equal(project.disrupted, true);
  assert.ok(project.repairProjectId);
  const damagedCondition = project.condition;

  const repair = world.infrastructure.projects.find((item) => item.id === project.repairProjectId);
  assert.ok(repair);
  assert.equal(repair.scope, 'repair');
  assert.equal(repair.status, 'construction');
  assert.equal(repair.repairsProjectId, project.id);
  assert.ok(repair.monthsRemaining >= 2);
  assert.ok(repair.monthlyCost > 0);
  assert.ok(repair.totalCost > 0);
  assert.ok(world.developmentState.damageRecords.some((item) => item.id === record.id));

  const damageEvent = world.events.find((event) => event.id === record.eventId);
  assert.ok(damageEvent);
  assert.equal(damageEvent.type, 'infrastructure-damage');
  assert.equal(damageEvent.originCountryId, '840');
  assert.ok(damageEvent.damage.length >= 1);

  const regionDamaged = getRegion(world, '840', 'capital');
  assert.equal(regionDamaged.repairNeeded, true);
  assert.ok(regionDamaged.damage > 0);
  assert.ok(regionDamaged.condition < regionBefore.condition);
  const damagedRegionSnapshot = { ...regionDamaged };

  advanceWorldNewsMonth(world, damageMonth);
  const damageArticle = getInfrastructureNews(world, 100).find((article) => article.eventRef.id === damageEvent.id);
  assert.ok(damageArticle, 'damage event must generate infrastructure news');
  assert.equal(damageArticle.category, 'infrastructure');
  assert.equal(damageArticle.breaking, true);
  assert.ok(damageArticle.relatedProjectIds.includes(repair.id));
  assert.match(damageArticle.headline, /emergency infrastructure repairs/i);

  const treasuryBefore = country.economy.fiscal.treasuryStock;
  const bonusBefore = country.trade.tradeCapacityBonusPct;
  advanceDevelopmentMonth(world, addMonths(damageMonth, 1));
  assert.ok(repair.spentToDate > 0, 'emergency repair must draw funding');
  assert.ok(treasuryBefore - country.economy.fiscal.treasuryStock >= repair.monthlyCost - 1e-6);
  assert.ok(country.trade.tradeCapacityBonusPct < bonusBefore, 'damaged port must trade below its pre-damage capacity');

  let repairMonth = addMonths(damageMonth, 1);
  for (let i = 0; i < 30 && repair.status !== 'completed'; i += 1) {
    repairMonth = addMonths(repairMonth, 1);
    advanceDevelopmentMonth(world, repairMonth);
  }
  assert.equal(repair.status, 'completed');
  assert.equal(repair.completionPct, 100);
  assert.ok(Math.abs(repair.spentToDate - repair.totalCost) < 1e-3);
  assert.equal(project.damage, 0);
  assert.equal(project.needsRepair, false);
  assert.equal(project.disrupted, false);
  assert.ok(project.condition > damagedCondition);
  assert.ok(getRegion(world, '840', 'capital').condition > damagedRegionSnapshot.condition);
  assert.equal(getRegion(world, '840', 'capital').repairNeeded, false);
  assert.equal(getRegion(world, '840', 'capital').damage, 0);
  assert.ok(country.trade.tradeCapacityBonusPct > bonusBefore * 0.9, 'repaired port should recover its trade contribution');
});

test('6. news articles reference real simulation records and generate category feeds and historical timeline', () => {
  const world = makeWorld(['840', '276']);
  setDiplomaticRelation(world, '840', '276', 50);
  const country = world.countries['840'];
  const projectResult = startDevelopmentProject(world, '840', 'roads', { month: '2025-01', financingMethod: 'national', scale: 1, regionId: 'secondary' });
  assert.equal(projectResult.ok, true, projectResult.reason);
  const project = projectResult.project;
  const intlResult = proposeInternationalProject(world, '840', ['276'], 'rail', {}, '2025-01');
  assert.equal(intlResult.ok, true, intlResult.reason);
  const intlProject = intlResult.project;

  world.events.push({
    id: 'evt-nd-1', type: 'natural-disaster', name: 'Earthquake', description: 'A severe earthquake struck the region.',
    originCountryId: '840', month: '2025-03', expiresMonth: '2025-05', durationMonths: 2, severity: 4, status: 'active',
    affectedCountries: [{ countryId: '840', exposure: 1, outcomeFactor: 1 }]
  });
  country.economy.growth = -4;

  let month = '2025-01';
  advanceWorldNewsMonth(world, month);
  const recessionArticle = getEconomicNews(world, 100).find((article) => article.eventRef.id === '840:2025-01:recession');
  assert.ok(recessionArticle, 'observed economic contraction must generate an economic article');
  assert.equal(recessionArticle.category, 'economy');
  assert.ok(recessionArticle.summary.includes('-4'));
  assert.ok(recessionArticle.fullArticle.length > recessionArticle.summary.length);
  country.economy.growth = 2;

  let projectCompleted = false;
  for (let i = 0; i < 120 && !projectCompleted; i += 1) {
    month = addMonths(month, 1);
    advanceDevelopmentMonth(world, month);
    advanceWorldNewsMonth(world, month);
    projectCompleted = project.status === 'operating';
  }
  assert.equal(project.status, 'operating');
  assert.equal(project.status, 'operating');

  const archiveBefore = getNewsArchive(world);
  assert.ok(archiveBefore.length > 5);
  const completionArticle = archiveBefore.find((article) => article.eventRef.type === 'project-completion' && article.eventRef.id === project.id);
  assert.ok(completionArticle, 'project completion must produce a news article tied to the project record');
  assert.equal(completionArticle.category, 'infrastructure');
  assert.equal(completionArticle.sourceType, 'infrastructure-project');
  assert.equal(completionArticle.sourceId, project.id);
  assert.ok(completionArticle.relatedProjectIds.includes(project.id));
  assert.ok(completionArticle.headline.includes(project.name));
  assert.ok(completionArticle.fullArticle.includes(project.name));
  assert.ok(completionArticle.importance >= 4);
  assert.equal(completionArticle.breaking, true);
  assert.ok(completionArticle.consequences.length > 0);
  assert.ok(completionArticle.countries.includes('United States'));
  assert.ok(completionArticle.relatedCountries.some((item) => item.id === '840'));
  assert.ok(completionArticle.publicationDate);

  const agreementEntry = world.diplomacy.history.find((entry) => entry.type === 'agreement-signed' && entry.projectId === intlProject.id);
  assert.ok(agreementEntry);
  const agreementArticle = archiveBefore.find((article) => article.eventRef.type === 'diplomacy-agreement-signed' && article.eventRef.id === agreementEntry.id);
  assert.ok(agreementArticle, 'infrastructure agreement must produce a diplomacy article');
  assert.equal(agreementArticle.category, 'diplomacy');
  assert.ok(agreementArticle.tags.includes('infrastructure'));
  assert.equal(agreementArticle.relatedAgreementId, intlResult.agreementId);
  assert.ok(agreementArticle.relatedProjectIds.includes(intlProject.id));
  assert.ok(agreementArticle.relatedCountryIds.includes('840') && agreementArticle.relatedCountryIds.includes('276'));
  assert.ok(agreementArticle.headline.includes('United States') && agreementArticle.headline.includes('Germany'));

  const disasterArticle = archiveBefore.find((article) => article.eventRef.id === 'evt-nd-1');
  assert.ok(disasterArticle, 'world events must map to news');
  assert.equal(disasterArticle.category, 'natural');
  assert.ok(disasterArticle.tags.includes('infrastructure'));
  assert.equal(disasterArticle.eventRef.type, 'natural-disaster');

  const constructionArticle = archiveBefore.find((article) => article.eventRef.type === 'project-construction-start' && article.eventRef.id === project.id);
  assert.ok(constructionArticle);

  assert.ok(getGlobalNews(world, { limit: 200 }).length >= archiveBefore.length);
  assert.ok(getGlobalNews(world, { category: 'infrastructure', limit: 100 }).every((article) => article.category === 'infrastructure' || article.tags.includes('infrastructure')));
  assert.ok(getBreakingNews(world, 100).some((article) => article.id === completionArticle.id));
  assert.ok(getCountryNews(world, '840', 100).some((article) => article.id === completionArticle.id));
  assert.ok(getCountryNews(world, '276', 100).some((article) => article.id === agreementArticle.id));
  assert.ok(getRegionalNews(world, 'Europe', 100).some((article) => article.id === agreementArticle.id));
  assert.ok(getInfrastructureNews(world, 100).some((article) => article.id === completionArticle.id));
  assert.ok(getEconomicNews(world, 100).some((article) => article.id === recessionArticle.id));
  assert.ok(getNewsArticle(world, completionArticle.id));
  assert.ok(getNewsCountries(world).some((item) => item.id === '840' && item.name === 'United States'));
  assert.ok(getNewsRegions(world).includes('Europe'));
  assert.ok(getNewsRegions(world).includes('North America'));

  world.timeline ||= [];
  world.timeline.push({ id: 'decision-1', type: 'decision', countryId: '840', date: '2025-06-01', title: 'Cabinet approves infrastructure programme', description: 'Recorded cabinet decision.', consequences: { approval: 1 } });
  const timeline = getHistoricalTimeline(world, { limit: 500 });
  const timelineCompletion = timeline.find((entry) => entry.articleId === completionArticle.id);
  assert.ok(timelineCompletion);
  assert.equal(timelineCompletion.eventRef.id, project.id);
  assert.ok(timelineCompletion.relatedProjectIds.includes(project.id));
  assert.equal(timelineCompletion.category, 'infrastructure');
  assert.ok(timelineCompletion.date && timelineCompletion.description && Array.isArray(timelineCompletion.consequences));
  const timelineDecision = timeline.find((entry) => entry.eventRef.type === 'decision');
  assert.ok(timelineDecision, 'recorded government decisions must appear on the historical timeline');
  assert.ok(timelineDecision.relatedDecisionIds.includes('decision-1'));
  assert.ok(getHistoricalTimeline(world, { countryId: '276', limit: 500 }).every((entry) => entry.countryIds.includes('276')));
  const infrastructureTimeline = getHistoricalTimeline(world, { category: 'infrastructure', limit: 500 });
  assert.ok(infrastructureTimeline.some((entry) => entry.articleId === completionArticle.id));
  assert.ok(infrastructureTimeline.every((entry) => entry.category && entry.eventRef));
  const diplomacyTimeline = getHistoricalTimeline(world, { category: 'diplomacy', limit: 500 });
  assert.ok(diplomacyTimeline.some((entry) => entry.articleId === agreementArticle.id));
  assert.ok(diplomacyTimeline.every((entry) => entry.category && entry.eventRef));

  const countBefore = getNewsArchive(world).length;
  assert.deepEqual(advanceWorldNewsMonth(world, month), []);
  assert.equal(getNewsArchive(world).length, countBefore, 'processing the same month must not duplicate articles');
});

test('6b. legacy news helpers stay compatible and development programmes produce multi-project news', () => {
  const world = makeWorld(['840']);
  const program = launchDevelopmentProgram(world, '840', { month: '2025-01', maxProjects: 3, scale: 0.7 });
  assert.equal(program.ok, true, program.reason);
  assert.ok(program.projects.length >= 2, 'development programme must create multiple projects');
  assert.ok(program.program.regionIds.length >= 2);
  assert.ok(program.program.investment > 0);
  assert.ok(program.projects.some((project) => project.regionId === 'rural'));
  assert.ok(world.developmentState.programs.some((item) => item.id === program.program.id));
  for (const project of program.projects) {
    assert.equal(project.programId, program.program.id);
    assert.ok(project.regionId && project.regionId !== 'capital', 'programme targets underdeveloped regions');
    assert.equal(project.financing.method, 'development-program');
  }

  advanceWorldNewsMonth(world, '2025-01');
  const programArticle = getNewsArchive(world).find((article) => article.eventRef.type === 'development-program' && article.eventRef.id === program.program.id);
  assert.ok(programArticle);
  assert.equal(programArticle.category, 'infrastructure');
  assert.ok(programArticle.relatedProjectIds.length === program.projects.length);
  assert.ok(programArticle.fullArticle.includes(program.program.name));
  const regionalNews = getRegionalNews(world, 'North America', 100);
  assert.ok(regionalNews.some((article) => article.id === programArticle.id));

  const generated = generateNewsItem(world, 'world', { id: 'legacy-1', headline: 'Legacy headline', summary: 'Legacy summary', countryId: '840' }, '2025-02');
  assert.ok(generated);
  assert.equal(resolveNewsItem(getNewsArchive(world), generated.id).id, generated.id);
  assert.ok(getNewsSummary(getNewsArchive(world), 3).length <= 3);
  assert.ok(Array.isArray(createNewsFeed(world, '2025-03')));
});

test('7. news archive and development timeline persist through save and load', () => {
  const world = makeWorld(['840', '276']);
  setDiplomaticRelation(world, '840', '276', 50);
  startDevelopmentProject(world, '840', 'roads', { month: '2025-01', regionId: 'secondary' });
  const intl = proposeInternationalProject(world, '840', ['276'], 'highway', {}, '2025-02');
  assert.equal(intl.ok, true, intl.reason);
  for (const month of ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06']) {
    advanceDevelopmentMonth(world, month);
    advanceWorldNewsMonth(world, month);
  }
  world.timeline ||= [];
  world.timeline.push({ id: 'decision-save', type: 'decision', countryId: '840', date: '2025-03-01', title: 'Budget decision', description: 'Saved decision.', consequences: { spending: 1 } });
  assert.ok(world.news.articles.length > 0, 'fixture must contain news before saving');

  const envelope = makeSaveEnvelope(world, '2025-07-01T00:00:00.000Z');
  const validation = validateSaveEnvelope(envelope, ['276', '840']);
  assert.equal(validation.valid, true, validation.errors.join('; '));
  const parsed = parseSave(JSON.stringify(envelope), ['276', '840']);
  assert.equal(parsed.valid, true, parsed.errors.join('; '));
  assert.equal(parsed.envelope.formatVersion, 12);
  const restored = restoreWorldState(parsed.envelope, ['276', '840']);
  assert.deepEqual(restored.news, world.news);
  assert.deepEqual(restored.developmentState, world.developmentState);
  assert.deepEqual(restored.infrastructure, world.infrastructure);
  assert.deepEqual(getHistoricalTimeline(restored, { limit: 500 }), getHistoricalTimeline(world, { limit: 500 }));
  assert.equal(getNewsArchive(restored).length, getNewsArchive(world).length);
  const completionOrProposal = restored.news.articles.find((article) => article.eventRef.type === 'project-proposal');
  assert.ok(completionOrProposal && completionOrProposal.eventRef.id);
  assert.equal('geometry' in restored.countries['840'], false);
  assert.equal('geometry' in restored, false);
  assert.equal(JSON.stringify(envelope).includes('"geometry"'), false);

  const compact = makeCompactSaveEnvelope(world, '2025-07-01T00:00:00.000Z');
  const compactText = JSON.stringify(compact);
  assert.ok(compactText.length < JSON.stringify(envelope).length, 'browser save encoding must reduce storage size');
  const compactParsed = parseSave(compactText, ['276', '840']);
  assert.equal(compactParsed.valid, true, compactParsed.errors.join('; '));
  const compactRestored = restoreWorldState(compactParsed.envelope, ['276', '840']);
  assert.deepEqual(compactRestored.news, world.news);
  assert.deepEqual(compactRestored.countries['840'].nationalSecurity, world.countries['840'].nationalSecurity);
  assert.equal(compactRestored.countries['840'].nationalSecurity.institutions.length, world.countries['840'].nationalSecurity.institutions.length);
});

test('8. international projects track participants, contributions, agreements and diplomatic failure', () => {
  const world = makeWorld(['840', '276', '643', '999']);
  setDiplomaticRelation(world, '840', '276', 50);
  setDiplomaticRelation(world, '840', '643', 50);
  const lead = world.countries['840'];
  const partner = world.countries['276'];

  const lowRelation = proposeInternationalProject(world, '840', ['999'], 'rail', {}, '2025-02');
  assert.equal(lowRelation.ok, false);
  assert.match(lowRelation.reason, /Relations/);

  imposeSanctions(world, '840', '643', '2025-02');
  const sanctioned = proposeInternationalProject(world, '840', ['643'], 'highway', { minRelation: -100 }, '2025-02');
  assert.equal(sanctioned.ok, false);
  assert.match(sanctioned.reason, /sanctions/i);
  liftSanctions(world, '840', '643', '2025-02');

  const relationsBefore = lead.diplomacy.relations['276'];
  const reputationBefore = lead.diplomacy.reputation;
  const result = proposeInternationalProject(world, '840', ['276'], 'rail', { contributions: { '840': 0.6, '276': 0.4 }, regions: { '840': 'capital', '276': 'secondary' } }, '2025-02');
  assert.equal(result.ok, true, result.reason);
  const project = result.project;
  assert.equal(project.scope, 'international');
  assert.deepEqual(project.countryIds, ['840', '276']);
  assert.equal(project.participants.length, 2);
  assert.ok(Math.abs(project.participants.reduce((sum, item) => sum + item.share, 0) - 1) < 1e-9);
  assert.equal(project.contributions['840'], 0.6);
  assert.equal(project.contributions['276'], 0.4);
  assert.equal(project.regionByCountry['840'], 'capital');
  assert.equal(project.regionByCountry['276'], 'secondary');
  assert.equal(project.financing.method, 'international');
  assert.equal(project.financing.agreementId, result.agreementId);
  assert.equal(project.agreementId, result.agreementId);
  assert.ok(lead.diplomacy.relations['276'] > relationsBefore);
  assert.ok(lead.diplomacy.reputation > reputationBefore);
  const agreement = world.diplomacy.agreements.find((item) => item.type === 'infrastructure' && item.projectId === project.id);
  assert.ok(agreement);
  assert.equal(agreement.status, 'active');
  assert.deepEqual(agreement.countryIds, ['840', '276']);
  assert.ok(world.diplomacy.history.some((entry) => entry.type === 'agreement-signed' && entry.projectId === project.id && entry.agreementType === 'infrastructure'));
  const duplicate = proposeInternationalProject(world, '840', ['276'], 'rail', {}, '2025-02');
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.reason, /already connects/);

  for (const month of ['2025-03', '2025-04', '2025-05', '2025-06']) advanceDevelopmentMonth(world, month);
  assert.equal(project.status, 'construction');
  assert.equal(project.monthsRemaining, project.totalMonths);
  const leadTreasury = lead.economy.fiscal.treasuryStock;
  const partnerTreasury = partner.economy.fiscal.treasuryStock;
  advanceDevelopmentMonth(world, '2025-07');
  assert.ok(closeEnough(leadTreasury - lead.economy.fiscal.treasuryStock, project.monthlyCost * 0.6));
  assert.ok(closeEnough(partnerTreasury - partner.economy.fiscal.treasuryStock, project.monthlyCost * 0.4));
  const remainingAfterCharge = project.monthsRemaining;
  assert.equal(remainingAfterCharge, project.totalMonths - 1);
  const slowParticipant = project.participants.find((item) => item.countryId === '276');
  assert.ok(slowParticipant.charged > 0);

  setDiplomaticRelation(world, '840', '276', -1);
  const leadTensionTreasury = lead.economy.fiscal.treasuryStock;
  advanceDevelopmentMonth(world, '2025-08');
  assert.equal(project.status, 'construction');
  assert.equal(project.intlDelayMonths, 1);
  assert.equal(project.monthsRemaining, remainingAfterCharge, 'diplomatic tension pauses construction progress');
  assert.ok(project.history.some((entry) => entry.type === 'international-delay'));
  assert.ok(closeEnough(leadTensionTreasury - lead.economy.fiscal.treasuryStock, project.monthlyCost * 0.6 * 0.5));
  advanceDevelopmentMonth(world, '2025-09');
  advanceDevelopmentMonth(world, '2025-10');
  assert.equal(project.status, 'construction');
  assert.equal(project.intlDelayMonths, 3);
  advanceDevelopmentMonth(world, '2025-11');
  assert.equal(project.status, 'cancelled');
  assert.equal(project.intlDelayMonths, 4);
  assert.ok(project.history.some((entry) => entry.type === 'international-failed'));
  advanceWorldNewsMonth(world, '2025-11');
  const failedArticle = getInfrastructureNews(world, 100).find((article) => article.eventRef.type === 'project-international-failed' && article.eventRef.id === project.id);
  assert.ok(failedArticle);
  assert.equal(failedArticle.importance, 5);
  assert.ok(failedArticle.relatedCountryIds.includes('840') && failedArticle.relatedCountryIds.includes('276'));

  setDiplomaticRelation(world, '840', '276', 50);
  const second = proposeInternationalProject(world, '840', ['276'], 'highway', {}, '2025-12');
  assert.equal(second.ok, true, second.reason);
  imposeSanctions(world, '840', '276', '2025-12');
  advanceDevelopmentMonth(world, '2026-01');
  assert.equal(second.project.status, 'cancelled');
  assert.ok(second.project.history.some((entry) => entry.type === 'international-failed'));
});

test('8b. completed international railway delivers shared benefits to all participating countries', () => {
  const world = makeWorld(['840', '276']);
  setDiplomaticRelation(world, '840', '276', 50);
  const lead = world.countries['840'];
  const partner = world.countries['276'];
  const leadOutcomeBefore = lead.development.policyOutcomes.infrastructure;
  const partnerOutcomeBefore = partner.development.policyOutcomes.infrastructure;
  const result = proposeInternationalProject(world, '840', ['276'], 'rail', { name: 'Transatlantic Rail Link' }, '2025-01');
  assert.equal(result.ok, true, result.reason);
  const project = result.project;

  let month = advanceToOperating(world, project, { fromMonth: '2025-01' });
  assert.equal(project.status, 'operating');
  assert.equal(project.completionPct, 100);
  const leadOutcomeOperating = lead.development.policyOutcomes.infrastructure;
  const partnerOutcomeOperating = partner.development.policyOutcomes.infrastructure;
  assert.ok(leadOutcomeOperating > leadOutcomeBefore);
  assert.ok(partnerOutcomeOperating > partnerOutcomeBefore);
  assert.ok(project.appliedEffects['840'] > 0);
  assert.ok(project.appliedEffects['276'] > 0);

  for (let i = 0; i < 13; i += 1) {
    month = addMonths(month, 1);
    advanceDevelopmentMonth(world, month);
  }
  assert.equal(project.rampApplied, 1);
  assert.ok(lead.development.policyOutcomes.infrastructure > leadOutcomeOperating + 2);
  assert.ok(partner.development.policyOutcomes.infrastructure > partnerOutcomeOperating + 1);
  assert.ok(lead.trade.tradeCapacityBonusPct > 1);
  assert.ok(partner.trade.tradeCapacityBonusPct > 1);
  assert.ok(lead.trade.infrastructureMultiplier > 1 && partner.trade.infrastructureMultiplier > 1);
  assert.ok(project.maintenancePaidTotal > 0);
  assert.equal(world.developmentState.maintenance['840'].shortfallMonths, 0);
  assert.equal(world.developmentState.maintenance['276'].shortfallMonths, 0);

  advanceWorldNewsMonth(world, month);
  const completion = getNewsArchive(world).find((article) => article.eventRef.type === 'project-completion' && article.eventRef.id === project.id);
  assert.ok(completion);
  assert.equal(completion.importance, 5);
  assert.equal(completion.breaking, true);
  assert.ok(completion.relatedCountryIds.includes('840') && completion.relatedCountryIds.includes('276'));
  assert.ok(getCountryNews(world, '276', 100).some((article) => article.id === completion.id));
  assert.ok(completion.headline.includes('Transatlantic Rail Link'));
});

test('9. AI countries independently choose varied development projects deterministically', () => {
  const worldA = makeWorld(['840', '276', '643', '999']);
  const worldB = makeWorld(['840', '276', '643', '999']);
  const months = [];
  for (let i = 1; i <= 20; i += 1) months.push(addMonths('2025-01', i));
  for (const month of months) {
    advanceWorldAIMonth(worldA, month);
    advanceWorldAIMonth(worldB, month);
  }
  assert.deepEqual(worldA.infrastructure.projects, worldB.infrastructure.projects, 'AI development decisions must be deterministic');
  assert.deepEqual(worldA.news, worldB.news);
  const projects = worldA.infrastructure.projects;
  assert.ok(projects.length >= 2, `expected multiple AI-launched projects, got ${projects.length}`);
  const countries = new Set(projects.map((project) => project.countryId));
  assert.ok(countries.size >= 2, 'more than one government should independently launch projects');
  const types = new Set(projects.map((project) => project.type));
  assert.ok(types.size >= 2, 'AI project choices should vary by national priorities');
  const financers = new Set(projects.map((project) => project.financing?.method));
  assert.ok(financers.size >= 1);
  assert.ok(projects.some((project) => ['rural', 'secondary'].includes(project.regionId)), 'AI should target the neediest regions');
  for (const project of projects) {
    const owner = worldA.countries[project.countryId];
    const decision = owner.ai.decisions.find((item) => item.projectId === project.id);
    assert.ok(decision, `AI decision must record ${project.id}`);
    assert.ok(decision.reason && decision.reason.length > 10);
    assert.ok(decision.action.startsWith('launch '));
  }
  for (const country of Object.values(worldA.countries)) {
    const ownActive = projects.filter((project) => project.countryId === country.id && !['operating', 'completed', 'cancelled'].includes(project.status));
    const ownTypes = ownActive.map((project) => project.type);
    assert.equal(new Set(ownTypes).size, ownTypes.length, 'AI should not duplicate active project types for a country');
  }

  const world2 = makeWorld(['840', '276']);
  setDiplomaticRelation(world2, '840', '276', 55);
  let intlResult = null;
  let intlMonth = '2025-01';
  for (let i = 1; i <= 60 && !intlResult; i += 1) {
    intlMonth = addMonths('2025-01', i);
    intlResult = planInternationalProjectAI(world2, world2.countries['276'], intlMonth);
  }
  assert.ok(intlResult, 'AI should eventually negotiate international infrastructure with a trusted partner');
  assert.ok(intlResult.detail.projectId);
  const intlProject = world2.infrastructure.projects.find((project) => project.id === intlResult.detail.projectId);
  assert.equal(intlProject.scope, 'international');
  assert.ok(intlProject.countryIds.includes('276') && intlProject.countryIds.includes('840'));
  assert.ok(world2.diplomacy.agreements.some((agreement) => agreement.type === 'infrastructure' && agreement.projectId === intlProject.id));
});

test('10. existing saves migrate to the new format and preserve legacy projects', () => {
  const base = makeWorld(['840', '276']);
  base.infrastructure.projects.push({
    id: 'legacy-1', countryId: '840', name: 'Legacy Road Upgrade', status: 'construction',
    monthsRemaining: 6, totalMonths: 6, totalCost: 6_000_000, monthlyCost: 1_000_000,
    monthlyMaintenance: 10_000, outcome: 'infrastructure', effect: 5, completionApplied: false
  });
  for (const oldVersion of [1, 5, 8, 9]) {
    const oldWorld = JSON.parse(JSON.stringify(base));
    oldWorld.clock = { date: '2025-01-01', paused: true, speed: 1 };
    delete oldWorld.developmentState;
    delete oldWorld.news;
    delete oldWorld.timeline;
    for (const country of Object.values(oldWorld.countries)) {
      delete country.trade.infrastructureMultiplier;
      delete country.trade.tradeCapacityBonusPct;
    }
    const oldEnvelope = { formatVersion: oldVersion, savedAt: '2025-01-01T00:00:00.000Z', world: oldWorld };
    const migrated = parseSave(JSON.stringify(oldEnvelope), ['276', '840']);
    assert.equal(migrated.valid, true, `v${oldVersion}: ${migrated.errors.join('; ')}`);
    assert.equal(migrated.envelope.formatVersion, 12);
    const world = migrated.envelope.world;
    assert.ok(world.developmentState && Array.isArray(world.developmentState.loans));
    assert.ok(world.news && Array.isArray(world.news.articles) && world.news.articles.length === 0);
    assert.equal(world.news.lastProcessedMonth, null);
    assert.ok(world.diplomacy && Array.isArray(world.diplomacy.agreements));
    assert.equal(world.countries['840'].trade.infrastructureMultiplier, 1);
    assert.equal(world.countries['840'].nationalSecurity.institutions.length > 0, true);
    const legacy = world.infrastructure.projects.find((project) => project.id === 'legacy-1');
    assert.ok(legacy, 'migrated save must preserve existing projects');
    assert.equal(legacy.name, 'Legacy Road Upgrade');
    advanceDevelopmentMonth(world, '2025-02');
    assert.equal(legacy.status, 'construction');
    assert.equal(legacy.monthsRemaining, 5);
    assert.ok(legacy.financing && legacy.participants?.length === 1);
    advanceWorldNewsMonth(world, '2025-02');
    assert.ok(Array.isArray(world.news.articles));
    assert.equal(validateSaveEnvelope(makeSaveEnvelope(world), ['276', '840']).valid, true);
  }
});

test('11. world state and save files do not duplicate authoritative map geometry or a second map', () => {
  const world = makeWorld(['840', '276']);
  startDevelopmentProject(world, '840', 'roads', { month: '2025-01' });
  for (const month of ['2025-02', '2025-03']) {
    advanceDevelopmentMonth(world, month);
    advanceWorldNewsMonth(world, month);
  }
  const envelope = makeSaveEnvelope(world);
  const serialized = JSON.stringify(envelope);
  assert.equal(serialized.includes('"geometry"'), false);
  assert.equal(serialized.includes('"coordinates"'), false);
  assert.equal(serialized.includes('"arcs"'), false);
  const restored = restoreWorldState(envelope, ['276', '840']);
  assert.equal(restored.infrastructure.projects.length, 1);
  assert.equal(restored.infrastructure.projects[0].type, 'roads');
  assert.equal('geometry' in restored.countries['840'], false);

  const mapSource = readFileSync(new URL('../src/map.js', import.meta.url), 'utf8');
  assert.equal((mapSource.match(/fetch\(ATLAS_URL\)/g) || []).length, 1, 'atlas topology must be fetched exactly once');
  assert.equal((mapSource.match(/topojson\.feature\(/g) || []).length, 1, 'country geometry must be built exactly once');
  assert.equal((mapSource.match(/L\.map\(/g) || []).length, 1, 'only one Leaflet map instance may be created');
  assert.ok(mapSource.includes("{ id: 'infrastructure'"), 'infrastructure must be an optional existing map mode');
  assert.ok(mapSource.includes('getInfrastructureCompositeScore(worldState, country)'), 'overlay must reuse simulation data');
});

test('12. existing monthly simulation systems continue to advance alongside development and news', () => {
  const world = makeWorld(['840', '276']);
  const country = world.countries['840'];
  const gdpBefore = country.economy.gdp;
  startDevelopmentProject(world, '840', 'roads', { month: '2025-01' });
  const economyUpdates = advanceWorldEconomy(world, '2025-01-01', '2025-03-01');
  assert.ok(economyUpdates.length >= 2);
  assert.ok(economyUpdates.every((entry) => entry.advanced));
  advanceWorldAIMonth(world, '2025-02');
  advanceDevelopmentMonth(world, '2025-02');
  advanceWorldNewsMonth(world, '2025-02');
  assert.notEqual(country.economy.gdp, gdpBefore);
  assert.ok(country.ai.lastDecisionMonth === '2025-02');
  assert.ok(world.news.articles.some((article) => article.eventRef.type === 'project-proposal'));
  assert.ok(Number.isFinite(country.diplomacy.relations['276']));
  assert.equal(world.ownership['840'], '840');
  assert.equal(restoreWorldState(makeSaveEnvelope(world), ['276', '840']).ownership['840'], '840');
});
