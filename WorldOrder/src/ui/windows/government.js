/**
 * Government (Politics) window — leader & cabinet, parliament & coalition,
 * policy controls, elections calendar/forecast/history and political reforms.
 */

import { icon, leaderSilhouetteSvg } from '../icons.js?v=35';
import {
  esc, fmtCompactUsd, fmtPct, fmtScore, ideologyLabel, ideologyColor, meterClass
} from '../format.js?v=35';
import { renderParliamentHemicycleSvg } from '../charts.js?v=35';
import {
  dataTable, emptyBox, ledgerRow, meterBlock, ministryRow, noteLine,
  optionCards, sectionBlock, sliderControl, statTile, tag
} from '../components.js?v=35';
import {
  setGovernmentForm, registerPlayerParty, getPoliticalCapabilities, holdElection, setElectionCycle, enactPoliticalReform, getElectionProcedure, ensurePartyModels
} from '../../politics.js?v=19';
import { updatePopulationPolicy } from '../../population.js?v=14';
import { calculateMonthlyBudget, updateFiscalPolicy, updateMinistryShare, MINISTRIES } from '../../economy.js?v=15';
import { daysUntilDeadline } from '../../clock.js?v=13';
import { formatDate, formatMonth } from './helpers.js?v=38';
import { labelize } from './statecraft-common.js?v=36';

const FORMS = [
  'Presidential republic', 'Parliamentary republic', 'Semi-presidential republic',
  'Constitutional monarchy', 'Absolute monarchy', 'Single-party government',
  'Military government', 'Other / unspecified'
];
const ELECTORAL_REGIMES = new Set(['Electoral democracy', 'Liberal democracy', 'Electoral autocracy']);

const REFORMS = [
  {
    id: 'antiCorruption',
    title: 'Anti-corruption drive',
    description: 'Independent audits, procurement transparency and oversight institutions. Slow to deliver, but it hardens state capacity.',
    effect: 'Approval −0.5 · Stability +1 · Eases monthly corruption pressure',
    cost: 'No direct fiscal outlay'
  },
  {
    id: 'democraticOpening',
    title: 'Democratic opening',
    description: 'Expands competitive politics and civil liberties. Completing the agenda reclassifies the regime as an electoral democracy.',
    effect: 'Approval +1 · Stability −1 · Regime may become an electoral democracy at 100%',
    cost: 'No direct fiscal outlay'
  },
  {
    id: 'laborRights',
    title: 'Labour rights expansion',
    description: 'Strengthens collective bargaining and workplace protections, gradually reducing structural unemployment.',
    effect: 'Approval −0.5 · Stability −1 · Electorate shifts left · Unemployment eases over time',
    cost: 'No direct fiscal outlay'
  }
];

function partyColor(party) {
  return party.color || ideologyColor(party.ideology);
}

function seatsFor(party, parties, totalSeats = 100) {
  if (party.seatsUnknown) return null;
  if (Number.isFinite(party.seats) && (party.realWorldData || party.seats > 0 || party.source === 'Player-registered party')) return party.seats;
  if (Number.isFinite(party.seats) && !party.realWorldData && party.seats > 0) return party.seats;
  const total = parties.reduce((sum, item) => sum + (Number(item.supportPct) || 0), 0) || 1;
  return Math.round(((party.supportPct || 0) / total) * totalSeats);
}

