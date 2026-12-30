import { chargeTreasury, calculateMonthlyBudget } from './economy.js?v=15';
import { setDiplomaticRelation } from './diplomacy.js?v=14';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const fin = (value) => typeof value === 'number' && Number.isFinite(value);

function hash32(input) {
  let hash = 2166136261;
  for (const char of String(input)) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  return hash >>> 0;
}

const round1 = (value) => Math.round(value * 10) / 10;

export const RAMP_MONTHS = 12;

export const INFRA_CATEGORIES = Object.freeze([
  { id: 'roads', label: 'Roads & highways', short: 'Roads', outcome: 'infrastructure', description: 'National roads, highways and rural access routes.' },
  { id: 'rail', label: 'Railways', short: 'Rail', outcome: 'infrastructure', description: 'Intercity and freight railway corridors.' },
  { id: 'airports', label: 'Airports', short: 'Airports', outcome: 'infrastructure', description: 'International and regional airport capacity.' },
  { id: 'seaports', label: 'Seaports', short: 'Seaports', outcome: 'infrastructure', description: 'Port terminals, berths and maritime logistics.' },
  { id: 'electricity', label: 'Electricity networks', short: 'Grid', outcome: 'energyCapacity', description: 'Transmission, distribution and grid reliability.' },
  { id: 'energy', label: 'Energy facilities', short: 'Energy', outcome: 'energyCapacity', description: 'Power generation and energy storage facilities.' },
  { id: 'water', label: 'Water infrastructure', short: 'Water', outcome: 'healthCapacity', description: 'Water supply, treatment and irrigation networks.' },
  { id: 'telecom', label: 'Telecommunications', short: 'Telecom', outcome: 'technologyCapacity', description: 'Fibre, mobile and digital public networks.' },
  { id: 'industrial', label: 'Industrial infrastructure', short: 'Industry', outcome: 'infrastructure', description: 'Industrial zones, production parks and utilities.' },
  { id: 'public-transport', label: 'Public transportation', short: 'Transit', outcome: 'infrastructure', description: 'Metro, bus rapid transit and urban mobility.' },
  { id: 'logistics', label: 'Logistics facilities', short: 'Logistics', outcome: 'infrastructure', description: 'Freight terminals, warehouses and customs hubs.' },
  { id: 'public-buildings', label: 'Public buildings', short: 'Public', outcome: 'humanCapital', description: 'Hospitals, schools, universities and civic buildings.' }
]);

export const FINANCING_METHODS = Object.freeze([
  { id: 'national', label: 'National government', nationalShare: 1, description: 'The national treasury funds construction and maintenance directly.' },
  { id: 'regional', label: 'Regional government', nationalShare: 0.7, description: 'Regional authorities co-finance 30% through their own borrowing; the national budget carries 70%.' },
  { id: 'ppp', label: 'Public-private partnership', nationalShare: 0.35, description: 'A private partner funds 65% of construction; government pays an availability fee while operating.' },
  { id: 'development-loan', label: 'Development loan', nationalShare: 0, description: 'A concessional loan finances construction; principal and interest are repaid monthly.' },
  { id: 'foreign-investment', label: 'Foreign investment', nationalShare: 0.4, description: 'A foreign investor funds 60% and receives an operating return; ownership is tracked.' },
  { id: 'international-investment', label: 'International investment', nationalShare: 0.4, description: 'Cross-border investors finance 60% and hold an operating stake.' },
  { id: 'development-program', label: 'Development program', nationalShare: 0.5, description: 'An international development program grants 50% of the capital cost.' },
  { id: 'emergency', label: 'Emergency repair fund', nationalShare: 1, description: 'Emergency reconstruction funded directly from the national treasury.' }
]);

export const DEVELOPMENT_PROJECTS = Object.freeze([
  { type: 'roads', name: 'National road network', category: 'roads', months: 36, costShare: 0.0012, maintenanceRate: 0.012, outcome: 'infrastructure', effect: 5, expectedBenefits: 'Better regional connectivity and lower freight costs.', infrastructureImpact: 'Regional accessibility and road capacity.' },
  { type: 'rail', name: 'Intercity rail corridor', category: 'rail', months: 48, costShare: 0.0018, maintenanceRate: 0.015, outcome: 'infrastructure', effect: 7, tradeCapacity: 0.03, expectedBenefits: 'Higher rail transport efficiency and regional integration.', infrastructureImpact: 'Rail capacity, connectivity and freight throughput.' },
  { type: 'power', name: 'Power grid expansion', category: 'electricity', months: 30, costShare: 0.001, maintenanceRate: 0.018, outcome: 'energyCapacity', effect: 6, expectedBenefits: 'More reliable electricity supply for households and industry.', infrastructureImpact: 'Grid capacity and reliability.' },
  { type: 'hospital', name: 'Regional hospital network', category: 'public-buildings', months: 30, costShare: 0.0008, maintenanceRate: 0.02, outcome: 'healthCapacity', effect: 6, expectedBenefits: 'Expanded public health capacity across regions.', infrastructureImpact: 'Public health buildings and service access.' },
  { type: 'university', name: 'National university program', category: 'public-buildings', months: 42, costShare: 0.0007, maintenanceRate: 0.018, outcome: 'humanCapital', effect: 5, expectedBenefits: 'Stronger human capital and research workforce.', infrastructureImpact: 'Higher education buildings and campuses.' },
  { type: 'research', name: 'Research and technology center', category: 'telecom', months: 36, costShare: 0.0011, maintenanceRate: 0.02, outcome: 'technologyCapacity', effect: 6, expectedBenefits: 'Scientific discovery and technology adoption capacity.', infrastructureImpact: 'Research facilities and digital innovation capacity.' },
  { type: 'highway', name: 'Highway corridor', category: 'roads', months: 30, costShare: 0.0016, maintenanceRate: 0.013, outcome: 'infrastructure', effect: 6, tradeCapacity: 0.02, expectedBenefits: 'Faster interregional trade and commuter travel.', infrastructureImpact: 'High-capacity road corridor.' },
  { type: 'airport', name: 'International airport', category: 'airports', months: 42, costShare: 0.0024, maintenanceRate: 0.018, outcome: 'infrastructure', effect: 7, tradeCapacity: 0.04, expectedBenefits: 'Improved international connectivity, tourism and air cargo.', infrastructureImpact: 'Airport terminals, runways and air links.' },
  { type: 'seaport', name: 'Deepwater seaport', category: 'seaports', months: 54, costShare: 0.0022, maintenanceRate: 0.02, outcome: 'infrastructure', effect: 8, tradeCapacity: 0.06, expectedBenefits: 'Higher port trade capacity and maritime logistics.', infrastructureImpact: 'Port berths, terminals and customs capacity.' },
  { type: 'water', name: 'National water network', category: 'water', months: 34, costShare: 0.0012, maintenanceRate: 0.02, outcome: 'healthCapacity', effect: 6, expectedBenefits: 'Reliable water supply for households and industry.', infrastructureImpact: 'Treatment plants, mains and irrigation supply.' },
  { type: 'telecom', name: 'Fibre and mobile network', category: 'telecom', months: 28, costShare: 0.001, maintenanceRate: 0.017, outcome: 'technologyCapacity', effect: 6, tradeCapacity: 0.01, expectedBenefits: 'Lower communication costs and faster digital adoption.', infrastructureImpact: 'Fibre backbone and mobile coverage.' },
  { type: 'industrial', name: 'Industrial zone programme', category: 'industrial', months: 38, costShare: 0.0016, maintenanceRate: 0.018, outcome: 'infrastructure', effect: 7, tradeCapacity: 0.02, expectedBenefits: 'Industrial production, exports and employment clusters.', infrastructureImpact: 'Serviced industrial parks and utility connections.' },
  { type: 'transit', name: 'Metro and public transport', category: 'public-transport', months: 40, costShare: 0.0018, maintenanceRate: 0.016, outcome: 'infrastructure', effect: 6, expectedBenefits: 'More efficient urban mobility and labor-market access.', infrastructureImpact: 'Metro lines, stations and transit fleets.' },
  { type: 'logistics', name: 'Logistics and freight hub', category: 'logistics', months: 26, costShare: 0.0011, maintenanceRate: 0.015, outcome: 'infrastructure', effect: 5, tradeCapacity: 0.05, expectedBenefits: 'Faster customs clearance and lower supply-chain costs.', infrastructureImpact: 'Freight terminals and warehousing capacity.' },
  { type: 'powerplant', name: 'Power generation facility', category: 'energy', months: 32, costShare: 0.0014, maintenanceRate: 0.02, outcome: 'energyCapacity', effect: 7, expectedBenefits: 'Additional generation capacity for industry and households.', infrastructureImpact: 'New generation units and grid injection.' }
]);

export const INTERNATIONAL_PROJECT_TYPES = Object.freeze([
  { type: 'rail', name: 'International railway corridor', category: 'rail', months: 54, costShare: 0.0015, effect: 8, tradeCapacity: 0.05, description: 'Cross-border rail link improving freight and passenger movement.' },
  { type: 'highway', name: 'Cross-border highway', category: 'roads', months: 42, costShare: 0.0012, effect: 6, tradeCapacity: 0.03, description: 'Shared highway corridor connecting border regions.' },
  { type: 'power-line', name: 'Regional electricity interconnection', category: 'electricity', months: 40, costShare: 0.001, effect: 7, tradeCapacity: 0.01, description: 'Cross-border transmission link improving grid resilience.' },
  { type: 'pipeline', name: 'International pipeline', category: 'energy', months: 48, costShare: 0.0014, effect: 7, tradeCapacity: 0.03, description: 'Shared energy pipeline connecting producers and consumers.' },
  { type: 'port-corridor', name: 'Shared port and logistics corridor', category: 'seaports', months: 46, costShare: 0.0014, effect: 8, tradeCapacity: 0.06, description: 'Joint port access and logistics corridor for regional trade.' },
  { type: 'corridor', name: 'International transport corridor', category: 'logistics', months: 38, costShare: 0.0011, effect: 6, tradeCapacity: 0.04, description: 'Coordinated border-crossing and freight logistics network.' }
]);

const CATEGORY_BY_ID = new Map(INFRA_CATEGORIES.map((category) => [category.id, category]));
const DEFINITION_BY_TYPE = new Map(DEVELOPMENT_PROJECTS.map((definition) => [definition.type, definition]));
const INTERNATIONAL_BY_TYPE = new Map(INTERNATIONAL_PROJECT_TYPES.map((definition) => [definition.type, definition]));
const FINANCING_BY_ID = new Map(FINANCING_METHODS.map((method) => [method.id, method]));

export function createDevelopmentState() {
  return {
    regions: {},
    maintenance: {},
    loans: [],
    foreignInvestments: [],
    programs: [],
    damageRecords: [],
    history: [],
    lastUpdatedMonth: null,
    nextProjectId: 1,
    nextLoanId: 1,
    nextProgramId: 1,
    nextDamageId: 1
  };
}

export function ensureDevelopmentState(world) {
  if (!world.developmentState || typeof world.developmentState !== 'object') world.developmentState = createDevelopmentState();
  const state = world.developmentState;
  const defaults = createDevelopmentState();
  for (const key of ['regions', 'maintenance']) if (!state[key] || typeof state[key] !== 'object') state[key] = {};
  for (const key of ['loans', 'foreignInvestments', 'programs', 'damageRecords', 'history']) if (!Array.isArray(state[key])) state[key] = [];
  for (const key of ['nextProjectId', 'nextLoanId', 'nextProgramId', 'nextDamageId']) if (!Number.isInteger(state[key]) || state[key] < 1) state[key] = defaults[key];
  if (state.lastUpdatedMonth === undefined) state.lastUpdatedMonth = null;
  return state;
}

export function getInfrastructureCategory(categoryId) {
  return CATEGORY_BY_ID.get(categoryId) || INFRA_CATEGORIES[0];
}

export function getFinancingMethod(methodId) {
  return FINANCING_BY_ID.get(methodId) || FINANCING_BY_ID.get('national');
}

export function getProjectDefinition(type) {
  return DEFINITION_BY_TYPE.get(type) || null;
}

function incomeDevelopmentScore(country) {
  const level = String(country.identity?.incomeLevel || '').toLowerCase();
  if (level.includes('high')) return 78;
  if (level.includes('upper')) return 60;
  if (level.includes('lower')) return 42;
  if (level.includes('low')) return 25;
  return null;
}

