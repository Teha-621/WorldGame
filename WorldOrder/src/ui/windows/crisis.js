/**
 * Crisis Center + per-crisis dossier window. Crises are opened by the world
 * event engine; each one must be answered before its deadline or it escalates.
 */

import {
  esc, countryFlag, fmtCompactUsd, fmtPct, fmtScore
} from '../format.js?v=35';
import {
  emptyBox, ledgerRow, noteLine, sectionBlock, statTile, tag
} from '../components.js?v=35';
import {
  answerPlayerCrisis, getPlayerCrises
} from '../../world-events.js?v=16';
import {
  applyDecisionConsequences, generateDecisionsForCountry, getDecisionHistory, getPendingDecisions
} from '../../decision-center.js?v=1';
import { effectTagsHtml, formatMonth, severityLabel } from './helpers.js?v=38';

const URGENCY_CLASS = { critical: 'danger', urgent: 'danger', pressing: 'warn', routine: 'blue' };

function crisisStatusTag(status) {
  if (status === 'pending') return tag('Awaiting decision', 'warn');
  if (status === 'resolved') return tag('Resolved', 'pos');
  if (status === 'failed') return tag('Response failed', 'danger');
  if (status === 'escalated') return tag('Escalated', 'danger');
  return tag(String(status || 'Unknown').toUpperCase());
}

function deadlinePassed(ctx, crisis) {
  return Boolean(ctx.month && crisis.deadlineMonth && ctx.month > crisis.deadlineMonth);
}

function findCrisis(ctx, params, st) {
  const id = params?.crisisId || st?.crisisId;
  return (ctx.world?.crises || []).find((crisis) => crisis.id === id) || null;
}

function decisionEffectsHtml(option) {
  const consequences = option.consequences || {};
  const entries = Object.entries(consequences);
  if (!entries.length) return '<span class="muted">No modelled effects</span>';
  return entries.map(([key, value]) => {
    const label = key.replace(/_/g, ' ');
    const cls = value > 0 ? 'pos' : value < 0 ? 'neg' : 'muted';
    const num = Number.isFinite(value) ? `${value > 0 ? '+' : ''}${value}` : String(value);
    return tag(`${label} ${num}`, cls);
  }).join('');
}

function optionEffectsRow(option) {
  return `${effectTagsHtml(option.success || {}, 'pos')}${effectTagsHtml(option.failure || {}, 'neg')}`;
}

