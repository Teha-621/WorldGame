/**
 * Living World newsroom. Articles are derived only from records that already
 * exist in the simulation (events, crises, diplomacy, projects, elections,
 * budgets, conflicts and observed economic indicators) and are stored in the
 * world save so the archive survives save/load.
 */

export const NEWS_CATEGORIES = Object.freeze({
  POLITICS: 'politics',
  ECONOMY: 'economy',
  DIPLOMACY: 'diplomacy',
  INFRASTRUCTURE: 'infrastructure',
  CONFLICT: 'conflict',
  SECURITY: 'security',
  NATURAL: 'natural',
  SOCIAL: 'social',
  SCIENCE: 'science',
  WORLD: 'world'
});

const CATEGORY_LABELS = Object.freeze({
  politics: 'Political',
  economy: 'Economic',
  diplomacy: 'Diplomatic',
  infrastructure: 'Infrastructure',
  conflict: 'Conflict',
  security: 'Security',
  natural: 'Natural events',
  social: 'Social',
  science: 'Science & technology',
  world: 'World'
});

const IMPORTANCE_LABELS = Object.freeze({ 1: 'Brief', 2: 'Notable', 3: 'Important', 4: 'Major', 5: 'Historic' });

const SCENARIO_META = Object.freeze({
  'global-financial-crisis': { category: 'economy', tags: ['economy', 'finance'], importance: 5, label: 'Global financial crisis' },
  'energy-shortage': { category: 'economy', tags: ['economy', 'infrastructure', 'energy'], importance: 4, label: 'Energy shortage' },
  'food-shortage': { category: 'social', tags: ['social', 'economy', 'agriculture'], importance: 4, label: 'Food shortage' },
  'natural-disaster': { category: 'natural', tags: ['natural', 'infrastructure'], importance: 4, label: 'Natural disaster' },
  'political-instability': { category: 'politics', tags: ['politics', 'social'], importance: 4, label: 'Political instability' },
  'trade-disruption': { category: 'economy', tags: ['economy', 'trade', 'diplomacy'], importance: 4, label: 'Trade disruption' },
  'refugee-crisis': { category: 'social', tags: ['social', 'migration'], importance: 4, label: 'Refugee crisis' },
  pandemic: { category: 'social', tags: ['social', 'health'], importance: 5, label: 'Pandemic emergency' },
  'technology-breakthrough': { category: 'science', tags: ['science', 'economy'], importance: 4, label: 'Technology breakthrough' },
  'economic-boom': { category: 'economy', tags: ['economy'], importance: 3, label: 'Economic expansion' },
  'diplomatic-crisis': { category: 'diplomacy', tags: ['diplomacy', 'conflict'], importance: 4, label: 'Diplomatic crisis' }
});

const EVENT_CATEGORY_MAP = Object.freeze({
  'global-financial-crisis': 'economy',
  'energy-shortage': 'economy',
  'food-shortage': 'social',
  'natural-disaster': 'natural',
  'political-instability': 'politics',
  'trade-disruption': 'economy',
  'refugee-crisis': 'social',
  pandemic: 'social',
  'technology-breakthrough': 'science',
  'economic-boom': 'economy',
  'diplomatic-crisis': 'diplomacy',
  'infrastructure-damage': 'infrastructure',
  'public-protest': 'politics',
  'armed-conflict': 'conflict',
  'military-capitulation': 'conflict',
  'conflict-resolved': 'conflict'
});

const AGREEMENT_LABELS = Object.freeze({
  trade: 'trade agreement',
  'trade-partnership': 'trade partnership',
  'economic-partnership': 'economic partnership',
  'economic-cooperation': 'economic cooperation agreement',
  'political-cooperation': 'political cooperation pact',
  'non-aggression': 'non-aggression pact',
  'security-cooperation': 'security cooperation agreement',
  alliance: 'alliance treaty',
  defense: 'defense agreement',
  'mutual-assistance': 'mutual assistance treaty',
  research: 'research cooperation agreement',
  infrastructure: 'infrastructure agreement',
  regional: 'regional cooperation agreement',
  peace: 'peace agreement'
});

const REFORM_LABELS = Object.freeze({
  antiCorruption: 'anti-corruption reform',
  democraticOpening: 'democratic opening',
  laborRights: 'labor rights reform'
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function hash32(input) {
  let hash = 2166136261;
  for (const char of String(input)) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  return hash >>> 0;
}

function round1(value) { return Math.round(value * 10) / 10; }

function compactUsd(value) {
  if (!Number.isFinite(value)) return 'an undisclosed amount';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `$${round1(value / 1e12)}T`;
  if (abs >= 1e9) return `$${round1(value / 1e9)}B`;
  if (abs >= 1e6) return `$${round1(value / 1e6)}M`;
  if (abs >= 1e3) return `$${round1(value / 1e3)}K`;
  return `$${Math.round(value)}`;
}

function monthLabel(month) {
  if (!month || !/^\d{4}-\d{2}/.test(String(month))) return String(month || 'recently');
  const [year, part] = String(month).split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[Math.max(0, Math.min(11, Number(part) - 1))]} ${year}`;
}

function countryName(world, id) {
  return world?.countries?.[id]?.identity?.name || String(id ?? 'Unknown');
}

function listNames(items) {
  if (!items.length) return 'no countries';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function createNewsState() {
  return {
    articles: [],
    seenKeys: [],
    nextId: 1,
    lastProcessedMonth: null,
    governmentSnapshots: {}
  };
}

export function ensureNewsState(world) {
  if (!world) return createNewsState();
  if (!world.news || typeof world.news !== 'object') world.news = createNewsState();
  const news = world.news;
  if (!Array.isArray(news.articles)) news.articles = [];
  if (!Array.isArray(news.seenKeys)) news.seenKeys = [];
  if (!Number.isInteger(news.nextId) || news.nextId < 1) news.nextId = news.articles.length + 1;
  if (news.lastProcessedMonth === undefined) news.lastProcessedMonth = null;
  if (!news.governmentSnapshots || typeof news.governmentSnapshots !== 'object') news.governmentSnapshots = {};
  return news;
}

function articleIdOrder(id) {
  const match = /(\d+)$/.exec(String(id || ''));
  return match ? Number(match[1]) : 0;
}

function sortArticles(articles) {
  return [...articles].sort((a, b) => String(b.month || '').localeCompare(String(a.month || '')) || articleIdOrder(b.id) - articleIdOrder(a.id));
}

export function getNewsCategoryLabel(category) {
  return CATEGORY_LABELS[category] || 'World';
}

export function getImportanceLabel(level) {
  return IMPORTANCE_LABELS[level] || 'Notable';
}

function addArticle(world, news, seen, month, draft) {
  if (!draft || !draft.key || seen.has(draft.key)) return null;
  seen.add(draft.key);
  news.seenKeys.push(draft.key);
  if (news.seenKeys.length > 4000) news.seenKeys.splice(0, news.seenKeys.length - 4000);
  const countryIds = [...new Set((draft.countryIds || []).filter((id) => world.countries?.[id]).map(String))];
  const relatedCountryIds = [...new Set([...(draft.relatedCountryIds || []), ...countryIds].filter((id) => world.countries?.[id]).map(String))];
  const primaryCountryId = draft.primaryCountryId && world.countries[draft.primaryCountryId] ? String(draft.primaryCountryId) : (countryIds[0] || null);
  const category = draft.category || (primaryCountryId ? 'politics' : 'world');
  const tags = [...new Set([category, ...(draft.tags || [])])];
  const importance = clamp(Math.round(draft.importance || 2), 1, 5);
  const article = {
    id: `news-${news.nextId++}`,
    headline: draft.headline,
    summary: draft.summary,
    fullArticle: draft.fullArticle,
    month: draft.month || month,
    publicationDate: draft.month || month,
    countryIds,
    primaryCountryId,
    countries: countryIds.map((id) => countryName(world, id)),
    relatedCountryIds,
    relatedCountries: relatedCountryIds.map((id) => ({ id, name: countryName(world, id) })),
    region: primaryCountryId ? (world.countries[primaryCountryId].identity?.region || 'National') : 'International',
    category,
    categoryLabel: getNewsCategoryLabel(category),
    tags,
    importance,
    importanceLabel: getImportanceLabel(importance),
    breaking: Boolean(draft.breaking || importance >= 4),
    eventRef: {
      type: draft.eventRef?.type || draft.sourceType || 'simulation',
      id: draft.eventRef?.id || draft.sourceId || draft.key,
      label: draft.eventRef?.label || draft.summary
    },
    sourceType: draft.sourceType || 'simulation',
    sourceId: draft.sourceId || null,
    consequences: Array.isArray(draft.consequences) ? draft.consequences.filter(Boolean) : [],
    relatedDecisionIds: draft.relatedDecisionIds || [],
    relatedProjectIds: draft.relatedProjectIds || [],
    relatedAgreementId: draft.relatedAgreementId || null,
    key: draft.key
  };
  news.articles.push(article);
  if (news.articles.length > 800) {
    const removableIndex = news.articles.findIndex((item) => item.importance <= 2 && !item.breaking);
    news.articles.splice(removableIndex >= 0 ? removableIndex : 0, 1);
  }
  return article;
}

/* ------------------------------------------------------------------ */
/* Source scanners                                                     */
/* ------------------------------------------------------------------ */

function scanScenarioEvents(world, news, seen, month) {
  const events = [...(world.events || [])].sort((a, b) => String(a.id).localeCompare(String(b.id)) || String(a.month || '').localeCompare(String(b.month || '')));
  for (const event of events) {
    if (event.type === 'infrastructure-damage') {
      const origin = event.originCountryId;
      const name = countryName(world, origin);
      const damage = event.damage || [];
      const regions = event.regions || [];
      const repairIds = damage.map((item) => item.repairProjectId).filter(Boolean);
      addArticle(world, news, seen, month, {
        key: `event:${event.id}:damage`,
        month: event.month || month,
        category: 'infrastructure',
        tags: ['natural', 'economy'],
        importance: 4,
        breaking: true,
        headline: `${name} orders emergency infrastructure repairs after ${event.description?.includes('natural disaster') ? 'natural disaster' : 'major damage'}`,
        summary: `${damage.length} infrastructure repair project${damage.length === 1 ? '' : 's'} authorized in ${name} after damage to ${regions.map((item) => item.name).join(', ') || 'regional assets'}.`,
        fullArticle: `Authorities in ${name} have authorized emergency repair works after a recorded infrastructure damage event in ${monthLabel(event.month || month)}. The simulation records damage to ${regions.length} regional infrastructure zone${regions.length === 1 ? '' : 's'}${regions.length ? ` (${regions.map((item) => `${item.name}, ${Math.round(item.damagePct || 0)}% damage`).join('; ')})` : ''}. ${damage.length ? `Affected assets include ${damage.map((item) => `${item.name} (${Math.round(item.damagePct || 0)}% damage)`).join(', ')}. Emergency repair cost is estimated at ${compactUsd((event.damage || []).reduce((sum, item) => sum + (item.repairCost || 0), 0))}.` : 'Regional repair works have been commissioned to restore service.'} Repairs require both time and treasury funding before capacity returns to normal.`,
        countryIds: [origin],
        primaryCountryId: origin,
        relatedCountryIds: origin ? [origin] : [],
        eventRef: { type: 'infrastructure-damage', id: event.id, label: event.description },
        sourceType: 'infrastructure-damage',
        sourceId: event.id,
        consequences: [`${damage.length} repair project${damage.length === 1 ? '' : 's'} created`, 'Regional infrastructure condition reduced', 'Emergency spending required'],
        relatedProjectIds: repairIds
      });
      continue;
    }
    if (event.type === 'public-protest') {
      const country = world.countries[event.countryId];
      if (!country) continue;
      const name = country.identity.name;
      const approval = Number.isFinite(country.government?.approval) ? `${round1(country.government.approval)}%` : 'low';
      const stability = Number.isFinite(country.government?.stability) ? `${round1(country.government.stability)}/100` : 'weakened';
      addArticle(world, news, seen, month, {
        key: `event:${event.id}:protest`,
        month: event.month || month,
        category: 'politics',
        tags: ['social'],
        importance: 3,
        headline: `Mass protests put pressure on government in ${name}`,
        summary: `Public demonstrations have intensified in ${name} as approval stands at ${approval} and stability at ${stability}.`,
        fullArticle: `Large public demonstrations have been recorded in ${name}, with the simulation estimating protest intensity at ${Math.round((event.intensity || 0.3) * 100)}%. Government approval currently stands at ${approval} and political stability at ${stability}. The unrest is a direct consequence of economic and social pressure tracked by the political model, and the government's stability score has been reduced as a result.`,
        countryIds: [event.countryId],
        primaryCountryId: event.countryId,
        eventRef: { type: 'public-protest', id: event.id, label: `Public protest in ${name}` },
        sourceType: 'public-protest',
        sourceId: event.id,
        consequences: ['Political stability reduced', 'Public pressure on government rises']
      });
      continue;
    }
    const securityTypes = ['armed-conflict', 'military-capitulation', 'conflict-resolved'];
    if (securityTypes.includes(event.type)) {
      const [a, b] = event.countryIds || [];
      const names = `${countryName(world, a)} and ${countryName(world, b)}`;
      const meta = {
        'armed-conflict': ['conflict', 5, 'Armed conflict erupts between', `Open hostilities have broken out between ${names}. Escalation is estimated at ${Math.round(event.severity || 0)}%.`],
        'military-capitulation': ['conflict', 5, 'Military capitulation ends war between', `A decisive military outcome has been recorded between ${names}.`],
        'conflict-resolved': ['conflict', 4, 'Ceasefire reached between', `Hostilities between ${names} have ended through a negotiated ceasefire.`]
      }[event.type];
      addArticle(world, news, seen, month, {
        key: `event:${event.id}:${event.type}`,
        month: event.month || month,
        category: meta[0],
        tags: ['security'],
        importance: meta[1],
        breaking: true,
        headline: `${meta[2]} ${names}`,
        summary: meta[3],
        fullArticle: `${meta[3]} The event is recorded by the world security simulation and may carry diplomatic, economic and security consequences for both countries and their neighbours.`,
        countryIds: [a, b].filter(Boolean),
        primaryCountryId: a || b,
        eventRef: { type: event.type, id: event.id, label: event.name || event.type },
        sourceType: 'security-event',
        sourceId: event.id,
        consequences: ['Regional security risk elevated', 'Diplomatic relations affected']
      });
      continue;
    }
    const meta = SCENARIO_META[event.type];
    if (!meta || !world.countries[event.originCountryId]) continue;
    const name = countryName(world, event.originCountryId);
    const affected = (event.affectedCountries || []).map((item) => world.countries[item.countryId]?.identity?.name).filter(Boolean);
    const severity = clamp(event.severity || 1, 1, 5);
    const importance = clamp(meta.importance + (severity >= 4 ? 1 : 0) - (severity <= 2 ? 1 : 0), 2, 5);
    const isEnded = event.status === 'ended';
    if (isEnded) {
      addArticle(world, news, seen, month, {
        key: `event:${event.id}:ended`,
        month: event.endedMonth || month,
        category: meta.category,
        tags: meta.tags,
        importance: Math.max(2, importance - 2),
        headline: `${meta.label} in ${name} subsides as emergency period ends`,
        summary: `${event.name} has concluded after ${event.durationMonths} month${event.durationMonths === 1 ? '' : 's'}; conditions are normalising.`,
        fullArticle: `The ${event.name.toLowerCase()} that began in ${monthLabel(event.month)} has ended according to simulation records. Over ${event.durationMonths} month${event.durationMonths === 1 ? '' : 's'} it affected ${affected.length} countries, with ${name} as the origin. Temporary event impulses have expired, although economic and fiscal recovery may take longer.`,
        countryIds: [event.originCountryId],
        primaryCountryId: event.originCountryId,
        relatedCountryIds: affected,
        eventRef: { type: event.type, id: event.id, label: `${event.name} ended` },
        sourceType: 'world-event',
        sourceId: event.id,
        consequences: ['Temporary event impulses ended', 'Recovery continues']
      });
      continue;
    }
    if (event.status !== 'active') continue;
    const tone = severity >= 4 ? 'severe' : severity === 3 ? 'serious' : 'moderate';
    const headline = {
      'global-financial-crisis': `Global financial crisis: markets reel as ${name} shock spreads`,
      'energy-shortage': `${name} energy shortage drives up costs and strains supply`,
      'food-shortage': `Food shortage grips ${name} as prices climb`,
      'natural-disaster': `${tone === 'severe' ? 'Severe' : 'Major'} natural disaster strikes ${name}`,
      'political-instability': `Political instability deepens in ${name}`,
      'trade-disruption': `Trade disruption hits ${name} and global supply routes`,
      'refugee-crisis': `Refugee crisis strains ${name} and neighbouring states`,
      pandemic: `Public health emergency: pandemic scenario spreads from ${name}`,
      'technology-breakthrough': `${name} announces technology breakthrough`,
      'economic-boom': `${name} enters a strong economic expansion`,
      'diplomatic-crisis': `Diplomatic crisis erupts around ${name}`
    }[event.type] || `${event.name} reported in ${name}`;
    const affectedText = affected.length > 1 ? `${affected.length} countries are exposed, with effects varying by economic and social structure.` : 'Effects are concentrated in the origin country.';
    addArticle(world, news, seen, month, {
      key: `event:${event.id}:outbreak`,
      month: event.month || month,
      category: meta.category,
      tags: meta.tags,
      importance,
      breaking: importance >= 4,
      headline,
      summary: `${event.name} of severity ${severity}/5 has begun in ${name} and is projected to last ${event.durationMonths} months. ${affectedText}`,
      fullArticle: `A ${tone} ${event.name.toLowerCase()} has been recorded in ${name} in ${monthLabel(event.month || month)}, with a simulated severity of ${severity} out of 5 and an expected duration of ${event.durationMonths} months. ${affectedText} Affected countries include ${listNames(affected)}. Simulation consequences feed directly into economic growth, prices, stability, migration or security depending on the event type. The event is scheduled to expire in ${monthLabel(event.expiresMonth)} unless conditions change.`,
      countryIds: [event.originCountryId],
      primaryCountryId: event.originCountryId,
      relatedCountryIds: affected,
      eventRef: { type: event.type, id: event.id, label: `${event.name} (${event.month})` },
      sourceType: 'world-event',
      sourceId: event.id,
      consequences: [
        `${affected.length} countries exposed`,
        `Severity ${severity}/5 · ${event.durationMonths} month duration`,
        event.type === 'natural-disaster' ? 'Infrastructure damage and emergency repairs' : 'Temporary economic, social or security effects'
      ]
    });
  }
}

