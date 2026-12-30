import {
  PRODUCT_DEFS, PRODUCT_BY_ID, PRODUCT_SHARE_FALLBACK, CENTRAL_BANK_BY_ID,
  ISO3_TO_CENTRAL_BANK, CURRENCY_BY_ISO3, INVESTMENT_TYPE_BY_ID, INVESTMENT_TYPES,
  TRADE_DELIVERY_SCHEDULES, TRADE_PAYMENT_TERMS
} from './statecraft-data.js?v=1';
import {
  clamp, round, seeded, hash32, pickFrom, parseMonth, monthIndex, addMonths, currentMonth,
  resolveCountry, countryName, countryIso3, countryRegion, findCountryIdByIso3, getCountryProfile
} from './statecraft-utils.js?v=2';
import { calculateMonthlyBudget, chargeTreasury } from './economy.js?v=15';
import { ensureStatecraft, ensureExpansionState, getAuthority, pushMinisterDecision, createProposal, nextExpansionId } from './statecraft-governance.js?v=3';
import { getDiplomaticStatus } from './diplomacy.js?v=14';

/* ------------------------------------------------------------------ */
/* Public energy reference anchors. Broad, rounded public estimates;   */
/* only used for display, never as field-level operational data.       */
/* ------------------------------------------------------------------ */
export const ENERGY_RESERVES = Object.freeze({
  SAU: { oilBb: 267, gasTcm: 9.4, note: 'Broad publicly reported estimates (OPEC/EIA-style rounded ranges).' },
  VEN: { oilBb: 303, gasTcm: 6.3, note: 'Broad publicly reported estimates; heavy-oil classification affects recoverability.' },
  IRN: { oilBb: 209, gasTcm: 33.9, note: 'Broad publicly reported estimates.' },
  IRQ: { oilBb: 145, gasTcm: 3.7, note: 'Broad publicly reported estimates.' },
  KWT: { oilBb: 102, gasTcm: 1.8, note: 'Broad publicly reported estimates.' },
  ARE: { oilBb: 98, gasTcm: 5.9, note: 'Broad publicly reported estimates.' },
  RUS: { oilBb: 80, gasTcm: 37.4, note: 'Broad publicly reported estimates.' },
  LBY: { oilBb: 48, gasTcm: 1.5, note: 'Broad publicly reported estimates.' },
  NGA: { oilBb: 37, gasTcm: 5.8, note: 'Broad publicly reported estimates.' },
  KAZ: { oilBb: 30, gasTcm: 2.4, note: 'Broad publicly reported estimates.' },
  QAT: { oilBb: 25, gasTcm: 24.7, note: 'Broad publicly reported estimates.' },
  USA: { oilBb: 45, gasTcm: 12.9, note: 'Broad publicly reported estimates; tight-oil share is significant.' },
  CAN: { oilBb: 163, gasTcm: 2.2, note: 'Broad publicly reported estimates; oil-sands share is significant.' },
  CHN: { oilBb: 26, gasTcm: 6.1, note: 'Broad publicly reported estimates.' },
  BRA: { oilBb: 15, gasTcm: 0.5, note: 'Broad publicly reported estimates; offshore pre-salt share is significant.' },
  DZA: { oilBb: 12, gasTcm: 4.5, note: 'Broad publicly reported estimates.' },
  AUS: { oilBb: 2.4, gasTcm: 3.3, note: 'Broad publicly reported estimates.' },
  NOR: { oilBb: 8.1, gasTcm: 1.6, note: 'Broad publicly reported estimates.' },
  MEX: { oilBb: 6.0, gasTcm: 0.3, note: 'Broad publicly reported estimates.' },
  AZE: { oilBb: 7.0, gasTcm: 2.1, note: 'Broad publicly reported estimates.' },
  TKM: { oilBb: 0.6, gasTcm: 13.6, note: 'Broad publicly reported estimates.' }
});

export const ENERGY_PROGRAMS = Object.freeze([
  {
    id: 'renewable-buildout', name: 'Renewable build-out', icon: 'power',
    description: 'Scale utility solar, wind and hydro capacity to cut fuel imports over the medium term.',
    costShareGdp: 0.01, months: 24, mixShift: { solar: 2.2, wind: 1.6, hydro: 0.4 },
    capacityPct: 3, efficiencyPct: 0, importReliefPct: 2, approval: 1.2, riskNote: 'Medium delivery risk; grid integration is the binding constraint.'
  },
  {
    id: 'grid-modernization', name: 'Grid modernisation', icon: 'infrastructure',
    description: 'Reduce transmission losses and blackout risk with grid and substation upgrades.',
    costShareGdp: 0.006, months: 18, mixShift: {},
    capacityPct: 4, efficiencyPct: 2, importReliefPct: 1, approval: 1, riskNote: 'Low political risk; procurement capacity determines pace.'
  },
  {
    id: 'efficiency-drive', name: 'National efficiency drive', icon: 'technology',
    description: 'Appliance standards, industrial audits and building retrofits that lower energy intensity.',
    costShareGdp: 0.003, months: 12, mixShift: {},
    capacityPct: 0, efficiencyPct: 4, importReliefPct: 2.5, approval: 1.1, riskNote: 'Low cost; results are gradual.'
  },
  {
    id: 'nuclear-expansion', name: 'Nuclear capacity programme', icon: 'power',
    description: 'Long-lead baseload build with strict safety oversight. Requires sustained governance capacity.',
    costShareGdp: 0.018, months: 48, mixShift: { nuclear: 2.2 },
    capacityPct: 4, efficiencyPct: 0, importReliefPct: 3, approval: -1.2, riskNote: 'High cost and long lead time; safety regulation must remain independent.'
  },
  {
    id: 'storage-buildout', name: 'Storage & flexibility', icon: 'power',
    description: 'Grid-scale storage and demand response to integrate variable renewables.',
    costShareGdp: 0.005, months: 18, mixShift: { solar: 0.8, wind: 0.8, hydro: 0.2 },
    capacityPct: 2, efficiencyPct: 0.5, importReliefPct: 1.5, approval: 0.6, riskNote: 'Moderate cost; complements renewable expansion.'
  },
  {
    id: 'supplier-diversification', name: 'Supplier diversification', icon: 'trade',
    description: 'Diversify import terminals, interconnectors and supplier contracts to reduce single-source exposure.',
    costShareGdp: 0.004, months: 12, mixShift: {},
    capacityPct: 1, efficiencyPct: 0.3, importReliefPct: 7, approval: 1, riskNote: 'Diplomatic trade-offs with incumbent suppliers.'
  }
]);

export const ENERGY_PROGRAM_BY_ID = Object.freeze(Object.fromEntries(ENERGY_PROGRAMS.map((p) => [p.id, p])));

export const ENERGY_ACTIONS = Object.freeze([
  { id: 'release-reserves', name: 'Release strategic reserves', description: 'Draw down strategic stocks to calm supply stress.', costShareGdp: 0, icon: 'energy' },
  { id: 'build-reserves', name: 'Build strategic reserves', description: 'Buy and store additional fuel stocks.', costShareGdp: 0.0006, icon: 'energy' },
  { id: 'emergency-imports', name: 'Emergency import package', description: 'Short-term costly imports to cover a shortage.', costShareGdp: 0.004, icon: 'trade' },
  { id: 'efficiency-campaign', name: 'Emergency efficiency campaign', description: 'Public conservation and demand-reduction measures.', costShareGdp: 0.001, icon: 'technology' }
]);

const ENERGY_ACTION_BY_ID = Object.freeze(Object.fromEntries(ENERGY_ACTIONS.map((a) => [a.id, a])));

const ENERGY_POLICY_OPTIONS = Object.freeze({
  efficiencyStandard: ['relaxed', 'standard', 'strict'],
  diversification: ['market', 'diversify', 'regional']
});

const SCHEDULE_MONTHS = Object.freeze({ monthly: 1, quarterly: 3, annual: 12 });

function creditTreasury(country, amount) {
  if (!country || !country.economy || !Number.isFinite(amount) || amount <= 0) return 0;
  const fiscal = country.economy.fiscal;
  if (!fiscal) return 0;
  let credited = amount;
  if (Number.isFinite(fiscal.treasuryStock)) {
    fiscal.treasuryStock += amount;
    fiscal.cumulativeBalance += amount;
  } else if (Number.isFinite(fiscal.debtStock)) {
    const reduced = Math.min(fiscal.debtStock, amount);
    fiscal.debtStock -= reduced;
    fiscal.cumulativeBalance += reduced;
    credited = reduced;
    const rest = amount - reduced;
    if (rest > 0 && Number.isFinite(fiscal.treasuryStock)) { fiscal.treasuryStock += rest; fiscal.cumulativeBalance += rest; }
  } else {
    return 0;
  }
  return credited;
}

function bumpGrowth(country, delta) {
  if (!country?.economy || !Number.isFinite(country.economy.growth)) return;
  country.economy.growth = clamp(round(country.economy.growth + delta, 3), -30, 30);
}

function bumpInflation(country, delta) {
  if (!country?.economy || !Number.isFinite(country.economy.inflation)) return;
  country.economy.inflation = clamp(round(country.economy.inflation + delta, 3), 0.1, 120);
}

function pushHistory(list, entry, cap = 30) {
  list.unshift(entry);
  if (list.length > cap) list.length = cap;
}

/* ------------------------------------------------------------------ */
/* Central banks                                                       */
/* ------------------------------------------------------------------ */

function defaultBankInflation(def, bankId) {
  return round(clamp(def.inflationTarget + seeded(`${bankId}|inflation`, -0.4, 1.6), 0.2, 70), 2);
}

function buildSeededBank(world, def) {
  const memberIds = [];
  for (const iso of def.membersIso3 || []) {
    const id = findCountryIdByIso3(world, iso);
    if (id != null && !memberIds.includes(String(id))) memberIds.push(String(id));
  }
  return {
    id: def.id,
    name: def.name,
    shortName: def.shortName,
    currencyCode: def.currencyCode,
    currencyName: def.currencyName,
    headquarters: def.headquarters,
    membersIso3: [...(def.membersIso3 || [])],
    memberIds,
    countryId: memberIds.length === 1 ? memberIds[0] : null,
    chair: def.chair,
    structure: def.structure,
    decisionBody: def.decisionBody,
    policyRate: def.policyRate,
    inflationTarget: def.inflationTarget,
    independence: def.independence,
    mandate: def.mandate,
    reservesUsd: def.reservesUsd,
    balanceSheetUsdBn: def.balanceSheetUsdBn,
    credibility: def.credibility,
    inflationRate: defaultBankInflation(def, def.id),
    policyStance: 'neutral',
    seeded: true,
    isFallback: false,
    reviewRequests: [],
    history: [],
    lastDecisionMonth: null,
    lastUpdatedMonth: null
  };
}

function buildFallbackBank(world, country) {
  const id = `cb-${country.id}`;
  const iso = countryIso3(country);
  const profile = getCountryProfile(country);
  const currency = CURRENCY_BY_ISO3[iso] || [`${(iso || 'LOC').slice(0, 3)}X`, `${countryName(country)} currency`];
  const inflation = Number.isFinite(country.economy?.inflation) ? country.economy.inflation : round(clamp(4 + seeded(`${id}|inf`, -1.5, 5), 0.5, 60), 2);
  const target = profile.highIncome ? 2 : profile.lowerMiddle ? 3 : 5;
  const gdp = Math.max(0, Number(country.economy?.gdp) || 0);
  const independence = Math.round(clamp(34 + profile.judicialIndependence * 0.45 + (profile.highIncome ? 12 : 0) - (profile.lowIncome ? 8 : 0), 18, 86));
  const policyRate = round(clamp(inflation + 1.5 + seeded(`${id}|rate`, -1.5, 2), 0, 55), 2);
  return {
    id,
    name: `Central Bank of ${countryName(country)}`,
    shortName: `${iso || country.id} CB`,
    currencyCode: currency[0],
    currencyName: currency[1],
    headquarters: country.identity?.capital || countryName(country),
    membersIso3: iso ? [iso] : [],
    memberIds: [String(country.id)],
    countryId: String(country.id),
    chair: 'Governor',
    structure: 'Board and Monetary Policy Committee',
    decisionBody: 'Monetary Policy Committee',
    policyRate,
    inflationTarget: target,
    independence,
    mandate: 'Price stability and financial stability',
    reservesUsd: round(gdp * 0.06, 0),
    balanceSheetUsdBn: round(gdp * 0.32 / 1e9, 1),
    credibility: Math.round(clamp(42 + independence * 0.35 - Math.abs(inflation - target) * 1.2, 15, 88)),
    inflationRate: round(inflation, 2),
    policyStance: 'neutral',
    seeded: false,
    isFallback: true,
    reviewRequests: [],
    history: [],
    lastDecisionMonth: null,
    lastUpdatedMonth: null
  };
}

export function ensureCentralBanks(world) {
  const expansion = ensureExpansionState(world);
  for (const def of Object.values(CENTRAL_BANK_BY_ID)) {
    if (!expansion.centralBanks[def.id]) {
      expansion.centralBanks[def.id] = buildSeededBank(world, def);
    } else {
      const bank = expansion.centralBanks[def.id];
      bank.membersIso3 ||= [...(def.membersIso3 || [])];
      if (!Array.isArray(bank.history)) bank.history = [];
      if (!Array.isArray(bank.reviewRequests)) bank.reviewRequests = [];
      if (!Array.isArray(bank.memberIds)) bank.memberIds = [];
      for (const iso of bank.membersIso3) {
        const id = findCountryIdByIso3(world, iso);
        if (id != null && !bank.memberIds.includes(String(id))) bank.memberIds.push(String(id));
      }
    }
  }
  return expansion.centralBanks;
}

export function getCentralBank(world, bankId) {
  const banks = ensureCentralBanks(world);
  return banks[bankId] || null;
}

export function getCentralBankForCountry(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const banks = ensureCentralBanks(world);
  const iso = countryIso3(country);
  let bank = iso ? banks[ISO3_TO_CENTRAL_BANK[iso]] : null;
  if (!bank) {
    const id = `cb-${country.id}`;
    if (!banks[id]) banks[id] = buildFallbackBank(world, country);
    bank = banks[id];
  }
  if (!bank.memberIds.includes(String(country.id))) bank.memberIds.push(String(country.id));
  if (iso && !bank.membersIso3.includes(iso)) bank.membersIso3.push(iso);
  const state = ensureStatecraft(world, country);
  if (state) {
    state.finance ||= {};
    state.finance.centralBankId = bank.id;
    state.finance.currencyCode ||= bank.currencyCode;
    state.finance.currencyName ||= bank.currencyName;
  }
  return bank;
}

export function getCentralBankMembers(world, bank) {
  if (!bank) return [];
  const ids = new Set(bank.memberIds || []);
  for (const iso of bank.membersIso3 || []) {
    const id = findCountryIdByIso3(world, iso);
    if (id != null) ids.add(String(id));
  }
  return [...ids].map((id) => resolveCountry(world, id)).filter(Boolean);
}

export function getCentralBankOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureStatecraft(world, country);
  const bank = getCentralBankForCountry(world, country);
  const members = getCentralBankMembers(world, bank);
  const inflation = Number.isFinite(country.economy?.inflation) ? country.economy.inflation : bank.inflationRate;
  const growth = Number.isFinite(country.economy?.growth) ? country.economy.growth : 2;
  const realRate = round(bank.policyRate - inflation, 2);
  const neutralRate = round(bank.inflationTarget + 1.2, 2);
  const gap = inflation - bank.inflationTarget;
  const taylorSuggested = round(clamp(bank.inflationTarget + 1.2 + gap * 1.4 + (growth - 3) * 0.4, 0, 55), 2);
  const authority = getAuthority(world, country);
  const canDirect = Boolean(authority.canDirectCentralBank) || bank.independence < 35;
  const stance = realRate >= 2.2 ? 'restrictive' : realRate <= 0.2 ? 'accommodative' : 'neutral';
  return {
    countryId: String(country.id),
    bank,
    members: members.map((c) => ({ id: String(c.id), name: countryName(c), iso3: countryIso3(c) })),
    shared: members.length > 1,
    inflation: round(inflation, 2),
    growth: round(growth, 2),
    target: bank.inflationTarget,
    realRate,
    neutralRate,
    gap: round(gap, 2),
    taylorSuggested,
    stance,
    canDirect,
    independence: bank.independence,
    credibility: Math.round(bank.credibility),
    policyRate: bank.policyRate,
    reservesUsd: bank.reservesUsd,
    balanceSheetUsdBn: bank.balanceSheetUsdBn,
    history: bank.history.slice(-12),
    reviewPending: (bank.reviewRequests || []).some((r) => r.countryId === String(country.id) && !r.resolvedMonth),
    finance: state.finance,
    note: canDirect
      ? 'The government has legal or practical influence over monetary policy; direct changes carry credibility costs.'
      : 'The central bank sets rates independently. The government may request a review, which the bank answers on its own terms.'
  };
}

function recordBankDecision(bank, month, action, previousRate, newRate, source, note = '') {
  bank.history ||= [];
  bank.history.push({
    month, action, previousRate: round(previousRate, 2), newRate: round(newRate, 2),
    source, note, independence: bank.independence
  });
  if (bank.history.length > 24) bank.history = bank.history.slice(-24);
  bank.lastDecisionMonth = month;
  bank.policyStance = newRate - bank.inflationTarget > 2 ? 'restrictive' : newRate - bank.inflationTarget < 0.2 ? 'accommodative' : 'neutral';
}

export function decideCentralBankPolicy(world, countryOrId, action, value = null, month = null, opts = {}) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const bank = getCentralBankForCountry(world, country);
  const now = month || currentMonth(world);
  const authority = getAuthority(world, country);
  const previous = bank.policyRate;
  let target = previous;
  const act = String(action || 'hold');
  if (act === 'set-rate') target = Number(value);
  else if (act === 'adjust') target = previous + Number(value || 0);
  else if (act === 'tighten') target = previous + 0.5;
  else if (act === 'ease') target = previous - 0.5;
  else if (act === 'hold') target = previous;
  else return { ok: false, reason: 'Unknown monetary policy action.' };
  if (!Number.isFinite(target)) return { ok: false, reason: 'Policy rate must be a finite number.' };
  target = round(clamp(target, 0, 60), 2);
  const direct = act !== 'hold' && Math.abs(target - previous) > 0.001;
  const canDirect = Boolean(authority.canDirectCentralBank) || bank.independence < 35;
  if (direct && !canDirect && !opts.force) {
    return {
      ok: false,
      reason: `The ${bank.shortName} is independent (independence ${Math.round(bank.independence)}/100). Request a policy review instead; direct instructions would violate its mandate.`,
      requiresReview: true,
      bank
    };
  }
  const credibilityBefore = bank.credibility;
  if (direct) {
    const gapMove = target - previous;
    if (!authority.canDirectCentralBank && bank.independence >= 20) {
      bank.credibility = clamp(round(bank.credibility - Math.min(8, 1.5 + Math.abs(gapMove) * 0.9), 2), 5, 98);
    } else if (authority.canDirectCentralBank && bank.independence >= 55) {
      bank.credibility = clamp(round(bank.credibility - Math.min(6, 1 + Math.abs(gapMove) * 0.7), 2), 5, 98);
    }
    bank.policyRate = target;
    recordBankDecision(bank, now, act === 'set-rate' ? 'set' : act, previous, target, opts.source || 'government', opts.note || '');
  } else {
    recordBankDecision(bank, now, 'hold', previous, previous, opts.source || 'government', 'Rate held.');
  }
  const state = ensureStatecraft(world, country);
  const finance = state.finance || (state.finance = {});
  pushHistory(finance.monetaryHistory || (finance.monetaryHistory = []), {
    month: now, action: act, previousRate: previous, newRate: target,
    source: opts.source || 'government', credibilityDelta: round(bank.credibility - credibilityBefore, 2)
  }, 24);
  return {
    ok: true,
    bank,
    previousRate: previous,
    policyRate: bank.policyRate,
    credibilityDelta: round(bank.credibility - credibilityBefore, 2),
    message: direct
      ? `${bank.shortName} policy rate moved from ${previous}% to ${bank.policyRate}%.`
      : `${bank.shortName} held its policy rate at ${bank.policyRate}%.`
  };
}

export function requestCentralBankReview(world, countryOrId, note = '', month = null) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const bank = getCentralBankForCountry(world, country);
  const now = month || currentMonth(world);
  bank.reviewRequests ||= [];
  if (bank.reviewRequests.some((r) => r.countryId === String(country.id) && !r.resolvedMonth)) {
    return { ok: false, reason: 'A review request is already pending with the central bank.' };
  }
  bank.reviewRequests.push({ countryId: String(country.id), month: now, note: String(note || '').slice(0, 240), resolvedMonth: null });
  if (bank.reviewRequests.length > 12) bank.reviewRequests = bank.reviewRequests.slice(-12);
  const state = ensureStatecraft(world, country);
  pushHistory(state.finance?.monetaryHistory || (state.finance.monetaryHistory = []), {
    month: now, action: 'review-request', source: 'government', note: String(note || '').slice(0, 160)
  }, 24);
  return {
    ok: true,
    bank,
    reviewRequests: bank.reviewRequests.length,
    message: `Review request submitted to the ${bank.shortName}. The bank will answer through its decision body.`
  };
}

function bankPolicyImpulse(bank, country) {
  const inflation = Number.isFinite(country.economy?.inflation) ? country.economy.inflation : bank.inflationRate;
  const growth = Number.isFinite(country.economy?.growth) ? country.economy.growth : 2;
  const realRate = bank.policyRate - inflation;
  const neutralReal = 1.2 + Math.max(0, growth - 3) * 0.15;
  const gap = realRate - neutralReal;
  const disinflationImpulse = round(-clamp(gap * 0.12 + (inflation - bank.inflationTarget) * 0.035, -0.55, 0.55), 3);
  const growthImpulse = round(-clamp(gap * 0.16, -0.85, 0.85) + (bank.credibility - 60) * 0.004, 3);
  return { inflation, growth, realRate: round(realRate, 2), disinflationImpulse, growthImpulse };
}

function autoDecideBank(world, bank, month) {
  const members = getCentralBankMembers(world, bank);
  if (!members.length) return;
  const avgInflation = members.reduce((sum, c) => sum + (Number.isFinite(c.economy?.inflation) ? c.economy.inflation : bank.inflationRate), 0) / members.length;
  const avgGrowth = members.reduce((sum, c) => sum + (Number.isFinite(c.economy?.growth) ? c.economy.growth : 2), 0) / members.length;
  const gap = avgInflation - bank.inflationTarget;
  const desired = clamp(bank.inflationTarget + 1.2 + gap * 1.35 + (avgGrowth - 3) * 0.45, 0, 55);
  const reviewWeights = new Map();
  let outstanding = 0;
  for (const request of bank.reviewRequests || []) {
    if (request.resolvedMonth) continue;
    outstanding += 1;
    const weight = (100 - bank.independence) / 100;
    const member = members.find((c) => String(c.id) === request.countryId);
    if (member && member.economy) {
      const memberGap = (member.economy.inflation ?? avgInflation) - bank.inflationTarget;
      const preferred = clamp(bank.policyRate - (memberGap > 0.5 ? 0.5 : -0.5), 0, 55);
      reviewWeights.set(request.countryId, preferred);
    }
  }
  let target = desired;
  let influenced = false;
  for (const preferred of reviewWeights.values()) {
    if (bank.independence < 70) {
      target = target * (1 - (1 - bank.independence / 100) * 0.35) + preferred * ((1 - bank.independence / 100) * 0.35);
      influenced = true;
    }
  }
  if (!influenced && Math.abs(desired - bank.policyRate) < 0.2) {
    for (const request of bank.reviewRequests || []) if (!request.resolvedMonth) request.resolvedMonth = month;
    return;
  }
  const step = clamp(target - bank.policyRate, -0.75, 0.75);
  const previous = bank.policyRate;
  if (Math.abs(step) >= 0.05) {
    bank.policyRate = round(clamp(previous + step, 0, 55), 2);
    recordBankDecision(bank, month, step > 0 ? 'tighten' : 'ease', previous, bank.policyRate, influenced ? 'review-response' : 'automatic', influenced ? 'Reviewed government request within mandate.' : 'Policy rule adjustment.');
    if (influenced) bank.credibility = clamp(round(bank.credibility - (1 - bank.independence / 100) * 1.4, 2), 5, 98);
  } else {
    recordBankDecision(bank, month, 'hold', previous, previous, 'automatic', 'Policy rule hold.');
  }
  for (const request of bank.reviewRequests || []) {
    if (!request.resolvedMonth) {
      request.resolvedMonth = month;
      request.response = influenced
        ? `The ${bank.shortName} partially accommodated the request within its mandate.`
        : `The ${bank.shortName} reviewed the request and kept its rules-based stance.`;
    }
  }
  bank.credibility = clamp(round(bank.credibility + (60 + bank.independence * 0.32 - bank.credibility) * 0.04, 2), 5, 98);
}

