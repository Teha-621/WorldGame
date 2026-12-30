import { chargeTreasury, calculateMonthlyBudget } from './economy.js?v=15';
import {
  INSTITUTION_TYPES,
  GROUP_LABELS,
  LAW_ENFORCEMENT_RESPONSIBILITIES,
  UNIT_LIMITATIONS,
  CUSTOM_UNIT_CATEGORIES,
  LEGAL_FRAMEWORKS,
  getLegalFramework,
  resolveLegalFrameworkCode,
  buildCountrySecurityStructure
} from './security-data.js?v=1';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round2 = (value) => Math.round(value * 100) / 100;
const round3 = (value) => Math.round(value * 1000) / 1000;

export const RESPONSIBILITY_LABELS = Object.freeze(Object.fromEntries(LAW_ENFORCEMENT_RESPONSIBILITIES.map((item) => [item.id, item.label])));
export const LIMITATION_LABELS = Object.freeze(Object.fromEntries(UNIT_LIMITATIONS.map((item) => [item.id, item.label])));

export const FINANCE_CATEGORIES = Object.freeze([
  { id: 'personnel', label: 'Personnel' },
  { id: 'training', label: 'Training' },
  { id: 'infrastructure', label: 'Infrastructure' },
  { id: 'administration', label: 'Administration' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'modernization', label: 'Research & modernization' },
  { id: 'emergency', label: 'Emergency funding' }
]);

export const INITIAL_COST_CATEGORIES = Object.freeze([
  { id: 'establishment', label: 'Establishment' },
  { id: 'recruitment', label: 'Recruitment' },
  { id: 'training', label: 'Training' },
  { id: 'infrastructure', label: 'Infrastructure' },
  { id: 'equipment', label: 'Equipment' }
]);

export const SECURITY_METRICS = Object.freeze([
  { id: 'publicTrustPolice', label: 'Public trust in police', inverse: false },
  { id: 'publicTrustGovernment', label: 'Public trust in government', inverse: false },
  { id: 'institutionalLegitimacy', label: 'Institutional legitimacy', inverse: false },
  { id: 'publicSafety', label: 'Public safety', inverse: false },
  { id: 'civilLiberties', label: 'Civil liberties', inverse: false },
  { id: 'crimeIndex', label: 'Crime pressure index', inverse: true },
  { id: 'corruptionRisk', label: 'Corruption risk', inverse: true },
  { id: 'parliamentaryScrutiny', label: 'Parliamentary scrutiny', inverse: false },
  { id: 'internationalReputation', label: 'International reputation', inverse: false }
]);

export const JURISDICTIONS = Object.freeze([
  { id: 'national', label: 'National jurisdiction' },
  { id: 'capital', label: 'Capital district' },
  { id: 'border', label: 'Border zones' },
  { id: 'maritime', label: 'Maritime & coastal zones' },
  { id: 'specialized', label: 'Specialized mandate only' }
]);