function baselineDevelopment(country) {
  const observed = country.development?.infrastructure;
  const incomeScore = incomeDevelopmentScore(country);
  const gdpPc = country.economy?.gdpPerCapita;
  let score = fin(observed) ? observed : null;
  if (score == null && fin(gdpPc) && gdpPc > 0) {
    // Log GDP per capita maps observed income levels onto the same 0-100 planning scale.
    score = clamp(Math.log10(gdpPc / 300) * 26, 18, 88);
  }
  if (score == null) score = incomeScore ?? 48;
  if (incomeScore != null) score = score * 0.75 + incomeScore * 0.25;
  return clamp(score, 12, 92);
}

function regionDefinitions(country) {
  const capital = country.identity?.capital || 'Capital';
  return [
    { id: 'capital', name: `${capital} district`, type: 'capital' },
    { id: 'secondary', name: 'Secondary cities', type: 'secondary' },
    { id: 'rural', name: 'Rural districts', type: 'rural' }
  ];
}

function buildRegion(country, definition) {
  const baseline = baselineDevelopment(country);
  const gdpPc = country.economy?.gdpPerCapita;
  const incomeDev = fin(gdpPc) && gdpPc > 0 ? clamp(Math.log10(gdpPc / 300) * 24, 15, 90) : baseline;
  const urbanization = fin(country.population?.urbanization) ? country.population.urbanization : 55;
  const offset = definition.type === 'capital' ? 8 : definition.type === 'secondary' ? -1 : -11;
  const urbanBonus = definition.type === 'capital' ? (urbanization - 50) * 0.08 : definition.type === 'secondary' ? (urbanization - 50) * 0.03 : -(urbanization - 50) * 0.04;
  const quality = clamp(baseline + offset + urbanBonus, 10, 94);
  const developmentLevel = clamp(incomeDev * 0.55 + quality * 0.45 + (definition.type === 'capital' ? 6 : definition.type === 'rural' ? -6 : 0), 8, 96);
  const accessibility = clamp(quality * 0.68 + (definition.type === 'capital' ? 14 : definition.type === 'secondary' ? 2 : -8) + (urbanization - 50) * 0.05, 8, 96);
  const connectivity = clamp(quality * 0.72 + (definition.type === 'capital' ? 10 : definition.type === 'rural' ? -10 : 0), 8, 96);
  const capacity = clamp(quality * 0.9 + (definition.type === 'capital' ? 4 : 0), 8, 96);
  const condition = clamp(quality * 0.9 + 10, 15, 96);
  return {
    id: definition.id,
    countryId: String(country.id),
    name: definition.name,
    type: definition.type,
    baselineQuality: round1(quality),
    baselineDevelopmentLevel: round1(developmentLevel),
    baselineCondition: round1(condition),
    baselineAccessibility: round1(accessibility),
    baselineConnectivity: round1(connectivity),
    baselineCapacity: round1(capacity),
    quality: round1(quality),
    developmentLevel: round1(developmentLevel),
    condition: round1(condition),
    accessibility: round1(accessibility),
    connectivity: round1(connectivity),
    capacity: round1(capacity),
    maintenanceRequirement: round1(clamp(100 - condition, 0, 100)),
    maintenanceRequiredMonthly: 0,
    investment: 0,
    constructionActivity: 0,
    damage: 0,
    repairNeeded: false,
    projectIds: [],
    lastUpdatedMonth: null
  };
}

export function getCountryRegions(world, countryId) {
  const state = ensureDevelopmentState(world);
  const country = world.countries?.[countryId];
  if (!country) return [];
  const key = String(countryId);
  if (!Array.isArray(state.regions[key]) || !state.regions[key].length) {
    state.regions[key] = regionDefinitions(country).map((definition) => buildRegion(country, definition));
  }
  return state.regions[key];
}

export function getRegion(world, countryId, regionId) {
  const regions = getCountryRegions(world, countryId);
  return regions.find((region) => region.id === regionId) || regions[0] || null;
}

function maintenanceState(world, countryId) {
  const state = ensureDevelopmentState(world);
  const key = String(countryId);
  state.maintenance[key] ||= { budgetPct: 100, totalSpent: 0, lastMonth: null, shortfallMonths: 0 };
  if (!fin(state.maintenance[key].budgetPct)) state.maintenance[key].budgetPct = 100;
  if (!fin(state.maintenance[key].totalSpent)) state.maintenance[key].totalSpent = 0;
  if (!Number.isInteger(state.maintenance[key].shortfallMonths)) state.maintenance[key].shortfallMonths = 0;
  return state.maintenance[key];
}

export function getMaintenanceBudgetPct(world, countryId) {
  return clamp(maintenanceState(world, countryId).budgetPct, 0, 100);
}

export function setMaintenanceBudget(world, countryId, pct) {
  if (!world?.countries?.[countryId] || !fin(pct)) return { ok: false, reason: 'Choose a valid maintenance allocation.' };
  const record = maintenanceState(world, countryId);
  record.budgetPct = clamp(Math.round(pct), 25, 100);
  return { ok: true, budgetPct: record.budgetPct, record };
}

export function getProjectCategory(project) {
  if (project.category) return getInfrastructureCategory(project.category);
  const definition = getProjectDefinition(project.type);
  if (definition) return getInfrastructureCategory(definition.category);
  const intl = INTERNATIONAL_BY_TYPE.get(project.type);
  if (intl) return getInfrastructureCategory(intl.category);
  if (project.type === 'highway') return getInfrastructureCategory('roads');
  if (project.type === 'airport') return getInfrastructureCategory('airports');
  if (project.type === 'seaport') return getInfrastructureCategory('seaports');
  if (project.type === 'powerplant') return getInfrastructureCategory('energy');
  return getInfrastructureCategory('public-buildings');
}

function enrichProject(world, project, state) {
  const country = world.countries?.[project.countryId];
  const definition = getProjectDefinition(project.type) || INTERNATIONAL_BY_TYPE.get(project.type);
  const category = getProjectCategory(project);
  project.category ||= category.id;
  project.scope ||= project.countryIds?.length > 1 ? 'international' : project.repairsProjectId ? 'repair' : 'national';
  project.scale ||= 1;
  project.totalMonths ||= Math.max(1, Math.round(definition?.months || project.monthsRemaining || 12));
  project.completionPct = fin(project.completionPct) ? project.completionPct : (project.status === 'operating' ? 100 : 0);
  project.financing ||= { method: project.scope === 'international' ? 'international' : project.scope === 'repair' ? 'emergency' : 'national', label: project.scope === 'repair' ? 'Emergency repair fund' : 'National government', nationalShare: 1 };
  project.expectedBenefits ||= definition?.expectedBenefits || 'Long-term infrastructure and economic benefits.';
  project.infrastructureImpact ||= definition?.infrastructureImpact || 'Infrastructure capacity and service quality.';
  project.tradeCapacity = fin(project.tradeCapacity) ? project.tradeCapacity : (definition?.tradeCapacity || 0);
  project.regionId ||= country ? getCountryRegions(world, country.id)[0]?.id : null;
  if (country && project.regionId) getCountryRegions(world, country.id);
  project.location ||= project.scope === 'international'
    ? (project.countryIds || []).map((id) => world.countries?.[id]?.identity?.name || id).join(' ↔ ')
    : getRegion(world, project.countryId, project.regionId)?.name || country?.identity?.name || 'National';
  project.condition = fin(project.condition) ? project.condition : 100;
  project.reliability = fin(project.reliability) ? project.reliability : 100;
  project.damage = fin(project.damage) ? project.damage : 0;
  project.rampApplied = fin(project.rampApplied) ? project.rampApplied : (project.completionApplied ? 1 : 0);
  project.appliedEffect = fin(project.appliedEffect) ? project.appliedEffect : (project.completionApplied ? project.effect : 0);
  if (project.scope === 'international' && !project.appliedEffects) {
    project.appliedEffects = Object.fromEntries((project.countryIds || []).map((id) => [id, 0]));
  }
  if (!Array.isArray(project.history)) project.history = [];
  project.operationalMonths = Number.isInteger(project.operationalMonths) ? project.operationalMonths : (project.status === 'operating' && project.completionApplied ? RAMP_MONTHS : 0);
  project.delayMonthsRemaining = Number.isInteger(project.delayMonthsRemaining) ? project.delayMonthsRemaining : 0;
  project.stageMonthsRemaining = Number.isInteger(project.stageMonthsRemaining) ? project.stageMonthsRemaining : 1;
  project.spentToDate = fin(project.spentToDate) ? project.spentToDate : 0;
  project.maintenancePaidTotal = fin(project.maintenancePaidTotal) ? project.maintenancePaidTotal : 0;
  project.needsRepair = Boolean(project.needsRepair);
  if (!project.participants) {
    if (project.scope === 'international') {
      const ids = project.countryIds || [project.countryId];
      project.participants = ids.map((id) => ({
        countryId: String(id),
        share: fin(project.contributions?.[id]) ? project.contributions[id] : 1 / ids.length,
        regionId: project.regionByCountry?.[id] || 'secondary'
      }));
      project.regionByCountry ||= Object.fromEntries(project.participants.map((p) => [p.countryId, p.regionId]));
    } else {
      project.participants = [{ countryId: String(project.countryId), share: 1, regionId: project.regionId }];
    }
  }
  return project;
}

export function getProjectParticipants(world, project) {
  return enrichProject(world, project, ensureDevelopmentState(world)).participants || [{ countryId: String(project.countryId), share: 1, regionId: project.regionId }];
}

function appendProjectHistory(project, month, type, text) {
  if (!Array.isArray(project.history)) project.history = [];
  const key = `${type}:${month}`;
  if (project.history.some((entry) => `${entry.type}:${entry.month}` === key)) return;
  project.history.push({ month, type, text });
}

function monthlyRevenue(country) {
  const economy = country?.economy;
  const fiscal = economy?.fiscal;
  if (!fin(economy?.gdp) || economy.gdp <= 0 || !fin(fiscal?.taxRevenueSharePct) || !fin(fiscal?.taxMultiplier)) return null;
  return economy.gdp * fiscal.taxRevenueSharePct / 100 * fiscal.taxMultiplier / 12;
}

function hasFiscalBaseline(country) {
  const economy = country?.economy;
  const fiscal = economy?.fiscal;
  return fin(economy?.gdp) && economy.gdp > 0 && fin(fiscal?.taxRevenueSharePct) && fin(fiscal?.expenditureSharePct) && fin(fiscal?.taxMultiplier) && fin(fiscal?.cumulativeBalance);
}

function existingCommitments(world, countryId) {
  return (world.infrastructure?.projects || []).filter((project) => {
    if (project.scope === 'international') return (project.countryIds || []).includes(String(countryId));
    return String(project.countryId) === String(countryId);
  }).reduce((sum, project) => {
    const participant = getProjectParticipants(world, project).find((entry) => entry.countryId === String(countryId));
    const share = participant?.share ?? 1;
    if (['proposal', 'feasibility', 'approval', 'funding', 'construction', 'delayed'].includes(project.status)) {
      const method = getFinancingMethod(project.financing?.method);
      return sum + project.monthlyCost * share * (project.scope === 'international' ? 1 : method.nationalShare);
    }
    if (project.status === 'operating') return sum + project.monthlyMaintenance * share;
    return sum;
  }, 0);
}

function buildFinancing(methodId, projectContext = {}) {
  const method = getFinancingMethod(methodId);
  const financing = { method: method.id, label: method.label, nationalShare: method.nationalShare };
  if (method.id === 'regional') financing.regionalShare = 0.3;
  if (method.id === 'ppp') financing.privateShare = 0.65;
  if (method.id === 'development-loan') financing.loanShare = 1;
  if (method.id === 'foreign-investment') { financing.foreignShare = 0.6; financing.foreignOwnershipPct = 60; financing.foreignFeeRate = 0.15; }
  if (method.id === 'international-investment') { financing.externalShare = 0.6; financing.foreignOwnershipPct = 55; financing.foreignFeeRate = 0.12; }
  if (method.id === 'development-program') financing.grantShare = 0.5;
  if (method.id === 'emergency') financing.emergency = true;
  financing.description = method.description;
  return financing;
}