export function advanceCentralBanks(world, month, opts = {}) {
  const banks = ensureCentralBanks(world);
  const playerId = opts.playerCountryId != null ? String(opts.playerCountryId) : null;
  const skipAutoFor = new Set(opts.controlledBankIds || []);
  for (const bank of Object.values(banks)) {
    const members = getCentralBankMembers(world, bank);
    if (!members.length) continue;
    let sumInflation = 0;
    let sumGrowth = 0;
    for (const country of members) {
      const impulse = bankPolicyImpulse(bank, country);
      const bankInflation = Number.isFinite(country.economy.inflation) ? country.economy.inflation : bank.inflationRate;
      bumpInflation(country, impulse.disinflationImpulse * 0.32);
      bumpGrowth(country, impulse.growthImpulse * 0.22);
      if (country.statecraft) {
        const state = ensureStatecraft(world, country);
        const finance = state.finance || (state.finance = {});
        const tradeBalance = Number.isFinite(country.trade?.monthlyBalance) ? country.trade.monthlyBalance : 0;
        const gdp = Math.max(1, Number(country.economy.gdp) || 1);
        const flow = clamp(tradeBalance / gdp * 100 * 0.4, -8, 8);
        finance.exchangeRateIndex = clamp(round((finance.exchangeRateIndex ?? 100) + (finance.exchangeRateIndex == null ? 0 : flow - Math.max(0, bankInflation - bank.inflationTarget) * 0.2), 2), 25, 400);
        if (finance.exchangeRateIndex == null) finance.exchangeRateIndex = 100;
        finance.creditGrowthPct = round(clamp(6 - (bank.policyRate - bank.inflationTarget) * 0.35 + bank.credibility * 0.03, -4, 22), 2);
        finance.lendingRatePct = round(bank.policyRate + 2.4 + (100 - bank.credibility) * 0.035, 2);
        finance.policyRate = bank.policyRate;
        finance.inflationTarget = bank.inflationTarget;
        finance.centralBankCredibility = Math.round(bank.credibility);
        finance.financialStabilityIndex = Math.round(clamp(52 + bank.credibility * 0.28 - Math.abs(bankInflation - bank.inflationTarget) * 1.1 + (100 - bank.independence) * 0.04, 10, 96));
        finance.monetaryGrowthImpulsePct = impulse.growthImpulse;
        finance.monetaryInflationImpulsePct = impulse.disinflationImpulse;
        finance.lastUpdatedMonth = month;
      }
      sumInflation += bankInflation;
      sumGrowth += Number.isFinite(country.economy.growth) ? country.economy.growth : 2;
    }
    bank.inflationRate = round(sumInflation / members.length, 2);
    bank.lastUpdatedMonth = month;
    const playerInBank = playerId && members.some((c) => String(c.id) === playerId);
    const isAuto = bank.seeded || bank.isFallback;
    const shouldAuto = isAuto && !skipAutoFor.has(bank.id) && (!playerInBank || bank.independence >= 60 || opts.autoAllBanks);
    if (shouldAuto) {
      const last = bank.lastDecisionMonth;
      if (!last || monthIndex(month) > monthIndex(last)) autoDecideBank(world, bank, month);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Energy state                                                        */
/* ------------------------------------------------------------------ */

export function computeEnergyBase(country, profile) {
  const pop = Math.max(0, profile.population || Number(country.population?.total) || 0);
  const perCapitaKwh = profile.highIncome ? 9000 : profile.lowerMiddle ? 2800 : 700;
  let generationTwh = pop > 0 ? (pop * perCapitaKwh) / 1e9 : Math.max(20, (profile.gdp || 1e11) / 35000 * perCapitaKwh / 1e9);
  generationTwh = round(clamp(generationTwh, 3, 20000), 1);
  const mix = { ...profile.energyMix };
  const renewableSharePct = round((mix.hydro || 0) + (mix.solar || 0) + (mix.wind || 0) + (mix.other || 0), 1);
  const lowCarbonSharePct = round(renewableSharePct + (mix.nuclear || 0), 1);
  const importDependencyPct = round(clamp(profile.energyDependency, 5, 98), 1);
  const capacityFactor = clamp(0.36 + lowCarbonSharePct / 100 * 0.18, 0.32, 0.62);
  const capacityGw = round(generationTwh / (8.76 * capacityFactor), 1);
  const avgFossilShare = (mix.oil || 0) + (mix.gas || 0) + (mix.coal || 0);
  const retailPriceIndex = round(100 + (importDependencyPct - 35) * 0.34 + avgFossilShare * 0.14 + seeded(`${country.id}|energy-price`, -7, 9), 1);
  const strategicReserveDays = Math.round(clamp((profile.energyExports ? 66 : importDependencyPct > 55 ? 34 : 54) + seeded(`${country.id}|reserve`, -8, 14), 10, 140));
  return {
    generationTwh, capacityGw, mix, renewableSharePct, lowCarbonSharePct, importDependencyPct,
    capacityFactor, retailPriceIndex, strategicReserveDays, avgFossilShare
  };
}

function createEnergyState(country, profile) {
  const base = computeEnergyBase(country, profile);
  const reserveSeed = ENERGY_RESERVES[profile.iso3] || null;
  return {
    mix: base.mix,
    baseGenerationTwh: base.generationTwh,
    generationTwh: base.generationTwh,
    consumptionTwh: base.generationTwh,
    capacityGw: base.capacityGw,
    capacityBonusPct: 0,
    efficiencyBonusPct: 0,
    efficiencyExtraPct: 0,
    renewableSharePct: base.renewableSharePct,
    lowCarbonSharePct: base.lowCarbonSharePct,
    importDependencyPct: base.importDependencyPct,
    exportSharePct: profile.energyExports ? round(seeded(`${country.id}|exp`, 18, 42), 1) : round(seeded(`${country.id}|exp`, 0, 4), 1),
    retailPriceIndex: base.retailPriceIndex,
    strategicReserveDays: base.strategicReserveDays,
    strategicReserveTargetDays: base.strategicReserveDays,
    reserves: reserveSeed ? { oilBb: reserveSeed.oilBb ?? null, gasTcm: reserveSeed.gasTcm ?? null, note: reserveSeed.note } : { oilBb: null, gasTcm: null, note: 'No country-level public reserve estimate included in this scenario dataset; modelled supply security uses import and mix indicators.' },
    policies: {
      efficiencyStandard: 'standard',
      diversification: profile.energyExports ? 'market' : 'diversify',
      renewableTargetPct: round(clamp(base.renewableSharePct + 10 + seeded(`${country.id}|rentarget`, -3, 8), 10, 85), 1)
    },
    programs: [],
    shortageRisk: 35,
    supplySecurityIndex: 55,
    emergencyImportMonths: 0,
    history: [],
    lastUpdatedMonth: null
  };
}

export function ensureEnergyState(world, country) {
  const state = ensureStatecraft(world, country);
  if (!state) return null;
  const profile = getCountryProfile(country);
  if (!state.energy || typeof state.energy !== 'object' || !Number.isFinite(state.energy.baseGenerationTwh)) {
    const existing = state.energy && typeof state.energy === 'object' ? state.energy : {};
    const fresh = createEnergyState(country, profile);
    state.energy = {
      ...fresh,
      ...(Array.isArray(existing.projects) ? { projects: existing.projects } : {}),
      ...(Array.isArray(existing.history) ? { history: existing.history } : {}),
      ...(existing.lastUpdatedMonth ? { lastUpdatedMonth: existing.lastUpdatedMonth } : {}),
      ...(existing.policies && typeof existing.policies === 'object' ? { policies: { ...fresh.policies, ...existing.policies } } : {})
    };
  }
  const energy = state.energy;
  if (!energy.mix) energy.mix = profile.energyMix;
  energy.programs ||= [];
  energy.policies ||= { efficiencyStandard: 'standard', diversification: 'diversify', renewableTargetPct: 35 };
  if (!energy.reserves) energy.reserves = { oilBb: null, gasTcm: null, note: 'Modeled estimate.' };
  energy.history ||= [];
  if (!Number.isFinite(energy.capacityBonusPct)) energy.capacityBonusPct = 0;
  if (!Number.isFinite(energy.efficiencyBonusPct)) energy.efficiencyBonusPct = 0;
  if (!Number.isFinite(energy.efficiencyExtraPct)) energy.efficiencyExtraPct = 0;
  if (!Number.isFinite(energy.strategicReserveDays)) energy.strategicReserveDays = 45;
  if (!Number.isFinite(energy.strategicReserveTargetDays)) energy.strategicReserveTargetDays = 55;
  if (!Number.isFinite(energy.emergencyImportMonths)) energy.emergencyImportMonths = 0;
  normalizeEnergyMetrics(world, country);
  return energy;
}

function normalizeEnergyMetrics(world, country) {
  const state = country.statecraft;
  const energy = state?.energy;
  if (!energy) return;
  const profile = getCountryProfile(country);
  const efficiency = Math.max(0, energy.efficiencyBonusPct + energy.efficiencyExtraPct + (energy.policies.efficiencyStandard === 'strict' ? 2.4 : energy.policies.efficiencyStandard === 'relaxed' ? -2 : 0));
  const mix = energy.mix || profile.energyMix;
  let mixSum = 0;
  for (const key of ['oil', 'gas', 'coal', 'nuclear', 'hydro', 'solar', 'wind', 'other']) mixSum += Math.max(0, Number(mix[key]) || 0);
  if (mixSum > 0) for (const key of Object.keys(mix)) mix[key] = round(Math.max(0, Number(mix[key]) || 0) / mixSum * 100, 1);
  const renewable = round((mix.hydro || 0) + (mix.solar || 0) + (mix.wind || 0) + (mix.other || 0), 1);
  energy.renewableSharePct = renewable;
  energy.lowCarbonSharePct = round(clamp(renewable + (mix.nuclear || 0), 0, 100), 1);
  energy.capacityFactor = clamp(0.36 + energy.lowCarbonSharePct / 100 * 0.18 + (energy.efficiencyBonusPct + energy.efficiencyExtraPct) / 200, 0.3, 0.68);
  energy.generationTwh = round(energy.baseGenerationTwh * (1 + (energy.capacityBonusPct || 0) / 100) * (1 - (energy.shortageRisk > 65 ? 0.04 : 0)), 1);
  energy.capacityGw = round(energy.generationTwh / (8.76 * energy.capacityFactor), 1);
  const exportShare = profile.energyExports ? energy.exportSharePct : Math.min(4, energy.exportSharePct || 1);
  energy.exportSharePct = round(exportShare, 1);
  energy.consumptionTwh = round(Math.max(0.5, energy.generationTwh * (1 - exportShare / 100) + energy.generationTwh * Math.max(0, (energy.importDependencyPct - 40) / 100) * 0.25), 1);
  const diversification = energy.policies.diversification;
  const diversificationRelief = diversification === 'diversify' ? 4 : diversification === 'regional' ? 2.5 : 0;
  const baseImport = profile.energyDependency;
  let importDep = baseImport - (energy.importReliefPct || 0) - diversificationRelief - efficiency * 0.55 - Math.max(0, energy.renewableSharePct - profile.energyMix.hydro) * 0.18;
  if (profile.energyExports) importDep = Math.min(importDep, baseImport);
  if (energy.emergencyImportMonths > 0) importDep += 6;
  energy.importDependencyPct = round(clamp(importDep, 4, 98), 1);
  energy.retailPriceIndex = round(clamp(100 + (energy.importDependencyPct - 35) * 0.34 + ((mix.oil || 0) + (mix.gas || 0) + (mix.coal || 0)) * 0.14 - efficiency * 0.5 + seeded(`${country.id}|energy-price`, -7, 9), 55, 320), 1);
  const fuelMixRisk = ((mix.oil || 0) + (mix.gas || 0)) / 100 * 22;
  energy.shortageRisk = Math.round(clamp(energy.importDependencyPct * 0.48 + fuelMixRisk - energy.strategicReserveDays * 0.22 - efficiency * 0.8 + (energy.emergencyImportMonths > 0 ? -8 : 0), 3, 92));
  energy.supplySecurityIndex = Math.round(clamp(100 - energy.importDependencyPct * 0.6 - energy.shortageRisk * 0.24 + Math.min(30, energy.strategicReserveDays) * 0.35 + energy.lowCarbonSharePct * 0.14 + (energy.exportSharePct > 10 ? 8 : 0), 5, 98));
}

function energyProgramCost(country, program, profile) {
  const gdp = Math.max(0, Number(country.economy?.gdp) || profile.gdp || 0);
  return round(clamp(gdp * program.costShareGdp, 25e6, Math.max(25e6, gdp * 0.035)), 0);
}

export function getEnergyOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureStatecraft(world, country);
  const energy = ensureEnergyState(world, country);
  const profile = getCountryProfile(country);
  const authority = getAuthority(world, country);
  return {
    countryId: String(country.id),
    energy,
    profile: {
      energyExports: Boolean(profile.energyExports),
      baseDependency: profile.energyDependency,
      note: 'Energy balances are modelled scenario estimates anchored to public country profiles. Reserve figures are rounded public estimates where included.'
    },
    programs: energy.programs,
    catalog: ENERGY_PROGRAMS.map((program) => ({
      ...program, costUsd: energyProgramCost(country, program, profile),
      authorityRequired: authority.majorApproval
    })),
    actions: ENERGY_ACTIONS.map((action) => ({ ...action, costUsd: round(Math.max(0, profile.gdp * (action.costShareGdp || 0)), 0) })),
    renewableGapPct: round(energy.policies.renewableTargetPct - energy.renewableSharePct, 1),
    canDirect: true,
    history: energy.history.slice(0, 12),
    lastUpdatedMonth: energy.lastUpdatedMonth
  };
}

export function setEnergyPolicy(world, countryId, key, value, month = null) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const energy = ensureEnergyState(world, country);
  const now = month || currentMonth(world);
  if (key === 'renewableTargetPct') {
    const target = clamp(Number(value), 5, 95);
    if (!Number.isFinite(target)) return { ok: false, reason: 'Invalid renewable target.' };
    energy.policies.renewableTargetPct = round(target, 1);
  } else if (key in ENERGY_POLICY_OPTIONS) {
    if (!ENERGY_POLICY_OPTIONS[key].includes(value)) return { ok: false, reason: 'Invalid policy option.' };
    energy.policies[key] = value;
  } else {
    return { ok: false, reason: 'Unknown energy policy lever.' };
  }
  normalizeEnergyMetrics(world, country);
  pushHistory(energy.history, { month: now, type: 'policy', title: `Energy policy: ${key}`, detail: String(value) }, 20);
  const state = ensureStatecraft(world, country);
  const minister = state.ministries.find((m) => m.ministryId === 'energy');
  pushMinisterDecision(country, minister, { month: now, type: 'policy', title: `Energy policy updated (${key})`, detail: `Set ${key} to ${value}.` });
  return { ok: true, energy, message: `Energy policy updated: ${key} → ${value}.` };
}

export function applyEnergyProgram(world, country, meta, month) {
  if (!country || !meta) return null;
  const energy = ensureEnergyState(world, country);
  const programDef = ENERGY_PROGRAM_BY_ID[meta.programId] || null;
  const def = programDef || {
    id: meta.programId, name: meta.name || 'Energy programme', mixShift: meta.mixShift || {},
    capacityPct: meta.capacityPct || 0, efficiencyPct: meta.efficiencyPct || 0, importReliefPct: meta.importReliefPct || 0,
    months: meta.months || 12
  };
  const active = {
    id: nextExpansionId(world, `energy-${def.id}`),
    programId: def.id,
    name: def.name,
    startedMonth: month || currentMonth(world),
    monthsTotal: Math.max(1, Math.round(def.months || 12)),
    monthsRemaining: Math.max(1, Math.round(def.months || 12)),
    mixShift: { ...(def.mixShift || {}) },
    capacityPct: def.capacityPct || 0,
    efficiencyPct: def.efficiencyPct || 0,
    importReliefPct: def.importReliefPct || 0
  };
  energy.programs.unshift(active);
  if (energy.programs.length > 6) energy.programs.length = 6;
  pushHistory(energy.history, { month: active.startedMonth, type: 'program', title: `${def.name} launched`, detail: `${active.monthsTotal}-month delivery programme.` }, 20);
  return active;
}

export function launchEnergyProgram(world, countryId, programId, month = null) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const program = ENERGY_PROGRAM_BY_ID[programId];
  if (!program) return { ok: false, reason: 'Unknown energy programme.' };
  const state = ensureStatecraft(world, country);
  const profile = getCountryProfile(country);
  const now = month || currentMonth(world);
  const costUsd = energyProgramCost(country, program, profile);
  const activeCount = state.energy?.programs?.length || 0;
  if (activeCount >= 5) return { ok: false, reason: 'Too many energy programmes are already under delivery.' };
  const energy = ensureEnergyState(world, country);
  const analysis = `Current import dependence is ${energy.importDependencyPct}%, renewable share is ${energy.renewableSharePct}% against a ${energy.policies.renewableTargetPct}% target, and supply security scores ${energy.supplySecurityIndex}/100. ${program.riskNote}`;
  const result = createProposal(world, countryId, {
    ministryId: 'energy',
    title: program.name,
    issue: `Energy security and transition: ${program.description}`,
    analysis,
    recommendation: `Approve the ${program.months}-month programme at an estimated cost of ${formatUsdShort(costUsd)}.`,
    costUsd,
    effects: {
      approval: program.approval,
      energyProgram: {
        programId: program.id, name: program.name, months: program.months,
        mixShift: program.mixShift, capacityPct: program.capacityPct,
        efficiencyPct: program.efficiencyPct, importReliefPct: program.importReliefPct
      }
    },
    program: { type: 'energy', id: programId, months: program.months },
    source: 'energy-policy',
    priority: 'high'
  }, now);
  if (!result.ok) return result;
  return { ...result, program, costUsd, message: result.proposal.status === 'delegated' ? `${program.name} launched under delegated authority.` : `${program.name} submitted for decision.` };
}

export function takeEnergyAction(world, countryId, actionId, month = null) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const action = ENERGY_ACTION_BY_ID[actionId];
  if (!action) return { ok: false, reason: 'Unknown energy action.' };
  const energy = ensureEnergyState(world, country);
  const profile = getCountryProfile(country);
  const now = month || currentMonth(world);
  const costUsd = round(Math.max(0, profile.gdp * (action.costShareGdp || 0)), 0);
  if (actionId === 'release-reserves') {
    if (energy.strategicReserveDays < 12) return { ok: false, reason: 'Strategic reserves are too low to release.' };
    energy.strategicReserveDays = Math.max(0, round(energy.strategicReserveDays - 15, 1));
    energy.emergencyImportMonths = Math.max(energy.emergencyImportMonths, 1);
  } else if (actionId === 'build-reserves') {
    if (costUsd > 0) chargeTreasury(country, costUsd);
    energy.strategicReserveDays = Math.min(180, round(energy.strategicReserveDays + 10, 1));
  } else if (actionId === 'emergency-imports') {
    if (costUsd > 0) chargeTreasury(country, costUsd);
    energy.emergencyImportMonths = 2;
    bumpInflation(country, 0.12);
  } else if (actionId === 'efficiency-campaign') {
    if (costUsd > 0) chargeTreasury(country, costUsd);
    energy.efficiencyExtraPct = round(clamp(energy.efficiencyExtraPct + 1.2, 0, 12), 2);
    energy.emergencyImportMonths = Math.max(energy.emergencyImportMonths, 2);
  }
  normalizeEnergyMetrics(world, country);
  pushHistory(energy.history, { month: now, type: 'action', title: action.name, detail: costUsd > 0 ? `Cost ${formatUsdShort(costUsd)}.` : 'No direct fiscal cost.' }, 20);
  const state = ensureStatecraft(world, country);
  pushMinisterDecision(country, state.ministries.find((m) => m.ministryId === 'energy'), {
    month: now, type: 'action', title: action.name, detail: action.description
  });
  return { ok: true, energy, costUsd, message: `${action.name} executed.` };
}

export function advanceEnergyMonth(world, country, month) {
  const state = country.statecraft;
  if (!state?.energy) return;
  const energy = ensureEnergyState(world, country);
  const completed = [];
  for (const program of [...energy.programs]) {
    const monthsTotal = Math.max(1, program.monthsTotal || 12);
    program.monthsRemaining = Math.max(0, (program.monthsRemaining ?? monthsTotal) - 1);
    for (const [fuel, shift] of Object.entries(program.mixShift || {})) {
      energy.mix[fuel] = Math.max(0, (energy.mix[fuel] || 0) + shift / monthsTotal);
    }
    energy.capacityBonusPct = round(clamp(energy.capacityBonusPct + (program.capacityPct || 0) / monthsTotal, 0, 45), 2);
    energy.efficiencyBonusPct = round(clamp(energy.efficiencyBonusPct + (program.efficiencyPct || 0) / monthsTotal, 0, 40), 2);
    energy.importReliefPct = round(clamp((energy.importReliefPct || 0) + (program.importReliefPct || 0) / monthsTotal, 0, 40), 2);
    if (program.monthsRemaining <= 0) {
      completed.push(program);
      energy.programs = energy.programs.filter((p) => p.id !== program.id);
      pushHistory(energy.history, { month, type: 'completion', title: `${program.name} completed`, detail: 'Programme effects are now fully embedded in the energy system.' }, 20);
    }
  }
  if (energy.emergencyImportMonths > 0) energy.emergencyImportMonths = Math.max(0, energy.emergencyImportMonths - 1);
  normalizeEnergyMetrics(world, country);
  const target = energy.policies.renewableTargetPct || 35;
  if (energy.renewableSharePct >= target) {
    country.government.approval = clamp(round((country.government.approval ?? 50) + 0.15, 2), 0, 100);
  } else if (monthIndex(month) % 6 === 0) {
    country.government.approval = clamp(round((country.government.approval ?? 50) - 0.08, 2), 0, 100);
  }
  energy.lastUpdatedMonth = month;
  return { completed };
}

/* ------------------------------------------------------------------ */
/* Production & markets                                                */
/* ------------------------------------------------------------------ */

