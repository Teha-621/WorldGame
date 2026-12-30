/**
 * Infrastructure & Development window — national overview, regional planning
 * zones, sector management, construction pipeline, international projects,
 * financing and maintenance. Every value is read from the development model.
 */

import {
  esc, countryFlag, fmtCompactUsd, fmtPct, fmtScore
} from '../format.js?v=35';
import { renderGaugeSvg } from '../charts.js?v=35';
import {
  dataTable, emptyBox, ledgerRow, meterBlock, noteLine, optionCards,
  sectionBlock, segGroup, sliderControl, statTile, tag
} from '../components.js?v=35';
import { icon } from '../icons.js?v=35';
import {
  DEVELOPMENT_PROJECTS, FINANCING_METHODS, INTERNATIONAL_PROJECT_TYPES,
  getCategoryEntries, getCountryRegions, getFinancingSummary, getFinancingMethod,
  getInfrastructureCategory, getInfrastructureOverview, getMaintenanceSummary,
  getProjectDefinition, getProjectParticipants, getProjectProgress,
  launchDevelopmentProgram, proposeInternationalProject, projectStatusLabel,
  setMaintenanceBudget, startDevelopmentProject
} from '../../development.js?v=3';
import { formatMonth } from './helpers.js?v=38';

const OUTCOME_LABELS = {
  infrastructure: 'Infrastructure capacity',
  energyCapacity: 'Energy capacity',
  healthCapacity: 'Health capacity',
  humanCapital: 'Human capital',
  technologyCapacity: 'Technology capacity',
  agricultureCapacity: 'Agriculture capacity'
};

const CATEGORY_ICONS = {
  roads: 'road',
  rail: 'rail',
  airports: 'flag',
  seaports: 'trade',
  electricity: 'power',
  energy: 'industry',
  water: 'layers',
  telecom: 'technology',
  industrial: 'industry',
  'public-transport': 'road',
  logistics: 'trade',
  'public-buildings': 'hospital'
};

const SECTOR_TABS = {
  transport: {
    title: 'Transportation',
    categories: ['roads', 'rail', 'airports', 'seaports', 'public-transport', 'logistics'],
    icon: 'road',
    note: 'Transport networks raise regional accessibility and connectivity and expand trade capacity when projects reach operation.'
  },
  energy: {
    title: 'Energy',
    categories: ['electricity', 'energy'],
    icon: 'power',
    note: 'Grid and generation capacity support industrial productivity and household energy reliability. Capacity builds progressively over a 12-month ramp after commissioning.'
  },
  telecom: {
    title: 'Telecommunications',
    categories: ['telecom'],
    icon: 'technology',
    note: 'Telecom networks improve technology capacity and lower communication costs for firms and public services.'
  },
  water: {
    title: 'Water Infrastructure',
    categories: ['water'],
    icon: 'layers',
    note: 'Water supply and treatment capacity supports public health and industrial production.'
  }
};

const ACTIVE_STATUSES = ['proposal', 'feasibility', 'approval', 'funding', 'construction', 'delayed', 'suspended'];

function countryName(ctx, id) {
  return ctx.models?.get(String(id))?.identity?.name || ctx.world?.countries?.[id]?.identity?.name || String(id ?? 'Unknown');
}

function flagFor(ctx, id) {
  return `<span class="news-flag">${countryFlag(ctx.models?.get(String(id)) || ctx.world?.countries?.[id])}</span>`;
}

function projectCategoryId(project) {
  if (project.category) return project.category;
  const definition = getProjectDefinition(project.type) || INTERNATIONAL_PROJECT_TYPES.find((item) => item.type === project.type);
  return definition?.category || 'roads';
}

function categoryLabel(categoryId) {
  return getInfrastructureCategory(categoryId).label;
}

function baselineComplete(country) {
  const economy = country?.economy;
  const fiscal = economy?.fiscal;
  return Number.isFinite(economy?.gdp) && economy.gdp > 0
    && Number.isFinite(fiscal?.taxRevenueSharePct) && Number.isFinite(fiscal?.expenditureSharePct)
    && Number.isFinite(fiscal?.taxMultiplier) && Number.isFinite(fiscal?.cumulativeBalance);
}

function statusTag(project) {
  const label = projectStatusLabel(project);
  const cls = project.status === 'operating' ? 'pos'
    : project.status === 'cancelled' ? 'danger'
      : project.status === 'completed' ? 'blue'
        : project.scope === 'repair' ? 'danger' : 'gold';
  return tag(label, cls);
}

function playerProjects(ctx) {
  const activeId = String(ctx.activeId || '');
  return (ctx.world?.infrastructure?.projects || []).filter((project) => String(project.countryId) === activeId || (project.countryIds || []).includes(activeId));
}

function countryProjects(ctx, countryId) {
  const id = String(countryId);
  return (ctx.world?.infrastructure?.projects || []).filter((project) => String(project.countryId) === id || (project.countryIds || []).includes(id));
}

function ensureState(ctx, st) {
  const country = ctx.country;
  const regions = country ? getCountryRegions(ctx.world, country.id) : [];
  if (!getProjectDefinition(st.projectType)) st.projectType = 'roads';
  if (!regions.some((region) => region.id === st.projectRegion)) {
    const neediest = [...regions].sort((a, b) => (a.developmentLevel || 0) - (b.developmentLevel || 0) || String(a.id).localeCompare(String(b.id)))[0];
    st.projectRegion = neediest?.id || 'rural';
  }
  if (!FINANCING_METHODS.some((method) => method.id === st.projectFinancing) || st.projectFinancing === 'emergency') st.projectFinancing = 'national';
  if (!Number.isFinite(Number(st.projectScale))) st.projectScale = 100;
  if (!INTERNATIONAL_PROJECT_TYPES.some((definition) => definition.type === st.intlType)) st.intlType = 'rail';
  if (!Number.isFinite(Number(st.intlScale))) st.intlScale = 100;
  if (!st.projectFilter) st.projectFilter = 'all';
  return regions;
}

