export const MINISTRIES = Object.freeze([
  ['defense', 'Defense'], ['education', 'Education'], ['healthcare', 'Healthcare'],
  ['infrastructure', 'Infrastructure'], ['transportation', 'Transportation'],
  ['energy', 'Energy'], ['agriculture', 'Agriculture'], ['science', 'Science & technology'], ['welfare', 'Social welfare']
]);

export const RESPONSE_COEFFICIENTS = Object.freeze({
  inflationPerAnnualFiscalImpulse: 0.1,
  growthFromPublicInvestment: 0.002,
  growthFromSpendingChange: 0.05,
  growthFromTaxChange: 0.08,
  productivityPerEducationSpend: 40,
  productivityPerInfrastructureSpend: 40,
  productivityPerHealthSpend: 35,
  productivityPerEnergySpend: 35,
  productivityPerAgricultureSpend: 35,
  productivityPerScienceSpend: 40,
  growthFromWorkforceChange: 0.2
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function calculateMonthlyBudget(country) {
  const { economy } = country;
  const fiscal = economy.fiscal;
  if (![economy.gdp, fiscal.taxRevenueSharePct, fiscal.expenditureSharePct].every((value) => Number.isFinite(value) && value >= 0)) return null;
  const monthlyRevenue = economy.gdp * fiscal.taxRevenueSharePct / 100 * fiscal.taxMultiplier / 12;
  const monthlySpending = economy.gdp * fiscal.expenditureSharePct / 100 * fiscal.spendingMultiplier / 12;
  const ministries = Object.fromEntries(MINISTRIES.map(([key]) => [key, monthlySpending * fiscal.ministryShares[key]]));
  return { monthlyRevenue, monthlySpending, monthlyBalance: monthlyRevenue - monthlySpending, ministries };
}

export function updateFiscalPolicy(country, key, value) {
  if (!Number.isFinite(value)) throw new TypeError('Policy value must be finite');
  const fiscal = country.economy.fiscal;
  if (key === 'taxMultiplier') fiscal.taxMultiplier = clamp(value, 0.5, 1.5);
  else if (key === 'spendingMultiplier') fiscal.spendingMultiplier = clamp(value, 0.5, 1.5);
  else throw new TypeError(`Unknown fiscal policy: ${key}`);
  return calculateMonthlyBudget(country);
}

export function updateMinistryShare(country, ministry, requestedShare) {
  if (!MINISTRIES.some(([key]) => key === ministry)) throw new TypeError(`Unknown ministry: ${ministry}`);
  if (!Number.isFinite(requestedShare)) throw new TypeError('Ministry share must be finite');
  const shares = country.economy.fiscal.ministryShares;
  const next = clamp(requestedShare, 0, 1);
  const others = MINISTRIES.map(([key]) => key).filter((key) => key !== ministry);
  const priorOthers = others.reduce((sum, key) => sum + shares[key], 0);
  shares[ministry] = next;
  for (const key of others) shares[key] = priorOthers > 0 ? shares[key] * (1 - next) / priorOthers : (1 - next) / others.length;
  return calculateMonthlyBudget(country);
}

export function chargeTreasury(country, amount) {
  if (!Number.isFinite(amount) || amount < 0) throw new TypeError('Treasury charge must be a non-negative finite amount');
  const fiscal = country.economy.fiscal;
  fiscal.cumulativeBalance -= amount;
  if (!Number.isFinite(fiscal.treasuryStock)) {
    if (fiscal.debtStock != null) fiscal.debtStock += amount;
    return { charged: amount, debtAdded: fiscal.debtStock != null ? amount : 0 };
  }
  const paidFromTreasury = Math.min(Math.max(0, fiscal.treasuryStock), amount);
  fiscal.treasuryStock -= paidFromTreasury;
  const shortfall = amount - paidFromTreasury;
  if (shortfall > 0) {
    if (fiscal.debtStock != null) fiscal.debtStock += shortfall;
    else fiscal.treasuryStock -= shortfall;
  }
  return { charged: amount, debtAdded: shortfall };
}

function settleMonthlyCashFlow(fiscal, monthlyBalance, gdp) {
  if (!Number.isFinite(fiscal.treasuryStock) && Number.isFinite(gdp) && gdp > 0) fiscal.treasuryStock = gdp * 0.02;
  if (!Number.isFinite(fiscal.treasuryStock)) return;
  if (monthlyBalance >= 0) {
    let surplus = monthlyBalance;
    if (fiscal.debtStock != null) {
      const debtPayment = Math.min(fiscal.debtStock, surplus);
      fiscal.debtStock -= debtPayment;
      surplus -= debtPayment;
    }
    fiscal.treasuryStock += surplus;
    return;
  }
  const deficit = -monthlyBalance;
  const cashUsed = Math.min(Math.max(0, fiscal.treasuryStock), deficit);
  fiscal.treasuryStock -= cashUsed;
  const borrowing = deficit - cashUsed;
  if (borrowing > 0 && fiscal.debtStock != null) fiscal.debtStock += borrowing;
  else if (borrowing > 0) fiscal.treasuryStock -= borrowing;
}

export function advanceEconomicMonth(country, simulationDate = null) {
  const budget = calculateMonthlyBudget(country);
  if (!budget) return { advanced: false, reason: 'Missing GDP or fiscal baseline' };
  const { economy } = country;
  const fiscal = economy.fiscal;
  Object.assign(fiscal, budget);
  fiscal.cumulativeBalance += budget.monthlyBalance;

  // Debt stock is only initialized when debt and GDP observations refer to the same year.
  if (fiscal.debtStock == null && fiscal.publicDebtSharePct != null && economy.gdpYear === fiscal.publicDebtYear) {
    fiscal.debtStock = economy.gdp * fiscal.publicDebtSharePct / 100;
    fiscal.debtStockYear = economy.gdpYear;
  }
  settleMonthlyCashFlow(fiscal, budget.monthlyBalance, economy.gdp);

  const taxPolicyDelta = fiscal.taxRevenueSharePct * (fiscal.taxMultiplier - 1);
  const spendingPolicyDelta = fiscal.expenditureSharePct * (fiscal.spendingMultiplier - 1);
  const fiscalImpulse = spendingPolicyDelta - taxPolicyDelta;
  if (economy.inflation != null) economy.inflation = clamp(economy.inflation + fiscalImpulse * 0.1 / 12, -20, 200);

  const investmentIndex = country.development.policyOutcomes;
  investmentIndex.humanCapital = clamp(investmentIndex.humanCapital + budget.ministries.education / economy.gdp * RESPONSE_COEFFICIENTS.productivityPerEducationSpend, 0, 100);
  investmentIndex.infrastructure = clamp(investmentIndex.infrastructure + budget.ministries.infrastructure / economy.gdp * RESPONSE_COEFFICIENTS.productivityPerInfrastructureSpend, 0, 100);
  investmentIndex.healthCapacity = clamp(investmentIndex.healthCapacity + budget.ministries.healthcare / economy.gdp * RESPONSE_COEFFICIENTS.productivityPerHealthSpend, 0, 100);
  investmentIndex.energyCapacity = clamp(investmentIndex.energyCapacity + budget.ministries.energy / economy.gdp * RESPONSE_COEFFICIENTS.productivityPerEnergySpend, 0, 100);
  investmentIndex.agricultureCapacity = clamp(investmentIndex.agricultureCapacity + budget.ministries.agriculture / economy.gdp * RESPONSE_COEFFICIENTS.productivityPerAgricultureSpend, 0, 100);
  investmentIndex.technologyCapacity = clamp(investmentIndex.technologyCapacity + budget.ministries.science / economy.gdp * RESPONSE_COEFFICIENTS.productivityPerScienceSpend, 0, 100);
  const productivityGain = (investmentIndex.humanCapital + investmentIndex.infrastructure + investmentIndex.energyCapacity + investmentIndex.technologyCapacity) * RESPONSE_COEFFICIENTS.growthFromPublicInvestment;
  const taxDrag = taxPolicyDelta * RESPONSE_COEFFICIENTS.growthFromTaxChange;
  const spendingLift = spendingPolicyDelta * RESPONSE_COEFFICIENTS.growthFromSpendingChange;
  if (economy.growthBaseline != null) {
    economy.growth = economy.growthBaseline + productivityGain + spendingLift - taxDrag + (country.trade?.growthImpulsePct || 0) + (country.population?.workforceGrowthImpulsePct || 0) * RESPONSE_COEFFICIENTS.growthFromWorkforceChange + (economy.eventGrowthImpulsePct || 0);
  }
  if (Number.isFinite(economy.inflation) && Number.isFinite(economy.eventInflationImpulsePct)) economy.inflation = clamp(economy.inflation + economy.eventInflationImpulsePct / 12, -20, 200);
  if (economy.gdp != null && economy.growth != null) {
    const annualNominalGrowth = clamp(economy.growth + (economy.inflation || 0), -80, 200);
    economy.gdp *= Math.pow(Math.max(0.01, 1 + annualNominalGrowth / 100), 1 / 12);
  }
  if (economy.gdp != null && country.population.total != null) {
    economy.gdpPerCapita = economy.gdp / country.population.total;
    economy.gdpPerCapitaYear = simulationDate?.slice(0, 4) || economy.gdpPerCapitaYear;
  }
  if (simulationDate) economy.lastSimulatedMonth = simulationDate.slice(0, 7);
  if (economy.unemployment != null && economy.growth != null && economy.growthBaseline != null) {
    economy.unemployment = clamp(economy.unemployment - (economy.growth - economy.growthBaseline) * 0.08 / 12, 0, 100);
  }
  return { advanced: true, budget, productivityGain };
}

export function advanceWorldEconomy(worldState, previousDate, currentDate) {
  let date = new Date(`${previousDate}T00:00:00.000Z`);
  const stop = new Date(`${currentDate}T00:00:00.000Z`);
  const monthlyUpdates = [];
  while (date < stop) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDate() === 1) {
      for (const country of Object.values(worldState.countries)) {
        monthlyUpdates.push({ countryId: country.id, ...advanceEconomicMonth(country, date.toISOString().slice(0, 10)) });
      }
    }
  }
  return monthlyUpdates;
}

export function formatMoney(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'No data';
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0, notation: 'compact' }).format(value);
}