const SPECIALIZATION_MULT = Object.freeze({
  'crude-oil': 1.35, 'natural-gas': 1.3, coal: 1.3, electricity: 1, 'agricultural-products': 1.45,
  'food-products': 1.35, metals: 1.4, minerals: 1.4, timber: 1.35, chemicals: 1.4,
  'industrial-products': 1.35, vehicles: 1.4, machinery: 1.4, electronics: 1.5,
  pharmaceuticals: 1.4, 'construction-materials': 1.2, 'military-equipment': 1
});

const RESOURCE_PRODUCTS = new Set(['crude-oil', 'natural-gas', 'coal', 'minerals', 'timber', 'metals']);

export function ensureMarkets(world) {
  const expansion = ensureExpansionState(world);
  for (const def of PRODUCT_DEFS) {
    if (!expansion.markets[def.id]) {
      expansion.markets[def.id] = {
        productId: def.id,
        name: def.name,
        category: def.category,
        displayUnit: def.displayUnit,
        quantityScale: def.quantityScale,
        benchmarkPrice: def.pricePerUnit,
        price: def.pricePerUnit,
        priceHistory: [{ month: currentMonth(world), price: def.pricePerUnit }],
        supply: 0,
        demand: 0,
        exportsAvailable: 0,
        importNeed: 0,
        imbalancePct: 0,
        monthlyPriceChangePct: 0,
        countryCount: 0,
        lastUpdatedMonth: null,
        sourceNote: 'Modeled global benchmark based on rounded public commodity price ranges; not live market data.'
      };
    } else {
      const market = expansion.markets[def.id];
      if (!Array.isArray(market.priceHistory)) market.priceHistory = [];
      if (!Number.isFinite(market.price) || market.price <= 0) market.price = def.pricePerUnit;
    }
  }
  return expansion.markets;
}

function marketPrice(world, productId) {
  const markets = ensureMarkets(world);
  return markets[productId]?.price ?? PRODUCT_BY_ID[productId]?.pricePerUnit ?? 1;
}

function computeProductionSectors(world, country, month, profile, options = {}) {
  const state = country.statecraft || null;
  const env = state?.environment || {};
  const energyState = state?.energy || null;
  const productionState = state?.production || null;
  const now = month || currentMonth(world);
  const gdp = Math.max(0, profile.gdp || Number(country.economy?.gdp) || 0);
  const sectors = {};
  if (!(gdp > 0)) return sectors;
  const waterStress = Number.isFinite(env.waterStress) ? env.waterStress : profile.waterStress;
  const pollution = Number.isFinite(env.pollutionIndex) ? env.pollutionIndex : clamp(44 - profile.researchCapacity * 0.2 + (profile.industry - 35) * 0.25, 12, 80);
  const activeEvents = Array.isArray(env.activeEvents) ? env.activeEvents : [];
  const disasterSeverity = activeEvents.reduce((max, ev) => Math.max(max, Number(ev.severity) || 0), 0);
  const disasterPenalty = clamp(disasterSeverity * 0.022, 0, 0.16);
  const energyInfo = energyState || computeEnergyBase(country, profile);
  const electricityShortage = Number.isFinite(energyInfo.shortageRisk) ? energyInfo.shortageRisk : 35;
  const infra = Number.isFinite(country.development?.infrastructure) ? country.development.infrastructure : profile.infrastructure;
  const education = Number.isFinite(country.development?.education) ? country.development.education : profile.education;
  const tech = profile.researchCapacity;
  const capacityBonus = productionState?.capacityBonus || {};
  const resourceFactor = productionState?.resourceFactor || {};
  const broadBonus = Number(capacityBonus['*']) || 0;
  const infraFactor = 0.82 + clamp(infra / 100, 0, 1) * 0.3;
  const workforceFactor = 0.86 + clamp(education / 100, 0, 1) * 0.26;
  const techFactor = 0.9 + clamp(tech / 100, 0, 1) * 0.2;
  const energyFactor = clamp(1.06 - (energyInfo.importDependencyPct ?? profile.energyDependency) / 520 - (electricityShortage > 60 ? 0.06 : 0), 0.82, 1.08);
  const envAgriFactor = clamp(1 - Math.max(0, waterStress - 45) / 100 * 0.38 - pollution / 100 * 0.05 - disasterPenalty, 0.45, 1.05);
  const envIndustryFactor = clamp(1 - pollution / 100 * 0.08 - disasterPenalty * 0.7, 0.6, 1.05);
  const activeTradeContracts = (world.expansion?.trade?.contracts || []).filter((c) => c.status === 'active');

  for (const def of PRODUCT_DEFS) {
    if (def.id === 'electricity') continue;
    const specialized = profile.specialization.has(def.id);
    let share = PRODUCT_SHARE_FALLBACK[def.id] ?? 0.01;
    if (specialized) share *= SPECIALIZATION_MULT[def.id] || 1.3;
    else if (RESOURCE_PRODUCTS.has(def.id) && !profile.specialization.has(def.id)) share *= 0.72;
    if (RESOURCE_PRODUCTS.has(def.id)) {
      share *= 1 + clamp(profile.resourceRents / 100, 0, 0.45) * 1.9;
    }
    if (def.category === 'agriculture' || def.id === 'food-products') {
      share *= clamp(1 + (profile.sectorStructure.agricultureShare - 8) / 42, 0.72, 1.5);
    }
    if (def.category === 'manufacturing' || def.id === 'chemicals' || def.id === 'metals') {
      share *= clamp(0.8 + profile.sectorStructure.manufacturingShare / 38, 0.75, 1.35);
    }
    if (def.id === 'military-equipment') {
      const defenseValue = profile.defenseSpend;
      const domestic = clamp(0.18 + profile.defenseIndustry / 100 * 0.62, 0.1, 0.86);
      const militaryValue = defenseValue * domestic * 0.62 + gdp * 0.0004 * (profile.defenseIndustry / 100);
      share = gdp > 0 ? militaryValue / gdp : 0.004;
    }
    const price = marketPrice(world, def.id);
    const baseQty = Math.max(0, (share * gdp) / Math.max(0.0001, price * def.quantityScale));
    let contractedExports = 0;
    let contractedImports = 0;
    for (const contract of activeTradeContracts) {
      if (contract.productId !== def.id) continue;
      if (String(contract.sellerId) === String(country.id)) contractedExports += Number(contract.annualQuantity) || 0;
      if (String(contract.buyerId) === String(country.id)) contractedImports += Number(contract.annualQuantity) || 0;
    }
    const contractCapacityBoost = contractedExports > 0 && baseQty > 0 ? clamp(contractedExports / baseQty * 0.5, 0, 0.3) : 0;
    let capacity = baseQty * (1 + broadBonus + (Number(capacityBonus[def.id]) || 0) + contractCapacityBoost);
    const rFac = clamp(1 + (Number(resourceFactor[def.id]) || 0), 0.4, 2.5);
    if (RESOURCE_PRODUCTS.has(def.id) && profile.energyExports && (def.id === 'crude-oil' || def.id === 'natural-gas' || def.id === 'coal')) {
      capacity *= 1 + clamp(profile.resourceRents / 100, 0, 0.45) * 2.4;
    }
    capacity *= rFac;
    let utilization = 0.88 + (infraFactor - 0.97) + (workforceFactor - 0.99) + (techFactor - 0.98);
    if (def.category === 'agriculture' || def.id === 'food-products') utilization = 0.9 + (infraFactor - 0.97) + (envAgriFactor - 0.9) + (workforceFactor - 0.99) * 0.6;
    else if (def.category === 'manufacturing' || def.category === 'technology' || def.id === 'chemicals' || def.id === 'pharmaceuticals') utilization = 0.9 + (infraFactor - 0.97) + (envIndustryFactor - 0.94) + (techFactor - 0.98) + (def.id === 'pharmaceuticals' ? (profile.healthcare - 54) / 400 : 0);
    else if (def.id === 'military-equipment') utilization = 0.9 + (techFactor - 0.98) + (infraFactor - 0.97) * 0.5;
    else utilization = 0.9 + (infraFactor - 0.97) + (envIndustryFactor - 0.94) + (energyFactor - 0.99) * 0.6 + (workforceFactor - 0.99) * 0.5;
    utilization = clamp(utilization + seeded(`${country.id}|${def.id}|util`, -0.03, 0.04), 0.48, 1.06);
    let output = Math.max(0, capacity * utilization);
    if (def.id === 'military-equipment') {
      const defenseValue = profile.defenseSpend * clamp(0.18 + profile.defenseIndustry / 100 * 0.62, 0.1, 0.86) * 0.62;
      const targetQty = Math.max(0, defenseValue / (def.pricePerUnit * def.quantityScale));
      capacity = Math.max(targetQty * 1.06, capacity * 0.4);
      output = Math.max(targetQty, output * 0.35);
    }
    let consumptionRatio;
    if (def.category === 'energy' || def.id === 'coal') {
      if (profile.energyExports) consumptionRatio = 0.34 + seeded(`${country.id}|${def.id}|c`, 0, 0.22);
      else consumptionRatio = clamp(0.84 + profile.energyDependency / 100 * 0.62 + seeded(`${country.id}|${def.id}|c`, -0.08, 0.12), 0.7, 1.72);
    } else if (def.id === 'military-equipment') {
      consumptionRatio = profile.defenseIndustry > 72 ? 0.86 : 1;
    } else if (def.category === 'agriculture' || def.id === 'food-products' || def.id === 'pharmaceuticals' || def.id === 'construction-materials') {
      consumptionRatio = specialized ? 0.62 + seeded(`${country.id}|${def.id}|c`, 0, 0.18) : 0.98 + seeded(`${country.id}|${def.id}|c`, 0, 0.14);
    } else if (specialized) {
      consumptionRatio = 0.56 + seeded(`${country.id}|${def.id}|c`, 0, 0.22);
    } else {
      consumptionRatio = 1.1 + seeded(`${country.id}|${def.id}|c`, 0, 0.24);
    }
    const consumption = Math.max(0, output * consumptionRatio);
    const exportAvailable = Math.max(0, output - consumption);
    const importNeed = Math.max(0, consumption - output - contractedImports);
    const outputValueUsd = output * price * def.quantityScale;
    const laborIntensity = def.category === 'agriculture' ? 1.65 : def.category === 'resources' ? 0.9 : def.id === 'military-equipment' ? 0.7 : 1;
    sectors[def.id] = {
      id: def.id,
      name: def.name,
      category: def.category,
      displayUnit: def.displayUnit,
      quantityScale: def.quantityScale,
      pricePerUnit: round(price, 4),
      price: round(price, 4),
      priceSource: 'Modeled global market',
      capacity: round(capacity, 4),
      capacityBaseline: round(baseQty, 4),
      output: round(output, 4),
      consumption: round(consumption, 4),
      exportAvailable: round(exportAvailable, 4),
      importNeed: round(importNeed, 4),
      contractedExports: round(contractedExports, 3),
      contractedImports: round(contractedImports, 3),
      contractCapacityBoostPct: round(contractCapacityBoost * 100, 1),
      outputValueUsd: Math.round(outputValueUsd),
      exportsValueUsd: Math.round(exportAvailable * price * def.quantityScale),
      importsValueUsd: Math.round(importNeed * price * def.quantityScale),
      utilizationPct: round(utilization * 100, 1),
      capacityBonus: round(broadBonus + (Number(capacityBonus[def.id]) || 0), 3),
      resourceFactor: round(rFac, 3),
      specialized,
      laborIntensity,
      employmentPct: 0,
      costIndex: Math.round(clamp(100 + pollution * 0.15 + (1 - energyFactor) * 80 - (1 - (profile.energyDependency / 100)) * 10, 65, 190)),
      updatedMonth: now
    };
  }

  const genTwh = round(Math.max(1, energyInfo.generationTwh || computeEnergyBase(country, profile).generationTwh), 1);
  const electricityDef = PRODUCT_BY_ID.electricity;
  const electricityPrice = marketPrice(world, 'electricity');
  const exportSharePct = Number.isFinite(energyInfo.exportSharePct) ? energyInfo.exportSharePct : profile.energyExports ? 25 : 1.5;
  const importDependencyPct = Number.isFinite(energyInfo.importDependencyPct) ? energyInfo.importDependencyPct : profile.energyDependency;
  const elecConsumption = genTwh * (1 - exportSharePct / 100) + genTwh * Math.max(0, (importDependencyPct - 45) / 100) * 0.35;
  const elecOutputValue = genTwh * energyInfo.retailPriceIndex / 100 * 0.11 * 1e9;
  sectors.electricity = {
    id: 'electricity', name: electricityDef.name, category: 'energy', displayUnit: 'TWh/yr', quantityScale: 1e9,
    pricePerUnit: round(electricityPrice, 4), price: round(electricityPrice, 4), priceSource: 'Modelled retail-equivalent benchmark',
    capacity: round(genTwh / (8.76 * (energyInfo.capacityFactor || 0.45)), 2),
    capacityBaseline: round((energyInfo.baseGenerationTwh || genTwh) / (8.76 * (energyInfo.capacityFactor || 0.45)), 2),
    output: round(genTwh, 2), consumption: round(elecConsumption, 2),
    exportAvailable: round(Math.max(0, genTwh - elecConsumption), 2), importNeed: round(Math.max(0, elecConsumption - genTwh), 2),
    contractedExports: round(activeTradeContracts.filter((c) => c.productId === 'electricity' && String(c.sellerId) === String(country.id)).reduce((sum, c) => sum + (Number(c.annualQuantity) || 0), 0), 3),
    contractedImports: round(activeTradeContracts.filter((c) => c.productId === 'electricity' && String(c.buyerId) === String(country.id)).reduce((sum, c) => sum + (Number(c.annualQuantity) || 0), 0), 3),
    outputValueUsd: Math.round(elecOutputValue), exportsValueUsd: Math.round(Math.max(0, genTwh - elecConsumption) * 0.11 * 1e9),
    importsValueUsd: Math.round(Math.max(0, elecConsumption - genTwh) * 0.11 * 1e9),
    utilizationPct: 100, capacityBonus: round((energyInfo.capacityBonusPct || 0) / 100, 3), resourceFactor: 1, specialized: profile.energyExports,
    laborIntensity: 0.6, employmentPct: 0, costIndex: Math.round(electricityPrice / 0.11 * 100), updatedMonth: now
  };

  let totalValue = 0;
  for (const sector of Object.values(sectors)) totalValue += Math.max(1, sector.outputValueUsd);
  const agriLabor = clamp(profile.lowIncome ? 46 : profile.lowerMiddle ? 24 : profile.highIncome ? 3.5 : 10, 2.5, 55);
  const industryLabor = clamp(14 + (100 - profile.researchCapacity) * 0.12 + profile.lowerMiddle * 4, 9, 32);
  let agriValue = 0;
  let industryValue = 0;
  for (const sector of Object.values(sectors)) {
    if (sector.category === 'agriculture') agriValue += Math.max(0, sector.outputValueUsd);
    else if (sector.category !== 'energy') industryValue += Math.max(0, sector.outputValueUsd);
  }
  for (const sector of Object.values(sectors)) {
    const value = Math.max(0, sector.outputValueUsd);
    if (sector.category === 'agriculture') sector.employmentPct = round(value / Math.max(1, agriValue) * agriLabor, 2);
    else if (sector.category === 'energy') sector.employmentPct = round(value / Math.max(1, totalValue) * 1.6, 2);
    else sector.employmentPct = round(value / Math.max(1, industryValue) * industryLabor * (sector.laborIntensity || 1), 2);
  }
  return sectors;
}

export function recalculateProduction(world, country, month = null) {
  const state = ensureStatecraft(world, country);
  if (!state) return null;
  const now = month || currentMonth(world);
  const profile = getCountryProfile(country);
  state.production ||= { sectors: {}, capacityBonus: {}, resourceFactor: {}, lastUpdatedMonth: null };
  const production = state.production;
  production.capacityBonus ||= {};
  production.resourceFactor ||= {};
  const sectors = computeProductionSectors(world, country, now, profile, { store: true });
  production.sectors = sectors;
  production.lastUpdatedMonth = now;
  return production;
}

function refreshProductionPrices(world, country, month) {
  const state = country.statecraft;
  if (!state?.production?.sectors) return;
  const markets = ensureMarkets(world);
  for (const [id, sector] of Object.entries(state.production.sectors)) {
    const def = PRODUCT_BY_ID[id];
    if (!def) continue;
    const price = id === 'electricity' ? markets.electricity.price : markets[id].price;
    sector.price = round(price, 4);
    sector.pricePerUnit = sector.price;
    const factor = id === 'electricity' ? (state.energy?.retailPriceIndex || 100) / 100 * 0.11 : price;
    sector.outputValueUsd = Math.round(sector.output * factor * def.quantityScale);
    sector.exportsValueUsd = Math.round(sector.exportAvailable * factor * def.quantityScale);
    sector.importsValueUsd = Math.round(sector.importNeed * factor * def.quantityScale);
    sector.updatedMonth = month;
  }
}

function updateWorldMarketsFromAggregates(world, aggregates, month) {
  const markets = ensureMarkets(world);
  for (const def of PRODUCT_DEFS) {
    const market = markets[def.id];
    const agg = aggregates[def.id] || { supply: 0, demand: 0, exportsAvailable: 0, importNeed: 0, countries: 0 };
    const supply = Math.max(0, agg.supply);
    const demand = Math.max(0, agg.demand);
    const imbalance = demand > 0 || supply > 0 ? (demand - supply) / Math.max(1e-9, Math.max(demand, supply)) : 0;
    const target = def.pricePerUnit * clamp(1 + imbalance * 0.85, 0.62, 1.6);
    const current = Number.isFinite(market.price) && market.price > 0 ? market.price : def.pricePerUnit;
    const noise = seeded(`${month}|${def.id}|market`, -0.005, 0.006);
    const change = clamp((target - current) / current * 0.22 + noise, -0.06, 0.06);
    market.price = round(current * (1 + change), 4);
    market.monthlyPriceChangePct = round(change * 100, 2);
    market.supply = round(supply, 3);
    market.demand = round(demand, 3);
    market.exportsAvailable = round(agg.exportsAvailable, 3);
    market.importNeed = round(agg.importNeed, 3);
    market.imbalancePct = round(imbalance * 100, 1);
    market.countryCount = agg.countries;
    market.lastUpdatedMonth = month;
    market.priceHistory.push({ month, price: market.price });
    if (market.priceHistory.length > 36) market.priceHistory.shift();
    if (def.id === 'crude-oil' && world.trade?.markets?.crudeOil) world.trade.markets.crudeOil.price = round(market.price, 3);
    if (def.id === 'natural-gas' && world.trade?.markets?.naturalGas) world.trade.markets.naturalGas.price = round(market.price * 28.3168, 3);
    if (def.id === 'coal' && world.trade?.markets?.coal) world.trade.markets.coal.price = round(market.price, 3);
  }
}

export function updateWorldMarkets(world, month = null) {
  const now = month || currentMonth(world);
  const aggregates = {};
  for (const def of PRODUCT_DEFS) aggregates[def.id] = { supply: 0, demand: 0, exportsAvailable: 0, importNeed: 0, countries: 0 };
  for (const country of Object.values(world.countries || {})) {
    if (!(Number(country.economy?.gdp) > 0)) continue;
    const sectors = country.statecraft?.production?.sectors || computeProductionSectors(world, country, now, getCountryProfile(country), { store: false });
    for (const [id, sector] of Object.entries(sectors)) {
      const agg = aggregates[id];
      if (!agg) continue;
      agg.supply += Math.max(0, sector.output || 0);
      agg.demand += Math.max(0, sector.consumption || 0);
      agg.exportsAvailable += Math.max(0, sector.exportAvailable || 0);
      agg.importNeed += Math.max(0, sector.importNeed || 0);
      agg.countries += 1;
    }
  }
  updateWorldMarketsFromAggregates(world, aggregates, now);
  return ensureMarkets(world);
}

export function getProductionOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureStatecraft(world, country);
  if (!state.production?.sectors || !Object.keys(state.production.sectors).length) recalculateProduction(world, country);
  const sectors = Object.values(state.production.sectors || {});
  const markets = ensureMarkets(world);
  const totalOutputValue = sectors.reduce((sum, s) => sum + (s.outputValueUsd || 0), 0);
  const exportTotal = sectors.reduce((sum, s) => sum + (s.exportsValueUsd || 0), 0);
  const importTotal = sectors.reduce((sum, s) => sum + (s.importsValueUsd || 0), 0);
  return {
    countryId: String(country.id),
    sectors,
    markets: PRODUCT_DEFS.map((def) => markets[def.id]),
    totalOutputValue,
    exportTotal,
    importTotal,
    tradeBalance: exportTotal - importTotal,
    capacityBonus: state.production.capacityBonus,
    productiveCapacityIndex: Math.round(clamp(55 + (country.development?.industry || 40) * 0.25 + (country.development?.infrastructure || 40) * 0.2, 15, 96)),
    lastUpdatedMonth: state.production.lastUpdatedMonth,
    note: 'Physical quantities are scenario-model estimates derived from GDP structure, resource rents and observed country baselines. Price indices are modelled benchmarks, not live quotations.'
  };
}

/* ------------------------------------------------------------------ */
/* International trade: offers, contracts, compliance                 */
/* ------------------------------------------------------------------ */

function pushTradeHistory(entry) {
  entry.id ||= `tr-${hash32(JSON.stringify([entry.month, entry.actor, entry.action, entry.detail])).toString(36)}`;
  return entry;
}

function trimTradeState(trade) {
  if (trade.offers.length > 70) {
    const active = trade.offers.filter((o) => o.status === 'pending' || o.status === 'countered');
    const done = trade.offers.filter((o) => o.status !== 'pending' && o.status !== 'countered').slice(-30);
    trade.offers = [...done, ...active].slice(-70);
  }
  if (trade.contracts.length > 80) {
    const live = trade.contracts.filter((c) => c.status === 'active' || c.status === 'renegotiation');
    const ended = trade.contracts.filter((c) => c.status !== 'active' && c.status !== 'renegotiation').slice(-40);
    trade.contracts = [...ended, ...live].slice(-80);
  }
}

function tradeRelation(world, a, b) {
  const direct = world.countries?.[String(a)]?.diplomacy?.relations?.[String(b)];
  if (Number.isFinite(direct)) return direct;
  const reverse = world.countries?.[String(b)]?.diplomacy?.relations?.[String(a)];
  return Number.isFinite(reverse) ? reverse : 0;
}

function hasActiveSanctions(world, targetId) {
  return (world.diplomacy?.sanctions || []).some((item) => item.status === 'active' && (item.countryIds || []).map(String).includes(String(targetId)));
}

function adjustRelation(world, a, b, delta) {
  if (String(a) === String(b)) return;
  const next = clamp(round(tradeRelation(world, a, b) + delta, 2), -100, 100);
  for (const [x, y] of [[a, b], [b, a]]) {
    const country = world.countries?.[String(x)];
    if (!country) continue;
    country.diplomacy ||= { relations: {} };
    country.diplomacy.relations ||= {};
    country.diplomacy.relations[String(y)] = next;
  }
}

export function getTradeMarketUnitPrice(world, productId) {
  const def = PRODUCT_BY_ID[productId];
  const markets = ensureMarkets(world);
  if (!def || !markets[productId]) return 0;
  return round(markets[productId].price * def.quantityScale, 2);
}

export function getTradeSector(world, country, productId) {
  if (!country) return null;
  if (country.statecraft) {
    if (!country.statecraft.production?.sectors?.[productId]) recalculateProduction(world, country);
    return country.statecraft.production.sectors?.[productId] || null;
  }
  const sectors = computeProductionSectors(world, country, currentMonth(world), getCountryProfile(country), { store: false });
  return sectors[productId] || null;
}

