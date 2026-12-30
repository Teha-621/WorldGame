import {
  MILITARY_CATEGORIES, MILITARY_INVENTORY_SEED, DEFENSE_EXPORTERS
} from './statecraft-data.js?v=1';
import {
  clamp, round, seeded, hash32, addMonths, currentMonth,
  resolveCountry, countryName, countryIso3, getCountryProfile
} from './statecraft-utils.js?v=2';
import { chargeTreasury } from './economy.js?v=15';
import {
  ensureStatecraft, ensureExpansionState, getAuthority, pushMinisterDecision,
  createProposal, nextExpansionId
} from './statecraft-governance.js?v=3';

/* ------------------------------------------------------------------ */
/* Public catalogues                                                   */
/* ------------------------------------------------------------------ */

export const MILITARY_CATEGORY_BY_ID = Object.freeze(Object.fromEntries(MILITARY_CATEGORIES.map((c) => [c.id, c])));

export const PROCUREMENT_LEAD_MONTHS = Object.freeze({
  'fighter-aircraft': 18, 'transport-aircraft': 20, 'helicopters': 12,
  'naval-vessels': 30, 'submarines': 42, 'armored-vehicles': 7,
  'main-battle-tanks': 10, 'artillery': 6, 'air-defense': 16,
  'military-transport': 6, 'support-vehicles': 5, 'other-equipment': 8
});

export const MILITARY_BRANCHES = Object.freeze([
  { id: 'air', label: 'Air & air defense', categories: ['fighter-aircraft', 'transport-aircraft', 'helicopters', 'air-defense'] },
  { id: 'land', label: 'Land forces', categories: ['main-battle-tanks', 'armored-vehicles', 'artillery', 'military-transport', 'support-vehicles'] },
  { id: 'naval', label: 'Naval forces', categories: ['naval-vessels', 'submarines'] },
  { id: 'strategic', label: 'Strategic & other capabilities', categories: ['other-equipment'] }
]);
const BRANCH_BY_CATEGORY = Object.freeze(Object.fromEntries(MILITARY_BRANCHES.flatMap((b) => b.categories.map((c) => [c, b.id]))));

export const SUPPORT_CONTRACT_SCOPES = Object.freeze([
  { id: 'fleet-sustainment', label: 'Vehicle & fleet sustainment', description: 'Spare parts, scheduled maintenance and workshop capacity for land fleets.', costShareGdp: 0.00025, coveragePct: 9 },
  { id: 'air-logistics', label: 'Air fleet logistics', description: 'Airframe maintenance, engine overhaul scheduling and pilot availability support.', costShareGdp: 0.0003, coveragePct: 10 },
  { id: 'naval-maintenance', label: 'Naval maintenance & dockyard support', description: 'Dockyard maintenance periods, hull surveys and repair capacity.', costShareGdp: 0.00028, coveragePct: 10 },
  { id: 'training-corps', label: 'Training & readiness programme', description: 'Abstract training throughput, simulation and professional military education.', costShareGdp: 0.00018, coveragePct: 7 },
  { id: 'logistics-network', label: 'Logistics & supply network', description: 'Warehousing, transport coordination and supply-chain resilience.', costShareGdp: 0.0002, coveragePct: 8 }
]);
export const SUPPORT_SCOPE_BY_ID = Object.freeze(Object.fromEntries(SUPPORT_CONTRACT_SCOPES.map((s) => [s.id, s])));

export const DEFENSE_COOPERATION_TYPES = Object.freeze([
  { id: 'training-exercise', label: 'Joint training & exercises', description: 'Scheduled joint training and exchange programmes; improves readiness and interoperability.', costShareGdp: 0.00012, relationship: 4 },
  { id: 'industrial-cooperation', label: 'Defense industrial cooperation', description: 'Joint production, component supply and research collaboration; builds domestic industrial capacity.', costShareGdp: 0.0002, relationship: 5 },
  { id: 'logistics-support', label: 'Logistics support arrangement', description: 'Mutual logistics and sustainment access; improves readiness coverage.', costShareGdp: 0.0001, relationship: 4 },
  { id: 'arms-control-dialogue', label: 'Arms control & confidence-building dialogue', description: 'Transparency, verification and risk-reduction consultations; improves reputation and stability.', costShareGdp: 0.00005, relationship: 6 }
]);
export const DEFENSE_COOPERATION_BY_ID = Object.freeze(Object.fromEntries(DEFENSE_COOPERATION_TYPES.map((t) => [t.id, t])));

const INVENTORY_SOURCE_NOTE = 'Platform names and approximate force sizes come from publicly documented sources where available. Quantities are broad estimates, not exact counts. Modeled categories are clearly labelled and are not confirmed inventories. Capabilities are abstract strategic indicators only; no technical specifications, targeting data or operational guidance is stored.';

const MODELED_CATEGORY_WEIGHTS = Object.freeze({
  'fighter-aircraft': 0.16, 'transport-aircraft': 0.05, 'helicopters': 0.08,
  'naval-vessels': 0.14, 'submarines': 0.08, 'armored-vehicles': 0.09,
  'main-battle-tanks': 0.08, 'artillery': 0.08, 'air-defense': 0.09,
  'military-transport': 0.07, 'support-vehicles': 0.05, 'other-equipment': 0.03
});

function friendlyEstimate(value) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 500) return Math.round(value / 50) * 50;
  if (value >= 100) return Math.round(value / 10) * 10;
  if (value >= 20) return Math.round(value / 2) * 2;
  if (value >= 5) return Math.round(value);
  return Math.max(1, Math.round(value));
}

function confidenceLabel(confidence) {
  switch (confidence) {
    case 'confirmed-platform': return 'Publicly documented platform — approximate inventory estimate';
    case 'estimated-platform': return 'Publicly reported platform — quantity is a model estimate';
    case 'delivered-programme': return 'Delivered under simulation procurement programme — not a real-world confirmed count';
    default: return 'Modeled force-category estimate — no specific platform attribution';
  }
}

function getCategory(categoryId) {
  return MILITARY_CATEGORY_BY_ID[categoryId] || null;
}

/* ------------------------------------------------------------------ */
/* Inventory hydration                                                 */
/* ------------------------------------------------------------------ */

function buildInventoryItem(world, country, profile, raw) {
  const category = getCategory(raw.category) || MILITARY_CATEGORIES[0];
  const id = nextExpansionId(world, 'mi');
  const quantity = Math.max(1, Math.round(Number(raw.quantity) || 1));
  return {
    id,
    name: raw.name,
    categoryId: category.id,
    categoryLabel: category.label,
    branchId: BRANCH_BY_CATEGORY[category.id] || 'strategic',
    quantity,
    quantityNote: raw.quantityNote || (raw.confidence === 'estimated-model' ? 'Model estimate from defence budget and force-structure heuristics' : 'Approximate public fleet estimate'),
    confidence: raw.confidence || 'estimated-model',
    confidenceLabel: confidenceLabel(raw.confidence || 'estimated-model'),
    origin: raw.origin || 'unknown',
    supplier: raw.supplier || null,
    acquisitionYear: Number(raw.acquisitionYear) || 2000,
    unitCostUsdM: round(Number(raw.unitCostUsdM) || category.unitCostUsdM, 2),
    maintenanceRate: Number(raw.maintenanceRate) || 0.06,
    readiness: clamp(Number(raw.readiness) || 60, 20, 95),
    readinessBaseline: clamp(Number(raw.readiness) || 60, 20, 95),
    status: 'active',
    modernizedYear: null,
    source: raw.source || (raw.confidence === 'estimated-model' ? 'Modeled estimate derived from public defence budget and force-structure assumptions' : 'Publicly documented platform; approximate inventory estimate'),
    history: []
  };
}

