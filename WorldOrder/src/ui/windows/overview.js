/**
 * Overview window — national briefing, live indicators, shortcuts and
 * great-power standings for the active campaign.
 */

import { icon } from '../icons.js?v=35';
import {
  esc, countryFlag, fmtCompactUsd, fmtCompactNum, fmtPct, fmtScore,
  fmtDateShort, getCountrySeries
} from '../format.js?v=35';
import { renderLineChartSvg } from '../charts.js?v=35';
import { emptyBox, ledgerRow, meterBlock, noteLine, sectionBlock, statGrid, statTile, tag } from '../components.js?v=35';
import { getAscendancyStandings } from '../../game-rules.js?v=1';
import { getPendingDecisions } from '../../decision-center.js?v=1';
import { getPlayerCrises } from '../../world-events.js?v=16';
import { formatDate, pointsFor } from './helpers.js?v=38';

const SHORTCUTS = [
  { window: 'economy', icon: 'economy', title: 'Economy', sub: 'Budget, trade & markets' },
  { window: 'government', icon: 'government', title: 'Government', sub: 'Cabinet, policies & elections' },
  { window: 'diplomacy', icon: 'diplomacy', title: 'Diplomacy', sub: 'Relations, pacts & inbox' },
  { window: 'military', icon: 'military', title: 'Military', sub: 'Readiness & operations' },
  { window: 'crisis', icon: 'crisis', title: 'Crisis Center', sub: 'Responses & cabinet decisions' },
  { window: 'projects', icon: 'projects', title: 'National Projects', sub: 'Build long-term capacity' }
];

function nationHero(country, gov) {
  const tags = [];
  const form = gov.formOfGovernment || gov.regimeClassification || gov.type;
  if (form) tags.push(tag(form, 'gold'));
  if (country.identity.region) tags.push(tag(country.identity.region, 'blue'));
  if (country.identity.incomeLevel) tags.push(tag(country.identity.incomeLevel));
  return `<div class="nation-hero">
    <div class="nation-hero-id">
      <span class="nation-hero-flag">${countryFlag(country)}</span>
      <div>
        <div class="nation-hero-title">${esc(country.identity.name)}</div>
        <div class="nation-hero-sub">${esc(gov.leader || 'No leader recorded')} · ${esc(country.identity.capital || 'No capital data')}${country.identity.region ? ` · ${esc(country.identity.region)}` : ''}</div>
        <div class="nation-hero-tags">${tags.join('')}</div>
      </div>
    </div>
    <div style="display:flex;gap:18px;align-items:center">
      ${metricMini('Approval', gov.approval)}
      ${metricMini('Stability', gov.stability)}
    </div>
  </div>`;
}

function metricMini(label, value) {
  const cls = Number.isFinite(value) ? (value >= 65 ? 'pos' : value <= 35 ? 'neg' : 'warn') : '';
  return `<div style="text-align:right">
    <div class="stat-tile-label">${esc(label)}</div>
    <div class="mono ${cls}" style="font-size:20px;font-weight:700">${esc(Number.isFinite(value) ? `${fmtScore(value, 0)}` : '—')}</div>
  </div>`;
}

