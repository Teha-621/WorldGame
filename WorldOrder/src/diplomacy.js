import { getPairRelationshipBaseline, getPairRelationship, pairRelationshipKey, ensureRelationshipState, RELATIONSHIP_DIMENSIONS, BASELINE_AS_OF, iso3ForCountry, relationScalar, applyBaselineRelationships, organizationMembershipFor } from './world-baseline.js?v=2';

export const AGREEMENT_TYPES = Object.freeze([
  ['trade', 'Trade agreement', 20],
  ['economic-partnership', 'Economic partnership', 30],
  ['non-aggression', 'Non-aggression pact', 38],
  ['alliance', 'Alliance', 62],
  ['peace', 'Peace agreement', -101],
  ['infrastructure', 'Infrastructure agreement', 25]
]);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const pairKey = (a, b) => [String(a), String(b)].sort().join(':');

export function createDiplomacyState() {
  return { agreements: [], agreementNegotiations: [], embassies: [], sanctions: [], aidTransfers: [], organizations: [], relationships: {}, history: [], nextRecordId: 1, nextAgreementNegotiationId: 1 };
}

export function initializeDiplomacy(countryModels) {
  for (const country of countryModels) {
    country.diplomacy ||= {};
    country.diplomacy.relations ||= {};
    country.diplomacy.alliances ||= [];
    country.diplomacy.agreements ||= [];
    country.diplomacy.reputation ??= 50;
    country.diplomacy.interests ||= ['economic stability', 'sovereignty', 'development'];
    country.diplomacy.memory ||= [];
    country.diplomacy.relationDimensions ||= {};
    country.diplomacy.recognition ||= {};
    for (const other of countryModels) {
      if (other.id !== country.id) country.diplomacy.relations[other.id] ??= 0;
    }
  }
}

function record(world, type, fromId, toId, month, detail = {}) {
  const entry = { id: `dip-${world.diplomacy.nextRecordId++}`, type, fromId, toId, month, ...detail };
  world.diplomacy.history.push(entry);
  if (world.diplomacy.history.length > 200) world.diplomacy.history.splice(0, world.diplomacy.history.length - 200);
  if (toId && world.countries[toId]) {
    const memory = world.countries[toId].diplomacy.memory;
    memory.push({ type, otherId: fromId, month, ...detail });
    if (memory.length > 30) memory.splice(0, memory.length - 30);
  }
  return entry;
}

export function setDiplomaticRelation(world, countryId, otherId, value) {
  if (countryId === otherId || !world.countries[countryId] || !world.countries[otherId] || !Number.isFinite(value)) throw new Error('Invalid diplomatic counterpart');
  const relation = clamp(value, -100, 100);
  const a = world.countries[countryId];
  const b = world.countries[otherId];
  a.diplomacy.relations[otherId] = relation;
  b.diplomacy.relations[countryId] = relation;
  const key = pairRelationshipKey(countryId, otherId);
  ensureRelationshipState(world);
  let rel = world.diplomacy.relationships?.[key];
  if (!rel) {
    const base = world.baseline?.applied ? getPairRelationshipBaseline(iso3ForCountry(a), iso3ForCountry(b)) : null;
    if (base && Math.abs((base.scalar ?? 0) - relation) > 0.01) {
      rel = { pair: [String(countryId), String(otherId)], ...base, baseline: { ...base.baseline, scalarAnchor: base.scalar ?? relation, applied: true }, lastUpdatedMonth: world.clock?.date?.slice(0, 7) || BASELINE_AS_OF.slice(0, 7), revision: 0 };
      world.diplomacy.relationships[key] = rel;
    }
  }
  if (rel) {
    const oldScalar = Number(rel.scalar) || 0;
    const delta = relation - oldScalar;
    rel.scalar = relation;
    if (rel.dimensions) {
      const blend = { political: 0.45, economic: 0.2, security: 0.2, publicPosition: 0.1, treatyCommitments: 0.05 };
      for (const dim of RELATIONSHIP_DIMENSIONS) rel.dimensions[dim] = clamp((Number(rel.dimensions[dim]) || 0) + delta * (blend[dim] || 0.2), -100, 100);
      a.diplomacy.relationDimensions ||= {};
      b.diplomacy.relationDimensions ||= {};
      a.diplomacy.relationDimensions[otherId] = { ...rel.dimensions };
      b.diplomacy.relationDimensions[countryId] = { ...rel.dimensions };
    }
    rel.revision = (rel.revision || 0) + 1;
    rel.lastUpdatedMonth = world.clock?.date?.slice(0, 7) || rel.lastUpdatedMonth || null;
  }
  return relation;
}

export function establishEmbassy(world, countryId, otherId, month) {
  if (countryId === otherId || !world.countries[countryId] || !world.countries[otherId]) throw new Error('Choose another country');
  const key = pairKey(countryId, otherId);
  let embassy = world.diplomacy.embassies.find((item) => item.key === key);
  if (embassy) return { accepted: false, reason: 'An embassy is already open between these countries.' };
  embassy = { key, countryIds: [String(countryId), String(otherId)], establishedMonth: month, level: 1 };
  world.diplomacy.embassies.push(embassy);
  world.countries[countryId].diplomacy.reputation = clamp((world.countries[countryId].diplomacy.reputation ?? 50) + 1, 0, 100);
  world.countries[otherId].diplomacy.reputation = clamp((world.countries[otherId].diplomacy.reputation ?? 50) + 1, 0, 100);
  setDiplomaticRelation(world, countryId, otherId, world.countries[countryId].diplomacy.relations[otherId] + 8);
  record(world, 'embassy-opened', countryId, otherId, month);
  record(world, 'embassy-opened', otherId, countryId, month);
  adjustRelationship(world, countryId, otherId, { political: 2, economic: 2, publicPosition: 2 }, month, 'Embassy opened');
  return { accepted: true, embassy };
}

export function proposeDiplomaticAgreement(world, countryId, otherId, type, month) {
  const definition = AGREEMENT_TYPES.find((item) => item[0] === type);
  if (!definition || countryId === otherId || !world.countries[countryId] || !world.countries[otherId]) throw new Error('Invalid agreement proposal');
  const [id, name, threshold] = definition;
  const relation = world.countries[otherId].diplomacy.relations[countryId] ?? 0;
  const priorTrust = world.countries[otherId].diplomacy.memory.filter((item) => item.otherId === countryId && ['aid-received', 'summit-held', 'agreement-signed'].includes(item.type)).length;
  const existing = world.diplomacy.agreements.find((item) => item.key === pairKey(countryId, otherId) && item.type === id && item.status === 'active');
  if (existing) return { accepted: false, reason: `${name} is already active.` };
  const score = relation + Math.min(priorTrust * 3, 12);
  // Peace agreements are negotiated only after relations become openly hostile.
  const accepted = id === 'peace' ? relation <= -20 : score >= threshold;
  const proposal = record(world, accepted ? 'agreement-signed' : 'agreement-rejected', countryId, otherId, month, { agreementType: id, score });
  if (!accepted) return { accepted: false, reason: id === 'peace' ? 'Relations are not hostile enough to open formal peace negotiations.' : `${name} declined; improve relations before proposing again.`, proposal };
  const agreement = { id: proposal.id, key: pairKey(countryId, otherId), countryIds: [String(countryId), String(otherId)], type: id, name, status: 'active', signedMonth: month, reviewMonth: null };
  world.diplomacy.agreements.push(agreement);
  world.countries[countryId].diplomacy.reputation = clamp((world.countries[countryId].diplomacy.reputation ?? 50) + 1, 0, 100);
  world.countries[otherId].diplomacy.reputation = clamp((world.countries[otherId].diplomacy.reputation ?? 50) + 1, 0, 100);
  setDiplomaticRelation(world, countryId, otherId, relation + 4);
  if (id === 'alliance') {
    for (const participant of agreement.countryIds) {
      const country = world.countries[participant];
      if (!country.diplomacy.alliances.includes(otherId === participant ? countryId : otherId)) country.diplomacy.alliances.push(otherId === participant ? countryId : otherId);
    }
  }
  adjustRelationship(world, countryId, otherId, { political: id === 'alliance' ? 8 : 5, economic: id === 'trade' || id === 'economic-partnership' ? 6 : 2, security: id === 'alliance' || id === 'non-aggression' ? 8 : 1, treatyCommitments: id === 'alliance' ? 14 : 8 }, month, `${name} signed`);
  const rel = world.diplomacy.relationships?.[pairKey(countryId, otherId)];
  if (rel) {
    rel.treaties ||= [];
    if (!rel.treaties.some((t) => t.name === name && t.status === 'active')) rel.treaties.push({ name, type: id, status: 'active', signedMonth: month, treatyId: agreement.id });
  }
  return { accepted: true, agreement };
}