function hash32(input) {
  const text = String(input);
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seed) {
  let state = hash32(seed) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function addMonths(month, offset) {
  const [year, mon] = String(month).split('-').map(Number);
  const date = new Date(Date.UTC(year, mon - 1 + offset, 1));
  return date.toISOString().slice(0, 7);
}

function monthDiff(later, earlier) {
  if (!later || !earlier) return 999;
  const [ly, lm] = String(later).split('-').map(Number);
  const [ey, em] = String(earlier).split('-').map(Number);
  return (ly - ey) * 12 + (lm - em);
}

function firstDayOfMonth(month) {
  return `${month}-01`;
}

function firstDayAfterMonth(month) {
  return `${addMonths(month, 1)}-01`;
}

function currentMonthOf(world) {
  return world?.clock?.date?.slice(0, 7) || '2025-01';
}

function resolveCountry(world, idOrCountry) {
  if (idOrCountry && typeof idOrCountry === 'object') return idOrCountry;
  return world?.countries?.[String(idOrCountry)] || null;
}

export function isPlayerCountry(world, country) {
  return Boolean(world?.mission?.playerCountryId && String(world.mission.playerCountryId) === String(country?.id));
}

/* ------------------------------------------------------------------ */
/* State initialization                                                 */
/* ------------------------------------------------------------------ */

export function createNationalSecurityState(countryId, countryName = '') {
  const structure = buildCountrySecurityStructure(String(countryId), countryName);
  const legal = LEGAL_FRAMEWORKS[structure.baseLegalFramework] || LEGAL_FRAMEWORKS.hybrid;
  return {
    version: 1,
    structureSource: structure.sourceType,
    structureLabel: structure.sourceLabel,
    legalFrameworkCode: legal.code,
    legalFrameworkLabel: legal.label,
    institutions: structure.entities,
    metrics: {
      publicTrustPolice: 52,
      publicTrustGovernment: 50,
      institutionalLegitimacy: 50,
      publicSafety: 52,
      civilLiberties: legal.code === 'democratic' ? 64 : legal.code === 'hybrid' ? 48 : 34,
      crimeIndex: 48,
      corruptionRisk: legal.code === 'democratic' ? 36 : legal.code === 'hybrid' ? 54 : 70,
      parliamentaryScrutiny: legal.oversight === 'parliamentary' ? 62 : legal.oversight === 'mixed' ? 44 : 24,
      internationalReputation: 50
    },
    finance: {
      customMonthlyCommitment: 0,
      lastEnvelope: null,
      lastFundingRatio: null,
      lastEfficiency: null,
      totalSpent: 0,
      setupSpending: 0,
      totalShortfallMonths: 0,
      lastProcessedMonth: null,
      months: []
    },
    oversightReviews: [],
    counters: { customSeq: 0 },
    lastIncidentMonth: null,
    lastIntelligenceMonth: null,
    lastReviewedMonth: null,
    aiLastCreationMonth: null,
    incidentsHandled: 0,
    operationsCompleted: 0,
    lastUpdatedMonth: null
  };
}

export function ensureInternalSecurityState(world) {
  if (!world) return { incidents: [], operations: [], reports: [], alerts: [], nextIncidentId: 1, nextOperationId: 1, nextReportId: 1, nextAlertId: 1, lastUpdatedMonth: null };
  if (!world.internalSecurity || typeof world.internalSecurity !== 'object') {
    world.internalSecurity = { incidents: [], operations: [], reports: [], alerts: [], nextIncidentId: 1, nextOperationId: 1, nextReportId: 1, nextAlertId: 1, lastUpdatedMonth: null };
  }
  const state = world.internalSecurity;
  for (const key of ['incidents', 'operations', 'reports', 'alerts']) {
    if (!Array.isArray(state[key])) state[key] = [];
  }
  for (const key of ['nextIncidentId', 'nextOperationId', 'nextReportId', 'nextAlertId']) {
    if (!Number.isInteger(state[key]) || state[key] < 1) state[key] = 1;
  }
  state.lastUpdatedMonth ||= null;
  return state;
}

export function ensureNationalSecurity(world, country) {
  if (!country) return null;
  if (!country.nationalSecurity || typeof country.nationalSecurity !== 'object' || !Array.isArray(country.nationalSecurity.institutions)) {
    country.nationalSecurity = createNationalSecurityState(country.id, country.identity?.name || '');
  }
  const ns = country.nationalSecurity;
  ns.metrics ||= createNationalSecurityState(country.id, country.identity?.name || '').metrics;
  ns.finance ||= createNationalSecurityState(country.id, country.identity?.name || '').finance;
  ns.finance.months ||= [];
  ns.finance.totalSpent ||= 0;
  ns.finance.setupSpending ||= 0;
  ns.finance.totalShortfallMonths ||= 0;
  ns.oversightReviews ||= [];
  ns.counters ||= { customSeq: 0 };
  if (!Number.isInteger(ns.counters.customSeq)) ns.counters.customSeq = 0;
  const code = resolveLegalFrameworkCode(country, ns.legalFrameworkCode);
  if (LEGAL_FRAMEWORKS[code] && ns.legalFrameworkCode !== code) {
    ns.legalFrameworkCode = code;
    ns.legalFrameworkLabel = LEGAL_FRAMEWORKS[code].label;
  } else if (!ns.legalFrameworkLabel) {
    ns.legalFrameworkLabel = (LEGAL_FRAMEWORKS[ns.legalFrameworkCode] || LEGAL_FRAMEWORKS.hybrid).label;
  }
  return ns;
}

/* ------------------------------------------------------------------ */
/* Financial model                                                      */
/* ------------------------------------------------------------------ */

export function getSecurityEnvelope(country, budget = null) {
  const monthlyBudget = budget === null ? calculateMonthlyBudget(country) : budget;
  if (monthlyBudget) {
    const defense = monthlyBudget.ministries?.defense || 0;
    return Math.max(0, defense * 0.55 + monthlyBudget.monthlySpending * 0.015);
  }
  const fallback = country?.security?.securityBudgetMonthly;
  return Number.isFinite(fallback) ? Math.max(0, fallback * 1.6) : null;
}

export function monthlyCostOfInstitution(country, institution) {
  if (!institution) return 0;
  if (institution.custom) {
    const annual = Number(institution.annualBudget);
    return Number.isFinite(annual) && annual > 0 ? annual / 12 : 0;
  }
  const gdp = country?.economy?.gdp;
  if (Number.isFinite(gdp) && gdp > 0 && Number.isFinite(institution.costGdpShare)) return gdp * institution.costGdpShare / 12;
  return 0;
}

export function annualCostOfInstitution(country, institution) {
  return monthlyCostOfInstitution(country, institution) * 12;
}

export function buildOperatingBreakdown(monthly, levels = {}) {
  const raw = {
    personnel: 46 + (levels.recruitmentLevel || 3) * 2,
    training: 6 + (levels.trainingLevel || 3) * 3,
    infrastructure: 4 + (levels.infrastructureLevel || 3) * 3,
    administration: 7,
    maintenance: 5 + (levels.infrastructureLevel || 3) * 1.5,
    modernization: 3 + (levels.equipmentLevel || 3) * 2,
    emergency: 4
  };
  const total = Object.values(raw).reduce((sum, value) => sum + value, 0);
  const result = {};
  for (const category of FINANCE_CATEGORIES) result[category.id] = monthly * raw[category.id] / total;
  return result;
}

export function calculateCustomUnitInitialCost(annualBudget, levels = {}) {
  const budget = Number(annualBudget);
  const breakdown = {
    establishment: budget * 0.10,
    recruitment: budget * 0.04 * (levels.recruitmentLevel ?? 3),
    training: budget * 0.03 * (levels.trainingLevel ?? 3),
    infrastructure: budget * 0.05 * (levels.infrastructureLevel ?? 3),
    equipment: budget * 0.04 * (levels.equipmentLevel ?? 3)
  };
  const total = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
  return { total, breakdown };
}

export function computeFinancials(world, country) {
  const ns = ensureNationalSecurity(world, country);
  const internal = ensureInternalSecurityState(world);
  const budget = calculateMonthlyBudget(country);
  const envelope = getSecurityEnvelope(country, budget);
  const categories = Object.fromEntries(FINANCE_CATEGORIES.map((category) => [category.id, 0]));
  let totalPlanned = 0;
  let customMonthly = 0;
  const institutions = (ns?.institutions || []).filter((inst) => inst.status === 'active');
  for (const inst of institutions) {
    const monthly = monthlyCostOfInstitution(country, inst);
    inst.monthlyOperatingCost = monthly;
    inst.annualOperatingCost = monthly * 12;
    inst.costBreakdown = buildOperatingBreakdown(monthly, inst);
    totalPlanned += monthly;
    if (inst.custom) customMonthly += monthly;
    for (const category of FINANCE_CATEGORIES) categories[category.id] += inst.costBreakdown[category.id] || 0;
  }
  const operationsMonthly = internal.operations
    .filter((op) => op.countryId === String(country.id) && op.status === 'active')
    .reduce((sum, op) => sum + (Number(op.monthlyBudget) || 0), 0);
  const fundingRatio = envelope == null ? null : totalPlanned > 0 ? envelope / totalPlanned : 1;
  const shortage = envelope != null && totalPlanned > envelope ? totalPlanned - envelope : 0;
  const metrics = ns.metrics;
  const efficiencyBase = clamp((fundingRatio == null ? 0.75 : Math.min(1.2, fundingRatio)) * 70 + (100 - metrics.corruptionRisk) * 0.2 + metrics.parliamentaryScrutiny * 0.08 - (metrics.civilLiberties < 30 ? 5 : 0), 15, 98);
  return {
    complete: budget != null && envelope != null,
    envelope,
    annualEnvelope: envelope == null ? null : envelope * 12,
    totalPlanned,
    annualPlanned: totalPlanned * 12,
    customMonthly,
    annualCustomCommitment: customMonthly * 12,
    operationsMonthly,
    totalCommitment: totalPlanned + operationsMonthly,
    annualCommitment: (totalPlanned + operationsMonthly) * 12,
    fundingRatio,
    shortage,
    availableHeadroom: envelope == null ? null : Math.max(0, envelope - totalPlanned),
    categories,
    efficiency: Math.round(efficiencyBase),
    monthlyRevenue: budget?.monthlyRevenue ?? null,
    monthlySpending: budget?.monthlySpending ?? null
  };
}

export function recordFinanceMonth(ns, finance, month, charged) {
  const last = ns.finance.months[ns.finance.months.length - 1];
  if (last && last.month === month) {
    last.charged = round2((last.charged || 0) + charged);
    return last;
  }
  const entry = {
    month,
    allocated: finance.envelope == null ? finance.totalPlanned : finance.envelope,
    envelope: finance.envelope,
    planned: finance.totalPlanned,
    charged: round2(charged),
    customCharged: round2(finance.customMonthly),
    shortage: finance.shortage,
    fundingRatio: finance.fundingRatio == null ? null : round3(finance.fundingRatio),
    efficiency: finance.efficiency,
    categories: Object.fromEntries(Object.entries(finance.categories).map(([key, value]) => [key, round2(value)]))
  };
  ns.finance.months.push(entry);
  if (ns.finance.months.length > 36) ns.finance.months.splice(0, ns.finance.months.length - 36);
  return entry;
}

/* ------------------------------------------------------------------ */
/* Metrics and consequences                                             */
/* ------------------------------------------------------------------ */

export function syncMetrics(country, ns) {
  if (!country || !ns?.metrics) return;
  const m = ns.metrics;
  const gov = country.government || {};
  const approval = Number.isFinite(gov.approval) ? gov.approval : 50;
  const integrity = Number.isFinite(gov.integrity) ? gov.integrity : 50;
  const reputation = Number.isFinite(country.diplomacy?.reputation) ? country.diplomacy.reputation : 50;
  m.publicTrustGovernment = clamp(m.publicTrustGovernment + (approval - m.publicTrustGovernment) * 0.12, 0, 100);
  m.institutionalLegitimacy = clamp(m.institutionalLegitimacy + (integrity - m.institutionalLegitimacy) * 0.06, 0, 100);
  m.internationalReputation = clamp(m.internationalReputation + (reputation - m.internationalReputation) * 0.08, 0, 100);
  m.publicTrustPolice = clamp(m.publicTrustPolice + ((m.institutionalLegitimacy * 0.5 + m.publicSafety * 0.5) - m.publicTrustPolice) * 0.04, 0, 100);
  if (m.crimeIndex > 58) {
    m.publicSafety = clamp(m.publicSafety - 0.3, 0, 100);
    if (Number.isFinite(gov.approval)) gov.approval = clamp(gov.approval - 0.1, 0, 100);
  } else if (m.publicSafety > 64 && m.publicTrustPolice > 58) {
    m.publicTrustPolice = clamp(m.publicTrustPolice + 0.15, 0, 100);
    if (Number.isFinite(gov.approval)) gov.approval = clamp(gov.approval + 0.05, 0, 100);
  }
}

export function applyEffects(country, ns, effects = {}, context = {}) {
  const changes = {};
  const scale = Number.isFinite(context.scale) ? context.scale : 1;
  const m = ns.metrics;
  const gov = country.government || (country.government = {});
  let charged = 0;
  const gdp = country.economy?.gdp;

  if (Number.isFinite(effects.fiscalCostGdpShare) && effects.fiscalCostGdpShare > 0 && Number.isFinite(gdp) && gdp > 0) {
    charged = gdp * effects.fiscalCostGdpShare * scale;
    if (charged > 0) chargeTreasury(country, charged);
  }

  const addMetric = (key, value) => {
    if (!Number.isFinite(value)) return;
    const delta = value * scale;
    const next = clamp((m[key] ?? 50) + delta, 0, 100);
    const applied = next - (m[key] ?? 50);
    changes[key] = round2((changes[key] || 0) + applied);
    m[key] = next;
  };
  const addApproval = (value) => {
    if (!Number.isFinite(value)) return;
    const delta = value * scale;
    const current = Number.isFinite(gov.approval) ? gov.approval : 50;
    const next = clamp(current + delta, 0, 100);
    changes.approval = round2((changes.approval || 0) + next - current);
    gov.approval = next;
  };

  if (Number.isFinite(effects.trustPolice)) addMetric('publicTrustPolice', effects.trustPolice);
  if (Number.isFinite(effects.legitimacy)) addMetric('institutionalLegitimacy', effects.legitimacy);
  if (Number.isFinite(effects.publicSafety)) addMetric('publicSafety', effects.publicSafety);
  if (Number.isFinite(effects.civilLiberties)) addMetric('civilLiberties', effects.civilLiberties);
  if (Number.isFinite(effects.crimeIndex)) addMetric('crimeIndex', effects.crimeIndex);
  if (Number.isFinite(effects.corruptionRisk)) addMetric('corruptionRisk', effects.corruptionRisk);
  if (Number.isFinite(effects.scrutiny)) addMetric('parliamentaryScrutiny', effects.scrutiny);
  if (Number.isFinite(effects.trustGovernment)) {
    addMetric('publicTrustGovernment', effects.trustGovernment);
    addApproval(effects.trustGovernment * 0.6);
  }
  if (Number.isFinite(effects.approval)) {
    addApproval(effects.approval);
    addMetric('publicTrustGovernment', effects.approval * 0.4);
  }
  if (Number.isFinite(effects.stability) && Number.isFinite(gov.stability)) {
    const current = gov.stability;
    const next = clamp(current + effects.stability * scale, 0, 100);
    changes.stability = round2(next - current);
    gov.stability = next;
  }
  if (Number.isFinite(effects.reputation)) {
    country.diplomacy ||= { reputation: 50 };
    const current = Number.isFinite(country.diplomacy.reputation) ? country.diplomacy.reputation : 50;
    const next = clamp(current + effects.reputation * scale, 0, 100);
    changes.reputation = round2(next - current);
    country.diplomacy.reputation = next;
    addMetric('internationalReputation', effects.reputation * 0.5);
  }
  if (Number.isFinite(effects.internationalReputation)) {
    addMetric('internationalReputation', effects.internationalReputation);
    country.diplomacy ||= { reputation: 50 };
    if (Number.isFinite(country.diplomacy.reputation)) country.diplomacy.reputation = clamp(country.diplomacy.reputation + effects.internationalReputation * scale * 0.7, 0, 100);
  }
  if (Number.isFinite(effects.growth) && Number.isFinite(country.economy?.growth)) {
    country.economy.growth = clamp(country.economy.growth + effects.growth * scale, -15, 20);
    changes.growth = round2(effects.growth * scale);
  }
  if (Number.isFinite(effects.readiness) && context.institution) {
    const inst = context.institution;
    const current = inst.readiness ?? 50;
    const next = clamp(current + effects.readiness * scale, 5, 100);
    changes.readiness = round2(next - current);
    inst.readiness = next;
  }
  if (Number.isFinite(effects.institutionReadiness) && context.institution) {
    const inst = context.institution;
    const current = inst.readiness ?? 50;
    const next = clamp(current + effects.institutionReadiness * scale, 5, 100);
    changes.readiness = round2((changes.readiness || 0) + next - current);
    inst.readiness = next;
  }

  return { changes, charged, scale };
}

function summarizeConsequences(effects = {}) {
  const mapping = {
    approval: 'approval',
    stability: 'stability',
    trustPolice: 'trust_police',
    trustGovernment: 'trust_government',
    legitimacy: 'legitimacy',
    publicSafety: 'public_safety',
    civilLiberties: 'civil_liberties',
    crimeIndex: 'crime_index',
    corruptionRisk: 'corruption_risk',
    scrutiny: 'parliamentary_scrutiny',
    reputation: 'reputation',
    internationalReputation: 'international_reputation'
  };
  const result = {};
  for (const [key, label] of Object.entries(mapping)) {
    if (Number.isFinite(effects[key]) && effects[key] !== 0) {
      const value = round2(effects[key]);
      result[label] = value;
    }
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Incident catalogue                                                   */
/* ------------------------------------------------------------------ */

export const INCIDENT_RULES = Object.freeze({
  demonstration: {
    label: 'Public demonstration',
    group: 'civil',
    description: 'A large public demonstration is challenging government policy in the capital.',
    baseSeverity: [1, 3],
    eligibleTypes: ['national-police', 'gendarmerie'],
    requiredResponsibilities: ['public-order', 'community-policing', 'public-safety'],
    areas: ['capital'],
    militaryAllowed: false,
    publicImpact: 'Public order, freedom of assembly and everyday urban life.',
    economicConsequences: 'Local commerce, transport and public services face disruption while the demonstration continues.',
    politicalConsequences: 'The government\'s handling is closely watched by voters, parliament and civil-society groups.',
    escalationEffects: { approval: -3, stability: -3, publicSafety: -2, trustPolice: -2, crimeIndex: 2, trustGovernment: -2 },
    successOutcome: 'The demonstration is managed through lawful dialogue and public-safety measures, preserving assembly rights.',
    failureOutcome: 'The response inflames public opinion and leaves underlying grievances unaddressed.',
    options: [
      { id: 'dialogue-mediation', label: 'Dialogue and mediation with organisers', summary: 'Convene lawful dialogue with demonstration leaders and community mediators.', approach: 'dialogue', chance: 78, eligibleTypes: ['national-police', 'gendarmerie'], requiredResponsibilities: ['public-order', 'community-policing'], effects: { success: { approval: 2, trustPolice: 4, legitimacy: 3, civilLiberties: 3, stability: 2 }, failure: { approval: -1, stability: -1, trustPolice: -1 } } },
      { id: 'deescalation', label: 'Nonviolent de-escalation and crowd-safety operation', summary: 'Deploy trained public-order police with a nonviolent de-escalation posture.', approach: 'deescalation', chance: 72, eligibleTypes: ['national-police', 'gendarmerie'], requiredResponsibilities: ['public-order', 'community-policing'], effects: { success: { publicSafety: 3, trustPolice: 2, civilLiberties: 1, legitimacy: 2, approval: 1 }, failure: { publicSafety: -2, trustPolice: -2, approval: -2 } } },
      { id: 'public-safety', label: 'Ordinary public-safety management', summary: 'Manage traffic, medical support and public safety around the lawful assembly.', approach: 'public-order', chance: 74, eligibleTypes: ['national-police', 'gendarmerie'], requiredResponsibilities: ['public-order', 'public-safety', 'community-policing'], effects: { success: { publicSafety: 2, trustPolice: 1, approval: 1 }, failure: { stability: -1, publicSafety: -2 } } },
      { id: 'disperse', label: 'Order dispersal of unlawful assembly', summary: 'Issue lawful dispersal orders and clear blocked areas using proportionate police powers.', approach: 'coercive', chance: 56, eligibleTypes: ['national-police', 'gendarmerie'], requiredResponsibilities: ['public-order', 'tactical-response'], effects: { success: { stability: 1, trustPolice: -4, civilLiberties: -5, legitimacy: -3, approval: -1 }, failure: { trustPolice: -7, civilLiberties: -5, stability: -3, approval: -3, publicSafety: -2 } } }
    ]
  },
  strike: {
    label: 'Labour strike',
    group: 'civil',
    description: 'A major labour strike is disrupting essential sectors and public services.',
    baseSeverity: [1, 4],
    eligibleTypes: ['national-police', 'gendarmerie', 'emergency-response'],
    requiredResponsibilities: ['public-order', 'public-safety'],
    areas: ['national', 'capital'],
    militaryAllowed: false,
    publicImpact: 'Essential services, transport and household incomes are affected by the stoppage.',
    economicConsequences: 'Output losses and supply disruption reduce economic stability while the strike persists.',
    politicalConsequences: 'Unions, employers and voters judge the government\'s handling of the dispute.',
    escalationEffects: { approval: -2, stability: -2, publicSafety: -1, fiscalCostGdpShare: 0.0002 },
    successOutcome: 'The dispute is contained through lawful mediation and essential-service protection.',
    failureOutcome: 'The strike deepens and public frustration grows.',
    options: [
      { id: 'negotiation-mediation', label: 'Negotiation and mediation between employers and unions', summary: 'Support a lawful mediation process and keep public-safety channels open.', approach: 'dialogue', chance: 72, eligibleTypes: ['national-police', 'gendarmerie'], requiredResponsibilities: ['public-order', 'community-policing', 'public-safety'], effects: { success: { approval: 2, stability: 2, trustPolice: 2, legitimacy: 2, publicSafety: 1 }, failure: { stability: -2, approval: -1 } } },
      { id: 'essential-services', label: 'Protect essential services and mediate', summary: 'Coordinate minimum lawful services while mediation continues.', approach: 'deescalation', chance: 68, eligibleTypes: ['national-police', 'gendarmerie', 'emergency-response'], requiredResponsibilities: ['public-order', 'public-safety', 'emergency-response'], effects: { success: { publicSafety: 3, stability: 1, trustPolice: 1 }, failure: { publicSafety: -2, approval: -1 } } },
      { id: 'legal-order', label: 'Enforce court orders on essential services', summary: 'Use legal notices and proportionate police enforcement to reopen essential services.', approach: 'coercive', chance: 58, eligibleTypes: ['national-police', 'gendarmerie'], requiredResponsibilities: ['public-order'], effects: { success: { stability: 1, publicSafety: 2, trustPolice: -2, civilLiberties: -2, approval: -1 }, failure: { trustPolice: -4, civilLiberties: -3, stability: -2, approval: -2 } } }
    ]
  },
  'civil-unrest': {
    label: 'Civil unrest',
    group: 'civil',
    description: 'Violent civil unrest is spreading through the capital and major cities.',
    baseSeverity: [2, 5],
    eligibleTypes: ['national-police', 'gendarmerie', 'special-police'],
    requiredResponsibilities: ['public-order', 'public-safety', 'community-policing'],
    areas: ['capital', 'national'],
    militaryAllowed: true,
    publicImpact: 'Public safety, property and normal city life are directly threatened.',
    economicConsequences: 'Damaged infrastructure, closures and lost business activity weigh on the economy.',
    politicalConsequences: 'The response shapes public trust, civil liberties and the government\'s legitimacy.',
    escalationEffects: { approval: -4, stability: -5, publicSafety: -4, trustPolice: -3, civilLiberties: -1, trustGovernment: -3, fiscalCostGdpShare: 0.0004, crimeIndex: 3 },
    successOutcome: 'Unrest is contained through a legally grounded, proportionate response.',
    failureOutcome: 'The unrest spreads and confidence in the rule of law is damaged.',
    options: [
      { id: 'community-dialogue', label: 'Community dialogue and nonviolent de-escalation', summary: 'Work with community leaders, legal observers and ordinary police to reduce tension.', approach: 'deescalation', chance: 68, eligibleTypes: ['national-police', 'gendarmerie'], requiredResponsibilities: ['public-order', 'community-policing'], effects: { success: { publicSafety: 3, trustPolice: 4, civilLiberties: 2, legitimacy: 3, approval: 2, stability: 2 }, failure: { stability: -2, publicSafety: -2, approval: -1 } } },
      { id: 'mediated-settlement', label: 'Convene mediated settlement with community leaders', summary: 'Bring community representatives, civil society and public authorities into a mediated process.', approach: 'dialogue', chance: 76, eligibleTypes: ['national-police', 'gendarmerie'], requiredResponsibilities: ['public-order', 'community-policing'], effects: { success: { legitimacy: 3, civilLiberties: 3, trustPolice: 3, stability: 2, approval: 1 }, failure: { stability: -1, approval: -1 } } },
      { id: 'proportional-public-order', label: 'Proportionate public-order policing within cited legal limits', summary: 'Restore public order under documented legal limits with civilian oversight.', approach: 'public-order', chance: 64, eligibleTypes: ['national-police', 'gendarmerie', 'special-police'], requiredResponsibilities: ['public-order', 'public-safety'], effects: { success: { stability: 2, publicSafety: 3, trustPolice: 1, civilLiberties: -1 }, failure: { trustPolice: -4, publicSafety: -3, stability: -2, approval: -2, civilLiberties: -2 } } },
      { id: 'exceptional-military', label: 'Request exceptional military special-operations authorization', summary: 'Seek declared exceptional authorization for military special-operations support. Requires severity 4+, lawful emergency grounds and carries heavy legitimacy risk.', approach: 'exceptional', chance: 58, requiresExceptional: true, minSeverity: 4, effects: { success: { stability: 3, publicSafety: 1, trustPolice: -6, civilLiberties: -7, legitimacy: -5, approval: -3, reputation: -3, scrutiny: 4 }, failure: { stability: -4, publicSafety: -2, trustPolice: -8, civilLiberties: -8, legitimacy: -6, approval: -5, reputation: -5, scrutiny: 5 } } }
    ]
  },
  'organized-crime': {
    label: 'Organized-crime incident',
    group: 'crime',
    description: 'A serious organized-crime incident has exposed criminal networks operating with impunity.',
    baseSeverity: [1, 4],
    eligibleTypes: ['organized-crime', 'criminal-investigation', 'national-police', 'gendarmerie'],
    requiredResponsibilities: ['organized-crime', 'criminal-investigation'],
    areas: ['national', 'capital'],
    militaryAllowed: false,
    publicImpact: 'Community safety, local commerce and confidence in law enforcement are affected.',
    economicConsequences: 'Extortion, disrupted trade and insecurity raise business costs.',
    politicalConsequences: 'The public and parliament demand effective lawful investigations.',
    escalationEffects: { publicSafety: -3, crimeIndex: 4, approval: -2, stability: -1, fiscalCostGdpShare: 0.0002 },
    successOutcome: 'The network is disrupted through a lawful, oversight-backed investigation.',
    failureOutcome: 'The criminal network expands and public confidence declines.',
    options: [
      { id: 'joint-investigation', label: 'Launch joint criminal investigation under judicial oversight', summary: 'Coordinate investigators and prosecutors with court-authorized investigative measures.', approach: 'investigation', chance: 68, eligibleTypes: ['criminal-investigation', 'organized-crime', 'national-police'], requiredResponsibilities: ['criminal-investigation', 'organized-crime'], effects: { success: { publicSafety: 3, crimeIndex: -4, trustPolice: 2, legitimacy: 2, approval: 1 }, failure: { crimeIndex: 2, approval: -1, publicSafety: -1 } } },
      { id: 'targeted-task-force', label: 'Establish multi-agency task force with prosecutors', summary: 'Stand up a dedicated task force combining investigative, financial and prosecution expertise.', approach: 'investigation', chance: 72, eligibleTypes: ['organized-crime', 'criminal-investigation'], requiredResponsibilities: ['organized-crime', 'criminal-investigation', 'financial-crimes'], effects: { success: { crimeIndex: -5, publicSafety: 2, trustPolice: 3, legitimacy: 2, corruptionRisk: -2 }, failure: { crimeIndex: 1, approval: -1 } } },
      { id: 'public-safety-surge', label: 'Visible public-safety patrols and victim support', summary: 'Reassure communities with visible lawful patrols and victim-support services.', approach: 'public-order', chance: 64, eligibleTypes: ['national-police', 'gendarmerie'], requiredResponsibilities: ['public-order', 'public-safety'], effects: { success: { publicSafety: 3, trustPolice: 2, approval: 1, crimeIndex: -1 }, failure: { publicSafety: -1, approval: -1 } } }
    ]
  },
  'terrorism-threat': {
    label: 'Terrorism threat',
    group: 'security',
    description: 'Intelligence and security services report a credible terrorism threat against public targets.',
    baseSeverity: [2, 5],
    eligibleTypes: ['counterterrorism', 'intelligence', 'special-police', 'national-police', 'military-sof'],
    requiredResponsibilities: ['counterterrorism', 'threat-assessment', 'tactical-response'],
    areas: ['capital', 'national'],
    militaryAllowed: true,
    publicImpact: 'Lives, critical infrastructure and public confidence are at risk.',
    economicConsequences: 'Security alerts disrupt transport, tourism and business activity.',
    politicalConsequences: 'The response is measured against both public safety and legal accountability.',
    escalationEffects: { publicSafety: -5, approval: -4, stability: -4, reputation: -2, fiscalCostGdpShare: 0.0005, crimeIndex: 4 },
    successOutcome: 'The threat is contained through legally authorized counterterrorism action.',
    failureOutcome: 'The threat materialises or the response is seen as unlawful or ineffective.',
    options: [
      { id: 'intel-led-prevention', label: 'Intelligence-led prevention and protective measures', summary: 'Act on threat assessments through lawful prevention and protective coordination.', approach: 'investigation', chance: 70, eligibleTypes: ['intelligence', 'counterterrorism', 'national-police'], requiredResponsibilities: ['threat-assessment', 'counterterrorism', 'counterintelligence'], effects: { success: { publicSafety: 4, approval: 2, trustPolice: 2, legitimacy: 1 }, failure: { publicSafety: -2, approval: -1 } } },
      { id: 'ct-operation', label: 'Authorized counterterrorism operation under oversight', summary: 'Task legally authorized counterterrorism units with judicial or executive oversight.', approach: 'public-order', chance: 68, eligibleTypes: ['counterterrorism', 'special-police'], requiredResponsibilities: ['counterterrorism', 'tactical-response', 'hostage-rescue'], effects: { success: { publicSafety: 5, approval: 3, trustPolice: 2, civilLiberties: -2, legitimacy: 1 }, failure: { publicSafety: -3, trustPolice: -2, approval: -2, civilLiberties: -2 } } },
      { id: 'exceptional-military', label: 'Request exceptional military special-operations support', summary: 'Seek declared exceptional legal authorization for military special-operations support at severity 4+.', approach: 'exceptional', chance: 74, requiresExceptional: true, minSeverity: 4, effects: { success: { publicSafety: 5, approval: 3, stability: 2, civilLiberties: -2, legitimacy: -1, scrutiny: 2 }, failure: { publicSafety: -2, approval: -2, civilLiberties: -3, legitimacy: -2 } } }
    ]
  },
  'hostage-crisis': {
    label: 'Hostage crisis',
    group: 'security',
    description: 'A hostage crisis is underway and requires a legally authorized police or counterterrorism response.',
    baseSeverity: [3, 5],
    eligibleTypes: ['counterterrorism', 'special-police', 'national-police'],
    requiredResponsibilities: ['hostage-rescue', 'counterterrorism', 'tactical-response'],
    areas: ['capital', 'national'],
    militaryAllowed: true,
    publicImpact: 'Hostages are at immediate risk and the public expects a careful, lawful resolution.',
    economicConsequences: 'The incident closes key sites and raises security costs.',
    politicalConsequences: 'The outcome strongly affects public trust and the government\'s standing.',
    escalationEffects: { publicSafety: -4, trustPolice: -4, approval: -4, stability: -2, trustGovernment: -2 },
    successOutcome: 'The crisis is resolved through lawful specialized police or counterterrorism action.',
    failureOutcome: 'The crisis ends badly and public confidence is shaken.',
    options: [
      { id: 'negotiation', label: 'Negotiated release through trained police negotiators', summary: 'Lead with negotiation and containment under lawful police command.', approach: 'dialogue', chance: 64, eligibleTypes: ['counterterrorism', 'special-police', 'national-police', 'criminal-investigation'], requiredResponsibilities: ['hostage-rescue', 'counterterrorism', 'tactical-response', 'criminal-investigation'], effects: { success: { publicSafety: 3, trustPolice: 4, legitimacy: 3, approval: 2 }, failure: { publicSafety: -3, trustPolice: -4, approval: -3, stability: -2 } } },
      { id: 'rescue', label: 'Authorized rescue operation by specialized unit', summary: 'Task a specialized police or counterterrorism unit under documented legal authorization.', approach: 'public-order', chance: 68, eligibleTypes: ['counterterrorism', 'special-police'], requiredResponsibilities: ['hostage-rescue', 'tactical-response'], effects: { success: { publicSafety: 4, trustPolice: 2, approval: 2, legitimacy: 1 }, failure: { publicSafety: -5, trustPolice: -5, approval: -4, legitimacy: -2 } } },
      { id: 'exceptional-military', label: 'Request exceptional military special-operations support', summary: 'Seek declared exceptional legal authorization for military special-operations support at severity 4+.', approach: 'exceptional', chance: 70, requiresExceptional: true, minSeverity: 4, effects: { success: { publicSafety: 4, approval: 2, civilLiberties: -2 }, failure: { publicSafety: -4, approval: -3, civilLiberties: -2, legitimacy: -2 } } }
    ]
  },
  'border-incident': {
    label: 'Border incident',
    group: 'border',
    description: 'A serious border incident is testing border security and relations with a neighbouring state.',
    baseSeverity: [2, 5],
    eligibleTypes: ['border-security', 'gendarmerie', 'national-police', 'military-sof'],
    requiredResponsibilities: ['border-control', 'border-defense', 'maritime-security', 'customs'],
    areas: ['border', 'maritime'],
    militaryAllowed: true,
    publicImpact: 'Border communities, travellers and cross-border trade face disruption and insecurity.',
    economicConsequences: 'Border closures and delays hurt trade and regional economic stability.',
    politicalConsequences: 'The response affects national security credibility and international reputation.',
    escalationEffects: { stability: -3, approval: -2, reputation: -3, publicSafety: -2, fiscalCostGdpShare: 0.0002 },
    successOutcome: 'The incident is contained through lawful border management and calm diplomacy.',
    failureOutcome: 'The incident escalates into a wider border crisis.',
    options: [
      { id: 'border-diplomacy', label: 'Border-guard consultation and joint incident review', summary: 'Use lawful border-agency channels and bilateral consultation to defuse the incident.', approach: 'dialogue', chance: 72, eligibleTypes: ['border-security', 'gendarmerie', 'national-police'], requiredResponsibilities: ['border-control', 'customs', 'maritime-security'], effects: { success: { stability: 2, approval: 1, reputation: 2, publicSafety: 1, legitimacy: 1 }, failure: { reputation: -2, stability: -1 } } },
      { id: 'reinforced-border', label: 'Reinforce border-security presence and lawful controls', summary: 'Increase lawful border controls and protective presence in the affected zone.', approach: 'public-order', chance: 66, eligibleTypes: ['border-security', 'gendarmerie'], requiredResponsibilities: ['border-control', 'customs', 'maritime-security'], effects: { success: { publicSafety: 2, stability: 2, approval: 1, reputation: 1 }, failure: { publicSafety: -2, approval: -2, stability: -1 } } },
      { id: 'exceptional-military', label: 'Request exceptional military border-defence support', summary: 'Seek declared exceptional legal authorization for military border-defence support at severity 4+.', approach: 'exceptional', chance: 66, requiresExceptional: true, minSeverity: 4, effects: { success: { publicSafety: 2, stability: 3, reputation: 1, civilLiberties: -1, scrutiny: 2 }, failure: { stability: -3, reputation: -2, approval: -2, civilLiberties: -2 } } }
    ]
  },
  'political-instability': {
    label: 'Political instability',
    group: 'political',
    description: 'Political instability is deepening, with institutional conflict and public uncertainty.',
    baseSeverity: [2, 5],
    eligibleTypes: ['national-police', 'gendarmerie', 'criminal-investigation'],
    requiredResponsibilities: ['public-order', 'criminal-investigation', 'public-safety'],
    areas: ['capital', 'national'],
    militaryAllowed: false,
    publicImpact: 'Institutional continuity, public order and civil peace are strained.',
    economicConsequences: 'Uncertainty discourages investment and disrupts public administration.',
    politicalConsequences: 'The response determines whether the crisis is resolved through lawful institutions or coercion.',
    escalationEffects: { stability: -5, approval: -3, legitimacy: -3, trustGovernment: -3, fiscalCostGdpShare: 0.0006 },
    successOutcome: 'Institutional dialogue and lawful safeguards restore stability.',
    failureOutcome: 'Political instability deepens and governance weakens.',
    options: [
      { id: 'all-party-dialogue', label: 'Convene all-party dialogue and confidence-building process', summary: 'Support a lawful political dialogue with parties and civil society.', approach: 'dialogue', chance: 68, eligibleTypes: ['national-police', 'gendarmerie', 'criminal-investigation'], requiredResponsibilities: ['public-order', 'community-policing', 'criminal-investigation'], effects: { success: { stability: 4, legitimacy: 3, approval: 2, trustPolice: 1 }, failure: { stability: -2, approval: -1 } } },
      { id: 'protect-institutions', label: 'Protect state institutions and lawful political process', summary: 'Provide neutral public-safety protection for lawful institutions and peaceful politics.', approach: 'protective', chance: 64, eligibleTypes: ['national-police', 'gendarmerie'], requiredResponsibilities: ['public-order', 'public-safety'], effects: { success: { stability: 2, publicSafety: 2, legitimacy: 1 }, failure: { stability: -2, trustPolice: -2, approval: -1 } } },
      { id: 'legal-accountability', label: 'Public inquiry into the causes with legal accountability', summary: 'Establish a lawful inquiry and accountability process for alleged abuses.', approach: 'investigation', chance: 66, eligibleTypes: ['criminal-investigation', 'national-police'], requiredResponsibilities: ['criminal-investigation', 'anti-corruption'], effects: { success: { legitimacy: 4, corruptionRisk: -3, approval: 2, civilLiberties: 1 }, failure: { approval: -2, stability: -1 } } }
    ]
  },
  'corruption-scandal': {
    label: 'Corruption scandal',
    group: 'political',
    description: 'A corruption scandal has implicated public officials and undermined institutional trust.',
    baseSeverity: [1, 4],
    eligibleTypes: ['criminal-investigation', 'organized-crime', 'national-police'],
    requiredResponsibilities: ['anti-corruption', 'criminal-investigation', 'financial-crimes'],
    areas: ['capital', 'national'],
    militaryAllowed: false,
    publicImpact: 'Public trust in institutions and the integrity of public services are damaged.',
    economicConsequences: 'Investor confidence and public procurement integrity suffer.',
    politicalConsequences: 'Parliament and the public demand an independent, lawful response.',
    escalationEffects: { approval: -3, legitimacy: -4, corruptionRisk: 4, trustGovernment: -3, stability: -2, reputation: -2 },
    successOutcome: 'An independent lawful inquiry restores accountability and institutional trust.',
    failureOutcome: 'The scandal widens and reinforces perceptions of impunity.',
    options: [
      { id: 'independent-investigation', label: 'Refer to independent criminal investigation under judicial oversight', summary: 'Hand the case to an independent investigative body with court oversight.', approach: 'investigation', chance: 72, eligibleTypes: ['criminal-investigation', 'organized-crime', 'national-police'], requiredResponsibilities: ['anti-corruption', 'criminal-investigation', 'financial-crimes'], effects: { success: { legitimacy: 4, corruptionRisk: -4, approval: 2, trustPolice: 2, trustGovernment: 1 }, failure: { approval: -2, legitimacy: -1 } } },
      { id: 'internal-review', label: 'Ministerial internal review and corruption-risk audit', summary: 'Order an internal review and integrity audit with limited independence.', approach: 'protective', chance: 60, eligibleTypes: ['criminal-investigation', 'national-police'], requiredResponsibilities: ['anti-corruption', 'criminal-investigation'], effects: { success: { legitimacy: 1, corruptionRisk: -2, scrutiny: 1 }, failure: { approval: -2, legitimacy: -2, corruptionRisk: 2 } } },
      { id: 'transparency', label: 'Publish findings and strengthen parliamentary oversight', summary: 'Publish a verified account and invite parliamentary scrutiny.', approach: 'dialogue', chance: 66, eligibleTypes: ['national-police', 'criminal-investigation'], requiredResponsibilities: ['anti-corruption', 'public-safety', 'criminal-investigation'], effects: { success: { legitimacy: 3, scrutiny: 3, trustGovernment: 2, civilLiberties: 1, approval: 1 }, failure: { approval: -1, scrutiny: -1 } } }
    ]
  },
  'major-investigation': {
    label: 'Major criminal investigation',
    group: 'crime',
    description: 'A major criminal investigation is under public scrutiny and needs dedicated investigative capacity.',
    baseSeverity: [1, 4],
    eligibleTypes: ['criminal-investigation', 'organized-crime', 'national-police'],
    requiredResponsibilities: ['criminal-investigation', 'organized-crime', 'financial-crimes'],
    areas: ['national', 'capital'],
    militaryAllowed: false,
    publicImpact: 'Public confidence in the justice system and community safety are at stake.',
    economicConsequences: 'Prolonged major crime reduces local investment and insurance costs rise.',
    politicalConsequences: 'The public judges the government on competence and respect for due process.',
    escalationEffects: { crimeIndex: 3, publicSafety: -2, approval: -2, trustPolice: -2 },
    successOutcome: 'Dedicated lawful investigative work advances the case and restores confidence.',
    failureOutcome: 'The investigation stalls and the public loses confidence.',
    options: [
      { id: 'task-force', label: 'Multi-agency investigation with prosecutors and forensic support', summary: 'Stand up a coordinated investigation with judicial oversight and specialist support.', approach: 'investigation', chance: 72, eligibleTypes: ['criminal-investigation', 'organized-crime', 'national-police'], requiredResponsibilities: ['criminal-investigation', 'organized-crime'], effects: { success: { crimeIndex: -4, publicSafety: 2, trustPolice: 2, legitimacy: 2, approval: 1 }, failure: { crimeIndex: 1, trustPolice: -1, approval: -1 } } },
      { id: 'victim-support', label: 'Public appeal and victim-support coordination', summary: 'Coordinate victim support and a lawful public information appeal.', approach: 'public-order', chance: 62, eligibleTypes: ['national-police', 'gendarmerie'], requiredResponsibilities: ['public-order', 'public-safety'], effects: { success: { publicSafety: 2, trustPolice: 2, approval: 1, crimeIndex: -1 }, failure: { approval: -1, trustPolice: -1 } } }
    ]
  },
  'infrastructure-emergency': {
    label: 'Infrastructure emergency',
    group: 'emergency',
    description: 'A major infrastructure failure has created an emergency affecting essential services.',
    baseSeverity: [1, 4],
    eligibleTypes: ['emergency-response', 'national-police', 'gendarmerie'],
    requiredResponsibilities: ['emergency-response', 'disaster-relief', 'public-safety'],
    areas: ['capital', 'national'],
    militaryAllowed: false,
    publicImpact: 'Essential services, public safety and confidence in government capability are affected.',
    economicConsequences: 'Repair costs and lost output create a measurable economic burden.',
    politicalConsequences: 'Visible competence in emergency management can strengthen public trust.',
    escalationEffects: { publicSafety: -4, approval: -3, stability: -2, fiscalCostGdpShare: 0.0005 },
    successOutcome: 'Coordinated emergency response restores essential services and public confidence.',
    failureOutcome: 'The emergency persists and public frustration rises.',
    options: [
      { id: 'civil-protection', label: 'Coordinated civil-protection emergency response', summary: 'Mobilize emergency-response institutions for rescue, relief and service restoration.', approach: 'emergency', chance: 74, eligibleTypes: ['emergency-response', 'national-police', 'gendarmerie'], requiredResponsibilities: ['emergency-response', 'disaster-relief', 'public-safety'], effects: { success: { publicSafety: 4, approval: 3, trustPolice: 2, stability: 1 }, failure: { publicSafety: -3, approval: -2, stability: -1 } } },
      { id: 'technical-recovery', label: 'Technical recovery and utility coordination with transparency', summary: 'Coordinate technical repairs and publish transparent recovery updates.', approach: 'emergency', chance: 68, eligibleTypes: ['emergency-response', 'national-police', 'gendarmerie'], requiredResponsibilities: ['emergency-response', 'disaster-relief', 'public-safety'], effects: { success: { publicSafety: 3, approval: 2, legitimacy: 1, stability: 1 }, failure: { approval: -2, publicSafety: -2 } } },
      { id: 'security-support', label: 'Security cordon and public-safety support while repairs proceed', summary: 'Provide lawful public-safety support and cordon affected areas.', approach: 'public-order', chance: 66, eligibleTypes: ['national-police', 'gendarmerie', 'emergency-response'], requiredResponsibilities: ['public-order', 'public-safety', 'emergency-response'], effects: { success: { publicSafety: 2, stability: 1, approval: 1 }, failure: { publicSafety: -2, approval: -1 } } }
    ]
  },
  'public-safety-emergency': {
    label: 'Public safety emergency',
    group: 'emergency',
    description: 'A public-safety emergency requires immediate lawful coordination across response agencies.',
    baseSeverity: [2, 5],
    eligibleTypes: ['emergency-response', 'national-police', 'gendarmerie'],
    requiredResponsibilities: ['emergency-response', 'public-safety', 'disaster-relief'],
    areas: ['capital', 'national'],
    militaryAllowed: false,
    publicImpact: 'Lives and public safety are directly at risk and the public expects rapid lawful action.',
    economicConsequences: 'Emergency response costs and disruption weigh on the local economy.',
    politicalConsequences: 'Public confidence in competent, lawful emergency response is on the line.',
    escalationEffects: { publicSafety: -4, approval: -3, trustPolice: -2, fiscalCostGdpShare: 0.0003 },
    successOutcome: 'Emergency services resolve the threat and improve public confidence.',
    failureOutcome: 'The emergency causes avoidable harm and erodes public trust.',
    options: [
      { id: 'emergency-mobilization', label: 'Mobilize emergency services and public-safety coordination', summary: 'Coordinate police and emergency agencies under lawful command.', approach: 'emergency', chance: 76, eligibleTypes: ['emergency-response', 'national-police', 'gendarmerie'], requiredResponsibilities: ['emergency-response', 'public-safety', 'disaster-relief'], effects: { success: { publicSafety: 4, approval: 3, trustPolice: 2, trustGovernment: 2 }, failure: { publicSafety: -3, approval: -2 } } },
      { id: 'community-alert', label: 'Public alert, community guidance and targeted support', summary: 'Alert the public, share safety guidance and support affected communities.', approach: 'deescalation', chance: 70, eligibleTypes: ['national-police', 'gendarmerie', 'emergency-response'], requiredResponsibilities: ['public-order', 'public-safety', 'community-policing'], effects: { success: { publicSafety: 2, trustPolice: 2, approval: 1, civilLiberties: 1 }, failure: { publicSafety: -2, trustPolice: -1 } } },
      { id: 'joint-response', label: 'Joint police-emergency response with oversight logging', summary: 'Combine agencies with documented accountability rules and oversight logging.', approach: 'protective', chance: 72, eligibleTypes: ['emergency-response', 'national-police'], requiredResponsibilities: ['emergency-response', 'public-safety', 'public-order'], effects: { success: { publicSafety: 3, legitimacy: 1, approval: 2 }, failure: { publicSafety: -3, trustPolice: -1 } } }
    ]
  }
});

function materializeOptions(rule, type) {
  return (rule?.options || []).map((option, index) => ({
    ...option,
    id: option.id,
    recommended: index === 0,
    type,
    effects: {
      success: { ...(option.effects?.success || {}) },
      failure: { ...(option.effects?.failure || {}) }
    }
  }));
}

function optionReasonUnavailable(country, incident, option) {
  if (!option.requiresExceptional) return null;
  if (incident.severity < (option.minSeverity ?? 4)) return 'Exceptional authorization is only available at severity 4 or above.';
  if (!canAuthorizeExceptional(country, incident)) {
    const legal = getLegalFramework(country, country.nationalSecurity?.legalFrameworkCode);
    if (legal.code === 'democratic' && incident.type === 'civil-unrest') return 'The democratic legal framework prohibits domestic military deployment for civil unrest.';
    return 'Legal conditions for exceptional military authorization are not met.';
  }
  return null;
}

export function canAuthorizeExceptional(country, incident) {
  if (!country || !incident) return false;
  if ((incident.severity ?? 0) < 4) return false;
  const rule = INCIDENT_RULES[incident.type];
  if (!rule || !rule.militaryAllowed) return false;
  if (incident.type === 'civil-unrest') {
    const legal = getLegalFramework(country, country.nationalSecurity?.legalFrameworkCode);
    if (legal.code === 'democratic') return false;
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Custom unit creation                                                 */
/* ------------------------------------------------------------------ */

export function createCustomUnit(world, countryOrId, input = {}, month = null, options = {}) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const ns = ensureNationalSecurity(world, country);
  const simulationMonth = month || currentMonthOf(world);
  const title = String(input.name || '').trim();
  const designation = String(input.designation || '').trim();
  const category = CUSTOM_UNIT_CATEGORIES.find((item) => item.id === input.categoryId || item.id === input.category || item.type === input.categoryId);
  if (!category) return { ok: false, reason: 'Select a valid unit category.' };
  if (title.length < 3 || title.length > 90) return { ok: false, reason: 'Unit name must be between 3 and 90 characters.' };
  if (designation.length < 2 || designation.length > 60) return { ok: false, reason: 'Official designation must be between 2 and 60 characters.' };
  const mission = String(input.mission || '').trim();
  if (mission.length < 8) return { ok: false, reason: 'Describe the general mission in at least 8 characters.' };
  const jurisdiction = JURISDICTIONS.some((item) => item.id === input.jurisdiction) ? input.jurisdiction : 'national';
  const activationConditions = String(input.activationConditions || '').trim();
  if (activationConditions.length < 5) return { ok: false, reason: 'Define lawful activation conditions.' };
  const oversightAuthority = String(input.oversightAuthority || '').trim();
  if (oversightAuthority.length < 3) return { ok: false, reason: 'Define the oversight authority.' };

  const existingNames = new Set(ns.institutions.filter((inst) => inst.status === 'active').map((inst) => String(inst.name).toLocaleLowerCase()));
  if (existingNames.has(title.toLocaleLowerCase())) return { ok: false, reason: 'An active institution with this name already exists.' };
  if (ns.institutions.length >= 24) return { ok: false, reason: 'Institutional ceiling reached (24). Further expansion requires consolidation.' };

  const validResponsibilities = new Set(LAW_ENFORCEMENT_RESPONSIBILITIES.map((item) => item.id));
  const responsibilities = Array.isArray(input.responsibilities) ? [...new Set(input.responsibilities)] : [];
  if (!responsibilities.length) return { ok: false, reason: 'Select at least one lawful responsibility.' };
  if (responsibilities.some((item) => !validResponsibilities.has(item))) return { ok: false, reason: 'One or more responsibilities are not recognized.' };
  if (responsibilities.some((item) => !category.allowedResponsibilities.includes(item))) {
    return { ok: false, reason: `Selected responsibilities must be lawful for a ${category.label}.` };
  }
  const validLimitations = new Set(UNIT_LIMITATIONS.map((item) => item.id));
  const limitations = Array.isArray(input.limitations) ? [...new Set(input.limitations)] : [];
  if (!limitations.length) return { ok: false, reason: 'Select at least one legal limitation.' };
  if (limitations.some((item) => !validLimitations.has(item))) return { ok: false, reason: 'One or more limitations are not recognized.' };
  if (category.type === 'military-sof' && !limitations.includes('exceptional-authorization-only')) {
    return { ok: false, reason: 'Military special operations units must include the exceptional-authorization-only limitation.' };
  }

  const annualBudget = Number(input.annualBudget);
  if (!Number.isFinite(annualBudget) || annualBudget <= 0) return { ok: false, reason: 'Annual budget must be a positive finite amount.' };
  const gdp = country.economy?.gdp;
  if (Number.isFinite(gdp) && gdp > 0 && annualBudget > gdp * 0.05) return { ok: false, reason: 'Annual budget cannot exceed 5% of national GDP.' };
  const personnelSize = Math.round(Number(input.personnelSize));
  if (!Number.isFinite(personnelSize) || personnelSize < 10 || personnelSize > 500000) return { ok: false, reason: 'Organizational size must be between 10 and 500,000 personnel.' };
  const levels = {
    infrastructureLevel: clamp(Math.round(Number(input.infrastructureLevel ?? 3)), 0, 5),
    trainingLevel: clamp(Math.round(Number(input.trainingLevel ?? 3)), 0, 5),
    recruitmentLevel: clamp(Math.round(Number(input.recruitmentLevel ?? 3)), 0, 5),
    equipmentLevel: clamp(Math.round(Number(input.equipmentLevel ?? 3)), 0, 5)
  };
  if ([levels.infrastructureLevel, levels.trainingLevel, levels.recruitmentLevel, levels.equipmentLevel].some((value) => !Number.isFinite(value))) {
    return { ok: false, reason: 'Capability levels must be numbers between 0 and 5.' };
  }

  let parentName = 'Independent / direct executive oversight';
  let parentId = null;
  if (input.parentId && input.parentId !== 'independent') {
    const parent = ns.institutions.find((inst) => inst.id === input.parentId);
    if (!parent) return { ok: false, reason: 'Selected parent institution does not exist.' };
    parentName = parent.name;
    parentId = parent.id;
  }

  const { total: initialCost, breakdown: initialBreakdown } = calculateCustomUnitInitialCost(annualBudget, levels);
  const monthlyOperatingCost = annualBudget / 12;
  const typeMeta = INSTITUTION_TYPES[category.type] || INSTITUTION_TYPES['special-police'];
  const hasCivilianOversight = limitations.includes('civilian-oversight');
  const hasParliamentary = limitations.includes('parliamentary-reporting');
  const hasNoPolitical = limitations.includes('no-political-policing');
  const hasProportional = limitations.includes('proportional-force-only');
  const baseReadiness = clamp(32 + levels.trainingLevel * 5 + levels.recruitmentLevel * 4 + levels.equipmentLevel * 4 + levels.infrastructureLevel * 2 + (hasCivilianOversight ? 2 : 0), 20, 90);

  ns.counters.customSeq += 1;
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'unit';
  const institution = {
    id: `${country.id}:custom:${ns.counters.customSeq}:${slug}`,
    name: title,
    designation,
    type: category.type,
    kind: ['special-police', 'counterterrorism', 'military-sof'].includes(category.type) ? 'unit' : 'institution',
    group: typeMeta.group,
    categoryLabel: category.label,
    categoryId: category.id,
    parent: parentName,
    parentId,
    establishedYear: Number(String(simulationMonth).slice(0, 4)) || null,
    mission,
    capabilities: [category.description],
    structureSummary: `Custom organisation of ${personnelSize.toLocaleString('en-US')} personnel under ${parentName}.`,
    personnelSize,
    annualBudget,
    annualCostEstimate: annualBudget,
    annualCostNote: 'Player-authorized annual budget; charged to the national treasury monthly.',
    recruitmentRequirement: `Abstract recruitment standard level ${levels.recruitmentLevel}/5 — custom requirement.`,
    trainingRequirement: `Abstract training investment level ${levels.trainingLevel}/5 — custom requirement.`,
    responsibilities,
    jurisdiction,
    source: options.ai ? 'AI government established institution' : 'Player-established custom institution',
    sourceType: 'custom',
    establishedYearNote: null,
    readiness: baseReadiness,
    baseReadiness,
    trainingLevel: levels.trainingLevel,
    recruitmentLevel: levels.recruitmentLevel,
    equipmentLevel: levels.equipmentLevel,
    infrastructureLevel: levels.infrastructureLevel,
    costGdpShare: null,
    custom: true,
    createdBy: options.ai ? 'ai' : 'player',
    status: 'active',
    createdMonth: simulationMonth,
    activationConditions,
    limitations,
    oversightAuthority,
    budgetShare: null,
    lastFundedMonth: null,
    fundingStatus: 'adequate',
    efficiency: null,
    readinessHistory: [{ month: simulationMonth, readiness: baseReadiness }],
    monthlyOperatingCost,
    annualOperatingCost: annualBudget,
    costBreakdown: buildOperatingBreakdown(monthlyOperatingCost, levels)
  };

  const charge = chargeTreasury(country, initialCost);
  ns.institutions.push(institution);
  ns.finance.customMonthlyCommitment = ns.institutions.filter((inst) => inst.custom && inst.status === 'active').reduce((sum, inst) => sum + monthlyCostOfInstitution(country, inst), 0);
  ns.finance.totalSpent = (ns.finance.totalSpent || 0) + initialCost;
  ns.finance.setupSpending = (ns.finance.setupSpending || 0) + initialCost;
  ns.finance.lastCreation = { month: simulationMonth, name: title, initialCost, annualBudget, monthlyOperatingCost };

  const budget = calculateMonthlyBudget(country);
  const costPressure = Boolean(budget && annualBudget > budget.monthlyRevenue * 12 * 0.03);
  const perCategoryGain = category.type === 'emergency-response' ? 3 : ['counterterrorism', 'border-security'].includes(category.type) ? 2 : 1;
  const effects = {
    publicSafety: perCategoryGain,
    trustPolice: hasCivilianOversight ? 2 : -1,
    legitimacy: hasCivilianOversight && (hasNoPolitical || hasProportional) ? 2 : hasCivilianOversight ? 1 : -2,
    civilLiberties: hasNoPolitical && hasProportional ? 1 : -2,
    approval: costPressure ? -1 : 1,
    trustGovernment: costPressure ? -1 : 0.5,
    reputation: hasCivilianOversight ? 1 : -1,
    scrutiny: hasParliamentary ? 1 : 0,
    stability: 0
  };
  const effectResult = applyEffects(country, ns, effects, { scale: 1 });

  const report = addSecurityReport(world, country, {
    kind: 'institution-created',
    type: 'establishment',
    month: simulationMonth,
    title: `New institution established: ${title}`,
    summary: `${designation} was established under ${parentName} with ${personnelSize.toLocaleString('en-US')} personnel. Initial cost $${Math.round(initialCost).toLocaleString('en-US')} and an annual budget of $${Math.round(annualBudget).toLocaleString('en-US')}.`,
    confidence: 'high',
    reliabilityPct: 100,
    accurate: true,
    delayed: false,
    severity: 2,
    findings: [
      `Category: ${category.label}`,
      `Legal jurisdiction: ${JURISDICTIONS.find((item) => item.id === jurisdiction)?.label || jurisdiction}`,
      `Lawful responsibilities: ${responsibilities.map((item) => RESPONSIBILITY_LABELS[item] || item).join(', ')}`,
      `Oversight authority: ${oversightAuthority}`,
      `Legal limitations: ${limitations.map((item) => LIMITATION_LABELS[item] || item).join(', ')}`,
      `Initial establishment cost: $${Math.round(initialCost).toLocaleString('en-US')}`,
      `Monthly operating cost: $${Math.round(monthlyOperatingCost).toLocaleString('en-US')}`,
      `Long-term annual commitment: $${Math.round(annualBudget).toLocaleString('en-US')}`
    ],
    effects: effectResult.changes,
    institutionId: institution.id,
    initialCost,
    initialBreakdown: Object.fromEntries(Object.entries(initialBreakdown).map(([key, value]) => [key, round2(value)])),
    annualBudget,
    monthlyOperatingCost,
    charge
  });

  institution.initialCost = initialCost;
  institution.initialCostBreakdown = initialBreakdown;
  return {
    ok: true,
    institution,
    initialCost,
    initialCostBreakdown: initialBreakdown,
    monthlyOperatingCost,
    annualOperatingCost: annualBudget,
    financials: computeFinancials(world, country),
    effects: effectResult.changes,
    costPressure,
    report,
    charge
  };
}

/* ------------------------------------------------------------------ */
/* Eligibility and response                                             */
/* ------------------------------------------------------------------ */

function jurisdictionAllows(institution, incident) {
  const jurisdiction = institution.jurisdiction || 'national';
  if (jurisdiction === 'national' || jurisdiction === 'specialized') return true;
  if (jurisdiction === 'capital') return incident.area === 'capital';
  if (jurisdiction === 'border') return incident.area === 'border' || incident.area === 'maritime' || incident.type === 'border-incident';
  if (jurisdiction === 'maritime') return incident.area === 'maritime' || incident.type === 'border-incident';
  return true;
}

export function getEligibleResponders(world, countryOrId, incident, option = null) {
  const country = resolveCountry(world, countryOrId);
  if (!country || !incident) return [];
  const ns = ensureNationalSecurity(world, country);
  const rule = INCIDENT_RULES[incident.type];
  if (!rule) return [];
  const financials = computeFinancials(world, country);
  const exceptionalOk = canAuthorizeExceptional(country, incident);
  const allowedTypes = option?.requiresExceptional ? ['military-sof'] : (option?.eligibleTypes || rule.eligibleTypes);
  const requiredResponsibilities = option?.requiredResponsibilities || (option?.requiresExceptional ? [] : rule.requiredResponsibilities);
  const minReadiness = option?.minReadiness ?? 15;
  const responders = [];

  for (const inst of ns.institutions) {
    if (!inst || inst.status !== 'active') continue;
    if (inst.type === 'military-sof') {
      if (option) {
        if (!option.requiresExceptional) continue;
        if ((incident.severity ?? 0) < (option.minSeverity ?? 4)) continue;
      } else if (!rule.militaryAllowed || !exceptionalOk) {
        continue;
      }
      if (!exceptionalOk) continue;
    } else if (option?.requiresExceptional) {
      continue;
    }
    if (!allowedTypes.includes(inst.type)) continue;
    const responsibilities = Array.isArray(inst.responsibilities) ? inst.responsibilities : [];
    if (requiredResponsibilities.length && !responsibilities.some((item) => requiredResponsibilities.includes(item))) continue;
    if (!jurisdictionAllows(inst, incident)) continue;
    if ((inst.readiness ?? 0) < minReadiness) continue;
    if (financials.complete && financials.fundingRatio < 0.15) continue;
    responders.push({
      institution: inst,
      readiness: inst.readiness,
      exceptional: inst.type === 'military-sof',
      legalBasis: inst.type === 'military-sof'
        ? 'Declared exceptional legal authorization'
        : `${(INSTITUTION_TYPES[inst.type]?.label) || inst.categoryLabel || inst.type} mandate`,
      note: inst.type === 'military-sof'
        ? 'Exceptional circumstances only; carries elevated legitimacy and civil-liberties risk.'
        : `Oversight: ${inst.oversightAuthority || 'standard legal oversight'}`
    });
  }
  responders.sort((a, b) => b.readiness - a.readiness || String(a.institution.id).localeCompare(String(b.institution.id)));
  return responders;
}

export function getAvailableOptions(world, countryOrId, incident) {
  const country = resolveCountry(world, countryOrId);
  if (!country || !incident) return [];
  const rule = INCIDENT_RULES[incident.type];
  const baseOptions = Array.isArray(incident.options) && incident.options.length ? incident.options : materializeOptions(rule, incident.type);
  return baseOptions.map((option) => {
    const reason = optionReasonUnavailable(country, incident, option);
    if (reason) return { ...option, available: false, reason, eligibleCount: 0 };
    const eligible = getEligibleResponders(world, country, incident, option);
    if (!eligible.length) return { ...option, available: false, reason: 'No legally eligible, adequately ready institution is available.', eligibleCount: 0 };
    return { ...option, available: true, reason: null, eligibleCount: eligible.length };
  });
}

export function pendingIncidentsForCountry(world, countryId, includeAll = false) {
  const state = ensureInternalSecurityState(world);
  return state.incidents.filter((incident) => incident.countryId === String(countryId) && (includeAll || incident.status === 'pending'));
}

export function getIncident(world, incidentId) {
  return ensureInternalSecurityState(world).incidents.find((incident) => incident.id === incidentId) || null;
}

function incidentWeights(country, ns) {
  const gov = country.government || {};
  const approval = Number.isFinite(gov.approval) ? gov.approval : 50;
  const stability = Number.isFinite(gov.stability) ? gov.stability : 55;
  const integrity = Number.isFinite(gov.integrity) ? gov.integrity : 50;
  const economy = country.economy || {};
  const unemployment = Number.isFinite(economy.unemployment) ? economy.unemployment : 5;
  const inflation = Number.isFinite(economy.inflation) ? economy.inflation : 4;
  const infrastructure = Number.isFinite(country.development?.infrastructure) ? country.development.infrastructure : 50;
  const threatLevel = country.security?.threatLevel || 0;
  const m = ns.metrics;
  const hasBorder = ns.institutions.some((inst) => Array.isArray(inst.responsibilities) && inst.responsibilities.includes('border-control'));
  const hostileNeighbor = Object.values(country.diplomacy?.relations || {}).some((value) => Number(value) <= -25);
  return [
    ['demonstration', 5 + (approval < 45 ? 8 : 0) + (stability < 55 ? 4 : 0)],
    ['strike', 3 + (unemployment > 7 ? 6 : 0) + (inflation > 8 ? 4 : 0)],
    ['civil-unrest', 0.5 + (stability < 42 ? 7 : 0) + (approval < 32 ? 4 : 0) + (m.publicTrustPolice < 35 ? 3 : 0)],
    ['organized-crime', 3 + (m.crimeIndex > 55 ? 6 : 0)],
    ['terrorism-threat', 0.8 + (threatLevel > 15 ? 5 : 0) + (stability < 38 ? 2 : 0)],
    ['hostage-crisis', 0.7 + (m.crimeIndex > 62 ? 2 : 0)],
    ['border-incident', 1 + (hasBorder ? 2 : 0) + (hostileNeighbor ? 3 : 0)],
    ['political-instability', 0.8 + (stability < 42 ? 6 : 0) + (integrity < 42 ? 3 : 0)],
    ['corruption-scandal', 0.8 + (integrity < 45 ? 6 : 0) + (m.corruptionRisk > 55 ? 4 : 0)],
    ['major-investigation', 2 + (m.crimeIndex > 48 ? 3 : 0)],
    ['infrastructure-emergency', 1 + (infrastructure < 40 ? 4 : 0)],
    ['public-safety-emergency', 1 + (m.publicSafety < 48 ? 4 : 0)]
  ];
}

function chooseWeighted(weights, rng) {
  const total = weights.reduce((sum, [, weight]) => sum + Math.max(0, weight), 0);
  if (total <= 0) return weights[0][0];
  let roll = rng() * total;
  for (const [type, weight] of weights) {
    roll -= Math.max(0, weight);
    if (roll <= 0) return type;
  }
  return weights[weights.length - 1][0];
}

function pickIncidentArea(country, rule, ns, rng) {
  const areas = Array.isArray(rule.areas) && rule.areas.length ? rule.areas : ['national'];
  let area;
  if (rule.areas?.length === 1) area = areas[0];
  else if (incidentTypeKey(rule) === 'border-incident' || areas.includes('border')) {
    const hasMaritime = ns.institutions.some((inst) => Array.isArray(inst.responsibilities) && inst.responsibilities.includes('maritime-security'));
    area = hasMaritime && rng() < 0.35 ? 'maritime' : 'border';
  } else {
    area = areas[Math.floor(rng() * areas.length) % areas.length];
  }
  const capital = country.identity?.capital || country.identity?.name || 'the capital';
  const location = area === 'capital' ? capital : area === 'border' ? 'Border region' : area === 'maritime' ? 'Maritime approaches' : 'Major urban centres';
  return { area, location };
}

function incidentTypeKey(rule) {
  return Object.keys(INCIDENT_RULES).find((key) => INCIDENT_RULES[key] === rule) || '';
}

export function generateInternalIncident(world, countryOrId, month = null, options = {}) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const ns = ensureNationalSecurity(world, country);
  const internal = ensureInternalSecurityState(world);
  const simulationMonth = month || currentMonthOf(world);
  const counter = internal.nextIncidentId++;
  const rng = seededRandom(`incident|${country.id}|${simulationMonth}|${counter}|${options.type || ''}`);
  const allowedTypes = Object.keys(INCIDENT_RULES);
  let type = options.type && INCIDENT_RULES[options.type] ? options.type : null;
  if (!type) {
    const weights = incidentWeights(country, ns);
    type = chooseWeighted(weights, rng);
  }
  const rule = INCIDENT_RULES[type];
  const areaInfo = options.area && ['capital', 'border', 'maritime', 'national'].includes(options.area)
    ? { area: options.area, location: options.area === 'capital' ? (country.identity?.capital || country.identity?.name || 'the capital') : options.area === 'border' ? 'Border region' : options.area === 'maritime' ? 'Maritime approaches' : 'Major urban centres' }
    : pickIncidentArea(country, rule, ns, rng);
  let severity = Number.isFinite(Number(options.severity)) ? Math.round(Number(options.severity)) : Math.round(rule.baseSeverity[0] + rng() * (rule.baseSeverity[1] - rule.baseSeverity[0]));
  severity = clamp(severity, 1, 5);
  const id = `inc-${country.id}-${counter}`;
  const deadlineMonth = addMonths(simulationMonth, severity >= 4 ? 0 : severity >= 2 ? 1 : 2);
  const timeSensitivity = severity >= 4 ? 'Immediate — respond before the end of the current month' : severity >= 2 ? 'Urgent — one-month response window' : 'Elevated — two-month response window';
  const incidentOptions = materializeOptions(rule, type);
  const incident = {
    id,
    countryId: String(country.id),
    type,
    label: rule.label,
    title: `${rule.label}: ${areaInfo.location}`,
    description: `${rule.description} Location: ${areaInfo.location}. Severity ${severity}/5.`,
    area: areaInfo.area,
    location: areaInfo.location,
    severity,
    status: 'pending',
    createdMonth: simulationMonth,
    deadlineMonth,
    timeSensitivity,
    publicImpact: rule.publicImpact,
    economicConsequences: rule.economicConsequences,
    politicalConsequences: rule.politicalConsequences,
    requiredResponsibilities: [...rule.requiredResponsibilities],
    responsibleInstitutionIds: [],
    exceptionalEligible: canAuthorizeExceptional(country, { type, severity }),
    options: incidentOptions,
    escalationEffects: { ...rule.escalationEffects },
    successOutcome: rule.successOutcome,
    failureOutcome: rule.failureOutcome,
    decisionId: null,
    responseId: null,
    responseLabel: null,
    responderId: null,
    responderName: null,
    outcome: null,
    resolvedMonth: null,
    effectsApplied: null,
    cost: 0
  };
  incident.responsibleInstitutionIds = getEligibleResponders(world, country, incident, null).map((item) => item.institution.id);

  internal.incidents.push(incident);
  trimClosedRecords(internal.incidents, 180, (item) => item.status === 'pending');
  ns.lastIncidentMonth = simulationMonth;
  ns.lastUpdatedMonth = simulationMonth;

  if (isPlayerCountry(world, country)) {
    world.decisions ||= [];
    const urgency = severity >= 4 ? 'critical' : severity === 3 ? 'urgent' : severity === 2 ? 'pressing' : 'routine';
    const legalOptions = incidentOptions.filter((option) => !optionReasonUnavailable(country, incident, option));
    const eligibleOptions = legalOptions.filter((option) => getEligibleResponders(world, country, incident, option).length > 0);
    const decisionOptions = eligibleOptions.length ? eligibleOptions : legalOptions;
    const decision = {
      id: `decision-${incident.id}`,
      category: 'security',
      urgency,
      title: incident.title,
      situation: `${incident.description} ${incident.publicImpact} ${incident.timeSensitivity}. Choose a lawful response approach; the National Security incident desk lets you select the exact eligible institution.`,
      options: decisionOptions.map((option) => ({
        id: option.id,
        label: option.label,
        description: option.summary,
        costs: {
          financial: -Math.abs(option.effects.success.fiscalCostGdpShare || 0),
          public: (option.effects.success.approval || 0) / 100,
          political: (option.effects.success.stability || 0) / 100
        },
        consequences: summarizeConsequences(option.effects.success),
        success: summarizeConsequences(option.effects.success),
        failure: summarizeConsequences(option.effects.failure),
        chance: option.chance,
        requiresExceptional: Boolean(option.requiresExceptional),
        recommended: Boolean(option.recommended)
      })),
      createdDate: firstDayOfMonth(simulationMonth),
      deadlineDate: firstDayAfterMonth(deadlineMonth),
      status: 'pending',
      countryId: String(country.id),
      incidentId: incident.id,
      source: 'internal-security'
    };
    world.decisions.push(decision);
    incident.decisionId = decision.id;
  }
  return incident;
}

function trimClosedRecords(array, max, isProtected) {
  if (array.length <= max) return;
  let excess = array.length - max;
  for (let i = 0; i < array.length && excess > 0;) {
    if (isProtected(array[i])) {
      i++;
      continue;
    }
    array.splice(i, 1);
    excess--;
  }
}

export function addSecurityReport(world, countryOrId, report) {
  const country = resolveCountry(world, countryOrId);
  const internal = ensureInternalSecurityState(world);
  const id = `rep-${country?.id || report.countryId || 'x'}-${internal.nextReportId++}`;
  const entry = {
    id,
    countryId: String(country?.id || report.countryId || ''),
    kind: report.kind || 'security-report',
    type: report.type || 'general',
    month: report.month || currentMonthOf(world),
    title: report.title || 'Security report',
    summary: report.summary || '',
    confidence: report.confidence || 'moderate',
    reliabilityPct: report.reliabilityPct ?? 70,
    accurate: report.accurate ?? true,
    delayed: report.delayed ?? false,
    incomplete: report.incomplete ?? false,
    severity: report.severity ?? 2,
    findings: Array.isArray(report.findings) ? report.findings : [],
    ...report,
    id,
    countryId: String(country?.id || report.countryId || '')
  };
  internal.reports.push(entry);
  trimClosedRecords(internal.reports, 320, () => true);
  if (internal.reports.length > 320) internal.reports.splice(0, internal.reports.length - 320);
  return entry;
}

function addSecurityAlert(world, countryOrId, alert) {
  const country = resolveCountry(world, countryOrId);
  const internal = ensureInternalSecurityState(world);
  const entry = {
    id: `alert-${country?.id || 'x'}-${internal.nextAlertId++}`,
    countryId: String(country?.id || ''),
    month: alert.month || currentMonthOf(world),
    severity: alert.severity ?? 3,
    title: alert.title || 'National security alert',
    summary: alert.summary || '',
    confidence: alert.confidence || 'moderate',
    type: alert.type || 'security',
    reportId: alert.reportId || null,
    ...alert,
    id: `alert-${country?.id || 'x'}-${internal.nextAlertId - 1}`,
    countryId: String(country?.id || '')
  };
  internal.alerts.push(entry);
  if (internal.alerts.length > 60) internal.alerts.splice(0, internal.alerts.length - 60);
  return entry;
}

export function rejectIneligibleResponder(world, country, incident, option, institutionId) {
  const eligible = getEligibleResponders(world, country, incident, option);
  const selected = institutionId ? ensureNationalSecurity(world, country).institutions.find((inst) => inst.id === institutionId) : null;
  if (institutionId && !selected) return 'Selected institution does not exist.';
  if (institutionId && selected && !eligible.some((item) => item.institution.id === institutionId)) {
    return `${selected.name} is not legally eligible for this response.`;
  }
  if (!eligible.length) return 'No legally eligible, adequately ready institution is available.';
  return null;
}

export function respondToIncident(world, countryOrId, incidentId, optionId, institutionId = null, month = null) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const ns = ensureNationalSecurity(world, country);
  const internal = ensureInternalSecurityState(world);
  const incident = internal.incidents.find((item) => item.id === incidentId);
  if (!incident) return { ok: false, reason: 'Incident not found.' };
  if (String(incident.countryId) !== String(country.id)) return { ok: false, reason: 'Incident does not belong to this country.' };
  if (incident.status !== 'pending') return { ok: false, reason: `Incident is already ${incident.status}.` };
  const simulationMonth = month || currentMonthOf(world);
  const option = (incident.options || []).find((item) => item.id === optionId);
  if (!option) return { ok: false, reason: 'Invalid response option.' };
  const reason = optionReasonUnavailable(country, incident, option);
  if (reason) return { ok: false, reason };
  const eligible = getEligibleResponders(world, country, incident, option);
  const failure = rejectIneligibleResponder(world, country, incident, option, institutionId);
  if (failure) return { ok: false, reason: failure, eligibleInstitutionIds: eligible.map((item) => item.institution.id) };
  let selected = institutionId ? eligible.find((item) => item.institution.id === institutionId)?.institution : null;
  if (!selected) selected = eligible[0].institution;

  const financials = computeFinancials(world, country);
  let chance = (option.chance || 55) + (selected.readiness - 50) * 0.35 - ((incident.severity || 2) - 2) * 4;
  if (financials.complete) chance += (Math.min(1.15, financials.fundingRatio) - 1) * 10;
  if (ns.metrics.publicTrustPolice > 60 && ['dialogue', 'deescalation'].includes(option.approach)) chance += 4;
  chance = clamp(Math.round(chance), 12, 95);
  const roll = hash32(`${incident.id}|${option.id}|${selected.id}|${simulationMonth}`) % 100;
  const success = roll < chance;
  const effects = success ? option.effects.success : option.effects.failure;
  const scale = 0.75 + (incident.severity || 2) * 0.12;
  const result = applyEffects(country, ns, effects, { scale, institution: selected });
  selected.readiness = clamp((selected.readiness ?? 50) + (success ? 2 : -5) - (selected.type === 'military-sof' ? 2 : 0), 5, 100);
  selected.lastDeployedMonth = simulationMonth;
  selected.readinessHistory ||= [];
  const lastHistory = selected.readinessHistory[selected.readinessHistory.length - 1];
  if (!lastHistory || lastHistory.month !== simulationMonth) {
    selected.readinessHistory.push({ month: simulationMonth, readiness: Math.round(selected.readiness) });
    if (selected.readinessHistory.length > 24) selected.readinessHistory.splice(0, selected.readinessHistory.length - 24);
  }
  const resolvedAt = firstDayOfMonth(simulationMonth);
  incident.status = success ? 'resolved' : 'failed';
  incident.resolvedMonth = simulationMonth;
  incident.responseId = option.id;
  incident.responseLabel = option.label;
  incident.responderId = selected.id;
  incident.responderName = selected.name;
  incident.success = success;
  incident.chance = chance;
  incident.outcome = `${option.label} by ${selected.name} — ${success ? 'successful' : 'failed'}.`;
  incident.effectsApplied = { ...effects };
  incident.cost = result.charged;

  let decision = null;
  if (Array.isArray(world.decisions)) {
    decision = world.decisions.find((item) => item.id === incident.decisionId) || world.decisions.find((item) => item.incidentId === incident.id && item.status === 'pending');
    if (decision) {
      decision.status = 'resolved';
      decision.resolvedDate = resolvedAt;
      decision.chosenOption = option.id;
      decision.outcome = { incidentId: incident.id, success, responderId: selected.id, responderName: selected.name, effects: result.changes };
    }
  }

  ns.incidentsHandled = (ns.incidentsHandled || 0) + 1;
  ns.lastUpdatedMonth = simulationMonth;

  const report = addSecurityReport(world, country, {
    kind: 'incident-response',
    type: incident.type,
    month: simulationMonth,
    title: `${incident.title} — ${success ? 'resolved' : 'response failed'}`,
    summary: `${incident.location} incident (severity ${incident.severity}/5) answered with "${option.label}" by ${selected.name}. Outcome: ${success ? 'successful' : 'failed'} (${chance}% estimated success probability). ${success ? incident.successOutcome : incident.failureOutcome}`,
    confidence: 'high',
    reliabilityPct: 100,
    accurate: true,
    delayed: false,
    severity: incident.severity,
    findings: [
      `Location: ${incident.location}`,
      `Responding institution: ${selected.name}`,
      `Legal basis: ${selected.type === 'military-sof' ? 'Declared exceptional legal authorization' : selected.categoryLabel || selected.type}`,
      `Outcome: ${success ? 'Resolved' : 'Failed'}`,
      `Estimated response cost: $${Math.round(result.charged).toLocaleString('en-US')}`
    ],
    effects: result.changes,
    institutionId: selected.id,
    incidentId: incident.id,
    success,
    cost: result.charged
  });

  return {
    ok: true,
    success,
    status: incident.status,
    incident,
    institution: selected,
    option,
    chance,
    effects: result.changes,
    cost: result.charged,
    decision,
    report
  };
}

export function escalateIncident(world, countryOrId, incident, month = null) {
  const country = resolveCountry(world, countryOrId);
  if (!country || !incident || incident.status !== 'pending') return null;
  const ns = ensureNationalSecurity(world, country);
  const rule = INCIDENT_RULES[incident.type];
  const simulationMonth = month || currentMonthOf(world);
  const effects = rule?.escalationEffects || incident.escalationEffects || {};
  const scale = 0.75 + (incident.severity || 2) * 0.12;
  const result = applyEffects(country, ns, effects, { scale });
  incident.status = 'escalated';
  incident.resolvedMonth = simulationMonth;
  incident.success = false;
  incident.outcome = 'No lawful response was ordered before the deadline; the incident escalated.';
  incident.effectsApplied = { ...effects };
  incident.cost = result.charged;
  if (Array.isArray(world.decisions) && incident.decisionId) {
    const decision = world.decisions.find((item) => item.id === incident.decisionId);
    if (decision && decision.status === 'pending') {
      decision.status = 'expired';
      decision.resolvedDate = firstDayOfMonth(simulationMonth);
      decision.outcome = { expired: true, message: 'Incident escalated without a government response' };
    }
  }
  addSecurityReport(world, country, {
    kind: 'incident-escalated',
    type: incident.type,
    month: simulationMonth,
    title: `${incident.title} — escalated`,
    summary: `${incident.title} passed its response deadline at ${incident.location} without an authorized response. Severity ${incident.severity}/5. ${rule?.failureOutcome || ''}`,
    confidence: 'high',
    reliabilityPct: 100,
    accurate: true,
    severity: incident.severity,
    findings: [`Location: ${incident.location}`, 'No lawful response ordered before deadline', `Deadline: ${incident.deadlineMonth}`],
    effects: result.changes,
    incidentId: incident.id,
    success: false
  });
  return { ok: true, incident, effects: result.changes };
}

/* ------------------------------------------------------------------ */
/* National operations                                                  */
/* ------------------------------------------------------------------ */

export const NATIONAL_OPERATIONS = Object.freeze([
  {
    id: 'organized-crime-investigation',
    name: 'National organized-crime investigation',
    description: 'A multi-agency lawful investigation into serious organized-crime networks.',
    minDuration: 4, maxDuration: 16, defaultDuration: 8,
    budgetGdpShare: 0.0006, minBudgetGdpShare: 0.0002,
    requiredTypes: ['organized-crime', 'criminal-investigation', 'national-police', 'gendarmerie'],
    requiredResponsibilities: ['organized-crime', 'criminal-investigation'],
    oversightAuthority: 'Parliamentary security committee and judicial oversight',
    publicImpact: 'Visible progress against organized crime can strengthen public safety and confidence in the rule of law.',
    objectives: ['Map and disrupt serious organized-crime networks', 'Coordinate investigative agencies under judicial oversight', 'Improve prosecution outcomes and public reporting'],
    successCriteria: 'Measurable reduction in organized-crime activity with lawful prosecutions and oversight compliance.',
    startEffects: { publicSafety: 1, approval: 1 },
    successEffects: { crimeIndex: -8, publicSafety: 5, trustPolice: 4, legitimacy: 3, approval: 2, corruptionRisk: -2 },
    failureEffects: { crimeIndex: 2, approval: -2, trustPolice: -2, legitimacy: -1 },
    successFindings: ['Networks disrupted through lawful investigations', 'Interagency cooperation improved', 'Judicial and parliamentary oversight maintained'],
    failureFindings: ['Investigations stalled due to capacity or coordination gaps', 'Public expectations were not met', 'Oversight noted operational shortcomings']
  },
  {
    id: 'anti-corruption-campaign',
    name: 'National anti-corruption campaign',
    description: 'An institutional integrity campaign combining investigations, audits and transparency measures.',
    minDuration: 4, maxDuration: 14, defaultDuration: 6,
    budgetGdpShare: 0.00045, minBudgetGdpShare: 0.00015,
    requiredTypes: ['criminal-investigation', 'organized-crime', 'national-police'],
    requiredResponsibilities: ['anti-corruption', 'criminal-investigation', 'financial-crimes'],
    oversightAuthority: 'Independent anti-corruption commission and parliamentary committee',
    publicImpact: 'Credible anti-corruption action can restore trust in institutions and improve public-integrity outcomes.',
    objectives: ['Investigate corruption allegations through lawful due process', 'Strengthen financial controls and public-integrity auditing', 'Publish periodic transparency reports'],
    successCriteria: 'Corruption-risk indicators decline and independent oversight confirms due-process compliance.',
    startEffects: { legitimacy: 1, trustGovernment: 1 },
    successEffects: { corruptionRisk: -8, legitimacy: 5, trustGovernment: 3, approval: 3, trustPolice: 2, scrutiny: 2 },
    failureEffects: { approval: -3, legitimacy: -3, corruptionRisk: 2 },
    successFindings: ['Corruption-risk indicators declined', 'Due process and oversight standards upheld', 'Public reporting improved institutional trust'],
    failureFindings: ['Campaign outcomes fell short of public expectations', 'Investigation capacity constrained results', 'Oversight called for stronger procedures']
  },
  {
    id: 'border-security-initiative',
    name: 'Border-security initiative',
    description: 'A coordinated program to strengthen lawful border management and cross-border cooperation.',
    minDuration: 4, maxDuration: 12, defaultDuration: 6,
    budgetGdpShare: 0.0005, minBudgetGdpShare: 0.00015,
    requiredTypes: ['border-security', 'gendarmerie', 'national-police'],
    requiredResponsibilities: ['border-control', 'customs', 'maritime-security'],
    oversightAuthority: 'Interior ministry inspectorate and parliamentary border committee',
    publicImpact: 'Improved border management can reduce cross-border crime while keeping trade and travel orderly.',
    objectives: ['Strengthen lawful border controls at priority crossings', 'Improve interagency coordination and customs integrity', 'Maintain transparent cross-border consultation channels'],
    successCriteria: 'Reduced border incidents and improved lawful interagency coordination.',
    startEffects: { publicSafety: 1, stability: 1 },
    successEffects: { publicSafety: 3, stability: 2, approval: 1, reputation: 1, crimeIndex: -2 },
    failureEffects: { publicSafety: -2, approval: -2, reputation: -1 },
    successFindings: ['Border management improved at priority crossings', 'Interagency coordination strengthened', 'Cross-border incident rates declined'],
    failureFindings: ['Border initiative produced limited measurable gains', 'Coordination gaps remained between agencies', 'Public communication was insufficient']
  },
  {
    id: 'counterterrorism-program',
    name: 'Counterterrorism security program',
    description: 'A lawful national program to prevent terrorism threats and protect critical public sites.',
    minDuration: 6, maxDuration: 18, defaultDuration: 9,
    budgetGdpShare: 0.0006, minBudgetGdpShare: 0.0002,
    requiredTypes: ['counterterrorism', 'intelligence', 'national-police', 'gendarmerie'],
    requiredResponsibilities: ['counterterrorism', 'threat-assessment', 'hostage-rescue'],
    oversightAuthority: 'Parliamentary intelligence committee and judicial authorization',
    publicImpact: 'A proportionate counterterrorism program can improve public safety while requiring careful civil-liberties oversight.',
    objectives: ['Improve threat assessment and prevention coordination', 'Protect critical public sites under lawful authorization', 'Maintain judicial and parliamentary oversight records'],
    successCriteria: 'Reduced credible threat indicators with documented compliance and oversight.',
    startEffects: { publicSafety: 1, scrutiny: 1 },
    successEffects: { publicSafety: 5, approval: 2, trustPolice: 2, legitimacy: 1, civilLiberties: -1 },
    failureEffects: { publicSafety: -2, approval: -2, trustPolice: -1, civilLiberties: -1 },
    successFindings: ['Threat prevention coordination improved', 'Protective measures reduced credible risks', 'Oversight records documented legal compliance'],
    failureFindings: ['Program outcomes were limited', 'Coordination between intelligence and police agencies lagged', 'Oversight identified documentation gaps']
  },
  {
    id: 'national-emergency-response',
    name: 'National emergency response operation',
    description: 'A whole-of-government civil-protection response to major emergencies.',
    minDuration: 2, maxDuration: 8, defaultDuration: 4,
    budgetGdpShare: 0.0007, minBudgetGdpShare: 0.0002,
    requiredTypes: ['emergency-response', 'national-police', 'gendarmerie'],
    requiredResponsibilities: ['emergency-response', 'disaster-relief', 'public-safety'],
    oversightAuthority: 'Civil-protection inspectorate and parliamentary emergency committee',
    publicImpact: 'Competent emergency response can protect lives and strengthen public confidence in government.',
    objectives: ['Mobilize emergency and public-safety agencies', 'Coordinate relief, recovery and public communication', 'Document expenditure and oversight compliance'],
    successCriteria: 'Essential services restored and public-safety outcomes improved within the operation window.',
    startEffects: { publicSafety: 2, approval: 1 },
    successEffects: { publicSafety: 5, approval: 4, trustPolice: 2, stability: 2 },
    failureEffects: { publicSafety: -3, approval: -3, stability: -1 },
    successFindings: ['Emergency response restored essential services', 'Interagency coordination proved effective', 'Public communication and oversight were maintained'],
    failureFindings: ['Response capacity was insufficient', 'Recovery coordination lagged', 'Public confidence was not restored']
  },
  {
    id: 'infrastructure-protection-program',
    name: 'Public infrastructure protection program',
    description: 'A protective-security program for critical public infrastructure and essential services.',
    minDuration: 4, maxDuration: 14, defaultDuration: 8,
    budgetGdpShare: 0.0004, minBudgetGdpShare: 0.00012,
    requiredTypes: ['emergency-response', 'national-police', 'gendarmerie', 'protective-security', 'intelligence'],
    requiredResponsibilities: ['critical-infrastructure-protection', 'emergency-response', 'public-safety', 'threat-assessment'],
    oversightAuthority: 'Sector regulators and parliamentary infrastructure committee',
    publicImpact: 'A risk-based protection program can reduce disruption to essential services and reassure the public.',
    objectives: ['Identify and protect high-risk critical infrastructure', 'Coordinate emergency and security agencies with regulators', 'Maintain transparent risk and oversight reporting'],
    successCriteria: 'Reduced infrastructure emergencies and documented protective coverage.',
    startEffects: { publicSafety: 1, stability: 1 },
    successEffects: { publicSafety: 3, stability: 2, approval: 1, legitimacy: 1 },
    failureEffects: { publicSafety: -2, approval: -2 },
    successFindings: ['Critical-infrastructure risk coverage improved', 'Emergency and security coordination strengthened', 'Regulatory oversight was maintained'],
    failureFindings: ['Protection coverage remained incomplete', 'Agency coordination was inconsistent', 'Risk reporting gaps persisted']
  }
]);

export function getOperationDefinition(typeId) {
  return NATIONAL_OPERATIONS.find((item) => item.id === typeId) || null;
}

export function startNationalOperation(world, countryOrId, typeId, options = {}) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const def = getOperationDefinition(typeId);
  if (!def) return { ok: false, reason: 'Unknown national-operation type.' };
  const ns = ensureNationalSecurity(world, country);
  const internal = ensureInternalSecurityState(world);
  const month = options.month || currentMonthOf(world);
  const gdp = country.economy?.gdp;
  if (!Number.isFinite(gdp) || gdp <= 0) return { ok: false, reason: 'A national GDP baseline is required to authorize an operation.' };
  const durationInput = Number(options.durationMonths ?? def.defaultDuration);
  if (!Number.isFinite(durationInput)) return { ok: false, reason: 'Operation duration must be a number of months.' };
  const durationMonths = clamp(Math.round(durationInput), def.minDuration, def.maxDuration);
  let totalBudget = options.totalBudget != null ? Number(options.totalBudget) : gdp * def.budgetGdpShare;
  if (!Number.isFinite(totalBudget) || totalBudget <= 0) return { ok: false, reason: 'Operation financial allocation must be a positive finite amount.' };
  if (totalBudget < gdp * def.minBudgetGdpShare) return { ok: false, reason: `Minimum financial allocation is ${(def.minBudgetGdpShare * 100).toFixed(3)}% of GDP.` };
  if (totalBudget > gdp * 0.02) return { ok: false, reason: 'Operation allocation cannot exceed 2% of GDP.' };

  const participants = [];
  if (Array.isArray(options.participatingIds) && options.participatingIds.length) {
    for (const id of options.participatingIds) {
      const inst = ns.institutions.find((item) => item.id === id);
      if (!inst || inst.status !== 'active') return { ok: false, reason: 'One or more selected participating institutions are unavailable.' };
      if (!def.requiredTypes.includes(inst.type) || !(inst.responsibilities || []).some((item) => def.requiredResponsibilities.includes(item))) {
        return { ok: false, reason: `${inst.name} does not hold the legal mandate or responsibility for this operation.` };
      }
      if (!participants.includes(inst)) participants.push(inst);
    }
  } else {
    const candidates = ns.institutions
      .filter((inst) => inst.status === 'active' && def.requiredTypes.includes(inst.type) && (inst.responsibilities || []).some((item) => def.requiredResponsibilities.includes(item)))
      .sort((a, b) => (b.readiness || 0) - (a.readiness || 0) || String(a.id).localeCompare(String(b.id)));
    participants.push(...candidates.slice(0, 3));
  }
  if (!participants.length) return { ok: false, reason: 'No active institution holds the legal mandate required for this operation.' };

  const oversightAuthority = String(options.oversightAuthority || def.oversightAuthority || '').trim();
  if (oversightAuthority.length < 3) return { ok: false, reason: 'Define the legal oversight authority for the operation.' };

  const monthlyBudget = totalBudget / durationMonths;
  const charge = chargeTreasury(country, monthlyBudget);
  const opId = `op-${country.id}-${internal.nextOperationId++}`;
  const operation = {
    id: opId,
    countryId: String(country.id),
    type: def.id,
    name: def.name,
    description: def.description,
    status: 'active',
    startedMonth: month,
    durationMonths,
    monthsCompleted: 0,
    totalBudget,
    monthlyBudget,
    spent: monthlyBudget,
    lastChargedMonth: month,
    participatingIds: participants.map((inst) => inst.id),
    participatingNames: participants.map((inst) => inst.name),
    oversightAuthority,
    objectives: [...def.objectives],
    successCriteria: def.successCriteria,
    publicImpact: def.publicImpact,
    progress: 0,
    createdBy: options.createdBy || (isPlayerCountry(world, country) ? 'player' : 'ai'),
    outcome: null,
    success: null,
    completedMonth: null,
    finalReport: null,
    startCharge: charge
  };
  internal.operations.push(operation);
  trimClosedRecords(internal.operations, 120, (item) => item.status === 'active');

  const startEffects = applyEffects(country, ns, def.startEffects || {}, { scale: 1 });
  for (const inst of participants) {
    inst.readiness = clamp((inst.readiness ?? 50) + 1, 5, 100);
  }
  const report = addSecurityReport(world, country, {
    kind: 'operation-authorized',
    type: def.id,
    month,
    title: `Operation authorized: ${def.name}`,
    summary: `${participants.map((inst) => inst.name).join(', ')} authorized for ${durationMonths} months with a total allocation of $${Math.round(totalBudget).toLocaleString('en-US')} under ${oversightAuthority}.`,
    confidence: 'high',
    reliabilityPct: 100,
    accurate: true,
    severity: 2,
    findings: [
      `Participating institutions: ${participants.map((inst) => inst.name).join(', ')}`,
      `Duration: ${durationMonths} months`,
      `Total allocation: $${Math.round(totalBudget).toLocaleString('en-US')} ($${Math.round(monthlyBudget).toLocaleString('en-US')} monthly)`,
      `Oversight authority: ${oversightAuthority}`,
      ...def.objectives.map((objective) => `Objective: ${objective}`),
      `Success criteria: ${def.successCriteria}`
    ],
    effects: startEffects.changes,
    operationId: opId
  });

  return {
    ok: true,
    operation,
    participants,
    monthlyBudget,
    totalBudget,
    charge,
    startEffects: startEffects.changes,
    report,
    financials: computeFinancials(world, country)
  };
}

function oversightQuality(authority) {
  const text = String(authority || '');
  if (/parliament|judicial|court|independent|civilian|committee/i.test(text)) return 1;
  if (/ministry|inspector|regulator|audit/i.test(text)) return 0.65;
  return 0.35;
}

export function advanceCountryOperations(world, country, month, ns) {
  const internal = ensureInternalSecurityState(world);
  const operations = internal.operations.filter((op) => op.countryId === String(country.id) && op.status === 'active');
  let chargedTotal = 0;
  for (const op of operations) {
    if (op.lastChargedMonth === month) continue;
    const def = getOperationDefinition(op.type);
    const monthlyBudget = Number(op.monthlyBudget) || 0;
    const remaining = Math.max(0, (Number(op.totalBudget) || 0) - (Number(op.spent) || 0));
    const installment = Math.min(monthlyBudget, remaining);
    let charge = null;
    if (installment > 0) {
      charge = chargeTreasury(country, installment);
      op.spent = Math.min(op.totalBudget, (op.spent || 0) + installment);
      chargedTotal += installment;
      ns.finance ||= {};
      ns.finance.totalSpent = (ns.finance.totalSpent || 0) + installment;
    }
    op.lastChargedMonth = month;
    op.monthsCompleted = (op.monthsCompleted || 0) + 1;
    const participants = (op.participatingIds || []).map((id) => ns.institutions.find((inst) => inst.id === id)).filter(Boolean);
    const avgReadiness = participants.length ? participants.reduce((sum, inst) => sum + (inst.readiness || 50), 0) / participants.length : 50;
    const finance = computeFinancials(world, country);
    const fundingFactor = finance.fundingRatio == null ? 0.85 : clamp(finance.fundingRatio, 0.4, 1.15);
    const quality = oversightQuality(op.oversightAuthority);
    const monthlyProgress = (100 / Math.max(1, op.durationMonths)) * (0.62 + avgReadiness / 250 + quality * 0.18) * (0.65 + fundingFactor * 0.35);
    op.progress = clamp((op.progress || 0) + monthlyProgress, 0, 100);
    op.avgReadiness = Math.round(avgReadiness);
    op.lastCharge = charge;

    if (op.monthsCompleted >= op.durationMonths) {
      const successChance = clamp(32 + avgReadiness * 0.35 + quality * 10 - (ns.metrics.corruptionRisk - 50) * 0.18 + (op.progress - 90) * 0.25, 12, 92);
      const roll = (hash32(`${op.id}|${month}|${Math.round(op.spent)}`) % 1000) / 10;
      const success = roll < successChance;
      const effects = (success ? def?.successEffects : def?.failureEffects) || {};
      const result = applyEffects(country, ns, effects, { scale: 1 });
      for (const inst of participants) {
        inst.readiness = clamp((inst.readiness ?? 50) + (success ? 3 : -3), 5, 100);
        inst.readinessHistory ||= [];
        const lastHistory = inst.readinessHistory[inst.readinessHistory.length - 1];
        if (!lastHistory || lastHistory.month !== month) {
          inst.readinessHistory.push({ month, readiness: Math.round(inst.readiness) });
          if (inst.readinessHistory.length > 24) inst.readinessHistory.splice(0, inst.readinessHistory.length - 24);
        }
      }
      op.status = 'completed';
      op.completedMonth = month;
      op.outcome = success ? 'successful' : 'limited';
      op.success = success;
      op.successChance = Math.round(successChance);
      op.progress = 100;
      ns.operationsCompleted = (ns.operationsCompleted || 0) + 1;
      const findings = success ? (def?.successFindings || []) : (def?.failureFindings || []);
      const report = addSecurityReport(world, country, {
        kind: 'operation-final',
        type: op.type,
        month,
        title: `${op.name} — final report`,
        summary: `${op.name} concluded after ${op.durationMonths} months with ${success ? 'successful' : 'limited'} results. Total spent: $${Math.round(op.spent).toLocaleString('en-US')} of $${Math.round(op.totalBudget).toLocaleString('en-US')} authorized.`,
        confidence: 'high',
        reliabilityPct: 100,
        accurate: true,
        severity: 3,
        outcome: success ? 'Successful' : 'Limited success',
        success,
        findings: [
          `Outcome: ${success ? 'Successful' : 'Limited success'}`,
          `Participants: ${(op.participatingNames || []).join(', ')}`,
          `Oversight authority: ${op.oversightAuthority}`,
          `Duration: ${op.durationMonths} months`,
          `Total spent: $${Math.round(op.spent).toLocaleString('en-US')}`,
          ...findings
        ],
        effects: result.changes,
        operationId: op.id,
        spent: op.spent,
        totalBudget: op.totalBudget
      });
      op.finalReport = report;
    }
    op.updatedMonth = month;
  }
  return chargedTotal;
}

/* ------------------------------------------------------------------ */
/* Intelligence and oversight                                           */
/* ------------------------------------------------------------------ */

export function produceIntelligenceReport(world, countryOrId, month = null, rng = null) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const ns = ensureNationalSecurity(world, country);
  const simulationMonth = month || currentMonthOf(world);
  const intelAgencies = ns.institutions.filter((inst) => inst.status === 'active' && (inst.type === 'intelligence' || (inst.responsibilities || []).some((item) => ['counterintelligence', 'threat-assessment', 'cyber-defense'].includes(item))));
  if (!intelAgencies.length) return null;
  const agency = intelAgencies.slice().sort((a, b) => (b.readiness || 0) - (a.readiness || 0) || String(a.id).localeCompare(String(b.id)))[0];
  const random = rng || seededRandom(`intel|${country.id}|${simulationMonth}`);
  const finance = computeFinancials(world, country);
  const capacity = agency.readiness || 50;
  const reliability = clamp(
    0.2 + (capacity / 100) * 0.55 + (finance.complete ? Math.min(1.15, finance.fundingRatio) * 0.12 : 0) + ((agency.responsibilities || []).includes('counterintelligence') ? 0.06 : 0),
    0.2, 0.92
  );
  const confidence = reliability >= 0.72 ? 'high' : reliability >= 0.5 ? 'moderate' : 'low';
  const accurate = random() < reliability;
  const delayed = random() < (reliability < 0.5 ? 0.35 : 0.15);
  const incomplete = random() < 0.25;

  const relations = Object.entries(country.diplomacy?.relations || {});
  const rival = relations
    .filter(([id, value]) => world.countries?.[id] && Number(value) <= -15)
    .sort((a, b) => Number(a[1]) - Number(b[1]) || String(a[0]).localeCompare(String(b[0])))[0];
  const threatLevel = country.security?.threatLevel || 0;
  const m = ns.metrics;
  const candidates = [];
  if (rival) candidates.push({ type: 'foreign-influence', weight: 4 + Math.min(6, -Number(rival[1]) / 10), targetCountryId: rival[0] });
  if (threatLevel > 10 || m.publicSafety < 48) candidates.push({ type: 'domestic-security', weight: 2 + Math.min(6, threatLevel / 8) });
  if (m.crimeIndex > 52) candidates.push({ type: 'organized-crime', weight: 2 + (m.crimeIndex - 52) / 4 });
  candidates.push({ type: 'cybersecurity', weight: 2.5 });
  candidates.push({ type: 'domestic-security', weight: 1.1 });
  if (!rival) candidates.push({ type: 'foreign-influence', weight: 1.2, targetCountryId: null });
  const topic = chooseWeighted(candidates.map((item) => [item.type, item.weight]), random);
  const targetEntry = candidates.find((item) => item.type === topic);
  let targetCountryId = targetEntry?.targetCountryId || null;
  if (topic === 'foreign-influence' && !targetCountryId) {
    const other = relations.filter(([id]) => world.countries?.[id]).sort((a, b) => Number(a[1]) - Number(b[1]) || String(a[0]).localeCompare(String(b[0])))[0];
    targetCountryId = other?.[0] || null;
  }
  const targetName = targetCountryId ? (world.countries?.[targetCountryId]?.identity?.name || 'an unidentified state') : 'an unidentified actor';
  const stability = Number.isFinite(country.government?.stability) ? country.government.stability : 55;
  let title;
  let summary;
  let type = topic;
  let severity = 2;
  let recommendation = 'Continue lawful monitoring and share relevant findings with competent agencies.';
  const findings = [];

  if (topic === 'foreign-influence') {
    title = `Foreign influence assessment: ${targetName}`;
    if (accurate) {
      summary = `Reliable indicators point to heightened foreign influence activity linked to ${targetName}, including diplomatic pressure and unverified information campaigns. Confidence: ${confidence}.`;
      severity = targetCountryId && rival ? clamp(Math.round(3 + Math.min(2, -Number(rival[1]) / 35)), 2, 5) : 3;
      recommendation = 'Coordinate with the foreign ministry and review the diplomatic posture toward the indicated state.';
      findings.push(`Target state: ${targetName}`, `Diplomatic relation: ${country.diplomacy?.relations?.[targetCountryId] ?? 'no data'}`, `Reliability: ${Math.round(reliability * 100)}%`);
    } else {
      summary = `Fragmentary indicators mention possible external influence, but attribution to ${targetName} is uncorroborated and may be inaccurate. Confidence: ${confidence}.`;
      severity = 2;
      recommendation = 'Treat reporting as unverified; seek independent corroboration before policy action.';
      findings.push('Attribution could not be corroborated', `Reliability: ${Math.round(reliability * 100)}%`);
    }
  } else if (topic === 'cybersecurity') {
    title = 'Cybersecurity threat indicators';
    if (accurate) {
      summary = `Network monitoring detected a rise in cyber threat indicators against public-facing government services. Confidence: ${confidence}.`;
      severity = 3;
      recommendation = 'Task cyber-defence agencies with protective monitoring and lawful incident reporting.';
      findings.push('Indicators observed against public-facing services', 'No sensitive operational detail is included in this strategic report');
    } else {
      summary = `Anomalous network activity was flagged, but initial indicators could not be confirmed as a hostile cyber operation. Confidence: ${confidence}.`;
      severity = 2;
      recommendation = 'Continue monitoring and avoid attributing the anomaly without corroboration.';
      findings.push('Activity remains unconfirmed', 'Possible false positive or incomplete telemetry');
    }
  } else if (topic === 'organized-crime') {
    title = 'Organized-crime intelligence assessment';
    if (accurate) {
      summary = `Reporting indicates organized-crime groups are expanding activity, affecting public safety and local commerce. Confidence: ${confidence}.`;
      severity = clamp(Math.round(2 + (m.crimeIndex - 50) / 12), 2, 5);
      recommendation = 'Share the assessment with investigative agencies and consider a lawful joint investigation.';
      findings.push(`Crime pressure index: ${Math.round(m.crimeIndex)}`, 'Indicators suggest expanding criminal activity');
    } else {
      summary = `Unverified reporting claims a major organized-crime operation, but details could not be corroborated. Confidence: ${confidence}.`;
      severity = 2;
      recommendation = 'Verify through independent investigative channels before committing resources.';
      findings.push('Claims are uncorroborated', 'Low-confidence source reporting');
    }
  } else {
    type = 'domestic-security';
    title = 'Domestic security threat assessment';
    if (accurate) {
      summary = `Security assessment identifies elevated domestic threat indicators linked to ${stability < 45 ? 'political tension and social instability' : 'extremist or destabilising activity'}. Confidence: ${confidence}.`;
      severity = clamp(Math.round(2 + threatLevel / 10 + (stability < 45 ? 1 : 0)), 2, 5);
      recommendation = 'Increase lawful monitoring and coordinate protective measures with counterterrorism and police institutions.';
      findings.push(`Threat level: ${threatLevel}`, `Political stability: ${Number.isFinite(country.government?.stability) ? Math.round(stability) : 'unavailable'}`);
    } else {
      summary = `Low-confidence reporting suggests possible domestic security plotting; no corroborating indicators were found. Confidence: ${confidence}.`;
      severity = 2;
      recommendation = 'Seek corroboration before escalation; avoid disruptive action on uncorroborated reporting.';
      findings.push('No corroborating indicators found', 'Possible false alarm');
    }
  }

  if (delayed) findings.push('Report was delayed relative to collection; conditions may have changed.');
  if (incomplete) findings.push('Reporting is incomplete and omits several collection areas.');

  let diplomaticEffect = null;
  if (accurate && topic === 'foreign-influence' && targetCountryId && world.countries?.[targetCountryId]) {
    country.diplomacy ||= { relations: {}, reputation: 50 };
    country.diplomacy.relations ||= {};
    const current = Number.isFinite(country.diplomacy.relations[targetCountryId]) ? country.diplomacy.relations[targetCountryId] : 0;
    const next = clamp(current - 1, -100, 100);
    country.diplomacy.relations[targetCountryId] = next;
    diplomaticEffect = { targetCountryId, relationDelta: round2(next - current) };
    findings.push(`Diplomatic effect: relations with ${targetName} cooled by 1`);
  }

  const report = addSecurityReport(world, country, {
    kind: 'intelligence-report',
    type,
    month: simulationMonth,
    title,
    summary,
    confidence,
    reliabilityPct: Math.round(reliability * 100),
    accurate,
    delayed,
    incomplete,
    severity,
    indicators: [...findings],
    findings,
    recommendation,
    targetCountryId,
    diplomaticEffect,
    sourceInstitutionId: agency.id,
    sourceInstitutionName: agency.name,
    capacity: Math.round(capacity)
  });
  if (severity >= 4 || (confidence === 'high' && accurate && severity >= 3 && ['foreign-influence', 'domestic-security', 'cybersecurity'].includes(type))) {
    addSecurityAlert(world, country, {
      month: simulationMonth,
      severity,
      title: `National security alert: ${title}`,
      summary,
      confidence,
      type,
      reportId: report.id
    });
  }
  ns.lastIntelligenceMonth = simulationMonth;
  ns.lastUpdatedMonth = simulationMonth;
  return report;
}

