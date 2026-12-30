/**
 * Economy windows: Energy & Resources, National Production, International
 * Trade, Central Bank, and Investment. Every figure is read from
 * statecraft-economy overview functions; offers and contracts require the
 * player's explicit decision when the player's country is a party.
 */

import { esc, fmtCompactUsd, fmtCompactNum, fmtPct, fmtScore } from '../format.js?v=35';
import {
  dataTable, emptyBox, meterBlock, noteLine, sectionBlock, segGroup, statGrid, statTile, tag
} from '../components.js?v=35';
import { formatMonth } from './helpers.js?v=38';
import {
  resultFeedback, activeCountryId, countryName, countrySelect, listCountries, formatUsd, formatUsdBn,
  effectChips, statusTag, historyBlock, signed, safeArray, note
} from './statecraft-common.js?v=36';
import {
  getEnergyOverview, setEnergyPolicy, launchEnergyProgram, takeEnergyAction,
  getProductionOverview, getTradeOverview, proposeTradeOffer, respondTradeOffer,
  proposeTradePackage, evaluateTradePackage, buildPackageCounterLegs, estimateTradePackageValue,
  getPartnerTradeProfile,
  renegotiateContract, respondRenegotiation, getInvestmentOverview, evaluateInvestmentProposal,
  createInvestmentProposal, respondInvestmentProposal, getCentralBankOverview,
  decideCentralBankPolicy, requestCentralBankReview
} from '../../statecraft-economy.js?v=3';

function clampPct(v) { return Math.max(0, Math.min(100, Number(v) || 0)); }

function bar(label, value, suffix = '%', invert = false) {
  const n = Number(value);
  const pct = clampPct(n);
  const cls = invert ? (pct < 30 ? 'good' : pct < 55 ? 'mid' : 'bad') : (pct >= 65 ? 'good' : pct >= 40 ? 'mid' : 'bad');
  return meterBlock({ label, value: Number.isFinite(n) ? `${fmtScore(n, 1)}${suffix}` : '—', pct, cls });
}

function pendingNote(result, fallback = 'Submitted.') {
  const fb = resultFeedback(result, fallback);
  if (result?.ok && result.proposal && result.proposal.status === 'pending') {
    fb.message += ' It is pending a Cabinet decision.';
  }
  return fb;
}

function currencyTag(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return `${n > 0 ? '+' : ''}${fmtPct(n, 2)}`;
}

/* ------------------------------------------------------------------ */
/* Energy & Resources                                                 */
/* ------------------------------------------------------------------ */

const MIX_LABELS = { oil: 'Oil', gas: 'Natural gas', coal: 'Coal', nuclear: 'Nuclear', hydro: 'Hydro', solar: 'Solar', wind: 'Wind', other: 'Other' };

function energyProgramChips(p) {
  const chips = [];
  if (p.mixShift) for (const [k, v] of Object.entries(p.mixShift)) chips.push(`<span class="tag">${esc(MIX_LABELS[k] || k)} +${esc(String(v))}pp</span>`);
  if (p.capacityPct) chips.push(`<span class="tag">Capacity +${esc(String(p.capacityPct))}%</span>`);
  if (p.efficiencyPct) chips.push(`<span class="tag">Efficiency +${esc(String(p.efficiencyPct))}%</span>`);
  if (p.importReliefPct) chips.push(`<span class="tag">Import relief −${esc(String(p.importReliefPct))}pp</span>`);
  if (Number.isFinite(p.approval)) chips.push(`<span class="tag">Approval ${esc(signed(p.approval, 1))}</span>`);
  return chips.join('');
}

export const energyWindow = {
  id: 'energy',
  title: 'Energy & Resources',
  subtitle: 'Generation mix, supply security, energy programmes and strategic reserves',
  icon: 'power',
  size: 'wide',
  defaultState: () => ({ _targetSent: null }),
  headerTags(ctx, st) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return '';
    const ov = getEnergyOverview(ctx.world, cid);
    return ov ? `<span class="tag">Renewables ${esc(fmtPct(ov.energy?.renewableSharePct ?? 0, 0))}</span><span class="tag ${ov.energy?.shortageRisk > 45 ? 'danger' : 'ok'}">Supply security ${esc(fmtScore(ov.energy?.supplySecurityIndex ?? 0, 0))}</span>` : '';
  },
  render(ctx, st) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return emptyBox('power', 'No country selected', 'Start or load a campaign to manage energy.');
    const ov = getEnergyOverview(ctx.world, cid);
    if (!ov) return emptyBox('power', 'No energy data', 'No energy profile is available.');
    const e = ov.energy || {};
    const mix = e.mix || {};
    const policies = e.policies || {};
    const catalog = ov.catalog || [];
    const actions = ov.actions || [];
    const target = Number.isFinite(Number(policies.renewableTargetPct)) ? Number(policies.renewableTargetPct) : 30;
    const eff = policies.efficiencyStandard || 'standard';
    const div = policies.diversification || 'market';
    return `<div class="stack-md">
      ${statGrid([
        { label: 'Generation', value: `${fmtScore(e.generationTwh ?? 0, 1)} TWh`, sub: `consumption ${fmtScore(e.consumptionTwh ?? 0, 1)} TWh` },
        { label: 'Installed capacity', value: `${fmtScore(e.capacityGw ?? 0, 1)} GW`, sub: `bonus ${fmtPct(e.capacityBonusPct ?? 0, 1)}` },
        { label: 'Import dependency', value: fmtPct(e.importDependencyPct ?? 0, 1), sub: `export share ${fmtPct(e.exportSharePct ?? 0, 1)}`, accent: (e.importDependencyPct ?? 0) > 55 ? 'warn' : '' },
        { label: 'Renewable share', value: fmtPct(e.renewableSharePct ?? 0, 1), sub: `gap to ${fmtScore(target, 0)}% target: ${esc(String(ov.renewableGapPct ?? 0))}pp`, accent: 'gold' },
        { label: 'Supply security', value: fmtScore(e.supplySecurityIndex ?? 0, 1), sub: `shortage risk ${fmtScore(e.shortageRisk ?? 0, 1)}` },
        { label: 'Strategic reserve', value: `${fmtScore(e.strategicReserveDays ?? 0, 1)} days`, sub: `target ${fmtScore(e.strategicReserveTargetDays ?? 0, 0)} days` },
        { label: 'Retail price index', value: fmtScore(e.retailPriceIndex ?? 100, 1), sub: `efficiency ${fmtPct(e.efficiencyBonusPct ?? 0, 1)}` },
        { label: 'Low-carbon share', value: fmtPct(e.lowCarbonSharePct ?? 0, 1), sub: `emergency imports ${esc(String(e.emergencyImportMonths ?? 0))} mo` }
      ], 4)}
      <div class="grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
        ${sectionBlock('Electricity generation mix', `<div class="stack-sm">${Object.entries(mix).map(([k, v]) => bar(MIX_LABELS[k] || k, v)).join('')}</div>`)}
        ${sectionBlock('Energy policy levers', `<div class="stack-sm">
          <div><strong>Efficiency standard</strong><div class="muted">Building, appliance and industrial efficiency rules.</div>
            ${segGroup([['relaxed', 'Relaxed'], ['standard', 'Standard'], ['strict', 'Strict']].map(([value, label]) => ({ value, label })), eff, { action: 'energy-policy', param: 'choice' }).replace(/data-choice=/g, `data-key="efficiencyStandard" data-choice=`)}
          </div>
          <div><strong>Supplier diversification</strong><div class="muted">How import exposure and interconnectors are managed.</div>
            ${segGroup([['market', 'Market'], ['diversify', 'Diversify'], ['regional', 'Regional']].map(([value, label]) => ({ value, label })), div, { action: 'energy-policy', param: 'choice' }).replace(/data-choice=/g, `data-key="diversification" data-choice=`)}
          </div>
          <div class="slider-control">
            <div class="slider-head"><span>Renewable electricity target</span><b data-slider-out="renTarget">${esc(String(target))}%</b></div>
            <input class="gs-slider" type="range" data-slider="renewableTarget" data-out="renTarget" data-suffix="%" min="5" max="95" step="1" value="${esc(String(target))}">
          </div>
          <p class="muted">Policy levers take effect immediately and shape energy-system drift. Programmes below require Cabinet approval.</p>
        </div>`)}
      </div>
      ${sectionBlock('Energy programmes', `<div class="option-card-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:8px">${catalog.map((p) => `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px;display:flex;flex-direction:column;gap:6px">
        <strong>${esc(p.name)}</strong>
        <div class="muted">${esc(p.description || '')}</div>
        <div class="row wrap" style="display:flex;gap:4px;flex-wrap:wrap">${energyProgramChips(p)}</div>
        <div class="muted">${esc(formatUsd(p.costUsd))} · ${esc(String(p.months ?? '—'))} months · ${esc(p.riskNote || '')}</div>
        <div><button class="btn btn-sm btn-primary" data-action="launch-energy" data-program="${esc(p.id)}">Submit to Cabinet</button></div>
      </div>`).join('')}</div>`)}
      ${sectionBlock('Active energy programmes', (ov.programs || []).length ? (ov.programs || []).map((p) => `<div class="ledger-row" style="display:flex;justify-content:space-between;gap:8px;padding:4px 0"><div><strong>${esc(p.name)}</strong> <span class="muted">· started ${esc(formatMonth(p.startedMonth))} · ${esc(String(p.monthsRemaining ?? 0))}/${esc(String(p.monthsTotal ?? '—'))} months left</span></div>${statusTag('active')}</div>`).join('') : '<p class="muted">No energy programmes under delivery.</p>')}
      ${sectionBlock('Immediate energy actions', `<div class="stack-sm">${actions.map((a) => `<div class="ledger-row" style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:4px 0">
        <div><strong>${esc(a.name)}</strong> <span class="muted">· ${esc(a.description || '')}</span> <span class="tag">${esc(formatUsd(a.costUsd))}</span></div>
        <button class="btn btn-sm btn-secondary" data-action="energy-action" data-measure="${esc(a.id)}">Execute</button>
      </div>`).join('')}${noteLine('Actions execute immediately and charge the treasury where noted. Reserve figures are rounded public estimates.')}</div>`)}
      ${sectionBlock('Energy record', historyBlock(ov.history, 'Event', 12))}
    </div>`;
  },
  actions: {
    'launch-energy': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      return pendingNote(launchEnergyProgram(ctx.world, cid, ds.program, ctx.month), 'Energy programme');
    },
    'energy-action': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      return resultFeedback(takeEnergyAction(ctx.world, cid, ds.measure, ctx.month), 'Action executed.');
    },
    'energy-policy': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      return resultFeedback(setEnergyPolicy(ctx.world, cid, ds.key, ds.choice, ctx.month), 'Energy policy updated.');
    }
  },
  inputs: {
    renewableTarget(ctx, st, value, el) {
      const cid = activeCountryId(ctx, st);
      const n = Math.round(Number(value) || 0);
      if (st._targetSent === n) return null;
      st._targetSent = n;
      return resultFeedback(setEnergyPolicy(ctx.world, cid, 'renewableTargetPct', n, ctx.month), 'Renewable target updated.');
    }
  }
};

/* ------------------------------------------------------------------ */
/* National Production                                                */
/* ------------------------------------------------------------------ */