function partyLogoSrc(party) {
  return party?.logo ? String(party.logo).replace(/^http:\/\//i, 'https://') : null;
}

function partyMark(party, size = 10) {
  const src = partyLogoSrc(party);
  if (!src) return `<span class="party-swatch" style="background:${esc(partyColor(party))};display:inline-block;width:${size}px;height:${size}px;vertical-align:middle;margin-right:6px"></span>`;
  return `<img class="party-logo" src="${esc(src)}" alt="" loading="lazy" style="width:${size + 10}px;height:${size + 10}px" onerror="this.style.display='none';this.nextElementSibling.style.display='inline-block'"><span class="party-swatch" style="display:none;background:${esc(partyColor(party))};width:${size}px;height:${size}px;vertical-align:middle;margin-right:6px"></span>`;
}

function partyRole(party, inCoalition) {
  if (party.dissolved) return tag('Dissolved', 'danger');
  if (party.eligible === false) return tag('Inactive', 'warn');
  if (inCoalition || party.inGovernment || party.role === 'governing') return tag('In government', 'ok');
  if (party.role === 'aligned') return tag('Aligned bloc', 'blue');
  if (party.role === 'opposition') return tag('Opposition', 'warn');
  if (party.role === 'extra-parliamentary') return tag('Extra-parliamentary', '');
  return tag('Status unknown', '');
}

function partyLeader(party) {
  if (!party.leader) return tag('Unknown', 'warn');
  return `${esc(party.leader)}${party.leaderModeled ? ` ${tag('modeled', 'gold')}` : ''}`;
}

function partyIdeology(party) {
  if (party.ideologyKnown === false || (!party.ideology && !party.ideologyLabel)) return tag('Unknown', 'warn');
  return esc(party.ideologies?.length ? party.ideologies.join(', ') : (party.ideologyLabel || ideologyLabel(party.ideology)));
}

function partySupport(party) {
  return Number.isFinite(party.supportPct) ? esc(fmtPct(party.supportPct, 1)) : tag('Unknown', 'warn');
}

function partySeatsLabel(party, parties, totalSeats) {
  const seats = seatsFor(party, parties, totalSeats);
  return seats == null ? tag('Unknown', 'warn') : esc(String(seats));
}

function chamberLabel(gov, count) {
  const total = Number(gov.parliament?.seats) || 0;
  if (!total) return 'Unknown';
  return `${count} / ${total}`;
}

function compositionStatusLabel(status) {
  const labels = {
    verified: 'Verified — party seat records match the chamber total',
    partial: 'Partial — some party seats are unverified',
    unavailable: 'Unavailable — seats are not verified and not modeled',
    simulated: 'Simulated election result',
    modeled: 'Modeled allocation'
  };
  return labels[status] || status || '—';
}

function governmentTab(country) {
  const gov = country.government || {};
  const parties = gov.parties || [];
  const coalitionIds = new Set(gov.coalitionPartyIds || []);
  const rulingParties = parties.filter((party) => coalitionIds.has(party.id));
  const regime = gov.simulatedRegime || gov.regimeClassification || gov.politicalSystem || '—';
  const currentForm = gov.formOfGovernment || '';
  const budget = calculateMonthlyBudget(country);

  const coalitionTags = rulingParties.length
    ? rulingParties.map((party) => `<span class="hemicycle-legend-item"><span class="party-swatch" style="background:${partyColor(party)}"></span>${esc(party.name)}</span>`).join('')
    : '<span class="muted">No parties registered</span>';

  const portfolioRows = MINISTRIES.map(([key, label]) => `<tr>
    <td>${esc(label)}</td>
    <td class="right mono">${esc(fmtPct((country.economy.fiscal.ministryShares?.[key] ?? 0) * 100, 1))}</td>
    <td class="right mono">${esc(budget ? fmtCompactUsd(budget.ministries[key]) : '—')}</td>
  </tr>`);
  const cabinet = gov.cabinet;
  const cabinetRows = (cabinet?.ministers || []).map((minister) => `<tr>
    <td>${esc(minister.title || minister.portfolio)}</td>
    <td>${esc(minister.partyName || 'Non-partisan')}</td>
    <td>${tag(cabinet.formedBy === 'election' ? 'Appointed after election' : 'Appointed', 'pos')} ${tag('modeled allocation', 'gold')}</td>
  </tr>`);

  return `<div class="stack-md">
    <div class="leader-card">
      <div class="leader-portrait">${leaderSilhouetteSvg()}</div>
      <div style="flex:1;min-width:0">
        <div class="cp-kicker">${esc(gov.headOfGovernment?.title || 'Head of government')}</div>
        <div class="nation-hero-title" style="font-size:21px">${esc(gov.leader || 'No leader recorded')}</div>
        <div class="nation-hero-sub">${esc(currentForm || 'Form of government unspecified')}${gov.leaderSinceYear ? ` · In office since ${gov.leaderSinceYear}` : ''}</div>
        <div class="nation-hero-tags" style="margin-top:8px">
          ${tag(regime, 'gold')}
          ${gov.politicalSystem ? tag(gov.politicalSystem, 'blue') : ''}
          ${gov.regimeYear ? tag(`${gov.regimeYear} classification`) : ''}
        </div>
      </div>
      <div style="display:flex;gap:16px;align-items:center">
        ${miniMetric('Approval', gov.approval)}
        ${miniMetric('Stability', gov.stability)}
      </div>
    </div>
    <div class="grid-4">
      ${statTile({ label: 'Government approval', value: Number.isFinite(gov.approval) ? fmtScore(gov.approval, 1) : '—', sub: 'Index 0–100', valueClass: meterClass(gov.approval, 35, 65), accent: Number.isFinite(gov.approval) && gov.approval < 35 ? 'danger' : 'gold' })}
      ${statTile({ label: 'National stability', value: Number.isFinite(gov.stability) ? fmtScore(gov.stability, 1) : '—', sub: 'Index 0–100', valueClass: meterClass(gov.stability, 35, 65), accent: Number.isFinite(gov.stability) && gov.stability < 35 ? 'danger' : 'blue' })}
      ${statTile({ label: 'Control of corruption', value: Number.isFinite(gov.integrity) ? fmtScore(gov.integrity, 1) : '—', sub: gov.integrityYear ? `Observed ${gov.integrityYear}` : 'Integrity index' })}
      ${statTile({ label: 'Protests recorded', value: String(gov.protests ?? 0), sub: gov.lastProtestMonth ? `Last ${formatMonth(gov.lastProtestMonth)}` : 'No recent unrest', valueClass: gov.protests > 0 ? 'warn' : '' })}
    </div>
    <div class="split-main-side">
      ${sectionBlock('Form of government', `
        ${optionCards(FORMS.map((form) => ({ value: form, title: form, subtitle: form === currentForm ? 'Current constitutional form' : 'Change constitutional form' })), currentForm, { action: 'set-form' })}
        ${noteLine('Changing the constitutional form takes effect immediately; executive-legislative dynamics remain represented through the regime classification.')}
      `, { iconName: 'government', meta: 'Select a constitutional form' })}
      <div class="stack-md">
        ${sectionBlock('Executive & coalition', `
          ${ledgerRow('Head of state', esc(gov.headOfState?.name ? `${gov.headOfState.name}${gov.headOfState.title ? ` (${gov.headOfState.title})` : ''}` : '—'))}
          ${ledgerRow('Head of government', esc(gov.leader || '—'))}
          ${ledgerRow('Ruling coalition', coalitionTags)}
          ${ledgerRow('Coalition seats', esc(chamberLabel(gov, rulingParties.reduce((sum, party) => sum + (seatsFor(party, parties, Number(gov.parliament?.seats) || 0) || 0), 0))))}
          ${ledgerRow('Regime classification', esc(regime))}
          ${ledgerRow('Electorate ideology', esc(`${ideologyLabel(gov.electorateIdeology)} (${fmtScore(gov.electorateIdeology, 0)})`))}
          ${ledgerRow('Monthly political pressure', esc(fmtPct((gov.monthlyPoliticalPressure || 0) * 100, 2)))}
        `, { iconName: 'crown' })}
      </div>
    </div>
    ${sectionBlock('Cabinet portfolios', dataTable(
      ['Portfolio', { label: 'Share', right: true }, { label: 'Monthly allocation', right: true }],
      [portfolioRows.join('')]
    ), { iconName: 'government', meta: 'Ministers are represented by portfolio responsibilities' })}
    ${sectionBlock('Appointed cabinet', cabinetRows.length ? dataTable(
      ['Portfolio', 'Party allocation', 'Status'],
      cabinetRows
    ) : emptyBox('government', 'No cabinet formed in simulation yet', 'A cabinet is appointed after an election or when a new government takes office. Initial baseline data does not assert individual minister names.'), { iconName: 'government', meta: gov.cabinet ? `Formed ${gov.cabinet.formedMonth || '—'} · ${gov.cabinet.ministers?.length || 0} portfolios · modeled allocation` : 'Awaiting formation' })}
    ${noteLine('Cabinet posts are allocated among governing parties by modeled seat weight after an election. Individual minister names are not invented where reliable 2026 data is unavailable; ministry budget shares remain adjustable in Economy → Budget.')}
  </div>`;
}

function miniMetric(label, value) {
  const cls = Number.isFinite(value) ? (value >= 65 ? 'pos' : value <= 35 ? 'neg' : 'warn') : '';
  return `<div style="text-align:right">
    <div class="stat-tile-label">${esc(label)}</div>
    <div class="mono ${cls}" style="font-size:20px;font-weight:700">${esc(Number.isFinite(value) ? fmtScore(value, 0) : '—')}</div>
  </div>`;
}

function parliamentTab(country, view) {
  const gov = country.government || {};
  const parties = [...(gov.parties || [])].sort((a, b) => (b.seats || 0) - (a.seats || 0) || (b.supportPct || 0) - (a.supportPct || 0) || String(a.name || '').localeCompare(String(b.name || '')));
  const coalitionIds = new Set((gov.coalitionPartyIds || []).map(String));
  const totalSeats = Number(gov.parliament?.seats) || 0;
  const seatsUnknown = Boolean(gov.parliament?.seatsUnknown && !totalSeats);
  const totalSupport = parties.reduce((sum, party) => sum + (Number(party.supportPct) || 0), 0);
  const coalitionSupport = parties.filter((party) => coalitionIds.has(party.id)).reduce((sum, party) => sum + (Number(party.supportPct) || 0), 0);
  const coalitionSeats = parties.filter((party) => coalitionIds.has(party.id)).reduce((sum, party) => sum + (seatsFor(party, parties, totalSeats) || 0), 0);
  const coalitionPct = totalSupport > 0 ? (coalitionSupport / totalSupport) * 100 : 0;
  const hasMajority = totalSeats > 0 && coalitionSeats > totalSeats / 2;
  const capabilities = getPoliticalCapabilities(country);
  const ownParty = parties.find((party) => party.playerControlled) || parties.find((party) => party.source === 'Player-registered party') || null;

  const rows = parties.map((party) => {
    const inCoalition = coalitionIds.has(party.id);
    const seats = seatsFor(party, parties, totalSeats);
    const seatsCell = party.seatsUnknown ? tag('Unknown', 'warn') : esc(String(seats ?? 0));
    const activity = party.recentActivity || party.recentActivities?.[0] || null;
    return `<tr>
      <td>${partyMark(party)}<strong>${esc(party.name)}</strong>${party.officialName && party.officialName !== party.name ? `<div class="muted" style="font-size:11px">${esc(party.officialName)}</div>` : ''}<div class="muted" style="font-size:11px">${esc(party.abbreviation || '—')}</div></td>
      <td>${partyLeader(party)}</td>
      <td>${partyIdeology(party)}</td>
      <td class="right mono">${partySupport(party)}</td>
      <td class="right mono">${seatsCell}</td>
      <td>${partyRole(party, inCoalition)}${activity ? `<div class="muted" style="font-size:11px">${esc(labelize(activity.type || 'activity'))}: ${esc(activity.detail || activity.title || '')}</div>` : '<div class="muted" style="font-size:11px">No recent activity yet</div>'}</td>
      <td><button type="button" class="btn btn-sm btn-secondary" data-action="open-party" data-party="${esc(party.id)}">Profile</button></td>
    </tr>`;
  });

  const rulingParties = parties.filter((party) => coalitionIds.has(party.id));
  const oppositionParties = parties.filter((party) => !coalitionIds.has(party.id) && (party.role === 'opposition' || ((party.role == null || party.role === 'governing') && Number(party.seats) > 0)));
  const otherParties = parties.filter((party) => !coalitionIds.has(party.id) && !oppositionParties.includes(party));
  const namesPreview = (list) => list.length ? `${list.slice(0, 6).map((party) => party.name).join(', ')}${list.length > 6 ? ` +${list.length - 6} more` : ''}` : 'None';

  const ideology = Number.isFinite(country.government.electorateIdeology) ? country.government.electorateIdeology : 0;
  const partySeatsText = (party) => party.seatsUnknown ? 'Unknown seats' : `${seatsFor(party, parties, totalSeats) ?? 0} / ${totalSeats || 'Unknown'} seats`;
  let partySetup;
  if (!capabilities.competitiveLegislature) {
    partySetup = sectionBlock('Your party', `
      ${noteLine('This constitutional system is not competitive. The player cannot register a party; party registration and political competition are managed by the AI simulation.')}
    `, { iconName: 'crown', meta: 'AI-managed party registration' });
  } else if (ownParty) {
    partySetup = sectionBlock('Your party', `
      <div class="ledger-row"><span class="ledger-key">Your party</span><span class="ledger-val"><strong>${esc(ownParty.name)}</strong>${ownParty.leader ? ` — ${esc(ownParty.leader)}` : ''}</span></div>
      ${ledgerRow('Status', ownParty.source === 'Player-registered party' ? 'Registered by you as your own party' : 'Set as your player-controlled party')}
      ${ledgerRow('Representation', esc(partySeatsText(ownParty)))}
      ${noteLine('You can only have one party — your own. It is protected from AI splits, mergers, leadership changes and dissolution. All other party registration and party changes are managed by the AI simulation.')}
    `, { iconName: 'crown', meta: 'Your single party' });
  } else {
    partySetup = sectionBlock('Register your own party', `
      <div class="grid-2">
        <div class="menu-field">
          <div class="menu-field-header"><span>Party name</span></div>
          <input class="gs-input" type="text" id="party-name" data-change="partyName" placeholder="e.g. National Unity Front" value="${esc(view ? view.value('partyName') : '')}" maxlength="40">
        </div>
        <div class="menu-field">
          <div class="menu-field-header"><span>Party leader</span></div>
          <input class="gs-input" type="text" id="party-leader" data-change="partyLeader" placeholder="e.g. Nino Beridze" value="${esc(view ? view.value('partyLeader') : '')}" maxlength="40">
        </div>
      </div>
      <div class="stack-sm" style="margin-top:10px">
        ${sliderControl({ name: 'partyIdeology', label: 'Party platform', min: -100, max: 100, step: 5, value: Number.isFinite(view?.value('partyIdeology')) ? view.value('partyIdeology') : 0, suffix: '' })}
        <div class="ledger-row"><span class="ledger-key">Platform position</span><span class="ledger-val">${esc(ideologyLabel(Number.isFinite(view?.value('partyIdeology')) ? view.value('partyIdeology') : 0))}</span></div>
        <div><button type="button" class="btn btn-primary btn-sm" data-action="form-party">${icon('parliament', 13)} Register your party</button></div>
      </div>
      ${noteLine('You may register one party — your own. It becomes your player-controlled party, starts unrepresented until an election and is protected from AI changes. Every other party and all further party registration is handled by the AI simulation.')}
    `, { iconName: 'crown', meta: 'One player party only' });
  }

  return `<div class="stack-md">
    <div class="split-main-side">
      <section class="section-block">
        <div class="section-head"><h3>${icon('parliament', 13)}${esc(gov.parliament?.name || gov.legislature || 'Parliament')}</h3><span class="section-head-meta">${parties.length} part${parties.length === 1 ? 'y' : 'ies'} · ${seatsUnknown ? 'seat total unknown' : `${totalSeats} seats${gov.parliament?.seatsModeled ? ' · modeled size' : ''}`}</span></div>
        <div class="section-body">
          ${renderParliamentHemicycleSvg(parties, totalSeats || 100)}
        </div>
      </section>
      <div class="stack-md">
        <div class="grid-2">
          ${statTile({ label: 'Coalition seats', value: totalSeats > 0 ? `${coalitionSeats} / ${totalSeats}` : 'Unknown', sub: totalSeats > 0 ? (hasMajority ? 'Working majority' : 'No majority') : 'Seat composition unavailable', accent: hasMajority ? 'pos' : 'warn' })}
          ${statTile({ label: 'Opposition seats', value: totalSeats > 0 ? `${Math.max(0, totalSeats - coalitionSeats)} / ${totalSeats}` : 'Unknown', sub: `${oppositionParties.length} opposition part${oppositionParties.length === 1 ? 'y' : 'ies'}` })}
        </div>
        ${sectionBlock('Coalition status', `
          ${cohortGauge('Coalition support', coalitionPct, hasMajority ? 'pos' : 'warn', totalSupport > 0 ? fmtPct(coalitionPct, 1) : 'Unknown')}
          ${ledgerRow('Ruling parties', esc(namesPreview(rulingParties)))}
          ${ledgerRow('Opposition parties', esc(namesPreview(oppositionParties)))}
          ${ledgerRow('Other registered parties', esc(namesPreview(otherParties)))}
          ${ledgerRow('Seat verification', esc(compositionStatusLabel(gov.parliament?.compositionStatus || 'unavailable')))}
          ${ledgerRow('Chamber source', esc(gov.parliament?.source || 'Seat composition updated by elections'))}
          ${noteLine('After legislative elections, seats are allocated using the country’s electoral method and the leading party builds a majority coalition. The president remains separate in presidential systems, and the monarch remains head of state in constitutional monarchies.')}
        `, { iconName: 'parliament' })}
      </div>
    </div>
    ${sectionBlock('Political parties', parties.length ? dataTable(
      ['Party', 'Leader', 'Ideology', { label: 'Support', right: true }, { label: 'Seats', right: true }, 'Status & recent activity', ''],
      rows
    ) : emptyBox('parliament', 'No parties registered', capabilities.competitiveLegislature ? 'No political parties are recorded for this country in the source baseline. You may register your own party below; the AI simulation handles all other party registration.' : 'No political parties are registered under this constitutional system; party registration is managed by the AI.'), { iconName: 'parliament', meta: 'Real-world seat composition where verified; missing seats, leaders, ideology and support are marked Unknown' })}
    ${partySetup}
    ${noteLine(`Current electorate ideology: ${ideologyLabel(ideology)} (${fmtScore(ideology, 0)}).`)}
  </div>`;
}

function cohortGauge(label, pct, cls, valueText) {
  return meterBlock({ label, value: pct, cls, valueText });
}

function policiesTab(ctx, country) {
  const fiscal = country.economy?.fiscal || {};
  const pop = country.population || {};
  const budget = calculateMonthlyBudget(country);
  const taxPct = Math.round((Number.isFinite(fiscal.taxMultiplier) ? fiscal.taxMultiplier : 1) * 100);
  const spendPct = Math.round((Number.isFinite(fiscal.spendingMultiplier) ? fiscal.spendingMultiplier : 1) * 100);
  const family = Math.round(Number.isFinite(pop.familyPolicyPct) ? pop.familyPolicyPct : 0);
  const migration = Math.round(Number.isFinite(pop.migrationPolicyPct) ? pop.migrationPolicyPct : 0);

  const serviceRows = ['education', 'healthcare', 'welfare', 'science'].map((key) => {
    const label = MINISTRIES.find(([id]) => id === key)?.[1] || key;
    return ministryRow({
      key,
      label,
      share: fiscal.ministryShares?.[key] ?? 0,
      amount: budget ? fmtCompactUsd(budget.ministries[key]) : '—'
    });
  }).join('');

  return `<div class="stack-md">
    <div class="split-main-side">
      ${sectionBlock('Economic policy', `
        <div class="stack-sm">
          ${sliderControl({ name: 'tax', label: 'Taxation policy · collection multiplier', min: 50, max: 150, step: 5, value: taxPct, suffix: '%', base: 100 })}
          ${sliderControl({ name: 'spend', label: 'Economic policy · public spending multiplier', min: 50, max: 150, step: 5, value: spendPct, suffix: '%', base: 100 })}
        </div>
        ${ledgerRow('Monthly budget balance', `<span class="${budget && budget.monthlyBalance < 0 ? 'neg' : 'pos'}">${esc(fmtCompactUsd(budget?.monthlyBalance ?? fiscal.monthlyBalance))}</span>`)}
        ${ledgerRow('Monthly revenue', esc(fmtCompactUsd(budget?.monthlyRevenue ?? fiscal.monthlyRevenue)))}
        ${ledgerRow('Monthly expenditure', esc(fmtCompactUsd(budget?.monthlySpending ?? fiscal.monthlySpending)))}
        ${noteLine('Higher collection raises revenue but cools growth; higher spending supports demand but widens the deficit. Both feed inflation and growth through the monthly economy model.')}
      `, { iconName: 'treasury' })}
      ${sectionBlock('Social & immigration policy', `
        <div class="stack-sm">
          ${sliderControl({ name: 'family', label: 'Family support policy', min: -100, max: 100, step: 5, value: family, suffix: '' })}
          ${sliderControl({ name: 'migration', label: 'Immigration policy', min: -100, max: 100, step: 5, value: migration, suffix: '' })}
        </div>
        ${ledgerRow('Birth rate', esc(Number.isFinite(pop.birthRatePer1000) ? `${fmtScore(pop.birthRatePer1000, 1)} / 1,000` : '—'))}
        ${ledgerRow('Net migration (annual)', esc(`${pop.netMigrationAnnual > 0 ? '+' : ''}${fmtScore(pop.netMigrationAnnual, 0)}`))}
        ${ledgerRow('Monthly births', esc(fmtScore(pop.monthlyBirths, 0)))}
        ${ledgerRow('Monthly net migration', esc(fmtScore(pop.monthlyNetMigration, 0)))}
        ${noteLine('Family support shifts the birth rate by up to ±1 per 1,000 at the slider limits; immigration policy adds or removes up to ±0.5% of the population per year at the limits.')}
      `, { iconName: 'population' })}
    </div>
    ${sectionBlock('Public service priorities', `<div class="ministry-list">${serviceRows}</div>`, { iconName: 'government', meta: 'Shares always total 100% · adjusting one rebalances the rest' })}
    ${noteLine('Education, healthcare, welfare and science allocations feed capacity growth in the corresponding development indices and shape long-run social outcomes.')}
  </div>`;
}

function electionsTab(ctx, country) {
  const gov = country.government || {};
  const procedure = getElectionProcedure(country);
  const parties = [...(gov.parties || [])].sort((a, b) => (b.seats || 0) - (a.seats || 0) || (b.supportPct || 0) - (a.supportPct || 0));
  const regime = gov.simulatedRegime || gov.regimeClassification || '';
  const regimeAllows = !regime || ELECTORAL_REGIMES.has(regime);
  const canHold = parties.length >= 2 && regimeAllows && (procedure.constitutionalCompetitive || ELECTORAL_REGIMES.has(regime));
  const nextDate = gov.nextElectionDate;
  const days = nextDate ? daysUntilDeadline(ctx.date, nextDate) : null;
  const cycle = gov.electionCycleYears || procedure.termYears;
  const calendar = [...(gov.electionCalendar || [])].sort((a, b) => String(a.nextDate || '9999').localeCompare(String(b.nextDate || '9999')));
  const nextRace = calendar.find((race) => race.nextDate === nextDate) || null;
  const nextType = gov.nextElectionType || nextRace?.type || procedure.primaryRace || 'legislative';
  const totalSupport = parties.reduce((sum, party) => sum + (Number(party.supportPct) || 0), 0) || 1;
  const totalSeats = Number(gov.parliament?.seats) || 100;

  const forecastRows = parties.map((party, index) => {
    const incumbentOffice = nextType === 'presidential' ? gov.headOfState : gov.headOfGovernment;
    const knownCandidate = incumbentOffice?.name && (incumbentOffice.party === party.name || gov.leaderParty === party.name) ? incumbentOffice.name : null;
    const candidate = knownCandidate || party.leader || `${party.name} nominee`;
    const modeledCandidate = !knownCandidate && !party.leader;
    const seats = Number.isFinite(party.seats) && party.seats > 0 && gov.parliament?.lastElectionDate ? party.seats : Math.round(((party.supportPct || 0) / totalSupport) * totalSeats);
    return `<tr class="${index === 0 ? 'is-selected' : ''}">
      <td><span class="party-swatch" style="background:${partyColor(party)};display:inline-block;vertical-align:middle;margin-right:6px"></span>${esc(party.name)}</td>
      <td>${esc(candidate)}${modeledCandidate ? ` ${tag('modeled', 'gold')}` : ''}</td>
      <td class="right mono">${esc(fmtPct(party.supportPct, 1))}</td>
      <td class="right mono">${seats}</td>
      <td>${index === 0 ? tag('Front-runner', 'gold') : tag('Challenger', '')}</td>
    </tr>`;
  });

  const calendarRows = calendar.map((race) => `<tr>
    <td><strong>${esc(race.type === 'none' ? 'No competitive race' : race.type)}</strong></td>
    <td>${esc(race.office || '—')}</td>
    <td class="mono">${esc(race.nextDate ? formatDate(race.nextDate) : '—')}</td>
    <td class="mono">${esc(race.lastDate ? formatDate(race.lastDate) : '—')}</td>
    <td>${esc(race.termYears ? `${race.termYears} yrs` : '—')} · ${esc(String(race.method || '—').replace(/-/g, ' '))}</td>
    <td>${race.competitive === false ? tag(race.type === 'none' ? 'Non-electoral' : 'Controlled / restricted', 'warn') : tag('Competitive', 'pos')} ${race.confidence ? tag(race.confidence, '') : ''}</td>
  </tr>`);

  const historyEntries = [...(gov.history || [])].filter((entry) => entry.type === 'election-held').reverse();
  const historyRows = historyEntries.map((entry) => {
    const results = (entry.results || []).map((result) => ({
      ...result,
      party: parties.find((party) => party.id === result.partyId)
    }));
    const winner = results[0];
    const typeLabel = entry.electionType || 'legislative';
    const typeDetail = typeLabel === 'presidential' ? 'Presidential' : (typeLabel === 'legislative' ? 'Parliamentary' : typeLabel);
    return `<tr>
      <td class="mono">${esc(formatDate(entry.date))}</td>
      <td>${tag(typeDetail, typeLabel === 'presidential' ? 'gold' : 'blue')}<div class="muted" style="font-size:11px">${esc(entry.office || '')}</div></td>
      <td>${esc(winner?.party?.name || entry.winnerPartyName || 'Unknown party')}<div class="muted" style="font-size:11px">${esc(winner?.candidate || entry.winnerCandidate || '')}</div></td>
      <td class="right mono">${esc(winner ? fmtPct(winner.votePct, 1) : '—')}${Number.isFinite(winner?.seats) && winner.seats > 0 ? `<div class="muted" style="font-size:11px">${winner.seats} seats</div>` : ''}</td>
      <td class="right mono">${esc(Number.isFinite(entry.turnoutPct) ? fmtPct(entry.turnoutPct, 1) : '—')}</td>
      <td>${entry.leadershipChanged ? tag('Leadership changed', 'gold') : tag('Incumbent retained', 'pos')}${entry.early ? ` ${tag('Snap', 'warn')}` : ''}</td>
    </tr>`;
  });

  const scheduleCards = [2, 3, 4, 5, 6, 7].map((years) => ({
    value: years,
    title: `${years}-year cycle`,
    subtitle: cycle === years ? 'Current schedule' : 'Reschedule from today'
  }));

  const blockedReason = !procedure.constitutionalCompetitive && !ELECTORAL_REGIMES.has(regime)
    ? 'This constitutional system does not provide for competitive multiparty elections. Leadership changes follow its constitutional succession procedures; reforms may open competition.'
    : !regimeAllows
      ? `The current regime classification (${regime || 'unspecified'}) is not treated as an electoral democracy, so scheduled elections are suspended. Use Reforms → Democratic opening to change the classification.`
      : parties.length < 2
        ? 'At least two registered parties are required to hold an election. Register parties in the Parliament tab.'
        : '';

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Next election', value: formatDate(nextDate), sub: nextDate ? `${nextType} · ${nextRace?.office || ''} · ${days != null && days >= 0 ? `${days} days remaining` : 'Due now'}` : 'No competitive date scheduled', accent: 'gold' })}
      ${statTile({ label: 'Election cycle', value: cycle ? `${cycle} years` : 'Not set', sub: procedure.systemLabel || 'Constitutional interval' })}
      ${statTile({ label: 'Last election', value: gov.lastElectionDate ? formatDate(gov.lastElectionDate) : (gov.lastElectionYear ? String(gov.lastElectionYear) : '—'), sub: gov.lastElectionYear ? `Year ${gov.lastElectionYear}` : '' })}
      ${statTile({ label: 'Constitutional system', value: procedure.systemLabel || procedure.system, sub: procedure.competitive ? 'Competitive elections available' : 'Non-competitive system', valueClass: procedure.competitive ? 'pos' : 'warn' })}
    </div>
    ${blockedReason ? `<div class="feedback-bar">${esc(blockedReason)}</div>` : ''}
    <div class="split-main-side">
      <div class="stack-md">
        ${sectionBlock('Election calendar', `
          ${optionCards(scheduleCards, cycle, { action: 'set-cycle' })}
          ${ledgerRow('Next ballot', esc(formatDate(gov.nextElectionDate)))}
          ${ledgerRow('Countdown', esc(days != null ? (days >= 0 ? `${days} days` : 'Due — resolved at the next monthly political update') : '—'))}
          ${calendar.length ? dataTable(['Race', 'Office', { label: 'Next date' }, { label: 'Previous' }, 'Term / method', 'Status'], calendarRows) : emptyBox('calendar', 'No election calendar', 'No constitutional races are recorded for this country.')}
          ${noteLine('Each country follows its own constitutional calendar. In semi-presidential systems the presidential and legislative races are separate; in parliamentary and constitutional-monarchy systems the legislature determines the head of government; monarchs and non-competitive systems are not replaced by simulated ballots.')}
        `, { iconName: 'calendar' })}
        ${sectionBlock('Constitutional procedure', `
          ${ledgerRow('System', esc(procedure.systemLabel || procedure.system || '—'))}
          ${ledgerRow('Head of state', esc(`${procedure.headOfStateTitle || '—'} · ${String(procedure.headOfStateMethod || '').replace(/-/g, ' ')}`))}
          ${ledgerRow('Head of government', esc(`${procedure.headOfGovernmentTitle || '—'} · ${String(procedure.headOfGovernmentMethod || '').replace(/-/g, ' ')}`))}
          ${ledgerRow('Legislative method', esc(String(procedure.legislativeMethod || '—').replace(/-/g, ' ')))}
          ${nextRace ? ledgerRow('Next race method', esc(`${nextRace.office || nextRace.type} · ${String(nextRace.method || '—').replace(/-/g, ' ')} · ${nextRace.source || 'stored baseline'}`)) : ''}
          ${noteLine(procedure.description || 'Election procedures follow the country’s constitutional system.')}
        `, { iconName: 'government' })}
        ${sectionBlock('Popularity & approval', `
          ${meterBlock({ label: 'Government approval', value: gov.approval, cls: Number.isFinite(gov.approval) ? (gov.approval >= 65 ? 'pos' : gov.approval <= 35 ? 'danger' : 'warn') : '', valueText: Number.isFinite(gov.approval) ? `${fmtScore(gov.approval, 1)}` : '—' })}
          ${meterBlock({ label: 'National stability', value: gov.stability, cls: Number.isFinite(gov.stability) ? (gov.stability >= 65 ? 'pos' : gov.stability <= 35 ? 'danger' : 'warn') : '', valueText: Number.isFinite(gov.stability) ? `${fmtScore(gov.stability, 1)}` : '—' })}
          ${ledgerRow('Electorate ideology', esc(`${ideologyLabel(gov.electorateIdeology)} (${fmtScore(gov.electorateIdeology, 0)})`))}
          <div style="margin-top:10px"><button type="button" class="btn btn-primary btn-sm" data-action="hold-election" ${!canHold ? 'disabled' : ''}>${icon('calendar', 13)} Call snap ${nextType === 'presidential' ? 'presidential' : 'parliamentary'} election</button></div>
          ${noteLine('A snap election is resolved immediately using current approval, economic conditions, stability, party support and electorate ideology. The procedure and offices updated follow the country’s constitutional system. Simulation elections never remove the player’s control of their country.')}
        `, { iconName: 'government' })}
      </div>
      ${sectionBlock('Eligible parties & candidates', parties.length ? dataTable(
        ['Party', 'Candidate', { label: 'Support', right: true }, { label: 'Projected seats', right: true }, 'Position'],
        forecastRows
      ) : emptyBox('parliament', 'No parties to forecast', 'Register parties in the Parliament tab to model an election.'), { iconName: 'crown', meta: nextDate ? `Next: ${nextType} · ${nextRace?.office || ''}` : 'Current standings' })}
    </div>
    ${sectionBlock('Election history', historyRows.length ? dataTable(
      ['Date', 'Type / office', 'Winner', { label: 'Vote share', right: true }, { label: 'Turnout', right: true }, 'Outcome'],
      historyRows
    ) : emptyBox('calendar', 'No elections held yet', 'Scheduled and snap elections are archived here with their type, office, result, turnout and leadership outcome.'), { iconName: 'history', meta: `${historyEntries.length} record${historyEntries.length === 1 ? '' : 's'}` })}
  </div>`;
}

function reformsTab(country) {
  const gov = country.government || {};
  const outcomes = gov.reformOutcomes || {};
  const cards = REFORMS.map((reform) => {
    const progress = Number.isFinite(outcomes[reform.id]) ? outcomes[reform.id] : 0;
    const done = progress >= 100;
    return `<div class="reform-card">
      <div class="reform-card-head">
        <div>
          <h4>${esc(reform.title)}</h4>
          <p>${esc(reform.description)}</p>
        </div>
        ${done ? tag('Completed', 'pos') : tag(progress > 0 ? 'In progress' : 'Not started', progress > 0 ? 'gold' : '')}
      </div>
      <p><span class="gold">Political consequences:</span> ${esc(reform.effect)}</p>
      <p><span class="muted">Financial cost:</span> ${esc(reform.cost)}</p>
      ${meterBlock({ label: 'Implementation progress', value: progress, cls: done ? 'pos' : 'gold', valueText: `${progress}%` })}
      <div style="margin-top:10px">
        <button type="button" class="btn btn-primary btn-sm" data-action="enact-reform" data-reform="${reform.id}" ${done ? 'disabled' : ''}>${icon('reform', 13)} ${done ? 'Reform completed' : 'Enact reform · +25%'}</button>
      </div>
    </div>`;
  }).join('');
  const log = [...(gov.history || [])].filter((entry) => entry.type === 'reform-enacted').reverse().slice(0, 8);
  const logRows = log.map((entry) => {
    const title = REFORMS.find((reform) => reform.id === entry.reform)?.title || entry.reform;
    return `<tr><td>${esc(title)}</td><td class="right mono">${entry.progress}%</td><td>${entry.progress >= 100 ? tag('Completed', 'pos') : tag('Advanced', 'gold')}</td></tr>`;
  });
  return `<div class="stack-md">
    ${noteLine('Each reform action advances the agenda by 25 percentage points and takes effect immediately. Reforms carry approval and stability trade-offs but strengthen long-run institutions.')}
    <div class="grid-3">${cards}</div>
    ${sectionBlock('Reform record', logRows.length ? dataTable(['Reform', { label: 'Progress', right: true }, 'Status'], logRows) : emptyBox('reform', 'No reforms enacted yet', 'Choose a reform above to begin building institutional capacity.'), { iconName: 'history' })}
    ${noteLine('At 100% the Democratic Opening reclassifies the regime as an Electoral democracy. Labour rights gradually reduce unemployment; anti-corruption lowers monthly political pressure.')}
  </div>`;
}

export const governmentWindow = {
  id: 'government',
  title: 'Government',
  subtitle: 'Leadership, parliament, policy, elections and reform',
  icon: 'government',
  size: 'wide',
  tabs: [
    { id: 'government', label: 'Government', icon: 'government' },
    { id: 'parliament', label: 'Parliament', icon: 'parliament' },
    { id: 'policies', label: 'Policies', icon: 'policy' },
    { id: 'elections', label: 'Elections', icon: 'calendar' },
    { id: 'reforms', label: 'Reforms', icon: 'reform' }
  ],
  defaultTab: 'government',
  defaultState: () => ({ partyName: '', partyLeader: '', partyIdeology: 0 }),
  title(ctx) {
    return ctx.country ? `${ctx.country.identity.name} · Government` : 'Government';
  },
  subtitle(ctx, st, params, tab) {
    const labels = {
      government: 'Head of government, cabinet and approval',
      parliament: 'Parties, seats, coalition and opposition',
      policies: 'Taxation, social, economic and public service policy',
      elections: 'Calendar, popularity, forecasts and history',
      reforms: 'Institutional reform agenda'
    };
    return labels[tab || 'government'] || 'Politics';
  },
  render(ctx, st, params, tab) {
    const country = ctx.country;
    if (!country || !ctx.world) return emptyBox('government', 'No government loaded', 'Start a campaign to manage your government.');
    ensurePartyModels(country, country.government?.lastSimulatedMonth || String(ctx.date || '2026-01-01').slice(0, 7));
    const view = { value: (key) => st[key] };
    if (tab === 'parliament') return parliamentTab(country, view);
    if (tab === 'policies') return policiesTab(ctx, country);
    if (tab === 'elections') return electionsTab(ctx, country);
    if (tab === 'reforms') return reformsTab(country);
    return governmentTab(country);
  },
  actions: {
    'open-party'(ctx, st, dataset) {
      const cid = String(ctx.country?.id || ctx.activeId || '');
      const partyId = dataset.party;
      if (!cid || !partyId) return { message: 'Select a party first.', kind: 'err' };
      return {
        open: 'partyProfile',
        openOptions: { key: `party:${cid}:${partyId}`, params: { partyId: String(partyId), countryId: cid }, state: { partyId: String(partyId), countryId: cid, tab: 'overview' } }
      };
    },
    'set-form'(ctx, st, dataset) {
      const form = setGovernmentForm(ctx.country, dataset.value);
      return { message: `Form of government set to ${form}.`, kind: 'ok' };
    },
    'form-party'(ctx, st) {
      const res = registerPlayerParty(ctx.world, ctx.country?.id, {
        name: st.partyName || '',
        leader: st.partyLeader || '',
        position: Number.isFinite(st.partyIdeology) ? st.partyIdeology : 0
      });
      if (!res?.ok) return { message: res?.reason || 'Party could not be registered.', kind: 'err' };
      st.partyName = '';
      st.partyLeader = '';
      st.partyIdeology = 0;
      return { message: `${res.party.name} registered as your own party. AI manages all other parties and further party registration.`, kind: 'ok' };
    },
    'set-cycle'(ctx, st, dataset) {
      const years = Number(dataset.value);
      setElectionCycle(ctx.country, years, ctx.date);
      const gov = ctx.country.government;
      return { message: `Elections scheduled every ${years} years. Next ${gov.nextElectionType || 'legislative'} ballot: ${formatDate(gov.nextElectionDate)}.`, kind: 'ok' };
    },
    'hold-election'(ctx) {
      const result = holdElection(ctx.country, ctx.date, { early: true, worldState: ctx.world });
      if (!result.held) return { message: result.reason, kind: 'warn' };
      const topShare = result.results?.[0]?.votePct;
      const typeLabel = result.electionType === 'presidential' ? 'presidential election' : `${result.electionType || 'parliamentary'} election`;
      const seatInfo = result.totalSeats && result.winner?.seats ? ` with ${result.winner.seats}/${result.totalSeats} seats` : '';
      const leader = ctx.country.government.leader || result.winner.leader;
      const transition = result.leadershipChanged ? `${leader} takes office.` : `${leader} remains in office.`;
      const cabinetInfo = result.cabinet?.ministers?.length ? ` Cabinet appointed: ${result.cabinet.ministers.length} portfolios.` : '';
      return { message: `${result.winner.name} won the ${typeLabel} with ${fmtPct(topShare, 1)}${seatInfo}. ${transition}${cabinetInfo}`, kind: 'ok' };
    },
    'enact-reform'(ctx, st, dataset) {
      const result = enactPoliticalReform(ctx.country, dataset.reform);
      const title = REFORMS.find((reform) => reform.id === dataset.reform)?.title || 'Reform';
      return { message: `${title}: progress ${result.progress}%${result.completed ? ' — agenda completed.' : '.'}`, kind: 'ok' };
    }
  },
  inputs: {
    tax(ctx, st, value) {
      updateFiscalPolicy(ctx.country, 'taxMultiplier', value / 100);
      return null;
    },
    spend(ctx, st, value) {
      updateFiscalPolicy(ctx.country, 'spendingMultiplier', value / 100);
      return null;
    },
    ministry(ctx, st, value, el) {
      updateMinistryShare(ctx.country, el.dataset.ministry, value / 100);
      return null;
    },
    family(ctx, st, value) {
      updatePopulationPolicy(ctx.country, 'familyPolicyPct', value);
      return null;
    },
    migration(ctx, st, value) {
      updatePopulationPolicy(ctx.country, 'migrationPolicyPct', value);
      return null;
    },
    partyIdeology(ctx, st, value) {
      st.partyIdeology = value;
      return null;
    }
  },
  changes: {
    partyName(ctx, st, value) {
      st.partyName = value;
      return null;
    },
    partyLeader(ctx, st, value) {
      st.partyLeader = value;
      return null;
    }
  }
};
