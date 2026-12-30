import { isValidDate, addMonthsToDate, formatDateForDisplay } from './clock.js?v=13';

export const MINISTRY_TYPES = {
  ECONOMY: 'economy',
  DEFENSE: 'defense',
  HEALTH: 'health',
  EDUCATION: 'education',
  INTERIOR: 'interior',
  FOREIGN_AFFAIRS: 'foreign-affairs',
  ENVIRONMENT: 'environment',
  TRANSPORT: 'transport',
  INFRASTRUCTURE: 'infrastructure'
};

const BUDGET_CATEGORIES = {
  OPERATIONAL: 'operational',
  CAPITAL: 'capital',
  SOCIAL: 'social',
  DEFENSE: 'defense',
  DISASTER: 'disaster',
  'R&D': 'r-and-d'
};

export const FISCAL_HEALTH_STATES = {
  SURPLUS: 'surplus',
  BALANCED: 'balanced',
  SUPPRESSED: 'suppressed',
  CRISIS: 'crisis',
  DEFAULT_RISK: 'default-risk'
};

let budgetIdCounter = 0;

export function createBudget(country, simulationMonth) {
  const fiscal = country.economy.fiscal || {
    taxRevenueSharePct: 0.15,
    governmentSpendingPct: 0.25,
    debtToGDP: 0.6
  };

  const gdp = country.economy.gdp || 1000000000000; // Default 1 trillion
  const taxRevenue = gdp * fiscal.taxRevenueSharePct;
  const spending = gdp * fiscal.governmentSpendingPct;
  const surplusDeficit = taxRevenue - spending;
  const surplusDeficitPercent = (surplusDeficit / gdp) * 100;

  const debt = gdp * fiscal.debtToGDP;

  const health = getFiscalHealth(surplusDeficitPercent, fiscal.debtToGDP);

  const budget = {
    id: `budget-${++budgetIdCounter}`,
    year: simulationMonth.split('-')[0],
    month: Number(simulationMonth.split('-')[1]),
    simulationMonth,
    revenue: {
      total: taxRevenue,
      taxes: taxRevenue * 0.75,
      other: taxRevenue * 0.25,
      efficiency: 0.85 // How well taxes are collected
    },
    expenditures: {
      total: spending,
      byCategory: calculateBudgetCategories(spending, country),
      efficiency: 0.88 // How efficiently spending is used
    },
    surplusDeficit: surplusDeficit,
    surplusDeficitPercent,
    debt,
    debtToGDP: fiscal.debtToGDP,
    fiscalHealth: health
  };

  return budget;
}

function calculateBudgetCategories(totalSpending, country) {
  const categories = {
    operational: totalSpending * 0.65,
    capital: totalSpending * 0.25,
    social: totalSpending * 0.20,
    defense: totalSpending * 0.15,
    disaster: totalSpending * 0.05,
    r_and_d: totalSpending * 0.08
  };

  return categories;
}

function getFiscalHealth(surplusPercent, debtToGDP) {
  if (surplusPercent > 3 && debtToGDP < 0.5) return FISCAL_HEALTH_STATES.SURPLUS;
  if (surplusPercent > 0 && debtToGDP < 0.7) return FISCAL_HEALTH_STATES.BALANCED;
  if (surplusPercent > -2 && debtToGDP < 0.9) return FISCAL_HEALTH_STATES.SUPPRESSED;
  if (surplusPercent > -5 && debtToGDP < 1.2) return FISCAL_HEALTH_STATES.CRISIS;
  return FISCAL_HEALTH_STATES.DEFAULT_RISK;
}

export function createMinistries(country) {
  const ministries = {};

  for (const [key, type] of Object.entries(MINISTRY_TYPES)) {
    const budgetShare = type === MINISTRY_TYPES.DEFENSE ? 0.15 :
                        type === MINISTRY_TYPES.HEALTH ? 0.12 :
                        type === MINISTRY_TYPES.EDUCATION ? 0.10 :
                        type === MINISTRY_TYPES.INTERIOR ? 0.08 :
                        type === MINISTRY_TYPES.FOREIGN_AFFAIRS ? 0.07 :
                        type === MINISTRY_TYPES.ENVIRONMENT ? 0.06 :
                        type === MINISTRY_TYPES.TRANSPORT ? 0.10 :
                        type === MINISTRY_TYPES.INFRASTRUCTURE ? 0.15 :
                        type === MINISTRY_TYPES.ECONOMY ? 0.07 : 0.05;

    ministries[key] = {
      id: key,
      name: formatMinistryName(key),
      budget: country.economy.gdp * 0.015 * budgetShare,
      efficiency: 0.75 + Math.random() * 0.2,
      projects: [],
      staff: Math.max(50, Math.floor(500 * budgetShare))
    };
  }

  return ministries;
}