export const productionWindow = {
  id: 'production',
  title: 'National Production',
  subtitle: 'Domestic output, capacity utilisation, exportable surplus and import needs',
  icon: 'industry',
  size: 'wide',
  defaultState: () => ({}),
  headerTags(ctx, st) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return '';
    const ov = getProductionOverview(ctx.world, cid);
    return ov ? `<span class="tag">Output ${esc(fmtCompactUsd(ov.totalOutputValue))}</span><span class="tag ${ov.tradeBalance >= 0 ? 'ok' : 'warn'}">Balance ${esc(fmtCompactUsd(ov.tradeBalance))}</span>` : '';
  },
  render(ctx, st) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return emptyBox('industry', 'No country selected', 'Start or load a campaign to view production.');
    const ov = getProductionOverview(ctx.world, cid);
    if (!ov) return emptyBox('industry', 'No production data', 'No production profile is available.');
    const sectors = ov.sectors || [];
    const markets = ov.markets || [];
    return `<div class="stack-md">
      ${statGrid([
        { label: 'Total output value', value: fmtCompactUsd(ov.totalOutputValue), sub: 'modelled annualised' },
        { label: 'Exports', value: fmtCompactUsd(ov.exportTotal), sub: 'exportable surplus' },
        { label: 'Imports', value: fmtCompactUsd(ov.importTotal), sub: 'import requirement' },
        { label: 'Trade balance', value: fmtCompactUsd(ov.tradeBalance), sub: ov.tradeBalance >= 0 ? 'surplus' : 'deficit', accent: ov.tradeBalance >= 0 ? 'gold' : 'warn' },
        { label: 'Productive capacity index', value: fmtScore(ov.productiveCapacityIndex ?? 0, 0), sub: `capacity bonus ${fmtPct(ov.capacityBonus ?? 0, 1)}` }
      ], 4)}
      ${sectionBlock('Production sectors', dataTable(['Sector', 'Category', 'Output', 'Consumption', 'Exportable', 'Import need', 'Utilisation', 'Value'], sectors.map((s) => `<tr>
        <td><strong>${esc(s.name)}</strong></td>
        <td class="muted">${esc(s.category || '—')}</td>
        <td class="right mono">${esc(fmtScore(s.output ?? 0, 2))} <span class="muted">${esc(s.displayUnit || '')}</span></td>
        <td class="right mono">${esc(fmtScore(s.consumption ?? 0, 2))}</td>
        <td class="right mono">${esc(fmtScore(s.exportAvailable ?? 0, 2))}</td>
        <td class="right mono">${esc(fmtScore(s.importNeed ?? 0, 2))}</td>
        <td class="right mono">${esc(fmtPct(s.utilizationPct ?? 0, 1))}</td>
        <td class="right mono">${esc(formatUsd(s.outputValueUsd ?? 0))}</td>
      </tr>`)))}
      ${sectionBlock('Market prices', dataTable(['Product', 'Price', 'Monthly change'], markets.map((m) => `<tr>
        <td>${esc(m.name || m.label || m.id)}</td>
        <td class="right mono">${esc(m.unitPriceNow != null ? `$${Number(m.unitPriceNow).toLocaleString('en-US', { maximumFractionDigits: 2 })}` : fmtScore(m.price ?? 0, 2))} <span class="muted">${esc(m.unit || '')}</span></td>
        <td class="right mono ${(m.monthlyPriceChangePct ?? 0) >= 0 ? 'pos' : 'neg'}">${esc(currencyTag(m.monthlyPriceChangePct ?? 0))}</td>
      </tr>`)))}
      <div><button class="btn btn-sm btn-secondary" data-action="open-trade">Open International Trade</button></div>
      ${note(ov.note)}
    </div>`;
  },
  actions: {
    'open-trade': () => ({ open: 'trade' })
  }
};

/* ------------------------------------------------------------------ */
/* International Trade                                                */
/* ------------------------------------------------------------------ */

function productLookup(ov) {
  const map = {};
  for (const m of ov.markets || []) map[m.id] = { name: m.name || m.label || m.id, unit: m.unit || '' };
  for (const s of ov.sectors || []) map[s.id] = { ...(map[s.id] || {}), name: s.name || map[s.id]?.name || s.id, unit: s.displayUnit || map[s.id]?.unit || '' };
  return map;
}

function offerPartyName(ctx, cid, id) {
  return String(id) === String(cid) ? 'Your country' : countryName(ctx, id);
}

function roundNum(v, digits = 2) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10 ** digits) / 10 ** digits;
}

function fxOf(profile, code) {
  const row = (profile?.currencies || []).find((c) => c.code === code);
  return row?.usdPerUnit || 1;
}

function suggestedLeg(profile, direction, productId, currency) {
  const sectors = profile?.sectors || [];
  const usable = sectors.filter((s) => s.productId !== 'military-equipment');
  const sector = usable.find((s) => s.productId === productId)
    || (direction === 'export'
      ? (profile.exportOpportunities || []).find((s) => s.productId !== 'military-equipment')
      : (profile.importOpportunities || []).find((s) => s.productId !== 'military-equipment'))
    || usable[0];
  const fx = fxOf(profile, currency || 'USD');
  if (!sector) return { direction, productId: productId || 'agricultural-products', quantity: '1', unitPrice: '1', deliverySchedule: 'quarterly', paymentTerms: 'on-delivery', terms: '' };
  const available = direction === 'export'
    ? Math.min(Number(sector.selfExportAvailable) || 0, Number(sector.partnerImportNeed) || 0)
    : Math.min(Number(sector.partnerExportAvailable) || 0, Number(sector.selfImportNeed) || 0);
  const fallback = Math.max(0.01, Math.min(Number(sector.partnerExportAvailable) || 0, Number(sector.partnerImportNeed) || 0, 1));
  const qty = roundNum(Math.max(0.01, (available > 0 ? available : fallback) * 0.25), 2);
  const price = roundNum((Number(sector.marketUnitPriceUsd) || 1) / fx, 2);
  return { direction, productId: sector.productId, quantity: String(qty), unitPrice: String(price), deliverySchedule: 'quarterly', paymentTerms: 'on-delivery', terms: '' };
}

function ensurePartnerDraft(st, profile) {
  if (st.draft && Array.isArray(st.draft.legs) && st.draft.legs.length) return st.draft;
  st.draft = { mode: 'export-only', currency: 'USD', durationYears: 3, terms: '', legs: [suggestedLeg(profile, 'export', null, 'USD')] };
  return st.draft;
}

function packageLegDirectionLabel(offer, leg, cid) {
  const playerIsProposer = String(offer.fromCountryId) === String(cid);
  const relative = playerIsProposer ? leg.direction : (leg.direction === 'export' ? 'import' : 'export');
  return relative === 'export' ? 'You export' : 'You import';
}

function packageOfferCard(ctx, st, ov, offer, cid, direction) {
  const lookup = productLookup(ov);
  const incoming = direction === 'incoming';
  const iAmLastCounter = offer.lastCounterBy && String(offer.lastCounterBy) === String(cid);
  const canRespond = !iAmLastCounter && (incoming || Boolean(offer.lastCounterBy));
  const canCounter = !iAmLastCounter;
  const pc = st.pkgCounters?.[offer.id] || {};
  const otherName = direction === 'incoming' ? countryName(ctx, offer.fromCountryId) : countryName(ctx, offer.toCountryId);
  const playerIsProposer = String(offer.fromCountryId) === String(cid);
  const totals = offer.totals || {};
  const playerExportTotal = playerIsProposer ? (totals.exportTotalValueUsd || 0) : (totals.importTotalValueUsd || 0);
  const playerImportTotal = playerIsProposer ? (totals.importTotalValueUsd || 0) : (totals.exportTotalValueUsd || 0);
  const legsHtml = (offer.legs || []).map((leg, i) => {
    const prod = lookup[leg.productId] || { name: leg.productName || leg.productId, unit: leg.displayUnit || '' };
    const qtyVal = pc[i]?.quantity ?? leg.quantity;
    const priceVal = pc[i]?.unitPrice ?? leg.unitPrice;
    const partyText = `${String(leg.sellerId) === String(cid) ? 'You' : countryName(ctx, leg.sellerId)} → ${String(leg.buyerId) === String(cid) ? 'You' : countryName(ctx, leg.buyerId)}`;
    return `<tr>
      <td><strong>${esc(prod.name)}</strong><br><span class="muted">${esc(packageLegDirectionLabel(offer, leg, cid))} · ${esc(partyText)}</span></td>
      ${canCounter ? `<td><input class="gs-input" style="max-width:110px" type="number" step="0.01" min="0" data-change="pkgCounterField" data-offer="${esc(offer.id)}" data-index="${i}" data-field="quantity" value="${esc(String(qtyVal))}"></td>
      <td><input class="gs-input" style="max-width:150px" type="number" step="0.01" min="0" data-change="pkgCounterField" data-offer="${esc(offer.id)}" data-index="${i}" data-field="unitPrice" value="${esc(String(priceVal))}"></td>` : `<td class="right mono">${esc(fmtScore(qtyVal ?? 0, 2))} <span class="muted">${esc(prod.unit || leg.displayUnit || '')}</span></td><td class="right mono">${esc(Number(priceVal ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 }))} ${esc(leg.currency || offer.currency || 'USD')}</td>`}
      <td class="right mono">${esc(formatUsd(leg.unitPriceUsd || 0))}</td>
      <td class="right mono">${esc(formatUsd(leg.annualValueUsd || 0))}</td>
      <td class="right mono">${esc(formatUsd(leg.totalValueUsd || 0))}</td>
      <td>${esc(leg.deliverySchedule || '—')} · ${esc(leg.paymentTerms || '—')}${leg.terms ? `<br><span class="muted">${esc(leg.terms)}</span>` : ''}</td>
    </tr>`;
  });
  return `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px">
    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <strong>${esc(String(offer.mode || 'package').replace(/-/g, ' '))} package · ${direction === 'incoming' ? `from ${esc(otherName)}` : `to ${esc(otherName)}`}</strong>
      <span class="tag">${esc(offer.id)} · round ${esc(String(offer.negotiationRound || 0))} · ${esc(offer.currency || 'USD')}</span>
    </div>
    <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0">
      <span class="tag">Total ${esc(formatUsd(offer.totalValueUsd || 0))}</span>
      <span class="tag">You export ${esc(formatUsd(playerExportTotal))} · import ${esc(formatUsd(playerImportTotal))}</span>
      <span class="tag ${playerExportTotal >= playerImportTotal ? 'ok' : 'warn'}">Net ${esc(formatUsd(playerExportTotal - playerImportTotal))}</span>
      <span class="tag">${esc(String(offer.durationMonths ?? '—'))} months · expires ${esc(formatMonth(offer.expiresMonth))}</span>
      ${offer.terms ? `<span class="tag">Terms: ${esc(offer.terms)}</span>` : ''}
    </div>
    ${dataTable(['Product / direction', 'Qty', 'Unit price', 'USD/unit', 'Annual value', 'Total value', 'Delivery / payment / terms'], legsHtml)}
    ${offer.lastCounterBy ? `<div class="muted">Last counter by ${esc(offerPartyName(ctx, cid, offer.lastCounterBy))}.</div>` : ''}
    ${canRespond ? `<div class="stack-sm" style="margin-top:6px">
      <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm btn-primary" data-action="offer-response" data-offer="${esc(offer.id)}" data-decision="accept">Accept package & sign contracts</button>
        ${canCounter ? `<button class="btn btn-sm btn-secondary" data-action="offer-response" data-offer="${esc(offer.id)}" data-decision="counter">Send counter-package</button>` : ''}
        <button class="btn btn-sm btn-danger" data-action="offer-response" data-offer="${esc(offer.id)}" data-decision="reject">Reject</button>
      </div>
      ${noteLine('Accepting signs a binding contract for every leg. Each leg is delivered monthly/quarterly/annually in simulation time; missed deliveries or shortfalls trigger penalties, compliance losses and diplomatic consequences.')}
    </div>` : canCounter ? `<div class="stack-sm" style="margin-top:6px">
      <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm btn-secondary" data-action="offer-response" data-offer="${esc(offer.id)}" data-decision="counter">${incoming || offer.lastCounterBy ? 'Send revised package' : 'Revise proposal'}</button>
        ${!incoming ? `<button class="btn btn-sm btn-danger" data-action="offer-response" data-offer="${esc(offer.id)}" data-decision="withdraw">Withdraw proposal</button>` : ''}
      </div>
    </div>` : `<div style="margin-top:6px"><span class="tag warn">Awaiting counterparty response</span>${!incoming ? ` <button class="btn btn-sm btn-danger" data-action="offer-response" data-offer="${esc(offer.id)}" data-decision="withdraw">Withdraw proposal</button>` : ''}</div>`}
  </div>`;
}