export function evaluateTradeOffer(world, offer, evaluatingCountryId = null) {
  const seller = resolveCountry(world, offer.fromCountryId);
  const buyer = resolveCountry(world, offer.toCountryId);
  if (!seller || !buyer) return { score: -100, recommendation: 'reject', reasons: ['Country not found.'] };
  const def = PRODUCT_BY_ID[offer.productId];
  if (!def) return { score: -100, recommendation: 'reject', reasons: ['Unknown product.'] };
  const marketUnit = getTradeMarketUnitPrice(world, offer.productId) || def.pricePerUnit * def.quantityScale;
  const priceRatio = offer.unitPrice / Math.max(1e-9, marketUnit);
  const sellerSector = getTradeSector(world, seller, offer.productId);
  const buyerSector = getTradeSector(world, buyer, offer.productId);
  const sellerSurplus = sellerSector?.exportAvailable || 0;
  const buyerNeed = buyerSector?.importNeed || 0;
  const annualQty = offer.quantity;
  const sellerCoverage = sellerSurplus > 0 ? clamp(annualQty / sellerSurplus, 0, 2) : 2;
  const buyerCoverage = buyerNeed > 0 ? clamp(annualQty / Math.max(0.0001, buyerNeed), 0, 2) : 0;
  const relation = evaluatingCountryId ? tradeRelation(world, evaluatingCountryId, evaluatingCountryId === String(seller.id) ? buyer.id : seller.id) : tradeRelation(world, seller.id, buyer.id);
  const sanctions = hasActiveSanctions(world, evaluatingCountryId === String(seller.id) ? buyer.id : seller.id);
  const reasons = [];
  let score = 0;
  if (evaluatingCountryId === String(buyer.id)) {
    score += priceRatio < 0.97 ? (1 - priceRatio) * 70 : priceRatio > 1.06 ? -(priceRatio - 1) * 45 : 6;
    score += buyerCoverage > 0.5 ? 22 : buyerCoverage > 0.1 ? 10 : -10;
    score += relation * 0.18;
    reasons.push(priceRatio <= 1.01 ? `Price is at or below the modelled market benchmark (${round(priceRatio * 100, 1)}%).` : `Price is ${round((priceRatio - 1) * 100, 1)}% above the modelled benchmark.`);
    reasons.push(buyerCoverage > 0.1 ? `Contract covers ${round(clamp(buyerCoverage, 0, 1) * 100, 0)}% of estimated import need.` : 'Importer has little uncovered need for this product.');
    if (sellerCoverage > 1.05) reasons.push('Seller has not demonstrated enough export surplus for the full annual volume.');
  } else {
    score += priceRatio > 1.03 ? (priceRatio - 1) * 70 : priceRatio < 0.95 ? -(0.95 - priceRatio) * 45 : 4;
    score += sellerCoverage > 0 && sellerCoverage <= 0.9 ? 20 : sellerCoverage > 1.05 ? -22 : 4;
    score += relation * 0.18;
    reasons.push(priceRatio >= 0.99 ? `Offer price is ${round((priceRatio - 1) * 100, 1)}% versus the modelled benchmark.` : `Offer price is ${round((1 - priceRatio) * 100, 1)}% below the modelled benchmark.`);
    reasons.push(sellerSurplus > 0 ? `Estimated export availability: ${round(sellerSurplus, 2)} ${def.displayUnit}.` : 'No current export surplus is recorded for this product.');
    if (sanctions) { score -= 40; reasons.push('Active sanctions restrict trade with the counterparty.'); }
  }
  score = Math.round(clamp(score, -100, 100));
  const recommendation = score >= 18 ? 'accept' : score >= 2 ? 'accept' : score <= -20 ? 'reject' : 'counter';
  return {
    productId: offer.productId, marketUnitPrice: marketUnit, priceRatio: round(priceRatio, 3),
    sellerSurplus: round(sellerSurplus, 3), buyerNeed: round(buyerNeed, 3),
    sellerCoverage: round(sellerCoverage, 2), buyerCoverage: round(buyerCoverage, 2),
    relation: round(relation, 1), sanctioned: sanctions, score, recommendation, reasons
  };
}

export function proposeTradeOffer(world, fromCountryId, input = {}, month = null) {
  const seller = resolveCountry(world, fromCountryId);
  const buyer = resolveCountry(world, input.toCountryId);
  if (!seller || !buyer) return { ok: false, reason: 'Choose valid seller and buyer countries.' };
  if (String(seller.id) === String(buyer.id)) return { ok: false, reason: 'Seller and buyer must be different countries.' };
  const productId = input.productId;
  const def = PRODUCT_BY_ID[productId];
  if (!def) return { ok: false, reason: 'Choose a valid product.' };
  const now = month || currentMonth(world);
  const expansion = ensureExpansionState(world);
  const trade = expansion.trade;
  const sellerState = ensureStatecraft(world, seller);
  const buyerState = ensureStatecraft(world, buyer);
  if (!sellerState || !buyerState) return { ok: false, reason: 'Country state unavailable.' };
  if (!sellerState.production?.sectors?.[productId]) recalculateProduction(world, seller, now);
  if (!buyerState.production?.sectors?.[productId]) recalculateProduction(world, buyer, now);
  const sellerSector = sellerState.production.sectors[productId];
  const buyerSector = buyerState.production.sectors[productId];
  const marketUnit = getTradeMarketUnitPrice(world, productId);
  let quantity = Number(input.quantity);
  if (!(quantity > 0)) {
    quantity = Math.max(0.01, Math.min(sellerSector?.exportAvailable || 0, buyerSector?.importNeed || 0, 200));
  }
  if (!(quantity > 0) || !Number.isFinite(quantity)) return { ok: false, reason: 'Annual quantity must be positive.' };
  quantity = round(quantity, 3);
  let unitPrice = Number(input.unitPrice);
  if (!(unitPrice > 0) || !Number.isFinite(unitPrice)) unitPrice = marketUnit;
  unitPrice = round(unitPrice, 2);
  if (unitPrice < marketUnit * 0.35 || unitPrice > marketUnit * 3) return { ok: false, reason: 'Offer price is outside the plausible negotiating range (35%-300% of benchmark).' };
  const schedule = TRADE_DELIVERY_SCHEDULES.includes(input.deliverySchedule) ? input.deliverySchedule : 'quarterly';
  const paymentTerms = TRADE_PAYMENT_TERMS.includes(input.paymentTerms) ? input.paymentTerms : 'on-delivery';
  const durationMonths = Math.round(clamp(Number(input.durationMonths) || 12, 1, 120));
  const totalValueUsd = Math.round(quantity * unitPrice * (durationMonths / 12));
  const offer = {
    id: `offer-${trade.nextOfferId++}`,
    fromCountryId: String(seller.id),
    toCountryId: String(buyer.id),
    productId,
    quantity,
    unitPrice,
    annualValueUsd: Math.round(quantity * unitPrice),
    totalValueUsd,
    deliverySchedule: schedule,
    paymentTerms,
    durationMonths,
    startMonth: input.startMonth || now,
    createdAtMonth: now,
    expiresMonth: addMonths(now, 2),
    status: 'pending',
    kind: 'single',
    currency: 'USD',
    fxRateUsd: 1,
    origin: input.origin || 'government',
    negotiationRound: 0,
    lastCounterBy: null,
    lastActionMonth: now,
    decisionNote: input.note || '',
    linkedContractId: null,
    history: [pushTradeHistory({ month: now, actor: String(seller.id), action: 'proposed', detail: `Offered ${quantity} ${def.displayUnit} at ${formatUsdShort(unitPrice)} per ${def.displayUnit.split('/')[0]} for ${durationMonths} months.` })]
  };
  trade.offers.push(offer);
  trimTradeState(trade);
  const sellerMinister = sellerState.ministries.find((m) => m.ministryId === 'foreign-affairs');
  pushMinisterDecision(seller, sellerMinister, {
    month: now, type: 'trade', title: `Trade offer to ${countryName(buyer)}`,
    detail: `${def.name}: ${quantity} ${def.displayUnit} at ${formatUsdShort(unitPrice)} per unit, ${durationMonths} months.`, effects: {}
  });
  return {
    ok: true, offer,
    evaluation: evaluateTradeOffer(world, offer, String(seller.id)),
    message: `Offer ${offer.id} sent to ${countryName(buyer)} for ${def.name}; awaiting counterparty approval.`
  };
}



/* ------------------------------------------------------------------ */
/* Package trade negotiations: multi-leg, reciprocal, multi-product   */
/* ------------------------------------------------------------------ */

export const TRADE_CURRENCIES = Object.freeze({
  USD: { code: 'USD', label: 'US dollar', usdPerUnit: 1 },
  EUR: { code: 'EUR', label: 'Euro', usdPerUnit: 1.08 },
  GBP: { code: 'GBP', label: 'Pound sterling', usdPerUnit: 1.27 },
  CNY: { code: 'CNY', label: 'Chinese yuan', usdPerUnit: 0.14 },
  JPY: { code: 'JPY', label: 'Japanese yen', usdPerUnit: 0.0065 },
  CHF: { code: 'CHF', label: 'Swiss franc', usdPerUnit: 1.13 },
  CAD: { code: 'CAD', label: 'Canadian dollar', usdPerUnit: 0.73 },
  AUD: { code: 'AUD', label: 'Australian dollar', usdPerUnit: 0.66 },
  INR: { code: 'INR', label: 'Indian rupee', usdPerUnit: 0.012 },
  RUB: { code: 'RUB', label: 'Russian ruble', usdPerUnit: 0.011 },
  BRL: { code: 'BRL', label: 'Brazilian real', usdPerUnit: 0.18 },
  AED: { code: 'AED', label: 'UAE dirham', usdPerUnit: 0.27 },
  SAR: { code: 'SAR', label: 'Saudi riyal', usdPerUnit: 0.27 },
  TRY: { code: 'TRY', label: 'Turkish lira', usdPerUnit: 0.028 },
  KRW: { code: 'KRW', label: 'South Korean won', usdPerUnit: 0.00072 },
  MXN: { code: 'MXN', label: 'Mexican peso', usdPerUnit: 0.055 },
  ZAR: { code: 'ZAR', label: 'South African rand', usdPerUnit: 0.054 },
  SGD: { code: 'SGD', label: 'Singapore dollar', usdPerUnit: 0.75 }
});

export const TRADE_CURRENCY_NOTE = 'Scenario reference exchange rates used for negotiation display; contract settlement is recorded in USD equivalents, not live FX quotations.';

export const TRADE_PACKAGE_MODES = Object.freeze([
  { id: 'export-only', label: 'Export-only contract', description: 'One country exports one or more products.' },
  { id: 'import-only', label: 'Import-only contract', description: 'One country imports one or more products.' },
  { id: 'reciprocal', label: 'Reciprocal trade agreement', description: 'Both countries exchange products; mutual obligations.' },
  { id: 'multi-product', label: 'Multi-product agreement', description: 'Two or more different products are traded in one package.' }
]);

function tradeCurrency(code) {
  const key = String(code || 'USD').toUpperCase();
  return TRADE_CURRENCIES[key] || TRADE_CURRENCIES.USD;
}

function pairSanctionsActive(world, a, b) {
  return (world.diplomacy?.sanctions || []).some((item) => item.status === 'active' && (item.countryIds || []).map(String).includes(String(a)) && (item.countryIds || []).map(String).includes(String(b)));
}

export function estimateTradePackageValue(input = {}) {
  const currency = tradeCurrency(input.currency);
  const fxRateUsd = currency.usdPerUnit;
  const defaultDuration = Math.round(clamp(Number(input.durationMonths) || (Number(input.durationYears) ? Number(input.durationYears) * 12 : 12), 1, 120));
  const legs = (Array.isArray(input.legs) ? input.legs : []).map((raw, index) => {
    const quantity = Math.max(0, Number(raw.quantity) || 0);
    const unitPrice = Math.max(0, Number(raw.unitPrice) || 0);
    const unitPriceUsd = round(unitPrice * fxRateUsd, 6);
    const durationMonths = Number(raw.durationMonths) > 0 ? Math.round(clamp(Number(raw.durationMonths), 1, 120)) : defaultDuration;
    const annualValueLocal = round(quantity * unitPrice, 2);
    const annualValueUsd = Math.round(quantity * unitPriceUsd);
    return {
      id: raw.id || `leg-${index + 1}`,
      direction: raw.direction === 'import' ? 'import' : 'export',
      productId: raw.productId || '',
      quantity, unitPrice, unitPriceUsd, durationMonths,
      annualValueLocal, annualValueUsd,
      totalValueUsd: Math.round(annualValueUsd * (durationMonths / 12))
    };
  });
  const exportAnnualValueUsd = legs.filter((l) => l.direction === 'export').reduce((sum, l) => sum + l.annualValueUsd, 0);
  const importAnnualValueUsd = legs.filter((l) => l.direction === 'import').reduce((sum, l) => sum + l.annualValueUsd, 0);
  const exportTotalValueUsd = legs.filter((l) => l.direction === 'export').reduce((sum, l) => sum + l.totalValueUsd, 0);
  const importTotalValueUsd = legs.filter((l) => l.direction === 'import').reduce((sum, l) => sum + l.totalValueUsd, 0);
  return {
    currency: currency.code, currencyLabel: currency.label, fxRateUsd, durationMonths: defaultDuration,
    legs,
    exportAnnualValueUsd, importAnnualValueUsd,
    exportTotalValueUsd, importTotalValueUsd,
    annualTradeValueUsd: exportAnnualValueUsd + importAnnualValueUsd,
    totalTradeValueUsd: exportTotalValueUsd + importTotalValueUsd,
    netAnnualValueUsd: exportAnnualValueUsd - importAnnualValueUsd,
    fxNote: TRADE_CURRENCY_NOTE
  };
}

function normalizePackageLegs(world, fromId, toId, input, now) {
  const rawLegs = Array.isArray(input.legs) ? input.legs : [];
  if (!rawLegs.length) return { ok: false, reason: 'Add at least one product leg to the agreement.' };
  if (rawLegs.length > 8) return { ok: false, reason: 'An agreement can contain at most 8 product legs.' };
  const currency = tradeCurrency(input.currency);
  const fxRateUsd = currency.usdPerUnit;
  const packageDuration = Math.round(clamp(Number(input.durationMonths) || (Number(input.durationYears) ? Number(input.durationYears) * 12 : 12), 1, 120));
  const legs = [];
  for (let i = 0; i < rawLegs.length; i += 1) {
    const raw = rawLegs[i] || {};
    const direction = raw.direction === 'import' ? 'import' : 'export';
    const def = PRODUCT_BY_ID[raw.productId];
    const label = `Leg ${i + 1}`;
    if (!def) return { ok: false, reason: `${label}: choose a valid product.` };
    const seller = resolveCountry(world, direction === 'export' ? fromId : toId);
    const buyer = resolveCountry(world, direction === 'export' ? toId : fromId);
    if (!seller || !buyer) return { ok: false, reason: `${label}: country not found.` };
    const marketUnitUsd = getTradeMarketUnitPrice(world, def.id) || def.pricePerUnit * def.quantityScale;
    const marketUnitLocal = marketUnitUsd / fxRateUsd;
    let quantity = Number(raw.quantity);
    if (!(quantity > 0) || !Number.isFinite(quantity)) return { ok: false, reason: `${label} (${def.name}): annual quantity must be positive.` };
    if (quantity > 100000) return { ok: false, reason: `${label} (${def.name}): quantity is implausibly large.` };
    quantity = round(quantity, 3);
    let unitPrice = Number(raw.unitPrice);
    if (!(unitPrice > 0) || !Number.isFinite(unitPrice)) unitPrice = marketUnitLocal;
    unitPrice = round(unitPrice, 2);
    const unitPriceUsd = round(unitPrice * fxRateUsd, 6);
    if (unitPriceUsd < marketUnitUsd * 0.35 || unitPriceUsd > marketUnitUsd * 3) {
      return { ok: false, reason: `${label} (${def.name}): price is outside the plausible negotiating range (35%-300% of benchmark).` };
    }
    const legDuration = Number(raw.durationMonths) > 0 ? Math.round(clamp(Number(raw.durationMonths), 1, 120)) : packageDuration;
    const deliverySchedule = TRADE_DELIVERY_SCHEDULES.includes(raw.deliverySchedule) ? raw.deliverySchedule : 'quarterly';
    const paymentTerms = TRADE_PAYMENT_TERMS.includes(raw.paymentTerms) ? raw.paymentTerms : 'on-delivery';
    const terms = String(raw.terms || '').slice(0, 240);
    const annualValueLocal = round(quantity * unitPrice, 2);
    const annualValueUsd = Math.round(quantity * unitPriceUsd);
    if (!(annualValueUsd > 0)) return { ok: false, reason: `${label} (${def.name}): estimated annual value must be positive.` };
    legs.push({
      id: `leg-${i + 1}`, direction, productId: def.id, productName: def.name, displayUnit: def.displayUnit,
      sellerId: String(seller.id), buyerId: String(buyer.id),
      quantity, unitPrice, unitPriceUsd, marketUnitUsd: round(marketUnitUsd, 2),
      currency: currency.code, fxRateUsd,
      annualValueLocal, annualValueUsd,
      totalValueUsd: Math.round(annualValueUsd * (legDuration / 12)),
      durationMonths: legDuration, deliverySchedule, paymentTerms, terms
    });
  }
  const hasExport = legs.some((l) => l.direction === 'export');
  const hasImport = legs.some((l) => l.direction === 'import');
  const distinctProducts = new Set(legs.map((l) => l.productId));
  const requested = String(input.mode || '').trim();
  if (requested === 'export-only' && hasImport) return { ok: false, reason: 'Export-only agreements cannot include import legs.' };
  if (requested === 'import-only' && hasExport) return { ok: false, reason: 'Import-only agreements cannot include export legs.' };
  if (requested === 'reciprocal' && (!hasExport || !hasImport)) return { ok: false, reason: 'Reciprocal agreements need at least one export leg and one import leg.' };
  if (requested === 'multi-product' && distinctProducts.size < 2) return { ok: false, reason: 'Multi-product agreements need at least two different products.' };
  const derivedMode = !hasImport ? 'export-only' : !hasExport ? 'import-only' : (distinctProducts.size >= 2 ? 'multi-product' : 'reciprocal');
  const mode = ['export-only', 'import-only', 'reciprocal', 'multi-product'].includes(requested) ? requested : derivedMode;
  const totals = {
    exportAnnualValueUsd: legs.filter((l) => l.direction === 'export').reduce((sum, l) => sum + l.annualValueUsd, 0),
    importAnnualValueUsd: legs.filter((l) => l.direction === 'import').reduce((sum, l) => sum + l.annualValueUsd, 0),
    exportTotalValueUsd: legs.filter((l) => l.direction === 'export').reduce((sum, l) => sum + l.totalValueUsd, 0),
    importTotalValueUsd: legs.filter((l) => l.direction === 'import').reduce((sum, l) => sum + l.totalValueUsd, 0)
  };
  totals.annualTradeValueUsd = totals.exportAnnualValueUsd + totals.importAnnualValueUsd;
  totals.totalTradeValueUsd = totals.exportTotalValueUsd + totals.importTotalValueUsd;
  totals.netAnnualValueUsd = totals.exportAnnualValueUsd - totals.importAnnualValueUsd;
  return { ok: true, legs, totals, mode, currency: currency.code, fxRateUsd, durationMonths: packageDuration };
}

export function proposeTradePackage(world, fromCountryId, input = {}, month = null) {
  const proposer = resolveCountry(world, fromCountryId);
  const counterparty = resolveCountry(world, input.toCountryId || input.counterpartyId);
  if (!proposer || !counterparty) return { ok: false, reason: 'Choose valid proposing and counterparty countries.' };
  if (String(proposer.id) === String(counterparty.id)) return { ok: false, reason: 'The two parties must be different countries.' };
  const now = month || currentMonth(world);
  const expansion = ensureExpansionState(world);
  const trade = expansion.trade;
  const proposerState = ensureStatecraft(world, proposer);
  const counterpartyState = ensureStatecraft(world, counterparty);
  if (!proposerState || !counterpartyState) return { ok: false, reason: 'Country state unavailable.' };
  for (const country of [proposer, counterparty]) {
    const state = ensureStatecraft(world, country);
    if (!state.production?.sectors || !Object.keys(state.production.sectors).length) recalculateProduction(world, country, now);
  }
  const normalized = normalizePackageLegs(world, proposer.id, counterparty.id, input, now);
  if (!normalized.ok) return normalized;
  const { legs, totals, mode, currency, fxRateUsd, durationMonths } = normalized;
  const summary = legs.map((l) => `${l.direction === 'export' ? 'export' : 'import'} ${l.quantity} ${l.displayUnit} ${l.productName} at ${formatUsdShort(l.unitPriceUsd)}`).join('; ');
  const offer = {
    id: `offer-${trade.nextOfferId++}`,
    kind: 'package',
    mode,
    fromCountryId: String(proposer.id),
    toCountryId: String(counterparty.id),
    currency, fxRateUsd,
    durationMonths,
    terms: String(input.terms || '').slice(0, 400),
    legs,
    totals,
    annualValueUsd: totals.annualTradeValueUsd,
    totalValueUsd: totals.totalTradeValueUsd,
    exportAnnualValueUsd: totals.exportAnnualValueUsd,
    importAnnualValueUsd: totals.importAnnualValueUsd,
    startMonth: input.startMonth || now,
    createdAtMonth: now,
    lastActionMonth: now,
    expiresMonth: addMonths(now, 2),
    status: 'pending',
    origin: input.origin || 'government',
    negotiationRound: 0,
    lastCounterBy: null,
    decisionNote: input.note || '',
    linkedContractId: null,
    linkedContractIds: [],
    history: [pushTradeHistory({
      month: now, actor: String(proposer.id), action: 'proposed',
      detail: `${countryName(proposer)} proposed a ${mode} package (${legs.length} leg${legs.length === 1 ? '' : 's'}): ${summary}.`
    })]
  };
  trade.offers.push(offer);
  trimTradeState(trade);
  const proposerMinister = proposerState.ministries.find((m) => m.ministryId === 'foreign-affairs');
  pushMinisterDecision(proposer, proposerMinister, {
    month: now, type: 'trade', title: `Trade package to ${countryName(counterparty)}`,
    detail: `${mode}: ${legs.length} product leg(s), ${formatUsdShort(totals.totalTradeValueUsd)} estimated total value over ${durationMonths} months.`, effects: {}
  });
  return {
    ok: true, offer,
    evaluation: evaluateTradePackage(world, offer, String(proposer.id)),
    message: `Package ${offer.id} sent to ${countryName(counterparty)}; it becomes active only after both parties accept.`
  };
}

