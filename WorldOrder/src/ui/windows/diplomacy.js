/**
 * Diplomacy window — bilateral relations, diplomatic actions, organized
 * inbox, international organizations and sanctions.
 */

import { icon } from '../icons.js?v=35';
import {
  esc, countryFlag, fmtCompactUsd, fmtPct, fmtScore, relationTier
} from '../format.js?v=35';
import {
  dataTable, emptyBox, ledgerRow, meterBlock, noteLine, optionCards,
  sectionBlock, statTile, tag
} from '../components.js?v=35';
import {
  AGREEMENT_TYPES, AGREEMENT_CATALOG, agreementDefinition, establishEmbassy, holdInternationalSummit, proposeDiplomaticAgreement,
  proposeAgreementNegotiation, respondAgreementNegotiation, resolveAIAgreementResponse, evaluateAgreementProposal,
  imposeSanctions, liftSanctions, sendForeignAid, createInternationalOrganization,
  inviteOrganizationMember, getDiplomaticStatus, getSphereOfInfluence
} from '../../diplomacy.js?v=14';
import {
  agreementLabel, agreementThreshold, formatDate, formatMonth, nameOf
} from './helpers.js?v=38';

const PAIR_SEP = ':';
function pairKey(a, b) {
  return [String(a), String(b)].sort().join(PAIR_SEP);
}

function ensureCounterpart(ctx, st) {
  const activeId = String(ctx.activeId ?? '');
  const current = st.counterpartId != null ? String(st.counterpartId) : null;
  if (current && current !== activeId && ctx.models.has(current)) return current;
  const others = [...ctx.models.values()]
    .filter((country) => String(country.id) !== activeId)
    .sort((a, b) => (b.economy?.gdp || 0) - (a.economy?.gdp || 0));
  st.counterpartId = others[0] ? String(others[0].id) : null;
  return st.counterpartId;
}

function relationScore(ctx, otherId) {
  const active = ctx.country;
  const score = active?.diplomacy?.relations?.[String(otherId)];
  return Number.isFinite(score) ? score : 0;
}

function activeConflictBetween(world, a, b) {
  const key = pairKey(a, b);
  return (world.conflicts || []).find((conflict) => conflict.status === 'active' && conflict.countryIds && conflict.countryIds.map(String).sort().join(PAIR_SEP) === key) || null;
}

function relationGaugeHtml(score) {
  const tier = relationTier(score);
  const marker = Math.max(0, Math.min(100, ((Number.isFinite(score) ? score : 0) + 100) / 2));
  return `<div class="slider-control">
    <div class="slider-head"><span>Bilateral relation score</span><b class="mono ${tier.cls}">${esc(`${score > 0 ? '+' : ''}${fmtScore(score, 0)} · ${tier.label}`)}</b></div>
    <div class="relation-gauge"><div class="relation-marker" style="left:${marker.toFixed(1)}%"></div></div>
  </div>`;
}

function historyDetails(ctx, entry) {
  const from = nameOf(ctx, entry.fromId);
  const to = entry.toId ? nameOf(ctx, entry.toId) : '';
  const org = entry.organizationName || 'an organization';
  const agreement = entry.agreementType ? agreementLabel(entry.agreementType) : 'Agreement';
  switch (entry.type) {
    case 'embassy-opened':
      return { title: 'Embassy established', body: `${from} and ${to} opened resident diplomatic missions.` };
    case 'agreement-signed':
      return { title: `${agreement} concluded`, body: `${from} and ${to} signed a ${agreement.toLowerCase()}.` };
    case 'agreement-proposed':
      return { title: `${agreement} proposed`, body: `${from} proposed a ${agreement} to ${to} and opened formal negotiations.` };
    case 'agreement-countered':
      return { title: `${agreement} counter-proposal`, body: `${from} sent revised terms to ${to} (round ${entry.round ?? 1}).` };
    case 'agreement-rejected':
      return { title: `${agreement} declined`, body: `${to} declined the proposal from ${from} (support score ${Number.isFinite(entry.score) ? fmtScore(entry.score, 1) : '—'}).` };
    case 'agreement-withdrawn':
      return { title: `${agreement} proposal withdrawn`, body: `${from} withdrew its ${agreement} proposal to ${to}.` };
    case 'agreement-expired':
      return { title: `${agreement} expired`, body: `The ${agreement} between ${from} and ${to} reached the end of its agreed term.` };
    case 'summit-held':
      return { title: 'Bilateral summit', body: `${from} hosted ${to} for diplomatic talks; relations warmed.` };
    case 'aid-received':
      return { title: 'Foreign aid transferred', body: `${from} delivered ${fmtCompactUsd(entry.amountUsd)} in aid to ${to}.` };
    case 'sanctions-imposed':
      return { title: 'Sanctions imposed', body: `${from} imposed trade sanctions on ${to}.` };
    case 'sanctions-lifted':
      return { title: 'Sanctions lifted', body: `${from} lifted trade sanctions on ${to}.` };
    case 'organization-founded':
      return { title: 'Organization founded', body: `${from} founded ${org}.` };
    case 'organization-joined':
      return { title: 'Organization accession', body: `${to} joined ${org}.` };
    case 'organization-invitation-declined':
      return { title: 'Invitation declined', body: `${to} declined membership in ${org}.` };
    default:
      return { title: entry.type || 'Diplomatic record', body: `${from}${to ? ` → ${to}` : ''}` };
  }
}

