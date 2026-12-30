/**
 * Military window — defense posture, budget, capability domains, conflict
 * operations and international security agreements.
 */

import { icon } from '../icons.js?v=35';
import {
  esc, countryFlag, fmtCompactUsd, fmtCompactNum, fmtPct, fmtScore
} from '../format.js?v=35';
import { renderGaugeSvg } from '../charts.js?v=35';
import {
  dataTable, emptyBox, ledgerRow, meterBlock, noteLine, sectionBlock,
  segGroup, statTile, tag
} from '../components.js?v=35';
import {
  SECURITY_POLICIES, setSecurityPolicy, openConflict, deescalateConflict,
  launchMilitaryOperation, resolveConflict
} from '../../security.js?v=15';
import { calculateMonthlyBudget } from '../../economy.js?v=15';
import {
  agreementLabel, formatDate, formatMonth, nameOf
} from './helpers.js?v=38';

const PAIR_SEP = ':';
function pairKey(a, b) {
  return [String(a), String(b)].sort().join(PAIR_SEP);
}

const POSTURE_NOTES = {
  balanced: 'Maintains current readiness with no automatic drift. A neutral, sustainable baseline posture.',
  deterrence: 'Signals resolve: readiness grows +0.12 per month while relations with rivals cool more easily.',
  defensive: 'Focuses on homeland security: readiness grows +0.08 per month with limited power projection.',
  cooperative: 'Pursues dialogue: readiness drifts −0.02 per month, but conflicts escalate far more slowly.'
};

function ensureCounterpart(ctx, st) {
  const activeId = String(ctx.activeId ?? '');
  const current = st.counterpartId != null ? String(st.counterpartId) : null;
  if (current && current !== activeId && ctx.models.has(current)) return current;
  const others = [...ctx.models.values()]
    .filter((country) => String(country.id) !== activeId)
    .sort((a, b) => {
      const ra = ctx.country?.diplomacy?.relations?.[String(a.id)] ?? 0;
      const rb = ctx.country?.diplomacy?.relations?.[String(b.id)] ?? 0;
      if (ra !== rb) return ra - rb;
      return (b.economy?.gdp || 0) - (a.economy?.gdp || 0);
    });
  st.counterpartId = others[0] ? String(others[0].id) : null;
  return st.counterpartId;
}

function activeConflictBetween(world, a, b) {
  const key = pairKey(a, b);
  return (world.conflicts || []).find((conflict) => conflict.status === 'active' && conflict.countryIds && conflict.countryIds.map(String).sort().join(PAIR_SEP) === key) || null;
}

function conflictLabel(type) {
  return type === 'alliance' ? 'Alliance' : type === 'non-aggression' ? 'Non-aggression pact' : agreementLabel(type);
}

function statNumber(value) {
  return Number.isFinite(value) ? value : 0;
}

