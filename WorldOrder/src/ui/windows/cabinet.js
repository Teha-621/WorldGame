/**
 * Cabinet & Ministers window (Cabinet, Proposals, Meetings, Record) and the
 * Regional Management window. Every action calls statecraft-governance /
 * statecraft-society directly; proposals stay pending for Cabinet decisions.
 */

import { esc, fmtCompactUsd, fmtPct } from '../format.js?v=35';
import {
  dataTable, emptyBox, ledgerRow, ledgerList, meterBlock, ministryRow, noteLine,
  sectionBlock, segGroup, statGrid, statTile, tag
} from '../components.js?v=35';
import { formatMonth } from './helpers.js?v=38';
import {
  resultFeedback, activeCountryId, formatUsd, effectChips, statusTag, historyBlock, ledger, signed, note
} from './statecraft-common.js?v=36';
import {
  getCabinetOverview, appointMinister, dismissMinister, getMinisterCandidates,
  setCabinetBudgetShare, setMinistryPriority, setMinistrySpendingLimit,
  delegateMinistryAuthority, overruleMinistryDecision, requestMinistryReport,
  holdCabinetMeeting, decideCabinetItem, setNationalPriorities, CABINET_PRIORITIES
} from '../../statecraft-governance.js?v=3';
import { decideProposal } from '../../statecraft.js?v=3';
import { getRegionalOverview, setRegionalBudget, launchRegionalProgram } from '../../statecraft-society.js?v=2';

const AUTHORITY_LABEL = { minister: 'Minister', 'head-of-government': 'Head of government', parliament: 'Parliament', joint: 'Joint authority' };

function authorityCard(auth) {
  if (!auth) return '';
  const flags = [
    ['Appoint ministers', auth.canAppoint],
    ['Dismiss ministers', auth.canDismiss],
    ['Overrule ministers', auth.canOverrule],
    ['Direct budget shares', auth.canSetBudget !== false],
    ['Exceptional security authorization', auth.canAuthorizeSpecialUnits]
  ];
  return `<div class="stack-sm">
    <div class="row wrap" style="gap:6px;display:flex;flex-wrap:wrap">
      <span class="tag gold">${esc(auth.label || '')}</span>
      <span class="tag">${esc(auth.playerTitle || '')}</span>
      <span class="tag">${esc(auth.systemLabel || '')}</span>
    </div>
    <div class="row wrap" style="gap:6px;display:flex;flex-wrap:wrap">${flags.map(([label, on]) => `<span class="tag ${on ? 'ok' : ''}">${esc(label)}: ${on ? 'yes' : 'no'}</span>`).join('')}</div>
    ${noteLine('Ordinary police incidents are handled by the Internal Affairs Minister. Exceptional police, intelligence and special-unit authorizations stay with the constitutional chain and are reviewed in Security & Intelligence.')}
  </div>`;
}

function ministryMeta(m) {
  const perf = m.performance || {};
  return `<div class="ministry-meta muted" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 8px">
    <span class="tag ${m.interim ? 'warn' : ''}">${esc(m.name || 'Vacant')}${m.interim ? ' (interim)' : ''}</span>
    <span>${esc(m.title || m.ministryName || '')}</span>
    <span class="tag">${esc(m.partyName || 'Non-partisan')}</span>
    <span class="tag">Delivery ${esc(fmtPct(perf.delivery ?? 0, 0))}</span>
    <span class="tag">Efficiency ${esc(fmtPct(perf.efficiency ?? 0, 0))}</span>
    <span class="tag">Integrity ${esc(fmtPct(perf.integrity ?? 0, 0))}</span>
    ${m.delegatedRoutine || m.delegatedMajor ? `<span class="tag warn">Delegated${m.delegatedMajor ? ' (major)' : ''}</span>` : ''}
    ${Number.isFinite(m.spendingLimitPct) ? `<span class="tag">Spending limit ${esc(String(m.spendingLimitPct))}%</span>` : ''}
    <button class="btn btn-sm btn-secondary" data-action="select-ministry" data-ministry="${esc(m.ministryId)}">Details</button>
  </div>`;
}