export function conductOversightReview(world, countryOrId, month = null) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const ns = ensureNationalSecurity(world, country);
  const simulationMonth = month || currentMonthOf(world);
  const legal = getLegalFramework(country, ns.legalFrameworkCode);
  const authority = legal.oversight === 'parliamentary'
    ? 'Parliamentary security committee'
    : legal.oversight === 'mixed'
      ? 'Joint parliamentary-judicial review board'
      : 'Executive inspectorate';
  const m = ns.metrics;
  const riskScore = clamp(Math.round(m.corruptionRisk * 0.5 + (100 - m.civilLiberties) * 0.15 + (100 - m.publicTrustPolice) * 0.15 + (100 - m.parliamentaryScrutiny) * 0.2), 0, 100);
  const roll = (hash32(`review|${country.id}|${simulationMonth}|${riskScore}`) % 100) / 100;
  const seriousFindings = riskScore > 58 && roll < 0.65;
  const minorFindings = !seriousFindings && riskScore > 38;
  const findings = seriousFindings
    ? ['Oversight review identified weak accountability controls and significant corruption or abuse risks.', 'Recommendations issued for independent follow-up and disciplinary review.']
    : minorFindings
      ? ['Oversight review found procedural gaps requiring administrative correction.', 'Agencies were instructed to strengthen documentation and reporting.']
      : ['Oversight review found institutional practices broadly consistent with legal safeguards.', 'Continued periodic reporting recommended.'];
  const effects = seriousFindings
    ? { scrutiny: 4, corruptionRisk: -3, legitimacy: -1, approval: -1, trustPolice: -1 }
    : minorFindings
      ? { scrutiny: 2, corruptionRisk: -1, legitimacy: 1 }
      : { scrutiny: 2, legitimacy: 2, trustPolice: 1, approval: 1 };
  const result = applyEffects(country, ns, effects, { scale: 1 });
  const entry = {
    id: `review-${country.id}-${ns.oversightReviews.length + 1}-${simulationMonth}`,
    month: simulationMonth,
    authority,
    riskScore,
    seriousFindings,
    minorFindings,
    findings,
    effects: result.changes,
    legalFramework: ns.legalFrameworkLabel
  };
  ns.oversightReviews.push(entry);
  if (ns.oversightReviews.length > 16) ns.oversightReviews.splice(0, ns.oversightReviews.length - 16);
  ns.lastReviewedMonth = simulationMonth;
  addSecurityReport(world, country, {
    kind: 'oversight-review',
    type: 'accountability',
    month: simulationMonth,
    title: `Oversight review — ${authority}`,
    summary: `Review assessed institutional risk at ${riskScore}/100. ${findings[0]}`,
    confidence: 'high',
    reliabilityPct: 100,
    accurate: true,
    severity: seriousFindings ? 4 : minorFindings ? 2 : 1,
    findings: [...findings, `Risk score: ${riskScore}/100`, `Oversight body: ${authority}`],
    effects: result.changes,
    reviewId: entry.id
  });
  return entry;
}

