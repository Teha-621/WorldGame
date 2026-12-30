/**
 * Scheduled world simulation cycles layered on the existing simulation clock.
 * Daily: compact global indicators and market series. Weekly: trade,
 * migration and administrative reports. Quarterly: economic, ministerial and
 * investment reviews. Annual: national statistics and development reviews.
 * All values are derived from existing country state; nothing is randomized.
 */

import { clamp, round } from './statecraft-utils.js?v=2';

function formatUsdShort(value) {
  const n = Math.abs(Number(value) || 0);
  if (n >= 1e12) return `$${round(n / 1e12, 2)}T`;
  if (n >= 1e9) return `$${round(n / 1e9, 2)}B`;
  if (n >= 1e6) return `$${round(n / 1e6, 1)}M`;
  if (n >= 1e3) return `$${round(n / 1e3, 1)}K`;
  return `$${round(n, 0)}`;
}
import { generateNewsItem } from './world-news.js?v=4';

const MAX_SERIES = 90;

export function createSimulationState() {
  return {
    version: 1,
    lastDailyDate: null,
    lastWeeklyMonday: null,
    lastQuarterlyMonth: null,
    lastAnnualYear: null,
    dailySeries: [],
    weeklyReports: [],
    quarterlyReports: [],
    annualReviews: [],
    indicators: {
      gdpUsd: null, growthPct: null, inflationPct: null, unemploymentPct: null,
      debtUsd: null, tradeValueUsd: null, activeConflicts: 0, activeContracts: 0,
      population: null, month: null
    },
    updatedMonth: null
  };
}

export function ensureSimulationState(world) {
  if (!world) return null;
  world.simulation ||= createSimulationState();
  const state = world.simulation;
  const defaults = createSimulationState();
  for (const key of ['dailySeries', 'weeklyReports', 'quarterlyReports', 'annualReviews']) {
    if (!Array.isArray(state[key])) state[key] = [];
  }
  state.indicators ||= { ...defaults.indicators };
  if (state.version == null) state.version = 1;
  return state;
}

function pushCapped(list, item, cap) {
  list.push(item);
  if (list.length > cap) list.splice(0, list.length - cap);
}

