/**
 * Society windows: Environment, Healthcare, Education, Migration, Science &
 * Technology, Tourism, Media & Press Freedom, Judiciary & Rule of Law, and
 * Culture & Soft Power. Programmes create pending Cabinet proposals; emergency
 * and migration actions execute immediately with real treasury charges.
 */

import { esc, fmtCompactUsd, fmtCompactNum, fmtPct, fmtScore } from '../format.js?v=35';
import { icon } from '../icons.js?v=35';
import {
  dataTable, emptyBox, ledgerRow, ledgerList, meterBlock, noteLine,
  sectionBlock, statGrid, statTile, tag
} from '../components.js?v=35';
import { formatMonth } from './helpers.js?v=38';
import {
  resultFeedback, activeCountryId, countrySelect, countryName, listCountries, formatUsd, formatUsdBn,
  effectChips, statusTag, historyBlock, signed, safeArray, note
} from './statecraft-common.js?v=36';
import {
  getEnvironmentOverview, getHealthcareOverview, getEducationOverview, getMigrationOverview,
  getScienceOverview, getTourismOverview, getMediaOverview, getJudiciaryOverview, getCultureOverview,
  launchSocietyProgram, joinClimateAgreement, withdrawClimateAgreement, respondToHealthEmergency,
  takeMigrationAction, setVisaPolicy, setMediaPolicy, fileMajorCase, attemptCourtInterference,
  launchScienceProject, establishSciencePartnership, introduceLegislation
} from '../../statecraft-society.js?v=2';

function clampPct(v) { return Math.max(0, Math.min(100, Number(v) || 0)); }

function indexMeter(label, value, invert = false) {
  const n = Number(value);
  const shown = Number.isFinite(n) ? fmtScore(n, 1) : '—';
  const pct = clampPct(n);
  const cls = invert ? (pct < 30 ? 'good' : pct < 55 ? 'mid' : 'bad') : (pct >= 65 ? 'good' : pct >= 40 ? 'mid' : 'bad');
  return meterBlock({ label, value: shown, pct, cls });
}

function indicatorGrid(items) {
  return `<div class="grid-4" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px">${items.map((i) => indexMeter(i.label, i.value, i.invert)).join('')}</div>`;
}

function indicatorTags(items) {
  return `<div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">${items.map(([label, value]) => `<span class="tag">${esc(label)}: <b>${esc(value)}</b></span>`).join('')}</div>`;
}

function activeProgramsBlock(programs, title = 'Active programmes') {
  const list = safeArray(programs);
  if (!list.length) return `<p class="muted">No active programmes in this domain.</p>`;
  return `<div class="stack-sm">${list.map((p) => `<div class="ledger-row" style="display:flex;justify-content:space-between;gap:8px;padding:4px 0">
    <div><strong>${esc(p.name || p.label || p.programId || 'Programme')}</strong> <span class="muted">· started ${esc(formatMonth(p.startedMonth))}${p.monthsRemaining != null ? ` · ${esc(String(p.monthsRemaining))}/${esc(String(p.monthsTotal ?? '—'))} months left` : ''}${p.costUsd ? ` · ${esc(formatUsd(p.costUsd))}` : ''}</span></div>
    ${statusTag(p.status || 'active')}
  </div>`).join('')}</div>`;
}

function programmeCards(domain, programmes, activePrograms = []) {
  const activeIds = new Set(safeArray(activePrograms).map((p) => p.programId || p.id));
  const list = safeArray(programmes);
  if (!list.length) return `<p class="muted">No programmes available for this country.</p>`;
  return `<div class="option-card-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:8px">${list.map((p) => `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px;display:flex;flex-direction:column;gap:6px">
    <div style="display:flex;justify-content:space-between;gap:6px;align-items:flex-start"><strong>${esc(p.name)}</strong>${activeIds.has(p.id) ? '<span class="tag ok">Active</span>' : ''}</div>
    <div class="muted">${esc(p.description || '')}</div>
    <div class="row wrap" style="display:flex;gap:4px;flex-wrap:wrap">${effectChips(p.effect || p.effects)}</div>
    <div class="muted">${esc(formatUsd(p.costUsd))} · ${esc(String(p.months ?? '—'))} months${p.deliveryNote ? ` · ${esc(p.deliveryNote)}` : ''}</div>
    <div><button class="btn btn-sm btn-primary" data-action="launch-program" data-domain="${esc(domain)}" data-program="${esc(p.id)}">Submit to Cabinet</button></div>
  </div>`).join('')}</div>`;
}

function textInput(field, value, placeholder = '') {
  return `<input class="gs-input" type="text" data-change="formField" data-field="${esc(field)}" value="${esc(value || '')}" placeholder="${esc(placeholder)}">`;
}