function modeledItems(world, country, profile, existingCategories) {
  const iso = countryIso3(country);
  const defenseSpend = Math.max(0, profile.defenseSpend || (profile.gdp * profile.militarySpendingShare) / 100);
  const items = [];
  const seedKey = `${iso || country.id}|modeled`;
  for (const category of MILITARY_CATEGORIES) {
    if (existingCategories.has(category.id)) continue;
    const weight = MODELED_CATEGORY_WEIGHTS[category.id] ?? 0.05;
    const stockProxy = defenseSpend * 0.9;
    const rawCount = (stockProxy * weight) / Math.max(0.4, category.unitCostUsdM * 1e6);
    const jitter = 0.75 + seeded(`${seedKey}|${category.id}`, 0, 0.55);
    let quantity = friendlyEstimate(rawCount * jitter);
    if (quantity < 1) continue;
    if (quantity > 2500) quantity = friendlyEstimate(2500 + seeded(`${seedKey}|${category.id}|cap`, 0, 500));
    const readiness = round(clamp(50 + profile.defenseIndustry * 0.15 + seeded(`${seedKey}|${category.id}|ready`, -8, 8), 35, 82), 0);
    items.push({
      name: `${category.label} (modeled category estimate)`,
      category: category.id,
      quantity,
      confidence: 'estimated-model',
      quantityNote: 'Model estimate from defence budget, unit-cost assumptions and force-structure heuristics; not a confirmed inventory count',
      origin: 'modeled',
      acquisitionYear: 2005 + Math.floor(seeded(`${seedKey}|${category.id}|year`, 0, 12)),
      unitCostUsdM: category.unitCostUsdM,
      maintenanceRate: 0.06 + seeded(`${seedKey}|${category.id}|maint`, 0, 0.03),
      readiness,
      source: 'Modeled estimate; no specific platform attribution'
    });
  }
  return items;
}

export function hydrateMilitaryInventory(world, country) {
  const state = ensureStatecraft(world, country);
  if (!state) return null;
  const profile = getCountryProfile(country);
  const iso = countryIso3(country);
  const seed = MILITARY_INVENTORY_SEED[iso] || null;
  const existingCategories = new Set();
  const inventory = [];
  if (seed) {
    for (const entry of seed) {
      const item = buildInventoryItem(world, country, profile, { ...entry, source: 'Publicly documented platform; approximate inventory estimate — see confidence note' });
      inventory.push(item);
      existingCategories.add(item.categoryId);
    }
  }
  for (const raw of modeledItems(world, country, profile, existingCategories)) inventory.push(buildInventoryItem(world, country, profile, raw));
  state.military.inventory = inventory;
  state.military.inventoryBasis = seed ? 'public-platforms-plus-modeled-gaps' : 'modeled-estimates';
  state.military.inventorySourceNote = INVENTORY_SOURCE_NOTE;
  state.military.hydratedAtMonth = currentMonth(world);
  state.military.history ||= [];
  if (!state.military.history.some((h) => h.type === 'inventory-hydrated')) {
    state.military.history.unshift({
      id: nextExpansionId(world, 'mh'),
      month: currentMonth(world), type: 'inventory-hydrated',
      title: 'Force inventory baseline established',
      detail: seed
        ? 'Publicly documented platforms recorded with approximate estimates, with modeled categories filling remaining gaps.'
        : 'No platform-level public inventory was available; force categories are modeled estimates and are labelled accordingly.'
    });
    if (state.military.history.length > 30) state.military.history.length = 30;
  }
  return state.military;
}

export function ensureMilitaryState(world, country) {
  const state = ensureStatecraft(world, country);
  if (!state) return null;
  if (!state.military || typeof state.military !== 'object') state.military = {};
  const mil = state.military;
  mil.procurement ||= [];
  mil.supportContracts ||= [];
  mil.agreements ||= [];
  mil.history ||= [];
  mil.defenseIndustry ||= {};
  const industry = mil.defenseIndustry;
  const profile = getCountryProfile(country);
  industry.capacity = Number.isFinite(industry.capacity) && industry.capacity > 0 ? industry.capacity : clamp(profile.defenseIndustry, 5, 95);
  industry.baselineCapacity ??= industry.capacity;
  industry.researchLevel = Number.isFinite(industry.researchLevel) ? industry.researchLevel : clamp(profile.researchCapacity * 0.7, 8, 92);
  industry.investmentUsdBn = Number.isFinite(industry.investmentUsdBn) ? industry.investmentUsdBn : 0;
  industry.manufacturingCostIndex = Number.isFinite(industry.manufacturingCostIndex) ? industry.manufacturingCostIndex : 100;
  industry.backlogMonths = Number.isFinite(industry.backlogMonths) ? industry.backlogMonths : 0;
  industry.contracts ||= [];
  industry.programs ||= [];
  industry.history ||= [];
  industry.lastUpdatedMonth ??= null;
  mil.lastUpdatedMonth ??= null;
  if (!Array.isArray(mil.inventory) || !mil.inventory.length || !mil.hydratedAtMonth) hydrateMilitaryInventory(world, country);
  return mil;
}

export function getSupportCoveragePct(country) {
  const mil = country?.statecraft?.military;
  if (!mil) return 0;
  let total = 0;
  for (const contract of mil.supportContracts || []) {
    if (contract.status === 'active') total += Number(contract.coveragePct) || 0;
  }
  for (const agreement of mil.agreements || []) {
    if (agreement.status === 'active' && agreement.typeId === 'logistics-support') total += 3;
  }
  return round(clamp(total, 0, 36), 1);
}

function supportCoverageForCategory(mil, categoryId) {
  let total = 0;
  for (const contract of mil.supportContracts || []) {
    if (contract.status !== 'active') continue;
    const scope = SUPPORT_SCOPE_BY_ID[contract.scopeId];
    if (!scope) continue;
    if (scope.id === 'fleet-sustainment' && ['armored-vehicles', 'main-battle-tanks', 'artillery', 'military-transport', 'support-vehicles'].includes(categoryId)) total += contract.coveragePct;
    else if (scope.id === 'air-logistics' && ['fighter-aircraft', 'transport-aircraft', 'helicopters'].includes(categoryId)) total += contract.coveragePct;
    else if (scope.id === 'naval-maintenance' && ['naval-vessels', 'submarines'].includes(categoryId)) total += contract.coveragePct;
    else if (scope.id === 'training-corps' || scope.id === 'logistics-network') total += contract.coveragePct * 0.7;
  }
  return clamp(total, 0, 24);
}

/* ------------------------------------------------------------------ */
/* Procurement quoting & proposals                                     */
/* ------------------------------------------------------------------ */

function resolveSupplier(world, country, input = {}) {
  const ownIso = countryIso3(country);
  let iso = input.supplierIso3 ? String(input.supplierIso3).toUpperCase() : null;
  if (!iso && input.supplierCountryId) {
    const supplier = resolveCountry(world, input.supplierCountryId);
    iso = supplier ? countryIso3(supplier) : null;
  }
  if (!iso || iso === 'DOMESTIC' || (ownIso && iso === ownIso)) return { iso3: ownIso || 'DOMESTIC', name: countryName(country), domestic: true, allowed: true };
  const allowed = DEFENSE_EXPORTERS.includes(iso);
  const supplierId = Object.values(world.countries || {}).find((c) => countryIso3(c) === iso)?.id || null;
  const supplier = supplierId ? resolveCountry(world, supplierId) : null;
  return { iso3: iso, name: supplier ? countryName(supplier) : iso, domestic: false, allowed, supplierCountryId: supplierId };
}

export function quoteProcurement(world, countryOrId, input = {}) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const category = getCategory(input.categoryId);
  if (!category) return { ok: false, reason: 'Choose a valid equipment category.' };
  const quantity = Math.max(1, Math.round(Number(input.quantity) || 1));
  if (quantity > 2000) return { ok: false, reason: 'Single contracts are limited to 2,000 units in this strategic abstraction.' };
  const profile = getCountryProfile(country);
  const supplier = resolveSupplier(world, country, input);
  if (!supplier.allowed) return { ok: false, reason: `${supplier.name} is not treated as a defence exporter in the strategic dataset. Choose domestic production or a listed exporter.` };
  const coProduction = Boolean(input.coProduction) || String(input.modality || '').toLowerCase() === 'co-production';
  if (coProduction && supplier.domestic && profile.defenseIndustry < 22) return { ok: false, reason: 'The domestic industrial base is too limited for co-production; start with purchases or fund the defense industry first.' };
  if (coProduction && !supplier.domestic && !supplier.allowed) return { ok: false, reason: 'Co-production requires a supplier with an established defence industry.' };
  let factor = supplier.domestic ? 1 + (1 - clamp(profile.defenseIndustry, 0, 100) / 160) * 0.12 : 1.08;
  if (supplier.domestic && profile.defenseIndustry < 25) factor += 0.22;
  if (coProduction) factor += 0.12;
  const unitCostUsdM = round(category.unitCostUsdM * factor, 2);
  const totalCostUsd = Math.round(quantity * unitCostUsdM * 1e6);
  const baseLead = PROCUREMENT_LEAD_MONTHS[category.id] || 9;
  const deliveryMonths = Math.round(clamp(baseLead + Math.sqrt(quantity) * 1.1 + (coProduction ? 6 : 0), 4, 72));
  const monthlyPaymentUsd = Math.round(totalCostUsd / deliveryMonths);
  return {
    ok: true,
    category,
    quantity,
    totalCostUsd,
    unitCostUsdM,
    deliveryMonths,
    monthlyPaymentUsd,
    supplierIso3: supplier.iso3,
    supplierName: supplier.name,
    supplierCountryId: supplier.supplierCountryId || null,
    domestic: supplier.domestic,
    coProduction,
    costBasis: 'Strategic planning estimate using modelled unit costs; not a real contract price or offer.',
    note: 'Payments are made monthly over the delivery schedule. The contract requires explicit approval and cancellation incurs a fee.'
  };
}

