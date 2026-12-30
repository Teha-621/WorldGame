import { normalizeCountryFeatures, validateCountryFeatures } from './validate.js?v=13';
import { createCountryModel, loadCountryBaselines } from './country.js?v=15';
import { tickClock } from './clock.js?v=13';
import { createWorldState, makeCompactSaveEnvelope, parseSave, restoreWorldState } from './world-state.js?v=21';
import { advanceWorldEconomy } from './economy.js?v=15';
import { advanceWorldTradeRange, applyComtradeRows, loadComtradeMarkets } from './trade.js?v=15';
import { advanceDiplomacyRange } from './diplomacy.js?v=14';
import { advanceWorldPopulationRange } from './population.js?v=14';
import { advanceWorldPoliticsRange, loadPoliticalBaselines } from './politics.js?v=19';
import { advanceWorldAIRange } from './world-ai.js?v=16';
import { advanceWorldEventsRange, getPlayerCrises } from './world-events.js?v=16';
import { advanceWorldSecurityRange } from './security.js?v=15';
import { advanceDevelopmentRange, getInfrastructureCompositeScore } from './development.js?v=3';
import { advanceWorldNewsMonth } from './world-news.js?v=4';
import { advanceWorldSimulationDaily, advanceWorldSimulationWeekly, advanceWorldSimulationQuarterly, advanceWorldSimulationAnnual, ensureSimulationState } from './world-simulation.js?v=2';
import { advanceMission, captureMissionBaseline, createMission } from './game-rules.js?v=1';
import { advanceDecisions, getPendingDecisions } from './decision-center.js?v=1';
import { advanceWorldInternalSecurityRange } from './national-security.js?v=1';
import { advanceWorldStatecraftRange, getStatecraftNotifications, hydrateWorldStatecraft, respondTradeOffer } from './statecraft.js?v=3';
import { icon } from './ui/icons.js?v=35';
import {
  esc, countryFlag, fmtCompactUsd, fmtCompactNum, fmtScore, fmtDateShort,
  meterClass, resetSeriesHistory, recordCountrySnapshot
} from './ui/format.js?v=35';
import { createWindowManager } from './ui/window.js?v=50';
import { windowDefinitions } from './ui/windows/index.js?v=50';
import { createCountryProfile } from './ui/country-profile.js?v=36';
import { formatMonth } from './ui/windows/helpers.js?v=38';
import { improveAtlas, politicalColors, showWorld } from './ui/map-fix.js?v=1';

const ATLAS_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';
const SAVE_KEY = 'world-order.save.v1';

const map = L.map('map', {
  zoomControl: false,
  attributionControl: false,
  worldCopyJump: true,
  zoomSnap: 0.25,
  minZoom: 2,
  maxZoom: 8,
  maxBounds: [[-88, -210], [88, 210]],
  maxBoundsViscosity: 0.8
}).setView([18, 8], 2);

let geometryLayer;
let baseFeatures = [];
let politicalFill = new Map();
let selectedLayer;
let countries = [];
let countryModels = new Map();
let worldState;
let baselinePromise;
let politicsDataPromise;
let tradeDataPromise;
let selectedId = null;
let fractionalDays = 0;
let mapMode = 'political';
let atlasReady = false;
let campaignActive = false;
let missionNotified = false;
let hasSavedCampaign = false;
let saveMessageTimeout;
let lastDailyDate = null;
let lastWeeklyDate = null;
let lastMonthlyDate = null;
let lastYearlyDate = null;
let notificationsCache = [];
let profile = null;
let windows = null;
let menuResumeState = null;

const menuState = { countryId: '', date: '2026-01-01', years: 25, victoryPath: 'ascendancy' };

const NAV_GROUPS = [
  {
    id: 'overview', label: 'Overview', icon: 'overview', hint: 'Briefing and goals',
    items: [
      { id: 'overview', label: 'Overview', icon: 'overview' }
    ]
  },
  {
    id: 'state', label: 'Government', icon: 'government', hint: 'Cabinet, courts, regions',
    items: [
      { id: 'government', label: 'Government', icon: 'government' },
      { id: 'cabinet', label: 'Cabinet & Ministers', icon: 'crown', short: 'Cabinet' },
      { id: 'judiciary', label: 'Judiciary', icon: 'scale', short: 'Courts' },
      { id: 'regions', label: 'Regional Management', icon: 'map', short: 'Regions' }
    ]
  },
  {
    id: 'politics', label: 'Politics', icon: 'parliament', hint: 'Parties and parliament',
    items: [
      { id: 'parties', label: 'Political Parties', icon: 'flag', short: 'Parties' },
      { id: 'parliament', label: 'Parliament & Coalitions', icon: 'parliament', short: 'Parliament' },
      { id: 'opposition', label: 'Opposition & Approval', icon: 'approval', short: 'Opposition' }
    ]
  },
  {
    id: 'economy', label: 'Economy', icon: 'economy', hint: 'Industry, trade, bank',
    items: [
      { id: 'economy', label: 'Economy', icon: 'economy' },
      { id: 'production', label: 'National Production', icon: 'industry', short: 'Production' },
      { id: 'trade', label: 'International Trade', icon: 'trade', short: 'Trade' },
      { id: 'investment', label: 'Investment', icon: 'gdp', short: 'Investment' },
      { id: 'centralBank', label: 'Central Bank', icon: 'treasury', short: 'Bank' },
      { id: 'energy', label: 'Energy', icon: 'power' }
    ]
  },
  {
    id: 'foreign', label: 'Foreign affairs', icon: 'diplomacy', hint: 'Diplomacy and alliances',
    items: [
      { id: 'diplomacy', label: 'Diplomacy', icon: 'diplomacy' },
      { id: 'organizations', label: 'International Organizations', icon: 'handshake', short: 'Orgs' }
    ]
  },
  {
    id: 'defense', label: 'Defense', icon: 'military', hint: 'Army and security',
    items: [
      { id: 'military', label: 'Military', icon: 'military' },
      { id: 'militaryInventory', label: 'Military Inventory', icon: 'shield', short: 'Inventory' },
      { id: 'militaryProcurement', label: 'Military Procurement', icon: 'military', short: 'Procurement' },
      { id: 'security', label: 'National Security', icon: 'shield', short: 'Security' }
    ]
  },
  {
    id: 'society', label: 'Society', icon: 'population', hint: 'People, health, schools',
    items: [
      { id: 'population', label: 'Population', icon: 'population', short: 'People' },
      { id: 'healthcare', label: 'Healthcare', icon: 'hospital', short: 'Health' },
      { id: 'education', label: 'Education', icon: 'university', short: 'Education' },
      { id: 'migration', label: 'Migration & Humanitarian Affairs', icon: 'population', short: 'Migration' },
      { id: 'media', label: 'Media & Public Opinion', icon: 'news', short: 'Media' },
      { id: 'culture', label: 'Culture & Soft Power', icon: 'flag', short: 'Culture' },
      { id: 'tourism', label: 'Tourism', icon: 'target' }
    ]
  },
  {
    id: 'development', label: 'Development', icon: 'infrastructure', hint: 'Building and science',
    items: [
      { id: 'infrastructure', label: 'Infrastructure', icon: 'infrastructure', short: 'Infra' },
      { id: 'projects', label: 'National Projects', icon: 'projects', short: 'Projects' },
      { id: 'technology', label: 'Technology', icon: 'technology', short: 'Tech' },
      { id: 'science', label: 'Science & Technology', icon: 'technology', short: 'Science' },
      { id: 'environment', label: 'Environment', icon: 'layers', short: 'Climate' }
    ]
  },
  {
    id: 'world', label: 'World', icon: 'news', hint: 'News, crises, history',
    items: [
      { id: 'news', label: 'World News', icon: 'news', short: 'News' },
      { id: 'crisis', label: 'Crisis Center', icon: 'crisis', short: 'Crisis' },
      { id: 'history', label: 'History', icon: 'history', short: 'History' }
    ]
  }
];
const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

