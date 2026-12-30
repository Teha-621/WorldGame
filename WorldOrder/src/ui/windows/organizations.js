/**
 * International Organizations window — memberships, assessed contributions,
 * ballots, invitations, meetings and founding custom organizations. Every
 * value comes from statecraft.js; actions cost votes, treasury or relations
 * and never bypass the simulated voting rules.
 */

import { esc, fmtCompactUsd, fmtScore } from '../format.js?v=35';
import {
  dataTable, emptyBox, ledgerRow, ledgerList, noteLine, sectionBlock, statGrid, tag
} from '../components.js?v=35';
import { formatMonth } from './helpers.js?v=38';
import {
  resultFeedback, activeCountryId, listCountries, countryName, formatUsd, formatUsdBn,
  statusTag, historyBlock, meterRow, note, safeArray
} from './statecraft-common.js?v=36';
import {
  getOrganizationOverview, respondOrganizationInvitation, applyToOrganization,
  inviteToOrganization, payOrganizationArrears, proposeOrganizationVote,
  castOrganizationVote, holdOrganizationMeeting, foundOrganization
} from '../../statecraft.js?v=3';
import { ORG_TYPES } from '../../statecraft-data.js?v=1';

const ROLE_LABEL = { member: 'Member', partner: 'Partner', observer: 'Observer', none: 'No relationship' };
const RULE_LABEL = { majority: 'Majority', weighted: 'Weighted voting', consensus: 'Consensus' };

function roleLabel(status) {
  return ROLE_LABEL[status] || status || 'None';
}

function roleTag(status) {
  const cls = status === 'member' ? 'ok' : status === 'partner' ? 'gold' : '';
  return tag(roleLabel(status), cls);
}

function decisionRuleLabel(org) {
  const base = RULE_LABEL[org.decisionRule] || org.decisionRule || 'Majority';
  const pct = Math.round((Number(org.votingThreshold) || 0.5) * 1000) / 10;
  return `${base} — ${pct}% threshold`;
}

function orgForm(st) {
  st.form ||= {
    name: '', abbreviation: '', type: 'political', objectives: '', structure: '',
    membershipRequirements: '', decisionRule: 'majority', votingThreshold: '0.5',
    feePctGdp: '0.002', headquarters: ''
  };
  return st.form;
}

function motionState(st) {
  st.motionForm ||= { motion: 'statement', targetCountryId: '', title: '', description: '' };
  return st.motionForm;
}

function orgListHtml(ov, selectedId) {
  if (!ov.organizations.length) return '<p class="muted">No organizations available.</p>';
  return `<div class="stack-sm">${ov.organizations.map((o) => {
    const active = o.id === selectedId;
    const fee = o.myFeeMonthlyUsd > 0 ? ` · ${formatUsd(o.myFeeMonthlyUsd)}/mo` : '';
    const ballots = o.openVotes.length ? ` · ${o.openVotes.length} open ballot(s)` : '';
    return `<button class="option-card ${active ? 'active' : ''}" style="text-align:left;width:100%" data-action="select-org" data-org="${esc(o.id)}">
      <strong>${esc(o.name)}${o.abbreviation ? ` <span class="muted">(${esc(o.abbreviation)})</span>` : ''}</strong>
      <span>${esc(o.typeLabel || '')} · ${esc(String(o.memberCount))} member(s) · ${esc(roleLabel(o.myStatus))}${esc(fee)}${esc(ballots)}</span>
    </button>`;
  }).join('')}</div>`;
}