function playerApprovalAuthority(world, country) {
  const authority = getAuthority(world, country);
  if (authority.majorApproval === 'parliament') return 'parliament';
  if (authority.majorApproval === 'joint') return 'joint';
  return 'head-of-government';
}

function procurementEffects(quote, name) {
  return {
    approval: 0.25,
    militaryProcurement: {
      categoryId: quote.category.id,
      name: name || `${quote.category.label} acquisition programme`,
      quantity: quote.quantity,
      unitCostUsdM: quote.unitCostUsdM,
      totalCostUsd: quote.totalCostUsd,
      monthlyPaymentUsd: quote.monthlyPaymentUsd,
      deliveryMonths: quote.deliveryMonths,
      supplierIso3: quote.supplierIso3,
      supplierName: quote.supplierName,
      supplierCountryId: quote.supplierCountryId,
      domestic: quote.domestic,
      coProduction: quote.coProduction
    }
  };
}

export function orderMilitaryProcurement(world, countryId, input = {}, month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  ensureMilitaryState(world, country);
  const now = month || currentMonth(world);
  const fullQuote = quoteProcurement(world, country, input);
  if (!fullQuote.ok) return fullQuote;
  const halfInput = { ...input, quantity: Math.max(1, Math.floor(fullQuote.quantity / 2)) };
  const halfQuote = quoteProcurement(world, country, halfInput);
  const name = String(input.name || `${fullQuote.category.label} acquisition programme`).slice(0, 120);
  const fullEffects = procurementEffects(fullQuote, name);
  const halfEffects = procurementEffects(halfQuote, name);
  const proposal = createProposal(world, countryId, {
    ministryId: 'defense',
    title: `Procurement contract: ${name}`,
    issue: `Acquire ${fullQuote.quantity} × ${fullQuote.category.label} from ${fullQuote.domestic ? 'domestic industry' : fullQuote.supplierName}${fullQuote.coProduction ? ' under co-production' : ''}.`,
    analysis: `${fullQuote.note} Total contract value is estimated at ${formatUsdShort(fullQuote.totalCostUsd)} (${formatUsdShort(fullQuote.monthlyPaymentUsd)} per month over ${fullQuote.deliveryMonths} months). ${fullQuote.costBasis}`,
    recommendation: `Approve the contract for ${fullQuote.quantity} units; approval signs the contract and starts the first installment.`,
    costUsd: 0,
    options: [
      { id: 'approve', label: 'Approve contract', description: `Sign for ${fullQuote.quantity} units; ${formatUsdShort(fullQuote.monthlyPaymentUsd)}/month for ${fullQuote.deliveryMonths} months.`, costUsd: 0, effects: fullEffects },
      { id: 'scaled', label: 'Approve reduced quantity (50%)', description: `Sign for ${halfQuote.quantity} units; ${formatUsdShort(halfQuote.monthlyPaymentUsd)}/month for ${halfQuote.deliveryMonths} months.`, costUsd: 0, effects: halfEffects }
    ],
    effects: fullEffects,
    authorityRequired: playerApprovalAuthority(world, country),
    program: null,
    source: 'military-procurement',
    priority: 'high'
  }, now);
  if (!proposal.ok) return proposal;
  return {
    ok: true, proposal: proposal.proposal, quote: fullQuote,
    message: `Procurement contract for ${fullQuote.quantity} × ${fullQuote.category.label} submitted for approval.`
  };
}

export function cancelMilitaryProcurement(world, countryId, orderId, month = null) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const mil = ensureMilitaryState(world, country);
  const order = mil.procurement.find((o) => o.id === orderId);
  if (!order) return { ok: false, reason: 'Procurement order not found.' };
  if (order.status !== 'active') return { ok: false, reason: `Order is already ${order.status}.` };
  const now = month || currentMonth(world);
  const remainingValue = Math.max(0, order.totalCostUsd - (order.paidUsd || 0));
  const fee = Math.round(remainingValue * 0.08);
  const charge = fee > 0 ? chargeTreasury(country, fee) : { charged: 0 };
  order.status = 'cancelled';
  order.cancelledMonth = now;
  order.cancellationFeeUsd = fee;
  let relationNote = '';
  if (!order.domestic && order.supplierCountryId != null) {
    bumpRelationPair(world, order.supplierCountryId, country.id, -5);
    relationNote = ` Relations with ${order.supplierName} deteriorated.`;
  }
  if (order.domestic) mil.defenseIndustry.capacity = round(clamp(mil.defenseIndustry.capacity - 1.2, 5, 95), 2);
  country.government.approval = clamp(round((country.government.approval ?? 50) - 0.5, 2), 0, 100);
  mil.history.unshift({ id: nextExpansionId(world, 'mh'), month: now, type: 'procurement-cancelled', title: `Cancelled: ${order.name}`, detail: `Cancellation fee ${formatUsdShort(fee)} paid.${relationNote}` });
  if (mil.history.length > 30) mil.history.length = 30;
  return { ok: true, order, fee, message: `Contract cancelled; cancellation fee ${formatUsdShort(fee)} charged.${relationNote}` };
}

/* ------------------------------------------------------------------ */
/* Modernization, retirement, industry, support, cooperation           */
/* ------------------------------------------------------------------ */

export function modernizeMilitaryFleet(world, countryId, input = {}, month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const mil = ensureMilitaryState(world, country);
  const profile = getCountryProfile(country);
  const now = month || currentMonth(world);
  const scale = clamp(Number(input.scale) || 1, 0.5, 2);
  const targets = mil.inventory.filter((item) => item.status === 'active' && (input.inventoryId ? item.id === input.inventoryId : input.categoryId ? item.categoryId === input.categoryId : item.readiness < 68)).slice(0, 12);
  if (!targets.length) return { ok: false, reason: 'No active inventory matched the modernization scope.' };
  const fleetValue = targets.reduce((sum, item) => sum + item.quantity * item.unitCostUsdM * 1e6, 0);
  const gdp = Math.max(0, profile.gdp || Number(country.economy?.gdp) || 0);
  const costUsd = Math.round(clamp(fleetValue * 0.035 * scale, 5e6, Math.max(5e6, gdp * 0.025)));
  const title = input.title || `Modernization programme: ${targets.length === 1 ? targets[0].name : `${targets.length} fleet categories`}`;
  const result = createProposal(world, countryId, {
    ministryId: 'defense',
    title,
    issue: 'Aging equipment and maintenance burden reduce force readiness.',
    analysis: `Modernization covers ${targets.length} inventory line(s). Estimated direct outlay ${formatUsdShort(costUsd)}. Upgrades are abstract capability and maintenance improvements, not technical specifications.`,
    recommendation: 'Approve the modernization package to raise readiness and lower recurring maintenance burden.',
    costUsd,
    effects: {
      approval: 0.4,
      militaryModernization: {
        inventoryIds: targets.map((t) => t.id), scale, name: title,
        costUsd
      }
    },
    source: 'military-modernization',
    priority: 'normal'
  }, now);
  if (!result.ok) return result;
  return { ...result, targets, costUsd, message: result.proposal.status === 'delegated' ? `${title} approved under delegated authority.` : `${title} submitted for decision.` };
}

export function retireMilitaryEquipment(world, countryId, input = {}, month = null) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const mil = ensureMilitaryState(world, country);
  const item = mil.inventory.find((i) => i.id === input.inventoryId);
  if (!item) return { ok: false, reason: 'Inventory item not found.' };
  const qty = Math.max(1, Math.round(Number(input.quantity) || 1));
  if (qty > item.quantity) return { ok: false, reason: `Only ${item.quantity} units are recorded.` };
  const now = month || currentMonth(world);
  item.quantity -= qty;
  if (item.quantity <= 0) {
    item.quantity = 0;
    item.status = 'retired';
    item.retiredMonth = now;
  }
  const annualSaving = Math.round(qty * item.unitCostUsdM * 1e6 * item.maintenanceRate);
  item.history ||= [];
  item.history.unshift({ month: now, type: 'retirement', detail: `${qty} unit(s) retired; estimated annual maintenance saved ${formatUsdShort(annualSaving)}.` });
  mil.history.unshift({ id: nextExpansionId(world, 'mh'), month: now, type: 'retirement', title: `Retired ${qty} × ${item.name}`, detail: `Estimated annual maintenance saving ${formatUsdShort(annualSaving)}.` });
  if (mil.history.length > 30) mil.history.length = 30;
  return { ok: true, item, retired: qty, annualMaintenanceSavingUsd: annualSaving, message: `${qty} unit(s) retired; estimated annual maintenance saving ${formatUsdShort(annualSaving)}.` };
}