function relationsTab(ctx, st, params) {
  const world = ctx.world;
  const active = ctx.country;
  const activeId = active.id;
  if (params.counterpartId && ctx.models.has(String(params.counterpartId)) && String(params.counterpartId) !== String(activeId)) {
    st.counterpartId = String(params.counterpartId);
    params.counterpartId = null;
  }
  const otherId = ensureCounterpart(ctx, st);
  const others = [...ctx.models.values()]
    .filter((country) => String(country.id) !== String(activeId))
    .sort((a, b) => {
      const diff = relationScore(ctx, b.id) - relationScore(ctx, a.id);
      return diff !== 0 ? diff : a.identity.name.localeCompare(b.identity.name);
    });

  const listRows = others.map((country) => {
    const score = relationScore(ctx, country.id);
    const tier = relationTier(score);
    return `<button type="button" class="dip-country-row ${String(country.id) === String(otherId) ? 'active' : ''}" data-action="select-counterpart" data-id="${esc(String(country.id))}">
      <span class="dip-country-left">${countryFlag(country)}<span class="dip-country-name">${esc(country.identity.name)}</span></span>
      <span class="dip-country-score mono ${tier.cls}">${esc(`${score > 0 ? '+' : ''}${fmtScore(score, 0)}`)}</span>
    </button>`;
  }).join('');

  const other = otherId ? ctx.models.get(otherId) : null;
  if (!other) {
    return `${sectionBlock('Nations', emptyBox('diplomacy', 'No counterpart available', 'No other nations are available in this scenario.'), { iconName: 'flag' })}`;
  }
  const status = getDiplomaticStatus(world, activeId, other.id);
  const score = Number.isFinite(status.relation) ? status.relation : relationScore(ctx, other.id);
  const tier = relationTier(score);
  const conflict = activeConflictBetween(world, activeId, other.id);
  const activeAgreementTypes = new Set((status.agreements || []).map((agreement) => agreement.type));
  const selectedType = AGREEMENT_CATALOG.some((item) => item.id === st.agreementType) ? st.agreementType : 'trade';
  if (st.agreementType !== selectedType) st.agreementType = selectedType;
  const maxAid = Number.isFinite(active.economy?.fiscal?.monthlyRevenue) ? active.economy.fiscal.monthlyRevenue * 12 : null;

  const agreementCards = AGREEMENT_CATALOG.map((def) => ({
    value: def.id,
    title: def.label,
    subtitle: def.id === 'peace'
      ? 'Available during active conflict or hostile relations'
      : `Support threshold ${def.threshold} · ${def.category} · ${Math.round((def.durationMonths || 48) / 12)} yr default`,
    disabled: activeAgreementTypes.has(def.id)
  }));

  const agreementSummary = (status.agreements || []).length
    ? (status.agreements || []).map((agreement) => tag(agreementLabel(agreement.type), 'blue')).join(' ')
    : '<span class="muted">None</span>';

  return `<div class="split-side-main">
    <section class="section-block" style="min-height:0">
      <div class="section-head"><h3>${icon('flag', 13)}Nations</h3><span class="section-head-meta">${others.length} · sorted by relation</span></div>
      <div class="section-body" style="padding:10px">
        <div class="dip-country-list">${listRows}</div>
      </div>
    </section>
    <div class="stack-md">
      <section class="section-block">
        <div class="section-head">
          <h3>${icon('diplomacy', 13)}${esc(other.identity.name)}</h3>
          <span class="section-head-meta">${esc(other.identity.region || '')}</span>
        </div>
        <div class="section-body stack-sm">
          <div style="display:flex;align-items:center;gap:12px">
            <span style="font-size:30px;line-height:1">${countryFlag(other)}</span>
            <div style="min-width:0">
              <div class="nation-hero-title" style="font-size:18px">${esc(other.identity.name)}</div>
              <div class="nation-hero-sub">${esc(other.government?.leader || 'No leader data')} · ${esc(other.identity.capital || '—')} · ${esc(other.government?.formOfGovernment || other.government?.regimeClassification || other.government?.type || '—')}</div>
            </div>
          </div>
          ${relationGaugeHtml(score)}
          ${otherConflictTags(conflict, status, tier)}
          <div class="grid-2">
            ${statTile({ label: 'GDP', value: fmtCompactUsd(other.economy?.gdp), sub: `GDP per capita ${fmtCompactUsd(other.economy?.gdpPerCapita)}`, accent: 'gold' })}
            ${statTile({ label: 'Stability', value: Number.isFinite(other.government?.stability) ? fmtScore(other.government.stability, 0) : '—', sub: `Approval ${Number.isFinite(other.government?.approval) ? fmtScore(other.government.approval, 0) : '—'}`, accent: 'blue' })}
          </div>
          <div>
            ${ledgerRow('Embassy', esc(status.embassy ? `Open${status.embassy.establishedMonth ? ` · since ${formatMonth(status.embassy.establishedMonth)}` : ''}` : 'Not established'))}
            ${ledgerRow('Active agreements', agreementSummary)}
            ${ledgerRow('Sanctions', esc(status.sanctions ? `Active · ${fmtScore(status.sanctions.tradeRestrictionPct, 0)}% trade restriction` : 'None'))}
            ${ledgerRow('Armed conflict', esc(conflict ? `Active · since ${formatMonth(conflict.startedMonth)}` : 'None'))}
            ${ledgerRow('Military readiness', esc(Number.isFinite(other.security?.readiness) ? `${fmtScore(other.security.readiness, 0)} / 100` : '—'))}
          </div>
        </div>
      </section>
      <section class="section-block">
        <div class="section-head"><h3>${icon('handshake', 13)}Diplomatic actions</h3><span class="section-head-meta">${esc(other.identity.name)}</span></div>
        <div class="section-body stack-sm">
          <div class="dip-action-grid">
            <button type="button" class="btn btn-blue btn-sm" data-action="embassy" ${status.embassy ? 'disabled' : ''}>${icon('flag', 13)} Open embassy</button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="summit" ${score < -55 ? 'disabled' : ''}>${icon('crown', 13)} Hold summit</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="sanctions" ${status.sanctions ? 'disabled' : ''}>${icon('warning', 13)} Impose sanctions</button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="lift-sanctions" ${!status.sanctions ? 'disabled' : ''}>${icon('handshake', 13)} Lift sanctions</button>
          </div>
          ${conflict ? `<div><button type="button" class="btn btn-danger btn-sm" data-action="goto-military">${icon('military', 13)} Open conflict operations</button></div>` : ''}
          <div class="section-head" style="border:0;padding:6px 0 0"><h3>Diplomatic agreements</h3><span class="section-head-meta">Choose an instrument, then configure terms</span></div>
          ${optionCards(agreementCards, selectedType, { action: 'pick-agreement' })}
          <div>
            <button type="button" class="btn btn-primary btn-sm" data-action="open-agreements" data-value="${esc(selectedType)}">${icon('handshake', 13)} Configure ${esc(agreementLabel(selectedType))}</button>
          </div>
          ${noteLine('Each proposal specifies participants, objectives, duration, obligations, conditions, financial commitments and approval or ratification requirements. The counterparty evaluates it and may accept, reject or send a counter-proposal.')}
          <div class="stack-sm" style="margin-top:4px">
            <div class="slider-head"><span>Foreign aid package (USD)</span><b class="mono muted">${esc(maxAid != null ? `Max ${fmtCompactUsd(maxAid)}` : 'Funding cap unavailable')}</b></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <input class="gs-input" type="number" id="aid-amount" data-change="aidAmount" min="1000000" step="1000000" value="${esc(String(Math.max(0, Math.round(Number(st.aidAmount) || 0))))}" style="flex:1;min-width:140px" aria-label="Aid amount in US dollars">
              <button type="button" class="btn btn-secondary btn-sm" data-action="aid">${icon('treasury', 13)} Send aid</button>
            </div>
            ${noteLine('Aid is limited to one year of observed government revenue and raises relations and reputation.')}
          </div>
          <p class="note-line">For detailed agreements use Configure above. AI governments also propose and counter agreements independently; pending negotiations appear in the Agreements tab and can be accepted, revised or rejected there.</p>
        </div>
      </section>
    </div>
  </div>`;
}