export function evaluateTradePackage(world, offer, evaluatingCountryId = null) {
  const from = resolveCountry(world, offer.fromCountryId);
  const to = resolveCountry(world, offer.toCountryId);
  if (!from || !to) return { kind: 'package', score: -100, recommendation: 'reject', reasons: ['Country not found.'], legs: [] };
  const evaluatorId = String(evaluatingCountryId || offer.fromCountryId);
  const legs = Array.isArray(offer.legs) ? offer.legs : [];
  if (!legs.length) return { kind: 'package', score: -100, recommendation: 'reject', reasons: ['No product legs in package.'], legs: [] };
  const legEvaluations = [];
  let weighted = 0;
  let weightSum = 0;
  let evaluatorExportTotal = 0;
  let evaluatorImportTotal = 0;
  const existingActive = (world.expansion?.trade?.contracts || []).filter((c) => c.status === 'active');
  let duplicatePenalty = 0;
  for (const leg of legs) {
    const legEval = evaluateTradeOffer(world, {
      fromCountryId: leg.sellerId, toCountryId: leg.buyerId, productId: leg.productId,
      quantity: leg.quantity, unitPrice: leg.unitPriceUsd
    }, evaluatorId);
    const weight = Math.max(1, Number(leg.totalValueUsd) || 1);
    legEvaluations.push({ ...legEval, legId: leg.id, direction: leg.direction, productName: leg.productName, productId: leg.productId });
    weighted += legEval.score * weight;
    weightSum += weight;
    if (String(leg.sellerId) === evaluatorId) evaluatorExportTotal += Number(leg.totalValueUsd) || 0;
    if (String(leg.buyerId) === evaluatorId) evaluatorImportTotal += Number(leg.totalValueUsd) || 0;
    const duplicate = existingActive.some((c) => String(c.sellerId) === String(leg.sellerId) && String(c.buyerId) === String(leg.buyerId) && c.productId === leg.productId && String(c.packageId || '') !== String(offer.id || ''));
    if (duplicate) duplicatePenalty += 8;
  }
  const relation = tradeRelation(world, from.id, to.id);
  const sanctioned = pairSanctionsActive(world, from.id, to.id);
  let score = weightSum > 0 ? weighted / weightSum : -50;
  const balance = evaluatorExportTotal - evaluatorImportTotal;
  const total = Math.max(1, evaluatorExportTotal + evaluatorImportTotal);
  const balanceRatio = balance / total;
  score += relation * 0.14;
  score += clamp(balanceRatio * 16, -10, 10);
  score -= duplicatePenalty;
  const durationMonths = Number(offer.durationMonths) || 12;
  if (durationMonths >= 36) score += relation > 15 ? 3 : relation < -10 ? -6 : 0;
  if (sanctioned) score -= 45;
  score = Math.round(clamp(score, -100, 100));
  const recommendation = score >= 12 ? 'accept' : score <= -15 ? 'reject' : 'counter';
  const reasons = [];
  if (sanctioned) reasons.push('Active sanctions restrict trade between these countries.');
  if (balanceRatio > 0.1) reasons.push(`${countryName(resolveCountry(world, evaluatorId))} gains a net trade surplus of about ${formatUsdShort(Math.round(balance))} over the contract.`);
  else if (balanceRatio < -0.1) reasons.push(`${countryName(resolveCountry(world, evaluatorId))} carries a net trade deficit of about ${formatUsdShort(Math.round(-balance))} over the contract.`);
  if (duplicatePenalty > 0) reasons.push('Similar active contracts already cover part of this trade.');
  for (const ev of legEvaluations.slice(0, 4)) {
    if (ev.reasons?.[0]) reasons.push(`${ev.productName || ev.productId}: ${ev.reasons[0]}`);
  }
  if (!reasons.length) reasons.push('Terms are assessed against modelled market prices and current trade conditions.');
  return {
    kind: 'package', evaluatorId, score, recommendation, reasons,
    relation: round(relation, 1), sanctioned,
    legs: legEvaluations,
    evaluatorExportTotalUsd: Math.round(evaluatorExportTotal),
    evaluatorImportTotalUsd: Math.round(evaluatorImportTotal),
    netInflowUsd: Math.round(balance),
    totals: offer.totals || null
  };
}

function recomputeOfferTotals(offer) {
  const exportAnnualValueUsd = offer.legs.filter((l) => l.direction === 'export').reduce((sum, l) => sum + l.annualValueUsd, 0);
  const importAnnualValueUsd = offer.legs.filter((l) => l.direction === 'import').reduce((sum, l) => sum + l.annualValueUsd, 0);
  const exportTotalValueUsd = offer.legs.filter((l) => l.direction === 'export').reduce((sum, l) => sum + l.totalValueUsd, 0);
  const importTotalValueUsd = offer.legs.filter((l) => l.direction === 'import').reduce((sum, l) => sum + l.totalValueUsd, 0);
  offer.totals = {
    exportAnnualValueUsd, importAnnualValueUsd, exportTotalValueUsd, importTotalValueUsd,
    annualTradeValueUsd: exportAnnualValueUsd + importAnnualValueUsd,
    totalTradeValueUsd: exportTotalValueUsd + importTotalValueUsd,
    netAnnualValueUsd: exportAnnualValueUsd - importAnnualValueUsd
  };
  offer.annualValueUsd = offer.totals.annualTradeValueUsd;
  offer.totalValueUsd = offer.totals.totalTradeValueUsd;
  offer.exportAnnualValueUsd = exportAnnualValueUsd;
  offer.importAnnualValueUsd = importAnnualValueUsd;
}

export function buildPackageCounterLegs(world, offer, responderId) {
  return offer.legs.map((leg) => {
    const market = Number(leg.marketUnitUsd) || getTradeMarketUnitPrice(world, leg.productId);
    const responderIsBuyer = String(leg.buyerId) === String(responderId);
    const fx = Number(leg.fxRateUsd) || 1;
    let nextUsd = responderIsBuyer
      ? leg.unitPriceUsd * (leg.unitPriceUsd > market * 1.02 ? 0.94 : 0.97)
      : leg.unitPriceUsd * (leg.unitPriceUsd < market * 0.98 ? 1.05 : 1.02);
    nextUsd = clamp(round(nextUsd, 6), market * 0.5, market * 1.8);
    let nextLocal = round(nextUsd / fx, 2);
    if (nextLocal === leg.unitPrice) nextLocal = round(leg.unitPrice * (responderIsBuyer ? 0.99 : 1.01), 2);
    return { ...leg, unitPrice: nextLocal };
  });
}

function respondTradePackage(world, offer, countryId, decision = 'accept', payload = {}, month = null) {
  const expansion = ensureExpansionState(world);
  const trade = expansion.trade;
  const now = month || currentMonth(world);
  const responder = resolveCountry(world, countryId);
  if (!responder) return { ok: false, reason: 'Country not found.' };
  if (offer.status !== 'pending') return { ok: false, reason: `Offer is already ${offer.status}.` };
  const isProposer = String(offer.fromCountryId) === String(countryId);
  const isRecipient = String(offer.toCountryId) === String(countryId);
  if (!isProposer && !isRecipient) return { ok: false, reason: 'Only a party to the package may respond.' };
  if (now > offer.expiresMonth && decision !== 'withdraw' && decision !== 'cancel') {
    offer.status = 'expired';
    offer.history.push(pushTradeHistory({ month: now, actor: String(countryId), action: 'expired', detail: 'Package expired without agreement.' }));
    return { ok: false, reason: 'Offer has expired.' };
  }
  const act = String(decision || 'accept');
  if (act === 'accept') {
    if (pairSanctionsActive(world, offer.fromCountryId, offer.toCountryId)) return { ok: false, reason: 'Active sanctions prohibit this agreement.' };
    if (!offer.lastCounterBy) {
      if (!isRecipient) return { ok: false, reason: 'Only the recipient can accept an unchanged proposal.' };
    } else if (String(offer.lastCounterBy) === String(countryId)) {
      return { ok: false, reason: 'Await the counterparty response to your counteroffer.' };
    }
    const contracts = [];
    for (const leg of offer.legs) {
      const legOffer = {
        id: offer.id,
        fromCountryId: leg.sellerId,
        toCountryId: leg.buyerId,
        productId: leg.productId,
        quantity: leg.quantity,
        unitPrice: leg.unitPriceUsd,
        unitPriceLocal: leg.unitPrice,
        currency: leg.currency || offer.currency || 'USD',
        fxRateUsd: leg.fxRateUsd || offer.fxRateUsd || 1,
        totalValueUsd: leg.totalValueUsd,
        durationMonths: leg.durationMonths,
        deliverySchedule: leg.deliverySchedule,
        paymentTerms: leg.paymentTerms,
        startMonth: offer.startMonth || now,
        packageId: offer.id,
        packageMode: offer.mode,
        legId: leg.id,
        terms: leg.terms || '',
        termsNote: offer.terms || ''
      };
      contracts.push(createTradeContract(world, legOffer, now));
    }
    offer.status = 'accepted';
    offer.decidedMonth = now;
    offer.linkedContractIds = contracts.map((c) => c.id);
    offer.linkedContractId = contracts[0]?.id || null;
    offer.history.push(pushTradeHistory({ month: now, actor: String(countryId), action: 'accepted', detail: `${countryName(responder)} accepted the package; ${contracts.length} contract(s) activated.` }));
    adjustRelation(world, offer.fromCountryId, offer.toCountryId, 1);
    return { ok: true, offer, contract: contracts[0], contracts, message: `Package accepted: ${contracts.length} trade contract(s) signed.` };
  }
  if (act === 'reject') {
    offer.status = 'rejected';
    offer.decidedMonth = now;
    offer.history.push(pushTradeHistory({ month: now, actor: String(countryId), action: 'rejected', detail: `${countryName(responder)} rejected the package.${payload.note ? ` ${String(payload.note).slice(0, 120)}` : ''}` }));
    return { ok: true, offer, message: `Package ${offer.id} rejected.` };
  }
  if (act === 'withdraw' || act === 'cancel') {
    if (!isProposer) return { ok: false, reason: 'Only the proposing country may withdraw a package.' };
    offer.status = 'withdrawn';
    offer.decidedMonth = now;
    offer.history.push(pushTradeHistory({ month: now, actor: String(countryId), action: 'withdrawn', detail: 'Proposer withdrew the package.' }));
    return { ok: true, offer, message: `Package ${offer.id} withdrawn.` };
  }
  if (act === 'counter' || act === 'renegotiate') {
    if (offer.lastCounterBy && String(offer.lastCounterBy) === String(countryId)) return { ok: false, reason: 'A party cannot counter its own counteroffer.' };
    if ((offer.negotiationRound || 0) >= 4) return { ok: false, reason: 'Negotiation round limit reached; accept or reject the package.' };
    const incomingLegs = Array.isArray(payload.legs) ? payload.legs : [];
    const multiplier = Number(payload.unitPriceMultiplier);
    const pctAdjust = Number(payload.priceAdjustPct);
    const nextLegs = offer.legs.map((leg, index) => {
      const patch = incomingLegs.find((l) => l && l.legId === leg.id) || incomingLegs[index] || null;
      const nextQuantity = patch && Number(patch.quantity) > 0 ? round(Number(patch.quantity), 3) : leg.quantity;
      let nextLocal = leg.unitPrice;
      if (patch && Number(patch.unitPrice) > 0) nextLocal = round(Number(patch.unitPrice), 2);
      else if (Number.isFinite(multiplier) && multiplier > 0) nextLocal = round(leg.unitPrice * multiplier, 2);
      else if (Number.isFinite(pctAdjust)) nextLocal = round(leg.unitPrice * (1 + pctAdjust / 100), 2);
      const nextUsd = round(nextLocal * leg.fxRateUsd, 6);
      const market = Number(leg.marketUnitUsd) || getTradeMarketUnitPrice(world, leg.productId);
      if (nextUsd < market * 0.35 || nextUsd > market * 3) throw new Error(`Counter price for ${leg.productName || leg.productId} is outside the plausible negotiating range.`);
      const nextDuration = patch && Number(patch.durationMonths) > 0 ? Math.round(clamp(Number(patch.durationMonths), 1, 120)) : (Number(payload.durationMonths) > 0 ? Math.round(clamp(Number(payload.durationMonths), 1, 120)) : leg.durationMonths);
      const annualValueLocal = round(nextQuantity * nextLocal, 2);
      const annualValueUsd = Math.round(nextQuantity * nextUsd);
      return {
        ...leg,
        quantity: nextQuantity, unitPrice: nextLocal, unitPriceUsd: nextUsd,
        annualValueLocal, annualValueUsd,
        totalValueUsd: Math.round(annualValueUsd * (nextDuration / 12)),
        durationMonths: nextDuration,
        deliverySchedule: patch && TRADE_DELIVERY_SCHEDULES.includes(patch.deliverySchedule) ? patch.deliverySchedule : leg.deliverySchedule,
        paymentTerms: patch && TRADE_PAYMENT_TERMS.includes(patch.paymentTerms) ? patch.paymentTerms : leg.paymentTerms,
        terms: patch && patch.terms != null ? String(patch.terms).slice(0, 240) : leg.terms
      };
    });
    offer.legs = nextLegs;
    if (Number(payload.durationMonths) > 0) offer.durationMonths = Math.round(clamp(Number(payload.durationMonths), 1, 120));
    if (payload.terms != null) offer.terms = String(payload.terms).slice(0, 400);
    recomputeOfferTotals(offer);
    offer.negotiationRound = (offer.negotiationRound || 0) + 1;
    offer.lastCounterBy = String(countryId);
    offer.lastActionMonth = now;
    offer.expiresMonth = addMonths(now, 2);
    offer.history.push(pushTradeHistory({
      month: now, actor: String(countryId), action: 'countered',
      detail: `${countryName(responder)} countered the package: ${offer.legs.length} leg(s), estimated total ${formatUsdShort(offer.totalValueUsd)}.${payload.note ? ` ${String(payload.note).slice(0, 100)}` : ''}`
    }));
    return { ok: true, offer, message: `Counter-package sent to ${countryName(resolveCountry(world, String(countryId) === String(offer.fromCountryId) ? offer.toCountryId : offer.fromCountryId))}.` };
  }
  return { ok: false, reason: 'Unknown response action.' };
}

function createTradeContract(world, offer, month) {
  const expansion = ensureExpansionState(world);
  const trade = expansion.trade;
  const now = month || currentMonth(world);
  const def = PRODUCT_BY_ID[offer.productId];
  const scheduleMonths = SCHEDULE_MONTHS[offer.deliverySchedule] || 3;
  const deliveriesTotal = Math.max(1, Math.floor(offer.durationMonths / scheduleMonths));
  const quantityPerDelivery = round(offer.quantity * (scheduleMonths / 12), 4);
  const contract = {
    id: `trade-${trade.nextContractId++}`,
    offerId: offer.id,
    sellerId: offer.fromCountryId,
    buyerId: offer.toCountryId,
    productId: offer.productId,
    annualQuantity: offer.quantity,
    quantityPerDelivery,
    unitPrice: offer.unitPrice,
    totalValueUsd: offer.totalValueUsd,
    deliverySchedule: offer.deliverySchedule,
    paymentTerms: offer.paymentTerms,
    durationMonths: offer.durationMonths,
    deliveriesTotal,
    deliveriesCompleted: 0,
    missedDeliveries: 0,
    monthsElapsed: 0,
    startMonth: offer.startMonth || now,
    endMonth: addMonths(offer.startMonth || now, offer.durationMonths),
    createdAtMonth: now,
    status: 'active',
    complianceScore: 100,
    lastDeliveryMonth: null,
    penaltiesPaidUsd: 0,
    prepaid: offer.paymentTerms === 'prepaid',
    pendingPayments: [],
    terminatedReason: null,
    renegotiation: null,
    currency: offer.currency || 'USD',
    unitPriceLocal: offer.unitPriceLocal ?? offer.unitPrice,
    fxRateUsd: offer.fxRateUsd || 1,
    packageId: offer.packageId || null,
    packageMode: offer.packageMode || null,
    legId: offer.legId || null,
    terms: offer.terms || '',
    termsNote: offer.termsNote || '',
    history: [pushTradeHistory({ month: now, type: 'signed', detail: `${def.name}: ${offer.durationMonths}-month contract at ${formatUsdShort(offer.unitPrice)}/unit${offer.currency && offer.currency !== 'USD' ? ` (${offer.currency} settlement converted to USD)` : ''}${offer.packageId ? `, package ${offer.packageId}` : ''}.` })]
  };
  if (contract.prepaid) {
    const buyer = resolveCountry(world, contract.buyerId);
    const seller = resolveCountry(world, contract.sellerId);
    if (buyer && seller) {
      try { chargeTreasury(buyer, contract.totalValueUsd); } catch { /* charge guarded */ }
      creditTreasury(seller, contract.totalValueUsd);
      contract.history.unshift(pushTradeHistory({ month: now, type: 'payment', detail: `Prepayment of ${formatUsdShort(contract.totalValueUsd)} settled.` }));
    }
  }
  trade.contracts.push(contract);
  trimTradeState(trade);
  return contract;
}

export function respondTradeOffer(world, offerId, countryId, decision = 'accept', payload = {}, month = null) {
  const expansion = ensureExpansionState(world);
  const trade = expansion.trade;
  const offer = trade.offers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, reason: 'Trade offer not found.' };
  if (offer.kind === 'package') return respondTradePackage(world, offer, countryId, decision, payload, month);
  if (offer.status !== 'pending') return { ok: false, reason: `Offer is already ${offer.status}.` };
  const now = month || currentMonth(world);
  const responder = resolveCountry(world, countryId);
  if (!responder) return { ok: false, reason: 'Country not found.' };
  const isBuyer = String(offer.toCountryId) === String(countryId);
  const isSeller = String(offer.fromCountryId) === String(countryId);
  if (!isBuyer && !isSeller) return { ok: false, reason: 'Only a party to the offer may respond.' };
  if (now > offer.expiresMonth && decision !== 'withdraw' && decision !== 'cancel') {
    offer.status = 'expired';
    offer.history.push(pushTradeHistory({ month: now, actor: String(countryId), action: 'expired', detail: 'Offer expired without agreement.' }));
    return { ok: false, reason: 'Offer has expired.' };
  }
  const act = String(decision || 'accept');
  if (act === 'accept') {
    if (isSeller && offer.lastCounterBy !== String(offer.toCountryId)) return { ok: false, reason: 'Seller cannot accept its own offer; await the buyer.' };
    const def = PRODUCT_BY_ID[offer.productId];
    offer.status = 'accepted';
    offer.decidedMonth = now;
    offer.history.push(pushTradeHistory({ month: now, actor: String(countryId), action: 'accepted', detail: `${countryName(responder)} accepted the offer.` }));
    const contract = createTradeContract(world, offer, now);
    offer.linkedContractId = contract.id;
    return { ok: true, offer, contract, message: `Trade contract ${contract.id} signed for ${def.name}.` };
  }
  if (act === 'reject') {
    offer.status = 'rejected';
    offer.decidedMonth = now;
    offer.history.push(pushTradeHistory({ month: now, actor: String(countryId), action: 'rejected', detail: `${countryName(responder)} rejected the offer.${payload.note ? ` ${String(payload.note).slice(0, 120)}` : ''}` }));
    return { ok: true, offer, message: `Offer ${offer.id} rejected.` };
  }
  if (act === 'withdraw' || act === 'cancel') {
    if (!isSeller) return { ok: false, reason: 'Only the seller may withdraw an offer.' };
    offer.status = 'withdrawn';
    offer.decidedMonth = now;
    offer.history.push(pushTradeHistory({ month: now, actor: String(countryId), action: 'withdrawn', detail: 'Seller withdrew the offer.' }));
    return { ok: true, offer, message: `Offer ${offer.id} withdrawn.` };
  }
  if (act === 'counter' || act === 'renegotiate') {
    if (offer.lastCounterBy && String(offer.lastCounterBy) === String(countryId)) return { ok: false, reason: 'A party cannot counter its own counteroffer.' };
    if ((offer.negotiationRound || 0) >= 3) return { ok: false, reason: 'Negotiation round limit reached; accept or reject the offer.' };
    const def = PRODUCT_BY_ID[offer.productId];
    const nextQty = Number.isFinite(Number(payload.quantity)) && Number(payload.quantity) > 0 ? round(Number(payload.quantity), 3) : offer.quantity;
    const nextPrice = Number.isFinite(Number(payload.unitPrice)) && Number(payload.unitPrice) > 0 ? round(Number(payload.unitPrice), 2) : offer.unitPrice;
    const nextSchedule = TRADE_DELIVERY_SCHEDULES.includes(payload.deliverySchedule) ? payload.deliverySchedule : offer.deliverySchedule;
    const nextTerms = TRADE_PAYMENT_TERMS.includes(payload.paymentTerms) ? payload.paymentTerms : offer.paymentTerms;
    const nextDuration = Number.isFinite(Number(payload.durationMonths)) ? Math.round(clamp(Number(payload.durationMonths), 1, 120)) : offer.durationMonths;
    const marketUnit = getTradeMarketUnitPrice(world, offer.productId);
    if (nextPrice < marketUnit * 0.35 || nextPrice > marketUnit * 3) return { ok: false, reason: 'Counter price is outside the plausible negotiating range.' };
    offer.quantity = nextQty;
    offer.unitPrice = nextPrice;
    offer.deliverySchedule = nextSchedule;
    offer.paymentTerms = nextTerms;
    offer.durationMonths = nextDuration;
    offer.annualValueUsd = Math.round(nextQty * nextPrice);
    offer.totalValueUsd = Math.round(nextQty * nextPrice * (nextDuration / 12));
    offer.negotiationRound = (offer.negotiationRound || 0) + 1;
    offer.lastCounterBy = String(countryId);
    offer.lastActionMonth = now;
    offer.expiresMonth = addMonths(now, 2);
    offer.history.push(pushTradeHistory({
      month: now, actor: String(countryId), action: 'countered',
      detail: `${countryName(responder)} countered: ${nextQty} ${def.displayUnit} at ${formatUsdShort(nextPrice)} per unit, ${nextSchedule}, ${nextTerms}.`
    }));
    return { ok: true, offer, message: `Counter-offer sent to ${countryName(resolveCountry(world, offer.fromCountryId))}.` };
  }
  return { ok: false, reason: 'Unknown response action.' };
}

export function renegotiateContract(world, contractId, countryId, changes = {}, month = null) {
  const expansion = ensureExpansionState(world);
  const contract = expansion.trade.contracts.find((c) => c.id === contractId);
  if (!contract) return { ok: false, reason: 'Contract not found.' };
  if (contract.status !== 'active') return { ok: false, reason: `Only active contracts can be renegotiated (currently ${contract.status}).` };
  if (![String(contract.buyerId), String(contract.sellerId)].includes(String(countryId))) return { ok: false, reason: 'Only contract parties may request renegotiation.' };
  const now = month || currentMonth(world);
  const requestedBy = String(countryId);
  const marketUnit = getTradeMarketUnitPrice(world, contract.productId);
  const proposed = {
    unitPrice: Number.isFinite(Number(changes.unitPrice)) && Number(changes.unitPrice) > 0 ? round(clamp(Number(changes.unitPrice), marketUnit * 0.35, marketUnit * 3), 2) : contract.unitPrice,
    quantity: Number.isFinite(Number(changes.quantity)) && Number(changes.quantity) > 0 ? round(Number(changes.quantity), 3) : contract.annualQuantity,
    deliverySchedule: TRADE_DELIVERY_SCHEDULES.includes(changes.deliverySchedule) ? changes.deliverySchedule : contract.deliverySchedule,
    paymentTerms: TRADE_PAYMENT_TERMS.includes(changes.paymentTerms) ? changes.paymentTerms : contract.paymentTerms,
    durationMonths: Number.isFinite(Number(changes.durationMonths)) ? Math.round(clamp(Number(changes.durationMonths), contract.monthsElapsed + 1, 120)) : contract.durationMonths
  };
  contract.renegotiation = { requestedBy, requestedMonth: now, proposed, status: 'pending', note: String(changes.note || '').slice(0, 200) };
  contract.history.unshift(pushTradeHistory({
    month: now, type: 'renegotiation-requested', actor: requestedBy,
    detail: `Requested terms: price ${formatUsdShort(proposed.unitPrice)}, annual volume ${proposed.quantity}, ${proposed.deliverySchedule}, ${proposed.paymentTerms}.`
  }));
  return { ok: true, contract, renegotiation: contract.renegotiation, message: 'Renegotiation request sent to the counterparty.' };
}

