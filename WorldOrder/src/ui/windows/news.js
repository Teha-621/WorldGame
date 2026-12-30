/**
 * Living World & News window — a dedicated newsroom over the persisted
 * world.news archive. Every article, timeline entry and consequence is
 * derived from recorded simulation state; no story is fabricated here.
 */

import {
  esc, countryFlag, fmtCompactUsd, fmtPct, fmtScore
} from '../format.js?v=35';
import { renderLineChartSvg } from '../charts.js?v=35';
import {
  dataTable, emptyBox, ledgerRow, noteLine, sectionBlock, segGroup, statTile, tag
} from '../components.js?v=35';
import {
  advanceWorldNewsMonth,
  getBreakingNews, getCountryNews, getEconomicNews, getGlobalNews,
  getHistoricalTimeline, getInfrastructureNews, getNewsArchive, getNewsArticle,
  getNewsCategoryLabel, getNewsCountries, getNewsRegions, getRegionalNews
} from '../../world-news.js?v=4';
import { getPlayerCrises } from '../../world-events.js?v=16';
import { getInfrastructureOverview, getProjectProgress, projectStatusLabel } from '../../development.js?v=3';
import { formatMonth, pointsFor, fmtSignedPct } from './helpers.js?v=38';

const CATEGORY_CLASS = {
  politics: 'politics',
  economy: 'economy',
  diplomacy: 'diplomacy',
  infrastructure: 'infrastructure',
  conflict: 'danger',
  security: 'security',
  natural: 'natural',
  social: 'social',
  science: 'science',
  world: 'world'
};

const FILTER_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'politics', label: 'Politics' },
  { id: 'economy', label: 'Economy' },
  { id: 'diplomacy', label: 'Diplomacy' },
  { id: 'infrastructure', label: 'Infrastructure' },
  { id: 'conflict', label: 'Conflict' },
  { id: 'security', label: 'Security' },
  { id: 'natural', label: 'Natural events' },
  { id: 'social', label: 'Society' },
  { id: 'science', label: 'Science' },
  { id: 'world', label: 'World' }
];

const TIMELINE_CATEGORIES = ['all', 'politics', 'economy', 'diplomacy', 'infrastructure', 'conflict', 'security', 'natural', 'social', 'science', 'world'];

function flagFor(ctx, id) {
  const model = ctx.models?.get(String(id));
  return `<span class="news-flag" title="${esc(model?.identity?.name || String(id))}">${countryFlag(model)}</span>`;
}

function countryLine(ctx, ids, limit = 4) {
  const list = [...new Set((ids || []).map(String))].filter((id) => ctx.models?.has(id));
  if (!list.length) return '';
  const shown = list.slice(0, limit);
  const extra = list.length - shown.length;
  return `<span class="news-country-line">${shown.map((id) => `${flagFor(ctx, id)}<span class="news-country-name">${esc(ctx.models.get(id)?.identity?.name || id)}</span>`).join('')}${extra > 0 ? `<span class="news-country-more">+${extra}</span>` : ''}</span>`;
}

function categoryTag(article) {
  return tag(article.categoryLabel || getNewsCategoryLabel(article.category), CATEGORY_CLASS[article.category] || '');
}

function importanceTag(article) {
  if (article.importance >= 4) return tag(`${article.importanceLabel} · ${article.importance}/5`, 'danger');
  return tag(`${article.importanceLabel} · ${article.importance}/5`);
}

function articleCard(ctx, article, { featured = false } = {}) {
  return `<article class="news-card cat-${esc(article.category || 'world')} ${article.breaking ? 'is-breaking' : ''} ${featured ? 'is-featured' : ''}" role="button" tabindex="0" data-action="open-article" data-article-id="${esc(article.id)}">
    <div class="news-card-top">
      <span class="news-card-date">${esc(formatMonth(article.month))}</span>
      ${categoryTag(article)}
      ${importanceTag(article)}
      ${article.breaking ? '<span class="news-breaking-pill">BREAKING</span>' : ''}
    </div>
    <h4 class="news-card-headline">${esc(article.headline)}</h4>
    <p class="news-card-summary">${esc(article.summary)}</p>
    <div class="news-card-foot">
      ${countryLine(ctx, article.countryIds?.length ? article.countryIds : article.relatedCountryIds)}
      <span class="news-card-source" title="Simulation record referenced by this article">${esc(article.eventRef?.type || article.sourceType || 'simulation')} · ${esc(article.eventRef?.id || '—')}</span>
    </div>
  </article>`;
}

function articleList(ctx, articles, emptyTitle, emptyText, options = {}) {
  if (!articles.length) return emptyBox('news', emptyTitle, emptyText);
  return `<div class="news-feed">${articles.map((article) => articleCard(ctx, article, options)).join('')}</div>`;
}