/* ------------------------------------------------------------------ */
/* Monthly processing and AI management                                 */
/* ------------------------------------------------------------------ */

function processIncidentDeadlines(world, country, ns, month) {
  const internal = ensureInternalSecurityState(world);
  const pending = internal.incidents.filter((incident) => incident.countryId === String(country.id) && incident.status === 'pending');
  for (const incident of pending) {
    if (incident.deadlineMonth && month > incident.deadlineMonth) {
      escalateIncident(world, country, incident, month);
    }
  }
}

function processCountryMonth(world, country, month) {
  const ns = ensureNationalSecurity(world, country);
  const internal = ensureInternalSecurityState(world);
  syncMetrics(country, ns);
  processIncidentDeadlines(world, country, ns, month);

  if (ns.finance.lastProcessedMonth !== month) {
    const customInstitutions = ns.institutions.filter((inst) => inst.custom && inst.status === 'active');
    for (const inst of customInstitutions) {
      const cost = monthlyCostOfInstitution(country, inst);
      if (cost > 0) {
        const charge = chargeTreasury(country, cost);
        inst.lastFundedMonth = month;
        inst.lastCharge = charge;
        ns.finance.totalSpent = (ns.finance.totalSpent || 0) + cost;
      }
    }
    ns.finance.lastProcessedMonth = month;
  }

  let finance = computeFinancials(world, country);
  const opCharged = advanceCountryOperations(world, country, month, ns);
  finance = computeFinancials(world, country);
  const fundingRatio = finance.fundingRatio;

  let efficiencySum = 0;
  let efficiencyCount = 0;
  for (const inst of ns.institutions) {
    if (inst.status !== 'active') continue;
    const monthly = monthlyCostOfInstitution(country, inst);
    inst.monthlyOperatingCost = monthly;
    inst.annualOperatingCost = monthly * 12;
    inst.costBreakdown = buildOperatingBreakdown(monthly, inst);
    if (finance.complete) {
      if (fundingRatio < 0.85) {
        const gap = 0.85 - fundingRatio;
        inst.fundingStatus = fundingRatio < 0.5 ? 'critical-shortage' : 'shortage';
        inst.readiness = clamp((inst.readiness ?? 50) - gap * 10, 5, 100);
        inst.efficiency = clamp(Math.round(fundingRatio * 60 + (100 - ns.metrics.corruptionRisk) * 0.25 + ns.metrics.parliamentaryScrutiny * 0.1), 10, 98);
      } else {
        inst.fundingStatus = fundingRatio > 1.08 ? 'surplus' : 'adequate';
        inst.efficiency = clamp(Math.round(Math.min(1.2, fundingRatio) * 62 + (100 - ns.metrics.corruptionRisk) * 0.24 + ns.metrics.parliamentaryScrutiny * 0.12 + (inst.trainingLevel || 3) * 1.5), 10, 98);
        const target = inst.baseReadiness ?? 60;
        if ((inst.readiness ?? 0) < target) inst.readiness = clamp(inst.readiness + Math.min(1.2, (target - inst.readiness) * 0.15), 5, 100);
        if (fundingRatio > 1.1 && inst.readiness < Math.min(95, target + 5)) inst.readiness = clamp(inst.readiness + 0.3, 5, 100);
      }
      inst.lastFundedMonth = month;
    }
    efficiencySum += inst.efficiency ?? finance.efficiency;
    efficiencyCount++;
    inst.readinessHistory ||= [];
    const lastHistory = inst.readinessHistory[inst.readinessHistory.length - 1];
    if (!lastHistory || lastHistory.month !== month) {
      inst.readinessHistory.push({ month, readiness: Math.round(inst.readiness) });
      if (inst.readinessHistory.length > 24) inst.readinessHistory.splice(0, inst.readinessHistory.length - 24);
    }
  }
  finance.efficiency = efficiencyCount ? Math.round(efficiencySum / efficiencyCount) : finance.efficiency;

  if (finance.complete && fundingRatio < 0.85) {
    const gap = 0.85 - fundingRatio;
    ns.metrics.publicTrustPolice = clamp(ns.metrics.publicTrustPolice - gap * 2, 0, 100);
    ns.metrics.publicSafety = clamp(ns.metrics.publicSafety - gap * 1.5, 0, 100);
    ns.metrics.institutionalLegitimacy = clamp(ns.metrics.institutionalLegitimacy - gap * 1, 0, 100);
    if (Number.isFinite(country.government?.approval)) country.government.approval = clamp(country.government.approval - gap * 1, 0, 100);
    ns.finance.totalShortfallMonths = (ns.finance.totalShortfallMonths || 0) + 1;
  }
  ns.finance.customMonthlyCommitment = finance.customMonthly;
  ns.finance.lastEnvelope = finance.envelope;
  ns.finance.lastFundingRatio = fundingRatio;
  ns.finance.lastEfficiency = finance.efficiency;
  recordFinanceMonth(ns, finance, month, finance.customMonthly + opCharged);

  const isPlayer = isPlayerCountry(world, country);
  const pending = internal.incidents.filter((incident) => incident.countryId === String(country.id) && incident.status === 'pending');
  const totalPending = internal.incidents.filter((incident) => incident.status === 'pending').length;
  const rng = seededRandom(`incident-roll|${country.id}|${month}`);
  const pressure = (Number.isFinite(country.government?.stability) && country.government.stability < 40 ? 0.15 : 0) + ((country.security?.threatLevel || 0) > 20 ? 0.1 : 0);
  const chance = (isPlayer ? 0.55 : 0.18) + pressure;
  const quietForce = isPlayer && pending.length === 0 && ns.lastIncidentMonth && monthDiff(month, ns.lastIncidentMonth) >= 3;
  if (pending.length < (isPlayer ? 3 : 2) && totalPending < 70 && (quietForce || (pending.length === 0 && rng() < chance))) {
    generateInternalIncident(world, country, month);
  }

  const hasIntelligence = ns.institutions.some((inst) => inst.status === 'active' && (inst.type === 'intelligence' || (inst.responsibilities || []).some((item) => ['counterintelligence', 'threat-assessment'].includes(item))));
  if (hasIntelligence) {
    const intelRoll = seededRandom(`intel-roll|${country.id}|${month}`);
    if (intelRoll() < (isPlayer ? 0.6 : 0.16)) {
      produceIntelligenceReport(world, country, month, seededRandom(`intel|${country.id}|${month}`));
    }
  }
  ns.lastUpdatedMonth = month;
}

