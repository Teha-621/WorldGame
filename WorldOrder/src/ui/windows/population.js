/**
 * Population window — demographic structure, workforce and population policy
 * levers wired to updatePopulationPolicy().
 */

import {
  esc, fmtCompactNum, fmtPct, fmtScore
} from '../format.js?v=35';
import { renderLineChartSvg } from '../charts.js?v=35';
import {
  cohortBar, emptyBox, ledgerRow, meterBlock, noteLine, sectionBlock, sliderControl, statTile
} from '../components.js?v=35';
import { updatePopulationPolicy } from '../../population.js?v=14';
import { formatMonth, pointsFor } from './helpers.js?v=38';

function share(value) {
  if (!Number.isFinite(value)) return null;
  return value <= 1.2 ? value * 100 : value;
}

function ageShares(pop) {
  const distribution = pop.ageDistribution || pop.baselineAgeDistribution;
  if (!distribution) return null;
  const children = share(distribution.childrenPct);
  const working = share(distribution.workingAgePct);
  const older = share(distribution.olderPct);
  if (![children, working, older].every(Number.isFinite)) return null;
  const total = children + working + older;
  if (total <= 0) return null;
  return { children: (children / total) * 100, working: (working / total) * 100, older: (older / total) * 100 };
}

function overviewTab(ctx) {
  const country = ctx.country;
  if (!country) return emptyBox('population', 'No active nation', 'Start a campaign to view population statistics.');
  const pop = country.population || {};
  const age = ageShares(pop);
  const points = pointsFor(country.id, 'population');
  const outcomes = country.development?.policyOutcomes || {};

  return `<div class="stack-md">
    <div class="grid-6">
      ${statTile({ label: 'Population', value: fmtCompactNum(pop.total), sub: pop.year ? `Baseline ${pop.year}` : 'Live estimate', accent: 'gold' })}
      ${statTile({ label: 'Annual growth', value: fmtPct(pop.growth, 2, true), sub: pop.growthYear ? `Observed ${pop.growthYear}` : 'Live model', valueClass: Number.isFinite(pop.growth) ? (pop.growth >= 0 ? 'pos' : 'neg') : '' })}
      ${statTile({ label: 'Life expectancy', value: Number.isFinite(pop.lifeExpectancy) ? `${fmtScore(pop.lifeExpectancy, 1)} yrs` : '—', sub: pop.lifeExpectancyYear ? `Observed ${pop.lifeExpectancyYear}` : 'Not observed' })}
      ${statTile({ label: 'Urbanisation', value: Number.isFinite(pop.urbanization) ? fmtPct(pop.urbanization, 1) : '—', sub: pop.urbanizationYear ? `Observed ${pop.urbanizationYear}` : 'Not observed' })}
      ${statTile({ label: 'Workforce', value: fmtCompactNum(pop.workforce), sub: pop.workforceYear ? `Observed ${pop.workforceYear}` : 'Manpower base', accent: 'blue' })}
      ${statTile({ label: 'Net migration / yr', value: Number.isFinite(pop.netMigrationAnnual) ? `${pop.netMigrationAnnual > 0 ? '+' : ''}${fmtCompactNum(pop.netMigrationAnnual)}` : '—', sub: pop.netMigrationYear ? `Observed ${pop.netMigrationYear}` : 'Not observed' })}
    </div>
    <div class="split-main-side">
      <div class="stack-md">
        ${sectionBlock('Population trajectory', `<div class="chart-box">${renderLineChartSvg(points, { color: '#63AE83', formatValue: fmtCompactNum, unitLabel: 'Population', emptyMessage: 'Monthly population snapshots are recorded as simulation time advances.' })}</div>`, { iconName: 'population', meta: `${points.length} snapshot${points.length === 1 ? '' : 's'}` })}
        ${sectionBlock('Age structure', age
          ? `<div class="stack-sm">
              ${cohortBar([
                { label: 'Children 0–14', pct: age.children, color: '#D5AC68' },
                { label: 'Working age 15–64', pct: age.working, color: '#6C9BC8' },
                { label: 'Older 65+', pct: age.older, color: '#63AE83' }
              ])}
              <div class="ledger-list">
                ${ledgerRow('Children (0–14)', `<span class="mono">${esc(fmtPct(age.children, 1))}</span>`)}
                ${ledgerRow('Working age (15–64)', `<span class="mono">${esc(fmtPct(age.working, 1))}</span>`)}
                ${ledgerRow('Older (65+)', `<span class="mono">${esc(fmtPct(age.older, 1))}</span>`)}
              </div>
            </div>`
          : '<div class="note-line">Age distribution baseline unavailable for this country.</div>',
          { iconName: 'population', meta: pop.ageDistribution ? 'Live groups' : 'Baseline shares' })}
      </div>
      <div class="stack-md">
        ${sectionBlock('Vital statistics', `<div class="ledger-list">
          ${ledgerRow('Birth rate', esc(Number.isFinite(pop.birthRatePer1000) ? `${fmtScore(pop.birthRatePer1000, 1)} per 1,000` : '—'))}
          ${ledgerRow('Death rate', esc(Number.isFinite(pop.deathRatePer1000) ? `${fmtScore(pop.deathRatePer1000, 1)} per 1,000` : '—'))}
          ${ledgerRow('Growth baseline', esc(Number.isFinite(pop.growthBaseline) ? fmtPct(pop.growthBaseline, 2, true) : '—'))}
          ${ledgerRow('Last simulated month', esc(formatMonth(pop.lastSimulatedMonth)))}
        </div>`, { iconName: 'population' })}
        ${sectionBlock('Live monthly flows', `<div class="ledger-list">
          ${ledgerRow('Births this month', esc(fmtCompactNum(pop.monthlyBirths)))}
          ${ledgerRow('Deaths this month', esc(fmtCompactNum(pop.monthlyDeaths)))}
          ${ledgerRow('Net migration this month', esc(fmtCompactNum(pop.monthlyNetMigration)))}
        </div>`, { iconName: 'population', meta: pop.lastSimulatedMonth ? 'Simulated' : 'No month simulated yet' })}
        ${sectionBlock('Social capacity', `<div class="stack-sm">
          ${meterBlock({ label: 'Health capacity', value: outcomes.healthCapacity || 0, cls: 'pos', valueText: fmtScore(outcomes.healthCapacity || 0, 1) })}
          ${meterBlock({ label: 'Human capital', value: outcomes.humanCapital || 0, cls: 'blue', valueText: fmtScore(outcomes.humanCapital || 0, 1) })}
        </div>`, { iconName: 'stability' })}
      </div>
    </div>
    ${noteLine('Population is advanced monthly from observed birth, death and migration baselines plus the policy settings under the Policy tab.')}
  </div>`;
}