const MAP_MODES = [
  { id: 'political', label: 'Political', full: 'POLITICAL BOUNDARIES', icon: 'flag', hint: 'Select a country on the map to open its profile' },
  { id: 'gdp', label: 'GDP', full: 'GDP · USD', icon: 'gdp', hint: 'Real GDP in USD · rank-coloured low to high' },
  { id: 'economic', label: 'Growth', full: 'REAL GDP GROWTH · %', icon: 'economy', hint: 'Annual real GDP growth · rank-coloured low to high' },
  { id: 'population', label: 'Population', full: 'POPULATION', icon: 'population', hint: 'Total population · rank-coloured low to high' },
  { id: 'resources', label: 'Resources', full: 'RESOURCE RENTS · % GDP', icon: 'industry', hint: 'Natural resource rents as a share of GDP · low to high' },
  { id: 'trade', label: 'Trade', full: 'TRADE EXPOSURE · % GDP', icon: 'trade', hint: 'Merchandise trade as a share of GDP · low to high' },
  { id: 'diplomacy', label: 'Diplomacy', full: 'AVERAGE BILATERAL RELATIONS', icon: 'diplomacy', hint: 'Mean relation score across partners · ranked low to high' },
  { id: 'alliances', label: 'Alliances', full: 'ACTIVE ALLIANCES', icon: 'handshake', hint: 'Number of active alliances · ranked low to high' },
  { id: 'infrastructure', label: 'Infrastructure', full: 'INFRASTRUCTURE · SCENARIO', icon: 'infrastructure', hint: 'Capacity built by completed projects · ranked low to high' },
  { id: 'stability', label: 'Stability', full: 'POLITICAL STABILITY', icon: 'stability', hint: 'Government stability index 0–100 · ranked low to high' },
  { id: 'events', label: 'Events', full: 'ACTIVE EVENT EXPOSURE', icon: 'warning', hint: 'Exposure-weighted active world event burden · ranked low to high' }
];

const COLOR_STOPS = ['#2F3D4D', '#4C5F70', '#7C7C6B', '#B08F5B', '#DFBC7A'];
const POLITICAL_FILL = '#405167';
const MISSING_FILL = '#2B3746';
const BORDER_COLOR = '#8599AE';
const SELECTED_COLOR = '#D5AC68';

function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    if (el.dataset.iconReady) return;
    const size = el.dataset.iconSize ? Number(el.dataset.iconSize) : 15;
    el.innerHTML = icon(el.dataset.icon, size);
    el.dataset.iconReady = '1';
  });
}

/* ------------------------------------------------------------------ */
/* Context for windows and profile                                     */
/* ------------------------------------------------------------------ */

function getContext() {
  const date = worldState?.clock?.date || null;
  const activeId = worldState?.mission?.playerCountryId ? String(worldState.mission.playerCountryId) : null;
  const selected = selectedId != null ? countryModels.get(String(selectedId)) || null : null;
  return {
    world: worldState,
    models: countryModels,
    features: countries,
    activeId,
    country: activeId ? countryModels.get(activeId) || null : null,
    selectedId,
    selectedCountry: selected,
    date,
    month: date ? date.slice(0, 7) : null,
    loadTradeData: requestTradeData,
    advanceMission: runMissionCheck,
    refreshChrome,
    setMapMode,
    showToast
  };
}

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

function safeCountryName(id) {
  return countryModels.get(String(id))?.identity?.name || String(id ?? 'Unknown');
}