function ministryDetail(ctx, st, overview, m) {
  const world = ctx.world;
  const cid = overview.country.id;
  const candidates = getMinisterCandidates(world, cid, m.ministryId, 3);
  const decisions = (m.currentDecisions || []).slice(0, 5);
  const programs = (m.activePrograms || []).slice(0, 6);
  const auth = overview.authority || {};
  const priorityOptions = CABINET_PRIORITIES.map((p) => `<option value="${esc(p)}" ${p === m.priority ? 'selected' : ''}>${esc(p)}</option>`).join('');
  return sectionBlock(`${m.ministryName || m.title} — ministry file`, `<div class="stack-sm">
    <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">${(m.responsibilities || []).map((r) => `<span class="tag">${esc(r)}</span>`).join('')}</div>
    <div class="grid-2">
      <div class="stack-sm">
        <label class="menu-field"><span>Ministerial priority</span>
          <select class="gs-input" data-change="ministryPriority" data-ministry="${esc(m.ministryId)}">${priorityOptions}</select>
        </label>
        <div class="stack-sm">
          <span class="muted">Spending limit guidance</span>
          <div class="slider-control">
            <div class="slider-head"><span>Limit (% of planned envelope)</span><b data-slider-out="spend-${esc(m.ministryId)}">${esc(String(Number.isFinite(m.spendingLimitPct) ? m.spendingLimitPct : 100))}%</b></div>
            <input class="gs-slider" type="range" data-slider="spending" data-ministry="${esc(m.ministryId)}" data-out="spend-${esc(m.ministryId)}" data-suffix="%" min="25" max="150" step="5" value="${esc(String(Number.isFinite(m.spendingLimitPct) ? m.spendingLimitPct : 100))}">
          </div>
          ${Number.isFinite(m.spendingLimitPct) ? `<button class="btn btn-sm btn-secondary" data-action="clear-limit" data-ministry="${esc(m.ministryId)}">Clear spending limit</button>` : ''}
        </div>
        <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-sm ${m.delegatedMajor ? 'btn-secondary' : 'btn-primary'}" data-action="toggle-delegate" data-ministry="${esc(m.ministryId)}" data-delegated="${m.delegatedMajor ? '1' : '0'}">${m.delegatedMajor ? 'Recall delegated authority' : 'Delegate major decisions'}</button>
          <button class="btn btn-sm btn-secondary" data-action="request-report" data-ministry="${esc(m.ministryId)}">Request ministry report</button>
          ${auth.canDismiss ? `<button class="btn btn-sm btn-danger" data-action="dismiss-minister" data-ministry="${esc(m.ministryId)}">Dismiss minister</button>` : ''}
        </div>
        <p class="muted">Appointed ${esc(formatMonth(m.appointedMonth))} by ${esc(m.appointedBy || '—')}. Budget ${esc(fmtCompactUsd(m.budgetMonthly || 0))}/mo · planned ${esc(fmtCompactUsd(m.plannedMonthly || 0))}/mo.</p>
      </div>
      <div class="stack-sm">
        <div><strong>Appointment candidates</strong> <span class="muted">(modelled profiles)</span></div>
        ${candidates.map((c) => `<div class="ledger-row" style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:4px 0">
          <div><strong>${esc(c.name)}</strong> <span class="muted">· ${esc(c.partyName || 'Non-partisan')} · competence ${esc(String(c.competence))}/100</span><div class="muted">${esc(c.bio || '')}</div></div>
          ${auth.canAppoint ? `<button class="btn btn-sm btn-secondary" data-action="appoint-minister" data-ministry="${esc(m.ministryId)}" data-candidate="${esc(String(c.index))}">Appoint</button>` : ''}
        </div>`).join('')}
      </div>
    </div>
    <div class="grid-2">
      <div><strong>Recent ministerial decisions</strong>
        ${decisions.length ? decisions.map((d) => `<div class="ledger-row" style="padding:4px 0"><div><strong>${esc(d.title)}</strong> <span class="muted">· ${esc(formatMonth(d.month))}</span>${d.detail ? `<div class="muted">${esc(d.detail)}</div>` : ''}</div>
          ${d.overruled ? `<span class="tag danger">Overruled</span>` : (auth.canOverrule ? `<button class="btn btn-sm btn-ghost" data-action="overrule" data-ministry="${esc(m.ministryId)}" data-decision="${esc(d.id)}">Overrule</button>` : '')}
        </div>`).join('') : '<p class="muted">No decisions recorded.</p>'}
      </div>
      <div><strong>Active programmes</strong>
        ${programs.length ? programs.map((p) => `<div class="ledger-row" style="padding:4px 0"><div>${esc(p.name)} <span class="muted">· started ${esc(formatMonth(p.startedMonth))} · ${esc(formatUsd(p.costUsd))}</span></div></div>`).join('') : '<p class="muted">No active programmes.</p>'}
      </div>
    </div>
  </div>`);
}

