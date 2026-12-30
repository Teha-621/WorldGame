import {
  ENVIRONMENT_PROGRAMS, HEALTH_PROGRAMS, EDUCATION_PROGRAMS, MIGRATION_PROGRAMS,
  TOURISM_PROGRAMS, MEDIA_PROGRAMS, MEDIA_POLICIES, JUDICIARY_REFORMS, CULTURE_PROGRAMS,
  REGIONAL_PROGRAM_OPTIONS, AID_ACTIONS, HEALTH_EMERGENCY_TYPES, HEALTH_EMERGENCY_ACTIONS,
  SCIENCE_CATEGORIES, SCIENCE_CATEGORY_BY_ID, CLIMATE_AGREEMENTS
} from './statecraft-data.js?v=1';
import {
  clamp, round, seeded, hash32, monthIndex, addMonths, currentMonth,
  resolveCountry, countryName, countryIso3, countryRegion, getCountryProfile
} from './statecraft-utils.js?v=2';
import { chargeTreasury } from './economy.js?v=15';
import {
  ensureStatecraft, ensureExpansionState, getAuthority, pushMinisterDecision,
  createProposal, decideProposal
} from './statecraft-governance.js?v=3';
import { getCountryRegions, getRegion, startDevelopmentProject, damageInfrastructure } from './development.js?v=3';
import { ensureEnergyState } from './statecraft-economy.js?v=3';

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const CATALOGUES = Object.freeze({
  environment: { list: ENVIRONMENT_PROGRAMS, ministry: 'environment', domain: 'environment', label: 'Environment programme' },
  health: { list: HEALTH_PROGRAMS, ministry: 'health', domain: 'healthcare', label: 'Health programme' },
  education: { list: EDUCATION_PROGRAMS, ministry: 'education', domain: 'education', label: 'Education programme' },
  migration: { list: MIGRATION_PROGRAMS, ministry: 'migration', domain: 'migration', label: 'Migration programme' },
  tourism: { list: TOURISM_PROGRAMS, ministry: 'tourism', domain: 'tourism', label: 'Tourism programme' },
  media: { list: MEDIA_PROGRAMS, ministry: 'culture', domain: 'media', label: 'Media programme' },
  judiciary: { list: JUDICIARY_REFORMS, ministry: 'justice', domain: 'judiciary', label: 'Justice reform' },
  culture: { list: CULTURE_PROGRAMS, ministry: 'culture', domain: 'culture', label: 'Culture programme' }
});

const PROGRAM_BY_DOMAIN = Object.freeze({
  environment: Object.freeze(Object.fromEntries(ENVIRONMENT_PROGRAMS.map((p) => [p.id, p]))),
  health: Object.freeze(Object.fromEntries(HEALTH_PROGRAMS.map((p) => [p.id, p]))),
  education: Object.freeze(Object.fromEntries(EDUCATION_PROGRAMS.map((p) => [p.id, p]))),
  migration: Object.freeze(Object.fromEntries(MIGRATION_PROGRAMS.map((p) => [p.id, p]))),
  tourism: Object.freeze(Object.fromEntries(TOURISM_PROGRAMS.map((p) => [p.id, p]))),
  media: Object.freeze(Object.fromEntries(MEDIA_PROGRAMS.map((p) => [p.id, p]))),
  judiciary: Object.freeze(Object.fromEntries(JUDICIARY_REFORMS.map((p) => [p.id, p]))),
  culture: Object.freeze(Object.fromEntries(CULTURE_PROGRAMS.map((p) => [p.id, p])))
});

const MEDIA_POLICY_BY_ID = Object.freeze(Object.fromEntries(MEDIA_POLICIES.map((p) => [p.id, p])));
const REGIONAL_OPTION_BY_ID = Object.freeze(Object.fromEntries(REGIONAL_PROGRAM_OPTIONS.map((o) => [o.id, o])));
const AID_ACTION_BY_ID = Object.freeze(Object.fromEntries(AID_ACTIONS.map((a) => [a.id, a])));
const HEALTH_EMERGENCY_TYPE_BY_ID = Object.freeze(Object.fromEntries(HEALTH_EMERGENCY_TYPES.map((t) => [t.id, t])));
const HEALTH_EMERGENCY_ACTION_BY_ID = Object.freeze(Object.fromEntries(HEALTH_EMERGENCY_ACTIONS.map((a) => [a.id, a])));
const CLIMATE_AGREEMENT_BY_ID = Object.freeze(Object.fromEntries(CLIMATE_AGREEMENTS.map((a) => [a.id, a])));

export const VISA_POLICIES = Object.freeze([
  { id: 'open', label: 'Open visa regime', description: 'Visa-free or simple e-visa access for most visitors; raises arrivals but requires border capacity.', visaOpenness: 12, approval: 0.6 },
  { id: 'facilitated', label: 'Facilitated entry', description: 'Streamlined e-visa and trusted-traveller lanes for major markets.', visaOpenness: 6, approval: 0.4 },
  { id: 'standard', label: 'Standard visa requirements', description: 'Current baseline entry requirements.', visaOpenness: 0, approval: 0 },
  { id: 'restricted', label: 'Restricted entry', description: 'Tighter screening and fewer visas; lowers arrivals and exchanges.', visaOpenness: -12, approval: 0.1 }
]);
const VISA_POLICY_BY_ID = Object.freeze(Object.fromEntries(VISA_POLICIES.map((p) => [p.id, p])));

export const CLIMATE_EVENT_TYPES = Object.freeze([
  { id: 'drought', label: 'Drought', waterStress: 13, pollution: 0, resilience: -5, growth: -0.35, severity: 2 },
  { id: 'flood', label: 'Flooding', waterStress: 4, pollution: 4, resilience: -4, growth: -0.45, severity: 2 },
  { id: 'heatwave', label: 'Extreme heatwave', waterStress: 8, pollution: 2, resilience: -3, growth: -0.3, severity: 2 },
  { id: 'wildfire', label: 'Wildfire', waterStress: 5, pollution: 13, resilience: -6, growth: -0.4, severity: 3 },
  { id: 'storm', label: 'Severe storm', waterStress: 3, pollution: 2, resilience: -5, growth: -0.5, severity: 3 }
]);
const CLIMATE_EVENT_BY_ID = Object.freeze(Object.fromEntries(CLIMATE_EVENT_TYPES.map((e) => [e.id, e])));

function bumpGrowth(country, delta) {
  if (!country?.economy || !Number.isFinite(country.economy.growth)) return;
  country.economy.growth = clamp(round(country.economy.growth + delta, 3), -30, 30);
}

function bumpInflation(country, delta) {
  if (!country?.economy || !Number.isFinite(country.economy.inflation)) return;
  country.economy.inflation = clamp(round(country.economy.inflation + delta, 3), 0.1, 120);
}

function bumpApproval(country, delta) {
  if (!country?.government) return;
  country.government.approval = clamp(round((country.government.approval ?? 50) + delta, 2), 0, 100);
}

function bumpStability(country, delta) {
  if (!country?.government) return;
  country.government.stability = clamp(round((country.government.stability ?? 50) + delta, 2), 0, 100);
}

function bumpReputation(country, delta) {
  if (country?.diplomacy) country.diplomacy.reputation = clamp(round((country.diplomacy.reputation ?? 50) + delta, 2), 0, 100);
}

function relationBetween(world, a, b) {
  const direct = world.countries?.[String(a)]?.diplomacy?.relations?.[String(b)];
  if (Number.isFinite(direct)) return direct;
  const reverse = world.countries?.[String(b)]?.diplomacy?.relations?.[String(a)];
  return Number.isFinite(reverse) ? reverse : 0;
}

