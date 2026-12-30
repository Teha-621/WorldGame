import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountryModel } from '../src/country.js';
import { createWorldState } from '../src/world-state.js';
import { advanceWorldTrade } from '../src/trade.js';
import { advanceDiplomacy, createInternationalOrganization, establishEmbassy, getDiplomaticStatus, getSphereOfInfluence, holdInternationalSummit, imposeSanctions, inviteOrganizationMember, liftSanctions, proposeDiplomaticAgreement, sendForeignAid, setDiplomaticRelation } from '../src/diplomacy.js';

const makeWorld = () => {
  const poland = createCountryModel({ properties: { id: '616', name: 'Poland' } });
  const germany = createCountryModel({ properties: { id: '276', name: 'Germany' } });
  poland.economy.fiscal.monthlyRevenue = 100_000_000;
  return createWorldState([poland, germany]);
};

test('creates symmetric neutral relations and opens a bilateral embassy once', () => {
  const world = makeWorld();
  assert.equal(world.countries['616'].diplomacy.relations['276'], 0);
  const result = establishEmbassy(world, '616', '276', '2025-01');
  assert.equal(result.accepted, true);
  assert.equal(world.countries['616'].diplomacy.relations['276'], 8);
  assert.equal(world.countries['276'].diplomacy.relations['616'], 8);
  assert.equal(establishEmbassy(world, '616', '276', '2025-01').accepted, false);
});

test('agreement decisions use relationship thresholds and create alliance links', () => {
  const world = makeWorld();
  assert.equal(proposeDiplomaticAgreement(world, '616', '276', 'alliance', '2025-01').accepted, false);
  setDiplomaticRelation(world, '616', '276', 70);
  const result = proposeDiplomaticAgreement(world, '616', '276', 'alliance', '2025-01');
  assert.equal(result.accepted, true);
  assert.deepEqual(world.countries['616'].diplomacy.alliances, ['276']);
  assert.deepEqual(world.countries['276'].diplomacy.alliances, ['616']);
  assert.equal(getDiplomaticStatus(world, '276', '616').agreements.length, 1);
});

test('summits, aid and sanctions produce persistent diplomatic consequences', () => {
  const world = makeWorld();
  assert.equal(holdInternationalSummit(world, '616', '276', '2025-01').accepted, true);
  world.countries['616'].economy.fiscal.debtStock = 1_000_000_000;
  world.countries['276'].economy.fiscal.debtStock = 500_000_000;
  assert.equal(sendForeignAid(world, '616', '276', 50_000_000, '2025-01').accepted, true);
  assert.equal(world.countries['616'].diplomacy.aidGivenUsd, 50_000_000);
  assert.equal(world.countries['616'].economy.fiscal.debtStock, 1_050_000_000);
  assert.equal(world.countries['276'].economy.fiscal.debtStock, 450_000_000);
  assert.equal(imposeSanctions(world, '616', '276', '2025-01').accepted, true);
  assert.equal(getDiplomaticStatus(world, '616', '276').sanctions.tradeRestrictionPct, 20);
  assert.equal(liftSanctions(world, '616', '276', '2025-02').accepted, true);
  assert.equal(getDiplomaticStatus(world, '616', '276').sanctions, null);
  assert.equal(world.diplomacy.history.length, 5);
});

test('foreign aid requires a known revenue baseline and peace requires hostile relations', () => {
  const world = makeWorld();
  world.countries['616'].economy.fiscal.monthlyRevenue = null;
  assert.equal(sendForeignAid(world, '616', '276', 1_000_000, '2025-01').accepted, false);
  assert.equal(proposeDiplomaticAgreement(world, '616', '276', 'peace', '2025-01').accepted, false);
  setDiplomaticRelation(world, '616', '276', -45);
  assert.equal(proposeDiplomaticAgreement(world, '616', '276', 'peace', '2025-01').accepted, true);
});

test('monthly relations evolve deterministically with embassy and agreements', () => {
  const world = makeWorld();
  setDiplomaticRelation(world, '616', '276', 20);
  establishEmbassy(world, '616', '276', '2025-01');
  const before = world.countries['616'].diplomacy.relations['276'];
  advanceDiplomacy(world, '2025-02');
  const after = world.countries['616'].diplomacy.relations['276'];
  assert.ok(after > before);
  assert.equal(after, world.countries['276'].diplomacy.relations['616']);
  assert.equal(world.diplomacy.lastUpdatedMonth, '2025-02');
});

test('trade agreements lower modeled tariffs and sanctions reduce trade flows', () => {
  const world = makeWorld();
  const poland = world.countries['616'];
  const germany = world.countries['276'];
  for (const country of [poland, germany]) {
    country.economy.gdp = 1_000_000;
    country.trade.gdpAnchor = 1_000_000;
    country.trade.merchandiseExports = 120_000;
    country.trade.merchandiseImports = 120_000;
  }
  germany.trade.tariffRatePct = 10;
  advanceWorldTrade(world, '2025-01');
  const standardImports = germany.trade.monthlyImports;
  world.diplomacy.agreements.push({ key: '276:616', countryIds: ['616', '276'], type: 'trade', status: 'active' });
  advanceWorldTrade(world, '2025-02');
  const agreementImports = germany.trade.monthlyImports;
  assert.ok(agreementImports > standardImports);
  world.diplomacy.sanctions.push({ key: '276:616', countryIds: ['616', '276'], status: 'active', tradeRestrictionPct: 20 });
  advanceWorldTrade(world, '2025-03');
  assert.ok(germany.trade.monthlyImports < agreementImports);
});

test('organizations use relationship-based invitations and influence reflects diplomacy', () => {
  const world = makeWorld();
  const founded = createInternationalOrganization(world, '616', 'Baltic Development Forum', '2025-01');
  assert.equal(founded.accepted, true);
  assert.equal(inviteOrganizationMember(world, founded.organization.id, '616', '276', '2025-01').accepted, false);
  setDiplomaticRelation(world, '616', '276', 50);
  assert.equal(inviteOrganizationMember(world, founded.organization.id, '616', '276', '2025-02').accepted, true);
  assert.deepEqual(founded.organization.memberIds, ['616', '276']);
  assert.equal(getSphereOfInfluence(world, '616')[0].countryId, '276');
});