function selectInput(field, value, options) {
  return `<select class="gs-input" data-change="formField" data-field="${esc(field)}">${options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
}

function requireCountry(ctx, st) {
  const cid = activeCountryId(ctx, st);
  if (!cid) return { cid: null, empty: emptyBox('population', 'No country selected', 'Start or load a campaign to view social systems.') };
  return { cid, empty: null };
}

function pendingNote(result, noun = 'proposal') {
  const fb = resultFeedback(result, 'Submitted.');
  if (result?.ok && result.proposal && result.proposal.status === 'pending') {
    fb.message += ' It is pending a Cabinet decision.';
  }
  return fb;
}

/* ------------------------------------------------------------------ */
/* Environment                                                        */
/* ------------------------------------------------------------------ */

export const environmentWindow = {
  id: 'environment',
  title: 'Environment & Climate',
  subtitle: 'Environmental quality, climate resilience, programmes and international agreements',
  icon: 'layers',
  size: 'wide',
  tabs: [
    { id: 'environment', label: 'Environment', icon: 'layers' },
    { id: 'climate', label: 'Climate agreements', icon: 'scale' },
    { id: 'record', label: 'Record', icon: 'history' }
  ],
  defaultTab: 'environment',
  defaultState: () => ({ pledges: {}, _sent: {} }),
  headerTags(ctx, st) {
    const { cid } = requireCountry(ctx, st);
    if (!cid) return '';
    const ov = getEnvironmentOverview(ctx.world, cid);
    return ov ? `<span class="tag ${ov.activeEvents?.length ? 'warn' : 'ok'}">${ov.activeEvents?.length || 0} active hazards</span><span class="tag">Renewables ${esc(fmtPct(ov.energy?.renewableSharePct ?? 0, 0))}</span>` : '';
  },
  render(ctx, st, params, tab) {
    const { cid, empty } = requireCountry(ctx, st);
    if (!cid) return empty;
    const ov = getEnvironmentOverview(ctx.world, cid);
    if (!ov) return emptyBox('layers', 'No environmental data', 'No environmental profile is available for this country.');
    const env = ov.environment || {};
    if (tab === 'record') return sectionBlock('Environmental record', historyBlock(ov.history, 'Event', 20));
    if (tab === 'climate') {
      const pledges = st.pledges || {};
      const agreements = ov.climateAgreements || [];
      const progress = ov.emissionsProgress || [];
      return `<div class="stack-md">
        ${sectionBlock('Emissions progress against pledges', progress.length ? progress.map((p) => `<div class="stack-sm" style="margin-bottom:8px">
          <div><strong>${esc(p.name || p.agreementId)}</strong> <span class="muted">· baseline ${esc(fmtScore(p.baseline, 1))} → target ${esc(fmtScore(p.target, 1))} · current ${esc(fmtScore(p.current, 1))} · compliance ${esc(fmtScore(p.complianceScore, 0))}/100</span></div>
          ${indexMeter('Progress toward target', p.baseline > p.target ? Math.max(0, Math.min(100, ((p.baseline - p.current) / (p.baseline - p.target)) * 100)) : 0)}
        </div>`).join('') : '<p class="muted">No active climate pledges. Join an agreement below to set a tracked emissions-intensity target.</p>')}
        ${sectionBlock('Climate agreements', `<div class="stack-sm">${agreements.map((a) => {
          const m = a.membership;
          const active = m && m.status === 'active';
          const inputVal = Number.isFinite(Number(pledges[a.id])) ? Number(pledges[a.id]) : (a.id === 'paris-2015' ? 30 : a.id === 'kyoto-1997' ? 18 : 12);
          return `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px">
            <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><strong>${esc(a.name)}</strong>${active ? `<span class="tag ok">Party · since ${esc(formatMonth(m.joinedMonth))}</span>` : (m ? statusTag(m.status) : '<span class="tag">Not a party</span>')}</div>
            <div class="muted">${esc(a.objective || '')} · ${esc(a.secretariat || '')} · est. ${esc(String(a.foundedYear ?? '—'))}</div>
            ${active ? `<div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap;margin:6px 0">
              <span class="tag">Pledge −${esc(String(m.pledge?.reductionPct ?? '—'))}% intensity</span>
              <span class="tag">Compliance ${esc(fmtScore(m.complianceScore ?? 0, 0))}/100</span>
              ${m.shortfallMonths ? `<span class="tag warn">${esc(String(m.shortfallMonths))} shortfall month(s)</span>` : ''}
              <span class="tag">${esc(a.defaultPledge || '')}</span>
            </div>
            <button class="btn btn-sm btn-danger" data-action="withdraw-agreement" data-agreement="${esc(a.id)}">Withdraw</button>
            ${noteLine('Withdrawal carries reputational and soft-power costs. Compliance is tracked against real energy, production and environment indicators.')}`
            : `<div class="row" style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:6px">
              <label class="menu-field" style="max-width:200px"><span>Emissions-intensity reduction pledge (%)</span>
                <input class="gs-input" type="number" min="5" max="80" step="1" data-change="pledge" data-agreement="${esc(a.id)}" value="${esc(String(inputVal))}">
              </label>
              <button class="btn btn-sm btn-primary" data-action="join-agreement" data-agreement="${esc(a.id)}">Join (submits to Cabinet)</button>
            </div>`}
          </div>`;
        }).join('')}</div>`)}
      </div>`;
    }
    const hazards = ov.activeEvents || [];
    return `<div class="stack-md">
      <div class="grid-2">
        ${sectionBlock('Environmental quality', indicatorGrid([
          { label: 'Water stress (lower better)', value: env.waterStress, invert: true },
          { label: 'Pollution index (lower better)', value: env.pollutionIndex, invert: true },
          { label: 'Emissions intensity (lower better)', value: env.emissionsIndex, invert: true },
          { label: 'Biodiversity', value: env.biodiversityIndex },
          { label: 'Climate risk (lower better)', value: env.climateRiskIndex, invert: true },
          { label: 'Climate resilience', value: env.climateResilience },
          { label: 'Disaster preparedness', value: env.disasterPreparedness },
          { label: 'Restoration', value: env.restorationIndex },
          { label: 'Agriculture resilience', value: env.agricultureResilience },
          { label: 'Waste management', value: env.wasteManagementIndex }
        ]))}
        ${sectionBlock('Energy & security context', `<div class="stack-sm">
          ${indicatorTags([
            ['Renewable share', fmtPct(ov.energy?.renewableSharePct ?? 0, 1)],
            ['Import dependency', fmtPct(ov.energy?.importDependencyPct ?? 0, 1)],
            ['Supply security', fmtScore(ov.energy?.supplySecurityIndex ?? 0, 1)],
            ['Emergency preparedness', fmtScore(ov.emergencyPreparedness ?? 0, 1)]
          ])}
          <div><button class="btn btn-sm btn-secondary" data-action="open-energy">Open Energy & Resources</button></div>
          ${hazards.length ? `<div><strong>Active hazards</strong>${hazards.map((e) => `<div class="ledger-row" style="padding:4px 0"><strong>${esc(e.label || e.type)}</strong> <span class="muted">· severity ${esc(String(e.severity ?? '—'))} · ${esc(String(e.monthsRemaining ?? '—'))} mo left · damage ${esc(formatUsd(e.infrastructureDamage || 0))}</span>${e.cause ? `<div class="muted">${esc(e.cause)}</div>` : ''}</div>`).join('')}</div>` : '<p class="muted">No active environmental hazards.</p>'}
        </div>`)}
      </div>
      ${sectionBlock('Environment programmes', programmeCards('environment', ov.programmes, env.programs))}
      ${sectionBlock('Active programmes', activeProgramsBlock(env.programs))}
      ${note(ov.note)}
    </div>`;
  },
  actions: {
    'open-energy': () => ({ open: 'energy' }),
    'launch-program': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return pendingNote(launchSocietyProgram(ctx.world, cid, ds.domain, ds.program, ctx.month), 'Programme');
    },
    'join-agreement': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      const pct = Number(st.pledges?.[ds.agreement] ?? (ds.agreement === 'paris-2015' ? 30 : ds.agreement === 'kyoto-1997' ? 18 : 12));
      return pendingNote(joinClimateAgreement(ctx.world, cid, ds.agreement, { reductionPct: pct }, ctx.month), 'Agreement');
    },
    'withdraw-agreement': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return resultFeedback(withdrawClimateAgreement(ctx.world, cid, ds.agreement, ctx.month), 'Withdrawn.');
    }
  },
  changes: {
    pledge(ctx, st, value, el) {
      st.pledges ||= {};
      st.pledges[el.dataset.agreement] = Math.max(5, Math.min(80, Number(value) || 12));
      return null;
    }
  }
};

/* ------------------------------------------------------------------ */
/* Healthcare                                                         */
/* ------------------------------------------------------------------ */

export const healthcareWindow = {
  id: 'healthcare',
  title: 'Healthcare & Public Health',
  subtitle: 'Health system capacity, emergency response and public health programmes',
  icon: 'hospital',
  size: 'wide',
  defaultState: () => ({}),
  headerTags(ctx, st) {
    const { cid } = requireCountry(ctx, st);
    if (!cid) return '';
    const ov = getHealthcareOverview(ctx.world, cid);
    return ov ? `<span class="tag ${ov.activeEmergencies?.length ? 'warn' : 'ok'}">${ov.activeEmergencies?.length || 0} active emergencies</span><span class="tag">Capacity ${esc(fmtScore(ov.healthcare?.capacity ?? 0, 0))}</span>` : '';
  },
  render(ctx, st) {
    const { cid, empty } = requireCountry(ctx, st);
    if (!cid) return empty;
    const ov = getHealthcareOverview(ctx.world, cid);
    if (!ov) return emptyBox('hospital', 'No health data', 'No health system profile is available.');
    const h = ov.healthcare || {};
    const active = ov.activeEmergencies || [];
    const past = ov.pastEmergencies || [];
    const actions = ov.emergencyActions || [];
    return `<div class="stack-md">
      ${sectionBlock('Health system', `<div class="stack-sm">
        ${indicatorGrid([
          { label: 'Capacity', value: h.capacity },
          { label: 'Access', value: h.access },
          { label: 'Quality', value: h.quality },
          { label: 'Prevention', value: h.prevention },
          { label: 'Preparedness', value: h.preparedness },
          { label: 'Emergency preparedness', value: h.emergencyPreparedness }
        ])}
        ${indicatorTags([
          ['Hospitals', fmtCompactNum(h.hospitals ?? 0)],
          ['Workforce', fmtCompactNum(h.workforce ?? 0)],
          ['Capacity utilisation', fmtPct(ov.capacityUtilizationPct ?? 0, 0)],
          ['Active emergencies', String(active.length)]
        ])}
      </div>`)}
      ${active.length ? sectionBlock('Active health emergencies', active.map((e) => `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><strong>${esc(e.label || e.typeId)}</strong><span class="tag danger">Severity ${esc(fmtScore(e.severity ?? 0, 1))}/5</span></div>
        <div class="muted">Started ${esc(formatMonth(e.startedMonth))} · ${esc(String(e.monthsActive ?? 0))} months active · spread index ${esc(fmtScore(e.spreadIndex ?? 0, 1))} · economic drag ${esc(fmtScore(e.economicDrag ?? 0, 2))} · public trust ${esc(fmtScore(e.publicTrust ?? 0, 0))}</div>
        ${(e.measures || []).length ? `<div class="row wrap" style="display:flex;gap:4px;flex-wrap:wrap;margin:6px 0">${e.measures.map((m) => `<span class="tag">${esc(m.label || m.actionId)} · ${esc(formatMonth(m.month))} · ${esc(formatUsd(m.costUsd))}</span>`).join('')}</div>` : ''}
        <div class="stack-sm"><strong>Emergency response</strong>${actions.map((a) => `<div class="ledger-row" style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:4px 0">
          <div><strong>${esc(a.label)}</strong> <span class="muted">· ${esc(a.description || '')}</span> <span class="tag">${esc(formatUsd(a.costUsd))}</span> ${effectChips(a.effect)}</div>
          <button class="btn btn-sm btn-primary" data-action="emergency-action" data-emergency="${esc(e.id)}" data-measure="${esc(a.id)}">Apply</button>
        </div>`).join('')}</div>
      </div>`).join('')) : '<p class="muted">No active health emergencies. Preparedness and capacity still drive resilience to future outbreaks.</p>'}
      ${sectionBlock('Public health programmes', programmeCards('health', ov.programmes, h.programs))}
      ${sectionBlock('Active programmes', activeProgramsBlock(h.programs))}
      ${past.length ? sectionBlock('Past emergencies', dataTable(['Emergency', 'Started', 'Resolved', 'Peak severity'], past.map((e) => `<tr><td>${esc(e.label || e.typeId)}</td><td class="mono">${esc(formatMonth(e.startedMonth))}</td><td class="mono">${esc(formatMonth(e.resolvedMonth))}</td><td class="right mono">${esc(fmtScore(e.peakSeverity ?? e.severity ?? 0, 1))}</td></tr>`))) : ''}
      ${sectionBlock('Health record', historyBlock(h.history, 'Event', 14))}
      ${note(ov.note)}
    </div>`;
  },
  actions: {
    'launch-program': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return pendingNote(launchSocietyProgram(ctx.world, cid, ds.domain, ds.program, ctx.month), 'Programme');
    },
    'emergency-action': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return resultFeedback(respondToHealthEmergency(ctx.world, cid, ds.emergency, ds.measure, ctx.month), 'Emergency measure applied.');
    }
  }
};

/* ------------------------------------------------------------------ */
/* Education                                                          */
/* ------------------------------------------------------------------ */

export const educationWindow = {
  id: 'education',
  title: 'Education & Skills',
  subtitle: 'Schools, teachers, tertiary education and workforce skills',
  icon: 'university',
  size: 'wide',
  defaultState: () => ({}),
  headerTags(ctx, st) {
    const { cid } = requireCountry(ctx, st);
    if (!cid) return '';
    const ov = getEducationOverview(ctx.world, cid);
    return ov ? `<span class="tag">Quality ${esc(fmtScore(ov.education?.quality ?? 0, 0))}</span><span class="tag">Enrolment ${esc(fmtPct(ov.education?.enrollmentPct ?? 0, 0))}</span>` : '';
  },
  render(ctx, st) {
    const { cid, empty } = requireCountry(ctx, st);
    if (!cid) return empty;
    const ov = getEducationOverview(ctx.world, cid);
    if (!ov) return emptyBox('university', 'No education data', 'No education profile is available.');
    const e = ov.education || {};
    return `<div class="stack-md">
      ${sectionBlock('Education system', `<div class="stack-sm">
        ${indicatorGrid([
          { label: 'Quality', value: e.quality },
          { label: 'Access', value: e.access },
          { label: 'Teacher supply', value: e.teacherSupply },
          { label: 'Satisfaction', value: e.satisfaction },
          { label: 'Digital readiness', value: e.digitalIndex },
          { label: 'Workforce quality', value: e.workforceQuality }
        ])}
        ${indicatorTags([
          ['Enrolment', fmtPct(e.enrollmentPct ?? 0, 1)],
          ['Literacy', fmtPct(e.literacyPct ?? 0, 1)],
          ['Vocational', fmtPct(e.vocationalPct ?? 0, 1)],
          ['Higher education', fmtPct(e.higherEducationPct ?? 0, 1)],
          ['Research output', fmtScore(e.researchOutput ?? 0, 1)],
          ['Schools', fmtCompactNum(e.schools ?? 0)]
        ])}
      </div>`)}
      ${sectionBlock('Education programmes', programmeCards('education', ov.programmes, e.programs))}
      ${sectionBlock('Active programmes', activeProgramsBlock(e.programs))}
      ${sectionBlock('Education record', historyBlock(ov.history, 'Event', 14))}
      ${note(ov.note)}
    </div>`;
  },
  actions: {
    'launch-program': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return pendingNote(launchSocietyProgram(ctx.world, cid, ds.domain, ds.program, ctx.month), 'Programme');
    }
  }
};

/* ------------------------------------------------------------------ */
/* Migration & Humanitarian Affairs                                   */
/* ------------------------------------------------------------------ */

export const migrationWindow = {
  id: 'migration',
  title: 'Migration & Humanitarian Affairs',
  subtitle: 'Immigration, asylum processing, reception capacity and integration',
  icon: 'border',
  size: 'wide',
  defaultState: () => ({}),
  headerTags(ctx, st) {
    const { cid } = requireCountry(ctx, st);
    if (!cid) return '';
    const ov = getMigrationOverview(ctx.world, cid);
    return ov ? `<span class="tag ${ov.crisis ? 'danger' : 'ok'}">${ov.crisis ? 'Displacement crisis active' : 'No active crisis'}</span><span class="tag">Integration ${esc(fmtScore(ov.migration?.integrationIndex ?? 0, 0))}</span>` : '';
  },
  render(ctx, st) {
    const { cid, empty } = requireCountry(ctx, st);
    if (!cid) return empty;
    const ov = getMigrationOverview(ctx.world, cid);
    if (!ov) return emptyBox('border', 'No migration data', 'No migration profile is available.');
    const m = ov.migration || {};
    const crisis = ov.crisis;
    return `<div class="stack-md">
      ${crisis ? sectionBlock('Active displacement crisis', `<div class="stack-sm">
        <div class="row wrap" style="display:flex;gap:6px;flex-wrap:wrap">
          <span class="tag danger">Pressure ${esc(fmtScore(crisis.pressure ?? 0, 1))}/6</span>
          <span class="tag">Inflow ${esc(fmtCompactNum(crisis.inflowPerMonth ?? 0))}/month</span>
          <span class="tag">Total inflow ${esc(fmtCompactNum(crisis.totalInflow ?? 0))}</span>
          <span class="tag">${esc(String(crisis.monthsRemaining ?? 0))} months remaining</span>
          <span class="tag">Origin: ${esc(crisis.origin || '—')}</span>
        </div>
        ${noteLine('Crisis pressure strains reception and integration capacity each month. Build capacity through programmes and apply immediate humanitarian actions below.')}
      </div>`) : ''}
      ${sectionBlock('Migration & asylum', `<div class="stack-sm">
        ${indicatorTags([
          ['Migrants', fmtCompactNum(m.migrants ?? 0)],
          ['Migrant stock', fmtPct(m.migrantStockSharePct ?? 0, 1)],
          ['Asylum backlog', fmtCompactNum(m.asylumBacklog ?? 0)],
          ['Remittances', formatUsdBn(m.remittanceInflowUsdBn ?? 0)],
          ['Workforce contribution', fmtPct(m.workforceContribution ?? 0, 1)]
        ])}
        ${indicatorGrid([
          { label: 'Integration', value: m.integrationIndex },
          { label: 'Border capacity', value: m.borderCapacity },
          { label: 'Reception capacity', value: m.receptionCapacity },
          { label: 'Humanitarian score', value: m.humanitarianScore },
          { label: 'Labour migration', value: m.laborMigration }
        ])}
      </div>`)}
      ${sectionBlock('Immediate humanitarian & processing actions', `<div class="stack-sm">${(ov.aidActions || []).map((a) => `<div class="ledger-row" style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:4px 0">
        <div><strong>${esc(a.name)}</strong> <span class="muted">· ${esc(a.description || '')}</span> <span class="tag">${esc(formatUsd(a.costUsd))}</span> ${effectChips(a.effect)}</div>
        <button class="btn btn-sm btn-primary" data-action="migration-action" data-measure="${esc(a.id)}">Apply</button>
      </div>`).join('')}</div>`)}
      ${sectionBlock('Migration programmes', programmeCards('migration', ov.programmes, m.programs))}
      ${sectionBlock('Active programmes', activeProgramsBlock(m.programs))}
      ${sectionBlock('Migration record', historyBlock(m.history, 'Event', 14))}
      ${note(ov.note)}
    </div>`;
  },
  actions: {
    'launch-program': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return pendingNote(launchSocietyProgram(ctx.world, cid, ds.domain, ds.program, ctx.month), 'Programme');
    },
    'migration-action': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return resultFeedback(takeMigrationAction(ctx.world, cid, ds.measure, ctx.month), 'Action applied.');
    }
  }
};

/* ------------------------------------------------------------------ */
/* Science & Technology                                               */
/* ------------------------------------------------------------------ */

export const scienceWindow = {
  id: 'science',
  title: 'Science & Technology',
  subtitle: 'Civilian research capacity, national programmes and international partnerships',
  icon: 'technology',
  size: 'wide',
  tabs: [
    { id: 'science', label: 'Research', icon: 'technology' },
    { id: 'projects', label: 'Projects & partners', icon: 'projects' },
    { id: 'record', label: 'Record', icon: 'history' }
  ],
  defaultTab: 'science',
  defaultState: () => ({ form: { categoryId: 'ai', scale: 1, name: '', partnerId: '', partnerCategory: 'ai' } }),
  headerTags(ctx, st) {
    const { cid } = requireCountry(ctx, st);
    if (!cid) return '';
    const ov = getScienceOverview(ctx.world, cid);
    return ov ? `<span class="tag">Research ${esc(fmtScore(ov.science?.researchOutput ?? 0, 0))}</span><span class="tag">Innovation ${esc(fmtScore(ov.science?.innovationIndex ?? 0, 0))}</span>` : '';
  },
  render(ctx, st, params, tab) {
    const { cid, empty } = requireCountry(ctx, st);
    if (!cid) return empty;
    const ov = getScienceOverview(ctx.world, cid);
    if (!ov) return emptyBox('technology', 'No science data', 'No research profile is available.');
    const s = ov.science || {};
    const cats = ov.categories || [];
    if (tab === 'record') return `<div class="stack-md">${sectionBlock('Research record', historyBlock(ov.history, 'Event', 20))}${note(ov.strategicNote)}</div>`;
    const f = st.form || {};
    if (tab === 'projects') {
      const projects = ov.projects || [];
      const partnerships = ov.partnerships || [];
      return `<div class="stack-md">
        ${sectionBlock('National research programmes', projects.length ? dataTable(['Project', 'Category', 'Status', 'Started', 'Remaining'], projects.map((p) => `<tr>
          <td>${esc(p.name || '—')}</td><td>${esc(p.categoryId || p.category || '—')}</td><td>${statusTag(p.status || 'active')}</td>
          <td class="mono">${esc(formatMonth(p.startedMonth))}</td><td class="right mono">${esc(p.monthsRemaining != null ? `${p.monthsRemaining} mo` : '—')}</td>
        </tr>`)) : '<p class="muted">No research projects launched yet.</p>')}
        ${sectionBlock('International research partnerships', partnerships.length ? dataTable(['Partner', 'Category', 'Status', 'Started'], partnerships.map((p) => `<tr>
          <td>${esc(countryName(ctx, p.partnerCountryId))}</td><td>${esc(p.categoryId || '—')}</td><td>${statusTag(p.status || 'active')}</td><td class="mono">${esc(formatMonth(p.startedMonth))}</td>
        </tr>`)) : '<p class="muted">No active research partnerships.</p>')}
        ${note(ov.strategicNote)}
      </div>`;
    }
    const catOptions = cats.map((c) => [c.id, c.name]);
    const countryOptions = listCountries(ctx).filter((c) => c.id !== String(cid)).map((c) => [c.id, c.name]);
    return `<div class="stack-md">
      ${sectionBlock('Research capacity', `<div class="stack-sm">
        ${indicatorTags([
          ['Research output', fmtScore(s.researchOutput ?? 0, 1)],
          ['Innovation index', fmtScore(s.innovationIndex ?? 0, 1)],
          ['Patents index', fmtScore(s.patentsIndex ?? 0, 1)],
          ['Active projects', String((ov.projects || []).filter((p) => p.status === 'active').length)],
          ['Partnerships', String((ov.partnerships || []).length)]
        ])}
        ${dataTable(['Category', 'Focus', 'Level', 'Output', 'Funding', 'Active'], cats.map((c) => `<tr>
          <td><strong>${esc(c.name)}</strong></td><td class="muted">${esc(c.effect || '—')}</td>
          <td style="min-width:120px">${indexMeter('', c.level)}</td>
          <td class="right mono">${esc(fmtScore(c.output ?? 0, 1))}</td>
          <td class="right mono">${esc(formatUsd(c.fundingUsd || 0))}</td>
          <td class="right mono">${esc(String(c.activeProjects ?? 0))}</td>
        </tr>`))}
      </div>`)}
      <div class="grid-2" style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
        ${sectionBlock('Launch a research programme', `<div class="stack-sm">
          <label class="menu-field"><span>Research category</span>${selectInput('categoryId', f.categoryId, catOptions)}</label>
          <label class="menu-field"><span>Scale</span>${selectInput('scale', f.scale, [[0.5, 'Pilot (0.5×)'], [1, 'Standard (1.0×)'], [1.5, 'Expanded (1.5×)'], [2, 'Flagship (2.0×)']])}</label>
          <label class="menu-field"><span>Programme name (optional)</span>${textInput('name', f.name, 'e.g. National AI institute')}</label>
          <div><button class="btn btn-sm btn-primary" data-action="launch-science">Submit programme to Cabinet</button></div>
          ${noteLine('Civilian research only. Dual-use topics stay at the level of research output and governance — no weapons design or technical military content is modelled.')}
        </div>`)}
        ${sectionBlock('Establish a research partnership', `<div class="stack-sm">
          <label class="menu-field"><span>Partner country</span>${selectInput('partnerId', f.partnerId, [['', 'Select a partner…'], ...countryOptions])}</label>
          <label class="menu-field"><span>Research category</span>${selectInput('partnerCategory', f.partnerCategory, catOptions)}</label>
          <div><button class="btn btn-sm btn-primary" data-action="establish-partnership">Propose partnership</button></div>
          ${noteLine('Partnerships cost a direct appropriation and boost both partners’ research output when approved.')}
        </div>`)}
      </div>
    </div>`;
  },
  actions: {
    'launch-science': (ctx, st) => {
      const { cid } = requireCountry(ctx, st);
      const f = st.form || {};
      const res = launchScienceProject(ctx.world, cid, { categoryId: f.categoryId || 'ai', scale: Number(f.scale) || 1, name: String(f.name || '').trim() || undefined }, ctx.month);
      if (res?.ok) st.form = { ...f, name: '' };
      return pendingNote(res, 'Research programme');
    },
    'establish-partnership': (ctx, st) => {
      const { cid } = requireCountry(ctx, st);
      const f = st.form || {};
      if (!f.partnerId) return { message: 'Select a partner country first.', kind: 'err', toast: true };
      return pendingNote(establishSciencePartnership(ctx.world, cid, f.partnerId, f.partnerCategory || 'ai', ctx.month), 'Partnership');
    }
  },
  changes: {
    formField(ctx, st, value, el) {
      st.form ||= {};
      st.form[el.dataset.field] = el.dataset.field === 'scale' ? Number(value) : value;
      return null;
    }
  }
};

/* ------------------------------------------------------------------ */
/* Tourism                                                            */
/* ------------------------------------------------------------------ */

export const tourismWindow = {
  id: 'tourism',
  title: 'Tourism & Visas',
  subtitle: 'Visitor economy, connectivity, promotion and visa policy',
  icon: 'map',
  size: 'wide',
  defaultState: () => ({}),
  headerTags(ctx, st) {
    const { cid } = requireCountry(ctx, st);
    if (!cid) return '';
    const ov = getTourismOverview(ctx.world, cid);
    return ov ? `<span class="tag">${esc(fmtScore(ov.tourism?.arrivalsM ?? 0, 1))}M arrivals</span><span class="tag">${esc(fmtPct(ov.arrivalsGrowthPct ?? 0, 1, true))} YoY</span>` : '';
  },
  render(ctx, st) {
    const { cid, empty } = requireCountry(ctx, st);
    if (!cid) return empty;
    const ov = getTourismOverview(ctx.world, cid);
    if (!ov) return emptyBox('map', 'No tourism data', 'No tourism profile is available.');
    const t = ov.tourism || {};
    const policies = ov.visaPolicies || [];
    const active = policies.find((p) => p.active);
    return `<div class="stack-md">
      ${sectionBlock('Visitor economy', `<div class="stack-sm">
        ${indicatorTags([
          ['Arrivals', `${fmtScore(t.arrivalsM ?? 0, 2)}M`],
          ['Revenue', `$${fmtScore(t.revenueBn ?? 0, 2)}B`],
          ['Arrivals growth', fmtPct(ov.arrivalsGrowthPct ?? 0, 1, true)],
          ['Revenue growth', fmtPct(ov.revenueGrowthPct ?? 0, 1, true)],
          ['Visa openness', fmtScore(t.visaOpenness ?? 0, 1)]
        ])}
        ${indicatorGrid([
          { label: 'Connectivity', value: t.connectivity },
          { label: 'Hotel capacity', value: t.hotelCapacityIndex },
          { label: 'Attractions', value: t.attractionsIndex },
          { label: 'Promotion', value: t.promotionIndex },
          { label: 'Sustainability', value: t.sustainabilityIndex },
          { label: 'Seasonality risk (lower better)', value: t.seasonalityRisk, invert: true }
        ])}
      </div>`)}
      ${sectionBlock('Visa policy', `<div class="stack-sm">
        <div class="muted">Current policy: <strong>${esc(active?.label || t.visaPolicy || '—')}</strong>. Changes are submitted to Cabinet.</div>
        <div class="option-card-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px">${policies.map((p) => `<div class="reform-card" style="padding:10px;border:1px solid ${p.active ? 'var(--gold, #c9a227)' : 'var(--border)'};border-radius:8px">
          <strong>${esc(p.label)}</strong>
          <div class="muted">${esc(p.description || '')}</div>
          <div class="row wrap" style="display:flex;gap:4px;flex-wrap:wrap;margin:4px 0"><span class="tag">Openness ${esc(signed(p.visaOpenness, 0))}</span><span class="tag">Approval ${esc(signed(p.approval, 1))}</span></div>
          ${p.active ? '<span class="tag ok">Active policy</span>' : `<button class="btn btn-sm btn-secondary" data-action="set-visa" data-policy="${esc(p.id)}">Adopt policy</button>`}
        </div>`).join('')}</div>
      </div>`)}
      ${sectionBlock('Tourism programmes', programmeCards('tourism', ov.programmes, t.programs))}
      ${sectionBlock('Active programmes', activeProgramsBlock(t.programs))}
      ${sectionBlock('Tourism record', historyBlock(ov.history, 'Event', 14))}
      ${note(ov.note)}
    </div>`;
  },
  actions: {
    'launch-program': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return pendingNote(launchSocietyProgram(ctx.world, cid, ds.domain, ds.program, ctx.month), 'Programme');
    },
    'set-visa': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return pendingNote(setVisaPolicy(ctx.world, cid, ds.policy, ctx.month), 'Visa policy');
    }
  }
};

/* ------------------------------------------------------------------ */
/* Media & Press Freedom                                              */
/* ------------------------------------------------------------------ */

export const mediaWindow = {
  id: 'media',
  title: 'Media & Press Freedom',
  subtitle: 'Press pluralism, journalist safety, information integrity and media policy',
  icon: 'eye',
  size: 'wide',
  defaultState: () => ({}),
  headerTags(ctx, st) {
    const { cid } = requireCountry(ctx, st);
    if (!cid) return '';
    const ov = getMediaOverview(ctx.world, cid);
    return ov ? `<span class="tag ok">Freedom ${esc(fmtScore(ov.media?.mediaFreedom ?? 0, 0))}</span><span class="tag">${esc(ov.currentPolicy?.label || '')}</span>` : '';
  },
  render(ctx, st) {
    const { cid, empty } = requireCountry(ctx, st);
    if (!cid) return empty;
    const ov = getMediaOverview(ctx.world, cid);
    if (!ov) return emptyBox('eye', 'No media data', 'No media profile is available.');
    const m = ov.media || {};
    const policies = ov.policies || [];
    return `<div class="stack-md">
      <div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px">
        <strong>${icon('scale', 14)} Expression protection</strong>
        ${noteLine(ov.note)}
        ${ov.criticismNote ? noteLine(ov.criticismNote) : noteLine('Lawful criticism of the government is protected expression, not a security threat.')}
      </div>
      ${sectionBlock('Media environment', `<div class="stack-sm">
        ${indicatorGrid([
          { label: 'Media freedom', value: m.mediaFreedom },
          { label: 'Press pluralism', value: m.pressPluralism },
          { label: 'Journalist safety', value: m.journalistSafety },
          { label: 'Information integrity', value: m.informationIntegrity },
          { label: 'Public trust', value: m.publicTrust },
          { label: 'Transparency', value: m.transparencyIndex },
          { label: 'Polarization (lower better)', value: m.polarizationIndex, invert: true },
          { label: 'Disinformation risk (lower better)', value: m.disinformationRisk, invert: true }
        ])}
      </div>`)}
      ${sectionBlock('Media policy', `<div class="stack-sm">
        <div class="muted">Current policy: <strong>${esc(ov.currentPolicy?.label || m.policy || '—')}</strong>. Changes are submitted to Cabinet.</div>
        <div class="option-card-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px">${policies.map((p) => {
          const restrictive = ['managed', 'restricted'].includes(p.id);
          return `<div class="reform-card" style="padding:10px;border:1px solid ${p.active ? 'var(--gold, #c9a227)' : restrictive ? 'rgba(200,60,60,.5)' : 'var(--border)'};border-radius:8px">
            <strong>${esc(p.label)}</strong>${restrictive ? ' <span class="tag danger">Restrictive</span>' : ''}
            <div class="muted">${esc(p.description || '')}</div>
            <div class="row wrap" style="display:flex;gap:4px;flex-wrap:wrap;margin:4px 0">
              <span class="tag">Independence ${esc(signed(p.independence, 0))}</span><span class="tag">Freedom ${esc(signed(p.freedom, 0))}</span>
              <span class="tag">Integrity ${esc(signed(p.integrity, 0))}</span><span class="tag">Polarization ${esc(signed(p.polarization, 0))}</span>
            </div>
            ${p.active ? '<span class="tag ok">Active policy</span>' : `<button class="btn btn-sm ${restrictive ? 'btn-danger' : 'btn-secondary'}" data-action="set-media" data-policy="${esc(p.id)}">${restrictive ? 'Adopt restrictive policy' : 'Adopt policy'}</button>`}
          </div>`;
        }).join('')}</div>
        ${noteLine('Restrictive policies reduce press freedom, information integrity and trust over time; lawful criticism of the government remains legitimate and is never recorded as a security offence by this system.')}
      </div>`)}
      ${sectionBlock('Media landscape', dataTable(['Outlet role', 'Type', 'Reach', 'Independence', 'Trust'], (ov.outlets || []).map((o) => `<tr>
        <td>${esc(o.role || '—')}</td><td>${esc(o.type || '—')}</td><td class="right mono">${esc(fmtPct(o.reachPct ?? 0, 0))}</td>
        <td class="right mono">${esc(String(o.independence ?? '—'))}</td><td class="right mono">${esc(String(o.trust ?? '—'))}</td>
      </tr>`)))}
      ${sectionBlock('Media programmes', programmeCards('media', ov.programmes, m.programs))}
      ${sectionBlock('Active programmes', activeProgramsBlock(m.programs))}
      ${sectionBlock('Media record', historyBlock(ov.history, 'Event', 14))}
    </div>`;
  },
  actions: {
    'launch-program': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return pendingNote(launchSocietyProgram(ctx.world, cid, ds.domain, ds.program, ctx.month), 'Programme');
    },
    'set-media': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return pendingNote(setMediaPolicy(ctx.world, cid, ds.policy, ctx.month), 'Media policy');
    }
  }
};

/* ------------------------------------------------------------------ */
/* Judiciary & Rule of Law                                            */
/* ------------------------------------------------------------------ */

export const judiciaryWindow = {
  id: 'judiciary',
  title: 'Judiciary & Rule of Law',
  subtitle: 'Independent courts, major cases, justice reform and legislation',
  icon: 'scale',
  size: 'wide',
  tabs: [
    { id: 'judiciary', label: 'Courts', icon: 'scale' },
    { id: 'cases', label: 'Major cases', icon: 'crown' },
    { id: 'legislation', label: 'Legislation', icon: 'policy' },
    { id: 'record', label: 'Record', icon: 'history' }
  ],
  defaultTab: 'judiciary',
  defaultState: () => ({ form: { caseTitle: '', caseType: 'constitutional', caseDesc: '', caseInterest: 60, lawTitle: '', lawArea: 'justice', lawMinistry: 'justice', lawDesc: '', lawPriority: 'normal' } }),
  headerTags(ctx, st) {
    const { cid } = requireCountry(ctx, st);
    if (!cid) return '';
    const ov = getJudiciaryOverview(ctx.world, cid);
    return ov ? `<span class="tag ok">Independence ${esc(fmtScore(ov.judiciary?.judicialIndependence ?? 0, 0))}</span><span class="tag">${ov.pendingCases?.length || 0} pending cases</span>` : '';
  },
  render(ctx, st, params, tab) {
    const { cid, empty } = requireCountry(ctx, st);
    if (!cid) return empty;
    const ov = getJudiciaryOverview(ctx.world, cid);
    if (!ov) return emptyBox('scale', 'No judiciary data', 'No judicial profile is available.');
    const j = ov.judiciary || {};
    const f = st.form || {};
    if (tab === 'record') return `<div class="stack-md">${sectionBlock('Judicial record', historyBlock(ov.history, 'Event', 20))}${note(ov.note)}</div>`;
    if (tab === 'legislation') {
      const laws = ov.legislation || [];
      return `<div class="stack-md">
        ${sectionBlock('Propose legislation', `<div class="stack-sm">
          <div class="grid-2">
            <label class="menu-field"><span>Title</span>${textInput('lawTitle', f.lawTitle, 'e.g. Access to Information Act')}</label>
            <label class="menu-field"><span>Policy area</span>${selectInput('lawArea', f.lawArea, [['justice', 'Justice'], ['civil-liberties', 'Civil liberties'], ['anti-corruption', 'Anti-corruption'], ['media', 'Media & information'], ['migration', 'Migration'], ['environment', 'Environment'], ['tourism', 'Tourism']])}</label>
          </div>
          <div class="grid-2">
            <label class="menu-field"><span>Responsible ministry</span>${selectInput('lawMinistry', f.lawMinistry, [['justice', 'Justice'], ['internal-affairs', 'Internal Affairs'], ['culture', 'Culture'], ['finance', 'Finance'], ['migration', 'Migration']])}</label>
            <label class="menu-field"><span>Priority</span>${selectInput('lawPriority', f.lawPriority, [['normal', 'Normal'], ['high', 'High']])}</label>
          </div>
          <label class="menu-field"><span>Description</span>${textInput('lawDesc', f.lawDesc, 'Purpose and scope of the statute')}</label>
          <div><button class="btn btn-sm btn-primary" data-action="introduce-law">Submit to Cabinet</button></div>
          ${noteLine('Legislation takes effect after the constitutional approval process and is recorded in the justice register.')}
        </div>`)}
        ${sectionBlock('Legislation register', laws.length ? dataTable(['Title', 'Area', 'Ministry', 'Priority', 'Status'], laws.map((l) => `<tr><td>${esc(l.title || '—')}</td><td>${esc(l.area || '—')}</td><td>${esc(l.ministryId || '—')}</td><td>${esc(l.priority || 'normal')}</td><td>${statusTag(l.status || 'submitted')}</td></tr>`)) : '<p class="muted">No legislation submitted yet.</p>')}
      </div>`;
    }
    const caseRow = (c, pending) => `<div class="reform-card" style="padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px">
      <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <strong>${esc(c.title)}</strong>
        ${pending ? `<span class="tag warn">Pending</span>` : `<span class="tag ${c.verdict === 'dismissed' ? 'danger' : 'ok'}">${esc((c.verdict || 'decided').replace(/-/g, ' '))}</span>`}
      </div>
      <div class="muted">${esc(c.type || 'constitutional')} · filed ${esc(formatMonth(c.filedMonth))} · merit ${esc(fmtScore(c.meritScore ?? 0, 1))} · public interest ${esc(fmtScore(c.publicInterest ?? 0, 0))}${c.decidedMonth ? ` · decided ${esc(formatMonth(c.decidedMonth))}` : ''}</div>
      ${c.description ? `<div>${esc(c.description)}</div>` : ''}
      ${c.decidedBy ? `<div class="muted">${esc(c.decidedBy)}</div>` : ''}
      ${(c.pressureEvents || []).length ? `<div class="muted">Pressure events recorded: ${esc(String(c.pressureEvents.length))}</div>` : ''}
    </div>`;
    if (tab === 'cases') {
      const pending = ov.pendingCases || [];
      const decided = ov.decidedCases || [];
      return `<div class="stack-md">
        ${sectionBlock('File a major case', `<div class="stack-sm">
          <div class="grid-2">
            <label class="menu-field"><span>Case title</span>${textInput('caseTitle', f.caseTitle, 'e.g. Constitutional challenge to emergency decree')}</label>
            <label class="menu-field"><span>Case type</span>${selectInput('caseType', f.caseType, [['constitutional', 'Constitutional'], ['civil-rights', 'Civil rights'], ['corruption', 'Corruption'], ['administrative', 'Administrative'], ['election', 'Electoral'], ['criminal', 'Criminal (public interest)']])}</label>
          </div>
          <label class="menu-field"><span>Description</span>${textInput('caseDesc', f.caseDesc, 'Legal question before the court')}</label>
          <label class="menu-field"><span>Public interest</span>${selectInput('caseInterest', f.caseInterest, [[40, 'Low (40)'], [60, 'Normal (60)'], [85, 'High (85)']])}</label>
          <div><button class="btn btn-sm btn-primary" data-action="file-case">File case</button></div>
          ${noteLine('The court accepts the case under ordinary procedure. Judges rule on merits and law after review; the executive cannot set the verdict.')}
        </div>`)}
        ${sectionBlock('Pending cases', pending.length ? pending.map((c) => `${caseRow(c, true)}
          <div style="margin:-4px 0 10px 0"><button class="btn btn-sm btn-danger" data-action="interfere" data-case="${esc(c.id)}">Attempt political pressure (misconduct)</button></div>`).join('') : '<p class="muted">No pending major cases.</p>')}
        ${sectionBlock('Decided cases', decided.length ? decided.map((c) => caseRow(c, false)).join('') : '<p class="muted">No rulings yet.</p>')}
        ${sectionBlock('Court record', historyBlock(j.history, 'Event', 12))}
        ${note(ov.note)}
        ${noteLine('Political pressure on a pending case is recorded as misconduct: it erodes judicial independence, rule of law and public trust, and may backfire. It never changes the merits-based verdict.')}
      </div>`;
    }
    return `<div class="stack-md">
      ${sectionBlock('Rule of law', `<div class="stack-sm">
        ${indicatorGrid([
          { label: 'Judicial independence', value: j.judicialIndependence },
          { label: 'Rule of law', value: j.ruleOfLaw },
          { label: 'Court efficiency', value: j.courtEfficiency },
          { label: 'Access to justice', value: j.accessToJustice },
          { label: 'Human rights', value: j.humanRightsIndex },
          { label: 'Court quality', value: j.quality },
          { label: 'Public trust', value: j.publicTrust },
          { label: 'Corruption (lower better)', value: j.corruptionIndex, invert: true },
          { label: 'Case backlog (lower better)', value: j.caseBacklogIndex, invert: true }
        ])}
        ${indicatorTags([['Pending major cases', String((ov.pendingCases || []).length)], ['Decided cases', String((ov.decidedCases || []).length)], ['Statutes recorded', String((ov.legislation || []).length)]])}
      </div>`)}
      ${sectionBlock('Justice reform programmes', programmeCards('judiciary', ov.reforms, j.reforms))}
      ${sectionBlock('Active programmes', activeProgramsBlock(j.reforms))}
      ${note(ov.note)}
      <div><button class="btn btn-sm btn-secondary" data-action="goto-cases">Open major cases</button></div>
    </div>`;
  },
  actions: {
    'goto-cases': (ctx, st) => { st.tab = 'cases'; return null; },
    'launch-program': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return pendingNote(launchSocietyProgram(ctx.world, cid, ds.domain, ds.program, ctx.month), 'Reform');
    },
    'file-case': (ctx, st) => {
      const { cid } = requireCountry(ctx, st);
      const f = st.form || {};
      if (!String(f.caseTitle || '').trim()) return { message: 'Enter a case title.', kind: 'err', toast: true };
      const res = fileMajorCase(ctx.world, cid, { title: f.caseTitle.trim(), type: f.caseType || 'constitutional', description: f.caseDesc || '', publicInterest: Number(f.caseInterest) || 60 }, ctx.month);
      if (res?.ok) st.form = { ...f, caseTitle: '', caseDesc: '' };
      return res?.ok ? { message: `Case filed: ${res.case?.title || 'Major case'}. The court will rule independently after review.`, kind: 'ok', toast: true } : resultFeedback(res, 'Could not file case.');
    },
    'interfere': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return resultFeedback(attemptCourtInterference(ctx.world, cid, ds.case, ctx.month), 'Pressure recorded.');
    },
    'introduce-law': (ctx, st) => {
      const { cid } = requireCountry(ctx, st);
      const f = st.form || {};
      if (!String(f.lawTitle || '').trim()) return { message: 'Enter a title for the legislation.', kind: 'err', toast: true };
      const res = introduceLegislation(ctx.world, cid, { title: f.lawTitle.trim(), description: f.lawDesc || '', area: f.lawArea || 'justice', ministryId: f.lawMinistry || 'justice', priority: f.lawPriority || 'normal' }, ctx.month);
      if (res?.ok) st.form = { ...f, lawTitle: '', lawDesc: '' };
      return pendingNote(res, 'Legislation');
    }
  },
  changes: {
    formField(ctx, st, value, el) {
      st.form ||= {};
      st.form[el.dataset.field] = value;
      return null;
    }
  }
};

/* ------------------------------------------------------------------ */
/* Culture & Soft Power                                               */
/* ------------------------------------------------------------------ */

export const cultureWindow = {
  id: 'culture',
  title: 'Culture & Soft Power',
  subtitle: 'Cultural exports, heritage, language reach and international exchanges',
  icon: 'flag',
  size: 'wide',
  defaultState: () => ({}),
  headerTags(ctx, st) {
    const { cid } = requireCountry(ctx, st);
    if (!cid) return '';
    const ov = getCultureOverview(ctx.world, cid);
    return ov ? `<span class="tag gold">Soft power ${esc(fmtScore(ov.culture?.softPower ?? 0, 0))}</span>` : '';
  },
  render(ctx, st) {
    const { cid, empty } = requireCountry(ctx, st);
    if (!cid) return empty;
    const ov = getCultureOverview(ctx.world, cid);
    if (!ov) return emptyBox('flag', 'No culture data', 'No cultural profile is available.');
    const c = ov.culture || {};
    return `<div class="stack-md">
      ${sectionBlock('Soft power & culture', `<div class="stack-sm">
        ${indicatorGrid([
          { label: 'Soft power', value: c.softPower },
          { label: 'Heritage', value: c.heritageIndex },
          { label: 'Language reach', value: c.languageReach },
          { label: 'Creative industries', value: c.creativeIndustriesIndex },
          { label: 'Exchanges', value: c.exchangesIndex },
          { label: 'International events', value: c.eventsIndex }
        ])}
        ${indicatorTags([
          ['Cultural exports', `$${fmtScore(c.culturalExportsBn ?? 0, 1)}B`],
          ['Media freedom', fmtScore(ov.mediaFreedom ?? 0, 0)],
          ['Tourism arrivals', `${fmtScore(ov.tourism?.arrivalsM ?? 0, 1)}M`],
          ['Tourism revenue', `$${fmtScore(ov.tourism?.revenueBn ?? 0, 1)}B`]
        ])}
      </div>`)}
      ${sectionBlock('Culture programmes', programmeCards('culture', ov.programmes, c.programs))}
      ${sectionBlock('Active programmes', activeProgramsBlock(c.programs))}
      ${sectionBlock('Culture record', historyBlock(ov.history, 'Event', 14))}
      ${note(ov.note)}
    </div>`;
  },
  actions: {
    'launch-program': (ctx, st, ds) => {
      const { cid } = requireCountry(ctx, st);
      return pendingNote(launchSocietyProgram(ctx.world, cid, ds.domain, ds.program, ctx.month), 'Programme');
    }
  }
};