function bumpRelation(world, a, b, delta) {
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

function addHistory(obj, entry, cap = 24) {
  obj.history ||= [];
  obj.history.unshift({ id: `h-${hash32(JSON.stringify([entry.month, entry.type, entry.title, obj.history.length, obj.history[0]?.id || ''])).toString(36)}`, ...entry });
  if (obj.history.length > cap) obj.history.length = cap;
}

function clampField(obj, key, delta, min = 0, max = 100) {
  if (!Number.isFinite(delta)) return;
  obj[key] = round(clamp((Number.isFinite(obj[key]) ? obj[key] : 50) + delta, min, max), 2);
}

export function formatUsdShort(value) {
  const n = Math.abs(Number(value) || 0);
  if (n >= 1e12) return `$${round(n / 1e12, 2)}T`;
  if (n >= 1e9) return `$${round(n / 1e9, 2)}B`;
  if (n >= 1e6) return `$${round(n / 1e6, 1)}M`;
  if (n >= 1e3) return `$${round(n / 1e3, 1)}K`;
  return `$${round(n, 0)}`;
}

export function programCost(country, program) {
  const gdp = Math.max(0, Number(country?.economy?.gdp) || getCountryProfile(country).gdp || 0);
  if (program?.project) return 0;
  return round(clamp(gdp * (program?.costShareGdp || 0.0005), 2e6, Math.max(2e6, gdp * 0.035)), 0);
}

function programAnalysis(country, program) {
  return `${program.description} Expected duration: ${program.months} months. ${program.project ? 'Construction is delivered through the existing national infrastructure pipeline, which funds the national share from the development budget.' : `The estimated direct fiscal cost is ${formatUsdShort(programCost(country, program))}.`}`;
}

/* ------------------------------------------------------------------ */
/* State initialisation                                                */
/* ------------------------------------------------------------------ */

function initEnvironment(country, profile) {
  const baseEmissions = round(clamp((profile.highIncome ? 54 : profile.lowerMiddle ? 40 : 26) + profile.industry * 0.18 + profile.resourceRents * 0.35 - profile.researchCapacity * 0.08, 12, 88), 1);
  const pollution = round(clamp(45 - profile.researchCapacity * 0.22 + profile.industry * 0.28 + (profile.energyMix.coal || 0) * 0.2, 10, 86), 1);
  const resilience = round(clamp(100 - profile.climateRisk * 0.62 - profile.waterStress * 0.2 + profile.infrastructure * 0.12, 12, 88), 1);
  return {
    waterStress: profile.waterStress,
    pollutionIndex: pollution,
    emissionsIndex: baseEmissions,
    biodiversityIndex: round(clamp(74 - pollution * 0.28 - profile.waterStress * 0.12 + seeded(`${country.id}|bio`, -7, 7), 12, 92), 1),
    climateRiskIndex: profile.climateRisk,
    climateResilience: resilience,
    disasterPreparedness: round(clamp(38 + profile.infrastructure * 0.32 - profile.climateRisk * 0.16 + seeded(`${country.id}|prep`, -5, 5), 12, 88), 1),
    restorationIndex: round(clamp(48 + seeded(`${country.id}|restore`, -12, 15), 15, 85), 1),
    agricultureResilience: round(clamp(100 - profile.waterStress * 0.45 - profile.climateRisk * 0.25 + (profile.sectorStructure.agricultureShare * 2), 10, 90), 1),
    wasteManagementIndex: round(clamp(30 + profile.infrastructure * 0.3 + (profile.highIncome ? 12 : 0), 10, 90), 1),
    renewableSharePct: round((profile.energyMix.hydro || 0) + (profile.energyMix.solar || 0) + (profile.energyMix.wind || 0) + (profile.energyMix.other || 0), 1),
    baselineEmissionsIndex: baseEmissions,
    activeEvents: [],
    programs: [],
    history: [],
    lastUpdatedMonth: null
  };
}

function initHealthcare(country, profile) {
  const pop = Math.max(0, profile.population || Number(country.population?.total) || 0);
  const base = profile.healthcare > 0 ? profile.healthcare : (profile.highIncome ? 58 : profile.lowerMiddle ? 42 : 28);
  const hospitals = Math.round(clamp((pop / 220000) * (0.45 + base / 120), 8, 28000));
  const workforce = round(clamp(base * 0.9 + (profile.highIncome ? 12 : 0) + seeded(`${country.id}|healthwork`, -5, 5), 10, 95), 1);
  return {
    capacity: base,
    access: round(clamp(base * 0.88 + (profile.highIncome ? 10 : 0) - (profile.lowIncome ? 8 : 0) + seeded(`${country.id}|healthaccess`, -4, 4), 8, 96), 1),
    quality: round(clamp(base * 0.92 + profile.researchCapacity * 0.1 + seeded(`${country.id}|healthquality`, -4, 4), 8, 96), 1),
    prevention: round(clamp(base * 0.78 + (profile.highIncome ? 9 : 0), 8, 94), 1),
    preparedness: round(clamp(38 + base * 0.36 + profile.infrastructure * 0.1, 12, 92), 1),
    hospitals,
    workforce,
    baselineCapacity: base,
    emergencyPreparedness: 55,
    emergencies: [],
    programs: [],
    history: [],
    lastUpdatedMonth: null
  };
}

function initEducation(country, profile) {
  const base = profile.education > 0 ? profile.education : (profile.highIncome ? 62 : profile.lowerMiddle ? 46 : 32);
  const enrollment = round(clamp(48 + base * 0.48 + (profile.highIncome ? 5 : 0), 25, 99), 1);
  const literacy = round(clamp(52 + base * 0.45, 35, 99.5), 1);
  return {
    quality: base,
    access: round(clamp(base * 0.9 + (profile.highIncome ? 8 : 0) - (profile.lowIncome ? 6 : 0), 8, 96), 1),
    enrollmentPct: enrollment,
    literacyPct: literacy,
    vocationalPct: round(clamp(18 + profile.industry * 0.35 + seeded(`${country.id}|voc`, -4, 5), 8, 76), 1),
    higherEducationPct: round(clamp(12 + base * 0.42 + (profile.highIncome ? 14 : 0), 5, 85), 1),
    researchOutput: round(clamp(profile.researchCapacity * 0.75 + base * 0.2, 5, 96), 1),
    teacherSupply: round(clamp(base * 0.85 + seeded(`${country.id}|teacher`, -5, 6), 10, 94), 1),
    satisfaction: round(clamp(base * 0.8 + seeded(`${country.id}|edusat`, -6, 6), 12, 92), 1),
    digitalIndex: round(clamp(20 + profile.infrastructure * 0.45 + (profile.highIncome ? 14 : 0), 8, 92), 1),
    workforceQuality: round(clamp(base * 0.82 + 6, 10, 94), 1),
    schools: Math.round(clamp((profile.population || 1e6) / 4200 * (0.5 + base / 160), 60, 900000)),
    baselineQuality: base,
    programs: [],
    history: [],
    lastUpdatedMonth: null
  };
}

function initMigration(country, profile) {
  const pop = Math.max(0, profile.population || 0);
  const stockShare = clamp((profile.highIncome ? 0.12 : profile.lowerMiddle ? 0.055 : 0.035) + seeded(`${country.id}|migstock`, -0.015, 0.03), 0.012, 0.42);
  const migrants = Math.round(pop * stockShare);
  const backlog = Math.round((profile.lowerMiddle ? 14000 : profile.highIncome ? 26000 : 6000) * (0.4 + seeded(`${country.id}|backlog`, 0, 1.6)));
  const baseline = round(clamp(42 + (profile.highIncome ? 12 : 0) + profile.judicialIndependence * 0.12 - seeded(`${country.id}|miginteg`, -6, 6), 15, 88), 1);
  return {
    migrants,
    migrantStockSharePct: round(stockShare * 100, 2),
    asylumBacklog: backlog,
    integrationIndex: baseline,
    borderCapacity: round(clamp(40 + profile.infrastructure * 0.25 + (profile.highIncome ? 8 : 0), 15, 90), 1),
    receptionCapacity: round(clamp(36 + profile.infrastructure * 0.22 + profile.healthcare * 0.12, 12, 88), 1),
    humanitarianScore: round(clamp(38 + profile.softPower * 0.22 + profile.mediaFreedom * 0.1, 15, 90), 1),
    laborMigration: round(clamp(32 + profile.industry * 0.3 + seeded(`${country.id}|labormig`, -5, 8), 10, 88), 1),
    workforceContribution: round(clamp(2 + stockShare * 22, 1, 18), 2),
    remittanceInflowUsdBn: round(Math.max(0.1, (profile.gdp * stockShare * 0.42) / 1e9), 2),
    crisis: null,
    programs: [],
    history: [],
    lastUpdatedMonth: null
  };
}

function initScience(country, profile) {
  const categories = {};
  for (const cat of SCIENCE_CATEGORIES) {
    const affinity = {
      ai: profile.researchCapacity * 0.9 + (profile.techCompanies?.length || 2) * 2,
      medicine: profile.researchCapacity * 0.55 + profile.healthcare * 0.4,
      agriculture: profile.researchCapacity * 0.5 + profile.sectorStructure.agricultureShare * 1.5 + 18,
      energy: profile.researchCapacity * 0.55 + (profile.energyMix.nuclear || 0) * 0.8 + (profile.energyMix.solar || 0) * 0.8 + (profile.energyMix.wind || 0) * 0.8 + 16,
      transportation: profile.researchCapacity * 0.5 + profile.infrastructure * 0.35 + 10,
      telecommunications: profile.researchCapacity * 0.6 + profile.infrastructure * 0.28 + 14,
      'industrial-automation': profile.researchCapacity * 0.55 + profile.industry * 0.38,
      'environmental-tech': profile.researchCapacity * 0.5 + (100 - profile.climateRisk) * 0.22 + 10,
      space: profile.researchCapacity * 0.45 + profile.softPower * 0.2 + (profile.highIncome ? 18 : 4),
      materials: profile.researchCapacity * 0.55 + profile.industry * 0.3 + 8
    }[cat.id] ?? profile.researchCapacity;
    const level = round(clamp(affinity * 0.72 + seeded(`${country.id}|${cat.id}|sci`, -6, 8), 6, 96), 1);
    categories[cat.id] = {
      id: cat.id, name: cat.name, level,
      output: round(clamp(level * 0.82 + seeded(`${country.id}|${cat.id}|out`, -4, 6), 4, 96), 1),
      fundingUsd: 0, activeProjects: 0
    };
  }
  return {
    categories,
    researchOutput: round(clamp(profile.researchCapacity * 0.9 + seeded(`${country.id}|sciout`, -5, 6), 8, 97), 1),
    innovationIndex: round(clamp(profile.researchCapacity * 0.58 + profile.education * 0.22 + profile.softPower * 0.1 + seeded(`${country.id}|innov`, -4, 5), 8, 96), 1),
    patentsIndex: round(clamp(profile.researchCapacity * 0.76 + profile.industry * 0.2, 5, 96), 1),
    projects: [],
    partnerships: [],
    history: [],
    lastUpdatedMonth: null
  };
}

function initTourism(country, profile) {
  const connectivity = round(clamp(32 + profile.infrastructure * 0.42 + (profile.highIncome ? 12 : 0), 12, 94), 1);
  const visaOpenness = round(clamp((profile.highIncome ? 64 : profile.lowerMiddle ? 56 : 48) + seeded(`${country.id}|visa`, -7, 7), 25, 88), 1);
  const sustainability = round(clamp(58 - profile.waterStress * 0.18 - profile.climateRisk * 0.12 + seeded(`${country.id}|toursus`, -5, 8), 20, 88), 1);
  return {
    baseArrivalsM: profile.tourismArrivalsM,
    baseRevenueBn: profile.tourismRevenueBn,
    arrivalsM: profile.tourismArrivalsM,
    revenueBn: profile.tourismRevenueBn,
    arrivalsDeltaPct: 0,
    revenueDeltaPct: 0,
    connectivity,
    visaOpenness,
    visaPolicy: 'standard',
    hotelCapacityIndex: round(clamp(35 + profile.infrastructure * 0.3 + seeded(`${country.id}|hotels`, -6, 8), 15, 88), 1),
    attractionsIndex: round(clamp(40 + profile.softPower * 0.28 + profile.cultureExportsBn * 0.25, 15, 92), 1),
    promotionIndex: round(clamp(35 + seeded(`${country.id}|promo`, -8, 12), 15, 82), 1),
    sustainabilityIndex: sustainability,
    seasonalityRisk: round(clamp(22 + seeded(`${country.id}|season`, -6, 14), 8, 58), 1),
    programs: [],
    history: [],
    lastUpdatedMonth: null
  };
}

function initMedia(country, profile) {
  const freedom = profile.mediaFreedom;
  const outletRoles = [
    { id: 'public-broadcaster', role: 'Public broadcaster', type: 'public', reachShare: 0.24, offset: -10 },
    { id: 'independent-daily', role: 'Independent daily', type: 'private', reachShare: 0.17, offset: 8 },
    { id: 'business-daily', role: 'Business & economy daily', type: 'private', reachShare: 0.11, offset: 2 },
    { id: 'regional-network', role: 'Regional news network', type: 'private', reachShare: 0.16, offset: 3 },
    { id: 'community-radio', role: 'Community radio network', type: 'community', reachShare: 0.14, offset: 6 },
    { id: 'digital-investigative', role: 'Digital investigative outlet', type: 'digital', reachShare: 0.18, offset: 11 }
  ];
  return {
    mediaFreedom: freedom,
    pressPluralism: round(clamp(freedom * 0.86 + seeded(`${country.id}|plural`, -6, 8), 6, 96), 1),
    journalistSafety: round(clamp(freedom * 0.82 + seeded(`${country.id}|safety`, -7, 6), 6, 95), 1),
    informationIntegrity: round(clamp(42 + freedom * 0.38 + profile.education * 0.16, 12, 95), 1),
    publicTrust: round(clamp(34 + freedom * 0.26 + profile.judicialIndependence * 0.14, 10, 90), 1),
    polarizationIndex: round(clamp(54 - freedom * 0.22 + seeded(`${country.id}|polar`, -5, 7), 12, 85), 1),
    transparencyIndex: round(clamp(28 + (100 - profile.corruption) * 0.42 + freedom * 0.2, 8, 94), 1),
    disinformationRisk: round(clamp(66 - profile.education * 0.25 - freedom * 0.22 + seeded(`${country.id}|disinfo`, 0, 12), 8, 92), 1),
    policy: 'plural',
    outletRoles,
    programs: [],
    history: [],
    criticismNote: 'Legitimate criticism, investigation and dissent are normal features of an open information space and are not classified as disinformation or harm.',
    lastUpdatedMonth: null
  };
}

function initJudiciary(country, profile) {
  const independence = profile.judicialIndependence;
  const corruption = profile.corruption;
  return {
    judicialIndependence: independence,
    ruleOfLaw: round(clamp(independence * 0.74 + (100 - corruption) * 0.24 + seeded(`${country.id}|rol`, -4, 4), 6, 96), 1),
    courtEfficiency: round(clamp(42 + independence * 0.25 + profile.infrastructure * 0.16 - corruption * 0.18, 8, 94), 1),
    accessToJustice: round(clamp(36 + independence * 0.24 + profile.education * 0.18 - corruption * 0.14, 8, 92), 1),
    corruptionIndex: corruption,
    caseBacklogIndex: round(clamp(64 - independence * 0.22 + corruption * 0.28 + seeded(`${country.id}|backlog`, -5, 8), 8, 94), 1),
    humanRightsIndex: round(clamp(40 + independence * 0.32 + profile.mediaFreedom * 0.15, 10, 94), 1),
    quality: round(clamp(38 + independence * 0.34 + profile.education * 0.16, 10, 94), 1),
    publicTrust: round(clamp(32 + independence * 0.3 + (100 - corruption) * 0.16, 8, 92), 1),
    reforms: [],
    legislation: [],
    majorCases: [],
    history: [],
    lastUpdatedMonth: null
  };
}

function initCulture(country, profile) {
  const softPower = profile.softPower;
  return {
    softPower,
    culturalExportsBn: profile.cultureExportsBn,
    heritageIndex: round(clamp(42 + profile.softPower * 0.3 + seeded(`${country.id}|heritage`, -5, 8), 18, 92), 1),
    languageReach: round(clamp(24 + profile.softPower * 0.38 + (profile.highIncome ? 8 : 0), 8, 90), 1),
    creativeIndustriesIndex: round(clamp(28 + profile.softPower * 0.36 + profile.researchCapacity * 0.14, 8, 92), 1),
    exchangesIndex: round(clamp(30 + profile.softPower * 0.25 + profile.education * 0.14, 8, 88), 1),
    eventsIndex: round(clamp(22 + profile.softPower * 0.26, 5, 88), 1),
    programs: [],
    history: [],
    lastUpdatedMonth: null
  };
}

export function ensureSocietyState(world, country) {
  const state = ensureStatecraft(world, country);
  if (!state) return null;
  const profile = getCountryProfile(country);
  if (!state.regional || typeof state.regional !== 'object') state.regional = {};
  const regional = state.regional;
  regional.budgetShares ||= { capital: 0.45, secondary: 0.35, rural: 0.2 };
  for (const key of ['capital', 'secondary', 'rural']) if (!Number.isFinite(regional.budgetShares[key]) || regional.budgetShares[key] < 0) regional.budgetShares[key] = key === 'capital' ? 0.45 : key === 'secondary' ? 0.35 : 0.2;
  const sumShares = regional.budgetShares.capital + regional.budgetShares.secondary + regional.budgetShares.rural;
  if (sumShares > 0) for (const key of Object.keys(regional.budgetShares)) regional.budgetShares[key] = round(regional.budgetShares[key] / sumShares, 4);
  regional.programs ||= [];
  regional.history ||= [];
  regional.lastUpdatedMonth ??= null;

  if (!state.environment || typeof state.environment !== 'object' || !Number.isFinite(state.environment.waterStress)) state.environment = initEnvironment(country, profile);
  const env = state.environment;
  env.activeEvents ||= [];
  env.programs ||= [];
  env.history ||= [];
  if (!Number.isFinite(env.baselineEmissionsIndex)) env.baselineEmissionsIndex = env.emissionsIndex;
  if (!Number.isFinite(env.climateRiskIndex)) env.climateRiskIndex = profile.climateRisk;
  if (!Number.isFinite(env.restorationIndex)) env.restorationIndex = 50;
  if (!Number.isFinite(env.agricultureResilience)) env.agricultureResilience = 55;
  if (!Number.isFinite(env.wasteManagementIndex)) env.wasteManagementIndex = 45;
  env.climateRiskIndex = round(clamp(env.climateRiskIndex, 4, 98), 2);

  if (!state.healthcare || typeof state.healthcare !== 'object' || !Number.isFinite(state.healthcare.capacity)) state.healthcare = initHealthcare(country, profile);
  else if (!Number.isFinite(state.healthcare.emergencyPreparedness)) state.healthcare.emergencyPreparedness = state.healthcare.preparedness ?? 55;
  const health = state.healthcare;
  health.emergencies ||= [];
  health.programs ||= [];
  health.history ||= [];
  if (!Number.isFinite(health.workforce)) health.workforce = round(clamp(profile.healthcare * 0.9, 10, 95), 1);
  if (!Number.isFinite(health.hospitals)) health.hospitals = initHealthcare(country, profile).hospitals;
  if (!Number.isFinite(health.prevention)) health.prevention = round(profile.healthcare * 0.78, 1);
  if (!Number.isFinite(health.baselineCapacity)) health.baselineCapacity = profile.healthcare;

  if (!state.education || typeof state.education !== 'object' || !Number.isFinite(state.education.quality)) state.education = initEducation(country, profile);
  else {
    const fallback = initEducation(country, profile);
    for (const [key, value] of Object.entries(fallback)) if (state.education[key] === undefined) state.education[key] = value;
  }
  const edu = state.education;
  edu.programs ||= [];
  edu.history ||= [];

  if (!state.migration || typeof state.migration !== 'object' || !Number.isFinite(state.migration.integrationIndex)) state.migration = initMigration(country, profile);
  else {
    const fallback = initMigration(country, profile);
    for (const [key, value] of Object.entries(fallback)) if (state.migration[key] === undefined) state.migration[key] = value;
  }
  const migration = state.migration;
  migration.programs ||= [];
  migration.history ||= [];
  migration.crisis ||= null;

  if (!state.science || typeof state.science !== 'object' || !state.science.categories) state.science = initScience(country, profile);
  else {
    const fallback = initScience(country, profile);
    for (const cat of SCIENCE_CATEGORIES) if (!state.science.categories?.[cat.id]) { state.science.categories ||= {}; state.science.categories[cat.id] = fallback.categories[cat.id]; }
    for (const [key, value] of Object.entries(fallback)) if (state.science[key] === undefined) state.science[key] = value;
  }
  state.science.projects ||= [];
  state.science.partnerships ||= [];
  state.science.history ||= [];

  if (!state.tourism || typeof state.tourism !== 'object' || !Number.isFinite(state.tourism.arrivalsM)) state.tourism = initTourism(country, profile);
  else {
    const fallback = initTourism(country, profile);
    for (const [key, value] of Object.entries(fallback)) if (state.tourism[key] === undefined) state.tourism[key] = value;
  }
  const tourism = state.tourism;
  tourism.programs ||= [];
  tourism.history ||= [];

  if (!state.media || typeof state.media !== 'object' || !Number.isFinite(state.media.mediaFreedom)) state.media = initMedia(country, profile);
  else {
    const fallback = initMedia(country, profile);
    for (const [key, value] of Object.entries(fallback)) if (state.media[key] === undefined) state.media[key] = value;
  }
  const media = state.media;
  media.programs ||= [];
  media.history ||= [];
  media.criticismNote ||= 'Legitimate criticism, investigation and dissent are normal features of an open information space and are not classified as disinformation or harm.';

  if (!state.judiciary || typeof state.judiciary !== 'object' || !Number.isFinite(state.judiciary.judicialIndependence)) state.judiciary = initJudiciary(country, profile);
  else {
    const fallback = initJudiciary(country, profile);
    for (const [key, value] of Object.entries(fallback)) if (state.judiciary[key] === undefined) state.judiciary[key] = value;
  }
  const judiciary = state.judiciary;
  judiciary.reforms ||= [];
  judiciary.legislation ||= [];
  judiciary.majorCases ||= [];
  judiciary.history ||= [];

  if (!state.culture || typeof state.culture !== 'object' || !Number.isFinite(state.culture.softPower)) state.culture = initCulture(country, profile);
  else {
    const fallback = initCulture(country, profile);
    for (const [key, value] of Object.entries(fallback)) if (state.culture[key] === undefined) state.culture[key] = value;
  }
  const culture = state.culture;
  culture.programs ||= [];
  culture.history ||= [];

  return state;
}

/* ------------------------------------------------------------------ */
/* Effect application (called by the statecraft facade executor)       */
/* ------------------------------------------------------------------ */

function shiftRenewableShare(world, country, delta) {
  if (!Number.isFinite(delta) || Math.abs(delta) < 0.01) return;
  const energy = ensureEnergyState(world, country);
  const mix = energy.mix;
  if (delta > 0) {
    const add = Math.min(delta, 100);
    mix.solar = (mix.solar || 0) + add * 0.55;
    mix.wind = (mix.wind || 0) + add * 0.45;
    let remaining = add;
    for (const fossil of ['coal', 'oil', 'gas']) {
      if (remaining <= 0) break;
      const take = Math.min(mix[fossil] || 0, remaining);
      mix[fossil] = (mix[fossil] || 0) - take;
      remaining -= take;
    }
  } else {
    const remove = Math.min(-delta, 100);
    const fromSolar = Math.min(mix.solar || 0, remove * 0.5);
    const fromWind = Math.min(mix.wind || 0, remove - fromSolar);
    mix.solar = (mix.solar || 0) - fromSolar;
    mix.wind = (mix.wind || 0) - fromWind;
    const lost = fromSolar + fromWind;
    mix.coal = (mix.coal || 0) + lost * 0.4;
    mix.gas = (mix.gas || 0) + lost * 0.35;
    mix.oil = (mix.oil || 0) + lost * 0.25;
  }
  let sum = 0;
  for (const key of Object.keys(mix)) sum += Math.max(0, mix[key] || 0);
  if (sum > 0) for (const key of Object.keys(mix)) mix[key] = round(Math.max(0, mix[key]) / sum * 100, 1);
  energy.efficiencyBonusPct = energy.efficiencyBonusPct || 0;
  /* Recompute derived energy indicators through the public helper path. */
  const profile = getCountryProfile(country);
  const renewable = round((mix.hydro || 0) + (mix.solar || 0) + (mix.wind || 0) + (mix.other || 0), 1);
  energy.renewableSharePct = renewable;
  energy.lowCarbonSharePct = round(clamp(renewable + (mix.nuclear || 0), 0, 100), 1);
  energy.importDependencyPct = round(clamp((profile.energyDependency || energy.importDependencyPct) - (energy.importReliefPct || 0) - Math.max(0, renewable - profile.energyMix.hydro) * 0.2, 4, 98), 1);
}

function applyEnvironmentEffects(world, country, effects, factor, month) {
  if (!effects || typeof effects !== 'object') return;
  const state = ensureSocietyState(world, country);
  const env = state.environment;
  const f = (v) => round(Number(v) * factor, 2);
  if (Number.isFinite(effects.waterStress)) env.waterStress = round(clamp(env.waterStress + f(effects.waterStress), 3, 99), 2);
  if (Number.isFinite(effects.pollution)) env.pollutionIndex = round(clamp(env.pollutionIndex + f(effects.pollution), 4, 96), 2);
  if (Number.isFinite(effects.emissions)) env.emissionsIndex = round(clamp(env.emissionsIndex + f(effects.emissions), 5, 96), 2);
  if (Number.isFinite(effects.restoration)) env.restorationIndex = round(clamp(env.restorationIndex + f(effects.restoration), 5, 98), 2);
  if (Number.isFinite(effects.biodiversity)) env.biodiversityIndex = round(clamp(env.biodiversityIndex + f(effects.biodiversity), 4, 98), 2);
  if (Number.isFinite(effects.resilience)) env.climateResilience = round(clamp(env.climateResilience + f(effects.resilience), 4, 98), 2);
  if (Number.isFinite(effects.climateResilience)) env.climateResilience = round(clamp(env.climateResilience + f(effects.climateResilience), 4, 98), 2);
  if (Number.isFinite(effects.climateRisk)) {
    env.climateRiskIndex = round(clamp(env.climateRiskIndex + f(effects.climateRisk), 3, 98), 2);
    env.climateResilience = round(clamp(env.climateResilience - f(effects.climateRisk) * 0.6, 4, 98), 2);
  }
  if (Number.isFinite(effects.disasterPreparedness)) env.disasterPreparedness = round(clamp(env.disasterPreparedness + f(effects.disasterPreparedness), 4, 98), 2);
  if (Number.isFinite(effects.agricultureResilience)) env.agricultureResilience = round(clamp(env.agricultureResilience + f(effects.agricultureResilience), 4, 98), 2);
  if (Number.isFinite(effects.waste)) env.wasteManagementIndex = round(clamp(env.wasteManagementIndex + f(effects.waste), 4, 98), 2);
  if (Number.isFinite(effects.renewableShare)) {
    shiftRenewableShare(world, country, effects.renewableShare * factor);
    env.renewableSharePct = state.energy?.renewableSharePct ?? env.renewableSharePct;
  }
  if (Number.isFinite(effects.health)) {
    state.healthcare.capacity = round(clamp(state.healthcare.capacity + f(effects.health), 5, 98), 2);
    state.healthcare.quality = round(clamp(state.healthcare.quality + f(effects.health) * 0.5, 5, 98), 2);
  }
}

function applyHealthcareDelta(health, effects, factor) {
  const f = (v) => Number(v) * factor;
  const clampMap = ['capacity', 'access', 'quality', 'prevention', 'preparedness', 'workforce', 'emergencyPreparedness'];
  for (const key of clampMap) if (Number.isFinite(effects[key])) health[key] = round(clamp(health[key] + f(effects[key]), 4, 99), 2);
  if (Number.isFinite(effects.hospitals)) health.hospitals = Math.max(1, Math.round(health.hospitals + f(effects.hospitals) * 10));
  if (Number.isFinite(effects.capacity)) health.emergencyPreparedness = round(clamp(health.emergencyPreparedness + f(effects.capacity) * 0.2, 4, 99), 2);
}

function applyEducationDelta(edu, effects, factor) {
  const f = (v) => Number(v) * factor;
  const map = {
    quality: 'quality', access: 'access', enrollment: 'enrollmentPct', literacy: 'literacyPct',
    vocational: 'vocationalPct', higherEducation: 'higherEducationPct', research: 'researchOutput',
    satisfaction: 'satisfaction', digital: 'digitalIndex', teachers: 'teacherSupply', workforce: 'workforceQuality'
  };
  for (const [key, field] of Object.entries(map)) if (Number.isFinite(effects[key])) edu[field] = round(clamp(edu[field] + f(effects[key]), 3, 99.5), 2);
  if (Number.isFinite(effects.schools)) edu.schools = Math.max(1, Math.round(edu.schools + f(effects.schools) * 8));
}

function applyMigrationDelta(migration, effects, factor) {
  const f = (v) => Number(v) * factor;
  for (const key of ['integration', 'borderCapacity', 'receptionCapacity', 'humanitarian', 'laborMigration']) {
    if (Number.isFinite(effects[key])) {
      const field = key === 'humanitarian' ? 'humanitarianScore' : key === 'integration' ? 'integrationIndex' : key;
      migration[field] = round(clamp(migration[field] + f(effects[key]), 4, 99), 2);
    }
  }
  if (Number.isFinite(effects.workforce)) migration.workforceContribution = round(clamp(migration.workforceContribution + f(effects.workforce) * 0.2, 0.5, 25), 2);
  if (Number.isFinite(effects.backlog)) {
    const deltaPct = clamp(effects.backlog * factor, -60, 60) / 100;
    migration.asylumBacklog = Math.max(0, Math.round(migration.asylumBacklog * (1 + deltaPct)));
  }
  if (Number.isFinite(effects.migrants)) {
    const deltaPct = clamp(effects.migrants * factor, -30, 30) / 100;
    migration.migrants = Math.max(0, Math.round(migration.migrants * (1 + deltaPct)));
    const pop = Math.max(1, Number(migration.migrants) / Math.max(0.001, (migration.migrantStockSharePct || 5) / 100));
    migration.migrantStockSharePct = round(clamp(migration.migrants / pop * 100, 0.1, 95), 2);
  }
}

function applyTourismDelta(tourism, effects, factor) {
  const f = (v) => Number(v) * factor;
  if (Number.isFinite(effects.arrivals)) tourism.arrivalsDeltaPct = round(clamp(tourism.arrivalsDeltaPct + f(effects.arrivals), -60, 160), 2);
  if (Number.isFinite(effects.revenue)) tourism.revenueDeltaPct = round(clamp(tourism.revenueDeltaPct + f(effects.revenue), -60, 160), 2);
  if (Number.isFinite(effects.connectivity)) tourism.connectivity = round(clamp(tourism.connectivity + f(effects.connectivity), 5, 99), 2);
  if (Number.isFinite(effects.hotels)) tourism.hotelCapacityIndex = round(clamp(tourism.hotelCapacityIndex + f(effects.hotels), 5, 99), 2);
  if (Number.isFinite(effects.capacity)) tourism.hotelCapacityIndex = round(clamp(tourism.hotelCapacityIndex + f(effects.capacity) * 0.5, 5, 99), 2);
  if (Number.isFinite(effects.attractions)) tourism.attractionsIndex = round(clamp(tourism.attractionsIndex + f(effects.attractions), 5, 99), 2);
  if (Number.isFinite(effects.sustainability)) tourism.sustainabilityIndex = round(clamp(tourism.sustainabilityIndex + f(effects.sustainability), 5, 99), 2);
  if (Number.isFinite(effects.culture)) tourism.attractionsIndex = round(clamp(tourism.attractionsIndex + f(effects.culture) * 0.4, 5, 99), 2);
  if (Number.isFinite(effects.promotion)) tourism.promotionIndex = round(clamp(tourism.promotionIndex + f(effects.promotion), 5, 99), 2);
}

function applyMediaDelta(media, effects, factor) {
  const f = (v) => Number(v) * factor;
  if (Number.isFinite(effects.independence)) {
    media.pressPluralism = round(clamp(media.pressPluralism + f(effects.independence), 3, 99), 2);
    media.journalistSafety = round(clamp(media.journalistSafety + f(effects.independence) * 0.6, 3, 99), 2);
  }
  if (Number.isFinite(effects.freedom)) {
    media.mediaFreedom = round(clamp(media.mediaFreedom + f(effects.freedom), 3, 99), 2);
    media.pressPluralism = round(clamp(media.pressPluralism + f(effects.freedom) * 0.5, 3, 99), 2);
    media.journalistSafety = round(clamp(media.journalistSafety + f(effects.freedom) * 0.5, 3, 99), 2);
  }
  if (Number.isFinite(effects.integrity)) media.informationIntegrity = round(clamp(media.informationIntegrity + f(effects.integrity), 3, 99), 2);
  if (Number.isFinite(effects.informationIntegrity)) media.informationIntegrity = round(clamp(media.informationIntegrity + f(effects.informationIntegrity), 3, 99), 2);
  if (Number.isFinite(effects.reliability)) media.informationIntegrity = round(clamp(media.informationIntegrity + f(effects.reliability), 3, 99), 2);
  if (Number.isFinite(effects.trust)) media.publicTrust = round(clamp(media.publicTrust + f(effects.trust), 3, 99), 2);
  if (Number.isFinite(effects.polarization)) media.polarizationIndex = round(clamp(media.polarizationIndex + f(effects.polarization), 3, 99), 2);
  if (Number.isFinite(effects.transparency)) media.transparencyIndex = round(clamp(media.transparencyIndex + f(effects.transparency), 3, 99), 2);
  if (Number.isFinite(effects.safety)) media.journalistSafety = round(clamp(media.journalistSafety + f(effects.safety), 3, 99), 2);
  if (Number.isFinite(effects.corruption)) {
    const j = media._ownerState?.judiciary;
    if (j) j.corruptionIndex = round(clamp(j.corruptionIndex + f(effects.corruption), 2, 98), 2);
  }
}

function applyJudiciaryDelta(judiciary, effects, factor) {
  const f = (v) => Number(v) * factor;
  if (Number.isFinite(effects.independence)) {
    judiciary.judicialIndependence = round(clamp(judiciary.judicialIndependence + f(effects.independence), 3, 99), 2);
    judiciary.ruleOfLaw = round(clamp(judiciary.ruleOfLaw + f(effects.independence) * 0.4, 3, 99), 2);
  }
  if (Number.isFinite(effects.ruleOfLaw)) judiciary.ruleOfLaw = round(clamp(judiciary.ruleOfLaw + f(effects.ruleOfLaw), 3, 99), 2);
  if (Number.isFinite(effects.efficiency)) judiciary.courtEfficiency = round(clamp(judiciary.courtEfficiency + f(effects.efficiency), 3, 99), 2);
  if (Number.isFinite(effects.speed)) {
    judiciary.caseBacklogIndex = round(clamp(judiciary.caseBacklogIndex - f(effects.speed) * 0.5, 2, 98), 2);
    judiciary.courtEfficiency = round(clamp(judiciary.courtEfficiency + f(effects.speed) * 0.3, 3, 99), 2);
  }
  if (Number.isFinite(effects.pendingCases)) judiciary.caseBacklogIndex = round(clamp(judiciary.caseBacklogIndex + f(effects.pendingCases) * 0.6, 2, 98), 2);
  if (Number.isFinite(effects.corruption)) {
    judiciary.corruptionIndex = round(clamp(judiciary.corruptionIndex + f(effects.corruption), 2, 98), 2);
    judiciary.ruleOfLaw = round(clamp(judiciary.ruleOfLaw + Math.abs(f(effects.corruption)) * 0.3, 3, 99), 2);
  }
  if (Number.isFinite(effects.humanRights)) judiciary.humanRightsIndex = round(clamp(judiciary.humanRightsIndex + f(effects.humanRights), 3, 99), 2);
  if (Number.isFinite(effects.access)) judiciary.accessToJustice = round(clamp(judiciary.accessToJustice + f(effects.access), 3, 99), 2);
  if (Number.isFinite(effects.quality)) judiciary.quality = round(clamp(judiciary.quality + f(effects.quality), 3, 99), 2);
  if (Number.isFinite(effects.trust)) judiciary.publicTrust = round(clamp(judiciary.publicTrust + f(effects.trust), 3, 99), 2);
}

function applyCultureDelta(culture, effects, factor) {
  const f = (v) => Number(v) * factor;
  if (Number.isFinite(effects.culturalExports)) culture.culturalExportsBn = round(Math.max(0.1, culture.culturalExportsBn * (1 + f(effects.culturalExports) / 100)), 2);
  if (Number.isFinite(effects.softPower)) culture.softPower = round(clamp(culture.softPower + f(effects.softPower), 3, 99), 2);
  if (Number.isFinite(effects.languageInfluence)) culture.languageReach = round(clamp(culture.languageReach + f(effects.languageInfluence), 3, 99), 2);
  if (Number.isFinite(effects.exchanges)) culture.exchangesIndex = round(clamp(culture.exchangesIndex + f(effects.exchanges), 3, 99), 2);
  if (Number.isFinite(effects.heritage)) culture.heritageIndex = round(clamp(culture.heritageIndex + f(effects.heritage), 3, 99), 2);
  if (Number.isFinite(effects.events)) culture.eventsIndex = round(clamp(culture.eventsIndex + f(effects.events), 3, 99), 2);
}

function applyMediaPolicyEffect(world, country, payload, month) {
  const policy = MEDIA_POLICY_BY_ID[payload?.policyId];
  if (!policy) return;
  const state = ensureSocietyState(world, country);
  const media = state.media;
  media.policy = policy.id;
  media._ownerState = state;
  applyMediaDelta(media, { independence: policy.independence, freedom: policy.freedom, integrity: policy.integrity, polarization: policy.polarization }, 1);
  delete media._ownerState;
  addHistory(media, {
    month, type: 'policy', title: `Media policy: ${policy.label}`,
    detail: policy.description
  });
  state.judiciary.publicTrust = round(clamp(state.judiciary.publicTrust + policy.freedom * 0.08, 3, 99), 2);
  if (policy.freedom < 0) {
    state.judiciary.judicialIndependence = round(clamp(state.judiciary.judicialIndependence + policy.freedom * 0.05, 3, 99), 2);
    bumpReputation(country, policy.freedom * 0.08);
  }
  const minister = state.ministries.find((m) => m.ministryId === 'culture');
  pushMinisterDecision(country, minister, {
    month, type: 'policy', title: `Media policy set to ${policy.label}`,
    detail: policy.description, effects: { freedom: policy.freedom, independence: policy.independence }
  });
}

function ensureOutcomeObject(country) {
  country.development ||= {};
  country.development.policyOutcomes ||= {};
  return country.development.policyOutcomes;
}

export function registerProgramRecord(world, country, state, meta, month) {
  const program = meta?.proposal?.program;
  if (!program || program.type !== 'society-program') return;
  const domainKey = program.domain;
  if (!domainKey) return;
  const domain = state[domainKey] || (state[domainKey] = {});
  const listKey = domainKey === 'judiciary' ? 'reforms' : domainKey === 'science' ? 'projects' : domainKey === 'regional' ? 'programs' : 'programs';
  domain[listKey] ||= [];
  const record = {
    id: `prog-${meta.proposal.id}`,
    proposalId: meta.proposal.id,
    programId: program.programId,
    name: program.name || meta.proposal.title,
    startedMonth: month,
    endMonth: addMonths(month, program.months || 12),
    monthsTotal: program.months || 12,
    monthsRemaining: program.months || 12,
    status: 'active',
    category: program.category || null
  };
  domain[listKey].unshift(record);
  if (domain[listKey].length > 10) domain[listKey].length = 10;
  if (domain.history) addHistory(domain, { month, type: 'program-start', title: `${record.name} started`, detail: `${record.monthsTotal}-month delivery programme.` });
}

export function applySocietyEffects(world, country, effects, meta = {}, month = null) {
  if (!effects || typeof effects !== 'object') return;
  const now = month || meta?.month || meta?.proposal?.executedMonth || currentMonth(world);
  const state = ensureSocietyState(world, country);
  const factor = meta?.option?.id === 'scaled' ? 0.5 : 1;
  const f = (v) => Number(v) * factor;

  if (effects.environment && typeof effects.environment === 'object') applyEnvironmentEffects(world, country, effects.environment, factor, now);
  if (effects.health && typeof effects.health === 'object') applyHealthcareDelta(state.healthcare, effects.health, factor);
  if (effects.education && typeof effects.education === 'object') applyEducationDelta(state.education, effects.education, factor);
  if (effects.migration && typeof effects.migration === 'object') applyMigrationDelta(state.migration, effects.migration, factor);
  if (effects.tourism && typeof effects.tourism === 'object') applyTourismDelta(state.tourism, effects.tourism, factor);
  if (effects.media && typeof effects.media === 'object') { state.media._ownerState = state; applyMediaDelta(state.media, effects.media, factor); delete state.media._ownerState; }
  if (effects.judiciary && typeof effects.judiciary === 'object') applyJudiciaryDelta(state.judiciary, effects.judiciary, factor);
  if (effects.culture && typeof effects.culture === 'object') {
    applyCultureDelta(state.culture, effects.culture, factor);
    if (Number.isFinite(effects.culture.tourismAppeal)) applyTourismDelta(state.tourism, { attractions: effects.culture.tourismAppeal * 0.7, promotion: effects.culture.tourismAppeal * 0.4 }, factor);
  }

  if (effects.mediaPolicy) applyMediaPolicyEffect(world, country, effects.mediaPolicy, now);

  if (effects.tourismPolicy) {
    const policy = VISA_POLICY_BY_ID[effects.tourismPolicy.policyId];
    if (policy) {
      state.tourism.visaPolicy = policy.id;
      state.tourism.visaOpenness = round(clamp(state.tourism.visaOpenness + policy.visaOpenness, 15, 95), 2);
      addHistory(state.tourism, { month: now, type: 'policy', title: `Visa policy: ${policy.label}`, detail: policy.description });
    }
  }

  if (effects.scienceCategory) {
    const entry = state.science.categories[effects.scienceCategory.categoryId];
    if (entry) {
      const delta = f(effects.scienceCategory.delta ?? 0);
      entry.level = round(clamp(entry.level + delta, 4, 99), 2);
      entry.output = round(clamp(entry.output + delta * 0.8, 4, 99), 2);
    }
  }
  if (effects.scienceProject) {
    const project = effects.scienceProject;
    const cat = state.science.categories[project.categoryId];
    const scale = (project.scale || 1) * factor;
    if (cat) {
      cat.level = round(clamp(cat.level + 3.5 * scale, 4, 99), 2);
      cat.output = round(clamp(cat.output + 3 * scale, 4, 99), 2);
      cat.activeProjects = (cat.activeProjects || 0) + 1;
      cat.fundingUsd = (cat.fundingUsd || 0) + programCost(country, { costShareGdp: 0.0008 * scale });
    }
    state.science.researchOutput = round(clamp(state.science.researchOutput + 1.5 * scale, 4, 99), 2);
    state.science.innovationIndex = round(clamp(state.science.innovationIndex + 1.8 * scale, 4, 99), 2);
    state.science.projects.unshift({
      id: `sci-${meta?.proposal?.id || hash32(JSON.stringify(project)).toString(36)}`, name: project.name || cat?.name || 'Research project',
      categoryId: project.categoryId, startedMonth: now, monthsTotal: 18, monthsRemaining: 18, status: 'active',
      budgetUsd: programCost(country, { costShareGdp: 0.0008 * scale })
    });
    if (state.science.projects.length > 10) state.science.projects.length = 10;
  }
  if (effects.sciencePartnership) {
    const p = effects.sciencePartnership;
    const partner = resolveCountry(world, p.partnerCountryId);
    const record = {
      id: `part-${meta?.proposal?.id || hash32(JSON.stringify(p)).toString(36)}`, partnerCountryId: String(p.partnerCountryId),
      partnerName: partner ? countryName(partner) : 'Partner country', categoryId: p.categoryId,
      startedMonth: now, status: 'active', note: 'Joint research, data sharing and researcher exchange.'
    };
    state.science.partnerships.unshift(record);
    if (state.science.partnerships.length > 12) state.science.partnerships.length = 12;
    const cat = state.science.categories[p.categoryId];
    if (cat) { cat.level = round(clamp(cat.level + 1.5 * factor, 4, 99), 2); cat.output = round(clamp(cat.output + 1.2 * factor, 4, 99), 2); }
    state.science.researchOutput = round(clamp(state.science.researchOutput + 0.8 * factor, 4, 99), 2);
    if (partner?.statecraft) {
      ensureSocietyState(world, partner);
      const partnerSci = partner.statecraft.science;
      partnerSci.partnerships.unshift({ ...record, id: `${record.id}-mirror`, partnerCountryId: String(country.id), partnerName: countryName(country) });
      if (partnerSci.partnerships.length > 12) partnerSci.partnerships.length = 12;
      partnerSci.researchOutput = round(clamp(partnerSci.researchOutput + 0.6 * factor, 4, 99), 2);
      const pcat = partnerSci.categories[p.categoryId];
      if (pcat) pcat.level = round(clamp(pcat.level + 1.2 * factor, 4, 99), 2);
    }
    bumpRelation(world, country.id, p.partnerCountryId, 2.5);
  }

  if (effects.regionalProject) {
    const rp = effects.regionalProject;
    const option = REGIONAL_OPTION_BY_ID[rp.optionId] || null;
    const type = rp.type || option?.projectType || 'roads';
    const scale = clamp((rp.scale || 0.8) * factor, 0.5, 2);
    const result = startDevelopmentProject(world, country.id, type, {
      month: now,
      regionId: rp.regionId,
      financingMethod: rp.financingMethod || 'development-program',
      scale,
      name: rp.name || undefined
    });
    const record = {
      id: `reg-${meta?.proposal?.id || hash32(JSON.stringify(rp)).toString(36)}`,
      proposalId: meta?.proposal?.id || null,
      optionId: rp.optionId || null,
      name: rp.name || `Regional ${type} project`,
      regionId: rp.regionId || null,
      projectType: type,
      projectId: result.ok ? result.project.id : null,
      startedMonth: now,
      status: result.ok ? 'active' : 'failed',
      reason: result.ok ? null : result.reason
    };
    state.regional.programs.unshift(record);
    if (state.regional.programs.length > 12) state.regional.programs.length = 12;
    addHistory(state.regional, {
      month: now, type: result.ok ? 'project-started' : 'project-failed',
      title: result.ok ? `${record.name} entered construction` : `${record.name} could not start`,
      detail: result.ok ? `Linked to infrastructure project ${result.project.id} in ${result.region?.name || 'selected region'}.` : result.reason
    });
    if (result.ok) bumpApproval(country, 0.35 * factor);
  }

  if (effects.judiciaryLegislation) {
    const law = effects.judiciaryLegislation;
    state.judiciary.legislation.unshift({
      id: `law-${meta?.proposal?.id || hash32(JSON.stringify(law)).toString(36)}`, title: law.title || 'Legislation', area: law.area || 'justice',
      description: law.description || '', enactedMonth: now, status: 'in force'
    });
    if (state.judiciary.legislation.length > 20) state.judiciary.legislation.length = 20;
    addHistory(state.judiciary, { month: now, type: 'legislation', title: `Legislation enacted: ${law.title}`, detail: law.description || '' });
  }

  if (effects.climateAgreement) {
    joinClimateAgreementEffect(world, country, effects.climateAgreement, now);
  }

  if (effects.outcomes && typeof effects.outcomes === 'object') {
    const outcomes = ensureOutcomeObject(country);
    for (const [key, value] of Object.entries(effects.outcomes)) {
      if (!Number.isFinite(Number(value))) continue;
      outcomes[key] = clamp(round((outcomes[key] || 0) + Number(value) * factor, 2), 0, 100);
    }
  }

  registerProgramRecord(world, country, state, meta, now);
}

/* ------------------------------------------------------------------ */
/* Generic society programme launcher                                  */
/* ------------------------------------------------------------------ */

function finalizeProposal(world, result, month, opts = {}) {
  if (!result?.ok || !result.proposal) return result;
  if (opts.autoDecide && result.proposal.status === 'pending') {
    const decision = decideProposal(world, result.proposal.id, 'accept', {}, month);
    return { ...result, decision, proposal: result.proposal };
  }
  return result;
}

export function launchSocietyProgram(world, countryId, domain, programId, month = null, opts = {}) {
  const config = CATALOGUES[domain];
  const program = PROGRAM_BY_DOMAIN[domain]?.[programId];
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  if (!config || !program) return { ok: false, reason: 'Unknown programme.' };
  ensureSocietyState(world, country);
  const now = month || currentMonth(world);
  const costUsd = programCost(country, program);
  const projectLaunch = program.project ? { type: program.project, scale: 0.75, financingMethod: 'development-program' } : null;
  const effects = { [domain]: { ...(program.effect || {}) } };
  if (projectLaunch) effects.regionalProject = { ...projectLaunch, name: `${program.name} — national delivery`, regionId: null };
  if (program.outcome) effects.outcomes = { ...program.outcome };
  if (domain === 'culture' && program.effect?.reputation) effects.reputation = program.effect.reputation;
  if (program.effect?.approval) effects.approval = program.effect.approval;
  const result = createProposal(world, countryId, {
    ministryId: config.ministry,
    title: program.name,
    issue: program.description,
    analysis: programAnalysis(country, program),
    recommendation: program.project ? 'Approve programme delivery through the existing infrastructure pipeline.' : `Approve the programme at an estimated cost of ${formatUsdShort(costUsd)}.`,
    costUsd,
    effects,
    program: {
      type: 'society-program', domain: config.domain, programId: program.id, name: program.name,
      months: program.months || 12, category: domain, projectType: program.project || null
    },
    source: `${domain}-policy`,
    priority: domain === 'health' || domain === 'environment' ? 'high' : 'normal'
  }, now);
  if (!result.ok) return result;
  const out = { ...result, program, costUsd, domain: config.domain };
  out.message = result.proposal.status === 'delegated'
    ? `${program.name} approved under delegated authority.`
    : `${program.name} submitted for decision.`;
  return finalizeProposal(world, out, now, opts);
}

export function launchEnvironmentProgram(world, countryId, programId, month = null, opts = {}) { return launchSocietyProgram(world, countryId, 'environment', programId, month, opts); }
export function launchHealthProgram(world, countryId, programId, month = null, opts = {}) { return launchSocietyProgram(world, countryId, 'health', programId, month, opts); }
export function launchEducationProgram(world, countryId, programId, month = null, opts = {}) { return launchSocietyProgram(world, countryId, 'education', programId, month, opts); }
export function launchMigrationProgram(world, countryId, programId, month = null, opts = {}) { return launchSocietyProgram(world, countryId, 'migration', programId, month, opts); }
export function launchTourismProgram(world, countryId, programId, month = null, opts = {}) { return launchSocietyProgram(world, countryId, 'tourism', programId, month, opts); }
export function launchMediaProgram(world, countryId, programId, month = null, opts = {}) { return launchSocietyProgram(world, countryId, 'media', programId, month, opts); }
export function launchJudiciaryReform(world, countryId, reformId, month = null, opts = {}) { return launchSocietyProgram(world, countryId, 'judiciary', reformId, month, opts); }
export function launchCultureProgram(world, countryId, programId, month = null, opts = {}) { return launchSocietyProgram(world, countryId, 'culture', programId, month, opts); }

function catalogueOptions(country, list) {
  return list.map((program) => ({
    ...program,
    costUsd: programCost(country, program),
    description: program.description,
    deliveryNote: program.project ? 'Uses existing infrastructure pipeline (national budget share over construction period).' : 'Direct programme appropriation; implementation tracked by the responsible ministry.'
  }));
}

/* ------------------------------------------------------------------ */
/* Regional management                                                 */
/* ------------------------------------------------------------------ */

export function setRegionalBudget(world, countryId, shares = {}, month = null) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const state = ensureSocietyState(world, country);
  const now = month || currentMonth(world);
  const current = state.regional.budgetShares;
  const next = {
    capital: Number.isFinite(Number(shares.capital)) ? Number(shares.capital) : current.capital,
    secondary: Number.isFinite(Number(shares.secondary)) ? Number(shares.secondary) : current.secondary,
    rural: Number.isFinite(Number(shares.rural)) ? Number(shares.rural) : current.rural
  };
  if (Object.values(next).some((v) => v < 0)) return { ok: false, reason: 'Regional budget shares cannot be negative.' };
  let total = next.capital + next.secondary + next.rural;
  if (total <= 0) return { ok: false, reason: 'At least one region must receive a positive budget share.' };
  for (const key of Object.keys(next)) next[key] = round(next[key] / total, 4);
  const diff = Math.round((next.rural - current.rural) * 100);
  state.regional.budgetShares = next;
  state.regional.lastUpdatedMonth = now;
  addHistory(state.regional, {
    month: now, type: 'budget', title: 'Regional budget shares updated',
    detail: `Capital ${Math.round(next.capital * 100)}%, secondary cities ${Math.round(next.secondary * 100)}%, rural districts ${Math.round(next.rural * 100)}%.`
  });
  const minister = state.ministries.find((m) => m.ministryId === 'infrastructure');
  pushMinisterDecision(country, minister, {
    month: now, type: 'budget', title: 'Regional allocation updated',
    detail: `Rural share ${diff >= 0 ? '+' : ''}${diff} percentage points; capital ${Math.round(next.capital * 100)}%, secondary ${Math.round(next.secondary * 100)}%, rural ${Math.round(next.rural * 100)}%.`
  });
  bumpApproval(country, clamp(diff * 0.015, -0.4, 0.4));
  return { ok: true, budgetShares: next, message: `Regional allocation set: capital ${Math.round(next.capital * 100)}%, secondary ${Math.round(next.secondary * 100)}%, rural ${Math.round(next.rural * 100)}%.` };
}