export function fundDefenseIndustry(world, countryId, input = {}, month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  ensureMilitaryState(world, country);
  const now = month || currentMonth(world);
  const profile = getCountryProfile(country);
  const scale = clamp(Number(input.scale) || 1, 0.5, 2);
  const gdp = Math.max(0, profile.gdp || Number(country.economy?.gdp) || 0);
  const costUsd = Math.round(clamp(gdp * 0.0007 * scale, 4e6, Math.max(4e6, gdp * 0.02)));
  const focus = String(input.focus || 'industrial capacity').slice(0, 100);
  const result = createProposal(world, countryId, {
    ministryId: 'defense',
    title: `Defense industrial base investment — ${focus}`,
    issue: 'Domestic production, maintenance and research capacity need sustained investment.',
    analysis: `Funds machine tools, certification, workforce and supply-chain capacity. Investment is modelled at the industrial-base level only; no sensitive capability details are tracked. Estimated cost ${formatUsdShort(costUsd)}.`,
    recommendation: 'Approve the investment to expand capacity and reduce dependence on foreign suppliers.',
    costUsd,
    effects: { approval: 0.35, defenseIndustryFunding: { scale, focus, amountUsd: costUsd } },
    program: { type: 'industry-program', programId: 'defense-industry', name: `Defense industry investment — ${focus}`, months: 18, category: 'military' },
    source: 'defense-industry',
    priority: 'normal'
  }, now);
  if (!result.ok) return result;
  return { ...result, costUsd, message: result.proposal.status === 'delegated' ? 'Defense industry investment approved.' : 'Defense industry investment submitted for decision.' };
}

export function launchDefenseResearch(world, countryId, input = {}, month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  ensureMilitaryState(world, country);
  const now = month || currentMonth(world);
  const profile = getCountryProfile(country);
  const gdp = Math.max(0, profile.gdp || Number(country.economy?.gdp) || 0);
  const scale = clamp(Number(input.scale) || 1, 0.5, 2);
  const focus = String(input.focus || 'industrial resilience & component supply').slice(0, 120);
  const costUsd = Math.round(clamp(gdp * 0.0008 * scale, 4e6, Math.max(4e6, gdp * 0.02)));
  const result = createProposal(world, countryId, {
    ministryId: 'defense',
    title: `Defense research & development — ${focus}`,
    issue: 'Sustained research improves manufacturing efficiency and reduces dependence on imported components.',
    analysis: `Abstract research and development funding only; outcomes are research level, industrial capacity and cost-efficiency indicators. No weapon design, targeting or technical data is included. Estimated cost ${formatUsdShort(costUsd)}.`,
    recommendation: 'Approve the research programme with oversight and transparency safeguards.',
    costUsd,
    effects: { approval: 0.25, defenseResearch: { scale, focus, amountUsd: costUsd } },
    source: 'defense-research',
    priority: 'normal'
  }, now);
  if (!result.ok) return result;
  return { ...result, costUsd, message: result.proposal.status === 'delegated' ? 'Defense research programme approved.' : 'Defense research programme submitted for decision.' };
}

export function signSupportContract(world, countryId, input = {}, month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  if (!country) return { ok: false, reason: 'Country not found.' };
  const scope = SUPPORT_SCOPE_BY_ID[input.scopeId];
  if (!scope) return { ok: false, reason: 'Choose a valid support scope.' };
  ensureMilitaryState(world, country);
  const now = month || currentMonth(world);
  const profile = getCountryProfile(country);
  const gdp = Math.max(1, profile.gdp || Number(country.economy?.gdp) || 1);
  const durationMonths = Math.round(clamp(Number(input.durationMonths) || 24, 6, 48));
  const supplier = resolveSupplier(world, country, input);
  if (!supplier.allowed) return { ok: false, reason: 'Support provider must be domestic industry or a listed defence exporter.' };
  const monthlyFactor = supplier.domestic ? 1 : (input.providerCountryId || input.providerIso3 ? 1.08 : 1);
  const monthlyCostUsd = Math.round(Math.max(250000, (gdp * scope.costShareGdp / 12) * monthlyFactor));
  const totalCostUsd = monthlyCostUsd * durationMonths;
  const coveragePct = scope.coveragePct;
  const name = String(input.name || `${scope.label} — ${supplier.name}`).slice(0, 120);
  const makePayload = (cov, months) => ({
    approval: 0.25,
    militarySupportContract: {
      scopeId: scope.id, name, coveragePct: cov, durationMonths: months,
      monthlyCostUsd: Math.round(monthlyCostUsd * (months < durationMonths ? 0.6 : 1)),
      totalCostUsd: Math.round(monthlyCostUsd * (months < durationMonths ? 0.6 : 1)) * months,
      providerIso3: supplier.iso3, providerName: supplier.name, providerCountryId: supplier.supplierCountryId || null, domestic: supplier.domestic
    }
  });
  const full = makePayload(coveragePct, durationMonths);
  const half = makePayload(Math.max(2, round(coveragePct * 0.5, 1)), Math.max(6, Math.round(durationMonths / 2)));
  const proposal = createProposal(world, countryId, {
    ministryId: 'defense',
    title: `Support contract: ${name}`,
    issue: `Sustainment and readiness support: ${scope.description}`,
    analysis: `Monthly cost estimated at ${formatUsdShort(monthlyCostUsd)} for ${durationMonths} months (total ${formatUsdShort(totalCostUsd)}). Adds ${coveragePct}% readiness support coverage. Payments are monthly; repeated payment shortfalls suspend coverage.`,
    recommendation: `Approve the ${scope.label.toLowerCase()} contract with ${supplier.name}.`,
    costUsd: 0,
    options: [
      { id: 'approve', label: 'Approve contract', description: `${durationMonths} months, ${coveragePct}% coverage, ${formatUsdShort(monthlyCostUsd)}/month.`, costUsd: 0, effects: full },
      { id: 'scaled', label: 'Approve smaller contract (50%)', description: `${Math.max(6, Math.round(durationMonths / 2))} months, ${Math.max(2, round(coveragePct * 0.5, 1))}% coverage.`, costUsd: 0, effects: half }
    ],
    effects: full,
    authorityRequired: playerApprovalAuthority(world, country),
    source: 'military-support',
    priority: 'normal'
  }, now);
  if (!proposal.ok) return proposal;
  return { ok: true, proposal: proposal.proposal, scope, totalCostUsd, monthlyCostUsd, message: `Support contract "${name}" submitted for approval.` };
}

export function proposeDefenseCooperation(world, countryId, partnerCountryId, typeId = 'training-exercise', month = null, opts = {}) {
  const country = resolveCountry(world, countryId);
  const partner = resolveCountry(world, partnerCountryId);
  if (!country || !partner) return { ok: false, reason: 'Choose valid countries.' };
  if (String(country.id) === String(partner.id)) return { ok: false, reason: 'Choose a different partner country.' };
  const type = DEFENSE_COOPERATION_BY_ID[typeId];
  if (!type) return { ok: false, reason: 'Unknown defense cooperation type.' };
  ensureMilitaryState(world, country);
  const now = month || currentMonth(world);
  const profile = getCountryProfile(country);
  const gdp = Math.max(0, profile.gdp || Number(country.economy?.gdp) || 0);
  const costUsd = Math.round(clamp(gdp * type.costShareGdp, 1e6, Math.max(1e6, gdp * 0.01)));
  const result = createProposal(world, countryId, {
    ministryId: 'defense',
    title: `${type.label} with ${countryName(partner)}`,
    issue: `Bilateral defense cooperation: ${type.description}`,
    analysis: `Cooperation is strategic and abstract: training schedules, industrial collaboration or dialogue only. No operational plans, targeting or technical assistance are modelled. Estimated annual cost ${formatUsdShort(costUsd)}.`,
    recommendation: `Approve the ${type.label.toLowerCase()} arrangement with ${countryName(partner)}.`,
    costUsd,
    effects: {
      approval: 0.3,
      militaryAgreement: { partnerCountryId: String(partner.id), typeId: type.id, name: type.label, costUsd }
    },
    source: 'defense-diplomacy',
    priority: 'normal'
  }, now);
  if (!result.ok) return result;
  return { ...result, partner, type, costUsd, message: result.proposal.status === 'delegated' ? `${type.label} approved under delegated authority.` : `${type.label} submitted for decision.` };
}