function findProjectRegion(world, country, options) {
  const regions = getCountryRegions(world, country.id);
  if (options.regionId) return regions.find((region) => region.id === options.regionId) || regions[0];
  if (options.regionName) return regions.find((region) => region.name === options.regionName) || regions[0];
  return regions.find((region) => region.id === 'capital') || regions[0];
}

export function startDevelopmentProject(worldState, countryId, type, options = {}) {
  const definition = DEFINITION_BY_TYPE.get(type);
  const country = worldState?.countries?.[countryId];
  if (!definition || !country) return { ok: false, reason: 'Choose a valid project and country.' };
  if (!hasFiscalBaseline(country)) return { ok: false, reason: 'A complete GDP and fiscal baseline is required to fund projects.' };
  const method = getFinancingMethod(options.financingMethod || options.financing || 'national');
  const scale = clamp(fin(Number(options.scale)) ? Number(options.scale) : 1, 0.5, 2);
  const state = ensureDevelopmentState(worldState);
  const region = findProjectRegion(worldState, country, options);
  if (!region) return { ok: false, reason: 'No regional planning zone is available for this country.' };
  const totalCost = country.economy.gdp * definition.costShare * scale;
  const months = Math.max(4, Math.round(definition.months * (0.85 + 0.15 * scale)));
  const monthlyCost = totalCost / months;
  const monthlyMaintenance = totalCost * definition.maintenanceRate / 12;
  const revenue = monthlyRevenue(country);
  const commitments = existingCommitments(worldState, countryId);
  const treasuryMonthly = method.id === 'development-loan' ? totalCost * 0.045 / 12 : monthlyCost * method.nationalShare;
  if (fin(revenue) && commitments + treasuryMonthly > revenue * 0.11) {
    return { ok: false, reason: 'This project exceeds the 11% monthly revenue funding limit.' };
  }
  const project = {
    id: `prj-${state.nextProjectId++}`,
    countryId: String(countryId),
    type,
    category: definition.category,
    scope: 'national',
    name: options.name || `${scale > 1.25 ? 'Major ' : ''}${definition.name}`,
    location: region.name,
    regionId: region.id,
    status: 'proposal',
    stageMonthsRemaining: 1,
    startedDate: worldState.clock?.date || `${options.month || '2025-01'}-01`,
    createdAtMonth: options.month || String(worldState.clock?.date || '2025-01').slice(0, 7),
    totalMonths: months,
    monthsRemaining: months,
    completionPct: 0,
    scale,
    totalCost,
    requiredInvestment: totalCost,
    monthlyCost,
    monthlyMaintenance,
    financing: buildFinancing(method.id, { country, definition }),
    outcome: definition.outcome,
    effect: round1(definition.effect * (0.65 + 0.35 * scale)),
    expectedBenefits: options.expectedBenefits || definition.expectedBenefits,
    infrastructureImpact: definition.infrastructureImpact,
    tradeCapacity: definition.tradeCapacity || 0,
    condition: 100,
    reliability: 100,
    damage: 0,
    needsRepair: false,
    completionApplied: false,
    rampApplied: 0,
    appliedEffect: 0,
    operationalMonths: 0,
    maintenancePaidTotal: 0,
    spentToDate: 0,
    delayMonthsRemaining: 0,
    stageMonthsRemaining: 1,
    programId: options.programId || null,
    history: [{ month: projectMonth(worldState, options), type: 'proposal', text: `${options.name || definition.name} proposed for ${region.name}.` }]
  };
  if (!region.projectIds.includes(project.id)) region.projectIds.push(project.id);
  if (project.financing.foreignOwnershipPct) {
    state.foreignInvestments.push({
      id: `fi-${state.nextLoanId++}`,
      projectId: project.id,
      countryId: String(countryId),
      projectName: project.name,
      ownershipPct: project.financing.foreignOwnershipPct,
      principalCommitted: totalCost * (project.financing.foreignShare || project.financing.externalShare || 0.6),
      method: method.id,
      createdMonth: project.createdAtMonth,
      status: 'active'
    });
  }
  worldState.infrastructure ||= { projects: [] };
  worldState.infrastructure.projects.push(project);
  state.history.push({ month: project.createdAtMonth, countryId: String(countryId), type: 'project-proposed', projectId: project.id, text: `${project.name} proposed in ${region.name}.` });
  return { ok: true, project, region };
}

function projectMonth(worldState, options = {}) {
  if (options.month) return options.month;
  const date = worldState?.clock?.date || '2025-01-01';
  return String(date).slice(0, 7);
}

function createLoanForProject(worldState, project, country, month) {
  const state = ensureDevelopmentState(worldState);
  const debtShare = fin(country.economy.fiscal.publicDebtSharePct) ? country.economy.fiscal.publicDebtSharePct : 50;
  const annualInterestRate = clamp(4.2 + Math.max(0, debtShare - 40) * 0.025, 4.2, 9.5);
  const termMonths = 120;
  const r = annualInterestRate / 100 / 12;
  const monthlyPayment = project.totalCost * r / (1 - Math.pow(1 + r, -termMonths));
  const loan = {
    id: `loan-${state.nextLoanId++}`,
    projectId: project.id,
    projectName: project.name,
    countryId: String(country.id),
    lender: 'International development bank',
    principal: project.totalCost,
    annualInterestRate: round1(annualInterestRate),
    termMonths,
    monthlyPayment,
    balance: project.totalCost,
    interestPaid: 0,
    principalPaid: 0,
    monthsPaid: 0,
    status: 'active',
    createdAtMonth: month
  };
  state.loans.push(loan);
  project.loanId = loan.id;
  const fiscal = country.economy.fiscal;
  if (fin(fiscal.debtStock)) fiscal.debtStock += loan.principal;
  state.history.push({ month, countryId: String(country.id), type: 'loan-created', projectId: project.id, loanId: loan.id, text: `Development loan of ${Math.round(loan.principal)} USD signed for ${project.name}.` });
  return loan;
}

function chargeForConstruction(world, project, country, amount, month) {
  const method = project.financing?.method || 'national';
  const financing = project.financing || {};
  if (method === 'development-loan') {
    const interest = project._loan ? project._loan.balance * (project._loan.annualInterestRate / 100 / 12) : amount * 0.045 / 12;
    chargeTreasury(country, interest);
    project._loanCharged = interest;
    return { treasury: interest, external: amount, loan: true };
  }
  if (method === 'ppp') {
    const govShare = amount * (financing.nationalShare) + amount * (financing.privateShare || 0.65);
    // Private partner funds construction; only government share is drawn from the treasury.
    const govOnly = project.monthlyCost * (financing.nationalShare ?? 0.35);
    chargeTreasury(country, govOnly);
    return { treasury: govOnly, external: amount - govOnly };
  }
  if (method === 'foreign-investment' || method === 'international-investment') {
    const govShare = amount * (financing.nationalShare ?? 0.4);
    chargeTreasury(country, govShare);
    return { treasury: govShare, external: amount - govShare };
  }
  if (method === 'development-program') {
    const grant = amount * (financing.grantShare || 0);
    const govShare = amount - grant;
    chargeTreasury(country, govShare);
    return { treasury: govShare, external: grant };
  }
  if (method === 'regional') {
    const national = amount * (financing.nationalShare ?? 0.7);
    const regional = amount - national;
    chargeTreasury(country, national);
    const fiscal = country.economy.fiscal;
    if (fin(fiscal.debtStock)) fiscal.debtStock += regional;
    return { treasury: national, external: regional, regionalDebt: regional };
  }
  chargeTreasury(country, amount);
  return { treasury: amount, external: 0 };
}

function advanceFinancingConstruction(world, project, month) {
  const participants = getProjectParticipants(world, project);
  let totalSpent = 0;
  for (const participant of participants) {
    const country = world.countries[participant.countryId];
    if (!country) continue;
    const amount = project.monthlyCost * participant.share;
    let result;
    if (project.scope === 'international') {
      // Shared projects are funded by direct participating-government contributions.
      chargeTreasury(country, amount);
      result = { treasury: amount, external: 0 };
    } else {
      if (project.financing?.method === 'development-loan' && !project._loan) {
        const loan = (ensureDevelopmentState(world).loans || []).find((item) => item.id === project.loanId) || null;
        if (loan) project._loan = loan;
      }
      if (project.financing?.method === 'development-loan' && !project._loan) createLoanForProject(world, project, country, month);
      result = chargeForConstruction(world, project, country, amount, month);
    }
    totalSpent += amount;
    project.spentToDate += amount;
    participant.charged = (participant.charged || 0) + (result.treasury || 0);
    const region = getRegion(world, participant.countryId, participant.regionId);
    if (region) region.investment += amount;
  }
  return totalSpent;
}

export function startRepairProject(world, parentProject, amount, months, month, cause = 'infrastructure damage') {
  const state = ensureDevelopmentState(world);
  const country = world.countries?.[parentProject.countryId];
  if (!country) return null;
  const participants = getProjectParticipants(world, parentProject);
  const lead = participants[0];
  const region = getRegion(world, parentProject.countryId, lead?.regionId || parentProject.regionId);
  const repair = {
    id: `repair-${state.nextProjectId++}`,
    countryId: parentProject.countryId,
    countryIds: parentProject.scope === 'international' ? [...(parentProject.countryIds || [])] : undefined,
    type: parentProject.type,
    category: parentProject.category || getProjectCategory(parentProject).id,
    scope: parentProject.scope === 'international' ? 'repair' : 'repair',
    name: `Emergency repair — ${parentProject.name}`,
    location: parentProject.location || region?.name || country.identity.name,
    regionId: parentProject.regionId,
    regionByCountry: parentProject.regionByCountry ? { ...parentProject.regionByCountry } : undefined,
    status: 'construction',
    monthsRemaining: Math.max(2, Math.round(months)),
    totalMonths: Math.max(2, Math.round(months)),
    stageMonthsRemaining: 0,
    startedDate: `${month}-01`,
    createdAtMonth: month,
    totalCost: amount,
    requiredInvestment: amount,
    monthlyCost: amount / Math.max(2, Math.round(months)),
    monthlyMaintenance: 0,
    financing: buildFinancing('emergency'),
    outcome: parentProject.outcome,
    effect: 0,
    expectedBenefits: `Restores damaged capacity of ${parentProject.name}.`,
    infrastructureImpact: 'Emergency restoration of damaged infrastructure.',
    tradeCapacity: 0,
    condition: 100,
    reliability: 100,
    damage: 0,
    needsRepair: false,
    completionApplied: true,
    rampApplied: 0,
    appliedEffect: 0,
    operationalMonths: 0,
    maintenancePaidTotal: 0,
    spentToDate: 0,
    delayMonthsRemaining: 0,
    completionPct: 0,
    priority: 'emergency',
    repairsProjectId: parentProject.id,
    repairAmount: parentProject.damage || 20,
    cause,
    participants: parentProject.scope === 'international'
      ? (parentProject.participants || []).map((entry) => ({ countryId: entry.countryId, share: entry.share, regionId: entry.regionId }))
      : [{ countryId: String(parentProject.countryId), share: 1, regionId: parentProject.regionId }],
    history: [{ month, type: 'repair-authorized', text: `Emergency repair authorized after ${cause}.` }]
  };
  parentProject.repairProjectId = repair.id;
  parentProject.needsRepair = true;
  parentProject.repairQueued = true;
  if (region && !region.projectIds.includes(repair.id)) region.projectIds.push(repair.id);
  world.infrastructure.projects.push(repair);
  state.history.push({ month, countryId: String(parentProject.countryId), type: 'repair-authorized', projectId: parentProject.id, repairProjectId: repair.id, text: `Emergency repair project created for ${parentProject.name}.` });
  return repair;
}