export function launchRegionalProgram(world, countryId, input = {}, month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const option = REGIONAL_OPTION_BY_ID[input.optionId || input.programId];
  if (!option) return { ok: false, reason: 'Choose a valid regional programme.' };
  const state = ensureSocietyState(world, country);
  const now = month || currentMonth(world);
  const regions = getCountryRegions(world, country.id);
  const region = input.regionId ? getRegion(world, country.id, input.regionId) : regions.find((r) => r.type === 'rural') || regions[0];
  if (!region) return { ok: false, reason: 'No planning region available for this country.' };
  const scale = clamp(Number(input.scale) || 0.8, 0.5, 1.5);
  const definition = option.projectType;
  const regionRegion = getRegion(world, country.id, region.id);
  const analysis = `${option.description} Target: ${regionRegion.name} (development level ${round(regionRegion.developmentLevel, 1)}/100). Delivery uses the existing national infrastructure pipeline; the national budget share is charged during construction.`;
  const result = createProposal(world, countryId, {
    ministryId: 'infrastructure',
    title: `${option.label} — ${regionRegion.name}`,
    issue: `Regional development in ${regionRegion.name}: ${option.description}`,
    analysis,
    recommendation: `Approve the ${option.label.toLowerCase()} in ${regionRegion.name} at scale ${scale.toFixed(1)}.`,
    costUsd: 0,
    effects: {
      approval: 1,
      regionalProject: {
        optionId: option.id, type: definition, regionId: regionRegion.id, scale,
        financingMethod: input.financingMethod || 'development-program',
        name: `${regionRegion.name} ${option.label}`
      }
    },
    program: { type: 'society-program', domain: 'regional', programId: option.id, name: `${regionRegion.name} ${option.label}`, months: 24, category: 'regional' },
    source: 'regional-management',
    priority: regionRegion.type === 'rural' ? 'high' : 'normal'
  }, now);
  if (!result.ok) return result;
  const out = { ...result, option, region: regionRegion, message: result.proposal.status === 'delegated' ? `${option.label} approved under delegated authority.` : `${option.label} submitted for decision.` };
  return finalizeProposal(world, out, now, opts);
}