/* ------------------------------------------------------------------ */
/* Effect application                                                  */
/* ------------------------------------------------------------------ */

function scaleFactor(meta) {
  return meta?.option?.id === 'scaled' ? 0.5 : 1;
}

function addMilitaryHistory(world, mil, entry) {
  mil.history.unshift({ id: nextExpansionId(world, 'mh'), ...entry });
  if (mil.history.length > 30) mil.history.length = 30;
}

function relationBetween(world, a, b) {
  const direct = world.countries?.[String(a)]?.diplomacy?.relations?.[String(b)];
  if (Number.isFinite(direct)) return direct;
  const reverse = world.countries?.[String(b)]?.diplomacy?.relations?.[String(a)];
  return Number.isFinite(reverse) ? reverse : 0;
}

function bumpRelationPair(world, a, b, delta) {
  if (String(a) === String(b)) return;
  const next = clamp(round(relationBetween(world, a, b) + delta, 2), -100, 100);
  for (const [x, y] of [[a, b], [b, a]]) {
    const country = world.countries?.[String(x)];
    if (!country) continue;
    country.diplomacy ||= { relations: {} };
    country.diplomacy.relations ||= {};
    country.diplomacy.relations[String(y)] = next;
  }
}

function applyProcurementEffect(world, country, mil, payload, meta, month) {
  const quote = quoteProcurement(world, country, {
    categoryId: payload.categoryId,
    quantity: payload.quantity,
    supplierIso3: payload.supplierIso3,
    coProduction: payload.coProduction
  });
  if (!quote.ok) return null;
  const order = {
    id: nextExpansionId(world, 'mord'),
    countryId: String(country.id),
    categoryId: quote.category.id,
    categoryLabel: quote.category.label,
    name: payload.name || `${quote.category.label} acquisition programme`,
    quantity: quote.quantity,
    unitCostUsdM: payload.unitCostUsdM ?? quote.unitCostUsdM,
    totalCostUsd: payload.totalCostUsd ?? quote.totalCostUsd,
    monthlyPaymentUsd: payload.monthlyPaymentUsd ?? quote.monthlyPaymentUsd,
    deliveryMonthsTotal: payload.deliveryMonths ?? quote.deliveryMonths,
    deliveryMonthsRemaining: payload.deliveryMonths ?? quote.deliveryMonths,
    supplierIso3: quote.supplierIso3,
    supplierName: payload.supplierName || quote.supplierName,
    supplierCountryId: payload.supplierCountryId ?? quote.supplierCountryId,
    domestic: quote.domestic,
    coProduction: quote.coProduction,
    status: 'active',
    orderedMonth: month,
    expectedDeliveryMonth: addMonths(month, payload.deliveryMonths ?? quote.deliveryMonths),
    paidUsd: 0,
    paymentsMissed: 0,
    sourceProposalId: meta?.proposal?.id || null,
    costBasis: quote.costBasis,
    history: [{ month, type: 'signed', detail: 'Procurement contract approved; first installment charged.' }]
  };
  mil.procurement.unshift(order);
  if (mil.procurement.length > 24) mil.procurement.length = 24;
  const industry = mil.defenseIndustry;
  if (order.domestic || order.coProduction) {
    industry.backlogMonths = clamp(round(industry.backlogMonths + Math.max(0.5, order.deliveryMonthsTotal * 0.12), 2), 0, 48);
    industry.contracts.unshift({ id: nextExpansionId(world, 'mdc'), orderId: order.id, name: order.name, type: order.coProduction ? 'co-production' : 'domestic', valueUsd: order.totalCostUsd, signedMonth: month, status: 'active' });
    if (industry.contracts.length > 20) industry.contracts.length = 20;
  }
  const first = Math.min(order.monthlyPaymentUsd, order.totalCostUsd);
  try {
    const charge = chargeTreasury(country, first);
    order.paidUsd += first;
    if (charge.debtAdded > first * 0.5) {
      order.paymentsMissed += 1;
      order.history.unshift({ month, type: 'payment-shortfall', detail: `${formatUsdShort(charge.debtAdded)} of the first installment was financed by borrowing.` });
    }
  } catch { order.history.unshift({ month, type: 'payment-error', detail: 'First installment could not be processed; treasury baseline missing.' }); }
  if (order.coProduction || (order.domestic && industry.capacity < 88)) {
    industry.researchLevel = round(clamp(industry.researchLevel + (order.coProduction ? 1.4 : 0.4), 5, 97), 2);
    industry.capacity = round(clamp(industry.capacity + (order.coProduction ? 0.8 : 0.3), 5, 97), 2);
  }
  addMilitaryHistory(world, mil, {
    month, type: 'procurement-signed', title: `Contract signed: ${order.name}`,
    detail: `${order.quantity} units from ${order.supplierName}; ${formatUsdShort(order.totalCostUsd)} total, ${formatUsdShort(order.monthlyPaymentUsd)}/month over ${order.deliveryMonthsTotal} months.`
  });
  const minister = country.statecraft.ministries.find((m) => m.ministryId === 'defense');
  pushMinisterDecision(country, minister, { month, type: 'procurement', title: `Procurement signed: ${order.name}`, detail: `${order.quantity} × ${order.categoryLabel} from ${order.supplierName}. Delivery schedule ${order.deliveryMonthsTotal} months.`, effects: {} });
  return order;
}