function proposalsTab(ctx, st, overview) {
  const proposals = overview.pendingProposals || [];
  if (!proposals.length) return emptyBox('inbox', 'No pending proposals', 'New ministerial programmes, trade, procurement and society proposals appear here for approval.');
  const selectedId = st.selectedProposal && proposals.some((p) => p.id === st.selectedProposal) ? st.selectedProposal : proposals[0].id;
  const list = proposals.map((p) => `<button class="option-card ${p.id === selectedId ? 'active' : ''}" data-action="select-proposal" data-proposal="${esc(p.id)}" style="width:100%;text-align:left;margin-bottom:6px">
    <strong>${esc(p.title)}</strong>
    <span>${esc(p.ministryId)} · ${esc(AUTHORITY_LABEL[p.authorityRequired] || p.authorityRequired || '')} · ${esc(formatUsd(p.costUsd))} · ${esc(statusTag(p.status))}</span>
  </button>`).join('');
  const p = proposals.find((x) => x.id === selectedId) || proposals[0];
  const optionRows = (p.options || []).map((opt) => `<div class="ledger-row" style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:6px 0">
    <div><strong>${esc(opt.label || opt.id)}</strong> — ${esc(opt.description || '')} <span class="muted">· ${esc(formatUsd(opt.costUsd))} · ${effectChips(opt.effects)}</span></div>
    <button class="btn btn-sm btn-primary" data-action="decide-proposal" data-proposal="${esc(p.id)}" data-decision="accept" data-option="${esc(opt.id)}">Approve</button>
  </div>`).join('');
  return `<div class="split-main-side" style="display:grid;grid-template-columns:minmax(220px,1fr) minmax(300px,1.7fr);gap:14px">
    <div class="stack-sm"><div class="muted" style="margin-bottom:6px">${proposals.length} pending</div>${list}</div>
    <div class="stack-sm">
      ${sectionBlock(p.title, `<div class="stack-sm">
        <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
          <span class="tag">${esc(p.ministryId)}</span>
          <span class="tag warn">${esc(AUTHORITY_LABEL[p.authorityRequired] || p.authorityRequired || '')}</span>
          <span class="tag">${esc(formatUsd(p.costUsd))}</span>
          <span class="tag">Priority: ${esc(p.priority || 'normal')}</span>
          ${p.revisionCount ? `<span class="tag">Revised ×${esc(String(p.revisionCount))}</span>` : ''}
          ${p.infoReported ? `<span class="tag ok">Report supplied</span>` : ''}
        </div>
        <p><strong>Issue:</strong> ${esc(p.issue || '—')}</p>
        <p><strong>Analysis:</strong> ${esc(p.analysis || '—')}</p>
        <p><strong>Recommendation:</strong> ${esc(p.recommendation || '—')}</p>
        <div><strong>Effects:</strong> ${effectChips(p.effects)}</div>
        ${p.modificationNote ? `<p class="muted">Modification guidance: ${esc(p.modificationNote)}</p>` : ''}
        <div style="border-top:1px solid var(--border);padding-top:6px">${optionRows || '<p class="muted">No options.</p>'}</div>
        <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
          <button class="btn btn-sm btn-danger" data-action="decide-proposal" data-proposal="${esc(p.id)}" data-decision="reject">Reject</button>
          <button class="btn btn-sm btn-secondary" data-action="decide-proposal" data-proposal="${esc(p.id)}" data-decision="request-information">Request information</button>
          <button class="btn btn-sm btn-secondary" data-action="decide-proposal" data-proposal="${esc(p.id)}" data-decision="request-modifications">Request modifications</button>
          <button class="btn btn-sm btn-secondary" data-action="decide-proposal" data-proposal="${esc(p.id)}" data-decision="delegate">Delegate to minister</button>
        </div>
        ${noteLine('Parliamentary and joint-authority proposals require a modelled parliamentary vote and can be rejected. Approval charges the treasury for the selected option.')}
      </div>`)}
    </div>
  </div>`;
}