function otherConflictTags(conflict, status, tier) {
  const parts = [tag(tier.label, tier.cls)];
  if (status.embassy) parts.push(tag('Embassy', 'pos'));
  if (status.agreements?.some((agreement) => agreement.type === 'alliance')) parts.push(tag('Alliance', 'pos'));
  if (status.agreements?.length) parts.push(tag(`${status.agreements.length} agreement${status.agreements.length > 1 ? 's' : ''}`, 'blue'));
  if (status.sanctions) parts.push(tag('Sanctions', 'danger'));
  if (conflict) parts.push(tag('Armed conflict', 'danger'));
  return `<div class="nation-hero-tags">${parts.join('')}</div>`;
}

function inboxTab(ctx) {
  const world = ctx.world;
  const activeId = String(ctx.activeId);
  const seen = new Set();
  const entries = [];
  for (const entry of world.diplomacy?.history || []) {
    const fromId = entry.fromId != null ? String(entry.fromId) : null;
    const toId = entry.toId != null ? String(entry.toId) : null;
    if (fromId !== activeId && toId !== activeId) continue;
    const dedupeKey = `${entry.type}|${entry.month}|${[fromId, toId].sort().join(PAIR_SEP)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    entries.push(entry);
  }
  entries.sort((a, b) => String(b.month || '').localeCompare(String(a.month || '')));

  const incoming = [];
  const outgoing = [];
  for (const entry of entries) {
    const fromId = entry.fromId != null ? String(entry.fromId) : null;
    const toId = entry.toId != null ? String(entry.toId) : null;
    const isResponseToUs = entry.type === 'agreement-rejected' && fromId === activeId;
    if ((toId === activeId && fromId !== activeId) || isResponseToUs) incoming.push(entry);
    else outgoing.push(entry);
  }

  const renderEntry = (entry) => {
    const details = historyDetails(ctx, entry);
    const isUrgent = ['sanctions-imposed', 'agreement-rejected'].includes(entry.type);
    return `<div class="dispatch-card ${isUrgent ? 'urgent' : 'diplomacy'}">
      <div class="dispatch-date">${esc(formatDate(entry.month || ''))}<br>${entry.toId == null ? tag('Multilateral', 'blue') : entry.type === 'agreement-rejected' || (toIdIsUs(ctx, entry)) ? tag('Incoming', 'gold') : tag('Outgoing', '')}</div>
      <div>
        <div class="dispatch-headline">${esc(details.title)}</div>
        <div class="dispatch-body">${esc(details.body)}</div>
      </div>
    </div>`;
  };

  const activeAgreements = (world.diplomacy?.agreements || []).filter((agreement) => agreement.status === 'active' && agreement.countryIds?.some((id) => String(id) === activeId));
  const agreementRows = activeAgreements.map((agreement) => {
    const partners = agreement.countryIds.filter((id) => String(id) !== activeId).map((id) => nameOf(ctx, id)).join(', ');
    return `<tr><td>${esc(partnerName(ctx, agreement, activeId))}</td><td>${esc(agreementLabel(agreement.type))}</td><td class="right mono muted">${esc(formatDate(agreement.signedMonth))}</td></tr>`;
  });

  return `<div class="stack-md">
    ${sectionBlock('Active negotiations & treaties', agreementRows.length
      ? dataTable(['Partner', 'Instrument', { label: 'Signed', right: true }], agreementRows)
      : emptyBox('handshake', 'No active agreements', 'Propose a trade agreement, non-aggression pact or alliance from the Relations tab.'), { iconName: 'handshake', meta: `${activeAgreements.length} active` })}
    <div class="split-main-side">
      ${sectionBlock('Incoming correspondence', incoming.length ? incoming.slice(0, 20).map(renderEntry).join('') : emptyBox('inbox', 'No incoming dispatches', 'Replies to your proposals, summit records and foreign actions will appear here.'), { iconName: 'inbox', meta: `${incoming.length} item${incoming.length === 1 ? '' : 's'}` })}
      ${sectionBlock('Outgoing traffic', outgoing.length ? outgoing.slice(0, 20).map(renderEntry).join('') : emptyBox('inbox', 'No outgoing traffic yet', 'Open an embassy, hold a summit or send aid to begin a diplomatic record.'), { iconName: 'inbox', meta: `${outgoing.length} item${outgoing.length === 1 ? '' : 's'}` })}
    </div>
    <p class="note-line">Foreign governments respond to your proposals and independently propose agreements and counters. The inbox is built from the real diplomatic record of your campaign.</p>
  </div>`;
}

function toIdIsUs(ctx, entry) {
  return entry.toId != null && String(entry.toId) === String(ctx.activeId);
}

function partnerName(ctx, agreement, activeId) {
  const partners = agreement.countryIds.filter((id) => String(id) !== String(activeId)).map((id) => nameOf(ctx, id)).join(', ');
  return partners || '—';
}


function agreementsCounterpart(ctx, st, params) {
  const activeId = String(ctx.activeId);
  const fromParams = params?.counterpartId || params?.partnerId;
  if (fromParams && String(fromParams) !== activeId && ctx.models.has(String(fromParams))) st.counterpartId = String(fromParams);
  return ensureCounterpart(ctx, st);
}

function splitListText(value, fallback = []) {
  const items = String(value || '').split(/[;\n]+/).map((item) => item.trim()).filter(Boolean).slice(0, 8);
  return items.length ? items : [...fallback];
}

function ensureAgreementDraft(st, def, otherId) {
  const base = st.agreementDraft;
  if (base && base.counterpartId === String(otherId) && base.type === def.id) return base;
  st.agreementDraft = {
    counterpartId: String(otherId), type: def.id,
    durationYears: Math.max(0.5, Math.round(((def.durationMonths || 48) / 12) * 2) / 2),
    objectives: (def.objectives || []).join('; '),
    obligations: (def.obligations || []).join('; '),
    conditions: (def.conditions || []).join('; '),
    financialCommitmentUsd: '',
    funder: (def.financialPct || 0) > 0 ? 'shared' : 'none',
    note: ''
  };
  return st.agreementDraft;
}

function agreementTermsHtml(agreement) {
  const fc = agreement.financialCommitments || {};
  const items = [];
  if (agreement.objectives?.length) items.push(`<div><strong>Objectives:</strong> ${esc(agreement.objectives.join('; '))}</div>`);
  if (agreement.obligations?.length) items.push(`<div><strong>Obligations:</strong> ${esc(agreement.obligations.join('; '))}</div>`);
  if (agreement.conditions?.length) items.push(`<div><strong>Conditions:</strong> ${esc(agreement.conditions.join('; '))}</div>`);
  if ((fc.totalUsd || 0) > 0) items.push(`<div><strong>Financial commitments:</strong> ${esc(fmtCompactUsd(fc.totalUsd))} (${esc(fc.funder || 'shared')})</div>`);
  if (agreement.approvalRequirements) items.push(`<div><strong>Approval:</strong> ${esc(agreement.approvalRequirements)}</div>`);
  if (agreement.ratificationRequirements) items.push(`<div><strong>Ratification:</strong> ${esc(agreement.ratificationRequirements)}</div>`);
  if (agreement.note || agreement.terms) items.push(`<div><strong>Terms:</strong> ${esc(agreement.note || agreement.terms)}</div>`);
  return items.join('');
}

function agreementCard(ctx, activeId, agreement) {
  const partnerIds = (agreement.countryIds || []).filter((id) => String(id) !== String(activeId));
  const partners = partnerIds.map((id) => nameOf(ctx, id)).join(', ') || '—';
  const fc = agreement.financialCommitments || {};
  const statusCls = agreement.status === 'active' ? 'ok' : 'warn';
  return `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px">
    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <strong>${esc(agreementLabel(agreement.type))} · ${esc(partners)}</strong>
      <span class="tag ${statusCls}">${esc(agreement.status || 'active')}</span>
    </div>
    <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0">
      <span class="tag">${esc(agreement.id || '')}</span>
      <span class="tag">${esc(agreement.category || 'agreement')}</span>
      <span class="tag">Signed ${esc(formatMonth(agreement.signedMonth))}</span>
      <span class="tag">${esc(String(agreement.durationMonths || '—'))} months · ends ${esc(formatMonth(agreement.endMonth))}</span>
      ${(fc.totalUsd || 0) > 0 ? `<span class="tag">Commitment ${esc(fmtCompactUsd(fc.totalUsd))} · ${esc(fc.funder || 'shared')}</span>` : ''}
      <span class="tag ${agreement.ratification?.status === 'ratified' ? 'ok' : 'warn'}">Ratification: ${esc(agreement.ratification?.status || 'recorded')}</span>
    </div>
    <div class="stack-sm muted" style="font-size:12px">${agreementTermsHtml(agreement)}</div>
  </div>`;
}

function agreementNegotiationCard(ctx, st, activeId, negotiation) {
  const def = agreementDefinition(negotiation.type) || { label: negotiation.name || negotiation.type };
  const incoming = String(negotiation.proposerId) !== String(activeId);
  const otherId = incoming ? negotiation.proposerId : negotiation.targetId;
  const lastCounter = negotiation.lastCounterBy ? String(negotiation.lastCounterBy) : null;
  const canAccept = lastCounter ? lastCounter !== String(activeId) : String(activeId) === String(negotiation.targetId);
  const canCounter = (!lastCounter || lastCounter !== String(activeId)) && (negotiation.negotiationRound || 0) < 4;
  const canWithdraw = !incoming && !lastCounter;
  const cur = st.agreementCounters?.[negotiation.id] || {};
  const fc = negotiation.financialCommitments || {};
  const years = Math.max(0.5, Math.round(((negotiation.durationMonths || 48) / 12) * 2) / 2);
  const counterYears = cur.durationYears ?? String(years);
  const counterCommit = cur.financialCommitmentUsd ?? String(fc.totalUsd || '');
  const counterFunder = cur.funder ?? (fc.funder || 'none');
  const counterNote = cur.note ?? '';
  const ev = negotiation.lastEvaluation;
  return `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px">
    <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <strong>${esc(def.label)} · ${incoming ? `proposed by ${esc(nameOf(ctx, otherId))}` : `proposed to ${esc(nameOf(ctx, otherId))}`}</strong>
      <span class="tag warn">${esc(negotiation.id)} · round ${esc(String(negotiation.negotiationRound || 0))} · ${esc(negotiation.status)}</span>
    </div>
    <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0">
      <span class="tag">${esc(years)} years (${esc(String(negotiation.durationMonths || '—'))} months)</span>
      ${(fc.totalUsd || 0) > 0 ? `<span class="tag">Finance ${esc(fmtCompactUsd(fc.totalUsd))} · ${esc(fc.funder || 'shared')} (you ${esc(fmtCompactUsd(incoming ? fc.proposerUsd : fc.targetUsd))})</span>` : ''}
      <span class="tag">Created ${esc(formatMonth(negotiation.createdAtMonth))} · expires ${esc(formatMonth(negotiation.expiresMonth))}</span>
      ${lastCounter ? `<span class="tag">Last counter by ${esc(nameOf(ctx, lastCounter))}</span>` : ''}
      ${ev ? `<span class="tag ${ev.recommendation === 'accept' ? 'ok' : ev.recommendation === 'reject' ? 'danger' : 'warn'}">Assessment ${esc(fmtScore(ev.score, 0))} / ${esc(fmtScore(ev.threshold, 0))} → ${esc(ev.recommendation)}</span>` : ''}
    </div>
    <div class="stack-sm muted" style="font-size:12px">${agreementTermsHtml(negotiation)}</div>
    ${ev?.reasons?.length ? `<div class="row wrap" style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px">${ev.reasons.slice(0, 3).map((reason) => `<span class="tag">${esc(reason)}</span>`).join('')}</div>` : ''}
    ${(negotiation.history || []).length ? `<details style="margin-top:6px"><summary class="muted">Negotiation history (${negotiation.history.length})</summary>${negotiation.history.slice(-6).map((h) => `<div class="ledger-row" style="padding:2px 0"><span>${esc(formatMonth(h.month))} · ${esc(nameOf(ctx, h.actorId))} · ${esc(h.action)}</span><span class="muted">${esc(h.detail || '')}</span></div>`).join('')}</details>` : ''}
    ${canCounter || canAccept || canWithdraw ? `<div class="stack-sm" style="border-top:1px dashed var(--border);padding-top:6px;margin-top:6px">
      ${canCounter ? `<div class="row wrap" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
        <label class="menu-field" style="max-width:110px"><span>Counter years</span><input class="gs-input" type="number" step="0.5" min="0.5" max="10" data-change="agreementCounterField" data-negotiation="${esc(negotiation.id)}" data-field="durationYears" value="${esc(String(counterYears))}"></label>
        <label class="menu-field" style="max-width:150px"><span>Finance USD</span><input class="gs-input" type="number" step="1000000" min="0" data-change="agreementCounterField" data-negotiation="${esc(negotiation.id)}" data-field="financialCommitmentUsd" value="${esc(String(counterCommit))}"></label>
        <label class="menu-field" style="max-width:130px"><span>Funder</span><select class="gs-input" data-change="agreementCounterField" data-negotiation="${esc(negotiation.id)}" data-field="funder">${['none', 'shared', 'proposer', 'target'].map((f) => `<option value="${f}" ${counterFunder === f ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
        <label class="menu-field" style="min-width:200px;flex:1"><span>Counter note</span><input class="gs-input" type="text" maxlength="240" data-change="agreementCounterField" data-negotiation="${esc(negotiation.id)}" data-field="note" value="${esc(counterNote)}" placeholder="Reasons or conditions"></label>
      </div>` : ''}
      <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
        ${canAccept ? `<button class="btn btn-sm btn-primary" data-action="agreement-response" data-negotiation="${esc(negotiation.id)}" data-decision="accept">Accept & sign</button>` : ''}
        ${canCounter ? `<button class="btn btn-sm btn-secondary" data-action="agreement-response" data-negotiation="${esc(negotiation.id)}" data-decision="counter">${lastCounter ? 'Send revised counter' : 'Send counter-proposal'}</button>` : ''}
        ${canAccept ? `<button class="btn btn-sm btn-danger" data-action="agreement-response" data-negotiation="${esc(negotiation.id)}" data-decision="reject">Reject</button>` : ''}
        ${canWithdraw ? `<button class="btn btn-sm btn-danger" data-action="agreement-response" data-negotiation="${esc(negotiation.id)}" data-decision="withdraw">Withdraw</button>` : ''}
      </div>
      ${lastCounter === String(activeId) ? '<span class="tag warn">Awaiting counterparty response to your counter-proposal</span>' : ''}
    </div>` : ''}
  </div>`;
}

function agreementsTab(ctx, st, params) {
  const world = ctx.world;
  const activeId = String(ctx.activeId);
  const otherId = agreementsCounterpart(ctx, st, params);
  if (!otherId) return emptyBox('handshake', 'No counterpart available', 'No other nations are available in this scenario.');
  const other = ctx.models.get(otherId);
  if (!other) return emptyBox('handshake', 'No counterpart available', 'Choose a counterparty in the Relations tab.');
  const def = agreementDefinition(st.agreementType || 'trade') || AGREEMENT_CATALOG[0];
  st.agreementType = def.id;
  const draft = ensureAgreementDraft(st, def, otherId);
  const status = getDiplomaticStatus(world, activeId, otherId);
  const activeTypes = new Set((status.agreements || []).map((a) => a.type));
  const durationMonths = Math.max(6, Math.min(120, Math.round((Math.max(0.5, Number(draft.durationYears) || 1)) * 12)));
  const total = Math.max(0, Number(draft.financialCommitmentUsd) || 0);
  const funder = total > 0 ? (draft.funder || 'shared') : 'none';
  const proposerUsd = total <= 0 ? 0 : funder === 'target' ? 0 : funder === 'proposer' ? total : Math.round(total / 2);
  const targetUsd = total <= 0 ? 0 : funder === 'proposer' ? 0 : funder === 'target' ? total : total - proposerUsd;
  const objectives = splitListText(draft.objectives, def.objectives);
  const obligations = splitListText(draft.obligations, def.obligations);
  const conditions = splitListText(draft.conditions, def.conditions);
  const previewNegotiation = {
    type: def.id, name: def.label, proposerId: activeId, targetId: otherId,
    participants: [activeId, otherId], durationMonths, objectives, obligations, conditions,
    financialCommitments: { totalUsd: total, funder, proposerUsd, targetUsd },
    approvalRequirements: def.approval, ratificationRequirements: def.ratification,
    negotiationRound: 0, lastCounterBy: null, createdAtMonth: ctx.month
  };
  const preview = evaluateAgreementProposal(world, previewNegotiation, otherId);
  const dims = status.dimensions || {};
  const allNegotiations = world.diplomacy?.agreementNegotiations || [];
  const pending = allNegotiations.filter((n) => n.status === 'pending' && (n.participants || []).map(String).includes(activeId));
  const concluded = allNegotiations.filter((n) => n.status !== 'pending' && (n.participants || []).map(String).includes(activeId)).slice(-4).reverse();
  const activeAgreements = (world.diplomacy?.agreements || []).filter((a) => a.status === 'active' && (a.countryIds || []).map(String).includes(activeId));
  const endedAgreements = (world.diplomacy?.agreements || []).filter((a) => a.status !== 'active' && (a.countryIds || []).map(String).includes(activeId)).slice(-4).reverse();
  const typeOptions = AGREEMENT_CATALOG.map((item) => `<option value="${esc(item.id)}" ${item.id === def.id ? 'selected' : ''}>${esc(item.label)} — ${esc(item.category)} · threshold ${esc(String(item.threshold))}</option>`).join('');
  const factorTags = (preview.factors || []).slice(0, 5).map((f) => `<span class="tag">${esc(f.label)} ${f.impact > 0 ? '+' : ''}${esc(String(f.impact))}</span>`).join('');
  return `<div class="stack-md">
    ${sectionBlock(`Agreement negotiations with ${other.identity.name}`, `<div class="stack-sm">
      <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
        <span class="tag">Overall relation ${esc(fmtScore(status.relation ?? 0, 0))}</span>
        ${['political', 'economic', 'security', 'publicPosition', 'treatyCommitments'].filter((k) => Number.isFinite(Number(dims[k]))).map((k) => `<span class="tag">${esc(k)} ${esc(fmtScore(dims[k], 0))}</span>`).join('')}
        ${status.sanctions ? '<span class="tag danger">Sanctions active — most agreements blocked</span>' : ''}
        <span class="tag">Pending ${esc(String(pending.length))}</span>
      </div>
      <div class="row wrap" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
        <label class="menu-field" style="min-width:250px;flex:1"><span>Agreement type</span><select class="gs-input" data-change="agreementDraft" data-field="type">${typeOptions}</select></label>
        <label class="menu-field" style="max-width:130px"><span>Duration (years)</span><input class="gs-input" type="number" step="0.5" min="0.5" max="10" data-change="agreementDraft" data-field="durationYears" value="${esc(String(draft.durationYears ?? 4))}"></label>
        <label class="menu-field" style="max-width:160px"><span>Financial commitment (USD)</span><input class="gs-input" type="number" step="1000000" min="0" data-change="agreementDraft" data-field="financialCommitmentUsd" value="${esc(String(draft.financialCommitmentUsd ?? ''))}" placeholder="0"></label>
        <label class="menu-field" style="max-width:140px"><span>Funder</span><select class="gs-input" data-change="agreementDraft" data-field="funder">${['none', 'shared', 'proposer', 'target'].map((f) => `<option value="${f}" ${draft.funder === f ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
      </div>
      <div class="muted">${esc(def.description)}</div>
      <div class="grid-3">
        <label class="menu-field"><span>Objectives (semicolon separated)</span><textarea class="gs-input" rows="2" data-change="agreementDraft" data-field="objectives">${esc(draft.objectives || '')}</textarea></label>
        <label class="menu-field"><span>Obligations</span><textarea class="gs-input" rows="2" data-change="agreementDraft" data-field="obligations">${esc(draft.obligations || '')}</textarea></label>
        <label class="menu-field"><span>Conditions</span><textarea class="gs-input" rows="2" data-change="agreementDraft" data-field="conditions">${esc(draft.conditions || '')}</textarea></label>
      </div>
      <div class="row wrap" style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
        <label class="menu-field" style="min-width:240px;flex:1"><span>Additional terms / note</span><input class="gs-input" type="text" maxlength="240" data-change="agreementDraft" data-field="note" value="${esc(draft.note || '')}" placeholder="Review clauses, dispute settlement, guarantees…"></label>
        <button class="btn btn-primary btn-sm" data-action="agreement-submit">Submit ${esc(def.label)} proposal</button>
      </div>
      <div class="reform-card" style="padding:8px;border:1px solid var(--border);border-radius:8px">
        <strong>Modelled counterparty assessment</strong>
        <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">
          <span class="tag ${preview.recommendation === 'accept' ? 'ok' : preview.recommendation === 'reject' ? 'danger' : 'warn'}">Score ${esc(fmtScore(preview.score, 0))} / threshold ${esc(fmtScore(preview.threshold, 0))} → ${esc(preview.recommendation)}</span>
          <span class="tag">${esc(String(durationMonths))} months · ${esc(String(objectives.length))} objectives · ${esc(String(obligations.length))} obligations</span>
          ${total > 0 ? `<span class="tag">You commit ${esc(fmtCompactUsd(proposerUsd))} · partner ${esc(fmtCompactUsd(targetUsd))}</span>` : ''}
          <span class="tag">Approval: ${esc(def.approval)}</span>
          <span class="tag">Ratification: ${esc(def.ratification)}</span>
        </div>
        <div class="row wrap" style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px">${factorTags}</div>
        <div class="muted" style="margin-top:4px;font-size:11.5px">${esc(preview.reasons.slice(0, 2).join(' '))}</div>
        ${noteLine('Preview uses the same evaluation criteria as AI governments: relationship dimensions, shared organizations, treaty compatibility, financial exposure and existing obligations. The counterparty responds after submission and may accept, reject or counter. AI governments also send their own proposals; nothing is signed without both sides accepting.')}
      </div>
    </div>`)}
    ${pending.length ? sectionBlock(`Pending negotiations (${pending.length})`, pending.map((n) => agreementNegotiationCard(ctx, st, activeId, n)).join('')) : ''}
    ${sectionBlock(`Active agreements (${activeAgreements.length})`, activeAgreements.length ? activeAgreements.slice().reverse().map((a) => agreementCard(ctx, activeId, a)).join('') : emptyBox('handshake', 'No active agreements', 'Configure a proposal above or wait for an AI government to open negotiations.'))}
    ${endedAgreements.length ? sectionBlock('Recently concluded agreements', endedAgreements.map((a) => agreementCard(ctx, activeId, a)).join('')) : ''}
    ${concluded.length ? sectionBlock('Recent negotiation outcomes', dataTable(['Negotiation', 'Parties', 'Instrument', 'Outcome', 'Rounds'], concluded.map((n) => {
      const partner = (n.participants || []).filter((id) => String(id) !== activeId).map((id) => nameOf(ctx, id)).join(', ');
      return `<tr><td>${esc(n.id)}</td><td>${esc(partner || '—')}</td><td>${esc(agreementLabel(n.type))}</td><td>${tag(n.status, n.status === 'accepted' ? 'ok' : n.status === 'pending' ? 'warn' : 'danger')}</td><td class="right mono">${esc(String(n.negotiationRound || 0))}</td></tr>`;
    }))) : ''}
  </div>`;
}

function sanctionsTab(ctx, st) {
  const world = ctx.world;
  const active = ctx.country;
  const activeId = String(active.id);
  const otherId = ensureCounterpart(ctx, st);
  const other = otherId ? ctx.models.get(otherId) : null;
  const allSanctions = world.diplomacy?.sanctions || [];
  const records = allSanctions.filter((item) => item.countryIds?.includes(activeId) && item.status === 'active');
  const imposed = records.filter((item) => String(item.countryIds[0]) === activeId);
  const against = records.filter((item) => String(item.countryIds[0]) !== activeId);
  const status = other ? getDiplomaticStatus(world, activeId, other.id) : null;

  const rows = records.map((item) => {
    const targetId = String(item.countryIds[0]) === activeId ? item.countryIds[1] : item.countryIds[0];
    const direction = String(item.countryIds[0]) === activeId ? tag('Imposed by you', 'danger') : tag('Against you', 'warn');
    return `<tr>
      <td>${esc(nameOf(ctx, targetId))}</td>
      <td>${direction}</td>
      <td class="right mono">${esc(fmtPct(item.tradeRestrictionPct, 0))}</td>
      <td class="right mono muted">${esc(formatMonth(item.imposedMonth))}</td>
    </tr>`;
  });

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Active sanctions', value: String(records.length), sub: `${imposed.length} imposed · ${against.length} against you`, accent: records.length ? 'warn' : '' })}
      ${statTile({ label: 'Reputation', value: Number.isFinite(active.diplomacy?.reputation) ? `${fmtScore(active.diplomacy.reputation, 0)} / 100` : '—', sub: 'Diplomatic standing', accent: 'gold' })}
      ${statTile({ label: 'Aid given', value: fmtCompactUsd(active.diplomacy?.aidGivenUsd), sub: 'Cumulative' })}
      ${statTile({ label: 'Aid received', value: fmtCompactUsd(active.diplomacy?.aidReceivedUsd), sub: 'Cumulative' })}
    </div>
    <div class="split-main-side">
      ${sectionBlock('Sanctions in force', rows.length
        ? dataTable(['Counterpart', 'Direction', { label: 'Trade restriction', right: true }, { label: 'Imposed', right: true }], rows)
        : emptyBox('warning', 'No active sanctions', 'Neither you nor any counterpart face active trade sanctions in this campaign.'), { iconName: 'warning', meta: 'Sanctions restrict bilateral trade and cool relations' })}
      <div class="stack-md">
        ${sectionBlock('Sanctions policy', other ? `
          ${ledgerRow('Counterpart', esc(`${countryFlag(other)} ${other.identity.name}`))}
          ${ledgerRow('Relation', esc(`${fmtScore(relationScore(ctx, other.id), 0)} · ${relationTier(relationScore(ctx, other.id)).label}`))}
          ${ledgerRow('Status', status?.sanctions ? tag('Sanctions active', 'danger') : tag('No sanctions', 'pos'))}
          <div class="dip-action-grid" style="margin-top:10px">
            <button type="button" class="btn btn-danger btn-sm" data-action="sanctions" ${status?.sanctions ? 'disabled' : ''}>${icon('warning', 13)} Impose sanctions</button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="lift-sanctions" ${!status?.sanctions ? 'disabled' : ''}>${icon('handshake', 13)} Lift sanctions</button>
          </div>
          ${noteLine('Imposing sanctions cuts bilateral trade by 20%, shifts relations by −18 and costs 2 reputation. Lifting them restores 1 reputation.')}
        ` : emptyBox('warning', 'No counterpart', 'Select a nation in the Relations tab first.'), { iconName: 'handshake' })}
        ${sectionBlock('Reputation', meterBlock({ label: 'Diplomatic reputation', value: active.diplomacy?.reputation, cls: Number.isFinite(active.diplomacy?.reputation) ? (active.diplomacy.reputation >= 65 ? 'pos' : active.diplomacy.reputation <= 35 ? 'danger' : 'warn') : '', valueText: Number.isFinite(active.diplomacy?.reputation) ? `${fmtScore(active.diplomacy.reputation, 0)} / 100` : '—' }), { iconName: 'crown' })}
      </div>
    </div>
    ${noteLine('Trade sanctions are enforced in the weekly trade model: the sanctioned pair’s import flows are restricted and relations drift downward while sanctions remain in force.')}
  </div>`;
}

export const diplomacyWindow = {
  id: 'diplomacy',
  title: 'Diplomacy',
  subtitle: 'Relations, agreements, inbox and international organizations',
  icon: 'diplomacy',
  size: 'wide',
  tabs: [
    { id: 'relations', label: 'Relations', icon: 'flag' },
    { id: 'agreements', label: 'Agreements', icon: 'handshake' },
    { id: 'inbox', label: 'Inbox', icon: 'inbox' },
    { id: 'sanctions', label: 'Sanctions', icon: 'warning' }
  ],
  defaultTab: 'relations',
  defaultState: () => ({ counterpartId: null, agreementType: 'trade', agreementDraft: null, agreementCounters: {}, aidAmount: 1000000, orgName: '' }),
  title(ctx) {
    return ctx.country ? `${ctx.country.identity.name} · Diplomacy` : 'Diplomacy';
  },
  subtitle(ctx, st, params, tab) {
    const labels = {
      relations: 'Bilateral relations, dimensions, treaties and diplomatic actions',
      agreements: 'Negotiate alliances, security, economic, research and regional agreements',
      inbox: 'Correspondence, active negotiations and treaties',
      organizations: 'International organizations and sphere of influence',
      sanctions: 'Coercive diplomacy and reputation'
    };
    return labels[tab || 'relations'] || 'Diplomacy';
  },
  render(ctx, st, params, tab) {
    if (!ctx.country || !ctx.world) return emptyBox('diplomacy', 'No diplomacy loaded', 'Start a campaign to conduct diplomacy.');
    if (tab === 'agreements') return agreementsTab(ctx, st, params);
    if (tab === 'inbox') return inboxTab(ctx);
    if (tab === 'sanctions') return sanctionsTab(ctx, st);
    return relationsTab(ctx, st, params);
  },
  actions: {
    'select-counterpart'(ctx, st, dataset) {
      st.counterpartId = dataset.id;
      return null;
    },
    'pick-agreement'(ctx, st, dataset) {
      st.agreementType = dataset.value;
      st.agreementDraft = null;
      return null;
    },
    'open-agreements'(ctx, st, dataset) {
      st.agreementType = dataset.value || st.agreementType || 'trade';
      st.agreementDraft = null;
      st.tab = 'agreements';
      return null;
    },
    'agreement-submit'(ctx, st, dataset, el, params) {
      const otherId = agreementsCounterpart(ctx, st, params);
      if (!otherId) return { message: 'Choose a counterparty first.', kind: 'err', toast: true };
      const def = agreementDefinition(st.agreementType || 'trade');
      if (!def) return { message: 'Choose an agreement type.', kind: 'err', toast: true };
      const d = ensureAgreementDraft(st, def, otherId);
      const total = Math.max(0, Number(d.financialCommitmentUsd) || 0);
      const result = proposeAgreementNegotiation(ctx.world, ctx.activeId, otherId, def.id, {
        durationYears: Math.max(0.5, Number(d.durationYears) || 1),
        objectives: d.objectives, obligations: d.obligations, conditions: d.conditions,
        financialCommitmentUsd: total, funder: total > 0 ? (d.funder || 'shared') : 'none',
        note: d.note || '', origin: 'player'
      }, ctx.month);
      if (!result.ok) return { message: result.reason || 'Proposal could not be sent.', kind: 'err', toast: true };
      const negotiation = result.negotiation;
      resolveAIAgreementResponse(ctx.world, negotiation, ctx.month);
      st.agreementDraft = null;
      if (negotiation.status === 'accepted') {
        const agreement = ctx.world.diplomacy.agreements.find((a) => a.id === negotiation.agreementId);
        return { message: `${agreement?.name || def.label} signed with ${nameOf(ctx, otherId)}.`, kind: 'ok', toast: true };
      }
      if (negotiation.status === 'rejected') {
        const reason = negotiation.lastEvaluation?.reasons?.[0] || 'the counterparty declined.';
        return { message: `${nameOf(ctx, otherId)} rejected the ${def.label}: ${reason}`, kind: 'err', toast: true };
      }
      if (negotiation.status === 'pending' && negotiation.lastCounterBy) {
        return { message: `${nameOf(ctx, otherId)} sent a counter-proposal. Review it below and accept, revise or reject it.`, kind: 'ok', toast: true };
      }
      return { message: `${def.label} proposal sent to ${nameOf(ctx, otherId)}; awaiting response.`, kind: 'ok', toast: true };
    },
    'agreement-response'(ctx, st, dataset, el, params) {
      const negotiationId = dataset.negotiation;
      const decision = dataset.decision;
      const negotiation = (ctx.world.diplomacy?.agreementNegotiations || []).find((n) => n.id === negotiationId);
      if (!negotiation) return { message: 'Negotiation not found.', kind: 'err', toast: true };
      const payload = {};
      if (decision === 'counter') {
        const cur = st.agreementCounters?.[negotiationId] || {};
        const years = Number(cur.durationYears);
        if (years > 0) payload.durationMonths = Math.round(years * 12);
        if (cur.financialCommitmentUsd !== undefined && cur.financialCommitmentUsd !== '') payload.financialCommitmentUsd = Math.max(0, Number(cur.financialCommitmentUsd) || 0);
        if (cur.funder) payload.funder = cur.funder;
        if (cur.note) payload.note = cur.note;
      }
      const result = respondAgreementNegotiation(ctx.world, negotiationId, ctx.activeId, decision, payload, ctx.month);
      if (!result.ok) return { message: result.reason || 'Unable to update negotiation.', kind: 'err', toast: true };
      if (decision === 'counter' && negotiation.status === 'pending') {
        resolveAIAgreementResponse(ctx.world, negotiation, ctx.month);
      }
      if (negotiation.status === 'accepted') {
        const agreement = ctx.world.diplomacy.agreements.find((a) => a.id === negotiation.agreementId);
        return { message: `${agreement?.name || negotiation.name || 'Agreement'} signed.`, kind: 'ok', toast: true };
      }
      if (negotiation.status === 'rejected') return { message: `${negotiation.name || 'Agreement'} proposal rejected.`, kind: 'ok', toast: true };
      if (negotiation.status === 'withdrawn') return { message: 'Proposal withdrawn.', kind: 'ok', toast: true };
      if (decision === 'counter') return { message: `Counter-proposal sent. ${negotiation.lastCounterBy && String(negotiation.lastCounterBy) !== String(ctx.activeId) ? 'The counterparty responded.' : 'Awaiting counterparty response.'}`, kind: 'ok', toast: true };
      return { message: 'Negotiation updated.', kind: 'ok', toast: true };
    },
    embassy(ctx, st) {
      const otherId = ensureCounterpart(ctx, st);
      const result = establishEmbassy(ctx.world, ctx.activeId, otherId, ctx.month);
      return result.accepted
        ? { message: `Embassy opened with ${nameOf(ctx, otherId)}. Relations improved.`, kind: 'ok' }
        : { message: result.reason || 'Unable to open embassy.', kind: 'err' };
    },
    summit(ctx, st) {
      const otherId = ensureCounterpart(ctx, st);
      const result = holdInternationalSummit(ctx.world, ctx.activeId, otherId, ctx.month);
      return result.accepted
        ? { message: `Summit held with ${nameOf(ctx, otherId)}. Relations improved by +3.`, kind: 'ok' }
        : { message: result.reason || 'Summit declined.', kind: 'err' };
    },
    'propose-agreement'(ctx, st) {
      const otherId = ensureCounterpart(ctx, st);
      const type = st.agreementType || 'trade';
      const result = proposeDiplomaticAgreement(ctx.world, ctx.activeId, otherId, type, ctx.month);
      return result.accepted
        ? { message: `${result.agreement?.name || agreementLabel(type)} signed with ${nameOf(ctx, otherId)}.`, kind: 'ok' }
        : { message: result.reason || 'Proposal declined.', kind: 'err' };
    },
    sanctions(ctx, st) {
      const otherId = ensureCounterpart(ctx, st);
      const result = imposeSanctions(ctx.world, ctx.activeId, otherId, ctx.month);
      return result.accepted
        ? { message: `Sanctions imposed on ${nameOf(ctx, otherId)}.`, kind: 'ok' }
        : { message: result.reason || 'Unable to impose sanctions.', kind: 'err' };
    },
    'lift-sanctions'(ctx, st) {
      const otherId = ensureCounterpart(ctx, st);
      const result = liftSanctions(ctx.world, ctx.activeId, otherId, ctx.month);
      return result.accepted
        ? { message: `Sanctions lifted on ${nameOf(ctx, otherId)}.`, kind: 'ok' }
        : { message: result.reason || 'No active sanctions to lift.', kind: 'err' };
    },
    aid(ctx, st) {
      const otherId = ensureCounterpart(ctx, st);
      const amount = Number(st.aidAmount);
      const result = sendForeignAid(ctx.world, ctx.activeId, otherId, amount, ctx.month);
      return result.accepted
        ? { message: `Sent ${fmtCompactUsd(amount)} in aid to ${nameOf(ctx, otherId)}.`, kind: 'ok' }
        : { message: result.reason || 'Aid transfer rejected.', kind: 'err' };
    },
    'goto-military'(ctx, st) {
      const otherId = ensureCounterpart(ctx, st);
      return { open: 'military', openOptions: { tab: 'operations', state: { counterpartId: otherId } } };
    },
    'create-org'(ctx, st) {
      const result = createInternationalOrganization(ctx.world, ctx.activeId, st.orgName || '', ctx.month);
      if (!result.accepted) return { message: result.reason || 'Unable to found organization.', kind: 'err' };
      st.orgName = '';
      return { message: `Organization founded: ${result.organization.name}.`, kind: 'ok' };
    },
    'org-invite'(ctx, st, dataset) {
      const otherId = ensureCounterpart(ctx, st);
      const result = inviteOrganizationMember(ctx.world, dataset.orgId, ctx.activeId, otherId, ctx.month);
      return result.accepted
        ? { message: `${nameOf(ctx, otherId)} accepted and joined ${result.organization?.name || 'the organization'}.`, kind: 'ok' }
        : { message: result.reason || 'Invitation declined.', kind: 'err' };
    }
  },
  changes: {
    aidAmount(ctx, st, value) {
      const parsed = Number(value);
      st.aidAmount = Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
      return null;
    },
    orgName(ctx, st, value) {
      st.orgName = value;
      return null;
    },
    agreementDraft(ctx, st, value, el) {
      if (el.dataset.field === 'type') {
        st.agreementType = value;
        st.agreementDraft = null;
        return null;
      }
      const draft = st.agreementDraft;
      if (!draft) return null;
      draft[el.dataset.field] = value;
      return null;
    },
    agreementCounterField(ctx, st, value, el) {
      st.agreementCounters ||= {};
      const id = el.dataset.negotiation;
      st.agreementCounters[id] ||= {};
      st.agreementCounters[id][el.dataset.field] = value;
      return null;
    }
  }
};
