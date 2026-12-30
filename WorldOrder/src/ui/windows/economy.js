/**
 * Economy window — fiscal overview, budget allocation, industry capacity,
 * trade policy and commodity markets.
 */

import {
  esc, fmtCompactUsd, fmtPct, fmtScore, fmtQuantityKg
} from '../format.js?v=35';
import { renderLineChartSvg, renderBarCompareSvg } from '../charts.js?v=35';
import {
  emptyBox, ledgerRow, meterBlock, ministryRow, noteLine, sectionBlock,
  sliderControl, statTile, tag, dataTable
} from '../components.js?v=35';
import { MINISTRIES, calculateMonthlyBudget, updateFiscalPolicy, updateMinistryShare } from '../../economy.js?v=15';
import { TRADE_COMMODITIES, setTariffRate } from '../../trade.js?v=15';
import { meterClass } from '../format.js?v=35';
import {
  agreementLabel, fmtPrice, fmtSignedPct, formatDate, formatMonth, nameOf, pointsFor
} from './helpers.js?v=38';

const CAPACITY_LABELS = [
  ['infrastructure', 'Infrastructure & industrial base'],
  ['energyCapacity', 'Energy capacity'],
  ['agricultureCapacity', 'Agricultural capacity'],
  ['technologyCapacity', 'Manufacturing & technology'],
  ['humanCapital', 'Human capital'],
  ['healthCapacity', 'Health system capacity']
];

function budgetContext(country) {
  const eco = country.economy || {};
  const fiscal = eco.fiscal || {};
  const budget = calculateMonthlyBudget(country);
  return { eco, fiscal, budget };
}