function voteCard(ctx, vote, orgId, cid, orgLabel = '') {
  const t = vote.tally || {};
  const voted = Number.isFinite(Number(t.votedCount)) ? Number(t.votedCount) : 0;
  const eligible = Number.isFinite(Number(t.eligibleCount)) ? Number(t.eligibleCount) : 0;
  const yesPct = Number.isFinite(Number(t.yesPct)) ? Number(t.yesPct) : 0;
  const target = vote.targetName || (vote.targetCountryId ? countryName(ctx, vote.targetCountryId) : '');
  const sponsor = vote.sponsorName || (vote.sponsorId ? countryName(ctx, vote.sponsorId) : '');
  const applicant = vote.applicantName || (vote.applicantId ? countryName(ctx, vote.applicantId) : '');
  const canVote = Boolean(vote.canVote);
  const targetsMe = vote.type !== 'admission' && vote.targetCountryId && String(vote.targetCountryId) === String(cid);
  const ownAdmission = vote.type === 'admission' && String(vote.applicantId) === String(cid);
  const motionLabel = vote.motion === 'condemn' ? 'Condemnation' : vote.motion === 'endorse' ? 'Endorsement' : vote.motion === 'statement' ? 'Statement' : null;
  const context = vote.type === 'admission'
    ? `Applicant: ${applicant || '—'}${sponsor ? ` · sponsored by ${sponsor}` : ''}`
    : `${target ? `Target: ${target} · ` : ''}${sponsor ? `Tabled by ${sponsor}` : 'Open ballot'}`;
  return `<div class="reform-card" style="padding:10px 12px">
    <div class="stack-sm">
      <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        <strong>${esc(vote.title)}</strong>
        ${orgLabel ? `<span class="tag">${esc(orgLabel)}</span>` : ''}
        ${statusTag(vote.status || 'open')}
        ${motionLabel ? `<span class="tag">${esc(motionLabel)}</span>` : ''}
        ${vote.type === 'admission' ? '<span class="tag">Admission</span>' : ''}
        <span class="tag ${t.weighted ? 'gold' : ''}">${esc(t.weighted ? 'Weighted voting' : 'One member, one vote')}</span>
        <span class="tag">Threshold ${esc(String(t.thresholdPct ?? '—'))}%</span>
        ${targetsMe ? '<span class="tag warn">Targets your country</span>' : ''}
        ${ownAdmission ? '<span class="tag">Your application</span>' : ''}
      </div>
      ${vote.description ? `<div class="muted">${esc(vote.description)}</div>` : ''}
      <div class="muted">${esc(context)} · closes ${esc(formatMonth(vote.deadlineMonth))}</div>
      ${meterRow('Support', yesPct)}
      <div class="row wrap" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <span class="muted">Voted ${esc(String(voted))} of ${esc(String(eligible))} eligible · yes ${esc(fmtScore(yesPct, 1))}%${t.totalWeight != null ? ` · total weight ${esc(fmtScore(t.totalWeight, 1))}` : ''}</span>
        ${vote.myVote ? `<span class="tag ok">Your vote: ${esc(String(vote.myVote))}</span>` : canVote ? `
          <button class="btn btn-sm btn-primary" data-action="cast-vote" data-org="${esc(orgId)}" data-vote="${esc(vote.id)}" data-choice="yes">Yes</button>
          <button class="btn btn-sm btn-danger" data-action="cast-vote" data-org="${esc(orgId)}" data-vote="${esc(vote.id)}" data-choice="no">No</button>
          <button class="btn btn-sm btn-secondary" data-action="cast-vote" data-org="${esc(orgId)}" data-vote="${esc(vote.id)}" data-choice="abstain">Abstain</button>` : `<span class="muted">${ownAdmission ? 'An applicant does not vote on its own admission.' : 'Voting is limited to eligible member governments with voting rights.'}</span>`}
      </div>
    </div>
  </div>`;
}

