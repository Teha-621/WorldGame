/**
 * Political parties, opposition, parliament and coalition windows.
 * Every field is read from the politics read-model; no values are invented here.
 */

import { esc, fmtCompactUsd, fmtPct, fmtScore, ideologyColor, meterClass } from '../format.js?v=35';
import { renderLineChartSvg, renderParliamentHemicycleSvg } from '../charts.js?v=35';
import {
  dataTable, emptyBox, ledgerRow, meterBlock, noteLine, sectionBlock, statGrid, tag
} from '../components.js?v=35';
import { formatDate, formatMonth } from './helpers.js?v=38';
import { activeCountryId, formatUsd, labelize, resultFeedback, safeArray } from './statecraft-common.js?v=36';
import {
  getPoliticalPartiesOverview, getPartyProfile, getOppositionOverview,
  getParliamentOverview, getCoalitionOverview, getPartyLeadershipOverview,
  getPoliticalMovements, getGovernmentApprovalOverview, negotiateCoalition,
  setPlayerControlledParty
} from '../../politics.js?v=19';

const ACTION_LABELS = {
  support: 'Support', criticize: 'Criticism', 'question-minister': 'Parliamentary question',
  investigate: 'Investigation request', debate: 'Debate request', 'propose-alternative': 'Alternative legislation',
  'demand-amendment': 'Amendment demand', demonstration: 'Demonstration',
  'legal-challenge': 'Constitutional challenge', 'no-confidence': 'No-confidence motion'
};

function colorOf(party) {
  return party?.color || ideologyColor(party?.ideologyPosition ?? 0);
}

function swatch(party, size = 10) {
  return `<span class="party-swatch" style="background:${esc(colorOf(party))};display:inline-block;width:${size}px;height:${size}px;vertical-align:middle;margin-right:6px"></span>`;
}