function humanTone(value) {
  const cls = meterClass(value, 35, 65);
  return cls === 'danger' ? 'neg' : cls;
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

function showToast(message, kind = 'ok') {
  if (!message) return;
  const stack = document.querySelector('#toast-stack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast-msg ${kind === 'err' ? 'is-err' : kind === 'ok' ? 'is-ok' : ''}`.trim();
  el.textContent = message;
  el.title = 'Click to dismiss';
  const remove = () => el.remove();
  el.addEventListener('click', remove);
  stack.append(el);
  while (stack.children.length > 4) stack.firstElementChild.remove();
  setTimeout(remove, kind === 'err' ? 6500 : 4500);
}

/* ------------------------------------------------------------------ */
/* Navigation, top bar and popovers                                    */
/* ------------------------------------------------------------------ */

const lastInGroup = new Map();
const PARENT_WINDOW = { crisisDetail: 'crisis', partyProfile: 'parties' };

function groupOf(windowId) {
  const id = PARENT_WINDOW[windowId] || windowId;
  return NAV_GROUPS.find((group) => group.items.some((item) => item.id === id)) || null;
}

function sectionTabs(windowId) {
  const group = groupOf(windowId);
  if (!group || group.items.length < 2) return [];
  const active = PARENT_WINDOW[windowId] || windowId;
  return group.items.map((item) => ({ id: item.id, label: item.short || item.label, title: item.label, active: item.id === active }));
}

function renderNav() {
  const button = (group, cls, size) => `<button type="button" class="${cls}" data-window="${esc(group.items[0].id)}" data-group="${esc(group.id)}" title="${esc(group.label)}: ${esc(group.hint)}">
    ${icon(group.icon, size)}<span class="nav-label">${esc(group.label)}<small>${esc(group.hint)}</small></span><span class="nav-badge" hidden></span>
  </button>`;
  const rail = document.querySelector('#rail-nav');
  if (rail) rail.innerHTML = NAV_GROUPS.map((group) => button(group, 'nav-item', 19)).join('');
  const mobile = document.querySelector('#mobile-nav');
  if (mobile) mobile.innerHTML = NAV_GROUPS.map((group) => button(group, 'mobile-nav-btn', 18)).join('');
}

function syncNav() {
  const openId = windows?.currentId?.() || null;
  const openGroup = openId ? groupOf(openId) : null;
  if (openGroup) lastInGroup.set(openGroup.id, PARENT_WINDOW[openId] || openId);
  const badges = { world: 0, defense: 0 };
  if (worldState && campaignActive) {
    const activeId = worldState.mission?.playerCountryId || '';
    badges.world = getPlayerCrises(worldState, false).length + getPendingDecisions(worldState, activeId).length;
    badges.defense = (worldState.internalSecurity?.incidents || []).filter((incident) => incident.countryId === String(activeId) && incident.status === 'pending').length;
  }
  document.querySelectorAll('#rail-nav [data-group], #mobile-nav [data-group]').forEach((btn) => {
    const group = NAV_GROUPS.find((item) => item.id === btn.dataset.group);
    btn.dataset.window = lastInGroup.get(group.id) || group.items[0].id;
    const active = group === openGroup;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
    const badge = btn.querySelector('.nav-badge');
    const count = badges[group.id] || 0;
    badge.hidden = count === 0;
    badge.textContent = count > 99 ? '99+' : String(count);
  });
}

function setKpi(cellId, valueId, text, { valueClass = '' } = {}) {
  const cell = document.getElementById(cellId);
  const val = document.getElementById(valueId);
  if (val) {
    val.textContent = text;
    val.className = `kpi-val ${valueClass}`.trim();
  }
  if (cell) {
    cell.classList.remove('is-pos', 'is-blue', 'is-warn', 'is-danger');
    if (valueClass === 'pos' || valueClass === 'neg' || valueClass === 'warn') {
      cell.classList.add(valueClass === 'neg' ? 'is-danger' : valueClass === 'pos' ? 'is-pos' : 'is-warn');
    }
  }
}

function refreshChrome() {
  const activeId = worldState?.mission?.playerCountryId ? String(worldState.mission.playerCountryId) : null;
  const appCountry = campaignActive && activeId ? countryModels.get(activeId) || null : null;
  const flagEl = document.querySelector('#top-flag');
  const nameEl = document.querySelector('#top-name');
  const subEl = document.querySelector('#top-sub');
  if (flagEl) flagEl.textContent = appCountry ? countryFlag(appCountry) : '🏳';
  if (nameEl) nameEl.textContent = appCountry ? appCountry.identity.name : 'No nation';
  if (subEl) {
    if (appCountry) {
      const gov = appCountry.government || {};
      subEl.textContent = [appCountry.identity.region, gov.formOfGovernment || gov.regimeClassification].filter(Boolean).join(' · ') || 'National command';
    } else {
      subEl.textContent = 'Start or continue a campaign';
    }
  }

  const eco = appCountry?.economy || {};
  const gov = appCountry?.government || {};
  const fiscal = eco.fiscal || {};
  const treasury = Number.isFinite(fiscal.treasuryStock) ? fiscal.treasuryStock : (Number.isFinite(eco.treasury) ? eco.treasury : null);
  setKpi('kpi-gdp', 'top-gdp', appCountry ? fmtCompactUsd(eco.gdp) : '—');
  setKpi('kpi-treasury', 'top-treasury', appCountry && treasury != null ? fmtCompactUsd(treasury) : '—', { valueClass: treasury != null ? (treasury >= 0 ? 'pos' : 'neg') : '' });
  setKpi('kpi-pop', 'top-pop', appCountry ? fmtCompactNum(appCountry.population?.total) : '—');
  setKpi('kpi-approval', 'top-approval', appCountry ? fmtScore(gov.approval, 0) : '—', { valueClass: appCountry ? humanTone(gov.approval) : '' });
  setKpi('kpi-stability', 'top-stability', appCountry ? fmtScore(gov.stability, 0) : '—', { valueClass: appCountry ? humanTone(gov.stability) : '' });

  const dateEl = document.querySelector('#sim-date');
  const stateEl = document.querySelector('#sim-state');
  const hasClock = Boolean(worldState?.clock?.date);
  if (dateEl) dateEl.textContent = campaignActive && hasClock ? fmtDateShort(worldState.clock.date) : '—';
  const paused = !worldState || worldState.clock.paused;
  if (stateEl) {
    stateEl.textContent = campaignActive ? (paused ? 'PAUSED' : 'RUNNING') : 'STANDBY';
    stateEl.classList.toggle('running', campaignActive && !paused);
  }

  document.querySelectorAll('#speed-control .speed-seg-btn').forEach((btn) => {
    const speed = Number(btn.dataset.speed);
    const isActive = campaignActive && worldState
      ? (speed === 0 ? Boolean(worldState.clock.paused) : (!worldState.clock.paused && worldState.clock.speed === speed))
      : speed === 0;
    btn.classList.toggle('active', isActive);
    btn.disabled = !campaignActive || !worldState;
    if (speed === 0) {
      const title = worldState && !worldState.clock.paused ? 'Pause simulation' : 'Resume simulation';
      btn.title = title;
      btn.setAttribute('aria-label', title);
    }
  });

  const saveBtn = document.querySelector('#save-world');
  if (saveBtn) saveBtn.disabled = !campaignActive || !worldState;
  const loadBtn = document.querySelector('#load-world');
  if (loadBtn) loadBtn.disabled = !hasSavedCampaign;
}

function buildNotifications() {
  if (!worldState || !campaignActive) return [];
  const activeId = worldState.mission?.playerCountryId ? String(worldState.mission.playerCountryId) : null;
  if (!activeId) return [];
  const list = [];

  for (const crisis of getPlayerCrises(worldState, false)) {
    list.push({
      title: crisis.title || 'Crisis requiring response',
      detail: `Crisis dossier · deadline ${formatMonth(crisis.deadlineMonth)} · severity ${crisis.severity ?? '—'}`,
      urgent: true,
      action: { windowId: 'crisisDetail', options: { key: `crisis:${crisis.id}`, params: { crisisId: crisis.id } } }
    });
  }

  for (const decision of getPendingDecisions(worldState, activeId)) {
    if (decision.category === 'security') continue;
    list.push({
      title: `Cabinet decision: ${decision.title || 'Decision'}`,
      detail: `Awaiting choice${decision.deadlineDate ? ` · deadline ${fmtDateShort(decision.deadlineDate)}` : ''}`,
      urgent: decision.urgency === 'urgent' || decision.urgency === 'critical',
      action: { windowId: 'crisis', options: { key: 'crisis', tab: 'decisions' } }
    });
  }

  for (const incident of worldState.internalSecurity?.incidents || []) {
    if (incident.countryId !== activeId || incident.status !== 'pending') continue;
    list.push({
      title: `Security incident: ${incident.title || incident.label || 'Incident'}`,
      detail: `${incident.label || 'Internal incident'} · severity ${incident.severity ?? '—'}/5 · deadline ${formatMonth(incident.deadlineMonth)}`,
      urgent: (incident.severity || 0) >= 4,
      action: { windowId: 'security', options: { key: 'security', tab: 'incidents', params: { incidentId: incident.id } } }
    });
  }

  for (const alert of (worldState.internalSecurity?.alerts || []).filter((item) => item.countryId === activeId && (item.severity || 0) >= 4).slice(-2)) {
    list.push({
      title: `National security alert: ${alert.title || 'Alert'}`,
      detail: `${formatMonth(alert.month)} · severity ${alert.severity}/5 · ${alert.confidence || 'moderate'} confidence`,
      urgent: true,
      action: { windowId: 'security', options: { key: 'security', tab: 'reports' } }
    });
  }

  for (const conflict of worldState.conflicts || []) {
    if (conflict.status !== 'active' || !(conflict.countryIds || []).some((id) => String(id) === activeId)) continue;
    const other = (conflict.countryIds || []).find((id) => String(id) !== activeId);
    list.push({
      title: `Armed conflict with ${safeCountryName(other)}`,
      detail: `Escalation ${Math.round(conflict.escalationPct || 0)}% · since ${formatMonth(conflict.startedMonth)}`,
      urgent: true,
      action: { windowId: 'military', options: { key: 'military', tab: 'operations', state: { counterpartId: String(other) }, params: { counterpartId: String(other) } } }
    });
  }

  for (const event of worldState.events || []) {
    if (event.status !== 'active') continue;
    const affected = (event.affectedCountries || []).find((row) => String(row.countryId) === activeId);
    if (!affected) continue;
    const exposure = Number.isFinite(affected.exposure) ? `${(affected.exposure <= 1.2 ? affected.exposure * 100 : affected.exposure).toFixed(0)}%` : '—';
    list.push({
      title: event.name || 'World event',
      detail: `${formatMonth(event.month)} · severity ${event.severity ?? '—'} · exposure ${exposure}`,
      urgent: (event.severity || 0) >= 4,
      action: { windowId: 'news', options: { key: 'news' } }
    });
  }

  for (const item of getStatecraftNotifications(worldState, activeId)) {
    const options = { key: item.key || item.window };
    if (item.tab) options.tab = item.tab;
    if (item.partnerId) options.params = { partnerId: item.partnerId };
    list.push({
      title: item.title,
      detail: item.detail,
      urgent: ['proposal', 'health', 'migration', 'security'].includes(item.kind),
      kind: item.kind,
      offerId: item.offerId || null,
      partnerId: item.partnerId || null,
      actions: item.actions || [],
      action: { windowId: item.window, options }
    });
  }

  if (worldState.mission && worldState.mission.status !== 'active') {
    list.push({
      title: `Mission ${worldState.mission.status}`,
      detail: worldState.mission.result || 'The mission has ended.',
      urgent: true,
      action: { windowId: 'overview', options: { key: 'overview' } }
    });
  }

  return list.slice(0, 24);
}

function renderNotifications() {
  notificationsCache = buildNotifications();
  const badge = document.querySelector('#notification-badge');
  if (badge) {
    badge.hidden = notificationsCache.length === 0;
    badge.textContent = notificationsCache.length > 99 ? '99+' : String(notificationsCache.length);
  }
  const popover = document.querySelector('#notifications-popover');
  if (!popover || popover.hidden) return;
  const container = document.querySelector('#notification-list');
  if (!container) return;
  const actionLabel = (action) => ({
    accept: 'Accept', reject: 'Reject', negotiate: 'Negotiate',
    'view-country': 'View country', 'contract-details': 'Contract details', 'view-contract': 'Contract details'
  }[action] || action);
  container.innerHTML = notificationsCache.length
    ? notificationsCache.map((item, index) => `<div class="notif-item ${item.urgent ? 'urgent' : ''}">
        <button type="button" class="notif-main" data-notif="${index}">
          <strong>${esc(item.title)}</strong><span>${esc(item.detail)}</span>
        </button>
        ${(item.actions || []).length ? `<div class="notif-actions">${item.actions.map((action) => `<button type="button" class="notif-action ${action === 'accept' ? 'primary' : action === 'reject' ? 'danger' : ''}" data-notif-action="${esc(action)}" data-notif="${index}">${esc(actionLabel(action))}</button>`).join('')}</div>` : ''}
      </div>`).join('')
    : '<div class="note-line">No active alerts. Crises, cabinet decisions, conflicts and world events appear here as the simulation advances.</div>';
}

function setPopover(name, open) {
  const panels = {
    notifications: ['#notifications-popover', '#notification-toggle'],
    settings: ['#settings-popover', '#settings-toggle']
  };
  for (const [key, [panelSelector, buttonSelector]] of Object.entries(panels)) {
    const show = key === name && open;
    const panel = document.querySelector(panelSelector);
    const button = document.querySelector(buttonSelector);
    if (panel) panel.hidden = !show;
    if (button) {
      button.classList.toggle('active', show);
      button.setAttribute('aria-expanded', String(show));
    }
  }
  if (open && name === 'notifications') renderNotifications();
}

function closePopovers() {
  setPopover(null, false);
}

/* ------------------------------------------------------------------ */
/* Save status                                                         */
/* ------------------------------------------------------------------ */

function showSaveMessage(message, failed = false) {
  const element = document.querySelector('#save-status');
  if (!element) return;
  element.textContent = message;
  element.style.color = failed ? 'var(--danger)' : 'var(--positive)';
  clearTimeout(saveMessageTimeout);
  saveMessageTimeout = setTimeout(() => { element.textContent = ''; }, 6000);
}

/* ------------------------------------------------------------------ */
/* Data loaders                                                        */
/* ------------------------------------------------------------------ */

function requestCountryBaselines() {
  if (!baselinePromise) {
    baselinePromise = loadCountryBaselines([...countryModels.values()]).catch((error) => {
      baselinePromise = null;
      throw error;
    });
  }
  return baselinePromise;
}

function requestPoliticsBaselines() {
  if (!politicsDataPromise) {
    politicsDataPromise = loadPoliticalBaselines([...countryModels.values()]).then((result) => {
      if (worldState) worldState.politicsDataCoverage = result;
      return result;
    }).catch((error) => {
      politicsDataPromise = null;
      if (worldState) worldState.politicsDataError = error.message;
      throw error;
    });
  }
  return politicsDataPromise;
}

function requestTradeData() {
  if (!tradeDataPromise) {
    tradeDataPromise = (async () => {
      await requestCountryBaselines();
      const result = await loadComtradeMarkets();
      applyComtradeRows(worldState, result.rowsByCommodity, [...countryModels.values()], result.reporterIsoByCode);
      if (worldState.trade) {
        worldState.trade.loadFailures = result.failures;
        worldState.trade.loadCompleted = true;
      }
      windows?.refresh();
      refreshChrome();
      return result;
    })().catch((error) => {
      tradeDataPromise = null;
      throw error;
    });
  }
  return tradeDataPromise;
}

/* ------------------------------------------------------------------ */
/* Map modes                                                           */
/* ------------------------------------------------------------------ */

function mapMetric(country) {
  if (!country || mapMode === 'political') return null;
  if (mapMode === 'gdp') return Number.isFinite(country.economy?.gdp) && country.economy.gdp > 0 ? Math.log10(country.economy.gdp) : null;
  if (mapMode === 'economic') return Number.isFinite(country.economy?.growth) ? country.economy.growth : null;
  if (mapMode === 'population') return Number.isFinite(country.population?.total) && country.population.total > 0 ? Math.log10(country.population.total) : null;
  if (mapMode === 'resources') return Number.isFinite(country.economy?.naturalResourceRentsPct) ? country.economy.naturalResourceRentsPct : null;
  if (mapMode === 'trade') {
    const trade = country.trade || {};
    const gdp = country.economy?.gdp;
    return Number.isFinite(trade.merchandiseExports) && Number.isFinite(trade.merchandiseImports) && Number.isFinite(gdp) && gdp > 0
      ? (trade.merchandiseExports + trade.merchandiseImports) / gdp * 100
      : null;
  }
  if (mapMode === 'diplomacy') {
    const rows = Object.values(country.diplomacy?.relations || {});
    return rows.length ? rows.reduce((sum, value) => sum + value, 0) / rows.length : null;
  }
  if (mapMode === 'alliances') return (country.diplomacy?.alliances || []).length;
  if (mapMode === 'infrastructure') return getInfrastructureCompositeScore(worldState, country);
  if (mapMode === 'stability') return country.government?.stability ?? null;
  if (mapMode === 'events') {
    return (worldState?.events || [])
      .filter((item) => item.status === 'active')
      .reduce((sum, item) => sum + (item.affectedCountries?.find((row) => String(row.countryId) === String(country.id))?.exposure || 0) * (item.severity || 0), 0);
  }
  return null;
}

function colorAt(position) {
  const stops = COLOR_STOPS;
  const scaled = Math.max(0, Math.min(1, position)) * (stops.length - 1);
  const left = Math.floor(scaled);
  const right = Math.min(stops.length - 1, left + 1);
  const fraction = scaled - left;
  const channel = (hex, index) => parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  return `#${[0, 1, 2].map((index) => Math.round(channel(stops[left], index) * (1 - fraction) + channel(stops[right], index) * fraction).toString(16).padStart(2, '0')).join('')}`;
}

function renderMapModes() {
  const strip = document.querySelector('#map-modes');
  if (!strip) return;
  strip.innerHTML = MAP_MODES.map((mode) => `<button type="button" class="mode-btn ${mode.id === mapMode ? 'active' : ''}" data-mode="${esc(mode.id)}" title="${esc(mode.hint)}">
    ${icon(mode.icon, 12)}<span>${esc(mode.label)}</span>
  </button>`).join('');
}

function renderMapMode() {
  if (!geometryLayer) return;
  const pairs = [...countryModels.values()].map((country) => [country.id, mapMetric(country)]);
  const values = pairs.map(([, value]) => value).filter(Number.isFinite).sort((a, b) => a - b);
  const colors = new Map();
  for (const [id, value] of pairs) {
    if (!Number.isFinite(value)) {
      colors.set(id, null);
      continue;
    }
    let lower = 0;
    while (lower < values.length && values[lower] < value) lower += 1;
    let upper = lower;
    while (upper < values.length && values[upper] === value) upper += 1;
    const rank = values.length < 2 ? 0.5 : ((lower + upper - 1) / 2) / (values.length - 1);
    colors.set(id, colorAt(rank));
  }
  const mode = MAP_MODES.find((item) => item.id === mapMode) || MAP_MODES[0];
  const legendLabel = document.querySelector('#legend-label');
  const legendBar = document.querySelector('#legend-bar');
  const bannerTitle = document.querySelector('#map-banner-title');
  const bannerSub = document.querySelector('#map-banner-sub');
  if (legendLabel) legendLabel.textContent = mapMode === 'political' ? mode.full : `${mode.full} · LOW → HIGH`;
  if (legendBar) legendBar.style.background = mapMode === 'political' ? POLITICAL_FILL : `linear-gradient(90deg, ${COLOR_STOPS.join(', ')})`;
  if (bannerTitle) bannerTitle.textContent = mode.full;
  if (bannerSub) bannerSub.textContent = mode.hint;
  const mapEl = document.querySelector('#map');
  if (mapEl) mapEl.setAttribute('aria-label', `${mode.full.toLowerCase()} world map`);
  document.querySelectorAll('#map-modes .mode-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === mapMode));

  geometryLayer.eachLayer((layer) => {
    const id = layer.feature.properties.id;
    const isSelected = String(id) === String(selectedId);
    layer.setStyle({
      fillColor: mapMode === 'political' ? (politicalFill.get(id) || POLITICAL_FILL) : (colors.get(id) || MISSING_FILL),
      fillOpacity: mapMode === 'political' ? 0.88 : 0.93,
      color: isSelected ? SELECTED_COLOR : BORDER_COLOR,
      weight: isSelected ? 2.1 : 0.6,
      opacity: 0.92
    });
    layer._path?.classList.toggle('selected', isSelected);
  });
}

function setMapMode(mode) {
  if (!MAP_MODES.some((item) => item.id === mode)) return;
  mapMode = mode;
  renderMapMode();
  if (worldState && mapMode !== 'political') {
    requestCountryBaselines().then(() => {
      if (mapMode === mode) renderMapMode();
    }).catch(() => {});
  }
}

/* ------------------------------------------------------------------ */
/* Country selection, profile, search                                  */
/* ------------------------------------------------------------------ */

function selectCountry(feature, layer) {
  if (!feature || !layer) return;
  selectedLayer = layer;
  selectedId = String(feature.properties.id);
  if (worldState) worldState.selectedCountryId = selectedId;
  const id = selectedId;
  renderMapMode();
  refreshChrome();
  profile?.show(id);
  requestCountryBaselines()
    .then(() => requestPoliticsBaselines().catch(() => null))
    .then(() => {
      if (selectedId !== id) return;
      profile?.refresh();
      renderMapMode();
      refreshChrome();
      windows?.refresh();
    })
    .catch((error) => {
      if (selectedId !== id) return;
      showToast(`Country data unavailable: ${error.message}. Check your connection and reselect to retry.`, 'err');
      profile?.refresh();
    });
}

function clearSelection() {
  selectedLayer = null;
  selectedId = null;
  if (worldState) worldState.selectedCountryId = null;
  profile?.hide();
  renderMapMode();
  refreshChrome();
}

function focusCountry(id) {
  const feature = countries.find((item) => String(item.properties.id) === String(id));
  if (!feature || !geometryLayer) return;
  const layer = geometryLayer.getLayers().find((item) => String(item.feature.properties.id) === String(id));
  if (!layer) return;
  map.fitBounds(layer.getBounds(), { maxZoom: 5, padding: [35, 35] });
  selectCountry(feature, layer);
}

function hideSearch() {
  const box = document.querySelector('#search-results');
  if (box) {
    box.hidden = true;
    box.innerHTML = '';
  }
}

function renderSearchResults(query) {
  const box = document.querySelector('#search-results');
  if (!box) return;
  const q = String(query || '').trim().toLowerCase();
  if (!q || !countries.length) {
    hideSearch();
    return;
  }
  const matches = countries
    .map((feature) => feature.properties)
    .filter((props) => props.name.toLowerCase().includes(q) || String(props.id) === q)
    .sort((a, b) => {
      const aStart = a.name.toLowerCase().startsWith(q) ? 0 : 1;
      const bStart = b.name.toLowerCase().startsWith(q) ? 0 : 1;
      return aStart - bStart || a.name.localeCompare(b.name);
    })
    .slice(0, 8);
  if (!matches.length) {
    box.innerHTML = '<div class="note-line" style="padding:8px 10px">No matching country.</div>';
    box.hidden = false;
    return;
  }
  box.innerHTML = matches.map((props) => {
    const model = countryModels.get(String(props.id));
    const region = model?.identity?.region || String(props.id);
    return `<button type="button" class="search-result-item" data-country="${esc(String(props.id))}">
      <span>${countryFlag(model)} ${esc(props.name)}</span><small>${esc(region)}</small>
    </button>`;
  }).join('');
  box.hidden = false;
}

function handleProfileAction(action, id, partyId = null) {
  if (action === 'close') {
    clearSelection();
    return;
  }
  if (!campaignActive || !worldState) {
    showToast('Start or continue a campaign to manage your nation.', 'err');
    return;
  }
  const activeId = worldState.mission?.playerCountryId ? String(worldState.mission.playerCountryId) : null;
  const other = id != null && String(id) !== activeId ? String(id) : null;
  if (action === 'manage') {
    closePopovers();
    windows.open('overview');
  } else if (action === 'parties') {
    closePopovers();
    if (id != null) {
      windows.open('parties', { key: `parties-${id}`, params: { countryId: String(id) }, state: { countryId: String(id) } });
    } else {
      windows.open('parties');
    }
  } else if (action === 'party' && partyId) {
    closePopovers();
    const target = String(id || activeId || '');
    if (!target) return;
    windows.open('partyProfile', {
      key: `party:${target}:${partyId}`,
      params: { partyId: String(partyId), countryId: target },
      state: { partyId: String(partyId), countryId: target, tab: 'overview' }
    });
  } else if (action === 'diplomacy') {
    closePopovers();
    windows.open('diplomacy', other
      ? { key: 'diplomacy', tab: 'relations', params: { counterpartId: other } }
      : { key: 'diplomacy', tab: 'relations' });
  } else if (action === 'military') {
    closePopovers();
    windows.open('military', other
      ? { key: 'military', tab: 'operations', state: { counterpartId: other }, params: { counterpartId: other } }
      : { key: 'military', tab: 'operations' });
  } else if (action === 'trade') {
    if (!other) {
      closePopovers();
      windows.open('trade');
      return;
    }
    closePopovers();
    windows.open('trade', { key: `trade-${other}`, tab: 'partner', state: { partnerId: other }, params: { partnerId: other } });
  }
}

function openSection(id) {
  if (!campaignActive || !worldState) {
    showToast('Start or continue a campaign to manage your nation.', 'err');
    return;
  }
  if (windows.currentId() === id) {
    windows.close();
    return;
  }
  closePopovers();
  windows.open(id);
}

/* ------------------------------------------------------------------ */
/* Clock controls, mission check                                       */
/* ------------------------------------------------------------------ */

function togglePause() {
  if (!worldState || !campaignActive) return;
  worldState.clock = { ...worldState.clock, paused: !worldState.clock.paused };
  refreshChrome();
}

function setSimSpeed(value) {
  if (!worldState || !campaignActive) return;
  if (value === 0) {
    togglePause();
    return;
  }
  worldState.clock = { ...worldState.clock, paused: false, speed: value };
  refreshChrome();
}

function runMissionCheck() {
  if (!worldState || !campaignActive) return null;
  const update = advanceMission(worldState, worldState.clock.date);
  if (update && update.mission.status !== 'active') {
    if (!missionNotified) {
      missionNotified = true;
      showToast(update.mission.result || 'The mission has ended.', update.mission.status === 'won' ? 'ok' : 'err');
    }
    refreshChrome();
  }
  return update;
}

/* ------------------------------------------------------------------ */
/* Map lifecycle, save / load                                          */
/* ------------------------------------------------------------------ */

function setStatus(message, failed = false) {
  const status = document.querySelector('#map-status');
  if (!status) return;
  status.textContent = message;
  status.style.color = failed ? 'var(--danger)' : '';
}

function setAtlasStatus(state, text) {
  const dot = document.querySelector('#atlas-status-dot');
  const label = document.querySelector('#atlas-status-text');
  if (dot) {
    dot.classList.toggle('ready', state === 'ready');
    dot.classList.toggle('error', state === 'error');
  }
  if (label) label.textContent = text;
}

function initializeIntervalTrackers(date) {
  const d = new Date(`${date}T00:00:00.000Z`);
  lastDailyDate = d.toISOString().slice(0, 10);
  const dayOfWeek = d.getUTCDay();
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() + mondayOffset);
  lastWeeklyDate = monday.toISOString().slice(0, 10);
  lastMonthlyDate = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);
  lastYearlyDate = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)).toISOString().slice(0, 10);
}