export function advanceWorldInternalSecurityMonth(world, simulationMonth) {
  const internal = ensureInternalSecurityState(world);
  if (internal.lastUpdatedMonth === simulationMonth) return { month: simulationMonth, skipped: true, countries: 0 };
  internal.lastUpdatedMonth = simulationMonth;
  const countries = Object.values(world.countries || {}).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  for (const country of countries) {
    processCountryMonth(world, country, simulationMonth);
  }
  return {
    month: simulationMonth,
    skipped: false,
    countries: countries.length,
    pendingIncidents: internal.incidents.filter((incident) => incident.status === 'pending').length,
    activeOperations: internal.operations.filter((op) => op.status === 'active').length
  };
}

export function advanceWorldInternalSecurityRange(world, previousDate, currentDate) {
  const date = new Date(`${previousDate}T00:00:00.000Z`);
  const stop = new Date(`${currentDate}T00:00:00.000Z`);
  const updates = [];
  while (date < stop) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDate() === 1) updates.push(advanceWorldInternalSecurityMonth(world, date.toISOString().slice(0, 7)));
  }
  return updates;
}

function aiOptionScore(option, legalCode, incident) {
  const approachScores = {
    democratic: { dialogue: 10, deescalation: 8, investigation: 9, emergency: 8, 'public-order': 4, protective: 5, coercive: 1, exceptional: -3 },
    hybrid: { dialogue: 5, deescalation: 5, investigation: 7, emergency: 8, 'public-order': 7, protective: 6, coercive: 4, exceptional: 3 },
    authoritarian: { dialogue: 2, deescalation: 2, investigation: 5, emergency: 6, 'public-order': 8, protective: 6, coercive: 8, exceptional: 9 }
  };
  const table = approachScores[legalCode] || approachScores.hybrid;
  let score = table[option.approach] ?? 3;
  score += (option.chance || 50) / 20;
  if (option.requiresExceptional && incident.severity >= 4) score += legalCode === 'democratic' ? -3 : 3;
  if ((option.chance || 0) < 58 && legalCode !== 'authoritarian') score -= 2;
  return score;
}