function activeCrisesTab(ctx) {
  const world = ctx.world;
  if (!world?.mission) return emptyBox('crisis', 'No active campaign', 'Start a mission to receive national crises.');
  const pending = getPlayerCrises(world, false);
  const all = getPlayerCrises(world, true);
  const resolved = all.filter((crisis) => crisis.status !== 'pending');
  const decisions = getPendingDecisions(world, ctx.activeId).filter((d) => d.status === 'pending');

  const cards = pending.map((crisis) => {
    const overdue = deadlinePassed(ctx, crisis);
    const country = ctx.country;
    return `<article class="crisis-dossier sev-${crisis.severity || 1}">
      <div class="crisis-dossier-head">
        <div>
          <div class="crisis-dossier-title">${esc(crisis.title)}</div>
          <div class="crisis-meta-row">
            <span>${countryFlag(country)} ${esc(country?.identity?.name || 'Your nation')}</span>
            <span>Issued ${esc(formatMonth(crisis.createdMonth))}</span>
            <span class="${overdue ? 'neg' : ''}">Deadline ${esc(formatMonth(crisis.deadlineMonth))}${overdue ? ' · overdue' : ''}</span>
            <span>${crisis.options?.length || 0} response${(crisis.options?.length || 0) === 1 ? '' : 's'}</span>
          </div>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          ${tag(severityLabel(crisis.severity), (crisis.severity || 1) >= 4 ? 'danger' : 'warn')}
          ${crisisStatusTag(crisis.status)}
        </div>
      </div>
      <div class="crisis-dossier-body">
        <p class="crisis-desc">${esc(crisis.description || '')}</p>
        <div style="display:flex;justify-content:flex-end">
          <button type="button" class="btn-primary" data-action="open-crisis" data-crisis="${esc(crisis.id)}">Open crisis dossier</button>
        </div>
      </div>
    </article>`;
  }).join('');

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Pending crises', value: String(pending.length), accent: pending.length ? 'gold' : '', valueClass: pending.length ? 'warn' : 'pos', sub: 'Awaiting your response' })}
      ${statTile({ label: 'Cabinet decisions', value: String(decisions.length), accent: 'blue', sub: 'Pending in-tray' })}
      ${statTile({ label: 'Resolved outcomes', value: String(resolved.filter((c) => c.status === 'resolved').length), sub: 'Contained successfully' })}
      ${statTile({ label: 'Failed or escalated', value: String(resolved.filter((c) => c.status === 'failed' || c.status === 'escalated').length), sub: 'Aftermath recorded' })}
    </div>
    ${pending.length
      ? sectionBlock('Crisis desk', `<div class="stack-md" style="--stack-gap:12px">${cards}</div>`, { iconName: 'crisis', meta: `${pending.length} awaiting decision` })
      : emptyBox('crisis', 'No pending crises', 'When a world event hits your nation hard enough, it appears here with a response deadline.')}
    ${noteLine('Crises are generated by the world event engine. Responses cost treasury funds and resolve deterministically from the scenario seed; unanswered crises escalate after their deadline.')}
  </div>`;
}

function decisionsTab(ctx) {
  const world = ctx.world;
  if (!world?.mission) return emptyBox('crisis', 'No active campaign', 'Cabinet decisions appear once a mission is running.');
  const pending = getPendingDecisions(world, ctx.activeId);
  const history = getDecisionHistory(world, ctx.activeId, 12);
  const expired = (world.decisions || [])
    .filter((d) => d.countryId === ctx.activeId && d.status === 'expired')
    .sort((a, b) => String(b.deadlineDate || '').localeCompare(String(a.deadlineDate || '')))
    .slice(0, 8);

  const cards = pending.map((decision) => {
    const options = (decision.options || []).map((option) => `<button type="button" class="crisis-option-card" data-action="decide" data-decision="${esc(decision.id)}" data-option="${esc(option.id)}">
      <div>
        <div class="crisis-option-title">${esc(option.label)}${option.recommended ? ` ${tag('Recommended', 'gold')}` : ''}</div>
        <div class="crisis-option-sub">${esc(option.description || '')}</div>
      </div>
      <div class="tag-row">${decisionEffectsHtml(option)}</div>
    </button>`).join('');
    return `<article class="crisis-dossier sev-${decision.urgency === 'critical' || decision.urgency === 'urgent' ? 4 : decision.urgency === 'pressing' ? 2 : 1}">
      <div class="crisis-dossier-head">
        <div>
          <div class="crisis-dossier-title">${esc(decision.title)}</div>
          <div class="crisis-meta-row">
            <span>${esc(String(decision.category || '').replace(/_/g, ' ').toUpperCase())}</span>
            ${decision.deadlineDate ? `<span>Deadline ${esc(decision.deadlineDate)}</span>` : ''}
          </div>
        </div>
        ${tag(String(decision.urgency || 'routine').toUpperCase(), URGENCY_CLASS[decision.urgency] || '')}
      </div>
      <div class="crisis-dossier-body">
        <p class="crisis-desc">${esc(decision.situation || '')}</p>
        <div class="crisis-options-list">${options}</div>
      </div>
    </article>`;
  }).join('');

  const historyRows = history.concat(expired).sort((a, b) => String(b.resolvedDate || b.deadlineDate || '').localeCompare(String(a.resolvedDate || a.deadlineDate || ''))).map((decision) => {
    const chosen = decision.options?.find((option) => option.id === decision.chosenOption);
    return `<tr>
      <td>${esc(decision.title)}</td>
      <td>${esc(String(decision.category || '').replace(/_/g, ' '))}</td>
      <td>${decision.status === 'expired' ? tag('Expired', 'warn') : esc(chosen?.label || decision.chosenOption || '—')}</td>
      <td class="right mono muted">${esc(decision.resolvedDate || decision.deadlineDate || '—')}</td>
    </tr>`;
  }).join('');

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Pending decisions', value: String(pending.length), accent: 'blue', sub: 'Require a cabinet choice' })}
      ${statTile({ label: 'Decided', value: String(history.length), sub: 'Recorded in history' })}
      ${statTile({ label: 'Expired', value: String(expired.length), sub: 'Status quo maintained' })}
      ${statTile({ label: 'Urgent / critical', value: String(pending.filter((d) => d.urgency === 'urgent' || d.urgency === 'critical').length), valueClass: 'warn', sub: 'Short deadlines' })}
    </div>
    <div style="display:flex;justify-content:flex-end">
      <button type="button" class="btn-primary" data-action="generate-decision">Request cabinet briefing</button>
    </div>
    ${pending.length
      ? sectionBlock('Cabinet in-tray', `<div class="stack-md" style="--stack-gap:12px">${cards}</div>`, { iconName: 'government', meta: `${pending.length} pending` })
      : emptyBox('government', 'In-tray clear', 'Cabinet decisions arrive as the simulation advances, or request a briefing to generate one now.')}
    ${historyRows ? sectionBlock('Decision record', `<div class="data-table-wrap"><table class="data-table" style="width:100%">
      <thead><tr><th>Decision</th><th>Category</th><th>Outcome</th><th class="right">Date</th></tr></thead>
      <tbody>${historyRows}</tbody>
    </table></div>`, { iconName: 'history' }) : ''}
    ${noteLine('Decisions are generated from the cabinet decision engine and expire automatically if left unanswered.')}
  </div>`;
}