function tradeOfferCard(ctx, st, ov, offer, cid, direction) {
  if (offer.kind === 'package') return packageOfferCard(ctx, st, ov, offer, cid, direction);
  const lookup = productLookup(ov);
  const prod = lookup[offer.productId] || { name: offer.productId, unit: '' };
  const stKey = st.counters?.[offer.id] || {};
  const qtyVal = stKey.quantity ?? offer.quantity;
  const priceVal = stKey.unitPrice ?? offer.unitPrice;
  const durVal = stKey.durationMonths ?? offer.durationMonths;
  const incoming = direction === 'incoming';
  const iAmLastCounter = offer.lastCounterBy && String(offer.lastCounterBy) === String(cid);
  const canRespond = !iAmLastCounter && (incoming || Boolean(offer.lastCounterBy));
  return `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px">
    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <strong>${esc(prod.name)} · ${incoming ? `from ${esc(countryName(ctx, offer.fromCountryId))}` : `to ${esc(countryName(ctx, offer.toCountryId))}`}</strong>
      <span class="tag">${esc(offer.id)} · round ${esc(String(offer.negotiationRound || 0))}</span>
    </div>
    <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0">
      <span class="tag">${esc(fmtScore(offer.quantity ?? 0, 2))} ${esc(prod.unit)}</span>
      <span class="tag">$${esc(Number(offer.unitPrice ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 }))}/unit</span>
      <span class="tag">Annual ${esc(formatUsd(offer.annualValueUsd || 0))}</span>
      <span class="tag">Total ${esc(formatUsd(offer.totalValueUsd || 0))}</span>
      <span class="tag">${esc(offer.deliverySchedule || '—')} · ${esc(offer.paymentTerms || '—')}</span>
      <span class="tag">${esc(String(offer.durationMonths ?? '—'))} months</span>
      <span class="tag">Expires ${esc(formatMonth(offer.expiresMonth))}</span>
    </div>
    ${offer.lastCounterBy ? `<div class="muted">Last counter by ${esc(offerPartyName(ctx, cid, offer.lastCounterBy))}.</div>` : ''}
    ${canRespond ? `<div class="stack-sm" style="margin-top:6px">
      <div class="row wrap" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
        <label class="menu-field" style="max-width:120px"><span>Counter qty</span><input class="gs-input" type="number" step="0.1" min="0" data-change="counterField" data-offer="${esc(offer.id)}" data-field="quantity" value="${esc(String(qtyVal))}"></label>
        <label class="menu-field" style="max-width:140px"><span>Counter unit price</span><input class="gs-input" type="number" step="0.01" min="0" data-change="counterField" data-offer="${esc(offer.id)}" data-field="unitPrice" value="${esc(String(priceVal))}"></label>
        <label class="menu-field" style="max-width:110px"><span>Months</span><input class="gs-input" type="number" step="1" min="1" max="120" data-change="counterField" data-offer="${esc(offer.id)}" data-field="durationMonths" value="${esc(String(durVal))}"></label>
      </div>
      <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm btn-primary" data-action="offer-response" data-offer="${esc(offer.id)}" data-decision="accept">Accept & sign contract</button>
        <button class="btn btn-sm btn-secondary" data-action="offer-response" data-offer="${esc(offer.id)}" data-decision="counter">Send counter-offer</button>
        <button class="btn btn-sm btn-danger" data-action="offer-response" data-offer="${esc(offer.id)}" data-decision="reject">Reject</button>
      </div>
      ${noteLine('Accepting signs a binding contract; missed deliveries or shortfalls trigger automatic penalties, compliance losses and diplomatic consequences.')}
    </div>` : `<div style="margin-top:6px"><button class="btn btn-sm btn-danger" data-action="offer-response" data-offer="${esc(offer.id)}" data-decision="withdraw">Withdraw offer</button></div>`}
  </div>`;
}

function contractCard(ctx, st, ov, c, cid, lookup) {
  const prod = lookup[c.productId] || { name: c.productId, unit: '' };
  const isSeller = String(c.sellerId) === String(cid);
  const cpId = isSeller ? c.buyerId : c.sellerId;
  const reneg = c.renegotiation;
  const pending = reneg && reneg.status === 'pending';
  const mine = pending && String(reneg.requestedBy) === String(cid);
  const rkey = st.reneg?.[c.id] || {};
  const rPrice = rkey.unitPrice ?? reneg?.proposed?.unitPrice ?? c.unitPrice;
  const rQty = rkey.quantity ?? reneg?.proposed?.quantity ?? c.annualQuantity;
  const canRequest = c.status === 'active' && !pending;
  return `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px">
    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <strong>${esc(c.id)} · ${esc(prod.name)} · ${isSeller ? 'export to' : 'import from'} ${esc(countryName(ctx, cpId))}</strong>
      <span>${statusTag(c.status)}</span>
    </div>
    <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0">
      <span class="tag">${isSeller ? 'Seller' : 'Buyer'}</span>
      <span class="tag">${esc(fmtScore(c.annualQuantity ?? 0, 2))} ${esc(prod.unit || 'units/yr')}</span>
      <span class="tag">$${esc(Number(c.unitPrice ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 }))}/unit</span>
      ${c.currency && c.currency !== 'USD' ? `<span class="tag">Local ${esc(Number(c.unitPriceLocal ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 }))} ${esc(c.currency)} · fx ${esc(String(c.fxRateUsd ?? 1))}</span>` : ''}
      ${c.packageId ? `<span class="tag">Package ${esc(c.packageId)} · ${esc(String(c.packageMode || '').replace(/-/g, ' '))}</span>` : ''}
      <span class="tag">${esc(c.deliverySchedule || '—')} · ${esc(c.paymentTerms || '—')}</span>
      <span class="tag">Deliveries ${esc(String(c.deliveriesCompleted ?? 0))}/${esc(String(c.deliveriesTotal ?? 0))}</span>
      <span class="tag ${(c.missedDeliveries || 0) > 0 ? 'danger' : ''}">Missed ${esc(String(c.missedDeliveries ?? 0))}</span>
      <span class="tag ${(c.complianceScore ?? 100) < 75 ? 'warn' : 'ok'}">Compliance ${esc(fmtScore(c.complianceScore ?? 100, 0))}/100</span>
      <span class="tag">Value ${esc(formatUsd(c.totalValueUsd || 0))}</span>
      <span class="tag">Ends ${esc(formatMonth(c.endMonth))}</span>
      ${(c.penaltiesPaidUsd || 0) > 0 ? `<span class="tag danger">Penalties ${esc(formatUsd(c.penaltiesPaidUsd))}</span>` : ''}
    </div>
    ${c.terms || c.termsNote ? `<div class="muted">Terms: ${esc([c.terms, c.termsNote].filter(Boolean).join(' · '))}</div>` : ''}
    ${pending ? `<div class="stack-sm" style="border-top:1px dashed var(--border);padding-top:6px">
      <div class="muted">Renegotiation requested by ${esc(offerPartyName(ctx, cid, reneg.requestedBy))} (${esc(formatMonth(reneg.requestedMonth))}): price $${esc(Number(reneg.proposed?.unitPrice ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 }))}, annual volume ${esc(fmtScore(reneg.proposed?.quantity ?? 0, 2))} ${esc(prod.unit)}, ${esc(reneg.proposed?.deliverySchedule || '')}, ${esc(reneg.proposed?.paymentTerms || '')}, ${esc(String(reneg.proposed?.durationMonths ?? '—'))} months.${reneg.note ? ` Note: ${esc(reneg.note)}` : ''}</div>
      ${mine ? '<span class="tag warn">Awaiting counterparty response</span>' : `<div class="row" style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm btn-primary" data-action="reneg-response" data-contract="${esc(c.id)}" data-accept="1">Accept revised terms</button>
        <button class="btn btn-sm btn-danger" data-action="reneg-response" data-contract="${esc(c.id)}" data-accept="0">Reject revision</button>
      </div>`}
    </div>` : ''}
    ${canRequest ? `<div class="stack-sm" style="border-top:1px dashed var(--border);padding-top:6px">
      <strong>Request renegotiation</strong>
      <div class="row wrap" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
        <label class="menu-field" style="max-width:140px"><span>New unit price</span><input class="gs-input" type="number" step="0.01" min="0" data-change="renegField" data-contract="${esc(c.id)}" data-field="unitPrice" value="${esc(String(rPrice))}"></label>
        <label class="menu-field" style="max-width:140px"><span>New annual volume</span><input class="gs-input" type="number" step="0.1" min="0" data-change="renegField" data-contract="${esc(c.id)}" data-field="quantity" value="${esc(String(rQty))}"></label>
        <button class="btn btn-sm btn-secondary" data-action="reneg-request" data-contract="${esc(c.id)}">Send request</button>
      </div>
    </div>` : ''}
    ${(c.history || []).length ? `<details style="margin-top:6px"><summary class="muted">History (${(c.history || []).length})</summary>${historyBlock(c.history.slice(0, 8).map((h) => ({ month: h.month, type: h.type || h.action || 'event', title: h.detail || h.title || '' })), 'Detail', 8)}</details>` : ''}
  </div>`;
}

