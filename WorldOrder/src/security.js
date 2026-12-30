import { calculateMonthlyBudget } from './economy.js?v=15';
import { setDiplomaticRelation } from './diplomacy.js?v=14';
import { chargeTreasury } from './economy.js?v=15';
import { addSubjugatedCountry } from './game-rules.js?v=1';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const pairKey = (a, b) => [String(a), String(b)].sort().join(':');
function hash32(input) {
  let hash = 2166136261;
  for (const char of String(input)) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  return hash >>> 0;
}

export const SECURITY_POLICIES = Object.freeze([
  ['balanced', 'Balanced posture'], ['deterrence', 'Deterrence'], ['defensive', 'Territorial defense'], ['cooperative', 'Cooperative security']
]);

export function setSecurityPolicy(country, policy) {
  if (!SECURITY_POLICIES.some(([id]) => id === policy)) throw new TypeError('Unknown national-security policy');
  country.security.policy = policy;
  return policy;
}

function addSecurityEvent(world, type, conflict, month) {
  const event = { id: `sec-${world.eventState.nextId++}`, type, name: type === 'armed-conflict' ? 'Armed conflict' : 'Conflict resolution', source: 'simulation model', month, status: type === 'armed-conflict' ? 'active' : 'resolved', conflictId: conflict.id, countryIds: [...conflict.countryIds], severity: conflict.escalationPct };
  world.events.push(event);
  return event;
}

export function openConflict(world, actorId, targetId, month) {
  const actor = world.countries[actorId];
  const target = world.countries[targetId];
  if (!actor || !target || actorId === targetId) throw new Error('Choose a valid counterpart country');
  const key = pairKey(actorId, targetId);
  if ((actor.diplomacy.relations[targetId] ?? 0) > -40) return { accepted: false, reason: 'Relations must be at or below -40 before a conflict can begin.' };
  if (world.conflicts.some((conflict) => conflict.key === key && conflict.status === 'active')) return { accepted: false, reason: 'A conflict is already active between these countries.' };
  const blockedByPact = world.diplomacy.agreements.some((agreement) => agreement.key === key && agreement.status === 'active' && ['alliance', 'non-aggression'].includes(agreement.type));
  if (blockedByPact) return { accepted: false, reason: 'An active security agreement must be withdrawn before conflict can begin.' };
  const conflict = { id: `conflict-${world.conflicts.length + 1}`, key, countryIds: [String(actorId), String(targetId)], startedMonth: month, endedMonth: null, status: 'active', escalationPct: 20, resolutionProgress: 0, outcome: null };
  world.conflicts.push(conflict);
  for (const country of [actor, target]) {
    country.security.conflictIds.push(conflict.id);
    country.security.conflictStatus = 'active conflict';
    country.security.readiness = clamp(country.security.readiness + 5, 0, 100);
    country.security.territorialControlPct = clamp(country.security.territorialControlPct - 0.25, 0, 100);
  }
  setDiplomaticRelation(world, actorId, targetId, (actor.diplomacy.relations[targetId] ?? 0) - 10);
  addSecurityEvent(world, 'armed-conflict', conflict, month);
  return { accepted: true, conflict };
}

export function deescalateConflict(world, countryId, counterpartId, month) {
  const conflict = world.conflicts.find((item) => item.key === pairKey(countryId, counterpartId) && item.status === 'active');
  if (!conflict) return { accepted: false, reason: 'There is no active bilateral conflict to de-escalate.' };
  conflict.escalationPct = clamp(conflict.escalationPct - 18, 0, 100);
  conflict.resolutionProgress = clamp(conflict.resolutionProgress + 25, 0, 100);
  const relation = world.countries[countryId].diplomacy.relations[counterpartId] ?? 0;
  setDiplomaticRelation(world, countryId, counterpartId, relation + 12);
  if (conflict.resolutionProgress >= 100 || conflict.escalationPct <= 0) return resolveConflict(world, conflict.id, month);
  return { accepted: true, conflict, reason: 'Diplomatic channels lowered the conflict escalation level.' };
}

export function launchMilitaryOperation(world, actorId, targetId, month) {
  const actor = world.countries[actorId];
  const target = world.countries[targetId];
  const key = pairKey(actorId, targetId);
  const conflict = world.conflicts.find((item) => item.key === key && item.status === 'active');
  if (!actor || !target || !conflict) return { accepted: false, reason: 'An active conflict is required before launching an operation.' };
  if (world.mission?.playerCountryId !== actorId) return { accepted: false, reason: 'Military operations can only be issued for your selected country.' };
  const budget = calculateMonthlyBudget(actor);
  if (!budget || !Number.isFinite(actor.economy.gdp)) return { accepted: false, reason: 'A fiscal baseline is required to fund the operation.' };
  const cost = Math.max(0, budget.ministries.defense * 3);
  const readinessDifference = actor.security.readiness - target.security.readiness;
  const infrastructureDifference = actor.security.defenseInfrastructure - target.security.defenseInfrastructure;
  const successChance = clamp(50 + readinessDifference * 0.35 + infrastructureDifference * 0.15, 10, 90);
  conflict.operations = (conflict.operations || 0) + 1;
  const roll = hash32(`${conflict.id}|${month}|${conflict.operations}|${actorId}`) % 100;
  chargeTreasury(actor, cost);
  conflict.lastOperationMonth = month;
  conflict.lastOperationResult = roll < successChance ? 'success' : 'repelled';
  if (roll < successChance) {
    conflict.status = 'resolved';
    conflict.endedMonth = month;
    conflict.outcome = 'capitulation';
    for (const event of world.events) if (event.conflictId === conflict.id && event.status === 'active') { event.status = 'ended'; event.endedMonth = month; }
    world.ownership[targetId] = actorId;
    addSubjugatedCountry(world, targetId);
    target.security.readiness = clamp(target.security.readiness - 30, 0, 100);
    target.economy.eventGrowthImpulsePct -= 1.2;
    target.government.stability = clamp((target.government.stability ?? 50) - 8, 0, 100);
    actor.security.readiness = clamp(actor.security.readiness - 8, 0, 100);
    for (const id of conflict.countryIds) {
      const country = world.countries[id];
      country.security.conflictIds = country.security.conflictIds.filter((item) => item !== conflict.id);
      country.security.conflictStatus = country.security.conflictIds.length ? 'active conflict' : 'post-conflict recovery';
      country.security.recoveryProgress = 0;
    }
    setDiplomaticRelation(world, actorId, targetId, -85);
    addSecurityEvent(world, 'military-capitulation', conflict, month);
    return { accepted: true, success: true, chance: successChance, cost, conflict };
  }
  actor.security.readiness = clamp(actor.security.readiness - 12, 0, 100);
  target.security.readiness = clamp(target.security.readiness + 5, 0, 100);
  actor.economy.eventGrowthImpulsePct -= 0.25;
  actor.government.stability = clamp((actor.government.stability ?? 50) - 1, 0, 100);
  return { accepted: true, success: false, chance: successChance, cost, conflict };
}