function liveAlerts(ctx) {
  const world = ctx.world;
  const playerId = ctx.activeId;
  if (!world || !playerId) return '';
  const crises = getPlayerCrises(world, false);
  const incidents = (world.internalSecurity?.incidents || []).filter((incident) => String(incident.countryId) === String(playerId) && incident.status === 'pending');
  if (!crises.length && !incidents.length) return '';
  const rows = [];
  for (const crisis of crises) {
    rows.push(`<div class="news-alert-row">
      <div><strong>${esc(crisis.title)}</strong><span class="news-alert-sub">Crisis response due ${esc(formatMonth(crisis.deadlineMonth))} · severity ${esc(String(crisis.severity || 1))}/5</span></div>
      <button type="button" class="btn-primary btn-sm" data-action="open-crisis" data-crisis="${esc(crisis.id)}">Open dossier</button>
    </div>`);
  }
  for (const incident of incidents) {
    rows.push(`<div class="news-alert-row">
      <div><strong>${esc(incident.title || incident.label || 'Internal security incident')}</strong><span class="news-alert-sub">Response required by ${esc(formatMonth(incident.deadlineMonth))} · severity ${esc(String(incident.severity || 1))}/5</span></div>
      <button type="button" class="btn-primary btn-sm" data-action="open-security" data-incident="${esc(incident.id)}" data-tab="incidents">Open incident desk</button>
    </div>`);
  }
  return sectionBlock('Live alerts awaiting your government', `<div class="news-alert-list">${rows.join('')}</div>`, { iconName: 'warning', meta: `${rows.length} open` });
}

/* ------------------------------------------------------------------ */
/* Tabs                                                                */
/* ------------------------------------------------------------------ */

function globalTab(ctx, st) {
  const world = ctx.world;
  const archive = getNewsArchive(world);
  const breaking = getBreakingNews(world, 3);
  const selected = st.category || 'all';
  const counts = {};
  for (const item of FILTER_CATEGORIES) {
    counts[item.id] = item.id === 'all'
      ? archive.length
      : archive.filter((article) => article.category === item.id || article.tags?.includes(item.id)).length;
  }
  const query = String(st.search || '').trim().toLowerCase();
  let articles = getGlobalNews(world, { limit: 80, category: selected === 'all' ? undefined : selected });
  if (query) {
    articles = articles.filter((article) => [article.headline, article.summary, article.fullArticle, ...(article.countries || []), ...(article.tags || [])].join(' ').toLowerCase().includes(query));
  }
  const tiles = [
    statTile({ label: 'Archived reports', value: String(archive.length), sub: 'Stored in the world save', accent: 'gold' }),
    statTile({ label: 'Breaking coverage', value: String(archive.filter((article) => article.breaking || article.importance >= 4).length), sub: 'Importance 4–5 stories', valueClass: breaking.length ? 'neg' : '' }),
    statTile({ label: 'Countries covered', value: String(new Set(archive.flatMap((article) => article.countryIds || [])).size), sub: 'Distinct primary countries', accent: 'blue' }),
    statTile({ label: 'Latest edition', value: archive[0] ? formatMonth(archive[0].month) : '—', sub: archive[0]?.headline || 'No reports generated yet' })
  ];
  const featured = selected === 'all' && !query && breaking.length
    ? sectionBlock('Breaking now', `<div class="news-featured-grid">${breaking.map((article) => articleCard(ctx, article, { featured: true })).join('')}</div>`, { iconName: 'bell', meta: 'Highest-importance recent events' })
    : '';
  const controls = `<div class="news-toolbar">
    <div class="news-toolbar-row">
      <input class="news-search-input" type="search" data-change="search" value="${esc(st.search || '')}" placeholder="Search headlines, countries and article text…" aria-label="Search news">
      <button type="button" class="btn-secondary btn-sm" data-action="refresh-news">Refresh newsroom</button>
    </div>
    ${segGroup(FILTER_CATEGORIES.map((item) => ({ value: item.id, label: `${item.label}${counts[item.id] ? ` · ${counts[item.id]}` : ''}` })), selected, { action: 'filter-category', param: 'category' })}
  </div>`;
  return `<div class="stack-md">
    <div class="grid-4">${tiles.join('')}</div>
    ${liveAlerts(ctx)}
    ${featured}
    ${controls}
    ${articleList(
      ctx,
      articles,
      query ? 'No stories match this search' : 'No reports in this category yet',
      query ? 'Try a broader term or clear the search field.' : 'The newsroom publishes reports as the simulation records events, budgets, diplomacy, projects and economic developments.',
      {}
    )}
    ${noteLine('Every article cites a recorded simulation event reference. Country feeds and the timeline are built from the same archive, which persists inside campaign saves.')}
  </div>`;
}