export function getRegionalOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureSocietyState(world, country);
  const regions = getCountryRegions(world, country.id);
  const projects = (world.infrastructure?.projects || []).filter((p) => String(p.countryId) === String(country.id) || (p.countryIds || []).map(String).includes(String(country.id)));
  const shareFor = (type) => state.regional.budgetShares[type] ?? 0.33;
  return {
    countryId: String(country.id),
    regions: regions.map((region) => ({
      id: region.id, name: region.name, type: region.type,
      developmentLevel: round(region.developmentLevel, 1),
      quality: round(region.quality, 1),
      accessibility: round(region.accessibility, 1),
      connectivity: round(region.connectivity, 1),
      capacity: round(region.capacity, 1),
      condition: round(region.condition, 1),
      damage: round(region.damage || 0, 1),
      budgetShare: shareFor(region.type),
      activeProjects: projects.filter((p) => !['completed', 'cancelled'].includes(p.status) && region.projectIds?.includes(p.id)).length,
      totalProjects: region.projectIds?.length || 0
    })),
    budgetShares: { ...state.regional.budgetShares },
    options: REGIONAL_PROGRAM_OPTIONS,
    programs: state.regional.programs,
    history: state.regional.history.slice(0, 10),
    activeRegionalProjects: projects.filter((p) => !['completed', 'cancelled'].includes(p.status)).length,
    note: 'Regions and construction projects are shared with the existing national infrastructure system.'
  };
}

export function advanceRegionalMonth(world, country, month) {
  const state = country.statecraft;
  if (!state?.regional) return;
  const shares = state.regional.budgetShares || { capital: 0.45, secondary: 0.35, rural: 0.2 };
  let regions = [];
  try { regions = getCountryRegions(world, country.id); } catch { regions = []; }
  const baseline = { capital: 0.45, secondary: 0.35, rural: 0.2 };
  for (const region of regions) {
    const share = shares[region.type] ?? 0.33;
    const diff = share - (baseline[region.type] ?? 0.33);
    if (Math.abs(diff) > 0.001) {
      const adjustment = clamp(diff * 0.35, -0.12, 0.16);
      region.quality = round(clamp((region.quality ?? 50) + adjustment, 5, 98), 2);
      region.developmentLevel = round(clamp((region.developmentLevel ?? 50) + adjustment * 0.7, 5, 98), 2);
    }
  }
  for (const program of state.regional.programs || []) {
    if (program.status !== 'active') continue;
    if (program.projectId) {
      const live = (world.infrastructure?.projects || []).find((p) => p.id === program.projectId);
      if (live?.status === 'completed' || live?.status === 'operating') program.status = 'operating';
      if (live?.status === 'cancelled') program.status = 'cancelled';
    }
  }
  state.regional.lastUpdatedMonth = month;
}

/* ------------------------------------------------------------------ */
/* Environment & climate                                               */
/* ------------------------------------------------------------------ */

