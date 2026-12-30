/**
 * National Security window: police, special forces, intelligence, custom
 * institutions, internal incidents, national operations, budget, oversight
 * and security reporting. All readouts and actions come from the live
 * national-security engine and the shared window/component layers.
 */

import { icon } from '../icons.js?v=35';
import {
  esc, countryFlag, fmtCompactUsd, fmtCompactNum, fmtPct, fmtScore, meterClass
} from '../format.js?v=35';
import { renderLineChartSvg, renderBarCompareSvg, renderGaugeSvg } from '../charts.js?v=35';
import {
  dataTable, emptyBox, ledgerRow, meterBlock, noteLine, sectionBlock, segGroup,
  sliderControl, statTile, statGrid, tag
} from '../components.js?v=35';
import { formatMonth, nameOf, severityLabel } from './helpers.js?v=38';
import {
  ensureNationalSecurity, ensureInternalSecurityState, computeFinancials,
  calculateCustomUnitInitialCost, createCustomUnit, getEligibleResponders,
  getAvailableOptions, respondToIncident, generateInternalIncident,
  getThreatAssessmentSummary, startNationalOperation, produceIntelligenceReport,
  conductOversightReview, getOperationDefinition, pendingIncidentsForCountry,
  FINANCE_CATEGORIES, INITIAL_COST_CATEGORIES, RESPONSIBILITY_LABELS,
  LIMITATION_LABELS, SECURITY_METRICS, JURISDICTIONS, NATIONAL_OPERATIONS
} from '../../national-security.js?v=1';
import {
  INSTITUTION_TYPES, CUSTOM_UNIT_CATEGORIES, UNIT_LIMITATIONS, getLegalFramework
} from '../../security-data.js?v=1';

const TABS = [
  { id: 'overview', label: 'Security Overview', icon: 'shield' },
  { id: 'police', label: 'Police Institutions', icon: 'badge' },
  { id: 'special', label: 'Special Forces', icon: 'target' },
  { id: 'intelligence', label: 'Intelligence Agencies', icon: 'eye' },
  { id: 'creator', label: 'Custom Unit Creator', icon: 'plus' },
  { id: 'incidents', label: 'Internal Incidents', icon: 'crisis' },
  { id: 'operations', label: 'National Operations', icon: 'projects' },
  { id: 'budget', label: 'Budget & Personnel', icon: 'budget' },
  { id: 'oversight', label: 'Oversight & Accountability', icon: 'scale' },
  { id: 'reports', label: 'Security Reports', icon: 'news' }
];

const FINANCE_COLORS = {
  personnel: '#6C9BC8',
  training: '#63AE83',
  infrastructure: '#D5AC68',
  administration: '#8895A4',
  maintenance: '#C96B68',
  modernization: '#9B87C4',
  emergency: '#D68658'
};

const EFFECT_LABELS = {
  approval: 'Approval',
  stability: 'Stability',
  trustPolice: 'Police trust',
  publicTrustPolice: 'Police trust',
  trustGovernment: 'Gov. trust',
  publicTrustGovernment: 'Gov. trust',
  legitimacy: 'Legitimacy',
  institutionalLegitimacy: 'Legitimacy',
  publicSafety: 'Public safety',
  civilLiberties: 'Civil liberties',
  crimeIndex: 'Crime index',
  corruptionRisk: 'Corruption risk',
  scrutiny: 'Parliamentary scrutiny',
  parliamentaryScrutiny: 'Parliamentary scrutiny',
  reputation: 'Intl reputation',
  internationalReputation: 'Intl reputation',
  growth: 'Growth',
  readiness: 'Readiness',
  fiscalCostGdpShare: 'Fiscal cost'
};

const INVERSE_EFFECTS = new Set(['crimeIndex', 'corruptionRisk']);
const INVERSE_METRICS = new Set(SECURITY_METRICS.filter((metric) => metric.inverse).map((metric) => metric.id));

const APPROACH_META = {
  dialogue: { label: 'Dialogue & mediation', cls: 'blue' },
  deescalation: { label: 'Nonviolent de-escalation', cls: 'blue' },
  'public-order': { label: 'Public order', cls: 'blue' },
  investigation: { label: 'Investigation', cls: 'blue' },
  emergency: { label: 'Emergency response', cls: 'blue' },
  protective: { label: 'Protective security', cls: 'blue' },
  coercive: { label: 'Coercive enforcement', cls: 'warn' },
  exceptional: { label: 'Exceptional authorization', cls: 'danger' }
};

const REPORT_KIND_META = {
  'intelligence-report': { label: 'Intelligence assessment', cls: 'blue', filter: 'intelligence' },
  'incident-response': { label: 'Incident response', cls: '', filter: 'incidents' },
  'incident-escalated': { label: 'Incident escalated', cls: 'danger', filter: 'incidents' },
  'operation-authorized': { label: 'Operation authorized', cls: 'gold', filter: 'operations' },
  'operation-final': { label: 'Operation final report', cls: 'gold', filter: 'operations' },
  'oversight-review': { label: 'Oversight review', cls: 'warn', filter: 'accountability' },
  'institution-created': { label: 'Institution established', cls: 'pos', filter: 'institution' }
};

const LEVEL_FIELDS = [
  { field: 'recruitmentLevel', label: 'Recruitment investment' },
  { field: 'trainingLevel', label: 'Training investment' },
  { field: 'equipmentLevel', label: 'Equipment investment' },
  { field: 'infrastructureLevel', label: 'Infrastructure investment' }
];

function defaultCreatorState() {
  return {
    name: '',
    designation: '',
    categoryId: 'special-police-unit',
    parentId: 'independent',
    mission: '',
    jurisdiction: 'national',
    responsibilities: ['public-order'],
    limitations: ['no-political-policing', 'proportional-force-only', 'civilian-oversight', 'judicial-warrant-required', 'parliamentary-reporting'],
    personnelSize: '800',
    annualBudget: '25000000',
    recruitmentLevel: 3,
    trainingLevel: 3,
    equipmentLevel: 3,
    infrastructureLevel: 3,
    oversightAuthority: 'Parliamentary interior committee',
    activationConditions: 'Lawful tasking under statutory authority and an approved operational plan.'
  };
}

function toneTagClass(tone) {
  return tone === 'pos' ? 'pos' : tone === 'danger' ? 'danger' : tone === 'warn' ? 'warn' : tone === 'blue' ? 'blue' : '';
}

function toneColor(tone) {
  return tone === 'pos' ? '#63AE83' : tone === 'danger' ? '#C96B68' : tone === 'warn' ? '#D6A34F' : '#6C9BC8';
}

function readinessTone(value) {
  if (!Number.isFinite(value)) return 'warn';
  if (value >= 65) return 'pos';
  if (value < 45) return 'danger';
  return 'warn';
}

function metricTone(metricId, value) {
  if (!Number.isFinite(value)) return 'warn';
  if (INVERSE_METRICS.has(metricId)) return value <= 35 ? 'pos' : value >= 65 ? 'danger' : 'warn';
  return meterClass(value) === 'danger' ? 'danger' : meterClass(value);
}

function metricCls(metricId, value) {
  const tone = metricTone(metricId, value);
  return tone === 'danger' ? 'danger' : tone;
}

function fundingTag(status) {
  switch (status) {
    case 'critical-shortage': return tag('Critical shortage', 'danger');
    case 'shortage': return tag('Underfunded', 'warn');
    case 'surplus': return tag('Surplus', 'pos');
    case 'adequate': return tag('Adequately funded', 'pos');
    default: return tag('Baseline', 'blue');
  }
}

function effectEntries(effects) {
  if (!effects || typeof effects !== 'object') return [];
  return Object.entries(effects)
    .filter(([, value]) => typeof value === 'number' && Number.isFinite(value) && value !== 0)
    .map(([key, value]) => {
      if (key === 'fiscalCostGdpShare') {
        const pct = Math.abs(value) * 100;
        return {
          key,
          value,
          good: value < 0,
          bad: value > 0,
          text: `Fiscal cost ${pct >= 0.01 ? pct.toFixed(2) : pct.toFixed(3)}% of GDP`
        };
      }
      const label = EFFECT_LABELS[key] || key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
      const inverse = INVERSE_EFFECTS.has(key);
      const good = inverse ? value < 0 : value > 0;
      const abs = Math.abs(value);
      const num = abs >= 10 ? value.toFixed(0) : Number(value.toFixed(2)).toString();
      return { key, value, good, bad: !good, text: `${label} ${value > 0 ? '+' : ''}${num}` };
    });
}

function effectTags(effects) {
  const entries = effectEntries(effects);
  if (!entries.length) return tag('No modeled effect');
  return entries.map((entry) => tag(entry.text, entry.good ? 'pos' : 'danger')).join('');
}

function effectSummary(effects) {
  const entries = effectEntries(effects);
  if (!entries.length) return 'No modeled effect';
  return entries.map((entry) => entry.text).join(' · ');
}

function institutionGroup(inst) {
  return INSTITUTION_TYPES[inst.type]?.group || 'police';
}

function instTypeLabel(inst) {
  return inst.categoryLabel || INSTITUTION_TYPES[inst.type]?.label || inst.type || 'Institution';
}

function instIcon(inst) {
  return INSTITUTION_TYPES[inst.type]?.icon || 'shield';
}

function personnelText(inst) {
  if (Number.isFinite(inst.personnelSize)) return fmtCompactNum(inst.personnelSize);
  return 'Not publicly disclosed';
}

function jurisdictionLabel(id) {
  return JURISDICTIONS.find((item) => item.id === id)?.label || String(id || 'National jurisdiction');
}

function responsibilityLabel(id) {
  return RESPONSIBILITY_LABELS[id] || id;
}

function limitationLabel(id) {
  return LIMITATION_LABELS[id] || id;
}

function militaryRuleLabel(code) {
  if (code === 'terrorism-hostage-border-only') return 'Terrorism, hostage and border emergencies only, subject to law';
  if (code === 'exceptional-authorization') return 'Exceptional authorization after a declared legal emergency';
  return String(code || 'Restricted by legal framework');
}

function oversightModelLabel(model) {
  if (model === 'parliamentary') return 'Parliamentary oversight';
  if (model === 'mixed') return 'Joint parliamentary and judicial oversight';
  if (model === 'executive') return 'Executive inspectorate';
  return 'Civilian oversight';
}

function sortedInstitutions(list) {
  return [...list].sort((a, b) => Number(Boolean(a.custom)) - Number(Boolean(b.custom)));
}

function activeInstitutions(ns) {
  return sortedInstitutions((ns.institutions || []).filter((inst) => inst.status === 'active'));
}

function institutionSourceText(inst) {
  if (inst.custom) return 'Player-established custom institution';
  return inst.source || 'Publicly documented structure (compiled public summaries)';
}

function orgChartHtml(institutions) {
  if (!institutions.length) return noteLine('No institutions to chart.');
  const ids = new Set(institutions.map((inst) => inst.id));
  const children = new Map();
  for (const inst of institutions) {
    if (inst.parentId && ids.has(inst.parentId)) {
      if (!children.has(inst.parentId)) children.set(inst.parentId, []);
      children.get(inst.parentId).push(inst);
    }
  }
  const roots = institutions.filter((inst) => !inst.parentId || !ids.has(inst.parentId));
  const renderNode = (inst, depth = 0) => {
    const kids = children.get(inst.id) || [];
    return `<div class="org-node" style="--org-depth:${Math.min(depth, 4)}">
      <div class="org-node-head">
        <span class="org-node-name">${icon(instIcon(inst), 13)} ${esc(inst.name)}</span>
        <span class="org-node-meta">${esc(instTypeLabel(inst))}${Number.isFinite(inst.readiness) ? ` · readiness ${Math.round(inst.readiness)}` : ''}</span>
      </div>
      ${kids.length ? `<div class="org-children">${kids.map((child) => renderNode(child, depth + 1)).join('')}</div>` : ''}
    </div>`;
  };
  return `<div class="security-org-chart">${roots.map((root) => renderNode(root)).join('')}</div>`;
}

function institutionTable(ctx, list, selectedId) {
  const rows = list.map((inst) => {
    const selected = inst.id === selectedId;
    return `<tr class="${selected ? 'is-selected-row' : ''}">
      <td>
        <button type="button" class="link-btn" data-action="select-institution" data-id="${esc(inst.id)}">${esc(inst.name)}</button>
        <div class="cell-sub">${esc(inst.parent || 'Independent / direct executive oversight')}</div>
      </td>
      <td>${esc(instTypeLabel(inst))}${inst.custom ? ` ${tag('Custom', 'blue')}` : ''}${inst.type === 'military-sof' ? ` ${tag('Exceptional only', 'danger')}` : ''}</td>
      <td class="mono">${esc(inst.establishedYear ? String(inst.establishedYear) : '—')}</td>
      <td>${esc(personnelText(inst))}</td>
      <td class="mono">${esc(fmtCompactUsd(inst.monthlyOperatingCost || 0))}<div class="cell-sub">per month</div></td>
      <td>${meterBlock({ label: '', value: inst.readiness, pct: inst.readiness, cls: metricCls('readiness', inst.readiness), valueText: `${Math.round(inst.readiness || 0)} / 100` })}</td>
      <td>${fundingTag(inst.fundingStatus)}</td>
    </tr>`;
  });
  return dataTable(
    [{ label: 'Institution' }, { label: 'Category' }, { label: 'Est.' }, { label: 'Personnel' }, { label: 'Operating cost' }, { label: 'Readiness' }, { label: 'Funding' }],
    rows,
    { className: 'security-table' }
  );
}