function projectImportance(project, type) {
  const intl = project.scope === 'international';
  const map = {
    proposal: intl ? 4 : (project.scale > 1.25 ? 3 : 2),
    feasibility: 2,
    'feasibility-complete': 2,
    approval: intl ? 4 : 3,
    funding: intl ? 4 : 3,
    'construction-start': intl ? 4 : 3,
    delay: intl ? 4 : 3,
    'international-delay': 4,
    'international-failed': 5,
    completion: intl ? 5 : 4,
    'repair-authorized': 4,
    'repair-completed': 3
  };
  return map[type] || 2;
}

function scanProjects(world, news, seen, month) {
  const projects = [...(world.infrastructure?.projects || [])].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  for (const project of projects) {
    if (!world.countries[project.countryId]) continue;
    const countryIds = project.countryIds?.length ? project.countryIds : [project.countryId];
    const names = countryIds.map((id) => countryName(world, id));
    const leadName = countryName(world, project.countryId);
    const history = Array.isArray(project.history) ? project.history : [];
    const entries = history.length ? history : [{ month: project.completionDate?.slice(0, 7) || project.startedDate?.slice(0, 7) || month, type: project.status === 'operating' ? 'completion' : 'proposal', text: `${project.name} recorded as ${project.status}.` }];
    entries.forEach((entry, index) => {
      const entryType = entry.type || 'update';
      const entryMonth = entry.month || month;
      const intl = project.scope === 'international';
      const importance = projectImportance(project, entryType);
      const partners = names.slice(1);
      const benefits = project.expectedBenefits || 'Long-term infrastructure and economic benefits.';
      const impact = project.infrastructureImpact || 'Infrastructure capacity and service quality.';
      let headline = '';
      let summary = '';
      let fullArticle = '';
      if (entryType === 'proposal') {
        headline = intl ? `${listNames(names)} unveil plans for ${project.name}` : `${leadName} proposes ${project.name}`;
        summary = `${intl ? 'A shared' : 'A'} ${compactUsd(project.totalCost)} project in ${project.location} is proposed with an estimated ${project.totalMonths}-month timeline.`;
        fullArticle = `${leadName}${intl ? ` and ${listNames(partners)}` : ''} have announced a proposal for ${project.name}, a ${project.category} project located in ${project.location}. The project carries an estimated capital cost of ${compactUsd(project.totalCost)} and an estimated construction period of ${project.totalMonths} months. Financing is structured through ${project.financing?.label || 'government funding'}${intl ? `, with contributions shared among ${names.length} participating countries` : ''}. Expected benefits: ${benefits} Infrastructure impact: ${impact}`;
      } else if (entryType === 'feasibility' || entryType === 'feasibility-complete') {
        headline = `${entryType === 'feasibility' ? 'Feasibility study begins' : 'Feasibility study completed'} for ${project.name}`;
        summary = `Planning work on ${project.name} in ${project.location} is advancing through the project lifecycle.`;
        fullArticle = `${countryName(world, project.countryId)} has ${entryType === 'feasibility' ? 'started' : 'completed'} a feasibility assessment for ${project.name} in ${project.location}. The project remains subject to government approval and budget allocation before construction can begin. Estimated cost: ${compactUsd(project.totalCost)}; estimated duration: ${project.totalMonths} months.`;
      } else if (entryType === 'approval') {
        headline = `${intl ? 'Partner governments approve' : 'Government approves'} ${project.name}`;
        summary = `${project.name} has received formal approval and is moving to budget allocation.`;
        fullArticle = `${intl ? 'Participating governments' : `The government of ${leadName}`} approved ${project.name} in ${project.location}. Budget allocation is the next stage before construction starts. The project is expected to cost ${compactUsd(project.totalCost)} over ${project.totalMonths} months under ${project.financing?.label || 'national financing'}.`;
      } else if (entryType === 'funding') {
        headline = `Budget allocation prepared for ${project.name}`;
        summary = `${compactUsd(project.totalCost)} financing package for ${project.name} is being finalised under ${project.financing?.label || 'government funding'}.`;
        fullArticle = `Funding arrangements are being finalised for ${project.name} in ${project.location}. The financing method is ${project.financing?.label || 'National government'}, with a monthly construction outlay of about ${compactUsd(project.monthlyCost)} over ${project.totalMonths} months. ${intl ? `Contributions: ${(project.participants || []).map((p) => `${countryName(world, p.countryId)} ${Math.round((p.share || 0) * 100)}%`).join(', ')}.` : ''}`;
      } else if (entryType === 'construction-start') {
        headline = `Construction begins on ${project.name}`;
        summary = `Work has started in ${project.location}; the project is expected to take ${project.totalMonths} months.`;
        fullArticle = `Construction has officially begun on ${project.name} in ${project.location}. The project has a total cost of ${compactUsd(project.totalCost)} and a scheduled duration of ${project.totalMonths} months, financed through ${project.financing?.label || 'government funding'}. Monthly construction spending is approximately ${compactUsd(project.monthlyCost)}. Benefits will phase in progressively after the project enters operation.`;
      } else if (entryType === 'delay') {
        headline = `${project.name} delayed by ${project.complication || 'construction complications'}`;
        summary = `${entry.text || `Construction of ${project.name} has been delayed.`} Completion is postponed.`;
        fullArticle = `${project.name} in ${project.location} has encountered a delay: ${project.complication || 'construction complications'}. ${entry.text || ''} Delays pause construction progress and extend the project's timeline, adding cost pressure while the project remains incomplete.`;
      } else if (entryType === 'international-delay') {
        headline = `Diplomatic tension delays ${project.name}`;
        summary = `${entry.text || `${project.name} has been delayed by deteriorating relations among partners.`}`;
        fullArticle = `${entry.text || ''} Relations among ${listNames(names)} have cooled, slowing the shared ${project.name} corridor. Continued deterioration could add further delays or cause the project to fail.`;
      } else if (entryType === 'international-failed') {
        headline = `${project.name} collapses as partnership breaks down`;
        summary = `${entry.text || 'The shared infrastructure project has been abandoned.'}`;
        fullArticle = `${project.name}, a shared project linking ${listNames(names)}, has failed. ${entry.text || ''} The project has been cancelled and will not deliver its planned trade or infrastructure benefits. The collapse is a diplomatic setback for all participating governments.`;
      } else if (entryType === 'completion') {
        headline = intl ? `${project.name} opens as ${listNames(names)} bring shared link into operation` : `${project.name} enters operation in ${leadName}`;
        summary = `${project.name} in ${project.location} has been completed after a ${compactUsd(project.totalCost)} programme; benefits will phase in over ${project.totalMonths ? 'the coming year' : 'time'}.`;
        fullArticle = `${leadName}${intl ? ` and ${listNames(partners)}` : ''} have completed ${project.name} in ${project.location}. The ${project.category} project cost approximately ${compactUsd(project.totalCost)} and now enters long-term operation and maintenance. Benefits will phase in progressively rather than immediately: ${benefits} Infrastructure impact: ${impact}${intl && project.tradeCapacity ? ` Shared trade capacity is expected to rise as the corridor reaches full operation.` : ''}`;
      } else if (entryType === 'repair-authorized') {
        headline = `Emergency repairs ordered for ${project.name}`;
        summary = `${project.name} has been damaged and an emergency repair project has been authorized.`;
        fullArticle = `${project.name} in ${project.location} sustained damage and requires emergency repairs. ${entry.text || ''} Repair works require time and government spending, and the asset's capacity and reliability are reduced until repairs are completed.`;
      } else if (entryType === 'repair-completed') {
        headline = `Repairs completed at ${project.name}`;
        summary = `Emergency works have restored damaged capacity at ${project.name}.`;
        fullArticle = `Emergency repairs to ${project.name} in ${project.location} have been completed. Asset condition and reliability will recover progressively as the repaired infrastructure returns to service.`;
      } else {
        headline = `${project.name}: ${entry.text || entryType}`;
        summary = entry.text || `${project.name} has an update.`;
        fullArticle = `${project.name} in ${project.location}: ${entry.text || 'Project update recorded by the infrastructure simulation.'} Current status: ${project.status}; completion ${Math.round(project.completionPct || 0)}%.`;
      }
      addArticle(world, news, seen, month, {
        key: `project:${project.id}:${entryType}:${entryMonth}:${index}`,
        month: entryMonth,
        category: entryType === 'international-delay' || entryType === 'international-failed' || intl ? 'infrastructure' : (entryType === 'repair-authorized' ? 'infrastructure' : 'infrastructure'),
        tags: intl ? ['diplomacy', 'economy', 'trade'] : (entryType.includes('repair') ? ['economy', 'natural'] : ['economy']),
        importance,
        breaking: importance >= 4 && ['completion', 'repair-authorized', 'international-failed', 'international-delay', 'construction-start'].includes(entryType),
        headline,
        summary,
        fullArticle,
        countryIds,
        primaryCountryId: project.countryId,
        relatedCountryIds: countryIds,
        eventRef: { type: `project-${entryType}`, id: project.id, label: entry.text || `${project.name} — ${entryType}` },
        sourceType: 'infrastructure-project',
        sourceId: project.id,
        relatedProjectIds: [project.id],
        relatedAgreementId: project.agreementId || null,
        consequences: [
          entryType === 'completion' ? 'Capacity benefits ramp in during operation' : null,
          entryType === 'delay' || entryType === 'international-delay' ? 'Completion postponed' : null,
          entryType === 'international-failed' ? 'Shared benefits cancelled' : null,
          entryType === 'repair-authorized' ? 'Repair requirement created; emergency spending required' : null,
          intl && project.tradeCapacity ? `Trade capacity effect tracked by the project (${Math.round(project.tradeCapacity * 100)}% at full operation)` : null
        ].filter(Boolean)
      });
    });
  }
}