function logoSrc(party) {
  const logo = party?.logo;
  if (!logo) return null;
  return String(logo).replace(/^http:\/\//i, 'https://');
}

function partyMark(party, size = 10) {
  const src = logoSrc(party);
  if (!src) return swatch(party, size);
  return `<img class="party-logo" src="${esc(src)}" alt="" loading="lazy" style="width:${size + 10}px;height:${size + 10}px" onerror="this.style.display='none';this.nextElementSibling.style.display='inline-block'"><span class="party-swatch" style="display:none;background:${esc(colorOf(party))};width:${size}px;height:${size}px;vertical-align:middle;margin-right:6px"></span>`;
}

function partyNameHtml(party, size = 10) {
  return `${partyMark(party, size)}<strong>${esc(party.name || 'Unknown party')}</strong>`;
}

function roleTag(party) {
  if (party.dissolved) return tag('Dissolved', 'danger');
  if (party.eligible === false) return tag('Inactive', 'warn');
  if (party.inGovernment || party.role === 'governing') return tag('In government', 'ok');
  if (party.role === 'aligned') return tag('Aligned bloc', 'blue');
  if (party.role === 'opposition') return tag('Opposition', 'warn');
  if (party.role === 'extra-parliamentary') return tag('Extra-parliamentary', '');
  return tag('Status unknown', '');
}

function leaderHtml(party) {
  if (!party.leader) return tag('Unknown', 'warn');
  return `${esc(party.leader)}${party.leaderModeled ? ` ${tag('modeled', 'gold')}` : ''}`;
}

function ideologyHtml(party) {
  if (party.ideologyKnown === false || !party.ideologyLabel) return tag('Unknown', 'warn');
  const label = party.ideologies?.length ? party.ideologies.join(', ') : party.ideologyLabel;
  return esc(label);
}

function supportHtml(party) {
  return Number.isFinite(party.supportPct) ? esc(fmtPct(party.supportPct, 1)) : tag('Unknown', 'warn');
}

function seatsHtml(party) {
  return party.seatsUnknown ? tag('Unknown', 'warn') : esc(String(party.seats ?? 0));
}

function platformNote(party) {
  if (party.platformKnown === false) return tag('Ideology / platform not recorded in source', 'warn');
  return party.platformSummary ? esc(party.platformSummary) : '';
}

function compositionLabel(status) {
  const labels = {
    verified: 'Verified — party seat records match the chamber total',
    partial: 'Partial — some party seats are unverified',
    unavailable: 'Unavailable — seats are not verified and not modeled',
    simulated: 'Simulated election result',
    modeled: 'Modeled allocation'
  };
  return labels[status] || status || '—';
}

function partyProfileButton(partyId, label = 'Profile') {
  return `<button type="button" class="btn btn-sm btn-secondary" data-action="open-party" data-party="${esc(partyId)}">${esc(label)}</button>`;
}

function voteBadge(value) {
  const key = String(value || '').toLowerCase();
  return tag(String(value || '—').toUpperCase(), key === 'yes' || key === 'passed' ? 'ok' : key === 'no' || key === 'rejected' ? 'danger' : key === 'abstain' ? 'warn' : '');
}

function monthOf(value) {
  return value ? formatMonth(String(value).slice(0, 7)) : '—';
}

function modeledTag(item) {
  return item?.modeled ? tag('modeled', 'gold') : '';
}

function partyCards(parties, emptyTitle, emptyText) {
  if (!parties.length) return emptyBox('parliament', emptyTitle, emptyText);
  return `<div class="stack-sm">${parties.map((party) => `<button type="button" class="option-card" style="text-align:left;width:100%" data-action="open-party" data-party="${esc(party.id)}">
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      ${partyMark(party, 11)}
      <strong>${esc(party.name)}</strong>
      ${party.abbreviation ? `<span class="muted">${esc(party.abbreviation)}</span>` : ''}
      ${roleTag(party)}
      ${party.playerControlled ? tag('Player-controlled', 'gold') : ''}
      ${modeledTag(party)}
    </div>
    <span>${party.leader ? `${esc(party.leader)}${party.leaderModeled ? ' (modeled)' : ''}` : 'Leader unknown'} · ${party.ideologyKnown === false || !party.ideologyLabel ? 'Ideology unknown' : `${esc(party.ideologyLabel)} (${esc(fmtScore(party.ideologyPosition, 0))} modeled)`}</span>
    <span>Support ${party.supportModeled ? '≈' : ''}${supportHtml(party)} · ${seatsHtml(party)} seat(s) · Unity ${esc(fmtScore(party.unity, 0))} · Funds ${esc(formatUsd(party.campaignFundsUsd))} · Influence ${esc(fmtScore(party.politicalInfluence, 0))}</span>
    ${party.platformKnown === false ? `<span class="muted">Platform: not recorded in source baseline (AI placeholder)</span>` : party.platformSummary ? `<span class="muted">${esc(party.platformSummary)}</span>` : ''}
    ${party.recentActivity ? `<span class="muted">Latest: ${esc(labelize(party.recentActivity.type || 'activity'))} — ${esc(party.recentActivity.detail || '')}</span>` : '<span class="muted">No recent activity recorded yet</span>'}
  </button>`).join('')}</div>`;
}

function leadershipTagFor(party) {
  if (party.playerControlled) return tag('Player-controlled', 'gold');
  return roleTag(party);
}

/* ------------------------------------------------------------------ */
/* Parties window                                                      */
/* ------------------------------------------------------------------ */

function partiesOverviewTab(ctx, ov) {
  const coalitionIds = new Set((ov.coalitionPartyIds || []).map(String));
  const governing = ov.parties.filter((party) => party.eligible && coalitionIds.has(String(party.id)));
  const others = ov.parties.filter((party) => !coalitionIds.has(String(party.id)));
  const rows = ov.parties.map((party) => `<tr>
    <td>${partyNameHtml(party)}<div class="muted" style="font-size:11px">${esc(party.abbreviation || '—')}${party.officialName ? ` · ${esc(party.officialName)}` : ''}</div></td>
    <td>${leaderHtml(party)}</td>
    <td>${ideologyHtml(party)}</td>
    <td class="right mono">${supportHtml(party)}</td>
    <td class="right mono">${seatsHtml(party)}</td>
    <td class="right mono">${esc(fmtScore(party.unity, 0))}</td>
    <td>${roleTag(party)}</td>
    <td>${partyProfileButton(party.id)}</td>
  </tr>`);
  const info = ov.parliament;
  return `<div class="stack-md">
    <div class="split-main-side">
      <div class="stack-md">
        ${sectionBlock('Governing parties', partyCards(governing, 'No governing party recorded', 'The current baseline does not identify a governing party in the chamber.'), { iconName: 'crown', meta: `${governing.length} of ${ov.activePartyCount} active parties` })}
        ${sectionBlock('Opposition, aligned & other parties', partyCards(others, 'No other parties', 'No opposition, aligned or extra-parliamentary parties are recorded.'), { iconName: 'parliament', meta: `${others.length} parties` })}
      </div>
      <div class="stack-md">
        ${sectionBlock('Party system', `
          ${ledgerRow('Constitutional system', esc(ov.system.systemLabel || ov.system.system || '—'))}
          ${ledgerRow('Legislature', esc(info.name || 'Parliament'))}
          ${ledgerRow('Chamber seats', info.seatsUnknown && !info.totalSeats ? tag('Unknown', 'warn') : esc(`${info.totalSeats}${info.modeled ? ' (modeled size)' : ''}`))}
          ${ledgerRow('Seat verification', esc(compositionLabel(info.compositionStatus)))}
          ${ledgerRow('Coalition model', esc(String(ov.system.coalitionModel || '—').replace(/-/g, ' ')))}
          ${ledgerRow('Last election', esc(ov.lastElectionDate ? formatDate(ov.lastElectionDate) : '—'))}
          ${ledgerRow('Next election', esc(ov.nextElectionDate ? formatDate(ov.nextElectionDate) : '—'))}
          ${ledgerRow('Party changes in record', esc(String(ov.partyChangeCount)))}
          ${ledgerRow('Last AI processing month', esc(ov.lastProcessedMonth ? formatMonth(ov.lastProcessedMonth) : 'Not processed yet'))}
          ${ov.partyData?.partyCount ? ledgerRow('Baseline party records', esc(`${ov.partyData.partyCount} real-world records · as of ${ov.partyData.asOf || '2026-01-01'}`)) : ''}
          ${noteLine('Every party is run by the AI simulation each month except your single player-controlled party. The player may register one own party; all other party registration and party changes are handled by the AI. Click any party card or Profile button to open its detailed profile, leadership, platform and voting record.')}
          ${noteLine('Seats are shown only where verified from real-world records; missing seats, leaders, ideology and support are marked Unknown rather than invented. "Modeled" marks simulation parameters derived for AI behaviour.')}
          ${noteLine(ov.source || '')}
        `, { iconName: 'government' })}
        ${sectionBlock('Parliamentary composition', ov.parties.length ? dataTable(
          ['Party', 'Leader', 'Platform', { label: 'Support', right: true }, { label: 'Seats', right: true }, { label: 'Unity', right: true }, 'Role', ''],
          rows
        ) : emptyBox('parliament', 'No parties registered', 'No political parties are recorded for this country in the source baseline; none are generated automatically.'), { iconName: 'parliament' })}
      </div>
    </div>
  </div>`;
}

function partiesLeadershipTab(ctx, cid) {
  const lo = getPartyLeadershipOverview(ctx.world, cid);
  if (!lo) return emptyBox('crown', 'No leadership data', 'Party leadership records are unavailable for this country.');
  const cards = lo.parties.map((party) => `<div class="reform-card" style="padding:10px 12px">
    <div class="stack-sm">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap">
        <div>${partyNameHtml(party)} ${leadershipTagFor(party)} ${modeledTag(party)}</div>
        ${partyProfileButton(party.id)}
      </div>
      <div class="muted">${party.leadership?.leaderName || party.leader ? `${esc(party.leadership?.leaderName || party.leader)}${party.leadership?.leaderModeled || party.leaderModeled ? ' (modeled)' : ''}` : 'Leader unknown in source baseline'}${party.leadership?.title ? ` · ${esc(party.leadership.title)}` : ''}</div>
      <div class="muted">Parliamentary group: ${esc(party.leadership?.parliamentaryGroupLeader || party.leader || 'Unknown')} · Deputy: ${esc(party.leadership?.deputyLeader || 'Unknown')}</div>
      ${party.leadership?.structure ? `<div class="muted">${esc(party.leadership.structure)}</div>` : ''}
      <div class="grid-2">
        ${meterBlock({ label: 'Party unity', value: party.unity, cls: party.unity >= 65 ? 'pos' : party.unity >= 45 ? 'warn' : 'danger', valueText: fmtScore(party.unity, 0) })}
        ${meterBlock({ label: 'Leadership strength', value: party.leadershipStrength, cls: party.leadershipStrength >= 65 ? 'pos' : party.leadershipStrength >= 45 ? 'warn' : 'danger', valueText: fmtScore(party.leadershipStrength, 0) })}
      </div>
      <div class="muted">Factions: ${esc(String(party.internalFactions?.length || 0))} · ${esc(party.objectives?.primary || 'No primary objective recorded')}</div>
    </div>
  </div>`).join('');
  const eventRows = safeArray(lo.recentLeadershipEvents).slice(0, 14).map((entry) => `<tr>
    <td class="mono">${esc(monthOf(entry.month || entry.date))}</td>
    <td>${tag(labelize(entry.type || 'event'), '')}</td>
    <td>${esc(entry.title || entry.partyName || entry.coalitionPartyNames?.join(', ') || '—')}</td>
  </tr>`);
  const changeRows = safeArray(lo.partyChanges).slice(0, 14).map((change) => `<tr>
    <td class="mono">${esc(monthOf(change.month))}</td>
    <td>${tag(labelize(change.type || 'change'), '')}</td>
    <td>${esc(change.partyName || change.title || change.reason || '—')}</td>
    <td class="muted">${esc(change.previousLeader ? `${change.previousLeader} → ${change.newLeader || '—'}` : change.detail || change.reason || '')}</td>
  </tr>`);
  return `<div class="stack-md">
    <div class="grid-3">
      ${statGrid([
        { label: 'Head of government', value: lo.leader || '—', sub: lo.leaderParty || 'No party recorded', accent: 'gold' },
        { label: 'Head of state', value: lo.headOfState?.name || '—', sub: lo.headOfState?.title || '—' },
        { label: 'Active parties', value: String(lo.parties.length), sub: `${lo.leadershipCrises.length} leadership crisis record(s)` }
      ], 3)}
    </div>
    ${sectionBlock('Party leadership', cards || emptyBox('crown', 'No party leadership records', 'No active political parties are recorded.'), { iconName: 'crown', meta: 'AI-managed except the player-controlled party' })}
    <div class="split-main-side">
      ${sectionBlock('Leadership & government events', eventRows.length ? dataTable(['Month', 'Type', 'Event'], eventRows) : emptyBox('history', 'No events recorded', 'Election cabinets, leadership changes, splits and mergers appear here.'), { iconName: 'history' })}
      ${sectionBlock('Party change record', changeRows.length ? dataTable(['Month', 'Change', 'Party', 'Detail'], changeRows) : emptyBox('history', 'No party changes', 'Splits, mergers, leadership changes and platform shifts are recorded as they occur.'), { iconName: 'history' })}
    </div>
    ${noteLine(lo.source || '')}
  </div>`;
}

function partiesMovementsTab(ctx, cid) {
  const mv = getPoliticalMovements(ctx.world, cid);
  if (!mv) return emptyBox('flag', 'No movement data', 'Political movement records are unavailable for this country.');
  const movementRows = safeArray(mv.movements).map((movement) => `<tr>
    <td><strong>${esc(movement.name || 'Unnamed movement')}</strong>${movement.reason ? `<div class="muted">${esc(movement.reason)}</div>` : ''}</td>
    <td>${tag(labelize(movement.type || 'movement'), '')}</td>
    <td>${esc(movement.leader || movement.founder || '—')}</td>
    <td class="right mono">${esc(Number.isFinite(movement.supportPct) ? fmtPct(movement.supportPct, 1) : '—')}</td>
    <td class="mono">${esc(movement.foundedMonth ? formatMonth(movement.foundedMonth) : '—')}</td>
    <td>${movement.partyId ? partyProfileButton(movement.partyId, 'Party') : (movement.allianceId ? tag('Electoral alliance', 'blue') : tag(movement.status || '—', ''))}</td>
  </tr>`);
  const allianceRows = safeArray(mv.alliances).map((alliance) => `<tr>
    <td><strong>${esc(alliance.name || 'Alliance')}</strong><div class="muted">${esc((alliance.partyNames || []).join(', '))}</div></td>
    <td class="right mono">${esc(fmtScore(alliance.combinedSupportPct ?? 0, 1))}%</td>
    <td class="right mono">${esc(String(alliance.combinedSeats ?? 0))}</td>
    <td class="mono">${esc(alliance.month ? formatMonth(alliance.month) : '—')}</td>
    <td>${tag(alliance.status || '—', alliance.status === 'active' ? 'ok' : '')}</td>
  </tr>`);
  const changeRows = safeArray(mv.partyChanges).map((change) => `<tr>
    <td class="mono">${esc(monthOf(change.month))}</td>
    <td>${tag(labelize(change.type || 'change'), '')}</td>
    <td>${esc(change.partyName || change.title || change.detail || change.reason || '—')}</td>
  </tr>`);
  const statementRows = safeArray(mv.recentStatements).map((statement) => `<tr>
    <td class="mono">${esc(monthOf(statement.month))}</td>
    <td>${esc(statement.partyName || '—')}</td>
    <td>${statement.partyId ? partyProfileButton(statement.partyId, 'Party') : ''}</td>
    <td>${tag(ACTION_LABELS[statement.type] || labelize(statement.type || 'statement'), '')}<div class="muted">${esc(statement.text || '')}</div></td>
  </tr>`);
  const eventRows = safeArray(mv.campaignEvents).map((event) => `<tr>
    <td class="mono">${esc(monthOf(event.month))}</td>
    <td>${esc(event.partyName || event.partyId || '—')}</td>
    <td>${tag(labelize(event.type || 'event'), '')}</td>
    <td>${esc(event.detail || event.title || event.description || '—')}</td>
  </tr>`);
  return `<div class="stack-md">
    ${sectionBlock('Political movements', movementRows.length ? dataTable(['Movement', 'Type', 'Leader / founder', { label: 'Support', right: true }, 'Founded', 'Link'], movementRows) : emptyBox('flag', 'No movements recorded', 'New parties, splits, expelled factions and electoral alliances will appear here.'), { iconName: 'flag', meta: `${mv.movements.length} movement(s)` })}
    <div class="split-main-side">
      ${sectionBlock('Electoral alliances', allianceRows.length ? dataTable(['Alliance', { label: 'Combined support', right: true }, { label: 'Combined seats', right: true }, 'Formed', 'Status'], allianceRows) : emptyBox('handshake', 'No electoral alliances', 'Parties may form electoral alliances as the simulation develops.'), { iconName: 'handshake' })}
      ${sectionBlock('Party change log', changeRows.length ? dataTable(['Month', 'Change', 'Detail'], changeRows) : emptyBox('history', 'No party changes', 'New parties, splits, mergers, leadership changes and dissolutions are logged here.'), { iconName: 'history' })}
    </div>
    ${sectionBlock('Recent party statements', statementRows.length ? dataTable(['Month', 'Party', '', 'Statement'], statementRows) : emptyBox('policy', 'No statements recorded', 'AI parties publish statements when they respond to government decisions.'), { iconName: 'policy' })}
    ${sectionBlock('Campaign & party events', eventRows.length ? dataTable(['Month', 'Party', 'Event', 'Detail'], eventRows) : emptyBox('calendar', 'No campaign events', 'Rallies, membership drives and regional outreach are recorded as parties act.'), { iconName: 'calendar' })}
    ${noteLine(mv.source || '')}
  </div>`;
}

export const partiesWindow = {
  id: 'parties',
  title: 'Political Parties',
  subtitle: 'Party system, leadership, movements and profiles',
  icon: 'parliament',
  size: 'wide',
  tabs: [
    { id: 'parties', label: 'Parties', icon: 'parliament' },
    { id: 'leadership', label: 'Party leadership', icon: 'crown' },
    { id: 'movements', label: 'Movements & alliances', icon: 'flag' }
  ],
  defaultTab: 'parties',
  defaultState: () => ({}),
  headerTags(ctx, st) {
    const cid = activeCountryId(ctx, st);
    const ov = getPoliticalPartiesOverview(ctx.world, cid);
    if (!ov) return '';
    return `<span class="tag gold">${esc(String(ov.activePartyCount))} active parties</span><span class="tag">${esc(ov.system.systemLabel || ov.system.system || '—')}</span>`;
  },
  render(ctx, st, params, tab) {
    const cid = activeCountryId(ctx, st);
    const ov = getPoliticalPartiesOverview(ctx.world, cid);
    if (!ov) return emptyBox('parliament', 'No political data', 'Select a country in an active campaign to review its parties.');
    const header = statGrid([
        { label: 'Constitutional system', value: ov.system.systemLabel || ov.system.system || '—', sub: ov.system.competitive ? 'Competitive legislature' : 'Non-competitive system', accent: 'gold' },
        { label: 'Active parties', value: String(ov.activePartyCount), sub: `${ov.parties.length} real-world baseline records` },
        { label: 'Coalition seats', value: ov.parliament.seatsUnknown && !ov.parliament.totalSeats ? 'Unknown' : `${ov.parliament.coalitionSeats} / ${ov.parliament.totalSeats}`, sub: ov.parliament.seatsUnknown && !ov.parliament.totalSeats ? 'Seat composition unavailable' : (ov.parliament.hasMajority ? 'Commands majority' : 'No majority'), accent: ov.parliament.hasMajority ? 'pos' : 'warn' },
        { label: 'Next election', value: ov.nextElectionDate ? formatDate(ov.nextElectionDate) : '—', sub: ov.lastElectionDate ? `Last: ${formatDate(ov.lastElectionDate)}` : 'No election recorded yet' }
      ], 4);
    if (tab === 'leadership') return `<div class="stack-md">${header}${partiesLeadershipTab(ctx, cid)}</div>`;
    if (tab === 'movements') return `<div class="stack-md">${header}${partiesMovementsTab(ctx, cid)}</div>`;
    return `<div class="stack-md">${header}${partiesOverviewTab(ctx, ov)}</div>`;
  },
  actions: {
    ...navigationActions(),
    'open-party'(ctx, st, ds) {
      return openPartyResult(ctx, st, ds.party);
    }
  }
};

/* ------------------------------------------------------------------ */
/* Party profile window                                                */
/* ------------------------------------------------------------------ */

function partyIdFor(st, params) {
  return params?.partyId || st?.partyId || null;
}

function profileSummaryTab(profile) {
  const p = profile.party || {};
  const partners = safeArray(profile.coalitionPartners);
  const rivals = safeArray(profile.rivals);
  const goals = safeArray(profile.objectives?.goals);
  const demo = profile.voterDemographics;
  const demoRows = safeArray(demo?.groups).map((group) => `<tr>
    <td>${esc(group.name)}</td>
    <td class="right mono">${esc(fmtPct(group.electorateSharePct, 0))}</td>
    <td class="right mono">${esc(fmtPct(group.supportPct, 1))}</td>
    <td>${tag(labelize(group.relativeStrength || 'average'), group.relativeStrength === 'strong' ? 'ok' : group.relativeStrength === 'weak' ? 'warn' : '')}</td>
  </tr>`);
  const age = demo?.ageSupport || {};
  const regional = demo?.regionalSupport || {};
  const relRows = safeArray(profile.relationships).slice(0, 12).map((rel) => `<tr>
    <td>${rel.otherParty ? partyNameHtml(rel.otherParty) : esc(rel.partyName || rel.partyId || '—')}</td>
    <td>${tag(labelize(rel.stance || '—'), rel.stance === 'coalition-partner' || rel.stance === 'ally' ? 'ok' : rel.stance === 'rival' || rel.stance === 'opponent' ? 'warn' : '')}</td>
    <td class="right mono">${esc(fmtScore(rel.score, 0))}</td>
    <td class="right mono">${esc(String(rel.ideologicalDistance ?? '—'))}</td>
    <td>${rel.otherParty ? partyProfileButton(rel.otherParty.id, 'Open') : ''}</td>
  </tr>`);
  return `<div class="stack-md">
    <div class="leader-card">
      <div class="leader-portrait" style="display:flex;align-items:center;justify-content:center;background:#fff">${partyMark(p, 42)}</div>
      <div style="flex:1;min-width:0">
        <div class="cp-kicker">${profile.ideologyKnown === false || !profile.ideologyLabel ? 'Ideology unknown in source' : esc(profile.ideologyLabel)}${profile.abbreviation ? ` · ${esc(profile.abbreviation)}` : ''}</div>
        <div class="nation-hero-title" style="font-size:21px">${esc(profile.name)}</div>
        ${profile.officialName && profile.officialName !== profile.name ? `<div class="muted">Official name: ${esc(profile.officialName)}</div>` : ''}
        <div class="nation-hero-sub">${profile.leader ? `${esc(profile.leader)}${profile.leaderModeled ? ' (modeled leadership)' : ''}` : 'Leader unknown in source baseline'}${Number.isFinite(profile.foundedYear) ? ` · Founded ${esc(String(profile.foundedYear))}` : ''}</div>
        <div class="nation-hero-tags" style="margin-top:8px">
          ${roleTag(profile)}
          ${profile.playerControlled ? tag('Player-controlled', 'gold') : tag('AI-managed', 'blue')}
          ${profile.dissolved ? tag('Dissolved', 'danger') : profile.eligible === false ? tag('Inactive', 'warn') : ''}
          ${profile.realWorldData ? tag('Real-world record', 'blue') : ''}
          ${profile.modeled ? tag('Modeled AI fields', 'gold') : ''}
        </div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        ${profile.playerControlled
          ? tag(profile.playerRegistered ? 'Your registered party' : 'Player-controlled party', 'gold')
          : profile.playerPartyId && String(profile.playerPartyId) !== String(profile.id)
            ? `<span class="muted">Your party: ${esc(profile.playerPartyName || '—')}</span>`
            : `<button type="button" class="btn btn-sm btn-secondary" data-action="set-player-party" data-party="${esc(profile.id)}">Set as player-controlled party</button>`}
      </div>
    </div>
    <div class="grid-4">
      ${statGrid([
        { label: 'Public support', value: Number.isFinite(profile.supportPct) ? `${profile.supportModeled ? '≈' : ''}${fmtPct(profile.supportPct, 1)}` : 'Unknown', sub: Number.isFinite(profile.supportPct) ? (profile.supportModeled ? 'Modeled from seat share, not survey polling' : 'Current polling share') : 'No verified support figure', accent: 'gold' },
        { label: 'Parliamentary seats', value: profile.seatsUnknown ? 'Unknown' : `${profile.seats} / ${profile.totalSeats}`, sub: profile.seatsUnknown ? 'Seats unverified and not modeled' : `${fmtPct(profile.seatSharePct, 1)} of chamber` },
        { label: 'Party unity', value: fmtScore(profile.unity, 0), sub: '0–100 internal cohesion', valueClass: meterClass(profile.unity, 40, 65) },
        { label: 'Political influence', value: fmtScore(profile.politicalInfluence, 0), sub: `Campaign funds ${formatUsd(profile.campaignFundsUsd)}` }
      ], 4)}
    </div>
    ${profile.platformKnown === false
      ? noteLine('Ideology and policy platform are not recorded in the source baseline for this party. The platform axes and programme below are neutral gameplay placeholders for AI behaviour, not factual positions.')
      : (profile.platformSummary ? noteLine(esc(profile.platformSummary)) : '')}
    <div class="split-main-side">
      <div class="stack-md">
        ${sectionBlock('Party identity & provenance', `
          ${ledgerRow('Official name', esc(profile.officialName || 'Unknown'))}
          ${ledgerRow('Abbreviation', `${esc(profile.abbreviation || '—')}${profile.abbreviationModeled ? ` ${tag('modeled', 'gold')}` : ''}`)}
          ${ledgerRow('Leader', profile.leader ? `${esc(profile.leader)}${profile.leaderModeled ? ` ${tag('modeled', 'gold')}` : ''}` : tag('Unknown', 'warn'))}
          ${ledgerRow('Ideology', ideologyHtml(profile))}
          ${ledgerRow('Platform position', profile.ideologyKnown === false ? tag('Unknown (AI placeholder)', 'warn') : `${esc(profile.ideologyLabel || '—')} (${esc(fmtScore(profile.ideologyPosition, 0))}, modeled axis)`)}
          ${ledgerRow('Founded year', Number.isFinite(profile.foundedYear) ? esc(String(profile.foundedYear)) : 'Unknown')}
          ${ledgerRow('Website', profile.website ? `<a href="${esc(profile.website)}" target="_blank" rel="noopener noreferrer">${esc(profile.website)}</a>` : 'Unknown')}
          ${ledgerRow('Headquarters', profile.headquarters ? esc(profile.headquarters) : 'Unknown')}
          ${ledgerRow('Membership', `${esc(Number(profile.membershipCount || 0).toLocaleString('en-US'))}${profile.membershipModeled ? ` ${tag('modeled', 'gold')}` : ''}`)}
          ${ledgerRow('Campaign funds', esc(formatUsd(profile.campaignFundsUsd)))}
          ${ledgerRow('Fundraising capacity', esc(`${formatUsd(profile.fundraisingCapacity)} / month`))}
          ${ledgerRow('Parliamentary group', esc(profile.leadership?.parliamentaryGroupLeader || 'Unknown'))}
          ${ledgerRow('Coalition partners', partners.length ? partners.map((item) => esc(item.name || item.id)).join(', ') : '—')}
          ${ledgerRow('Main rivals', rivals.length ? rivals.map((item) => esc(item.name || item.id)).join(', ') : '—')}
          ${ledgerRow('Electoral alliances', safeArray(profile.electionAlliances).length ? esc(safeArray(profile.electionAlliances).map((item) => item.name || item.id || item).join(', ')) : 'None recorded')}
          ${ledgerRow('Source', esc(profile.source || '—'))}
          ${ledgerRow('Last verified', esc(profile.lastVerified || profile.asOf || '—'))}
          ${ledgerRow('Confidence', esc(profile.confidence || '—'))}
          ${ledgerRow('Unknown fields', profile.unknownFields?.length ? tag(profile.unknownFields.join(', '), 'warn') : 'None flagged')}
          ${profile.wikidataId ? ledgerRow('Wikidata ID', esc(profile.wikidataId)) : ''}
        `, { iconName: 'badge' })}
        ${sectionBlock('Political objectives', goals.length ? `<div class="stack-sm">${goals.map((goal) => `<div class="ledger-row" style="display:flex;justify-content:space-between;gap:8px"><span>${tag(labelize(goal.type || 'goal'), '')} ${esc(goal.title || '—')}</span><span class="mono muted">priority ${esc(String(goal.priority ?? '—'))} · ${esc(fmtScore(goal.progress ?? 0, 0))}%</span></div>`).join('')}</div>` : emptyBox('target', 'No objectives recorded', 'Party objectives are generated from its platform and governing role.'), { iconName: 'target' })}
      </div>
      <div class="stack-md">
        ${sectionBlock('Voter demographics', demo ? `
          <div class="stack-sm">
            ${demoRows.length ? dataTable(['Voter group', { label: 'Electorate share', right: true }, { label: 'Support for party', right: true }, 'Strength'], demoRows) : ''}
            ${ledgerRow('Age 18–34', esc(fmtPct(age.young18to34, 1)))}
            ${ledgerRow('Age 35–54', esc(fmtPct(age.middle35to54, 1)))}
            ${ledgerRow('Age 55+', esc(fmtPct(age.older55plus, 1)))}
            ${ledgerRow('Urban / rural', esc(`${fmtPct(regional.urban, 1)} / ${fmtPct(regional.rural, 1)}`))}
            ${noteLine(demo.source || 'Demographic support is modeled from ideology and generic voter shares; it is not survey data.')}
          </div>` : emptyBox('population', 'No demographic model', 'Voter demographics are unavailable for this party.'), { iconName: 'population', meta: demo?.modeled ? 'modeled' : '' })}
        ${sectionBlock('Relationships with other parties', relRows.length ? dataTable(['Party', 'Stance', { label: 'Relation', right: true }, { label: 'Ideological gap', right: true }, ''], relRows) : emptyBox('handshake', 'No party relationships', 'Relationships are modeled from ideological distance and coalition status.'), { iconName: 'handshake' })}
      </div>
    </div>
  </div>`;
}

function profilePlatformTab(profile) {
  const platform = profile.platform || {};
  const economy = Object.entries(platform.economy || {});
  const society = Object.entries(platform.society || {});
  const axisBlock = (label, value) => meterBlock({
    label, value: Number(value) || 0, pct: Number(value) || 0,
    cls: (Number(value) || 50) >= 60 ? 'pos' : (Number(value) || 50) <= 40 ? 'warn' : '',
    valueText: `${fmtScore(Number(value) || 0, 0)} / 100`
  });
  const promiseRows = safeArray(profile.electionPromises).map((promise) => `<tr>
    <td>${tag(labelize(promise.issue || 'issue'), '')}</td>
    <td>${esc(promise.title || '—')}</td>
    <td class="right mono">${esc(fmtScore(promise.position ?? 0, 0))}</td>
    <td class="right mono">${esc(String(promise.priority ?? '—'))}</td>
    <td>${tag(labelize(promise.status || 'pending'), promise.status === 'kept' || promise.status === 'fulfilled' ? 'ok' : 'warn')}<div class="muted">${esc(fmtScore(promise.progress ?? 0, 0))}% progress</div></td>
  </tr>`);
  return `<div class="stack-md">
    ${profile.platformKnown === false ? noteLine('This party has no ideology or policy platform recorded in the source baseline. The axes and policy positions below are neutral gameplay placeholders used for AI behaviour; they are not factual claims about the party.') : ''}
    <div class="split-main-side">
      ${sectionBlock('Ideological axes', `
        <div class="stack-sm">
          ${axisBlock('Economic axis', platform.economicAxis)}
          ${axisBlock('Social axis', platform.socialAxis)}
          ${ledgerRow('Overall position', profile.ideologyKnown === false ? tag('Unknown (AI placeholder)', 'warn') : `${esc(profile.ideologyLabel || '—')} (${esc(fmtScore(profile.ideologyPosition, 0))})`)}
          ${ledgerRow('Platform summary', profile.platformKnown === false ? 'Not recorded in source snapshot' : esc(profile.platformSummary || '—'))}
          ${noteLine(profile.platformKnown === false
            ? 'Gameplay placeholder values are generated to keep AI parties operational; they are explicitly flagged as modeled and not factual.'
            : 'Platform axis values and policy positions are modeled from recorded ideology labels; they are simulation parameters, not published manifesto text.')}
        </div>`, { iconName: 'scale' })}
      ${sectionBlock('Election programme / promises', promiseRows.length ? dataTable(['Issue', 'Commitment', { label: 'Position', right: true }, { label: 'Priority', right: true }, 'Progress'], promiseRows) : emptyBox('policy', 'No programme recorded', 'Election commitments appear here once the party model is initialised.'), { iconName: 'policy', meta: `${profile.electionPromises?.length || 0} commitments` })}
    </div>
    <div class="split-main-side">
      ${sectionBlock('Economic preferences', `<div class="stack-sm">${economy.map(([key, value]) => axisBlock(labelize(key), value)).join('')}</div>`, { iconName: 'treasury' })}
      ${sectionBlock('Social preferences', `<div class="stack-sm">${society.map(([key, value]) => axisBlock(labelize(key), value)).join('')}</div>`, { iconName: 'population' })}
    </div>
  </div>`;
}

function profileLeadershipTab(profile) {
  const leadership = profile.leadership || {};
  const factions = safeArray(profile.internalFactions);
  const factionRows = factions.map((faction) => `<tr>
    <td><strong>${esc(faction.name || 'Faction')}</strong>${faction.description ? `<div class="muted">${esc(faction.description)}</div>` : ''}</td>
    <td class="right mono">${esc(fmtScore(faction.ideologyPosition ?? 0, 0))}</td>
    <td class="right mono">${esc(fmtPct(faction.strengthPct ?? 0, 0))}</td>
    <td class="right mono">${esc(fmtScore(faction.loyaltyPct ?? 0, 0))}</td>
    <td>${modeledTag(faction)}</td>
  </tr>`);
  return `<div class="stack-md">
    <div class="split-main-side">
      ${sectionBlock('Leadership structure', `
        ${ledgerRow('Leader', (leadership.leaderName || profile.leader) ? `${esc(leadership.leaderName || profile.leader)}${leadership.leaderModeled || profile.leaderModeled ? ` ${tag('modeled', 'gold')}` : ''}` : tag('Unknown in source baseline', 'warn'))}
        ${ledgerRow('Title', esc(leadership.title || 'Party leader'))}
        ${ledgerRow('In role since', esc(leadership.sinceYear ? String(leadership.sinceYear) : 'Unknown'))}
        ${ledgerRow('Deputy leader', `${esc(leadership.deputyLeader || 'Unknown')}${leadership.deputyLeader && leadership.deputyModeled ? ` ${tag('modeled', 'gold')}` : ''}`)}
        ${ledgerRow('Parliamentary group leader', esc(leadership.parliamentaryGroupLeader || 'Unknown'))}
        ${ledgerRow('Party unity', `${esc(fmtScore(profile.unity, 0))} / 100`)}
        ${ledgerRow('Coalition loyalty', esc(fmtScore(profile.party?.coalitionLoyalty ?? 0, 0)))}
        ${ledgerRow('Leadership record source', esc(leadership.structure || '—'))}
        ${noteLine('Individual deputy and group-leader names are modeled where no public incumbent is recorded in the baseline. A missing party leader is shown as Unknown; the AI model may still generate a simulated challenger during gameplay elections.')}
      `, { iconName: 'crown' })}
      ${sectionBlock('Unity & stability', `
        <div class="stack-sm">
          ${meterBlock({ label: 'Party unity', value: profile.unity, cls: profile.unity >= 65 ? 'pos' : profile.unity >= 45 ? 'warn' : 'danger', valueText: fmtScore(profile.unity, 0) })}
          ${meterBlock({ label: 'Leadership strength', value: profile.party?.leadershipStrength ?? 0, cls: (profile.party?.leadershipStrength ?? 0) >= 65 ? 'pos' : (profile.party?.leadershipStrength ?? 0) >= 45 ? 'warn' : 'danger', valueText: fmtScore(profile.party?.leadershipStrength ?? 0, 0) })}
          ${noteLine('AI leadership changes, splits and expulsions depend on unity, support and government performance. A player-controlled party is not changed by AI.')}
        </div>`, { iconName: 'stability' })}
    </div>
    ${sectionBlock('Internal factions', factionRows.length ? dataTable(['Faction', { label: 'Position', right: true }, { label: 'Strength', right: true }, { label: 'Loyalty', right: true }, ''], factionRows) : emptyBox('parliament', 'No factions recorded', 'Internal factions appear when the party model is initialised.'), { iconName: 'parliament' })}
  </div>`;
}

function profileActivityTab(profile) {
  const activityRows = safeArray(profile.activityHistory).map((entry) => `<tr>
    <td class="mono">${esc(monthOf(entry.month))}</td>
    <td>${tag(labelize(entry.type || 'activity'), '')}</td>
    <td>${esc(entry.detail || entry.title || '—')}</td>
  </tr>`);
  const voteRows = safeArray(profile.recentVotes).map((vote) => `<tr>
    <td class="mono">${esc(monthOf(vote.month))}</td>
    <td>${esc(vote.title || '—')}</td>
    <td>${voteBadge(vote.vote)}</td>
    <td class="right mono">${esc(fmtPct(vote.supportPct ?? 0, 1))}</td>
    <td>${tag(vote.passed ? 'Passed' : 'Rejected', vote.passed ? 'ok' : 'danger')}</td>
    <td class="muted">${esc(vote.reason || '')}</td>
  </tr>`);
  const actionRows = safeArray(profile.oppositionActions).map((action) => `<tr>
    <td class="mono">${esc(monthOf(action.month))}</td>
    <td>${tag(ACTION_LABELS[action.type] || labelize(action.type || 'action'), '')}</td>
    <td>${esc(action.title || '—')}${action.statement ? `<div class="muted">${esc(action.statement)}</div>` : ''}</td>
  </tr>`);
  return `<div class="stack-md">
    <div class="split-main-side">
      ${sectionBlock('Recent party activity', activityRows.length ? dataTable(['Month', 'Activity', 'Detail'], activityRows) : emptyBox('history', 'No activity recorded yet', 'Advance simulation time to see AI party statements, campaigns, fundraising and organization.'), { iconName: 'history', meta: `${activityRows.length} record(s)` })}
      ${sectionBlock('Opposition actions by this party', actionRows.length ? dataTable(['Month', 'Action', 'Statement'], actionRows) : emptyBox('approval', 'No opposition actions', 'Opposition actions appear when this party is outside the governing coalition and monitoring the government.'), { iconName: 'approval' })}
    </div>
    ${sectionBlock('Parliamentary voting record', voteRows.length ? dataTable(['Month', 'Proposal', 'Party vote', { label: 'Chamber support', right: true }, 'Result', 'Reason'], voteRows) : emptyBox('parliament', 'No votes recorded', 'Parliamentary divisions appear here as legislation is tabled and decided.'), { iconName: 'parliament' })}
  </div>`;
}

export const partyProfileWindow = {
  id: 'partyProfile',
  title(ctx, st, params) {
    const cid = activeCountryId(ctx, st);
    const profile = getPartyProfile(ctx.world, cid, partyIdFor(st, params));
    return profile ? `${profile.name} · Party Profile` : 'Party Profile';
  },
  subtitle(ctx, st, params, tab) {
    const labels = { overview: 'Identity, support, resources, objectives and voter base', platform: 'Ideology, policy preferences and election programme', leadership: 'Leader, internal factions and unity', activity: 'Statements, opposition actions and parliamentary votes' };
    return labels[tab || 'overview'] || 'Detailed party profile';
  },
  icon: 'parliament',
  size: 'wide',
  tabs: [
    { id: 'overview', label: 'Overview', icon: 'badge' },
    { id: 'platform', label: 'Platform', icon: 'scale' },
    { id: 'leadership', label: 'Leadership', icon: 'crown' },
    { id: 'activity', label: 'Activity & votes', icon: 'history' }
  ],
  defaultTab: 'overview',
  defaultState: () => ({ partyId: null }),
  headerTags(ctx, st, params) {
    const cid = activeCountryId(ctx, st);
    const profile = getPartyProfile(ctx.world, cid, partyIdFor(st, params));
    if (!profile) return '';
    return `${roleTag(profile)}<span class="tag gold">${Number.isFinite(profile.supportPct) ? `${profile.supportModeled ? '≈' : ''}${esc(fmtPct(profile.supportPct, 1))}` : 'Unknown'} support</span><span class="tag">${profile.seatsUnknown ? 'Seats unknown' : `${esc(String(profile.seats))} seats`}</span>`;
  },
  render(ctx, st, params, tab) {
    const cid = activeCountryId(ctx, st);
    const profile = getPartyProfile(ctx.world, cid, partyIdFor(st, params));
    if (!profile) return emptyBox('parliament', 'Party not found', 'Select a party from the Political Parties window to open its profile.');
    st.partyId = profile.id;
    const back = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button type="button" class="btn btn-sm btn-secondary" data-action="open-parties">← All parties</button><button type="button" class="btn btn-sm btn-secondary" data-action="open-parliament">Parliament</button><button type="button" class="btn btn-sm btn-secondary" data-action="open-opposition">Opposition & approval</button></div>`;
    if (tab === 'platform') return `<div class="stack-md">${back}${profilePlatformTab(profile)}</div>`;
    if (tab === 'leadership') return `<div class="stack-md">${back}${profileLeadershipTab(profile)}</div>`;
    if (tab === 'activity') return `<div class="stack-md">${back}${profileActivityTab(profile)}</div>`;
    return `<div class="stack-md">${back}${profileSummaryTab(profile)}</div>`;
  },
  actions: {
    ...navigationActions(),
    'set-player-party'(ctx, st, ds) {
      const cid = activeCountryId(ctx, st);
      const partyId = ds.party || partyIdFor(st, null);
      const res = setPlayerControlledParty(ctx.world, cid, partyId);
      if (!res?.ok) return { message: res?.reason || 'Party could not be selected.', kind: 'err' };
      return { message: `${res.party.name} is now your directly controlled political organisation. AI will not split, merge, dissolve or change its leadership automatically.`, kind: 'ok', toast: true };
    }
  }
};

/* ------------------------------------------------------------------ */
/* Opposition & government approval window                             */
/* ------------------------------------------------------------------ */

function capabilityChips(system) {
  const items = [
    ['No-confidence votes', system.canNoConfidence],
    ['Question ministers', system.canQuestionMinisters],
    ['Investigations', system.canInvestigateGovernment],
    ['Parliamentary debates', system.canOrganizeDebates],
    ['Propose legislation', system.canProposeLegislation],
    ['Legal challenges', system.canLegalChallenge],
    ['Peaceful demonstrations', system.canProtest],
    ['Early dissolution', system.canDissolveEarly]
  ];
  return `<div style="display:flex;gap:6px;flex-wrap:wrap">${items.map(([label, allowed]) => tag(label, allowed ? 'ok' : 'danger')).join('')}</div>`;
}

function confidenceVoteCard(vote) {
  const rows = safeArray(vote.partyVotes).map((entry) => `<tr>
    <td>${esc(entry.partyName || entry.partyId || '—')}</td>
    <td>${voteBadge(entry.vote)}</td>
    <td class="right mono">${esc(String(entry.seats ?? 0))}</td>
    <td class="muted">${esc(entry.reason || '')}</td>
  </tr>`);
  const survives = vote.governmentSurvives ?? !vote.passed;
  return `<div class="reform-card" style="padding:10px 12px">
    <div class="stack-sm">
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        <strong>${esc(vote.targetLeader || 'Head of government')} — ${esc(labelize(vote.type || 'confidence'))}</strong>
        ${tag(survives ? 'Government survives' : 'Government loses confidence', survives ? 'ok' : 'danger')}
        <span class="tag">${esc(monthOf(vote.month))}</span>
      </div>
      <div class="muted">Initiator: ${esc(vote.initiatedByPartyName || '—')} · ${esc(vote.reason || '')}</div>
      <div class="muted">Yes ${esc(String(vote.yesSeats))} · No ${esc(String(vote.noSeats))} · Abstain ${esc(String(vote.abstainSeats))} · Chamber ${esc(String(vote.totalSeats))} · Threshold ${esc(String(vote.majorityThreshold))}</div>
      ${vote.note ? `<div>${esc(vote.note)}</div>` : ''}
      ${vote.constitutionalNote ? `<div class="muted">${esc(vote.constitutionalNote)}</div>` : ''}
      ${rows.length ? `<details><summary class="muted">Party-by-party confidence vote</summary>${dataTable(['Party', 'Vote', { label: 'Seats', right: true }, 'Reason'], rows)}</details>` : ''}
    </div>
  </div>`;
}

function oppositionTab(ov) {
  const actions = safeArray(ov.recentActions);
  const actionCards = actions.length ? `<div class="stack-sm">${actions.map((action) => `<div class="reform-card" style="padding:8px 10px">
    <div class="stack-sm">
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        <strong>${esc(action.partyName || 'Party')}</strong>
        ${tag(ACTION_LABELS[action.type] || labelize(action.type || 'action'), action.tone === 'support' ? 'ok' : 'warn')}
        <span class="tag">${esc(monthOf(action.month))}</span>
        ${Number.isFinite(action.publicSupportPct) ? `<span class="tag">${esc(fmtPct(action.publicSupportPct, 1))} party support</span>` : ''}
        ${action.partyId ? partyProfileButton(action.partyId, 'Profile') : ''}
      </div>
      <div><strong>${esc(action.title || '—')}</strong></div>
      ${action.statement ? `<div class="muted">${esc(action.statement)}</div>` : ''}
      ${action.target ? `<div class="muted">Target: ${esc(action.target)}${action.issue ? ` · Issue: ${esc(labelize(action.issue))}` : ''}</div>` : ''}
    </div>
  </div>`).join('')}</div>` : emptyBox('approval', 'No opposition actions recorded', 'AI opposition parties evaluate government decisions as simulation months advance.');
  const partyList = partyCards(ov.parties, 'No opposition parties', 'Every active party belongs to the governing coalition or no opposition is registered.');
  const confidence = safeArray(ov.confidenceVotes);
  return `<div class="stack-md">
    <div class="grid-4">
      ${statGrid([
        { label: 'Opposition pressure', value: fmtScore(ov.oppositionPressure, 0), sub: 'Derived from approval, record and activity', valueClass: meterClass(ov.oppositionPressure, 35, 65) },
        { label: 'Government approval', value: fmtPct(ov.record.approval, 1), sub: ov.record.summary || '', valueClass: meterClass(ov.record.approval, 35, 65) },
        { label: 'Opposition actions', value: String(actions.length), sub: `${ov.supportActionsThisMonth} support action(s) this month` },
        { label: 'No-confidence', value: ov.canNoConfidence ? 'Available' : 'Not available', sub: ov.system.systemLabel || ov.system.system || '', valueClass: ov.canNoConfidence ? 'pos' : 'warn' }
      ], 4)}
    </div>
    ${sectionBlock('Constitutional rules & opposition powers', `
      <div class="stack-sm">
        <div>${capabilityChips(ov.system)}</div>
        ${noteLine(ov.constitutionalNote || 'Opposition powers follow the national constitutional system.')}
        ${ov.lastConfidenceVote ? `<div class="muted">Latest confidence vote: ${esc(monthOf(ov.lastConfidenceVote.month))} — ${esc(ov.lastConfidenceVote.governmentSurvives ? 'government survived' : 'government lost confidence')} (${esc(String(ov.lastConfidenceVote.yesSeats))}–${esc(String(ov.lastConfidenceVote.noSeats))}).</div>` : ''}
      </div>`, { iconName: 'scale', meta: ov.competitive ? 'Competitive legislature' : 'Non-competitive system' })}
    <div class="split-main-side">
      <div class="stack-md">
        ${sectionBlock('Opposition monitoring & actions', actionCards, { iconName: 'approval', meta: `${actions.length} recent action(s)` })}
        ${confidence.length ? sectionBlock('Confidence & no-confidence votes', `<div class="stack-sm">${confidence.map(confidenceVoteCard).join('')}</div>`, { iconName: 'parliament', meta: `${confidence.length} recorded` }) : ''}
      </div>
      <div class="stack-md">
        ${sectionBlock('Opposition parties', partyList, { iconName: 'parliament', meta: `${ov.parties.length} parties` })}
        ${sectionBlock('Government issues monitored', safeArray(ov.record.issues).length ? `<div class="stack-sm">${ov.record.issues.map((issue) => `<div><div style="display:flex;justify-content:space-between;gap:8px"><strong>${esc(issue.label || 'Issue')}</strong>${tag(`${Math.round((issue.severity || 0) * 100)}% severity`, (issue.severity || 0) >= 0.6 ? 'danger' : (issue.severity || 0) >= 0.35 ? 'warn' : '')}</div><div class="muted">${esc(issue.detail || '')}</div></div>`).join('')}</div>` : emptyBox('policy', 'No major issues flagged', 'The government record is being assessed against economic and governance indicators.'), { iconName: 'policy' })}
      </div>
    </div>
    ${noteLine(ov.source || '')}
  </div>`;
}

function approvalTab(ctx, cid, approval) {
  const history = safeArray(approval.approvalHistory);
  const approvalPoints = history.map((item) => ({ label: item.month ? formatMonth(item.month) : '—', value: Number(item.approval) })).filter((point) => Number.isFinite(point.value));
  const stabilityPoints = history.map((item) => ({ label: item.month ? formatMonth(item.month) : '—', value: Number(item.stability) })).filter((point) => Number.isFinite(point.value));
  const driverRows = safeArray(approval.drivers).map((driver) => `<tr>
    <td>${esc(driver.label || '—')}</td>
    <td class="right mono">${esc(driver.value || '—')}</td>
    <td>${tag(labelize(driver.direction || 'neutral'), driver.direction === 'positive' ? 'ok' : driver.direction === 'negative' ? 'danger' : '')}</td>
  </tr>`);
  const issueRows = safeArray(approval.governmentRecord?.issues).map((issue) => `<tr>
    <td>${esc(issue.label || '—')}</td>
    <td>${tag(`${Math.round((issue.severity || 0) * 100)}%`, (issue.severity || 0) >= 0.6 ? 'danger' : (issue.severity || 0) >= 0.35 ? 'warn' : '')}</td>
    <td class="muted">${esc(issue.detail || '')}</td>
  </tr>`);
  const voteRows = safeArray(approval.recentVotes).map((vote) => `<tr>
    <td class="mono">${esc(monthOf(vote.month))}</td>
    <td>${esc(vote.title || '—')}</td>
    <td>${tag(vote.passed ? 'Passed' : 'Rejected', vote.passed ? 'ok' : 'danger')}</td>
    <td class="right mono">${esc(`${vote.yesSeats ?? '—'}–${vote.noSeats ?? '—'} / ${vote.totalSeats ?? '—'}`)}</td>
    <td class="right mono">${esc(fmtPct(vote.supportPct ?? 0, 1))}</td>
  </tr>`);
  const actionRows = safeArray(approval.recentOppositionActions).map((action) => `<tr>
    <td class="mono">${esc(monthOf(action.month))}</td>
    <td>${esc(action.partyName || '—')}</td>
    <td>${tag(ACTION_LABELS[action.type] || labelize(action.type || 'action'), action.tone === 'support' ? 'ok' : 'warn')}</td>
    <td>${esc(action.title || action.statement || '—')}</td>
  </tr>`);
  return `<div class="stack-md">
    <div class="grid-4">
      ${statGrid([
        { label: 'Government approval', value: fmtPct(approval.approval, 1), sub: approval.approvalLabel || '0–100 index', accent: 'gold', valueClass: meterClass(approval.approval, 35, 65) },
        { label: 'National stability', value: fmtPct(approval.stability, 1), sub: approval.stabilityLabel || '0–100 index', valueClass: meterClass(approval.stability, 35, 65) },
        { label: 'Approval trend', value: `${approval.trend > 0 ? '+' : ''}${fmtScore(approval.trend, 2)}`, sub: 'Change over recent recorded months', valueClass: approval.trend > 0 ? 'pos' : approval.trend < 0 ? 'neg' : '' },
        { label: 'Performance score', value: fmtScore(approval.governmentRecord?.performanceScore ?? 0, 0), sub: 'Derived governance & economy index' }
      ], 4)}
    </div>
    <div class="split-main-side">
      ${sectionBlock('Approval trend', renderLineChartSvg(approvalPoints, { color: '#D5AC68', unitLabel: 'Government approval trend', formatValue: (v) => v.toFixed(0), emptyMessage: 'Advance simulation time to build an approval history. Current value is shown above.' }), { iconName: 'approval', meta: `${approvalPoints.length} point(s)` })}
      ${sectionBlock('Stability trend', renderLineChartSvg(stabilityPoints, { color: '#6C9BC8', unitLabel: 'Stability trend', formatValue: (v) => v.toFixed(0), emptyMessage: 'Advance simulation time to build a stability history. Current value is shown above.' }), { iconName: 'stability', meta: `${stabilityPoints.length} point(s)` })}
    </div>
    <div class="split-main-side">
      ${sectionBlock('Approval drivers', driverRows.length ? dataTable(['Indicator', { label: 'Value', right: true }, 'Direction'], driverRows) : emptyBox('gdp', 'No drivers available', 'Economic and governance indicators feed the approval model.'), { iconName: 'gdp' })}
      ${sectionBlock('Government record issues', issueRows.length ? dataTable(['Issue', 'Severity', 'Detail'], issueRows) : emptyBox('policy', 'No issues recorded', 'Government performance is assessed against economic, integrity and service indicators.'), { iconName: 'policy' })}
    </div>
    <div class="split-main-side">
      ${sectionBlock('Recent parliamentary votes', voteRows.length ? dataTable(['Month', 'Proposal', 'Result', { label: 'Yes–No / chamber', right: true }, { label: 'Support', right: true }], voteRows) : emptyBox('parliament', 'No votes recorded', 'Parliamentary divisions are shown once legislation is tabled.'), { iconName: 'parliament' })}
      ${sectionBlock('Recent opposition actions', actionRows.length ? dataTable(['Month', 'Party', 'Action', 'Title'], actionRows) : emptyBox('approval', 'No opposition actions', 'AI opposition monitoring appears as months advance.'), { iconName: 'approval' })}
    </div>
    ${sectionBlock('Coalition support', `
      ${ledgerRow('Coalition public support', esc(`${fmtScore(approval.coalitionSupport ?? 0, 2)}%`))}
      ${ledgerRow('Government approval', esc(fmtPct(approval.approval, 1)))}
      ${ledgerRow('Summary', esc(approval.governmentRecord?.summary || '—'))}
      ${noteLine(approval.source || '')}
    `, { iconName: 'crown' })}
  </div>`;
}

export const oppositionWindow = {
  id: 'opposition',
  title: 'Opposition & Government Approval',
  subtitle: 'Opposition monitoring, scrutiny actions, confidence votes and approval',
  icon: 'approval',
  size: 'wide',
  tabs: [
    { id: 'opposition', label: 'Opposition', icon: 'parliament' },
    { id: 'approval', label: 'Government approval', icon: 'approval' }
  ],
  defaultTab: 'opposition',
  defaultState: () => ({}),
  headerTags(ctx, st) {
    const cid = activeCountryId(ctx, st);
    const ov = getOppositionOverview(ctx.world, cid);
    if (!ov) return '';
    return `<span class="tag ${ov.canNoConfidence ? 'gold' : 'warn'}">${ov.canNoConfidence ? 'No-confidence available' : 'No-confidence unavailable'}</span><span class="tag">${esc(fmtPct(ov.record.approval, 1))} approval</span>`;
  },
  render(ctx, st, params, tab) {
    const cid = activeCountryId(ctx, st);
    const ov = getOppositionOverview(ctx.world, cid);
    const approval = getGovernmentApprovalOverview(ctx.world, cid);
    if (!ov || !approval) return emptyBox('approval', 'No opposition data', 'Select a country in an active campaign to monitor opposition and approval.');
    if (tab === 'approval') return approvalTab(ctx, cid, approval);
    return oppositionTab(ov);
  },
  actions: {
    ...navigationActions(),
    'open-party'(ctx, st, ds) {
      return openPartyResult(ctx, st, ds.party);
    }
  }
};

/* ------------------------------------------------------------------ */
/* Parliament, votes & coalition window                                */
/* ------------------------------------------------------------------ */

function chamberHemicycle(ov, partiesOv) {
  const total = Number(ov.parliament.totalSeats) || 100;
  const byId = new Map((partiesOv?.parties || []).map((party) => [String(party.id), party]));
  const chartParties = safeArray(ov.composition).map((entry) => {
    const party = byId.get(String(entry.partyId));
    return {
      name: entry.partyName,
      ideology: party?.ideologyPosition ?? 0,
      supportPct: total > 0 ? ((Number(entry.seats) || 0) / total) * 100 : 0,
      color: entry.color || party?.color || ideologyColor(party?.ideologyPosition ?? 0)
    };
  }).filter((entry) => entry.name);
  return renderParliamentHemicycleSvg(chartParties, total);
}

function parliamentTab(ov, partiesOv) {
  const coalitionIds = new Set((ov.coalitionPartyIds || []).map(String));
  const byId = new Map((partiesOv?.parties || []).map((party) => [String(party.id), party]));
  const rows = safeArray(ov.composition).map((entry) => {
    const party = byId.get(String(entry.partyId));
    const inCoalition = coalitionIds.has(String(entry.partyId));
    const seatsCell = entry.seatsUnknown ? tag('Unknown', 'warn') : esc(String(entry.seats ?? 0));
    const roleCell = entry.seatsUnknown
      ? roleTag(party || { role: 'unknown' })
      : entry.seats === 0
        ? (party ? roleTag(party) : tag('No seats', ''))
        : (party ? roleTag(party) : (inCoalition ? tag('Coalition', 'ok') : tag('Opposition', 'warn')));
    return `<tr>
      <td>${party ? partyNameHtml(party) : esc(entry.partyName)}<div class="muted" style="font-size:11px">${esc(entry.abbreviation || party?.abbreviation || '')}</div></td>
      <td>${party ? leaderHtml(party) : '—'}</td>
      <td>${party ? ideologyHtml(party) : '—'}</td>
      <td class="right mono">${seatsCell}</td>
      <td class="right mono">${Number.isFinite(entry.votePct) ? esc(fmtPct(entry.votePct, 1)) : '—'}</td>
      <td>${roleCell}${party?.recentActivity ? `<div class="muted" style="font-size:11px">${esc(labelize(party.recentActivity.type || 'activity'))}: ${esc(party.recentActivity.detail || '')}</div>` : ''}</td>
      <td>${party ? partyProfileButton(party.id) : ''}</td>
    </tr>`;
  });
  const lawRows = safeArray(ov.recentLaws).map((law) => `<tr>
    <td class="mono">${esc(monthOf(law.month))}</td>
    <td><strong>${esc(law.title || '—')}</strong><div class="muted">${esc(law.department || labelize(law.ministryId || ''))}</div></td>
    <td>${esc(law.sponsorPartyName || '—')}</td>
    <td>${tag(law.passed === false ? 'Rejected' : 'Enacted', law.passed === false ? 'danger' : 'ok')}</td>
    <td class="right mono">${esc(`${law.yesSeats ?? '—'}–${law.noSeats ?? '—'}`)}</td>
  </tr>`);
  const seatsUnknown = Boolean(ov.parliament.seatsUnknown && !ov.parliament.totalSeats);
  return `<div class="stack-md">
    <div class="split-main-side">
      <section class="section-block">
        <div class="section-head"><h3>${esc(ov.parliament.name || 'Parliament')}</h3><span class="section-head-meta">${esc(String(ov.composition.length))} parties · ${seatsUnknown ? 'seat total unknown' : `${esc(String(ov.parliament.totalSeats))} seats${ov.parliament.modeled ? ' · modeled size' : ''}`}</span></div>
        <div class="section-body">${chamberHemicycle(ov, partiesOv)}</div>
      </section>
      <div class="stack-md">
        <div class="grid-2">
          ${statGrid([
            { label: 'Coalition seats', value: seatsUnknown ? 'Unknown' : `${ov.coalitionSeats} / ${ov.parliament.totalSeats}`, sub: seatsUnknown ? 'Seat verification unavailable' : (ov.hasMajority ? 'Commands majority' : 'Below majority'), accent: ov.hasMajority ? 'pos' : 'warn' },
            { label: 'Opposition seats', value: seatsUnknown ? 'Unknown' : `${ov.oppositionSeats} / ${ov.parliament.totalSeats}`, sub: seatsUnknown ? 'Seat verification unavailable' : `Majority threshold ${ov.majorityThreshold}` }
          ], 2)}
        </div>
        ${sectionBlock('Legislative context', `
          ${ledgerRow('Constitutional system', esc(ov.system.systemLabel || ov.system.system || '—'))}
          ${ledgerRow('Parliamentary confidence', esc(ov.system.parliamentaryConfidence ? 'Required for the government' : 'Not part of this constitutional system'))}
          ${ledgerRow('Seat verification', esc(compositionLabel(ov.parliament.compositionStatus)))}
          ${ledgerRow('Latest vote', esc(ov.latestVote ? `${ov.latestVote.title} (${ov.latestVote.passed ? 'passed' : 'rejected'})` : 'No vote recorded yet'))}
          ${ledgerRow('Votes in record', esc(String(ov.voteCount)))}
          ${ledgerRow('Representation source', esc(ov.parliament.source || '—'))}
          ${noteLine(ov.legislativeNote || '')}
          ${noteLine('The government does not automatically win parliamentary votes. Parties vote independently by ideology, programme, coalition agreement, opinion and interests; a government without a majority must negotiate, amend or accept defeat.')}
        `, { iconName: 'scale' })}
      </div>
    </div>
    ${sectionBlock('Chamber composition', rows.length ? dataTable(['Party', 'Leader', 'Platform', { label: 'Seats', right: true }, { label: 'Vote share', right: true }, 'Role & recent activity', ''], rows) : emptyBox('parliament', 'No chamber composition', 'No parties or seats are recorded for this parliament.'), { iconName: 'parliament', meta: ov.parliament.lastElectionDate ? `Election ${formatDate(ov.parliament.lastElectionDate)}` : 'Latest simulation allocation' })}
    ${sectionBlock('Recent laws & proposals', lawRows.length ? dataTable(['Month', 'Law / proposal', 'Sponsor', 'Status', { label: 'Yes–No', right: true }], lawRows) : emptyBox('policy', 'No legislation yet', 'Passed and rejected proposals appear here as votes are held.'), { iconName: 'policy', meta: `${ov.recentLaws.length} record(s)` })}
  </div>`;
}

function votePartyDetails(vote) {
  const rows = safeArray(vote.partyVotes).map((entry) => `<tr>
    <td>${esc(entry.partyName || entry.partyId || '—')}${entry.coalition ? ` ${tag('Coalition', 'ok')}` : ''}${entry.isSponsor ? ` ${tag('Sponsor', 'gold')}` : ''}</td>
    <td>${voteBadge(entry.vote)}${entry.rebellion ? ` ${tag('Rebellion', 'danger')}` : ''}${entry.whipped ? ` ${tag('Whipped', '')}` : ''}</td>
    <td class="right mono">${esc(String(entry.seats ?? 0))}</td>
    <td class="muted">${esc(entry.reason || '')}</td>
  </tr>`);
  const names = (list, fallback) => safeArray(list).length ? safeArray(list).map((item) => item.partyName || item).join(', ') : fallback;
  return `<div class="stack-sm">
    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
      <strong>${esc(vote.title || 'Parliamentary vote')}</strong>
      ${voteBadge(vote.result || (vote.passed ? 'passed' : 'rejected'))}
      <span class="tag">${esc(monthOf(vote.month))}</span>
      ${vote.sponsor ? `<span class="tag">${esc(labelize(vote.sponsor))}</span>` : ''}
      ${vote.sponsorPartyName ? `<span class="tag">${esc(vote.sponsorPartyName)}</span>` : ''}
    </div>
    <div class="muted">Responsible: ${esc(vote.responsibleMinister || '—')} · ${esc(vote.department || labelize(vote.ministryId || 'government'))}</div>
    ${vote.politicalExplanation || vote.explanation ? `<div><span class="muted">Political explanation:</span> ${esc(vote.politicalExplanation || vote.explanation)}</div>` : ''}
    <div><span class="muted">Financial impact:</span> ${esc(vote.financialImpact?.summary || '—')}${vote.financialImpact?.budgetEffect ? ` — ${esc(vote.financialImpact.budgetEffect)}` : ''}${Number(vote.financialImpact?.costUsd) > 0 ? ` (${esc(fmtCompactUsd(vote.financialImpact.costUsd))})` : ''}</div>
    ${safeArray(vote.expectedConsequences).length ? `<div><span class="muted">Expected consequences:</span><ul style="margin:4px 0 0 18px;padding:0">${safeArray(vote.expectedConsequences).map((item) => `<li>${esc(item)}</li>`).join('')}</ul></div>` : ''}
    ${safeArray(vote.concessions).length ? `<div><span class="muted">Concessions:</span> ${esc(safeArray(vote.concessions).join('; '))}</div>` : ''}
    <div>${meterBlock({ label: 'Chamber support', value: vote.supportPct ?? 0, cls: (vote.supportPct ?? 0) >= 50 ? 'pos' : 'warn', valueText: `${fmtPct(vote.supportPct ?? 0, 1)} · ${vote.yesSeats ?? '—'} yes / ${vote.noSeats ?? '—'} no / ${vote.abstainSeats ?? 0} abstain` })}</div>
    <div class="muted">Threshold ${esc(String(vote.majorityThreshold ?? '—'))} of ${esc(String(vote.totalSeats ?? '—'))} seats.</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap">${tag(`Support: ${names(vote.supportingParties, 'none')}`, 'ok')}${tag(`Oppose: ${names(vote.opposingParties, 'none')}`, 'danger')}${safeArray(vote.abstainingParties).length ? tag(`Abstain: ${names(vote.abstainingParties, 'none')}`, 'warn') : ''}</div>
    ${vote.constitutionalNote ? `<div class="muted">${esc(vote.constitutionalNote)}</div>` : ''}
    ${rows.length ? `<details><summary class="muted">Party-by-party division</summary>${dataTable(['Party', 'Vote', { label: 'Seats', right: true }, 'Reason'], rows)}</details>` : ''}
  </div>`;
}

function votesTab(ov) {
  const votes = safeArray(ov.votes);
  if (!votes.length) return emptyBox('parliament', 'No parliamentary votes recorded', 'Votes appear when the government or AI parties table legislation or a major decision is submitted to parliament.');
  return `<div class="stack-md">
    ${sectionBlock('Latest division', `<div class="reform-card" style="padding:12px">${votePartyDetails(votes[0])}</div>`, { iconName: 'policy', meta: votes[0].month ? formatMonth(votes[0].month) : '' })}
    ${sectionBlock('Earlier divisions', votes.length > 1 ? `<div class="stack-sm">${votes.slice(1).map((vote) => `<div class="reform-card" style="padding:10px 12px">${votePartyDetails(vote)}</div>`).join('')}</div>` : `<p class="muted">No earlier divisions recorded yet.</p>`, { iconName: 'history', meta: `${votes.length - 1} earlier` })}
    ${noteLine('Each division records the proposal, responsible minister or department, political explanation, financial impact, expected consequences, party positions and the result. Parties decide independently from their ideology, programme, coalition agreement, public opinion and interests.')}
  </div>`;
}

function coalitionsTab(ctx, cid, ov, coal) {
  const active = coal?.activeAgreement || coal?.agreement || null;
  const commitments = safeArray(active?.policyCommitments);
  const violations = safeArray(coal?.violations);
  const negotiationRows = safeArray(coal?.negotiations).map((item) => `<tr>
    <td class="mono">${esc(monthOf(item.month))}</td>
    <td>${esc(item.chosen?.partyNames?.join(', ') || item.requestedPartyIds?.join(', ') || '—')}</td>
    <td class="right mono">${esc(String(item.chosen?.seats ?? '—'))} / ${esc(String(item.chosen?.totalSeats ?? '—'))}</td>
    <td>${tag(item.chosen?.majority ? 'Majority' : 'Minority', item.chosen?.majority ? 'ok' : 'warn')}</td>
    <td>${tag(item.status || '—', item.status === 'agreed' ? 'ok' : '')}</td>
    <td class="right mono">${esc(fmtScore(item.confidenceScore ?? item.chosen?.projectedConfidence ?? 0, 0))}</td>
  </tr>`);
  const optionCardsHtml = safeArray(coal?.options).map((option, index) => {
    const current = option.partyIds.length === (coal.coalitionPartyIds || []).length && option.partyIds.every((id) => (coal.coalitionPartyIds || []).map(String).includes(String(id)));
    return `<div class="reform-card" style="padding:10px 12px">
      <div class="stack-sm">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          <strong>${esc((option.partyNames || []).join(' + '))}</strong>
          ${tag(option.majority ? 'Majority' : 'Minority', option.majority ? 'ok' : 'warn')}
          ${current ? tag('Current coalition', 'gold') : ''}
          ${option.rounds ? `<span class="tag">${esc(String(option.rounds))} negotiation round(s)</span>` : ''}
        </div>
        <div class="muted">${esc(String(option.seats))} / ${esc(String(option.totalSeats))} seats (${esc(fmtPct(option.sharePct ?? 0, 1))}) · compatibility ${esc(fmtScore(option.compatibility ?? 0, 0))} · stability ${esc(fmtScore(option.stabilityScore ?? 0, 0))} · projected confidence ${esc(fmtScore(option.projectedConfidence ?? 0, 0))}</div>
        ${option.note ? `<div class="muted">${esc(option.note)}</div>` : ''}
        <div><button type="button" class="btn btn-sm ${current ? 'btn-secondary' : 'btn-primary'}" data-action="negotiate-coalition" data-option="${index}" ${!ov.system.competitiveLegislature ? 'disabled' : ''}>${current ? 'Reconfirm / renegotiate coalition' : 'Negotiate this coalition'}</button></div>
      </div>
    </div>`;
  }).join('');
  const cabinetRows = safeArray(coal?.cabinet?.ministers).map((minister) => `<tr>
    <td>${esc(minister.title || labelize(minister.portfolio || ''))}</td>
    <td>${esc(minister.partyName || 'Non-partisan')}${minister.modeled ? ` ${tag('modeled', 'gold')}` : ''}</td>
  </tr>`);
  return `<div class="stack-md">
    <div class="grid-4">
      ${statGrid([
        { label: 'Coalition seats', value: `${coal.coalitionSeats} / ${coal.totalSeats}`, sub: coal.hasMajority ? `Majority (threshold ${coal.majorityThreshold})` : `Below majority (${coal.majorityThreshold} needed)`, accent: coal.hasMajority ? 'pos' : 'warn' },
        { label: 'Opposition seats', value: `${coal.oppositionSeats} / ${coal.totalSeats}`, sub: `${coal.oppositionSeats} seats outside government` },
        { label: 'Confidence score', value: fmtScore(coal.confidenceScore, 0), sub: active ? `Status: ${labelize(active.status || '—')}` : 'No active agreement', valueClass: meterClass(coal.confidenceScore, 35, 65) },
        { label: 'Coalition discipline', value: `${fmtScore(coal.disciplinePct, 0)}%`, sub: `${violations.length} violation(s) recorded` }
      ], 4)}
    </div>
    ${sectionBlock('Constitutional coalition model', `
      ${ledgerRow('System', esc(coal.system.systemLabel || coal.system.system || '—'))}
      ${ledgerRow('Coalition model', esc(String(coal.coalitionModel || '—').replace(/-/g, ' ')))}
      ${ledgerRow('Agreement', active ? `${esc(active.id)} ${tag(active.status || '—', active.status === 'active' ? 'ok' : 'warn')}` : 'No agreement recorded')}
      ${ledgerRow('Coalition parties', esc((coal.coalitionPartyNames || []).join(', ') || '—'))}
      ${ledgerRow('Formed', esc(active?.formedMonth ? formatMonth(active.formedMonth) : '—'))}
      ${noteLine(coal.constitutionalNote || '')}
      ${noteLine('Coalition partners are bound by the negotiated agreement in the vote model. A major policy disagreement, repeated violations or a lost majority can reduce confidence; mature simulations may collapse the coalition and trigger negotiations or an early election where the constitution permits.')}
    `, { iconName: 'scale' })}
    <div class="split-main-side">
      <div class="stack-md">
        ${active ? sectionBlock('Active agreement', `
          <div class="stack-sm">
            ${meterBlock({ label: 'Agreement confidence', value: active.confidenceScore ?? 0, cls: (active.confidenceScore ?? 0) >= 60 ? 'pos' : (active.confidenceScore ?? 0) >= 35 ? 'warn' : 'danger', valueText: fmtScore(active.confidenceScore ?? 0, 0) })}
            ${meterBlock({ label: 'Discipline', value: active.disciplinePct ?? 0, cls: (active.disciplinePct ?? 0) >= 60 ? 'pos' : 'warn', valueText: `${fmtScore(active.disciplinePct ?? 0, 0)}%` })}
            ${ledgerRow('Majority', esc(`${active.coalitionSeats} / ${active.totalSeats} seats (${active.majority ? 'majority' : 'minority'})`))}
            ${ledgerRow('Confidence vote required', esc(active.confidenceVoteRequired ? 'Yes — parliamentary system' : 'No — separate executive'))}
            ${ledgerRow('Source', esc(active.source || '—'))}
            ${safeArray(active.terms).length ? `<div><strong>Agreement terms</strong><ul style="margin:4px 0 0 18px;padding:0">${safeArray(active.terms).map((term) => `<li>${esc(term)}</li>`).join('')}</ul></div>` : ''}
            ${commitments.length ? `<div><strong>Policy commitments</strong><div class="stack-sm" style="margin-top:4px">${commitments.map((item) => `<div class="muted">${esc(item.title || item.issue || '—')}${item.source ? ` · ${esc(item.source)}` : ''}</div>`).join('')}</div></div>` : ''}
          </div>`, { iconName: 'handshake', meta: `${active.singleParty ? 'Single-party government' : 'Multi-party coalition'}` }) : emptyBox('handshake', 'No coalition agreement', 'No active coalition agreement is recorded for this government.')}
        ${sectionBlock('Agreement violations', violations.length ? dataTable(['Month', 'Party', 'Vote', 'Bill', 'Detail'], violations.slice().reverse().map((violation) => `<tr><td class="mono">${esc(monthOf(violation.month))}</td><td>${esc(violation.partyName || '—')}</td><td>${voteBadge(violation.vote)}</td><td>${esc(violation.billTitle || '—')}</td><td class="muted">${esc(violation.detail || '')}</td></tr>`)) : emptyBox('scale', 'No violations recorded', 'Coalition parties have voted with the agreement on recorded divisions.'), { iconName: 'scale', meta: `${violations.length} violation(s)` })}
      </div>
      <div class="stack-md">
        ${sectionBlock('Possible coalitions', optionCardsHtml || emptyBox('parliament', 'No coalition options', 'No eligible combinations are available for negotiation.'), { iconName: 'parliament', meta: `${coal.options?.length || 0} option(s)` })}
        ${sectionBlock('Negotiation record', negotiationRows.length ? dataTable(['Month', 'Parties', { label: 'Seats', right: true }, 'Type', 'Status', { label: 'Confidence', right: true }], negotiationRows) : emptyBox('history', 'No negotiations recorded', 'AI and player-initiated coalition negotiations are archived here.'), { iconName: 'history' })}
      </div>
    </div>
    ${sectionBlock('Cabinet allocation', cabinetRows.length ? dataTable(['Portfolio', 'Party'], cabinetRows) : emptyBox('crown', 'No cabinet formed', 'A cabinet is allocated among coalition partners by modeled seat weight when a government is formed.'), { iconName: 'crown', meta: cabinetRows.length ? `${cabinetRows.length} portfolios` : '' })}
  </div>`;
}

export const parliamentWindow = {
  id: 'parliament',
  title: 'Parliament',
  subtitle: 'Chamber composition, parliamentary votes and coalition negotiations',
  icon: 'parliament',
  size: 'wide',
  tabs: [
    { id: 'parliament', label: 'Parliament', icon: 'parliament' },
    { id: 'votes', label: 'Votes', icon: 'policy' },
    { id: 'coalitions', label: 'Coalitions', icon: 'handshake' }
  ],
  defaultTab: 'parliament',
  defaultState: () => ({}),
  headerTags(ctx, st) {
    const cid = activeCountryId(ctx, st);
    const ov = getParliamentOverview(ctx.world, cid);
    if (!ov) return '';
    return `<span class="tag ${ov.hasMajority ? 'ok' : 'warn'}">${ov.hasMajority ? 'Majority' : 'No majority'}</span><span class="tag">${esc(String(ov.voteCount))} vote(s)</span>`;
  },
  render(ctx, st, params, tab) {
    const cid = activeCountryId(ctx, st);
    const ov = getParliamentOverview(ctx.world, cid);
    const partiesOv = getPoliticalPartiesOverview(ctx.world, cid);
    const coal = getCoalitionOverview(ctx.world, cid);
    if (!ov || !coal) return emptyBox('parliament', 'No parliament data', 'Select a country in an active campaign to review its parliament and coalitions.');
    const seatsUnknown = Boolean(ov.parliament.seatsUnknown && !ov.parliament.totalSeats);
    const headerStats = `<div class="grid-4">
      ${statGrid([
        { label: 'Chamber', value: ov.parliament.name || 'Parliament', sub: seatsUnknown ? 'seat total unknown' : `${ov.parliament.totalSeats} seats${ov.parliament.modeled ? ' (modeled)' : ''}`, accent: 'gold' },
        { label: 'Coalition seats', value: seatsUnknown ? 'Unknown' : `${ov.coalitionSeats} / ${ov.parliament.totalSeats}`, sub: seatsUnknown ? 'Composition unavailable' : (ov.hasMajority ? 'Commands majority' : 'No majority'), accent: ov.hasMajority ? 'pos' : 'warn' },
        { label: 'Opposition seats', value: seatsUnknown ? 'Unknown' : `${ov.oppositionSeats} / ${ov.parliament.totalSeats}`, sub: `${ov.composition.filter((item) => !(ov.coalitionPartyIds || []).map(String).includes(String(item.partyId))).length} parties outside government` },
        { label: 'Votes recorded', value: String(ov.voteCount), sub: ov.lastVoteMonth ? `Latest ${formatMonth(ov.lastVoteMonth)}` : 'No divisions yet' }
      ], 4)}
    </div>`;
    if (tab === 'votes') return `<div class="stack-md">${headerStats}${votesTab(ov)}</div>`;
    if (tab === 'coalitions') return `<div class="stack-md">${headerStats}${coalitionsTab(ctx, cid, ov, coal)}</div>`;
    return `<div class="stack-md">${headerStats}${parliamentTab(ov, partiesOv)}</div>`;
  },
  actions: {
    ...navigationActions(),
    'open-party'(ctx, st, ds) {
      return openPartyResult(ctx, st, ds.party);
    },
    'negotiate-coalition'(ctx, st, ds) {
      const cid = activeCountryId(ctx, st);
      const coal = getCoalitionOverview(ctx.world, cid);
      const index = Number(ds.option);
      const option = Number.isInteger(index) ? coal?.options?.[index] : null;
      if (!option) return { message: 'Coalition option not found.', kind: 'err' };
      if (!coal.system.competitiveLegislature) return { message: 'Coalition bargaining is not modelled under this non-competitive constitutional system.', kind: 'warn' };
      const month = ctx.month || (ctx.date ? String(ctx.date).slice(0, 7) : '2026-01');
      const res = negotiateCoalition(ctx.world, cid, month, { partyIds: option.partyIds, initiatedBy: 'player-government' });
      if (!res?.ok) return resultFeedback(res, 'Coalition negotiation failed.');
      const names = res.agreement?.coalitionPartyNames?.join(' + ') || option.partyNames.join(' + ');
      return {
        message: `Coalition negotiation concluded: ${names} (${res.agreement?.coalitionSeats ?? option.seats}/${res.agreement?.totalSeats ?? option.totalSeats} seats). ${res.agreement?.majority ? 'The coalition commands a majority.' : 'The coalition does not command a majority and must negotiate support case by case.'}`,
        kind: res.agreement?.majority ? 'ok' : 'warn',
        toast: true
      };
    }
  }
};

/* ------------------------------------------------------------------ */
/* Shared navigation actions                                           */
/* ------------------------------------------------------------------ */

function openPartyResult(ctx, st, partyId) {
  const cid = activeCountryId(ctx, st);
  if (!cid || !partyId) return { message: 'Select a party first.', kind: 'err' };
  return {
    open: 'partyProfile',
    openOptions: { key: `party:${cid}:${partyId}`, params: { partyId: String(partyId) }, state: { partyId: String(partyId), tab: 'overview' } }
  };
}

function navigationActions() {
  return {
    'open-parties'() {
      return { open: 'parties' };
    },
    'open-parliament'() {
      return { open: 'parliament' };
    },
    'open-opposition'() {
      return { open: 'opposition' };
    }
  };
}