export function holdInternationalSummit(world, hostId, inviteeId, month) {
  if (hostId === inviteeId || !world.countries[hostId] || !world.countries[inviteeId]) throw new Error('Choose a valid summit partner');
  const relation = world.countries[inviteeId].diplomacy.relations[hostId] ?? 0;
  if (relation < -55) return { accepted: false, reason: 'Relations are too strained for a bilateral summit.' };
  setDiplomaticRelation(world, hostId, inviteeId, relation + 3);
  world.countries[hostId].diplomacy.reputation = clamp((world.countries[hostId].diplomacy.reputation ?? 50) + 1, 0, 100);
  world.countries[inviteeId].diplomacy.reputation = clamp((world.countries[inviteeId].diplomacy.reputation ?? 50) + 1, 0, 100);
  const entry = record(world, 'summit-held', hostId, inviteeId, month);
  record(world, 'summit-held', inviteeId, hostId, month);
  return { accepted: true, entry };
}

export function sendForeignAid(world, donorId, recipientId, amountUsd, month) {
  if (donorId === recipientId || !world.countries[donorId] || !world.countries[recipientId] || !Number.isFinite(amountUsd) || amountUsd <= 0) throw new Error('Enter a positive aid amount and a valid recipient');
  const donor = world.countries[donorId];
  const budget = donor.economy.fiscal.monthlyRevenue;
  if (!Number.isFinite(budget) || amountUsd > budget * 12) return { accepted: false, reason: 'Aid is limited to one year of observed monthly government revenue.' };
  donor.diplomacy.aidGivenUsd = (donor.diplomacy.aidGivenUsd || 0) + amountUsd;
  world.countries[recipientId].diplomacy.aidReceivedUsd = (world.countries[recipientId].diplomacy.aidReceivedUsd || 0) + amountUsd;
  donor.economy.fiscal.cumulativeBalance -= amountUsd;
  if (donor.economy.fiscal.debtStock != null) donor.economy.fiscal.debtStock += amountUsd;
  const recipientFiscal = world.countries[recipientId].economy.fiscal;
  recipientFiscal.cumulativeBalance += amountUsd;
  if (recipientFiscal.debtStock != null) recipientFiscal.debtStock = Math.max(0, recipientFiscal.debtStock - amountUsd);
  world.diplomacy.aidTransfers.push({ donorId, recipientId, amountUsd, month });
  donor.diplomacy.reputation = clamp((donor.diplomacy.reputation ?? 50) + 2, 0, 100);
  setDiplomaticRelation(world, donorId, recipientId, donor.diplomacy.relations[recipientId] + Math.min(10, Math.log10(amountUsd + 1)));
  record(world, 'aid-received', donorId, recipientId, month, { amountUsd });
  return { accepted: true, amountUsd };
}

export function imposeSanctions(world, countryId, targetId, month) {
  if (countryId === targetId || !world.countries[countryId] || !world.countries[targetId]) throw new Error('Choose a valid sanctions target');
  const key = pairKey(countryId, targetId);
  if (world.diplomacy.sanctions.some((item) => item.key === key && item.status === 'active')) return { accepted: false, reason: 'Sanctions are already active between these countries.' };
  const sanctions = { key, countryIds: [String(countryId), String(targetId)], status: 'active', imposedMonth: month, tradeRestrictionPct: 20 };
  world.diplomacy.sanctions.push(sanctions);
  world.countries[countryId].diplomacy.reputation = clamp((world.countries[countryId].diplomacy.reputation ?? 50) - 2, 0, 100);
  const relation = world.countries[countryId].diplomacy.relations[targetId] ?? 0;
  setDiplomaticRelation(world, countryId, targetId, relation - 18);
  record(world, 'sanctions-imposed', countryId, targetId, month);
  adjustRelationship(world, countryId, targetId, { political: -10, economic: -14, security: -6, publicPosition: -8, treatyCommitments: -8 }, month, 'Sanctions imposed');
  return { accepted: true, sanctions };
}

export function liftSanctions(world, countryId, targetId, month) {
  const key = pairKey(countryId, targetId);
  const sanctions = world.diplomacy.sanctions.find((item) => item.key === key && item.status === 'active');
  if (!sanctions) return { accepted: false, reason: 'There are no active sanctions to lift.' };
  sanctions.status = 'lifted';
  sanctions.liftedMonth = month;
  world.countries[countryId].diplomacy.reputation = clamp((world.countries[countryId].diplomacy.reputation ?? 50) + 1, 0, 100);
  record(world, 'sanctions-lifted', countryId, targetId, month);
  adjustRelationship(world, countryId, targetId, { political: 3, economic: 4 }, month, 'Sanctions lifted');
  return { accepted: true, sanctions };
}

export function createInternationalOrganization(world, founderId, name, month) {
  const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
  if (!world.countries[founderId] || cleanName.length < 3 || cleanName.length > 48) return { accepted: false, reason: 'Enter an organization name between 3 and 48 characters.' };
  if (world.diplomacy.organizations.some((item) => item.name.toLocaleLowerCase() === cleanName.toLocaleLowerCase())) return { accepted: false, reason: 'An organization with that name already exists.' };
  const organization = { id: `org-${world.diplomacy.nextRecordId++}`, name: cleanName, founderId: String(founderId), memberIds: [String(founderId)], foundedMonth: month, invitations: [] };
  world.diplomacy.organizations.push(organization);
  record(world, 'organization-founded', founderId, null, month, { organizationId: organization.id, organizationName: cleanName });
  return { accepted: true, organization };
}

export function inviteOrganizationMember(world, organizationId, inviterId, inviteeId, month) {
  const organization = world.diplomacy.organizations.find((item) => item.id === organizationId);
  if (!organization || !organization.memberIds.includes(String(inviterId)) || inviterId === inviteeId || !world.countries[inviteeId]) return { accepted: false, reason: 'A member country and a valid invitee are required.' };
  if (organization.memberIds.includes(String(inviteeId))) return { accepted: false, reason: 'That country already belongs to this organization.' };
  const relation = world.countries[inviteeId].diplomacy.relations[inviterId] ?? 0;
  const accepted = relation >= 15;
  organization.invitations.push({ countryId: String(inviteeId), inviterId: String(inviterId), month, accepted });
  if (accepted) {
    organization.memberIds.push(String(inviteeId));
    setDiplomaticRelation(world, inviterId, inviteeId, relation + 2);
  }
  record(world, accepted ? 'organization-joined' : 'organization-invitation-declined', inviterId, inviteeId, month, { organizationId, organizationName: organization.name });
  return accepted ? { accepted: true, organization } : { accepted: false, reason: 'The country declined the invitation; relations must reach +15.' };
}

export function getSphereOfInfluence(world, countryId, limit = 5) {
  const source = world.countries[countryId];
  if (!source) return [];
  return Object.values(world.countries).filter((other) => other.id !== countryId).map((other) => {
    const relation = source.diplomacy.relations[other.id] ?? 0;
    const key = pairKey(countryId, other.id);
    const alliance = source.diplomacy.alliances.includes(other.id) ? 30 : 0;
    const partnerships = world.diplomacy.agreements.filter((item) => item.key === key && item.status === 'active').length * 8;
    const aid = world.diplomacy.aidTransfers.filter((item) => item.donorId === countryId && item.recipientId === other.id).reduce((sum, item) => sum + item.amountUsd, 0);
    const influence = clamp(relation * 0.45 + alliance + partnerships + Math.min(20, Math.log10(aid + 1) * 1.5), -45, 100);
    return { countryId: other.id, influence: Math.round(influence * 10) / 10 };
  }).filter((item) => item.influence > 0).sort((a, b) => b.influence - a.influence).slice(0, limit);
}


/* ------------------------------------------------------------------ */
/* Extended international agreement framework (Phase 4)                */
/* ------------------------------------------------------------------ */