function defenseTab(ctx, country) {
  const security = country.security || {};
  const budget = calculateMonthlyBudget(country);
  const monthlyDefense = budget?.ministries?.defense ?? security.securityBudgetMonthly;
  const annualDefense = Number.isFinite(monthlyDefense) ? monthlyDefense * 12 : null;
  const gdp = country.economy?.gdp;
  const gdpShare = annualDefense != null && Number.isFinite(gdp) && gdp > 0 ? (annualDefense / gdp) * 100 : null;
  const expenditureShare = monthlyDefense != null && budget?.monthlySpending > 0 ? (monthlyDefense / budget.monthlySpending) * 100 : null;
  const policy = security.policy || 'balanced';
  const activeConflicts = (ctx.world.conflicts || []).filter((conflict) => conflict.status === 'active' && conflict.countryIds?.some((id) => String(id) === String(country.id)));

  const gauges = [
    { label: 'Readiness', value: security.readiness, color: '#6C9BC8' },
    { label: 'Defense infra.', value: security.defenseInfrastructure, color: '#D5AC68' },
    { label: 'Territorial control', value: security.territorialControlPct, color: '#63AE83' },
    { label: 'Threat level', value: security.threatLevel, color: '#C96B68' }
  ].map((gauge) => renderGaugeSvg(gauge.value, { label: gauge.label, color: gauge.color })).join('');

  return `<div class="stack-md">
    <div class="grid-4" style="align-items:center">
      ${gauges}
    </div>
    <div class="grid-4">
      ${statTile({ label: 'Defense budget', value: fmtCompactUsd(monthlyDefense), sub: 'Per month', accent: 'blue' })}
      ${statTile({ label: 'Annual defense spending', value: fmtCompactUsd(annualDefense), sub: gdpShare != null ? `${fmtPct(gdpShare, 2)} of GDP` : 'GDP baseline unavailable' })}
      ${statTile({ label: 'Share of expenditure', value: expenditureShare != null ? fmtPct(expenditureShare, 1) : '—', sub: 'Of monthly government spending' })}
      ${statTile({ label: 'Active conflicts', value: String(activeConflicts.length), sub: security.conflictStatus || 'peace', accent: activeConflicts.length ? 'danger' : 'pos', valueClass: activeConflicts.length ? 'neg' : 'pos' })}
    </div>
    <div class="split-main-side">
      ${sectionBlock('National security posture', `
        ${segGroup(SECURITY_POLICIES.map(([id, label]) => ({ value: id, label })), policy, { action: 'set-policy' })}
        <p class="note-line">${esc(POSTURE_NOTES[policy] || POSTURE_NOTES.balanced)}</p>
        ${ledgerRow('Current posture', esc(SECURITY_POLICIES.find(([id]) => id === policy)?.[1] || 'Balanced posture'))}
        ${ledgerRow('Readiness drift', esc(policy === 'deterrence' ? '+0.12 / month' : policy === 'defensive' ? '+0.08 / month' : policy === 'cooperative' ? '−0.02 / month' : 'No automatic drift'))}
        ${noteLine('Readiness also responds to defense spending above 2% of GDP (+ up to 0.2/month) and to active threats. Cooperative security halves conflict escalation.')}
      `, { iconName: 'military' })}
      <div class="stack-md">
        ${sectionBlock('Security status', `
          ${ledgerRow('Conflict status', esc(security.conflictStatus || 'peace'))}
          ${ledgerRow('Threat level', esc(Number.isFinite(security.threatLevel) ? `${fmtScore(security.threatLevel, 1)} / 100` : '—'))}
          ${ledgerRow('Territorial control', esc(Number.isFinite(security.territorialControlPct) ? `${fmtScore(security.territorialControlPct, 1)}%` : '—'))}
          ${ledgerRow('Recovery progress', esc(Number.isFinite(security.recoveryProgress) ? `${fmtScore(security.recoveryProgress, 0)}%` : '—'))}
          ${ledgerRow('Security budget (recorded)', esc(fmtCompactUsd(security.securityBudgetMonthly)))}
          ${ledgerRow('Last updated', esc(formatMonth(security.lastUpdatedMonth)))}
        `, { iconName: 'stability' })}
        ${sectionBlock('Doctrine summary', `
          ${meterBlock({ label: 'Readiness', value: security.readiness, cls: security.readiness >= 65 ? 'pos' : security.readiness <= 35 ? 'danger' : 'warn', valueText: `${fmtScore(statNumber(security.readiness), 0)} / 100` })}
          ${meterBlock({ label: 'Defense infrastructure', value: security.defenseInfrastructure, cls: security.defenseInfrastructure >= 60 ? 'pos' : security.defenseInfrastructure <= 30 ? 'danger' : 'warn', valueText: `${fmtScore(statNumber(security.defenseInfrastructure), 0)} / 100` })}
        `, { iconName: 'industry' })}
      </div>
    </div>
    ${noteLine('The security model is strategic and abstract. Defense spending is the Defense ministry allocation from Economy → Budget; readiness, infrastructure and territorial control summarize capability.')}
  </div>`;
}