function internationalPartners(ctx) {
  const world = ctx.world;
  const lead = ctx.country;
  if (!world || !lead) return [];
  const leadId = String(lead.id);
  const blocked = new Set();
  for (const sanction of world.diplomacy?.sanctions || []) {
    if (sanction.status === 'active' && (sanction.countryIds || []).map(String).includes(leadId)) {
      for (const id of sanction.countryIds || []) if (String(id) !== leadId) blocked.add(String(id));
    }
  }
  return Object.values(world.countries || {})
    .filter((country) => String(country.id) !== leadId && !blocked.has(String(country.id)))
    .map((country) => ({
      country,
      relation: lead.diplomacy?.relations?.[country.id] ?? 0,
      sameRegion: Boolean(lead.identity?.region && lead.identity.region === country.identity?.region)
    }))
    .filter((entry) => entry.relation >= 12)
    .sort((a, b) => Number(b.sameRegion) - Number(a.sameRegion) || b.relation - a.relation || a.country.identity.name.localeCompare(b.country.identity.name));
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

function categoriesTable(categories) {
  return dataTable(
    ['Category', { label: 'Score', right: true }, { label: 'Condition', right: true }, { label: 'Reliability', right: true }, { label: 'Capacity', right: true }, { label: 'Operating', right: true }, { label: 'Pipeline', right: true }, { label: 'Trade bonus', right: true }],
    categories.map((category) => `<tr>
      <td>${icon(CATEGORY_ICONS[category.id] || 'infrastructure', 12)} ${esc(category.label)}</td>
      <td class="right mono">${esc(fmtScore(category.score, 1))}</td>
      <td class="right mono">${esc(fmtScore(category.condition, 1))}</td>
      <td class="right mono">${esc(fmtScore(category.reliability, 1))}</td>
      <td class="right mono">${esc(fmtScore(category.capacity, 1))}</td>
      <td class="right mono">${esc(String(category.operatingCount))}</td>
      <td class="right mono">${esc(String(category.activeCount))}</td>
      <td class="right mono">${category.tradeBonus ? esc(`+${fmtScore(category.tradeBonus, 1)}%`) : '—'}</td>
    </tr>`)
  );
}

function overviewTab(ctx, st) {
  const country = ctx.country;
  const world = ctx.world;
  const overview = getInfrastructureOverview(world, country);
  if (!overview) return emptyBox('infrastructure', 'No national infrastructure data', 'Select a country with economic data to review its infrastructure.');
  const regions = getCountryRegions(world, country.id);
  const maintenance = getMaintenanceSummary(world, country.id);
  const summary = getFinancingSummary(world, country.id);
  const statusCounts = {};
  for (const project of overview.projects) statusCounts[project.status] = (statusCounts[project.status] || 0) + 1;
  const recentHistory = (world.developmentState?.history || []).filter((entry) => String(entry.countryId) === String(country.id)).slice(-8).reverse();
  const tiles = [
    statTile({ label: 'Composite infrastructure score', value: fmtScore(overview.compositeScore, 1), sub: `Observed baseline ${fmtScore(overview.baseline, 1)} · ${overview.cities} planning zones`, accent: 'gold' }),
    statTile({ label: 'Operating assets', value: String(overview.operatingProjects.length), sub: `${overview.activeProjects.length} project${overview.activeProjects.length === 1 ? '' : 's'} in the pipeline`, accent: 'pos' }),
    statTile({ label: 'Average quality', value: fmtScore(overview.averageQuality, 1), sub: `Average condition ${fmtScore(overview.averageCondition, 1)}` }),
    statTile({ label: 'Trade capacity bonus', value: fmtPct(overview.tradeCapacityBonusPct), sub: 'Applied by the trade model', accent: 'blue' })
  ];
  const gauge = `<div class="infra-gauge-wrap">
      <div class="infra-gauge">${renderGaugeSvg(overview.compositeScore, { label: 'Infra', color: '#D5AC68', size: 132 })}<span>Composite score</span></div>
      <div class="infra-gauge">${renderGaugeSvg(overview.averageCondition, { label: 'Cond', color: '#63AE83', size: 132 })}<span>Average condition</span></div>
      <div class="infra-gauge">${renderGaugeSvg(overview.maintenanceBudgetPct, { label: 'Maint', color: '#6C9BC8', size: 132 })}<span>Maintenance funding</span></div>
    </div>`;
  const regionMeters = regions.map((region) => `<div class="infra-region-mini">
      <div class="infra-region-mini-head"><strong>${esc(region.name)}</strong>${tag(`${fmtScore(region.developmentLevel, 0)} dev`, 'gold')}</div>
      ${meterBlock({ label: 'Quality', value: region.quality, cls: 'gold', valueText: fmtScore(region.quality, 1) })}
      ${meterBlock({ label: 'Development', value: region.developmentLevel, cls: 'blue', valueText: fmtScore(region.developmentLevel, 1) })}
      ${meterBlock({ label: 'Condition', value: region.condition, cls: region.condition < 40 ? 'danger' : 'pos', valueText: fmtScore(region.condition, 1) })}
    </div>`).join('');
  const side = `<div class="stack-md">
      ${sectionBlock('National ledger', `<div class="ledger-list">
        ${ledgerRow('Observed baseline index', esc(fmtScore(overview.baseline, 1)))}
        ${ledgerRow('Operating maintenance due', `<span class="mono">${esc(fmtCompactUsd(maintenance.monthlyDue))}/mo</span>`)}
        ${ledgerRow('Maintenance paid', `<span class="mono">${esc(fmtCompactUsd(maintenance.monthlyPaid))}/mo</span>`)}
        ${ledgerRow('Maintenance backlog', `<span class="mono ${maintenance.backlog > 0 ? 'neg' : ''}">${esc(fmtCompactUsd(maintenance.backlog))}/mo</span>`)}
        ${ledgerRow('Active development loans', `<span class="mono">${esc(String(summary.activeLoans.length))} · ${esc(fmtCompactUsd(summary.loanBalance))} balance</span>`)}
        ${ledgerRow('External investment', `<span class="mono">${esc(fmtCompactUsd(summary.externalInvestment))}</span>`)}
        ${ledgerRow('Development programs', esc(String(summary.programs.length)))}
      </div>`, { iconName: 'budget', meta: 'Simulation obligations' })}
      ${sectionBlock('Recent development activity', recentHistory.length
        ? `<div class="infra-history-list">${recentHistory.map((entry) => `<div class="infra-history-row"><span class="mono">${esc(formatMonth(entry.month))}</span><span>${esc(entry.text)}</span></div>`).join('')}</div>`
        : '<p class="note-line">No project activity recorded for this country yet.</p>', { iconName: 'history', meta: `${recentHistory.length} event${recentHistory.length === 1 ? '' : 's'}` })}
    </div>`;
  return `<div class="stack-md infra-root">
    <div class="grid-4">${tiles.join('')}</div>
    <div class="infra-command-row">
      <button type="button" class="btn-primary" data-action="show-map-overlay">${icon('map', 14)} Infrastructure overlay on world map</button>
      <button type="button" class="btn-secondary" data-action="goto-projects-tab">Open construction projects</button>
      <button type="button" class="btn-secondary" data-action="launch-program">Launch national development program</button>
    </div>
    <div class="split-main-side">
      <div class="stack-md">
        ${sectionBlock('Infrastructure gauges', gauge, { iconName: 'infrastructure', meta: 'Composite, condition and maintenance' })}
        ${sectionBlock('Category performance', `<div class="infra-region-grid">${regionMeters}</div>`, { iconName: 'layers', meta: 'Regional planning zones' })}
      </div>
      ${side}
    </div>
    ${sectionBlock('All 12 infrastructure categories', categoriesTable(overview.categories), { iconName: 'infrastructure', meta: `${overview.projects.length} project${overview.projects.length === 1 ? '' : 's'} recorded` })}
    ${sectionBlock('Pipeline by lifecycle stage', overview.projects.length
      ? `<div class="infra-stage-grid">${['proposal', 'feasibility', 'approval', 'funding', 'construction', 'delayed', 'operating', 'completed', 'cancelled'].map((status) => `<div class="infra-stage ${statusCounts[status] ? 'has-items' : ''}"><span>${esc(statusLabelOnly(status))}</span><strong>${esc(String(statusCounts[status] || 0))}</strong></div>`).join('')}</div>`
      : emptyBox('projects', 'No projects yet', 'Commission a project from the Construction Projects tab or launch a national development program.'), { iconName: 'projects', meta: `${overview.activeProjects.length} active · ${overview.operatingProjects.length} operating` })}
    ${noteLine('Infrastructure scores combine observed baselines, regional condition and the ramped effect of operating projects. Benefits accrue gradually over 12 months after commissioning.')}
  </div>`;
}

function statusLabelOnly(status) {
  return { proposal: 'Proposal', feasibility: 'Feasibility', approval: 'Approval', funding: 'Budget', construction: 'Construction', delayed: 'Delayed', operating: 'Operating', completed: 'Completed', cancelled: 'Cancelled', suspended: 'Suspended' }[status] || status;
}

/* ------------------------------------------------------------------ */
/* Regions                                                             */
/* ------------------------------------------------------------------ */

function regionsTab(ctx) {
  const country = ctx.country;
  const world = ctx.world;
  const regions = getCountryRegions(world, country.id);
  const summary = getFinancingSummary(world, country.id);
  const overview = getInfrastructureOverview(world, country);
  const projects = countryProjects(ctx, country.id);
  const regionCards = regions.map((region) => {
    const regionProjects = projects.filter((project) => {
      if (project.scope === 'international') return (project.regionByCountry?.[country.id] || project.regionId) === region.id;
      return project.regionId === region.id;
    });
    return `<article class="infra-region-card ${region.repairNeeded ? 'is-damaged' : ''}">
      <div class="infra-region-card-head">
        <div>
          <h4>${esc(region.name)}</h4>
          <span class="project-card-meta">${tag(region.type === 'capital' ? 'Capital district' : region.type === 'secondary' ? 'Secondary cities' : 'Rural districts', region.type === 'rural' ? 'gold' : 'blue')} ${tag(`Development ${fmtScore(region.developmentLevel, 1)}`, '')}</span>
        </div>
        ${region.repairNeeded ? tag(`${Math.round(region.damage || 0)}% damaged`, 'danger') : (region.constructionActivity > 0 ? tag(`${region.constructionActivity} building`, 'gold') : tag('Stable', 'pos'))}
      </div>
      <div class="stack-sm">
        ${meterBlock({ label: 'Quality', value: region.quality, cls: 'gold', valueText: fmtScore(region.quality, 1) })}
        ${meterBlock({ label: 'Development level', value: region.developmentLevel, cls: 'blue', valueText: fmtScore(region.developmentLevel, 1) })}
        ${meterBlock({ label: 'Accessibility', value: region.accessibility, cls: 'blue', valueText: fmtScore(region.accessibility, 1) })}
        ${meterBlock({ label: 'Transport connectivity', value: region.connectivity, cls: 'blue', valueText: fmtScore(region.connectivity, 1) })}
        ${meterBlock({ label: 'Capacity', value: region.capacity, cls: 'gold', valueText: fmtScore(region.capacity, 1) })}
        ${meterBlock({ label: 'Condition', value: region.condition, cls: region.condition < 40 ? 'danger' : 'pos', valueText: fmtScore(region.condition, 1) })}
      </div>
      <div class="ledger-list">
        ${ledgerRow('Regional investment', `<span class="mono">${esc(fmtCompactUsd(region.investment))}</span>`)}
        ${ledgerRow('Maintenance requirement', `<span class="mono">${esc(fmtScore(region.maintenanceRequirement, 1))} · ${esc(fmtCompactUsd(region.maintenanceRequiredMonthly))}/mo</span>`)}
        ${ledgerRow('Construction activity', esc(`${region.constructionActivity} active project${region.constructionActivity === 1 ? '' : 's'}`))}
        ${ledgerRow('Projects linked', esc(`${regionProjects.length} · ${regionProjects.filter((project) => project.status === 'operating').length} operating`))}
      </div>
    </article>`;
  }).join('');
  const table = dataTable(
    ['Planning zone', { label: 'Development', right: true }, { label: 'Quality', right: true }, { label: 'Condition', right: true }, { label: 'Accessibility', right: true }, { label: 'Connectivity', right: true }, { label: 'Capacity', right: true }, { label: 'Invested', right: true }, { label: 'Damage', right: true }],
    regions.map((region) => `<tr>
      <td>${esc(region.name)}</td>
      <td class="right mono">${esc(fmtScore(region.developmentLevel, 1))}</td>
      <td class="right mono">${esc(fmtScore(region.quality, 1))}</td>
      <td class="right mono">${esc(fmtScore(region.condition, 1))}</td>
      <td class="right mono">${esc(fmtScore(region.accessibility, 1))}</td>
      <td class="right mono">${esc(fmtScore(region.connectivity, 1))}</td>
      <td class="right mono">${esc(fmtScore(region.capacity, 1))}</td>
      <td class="right mono">${esc(fmtCompactUsd(region.investment))}</td>
      <td class="right mono">${region.damage > 0.5 ? esc(`${fmtScore(region.damage, 1)}%`) : '—'}</td>
    </tr>`)
  );
  const programs = summary.programs;
  return `<div class="stack-md infra-root">
    <div class="grid-4">
      ${statTile({ label: 'Planning zones', value: String(regions.length), sub: 'Derived from geography and national data', accent: 'gold' })}
      ${statTile({ label: 'Neediest region', value: [...regions].sort((a, b) => a.developmentLevel - b.developmentLevel)[0]?.name || '—', sub: 'Lowest development level' })}
      ${statTile({ label: 'Under construction', value: String(regions.reduce((sum, region) => sum + (region.constructionActivity || 0), 0)), sub: 'Regional construction activity', accent: 'blue' })}
      ${statTile({ label: 'Regional investment', value: fmtCompactUsd(regions.reduce((sum, region) => sum + (region.investment || 0), 0)), sub: 'Capital allocated by project region', accent: 'pos' })}
    </div>
    <div class="split-main-side">
      <div class="infra-region-grid">${regionCards}</div>
      <div class="stack-md">
        ${sectionBlock('National development program', `<p class="note-line">A development program targets the country's least developed regions with a coordinated package of multiple projects (up to three planning zones) using development-program financing.</p>
          <div class="infra-action-stack">
            <button type="button" class="btn-primary" data-action="launch-program">Launch development program</button>
          </div>`, { iconName: 'target', meta: `${programs.length} program${programs.length === 1 ? '' : 's'} on record` })}
        ${programs.length ? sectionBlock('Programs', `<div class="infra-history-list">${[...programs].reverse().slice(0, 6).map((program) => `<div class="infra-history-row"><span class="mono">${esc(formatMonth(program.month))}</span><span>${esc(program.name)} · ${program.projectIds.length} projects · ${esc(fmtCompactUsd(program.investment))}</span></div>`).join('')}</div>`, { iconName: 'projects', meta: `${programs.length} launched` }) : ''}
      </div>
    </div>
    ${sectionBlock('Regional development matrix', table, { iconName: 'layers', meta: 'Quality, development, accessibility, connectivity, capacity' })}
    ${noteLine('Planning zones are derived from the existing country model (capital, secondary cities, rural districts) using observed income, urbanization and development data. No separate map geometry is created.')}
  </div>`;
}

/* ------------------------------------------------------------------ */
/* Sector tabs                                                         */
/* ------------------------------------------------------------------ */

function sectorTab(ctx, st, sectorKey) {
  const sector = SECTOR_TABS[sectorKey];
  const country = ctx.country;
  const world = ctx.world;
  const overview = getInfrastructureOverview(world, country);
  if (!overview) return emptyBox('infrastructure', 'No infrastructure data', 'This country has no economic baseline for infrastructure analytics.');
  const entries = getCategoryEntries(world, country, sector.categories);
  const projects = overview.projects.filter((project) => sector.categories.includes(projectCategoryId(project)));
  const active = projects.filter((project) => ACTIVE_STATUSES.includes(project.status));
  const operating = projects.filter((project) => project.status === 'operating');
  const outcomes = country.development?.policyOutcomes || {};
  const outcomeKeys = [...new Set(entries.map((entry) => entry.outcome))];
  const cards = entries.map((category) => `<article class="infra-sector-card">
      <div class="infra-region-card-head">
        <div class="project-card-head">
          <div class="project-card-icon">${icon(CATEGORY_ICONS[category.id] || 'infrastructure', 17)}</div>
          <div><h4>${esc(category.label)}</h4><span class="project-card-meta">${category.operatingCount} operating · ${category.activeCount} in pipeline</span></div>
        </div>
        ${tag(`Score ${fmtScore(category.score, 1)}`, 'gold')}
      </div>
      <p class="note-line">${esc(category.description)}</p>
      <div class="stack-sm">
        ${meterBlock({ label: 'Capacity score', value: category.score, cls: 'gold', valueText: fmtScore(category.score, 1) })}
        ${meterBlock({ label: 'Capacity index', value: Math.min(100, category.capacity), cls: 'blue', valueText: fmtScore(category.capacity, 1) })}
        ${meterBlock({ label: 'Condition', value: category.condition, cls: category.condition < 40 ? 'danger' : 'pos', valueText: fmtScore(category.condition, 1) })}
        ${meterBlock({ label: 'Reliability', value: category.reliability, cls: 'blue', valueText: fmtScore(category.reliability, 1) })}
      </div>
      <div class="ledger-list">
        ${ledgerRow('Trade capacity bonus', entryTradeBonus(category.tradeBonus))}
        ${ledgerRow('Linked outcome', esc(OUTCOME_LABELS[category.outcome] || category.outcome))}
        ${ledgerRow('Live outcome score', esc(Number.isFinite(outcomes[category.outcome]) ? fmtScore(outcomes[category.outcome], 1) : '—'))}
      </div>
    </article>`).join('');
  const projectTable = projects.length
    ? dataTable(
      ['Project', 'Scope', 'Location', 'Status', { label: 'Progress', right: true }, { label: 'Monthly', right: true }, { label: 'Capital', right: true }],
      projects.map((project) => `<tr>
        <td>${esc(project.name)}${project.needsRepair ? ` ${tag('Repair needed', 'danger')}` : ''}</td>
        <td>${esc(project.scope === 'international' ? 'International' : project.scope === 'repair' ? 'Emergency repair' : 'National')}</td>
        <td>${esc(project.location || '—')}</td>
        <td>${statusTag(project)}</td>
        <td class="right mono">${Math.round(project.status === 'operating' || project.status === 'completed' ? 100 : getProjectProgress(project))}%</td>
        <td class="right mono">${esc(fmtCompactUsd(project.status === 'operating' ? project.monthlyMaintenance : project.monthlyCost))}</td>
        <td class="right mono">${esc(fmtCompactUsd(project.totalCost))}</td>
      </tr>`)
    )
    : emptyBox('projects', `No ${sector.title.toLowerCase()} projects yet`, 'Commission a project from the Construction Projects tab to build capacity in this sector.');
  return `<div class="stack-md infra-root">
    <div class="grid-4">
      ${statTile({ label: 'Sector categories', value: String(entries.length), sub: sector.title, accent: 'gold' })}
      ${statTile({ label: 'Operating assets', value: String(operating.length), sub: `${active.length} in pipeline`, accent: 'pos' })}
      ${statTile({ label: 'Best category', value: [...entries].sort((a, b) => b.score - a.score)[0]?.short || '—', sub: `Score ${fmtScore([...entries].sort((a, b) => b.score - a.score)[0]?.score || 0, 1)}` })}
      ${statTile({ label: 'Linked outcomes', value: outcomeKeys.map((key) => OUTCOME_LABELS[key] || key).join(' · ') || '—', sub: outcomeKeys.map((key) => `${fmtScore(outcomes[key] || 0, 1)}`).join(' / ') || 'No outcome data', accent: 'blue' })}
    </div>
    ${sectorKey === 'transport' ? `<div class="infra-command-row">
      <button type="button" class="btn-secondary" data-action="show-map-overlay">${icon('map', 14)} View infrastructure overlay on map</button>
      <span class="project-card-meta">National trade infrastructure multiplier: ${esc(country.trade?.infrastructureMultiplier != null ? country.trade.infrastructureMultiplier.toFixed(2) + '×' : '—')}</span>
    </div>` : ''}
    <div class="infra-sector-grid">${cards}</div>
    ${sectionBlock(`${sector.title} projects`, projectTable, { iconName: 'projects', meta: `${projects.length} project${projects.length === 1 ? '' : 's'}` })}
    ${noteLine(sector.note)}
  </div>`;
}

function entryTradeBonus(value) {
  return `<span class="mono">${Number.isFinite(value) && value > 0 ? esc(`+${fmtScore(value, 1)}%`) : '—'}</span>`;
}

/* ------------------------------------------------------------------ */
/* Construction projects + builder                                     */
/* ------------------------------------------------------------------ */

function projectPreview(country, st) {
  const definition = getProjectDefinition(st.projectType);
  const method = getFinancingMethod(st.projectFinancing);
  const scale = Math.min(2, Math.max(0.5, Number(st.projectScale || 100) / 100));
  const gdp = country.economy?.gdp;
  const hasGdp = Number.isFinite(gdp) && gdp > 0;
  const totalCost = hasGdp ? gdp * definition.costShare * scale : null;
  const months = Math.max(4, Math.round(definition.months * (0.85 + 0.15 * scale)));
  const monthlyCost = totalCost != null ? totalCost / months : null;
  const monthlyMaintenance = totalCost != null ? totalCost * definition.maintenanceRate / 12 : null;
  const treasuryMonthly = totalCost != null ? (method.id === 'development-loan' ? totalCost * 0.045 / 12 : monthlyCost * method.nationalShare) : null;
  return { definition, method, scale, totalCost, months, monthlyCost, monthlyMaintenance, treasuryMonthly };
}

function builderSection(ctx, st) {
  const country = ctx.country;
  const regions = ensureState(ctx, st);
  const preview = projectPreview(country, st);
  const complete = baselineComplete(country);
  const definition = preview.definition;
  const region = regions.find((item) => item.id === st.projectRegion) || regions[0];
  const typeCards = optionCards(DEVELOPMENT_PROJECTS.map((item) => ({
    value: item.type,
    title: item.name,
    subtitle: `${item.months} mo · ${fmtPct(item.costShare * 100, 2)} GDP · +${item.effect} ${OUTCOME_LABELS[item.outcome] || item.outcome}`
  })), st.projectType, { action: 'select-project-type', param: 'type' });
  const regionGroup = segGroup(regions.map((item) => ({ value: item.id, label: item.name })), st.projectRegion, { action: 'select-project-region', param: 'region' });
  const financingCards = optionCards(FINANCING_METHODS.filter((method) => method.id !== 'emergency').map((method) => ({
    value: method.id,
    title: method.label,
    subtitle: method.description
  })), st.projectFinancing, { action: 'select-project-financing', param: 'financing' });
  const previewLedger = `<div class="ledger-list">
    ${ledgerRow('Project', esc(definition.name))}
    ${ledgerRow('Category', esc(categoryLabel(definition.category)))}
    ${ledgerRow('Location', esc(region?.name || '—'))}
    ${ledgerRow('Financing', esc(preview.method.label))}
    ${ledgerRow('Scale', esc(`${Math.round(preview.scale * 100)}%`))}
    ${ledgerRow('Total capital cost', `<span class="mono gold">${esc(fmtCompactUsd(preview.totalCost))}</span>`)}
    ${ledgerRow('Estimated duration', esc(`${preview.months} months`))}
    ${ledgerRow('Monthly construction draw', `<span class="mono">${esc(fmtCompactUsd(preview.monthlyCost))}/mo</span>`)}
    ${ledgerRow('National treasury share', `<span class="mono">${esc(fmtCompactUsd(preview.treasuryMonthly))}/mo</span>`)}
    ${ledgerRow('Maintenance once operating', `<span class="mono">${esc(fmtCompactUsd(preview.monthlyMaintenance))}/mo</span>`)}
    ${ledgerRow('Expected benefit', esc(`+${definition.effect * (0.65 + 0.35 * preview.scale)} ${OUTCOME_LABELS[definition.outcome] || definition.outcome} at full ramp`))}
  </div>`;
  return sectionBlock('Commission a new infrastructure project', `<div class="stack-md">
      ${complete ? '' : `<div class="feedback-bar is-err">This country needs a complete GDP and fiscal baseline before projects can be financed.</div>`}
      <div class="infra-builder-block">
        <span class="news-meta-label">1 · Project type</span>
        ${typeCards}
      </div>
      <div class="infra-builder-grid">
        <div class="infra-builder-block">
          <span class="news-meta-label">2 · Planning region</span>
          ${regionGroup}
          <p class="note-line">Expected benefits: ${esc(definition.expectedBenefits)} Infrastructure impact: ${esc(definition.infrastructureImpact)}</p>
        </div>
        <div class="infra-builder-block">
          <span class="news-meta-label">3 · Project scale</span>
          ${sliderControl({ name: 'project-scale', label: 'Scale of the project', min: 50, max: 200, step: 5, value: st.projectScale, suffix: '%', out: 'project-scale' })}
          <p class="note-line">Larger projects cost more and take slightly longer, but deliver proportionally greater capacity.</p>
        </div>
      </div>
      <div class="infra-builder-block">
        <span class="news-meta-label">4 · Financing method</span>
        ${financingCards}
      </div>
      <div class="infra-builder-preview">
        ${previewLedger}
        <div class="infra-builder-submit">
          <button type="button" class="btn-primary" data-action="start-project" ${complete ? '' : 'disabled'}>Commission project</button>
          <p class="note-line">Lifecycle: proposal → feasibility → government approval → budget allocation → construction → operation and maintenance. Costs are drawn monthly from the treasury while construction proceeds. Funding above the 11% monthly revenue ceiling is rejected.</p>
        </div>
      </div>
    </div>`, { iconName: 'plus', meta: `${DEVELOPMENT_PROJECTS.length} national project types` });
}

function projectCard(ctx, project) {
  const participants = getProjectParticipants(ctx.world, project);
  const progress = Math.round(getProjectProgress(project));
  const category = categoryLabel(projectCategoryId(project));
  const latest = [...(project.history || [])].reverse()[0];
  const financing = project.financing || {};
  const monthly = project.status === 'operating' ? project.monthlyMaintenance : project.monthlyCost;
  return `<article class="project-card infra-project-card ${project.needsRepair ? 'is-damaged' : ''}">
    <div class="project-card-head">
      <div class="project-card-icon">${icon(CATEGORY_ICONS[projectCategoryId(project)] || 'projects', 17)}</div>
      <div>
        <h4>${esc(project.name)}</h4>
        <div class="project-card-meta">${statusTag(project)} ${tag(category, 'blue')} ${tag(project.scope === 'international' ? 'International' : project.scope === 'repair' ? 'Emergency repair' : 'National', project.scope === 'repair' ? 'danger' : project.scope === 'international' ? 'gold' : '')}</div>
      </div>
    </div>
    ${meterBlock({ label: project.status === 'operating' || project.status === 'completed' ? 'Delivered' : 'Lifecycle progress', value: progress, cls: project.status === 'operating' ? 'pos' : project.scope === 'repair' ? 'danger' : 'gold', valueText: `${progress}%${ACTIVE_STATUSES.includes(project.status) ? ` · ${project.monthsRemaining} mo left` : ''}` })}
    <div class="ledger-list">
      ${ledgerRow('Location', esc(project.location || '—'))}
      ${ledgerRow('Financing', esc(financing.label || getFinancingMethod(financing.method).label))}
      ${ledgerRow('Capital cost', `<span class="mono">${esc(fmtCompactUsd(project.totalCost))}</span>`)}
      ${ledgerRow(project.status === 'operating' ? 'Maintenance' : 'Monthly draw', `<span class="mono">${esc(fmtCompactUsd(monthly))}/mo</span>`)}
      ${ledgerRow('Spent to date', `<span class="mono">${esc(fmtCompactUsd(project.spentToDate || 0))}</span>`)}
      ${project.status === 'operating' ? ledgerRow('Condition / reliability', `<span class="mono">${esc(fmtScore(project.condition ?? 100, 1))} / ${esc(fmtScore(project.reliability ?? 100, 1))}</span>`) : ''}
      ${project.status === 'operating' ? ledgerRow('Ramp to full benefit', `<span class="mono">${Math.round((project.rampApplied || 0) * 100)}%</span>`) : ''}
      ${project.status === 'operating' ? ledgerRow('Output benefit', `<span class="mono">${esc(`+${fmtScore(project.appliedEffect || 0, 2)} ${OUTCOME_LABELS[project.outcome] || project.outcome}`)}</span>`) : ''}
      ${project.damage > 0.5 ? ledgerRow('Damage', `<span class="mono neg">${esc(`${fmtScore(project.damage, 1)}%`)} · ${project.needsRepair ? 'repair required' : 'monitored'}</span>`) : ''}
      ${participants.length > 1 ? ledgerRow('Participants', `<span class="mono">${participants.map((p) => `${countryName(ctx, p.countryId)} ${Math.round(p.share * 100)}%`).join(' · ')}</span>`) : ''}
      ${ledgerRow('Started', esc(formatMonth(project.startedDate ? String(project.startedDate).slice(0, 7) : project.createdAtMonth)))}
      ${latest ? ledgerRow('Latest stage', esc(`${formatMonth(latest.month)} · ${latest.text}`)) : ''}
    </div>
    <p class="note-line">${esc(project.expectedBenefits || '')}</p>
  </article>`;
}

function projectsTab(ctx, st) {
  const country = ctx.country;
  const world = ctx.world;
  ensureState(ctx, st);
  const all = playerProjects(ctx).sort((a, b) => String(b.createdAtMonth || '').localeCompare(String(a.createdAtMonth || '')) || String(a.id).localeCompare(String(b.id)));
  const filter = st.projectFilter || 'all';
  const filters = [
    { id: 'all', label: `All · ${all.length}` },
    { id: 'active', label: `In progress · ${all.filter((project) => ACTIVE_STATUSES.includes(project.status)).length}` },
    { id: 'operating', label: `Operating · ${all.filter((project) => project.status === 'operating').length}` },
    { id: 'repair', label: `Repairs · ${all.filter((project) => project.scope === 'repair').length}` },
    { id: 'closed', label: `Closed · ${all.filter((project) => ['completed', 'cancelled'].includes(project.status) && project.scope !== 'repair').length}` }
  ];
  const filtered = all.filter((project) => {
    if (filter === 'active') return ACTIVE_STATUSES.includes(project.status);
    if (filter === 'operating') return project.status === 'operating';
    if (filter === 'repair') return project.scope === 'repair';
    if (filter === 'closed') return ['completed', 'cancelled'].includes(project.status) && project.scope !== 'repair';
    return true;
  });
  const statusCounts = {};
  for (const project of all) statusCounts[project.status] = (statusCounts[project.status] || 0) + 1;
  const totalMonthly = all.reduce((sum, project) => {
    const participants = getProjectParticipants(world, project);
    const share = participants.find((entry) => entry.countryId === String(country.id))?.share ?? 1;
    if (ACTIVE_STATUSES.includes(project.status)) return sum + (project.monthlyCost || 0) * share;
    if (project.status === 'operating') return sum + (project.monthlyMaintenance || 0) * share;
    return sum;
  }, 0);
  const tiles = [
    statTile({ label: 'Total projects', value: String(all.length), sub: `${all.filter((project) => ACTIVE_STATUSES.includes(project.status)).length} in progress`, accent: 'gold' }),
    statTile({ label: 'Operating', value: String(statusCounts.operating || 0), sub: `${statusCounts.completed || 0} completed · ${statusCounts.cancelled || 0} cancelled`, accent: 'pos' }),
    statTile({ label: 'Monthly obligations', value: `${fmtCompactUsd(totalMonthly)}/mo`, sub: 'Construction draws + maintenance', accent: 'blue' }),
    statTile({ label: 'Repairs required', value: String(all.filter((project) => project.scope === 'repair' || project.needsRepair).length), sub: 'Emergency repair activity', valueClass: all.some((project) => project.needsRepair) ? 'neg' : '' })
  ];
  const pipeline = filtered.length
    ? `<div class="project-grid">${filtered.map((project) => projectCard(ctx, project)).join('')}</div>`
    : emptyBox('projects', 'No projects match this filter', all.length ? 'Switch the lifecycle filter to see other projects.' : 'Commission a project above or launch a development program from the Regional Development tab.');
  return `<div class="stack-md infra-root">
    <div class="grid-4">${tiles.join('')}</div>
    ${builderSection(ctx, st)}
    <div class="news-toolbar">
      <div class="news-toolbar-row">
        ${segGroup(filters.map((item) => ({ value: item.id, label: item.label })), filter, { action: 'filter-projects', param: 'filter' })}
      </div>
    </div>
    ${sectionBlock('Construction pipeline', pipeline, { iconName: 'projects', meta: `${filtered.length} of ${all.length} project${all.length === 1 ? '' : 's'}` })}
    ${noteLine('Projects progress only with simulation time. Completed projects enter operation, maintain condition and build their economic benefit over a 12-month ramp.')}
  </div>`;
}

/* ------------------------------------------------------------------ */
/* International projects                                              */
/* ------------------------------------------------------------------ */

function internationalTab(ctx, st) {
  const country = ctx.country;
  const world = ctx.world;
  ensureState(ctx, st);
  const partners = internationalPartners(ctx);
  if (partners.length && !partners.some((entry) => String(entry.country.id) === String(st.intlPartner))) {
    st.intlPartner = String(partners[0].country.id);
  }
  const selectedPartner = partners.find((entry) => String(entry.country.id) === String(st.intlPartner)) || null;
  const intlDefinition = INTERNATIONAL_PROJECT_TYPES.find((item) => item.type === st.intlType) || INTERNATIONAL_PROJECT_TYPES[0];
  const scale = Math.min(2, Math.max(0.6, Number(st.intlScale || 100) / 100));
  const partnerCountry = selectedPartner?.country || null;
  const combinedGdp = [country, partnerCountry].filter(Boolean).reduce((sum, item) => sum + (Number.isFinite(item.economy?.gdp) ? item.economy.gdp : 0), 0);
  const totalCost = combinedGdp > 0 ? combinedGdp * intlDefinition.costShare * scale * 0.85 : null;
  const months = Math.round(intlDefinition.months * (0.9 + 0.1 * scale));
  const monthlyCost = totalCost != null ? totalCost / months : null;
  const leadShare = 0.55;
  const partnerShare = 0.45;
  const ownIntlProjects = playerProjects(ctx).filter((project) => project.scope === 'international');
  const otherProjects = (world.infrastructure?.projects || []).filter((project) => project.scope === 'international' && !ownIntlProjects.includes(project) && String(project.countryId) !== String(country.id));
  const partnerOptions = partners.map((entry) => `<option value="${esc(String(entry.country.id))}" ${String(entry.country.id) === String(st.intlPartner) ? 'selected' : ''}>${esc(entry.country.identity.name)} — relation ${Math.round(entry.relation)}${entry.sameRegion ? ' · same region' : ''}</option>`).join('');
  const typeCards = optionCards(INTERNATIONAL_PROJECT_TYPES.map((definition) => ({
    value: definition.type,
    title: definition.name,
    subtitle: `${definition.months} mo · ${fmtPct(definition.costShare * 100, 2)} combined GDP · ${definition.description}`
  })), st.intlType, { action: 'select-intl-type', param: 'type' });
  const proposal = partners.length
    ? `<div class="stack-md">
        <div class="infra-builder-grid">
          <div class="infra-builder-block">
            <span class="news-meta-label">1 · Partner government</span>
            <label class="news-select-label">Negotiating partner <select class="news-select" data-change="intl-partner">${partnerOptions}</select></label>
            <p class="note-line">A diplomatic infrastructure agreement is signed with each partner government. Relations must be at least 12 and no active sanctions or duplicate corridor may exist.</p>
          </div>
          <div class="infra-builder-block">
            <span class="news-meta-label">2 · Project scale</span>
            ${sliderControl({ name: 'intl-scale', label: 'Shared project scale', min: 60, max: 200, step: 10, value: st.intlScale, suffix: '%', out: 'intl-scale' })}
            <p class="note-line">Shared corridors take longer with more participating countries and require each partner's budget headroom.</p>
          </div>
        </div>
        <div class="infra-builder-block">
          <span class="news-meta-label">3 · Corridor type</span>
          ${typeCards}
        </div>
        <div class="infra-builder-preview">
          <div class="ledger-list">
            ${ledgerRow('Project', esc(intlDefinition.name))}
            ${ledgerRow('Participants', esc(`${country.identity.name} ↔ ${selectedPartner ? partnerCountry.identity.name : '—'}`))}
            ${ledgerRow('Total capital cost', `<span class="mono gold">${esc(fmtCompactUsd(totalCost))}</span>`)}
            ${ledgerRow('Estimated duration', esc(`${months} months`))}
            ${ledgerRow('Monthly contribution · lead', `<span class="mono">${esc(fmtCompactUsd(monthlyCost != null ? monthlyCost * leadShare : null))}/mo (${Math.round(leadShare * 100)}%)</span>`)}
            ${ledgerRow('Monthly contribution · partner', `<span class="mono">${esc(fmtCompactUsd(monthlyCost != null ? monthlyCost * partnerShare : null))}/mo (${Math.round(partnerShare * 100)}%)</span>`)}
            ${ledgerRow('Current relations', esc(selectedPartner ? `${fmtScore(selectedPartner.relation, 0)} / 100` : '—'))}
            ${ledgerRow('Agreement', esc('Diplomatic infrastructure agreement · status active'))}
            ${ledgerRow('Expected corridor benefit', esc(`+${intlDefinition.effect} shared ${OUTCOME_LABELS[categoryOutcome(intlDefinition.category)] || 'infrastructure'} · +${fmtPct((intlDefinition.tradeCapacity || 0) * 100, 1)} trade capacity at full ramp`))}
          </div>
          <div class="infra-builder-submit">
            <button type="button" class="btn-primary" data-action="propose-international" ${partners.length ? '' : 'disabled'}>Negotiate shared project</button>
            <p class="note-line">The project advances through the same lifecycle as national projects. Contributions are charged to each participating treasury monthly. If relations deteriorate during construction the project can be delayed and, after four months of tension, cancelled.</p>
          </div>
        </div>
      </div>`
    : emptyBox('handshake', 'No eligible international partner', 'Partners require diplomatic relations of at least 12, no active sanctions, and a complete fiscal baseline. Improve relations through Diplomacy to unlock shared infrastructure.');
  const cards = ownIntlProjects.map((project) => {
    const participants = getProjectParticipants(world, project);
    const progress = Math.round(getProjectProgress(project));
    const latest = [...(project.history || [])].reverse()[0];
    const agreement = world.diplomacy?.agreements?.find((item) => item.id === project.agreementId) || null;
    return `<article class="intl-project-card">
      <div class="infra-region-card-head">
        <div>
          <h4>${esc(project.name)}</h4>
          <div class="project-card-meta">${statusTag(project)} ${tag(categoryLabel(projectCategoryId(project)), 'blue')} ${agreement ? tag(`Agreement ${agreement.status}`, agreement.status === 'active' ? 'pos' : '') : ''}</div>
        </div>
        <span class="mono">${esc(fmtCompactUsd(project.totalCost))}</span>
      </div>
      ${meterBlock({ label: 'Corridor progress', value: progress, cls: project.status === 'operating' ? 'pos' : 'gold', valueText: `${progress}%${ACTIVE_STATUSES.includes(project.status) ? ` · ${project.monthsRemaining} mo left` : ''}` })}
      <div class="intl-participant-table">
        ${participants.map((participant) => `<div class="intl-participant-row">
          <span>${flagFor(ctx, participant.countryId)} ${esc(countryName(ctx, participant.countryId))}${String(participant.countryId) === String(country.id) ? ' <small>(lead)</small>' : ''}</span>
          <span class="mono">${Math.round(participant.share * 100)}%</span>
          <span class="mono">${esc(fmtCompactUsd(project.monthlyCost * participant.share))}/mo</span>
          <span class="mono">${esc(categoryLabel(projectCategoryId(project)))} · ${esc((() => { const regions = getCountryRegions(world, participant.countryId); return regions.find((region) => region.id === participant.regionId)?.name || participant.regionId; })())}</span>
        </div>`).join('')}
      </div>
      <div class="ledger-list">
        ${ledgerRow('Route', esc(project.location || '—'))}
        ${ledgerRow('Monthly shared cost', `<span class="mono">${esc(fmtCompactUsd(project.monthlyCost))}/mo</span>`)}
        ${ledgerRow('Maintenance', `<span class="mono">${esc(fmtCompactUsd(project.monthlyMaintenance))}/mo</span>`)}
        ${ledgerRow('Started', esc(formatMonth(String(project.startedDate || project.createdAtMonth || '').slice(0, 7))))}
        ${latest ? ledgerRow('Latest development', esc(`${formatMonth(latest.month)} · ${latest.text}`)) : ''}
      </div>
    </article>`;
  }).join('');
  const otherTable = otherProjects.length
    ? dataTable(
      ['International project', 'Countries', 'Status', { label: 'Progress', right: true }, { label: 'Capital', right: true }],
      otherProjects.map((project) => `<tr>
        <td>${esc(project.name)}</td>
        <td>${(project.countryIds || [project.countryId]).map((id) => `${flagFor(ctx, id)} ${esc(countryName(ctx, id))}`).join(' ↔ ')}</td>
        <td>${statusTag(project)}</td>
        <td class="right mono">${Math.round(getProjectProgress(project))}%</td>
        <td class="right mono">${esc(fmtCompactUsd(project.totalCost))}</td>
      </tr>`)
    )
    : '';
  return `<div class="stack-md infra-root">
    <div class="grid-4">
      ${statTile({ label: 'Shared projects', value: String(ownIntlProjects.length), sub: `${otherProjects.length} other international projects worldwide`, accent: 'gold' })}
      ${statTile({ label: 'Eligible partners', value: String(partners.length), sub: 'Relations ≥ 12 · no sanctions', accent: 'blue' })}
      ${statTile({ label: 'Cross-border assets operating', value: String(ownIntlProjects.filter((project) => project.status === 'operating').length), sub: 'Delivering shared benefits', accent: 'pos' })}
      ${statTile({ label: 'Shared capital committed', value: fmtCompactUsd(ownIntlProjects.reduce((sum, project) => sum + (project.totalCost || 0), 0)), sub: 'All corridors involving your nation' })}
    </div>
    ${sectionBlock('Negotiate an international infrastructure project', proposal, { iconName: 'handshake', meta: `${INTERNATIONAL_PROJECT_TYPES.length} corridor types` })}
    ${sectionBlock('Your international projects', cards ? `<div class="stack-md">${cards}</div>` : emptyBox('rail', 'No shared infrastructure projects yet', 'Negotiate an international corridor with a partner government above. Diplomatic agreements and contributions are tracked for every participant.'), { iconName: 'rail', meta: `${ownIntlProjects.length} project${ownIntlProjects.length === 1 ? '' : 's'}` })}
    ${otherTable ? sectionBlock('International projects elsewhere in the world', otherTable, { iconName: 'map', meta: 'AI governments negotiating shared corridors' }) : ''}
  </div>`;
}

function categoryOutcome(categoryId) {
  return getInfrastructureCategory(categoryId).outcome;
}

/* ------------------------------------------------------------------ */
/* Financing                                                           */
/* ------------------------------------------------------------------ */

function financeTab(ctx) {
  const country = ctx.country;
  const world = ctx.world;
  const summary = getFinancingSummary(world, country.id);
  const overview = getInfrastructureOverview(world, country);
  const fiscal = country.economy?.fiscal || {};
  const methodCounts = {};
  for (const project of summary.projects) {
    const method = project.financing?.method || 'national';
    if (!methodCounts[method]) methodCounts[method] = { count: 0, cost: 0 };
    methodCounts[method].count += 1;
    methodCounts[method].cost += project.totalCost || 0;
  }
  const mixTable = dataTable(
    ['Financing method', { label: 'Projects', right: true }, { label: 'Capital', right: true }, 'Obligations, ownership and consequences'],
    FINANCING_METHODS.filter((method) => method.id !== 'emergency' || methodCounts[method.id]).map((method) => {
      const stats = methodCounts[method.id] || { count: 0, cost: 0 };
      return `<tr>
        <td><strong>${esc(method.label)}</strong></td>
        <td class="right mono">${esc(String(stats.count))}</td>
        <td class="right mono">${esc(fmtCompactUsd(stats.cost))}</td>
        <td>${esc(method.description)}</td>
      </tr>`;
    })
  );
  const loansTable = summary.loans.length
    ? dataTable(
      ['Project', 'Lender', { label: 'Principal', right: true }, { label: 'Rate', right: true }, { label: 'Monthly payment', right: true }, { label: 'Balance', right: true }, 'Status'],
      summary.loans.map((loan) => `<tr>
        <td>${esc(loan.projectName)}</td>
        <td>${esc(loan.lender)}</td>
        <td class="right mono">${esc(fmtCompactUsd(loan.principal))}</td>
        <td class="right mono">${esc(fmtPct(loan.annualInterestRate, 1))}</td>
        <td class="right mono">${esc(fmtCompactUsd(loan.monthlyPayment))}</td>
        <td class="right mono">${esc(fmtCompactUsd(loan.balance))}</td>
        <td>${tag(loan.status === 'active' ? 'Active' : loan.status === 'repaid' ? 'Repaid' : String(loan.status), loan.status === 'active' ? 'gold' : 'pos')}</td>
      </tr>`)
    )
    : emptyBox('budget', 'No development loans', 'Development loans are created when a project with development-loan financing enters construction.');
  const foreignTable = summary.foreignInvestments.length
    ? dataTable(
      ['Project', { label: 'Ownership', right: true }, { label: 'Principal committed', right: true }, 'Method', 'Status'],
      summary.foreignInvestments.map((item) => `<tr>
        <td>${esc(item.projectName)}</td>
        <td class="right mono">${esc(fmtPct(item.ownershipPct, 0))}</td>
        <td class="right mono">${esc(fmtCompactUsd(item.principalCommitted))}</td>
        <td>${esc(getFinancingMethod(item.method).label)}</td>
        <td>${tag(String(item.status || 'active').toUpperCase(), item.status === 'active' ? 'gold' : 'pos')}</td>
      </tr>`)
    )
    : emptyBox('handshake', 'No foreign investment stakes', 'Foreign-investment and international-investment projects record external ownership here.');
  const programsTable = summary.programs.length
    ? dataTable(
      ['Development program', 'Launched', 'Regions', { label: 'Projects', right: true }, { label: 'Investment', right: true }, 'Status'],
      summary.programs.map((program) => `<tr>
        <td>${esc(program.name)}</td>
        <td>${esc(formatMonth(program.month))}</td>
        <td>${esc(program.regionIds.map((id) => { const regions = getCountryRegions(world, country.id); return regions.find((region) => region.id === id)?.name || id; }).join(', '))}</td>
        <td class="right mono">${esc(String(program.projectIds.length))}</td>
        <td class="right mono">${esc(fmtCompactUsd(program.investment))}</td>
        <td>${tag(String(program.status || 'active').toUpperCase(), 'gold')}</td>
      </tr>`)
    )
    : emptyBox('target', 'No development programs launched', 'Launch a national development program from the National Overview or Regional Development tab.');
  const tiles = [
    statTile({ label: 'External investment', value: fmtCompactUsd(summary.externalInvestment), sub: 'Non-government capital share', accent: 'gold' }),
    statTile({ label: 'Development loan balance', value: fmtCompactUsd(summary.loanBalance), sub: `${summary.activeLoans.length} active loan${summary.activeLoans.length === 1 ? '' : 's'}`, accent: 'blue' }),
    statTile({ label: 'Monthly debt service', value: `${fmtCompactUsd(summary.monthlyDebtService)}/mo`, sub: 'Amortised principal and interest' }),
    statTile({ label: 'Foreign ownership stakes', value: String(summary.foreignInvestments.length), sub: `${fmtCompactUsd(summary.foreignInvestments.reduce((sum, item) => sum + item.principalCommitted, 0))} committed` })
  ];
  const fiscalLedger = `<div class="ledger-list">
      ${ledgerRow('Treasury stock', `<span class="mono">${esc(fmtCompactUsd(fiscal.treasuryStock))}</span>`)}
      ${ledgerRow('Public debt stock', `<span class="mono">${esc(fmtCompactUsd(fiscal.debtStock))}</span>`)}
      ${ledgerRow('Debt share of GDP', `<span class="mono">${esc(fmtPct(fiscal.publicDebtSharePct, 1))}</span>`)}
      ${ledgerRow('Monthly fiscal balance', `<span class="mono ${Number.isFinite(fiscal.monthlyBalance) && fiscal.monthlyBalance < 0 ? 'neg' : 'pos'}">${esc(fmtCompactUsd(fiscal.monthlyBalance))}</span>`)}
      ${ledgerRow('Infrastructure maintenance', `<span class="mono">${esc(fmtCompactUsd(overview?.maintenanceMonthly))}/mo due</span>`)}
    </div>`;
  return `<div class="stack-md infra-root">
    <div class="grid-4">${tiles.join('')}</div>
    <div class="split-main-side">
      <div class="stack-md">
        ${sectionBlock('Financing mix and obligations', mixTable, { iconName: 'budget', meta: `${summary.projects.length} project${summary.projects.length === 1 ? '' : 's'} tracked` })}
        ${sectionBlock('Development loans', loansTable, { iconName: 'treasury', meta: `${summary.activeLoans.length} active · ${esc(fmtCompactUsd(summary.monthlyDebtService))}/mo` })}
      </div>
      <div class="stack-md">
        ${sectionBlock('National fiscal position', fiscalLedger, { iconName: 'economy', meta: 'Live simulation ledger' })}
        ${sectionBlock('External ownership', foreignTable, { iconName: 'handshake', meta: `${summary.foreignInvestments.length} stake${summary.foreignInvestments.length === 1 ? '' : 's'}` })}
      </div>
    </div>
    ${sectionBlock('Development programs', programsTable, { iconName: 'target', meta: `${summary.programs.length} program${summary.programs.length === 1 ? '' : 's'}` })}
    ${noteLine('Financing choices create real obligations: development loans add to debt stock and require monthly amortisation, regional financing adds regional borrowing, PPP and foreign investors hold ownership stakes, and development programs supply grants.')}
  </div>`;
}

/* ------------------------------------------------------------------ */
/* Maintenance                                                         */
/* ------------------------------------------------------------------ */

function maintenanceTab(ctx) {
  const country = ctx.country;
  const world = ctx.world;
  const summary = getMaintenanceSummary(world, country.id);
  if (!summary) return emptyBox('infrastructure', 'No maintenance data', 'This country has no infrastructure records.');
  const reqTable = summary.repairRequirements.length
    ? dataTable(
      ['Asset / region', 'Type', { label: 'Damage', right: true }, { label: 'Condition', right: true }, 'Repair project', 'Repair status', { label: 'Progress', right: true }, { label: 'Estimated cost', right: true }],
      summary.repairRequirements.map((item) => `<tr>
        <td>${esc(item.name)}</td>
        <td>${tag(item.kind === 'project' ? 'Infrastructure asset' : 'Regional network', item.kind === 'project' ? 'gold' : 'blue')}</td>
        <td class="right mono neg">${esc(fmtPct(item.damagePct, 1))}</td>
        <td class="right mono">${esc(fmtScore(item.condition, 1))}</td>
        <td>${item.repairProjectId ? `<span class="mono">${esc(item.repairProjectId)}</span>` : '<span class="muted">Not yet commissioned</span>'}</td>
        <td>${item.repairStatus ? tag(projectStatusLabel({ status: item.repairStatus }), 'gold') : tag('Awaiting repair', 'danger')}</td>
        <td class="right mono">${item.repairProjectId ? esc(`${Math.round(item.repairProgress)}%`) : '—'}</td>
        <td class="right mono">${item.estimatedCost ? esc(fmtCompactUsd(item.estimatedCost)) : '—'}</td>
      </tr>`)
    )
    : emptyBox('shield', 'No outstanding repair requirements', 'Infrastructure condition is above the repair threshold. Damage from disasters or prolonged neglect will appear here with its repair project and cost.');
  const assetTable = summary.operatingProjects.length
    ? dataTable(
      ['Operating asset', 'Location', { label: 'Condition', right: true }, { label: 'Reliability', right: true }, { label: 'Ramp', right: true }, { label: 'Maintenance', right: true }, { label: 'Spent on upkeep', right: true }, 'Status'],
      summary.operatingProjects.map((project) => `<tr>
        <td>${esc(project.name)}</td>
        <td>${esc(project.location || '—')}</td>
        <td class="right mono">${esc(fmtScore(project.condition ?? 100, 1))}</td>
        <td class="right mono">${esc(fmtScore(project.reliability ?? 100, 1))}</td>
        <td class="right mono">${esc(`${Math.round((project.rampApplied || 0) * 100)}%`)}</td>
        <td class="right mono">${esc(fmtCompactUsd(project.monthlyMaintenance))}/mo</td>
        <td class="right mono">${esc(fmtCompactUsd(project.maintenancePaidTotal || 0))}</td>
        <td>${project.needsRepair ? tag('Repair needed', 'danger') : tag('Serviceable', 'pos')}</td>
      </tr>`)
    )
    : emptyBox('projects', 'No operating assets to maintain', 'Maintenance obligations begin once projects are commissioned and enter operation.');
  const regionTable = dataTable(
    ['Planning zone', { label: 'Condition', right: true }, { label: 'Maintenance need', right: true }, { label: 'Monthly requirement', right: true }, { label: 'Damage', right: true }, 'Repair'],
    summary.regions.map((region) => `<tr>
      <td>${esc(region.name)}</td>
      <td class="right mono">${esc(fmtScore(region.condition, 1))}</td>
      <td class="right mono">${esc(fmtScore(region.maintenanceRequirement, 1))}</td>
      <td class="right mono">${esc(fmtCompactUsd(region.maintenanceRequiredMonthly))}</td>
      <td class="right mono">${region.damage > 0.5 ? esc(fmtPct(region.damage, 1)) : '—'}</td>
      <td>${region.repairNeeded ? tag('Repair required', 'danger') : tag('No action', 'pos')}</td>
    </tr>`)
  );
  const repairProjects = summary.repairProjects;
  const tiles = [
    statTile({ label: 'Maintenance allocation', value: `${Math.round(summary.budgetPct)}%`, sub: `${summary.shortfallMonths} month${summary.shortfallMonths === 1 ? '' : 's'} with shortfall`, accent: 'gold', valueClass: summary.budgetPct < 60 ? 'neg' : '' }),
    statTile({ label: 'Monthly maintenance due', value: `${fmtCompactUsd(summary.monthlyDue)}/mo`, sub: `${summary.operatingProjects.length} operating asset${summary.operatingProjects.length === 1 ? '' : 's'}`, accent: 'blue' }),
    statTile({ label: 'Paid this month', value: `${fmtCompactUsd(summary.monthlyPaid)}/mo`, sub: summary.backlog > 0 ? `Backlog ${fmtCompactUsd(summary.backlog)}/mo` : 'No backlog', valueClass: summary.backlog > 0 ? 'neg' : 'pos' }),
    statTile({ label: 'Average condition', value: fmtScore(summary.avgCondition, 1), sub: `Reliability ${fmtScore(summary.avgReliability, 1)} · spent total ${fmtCompactUsd(summary.totalSpent)}` })
  ];
  const controls = `<div class="infra-maintenance-control">
    ${sliderControl({ name: 'maintenance-budget', label: 'Maintenance budget allocation', min: 25, max: 100, step: 5, value: Math.round(summary.budgetPct), suffix: '%', out: 'maintenance-budget' })}
    <p class="note-line">At 100% the full upkeep requirement is paid from the treasury. Lower allocations reduce spending but create a backlog, accelerate wear, lower condition and reliability, and reduce project capacity. Neglected assets need repairs sooner and are more vulnerable when disasters strike.</p>
  </div>`;
  const repairList = repairProjects.length
    ? `<div class="stack-sm">${repairProjects.map((project) => {
      const progress = Math.round(getProjectProgress(project));
      return `<div class="news-related-row">
        <span><strong>${esc(project.name)}</strong><span class="news-alert-sub">${esc(formatMonth(project.createdAtMonth))} · ${esc(project.cause || 'emergency repair')} · ${esc(fmtCompactUsd(project.totalCost))}</span></span>
        ${statusTag(project)}
        <span class="mono">${progress}%</span>
      </div>`;
    }).join('')}</div>`
    : '';
  return `<div class="stack-md infra-root">
    <div class="grid-4">${tiles.join('')}</div>
    ${sectionBlock('Maintenance funding policy', controls, { iconName: 'settings', meta: `Budget ${Math.round(summary.budgetPct)}% · backlog ${fmtCompactUsd(summary.backlog)}/mo` })}
    ${sectionBlock('Repair requirements', reqTable, { iconName: 'warning', meta: `${summary.repairRequirements.length} outstanding` })}
    ${repairList ? sectionBlock('Emergency repair projects', repairList, { iconName: 'emergency', meta: `${repairProjects.length} active repair${repairProjects.length === 1 ? '' : 's'}` }) : ''}
    ${sectionBlock('Operating asset condition', assetTable, { iconName: 'layers', meta: `${summary.operatingProjects.length} asset${summary.operatingProjects.length === 1 ? '' : 's'}` })}
    ${sectionBlock('Regional condition and maintenance requirement', regionTable, { iconName: 'map', meta: 'Planning zones' })}
    ${noteLine('Degradation and repairs are deterministic functions of maintenance funding, time and recorded damage. Disasters create damage records and emergency repair projects that take time and treasury funding to finish.')}
  </div>`;
}

/* ------------------------------------------------------------------ */
/* Window definition                                                   */
/* ------------------------------------------------------------------ */

function renderTab(ctx, st, tab) {
  const world = ctx.world;
  if (!world?.mission) return emptyBox('infrastructure', 'No active campaign', 'Start a campaign to manage national infrastructure and development.');
  const country = ctx.country;
  if (!country) return emptyBox('infrastructure', 'No active nation', 'Select a campaign country to view its infrastructure.');
  if (!ctx.models?.has(String(country.id))) return emptyBox('infrastructure', 'Country data unavailable', 'The active country model could not be loaded.');
  ensureState(ctx, st);
  if (tab === 'regions') return regionsTab(ctx);
  if (SECTOR_TABS[tab]) return sectorTab(ctx, st, tab);
  if (tab === 'projects') return projectsTab(ctx, st);
  if (tab === 'international') return internationalTab(ctx, st);
  if (tab === 'finance') return financeTab(ctx);
  if (tab === 'maintenance') return maintenanceTab(ctx);
  return overviewTab(ctx, st);
}

export const infrastructureWindow = {
  id: 'infrastructure',
  title: 'Infrastructure & Development',
  subtitle: 'National infrastructure, regional development, projects, financing and maintenance',
  icon: 'infrastructure',
  size: 'wide',
  tabs: [
    { id: 'overview', label: 'National Overview', icon: 'infrastructure' },
    { id: 'regions', label: 'Regional Development', icon: 'map' },
    { id: 'transport', label: 'Transportation', icon: 'road' },
    { id: 'energy', label: 'Energy', icon: 'power' },
    { id: 'telecom', label: 'Telecommunications', icon: 'technology' },
    { id: 'water', label: 'Water Infrastructure', icon: 'layers' },
    { id: 'projects', label: 'Construction Projects', icon: 'projects' },
    { id: 'international', label: 'International Projects', icon: 'handshake' },
    { id: 'finance', label: 'Investment & Financing', icon: 'budget' },
    { id: 'maintenance', label: 'Maintenance', icon: 'settings' }
  ],
  defaultTab: 'overview',
  defaultState: () => ({
    projectType: 'roads',
    projectRegion: null,
    projectFinancing: 'national',
    projectScale: 100,
    projectFilter: 'all',
    intlType: 'rail',
    intlPartner: null,
    intlScale: 100
  }),
  headerTags(ctx) {
    const country = ctx.country;
    if (!ctx.world?.mission || !country) return '';
    const overview = getInfrastructureOverview(ctx.world, country);
    if (!overview) return '';
    return `${tag(`INFRA ${fmtScore(overview.compositeScore, 0)}`, 'gold')}${overview.activeProjects.length ? tag(`${overview.activeProjects.length} ACTIVE`, 'blue') : ''}${overview.operatingProjects.length ? tag(`${overview.operatingProjects.length} OPERATING`, 'pos') : ''}`;
  },
  render(ctx, st, params, tab) {
    return renderTab(ctx, st, tab);
  },
  actions: {
    'select-project-type'(ctx, st, dataset) {
      if (getProjectDefinition(dataset.type)) st.projectType = dataset.type;
      return {};
    },
    'select-project-region'(ctx, st, dataset) {
      const regions = getCountryRegions(ctx.world, ctx.activeId);
      if (regions.some((region) => region.id === dataset.region)) st.projectRegion = dataset.region;
      return {};
    },
    'select-project-financing'(ctx, st, dataset) {
      if (FINANCING_METHODS.some((method) => method.id === dataset.financing) && dataset.financing !== 'emergency') st.projectFinancing = dataset.financing;
      return {};
    },
    'select-intl-type'(ctx, st, dataset) {
      if (INTERNATIONAL_PROJECT_TYPES.some((definition) => definition.type === dataset.type)) st.intlType = dataset.type;
      return {};
    },
    'filter-projects'(ctx, st, dataset) {
      st.projectFilter = dataset.filter || 'all';
      return {};
    },
    'goto-projects-tab'(ctx, st) {
      st.tab = 'projects';
      return {};
    },
    'start-project'(ctx, st) {
      ensureState(ctx, st);
      const result = startDevelopmentProject(ctx.world, ctx.activeId, st.projectType, {
        regionId: st.projectRegion,
        financingMethod: st.projectFinancing,
        scale: Number(st.projectScale || 100) / 100,
        month: ctx.month
      });
      if (!result.ok) return { kind: 'err', message: result.reason || 'Unable to commission project.' };
      ctx.refreshChrome?.();
      const project = result.project;
      return {
        kind: 'ok',
        message: `${project.name} proposed for ${project.location}. Capital cost ${fmtCompactUsd(project.totalCost)} over ${project.totalMonths} months; estimated monthly construction draw ${fmtCompactUsd(project.monthlyCost)}.`,
        toast: `Project proposed: ${project.name}`
      };
    },
    'propose-international'(ctx, st) {
      ensureState(ctx, st);
      if (!st.intlPartner) return { kind: 'err', message: 'Choose a partner country first.' };
      const result = proposeInternationalProject(ctx.world, ctx.activeId, [String(st.intlPartner)], st.intlType, {
        scale: Number(st.intlScale || 100) / 100
      }, ctx.month);
      if (!result.ok) return { kind: 'err', message: result.reason || 'Unable to negotiate the international project.' };
      ctx.refreshChrome?.();
      const project = result.project;
      return {
        kind: 'ok',
        message: `Infrastructure agreement ${result.agreementId} signed with ${countryName(ctx, st.intlPartner)} for ${project.name}. Total cost ${fmtCompactUsd(project.totalCost)} over ${project.totalMonths} months; participating governments fund monthly contributions.`,
        toast: `Agreement signed: ${project.name}`
      };
    },
    'launch-program'(ctx) {
      const result = launchDevelopmentProgram(ctx.world, ctx.activeId, {
        month: ctx.month,
        financingMethod: 'development-program',
        scale: 0.7
      });
      if (!result.ok) return { kind: 'err', message: result.reason || 'Unable to launch the development program.' };
      ctx.refreshChrome?.();
      const names = result.projects.map((project) => project.name).join('; ');
      return {
        kind: 'ok',
        message: `${result.program.name} launched with ${result.projects.length} project${result.projects.length === 1 ? '' : 's'} (${names}). Total investment ${fmtCompactUsd(result.program.investment)} across ${result.program.regionIds.length} region${result.program.regionIds.length === 1 ? '' : 's'}.`,
        toast: `Development program launched · ${result.projects.length} project${result.projects.length === 1 ? '' : 's'}`
      };
    },
    'show-map-overlay'(ctx) {
      ctx.setMapMode?.('infrastructure');
      return { close: true, toast: 'Infrastructure overlay shown on the world map' };
    }
  },
  inputs: {
    'project-scale'(ctx, st, value) {
      const numeric = Number(value);
      if (Number.isFinite(numeric)) st.projectScale = Math.min(200, Math.max(50, numeric));
      return null;
    },
    'intl-scale'(ctx, st, value) {
      const numeric = Number(value);
      if (Number.isFinite(numeric)) st.intlScale = Math.min(200, Math.max(60, numeric));
      return null;
    },
    'maintenance-budget'(ctx, st, value) {
      const country = ctx.country;
      if (!country) return null;
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) return null;
      const result = setMaintenanceBudget(ctx.world, country.id, numeric);
      if (result.ok) ctx.refreshChrome?.();
      return null;
    }
  },
  changes: {
    'intl-partner'(ctx, st, value) {
      if (ctx.world?.countries?.[value]) st.intlPartner = String(value);
      return null;
    }
  }
};
