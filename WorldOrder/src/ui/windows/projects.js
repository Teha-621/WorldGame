/**
 * National Projects window — quick catalogue and pipeline over the expanded
 * development model. Detailed planning, regions, financing, international
 * corridors and maintenance live in the Infrastructure & Development window.
 */

import {
  esc, fmtCompactUsd, fmtPct, fmtScore
} from '../format.js?v=35';
import {
  emptyBox, ledgerRow, meterBlock, noteLine, sectionBlock, statTile, tag
} from '../components.js?v=35';
import { icon } from '../icons.js?v=35';
import {
  DEVELOPMENT_PROJECTS, getCountryRegions, getProjectProgress,
  projectStatusLabel, startDevelopmentProject
} from '../../development.js?v=3';
import { formatMonth } from './helpers.js?v=38';

const CATEGORY_ICONS = {
  roads: 'road', rail: 'rail', airports: 'flag', seaports: 'trade',
  electricity: 'power', energy: 'industry', water: 'layers', telecom: 'technology',
  industrial: 'industry', 'public-transport': 'road', logistics: 'trade', 'public-buildings': 'hospital'
};

const OUTCOME_LABELS = {
  infrastructure: 'Infrastructure capacity',
  energyCapacity: 'Energy capacity',
  healthCapacity: 'Health capacity',
  humanCapital: 'Human capital',
  technologyCapacity: 'Technology capacity',
  agricultureCapacity: 'Agriculture capacity'
};

const ACTIVE_STATUSES = ['proposal', 'feasibility', 'approval', 'funding', 'construction', 'delayed', 'suspended'];

function baselineComplete(country) {
  const economy = country?.economy;
  const fiscal = economy?.fiscal;
  return Number.isFinite(economy?.gdp) && economy.gdp > 0
    && Number.isFinite(fiscal?.taxRevenueSharePct) && Number.isFinite(fiscal?.expenditureSharePct)
    && Number.isFinite(fiscal?.taxMultiplier) && Number.isFinite(fiscal?.cumulativeBalance);
}

function financeModel(country) {
  const economy = country?.economy;
  const fiscal = economy?.fiscal;
  const complete = baselineComplete(country);
  const monthlyRevenue = complete ? economy.gdp * fiscal.taxRevenueSharePct / 100 * fiscal.taxMultiplier / 12 : null;
  return { complete, monthlyRevenue };
}

function projectCommitments(world, countryId) {
  const id = String(countryId);
  return (world.infrastructure?.projects || []).reduce((sum, item) => {
    if (item.scope === 'international' && !(item.countryIds || []).includes(id)) return sum;
    if (String(item.countryId) !== id && !(item.countryIds || []).includes(id)) return sum;
    const share = item.participants?.find((entry) => String(entry.countryId) === id)?.share ?? 1;
    if (ACTIVE_STATUSES.includes(item.status)) return sum + (item.monthlyCost || 0) * share;
    if (item.status === 'operating') return sum + (item.monthlyMaintenance || 0) * share;
    return sum;
  }, 0);
}

function statusTag(project) {
  const cls = project.status === 'operating' ? 'pos'
    : project.status === 'cancelled' ? 'danger'
      : project.status === 'completed' ? 'blue'
        : project.scope === 'repair' ? 'danger' : 'gold';
  return tag(projectStatusLabel(project), cls);
}