function archiveTab(ctx) {
  const world = ctx.world;
  if (!world?.mission) return emptyBox('crisis', 'No active campaign', 'Resolved crises are archived during a mission.');
  const resolved = getPlayerCrises(world, true)
    .filter((crisis) => crisis.status !== 'pending')
    .sort((a, b) => String(b.resolvedMonth || b.deadlineMonth || '').localeCompare(String(a.resolvedMonth || a.deadlineMonth || '')));
  if (!resolved.length) return emptyBox('crisis', 'No crisis history yet', 'Answered or escalated crises are filed here with their outcomes.');

  return `<div class="stack-md">
    ${resolved.map((crisis) => {
      const response = crisis.options?.find((option) => option.id === crisis.responseId);
      return `<article class="crisis-dossier sev-${crisis.severity || 1}">
        <div class="crisis-dossier-head">
          <div>
            <div class="crisis-dossier-title">${esc(crisis.title)}</div>
            <div class="crisis-meta-row">
              <span>Issued ${esc(formatMonth(crisis.createdMonth))}</span>
              <span>Closed ${esc(formatMonth(crisis.resolvedMonth || crisis.deadlineMonth))}</span>
              ${crisis.responseLabel ? `<span>Response: ${esc(crisis.responseLabel)}</span>` : '<span>No response</span>'}
              ${Number.isFinite(crisis.cost) && crisis.cost > 0 ? `<span>Cost ${fmtCompactUsd(crisis.cost)}</span>` : ''}
            </div>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            ${tag(severityLabel(crisis.severity), (crisis.severity || 1) >= 4 ? 'danger' : 'warn')}
            ${crisisStatusTag(crisis.status)}
          </div>
        </div>
        <div class="crisis-dossier-body">
          <p class="crisis-desc">${esc(crisis.outcome || 'Outcome recorded.')}</p>
          ${response ? `<div class="tag-row">${effectTagsHtml(crisis.status === 'resolved' ? (response.success || {}) : (response.failure || {}), crisis.status === 'resolved' ? 'pos' : 'neg')}</div>` : ''}
        </div>
      </article>`;
    }).join('')}
  </div>`;
}