function recordSnapshotsForCurrentMonth() {
  if (!worldState) return;
  const label = formatMonth(String(worldState.clock.date).slice(0, 7));
  const activeId = worldState.mission?.playerCountryId ? String(worldState.mission.playerCountryId) : null;
  const active = activeId ? countryModels.get(activeId) : null;
  const inspected = selectedId != null ? countryModels.get(String(selectedId)) : null;
  if (active) recordCountrySnapshot(active, label);
  if (inspected && inspected !== active) recordCountrySnapshot(inspected, label);
}

function draw(features) {
  countries = features;
  countryModels = new Map(features.map((feature) => [feature.properties.id, createCountryModel(feature)]));
  worldState = createWorldState([...countryModels.values()]);
  L.geoJSON({ type: 'FeatureCollection', features: baseFeatures }, {
    interactive: false,
    style: { fillColor: '#3A4A5C', fillOpacity: 1, color: '#56697F', weight: 0.5 }
  }).addTo(map);
  geometryLayer = L.geoJSON({ type: 'FeatureCollection', features }, {
    style: () => ({
      className: 'country-shape',
      fillColor: POLITICAL_FILL,
      fillOpacity: 0.88,
      color: BORDER_COLOR,
      weight: 0.6,
      opacity: 0.92
    }),
    onEachFeature: (feature, layer) => {
      layer.bindTooltip(feature.properties.name, { sticky: true, direction: 'top' });
      layer.on('click', () => selectCountry(feature, layer));
      layer.on('mouseover', () => layer.setStyle({ weight: 2, color: '#F1E3C2' }));
      layer.on('mouseout', () => {
        layer.getElement()?.blur();
        const active = feature.properties.id === selectedId;
        layer.setStyle({ weight: active ? 2.1 : 0.6, color: active ? SELECTED_COLOR : BORDER_COLOR });
      });
    }
  }).addTo(map);
  map.on('dragend', () => geometryLayer.eachLayer((layer) => layer.closeTooltip()));
  showWorld(map);
  renderMapMode();
  setStatus('ATLAS VERIFIED · ONE GEOMETRY PER COUNTRY');
  setAtlasStatus('ready', `ATLAS READY · ${features.length} NATIONS`);
  atlasReady = true;
  populateMenuCountries();
  restoreLocalSave();
  refreshContinueOption();
  refreshChrome();
  renderNotifications();
  syncNav();
}

