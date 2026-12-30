/**
 * Government Decision Center
 * Structured decisions with situation, options, costs, consequences across
 * financial, political, economic, public, and international dimensions.
 */

import { respondToIncident } from './national-security.js?v=1';

export const DECISION_CATEGORIES = Object.freeze({
  ECONOMIC: 'economic',
  POLITICAL: 'political',
  SOCIAL: 'social',
  DIPLOMATIC: 'diplomatic',
  SECURITY: 'security',
  INFRASTRUCTURE: 'infrastructure',
  CRISIS_RESPONSE: 'crisis_response',
  REFORM: 'reform',
  EMERGENCY: 'emergency'
});

export const DECISION_URGENCY = Object.freeze({
  ROUTINE: 'routine',
  PRESSING: 'pressing',
  URGENT: 'urgent',
  CRITICAL: 'critical'
});

export const CONSEQUENCE_DIMENSIONS = Object.freeze([
  'financial',
  'political',
  'economic',
  'public',
  'international'
]);

function generateDecisionId() {
  return `dec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

function deterministicRandom(seed, min = 0, max = 1) {
  const x = Math.sin(seed) * 10000;
  return min + (x - Math.floor(x)) * (max - min);
}

export function createDecisionTemplate(category, urgency, country) {
  const templates = {
    [DECISION_CATEGORIES.ECONOMIC]: [
      {
        title: 'Central Bank Interest Rate Review',
        situation: 'Inflation is running above target. The central bank governor requests guidance on monetary policy direction.',
        options: [
          { id: 'raise_rates', label: 'Raise interest rates by 50bp', description: 'Combat inflation aggressively', costs: { financial: -0.02, economic: -0.05, political: -0.03, public: -0.08, international: 0.02 }, consequences: { inflation: -0.5, growth: -0.3, unemployment: 0.2, approval: -3, investor_confidence: 5 } },
          { id: 'hold_rates', label: 'Hold rates steady', description: 'Wait for more data', costs: { financial: 0, economic: 0, political: 0, public: 0, international: 0 }, consequences: { inflation: 0.1, growth: 0, unemployment: 0, approval: 0, investor_confidence: -1 } },
          { id: 'cut_rates', label: 'Cut interest rates by 25bp', description: 'Stimulate growth', costs: { financial: 0.01, economic: 0.03, political: 0.02, public: 0.05, international: -0.02 }, consequences: { inflation: 0.3, growth: 0.2, unemployment: -0.1, approval: 2, investor_confidence: -3 } }
        ]
      },
      {
        title: 'Corporate Tax Reform Proposal',
        situation: 'Business groups lobby for lower corporate taxes while fiscal hawks warn of revenue loss.',
        options: [
          { id: 'cut_corporate_tax', label: 'Cut corporate tax by 5pp', description: 'Boost investment and competitiveness', costs: { financial: -0.04, economic: 0.05, political: -0.02, public: -0.05, international: 0.03 }, consequences: { investment: 0.08, gdp_growth: 0.15, revenue: -0.04, approval: -2, business_confidence: 8 } },
          { id: 'targeted_incentives', label: 'Targeted R&D and green investment credits', description: 'Surgical approach to stimulate key sectors', costs: { financial: -0.015, economic: 0.03, political: 0.01, public: 0.01, international: 0.02 }, consequences: { innovation: 0.05, green_investment: 0.08, revenue: -0.015, approval: 1, business_confidence: 4 } },
          { id: 'maintain_rates', label: 'Maintain current rates', description: 'Preserve fiscal stability', costs: { financial: 0, economic: 0, political: 0, public: 0, international: 0 }, consequences: { stability: 0.02, approval: 0 } }
        ]
      },
      {
        title: 'Sovereign Wealth Fund Establishment',
        situation: 'Resource revenues are volatile. Establishing a fund could stabilize long-term finances.',
        options: [
          { id: 'create_fund', label: 'Create sovereign wealth fund (10% of resource revenue)', description: 'Long-term intergenerational savings', costs: { financial: -0.01, economic: 0.02, political: 0.03, public: 0.05, international: 0.02 }, consequences: { long_term_savings: 0.1, fiscal_stability: 0.05, approval: 3, investor_confidence: 5 } },
          { id: 'spend_now', label: 'Spend resource revenue on current priorities', description: 'Immediate public investment and services', costs: { financial: 0.02, economic: 0.03, political: 0.02, public: 0.08, international: 0 }, consequences: { infrastructure: 0.05, services: 0.04, approval: 5, long_term_risk: 0.03 } },
          { id: 'partial_fund', label: 'Create fund with 5% allocation', description: 'Balanced approach', costs: { financial: -0.005, economic: 0.01, political: 0.01, public: 0.02, international: 0.01 }, consequences: { long_term_savings: 0.05, fiscal_stability: 0.02, approval: 1, investor_confidence: 2 } }
        ]
      }
    ],
    [DECISION_CATEGORIES.POLITICAL]: [
      {
        title: 'Anti-Corruption Commission Mandate',
        situation: 'Public pressure mounts for an independent anti-corruption body with prosecutorial powers.',
        options: [
          { id: 'strong_commission', label: 'Establish independent commission with full powers', description: 'Maximum accountability', costs: { financial: -0.005, economic: 0.01, political: 0.08, public: 0.12, international: 0.05 }, consequences: { corruption: -0.15, institutional_quality: 0.1, approval: 8, elite_opposition: 0.2 } },
          { id: 'weak_commission', label: 'Create advisory body only', description: 'Symbolic gesture with limited teeth', costs: { financial: -0.001, economic: 0, political: 0.02, public: -0.03, international: 0.01 }, consequences: { corruption: -0.02, institutional_quality: 0.01, approval: -2, elite_opposition: -0.05 } },
          { id: 'delay', label: 'Commission further study', description: 'Kick the can down the road', costs: { financial: 0, economic: 0, political: -0.03, public: -0.08, international: -0.01 }, consequences: { corruption: 0.02, approval: -5, trust: -0.03 } }
        ]
      },
      {
        title: 'Electoral System Reform',
        situation: 'Opposition parties demand proportional representation; current system favors established parties.',
        options: [
          { id: 'proportional', label: 'Adopt proportional representation', description: 'More representative parliament', costs: { financial: -0.002, economic: 0, political: 0.1, public: 0.05, international: 0.03 }, consequences: { democratic_quality: 0.15, coalition_governance: 0.2, approval: 4, governability: -0.1 } },
          { id: 'mixed_system', label: 'Mixed-member proportional compromise', description: 'Balance representation and stability', costs: { financial: -0.001, economic: 0, political: 0.05, public: 0.03, international: 0.02 }, consequences: { democratic_quality: 0.08, coalition_governance: 0.1, approval: 2, governability: -0.03 } },
          { id: 'status_quo', label: 'Maintain first-past-the-post', description: 'Preserve stable single-party government', costs: { financial: 0, economic: 0, political: -0.05, public: -0.05, international: -0.02 }, consequences: { stability: 0.05, democratic_quality: -0.05, approval: -3 } }
        ]
      }
    ],
    [DECISION_CATEGORIES.SOCIAL]: [
      {
        title: 'Universal Healthcare Expansion',
        situation: 'Healthcare wait times are rising. Expansion would require significant funding.',
        options: [
          { id: 'full_expansion', label: 'Full universal coverage including dental/mental', description: 'Comprehensive care for all', costs: { financial: -0.08, economic: 0.02, political: 0.05, public: 0.15, international: 0.03 }, consequences: { health_outcomes: 0.12, life_expectancy: 0.05, productivity: 0.03, approval: 10, fiscal_pressure: 0.08 } },
          { id: 'targeted_expansion', label: 'Expand mental health and primary care only', description: 'High-impact targeted investment', costs: { financial: -0.03, economic: 0.01, political: 0.03, public: 0.08, international: 0.02 }, consequences: { mental_health: 0.1, primary_care_access: 0.08, approval: 5, fiscal_pressure: 0.03 } },
          { id: 'efficiency_focus', label: 'Focus on efficiency and wait-time reduction', description: 'Reform without new spending', costs: { financial: 0.005, economic: 0.01, political: 0.01, public: 0.02, international: 0 }, consequences: { wait_times: -0.1, efficiency: 0.05, approval: 1 } }
        ]
      },
      {
        title: 'Housing Affordability Crisis',
        situation: 'Housing costs exceed 50% of income for young workers in major cities.',
        options: [
          { id: 'mass_construction', label: 'National housing construction program (100k units/year)', description: 'Direct supply-side intervention', costs: { financial: -0.05, economic: 0.04, political: 0.04, public: 0.12, international: 0 }, consequences: { housing_supply: 0.15, affordability: 0.1, construction_jobs: 0.08, approval: 8, debt: 0.05 } },
          { id: 'rent_controls', label: 'Implement rent stabilization and vacancy taxes', description: 'Demand-side regulation', costs: { financial: 0.002, economic: -0.02, political: 0.03, public: 0.08, international: -0.01 }, consequences: { affordability: 0.05, investment: -0.08, rental_supply: -0.05, approval: 4 } },
          { id: 'subsidies', label: 'Targeted housing vouchers for low-income families', description: 'Means-tested demand support', costs: { financial: -0.02, economic: 0.01, political: 0.02, public: 0.05, international: 0 }, consequences: { affordability: 0.06, fiscal_cost: 0.02, approval: 3 } }
        ]
      }
    ],
    [DECISION_CATEGORIES.DIPLOMATIC]: [
      {
        title: 'Trade Agreement Negotiation',
        situation: 'A major trading partner proposes a comprehensive free trade agreement.',
        options: [
          { id: 'comprehensive_fta', label: 'Negotiate comprehensive FTA', description: 'Maximum market access', costs: { financial: 0.01, economic: 0.06, political: -0.02, public: -0.03, international: 0.1 }, consequences: { exports: 0.08, gdp: 0.04, consumer_prices: -0.02, domestic_industry: -0.03, approval: -1, relations: 0.15 } },
          { id: 'sectoral_deal', label: 'Limited sectoral agreement (services + digital)', description: 'Protect sensitive sectors', costs: { financial: 0.005, economic: 0.03, political: 0.01, public: 0.01, international: 0.05 }, consequences: { services_exports: 0.05, digital_economy: 0.04, approval: 1, relations: 0.08 } },
          { id: 'reject', label: 'Decline and pursue bilateral talks', description: 'Maintain policy autonomy', costs: { financial: 0, economic: 0, political: 0.02, public: 0.02, international: -0.05 }, consequences: { autonomy: 0.05, relations: -0.1, approval: 1 } }
        ]
      },
      {
        title: 'Climate Finance Commitment',
        situation: 'International summit demands increased climate finance contributions from developed nations.',
        options: [
          { id: 'leadership', label: 'Pledge 0.7% GNI to climate fund', description: 'Global leadership on climate', costs: { financial: -0.015, economic: 0.01, political: 0.03, public: 0.04, international: 0.15 }, consequences: { climate_leadership: 0.2, soft_power: 0.1, green_tech_exports: 0.03, approval: 2, fiscal_cost: 0.015 } },
          { id: 'proportional', label: 'Match peer country average (0.3% GNI)', description: 'Respectable middle ground', costs: { financial: -0.006, economic: 0.005, political: 0.01, public: 0.02, international: 0.06 }, consequences: { climate_credibility: 0.08, soft_power: 0.04, approval: 1, fiscal_cost: 0.006 } },
          { id: 'minimal', label: 'Maintain current voluntary contributions', description: 'Prioritize domestic needs', costs: { financial: 0, economic: 0, political: -0.02, public: 0.01, international: -0.08 }, consequences: { domestic_focus: 0.02, international_reputation: -0.1, approval: -1 } }
        ]
      }
    ],
    [DECISION_CATEGORIES.SECURITY]: [
      {
        title: 'Military Modernization Program',
        situation: 'Aging equipment and emerging threats require a decision on defense modernization.',
        options: [
          { id: 'full_modernization', label: 'Full spectrum modernization (air, cyber, naval)', description: 'Comprehensive capability upgrade', costs: { financial: -0.06, economic: 0.02, political: 0.02, public: -0.02, international: 0.08 }, consequences: { readiness: 0.2, deterrence: 0.15, defense_industry: 0.1, approval: -2, debt: 0.06 } },
          { id: 'focused_upgrade', label: 'Prioritize cyber and air defense', description: 'Cost-effective threat-focused approach', costs: { financial: -0.025, economic: 0.015, political: 0.01, public: 0.01, international: 0.04 }, consequences: { cyber_readiness: 0.15, air_defense: 0.12, approval: 1, debt: 0.025 } },
          { id: 'maintenance_only', label: 'Extend current fleet life, defer new procurement', description: 'Fiscal restraint', costs: { financial: 0.01, economic: -0.01, political: -0.02, public: 0.02, international: -0.03 }, consequences: { readiness: -0.05, capability_gap: 0.1, approval: 2, savings: 0.01 } }
        ]
      },
      {
        title: 'Cybersecurity Strategy',
        situation: 'State-sponsored cyber attacks on critical infrastructure are increasing.',
        options: [
          { id: 'national_agency', label: 'Create national cyber defense agency', description: 'Centralized coordination and response', costs: { financial: -0.008, economic: 0.01, political: 0.03, public: 0.04, international: 0.02 }, consequences: { cyber_resilience: 0.15, incident_response: 0.1, tech_sector: 0.03, approval: 3 } },
          { id: 'public_private', label: 'Mandate critical infrastructure standards + incentives', description: 'Leverage private sector capability', costs: { financial: -0.003, economic: 0.005, political: 0.02, public: 0.02, international: 0.01 }, consequences: { infrastructure_security: 0.08, private_investment: 0.05, approval: 2 } },
          { id: 'intl_cooperation', label: 'Strengthen international attribution and norms', description: 'Diplomatic approach to deterrence', costs: { financial: -0.001, economic: 0, political: 0.01, public: 0.01, international: 0.05 }, consequences: { norms_development: 0.1, attribution_capability: 0.05, approval: 1 } }
        ]
      }
    ],
    [DECISION_CATEGORIES.INFRASTRUCTURE]: [
      {
        title: 'High-Speed Rail Network',
        situation: 'Major cities are congested. A high-speed rail network could transform economic geography.',
        options: [
          { id: 'full_network', label: 'National HSR network (3 corridors)', description: 'Transformative national project', costs: { financial: -0.12, economic: 0.08, political: 0.05, public: 0.1, international: 0.02 }, consequences: { regional_integration: 0.15, productivity: 0.05, carbon_reduction: 0.08, construction_jobs: 0.1, debt: 0.12, approval: 6 } },
          { id: 'single_corridor', label: 'Build highest-demand corridor first', description: 'Phased approach', costs: { financial: -0.04, economic: 0.03, political: 0.02, public: 0.04, international: 0.01 }, consequences: { corridor_development: 0.1, productivity: 0.02, approval: 3, debt: 0.04 } },
          { id: 'upgrade_existing', label: 'Upgrade conventional rail instead', description: 'Lower cost, incremental improvement', costs: { financial: -0.015, economic: 0.01, political: 0.01, public: 0.02, international: 0 }, consequences: { rail_reliability: 0.08, freight_capacity: 0.05, approval: 1, debt: 0.015 } }
        ]
      }
    ],
    [DECISION_CATEGORIES.REFORM]: [
      {
        title: 'Pension System Sustainability',
        situation: 'Aging population threatens pension solvency within 15 years.',
        options: [
          { id: 'raise_age', label: 'Gradually raise retirement age to 70', description: 'Align with life expectancy', costs: { financial: 0.03, economic: 0.02, political: -0.08, public: -0.12, international: 0 }, consequences: { pension_solvency: 0.25, labor_supply: 0.05, approval: -8, elderly_poverty_risk: 0.03 } },
          { id: 'increase_contributions', label: 'Raise contribution rates by 3pp (split employer/employee)', description: 'Revenue-side fix', costs: { financial: 0.02, economic: -0.01, political: -0.03, public: -0.05, international: 0 }, consequences: { pension_solvency: 0.15, labor_cost: 0.03, approval: -4 } },
          { id: 'means_test', label: 'Introduce means-testing for wealthy retirees', description: 'Targeted sustainability', costs: { financial: 0.015, economic: 0, political: -0.02, public: -0.03, international: 0 }, consequences: { pension_solvency: 0.1, inequality_reduction: 0.03, approval: -2 } },
          { id: 'sovereign_fund', label: 'Create pension reserve fund from asset sales', description: 'One-time balance sheet repair', costs: { financial: 0.02, economic: -0.005, political: 0.01, public: 0.02, international: 0 }, consequences: { pension_solvency: 0.12, asset_base: -0.02, approval: 1 } }
        ]
      },
      {
        title: 'Education System Overhaul',
        situation: 'PISA scores declining. Employers report skills mismatches.',
        options: [
          { id: 'vocational_focus', label: 'Massive vocational/technical expansion', description: 'Align education with labor market', costs: { financial: -0.02, economic: 0.04, political: 0.02, public: 0.04, international: 0 }, consequences: { skills_match: 0.15, youth_employment: 0.08, vocational_enrollment: 0.2, approval: 4 } },
          { id: 'early_childhood', label: 'Universal pre-K and early literacy', description: 'Foundation for lifetime learning', costs: { financial: -0.015, economic: 0.02, political: 0.03, public: 0.06, international: 0 }, consequences: { long_term_human_capital: 0.12, inequality_reduction: 0.05, approval: 3 } },
          { id: 'teacher_quality', label: 'Raise teacher pay, standards, and autonomy', description: 'Invest in the profession', costs: { financial: -0.01, economic: 0.015, political: 0.02, public: 0.03, international: 0 }, consequences: { teacher_quality: 0.1, student_outcomes: 0.05, approval: 2 } }
        ]
      }
    ],
    [DECISION_CATEGORIES.CRISIS_RESPONSE]: [
      {
        title: 'Pandemic Response Strategy',
        situation: 'A novel pathogen is spreading globally. WHO declares a PHEIC.',
        options: [
          { id: 'elimination', label: 'Aggressive elimination strategy (lockdowns, borders)', description: 'Zero-COVID approach', costs: { financial: -0.08, economic: -0.12, political: 0.02, public: 0.05, international: -0.02 }, consequences: { lives_saved: 0.9, economic_damage: 0.12, mental_health: -0.08, approval: 3, border_control: 0.2 } },
          { id: 'mitigation', label: 'Targeted protection of vulnerable + vaccines', description: 'Balanced harm reduction', costs: { financial: -0.04, economic: -0.05, political: 0.01, public: 0.02, international: 0.01 }, consequences: { lives_saved: 0.6, economic_damage: 0.05, approval: 1 } },
          { id: 'minimal', label: 'Voluntary measures only', description: 'Preserve liberty and economy', costs: { financial: -0.01, economic: -0.02, political: -0.02, public: -0.05, international: 0 }, consequences: { lives_saved: 0.2, economic_damage: 0.02, approval: -3, excess_mortality: 0.15 } }
        ]
      },
      {
        title: 'Financial Crisis Intervention',
        situation: 'Major bank fails. Contagion risk to entire financial system.',
        options: [
          { id: 'bailout', label: 'Full government backstop and recapitalization', description: 'Prevent systemic collapse', costs: { financial: -0.05, economic: 0.03, political: -0.05, public: -0.1, international: 0.02 }, consequences: { financial_stability: 0.3, moral_hazard: 0.1, approval: -6, debt: 0.05 } },
          { id: 'resolution', label: 'Orderly resolution (bail-in creditors, protect depositors)', description: 'Market discipline with safety net', costs: { financial: -0.01, economic: 0.01, political: 0.02, public: 0.01, international: 0.03 }, consequences: { financial_stability: 0.15, market_discipline: 0.1, approval: 2 } },
          { id: 'limited', label: 'Liquidity support only, let shareholders fail', description: 'Minimal intervention', costs: { financial: -0.005, economic: -0.02, political: 0.01, public: 0.02, international: 0 }, consequences: { stability_risk: 0.1, market_discipline: 0.15, approval: 1 } }
        ]
      }
    ],
    [DECISION_CATEGORIES.EMERGENCY]: [
      {
        title: 'Natural Disaster Response',
        situation: 'Major earthquake/typhoon/flood devastates a region. Immediate response required.',
        options: [
          { id: 'full_mobilization', label: 'Full national mobilization (military, reserves, budget)', description: 'Maximum effort', costs: { financial: -0.03, economic: -0.02, political: 0.05, public: 0.1, international: 0.03 }, consequences: { lives_saved: 0.8, recovery_speed: 0.2, approval: 8, debt: 0.03 } },
          { id: 'targeted_relief', label: 'Targeted emergency relief + reconstruction fund', description: 'Efficient structured response', costs: { financial: -0.015, economic: -0.01, political: 0.03, public: 0.06, international: 0.02 }, consequences: { lives_saved: 0.6, recovery_speed: 0.12, approval: 5, debt: 0.015 } },
          { id: 'local_led', label: 'Empower local governments + NGO coordination', description: 'Subsidiarity principle', costs: { financial: -0.005, economic: -0.005, political: 0.01, public: 0.02, international: 0.01 }, consequences: { local_capacity: 0.1, recovery_speed: 0.05, approval: 2 } }
        ]
      }
    ]
  };

  const categoryTemplates = templates[category] || templates[DECISION_CATEGORIES.ECONOMIC];
  const template = categoryTemplates[hashString(category + country.id + urgency) % categoryTemplates.length];

  const baseCostMultiplier = urgency === DECISION_URGENCY.CRITICAL ? 1.5 : urgency === DECISION_URGENCY.URGENT ? 1.2 : urgency === DECISION_URGENCY.PRESSING ? 1.0 : 0.8;

  return {
    id: generateDecisionId(),
    category,
    urgency,
    title: template.title,
    situation: template.situation,
    options: template.options.map((opt, i) => ({
      ...opt,
      id: opt.id || `option_${i}`,
      costs: Object.fromEntries(Object.entries(opt.costs).map(([k, v]) => [k, v * baseCostMultiplier])),
      consequences: opt.consequences,
      recommended: i === 0
    })),
    createdDate: country.worldState?.clock?.date || new Date().toISOString().slice(0, 10),
    deadlineDate: calculateDeadline(urgency, country.worldState?.clock?.date),
    status: 'pending',
    countryId: country.id
  };
}

function calculateDeadline(urgency, currentDate) {
  if (!currentDate) return null;
  const date = new Date(`${currentDate}T00:00:00Z`);
  const daysToAdd = urgency === DECISION_URGENCY.CRITICAL ? 1 : urgency === DECISION_URGENCY.URGENT ? 3 : urgency === DECISION_URGENCY.PRESSING ? 7 : 30;
  date.setUTCDate(date.getUTCDate() + daysToAdd);
  return date.toISOString().slice(0, 10);
}

export function generateDecision(country, category = null, urgency = null) {
  const categories = Object.values(DECISION_CATEGORIES);
  const urgencies = Object.values(DECISION_URGENCY);

  const selectedCategory = category || categories[hashString(country.id + 'cat' + Date.now()) % categories.length];
  const selectedUrgency = urgency || urgencies[hashString(country.id + 'urg' + Date.now()) % urgencies.length];

  return createDecisionTemplate(selectedCategory, selectedUrgency, country);
}

export function generateDecisionsForCountry(country, count = 3) {
  const decisions = [];
  const usedCategories = new Set();

  for (let i = 0; i < count; i++) {
    let decision;
    let attempts = 0;
    do {
      decision = generateDecision(country);
      attempts++;
    } while (usedCategories.has(decision.category) && attempts < 10);

    usedCategories.add(decision.category);
    decisions.push(decision);
  }

  return decisions;
}

export function applyDecisionConsequences(country, decision, optionId, worldState) {
  const option = decision.options.find(o => o.id === optionId);
  if (!option) return { success: false, reason: 'Invalid option' };

  if (decision.incidentId && worldState?.countries) {
    const countryObj = worldState.countries?.[decision.countryId] || country;
    const month = worldState.clock?.date?.slice(0, 7) || decision.createdDate?.slice(0, 7) || null;
    const result = respondToIncident(worldState, countryObj, decision.incidentId, optionId, null, month);
    if (!result.ok) return { success: false, reason: result.reason };
    decision.status = 'resolved';
    decision.resolvedDate = worldState.clock?.date || decision.resolvedDate;
    decision.chosenOption = optionId;
    decision.outcome = {
      incidentId: decision.incidentId,
      success: result.success,
      responderId: result.institution.id,
      responderName: result.institution.name,
      effects: result.effects
    };
    addToTimeline(worldState, {
      type: 'decision',
      date: decision.resolvedDate,
      countryId: countryObj.id,
      title: decision.title,
      description: `Chose: ${result.option.label} — ${result.institution.name} (${result.success ? 'resolved' : 'response failed'})`,
      consequences: result.effects
    });
    return { success: true, consequences: result.effects, option: result.option, incidentResult: result };
  }

  const consequences = option.consequences || {};
  const results = {};

  for (const [dimension, impact] of Object.entries(consequences)) {
    results[dimension] = applyConsequenceToCountry(country, dimension, impact, worldState);
  }

  decision.status = 'resolved';
  decision.resolvedDate = worldState.clock.date;
  decision.chosenOption = optionId;
  decision.outcome = results;

  addToTimeline(worldState, {
    type: 'decision',
    date: worldState.clock.date,
    countryId: country.id,
    title: decision.title,
    description: `Chose: ${option.label}`,
    consequences: results
  });

  return { success: true, consequences: results, option };
}

function applyConsequenceToCountry(country, dimension, impact, worldState) {
  const absImpact = Math.abs(impact);
  const direction = impact >= 0 ? 1 : -1;

  switch (dimension) {
    case 'inflation':
      country.economy.inflation = Math.max(-5, Math.min(50, (country.economy.inflation || 2) + impact));
      break;
    case 'growth':
    case 'gdp_growth':
      country.economy.growth = Math.max(-10, Math.min(15, (country.economy.growth || 2) + impact));
      break;
    case 'unemployment':
      country.economy.unemployment = Math.max(0.5, Math.min(30, (country.economy.unemployment || 5) + impact));
      break;
    case 'approval':
      country.government.approval = Math.max(0, Math.min(100, (country.government.approval || 50) + impact));
      break;
    case 'investment':
      country.economy.investmentRate = Math.max(0, Math.min(50, (country.economy.investmentRate || 20) + impact));
      break;
    case 'revenue':
      country.economy.fiscal.taxRevenueSharePct = Math.max(5, Math.min(50, (country.economy.fiscal.taxRevenueSharePct || 15) + impact * 100));
      break;
    case 'corruption':
      country.government.integrity = Math.max(0, Math.min(100, (country.government.integrity || 50) - impact * 10));
      break;
    case 'democratic_quality':
      country.government.reformOutcomes.democraticOpening = Math.max(0, Math.min(100, (country.government.reformOutcomes.democraticOpening || 0) + impact * 10));
      break;
    case 'health_outcomes':
    case 'life_expectancy':
      country.population.lifeExpectancy = Math.max(40, Math.min(90, (country.population.lifeExpectancy || 75) + impact));
      break;
    case 'housing_supply':
    case 'affordability':
      country.development.policyOutcomes.infrastructure = Math.max(0, Math.min(100, (country.development.policyOutcomes.infrastructure || 50) + impact * 10));
      break;
    case 'readiness':
    case 'deterrence':
      country.security.readiness = Math.max(0, Math.min(100, (country.security.readiness || 50) + impact * 10));
      break;
    case 'relations':
      for (const [otherId, rel] of Object.entries(country.diplomacy.relations)) {
        country.diplomacy.relations[otherId] = Math.max(-100, Math.min(100, rel + impact * 10));
      }
      break;
    case 'exports':
      country.trade.merchandiseExports = (country.trade.merchandiseExports || 0) * (1 + impact);
      break;
    case 'soft_power':
      country.diplomacy.softPower = Math.max(0, Math.min(100, (country.diplomacy.softPower || 50) + impact * 10));
      break;
    case 'fiscal_pressure':
    case 'debt':
    case 'fiscal_cost':
    case 'savings':
      country.economy.fiscal.cumulativeBalance -= impact * (country.economy.gdp || 1e12) * 0.01;
      break;
    default:
      break;
  }

  return { dimension, impact, applied: true };
}

export function getPendingDecisions(worldState, countryId) {
  return (worldState.decisions || []).filter(d => d.countryId === countryId && d.status === 'pending');
}

export function getDecisionHistory(worldState, countryId, limit = 20) {
  return (worldState.decisions || [])
    .filter(d => d.countryId === countryId && d.status === 'resolved')
    .sort((a, b) => (b.resolvedDate || '').localeCompare(a.resolvedDate || ''))
    .slice(0, limit);
}

export function advanceDecisions(worldState, previousDate, currentDate) {
  if (!worldState.decisions) worldState.decisions = [];

  const playerId = worldState.mission?.playerCountryId;
  if (!playerId) return;

  const country = worldState.countries[playerId];
  if (!country) return;

  const pendingDecisions = worldState.decisions.filter(d => d.countryId === playerId && d.status === 'pending');

  for (const decision of pendingDecisions) {
    if (decision.deadlineDate && currentDate >= decision.deadlineDate) {
      decision.status = 'expired';
      decision.outcome = { expired: true, message: 'Decision expired without action' };
      addToTimeline(worldState, {
        type: 'decision_expired',
        date: currentDate,
        countryId: playerId,
        title: decision.title,
        description: 'Decision expired - automatic status quo maintained'
      });
    }
  }

  const activePendingCount = worldState.decisions.filter(d => d.countryId === playerId && d.status === 'pending').length;
  const maxPending = 5;

  if (activePendingCount < maxPending && Math.random() < 0.15) {
    const newDecisions = generateDecisionsForCountry(country, 1);
    worldState.decisions.push(...newDecisions);
  }
}

function addToTimeline(worldState, event) {
  if (!worldState.timeline) worldState.timeline = [];
  worldState.timeline.push({
    id: `tl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ...event
  });
  worldState.timeline.sort((a, b) => a.date.localeCompare(b.date));
}