function formatMinistryName(key) {
  const names = {
    [MINISTRY_TYPES.ECONOMY]: 'Ministry of Economy',
    [MINISTRY_TYPES.DEFENSE]: 'Ministry of Defense',
    [MINISTRY_TYPES.HEALTH]: 'Ministry of Health',
    [MINISTRY_TYPES.EDUCATION]: 'Ministry of Education',
    [MINISTRY_TYPES.INTERIOR]: 'Ministry of the Interior',
    [MINISTRY_TYPES.FOREIGN_AFFAIRS]: 'Ministry of Foreign Affairs',
    [MINISTRY_TYPES.ENVIRONMENT]: 'Ministry of Environment',
    [MINISTRY_TYPES.TRANSPORT]: 'Ministry of Transport',
    [MINISTRY_TYPES.INFRASTRUCTURE]: 'Ministry of Infrastructure'
  };
  return names[key] || key;
}

export function updateMinistryProject(ministry, project) {
  ministry.projects.push(project);
  return project;
}

export function calculateTaxBurden(country) {
  const gdp = country.economy.gdp || 1;
  const taxRate = country.economy.fiscal?.taxRevenueSharePct || 0.15;
  const taxPerCapita = (gdp * taxRate) / (country.population?.total || 1);
  const taxBurdenPercent = taxRate * 100;

  return {
    rate: taxRate,
    perCapita: taxPerCapita,
    asPercentOfGDP: taxBurdenPercent,
    relativeBurden: taxBurdenPercent / 100 // Compare to typical ~15-30%
  };
}

export function budgetToNews(budget, country) {
  const health = budget.fiscalHealth;
  const surplus = budget.surplusDeficitPercent > 0;
  const healthLabels = {
    [FISCAL_HEALTH_STATES.SURPLUS]: { label: 'Strong', color: 'strong' },
    [FISCAL_HEALTH_STATES.BALANCED]: { label: 'Healthy', color: 'balanced' },
    [FISCAL_HEALTH_STATES.SUPPRESSED]: { label: 'Concerning', color: 'concern' },
    [FISCAL_HEALTH_STATES.CRISIS]: { label: 'Critical', color: 'crisis' },
    [FISCAL_HEALTH_STATES.DEFAULT_RISK]: { label: 'Default Risk', color: 'risk' }
  };

  const status = healthLabels[budget.fiscalHealth] || { label: 'Unknown', color: 'unknown' };

  return {
    headline: surplus
      ? `Budget Surplus Achieved: Government Finances Strengthen`
      : `Fiscal Pressure: Budget Deficit of ${Math.abs(budget.surplusDeficitPercent).toFixed(1)}%`,
    body: `Fiscal health rated as ${status.label}. Debt-to-GDP ratio: ${(budget.debtToGDP * 100).toFixed(1)}%.`,
    category: 'economy',
    priority: budget.fiscalHealth === FISCAL_HEALTH_STATES.CRISIS || budget.fiscalHealth === FISCAL_HEALTH_STATES.DEFAULT_RISK ? 3 : 2,
    type: 'budget-update',
    country: country.name,
    fiscalHealth: budget.fiscalHealth,
    surplusDeficitPercent: budget.surplusDeficitPercent,
    debtToGDP: budget.debtToGDP
  };
}

export function adjustRevenue(spending, adjustment = 0) {
  return {
    ...spending,
    efficiency: Math.max(0, Math.min(1, spending.efficiency + adjustment))
  };
}

export function applyTaxReform(country, reformType, strength = 0.1) {
  const initialRate = country.economy.fiscal?.taxRevenueSharePct || 0.15;
  let newRate;

  switch (reformType) {
    case 'simplify':
      // Simplification may not change rate much but improves efficiency
      country.economy.fiscal.taxesCollectedEfficiency = (country.economy.fiscal.taxesCollectedEfficiency || 0.85) + strength * 0.1;
      break;
    case 'increase':
      newRate = initialRate + strength;
      country.economy.fiscal.taxRevenueSharePct = Math.min(0.5, newRate);
      break;
    case 'decrease':
      newRate = initialRate - strength;
      country.economy.fiscal.taxRevenueSharePct = Math.max(0.08, newRate);
      break;
    case 'broaden':
      // Broader base increases both revenue and efficiency
      country.economy.fiscal.taxesCollectedEfficiency = (country.economy.fiscal.taxesCollectedEfficiency || 0.85) + strength * 0.08;
      break;
  }

  return createBudget(country, country.simulationMonth || '2025-01');
}

export function calculateBudgetImpactFromCrisis(crisis, cost, country) {
  const gdp = country.economy.gdp || 1;
  const fiscal = country.economy.fiscal || { debtToGDP: 0.6 };

  const impact = {
    immediate: {
      cost: cost,
      costPercentGDP: (cost / gdp) * 100,
      debtIncrease: cost * 0.3, // 30% financed through debt
      spendingCutRequired: cost * 0.7 // 70% needs spending cuts
    },
    fiscal: {
      beforeDebt: fiscal.debtToGDP,
      afterDebt: (fiscal.debtToGDP + (cost * 0.3 / gdp)),
      newDebtToGDP: (fiscal.debtToGDP + (cost * 0.3 / gdp))
    }
  };

  return impact;
}