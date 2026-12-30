import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountryModel } from '../src/country.js';
import { createWorldState } from '../src/world-state.js';
import { TRADE_COMMODITIES, advanceWorldTrade, advanceWorldTradeRange, applyComtradeRows, setTariffRate } from '../src/trade.js';

const country = (id, name, iso3) => {
  const model = createCountryModel({ properties: { id, name } });
  model.identity.iso3 = iso3;
  model.economy.gdp = 1_000_000;
  model.trade.gdpAnchor = 1_000_000;
  model.trade.merchandiseExports = 120_000;
  model.trade.merchandiseImports = 120_000;
  model.economy.fiscal.monthlyRevenue = 1_000;
  model.economy.fiscal.monthlyBalance = 0;
  model.economy.fiscal.cumulativeBalance = 0;
  return model;
};

test('aggregates country commodity exports and imports from reporter records', () => {
  const exporter = country('840', 'United States', 'USA');
  const importer = country('276', 'Germany', 'DEU');
  const state = createWorldState([exporter, importer]);
  const rows = {
    crudeOil: [
      { reporterISO: 'USA', flowCode: 'X', primaryValue: 50000, netWgt: 1000 },
      { reporterISO: 'DEU', flowCode: 'M', primaryValue: 42000, netWgt: 800 }
    ]
  };
  applyComtradeRows(state, rows, [exporter, importer]);
  const market = state.trade.markets.crudeOil;
  assert.equal(exporter.trade.commodities.crudeOil.exportsKg, 1000);
  assert.equal(importer.trade.commodities.crudeOil.importsKg, 800);
  assert.equal(market.baselineSupplyKg, 1000);
  assert.equal(market.baselineDemandKg, 800);
  assert.equal(market.price, 78.7);
  assert.equal(exporter.trade.commodities.crudeOil.stockpileKg, null);
});

test('resolves Comtrade numeric reporter codes through the official reference mapping', () => {
  const usa = country('840', 'United States', 'USA');
  const state = createWorldState([usa]);
  const reporterIsoByCode = new Map([[842, 'USA']]);
  applyComtradeRows(state, { crudeOil: [
    { reporterCode: 842, reporterISO: null, flowCode: 'X', primaryValue: 50000, netWgt: 1000 }
  ] }, [usa], reporterIsoByCode);
  assert.equal(usa.trade.commodities.crudeOil.exportsKg, 1000);
  assert.equal(state.trade.markets.crudeOil.reporterCount, 1);
});

test('tariffs reduce imports, raise tariff revenue and change global prices', () => {
  const exporter = country('840', 'United States', 'USA');
  const importer = country('276', 'Germany', 'DEU');
  const state = createWorldState([exporter, importer]);
  applyComtradeRows(state, { crudeOil: [
    { reporterISO: 'USA', flowCode: 'X', primaryValue: 50000, netWgt: 1000 },
    { reporterISO: 'DEU', flowCode: 'M', primaryValue: 42000, netWgt: 800 }
  ] }, [exporter, importer]);
  setTariffRate(importer, 10);
  assert.equal(setTariffRate(importer, 99), 30);
  setTariffRate(importer, 10);
  const price = state.trade.markets.crudeOil.price;
  advanceWorldTrade(state, '2025-02');
  assert.equal(importer.trade.monthlyImports, 9200);
  assert.equal(importer.trade.monthlyTariffRevenue, 920);
  assert.equal(importer.economy.fiscal.monthlyRevenue, 1920);
  assert.ok(state.trade.markets.crudeOil.price < price);
  assert.equal(importer.trade.commodities.crudeOil.stockpileKg, null);
});

test('trade market updates are applied once at each crossed month boundary', () => {
  const exporter = country('840', 'United States', 'USA');
  const importer = country('276', 'Germany', 'DEU');
  const state = createWorldState([exporter, importer]);
  applyComtradeRows(state, { crudeOil: [
    { reporterISO: 'USA', flowCode: 'X', primaryValue: 50000, netWgt: 1000 },
    { reporterISO: 'DEU', flowCode: 'M', primaryValue: 42000, netWgt: 800 }
  ] }, [exporter, importer]);
  const updates = advanceWorldTradeRange(state, '2025-01-30', '2025-03-02');
  assert.equal(updates.length, 2);
  assert.equal(state.trade.lastUpdatedMonth, '2025-03');
  assert.equal(TRADE_COMMODITIES.length >= 15, true);
});