function restoreLocalSave() {
  const loadButton = document.querySelector('#load-world');
  let text;
  try {
    text = localStorage.getItem(SAVE_KEY);
  } catch {
    hasSavedCampaign = false;
    if (loadButton) loadButton.disabled = true;
    showSaveMessage('Browser storage is unavailable', true);
    return;
  }
  hasSavedCampaign = Boolean(text);
  if (loadButton) loadButton.disabled = !text;
  if (!text) return;
  const parsed = parseSave(text, [...countryModels.keys()]);
  if (!parsed.valid) {
    hasSavedCampaign = false;
    if (loadButton) loadButton.disabled = true;
    showSaveMessage('Saved world does not match this map', true);
    return;
  }
  applyLoadedWorld(parsed.envelope);
  showSaveMessage('Saved world restored');
}

function applyLoadedWorld(envelope) {
  worldState = restoreWorldState(envelope, [...countryModels.keys()]);
  campaignActive = true;
  missionNotified = Boolean(worldState.mission && worldState.mission.status !== 'active');
  countryModels = new Map(Object.entries(worldState.countries));
  fractionalDays = 0;
  menuResumeState = null;
  baselinePromise = null;
  politicsDataPromise = null;
  tradeDataPromise = null;
  windows?.close();
  profile?.hide();
  closePopovers();
  selectedLayer = null;
  selectedId = null;
  resetSeriesHistory();
  initializeIntervalTrackers(worldState.clock.date);
  try {
    hydrateWorldStatecraft(worldState, {
      playerCountryId: worldState.mission?.playerCountryId || worldState.selectedCountryId,
      activeCount: 12
    });
  } catch (error) {
    console.error('Statecraft hydration failed:', error);
  }
  recordSnapshotsForCurrentMonth();

  const restoredState = worldState;
  requestCountryBaselines().then(() => {
    if (worldState !== restoredState) return;
    resetSeriesHistory();
    recordSnapshotsForCurrentMonth();
    profile?.refresh();
    windows?.refresh();
    renderMapMode();
    refreshChrome();
  }).catch(() => {});

  const restoredId = worldState.selectedCountryId;
  if (restoredId) {
    const feature = countries.find((entry) => String(entry.properties.id) === String(restoredId));
    const layer = geometryLayer?.getLayers().find((entry) => String(entry.feature.properties.id) === String(restoredId));
    if (feature && layer) selectCountry(feature, layer);
  }
  refreshChrome();
  refreshContinueOption();
  renderNotifications();
  syncNav();
}

