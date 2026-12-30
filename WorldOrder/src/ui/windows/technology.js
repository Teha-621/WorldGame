/**
 * Technology window — innovation capacity, science & education funding and
 * technology-linked trade. Capacity comes from completed development projects;
 * funding sliders reallocate the existing ministry shares.
 */

import {
  esc, fmtCompactUsd, fmtPct, fmtQuantityKg, fmtScore
} from '../format.js?v=35';
import { renderGaugeSvg } from '../charts.js?v=35';
import {
  emptyBox, ledgerRow, meterBlock, ministryRow, noteLine, sectionBlock, statTile, tag
} from '../components.js?v=35';
import { calculateMonthlyBudget, updateMinistryShare } from '../../economy.js?v=15';
import { DEVELOPMENT_PROJECTS } from '../../development.js?v=3';

const TECH_COMMODITIES = [
  { id: 'electronics', name: 'Electrical machinery and electronics' },
  { id: 'industrialGoods', name: 'Industrial machinery' },
  { id: 'rareEarths', name: 'Rare-earth metals' },
  { id: 'steel', name: 'Iron and steel' }
];

const TECH_MINISTRIES = [
  ['science', 'Science & technology'],
  ['education', 'Education']
];

function overviewTab(ctx) {
  const country = ctx.country;
  if (!country) return emptyBox('technology', 'No active nation', 'Start a campaign to view technology indicators.');
  const dev = country.development || {};
  const outcomes = dev.policyOutcomes || {};
  const budget = calculateMonthlyBudget(country);
  const shares = country.economy?.fiscal?.ministryShares || {};
  const projects = (ctx.world?.infrastructure?.projects || []).filter((p) => p.countryId === country.id);
  const techProjects = projects.filter((p) => p.type === 'research' || p.type === 'university');
  const commodities = country.trade?.commodities || {};
  const techExportValue = TECH_COMMODITIES.reduce((sum, item) => sum + (commodities[item.id]?.exportsValueUsd || 0), 0);
  const hasTrade = TECH_COMMODITIES.some((item) => commodities[item.id] && (commodities[item.id].exportsValueUsd > 0 || commodities[item.id].importsValueUsd > 0));

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Technology capacity', value: fmtScore(outcomes.technologyCapacity || 0, 1), sub: 'Policy outcome score / 100', accent: 'gold' })}
      ${statTile({ label: 'Human capital', value: fmtScore(outcomes.humanCapital || 0, 1), sub: 'Education & skills capacity', accent: 'blue' })}
      ${statTile({ label: 'Observed education baseline', value: dev.education != null ? fmtScore(dev.education, 1) : 'Not observed', sub: 'World Bank education index' })}
      ${statTile({ label: 'Tech-linked exports', value: hasTrade ? fmtCompactUsd(techExportValue) : 'Not loaded', sub: 'Electronics, machinery, rare earths, steel', accent: 'pos' })}
    </div>
    <div class="split-main-side">
      <div class="stack-md">
        ${sectionBlock('Innovation capacity', `<div style="display:flex;gap:22px;flex-wrap:wrap;align-items:center">
          <div style="text-align:center">${renderGaugeSvg(outcomes.technologyCapacity || 0, { label: 'Tech', color: '#D5AC68', size: 116 })}<div class="stat-tile-label" style="margin-top:6px">Technology</div></div>
          <div style="text-align:center">${renderGaugeSvg(outcomes.humanCapital || 0, { label: 'Human', color: '#6C9BC8', size: 116 })}<div class="stat-tile-label" style="margin-top:6px">Human capital</div></div>
          <div class="stack-sm" style="flex:1;min-width:200px">
            ${meterBlock({ label: 'Technology capacity', value: outcomes.technologyCapacity || 0, cls: 'gold', valueText: fmtScore(outcomes.technologyCapacity || 0, 1) })}
            ${meterBlock({ label: 'Human capital', value: outcomes.humanCapital || 0, cls: 'blue', valueText: fmtScore(outcomes.humanCapital || 0, 1) })}
            ${meterBlock({ label: 'Energy capacity', value: outcomes.energyCapacity || 0, cls: 'pos', valueText: fmtScore(outcomes.energyCapacity || 0, 1) })}
          </div>
        </div>`, { iconName: 'technology', meta: 'Built by completed projects' })}
        ${sectionBlock('Technology programmes', techProjects.length
          ? `<div class="ledger-list">${techProjects.map((project) => `<div class="ledger-row">
              <span class="ledger-key">${esc(project.name)} ${tag(project.status === 'operating' ? 'Operating' : `${project.monthsRemaining} mo left`, project.status === 'operating' ? 'pos' : 'gold')}</span>
              <span class="ledger-val mono">+${project.effect} ${esc(project.outcome === 'humanCapital' ? 'human capital' : 'technology capacity')}</span>
            </div>`).join('')}</div>`
          : emptyBox('technology', 'No research programmes', 'Commission a research and technology centre or national university programme from National Projects.'),
          { iconName: 'projects', meta: 'Research & university pipeline' })}
        ${sectionBlock('Technology-linked commodity trade', hasTrade
          ? `<div class="data-table-wrap"><table class="data-table" style="width:100%">
              <thead><tr><th>Commodity</th><th class="right">Exports value</th><th class="right">Exports weight</th><th class="right">Imports value</th><th class="right">Reference year</th></tr></thead>
              <tbody>${TECH_COMMODITIES.map((item) => {
                const record = commodities[item.id] || {};
                return `<tr>
                  <td>${esc(item.name)}</td>
                  <td class="right mono">${esc(fmtCompactUsd(record.exportsValueUsd || 0))}</td>
                  <td class="right mono">${esc(fmtQuantityKg(record.exportsKg || 0))}</td>
                  <td class="right mono">${esc(fmtCompactUsd(record.importsValueUsd || 0))}</td>
                  <td class="right mono muted">${esc(String(record.year || '—'))}</td>
                </tr>`;
              }).join('')}</tbody>
            </table></div>`
          : '<div class="note-line">UN Comtrade trade data has not been loaded for tech-linked commodities in this session. Open Economy → Trade to load it.</div>',
          { iconName: 'trade', meta: 'UN Comtrade observations' })}
      </div>
      <div class="stack-md">
        ${sectionBlock('Science & education funding', budget
          ? `<div class="stack-sm">
              ${ministryRow({ key: 'science', label: 'Science & technology', share: shares.science || 0, amount: fmtCompactUsd(budget.ministries.science) })}
              ${ministryRow({ key: 'education', label: 'Education', share: shares.education || 0, amount: fmtCompactUsd(budget.ministries.education) })}
              <div class="ledger-list">
                ${ledgerRow('Combined share', esc(fmtPct(((shares.science || 0) + (shares.education || 0)) * 100, 1)))}
                ${ledgerRow('Combined monthly funding', esc(fmtCompactUsd((budget.ministries.science || 0) + (budget.ministries.education || 0)) + '/mo'))}
                ${ledgerRow('Monthly spending envelope', esc(fmtCompactUsd(budget.monthlySpending)))}
              </div>
            </div>`
          : '<div class="note-line">Complete GDP and fiscal baseline required to reallocate ministry funding.</div>',
          { iconName: 'budget', meta: 'Shares rebalance automatically' })}
        ${sectionBlock('Funding effects', `<div class="ledger-list">
          ${ledgerRow('Education share', esc(fmtPct((shares.education || 0) * 100, 1)))}
          ${ledgerRow('Science share', esc(fmtPct((shares.science || 0) * 100, 1)))}
          ${ledgerRow('Tech programme effect', esc(DEVELOPMENT_PROJECTS.filter((p) => p.type === 'research' || p.type === 'university').map((p) => `${p.name}: +${p.effect}`).join(' · ')))}
        </div>`, { iconName: 'technology' })}
        <button type="button" class="btn-primary" data-action="goto-projects">Open National Projects</button>
      </div>
    </div>
    ${noteLine('There is no separate R&D score in the simulation: technology and human capital capacity rise only when research and university projects complete. Ministry sliders reallocate the existing spending envelope and do not create new money.')}
  </div>`;
}

export const technologyWindow = {
  id: 'technology',
  title: 'Technology',
  subtitle: 'Innovation capacity, science funding and technology trade',
  icon: 'technology',
  size: 'wide',
  tabs: [],
  defaultState: () => ({}),
  headerTags(ctx) {
    const outcomes = ctx.country?.development?.policyOutcomes;
    return outcomes ? tag(`TECH ${fmtScore(outcomes.technologyCapacity || 0, 0)} · HUMAN CAPITAL ${fmtScore(outcomes.humanCapital || 0, 0)}`, 'blue') : '';
  },
  render(ctx) {
    if (!ctx.world) return emptyBox('technology', 'No active world', 'Start a campaign to view technology.');
    return overviewTab(ctx);
  },
  inputs: {
    ministry(ctx, st, value, el) {
      updateMinistryShare(ctx.country, el.dataset.ministry, value / 100);
      ctx.refreshChrome?.();
    }
  },
  actions: {
    'goto-projects'() {
      return { open: 'projects', openOptions: { key: 'projects', tab: 'catalog' } };
    }
  }
};