function overviewTab(ctx, country) {
  const { eco, fiscal, budget } = budgetContext(country);
  const id = country.id;
  const debtRatio = Number.isFinite(eco.debt) && Number.isFinite(eco.gdp) && eco.gdp > 0 ? (eco.debt / eco.gdp) * 100 : null;
  const revenue = budget?.monthlyRevenue ?? fiscal.monthlyRevenue;
  const spending = budget?.monthlySpending ?? fiscal.monthlySpending;
  const balance = budget?.monthlyBalance ?? fiscal.monthlyBalance;
  const gdpPoints = pointsFor(id, 'gdp');
  const growthPoints = pointsFor(id, 'growth');
  const bars = [
    { label: 'Monthly revenue', value: revenue, color: '#D5AC68' },
    { label: 'Monthly expenditure', value: spending, color: '#C96B68' },
    { label: 'Monthly balance', value: balance, color: Number.isFinite(balance) && balance < 0 ? '#C96B68' : '#63AE83' }
  ];

  return `<div class="stack-md">
    <div class="grid-6">
      ${statTile({ label: 'GDP', value: fmtCompactUsd(eco.gdp), sub: eco.gdpYear ? `Observed ${eco.gdpYear}` : `${fmtCompactUsd(eco.gdpPerCapita)} / capita`, accent: 'gold' })}
      ${statTile({ label: 'GDP growth', value: fmtPct(eco.growth, 1, true), sub: eco.growthYear ? `Observed ${eco.growthYear}` : 'Real, annual', valueClass: Number.isFinite(eco.growth) ? (eco.growth >= 0 ? 'pos' : 'neg') : '' })}
      ${statTile({ label: 'Inflation', value: fmtPct(eco.inflation, 1), sub: 'Annual', valueClass: Number.isFinite(eco.inflation) && eco.inflation > 6 ? 'warn' : '' })}
      ${statTile({ label: 'Unemployment', value: fmtPct(eco.unemployment, 1), sub: 'Labor force', valueClass: Number.isFinite(eco.unemployment) && eco.unemployment > 12 ? 'warn' : '' })}
      ${statTile({ label: 'Treasury', value: fmtCompactUsd(fiscal.treasuryStock ?? eco.treasury), sub: 'Cash reserve', accent: 'blue', valueClass: Number.isFinite(fiscal.treasuryStock ?? eco.treasury) && (fiscal.treasuryStock ?? eco.treasury) < 0 ? 'neg' : '' })}
      ${statTile({ label: 'National debt', value: fmtCompactUsd(eco.debt), sub: debtRatio != null ? `${fmtPct(debtRatio, 0)} of GDP` : '—', valueClass: debtRatio != null && debtRatio > 90 ? 'warn' : '' })}
    </div>
    <div class="split-main-side">
      <div class="stack-md">
        ${sectionBlock('GDP trajectory', `<div class="chart-box">${renderLineChartSvg(gdpPoints, { color: '#D5AC68', formatValue: fmtCompactUsd, unitLabel: 'GDP trend', emptyMessage: 'Advance simulation time to populate monthly GDP snapshots.' })}</div>`, { iconName: 'gdp', meta: `${gdpPoints.length} snapshot${gdpPoints.length === 1 ? '' : 's'}` })}
        ${sectionBlock('Revenue, expenditure & balance', `<div class="chart-box">${renderBarCompareSvg(bars, { formatValue: fmtCompactUsd })}</div>`, { iconName: 'budget', meta: budget ? 'Current monthly budget' : 'Baseline unavailable' })}
        ${sectionBlock('Real growth trend', `<div class="chart-box">${renderLineChartSvg(growthPoints, { color: '#6C9BC8', formatValue: (v) => fmtPct(v, 1, true), unitLabel: 'GDP growth trend', emptyMessage: 'Advance time to chart growth.' })}</div>`, { iconName: 'economy' })}
      </div>
      <div class="stack-md">
        ${sectionBlock('Fiscal position', `
          ${ledgerRow('Treasury stock', esc(fmtCompactUsd(fiscal.treasuryStock ?? eco.treasury)))}
          ${ledgerRow('Monthly revenue', esc(fmtCompactUsd(revenue)))}
          ${ledgerRow('Monthly expenditure', esc(fmtCompactUsd(spending)))}
          ${ledgerRow('Monthly balance', `<span class="${Number.isFinite(balance) && balance < 0 ? 'neg' : 'pos'}">${esc(fmtCompactUsd(balance))}</span>`)}
          ${ledgerRow('Annualised balance', `<span class="${Number.isFinite(balance) && balance < 0 ? 'neg' : 'pos'}">${esc(fmtCompactUsd(balance != null ? balance * 12 : null))}</span>`)}
          ${ledgerRow('Tax revenue share', esc(`${fmtPct(fiscal.taxRevenueSharePct, 1)}${fiscal.taxRevenueYear ? ` · ${fiscal.taxRevenueYear}` : ''}`))}
          ${ledgerRow('Expenditure share', esc(`${fmtPct(fiscal.expenditureSharePct, 1)}${fiscal.expenditureYear ? ` · ${fiscal.expenditureYear}` : ''}`))}
          ${ledgerRow('Public debt share', esc(`${fmtPct(fiscal.publicDebtSharePct, 1)}${fiscal.publicDebtYear ? ` · ${fiscal.publicDebtYear}` : ''}`))}
          ${ledgerRow('Interest rate', esc(fmtPct(eco.interestRate, 2)))}
        `, { iconName: 'budget', meta: eco.gdpYear ? `Baseline ${eco.gdpYear}` : 'Observed + simulated' })}
        ${sectionBlock('Price stability', `
          ${meterBlock({ label: 'Inflation', value: eco.inflation, pct: Math.min(100, Math.max(0, (eco.inflation / 20) * 100)), cls: eco.inflation > 10 ? 'danger' : eco.inflation > 4 ? 'warn' : 'pos', valueText: fmtPct(eco.inflation, 1) })}
          ${meterBlock({ label: 'Unemployment', value: eco.unemployment, cls: meterClass(100 - (eco.unemployment ?? 0), 60, 82), valueText: fmtPct(eco.unemployment, 1) })}
          ${meterBlock({ label: 'Real GDP growth', value: eco.growth, pct: Math.min(100, Math.max(0, ((eco.growth ?? 0) + 5) * 10)), cls: eco.growth >= 0 ? 'pos' : 'danger', valueText: fmtPct(eco.growth, 1, true) })}
        `, { iconName: 'economy' })}
      </div>
    </div>
    ${noteLine('Monthly fiscal results are settled by the economy model from observed revenue/expenditure shares scaled by your policy multipliers.')}
  </div>`;
}

