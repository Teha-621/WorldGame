/**
 * Military Inventory and Military Procurement windows. All figures come from
 * statecraft-military.js: confirmed, reported and modeled inventory lines are
 * labelled separately, and procurement/support/cooperation orders are routed
 * through Cabinet proposals rather than applied instantly.
 */

import { esc, fmtCompactUsd, fmtCompactNum, fmtPct, fmtScore } from '../format.js?v=35';
import {
  dataTable, emptyBox, noteLine, sectionBlock, statGrid, tag
} from '../components.js?v=35';
import { formatMonth } from './helpers.js?v=38';
import {
  resultFeedback, activeCountryId, listCountries, countryName, formatUsd, formatUsdBn,
  statusTag, historyBlock, meterRow, note, safeArray
} from './statecraft-common.js?v=36';
import {
  getMilitaryOverview, quoteProcurement, orderMilitaryProcurement,
  cancelMilitaryProcurement, modernizeMilitaryFleet, retireMilitaryEquipment,
  fundDefenseIndustry, launchDefenseResearch, signSupportContract,
  proposeDefenseCooperation
} from '../../statecraft-military.js?v=2';

const CONFIDENCE_TAG = {
  'confirmed-platform': ['ok', 'Confirmed platform'],
  'estimated-platform': ['warn', 'Reported platform'],
  'estimated-model': ['', 'Modeled estimate'],
  'delivered-programme': ['gold', 'Simulated delivery']
};

function confidenceTag(item) {
  const [cls, label] = CONFIDENCE_TAG[item.confidence] || CONFIDENCE_TAG['estimated-model'];
  return `<span class="tag ${cls}" title="${esc(item.confidenceLabel || '')}">${esc(label)}</span>`;
}