function completeRepair(world, project, month, state) {
  const parent = (world.infrastructure.projects || []).find((item) => item.id === project.repairsProjectId);
  project.status = 'completed';
  project.completionDate = `${month}-01`;
  project.completionPct = 100;
  appendProjectHistory(project, month, 'repair-completed', `Emergency repairs to ${project.name.replace(/^Emergency repair — /, '')} completed.`);
  const repaired = fin(project.repairAmount) ? project.repairAmount : 25;
  if (parent) {
    parent.damage = clamp((parent.damage || 0) - repaired, 0, 100);
    parent.condition = clamp((parent.condition || 30) + repaired * 0.9 + 12, 10, 100);
    parent.reliability = clamp((parent.reliability || 40) + repaired * 0.8, 20, 100);
    parent.needsRepair = parent.damage > 1;
    if (!parent.needsRepair) parent.disrupted = false;
    appendProjectHistory(parent, month, 'repair-completed', `Repairs restored ${Math.round(repaired)}% of damage to ${parent.name}.`);
    const seenRegions = new Set();
    for (const participant of getProjectParticipants(world, parent)) {
      const region = getRegion(world, participant.countryId, participant.regionId || parent.regionByCountry?.[participant.countryId] || parent.regionId);
      const key = `${participant.countryId}:${region?.id}`;
      if (!region || seenRegions.has(key)) continue;
      seenRegions.add(key);
      const stillDamaged = (world.infrastructure.projects || []).some((item) => {
        if (item.id === parent.id || item.status !== 'operating' || !item.needsRepair) return false;
        if (String(item.countryId) !== String(participant.countryId)) return false;
        const itemRegion = item.scope === 'international' ? (item.regionByCountry?.[participant.countryId] || item.regionId) : item.regionId;
        return itemRegion === region.id;
      });
      if (!parent.needsRepair && !stillDamaged) {
        region.damage = 0;
        region.repairNeeded = false;
      } else {
        region.damage = clamp((region.damage || 0) - repaired * 0.35, 0, 100);
        region.repairNeeded = region.damage > 1;
      }
      region.condition = clamp((region.condition || 50) + repaired * 0.3, 10, 100);
    }
  } else if (project.repairsRegionId) {
    const region = getRegion(world, project.countryId, project.repairsRegionId);
    if (region) {
      region.damage = clamp((region.damage || 0) - repaired, 0, 100);
      region.condition = clamp((region.condition || 50) + repaired * 0.8 + 6, 10, 100);
      region.repairNeeded = region.damage > 1;
    }
  }
  project.rampApplied = 0;
  project.completionApplied = true;
  state.history.push({ month, countryId: project.countryId, type: 'repair-completed', repairProjectId: project.id, text: `Emergency repair ${project.name} completed.` });
}

function applyOutcomeDelta(country, outcome, delta) {
  if (!country?.development?.policyOutcomes || !fin(delta) || Math.abs(delta) < 1e-9) return;
  const outcomes = country.development.policyOutcomes;
  outcomes[outcome] = clamp((outcomes[outcome] || 0) + delta, 0, 100);
}

function applyProjectOperatingEffect(world, project, countryId, rampApplied, condition, state) {
  const country = world.countries?.[countryId];
  if (!country) return;
  const participants = getProjectParticipants(world, project);
  const participant = participants.find((entry) => entry.countryId === String(countryId));
  const shareWeight = project.scope === 'international' ? 0.55 + (participant?.share ?? 0.5) * 0.45 : 1;
  const target = project.effect * shareWeight * rampApplied * clamp(condition / 100, 0.25, 1);
  const key = String(countryId);
  if (project.scope === 'international') {
    project.appliedEffects ||= {};
    const previous = fin(project.appliedEffects[key]) ? project.appliedEffects[key] : 0;
    applyOutcomeDelta(country, project.outcome, target - previous);
    project.appliedEffects[key] = target;
  } else {
    const previous = fin(project.appliedEffect) ? project.appliedEffect : 0;
    applyOutcomeDelta(country, project.outcome, target - previous);
    project.appliedEffect = target;
  }
}

function completeProject(world, project, country, month, state) {
  project.status = 'operating';
  project.completionDate = `${month}-01`;
  project.completionPct = 100;
  project.monthsRemaining = 0;
  project.condition = clamp(project.condition ?? 100, 20, 100);
  project.operationalMonths = 1;
  project.rampApplied = clamp(1 / RAMP_MONTHS, 0.01, 1);
  project.completionApplied = false;
  project.reliability = clamp(project.condition * 0.85 + 15, 30, 100);
  const text = project.scope === 'international'
    ? `${project.name} completed and entered joint operation.`
    : `${project.name} completed and entered operation.`;
  appendProjectHistory(project, month, 'completion', text);
  state.history.push({ month, countryId: project.countryId, type: 'project-completed', projectId: project.id, text });
  if (project.scope === 'international') {
    for (const participant of getProjectParticipants(world, project)) {
      const region = getRegion(world, participant.countryId, participant.regionId);
      if (region) { region.constructionActivity = 0; }
    }
  }
  for (const participant of getProjectParticipants(world, project)) {
    const participantCountry = world.countries[participant.countryId];
    if (!participantCountry) continue;
    if (project.scope === 'international' && !project.appliedEffects) project.appliedEffects = {};
    applyProjectOperatingEffect(world, project, participant.countryId, project.rampApplied, project.condition, state);
  }
  const leadRegion = getRegion(world, project.countryId, project.regionId);
  if (leadRegion) leadRegion.constructionActivity = Math.max(0, (leadRegion.constructionActivity || 0) - project.monthlyCost);
}

function checkInternationalHealth(world, project, month, state) {
  if (project.scope !== 'international') return true;
  const ids = project.countryIds || [project.countryId];
  let minRelation = 100;
  let sanctioned = false;
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const relation = world.countries[ids[i]]?.diplomacy?.relations?.[ids[j]];
      if (fin(relation)) minRelation = Math.min(minRelation, relation);
      const key = [String(ids[i]), String(ids[j])].sort().join(':');
      if ((world.diplomacy?.sanctions || []).some((item) => item.status === 'active' && item.key === key)) sanctioned = true;
    }
  }
  if (sanctioned || minRelation < -35) {
    project.status = 'cancelled';
    project.history.push({ month, type: 'international-failed', text: `${project.name} failed after diplomatic relations collapsed or sanctions were imposed.` });
    state.history.push({ month, countryId: project.countryId, type: 'international-failed', projectId: project.id, text: `${project.name} failed diplomatically.` });
    return false;
  }
  if (minRelation < 0) {
    project.intlTensionThisMonth = true;
    project.intlDelayMonths = (project.intlDelayMonths || 0) + 1;
    if (project.intlDelayMonth !== month) {
      project.intlDelayMonth = month;
      project.history.push({ month, type: 'international-delay', text: `${project.name} delayed as diplomatic relations between partners deteriorated.` });
      state.history.push({ month, countryId: project.countryId, type: 'international-delay', projectId: project.id, text: `${project.name} delayed by diplomatic tension.` });
    }
    if (project.intlDelayMonths >= 4) {
      project.status = 'cancelled';
      project.history.push({ month, type: 'international-failed', text: `${project.name} was abandoned after prolonged diplomatic delay.` });
      state.history.push({ month, countryId: project.countryId, type: 'international-failed', projectId: project.id, text: `${project.name} failed after prolonged diplomatic tension.` });
      return false;
    }
  }
  return true;
}

function applyOperatingMaintenance(world, project, month, state) {
  const participants = getProjectParticipants(world, project);
  let totalPaid = 0;
  let fullDue = 0;
  let avgPct = 0;
  for (const participant of participants) {
    const country = world.countries[participant.countryId];
    if (!country) continue;
    const record = maintenanceState(world, participant.countryId);
    const pct = clamp(record.budgetPct, 0, 100);
    avgPct += pct * participant.share;
    let due = project.monthlyMaintenance * participant.share;
    const method = project.financing?.method;
    if (project.scope !== 'international') {
      if (method === 'ppp') due = due * 1.25;
      else if (method === 'foreign-investment' || method === 'international-investment') {
        due = due * ((project.financing.nationalShare ?? 0.4) + (project.financing.foreignFeeRate || 0.15));
      }
    }
    fullDue += due;
    const paid = due * pct / 100;
    if (paid > 0) chargeTreasury(country, paid);
    totalPaid += paid;
    record.totalSpent += paid;
    if (pct < 99) record.shortfallMonths += 1;
    if (project.scope === 'international') {
      const region = getRegion(world, participant.countryId, participant.regionId);
      if (region) region.maintenanceRequiredMonthly = (region.maintenanceRequiredMonthly || 0) + due;
    }
  }
  project.maintenancePaidTotal += totalPaid;
  project.monthlyMaintenancePaid = totalPaid;
  project.monthlyMaintenanceDue = fullDue;
  project.maintenanceShortfall = Math.max(0, fullDue - totalPaid);
  const budgetRatio = clamp(avgPct / 100, 0, 1);
  const wear = 0.15 + (1 - budgetRatio) * 2.4 + (project.damage > 0 ? 0.25 : 0);
  const upkeep = budgetRatio * 0.22;
  project.condition = clamp((project.condition ?? 100) - wear + upkeep, 15, 100);
  const maintenancePct = budgetRatio * 100;
  project.reliability = clamp(project.condition * 0.85 + maintenancePct * 0.15, 25, 100);
  project.capacityFactor = clamp(project.condition / 100, 0.2, 1);
  project.operationalMonths += 1;
  if (project.completionApplied && project.operationalMonths >= RAMP_MONTHS + 1) project.rampApplied = 1;
  else project.rampApplied = project.completionApplied && project.legacyFull ? 1 : clamp(project.operationalMonths / RAMP_MONTHS, 0, 1);
  if (project.rampApplied >= 1) project.completionApplied = true;
  for (const participant of participants) {
    if (!world.countries[participant.countryId]) continue;
    applyProjectOperatingEffect(world, project, participant.countryId, project.rampApplied, project.condition, state);
  }
  if (avgPct < 90) {
    const record = maintenanceState(world, project.countryId);
    record.shortfallMonths += 0;
  }
}

function runLifecycleStage(world, project, country, month, state) {
  if (project.status === 'proposal') {
    project.status = 'feasibility';
    project.stageMonthsRemaining = 1;
    project.completionPct = Math.max(project.completionPct || 0, 5);
    appendProjectHistory(project, month, 'feasibility', `Feasibility assessment started for ${project.name}.`);
    return 'advanced';
  }
  if (project.status === 'feasibility') {
    project.status = 'approval';
    project.stageMonthsRemaining = 1;
    project.completionPct = Math.max(project.completionPct || 0, 10);
    appendProjectHistory(project, month, 'feasibility-complete', `Feasibility assessment completed for ${project.name}; submitted for government approval.`);
    return 'advanced';
  }
  if (project.status === 'approval') {
    project.status = 'funding';
    project.stageMonthsRemaining = 1;
    project.completionPct = Math.max(project.completionPct || 0, 15);
    project.approvedDate = `${month}-01`;
    appendProjectHistory(project, month, 'approval', `${project.name} approved by the government; budget allocation prepared.`);
    return 'advanced';
  }
  if (project.status === 'funding') {
    project.status = 'construction';
    project.stageMonthsRemaining = 0;
    project.constructionStartDate = `${month}-01`;
    project.monthsRemaining = project.totalMonths;
    project.completionPct = 15;
    appendProjectHistory(project, month, 'construction-start', `Construction began on ${project.name} in ${project.location}.`);
    if (project.financing?.method === 'development-loan') ensureLoan(world, project, country, month);
    return 'advanced';
  }
  return 'none';
}

function ensureLoan(world, project, country, month) {
  const state = ensureDevelopmentState(world);
  if (project.loanId) {
    project._loan = state.loans.find((item) => item.id === project.loanId) || null;
    if (project._loan) return project._loan;
  }
  const loan = createLoanForProject(world, project, country, month);
  project._loan = loan;
  return loan;
}

export function getProjectProgress(project) {
  const totalMonths = Math.max(1, project.totalMonths || 1);
  if (project.status === 'operating' || project.status === 'completed') return 100;
  if (['proposal'].includes(project.status)) return Math.round(project.completionPct || 0);
  if (['feasibility'].includes(project.status)) return Math.max(5, Math.round(project.completionPct || 5));
  if (['approval'].includes(project.status)) return Math.max(10, Math.round(project.completionPct || 10));
  if (['funding'].includes(project.status)) return Math.max(15, Math.round(project.completionPct || 15));
  if (project.status === 'construction' || project.status === 'delayed') {
    const elapsed = Math.max(0, totalMonths - (project.monthsRemaining ?? 0));
    return clamp(15 + 85 * (elapsed / totalMonths), 15, 100);
  }
  if (project.status === 'cancelled') return Math.round(project.completionPct || 0);
  return Math.round(project.completionPct || 0);
}