function meetingsTab(ctx, st, overview) {
  const meetings = overview.meetings || [];
  return `<div class="stack-sm">
    <div class="row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <span class="muted">Last meeting ${esc(formatMonth(overview.lastMeetingMonth))} · next scheduled ${esc(formatMonth(overview.nextMeetingMonth))}</span>
      <button class="btn btn-sm btn-primary" data-action="hold-meeting">Convene cabinet meeting</button>
    </div>
    ${meetings.length ? meetings.map((meeting) => `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px">
      <div class="row" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <strong>Cabinet meeting · ${esc(formatMonth(meeting.month))}</strong>
        <span>${statusTag(meeting.status)}</span>
      </div>
      <div class="muted" style="margin:4px 0">Priorities: ${esc((meeting.priorities || []).join(', ') || '—')}</div>
      ${(meeting.agenda || []).map((item) => `<div style="padding:6px 0;border-top:1px dashed var(--border)">
        <div class="row" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <div><strong>${esc(item.topic)}</strong> <span class="tag">${esc(item.ministryId)}</span> <span class="tag ${item.priority === 'high' ? 'warn' : ''}">${esc(item.priority || 'normal')}</span></div>
          <span>${statusTag(item.status)}</span>
        </div>
        <div class="muted">Finding: ${esc(item.finding || '')}</div>
        <div>Recommendation: ${esc(item.recommendation || '')}</div>
        <div class="muted">Cost ${esc(formatUsd(item.costUsd))} · ${effectChips(item.effects)}</div>
        ${item.status === 'pending' ? `<div class="row" style="display:flex;gap:6px;margin-top:4px">
          <button class="btn btn-sm btn-primary" data-action="meeting-item" data-meeting="${esc(meeting.id)}" data-item="${esc(item.id)}" data-decision="approve">Approve</button>
          <button class="btn btn-sm btn-danger" data-action="meeting-item" data-meeting="${esc(meeting.id)}" data-item="${esc(item.id)}" data-decision="reject">Reject</button>
        </div>` : ''}
      </div>`).join('')}
    </div>`).join('') : emptyBox('government', 'No cabinet meetings yet', 'Convene a meeting to generate an agenda from live national indicators and pending proposals.')}
  </div>`;
}