export const AGREEMENT_CATALOG = Object.freeze([
  {
    id: 'trade', label: 'Trade partnership', category: 'economic', threshold: 20, durationMonths: 60,
    description: 'Mutual market access, tariff coordination and trade facilitation commitments.',
    objectives: ['Expand bilateral trade', 'Reduce barriers to goods and services'],
    obligations: ['Maintain agreed market access', 'Consult before raising new trade barriers'],
    conditions: ['Compliance with existing trade agreements'], approval: 'Government approval', ratification: 'Executive notification where required', financialPct: 0
  },
  {
    id: 'economic-partnership', label: 'Economic partnership', category: 'economic', threshold: 30, durationMonths: 60,
    description: 'Broader economic cooperation across investment, standards and industrial policy.',
    objectives: ['Deepen economic integration', 'Coordinate investment and regulatory policy'],
    obligations: ['Hold annual economic dialogue', 'Protect agreed investment treatment'],
    conditions: ['Stable macroeconomic framework'], approval: 'Cabinet approval', ratification: 'Parliamentary review where domestic law requires', financialPct: 0
  },
  {
    id: 'economic-cooperation', label: 'Economic cooperation agreement', category: 'economic', threshold: 28, durationMonths: 48,
    description: 'Cooperation on trade facilitation, investment promotion and economic development.',
    objectives: ['Increase bilateral investment', 'Coordinate economic development priorities'],
    obligations: ['Exchange economic data', 'Facilitate business and investment missions'],
    conditions: ['No active bilateral sanctions'], approval: 'Government approval', ratification: 'Executive approval', financialPct: 0
  },
  {
    id: 'political-cooperation', label: 'Political cooperation pact', category: 'political', threshold: 25, durationMonths: 48,
    description: 'Regular political consultations and coordination on shared regional priorities.',
    objectives: ['Institutionalise political dialogue', 'Coordinate positions in international forums'],
    obligations: ['Hold annual consultations', 'Notify before major policy shifts'],
    conditions: ['Respect for sovereign equality'], approval: 'Cabinet approval', ratification: 'Executive approval', financialPct: 0
  },
  {
    id: 'non-aggression', label: 'Non-aggression pact', category: 'security', threshold: 38, durationMonths: 60,
    description: 'Commitment not to use force or support hostile action against the other party.',
    objectives: ['Prevent armed confrontation', 'Establish crisis consultation channels'],
    obligations: ['Refrain from armed attack', 'Consult during military incidents'],
    conditions: ['No active armed conflict between the parties'], approval: 'Head of state and government approval', ratification: 'Parliamentary ratification where constitutionally required', financialPct: 0
  },
  {
    id: 'security-cooperation', label: 'Security cooperation agreement', category: 'security', threshold: 45, durationMonths: 48,
    description: 'Cooperation on security threats, information exchange and joint exercises.',
    objectives: ['Strengthen shared security capacity', 'Coordinate responses to common threats'],
    obligations: ['Share agreed threat assessments', 'Participate in joint exercises'],
    conditions: ['Respect for existing alliance commitments'], approval: 'Cabinet and security council approval', ratification: 'Executive approval', financialPct: 0.2
  },
  {
    id: 'alliance', label: 'Alliance treaty', category: 'security', threshold: 62, durationMonths: 60,
    description: 'Formal alliance with political and security coordination commitments.',
    objectives: ['Safeguard mutual security', 'Coordinate defense and foreign policy'],
    obligations: ['Consult in crises', 'Coordinate defense planning'],
    conditions: ['Compatible with existing alliances'], approval: 'Head of state and government approval', ratification: 'Parliamentary ratification where required', financialPct: 0.3
  },
  {
    id: 'defense', label: 'Defense agreement', category: 'security', threshold: 65, durationMonths: 60,
    description: 'Defense cooperation covering procurement, training, basing and joint planning.',
    objectives: ['Deepen defense cooperation', 'Improve interoperability'],
    obligations: ['Hold defense staff talks', 'Coordinate procurement and training'],
    conditions: ['Compatible with existing defense treaties'], approval: 'Cabinet, head of government and legislature where required', ratification: 'Parliamentary ratification where applicable', financialPct: 0.5
  },
  {
    id: 'mutual-assistance', label: 'Mutual assistance treaty', category: 'security', threshold: 68, durationMonths: 60,
    description: 'Commitment to consult and render assistance if either party faces external attack.',
    objectives: ['Deter external aggression', 'Guarantee mutual assistance in crises'],
    obligations: ['Assist the other party if attacked', 'Consult before major defense decisions'],
    conditions: ['No conflicting collective-defense commitment'], approval: 'Head of state, government and legislature approval', ratification: 'Parliamentary ratification', financialPct: 0.5
  },
  {
    id: 'research', label: 'Research cooperation agreement', category: 'science', threshold: 32, durationMonths: 60,
    description: 'Joint research programmes, scientific exchange and technology cooperation.',
    objectives: ['Joint scientific research', 'Exchange researchers and data'],
    obligations: ['Fund agreed joint projects', 'Share non-sensitive research results'],
    conditions: ['Protection of intellectual property'], approval: 'Government approval', ratification: 'Executive approval', financialPct: 0.2
  },
  {
    id: 'infrastructure', label: 'Infrastructure partnership', category: 'economic', threshold: 25, durationMonths: 60,
    description: 'Cross-border infrastructure cooperation, financing and technical standards.',
    objectives: ['Develop shared infrastructure', 'Mobilise financing and technical capacity'],
    obligations: ['Coordinate project planning', 'Meet agreed cost-sharing commitments'],
    conditions: ['Feasibility and environmental review'], approval: 'Cabinet approval', ratification: 'Legislative approval for major financing', financialPct: 1
  },
  {
    id: 'regional', label: 'Regional cooperation agreement', category: 'regional', threshold: 30, durationMonths: 60,
    description: 'Regional dialogue, cross-border cooperation and coordination with existing regional bodies.',
    objectives: ['Strengthen regional stability', 'Coordinate cross-border policy'],
    obligations: ['Participate in regional consultations', 'Align with applicable regional rules'],
    conditions: ['Respect for existing regional organization obligations'], approval: 'Government approval', ratification: 'Executive approval where applicable', financialPct: 0.2
  },
  {
    id: 'peace', label: 'Peace agreement', category: 'security', threshold: -20, durationMonths: 60,
    description: 'Formal settlement ending hostilities and establishing peaceful dispute resolution.',
    objectives: ['End hostilities', 'Establish peaceful dispute resolution'],
    obligations: ['Cease hostile actions', 'Negotiate outstanding disputes peacefully'],
    conditions: ['Hostile relations or active conflict'], approval: 'Head of state and government approval', ratification: 'Parliamentary ratification where required', financialPct: 0
  }
].map((entry) => Object.freeze({ ...entry, objectives: Object.freeze(entry.objectives), obligations: Object.freeze(entry.obligations) })));

export function agreementDefinition(type) {
  return AGREEMENT_CATALOG.find((item) => item.id === type) || null;
}

export function ensureDiplomacyCollections(world) {
  const dip = world.diplomacy || (world.diplomacy = createDiplomacyState());
  for (const key of ['agreements', 'agreementNegotiations', 'embassies', 'sanctions', 'aidTransfers', 'organizations']) {
    if (!Array.isArray(dip[key])) dip[key] = [];
  }
  if (!dip.history) dip.history = [];
  if (!dip.relationships) dip.relationships = {};
  return dip;
}

function addMonthsKey(month, count) {
  const [year, part] = String(month || '2026-01').split('-').map(Number);
  const total = (Number.isFinite(year) ? year : 2026) * 12 + ((Number.isFinite(part) ? part : 1) - 1) + count;
  const y = Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12 + 1;
  return `${y}-${String(m).padStart(2, '0')}`;
}

function stableHash(input) {
  let hash = 2166136261;
  for (const char of String(input)) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  return hash >>> 0;
}

function normalizeList(value, fallback = []) {
  if (Array.isArray(value)) return value.map((item) => String(item || '').trim()).filter(Boolean).slice(0, 8);
  if (typeof value === 'string') return value.split(/[;\n]+/).map((item) => item.trim()).filter(Boolean).slice(0, 8);
  return [...fallback];
}

function normalizeAgreementOptions(def, options = {}) {
  const durationMonths = Math.round(clamp(Number(options.durationMonths) || (Number(options.durationYears) ? Number(options.durationYears) * 12 : def.durationMonths || 48), 6, 120));
  const totalCommit = Math.max(0, Math.min(Number(options.financialCommitmentUsd) || 0, 1e12));
  const funder = ['proposer', 'target', 'shared'].includes(options.funder) ? options.funder : (totalCommit > 0 ? 'shared' : 'none');
  const proposerUsd = totalCommit <= 0 ? 0 : funder === 'target' ? 0 : funder === 'proposer' ? totalCommit : Math.round(totalCommit / 2);
  const targetUsd = totalCommit <= 0 ? 0 : funder === 'proposer' ? 0 : funder === 'target' ? totalCommit : totalCommit - proposerUsd;
  return {
    durationMonths,
    objectives: normalizeList(options.objectives, def.objectives),
    obligations: normalizeList(options.obligations, def.obligations),
    conditions: normalizeList(options.conditions, def.conditions),
    financialCommitments: { totalUsd: totalCommit, funder, proposerUsd, targetUsd },
    approvalRequirements: def.approval,
    ratificationRequirements: def.ratification,
    note: String(options.note || '').slice(0, 240)
  };
}

function pairHasActiveConflict(world, a, b) {
  return (world.conflicts || []).some((conflict) => conflict.status === 'active' && (conflict.countryIds || []).some((id) => String(id) === String(a)) && (conflict.countryIds || []).some((id) => String(id) === String(b)));
}

function pairOrgIds(world, a, b) {
  const countryA = world.countries[String(a)];
  const countryB = world.countries[String(b)];
  if (!countryA || !countryB) return [];
  const isoA = iso3ForCountry(countryA);
  const isoB = iso3ForCountry(countryB);
  const setB = new Set(organizationMembershipFor(isoB).map((m) => m.id));
  return organizationMembershipFor(isoA).map((m) => m.id).filter((id) => setB.has(id));
}