function budgetTab(ctx, country) {
  const { eco, fiscal, budget } = budgetContext(country);
  const annualBalance = budget ? budget.monthlyBalance * 12 : null;
  const taxPct = Math.round((Number.isFinite(fiscal.taxMultiplier) ? fiscal.taxMultiplier : 1) * 100);
  const spendPct = Math.round((Number.isFinite(fiscal.spendingMultiplier) ? fiscal.spendingMultiplier : 1) * 100);

  const ministryHtml = MINISTRIES.map(([key, label]) => ministryRow({
    key,
    label,
    share: fiscal.ministryShares?.[key] ?? 0,
    amount: budget ? fmtCompactUsd(budget.ministries[key]) : '—'
  })).join('');

  const revenue = budget?.monthlyRevenue ?? fiscal.monthlyRevenue;
  const spending = budget?.monthlySpending ?? fiscal.monthlySpending;
  const balance = budget?.monthlyBalance ?? fiscal.monthlyBalance;
  const bars = [
    { label: 'Revenue', value: revenue, color: '#D5AC68' },
    { label: 'Expenditure', value: spending, color: '#C96B68' },
    { label: 'Deficit / surplus', value: balance, color: Number.isFinite(balance) && balance < 0 ? '#C96B68' : '#63AE83' }
  ];

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Government revenue', value: fmtCompactUsd(revenue), sub: 'Per month', accent: 'gold' })}
      ${statTile({ label: 'Government expenditure', value: fmtCompactUsd(spending), sub: 'Per month' })}
      ${statTile({ label: 'Budget balance', value: fmtCompactUsd(balance), sub: 'Revenue − expenditure', valueClass: Number.isFinite(balance) ? (balance < 0 ? 'neg' : 'pos') : '' })}
      ${statTile({ label: 'Annualised balance', value: fmtCompactUsd(annualBalance), sub: 'At current policy', valueClass: Number.isFinite(annualBalance) ? (annualBalance < 0 ? 'neg' : 'pos') : '' })}
    </div>
    ${!budget ? `<div class="feedback-bar is-err">Monthly budget cannot be computed until GDP, tax revenue share and expenditure share baselines are available for ${esc(country.identity.name)}. Policy levers below remain adjustable.</div>` : ''}
    <div class="split-main-side">
      <div class="stack-md">
        ${sectionBlock('Revenue, expenditure & deficit', `<div class="chart-box">${renderBarCompareSvg(bars, { formatValue: fmtCompactUsd })}</div>`, { iconName: 'budget' })}
        ${sectionBlock('Tax revenue', `
          ${ledgerRow('Tax revenue share of GDP', esc(`${fmtPct(fiscal.taxRevenueSharePct, 1)}${fiscal.taxRevenueYear ? ` · ${fiscal.taxRevenueYear}` : ''}`))}
          ${ledgerRow('Collection multiplier', esc(`× ${(taxPct / 100).toFixed(2)}`))}
          ${ledgerRow('Monthly tax revenue', esc(fmtCompactUsd(budget?.monthlyRevenue)))}
          ${ledgerRow('Annual tax revenue', esc(fmtCompactUsd(budget ? budget.monthlyRevenue * 12 : null)))}
        `, { iconName: 'treasury' })}
      </div>
      <div class="stack-md">
        ${sectionBlock('Fiscal levers', `
          <div class="stack-sm">
            ${sliderControl({ name: 'tax', label: 'Tax collection policy', min: 50, max: 150, step: 5, value: taxPct, suffix: '%', base: 100 })}
            ${sliderControl({ name: 'spend', label: 'Public spending policy', min: 50, max: 150, step: 5, value: spendPct, suffix: '%', base: 100 })}
          </div>
          ${noteLine('100% restores the observed baseline. Raising collection increases revenue but dampens growth; raising spending lifts demand and widens the deficit.')}
        `, { iconName: 'policy' })}
        ${sectionBlock('Debt position', `
          ${ledgerRow('Treasury stock', esc(fmtCompactUsd(fiscal.treasuryStock ?? eco.treasury)))}
          ${ledgerRow('Debt stock', esc(fmtCompactUsd(fiscal.debtStock ?? eco.debt)))}
          ${ledgerRow('Cumulative balance', `<span class="${Number.isFinite(fiscal.cumulativeBalance) && fiscal.cumulativeBalance < 0 ? 'neg' : 'pos'}">${esc(fmtCompactUsd(fiscal.cumulativeBalance))}</span>`)}
          ${ledgerRow('Public debt share', esc(fmtPct(fiscal.publicDebtSharePct, 1)))}
        `, { iconName: 'budget' })}
      </div>
    </div>
    ${sectionBlock('Ministry allocations', `<div class="ministry-list">${ministryHtml}</div>`, { iconName: 'government', meta: 'Shares always total 100% · moving one rebalances the others' })}
    ${noteLine('Adjusting a ministry share changes how the monthly expenditure is distributed across portfolios and feeds capacity growth in the relevant development indices.')}
  </div>`;
}

function industryTab(ctx, country) {
  const { eco } = budgetContext(country);
  const outcomes = country.development?.policyOutcomes || {};
  const development = country.development || {};
  const commodities = country.trade?.commodities || {};

  const meters = CAPACITY_LABELS.map(([key, label]) => meterBlock({
    label,
    value: outcomes[key],
    cls: meterClass(outcomes[key], 30, 60),
    valueText: Number.isFinite(outcomes[key]) ? `${fmtScore(outcomes[key], 1)} / 100` : '—'
  })).join('');

  const exportRows = Object.entries(commodities)
    .filter(([, entry]) => Number.isFinite(entry.exportsValueUsd) && entry.exportsValueUsd > 0)
    .sort((a, b) => b[1].exportsValueUsd - a[1].exportsValueUsd);
  const commodityName = (id) => TRADE_COMMODITIES.find((item) => item.id === id)?.name || id;

  const bars = exportRows.slice(0, 6).map(([id, entry], index) => ({
    label: commodityName(id).length > 24 ? `${commodityName(id).slice(0, 23)}…` : commodityName(id),
    value: entry.exportsValueUsd,
    color: index === 0 ? '#D5AC68' : '#6C9BC8'
  }));

  const exportTable = exportRows.slice(0, 10).map(([id, entry]) => `<tr>
    <td>${esc(commodityName(id))}</td>
    <td class="right mono">${esc(fmtCompactUsd(entry.exportsValueUsd))}</td>
    <td class="right mono">${esc(fmtQuantityKg(entry.exportsKg))}</td>
    <td class="right mono">${esc(fmtCompactUsd(entry.importsValueUsd))}</td>
  </tr>`).join('');

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Industrial output index', value: Number.isFinite(development.industry) ? fmtScore(development.industry, 1) : 'Not observed', sub: 'Baseline series', accent: 'gold' })}
      ${statTile({ label: 'Resource rents', value: fmtPct(eco.naturalResourceRentsPct, 1), sub: 'Share of GDP', accent: 'blue' })}
      ${statTile({ label: 'Agriculture capacity', value: Number.isFinite(outcomes.agricultureCapacity) ? fmtScore(outcomes.agricultureCapacity, 1) : '—', sub: 'Index 0–100' })}
      ${statTile({ label: 'Energy capacity', value: Number.isFinite(outcomes.energyCapacity) ? fmtScore(outcomes.energyCapacity, 1) : '—', sub: 'Index 0–100' })}
    </div>
    <div class="split-main-side">
      ${sectionBlock('Production capacities', `<div class="stack-sm">${meters}</div>`, { iconName: 'industry', meta: 'Driven by ministry budgets & completed projects' })}
      <div class="stack-md">
        ${sectionBlock('Resource & manufacturing exports', `${bars.length ? `<div class="chart-box">${renderBarCompareSvg(bars, { formatValue: fmtCompactUsd })}</div>` : emptyBox('industry', 'No commodity exports loaded', 'Load global trade data from the Trade tab to populate export values from UN Comtrade observations.')}`, { iconName: 'trade', meta: 'UN Comtrade observed values' })}
      </div>
    </div>
    ${exportRows.length ? sectionBlock('Leading export commodities', dataTable(
      ['Commodity', { label: 'Export value', right: true }, { label: 'Quantity', right: true }, { label: 'Import value', right: true }],
      [exportTable]
    ), { iconName: 'industry', meta: `Top ${Math.min(10, exportRows.length)} of ${exportRows.length}` }) : ''}
    ${noteLine('Sector capacity indices grow from the relevant ministry allocations and completed national projects. Resource production is represented by observed commodity exports; no synthetic output numbers are generated.')}
  </div>`;
}