export function joinClimateAgreement(world, countryId, agreementId, pledge = {}, month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  const agreement = CLIMATE_AGREEMENT_BY_ID[agreementId];
  if (!country || !agreement) return { ok: false, reason: 'Agreement or country not found.' };
  const expansion = ensureExpansionState(world);
  const now = month || currentMonth(world);
  if (expansion.climateAgreements.some((m) => m.agreementId === agreementId && m.countryId === String(country.id) && m.status === 'active')) {
    return { ok: false, reason: 'Country is already a party to this agreement.' };
  }
  const state = ensureSocietyState(world, country);
  const env = state.environment;
  const reductionPct = clamp(Number(pledge.reductionPct) || (agreement.id === 'paris-2015' ? 30 : agreement.id === 'kyoto-1997' ? 18 : 12), 5, 80);
  const baseline = env.emissionsIndex;
  const targetEmissionsIndex = round(baseline * (1 - reductionPct / 100), 1);
  const result = createProposal(world, countryId, {
    ministryId: 'environment',
    title: `Join ${agreement.name}`,
    issue: `${agreement.objective}`,
    analysis: `Joining commits the government to report progress and pursue a pledge to reduce the national emissions intensity index by ${reductionPct}% (from ${round(baseline, 1)} toward ${targetEmissionsIndex}). Compliance is tracked against real energy, production and environment indicators. Non-compliance carries reputational costs but the agreement has no automatic enforcement army.`,
    recommendation: `Accede to ${agreement.name} with a ${reductionPct}% emissions-intensity pledge.`,
    costUsd: 0,
    effects: {
      approval: 0.2,
      reputation: 2.5,
      climateAgreement: { agreementId: agreement.id, reductionPct, baselineEmissionsIndex: baseline, targetEmissionsIndex }
    },
    program: null,
    source: 'environment-policy',
    priority: 'high'
  }, now);
  if (!result.ok) return result;
  return finalizeProposal(world, { ...result, agreement, message: result.proposal.status === 'delegated' ? `Acceded to ${agreement.name}.` : `Accession to ${agreement.name} submitted for decision.` }, now, opts);
}

function joinClimateAgreementEffect(world, country, payload, month) {
  const agreement = CLIMATE_AGREEMENT_BY_ID[payload?.agreementId];
  if (!agreement) return;
  const expansion = ensureExpansionState(world);
  const state = ensureSocietyState(world, country);
  const env = state.environment;
  const reductionPct = clamp(Number(payload.reductionPct) || 25, 5, 80);
  const baseline = Number.isFinite(payload.baselineEmissionsIndex) ? payload.baselineEmissionsIndex : env.emissionsIndex;
  const existing = expansion.climateAgreements.find((m) => m.agreementId === agreement.id && m.countryId === String(country.id));
  const entry = existing || { id: `climate-${expansion.nextId++}`, agreementId: agreement.id, countryId: String(country.id), joinedMonth: month, pledge: {}, complianceScore: 100, history: [] };
  entry.status = 'active';
  entry.joinedMonth = month;
  entry.pledge = { reductionPct, baselineEmissionsIndex: round(baseline, 1), targetEmissionsIndex: round(baseline * (1 - reductionPct / 100), 1), pledgeText: agreement.defaultPledge };
  entry.complianceScore = 100;
  entry.lastReviewedMonth = month;
  entry.history ||= [];
  entry.history.unshift({ month, type: 'acceded', detail: `Acceded with a ${reductionPct}% emissions-intensity reduction pledge.` });
  if (!existing) expansion.climateAgreements.push(entry);
  state.culture.softPower = round(clamp(state.culture.softPower + 1.5, 3, 99), 2);
  addHistory(state.environment, { month, type: 'agreement', title: `Joined ${agreement.name}`, detail: `Pledge: ${reductionPct}% reduction from baseline emissions-intensity index ${round(baseline, 1)}.` });
  const minister = state.ministries.find((m) => m.ministryId === 'environment');
  pushMinisterDecision(country, minister, { month, type: 'treaty', title: `Acceded to ${agreement.name}`, detail: `Emissions-intensity reduction pledge: ${reductionPct}%.` });
}

export function withdrawClimateAgreement(world, countryId, agreementId, month = null) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const expansion = ensureExpansionState(world);
  const entry = expansion.climateAgreements.find((m) => m.agreementId === agreementId && m.countryId === String(country.id) && m.status === 'active');
  if (!entry) return { ok: false, reason: 'No active membership found for this agreement.' };
  const now = month || currentMonth(world);
  entry.status = 'withdrawn';
  entry.withdrawnMonth = now;
  entry.history.unshift({ month: now, type: 'withdrawn', detail: 'Country withdrew from the agreement.' });
  bumpReputation(country, -4);
  const state = ensureSocietyState(world, country);
  state.culture.softPower = round(clamp(state.culture.softPower - 3, 3, 99), 2);
  addHistory(state.environment, { month: now, type: 'agreement', title: `Withdrew from ${CLIMATE_AGREEMENT_BY_ID[agreementId]?.name || agreementId}`, detail: 'International reputational cost incurred.' });
  return { ok: true, membership: entry, message: `Withdrew from ${CLIMATE_AGREEMENT_BY_ID[agreementId]?.name || agreementId}.` };
}

export function triggerClimateEvent(world, countryId, typeId = 'drought', month = null, options = {}) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const type = CLIMATE_EVENT_BY_ID[typeId] || CLIMATE_EVENT_TYPES[0];
  const state = ensureSocietyState(world, country);
  const env = state.environment;
  const now = month || currentMonth(world);
  const severity = clamp(Number(options.severity) || type.severity || 2, 1, 5);
  const monthsRemaining = Math.max(1, Math.round(Number(options.months) || 2 + Math.round(severity)));
  const event = {
    id: `clim-${env.activeEvents.length + 1}-${hash32(`${country.id}|${now}|${type.id}`) % 10000}`,
    type: type.id, label: type.label, startedMonth: now, monthsRemaining, monthsTotal: monthsRemaining,
    severity: round(severity, 1), cause: options.cause || 'Modelled climate hazard'
  };
  env.activeEvents.unshift(event);
  if (env.activeEvents.length > 4) env.activeEvents.length = 4;
  env.waterStress = round(clamp(env.waterStress + (type.waterStress || 0) * severity * 0.6, 3, 99), 2);
  env.pollutionIndex = round(clamp(env.pollutionIndex + (type.pollution || 0) * severity * 0.5, 4, 96), 2);
  env.climateResilience = round(clamp(env.climateResilience + (type.resilience || -4) * severity * 0.5, 4, 98), 2);
  env.biodiversityIndex = round(clamp(env.biodiversityIndex - (type.id === 'wildfire' ? 3.5 : 1.2) * severity, 4, 98), 2);
  bumpGrowth(country, -(type.growth || 0.35) * severity);
  bumpApproval(country, -0.25 * severity);
  try {
    const damage = damageInfrastructure(world, country.id, Math.min(5, Math.max(1, Math.round(severity))), now, `${type.label} (climate hazard)`);
    event.infrastructureDamage = Boolean(damage?.ok) || Boolean(damage?.damaged);
  } catch { event.infrastructureDamage = false; }
  addHistory(env, {
    month: now, type: 'disaster', title: `${type.label} (severity ${severity})`,
    detail: `Expected to persist ${monthsRemaining} month(s). Emergency preparedness ${round(env.disasterPreparedness, 0)}/100 shapes the damage.`
  });
  const minister = state.ministries.find((m) => m.ministryId === 'environment');
  pushMinisterDecision(country, minister, {
    month: now, type: 'crisis', title: `${type.label} response activated`,
    detail: `Severity ${severity}; water stress, resilience and infrastructure impacts recorded.`, effects: { waterStress: type.waterStress, growth: -(type.growth || 0.35) }
  });
  return { ok: true, event, environment: env };
}

export function getEnvironmentOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureSocietyState(world, country);
  const env = state.environment;
  const expansion = ensureExpansionState(world);
  const memberships = expansion.climateAgreements.filter((m) => m.countryId === String(country.id) || m.agreementId);
  const myMemberships = memberships.filter((m) => m.countryId === String(country.id));
  const energy = ensureEnergyState(world, country);
  return {
    countryId: String(country.id),
    environment: env,
    energy: { renewableSharePct: energy.renewableSharePct, importDependencyPct: energy.importDependencyPct, supplySecurityIndex: energy.supplySecurityIndex },
    programmes: catalogueOptions(country, ENVIRONMENT_PROGRAMS),
    climateAgreements: CLIMATE_AGREEMENTS.map((agreement) => {
      const membership = myMemberships.find((m) => m.agreementId === agreement.id && m.status === 'active') || myMemberships.filter((m) => m.agreementId === agreement.id).sort((a, b) => (b.joinedMonth || '').localeCompare(a.joinedMonth || ''))[0] || null;
      return { ...agreement, membership };
    }),
    activeEvents: env.activeEvents,
    history: env.history.slice(0, 12),
    emissionsProgress: myMemberships.some((m) => m.status === 'active')
      ? myMemberships.filter((m) => m.status === 'active').map((m) => ({
        agreementId: m.agreementId, name: CLIMATE_AGREEMENT_BY_ID[m.agreementId]?.name,
        baseline: m.pledge.baselineEmissionsIndex, target: m.pledge.targetEmissionsIndex,
        current: env.emissionsIndex, complianceScore: m.complianceScore
      }))
      : [],
    emergencyPreparedness: env.disasterPreparedness,
    note: 'Environmental indicators are modelled indices. Active hazards affect infrastructure, growth, health and food production through linked systems.'
  };
}

export function advanceEnvironmentMonth(world, country, month, opts = {}) {
  const state = country.statecraft;
  if (!state?.environment) return;
  const env = ensureSocietyState(world, country).environment;
  const profile = getCountryProfile(country);
  const energy = ensureEnergyState(world, country);
  env.renewableSharePct = energy.renewableSharePct;
  const health = state.healthcare || {};
  const activeEvents = env.activeEvents || [];
  if (opts.randomEvents !== false && activeEvents.length < 1 && monthIndex(month) % 6 === 0 && env.climateRiskIndex > 25) {
    const roll = seeded(`${country.id}|${month}|climate-hazard`, 0, 1);
    if (roll < clamp(env.climateRiskIndex / 100 * 0.16, 0, 0.16)) {
      const types = profile.climate === 'desert' ? ['drought', 'heatwave'] : profile.climate === 'tropical' || profile.climate === 'monsoon' ? ['flood', 'storm', 'drought'] : profile.climate === 'cold' ? ['storm', 'flood'] : ['drought', 'flood', 'heatwave', 'wildfire', 'storm'];
      const type = types[Math.floor(seeded(`${country.id}|${month}|hazard-type`, 0, types.length))];
      triggerClimateEvent(world, country.id, type, month, { severity: 1 + Math.round(seeded(`${country.id}|${month}|hazard-sev`, 0, 2)) });
    }
  }
  for (const event of [...env.activeEvents]) {
    if (event.startedMonth === month) continue;
    event.monthsRemaining = Math.max(0, (event.monthsRemaining || 1) - 1);
    bumpGrowth(country, -0.05 * (event.severity || 2));
    if ((event.severity || 2) >= 3) bumpApproval(country, -0.12);
    if (event.monthsRemaining <= 0) {
      env.activeEvents = env.activeEvents.filter((e) => e.id !== event.id);
      addHistory(env, { month, type: 'recovery', title: `${event.label} receded`, detail: 'Emergency phase ended; recovery and repair continue through regional systems.' });
      env.waterStress = round(clamp(env.waterStress - 2.5, 3, 99), 2);
    }
  }
  const droughtActive = env.activeEvents.some((e) => e.type === 'drought' || e.type === 'heatwave');
  const pollutionTarget = round(clamp(26 + (profile.industry * 0.16) - profile.researchCapacity * 0.12 - (energy.renewableSharePct * 0.12) - (env.restorationIndex - 50) * 0.08, 12, 78), 1);
  env.pollutionIndex = round(clamp(env.pollutionIndex + (pollutionTarget - env.pollutionIndex) * 0.08 + seeded(`${country.id}|${month}|pollution`, -0.4, 0.4), 4, 96), 2);
  const emissionsTarget = round(clamp(env.baselineEmissionsIndex * (1 - (energy.renewableSharePct - profile.energyMix.hydro) * 0.008) - (env.restorationIndex - 50) * 0.06, 8, 92), 1);
  env.emissionsIndex = round(clamp(env.emissionsIndex + (emissionsTarget - env.emissionsIndex) * 0.07 + seeded(`${country.id}|${month}|emissions`, -0.3, 0.3), 5, 96), 2);
  const stressBaseline = clamp(profile.waterStress - (env.restorationIndex - 50) * 0.18 - (env.wasteManagementIndex - 50) * 0.06, 4, 98);
  env.waterStress = round(clamp(env.waterStress + (stressBaseline + (droughtActive ? 8 : 0) - env.waterStress) * 0.09, 3, 99), 2);
  const resilienceTarget = clamp(100 - env.climateRiskIndex * 0.62 - env.waterStress * 0.18 + (state.regional ? 0 : 0) + env.disasterPreparedness * 0.12 - (droughtActive ? 4 : 0), 8, 96);
  env.climateResilience = round(clamp(env.climateResilience + (resilienceTarget - env.climateResilience) * 0.06, 4, 98), 2);
  env.disasterPreparedness = round(clamp(env.disasterPreparedness + (clamp(46 + profile.infrastructure * 0.2 + env.climateResilience * 0.16, 10, 92) - env.disasterPreparedness) * 0.025, 4, 98), 2);
  env.biodiversityIndex = round(clamp(env.biodiversityIndex + (clamp(62 + (env.restorationIndex - 50) * 0.3 - env.pollutionIndex * 0.25, 8, 94) - env.biodiversityIndex) * 0.04, 4, 98), 2);
  env.restorationIndex = round(clamp(env.restorationIndex + (50 - env.restorationIndex) * 0.008, 5, 98), 2);
  env.agricultureResilience = round(clamp(env.agricultureResilience + (clamp(100 - env.waterStress * 0.5 - env.climateRiskIndex * 0.22 - (droughtActive ? 10 : 0), 8, 92) - env.agricultureResilience) * 0.05, 4, 98), 2);
  if (droughtActive && env.agricultureResilience < 35) bumpGrowth(country, -0.08);
  env.lastUpdatedMonth = month;

  /* Climate agreement compliance tracking */
  const expansion = ensureExpansionState(world);
  for (const membership of expansion.climateAgreements) {
    if (membership.countryId !== String(country.id) || membership.status !== 'active') continue;
    if (membership.lastReviewedMonth === month) continue;
    membership.lastReviewedMonth = month;
    const target = membership.pledge.targetEmissionsIndex;
    const gap = Math.max(0, env.emissionsIndex - target);
    const progressPenalty = clamp(gap * 2.2, 0, 70);
    const gapToBaseline = Math.abs(membership.pledge.baselineEmissionsIndex - target);
    const achieved = gapToBaseline > 0 ? clamp((membership.pledge.baselineEmissionsIndex - env.emissionsIndex) / gapToBaseline, 0, 1) : 1;
    const targetScore = membership.pledge.baselineEmissionsIndex * (1 - membership.pledge.reductionPct / 100);
    const compliant = env.emissionsIndex <= targetScore * 1.08 || achieved >= 0.85;
    membership.complianceScore = Math.round(clamp(100 - progressPenalty + (compliant ? 12 : 0), 0, 100));
    membership.lastCompliance = membership.complianceScore;
    if (membership.complianceScore < 55) {
      bumpReputation(country, -0.35);
      membership.history.unshift({ month, type: 'compliance-warning', detail: `Compliance score ${membership.complianceScore}; emissions index ${env.emissionsIndex} versus target ${target}.` });
      if (membership.history.length > 12) membership.history.length = 12;
    } else if (membership.complianceScore >= 82) {
      bumpReputation(country, 0.08);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Healthcare                                                          */
/* ------------------------------------------------------------------ */

export function triggerHealthEmergency(world, countryId, typeId = 'respiratory-outbreak', month = null, options = {}) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const type = HEALTH_EMERGENCY_TYPE_BY_ID[typeId] || HEALTH_EMERGENCY_TYPES[0];
  const state = ensureSocietyState(world, country);
  const health = state.healthcare;
  const now = month || currentMonth(world);
  if (health.emergencies.some((e) => e.typeId === type.id && e.status === 'active')) {
    return { ok: false, reason: `A ${type.label.toLowerCase()} is already active.` };
  }
  if (health.emergencies.filter((e) => e.status === 'active').length >= 2) return { ok: false, reason: 'Two health emergencies are already active; resolve capacity first.' };
  const severity = round(clamp(Number(options.severity) || 2, 1, 5), 1);
  const emergency = {
    id: `heal-${hash32(`${country.id}|${now}|${type.id}`) % 100000}`,
    typeId: type.id,
    label: type.label,
    startedMonth: now,
    status: 'active',
    severity,
    peakSeverity: severity,
    spreadIndex: round(clamp(30 + type.contagion * 2 + seeded(`${country.id}|${now}|spread`, -8, 12), 5, 95), 1),
    monthsActive: 0,
    measures: [],
    economicDrag: type.economicDrag,
    resolvedMonth: null,
    publicTrust: round(health.preparedness, 1)
  };
  health.emergencies.unshift(emergency);
  if (health.emergencies.length > 8) health.emergencies.length = 8;
  addHistory(health, {
    month: now, type: 'emergency', title: `${type.label} declared`,
    detail: `Initial severity ${severity}/5; system capacity ${round(health.capacity, 0)}/100, preparedness ${round(health.preparedness, 0)}/100.`
  });
  bumpGrowth(country, -0.08 * severity);
  bumpApproval(country, -0.4 * severity);
  const minister = state.ministries.find((m) => m.ministryId === 'health');
  pushMinisterDecision(country, minister, {
    month: now, type: 'crisis', title: `${type.label} emergency declared`,
    detail: `Health ministry activated emergency protocols. Severity ${severity}/5.`, effects: {}
  });
  return { ok: true, emergency, healthcare: health };
}

export function respondToHealthEmergency(world, countryId, emergencyId, actionId, month = null) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const state = ensureSocietyState(world, country);
  const health = state.healthcare;
  const emergency = health.emergencies.find((e) => e.id === emergencyId && e.status === 'active');
  if (!emergency) return { ok: false, reason: 'Active health emergency not found.' };
  const action = HEALTH_EMERGENCY_ACTION_BY_ID[actionId];
  if (!action) return { ok: false, reason: 'Unknown emergency action.' };
  const now = month || currentMonth(world);
  const gdp = Math.max(1, Number(country.economy?.gdp) || getCountryProfile(country).gdp || 1);
  const costUsd = round(Math.max(0, gdp * (action.costShareGdp || 0)), 0);
  if (costUsd > 0) {
    try { chargeTreasury(country, costUsd); } catch { /* guarded */ }
  }
  const effect = action.effect || {};
  if (Number.isFinite(effect.severity)) emergency.severity = round(clamp(emergency.severity + effect.severity, 0, 5), 2);
  if (Number.isFinite(effect.spread)) emergency.spreadIndex = round(clamp(emergency.spreadIndex + effect.spread, 0, 100), 2);
  if (Number.isFinite(effect.capacity)) health.capacity = round(clamp(health.capacity + effect.capacity, 4, 99), 2);
  if (Number.isFinite(effect.trust)) { emergency.publicTrust = round(clamp(emergency.publicTrust + effect.trust, 0, 100), 2); health.emergencyPreparedness = round(clamp(health.emergencyPreparedness + effect.trust * 0.5, 4, 99), 2); }
  if (Number.isFinite(effect.approval)) bumpApproval(country, effect.approval * 0.5);
  if (Number.isFinite(effect.growth)) bumpGrowth(country, effect.growth);
  emergency.measures.push({ actionId: action.id, label: action.label, month: now, costUsd });
  health.emergencyPreparedness = round(clamp(health.emergencyPreparedness + 0.5, 4, 99), 2);
  addHistory(health, {
    month: now, type: 'emergency-response', title: action.label,
    detail: `Applied to ${emergency.label}; severity now ${emergency.severity}/5, spread index ${emergency.spreadIndex}. Cost ${formatUsdShort(costUsd)}.`
  });
  const minister = state.ministries.find((m) => m.ministryId === 'health');
  pushMinisterDecision(country, minister, {
    month: now, type: 'crisis-action', title: `${action.label} — ${emergency.label}`,
    detail: `${action.description} Severity ${emergency.severity}/5.`, effects: { severity: effect.severity, spread: effect.spread }
  });
  if (emergency.severity <= 0.5) {
    emergency.status = 'resolved';
    emergency.resolvedMonth = now;
    addHistory(health, { month: now, type: 'emergency-ended', title: `${emergency.label} contained`, detail: 'Severity fell below the active threshold.' });
  }
  return {
    ok: true, emergency, costUsd,
    message: `${action.label} applied. Severity ${emergency.severity}/5, spread index ${emergency.spreadIndex}.`
  };
}

export function getHealthcareOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureSocietyState(world, country);
  const health = state.healthcare;
  const active = health.emergencies.filter((e) => e.status === 'active');
  return {
    countryId: String(country.id),
    healthcare: health,
    activeEmergencies: active,
    pastEmergencies: health.emergencies.filter((e) => e.status !== 'active').slice(0, 6),
    programmes: catalogueOptions(country, HEALTH_PROGRAMS),
    emergencyTypes: HEALTH_EMERGENCY_TYPES,
    emergencyActions: HEALTH_EMERGENCY_ACTIONS.map((action) => ({
      ...action, costUsd: round(Math.max(0, (Number(country.economy?.gdp) || getCountryProfile(country).gdp || 0) * action.costShareGdp), 0)
    })),
    capacityUtilizationPct: Math.round(clamp((health.emergencyPreparedness + active.reduce((s, e) => s + e.severity * 12, 0)) / Math.max(40, health.capacity) * 100, 0, 160)),
    lastUpdatedMonth: health.lastUpdatedMonth,
    note: 'Emergency severity and spread are modelled from capacity, preparedness and the chosen ministerial actions; they feed growth, approval and trust.'
  };
}