export function projectStatusLabel(project) {
  if (project.status === 'construction' && project.delayMonthsRemaining > 0) return 'Construction delayed';
  const labels = {
    proposal: 'Proposal',
    feasibility: 'Feasibility assessment',
    approval: 'Government approval',
    funding: 'Budget allocation',
    construction: 'Under construction',
    operating: 'Operating',
    completed: 'Completed',
    cancelled: 'Cancelled',
    delayed: 'Delayed',
    suspended: 'Suspended'
  };
  return labels[project.status] || String(project.status || 'Unknown');
}

function updateRegionMetrics(world, country, region, month, state) {
  const projects = (world.infrastructure?.projects || []).filter((project) => {
    if (project.status === 'cancelled' || project.status === 'completed') return false;
    if (project.scope === 'international') {
      if (!(project.countryIds || []).includes(String(country.id))) return false;
      return (project.regionByCountry?.[country.id] || project.regionId) === region.id;
    }
    if (String(project.countryId) === String(country.id)) return project.regionId === region.id;
    return false;
  });
  let effectBonus = 0;
  let transportBonus = 0;
  let capacityBonus = 0;
  let activeConstruction = 0;
  let maintenanceDue = 0;
  let damageFromProjects = 0;
  let avgProjectCondition = 0;
  let operatingCount = 0;
  for (const project of projects) {
    enrichProject(world, project, state);
    const participants = getProjectParticipants(world, project);
    const participant = participants.find((entry) => entry.countryId === String(country.id));
    const shareWeight = project.scope === 'international' ? 0.55 + (participant?.share ?? 0.5) * 0.45 : 1;
    const category = getProjectCategory(project);
    if (project.status === 'operating') {
      operatingCount += 1;
      const ramp = project.rampApplied ?? (project.completionApplied ? 1 : 0);
      const condRatio = clamp((project.condition ?? 100) / 100, 0.25, 1);
      const contribution = project.effect * shareWeight * ramp * condRatio;
      effectBonus += contribution * 0.4;
      capacityBonus += contribution * 0.6;
      if (['roads', 'rail', 'airports', 'seaports', 'public-transport', 'logistics'].includes(category.id)) transportBonus += contribution * 0.6;
      if (['telecom', 'logistics'].includes(category.id)) transportBonus += contribution * 0.2;
      maintenanceDue += project.monthlyMaintenance * (participant?.share ?? 1);
      damageFromProjects += (project.damage || 0) * 0.2;
      avgProjectCondition += project.condition ?? 100;
    } else if (['construction', 'delayed'].includes(project.status)) {
      activeConstruction += project.totalCost / Math.max(1, project.totalMonths) * participant?.share;
    }
    const projectRegion = project.scope === 'international' ? (project.regionByCountry?.[country.id] || project.regionId) : project.regionId;
    if (projectRegion === region.id && !(region.projectIds || []).includes(project.id)) {
      region.projectIds ||= [];
      region.projectIds.push(project.id);
    }
  }
  if (operatingCount) avgProjectCondition /= operatingCount;
  const pct = getMaintenanceBudgetPct(world, country.id) / 100;
  const targetCondition = operatingCount ? Math.max(region.baselineCondition, avgProjectCondition) : region.baselineCondition;
  if (pct >= 0.99) region.condition = clamp(region.condition + 0.08 + (targetCondition - region.condition) * 0.12, 12, 100);
  else region.condition = clamp(region.condition - ((1 - pct) * 1.8 + 0.09), 10, 100);
  region.damage = clamp(Math.max(0, region.damage * 0.97 + damageFromProjects * 0.06), 0, 100);
  const baselineCondition = Math.max(35, region.baselineCondition);
  const conditionFactor = clamp(0.6 + 0.4 * region.condition / baselineCondition, 0.55, 1.08);
  region.quality = round1(clamp((region.baselineQuality + effectBonus) * conditionFactor - region.damage * 0.2, 5, 100));
  region.capacity = round1(clamp((region.baselineCapacity + capacityBonus) * conditionFactor, 5, 200));
  region.accessibility = round1(clamp((region.baselineAccessibility + transportBonus * 0.8) * conditionFactor, 5, 100));
  region.connectivity = round1(clamp((region.baselineConnectivity + transportBonus) * conditionFactor, 5, 100));
  const gdp = fin(country.economy?.gdp) && country.economy.gdp > 0 ? country.economy.gdp : null;
  const investmentImpact = gdp ? Math.min(8, (region.investment / (gdp * 0.004 + 1)) * 2.5) : 0;
  region.developmentLevel = round1(clamp(region.baselineDevelopmentLevel * 0.68 + region.quality * 0.25 + investmentImpact, 5, 100));
  region.constructionActivity = activeConstruction;
  region.maintenanceRequiredMonthly = maintenanceDue;
  region.maintenanceRequirement = round1(clamp((100 - region.condition) * 0.65 + region.damage * 0.8 + (1 - pct) * 30, 0, 100));
  region.repairNeeded = projects.some((project) => project.needsRepair) || region.damage > 1;
  region.lastUpdatedMonth = month;
}

function updateCountryStats(world, country, state) {
  const regions = getCountryRegions(world, country.id);
  const projects = (world.infrastructure?.projects || []).filter((project) => {
    if (project.status !== 'operating') return false;
    return String(project.countryId) === String(country.id) || (project.countryIds || []).includes(String(country.id));
  });
  let tradeBonus = 0;
  let reliabilitySum = 0;
  let reliabilityCount = 0;
  for (const project of projects) {
    enrichProject(world, project, state);
    const participants = getProjectParticipants(world, project);
    const participant = participants.find((entry) => entry.countryId === String(country.id));
    const shareWeight = project.scope === 'international' ? 0.55 + (participant?.share ?? 0.5) * 0.45 : 1;
    const ramp = project.rampApplied ?? (project.completionApplied ? 1 : 0);
    const cond = clamp((project.condition ?? 100) / 100, 0.25, 1);
    tradeBonus += (project.tradeCapacity || 0) * shareWeight * ramp * cond;
    reliabilitySum += project.reliability ?? 100;
    reliabilityCount += 1;
  }
  if (country.trade) {
    country.trade.infrastructureMultiplier = clamp(1 + tradeBonus, 0.85, 1.7);
    country.trade.tradeCapacityBonusPct = round1(tradeBonus * 100);
  }
  country.development.capacityIndex = round1(regions.reduce((sum, region) => sum + region.quality, 0) / Math.max(1, regions.length));
  country.development.reliabilityIndex = reliabilityCount ? round1(reliabilitySum / reliabilityCount) : null;
}

function advanceLoans(world, month, state) {
  for (const loan of state.loans) {
    if (loan.status !== 'active') continue;
    const country = world.countries[loan.countryId];
    if (!country) continue;
    const r = loan.annualInterestRate / 100 / 12;
    const interest = loan.balance * r;
    const principalPart = Math.min(loan.balance, Math.max(0, loan.monthlyPayment - interest));
    const payment = Math.min(loan.monthlyPayment, loan.balance + interest);
    chargeTreasury(country, payment);
    loan.balance = Math.max(0, loan.balance - principalPart);
    loan.interestPaid += interest;
    loan.principalPaid += principalPart;
    loan.monthsPaid += 1;
    loan.lastPaymentMonth = month;
    if (loan.balance <= 0.01 || loan.monthsPaid >= loan.termMonths) {
      loan.balance = 0;
      loan.status = 'repaid';
      loan.repaidMonth = month;
      state.history.push({ month, countryId: loan.countryId, type: 'loan-repaid', projectId: loan.projectId, loanId: loan.id, text: `${loan.projectName} development loan fully repaid.` });
    }
  }
}

export function advanceDevelopmentMonth(worldState, month) {
  if (!worldState?.infrastructure || !worldState?.countries) return { advanced: false };
  const state = ensureDevelopmentState(worldState);
  if (state.lastUpdatedMonth === month) return { advanced: false, skipped: true };
  state.lastUpdatedMonth = month;
  worldState.infrastructure.projects ||= [];

  for (const project of worldState.infrastructure.projects) {
    if (['cancelled', 'completed'].includes(project.status)) continue;
    const country = worldState.countries[project.countryId];
    if (!country) continue;
    enrichProject(worldState, project, state);
    project.intlTensionThisMonth = false;
    if (project.scope === 'international' && !checkInternationalHealth(worldState, project, month, state)) continue;

    if (project.status === 'operating') {
      applyOperatingMaintenance(worldState, project, month, state);
      continue;
    }
    if (project.intlTensionThisMonth && ['proposal', 'feasibility', 'approval', 'funding'].includes(project.status)) continue;
    if (project.status === 'repair' || project.scope === 'repair') {
      // Repair projects use the construction path below and close on completion.
    }
    if (['proposal', 'feasibility', 'approval', 'funding'].includes(project.status)) {
      runLifecycleStage(worldState, project, country, month, state);
      continue;
    }
    if (['construction', 'delayed'].includes(project.status) || project.scope === 'repair') {
      const participants = getProjectParticipants(worldState, project);
      if (project.scope === 'repair') {
        advanceFinancingConstruction(worldState, project, month);
        project.monthsRemaining = Math.max(0, project.monthsRemaining - 1);
        project.completionPct = getProjectProgress(project);
        if (!project.monthsRemaining) completeRepair(worldState, project, month, state);
        continue;
      }
      if (project.intlTensionThisMonth) {
        const delayCost = project.monthlyCost * 0.5;
        for (const participant of participants) {
          const c = worldState.countries[participant.countryId];
          if (c) chargeTreasury(c, delayCost * participant.share);
        }
        project.spentToDate += delayCost;
        continue;
      }
      if (project.delayMonthsRemaining > 0) {
        project.delayMonthsRemaining -= 1;
        project.status = 'construction';
        const delayCost = project.monthlyCost * 0.5;
        for (const participant of participants) {
          const c = worldState.countries[participant.countryId];
          if (c) chargeTreasury(c, delayCost * participant.share);
        }
        project.spentToDate += delayCost;
        project.completionPct = getProjectProgress(project);
        if (project.delayMonthsRemaining > 0) appendProjectHistory(project, month, 'delay', `${project.name} remains delayed by construction complications.`);
        continue;
      }
      // Development-loan projects draw against a loan rather than the cash budget.
      if (project.financing?.method === 'development-loan' && project.scope !== 'international') {
        ensureLoan(worldState, project, country, month);
      }
      advanceFinancingConstruction(worldState, project, month);
      project.monthsRemaining = Math.max(0, project.monthsRemaining - 1);
      project.completionPct = getProjectProgress(project);
      if (!project.monthsRemaining) {
        completeProject(worldState, project, country, month, state);
        continue;
      }
      const stability = fin(country.government?.stability) ? country.government.stability : 60;
      const complicationChance = 4 + (project.scale > 1.25 ? 4 : 0) + (stability < 40 ? 5 : 0) + (project.category === 'rail' || project.category === 'seaports' ? 2 : 0);
      const roll = hash32(`${project.id}|${month}|complication`) % 100;
      if (monthsRemainingForDelay(project) && roll < complicationChance && !project.delayMonthsRemaining) {
        project.delayMonthsRemaining = 1 + (hash32(`${project.id}|${month}|delay-length`) % 2);
        project.delayed = true;
        project.complication = ['supply-chain bottleneck', 'geological or permitting complication', 'contractor capacity shortfall'][hash32(`${project.id}|${month}|complication-type`) % 3];
        appendProjectHistory(project, month, 'delay', `${project.name} delayed by ${project.complication}; completion postponed by ${project.delayMonthsRemaining} month${project.delayMonthsRemaining === 1 ? '' : 's'}.`);
        state.history.push({ month, countryId: project.countryId, type: 'project-delay', projectId: project.id, text: `${project.name} delayed: ${project.complication}.` });
      }
    }
  }

  advanceLoans(worldState, month, state);
  const countryIds = new Set([
    ...Object.keys(state.regions),
    ...Object.keys(state.maintenance),
    ...worldState.infrastructure.projects.filter((project) => !['cancelled', 'completed'].includes(project.status)).flatMap((project) => project.countryIds || [project.countryId])
  ]);
  for (const countryId of countryIds) {
    const country = worldState.countries[countryId];
    if (!country) continue;
    const regions = getCountryRegions(worldState, countryId);
    for (const region of regions) updateRegionMetrics(worldState, country, region, month, state);
    updateCountryStats(worldState, country, state);
    const record = maintenanceState(worldState, countryId);
    record.lastMonth = month;
  }
  return { advanced: true, month };
}