function tradeTab(ctx, country) {
  const { eco } = budgetContext(country);
  const trade = country.trade || {};
  const world = ctx.world;
  const id = country.id;
  const annualBalance = Number.isFinite(trade.merchandiseExports) && Number.isFinite(trade.merchandiseImports)
    ? trade.merchandiseExports - trade.merchandiseImports
    : null;
  const monthlyBalance = Number.isFinite(trade.monthlyBalance)
    ? trade.monthlyBalance
    : (Number.isFinite(trade.monthlyExports) && Number.isFinite(trade.monthlyImports) ? trade.monthlyExports - trade.monthlyImports : null);

  const agreements = (world.diplomacy?.agreements || []).filter((agreement) => agreement.status === 'active' && agreement.countryIds?.includes(String(id)));
  const tradeDealCount = agreements.filter((agreement) => ['trade', 'economic-partnership'].includes(agreement.type)).length;
  const effectiveRelief = Math.min(5, tradeDealCount * 2);
  const partnerRows = agreements.map((agreement) => {
    const partners = agreement.countryIds
      .filter((cid) => String(cid) !== String(id))
      .map((cid) => nameOf(ctx, cid))
      .join(', ');
    return `<tr><td>${esc(partners)}</td><td>${esc(agreementLabel(agreement.type))}</td><td class="right mono muted">${esc(formatDate(agreement.signedMonth))}</td></tr>`;
  });

  const markets = Object.values(world.trade?.markets || {});
  const priceRows = markets.slice(0, 8).map((market) => `<tr>
    <td>${esc(market.name)}</td>
    <td class="right mono">${esc(fmtPrice(market))}</td>
    <td class="right mono ${market.monthlyPriceChangePct > 0 ? 'pos' : market.monthlyPriceChangePct < 0 ? 'neg' : 'muted'}">${esc(fmtSignedPct(market.monthlyPriceChangePct, 2))}</td>
  </tr>`);

  const tradeLoaded = Boolean(world.trade?.loadCompleted);
  const failures = world.trade?.loadFailures?.length || 0;

  return `<div class="stack-md">
    <div class="grid-6">
      ${statTile({ label: 'Exports', value: fmtCompactUsd(trade.merchandiseExports), sub: trade.exportsYear ? `Observed ${trade.exportsYear}` : 'Annual merchandise', accent: 'gold' })}
      ${statTile({ label: 'Imports', value: fmtCompactUsd(trade.merchandiseImports), sub: trade.importsYear ? `Observed ${trade.importsYear}` : 'Annual merchandise' })}
      ${statTile({ label: 'Trade balance', value: fmtCompactUsd(annualBalance), sub: 'Exports − imports', valueClass: Number.isFinite(annualBalance) ? (annualBalance < 0 ? 'neg' : 'pos') : '' })}
      ${statTile({ label: 'Monthly exports', value: fmtCompactUsd(trade.monthlyExports), sub: 'Simulated flow', accent: 'blue' })}
      ${statTile({ label: 'Monthly imports', value: fmtCompactUsd(trade.monthlyImports), sub: 'Simulated flow' })}
      ${statTile({ label: 'Monthly balance', value: fmtCompactUsd(monthlyBalance), sub: 'Simulated flow', valueClass: Number.isFinite(monthlyBalance) ? (monthlyBalance < 0 ? 'neg' : 'pos') : '' })}
    </div>
    <div class="split-main-side">
      <div class="stack-md">
        ${sectionBlock('Trade policy', `
          <div class="stack-sm">
            ${sliderControl({ name: 'tariff', label: 'Tariff rate', min: 0, max: 30, step: 1, value: Number.isFinite(trade.tariffRatePct) ? trade.tariffRatePct : 0, suffix: '%' })}
          </div>
          ${ledgerRow('Monthly tariff revenue', esc(fmtCompactUsd(trade.monthlyTariffRevenue)))}
          ${ledgerRow('Cumulative tariff revenue', esc(fmtCompactUsd(trade.cumulativeTariffRevenue)))}
          ${ledgerRow('Trade growth impulse', `<span class="${trade.growthImpulsePct < 0 ? 'neg' : 'pos'}">${esc(fmtPct(trade.growthImpulsePct, 2, true))}</span>`)}
          ${ledgerRow('Active trade agreements', esc(String(tradeDealCount)))}
          ${ledgerRow('Effective tariff relief', esc(`${fmtPct(effectiveRelief, 0)} (capped at 5%)`))}
          ${noteLine('Tariffs raise revenue but weigh on trade volumes and output; active trade agreements reduce the effective tariff by 2 points each. Sanctions restrict imports.')}
        `, { iconName: 'treasury' })}
        ${sectionBlock('Commodity price snapshot', priceRows.length ? `<div class="data-table-wrap"><table class="data-table" style="width:100%"><thead><tr><th>Commodity</th><th class="right">Price</th><th class="right">Monthly</th></tr></thead><tbody>${priceRows.join('')}</tbody></table></div>` : noteLine('Market data unavailable.'), { iconName: 'markets', meta: 'See Markets tab for full table' })}
      </div>
      <div class="stack-md">
        ${sectionBlock('Trading partners & agreements', partnerRows.length
          ? `<div class="data-table-wrap"><table class="data-table" style="width:100%"><thead><tr><th>Partner</th><th>Agreement</th><th class="right">Since</th></tr></thead><tbody>${partnerRows.join('')}</tbody></table></div>`
          : emptyBox('diplomacy', 'No trade agreements yet', 'Negotiate trade or economic partnership agreements in the Diplomacy window to deepen trading ties.'), { iconName: 'handshake', meta: `${agreements.length} active` })}
        ${sectionBlock('Global trade dataset', `
          ${ledgerRow('Status', tag(tradeLoaded ? 'Loaded' : 'Not loaded', tradeLoaded ? 'pos' : 'warn'))}
          ${tradeLoaded ? ledgerRow('Source failures', esc(failures ? `${failures} series unavailable` : 'None')) : ''}
          ${!tradeLoaded ? `<button type="button" class="btn btn-blue btn-sm" data-action="load-trade">Load trade data (UN Comtrade)</button>` : ''}
          ${noteLine('Loading fetches reported commodity trade values and quantities. Markets otherwise use World Bank benchmark prices.')}
        `, { iconName: 'trade' })}
      </div>
    </div>
    ${noteLine('Annual merchandise figures are observed baselines; monthly flows, tariff revenue and market prices are simulated by the weekly trade model.')}
  </div>`;
}

