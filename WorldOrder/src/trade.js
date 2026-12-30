export const COMTRADE_YEAR = 2023;
export const TRADE_COMMODITIES = Object.freeze([
  { id: 'crudeOil', name: 'Crude oil', hsCode: '2709', unit: 'USD / barrel', benchmarkPrice: 78.7, priceYear: 2024, priceSource: 'World Bank Pink Sheet · crude oil average', priceKind: 'benchmark' },
  { id: 'naturalGas', name: 'Natural gas', hsCode: '2711', unit: 'USD / MMBtu', benchmarkPrice: 10.96, priceYear: 2024, priceSource: 'World Bank Pink Sheet · Europe TTF', priceKind: 'benchmark' },
  { id: 'coal', name: 'Coal', hsCode: '2701', unit: 'USD / metric ton', benchmarkPrice: 136.1, priceYear: 2024, priceSource: 'World Bank Pink Sheet · Australia thermal coal', priceKind: 'benchmark' },
  { id: 'wheat', name: 'Wheat', hsCode: '1001', unit: 'USD / metric ton', benchmarkPrice: 268.7, priceYear: 2024, priceSource: 'World Bank Pink Sheet · U.S. HRW', priceKind: 'benchmark' },
  { id: 'rice', name: 'Rice', hsCode: '1006', unit: 'USD / metric ton', benchmarkPrice: 572.7, priceYear: 2024, priceSource: 'World Bank Pink Sheet · Thailand A1', priceKind: 'benchmark' },
  { id: 'aluminum', name: 'Aluminum', hsCode: '76', unit: 'USD / metric ton', benchmarkPrice: 2419, priceYear: 2024, priceSource: 'World Bank Pink Sheet · primary aluminum', priceKind: 'benchmark' },
  { id: 'timber', name: 'Timber', hsCode: '44', unit: 'USD / cubic meter', benchmarkPrice: 378.7, priceYear: 2024, priceSource: 'World Bank Pink Sheet · Africa logs', priceKind: 'benchmark' },
  { id: 'copper', name: 'Copper', hsCode: '74', unit: 'USD / metric ton', benchmarkPrice: 9142, priceYear: 2024, priceSource: 'World Bank Pink Sheet · LME copper', priceKind: 'benchmark' },
  { id: 'coffee', name: 'Coffee', hsCode: '0901', unit: 'USD / kg', benchmarkPrice: 5.62, priceYear: 2024, priceSource: 'World Bank Pink Sheet · Arabica coffee', priceKind: 'benchmark' },
  { id: 'cocoa', name: 'Cocoa', hsCode: '1801', unit: 'USD / kg', benchmarkPrice: 7.33, priceYear: 2024, priceSource: 'World Bank Pink Sheet · cocoa', priceKind: 'benchmark' },
  { id: 'steel', name: 'Iron and steel', hsCode: '72', unit: 'USD / kg', benchmarkPrice: null, priceYear: null, priceSource: 'UN Comtrade customs unit-value proxy', priceKind: 'unit-value' },
  { id: 'rareEarths', name: 'Rare-earth metals', hsCode: '280530', unit: 'USD / kg', benchmarkPrice: null, priceYear: null, priceSource: 'UN Comtrade customs unit-value proxy', priceKind: 'unit-value' },
  { id: 'electronics', name: 'Electrical machinery and electronics', hsCode: '85', unit: 'USD / kg', benchmarkPrice: null, priceYear: null, priceSource: 'UN Comtrade customs unit-value proxy', priceKind: 'unit-value' },
  { id: 'industrialGoods', name: 'Industrial machinery', hsCode: '84', unit: 'USD / kg', benchmarkPrice: null, priceYear: null, priceSource: 'UN Comtrade customs unit-value proxy', priceKind: 'unit-value' },
  { id: 'electricity', name: 'Electricity', hsCode: '2716', unit: 'Trade value · physical quantity unavailable', benchmarkPrice: null, priceYear: null, priceSource: 'No comparable global benchmark', priceKind: 'unpriced' }
]);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createTradeState() {
  return {
    referenceYear: COMTRADE_YEAR,
    lastUpdatedMonth: null,
    markets: Object.fromEntries(TRADE_COMMODITIES.map((commodity) => [commodity.id, {
      ...commodity,
      price: commodity.benchmarkPrice,
      baselineSupplyKg: null,
      baselineDemandKg: null,
      supplyKg: null,
      demandKg: null,
      tradeValueUsd: null,
      unitValueUsdPerKg: null,
      monthlyPriceChangePct: 0,
      dataStatus: 'not-loaded'
    }]))
  };
}