function orgDetail(ctx, st, ov, org) {
  const cid = ov.countryId;
  const members = safeArray(org.members);
  const partners = safeArray(org.partners);
  const observers = safeArray(org.observers);
  const openVotes = safeArray(org.openVotes);
  const resolved = safeArray(org.resolvedVotes);
  const applications = safeArray(org.applications);
  const invitations = safeArray(org.invitations);
  const meetings = safeArray(org.meetings);
  const decisions = safeArray(org.decisions);
  const ledger = safeArray(org.ledger);
  const motionForm = motionState(st);
  const countries = listCountries(ctx).filter((c) => c.id !== cid);
  const otherCountries = listCountries(ctx).filter((c) => c.id !== cid && c.id !== (st.inviteeId || ''));

  const identityRows = [
    ['Type', esc(org.typeLabel || org.type || '—')],
    ['Founded', `${esc(formatMonth(org.foundedMonth))}${org.founderName ? ` by ${esc(org.founderName)}` : ''}${org.custom ? ' <span class="tag gold">Custom</span>' : ''}`],
    ['Headquarters', esc(org.headquarters || '—')],
    ['Leadership', esc(org.leadership || '—')],
    ['Decision rule', esc(decisionRuleLabel(org))],
    ['Assessed contribution', `${esc(String(org.feePctGdp ?? 0))}% of GDP${org.myFeeMonthlyUsd ? ` · your share ${esc(formatUsd(org.myFeeMonthlyUsd))}/mo` : ''}`],
    ['Common budget', `${esc(fmtScore(org.commonBudgetUsdBn ?? 0, 2))}B · cohesion ${esc(fmtScore(org.cohesion ?? 0, 0))}/100`],
    ['Last / next meeting', `${esc(org.lastMeetingMonth ? formatMonth(org.lastMeetingMonth) : '—')} / ${esc(org.nextMeetingMonth ? formatMonth(org.nextMeetingMonth) : '—')}`]
  ];

  const membershipBox = `<div class="stack-sm">
    <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
      ${roleTag(org.myStatus)}
      ${org.myStatus === 'member' ? `<span class="tag ${org.myVotingRights ? 'ok' : 'danger'}">Voting rights: ${org.myVotingRights ? 'active' : 'suspended'}</span><span class="tag ${org.myArrearsMonths ? 'danger' : 'ok'}">${org.myArrearsMonths ? `${esc(String(org.myArrearsMonths))} month(s) in arrears` : 'Contributions current'}</span>` : ''}
      ${org.myStatus === 'member' ? `<span class="tag">${esc(formatUsd(org.myFeeMonthlyUsd))}/month assessed</span>` : ''}
    </div>
    ${org.myStatus === 'member' && (org.myArrearsMonths > 0 || !org.myVotingRights) ? `<div><button class="btn btn-sm btn-primary" data-action="pay-arrears" data-org="${esc(org.id)}">Pay arrears & restore voting rights</button></div>` : ''}
    ${org.pendingInvitation ? `<div class="reform-card" style="padding:8px 10px"><div class="stack-sm"><div>You have a <strong>pending invitation</strong> to apply from ${esc(countryName(ctx, org.pendingInvitation.inviterId))} <span class="muted">(${esc(formatMonth(org.pendingInvitation.createdMonth))})</span></div><div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-sm btn-primary" data-action="respond-invitation" data-inv="${esc(org.pendingInvitation.id)}" data-accept="1">Accept & apply</button><button class="btn btn-sm btn-secondary" data-action="respond-invitation" data-inv="${esc(org.pendingInvitation.id)}" data-accept="0">Decline</button></div><div class="muted">Accepting starts a membership application; existing members then vote.</div></div></div>` : ''}
    ${org.pendingApplication ? `<div class="reform-card" style="padding:8px 10px"><div class="stack-sm"><div><strong>Application pending</strong> — submitted ${esc(formatMonth(org.pendingApplication.submittedMonth))}. Members vote until the ballot closes; you will be admitted if it passes.</div>${(() => { const v = openVotes.find((x) => x.id === org.pendingApplication.voteId); return v ? voteCard(ctx, v, org.id, cid) : ''; })()}</div></div>` : ''}
    ${org.canApply ? `<div><button class="btn btn-sm btn-primary" data-action="apply-org" data-org="${esc(org.id)}">Apply for membership</button><span class="muted"> — submits an application that members vote on.</span></div>` : ''}
    ${org.myStatus === 'none' && !org.pendingApplication && !org.pendingInvitation ? `<div class="muted">Apply to start a membership ballot, or ask a member government to invite you. Partner and observer statuses are set by the organization record.</div>` : ''}
    ${org.myStatus !== 'member' ? `<div class="muted">Only member governments can table motions, invite applicants, vote or request meetings.</div>` : ''}
    ${org.myStatus === 'member' ? `
      <div class="row wrap" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button class="btn btn-sm btn-secondary" data-action="hold-meeting" data-org="${esc(org.id)}">Request plenary meeting</button>
        ${!org.myVotingRights ? '<span class="muted">Voting rights suspended — settle arrears to table motions or vote.</span>' : ''}
      </div>` : ''}
    ${org.canInvite ? `<div class="grid-2" style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end">
      <label class="menu-field"><span>Invite another country to apply</span><select class="gs-input" data-change="inviteField">${countries.map((c) => `<option value="${esc(c.id)}" ${c.id === (st.inviteeId || '') ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <button class="btn btn-sm btn-secondary" data-action="invite-country" data-org="${esc(org.id)}">Send invitation</button>
    </div>
    <div class="muted">Invited governments decide themselves; an accepted invitation still goes to a membership vote.</div>` : ''}
    ${org.canPropose ? `<div class="stack-sm">
      <strong>Table a motion</strong>
      <div class="grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <label class="menu-field"><span>Motion</span><select class="gs-input" data-change="motionField" data-field="motion">
          <option value="statement" ${motionForm.motion === 'statement' ? 'selected' : ''}>Statement</option>
          <option value="endorse" ${motionForm.motion === 'endorse' ? 'selected' : ''}>Endorse a country</option>
          <option value="condemn" ${motionForm.motion === 'condemn' ? 'selected' : ''}>Condemn a country</option>
        </select></label>
        <label class="menu-field"><span>Target country (for endorse / condemn)</span><select class="gs-input" data-change="motionField" data-field="targetCountryId">
          <option value="">— none —</option>
          ${countries.map((c) => `<option value="${esc(c.id)}" ${c.id === (motionForm.targetCountryId || '') ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
        </select></label>
      </div>
      <label class="menu-field"><span>Title (optional)</span><input class="gs-input" type="text" maxlength="120" placeholder="Resolution title" value="${esc(motionForm.title || '')}" data-change="motionField" data-field="title"></label>
      <label class="menu-field"><span>Description</span><input class="gs-input" type="text" maxlength="300" placeholder="What the organization is asked to say or do" value="${esc(motionForm.description || '')}" data-change="motionField" data-field="description"></label>
      <div><button class="btn btn-sm btn-primary" data-action="propose-motion" data-org="${esc(org.id)}">Table motion</button><span class="muted"> — opens a binding ballot; passed condemnations damage the target's reputation and relations with supporters.</span></div>
    </div>` : ''}
    ${noteLine('Assessed contributions are modelled planning rates, not billed amounts: monthly dues are charged through the treasury while a member; arrears suspend voting rights until paid. Seat weight under weighted voting follows the organization record.')}
  </div>`;

  const openVotesBlock = openVotes.length
    ? openVotes.map((v) => voteCard(ctx, v, org.id, cid)).join('')
    : '<p class="muted">No open ballots in this organization.</p>';

  const memberRows = members.map((m) => `<tr>
    <td><strong>${esc(m.name || countryName(ctx, m.id))}</strong>${String(m.id) === String(cid) ? ' <span class="tag gold">You</span>' : ''}</td>
    <td>${statusTag(m.status || 'member')}</td>
    <td>${m.votingRights === false ? '<span class="tag danger">Suspended</span>' : '<span class="tag ok">Active</span>'}</td>
    <td class="mono right">${esc(String(m.arrearsMonths || 0))} mo</td>
  </tr>`);
  const inviteeRows = invitations.map((inv) => `<tr>
    <td>${esc(countryName(ctx, inv.inviteeId))}</td>
    <td>${esc(countryName(ctx, inv.inviterId))}</td>
    <td class="mono">${esc(formatMonth(inv.createdMonth))}</td>
    <td>${statusTag(inv.status)}${inv.note ? `<div class="muted">${esc(inv.note)}</div>` : ''}</td>
    <td>${inv.status === 'pending' && String(inv.inviteeId) === String(cid) ? `<button class="btn btn-sm btn-primary" data-action="respond-invitation" data-inv="${esc(inv.id)}" data-accept="1">Accept</button> <button class="btn btn-sm btn-secondary" data-action="respond-invitation" data-inv="${esc(inv.id)}" data-accept="0">Decline</button>` : ''}</td>
  </tr>`);
  const applicationRows = applications.map((app) => `<tr>
    <td>${esc(countryName(ctx, app.countryId))}</td>
    <td class="mono">${esc(formatMonth(app.submittedMonth))}</td>
    <td>${app.sponsorCountryId ? esc(countryName(ctx, app.sponsorCountryId)) : '—'}</td>
    <td>${statusTag(app.status)}${app.note ? `<div class="muted">${esc(app.note)}</div>` : ''}</td>
  </tr>`);
  const resolvedRows = resolved.map((v) => `<tr>
    <td><strong>${esc(v.title)}</strong><div class="muted">${esc(v.description || '')}</div></td>
    <td>${statusTag(v.result || v.status)}</td>
    <td class="mono right">${esc(fmtScore(v.yesPct ?? v.tally?.yesPct ?? 0, 1))}%</td>
    <td class="mono">${esc(formatMonth(v.resolvedMonth))}</td>
  </tr>`);
  const meetingRows = meetings.map((m) => `<tr>
    <td><strong>${esc(m.title || 'Plenary meeting')}</strong><div class="muted">${esc(m.summary || '')}</div></td>
    <td class="mono">${esc(formatMonth(m.month))}</td>
    <td class="mono right">${esc(String(m.attendancePct ?? '—'))}%</td>
    <td>${safeArray(m.agenda).map((a) => `<div class="muted">• ${esc(a)}</div>`).join('') || '—'}${safeArray(m.decisions).length ? safeArray(m.decisions).map((d) => `<div>${esc(d)}</div>`).join('') : ''}</td>
  </tr>`);
  const decisionRows = decisions.map((d) => `<tr>
    <td class="mono">${esc(formatMonth(d.month))}</td>
    <td>${esc(d.type === 'admission' ? 'Admission' : d.motion ? d.motion : 'Resolution')}</td>
    <td><strong>${esc(d.title)}</strong><div class="muted">${esc(d.detail || '')}</div></td>
    <td>${statusTag(d.result || d.status)}</td>
  </tr>`);
  const ledgerRows = ledger.map((l) => `<tr>
    <td class="mono">${esc(formatMonth(l.month))}</td>
    <td>${esc(l.countryName || countryName(ctx, l.countryId))}</td>
    <td class="mono right">${esc(formatUsd(l.assessedUsd || 0))}</td>
    <td class="mono right">${esc(formatUsd(l.amountUsd || 0))}</td>
    <td class="mono right">${esc(formatUsd(l.shortfallUsd || 0))}</td>
    <td class="muted">${esc(l.note || '')}</td>
  </tr>`);

  const partnerObserverList = [
    partners.length ? `<div><strong>Partners</strong> <span class="muted">${partners.map((p) => esc(p.name || countryName(ctx, p.id))).join(', ')}</span></div>` : '',
    observers.length ? `<div><strong>Observers</strong> <span class="muted">${observers.map((p) => esc(p.name || countryName(ctx, p.id))).join(', ')}</span></div>` : ''
  ].join('');

  return `<div class="stack-md">
    ${sectionBlock(`${org.name}${org.abbreviation ? ` (${org.abbreviation})` : ''}`, `<div class="stack-sm">
      <div class="ledger-list">${identityRows.map(([k, v]) => ledgerRow(k, v)).join('')}</div>
      ${org.objectives ? `<div><strong>Objectives</strong><div class="muted">${esc(org.objectives)}</div></div>` : ''}
      ${org.structure ? `<div><strong>Structure</strong><div class="muted">${esc(org.structure)}</div></div>` : ''}
      ${org.membershipRequirements ? `<div><strong>Membership requirements</strong><div class="muted">${esc(org.membershipRequirements)}</div></div>` : ''}
      <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
        ${org.economic ? '<span class="tag">Economic cooperation</span>' : ''}
        ${org.currencyUnion ? '<span class="tag gold">Currency union</span>' : ''}
        ${org.custom ? '<span class="tag gold">Founded in simulation</span>' : '<span class="tag">2025 baseline membership</span>'}
      </div>
    </div>`, { iconName: 'organizations', meta: `${org.memberCount} members` })}
    ${sectionBlock('Your government & participation', membershipBox, { iconName: 'flag', meta: roleLabel(org.myStatus) })}
    ${sectionBlock('Open ballots', openVotesBlock, { iconName: 'scale', meta: `${openVotes.length} open` })}
    ${invitations.length ? sectionBlock('Invitations', dataTable(['Invitee', 'Invited by', 'Sent', 'Status', ''], inviteeRows), { iconName: 'inbox' }) : ''}
    ${applications.length ? sectionBlock('Pending applications', dataTable(['Applicant', 'Submitted', 'Sponsor', 'Status'], applicationRows), { iconName: 'inbox', meta: `${applications.length} pending` }) : ''}
    ${sectionBlock('Member governments', dataTable(['Country', 'Status', 'Voting rights', { label: 'Arrears', right: true }], memberRows) + (partnerObserverList ? `<div class="stack-sm" style="margin-top:8px">${partnerObserverList}</div>` : ''), { iconName: 'parliament', meta: `${members.length} member(s)` })}
    ${resolved.length ? sectionBlock('Recent resolved ballots', dataTable(['Ballot', 'Result', { label: 'Support', right: true }, 'Resolved'], resolvedRows), { iconName: 'policy' }) : ''}
    ${decisions.length ? sectionBlock('Decisions', dataTable(['Month', 'Type', 'Decision', 'Result'], decisionRows), { iconName: 'history' }) : ''}
    ${meetings.length ? sectionBlock('Meetings', dataTable(['Meeting', 'Month', { label: 'Attendance', right: true }, 'Agenda & decisions'], meetingRows), { iconName: 'calendar' }) : ''}
    ${ledger.length ? sectionBlock('Contribution ledger', dataTable(['Month', 'Country', { label: 'Assessed', right: true }, { label: 'Paid', right: true }, { label: 'Financed', right: true }, 'Note'], ledgerRows), { iconName: 'treasury' }) : ''}
    ${sectionBlock('Organization record', historyBlock(org.history, 'Detail', 12), { iconName: 'history' })}
  </div>`;
}

function overviewTab(ctx, st, ov) {
  const orgs = ov.organizations;
  if (!orgs.length) return emptyBox('organizations', 'No organizations', 'No international organizations are recorded for this world.');
  if (!st.orgId || !orgs.some((o) => o.id === st.orgId)) st.orgId = orgs[0].id;
  const selected = orgs.find((o) => o.id === st.orgId);
  const invitationsBlock = ov.offerings.length ? sectionBlock('Pending invitations & applications', `<div class="stack-sm">${ov.offerings.map((item) => {
    if (item.kind === 'invitation') {
      const inv = item.invitation;
      return `<div class="reform-card" style="padding:8px 10px"><div class="row wrap" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:space-between">
        <div><strong>${esc(item.orgName)}</strong> — invitation from ${esc(countryName(ctx, inv.inviterId))} <span class="muted">· ${esc(formatMonth(inv.createdMonth))}</span>${inv.note ? `<div class="muted">${esc(inv.note)}</div>` : ''}</div>
        <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-sm btn-primary" data-action="respond-invitation" data-inv="${esc(inv.id)}" data-accept="1">Accept & apply</button>
          <button class="btn btn-sm btn-secondary" data-action="respond-invitation" data-inv="${esc(inv.id)}" data-accept="0">Decline</button>
          <button class="btn btn-sm btn-ghost" data-action="select-org" data-org="${esc(item.orgId)}">View</button>
        </div>
      </div></div>`;
    }
    const app = item.application;
    return `<div class="reform-card" style="padding:8px 10px"><div class="row wrap" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:space-between">
      <div><strong>${esc(item.orgName)}</strong> — application pending since ${esc(formatMonth(app.submittedMonth))} <span class="tag warn">Awaiting member vote</span></div>
      <button class="btn btn-sm btn-ghost" data-action="select-org" data-org="${esc(item.orgId)}">View ballot</button>
    </div></div>`;
  }).join('')}</div>`, { iconName: 'inbox', meta: `${ov.offerings.length} item(s)` }) : '';
  return `<div class="stack-md">
    ${invitationsBlock}
    <div class="split-main-side">
      <div>${orgDetail(ctx, st, ov, selected)}</div>
      <div class="stack-md">
        ${sectionBlock('Organizations', `${orgListHtml(ov, selected.id)}<div class="muted" style="margin-top:8px">${esc(ov.note || '')}</div>`, { iconName: 'organizations', meta: `${orgs.length}` })}
      </div>
    </div>
  </div>`;
}

function votesTab(ctx, st, ov) {
  const all = [];
  for (const org of ov.organizations) {
    for (const vote of safeArray(org.openVotes)) all.push({ ...vote, _orgId: org.id, _orgName: org.name, _abbr: org.abbreviation });
  }
  all.sort((a, b) => Number(Boolean(b.canVote)) - Number(Boolean(a.canVote)));
  const canVote = all.filter((v) => v.canVote).length;
  const cardList = all.length
    ? all.map((v) => voteCard(ctx, v, v._orgId, ov.countryId, v._abbr || v._orgName)).join('')
    : '<p class="muted">There are no open organizational ballots.</p>';
  const resolved = [];
  for (const org of ov.organizations) {
    for (const vote of safeArray(org.resolvedVotes)) resolved.push({ ...vote, _orgName: org.name });
  }
  resolved.sort((a, b) => String(b.resolvedMonth || '').localeCompare(String(a.resolvedMonth || '')));
  const resolvedRows = resolved.slice(0, 15).map((v) => `<tr>
    <td>${esc(v._orgName)}</td>
    <td><strong>${esc(v.title)}</strong><div class="muted">${esc(v.description || '')}</div></td>
    <td>${statusTag(v.result || v.status)}</td>
    <td class="mono right">${esc(fmtScore(v.yesPct ?? v.tally?.yesPct ?? 0, 1))}%</td>
    <td class="mono">${esc(formatMonth(v.resolvedMonth))}</td>
  </tr>`);
  return `<div class="stack-md">
    ${sectionBlock('Open ballots across your organizations', `<div class="stack-sm">
      <div class="muted">${esc(String(canVote))} ballot(s) await your vote; ${esc(String(all.length - canVote))} open ballot(s) where your government is not eligible or has already voted.</div>
      <div class="stack-sm">${cardList}</div>
      ${noteLine('Only member governments with voting rights may vote. Casting a vote is final for the ballot; admission votes can change membership and relations, condemnations damage the target, and endorsements improve standing.')}
    </div>`, { iconName: 'scale', meta: `${all.length} open` })}
    ${resolved.length ? sectionBlock('Recently resolved ballots', dataTable(['Organization', 'Ballot', 'Result', { label: 'Support', right: true }, 'Resolved'], resolvedRows), { iconName: 'history', meta: `${resolved.length} resolved` }) : ''}
  </div>`;
}

function createTab(ctx, st, ov) {
  const form = orgForm(st);
  const typeOptions = ORG_TYPES.map((t) => `<option value="${esc(t.id)}" ${t.id === form.type ? 'selected' : ''}>${esc(t.label)}</option>`).join('');
  const ruleOptions = [['majority', 'Majority'], ['weighted', 'Weighted voting'], ['consensus', 'Consensus']].map(([v, l]) => `<option value="${esc(v)}" ${v === form.decisionRule ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const thresholdOptions = [['0.5', '50%'], ['0.55', '55%'], ['0.6', '60%'], ['0.75', '75%'], ['0.9', '90%']].map(([v, l]) => `<option value="${esc(v)}" ${String(form.votingThreshold) === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
  return `<div class="stack-md">
    ${sectionBlock('Found a new international organization', `<div class="stack-sm">
      <div class="grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <label class="menu-field"><span>Name</span><input class="gs-input" type="text" maxlength="90" placeholder="e.g. Regional Energy Compact" value="${esc(form.name || '')}" data-change="formField" data-field="name"></label>
        <label class="menu-field"><span>Abbreviation</span><input class="gs-input" type="text" maxlength="10" placeholder="e.g. REC" value="${esc(form.abbreviation || '')}" data-change="formField" data-field="abbreviation"></label>
        <label class="menu-field"><span>Type</span><select class="gs-input" data-change="formField" data-field="type">${typeOptions}</select></label>
        <label class="menu-field"><span>Headquarters</span><input class="gs-input" type="text" maxlength="80" placeholder="${esc(countryName(ctx, ov.countryId))}" value="${esc(form.headquarters || '')}" data-change="formField" data-field="headquarters"></label>
        <label class="menu-field"><span>Decision rule</span><select class="gs-input" data-change="formField" data-field="decisionRule">${ruleOptions}</select></label>
        <label class="menu-field"><span>Voting threshold</span><select class="gs-input" data-change="formField" data-field="votingThreshold">${thresholdOptions}</select></label>
        <label class="menu-field"><span>Assessed contribution (% of GDP, max 0.05)</span><input class="gs-input" type="number" min="0" max="0.05" step="0.001" value="${esc(form.feePctGdp ?? '0.002')}" data-change="formField" data-field="feePctGdp"></label>
      </div>
      <label class="menu-field"><span>Objectives</span><textarea class="gs-input" rows="2" maxlength="400" data-change="formField" data-field="objectives">${esc(form.objectives || '')}</textarea></label>
      <label class="menu-field"><span>Structure</span><textarea class="gs-input" rows="2" maxlength="300" data-change="formField" data-field="structure">${esc(form.structure || '')}</textarea></label>
      <label class="menu-field"><span>Membership requirements</span><input class="gs-input" type="text" maxlength="240" value="${esc(form.membershipRequirements || '')}" data-change="formField" data-field="membershipRequirements"></label>
      <div><button class="btn btn-primary" data-action="create-org">Found organization</button></div>
      ${noteLine('Founding is recorded in the simulation: your country becomes the first member and pays assessed contributions at the chosen rate. Other governments may be invited; invitations and admissions run through the same votes, fees and meetings as seeded organizations. Contribution rates are modelled planning assumptions, not real-world obligations.')}
    </div>`, { iconName: 'plus', meta: 'custom organization' })}
    ${ov.organizations.filter((o) => o.custom).length ? sectionBlock('Organizations founded in this campaign', `<div class="stack-sm">${ov.organizations.filter((o) => o.custom).map((o) => `<div class="ledger-row" style="display:flex;justify-content:space-between;gap:8px;align-items:center">
      <div><strong>${esc(o.name)}</strong> <span class="muted">· ${esc(o.typeLabel || '')} · ${esc(String(o.memberCount))} member(s) · founded ${esc(formatMonth(o.foundedMonth))}</span></div>
      <button class="btn btn-sm btn-secondary" data-action="select-org" data-org="${esc(o.id)}">Manage</button>
    </div>`).join('')}</div>`, { iconName: 'organizations' }) : ''}
  </div>`;
}

export const organizationsWindow = {
  id: 'organizations',
  title: 'International Organizations',
  subtitle: 'Memberships, assessed contributions, ballots, invitations and new organizations',
  icon: 'organizations',
  size: 'wide',
  tabs: [
    { id: 'organizations', label: 'Organizations' },
    { id: 'votes', label: 'Open ballots' },
    { id: 'create', label: 'Found new' }
  ],
  defaultTab: 'organizations',
  defaultState() {
    return { orgId: null, inviteeId: '', form: null, motionForm: null };
  },
  headerTags(ctx, st) {
    const cid = activeCountryId(ctx, st);
    const ov = getOrganizationOverview(ctx.world, cid);
    if (!ov) return '';
    const t = ov.totals || {};
    return `<span class="tag gold">${esc(String(t.memberships ?? 0))} membership(s)</span><span class="tag ${t.openVotes ? 'warn' : ''}">${esc(String(t.openVotes ?? 0))} open ballot(s)</span>`;
  },
  render(ctx, st, params, tab) {
    const cid = activeCountryId(ctx, st);
    const ov = getOrganizationOverview(ctx.world, cid);
    if (!ov) return emptyBox('organizations', 'No organization data', 'Select a country in an active campaign to review international organizations.');
    const t = ov.totals || {};
    const header = statGrid([
      { label: 'Organizations', value: String(t.organizations ?? ov.organizations.length), sub: `${t.memberships ?? 0} member · ${t.partnerships ?? 0} partner · ${t.observer ?? 0} observer` },
      { label: 'Your assessed contributions', value: `${formatUsd(t.monthlyFeesUsd ?? 0)}/mo`, sub: `${formatUsd((t.monthlyFeesUsd ?? 0) * 12)}/yr modelled`, accent: (t.monthlyFeesUsd ?? 0) > 0 ? 'gold' : '' },
      { label: 'Open ballots', value: String(t.openVotes ?? 0), sub: 'across all organizations', accent: (t.openVotes ?? 0) ? 'warn' : '' },
      { label: 'Invitations awaiting you', value: String(ov.offerings.filter((o) => o.kind === 'invitation').length), sub: `${ov.offerings.filter((o) => o.kind === 'application').length} application(s) pending`, accent: ov.offerings.length ? 'warn' : '' }
    ], 4);
    if (tab === 'votes') return `<div class="stack-md">${header}${votesTab(ctx, st, ov)}</div>`;
    if (tab === 'create') return `<div class="stack-md">${header}${createTab(ctx, st, ov)}</div>`;
    return `<div class="stack-md">${header}${overviewTab(ctx, st, ov)}</div>`;
  },
  actions: {
    'select-org'(ctx, st, ds) {
      st.orgId = ds.org || null;
      st.tab = 'organizations';
      return null;
    },
    'respond-invitation'(ctx, st, ds) {
      const cid = activeCountryId(ctx, st);
      const res = respondOrganizationInvitation(ctx.world, ds.inv, cid, ds.accept === '1', ctx.month);
      return resultFeedback(res, ds.accept === '1' ? 'Invitation accepted.' : 'Invitation declined.');
    },
    'apply-org'(ctx, st, ds) {
      const cid = activeCountryId(ctx, st);
      const res = applyToOrganization(ctx.world, cid, ds.org || st.orgId, ctx.month);
      return resultFeedback(res, 'Application submitted.');
    },
    'pay-arrears'(ctx, st, ds) {
      const cid = activeCountryId(ctx, st);
      const res = payOrganizationArrears(ctx.world, cid, ds.org || st.orgId, ctx.month);
      return resultFeedback(res, 'Arrears settled.');
    },
    'invite-country'(ctx, st, ds) {
      const cid = activeCountryId(ctx, st);
      const invitee = st.inviteeId || listCountries(ctx).find((c) => c.id !== cid)?.id;
      if (!invitee) return { message: 'Choose a country to invite.', kind: 'err' };
      const res = inviteToOrganization(ctx.world, ds.org || st.orgId, cid, invitee, ctx.month, { playerCountryId: cid });
      if (res?.ok) st.inviteeId = '';
      const message = res?.ok
        ? (res.pending === false && res.accepted === false ? `${countryName(ctx, invitee)} declined the invitation to apply.` : res.message || `Invitation sent to ${countryName(ctx, invitee)}.`)
        : null;
      if (res?.ok) return { message: message || 'Invitation sent.', kind: res.pending === false && res.accepted === false ? 'warn' : 'ok', toast: true };
      return resultFeedback(res, 'Invitation could not be sent.');
    },
    'propose-motion'(ctx, st, ds) {
      const cid = activeCountryId(ctx, st);
      const mf = motionState(st);
      const orgId = ds.org || st.orgId;
      const org = getOrganizationOverview(ctx.world, cid)?.organizations.find((o) => o.id === orgId);
      if (!mf.targetCountryId && (mf.motion === 'condemn' || mf.motion === 'endorse')) {
        return { message: `Choose a target country for an ${mf.motion === 'endorse' ? 'endorsement' : 'condemnation'}.`, kind: 'err' };
      }
      const res = proposeOrganizationVote(ctx.world, orgId, cid, {
        motion: mf.motion,
        targetCountryId: mf.targetCountryId || null,
        title: mf.title || '',
        description: mf.description || ''
      }, ctx.month);
      if (res?.ok) {
        st.motionForm = { motion: 'statement', targetCountryId: '', title: '', description: '' };
        return { message: res.message || `Motion tabled in ${org?.name || 'the organization'}.`, kind: 'ok', toast: true };
      }
      return resultFeedback(res, 'Motion could not be tabled.');
    },
    'cast-vote'(ctx, st, ds) {
      const cid = activeCountryId(ctx, st);
      const res = castOrganizationVote(ctx.world, ds.org, ds.vote, cid, ds.choice, ctx.month);
      return resultFeedback(res, 'Vote recorded.');
    },
    'hold-meeting'(ctx, st, ds) {
      const cid = activeCountryId(ctx, st);
      const res = holdOrganizationMeeting(ctx.world, ds.org || st.orgId, ctx.month, { requestedBy: cid });
      return resultFeedback(res, 'Meeting held.');
    },
    'create-org'(ctx, st) {
      const cid = activeCountryId(ctx, st);
      const form = orgForm(st);
      const name = String(form.name || '').trim();
      if (name.length < 3) return { message: 'Enter an organization name (at least 3 characters).', kind: 'err' };
      const feePct = Number(form.feePctGdp);
      const res = foundOrganization(ctx.world, cid, {
        name,
        abbreviation: form.abbreviation || '',
        type: form.type || 'political',
        objectives: form.objectives || '',
        structure: form.structure || '',
        membershipRequirements: form.membershipRequirements || '',
        decisionRule: form.decisionRule || 'majority',
        votingThreshold: Number(form.votingThreshold) || 0.5,
        feePctGdp: Number.isFinite(feePct) ? Math.max(0, Math.min(0.05, feePct)) : 0.002,
        headquarters: form.headquarters || ''
      }, ctx.month);
      if (res?.ok) {
        const created = res.organization || res.org;
        st.orgId = created?.id || st.orgId;
        st.form = null;
        return { message: `${res.message || 'Organization founded.'} It is selected under Organizations.`, kind: 'ok', toast: true };
      }
      return resultFeedback(res, 'Organization could not be founded.');
    },
    'goto-tab'(ctx, st, ds) {
      st.tab = ds.tab || 'organizations';
      return null;
    }
  },
  changes: {
    formField(ctx, st, value, el) {
      const form = orgForm(st);
      const field = el.dataset.field;
      if (!field) return null;
      form[field] = value;
      return null;
    },
    motionField(ctx, st, value, el) {
      const mf = motionState(st);
      const field = el.dataset.field;
      if (!field) return null;
      mf[field] = value;
      return null;
    },
    inviteField(ctx, st, value) {
      st.inviteeId = value;
      return null;
    }
  }
};