function activePairAgreement(world, a, b, type) {
  return world.diplomacy.agreements.find((item) => item.key === pairKey(a, b) && item.type === type && item.status === 'active');
}

export function evaluateAgreementProposal(world, negotiation, evaluatingId) {
  ensureDiplomacyCollections(world);
  const def = agreementDefinition(negotiation?.type);
  if (!def) return { score: 0, threshold: 0, recommendation: 'reject', reasons: ['Unknown agreement type.'], factors: [] };
  const a = String(negotiation.proposerId || negotiation.countryIds?.[0] || negotiation.fromId);
  const b = String(negotiation.targetId || negotiation.countryIds?.[1] || negotiation.toId);
  const other = String(evaluatingId) === a ? b : a;
  const country = world.countries[String(evaluatingId)];
  const otherCountry = world.countries[other];
  if (!country || !otherCountry) return { score: 0, threshold: def.threshold, recommendation: 'reject', reasons: ['Country unavailable.'], factors: [] };
  const rel = relationScalar(getRelationshipDimensions(world, String(evaluatingId), other) || { political: 0, economic: 0, security: 0, publicPosition: 0, treatyCommitments: 0 });
  const dims = getRelationshipDimensions(world, String(evaluatingId), other) || { political: 0, economic: 0, security: 0, publicPosition: 0, treatyCommitments: 0 };
  const scalar = Number.isFinite(world.countries[String(evaluatingId)].diplomacy.relations[other]) ? world.countries[String(evaluatingId)].diplomacy.relations[other] : rel;
  const sharedOrgIds = pairOrgIds(world, a, b);
  const sharedSecurityOrg = sharedOrgIds.some((id) => ['org-nato', 'org-csto', 'org-sco', 'org-gcc', 'org-au'].includes(id));
  const sharedEconomicOrg = sharedOrgIds.some((id) => ['org-eu', 'org-eurozone', 'org-usmca', 'org-mercosur', 'org-asean', 'org-eaeu', 'org-gcc', 'org-cptpp', 'org-rcep', 'org-wto'].includes(id));
  const sanctioned = world.diplomacy.sanctions.some((item) => item.key === pairKey(a, b) && item.status === 'active');
  const activeConflict = pairHasActiveConflict(world, a, b);
  const memory = (country.diplomacy.memory || []).filter((item) => String(item.otherId) === other);
  const trustCount = memory.filter((item) => ['aid-received', 'summit-held', 'agreement-signed'].includes(item.type)).length;
  const rejectionCount = memory.filter((item) => item.type === 'agreement-rejected').length;
  const factors = [];
  const reasons = [];
  let score = scalar * 0.72;
  factors.push({ label: 'Overall relationship', impact: Math.round(scalar * 0.72 * 10) / 10, detail: `Scalar relationship ${Math.round(scalar)}` });

  const add = (label, impact, detail) => {
    if (!Number.isFinite(impact) || Math.abs(impact) < 0.05) return;
    score += impact;
    factors.push({ label, impact: Math.round(impact * 10) / 10, detail });
  };

  if (def.category === 'security') {
    add('Security cooperation', (Number(dims.security) || 0) * 0.22 - scalar * 0.18, `Security dimension ${Math.round(dims.security || 0)}`);
    add('Treaty compatibility', (Number(dims.treatyCommitments) || 0) * 0.12, `Treaty commitment score ${Math.round(dims.treatyCommitments || 0)}`);
    if (sharedSecurityOrg) add('Shared security organization', def.id === 'alliance' || def.id === 'defense' || def.id === 'mutual-assistance' ? 16 : 9, `Shared memberships: ${sharedOrgIds.join(', ')}`);
  } else if (def.category === 'economic') {
    add('Economic ties', (Number(dims.economic) || 0) * 0.26, `Economic dimension ${Math.round(dims.economic || 0)}`);
    if (sharedEconomicOrg) add('Shared economic organization', 7, `Shared memberships: ${sharedOrgIds.join(', ')}`);
  } else if (def.category === 'science') {
    add('Political ties', (Number(dims.political) || 0) * 0.14, `Political dimension ${Math.round(dims.political || 0)}`);
    add('Economic capacity', (Number(dims.economic) || 0) * 0.14, `Economic dimension ${Math.round(dims.economic || 0)}`);
    if (sharedOrgIds.length) add('Shared institutions', Math.min(8, sharedOrgIds.length * 2), `${sharedOrgIds.length} shared organization(s)`);
  } else if (def.category === 'regional') {
    add('Political ties', (Number(dims.political) || 0) * 0.16, `Political dimension ${Math.round(dims.political || 0)}`);
    add('Economic ties', (Number(dims.economic) || 0) * 0.12, `Economic dimension ${Math.round(dims.economic || 0)}`);
    add('Shared regional organizations', Math.min(12, sharedOrgIds.length * 4), `${sharedOrgIds.length} shared organization(s)`);
  } else {
    add('Political ties', (Number(dims.political) || 0) * 0.14, `Political dimension ${Math.round(dims.political || 0)}`);
    add('Shared institutions', Math.min(6, sharedOrgIds.length * 2), `${sharedOrgIds.length} shared organization(s)`);
  }
  add('Prior cooperation', Math.min(trustCount * 3, 12), `${trustCount} prior positive interaction(s)`);
  add('Recent rejections', -Math.min(rejectionCount * 2, 6), `${rejectionCount} rejected proposal(s) in memory`);

  const ownShare = String(evaluatingId) === a ? (negotiation.financialCommitments?.proposerUsd || 0) : (negotiation.financialCommitments?.targetUsd || 0);
  const otherShare = String(evaluatingId) === a ? (negotiation.financialCommitments?.targetUsd || 0) : (negotiation.financialCommitments?.proposerUsd || 0);
  const gdp = Number(country.economy?.gdp) || 0;
  const sharePctGdp = gdp > 0 ? ownShare / gdp : 0;
  if (ownShare > 0) {
    if (sharePctGdp > 0.05) add('Financial burden', -28, `Own commitment equals ${Math.round(sharePctGdp * 1000) / 10}% of GDP`);
    else if (sharePctGdp > 0.015) add('Financial burden', -10, `Own commitment equals ${Math.round(sharePctGdp * 1000) / 10}% of GDP`);
    else add('Financial burden', -2, `Own commitment equals ${Math.round(sharePctGdp * 1000) / 10}% of GDP`);
  }
  if (otherShare > 0) add('Partner financial contribution', Math.min(8, Math.log10(otherShare + 1)), `Partner commits ${Math.round(otherShare).toLocaleString('en-US')} USD`);
  if (negotiation.financialCommitments?.funder === 'target' && String(evaluatingId) === b && ownShare > 0) reasons.push('The counterparty expects your government to fund this agreement.');

  const ownDefenseConflict = (world.conflicts || []).some((conflict) => conflict.status === 'active' && (conflict.countryIds || []).some((id) => String(id) === String(evaluatingId)));
  if (['alliance', 'defense', 'mutual-assistance'].includes(def.id) && ownDefenseConflict) add('Active conflict exposure', -12, 'Your country is currently involved in an active conflict.');
  if (activeConflict && def.id !== 'peace') add('Active conflict', -35, 'The two countries are involved in an active conflict.');
  if (sanctioned && def.id !== 'peace') add('Active sanctions', -45, 'Active bilateral sanctions restrict cooperation.');
  if (['alliance', 'defense', 'mutual-assistance'].includes(def.id) && (world.conflicts || []).some((conflict) => conflict.status === 'active' && (conflict.countryIds || []).some((id) => String(id) === String(other)) && !(conflict.countryIds || []).some((id) => String(id) === String(evaluatingId)))) {
    add('Entanglement risk', -8, 'The proposing country is involved in a conflict with a third party.');
  }
  if (negotiation.durationMonths > 60 && ['alliance', 'defense', 'mutual-assistance', 'non-aggression'].includes(def.id)) add('Long commitment', -4, `${negotiation.durationMonths}-month commitment is higher risk.`);
  if (def.id === 'peace') {
    if (activeConflict) add('Active conflict', 95, 'An active conflict creates strong pressure for a settlement.');
    else if (scalar <= -20) add('Hostile relations', 68, `Relationship ${Math.round(scalar)} is openly hostile.`);
    else add('Not hostile', 5, 'Relations are not hostile enough for a formal peace agreement.');
  }
  if (def.id === 'non-aggression') {
    if (activeConflict) add('Active conflict', -40, 'A non-aggression pact cannot be considered during active conflict.');
    else if (scalar < 0 && scalar >= -55) add('Rivalry de-escalation', 15, 'A pact could stabilise a competitive relationship.');
  }
  score = Math.round(clamp(score, -100, 100));
  const threshold = def.threshold;
  let recommendation = score >= threshold ? 'accept' : (score <= threshold - 25 ? 'reject' : 'counter');
  if (sanctioned && def.id !== 'peace') recommendation = 'reject';
  if (activeConflict && def.id !== 'peace') recommendation = 'reject';
  if (def.id === 'peace' && !activeConflict && scalar > -20) recommendation = 'reject';
  const relevant = factors.filter((f) => Math.abs(f.impact) >= 1).sort((x, y) => Math.abs(y.impact) - Math.abs(x.impact));
  for (const factor of relevant.slice(0, 4)) {
    const sign = factor.impact > 0 ? '+' : '';
    reasons.push(`${factor.label}: ${sign}${factor.impact} (${factor.detail}).`);
  }
  if (!reasons.length) reasons.push(`Diplomatic score ${score} against threshold ${threshold}.`);
  return { score, threshold, recommendation, reasons, factors, sanctioned, activeConflict, ownShare, otherShare, sharedOrgIds, scalar: Math.round(scalar * 10) / 10 };
}