export const crisisWindow = {
  id: 'crisis',
  title: 'Crisis Center',
  subtitle: 'Active crises, cabinet decisions and after-action archive',
  icon: 'crisis',
  size: 'wide',
  tabs: [
    { id: 'active', label: 'Crisis desk', icon: 'crisis' },
    { id: 'decisions', label: 'Cabinet decisions', icon: 'government' },
    { id: 'archive', label: 'Archive', icon: 'history' }
  ],
  defaultTab: 'active',
  defaultState: () => ({}),
  title(ctx) {
    const pending = getPlayerCrises(ctx.world).length;
    return pending ? `Crisis Center · ${pending} pending` : 'Crisis Center';
  },
  headerTags(ctx) {
    const pending = getPlayerCrises(ctx.world).length;
    return pending ? tag(`${pending} AWAITING RESPONSE`, 'danger') : tag('NO PENDING CRISES', 'pos');
  },
  render(ctx, st, params, tab) {
    if (!ctx.world) return emptyBox('crisis', 'No active world', 'Start a campaign to open the Crisis Center.');
    if (tab === 'decisions') return decisionsTab(ctx);
    if (tab === 'archive') return archiveTab(ctx);
    return activeCrisesTab(ctx);
  },
  actions: {
    'open-crisis'(ctx, st, dataset) {
      if (!dataset.crisis) return { kind: 'err', message: 'Crisis not found.' };
      return { open: 'crisisDetail', openOptions: { key: `crisis:${dataset.crisis}`, params: { crisisId: dataset.crisis } } };
    },
    'generate-decision'(ctx) {
      const world = ctx.world;
      const country = ctx.country;
      if (!country) return { kind: 'err', message: 'No active nation.' };
      const pending = getPendingDecisions(world, ctx.activeId).filter((d) => d.status === 'pending');
      if (pending.length >= 5) return { kind: 'warn', message: 'The cabinet in-tray is full (5 pending). Resolve a decision before requesting another.' };
      const [decision] = generateDecisionsForCountry(country, 1);
      if (!world.decisions) world.decisions = [];
      world.decisions.push(decision);
      return { kind: 'ok', message: `Cabinet briefing prepared: “${decision.title}”.`, toast: 'New cabinet decision received' };
    },
    decide(ctx, st, dataset) {
      const world = ctx.world;
      const country = ctx.country;
      const decision = (world.decisions || []).find((item) => item.id === dataset.decision && item.status === 'pending');
      if (!decision || !country) return { kind: 'err', message: 'This decision is no longer pending.' };
      const result = applyDecisionConsequences(country, decision, dataset.option, world);
      if (!result.success) return { kind: 'err', message: result.reason || 'Unable to apply decision.' };
      ctx.refreshChrome?.();
      ctx.advanceMission?.();
      return { kind: 'ok', message: `Decision taken: ${result.option?.label || dataset.option}. Effects applied to live indicators.`, toast: `Cabinet decision: ${decision.title}` };
    }
  }
};