export function resolveConflict(world, conflictId, month) {
  const conflict = world.conflicts.find((item) => item.id === conflictId && item.status === 'active');
  if (!conflict) return { accepted: false, reason: 'No active conflict was found.' };
  if (conflict.resolutionProgress < 50 && conflict.escalationPct > 10) return { accepted: false, reason: 'More de-escalation is required before a ceasefire can be finalized.' };
  conflict.status = 'resolved';
  conflict.endedMonth = month;
  conflict.outcome = 'negotiated ceasefire';
  for (const event of world.events) if (event.conflictId === conflict.id && event.status === 'active') { event.status = 'ended'; event.endedMonth = month; }
  for (const id of conflict.countryIds) {
    const country = world.countries[id];
    country.security.conflictIds = country.security.conflictIds.filter((item) => item !== conflict.id);
    country.security.conflictStatus = country.security.conflictIds.length ? 'active conflict' : 'post-conflict recovery';
    country.security.recoveryProgress = 0;
  }
  addSecurityEvent(world, 'conflict-resolved', conflict, month);
  return { accepted: true, conflict };
}

export function advanceWorldSecurityMonth(world, simulationMonth) {
  const updates = [];
  for (const country of Object.values(world.countries)) {
    const security = country.security;
    const budget = calculateMonthlyBudget(country);
    security.securityBudgetMonthly = budget?.ministries.defense ?? null;
    security.threatLevel = clamp((security.eventThreat || 0) + security.conflictIds.reduce((sum, id) => sum + (world.conflicts.find((item) => item.id === id)?.escalationPct || 0) * 0.35, 0, 100), 0, 100);
    const annualDefenseShare = budget && Number.isFinite(country.economy.gdp) && country.economy.gdp > 0 ? budget.ministries.defense * 12 / country.economy.gdp * 100 : null;
    const posture = { balanced: 0, deterrence: 0.12, defensive: 0.08, cooperative: -0.02 }[security.policy] ?? 0;
    const defenseEffect = Number.isFinite(annualDefenseShare) ? clamp((annualDefenseShare - 2) * 0.08, -0.2, 0.2) : 0;
    security.readiness = clamp(security.readiness + defenseEffect + posture + (security.conflictIds.length ? 0.08 : 0) - (security.eventThreat || 0) * 0.002, 0, 100);
    if (Number.isFinite(country.economy.gdp) && country.economy.gdp > 0 && Number.isFinite(security.securityBudgetMonthly)) {
      security.defenseInfrastructure = clamp(security.defenseInfrastructure + security.securityBudgetMonthly * 12 / country.economy.gdp * 0.025, 0, 100);
    }
    if (!security.conflictIds.length && security.territorialControlPct < 100) {
      security.territorialControlPct = clamp(security.territorialControlPct + 0.5, 0, 100);
      security.recoveryProgress = clamp(security.recoveryProgress + 10, 0, 100);
      if (security.territorialControlPct >= 100) security.conflictStatus = 'peace';
    }
    security.lastUpdatedMonth = simulationMonth;
    updates.push({ countryId: country.id, readiness: security.readiness, securityBudgetMonthly: security.securityBudgetMonthly });
  }
  for (const conflict of world.conflicts.filter((item) => item.status === 'active')) {
    const [a, b] = conflict.countryIds.map((id) => world.countries[id]);
    const relation = a?.diplomacy.relations[b?.id] ?? 0;
    const cooperative = a?.security.policy === 'cooperative' || b?.security.policy === 'cooperative';
    conflict.escalationPct = clamp(conflict.escalationPct + (cooperative ? 0.5 : 1.5) + Math.max(0, -relation - 40) * 0.015, 0, 100);
    for (const country of [a, b]) if (country) country.security.territorialControlPct = clamp(country.security.territorialControlPct - 0.25, 0, 100);
  }
  return updates;
}

export function advanceWorldSecurityRange(world, previousDate, currentDate) {
  const date = new Date(`${previousDate}T00:00:00.000Z`);
  const stop = new Date(`${currentDate}T00:00:00.000Z`);
  const updates = [];
  while (date < stop) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDate() === 1) updates.push(...advanceWorldSecurityMonth(world, date.toISOString().slice(0, 7)));
  }
  return updates;
}