function scanPrograms(world, news, seen, month) {
  const programs = [...(world.developmentState?.programs || [])].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  for (const program of programs) {
    const country = world.countries[program.countryId];
    if (!country) continue;
    const projects = (world.infrastructure?.projects || []).filter((project) => program.projectIds?.includes(project.id));
    addArticle(world, news, seen, month, {
      key: `program:${program.id}:launched`,
      month: program.month || month,
      category: 'infrastructure',
      tags: ['politics', 'economy', 'development'],
      importance: 4,
      breaking: true,
      headline: `${country.identity.name} launches national development programme`,
      summary: `${program.name} targets ${program.regionIds.length} underdeveloped region${program.regionIds.length === 1 ? '' : 's'} with ${compactUsd(program.investment)} in planned investment across ${projects.length} projects.`,
      fullArticle: `${country.identity.name} has launched ${program.name}, a multi-project programme aimed at underdeveloped regions. The programme allocates approximately ${compactUsd(program.investment)} across ${projects.length} construction projects: ${projects.map((project) => `${project.name} in ${project.location}`).join('; ')}. Projects will move through feasibility, approval, budget allocation and construction, generating investment activity and employment as they progress. Regional development scores are expected to improve gradually as projects enter operation.`,
      countryIds: [program.countryId],
      primaryCountryId: program.countryId,
      eventRef: { type: 'development-program', id: program.id, label: program.name },
      sourceType: 'development-program',
      sourceId: program.id,
      consequences: ['Multiple construction projects launched', 'Regional investment and activity increase', 'Development improves progressively after completion'],
      relatedProjectIds: program.projectIds || []
    });
  }
}