function crisisDetailView(ctx, crisis) {
  const country = ctx.country;
  const gdp = country?.economy?.gdp;
  const treasury = country?.economy?.fiscal?.treasuryStock ?? country?.economy?.treasury;
  const resolved = crisis.status !== 'pending';
  const overdue = deadlinePassed(ctx, crisis);
  const response = crisis.options?.find((option) => option.id === crisis.responseId);

  const optionCards = (crisis.options || []).map((option) => {
    const cost = Number.isFinite(gdp) && option.cost > 0 ? gdp * option.cost : option.cost > 0 ? null : 0;
    const costLine = option.cost > 0
      ? `${cost != null ? fmtCompactUsd(cost) : 'Requires GDP baseline'} · ${fmtPct(option.cost * 100, 2)} of GDP`
      : 'No direct treasury cost';
    const chosen = resolved && crisis.responseId === option.id;
    return `<button type="button" class="crisis-option-card" data-action="answer" data-response="${esc(option.id)}" ${resolved || overdue ? 'disabled' : ''}>
      <div>
        <div class="crisis-option-title">${esc(option.label)}${chosen ? ` ${tag('Chosen response', 'gold')}` : ''}</div>
        <div class="crisis-option-sub">Success chance ${esc(String(option.chance))}% · ${esc(costLine)}</div>
      </div>
      <div class="tag-row">
        <span class="stat-tile-label">If successful</span>${effectTagsHtml(option.success || {}, 'pos')}
      </div>
      <div class="tag-row">
        <span class="stat-tile-label">If it fails</span>${effectTagsHtml(option.failure || {}, 'neg')}
      </div>
    </button>`;
  }).join('');

  const gdpCostTable = (crisis.options || []).map((option) => {
    const cost = Number.isFinite(gdp) ? (option.cost > 0 ? gdp * option.cost : 0) : null;
    const costText = cost == null ? '—' : cost === 0 ? 'No direct cost' : fmtCompactUsd(cost);
    const shareText = option.cost > 0 ? fmtPct(option.cost * 100, 2) : '0%';
    return ledgerRow(option.label, `<span class="mono">${esc(costText)}</span> <span class="muted mono">${esc(shareText)}</span>`);
  }).join('');

  const politicalPreview = (crisis.options || []).map((option) => {
    const s = option.success || {};
    const f = option.failure || {};
    return ledgerRow(option.label, `<span class="mono pos">${s.stability != null ? `${s.stability > 0 ? '+' : ''}${s.stability} stab` : '—'}</span> <span class="mono neg">${f.stability != null ? `${f.stability > 0 ? '+' : ''}${f.stability} stab` : '—'}</span>`);
  }).join('');

  const outcomeBlock = resolved
    ? sectionBlock('Outcome', `<div class="feedback-bar ${crisis.status === 'resolved' ? 'is-ok' : 'is-err'}" style="margin-bottom:10px">${esc(crisis.outcome || 'Outcome recorded.')}</div>
      <div class="ledger-list">
        ${ledgerRow('Status', crisisStatusTag(crisis.status))}
        ${ledgerRow('Response implemented', esc(crisis.responseLabel || 'None'))}
        ${ledgerRow('Resolved', esc(formatMonth(crisis.resolvedMonth)))}
        ${ledgerRow('Treasury charged', esc(Number.isFinite(crisis.cost) && crisis.cost > 0 ? fmtCompactUsd(crisis.cost) : '—'))}
        ${response ? ledgerRow('Applied effects', `<div class="tag-row">${effectTagsHtml(crisis.status === 'resolved' ? (response.success || {}) : (response.failure || {}), crisis.status === 'resolved' ? 'pos' : 'neg')}</div>`) : ''}
      </div>`, { iconName: 'crisis' })
    : sectionBlock('Outcome preview', `<div class="stack-sm">
        ${ledgerRow('If contained', tag('Crisis resolved', 'pos'))}
        ${ledgerRow('If response fails', tag('Failed response', 'danger'))}
        ${ledgerRow('If unanswered by deadline', tag('Escalation', 'danger'))}
        ${ledgerRow('Success is deterministic', esc('Rolled once from the scenario seed when you respond.'))}
      </div>`, { iconName: 'crisis' });

  return `<div class="stack-md">
    <article class="crisis-dossier sev-${crisis.severity || 1}">
      <div class="crisis-dossier-head">
        <div>
          <div class="crisis-dossier-title">${esc(crisis.title)}</div>
          <div class="crisis-meta-row">
            <span>${country ? `${countryFlag(country)} ${esc(country.identity.name)}` : 'Your nation'}</span>
            <span>Issued ${esc(formatMonth(crisis.createdMonth))}</span>
            <span class="${overdue && !resolved ? 'neg' : ''}">Deadline ${esc(formatMonth(crisis.deadlineMonth))}${overdue && !resolved ? ' · overdue' : ''}</span>
          </div>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          ${tag(`SEVERITY ${crisis.severity || 1} · ${severityLabel(crisis.severity)}`, (crisis.severity || 1) >= 4 ? 'danger' : 'warn')}
          ${crisisStatusTag(crisis.status)}
        </div>
      </div>
      <div class="crisis-dossier-body">
        <p class="crisis-desc">${esc(crisis.description || '')}</p>
      </div>
    </article>
    ${overdue && !resolved ? `<div class="feedback-bar is-err">The response deadline has passed. This crisis will escalate at the next monthly world-event tick.</div>` : ''}
    ${resolved ? outcomeBlock : ''}
    ${sectionBlock('Decisions', `<div class="crisis-options-list">${optionCards}</div>`, { iconName: 'government', meta: resolved ? 'Dossier closed' : 'Choose one response' })}
    <div class="grid-2">
      ${sectionBlock('Financial impact', `<div class="ledger-list">
        ${ledgerRow('GDP baseline', esc(fmtCompactUsd(gdp)))}
        ${ledgerRow('Treasury stock', esc(fmtCompactUsd(treasury)))}
        ${gdpCostTable}
      </div>`, { iconName: 'treasury' })}
      ${sectionBlock('Political consequences', `<div class="ledger-list">
        ${ledgerRow('Government approval', esc(Number.isFinite(country?.government?.approval) ? fmtScore(country.government.approval, 0) : '—'))}
        ${ledgerRow('National stability', esc(Number.isFinite(country?.government?.stability) ? fmtScore(country.government.stability, 0) : '—'))}
        ${politicalPreview}
      </div>`, { iconName: 'government' })}
    </div>
    ${noteLine('Effects shown are applied directly to growth, inflation, approval and stability when the response resolves.')}
  </div>`;
}