function breakingTab(ctx) {
  const world = ctx.world;
  const archive = getNewsArchive(world);
  const breaking = getBreakingNews(world, 30);
  const urgent = breaking.filter((article) => article.breaking);
  const elevated = breaking.filter((article) => !article.breaking);
  const tiles = [
    statTile({ label: 'Breaking bulletins', value: String(urgent.length), sub: 'Flagged breaking by the newsroom', accent: 'gold', valueClass: urgent.length ? 'neg' : '' }),
    statTile({ label: 'Major coverage', value: String(archive.filter((article) => article.importance >= 4).length), sub: 'Importance 4–5' }),
    statTile({ label: 'Historic stories', value: String(archive.filter((article) => article.importance >= 5).length), sub: 'Importance 5/5', accent: 'blue' }),
    statTile({ label: 'Newest bulletin', value: breaking[0] ? formatMonth(breaking[0].month) : '—', sub: breaking[0]?.headline || 'No breaking news yet' })
  ];
  return `<div class="stack-md">
    <div class="grid-4">${tiles.join('')}</div>
    ${liveAlerts(ctx)}
    ${urgent.length
      ? sectionBlock('Breaking bulletins', `<div class="news-feed">${urgent.map((article) => articleCard(ctx, article, { featured: true })).join('')}</div>`, { iconName: 'bell', meta: `${urgent.length} bulletin${urgent.length === 1 ? '' : 's'}` })
      : emptyBox('bell', 'No breaking bulletins', 'Breaking coverage is raised when the simulation records high-importance developments such as disasters, conflicts, crises or major government decisions.')}
    ${elevated.length ? sectionBlock('Major developments', `<div class="news-feed">${elevated.map((article) => articleCard(ctx, article)).join('')}</div>`, { iconName: 'news', meta: `${elevated.length} stor${elevated.length === 1 ? 'y' : 'ies'}` }) : ''}
  </div>`;
}

function countryTab(ctx, st) {
  const world = ctx.world;
  const countries = getNewsCountries(world);
  if (!countries.length) return emptyBox('flag', 'No countries available', 'Load the world atlas to browse national news feeds.');
  const currentId = st.newsCountry && world.countries?.[st.newsCountry] ? String(st.newsCountry) : (ctx.activeId || countries[0].id);
  const model = ctx.models?.get(currentId) || world.countries?.[currentId];
  const country = world.countries?.[currentId];
  const items = getCountryNews(world, currentId, 60);
  const archiveCount = getNewsArchive(world).filter((article) => article.countryIds?.includes(currentId) || article.relatedCountryIds?.includes(currentId)).length;
  const infrastructure = country ? getInfrastructureOverview(world, country) : null;
  const breakingCount = items.filter((article) => article.breaking).length;
  const options = countries.map((item) => `<option value="${esc(item.id)}" ${item.id === currentId ? 'selected' : ''}>${esc(item.name)} — ${esc(item.region)}</option>`).join('');
  const tiles = [
    statTile({ label: 'National reports', value: String(archiveCount), sub: `${items.length} in the current feed`, accent: 'gold' }),
    statTile({ label: 'Breaking', value: String(breakingCount), sub: 'High-importance national stories', valueClass: breakingCount ? 'neg' : '' }),
    statTile({ label: 'Region', value: ctx.models?.get(currentId)?.identity?.region || country?.identity?.region || '—', sub: ctx.models?.get(currentId)?.identity?.incomeLevel || country?.identity?.incomeLevel || 'Income group not observed', accent: 'blue' }),
    statTile({ label: 'Infrastructure score', value: infrastructure ? fmtScore(infrastructure.compositeScore, 1) : '—', sub: infrastructure ? `${infrastructure.operatingProjects.length} operating · ${infrastructure.activeProjects.length} in pipeline` : 'No planning data' })
  ];
  return `<div class="stack-md">
    <div class="news-toolbar">
      <div class="news-toolbar-row">
        <label class="news-select-label" for="news-country-select">Country feed</label>
        <select id="news-country-select" class="news-select" data-change="news-country">${options}</select>
        ${ctx.activeId && currentId !== ctx.activeId ? `<button type="button" class="btn-secondary btn-sm" data-action="pick-news-country" data-country="${esc(ctx.activeId)}">Return to ${esc(ctx.models?.get(ctx.activeId)?.identity?.name || 'my nation')}</button>` : ''}
      </div>
    </div>
    <div class="grid-4">${tiles.join('')}</div>
    <div class="news-country-banner">
      <span class="news-country-flag">${countryFlag(model)}</span>
      <div>
        <strong>${esc(model?.identity?.name || country?.identity?.name || currentId)}</strong>
        <span class="news-card-source">${esc(model?.identity?.capital || country?.identity?.capital || '')}${model?.identity?.region ? ` · ${esc(model.identity.region)}` : ''}</span>
      </div>
    </div>
    ${articleList(ctx, items, 'No national reports yet', 'As this country builds projects, trades, negotiates agreements or responds to events, its national feed will populate here.')}
  </div>`;
}