export function aggregateComtradeRows(rows, models, commodity, reporterIsoByCode = new Map()) {
  const byIso3 = new Map([...models].filter((country) => country.identity.iso3).map((country) => [country.identity.iso3.toUpperCase(), country]));
  const totals = { exportsKg: 0, importsKg: 0, exportsValue: 0, importsValue: 0, reporterCount: 0 };
  const reporters = new Set();
  for (const country of models) country.trade.commodities[commodity.id] = { exportsKg: 0, importsKg: 0, exportsValueUsd: 0, importsValueUsd: 0, stockpileKg: null, year: COMTRADE_YEAR };
  for (const row of rows || []) {
    const iso3 = String(row.reporterISO || row.reporterISO3 || reporterIsoByCode.get(Number(row.reporterCode)) || '').trim().toUpperCase();
    const flow = String(row.flowCode || '').toUpperCase();
    const country = byIso3.get(iso3);
    const value = Number(row.primaryValue);
    const weight = Number(row.netWgt);
    if (!country || !['X', 'M'].includes(flow) || !Number.isFinite(value) || value < 0) continue;
    const trade = country.trade.commodities[commodity.id];
    reporters.add(iso3);
    if (flow === 'X') {
      trade.exportsValueUsd += value;
      if (Number.isFinite(weight) && weight > 0) trade.exportsKg += weight;
    } else {
      trade.importsValueUsd += value;
      if (Number.isFinite(weight) && weight > 0) trade.importsKg += weight;
    }
  }
  for (const country of models) {
    const record = country.trade.commodities[commodity.id];
    totals.exportsKg += record.exportsKg;
    totals.importsKg += record.importsKg;
    totals.exportsValue += record.exportsValueUsd;
    totals.importsValue += record.importsValueUsd;
  }
  totals.reporterCount = reporters.size;
  return totals;
}

export function applyComtradeRows(worldState, rowsByCommodity, models, reporterIsoByCode = new Map()) {
  for (const commodity of TRADE_COMMODITIES) {
    const market = worldState.trade.markets[commodity.id];
    const rows = rowsByCommodity[commodity.id];
    if (!Array.isArray(rows)) { market.dataStatus = 'unavailable'; continue; }
    const totals = aggregateComtradeRows(rows, models, commodity, reporterIsoByCode);
    market.baselineSupplyKg = totals.exportsKg || null;
    market.baselineDemandKg = totals.importsKg || null;
    market.supplyKg = totals.exportsKg || null;
    market.demandKg = totals.importsKg || null;
    market.tradeValueUsd = totals.exportsValue + totals.importsValue || null;
    const tradedWeight = totals.exportsKg + totals.importsKg;
    const unitValue = tradedWeight > 0 ? market.tradeValueUsd / tradedWeight : null;
    market.unitValueUsdPerKg = Number.isFinite(unitValue) ? unitValue : null;
    if (market.priceKind === 'unit-value' && market.unitValueUsdPerKg != null && market.unitValueUsdPerKg > 0) {
      market.price = market.unitValueUsdPerKg;
      market.priceYear = COMTRADE_YEAR;
    }
    market.dataStatus = totals.reporterCount ? (rows.length >= 500 ? 'possibly-truncated' : 'loaded') : 'no-reporter-rows';
    market.reporterCount = totals.reporterCount;
    market.stockpileCoverage = 'unavailable';
  }
  return worldState.trade.markets;
}