export function planNationalSecurityAI(world, country, month) {
  if (!world || !country || isPlayerCountry(world, country)) return [];
  const ns = ensureNationalSecurity(world, country);
  const internal = ensureInternalSecurityState(world);
  const actions = [];
  const legalCode = ns.legalFrameworkCode || 'hybrid';

  const pending = internal.incidents
    .filter((incident) => incident.countryId === String(country.id) && incident.status === 'pending')
    .sort((a, b) => (b.severity || 0) - (a.severity || 0) || String(a.createdMonth).localeCompare(String(b.createdMonth)) || String(a.id).localeCompare(String(b.id)))
    .slice(0, 2);

  for (const incident of pending) {
    if (incident.deadlineMonth && month > incident.deadlineMonth) continue;
    const options = getAvailableOptions(world, country, incident).filter((option) => option.available);
    if (!options.length) continue;
    const scored = options.map((option) => ({ option, score: aiOptionScore(option, legalCode, incident) }))
      .sort((a, b) => b.score - a.score || String(a.option.id).localeCompare(String(b.option.id)));
    let response = null;
    let chosen = null;
    for (const candidate of scored) {
      const eligible = getEligibleResponders(world, country, incident, candidate.option);
      if (!eligible.length) continue;
      const result = respondToIncident(world, country, incident.id, candidate.option.id, eligible[0].institution.id, month);
      if (result.ok) {
        response = result;
        chosen = candidate.option;
        break;
      }
    }
    if (response) {
      actions.push({
        action: `respond to ${incident.type.replace(/-/g, ' ')}`,
        reason: `${chosen.label} chosen under the ${legalCode} legal framework using the most ready eligible institution.`,
        detail: { incidentId: incident.id, optionId: chosen.id, institutionId: response.institution.id, success: response.success, countryId: country.id }
      });
      ns.lastIncidentMonth = month;
    }
  }

  const activeOps = internal.operations.filter((op) => op.countryId === String(country.id) && op.status === 'active');
  const budget = calculateMonthlyBudget(country);
  const finance = computeFinancials(world, country);
  const gdp = country.economy?.gdp;
  if (activeOps.length === 0 && budget && finance.complete && finance.fundingRatio >= 0.85 && Number.isFinite(gdp) && gdp > 0) {
    const metrics = ns.metrics;
    const gov = country.government || {};
    const infrastructure = Number.isFinite(country.development?.infrastructure) ? country.development.infrastructure : 50;
    const hostileNeighbor = Object.values(country.diplomacy?.relations || {}).some((value) => Number(value) <= -25);
    const threatLevel = country.security?.threatLevel || 0;
    const integrity = Number.isFinite(gov.integrity) ? gov.integrity : 50;
    const scores = [
      ['organized-crime-investigation', metrics.crimeIndex > 58 ? (metrics.crimeIndex - 58) * 1.5 : 0],
      ['anti-corruption-campaign', (metrics.corruptionRisk > 58 || integrity < 38) ? (metrics.corruptionRisk - 55) + (50 - integrity) * 0.5 : 0],
      ['border-security-initiative', (metrics.publicSafety < 48 && hostileNeighbor) ? 5 : 0],
      ['counterterrorism-program', (threatLevel > 18 || metrics.publicSafety < 40) ? 4 + threatLevel / 10 : 0],
      ['national-emergency-response', metrics.publicSafety < 43 ? (45 - metrics.publicSafety) * 1.5 : 0],
      ['infrastructure-protection-program', (infrastructure < 38 || (metrics.publicSafety < 45 && metrics.crimeIndex > 52)) ? 5 : 0]
    ].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
    const [bestType, bestScore] = scores[0];
    if (bestScore >= 4) {
      const def = getOperationDefinition(bestType);
      const defaultBudget = gdp * def.budgetGdpShare;
      const revenueShare = budget.monthlyRevenue > 0 ? defaultBudget / (budget.monthlyRevenue * def.defaultDuration) : 1;
      if (revenueShare <= 0.08) {
        const result = startNationalOperation(world, country, bestType, {
          month,
          durationMonths: def.defaultDuration,
          totalBudget: defaultBudget,
          createdBy: 'ai',
          oversightAuthority: def.oversightAuthority
        });
        if (result.ok) {
          actions.push({
            action: `authorize ${def.name.toLowerCase()}`,
            reason: 'Observed security and governance indicators justify a multi-agency operation within available fiscal headroom.',
            detail: { operationId: result.operation.id, totalBudget: result.totalBudget, durationMonths: result.operation.durationMonths, countryId: country.id }
          });
        }
      }
    }
  }

  if (ns.metrics.corruptionRisk > 60 && (!ns.lastReviewedMonth || monthDiff(month, ns.lastReviewedMonth) >= 6)) {
    const reviewRoll = seededRandom(`ai-review|${country.id}|${month}`);
    if (reviewRoll() < 0.4) {
      const review = conductOversightReview(world, country, month);
      if (review) {
        actions.push({
          action: 'commission oversight review',
          reason: 'Elevated corruption-risk indicators triggered a periodic accountability review.',
          detail: { reviewId: review.id, riskScore: review.riskScore, countryId: country.id }
        });
      }
    }
  }

  if (budget && finance.complete && Number.isFinite(gdp) && gdp > 0 && ns.institutions.length < 12) {
    const cooldownOk = !ns.aiLastCreationMonth || monthDiff(month, ns.aiLastCreationMonth) >= 18;
    if (cooldownOk) {
      const threatLevel = country.security?.threatLevel || 0;
      const homeDefense = ns.metrics.publicSafety < 42 || ns.metrics.civilLiberties < 38;
      const deficits = [];
      const hasType = (type) => ns.institutions.some((inst) => inst.status === 'active' && inst.type === type);
      if (!hasType('counterterrorism') && (threatLevel > 18 || ns.metrics.publicSafety < 42)) {
        deficits.push({ categoryId: 'counterterrorism-unit', priority: 6 + threatLevel / 10 });
      }
      if (!hasType('intelligence')) deficits.push({ categoryId: 'intelligence-agency', priority: 7 });
      if (!hasType('border-security') && country.diplomacy && Object.values(country.diplomacy.relations || {}).some((value) => Number(value) <= -25)) {
        deficits.push({ categoryId: 'border-security-unit', priority: 5 });
      }
      if (deficits.length && (homeDefense || threatLevel > 18 || ns.metrics.publicSafety < 42)) {
        deficits.sort((a, b) => b.priority - a.priority || String(a.categoryId).localeCompare(String(b.categoryId)));
        const category = CUSTOM_UNIT_CATEGORIES.find((item) => item.id === deficits[0].categoryId);
        const annualBudget = clamp(gdp * 0.00012, 2_000_000, 80_000_000);
        const estimatedMonthly = annualBudget / 12;
        if (category && finance.availableHeadroom != null && finance.availableHeadroom >= estimatedMonthly * 1.5 && annualBudget <= budget.monthlyRevenue * 12 * 0.02) {
          const parentType = category.type === 'counterterrorism' ? 'national-police' : category.type === 'intelligence' ? null : category.type === 'border-security' ? 'national-police' : 'national-police';
          const parent = parentType ? ns.institutions.find((inst) => inst.status === 'active' && inst.type === parentType) : null;
          const legal = getLegalFramework(country, ns.legalFrameworkCode);
          const limitations = ['no-political-policing', 'proportional-force-only', 'civilian-oversight', 'parliamentary-reporting'];
          if (category.type !== 'intelligence') limitations.push('judicial-warrant-required');
          if (category.type === 'military-sof') limitations.push('exceptional-authorization-only', 'no-domestic-military-ops');
          const responsibilities = category.allowedResponsibilities.slice(0, Math.min(2, category.allowedResponsibilities.length));
          const name = `${country.identity?.name || 'National'} ${category.label} (Specialized)`;
          const result = createCustomUnit(world, country, {
            name,
            designation: `${country.identity?.iso3 || String(country.id).slice(0, 3).toUpperCase()}-${category.type.toUpperCase()}`,
            categoryId: category.id,
            parentId: parent?.id || 'independent',
            mission: `${category.description} Established to close an identified capability gap.`,
            jurisdiction: category.type === 'border-security' ? 'border' : 'national',
            responsibilities,
            limitations,
            personnelSize: Math.round(clamp(annualBudget / 100000, 50, 5000)),
            annualBudget,
            infrastructureLevel: 3,
            trainingLevel: 3,
            recruitmentLevel: 3,
            equipmentLevel: 3,
            oversightAuthority: legal.oversight === 'parliamentary' ? 'Interior ministry and parliamentary security committee' : legal.oversight === 'mixed' ? 'Interior ministry and joint oversight board' : 'Interior ministry and executive inspectorate',
            activationConditions: category.type === 'military-sof' ? 'Declared exceptional legal authorization only; no ordinary domestic policing.' : 'Lawful tasking under statutory authority and oversight.'
          }, month, { ai: true });
          if (result.ok) {
            ns.aiLastCreationMonth = month;
            actions.push({
              action: `establish ${category.label.toLowerCase()}`,
              reason: 'A capability gap and available fiscal headroom justified creating a new institution.',
              detail: { institutionId: result.institution.id, annualBudget, initialCost: result.initialCost, countryId: country.id }
            });
          }
        }
      }
    }
  }

  return actions;
}

export function getThreatAssessmentSummary(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const ns = ensureNationalSecurity(world, country);
  const internal = ensureInternalSecurityState(world);
  const reports = internal.reports.filter((report) => report.countryId === String(country.id) && report.kind === 'intelligence-report');
  const latest = reports.slice(-3).reverse();
  const alerts = internal.alerts.filter((alert) => alert.countryId === String(country.id)).slice(-5).reverse();
  const activeIncidents = internal.incidents.filter((incident) => incident.countryId === String(country.id) && incident.status === 'pending');
  return {
    latest,
    alerts,
    activeIncidents,
    threatLevel: clamp(Math.round((country.security?.threatLevel || 0) + ns.metrics.crimeIndex * 0.15 + activeIncidents.reduce((sum, incident) => sum + incident.severity, 0) * 2), 0, 100)
  };
}