function marketsTab(ctx, country) {
  const world = ctx.world;
  const trade = country.trade || {};
  const markets = Object.values(world.trade?.markets || {});
  const loaded = Boolean(world.trade?.loadCompleted);
  const changes = markets
    .filter((market) => Number.isFinite(market.monthlyPriceChangePct) && Math.abs(market.monthlyPriceChangePct) > 0.0001)
    .sort((a, b) => Math.abs(b.monthlyPriceChangePct) - Math.abs(a.monthlyPriceChangePct))
    .slice(0, 8);
  const changeBars = changes.map((market) => ({
    label: market.name.length > 24 ? `${market.name.slice(0, 23)}…` : market.name,
    value: market.monthlyPriceChangePct,
    color: market.monthlyPriceChangePct >= 0 ? '#63AE83' : '#C96B68'
  }));
  const statusTag = (status) => {
    switch (status) {
      case 'loaded': return tag('Loaded', 'pos');
      case 'possibly-truncated': return tag('Partial', 'warn');
      case 'no-reporter-rows': return tag('No reporter rows', 'warn');
      case 'unavailable': return tag('Unavailable', 'danger');
      default: return tag('Benchmark only', '');
    }
  };
  const rows = markets.map((market) => `<tr>
    <td><strong>${esc(market.name)}</strong><div class="muted mono" style="font-size:10px">${esc(market.unit || '')}${market.priceYear ? ` · ${market.priceYear}` : ''}</div></td>
    <td class="right mono">${esc(fmtPrice(market))}</td>
    <td class="right mono ${market.monthlyPriceChangePct > 0 ? 'pos' : market.monthlyPriceChangePct < 0 ? 'neg' : 'muted'}">${esc(fmtSignedPct(market.monthlyPriceChangePct, 2))}</td>
    <td class="right mono">${esc(fmtQuantityKg(market.supplyKg))}</td>
    <td class="right mono">${esc(fmtQuantityKg(market.demandKg))}</td>
    <td>${statusTag(market.dataStatus)}</td>
  </tr>`);

  return `<div class="stack-md">
    ${sectionBlock('Market conditions', `
      ${ledgerRow('Currency', esc(country.identity.currency || 'Local currency · exchange-rate modeling not available in baseline data'))}
      ${ledgerRow('Reference year', esc(String(world.trade?.referenceYear ?? '—')))}
      ${ledgerRow('Last market update', esc(formatMonth(world.trade?.lastUpdatedMonth)))}
      ${ledgerRow('Dataset status', tag(loaded ? 'Comtrade markets loaded' : 'Benchmark prices only', loaded ? 'pos' : 'warn'))}
      ${ledgerRow('Commodities tracked', esc(String(markets.length)))}
    `, { iconName: 'markets' })}
    <div class="split-main-side">
      ${sectionBlock('Monthly price movements', changeBars.length ? `<div class="chart-box">${renderBarCompareSvg(changeBars, { formatValue: (v) => fmtSignedPct(v, 2) })}</div>` : emptyBox('markets', 'Prices are at benchmark', 'Advance time so the weekly trade model can reprice commodities from global supply and demand imbalances.'), { iconName: 'markets', meta: 'Largest absolute monthly moves' })}
      ${sectionBlock('Commodity markets', rows.length ? `<div class="data-table-wrap"><table class="data-table" style="width:100%">
        <thead><tr><th>Commodity</th><th class="right">Price</th><th class="right">Monthly</th><th class="right">Supply</th><th class="right">Demand</th><th>Data</th></tr></thead>
        <tbody>${rows.join('')}</tbody>
      </table></div>` : noteLine('No commodity markets available.'), { iconName: 'trade', meta: `${markets.length} commodities` })}
    </div>
    ${noteLine('Supply and demand are derived from UN Comtrade reporter baselines when loaded; prices otherwise start from World Bank benchmark levels and drift monthly with imbalances.')}
  </div>`;
}