export function advanceHealthMonth(world, country, month) {
  const state = country.statecraft;
  if (!state?.healthcare) return;
  const health = ensureSocietyState(world, country).healthcare;
  const env = state.environment;
  for (const emergency of [...health.emergencies]) {
    if (emergency.status !== 'active') continue;
    const type = HEALTH_EMERGENCY_TYPE_BY_ID[emergency.typeId] || HEALTH_EMERGENCY_TYPES[0];
    emergency.monthsActive = (emergency.monthsActive || 0) + 1;
    const protection = clamp((health.preparedness + health.capacity + health.emergencyPreparedness + emergency.publicTrust) / 4, 10, 95);
    const spreadPressure = emergency.severity * type.contagion * 0.22 * (1 - protection / 160);
    const severityPressure = emergency.severity * (1 - health.capacity / 160) * 0.42 - health.capacity * 0.008;
    emergency.spreadIndex = round(clamp(emergency.spreadIndex + spreadPressure - protection * 0.055, 0, 100), 2);
    emergency.severity = round(clamp(emergency.severity + severityPressure - (emergency.measures.length ? 0.12 : 0), 0, 5), 2);
    emergency.peakSeverity = Math.max(emergency.peakSeverity || emergency.severity, emergency.severity);
    if (emergency.severity >= 3.5) {
      bumpApproval(country, -0.45);
      bumpGrowth(country, -(type.economicDrag || 0.2) * emergency.severity * 0.35);
      if (emergency.severity >= 4.5) health.capacity = round(clamp(health.capacity - 0.8, 4, 99), 2);
    } else {
      bumpGrowth(country, -(type.economicDrag || 0.2) * emergency.severity * 0.2);
    }
    if (emergency.severity <= 0.6 || emergency.monthsActive > 12) {
      emergency.status = 'resolved';
      emergency.resolvedMonth = month;
      addHistory(health, {
        month, type: 'emergency-ended', title: `${emergency.label} resolved`,
        detail: `Contained after ${emergency.monthsActive} month(s); peak severity ${emergency.peakSeverity}/5.`
      });
    }
  }
  const activeCount = health.emergencies.filter((e) => e.status === 'active').length;
  const envPenalty = env ? (env.pollutionIndex - 40) * 0.01 : 0;
  const baseTarget = getCountryProfile(country).healthcare;
  health.emergencyPreparedness = round(clamp(health.emergencyPreparedness + (activeCount ? -0.2 : 0.15), 4, 99), 2);
  health.preparedness = round(clamp(health.preparedness + (clamp(38 + health.capacity * 0.36 + (state.regional ? 0 : 0) - activeCount * 5, 12, 92) - health.preparedness) * 0.05 - envPenalty * 0.02, 4, 98), 2);
  health.quality = round(clamp(health.quality + (clamp(baseTarget * 0.92 + health.workforce * 0.12 + (state.education?.quality || 50) * 0.06 - activeCount * 4, 8, 96) - health.quality) * 0.025, 4, 98), 2);
  health.lastUpdatedMonth = month;
}

/* ------------------------------------------------------------------ */
/* Education                                                           */
/* ------------------------------------------------------------------ */

export function getEducationOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureSocietyState(world, country);
  return {
    countryId: String(country.id),
    education: state.education,
    programmes: catalogueOptions(country, EDUCATION_PROGRAMS),
    history: state.education.history.slice(0, 10),
    note: 'Education indicators link to workforce quality, research output and long-run productivity.'
  };
}

export function advanceEducationMonth(world, country, month) {
  const state = country.statecraft;
  if (!state?.education) return;
  const edu = ensureSocietyState(world, country).education;
  const profile = getCountryProfile(country);
  const env = state.environment;
  const base = profile.education;
  edu.enrollmentPct = round(clamp(edu.enrollmentPct + (clamp(48 + base * 0.48 + edu.access * 0.08 - (env?.waterStress > 70 ? 2 : 0), 25, 99) - edu.enrollmentPct) * 0.03, 20, 99.5), 2);
  edu.quality = round(clamp(edu.quality + (clamp(base * 0.95 + edu.teacherSupply * 0.12 + (state.science?.researchOutput || 50) * 0.05 - (state.healthcare?.emergencies?.some((e) => e.status === 'active') ? 2 : 0), 8, 97) - edu.quality) * 0.025, 5, 98), 2);
  edu.researchOutput = round(clamp(edu.researchOutput + (clamp((state.science?.researchOutput ?? profile.researchCapacity) * 0.85 + edu.higherEducationPct * 0.15, 5, 97) - edu.researchOutput) * 0.04, 5, 98), 2);
  edu.workforceQuality = round(clamp(edu.workforceQuality + (clamp(edu.quality * 0.45 + edu.vocationalPct * 0.35 + edu.digitalIndex * 0.2, 8, 97) - edu.workforceQuality) * 0.04, 5, 98), 2);
  edu.lastUpdatedMonth = month;
}

/* ------------------------------------------------------------------ */
/* Migration & humanitarian affairs                                    */
/* ------------------------------------------------------------------ */

export function triggerMigrationCrisis(world, countryId, month = null, options = {}) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const state = ensureSocietyState(world, country);
  const migration = state.migration;
  const now = month || currentMonth(world);
  if (migration.crisis?.active) return { ok: false, reason: 'A migration crisis is already active.' };
  const pressure = clamp(Number(options.pressure) || 3, 1, 5);
  const months = Math.max(2, Math.round(Number(options.months) || 4));
  const pop = Math.max(1e5, getCountryProfile(country).population || 1e6);
  migration.crisis = {
    active: true, startedMonth: now, monthsRemaining: months, monthsTotal: months,
    pressure, origin: options.origin || 'Regional conflict and displacement',
    inflowPerMonth: Math.round(pop * 0.00035 * pressure / 12 + 200),
    totalInflow: 0
  };
  addHistory(migration, {
    month: now, type: 'crisis', title: 'Displacement crisis on the border',
    detail: `${migration.crisis.origin}. Estimated inflow pressure ${pressure}/5; reception capacity ${round(migration.receptionCapacity, 0)}/100.`
  });
  bumpApproval(country, -1.2 * pressure * 0.4);
  bumpStability(country, -0.5 * pressure * 0.3);
  const minister = state.ministries.find((m) => m.ministryId === 'migration');
  pushMinisterDecision(country, minister, {
    month: now, type: 'crisis', title: 'Migration crisis response activated',
    detail: `${migration.crisis.origin}; pressure ${pressure}/5. Reception, screening and humanitarian programmes are available.`, effects: {}
  });
  return { ok: true, crisis: migration.crisis };
}

export function takeMigrationAction(world, countryId, actionId, month = null) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const action = AID_ACTION_BY_ID[actionId];
  if (!action) return { ok: false, reason: 'Unknown humanitarian action.' };
  const state = ensureSocietyState(world, country);
  const migration = state.migration;
  const now = month || currentMonth(world);
  const gdp = Math.max(1, Number(country.economy?.gdp) || getCountryProfile(country).gdp || 1);
  const costUsd = round(Math.max(0, gdp * action.costShareGdp), 0);
  if (costUsd > 0) { try { chargeTreasury(country, costUsd); } catch { /* guarded */ } }
  applyMigrationDelta(migration, action.effect || {}, 1);
  if (action.effect?.humanitarian) migration.humanitarianScore = round(clamp(migration.humanitarianScore + action.effect.humanitarian * 0.5, 4, 99), 2);
  if (action.effect?.reputation) bumpReputation(country, action.effect.reputation);
  const minister = state.ministries.find((m) => m.ministryId === 'migration');
  pushMinisterDecision(country, minister, {
    month: now, type: 'humanitarian', title: action.name,
    detail: `${action.description} Cost ${formatUsdShort(costUsd)}.`, effects: action.effect || {}
  });
  addHistory(migration, { month: now, type: 'action', title: action.name, detail: `Cost ${formatUsdShort(costUsd)}.` });
  return { ok: true, action, costUsd, migration, message: `${action.name} implemented.` };
}

export function getMigrationOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureSocietyState(world, country);
  return {
    countryId: String(country.id),
    migration: state.migration,
    crisis: state.migration.crisis?.active ? state.migration.crisis : null,
    programmes: catalogueOptions(country, MIGRATION_PROGRAMS),
    aidActions: AID_ACTIONS.map((a) => ({ ...a, costUsd: Math.round(Math.max(0, (Number(country.economy?.gdp) || getCountryProfile(country).gdp || 0) * a.costShareGdp)) })),
    note: 'Migration status distinguishes regular mobility, asylum processing and humanitarian protection. Actions fund real reception, processing and integration capacity.'
  };
}

export function advanceMigrationMonth(world, country, month) {
  const state = country.statecraft;
  if (!state?.migration) return;
  const migration = ensureSocietyState(world, country).migration;
  const profile = getCountryProfile(country);
  const pop = Math.max(1e5, profile.population || 1e6);
  const crisis = migration.crisis;
  if (crisis?.active) {
    const inflow = Math.max(50, Math.round(crisis.inflowPerMonth * (1 - (migration.receptionCapacity - 50) / 250)));
    migration.migrants += inflow;
    migration.asylumBacklog += Math.round(inflow * 0.3);
    crisis.totalInflow = (crisis.totalInflow || 0) + inflow;
    crisis.monthsRemaining = Math.max(0, crisis.monthsRemaining - 1);
    const strain = clamp(crisis.pressure * (migration.receptionCapacity < 55 ? 2 : 1), 1, 6);
    migration.integrationIndex = round(clamp(migration.integrationIndex - strain * 0.55, 4, 99), 2);
    migration.humanitarianScore = round(clamp(migration.humanitarianScore - strain * 0.25, 4, 99), 2);
    bumpApproval(country, -0.35 * strain);
    bumpStability(country, -0.18 * strain);
    if (migration.receptionCapacity < 45) bumpGrowth(country, -0.06);
    if (crisis.monthsRemaining <= 0) {
      crisis.active = false;
      crisis.endedMonth = month;
      addHistory(migration, { month, type: 'crisis-ended', title: 'Displacement crisis subsided', detail: `Total recorded inflow ${crisis.totalInflow} people over ${crisis.monthsTotal} month(s).` });
    }
  }
  const processing = Math.max(30, Math.round((migration.borderCapacity + migration.receptionCapacity) / 100 * 150 * (1 + (migration.integrationIndex - 50) / 150)));
  migration.asylumBacklog = Math.max(0, migration.asylumBacklog - processing + (crisis?.active ? 0 : Math.round(pop * 0.00001)));
  const backlogPressure = clamp(migration.asylumBacklog / Math.max(1000, pop * 0.00025), 0, 100);
  migration.integrationIndex = round(clamp(migration.integrationIndex + (clamp(48 + migration.humanitarianScore * 0.22 + migration.receptionCapacity * 0.16 - backlogPressure * 0.1, 8, 92) - migration.integrationIndex) * 0.035, 4, 98), 2);
  migration.humanitarianScore = round(clamp(migration.humanitarianScore + (clamp(42 + migration.receptionCapacity * 0.28 + migration.integrationIndex * 0.18 + migration.borderCapacity * 0.12, 8, 94) - migration.humanitarianScore) * 0.025, 4, 98), 2);
  const newShare = clamp(migration.migrants / pop * 100, 0.1, 95);
  migration.migrantStockSharePct = round(newShare, 2);
  migration.workforceContribution = round(clamp(1.5 + newShare * 0.45 + migration.laborMigration * 0.03, 1, 25), 2);
  migration.remittanceInflowUsdBn = round(Math.max(0.05, (profile.gdp * (newShare / 100) * 0.42) / 1e9), 2);
  migration.lastUpdatedMonth = month;
}

/* ------------------------------------------------------------------ */
/* Science & technology                                                */
/* ------------------------------------------------------------------ */