function societyTab(ctx) {
  const country = ctx.country;
  if (!country) return emptyBox('population', 'No active nation', 'Start a campaign to view society indicators.');
  const pop = country.population || {};
  const age = ageShares(pop);
  const dev = country.development || {};
  const outcomes = dev.policyOutcomes || {};
  const ages = pop.ageDistribution || {};
  const lifeExpectancy = pop.lifeExpectancy;
  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Children count', value: fmtCompactNum(ages.childrenCount), sub: age ? `${fmtPct(age.children, 1)} of population` : '' })}
      ${statTile({ label: 'Working-age count', value: fmtCompactNum(ages.workingAgeCount), sub: age ? `${fmtPct(age.working, 1)} of population` : '' })}
      ${statTile({ label: 'Older count', value: fmtCompactNum(ages.olderCount), sub: age ? `${fmtPct(age.older, 1)} of population` : '' })}
      ${statTile({ label: 'Life expectancy', value: Number.isFinite(lifeExpectancy) ? `${fmtScore(lifeExpectancy, 1)} yrs` : '—', sub: pop.lifeExpectancyYear ? `Observed ${pop.lifeExpectancyYear}` : 'Not observed', accent: 'blue' })}
    </div>
    ${age ? sectionBlock('Population pyramid shares', `${cohortBar([
      { label: 'Children', pct: age.children, color: '#D5AC68' },
      { label: 'Working age', pct: age.working, color: '#6C9BC8' },
      { label: 'Older', pct: age.older, color: '#63AE83' }
    ])}`, { iconName: 'population' }) : ''}
    <div class="grid-2">
      ${sectionBlock('Observed development baselines', `<div class="ledger-list">
        ${ledgerRow('Education index', esc(dev.education != null ? fmtScore(dev.education, 1) : 'Not observed'))}
        ${ledgerRow('Healthcare index', esc(dev.healthcare != null ? fmtScore(dev.healthcare, 1) : 'Not observed'))}
        ${ledgerRow('Infrastructure index', esc(dev.infrastructure != null ? fmtScore(dev.infrastructure, 1) : 'Not observed'))}
        ${ledgerRow('Industry index', esc(dev.industry != null ? fmtScore(dev.industry, 1) : 'Not observed'))}
      </div>`, { iconName: 'layers', meta: 'World Bank baseline where available' })}
      ${sectionBlock('Capacity outcomes', `<div class="stack-sm">
        ${meterBlock({ label: 'Human capital', value: outcomes.humanCapital || 0, cls: 'gold', valueText: fmtScore(outcomes.humanCapital || 0, 1) })}
        ${meterBlock({ label: 'Health capacity', value: outcomes.healthCapacity || 0, cls: 'pos', valueText: fmtScore(outcomes.healthCapacity || 0, 1) })}
        ${meterBlock({ label: 'Agriculture capacity', value: outcomes.agricultureCapacity || 0, cls: 'blue', valueText: fmtScore(outcomes.agricultureCapacity || 0, 1) })}
      </div>`, { iconName: 'stability' })}
    </div>
    ${sectionBlock('Labour force balance', `<div class="ledger-list">
      ${ledgerRow('Total population', esc(fmtCompactNum(pop.total)))}
      ${ledgerRow('Working-age population', esc(fmtCompactNum(ages.workingAgeCount)))}
      ${ledgerRow('Workforce', esc(fmtCompactNum(pop.workforce)))}
      ${ledgerRow('Workforce baseline', esc(fmtCompactNum(pop.workforceBaseline)))}
      ${ledgerRow('Workforce growth impulse', esc(fmtPct(pop.workforceGrowthImpulsePct, 2, true)))}
    </div>`, { iconName: 'industry', meta: 'Feeds economic labour supply' })}
    ${noteLine('Education, healthcare and industry baselines are shown as observed where the World Bank dataset provides them; they are never synthesised.')}
  </div>`;
}

function policyTab(ctx, st) {
  const country = ctx.country;
  if (!country) return emptyBox('population', 'No active nation', 'Start a campaign to adjust population policy.');
  const pop = country.population || {};
  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Family policy stance', value: `${Math.round(pop.familyPolicyPct || 0)}%`, sub: 'Slider position' })}
      ${statTile({ label: 'Migration policy stance', value: `${Math.round(pop.migrationPolicyPct || 0)}%`, sub: 'Slider position', accent: 'blue' })}
      ${statTile({ label: 'Annual population growth', value: fmtPct(pop.growth, 2, true), sub: 'Live model' })}
      ${statTile({ label: 'Net migration / yr', value: Number.isFinite(pop.netMigrationAnnual) ? fmtCompactNum(pop.netMigrationAnnual) : '—', sub: 'Observed baseline' })}
    </div>
    <div class="grid-2">
      ${sectionBlock('Family policy', `<div class="stack-sm">
        ${sliderControl({ name: 'family', label: 'Family support intensity', min: -100, max: 100, step: 5, value: Math.round(pop.familyPolicyPct || 0), suffix: '%', base: 100 })}
        ${ledgerRow('Modelled effect', esc('Each +1% adds 0.01 births per 1,000 people to the annual birth rate.'))}
        ${ledgerRow('Current birth rate', esc(Number.isFinite(pop.birthRatePer1000) ? `${fmtScore(pop.birthRatePer1000, 1)} per 1,000` : '—'))}
        ${ledgerRow('Effective birth rate', esc(Number.isFinite(pop.birthRatePer1000) ? `${fmtScore(Math.max(0, pop.birthRatePer1000 + (pop.familyPolicyPct || 0) * 0.01), 1)} per 1,000` : '—'))}
      </div>`, { iconName: 'population', meta: 'Supports births' })}
      ${sectionBlock('Migration policy', `<div class="stack-sm">
        ${sliderControl({ name: 'migration', label: 'Migration openness', min: -100, max: 100, step: 5, value: Math.round(pop.migrationPolicyPct || 0), suffix: '%', base: 100 })}
        ${ledgerRow('Modelled effect', esc('At +100 the policy adds +0.5% of population per year; at −100 it subtracts the same.'))}
        ${ledgerRow('Observed net migration', esc(Number.isFinite(pop.netMigrationAnnual) ? `${pop.netMigrationAnnual > 0 ? '+' : ''}${fmtCompactNum(pop.netMigrationAnnual)} / yr` : '—'))}
        ${ledgerRow('Policy migration', esc(`${fmtCompactNum((pop.total || 0) * (pop.migrationPolicyPct || 0) / 100 * 0.005)} / yr`))}
      </div>`, { iconName: 'population', meta: 'Changes population' })}
    </div>
    ${sectionBlock('Recent monthly flows', `<div class="grid-3">
      ${statTile({ label: 'Births', value: fmtCompactNum(pop.monthlyBirths), sub: 'Last simulated month' })}
      ${statTile({ label: 'Deaths', value: fmtCompactNum(pop.monthlyDeaths), sub: 'Last simulated month' })}
      ${statTile({ label: 'Net migration', value: fmtCompactNum(pop.monthlyNetMigration), sub: 'Last simulated month' })}
    </div>`, { iconName: 'population', meta: pop.lastSimulatedMonth ? formatMonth(pop.lastSimulatedMonth) : 'Awaiting simulation' })}
    ${noteLine('Changes take effect from the next simulated month. Population growth feeds the labour supply and therefore GDP growth.')}
  </div>`;
}

export const populationWindow = {
  id: 'population',
  title: 'Population',
  subtitle: 'Demographics, workforce and population policy',
  icon: 'population',
  size: 'wide',
  tabs: [
    { id: 'overview', label: 'Overview', icon: 'population' },
    { id: 'society', label: 'Society', icon: 'stability' },
    { id: 'policy', label: 'Policy', icon: 'policy' }
  ],
  defaultTab: 'overview',
  defaultState: () => ({}),
  render(ctx, st, params, tab) {
    if (!ctx.world) return emptyBox('population', 'No active world', 'Start a campaign to view population data.');
    if (tab === 'society') return societyTab(ctx, st);
    if (tab === 'policy') return policyTab(ctx, st);
    return overviewTab(ctx);
  },
  inputs: {
    family(ctx, st, value) {
      updatePopulationPolicy(ctx.country, 'familyPolicyPct', value);
      ctx.refreshChrome?.();
    },
    migration(ctx, st, value) {
      updatePopulationPolicy(ctx.country, 'migrationPolicyPct', value);
      ctx.refreshChrome?.();
    }
  }
};