export const economyWindow = {
  id: 'economy',
  title: 'Economy',
  subtitle: 'Fiscal policy, industry, trade and markets',
  icon: 'economy',
  size: 'wide',
  tabs: [
    { id: 'overview', label: 'Overview', icon: 'gdp' },
    { id: 'budget', label: 'Budget', icon: 'budget' },
    { id: 'industry', label: 'Industry', icon: 'industry' },
    { id: 'trade', label: 'Trade', icon: 'trade' },
    { id: 'markets', label: 'Markets', icon: 'markets' }
  ],
  defaultTab: 'overview',
  defaultState: () => ({}),
  title(ctx) {
    return ctx.country ? `${ctx.country.identity.name} · Economy` : 'Economy';
  },
  subtitle(ctx, st, params, tab) {
    const labels = { overview: 'Macroeconomic overview', budget: 'Fiscal policy & ministry allocations', industry: 'Production capacity & resources', trade: 'Trade flows, tariffs & partners', markets: 'Commodity markets & prices' };
    return labels[tab || 'overview'] || 'Economy';
  },
  render(ctx, st, params, tab) {
    const country = ctx.country;
    if (!country || !ctx.world) return emptyBox('economy', 'No economy loaded', 'Start a campaign to manage your national economy.');
    if (tab === 'budget') return budgetTab(ctx, country);
    if (tab === 'industry') return industryTab(ctx, country);
    if (tab === 'trade') return tradeTab(ctx, country);
    if (tab === 'markets') return marketsTab(ctx, country);
    return overviewTab(ctx, country);
  },
  actions: {
    async 'load-trade'(ctx, st) {
      if (!ctx.loadTradeData) return { message: 'Trade data loader unavailable.', kind: 'err' };
      const result = await ctx.loadTradeData();
      const failures = result?.failures?.length || 0;
      return { message: failures ? `Trade data loaded with ${failures} unavailable series.` : 'Global trade and commodity markets loaded.', kind: failures ? 'warn' : 'ok' };
    }
  },
  inputs: {
    tax(ctx, st, value) {
      updateFiscalPolicy(ctx.country, 'taxMultiplier', value / 100);
      return null;
    },
    spend(ctx, st, value) {
      updateFiscalPolicy(ctx.country, 'spendingMultiplier', value / 100);
      return null;
    },
    ministry(ctx, st, value, el) {
      updateMinistryShare(ctx.country, el.dataset.ministry, value / 100);
      return null;
    },
    tariff(ctx, st, value) {
      setTariffRate(ctx.country, value);
      return null;
    }
  }
};