function institutionDossierHtml(ctx, inst, ns) {
  const country = ctx.country;
  const legal = getLegalFramework(country, ns.legalFrameworkCode);
  const monthly = Number.isFinite(inst.monthlyOperatingCost) ? inst.monthlyOperatingCost : 0;
  const annual = Number.isFinite(inst.annualOperatingCost) ? inst.annualOperatingCost : monthly * 12;
  const history = (inst.readinessHistory || []).map((entry) => ({ label: formatMonth(entry.month), value: entry.readiness }));
  const capabilities = Array.isArray(inst.capabilities) ? inst.capabilities : [];
  const responsibilities = Array.isArray(inst.responsibilities) ? inst.responsibilities : [];
  const limitations = Array.isArray(inst.limitations) ? inst.limitations : [];
  const isMilitary = inst.type === 'military-sof';
  const parent = inst.parentId ? ns.institutions.find((item) => item.id === inst.parentId) : null;

  return sectionBlock('Institution dossier', `<div class="security-dossier">
    <div class="dossier-head">
      <div>
        <div class="dossier-title">${countryFlag(country)} ${esc(inst.name)}</div>
        <div class="dossier-sub">${esc(inst.designation ? `${inst.designation} · ` : '')}${esc(instTypeLabel(inst))} ${inst.custom ? tag('Custom institution', 'blue') : tag('Public baseline', 'gold')}</div>
      </div>
      <div class="tag-row">
        ${fundingTag(inst.fundingStatus)}
        ${tag(`Readiness ${Math.round(inst.readiness || 0)} / 100`, readinessTone(inst.readiness))}
        ${isMilitary ? tag('Exceptional authorization only', 'danger') : ''}
      </div>
    </div>
    <div class="dossier-grid">
      <div>
        <div class="field-label">General mission</div>
        <p class="dossier-text">${esc(inst.mission || 'Mission record unavailable.')}</p>
        <div class="field-label">Administrative structure</div>
        <p class="dossier-text">${esc(inst.structureSummary || 'Not publicly detailed in this strategic model.')}</p>
        <div class="field-label">Parent / reporting institution</div>
        <p class="dossier-text">${esc(parent ? parent.name : inst.parent || 'Independent / direct executive oversight')}</p>
        <div class="field-label">Oversight authority</div>
        <p class="dossier-text">${esc(inst.oversightAuthority || 'Not specified')}</p>
        <div class="field-label">Lawful activation conditions</div>
        <p class="dossier-text">${esc(inst.activationConditions || 'Lawful tasking under statutory authority.')}</p>
      </div>
      <div>
        <div class="ledger-list">
          ${ledgerRow('Established', esc(inst.establishedYear ? String(inst.establishedYear) : 'Unavailable / not publicly established'))}
          ${ledgerRow('Personnel', esc(personnelText(inst)))}
          ${ledgerRow('Jurisdiction', esc(jurisdictionLabel(inst.jurisdiction)))}
          ${ledgerRow('Monthly operating cost', esc(fmtCompactUsd(monthly)))}
          ${ledgerRow('Annual commitment', esc(fmtCompactUsd(annual)))}
          ${ledgerRow('Funding status', fundingTag(inst.fundingStatus))}
          ${ledgerRow('Efficiency', esc(Number.isFinite(inst.efficiency) ? `${Math.round(inst.efficiency)} / 100` : 'Pending monthly assessment'))}
          ${ledgerRow('Abstract capability levels', esc(`Recruit ${inst.recruitmentLevel ?? '—'}/5 · Training ${inst.trainingLevel ?? '—'}/5 · Equipment ${inst.equipmentLevel ?? '—'}/5 · Infrastructure ${inst.infrastructureLevel ?? '—'}/5`))}
        </div>
        <p class="note-line dossier-note">${esc(inst.annualCostNote || '')}</p>
      </div>
    </div>
    ${capabilities.length ? `<div class="field-label">High-level capabilities (abstract, non-operational)</div><div class="chip-row">${capabilities.map((capability) => `<span class="chip-static">${esc(capability)}</span>`).join('')}</div>` : ''}
    <div class="field-label">Lawful responsibilities</div>
    <div class="tag-row">${responsibilities.length ? responsibilities.map((item) => tag(responsibilityLabel(item))).join('') : tag('No responsibilities recorded')}</div>
    <div class="field-label">Legal limitations and safeguards</div>
    <div class="tag-row">${limitations.length ? limitations.map((item) => tag(limitationLabel(item), item === 'exceptional-authorization-only' ? 'danger' : '')).join('') : tag('No limitations recorded')}</div>
    ${isMilitary ? noteLine(legal.code === 'democratic'
      ? 'Democratic legal framework: military special-operations units cannot conduct ordinary domestic law enforcement and may only be deployed under declared exceptional legal authorization for legally defined terrorism, hostage or border emergencies.'
      : 'Military special-operations units are excluded from ordinary domestic law enforcement and require declared exceptional authorization consistent with the national legal framework.') : ''}
    <div class="field-label">Abstract recruitment & training standards</div>
    <p class="dossier-text">${esc(inst.recruitmentRequirement || 'Recruitment requirement not stated.')}</p>
    <p class="dossier-text">${esc(inst.trainingRequirement || 'Training requirement not stated.')}</p>
    <div class="field-label">Readiness trend</div>
    ${renderLineChartSvg(history, { height: 150, color: '#D5AC68', formatValue: (value) => value.toFixed(0), unitLabel: 'Readiness history', emptyMessage: 'Advance simulation time to populate readiness history.' })}
    <div class="dossier-foot">
      <span>Source: ${esc(institutionSourceText(inst))}${inst.establishedYearNote ? ` · ${esc(inst.establishedYearNote)}` : ''}</span>
      <button type="button" class="btn-ghost btn-sm" data-action="select-institution" data-id="${esc(inst.id)}">Close dossier</button>
    </div>
  </div>`, { iconName: instIcon(inst), meta: 'Strategic abstract profile — no operational procedures' });
}

function institutionGroupStats(list) {
  const totalMonthly = list.reduce((sum, inst) => sum + (Number.isFinite(inst.monthlyOperatingCost) ? inst.monthlyOperatingCost : 0), 0);
  const knownPersonnel = list.reduce((sum, inst) => sum + (Number.isFinite(inst.personnelSize) ? inst.personnelSize : 0), 0);
  const missingPersonnel = list.some((inst) => !Number.isFinite(inst.personnelSize));
  const avgReadiness = list.length ? list.reduce((sum, inst) => sum + (inst.readiness || 0), 0) / list.length : null;
  const shortages = list.filter((inst) => inst.fundingStatus === 'shortage' || inst.fundingStatus === 'critical-shortage').length;
  return { totalMonthly, knownPersonnel, missingPersonnel, avgReadiness, shortages };
}

function institutionGroupSection(ctx, st, group, { emptyTitle, emptyText, description }) {
  const country = ctx.country;
  const ns = ensureNationalSecurity(ctx.world, country);
  computeFinancials(ctx.world, country);
  const list = activeInstitutions(ns).filter((inst) => institutionGroup(inst) === group);
  const selected = list.find((inst) => inst.id === st.selectedInstitutionId) || null;
  const stats = institutionGroupStats(list);
  const legal = getLegalFramework(country, ns.legalFrameworkCode);

  if (!list.length) {
    return `<div class="stack-md">${emptyBox(group === 'special' ? 'target' : group === 'intelligence' ? 'eye' : 'badge', emptyTitle, emptyText)}</div>`;
  }

  const tiles = [
    statTile({ label: 'Institutions', value: String(list.length), accent: 'blue', sub: `${list.filter((inst) => inst.custom).length} custom` }),
    statTile({ label: 'Average readiness', value: stats.avgReadiness == null ? '—' : `${Math.round(stats.avgReadiness)} / 100`, sub: 'Composite abstract capability' }),
    statTile({ label: 'Monthly operating cost', value: fmtCompactUsd(stats.totalMonthly), sub: `${fmtCompactUsd(stats.totalMonthly * 12)} annual` }),
    statTile({ label: 'Known personnel', value: stats.knownPersonnel > 0 ? fmtCompactNum(stats.knownPersonnel) : '—', sub: stats.missingPersonnel ? 'Some public-baseline figures unavailable' : 'Authorized posts' }),
    statTile({ label: 'Funding pressure', value: String(stats.shortages), accent: stats.shortages ? 'gold' : '', valueClass: stats.shortages ? 'warn' : 'pos', sub: 'Institutions underfunded' })
  ];

  const specialNotes = group === 'special'
    ? sectionBlock('Exceptional deployment rules', `<div class="ledger-list">
        ${ledgerRow('Legal framework', esc(legal.label))}
        ${ledgerRow('Military domestic rule', esc(militaryRuleLabel(legal.militaryDomesticRule)))}
        ${ledgerRow('Oversight model', esc(oversightModelLabel(legal.oversight)))}
      </div>${noteLine('Military special-operations units are never ordinary police responders. They are only offered for an incident when the law permits exceptional authorization, the incident meets the severity threshold, and a declared legal basis exists.')}`, { iconName: 'scale' })
    : '';

  return `<div class="stack-md">
    ${description ? noteLine(description) : ''}
    <div class="grid-5">${tiles.join('')}</div>
    ${specialNotes}
    ${sectionBlock(group === 'special' ? 'Special forces & tactical institutions' : 'Police & public-safety institutions', `<div class="stack-md">${institutionTable(ctx, list, st.selectedInstitutionId)}${noteLine('Select an institution name to open its dossier. Public-baseline entries distinguish documented structure from modeled cost and readiness attributes.')}</div>`, { iconName: group === 'special' ? 'target' : 'badge', meta: `${list.length} active` })}
    ${selected ? institutionDossierHtml(ctx, selected, ns) : ''}
    ${sectionBlock('Institutional org chart', orgChartHtml(list), { iconName: 'layers', meta: 'Reporting relationships' })}
  </div>`;
}

function gaugeRowHtml(items) {
  return `<div class="security-gauges">${items.map((item) => renderGaugeSvg(item.value, { label: item.label, color: toneColor(item.tone), size: 92 })).join('')}</div>`;
}

function alertCardHtml(alert) {
  const sev = Number(alert.severity) || 3;
  return `<article class="alert-card sev-${sev}">
    <div class="alert-head">
      <div class="alert-title">${esc(alert.title || 'National security alert')}</div>
      <div class="tag-row">${tag(severityLabel(sev), sev >= 4 ? 'danger' : 'warn')}${tag(String(alert.confidence || 'moderate').toUpperCase(), alert.confidence === 'high' ? 'pos' : alert.confidence === 'low' ? 'warn' : 'blue')}</div>
    </div>
    <div class="alert-meta">${esc(formatMonth(alert.month))} · ${esc(String(alert.type || 'security').replace(/-/g, ' '))}</div>
    <p class="alert-summary">${esc(alert.summary || '')}</p>
  </article>`;
}

function confidenceTag(report) {
  const confidence = String(report.confidence || 'moderate');
  const cls = confidence === 'high' ? 'pos' : confidence === 'low' ? 'warn' : 'blue';
  const tags = [tag(`Confidence: ${confidence}`, cls)];
  if (Number.isFinite(report.reliabilityPct)) tags.push(tag(`Reliability ${Math.round(report.reliabilityPct)}%`, report.reliabilityPct >= 70 ? 'pos' : report.reliabilityPct >= 45 ? 'warn' : 'danger'));
  return tags.join('');
}

function reportCardHtml(ctx, report, { compact = false } = {}) {
  const meta = REPORT_KIND_META[report.kind] || { label: String(report.kind || 'Security report').replace(/-/g, ' '), cls: '', filter: 'other' };
  const findings = Array.isArray(report.findings) ? report.findings : [];
  const target = report.targetCountryId ? nameOf(ctx, report.targetCountryId) : null;
  const diplomatic = report.diplomaticEffect && Number.isFinite(report.diplomaticEffect.relationDelta)
    ? `Diplomatic effect: relations with ${report.targetCountryId ? nameOf(ctx, report.targetCountryId) : target || 'foreign partner'} shifted ${report.diplomaticEffect.relationDelta > 0 ? '+' : ''}${report.diplomaticEffect.relationDelta}.`
    : '';
  return `<article class="security-report kind-${esc(meta.filter)}">
    <div class="report-head">
      <div>
        <div class="report-title">${esc(report.title || 'Security report')}</div>
        <div class="report-meta">
          <span>${esc(formatMonth(report.month))}</span>
          <span>${esc(meta.label)}</span>
          ${report.type ? `<span>${esc(String(report.type).replace(/-/g, ' '))}</span>` : ''}
          ${report.sourceInstitutionName ? `<span>Source: ${esc(report.sourceInstitutionName)}</span>` : ''}
          ${report.targetCountryId ? `<span>Target: ${esc(target || report.targetCountryId)}</span>` : ''}
          ${report.institutionId && !report.sourceInstitutionName ? `<span>Institution: ${esc(String(report.institutionId).split(':').pop())}</span>` : ''}
        </div>
      </div>
      <div class="tag-row">${tag(severityLabel(report.severity), (report.severity || 2) >= 4 ? 'danger' : 'warn')}${tag(meta.label, meta.cls)}</div>
    </div>
    <p class="report-summary">${esc(report.summary || '')}</p>
    ${report.kind === 'intelligence-report' ? `<div class="tag-row report-tags">${confidenceTag(report)}${report.accurate === false ? tag('Potentially inaccurate', 'danger') : ''}${report.delayed ? tag('Delayed reporting', 'warn') : ''}${report.incomplete ? tag('Incomplete picture', 'warn') : ''}${report.accurate === true ? tag('Assessed accurate', 'pos') : ''}</div>` : ''}
    ${!compact && findings.length ? `<ul class="report-findings">${findings.map((finding) => `<li>${esc(finding)}</li>`).join('')}</ul>` : ''}
    ${!compact && report.recommendation ? `<p class="report-recommendation"><b>Recommendation:</b> ${esc(report.recommendation)}</p>` : ''}
    ${report.effects && Object.keys(report.effects).length ? `<div class="tag-row report-effects">${effectTags(report.effects)}</div>` : ''}
    ${diplomatic ? `<p class="report-diplomatic">${esc(diplomatic)}</p>` : ''}
  </article>`;
}