function buildCounterTerms(world, negotiation, responderId) {
  const def = agreementDefinition(negotiation.type) || {};
  const isProposer = String(responderId) === String(negotiation.proposerId);
  const currentDuration = Number(negotiation.durationMonths) || def.durationMonths || 48;
  const durationMonths = Math.max(12, Math.round(currentDuration * 0.6 / 6) * 6);
  const obligations = (negotiation.obligations || []).filter((_, index) => index % 2 === 0 || (negotiation.obligations || []).length <= 2);
  const conditions = [...(negotiation.conditions || []), 'Annual review conference'];
  const fc = negotiation.financialCommitments || { totalUsd: 0, proposerUsd: 0, targetUsd: 0, funder: 'none' };
  let totalUsd = fc.totalUsd || 0;
  let funder = fc.funder || 'none';
  if (totalUsd > 0) {
    if (isProposer) { totalUsd = Math.round(totalUsd * 0.7); funder = 'target'; }
    else { totalUsd = Math.round(totalUsd * 0.8); funder = 'proposer'; }
  }
  return {
    durationMonths,
    obligations: obligations.length ? obligations : def.obligations,
    conditions,
    financialCommitmentUsd: totalUsd,
    funder,
    note: isProposer ? 'Shorter review cycle and revised financing requested.' : 'Shorter commitment, narrower obligations and an annual review clause.'
  };
}

function addNegotiationHistory(negotiation, month, actorId, action, detail) {
  negotiation.history ||= [];
  negotiation.history.push({ month, actorId: String(actorId), action, detail });
  if (negotiation.history.length > 30) negotiation.history.splice(0, negotiation.history.length - 30);
}

function signAgreementNegotiation(world, negotiation, month, score = null) {
  ensureDiplomacyCollections(world);
  const def = agreementDefinition(negotiation.type);
  if (!def) return null;
  const [first, second] = negotiation.participants || [negotiation.proposerId, negotiation.targetId];
  const key = pairKey(first, second);
  const duplicate = world.diplomacy.agreements.find((item) => item.key === key && item.type === negotiation.type && item.status === 'active');
  if (duplicate) {
    negotiation.status = 'rejected';
    negotiation.closedMonth = month;
    return { accepted: false, reason: `${def.label} is already active.`, negotiation };
  }
  const scoreValue = Number.isFinite(score) ? score : (negotiation.lastEvaluation?.score ?? def.threshold);
  const entry = record(world, 'agreement-signed', negotiation.proposerId, negotiation.targetId, month, {
    agreementType: negotiation.type, score: scoreValue, negotiationId: negotiation.id
  });
  const agreement = {
    id: entry.id,
    key,
    name: def.label,
    type: negotiation.type,
    category: def.category,
    countryIds: [String(first), String(second)],
    participants: [String(first), String(second)],
    status: 'active',
    signedMonth: month,
    startMonth: month,
    durationMonths: negotiation.durationMonths,
    endMonth: addMonthsKey(month, negotiation.durationMonths),
    reviewMonth: addMonthsKey(month, Math.min(12, negotiation.durationMonths)),
    objectives: [...(negotiation.objectives || def.objectives)],
    obligations: [...(negotiation.obligations || def.obligations)],
    conditions: [...(negotiation.conditions || def.conditions)],
    financialCommitments: { ...(negotiation.financialCommitments || { totalUsd: 0, funder: 'none', proposerUsd: 0, targetUsd: 0 }) },
    approvalRequirements: negotiation.approvalRequirements || def.approval,
    ratificationRequirements: negotiation.ratificationRequirements || def.ratification,
    ratification: { proposerApproved: true, targetApproved: true, proposerApprovedMonth: month, targetApprovedMonth: month, ratifiedMonth: month, status: 'ratified' },
    negotiationId: negotiation.id,
    terms: negotiation.note || '',
    history: [{ month, action: 'signed', detail: `${def.label} concluded after ${negotiation.negotiationRound || 0} counter-round(s).` }]
  };
  world.diplomacy.agreements.push(agreement);
  negotiation.status = 'accepted';
  negotiation.closedMonth = month;
  negotiation.agreementId = agreement.id;
  const participants = agreement.countryIds;
  for (const participant of participants) {
    const country = world.countries[participant];
    if (!country?.diplomacy) continue;
    country.diplomacy.reputation = clamp((country.diplomacy.reputation ?? 50) + 1, 0, 100);
    if (['alliance', 'defense', 'mutual-assistance'].includes(negotiation.type)) {
      const other = participants.find((id) => id !== participant);
      country.diplomacy.alliances ||= [];
      if (other && !country.diplomacy.alliances.includes(other)) country.diplomacy.alliances.push(other);
    }
  }
  const relation = world.countries[first]?.diplomacy.relations[second] ?? 0;
  setDiplomaticRelation(world, first, second, clamp(relation + (negotiation.type === 'alliance' || negotiation.type === 'defense' || negotiation.type === 'mutual-assistance' ? 6 : negotiation.type === 'peace' ? 18 : 4), -100, 100));
  const dims = {
    political: ['alliance', 'defense', 'mutual-assistance', 'political-cooperation', 'regional'].includes(negotiation.type) ? 8 : 4,
    economic: ['trade', 'economic-partnership', 'economic-cooperation', 'infrastructure'].includes(negotiation.type) ? 7 : 2,
    security: ['alliance', 'defense', 'mutual-assistance', 'security-cooperation', 'non-aggression', 'peace'].includes(negotiation.type) ? 9 : 1,
    publicPosition: 3,
    treatyCommitments: ['alliance', 'defense', 'mutual-assistance'].includes(negotiation.type) ? 14 : 9
  };
  adjustRelationship(world, first, second, dims, month, `${def.label} signed`);
  const rel = world.diplomacy.relationships?.[pairRelationshipKey(first, second)];
  if (rel) {
    rel.treaties ||= [];
    if (!rel.treaties.some((t) => t.treatyId === agreement.id || (t.name === def.label && t.status === 'active'))) {
      rel.treaties.push({ name: def.label, type: negotiation.type, status: 'active', signedMonth: month, treatyId: agreement.id, endMonth: agreement.endMonth });
    }
    rel.recentInteractions ||= [];
    rel.recentInteractions.push({ month, type: 'agreement-signed', summary: `${def.label} signed`, agreementId: agreement.id });
    if (rel.recentInteractions.length > 20) rel.recentInteractions.splice(0, rel.recentInteractions.length - 20);
  }
  return { accepted: true, agreement };
}

export function proposeAgreementNegotiation(world, proposerId, targetId, type, options = {}, month = null) {
  ensureDiplomacyCollections(world);
  const def = agreementDefinition(type);
  if (!def || String(proposerId) === String(targetId) || !world.countries[String(proposerId)] || !world.countries[String(targetId)]) {
    return { ok: false, accepted: false, reason: 'Choose a valid agreement type and counterparty.' };
  }
  const now = month || world.clock?.date?.slice(0, 7) || '2026-01';
  const a = String(proposerId);
  const b = String(targetId);
  const existing = activePairAgreement(world, a, b, type);
  if (existing) return { ok: false, accepted: false, reason: `${def.label} is already active.` };
  const pending = world.diplomacy.agreementNegotiations.find((n) => n.key === pairKey(a, b) && n.type === type && n.status === 'pending');
  if (pending) return { ok: false, accepted: false, reason: `${def.label} negotiations are already underway.`, negotiation: pending };
  if (pairHasActiveConflict(world, a, b) && type !== 'peace') return { ok: false, accepted: false, reason: 'An active conflict blocks this agreement; negotiate a peace agreement first.' };
  if (world.diplomacy.sanctions.some((item) => item.key === pairKey(a, b) && item.status === 'active') && type !== 'peace') {
    return { ok: false, accepted: false, reason: 'Active bilateral sanctions block this agreement.' };
  }
  const normalized = normalizeAgreementOptions(def, options);
  const negotiation = {
    id: `agn-${world.diplomacy.nextAgreementNegotiationId || ((world.diplomacy.agreementNegotiations || []).reduce((max, n) => Math.max(max, Number(String(n.id || '').replace(/\D/g, '')) || 0), 0) + 1)}`,
    key: pairKey(a, b),
    type,
    name: def.label,
    category: def.category,
    proposerId: a,
    targetId: b,
    participants: [a, b],
    ...normalized,
    status: 'pending',
    negotiationRound: 0,
    lastCounterBy: null,
    createdAtMonth: now,
    lastActionMonth: now,
    expiresMonth: addMonthsKey(now, 2),
    origin: options.origin || 'government',
    history: [],
    lastEvaluation: null
  };
  world.diplomacy.nextAgreementNegotiationId = Number(String(negotiation.id).replace(/\D/g, '')) + 1;
  addNegotiationHistory(negotiation, now, a, 'proposed', `${def.label} proposed with ${normalized.durationMonths}-month duration${normalized.financialCommitments.totalUsd > 0 ? ` and ${Math.round(normalized.financialCommitments.totalUsd).toLocaleString('en-US')} USD commitment` : ''}.`);
  const evaluation = evaluateAgreementProposal(world, negotiation, b);
  negotiation.lastEvaluation = { evaluatorId: b, ...evaluation, month: now };
  world.diplomacy.agreementNegotiations.push(negotiation);
  if (world.diplomacy.agreementNegotiations.length > 80) world.diplomacy.agreementNegotiations.splice(0, world.diplomacy.agreementNegotiations.length - 80);
  const entry = record(world, 'agreement-proposed', a, b, now, { agreementType: type, score: evaluation.score, negotiationId: negotiation.id, agreementId: negotiation.id });
  negotiation.proposalRecordId = entry.id;
  addNegotiationHistory(negotiation, now, b, 'evaluated', `Initial assessment: score ${evaluation.score} (${evaluation.recommendation}).`);
  return { ok: true, accepted: false, negotiation, evaluation, status: 'pending' };
}