function catalogTab(ctx) {
  const country = ctx.country;
  const world = ctx.world;
  if (!country || !world) return emptyBox('projects', 'No active nation', 'Start a campaign to commission national projects.');
  const { complete, monthlyRevenue } = financeModel(country);
  const gdp = country.economy?.gdp;
  const commitments = projectCommitments(world, country.id);
  const cap = complete ? monthlyRevenue * 0.11 : null;
  const headroom = complete ? Math.max(0, cap - commitments) : null;

  const cards = DEVELOPMENT_PROJECTS.map((definition) => {
    const totalCost = Number.isFinite(gdp) && gdp > 0 ? gdp * definition.costShare : null;
    const monthlyCost = totalCost != null ? totalCost / definition.months : null;
    const maintenance = totalCost != null ? totalCost * definition.maintenanceRate / 12 : null;
    const affordable = complete && monthlyCost != null && commitments + monthlyCost <= cap + 1e-6;
    const reason = !complete
      ? 'Complete GDP and fiscal baseline required'
      : affordable ? '' : 'Exceeds the 11% monthly revenue ceiling';
    return `<article class="project-card">
      <div class="project-card-head">
        <div class="project-card-icon">${icon(CATEGORY_ICONS[definition.category] || 'projects', 17)}</div>
        <div>
          <h4>${esc(definition.name)}</h4>
          <div class="project-card-meta">${esc(definition.months)} months · +${esc(String(definition.effect))} ${esc(OUTCOME_LABELS[definition.outcome] || definition.outcome)} at full ramp</div>
        </div>
      </div>
      <div class="stack-sm">
        ${ledgerRow('Total capital cost', `<span class="mono">${esc(fmtCompactUsd(totalCost))}</span>`)}
        ${ledgerRow('Monthly draw', `<span class="mono">${esc(fmtCompactUsd(monthlyCost))}</span>`)}
        ${ledgerRow('Maintenance once operating', `<span class="mono">${esc(fmtCompactUsd(maintenance))}/mo</span>`)}
        ${ledgerRow('Cost share of GDP', `<span class="mono">${esc(fmtPct(definition.costShare * 100, 2))}</span>`)}
      </div>
      ${reason ? `<div class="project-card-meta neg">${esc(reason)}</div>` : ''}
      <button type="button" class="btn-primary" data-action="start-project" data-type="${esc(definition.type)}" ${affordable ? '' : 'disabled'}>Commission project</button>
    </article>`;
  }).join('');

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Monthly revenue', value: fmtCompactUsd(monthlyRevenue), sub: complete ? 'Fiscal engine baseline' : 'Baseline incomplete' })}
      ${statTile({ label: 'Funding ceiling', value: fmtCompactUsd(cap), sub: '11% of monthly revenue', accent: 'gold' })}
      ${statTile({ label: 'Existing commitments', value: fmtCompactUsd(commitments), sub: 'Construction draws + maintenance', accent: 'blue' })}
      ${statTile({ label: 'Headroom', value: fmtCompactUsd(headroom), sub: headroom != null ? 'Available for new projects' : 'Unavailable', valueClass: headroom === 0 && complete ? 'warn' : '' })}
    </div>
    <div class="infra-command-row">
      <button type="button" class="btn-primary" data-action="open-infrastructure" data-tab="projects">Open Infrastructure & Development</button>
      <span class="project-card-meta">Choose regions, scale and financing inside the dedicated infrastructure window.</span>
    </div>
    ${complete ? '' : `<div class="feedback-bar is-err">This country's GDP or fiscal baseline is incomplete, so project financing cannot be calculated. Choose a country with full baseline data.</div>`}
    ${sectionBlock('Project catalog', `<div class="project-grid">${cards}</div>`, { iconName: 'projects', meta: `${DEVELOPMENT_PROJECTS.length} national programmes` })}
    ${noteLine('Commissioned projects enter a proposal-to-operation lifecycle. Monthly draws are charged from the treasury during construction; once operating, projects require maintenance and build their benefit over a 12-month ramp.')}
  </div>`;
}

function pipelineTab(ctx) {
  const world = ctx.world;
  const country = ctx.country;
  if (!world || !country) return emptyBox('projects', 'No active nation', 'Start a campaign to view the project pipeline.');
  const id = String(country.id);
  const projects = (world.infrastructure?.projects || [])
    .filter((item) => String(item.countryId) === id || (item.countryIds || []).includes(id))
    .sort((a, b) => String(b.createdAtMonth || '').localeCompare(String(a.createdAtMonth || '')) || String(a.id).localeCompare(String(b.id)));
  const building = projects.filter((project) => ACTIVE_STATUSES.includes(project.status));
  const operating = projects.filter((project) => project.status === 'operating');
  const annualDraw = building.reduce((sum, project) => sum + (project.monthlyCost || 0), 0) * 12 + operating.reduce((sum, project) => sum + (project.monthlyMaintenance || 0), 0) * 12;
  const regions = getCountryRegions(world, country.id);

  const cards = projects.map((project) => {
    const progress = Math.round(getProjectProgress(project));
    return `<article class="project-card">
      <div class="project-card-head">
        <div class="project-card-icon">${icon(CATEGORY_ICONS[project.category] || 'projects', 17)}</div>
        <div>
          <h4>${esc(project.name)}</h4>
          <div class="project-card-meta">${statusTag(project)} ${esc(project.location || regions.find((region) => region.id === project.regionId)?.name || 'National')} · started ${esc(formatMonth(String(project.startedDate || project.createdAtMonth || '').slice(0, 7)))}</div>
        </div>
      </div>
      ${meterBlock({ label: project.status === 'operating' ? 'Commissioned' : 'Lifecycle progress', value: progress, cls: project.status === 'operating' ? 'pos' : 'gold', valueText: `${progress}%${ACTIVE_STATUSES.includes(project.status) ? ` · ${project.monthsRemaining} mo left` : ''}` })}
      <div class="stack-sm">
        ${ledgerRow('Financing', esc(project.financing?.label || project.financing?.method || 'National government'))}
        ${ledgerRow('Capital cost', `<span class="mono">${esc(fmtCompactUsd(project.totalCost))}</span>`)}
        ${ledgerRow(project.status === 'operating' ? 'Maintenance' : 'Monthly draw', `<span class="mono">${esc(fmtCompactUsd(project.status === 'operating' ? project.monthlyMaintenance : project.monthlyCost))}/mo</span>`)}
        ${project.status === 'operating' ? ledgerRow('Condition / reliability', `<span class="mono">${esc(fmtScore(project.condition ?? 100, 1))} / ${esc(fmtScore(project.reliability ?? 100, 1))}</span>`) : ''}
        ${project.completionDate ? ledgerRow('Completed', esc(formatMonth(String(project.completionDate).slice(0, 7)))) : ''}
      </div>
    </article>`;
  }).join('');

  const outcomes = country.development?.policyOutcomes || {};
  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'In pipeline', value: String(building.length), accent: 'gold' })}
      ${statTile({ label: 'Operating', value: String(operating.length), accent: 'pos' })}
      ${statTile({ label: 'Annualised obligations', value: fmtCompactUsd(annualDraw), sub: 'Construction + maintenance', accent: 'blue' })}
      ${statTile({ label: 'Completed capacity', value: fmtScore(Object.values(outcomes).reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0), 0), sub: 'Sum of development outcomes' })}
    </div>
    <div class="infra-command-row">
      <button type="button" class="btn-primary" data-action="open-infrastructure" data-tab="projects">Open Construction Projects</button>
      <button type="button" class="btn-secondary" data-action="open-infrastructure" data-tab="maintenance">Open Maintenance</button>
    </div>
    ${projects.length
      ? sectionBlock('Programme pipeline', `<div class="project-grid">${cards}</div>`, { iconName: 'projects', meta: `${projects.length} project${projects.length === 1 ? '' : 's'}` })
      : emptyBox('projects', 'No projects commissioned', 'Pick a programme from the catalog to begin building long-term capacity.')}
    ${sectionBlock('Development outcomes', `<div class="stack-sm">
      ${Object.entries(outcomes).map(([key, value]) => meterBlock({ label: OUTCOME_LABELS[key] || key, value: Number.isFinite(value) ? value : 0, cls: 'blue', valueText: Number.isFinite(value) ? fmtScore(value, 1) : '—' })).join('')}
    </div>`, { iconName: 'layers', meta: 'Live capacity scores' })}
  </div>`;
}