export function applyMilitaryEffects(world, country, effects, meta = {}, month = null) {
  if (!effects || typeof effects !== 'object') return;
  const now = month || meta?.month || meta?.proposal?.executedMonth || currentMonth(world);
  const mil = ensureMilitaryState(world, country);
  const factor = scaleFactor(meta);
  const profile = getCountryProfile(country);

  if (effects.militaryProcurement) {
    applyProcurementEffect(world, country, mil, effects.militaryProcurement, meta, now);
  }

  if (effects.militaryModernization) {
    const p = effects.militaryModernization;
    const scale = clamp((Number(p.scale) || 1) * factor, 0.5, 2);
    const ids = new Set(p.inventoryIds || []);
    const targets = mil.inventory.filter((item) => item.status === 'active' && (ids.size ? ids.has(item.id) : p.categoryId ? item.categoryId === p.categoryId : true));
    let readinessGain = 0;
    for (const item of targets) {
      const before = item.readiness;
      item.readiness = round(clamp(item.readiness + 10 * scale - (item.readiness > 82 ? 3 * scale : 0), 25, 95), 1);
      item.maintenanceRate = round(Math.max(0.03, item.maintenanceRate * (1 - 0.09 * scale)), 4);
      item.modernizedYear = Number(now.slice(0, 4)) || 2025;
      item.confidenceLabel = confidenceLabel(item.confidence);
      item.history ||= [];
      item.history.unshift({ month: now, type: 'modernized', detail: `Modernization raised readiness ${round(before, 1)} → ${item.readiness}; maintenance burden reduced.` });
      readinessGain += item.readiness - before;
    }
    mil.defenseIndustry.capacity = round(clamp(mil.defenseIndustry.capacity + 0.8 * scale, 5, 97), 2);
    mil.defenseIndustry.contracts.unshift({ id: nextExpansionId(world, 'mdc'), name: p.name || 'Modernization package', type: 'modernization', valueUsd: p.costUsd || 0, signedMonth: now, status: 'completed' });
    if (mil.defenseIndustry.contracts.length > 20) mil.defenseIndustry.contracts.length = 20;
    addMilitaryHistory(world, mil, { month: now, type: 'modernization', title: p.name || 'Fleet modernization', detail: `Modernized ${targets.length} inventory line(s); average readiness gain ${targets.length ? round(readinessGain / targets.length, 1) : 0}.` });
  }

  if (effects.militarySupportContract) {
    const p = effects.militarySupportContract;
    const contract = {
      id: nextExpansionId(world, 'msc'),
      scopeId: p.scopeId,
      scopeLabel: SUPPORT_SCOPE_BY_ID[p.scopeId]?.label || p.scopeId,
      name: p.name || 'Support contract',
      coveragePct: Number(p.coveragePct) || 0,
      durationMonthsTotal: Number(p.durationMonths) || 24,
      monthsRemaining: Number(p.durationMonths) || 24,
      monthlyCostUsd: Number(p.monthlyCostUsd) || 0,
      totalCostUsd: Number(p.totalCostUsd) || 0,
      paidUsd: 0,
      providerIso3: p.providerIso3 || 'DOMESTIC',
      providerName: p.providerName || 'Domestic industry',
      providerCountryId: p.providerCountryId || null,
      domestic: Boolean(p.domestic),
      status: 'active',
      signedMonth: now,
      arrearsMonths: 0,
      sourceProposalId: meta?.proposal?.id || null,
      history: [{ month: now, type: 'signed', detail: 'Support contract approved; coverage becomes active.' }]
    };
    mil.supportContracts.unshift(contract);
    if (mil.supportContracts.length > 12) mil.supportContracts.length = 12;
    if (contract.monthlyCostUsd > 0) {
      try {
        const charge = chargeTreasury(country, contract.monthlyCostUsd);
        contract.paidUsd += contract.monthlyCostUsd;
        if (charge.debtAdded > contract.monthlyCostUsd * 0.5) {
          contract.arrearsMonths += 1;
          contract.history.unshift({ month: now, type: 'arrears', detail: 'Payment shortfall; contract placed on notice.' });
        }
      } catch { /* guarded */ }
    }
    addMilitaryHistory(world, mil, { month: now, type: 'support-signed', title: `Support contract: ${contract.name}`, detail: `${contract.coveragePct}% coverage for ${contract.durationMonthsTotal} months at ${formatUsdShort(contract.monthlyCostUsd)}/month.` });
    const minister = country.statecraft.ministries.find((m) => m.ministryId === 'defense');
    pushMinisterDecision(country, minister, { month: now, type: 'support', title: `Support contract signed: ${contract.name}`, detail: `Coverage ${contract.coveragePct}%; ${formatUsdShort(contract.monthlyCostUsd)}/month.`, effects: {} });
  }

  if (effects.defenseIndustryFunding) {
    const p = effects.defenseIndustryFunding;
    const scale = clamp((Number(p.scale) || 1) * factor, 0.5, 2);
    const industry = mil.defenseIndustry;
    industry.capacity = round(clamp(industry.capacity + 4.5 * scale, 5, 97), 2);
    industry.researchLevel = round(clamp(industry.researchLevel + 2.2 * scale, 5, 97), 2);
    industry.investmentUsdBn = round(industry.investmentUsdBn + (Number(p.amountUsd) || 0) / 1e9, 2);
    industry.manufacturingCostIndex = round(clamp(industry.manufacturingCostIndex - 2.5 * scale, 70, 130), 1);
    industry.programs.unshift({
      id: nextExpansionId(world, 'mip'),
      name: `Defense industry investment — ${p.focus || 'industrial capacity'}`,
      focus: p.focus || 'industrial capacity',
      startedMonth: now, monthsTotal: 18, monthsRemaining: 18, status: 'active',
      amountUsd: Number(p.amountUsd) || 0
    });
    if (industry.programs.length > 10) industry.programs.length = 10;
    industry.contracts.unshift({ id: nextExpansionId(world, 'mdc'), name: `Defense industry investment — ${p.focus || 'capacity'}`, type: 'industrial-investment', valueUsd: Number(p.amountUsd) || 0, signedMonth: now, status: 'active' });
    if (industry.contracts.length > 20) industry.contracts.length = 20;
    addMilitaryHistory(world, mil, { month: now, type: 'industry-funding', title: `Defense industry investment: ${p.focus || 'capacity'}`, detail: `Capacity ${round(industry.capacity, 1)}/100; research level ${round(industry.researchLevel, 1)}/100; manufacturing cost index ${round(industry.manufacturingCostIndex, 1)}.` });
    const minister = country.statecraft.ministries.find((m) => m.ministryId === 'defense');
    pushMinisterDecision(country, minister, { month: now, type: 'industry', title: `Defense industry investment approved`, detail: `Focused on ${p.focus || 'industrial capacity'}; capacity expanded to ${round(industry.capacity, 1)}/100.`, effects: {} });
  }

  if (effects.defenseResearch) {
    const p = effects.defenseResearch;
    const scale = clamp((Number(p.scale) || 1) * factor, 0.5, 2);
    const industry = mil.defenseIndustry;
    industry.researchLevel = round(clamp(industry.researchLevel + 5 * scale, 5, 97), 2);
    industry.capacity = round(clamp(industry.capacity + 1.2 * scale, 5, 97), 2);
    industry.manufacturingCostIndex = round(clamp(industry.manufacturingCostIndex - 3 * scale, 68, 130), 1);
    addMilitaryHistory(world, mil, { month: now, type: 'research', title: `Defense research programme: ${p.focus || 'industrial resilience'}`, detail: `Research level ${round(industry.researchLevel, 1)}/100; manufacturing cost index ${round(industry.manufacturingCostIndex, 1)}. Abstract capability indicators only.` });
  }

  if (effects.militaryAgreement) {
    const p = effects.militaryAgreement;
    const type = DEFENSE_COOPERATION_BY_ID[p.typeId] || DEFENSE_COOPERATION_TYPES[0];
    const partner = resolveCountry(world, p.partnerCountryId);
    const agreement = {
      id: nextExpansionId(world, 'mag'),
      partnerCountryId: String(p.partnerCountryId),
      partnerName: partner ? countryName(partner) : 'Partner country',
      typeId: type.id,
      name: `${type.label} — ${partner ? countryName(partner) : 'partner'}`,
      startedMonth: now,
      status: 'active',
      costUsd: Number(p.costUsd) || 0
    };
    mil.agreements.unshift(agreement);
    if (mil.agreements.length > 12) mil.agreements.length = 12;
    bumpRelationPair(world, country.id, p.partnerCountryId, type.relationship || 4);
    if (type.id === 'training-exercise') {
      for (const item of mil.inventory) if (item.status === 'active') item.readiness = round(clamp(item.readiness + 2.5, 25, 95), 1);
    } else if (type.id === 'industrial-cooperation') {
      mil.defenseIndustry.capacity = round(clamp(mil.defenseIndustry.capacity + 2.2, 5, 97), 2);
      mil.defenseIndustry.researchLevel = round(clamp(mil.defenseIndustry.researchLevel + 2.5, 5, 97), 2);
    } else if (type.id === 'arms-control-dialogue') {
      country.diplomacy && (country.diplomacy.reputation = clamp(round((country.diplomacy.reputation ?? 50) + 2, 2), 0, 100));
      country.government.stability = clamp(round((country.government.stability ?? 50) + 0.8, 2), 0, 100);
      country.government.approval = clamp(round((country.government.approval ?? 50) + 0.4, 2), 0, 100);
    }
    addMilitaryHistory(world, mil, { month: now, type: 'agreement', title: `${type.label} with ${agreement.partnerName}`, detail: type.description });
    const minister = country.statecraft.ministries.find((m) => m.ministryId === 'defense');
    pushMinisterDecision(country, minister, { month: now, type: 'agreement', title: `${type.label} agreed with ${agreement.partnerName}`, detail: 'Strategic cooperation recorded; no operational or technical details stored.', effects: {} });
  }

  if (effects.militaryReadiness) {
    const delta = (Number(effects.militaryReadiness) || 0) * factor;
    for (const item of mil.inventory) if (item.status === 'active') item.readiness = round(clamp(item.readiness + delta, 20, 95), 1);
  }
}

/* ------------------------------------------------------------------ */
/* Monthly advancement                                                 */
/* ------------------------------------------------------------------ */