function countryGdp(country) {
  const value = Number(country?.economy?.gdp);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function countryPopulation(country) {
  const value = Number(country?.population?.total);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function weightedAverage(rows, valueKey, weightKey = 'weight') {
  let sum = 0;
  let weight = 0;
  for (const row of rows) {
    const value = Number(row[valueKey]);
    const w = Number(row[weightKey]);
    if (!Number.isFinite(value) || !(w > 0)) continue;
    sum += value * w;
    weight += w;
  }
  return weight > 0 ? sum / weight : null;
}

function economicSnapshot(world, month = null) {
  const countries = Object.values(world.countries || {});
  const rows = [];
  let gdpUsd = 0, debtUsd = 0, population = 0, tradeValueUsd = 0;
  for (const country of countries) {
    const gdp = countryGdp(country);
    if (!(gdp > 0)) continue;
    const eco = country.economy || {};
    const weight = Math.max(1, gdp);
    rows.push({
      countryId: String(country.id),
      name: country.identity?.name || String(country.id),
      weight,
      growth: Number.isFinite(eco.growth) ? eco.growth : Number.isFinite(eco.growthBaseline) ? eco.growthBaseline : null,
      inflation: Number.isFinite(eco.inflation) ? eco.inflation : Number.isFinite(eco.inflationBaseline) ? eco.inflationBaseline : null,
      unemployment: Number.isFinite(eco.unemployment) ? eco.unemployment : null,
      debt: Number.isFinite(eco.debt) ? eco.debt : Number.isFinite(eco.fiscal?.publicDebtSharePct) ? gdp * eco.fiscal.publicDebtSharePct / 100 : 0,
      approval: Number.isFinite(country.government?.approval) ? country.government.approval : null,
      population: countryPopulation(country)
    });
    gdpUsd += gdp;
    debtUsd += Number.isFinite(eco.debt) ? eco.debt : Number.isFinite(eco.fiscal?.publicDebtSharePct) ? gdp * eco.fiscal.publicDebtSharePct / 100 : 0;
    population += countryPopulation(country);
    tradeValueUsd += Math.max(0, Number(country.trade?.merchandiseExports) || 0) + Math.max(0, Number(country.trade?.merchandiseImports) || 0);
  }
  const trade = world.expansion?.trade || {};
  const activeContracts = (trade.contracts || []).filter((c) => c.status === 'active').length;
  const pendingOffers = (trade.offers || []).filter((o) => o.status === 'pending').length;
  const activeConflicts = (world.conflicts || []).filter((c) => c.status === 'active').length;
  const growthPct = weightedAverage(rows, 'growth');
  const inflationPct = weightedAverage(rows, 'inflation');
  const unemploymentPct = weightedAverage(rows, 'unemployment');
  const approvalPct = weightedAverage(rows, 'approval');
  return {
    month,
    countryCount: rows.length,
    gdpUsd: Math.round(gdpUsd),
    debtUsd: Math.round(debtUsd),
    population: Math.round(population),
    tradeValueUsd: Math.round(tradeValueUsd),
    growthPct: growthPct == null ? null : round(growthPct, 2),
    inflationPct: inflationPct == null ? null : round(inflationPct, 2),
    unemploymentPct: unemploymentPct == null ? null : round(unemploymentPct, 2),
    approvalPct: approvalPct == null ? null : round(approvalPct, 1),
    activeConflicts,
    activeContracts,
    pendingOffers,
    rows
  };
}

export function advanceWorldSimulationDaily(world, date, opts = {}) {
  const state = ensureSimulationState(world);
  if (!state || !date) return null;
  const month = String(date).slice(0, 7);
  if (state.lastDailyDate === date && !opts.force) return null;
  const snap = economicSnapshot(world, month);
  state.indicators = {
    gdpUsd: snap.gdpUsd, growthPct: snap.growthPct, inflationPct: snap.inflationPct,
    unemploymentPct: snap.unemploymentPct, debtUsd: snap.debtUsd, tradeValueUsd: snap.tradeValueUsd,
    activeConflicts: snap.activeConflicts, activeContracts: snap.activeContracts,
    pendingOffers: snap.pendingOffers, population: snap.population, approvalPct: snap.approvalPct,
    month, date
  };
  const marketPrices = {};
  for (const [id, market] of Object.entries(world.expansion?.markets || {})) {
    if (Number.isFinite(market?.price)) marketPrices[id] = round(market.price, 4);
  }
  pushCapped(state.dailySeries, {
    date, month,
    gdpUsd: snap.gdpUsd, growthPct: snap.growthPct, inflationPct: snap.inflationPct,
    unemploymentPct: snap.unemploymentPct, tradeValueUsd: snap.tradeValueUsd,
    activeConflicts: snap.activeConflicts, activeContracts: snap.activeContracts,
    marketPrices
  }, MAX_SERIES);
  state.lastDailyDate = date;
  return { snap, state };
}

export function advanceWorldSimulationWeekly(world, date, opts = {}) {
  const state = ensureSimulationState(world);
  if (!state || !date) return null;
  if (state.lastWeeklyMonday === date && !opts.force) return null;
  const month = String(date).slice(0, 7);
  const snap = economicSnapshot(world, month);
  const trade = world.expansion?.trade || {};
  const countries = Object.values(world.countries || {});
  let netMigration = 0;
  const migrationStates = [];
  for (const country of countries) {
    const flow = Number(country.population?.monthlyNetMigration);
    if (!Number.isFinite(flow)) continue;
    netMigration += flow;
    migrationStates.push({
      countryId: String(country.id), name: country.identity?.name || String(country.id),
      monthlyNetMigration: Math.round(flow), population: countryPopulation(country)
    });
  }
  migrationStates.sort((a, b) => a.monthlyNetMigration - b.monthlyNetMigration);
  const migration = {
    countriesReporting: migrationStates.length,
    globalMonthlyNetMigration: Math.round(netMigration),
    largestOutflows: migrationStates.slice(0, 3),
    largestInflows: [...migrationStates].slice(-3).reverse()
  };
  const playerId = opts.playerCountryId != null ? String(opts.playerCountryId) : (world.mission?.playerCountryId != null ? String(world.mission.playerCountryId) : null);
  const adminTargets = playerId ? [world.countries?.[playerId]].filter(Boolean) : countries.filter((c) => countryGdp(c) > 0).sort((a, b) => countryGdp(b) - countryGdp(a)).slice(0, 4);
  const admin = adminTargets.map((country) => {
    const eco = country.economy || {};
    const budget = country.economy?.fiscal || {};
    return {
      countryId: String(country.id), name: country.identity?.name || String(country.id),
      gdpUsd: Math.round(countryGdp(country)),
      growthPct: Number.isFinite(eco.growth) ? round(eco.growth, 2) : null,
      inflationPct: Number.isFinite(eco.inflation) ? round(eco.inflation, 2) : null,
      unemploymentPct: Number.isFinite(eco.unemployment) ? round(eco.unemployment, 2) : null,
      budgetBalance: Number.isFinite(budget.monthlyBalance) ? Math.round(budget.monthlyBalance) : null,
      approval: Number.isFinite(country.government?.approval) ? round(country.government.approval, 1) : null,
      stability: Number.isFinite(country.government?.stability) ? round(country.government.stability, 1) : null
    };
  });
  const recentDeliveries = (trade.contracts || []).filter((c) => c.lastDeliveryMonth && c.lastDeliveryMonth >= month).length;
  const report = {
    id: `weekly-${date}`,
    weekStart: date,
    month,
    trade: {
      activeContracts: snap.activeContracts,
      pendingOffers: snap.pendingOffers,
      deliveriesThisMonth: recentDeliveries,
      totalValueUsd: snap.tradeValueUsd,
      netTradeBalanceUsd: Math.round(snap.tradeValueUsd * 0)
    },
    migration,
    admin,
    indicators: {
      growthPct: snap.growthPct, inflationPct: snap.inflationPct, unemploymentPct: snap.unemploymentPct,
      activeConflicts: snap.activeConflicts
    }
  };
  pushCapped(state.weeklyReports, report, 24);
  state.lastWeeklyMonday = date;
  state.updatedMonth = month;
  return report;
}

function ministerPerformanceList(country) {
  const ministries = country.statecraft?.ministries || [];
  return ministries.slice(0, 8).map((m) => {
    const p = m.performance || {};
    const score = ((Number(p.delivery) || 0) + (Number(p.efficiency) || 0) + (Number(p.publicApproval) || 0)) / 3;
    return {
      ministryId: m.ministryId || m.id,
      title: m.title || m.name || m.ministryId || m.id,
      score: round(score, 1),
      delivery: round(Number(p.delivery) || 0, 1),
      efficiency: round(Number(p.efficiency) || 0, 1)
    };
  }).sort((a, b) => b.score - a.score);
}

export function advanceWorldSimulationQuarterly(world, month, opts = {}) {
  const state = ensureSimulationState(world);
  if (!state || !month) return null;
  if (state.lastQuarterlyMonth === month && !opts.force) return null;
  const snap = economicSnapshot(world, month);
  const expansion = world.expansion || {};
  const investmentProjects = expansion.investment?.projects || [];
  const reviews = [];
  for (const country of Object.values(world.countries || {})) {
    const gdp = countryGdp(country);
    if (!(gdp > 0)) continue;
    const eco = country.economy || {};
    const fiscal = eco.fiscal || {};
    const debtRatio = Number.isFinite(eco.debt) && gdp > 0 ? round(eco.debt / gdp * 100, 1) : Number.isFinite(fiscal.publicDebtSharePct) ? round(fiscal.publicDebtSharePct, 1) : null;
    const ministers = ministerPerformanceList(country);
    const hosted = investmentProjects.filter((p) => String(p.targetCountryId || p.hostCountryId) === String(country.id) && p.status !== 'completed' && p.status !== 'cancelled');
    const countryReview = {
      month,
      gdpUsd: Math.round(gdp),
      growthPct: Number.isFinite(eco.growth) ? round(eco.growth, 2) : null,
      inflationPct: Number.isFinite(eco.inflation) ? round(eco.inflation, 2) : null,
      unemploymentPct: Number.isFinite(eco.unemployment) ? round(eco.unemployment, 2) : null,
      debtRatioPct: debtRatio,
      budgetBalance: Number.isFinite(fiscal.monthlyBalance) ? Math.round(fiscal.monthlyBalance) : null,
      approval: Number.isFinite(country.government?.approval) ? round(country.government.approval, 1) : null,
      stability: Number.isFinite(country.government?.stability) ? round(country.government.stability, 1) : null,
      infrastructure: Number.isFinite(country.development?.infrastructure) ? round(country.development.infrastructure, 1) : null,
      education: Number.isFinite(country.development?.education) ? round(country.development.education, 1) : null,
      healthcare: Number.isFinite(country.development?.healthcare) ? round(country.development.healthcare, 1) : null,
      readiness: Number.isFinite(country.security?.readiness) ? round(country.security.readiness, 1) : null,
      population: Math.round(countryPopulation(country)),
      ministerPerformance: ministers,
      investmentReview: {
        activeHostedProjects: hosted.length,
        committedInflowUsd: Math.round(hosted.reduce((sum, p) => sum + (Number(p.amountUsd) || 0), 0)),
        fdiStockUsdBn: Number.isFinite(country.statecraft?.finance?.fdiStockUsdBn) ? round(country.statecraft.finance.fdiStockUsdBn, 1) : null
      }
    };
    country.quarterlyReview = countryReview;
    if (Number.isFinite(country.government?.approval)) {
      const avgMinister = ministers.length ? ministers.reduce((s, m) => s + m.score, 0) / ministers.length : null;
      if (avgMinister != null) country.government.ministerialPerformance = round(avgMinister, 1);
    }
    reviews.push({
      countryId: String(country.id), name: country.identity?.name || String(country.id),
      gdpUsd: countryReview.gdpUsd, growthPct: countryReview.growthPct, inflationPct: countryReview.inflationPct,
      unemploymentPct: countryReview.unemploymentPct, debtRatioPct: countryReview.debtRatioPct,
      fiscalBalance: countryReview.budgetBalance, approval: countryReview.approval,
      score: round(clamp(50 + (countryReview.growthPct || 0) * 4 - Math.max(0, (countryReview.inflationPct || 0) - 4) * 2 - Math.max(0, (countryReview.unemploymentPct || 0) - 8) * 2 + ((countryReview.approval || 50) - 50) * 0.2, 0, 100), 1)
    });
  }
  reviews.sort((a, b) => b.score - a.score);
  const report = {
    id: `quarterly-${month}`,
    month,
    quarter: `Q${Math.floor((Number(month.slice(5, 7)) - 1) / 3) + 1} ${month.slice(0, 4)}`,
    global: {
      gdpUsd: snap.gdpUsd, growthPct: snap.growthPct, inflationPct: snap.inflationPct,
      unemploymentPct: snap.unemploymentPct, debtUsd: snap.debtUsd, population: snap.population,
      activeContracts: snap.activeContracts, activeConflicts: snap.activeConflicts
    },
    strongest: reviews.slice(0, 5),
    weakest: reviews.slice(-5).reverse(),
    ministerialHighlights: reviews.slice(0, 3).map((r) => {
      const c = world.countries?.[r.countryId];
      return { countryId: r.countryId, name: r.name, ministers: ministerPerformanceList(c).slice(0, 3) };
    })
  };
  pushCapped(state.quarterlyReports, report, 8);
  state.lastQuarterlyMonth = month;
  state.updatedMonth = month;
  const playerId = opts.playerCountryId != null ? String(opts.playerCountryId) : null;
  const newsTargets = [];
  if (playerId && reviews.find((r) => r.countryId === playerId)) newsTargets.push(reviews.find((r) => r.countryId === playerId));
  const worstInflation = [...reviews].filter((r) => Number.isFinite(r.inflationPct)).sort((a, b) => b.inflationPct - a.inflationPct)[0];
  const worstGrowth = [...reviews].filter((r) => Number.isFinite(r.growthPct)).sort((a, b) => a.growthPct - b.growthPct)[0];
  if (worstInflation && worstInflation.inflationPct > 12) newsTargets.push(worstInflation);
  if (worstGrowth && worstGrowth.growthPct < -1) newsTargets.push(worstGrowth);
  const seen = new Set();
  for (const target of newsTargets) {
    if (!target || seen.has(target.countryId)) continue;
    seen.add(target.countryId);
    const headline = target.inflationPct > 12
      ? `${month} quarterly review: inflation pressure in ${target.name} at ${target.inflationPct}%`
      : target.growthPct < -1
        ? `${month} quarterly review: ${target.name} economy contracts ${Math.abs(target.growthPct)}%`
        : `${month} quarterly economic report: ${target.name} growth ${target.growthPct ?? '—'}%, inflation ${target.inflationPct ?? '—'}%`;
    generateNewsItem(world, 'economy', {
      id: `quarterly-${month}-${target.countryId}`,
      headline,
      summary: `Quarterly simulation review recorded GDP ${formatUsdShort(target.gdpUsd)}, unemployment ${target.unemploymentPct ?? '—'}%, debt ${target.debtRatioPct ?? '—'}% of GDP, public approval ${target.approval ?? '—'}%.`,
      body: `The ${month} quarterly review is based on live simulation outcomes. Ministerial performance and investment reviews were updated for all countries; reference data was not overwritten.`,
      countryId: target.countryId,
      severity: target.inflationPct > 20 ? 3 : 2
    }, month);
  }
  return report;
}

function annualStatisticsFor(country, month) {
  const eco = country.economy || {};
  const pop = country.population || {};
  const gdp = countryGdp(country);
  const fiscal = eco.fiscal || {};
  const debtRatio = Number.isFinite(eco.debt) && gdp > 0 ? round(eco.debt / gdp * 100, 1) : Number.isFinite(fiscal.publicDebtSharePct) ? round(fiscal.publicDebtSharePct, 1) : null;
  return {
    month,
    population: Number.isFinite(pop.total) ? Math.round(pop.total) : null,
    populationGrowthPct: Number.isFinite(pop.growth) ? round(pop.growth, 2) : null,
    births: Number.isFinite(pop.monthlyBirths) ? Math.round(pop.monthlyBirths * 12) : null,
    deaths: Number.isFinite(pop.monthlyDeaths) ? Math.round(pop.monthlyDeaths * 12) : null,
    netMigration: Number.isFinite(pop.monthlyNetMigration) ? Math.round(pop.monthlyNetMigration * 12) : null,
    gdpUsd: Math.round(gdp),
    gdpPerCapitaUsd: Number.isFinite(eco.gdpPerCapita) ? Math.round(eco.gdpPerCapita) : null,
    growthPct: Number.isFinite(eco.growth) ? round(eco.growth, 2) : null,
    inflationPct: Number.isFinite(eco.inflation) ? round(eco.inflation, 2) : null,
    unemploymentPct: Number.isFinite(eco.unemployment) ? round(eco.unemployment, 2) : null,
    debtUsd: Number.isFinite(eco.debt) ? Math.round(eco.debt) : null,
    debtRatioPct: debtRatio,
    treasuryUsd: Number.isFinite(fiscal.treasuryStock) ? Math.round(fiscal.treasuryStock) : null,
    infrastructure: Number.isFinite(country.development?.infrastructure) ? round(country.development.infrastructure, 1) : null,
    education: Number.isFinite(country.development?.education) ? round(country.development.education, 1) : null,
    healthcare: Number.isFinite(country.development?.healthcare) ? round(country.development.healthcare, 1) : null,
    approval: Number.isFinite(country.government?.approval) ? round(country.government.approval, 1) : null,
    stability: Number.isFinite(country.government?.stability) ? round(country.government.stability, 1) : null,
    militaryReadiness: Number.isFinite(country.security?.readiness) ? round(country.security.readiness, 1) : null
  };
}

export function advanceWorldSimulationAnnual(world, month, opts = {}) {
  const state = ensureSimulationState(world);
  if (!state || !month) return null;
  const year = String(month).slice(0, 4);
  if (state.lastAnnualYear === year && !opts.force) return null;
  const snap = economicSnapshot(world, month);
  const rows = [];
  for (const country of Object.values(world.countries || {})) {
    const stats = annualStatisticsFor(country, month);
    country.annualStats = stats;
    country.annualStatsHistory ||= [];
    country.annualStatsHistory.push(stats);
    if (country.annualStatsHistory.length > 8) country.annualStatsHistory.splice(0, country.annualStatsHistory.length - 8);
    if (countryGdp(country) > 0) rows.push({ countryId: String(country.id), name: country.identity?.name || String(country.id), ...stats });
  }
  const review = {
    id: `annual-${year}`,
    month,
    year: Number(year),
    global: {
      gdpUsd: snap.gdpUsd, growthPct: snap.growthPct, inflationPct: snap.inflationPct,
      unemploymentPct: snap.unemploymentPct, debtUsd: snap.debtUsd, population: snap.population,
      activeConflicts: snap.activeConflicts, activeContracts: snap.activeContracts
    },
    countriesReporting: rows.length,
    topGrowth: [...rows].filter((r) => r.growthPct != null).sort((a, b) => b.growthPct - a.growthPct).slice(0, 5).map((r) => ({ countryId: r.countryId, name: r.name, growthPct: r.growthPct })),
    topInflation: [...rows].filter((r) => r.inflationPct != null).sort((a, b) => b.inflationPct - a.inflationPct).slice(0, 5).map((r) => ({ countryId: r.countryId, name: r.name, inflationPct: r.inflationPct })),
    developmentReview: rows.map((r) => ({ countryId: r.countryId, infrastructure: r.infrastructure, education: r.education, healthcare: r.healthcare })).slice(0, 40)
  };
  pushCapped(state.annualReviews, review, 6);
  state.lastAnnualYear = year;
  state.updatedMonth = month;
  generateNewsItem(world, 'economy', {
    id: `annual-${year}`,
    headline: `${year} national statistics published across ${rows.length} economies`,
    summary: `Global output is estimated at ${formatUsdShort(snap.gdpUsd)} with weighted growth ${snap.growthPct ?? '—'}%, inflation ${snap.inflationPct ?? '—'}% and ${snap.activeContracts} active trade contracts.`,
    body: 'Annual statistics are derived from this campaign’s simulated population, economic, fiscal, development and security records. They do not overwrite the stored 2026 baseline or simulation history.',
    severity: 2
  }, month);
  return review;
}

export function getWorldSimulationSummary(world) {
  const state = ensureSimulationState(world);
  return {
    indicators: { ...state.indicators },
    lastDailyDate: state.lastDailyDate,
    lastWeeklyMonday: state.lastWeeklyMonday,
    lastQuarterlyMonth: state.lastQuarterlyMonth,
    lastAnnualYear: state.lastAnnualYear,
    latestWeekly: state.weeklyReports[state.weeklyReports.length - 1] || null,
    latestQuarterly: state.quarterlyReports[state.quarterlyReports.length - 1] || null,
    latestAnnual: state.annualReviews[state.annualReviews.length - 1] || null,
    dailyPoints: state.dailySeries.length,
    reports: {
      weekly: state.weeklyReports.length,
      quarterly: state.quarterlyReports.length,
      annual: state.annualReviews.length
    }
  };
}