function monthsRemainingForDelay(project) {
  return (project.monthsRemaining || 0) > 1;
}

export function advanceDevelopmentRange(worldState, previousDate, currentDate) {
  const date = new Date(`${previousDate}T00:00:00.000Z`);
  const stop = new Date(`${currentDate}T00:00:00.000Z`);
  const updates = [];
  while (date < stop) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDate() !== 1) continue;
    updates.push(advanceDevelopmentMonth(worldState, date.toISOString().slice(0, 7)));
  }
  return updates;
}

/* ------------------------------------------------------------------ */
/* Derived infrastructure analytics                                    */
/* ------------------------------------------------------------------ */

export function getInfrastructureOverview(world, country) {
  if (!world || !country) return null;
  const state = ensureDevelopmentState(world);
  const regions = getCountryRegions(world, country.id);
  const projects = (world.infrastructure?.projects || []).filter((project) => {
    if (project.status === 'cancelled') return false;
    return String(project.countryId) === String(country.id) || (project.countryIds || []).includes(String(country.id));
  });
  const avgRegionQuality = regions.reduce((sum, region) => sum + (region.quality || 0), 0) / Math.max(1, regions.length);
  const avgRegionCondition = regions.reduce((sum, region) => sum + (region.condition || 0), 0) / Math.max(1, regions.length);
  const baseline = baselineDevelopment(country);
  const operating = projects.filter((project) => project.status === 'operating');
  const categories = INFRA_CATEGORIES.map((category) => {
    const categoryOperating = operating.filter((project) => getProjectCategory(project).id === category.id);
    const categoryProjects = projects.filter((project) => getProjectCategory(project).id === category.id);
    let bonus = 0;
    let tradeBonus = 0;
    let conditionSum = 0;
    for (const project of categoryOperating) {
      enrichProject(world, project, state);
      const participants = getProjectParticipants(world, project);
      const participant = participants.find((entry) => entry.countryId === String(country.id));
      const shareWeight = project.scope === 'international' ? 0.55 + (participant?.share ?? 0.5) * 0.45 : 1;
      const ramp = project.rampApplied ?? (project.completionApplied ? 1 : 0);
      const cond = clamp((project.condition ?? 100) / 100, 0.25, 1);
      bonus += project.effect * shareWeight * ramp * cond;
      tradeBonus += (project.tradeCapacity || 0) * shareWeight * ramp * cond;
      conditionSum += project.condition ?? 100;
    }
    const score = clamp(avgRegionQuality * 0.72 + baseline * 0.28 + bonus * 0.65, 0, 100);
    const capacity = clamp(regions.reduce((sum, r) => sum + (r.capacity || 0), 0) / Math.max(1, regions.length) * 0.55 + bonus * 0.8, 0, 200);
    const condition = categoryOperating.length ? conditionSum / categoryOperating.length : avgRegionCondition;
    return {
      ...category,
      score: round1(score),
      capacity: round1(capacity),
      condition: round1(condition),
      reliability: round1(clamp(condition * 0.85 + (categoryOperating.length ? 15 : 0), 20, 100)),
      operatingCount: categoryOperating.length,
      activeCount: categoryProjects.filter((p) => !['operating', 'completed', 'cancelled'].includes(p.status)).length,
      projectCount: categoryProjects.length,
      tradeBonus: round1(tradeBonus * 100)
    };
  });
  const compositeScore = round1(categories.reduce((sum, category) => sum + category.score, 0) / Math.max(1, categories.length));
  const activeProjects = projects.filter((project) => !['operating', 'completed', 'cancelled'].includes(project.status));
  const maintenanceMonthly = projects.filter((p) => p.status === 'operating').reduce((sum, project) => {
    const participants = getProjectParticipants(world, project);
    const participant = participants.find((entry) => entry.countryId === String(country.id));
    return sum + project.monthlyMaintenance * (participant?.share ?? 1);
  }, 0);
  return {
    countryId: String(country.id),
    baseline: round1(baseline),
    compositeScore,
    averageQuality: round1(avgRegionQuality),
    averageCondition: round1(avgRegionCondition),
    cities: regions.length,
    categories,
    projects,
    activeProjects,
    operatingProjects: operating,
    maintenanceMonthly,
    maintenanceBudgetPct: getMaintenanceBudgetPct(world, country.id),
    tradeCapacityBonusPct: round1((country.trade?.tradeCapacityBonusPct ?? 0))
  };
}

export function getInfrastructureCompositeScore(world, country) {
  if (!country) return null;
  const overview = getInfrastructureOverview(world, country);
  return overview ? overview.compositeScore : null;
}

export function getCategoryEntries(world, country, categoryIds) {
  const overview = getInfrastructureOverview(world, country);
  if (!overview) return [];
  return overview.categories.filter((category) => categoryIds.includes(category.id));
}

export function getFinancingSummary(world, countryId) {
  const state = ensureDevelopmentState(world);
  const projects = (world.infrastructure?.projects || []).filter((project) => String(project.countryId) === String(countryId) || (project.countryIds || []).includes(String(countryId)));
  const loans = state.loans.filter((loan) => String(loan.countryId) === String(countryId));
  const foreign = state.foreignInvestments.filter((item) => String(item.countryId) === String(countryId));
  const programs = state.programs.filter((program) => String(program.countryId) === String(countryId));
  const externalInvestment = projects.reduce((sum, project) => {
    const financing = project.financing || {};
    const participants = getProjectParticipants(world, project);
    const participant = participants.find((entry) => entry.countryId === String(countryId));
    const share = participant?.share ?? 1;
    const nationalShare = financing.nationalShare ?? 1;
    return sum + project.totalCost * share * Math.max(0, 1 - nationalShare);
  }, 0);
  const activeLoans = loans.filter((loan) => loan.status === 'active');
  return {
    projects,
    loans,
    activeLoans,
    loanBalance: activeLoans.reduce((sum, loan) => sum + loan.balance, 0),
    monthlyDebtService: activeLoans.reduce((sum, loan) => sum + loan.monthlyPayment, 0),
    foreignInvestments: foreign,
    externalInvestment,
    programs,
    maintenance: maintenanceState(world, countryId)
  };
}

export function getMaintenanceSummary(world, countryId) {
  const state = ensureDevelopmentState(world);
  const country = world.countries?.[countryId];
  if (!country) return null;
  const projects = (world.infrastructure?.projects || []).filter((project) => String(project.countryId) === String(countryId) || (project.countryIds || []).includes(String(countryId)));
  const operating = projects.filter((project) => project.status === 'operating');
  const record = maintenanceState(world, countryId);
  const regions = getCountryRegions(world, countryId);
  const repairProjects = projects.filter((project) => project.scope === 'repair' && !['completed', 'cancelled'].includes(project.status));
  const damaged = projects.filter((project) => project.status === 'operating' && (project.needsRepair || (project.damage || 0) > 0.5));
  const monthlyDue = operating.reduce((sum, project) => {
    const participants = getProjectParticipants(world, project);
    const participant = participants.find((entry) => entry.countryId === String(countryId));
    return sum + project.monthlyMaintenance * (participant?.share ?? 1);
  }, 0);
  const avgCondition = operating.length ? operating.reduce((sum, p) => sum + (p.condition ?? 100), 0) / operating.length : regions.reduce((sum, r) => sum + (r.condition || 0), 0) / Math.max(1, regions.length);
  const avgReliability = operating.length ? operating.reduce((sum, p) => sum + (p.reliability ?? 100), 0) / operating.length : Math.max(0, avgCondition * 0.9);
  return {
    budgetPct: clamp(record.budgetPct, 0, 100),
    totalSpent: record.totalSpent,
    shortfallMonths: record.shortfallMonths,
    monthlyDue,
    monthlyPaid: monthlyDue * clamp(record.budgetPct, 0, 100) / 100,
    backlog: Math.max(0, monthlyDue - monthlyDue * clamp(record.budgetPct, 0, 100) / 100),
    avgCondition: round1(avgCondition),
    avgReliability: round1(avgReliability),
    operatingProjects: operating,
    damagedProjects: damaged,
    repairProjects,
    regions,
    repairRequirements: buildRepairRequirements(world, countryId)
  };
}

export function buildRepairRequirements(world, countryId) {
  const projects = (world.infrastructure?.projects || []).filter((project) => String(project.countryId) === String(countryId) || (project.countryIds || []).includes(String(countryId)));
  const regions = getCountryRegions(world, countryId);
  const requirements = [];
  for (const project of projects) {
    if (project.status !== 'operating' || (!project.needsRepair && (project.damage || 0) <= 0.5)) continue;
    const repair = projects.find((item) => item.id === project.repairProjectId);
    requirements.push({
      kind: 'project',
      projectId: project.id,
      name: project.name,
      damagePct: round1(project.damage || 0),
      condition: round1(project.condition ?? 100),
      repairProjectId: repair?.id || null,
      repairStatus: repair?.status || null,
      repairProgress: repair ? getProjectProgress(repair) : 0,
      estimatedCost: repair ? repair.totalCost : project.totalCost * ((project.damage || 0) / 100) * 0.22
    });
  }
  for (const region of regions) {
    if (!region.repairNeeded && (region.damage || 0) <= 0.5) continue;
    if (requirements.some((entry) => entry.kind === 'project' && getProjectRegionIdByProject(world, entry.projectId) === region.id)) continue;
    requirements.push({
      kind: 'region',
      regionId: region.id,
      name: `${region.name} infrastructure`,
      damagePct: round1(region.damage || 0),
      condition: round1(region.condition || 0),
      repairProjectId: null,
      repairStatus: null,
      repairProgress: 0,
      estimatedCost: 0
    });
  }
  return requirements;
}

function getProjectRegionIdByProject(world, projectId) {
  const project = (world.infrastructure?.projects || []).find((item) => item.id === projectId);
  return project?.regionId || null;
}

/* ------------------------------------------------------------------ */
/* Damage and emergency repairs                                        */
/* ------------------------------------------------------------------ */