function scanDiplomacy(world, news, seen, month) {
  const history = Array.isArray(world.diplomacy?.history) ? world.diplomacy.history : [];
  history.forEach((entry, index) => {
    if (!entry || !entry.type) return;
    const from = countryName(world, entry.fromId);
    const to = entry.toId ? countryName(world, entry.toId) : null;
    const entryMonth = entry.month || month;
    const pairKey = entry.toId ? [entry.fromId, entry.toId].sort().join(':') : String(entry.fromId);
    const dedupeKey = `diplomacy:${entry.type}:${pairKey}:${entryMonth}:${entry.agreementType || ''}:${entry.projectId || ''}:${entry.organizationId || ''}:${entry.negotiationId || ''}`;
    if (seen.has(dedupeKey)) return;
    const type = entry.type;
    let category = 'diplomacy';
    let tags = [];
    let importance = 2;
    let breaking = false;
    let headline = '';
    let summary = '';
    let fullArticle = '';
    const countryIds = [entry.fromId, entry.toId].filter((id) => id && world.countries[id]);
    if (type === 'agreement-signed') {
      const agreementName = AGREEMENT_LABELS[entry.agreementType] || 'agreement';
      const infra = entry.agreementType === 'infrastructure';
      category = 'diplomacy';
      const economicTypes = ['trade', 'trade-partnership', 'economic-partnership', 'economic-cooperation', 'infrastructure'];
      tags = infra ? ['infrastructure', 'economy'] : (economicTypes.includes(entry.agreementType) ? ['economy', 'trade'] : (['research'].includes(entry.agreementType) ? ['science', 'politics'] : ['politics']));
      importance = entry.agreementType === 'peace' ? 5 : ['alliance', 'defense', 'mutual-assistance'].includes(entry.agreementType) ? 4 : infra ? 4 : 3;
      headline = infra && entry.projectName
        ? `${from} and ${to} sign infrastructure agreement for ${entry.projectName}`
        : `${from} and ${to} sign ${agreementName}`;
      summary = entry.projectName
        ? `A formal infrastructure agreement establishes the shared ${entry.projectName}, including agreed financial contributions and joint responsibilities.`
        : `${from} and ${to} have concluded a ${agreementName}, strengthening bilateral cooperation.`;
      fullArticle = `${from} and ${to} have signed a ${agreementName} in ${monthLabel(entryMonth)}. ${entry.projectName ? `The agreement provides the diplomatic framework for the shared ${entry.projectName}, setting out participating governments, cost-sharing and joint delivery. The project will now proceed through feasibility, approval and construction, and its benefits depend on continued cooperation between the partners.` : `The agreement is now active in the simulation and is expected to improve bilateral relations and cooperation.`}${Number.isFinite(entry.score) ? ` Diplomatic score at signature: ${round1(entry.score)}.` : ''}`;
    } else if (type === 'agreement-proposed') {
      const agreementName = AGREEMENT_LABELS[entry.agreementType] || 'agreement';
      category = 'diplomacy';
      tags = ['politics', ...(entry.agreementType === 'trade' || entry.agreementType === 'economic-partnership' || entry.agreementType === 'economic-cooperation' || entry.agreementType === 'infrastructure' ? ['economy'] : [])];
      importance = 2;
      headline = `${from} proposes ${agreementName} to ${to}`;
      summary = `${from} has opened formal negotiations with ${to} on a ${agreementName}.`;
      fullArticle = `${from} has proposed a ${agreementName} to ${to}. The proposal sets out participating governments, objectives, duration and commitments, and is now subject to negotiation and approval by both parties.${Number.isFinite(entry.score) ? ` Initial diplomatic assessment: ${round1(entry.score)}.` : ''}`;
    } else if (type === 'agreement-countered') {
      const agreementName = AGREEMENT_LABELS[entry.agreementType] || 'agreement';
      category = 'diplomacy';
      tags = ['politics'];
      importance = 1;
      headline = `${from} sends counter-proposal to ${to} on ${agreementName}`;
      summary = `${from} proposed revised terms in negotiations with ${to} over a ${agreementName}.`;
      fullArticle = `${from} has sent a counter-proposal to ${to} in talks on a ${agreementName}. The negotiations remain open and no agreement becomes active until both governments accept the final terms.`;
    } else if (type === 'agreement-withdrawn') {
      const agreementName = AGREEMENT_LABELS[entry.agreementType] || 'agreement';
      category = 'diplomacy';
      tags = ['politics'];
      importance = 2;
      headline = `${from} withdraws ${agreementName} proposal to ${to}`;
      summary = `${from} ended negotiations with ${to} over a ${agreementName}.`;
      fullArticle = `${from} has withdrawn its ${agreementName} proposal to ${to}, closing the current negotiation. Future talks would require a new proposal.`;
    } else if (type === 'agreement-expired') {
      const agreementName = AGREEMENT_LABELS[entry.agreementType] || 'agreement';
      category = 'diplomacy';
      tags = ['politics'];
      importance = 2;
      headline = `${agreementName} between ${from} and ${to} expires`;
      summary = `The ${agreementName} between ${from} and ${to} reached the end of its agreed term.`;
      fullArticle = `The ${agreementName} between ${from} and ${to} has expired after reaching the end of its agreed duration. Any alliance or cooperation commitments tied to it lapse unless renewed by a new agreement.`;
    } else if (type === 'agreement-rejected') {
      const agreementName = AGREEMENT_LABELS[entry.agreementType] || 'agreement';
      category = 'diplomacy';
      tags = ['politics'];
      importance = 2;
      headline = `${to} declines ${from}'s ${agreementName} proposal`;
      summary = `${to} rejected a proposed ${agreementName}, citing insufficient mutual confidence.`;
      fullArticle = `${to} has declined a ${agreementName} proposed by ${from}. The proposal recorded a diplomatic score of ${Number.isFinite(entry.score) ? round1(entry.score) : 'insufficient'} against the required threshold. The rejection is a setback for bilateral relations and may delay further cooperation.`;
    } else if (type === 'summit-held') {
      category = 'diplomacy';
      tags = ['politics'];
      importance = 2;
      headline = `${from} and ${to} hold bilateral summit`;
      summary = `Leaders from ${from} and ${to} met to discuss bilateral relations and shared priorities.`;
      fullArticle = `${from} and ${to} have held a bilateral summit, recording a modest improvement in diplomatic relations. The summit is part of ongoing diplomacy between the two governments and may open the way to further agreements.`;
    } else if (type === 'embassy-opened') {
      category = 'diplomacy';
      tags = ['politics'];
      importance = 1;
      headline = `${from} opens embassy in ${to}`;
      summary = `A new embassy has been established between ${from} and ${to}, raising bilateral relations.`;
      fullArticle = `${from} has opened a diplomatic mission in ${to} as the two countries deepen formal contacts. Embassies support ongoing diplomatic representation and modestly improve relations over time.`;
    } else if (type === 'aid-received') {
      category = 'economy';
      tags = ['diplomacy', 'social'];
      importance = 2;
      headline = `${from} sends ${compactUsd(entry.amountUsd)} in aid to ${to}`;
      summary = `${to} received financial assistance from ${from} to support crisis response.`;
      fullArticle = `${from} has provided ${compactUsd(entry.amountUsd)} in foreign aid to ${to}. The transfer is recorded in the national budget and diplomatic ledger and raises goodwill between the two governments.`;
    } else if (type === 'sanctions-imposed') {
      category = 'diplomacy';
      tags = ['economy', 'conflict'];
      importance = 4;
      breaking = true;
      headline = `${from} imposes sanctions on ${to}`;
      summary = `${from} has imposed trade restrictions on ${to}, sharply reducing bilateral relations.`;
      fullArticle = `${from} has imposed sanctions on ${to}, including a 20% trade restriction and a diplomatic relations penalty. Sanctions reduce trade flows between the two countries and pressure the bilateral relationship.`;
    } else if (type === 'sanctions-lifted') {
      category = 'diplomacy';
      tags = ['economy'];
      importance = 3;
      headline = `${from} lifts sanctions on ${to}`;
      summary = `${from} has lifted trade restrictions on ${to}, easing economic and diplomatic pressure.`;
      fullArticle = `${from} has lifted its sanctions on ${to}. Trade restrictions are removed and relations can begin to recover through ordinary diplomacy.`;
    } else if (type === 'organization-founded') {
      category = 'diplomacy';
      tags = ['politics'];
      importance = 3;
      headline = `${from} founds ${entry.organizationName || 'an international organisation'}`;
      summary = `${from} has established a new international organisation and invited partners to join.`;
      fullArticle = `${from} has founded ${entry.organizationName || 'a new international organisation'}. The organisation is recorded in the diplomatic system and can invite other countries to become members.`;
    } else if (type === 'organization-joined' || type === 'organization-invitation-declined') {
      const joined = type === 'organization-joined';
      category = 'diplomacy';
      tags = ['politics'];
      importance = 2;
      headline = joined ? `${to} joins ${entry.organizationName || 'international organisation'}` : `${to} declines invitation to ${entry.organizationName || 'international organisation'}`;
      summary = joined ? `${to} accepted ${from}'s invitation to join ${entry.organizationName || 'the organisation'}.` : `${to} turned down ${from}'s invitation to join ${entry.organizationName || 'the organisation'}.`;
      fullArticle = joined ? `${to} has joined ${entry.organizationName || 'the international organisation'} following an invitation from ${from}. Membership expands diplomatic ties among members and slightly improves relations.` : `${to} has declined an invitation from ${from} to join ${entry.organizationName || 'the organisation'}.`;
    } else {
      return;
    }
    addArticle(world, news, seen, month, {
      key: dedupeKey,
      month: entryMonth,
      category,
      tags,
      importance,
      breaking: breaking || importance >= 4,
      headline,
      summary,
      fullArticle,
      countryIds,
      primaryCountryId: entry.fromId,
      relatedCountryIds: countryIds,
      eventRef: { type: `diplomacy-${type}`, id: entry.id || `${pairKey}:${entryMonth}`, label: `${from}${to ? ` ↔ ${to}` : ''} · ${type}` },
      sourceType: 'diplomacy',
      sourceId: entry.id || null,
      relatedProjectIds: entry.projectId ? [entry.projectId] : [],
      relatedAgreementId: entry.agreementId || null,
      consequences: [infraOrRelation(entry), type === 'sanctions-imposed' ? 'Trade restricted · relations reduced' : null, type === 'agreement-signed' ? 'Diplomatic relations improved' : null].filter(Boolean)
    });
  });
}

function infraOrRelation(entry) {
  if (entry.agreementType === 'infrastructure') return 'Diplomatic relations improved';
  if (['trade', 'trade-partnership', 'economic-partnership', 'economic-cooperation'].includes(entry.agreementType)) return 'Trade and economic cooperation strengthened';
  if (['alliance', 'defense', 'mutual-assistance'].includes(entry.agreementType)) return 'Alliance commitments active';
  if (entry.agreementType === 'peace') return 'Hostilities ended · relations improved';
  if (entry.agreementType) return 'Diplomatic cooperation framework';
  if (entry.type === 'aid-received') return `${compactUsd(entry.amountUsd)} transferred`;
  return '';
}