function deliverOrder(world, country, mil, order, month) {
  const category = getCategory(order.categoryId) || MILITARY_CATEGORIES[0];
  const industry = mil.defenseIndustry;
  const supplier = order.supplierName;
  let item = mil.inventory.find((i) => i.status === 'active' && i.categoryId === order.categoryId && i.origin === (order.domestic ? 'delivered-domestic' : `delivered:${order.supplierIso3}`) && i.name === (order.name || `${category.label} programme`));
  const initialReadiness = round(clamp(68 + industry.capacity * 0.12 + (order.coProduction ? 4 : 0) - Math.min(8, (order.deliveryMonthsTotal || 12) * 0.08), 45, 88), 1);
  if (item) {
    item.quantity += order.quantity;
    item.readiness = round(clamp((item.readiness * (item.quantity - order.quantity) + initialReadiness * order.quantity) / Math.max(1, item.quantity), 25, 95), 1);
    item.history ||= [];
    item.history.unshift({ month, type: 'delivery', detail: `${order.quantity} units delivered under ${order.id}; readiness weighted to ${item.readiness}.` });
  } else {
    item = {
      id: nextExpansionId(world, 'mi'),
      name: order.name || `${category.label} programme (delivered)`,
      categoryId: category.id,
      categoryLabel: category.label,
      branchId: BRANCH_BY_CATEGORY[category.id] || 'strategic',
      quantity: order.quantity,
      quantityNote: `Delivered under simulated procurement programme ${order.id} from ${supplier}; not a real-world confirmed inventory count`,
      confidence: 'delivered-programme',
      confidenceLabel: confidenceLabel('delivered-programme'),
      origin: order.domestic ? 'delivered-domestic' : `delivered:${order.supplierIso3}`,
      supplier,
      acquisitionYear: Number(month.slice(0, 4)) || 2025,
      unitCostUsdM: order.unitCostUsdM,
      maintenanceRate: 0.06,
      readiness: initialReadiness,
      readinessBaseline: initialReadiness,
      status: 'active',
      modernizedYear: null,
      source: 'Simulation procurement programme — strategic abstraction, not a real-world inventory claim',
      history: [{ month, type: 'delivered', detail: `${order.quantity} units delivered under contract ${order.id}.` }]
    };
    mil.inventory.push(item);
  }
  order.status = 'delivered';
  order.deliveredMonth = month;
  order.deliveredItemId = item.id;
  order.history.unshift({ month, type: 'delivered', detail: `${order.quantity} units delivered; inventory line "${item.name}" updated.` });
  if (order.domestic || order.coProduction) {
    industry.capacity = round(clamp(industry.capacity + (order.coProduction ? 1.1 : 0.4), 5, 97), 2);
    industry.backlogMonths = round(clamp(industry.backlogMonths - order.deliveryMonthsTotal * 0.1, 0, 48), 2);
    const contract = industry.contracts.find((c) => c.orderId === order.id);
    if (contract) contract.status = 'delivered';
  }
  if (!order.domestic && order.supplierCountryId != null) bumpRelationPair(world, country.id, order.supplierCountryId, 1.5);
  addMilitaryHistory(world, mil, { month, type: 'delivery', title: `Delivered: ${order.name}`, detail: `${order.quantity} × ${order.categoryLabel} received from ${supplier}; added to inventory as a simulated procurement delivery.` });
  const minister = country.statecraft.ministries.find((m) => m.ministryId === 'defense');
  pushMinisterDecision(country, minister, { month, type: 'delivery', title: `Procurement delivered: ${order.name}`, detail: `${order.quantity} × ${order.categoryLabel}. Readiness of new line ${initialReadiness}/100.`, effects: {} });
  country.government.approval = clamp(round((country.government.approval ?? 50) + 0.25, 2), 0, 100);
}

export function advanceMilitaryMonth(world, month, opts = {}) {
  let count = 0;
  for (const country of Object.values(world.countries || {})) {
    const state = country.statecraft;
    if (!state) continue;
    const mil = ensureMilitaryState(world, country);
    const profile = getCountryProfile(country);
    const industry = mil.defenseIndustry;

    for (const order of [...mil.procurement]) {
      if (order.status !== 'active') continue;
      const payment = Math.min(order.monthlyPaymentUsd, Math.max(0, order.totalCostUsd - (order.paidUsd || 0)));
      if (payment > 0) {
        try {
          const charge = chargeTreasury(country, payment);
          order.paidUsd = round((order.paidUsd || 0) + payment, 0);
          if (charge.debtAdded > payment * 0.5) {
            order.paymentsMissed = (order.paymentsMissed || 0) + 1;
            order.deliveryMonthsRemaining += 1;
            order.history.unshift({ month, type: 'payment-shortfall', detail: `Payment shortfall of ${formatUsdShort(charge.debtAdded)} financed by borrowing; delivery delayed one month.` });
            if (order.paymentsMissed >= 3 && order.status === 'active') {
              order.status = 'suspended';
              order.history.unshift({ month, type: 'suspended', detail: 'Three consecutive payment shortfalls; contract suspended pending financing review.' });
              addMilitaryHistory(world, mil, { month, type: 'procurement-suspended', title: `Contract suspended: ${order.name}`, detail: 'Repeated payment shortfalls suspended deliveries.' });
              continue;
            }
          } else if (order.paymentsMissed > 0) {
            order.paymentsMissed = Math.max(0, order.paymentsMissed - 1);
          }
        } catch { /* guarded */ }
      }
      order.deliveryMonthsRemaining = Math.max(0, order.deliveryMonthsRemaining - 1);
      if (order.deliveryMonthsRemaining <= 0) deliverOrder(world, country, mil, order, month);
    }

    for (const contract of [...mil.supportContracts]) {
      if (contract.status !== 'active') continue;
      if (contract.monthsRemaining > 0 && contract.monthlyCostUsd > 0) {
        try {
          const charge = chargeTreasury(country, contract.monthlyCostUsd);
          contract.paidUsd = round((contract.paidUsd || 0) + contract.monthlyCostUsd, 0);
          if (charge.debtAdded > contract.monthlyCostUsd * 0.5) {
            contract.arrearsMonths = (contract.arrearsMonths || 0) + 1;
            contract.history.unshift({ month, type: 'arrears', detail: `Payment shortfall ${formatUsdShort(charge.debtAdded)}; provider issued notice.` });
            if (contract.arrearsMonths >= 2) {
              contract.status = 'suspended';
              contract.history.unshift({ month, type: 'suspended', detail: 'Two months in arrears; coverage suspended until payments resume.' });
              addMilitaryHistory(world, mil, { month, type: 'support-suspended', title: `Support contract suspended: ${contract.name}`, detail: 'Repeated arrears suspended readiness coverage.' });
              continue;
            }
          } else if (contract.arrearsMonths > 0) {
            contract.arrearsMonths -= 1;
          }
        } catch { /* guarded */ }
      }
      contract.monthsRemaining = Math.max(0, contract.monthsRemaining - 1);
      if (contract.monthsRemaining <= 0) {
        contract.status = 'expired';
        contract.endedMonth = month;
        contract.history.unshift({ month, type: 'expired', detail: 'Contract term completed.' });
        addMilitaryHistory(world, mil, { month, type: 'support-expired', title: `Support contract expired: ${contract.name}`, detail: 'Coverage from this contract ended.' });
      }
    }

    const coverage = getSupportCoveragePct(country);
    const targetBase = clamp(46 + industry.capacity * 0.18 + coverage * 0.45 - Math.max(0, (profile.militarySpendingShare - 2) * 0.8), 32, 92);
    for (const item of mil.inventory) {
      if (item.status !== 'active') continue;
      const age = Math.max(0, (Number(month.slice(0, 4)) || 2025) - (item.acquisitionYear || 2000));
      const agePenalty = Math.max(0, age - 18) * 0.35;
      const itemCoverage = supportCoverageForCategory(mil, item.categoryId);
      const target = clamp(targetBase - agePenalty + itemCoverage * 0.35 + (item.modernizedYear && Number(month.slice(0, 4)) - item.modernizedYear <= 4 ? 5 : 0), 28, 94);
      item.readiness = round(clamp(item.readiness + (target - item.readiness) * 0.07 + seeded(`${country.id}|${item.id}|${month}|ready`, -0.6, 0.6), 22, 95), 1);
    }

    industry.capacity = round(clamp(industry.capacity + ((clamp(profile.defenseIndustry * 0.85 + (industry.programs.filter((p) => p.status === 'active').length * 1.5), 5, 96)) - industry.capacity) * 0.018, 5, 97), 2);
    industry.researchLevel = round(clamp(industry.researchLevel + ((clamp(profile.researchCapacity * 0.72 + industry.programs.length * 0.5, 6, 95)) - industry.researchLevel) * 0.012, 5, 97), 2);
    industry.manufacturingCostIndex = round(clamp(100 - (industry.capacity - 50) * 0.18 - (industry.researchLevel - 50) * 0.1, 68, 135), 1);
    if (industry.backlogMonths > 0) industry.backlogMonths = round(clamp(industry.backlogMonths - 0.6, 0, 48), 2);
    for (const program of industry.programs) {
      if (program.status !== 'active') continue;
      program.monthsRemaining = Math.max(0, (program.monthsRemaining || 1) - 1);
      if (program.monthsRemaining <= 0) {
        program.status = 'completed';
        program.completedMonth = month;
        industry.history.unshift({ month, type: 'programme-complete', title: `${program.name} completed`, detail: 'Industrial capacity gains are embedded in the current base.' });
        if (industry.history.length > 20) industry.history.length = 20;
      }
    }
    mil.lastUpdatedMonth = month;
    count += 1;
  }
  return { countries: count, month };
}