function saveWorld() {
  if (!campaignActive || !worldState) {
    showSaveMessage('No active campaign to save', true);
    showToast('Start a campaign before saving.', 'err');
    return;
  }
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(makeCompactSaveEnvelope(worldState)));
    hasSavedCampaign = true;
    const loadButton = document.querySelector('#load-world');
    if (loadButton) loadButton.disabled = false;
    showSaveMessage('Campaign saved to this browser');
    showToast('Campaign saved', 'ok');
    refreshContinueOption();
  } catch (error) {
    showSaveMessage(`Save failed: ${error.message}`, true);
    showToast(`Save failed: ${error.message}`, 'err');
  }
}

function loadSavedWorld() {
  let text;
  try {
    text = localStorage.getItem(SAVE_KEY);
  } catch {
    showSaveMessage('Browser storage is unavailable', true);
    showToast('Browser storage is unavailable.', 'err');
    return;
  }
  if (!text) {
    showSaveMessage('No saved campaign found', true);
    showToast('No saved campaign found.', 'err');
    return;
  }
  const parsed = parseSave(text, [...countryModels.keys()]);
  if (!parsed.valid) {
    showSaveMessage(parsed.errors[0] || 'Saved world is not compatible with this map', true);
    return;
  }
  applyLoadedWorld(parsed.envelope);
  showSaveMessage('Saved campaign loaded');
  showToast('Saved campaign loaded', 'ok');
}

/* ------------------------------------------------------------------ */
/* Title menu                                                          */
/* ------------------------------------------------------------------ */

function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function showMenuScreen(name) {
  for (const screen of document.querySelectorAll('.menu-screen')) {
    screen.hidden = screen.id !== `menu-${name}-screen`;
  }
}

function openGameMenu() {
  const overlay = document.querySelector('#game-menu');
  if (!overlay) return;
  if (overlay.hidden && campaignActive && worldState) {
    menuResumeState = !worldState.clock.paused;
    if (menuResumeState) {
      worldState.clock = { ...worldState.clock, paused: true };
      refreshChrome();
    }
  }
  closePopovers();
  overlay.hidden = false;
  showMenuScreen('home');
  refreshContinueOption();
}

function refreshContinueOption() {
  const continueHome = document.querySelector('#menu-continue');
  const continueOptions = document.querySelector('#menu-continue-options');
  const enabled = Boolean(campaignActive && worldState);
  if (continueHome) continueHome.disabled = !enabled;
  if (continueOptions) continueOptions.disabled = !enabled;
  const summary = document.querySelector('#menu-save-summary');
  if (summary) {
    if (enabled) {
      const country = countryModels.get(String(worldState.mission?.playerCountryId));
      summary.textContent = `Campaign in progress · ${country?.identity?.name || 'Nation'} · ${fmtDateShort(worldState.clock.date)}${hasSavedCampaign ? ' · saved copy available' : ''}`;
    } else {
      summary.textContent = 'No saved campaign found. Start a new game to begin.';
    }
  }
}

function populateMenuCountries() {
  const list = document.querySelector('#new-game-country-list');
  if (!list) return;
  const query = (document.querySelector('#new-game-country-search')?.value || '').trim().toLowerCase();
  if (!countries.length) {
    list.innerHTML = '<div class="note-line" style="padding:8px 10px">World atlas is still loading…</div>';
    return;
  }
  const matches = [...countries]
    .sort((a, b) => a.properties.name.localeCompare(b.properties.name))
    .filter((feature) => !query || feature.properties.name.toLowerCase().includes(query) || String(feature.properties.id) === query);
  if (!matches.length) {
    list.innerHTML = '<div class="note-line" style="padding:8px 10px">No matching country.</div>';
    return;
  }
  list.innerHTML = matches.map((feature) => {
    const id = String(feature.properties.id);
    const model = countryModels.get(id);
    const selected = id === String(menuState.countryId);
    const region = model?.identity?.region || id;
    return `<button type="button" class="menu-country-option ${selected ? 'selected' : ''}" role="option" aria-selected="${selected}" data-country="${esc(id)}">
      <span>${countryFlag(model)} ${esc(feature.properties.name)}</span><small>${esc(region)}</small>
    </button>`;
  }).join('');
}

function syncNewGameScreen() {
  const search = document.querySelector('#new-game-country-search');
  if (search) search.value = '';
  const dateInput = document.querySelector('#new-game-date');
  if (dateInput) dateInput.value = menuState.date;
  const yearsInput = document.querySelector('#mission-years');
  if (yearsInput) yearsInput.value = String(menuState.years);
  const yearsValue = document.querySelector('#mission-years-value');
  if (yearsValue) yearsValue.textContent = `${menuState.years} years`;
  const hiddenVictory = document.querySelector('#victory-path');
  if (hiddenVictory) hiddenVictory.value = menuState.victoryPath;
  document.querySelectorAll('.victory-card').forEach((card) => card.classList.toggle('active', card.dataset.victory === menuState.victoryPath));
  populateMenuCountries();
  const feedback = document.querySelector('#menu-start-feedback');
  if (feedback) {
    feedback.textContent = atlasReady
      ? (countries.length ? 'Select a country and start date.' : 'The world atlas has no countries loaded. Reload the page to retry.')
      : 'Loading the world atlas…';
  }
}

function continueCampaign() {
  if (!campaignActive || !worldState) return;
  const overlay = document.querySelector('#game-menu');
  if (overlay) overlay.hidden = true;
  if (menuResumeState) worldState.clock = { ...worldState.clock, paused: false };
  menuResumeState = null;
  setTimeout(() => map.invalidateSize(), 60);
  profile?.refresh();
  refreshChrome();
  refreshContinueOption();
  renderNotifications();
  syncNav();
}