function forcesTab(ctx, country) {
  const security = country.security || {};
  const pop = country.population || {};
  const budget = calculateMonthlyBudget(country);
  const monthlyDefense = budget?.ministries?.defense ?? security.securityBudgetMonthly;
  const operationCost = budget ? Math.max(0, budget.ministries.defense * 3) : null;
  const gdp = country.economy?.gdp;
  const gdpShare = Number.isFinite(monthlyDefense) && Number.isFinite(gdp) && gdp > 0 ? (monthlyDefense * 12 / gdp) * 100 : null;
  const age = pop.ageDistribution || pop.baselineAgeDistribution;

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Labor force', value: fmtCompactNum(pop.workforce), sub: pop.workforceYear ? `Observed ${pop.workforceYear} · manpower base` : 'Manpower base' })}
      ${statTile({ label: 'Working-age population', value: Number.isFinite(Number(age?.workingAgeCount)) ? fmtCompactNum(Number(age.workingAgeCount)) : (Number.isFinite(pop.ageDistribution?.workingAgePct) ? fmtPct(pop.ageDistribution.workingAgePct * (pop.ageDistribution.workingAgePct <= 1.2 ? 100 : 1), 1) : '—'), sub: 'Demographic recruitment pool' })}
      ${statTile({ label: 'Total population', value: fmtCompactNum(pop.total), sub: pop.year ? `Baseline ${pop.year}` : '' })}
      ${statTile({ label: 'Readiness', value: Number.isFinite(security.readiness) ? `${fmtScore(security.readiness, 1)} / 100` : '—', sub: 'Force readiness index', accent: 'blue' })}
    </div>
    <div class="split-main-side">
      ${sectionBlock('Capability domains', `
        <div class="stack-sm">
          ${meterBlock({ label: 'Land forces · readiness', value: security.readiness, cls: security.readiness >= 65 ? 'pos' : security.readiness <= 35 ? 'danger' : 'warn', valueText: `${fmtScore(statNumber(security.readiness), 0)} / 100` })}
          ${meterBlock({ label: 'Air & naval projection · defense infrastructure', value: security.defenseInfrastructure, cls: security.defenseInfrastructure >= 60 ? 'pos' : security.defenseInfrastructure <= 30 ? 'danger' : 'warn', valueText: `${fmtScore(statNumber(security.defenseInfrastructure), 0)} / 100` })}
          ${meterBlock({ label: 'Border & homeland control · territorial control', value: security.territorialControlPct, cls: security.territorialControlPct >= 90 ? 'pos' : security.territorialControlPct <= 60 ? 'danger' : 'warn', valueText: `${fmtScore(statNumber(security.territorialControlPct), 1)}%` })}
          ${meterBlock({ label: 'Threat exposure · threat level', value: security.threatLevel, cls: security.threatLevel >= 60 ? 'danger' : security.threatLevel >= 30 ? 'warn' : 'pos', valueText: `${fmtScore(statNumber(security.threatLevel), 0)} / 100` })}
        </div>
      `, { iconName: 'military', meta: 'Abstracted capability domains' })}
      <div class="stack-md">
        ${sectionBlock('Maintenance & funding', `
          ${ledgerRow('Monthly defense allocation', esc(fmtCompactUsd(monthlyDefense)))}
          ${ledgerRow('Annual defense spending', esc(fmtCompactUsd(Number.isFinite(monthlyDefense) ? monthlyDefense * 12 : null)))}
          ${ledgerRow('Defense share of GDP', esc(gdpShare != null ? fmtPct(gdpShare, 2) : '—'))}
          ${ledgerRow('Operation cost (3× monthly)', esc(fmtCompactUsd(operationCost)))}
          ${ledgerRow('Security budget recorded', esc(fmtCompactUsd(security.securityBudgetMonthly)))}
          ${noteLine('Defense infrastructure grows each month by 0.025 × annual defense spending as a share of GDP. Allocations above 2% of GDP also lift readiness.')}
        `, { iconName: 'treasury' })}
      </div>
    </div>
    ${noteLine('The scenario model does not maintain separate counts of military personnel, divisions, ships or aircraft. Labor force and working-age population are shown as the demographic manpower base; capability is represented through the readiness, infrastructure and territorial-control domains above. No synthetic equipment inventories are displayed.')}
  </div>`;
}

function operationsTab(ctx, st, params) {
  const world = ctx.world;
  const active = ctx.country;
  const activeId = String(active.id);
  if (params.counterpartId && ctx.models.has(String(params.counterpartId)) && String(params.counterpartId) !== activeId) {
    st.counterpartId = String(params.counterpartId);
    params.counterpartId = null;
  }
  const otherId = ensureCounterpart(ctx, st);
  const others = [...ctx.models.values()]
    .filter((country) => String(country.id) !== activeId)
    .sort((a, b) => {
      const ra = active.diplomacy?.relations?.[String(a.id)] ?? 0;
      const rb = active.diplomacy?.relations?.[String(b.id)] ?? 0;
      return ra - rb;
    });
  const other = otherId ? ctx.models.get(otherId) : null;
  if (!other) {
    return sectionBlock('Nations', emptyBox('military', 'No counterpart available', 'No other nations are available in this scenario.'), { iconName: 'flag' });
  }
  const relation = active.diplomacy?.relations?.[String(other.id)] ?? 0;
  const conflict = activeConflictBetween(world, activeId, other.id);
  const pact = (world.diplomacy?.agreements || []).find((agreement) => agreement.key === pairKey(activeId, other.id) && agreement.status === 'active' && ['alliance', 'non-aggression'].includes(agreement.type));
  const budget = calculateMonthlyBudget(active);
  const cost = budget ? Math.max(0, budget.ministries.defense * 3) : null;
  const actorSecurity = active.security || {};
  const targetSecurity = other.security || {};
  const chance = Math.max(10, Math.min(90, 50 + (statNumber(actorSecurity.readiness) - statNumber(targetSecurity.readiness)) * 0.35 + (statNumber(actorSecurity.defenseInfrastructure) - statNumber(targetSecurity.defenseInfrastructure)) * 0.15));
  const canDeclare = relation <= -40 && !conflict && !pact;
  const canCeasefire = conflict && (conflict.resolutionProgress >= 50 || conflict.escalationPct <= 10);
  const readout = conflict ? (conflict.resolutionProgress >= 50 || conflict.escalationPct <= 10 ? 'Ceasefire conditions met.' : 'Continue de-escalation to at least 50% progress or escalation ≤ 10.') : '';

  const listRows = others.map((country) => {
    const score = active.diplomacy?.relations?.[String(country.id)] ?? 0;
    const isConflict = Boolean(activeConflictBetween(world, activeId, country.id));
    return `<button type="button" class="dip-country-row ${String(country.id) === String(other.id) ? 'active' : ''}" data-action="select-counterpart" data-id="${esc(String(country.id))}">
      <span class="dip-country-left">${countryFlag(country)}<span class="dip-country-name">${esc(country.identity.name)}${isConflict ? ` <span class="tag danger">Conflict</span>` : ''}</span></span>
      <span class="dip-country-score mono ${score <= -40 ? 'neg' : score < 0 ? 'warn' : 'pos'}">${esc(`${score > 0 ? '+' : ''}${fmtScore(score, 0)}`)}</span>
    </button>`;
  }).join('');

  const conflicts = (world.conflicts || []).filter((item) => item.status === 'active');
  const conflictCards = conflicts.map((item) => {
    const [aId, bId] = item.countryIds.map(String);
    const a = ctx.models.get(aId);
    const b = ctx.models.get(bId);
    const isOurs = aId === activeId || bId === activeId;
    return `<div class="reform-card">
      <div class="reform-card-head">
        <div>
          <h4>${esc(a?.identity?.name || 'Unknown')} vs ${esc(b?.identity?.name || 'Unknown')}</h4>
          <p>Active since ${esc(formatMonth(item.startedMonth))}${isOurs ? ' · involves your nation' : ''}</p>
        </div>
        ${tag(isOurs ? 'Your conflict' : 'Foreign conflict', isOurs ? 'danger' : '')}
      </div>
      ${meterBlock({ label: 'Escalation', value: item.escalationPct, cls: item.escalationPct >= 60 ? 'danger' : item.escalationPct >= 30 ? 'warn' : 'gold', valueText: `${fmtScore(statNumber(item.escalationPct), 0)} / 100` })}
      ${meterBlock({ label: 'Resolution progress', value: item.resolutionProgress, cls: item.resolutionProgress >= 50 ? 'pos' : 'warn', valueText: `${fmtScore(statNumber(item.resolutionProgress), 0)} / 100` })}
      ${ledgerRow('Operations launched', esc(String(item.operations || 0)))}
      ${item.lastOperationResult ? ledgerRow('Last operation', tag(item.lastOperationResult === 'success' ? 'Success' : 'Repelled', item.lastOperationResult === 'success' ? 'pos' : 'danger')) : ''}
    </div>`;
  }).join('');

  return `<div class="split-side-main">
    <section class="section-block">
      <div class="section-head"><h3>${icon('flag', 13)}Nations</h3><span class="section-head-meta">${others.length} · most hostile first</span></div>
      <div class="section-body" style="padding:10px"><div class="dip-country-list">${listRows}</div></div>
    </section>
    <div class="stack-md">
      <section class="section-block">
        <div class="section-head">
          <h3>${icon('target', 13)}Operations against ${esc(other.identity.name)}</h3>
          <span class="section-head-meta">${esc(`${relation > 0 ? '+' : ''}${fmtScore(relation, 0)} · ${countryFlag(other)} ${other.identity.name}`)}</span>
        </div>
        <div class="section-body stack-sm">
          <div class="grid-2">
            ${statTile({ label: 'Our readiness', value: Number.isFinite(actorSecurity.readiness) ? fmtScore(actorSecurity.readiness, 0) : '—', sub: `Infra ${fmtScore(statNumber(actorSecurity.defenseInfrastructure), 0)}`, accent: 'blue' })}
            ${statTile({ label: 'Their readiness', value: Number.isFinite(targetSecurity.readiness) ? fmtScore(targetSecurity.readiness, 0) : '—', sub: `Infra ${fmtScore(statNumber(targetSecurity.defenseInfrastructure), 0)}` })}
          </div>
          ${conflict ? `
            ${meterBlock({ label: 'Escalation', value: conflict.escalationPct, cls: conflict.escalationPct >= 60 ? 'danger' : conflict.escalationPct >= 30 ? 'warn' : 'gold', valueText: `${fmtScore(statNumber(conflict.escalationPct), 0)} / 100` })}
            ${meterBlock({ label: 'Resolution progress', value: conflict.resolutionProgress, cls: conflict.resolutionProgress >= 50 ? 'pos' : 'warn', valueText: `${fmtScore(statNumber(conflict.resolutionProgress), 0)} / 100` })}
            ${ledgerRow('Operations launched', esc(String(conflict.operations || 0)))}
            ${conflict.lastOperationResult ? ledgerRow('Last operation', tag(conflict.lastOperationResult === 'success' ? 'Success' : 'Repelled', conflict.lastOperationResult === 'success' ? 'pos' : 'danger')) : ''}
          ` : ''}
          <div class="grid-2">
            ${statTile({ label: 'Operation success chance', value: `${fmtScore(chance, 0)}%`, sub: 'Readiness 35% · infrastructure 15%', accent: chance >= 60 ? 'pos' : chance <= 35 ? 'danger' : 'warn' })}
            ${statTile({ label: 'Operation cost', value: fmtCompactUsd(cost), sub: '3× monthly defense budget' })}
          </div>
          ${!conflict ? `<p class="note-line">${pact ? `An active ${conflictLabel(pact.type).toLowerCase()} blocks conflict until it is withdrawn.` : relation > -40 ? 'Relations must be at or below −40 before a conflict can be declared. Use diplomacy, sanctions or time to shift them.' : 'No active conflict. You may declare one below.'}</p>` : `<p class="note-line">${esc(readout)}</p>`}
          <div class="dip-action-grid">
            <button type="button" class="btn btn-danger btn-sm" data-action="open-conflict" ${!canDeclare ? 'disabled' : ''}>${icon('warning', 13)} Declare conflict</button>
            <button type="button" class="btn btn-primary btn-sm" data-action="operation" ${!conflict ? 'disabled' : ''}>${icon('target', 13)} Launch operation</button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="deescalate" ${!conflict ? 'disabled' : ''}>${icon('handshake', 13)} De-escalate</button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="ceasefire" ${!canCeasefire ? 'disabled' : ''}>${icon('crown', 13)} Finalize ceasefire</button>
          </div>
          ${noteLine('Launches cost three months of the defense allocation. Success chance derives from the readiness and infrastructure gap. Victory forces capitulation and transfers ownership; defeat costs readiness, growth and stability.')}
        </div>
      </section>
      ${sectionBlock('Active conflicts worldwide', conflictCards || emptyBox('military', 'No active armed conflicts', 'The world is currently at peace between states. Conflicts appear here when relations break down.'), { iconName: 'crisis', meta: `${conflicts.length} active` })}
    </div>
  </div>`;
}

function agreementsTab(ctx) {
  const world = ctx.world;
  const active = ctx.country;
  const activeId = String(active.id);
  const securityDeals = (world.diplomacy?.agreements || []).filter((agreement) => agreement.status === 'active'
    && ['alliance', 'non-aggression', 'peace'].includes(agreement.type)
    && agreement.countryIds?.includes(activeId));
  const dealRows = securityDeals.map((agreement) => {
    const partners = agreement.countryIds.filter((id) => String(id) !== activeId).map((id) => nameOf(ctx, id)).join(', ');
    return `<tr><td>${esc(partners)}</td><td>${esc(conflictLabel(agreement.type))}</td><td class="right mono muted">${esc(formatDate(agreement.signedMonth))}</td></tr>`;
  });
  const embassies = (world.diplomacy?.embassies || []).filter((item) => item.countryIds?.includes(activeId));
  const summits = (world.diplomacy?.history || []).filter((entry) => entry.type === 'summit-held' && entry.fromId === activeId).sort((a, b) => String(b.month).localeCompare(String(a.month))).slice(0, 6);
  const eventList = (world.events || []).filter((event) => ['armed-conflict', 'military-capitulation', 'conflict-resolved'].includes(event.type)
    && (event.countryIds?.some((id) => String(id) === activeId) || (world.conflicts || []).some((conflict) => conflict.id === event.conflictId && conflict.countryIds?.includes(activeId))))
    .sort((a, b) => String(b.month || '').localeCompare(String(a.month || '')))
    .slice(0, 10);
  const eventRows = eventList.map((event) => {
    const parties = (event.countryIds || []).map((id) => nameOf(ctx, id)).join(' vs ');
    return `<tr>
      <td class="mono">${esc(formatMonth(event.month))}</td>
      <td>${esc(event.name || event.type)}</td>
      <td>${esc(parties || '—')}</td>
      <td>${tag(event.status === 'active' ? 'Active' : 'Ended', event.status === 'active' ? 'danger' : '')}</td>
    </tr>`;
  });

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Security agreements', value: String(securityDeals.length), sub: 'Alliances, pacts & peace', accent: 'blue' })}
      ${statTile({ label: 'Embassies', value: String(embassies.length), sub: 'Diplomatic missions', accent: 'gold' })}
      ${statTile({ label: 'Summits hosted', value: String(summits.length), sub: 'Recent bilateral talks' })}
      ${statTile({ label: 'Security events', value: String(eventList.length), sub: 'Conflict & resolution record' })}
    </div>
    ${sectionBlock('International security agreements', dealRows.length
      ? dataTable(['Partner', 'Instrument', { label: 'Signed', right: true }], dealRows)
      : emptyBox('handshake', 'No security agreements', 'Negotiate alliances or non-aggression pacts in the Diplomacy window. Peace agreements become available once relations fall to −20 or below.'), { iconName: 'handshake', meta: 'Alliances, non-aggression & peace' })}
    <div class="split-main-side">
      ${sectionBlock('Recent security events', eventRows.length
        ? dataTable(['Month', 'Event', 'Parties', 'Status'], eventRows)
        : emptyBox('history', 'No security events', 'Armed conflicts, capitulations and ceasefires involving your nation are recorded here.'), { iconName: 'history' })}
      ${sectionBlock('Diplomatic posture', `
        ${ledgerRow('Embassies', esc(String(embassies.length)))}
        ${ledgerRow('Summits hosted', esc(String(summits.length)))}
        ${summits.map((entry) => ledgerRow(formatMonth(entry.month), esc(`Summit with ${nameOf(ctx, entry.toId)}`))).join('')}
        ${ledgerRow('Conflict status', esc(active.security?.conflictStatus || 'peace'))}
        ${noteLine('Alliances and non-aggression pacts both block the outbreak of war between the signatories. Peace agreements are negotiated through the standard diplomatic proposal process.')}
      `, { iconName: 'crown' })}
    </div>
    ${noteLine('Security agreements are stored in the shared diplomatic record and are visible in the country profile of every signatory.')}
  </div>`;
}