export function respondAgreementNegotiation(world, negotiationId, countryId, decision, payload = {}, month = null) {
  ensureDiplomacyCollections(world);
  const negotiation = world.diplomacy.agreementNegotiations.find((n) => n.id === negotiationId);
  if (!negotiation) return { ok: false, accepted: false, reason: 'Negotiation not found.' };
  if (negotiation.status !== 'pending') return { ok: false, accepted: false, reason: `This negotiation is already ${negotiation.status}.` };
  const cid = String(countryId);
  if (!negotiation.participants.map(String).includes(cid)) return { ok: false, accepted: false, reason: 'Your country is not a party to this negotiation.' };
  const now = month || world.clock?.date?.slice(0, 7) || '2026-01';
  const def = agreementDefinition(negotiation.type);
  const proposerId = String(negotiation.proposerId);
  const targetId = String(negotiation.targetId);
  const lastCounter = negotiation.lastCounterBy ? String(negotiation.lastCounterBy) : null;
  const canAccept = lastCounter ? cid !== lastCounter : cid === targetId;
  if (decision === 'accept') {
    if (!canAccept) return { ok: false, accepted: false, reason: lastCounter ? 'You made the last counter-proposal; await the counterparty response.' : 'The proposing country cannot accept its own proposal; await the counterparty.' };
    const evaluation = evaluateAgreementProposal(world, negotiation, cid);
    const signed = signAgreementNegotiation(world, negotiation, now, evaluation.score);
    if (!signed?.accepted) return { ok: false, accepted: false, reason: signed?.reason || 'Unable to sign agreement.' };
    negotiation.lastEvaluation = { evaluatorId: cid, ...evaluation, month: now };
    addNegotiationHistory(negotiation, now, cid, 'accepted', `${world.countries[cid]?.identity?.name || cid} accepted the agreement.`);
    return { ok: true, accepted: true, agreement: signed.agreement, negotiation, evaluation };
  }
  if (decision === 'reject') {
    negotiation.status = 'rejected';
    negotiation.closedMonth = now;
    negotiation.lastActionMonth = now;
    addNegotiationHistory(negotiation, now, cid, 'rejected', String(payload?.note || 'Proposal rejected.'));
    record(world, 'agreement-rejected', cid === proposerId ? targetId : proposerId, cid, now, { agreementType: negotiation.type, score: negotiation.lastEvaluation?.score ?? null, negotiationId: negotiation.id, reason: String(payload?.note || '') });
    return { ok: true, accepted: false, status: 'rejected', negotiation };
  }
  if (decision === 'withdraw') {
    if (cid !== proposerId) return { ok: false, accepted: false, reason: 'Only the proposing country can withdraw a proposal.' };
    if (lastCounter && lastCounter !== proposerId) return { ok: false, accepted: false, reason: 'A counter-proposal is pending; respond to it instead of withdrawing.' };
    negotiation.status = 'withdrawn';
    negotiation.closedMonth = now;
    negotiation.lastActionMonth = now;
    addNegotiationHistory(negotiation, now, cid, 'withdrawn', 'Proposal withdrawn by the proposing government.');
    record(world, 'agreement-withdrawn', proposerId, targetId, now, { agreementType: negotiation.type, negotiationId: negotiation.id });
    return { ok: true, accepted: false, status: 'withdrawn', negotiation };
  }
  if (decision === 'counter') {
    if (lastCounter && cid === lastCounter) return { ok: false, accepted: false, reason: 'You made the last counter-proposal; await the counterparty response.' };
    if ((negotiation.negotiationRound || 0) >= 4) return { ok: false, accepted: false, reason: 'The negotiation has reached its counter-proposal limit.' };
    const currentFc = negotiation.financialCommitments || { totalUsd: 0, funder: 'none', proposerUsd: 0, targetUsd: 0 };
    const proposedDuration = Number(payload.durationMonths) > 0 ? Math.round(clamp(Number(payload.durationMonths), 6, 120)) : negotiation.durationMonths;
    const proposedTotal = payload.financialCommitmentUsd != null ? Math.max(0, Math.min(Number(payload.financialCommitmentUsd) || 0, 1e12)) : currentFc.totalUsd;
    const funder = ['proposer', 'target', 'shared'].includes(payload.funder) ? payload.funder : (currentFc.funder || (proposedTotal > 0 ? 'shared' : 'none'));
    const proposerUsd = proposedTotal <= 0 ? 0 : funder === 'target' ? 0 : funder === 'proposer' ? proposedTotal : Math.round(proposedTotal / 2);
    const targetUsd = proposedTotal <= 0 ? 0 : funder === 'proposer' ? 0 : funder === 'target' ? proposedTotal : proposedTotal - proposerUsd;
    negotiation.durationMonths = proposedDuration;
    if (Array.isArray(payload.obligations) && payload.obligations.length) negotiation.obligations = normalizeList(payload.obligations, negotiation.obligations);
    if (Array.isArray(payload.conditions) && payload.conditions.length) negotiation.conditions = normalizeList(payload.conditions, negotiation.conditions);
    if (payload.note) negotiation.note = String(payload.note).slice(0, 240);
    negotiation.financialCommitments = { totalUsd: proposedTotal, funder, proposerUsd, targetUsd };
    negotiation.negotiationRound = (negotiation.negotiationRound || 0) + 1;
    negotiation.lastCounterBy = cid;
    negotiation.lastActionMonth = now;
    negotiation.expiresMonth = addMonthsKey(now, 2);
    const other = cid === proposerId ? targetId : proposerId;
    const evaluation = evaluateAgreementProposal(world, negotiation, other);
    negotiation.lastEvaluation = { evaluatorId: other, ...evaluation, month: now };
    addNegotiationHistory(negotiation, now, cid, 'countered', String(payload.note || `Counter-proposal: ${proposedDuration} months, ${Math.round(proposedTotal).toLocaleString('en-US')} USD (${funder}).`));
    record(world, 'agreement-countered', cid, other, now, { agreementType: negotiation.type, negotiationId: negotiation.id, score: evaluation.score, round: negotiation.negotiationRound });
    return { ok: true, accepted: false, status: 'pending', negotiation, evaluation };
  }
  return { ok: false, accepted: false, reason: 'Unknown negotiation decision.' };
}

export function resolveAIAgreementResponse(world, negotiation, month = null) {
  ensureDiplomacyCollections(world);
  if (!negotiation || negotiation.status !== 'pending') return null;
  const now = month || world.clock?.date?.slice(0, 7) || '2026-01';
  let guard = 0;
  let lastResult = null;
  while (negotiation.status === 'pending' && guard < 3) {
    guard += 1;
    const lastCounter = negotiation.lastCounterBy ? String(negotiation.lastCounterBy) : null;
    const responderId = lastCounter ? (lastCounter === String(negotiation.proposerId) ? String(negotiation.targetId) : String(negotiation.proposerId)) : String(negotiation.targetId);
    const responderIsPlayer = Boolean(world.mission?.playerCountryId) && responderId === String(world.mission.playerCountryId);
    if (responderIsPlayer) break;
    const evaluation = evaluateAgreementProposal(world, negotiation, responderId);
    negotiation.lastEvaluation = { evaluatorId: responderId, ...evaluation, month: now };
    if (evaluation.recommendation === 'accept') {
      lastResult = respondAgreementNegotiation(world, negotiation.id, responderId, 'accept', {}, now);
    } else if (evaluation.recommendation === 'reject') {
      lastResult = respondAgreementNegotiation(world, negotiation.id, responderId, 'reject', { note: evaluation.reasons[0] || '' }, now);
    } else {
      const terms = buildCounterTerms(world, negotiation, responderId);
      lastResult = respondAgreementNegotiation(world, negotiation.id, responderId, 'counter', { ...terms, note: terms.note }, now);
    }
    if (!lastResult?.ok) break;
    if (negotiation.status !== 'pending') break;
    // The other party must be AI for the loop to continue; if it is the player, stop and let the player decide.
    const nextLastCounter = String(negotiation.lastCounterBy);
    const nextResponder = nextLastCounter === String(negotiation.proposerId) ? String(negotiation.targetId) : String(negotiation.proposerId);
    if (Boolean(world.mission?.playerCountryId) && nextResponder === String(world.mission.playerCountryId)) break;
  }
  return lastResult;
}