function regionalTab(ctx, st) {
  const world = ctx.world;
  const archive = getNewsArchive(world);
  const regions = getNewsRegions(world);
  const active = st.newsRegion || 'all';
  const countries = getNewsCountries(world);
  const chips = [`<button type="button" class="region-chip ${active === 'all' ? 'active' : ''}" data-action="pick-region" data-region="all"><strong>All regions</strong><span>${archive.length} reports</span></button>`]
    .concat(regions.map((region) => {
      const count = archive.filter((article) => article.region === region || article.countryIds?.some((id) => world.countries?.[id]?.identity?.region === region)).length;
      const nationCount = countries.filter((item) => item.region === region).length;
      return `<button type="button" class="region-chip ${active === region ? 'active' : ''}" data-action="pick-region" data-region="${esc(region)}"><strong>${esc(region)}</strong><span>${count} reports · ${nationCount} nations</span></button>`;
    })).join('');
  const items = getRegionalNews(world, active, 60);
  const label = active === 'all' ? 'All regions' : active;
  const tiles = [
    statTile({ label: 'Selected region', value: label, sub: active === 'all' ? `${regions.length} world regions` : `${countries.filter((item) => item.region === active).length} countries`, accent: 'gold' }),
    statTile({ label: 'Regional reports', value: String(active === 'all' ? archive.length : items.length), sub: 'Matched to the regional feed' }),
    statTile({ label: 'Breaking', value: String(items.filter((article) => article.breaking).length), sub: 'Current regional feed', valueClass: items.some((article) => article.breaking) ? 'neg' : '' }),
    statTile({ label: 'Latest edition', value: items[0] ? formatMonth(items[0].month) : '—', sub: items[0]?.headline || 'No regional reports yet' })
  ];
  return `<div class="stack-md">
    <div class="grid-4">${tiles.join('')}</div>
    <div class="region-chip-grid">${chips}</div>
    ${articleList(ctx, items, 'No reports in this region yet', 'Regional coverage is assembled from the national feeds of every country in the selected region.')}
  </div>`;
}

function economicTab(ctx, st) {
  const world = ctx.world;
  const country = ctx.country;
  const articles = getEconomicNews(world, 45);
  const economy = country?.economy;
  const fiscal = economy?.fiscal || {};
  const tiles = [
    statTile({ label: 'GDP', value: fmtCompactUsd(economy?.gdp), sub: 'Observed / simulated output', accent: 'gold' }),
    statTile({ label: 'Real GDP growth', value: fmtSignedPct(economy?.growth), sub: 'Annual rate', valueClass: Number.isFinite(economy?.growth) ? (economy.growth < 0 ? 'neg' : 'pos') : '' }),
    statTile({ label: 'Inflation', value: fmtPct(economy?.inflation), sub: 'Consumer prices', accent: 'blue' }),
    statTile({ label: 'Unemployment', value: fmtPct(economy?.unemployment), sub: 'Labour force', valueClass: Number.isFinite(economy?.unemployment) && economy.unemployment > 10 ? 'neg' : '' }),
    statTile({ label: 'Public debt', value: fmtPct(fiscal.publicDebtSharePct), sub: 'Share of GDP' }),
    statTile({ label: 'Monthly balance', value: fmtCompactUsd(fiscal.monthlyBalance), sub: 'Revenue minus expenditure', valueClass: Number.isFinite(fiscal.monthlyBalance) ? (fiscal.monthlyBalance < 0 ? 'neg' : 'pos') : '' })
  ];
  const growthPoints = country ? pointsFor(country.id, 'growth') : [];
  const inflationPoints = country ? pointsFor(country.id, 'inflation') : [];
  const charts = country
    ? `<div class="grid-2">
        ${sectionBlock('Growth path', renderLineChartSvg(growthPoints, { color: '#D5AC68', formatValue: (value) => `${value.toFixed(1)}%`, unitLabel: 'Real GDP growth trend' }), { iconName: 'economy', meta: `${esc(ctx.models?.get(country.id)?.identity?.name || 'National')} · simulation series` })}
        ${sectionBlock('Inflation path', renderLineChartSvg(inflationPoints, { color: '#6C9BC8', formatValue: (value) => `${value.toFixed(1)}%`, unitLabel: 'Inflation trend' }), { iconName: 'markets', meta: 'Recorded monthly snapshots' })}
      </div>`
    : '';
  const breakingCount = articles.filter((article) => article.breaking).length;
  return `<div class="stack-md">
    <div class="grid-3">${tiles.slice(0, 3).join('')}</div>
    <div class="grid-3">${tiles.slice(3).join('')}</div>
    ${charts}
    ${sectionBlock(`Economic coverage · ${breakingCount} breaking of ${articles.length} reports`, articleList(ctx, articles, 'No economic reports yet', 'Economic coverage appears when recessions, inflation, unemployment, debt pressures, budgets or trade developments are recorded by the simulation.'), { iconName: 'news', meta: 'Economy and trade desk' })}
    ${noteLine('Indicators are read directly from the national economy model; the charts plot recorded simulation snapshots rather than projections.')}
  </div>`;
}

