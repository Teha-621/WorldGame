import { updateFiscalPolicy, updateMinistryShare } from './economy.js?v=15';
import { enactPoliticalReform } from './politics.js?v=19';
import { setSecurityPolicy } from './security.js?v=15';
import { establishEmbassy, holdInternationalSummit, proposeDiplomaticAgreement, sendForeignAid } from './diplomacy.js?v=14';
import { planNationalSecurityAI } from './national-security.js?v=1';
import { planDevelopmentAI, planInternationalProjectAI } from './development.js?v=3';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const pairKey = (a, b) => [String(a), String(b)].sort().join(':');

function decide(country, month, action, reason, detail = {}) {
  const entry = { month, action, reason, ...detail };
  country.ai.decisions.push(entry);
  if (country.ai.decisions.length > 36) country.ai.decisions.splice(0, country.ai.decisions.length - 36);
  country.ai.lastAction = action;
  return entry;
}

function manageDomesticPolicy(world, country, month) {
  const { economy, population, government, diplomacy } = country;
  if (country.security?.threatLevel >= 20 && country.security.policy !== 'defensive') {
    setSecurityPolicy(country, 'defensive');
    decide(country, month, 'adopt defensive security posture', 'Elevated event or conflict threat increases territorial-defense priority.', { threatLevel: country.security.threatLevel });
  } else if ((country.security?.threatLevel || 0) < 5 && country.security?.conflictStatus === 'peace' && country.security.policy === 'defensive') {
    setSecurityPolicy(country, 'balanced');
    decide(country, month, 'return to balanced security posture', 'The elevated threat has passed and no conflict remains active.');
  }
  const fiscal = economy.fiscal;
  const hasFiscalBaseline = [economy.gdp, fiscal.taxRevenueSharePct, fiscal.expenditureSharePct].every(Number.isFinite);
  if (hasFiscalBaseline) {
    const recession = Number.isFinite(economy.growth) && economy.growth < 0;
    const unemploymentStress = Number.isFinite(economy.unemployment) && economy.unemployment > 10;
    const debtStress = Number.isFinite(fiscal.publicDebtSharePct) && fiscal.publicDebtSharePct > 100;
    if (recession || unemploymentStress) {
      updateFiscalPolicy(country, 'spendingMultiplier', fiscal.spendingMultiplier + 0.02);
      updateFiscalPolicy(country, 'taxMultiplier', fiscal.taxMultiplier - 0.01);
      decide(country, month, 'counter-cyclical budget', recession ? 'Observed growth is below zero.' : 'Observed unemployment is above 10%.', { spendingMultiplier: fiscal.spendingMultiplier, taxMultiplier: fiscal.taxMultiplier });
    } else if (debtStress && fiscal.monthlyBalance < 0) {
      updateFiscalPolicy(country, 'spendingMultiplier', fiscal.spendingMultiplier - 0.01);
      updateFiscalPolicy(country, 'taxMultiplier', fiscal.taxMultiplier + 0.01);
      decide(country, month, 'debt stabilization budget', 'Observed debt exceeds GDP and the modeled budget is in deficit.', { spendingMultiplier: fiscal.spendingMultiplier, taxMultiplier: fiscal.taxMultiplier });
    }
    const olderShare = population.ageDistribution?.olderPct;
    const priority = unemploymentStress ? 'welfare' : olderShare > 20 ? 'healthcare' : 'infrastructure';
    const direction = priority === 'welfare' ? 0.20 : priority === 'healthcare' ? 0.16 : 0.17;
    const currentShare = fiscal.ministryShares[priority];
    if (Number.isFinite(currentShare) && Math.abs(currentShare - direction) > 0.005) {
      updateMinistryShare(country, priority, currentShare + clamp(direction - currentShare, -0.01, 0.01));
      decide(country, month, `prioritize ${priority}`, unemploymentStress ? 'Labor-market stress raises household support priority.' : priority === 'healthcare' ? 'An older population raises modeled health-service demand.' : 'A positive economic outlook favors productive infrastructure investment.', { ministryShare: fiscal.ministryShares[priority] });
    }
  }

  if (Number.isFinite(population.workforce) && Number.isFinite(population.total) && population.total > 0) {
    const workforceShare = population.workforce / population.total;
    const target = workforceShare < 0.42 ? 25 : workforceShare > 0.55 ? -15 : 0;
    if (Math.abs(target - population.migrationPolicyPct) >= 5) {
      population.migrationPolicyPct = clamp(population.migrationPolicyPct + clamp(target - population.migrationPolicyPct, -5, 5), -100, 100);
      decide(country, month, 'adjust migration policy', 'Policy responds to the observed labor-force share of population.', { migrationPolicyPct: population.migrationPolicyPct });
    }
  }
  if (Number.isFinite(population.growth) && Number.isFinite(population.birthRatePer1000) && population.growth < 0 && population.familyPolicyPct < 100) {
    population.familyPolicyPct = clamp(population.familyPolicyPct + 5, -100, 100);
    decide(country, month, 'expand family support', 'A measured population decline raises the scenario priority for family support.', { familyPolicyPct: population.familyPolicyPct });
  }

  if (month.slice(-2) === '01') {
    if (Number.isFinite(government.integrity) && government.integrity < 0 && government.reformOutcomes.antiCorruption < 100) {
      const reform = enactPoliticalReform(country, 'antiCorruption');
      decide(country, month, 'anti-corruption reform', 'The sourced governance estimate indicates weak corruption control.', reform);
    } else if (Number.isFinite(government.stability) && government.stability < 30 && ['Electoral autocracy', 'Closed autocracy'].includes(government.regimeClassification) && government.reformOutcomes.democraticOpening < 100) {
      const reform = enactPoliticalReform(country, 'democraticOpening');
      decide(country, month, 'democratic opening', 'Low modeled stability increases the incentive to broaden political participation.', reform);
    } else if (Number.isFinite(economy.unemployment) && economy.unemployment > 12 && government.reformOutcomes.laborRights < 100) {
      const reform = enactPoliticalReform(country, 'laborRights');
      decide(country, month, 'labor rights reform', 'High observed unemployment raises labor-policy pressure.', reform);
    }
  }

  // Use recent diplomatic memory to direct limited aid toward a trusted partner in crisis.
  if (Number.isFinite(fiscal.monthlyRevenue) && fiscal.monthlyRevenue > 0 && fiscal.monthlyBalance > 0) {
    const aidTarget = Object.values(country.diplomacy.relations).map((relation, index) => ({ relation, id: Object.keys(country.diplomacy.relations)[index], target: null }))
      .map((item) => ({ ...item, target: world.countries[item.id] }))
      .filter((item) => item.target && item.relation >= 35 && Number.isFinite(item.target.economy.growth) && item.target.economy.growth < -3 && !diplomacy.memory.some((memory) => memory.otherId === item.id && memory.type === 'ai-aid-sent' && memory.month >= month))
      .sort((a, b) => b.relation - a.relation || String(a.id).localeCompare(String(b.id)))[0];
    if (aidTarget) {
      const amountUsd = Math.min(fiscal.monthlyRevenue * 0.1, 25_000_000);
      const result = sendForeignAid(world, country.id, aidTarget.id, amountUsd, month);
      if (result.accepted) {
        country.diplomacy.memory.push({ type: 'ai-aid-sent', otherId: aidTarget.id, month, amountUsd });
        decide(country, month, 'provide crisis aid', 'A trusted partner is in recession and the national budget has a surplus.', { targetId: aidTarget.id, amountUsd });
      }
    }
  }
}