export const projectsWindow = {
  id: 'projects',
  title: 'National Projects',
  subtitle: 'Long-term capacity programmes and construction pipeline',
  icon: 'projects',
  size: 'wide',
  tabs: [
    { id: 'catalog', label: 'Catalog', icon: 'projects' },
    { id: 'pipeline', label: 'Pipeline', icon: 'layers' }
  ],
  defaultTab: 'catalog',
  defaultState: () => ({}),
  headerTags(ctx) {
    const id = String(ctx.activeId || '');
    const count = (ctx.world?.infrastructure?.projects || []).filter((project) => String(project.countryId) === id || (project.countryIds || []).includes(id)).length;
    return count ? tag(`${count} PROJECT${count === 1 ? '' : 'S'}`, 'blue') : '';
  },
  render(ctx, st, params, tab) {
    if (!ctx.world?.mission) return emptyBox('projects', 'No active campaign', 'Start a campaign to view national projects.');
    return tab === 'pipeline' ? pipelineTab(ctx) : catalogTab(ctx);
  },
  actions: {
    'start-project'(ctx, st, dataset) {
      const regions = getCountryRegions(ctx.world, ctx.activeId);
      const neediest = [...regions].sort((a, b) => (a.developmentLevel || 0) - (b.developmentLevel || 0) || String(a.id).localeCompare(String(b.id)))[0];
      const result = startDevelopmentProject(ctx.world, ctx.activeId, dataset.type, { regionId: neediest?.id, financingMethod: 'national', month: ctx.month });
      if (!result.ok) return { kind: 'err', message: result.reason || 'Unable to start project.' };
      ctx.refreshChrome?.();
      return {
        kind: 'ok',
        message: `${result.project.name} proposed for ${result.project.location}. Capital cost ${fmtCompactUsd(result.project.totalCost)} over ${result.project.totalMonths} months; monthly draw ${fmtCompactUsd(result.project.monthlyCost)}.`,
        toast: `Project proposed: ${result.project.name}`
      };
    },
    'open-infrastructure'(ctx, st, dataset) {
      return { open: 'infrastructure', openOptions: { key: 'infrastructure', tab: dataset.tab || 'overview' } };
    }
  }
};