function infrastructureNewsTab(ctx, st) {
  const world = ctx.world;
  const country = ctx.country;
  const articles = getInfrastructureNews(world, 45);
  const overview = country ? getInfrastructureOverview(world, country) : null;
  const tiles = overview ? [
    statTile({ label: 'Infrastructure score', value: fmtScore(overview.compositeScore, 1), sub: 'Composite of 12 categories', accent: 'gold' }),
    statTile({ label: 'Operating assets', value: String(overview.operatingProjects.length), sub: `${overview.activeProjects.length} active in pipeline`, accent: 'pos' }),
    statTile({ label: 'Trade capacity bonus', value: fmtSignedPct(overview.tradeCapacityBonusPct), sub: 'Applied to trade model', accent: 'blue' }),
    statTile({ label: 'Maintenance / month', value: `${fmtCompactUsd(overview.maintenanceMonthly)}`, sub: `${overview.maintenanceBudgetPct}% budget allocation` })
  ] : [];
  const table = overview
    ? sectionBlock('Infrastructure categories', dataTable(
        ['Category', { label: 'Score', right: true }, { label: 'Condition', right: true }, { label: 'Capacity', right: true }, { label: 'Operating', right: true }, { label: 'Pipeline', right: true }],
        overview.categories.map((category) => `<tr>
          <td>${esc(category.label)}</td>
          <td class="right mono">${esc(fmtScore(category.score, 1))}</td>
          <td class="right mono">${esc(fmtScore(category.condition, 1))}</td>
          <td class="right mono">${esc(fmtScore(category.capacity, 1))}</td>
          <td class="right mono">${esc(String(category.operatingCount))}</td>
          <td class="right mono">${esc(String(category.activeCount))}</td>
        </tr>`)
      ), { iconName: 'infrastructure', meta: `${esc(ctx.models?.get(country.id)?.identity?.name || 'National')} assets` })
    : '';
  return `<div class="stack-md">
    ${overview ? `<div class="grid-4">${tiles.join('')}</div>` : ''}
    ${table}
    <div class="news-toolbar"><div class="news-toolbar-row">
      <button type="button" class="btn-primary" data-action="open-infrastructure" data-tab="overview">Open Infrastructure & Development</button>
      <button type="button" class="btn-secondary" data-action="open-infrastructure" data-tab="projects">Open construction pipeline</button>
    </div></div>
    ${sectionBlock(`Infrastructure desk · ${articles.length} report${articles.length === 1 ? '' : 's'}`, articleList(ctx, articles, 'No infrastructure reports yet', 'Coverage is generated when projects are proposed, approved, delayed, completed or damaged, and when international infrastructure agreements are signed.'), { iconName: 'news', meta: 'Projects, ports, rail, energy and repairs' })}
  </div>`;
}

function relatedProjectNames(world, ids) {
  const map = new Map((world.infrastructure?.projects || []).map((project) => [project.id, project]));
  return (ids || []).map((id) => map.get(id)).filter(Boolean);
}