export function respondRenegotiation(world, contractId, countryId, accept = true, month = null) {
  const expansion = ensureExpansionState(world);
  const contract = expansion.trade.contracts.find((c) => c.id === contractId);
  if (!contract) return { ok: false, reason: 'Contract not found.' };
  const reneg = contract.renegotiation;
  if (!reneg || reneg.status !== 'pending') return { ok: false, reason: 'No pending renegotiation on this contract.' };
  if (String(reneg.requestedBy) === String(countryId)) return { ok: false, reason: 'The requesting party cannot accept its own renegotiation request.' };
  if (![String(contract.buyerId), String(contract.sellerId)].includes(String(countryId))) return { ok: false, reason: 'Only contract parties may respond.' };
  const now = month || currentMonth(world);
  if (accept) {
    const p = reneg.proposed;
    const scheduleMonths = SCHEDULE_MONTHS[p.deliverySchedule] || 3;
    contract.unitPrice = p.unitPrice;
    contract.annualQuantity = p.quantity;
    contract.quantityPerDelivery = round(p.quantity * (scheduleMonths / 12), 4);
    contract.deliverySchedule = p.deliverySchedule;
    contract.paymentTerms = p.paymentTerms;
    contract.durationMonths = Math.max(contract.monthsElapsed + 1, p.durationMonths);
    contract.totalValueUsd = Math.round(p.quantity * p.unitPrice * (contract.durationMonths / 12));
    contract.endMonth = addMonths(contract.startMonth, contract.durationMonths);
    contract.deliveriesTotal = Math.max(1, Math.floor(contract.durationMonths / scheduleMonths));
    reneg.status = 'accepted';
    reneg.resolvedMonth = now;
    contract.history.unshift(pushTradeHistory({ month: now, type: 'renegotiated', actor: String(countryId), detail: 'Counterparty accepted revised terms.' }));
    return { ok: true, contract, message: `Contract ${contract.id} terms updated.` };
  }
  reneg.status = 'rejected';
  reneg.resolvedMonth = now;
  contract.history.unshift(pushTradeHistory({ month: now, type: 'renegotiation-rejected', actor: String(countryId), detail: 'Counterparty rejected revised terms.' }));
  return { ok: true, contract, message: 'Renegotiation rejected; original terms remain in force.' };
}

function applyTradeNonCompliance(world, contract, nonCompliantId, injuredId, deliveryValue, month, reason) {
  const actor = resolveCountry(world, nonCompliantId);
  const injured = resolveCountry(world, injuredId);
  const penalty = Math.round(deliveryValue * (contract.prepaid ? 0.16 : 0.09));
  contract.missedDeliveries = (contract.missedDeliveries || 0) + 1;
  contract.complianceScore = Math.max(0, (contract.complianceScore || 100) - (reason === 'shortfall' ? 22 : 32));
  contract.penaltiesPaidUsd = (contract.penaltiesPaidUsd || 0) + penalty;
  if (actor) {
    try { chargeTreasury(actor, penalty); } catch { /* guarded */ }
    const state = ensureStatecraft(world, actor);
    const minister = state.ministries.find((m) => m.ministryId === 'foreign-affairs');
    pushMinisterDecision(actor, minister, {
      month, type: 'trade', title: `Trade non-compliance: ${contract.id}`,
      detail: `Failed to deliver ${contract.productId} to ${countryName(injured)}. Penalty ${formatUsdShort(penalty)} paid.`, effects: {}
    });
    if (actor.diplomacy) actor.diplomacy.reputation = clamp(round((actor.diplomacy.reputation ?? 50) - 3, 2), 0, 100);
  }
  if (injured) creditTreasury(injured, penalty);
  adjustRelation(world, nonCompliantId, injuredId, -7);
  contract.history.unshift(pushTradeHistory({
    month, type: 'non-compliance', actor: String(nonCompliantId),
    detail: `${reason === 'shortfall' ? 'Contract shortfall' : 'Missed delivery'} on ${contract.productId}. Penalty ${formatUsdShort(penalty)} paid to ${countryName(injured)}.`
  }));
  contract.terminatedReason = reason === 'shortfall' ? 'Delivery shortfall at contract end' : null;
}

function settleContractPayment(world, contract, amount, month, note = 'Delivery payment') {
  const buyer = resolveCountry(world, contract.buyerId);
  const seller = resolveCountry(world, contract.sellerId);
  if (!buyer || !seller) return;
  try { chargeTreasury(buyer, amount); } catch { /* guarded */ }
  creditTreasury(seller, amount);
  contract.history.unshift(pushTradeHistory({ month, type: 'payment', detail: `${note}: ${formatUsdShort(amount)} settled.` }));
}

function advanceContractMonth(world, contract, month) {
  if (contract.status !== 'active') return;
  const seller = resolveCountry(world, contract.sellerId);
  const buyer = resolveCountry(world, contract.buyerId);
  if (!seller || !buyer) { contract.status = 'terminated'; contract.terminatedReason = 'Party no longer exists'; return; }
  const def = PRODUCT_BY_ID[contract.productId];
  const scheduleMonths = SCHEDULE_MONTHS[contract.deliverySchedule] || 3;
  if (contract.prepayment == null) contract.prepaid = contract.paymentTerms === 'prepaid';

  for (const payment of contract.pendingPayments || []) {
    if (!payment.paid && month >= payment.dueMonth) {
      settleContractPayment(world, contract, payment.amountUsd, month, 'Deferred payment');
      payment.paid = true;
    }
  }
  contract.pendingPayments = (contract.pendingPayments || []).filter((p) => !p.paid);

  if (contract.renegotiation?.status === 'pending') {
    contract.renegotiation.monthsOpen = (contract.renegotiation.monthsOpen || 0) + 1;
    if (contract.renegotiation.monthsOpen > 2) {
      contract.renegotiation.status = 'expired';
      contract.history.unshift(pushTradeHistory({ month, type: 'renegotiation-expired', detail: 'Renegotiation request lapsed; original terms continue.' }));
    }
    contract.monthsElapsed += 1;
    return;
  }

  contract.monthsElapsed += 1;
  const sellerState = ensureStatecraft(world, seller);
  if (!sellerState.production?.sectors?.[contract.productId]) recalculateProduction(world, seller, month);
  const sector = sellerState.production.sectors[contract.productId];
  const deliveryMonth = contract.monthsElapsed % scheduleMonths === 0 || contract.deliveriesTotal === 1;
  if (deliveryMonth) {
    const qty = contract.quantityPerDelivery;
    const deliveryValue = Math.round(qty * contract.unitPrice);
    const available = sector?.exportAvailable || 0;
    const canDeliver = sector && available + 1e-6 >= qty * 0.98;
    if (!canDeliver) {
      applyTradeNonCompliance(world, contract, contract.sellerId, contract.buyerId, deliveryValue, month, 'missed');
      bumpInflation(buyer, clamp(deliveryValue / Math.max(1, Number(buyer.economy.gdp) || 1) * 100 * 0.1, 0, 0.12));
      buyer.government.approval = clamp(round((buyer.government.approval ?? 50) - 0.25, 2), 0, 100);
      if (contract.missedDeliveries >= 2 || contract.complianceScore <= 40) {
        contract.status = 'breached';
        contract.terminatedReason ||= 'Repeated non-delivery';
        contract.history.unshift(pushTradeHistory({ month, type: 'terminated', detail: 'Contract terminated for repeated non-delivery.' }));
      } else {
        contract.history.unshift(pushTradeHistory({ month, type: 'delivery-missed', detail: `Seller could not deliver ${qty} ${def.displayUnit}; compliance score ${contract.complianceScore}.` }));
      }
    } else {
      sector.exportAvailable = round(Math.max(0, available - qty), 4);
      sector.exportsValueUsd = Math.round(sector.exportAvailable * sector.price * sector.quantityScale);
      contract.deliveriesCompleted += 1;
      contract.lastDeliveryMonth = month;
      contract.complianceScore = Math.min(100, (contract.complianceScore || 100) + 2);
      bumpGrowth(seller, clamp(deliveryValue / Math.max(1, Number(seller.economy.gdp) || 1) * 100 * 0.018, -0.15, 0.2));
      adjustRelation(world, contract.sellerId, contract.buyerId, 0.25);
      contract.history.unshift(pushTradeHistory({ month, type: 'delivery', detail: `Delivered ${qty} ${def.displayUnit} (${formatUsdShort(deliveryValue)}).` }));
      if (contract.prepaid) {
        /* prepayment already settled */
      } else if (contract.paymentTerms === 'net-30') {
        contract.pendingPayments.push({ dueMonth: addMonths(month, 1), amountUsd: deliveryValue, paid: false });
      } else {
        settleContractPayment(world, contract, deliveryValue, month, contract.paymentTerms === 'letter-of-credit' ? 'Letter-of-credit settlement' : 'On-delivery payment');
        if (contract.paymentTerms === 'letter-of-credit') {
          const fee = Math.round(deliveryValue * 0.01);
          try { chargeTreasury(buyer, fee); } catch { /* guarded */ }
        }
      }
      if (contract.deliveriesCompleted >= contract.deliveriesTotal) {
        contract.status = 'completed';
        contract.completedMonth = month;
        contract.history.unshift(pushTradeHistory({ month, type: 'completed', detail: 'All scheduled deliveries completed.' }));
        adjustRelation(world, contract.sellerId, contract.buyerId, 1.5);
      }
    }
  }
  if (contract.status === 'active' && contract.monthsElapsed >= contract.durationMonths && contract.deliveriesCompleted < contract.deliveriesTotal) {
    const shortfallValue = Math.round((contract.deliveriesTotal - contract.deliveriesCompleted) * contract.quantityPerDelivery * contract.unitPrice);
    applyTradeNonCompliance(world, contract, contract.sellerId, contract.buyerId, Math.min(shortfallValue, contract.quantityPerDelivery * contract.unitPrice * 2), month, 'shortfall');
    contract.status = 'breached';
    contract.terminatedReason = 'Delivery shortfall at contract end';
    contract.history.unshift(pushTradeHistory({ month, type: 'terminated', detail: 'Contract ended with undelivered obligations; breach recorded.' }));
  }
  if (contract.monthsElapsed > contract.durationMonths + 6 && contract.status === 'active') {
    contract.status = 'expired';
    contract.terminatedReason = 'Contract horizon elapsed';
  }
}

export function advanceTradeMonth(world, month, opts = {}) {
  const expansion = ensureExpansionState(world);
  const trade = expansion.trade;
  const playerId = opts.playerCountryId != null ? String(opts.playerCountryId) : null;
  for (const contract of [...trade.contracts]) advanceContractMonth(world, contract, month);
  for (const offer of [...trade.offers]) {
    if (offer.status !== 'pending') continue;
    if (month > offer.expiresMonth) {
      offer.status = 'expired';
      offer.history.push(pushTradeHistory({ month, actor: 'system', action: 'expired', detail: 'Offer lapsed after two months without agreement.' }));
      continue;
    }
    const isPackage = offer.kind === 'package';
    // After a counter, the other party is the responder; otherwise the recipient responds.
    const responderId = !offer.lastCounterBy
      ? String(offer.toCountryId)
      : (String(offer.lastCounterBy) === String(offer.fromCountryId) ? String(offer.toCountryId) : String(offer.fromCountryId));
    const responder = resolveCountry(world, responderId);
    if (!responder) continue;
    const responderIsPlayer = playerId && String(responder.id) === playerId;
    if (responderIsPlayer) continue;
    if (month <= (offer.lastActionMonth || offer.createdAtMonth)) continue;
    if (offer.aiResolvedMonth === month) continue;
    const evaluation = isPackage ? evaluateTradePackage(world, offer, String(responder.id)) : evaluateTradeOffer(world, offer, String(responder.id));
    offer.aiResolvedMonth = month;
    if (evaluation.recommendation === 'accept') {
      respondTradeOffer(world, offer.id, responder.id, 'accept', {}, month);
    } else if (evaluation.recommendation === 'reject' || (offer.negotiationRound || 0) >= (isPackage ? 4 : 3)) {
      respondTradeOffer(world, offer.id, responder.id, 'reject', { note: evaluation.reasons[0] || '' }, month);
    } else if (isPackage) {
      const counterLegs = buildPackageCounterLegs(world, offer, String(responder.id));
      respondTradeOffer(world, offer.id, responder.id, 'counter', { legs: counterLegs, note: evaluation.reasons[0] || 'Counterparty proposed adjusted package terms.' }, month);
    } else {
      const marketUnit = evaluation.marketUnitPrice;
      const responderIsBuyer = String(offer.toCountryId) === String(responder.id);
      const nextPrice = responderIsBuyer
        ? clamp(offer.unitPrice * (offer.unitPrice > marketUnit * 1.02 ? 0.94 : 0.97), marketUnit * 0.5, marketUnit * 1.8)
        : clamp(offer.unitPrice * (offer.unitPrice < marketUnit * 0.98 ? 1.05 : 1.02), marketUnit * 0.5, marketUnit * 1.8);
      let counterPrice = round(nextPrice, 2);
      if (counterPrice === offer.unitPrice) counterPrice = round(offer.unitPrice * (responderIsBuyer ? 0.99 : 1.01), 2);
      respondTradeOffer(world, offer.id, responder.id, 'counter', {
        unitPrice: counterPrice,
        quantity: round(offer.quantity * (responderIsBuyer && evaluation.buyerCoverage > 0.6 ? 0.9 : 1), 3),
        note: 'Counterparty proposed adjusted terms based on market and availability.'
      }, month);
    }
  }
  trade.lastUpdatedMonth = month;
  trimTradeState(trade);
}

export function generateAITradeOffers(world, month, opts = {}) {
  const expansion = ensureExpansionState(world);
  const trade = expansion.trade;
  const playerId = opts.playerCountryId != null ? String(opts.playerCountryId) : null;
  const maxOffers = Math.max(0, Number(opts.maxOffers ?? 3));
  if (maxOffers <= 0) return [];
  const countries = Object.values(world.countries || {}).filter((c) => Number(c.economy?.gdp) > 0);
  if (countries.length < 2) return [];
  const existingPairs = new Set(trade.offers.filter((o) => o.status === 'pending').map((o) => `${o.fromCountryId}|${o.toCountryId}|${o.productId}`));
  const activePairs = new Set(trade.contracts.filter((c) => c.status === 'active').map((c) => `${c.sellerId}|${c.buyerId}|${c.productId}`));
  const pendingForPlayer = playerId ? trade.offers.filter((o) => o.toCountryId === playerId && o.status === 'pending').length : 0;
  const created = [];
  const sorted = [...countries].sort((a, b) => (b.economy.gdp || 0) - (a.economy.gdp || 0));
  const pool = sorted.slice(0, Math.min(36, sorted.length));
  for (let attempt = 0; attempt < 26 && created.length < maxOffers; attempt += 1) {
    const key = `${month}|tradeai|${attempt}`;
    const seller = pool[Math.floor(seeded(`${key}|seller`, 0, pool.length))];
    if (playerId && String(seller?.id) === playerId) continue;
    const product = PRODUCT_DEFS[Math.floor(seeded(`${key}|product`, 0, PRODUCT_DEFS.length))];
    if (!seller || !product || product.id === 'electricity' || product.id === 'military-equipment') continue;
    const sellerSector = getTradeSector(world, seller, product.id);
    if (!sellerSector || sellerSector.exportAvailable <= 0.02) continue;
    const buyerCandidates = pool.filter((c) => {
      if (String(c.id) === String(seller.id)) return false;
      if (String(c.id) === playerId && pendingForPlayer + created.filter((o) => o.toCountryId === playerId).length >= 4) return false;
      const sector = getTradeSector(world, c, product.id);
      return sector && sector.importNeed > Math.max(0.01, sellerSector.exportAvailable * 0.3);
    });
    if (!buyerCandidates.length) continue;
    const buyer = buyerCandidates[Math.floor(seeded(`${key}|buyer`, 0, buyerCandidates.length))];
    const pairKey = `${seller.id}|${buyer.id}|${product.id}`;
    if (existingPairs.has(pairKey) || activePairs.has(pairKey)) continue;
    const buyerSector = getTradeSector(world, buyer, product.id);
    const quantity = round(clamp(Math.min(sellerSector.exportAvailable * 0.35, buyerSector.importNeed * 0.4), 0.02, 400), 2);
    const schedule = ['quarterly', 'monthly', 'annual'][Math.floor(seeded(`${key}|sched`, 0, 3))];
    const terms = ['on-delivery', 'letter-of-credit', 'net-30'][Math.floor(seeded(`${key}|terms`, 0, 3))];
    const marketUnit = getTradeMarketUnitPrice(world, product.id);
    const unitPrice = round(marketUnit * (0.97 + seeded(`${key}|price`, 0, 0.1)), 2);
    const origin = 'ai';
    const sellerState = seller.statecraft || null;
    const sellerMinister = sellerState?.ministries?.find((m) => m.ministryId === 'foreign-affairs') || null;
    const offer = {
      id: `offer-${trade.nextOfferId++}`,
      fromCountryId: String(seller.id), toCountryId: String(buyer.id), productId: product.id,
      quantity, unitPrice, annualValueUsd: Math.round(quantity * unitPrice),
      totalValueUsd: Math.round(quantity * unitPrice), deliverySchedule: schedule, paymentTerms: terms,
      durationMonths: 12, startMonth: month, createdAtMonth: month, expiresMonth: addMonths(month, 2),
      status: 'pending', origin, negotiationRound: 0, lastCounterBy: null, linkedContractId: null,
      decisionNote: `${countryName(seller)} government trade promotion agency offer.`,
      history: [pushTradeHistory({
        month, actor: String(seller.id), action: 'proposed',
        detail: `${countryName(seller)} offered ${quantity} ${product.displayUnit} of ${product.name} to ${countryName(buyer)} at ${formatUsdShort(unitPrice)} per unit.`
      })]
    };
    trade.offers.push(offer);
    existingPairs.add(pairKey);
    pushMinisterDecision(seller, sellerMinister, {
      month, type: 'trade', title: `Export offer to ${countryName(buyer)}`,
      detail: `${product.name}: ${quantity} ${product.displayUnit} at ${formatUsdShort(unitPrice)}.`, effects: {}
    });
    created.push(offer);
    if (!(playerId && String(buyer.id) === playerId)) {
      const evaluation = evaluateTradeOffer(world, offer, String(buyer.id));
      if (evaluation.recommendation === 'accept') respondTradeOffer(world, offer.id, buyer.id, 'accept', {}, month);
      else if (evaluation.recommendation === 'reject') respondTradeOffer(world, offer.id, buyer.id, 'reject', { note: evaluation.reasons[0] }, month);
      else {
        const counterPrice = round(clamp(unitPrice * 0.95, marketUnit * 0.5, marketUnit * 1.8), 2);
        respondTradeOffer(world, offer.id, buyer.id, 'counter', { unitPrice: counterPrice, note: 'Buyer requested a price adjustment.' }, month);
        // AI seller evaluates counter immediately if it still clears its threshold
        const counterEval = evaluateTradeOffer(world, offer, String(seller.id));
        if (counterEval.recommendation === 'accept') respondTradeOffer(world, offer.id, seller.id, 'accept', {}, month);
      }
    }
  }
  const packages = generateAITradePackages(world, month, { playerCountryId: playerId, maxPackages: opts.maxPackages ?? 1 });
  created.push(...packages);
  trimTradeState(trade);
  return created;
}

export function generateAITradePackages(world, month, opts = {}) {
  const expansion = ensureExpansionState(world);
  const trade = expansion.trade;
  const playerId = opts.playerCountryId != null ? String(opts.playerCountryId) : null;
  const maxPackages = Math.max(0, Number(opts.maxPackages ?? 1));
  if (maxPackages <= 0) return [];
  const countries = Object.values(world.countries || {}).filter((c) => Number(c.economy?.gdp) > 0);
  if (countries.length < 2) return [];
  const sorted = [...countries].sort((a, b) => (b.economy.gdp || 0) - (a.economy.gdp || 0)).slice(0, 24);
  const existing = new Set();
  for (const o of trade.offers) {
    if (o.status !== 'pending') continue;
    existing.add(`${o.fromCountryId}|${o.toCountryId}|package`);
    for (const leg of o.legs || []) existing.add(`${o.fromCountryId}|${o.toCountryId}|${leg.productId}`);
    if (o.productId) existing.add(`${o.fromCountryId}|${o.toCountryId}|${o.productId}`);
  }
  for (const c of trade.contracts) {
    if (c.status === 'active') existing.add(`${c.sellerId}|${c.buyerId}|${c.productId}|active`);
  }
  const pendingToPlayer = playerId ? trade.offers.filter((o) => o.toCountryId === playerId && o.status === 'pending' && o.kind === 'package').length : 0;
  const usableProducts = PRODUCT_DEFS.filter((p) => p.id !== 'electricity' && p.id !== 'military-equipment');
  const created = [];
  for (let attempt = 0; attempt < 24 && created.length < maxPackages; attempt += 1) {
    const key = `${month}|pkgai|${attempt}`;
    const seller = sorted[Math.floor(seeded(`${key}|seller`, 0, sorted.length))];
    if (!seller) continue;
    if (playerId && String(seller.id) === playerId) continue;
    const product = usableProducts[Math.floor(seeded(`${key}|product`, 0, usableProducts.length))];
    if (!product) continue;
    const sellerSector = getTradeSector(world, seller, product.id);
    if (!sellerSector || sellerSector.exportAvailable <= 0.02) continue;
    const buyerCandidates = sorted.filter((c) => {
      if (String(c.id) === String(seller.id)) return false;
      if (playerId && String(c.id) === playerId && pendingToPlayer + created.filter((o) => o.toCountryId === playerId).length >= 3) return false;
      if (existing.has(`${seller.id}|${c.id}|package`) || existing.has(`${seller.id}|${c.id}|${product.id}`)) return false;
      if (existing.has(`${seller.id}|${c.id}|${product.id}|active`)) return false;
      const sector = getTradeSector(world, c, product.id);
      return sector && sector.importNeed > Math.max(0.01, sellerSector.exportAvailable * 0.25);
    });
    if (!buyerCandidates.length) continue;
    const buyer = buyerCandidates[Math.floor(seeded(`${key}|buyer`, 0, buyerCandidates.length))];
    const buyerSector = getTradeSector(world, buyer, product.id);
    if (!buyerSector) continue;
    const qty1 = round(clamp(Math.min(sellerSector.exportAvailable * 0.3, buyerSector.importNeed * 0.4), 0.02, 300), 2);
    const market1 = getTradeMarketUnitPrice(world, product.id) || product.pricePerUnit * product.quantityScale;
    const price1Usd = round(clamp(market1 * (0.96 + seeded(`${key}|p1`, 0, 0.07)), 0.01, 1e15), 2);
    const rawLegs = [{ direction: 'export', productId: product.id, quantity: qty1, unitPrice: price1Usd, deliverySchedule: 'quarterly', paymentTerms: ['on-delivery', 'letter-of-credit'][Math.floor(seeded(`${key}|pay`, 0, 2))], terms: 'Long-term supply with quarterly review.' }];
    const relation = tradeRelation(world, seller.id, buyer.id);
    if (seeded(`${key}|recip`, 0, 1) < 0.55 && relation >= -20) {
      const candidates2 = usableProducts.filter((p) => p.id !== product.id);
      for (const p2def of candidates2) {
        const buyerSurplus = getTradeSector(world, buyer, p2def.id);
        const sellerNeed = getTradeSector(world, seller, p2def.id);
        if (!buyerSurplus || !sellerNeed) continue;
        if (buyerSurplus.exportAvailable <= 0.03 || sellerNeed.importNeed <= 0.02) continue;
        if (existing.has(`${buyer.id}|${seller.id}|${p2def.id}|active`)) continue;
        const qty2 = round(clamp(Math.min(buyerSurplus.exportAvailable * 0.25, sellerNeed.importNeed * 0.35), 0.02, 200), 2);
        const market2 = getTradeMarketUnitPrice(world, p2def.id) || p2def.pricePerUnit * p2def.quantityScale;
        const price2Usd = round(clamp(market2 * (0.97 + seeded(`${key}|p2`, 0, 0.06)), 0.01, 1e15), 2);
        rawLegs.push({ direction: 'import', productId: p2def.id, quantity: qty2, unitPrice: price2Usd, deliverySchedule: 'quarterly', paymentTerms: 'on-delivery', terms: 'Reciprocal supply commitment.' });
        break;
      }
    }
    const durationMonths = [24, 36, 60][Math.floor(seeded(`${key}|dur`, 0, 3))];
    const currency = ['USD', 'USD', 'EUR', 'CNY', 'GBP'][Math.floor(seeded(`${key}|cur`, 0, 5))];
    const fx = TRADE_CURRENCIES[currency].usdPerUnit;
    const legs = rawLegs.map((leg) => ({ ...leg, unitPrice: round(leg.unitPrice / fx, 2) }));
    const mode = legs.length === 1 ? 'export-only' : 'reciprocal';
    const result = proposeTradePackage(world, seller.id, {
      toCountryId: buyer.id, mode, legs, currency, durationMonths,
      terms: 'Government-backed long-term trade package proposed by the exporting country.',
      origin: 'ai'
    }, month);
    if (!result.ok) continue;
    const offer = result.offer;
    existing.add(`${seller.id}|${buyer.id}|package`);
    created.push(offer);
    if (!(playerId && String(buyer.id) === playerId)) {
      const eval1 = evaluateTradePackage(world, offer, String(buyer.id));
      if (eval1.recommendation === 'accept') {
        respondTradeOffer(world, offer.id, buyer.id, 'accept', {}, month);
      } else if (eval1.recommendation === 'reject') {
        respondTradeOffer(world, offer.id, buyer.id, 'reject', { note: eval1.reasons[0] || '' }, month);
      } else {
        const counterLegs = buildPackageCounterLegs(world, offer, String(buyer.id));
        respondTradeOffer(world, offer.id, buyer.id, 'counter', { legs: counterLegs, note: eval1.reasons[0] || '' }, month);
        const eval2 = evaluateTradePackage(world, offer, String(seller.id));
        if (eval2.recommendation === 'accept') respondTradeOffer(world, offer.id, seller.id, 'accept', {}, month);
        else if (eval2.recommendation === 'reject') respondTradeOffer(world, offer.id, seller.id, 'reject', { note: eval2.reasons[0] || '' }, month);
      }
    }
  }
  return created;
}