function partnerDiplomacyBlock(profile) {
  const di = profile.diplomatic || {};
  const dims = di.dimensions || {};
  const rec = di.recognition;
  const rel = di.relation ?? profile.tradeRelation ?? 0;
  const dimLabels = { political: 'Political', economic: 'Economic', security: 'Security', publicPosition: 'Public position', treatyCommitments: 'Treaty commitments' };
  const dimTags = Object.entries(dimLabels).filter(([k]) => Number.isFinite(Number(dims[k]))).map(([k, label]) => `<span class="tag">${esc(label)} ${esc(fmtScore(dims[k], 0))}</span>`).join('');
  const itemName = (item) => typeof item === 'string' ? item : (item?.name || item?.label || item?.type || 'Arrangement');
  const itemNote = (item) => typeof item === 'string' ? '' : (item?.note || item?.asOf || '');
  return `<div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">
    <span class="tag">Relation ${esc(fmtScore(rel, 0))}</span>
    ${dimTags}
    <span class="tag ${profile.sanctioned ? 'danger' : 'ok'}">${profile.sanctioned ? 'Active sanctions — acceptance blocked' : 'No bilateral sanctions'}</span>
    <span class="tag">Recognition: ${esc(rec ? `${rec.recognized === false ? 'Not recognized' : 'Recognized'} · ${rec.status || '—'}` : 'Full diplomatic relations')}</span>
    <span class="tag">Tariffs: you ${esc(fmtPct(profile.self?.tariffRatePct ?? 0, 1))} · partner ${esc(fmtPct(profile.partner?.tariffRatePct ?? 0, 1))}</span>
  </div>
  ${rec?.note ? noteLine(esc(rec.note)) : ''}
  ${di.historicalContext ? noteLine(esc(di.historicalContext)) : ''}
  ${(di.treaties || []).length ? `<div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0"><strong>Treaties:</strong>${di.treaties.slice(0, 8).map((item) => `<span class="tag">${esc(itemName(item))}${itemNote(item) ? ` · ${esc(itemNote(item))}` : ''}</span>`).join('')}</div>` : ''}
  ${(di.tradeAgreements || []).length ? `<div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0"><strong>Trade arrangements:</strong>${di.tradeAgreements.slice(0, 8).map((item) => `<span class="tag">${esc(itemName(item))}${itemNote(item) ? ` · ${esc(itemNote(item))}` : ''}</span>`).join('')}</div>` : ''}
  ${(di.disagreements || []).length ? `<div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0"><strong>Political disagreements:</strong>${di.disagreements.slice(0, 6).map((item) => `<span class="tag warn">${esc(itemName(item))}${itemNote(item) ? ` · ${esc(itemNote(item))}` : ''}</span>`).join('')}</div>` : ''}
  ${(di.ongoingNegotiations || []).length ? `<div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0"><strong>Ongoing negotiations:</strong>${di.ongoingNegotiations.slice(0, 6).map((item) => `<span class="tag">${esc(item.type || item.title || 'Negotiation')}${item.status ? ` · ${esc(item.status)}` : ''}</span>`).join('')}</div>` : ''}`;
}

function partnerNegotiationTab(ctx, st, ov, profile, cid) {
  const draft = ensurePartnerDraft(st, profile);
  const fx = fxOf(profile, draft.currency);
  const durationMonths = Math.max(1, Math.round((Number(draft.durationYears) || 1) * 12));
  const est = estimateTradePackageValue({
    currency: draft.currency, durationMonths,
    legs: draft.legs.map((l) => ({ direction: l.direction, productId: l.productId, quantity: Number(l.quantity) || 0, unitPrice: Number(l.unitPrice) || 0 }))
  });
  const localValue = roundNum(est.totalTradeValueUsd / fx, 0);
  const sectorByProduct = Object.fromEntries((profile.sectors || []).map((s) => [s.productId, s]));
  const lookup = productLookup(ov);
  const productOptionsFor = (selected) => (profile.sectors || []).map((s) => `<option value="${esc(s.productId)}" ${s.productId === selected ? 'selected' : ''}>${esc(s.name)} — partner exp ${esc(fmtScore(s.partnerExportAvailable, 1))} / imp ${esc(fmtScore(s.partnerImportNeed, 1))} ${esc(s.displayUnit)} · ${esc(formatUsd(s.marketUnitPriceUsd))}/unit</option>`).join('');
  const legsHtml = draft.legs.map((leg, i) => {
    const sector = sectorByProduct[leg.productId] || {};
    const qty = Number(leg.quantity) || 0;
    const price = Number(leg.unitPrice) || 0;
    const legUsd = Math.round(qty * price * fx);
    return `<div class="reform-card" style="padding:8px;border:1px dashed var(--border);border-radius:8px;margin-bottom:6px">
      <div class="row wrap" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
        <label class="menu-field" style="max-width:150px"><span>Direction</span>
          <select class="gs-input" data-change="partnerLeg" data-index="${i}" data-field="direction">
            <option value="export" ${leg.direction === 'export' ? 'selected' : ''}>You export → partner</option>
            <option value="import" ${leg.direction === 'import' ? 'selected' : ''}>You import ← partner</option>
          </select>
        </label>
        <label class="menu-field" style="min-width:240px;flex:1"><span>Product</span>
          <select class="gs-input" data-change="partnerLeg" data-index="${i}" data-field="productId">${productOptionsFor(leg.productId)}</select>
        </label>
        <label class="menu-field" style="max-width:110px"><span>Qty (${esc(sector.displayUnit || '')})</span>
          <input class="gs-input" type="number" step="0.01" min="0" data-change="partnerLeg" data-index="${i}" data-field="quantity" value="${esc(String(leg.quantity ?? ''))}">
        </label>
        <label class="menu-field" style="max-width:160px"><span>Unit price (${esc(draft.currency)}/${esc(String(sector.displayUnit || '').split('/')[0] || 'unit')})</span>
          <input class="gs-input" type="number" step="0.01" min="0" data-change="partnerLeg" data-index="${i}" data-field="unitPrice" value="${esc(String(leg.unitPrice ?? ''))}">
        </label>
        ${draft.legs.length > 1 ? `<button class="btn btn-sm btn-danger" data-action="partner-remove-leg" data-index="${i}">Remove</button>` : ''}
      </div>
      <div class="row wrap" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-top:6px">
        <label class="menu-field" style="max-width:150px"><span>Delivery schedule</span>
          <select class="gs-input" data-change="partnerLeg" data-index="${i}" data-field="deliverySchedule">${(profile.deliverySchedules || []).map((s) => `<option value="${s}" ${leg.deliverySchedule === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        </label>
        <label class="menu-field" style="max-width:170px"><span>Payment terms</span>
          <select class="gs-input" data-change="partnerLeg" data-index="${i}" data-field="paymentTerms">${(profile.paymentTerms || []).map((s) => `<option value="${s}" ${leg.paymentTerms === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        </label>
        <label class="menu-field" style="min-width:220px;flex:1"><span>Other terms (leg)</span>
          <input class="gs-input" type="text" maxlength="200" data-change="partnerLeg" data-index="${i}" data-field="terms" value="${esc(leg.terms || '')}" placeholder="Quality, inspection, shipping, penalties…">
        </label>
        <span class="tag">Leg ~${esc(formatUsd(legUsd))}/yr</span>
      </div>
      <div class="muted" style="margin-top:4px">Partner: exports ${esc(fmtScore(sector.partnerExportAvailable ?? 0, 2))} ${esc(sector.displayUnit || '')} · import need ${esc(fmtScore(sector.partnerImportNeed ?? 0, 2))} · production ${esc(fmtScore(sector.partnerProduction ?? 0, 2))} · market ${esc(formatUsd(sector.marketUnitPriceUsd || 0))}/unit · Your export capacity ${esc(fmtScore(sector.selfExportAvailable ?? 0, 2))} / import need ${esc(fmtScore(sector.selfImportNeed ?? 0, 2))}</div>
    </div>`;
  }).join('');
  const pendingPartnerOffers = (profile.pendingOffers || []);
  const activeContracts = (profile.activeContracts || []);
  const endedContracts = (profile.contracts || []).filter((c) => c.status !== 'active').slice(0, 3);
  const marketRows = (profile.sectors || []).map((s) => `<tr>
    <td><strong>${esc(s.name)}</strong></td>
    <td class="right mono">${esc(fmtScore(s.partnerExportAvailable, 2))} <span class="muted">${esc(s.displayUnit || '')}</span></td>
    <td class="right mono">${esc(fmtScore(s.partnerImportNeed, 2))}</td>
    <td class="right mono">${esc(fmtScore(s.partnerProduction, 2))}</td>
    <td class="right mono">${esc(fmtScore(s.selfExportAvailable, 2))}</td>
    <td class="right mono">${esc(fmtScore(s.selfImportNeed, 2))}</td>
    <td class="right mono">${esc(formatUsd(s.marketUnitPriceUsd || 0))} <span class="muted">${esc(s.displayUnit || '')}</span></td>
    <td class="right mono ${(s.marketChangePct ?? 0) >= 0 ? 'pos' : 'neg'}">${esc(currencyTag(s.marketChangePct ?? 0))}</td>
  </tr>`);
  return `<div class="stack-md">
    ${sectionBlock(`Trade with ${profile.partner.name}`, `<div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
      <span class="tag">Your country: ${esc(profile.self.name)}</span>
      <span class="tag">Partner: ${esc(profile.partner.name)} (${esc(profile.partner.iso3 || '')})</span>
      <span class="tag">Partner currency: ${esc(profile.partner.currency)} — ${esc(profile.partner.currencyLabel || '')}</span>
      <span class="tag">${esc(String(profile.partner?.tariffRatePct ?? 0))}% partner tariff</span>
    </div>
    <div style="margin-top:6px">${partnerDiplomacyBlock(profile)}</div>`)}
    ${sectionBlock('Negotiate a trade package', `<div class="stack-sm">
      <div class="row wrap" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
        <label class="menu-field" style="max-width:210px"><span>Agreement type</span>
          <select class="gs-input" data-change="partnerDraft" data-field="mode">${(profile.packageModes || []).map((m) => `<option value="${esc(m.id)}" ${draft.mode === m.id ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select>
        </label>
        <label class="menu-field" style="max-width:190px"><span>Currency</span>
          <select class="gs-input" data-change="partnerDraft" data-field="currency">${(profile.currencies || []).map((c) => `<option value="${esc(c.code)}" ${draft.currency === c.code ? 'selected' : ''}>${esc(c.code)} — ${esc(c.label)}</option>`).join('')}</select>
        </label>
        <label class="menu-field" style="max-width:110px"><span>Duration (years)</span>
          <input class="gs-input" type="number" step="1" min="1" max="10" data-change="partnerDraft" data-field="durationYears" value="${esc(String(draft.durationYears ?? 3))}">
        </label>
        <label class="menu-field" style="min-width:240px;flex:1"><span>Other terms (package)</span>
          <input class="gs-input" type="text" maxlength="300" data-change="partnerDraft" data-field="terms" value="${esc(draft.terms || '')}" placeholder="Dispute resolution, review clauses, guarantees…">
        </label>
      </div>
      <div class="muted">${esc((profile.packageModes || []).find((m) => m.id === draft.mode)?.description || '')} Export-only, import-only, reciprocal and multi-product packages are supported. Add one leg per product; reciprocal agreements need both an export and an import leg.</div>
      ${legsHtml}
      <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm btn-secondary" data-action="partner-add-leg">Add product leg</button>
        <button class="btn btn-sm btn-primary" data-action="partner-submit-package">Submit proposal (${esc(draft.currency)})</button>
      </div>
      <div class="reform-card" style="padding:8px;border:1px solid var(--border);border-radius:8px">
        <strong>Estimated financial value before submission</strong>
        <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">
          <span class="tag">Total trade value ${esc(formatUsd(est.totalTradeValueUsd))} ≈ ${esc(localValue.toLocaleString('en-US'))} ${esc(draft.currency)}</span>
          <span class="tag">You export ${esc(formatUsd(est.exportTotalValueUsd))} (${esc(formatUsd(est.exportAnnualValueUsd))}/yr)</span>
          <span class="tag">You import ${esc(formatUsd(est.importTotalValueUsd))} (${esc(formatUsd(est.importAnnualValueUsd))}/yr)</span>
          <span class="tag ${est.netAnnualValueUsd >= 0 ? 'ok' : 'warn'}">Annual net ${esc(formatUsd(est.netAnnualValueUsd))}</span>
          <span class="tag">Duration ${esc(String(draft.durationYears ?? 1))} yr (${esc(String(durationMonths))} months)</span>
          <span class="tag">FX ~${esc(String(fx))} USD per ${esc(draft.currency)}</span>
        </div>
        ${noteLine(profile.currencyNote || '')}
      </div>
      ${noteLine('The agreement becomes active only after both parties accept. Your counterparty evaluates the proposal on the same market, availability and diplomatic criteria; it may accept, reject, or counter. Pending offers can be reviewed, modified, accepted or rejected in Offers.')}
    </div>`)}
    ${pendingPartnerOffers.length ? sectionBlock(`Pending proposals with ${profile.partner.name} (${pendingPartnerOffers.length})`, pendingPartnerOffers.map((offer) => tradeOfferCard(ctx, st, ov, offer, cid, String(offer.toCountryId) === String(cid) ? 'incoming' : 'outgoing')).join('')) : ''}
    ${sectionBlock(`Existing agreements with ${profile.partner.name} (${activeContracts.length} active)`, activeContracts.length || endedContracts.length
      ? [...activeContracts, ...endedContracts].map((c) => contractCard(ctx, st, ov, c, cid, lookup)).join('')
      : emptyBox('policy', 'No existing trade contracts', 'Use the negotiation builder above to propose a bilateral package.'))}
    ${sectionBlock('Partner production, trade & market prices', dataTable(['Product', 'Partner exports', 'Partner import need', 'Partner production', 'Your export capacity', 'Your import need', 'Market price', 'Monthly Δ'], marketRows))}
  </div>`;
}

export const tradeWindow = {
  id: 'trade',
  title: (ctx, st, params) => {
    const cid = activeCountryId(ctx, st);
    const partnerId = params?.partnerId || st.partnerId;
    if (!cid || !partnerId) return 'International Trade';
    return `Trade Negotiations — ${countryName(ctx, cid)} ↔ ${countryName(ctx, partnerId)}`;
  },
  subtitle: (ctx, st, params) => {
    const partnerId = params?.partnerId || st.partnerId;
    return partnerId
      ? 'Bilateral trade negotiation: configure products, quantities, prices, currency, duration and terms. Agreements become active only after both parties accept.'
      : 'Offers, contracts, compliance, renegotiation and market prices';
  },
  icon: 'trade',
  size: 'wide',
  tabs: (ctx, st, params) => (params?.partnerId || st.partnerId
    ? [
      { id: 'partner', label: 'Negotiate', icon: 'handshake' },
      { id: 'offers', label: 'Offers', icon: 'trade' },
      { id: 'contracts', label: 'Contracts', icon: 'policy' }
    ]
    : [
      { id: 'trade', label: 'Overview', icon: 'trade' },
      { id: 'offers', label: 'Offers', icon: 'handshake' },
      { id: 'contracts', label: 'Contracts', icon: 'policy' },
      { id: 'propose', label: 'New offer', icon: 'plus' }
    ]),
  defaultTab: 'trade',
  defaultState: () => ({ counters: {}, pkgCounters: {}, reneg: {}, draft: null, partnerId: null, form: { productId: '', toCountryId: '', quantity: '', unitPrice: '', durationMonths: 12, deliverySchedule: 'quarterly', paymentTerms: 'on-delivery' } }),
  headerTags(ctx, st, params) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return '';
    const partnerId = params?.partnerId || st.partnerId;
    if (partnerId) {
      const profile = getPartnerTradeProfile(ctx.world, cid, partnerId);
      if (!profile) return '';
      return `<span class="tag">${esc(profile.partner.name)}</span><span class="tag">${esc(String(profile.pendingOffers?.length || 0))} pending</span><span class="tag">${esc(String(profile.activeContracts?.length || 0))} active contracts</span>${profile.sanctioned ? '<span class="tag danger">Sanctions</span>' : ''}`;
    }
    const ov = getTradeOverview(ctx.world, cid);
    return ov ? `<span class="tag warn">${ov.incomingOffers?.length || 0} incoming offers</span><span class="tag">${ov.activeContracts?.length || 0} active contracts</span>` : '';
  },
  render(ctx, st, params, tab) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return emptyBox('trade', 'No country selected', 'Start or load a campaign to view trade.');
    const partnerId = params?.partnerId || st.partnerId || null;
    const ov = getTradeOverview(ctx.world, cid);
    if (!ov) return emptyBox('trade', 'No trade data', 'No trade profile is available.');
    const lookup = productLookup(ov);
    if (partnerId) {
      const profile = getPartnerTradeProfile(ctx.world, cid, partnerId);
      if (!profile) return emptyBox('trade', 'Partner unavailable', 'The selected country could not be loaded for trade negotiations.');
      const effectiveTab = ['partner', 'offers', 'contracts'].includes(tab) ? tab : 'partner';
      if (effectiveTab === 'offers') {
        const incoming = (ov.incomingOffers || []).filter((o) => String(o.fromCountryId) === String(partnerId));
        const outgoing = (ov.outgoingOffers || []).filter((o) => String(o.toCountryId) === String(partnerId));
        return `<div class="stack-md">
          ${sectionBlock(`Incoming proposals from ${profile.partner.name} (${incoming.length})`, incoming.length ? incoming.map((o) => tradeOfferCard(ctx, st, ov, o, cid, 'incoming')).join('') : '<p class="muted">No pending incoming proposals from this partner. AI governments may send offers as months advance.</p>')}
          ${sectionBlock(`Your outgoing proposals to ${profile.partner.name} (${outgoing.length})`, outgoing.length ? outgoing.map((o) => tradeOfferCard(ctx, st, ov, o, cid, 'outgoing')).join('') : '<p class="muted">No pending outgoing proposals to this partner.</p>')}
        </div>`;
      }
      if (effectiveTab === 'contracts') {
        const rows = (profile.contracts || []);
        return `<div class="stack-md">
          ${sectionBlock(`Contracts with ${profile.partner.name} (${rows.filter((c) => c.status === 'active').length} active)`, `<p class="muted">Active and historical contracts between ${esc(profile.self.name)} and ${esc(profile.partner.name)}. Missed deliveries or shortfalls trigger penalties, compliance loss and diplomatic consequences.</p>${rows.length ? rows.map((c) => contractCard(ctx, st, ov, c, cid, lookup)).join('') : emptyBox('policy', 'No contracts yet', 'Configure a package in the Negotiate tab or accept an incoming proposal.')}`)}
        </div>`;
      }
      return partnerNegotiationTab(ctx, st, ov, profile, cid);
    }
    if (tab === 'offers') {
      const incoming = ov.incomingOffers || [];
      const outgoing = ov.outgoingOffers || [];
      return `<div class="stack-md">
        ${sectionBlock(`Incoming offers (${incoming.length})`, incoming.length ? incoming.map((o) => tradeOfferCard(ctx, st, ov, o, cid, 'incoming')).join('') : '<p class="muted">No pending incoming offers. AI exporters may send offers as months advance.</p>')}
        ${sectionBlock(`Outgoing offers (${outgoing.length})`, outgoing.length ? outgoing.map((o) => tradeOfferCard(ctx, st, ov, o, cid, 'outgoing')).join('') : '<p class="muted">No pending outgoing offers.</p>')}
      </div>`;
    }
    if (tab === 'contracts') {
      const contracts = ov.contracts || [];
      return `<div class="stack-md">
        <p class="muted">Active and historical contracts where your country is seller or buyer. Missed deliveries or shortfalls automatically trigger penalties, compliance loss and relation damage.</p>
        ${contracts.length ? contracts.map((c) => contractCard(ctx, st, ov, c, cid, lookup)).join('') : emptyBox('policy', 'No contracts yet', 'Accept an incoming offer or send an offer to sign a trade contract.')}
      </div>`;
    }
    const f = st.form || {};
    if (tab === 'propose') {
      const productOptions = Object.values(ov.sectors || {}).map((s) => [s.id, `${s.name} (${fmtScore(s.exportAvailable ?? 0, 1)} ${s.displayUnit || ''} exportable · market $${Number(s.marketUnitPrice ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}/unit)`]);
      const partnerOptions = listCountries(ctx).filter((c) => c.id !== String(cid)).map((c) => [c.id, c.name]);
      return `<div class="stack-md">
        ${sectionBlock('Propose a trade offer', `<div class="stack-sm">
          <div class="grid-2">
            <label class="menu-field"><span>Product</span>
              <select class="gs-input" data-change="formField" data-field="productId">${['<option value="">Select a product…</option>', ...productOptions.map(([v, l]) => `<option value="${esc(v)}" ${f.productId === v ? 'selected' : ''}>${esc(l)}</option>`)].join('')}</select>
            </label>
            <label class="menu-field"><span>Buyer country</span>
              <select class="gs-input" data-change="formField" data-field="toCountryId">${['<option value="">Select a buyer…</option>', ...partnerOptions.map(([v, l]) => `<option value="${esc(v)}" ${String(f.toCountryId) === String(v) ? 'selected' : ''}>${esc(l)}</option>`)].join('')}</select>
            </label>
          </div>
          <div class="grid-4">
            <label class="menu-field"><span>Quantity (optional)</span><input class="gs-input" type="number" step="0.1" min="0" data-change="formField" data-field="quantity" value="${esc(String(f.quantity ?? ''))}" placeholder="auto"></label>
            <label class="menu-field"><span>Unit price USD (optional)</span><input class="gs-input" type="number" step="0.01" min="0" data-change="formField" data-field="unitPrice" value="${esc(String(f.unitPrice ?? ''))}" placeholder="market"></label>
            <label class="menu-field"><span>Duration (months)</span><input class="gs-input" type="number" step="1" min="1" max="120" data-change="formField" data-field="durationMonths" value="${esc(String(f.durationMonths ?? 12))}"></label>
            <label class="menu-field"><span>Delivery schedule</span>
              <select class="gs-input" data-change="formField" data-field="deliverySchedule">${['monthly', 'quarterly', 'annual'].map((s) => `<option value="${s}" ${f.deliverySchedule === s ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select>
            </label>
          </div>
          <label class="menu-field" style="max-width:260px"><span>Payment terms</span>
            <select class="gs-input" data-change="formField" data-field="paymentTerms">${['on-delivery', 'prepaid', 'letter-of-credit', 'net-30'].map((s) => `<option value="${s}" ${f.paymentTerms === s ? 'selected' : ''}>${s.replace(/-/g, ' ')}</option>`).join('')}</select>
          </label>
          <div><button class="btn btn-primary btn-sm" data-action="send-offer">Send offer</button></div>
          ${noteLine('The buyer AI government evaluates the offer and may accept, reject, or counter. Prices must stay within 35%–300% of the modelled market benchmark. Your country must have enough exportable surplus to cover the contract.')}
        </div>`)}
        ${sectionBlock('Market reference', dataTable(['Product', 'Market price', 'Monthly change'], (ov.markets || []).map((m) => `<tr>
          <td>${esc(m.name || m.label || m.id)}</td>
          <td class="right mono">$${esc(Number(m.unitPriceNow ?? m.price ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 }))} <span class="muted">${esc(m.unit || '')}</span></td>
          <td class="right mono ${(m.monthlyPriceChangePct ?? 0) >= 0 ? 'pos' : 'neg'}">${esc(currencyTag(m.monthlyPriceChangePct ?? 0))}</td>
        </tr>`)))}
      </div>`;
    }
    return `<div class="stack-md">
      ${statGrid([
        { label: 'Exports', value: fmtCompactUsd(ov.exportsValue || 0), sub: 'annualised' },
        { label: 'Imports', value: fmtCompactUsd(ov.importsValue || 0), sub: 'annualised' },
        { label: 'Trade balance', value: fmtCompactUsd(ov.tradeBalance || 0), sub: ov.tradeBalance >= 0 ? 'surplus' : 'deficit', accent: ov.tradeBalance >= 0 ? 'gold' : 'warn' },
        { label: 'Active contracts', value: String((ov.activeContracts || []).length), sub: `${(ov.incomingOffers || []).length} incoming offers · tariff ${fmtPct(ov.tariffRatePct ?? 0, 1)}` }
      ], 4)}
      ${sectionBlock('Tradeable surplus & import requirements', dataTable(['Product', 'Export capacity', 'Import requirement', 'Market price', 'Monthly change'], (ov.sectors || []).map((s) => `<tr>
        <td><strong>${esc(s.name)}</strong></td>
        <td class="right mono">${esc(fmtScore(s.exportCapacity ?? s.exportAvailable ?? 0, 2))} <span class="muted">${esc(s.displayUnit || '')}</span></td>
        <td class="right mono">${esc(fmtScore(s.importRequirement ?? s.importNeed ?? 0, 2))}</td>
        <td class="right mono">$${esc(Number(s.marketUnitPrice ?? 0).toLocaleString('en-US', { maximumFractionDigits: 2 }))}</td>
        <td class="right mono ${(s.marketChangePct ?? 0) >= 0 ? 'pos' : 'neg'}">${esc(currencyTag(s.marketChangePct ?? 0))}</td>
      </tr>`)))}
      <div class="row" style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm btn-primary" data-action="goto-tab" data-tab="offers">Review offers (${(ov.incomingOffers || []).length})</button>
        <button class="btn btn-sm btn-secondary" data-action="goto-tab" data-tab="contracts">Contracts (${(ov.activeContracts || []).length})</button>
        <button class="btn btn-sm btn-secondary" data-action="goto-tab" data-tab="propose">New offer</button>
        <button class="btn btn-sm btn-secondary" data-action="open-production">Production detail</button>
      </div>
    </div>`;
  },
  actions: {
    'goto-tab': (ctx, st, ds) => { st.tab = ds.tab; return null; },
    'open-production': () => ({ open: 'production' }),
    'offer-response': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      const offerId = ds.offer;
      const decision = ds.decision;
      const offer = ctx.world.expansion?.trade?.offers?.find((o) => o.id === offerId);
      const payload = {};
      if (decision === 'counter') {
        if (offer?.kind === 'package') {
          const pc = st.pkgCounters?.[offerId] || {};
          payload.legs = (offer.legs || []).map((leg, i) => ({
            legId: leg.id,
            quantity: pc[i]?.quantity !== undefined && pc[i]?.quantity !== '' ? Number(pc[i].quantity) : leg.quantity,
            unitPrice: pc[i]?.unitPrice !== undefined && pc[i]?.unitPrice !== '' ? Number(pc[i].unitPrice) : leg.unitPrice
          }));
        } else {
          const cur = st.counters?.[offerId] || {};
          if (cur.quantity !== '' && cur.quantity != null) payload.quantity = Number(cur.quantity);
          if (cur.unitPrice !== '' && cur.unitPrice != null) payload.unitPrice = Number(cur.unitPrice);
          if (cur.durationMonths !== '' && cur.durationMonths != null) payload.durationMonths = Number(cur.durationMonths);
        }
      }
      const res = respondTradeOffer(ctx.world, offerId, cid, decision, payload, ctx.month);
      if (res.ok && offer?.kind === 'package' && decision === 'counter' && st.pkgCounters) delete st.pkgCounters[offerId];
      return resultFeedback(res, 'Offer updated.');
    },
    'send-offer': (ctx, st) => {
      const cid = activeCountryId(ctx, st);
      const f = st.form || {};
      if (!f.productId) return { message: 'Select a product.', kind: 'err', toast: true };
      if (!f.toCountryId) return { message: 'Select a buyer country.', kind: 'err', toast: true };
      const input = {
        toCountryId: f.toCountryId,
        productId: f.productId,
        durationMonths: Number(f.durationMonths) || 12,
        deliverySchedule: f.deliverySchedule || 'quarterly',
        paymentTerms: f.paymentTerms || 'on-delivery'
      };
      if (Number(f.quantity) > 0) input.quantity = Number(f.quantity);
      if (Number(f.unitPrice) > 0) input.unitPrice = Number(f.unitPrice);
      const res = proposeTradeOffer(ctx.world, cid, input, ctx.month);
      return resultFeedback(res, 'Offer sent.');
    },
    'partner-add-leg': (ctx, st, ds, el, params) => {
      const cid = activeCountryId(ctx, st);
      const partnerId = params?.partnerId || st.partnerId;
      const profile = getPartnerTradeProfile(ctx.world, cid, partnerId);
      if (!profile) return null;
      const draft = ensurePartnerDraft(st, profile);
      let direction = 'export';
      if (draft.mode === 'import-only') direction = 'import';
      else if (draft.mode === 'reciprocal' || draft.mode === 'multi-product') {
        const last = draft.legs[draft.legs.length - 1];
        direction = last?.direction === 'export' ? 'import' : 'export';
      }
      const used = new Set(draft.legs.map((l) => l.productId));
      const preferred = direction === 'export'
        ? (profile.exportOpportunities || []).find((s) => !used.has(s.productId) && s.productId !== 'military-equipment')
        : (profile.importOpportunities || []).find((s) => !used.has(s.productId) && s.productId !== 'military-equipment');
      const fallback = (profile.sectors || []).find((s) => !used.has(s.productId) && s.productId !== 'military-equipment');
      const productId = preferred?.productId || fallback?.productId || null;
      draft.legs.push(suggestedLeg(profile, direction, productId, draft.currency));
      return null;
    },
    'partner-remove-leg': (ctx, st, ds, el, params) => {
      const cid = activeCountryId(ctx, st);
      const partnerId = params?.partnerId || st.partnerId;
      const profile = getPartnerTradeProfile(ctx.world, cid, partnerId);
      if (!profile) return null;
      const draft = ensurePartnerDraft(st, profile);
      const index = Number(ds.index);
      if (Number.isInteger(index) && index >= 0 && index < draft.legs.length && draft.legs.length > 1) draft.legs.splice(index, 1);
      return null;
    },
    'partner-submit-package': (ctx, st, ds, el, params) => {
      const cid = activeCountryId(ctx, st);
      const partnerId = params?.partnerId || st.partnerId;
      const profile = getPartnerTradeProfile(ctx.world, cid, partnerId);
      if (!profile) return { message: 'Partner unavailable.', kind: 'err', toast: true };
      const draft = ensurePartnerDraft(st, profile);
      const durationMonths = Math.max(1, Math.round((Number(draft.durationYears) || 1) * 12));
      const legs = (draft.legs || []).map((leg) => ({
        direction: leg.direction, productId: leg.productId,
        quantity: Number(leg.quantity), unitPrice: Number(leg.unitPrice),
        deliverySchedule: leg.deliverySchedule, paymentTerms: leg.paymentTerms, terms: leg.terms || ''
      }));
      if (!legs.length) return { message: 'Add at least one product leg.', kind: 'err', toast: true };
      if (legs.some((l) => !(l.quantity > 0))) return { message: 'Each leg needs a positive quantity.', kind: 'err', toast: true };
      if (legs.some((l) => !(l.unitPrice > 0))) return { message: 'Each leg needs a positive unit price.', kind: 'err', toast: true };
      const res = proposeTradePackage(ctx.world, cid, {
        toCountryId: partnerId, mode: draft.mode, currency: draft.currency, durationMonths, legs,
        terms: draft.terms || '', origin: 'player'
      }, ctx.month);
      if (!res.ok) return resultFeedback(res, 'Proposal failed.');
      const offer = res.offer;
      const evaluation = evaluateTradePackage(ctx.world, offer, String(partnerId));
      let follow;
      if (evaluation.recommendation === 'accept') {
        follow = respondTradeOffer(ctx.world, offer.id, partnerId, 'accept', {}, ctx.month);
      } else if (evaluation.recommendation === 'reject') {
        follow = respondTradeOffer(ctx.world, offer.id, partnerId, 'reject', { note: evaluation.reasons[0] || '' }, ctx.month);
      } else {
        const counterLegs = buildPackageCounterLegs(ctx.world, offer, String(partnerId));
        follow = respondTradeOffer(ctx.world, offer.id, partnerId, 'counter', { legs: counterLegs, note: evaluation.reasons[0] || '' }, ctx.month);
      }
      st.draft = null;
      if (follow?.ok) {
        const msg = evaluation.recommendation === 'accept'
          ? `${follow.message} The agreement is now active.`
          : evaluation.recommendation === 'reject'
            ? `Proposal ${offer.id} was rejected by ${profile.partner.name}: ${evaluation.reasons[0] || 'terms not acceptable.'}`
            : `Proposal ${offer.id} sent; ${profile.partner.name} sent a counter-package. Review it in Offers.`;
        return { message: msg, kind: evaluation.recommendation === 'reject' ? 'err' : 'ok', toast: true };
      }
      return resultFeedback(follow || res, 'Proposal sent.');
    },
    'reneg-request': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      const cur = st.reneg?.[ds.contract] || {};
      const changes = {};
      if (Number(cur.unitPrice) > 0) changes.unitPrice = Number(cur.unitPrice);
      if (Number(cur.quantity) > 0) changes.quantity = Number(cur.quantity);
      return resultFeedback(renegotiateContract(ctx.world, ds.contract, cid, changes, ctx.month), 'Renegotiation requested.');
    },
    'reneg-response': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      return resultFeedback(respondRenegotiation(ctx.world, ds.contract, cid, ds.accept === '1', ctx.month), 'Renegotiation updated.');
    }
  },
  changes: {
    counterField(ctx, st, value, el) {
      st.counters ||= {};
      st.counters[el.dataset.offer] ||= {};
      st.counters[el.dataset.offer][el.dataset.field] = value;
      return null;
    },
    pkgCounterField(ctx, st, value, el) {
      st.pkgCounters ||= {};
      const offerId = el.dataset.offer;
      const idx = Number(el.dataset.index);
      st.pkgCounters[offerId] ||= {};
      st.pkgCounters[offerId][idx] ||= {};
      st.pkgCounters[offerId][idx][el.dataset.field] = value;
      return null;
    },
    partnerDraft(ctx, st, value, el, params) {
      const cid = activeCountryId(ctx, st);
      const partnerId = params?.partnerId || st.partnerId;
      const profile = getPartnerTradeProfile(ctx.world, cid, partnerId);
      if (!profile) return null;
      const draft = ensurePartnerDraft(st, profile);
      const field = el.dataset.field;
      if (field === 'currency') {
        const oldFx = fxOf(profile, draft.currency);
        const newFx = fxOf(profile, value);
        draft.currency = value;
        if (oldFx && newFx) {
          for (const leg of draft.legs) leg.unitPrice = String(roundNum((Number(leg.unitPrice) || 0) * oldFx / newFx, 2));
        }
      } else if (field === 'durationYears') {
        draft.durationYears = Math.max(1, Math.min(10, Math.round(Number(value) || 1)));
      } else if (field === 'mode') {
        draft.mode = value;
      } else if (field === 'terms') {
        draft.terms = value;
      }
      return null;
    },
    partnerLeg(ctx, st, value, el, params) {
      const cid = activeCountryId(ctx, st);
      const partnerId = params?.partnerId || st.partnerId;
      const profile = getPartnerTradeProfile(ctx.world, cid, partnerId);
      if (!profile) return null;
      const draft = ensurePartnerDraft(st, profile);
      const index = Number(el.dataset.index);
      const leg = draft.legs[index];
      if (!leg) return null;
      const field = el.dataset.field;
      if (field === 'productId') {
        leg.productId = value;
        const sector = (profile.sectors || []).find((s) => s.productId === value);
        if (sector) {
          const fx = fxOf(profile, draft.currency);
          leg.unitPrice = String(roundNum((Number(sector.marketUnitPriceUsd) || 0) / fx, 2));
          const available = leg.direction === 'export'
            ? Math.min(Number(sector.selfExportAvailable) || 0, Number(sector.partnerImportNeed) || 0)
            : Math.min(Number(sector.partnerExportAvailable) || 0, Number(sector.selfImportNeed) || 0);
          if (available > 0) leg.quantity = String(roundNum(Math.max(0.01, available * 0.25), 2));
        }
      } else if (field === 'direction') {
        leg.direction = value === 'import' ? 'import' : 'export';
      } else if (field === 'quantity' || field === 'unitPrice' || field === 'terms') {
        leg[field] = value;
      } else if (field === 'deliverySchedule' || field === 'paymentTerms') {
        leg[field] = value;
      }
      return null;
    },
    renegField(ctx, st, value, el) {
      st.reneg ||= {};
      st.reneg[el.dataset.contract] ||= {};
      st.reneg[el.dataset.contract][el.dataset.field] = value;
      return null;
    },
    formField(ctx, st, value, el) {
      st.form ||= {};
      st.form[el.dataset.field] = value;
      return null;
    }
  }
};

/* ------------------------------------------------------------------ */
/* Central Bank                                                       */
/* ------------------------------------------------------------------ */

export const centralBankWindow = {
  id: 'centralBank',
  title: 'Central Bank & Monetary Policy',
  subtitle: 'Policy rate, inflation, credibility, independence and review requests',
  icon: 'budget',
  size: 'wide',
  defaultState: () => ({ rateInput: '', reviewNote: '' }),
  headerTags(ctx, st) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return '';
    const ov = getCentralBankOverview(ctx.world, cid);
    return ov ? `<span class="tag">Rate ${esc(fmtScore(ov.policyRate ?? 0, 2))}%</span><span class="tag ${ov.canDirect ? 'warn' : 'ok'}">${ov.canDirect ? 'Political influence' : 'Independent bank'}</span>` : '';
  },
  render(ctx, st) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return emptyBox('budget', 'No country selected', 'Start or load a campaign to view monetary policy.');
    const ov = getCentralBankOverview(ctx.world, cid);
    if (!ov) return emptyBox('budget', 'No central bank data', 'No monetary authority is available.');
    const b = ov.bank || {};
    const hist = ov.history || [];
    const rateInput = st.rateInput !== '' && st.rateInput != null ? st.rateInput : ov.policyRate;
    return `<div class="stack-md">
      ${sectionBlock(`${b.name || 'Central bank'}${b.shortName ? ` (${b.shortName})` : ''}`, `<div class="stack-sm">
        <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
          <span class="tag gold">${esc(b.currencyCode || '—')} ${esc(b.currencyName || '')}</span>
          <span class="tag">${esc(b.structure || '—')}</span>
          <span class="tag">${esc(b.decisionBody || '')}</span>
          <span class="tag">${esc(b.headquarters || '')}</span>
          <span class="tag ${ov.shared ? 'warn' : ''}">${ov.shared ? 'Shared currency area' : 'National central bank'}</span>
          <span class="tag">Chair: ${esc(b.chair || '—')}</span>
        </div>
        <p class="muted">${esc(b.mandate || '')}</p>
        ${noteLine(ov.note || '')}
      </div>`)}
      ${statGrid([
        { label: 'Policy rate', value: `${fmtScore(ov.policyRate ?? 0, 2)}%`, sub: `stance: ${esc(ov.stance || '—')}`, accent: 'gold' },
        { label: 'Inflation', value: `${fmtScore(ov.inflation ?? 0, 2)}%`, sub: `target ${fmtScore(ov.target ?? 0, 2)}% · gap ${esc(signed(ov.gap ?? 0, 2))}pp` },
        { label: 'Real policy rate', value: `${fmtScore(ov.realRate ?? 0, 2)}%`, sub: `neutral ${fmtScore(ov.neutralRate ?? 0, 2)}%` },
        { label: 'Taylor rule guide', value: `${fmtScore(ov.taylorSuggested ?? 0, 2)}%`, sub: 'model estimate, not a mandate' },
        { label: 'Independence', value: `${fmtScore(ov.independence ?? 0, 0)}/100`, sub: ov.canDirect ? 'government influence available' : 'insulated from direct orders' },
        { label: 'Credibility', value: `${fmtScore(ov.credibility ?? 0, 0)}/100`, sub: `reserves ${formatUsdBn((ov.reservesUsd || 0) / 1e9)}` },
        { label: 'Growth', value: `${fmtScore(ov.growth ?? 0, 2)}%`, sub: `balance sheet ${formatUsdBn(ov.balanceSheetUsdBn || 0)}` },
        { label: 'Review request', value: ov.reviewPending ? 'Pending' : 'None', sub: ov.reviewPending ? 'awaiting bank response' : 'no open request', accent: ov.reviewPending ? 'warn' : '' }
      ], 4)}
      ${sectionBlock('Policy rate decisions', `<div class="stack-sm">
        <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-sm btn-primary" data-action="policy" data-act="ease">Ease −0.50</button>
          <button class="btn btn-sm btn-secondary" data-action="policy" data-act="adjust" data-value="-0.25">−0.25</button>
          <button class="btn btn-sm btn-secondary" data-action="policy" data-act="hold">Hold</button>
          <button class="btn btn-sm btn-secondary" data-action="policy" data-act="adjust" data-value="0.25">+0.25</button>
          <button class="btn btn-sm btn-primary" data-action="policy" data-act="tighten">Tighten +0.50</button>
        </div>
        <div class="row wrap" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
          <label class="menu-field" style="max-width:160px"><span>Set rate directly (%)</span><input class="gs-input" type="number" step="0.05" min="0" max="60" data-change="rateInput" value="${esc(String(rateInput))}"></label>
          <button class="btn btn-sm btn-secondary" data-action="policy" data-act="set-rate">Set rate</button>
        </div>
        ${noteLine(ov.canDirect ? 'The government can instruct the bank, but moving rates against an independent bank’s mandate damages credibility.' : 'Direct instructions are not available for this independent bank. Request a policy review with your reasoning instead; the bank answers through its own decision body.')}
      </div>`)}
      ${sectionBlock('Request a policy review', `<div class="stack-sm">
        <label class="menu-field"><span>Note to the bank’s decision body</span><input class="gs-input" type="text" data-change="reviewNote" value="${esc(st.reviewNote || '')}" placeholder="e.g. Inflation is below target; consider easing at the next meeting."></label>
        <div class="row" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          <button class="btn btn-sm btn-secondary" data-action="request-review" ${ov.reviewPending ? 'disabled' : ''}>Submit review request</button>
          ${ov.reviewPending ? '<span class="tag warn">Review pending</span>' : ''}
        </div>
      </div>`)}
      ${sectionBlock('Monetary policy record', hist.length ? dataTable(['Month', 'Action', 'Rate change', 'Source', 'Note'], hist.slice().reverse().map((h) => `<tr>
        <td class="mono">${esc(formatMonth(h.month))}</td>
        <td>${esc(String(h.action || 'hold').replace(/-/g, ' '))}</td>
        <td class="mono">${h.previousRate != null && h.newRate != null ? `${esc(String(h.previousRate))}% → ${esc(String(h.newRate))}%` : '—'}</td>
        <td>${esc(h.source || '—')}</td>
        <td class="muted">${esc(h.note || '')}${h.credibilityDelta ? ` · credibility ${esc(signed(h.credibilityDelta, 2))}` : ''}</td>
      </tr>`)) : '<p class="muted">No policy decisions recorded.</p>')}
      ${sectionBlock('Currency area members', `<div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">${(ov.members || []).map((m) => `<span class="tag">${esc(m.iso3 || '')} ${esc(m.name)}${String(m.id) === String(cid) ? ' (you)' : ''}</span>`).join('')}</div>`)}
    </div>`;
  },
  actions: {
    'policy': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      const act = ds.act;
      const value = act === 'set-rate' ? Number(st.rateInput !== '' && st.rateInput != null ? st.rateInput : getCentralBankOverview(ctx.world, cid)?.policyRate) : Number(ds.value || 0);
      const res = decideCentralBankPolicy(ctx.world, cid, act, value, ctx.month);
      if (res?.requiresReview) {
        return { message: `${res.reason} Use “Submit review request” below.`, kind: 'err', toast: true };
      }
      return resultFeedback(res, 'Monetary decision recorded.');
    },
    'request-review': (ctx, st) => {
      const cid = activeCountryId(ctx, st);
      return resultFeedback(requestCentralBankReview(ctx.world, cid, st.reviewNote || '', ctx.month), 'Review request submitted.');
    }
  },
  changes: {
    rateInput(ctx, st, value) { st.rateInput = value; return null; },
    reviewNote(ctx, st, value) { st.reviewNote = value; return null; }
  }
};

/* ------------------------------------------------------------------ */
/* Investment                                                         */
/* ------------------------------------------------------------------ */

function investmentCard(ctx, proposal, cid, mode, st) {
  const typeLabel = proposal.type;
  const cur = st.invCounters?.[proposal.id] || {};
  const amountVal = cur.amountUsd ?? proposal.amountUsd;
  const durVal = cur.durationMonths ?? proposal.durationMonths;
  const eqVal = cur.equitySharePct ?? proposal.equitySharePct;
  const retVal = cur.expectedReturnPct ?? proposal.expectedReturnPct;
  const otherId = mode === 'incoming' ? proposal.sponsorCountryId : proposal.targetCountryId;
  const isCounterByHost = proposal.lastCounterBy && String(proposal.lastCounterBy) === String(proposal.targetCountryId);
  return `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px">
    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <strong>${esc(proposal.sponsorName || 'Investor')} · ${esc(String(typeLabel))} · ${mode === 'incoming' ? 'into your country' : `into ${esc(countryName(ctx, otherId))}`}</strong>
      <span class="tag">${esc(proposal.id)} · round ${esc(String(proposal.negotiationRound || 0))}</span>
    </div>
    <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0">
      <span class="tag">${esc(formatUsd(proposal.amountUsd || 0))}</span>
      <span class="tag">${esc(String(proposal.durationMonths ?? '—'))} months</span>
      <span class="tag">Host equity ${esc(fmtScore(proposal.equitySharePct ?? 0, 1))}%</span>
      <span class="tag">Expected return cap ${esc(fmtScore(proposal.expectedReturnPct ?? 0, 1))}%</span>
      <span class="tag">${esc(String(proposal.sponsorKind || '').replace(/-/g, ' '))}</span>
      <span class="tag">Expires ${esc(formatMonth(proposal.expiresMonth))}</span>
    </div>
    ${proposal.note ? `<div class="muted">${esc(proposal.note)}</div>` : ''}
    ${proposal.decisionReason ? `<div class="muted">${esc(proposal.decisionReason)}</div>` : ''}
    ${mode === 'incoming' ? `<div class="stack-sm" style="margin-top:6px">
      <div class="row wrap" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap">
        <label class="menu-field" style="max-width:150px"><span>Counter amount USD</span><input class="gs-input" type="number" step="1000000" min="0" data-change="invCounter" data-proposal="${esc(proposal.id)}" data-field="amountUsd" value="${esc(String(amountVal))}"></label>
        <label class="menu-field" style="max-width:110px"><span>Months</span><input class="gs-input" type="number" step="1" min="4" max="120" data-change="invCounter" data-proposal="${esc(proposal.id)}" data-field="durationMonths" value="${esc(String(durVal))}"></label>
        <label class="menu-field" style="max-width:120px"><span>Host equity %</span><input class="gs-input" type="number" step="1" min="5" max="100" data-change="invCounter" data-proposal="${esc(proposal.id)}" data-field="equitySharePct" value="${esc(String(eqVal))}"></label>
        <label class="menu-field" style="max-width:130px"><span>Return cap %</span><input class="gs-input" type="number" step="0.5" min="1" max="25" data-change="invCounter" data-proposal="${esc(proposal.id)}" data-field="expectedReturnPct" value="${esc(String(retVal))}"></label>
      </div>
      <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm btn-primary" data-action="inv-response" data-proposal="${esc(proposal.id)}" data-decision="accept">Approve</button>
        <button class="btn btn-sm btn-secondary" data-action="inv-response" data-proposal="${esc(proposal.id)}" data-decision="counter">Send counter-terms</button>
        <button class="btn btn-sm btn-danger" data-action="inv-response" data-proposal="${esc(proposal.id)}" data-decision="reject">Reject</button>
      </div>
      ${noteLine('Host approval is required before any foreign investment is disbursed. Approved projects disburse monthly from the sponsor and pay returns to the sponsor over time.')}
    </div>` : `<div class="stack-sm" style="margin-top:6px">
      ${isCounterByHost && proposal.status === 'pending' ? `<div class="row" style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm btn-primary" data-action="inv-response" data-proposal="${esc(proposal.id)}" data-decision="accept">Accept host counter-terms</button>
        <button class="btn btn-sm btn-danger" data-action="inv-response" data-proposal="${esc(proposal.id)}" data-decision="reject">Decline</button>
      </div>` : `<span class="tag warn">Awaiting host government response</span>`}
    </div>`}
  </div>`;
}

export const investmentWindow = {
  id: 'investment',
  title: 'Investment',
  subtitle: 'Investment climate, inward proposals, outward projects and returns',
  icon: 'markets',
  size: 'wide',
  tabs: [
    { id: 'investment', label: 'Climate', icon: 'markets' },
    { id: 'incoming', label: 'Incoming proposals', icon: 'inbox' },
    { id: 'outward', label: 'Outward', icon: 'handshake' },
    { id: 'projects', label: 'Projects', icon: 'projects' }
  ],
  defaultTab: 'investment',
  defaultState: () => ({ invCounters: {}, form: { type: 'infrastructure', targetId: '', amountUsd: '', durationMonths: 24, equitySharePct: 55, expectedReturnPct: 8, note: '' } }),
  headerTags(ctx, st) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return '';
    const ov = getInvestmentOverview(ctx.world, cid);
    return ov ? `<span class="tag gold">Attractiveness ${esc(fmtScore(ov.attractiveness?.score ?? 0, 0))}/100</span><span class="tag">${ov.incomingProposals?.length || 0} proposals</span>` : '';
  },
  render(ctx, st, params, tab) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return emptyBox('markets', 'No country selected', 'Start or load a campaign to view investment.');
    const ov = getInvestmentOverview(ctx.world, cid);
    if (!ov) return emptyBox('markets', 'No investment data', 'No investment profile is available.');
    if (tab === 'incoming') {
      const list = ov.incomingProposals || [];
      return `<div class="stack-md">${list.length ? list.map((p) => {
        let evalHtml = '';
        try {
          const ev = evaluateInvestmentProposal(ctx.world, p);
          evalHtml = `<div class="row wrap" style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px"><span class="tag ${ev.recommendation === 'accept' ? 'ok' : ev.recommendation === 'reject' ? 'danger' : 'warn'}">Advisory: ${esc(ev.recommendation)} (score ${esc(fmtScore(ev.score ?? 0, 0))})</span>${(ev.reasons || []).slice(0, 3).map((r) => `<span class="muted">${esc(r)}</span>`).join('')}</div>`;
        } catch { /* advisory only */ }
        return investmentCard(ctx, p, cid, 'incoming', st) + evalHtml;
      }).join('') : emptyBox('inbox', 'No incoming proposals', 'Foreign investors may approach your government as months advance.')}</div>`;
    }
    if (tab === 'outward') {
      const outgoing = ov.outgoingProposals || [];
      const f = st.form || {};
      const typeOptions = (ov.types || []).map((t) => [t.id, `${t.label}`]);
      const targetOptions = listCountries(ctx).map((c) => [c.id, `${c.name}${String(c.id) === String(cid) ? ' (domestic public)' : ''}`]);
      return `<div class="stack-md">
        ${sectionBlock('Propose an outward investment', `<div class="stack-sm">
          <div class="grid-2">
            <label class="menu-field"><span>Target country</span>
              <select class="gs-input" data-change="formField" data-field="targetId"><option value="">Select a host country…</option>${targetOptions.map(([v, l]) => `<option value="${esc(v)}" ${String(f.targetId) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
            </label>
            <label class="menu-field"><span>Investment type</span>
              <select class="gs-input" data-change="formField" data-field="type">${typeOptions.map(([v, l]) => `<option value="${esc(v)}" ${f.type === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
            </label>
          </div>
          <div class="grid-4">
            <label class="menu-field"><span>Amount USD (optional)</span><input class="gs-input" type="number" step="1000000" min="0" data-change="formField" data-field="amountUsd" value="${esc(String(f.amountUsd ?? ''))}" placeholder="default"></label>
            <label class="menu-field"><span>Duration (months)</span><input class="gs-input" type="number" step="1" min="4" max="120" data-change="formField" data-field="durationMonths" value="${esc(String(f.durationMonths ?? 24))}"></label>
            <label class="menu-field"><span>Host equity share %</span><input class="gs-input" type="number" step="1" min="5" max="100" data-change="formField" data-field="equitySharePct" value="${esc(String(f.equitySharePct ?? 55))}"></label>
            <label class="menu-field"><span>Expected return cap %</span><input class="gs-input" type="number" step="0.5" min="1" max="25" data-change="formField" data-field="expectedReturnPct" value="${esc(String(f.expectedReturnPct ?? 8))}"></label>
          </div>
          <label class="menu-field"><span>Note to host government</span><input class="gs-input" type="text" data-change="formField" data-field="note" value="${esc(f.note || '')}" placeholder="Optional"></label>
          <div><button class="btn btn-sm btn-primary" data-action="create-investment">Submit proposal</button></div>
          ${noteLine('Outward proposals are sent to the host government, which evaluates them on attractiveness and national need and may accept, counter or reject. Domestic public investment is disbursed from your own treasury.')}
        </div>`)}
        ${sectionBlock(`Outgoing proposals (${outgoing.length})`, outgoing.length ? outgoing.map((p) => investmentCard(ctx, p, cid, 'outward', st)).join('') : '<p class="muted">No outward proposals yet.</p>')}
      </div>`;
    }
    if (tab === 'projects') {
      const hosted = ov.hostedProjects || [];
      const sponsored = ov.sponsoredProjects || [];
      const projTable = (list, label) => list.length ? dataTable(['Project', 'Type', 'Counterparty', 'Amount', 'Progress', 'Status', 'Returns paid'], list.map((p) => `<tr>
        <td>${esc(p.id)}</td><td>${esc(p.type || '—')}</td>
        <td>${esc(label === 'hosted' ? (p.sponsorName || countryName(ctx, p.sponsorCountryId)) : countryName(ctx, p.targetCountryId))}</td>
        <td class="right mono">${esc(formatUsd(p.amountUsd || 0))}</td>
        <td class="right mono">${esc(String(p.monthsElapsed ?? 0))}/${esc(String(p.durationMonths ?? '—'))} mo</td>
        <td>${statusTag(p.status || 'active')}</td>
        <td class="right mono">${esc(formatUsd(p.returnsPaidUsd || 0))}</td>
      </tr>`)) : '<p class="muted">None yet.</p>';
      return `<div class="stack-md">
        ${statGrid([
          { label: 'Committed inflow', value: formatUsd(ov.committedInflowUsd || 0), sub: `${ov.activeHostedCount || 0} active hosted projects` },
          { label: 'Returns received', value: formatUsd(ov.returnsReceivedUsd || 0), sub: 'from outward projects' },
          { label: 'FDI stock', value: formatUsdBn(ov.fdiStockUsdBn || 0), sub: 'modelled estimate' },
          { label: 'Investment rate', value: fmtPct(ov.investmentRatePct ?? 0, 1), sub: '% of GDP' }
        ], 4)}
        ${sectionBlock('Hosted projects (in your country)', projTable(hosted, 'hosted'))}
        ${sectionBlock('Sponsored projects (abroad)', projTable(sponsored, 'sponsored'))}
      </div>`;
    }
    const a = ov.attractiveness || {};
    const f = ov.finance || {};
    return `<div class="stack-md">
      ${statGrid([
        { label: 'Investment attractiveness', value: `${fmtScore(a.score ?? 0, 1)}/100`, sub: 'composite index', accent: 'gold' },
        { label: 'FDI stock', value: formatUsdBn(ov.fdiStockUsdBn || 0), sub: 'modelled estimate' },
        { label: 'Investment rate', value: fmtPct(ov.investmentRatePct ?? 0, 1), sub: '% of GDP' },
        { label: 'Committed inflow', value: formatUsd(ov.committedInflowUsd || 0), sub: `${ov.activeHostedCount || 0} active projects` }
      ], 4)}
      ${sectionBlock('Attractiveness drivers', `<div class="stack-sm">${(a.factors || []).map((factor) => `<div class="ledger-row" style="display:flex;justify-content:space-between;gap:8px;padding:4px 0">
        <div><strong>${esc(factor.label)}</strong> <span class="muted">· ${esc(factor.detail || '')}</span></div>
        <span class="tag ${factor.impact >= 0 ? 'ok' : 'danger'}">${esc(signed(factor.impact, 1))}</span>
      </div>`).join('') || '<p class="muted">No drivers available.</p>'}${a.note ? noteLine(a.note) : ''}</div>`)}
      ${sectionBlock('Investment types', `<div class="option-card-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px">${(ov.types || []).map((t) => `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px"><strong>${esc(t.label)}</strong><div class="muted">${esc(t.outcome || '')}</div></div>`).join('')}</div>`)}
      ${note(ov.outgoingPolicy?.note)}
      <div class="row" style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm btn-primary" data-action="goto-tab" data-tab="incoming">Incoming proposals (${(ov.incomingProposals || []).length})</button>
        <button class="btn btn-sm btn-secondary" data-action="goto-tab" data-tab="outward">Outward investment</button>
        <button class="btn btn-sm btn-secondary" data-action="goto-tab" data-tab="projects">Projects</button>
      </div>
    </div>`;
  },
  actions: {
    'goto-tab': (ctx, st, ds) => { st.tab = ds.tab; return null; },
    'inv-response': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      const pid = ds.proposal;
      const decision = ds.decision;
      const terms = {};
      if (decision === 'counter') {
        const cur = st.invCounters?.[pid] || {};
        for (const key of ['amountUsd', 'durationMonths', 'equitySharePct', 'expectedReturnPct']) {
          if (cur[key] !== '' && cur[key] != null && Number.isFinite(Number(cur[key]))) terms[key] = Number(cur[key]);
        }
      }
      return resultFeedback(respondInvestmentProposal(ctx.world, pid, cid, decision, terms, ctx.month), 'Investment proposal updated.');
    },
    'create-investment': (ctx, st) => {
      const cid = activeCountryId(ctx, st);
      const f = st.form || {};
      if (!f.targetId) return { message: 'Select a target country.', kind: 'err', toast: true };
      const input = {
        type: f.type || 'infrastructure',
        sponsorCountryId: cid,
        durationMonths: Number(f.durationMonths) || 24,
        equitySharePct: Number(f.equitySharePct) || 55,
        expectedReturnPct: Number(f.expectedReturnPct) || 8,
        note: f.note || ''
      };
      if (Number(f.amountUsd) > 0) input.amountUsd = Number(f.amountUsd);
      if (String(f.targetId) === String(cid)) {
        input.sponsorKind = 'domestic-public';
        const res = createInvestmentProposal(ctx.world, cid, input, ctx.month, { playerCountryId: cid });
        if (res?.ok) return { message: 'Domestic investment proposal created; review it under Incoming proposals to approve.', kind: 'ok', toast: true };
        return resultFeedback(res, 'Could not create proposal.');
      }
      const res = createInvestmentProposal(ctx.world, f.targetId, input, ctx.month, { playerCountryId: cid, autoDecide: true });
      return resultFeedback(res, 'Proposal sent to host government.');
    }
  },
  changes: {
    invCounter(ctx, st, value, el) {
      st.invCounters ||= {};
      st.invCounters[el.dataset.proposal] ||= {};
      st.invCounters[el.dataset.proposal][el.dataset.field] = value;
      return null;
    },
    formField(ctx, st, value, el) {
      st.form ||= {};
      st.form[el.dataset.field] = value;
      return null;
    }
  }
};