function recordTab(overview) {
  const report = overview.lastReport;
  const reportHtml = report ? sectionBlock('Latest ministerial report', `<div class="stack-sm">
    <div><strong>${esc(report.title || 'Report')}</strong> <span class="muted">· ${esc(formatMonth(report.month))} · ${esc(report.minister || '')}</span></div>
    <div class="muted">Priority: ${esc(report.priority || '—')} · Budget share ${esc(fmtPct((report.budgetShare || 0) * 100, 1))} · Planned ${esc(formatUsd(report.plannedMonthly || report.budgetMonthly || 0))}/mo</div>
    ${report.performance ? `<div class="muted">Delivery ${esc(fmtPct(report.performance.delivery ?? 0, 0))} · Efficiency ${esc(fmtPct(report.performance.efficiency ?? 0, 0))} · Integrity ${esc(fmtPct(report.performance.integrity ?? 0, 0))} · Public approval ${esc(fmtPct(report.performance.publicApproval ?? 0, 0))}</div>` : ''}
    ${report.indicators ? `<div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">${Object.entries(report.indicators).map(([k, v]) => `<span class="tag">${esc(k)}: ${esc(v == null ? '—' : typeof v === 'number' ? v.toFixed(1) : String(v))}</span>`).join('')}</div>` : ''}
  </div>`) : '';
  return `<div class="stack-sm">
    ${reportHtml}
    ${sectionBlock('Governance record', historyBlock(overview.history, 'Decision', 20))}
  </div>`;
}

export const cabinetWindow = {
  id: 'cabinet',
  title: 'Cabinet & Ministers',
  subtitle: 'National priorities, ministries, budget shares and head-of-government decisions',
  icon: 'government',
  size: 'wide',
  tabs: [
    { id: 'cabinet', label: 'Cabinet', icon: 'government' },
    { id: 'proposals', label: 'Proposals', icon: 'inbox' },
    { id: 'meetings', label: 'Meetings', icon: 'calendar' },
    { id: 'record', label: 'Record', icon: 'history' }
  ],
  defaultTab: 'cabinet',
  defaultState: () => ({ selectedMinistry: null, selectedProposal: null, _shareSent: {}, _spendSent: {} }),
  headerTags(ctx, st) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return '';
    const ov = getCabinetOverview(ctx.world, cid);
    return ov ? `<span class="tag gold">${esc(ov.authority?.playerTitle || 'Government')}</span><span class="tag">${esc(String((ov.pendingProposals || []).length))} proposals</span>` : '';
  },
  render(ctx, st, params, tab) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return emptyBox('government', 'No country selected', 'Start or load a campaign to manage a cabinet.');
    const ov = getCabinetOverview(ctx.world, cid);
    if (!ov) return emptyBox('government', 'Cabinet unavailable', 'No governable state found for this country.');
    if (tab === 'proposals') return proposalsTab(ctx, st, ov);
    if (tab === 'meetings') return meetingsTab(ctx, st, ov);
    if (tab === 'record') return recordTab(ov);

    const ministries = ov.ministries || [];
    const selected = ministries.find((m) => m.ministryId === st.selectedMinistry) || null;
    const priorities = ov.priorities || [];
    const totalPlanned = ministries.reduce((sum, m) => sum + (Number(m.plannedMonthly) || 0), 0);
    const pendingCost = (ov.pendingProposals || []).reduce((sum, p) => sum + (Number(p.costUsd) || 0), 0);
    const secQueue = ov.securityQueue || [];

    const priorityButtons = CABINET_PRIORITIES.map((p) => `<button class="seg-btn ${priorities.includes(p) ? 'active' : ''}" data-action="toggle-priority" data-priority="${esc(p)}">${esc(p)}</button>`).join('');

    return `<div class="stack-md">
      <div class="grid-2">
        ${sectionBlock('Constitutional authority', authorityCard(ov.authority))}
        ${sectionBlock('National priorities', `<div class="stack-sm">
          <div class="seg-group" style="display:flex;flex-wrap:wrap;gap:6px">${priorityButtons}</div>
          <p class="muted">Select up to four priorities. They steer ministerial recommendations and cabinet agendas.</p>
          ${priorities.length ? `<div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">${priorities.map((p) => `<span class="tag gold">${esc(p)}</span>`).join('')}</div>` : ''}
        </div>`)}
      </div>
      ${statGrid([
        { label: 'Ministries', value: String(ministries.length), sub: `${ministries.filter((m) => m.interim).length} interim` },
        { label: 'Pending proposals', value: String((ov.pendingProposals || []).length), sub: `${formatUsd(pendingCost)} requested`, accent: (ov.pendingProposals || []).length ? 'warn' : '' },
        { label: 'Planned ministry spending', value: fmtCompactUsd(totalPlanned), sub: '/ month', accent: 'gold' },
        { label: 'Security authorizations queued', value: String(secQueue.length), sub: 'exceptional chain only', accent: secQueue.length ? 'warn' : '' }
      ], 4)}
      ${secQueue.length ? sectionBlock('Exceptional security authorizations queued', `<div class="stack-sm">
        ${secQueue.map((q) => `<div class="ledger-row" style="padding:4px 0"><strong>${esc(q.incident?.title || q.incident?.label || q.incident?.type || q.incident?.id || 'Incident')}</strong> <span class="muted">· severity ${esc(String(q.incident?.severity ?? '—'))}</span></div>`).join('')}
        <div><button class="btn btn-sm btn-secondary" data-action="open-security">Open Security & Intelligence</button></div>
        ${noteLine('These items require exceptional constitutional authorization (president / special units) and are never decided through ordinary cabinet proposals.')}
      </div>`) : ''}
      ${sectionBlock('Ministry budget shares', `<div class="stack-sm">
        <p class="muted">Drag a share to reallocate the planned envelope; other ministries rebalance proportionally.</p>
        <div class="stack-sm">
          ${ministries.map((m) => `<div class="stack-sm" style="padding:6px 0;border-bottom:1px dashed var(--border)">
            ${ministryRow({ key: m.ministryId, label: m.ministryName || m.title || m.ministryId, share: m.budgetShare || 0, amount: fmtCompactUsd(m.plannedMonthly || 0) })}
            ${ministryMeta(m)}
          </div>`).join('')}
        </div>
      </div>`)}
      ${selected ? ministryDetail(ctx, st, ov, selected) : '<p class="muted">Select “Details” on a ministry to review its minister, priorities, candidates and decisions.</p>'}
    </div>`;
  },
  actions: {
    'open-security': () => ({ open: 'security' }),
    'select-ministry': (ctx, st, ds) => { st.selectedMinistry = ds.ministry; return null; },
    'select-proposal': (ctx, st, ds) => { st.selectedProposal = ds.proposal; return null; },
    'toggle-priority': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      const ov = getCabinetOverview(ctx.world, cid);
      const current = ov?.priorities || [];
      const p = ds.priority;
      const next = current.includes(p) ? current.filter((x) => x !== p) : [...current, p].slice(0, 4);
      return resultFeedback(setNationalPriorities(ctx.world, cid, next, ctx.month), 'Priorities updated.');
    },
    'decide-proposal': (ctx, st, ds) => {
      const payload = ds.option ? { optionId: ds.option } : {};
      const result = decideProposal(ctx.world, ds.proposal, ds.decision, payload, ctx.month);
      return resultFeedback(result, 'Proposal updated.');
    },
    'appoint-minister': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      return resultFeedback(appointMinister(ctx.world, cid, ds.ministry, Number(ds.candidate || 0), ctx.month), 'Minister appointed.');
    },
    'dismiss-minister': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      return resultFeedback(dismissMinister(ctx.world, cid, ds.ministry, ctx.month), 'Minister dismissed.');
    },
    'toggle-delegate': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      const next = ds.delegated !== '1';
      return resultFeedback(delegateMinistryAuthority(ctx.world, cid, ds.ministry, next, ctx.month), 'Delegation updated.');
    },
    'request-report': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      const res = requestMinistryReport(ctx.world, cid, ds.ministry, ctx.month);
      return resultFeedback(res, 'Ministry report commissioned.');
    },
    'overrule': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      return resultFeedback(overruleMinistryDecision(ctx.world, cid, ds.ministry, ds.decision, ctx.month), 'Decision overruled.');
    },
    'clear-limit': (ctx, st, ds) => {
      const cid = activeCountryId(ctx, st);
      return resultFeedback(setMinistrySpendingLimit(ctx.world, cid, ds.ministry, null, ctx.month), 'Spending limit cleared.');
    },
    'hold-meeting': (ctx, st) => {
      const cid = activeCountryId(ctx, st);
      const res = holdCabinetMeeting(ctx.world, cid, ctx.month);
      if (res?.existing) return { message: 'A cabinet meeting is already open. Decide its agenda items below.', kind: 'warn', toast: true };
      return resultFeedback(res, 'Cabinet meeting convened.');
    },
    'meeting-item': (ctx, st, ds) => {
      return resultFeedback(decideCabinetItem(ctx.world, ds.meeting, ds.item, ds.decision, ctx.month), 'Cabinet decision recorded.');
    }
  },
  inputs: {
    ministry(ctx, st, value, el) {
      const cid = activeCountryId(ctx, st);
      const ministryId = el.dataset.ministry;
      const pct = Math.round(Number(value) || 0);
      st._shareSent ||= {};
      if (st._shareSent[ministryId] === pct) return null;
      st._shareSent[ministryId] = pct;
      return resultFeedback(setCabinetBudgetShare(ctx.world, cid, ministryId, pct / 100, ctx.month), 'Budget share updated.');
    },
    spending(ctx, st, value, el) {
      const cid = activeCountryId(ctx, st);
      const ministryId = el.dataset.ministry;
      const pct = Math.round(Number(value) || 0);
      st._spendSent ||= {};
      if (st._spendSent[ministryId] === pct) return null;
      st._spendSent[ministryId] = pct;
      return resultFeedback(setMinistrySpendingLimit(ctx.world, cid, ministryId, pct, ctx.month), 'Spending limit updated.');
    }
  },
  changes: {
    ministryPriority(ctx, st, value, el) {
      const cid = activeCountryId(ctx, st);
      return resultFeedback(setMinistryPriority(ctx.world, cid, el.dataset.ministry, value, ctx.month), 'Priority updated.');
    }
  }
};