function scanGovernments(world, news, seen, month) {
  const countries = Object.values(world.countries).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  for (const country of countries) {
    const government = country.government;
    if (!government) continue;
    const history = Array.isArray(government.history) ? government.history : [];
    const start = Math.max(0, history.length - 60);
    for (let index = start; index < history.length; index += 1) {
      const entry = history[index];
      if (!entry || !entry.type) continue;
      const entryMonth = entry.date ? String(entry.date).slice(0, 7) : (entry.month || month);
      const key = `gov:${country.id}:${index}:${entry.type}:${entry.date || entry.month || ''}`;
      if (seen.has(key)) continue;
      if (entry.type === 'election-held') {
        const electionType = entry.electionType || 'legislative';
        const office = entry.office || (electionType === 'presidential' ? 'President' : 'Parliament');
        const isPresidential = electionType === 'presidential';
        const isLegislative = electionType === 'legislative';
        const typeLabel = isPresidential ? 'presidential election' : (isLegislative ? 'parliamentary election' : `${electionType} election`);
        const results = (entry.results || []).map((result) => {
          const party = government.parties?.find((item) => item.id === result.partyId);
          return {
            name: party?.name || result.partyId,
            leader: result.candidate || party?.leader || 'its candidate',
            votePct: result.votePct,
            seats: result.seats
          };
        }).sort((a, b) => (isLegislative ? (b.seats || 0) - (a.seats || 0) || b.votePct - a.votePct : b.votePct - a.votePct));
        const winner = results[0] || { name: 'the winning party', leader: entry.winnerCandidate || government.leader || 'the new leader', votePct: 0, seats: 0 };
        const coalitionNames = (entry.coalitionPartyIds || government.coalitionPartyIds || [])
          .map((id) => government.parties?.find((item) => item.id === id)?.name)
          .filter(Boolean);
        const cabinetCount = government.cabinetHistory?.find((item) => item.electionId === entry.electionId || item.formedMonth === entryMonth)?.ministerCount;
        const seatText = isLegislative && Number.isFinite(entry.totalSeats) && entry.totalSeats > 0
          ? ` ${winner.name} won ${winner.seats || 0} of ${entry.totalSeats} seats${entry.seatsModeled ? ' in the modeled chamber projection' : ''}.`
          : '';
        const turnoutText = Number.isFinite(entry.turnoutPct) ? ` Turnout was estimated at ${round1(entry.turnoutPct)}%.` : '';
        const systemText = entry.systemLabel || entry.system ? ` The contest followed the country's ${entry.systemLabel || entry.system} constitutional procedure.` : '';
        const coalitionText = coalitionNames.length ? ` The governing coalition is composed of ${coalitionNames.join(', ')}.` : '';
        const cabinetText = Number.isFinite(cabinetCount) ? ` A new cabinet of ${cabinetCount} portfolios has been appointed.` : '';
        addArticle(world, news, seen, month, {
          key,
          month: entryMonth,
          category: 'politics',
          tags: ['election', 'government'],
          importance: 4,
          breaking: true,
          headline: isPresidential
            ? `${winner.name} wins ${country.identity.name} presidential election`
            : `${winner.name} wins ${country.identity.name} ${isLegislative ? 'parliamentary' : electionType} election`,
          summary: isPresidential
            ? `${winner.leader} is set to become president of ${country.identity.name} after ${winner.name} won ${round1(winner.votePct)}% in the ${entry.early ? 'early ' : ''}${typeLabel}.`
            : `${winner.leader} is set to lead ${country.identity.name} after ${winner.name} won ${round1(winner.votePct)}% of the vote in the ${entry.early ? 'early ' : ''}${typeLabel}.`,
          fullArticle: `${country.identity.name} has held ${entry.early ? 'an early ' : 'a '}${typeLabel} for ${office}. ${winner.name}, represented by ${winner.leader}, finished first with ${round1(winner.votePct)}% of the vote.${seatText}${turnoutText}${results.length > 1 ? ` Full results: ${results.map((item) => `${item.name} ${round1(item.votePct)}%`).join(', ')}.` : ''}${systemText}${coalitionText}${cabinetText} The result has been recorded in the national government history${entry.leadershipChanged ? ', with the leadership transition reflected in the officeholder records' : ', with the incumbent officeholder remaining in place'}.`,
          countryIds: [country.id],
          primaryCountryId: country.id,
          eventRef: { type: 'election', id: `${country.id}:${electionType}:${entry.date || entryMonth}`, label: `${office} election in ${country.identity.name}` },
          sourceType: 'government',
          sourceId: country.id,
          consequences: isPresidential
            ? ['Head of state updated', 'Government formed according to the constitution', 'Diplomatic posture reviewed']
            : ['Parliament reconstituted', 'Coalition and cabinet formed', 'Approval and stability adjusted']
        });
      } else if (entry.type === 'reform-enacted') {
        const label = REFORM_LABELS[entry.reform] || entry.reform;
        addArticle(world, news, seen, month, {
          key,
          month: entryMonth,
          category: 'politics',
          tags: ['government', 'reform'],
          importance: 2,
          headline: `${country.identity.name} enacts ${label}`,
          summary: `The government has advanced its ${label} to ${Math.round(entry.progress || 0)}% progress.`,
          fullArticle: `${country.identity.name} has enacted a stage of its ${label}, bringing the programme to ${Math.round(entry.progress || 0)}%. The reform changes governance indicators tracked by the political simulation, including approval, stability and institutional quality.`,
          countryIds: [country.id],
          primaryCountryId: country.id,
          eventRef: { type: 'reform', id: `${country.id}:${entry.reform}:${entry.progress}`, label: `${label} (${Math.round(entry.progress || 0)}%)` },
          sourceType: 'government',
          sourceId: country.id,
          consequences: ['Governance indicators updated', 'Reform progress increased']
        });
      } else if (entry.type === 'party-founded') {
        const leaderText = entry.leader ? `, led by ${entry.leader}${entry.leaderModeled ? ' (modeled party leader)' : ''},` : '';
        const reasonText = entry.reason ? ` The movement cites ${entry.reason.charAt(0).toLowerCase()}${entry.reason.slice(1)}.` : '';
        const supportText = Number.isFinite(entry.supportPct) ? ` Initial public support is estimated at ${round1(entry.supportPct)}% in the simulation.` : '';
        addArticle(world, news, seen, month, {
          key,
          month: entryMonth,
          category: 'politics',
          tags: ['party'],
          importance: Number.isFinite(entry.supportPct) ? 2 : 1,
          headline: `${entry.name || 'New political party'} founded in ${country.identity.name}`,
          summary: `${entry.name || 'A new party'} has been registered as a political party${leaderText} with${leaderText ? '' : ' a new'} platform on the simulation's left-right spectrum.${supportText}`,
          fullArticle: `${entry.name || 'A new political party'} has been founded in ${country.identity.name} and registered in the national party system.${entry.leader ? ` Its founding leader is ${entry.leader}${entry.leaderModeled ? ', a modeled party figure' : ''}.` : ''}${entry.abbreviation ? ` The party uses the abbreviation ${entry.abbreviation}.` : ''}${Number.isFinite(entry.ideologyPosition) ? ` Its initial platform sits at ${Math.round(entry.ideologyPosition)} on the -100 to +100 left-right axis.` : ''}${supportText}${reasonText} The party holds no parliamentary seats unless it wins them through the normal electoral process.`,
          countryIds: [country.id],
          primaryCountryId: country.id,
          eventRef: { type: 'party-founded', id: `${country.id}:${entry.partyId || index}`, label: entry.name || 'New party' },
          sourceType: 'government',
          sourceId: country.id,
          consequences: ['New party registered', 'Public support drawn from the existing party system', 'No automatic parliamentary seats']
        });
      } else if (entry.type === 'party-split') {
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['party', 'split'], importance: 3,
          headline: `${entry.newPartyName || 'Breakaway party'} splits from ${entry.partyName} in ${country.identity.name}`,
          summary: `${entry.factionName || 'A dissident faction'} has left ${entry.partyName}, taking an estimated ${round1(entry.supportSharePct || 0)}% of its support to form ${entry.newPartyName || 'a new party'}.`,
          fullArticle: `${entry.partyName} has split after an internal dispute. The breakaway group, identified in the simulation as ${entry.factionName || 'a dissident faction'}, has founded ${entry.newPartyName || 'a new party'}${entry.leader ? ` under ${entry.leader}${entry.leaderModeled ? ' (modeled)' : ''}` : ''}. The new party begins with an estimated ${round1(entry.newPartySupportPct || 0)}% public support and no parliamentary seats until an election. Reason recorded: ${entry.reason || 'internal leadership and policy disagreements'}.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'party-split', id: `${country.id}:${entry.newPartyId || index}`, label: `Split in ${entry.partyName}` },
          sourceType: 'government', sourceId: country.id, consequences: ['Party system fragmented', 'Parent party support and unity reduced', 'New party unrepresented until election']
        });
      } else if (entry.type === 'party-merged') {
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['party', 'merger'], importance: 2,
          headline: `${(entry.mergedPartyNames || []).join(' and ')} merge into ${entry.survivorName} in ${country.identity.name}`,
          summary: `${(entry.mergedPartyNames || []).join(', ')} have merged with ${entry.survivorName}, creating a combined party with an estimated ${round1(entry.supportPct || 0)}% support.`,
          fullArticle: `The parties ${[...(entry.mergedPartyNames || []), entry.survivorName].filter(Boolean).join(', ')} have merged under the ${entry.survivorName} name in ${country.identity.name}. The merged organisation inherits the combined support, membership and parliamentary seats of its components; the simulation estimates combined support at ${round1(entry.supportPct || 0)}% and ${entry.totalSeats || 0} seats. Reason: ${entry.reason || 'consolidating allied support'}.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'party-merged', id: `${country.id}:${entry.survivorId || index}`, label: `Merger into ${entry.survivorName}` },
          sourceType: 'government', sourceId: country.id, consequences: ['Party system consolidated', 'Combined support and seats transferred to survivor']
        });
      } else if (entry.type === 'party-leadership-change') {
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['party', 'leadership'], importance: entry.governmentChanged ? 3 : 2,
          headline: `${entry.newLeader || 'New leader'} elected leader of ${entry.partyName} in ${country.identity.name}`,
          summary: `${entry.newLeader || 'A new leader'} succeeds ${entry.previousLeader || 'the previous leader'} as leader of ${entry.partyName}${entry.governmentChanged ? ', changing the head of government' : ''}.`,
          fullArticle: `${entry.partyName} has chosen ${entry.newLeader || 'a new leader'}${entry.newLeaderModeled ? ' in a modeled leadership contest' : ''}, succeeding ${entry.previousLeader || 'the previous leader'}. Reason recorded: ${entry.reason || 'party leadership contest'}.${entry.governmentChanged ? ' Because the party leads the government under the parliamentary confidence procedure, the head of government office has also changed.' : ' The party leadership changed while the separate executive officeholder remains in place.'}`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'party-leadership-change', id: `${country.id}:${entry.partyId || index}:${entryMonth}`, label: `Leadership change in ${entry.partyName}` },
          sourceType: 'government', sourceId: country.id, consequences: entry.governmentChanged ? ['Party leadership changed', 'Head of government updated'] : ['Party leadership changed']
        });
      } else if (entry.type === 'party-platform-change') {
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['party', 'platform'], importance: 2,
          headline: `${entry.partyName} shifts platform in ${country.identity.name}`,
          summary: `${entry.partyName} has moved its platform from ${Math.round(entry.previousPosition || 0)} to ${Math.round(entry.newPosition || 0)} on the left-right axis.`,
          fullArticle: `${entry.partyName} has adopted a revised platform after a party conference. Its position moved from ${Math.round(entry.previousPosition || 0)} to ${Math.round(entry.newPosition || 0)} on the -100 to +100 left-right spectrum, now described as ${entry.newLabel || 'a revised programme'}. The change updates its policy platform, promises, voter appeal and internal unity. Reason: ${entry.reason || 'party congress'}.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'party-platform-change', id: `${country.id}:${entry.partyId || index}:${entryMonth}`, label: `Platform change in ${entry.partyName}` },
          sourceType: 'government', sourceId: country.id, consequences: ['Party platform and election promises revised', 'Support and unity adjusted']
        });
      } else if (entry.type === 'faction-expelled') {
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['party', 'discipline'], importance: 2,
          headline: `${entry.factionName || 'Faction'} expelled from ${entry.partyName} in ${country.identity.name}`,
          summary: `${entry.partyName} has expelled the ${entry.factionName || 'dissident faction'}, reducing its estimated support by ${round1(entry.supportLossPct || 0)} points.`,
          fullArticle: `${entry.partyName} has expelled the internal faction known as ${entry.factionName || 'a dissident group'}. The simulation estimates a ${round1(entry.supportLossPct || 0)} percentage-point support loss as activists and voters associated with the faction leave. Reason recorded: ${entry.reason || 'internal disciplinary dispute'}.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'faction-expelled', id: `${country.id}:${entry.partyId || index}:${entryMonth}`, label: `Faction expelled from ${entry.partyName}` },
          sourceType: 'government', sourceId: country.id, consequences: ['Party unity and support changed', 'Expelled faction recorded as a movement']
        });
      } else if (entry.type === 'party-dissolved') {
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['party', 'dissolution'], importance: 2,
          headline: `${entry.partyName} dissolves in ${country.identity.name}`,
          summary: `${entry.partyName} has dissolved after recorded support fell to ${round1(entry.previousSupportPct || 0)}%.`,
          fullArticle: `${entry.partyName} has been dissolved in ${country.identity.name}. Before dissolution it held an estimated ${round1(entry.previousSupportPct || 0)}% support and ${entry.previousSeats || 0} seats; its remaining support has been redistributed among active parties in the simulation. Reason: ${entry.reason || 'loss of organisational capacity and electoral relevance'}.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'party-dissolved', id: `${country.id}:${entry.partyId || index}:${entryMonth}`, label: `${entry.partyName} dissolved` },
          sourceType: 'government', sourceId: country.id, consequences: ['Party removed from active competition', 'Support redistributed among remaining parties']
        });
      } else if (entry.type === 'electoral-alliance') {
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['party', 'election', 'alliance'], importance: 2,
          headline: `${(entry.partyNames || []).join(' and ')} form electoral alliance in ${country.identity.name}`,
          summary: `${(entry.partyNames || []).join(', ')} will coordinate under an electoral alliance for the next election.`,
          fullArticle: `The parties ${(entry.partyNames || []).join(', ')} have formed the ${entry.allianceName || 'electoral alliance'} in ${country.identity.name}. Purpose recorded: ${entry.purpose || 'coordinate candidates and support in the next election'}. The simulation applies a modest polling boost of ${round1(entry.supportBonus || 0)} points per member party while they remain allied.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'electoral-alliance', id: `${country.id}:${entry.allianceId || index}`, label: entry.allianceName || 'Electoral alliance' },
          sourceType: 'government', sourceId: country.id, consequences: ['Electoral cooperation agreement active', 'Combined support and seat coordination tracked']
        });
      } else if (entry.type === 'parliamentary-vote') {
        const voteTitle = entry.title || 'Legislative proposal';
        const voteResult = entry.passed ? 'passed' : 'rejected';
        const partyList = (names) => (names && names.length ? names.join(', ') : 'none');
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['parliament', 'legislation', 'vote'], importance: entry.passed ? 2 : 3,
          headline: `${country.identity.name} parliament ${voteResult} "${voteTitle}"`,
          summary: `The chamber voted ${entry.yesSeats ?? entry.yesVotes ?? 0}-${entry.noSeats ?? entry.noVotes ?? 0} (${round1(entry.supportPct || 0)}% support); the bill ${voteResult}.`,
          fullArticle: `${country.identity.name}'s ${government.parliament?.name || 'parliament'} has ${voteResult} "${voteTitle}" by ${entry.yesSeats ?? entry.yesVotes ?? 0} seats to ${entry.noSeats ?? entry.noVotes ?? 0}, with ${entry.abstainSeats ?? 0} abstentions in a chamber of ${entry.totalSeats || 0}. Responsible department: ${entry.department || 'government'}${entry.responsibleMinister ? ` (${entry.responsibleMinister})` : ''}. Sponsor: ${entry.sponsorPartyName || 'government'}. Political explanation: ${entry.explanation || 'submitted under the national legislative procedure'}. Financial impact: ${entry.financialImpact?.summary || entry.financialImpact?.budgetEffect || 'recorded in the simulation fiscal model'}. Supporting parties: ${partyList(entry.supportingParties)}. Opposing parties: ${partyList(entry.opposingParties)}. Expected consequences: ${(entry.expectedConsequences || []).join('; ')}.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'parliamentary-vote', id: `${country.id}:${entry.voteId || entry.billId || index}`, label: `Parliamentary vote: ${voteTitle}` },
          sourceType: 'government', sourceId: country.id,
          consequences: [entry.passed ? 'Bill enacted and recorded in national law' : 'Bill rejected', `Vote ${voteResult} ${entry.yesSeats ?? 0}-${entry.noSeats ?? 0}`, ...(entry.expectedConsequences || []).slice(0, 2)]
        });
      } else if (entry.type === 'government-defeat') {
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['parliament', 'government', 'defeat'], importance: 3, breaking: true,
          headline: `${country.identity.name} government defeated in parliament over "${entry.title || 'bill'}"`,
          summary: `${entry.sponsorPartyName || 'The governing party'} lost the vote ${entry.noSeats ?? 0}-${entry.yesSeats ?? 0}, with the chamber rejecting "${entry.title || 'the proposal'}".`,
          fullArticle: `${country.identity.name}'s government has been defeated in parliament on "${entry.title || 'a government bill'}". The vote was ${entry.yesSeats ?? 0} in favour and ${entry.noSeats ?? 0} against in a chamber of ${entry.totalSeats || 0}, so the proposal was rejected. The simulation records a reduction in government approval and stability; the executive must negotiate, amend the proposal or build a new majority.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'government-defeat', id: `${country.id}:${entry.voteId || entry.billId || index}`, label: `Government defeat on ${entry.title || 'bill'}` },
          sourceType: 'government', sourceId: country.id, consequences: ['Government approval and stability reduced', 'Bill rejected', 'Renegotiation or amendment required']
        });
      } else if (entry.type === 'coalition-formed') {
        const names = entry.coalitionPartyNames || (entry.coalitionPartyIds || []).map((id) => government.parties?.find((party) => String(party.id) === String(id))?.name || id);
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['coalition', 'government', 'parliament'], importance: 3,
          headline: `${names.join(' + ') || 'Coalition'} forms government in ${country.identity.name}`,
          summary: `${names.join(', ')} have agreed a governing coalition with ${entry.coalitionSeats ?? 0} of ${entry.totalSeats ?? 0} seats.`,
          fullArticle: `${country.identity.name} has formed a new governing coalition of ${names.join(', ') || 'parliamentary parties'}. The agreement was reached after ${entry.rounds || 0} negotiation rounds and commands ${entry.coalitionSeats ?? 0} seats against a majority threshold of ${entry.majorityThreshold ?? 0} in a chamber of ${entry.totalSeats ?? 0}. Baseline coalition confidence is estimated at ${Math.round(entry.baselineConfidence || entry.confidenceScore || 0)}/100. Policy commitments recorded: ${(entry.policyCommitments || []).filter(Boolean).join('; ') || 'shared programme agreed in negotiations'}. Portfolio allocation: ${(entry.portfolioAllocation || []).map((item) => `${item.ministryId || item.ministry} (${item.partyName || item.partyId})`).join(', ') || 'allocated between coalition partners'}.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'coalition-formed', id: `${country.id}:${entry.coalitionId || entry.agreementId || index}`, label: `Coalition formed: ${names.join(' + ')}` },
          sourceType: 'government', sourceId: country.id, consequences: ['Government formed', 'Ministerial portfolios allocated', 'Coalition agreement recorded']
        });
      } else if (entry.type === 'coalition-collapsed') {
        const names = entry.coalitionPartyNames || (entry.coalitionPartyIds || []).map((id) => government.parties?.find((party) => String(party.id) === String(id))?.name || id);
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['coalition', 'government', 'crisis'], importance: 4, breaking: true,
          headline: `Coalition collapses in ${country.identity.name}`,
          summary: `${names.join(', ') || 'The governing coalition'} has broken up: ${entry.reason || 'the partners withdrew support'}.`,
          fullArticle: `${country.identity.name}'s governing coalition of ${names.join(', ') || 'parliamentary parties'} has collapsed. Recorded reason: ${entry.reason || 'policy disagreements and loss of confidence between partners'}. The simulation tracks any subsequent renegotiation, alternative majority or early election according to the country's constitutional procedure.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'coalition-collapsed', id: `${country.id}:${entry.coalitionId || index}`, label: 'Governing coalition collapsed' },
          sourceType: 'government', sourceId: country.id, consequences: ['Coalition agreement terminated', 'Government stability and confidence reduced', 'Renegotiation or early election may follow']
        });
      } else if (entry.type === 'no-confidence-vote') {
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['parliament', 'confidence', 'crisis'], importance: entry.passed ? 5 : 3, breaking: true,
          headline: entry.passed
            ? `${country.identity.name} government loses no-confidence vote`
            : `${country.identity.name} government survives no-confidence vote`,
          summary: `${entry.initiatorPartyName || 'The opposition'} moved a motion against ${entry.targetLeader || government.leader || 'the head of government'}; the vote was ${entry.yesSeats ?? 0}-${entry.noSeats ?? 0}.`,
          fullArticle: `${entry.initiatorPartyName || 'An opposition party'} filed a motion of no confidence in ${entry.targetLeader || government.leader || 'the head of government'} of ${country.identity.name}. The chamber voted ${entry.yesSeats ?? 0} in favour and ${entry.noSeats ?? 0} against, with ${entry.abstainSeats ?? 0} abstentions out of ${entry.totalSeats ?? 0} seats. ${entry.passed ? 'The government has lost confidence and must resign or face an early election under the simulation\'s constitutional procedure.' : 'The government survived the motion and the simulation records a confidence boost for the governing coalition.'} Reason recorded: ${entry.reason || 'government record and policy disagreements'}.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'no-confidence-vote', id: `${country.id}:${entry.voteId || index}`, label: 'No-confidence vote' },
          sourceType: 'government', sourceId: country.id, consequences: entry.passed ? ['Government lost confidence', 'Resignation or early election procedure triggered'] : ['Government survived confidence vote', 'Opposition motion defeated']
        });
      } else if (entry.type === 'confidence-vote' || entry.type === 'confidence-vote-survived') {
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['parliament', 'confidence'], importance: 3,
          headline: `${country.identity.name} government survives confidence vote`,
          summary: `${entry.initiatorPartyName || 'The opposition'} motion failed ${entry.noSeats ?? 0}-${entry.yesSeats ?? 0}.`,
          fullArticle: `${country.identity.name}'s government has survived a parliamentary confidence vote moved by ${entry.initiatorPartyName || 'the opposition'} against ${entry.targetLeader || government.leader || 'the head of government'}. The motion received ${entry.yesSeats ?? 0} votes in favour and ${entry.noSeats ?? 0} against in a chamber of ${entry.totalSeats ?? 0}.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'confidence-vote', id: `${country.id}:${entry.voteId || index}`, label: 'Confidence vote survived' },
          sourceType: 'government', sourceId: country.id, consequences: ['Government survived confidence vote', 'Coalition confidence strengthened']
        });
      } else if (entry.type === 'government-resigned') {
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['government', 'resignation', 'crisis'], importance: 4, breaking: true,
          headline: `${country.identity.name} government resigns after losing confidence`,
          summary: `${entry.previousLeader || 'The head of government'} has resigned after the no-confidence vote passed.`,
          fullArticle: `${entry.previousLeader || 'The head of government'} of ${country.identity.name} has resigned after losing a parliamentary confidence vote. The recorded reason is: ${entry.reason || 'loss of confidence'}. The simulation will record an alternative majority or early election where the constitution permits.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'government-resigned', id: `${country.id}:${entry.voteId || index}`, label: 'Government resignation' },
          sourceType: 'government', sourceId: country.id, consequences: ['Government resigned', 'Successor formation or early election pending']
        });
      } else if (entry.type === 'early-election-called') {
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['election', 'government'], importance: 3, breaking: true,
          headline: `${country.identity.name} calls early election`,
          summary: `An early election has been called after ${entry.reason || 'a political crisis'}.`,
          fullArticle: `${country.identity.name} has called an early election following ${entry.reason || 'a political crisis'}. The election has been scheduled through the simulation's existing election procedure.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: 'early-election-called', id: `${country.id}:${entryMonth}:${index}`, label: 'Early election called' },
          sourceType: 'government', sourceId: country.id, consequences: ['Parliamentary election scheduled']
        });
      } else if (['opposition-support', 'opposition-criticism', 'parliamentary-question', 'opposition-investigation', 'parliamentary-debate', 'opposition-alternative', 'amendment-demand', 'opposition-demonstration', 'constitutional-challenge'].includes(entry.type)) {
        const meta = {
          'opposition-support': { action: 'backs', label: 'Opposition support', importance: 2 },
          'opposition-criticism': { action: 'criticises', label: 'Opposition criticism', importance: 2 },
          'parliamentary-question': { action: 'questions', label: 'Parliamentary question', importance: 2 },
          'opposition-investigation': { action: 'demands investigation into', label: 'Opposition investigation demand', importance: 3 },
          'parliamentary-debate': { action: 'requests debate on', label: 'Parliamentary debate request', importance: 2 },
          'opposition-alternative': { action: 'proposes alternative on', label: 'Alternative legislation', importance: 3 },
          'amendment-demand': { action: 'demands amendments to', label: 'Amendment demand', importance: 2 },
          'opposition-demonstration': { action: 'organises peaceful demonstration over', label: 'Peaceful demonstration', importance: 2 },
          'constitutional-challenge': { action: 'files legal challenge against', label: 'Constitutional challenge', importance: 3 }
        }[entry.type];
        const statement = entry.statement || `${entry.partyName || 'An opposition party'} has taken action on ${entry.target || entry.issue || 'government policy'}.`;
        addArticle(world, news, seen, month, {
          key, month: entryMonth, category: 'politics', tags: ['opposition', 'parliament', entry.tone === 'support' ? 'support' : 'scrutiny'], importance: meta.importance,
          headline: `${entry.partyName || 'Opposition'} ${meta.action} ${entry.target || entry.issue || 'government policy'} in ${country.identity.name}`,
          summary: statement,
          fullArticle: `${statement} The action was recorded by the simulation from ${entry.partyName || 'the opposition party'}'s assessment of the government's record, ideology, manifesto and current political circumstances. ${entry.type === 'constitutional-challenge' ? 'This is recorded as a legal filing; the simulation does not assert a court ruling.' : ''} Source: ${entry.source || 'AI opposition monitoring'}.`,
          countryIds: [country.id], primaryCountryId: country.id,
          eventRef: { type: entry.type, id: `${country.id}:${entry.actionId || index}`, label: `${meta.label}: ${entry.target || entry.issue || 'government policy'}` },
          sourceType: 'government', sourceId: country.id,
          consequences: [entry.type === 'opposition-support' ? 'Government receives qualified opposition support' : 'Government placed under parliamentary scrutiny', 'Opposition activity recorded']
        });
      }
    }
    const snapshot = news.governmentSnapshots[country.id];
    const currentLeader = government.leader || null;
    const currentRegime = government.regimeClassification || government.type || null;
    if (snapshot && ((snapshot.leader && currentLeader && snapshot.leader !== currentLeader) || (snapshot.regime && currentRegime && snapshot.regime !== currentRegime))) {
      const leaderChanged = snapshot.leader && currentLeader && snapshot.leader !== currentLeader;
      addArticle(world, news, seen, month, {
        key: `gov-change:${country.id}:${month}:${currentLeader || currentRegime}`,
        month,
        category: 'politics',
        tags: ['government', 'leadership'],
        importance: leaderChanged ? 4 : 3,
        breaking: leaderChanged,
        headline: leaderChanged ? `${currentLeader} takes office as leader of ${country.identity.name}` : `${country.identity.name} undergoes a change of government system`,
        summary: leaderChanged ? `${currentLeader} succeeds ${snapshot.leader} as government leader of ${country.identity.name}.` : `${country.identity.name}'s regime classification changed from ${snapshot.regime} to ${currentRegime}.`,
        fullArticle: leaderChanged
          ? `${currentLeader} has become government leader of ${country.identity.name}, succeeding ${snapshot.leader}. The change is recorded in the national simulation and may be followed by adjustments to policy priorities, approval and diplomatic posture.`
          : `${country.identity.name} has changed its regime classification from ${snapshot.regime} to ${currentRegime}, according to the political simulation.`,
        countryIds: [country.id],
        primaryCountryId: country.id,
        eventRef: { type: 'government-change', id: `${country.id}:${currentLeader || currentRegime}:${month}`, label: `Leadership/regime change in ${country.identity.name}` },
        sourceType: 'government',
        sourceId: country.id,
        consequences: ['Government leadership or system changed']
      });
    }
    news.governmentSnapshots[country.id] = { leader: currentLeader, regime: currentRegime };
  }
}