export function suggestTradePartners(world, countryId, productId, direction = 'export') {
  const country = resolveCountry(world, countryId);
  const def = PRODUCT_BY_ID[productId];
  if (!country || !def) return [];
  const rows = [];
  for (const other of Object.values(world.countries || {})) {
    if (String(other.id) === String(country.id) || !(Number(other.economy?.gdp) > 0)) continue;
    const sector = getTradeSector(world, other, productId);
    if (!sector) continue;
    const amount = direction === 'export' ? sector.importNeed : sector.exportAvailable;
    if (amount <= 0.005) continue;
    rows.push({
      countryId: String(other.id), name: countryName(other), iso3: countryIso3(other),
      available: round(amount, 3), relation: round(tradeRelation(world, country.id, other.id), 1),
      sanctioned: hasActiveSanctions(world, other.id)
    });
  }
  rows.sort((a, b) => b.available - a.available || b.relation - a.relation);
  return rows.slice(0, 10);
}

export function getTradeOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureStatecraft(world, country);
  if (!state.production?.sectors || !Object.keys(state.production.sectors).length) recalculateProduction(world, country);
  const expansion = ensureExpansionState(world);
  const trade = expansion.trade;
  const id = String(country.id);
  const incomingOffers = trade.offers.filter((o) => o.toCountryId === id && o.status === 'pending').slice().reverse();
  const outgoingOffers = trade.offers.filter((o) => o.fromCountryId === id && o.status === 'pending').slice().reverse();
  const sellerContracts = trade.contracts.filter((c) => c.sellerId === id);
  const buyerContracts = trade.contracts.filter((c) => c.buyerId === id);
  const activeContracts = [...sellerContracts, ...buyerContracts].filter((c) => c.status === 'active');
  const sectors = Object.values(state.production.sectors);
  const exportsValue = sectors.reduce((sum, s) => sum + (s.exportsValueUsd || 0), 0);
  const importsValue = sectors.reduce((sum, s) => sum + (s.importsValueUsd || 0), 0);
  const markets = ensureMarkets(world);
  return {
    countryId: id,
    incomingOffers,
    outgoingOffers,
    offers: trade.offers.filter((o) => o.fromCountryId === id || o.toCountryId === id).slice(-30).reverse(),
    contracts: [...sellerContracts, ...buyerContracts].slice().reverse(),
    activeContracts,
    sectors: sectors.map((s) => ({
      ...s,
      marketUnitPrice: round(markets[s.id].price * s.quantityScale, 2),
      marketChangePct: markets[s.id].monthlyPriceChangePct,
      exportCapacity: s.exportAvailable,
      importRequirement: s.importNeed
    })),
    markets: PRODUCT_DEFS.map((def) => ({ ...markets[def.id], unitPriceNow: round(markets[def.id].price * def.quantityScale, 2) })),
    exportsValue,
    importsValue,
    tradeBalance: exportsValue - importsValue,
    tariffRatePct: country.trade?.tariffRatePct ?? 0,
    lastUpdatedMonth: trade.lastUpdatedMonth,
    deliverySchedules: TRADE_DELIVERY_SCHEDULES,
    paymentTerms: TRADE_PAYMENT_TERMS,
    currencies: Object.values(TRADE_CURRENCIES),
    currencyNote: TRADE_CURRENCY_NOTE,
    packageModes: TRADE_PACKAGE_MODES
  };
}

export function getPartnerTradeProfile(world, countryId, partnerId) {
  const self = resolveCountry(world, countryId);
  const partner = resolveCountry(world, partnerId);
  if (!self || !partner || String(self.id) === String(partner.id)) return null;
  const selfState = ensureStatecraft(world, self);
  const partnerState = ensureStatecraft(world, partner);
  if (!selfState.production?.sectors || !Object.keys(selfState.production.sectors).length) recalculateProduction(world, self);
  if (!partnerState.production?.sectors || !Object.keys(partnerState.production.sectors).length) recalculateProduction(world, partner);
  const expansion = ensureExpansionState(world);
  const trade = expansion.trade;
  const markets = ensureMarkets(world);
  const id = String(self.id);
  const pid = String(partner.id);
  const sectors = PRODUCT_DEFS.map((def) => {
    const selfSector = selfState.production.sectors[def.id] || {};
    const partnerSector = partnerState.production.sectors[def.id] || {};
    return {
      productId: def.id, name: def.name, category: def.category, displayUnit: def.displayUnit,
      quantityScale: def.quantityScale, pricePerUnit: def.pricePerUnit,
      marketPrice: markets[def.id]?.price ?? def.pricePerUnit,
      marketUnitPriceUsd: round((markets[def.id]?.price ?? def.pricePerUnit) * def.quantityScale, 2),
      marketChangePct: markets[def.id]?.monthlyPriceChangePct ?? 0,
      partnerExportAvailable: round(partnerSector.exportAvailable || 0, 3),
      partnerImportNeed: round(partnerSector.importNeed || 0, 3),
      partnerProduction: round(partnerSector.output || 0, 3),
      partnerConsumption: round(partnerSector.consumption || 0, 3),
      partnerOutputValueUsd: Math.round(partnerSector.outputValueUsd || 0),
      selfExportAvailable: round(selfSector.exportAvailable || 0, 3),
      selfImportNeed: round(selfSector.importNeed || 0, 3),
      selfProduction: round(selfSector.output || 0, 3),
      selfConsumption: round(selfSector.consumption || 0, 3),
      selfOutputValueUsd: Math.round(selfSector.outputValueUsd || 0)
    };
  });
  const partnerContracts = trade.contracts.filter((c) => (String(c.sellerId) === id && String(c.buyerId) === pid) || (String(c.sellerId) === pid && String(c.buyerId) === id));
  const activeContracts = partnerContracts.filter((c) => c.status === 'active');
  const pendingOffers = trade.offers.filter((o) => o.status === 'pending' && ((String(o.fromCountryId) === id && String(o.toCountryId) === pid) || (String(o.fromCountryId) === pid && String(o.toCountryId) === id)));
  let diplo = null;
  try { diplo = getDiplomaticStatus(world, id, pid); } catch { diplo = null; }
  const selfIso = countryIso3(self);
  const partnerIso = countryIso3(partner);
  return {
    self: {
      id, name: countryName(self), iso3: selfIso,
      currency: CURRENCY_BY_ISO3[selfIso]?.[0] || 'USD',
      currencyLabel: CURRENCY_BY_ISO3[selfIso]?.[1] || 'US dollar',
      tariffRatePct: self.trade?.tariffRatePct ?? 0
    },
    partner: {
      id: pid, name: countryName(partner), iso3: partnerIso,
      currency: CURRENCY_BY_ISO3[partnerIso]?.[0] || 'USD',
      currencyLabel: CURRENCY_BY_ISO3[partnerIso]?.[1] || 'US dollar',
      tariffRatePct: partner.trade?.tariffRatePct ?? 0
    },
    sectors,
    exportOpportunities: sectors.filter((s) => s.partnerImportNeed > 0.01).sort((a, b) => b.partnerImportNeed - a.partnerImportNeed),
    importOpportunities: sectors.filter((s) => s.partnerExportAvailable > 0.01).sort((a, b) => b.partnerExportAvailable - a.partnerExportAvailable),
    contracts: partnerContracts.slice().reverse(),
    activeContracts,
    pendingOffers,
    existingAgreements: [...activeContracts, ...(diplo?.tradeAgreements || [])],
    diplomatic: diplo ? {
      relation: diplo.relation,
      dimensions: diplo.dimensions || null,
      recognition: diplo.recognition || null,
      treaties: diplo.treaties || [],
      tradeAgreements: diplo.tradeAgreements || [],
      disagreements: diplo.disagreements || [],
      agreements: diplo.agreements || [],
      ongoingNegotiations: diplo.ongoingNegotiations || [],
      sanctions: diplo.sanctions || null,
      historicalContext: diplo.historicalContext || ''
    } : null,
    tradeRelation: round(tradeRelation(world, id, pid), 1),
    sanctioned: pairSanctionsActive(world, id, pid),
    durationMonths: 12,
    currencies: Object.values(TRADE_CURRENCIES),
    currencyNote: TRADE_CURRENCY_NOTE,
    deliverySchedules: TRADE_DELIVERY_SCHEDULES,
    paymentTerms: TRADE_PAYMENT_TERMS,
    packageModes: TRADE_PACKAGE_MODES
  };
}

/* ------------------------------------------------------------------ */
/* Investment                                                          */
/* ------------------------------------------------------------------ */

export function computeInvestmentAttractiveness(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return { score: 0, factors: [] };
  const profile = getCountryProfile(country);
  const state = country.statecraft || {};
  const gov = country.government || {};
  const stability = Number.isFinite(gov.stability) ? gov.stability : 50;
  const approval = Number.isFinite(gov.approval) ? gov.approval : 50;
  const ruleOfLaw = Number.isFinite(state.judiciary?.ruleOfLaw) ? state.judiciary.ruleOfLaw : profile.judicialIndependence;
  const corruption = Number.isFinite(state.judiciary?.corruptionIndex) ? state.judiciary.corruptionIndex : profile.corruption;
  const infrastructure = Number.isFinite(country.development?.infrastructure) ? country.development.infrastructure : profile.infrastructure;
  const education = Number.isFinite(country.development?.education) ? country.development.education : profile.education;
  const energy = state.energy || {};
  const tariff = Number(country.trade?.tariffRatePct) || 0;
  const tradeDeals = (world.diplomacy?.agreements || []).filter((a) => a.status === 'active' && a.type === 'trade' && (a.countryIds || []).map(String).includes(String(country.id))).length;
  const activeOrgCount = (world.diplomacy?.organizations || []).filter((org) => (org.memberIds || []).map(String).includes(String(country.id)) && (org.economic || org.category === 'economic' || org.type === 'economic' || org.type === 'economic-union' || org.type === 'trade')).length;
  const media = Number.isFinite(state.media?.mediaFreedom) ? state.media.mediaFreedom : profile.mediaFreedom;
  let score = 12;
  const factors = [];
  const add = (label, impact, detail) => { score += impact; factors.push({ label, impact: round(impact, 1), detail }); };
  add('Political stability', (stability - 50) * 0.28 + (approval - 50) * 0.08, `Government stability ${round(stability, 1)}/100.`);
  add('Judicial independence & rule of law', ruleOfLaw * 0.22, `Rule-of-law score ${round(ruleOfLaw, 0)}/100.`);
  add('Corruption control', (100 - corruption) * 0.2, `Corruption risk index ${round(corruption, 0)}/100 (lower is cleaner).`);
  add('Infrastructure quality', infrastructure * 0.16, `Infrastructure composite ${round(infrastructure, 0)}/100.`);
  add('Human capital', education * 0.1, `Education index ${round(education, 0)}/100.`);
  add('Energy reliability', ((energy.supplySecurityIndex ?? 55) - 50) * 0.12, `Supply security ${energy.supplySecurityIndex ?? 'n/a'}/100.`);
  add('Trade openness', -(tariff * 0.45) + tradeDeals * 1.4 + activeOrgCount * 0.8, `Tariff ${round(tariff, 1)}%, ${tradeDeals} active trade agreement(s), ${activeOrgCount} economic organisation membership(s).`);
  add('Information openness', (media - 45) * 0.06, `Media freedom ${round(media, 0)}/100; transparency lowers perceived political risk.`);
  score = Math.round(clamp(score, 1, 100));
  return { score, factors, note: 'Attractiveness is a modelled composite of live governance, rule-of-law, infrastructure, energy and trade indicators.' };
}

function defaultInvestmentAmount(country) {
  const gdp = Math.max(0, Number(country.economy?.gdp) || 0);
  return Math.round(clamp(gdp * 0.0025, 25e6, 2e9));
}

export function evaluateInvestmentProposal(world, proposal) {
  const target = resolveCountry(world, proposal.targetCountryId);
  if (!target) return { score: -100, recommendation: 'reject', reasons: ['Host country not found.'] };
  const attractiveness = computeInvestmentAttractiveness(world, target);
  const sponsor = proposal.sponsorCountryId ? resolveCountry(world, proposal.sponsorCountryId) : null;
  const relation = sponsor ? tradeRelation(world, sponsor.id, target.id) : 0;
  const gdp = Math.max(1, Number(target.economy?.gdp) || 1);
  const sizePct = proposal.amountUsd / gdp * 100;
  const targetState = target.statecraft || {};
  const targetProfile = getCountryProfile(target);
  const typeDef = INVESTMENT_TYPE_BY_ID[proposal.type];
  const sectorNeedMap = {
    infrastructure: targetProfile.infrastructure,
    industrial: targetProfile.industry,
    energy: targetState.energy?.supplySecurityIndex ?? 50,
    research: targetProfile.researchCapacity,
    tourism: Math.min(80, targetProfile.tourismArrivalsM * 2),
    agriculture: targetProfile.sectorStructure.agricultureShare * 3
  };
  const sectorNeed = sectorNeedMap[proposal.type] ?? 50;
  const reasons = [];
  let score = attractiveness.score * 0.55;
  score += clamp((sectorNeed - 45) * 0.22, -10, 14);
  score += clamp(relation * 0.16, -18, 12);
  score += sizePct >= 0.3 && sizePct <= 8 ? 8 : sizePct > 12 ? -8 : 0;
  if (proposal.equitySharePct > 70) score -= 6;
  if (hasActiveSanctions(world, proposal.sponsorCountryId) && proposal.sponsorCountryId) score -= 18;
  if (proposal.sponsorKind === 'domestic-public') score += 8;
  reasons.push(`Host investment attractiveness ${attractiveness.score}/100.`);
  reasons.push(`${typeDef?.label || proposal.type} sector need indicator ${round(sectorNeed, 0)}/100.`);
  if (sponsor) reasons.push(`Bilateral relation ${round(relation, 1)}.`);
  reasons.push(`Project size is ${round(sizePct, 2)}% of host GDP.`);
  score = Math.round(clamp(score, -100, 100));
  const recommendation = score >= 47 ? 'accept' : score >= 30 ? 'counter' : 'reject';
  return { score, recommendation, attractiveness, sectorNeed: round(sectorNeed, 1), reasons, sizePct: round(sizePct, 2) };
}

function createInvestmentProject(world, proposal, month) {
  const expansion = ensureExpansionState(world);
  const now = month || currentMonth(world);
  const target = resolveCountry(world, proposal.targetCountryId);
  if (!target || !(Number.isFinite(proposal.amountUsd) && proposal.amountUsd > 0)) return null;
  const months = Math.max(4, Math.round(proposal.durationMonths || 24));
  const project = {
    id: `inv-${expansion.investment.nextProjectId++}`,
    proposalId: proposal.id,
    targetCountryId: String(proposal.targetCountryId),
    sponsorCountryId: proposal.sponsorCountryId ? String(proposal.sponsorCountryId) : null,
    sponsorName: proposal.sponsorName || 'Private investment consortium',
    sponsorKind: proposal.sponsorKind || 'private-foreign',
    type: proposal.type,
    amountUsd: Math.round(proposal.amountUsd),
    monthlyDisbursement: Math.round(proposal.amountUsd / months),
    durationMonths: months,
    monthsElapsed: 0,
    startedMonth: now,
    equitySharePct: proposal.equitySharePct,
    expectedReturnPct: proposal.expectedReturnPct,
    status: 'active',
    completionApplied: false,
    returnMonthsLeft: 36,
    returnsPaidUsd: 0,
    completionMonth: null,
    history: [pushTradeHistory({ month: now, type: 'started', detail: `${proposal.sponsorName} committed ${formatUsdShort(proposal.amountUsd)} over ${months} months.` })]
  };
  expansion.investment.projects.push(project);
  if (expansion.investment.projects.length > 80) {
    const live = expansion.investment.projects.filter((p) => p.status === 'active' || p.status === 'operating');
    const done = expansion.investment.projects.filter((p) => p.status !== 'active' && p.status !== 'operating').slice(-30);
    expansion.investment.projects = [...done, ...live].slice(-80);
  }
  const gdp = Math.max(1, Number(target.economy.gdp) || 1);
  if (project.sponsorKind === 'private-foreign' || project.sponsorKind === 'public-foreign') {
    if (target.statecraft) {
      const targetState = ensureStatecraft(world, target);
      targetState.finance ||= {};
      targetState.finance.fdiStockUsdBn = round((targetState.finance.fdiStockUsdBn || 0) + project.amountUsd / 1e9, 2);
    }
    bumpGrowth(target, clamp(project.amountUsd / gdp * 100 * 0.12, 0, 0.2));
  }
  return project;
}

export function createInvestmentProposal(world, targetCountryId, input = {}, month = null, opts = {}) {
  const target = resolveCountry(world, targetCountryId);
  if (!target) return { ok: false, reason: 'Host country not found.' };
  const typeDef = INVESTMENT_TYPE_BY_ID[input.type];
  if (!typeDef) return { ok: false, reason: 'Choose a valid investment type.' };
  const expansion = ensureExpansionState(world);
  const now = month || currentMonth(world);
  const sponsorCountry = input.sponsorCountryId != null ? resolveCountry(world, input.sponsorCountryId) : null;
  let sponsorKind = input.sponsorKind;
  if (!sponsorKind) {
    if (sponsorCountry && String(sponsorCountry.id) === String(target.id)) sponsorKind = 'domestic-public';
    else if (sponsorCountry) sponsorKind = input.publicSponsor ? 'public-foreign' : 'private-foreign';
    else sponsorKind = 'private-foreign';
  }
  const sponsorName = input.sponsorName || (sponsorCountry ? pickFrom(getCountryProfile(sponsorCountry).techCompanies, `${sponsorCountry.id}|${input.type}|${now}`) || `${countryName(sponsorCountry)} Investment Group` : 'Private investment consortium');
  const gdp = Math.max(1, Number(target.economy?.gdp) || 1);
  const amountUsd = Math.round(clamp(Number(input.amountUsd) || defaultInvestmentAmount(target), gdp * 0.0002, gdp * 0.25));
  const durationMonths = Math.round(clamp(Number(input.durationMonths) || 24, 4, 120));
  const proposal = {
    id: `invprop-${expansion.investment.nextProposalId++}`,
    targetCountryId: String(target.id),
    sponsorCountryId: sponsorCountry ? String(sponsorCountry.id) : null,
    sponsorName,
    sponsorKind,
    type: input.type,
    amountUsd,
    durationMonths,
    equitySharePct: round(clamp(Number(input.equitySharePct) || 55, 5, 100), 1),
    expectedReturnPct: round(clamp(Number(input.expectedReturnPct) || (typeDef.id === 'infrastructure' ? 6.5 : typeDef.id === 'research' ? 7.5 : 9), 1, 25), 1),
    status: 'pending',
    createdAtMonth: now,
    expiresMonth: addMonths(now, 3),
    negotiationRound: 0,
    lastCounterBy: null,
    note: String(input.note || '').slice(0, 240),
    origin: input.origin || 'government',
    decidedMonth: null,
    linkedProjectId: null,
    decisionReason: null,
    history: [pushTradeHistory({ month: now, type: 'proposed', detail: `${sponsorName} proposed a ${typeDef.label.toLowerCase()} investment of ${formatUsdShort(amountUsd)} over ${durationMonths} months.` })]
  };
  expansion.investment.proposals.push(proposal);
  if (expansion.investment.proposals.length > 120) {
    const pending = expansion.investment.proposals.filter((p) => p.status === 'pending');
    const ended = expansion.investment.proposals.filter((p) => p.status !== 'pending').slice(-50);
    expansion.investment.proposals = [...ended, ...pending].slice(-120);
  }
  const evaluation = evaluateInvestmentProposal(world, proposal);
  if (input.autoDecide || opts.autoDecide) {
    const targetIsPlayer = opts.playerCountryId != null && String(target.id) === String(opts.playerCountryId);
    if (!targetIsPlayer) {
      const decision = evaluation.recommendation === 'accept' ? 'accept' : evaluation.recommendation === 'counter' ? 'counter' : 'reject';
      const outcome = respondInvestmentProposal(world, proposal.id, target.id, decision, {}, now);
      return { ...outcome, proposal, evaluation, autoDecided: true };
    }
  }
  return { ok: true, proposal, evaluation, message: `Investment proposal ${proposal.id} submitted to ${countryName(target)} for approval.` };
}