export function launchScienceProject(world, countryId, input = {}, month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const cat = SCIENCE_CATEGORY_BY_ID[input.categoryId || 'ai'];
  if (!cat) return { ok: false, reason: 'Choose a valid science category.' };
  const state = ensureSocietyState(world, country);
  const now = month || currentMonth(world);
  const scale = clamp(Number(input.scale) || 1, 0.5, 2);
  const gdp = Math.max(0, Number(country.economy?.gdp) || getCountryProfile(country).gdp || 0);
  const costUsd = round(clamp(gdp * 0.0009 * scale, 4e6, Math.max(4e6, gdp * 0.02)), 0);
  const catState = state.science.categories[cat.id];
  const result = createProposal(world, countryId, {
    ministryId: 'science',
    title: `${cat.name} research programme`,
    issue: `National research capacity in ${cat.name.toLowerCase()}.`,
    analysis: `Current category level ${round(catState?.level ?? 0, 1)}/100; national research output ${round(state.science.researchOutput, 1)}/100. This programme funds research teams, equipment and open publication over 18 months. Expected cost ${formatUsdShort(costUsd)} at scale ${scale.toFixed(1)}.`,
    recommendation: `Approve the ${cat.name} programme and link it to technology-capacity and productivity outcomes.`,
    costUsd,
    effects: {
      approval: 0.4,
      scienceProject: { categoryId: cat.id, scale, name: input.name || `${cat.name} research programme` },
      scienceCategory: { categoryId: cat.id, delta: 2.2 * scale },
      outcomes: { technologyCapacity: 0.9 * scale }
    },
    program: { type: 'society-program', domain: 'science', programId: cat.id, name: `${cat.name} programme`, months: 18, category: 'science' },
    source: 'science-policy',
    priority: cat.id === 'ai' || cat.id === 'medicine' || cat.id === 'energy' ? 'high' : 'normal'
  }, now);
  if (!result.ok) return result;
  return finalizeProposal(world, { ...result, category: cat, costUsd, message: result.proposal.status === 'delegated' ? `${cat.name} programme approved under delegated authority.` : `${cat.name} programme submitted for decision.` }, now, opts);
}

export function establishSciencePartnership(world, countryId, partnerCountryId, categoryId = 'ai', month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  const partner = resolveCountry(world, partnerCountryId);
  if (!country || !partner) return { ok: false, reason: 'Choose valid partner countries.' };
  if (String(country.id) === String(partner.id)) return { ok: false, reason: 'Choose a different partner country.' };
  const cat = SCIENCE_CATEGORY_BY_ID[categoryId] || SCIENCE_CATEGORY_BY_ID.ai;
  const state = ensureSocietyState(world, country);
  const now = month || currentMonth(world);
  const gdp = Math.max(0, Number(country.economy?.gdp) || getCountryProfile(country).gdp || 0);
  const costUsd = round(clamp(gdp * 0.0005, 2e6, Math.max(2e6, gdp * 0.012)), 0);
  if (state.science.partnerships.some((p) => p.partnerCountryId === String(partner.id) && p.categoryId === cat.id && p.status === 'active')) {
    return { ok: false, reason: 'An active partnership already exists with this country in that category.' };
  }
  const result = createProposal(world, countryId, {
    ministryId: 'science',
    title: `Joint ${cat.name} research partnership with ${countryName(partner)}`,
    issue: `International research cooperation in ${cat.name.toLowerCase()}.`,
    analysis: `Partnership pools researchers, data and facilities with ${countryName(partner)}. National research output ${round(state.science.researchOutput, 1)}/100; partner research capacity ${round(getCountryProfile(partner).researchCapacity, 0)}/100. Estimated direct cost ${formatUsdShort(costUsd)}.`,
    recommendation: `Approve a reciprocal research and exchange partnership with ${countryName(partner)}.`,
    costUsd,
    effects: {
      approval: 0.3, reputation: 1,
      sciencePartnership: { partnerCountryId: String(partner.id), categoryId: cat.id, scale: 1 }
    },
    program: { type: 'society-program', domain: 'science', programId: `partnership-${cat.id}`, name: `${cat.name} partnership with ${countryName(partner)}`, months: 24, category: 'science' },
    source: 'science-policy',
    priority: 'normal'
  }, now);
  if (!result.ok) return result;
  return finalizeProposal(world, { ...result, partner, category: cat, message: result.proposal.status === 'delegated' ? 'Research partnership approved.' : 'Research partnership submitted for decision.' }, now, opts);
}

export function getScienceOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureSocietyState(world, country);
  const science = state.science;
  return {
    countryId: String(country.id),
    science,
    categories: SCIENCE_CATEGORIES.map((cat) => ({
      ...cat,
      ...(science.categories[cat.id] || { level: 20, output: 16, fundingUsd: 0, activeProjects: 0 })
    })),
    projects: science.projects,
    partnerships: science.partnerships,
    history: science.history.slice(0, 10),
    strategicNote: 'All research categories are abstract civilian research capacities. Dual-use topics remain at the level of research output and governance; no technical weaponisation content is modelled.'
  };
}

export function advanceScienceMonth(world, country, month) {
  const state = country.statecraft;
  if (!state?.science) return;
  const science = ensureSocietyState(world, country).science;
  const profile = getCountryProfile(country);
  const edu = state.education;
  science.researchOutput = round(clamp(science.researchOutput + (clamp(profile.researchCapacity * 0.85 + (edu?.higherEducationPct || 30) * 0.16 + (edu?.researchOutput || 50) * 0.08 - 4, 5, 97) - science.researchOutput) * 0.025, 5, 98), 2);
  science.innovationIndex = round(clamp(science.innovationIndex + (clamp(science.researchOutput * 0.55 + profile.industry * 0.2 + (state.science.partnerships.length * 2) + (state.production?.sectors ? 5 : 0), 8, 96) - science.innovationIndex) * 0.03, 5, 98), 2);
  science.patentsIndex = round(clamp(science.researchOutput * 0.72 + science.innovationIndex * 0.24, 4, 98), 2);
  for (const cat of Object.values(science.categories || {})) {
    cat.output = round(clamp(cat.output + (clamp(cat.level * 0.92 + science.researchOutput * 0.08, 4, 98) - cat.output) * 0.04, 4, 98), 2);
  }
  for (const project of science.projects || []) {
    if (project.status !== 'active') continue;
    project.monthsRemaining = Math.max(0, (project.monthsRemaining || 1) - 1);
    if (project.monthsRemaining <= 0) {
      project.status = 'completed';
      const cat = science.categories[project.categoryId];
      if (cat) cat.output = round(clamp(cat.output + 2.5, 4, 99), 2);
      addHistory(science, { month, type: 'project', title: `${project.name} completed`, detail: 'Research outputs transferred to the national knowledge base.' });
    }
  }
  science.lastUpdatedMonth = month;
}

/* ------------------------------------------------------------------ */
/* Tourism & connectivity                                              */
/* ------------------------------------------------------------------ */

export function setVisaPolicy(world, countryId, policyId, month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  const policy = VISA_POLICY_BY_ID[policyId];
  if (!country || !policy) return { ok: false, reason: 'Invalid visa policy option.' };
  const state = ensureSocietyState(world, country);
  if (state.tourism.visaPolicy === policy.id) return { ok: false, reason: 'This visa policy is already in force.' };
  const now = month || currentMonth(world);
  const result = createProposal(world, countryId, {
    ministryId: 'tourism',
    title: `Visa policy: ${policy.label}`,
    issue: 'Travel facilitation and border management.',
    analysis: `${policy.description} Current visa openness ${round(state.tourism.visaOpenness, 0)}/100; arrivals ${round(state.tourism.arrivalsM, 1)} million per year.`,
    recommendation: `Adopt ${policy.label.toLowerCase()}.`,
    costUsd: 0,
    effects: { approval: policy.approval, tourismPolicy: { policyId: policy.id } },
    program: null,
    source: 'tourism-policy',
    priority: 'normal'
  }, now);
  if (!result.ok) return result;
  return finalizeProposal(world, { ...result, policy, message: result.proposal.status === 'delegated' ? `Visa policy set to ${policy.label}.` : `Visa policy change submitted for decision.` }, now, opts);
}

export function getTourismOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureSocietyState(world, country);
  return {
    countryId: String(country.id),
    tourism: state.tourism,
    programmes: catalogueOptions(country, TOURISM_PROGRAMS),
    visaPolicies: VISA_POLICIES.map((p) => ({ ...p, active: state.tourism.visaPolicy === p.id })),
    history: state.tourism.history.slice(0, 10),
    arrivalsGrowthPct: state.tourism.baseArrivalsM > 0 ? round((state.tourism.arrivalsM / state.tourism.baseArrivalsM - 1) * 100, 1) : 0,
    revenueGrowthPct: state.tourism.baseRevenueBn > 0 ? round((state.tourism.revenueBn / state.tourism.baseRevenueBn - 1) * 100, 1) : 0,
    note: 'Arrivals, revenue and connectivity respond to visa policy, infrastructure, safety, sustainability and global health events.'
  };
}

export function advanceTourismMonth(world, country, month) {
  const state = country.statecraft;
  if (!state?.tourism) return;
  const tourism = ensureSocietyState(world, country).tourism;
  const profile = getCountryProfile(country);
  const env = state.environment;
  const health = state.healthcare;
  const connectivityTarget = clamp(32 + profile.infrastructure * 0.36 + (tourism.connectivity - 50) * 0.02 + (state.regional ? 0 : 0) + (profile.highIncome ? 10 : 0), 12, 96);
  tourism.connectivity = round(clamp(tourism.connectivity + (connectivityTarget - tourism.connectivity) * 0.03, 5, 99), 2);
  const activeHealth = health?.emergencies?.filter((e) => e.status === 'active') || [];
  const healthDrag = clamp(activeHealth.reduce((s, e) => s + e.severity, 0) * 0.09, 0, 0.65);
  const hazardDrag = (env?.activeEvents || []).some((e) => ['flood', 'storm', 'wildfire', 'heatwave'].includes(e.type)) ? 0.08 : 0;
  const sustainabilityDrag = clamp((45 - tourism.sustainabilityIndex) * 0.002, 0, 0.08);
  const policy = VISA_POLICY_BY_ID[tourism.visaPolicy] || VISA_POLICY_BY_ID.standard;
  const visaBoost = clamp((tourism.visaOpenness - 50) / 260, -0.18, 0.2);
  const connectivityBoost = clamp((tourism.connectivity - 50) / 220, -0.16, 0.24);
  const hotelBoost = clamp((tourism.hotelCapacityIndex - 50) / 300, -0.12, 0.18);
  const attractionBoost = clamp((tourism.attractionsIndex - 50) / 320, -0.1, 0.18);
  const promoBoost = clamp((tourism.promotionIndex - 50) / 500 + (tourism.arrivalsDeltaPct || 0) / 100, -0.12, 0.36);
  let arrivalsMultiplier = 1 + (tourism.arrivalsDeltaPct || 0) / 100 + visaBoost + connectivityBoost + hotelBoost + attractionBoost + promoBoost * 0.6 - healthDrag - hazardDrag - sustainabilityDrag;
  arrivalsMultiplier = clamp(arrivalsMultiplier, 0.25, 2.6);
  const seasonality = 1 - (tourism.seasonalityRisk || 20) / 500;
  const securityFactor = clamp(((country.government?.stability ?? 50) - 35) / 300 + 0.9, 0.72, 1.04);
  tourism.arrivalsM = round(Math.max(0.02, tourism.baseArrivalsM * arrivalsMultiplier * seasonality * securityFactor), 2);
  const revenuePerArrivalBase = tourism.baseArrivalsM > 0 ? tourism.baseRevenueBn / tourism.baseArrivalsM : 0.8;
  const spendQuality = 1 + (tourism.attractionsIndex - 50) / 400 + (tourism.sustainabilityIndex - 50) / 600 + (tourism.revenueDeltaPct || 0) / 100 + clamp((env?.pollutionIndex ? 40 - env.pollutionIndex : 0) / 400, -0.06, 0.08);
  tourism.revenueBn = round(Math.max(0.02, tourism.arrivalsM * revenuePerArrivalBase * spendQuality), 2);
  const gdp = Math.max(1, Number(country.economy?.gdp) || profile.gdp || 1);
  bumpGrowth(country, clamp((tourism.revenueBn * 1e9 / gdp) * 0.22 * (0.6 + arrivalsMultiplier * 0.2), 0, 0.16) * (tourism.arrivalsM >= tourism.baseArrivalsM * 0.8 ? 1 : -0.4));
  tourism.lastUpdatedMonth = month;
}

/* ------------------------------------------------------------------ */
/* Media & public opinion                                              */
/* ------------------------------------------------------------------ */

export function setMediaPolicy(world, countryId, policyId, month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  const policy = MEDIA_POLICY_BY_ID[policyId];
  if (!country || !policy) return { ok: false, reason: 'Invalid media policy option.' };
  const state = ensureSocietyState(world, country);
  if (state.media.policy === policy.id) return { ok: false, reason: 'This media policy is already in force.' };
  const now = month || currentMonth(world);
  const result = createProposal(world, countryId, {
    ministryId: 'culture',
    title: `Media & information policy: ${policy.label}`,
    issue: 'Press freedom, media pluralism and the quality of public information.',
    analysis: `${policy.description} Current press freedom ${round(state.media.mediaFreedom, 0)}/100, pluralism ${round(state.media.pressPluralism, 0)}/100 and public trust ${round(state.media.publicTrust, 0)}/100. Independent courts and journalists operate under the constitution; criticism of the government is legitimate accountability and is never automatically treated as harmful or false.`,
    recommendation: policy.freedom >= 0 ? `Adopt ${policy.label.toLowerCase()} to strengthen independent information.` : `Adopt ${policy.label.toLowerCase()} with the understanding that it weakens press freedom, independence and long-run trust.`,
    costUsd: 0,
    effects: { approval: 0, mediaPolicy: { policyId: policy.id } },
    program: null,
    source: 'media-policy',
    priority: 'high'
  }, now);
  if (!result.ok) return result;
  return finalizeProposal(world, { ...result, policy, message: result.proposal.status === 'delegated' ? `Media policy set to ${policy.label}.` : `Media policy change submitted for decision.` }, now, opts);
}

export function getMediaOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureSocietyState(world, country);
  const media = state.media;
  const outlets = (media.outletRoles || []).map((role) => {
    const policy = MEDIA_POLICY_BY_ID[media.policy] || MEDIA_POLICY_BY_ID.plural;
    const independence = Math.round(clamp(media.mediaFreedom + role.offset + (role.type === 'public' ? (policy.freedom < 0 ? -8 : 0) : 0), 5, 98));
    const trust = Math.round(clamp(media.publicTrust + role.offset * 0.4 + (role.type === 'community' ? 6 : 0), 5, 98));
    const reachPct = Math.round(role.reachShare * 100);
    return { id: role.id, role: role.role, type: role.type, reachPct, independence, trust };
  });
  return {
    countryId: String(country.id),
    media,
    outlets,
    currentPolicy: MEDIA_POLICY_BY_ID[media.policy] || MEDIA_POLICY_BY_ID.plural,
    policies: MEDIA_POLICIES.map((p) => ({ ...p, active: media.policy === p.id })),
    programmes: catalogueOptions(country, MEDIA_PROGRAMS),
    criticismNote: media.criticismNote,
    history: media.history.slice(0, 12),
    note: 'Independent journalism and lawful criticism are protected features of the information system. Restrictions lower freedom, integrity and trust over time.'
  };
}