export const militaryWindow = {
  id: 'military',
  title: 'Military',
  subtitle: 'Defense posture, capabilities, operations and agreements',
  icon: 'military',
  size: 'wide',
  tabs: [
    { id: 'defense', label: 'Defense', icon: 'military' },
    { id: 'forces', label: 'Forces', icon: 'population' },
    { id: 'operations', label: 'Operations', icon: 'target' },
    { id: 'agreements', label: 'Agreements', icon: 'handshake' }
  ],
  defaultTab: 'defense',
  defaultState: () => ({ counterpartId: null }),
  title(ctx) {
    return ctx.country ? `${ctx.country.identity.name} · Military` : 'Military';
  },
  subtitle(ctx, st, params, tab) {
    const labels = {
      defense: 'National defense overview and security posture',
      forces: 'Manpower base, capability domains and maintenance',
      operations: 'Conflict theater, escalation and military operations',
      agreements: 'International security agreements and conflict record'
    };
    return labels[tab || 'defense'] || 'Military';
  },
  render(ctx, st, params, tab) {
    if (!ctx.country || !ctx.world) return emptyBox('military', 'No military loaded', 'Start a campaign to review national defense.');
    if (tab === 'forces') return forcesTab(ctx, ctx.country);
    if (tab === 'operations') return operationsTab(ctx, st, params);
    if (tab === 'agreements') return agreementsTab(ctx);
    return defenseTab(ctx, ctx.country);
  },
  actions: {
    'set-policy'(ctx, st, dataset) {
      const policy = setSecurityPolicy(ctx.country, dataset.value);
      return { message: `Security posture set to ${SECURITY_POLICIES.find(([id]) => id === policy)?.[1] || policy}.`, kind: 'ok' };
    },
    'select-counterpart'(ctx, st, dataset) {
      st.counterpartId = dataset.id;
      return null;
    },
    'open-conflict'(ctx, st) {
      const otherId = ensureCounterpart(ctx, st);
      const result = openConflict(ctx.world, ctx.activeId, otherId, ctx.month);
      return result.accepted
        ? { message: `Armed conflict declared with ${nameOf(ctx, otherId)}. Readiness mobilised and relations fell by 10.`, kind: 'ok' }
        : { message: result.reason || 'Unable to declare conflict.', kind: 'err' };
    },
    deescalate(ctx, st) {
      const otherId = ensureCounterpart(ctx, st);
      const result = deescalateConflict(ctx.world, ctx.activeId, otherId, ctx.month);
      if (!result.accepted) return { message: result.reason || 'Unable to de-escalate.', kind: 'err' };
      if (result.conflict?.status === 'resolved') {
        ctx.advanceMission?.();
        return { message: `Conflict with ${nameOf(ctx, otherId)} ended: ${result.conflict.outcome || 'settlement reached'}.`, kind: 'ok' };
      }
      return { message: `De-escalation with ${nameOf(ctx, otherId)}: ${result.reason || 'escalation lowered.'}`, kind: 'ok' };
    },
    ceasefire(ctx, st) {
      const otherId = ensureCounterpart(ctx, st);
      const conflict = activeConflictBetween(ctx.world, ctx.activeId, otherId);
      if (!conflict) return { message: 'There is no active conflict with this nation.', kind: 'err' };
      const result = resolveConflict(ctx.world, conflict.id, ctx.month);
      return result.accepted
        ? { message: `Ceasefire agreed with ${nameOf(ctx, otherId)}.`, kind: 'ok' }
        : { message: result.reason || 'Ceasefire conditions are not yet met.', kind: 'err' };
    },
    operation(ctx, st) {
      const otherId = ensureCounterpart(ctx, st);
      const result = launchMilitaryOperation(ctx.world, ctx.activeId, otherId, ctx.month);
      if (!result.accepted) return { message: result.reason || 'Operation could not be launched.', kind: 'err' };
      const chance = Number.isFinite(result.chance) ? `${fmtScore(result.chance, 0)}%` : '—';
      if (result.success) {
        ctx.advanceMission?.();
        return { message: `Operation succeeded (${chance} chance). ${nameOf(ctx, otherId)} capitulated; cost ${fmtCompactUsd(result.cost)}.`, kind: 'ok' };
      }
      return { message: `Operation repelled (${chance} chance). Cost ${fmtCompactUsd(result.cost)}; readiness, growth and stability suffered.`, kind: 'err' };
    }
  }
};