async function fetchCommodityRows(commodity, fetcher) {
  const query = new URLSearchParams({ period: String(COMTRADE_YEAR), partnerCode: '0', cmdCode: commodity.hsCode, flowCode: 'X,M' });
  const url = `https://comtradeapi.un.org/public/v1/preview/C/A/HS?${query}`;
  const response = await fetcher(url);
  if (!response.ok) throw new Error(`UN Comtrade ${commodity.id} returned ${response.status}`);
  const payload = await response.json();
  if (!Array.isArray(payload.data)) throw new Error(`UN Comtrade ${commodity.id} response had no data array`);
  return payload.data;
}

export async function loadComtradeMarkets(fetcher = fetch) {
  const result = {};
  const failures = [];
  let reporterIsoByCode = new Map();
  try {
    const response = await fetcher('https://comtradeapi.un.org/files/v1/app/reference/Reporters.json');
    if (!response.ok) throw new Error(`UN Comtrade reporter reference returned ${response.status}`);
    const payload = await response.json();
    reporterIsoByCode = new Map((payload.results || [])
      .filter((reporter) => reporter.isGroup !== true && reporter.reporterCodeIsoAlpha3)
      .map((reporter) => [Number(reporter.reporterCode), String(reporter.reporterCodeIsoAlpha3).trim().toUpperCase()]));
  } catch (error) {
    failures.push({ commodityId: null, message: error.message });
  }
  const batchSize = 3;
  for (let offset = 0; offset < TRADE_COMMODITIES.length; offset += batchSize) {
    const batch = TRADE_COMMODITIES.slice(offset, offset + batchSize);
    const responses = await Promise.all(batch.map(async (commodity) => {
      try { return { id: commodity.id, rows: await fetchCommodityRows(commodity, fetcher) }; }
      catch (error) { return { id: commodity.id, error }; }
    }));
    for (const response of responses) {
      if (response.error) { result[response.id] = null; failures.push({ commodityId: response.id, message: response.error.message }); }
      else result[response.id] = response.rows;
    }
  }
  return { rowsByCommodity: result, reporterIsoByCode, failures };
}

export function setTariffRate(country, ratePct) {
  if (!Number.isFinite(ratePct)) throw new TypeError('Tariff rate must be finite');
  country.trade.tariffRatePct = clamp(ratePct, 0, 30);
  return country.trade.tariffRatePct;
}