export function advanceMediaMonth(world, country, month) {
  const state = country.statecraft;
  if (!state?.media) return;
  const media = ensureSocietyState(world, country).media;
  const profile = getCountryProfile(country);
  const edu = state.education;
  const judiciary = state.judiciary;
  const env = state.environment;
  const policy = MEDIA_POLICY_BY_ID[media.policy] || MEDIA_POLICY_BY_ID.plural;
  const targetFreedom = clamp(policy.freedom >= 0 ? Math.max(media.mediaFreedom, 40 + profile.mediaFreedom * 0.4 + policy.freedom * 0.8) : Math.min(media.mediaFreedom, profile.mediaFreedom + policy.freedom * 1.6), 4, 97);
  media.mediaFreedom = round(clamp(media.mediaFreedom + (targetFreedom - media.mediaFreedom) * 0.035, 4, 98), 2);
  media.pressPluralism = round(clamp(media.pressPluralism + ((clamp(media.mediaFreedom * 0.82 + (media.transparencyIndex - 50) * 0.15 + policy.independence * 0.2, 5, 97)) - media.pressPluralism) * 0.04, 4, 98), 2);
  media.journalistSafety = round(clamp(media.journalistSafety + ((clamp(media.mediaFreedom * 0.78 + (judiciary.ruleOfLaw - 50) * 0.2 + policy.freedom * 0.15, 5, 97)) - media.journalistSafety) * 0.035, 4, 98), 2);
  media.informationIntegrity = round(clamp(media.informationIntegrity + ((clamp(38 + (edu?.quality || 50) * 0.28 + (edu?.digitalIndex || 45) * 0.14 + media.pressPluralism * 0.2 + (media.transparencyIndex - 50) * 0.12 - (media.disinformationRisk || 40) * 0.12, 10, 96)) - media.informationIntegrity) * 0.035, 4, 98), 2);
  const actualCriticismPenalty = policy.freedom < 0 ? Math.abs(policy.freedom) * 0.03 : 0;
  media.publicTrust = round(clamp(media.publicTrust + ((clamp(30 + media.informationIntegrity * 0.34 + (judiciary.publicTrust - 45) * 0.16 + media.transparencyIndex * 0.12 - actualCriticismPenalty, 8, 94)) - media.publicTrust) * 0.04, 4, 98), 2);
  media.polarizationIndex = round(clamp(media.polarizationIndex + ((clamp(58 - media.informationIntegrity * 0.28 - media.pressPluralism * 0.14 + (100 - (edu?.quality || 50)) * 0.12 + (policy.polarization || 0) * 0.8, 8, 92)) - media.polarizationIndex) * 0.04, 4, 96), 2);
  media.transparencyIndex = round(clamp(media.transparencyIndex + ((clamp(28 + (100 - (judiciary.corruptionIndex || profile.corruption)) * 0.42 + media.mediaFreedom * 0.2, 8, 96)) - media.transparencyIndex) * 0.03 + (policy.freedom < 0 ? -0.3 : 0), 4, 98), 2);
  const disinfoTarget = clamp(64 - (edu?.quality || 50) * 0.24 - media.mediaFreedom * 0.2 - media.informationIntegrity * 0.12 + media.polarizationIndex * 0.12 + (env?.activeEvents?.length ? 4 : 0), 8, 92);
  media.disinformationRisk = round(clamp((media.disinformationRisk ?? 40) + (disinfoTarget - (media.disinformationRisk ?? disinfoTarget)) * 0.04, 5, 96), 2);
  if (policy.freedom < 0) {
    bumpReputation(country, -0.25);
    bumpStability(country, 0.05);
  } else if (policy.freedom >= 6) {
    bumpReputation(country, 0.08);
  }
  media.lastUpdatedMonth = month;
}

/* ------------------------------------------------------------------ */
/* Judiciary & legal system                                            */
/* ------------------------------------------------------------------ */

export function fileMajorCase(world, countryId, input = {}, month = null) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const state = ensureSocietyState(world, country);
  const now = month || currentMonth(world);
  const title = String(input.title || 'Constitutional review case').slice(0, 140);
  const meritBase = Number.isFinite(Number(input.meritScore)) ? Number(input.meritScore) : 45 + seeded(`${country.id}|${title}|${now}`, 0, 25);
  const majorCase = {
    id: `case-${state.judiciary.majorCases.length + 1}-${hash32(`${country.id}|${title}|${now}`) % 10000}`,
    title,
    type: input.type || 'constitutional',
    description: String(input.description || '').slice(0, 400),
    filedMonth: now,
    status: 'pending',
    meritScore: round(clamp(meritBase, 5, 95), 1),
    publicInterest: clamp(Number(input.publicInterest) || 60, 0, 100),
    independenceAtFiling: round(state.judiciary.judicialIndependence, 1),
    pressureEvents: [],
    verdict: null,
    decidedMonth: null,
    history: [{ month: now, type: 'filed', detail: 'Case accepted on the court docket under ordinary judicial procedure.' }]
  };
  state.judiciary.majorCases.unshift(majorCase);
  if (state.judiciary.majorCases.length > 16) state.judiciary.majorCases.length = 16;
  addHistory(state.judiciary, { month: now, type: 'case-filed', title: `Major case filed: ${title}`, detail: `${majorCase.type} matter accepted for independent adjudication.` });
  const minister = state.ministries.find((m) => m.ministryId === 'justice');
  pushMinisterDecision(country, minister, { month: now, type: 'case', title: `Case before the courts: ${title}`, detail: 'The executive has no authority to direct the verdict; the court decides on the merits and law.' });
  return { ok: true, case: majorCase };
}

export function resolveMajorCase(world, countryId, caseId, month = null) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const state = ensureSocietyState(world, country);
  const majorCase = state.judiciary.majorCases.find((c) => c.id === caseId);
  if (!majorCase) return { ok: false, reason: 'Case not found.' };
  if (majorCase.status !== 'pending') return { ok: false, reason: `Case is already ${majorCase.status}.` };
  const now = month || currentMonth(world);
  const j = state.judiciary;
  const independence = j.judicialIndependence;
  const quality = j.quality;
  const proceduralBonus = (independence - 50) * 0.12 + (quality - 50) * 0.1;
  const courtScore = majorCase.meritScore + proceduralBonus - majorCase.pressureEvents.length * 0.5;
  const verdict = courtScore >= 52 ? 'upheld' : courtScore >= 36 ? 'partially-upheld' : 'dismissed';
  majorCase.status = 'decided';
  majorCase.decidedMonth = now;
  majorCase.verdict = verdict;
  majorCase.decidedBy = 'Independent court decision on merits and law';
  majorCase.history.push({ month: now, type: 'ruling', detail: `Court ruled: ${verdict}. Score derived from merit (${majorCase.meritScore}) plus institutional quality (${round(proceduralBonus, 1)}); executive preference is not an input.` });
  const precedentEffect = verdict === 'upheld' ? 0.55 : verdict === 'partially-upheld' ? 0.3 : 0.1;
  j.ruleOfLaw = round(clamp(j.ruleOfLaw + precedentEffect, 3, 99), 2);
  j.publicTrust = round(clamp(j.publicTrust + clamp(majorCase.publicInterest / 160, 0.2, 0.7), 3, 99), 2);
  addHistory(j, { month: now, type: 'ruling', title: `Ruling in ${majorCase.title}`, detail: `Verdict: ${verdict}. The court decided independently on the merits and law.` });
  if (majorCase.pressureEvents.length) {
    j.publicTrust = round(clamp(j.publicTrust - 1.2, 3, 99), 2);
  }
  return { ok: true, case: majorCase, verdict, independent: true, message: `Court ruling: ${verdict}.` };
}

export function attemptCourtInterference(world, countryId, caseId, month = null) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const state = ensureSocietyState(world, country);
  const majorCase = state.judiciary.majorCases.find((c) => c.id === caseId);
  if (!majorCase || majorCase.status !== 'pending') return { ok: false, reason: 'Pending case not found.' };
  const j = state.judiciary;
  const now = month || currentMonth(world);
  const backfire = j.judicialIndependence > 60;
  majorCase.pressureEvents.push({ month: now, type: 'political-pressure' });
  j.judicialIndependence = round(clamp(j.judicialIndependence - (backfire ? 3.5 : 1.5), 3, 99), 2);
  j.ruleOfLaw = round(clamp(j.ruleOfLaw - 2.5, 3, 99), 2);
  j.publicTrust = round(clamp(j.publicTrust - 2, 3, 99), 2);
  bumpApproval(country, backfire ? -1.2 : -0.4);
  if (backfire) bumpReputation(country, -1.5);
  addHistory(j, {
    month: now, type: 'interference-attempt', title: `Political pressure on ${majorCase.title}`,
    detail: backfire ? 'Independent courts and public opinion pushed back; institutional trust and approval fell.' : 'The court recorded the intervention; public trust declined.'
  });
  return {
    ok: true, backfired: backfire, case: majorCase,
    message: backfire ? 'Attempt to influence the court backfired: judges asserted independence and public trust fell.' : 'Pressure recorded; the court still decides on merits, while trust erodes.'
  };
}

export function introduceLegislation(world, countryId, input = {}, month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const state = ensureSocietyState(world, country);
  const title = String(input.title || 'Justice reform act').slice(0, 140);
  if (!title) return { ok: false, reason: 'Legislation needs a title.' };
  const now = month || currentMonth(world);
  const ministryId = ['justice', 'internal-affairs', 'culture', 'finance', 'migration'].includes(input.ministryId) ? input.ministryId : 'justice';
  const allowedEffects = {};
  for (const key of ['judiciary', 'media', 'migration', 'tourism', 'environment']) if (input.effects?.[key]) allowedEffects[key] = input.effects[key];
  if (!Object.keys(allowedEffects).length) allowedEffects.judiciary = { ruleOfLaw: 1.5, quality: 1 };
  const result = createProposal(world, countryId, {
    ministryId,
    title,
    issue: input.description || 'Legislative change proposed to parliament.',
    analysis: input.analysis || 'Legislation takes effect after the constitutional approval process; implementation is tracked in the justice system register.',
    recommendation: 'Enact the proposed statute through the normal approval procedure.',
    costUsd: Number(input.costUsd) || 0,
    effects: {
      ...allowedEffects,
      judiciaryLegislation: { title, area: input.area || 'justice', description: String(input.description || '').slice(0, 300) }
    },
    program: null,
    source: 'legislation',
    priority: input.priority || 'normal'
  }, now);
  if (!result.ok) return result;
  return finalizeProposal(world, { ...result, message: result.proposal.status === 'delegated' ? `Legislation enacted: ${title}.` : `Legislation submitted: ${title}.` }, now, opts);
}

export function getJudiciaryOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureSocietyState(world, country);
  return {
    countryId: String(country.id),
    judiciary: state.judiciary,
    reforms: catalogueOptions(country, JUDICIARY_REFORMS),
    pendingCases: state.judiciary.majorCases.filter((c) => c.status === 'pending'),
    decidedCases: state.judiciary.majorCases.filter((c) => c.status === 'decided'),
    legislation: state.judiciary.legislation,
    history: state.judiciary.history.slice(0, 12),
    note: 'Courts decide major cases independently on merits and law. Political interference is recorded as misconduct that erodes independence and trust; it does not set the verdict.'
  };
}

export function advanceJudiciaryMonth(world, country, month) {
  const state = country.statecraft;
  if (!state?.judiciary) return;
  const j = ensureSocietyState(world, country).judiciary;
  const profile = getCountryProfile(country);
  const media = state.media;
  j.judicialIndependence = round(clamp(j.judicialIndependence + ((clamp(profile.judicialIndependence * 0.65 + (media?.mediaFreedom ?? profile.mediaFreedom) * 0.2 + j.quality * 0.15, 5, 97)) - j.judicialIndependence) * 0.018, 3, 99), 2);
  j.courtEfficiency = round(clamp(j.courtEfficiency + ((clamp(38 + j.judicialIndependence * 0.34 + (state.education?.quality || 50) * 0.12 + (state.science?.innovationIndex || 40) * 0.12 - j.caseBacklogIndex * 0.18 + (state.finance?.investmentRatePct ? 4 : 0), 8, 95)) - j.courtEfficiency) * 0.035, 3, 99), 2);
  j.ruleOfLaw = round(clamp(j.ruleOfLaw + ((clamp(j.judicialIndependence * 0.68 + (100 - j.corruptionIndex) * 0.24 + j.courtEfficiency * 0.1, 5, 97)) - j.ruleOfLaw) * 0.035, 3, 99), 2);
  j.accessToJustice = round(clamp(j.accessToJustice + ((clamp(j.judicialIndependence * 0.24 + (state.education?.access || 50) * 0.18 + j.courtEfficiency * 0.2 + j.humanRightsIndex * 0.14, 8, 94)) - j.accessToJustice) * 0.03, 3, 99), 2);
  j.corruptionIndex = round(clamp(j.corruptionIndex + ((clamp(profile.corruption - (media?.transparencyIndex ?? 40) * 0.24 - j.judicialIndependence * 0.18, 3, 96)) - j.corruptionIndex) * 0.025, 2, 99), 2);
  j.caseBacklogIndex = round(clamp(j.caseBacklogIndex + ((clamp(60 - j.courtEfficiency * 0.4 + j.corruptionIndex * 0.22 + (j.majorCases.filter((c) => c.status === 'pending').length * 1.2), 5, 96)) - j.caseBacklogIndex) * 0.045, 2, 98), 2);
  j.publicTrust = round(clamp(j.publicTrust + ((clamp(28 + j.ruleOfLaw * 0.36 + (100 - j.corruptionIndex) * 0.2 + j.courtEfficiency * 0.12, 8, 95)) - j.publicTrust) * 0.035, 3, 99), 2);
  for (const majorCase of [...j.majorCases]) {
    if (majorCase.status !== 'pending') continue;
    const age = Math.max(0, monthIndex(month) - monthIndex(majorCase.filedMonth));
    if (age >= 2) resolveMajorCase(world, country.id, majorCase.id, month);
  }
  j.lastUpdatedMonth = month;
}

/* ------------------------------------------------------------------ */
/* Culture & soft power                                                */
/* ------------------------------------------------------------------ */

export function getCultureOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureSocietyState(world, country);
  const media = state.media;
  return {
    countryId: String(country.id),
    culture: state.culture,
    mediaFreedom: media?.mediaFreedom ?? getCountryProfile(country).mediaFreedom,
    tourism: { arrivalsM: state.tourism?.arrivalsM, revenueBn: state.tourism?.revenueBn },
    programmes: catalogueOptions(country, CULTURE_PROGRAMS),
    history: state.culture.history.slice(0, 10),
    note: 'Soft power combines cultural exports, heritage, language reach, exchanges, media openness and international reputation.'
  };
}

export function advanceCultureMonth(world, country, month) {
  const state = country.statecraft;
  if (!state?.culture) return;
  const culture = ensureSocietyState(world, country).culture;
  const profile = getCountryProfile(country);
  const media = state.media;
  const tourism = state.tourism;
  const softTarget = clamp(
    (profile.softPower * 0.35)
    + (culture.culturalExportsBn / Math.max(1, profile.cultureExportsBn) * 12)
    + (culture.languageReach * 0.12)
    + (culture.heritageIndex * 0.1)
    + (culture.exchangesIndex * 0.08)
    + ((media?.mediaFreedom ?? profile.mediaFreedom) * 0.16)
    + ((country.diplomacy?.reputation ?? 50) * 0.1)
    + ((tourism?.sustainabilityIndex ?? 50) * 0.05),
    5, 98
  );
  culture.softPower = round(clamp(culture.softPower + (softTarget - culture.softPower) * 0.035, 4, 98), 2);
  culture.culturalExportsBn = round(Math.max(0.1, profile.cultureExportsBn * (0.5 + culture.creativeIndustriesIndex / 100) * (0.6 + culture.softPower / 120) * (1 + (culture.eventsIndex - 30) / 300)), 2);
  culture.creativeIndustriesIndex = round(clamp(culture.creativeIndustriesIndex + ((clamp(24 + culture.softPower * 0.3 + (state.education?.digitalIndex || 40) * 0.18 + culture.culturalExportsBn * 1.2, 8, 95)) - culture.creativeIndustriesIndex) * 0.03, 4, 98), 2);
  if (media) media.publicTrust = round(clamp(media.publicTrust + (culture.softPower - 50) * 0.002, 3, 99), 2);
  culture.lastUpdatedMonth = month;
}

/* ------------------------------------------------------------------ */
/* Program progress tracking                                           */
/* ------------------------------------------------------------------ */

function advanceDomainPrograms(domain, month) {
  if (!domain) return;
  for (const key of ['programs', 'reforms']) {
    if (!Array.isArray(domain[key])) continue;
    for (const program of domain[key]) {
      if (program.status !== 'active') continue;
      program.monthsRemaining = Math.max(0, (program.monthsRemaining ?? 1) - 1);
      if (program.monthsRemaining <= 0) {
        program.status = 'completed';
        program.completedMonth = month;
        if (domain.history) addHistory(domain, { month, type: 'program-complete', title: `${program.name} completed`, detail: 'Programme delivery period finished; effects remain embedded in national indicators.' });
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Monthly society tick                                                */
/* ------------------------------------------------------------------ */

export function advanceSocietyMonth(world, month, opts = {}) {
  let count = 0;
  for (const country of Object.values(world.countries || {})) {
    const state = country.statecraft;
    if (!state) continue;
    const society = ensureSocietyState(world, country);
    advanceRegionalMonth(world, country, month);
    advanceEnvironmentMonth(world, country, month, opts);
    advanceHealthMonth(world, country, month);
    advanceEducationMonth(world, country, month);
    advanceMigrationMonth(world, country, month);
    advanceScienceMonth(world, country, month);
    advanceTourismMonth(world, country, month);
    advanceMediaMonth(world, country, month);
    advanceJudiciaryMonth(world, country, month);
    advanceCultureMonth(world, country, month);
    for (const key of ['environment', 'healthcare', 'education', 'migration', 'tourism', 'media', 'judiciary', 'culture']) advanceDomainPrograms(society[key], month);
    count += 1;
  }
  return { countries: count, month };
}

export function getDomainCatalogue(domain) {
  const config = CATALOGUES[domain];
  return config ? config.list : [];
}