/* ------------------------------------------------------------------ */
/* Regional Management                                                 */
/* ------------------------------------------------------------------ */

function regionBudgetSlider(key, label, share) {
  const pct = Math.round((share || 0) * 100);
  return `<div class="slider-control">
    <div class="slider-head"><span>${esc(label)}</span><b data-slider-out="region-${esc(key)}">${pct}%</b></div>
    <input class="gs-slider" type="range" data-slider="regionBudget" data-region="${esc(key)}" data-out="region-${esc(key)}" data-suffix="%" min="0" max="100" step="1" value="${pct}">
  </div>`;
}

export const regionsWindow = {
  id: 'regions',
  title: 'Regional Management',
  subtitle: 'Territorial development, budget shares and regional projects',
  icon: 'infrastructure',
  size: 'wide',
  tabs: [
    { id: 'regions', label: 'Regions', icon: 'infrastructure' },
    { id: 'programs', label: 'Programmes', icon: 'projects' },
    { id: 'record', label: 'Record', icon: 'history' }
  ],
  defaultTab: 'regions',
  defaultState: () => ({ selectedRegion: null, form: { regionId: '', optionId: '', scale: 0.8, financingMethod: 'development-program' }, _budgetSent: {} }),
  headerTags(ctx, st) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return '';
    const ov = getRegionalOverview(ctx.world, cid);
    return ov ? `<span class="tag">${ov.regions?.length || 0} regions</span><span class="tag warn">${ov.activeRegionalProjects || 0} active projects</span>` : '';
  },
  render(ctx, st, params, tab) {
    const cid = activeCountryId(ctx, st);
    if (!cid) return emptyBox('infrastructure', 'No country selected', 'Start a campaign to manage regions.');
    const ov = getRegionalOverview(ctx.world, cid);
    if (!ov) return emptyBox('infrastructure', 'Regional data unavailable', 'No regions could be built for this country.');
    if (tab === 'record') return sectionBlock('Regional record', historyBlock(ov.history, 'Event', 20));
    const regions = ov.regions || [];
    const options = ov.options || [];
    const shares = ov.budgetShares || { capital: 0.45, secondary: 0.35, rural: 0.2 };
    const totalBudget = (ctx.country?.economy?.gdp || 0) * 0.012;

    const budgetBlock = sectionBlock('Territorial budget shares', `<div class="stack-sm">
      <div class="grid-3">
        ${regionBudgetSlider('capital', 'Capital', shares.capital)}
        ${regionBudgetSlider('secondary', 'Secondary cities', shares.secondary)}
        ${regionBudgetSlider('rural', 'Rural districts', shares.rural)}
      </div>
      <p class="muted">Shares are normalised to 100% by the budget office. Shifting funds toward rural districts affects approval and long-term regional convergence.</p>
    </div>`);

    const form = st.form || {};
    const selRegion = regions.find((r) => r.id === form.regionId) || regions.find((r) => r.id === st.selectedRegion) || regions[0];
    const selOption = options.find((o) => o.id === form.optionId) || options[0];
    const formBlock = sectionBlock('Launch a regional programme', `<div class="stack-sm">
      <div class="grid-2">
        <label class="menu-field"><span>Region</span>
          <select class="gs-input" data-change="regionForm" data-field="regionId">
            ${regions.map((r) => `<option value="${esc(r.id)}" ${selRegion && r.id === selRegion.id ? 'selected' : ''}>${esc(r.name)} (${esc(r.type)})</option>`).join('')}
          </select>
        </label>
        <label class="menu-field"><span>Programme</span>
          <select class="gs-input" data-change="regionForm" data-field="optionId">
            ${options.map((o) => `<option value="${esc(o.id)}" ${selOption && o.id === selOption.id ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
          </select>
        </label>
      </div>
      <label class="menu-field"><span>Scale</span>
        <select class="gs-input" data-change="regionForm" data-field="scale">
          ${[[0.6, 'Pilot (0.6×)'], [0.8, 'Standard (0.8×)'], [1.0, 'Full (1.0×)'], [1.3, 'Accelerated (1.3×)']].map(([v, l]) => `<option value="${v}" ${Number(form.scale || 0.8) === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
      </label>
      ${selOption ? `<p class="muted">${esc(selOption.description || '')}</p>` : ''}
      <div><button class="btn btn-primary btn-sm" data-action="launch-program">Submit programme for Cabinet</button></div>
      ${noteLine('Programmes are submitted as infrastructure proposals and stay pending until approved in Cabinet (or handled by a delegated minister). Delivery uses the existing national infrastructure pipeline.')}
    </div>`);

    const selected = regions.find((r) => r.id === st.selectedRegion) || selRegion;
    const regionRows = regions.map((r) => `<tr>
      <td><strong>${esc(r.name)}</strong><div class="muted">${esc(r.type)}</div></td>
      <td class="right mono">${esc(fmtPct(r.developmentLevel ?? 0, 1))}</td>
      <td class="right mono">${esc(fmtPct((r.budgetShare ?? 0) * 100, 0))}</td>
      <td class="right mono">${esc(String(r.activeProjects ?? 0))} / ${esc(String(r.totalProjects ?? 0))}</td>
      <td class="right mono">${esc(fmtPct(r.quality ?? 0, 0))}</td>
      <td class="right"><button class="btn btn-sm btn-secondary" data-action="select-region" data-region="${esc(r.id)}">Open</button></td>
    </tr>`).join('');

    const regionDetail = selected ? sectionBlock(`Region — ${selected.name}`, `<div class="stack-sm">
      <div class="grid-4">
        ${[['Development', selected.developmentLevel, '%'], ['Quality', selected.quality, '%'], ['Accessibility', selected.accessibility, '%'], ['Connectivity', selected.connectivity, '%']].map(([l, v, s]) => meterBlock({ label: l, value: fmtPct(v ?? 0, 0), pct: v ?? 0, cls: (v ?? 0) >= 60 ? 'good' : (v ?? 0) >= 40 ? 'mid' : 'bad' })).join('')}
      </div>
      <div class="grid-4">
        ${[['Capacity', selected.capacity, '%'], ['Condition', selected.condition, '%'], ['Damage', selected.damage, '%'], ['Active projects', selected.activeProjects, '']].map(([l, v, s]) => meterBlock({ label: l, value: s ? fmtPct(v ?? 0, 0) : String(v ?? 0), pct: v ?? 0, cls: (l === 'Damage' ? (v ?? 0) < 25 : (v ?? 0) >= 60) ? 'good' : 'mid' })).join('')}
      </div>
      <p class="muted">Budget share ${esc(fmtPct((selected.budgetShare ?? 0) * 100, 0))} · ${esc(String(selected.totalProjects ?? 0))} total infrastructure projects recorded.</p>
    </div>`) : '';

    const main = tab === 'programs' ? `<div class="stack-md">${formBlock}${sectionBlock('Active regional programmes', (ov.programs || []).length ? (ov.programs || []).map((p) => `<div class="ledger-row" style="padding:4px 0"><strong>${esc(p.name || p.label || p.programId || 'Programme')}</strong> <span class="muted">· ${esc(p.regionName || p.regionId || '')} · started ${esc(formatMonth(p.startedMonth))}${p.monthsRemaining != null ? ` · ${esc(String(p.monthsRemaining))} mo left` : ''}</span></div>`).join('') : '<p class="muted">No active regional programmes.</p>')}</div>`
      : `<div class="stack-md">
        ${budgetBlock}
        <div class="grid-2" style="display:grid;grid-template-columns:1.4fr 1fr;gap:14px">
          ${sectionBlock('Regions', dataTable(['Region', 'Development', 'Budget', 'Projects', 'Quality', ''], regions.map((r) => `<tr>
            <td><strong>${esc(r.name)}</strong><div class="muted">${esc(r.type)}</div></td>
            <td class="right mono">${esc(fmtPct(r.developmentLevel ?? 0, 1))}</td>
            <td class="right mono">${esc(fmtPct((r.budgetShare ?? 0) * 100, 0))}</td>
            <td class="right mono">${esc(String(r.activeProjects ?? 0))} / ${esc(String(r.totalProjects ?? 0))}</td>
            <td class="right mono">${esc(fmtPct(r.quality ?? 0, 0))}</td>
            <td class="right"><button class="btn btn-sm btn-secondary" data-action="select-region" data-region="${esc(r.id)}">Open</button></td>
          </tr>`)))}
          ${regionDetail}
        </div>
        ${formBlock}
        ${noteLine(ov.note || '')}
      </div>`;

    return main;
  },
  actions: {
    'select-region': (ctx, st, ds) => { st.selectedRegion = ds.region; return null; },
    'launch-program': (ctx, st) => {
      const cid = activeCountryId(ctx, st);
      const f = st.form || {};
      const res = launchRegionalProgram(ctx.world, cid, {
        regionId: f.regionId || st.selectedRegion || undefined,
        optionId: f.optionId || undefined,
        scale: Number(f.scale) || 0.8,
        financingMethod: f.financingMethod || 'development-program'
      }, ctx.month);
      const fb = resultFeedback(res, 'Regional programme submitted.');
      if (res?.ok && res.proposal && res.proposal.status === 'pending') fb.message += ' Review it in Cabinet → Proposals.';
      return fb;
    }
  },
  inputs: {
    regionBudget(ctx, st, value, el) {
      const cid = activeCountryId(ctx, st);
      const key = el.dataset.region;
      const pct = Math.round(Number(value) || 0);
      st._budgetSent ||= {};
      if (st._budgetSent[key] === pct) return null;
      st._budgetSent[key] = pct;
      const ov = getRegionalOverview(ctx.world, cid);
      const cur = ov?.budgetShares || { capital: 0.45, secondary: 0.35, rural: 0.2 };
      const next = { ...cur, [key]: pct / 100 };
      return resultFeedback(setRegionalBudget(ctx.world, cid, next, ctx.month), 'Regional budget updated.');
    }
  },
  changes: {
    regionForm(ctx, st, value, el) {
      st.form ||= { regionId: '', optionId: '', scale: 0.8, financingMethod: 'development-program' };
      st.form[el.dataset.field] = el.dataset.field === 'scale' ? Number(value) : value;
      return null;
    }
  }
};