function timelineTab(ctx, st) {
  const world = ctx.world;
  const countries = getNewsCountries(world);
  const countryId = st.timelineCountry && st.timelineCountry !== 'all' ? String(st.timelineCountry) : null;
  const category = st.timelineCategory && st.timelineCategory !== 'all' ? st.timelineCategory : null;
  const entries = getHistoricalTimeline(world, { limit: 160, countryId, category });
  const decisionMap = new Map((world.timeline || []).filter((record) => record?.id).map((record) => [String(record.id), record]));
  const countryOptions = [`<option value="all" ${!countryId ? 'selected' : ''}>All countries</option>`]
    .concat(countries.map((item) => `<option value="${esc(item.id)}" ${item.id === countryId ? 'selected' : ''}>${esc(item.name)}</option>`)).join('');
  const categoryOptions = TIMELINE_CATEGORIES.map((id) => `<option value="${esc(id)}" ${id === (category || 'all') ? 'selected' : ''}>${esc(id === 'all' ? 'All categories' : getNewsCategoryLabel(id))}</option>`).join('');
  const rows = entries.map((entry) => {
    const projects = relatedProjectNames(world, entry.relatedProjectIds);
    const decisions = (entry.relatedDecisionIds || []).map((id) => decisionMap.get(String(id))).filter(Boolean);
    const consequences = (entry.consequences || []).filter(Boolean);
    const flagIds = entry.countryIds?.length ? entry.countryIds : (entry.primaryCountryId ? [entry.primaryCountryId] : []);
    return `<article class="timeline-entry type-${esc(entry.category || 'world')}">
      <div class="timeline-entry-head">
        <span class="timeline-date">${esc(formatMonth(entry.month || entry.date))}</span>
        ${tag(getNewsCategoryLabel(entry.category), CATEGORY_CLASS[entry.category] || '')}
        ${tag(`${entry.importance}/5`, entry.importance >= 4 ? 'danger' : '')}
        ${countryLine(ctx, flagIds, 3)}
        ${entry.articleId ? `<button type="button" class="btn-secondary btn-sm timeline-open" data-action="open-article" data-article-id="${esc(entry.articleId)}">Full coverage</button>` : ''}
      </div>
      <h4 class="timeline-title">${esc(entry.title)}</h4>
      <p class="timeline-desc">${esc(entry.description)}</p>
      ${consequences.length ? `<div class="timeline-tags">${consequences.map((item) => tag(item, 'consequence')).join('')}</div>` : ''}
      ${projects.length ? `<div class="timeline-related"><span class="timeline-related-label">Projects</span>${projects.map((project) => `<button type="button" class="timeline-link" data-action="open-infrastructure" data-tab="projects" data-project="${esc(project.id)}">${esc(project.name)} · ${esc(projectStatusLabel(project))} · ${Math.round(getProjectProgress(project))}%</button>`).join('')}</div>` : ''}
      ${decisions.length ? `<div class="timeline-related"><span class="timeline-related-label">Decisions</span>${decisions.map((decision) => `<span class="timeline-decision">${esc(decision.title || decision.description || decision.id)}</span>`).join('')}</div>` : ''}
      <div class="timeline-source">Recorded event · ${esc(entry.eventRef?.type || 'simulation')} ${esc(entry.eventRef?.id || '')}</div>
    </article>`;
  }).join('');
  const tiles = [
    statTile({ label: 'Timeline entries', value: String(entries.length), sub: countryId || category ? 'Matching current filters' : 'Recorded simulation history', accent: 'gold' }),
    statTile({ label: 'Countries represented', value: String(new Set(entries.flatMap((entry) => entry.countryIds || [])).size), sub: 'Across timeline entries' }),
    statTile({ label: 'Linked projects', value: String(new Set(entries.flatMap((entry) => entry.relatedProjectIds || [])).size), sub: 'Related development projects', accent: 'blue' }),
    statTile({ label: 'Major events', value: String(entries.filter((entry) => entry.importance >= 4).length), sub: 'Importance 4–5' })
  ];
  return `<div class="stack-md">
    <div class="grid-4">${tiles.join('')}</div>
    <div class="news-toolbar">
      <div class="news-toolbar-row">
        <label class="news-select-label">Country <select class="news-select" data-change="timeline-country">${countryOptions}</select></label>
        <label class="news-select-label">Category <select class="news-select" data-change="timeline-category">${categoryOptions}</select></label>
      </div>
    </div>
    ${entries.length
      ? `<div class="timeline-list news-timeline">${rows}</div>`
      : emptyBox('history', 'No recorded events match these filters', 'The historical timeline only contains events, decisions and news reports actually recorded by the simulation. Advance time or widen the filters.')}
    ${noteLine('Timeline entries come exclusively from the persisted news archive and recorded national decisions — each with its date, country, category, consequences and linked projects.')}
  </div>`;
}