function scanCrises(world, news, seen, month) {
  const crises = [...(world.crises || [])].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  for (const crisis of crises) {
    const country = world.countries[crisis.countryId];
    if (!country) continue;
    const event = (world.events || []).find((item) => item.id === crisis.eventId);
    const category = EVENT_CATEGORY_MAP[event?.type] || 'politics';
    if (crisis.status === 'pending') {
      addArticle(world, news, seen, month, {
        key: `crisis:${crisis.id}:opened`,
        month: crisis.createdMonth || month,
        category,
        tags: ['emergency'],
        importance: clamp((crisis.severity || 2) + 2, 3, 5),
        breaking: true,
        headline: `${country.identity.name} faces ${crisis.title}: response deadline ${monthLabel(crisis.deadlineMonth)}`,
        summary: `${crisis.description} The government has until ${monthLabel(crisis.deadlineMonth)} to choose a response.`,
        fullArticle: `${country.identity.name} is confronting ${crisis.title}. ${crisis.description} The crisis is rated severity ${crisis.severity || 1} out of 5. Available responses include ${(crisis.options || []).map((option) => option.label).join('; ')}. Failure to respond before ${monthLabel(crisis.deadlineMonth)} will escalate the crisis with additional economic, social or security consequences.`,
        countryIds: [country.id],
        primaryCountryId: country.id,
        eventRef: { type: crisis.eventId ? 'crisis' : 'crisis', id: crisis.id, label: `Crisis: ${crisis.title}` },
        sourceType: 'crisis',
        sourceId: crisis.id,
        consequences: [`Response deadline ${monthLabel(crisis.deadlineMonth)}`, `Severity ${crisis.severity || 1}/5`]
      });
    } else {
      const failed = crisis.status === 'failed' || crisis.status === 'escalated';
      const resolvedMonth = crisis.resolvedMonth || crisis.deadlineMonth || crisis.createdMonth;
      addArticle(world, news, seen, month, {
        key: `crisis:${crisis.id}:${crisis.status}`,
        month: resolvedMonth,
        category,
        tags: ['emergency', 'politics'],
        importance: failed ? 5 : 4,
        breaking: true,
        headline: failed
          ? `${crisis.title} escalates in ${country.identity.name} after failed response`
          : `${crisis.title} contained in ${country.identity.name}`,
        summary: crisis.outcome || `The crisis ended with status ${crisis.status}.`,
        fullArticle: `${country.identity.name}'s ${crisis.title} concluded in ${monthLabel(resolvedMonth)} with status: ${crisis.status}. ${crisis.outcome || ''}${crisis.responseLabel ? ` The government chose "${crisis.responseLabel}"${Number.isFinite(crisis.cost) ? ` at a fiscal cost of ${compactUsd(crisis.cost)}` : ''}.` : ''} Economic, stability and approval effects were applied directly to national indicators.`,
        countryIds: [country.id],
        primaryCountryId: country.id,
        eventRef: { type: 'crisis-response', id: crisis.id, label: `${crisis.title} — ${crisis.status}` },
        sourceType: 'crisis',
        sourceId: crisis.id,
        consequences: [crisis.outcome || `Crisis ${crisis.status}`, crisis.cost > 0 ? `Treasury cost ${compactUsd(crisis.cost)}` : null].filter(Boolean)
      });
    }
  }
}