export function damageInfrastructure(world, countryId, severity = 3, month = '2025-01', cause = 'natural disaster') {
  const country = world.countries?.[countryId];
  if (!country) return null;
  const state = ensureDevelopmentState(world);
  const regions = getCountryRegions(world, countryId);
  const sev = clamp(Math.round(severity), 1, 5);
  const record = {
    id: `dmg-${state.nextDamageId++}`,
    countryId: String(countryId),
    month,
    cause,
    severity: sev,
    projects: [],
    regions: [],
    estimatedRepairCost: 0,
    eventId: null
  };
  const operating = (world.infrastructure?.projects || []).filter((project) => {
    if (String(project.countryId) !== String(countryId) || project.status !== 'operating') return false;
    if (project.scope !== 'international') return true;
    return (project.countryIds || []).includes(String(countryId));
  });
  const shuffled = [...operating].sort((a, b) => hash32(`${a.id}|${month}|${cause}`) - hash32(`${b.id}|${month}|${cause}`));
  const targets = shuffled.slice(0, Math.min(shuffled.length, 1 + Math.floor(sev / 2)));
  for (const project of targets) {
    enrichProject(world, project, state);
    const damagePct = clamp(sev * 7 + (hash32(`${project.id}|${month}|dmg`) % 12), 8, 48);
    project.damage = clamp((project.damage || 0) + damagePct, 0, 100);
    project.condition = clamp((project.condition ?? 100) - damagePct, 10, 100);
    project.reliability = clamp((project.reliability ?? 100) - damagePct * 0.8, 20, 100);
    project.needsRepair = true;
    project.disrupted = true;
    const repairCost = project.totalCost * (damagePct / 100) * 0.22;
    const repairMonths = Math.max(2, Math.round((project.totalMonths || 12) * 0.14 * (0.7 + damagePct / 80)));
    const repair = startRepairProject(world, project, repairCost, repairMonths, month, cause);
    project.damage = Math.max(project.damage, repair?.repairAmount || damagePct);
    if (repair) record.estimatedRepairCost += repairCost;
    record.projects.push({ projectId: project.id, name: project.name, damagePct: round1(damagePct), repairProjectId: repair?.id || null, repairCost });
  }
  const regionTargetIndex = hash32(`${countryId}|${month}|region`) % regions.length;
  const affectedRegions = targets.length
    ? [...new Set(targets.map((project) => project.regionId || regions[regionTargetIndex]?.id).filter(Boolean))].map((rid) => getRegion(world, countryId, rid)).filter(Boolean)
    : [regions[regionTargetIndex]];
  for (const region of affectedRegions) {
    if (!region) continue;
    const damage = clamp(sev * 5 + (hash32(`${region.id}|${month}|regiondmg`) % 8), 5, 35);
    region.damage = clamp((region.damage || 0) + damage, 0, 100);
    region.condition = clamp((region.condition || 50) - damage * 0.65, 8, 100);
    region.repairNeeded = true;
    region.quality = round1(clamp((region.quality || 50) - damage * 0.2, 5, 100));
    record.regions.push({ regionId: region.id, name: region.name, damagePct: round1(damage) });
  }
  if (!targets.length && regions[regionTargetIndex]) {
    const region = regions[regionTargetIndex];
    const emergencyCost = (fin(country.economy?.gdp) && country.economy.gdp > 0 ? country.economy.gdp : 1e9) * 0.00035 * sev;
    const repair = {
      id: `repair-${state.nextProjectId++}`,
      countryId: String(countryId),
      type: 'roads',
      category: 'roads',
      scope: 'repair',
      name: `Emergency infrastructure repair — ${region.name}`,
      location: region.name,
      regionId: region.id,
      status: 'construction',
      monthsRemaining: 2 + sev,
      totalMonths: 2 + sev,
      stageMonthsRemaining: 0,
      startedDate: `${month}-01`,
      createdAtMonth: month,
      totalCost: emergencyCost,
      requiredInvestment: emergencyCost,
      monthlyCost: emergencyCost / (2 + sev),
      monthlyMaintenance: 0,
      financing: buildFinancing('emergency'),
      outcome: 'infrastructure',
      effect: 0,
      expectedBenefits: 'Restores regional infrastructure after disaster damage.',
      infrastructureImpact: 'Emergency restoration works.',
      condition: 100, reliability: 100, damage: 0, needsRepair: false,
      completionApplied: true, rampApplied: 0, appliedEffect: 0, operationalMonths: 0,
      maintenancePaidTotal: 0, spentToDate: 0, delayMonthsRemaining: 0, completionPct: 0,
      priority: 'emergency',
      repairsRegionId: region.id,
      repairAmount: (record.regions[0]?.damagePct || 15),
      cause,
      participants: [{ countryId: String(countryId), share: 1, regionId: region.id }],
      history: [{ month, type: 'repair-authorized', text: `Emergency regional repair authorized after ${cause}.` }]
    };
    world.infrastructure.projects.push(repair);
    record.projects.push({ projectId: null, name: repair.name, damagePct: record.regions[0]?.damagePct || 15, repairProjectId: repair.id, repairCost: emergencyCost });
    record.estimatedRepairCost += emergencyCost;
  }
  const damageEvent = {
    id: `evt-dmg-${record.id}`,
    type: 'infrastructure-damage',
    name: 'Infrastructure damage',
    description: `${cause} damaged infrastructure in ${country.identity?.name || countryId}: ${record.projects.length} repair project${record.projects.length === 1 ? '' : 's'} authorized.`,
    originCountryId: String(countryId),
    month,
    expiresMonth: month,
    durationMonths: 0,
    severity: sev,
    status: 'recorded',
    source: 'infrastructure model',
    affectedCountries: [{ countryId: String(countryId), exposure: 1, outcomeFactor: 1 }],
    damage: record.projects.map((entry) => ({ ...entry })),
    regions: record.regions.map((entry) => ({ ...entry }))
  };
  world.events ||= [];
  world.events.push(damageEvent);
  record.eventId = damageEvent.id;
  state.damageRecords.push(record);
  if (state.damageRecords.length > 120) state.damageRecords.splice(0, state.damageRecords.length - 120);
  state.history.push({ month, countryId: String(countryId), type: 'infrastructure-damage', damageId: record.id, eventId: damageEvent.id, text: `${cause} damaged infrastructure; emergency repairs authorized.` });
  return record;
}

/* ------------------------------------------------------------------ */
/* International shared projects                                       */
/* ------------------------------------------------------------------ */

export function proposeInternationalProject(world, leadCountryId, partnerIds, type, options = {}, month = '2025-01') {
  const definition = INTERNATIONAL_BY_TYPE.get(type);
  const lead = world?.countries?.[leadCountryId];
  const partners = (Array.isArray(partnerIds) ? partnerIds : [partnerIds]).map(String).filter((id) => id !== String(leadCountryId) && world.countries?.[id]);
  if (!definition || !lead || !partners.length) return { ok: false, reason: 'Choose a valid international project type and partner country.' };
  const countryIds = [String(leadCountryId), ...partners];
  const minRelation = Number.isFinite(options.minRelation) ? options.minRelation : 12;
  for (const partnerId of partners) {
    const relation = lead.diplomacy?.relations?.[partnerId] ?? 0;
    if (relation < minRelation) return { ok: false, reason: `Relations with ${world.countries[partnerId].identity?.name || partnerId} must reach ${minRelation} before negotiating this project.` };
    const key = [String(leadCountryId), partnerId].sort().join(':');
    if ((world.diplomacy?.sanctions || []).some((item) => item.status === 'active' && item.key === key)) {
      return { ok: false, reason: 'Active sanctions block an international infrastructure agreement.' };
    }
    if ((world.infrastructure?.projects || []).some((project) => project.scope === 'international' && project.type === definition.type && ['proposal', 'feasibility', 'approval', 'funding', 'construction', 'operating', 'delayed'].includes(project.status) && (project.countryIds || []).includes(String(leadCountryId)) && (project.countryIds || []).includes(partnerId))) {
      return { ok: false, reason: `An active ${definition.name.toLowerCase()} already connects these countries.` };
    }
  }
  for (const id of countryIds) {
    if (!hasFiscalBaseline(world.countries[id])) return { ok: false, reason: `${world.countries[id].identity?.name || id} needs a complete GDP and fiscal baseline to participate.` };
  }
  const state = ensureDevelopmentState(world);
  const shares = countryIds.map((id) => {
    if (options.contributions && fin(options.contributions[id])) return Number(options.contributions[id]);
    return id === String(leadCountryId) ? 0.55 : 0.45 / partners.length;
  });
  const shareSum = shares.reduce((sum, value) => sum + value, 0) || 1;
  const participants = countryIds.map((id, index) => {
    const country = world.countries[id];
    const regions = getCountryRegions(world, id);
    const region = options.regions?.[id] ? regions.find((r) => r.id === options.regions[id]) || regions[0] : (regions.find((r) => r.id === 'secondary') || regions[0]);
    return { countryId: id, share: shares[index] / shareSum, regionId: region?.id || regions[0]?.id };
  });
  const combinedGdp = countryIds.reduce((sum, id) => sum + (world.countries[id].economy.gdp || 0), 0);
  const scale = clamp(fin(Number(options.scale)) ? Number(options.scale) : 1, 0.6, 2);
  const totalCost = combinedGdp * definition.costShare * scale * 0.85;
  const months = Math.round((definition.months + Math.max(0, countryIds.length - 2) * 4) * (0.9 + 0.1 * scale));
  const monthlyCost = totalCost / months;
  for (const participant of participants) {
    const country = world.countries[participant.countryId];
    const rev = monthlyRevenue(country);
    if (fin(rev) && existingCommitments(world, participant.countryId) + monthlyCost * participant.share > rev * 0.12) {
      return { ok: false, reason: `${country.identity?.name || participant.countryId} lacks budget headroom for its contribution.` };
    }
  }
  const agreementId = `dip-intl-${state.nextProjectId}`;
  const projectId = `prj-${state.nextProjectId++}`;
  let primaryAgreementId = null;
  partners.forEach((partnerId, partnerIndex) => {
    const key = [String(leadCountryId), partnerId].sort().join(':');
    const existing = (world.diplomacy.agreements || []).find((item) => item.key === key && item.type === 'infrastructure' && item.status === 'active');
    const agreement = existing || {
      id: partnerIndex === 0 ? agreementId : `${agreementId}-${partnerIndex + 1}`,
      key,
      countryIds: [String(leadCountryId), partnerId],
      type: 'infrastructure',
      name: `${definition.name} agreement`,
      status: 'active',
      signedMonth: month,
      reviewMonth: null,
      projectId
    };
    if (!existing) world.diplomacy.agreements.push(agreement);
    if (!primaryAgreementId) primaryAgreementId = agreement.id;
    world.diplomacy.history.push({
      id: `dip-${world.diplomacy.nextRecordId++}`,
      type: 'agreement-signed',
      fromId: String(leadCountryId),
      toId: partnerId,
      month,
      agreementType: 'infrastructure',
      agreementId: agreement.id,
      projectId,
      projectName: definition.name,
      countryIds: [String(leadCountryId), partnerId]
    });
    world.diplomacy.history.splice(0, Math.max(0, world.diplomacy.history.length - 200));
    const current = lead.diplomacy.relations[partnerId] ?? 0;
    setDiplomaticRelation(world, leadCountryId, partnerId, current + 4);
  });
  const effectiveAgreementId = primaryAgreementId || agreementId;
  lead.diplomacy.reputation = clamp((lead.diplomacy.reputation ?? 50) + 1, 0, 100);
  for (const partnerId of partners) {
    const other = world.countries[partnerId];
    if (other) other.diplomacy.reputation = clamp((other.diplomacy.reputation ?? 50) + 1, 0, 100);
  }
  const project = {
    id: projectId,
    countryId: String(leadCountryId),
    countryIds,
    scope: 'international',
    type: type,
    category: definition.category,
    name: options.name || definition.name,
    location: countryIds.map((id) => world.countries[id].identity?.name || id).join(' ↔ '),
    regionId: participants[0].regionId,
    regionByCountry: Object.fromEntries(participants.map((p) => [p.countryId, p.regionId])),
    participants,
    contributions: Object.fromEntries(participants.map((p) => [p.countryId, p.share])),
    status: 'proposal',
    stageMonthsRemaining: 1,
    startedDate: world.clock?.date || `${month}-01`,
    createdAtMonth: month,
    totalMonths: months,
    monthsRemaining: months,
    completionPct: 0,
    scale,
    totalCost,
    requiredInvestment: totalCost,
    monthlyCost,
    monthlyMaintenance: totalCost * 0.016 / 12,
    financing: { method: 'international', label: 'Participating governments', nationalShare: 1, description: 'Shared financing by participating governments under a diplomatic infrastructure agreement.', agreementId: effectiveAgreementId, contributions: Object.fromEntries(participants.map((p) => [p.countryId, p.share])) },
    outcome: definition.category === 'electricity' || definition.category === 'energy' ? 'energyCapacity' : definition.category === 'seaports' ? 'infrastructure' : 'infrastructure',
    effect: round1(definition.effect * (0.8 + 0.2 * scale)),
    expectedBenefits: definition.description,
    infrastructureImpact: `Shared ${definition.name.toLowerCase()} connecting participating countries.`,
    tradeCapacity: definition.tradeCapacity || 0,
    condition: 100,
    reliability: 100,
    damage: 0,
    needsRepair: false,
    completionApplied: false,
    rampApplied: 0,
    appliedEffect: 0,
    appliedEffects: Object.fromEntries(countryIds.map((id) => [id, 0])),
    operationalMonths: 0,
    maintenancePaidTotal: 0,
    spentToDate: 0,
    delayMonthsRemaining: 0,
    agreementId: effectiveAgreementId,
    history: [{ month, type: 'proposal', text: `${definition.name} proposed by ${lead.identity?.name || leadCountryId} with ${partners.map((id) => world.countries[id].identity?.name || id).join(', ')}.` }]
  };
  world.infrastructure ||= { projects: [] };
  world.infrastructure.projects.push(project);
  for (const participant of participants) {
    const region = getRegion(world, participant.countryId, participant.regionId);
    if (region && !region.projectIds.includes(project.id)) region.projectIds.push(project.id);
  }
  state.history.push({ month, countryId: String(leadCountryId), type: 'international-proposed', projectId: project.id, agreementId: effectiveAgreementId, countryIds: [...countryIds], text: `${definition.name} agreed with ${partners.length} partner${partners.length === 1 ? '' : 's'}.` });
  return { ok: true, project, agreementId: effectiveAgreementId };
}