export const DECISION_CENTER_UI = {
  renderDecisionCard(decision, country) {
    const urgencyColors = {
      routine: '#5a7a6a',
      pressing: '#8a8a4a',
      urgent: '#a86a4a',
      critical: '#a84a4a'
    };

    const urgencyLabels = {
      routine: 'ROUTINE',
      pressing: 'PRESSING',
      urgent: 'URGENT',
      critical: 'CRITICAL'
    };

    const deadline = decision.deadlineDate
      ? new Date(`${decision.deadlineDate}T00:00:00Z`).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
      : 'No deadline';

    const daysLeft = decision.deadlineDate
      ? Math.ceil((new Date(`${decision.deadlineDate}T00:00:00Z`) - new Date(`${country.worldState?.clock?.date || new Date().toISOString().slice(0,10)}T00:00:00Z`)) / (1000 * 60 * 60 * 24))
      : null;

    return `
      <article class="decision-card" data-decision-id="${decision.id}">
        <header class="decision-header">
          <h4>${decision.title}</h4>
          <span class="decision-urgency" style="background: ${urgencyColors[decision.urgency]}">${urgencyLabels[decision.urgency]}</span>
        </header>
        <p class="decision-situation">${decision.situation}</p>
        <div class="decision-meta">
          <span>Category: ${decision.category.replace('_', ' ').toUpperCase()}</span>
          <span>Deadline: ${deadline}${daysLeft !== null ? ` (${daysLeft > 0 ? daysLeft : 0} days)` : ''}</span>
        </div>
        <div class="decision-options">
          ${decision.options.map(opt => `
            <button class="decision-option-btn" data-decision-id="${decision.id}" data-option-id="${opt.id}" ${decision.status !== 'pending' ? 'disabled' : ''}>
              <strong>${opt.label}</strong>
              <span class="option-costs">
                ${Object.entries(opt.costs).map(([dim, val]) => `<span class="cost-${dim}">${val >= 0 ? '+' : ''}${(val * 100).toFixed(1)}%</span>`).join(' ')}
              </span>
            </button>
          `).join('')}
        </div>
      </article>
    `;
  }
};