function detailTab(ctx, st) {
  const world = ctx.world;
  const article = st.articleId ? getNewsArticle(world, st.articleId) : null;
  if (!article) {
    const recent = getNewsArchive(world).slice(0, 5);
    return `<div class="stack-md">
      ${emptyBox('eye', 'No event selected', 'Open any story from Global News, Breaking News, a country feed or the historical timeline to read the full article and its linked simulation records.')}
      ${recent.length ? sectionBlock('Recently archived coverage', `<div class="news-feed">${recent.map((item) => articleCard(ctx, item)).join('')}</div>`, { iconName: 'news', meta: 'Latest reports' }) : ''}
    </div>`;
  }
  const projects = relatedProjectNames(world, article.relatedProjectIds);
  const decisionMap = new Map((world.timeline || []).filter((record) => record?.id).map((record) => [String(record.id), record]));
  const decisions = (article.relatedDecisionIds || []).map((id) => decisionMap.get(String(id)) || { id, title: `Decision ${id}` });
  const agreement = article.relatedAgreementId
    ? (world.diplomacy?.agreements || []).find((item) => item.id === article.relatedAgreementId) || null
    : null;
  const relatedCountries = (article.relatedCountryIds?.length ? article.relatedCountryIds : article.countryIds) || [];
  const consequences = (article.consequences || []).filter(Boolean);
  const sameDesk = getGlobalNews(world, { limit: 4, category: article.category }).filter((item) => item.id !== article.id).slice(0, 3);
  const backLabel = ({ global: 'Global News', breaking: 'Breaking News', country: 'Country News', regional: 'Regional News', economic: 'Economic News', infrastructure: 'Infrastructure News', timeline: 'Historical Timeline' })[st.returnTab] || 'Newsroom';
  const projectRows = projects.map((project) => `<div class="news-related-row">
      <span><strong>${esc(project.name)}</strong><span class="news-alert-sub">${esc(formatMonth(project.createdAtMonth))} · ${esc(project.location || 'National')}</span></span>
      ${tag(projectStatusLabel(project), project.status === 'operating' ? 'pos' : project.status === 'cancelled' ? 'danger' : 'gold')}
      <span class="mono">${Math.round(getProjectProgress(project))}%</span>
    </div>`).join('');
  return `<div class="stack-md">
    <button type="button" class="btn-secondary btn-sm news-back" data-action="back-to-news">← Back to ${esc(backLabel)}</button>
    <article class="news-detail">
      <div class="news-card-top">
        <span class="news-card-date">${esc(formatMonth(article.month))}</span>
        ${categoryTag(article)}
        ${importanceTag(article)}
        ${article.breaking ? '<span class="news-breaking-pill">BREAKING</span>' : ''}
      </div>
      <h3 class="news-detail-headline">${esc(article.headline)}</h3>
      <p class="news-detail-summary">${esc(article.summary)}</p>
      <div class="news-detail-body">${String(article.fullArticle || '').split(/\n{2,}/).map((paragraph) => `<p>${esc(paragraph)}</p>`).join('')}</div>
      <div class="news-detail-meta-grid">
        <div class="news-meta-box"><span class="news-meta-label">Publication date</span><strong>${esc(formatMonth(article.publicationDate || article.month))}</strong></div>
        <div class="news-meta-box"><span class="news-meta-label">Event category</span><strong>${esc(article.categoryLabel || getNewsCategoryLabel(article.category))}</strong></div>
        <div class="news-meta-box"><span class="news-meta-label">Importance</span><strong>${esc(article.importanceLabel)} (${esc(String(article.importance))}/5)</strong></div>
        <div class="news-meta-box"><span class="news-meta-label">Region</span><strong>${esc(article.region || 'International')}</strong></div>
      </div>
      <div class="news-detail-section">
        <span class="news-meta-label">Countries involved</span>
        <div class="news-country-tags">${relatedCountries.map((id) => `<button type="button" class="news-country-tag" data-action="pick-news-country" data-country="${esc(id)}" data-open-tab="country">${flagFor(ctx, id)} ${esc(ctx.models?.get(String(id))?.identity?.name || world.countries?.[id]?.identity?.name || id)}</button>`).join('') || '<span class="news-card-source">No country linked</span>'}</div>
      </div>
      <div class="news-detail-section">
        <span class="news-meta-label">Simulation event reference</span>
        <div class="news-event-ref">
          <span>${esc(article.eventRef?.type || article.sourceType || 'simulation')}</span>
          <code>${esc(article.eventRef?.id || '—')}</code>
          ${article.eventRef?.label ? `<span class="news-event-label">${esc(article.eventRef.label)}</span>` : ''}
        </div>
      </div>
      ${consequences.length ? `<div class="news-detail-section">
        <span class="news-meta-label">Measured consequences</span>
        <div class="timeline-tags">${consequences.map((item) => tag(item, 'consequence')).join('')}</div>
      </div>` : ''}
      ${projects.length ? `<div class="news-detail-section">
        <span class="news-meta-label">Related infrastructure projects</span>
        <div class="news-related-list">${projectRows}</div>
        <button type="button" class="btn-secondary btn-sm" data-action="open-infrastructure" data-tab="projects">Open construction projects</button>
      </div>` : ''}
      ${decisions.length ? `<div class="news-detail-section">
        <span class="news-meta-label">Related decisions</span>
        <div class="timeline-tags">${decisions.map((decision) => `<span class="timeline-decision">${esc(decision.title || decision.description || decision.id)}</span>`).join('')}</div>
      </div>` : ''}
      ${agreement ? `<div class="news-detail-section">
        <span class="news-meta-label">Related diplomatic agreement</span>
        <div class="news-related-row"><span><strong>${esc(agreement.name || agreement.type)}</strong><span class="news-alert-sub">Signed ${esc(formatMonth(agreement.signedMonth))}</span></span>${tag(String(agreement.status || 'active').toUpperCase(), agreement.status === 'active' ? 'pos' : '')}<span class="mono">${esc(agreement.id)}</span></div>
      </div>` : ''}
      <div class="news-detail-section">
        <span class="news-meta-label">Source record</span>
        <div class="ledger-list">
          ${ledgerRow('Publisher desk', esc(`${getNewsCategoryLabel(article.category)} desk`))}
          ${ledgerRow('Source type', esc(article.sourceType || 'simulation'))}
          ${ledgerRow('Source ID', `<span class="mono">${esc(article.sourceId || article.eventRef?.id || '—')}</span>`)}
          ${ledgerRow('Archive key', `<span class="mono">${esc(article.key || article.id)}</span>`)}
        </div>
      </div>
    </article>
    ${sameDesk.length ? sectionBlock('More from this desk', `<div class="news-feed">${sameDesk.map((item) => articleCard(ctx, item)).join('')}</div>`, { iconName: 'news', meta: `${getNewsCategoryLabel(article.category)} coverage` }) : ''}
  </div>`;
}

/* ------------------------------------------------------------------ */
/* Window definition                                                   */
/* ------------------------------------------------------------------ */

function renderTab(ctx, st, tab) {
  const world = ctx.world;
  if (!world?.mission) return emptyBox('news', 'No active campaign', 'World news begins once a campaign is running.');
  if (tab === 'breaking') return breakingTab(ctx);
  if (tab === 'country') return countryTab(ctx, st);
  if (tab === 'regional') return regionalTab(ctx, st);
  if (tab === 'economic') return economicTab(ctx, st);
  if (tab === 'infrastructure') return infrastructureNewsTab(ctx, st);
  if (tab === 'timeline') return timelineTab(ctx, st);
  if (tab === 'detail') return detailTab(ctx, st);
  return globalTab(ctx, st);
}