function scanConflicts(world, news, seen, month) {
  for (const conflict of world.conflicts || []) {
    if (!Array.isArray(conflict.countryIds) || conflict.countryIds.length < 2) continue;
    const [a, b] = conflict.countryIds;
    if (!world.countries[a] || !world.countries[b]) continue;
    const names = `${countryName(world, a)} and ${countryName(world, b)}`;
    if (conflict.status === 'active') {
      addArticle(world, news, seen, month, {
        key: `conflict:${conflict.id}:active`,
        month: conflict.startMonth || conflict.month || month,
        category: 'conflict',
        tags: ['security', 'diplomacy'],
        importance: 5,
        breaking: true,
        headline: `Armed confrontation between ${names}`,
        summary: `${names} are in active conflict; escalation is estimated at ${Math.round(conflict.escalationPct || 0)}%.`,
        fullArticle: `An active armed conflict is recorded between ${names}. Escalation stands at ${Math.round(conflict.escalationPct || 0)}%. The conflict affects security readiness, economic confidence and regional stability. Sovereignty and map ownership remain unchanged unless a formal resolution records otherwise.`,
        countryIds: conflict.countryIds,
        primaryCountryId: a,
        relatedCountryIds: conflict.countryIds,
        eventRef: { type: 'conflict', id: conflict.id, label: `Conflict: ${names}` },
        sourceType: 'conflict',
        sourceId: conflict.id,
        consequences: ['Security threat elevated', 'Economic confidence weakened']
      });
    } else if (conflict.status === 'resolved') {
      addArticle(world, news, seen, month, {
        key: `conflict:${conflict.id}:resolved`,
        month: conflict.resolvedMonth || month,
        category: 'conflict',
        tags: ['diplomacy', 'peace'],
        importance: 4,
        breaking: true,
        headline: `Conflict between ${names} ends`,
        summary: `${names} have ended hostilities${conflict.outcome ? ` through ${conflict.outcome}` : ''}.`,
        fullArticle: `${names} have ended their armed conflict${conflict.outcome ? ` with outcome: ${conflict.outcome}` : ''}. Both countries enter post-conflict recovery, and security readiness will normalise as the crisis de-escalates.`,
        countryIds: conflict.countryIds,
        primaryCountryId: a,
        relatedCountryIds: conflict.countryIds,
        eventRef: { type: 'conflict-resolved', id: conflict.id, label: `Conflict ended: ${names}` },
        sourceType: 'conflict',
        sourceId: conflict.id,
        consequences: ['Hostilities ended', 'Post-conflict recovery begins']
      });
    }
  }
}

function scanEconomy(world, news, seen, month) {
  const candidates = [];
  for (const country of Object.values(world.countries)) {
    const economy = country.economy;
    if (!economy || !Number.isFinite(economy.gdp) || economy.gdp <= 0) continue;
    const growth = Number.isFinite(economy.growth) ? economy.growth : null;
    const inflation = Number.isFinite(economy.inflation) ? economy.inflation : null;
    const unemployment = Number.isFinite(economy.unemployment) ? economy.unemployment : null;
    const debt = Number.isFinite(economy.fiscal?.publicDebtSharePct) ? economy.fiscal.publicDebtSharePct : null;
    let kind = null;
    let severity = 0;
    if (growth != null && growth < -3) { kind = 'recession'; severity = 70 + Math.abs(growth); }
    else if (growth != null && growth > 6) { kind = 'expansion'; severity = 50 + growth; }
    else if (inflation != null && inflation > 20) { kind = 'inflation'; severity = 55 + inflation; }
    else if (unemployment != null && unemployment > 18) { kind = 'unemployment'; severity = 52 + unemployment; }
    else if (debt != null && debt > 120) { kind = 'debt'; severity = 48 + debt / 10; }
    if (kind) candidates.push({ country, kind, severity, growth, inflation, unemployment, debt });
  }
  candidates.sort((a, b) => b.severity - a.severity || String(a.country.id).localeCompare(String(b.country.id)));
  for (const candidate of candidates.slice(0, 12)) {
    const { country, kind, growth, inflation, unemployment, debt } = candidate;
    const name = country.identity.name;
    const data = {
      recession: {
        headline: `${name} slips into contraction as GDP growth falls to ${round1(growth)}%`,
        summary: `The national economy is contracting at ${round1(growth)}%, weighing on investment and government revenue.`,
        full: `${name}'s economy has entered contraction, with GDP growth recorded at ${round1(growth)}%. A shrinking economy tends to reduce investment and fiscal revenue while increasing pressure on the budget. The result is based on the live economic simulation and feeds directly into the country's modelled fiscal and political indicators.`,
        consequence: ['Investment and revenue pressure', 'Temporary economic contraction']
      },
      expansion: {
        headline: `${name} economy expands strongly with ${round1(growth)}% growth`,
        summary: `GDP growth has accelerated to ${round1(growth)}%, supporting employment and public finances.`,
        full: `${name} is experiencing strong economic expansion, with GDP growth at ${round1(growth)}%. Stronger output supports government revenue and employment, although the pace may moderate as the cycle matures.`,
        consequence: ['Stronger output and revenue', 'Temporary expansion phase']
      },
      inflation: {
        headline: `Inflation reaches ${round1(inflation)}% in ${name}`,
        summary: `Consumer prices are rising sharply, eroding household purchasing power and raising policy pressure.`,
        full: `${name} is recording inflation of ${round1(inflation)}%, well above the typical target range. High inflation raises the cost of living and can trigger public unrest and political pressure.`,
        consequence: ['Household purchasing power reduced', 'Potential social pressure']
      },
      unemployment: {
        headline: `Unemployment climbs to ${round1(unemployment)}% in ${name}`,
        summary: `Labor-market stress is rising as unemployment reaches ${round1(unemployment)}%.`,
        full: `${name} is experiencing elevated unemployment at ${round1(unemployment)}%. Weak labor demand increases pressure for welfare spending and can lower government approval.`,
        consequence: ['Labor-market stress', 'Pressure for social spending']
      },
      debt: {
        headline: `${name} public debt reaches ${round1(debt)}% of GDP`,
        summary: `Public debt has climbed to ${round1(debt)}% of GDP, narrowing the government's fiscal room.`,
        full: `${name}'s public debt now stands at ${round1(debt)}% of GDP. High debt increases borrowing costs and limits the capacity for new spending or development financing.`,
        consequence: ['Higher debt service burden', 'Constrained fiscal space']
      }
    }[kind];
    addArticle(world, news, seen, month, {
      key: `econ:${country.id}:${month}:${kind}`,
      month,
      category: 'economy',
      tags: ['economy', 'indicators', kind === 'recession' || kind === 'inflation' || kind === 'unemployment' ? 'problems' : 'achievement'],
      importance: kind === 'recession' || kind === 'inflation' ? 4 : 3,
      breaking: kind === 'recession' && growth < -5,
      headline: data.headline,
      summary: data.summary,
      fullArticle: data.full,
      countryIds: [country.id],
      primaryCountryId: country.id,
      eventRef: { type: 'economic-indicator', id: `${country.id}:${month}:${kind}`, label: `${kind} indicator: ${round1(kind === 'recession' || kind === 'expansion' ? growth : kind === 'inflation' ? inflation : kind === 'unemployment' ? unemployment : debt)}%` },
      sourceType: 'economy',
      sourceId: country.id,
      consequences: data.consequence
    });
  }
}