function overviewTab(ctx, st) {
  const country = ctx.country;
  const ns = ensureNationalSecurity(ctx.world, country);
  const internal = ensureInternalSecurityState(ctx.world);
  const fin = computeFinancials(ctx.world, country);
  const summary = getThreatAssessmentSummary(ctx.world, country) || { latest: [], alerts: [], activeIncidents: [], threatLevel: 0 };
  const pending = pendingIncidentsForCountry(ctx.world, country.id);
  const list = activeInstitutions(ns);
  const ops = internal.operations.filter((op) => op.countryId === String(country.id));
  const activeOps = ops.filter((op) => op.status === 'active');
  const alertsAll = internal.alerts.filter((alert) => alert.countryId === String(country.id));
  const reports = internal.reports.filter((report) => report.countryId === String(country.id));
  const legal = getLegalFramework(country, ns.legalFrameworkCode);
  const metrics = ns.metrics;

  const gauges = gaugeRowHtml([
    { label: 'Threat level', value: summary.threatLevel, tone: summary.threatLevel >= 65 ? 'danger' : summary.threatLevel >= 40 ? 'warn' : 'pos' },
    { label: 'Public safety', value: metrics.publicSafety, tone: metricTone('publicSafety', metrics.publicSafety) },
    { label: 'Police trust', value: metrics.publicTrustPolice, tone: metricTone('publicTrustPolice', metrics.publicTrustPolice) },
    { label: 'Institutional efficiency', value: fin.efficiency, tone: fin.efficiency >= 65 ? 'pos' : fin.efficiency >= 45 ? 'warn' : 'danger' }
  ]);

  const stats = statGrid([
    { label: 'Security envelope', value: fin.envelope != null ? fmtCompactUsd(fin.envelope) : 'Pending baseline', sub: fin.annualEnvelope != null ? `${fmtCompactUsd(fin.annualEnvelope)} annual` : 'Requires GDP baseline', accent: 'gold' },
    { label: 'Planned commitment', value: fmtCompactUsd(fin.totalCommitment), sub: `Institutions ${fmtCompactUsd(fin.totalPlanned)} · Ops ${fmtCompactUsd(fin.operationsMonthly)}` },
    { label: 'Funding ratio', value: fin.fundingRatio != null ? fmtPct(fin.fundingRatio * 100, 0) : '—', sub: fin.shortage > 0 ? `Shortfall ${fmtCompactUsd(fin.shortage)}` : fin.availableHeadroom != null ? `Headroom ${fmtCompactUsd(fin.availableHeadroom)}` : 'Awaiting budget baseline', valueClass: fin.fundingRatio != null && fin.fundingRatio < 0.85 ? 'warn' : '' },
    { label: 'Active institutions', value: String(list.length), accent: 'blue', sub: `${list.filter((inst) => inst.custom).length} custom · ${list.filter((inst) => inst.type === 'military-sof').length} military SOF` },
    { label: 'Pending incidents', value: String(pending.length), accent: pending.length ? 'gold' : '', valueClass: pending.length ? 'warn' : 'pos', sub: pending.length ? 'Awaiting lawful response' : 'Incident desk clear' },
    { label: 'Active operations', value: String(activeOps.length), sub: `${ops.filter((op) => op.status === 'completed').length} completed to date` },
    { label: 'Security alerts', value: String(alertsAll.length), valueClass: summary.alerts.some((alert) => (alert.severity || 0) >= 4) ? 'warn' : '', sub: 'Intelligence & assessment alerts' },
    { label: 'Incidents handled', value: String(ns.incidentsHandled || 0), sub: `${ns.operationsCompleted || 0} operations completed` }
  ], 4);

  const threatPanel = sectionBlock('Threat picture', `<div class="grid-2">
    <div class="stack-sm">
      ${gauges}
      <div class="ledger-list">
        ${ledgerRow('Legal framework', esc(legal.label))}
        ${ledgerRow('Oversight model', esc(oversightModelLabel(legal.oversight)))}
        ${ledgerRow('Structure source', esc(ns.structureLabel || 'Publicly documented baseline and modeled template'))}
      </div>
      ${noteLine('Strategic national-security readouts are abstract and non-operational. They summarize lawful institutions, budget pressure, incidents and public outcomes rather than tactical methods.')}
    </div>
    <div class="stack-sm">
      <div class="field-label">Latest assessments</div>
      ${summary.latest.length
        ? summary.latest.map((report) => reportCardHtml(ctx, report, { compact: true })).join('')
        : `<p class="note-line">No intelligence assessments yet. Commission one from the Intelligence Agencies tab.</p>`}
      <div class="tag-row"><button type="button" class="btn-ghost btn-sm" data-action="goto-tab" data-tab="intelligence">Open intelligence desk</button><button type="button" class="btn-ghost btn-sm" data-action="goto-tab" data-tab="reports">View all reports</button></div>
    </div>
  </div>`, { iconName: 'shield', meta: `${summary.threatLevel} / 100 composite threat` });

  const metricsHtml = `<div class="grid-2 security-metric-grid">${SECURITY_METRICS.map((metric) => meterBlock({
    label: metric.label,
    value: metrics[metric.id],
    pct: metrics[metric.id],
    cls: metricCls(metric.id, metrics[metric.id]),
    valueText: `${fmtScore(metrics[metric.id], 1)} / 100`
  })).join('')}</div>`;

  const pendingList = pending.length
    ? pending.slice(0, 4).map((incident) => `<button type="button" class="quick-row" data-action="goto-tab" data-tab="incidents" data-incident="${esc(incident.id)}">
        <span>${esc(incident.title)}</span>
        <span class="tag-row">${tag(severityLabel(incident.severity), incident.severity >= 4 ? 'danger' : 'warn')}${tag(`Due ${formatMonth(incident.deadlineMonth)}`, '')}</span>
      </button>`).join('')
    : `<p class="note-line">No pending internal incidents.</p>`;

  const alertsHtml = summary.alerts.length
    ? summary.alerts.slice(0, 3).map(alertCardHtml).join('')
    : `<p class="note-line">No national security alerts on file.</p>`;

  const opsHtml = activeOps.length
    ? activeOps.slice(0, 3).map((op) => `<div class="op-mini">
        <div class="op-mini-head"><span>${esc(op.name)}</span><span class="mono">${Math.round(op.progress || 0)}%</span></div>
        <div class="progress-track"><div class="progress-fill" style="width:${Math.max(0, Math.min(100, op.progress || 0)).toFixed(1)}%"></div></div>
        <div class="op-mini-meta">Month ${Math.min(op.monthsCompleted + 1, op.durationMonths)} of ${op.durationMonths} · ${esc(fmtCompactUsd(op.spent))} of ${esc(fmtCompactUsd(op.totalBudget))} spent</div>
      </div>`).join('')
    : `<p class="note-line">No national operations are active.</p>`;

  const recentReports = [...reports].reverse().slice(0, 4);

  return `<div class="stack-md">
    ${stats}
    ${threatPanel}
    <div class="grid-2">
      ${sectionBlock('Public safety, trust & accountability indicators', metricsHtml, { iconName: 'stability', meta: 'Live simulation metrics' })}
      <div class="stack-md">
        ${sectionBlock('Incident watch', pendingList, { iconName: 'crisis', meta: `${pending.length} pending` })}
        ${sectionBlock('National security alerts', alertsHtml, { iconName: 'warning', meta: `${alertsAll.length} on file` })}
        ${sectionBlock('Active national operations', opsHtml, { iconName: 'projects', meta: `${activeOps.length} active` })}
      </div>
    </div>
    ${sectionBlock('Institutional org chart', orgChartHtml(list), { iconName: 'layers', meta: `${list.length} active institutions across police, special forces and intelligence` })}
    ${sectionBlock('Recent security reports', recentReports.length
      ? recentReports.map((report) => reportCardHtml(ctx, report, { compact: true })).join('')
      : `<p class="note-line">Security reports appear after incidents, operations, intelligence assessments and oversight reviews.</p>`, { iconName: 'news', meta: `${reports.length} total` })}
  </div>`;
}

function intelligenceTab(ctx, st) {
  const country = ctx.country;
  const ns = ensureNationalSecurity(ctx.world, country);
  const internal = ensureInternalSecurityState(ctx.world);
  computeFinancials(ctx.world, country);
  const legal = getLegalFramework(country, ns.legalFrameworkCode);
  const list = activeInstitutions(ns).filter((inst) => institutionGroup(inst) === 'intelligence');
  const selected = list.find((inst) => inst.id === st.selectedInstitutionId) || null;
  const stats = institutionGroupStats(list);
  const summary = getThreatAssessmentSummary(ctx.world, country) || { latest: [], alerts: [], activeIncidents: [], threatLevel: 0 };
  const intelReports = internal.reports.filter((report) => report.countryId === String(country.id) && report.kind === 'intelligence-report').slice().reverse();
  const alertsAll = internal.alerts.filter((alert) => alert.countryId === String(country.id));
  const assessmentsThisMonth = ns.lastIntelligenceMonth === ctx.month;
  const canCommission = list.length > 0 && !assessmentsThisMonth;

  const tiles = [
    statTile({ label: 'Intelligence agencies', value: String(list.length), accent: 'blue', sub: `${list.filter((inst) => inst.custom).length} custom` }),
    statTile({ label: 'Average readiness', value: stats.avgReadiness == null ? '—' : `${Math.round(stats.avgReadiness)} / 100`, sub: 'Abstract analytical capacity' }),
    statTile({ label: 'Monthly cost', value: fmtCompactUsd(stats.totalMonthly), sub: `${fmtCompactUsd(stats.totalMonthly * 12)} annual` }),
    statTile({ label: 'Active alerts', value: String(alertsAll.length), valueClass: alertsAll.some((alert) => (alert.severity || 0) >= 4) ? 'warn' : '', sub: 'Severity 3+ warnings' }),
    statTile({ label: 'Last assessment', value: ns.lastIntelligenceMonth ? formatMonth(ns.lastIntelligenceMonth) : '—', sub: assessmentsThisMonth ? 'Completed this month' : 'Available to commission' })
  ];

  const toolbar = sectionBlock('Intelligence assessment desk', `<div class="security-toolbar">
      <div class="stack-sm">
        <div class="tag-row">${tag(legal.label, 'blue')}${tag(oversightModelLabel(legal.oversight), '')}${summary.threatLevel >= 65 ? tag('High threat environment', 'danger') : summary.threatLevel >= 40 ? tag('Elevated threat environment', 'warn') : tag('Guarded threat environment', 'pos')}</div>
        <span class="note-line">Assessments are deliberately imperfect strategic products: they carry confidence and reliability ratings and can be incomplete, delayed or inaccurate. Foreign-influence findings can have diplomatic consequences.</span>
      </div>
      <button type="button" class="btn-primary" data-action="request-intel" ${canCommission ? '' : 'disabled'}>Commission intelligence assessment</button>
    </div>
    ${!list.length ? noteLine('No active intelligence or counterintelligence institution is available. Establish or create one to commission assessments.') : assessmentsThisMonth ? noteLine('An intelligence assessment has already been produced this month. The next becomes available after monthly processing.') : ''}`, { iconName: 'eye', meta: assessmentsThisMonth ? 'Monthly desk completed' : 'Ready for tasking' });

  const threatBlock = `<div class="grid-2">
    <div class="stack-sm">
      ${gaugeRowHtml([
        { label: 'Composite threat', value: summary.threatLevel, tone: summary.threatLevel >= 65 ? 'danger' : summary.threatLevel >= 40 ? 'warn' : 'pos' },
        { label: 'Pending incidents', value: Math.min(100, summary.activeIncidents.length * 20), tone: summary.activeIncidents.length ? 'warn' : 'pos' }
      ])}
      <div class="ledger-list">
        ${ledgerRow('Pending incidents', esc(String(summary.activeIncidents.length)))}
        ${ledgerRow('Alerts on file', esc(String(alertsAll.length)))}
        ${ledgerRow('Intelligence reports', esc(String(intelReports.length)))}
        ${ledgerRow('Reliability model', esc('High / moderate / low confidence with reliability %'))}
      </div>
    </div>
    <div class="stack-sm">
      <div class="field-label">Available national security alerts</div>
      ${summary.alerts.length ? summary.alerts.slice(0, 4).map(alertCardHtml).join('') : `<p class="note-line">No alerts currently flagged. Alerts appear when an assessment identifies a serious threat or foreign-influence indicator.</p>`}
    </div>
  </div>`;

  const latestBlock = intelReports.length
    ? intelReports.slice(0, 4).map((report) => reportCardHtml(ctx, report)).join('')
    : emptyBox('eye', 'No intelligence assessments yet', 'Commission an assessment to receive a threat estimate with confidence and reliability ratings.');

  return `<div class="stack-md">
    <div class="grid-4">${tiles.join('')}</div>
    ${toolbar}
    ${sectionBlock('Threat assessment summary', threatBlock, { iconName: 'warning', meta: 'Strategic warning picture' })}
    ${sectionBlock('Intelligence agencies', list.length ? `<div class="stack-md">${institutionTable(ctx, list, st.selectedInstitutionId)}${noteLine('Select an institution to open its dossier. Agency structures follow publicly documented baselines or a transparent modeled template for countries without curated public entries.')}</div>` : noteLine('No intelligence agencies are currently active.'), { iconName: 'eye', meta: `${list.length} agencies` })}
    ${selected ? institutionDossierHtml(ctx, selected, ns) : ''}
    ${list.length ? sectionBlock('Intelligence org chart', orgChartHtml(list), { iconName: 'layers' }) : ''}
    ${sectionBlock('Latest intelligence reports', latestBlock, { iconName: 'news', meta: `${intelReports.length} intelligence assessments` })}
  </div>`;
}

function collectCreatorFields(root, st) {
  const c = st.creator;
  if (!root) return;
  root.querySelectorAll('[data-creator-field]').forEach((el) => {
    c[el.dataset.creatorField] = el.value;
  });
  root.querySelectorAll('input[data-slider="creator-level"]').forEach((el) => {
    c[el.dataset.creatorLevel] = Number(el.value);
  });
}

function levelSliderHtml(label, field, value) {
  const out = `creator-${field}`;
  const actual = Number.isFinite(Number(value)) ? Number(value) : 0;
  return `<div class="slider-control">
    <div class="slider-head"><span>${esc(label)}</span><b data-slider-out="${esc(out)}">${esc(String(actual))}/5</b></div>
    <input class="gs-slider" type="range" data-slider="creator-level" data-creator-level="${esc(field)}" data-out="${esc(out)}" data-suffix="/5" data-base="5" min="0" max="5" step="1" value="${esc(String(actual))}">
  </div>`;
}

function creatorFieldHtml(label, name, value, { type = 'text', hint = '' } = {}) {
  return `<div class="form-field">
    <label class="field-label" for="creator-${esc(name)}">${esc(label)}</label>
    <input class="gs-input" id="creator-${esc(name)}" type="${esc(type)}" data-change="creator-field" data-creator-field="${esc(name)}" value="${esc(value ?? '')}" ${type === 'number' ? 'min="0" step="1"' : ''}>
    ${hint ? `<span class="field-help">${esc(hint)}</span>` : ''}
  </div>`;
}