export function advanceAgreementNegotiations(world, month) {
  ensureDiplomacyCollections(world);
  const now = month || world.clock?.date?.slice(0, 7) || '2026-01';
  let changed = 0;
  for (const negotiation of world.diplomacy.agreementNegotiations) {
    if (negotiation.status !== 'pending') continue;
    if (negotiation.expiresMonth && String(now) > String(negotiation.expiresMonth)) {
      negotiation.status = 'expired';
      negotiation.closedMonth = now;
      addNegotiationHistory(negotiation, now, negotiation.proposerId, 'expired', 'Negotiation expired without agreement.');
      record(world, 'agreement-expired', negotiation.proposerId, negotiation.targetId, now, { agreementType: negotiation.type, negotiationId: negotiation.id });
      changed += 1;
      continue;
    }
    const lastCounter = negotiation.lastCounterBy ? String(negotiation.lastCounterBy) : null;
    const responderId = lastCounter ? (lastCounter === String(negotiation.proposerId) ? String(negotiation.targetId) : String(negotiation.proposerId)) : String(negotiation.targetId);
    const playerId = world.mission?.playerCountryId ? String(world.mission.playerCountryId) : null;
    if (playerId && responderId === playerId) continue;
    if (lastCounter && String(now) <= String(negotiation.lastActionMonth || negotiation.createdAtMonth)) continue;
    const result = resolveAIAgreementResponse(world, negotiation, now);
    if (result?.ok) changed += 1;
  }
  return changed;
}

function expireAgreements(world, month) {
  const now = month || world.clock?.date?.slice(0, 7) || '2026-01';
  let expired = 0;
  for (const agreement of world.diplomacy.agreements) {
    if (agreement.status !== 'active' || !agreement.endMonth) continue;
    if (String(now) < String(agreement.endMonth)) continue;
    agreement.status = 'expired';
    agreement.expiredMonth = now;
    agreement.history ||= [];
    agreement.history.push({ month: now, action: 'expired', detail: 'Agreement reached the end of its agreed duration.' });
    if (['alliance', 'defense', 'mutual-assistance'].includes(agreement.type)) {
      for (const participant of agreement.countryIds || []) {
        const country = world.countries[String(participant)];
        const other = (agreement.countryIds || []).find((id) => String(id) !== String(participant));
        if (!country?.diplomacy || !other) continue;
        const stillAllied = world.diplomacy.agreements.some((a) => a.status === 'active' && a.id !== agreement.id && ['alliance', 'defense', 'mutual-assistance'].includes(a.type) && a.key === agreement.key);
        if (!stillAllied && Array.isArray(country.diplomacy.alliances)) country.diplomacy.alliances = country.diplomacy.alliances.filter((id) => String(id) !== String(other));
      }
    }
    record(world, 'agreement-expired', agreement.countryIds?.[0], agreement.countryIds?.[1], now, { agreementType: agreement.type, agreementId: agreement.id });
    expired += 1;
  }
  return expired;
}

function chooseAIAgreementType(world, proposerId, targetId) {
  const dims = getRelationshipDimensions(world, proposerId, targetId) || { political: 0, economic: 0, security: 0, publicPosition: 0, treatyCommitments: 0 };
  const relation = world.countries[proposerId].diplomacy.relations[targetId] ?? 0;
  if (world.diplomacy.sanctions.some((item) => item.key === pairKey(proposerId, targetId) && item.status === 'active')) return null;
  const activeConflict = pairHasActiveConflict(world, proposerId, targetId);
  if (activeConflict) return activePairAgreement(world, proposerId, targetId, 'peace') ? null : 'peace';
  const sharedOrgIds = pairOrgIds(world, proposerId, targetId);
  const sharedSecurityOrg = sharedOrgIds.some((id) => ['org-nato', 'org-sco', 'org-gcc', 'org-au'].includes(id));
  const sharedEconomicOrg = sharedOrgIds.some((id) => ['org-eu', 'org-usmca', 'org-mercosur', 'org-asean', 'org-eaeu', 'org-gcc', 'org-rcep', 'org-cptpp'].includes(id));
  const candidates = [];
  const add = (type, weight) => {
    if (activePairAgreement(world, proposerId, targetId, type)) return;
    if (weight > 0) candidates.push({ type, weight });
  };
  if (relation >= 62 && dims.security >= 45 && sharedSecurityOrg) {
    add('alliance', 4 + (relation - 62) * 0.04);
    add('defense', 3 + (dims.security - 45) * 0.03);
    add('mutual-assistance', 2);
  }
  if (relation >= 42 && dims.security >= 28) add('security-cooperation', 3 + (dims.security - 28) * 0.05);
  if (relation >= 20 && dims.economic >= 10) add('trade', 2 + (dims.economic - 10) * 0.04);
  if (relation >= 28 && dims.economic >= 24) add('economic-cooperation', 2 + (dims.economic - 24) * 0.04);
  if (relation >= 32 && sharedEconomicOrg) add('economic-partnership', 2);
  if (relation >= 25 && dims.political >= 15) add('political-cooperation', 2 + (dims.political - 15) * 0.03);
  if (relation >= 30 && sharedOrgIds.length) add('regional', 2 + sharedOrgIds.length * 0.4);
  if (relation >= 30) add('research', 2 + (dims.political - 20) * 0.02);
  if (relation >= 22 && dims.economic >= 15) add('infrastructure', 1.5);
  if (relation <= -15 && relation >= -55) add('non-aggression', 2.5 + (dims.security < 0 ? 1 : 0));
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.weight - a.weight || a.type.localeCompare(b.type));
  return candidates[0].type;
}

export function generateAIAgreementProposals(world, month = null, options = {}) {
  ensureDiplomacyCollections(world);
  const now = month || world.clock?.date?.slice(0, 7) || '2026-01';
  const playerId = world.mission?.playerCountryId ? String(world.mission.playerCountryId) : (options.playerCountryId ? String(options.playerCountryId) : null);
  const maxProposals = Number.isFinite(options.maxProposals) ? Math.max(0, options.maxProposals) : 2;
  const countryIds = Object.keys(world.countries || {}).sort();
  if (countryIds.length < 2) return [];
  const created = [];
  const monthIndex = (() => { const [y, m] = String(now).split('-').map(Number); return (Number.isFinite(y) ? y : 2026) * 12 + (Number.isFinite(m) ? m : 1); })();
  for (let attempt = 0; attempt < countryIds.length * 2 && created.length < maxProposals; attempt += 1) {
    const proposerId = countryIds[(stableHash(`${now}|p|${attempt}`) + monthIndex) % countryIds.length];
    if (proposerId === playerId) continue;
    const proposer = world.countries[proposerId];
    if (!proposer) continue;
    let targetId = null;
    // Prefer a partner with the strongest existing ties for this proposer, with a deterministic tie-breaker.
    const ranked = countryIds.filter((id) => id !== proposerId).map((id) => {
      const relation = proposer.diplomacy?.relations?.[id] ?? 0;
      const hash = stableHash(`${now}|${proposerId}|${id}`) % 100;
      return { id, score: relation * 0.5 + (hash < 35 ? 18 : 0) };
    }).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    for (const candidate of ranked) {
      if (candidate.score < 8) continue;
      const type = chooseAIAgreementType(world, proposerId, candidate.id);
      if (!type) continue;
      targetId = candidate.id;
      const def = agreementDefinition(type);
      const relation = proposer.diplomacy?.relations?.[targetId] ?? 0;
      const hash = stableHash(`${now}|${proposerId}|${targetId}|${type}`);
      const commitmentPct = (def.financialPct || 0) * (0.4 + ((hash % 30) / 100));
      const gdp = Number(proposer.economy?.gdp) || 0;
      const totalCommitment = def.financialPct > 0 && gdp > 0 ? Math.round(Math.min(gdp * 0.01 * Math.max(0.5, commitmentPct / Math.max(0.1, def.financialPct)), 5e9) / 1e6) * 1e6 : 0;
      const optionsInput = {
        durationMonths: Math.max(24, Math.min(84, Math.round((def.durationMonths || 48) * (0.7 + ((hash >> 3) % 30) / 100) / 6) * 6)),
        financialCommitmentUsd: totalCommitment,
        funder: totalCommitment > 0 ? 'shared' : 'none',
        origin: 'ai',
        note: ''
      };
      const result = proposeAgreementNegotiation(world, proposerId, targetId, type, optionsInput, now);
      if (!result.ok) continue;
      const negotiation = result.negotiation;
      if (world.mission?.playerCountryId && targetId === String(world.mission.playerCountryId)) {
        created.push({ negotiation, evaluation: result.evaluation, pendingPlayer: true });
      } else {
        const resolved = resolveAIAgreementResponse(world, negotiation, now);
        if (resolved?.ok && (negotiation.status === 'accepted' || negotiation.status === 'rejected' || negotiation.status === 'withdrawn')) {
          created.push({ negotiation, result: resolved, agreement: resolved.agreement || null });
        }
      }
      break;
    }
  }
  return created;
}

