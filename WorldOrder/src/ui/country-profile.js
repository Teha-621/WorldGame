/**
 * CountryProfile panel shown over the map when a country is selected.
 * All four tabs read directly from the live country model / world state.
 */

import { icon } from './icons.js?v=35';
import {
  esc, countryFlag, fmtCompactUsd, fmtCompactNum, fmtPct, fmtScore,
  relationTier, meterClass
} from './format.js?v=35';
import { calculateMonthlyBudget } from '../economy.js?v=15';
import { getDiplomaticStatus } from '../diplomacy.js?v=14';
import { getCountryBaselineForCountry, getDataRefreshStatus, baselinePartnersFor } from '../world-baseline.js?v=2';
import { getPoliticalPartiesOverview } from '../politics.js?v=19';
import { cohortBar, emptyBox, ledgerRow, noteLine, sectionBlock, statTile, tag } from './components.js?v=35';
import { agreementLabel, fmtSignedPct, formatDate } from './windows/helpers.js?v=38';

const PROFILE_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'politics', label: 'Politics' },
  { id: 'economy', label: 'Economy' },
  { id: 'society', label: 'Society' },
  { id: 'foreign', label: 'Foreign' }
];

export function createCountryProfile({ root, getContext, onAction }) {
  let visible = false;
  let countryId = null;
  let activeTab = 'overview';

  function averageRelations(country, models) {
    const relations = country?.diplomacy?.relations || {};
    let total = 0;
    let count = 0;
    for (const [otherId, value] of Object.entries(relations)) {
      if (String(otherId) === String(country.id)) continue;
      if (!models.has(String(otherId))) continue;
      if (!Number.isFinite(value)) continue;
      total += value;
      count += 1;
    }
    return count ? total / count : 0;
  }

  function overviewTab(ctx, country, isActive, activeCountry) {
    const gov = country.government || {};
    const pop = country.population || {};
    const eco = country.economy || {};
    const security = country.security || {};
    const stability = gov.stability;
    const approval = gov.approval;
    let relationScore;
    let relationLabel;
    if (isActive) {
      relationScore = averageRelations(country, ctx.models);
      relationLabel = `World average ${fmtScore(relationScore, 0)} · ${relationTier(relationScore).label}`;
    } else {
      relationScore = activeCountry?.diplomacy?.relations?.[country.id];
      const tier = relationTier(relationScore);
      relationLabel = `<span class="tag ${tier.cls}">${esc(tier.label)}</span> <span class="mono">${esc(fmtScore(relationScore, 0))}</span>`;
    }

    const baseline = getCountryBaselineForCountry(country);
    const hos = gov.headOfState?.name ? gov.headOfState : (baseline?.headOfState || gov.headOfState || null);
    const hog = gov.headOfGovernment?.name ? gov.headOfGovernment : (baseline?.headOfGovernment || gov.headOfGovernment || null);
    const leaderLine = (leader) => leader?.name
      ? `${esc(leader.title || '')}: <strong>${esc(leader.name)}</strong>${leader.since ? ` <span class="muted">since ${esc(String(leader.since).slice(0, 10))}</span>` : ''}${leader.confidence === 'low' || leader.confidence === 'simulated' || leader.leaderModeled || leader.modeledCandidate ? ` <span class="tag ${leader.confidence === 'low' ? 'warn' : 'gold'}">${leader.confidence === 'simulated' ? (leader.modeledCandidate ? 'elected in simulation · modeled candidate' : 'elected in simulation') : 'modeled'}</span>` : ''}`
      : '—';
    const sameLeader = hos?.name && hog?.name && hos.name === hog.name;
    const liveCalendar = Array.isArray(gov.electionCalendar) ? gov.electionCalendar : [];
    const liveNextRace = liveCalendar.find((race) => race.nextDate && race.nextDate === gov.nextElectionDate) || null;
    const nextElection = gov.nextElectionDate
      ? {
          nextDate: gov.nextElectionDate,
          type: gov.nextElectionType || liveNextRace?.type || 'election',
          office: liveNextRace?.office || (gov.nextElectionType === 'presidential' ? (hos?.title || 'President') : (gov.legislature || 'Legislature')),
          lastDate: liveNextRace?.lastDate || gov.lastElectionDate || null
        }
      : ((baseline && !baseline.competitive) ? null : (baseline?.nextElection || null));
    const electionLine = nextElection?.nextDate
      ? `${esc(nextElection.type || 'election')} · ${esc(nextElection.office || '')} · next ${esc(nextElection.nextDate)}${nextElection.lastDate ? ` · previous ${esc(String(nextElection.lastDate).slice(0, 10))}` : ''}`
      : ((baseline && !baseline.competitive) || gov.nextElectionType === 'none' ? 'No competitive national election scheduled under this constitutional system' : 'Not scheduled');
    const liveParties = (gov.parties && gov.parties.length) ? gov.parties : (baseline?.parties || []);
    const liveCoalitionIds = (gov.parties && gov.parties.length) ? (gov.coalitionPartyIds || []) : (baseline?.coalitionPartyIds || []);
    const coalitionNames = liveCoalitionIds
      .map((id) => liveParties.find((p) => p.id === id)?.name || id)
      .filter(Boolean);
    const governingLine = coalitionNames.length ? coalitionNames.join(' · ') : (baseline?.governingParty || gov.leaderParty || '—');
    const confidenceLabel = baseline ? `${baseline.confidence}${baseline.provenance?.verified ? ' · verified offices' : ' · modeled/estimated'}` : 'no baseline';
    const refresh = ctx.world ? getDataRefreshStatus(ctx.world) : null;
    const partyList = liveParties.slice(0, 5).map((party) => `${esc(party.name)}${Number.isFinite(party.supportPct) ? ` ${fmtPct(party.supportPct, 0)}` : ''}${party.modeled ? ' (modeled)' : ''}`).join(' · ');

    return `<div class="stack-md">
      <div class="grid-2">
        ${statTile({ label: 'Population', value: fmtCompactNum(pop.total), sub: `Growth ${fmtSignedPct(pop.growth, 2)}`, accent: 'blue' })}
        ${statTile({ label: 'GDP', value: fmtCompactUsd(eco.gdp), sub: `Per capita ${fmtCompactUsd(eco.gdpPerCapita)}`, accent: 'gold' })}
        ${statTile({ label: 'Stability', value: fmtScore(stability, 0), sub: 'Index 0–100', valueClass: meterClass(stability, 35, 65), accent: Number.isFinite(stability) && stability < 35 ? 'danger' : '' })}
        ${statTile({ label: 'Approval', value: fmtScore(approval, 0), sub: 'Government support', valueClass: meterClass(approval, 35, 65), accent: Number.isFinite(approval) && approval < 35 ? 'danger' : '' })}
      </div>
      <div>
        ${ledgerRow('Capital', esc(country.identity.capital || '—'))}
        ${ledgerRow('Head of state', leaderLine(hos))}
        ${sameLeader ? '' : ledgerRow('Head of government', leaderLine(hog))}
        ${ledgerRow('Political system', esc(`${gov.politicalSystemLabel || baseline?.systemLabel || gov.formOfGovernment || gov.regimeClassification || '—'}${gov.regimeYear ? ` · ${gov.regimeYear}` : ''}`))}
        ${ledgerRow('Governing parties', esc(governingLine))}
        ${ledgerRow('Legislature', esc(baseline?.legislature || gov.legislature || '—'))}
        ${partyList ? ledgerRow('Party support', partyList) : ''}
        ${ledgerRow('Next election', electionLine)}
        ${ledgerRow('Currency / central bank', esc(`${baseline?.currency || country.identity.currency || '—'}${baseline?.currencyCode ? ` (${baseline.currencyCode})` : ''} · ${baseline?.centralBank || country.identity.centralBank || '—'}`))}
        ${ledgerRow('Region', esc(country.identity.region || '—'))}
        ${ledgerRow('Income level', esc(country.identity.incomeLevel || '—'))}
        ${ledgerRow(isActive ? 'Relations' : 'Relations with you', isActive ? esc(relationLabel) : relationLabel)}
        ${ledgerRow('Military readiness', esc(Number.isFinite(security.readiness) ? `${security.readiness.toFixed(0)} / 100` : '—'))}
      </div>
      <div>
        ${ledgerRow('Baseline data', esc(`${baseline?.dataAsOf || '—'} · ${confidenceLabel}`))}
        ${ledgerRow('Data source', esc(baseline?.source || 'Stored baseline'))}
        ${refresh ? ledgerRow('Reference refresh', esc(`${refresh.status} · last verified ${refresh.asOf || '—'}${refresh.lastSuccessMonth ? ` · updated ${refresh.lastSuccessMonth}` : ''}`)) : ''}
      </div>
      ${baseline?.note ? noteLine(esc(baseline.note)) : ''}
      ${baseline?.lowConfidenceFields?.length ? noteLine(`Estimated or unavailable fields: ${esc(baseline.lowConfidenceFields.join(', '))}.`) : ''}
      ${noteLine('Figures combine observed country baselines with live simulation outcomes; simulated history is never overwritten by reference refreshes.')}
    </div>`;
  }

  function profilePartyRole(party) {
    if (party.dissolved) return tag('Dissolved', 'danger');
    if (party.eligible === false) return tag('Inactive', 'warn');
    if (party.inGovernment || party.role === 'governing') return tag('In government', 'ok');
    if (party.role === 'aligned') return tag('Aligned bloc', 'blue');
    if (party.role === 'opposition') return tag('Opposition', 'warn');
    if (party.role === 'extra-parliamentary') return tag('Extra-parliamentary', '');
    return tag('Status unknown', '');
  }

  function profilePartyMark(party) {
    const src = party.logo ? String(party.logo).replace(/^http:\/\//i, 'https://') : null;
    if (src) return `<img class="party-logo" src="${esc(src)}" alt="" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='inline-block'"><span class="party-swatch" style="display:none;background:${esc(party.color || '#888')};width:11px;height:11px;vertical-align:middle;margin-right:6px"></span>`;
    return `<span class="party-swatch" style="background:${esc(party.color || '#888')};display:inline-block;width:11px;height:11px;vertical-align:middle;margin-right:6px"></span>`;
  }

  function politicsTab(ctx, country) {
    const ov = ctx.world ? getPoliticalPartiesOverview(ctx.world, country.id) : null;
    if (!ov) return emptyBox('parliament', 'No political data', 'Party records are unavailable for this country.');
    const parties = ov.parties || [];
    const cards = parties.map((party) => {
      const seats = party.seatsUnknown ? tag('Unknown', 'warn') : esc(String(party.seats ?? 0));
      const support = Number.isFinite(party.supportPct) ? esc(fmtPct(party.supportPct, 1)) : tag('Unknown', 'warn');
      const leader = party.leader ? `${esc(party.leader)}${party.leaderModeled ? ' (modeled)' : ''}` : 'Leader unknown';
      const ideology = party.ideologyKnown === false || !party.ideologyLabel ? 'Ideology unknown' : esc(party.ideologies?.length ? party.ideologies.join(', ') : party.ideologyLabel);
      const activity = party.recentActivity;
      return `<button type="button" class="option-card" style="text-align:left;width:100%" data-cp-action="party" data-party="${esc(party.id)}">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          ${profilePartyMark(party)}
          <strong>${esc(party.name)}</strong>
          ${party.abbreviation ? `<span class="muted">${esc(party.abbreviation)}</span>` : ''}
          ${profilePartyRole(party)}
        </div>
        <span>${leader} · ${ideology}</span>
        <span>Seats: ${seats} · Public support: ${support}${party.supportModeled ? ' (modeled from seats)' : ''}</span>
        ${activity ? `<span class="muted">Latest: ${esc(String(activity.type || 'activity').replace(/[-_]+/g, ' '))} — ${esc(activity.detail || '')}</span>` : '<span class="muted">No recent activity recorded yet</span>'}
      </button>`;
    }).join('');
    const info = ov.parliament;
    return `<div class="stack-md">
      <div class="grid-4">
        ${statTile({ label: 'Active parties', value: String(ov.activePartyCount), sub: `${parties.length} baseline records`, accent: 'gold' })}
        ${statTile({ label: 'Chamber seats', value: info.seatsUnknown && !info.totalSeats ? 'Unknown' : String(info.totalSeats), sub: info.seatsUnknown && !info.totalSeats ? 'Seat composition unavailable' : (info.modeled ? 'Modeled size' : 'Verified chamber total') })}
        ${statTile({ label: 'Governing parties', value: String((ov.coalitionPartyIds || []).length), sub: (ov.coalitionPartyIds || []).map((id) => parties.find((party) => String(party.id) === String(id))?.name || id).join(', ') || 'None identified' })}
        ${statTile({ label: 'Next election', value: ov.nextElectionDate ? formatDate(ov.nextElectionDate) : '—', sub: ov.lastElectionDate ? `Last ${formatDate(ov.lastElectionDate)}` : 'No election recorded' })}
      </div>
      ${sectionBlock('Political parties', cards || emptyBox('parliament', 'No political parties recorded', 'The source baseline contains no registered political party records for this country. No fictional parties are generated at initialisation.'), { iconName: 'parliament', meta: `${parties.length} parties · seats, leaders, ideology and support marked Unknown where unverified` })}
      ${sectionBlock('Party system & provenance', `
        ${ledgerRow('Constitutional system', esc(ov.system.systemLabel || ov.system.system || '—'))}
        ${ledgerRow('Legislature', esc(info.name || 'Parliament'))}
        ${ledgerRow('Seat verification', esc(ov.parliament.compositionStatus || 'unavailable'))}
        ${ledgerRow('Baseline', esc(ov.partyData ? `${ov.partyData.asOf || '2026-01-01'} · ${ov.partyData.partyCount || parties.length} real-world party records` : 'Real-world party database'))}
        ${noteLine('Click any party to open its detailed profile with leadership, platform, recent activity and voting record.')}
        ${noteLine(ov.source || '')}
        <div style="margin-top:8px"><button type="button" class="btn btn-secondary btn-sm" data-cp-action="parties">${icon('parliament', 13)} Open full Political Parties window</button></div>
      `, { iconName: 'government' })}
    </div>`;
  }

  function economyTab(ctx, country) {
    const eco = country.economy || {};
    const fiscal = eco.fiscal || {};
    const trade = country.trade || {};
    const budget = calculateMonthlyBudget(country);
    const debtRatio = Number.isFinite(eco.debt) && Number.isFinite(eco.gdp) && eco.gdp > 0 ? (eco.debt / eco.gdp) * 100 : null;
    return `<div class="stack-md">
      <div class="grid-2">
        ${statTile({ label: 'GDP', value: fmtCompactUsd(eco.gdp), sub: eco.gdpYear ? `Observed ${eco.gdpYear}` : '', accent: 'gold' })}
        ${statTile({ label: 'GDP per capita', value: fmtCompactUsd(eco.gdpPerCapita), sub: eco.gdpPerCapitaYear ? `Observed ${eco.gdpPerCapitaYear}` : '' })}
        ${statTile({ label: 'Real growth', value: fmtPct(eco.growth, 1, true), sub: 'Annual', valueClass: eco.growth >= 0 ? 'pos' : 'neg' })}
        ${statTile({ label: 'Inflation', value: fmtPct(eco.inflation, 1), sub: 'Annual', valueClass: eco.inflation > 6 ? 'warn' : '' })}
        ${statTile({ label: 'Unemployment', value: fmtPct(eco.unemployment, 1), sub: 'Share of labor force', valueClass: eco.unemployment > 12 ? 'warn' : '' })}
        ${statTile({ label: 'Public debt', value: fmtCompactUsd(eco.debt), sub: debtRatio != null ? `${fmtPct(debtRatio, 0)} of GDP` : '—', valueClass: debtRatio != null && debtRatio > 90 ? 'warn' : '' })}
      </div>
      <div>
        ${ledgerRow('Treasury stock', esc(fmtCompactUsd(fiscal.treasuryStock ?? eco.treasury)))}
        ${ledgerRow('Monthly revenue', esc(fmtCompactUsd(budget?.monthlyRevenue ?? fiscal.monthlyRevenue)))}
        ${ledgerRow('Monthly expenditure', esc(fmtCompactUsd(budget?.monthlySpending ?? fiscal.monthlySpending)))}
        ${ledgerRow('Budget balance', esc(budget ? fmtCompactUsd(budget.monthlyBalance) : '—'))}
        ${ledgerRow('Merchandise exports', esc(`${fmtCompactUsd(trade.merchandiseExports)}${trade.exportsYear ? ` · ${trade.exportsYear}` : ''}`))}
        ${ledgerRow('Merchandise imports', esc(`${fmtCompactUsd(trade.merchandiseImports)}${trade.importsYear ? ` · ${trade.importsYear}` : ''}`))}
        ${ledgerRow('Resource rents', esc(Number.isFinite(eco.naturalResourceRentsPct) ? `${fmtPct(eco.naturalResourceRentsPct, 1)} of GDP` : '—'))}
        ${ledgerRow('Tariff rate', esc(Number.isFinite(trade.tariffRatePct) ? fmtPct(trade.tariffRatePct, 1) : '—'))}
      </div>
      ${budget ? '' : noteLine('Monthly budget figures appear once GDP and fiscal baseline observations are loaded.')}
    </div>`;
  }

  function societyTab(ctx, country) {
    const pop = country.population || {};
    const dist = pop.ageDistribution || pop.baselineAgeDistribution;
    let segments = [];
    if (dist) {
      const raw = [
        { label: 'Children', pct: Number(dist.childrenPct), color: '#6C9BC8' },
        { label: 'Working age', pct: Number(dist.workingAgePct), color: '#D5AC68' },
        { label: 'Older', pct: Number(dist.olderPct), color: '#63AE83' }
      ].filter((segment) => Number.isFinite(segment.pct));
      const sum = raw.reduce((total, segment) => total + segment.pct, 0);
      if (sum > 0) {
        const scale = sum <= 1.25 ? 100 : 1;
        segments = raw.map((segment) => ({ ...segment, pct: segment.pct * scale }));
      }
    }
    return `<div class="stack-md">
      <div class="grid-2">
        ${statTile({ label: 'Population', value: fmtCompactNum(pop.total), sub: pop.year ? `Baseline ${pop.year}` : '' })}
        ${statTile({ label: 'Population growth', value: fmtSignedPct(pop.growth, 2), sub: 'Annual', valueClass: pop.growth >= 0 ? 'pos' : 'neg' })}
        ${statTile({ label: 'Life expectancy', value: Number.isFinite(pop.lifeExpectancy) ? `${fmtScore(pop.lifeExpectancy, 1)} yrs` : '—', sub: pop.lifeExpectancyYear ? `Observed ${pop.lifeExpectancyYear}` : '' })}
        ${statTile({ label: 'Urbanization', value: fmtPct(pop.urbanization, 1), sub: pop.urbanizationYear ? `Observed ${pop.urbanizationYear}` : '' })}
        ${statTile({ label: 'Labor force', value: fmtCompactNum(pop.workforce), sub: pop.workforceYear ? `Observed ${pop.workforceYear}` : '' })}
        ${statTile({ label: 'Net migration', value: `${pop.netMigrationAnnual > 0 ? '+' : ''}${fmtCompactNum(pop.netMigrationAnnual)}`, sub: 'Per year' })}
      </div>
      <section class="section-block">
        <div class="section-head"><h3>${icon('population', 13)}Age structure</h3><span class="section-head-meta">${segments.length ? 'Share of population' : 'Not available'}</span></div>
        <div class="section-body">
          ${segments.length ? `${cohortBar(segments)}
          <div class="hemicycle-legend" style="margin-top:10px">
            ${segments.map((segment) => `<span class="hemicycle-legend-item"><span class="party-swatch" style="background:${segment.color}"></span>${esc(segment.label)} <b class="mono">${segment.pct.toFixed(1)}%</b></span>`).join('')}
          </div>
          ${dist?.childrenCount != null ? `<div class="grid-3" style="margin-top:12px">
            ${statTile({ label: 'Children', value: fmtCompactNum(Number(dist.childrenCount)) })}
            ${statTile({ label: 'Working age', value: fmtCompactNum(Number(dist.workingAgeCount)) })}
            ${statTile({ label: 'Older', value: fmtCompactNum(Number(dist.olderCount)) })}
          </div>` : ''}` : noteLine(`Age distribution is not available for ${country.identity.name}.`)}
        </div>
      </section>
      <div>
        ${ledgerRow('Birth rate', esc(Number.isFinite(pop.birthRatePer1000) ? `${fmtScore(pop.birthRatePer1000, 1)} / 1,000` : '—'))}
        ${ledgerRow('Death rate', esc(Number.isFinite(pop.deathRatePer1000) ? `${fmtScore(pop.deathRatePer1000, 1)} / 1,000` : '—'))}
        ${ledgerRow('Urban population', esc(pop.urbanization != null && pop.total != null && Number.isFinite(pop.urbanization) ? fmtCompactNum(pop.total * (pop.urbanization / (pop.urbanization <= 1 ? 1 : 100))) : '—'))}
        ${ledgerRow('Education index', esc(Number.isFinite(country.development?.education) ? fmtScore(country.development.education, 1) : '—'))}
        ${ledgerRow('Healthcare index', esc(Number.isFinite(country.development?.healthcare) ? fmtScore(country.development.healthcare, 1) : '—'))}
      </div>
    </div>`;
  }

  function foreignTab(ctx, country, isActive, activeCountry, world) {
    let score;
    let status = null;
    if (isActive) {
      score = averageRelations(country, ctx.models);
    } else {
      score = activeCountry?.diplomacy?.relations?.[country.id];
      status = getDiplomaticStatus(world, activeCountry.id, country.id);
    }
    const tier = relationTier(score);
    const marker = Math.max(0, Math.min(100, ((Number.isFinite(score) ? score : 0) + 100) / 2));
    const agreements = (world.diplomacy?.agreements || []).filter((agreement) => agreement.countryIds?.includes(String(country.id)));
    const alliances = agreements.filter((agreement) => agreement.type === 'alliance');
    const activeConflict = (world.conflicts || []).find((conflict) => conflict.status === 'active' && conflict.countryIds?.some((id) => String(id) === String(country.id)));
    const tags = [];
    if (isActive) {
      tags.push(tag('Your nation', 'gold'));
      if (alliances.length) tags.push(tag(`${alliances.length} alliance${alliances.length > 1 ? 's' : ''}`, 'pos'));
      if (agreements.length) tags.push(tag(`${agreements.length} agreement${agreements.length > 1 ? 's' : ''}`, 'blue'));
      const sanctionsCount = (world.diplomacy?.sanctions || []).filter((item) => item.status === 'active' && item.countryIds?.includes(String(country.id))).length;
      tags.push(tag(`${sanctionsCount} active sanction${sanctionsCount === 1 ? '' : 's'}`, sanctionsCount ? 'warn' : ''));
    } else if (status) {
      const allianceActive = status.agreements?.some((agreement) => agreement.type === 'alliance');
      tags.push(tag(tier.label, tier.cls));
      tags.push(tag(status.embassy ? 'Embassy open' : 'No embassy', status.embassy ? 'pos' : ''));
      tags.push(tag(`${status.agreements?.length || 0} agreements`, status.agreements?.length ? 'blue' : ''));
      if (allianceActive) tags.push(tag('Alliance', 'pos'));
      if (status.sanctions) tags.push(tag('Sanctions active', 'danger'));
      if (activeConflict) tags.push(tag('Armed conflict', 'danger'));
    }

    const dims = status?.dimensions || null;
    const dimLabels = [['political', 'Political'], ['economic', 'Economic'], ['security', 'Security cooperation'], ['publicPosition', 'Public diplomatic position'], ['treatyCommitments', 'Treaty commitments']];
    const dimRows = dims ? dimLabels.map(([key, label]) => {
      const value = Number(dims[key]) || 0;
      const pct = Math.max(0, Math.min(100, (value + 100) / 2));
      const cls = value >= 25 ? 'pos' : value <= -25 ? 'neg' : 'warn';
      return `<div style="margin-bottom:6px">
        <div class="slider-head" style="margin-bottom:3px"><span>${label}</span><b class="mono ${cls}">${esc(fmtScore(value, 0))}</b></div>
        <div class="relation-gauge"><div class="relation-marker" style="left:${pct.toFixed(1)}%"></div></div>
      </div>`;
    }).join('') : '';
    const recognition = status?.recognition || null;
    const baseTreaties = status?.treaties || status?.baseAgreements || [];
    const disagreements = status?.disagreements || [];
    const ongoing = status?.ongoingNegotiations || [];
    const basePartners = isActive ? (baselinePartnersFor(world, country.id, 6) || []) : [];
    const partnerRows = agreements.slice(0, 10).map((agreement) => {
      const partners = agreement.countryIds
        .filter((id) => String(id) !== String(country.id))
        .map((id) => ctx.models.get(String(id))?.identity?.name || 'Unknown')
        .join(', ');
      return ledgerRow(agreementLabel(agreement.type), esc(`${partners} · ${formatDate(agreement.signedMonth)}`));
    }).join('');

    return `<div class="stack-md">
      <section class="section-block">
        <div class="section-head">
          <h3>${icon('diplomacy', 13)}${isActive ? 'International standing' : 'Bilateral relationship'}</h3>
          <span class="section-head-meta">${isActive ? 'World average' : 'Relation score −100 … +100'}</span>
        </div>
        <div class="section-body">
          <div class="slider-head" style="margin-bottom:8px">
            <span>${esc(isActive ? 'Average relation with all nations' : `Relation with ${activeCountry?.identity?.name || 'you'}`)}</span>
            <b class="mono ${tier.cls}">${esc(fmtScore(score, 0))}</b>
          </div>
          <div class="relation-gauge"><div class="relation-marker" style="left:${marker.toFixed(1)}%"></div></div>
          <div class="nation-hero-tags" style="margin-top:12px">${tags.join('')}</div>
        </div>
      </section>
      ${!isActive && dimRows ? `<section class="section-block">
        <div class="section-head"><h3>${icon('diplomacy', 13)}Relationship dimensions</h3><span class="section-head-meta">Baseline ${esc(status?.baseline?.asOf || '2026')} · scale −100 … +100</span></div>
        <div class="section-body">${dimRows}</div>
      </section>` : ''}
      ${!isActive ? `<div>
        ${ledgerRow('Recognition', esc(recognition ? `${recognition.recognized === false ? 'Not recognized' : 'Recognized'} · ${recognition.status || '—'}` : 'Full diplomatic relations'))}
        ${recognition?.note ? noteLine(esc(recognition.note)) : ''}
        ${status?.historicalContext ? noteLine(esc(status.historicalContext)) : ''}
      </div>` : ''}
      <div>
        ${isActive
          ? ledgerRow('Reputation', esc(`${fmtScore(country.diplomacy?.reputation, 0)} / 100`))
          : ledgerRow('Your embassy', esc(status?.embassy ? 'Open' : 'Not established'))}
        ${isActive
          ? ledgerRow('Embassies', esc(String((world.diplomacy?.embassies || []).filter((item) => item.countryIds?.includes(String(country.id))).length)))
          : ledgerRow('Your agreements', esc(String(status?.agreements?.length || 0)))}
        ${ledgerRow('Active agreements', esc(String(agreements.length)))}
        ${ledgerRow('Active conflict', esc(activeConflict ? `Yes · since ${formatDate(activeConflict.startedMonth)}` : 'None'))}
        ${isActive ? ledgerRow('War status', esc(country.security?.conflictStatus || 'peace')) : ''}
      </div>
      ${partnerRows ? `<div><div class="section-head" style="border:0;padding:0 0 6px"><h3>Active agreements</h3></div>${partnerRows}</div>` : ''}
      ${baseTreaties.length ? `<div><div class="section-head" style="border:0;padding:0 0 6px"><h3>Baseline treaties & trade arrangements</h3></div>${baseTreaties.slice(0, 8).map((item) => ledgerRow(esc(item.name || item.label || item.type || 'Arrangement'), esc(typeof item === 'string' ? '' : (item.note || item.asOf || '')))).join('')}</div>` : ''}
      ${disagreements.length ? `<div><div class="section-head" style="border:0;padding:0 0 6px"><h3>Political disagreements</h3></div>${disagreements.slice(0, 6).map((item) => ledgerRow(esc(item.topic || item.label || item.title || 'Disagreement'), esc(item.note || ''))).join('')}</div>` : ''}
      ${ongoing.length ? `<div><div class="section-head" style="border:0;padding:0 0 6px"><h3>Ongoing negotiations</h3></div>${ongoing.slice(0, 6).map((item) => ledgerRow(esc(item.type || 'Negotiation'), esc(`${item.title || item.subject || ''} · ${item.status}`))).join('')}</div>` : ''}
      ${basePartners.length ? `<div><div class="section-head" style="border:0;padding:0 0 6px"><h3>Closest & most strained partners</h3></div>${(() => {
        const sorted = [...basePartners].sort((a, b) => (b.scalar ?? 0) - (a.scalar ?? 0));
        const shown = sorted.length > 6 ? [...sorted.slice(0, 3), ...sorted.slice(-3)] : sorted;
        return shown.map((p) => ledgerRow(esc(ctx.models.get(String(p.countryId))?.identity?.name || p.name || p.countryId || '—'), esc(fmtScore(p.scalar ?? 0, 0)))).join('');
      })()}</div>` : ''}
      ${noteLine('Relations evolve through summits, agreements, sanctions and conflicts in the Diplomacy window.')}
    </div>`;
  }

  function render() {
    const ctx = getContext();
    const country = countryId != null ? ctx.models.get(String(countryId)) : null;
    if (!visible || !country) {
      root.classList.add('is-hidden');
      root.innerHTML = '';
      return;
    }
    const activeId = ctx.activeId;
    const activeCountry = activeId ? ctx.models.get(String(activeId)) : null;
    const isActive = String(activeId) === String(country.id);
    const gov = country.government || {};
    let body = '';
    if (activeTab === 'overview') body = overviewTab(ctx, country, isActive, activeCountry);
    else if (activeTab === 'politics') body = politicsTab(ctx, country);
    else if (activeTab === 'economy') body = economyTab(ctx, country);
    else if (activeTab === 'society') body = societyTab(ctx, country);
    else body = foreignTab(ctx, country, isActive, activeCountry, ctx.world);

    root.classList.remove('is-hidden');
    const prevScroll = root.querySelector('.cp-body')?.scrollTop || 0;
    root.innerHTML = `
      <div class="cp-header">
        <div class="cp-identity">
          <span class="cp-flag">${countryFlag(country)}</span>
          <div class="cp-titles">
            <span class="cp-kicker">${isActive ? 'Your nation' : 'Country profile'}${country.identity.region ? ` · ${esc(country.identity.region)}` : ''}</span>
            <div class="cp-name">${esc(country.identity.name)}</div>
            <div class="cp-sub">${esc(country.identity.capital || '—')} · ${esc(gov.formOfGovernment || gov.regimeClassification || gov.type || '—')}</div>
          </div>
        </div>
        <button class="cp-close" type="button" aria-label="Close country profile">${icon('close', 14)}</button>
      </div>
      <nav class="cp-tabs" role="tablist">
        ${PROFILE_TABS.map((tabDef) => `<button type="button" class="cp-tab ${tabDef.id === activeTab ? 'active' : ''}" role="tab" aria-selected="${tabDef.id === activeTab}" data-cp-tab="${tabDef.id}">${tabDef.label}</button>`).join('')}
      </nav>
      <div class="cp-body">${body}</div>
      <div class="cp-footer">
        ${isActive
          ? `<button type="button" class="btn btn-primary btn-sm" data-cp-action="manage">${icon('overview', 14)} Manage nation</button>
             <button type="button" class="btn btn-secondary btn-sm" data-cp-action="diplomacy">${icon('diplomacy', 14)} Diplomacy</button>`
          : `<button type="button" class="btn btn-blue btn-sm" data-cp-action="diplomacy">${icon('diplomacy', 14)} Diplomacy</button>
             <button type="button" class="btn btn-primary btn-sm" data-cp-action="trade">${icon('trade', 14)} Trade</button>
             <button type="button" class="btn btn-secondary btn-sm" data-cp-action="military">${icon('military', 14)} Military</button>`}
      </div>
    `;
    const bodyEl = root.querySelector('.cp-body');
    if (bodyEl) bodyEl.scrollTop = prevScroll;
  }

  root.addEventListener('click', (event) => {
    if (event.target.closest('.cp-close')) {
      onAction?.('close');
      return;
    }
    const tabBtn = event.target.closest('[data-cp-tab]');
    if (tabBtn) {
      activeTab = tabBtn.dataset.cpTab;
      render();
      return;
    }
    const actionBtn = event.target.closest('[data-cp-action]');
    if (actionBtn) onAction?.(actionBtn.dataset.cpAction, countryId, actionBtn.dataset.party || null);
  });

  return {
    show(id) {
      countryId = String(id);
      visible = true;
      render();
    },
    hide() {
      visible = false;
      root.classList.add('is-hidden');
      root.innerHTML = '';
    },
    refresh() {
      if (visible) render();
    },
    isVisible() {
      return visible;
    },
    get currentId() {
      return countryId;
    }
  };
}