function manageForeignPolicy(world, country, month, diplomacyCache) {
  if (country.ai.lastDiplomacyMonth === month) return;
  const candidates = Object.values(world.countries).filter((other) => other.id !== country.id).map((other) => {
    const relation = country.diplomacy.relations[other.id] ?? 0;
    const sharedInterests = country.diplomacy.interests.filter((interest) => other.diplomacy.interests.includes(interest)).length;
    const key = pairKey(country.id, other.id);
    const hasEmbassy = diplomacyCache.embassyKeys.has(key);
    const active = diplomacyCache.activeAgreements.get(key) || new Set();
    const recentRejection = (type) => world.diplomacy.history.some((entry) => entry.type === 'agreement-rejected' && entry.fromId === country.id && entry.toId === other.id && entry.agreementType === type && entry.month >= month.slice(0, 4) + '-01');
    let action = null;
    if (relation <= -20 && !active.has('peace')) action = ['peace', 'negotiate peace'];
    else if (!hasEmbassy && relation >= -10) action = ['embassy', 'open embassy'];
    else if (hasEmbassy && relation >= 20 && !active.has('trade') && !recentRejection('trade')) action = ['trade', 'propose trade agreement'];
    else if (hasEmbassy && relation >= 38 && !active.has('non-aggression') && !recentRejection('non-aggression')) action = ['non-aggression', 'propose non-aggression pact'];
    else if (hasEmbassy && relation >= 62 && !active.has('alliance') && !recentRejection('alliance')) action = ['alliance', 'propose alliance'];
    else if (relation >= 50 && relation < 62 && !active.has('alliance') && !recentRejection('alliance')) action = ['alliance', 'propose alliance (high compatibility)'];
    else if (relation >= 40 && relation < 50 && !active.has('non-aggression') && !recentRejection('non-aggression')) action = ['non-aggression', 'propose non-aggression pact (economic compatibility)'];
    else if (hasEmbassy && relation > -55 && relation < 20 && !(world.diplomacy.history.some((entry) => entry.type === 'summit-held' && entry.fromId === country.id && entry.toId === other.id && entry.month >= month.slice(0, 4) + '-01'))) action = ['summit', 'hold bilateral summit'];
    const isEconomicPartner = (c1, c2) => {
    const e1 = c1.economy.gdp, e2 = c2.economy.gdp;
    if (!e1 || !e2) return false;
    const ratio = e1 / e2;
    return ratio > 0.1 && ratio < 10;
  };
  const isStrategicAlly = (c1, c2) => {
    const sameContinent = (c1.continent || c1.region || '').toLowerCase() === (c2.continent || c2.region || '').toLowerCase() && c1.continent;
    const complementarity = (c1.economy?.sectorShares?.energy ? 0 : 1) !== (c2.economy?.sectorShares?.energy ? 0 : 1);
    const growthAlignment = c1.economy?.growth && c2.economy?.growth &&
      ((c1.economy.growth > 0) === (c2.economy.growth > 0));
    return sameContinent || complementarity || growthAlignment;
  };
  const allianceBonus = (other.diplomacy.interests.some((i) => ['economic', 'technological', 'cultural'].includes(i)) &&
    country.diplomacy.interests.some((i) => ['economic', 'technological', 'cultural'].includes(i))) ? 8 : 0;
  return { other, relation, sharedInterests, action, score: relation + sharedInterests * 4 + (hasEmbassy ? 6 : 0) + (other.diplomacy.memory.some((memory) => memory.otherId === country.id && ['aid-received', 'agreement-signed'].includes(memory.type)) ? 5 : 0) + allianceBonus };
  }).filter((candidate) => candidate.action).sort((a, b) => b.score - a.score || String(a.other.id).localeCompare(String(b.other.id)));
  const candidate = candidates[0];
  if (!candidate) return;
  const [action, label] = candidate.action;
  let result;
  if (action === 'embassy') result = establishEmbassy(world, country.id, candidate.other.id, month);
  else if (action === 'summit') result = holdInternationalSummit(world, country.id, candidate.other.id, month);
  else result = proposeDiplomaticAgreement(world, country.id, candidate.other.id, action, month);
  if (result.accepted && action === 'embassy') diplomacyCache.embassyKeys.add(pairKey(country.id, candidate.other.id));
  if (result.accepted && ['peace', 'trade', 'non-aggression', 'alliance'].includes(action)) {
    const key = pairKey(country.id, candidate.other.id);
    if (!diplomacyCache.activeAgreements.has(key)) diplomacyCache.activeAgreements.set(key, new Set());
    diplomacyCache.activeAgreements.get(key).add(action);
  }
  country.ai.lastDiplomacyMonth = month;
  decide(country, month, label, 'Selected from national interests, bilateral relations, and recent interaction memory.', { targetId: candidate.other.id, accepted: !!result.accepted });
}