function missionBrief(ctx) {
  const world = ctx.world;
  const mission = world?.mission;
  if (!mission) {
    return emptyBox('crown', 'No active mission', 'Choose a nation and mission from the title menu to begin a campaign.');
  }
  const standings = getAscendancyStandings(world);
  const row = standings.find((entry) => String(entry.countryId) === String(ctx.activeId));
  const path = mission.victoryPath === 'dominance' ? 'Dominance' : 'Ascendancy';
  const statusCls = mission.status === 'won' ? 'pos' : mission.status === 'lost' ? 'danger' : 'gold';
  const topRows = standings.slice(0, 4).map((entry) => ledgerRow(
    `#${entry.currentRank} ${entry.name}`,
    `<span class="mono">${esc(fmtScore(entry.score, 1))}</span>`
  )).join('');
  return `<div class="stack-sm">
    ${ledgerRow('Victory path', `<span class="gold">${esc(path)}</span>`)}
    ${ledgerRow('Mission status', tag(mission.status.toUpperCase(), statusCls))}
    ${ledgerRow('Term', esc(`${fmtDateShort(mission.startDate)} → ${fmtDateShort(mission.endDate)}`))}
    ${ledgerRow('Duration', esc(`${mission.durationYears} years`))}
    ${row ? ledgerRow('Current standing', esc(`#${row.currentRank} of ${standings.length} · score ${fmtScore(row.score, 1)} · growth ${fmtPct(row.percentGrowth, 1, true)}`)) : ''}
    ${mission.result ? `<div class="feedback-bar ${mission.status === 'won' ? 'is-ok' : 'is-err'}">${esc(mission.result)}</div>` : ''}
    ${topRows ? `<div style="margin-top:6px">${topRows}</div>` : ''}
  </div>`;
}

function briefTab(ctx) {
  const country = ctx.country;
  const world = ctx.world;
  if (!country) {
    return emptyBox('overview', 'No nation selected', 'Start a campaign to view your national briefing.');
  }
  const eco = country.economy || {};
  const fiscal = eco.fiscal || {};
  const pop = country.population || {};
  const gov = country.government || {};
  const id = country.id;

  const crises = getPlayerCrises(world).filter((crisis) => String(crisis.countryId) === String(world.mission?.playerCountryId || id));
  const decisions = getPendingDecisions(world, id);
  const conflicts = (world.conflicts || []).filter((conflict) => conflict.status === 'active' && conflict.countryIds?.some((cid) => String(cid) === String(id)));
  const events = (world.events || []).filter((event) => event.status === 'active' && event.affectedCountries?.some((entry) => String(entry.countryId) === String(id)));

  const gdpPoints = pointsFor(id, 'gdp');
  const approvalPoints = pointsFor(id, 'approval');
  const stabilityPoints = pointsFor(id, 'stability');

  return `<div class="stack-md">
    ${nationHero(country, gov)}
    <div class="grid-6">
      ${statTile({ label: 'GDP', value: fmtCompactUsd(eco.gdp), sub: `Per capita ${fmtCompactUsd(eco.gdpPerCapita)}`, accent: 'gold' })}
      ${statTile({ label: 'Real growth', value: fmtPct(eco.growth, 1, true), sub: 'Annual', valueClass: Number.isFinite(eco.growth) ? (eco.growth >= 0 ? 'pos' : 'neg') : '' })}
      ${statTile({ label: 'Inflation', value: fmtPct(eco.inflation, 1), sub: 'Annual', valueClass: Number.isFinite(eco.inflation) && eco.inflation > 6 ? 'warn' : '' })}
      ${statTile({ label: 'Unemployment', value: fmtPct(eco.unemployment, 1), sub: 'Labor force' })}
      ${statTile({ label: 'Treasury', value: fmtCompactUsd(fiscal.treasuryStock ?? eco.treasury), sub: 'Government cash', accent: 'blue' })}
      ${statTile({ label: 'National debt', value: fmtCompactUsd(eco.debt), sub: Number.isFinite(eco.debt) && eco.gdp > 0 ? `${fmtPct((eco.debt / eco.gdp) * 100, 0)} of GDP` : '—' })}
    </div>
    <div class="split-main-side">
      <div class="stack-md">
        ${sectionBlock('Economic trajectory', `<div class="chart-box">${renderLineChartSvg(gdpPoints, { color: '#D5AC68', formatValue: fmtCompactUsd, unitLabel: 'GDP trend', emptyMessage: 'Monthly GDP snapshots are recorded as simulation time advances.' })}</div>`, { iconName: 'gdp', meta: `${gdpPoints.length} monthly snapshot${gdpPoints.length === 1 ? '' : 's'}` })}
        <div class="grid-2">
          ${sectionBlock('Approval trend', `<div class="chart-box">${renderLineChartSvg(approvalPoints, { color: '#6C9BC8', formatValue: (v) => fmtScore(v, 0), unitLabel: 'Approval trend', emptyMessage: 'Advance time to chart approval.' })}</div>`, { iconName: 'government' })}
          ${sectionBlock('Stability trend', `<div class="chart-box">${renderLineChartSvg(stabilityPoints, { color: '#63AE83', formatValue: (v) => fmtScore(v, 0), unitLabel: 'Stability trend', emptyMessage: 'Advance time to chart stability.' })}</div>`, { iconName: 'stability' })}
        </div>
      </div>
      <div class="stack-md">
        ${sectionBlock('Mission brief', missionBrief(ctx), { iconName: 'crown' })}
        ${sectionBlock('Immediate priorities', `
          ${ledgerRow('Pending crises', `<span class="mono ${crises.length ? 'neg' : 'muted'}">${crises.length}</span>`)}
          ${ledgerRow('Cabinet decisions', `<span class="mono ${decisions.length ? 'warn' : 'muted'}">${decisions.length}</span>`)}
          ${ledgerRow('Active conflicts', `<span class="mono ${conflicts.length ? 'neg' : 'muted'}">${conflicts.length}</span>`)}
          ${ledgerRow('Active global events affecting you', `<span class="mono ${events.length ? 'warn' : 'muted'}">${events.length}</span>`)}
          ${ledgerRow('Last snapshot', esc(getCountrySeries(id).at(-1)?.label || formatDate(String(ctx.date).slice(0, 7))))}
        `, { iconName: 'crisis' })}
        ${metricBlockPair(country)}
      </div>
    </div>
    ${sectionBlock('Command shortcuts', `<div class="quick-launch-grid">
      ${SHORTCUTS.map((item) => `<button type="button" class="quick-tile" data-action="goto" data-window="${item.window}">
        ${icon(item.icon, 20)}
        <div><strong>${esc(item.title)}</strong><span>${esc(item.sub)}</span></div>
      </button>`).join('')}
    </div>`, { iconName: 'overview', meta: 'Open a dedicated management window' })}
    ${noteLine('Every indicator is computed from the live scenario model. Trend charts fill in as monthly snapshots accumulate during play.')}
  </div>`;
}

function metricBlockPair(country) {
  const gov = country.government || {};
  const pop = country.population || {};
  const youthRaw = pop.ageDistribution?.childrenPct ?? pop.baselineAgeDistribution?.childrenPct;
  const youthPct = Number.isFinite(youthRaw) ? youthRaw * (youthRaw <= 1.2 ? 100 : 1) : null;
  return `<section class="section-block">
    <div class="section-head"><h3>${icon('population', 13)}Social pulse</h3><span class="section-head-meta">${esc(pop.year ? `Baseline ${pop.year}` : 'Live model')}</span></div>
    <div class="section-body stack-sm">
      ${meterBlock({ label: 'Government approval', value: gov.approval, cls: Number.isFinite(gov.approval) ? (gov.approval >= 65 ? 'pos' : gov.approval <= 35 ? 'danger' : 'warn') : '' })}
      ${meterBlock({ label: 'National stability', value: gov.stability, cls: Number.isFinite(gov.stability) ? (gov.stability >= 65 ? 'pos' : gov.stability <= 35 ? 'danger' : 'warn') : '' })}
      ${meterBlock({ label: 'Children share of population', value: youthPct, cls: 'gold', valueText: Number.isFinite(youthPct) ? `${youthPct.toFixed(1)}%` : '—' })}
    </div>
  </section>`;
}

function standingsTab(ctx) {
  const world = ctx.world;
  if (!world?.mission) {
    return emptyBox('crown', 'No active mission', 'Standings are tracked after a campaign begins from the title menu.');
  }
  const standings = getAscendancyStandings(world);
  if (!standings.length) {
    return emptyBox('crown', 'Standings unavailable', 'Country baselines are required before great-power standings can be ranked.');
  }
  const rows = standings.slice(0, 15).map((entry) => {
    const selected = String(entry.countryId) === String(ctx.activeId);
    const country = ctx.models.get(String(entry.countryId));
    return `<tr class="${selected ? 'is-selected' : ''}">
      <td class="mono">#${entry.currentRank}</td>
      <td>${country ? countryFlag(country) : ''} ${esc(entry.name)}${selected ? ` ${tag('You', 'gold')}` : ''}</td>
      <td class="right mono">${esc(fmtScore(entry.score, 1))}</td>
      <td class="right mono ${entry.percentGrowth >= 0 ? 'pos' : 'neg'}">${esc(fmtPct(entry.percentGrowth, 1, true))}</td>
      <td class="right mono muted">${entry.startRank != null ? `#${entry.startRank} → #${entry.currentRank}` : '—'}</td>
    </tr>`;
  });
  const player = standings.find((entry) => String(entry.countryId) === String(ctx.activeId));
  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Great powers ranked', value: String(standings.length), accent: 'gold' })}
      ${statTile({ label: 'Your rank', value: player ? `#${player.currentRank}` : '—', sub: player ? fmtScore(player.score, 1) + ' pts' : '', accent: 'blue' })}
      ${statTile({ label: 'Your growth', value: player ? fmtPct(player.percentGrowth, 1, true) : '—', valueClass: player && player.percentGrowth < 0 ? 'neg' : 'pos' })}
      ${statTile({ label: 'Rank change', value: player && player.startRank != null ? `${player.currentRank - player.startRank > 0 ? '+' : ''}${player.currentRank - player.startRank}` : '—', sub: 'Positions gained' })}
    </div>
    ${sectionBlock('Great-power standings', `<div class="data-table-wrap"><table class="data-table" style="width:100%">
      <thead><tr><th>Rank</th><th>Nation</th><th class="right">Score</th><th class="right">Growth</th><th class="right">Campaign path</th></tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table></div>`, { iconName: 'crown', meta: 'Top 15 by composite power score' })}
    ${noteLine('Scores combine economic output, growth, population and military standing as computed by the mission rules.')}
  </div>`;
}

export const overviewWindow = {
  id: 'overview',
  title: 'National Overview',
  subtitle: 'Briefing, live indicators and mission status',
  icon: 'overview',
  size: 'wide',
  tabs: [
    { id: 'brief', label: 'Briefing', icon: 'overview' },
    { id: 'standings', label: 'Great powers', icon: 'crown' }
  ],
  defaultTab: 'brief',
  defaultState: () => ({}),
  title(ctx) {
    return ctx.country ? `${ctx.country.identity.name} · Overview` : 'National Overview';
  },
  subtitle(ctx) {
    const mission = ctx.world?.mission;
    if (!mission) return 'No active campaign';
    const path = mission.victoryPath === 'dominance' ? 'Dominance' : 'Ascendancy';
    return `${path} mission · ${ctx.date ? fmtDateShort(ctx.date) : '—'}`;
  },
  render(ctx, st, params, tab) {
    if (!ctx.world) return emptyBox('overview', 'No active world', 'Start a campaign from the title menu to view your national overview.');
    return tab === 'standings' ? standingsTab(ctx) : briefTab(ctx);
  },
  actions: {
    goto(ctx, st, dataset) {
      if (!dataset.window) return {};
      return { open: dataset.window };
    }
  }
};