function beginNewGame() {
  const feedback = document.querySelector('#menu-start-feedback');
  const setFeedback = (message) => { if (feedback) feedback.textContent = message; };
  if (!atlasReady || !countries.length) {
    setFeedback('The world map is still loading. Please wait a moment and try again.');
    return;
  }
  const countryId = String(menuState.countryId || '');
  const dateInput = document.querySelector('#new-game-date');
  const date = dateInput?.value || menuState.date;
  menuState.date = date;
  const feature = countries.find((item) => String(item.properties.id) === countryId);
  const layer = geometryLayer?.getLayers().find((item) => String(item.feature.properties.id) === countryId);
  if (!countryId || !feature || !layer) {
    setFeedback('Choose a country from the list before starting.');
    return;
  }
  if (!isIsoDate(date)) {
    setFeedback('Choose a valid start date.');
    return;
  }

  closePopovers();
  windows?.close();
  profile?.hide();
  selectedLayer = null;
  selectedId = null;

  countryModels = new Map(countries.map((item) => [item.properties.id, createCountryModel(item)]));
  baselinePromise = null;
  politicsDataPromise = null;
  tradeDataPromise = null;
  resetSeriesHistory();
  const startMonth = String(date).slice(0, 7);
  worldState = createWorldState([...countryModels.values()], { baseline: true, date, month: startMonth });
  worldState.clock = { ...worldState.clock, date, paused: true };
  worldState.selectedCountryId = countryId;
  ensureSimulationState(worldState);
  const yearsInput = document.querySelector('#mission-years');
  const years = Number(yearsInput?.value || menuState.years) || 25;
  menuState.years = years;
  const victoryPath = document.querySelector('#victory-path')?.value || menuState.victoryPath;
  menuState.victoryPath = victoryPath;
  createMission(worldState, countryId, years, victoryPath);
  try { hydrateWorldStatecraft(worldState, { playerCountryId: countryId, activeCount: 12 }); } catch (error) { console.error('Statecraft hydration failed:', error); }
  campaignActive = true;
  missionNotified = false;
  fractionalDays = 0;
  menuResumeState = null;
  initializeIntervalTrackers(date);

  const newCampaignState = worldState;
  requestCountryBaselines().then(() => {
    if (worldState !== newCampaignState) return;
    captureMissionBaseline(worldState);
    advanceWorldNewsMonth(worldState, String(worldState.clock.date).slice(0, 7));
    recordSnapshotsForCurrentMonth();
    refreshChrome();
    profile?.refresh();
    windows?.refresh();
    renderNotifications();
    syncNav();
  }).catch(() => {});

  const overlay = document.querySelector('#game-menu');
  if (overlay) overlay.hidden = true;
  setFeedback('');
  map.fitBounds(layer.getBounds(), { maxZoom: 5, padding: [35, 35] });
  selectCountry(feature, layer);
  refreshChrome();
  refreshContinueOption();
  renderNotifications();
  syncNav();
  setTimeout(() => map.invalidateSize(), 60);
}

/* ------------------------------------------------------------------ */
/* Atlas loading                                                       */
/* ------------------------------------------------------------------ */

async function loadAtlas() {
  try {
    setStatus('LOADING WORLD ATLAS…');
    const response = await fetch(ATLAS_URL);
    if (!response.ok) throw new Error(`Atlas request failed (${response.status})`);
    const topology = await response.json();
    if (!topology.objects?.countries || !window.topojson) throw new Error('Atlas topology is incomplete');
    const collection = topojson.feature(topology, topology.objects.countries);
    const topologyIds = topology.objects.countries.geometries?.map((geometry) => geometry.id) || [];
    collection.features = normalizeCountryFeatures(collection.features, topologyIds);
    const validation = validateCountryFeatures(collection.features);
    if (!validation.valid) throw new Error(validation.errors.join('; '));
    const atlas = await improveAtlas(collection.features);
    baseFeatures = atlas.base;
    politicalFill = politicalColors(topology);
    draw(atlas.features);
  } catch (error) {
    setStatus('ATLAS UNAVAILABLE · CHECK CONNECTION AND RELOAD', true);
    setAtlasStatus('error', 'ATLAS UNAVAILABLE');
    const feedback = document.querySelector('#menu-start-feedback');
    if (feedback) feedback.textContent = 'The world map could not be loaded. Check your connection and reload the page.';
    console.error('World atlas failed validation or could not load:', error);
  }
}

/* ------------------------------------------------------------------ */
/* Layout helpers                                                      */
/* ------------------------------------------------------------------ */

function toggleRail() {
  const app = document.querySelector('#app');
  if (!app) return;
  const collapsed = app.classList.toggle('rail-collapsed');
  const btn = document.querySelector('#rail-collapse');
  if (btn) {
    btn.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    btn.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
  }
  setTimeout(() => map.invalidateSize(), 260);
}

function toggleFullscreen() {
  const target = document.querySelector('#map-frame');
  if (!document.fullscreenElement) target?.requestFullscreen?.();
  else document.exitFullscreen?.();
  setTimeout(() => map.invalidateSize(), 120);
}

/* ------------------------------------------------------------------ */
/* Event wiring                                                        */
/* ------------------------------------------------------------------ */

function bindEvents() {
  document.querySelector('#brand-btn')?.addEventListener('click', () => openGameMenu());
  document.querySelector('#nation-pill')?.addEventListener('click', () => openSection('overview'));

  document.querySelector('#rail-collapse')?.addEventListener('click', toggleRail);
  document.querySelector('#settings-collapse')?.addEventListener('click', () => {
    toggleRail();
    closePopovers();
  });

  for (const navRoot of [document.querySelector('#rail-nav'), document.querySelector('#mobile-nav')]) {
    navRoot?.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-window]');
      if (btn) openSection(btn.dataset.window);
    });
  }

  document.querySelector('#map-modes')?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-mode]');
    if (btn) setMapMode(btn.dataset.mode);
  });

  document.querySelector('#speed-control')?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-speed]');
    if (!btn || btn.disabled) return;
    setSimSpeed(Number(btn.dataset.speed));
  });

  document.querySelector('#map-zoom-in')?.addEventListener('click', () => map.zoomIn());
  document.querySelector('#map-zoom-out')?.addEventListener('click', () => map.zoomOut());
  document.querySelector('#map-reset-view')?.addEventListener('click', () => showWorld(map));
  document.querySelector('#map-fullscreen')?.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => setTimeout(() => map.invalidateSize(), 140));

  const searchInput = document.querySelector('#country-search');
  const searchResults = document.querySelector('#search-results');
  searchInput?.addEventListener('input', (event) => renderSearchResults(event.target.value));
  searchInput?.addEventListener('focus', (event) => renderSearchResults(event.target.value));
  searchInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      const first = searchResults?.querySelector('[data-country]');
      if (first) {
        event.preventDefault();
        focusCountry(first.dataset.country);
        searchInput.value = '';
        hideSearch();
        searchInput.blur();
      }
    } else if (event.key === 'Escape') {
      searchInput.value = '';
      hideSearch();
    }
  });
  searchResults?.addEventListener('mousedown', (event) => event.preventDefault());
  searchResults?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-country]');
    if (!btn) return;
    focusCountry(btn.dataset.country);
    if (searchInput) searchInput.value = '';
    hideSearch();
  });

  document.querySelector('#notification-toggle')?.addEventListener('click', (event) => {
    event.stopPropagation();
    const willOpen = document.querySelector('#notifications-popover')?.hidden ?? false;
    setPopover(willOpen ? 'notifications' : null, willOpen);
  });
  document.querySelector('#notifications-close')?.addEventListener('click', closePopovers);
  document.querySelector('#notification-list')?.addEventListener('click', (event) => {
    const actionBtn = event.target.closest('[data-notif-action]');
    const btn = event.target.closest('[data-notif]');
    if (!btn) return;
    const item = notificationsCache[Number(btn.dataset.notif)];
    if (!item) return;
    if (!campaignActive || !worldState) return;
    const activeId = worldState.mission?.playerCountryId ? String(worldState.mission.playerCountryId) : null;
    const action = actionBtn?.dataset.notifAction || null;
    if (action === 'accept' || action === 'reject') {
      if (!item.offerId || !activeId) return;
      closePopovers();
      const result = respondTradeOffer(worldState, item.offerId, activeId, action, {}, null);
      showToast(result?.message || (result?.ok ? `Proposal ${action}ed.` : result?.reason || 'Could not update proposal.'), result?.ok ? 'ok' : 'err');
      refreshChrome();
      windows.refresh();
      renderNotifications();
      return;
    }
    if (action === 'view-country' && item.partnerId) {
      closePopovers();
      focusCountry(item.partnerId);
      return;
    }
    closePopovers();
    const options = action === 'negotiate'
      ? { ...(item.action.options || {}), tab: item.kind === 'agreement' ? 'agreements' : 'offers' }
      : action === 'contract-details' || action === 'view-contract'
        ? { ...(item.action.options || {}), tab: 'contracts' }
        : (item.action.options || {});
    windows.open(item.action.windowId, options);
    refreshChrome();
  });

  document.querySelector('#settings-toggle')?.addEventListener('click', (event) => {
    event.stopPropagation();
    const willOpen = document.querySelector('#settings-popover')?.hidden ?? false;
    setPopover(willOpen ? 'settings' : null, willOpen);
  });
  document.querySelector('#settings-close')?.addEventListener('click', closePopovers);
  document.querySelector('#save-world')?.addEventListener('click', saveWorld);
  document.querySelector('#load-world')?.addEventListener('click', loadSavedWorld);
  document.querySelector('#return-menu')?.addEventListener('click', () => {
    closePopovers();
    openGameMenu();
  });

  document.addEventListener('click', (event) => {
    if (event.target.closest('.popover-panel, #notification-toggle, #settings-toggle')) return;
    closePopovers();
    if (!event.target.closest('#search-box')) hideSearch();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const notif = document.querySelector('#notifications-popover');
      const settings = document.querySelector('#settings-popover');
      if ((notif && !notif.hidden) || (settings && !settings.hidden)) {
        closePopovers();
        return;
      }
      if (searchResults && !searchResults.hidden) {
        hideSearch();
        return;
      }
      if (windows?.isOpen()) {
        windows.close();
        return;
      }
      if (profile?.isVisible()) clearSelection();
      return;
    }
    if (event.code === 'Space') {
      const target = event.target;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      if (target?.closest?.('button, a, [role="button"]')) return;
      if (windows?.isOpen() || !campaignActive) return;
      event.preventDefault();
      togglePause();
    }
  });

  // Menu flow
  document.querySelector('#menu-play')?.addEventListener('click', () => {
    refreshContinueOption();
    showMenuScreen('options');
  });
  document.querySelector('#menu-continue')?.addEventListener('click', continueCampaign);
  document.querySelector('#menu-continue-options')?.addEventListener('click', continueCampaign);
  document.querySelector('#menu-options-back')?.addEventListener('click', () => {
    refreshContinueOption();
    showMenuScreen('home');
  });
  document.querySelector('#menu-new')?.addEventListener('click', () => {
    showMenuScreen('new');
    syncNewGameScreen();
  });
  document.querySelector('#menu-new-back')?.addEventListener('click', () => showMenuScreen('options'));
  document.querySelector('#menu-start')?.addEventListener('click', beginNewGame);

  document.querySelector('#new-game-country-search')?.addEventListener('input', populateMenuCountries);
  document.querySelector('#new-game-country-list')?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-country]');
    if (!btn) return;
    menuState.countryId = btn.dataset.country;
    populateMenuCountries();
    const match = countries.find((feature) => String(feature.properties.id) === menuState.countryId);
    const feedback = document.querySelector('#menu-start-feedback');
    if (feedback) feedback.textContent = match ? `${match.properties.name} selected. Start when ready.` : 'Country selected. Start when ready.';
  });
  document.querySelector('#new-game-date')?.addEventListener('input', (event) => {
    if (event.target.value) menuState.date = event.target.value;
  });
  document.querySelector('#mission-years')?.addEventListener('input', (event) => {
    const value = Number(event.target.value) || 25;
    menuState.years = value;
    const label = document.querySelector('#mission-years-value');
    if (label) label.textContent = `${value} years`;
  });
  document.querySelectorAll('.victory-card').forEach((card) => {
    card.addEventListener('click', () => {
      menuState.victoryPath = card.dataset.victory;
      document.querySelectorAll('.victory-card').forEach((item) => item.classList.toggle('active', item === card));
      const hidden = document.querySelector('#victory-path');
      if (hidden) hidden.value = menuState.victoryPath;
    });
  });
}