function scaleSelect(name, field, value) {
  const options = [[0.5, '0.5× — minimal'], [1, '1× — standard'], [1.5, '1.5× — expanded'], [2, '2× — maximum']];
  return `<select class="gs-input" data-change="${esc(name)}" data-field="${esc(field)}">${options.map(([v, label]) => `<option value="${esc(String(v))}" ${Number(value) === v ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
}

function formState(st) {
  st.form ||= {};
  return st.form;
}

function ensureInventoryForm(ctx, ov, st) {
  const form = formState(st);
  const active = ov.inventory.filter((item) => item.status === 'active' && item.quantity > 0);
  if (!form.modernizeScale) form.modernizeScale = 1;
  if (!form.retireQty) form.retireQty = 1;
  if (!form.industryScale) form.industryScale = 1;
  if (!form.researchScale) form.researchScale = 1;
  if (!form.supportDuration) form.supportDuration = 24;
  if (form.supportSupplier == null) {
    const domestic = ov.suppliers.find((s) => s.domestic) || ov.suppliers[0];
    form.supportSupplier = domestic ? domestic.iso3 : '';
  }
  if (!form.supportScopeId && ov.supportScopes.length) form.supportScopeId = ov.supportScopes[0].id;
  if (!form.coopTypeId && ov.cooperationTypes.length) form.coopTypeId = ov.cooperationTypes[0].id;
  if (!form.coopPartner) {
    const other = listCountries(ctx).find((c) => c.id !== ov.countryId);
    form.coopPartner = other ? other.id : '';
  }
  let selected = active.find((item) => item.id === st.selectedId) || null;
  if (!selected && form.modernizeId) selected = active.find((item) => item.id === form.modernizeId) || null;
  if (!selected) selected = active[0] || ov.inventory[0] || null;
  st.selectedId = selected ? selected.id : null;
  if (selected && !active.some((item) => item.id === form.modernizeId)) form.modernizeId = selected.id;
  return { active, selected, form };
}

/* ------------------------------------------------------------------ */
/* Military Inventory                                                  */
/* ------------------------------------------------------------------ */

function inventoryTab(ctx, st, ov, ensured) {
  const { active, selected, form } = ensured;
  const rows = ov.inventory.map((item) => {
    const isSelected = item.id === st.selectedId;
    return `<tr style="${isSelected ? 'background:rgba(213,172,104,0.08)' : ''}${item.status !== 'active' ? 'opacity:0.6' : ''}">
      <td><strong>${esc(item.name)}</strong><div class="muted">${esc(item.categoryLabel)} · ${esc(item.origin || 'origin unknown')}${item.supplier ? ` · ${esc(item.supplier)}` : ''}</div></td>
      <td class="mono right">${esc(fmtCompactNum(item.quantity))}</td>
      <td>${confidenceTag(item)}</td>
      <td class="mono right">${item.readiness != null ? `${esc(fmtScore(item.readiness, 0))}/100` : '—'}</td>
      <td class="mono right">${esc(String(item.ageYears ?? '—'))} yr</td>
      <td>${statusTag(item.status)}</td>
      <td><button class="btn btn-sm ${isSelected ? 'btn-secondary' : 'btn-ghost'}" data-action="select-item" data-item="${esc(item.id)}">Inspect</button></td>
    </tr>`;
  });
  const detail = selected ? `<div class="stack-sm">
    <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
      <strong>${esc(selected.name)}</strong>
      ${confidenceTag(selected)}
      <span class="tag">${esc(selected.categoryLabel)}</span>
      ${statusTag(selected.status)}
    </div>
    <div class="muted">${esc(selected.quantityNote || '')}</div>
    <div class="muted">${esc(selected.source || '')}</div>
    <div class="grid-3" style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
      <div><span class="muted">Recorded quantity</span><div><b>${esc(fmtCompactNum(selected.quantity))}</b> <span class="muted">units (${esc(selected.confidenceLabel || 'model estimate')})</span></div></div>
      <div><span class="muted">Readiness</span><div><b>${esc(fmtScore(selected.readiness, 0))}/100</b> <span class="muted">baseline ${esc(fmtScore(selected.readinessBaseline ?? selected.readiness, 0))}</span></div></div>
      <div><span class="muted">Acquisition & age</span><div><b>${esc(String(selected.acquisitionYear || '—'))}</b> <span class="muted">· ${esc(String(selected.ageYears ?? '—'))} years${selected.modernizedYear ? ` · modernized ${esc(String(selected.modernizedYear))}` : ''}</span></div></div>
    </div>
    ${selected.status === 'active' && selected.quantity > 0 ? `<div class="grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:6px">
      <div class="stack-sm">
        <strong>Modernize this line</strong>
        <div class="row wrap" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <select class="gs-input" style="max-width:170px" data-change="formField" data-field="modernizeScale">
            ${[[0.5, '0.5× minimal'], [1, '1× standard'], [1.5, '1.5× expanded'], [2, '2× maximum']].map(([v, label]) => `<option value="${esc(String(v))}" ${Number(form.modernizeScale) === v ? 'selected' : ''}>${esc(label)}</option>`).join('')}
          </select>
          <button class="btn btn-sm btn-primary" data-action="modernize">Propose modernization</button>
        </div>
        <p class="muted">Submits a Cabinet proposal; upgrades readiness and lowers maintenance in abstract capability terms only.</p>
      </div>
      <div class="stack-sm">
        <strong>Retire equipment</strong>
        <div class="row wrap" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <input class="gs-input" style="max-width:90px" type="number" min="1" max="${esc(String(selected.quantity))}" value="${esc(String(form.retireQty || 1))}" data-change="formField" data-field="retireQty" aria-label="Retire quantity">
          <button class="btn btn-sm btn-danger" data-action="retire" data-item="${esc(selected.id)}">Retire units</button>
        </div>
        <p class="muted">Immediate; reduces maintenance outlays but lowers recorded strength and readiness coverage.</p>
      </div>
    </div>` : ''}
    ${safeArray(selected.history).length ? `<div><strong>Line record</strong>${historyBlock(selected.history, 'Detail', 6)}</div>` : ''}
  </div>` : '<p class="muted">No inventory line selected.</p>';

  return `<div class="stack-md">
    ${sectionBlock('Inventory basis & confidence', `<div class="stack-sm">
      ${noteLine(ov.inventorySourceNote)}
      ${noteLine(ov.inventoryBasis || 'Lines combine publicly documented platforms with modeled force-category estimates.')}
      <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
        <span class="tag ok">Confirmed platform lines: ${esc(String(ov.confirmedPlatformLines))}</span>
        <span class="tag warn">Reported platform lines: ${esc(String(ov.estimatedPlatformLines))}</span>
        <span class="tag">Modeled estimate lines: ${esc(String(ov.modeledEstimateLines))}</span>
        <span class="tag gold">Simulated delivery lines: ${esc(String(ov.deliveredProgrammeLines))}</span>
      </div>
      ${noteLine(ov.note)}
    </div>`, { iconName: 'eye', meta: 'read before planning' })}
    ${sectionBlock('Active inventory', `<div class="stack-sm">
      ${ov.inventory.length ? dataTable(['Platform / system', { label: 'Qty', right: true }, 'Confidence', { label: 'Readiness', right: true }, { label: 'Age', right: true }, 'Status', ''], rows) : '<p class="muted">No inventory lines recorded.</p>'}
      <div class="muted">${esc(String(active.length))} active line(s) · recorded value ${esc(formatUsd(ov.inventoryValueUsd))} · maintenance ${esc(formatUsd(ov.maintenancePerYearUsd))}/yr (${esc(fmtScore(ov.maintenanceBurdenPctGdp ?? 0, 2))}% of GDP)</div>
    </div>`, { iconName: 'military', meta: `${ov.inventory.length} lines` })}
    ${sectionBlock('Selected line', detail, { iconName: 'target', meta: selected ? selected.categoryLabel : '' })}
    ${sectionBlock('Readiness by branch', dataTable(['Branch', { label: 'Units', right: true }, { label: 'Lines', right: true }, { label: 'Readiness', right: true }], ov.branches.map((b) => `<tr>
      <td>${esc(b.label)}</td><td class="mono right">${esc(b.quantity ? fmtCompactNum(b.quantity) : '—')}</td><td class="mono right">${esc(String(b.lines))}</td>
      <td class="mono right">${b.readiness != null ? `${esc(fmtScore(b.readiness, 0))}/100` : '—'}</td>
    </tr>`)), { iconName: 'layers', meta: `${ov.readinessLabel} readiness` })}
  </div>`;
}

function supportTab(ctx, st, ov) {
  const form = formState(st);
  const scope = ov.supportScopes.find((s) => s.id === form.supportScopeId) || ov.supportScopes[0];
  const supplier = ov.suppliers.find((s) => s.iso3 === form.supportSupplier) || ov.suppliers[0];
  const months = Math.round(Number(form.supportDuration) || 24);
  const scopeOptions = ov.supportScopes.map((s) => `<option value="${esc(s.id)}" ${s.id === form?.supportScopeId ? 'selected' : ''}>${esc(s.label)} — +${esc(String(s.coveragePct))}% coverage</option>`).join('');
  const supplierOptions = ov.suppliers.map((s) => `<option value="${esc(s.iso3)}" ${s.iso3 === (form?.supportSupplier || '') ? 'selected' : ''}>${esc(s.name)}${s.domestic ? ' (domestic)' : ''} · ${esc(s.iso3)}</option>`).join('');
  const durationOptions = [6, 12, 24, 36, 48].map((m) => `<option value="${esc(String(m))}" ${Number(form?.supportDuration) === m ? 'selected' : ''}>${esc(String(m))} months</option>`).join('');
  const estMonthly = scope ? scope.estimatedMonthlyUsd * (supplier && !supplier.domestic ? 1.08 : 1) : 0;  const rows = safeArray(ov.supportContracts).map((c) => `<tr>
    <td><strong>${esc(c.name)}</strong><div class="muted">${esc(c.scopeLabel || c.scopeId || '')} · ${esc(c.providerName || '')}${c.domestic ? ' (domestic)' : ''}</div></td>
    <td class="mono right">+${esc(fmtScore(c.coveragePct ?? 0, 1))}%</td>
    <td class="mono right">${esc(String(c.monthsRemaining ?? '—'))} / ${esc(String(c.durationMonthsTotal ?? '—'))} mo</td>
    <td class="mono right">${esc(formatUsd(c.monthlyCostUsd))}</td>
    <td class="mono right">${esc(formatUsd(c.paidUsd || 0))}</td>
    <td>${statusTag(c.status)}${c.arrearsMonths ? ` <span class="tag danger">${esc(String(c.arrearsMonths))} mo arrears</span>` : ''}</td>
  </tr>`);
  return `<div class="stack-md">
    ${sectionBlock('Sign a support contract', `<div class="stack-sm">
      <div class="grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <label class="menu-field"><span>Scope</span><select class="gs-input" data-change="formField" data-field="supportScopeId">${scopeOptions}</select></label>
        <label class="menu-field"><span>Duration</span><select class="gs-input" data-change="formField" data-field="supportDuration">${durationOptions}</select></label>
        <label class="menu-field"><span>Provider</span><select class="gs-input" data-change="formField" data-field="supportSupplier">${supplierOptions}</select></label>
        <label class="menu-field"><span>Contract name (optional)</span><input class="gs-input" type="text" maxlength="120" placeholder="${esc(scope ? `${scope.label} — ${supplier?.name || ''}` : 'Support contract')}" value="${esc(form?.supportName || '')}" data-change="formField" data-field="supportName"></label>
      </div>
      <div class="muted">${esc(scope?.description || '')}</div>
      <div class="row wrap" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <span class="tag gold">Estimated ${esc(formatUsd(estMonthly))}/month</span>
        <span class="tag">Total ≈ ${esc(formatUsd(estMonthly * months))} over ${esc(String(months))} months</span>
        <span class="tag">Adds +${esc(String(scope?.coveragePct ?? 0))}% support coverage</span>
        <button class="btn btn-primary" data-action="sign-support">Submit support contract</button>
      </div>
      ${noteLine('Support contracts are submitted as Cabinet proposals. Once approved, monthly payments are charged automatically; repeated shortfalls place coverage on notice and can suspend it.')}
    </div>`, { iconName: 'shield', meta: `coverage ${fmtScore(ov.supportCoveragePct ?? 0, 0)}%` })}
    ${sectionBlock('Support contracts', rows.length ? dataTable(['Contract', { label: 'Coverage', right: true }, { label: 'Remaining', right: true }, { label: 'Monthly', right: true }, { label: 'Paid', right: true }, 'Status'], rows) : '<p class="muted">No support contracts signed.</p>', { iconName: 'policy', meta: `${safeArray(ov.supportContracts).length} contract(s)` })}
  </div>`;
}

function cooperationTab(ctx, st, ov) {
  const form = formState(st);
  const countries = listCountries(ctx).filter((c) => c.id !== ov.countryId);
  const partnerOptions = countries.map((c) => `<option value="${esc(c.id)}" ${c.id === (form?.coopPartner || '') ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const typeOptions = ov.cooperationTypes.map((t) => `<option value="${esc(t.id)}" ${t.id === (form?.coopTypeId || '') ? 'selected' : ''}>${esc(t.label)} — est. ${esc(formatUsd(t.estimatedCostUsd))}/yr</option>`).join('');
  const type = ov.cooperationTypes.find((t) => t.id === (form?.coopTypeId || '')) || ov.cooperationTypes[0];
  const rows = safeArray(ov.agreements).map((a) => `<tr>
    <td><strong>${esc(a.name || a.typeId)}</strong><div class="muted">${esc(a.typeId === 'training-exercise' ? 'Training & exercises' : a.typeId === 'industrial-cooperation' ? 'Industrial cooperation' : a.typeId === 'arms-control-dialogue' ? 'Arms control dialogue' : (a.typeId || ''))}</div></td>
    <td>${esc(a.partnerName || '')}</td>
    <td class="mono">${esc(formatMonth(a.startedMonth))}</td>
    <td class="mono right">${esc(formatUsd(a.costUsd || 0))}</td>
    <td>${statusTag(a.status)}</td>
  </tr>`);
  return `<div class="stack-md">
    ${sectionBlock('Propose defense cooperation', `<div class="stack-sm">
      <div class="grid-3" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px">
        <label class="menu-field"><span>Partner country</span><select class="gs-input" data-change="formField" data-field="coopPartner">${partnerOptions}</select></label>
        <label class="menu-field"><span>Cooperation type</span><select class="gs-input" data-change="formField" data-field="coopTypeId">${typeOptions}</select></label>
        <div class="stack-sm" style="justify-content:flex-end">
          <span class="muted">${type ? `Estimated annual cost ${esc(formatUsd(type.estimatedCostUsd))}` : ''}</span>
          <button class="btn btn-primary" data-action="propose-coop">Submit cooperation proposal</button>
        </div>
      </div>
      ${type ? `<div class="muted"><strong>${esc(type.label)}:</strong> ${esc(type.description || '')}</div>` : ''}
      ${noteLine('Cooperation is strategic and abstract: training schedules, industrial collaboration or dialogue. No operational plans, targeting, deployment or technical assistance are represented. Approval runs through the Cabinet.')}
    </div>`, { iconName: 'handshake', meta: countryName(ctx, form?.coopPartner) || 'choose partner' })}
    ${sectionBlock('Cooperation agreements', rows.length ? dataTable(['Agreement', 'Partner', 'Started', { label: 'Est. annual cost', right: true }, 'Status'], rows) : '<p class="muted">No cooperation agreements recorded.</p>', { iconName: 'handshake', meta: `${safeArray(ov.agreements).length} agreement(s)` })}
  </div>`;
}

function industryTab(ctx, st, ov) {
  const form = formState(st);
  const ind = ov.defenseIndustry || {};
  const programs = safeArray(ind.programs);
  const contracts = safeArray(ind.contracts);
  const programRows = programs.map((p) => `<tr>
    <td><strong>${esc(p.name || p.focus || 'Programme')}</strong>${p.focus ? `<div class="muted">${esc(p.focus)}</div>` : ''}</td>
    <td class="mono">${esc(formatMonth(p.startedMonth))}</td>
    <td class="mono right">${esc(String(p.monthsRemaining ?? '—'))} / ${esc(String(p.monthsTotal ?? '—'))} mo</td>
    <td class="mono right">${esc(formatUsd(p.amountUsd || 0))}</td>
    <td>${statusTag(p.status)}</td>
  </tr>`);
  const contractRows = contracts.map((c) => `<tr>
    <td><strong>${esc(c.name || 'Contract')}</strong><div class="muted">${esc(c.type === 'industrial-investment' ? 'Industrial investment' : c.type === 'research' ? 'Research & development' : (c.type || ''))}</div></td>
    <td class="mono">${esc(formatMonth(c.signedMonth))}</td>
    <td class="mono right">${esc(formatUsd(c.valueUsd || 0))}</td>
    <td>${statusTag(c.status)}</td>
  </tr>`);
  return `<div class="stack-md">
    ${statGrid([
      { label: 'Industrial capacity', value: `${fmtScore(ind.capacity ?? 0, 1)}/100`, sub: `baseline ${fmtScore(ind.baselineCapacity ?? ind.capacity ?? 0, 1)}`, accent: 'gold' },
      { label: 'Research level', value: `${fmtScore(ind.researchLevel ?? 0, 1)}/100`, sub: 'abstract capability indicator' },
      { label: 'Manufacturing cost index', value: fmtScore(ind.manufacturingCostIndex ?? 100, 1), sub: 'lower is more efficient' },
      { label: 'Backlog', value: `${fmtScore(ind.backlogMonths ?? 0, 1)} mo`, sub: `invested ${formatUsdBn(ind.investmentUsdBn ?? 0)}` }
    ], 4)}
    <div class="grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      ${sectionBlock('Fund the industrial base', `<div class="stack-sm">
        <div class="muted">Expands capacity, lowers manufacturing cost index and creates an 18-month programme. Industrial-base aggregate only; no sensitive capability details.</div>
        <label class="menu-field"><span>Scale</span>${scaleSelect('formField', 'industryScale', form?.industryScale || 1)}</label>
        <label class="menu-field"><span>Focus (optional)</span><input class="gs-input" type="text" maxlength="100" placeholder="e.g. maintenance, machine tools, certification" value="${esc(form?.industryFocus || '')}" data-change="formField" data-field="industryFocus"></label>
        <div><button class="btn btn-primary" data-action="fund-industry">Submit industry investment</button></div>
        <p class="muted">Submits a Cabinet proposal with a modelled cost scaled to GDP.</p>
      </div>`, { iconName: 'industry', meta: `${programs.length} programme(s)` })}
      ${sectionBlock('Launch defense research', `<div class="stack-sm">
        <div class="muted">Raises research level, modestly expands capacity and reduces cost index. Abstract research funding only — no weapon design, targeting or technical data.</div>
        <label class="menu-field"><span>Scale</span>${scaleSelect('formField', 'researchScale', form?.researchScale || 1)}</label>
        <label class="menu-field"><span>Focus (optional)</span><input class="gs-input" type="text" maxlength="120" placeholder="e.g. industrial resilience & component supply" value="${esc(form?.researchFocus || '')}" data-change="formField" data-field="researchFocus"></label>
        <div><button class="btn btn-primary" data-action="launch-research">Submit research programme</button></div>
        <p class="muted">Submits a Cabinet proposal with a modelled cost scaled to GDP.</p>
      </div>`, { iconName: 'science', meta: `${contracts.length} contract(s)` })}
    </div>
    ${sectionBlock('Industry programmes', programRows.length ? dataTable(['Programme', 'Started', { label: 'Remaining', right: true }, { label: 'Value', right: true }, 'Status'], programRows) : '<p class="muted">No defense industry programmes running.</p>', { iconName: 'projects' })}
    ${sectionBlock('Industry contracts', contractRows.length ? dataTable(['Contract', 'Signed', { label: 'Value', right: true }, 'Status'], contractRows) : '<p class="muted">No industry contracts recorded.</p>', { iconName: 'policy' })}
  </div>`;
}

function inventoryRecordTab(ctx, st, ov) {
  return `<div class="stack-md">
    ${sectionBlock('Source & methodology', `<div class="stack-sm">
      ${noteLine(ov.inventorySourceNote)}
      ${noteLine(ov.inventoryBasis || '')}
      ${noteLine('Readiness, maintenance burden and industrial indicators are strategic abstractions. Confirmed platform lines, reported platform lines, modeled estimates and simulated deliveries are always labelled separately; no active-unit counts should be read as confirmed where a line is labeled modeled.')}
      ${noteLine('No technical weapon instructions, targeting, tactical deployment guidance or real-world combat procedures are stored or provided.')}
    </div>`, { iconName: 'shield' })}
    ${sectionBlock('Recent military record', historyBlock(ov.history, 'Detail', 16), { iconName: 'history' })}
  </div>`;
}

export const militaryInventoryWindow = {
  id: 'militaryInventory',
  title: 'Military Inventory & Forces',
  subtitle: 'Equipment inventory, readiness, support contracts, cooperation and defense industry',
  icon: 'military',
  size: 'wide',
  tabs: [
    { id: 'inventory', label: 'Inventory' },
    { id: 'support', label: 'Support contracts' },
    { id: 'cooperation', label: 'Cooperation' },
    { id: 'industry', label: 'Defense industry' },
    { id: 'record', label: 'Record' }
  ],
  defaultTab: 'inventory',
  defaultState() {
    return { selectedId: null, form: {} };
  },
  headerTags(ctx, st) {
    const cid = activeCountryId(ctx, st);
    const ov = getMilitaryOverview(ctx.world, cid);
    if (!ov) return '';
    return `<span class="tag gold">Readiness ${esc(fmtScore(ov.readiness ?? 0, 0))} · ${esc(ov.readinessLabel || '')}</span>`;
  },
  render(ctx, st, params, tab) {
    const cid = activeCountryId(ctx, st);
    const ov = getMilitaryOverview(ctx.world, cid);
    if (!ov) return emptyBox('military', 'No military data', 'Select a country in an active campaign to view its force inventory.');
    const ensured = ensureInventoryForm(ctx, ov, st);
    const active = ov.activeItems || [];
    const header = statGrid([
      { label: 'Force readiness', value: `${fmtScore(ov.readiness ?? 0, 0)}/100`, sub: ov.readinessLabel || 'strategic abstraction', accent: 'gold' },
      { label: 'Support coverage', value: `${fmtScore(ov.supportCoveragePct ?? 0, 1)}%`, sub: `${safeArray(ov.supportContracts).filter((c) => c.status === 'active').length} active contract(s)` },
      { label: 'Recorded inventory value', value: formatUsd(ov.inventoryValueUsd), sub: 'modeled replacement basis' },
      { label: 'Maintenance burden', value: `${formatUsd(ov.maintenancePerYearUsd)}/yr`, sub: `${fmtScore(ov.maintenanceBurdenPctGdp ?? 0, 2)}% of GDP`, accent: (ov.maintenanceBurdenPctGdp ?? 0) > 2.5 ? 'warn' : '' }
    ], 4);
    if (tab === 'support') return `<div class="stack-md">${header}${supportTab(ctx, st, ov)}</div>`;
    if (tab === 'cooperation') return `<div class="stack-md">${header}${cooperationTab(ctx, st, ov)}</div>`;
    if (tab === 'industry') return `<div class="stack-md">${header}${industryTab(ctx, st, ov)}</div>`;
    if (tab === 'record') return `<div class="stack-md">${header}${inventoryRecordTab(ctx, st, ov)}</div>`;
    return `<div class="stack-md">${header}${inventoryTab(ctx, st, ov, ensured)}</div>`;
  },
  actions: {
    'select-item'(ctx, st, ds) {
      st.selectedId = ds.item || null;
      return null;
    },
    modernize(ctx, st) {
      const cid = activeCountryId(ctx, st);
      const form = formState(st);
      if (!st.selectedId) return { message: 'Select an inventory line to modernize.', kind: 'err' };
      const res = modernizeMilitaryFleet(ctx.world, cid, { inventoryId: st.selectedId, scale: Number(form.modernizeScale) || 1 }, ctx.month);
      return resultFeedback(res, 'Modernization proposal submitted.');
    },
    retire(ctx, st, ds) {
      const cid = activeCountryId(ctx, st);
      const form = formState(st);
      const qty = Math.max(1, Math.round(Number(form.retireQty) || 1));
      const res = retireMilitaryEquipment(ctx.world, cid, { inventoryId: ds.item || st.selectedId, quantity: qty }, ctx.month);
      if (res?.ok) form.retireQty = 1;
      return resultFeedback(res, 'Equipment retired.');
    },
    'sign-support'(ctx, st) {
      const cid = activeCountryId(ctx, st);
      const ov = getMilitaryOverview(ctx.world, cid);
      if (ov) ensureInventoryForm(ctx, ov, st);
      const form = formState(st);
      const iso = form.supportSupplier || '';
      const res = signSupportContract(ctx.world, cid, {
        scopeId: form.supportScopeId,
        durationMonths: Number(form.supportDuration) || 24,
        supplierIso3: iso,
        providerIso3: iso,
        name: form.supportName || ''
      }, ctx.month);
      if (res?.ok) { form.supportName = ''; }
      return resultFeedback(res, 'Support contract submitted for approval.');
    },
    'propose-coop'(ctx, st) {
      const cid = activeCountryId(ctx, st);
      const ov = getMilitaryOverview(ctx.world, cid);
      if (ov) ensureInventoryForm(ctx, ov, st);
      const form = formState(st);
      const res = proposeDefenseCooperation(ctx.world, cid, form.coopPartner, form.coopTypeId, ctx.month);
      return resultFeedback(res, 'Defense cooperation submitted for decision.');
    },
    'fund-industry'(ctx, st) {
      const cid = activeCountryId(ctx, st);
      const form = formState(st);
      const res = fundDefenseIndustry(ctx.world, cid, { scale: Number(form.industryScale) || 1, focus: form.industryFocus || '' }, ctx.month);
      if (res?.ok) form.industryFocus = '';
      return resultFeedback(res, 'Defense industry investment submitted.');
    },
    'launch-research'(ctx, st) {
      const cid = activeCountryId(ctx, st);
      const form = formState(st);
      const res = launchDefenseResearch(ctx.world, cid, { scale: Number(form.researchScale) || 1, focus: form.researchFocus || '' }, ctx.month);
      if (res?.ok) form.researchFocus = '';
      return resultFeedback(res, 'Defense research programme submitted.');
    },
    'open-cabinet'() {
      return { open: 'cabinet', openOptions: { tab: 'proposals' } };
    }
  },
  changes: {
    formField(ctx, st, value, el) {
      const form = formState(st);
      const field = el.dataset.field;
      if (!field) return null;
      form[field] = value;
      return null;
    }
  }
};

/* ------------------------------------------------------------------ */
/* Military Procurement                                                */
/* ------------------------------------------------------------------ */

function procurementForm(st, ov) {
  const form = formState(st);
  if (!form.categoryId || !ov.procurementCatalog.some((c) => c.id === form.categoryId)) {
    form.categoryId = ov.procurementCatalog[0]?.id || '';
  }
  if (form.quantity == null || form.quantity === '') form.quantity = 4;
  if (form.coProduction == null) form.coProduction = 'no';
  if (form.supplierIso3 == null || form.supplierIso3 === '') {
    const domestic = ov.suppliers.find((s) => s.domestic) || ov.suppliers[0];
    form.supplierIso3 = domestic ? domestic.iso3 : '';
  }
  return form;
}

function quoteBlock(quote) {
  if (!quote || quote.ok === false) {
    return `<div class="stack-sm">
      <span class="tag danger">Quote unavailable</span>
      <div class="muted">${esc(quote?.reason || 'Choose a valid category and supplier.')}</div>
    </div>`;
  }
  return `<div class="stack-sm">
    ${statGrid([
      { label: 'Total contract value', value: formatUsd(quote.totalCostUsd), sub: `${esc(String(quote.quantity))} × ${esc(quote.category.label)}`, accent: 'gold' },
      { label: 'Unit cost (modeled)', value: `$${esc(fmtScore(quote.unitCostUsdM, 2))}M`, sub: quote.costBasis || 'strategic planning estimate' },
      { label: 'Delivery', value: `${esc(String(quote.deliveryMonths))} months`, sub: quote.domestic ? 'domestic production' : `from ${quote.supplierName}` },
      { label: 'Monthly installment', value: formatUsd(quote.monthlyPaymentUsd), sub: 'charged while contract is active' }
    ], 4)}
    <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
      <span class="tag ${quote.domestic ? 'ok' : ''}">${esc(quote.domestic ? 'Domestic supplier' : `Foreign supplier: ${quote.supplierName}`)}</span>
      ${quote.coProduction ? '<span class="tag gold">Co-production</span>' : ''}
      <span class="tag">${esc(quote.costBasis || 'modeled estimate')}</span>
    </div>
    <div class="muted">${esc(quote.note || '')}</div>
  </div>`;
}

export const militaryProcurementWindow = {
  id: 'militaryProcurement',
  title: 'Military Procurement',
  subtitle: 'Plan equipment acquisitions, compare modeled quotes and manage active orders',
  icon: 'treasury',
  size: 'wide',
  tabs: [
    { id: 'procurement', label: 'New acquisition' },
    { id: 'orders', label: 'Orders' },
    { id: 'record', label: 'Catalog & record' }
  ],
  defaultTab: 'procurement',
  defaultState() {
    return { orderId: null, form: {} };
  },
  headerTags(ctx, st) {
    const cid = activeCountryId(ctx, st);
    const ov = getMilitaryOverview(ctx.world, cid);
    if (!ov) return '';
    return `<span class="tag ${ov.activeProcurementCount ? 'warn' : ''}">${esc(String(ov.activeProcurementCount))} active order(s)</span>`;
  },
  render(ctx, st, params, tab) {
    const cid = activeCountryId(ctx, st);
    const ov = getMilitaryOverview(ctx.world, cid);
    if (!ov) return emptyBox('military', 'No procurement data', 'Select a country in an active campaign to plan acquisitions.');
    const orders = safeArray(ov.procurement);
    const activeOrders = orders.filter((o) => o.status === 'active');
    const header = statGrid([
      { label: 'Active procurement orders', value: String(ov.activeProcurementCount), sub: `${orders.length} total recorded` },
      { label: 'Force readiness', value: `${fmtScore(ov.readiness ?? 0, 0)}/100`, sub: ov.readinessLabel || '' },
      { label: 'Support coverage', value: `${fmtScore(ov.supportCoveragePct ?? 0, 1)}%`, sub: 'active contracts' },
      { label: 'Maintenance burden', value: `${formatUsd(ov.maintenancePerYearUsd)}/yr`, sub: `${fmtScore(ov.maintenanceBurdenPctGdp ?? 0, 2)}% of GDP`, accent: (ov.maintenanceBurdenPctGdp ?? 0) > 2.5 ? 'warn' : '' }
    ], 4);

    if (tab === 'orders') {
      const rows = orders.map((o) => {
        const selected = st.orderId === o.id;
        const remaining = Math.max(0, Number(o.totalCostUsd || 0) - Number(o.paidUsd || 0));
        return `<tr style="${selected ? 'background:rgba(213,172,104,0.08)' : ''}">
          <td><strong>${esc(o.name)}</strong><div class="muted">${esc(o.categoryLabel || o.categoryId)} · ${esc(o.supplierName || '')}${o.domestic ? ' (domestic)' : ''}${o.coProduction ? ' · co-production' : ''}</div></td>
          <td class="mono right">${esc(String(o.quantity))}</td>
          <td class="mono right">${esc(formatUsd(o.totalCostUsd))}</td>
          <td class="mono right">${esc(formatUsd(o.paidUsd || 0))}<div class="muted">${esc(formatUsd(remaining))} left</div></td>
          <td class="mono right">${esc(formatUsd(o.monthlyPaymentUsd))}/mo<div class="muted">${esc(String(o.deliveryMonthsRemaining ?? '—'))} of ${esc(String(o.deliveryMonthsTotal ?? '—'))} mo</div></td>
          <td>${statusTag(o.status)}${o.paymentsMissed ? ` <span class="tag danger">${esc(String(o.paymentsMissed))} missed</span>` : ''}<div class="muted">ETA ${esc(formatMonth(o.expectedDeliveryMonth || o.orderedMonth))}</div></td>
          <td><button class="btn btn-sm btn-ghost" data-action="select-order" data-order="${esc(o.id)}">Inspect</button>${o.status === 'active' ? ` <button class="btn btn-sm btn-danger" data-action="cancel-order" data-order="${esc(o.id)}">Cancel</button>` : ''}</td>
        </tr>`;
      });
      const sel = orders.find((o) => o.id === st.orderId) || null;
      const detail = sel ? sectionBlock(`Order detail — ${sel.name}`, `<div class="stack-sm">
        <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">${statusTag(sel.status)}${sel.coProduction ? '<span class="tag gold">Co-production</span>' : ''}<span class="tag">${esc(sel.supplierName || '')}</span></div>
        <div class="muted">Cost basis: ${esc(sel.costBasis || 'modeled strategic estimate')}</div>
        <div class="muted">Ordered ${esc(formatMonth(sel.orderedMonth))} · expected delivery ${esc(formatMonth(sel.expectedDeliveryMonth))} · source proposal ${esc(sel.sourceProposalId || '—')}${sel.cancelledMonth ? ` · cancelled ${esc(formatMonth(sel.cancelledMonth))}` : ''}${sel.cancellationFeeUsd ? ` · fee ${esc(formatUsd(sel.cancellationFeeUsd))}` : ''}</div>
        ${historyBlock(sel.history, 'Detail', 8)}
      </div>`, { iconName: 'target' }) : '';
      return `<div class="stack-md">${header}
        ${sectionBlock('Procurement orders', rows.length ? dataTable(['Contract', { label: 'Qty', right: true }, { label: 'Total', right: true }, { label: 'Paid', right: true }, { label: 'Installment', right: true }, 'Status', ''], rows) : '<p class="muted">No procurement orders yet. Approved acquisitions appear here.</p>', { iconName: 'inbox', meta: `${activeOrders.length} active` })}
        ${detail}
        ${noteLine('Cancelling an active order charges an 8% fee on the unpaid balance, cools relations with a foreign supplier and lowers approval. Orders stop delivering if installments cannot be paid.')}
      </div>`;
    }

    if (tab === 'record') {
      const catalogRows = ov.procurementCatalog.map((c) => `<tr>
        <td><strong>${esc(c.label)}</strong><div class="muted">${esc(c.description || '')}</div></td>
        <td class="mono right">$${esc(fmtScore(c.unitCostUsdM, 2))}M</td>
        <td class="mono right">${esc(String(c.leadMonths))} mo</td>
      </tr>`);
      return `<div class="stack-md">${header}
        ${sectionBlock('Acquisition categories', dataTable(['Category', { label: 'Modeled unit cost', right: true }, { label: 'Lead time', right: true }], catalogRows), { iconName: 'layers', meta: 'abstract categories' })}
        ${sectionBlock('Record & safeguards', `<div class="stack-sm">
          ${noteLine('All categories are strategic abstractions. Unit costs and lead times are modeled planning values, not offers, contracts or confirmed real-world prices. No specifications, technical data, targeting or operational guidance are tracked.')}
          ${noteLine('Every acquisition is submitted as a Cabinet proposal and needs approval; the approving authority may include parliament or joint decision-making.')}
          ${historyBlock(ov.history, 'Detail', 16)}
        </div>`, { iconName: 'history' })}
      </div>`;
    }

    const form = procurementForm(st, ov);
    const quote = quoteProcurement(ctx.world, cid, {
      categoryId: form.categoryId,
      quantity: Math.max(1, Math.round(Number(form.quantity) || 1)),
      supplierIso3: form.supplierIso3,
      coProduction: form.coProduction === 'yes'
    });
    const catOptions = ov.procurementCatalog.map((c) => `<option value="${esc(c.id)}" ${c.id === form.categoryId ? 'selected' : ''}>${esc(c.label)} — $${esc(fmtScore(c.unitCostUsdM, 2))}M · ${esc(String(c.leadMonths))} mo</option>`).join('');
    const supplierOptions = ov.suppliers.map((s) => `<option value="${esc(s.iso3)}" ${s.iso3 === form.supplierIso3 ? 'selected' : ''}>${esc(s.name)}${s.domestic ? ' (domestic)' : ''} · ${esc(s.iso3)}</option>`).join('');
    return `<div class="stack-md">${header}
      <div class="grid-2" style="display:grid;grid-template-columns:1.05fr 1fr;gap:14px">
        ${sectionBlock('Plan an acquisition', `<div class="stack-sm">
          <label class="menu-field"><span>Equipment category</span><select class="gs-input" data-change="formField" data-field="categoryId">${catOptions}</select></label>
          <div class="grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <label class="menu-field"><span>Quantity</span><input class="gs-input" type="number" min="1" max="2000" step="1" value="${esc(String(form.quantity))}" data-change="formField" data-field="quantity"></label>
            <label class="menu-field"><span>Supplier</span><select class="gs-input" data-change="formField" data-field="supplierIso3">${supplierOptions}</select></label>
          </div>
          <div class="grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <label class="menu-field"><span>Co-production</span><select class="gs-input" data-change="formField" data-field="coProduction">
              <option value="no" ${form.coProduction !== 'yes' ? 'selected' : ''}>No — direct purchase</option>
              <option value="yes" ${form.coProduction === 'yes' ? 'selected' : ''}>Yes — co-produce (needs industrial base)</option>
            </select></label>
            <label class="menu-field"><span>Programme name (optional)</span><input class="gs-input" type="text" maxlength="120" placeholder="e.g. Fleet renewal programme" value="${esc(form.name || '')}" data-change="formField" data-field="name"></label>
          </div>
          <div class="row wrap" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button class="btn btn-primary" data-action="order-procurement" ${quote?.ok === false ? 'disabled' : ''}>Submit for approval</button>
            <button class="btn btn-sm btn-secondary" data-action="reset-quote">Reset</button>
          </div>
          ${noteLine('Submitting creates a Cabinet proposal (approve full or 50% quantity). The contract starts only after approval and the first installment is charged.')}
        </div>`, { iconName: 'target', meta: 'quote preview' })}
        ${sectionBlock('Modeled quote', `<div class="stack-sm">
          ${quoteBlock(quote)}
          ${noteLine('Quotes are modeled strategic estimates; unit costs change with domestic industrial capacity, foreign supply and co-production. They are not real-world price offers.')}
        </div>`, { iconName: 'treasury', meta: quote?.ok === false ? 'unavailable' : 'estimate' })}
      </div>
      ${noteLine('No specifications, technical parameters, targeting, deployment or combat procedures are provided or stored.')}
    </div>`;
  },
  actions: {
    'select-order'(ctx, st, ds) {
      st.orderId = ds.order || null;
      return null;
    },
    'reset-quote'(ctx, st) {
      st.form = {};
      return { message: 'Quote inputs reset.', kind: 'ok' };
    },
    'order-procurement'(ctx, st) {
      const cid = activeCountryId(ctx, st);
      const ov = getMilitaryOverview(ctx.world, cid);
      if (!ov) return { message: 'No country selected.', kind: 'err' };
      const form = procurementForm(st, ov);
      const quantity = Math.max(1, Math.round(Number(form.quantity) || 1));
      if (quantity > 2000) return { message: 'Single contracts are limited to 2,000 units.', kind: 'err' };
      const res = orderMilitaryProcurement(ctx.world, cid, {
        categoryId: form.categoryId,
        quantity,
        supplierIso3: form.supplierIso3,
        coProduction: form.coProduction === 'yes',
        name: form.name || ''
      }, ctx.month);
      if (res?.ok) {
        form.name = '';
        return {
          message: `${res.message || 'Procurement submitted.'} Review it in Cabinet → Proposals (and possibly parliament).`,
          kind: 'ok', toast: true
        };
      }
      return resultFeedback(res, 'Order could not be submitted.');
    },
    'cancel-order'(ctx, st, ds) {
      const cid = activeCountryId(ctx, st);
      const res = cancelMilitaryProcurement(ctx.world, cid, ds.order, ctx.month);
      return resultFeedback(res, 'Order cancelled.');
    },
    'open-cabinet'() {
      return { open: 'cabinet', openOptions: { tab: 'proposals' } };
    },
    'open-inventory'() {
      return { open: 'militaryInventory', openOptions: { tab: 'inventory' } };
    }
  },
  changes: {
    formField(ctx, st, value, el) {
      const form = formState(st);
      const field = el.dataset.field;
      if (!field) return null;
      form[field] = field === 'quantity' ? value : value;
      return null;
    }
  }
};
