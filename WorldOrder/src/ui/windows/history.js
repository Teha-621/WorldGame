/**
 * History window — national timeline merged from recorded simulation logs and
 * a statistics view charting the recorded monthly snapshots.
 */

import {
  esc, fmtCompactNum, fmtCompactUsd, fmtPct, fmtScore
} from '../format.js?v=35';
import { renderLineChartSvg } from '../charts.js?v=35';
import {
  emptyBox, noteLine, sectionBlock, statTile, tag
} from '../components.js?v=35';
import { getCountrySeries } from '../format.js?v=35';
import { agreementLabel, formatDate, pointsFor } from './helpers.js?v=38';

function safeName(ctx, id) {
  return ctx.models.get(String(id))?.identity?.name || String(id ?? 'Unknown');
}

function buildEntries(ctx) {
  const world = ctx.world;
  const country = ctx.country;
  const id = ctx.activeId;
  const entries = [];
  const relevant = (ids) => !Array.isArray(ids) || ids.some((cid) => String(cid) === String(id));

  for (const entry of world.timeline || []) {
    if (entry.countryId && String(entry.countryId) !== String(id)) continue;
    entries.push({
      date: entry.date,
      cls: 'type-politics',
      title: entry.title || 'Cabinet decision',
      body: entry.description || (entry.type === 'decision_expired' ? 'The decision expired without action.' : ''),
      source: 'Cabinet'
    });
  }

  if (country) {
    for (const record of country.government?.history || []) {
      if (record.type === 'election-held') {
        const results = (record.results || []).map((result) => {
          const party = (country.government.parties || []).find((p) => p.id === result.partyId);
          return `${party?.name || result.partyId} ${Number.isFinite(result.votePct) ? `${result.votePct.toFixed(1)}%` : ''}`.trim();
        }).join(' · ');
        entries.push({
          date: record.date,
          cls: 'type-politics',
          title: record.early ? 'Snap election held' : 'National election held',
          body: results ? `Vote shares — ${results}.` : 'Election results recorded.',
          source: 'Government'
        });
      } else if (record.type === 'party-founded') {
        entries.push({
          date: ctx.month ? `${ctx.month}-01` : ctx.date,
          cls: 'type-politics',
          title: `Party registered: ${record.name || 'New party'}`,
          body: 'A new political party entered the national arena.',
          source: 'Government'
        });
      } else if (record.type === 'reform-enacted') {
        entries.push({
          date: ctx.date,
          cls: 'type-politics',
          title: `Reform enacted: ${String(record.reform || '').replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}`,
          body: `Policy progress reached ${Math.round(record.progress || 0)}%.`,
          source: 'Government'
        });
      } else if (record.type === 'government-form-changed') {
        entries.push({
          date: ctx.date,
          cls: 'type-politics',
          title: `Form of government changed to ${record.form || 'new system'}`,
          body: 'The constitutional order was reorganised.',
          source: 'Government'
        });
      } else if (record.type === 'election-cycle-changed') {
        entries.push({
          date: ctx.date,
          cls: 'type-politics',
          title: `Election cycle set to ${record.years || '—'} years`,
          body: 'The electoral calendar was updated.',
          source: 'Government'
        });
      }
    }
  }

  for (const entry of world.diplomacy?.history || []) {
    if (!relevant([entry.fromId, entry.toId])) continue;
    const from = safeName(ctx, entry.fromId);
    const to = entry.toId ? safeName(ctx, entry.toId) : '';
    const labels = {
      'embassy-opened': [`Embassy opened with ${to}`, `${from} established a diplomatic mission in ${to}.`],
      'agreement-signed': [`${agreementLabel(entry.agreementType || 'trade')} signed with ${to}`, `${from} and ${to} concluded the agreement.`],
      'agreement-rejected': [`${agreementLabel(entry.agreementType || 'trade')} declined`, `${to} turned down the proposal (support score ${entry.score ?? '—'}).`],
      'summit-held': [`Summit with ${to}`, `${from} hosted a bilateral summit.`],
      'aid-received': [`Foreign aid to ${to}`, `${from} transferred ${fmtCompactUsd(entry.amountUsd)}.`],
      'sanctions-imposed': [`Sanctions against ${to}`, `${from} imposed trade restrictions.`],
      'sanctions-lifted': [`Sanctions lifted on ${to}`, `${from} removed trade restrictions against ${to}.`],
      'organization-founded': [`Organization founded: ${entry.organizationName || ''}`, `${from} established a new international body.`],
      'organization-joined': [`Joined ${entry.organizationName || 'organization'}`, `${to} accepted membership at the invitation of ${from}.`],
      'organization-invitation-declined': [`Declined ${entry.organizationName || 'organization'}`, `${to} declined the membership invitation.`]
    };
    const [title, body] = labels[entry.type] || ['Diplomatic activity', `${from}${to ? ` ↔ ${to}` : ''}`];
    entries.push({
      date: entry.month ? `${entry.month}-01` : ctx.date,
      cls: 'type-diplomacy',
      title,
      body,
      source: 'Diplomacy'
    });
  }

  for (const crisis of world.crises || []) {
    if (String(crisis.countryId) !== String(id)) continue;
    entries.push({
      date: crisis.resolvedMonth ? `${crisis.resolvedMonth}-01` : `${crisis.createdMonth}-01`,
      cls: 'type-crisis',
      title: `${crisis.title} — ${String(crisis.status).toUpperCase()}`,
      body: crisis.status === 'pending'
        ? `Crisis opened with deadline ${crisis.deadlineMonth}.`
        : (crisis.outcome || 'Crisis closed.'),
      source: 'Crisis Center'
    });
  }

  for (const conflict of world.conflicts || []) {
    if (!relevant(conflict.countryIds)) continue;
    const other = (conflict.countryIds || []).filter((cid) => String(cid) !== String(id)).map((cid) => safeName(ctx, cid)).join(', ') || 'counterpart';
    entries.push({
      date: `${conflict.startedMonth}-01`,
      cls: 'type-conflict',
      title: `Conflict begins with ${other}`,
      body: 'Diplomatic relations collapsed into open hostilities.',
      source: 'Military'
    });
    if (conflict.status === 'resolved') {
      entries.push({
        date: conflict.endedMonth ? `${conflict.endedMonth}-01` : ctx.date,
        cls: 'type-conflict',
        title: conflict.outcome === 'capitulation' ? `Conflict with ${other} ends in capitulation` : `Ceasefire with ${other}`,
        body: `Outcome: ${conflict.outcome}.`,
        source: 'Military'
      });
    }
  }

  for (const event of world.events || []) {
    if (!(event.affectedCountries || []).some((affected) => String(affected.countryId) === String(id))) continue;
    if (['armed-conflict', 'military-capitulation', 'conflict-resolved'].includes(event.type)) continue;
    entries.push({
      date: `${event.month}-01`,
      cls: 'type-crisis',
      title: event.name || 'World event',
      body: `${event.description || ''}${event.status === 'active' ? ' (ongoing)' : ''}`.trim(),
      source: 'World events'
    });
  }

  for (const project of (world.infrastructure?.projects || []).filter((p) => p.countryId === id)) {
    entries.push({
      date: project.startedDate || ctx.date,
      cls: '',
      title: `Programme launched: ${project.name}`,
      body: `${project.monthsRemaining ?? '—'} month construction · ${fmtCompactUsd(project.totalCost)} capital cost.`,
      source: 'National Projects'
    });
    if (project.status === 'operating') {
      entries.push({
        date: project.completionDate || ctx.date,
        cls: '',
        title: `Programme completed: ${project.name}`,
        body: `Adds +${project.effect} to ${String(project.outcome || '').replace(/([A-Z])/g, ' $1').toLowerCase()}.`,
        source: 'National Projects'
      });
    }
  }

  return entries
    .filter((entry) => entry.date)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

function timelineTab(ctx, st) {
  const world = ctx.world;
  if (!world?.mission) return emptyBox('history', 'No active campaign', 'History is recorded once a mission begins.');
  const all = buildEntries(ctx);
  const filter = st.filter || 'all';
  const filters = [
    ['all', 'All events'],
    ['type-politics', 'Politics & cabinet'],
    ['type-diplomacy', 'Diplomacy'],
    ['type-conflict', 'Conflict & crises'],
    ['general', 'Projects & other']
  ];
  const entries = filter === 'all' ? all : filter === 'general' ? all.filter((e) => !e.cls) : all.filter((e) => e.cls === filter);
  const filterBar = `<div class="seg-group" style="flex-wrap:wrap">${filters.map(([key, label]) => {
    const count = key === 'all' ? all.length : key === 'general' ? all.filter((e) => !e.cls).length : all.filter((e) => e.cls === key).length;
    return `<button type="button" class="seg-btn ${filter === key ? 'active' : ''}" data-action="filter" data-filter="${key}">${esc(label)}${count ? ` · ${count}` : ''}</button>`;
  }).join('')}</div>`;

  const list = entries.length
    ? `<div class="timeline-list">${entries.map((entry) => `<article class="timeline-entry ${entry.cls}">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline;flex-wrap:wrap">
          <strong style="font-size:12.5px;color:var(--text-primary)">${esc(entry.title)}</strong>
          <span class="mono muted" style="font-size:10.5px">${esc(formatDate(entry.date))} ${tag(entry.source, '')}</span>
        </div>
        ${entry.body ? `<p class="crisis-desc" style="margin-top:4px;color:var(--text-secondary)">${esc(entry.body)}</p>` : ''}
      </article>`).join('')}</div>`
    : emptyBox('history', 'No entries yet', 'Recorded decisions, diplomacy, conflicts, crises and projects appear here over time.');

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Total entries', value: String(all.length), accent: 'gold', sub: 'Since campaign start' })}
      ${statTile({ label: 'Political & cabinet', value: String(all.filter((e) => e.cls === 'type-politics').length), accent: 'blue' })}
      ${statTile({ label: 'Diplomatic', value: String(all.filter((e) => e.cls === 'type-diplomacy').length), accent: 'pos' })}
      ${statTile({ label: 'Conflict & crises', value: String(all.filter((e) => e.cls === 'type-conflict' || e.cls === 'type-crisis').length), accent: 'danger' })}
    </div>
    ${filterBar}
    ${sectionBlock('National timeline', list, { iconName: 'history', meta: `${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}` })}
    ${noteLine('The timeline is compiled from the government record, diplomatic log, crisis register, conflict log, world events and project pipeline.')}
  </div>`;
}

function statisticsTab(ctx) {
  const world = ctx.world;
  const country = ctx.country;
  if (!world?.mission || !country) return emptyBox('history', 'No active nation', 'Statistics become available during a campaign.');
  const series = getCountrySeries(country.id);
  const gdp = pointsFor(country.id, 'gdp');
  const growth = pointsFor(country.id, 'growth');
  const approval = pointsFor(country.id, 'approval');
  const stability = pointsFor(country.id, 'stability');
  const population = pointsFor(country.id, 'population');
  const latest = series.at(-1);
  const first = series[0];
  const isEmpty = series.length === 0;

  const tableRows = series.slice().reverse().map((snapshot) => `<tr>
    <td class="mono">${esc(snapshot.label)}</td>
    <td class="right mono">${esc(fmtCompactUsd(snapshot.gdp))}</td>
    <td class="right mono">${esc(Number.isFinite(snapshot.growth) ? fmtPct(snapshot.growth, 1, true) : '—')}</td>
    <td class="right mono">${esc(fmtScore(snapshot.approval, 0))}</td>
    <td class="right mono">${esc(fmtScore(snapshot.stability, 0))}</td>
    <td class="right mono">${esc(fmtCompactNum(snapshot.population))}</td>
  </tr>`).join('');

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Snapshots recorded', value: String(series.length), sub: 'Monthly observations', accent: 'gold' })}
      ${statTile({ label: 'First snapshot', value: first ? first.label : '—', sub: first ? fmtCompactUsd(first.gdp) : 'Advance time to record' })}
      ${statTile({ label: 'Latest snapshot', value: latest ? latest.label : '—', sub: latest ? fmtCompactUsd(latest.gdp) : '', accent: 'blue' })}
      ${statTile({ label: 'Population change', value: first && latest && Number.isFinite(first.population) && Number.isFinite(latest.population) && first.population > 0 ? fmtPct((latest.population / first.population - 1) * 100, 2, true) : '—', sub: 'Over recorded window' })}
    </div>
    ${isEmpty ? emptyBox('history', 'No snapshots yet', 'Run the simulation to record monthly GDP, approval, stability and population snapshots.') : `
      ${sectionBlock('GDP trajectory', `<div class="chart-box">${renderLineChartSvg(gdp, { color: '#D5AC68', formatValue: fmtCompactUsd, unitLabel: 'GDP' })}</div>`, { iconName: 'gdp', meta: `${gdp.length} points` })}
      <div class="grid-2">
        ${sectionBlock('Real growth', `<div class="chart-box">${renderLineChartSvg(growth, { color: '#63AE83', formatValue: (v) => fmtPct(v, 1, true), unitLabel: 'Growth' })}</div>`, { iconName: 'economy' })}
        ${sectionBlock('Population', `<div class="chart-box">${renderLineChartSvg(population, { color: '#6C9BC8', formatValue: fmtCompactNum, unitLabel: 'Population' })}</div>`, { iconName: 'population' })}
      </div>
      <div class="grid-2">
        ${sectionBlock('Approval', `<div class="chart-box">${renderLineChartSvg(approval, { color: '#6C9BC8', formatValue: (v) => fmtScore(v, 0), unitLabel: 'Approval' })}</div>`, { iconName: 'approval' })}
        ${sectionBlock('Stability', `<div class="chart-box">${renderLineChartSvg(stability, { color: '#D6A34F', formatValue: (v) => fmtScore(v, 0), unitLabel: 'Stability' })}</div>`, { iconName: 'stability' })}
      </div>
      ${sectionBlock('Recorded snapshots', `<div class="data-table-wrap"><table class="data-table" style="width:100%">
        <thead><tr><th>Month</th><th class="right">GDP</th><th class="right">Growth</th><th class="right">Approval</th><th class="right">Stability</th><th class="right">Population</th></tr></thead>
        <tbody>${tableRows}</tbody>
      </table></div>`, { iconName: 'history', meta: `${series.length} monthly records` })}
    `}
    ${noteLine('Charts plot only snapshots actually recorded during play (up to 60 most recent months). Earlier history is not back-filled.')}
  </div>`;
}

export const historyWindow = {
  id: 'history',
  title: 'History',
  subtitle: 'National timeline and recorded statistics',
  icon: 'history',
  size: 'wide',
  tabs: [
    { id: 'timeline', label: 'Timeline', icon: 'history' },
    { id: 'statistics', label: 'Statistics', icon: 'gdp' }
  ],
  defaultTab: 'timeline',
  defaultState: () => ({ filter: 'all' }),
  render(ctx, st, params, tab) {
    if (!ctx.world) return emptyBox('history', 'No active world', 'Start a campaign to view history.');
    return tab === 'statistics' ? statisticsTab(ctx) : timelineTab(ctx, st);
  },
  actions: {
    filter(ctx, st, dataset) {
      st.filter = dataset.filter || 'all';
      return { keepFeedback: true };
    }
  }
};