export const newsWindow = {
  id: 'news',
  title: 'Living World & Global News',
  subtitle: 'Breaking coverage, national feeds and the historical record of the simulation',
  icon: 'news',
  size: 'wide',
  tabs: [
    { id: 'global', label: 'Global News', icon: 'news' },
    { id: 'breaking', label: 'Breaking News', icon: 'bell' },
    { id: 'country', label: 'Country News', icon: 'flag' },
    { id: 'regional', label: 'Regional News', icon: 'map' },
    { id: 'economic', label: 'Economic News', icon: 'economy' },
    { id: 'infrastructure', label: 'Infrastructure News', icon: 'infrastructure' },
    { id: 'timeline', label: 'Historical Timeline', icon: 'history' },
    { id: 'detail', label: 'Event Details', icon: 'eye' }
  ],
  defaultTab: 'global',
  defaultState: () => ({
    category: 'all',
    search: '',
    newsCountry: null,
    newsRegion: 'all',
    articleId: null,
    returnTab: 'global',
    timelineCountry: 'all',
    timelineCategory: 'all'
  }),
  headerTags(ctx) {
    if (!ctx.world?.mission) return '';
    const archive = getNewsArchive(ctx.world);
    const breaking = archive.filter((article) => article.breaking).length;
    return `${tag(`${archive.length} REPORT${archive.length === 1 ? '' : 'S'}`, 'gold')}${breaking ? tag(`${breaking} BREAKING`, 'danger') : ''}`;
  },
  render(ctx, st, params, tab) {
    return renderTab(ctx, st, tab);
  },
  actions: {
    'filter-category'(ctx, st, dataset) {
      st.category = dataset.category || 'all';
      if (st.tab === 'detail') st.tab = 'global';
      return { keepFeedback: true };
    },
    'open-article'(ctx, st, dataset) {
      const article = getNewsArticle(ctx.world, dataset.articleId);
      if (!article) return { kind: 'err', message: 'That report is no longer in the archive.' };
      if (st.tab !== 'detail') st.returnTab = st.tab || 'global';
      st.articleId = article.id;
      st.tab = 'detail';
      return { keepFeedback: true };
    },
    'back-to-news'(ctx, st) {
      st.tab = st.returnTab || 'global';
      st.returnTab = 'global';
      return { keepFeedback: true };
    },
    'pick-region'(ctx, st, dataset) {
      st.newsRegion = dataset.region || 'all';
      return { keepFeedback: true };
    },
    'pick-news-country'(ctx, st, dataset) {
      if (ctx.world?.countries?.[dataset.country]) st.newsCountry = String(dataset.country);
      st.tab = dataset.openTab || 'country';
      return { keepFeedback: true };
    },
    'open-infrastructure'(ctx, st, dataset) {
      return { open: 'infrastructure', openOptions: { key: 'infrastructure', tab: dataset.tab || 'overview', ...(dataset.project ? { params: { projectId: dataset.project } } : {}) } };
    },
    'refresh-news'(ctx) {
      if (!ctx.world?.mission) return { kind: 'err', message: 'Start a campaign first.' };
      const created = advanceWorldNewsMonth(ctx.world, ctx.month);
      ctx.refreshChrome?.();
      if (!created.length) return { kind: 'ok', message: `The newsroom is current for ${formatMonth(ctx.month)}. New reports publish as the simulation advances.`, toast: 'Newsroom is up to date' };
      return { kind: 'ok', message: `${created.length} new report${created.length === 1 ? '' : 's'} published for ${formatMonth(ctx.month)}.`, toast: `${created.length} new report${created.length === 1 ? '' : 's'} published` };
    },
    'open-crisis'(ctx, st, dataset) {
      if (!dataset.crisis) return { kind: 'err', message: 'Crisis not found.' };
      return { open: 'crisisDetail', openOptions: { key: `crisis:${dataset.crisis}`, params: { crisisId: dataset.crisis } } };
    },
    'open-crisis-center'() {
      return { open: 'crisis', openOptions: { key: 'crisis', tab: 'active' } };
    },
    'open-security'(ctx, st, dataset) {
      const incidentId = dataset.incident || null;
      const tab = incidentId ? 'incidents' : (dataset.tab || 'reports');
      return {
        open: 'security',
        openOptions: {
          key: 'security',
          tab,
          ...(incidentId ? { params: { incidentId } } : {})
        }
      };
    }
  },
  changes: {
    search(ctx, st, value) {
      st.search = String(value || '');
      return null;
    },
    'news-country'(ctx, st, value) {
      if (ctx.world?.countries?.[value]) st.newsCountry = String(value);
      return null;
    },
    'timeline-country'(ctx, st, value) {
      st.timelineCountry = value || 'all';
      return null;
    },
    'timeline-category'(ctx, st, value) {
      st.timelineCategory = value || 'all';
      return null;
    }
  }
};