/* ------------------------------------------------------------------ */
/* Simulation loop (preserved cadence: 250ms tick, daily/weekly/monthly) */
/* ------------------------------------------------------------------ */

let lastTick = performance.now();
setInterval(() => {
  const now = performance.now();
  const realSeconds = Math.min((now - lastTick) / 1000, 1);
  lastTick = now;
  if (!worldState || !campaignActive || worldState.clock.paused) return;
  const previousDate = worldState.clock.date;
  let tick;
  try {
    tick = tickClock(worldState.clock, realSeconds, fractionalDays);
  } catch (error) {
    console.error('Simulation clock tick failed:', error);
    return;
  }
  worldState.clock = tick.clock;
  fractionalDays = tick.fractionalDays;
  runMissionCheck();
  if (!tick.wholeDays) return;

  const currentDate = tick.clock.date;
  const currentDateObj = new Date(`${currentDate}T00:00:00.000Z`);
  if (!lastDailyDate) initializeIntervalTrackers(currentDate);

  // DAILY: world events, population, diplomacy
  if (currentDate !== lastDailyDate) {
    lastDailyDate = currentDate;
    advanceWorldEventsRange(worldState, previousDate, currentDate);
    advanceWorldPopulationRange(worldState, previousDate, currentDate);
    advanceDiplomacyRange(worldState, previousDate, currentDate);
    advanceWorldSimulationDaily(worldState, currentDate, {
      playerCountryId: worldState.mission?.playerCountryId || worldState.selectedCountryId
    });
  }

  // WEEKLY (Monday): trade, security
  const currentMonday = new Date(currentDateObj);
  const currentDayOfWeek = currentDateObj.getUTCDay();
  const mondayOffset = currentDayOfWeek === 0 ? -6 : 1 - currentDayOfWeek;
  currentMonday.setUTCDate(currentDateObj.getUTCDate() + mondayOffset);
  const currentMondayStr = currentMonday.toISOString().slice(0, 10);
  if (currentMondayStr !== lastWeeklyDate) {
    lastWeeklyDate = currentMondayStr;
    advanceWorldTradeRange(worldState, previousDate, currentDate);
    advanceWorldSecurityRange(worldState, previousDate, currentDate);
    advanceWorldSimulationWeekly(worldState, currentDate, {
      playerCountryId: worldState.mission?.playerCountryId || worldState.selectedCountryId
    });
  }

  // MONTHLY (1st): economy, development, politics, AI, cabinet decisions
  const currentMonthStart = new Date(Date.UTC(currentDateObj.getUTCFullYear(), currentDateObj.getUTCMonth(), 1)).toISOString().slice(0, 10);
  if (currentMonthStart !== lastMonthlyDate) {
    lastMonthlyDate = currentMonthStart;
    advanceWorldEconomy(worldState, previousDate, currentDate);
    advanceWorldStatecraftRange(worldState, previousDate, currentDate, {
      playerCountryId: worldState.mission?.playerCountryId || worldState.selectedCountryId
    });
    advanceDevelopmentRange(worldState, previousDate, currentDate);
    advanceWorldPoliticsRange(worldState, previousDate, currentDate);
    advanceWorldInternalSecurityRange(worldState, previousDate, currentDate);
    advanceWorldAIRange(worldState, previousDate, currentDate);
    advanceDecisions(worldState, previousDate, currentDate);
    advanceWorldNewsMonth(worldState, currentDate.slice(0, 7));
    const reportMonth = currentDate.slice(0, 7);
    if ([3, 6, 9, 12].includes(Number(reportMonth.slice(5, 7)))) {
      advanceWorldSimulationQuarterly(worldState, reportMonth, {
        playerCountryId: worldState.mission?.playerCountryId || worldState.selectedCountryId
      });
    }
    recordSnapshotsForCurrentMonth();
  }

  // YEARLY (January 1st): census/elections are covered by monthly politics
  const currentYearStart = new Date(Date.UTC(currentDateObj.getUTCFullYear(), 0, 1)).toISOString().slice(0, 10);
  if (currentYearStart !== lastYearlyDate) {
    lastYearlyDate = currentYearStart;
    advanceWorldSimulationAnnual(worldState, currentDate.slice(0, 7), {
      playerCountryId: worldState.mission?.playerCountryId || worldState.selectedCountryId
    });
  }

  refreshChrome();
  renderNotifications();
  syncNav();
  windows?.refresh();
  profile?.refresh();
  if (mapMode !== 'political') renderMapMode();
}, 250);

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

hydrateIcons(document);
renderNav();
renderMapModes();

profile = createCountryProfile({
  root: document.querySelector('#country-profile'),
  getContext,
  onAction: handleProfileAction
});

windows = createWindowManager({
  backdrop: document.querySelector('#window-backdrop'),
  windowEl: document.querySelector('#game-window'),
  getContext,
  definitions: windowDefinitions,
  sectionTabs,
  onChange: () => {
    syncNav();
    refreshChrome();
    renderNotifications();
    if (profile?.isVisible()) profile.refresh();
  },
  onToast: showToast
});

bindEvents();
refreshChrome();
syncNav();
loadAtlas();