/* ------------------------------------------------------------------ */
/* AI recommendations & overviews                                      */
/* ------------------------------------------------------------------ */

export function getAIMilitaryRecommendations(world, country, month = null) {
  const mil = ensureMilitaryState(world, country);
  const profile = getCountryProfile(country);
  const now = month || currentMonth(world);
  const activeOrders = mil.procurement.filter((o) => o.status === 'active').length;
  const readiness = getForceReadiness(mil);
  const recs = [];
  if (readiness < 58 && profile.defenseIndustry >= 30 && activeOrders < 2) {
    recs.push({ kind: 'modernize', priority: 'high', reason: `Force readiness is ${round(readiness, 1)}/100.` });
  }
  if (activeOrders < 1 && profile.defenseSpend > 2e9) {
    const ownIso = countryIso3(country);
    const domestic = profile.defenseIndustry >= 45;
    const supplierIso3 = domestic ? ownIso : DEFENSE_EXPORTERS[(hash32(`${country.id}|${now}|supplier`) % Math.min(6, DEFENSE_EXPORTERS.length))];
    const categoryId = readiness < 55 ? 'air-defense' : (profile.defenseIndustry > 60 ? 'fighter-aircraft' : 'armored-vehicles');
    recs.push({ kind: 'procure', priority: readiness < 55 ? 'high' : 'normal', categoryId, quantity: categoryId === 'armored-vehicles' ? 24 : 4, supplierIso3: supplierIso3, name: `${MILITARY_CATEGORY_BY_ID[categoryId]?.label || 'Equipment'} programme` });
  }
  if (mil.supportContracts.filter((c) => c.status === 'active').length < 1 && profile.defenseSpend > 1.5e9) {
    recs.push({ kind: 'support', priority: 'normal', scopeId: 'fleet-sustainment', durationMonths: 24 });
  }
  if (profile.defenseIndustry < 55 && profile.gdp > 1e11 && !mil.history.some((h) => h.type === 'industry-funding' && h.month === now)) {
    recs.push({ kind: 'industry', priority: 'normal', focus: 'domestic capacity', scale: 1 });
  }
  return recs;
}

export function getForceReadiness(mil) {
  const active = (mil?.inventory || []).filter((i) => i.status === 'active' && i.quantity > 0);
  if (!active.length) return 0;
  let weighted = 0;
  let total = 0;
  for (const item of active) {
    const weight = Math.sqrt(Math.max(1, item.quantity));
    weighted += item.readiness * weight;
    total += weight;
  }
  return round(weighted / Math.max(0.001, total), 1);
}

export function getMilitaryOverview(world, countryOrId) {
  const country = resolveCountry(world, countryOrId);
  if (!country) return null;
  const mil = ensureMilitaryState(world, country);
  const profile = getCountryProfile(country);
  const ownIso = countryIso3(country);
  const activeItems = mil.inventory.filter((i) => i.status === 'active' && i.quantity > 0);
  const readiness = getForceReadiness(mil);
  const byCategory = MILITARY_CATEGORIES.map((category) => {
    const items = activeItems.filter((i) => i.categoryId === category.id);
    const quantity = items.reduce((s, i) => s + i.quantity, 0);
    let weighted = 0;
    let total = 0;
    for (const item of items) { const w = Math.sqrt(Math.max(1, item.quantity)); weighted += item.readiness * w; total += w; }
    const valueUsd = items.reduce((s, i) => s + i.quantity * i.unitCostUsdM * 1e6, 0);
    const maintenancePerYearUsd = items.reduce((s, i) => s + i.quantity * i.unitCostUsdM * 1e6 * i.maintenanceRate, 0);
    return {
      ...category,
      quantity: Math.round(quantity),
      items: items.length,
      readiness: total > 0 ? round(weighted / total, 1) : null,
      valueUsd: Math.round(valueUsd),
      maintenancePerYearUsd: Math.round(maintenancePerYearUsd),
      confidence: items.some((i) => i.confidence === 'confirmed-platform') ? 'mixed' : items.some((i) => i.confidence === 'estimated-platform') ? 'estimated-platform' : items.some((i) => i.confidence === 'delivered-programme') ? 'delivered-programme' : 'estimated-model'
    };
  });
  const branchSummaries = MILITARY_BRANCHES.map((branch) => {
    const items = activeItems.filter((i) => branch.categories.includes(i.categoryId));
    const quantity = items.reduce((s, i) => s + i.quantity, 0);
    const weighted = items.reduce((s, i) => s + i.readiness * Math.sqrt(Math.max(1, i.quantity)), 0);
    const weights = items.reduce((s, i) => s + Math.sqrt(Math.max(1, i.quantity)), 0);
    return { id: branch.id, label: branch.label, quantity: Math.round(quantity), lines: items.length, readiness: weights > 0 ? round(weighted / weights, 1) : null };
  });
  const suppliers = DEFENSE_EXPORTERS.map((iso) => ({ iso3: iso, name: Object.values(world.countries || {}).find((c) => countryIso3(c) === iso)?.identity?.name || iso, domestic: iso === ownIso }));
  const inventoryValueUsd = Math.round(activeItems.reduce((s, i) => s + i.quantity * i.unitCostUsdM * 1e6, 0));
  const maintenancePerYearUsd = Math.round(activeItems.reduce((s, i) => s + i.quantity * i.unitCostUsdM * 1e6 * i.maintenanceRate, 0));
  return {
    countryId: String(country.id),
    iso3: ownIso,
    inventory: mil.inventory.map((item) => ({ ...item, ageYears: Math.max(0, (Number(currentMonth(world).slice(0, 4)) || 2025) - (item.acquisitionYear || 2000)) })),
    activeItems,
    byCategory,
    branches: branchSummaries,
    readiness,
    readinessLabel: readiness >= 75 ? 'High' : readiness >= 60 ? 'Moderate' : readiness >= 45 ? 'Strained' : 'Low',
    supportCoveragePct: getSupportCoveragePct(country),
    inventoryValueUsd,
    maintenancePerYearUsd,
    maintenanceBurdenPctGdp: profile.gdp > 0 ? round(maintenancePerYearUsd / profile.gdp * 100, 2) : 0,
    inventoryBasis: mil.inventoryBasis,
    inventorySourceNote: mil.inventorySourceNote || INVENTORY_SOURCE_NOTE,
    confirmedPlatformLines: mil.inventory.filter((i) => i.confidence === 'confirmed-platform').length,
    estimatedPlatformLines: mil.inventory.filter((i) => i.confidence === 'estimated-platform').length,
    modeledEstimateLines: mil.inventory.filter((i) => i.confidence === 'estimated-model').length,
    deliveredProgrammeLines: mil.inventory.filter((i) => i.confidence === 'delivered-programme').length,
    procurement: mil.procurement,
    activeProcurementCount: mil.procurement.filter((o) => o.status === 'active').length,
    procurementCatalog: MILITARY_CATEGORIES.map((c) => ({
      ...c, leadMonths: PROCUREMENT_LEAD_MONTHS[c.id] || 9,
      description: `Abstract ${c.label.toLowerCase()} acquisition category. Unit cost used only for strategic planning; no specifications or operational data.`
    })),
    suppliers,
    supportContracts: mil.supportContracts,
    supportScopes: SUPPORT_CONTRACT_SCOPES.map((s) => ({
      ...s, estimatedMonthlyUsd: Math.round(Math.max(250000, (Math.max(1, profile.gdp) * s.costShareGdp) / 12))
    })),
    agreements: mil.agreements,
    cooperationTypes: DEFENSE_COOPERATION_TYPES.map((t) => ({ ...t, estimatedCostUsd: Math.round(clamp(Math.max(0, profile.gdp) * t.costShareGdp, 1e6, Math.max(1e6, profile.gdp * 0.01))) })),
    defenseIndustry: mil.defenseIndustry,
    history: mil.history.slice(0, 16),
    lastUpdatedMonth: mil.lastUpdatedMonth,
    note: 'Readiness, maintenance burden and industry indicators are strategic abstractions. Inventory lines with "modeled" in the confidence label are estimates, not confirmed counts or capabilities.'
  };
}

export function formatUsdShort(value) {
  const n = Math.abs(Number(value) || 0);
  if (n >= 1e12) return `$${round(n / 1e12, 2)}T`;
  if (n >= 1e9) return `$${round(n / 1e9, 2)}B`;
  if (n >= 1e6) return `$${round(n / 1e6, 1)}M`;
  if (n >= 1e3) return `$${round(n / 1e3, 1)}K`;
  return `$${round(n, 0)}`;
}