export function advanceDiplomacy(world, simulationMonth) {
  initializeDiplomacy(Object.values(world.countries));
  ensureDiplomacyCollections(world);
  expireAgreements(world, simulationMonth);
  const activeEmbassies = new Set(world.diplomacy.embassies.map((item) => item.key));
  for (const country of Object.values(world.countries)) {
    for (const otherId of Object.keys(country.diplomacy.relations)) {
      if (String(country.id) >= String(otherId)) continue;
      const other = world.countries[otherId];
      if (!other) continue;
      const key = pairKey(country.id, otherId);
      const sharedAgreements = world.diplomacy.agreements.filter((item) => item.key === key && item.status === 'active').length;
      const sanctioned = world.diplomacy.sanctions.some((item) => item.key === key && item.status === 'active');
      const embassyEffect = activeEmbassies.has(key) ? 0.15 : 0;
      const cooperation = sharedAgreements * 0.08;
      const pressure = sanctioned ? 0.2 : 0;
      const current = country.diplomacy.relations[otherId];
      const rel = world.diplomacy.relationships?.[key];
      const anchor = Number.isFinite(rel?.baseline?.scalarAnchor) ? rel.baseline.scalarAnchor : 0;
      const drift = Number.isFinite(rel?.baseline?.scalarAnchor) ? -(current - anchor) * 0.0009 : -current * 0.002;
      let delta = clamp(drift + embassyEffect + cooperation - pressure, -0.5, 0.5);
      if (sanctioned) delta -= 0.05;
      const next = current + delta;
      setDiplomaticRelation(world, country.id, otherId, next);
      if (rel?.dimensions) {
        const tradeScore = Boolean(world.expansion?.trade?.contracts?.some((c) => c.status === 'active' && pairKey(c.sellerId, c.buyerId) === key));
        if (tradeScore) rel.dimensions.economic = clamp((rel.dimensions.economic || 0) + 0.05, -100, 100);
        if (sharedAgreements && rel.dimensions.treatyCommitments != null) rel.dimensions.treatyCommitments = clamp(rel.dimensions.treatyCommitments + 0.05, -100, 100);
        country.diplomacy.relationDimensions ||= {};
        other.diplomacy.relationDimensions ||= {};
        country.diplomacy.relationDimensions[otherId] = { ...rel.dimensions };
        other.diplomacy.relationDimensions[country.id] = { ...rel.dimensions };
        rel.lastUpdatedMonth = simulationMonth;
      }
    }
  }
  advanceAgreementNegotiations(world, simulationMonth);
  if (Object.keys(world.countries || {}).length >= 4) {
    generateAIAgreementProposals(world, simulationMonth, { maxProposals: 1 });
  }
  world.diplomacy.lastUpdatedMonth = simulationMonth;
  return world.diplomacy;
}

export function advanceDiplomacyRange(world, previousDate, currentDate) {
  const date = new Date(`${previousDate}T00:00:00.000Z`);
  const stop = new Date(`${currentDate}T00:00:00.000Z`);
  const updates = [];
  while (date < stop) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDate() === 1) updates.push(advanceDiplomacy(world, date.toISOString().slice(0, 7)));
  }
  return updates;
}

export function getDiplomaticStatus(world, countryId, otherId) {
  const key = pairKey(countryId, otherId);
  if (!world.diplomacy.relationships?.[pairRelationshipKey(countryId, otherId)]) ensureRelationshipState(world);
  const rel = getPairRelationship(world, countryId, otherId);
  const country = world.countries[countryId];
  return {
    relation: country?.diplomacy.relations[otherId] ?? null,
    dimensions: rel?.dimensions ? { ...rel.dimensions } : (country?.diplomacy.relationDimensions?.[otherId] || null),
    recognition: rel?.recognition || country?.diplomacy.recognition?.[otherId] || { recognized: true, status: 'full-diplomatic-relations' },
    historicalContext: rel?.historicalContext || '',
    treaties: rel?.treaties || [],
    tradeAgreements: rel?.tradeAgreements || [],
    disagreements: rel?.disagreements || [],
    incidents: rel?.incidents || [],
    recentInteractions: rel?.recentInteractions || [],
    ongoingNegotiations: (world.diplomacy.agreementNegotiations || []).filter((n) => n.key === key && n.status === 'pending'),
    baseAgreements: rel?.tradeAgreements || [],
    embassy: world.diplomacy.embassies.find((item) => item.key === key) || null,
    agreements: world.diplomacy.agreements.filter((item) => item.key === key && item.status === 'active'),
    sanctions: world.diplomacy.sanctions.find((item) => item.key === key && item.status === 'active') || null,
    baseline: rel?.baseline || null
  };
}

export function getRelationshipDimensions(world, countryId, otherId) {
  const rel = world.diplomacy.relationships?.[pairRelationshipKey(countryId, otherId)];
  if (rel?.dimensions) return { ...rel.dimensions };
  return world.countries[countryId]?.diplomacy.relationDimensions?.[otherId] || null;
}

export function adjustRelationship(world, countryId, otherId, changes = {}, month = null, reason = '') {
  if (countryId === otherId) return null;
  ensureRelationshipState(world);
  const key = pairRelationshipKey(countryId, otherId);
  let rel = world.diplomacy.relationships?.[key];
  if (!rel && !world.baseline?.applied) return null;
  if (!rel) {
    const base = world.baseline?.applied ? getPairRelationshipBaseline(iso3ForCountry(world.countries[countryId]), iso3ForCountry(world.countries[otherId])) : null;
    rel = { pair: [String(countryId), String(otherId)], ...(base || { dimensions: { political: 0, economic: 0, security: 0, publicPosition: 0, treatyCommitments: 0 }, scalar: 0, treaties: [], tradeAgreements: [], disagreements: [], sanctions: [], incidents: [], recentInteractions: [], ongoingNegotiations: [], baseline: { applied: true, source: 'generated' } }), lastUpdatedMonth: month, revision: 0 };
    rel.baseline ||= {};
    rel.baseline.applied = true;
    rel.baseline.scalarAnchor ??= rel.scalar || 0;
    world.diplomacy.relationships[key] = rel;
  }
  rel.dimensions ||= { political: 0, economic: 0, security: 0, publicPosition: 0, treatyCommitments: 0 };
  const directScalar = Number.isFinite(changes.scalar) ? changes.scalar : null;
  for (const dim of RELATIONSHIP_DIMENSIONS) {
    if (Number.isFinite(changes[dim])) rel.dimensions[dim] = clamp(Number(rel.dimensions[dim]) + changes[dim], -100, 100);
  }
  if (directScalar != null) {
    const clamped = clamp(directScalar, -100, 100);
    rel.dimensions.political = clamp(rel.dimensions.political + (clamped - (rel.dimensions.political || 0)) * 0.5, -100, 100);
  }
  const scalar = relationScalar(rel.dimensions);
  rel.scalar = Math.round(clamp(scalar, -100, 100) * 10) / 10;
  rel.lastUpdatedMonth = month || world.clock?.date?.slice(0, 7) || rel.lastUpdatedMonth || null;
  rel.revision = (rel.revision || 0) + 1;
  if (reason) {
    rel.recentInteractions ||= [];
    rel.recentInteractions.push({ month: rel.lastUpdatedMonth, type: 'adjustment', summary: reason, changes: { ...changes } });
    if (rel.recentInteractions.length > 20) rel.recentInteractions.splice(0, rel.recentInteractions.length - 20);
  }
  for (const [a, b] of [[String(countryId), String(otherId)], [String(otherId), String(countryId)]]) {
    const c = world.countries[a];
    if (!c?.diplomacy) continue;
    c.diplomacy.relations ||= {};
    c.diplomacy.relations[b] = rel.scalar;
    c.diplomacy.relationDimensions ||= {};
    c.diplomacy.relationDimensions[b] = { ...rel.dimensions };
  }
  return rel;
}

export function initializeWorldDiplomacy(world) {
  return applyBaselineRelationships(world);
}