export function advanceWorldTrade(worldState, simulationMonth) {
  const countries = Object.values(worldState.countries);
  const tariffRates = countries.map((country) => country.trade.tariffRatePct || 0);
  const worldAverageTariff = tariffRates.length ? tariffRates.reduce((sum, rate) => sum + rate, 0) / tariffRates.length : 0;
  const demandFactor = new Map();
  const supplyFactor = 1 - worldAverageTariff / 100 * 0.35;
  for (const country of countries) {
    const trade = country.trade;
    trade.monthlyTariffRevenue = 0;
    if (trade.merchandiseExports == null || trade.merchandiseImports == null || !country.economy.gdp) continue;
    const scale = trade.gdpAnchor ? country.economy.gdp / trade.gdpAnchor : 1;
    const baselineExports = trade.merchandiseExports / 12 * scale;
    const baselineImports = trade.merchandiseImports / 12 * scale;
    const activeDeals = worldState.diplomacy?.agreements?.filter((agreement) => agreement.status === 'active' && ['trade', 'trade-partnership', 'economic-partnership', 'economic-cooperation'].includes(agreement.type) && agreement.countryIds.includes(String(country.id))).length || 0;
    const effectiveTariff = Math.max(0, trade.tariffRatePct - Math.min(5, activeDeals * 2));
    const sanctions = worldState.diplomacy?.sanctions?.filter((item) => item.status === 'active' && item.countryIds.includes(String(country.id))) || [];
    const restrictionFactor = sanctions.reduce((factor, item) => item.tradeRestrictionPct ? factor * (1 - item.tradeRestrictionPct / 100) : factor, 1);
    const importFactor = Math.max(0, 1 - effectiveTariff / 100 * 0.8) * restrictionFactor;
    const infrastructureMultiplier = clamp(Number.isFinite(trade.infrastructureMultiplier) ? trade.infrastructureMultiplier : 1, 0.85, 1.7);
    trade.monthlyExports = baselineExports * infrastructureMultiplier * supplyFactor * restrictionFactor;
    trade.monthlyImports = baselineImports * infrastructureMultiplier * importFactor;
    trade.monthlyTariffRevenue = trade.monthlyImports * effectiveTariff / 100;
    trade.cumulativeTariffRevenue += trade.monthlyTariffRevenue;
    trade.monthlyBalance = trade.monthlyExports - trade.monthlyImports;
    const baselineBalance = (baselineExports - baselineImports) * infrastructureMultiplier;
    trade.growthImpulsePct = clamp((trade.monthlyBalance - baselineBalance) * 12 / country.economy.gdp * 100 * 0.03, -3, 3);
    const fiscal = country.economy.fiscal;
    if (Number.isFinite(fiscal.monthlyRevenue) && Number.isFinite(fiscal.monthlyBalance)) {
      fiscal.monthlyRevenue += trade.monthlyTariffRevenue;
      fiscal.monthlyBalance += trade.monthlyTariffRevenue;
      fiscal.cumulativeBalance += trade.monthlyTariffRevenue;
      if (fiscal.debtStock != null) fiscal.debtStock = Math.max(0, fiscal.debtStock - trade.monthlyTariffRevenue);
    }
    demandFactor.set(country.id, importFactor);
  }
  for (const market of Object.values(worldState.trade.markets)) {
    if (!market.baselineDemandKg || !market.baselineSupplyKg || !Number.isFinite(market.price) || market.dataStatus === 'possibly-truncated') continue;
    let demandWeight = 0;
    let demandScale = 0;
    for (const country of countries) {
      const observed = country.trade.commodities[market.id];
      if (!observed || observed.importsKg <= 0) continue;
      const scale = country.trade.gdpAnchor && country.economy.gdp ? country.economy.gdp / country.trade.gdpAnchor : 1;
      const factor = demandFactor.get(country.id) ?? 1;
      const quantity = observed.importsKg * scale * factor;
      demandWeight += quantity;
      demandScale += observed.importsKg * scale;
    }
    const relativeDemand = demandScale > 0 ? demandWeight / demandScale : 1;
    const priceRatio = market.price / (market.benchmarkPrice || market.unitValueUsdPerKg || market.price);
    const demandElasticityEffect = Math.pow(Math.max(0.01, priceRatio), -0.15);
    const adjustedDemand = relativeDemand * demandElasticityEffect;
    const tariffSupply = supplyFactor;
    const supplyResponse = Math.pow(Math.max(0.01, priceRatio), 0.08);
    const relativeSupply = tariffSupply * supplyResponse;
    const imbalance = adjustedDemand / Math.max(0.01, relativeSupply) - 1;
    const change = clamp(imbalance * 0.08, -0.05, 0.05);
    market.price *= 1 + change;
    market.supplyKg = market.baselineSupplyKg * relativeSupply;
    market.demandKg = market.baselineDemandKg * adjustedDemand;
    market.monthlyPriceChangePct = change * 100;
    market.lastTradeMonth = simulationMonth;
  }
  worldState.trade.lastUpdatedMonth = simulationMonth;
  return { worldAverageTariff, countryCount: countries.length };
}

export function advanceWorldTradeRange(worldState, previousDate, currentDate) {
  const date = new Date(`${previousDate}T00:00:00.000Z`);
  const stop = new Date(`${currentDate}T00:00:00.000Z`);
  const updates = [];
  while (date < stop) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDate() === 1) updates.push(advanceWorldTrade(worldState, date.toISOString().slice(0, 7)));
  }
  return updates;
}

export function formatTradeMoney(value) {
  if (!Number.isFinite(value)) return 'No data';
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0, notation: 'compact' }).format(value);
}