function scanInternalSecurity(world, news, seen, month) {
  const internal = world.internalSecurity;
  if (!internal) return;
  for (const alert of internal.alerts || []) {
    if (!alert || !world.countries[alert.countryId]) continue;
    if ((alert.severity || 0) < 4) continue;
    const createdMonth = alert.createdMonth || alert.month || month;
    const name = countryName(world, alert.countryId);
    addArticle(world, news, seen, month, {
      key: `security-alert:${alert.id}`,
      month: createdMonth,
      category: 'security',
      tags: ['public-safety', 'emergency'],
      importance: 4,
      breaking: true,
      headline: `${name} issues national security alert: ${alert.title || 'major incident'}`,
      summary: alert.summary || `A severity ${alert.severity}/5 national security alert has been issued in ${name}.`,
      fullArticle: `${name}'s security services have issued a national security alert: ${alert.title || 'major incident'}. ${alert.summary || ''} The alert is recorded by the internal security simulation and may require a government response.`,
      countryIds: [alert.countryId],
      primaryCountryId: alert.countryId,
      eventRef: { type: 'security-alert', id: alert.id, label: alert.title || 'National security alert' },
      sourceType: 'internal-security',
      sourceId: alert.id,
      consequences: ['Public safety risk elevated', 'Government response may be required']
    });
  }
}

/* ------------------------------------------------------------------ */
/* Monthly processing and archive API                                  */
/* ------------------------------------------------------------------ */

export function advanceWorldNewsMonth(world, month) {
  if (!world?.countries) return [];
  const news = ensureNewsState(world);
  if (news.lastProcessedMonth === month) return [];
  news.lastProcessedMonth = month;
  const before = news.articles.length;
  const seen = new Set(news.seenKeys);
  scanScenarioEvents(world, news, seen, month);
  scanProjects(world, news, seen, month);
  scanPrograms(world, news, seen, month);
  scanDiplomacy(world, news, seen, month);
  scanGovernments(world, news, seen, month);
  scanCrises(world, news, seen, month);
  scanConflicts(world, news, seen, month);
  scanEconomy(world, news, seen, month);
  scanInternalSecurity(world, news, seen, month);
  return news.articles.slice(before);
}

export function refreshNewsForMonth(world, month) {
  advanceWorldNewsMonth(world, month);
  return getGlobalNews(world);
}

export function getGlobalNews(world, options = {}) {
  const news = ensureNewsState(world);
  const limit = Number.isInteger(options.limit) ? options.limit : 60;
  let list = sortArticles(news.articles);
  if (options.category) list = list.filter((article) => article.category === options.category || article.tags?.includes(options.category));
  if (options.countryId) list = list.filter((article) => article.countryIds?.includes(String(options.countryId)) || article.relatedCountryIds?.includes(String(options.countryId)));
  if (options.region) list = list.filter((article) => article.region === options.region);
  if (options.minImportance) list = list.filter((article) => article.importance >= options.minImportance);
  return list.slice(0, limit);
}

export function getBreakingNews(world, limit = 8) {
  const news = ensureNewsState(world);
  return sortArticles(news.articles).filter((article) => article.breaking || article.importance >= 4).slice(0, limit);
}

export function getCountryNews(world, countryId, limit = 30) {
  const news = ensureNewsState(world);
  return sortArticles(news.articles).filter((article) => article.countryIds?.includes(String(countryId)) || article.relatedCountryIds?.includes(String(countryId))).slice(0, limit);
}

export function getRegionalNews(world, region, limit = 30) {
  const news = ensureNewsState(world);
  const list = sortArticles(news.articles);
  if (!region || region === 'all') return list.slice(0, limit);
  return list.filter((article) => article.region === region || article.countryIds?.some((id) => world.countries?.[id]?.identity?.region === region)).slice(0, limit);
}

export function getEconomicNews(world, limit = 40) {
  const news = ensureNewsState(world);
  return sortArticles(news.articles).filter((article) => article.category === 'economy' || article.tags?.includes('economy')).slice(0, limit);
}

export function getInfrastructureNews(world, limit = 40) {
  const news = ensureNewsState(world);
  return sortArticles(news.articles).filter((article) => article.category === 'infrastructure' || article.tags?.includes('infrastructure')).slice(0, limit);
}

export function getNewsArticle(world, articleId) {
  const news = ensureNewsState(world);
  return news.articles.find((article) => article.id === articleId) || null;
}

export function getNewsArchive(world) {
  const news = ensureNewsState(world);
  return sortArticles(news.articles);
}

export function getNewsCountries(world) {
  return Object.values(world?.countries || {}).map((country) => ({ id: String(country.id), name: country.identity?.name || String(country.id), region: country.identity?.region || 'Other' })).sort((a, b) => a.name.localeCompare(b.name));
}

export function getNewsRegions(world) {
  return [...new Set(Object.values(world?.countries || {}).map((country) => country.identity?.region).filter(Boolean))].sort();
}

/**
 * Historical timeline built from recorded simulation events and the persisted
 * newsroom archive. No fictional history is generated.
 */
export function getHistoricalTimeline(world, options = {}) {
  const limit = Number.isInteger(options.limit) ? options.limit : 120;
  const countryId = options.countryId ? String(options.countryId) : null;
  const category = options.category || null;
  const news = ensureNewsState(world);
  const entries = [];
  const coveredKeys = new Set();
  for (const article of sortArticles(news.articles)) {
    if (countryId && !article.countryIds?.includes(countryId) && !article.relatedCountryIds?.includes(countryId)) continue;
    if (category && article.category !== category && !article.tags?.includes(category)) continue;
    coveredKeys.add(article.eventRef?.id);
    entries.push({
      id: `timeline-${article.id}`,
      date: article.month,
      month: article.month,
      countryIds: article.countryIds,
      countries: article.countries,
      primaryCountryId: article.primaryCountryId,
      title: article.headline,
      description: article.summary,
      category: article.category,
      consequences: article.consequences,
      importance: article.importance,
      relatedDecisionIds: article.relatedDecisionIds || [],
      relatedProjectIds: article.relatedProjectIds || [],
      eventRef: article.eventRef,
      articleId: article.id
    });
  }
  // Decisions recorded by the decision centre are included even if no article was emitted.
  for (const record of [...(world.timeline || [])].reverse()) {
    if (!record || record.type !== 'decision') continue;
    if (countryId && String(record.countryId) !== countryId) continue;
    if (category && category !== 'politics' && category !== 'economy') continue;
    const key = `${record.countryId}:${record.date}:${record.title}`;
    if (coveredKeys.has(key)) continue;
    entries.push({
      id: `timeline-decision-${key}`,
      date: String(record.date || '').slice(0, 7),
      month: String(record.date || '').slice(0, 7),
      countryIds: record.countryId ? [String(record.countryId)] : [],
      countries: record.countryId ? [countryName(world, record.countryId)] : [],
      primaryCountryId: record.countryId || null,
      title: record.title || 'Government decision',
      description: record.description || 'A national decision was recorded.',
      category: 'politics',
      consequences: record.consequences && typeof record.consequences === 'object' ? Object.keys(record.consequences) : [],
      importance: 2,
      relatedDecisionIds: [record.id || key],
      relatedProjectIds: [],
      eventRef: { type: 'decision', id: record.id || key, label: record.title || 'Government decision' },
      articleId: null
    });
  }
  return entries.sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* Legacy exports kept for compatibility with older callers            */
/* ------------------------------------------------------------------ */

export function generateNewsItem(world, type, data, simulationMonth) {
  const news = ensureNewsState(world);
  const draft = {
    key: `legacy:${type}:${data?.id || data?.name || simulationMonth}:${hash32(JSON.stringify(data || {}))}`,
    month: simulationMonth,
    category: typeof type === 'string' ? type : 'world',
    importance: data?.severity >= 4 || data?.outcome === 'failure' || data?.outcome === 'failed' ? 4 : 2,
    headline: data?.headline || data?.name || `${type}`,
    summary: data?.summary || data?.body || `${type} update recorded by the simulation.`,
    fullArticle: data?.body || data?.summary || `${type} update recorded by the simulation.`,
    countryIds: data?.countryId ? [String(data.countryId)] : [],
    eventRef: { type: 'legacy', id: data?.id || `${type}:${simulationMonth}`, label: data?.name || type },
    sourceType: 'legacy'
  };
  const article = addArticle(world, news, new Set(news.seenKeys), simulationMonth, draft);
  return article || sortArticles(news.articles)[0] || null;
}

export function generateFromCrisis(crisis, world, simulationMonth) {
  advanceWorldNewsMonth(world, simulationMonth);
  return getGlobalNews(world, { limit: 50 }).find((article) => article.sourceType === 'crisis' && article.sourceId === crisis.id) || null;
}

export function generateFromEvent(event, world, simulationMonth) {
  advanceWorldNewsMonth(world, simulationMonth);
  return getGlobalNews(world, { limit: 100 }).find((article) => article.sourceId === event.id) || null;
}

export function generateFromElection(election, country, simulationMonth) {
  return { id: `election-${election?.id || simulationMonth}`, type: 'election-result', category: 'politics', month: simulationMonth, headline: election?.results?.winner ? `${election.results.winner} wins election in ${country?.identity?.name || country?.name || 'country'}` : `Election held in ${country?.identity?.name || country?.name || 'country'}`, body: election?.results ? `Turnout reached ${election.results.turnoutPercent ?? 0}%.` : 'Election result recorded.' };
}

export function generateFromBudget(budget, country, simulationMonth, fiscalHealth) {
  return { id: `budget-${country?.id || 'country'}-${simulationMonth}`, type: 'budget-update', category: 'economy', month: simulationMonth, headline: `${country?.identity?.name || country?.name || 'Country'} presents budget position`, body: `Fiscal balance recorded at ${budget?.monthlyBalance ?? 0}.`, fiscalHealth };
}

export function getNewsSummary(newsArray, limit = 5) {
  return [...(newsArray || [])].sort((a, b) => (b.importance || b.priority || 0) - (a.importance || a.priority || 0)).slice(0, limit);
}

export function resolveNewsItem(newsArray, newsId) {
  return (newsArray || []).find((item) => item.id === newsId) || null;
}

export function getNewsByCategory(newsArray, category, limit = 10) {
  return (newsArray || []).filter((item) => item.category === category || item.tags?.includes(category)).slice(0, limit);
}

export function getNewsHistory(newsArray, simulationMonth, limit = 10) {
  return (newsArray || []).filter((item) => String(item.month || '') <= String(simulationMonth || '9999')).slice(0, limit);
}

export function createNewsFeed(world, simulationMonth) {
  advanceWorldNewsMonth(world, simulationMonth);
  return getGlobalNews(world, { limit: 40 });
}