function creatorPreviewHtml(ctx, country, st) {
  const creator = st.creator;
  const annual = Number(creator.annualBudget);
  const safeAnnual = Number.isFinite(annual) && annual > 0 ? annual : 0;
  const levels = {
    recruitmentLevel: Number(creator.recruitmentLevel ?? 3),
    trainingLevel: Number(creator.trainingLevel ?? 3),
    infrastructureLevel: Number(creator.infrastructureLevel ?? 3),
    equipmentLevel: Number(creator.equipmentLevel ?? 3)
  };
  const initial = calculateCustomUnitInitialCost(safeAnnual, levels);
  const monthly = safeAnnual / 12;
  const fin = computeFinancials(ctx.world, country);
  const projectedPlanned = (fin.totalPlanned || 0) + monthly;
  const projectedRatio = fin.envelope != null && projectedPlanned > 0 ? fin.envelope / projectedPlanned : null;
  const annualRevenue = fin.monthlyRevenue != null ? fin.monthlyRevenue * 12 : null;
  const costPressure = annualRevenue != null && safeAnnual > annualRevenue * 0.03;
  const gdp = country.economy?.gdp;
  const gdpPct = Number.isFinite(gdp) && gdp > 0 && safeAnnual > 0 ? (safeAnnual / gdp) * 100 : null;
  const category = CUSTOM_UNIT_CATEGORIES.find((item) => item.id === creator.categoryId) || CUSTOM_UNIT_CATEGORIES[0];

  const breakdownRows = INITIAL_COST_CATEGORIES.map((item) => ledgerRow(item.label, `<span class="mono">${esc(fmtCompactUsd(initial.breakdown[item.id] || 0))}</span>`)).join('');

  return sectionBlock('Cost & budget preview', `<div class="stack-md">
    <div class="grid-3">
      ${statTile({ label: 'Initial establishment cost', value: fmtCompactUsd(initial.total), sub: 'Charged immediately to treasury', accent: 'gold' })}
      ${statTile({ label: 'Monthly operating cost', value: fmtCompactUsd(monthly), sub: 'Recurring commitment' })}
      ${statTile({ label: 'Annual budget', value: fmtCompactUsd(safeAnnual), sub: gdpPct != null ? `${fmtPct(gdpPct, 3)} of GDP (max 5%)` : 'GDP baseline pending' })}
    </div>
    <div class="ledger-list">${breakdownRows}
      ${ledgerRow('Total initial cost', `<b class="mono gold">${esc(fmtCompactUsd(initial.total))}</b>`)}
      ${ledgerRow('Projected security funding ratio', esc(projectedRatio == null ? 'Pending budget baseline' : fmtPct(projectedRatio * 100, 0)))}
    </div>
    ${projectedRatio != null ? meterBlock({ label: 'Projected funding ratio after establishment', value: Math.min(projectedRatio, 1.5) * 100, pct: Math.min(projectedRatio, 1.5) / 1.5 * 100, cls: projectedRatio < 0.85 ? 'danger' : projectedRatio > 1.08 ? 'pos' : 'warn', valueText: fmtPct(projectedRatio * 100, 0) }) : ''}
    ${costPressure ? noteLine('Budget pressure warning: this annual budget exceeds 3% of modeled annual national revenue. Approval and government trust may decline after establishment.') : ''}
    ${category ? noteLine(`Category mandate: ${category.label}. Lawful responsibilities are restricted to the category's permitted set; use of the unit beyond that set is not offered in incident response.`) : ''}
  </div>`, { iconName: 'budget', meta: 'Initial cost, recurring commitment and funding impact' });
}

function lastCreatedHtml(ctx, st) {
  const created = st.lastCreated;
  if (!created) return '';
  const breakdown = INITIAL_COST_CATEGORIES.map((item) => `<span class="tag">${esc(item.label)} ${esc(fmtCompactUsd(created.breakdown?.[item.id] || 0))}</span>`).join('');
  return sectionBlock('Institution established', `<div class="stack-sm">
    <div class="feedback-bar is-ok">${esc(created.name)}${created.designation ? ` (${esc(created.designation)})` : ''} is now active and funded from the national security budget.</div>
    <div class="ledger-list">
      ${ledgerRow('Initial cost charged', `<span class="mono">${esc(fmtCompactUsd(created.initialCost))}</span>`)}
      ${ledgerRow('Monthly operating cost', `<span class="mono">${esc(fmtCompactUsd(created.monthlyOperatingCost))}</span>`)}
      ${ledgerRow('Annual commitment', `<span class="mono">${esc(fmtCompactUsd(created.annualBudget))}</span>`)}
      ${ledgerRow('Initial readiness', esc(`${created.readiness} / 100`))}
      ${ledgerRow('Cost pressure', created.costPressure ? tag('High budget pressure', 'warn') : tag('Within normal range', 'pos'))}
    </div>
    <div class="tag-row">${breakdown}</div>
    <div class="tag-row">${effectTags(created.effects)}</div>
    <div class="tag-row">
      <button type="button" class="btn-ghost btn-sm" data-action="goto-tab" data-tab="police">View police institutions</button>
      <button type="button" class="btn-ghost btn-sm" data-action="goto-tab" data-tab="budget">Review budget impact</button>
    </div>
  </div>`, { iconName: 'badge', meta: 'Report filed in Security Reports' });
}

function creatorTab(ctx, st) {
  const country = ctx.country;
  const ns = ensureNationalSecurity(ctx.world, country);
  computeFinancials(ctx.world, country);
  const creator = st.creator;
  const activeInstitutionsList = activeInstitutions(ns);
  const category = CUSTOM_UNIT_CATEGORIES.find((item) => item.id === creator.categoryId) || CUSTOM_UNIT_CATEGORIES[0];
  const allowedResponsibilities = category.allowedResponsibilities || [];
  const isMilitaryCategory = category.type === 'military-sof';

  const categoryCards = `<div class="option-card-grid creator-category-grid">${CUSTOM_UNIT_CATEGORIES.map((item) => `<button type="button" class="option-card ${item.id === category.id ? 'active' : ''}" data-action="creator-set" data-field="categoryId" data-value="${esc(item.id)}">
    <strong>${esc(item.label)}</strong>
    <span>${esc(item.description || 'Lawful mandate: ' + (item.allowedResponsibilities || []).map(responsibilityLabel).join(', '))}</span>
  </button>`).join('')}</div>`;

  const parentGrid = `<div class="pick-grid">
    <button type="button" class="pick-btn ${creator.parentId === 'independent' ? 'active' : ''}" data-action="creator-set" data-field="parentId" data-value="independent">Independent / direct executive oversight</button>
    ${activeInstitutionsList.map((inst) => `<button type="button" class="pick-btn ${creator.parentId === inst.id ? 'active' : ''}" data-action="creator-set" data-field="parentId" data-value="${esc(inst.id)}">${esc(inst.name)}<span>${esc(instTypeLabel(inst))}</span></button>`).join('')}
  </div>`;

  const jurisdictionGrid = `<div class="pick-grid">${JURISDICTIONS.map((item) => `<button type="button" class="pick-btn ${creator.jurisdiction === item.id ? 'active' : ''}" data-action="creator-set" data-field="jurisdiction" data-value="${esc(item.id)}">${esc(item.label)}</button>`).join('')}</div>`;

  const responsibilityChips = `<div class="chip-row">${allowedResponsibilities.map((id) => `<button type="button" class="chip-toggle ${creator.responsibilities.includes(id) ? 'active' : ''}" data-action="creator-toggle" data-field="responsibilities" data-value="${esc(id)}">${esc(responsibilityLabel(id))}</button>`).join('')}</div>`;

  const limitationChips = `<div class="chip-row">${UNIT_LIMITATIONS.map((item) => {
    const required = isMilitaryCategory && item.id === 'exceptional-authorization-only';
    const active = creator.limitations.includes(item.id);
    return `<button type="button" class="chip-toggle ${active ? 'active' : ''} ${required ? 'required' : ''}" data-action="creator-toggle" data-field="limitations" data-value="${esc(item.id)}" title="${esc(item.description)}">${esc(item.label)}${required ? ' · required' : ''}</button>`;
  }).join('')}</div>${isMilitaryCategory ? noteLine('Military special-operations categories must retain the exceptional-authorization-only limitation. This unit will not be offered for ordinary domestic incidents.') : ''}`;

  const levelsHtml = `<div class="grid-2">${LEVEL_FIELDS.map((item) => levelSliderHtml(item.label, item.field, creator[item.field] ?? 3)).join('')}</div>${noteLine('Investment levels are abstract capability attributes from 0 to 5. Higher levels raise initial establishment cost, readiness and the modelled monthly cost breakdown; they do not represent real training or operational standards.')}`;

  return `<div class="stack-md">
    ${lastCreatedHtml(ctx, st)}
    ${sectionBlock('Create a custom security institution', `<div class="stack-md">
      <p class="note-line">Design a lawful national-security institution with a real budget, personnel, oversight and activation rules. Creation charges an immediate establishment cost and a recurring monthly commitment; the unit then participates in incident response and national operations only where its legal mandate and jurisdiction allow.</p>
      <div class="field-label">Unit category</div>
      ${categoryCards}
      <div class="creator-grid">
        ${creatorFieldHtml('Unit name', 'name', creator.name, { hint: '3–90 characters; must be unique among active institutions' })}
        ${creatorFieldHtml('Official designation', 'designation', creator.designation, { hint: 'Short official abbreviation or title' })}
        ${creatorFieldHtml('Organizational size (personnel)', 'personnelSize', creator.personnelSize, { type: 'number', hint: '10–500,000 personnel' })}
        ${creatorFieldHtml('Annual budget (USD)', 'annualBudget', creator.annualBudget, { type: 'number', hint: 'Charged monthly; cannot exceed 5% of GDP' })}
      </div>
      <div class="form-field">
        <label class="field-label" for="creator-mission">General mission</label>
        <textarea class="gs-input" id="creator-mission" rows="2" data-change="creator-field" data-creator-field="mission">${esc(creator.mission)}</textarea>
        <span class="field-help">At least 8 characters describing the lawful general purpose.</span>
      </div>
      <div class="field-label">Parent institution</div>
      ${parentGrid}
      <div class="field-label">Legal jurisdiction</div>
      ${jurisdictionGrid}
      <div class="field-label">Lawful responsibilities <span class="field-help-inline">Only responsibilities permitted for ${esc(category.label)} are shown.</span></div>
      ${responsibilityChips}
      <div class="field-label">Legal limitations & safeguards</div>
      ${limitationChips}
      <div class="field-label">Training & capability investment</div>
      ${levelsHtml}
      <div class="creator-grid">
        ${creatorFieldHtml('Oversight authority', 'oversightAuthority', creator.oversightAuthority, { hint: 'Independent body, committee or judicial authority' })}
        ${creatorFieldHtml('Lawful activation conditions', 'activationConditions', creator.activationConditions, { hint: 'When and under whose authority the unit may be tasked' })}
      </div>
      <div class="tag-row">
        <button type="button" class="btn-primary" data-action="create-unit">Establish institution</button>
        <button type="button" class="btn-ghost" data-action="creator-reset">Clear form</button>
      </div>
    </div>`, { iconName: 'plus', meta: `${activeInstitutionsList.length} / 24 institutions active` })}
    ${creatorPreviewHtml(ctx, country, st)}
  </div>`;
}

function incidentOptionHtml(incident, option, chosenOption) {
  const approach = APPROACH_META[option.approach] || { label: String(option.approach || 'Response'), cls: '' };
  const active = chosenOption?.id === option.id;
  return `<button type="button" class="incident-option ${active ? 'active' : ''}" data-action="incident-option" data-incident="${esc(incident.id)}" data-option="${esc(option.id)}" ${option.available ? '' : 'disabled'}>
    <div class="incident-option-head">
      <span class="incident-option-title">${esc(option.label)}</span>
      <span class="tag-row">
        ${option.recommended ? tag('Recommended', 'gold') : ''}
        ${option.requiresExceptional ? tag('Exceptional authorization', 'danger') : tag(approach.label, approach.cls)}
        ${tag(`${option.chance ?? '—'}% est. success`)}
      </span>
    </div>
    <div class="incident-option-sub">${esc(option.summary || '')}</div>
    <div class="incident-option-outcome">
      <span><b>If successful:</b> ${esc(effectSummary(option.effects?.success))}</span>
      <span><b>If it fails:</b> ${esc(effectSummary(option.effects?.failure))}</span>
    </div>
    ${option.available
      ? `<div class="incident-option-eligible">${option.eligibleCount} legally eligible institution${option.eligibleCount === 1 ? '' : 's'} available</div>`
      : `<div class="incident-option-reason">Unavailable: ${esc(option.reason || 'Legal conditions are not met.')}</div>`}
  </button>`;
}

function incidentPendingCard(ctx, st, incident, focused) {
  const options = getAvailableOptions(ctx.world, ctx.country, incident);
  const choice = st.incidentChoice?.[incident.id] || {};
  const chosenOption = options.find((option) => option.id === choice.optionId && option.available) || null;
  const eligible = chosenOption ? getEligibleResponders(ctx.world, ctx.country, incident, chosenOption) : [];
  const selectedInstId = eligible.some((item) => item.institution.id === choice.institutionId)
    ? choice.institutionId
    : eligible[0]?.institution.id || null;
  const sev = Number(incident.severity) || 2;

  const optionsHtml = options.map((option) => incidentOptionHtml(incident, option, chosenOption)).join('');
  const respondersHtml = chosenOption
    ? eligible.length
      ? `<div class="responder-grid">${eligible.map((item) => {
          const inst = item.institution;
          const active = inst.id === selectedInstId;
          return `<button type="button" class="responder-card ${active ? 'active' : ''}" data-action="incident-responder" data-incident="${esc(incident.id)}" data-institution="${esc(inst.id)}">
            <div class="responder-head"><strong>${esc(inst.name)}</strong><span class="mono">${Math.round(item.readiness)}</span></div>
            <div class="responder-meta">${esc(instTypeLabel(inst))} · ${esc(jurisdictionLabel(inst.jurisdiction))}</div>
            <div class="responder-meta">${esc(item.legalBasis)}</div>
            <div class="responder-note">${esc(item.note || '')}</div>
            ${item.exceptional ? `<div class="responder-warning">${tag('Exceptional legal authorization', 'danger')}</div>` : ''}
          </button>`;
        }).join('')}</div>${chosenOption.requiresExceptional ? noteLine('Exceptional deployment carries elevated legitimacy, civil-liberties and public-trust risks. The selected institution must be legally authorized before deployment.') : ''}`
      : noteLine('No legally eligible, sufficiently ready institution is available for this option.')
    : noteLine('Select an available lawful response option to see which institutions are legally eligible to respond.');

  const requiredResp = (incident.requiredResponsibilities || []).map((item) => tag(responsibilityLabel(item))).join('');

  return `<article class="security-incident sev-${sev} ${focused ? 'is-focused' : ''}">
    <div class="incident-head">
      <div>
        <div class="incident-title">${esc(incident.title)}</div>
        <div class="incident-meta-row">
          <span>${esc(formatMonth(incident.createdMonth))}</span>
          <span>Location: ${esc(incident.location)}</span>
          <span class="${incident.deadlineMonth <= ctx.month ? 'neg' : ''}">Deadline ${esc(formatMonth(incident.deadlineMonth))}</span>
          <span>${esc(incident.label)}</span>
        </div>
      </div>
      <div class="tag-row">
        ${tag(severityLabel(sev), sev >= 4 ? 'danger' : 'warn')}
        ${tag('Pending response', 'warn')}
      </div>
    </div>
    <div class="incident-body">
      <p class="incident-desc">${esc(incident.description)}</p>
      <div class="incident-impact-grid">
        <div class="impact-cell"><span>Public impact</span><p>${esc(incident.publicImpact)}</p></div>
        <div class="impact-cell"><span>Economic consequences</span><p>${esc(incident.economicConsequences)}</p></div>
        <div class="impact-cell"><span>Political consequences</span><p>${esc(incident.politicalConsequences)}</p></div>
        <div class="impact-cell"><span>Time sensitivity</span><p>${esc(incident.timeSensitivity)}</p></div>
      </div>
      <div class="incident-outcomes">
        <div><b>If resolved:</b> ${esc(incident.successOutcome)}</div>
        <div><b>If unresolved:</b> ${esc(incident.failureOutcome)}</div>
        <div><b>If escalated:</b> ${esc(effectSummary(incident.escalationEffects))}</div>
      </div>
      <div class="tag-row"><span class="muted-label">Required lawful mandate:</span>${requiredResp}</div>
      ${incident.exceptionalEligible ? noteLine('Exceptional military authorization conditions are legally available for this incident, but remain subject to severity, legal grounds and oversight.') : ''}
      <div class="field-label">Lawful response options</div>
      <div class="incident-options-list">${optionsHtml}</div>
      <div class="field-label">Eligible responding institutions</div>
      ${respondersHtml}
      <div class="incident-actions">
        <button type="button" class="btn-primary" data-action="execute-response" data-incident="${esc(incident.id)}" ${chosenOption && eligible.length ? '' : 'disabled'}>
          ${chosenOption ? `Execute response: ${esc(chosenOption.label)}` : 'Select a lawful response option'}
        </button>
        <span class="note-line">${chosenOption ? `Estimated success chance ${chosenOption.chance}% before readiness and funding adjustments.` : 'Every option shows its lawful basis, estimate and modeled consequences.'}</span>
      </div>
    </div>
  </article>`;
}

function incidentClosedCard(incident) {
  const sev = Number(incident.severity) || 2;
  const statusTag = incident.status === 'resolved'
    ? tag('Resolved', 'pos')
    : incident.status === 'escalated'
      ? tag('Escalated', 'danger')
      : tag('Response failed', 'danger');
  const rawEffects = incident.effectsApplied || {};
  return `<article class="security-incident closed sev-${sev}">
    <div class="incident-head">
      <div>
        <div class="incident-title">${esc(incident.title)}</div>
        <div class="incident-meta-row">
          <span>Opened ${esc(formatMonth(incident.createdMonth))}</span>
          <span>Closed ${esc(formatMonth(incident.resolvedMonth || incident.deadlineMonth))}</span>
          ${incident.responderName ? `<span>Responder: ${esc(incident.responderName)}</span>` : '<span>No responder deployed</span>'}
          ${Number.isFinite(incident.cost) && incident.cost > 0 ? `<span>Cost ${esc(fmtCompactUsd(incident.cost))}</span>` : ''}
        </div>
      </div>
      <div class="tag-row">${tag(severityLabel(sev), sev >= 4 ? 'danger' : 'warn')}${statusTag}</div>
    </div>
    <div class="incident-body">
      <p class="incident-desc">${esc(incident.outcome || 'Outcome recorded.')}</p>
      ${incident.responseLabel ? `<div class="incident-response-label"><b>Response:</b> ${esc(incident.responseLabel)}</div>` : ''}
      ${Object.keys(rawEffects).length ? `<div class="tag-row">${effectTags(rawEffects)}</div>` : ''}
    </div>
  </article>`;
}

function incidentsTab(ctx, st, params) {
  const country = ctx.country;
  const ns = ensureNationalSecurity(ctx.world, country);
  const internal = ensureInternalSecurityState(ctx.world);
  computeFinancials(ctx.world, country);
  const all = internal.incidents.filter((incident) => incident.countryId === String(country.id));
  const pending = all.filter((incident) => incident.status === 'pending')
    .sort((a, b) => (b.severity || 0) - (a.severity || 0) || String(a.deadlineMonth).localeCompare(String(b.deadlineMonth)));
  const closed = all.filter((incident) => incident.status !== 'pending')
    .sort((a, b) => String(b.resolvedMonth || b.createdMonth).localeCompare(String(a.resolvedMonth || a.createdMonth)));
  const filter = st.incidentFilter || 'pending';
  const focusedId = params?.incidentId || null;
  const reviewedThisMonth = ns.lastIncidentMonth === ctx.month;
  const deskDisabled = pending.length >= 3 || reviewedThisMonth;

  const tiles = statGrid([
    { label: 'Pending incidents', value: String(pending.length), accent: pending.length ? 'gold' : '', valueClass: pending.length ? 'warn' : 'pos', sub: pending.length >= 3 ? 'Incident desk at capacity' : 'Awaiting lawful response' },
    { label: 'Severe or catastrophic', value: String(pending.filter((incident) => (incident.severity || 0) >= 4).length), valueClass: pending.some((incident) => (incident.severity || 0) >= 4) ? 'warn' : '', sub: 'Severity 4–5 pending' },
    { label: 'Resolved', value: String(closed.filter((incident) => incident.status === 'resolved').length), sub: 'Successful lawful responses' },
    { label: 'Escalated or failed', value: String(closed.filter((incident) => incident.status !== 'resolved').length), sub: 'After-action record filed' }
  ], 4);

  const toolbar = sectionBlock('Incident desk', `<div class="security-toolbar">
      <div class="stack-sm">
        <div class="tag-row">${tag(`${pending.length} / 3 pending capacity`, pending.length >= 3 ? 'danger' : pending.length ? 'warn' : 'pos')}${reviewedThisMonth ? tag('This month reviewed', 'blue') : tag('Review available this month', '')}</div>
        <span class="note-line">Incidents arise from live national conditions: public trust, stability, crime, infrastructure, neighbouring relations and security capacity. Only legally eligible institutions can respond; military special operations are restricted to exceptional legal authorization.</span>
      </div>
      <button type="button" class="btn-primary" data-action="desk-review" ${deskDisabled ? 'disabled' : ''}>Run incident desk assessment</button>
    </div>
    ${pending.length >= 3 ? noteLine('The incident desk is at capacity (3 pending incidents). Resolve an existing incident before requesting another assessment.') : reviewedThisMonth ? noteLine('The desk has already completed its assessment for this month.') : ''}`, { iconName: 'crisis', meta: reviewedThisMonth ? 'Monthly assessment done' : 'Assessment available' });

  const filterBar = segGroup([
    { value: 'pending', label: `Pending (${pending.length})` },
    { value: 'closed', label: `Closed (${closed.length})` },
    { value: 'all', label: `All (${all.length})` }
  ], filter, { action: 'incident-filter', param: 'filter' });

  const showPending = filter !== 'closed';
  const showClosed = filter !== 'pending';
  const pendingCards = showPending
    ? pending.length
      ? `<div class="stack-md">${pending.map((incident) => incidentPendingCard(ctx, st, incident, incident.id === focusedId || st.selectedIncidentId === incident.id)).join('')}</div>`
      : emptyBox('crisis', 'No pending incidents', 'The incident desk is clear. When conditions warrant, run a desk assessment or wait for the monthly national-security tick.')
    : '';
  const closedCards = showClosed
    ? closed.length
      ? `<div class="stack-md">${closed.slice(0, 20).map(incidentClosedCard).join('')}</div>`
      : noteLine('No closed incidents on record yet.')
    : '';

  return `<div class="stack-md">
    ${tiles}
    ${toolbar}
    <div class="security-toolbar compact"><span class="field-label">Incident record</span>${filterBar}</div>
    ${showPending ? sectionBlock('Pending incident dossiers', pendingCards, { iconName: 'crisis', meta: `${pending.length} awaiting response` }) : ''}
    ${showClosed ? sectionBlock('Incident after-action archive', closedCards, { iconName: 'history', meta: `${closed.length} concluded` }) : ''}
    ${noteLine('Responses are strategic choices with modeled consequences for public safety, trust, civil liberties, legitimacy, approval, stability and treasury funds. Outcomes are deterministic and recorded in Security Reports.')}
  </div>`;
}

function operationEligible(ns, def) {
  return activeInstitutions(ns).filter((inst) =>
    (def.requiredTypes || []).includes(inst.type) &&
    (inst.responsibilities || []).some((item) => (def.requiredResponsibilities || []).includes(item))
  );
}

function defaultOperationDraft(country) {
  const def = NATIONAL_OPERATIONS[0];
  const gdp = country.economy?.gdp;
  return {
    countryId: String(country.id),
    typeId: def.id,
    durationMonths: def.defaultDuration,
    totalBudget: Number.isFinite(gdp) && gdp > 0 ? String(Math.round(gdp * def.budgetGdpShare)) : '',
    participants: [],
    oversightAuthority: def.oversightAuthority
  };
}

function ensureOperationDraft(st, country) {
  if (!st.operationDraft || st.operationDraft.countryId !== String(country.id) || !getOperationDefinition(st.operationDraft.typeId)) {
    st.operationDraft = defaultOperationDraft(country);
  }
  return st.operationDraft;
}

function collectOperationFields(root, st) {
  const draft = st.operationDraft;
  if (!draft || !root) return;
  root.querySelectorAll('[data-op-field]').forEach((el) => {
    draft[el.dataset.opField] = el.value;
  });
  root.querySelectorAll('input[data-slider="op-duration"]').forEach((el) => {
    draft.durationMonths = Number(el.value);
  });
}

function operationCardHtml(op) {
  const progress = Math.max(0, Math.min(100, Number(op.progress) || 0));
  const completed = op.status === 'completed';
  return `<article class="op-card ${completed ? 'is-completed' : ''}">
    <div class="op-head">
      <div>
        <div class="op-title">${esc(op.name)}</div>
        <div class="op-meta">
          <span>Started ${esc(formatMonth(op.startedMonth))}</span>
          <span>${completed ? `Completed ${esc(formatMonth(op.completedMonth))}` : `Month ${Math.min(op.monthsCompleted + 1, op.durationMonths)} of ${op.durationMonths}`}</span>
          <span>Allocation ${esc(fmtCompactUsd(op.totalBudget))}</span>
          <span>Spent ${esc(fmtCompactUsd(op.spent))}</span>
        </div>
      </div>
      <div class="tag-row">
        ${completed ? tag(op.success ? 'Successful' : 'Limited results', op.success ? 'pos' : 'warn') : tag('Active', 'blue')}
        ${tag(`${Math.round(progress)}% progress`, progress >= 75 ? 'pos' : 'warn')}
      </div>
    </div>
    <div class="op-body">
      <div class="progress-track"><div class="progress-fill ${completed && !op.success ? 'limited' : ''}" style="width:${progress.toFixed(1)}%"></div></div>
      <div class="op-grid">
        <div>
          <div class="field-label">Participants</div>
          <div class="tag-row">${(op.participatingNames || []).map((name) => tag(name)).join('')}</div>
        </div>
        <div>
          <div class="field-label">Legal oversight</div>
          <p class="dossier-text">${esc(op.oversightAuthority || '—')}</p>
        </div>
      </div>
      <div class="field-label">Objectives</div>
      <ul class="report-findings">${(op.objectives || []).map((objective) => `<li>${esc(objective)}</li>`).join('')}</ul>
      <div class="op-grid">
        <div><div class="field-label">Success criteria</div><p class="dossier-text">${esc(op.successCriteria || '—')}</p></div>
        <div><div class="field-label">Public impact</div><p class="dossier-text">${esc(op.publicImpact || '—')}</p></div>
      </div>
      ${completed && op.finalReport ? `<div class="op-final">
        <div class="field-label">Final report</div>
        <p class="dossier-text">${esc(op.finalReport.summary || op.outcome || 'Operation concluded.')}</p>
        ${op.finalReport.effects && Object.keys(op.finalReport.effects).length ? `<div class="tag-row">${effectTags(op.finalReport.effects)}</div>` : ''}
      </div>` : ''}
    </div>
  </article>`;
}

function operationsTab(ctx, st) {
  const country = ctx.country;
  const ns = ensureNationalSecurity(ctx.world, country);
  const internal = ensureInternalSecurityState(ctx.world);
  computeFinancials(ctx.world, country);
  const ops = internal.operations.filter((op) => op.countryId === String(country.id));
  const activeOps = ops.filter((op) => op.status === 'active').sort((a, b) => String(b.startedMonth).localeCompare(String(a.startedMonth)));
  const completedOps = ops.filter((op) => op.status === 'completed').sort((a, b) => String(b.completedMonth || b.startedMonth).localeCompare(String(a.completedMonth || a.startedMonth)));

  const draft = ensureOperationDraft(st, country);
  const def = getOperationDefinition(draft.typeId) || NATIONAL_OPERATIONS[0];
  const gdp = country.economy?.gdp;
  const hasGdp = Number.isFinite(gdp) && gdp > 0;
  const duration = Math.max(def.minDuration, Math.min(def.maxDuration, Number.isFinite(Number(draft.durationMonths)) ? Number(draft.durationMonths) : def.defaultDuration));
  const budgetNumber = Number(draft.totalBudget);
  const budgetPreview = Number.isFinite(budgetNumber) && budgetNumber > 0 ? budgetNumber : 0;
  const minBudget = hasGdp ? gdp * def.minBudgetGdpShare : null;
  const maxBudget = hasGdp ? gdp * 0.02 : null;
  const eligible = operationEligible(ns, def);
  const selectedIds = (draft.participants || []).filter((id) => eligible.some((inst) => inst.id === id));
  const autoParticipants = [...eligible].sort((a, b) => (b.readiness || 0) - (a.readiness || 0) || String(a.id).localeCompare(String(b.id))).slice(0, 3);
  const monthlyPreview = duration > 0 ? budgetPreview / duration : 0;

  const tiles = statGrid([
    { label: 'Active operations', value: String(activeOps.length), accent: activeOps.length ? 'blue' : '', sub: 'Under lawful oversight' },
    { label: 'Completed', value: String(completedOps.length), sub: `${completedOps.filter((op) => op.success).length} successful` },
    { label: 'Active monthly allocation', value: fmtCompactUsd(finOperationsMonthly(internal, country.id)), sub: 'Charged during monthly tick' },
    { label: 'Total operations', value: String(ops.length), sub: 'Authorized during campaign' }
  ], 4);

  const typeCards = `<div class="option-card-grid">${NATIONAL_OPERATIONS.map((item) => `<button type="button" class="option-card ${item.id === def.id ? 'active' : ''}" data-action="op-select-type" data-value="${esc(item.id)}">
    <strong>${esc(item.name)}</strong>
    <span>${esc(item.description)}</span>
    <span class="option-card-meta">${item.minDuration}–${item.maxDuration} months · default ${esc(fmtPct(item.budgetGdpShare * 100, 3))} of GDP</span>
  </button>`).join('')}</div>`;

  const participantCards = eligible.length
    ? `<div class="pick-grid">${eligible.map((inst) => `<button type="button" class="pick-btn ${selectedIds.includes(inst.id) ? 'active' : ''}" data-action="op-toggle-participant" data-id="${esc(inst.id)}">${esc(inst.name)}<span>${esc(instTypeLabel(inst))} · readiness ${Math.round(inst.readiness || 0)}</span></button>`).join('')}</div>`
    : noteLine('No active institution currently holds both the required type and lawful responsibility for this operation.');

  const allocation = `<div class="ledger-list">
    ${ledgerRow('GDP baseline', esc(fmtCompactUsd(hasGdp ? gdp : null)))}
    ${ledgerRow('Default allocation', esc(hasGdp ? fmtCompactUsd(gdp * def.budgetGdpShare) : 'Requires GDP baseline'))}
    ${ledgerRow('Minimum allocation', esc(minBudget != null ? fmtCompactUsd(minBudget) : '—'))}
    ${ledgerRow('Maximum allocation (2% GDP)', esc(maxBudget != null ? fmtCompactUsd(maxBudget) : '—'))}
    ${ledgerRow('Monthly installment', esc(budgetPreview > 0 ? fmtCompactUsd(monthlyPreview) : '—'))}
    ${ledgerRow('Legal oversight', esc(def.oversightAuthority))}
  </div>`;

  const planner = sectionBlock('Authorize a national operation', `<div class="stack-md">
      <p class="note-line">National operations are abstract multi-month programmes with a financial allocation, participating institutions, legal oversight, public impact and success criteria. Each monthly tick charges an installment, advances progress and issues a final report with political and economic consequences.</p>
      ${!hasGdp ? `<div class="feedback-bar">A national GDP baseline is required before an operation can be authorized. If this is a new campaign, advance the simulation once to initialize the economy.</div>` : ''}
      <div class="field-label">Operation type</div>
      ${typeCards}
      <div class="grid-2">
        <div class="stack-sm">
          ${sliderControl({ name: 'op-duration', label: `Duration (${def.minDuration}–${def.maxDuration} months)`, min: def.minDuration, max: def.maxDuration, step: 1, value: duration, suffix: ' months', out: 'op-duration-out' })}
          <div class="form-field">
            <label class="field-label" for="op-budget">Total financial allocation (USD)</label>
            <input class="gs-input" id="op-budget" type="number" min="0" step="1" data-change="op-field" data-op-field="totalBudget" value="${esc(draft.totalBudget)}">
            <span class="field-help">Must be between the minimum and 2% of GDP. Charged in monthly installments.</span>
          </div>
          <div class="form-field">
            <label class="field-label" for="op-oversight">Legal oversight authority</label>
            <input class="gs-input" id="op-oversight" type="text" data-change="op-field" data-op-field="oversightAuthority" value="${esc(draft.oversightAuthority)}">
          </div>
        </div>
        ${sectionBlock('Allocation & oversight', allocation, { iconName: 'budget' })}
      </div>
      <div class="field-label">Participating institutions <span class="field-help-inline">Only institutions with the lawful mandate for this operation are listed.</span></div>
      ${participantCards}
      <p class="note-line">${selectedIds.length
        ? `${selectedIds.length} institution${selectedIds.length === 1 ? '' : 's'} selected for this operation.`
        : eligible.length
          ? `No specific institutions selected — the government will task the top eligible institutions automatically${autoParticipants.length ? `: ${autoParticipants.map((inst) => esc(inst.name)).join(', ')}` : ''}.`
          : 'No eligible participants are currently available.'}</p>
      <div class="tag-row">
        <button type="button" class="btn-primary" data-action="start-operation">Authorize operation</button>
        <button type="button" class="btn-ghost" data-action="op-reset">Reset planner</button>
      </div>
    </div>`, { iconName: 'projects', meta: `${def.name} · ${duration} months` });

  return `<div class="stack-md">
    ${tiles}
    ${planner}
    ${sectionBlock('Active national operations', activeOps.length ? `<div class="stack-md">${activeOps.map(operationCardHtml).join('')}</div>` : emptyBox('projects', 'No active operations', 'Authorize an operation above to begin a multi-month national programme.'), { iconName: 'projects', meta: `${activeOps.length} active` })}
    ${sectionBlock('Operation final reports', completedOps.length ? `<div class="stack-md">${completedOps.slice(0, 12).map(operationCardHtml).join('')}</div>` : noteLine('Completed operations are archived here with their final reports and modeled effects.'), { iconName: 'history', meta: `${completedOps.length} completed` })}
    ${noteLine('Operations are abstract management programmes. They model lawful authorization, budget allocation, oversight quality, duration and strategic outcomes — not tactical or operational procedures.')}
  </div>`;
}

function finOperationsMonthly(internal, countryId) {
  return (internal.operations || [])
    .filter((op) => op.countryId === String(countryId) && op.status === 'active')
    .reduce((sum, op) => sum + (Number(op.monthlyBudget) || 0), 0);
}

function financeStatusTile(fin) {
  if (!fin.complete) return { label: 'Funding ratio', value: '—', sub: 'Awaiting GDP/budget baseline' };
  return {
    label: 'Funding ratio',
    value: fmtPct(fin.fundingRatio * 100, 0),
    valueClass: fin.fundingRatio < 0.85 ? 'warn' : 'pos',
    sub: fin.shortage > 0 ? `Shortfall ${fmtCompactUsd(fin.shortage)} monthly` : `Headroom ${fmtCompactUsd(fin.availableHeadroom)} monthly`
  };
}

function budgetTab(ctx, st) {
  const country = ctx.country;
  const ns = ensureNationalSecurity(ctx.world, country);
  const internal = ensureInternalSecurityState(ctx.world);
  const fin = computeFinancials(ctx.world, country);
  const list = activeInstitutions(ns);
  const stats = institutionGroupStats(list);
  const history = (ns.finance.months || []).slice(-12).reverse();

  const tension = fin.shortage > 0 || (fin.fundingRatio != null && fin.fundingRatio < 0.85);
  const tiles = statGrid([
    { label: 'Monthly security envelope', value: fin.envelope != null ? fmtCompactUsd(fin.envelope) : 'Pending baseline', accent: 'gold', sub: fin.annualEnvelope != null ? `${fmtCompactUsd(fin.annualEnvelope)} annual` : 'Derived from defense & public spending' },
    { label: 'Total monthly commitment', value: fmtCompactUsd(fin.totalCommitment), sub: `Institutions ${fmtCompactUsd(fin.totalPlanned)} · Operations ${fmtCompactUsd(fin.operationsMonthly)}` },
    financeStatusTile(fin),
    { label: 'Institutional efficiency', value: `${fin.efficiency} / 100`, sub: fin.complete ? 'Funding, integrity & scrutiny composite' : 'Provisional pending baseline' },
    { label: 'Custom institutions', value: String(list.filter((inst) => inst.custom).length), sub: `${fmtCompactUsd(fin.customMonthly)} monthly commitment` },
    { label: 'Known personnel', value: stats.knownPersonnel > 0 ? fmtCompactNum(stats.knownPersonnel) : '—', sub: stats.missingPersonnel ? 'Some figures not publicly disclosed' : 'Authorized posts' },
    { label: 'Monthly revenue baseline', value: fin.monthlyRevenue != null ? fmtCompactUsd(fin.monthlyRevenue) : '—', sub: 'Used for budget pressure checks' },
    { label: 'Setup spending', value: fmtCompactUsd(ns.finance.setupSpending || 0), sub: `Total security spending ${fmtCompactUsd(ns.finance.totalSpent || 0)}` }
  ], 4);

  const categoryBars = FINANCE_CATEGORIES.map((category) => ({
    label: category.id === 'modernization' ? 'Research & modern.' : category.label,
    value: fin.categories[category.id] || 0,
    color: FINANCE_COLORS[category.id] || '#6C9BC8'
  }));
  const commitmentBars = [
    { label: 'Envelope', value: fin.envelope ?? 0, color: '#D5AC68' },
    { label: 'Institutions', value: fin.totalPlanned, color: '#6C9BC8' },
    { label: 'Operations', value: fin.operationsMonthly, color: '#63AE83' },
    { label: 'Custom units', value: fin.customMonthly, color: '#9B87C4' }
  ];

  const budgetTableRows = [...list].sort((a, b) => (b.monthlyOperatingCost || 0) - (a.monthlyOperatingCost || 0)).map((inst) => `<tr>
    <td><button type="button" class="link-btn" data-action="select-institution" data-id="${esc(inst.id)}">${esc(inst.name)}</button><div class="cell-sub">${esc(instTypeLabel(inst))}${inst.custom ? ' · custom' : ''}</div></td>
    <td>${esc(personnelText(inst))}</td>
    <td class="mono">${esc(fmtCompactUsd(inst.monthlyOperatingCost || 0))}</td>
    <td class="mono">${esc(fmtCompactUsd((inst.monthlyOperatingCost || 0) * 12))}</td>
    <td>${fundingTag(inst.fundingStatus)}</td>
    <td class="mono">${esc(Number.isFinite(inst.efficiency) ? `${Math.round(inst.efficiency)}` : '—')}</td>
    <td class="mono">${esc(Number.isFinite(inst.readiness) ? `${Math.round(inst.readiness)}` : '—')}</td>
    <td>${esc(inst.lastFundedMonth ? formatMonth(inst.lastFundedMonth) : '—')}</td>
  </tr>`);

  const spendingRows = history.map((entry) => `<tr>
    <td class="mono">${esc(formatMonth(entry.month))}</td>
    <td class="mono">${esc(fmtCompactUsd(entry.envelope))}</td>
    <td class="mono">${esc(fmtCompactUsd(entry.planned))}</td>
    <td class="mono">${esc(fmtCompactUsd(entry.charged))}</td>
    <td class="mono ${Number.isFinite(entry.shortage) && entry.shortage > 0 ? 'neg' : ''}">${esc(fmtCompactUsd(entry.shortage || 0))}</td>
    <td>${esc(Number.isFinite(entry.fundingRatio) ? fmtPct(entry.fundingRatio * 100, 0) : '—')}</td>
    <td class="mono">${esc(Number.isFinite(entry.efficiency) ? `${Math.round(entry.efficiency)}` : '—')}</td>
  </tr>`);

  return `<div class="stack-md">
    ${tiles}
    ${tension ? `<div class="feedback-bar is-err">Budget pressure: the security envelope is below planned institutional commitments. Underfunded institutions lose readiness and efficiency each month until funding is restored or commitments are reduced.${fin.shortage > 0 ? ` Current monthly shortfall: ${esc(fmtCompactUsd(fin.shortage))}.` : ''}</div>` : fin.fundingRatio != null && fin.fundingRatio > 1.08 ? `<div class="feedback-bar is-ok">Funding ratio is above 108%: institutions are adequately funded and can recover readiness toward their base level.</div>` : ''}
    <div class="grid-2">
      ${sectionBlock('Allocation by budget category', `<div class="stack-sm">${fin.totalPlanned > 0 ? renderBarCompareSvg(categoryBars, { width: 460, formatValue: (value) => fmtCompactUsd(value) }) : noteLine('Category allocation appears once institutional operating costs are calculated from the national GDP baseline.')}${noteLine('Personnel, training, infrastructure, administration, maintenance, research & modernization and emergency funding are modelled as shares of each institution\'s operating cost.')}</div>`, { iconName: 'budget', meta: 'Monthly allocation' })}
      ${sectionBlock('Envelope vs commitments', `<div class="stack-sm">${fin.complete || fin.totalPlanned > 0 || fin.operationsMonthly > 0 ? renderBarCompareSvg(commitmentBars, { width: 460, formatValue: (value) => fmtCompactUsd(value) }) : noteLine('Envelope and commitment comparison appears when the budget baseline is available.')}${noteLine('Every active institution and operation is connected to the national budget. Adding too many institutions creates financial pressure; budget cuts reduce readiness and effectiveness.')}</div>`, { iconName: 'treasury', meta: 'Monthly comparison' })}
    </div>
    ${sectionBlock('Institution budgets & personnel', list.length ? dataTable(
      ['Institution', 'Personnel', 'Monthly', 'Annual', 'Funding', 'Efficiency', 'Readiness', 'Last funded'],
      budgetTableRows,
      { className: 'security-table' }
    ) : noteLine('No active institutions.'), { iconName: 'badge', meta: `${list.length} funded institutions` })}
    ${sectionBlock('Monthly spending history', spendingRows.length ? dataTable(
      ['Month', 'Envelope', 'Planned', 'Charged', 'Shortfall', 'Funding', 'Efficiency'],
      spendingRows,
      { className: 'security-table' }
    ) : noteLine('No monthly finance history yet. History is recorded as simulation time advances.'), { iconName: 'calendar', meta: `${history.length} recent month${history.length === 1 ? '' : 's'}` })}
    ${noteLine('Costs shown are strategic planning estimates. Publicly documented institutions use a modeled GDP share where a credible published operating cost is unavailable; custom institutions use their player-authorized annual budget.')}
  </div>`;
}

function oversightTab(ctx, st) {
  const country = ctx.country;
  const ns = ensureNationalSecurity(ctx.world, country);
  computeFinancials(ctx.world, country);
  const legal = getLegalFramework(country, ns.legalFrameworkCode);
  const list = activeInstitutions(ns);
  const reviews = [...(ns.oversightReviews || [])].sort((a, b) => String(b.month).localeCompare(String(a.month)) || String(b.id).localeCompare(String(a.id)));
  const reviewedThisMonth = ns.lastReviewedMonth === ctx.month;
  const metrics = ns.metrics;
  const accountabilityIds = ['publicTrustPolice', 'publicTrustGovernment', 'institutionalLegitimacy', 'publicSafety', 'civilLiberties', 'crimeIndex', 'corruptionRisk', 'parliamentaryScrutiny', 'internationalReputation'];
  const metricBlocks = accountabilityIds.map((metricId) => {
    const meta = SECURITY_METRICS.find((metric) => metric.id === metricId);
    if (!meta) return '';
    const value = metrics[metricId];
    return meterBlock({ label: meta.label, value, pct: value, cls: metricCls(metricId, value), valueText: `${fmtScore(value, 1)} / 100` });
  }).join('');

  const legalPanel = `<div class="stack-sm">
    <div class="tag-row">${tag(legal.label, 'blue')}${tag(oversightModelLabel(legal.oversight), 'gold')}</div>
    <p class="dossier-text">${esc(legal.description || '')}</p>
    <div class="ledger-list">
      ${ledgerRow('Oversight model', esc(oversightModelLabel(legal.oversight)))}
      ${ledgerRow('Military domestic deployment rule', esc(militaryRuleLabel(legal.militaryDomesticRule)))}
      ${ledgerRow('Structure source', esc(ns.structureLabel || 'Public baseline / modeled template'))}
      ${ledgerRow('Last oversight review', esc(ns.lastReviewedMonth ? formatMonth(ns.lastReviewedMonth) : 'None on record'))}
    </div>
  </div>`;

  const authorityRows = list.map((inst) => `<tr>
    <td>${esc(inst.name)}<div class="cell-sub">${esc(instTypeLabel(inst))}</div></td>
    <td>${esc(inst.oversightAuthority || 'Not specified')}</td>
    <td>${(inst.limitations || []).length ? (inst.limitations || []).map((item) => tag(limitationLabel(item), item === 'exceptional-authorization-only' ? 'danger' : '')).join(' ') : tag('No limitations recorded')}</td>
    <td>${esc(inst.activationConditions || 'Lawful tasking under statutory authority.')}</td>
  </tr>`);

  const reviewCards = reviews.slice(0, 8).map((review) => `<article class="oversight-review">
    <div class="oversight-head">
      <div>
        <div class="oversight-title">${esc(review.authority || 'Oversight review')}</div>
        <div class="oversight-meta">${esc(formatMonth(review.month))} · ${esc(review.legalFramework || legal.label)}</div>
      </div>
      <div class="tag-row">${tag(review.riskScore >= 60 ? 'High integrity risk' : review.riskScore >= 35 ? 'Moderate risk' : 'Low risk', review.riskScore >= 60 ? 'danger' : review.riskScore >= 35 ? 'warn' : 'pos')}${tag(`Risk ${review.riskScore} / 100`, review.riskScore >= 60 ? 'danger' : review.riskScore >= 35 ? 'warn' : 'pos')}</div>
    </div>
    ${meterBlock({ label: 'Integrity risk score', value: review.riskScore, pct: review.riskScore, cls: review.riskScore >= 60 ? 'danger' : review.riskScore >= 35 ? 'warn' : 'pos', valueText: `${review.riskScore} / 100` })}
    <ul class="report-findings">${(review.findings || []).map((finding) => `<li>${esc(finding)}</li>`).join('')}</ul>
    ${review.effects && Object.keys(review.effects).length ? `<div class="tag-row">${effectTags(review.effects)}</div>` : ''}
  </article>`).join('');

  return `<div class="stack-md">
    <div class="grid-4">
      ${statTile({ label: 'Legal oversight model', value: oversightModelLabel(legal.oversight), sub: legal.label, accent: 'gold' })}
      ${statTile({ label: 'Oversight reviews', value: String(reviews.length), sub: `${reviews.filter((review) => review.seriousFindings).length} with serious findings` })}
      ${statTile({ label: 'Institutions under oversight', value: String(list.length), accent: 'blue', sub: 'All active bodies have named oversight' })}
      ${statTile({ label: 'Last review', value: ns.lastReviewedMonth ? formatMonth(ns.lastReviewedMonth) : '—', sub: reviewedThisMonth ? 'Completed this month' : 'Review available' })}
    </div>
    <div class="grid-2">
      ${sectionBlock('Legal framework & oversight', legalPanel, { iconName: 'scale', meta: legal.label })}
      ${sectionBlock('Accountability indicators', `<div class="stack-sm">${metricBlocks}${noteLine('Abuse, corruption, unlawful action or weak oversight reduce trust, legitimacy and international reputation. Effective lawful policing, successful incident resolution and independent scrutiny improve public confidence.')}</div>`, { iconName: 'stability', meta: 'Live accountability metrics' })}
    </div>
    ${sectionBlock('Oversight review desk', `<div class="security-toolbar">
      <div class="stack-sm">
        <span class="note-line">Commission an independent oversight review to assess corruption risk, civil-liberties safeguards and parliamentary scrutiny. Reviews produce findings, apply real accountability effects and are filed in Security Reports.</span>
        ${reviewedThisMonth ? noteLine('An oversight review has already been conducted this month. The next review becomes available after monthly processing.') : ''}
      </div>
      <button type="button" class="btn-primary" data-action="run-oversight" ${reviewedThisMonth ? 'disabled' : ''}>Commission oversight review</button>
    </div>`, { iconName: 'scale', meta: reviewedThisMonth ? 'Monthly review complete' : 'Review available this month' })}
    ${sectionBlock('Oversight & limitation directory', list.length ? dataTable(['Institution', 'Oversight authority', 'Legal limitations', 'Activation conditions'], authorityRows, { className: 'security-table' }) : noteLine('No active institutions.'), { iconName: 'badge', meta: `${list.length} institutions` })}
    ${sectionBlock('Oversight review history', reviewCards || noteLine('No oversight reviews on record yet.'), { iconName: 'history', meta: `${reviews.length} reviews` })}
  </div>`;
}

function reportsTab(ctx, st) {
  const country = ctx.country;
  const ns = ensureNationalSecurity(ctx.world, country);
  const internal = ensureInternalSecurityState(ctx.world);
  const allReports = internal.reports.filter((report) => report.countryId === String(country.id));
  const alerts = internal.alerts.filter((alert) => alert.countryId === String(country.id));
  const filter = st.reportFilter || 'all';
  const matches = (report) => {
    const meta = REPORT_KIND_META[report.kind];
    return filter === 'all' || (meta && meta.filter === filter);
  };
  const filtered = allReports.filter(matches).slice().reverse();
  const shown = filtered.slice(0, 40);
  const intelCount = allReports.filter((report) => report.kind === 'intelligence-report').length;
  const reviewsCount = (ns.oversightReviews || []).length;

  const tiles = statGrid([
    { label: 'Reports on file', value: String(allReports.length), accent: 'blue', sub: 'Across all security institutions' },
    { label: 'Intelligence assessments', value: String(intelCount), sub: 'With confidence & reliability ratings' },
    { label: 'National security alerts', value: String(alerts.length), valueClass: alerts.some((alert) => (alert.severity || 0) >= 4) ? 'warn' : '', sub: alerts.length ? 'Latest flagged warnings' : 'No active alerts' },
    { label: 'Incidents handled', value: String(ns.incidentsHandled || 0), sub: `${ns.operationsCompleted || 0} operations completed` },
    { label: 'Oversight reviews', value: String(reviewsCount), sub: 'Accountability record' }
  ], 5);

  const alertSection = alerts.length
    ? sectionBlock('National security alerts', `<div class="stack-sm">${[...alerts].reverse().slice(0, 8).map(alertCardHtml).join('')}</div>`, { iconName: 'warning', meta: `${alerts.length} on file` })
    : '';

  const filterBar = segGroup([
    { value: 'all', label: `All (${allReports.length})` },
    { value: 'intelligence', label: 'Intelligence' },
    { value: 'incidents', label: 'Incidents' },
    { value: 'operations', label: 'Operations' },
    { value: 'accountability', label: 'Oversight' },
    { value: 'institution', label: 'Institutions' }
  ], filter, { action: 'report-filter', param: 'filter' });

  return `<div class="stack-md">
    ${tiles}
    ${alertSection}
    <div class="security-toolbar compact"><span class="field-label">Security report archive</span>${filterBar}</div>
    ${sectionBlock('Security reports', shown.length
      ? `<div class="stack-md">${shown.map((report) => reportCardHtml(ctx, report)).join('')}</div>${filtered.length > shown.length ? noteLine(`Showing the newest 40 of ${filtered.length} matching reports.`) : ''}`
      : emptyBox('news', 'No matching security reports', 'Reports are filed automatically when incidents are answered, operations are authorized or concluded, intelligence assessments are produced and oversight reviews are completed.'), { iconName: 'news', meta: `${filtered.length} matching` })}
    ${noteLine('Intelligence reports are deliberately imperfect: confidence, reliability, delay and completeness are displayed so strategic decisions can weigh uncertainty. Reports contain strategic indicators only — no sensitive operational procedures or classified capabilities.')}
  </div>`;
}

export const securityWindow = {
  id: 'security',
  title: 'National Security',
  subtitle: 'Police, special forces, intelligence, incidents, operations and accountability',
  icon: 'shield',
  size: 'wide',
  tabs: TABS,
  defaultTab: 'overview',
  defaultState: () => ({
    countryId: null,
    incidentFilter: 'pending',
    reportFilter: 'all',
    selectedInstitutionId: null,
    selectedIncidentId: null,
    incidentChoice: {},
    creator: defaultCreatorState(),
    lastCreated: null,
    operationDraft: null
  }),
  title(ctx) {
    const pending = ctx.world && ctx.country ? pendingIncidentsForCountry(ctx.world, ctx.country.id).length : 0;
    return pending ? `National Security · ${pending} pending incident${pending === 1 ? '' : 's'}` : 'National Security';
  },
  subtitle(ctx) {
    const country = ctx.country;
    if (!country) return 'National security, public safety and accountability';
    const ns = ctx.world ? ensureNationalSecurity(ctx.world, country) : null;
    const legal = ns ? getLegalFramework(country, ns.legalFrameworkCode) : null;
    return legal ? `${legal.label} · police, special forces, intelligence & accountability` : 'Police, special forces, intelligence & accountability';
  },
  headerTags(ctx) {
    const country = ctx.country;
    if (!country) return '';
    const ns = ensureNationalSecurity(ctx.world, country);
    const legal = getLegalFramework(country, ns.legalFrameworkCode);
    const pending = pendingIncidentsForCountry(ctx.world, country.id).length;
    const source = ns.structureSource === 'public-baseline' ? tag('PUBLIC BASELINE', 'blue') : tag('MODELED TEMPLATE', 'warn');
    return `<span class="tag-row security-header-tags">${tag(legal.label.toUpperCase(), 'gold')}${source}${pending ? tag(`${pending} PENDING INCIDENT${pending === 1 ? '' : 'S'}`, 'danger') : tag('NO PENDING INCIDENTS', 'pos')}</span>`;
  },
  render(ctx, st, params, tab) {
    if (!ctx.world || !ctx.country) return emptyBox('shield', 'No active nation', 'Start a campaign to manage national security institutions, incidents and operations.');
    const country = ctx.country;
    if (st.countryId !== String(country.id)) {
      st.countryId = String(country.id);
      st.selectedInstitutionId = null;
      st.selectedIncidentId = null;
      st.incidentChoice = {};
      st.creator = defaultCreatorState();
      st.lastCreated = null;
      st.operationDraft = null;
      st.incidentFilter = 'pending';
      st.reportFilter = 'all';
    }
    if (!st.incidentChoice) st.incidentChoice = {};
    if (!st.creator) st.creator = defaultCreatorState();
    if (params?.incidentId) st.selectedIncidentId = params.incidentId;

    let body;
    switch (tab) {
      case 'police':
        body = institutionGroupSection(ctx, st, 'police', {
          emptyTitle: 'No police or public-safety institutions',
          emptyText: 'No active police institutions are on record. Create a custom institution to establish one.',
          description: 'Police institutions are the ordinary lawful responders for public order, community safety, criminal investigation, border control and emergency public safety. Institution structures follow publicly documented baselines where available and a transparent modeled template otherwise.'
        });
        break;
      case 'special':
        body = institutionGroupSection(ctx, st, 'special', {
          emptyTitle: 'No special forces or tactical institutions',
          emptyText: 'No active special-police, counterterrorism or military special-operations institutions are on record.',
          description: 'Special forces and tactical institutions have restricted mandates. Counterterrorism and special police units respond only where their lawful responsibilities and jurisdiction allow; military special-operations units require legally defined exceptional authorization and are never ordinary police responders.'
        });
        break;
      case 'intelligence':
        body = intelligenceTab(ctx, st);
        break;
      case 'creator':
        body = creatorTab(ctx, st);
        break;
      case 'incidents':
        body = incidentsTab(ctx, st, params);
        break;
      case 'operations':
        body = operationsTab(ctx, st);
        break;
      case 'budget':
        body = budgetTab(ctx, st);
        break;
      case 'oversight':
        body = oversightTab(ctx, st);
        break;
      case 'reports':
        body = reportsTab(ctx, st);
        break;
      default:
        body = overviewTab(ctx, st);
    }
    return `<div class="security-root">${body}</div>`;
  },
  footer(ctx) {
    if (!ctx.world || !ctx.country) return '';
    const ns = ensureNationalSecurity(ctx.world, ctx.country);
    const list = activeInstitutions(ns);
    const pending = pendingIncidentsForCountry(ctx.world, ctx.country.id).length;
    return `<span class="security-footer-note">${icon('shield', 13)} ${list.length} active institutions · ${pending} pending incident${pending === 1 ? '' : 's'} · Simulation month ${esc(formatMonth(ctx.month))} · Strategic overview only</span>`;
  },
  actions: {
    'goto-tab'(ctx, st, dataset) {
      if (!dataset.tab) return {};
      st.tab = dataset.tab;
      if (dataset.tab === 'incidents' && dataset.incident) st.selectedIncidentId = dataset.incident;
      return {};
    },
    'select-institution'(ctx, st, dataset) {
      st.selectedInstitutionId = st.selectedInstitutionId === dataset.id ? null : dataset.id;
      return {};
    },
    'incident-filter'(ctx, st, dataset) {
      st.incidentFilter = dataset.filter || 'pending';
      return {};
    },
    'report-filter'(ctx, st, dataset) {
      st.reportFilter = dataset.filter || 'all';
      return {};
    },
    'incident-option'(ctx, st, dataset) {
      const country = ctx.country;
      const internal = ensureInternalSecurityState(ctx.world);
      const incident = internal.incidents.find((item) => item.id === dataset.incident);
      if (!incident || incident.countryId !== String(country.id)) return { kind: 'err', message: 'Incident not found.' };
      if (incident.status !== 'pending') return { kind: 'err', message: 'This incident is already closed.' };
      const option = getAvailableOptions(ctx.world, country, incident).find((item) => item.id === dataset.option);
      if (!option) return { kind: 'err', message: 'Response option not found.' };
      if (!option.available) return { kind: 'warn', message: option.reason || 'This response option is not legally available.' };
      const eligible = getEligibleResponders(ctx.world, country, incident, option);
      if (!eligible.length) return { kind: 'warn', message: 'No legally eligible institution is available for this option.' };
      st.incidentChoice ||= {};
      st.incidentChoice[incident.id] = { optionId: option.id, institutionId: eligible[0].institution.id };
      st.selectedIncidentId = incident.id;
      return {};
    },
    'incident-responder'(ctx, st, dataset) {
      const country = ctx.country;
      const internal = ensureInternalSecurityState(ctx.world);
      const incident = internal.incidents.find((item) => item.id === dataset.incident);
      if (!incident || incident.status !== 'pending') return { kind: 'err', message: 'This incident is no longer pending.' };
      const choice = st.incidentChoice?.[incident.id];
      if (!choice) return { kind: 'warn', message: 'Select a lawful response option first.' };
      const option = getAvailableOptions(ctx.world, country, incident).find((item) => item.id === choice.optionId && item.available);
      if (!option) return { kind: 'warn', message: 'The selected response option is no longer available.' };
      const eligible = getEligibleResponders(ctx.world, country, incident, option);
      if (!eligible.some((item) => item.institution.id === dataset.institution)) return { kind: 'err', message: 'That institution is not legally eligible for this response.' };
      st.incidentChoice[incident.id] = { optionId: option.id, institutionId: dataset.institution };
      return {};
    },
    'execute-response'(ctx, st, dataset) {
      const country = ctx.country;
      const internal = ensureInternalSecurityState(ctx.world);
      const incident = internal.incidents.find((item) => item.id === dataset.incident);
      if (!incident || incident.countryId !== String(country.id)) return { kind: 'err', message: 'Incident not found.' };
      if (incident.status !== 'pending') return { kind: 'err', message: 'This incident is already closed.' };
      const choice = st.incidentChoice?.[incident.id];
      if (!choice) return { kind: 'warn', message: 'Select a lawful response option first.' };
      const option = getAvailableOptions(ctx.world, country, incident).find((item) => item.id === choice.optionId && item.available);
      if (!option) return { kind: 'warn', message: 'The selected response option is not available under current law or resources.' };
      const eligible = getEligibleResponders(ctx.world, country, incident, option);
      const institutionId = eligible.some((item) => item.institution.id === choice.institutionId) ? choice.institutionId : eligible[0]?.institution?.id;
      if (!institutionId) return { kind: 'err', message: 'No legally eligible institution is available to execute this response.' };
      const result = respondToIncident(ctx.world, country, incident.id, option.id, institutionId, ctx.month);
      if (!result.ok) return { kind: 'err', message: result.reason || 'Unable to execute response.' };
      delete st.incidentChoice[incident.id];
      st.selectedIncidentId = incident.id;
      ctx.refreshChrome?.();
      ctx.advanceMission?.();
      const costText = result.cost > 0 ? ` Treasury charged ${fmtCompactUsd(result.cost)}.` : '';
      return {
        kind: result.success ? 'ok' : 'warn',
        message: `${result.success ? 'Incident resolved' : 'Incident response failed'} — ${incident.title}. ${result.institution.name} executed "${result.option.label}" (${result.chance}% estimated success chance). ${result.success ? incident.successOutcome : incident.failureOutcome}${costText}`,
        toast: `${incident.title}: ${result.success ? 'resolved' : 'response failed'}`
      };
    },
    'desk-review'(ctx, st) {
      const country = ctx.country;
      const ns = ensureNationalSecurity(ctx.world, country);
      const pending = pendingIncidentsForCountry(ctx.world, country.id);
      if (pending.length >= 3) return { kind: 'warn', message: 'The incident desk is at capacity (3 pending incidents). Resolve an incident before requesting another assessment.' };
      if (ns.lastIncidentMonth === ctx.month) return { kind: 'warn', message: 'The incident desk has already completed its assessment this month.' };
      const incident = generateInternalIncident(ctx.world, country, ctx.month);
      if (!incident) return { kind: 'err', message: 'Unable to generate an incident assessment.' };
      st.incidentFilter = 'pending';
      st.selectedIncidentId = incident.id;
      st.incidentChoice ||= {};
      ctx.refreshChrome?.();
      ctx.advanceMission?.();
      return {
        kind: 'ok',
        message: `Incident desk assessment: ${incident.title} (severity ${incident.severity}/5, deadline ${formatMonth(incident.deadlineMonth)}). ${incident.timeSensitivity}. Select a lawful response below.`,
        toast: `New security incident: ${incident.label}`
      };
    },
    'request-intel'(ctx, st) {
      const country = ctx.country;
      const ns = ensureNationalSecurity(ctx.world, country);
      if (ns.lastIntelligenceMonth === ctx.month) return { kind: 'warn', message: 'An intelligence assessment has already been produced this month.' };
      const agencies = activeInstitutions(ns).filter((inst) => institutionGroup(inst) === 'intelligence');
      if (!agencies.length) return { kind: 'err', message: 'No active intelligence or counterintelligence agency is available to task.' };
      const report = produceIntelligenceReport(ctx.world, country, ctx.month);
      if (!report) return { kind: 'err', message: 'Intelligence assessment could not be produced because no capable agency is active.' };
      ctx.refreshChrome?.();
      ctx.advanceMission?.();
      const flags = [report.accurate === false ? 'possibly inaccurate' : null, report.delayed ? 'delayed' : null, report.incomplete ? 'incomplete' : null].filter(Boolean).join(', ');
      return {
        kind: 'ok',
        message: `Intelligence assessment filed: "${report.title}" from ${report.sourceInstitutionName || 'intelligence service'}. Confidence ${report.confidence}, reliability ${Math.round(report.reliabilityPct)}%${flags ? ` (${flags})` : ''}. ${report.diplomaticEffect ? 'Foreign-influence findings also affected diplomatic relations.' : ''}`,
        toast: 'Intelligence assessment filed'
      };
    },
    'run-oversight'(ctx, st) {
      const country = ctx.country;
      const ns = ensureNationalSecurity(ctx.world, country);
      if (ns.lastReviewedMonth === ctx.month) return { kind: 'warn', message: 'An oversight review has already been conducted this month.' };
      const review = conductOversightReview(ctx.world, country, ctx.month);
      if (!review) return { kind: 'err', message: 'Unable to conduct an oversight review.' };
      ctx.refreshChrome?.();
      ctx.advanceMission?.();
      return {
        kind: review.seriousFindings ? 'warn' : 'ok',
        message: `Oversight review by ${review.authority}: integrity risk ${review.riskScore}/100. ${(review.findings || []).join(' ')}`,
        toast: `Oversight review: risk ${review.riskScore}/100`
      };
    },
    'creator-set'(ctx, st, dataset, el) {
      const field = dataset.field;
      const value = dataset.value;
      if (!field) return {};
      if (field === 'categoryId') {
        const category = CUSTOM_UNIT_CATEGORIES.find((item) => item.id === value);
        if (!category) return { kind: 'err', message: 'Unknown unit category.' };
        st.creator.categoryId = category.id;
        const allowed = category.allowedResponsibilities || [];
        const current = (st.creator.responsibilities || []).filter((item) => allowed.includes(item));
        st.creator.responsibilities = current.length ? current : [allowed[0]];
        if (category.type === 'military-sof' && !(st.creator.limitations || []).includes('exceptional-authorization-only')) {
          st.creator.limitations = [...(st.creator.limitations || []), 'exceptional-authorization-only'];
        }
      } else {
        st.creator[field] = value;
      }
      collectCreatorFields(el?.closest('.gw-body'), st);
      return {};
    },
    'creator-toggle'(ctx, st, dataset, el) {
      const field = dataset.field;
      const value = dataset.value;
      if (field !== 'responsibilities' && field !== 'limitations') return {};
      collectCreatorFields(el?.closest('.gw-body'), st);
      const category = CUSTOM_UNIT_CATEGORIES.find((item) => item.id === st.creator.categoryId) || CUSTOM_UNIT_CATEGORIES[0];
      if (field === 'responsibilities' && !(category.allowedResponsibilities || []).includes(value)) {
        return { kind: 'warn', message: `That responsibility is not lawful for a ${category.label}.` };
      }
      if (field === 'limitations' && value === 'exceptional-authorization-only' && category.type === 'military-sof' && (st.creator.limitations || []).includes(value)) {
        return { kind: 'warn', message: 'Military special-operations units must retain the exceptional-authorization-only limitation.' };
      }
      const list = [...(st.creator[field] || [])];
      const index = list.indexOf(value);
      if (index >= 0) list.splice(index, 1);
      else list.push(value);
      st.creator[field] = list;
      return {};
    },
    'creator-reset'(ctx, st) {
      st.creator = defaultCreatorState();
      st.lastCreated = null;
      return { kind: 'warn', message: 'Custom unit form cleared.' };
    },
    'create-unit'(ctx, st, dataset, el) {
      const country = ctx.country;
      if (!country) return { kind: 'err', message: 'No active nation.' };
      collectCreatorFields(el?.closest('.gw-body'), st);
      const input = {
        ...st.creator,
        personnelSize: Number(st.creator.personnelSize),
        annualBudget: Number(st.creator.annualBudget),
        recruitmentLevel: Number(st.creator.recruitmentLevel ?? 3),
        trainingLevel: Number(st.creator.trainingLevel ?? 3),
        equipmentLevel: Number(st.creator.equipmentLevel ?? 3),
        infrastructureLevel: Number(st.creator.infrastructureLevel ?? 3)
      };
      const result = createCustomUnit(ctx.world, country, input, ctx.month);
      if (!result.ok) return { kind: 'err', message: result.reason || 'Unable to establish institution.' };
      st.lastCreated = {
        name: result.institution.name,
        designation: result.institution.designation,
        initialCost: result.initialCost,
        breakdown: result.initialCostBreakdown,
        monthlyOperatingCost: result.monthlyOperatingCost,
        annualBudget: result.annualOperatingCost,
        readiness: result.institution.readiness,
        costPressure: result.costPressure,
        effects: result.effects
      };
      st.selectedInstitutionId = result.institution.id;
      st.creator = defaultCreatorState();
      ctx.refreshChrome?.();
      ctx.advanceMission?.();
      return {
        kind: result.costPressure ? 'warn' : 'ok',
        message: `${result.institution.name} established. Initial cost ${fmtCompactUsd(result.initialCost)} charged; recurring commitment ${fmtCompactUsd(result.monthlyOperatingCost)} monthly (${fmtCompactUsd(result.annualOperatingCost)} annually).${result.costPressure ? ' High budget pressure: approval and trust may decline.' : ''}`,
        toast: `${result.institution.name} established`
      };
    },
    'op-select-type'(ctx, st, dataset, el) {
      const country = ctx.country;
      const def = getOperationDefinition(dataset.value);
      if (!def) return { kind: 'err', message: 'Unknown national-operation type.' };
      collectOperationFields(el?.closest('.gw-body'), st);
      const gdp = country.economy?.gdp;
      st.operationDraft = {
        countryId: String(country.id),
        typeId: def.id,
        durationMonths: def.defaultDuration,
        totalBudget: Number.isFinite(gdp) && gdp > 0 ? String(Math.round(gdp * def.budgetGdpShare)) : '',
        participants: [],
        oversightAuthority: def.oversightAuthority
      };
      return {};
    },
    'op-toggle-participant'(ctx, st, dataset, el) {
      const country = ctx.country;
      const draft = ensureOperationDraft(st, country);
      const def = getOperationDefinition(draft.typeId);
      const ns = ensureNationalSecurity(ctx.world, country);
      if (!def) return { kind: 'err', message: 'Operation definition unavailable.' };
      const eligible = operationEligible(ns, def);
      if (!eligible.some((inst) => inst.id === dataset.id)) return { kind: 'warn', message: 'That institution does not hold the lawful mandate for this operation.' };
      collectOperationFields(el?.closest('.gw-body'), st);
      const list = [...(draft.participants || [])];
      const index = list.indexOf(dataset.id);
      if (index >= 0) list.splice(index, 1);
      else list.push(dataset.id);
      draft.participants = list;
      return {};
    },
    'op-reset'(ctx, st) {
      const country = ctx.country;
      st.operationDraft = defaultOperationDraft(country);
      return { kind: 'warn', message: 'Operation planner reset.' };
    },
    'start-operation'(ctx, st, dataset, el) {
      const country = ctx.country;
      if (!country) return { kind: 'err', message: 'No active nation.' };
      const draft = ensureOperationDraft(st, country);
      collectOperationFields(el?.closest('.gw-body'), st);
      const def = getOperationDefinition(draft.typeId);
      if (!def) return { kind: 'err', message: 'Operation type unavailable.' };
      const result = startNationalOperation(ctx.world, country, draft.typeId, {
        month: ctx.month,
        durationMonths: Number(draft.durationMonths),
        totalBudget: draft.totalBudget === '' ? undefined : Number(draft.totalBudget),
        participatingIds: (draft.participants || []).length ? draft.participants : undefined,
        oversightAuthority: draft.oversightAuthority
      });
      if (!result.ok) return { kind: 'err', message: result.reason || 'Unable to authorize operation.' };
      st.operationDraft = defaultOperationDraft(country);
      ctx.refreshChrome?.();
      ctx.advanceMission?.();
      return {
        kind: 'ok',
        message: `Operation authorized: ${result.operation.name} for ${result.operation.durationMonths} months with ${fmtCompactUsd(result.totalBudget)} total allocation (${fmtCompactUsd(result.monthlyBudget)} monthly). Participants: ${result.participants.map((inst) => inst.name).join(', ')}. First installment ${fmtCompactUsd(result.charge || result.monthlyBudget)} charged.`,
        toast: `Operation authorized: ${result.operation.name}`
      };
    }
  },
  inputs: {
    'creator-level'(ctx, st, value, el) {
      if (!st.creator) st.creator = defaultCreatorState();
      st.creator[el.dataset.creatorLevel] = Number(value);
      return {};
    },
    'op-duration'(ctx, st, value) {
      const country = ctx.country;
      if (!country) return {};
      const draft = ensureOperationDraft(st, country);
      draft.durationMonths = Number(value);
      return {};
    }
  },
  changes: {
    'creator-field'(ctx, st, value, el) {
      if (!st.creator) st.creator = defaultCreatorState();
      const field = el.dataset.creatorField;
      if (field) st.creator[field] = value;
      return {};
    },
    'op-field'(ctx, st, value, el) {
      const country = ctx.country;
      if (!country) return {};
      const draft = ensureOperationDraft(st, country);
      const field = el.dataset.opField;
      if (field) draft[field] = value;
      return {};
    }
  }
};