export function advanceWorldAIMonth(world, simulationMonth) {
  const updates = [];
  const diplomacyCache = {
    embassyKeys: new Set(world.diplomacy.embassies.map((item) => item.key)),
    activeAgreements: new Map()
  };
  for (const agreement of world.diplomacy.agreements) {
    if (agreement.status !== 'active') continue;
    if (!diplomacyCache.activeAgreements.has(agreement.key)) diplomacyCache.activeAgreements.set(agreement.key, new Set());
    diplomacyCache.activeAgreements.get(agreement.key).add(agreement.type);
  }
  for (const country of Object.values(world.countries).sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
    country.ai ||= { enabled: true, lastDecisionMonth: null, lastAction: 'Monitoring national conditions', decisions: [], lastDiplomacyMonth: null };
    country.ai.decisions ||= [];
    if (!country.ai.enabled || country.ai.lastDecisionMonth === simulationMonth) continue;
    manageDomesticPolicy(world, country, simulationMonth);
    manageForeignPolicy(world, country, simulationMonth, diplomacyCache);
    for (const securityAction of planNationalSecurityAI(world, country, simulationMonth)) {
      decide(country, simulationMonth, securityAction.action, securityAction.reason, securityAction.detail || {});
    }
    const developmentAction = planDevelopmentAI(world, country, simulationMonth);
    if (developmentAction) decide(country, simulationMonth, developmentAction.action, developmentAction.reason, developmentAction.detail || {});
    const internationalAction = planInternationalProjectAI(world, country, simulationMonth);
    if (internationalAction) decide(country, simulationMonth, internationalAction.action, internationalAction.reason, internationalAction.detail || {});
    country.ai.lastDecisionMonth = simulationMonth;
    updates.push({ countryId: country.id, decisions: country.ai.decisions.length });
  }
  return updates;
}

export function advanceWorldAIRange(world, previousDate, currentDate) {
  const date = new Date(`${previousDate}T00:00:00.000Z`);
  const stop = new Date(`${currentDate}T00:00:00.000Z`);
  const updates = [];
  while (date < stop) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDate() === 1) updates.push(...advanceWorldAIMonth(world, date.toISOString().slice(0, 7)));
  }
  return updates;
}