export const crisisDetailWindow = {
  id: 'crisisDetail',
  title: 'Crisis Dossier',
  subtitle: 'National emergency response',
  icon: 'crisis',
  size: 'crisis',
  tabs: [],
  defaultState: () => ({ crisisId: null }),
  title(ctx, st, params) {
    return findCrisis(ctx, params, st)?.title || 'Crisis Dossier';
  },
  subtitle(ctx, st, params) {
    const crisis = findCrisis(ctx, params, st);
    return crisis ? `${severityLabel(crisis.severity)} · deadline ${formatMonth(crisis.deadlineMonth)}` : 'Dossier unavailable';
  },
  headerTags(ctx, st, params) {
    const crisis = findCrisis(ctx, params, st);
    if (!crisis) return '';
    return `${tag(severityLabel(crisis.severity), (crisis.severity || 1) >= 4 ? 'danger' : 'warn')}${crisisStatusTag(crisis.status)}`;
  },
  render(ctx, st, params) {
    if (!ctx.world) return emptyBox('crisis', 'No active world', 'Start a campaign to view crisis dossiers.');
    const crisis = findCrisis(ctx, params, st);
    if (!crisis) return emptyBox('crisis', 'Dossier not found', 'This crisis is no longer on the record.');
    st.crisisId = crisis.id;
    return crisisDetailView(ctx, crisis);
  },
  footer() {
    return `<button type="button" class="btn-ghost" data-action="back">← Back to Crisis Center</button>`;
  },
  actions: {
    answer(ctx, st, dataset) {
      const crisis = findCrisis(ctx, null, st);
      if (!crisis) return { kind: 'err', message: 'Crisis dossier unavailable.' };
      const result = answerPlayerCrisis(ctx.world, crisis.id, dataset.response, ctx.month);
      if (!result.accepted) return { kind: 'err', message: result.reason || 'Unable to apply response.' };
      ctx.refreshChrome?.();
      ctx.advanceMission?.();
      return {
        kind: result.success ? 'ok' : 'warn',
        message: result.success
          ? `Response succeeded: ${result.crisis.responseLabel}. ${result.crisis.outcome}`
          : `Response failed: ${result.crisis.responseLabel}. ${result.crisis.outcome}`,
        toast: `${crisis.title}: ${result.success ? 'contained' : 'response failed'}`
      };
    },
    back() {
      return { open: 'crisis' };
    }
  }
};