/* ------------------------------------------------------------------ */
/* National development programs                                       */
/* ------------------------------------------------------------------ */

const PROGRAM_PROJECT_BY_REGION = {
  capital: ['transit', 'telecom', 'logistics', 'power'],
  secondary: ['industrial', 'rail', 'highway', 'powerplant'],
  rural: ['roads', 'water', 'highway', 'power']
};

export function launchDevelopmentProgram(world, countryId, options = {}) {
  const country = world?.countries?.[countryId];
  if (!country) return { ok: false, reason: 'Choose a valid country.' };
  if (!hasFiscalBaseline(country)) return { ok: false, reason: 'A complete GDP and fiscal baseline is required to launch a development program.' };
  const state = ensureDevelopmentState(world);
  const regions = [...getCountryRegions(world, countryId)].sort((a, b) => (a.developmentLevel || 0) - (b.developmentLevel || 0));
  const avgDevelopment = regions.reduce((sum, region) => sum + (region.developmentLevel || 0), 0) / Math.max(1, regions.length);
  const maxProjects = Math.max(1, Number(options.maxProjects) || 3);
  const minimumTargets = Math.min(2, maxProjects, regions.length);
  const underdeveloped = regions.filter((region) => (region.developmentLevel || 0) <= avgDevelopment - 1 || region.type === 'rural').slice(0, maxProjects);
  const targets = [...underdeveloped];
  if (targets.length < minimumTargets) {
    for (const region of regions) {
      if (targets.length >= minimumTargets) break;
      if (!targets.some((item) => item.id === region.id)) targets.push(region);
    }
  }
  if (!targets.length) targets.push(...regions.slice(0, Math.min(regions.length, maxProjects)));
  const month = options.month || String(world.clock?.date || '2025-01').slice(0, 7);
  const created = [];
  const programId = `prog-${state.nextProgramId}`;
  const usedTypes = new Set((world.infrastructure?.projects || []).filter((p) => p.countryId === String(countryId) && !['operating', 'completed', 'cancelled'].includes(p.status)).map((p) => p.type));
  for (const region of targets) {
    const candidates = PROGRAM_PROJECT_BY_REGION[region.type] || PROGRAM_PROJECT_BY_REGION.rural;
    const type = candidates.find((item) => !usedTypes.has(item)) || candidates[hash32(`${countryId}|${region.id}|${month}`) % candidates.length];
    usedTypes.add(type);
    const result = startDevelopmentProject(world, countryId, type, {
      month,
      regionId: region.id,
      financingMethod: options.financingMethod || 'development-program',
      scale: options.scale || 0.7,
      programId,
      name: `${region.name} ${getProjectDefinition(type)?.name || 'development project'}`
    });
    if (result.ok) created.push(result.project);
  }
  if (!created.length) return { ok: false, reason: 'No projects could be funded under the current budget ceiling for this program.' };
  state.nextProgramId += 1;
  const program = {
    id: programId,
    countryId: String(countryId),
    name: options.name || `National Development Program — ${country.identity?.name || countryId}`,
    month,
    createdAtMonth: month,
    regionIds: [...new Set(created.map((project) => project.regionId))],
    projectIds: created.map((project) => project.id),
    investment: created.reduce((sum, project) => sum + project.totalCost, 0),
    status: 'active',
    description: 'Targeted investment in underdeveloped regions through multiple construction projects.'
  };
  state.programs.push(program);
  state.history.push({ month, countryId: String(countryId), type: 'program-launched', programId, projectIds: program.projectIds, text: `${program.name} launched with ${created.length} projects.` });
  return { ok: true, program, projects: created };
}

/* ------------------------------------------------------------------ */
/* AI development planning                                             */
/* ------------------------------------------------------------------ */

export function planDevelopmentAI(world, country, month) {
  if (!country || !hasFiscalBaseline(country)) return null;
  const state = ensureDevelopmentState(world);
  const active = (world.infrastructure?.projects || []).filter((project) => {
    if (project.status === 'cancelled' || project.status === 'completed') return false;
    return String(project.countryId) === String(country.id) || (project.countryIds || []).includes(String(country.id));
  });
  const ownActive = active.filter((project) => !['operating'].includes(project.status));
  const gdp = country.economy.gdp;
  const maxActive = gdp > 5e11 ? 3 : gdp > 1e11 ? 2 : 1;
  // Repair needs take priority over new construction.
  const damaged = (world.infrastructure?.projects || []).find((project) => String(project.countryId) === String(country.id) && project.status === 'operating' && project.needsRepair && !ownActive.some((item) => item.repairsProjectId === project.id));
  if (damaged && !damaged.repairProjectId) {
    const repairCost = damaged.totalCost * ((damaged.damage || 20) / 100) * 0.22;
    const repair = startRepairProject(world, damaged, repairCost, Math.max(2, Math.round((damaged.totalMonths || 12) * 0.15)), month, 'AI emergency assessment');
    if (repair) return { action: 'emergency repair', reason: `Repair ${damaged.name} after recorded infrastructure damage.`, detail: { projectId: damaged.id, repairProjectId: repair.id, category: damaged.category } };
  }
  if (ownActive.length >= maxActive) return null;
  if (ownActive.length > 0 && hash32(`${country.id}|${month}|dev-extra`) % 100 >= 22) return null;
  if (!ownActive.length && hash32(`${country.id}|${month}|dev-start`) % 100 >= 55) return null;

  const overview = getInfrastructureOverview(world, country);
  const categories = overview ? overview.categories : [];
  const scoreByCategory = new Map(categories.map((category) => [category.id, category.score]));
  const regions = getCountryRegions(world, country.id);
  const neediestRegion = [...regions].sort((a, b) => (a.developmentLevel || 0) - (b.developmentLevel || 0) || String(a.id).localeCompare(String(b.id)))[0];
  const existingActiveTypes = new Set(active.filter((project) => String(project.countryId) === String(country.id)).map((project) => project.type));
  const growth = fin(country.economy.growth) ? country.economy.growth : 0;
  const unemployment = fin(country.economy.unemployment) ? country.economy.unemployment : 5;
  const tradeOpenness = fin(country.trade?.merchandiseExports) && fin(country.economy.gdp) && country.economy.gdp > 0
    ? (country.trade.merchandiseExports + (country.trade.merchandiseImports || 0)) / country.economy.gdp : 0.4;
  const urban = fin(country.population?.urbanization) ? country.population.urbanization : 55;
  const debt = fin(country.economy.fiscal.publicDebtSharePct) ? country.economy.fiscal.publicDebtSharePct : 45;
  const population = fin(country.population?.total) ? country.population.total : 0;

  const priorities = [];
  const add = (type, weight, reason) => {
    if (existingActiveTypes.has(type)) return;
    const definition = getProjectDefinition(type);
    if (!definition) return;
    const score = (100 - (scoreByCategory.get(definition.category) ?? 50)) * weight;
    priorities.push({ type, weight, score, reason });
  };
  add('water', 0.42, 'Water and health infrastructure scores below the national average.');
  add('power', 0.35, 'Electricity network capacity constrains industrial productivity.');
  add('powerplant', 0.28, 'Energy generation capacity needs expansion.');
  add('telecom', 0.34, 'Telecommunications capacity lags economic demand.');
  add('roads', 0.36, 'Road connectivity is a priority for regional access.');
  add('rail', 0.28 + (tradeOpenness > 0.55 ? 0.25 : 0), 'Rail efficiency is a development priority.');
  add('seaport', 0.22 + (tradeOpenness > 0.5 ? 0.45 : 0), 'Trade activity creates demand for port capacity.');
  add('airport', 0.2 + (tradeOpenness > 0.7 ? 0.25 : 0), 'International connectivity supports trade and services.');
  add('logistics', 0.24 + (tradeOpenness > 0.5 ? 0.22 : 0), 'Logistics capacity is a trade bottleneck.');
  add('industrial', 0.25 + (unemployment > 8 ? 0.35 : 0), 'Industrial zones can expand production and employment.');
  add('transit', 0.2 + (urban > 60 ? 0.35 : 0), 'Urbanisation increases demand for public transport.');
  add('highway', 0.22 + (growth > 3 ? 0.15 : 0), 'Highway corridors support interregional growth.');
  add('hospital', 0.22 + (population > 5e7 ? 0.1 : 0), 'Population needs require health infrastructure.');
  add('university', 0.2, 'Human capital development remains a national priority.');
  add('research', 0.18 + (country.economy.fiscal.ministryShares.science || 0) * 0.4, 'Science spending supports a research and technology centre.');
  for (const item of priorities) {
    const countryBias = ((hash32(`${country.id}|${item.type}|preference`) % 101) / 100 - 0.5) * 12;
    const monthJitter = (hash32(`${country.id}|${month}|${item.type}`) % 13) * 0.55;
    item.score += countryBias + monthJitter;
  }
  priorities.sort((a, b) => b.score - a.score || a.type.localeCompare(b.type));
  const choice = priorities[0];
  if (!choice) return null;
  let financingMethod = 'national';
  if (debt > 75 || (fin(country.economy.fiscal.monthlyBalance) && country.economy.fiscal.monthlyBalance < 0)) {
    financingMethod = ['ppp', 'development-loan', 'development-program', 'foreign-investment'][hash32(`${country.id}|${month}|fin`) % 4];
  } else if (neediestRegion?.type === 'rural' || neediestRegion?.type === 'secondary') {
    financingMethod = hash32(`${country.id}|${month}|fin2`) % 3 === 0 ? 'regional' : 'national';
  } else {
    financingMethod = ['national', 'national', 'ppp'][hash32(`${country.id}|${month}|fin3`) % 3];
  }
  let result = startDevelopmentProject(world, country.id, choice.type, {
    month,
    regionId: neediestRegion?.id,
    financingMethod,
    scale: debt > 80 ? 0.7 : population > 1e8 ? 1 : 0.85
  });
  if (!result.ok) {
    // Try a cheaper financing option before deferring.
    result = startDevelopmentProject(world, country.id, choice.type, { month, regionId: neediestRegion?.id, financingMethod: 'development-program', scale: 0.6 });
  }
  if (!result.ok) return null;
  return {
    action: `launch ${result.project.name}`,
    reason: `${choice.reason} Selected ${neediestRegion?.name || 'priority region'} with ${financingMethod} financing.`,
    detail: { projectId: result.project.id, type: choice.type, category: result.project.category, financing: financingMethod, regionId: result.project.regionId }
  };
}

export function planInternationalProjectAI(world, country, month) {
  if (!country || hash32(`${country.id}|${month}|intl`) % 100 >= 8) return null;
  if (!hasFiscalBaseline(country)) return null;
  const candidates = Object.values(world.countries)
    .filter((other) => other.id !== country.id && hasFiscalBaseline(other))
    .map((other) => ({
      other,
      relation: country.diplomacy?.relations?.[other.id] ?? 0,
      sameRegion: country.identity?.region && country.identity.region === other.identity?.region
    }))
    .filter((entry) => entry.relation >= 38)
    .filter((entry) => String(country.id) < String(entry.other.id))
    .filter((entry) => !(world.infrastructure?.projects || []).some((project) => project.scope === 'international' && ['proposal', 'feasibility', 'approval', 'funding', 'construction', 'operating', 'delayed'].includes(project.status) && (project.countryIds || []).includes(String(country.id)) && (project.countryIds || []).includes(String(entry.other.id))))
    .sort((a, b) => Number(b.sameRegion) - Number(a.sameRegion) || b.relation - a.relation || String(a.other.id).localeCompare(String(b.other.id)));
  if (!candidates.length) return null;
  const partner = candidates[0].other;
  const typeCandidates = ['rail', 'highway', 'power-line', 'pipeline', 'port-corridor', 'corridor'];
  const type = typeCandidates[hash32(`${country.id}|${partner.id}|${month}|intl-type`) % typeCandidates.length];
  const result = proposeInternationalProject(world, country.id, [partner.id], type, {}, month);
  if (!result.ok) return null;
  return {
    action: `negotiate ${result.project.name}`,
    reason: `Strong relations with ${partner.identity?.name || partner.id} support a shared infrastructure agreement.`,
    detail: { projectId: result.project.id, agreementId: result.agreementId, type, partnerId: partner.id }
  };
}