export function respondInvestmentProposal(world, proposalId, countryId, decision = 'accept', terms = {}, month = null) {
  const expansion = ensureExpansionState(world);
  const proposal = expansion.investment.proposals.find((p) => p.id === proposalId);
  if (!proposal) return { ok: false, reason: 'Investment proposal not found.' };
  if (proposal.status !== 'pending') return { ok: false, reason: `Proposal is already ${proposal.status}.` };
  const target = resolveCountry(world, proposal.targetCountryId);
  if (!target) return { ok: false, reason: 'Host country not found.' };
  const now = month || currentMonth(world);
  if (now > proposal.expiresMonth) {
    proposal.status = 'expired';
    proposal.decidedMonth = now;
    proposal.history.unshift(pushTradeHistory({ month: now, type: 'expired', detail: 'Proposal lapsed without a decision.' }));
    return { ok: false, reason: 'Investment proposal has expired.' };
  }
  const actor = resolveCountry(world, countryId);
  if (!actor) return { ok: false, reason: 'Country not found.' };
  const isHost = String(proposal.targetCountryId) === String(countryId);
  const isSponsor = proposal.sponsorCountryId != null && String(proposal.sponsorCountryId) === String(countryId);
  if (!isHost && !isSponsor) return { ok: false, reason: 'Only the host government or sponsor government may respond.' };
  const act = String(decision || 'accept');
  const typeDef = INVESTMENT_TYPE_BY_ID[proposal.type];
  if (act === 'accept') {
    if (isSponsor && !isHost && proposal.lastCounterBy !== String(proposal.targetCountryId)) return { ok: false, reason: 'Host government approval is required.' };
    if (!(proposal.amountUsd > 0)) return { ok: false, reason: 'Invalid investment amount.' };
    proposal.status = 'accepted';
    proposal.decidedMonth = now;
    proposal.history.unshift(pushTradeHistory({ month: now, type: 'accepted', actor: String(countryId), detail: `${countryName(actor)} approved the investment.` }));
    const project = createInvestmentProject(world, proposal, now);
    proposal.linkedProjectId = project?.id || null;
    const sponsorCountry = proposal.sponsorCountryId ? resolveCountry(world, proposal.sponsorCountryId) : null;
    if (sponsorCountry?.statecraft) {
      const sponsorState = ensureStatecraft(world, sponsorCountry);
      const sponsorMinister = sponsorState?.ministries?.find((m) => m.ministryId === 'economy');
      if (sponsorMinister) {
        pushMinisterDecision(sponsorCountry, sponsorMinister, {
          month: now, type: 'investment', title: `Outward investment approved in ${countryName(target)}`,
          detail: `${proposal.sponsorName}: ${formatUsdShort(proposal.amountUsd)} ${typeDef.label.toLowerCase()} project.`, effects: {}
        });
      }
    }
    if (target.statecraft) {
      const targetState = ensureStatecraft(world, target);
      const financeMinister = targetState.ministries.find((m) => m.ministryId === 'finance');
      if (financeMinister) {
        pushMinisterDecision(target, financeMinister, {
          month: now, type: 'investment', title: `${typeDef.label} investment approved`,
          detail: `${proposal.sponsorName} committed ${formatUsdShort(proposal.amountUsd)} over ${proposal.durationMonths} months.`, effects: {}
        });
      }
    }
    return { ok: true, proposal, project, message: `Investment approved: ${typeDef.label} project ${project?.id || ''} started with ${formatUsdShort(proposal.amountUsd)}.` };
  }
  if (act === 'reject') {
    proposal.status = 'rejected';
    proposal.decidedMonth = now;
    proposal.decisionReason = String(terms.reason || 'Host government declined the proposed terms.').slice(0, 200);
    proposal.history.unshift(pushTradeHistory({ month: now, type: 'rejected', actor: String(countryId), detail: proposal.decisionReason }));
    return { ok: true, proposal, message: 'Investment proposal rejected.' };
  }
  if (act === 'counter') {
    if (!isHost) return { ok: false, reason: 'Only the host government may counter terms.' };
    if ((proposal.negotiationRound || 0) >= 3) return { ok: false, reason: 'Negotiation round limit reached.' };
    const gdp = Math.max(1, Number(target.economy?.gdp) || 1);
    if (Number.isFinite(Number(terms.amountUsd)) && Number(terms.amountUsd) > 0) proposal.amountUsd = Math.round(clamp(Number(terms.amountUsd), gdp * 0.0002, gdp * 0.25));
    if (Number.isFinite(Number(terms.durationMonths))) proposal.durationMonths = Math.round(clamp(Number(terms.durationMonths), 4, 120));
    if (Number.isFinite(Number(terms.equitySharePct))) proposal.equitySharePct = round(clamp(Number(terms.equitySharePct), 5, 100), 1);
    if (Number.isFinite(Number(terms.expectedReturnPct))) proposal.expectedReturnPct = round(clamp(Number(terms.expectedReturnPct), 1, 25), 1);
    proposal.negotiationRound = (proposal.negotiationRound || 0) + 1;
    proposal.lastCounterBy = String(countryId);
    proposal.expiresMonth = addMonths(now, 2);
    proposal.history.unshift(pushTradeHistory({
      month: now, type: 'countered', actor: String(countryId),
      detail: `Host countered: ${formatUsdShort(proposal.amountUsd)}, ${proposal.durationMonths} months, host equity ${proposal.equitySharePct}%, expected return cap ${proposal.expectedReturnPct}%.`
    }));
    return { ok: true, proposal, message: 'Counter-terms sent to the investor for a decision.' };
  }
  return { ok: false, reason: 'Unknown response action.' };
}

function applyInvestmentCompletion(world, project, target, month) {
  const typeDef = INVESTMENT_TYPE_BY_ID[project.type] || INVESTMENT_TYPES[0];
  const gdp = Math.max(1, Number(target.economy?.gdp) || 1);
  const scale = clamp(project.amountUsd / (gdp * 0.01), 0.5, 2.5);
  const outcomeDelta = round(1.8 * scale * (typeDef.weight || 1), 2);
  target.development ||= {};
  target.development.policyOutcomes ||= {};
  target.development.policyOutcomes[typeDef.outcome] = clamp(round((target.development.policyOutcomes[typeDef.outcome] || 0) + outcomeDelta, 2), 0, 100);
  const state = target.statecraft || null;
  if (state) {
    state.production ||= { sectors: {}, capacityBonus: {}, resourceFactor: {} };
    state.production.capacityBonus ||= {};
    const bumpCapacity = (productId, delta) => {
      state.production.capacityBonus[productId] = round(clamp((state.production.capacityBonus[productId] || 0) + delta * scale, -0.5, 0.8), 3);
    };
    if (project.type === 'infrastructure') { bumpCapacity('construction-materials', 0.03); bumpCapacity('industrial-products', 0.012); state.production.capacityBonus['*'] = round(clamp((state.production.capacityBonus['*'] || 0) + 0.008 * scale, -0.5, 0.5), 3); }
    if (project.type === 'industrial') { bumpCapacity('industrial-products', 0.04); bumpCapacity('machinery', 0.025); bumpCapacity('chemicals', 0.01); }
    if (project.type === 'energy') {
      const energy = ensureEnergyState(world, target);
      energy.capacityBonusPct = round(clamp(energy.capacityBonusPct + 2.2 * scale, 0, 45), 2);
      energy.importReliefPct = round(clamp((energy.importReliefPct || 0) + 1.5 * scale, 0, 40), 2);
      normalizeEnergyMetrics(world, target);
    }
    if (project.type === 'research') {
      state.science ||= {};
      state.science.researchOutput = round(clamp((state.science.researchOutput ?? getCountryProfile(target).researchCapacity) + 1.5 * scale, 0, 100), 2);
    }
    if (project.type === 'tourism') {
      state.tourism ||= {};
      state.tourism.arrivalsDeltaPct = round((state.tourism.arrivalsDeltaPct || 0) + 1.8 * scale, 2);
      state.tourism.connectivity = round(clamp((state.tourism.connectivity ?? 55) + 2 * scale, 0, 100), 2);
    }
    if (project.type === 'agriculture') { bumpCapacity('agricultural-products', 0.035); bumpCapacity('food-products', 0.02); }
  }
  project.completionApplied = true;
  project.completionMonth = month;
  project.status = 'operating';
  project.history.unshift(pushTradeHistory({
    month, type: 'operating',
    detail: `Construction completed. Policy outcome +${outcomeDelta} ${typeDef.outcome}; capacity and productivity effects embedded.`
  }));
}

export function advanceInvestments(world, month, opts = {}) {
  const expansion = ensureExpansionState(world);
  const invest = expansion.investment;
  const playerId = opts.playerCountryId != null ? String(opts.playerCountryId) : null;
  for (const proposal of [...invest.proposals]) {
    if (proposal.status !== 'pending') continue;
    if (month > proposal.expiresMonth) {
      proposal.status = 'expired';
      proposal.decidedMonth = month;
      proposal.decisionReason = 'Proposal expired without a decision.';
      proposal.history.unshift(pushTradeHistory({ month, type: 'expired', detail: proposal.decisionReason }));
      continue;
    }
    if (proposal.lastCounterBy === proposal.targetCountryId && proposal.negotiationRound > 0 && month > proposal.createdAtMonth) {
      const target = resolveCountry(world, proposal.targetCountryId);
      if (!target) continue;
      const targetIsPlayer = playerId && String(target.id) === playerId;
      if (targetIsPlayer) continue;
      const sponsor = proposal.sponsorCountryId ? resolveCountry(world, proposal.sponsorCountryId) : null;
      const sponsorIsPlayer = playerId && sponsor && String(sponsor.id) === playerId;
      if (sponsorIsPlayer) continue;
      const evaluation = evaluateInvestmentProposal(world, proposal);
      const sponsorAccept = evaluation.score >= 42 || (proposal.negotiationRound >= 2 && evaluation.score >= 38);
      const responderId = proposal.sponsorCountryId || target.id;
      if (sponsorAccept) respondInvestmentProposal(world, proposal.id, responderId, 'accept', {}, month);
      else respondInvestmentProposal(world, proposal.id, responderId, 'reject', { reason: 'Sponsor declined the host counter-terms.' }, month);
    }
  }
  for (const project of [...invest.projects]) {
    const target = resolveCountry(world, project.targetCountryId);
    if (!target) { project.status = 'cancelled'; continue; }
    if (project.status === 'active') {
      project.monthsElapsed = (project.monthsElapsed || 0) + 1;
      const gdp = Math.max(1, Number(target.economy.gdp) || 1);
      project.history ||= [];
      if (project.sponsorKind === 'domestic-public') {
        const sponsor = resolveCountry(world, project.sponsorCountryId);
        if (sponsor) {
          try { chargeTreasury(sponsor, project.monthlyDisbursement); } catch { /* guarded */ }
        }
      } else if (project.sponsorKind === 'public-foreign') {
        const sponsor = resolveCountry(world, project.sponsorCountryId);
        if (sponsor) {
          try { chargeTreasury(sponsor, project.monthlyDisbursement); } catch { /* guarded */ }
        }
      }
      bumpGrowth(target, clamp(project.monthlyDisbursement / gdp * 100 * 0.35, 0, 0.09));
      if (project.monthsElapsed >= project.durationMonths) applyInvestmentCompletion(world, project, target, month);
    } else if (project.status === 'operating') {
      const profitAnnual = project.amountUsd * (project.expectedReturnPct || 8) / 100;
      const monthlyProfit = Math.round(profitAnnual / 12 * 0.72 * clamp(project.equitySharePct || 55, 20, 100) / 100);
      const sponsor = project.sponsorCountryId ? resolveCountry(world, project.sponsorCountryId) : null;
      if (sponsor && monthlyProfit > 0) creditTreasury(sponsor, monthlyProfit);
      const hostTax = Math.round(profitAnnual / 12 * 0.28 * 0.25);
      if (hostTax > 0) creditTreasury(target, hostTax);
      project.returnsPaidUsd = (project.returnsPaidUsd || 0) + monthlyProfit;
      project.returnMonthsLeft = Math.max(0, (project.returnMonthsLeft ?? 36) - 1);
      if (project.returnMonthsLeft <= 0) {
        project.status = 'completed';
        project.completedMonth = month;
        project.history.unshift(pushTradeHistory({ month, type: 'completed', detail: 'Investment lifecycle completed; operating returns concluded.' }));
      }
    }
  }
  invest.lastUpdatedMonth = month;
}

export function generateAIInvestments(world, month, opts = {}) {
  const expansion = ensureExpansionState(world);
  const invest = expansion.investment;
  const playerId = opts.playerCountryId != null ? String(opts.playerCountryId) : null;
  const maxNew = Math.max(0, Number(opts.maxNew ?? 2));
  if (maxNew <= 0) return [];
  const countries = Object.values(world.countries || {}).filter((c) => Number(c.economy?.gdp) > 0);
  if (countries.length < 2) return [];
  const sponsors = [...countries].sort((a, b) => (b.economy.gdp || 0) - (a.economy.gdp || 0)).slice(0, 14);
  const pendingForPlayer = playerId ? invest.proposals.filter((p) => p.targetCountryId === playerId && p.status === 'pending').length : 0;
  const created = [];
  let allowPlayerIncoming = playerId ? Math.max(0, (opts.maxPlayerIncoming ?? 3) - pendingForPlayer) : 0;
  for (let attempt = 0; attempt < 20 && created.length < maxNew; attempt += 1) {
    const key = `${month}|invai|${attempt}`;
    const sponsor = sponsors[Math.floor(seeded(`${key}|sponsor`, 0, sponsors.length))];
    const type = INVESTMENT_TYPES[Math.floor(seeded(`${key}|type`, 0, INVESTMENT_TYPES.length))];
    if (!sponsor || !type) continue;
    const candidates = countries.filter((c) => {
      if (String(c.id) === String(sponsor.id)) return false;
      if (playerId && String(c.id) === playerId && allowPlayerIncoming <= 0) return false;
      return true;
    }).sort((a, b) => {
      const sa = seeded(`${key}|${a.id}`, 0, 1);
      const sb = seeded(`${key}|${b.id}`, 0, 1);
      return sa - sb;
    }).slice(0, 22);
    if (!candidates.length) continue;
    const target = candidates[Math.floor(seeded(`${key}|target`, 0, Math.min(candidates.length, 6)))];
    if (!target) continue;
    const duplicate = invest.proposals.some((p) => p.status === 'pending' && p.targetCountryId === String(target.id) && p.sponsorCountryId === String(sponsor.id));
    const activeDuplicate = invest.projects.some((p) => (p.status === 'active' || p.status === 'operating') && p.targetCountryId === String(target.id) && p.sponsorCountryId === String(sponsor.id));
    if (duplicate || activeDuplicate) continue;
    const sponsorProfile = getCountryProfile(sponsor);
    const targetGdp = Math.max(1, Number(target.economy?.gdp) || 1);
    const sponsorGdp = Math.max(1, Number(sponsor.economy?.gdp) || 1);
    const amountUsd = Math.round(clamp(sponsorGdp * (0.0008 + seeded(`${key}|amt`, 0, 0.0022)), 20e6, Math.min(2.5e9, targetGdp * 0.05)));
    const company = pickFrom(sponsorProfile.techCompanies, `${key}|company`) || `${countryName(sponsor)} Investment Group`;
    const isPlayerTarget = playerId && String(target.id) === playerId;
    const result = createInvestmentProposal(world, target.id, {
      sponsorCountryId: String(sponsor.id),
      sponsorName: `${company} consortium`,
      sponsorKind: 'private-foreign',
      type: type.id,
      amountUsd,
      durationMonths: 18 + Math.floor(seeded(`${key}|dur`, 0, 31)),
      equitySharePct: round(45 + seeded(`${key}|eq`, 0, 35), 1),
      expectedReturnPct: round(type.id === 'infrastructure' ? 6.5 : 8.5 + seeded(`${key}|ret`, 0, 4), 1),
      origin: 'ai',
      note: `Cross-border ${type.label.toLowerCase()} investment proposed by ${company}.`
    }, month, { autoDecide: !isPlayerTarget, playerCountryId: playerId });
    if (result?.proposal) {
      created.push(result.proposal);
      if (isPlayerTarget && result.proposal.status === 'pending') allowPlayerIncoming -= 1;
    }
  }
  return created;
}

export function getInvestmentOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const state = ensureStatecraft(world, country);
  const expansion = ensureExpansionState(world);
  const invest = expansion.investment;
  const id = String(country.id);
  const attractiveness = computeInvestmentAttractiveness(world, country);
  const profile = getCountryProfile(country);
  const gdp = Math.max(1, Number(country.economy?.gdp) || 1);
  const incoming = invest.proposals.filter((p) => p.targetCountryId === id && p.status === 'pending').slice().reverse();
  const outgoing = invest.proposals.filter((p) => p.sponsorCountryId === id).slice(-20).reverse();
  const hostedProjects = invest.projects.filter((p) => p.targetCountryId === id).slice().reverse();
  const sponsoredProjects = invest.projects.filter((p) => p.sponsorCountryId === id).slice(-20).reverse();
  const activeHosted = hostedProjects.filter((p) => p.status === 'active' || p.status === 'operating');
  const committedInflow = activeHosted.reduce((sum, p) => sum + (p.amountUsd || 0), 0);
  const returnsReceived = sponsoredProjects.reduce((sum, p) => sum + (p.returnsPaidUsd || 0), 0);
  state.finance ||= {};
  if (!Number.isFinite(state.finance.fdiStockUsdBn)) state.finance.fdiStockUsdBn = round(gdp * (profile.highIncome ? 0.22 : profile.lowerMiddle ? 0.12 : 0.06) / 1e9, 1);
  if (!Number.isFinite(state.finance.investmentRatePct)) state.finance.investmentRatePct = round(clamp(profile.highIncome ? 22 : profile.lowerMiddle ? 24 : 19 + seeded(`${id}|invrate`, -2, 4), 10, 40), 1);
  return {
    countryId: id,
    attractiveness,
    finance: state.finance,
    types: INVESTMENT_TYPES,
    incomingProposals: incoming,
    outgoingProposals: outgoing,
    hostedProjects,
    sponsoredProjects,
    activeHostedCount: activeHosted.length,
    committedInflowUsd: committedInflow,
    returnsReceivedUsd: returnsReceived,
    fdiStockUsdBn: state.finance.fdiStockUsdBn,
    investmentRatePct: state.finance.investmentRatePct,
    outgoingPolicy: {
      note: 'Outward investment uses a sponsor country company and requires host-government approval; domestic public investment is disbursed from the treasury.'
    }
  };
}

/* ------------------------------------------------------------------ */
/* Economy monthly orchestration                                       */
/* ------------------------------------------------------------------ */

export function ensureEconomyState(world, country) {
  const state = ensureStatecraft(world, country);
  if (!state) return null;
  const profile = getCountryProfile(country);
  ensureMarkets(world);
  ensureCentralBanks(world);
  if (!state.energy || typeof state.energy !== 'object') state.energy = createEnergyState(country, profile);
  ensureEnergyState(world, country);
  if (!state.production || typeof state.production !== 'object') state.production = { sectors: {}, capacityBonus: {}, resourceFactor: {}, lastUpdatedMonth: null };
  if (!state.production.sectors || !Object.keys(state.production.sectors).length) recalculateProduction(world, country);
  if (!state.finance || typeof state.finance !== 'object') state.finance = {};
  const finance = state.finance;
  const bank = getCentralBankForCountry(world, country);
  if (!Number.isFinite(finance.exchangeRateIndex)) finance.exchangeRateIndex = 100;
  if (!Number.isFinite(finance.financialStabilityIndex)) finance.financialStabilityIndex = Math.round(clamp(50 + bank.credibility * 0.3 - Math.abs((country.economy?.inflation ?? bank.inflationTarget) - bank.inflationTarget) * 1.2, 10, 96));
  if (!Number.isFinite(finance.reservesUsd)) finance.reservesUsd = bank.membersIso3?.length > 1 ? Math.round((country.economy?.gdp || profile.gdp) * 0.04) : bank.reservesUsd;
  if (!Number.isFinite(finance.investmentRatePct)) finance.investmentRatePct = round(clamp(profile.highIncome ? 22 : profile.lowerMiddle ? 24 : 19 + seeded(`${country.id}|invrate`, -2, 4), 10, 40), 1);
  if (!Number.isFinite(finance.fdiStockUsdBn)) finance.fdiStockUsdBn = round((country.economy?.gdp || profile.gdp) * (profile.highIncome ? 0.22 : profile.lowerMiddle ? 0.12 : 0.06) / 1e9, 1);
  if (!Number.isFinite(finance.creditRatingScore)) finance.creditRatingScore = Math.round(clamp(30 + bank.credibility * 0.35 + profile.judicialIndependence * 0.15 - (country.economy?.fiscal?.publicDebtSharePct || 55) * 0.2, 5, 95));
  finance.creditRating = creditRatingLabel(finance.creditRatingScore);
  finance.centralBankId = bank.id;
  finance.currencyCode = finance.currencyCode || bank.currencyCode;
  finance.currencyName = finance.currencyName || bank.currencyName;
  return state;
}

function creditRatingLabel(score) {
  if (score >= 88) return 'AAA-equivalent';
  if (score >= 78) return 'AA-equivalent';
  if (score >= 66) return 'A-equivalent';
  if (score >= 52) return 'BBB-equivalent';
  if (score >= 38) return 'BB-equivalent';
  if (score >= 24) return 'B-equivalent';
  return 'CCC-or-below-equivalent';
}

export function advanceEconomyMonth(world, month = null, opts = {}) {
  const now = month || currentMonth(world);
  const expansion = ensureExpansionState(world);
  ensureMarkets(world);
  ensureCentralBanks(world);
  const aggregates = {};
  for (const def of PRODUCT_DEFS) aggregates[def.id] = { supply: 0, demand: 0, exportsAvailable: 0, importNeed: 0, countries: 0 };
  const activeStates = [];
  for (const country of Object.values(world.countries || {})) {
    if (!(Number(country.economy?.gdp) > 0)) continue;
    let sectors;
    if (country.statecraft) {
      ensureEconomyState(world, country);
      recalculateProduction(world, country, now);
      sectors = country.statecraft.production.sectors;
      activeStates.push(country);
    } else {
      sectors = computeProductionSectors(world, country, now, getCountryProfile(country), { store: false });
    }
    for (const [id, sector] of Object.entries(sectors || {})) {
      const agg = aggregates[id];
      if (!agg) continue;
      agg.supply += Math.max(0, sector.output || 0);
      agg.demand += Math.max(0, sector.consumption || 0);
      agg.exportsAvailable += Math.max(0, sector.exportAvailable || 0);
      agg.importNeed += Math.max(0, sector.importNeed || 0);
      agg.countries += 1;
    }
  }
  updateWorldMarketsFromAggregates(world, aggregates, now);
  for (const country of activeStates) {
    refreshProductionPrices(world, country, now);
    advanceEnergyMonth(world, country, now);
  }
  advanceTradeMonth(world, now, opts);
  advanceInvestments(world, now, opts);
  advanceCentralBanks(world, now, opts);
  expansion.lastUpdatedMonth = now;
  return { month: now, markets: Object.keys(expansion.markets).length, countries: activeStates.length };
}

export function formatUsdShort(value) {
  const n = Math.abs(Number(value) || 0);
  if (n >= 1e12) return `$${round(n / 1e12, 2)}T`;
  if (n >= 1e9) return `$${round(n / 1e9, 2)}B`;
  if (n >= 1e6) return `$${round(n / 1e6, 1)}M`;
  if (n >= 1e3) return `$${round(n / 1e3, 1)}K`;
  return `$${round(n, 0)}`;
}
