import { SYSTEM_DEFINITIONS, classifyPoliticalSystem, iso3ForCountry } from './world-baseline.js?v=2';
import { adjustRelationship } from './diplomacy.js?v=14';

const REGIME_DATA_URL = 'https://ourworldindata.org/grapher/political-regime.csv?v=1&csvType=full&useColumnShortNames=false';
const ELECTORAL_REGIMES = new Set(['Electoral democracy', 'Liberal democracy', 'Electoral autocracy']);
const SYSTEM_KEYS = new Set(Object.keys(SYSTEM_DEFINITIONS));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const FORM_TO_SYSTEM = Object.freeze({
  'Presidential republic': 'presidential',
  'Parliamentary republic': 'parliamentary',
  'Semi-presidential republic': 'semi-presidential',
  'Constitutional monarchy': 'constitutional-monarchy',
  'Absolute monarchy': 'absolute-monarchy',
  'Single-party government': 'one-party',
  'Military government': 'transitional',
  'Other / unspecified': 'parliamentary'
});

const SYSTEM_PROCEDURES = Object.freeze({
  presidential: {
    executive: 'president',
    headOfStateMethod: 'popular-election',
    headOfGovernmentMethod: 'same-as-head-of-state',
    primaryRace: 'presidential',
    legislativeMethod: 'single-member-districts',
    coalitionRule: 'president-party',
    description: 'The president is elected directly and serves as both head of state and head of government; the legislature is elected separately.'
  },
  'semi-presidential': {
    executive: 'dual',
    headOfStateMethod: 'popular-election',
    headOfGovernmentMethod: 'parliamentary-confidence',
    primaryRace: 'presidential',
    legislativeMethod: 'mixed-member-proportional',
    coalitionRule: 'parliamentary-majority',
    description: 'The president is elected directly, while the prime minister must command parliamentary confidence after legislative elections.'
  },
  parliamentary: {
    executive: 'parliament',
    headOfStateMethod: 'indirect-or-ceremonial',
    headOfGovernmentMethod: 'parliamentary-confidence',
    primaryRace: 'legislative',
    legislativeMethod: 'party-list-proportional',
    coalitionRule: 'parliamentary-majority',
    description: 'Voters elect the parliament; the parliament determines the prime minister and government.'
  },
  'constitutional-monarchy': {
    executive: 'parliament',
    headOfStateMethod: 'hereditary-succession',
    headOfGovernmentMethod: 'parliamentary-confidence',
    primaryRace: 'legislative',
    legislativeMethod: 'party-list-proportional',
    coalitionRule: 'parliamentary-majority',
    description: 'The monarch remains hereditary head of state; the elected parliament determines the prime minister and government.'
  },
  'absolute-monarchy': {
    executive: 'monarch',
    headOfStateMethod: 'hereditary-succession',
    headOfGovernmentMethod: 'same-as-head-of-state',
    primaryRace: 'none',
    legislativeMethod: 'appointed',
    coalitionRule: 'none',
    description: 'The monarch is hereditary head of state and government; no competitive national election is scheduled by the constitutional system.'
  },
  'one-party': {
    executive: 'party-state',
    headOfStateMethod: 'party-or-appointed',
    headOfGovernmentMethod: 'party-or-appointed',
    primaryRace: 'none',
    legislativeMethod: 'controlled-or-appointed',
    coalitionRule: 'ruling-party',
    description: 'Leadership succession is controlled by the ruling party and state institutions rather than competitive multiparty elections.'
  },
  theocratic: {
    executive: 'theocratic',
    headOfStateMethod: 'clerical-selection',
    headOfGovernmentMethod: 'appointed-or-restricted',
    primaryRace: 'none',
    legislativeMethod: 'restricted-or-appointed',
    coalitionRule: 'none',
    description: 'The supreme religious authority is selected through clerical institutions; elections, where held, are restricted and not competitive multiparty contests.'
  },
  transitional: {
    executive: 'interim',
    headOfStateMethod: 'appointed-or-transitional',
    headOfGovernmentMethod: 'appointed-or-transitional',
    primaryRace: 'constituent',
    legislativeMethod: 'transitional',
    coalitionRule: 'none',
    description: 'Interim authorities govern pending a constitutional process; no automatic competitive election is assumed.'
  }
});

const CABINET_PORTFOLIOS = Object.freeze([
  ['finance', 'Finance'],
  ['foreign-affairs', 'Foreign Affairs'],
  ['defense', 'Defense'],
  ['interior', 'Interior'],
  ['justice', 'Justice'],
  ['education', 'Education'],
  ['health', 'Health'],
  ['trade', 'Trade & Industry'],
  ['energy', 'Energy'],
  ['agriculture', 'Agriculture'],
  ['infrastructure', 'Infrastructure'],
  ['science', 'Science & Technology'],
  ['welfare', 'Social Welfare']
]);

function hashText(text) {
  let hash = 2166136261;
  for (const character of String(text)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function jitter(seed) {
  return ((hashText(seed) % 10000) / 10000 - 0.5) * 2;
}

function parseCsvRow(line) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') { cell += '"'; index += 1; }
    else if (character === '"') quoted = !quoted;
    else if (character === ',' && !quoted) { cells.push(cell); cell = ''; }
    else cell += character;
  }
  cells.push(cell);
  return cells;
}

function addYearsDate(date, years) {
  const base = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(base.getTime())) return `${Number(String(date).slice(0, 4)) + (Number(years) || 4)}${String(date).slice(4, 10)}`;
  base.setUTCFullYear(base.getUTCFullYear() + (Number(years) || 4));
  return base.toISOString().slice(0, 10);
}

function toDateString(value) {
  if (!value) return null;
  const text = String(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : (/^\d{4}-\d{2}$/.test(text) ? `${text}-01` : null);
}

function isElectoral(regime) {
  return ELECTORAL_REGIMES.has(regime);
}

export function applyPoliticalRegimeCsv(models, csv, baselineYear = 2025) {
  const lines = String(csv || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) throw new Error('Political regime dataset is empty');
  const headers = parseCsvRow(lines[0]);
  const entityIndex = headers.indexOf('Entity');
  const codeIndex = headers.indexOf('Code');
  const yearIndex = headers.indexOf('Year');
  const regimeIndex = headers.findIndex((header, index) => index > yearIndex && !['Entity', 'Code', 'Year'].includes(header));
  if (codeIndex < 0 || yearIndex < 0 || regimeIndex < 0) throw new Error('Political regime dataset has an unexpected column layout');
  const modelByIso3 = new Map([...models].filter((country) => country.identity.iso3).map((country) => [country.identity.iso3.toUpperCase(), country]));
  const latest = new Map();
  for (const line of lines.slice(1)) {
    const row = parseCsvRow(line);
    const iso3 = row[codeIndex]?.trim().toUpperCase();
    const year = Number(row[yearIndex]);
    const label = row[regimeIndex]?.trim();
    if (!iso3 || !label || label === 'NA' || !Number.isFinite(year) || year > baselineYear || !modelByIso3.has(iso3)) continue;
    if (!latest.has(iso3) || latest.get(iso3).year < year) latest.set(iso3, { year, label });
  }
  for (const [iso3, record] of latest) {
    const government = modelByIso3.get(iso3).government;
    if (government.regimeYear == null) {
      government.regimeClassification = record.label;
      government.politicalSystem = record.label;
      government.regimeYear = record.year;
      government.regimeSource = 'V-Dem (2026), processed by Our World in Data';
    }
    government.simulatedRegime ??= government.regimeClassification || record.label;
  }
  return { matchedCountries: latest.size, totalCountries: modelByIso3.size, baselineYear };
}

export async function loadPoliticalBaselines(models, fetcher = fetch) {
  const response = await fetcher(REGIME_DATA_URL);
  if (!response.ok) throw new Error(`Our World in Data returned ${response.status}`);
  return applyPoliticalRegimeCsv(models, await response.text());
}

export function setGovernmentForm(country, form) {
  const forms = ['Presidential republic', 'Parliamentary republic', 'Semi-presidential republic', 'Constitutional monarchy', 'Absolute monarchy', 'Single-party government', 'Military government', 'Other / unspecified'];
  if (!forms.includes(form)) throw new TypeError('Choose a listed government form');
  country.government.formOfGovernment = form;
  return form;
}

export function createPoliticalParty(country, name, leader, ideology) {
  const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
  const cleanLeader = String(leader || '').trim().replace(/\s+/g, ' ');
  if (cleanName.length < 2 || cleanName.length > 40 || cleanLeader.length < 2 || cleanLeader.length > 40) throw new Error('Enter party and leader names between 2 and 40 characters.');
  if (!Number.isFinite(ideology)) throw new TypeError('Party platform must be a number');
  if (country.government.parties.some((party) => party.name.toLocaleLowerCase() === cleanName.toLocaleLowerCase())) throw new Error('A party with that name already exists.');
  const parties = country.government.parties;
  let index = parties.length + 1;
  let id = `party-${country.id}-${index}`;
  while (parties.some((item) => item.id === id)) { index += 1; id = `party-${country.id}-${index}`; }
  const party = {
    id, name: cleanName, leader: cleanLeader, ideology: clamp(ideology, -100, 100), ideologyPosition: clamp(ideology, -100, 100),
    supportPct: parties.length ? 0 : 100, baseSupportPct: parties.length ? 0 : 100, seats: 0, foundedYear: null, termsWon: 0, leaderModeled: false,
    source: 'Player-registered party', modeled: false, eligible: true,
    unrepresentedUntilElection: parties.length > 0
  };
  parties.push(party);
  if (parties.length === 1) {
    country.government.coalitionPartyIds = [party.id];
    country.government.leader = party.leader;
  } else {
    const total = parties.length;
    for (const item of parties) item.supportPct = 100 / total;
  }
  ensurePartyModels(country, null);
  country.government.history.push({ type: 'party-founded', partyId: party.id, name: party.name, leader: party.leader, source: 'player-registration' });
  return party;
}

/* ------------------------------------------------------------------ */
/* Constitutional systems, election calendars and procedures            */
/* ------------------------------------------------------------------ */

export function getElectionSystem(country) {
  const government = country?.government || {};
  if (SYSTEM_KEYS.has(government.politicalSystem)) return government.politicalSystem;
  if (SYSTEM_KEYS.has(government.type)) return government.type;
  if (FORM_TO_SYSTEM[government.formOfGovernment]) return FORM_TO_SYSTEM[government.formOfGovernment];
  const iso = iso3ForCountry(country);
  if (iso) return classifyPoliticalSystem(iso);
  return 'parliamentary';
}

export function getElectionProcedure(country) {
  const government = country?.government || {};
  const system = getElectionSystem(country);
  const definition = SYSTEM_DEFINITIONS[system] || SYSTEM_DEFINITIONS.parliamentary;
  const procedure = SYSTEM_PROCEDURES[system] || SYSTEM_PROCEDURES.parliamentary;
  const regime = government.simulatedRegime || government.regimeClassification || '';
  const competitiveRegime = !regime || isElectoral(regime);
  const competitive = Boolean(definition.competitive && competitiveRegime);
  const primaryRace = procedure.primaryRace;
  const calendarRace = (government.electionCalendar || []).find((race) => race.type === primaryRace)
    || (government.electionCalendar || []).find((race) => race.type !== 'none');
  return {
    system,
    systemLabel: government.politicalSystemLabel || definition.label,
    competitive,
    constitutionalCompetitive: Boolean(definition.competitive),
    regimeCompetitive: competitiveRegime,
    headOfStateTitle: government.headOfState?.title || definition.headOfState,
    headOfGovernmentTitle: government.headOfGovernment?.title || definition.headOfGovernment,
    executive: procedure.executive,
    headOfStateMethod: procedure.headOfStateMethod,
    headOfGovernmentMethod: procedure.headOfGovernmentMethod,
    electionType: definition.electionType || procedure.primaryRace,
    primaryRace,
    legislativeMethod: government.electionCalendar?.find((race) => race.type === 'legislative')?.method || procedure.legislativeMethod,
    coalitionRule: procedure.coalitionRule,
    termYears: calendarRace?.termYears || definition.termYears || 4,
    description: procedure.description
  };
}

function makeRace(country, overrides = {}) {
  const government = country.government;
  const procedure = getElectionProcedure(country);
  const def = SYSTEM_DEFINITIONS[procedure.system] || SYSTEM_DEFINITIONS.parliamentary;
  return {
    id: overrides.id || `race-${overrides.type || procedure.primaryRace || 'legislative'}`,
    type: overrides.type || procedure.primaryRace || 'legislative',
    office: overrides.office || (overrides.type === 'presidential' ? procedure.headOfStateTitle : (government.legislature || 'Legislature')),
    lastDate: overrides.lastDate || null,
    nextDate: overrides.nextDate || null,
    termYears: overrides.termYears ?? def.termYears ?? 4,
    method: overrides.method || (overrides.type === 'presidential' ? 'popular-vote' : procedure.legislativeMethod),
    competitive: overrides.competitive ?? (def.competitive && procedure.regimeCompetitive),
    status: overrides.status || (overrides.nextDate ? 'scheduled' : 'not-scheduled'),
    confidence: overrides.confidence || 'low',
    source: overrides.source || 'Derived from constitutional system and term length',
    electionRound: overrides.electionRound || 0,
    ...overrides
  };
}

export function ensureElectionCalendar(country) {
  const government = country.government;
  if (!Array.isArray(government.electionCalendar)) government.electionCalendar = [];
  if (!government.electionCalendar.length) {
    const procedure = getElectionProcedure(country);
    const nextDate = toDateString(government.nextElectionDate);
    const lastDate = toDateString(government.lastElectionDate);
    if (nextDate) {
      const type = government.nextElectionType && government.nextElectionType !== 'none' ? government.nextElectionType : procedure.primaryRace;
      government.electionCalendar.push(makeRace(country, {
        id: `race-${type}`,
        type: type === 'none' && procedure.primaryRace !== 'none' ? procedure.primaryRace : type,
        office: type === 'presidential' ? procedure.headOfStateTitle : (government.legislature || 'Legislature'),
        lastDate,
        nextDate,
        termYears: government.electionCycleYears || procedure.termYears,
        method: type === 'presidential' ? 'popular-vote' : procedure.legislativeMethod,
        competitive: procedure.constitutionalCompetitive,
        status: 'scheduled',
        confidence: 'low'
      }));
    } else if (procedure.primaryRace !== 'none' && procedure.constitutionalCompetitive) {
      const term = procedure.termYears;
      const start = lastDate || toDateString(government.headOfGovernment?.since) || toDateString(government.headOfState?.since);
      const derivedNext = start ? addYearsDate(start, term) : null;
      government.electionCalendar.push(makeRace(country, {
        id: `race-${procedure.primaryRace}`,
        type: procedure.primaryRace,
        office: procedure.primaryRace === 'presidential' ? procedure.headOfStateTitle : (government.legislature || 'Legislature'),
        lastDate: start,
        nextDate: derivedNext,
        termYears: term,
        method: procedure.primaryRace === 'presidential' ? 'popular-vote' : procedure.legislativeMethod,
        competitive: procedure.regimeCompetitive,
        status: derivedNext ? 'estimated' : 'estimated',
        confidence: 'low'
      }));
    } else {
      government.electionCalendar.push(makeRace(country, {
        id: 'race-none',
        type: 'none',
        office: procedure.system === 'absolute-monarchy' ? 'Throne / succession' : 'Legislature',
        nextDate: null,
        termYears: null,
        method: procedure.executive === 'monarch' ? 'hereditary-succession' : 'controlled-or-appointed',
        competitive: false,
        status: 'not-scheduled',
        confidence: 'medium',
        source: 'Constitutional system classification'
      }));
    }
  }
  for (const race of government.electionCalendar) {
    race.id ||= `race-${race.type || 'legislative'}-${race.nextDate || race.lastDate || 'unscheduled'}`;
    race.type ||= race.type === 'none' ? 'none' : 'legislative';
    race.termYears = race.termYears ?? null;
    race.competitive = race.competitive !== false && race.type !== 'none';
    race.status ||= race.nextDate ? 'scheduled' : 'not-scheduled';
  }
  return government.electionCalendar;
}

function upcomingRace(calendar) {
  return calendar
    .filter((race) => race.competitive !== false && race.type !== 'none' && race.nextDate)
    .sort((a, b) => String(a.nextDate).localeCompare(String(b.nextDate)))[0] || null;
}

export function syncNextElection(country) {
  const government = country.government;
  const calendar = ensureElectionCalendar(country);
  const next = upcomingRace(calendar);
  if (next) {
    government.nextElectionDate = next.nextDate;
    government.nextElectionType = next.type;
    government.electionCycleYears = next.termYears || government.electionCycleYears || null;
  } else {
    government.nextElectionDate = null;
    government.nextElectionType = 'none';
    if (!getElectionProcedure(country).constitutionalCompetitive) government.electionCycleYears = null;
  }
  return next;
}

export function getElectionCalendar(country) {
  const calendar = ensureElectionCalendar(country);
  return {
    procedure: getElectionProcedure(country),
    calendar: calendar.map((race) => ({ ...race })),
    nextElection: upcomingRace(calendar) ? { ...upcomingRace(calendar) } : null
  };
}

export function setElectionCycle(country, years, currentDate) {
  if (!Number.isInteger(years) || years < 2 || years > 7) throw new RangeError('Election interval must be between 2 and 7 years');
  const date = new Date(`${currentDate}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime())) throw new TypeError('Election date is invalid');
  date.setUTCFullYear(date.getUTCFullYear() + years);
  const nextDate = date.toISOString().slice(0, 10);
  const government = country.government;
  const calendar = ensureElectionCalendar(country);
  const procedure = getElectionProcedure(country);
  const fallbackType = procedure.system === 'semi-presidential' ? 'legislative' : procedure.primaryRace;
  const preferredType = government.nextElectionType && government.nextElectionType !== 'none' ? government.nextElectionType : fallbackType;
  let race = calendar.find((item) => item.type === preferredType && item.type !== 'none' && item.competitive !== false)
    || calendar.find((item) => item.type !== 'none' && item.competitive !== false);
  if (!race) {
    race = makeRace(country, {
      id: `race-${preferredType === 'none' ? 'legislative' : preferredType}`,
      type: preferredType === 'none' ? 'legislative' : preferredType,
      nextDate,
      termYears: years,
      competitive: procedure.regimeCompetitive,
      status: 'scheduled'
    });
    calendar.push(race);
  }
  race.nextDate = nextDate;
  race.termYears = years;
  race.status = 'scheduled';
  if (race.type === 'none') race.type = 'legislative';
  race.competitive = true;
  government.electionCycleYears = years;
  government.nextElectionDate = nextDate;
  government.nextElectionType = race.type;
  return government.nextElectionDate;
}

/* ------------------------------------------------------------------ */
/* Election outcome model                                              */
/* ------------------------------------------------------------------ */

function ideologyScore(party) {
  if (Number.isFinite(party?.ideology)) return clamp(party.ideology, -100, 100);
  const label = String(party?.ideology || '').toLowerCase();
  if (/reform|social|liberal|green|progressive|labour|labor/.test(label)) return -20;
  if (/conservative|market|business|right/.test(label)) return 24;
  if (/national|populist|sovereign/.test(label)) return 35;
  if (/ruling|one-party|state/.test(label)) return 40;
  return 0;
}

function partyOppositionScore(party) {
  return Math.max(0.2, Number.isFinite(party.supportPct) ? party.supportPct : 0);
}

function eligibleParties(country) {
  const government = country.government;
  const parties = (government.parties || []).filter((party) => party && party.eligible !== false && !party.banned);
  return parties;
}

function candidateFor(country, party, type) {
  const government = country.government;
  if (type === 'presidential') {
    const hos = government.headOfState;
    if (hos?.name && hos.party && hos.party === party.name) return { name: hos.name, modeled: false };
    const hog = government.headOfGovernment;
    if (hog?.name && (government.leaderParty === party.name || hog.party === party.name) && (party.leader === hog.name || !party.leader)) {
      return { name: hog.name, modeled: false };
    }
  }
  if (party.leader) return { name: party.leader, modeled: Boolean(party.leaderModeled) };
  return { name: `${party.name} nominee`, modeled: true };
}

function modeledSeatTotal(country) {
  const government = country.government;
  const known = Number(government.parliament?.seats);
  if (Number.isFinite(known) && known > 0) return { seats: Math.round(known), modeled: false };
  const population = Number(country.population?.total);
  let seats;
  if (Number.isFinite(population) && population > 0) {
    seats = Math.round(Math.cbrt(population) * 0.65 / 10) * 10;
  } else {
    seats = 120 + (hashText(`${country.id}:seats`) % 14) * 10;
  }
  return { seats: clamp(seats || 120, 60, 600), modeled: true };
}

function allocateSeats(results, totalSeats, method) {
  const text = String(method || 'proportional').toLowerCase();
  const majoritarian = /first-past|plurality|majority|single-member|ranked-choice|two-round/.test(text);
  const mixed = /mixed/.test(text);
  const proportional = !majoritarian && !mixed || /proportional/.test(text) && !/mixed/.test(text);
  const threshold = proportional && !/mixed/.test(text) ? 5 : 0;
  const eligible = results.map((item) => ({ ...item, seatScore: item.votePct < threshold ? 0 : Math.pow(item.votePct, majoritarian ? 1.4 : (mixed ? 1.12 : 1)) }));
  const floorTotal = eligible.reduce((sum, item) => sum + item.seatScore, 0);
  if (floorTotal <= 0) {
    const top = eligible.reduce((best, item) => item.votePct > best.votePct ? item : best, eligible[0]);
    if (top) top.seatScore = 1;
  }
  const scoreTotal = eligible.reduce((sum, item) => sum + item.seatScore, 0) || 1;
  let remaining = totalSeats;
  let seatsAssigned = 0;
  for (const item of eligible) {
    const exact = item.seatScore / scoreTotal * totalSeats;
    item.seats = Math.floor(exact);
    item.remainder = exact - item.seats;
    seatsAssigned += item.seats;
  }
  remaining = totalSeats - seatsAssigned;
  const byRemainder = [...eligible].sort((a, b) => (b.remainder || 0) - (a.remainder || 0) || b.votePct - a.votePct);
  for (let index = 0; index < byRemainder.length && remaining > 0; index += 1) {
    byRemainder[index].seats += 1;
    remaining -= 1;
  }
  // Single-party majority if rounding left no seats at all for a one-horse field.
  const totalCheck = eligible.reduce((sum, item) => sum + item.seats, 0);
  if (totalCheck === 0 && eligible[0]) eligible[0].seats = totalSeats;
  const seatByParty = new Map(eligible.map((item) => [item.partyId, item.seats || 0]));
  for (const item of results) item.seats = seatByParty.get(item.partyId) || 0;
  return results;
}

function computeOutcome(country, date, { type, method, office, race, early = false, worldState = null } = {}) {
  const government = country.government;
  const procedure = getElectionProcedure(country);
  const parties = eligibleParties(country);
  const electionType = type || government.nextElectionType || procedure.primaryRace || 'legislative';
  const electionMethod = method || race?.method || (electionType === 'presidential' ? 'popular-vote' : procedure.legislativeMethod);
  const electorate = Number.isFinite(government.electorateIdeology) ? government.electorateIdeology : 0;
  const approval = Number.isFinite(government.approval) ? government.approval : 50;
  const stability = Number.isFinite(government.stability) ? government.stability : 50;
  const economy = country.economy || {};
  const inflation = Number.isFinite(economy.inflation) ? economy.inflation : 2;
  const unemployment = Number.isFinite(economy.unemployment) ? economy.unemployment : 5;
  const growth = Number.isFinite(economy.growth) ? economy.growth : 0;
  const services = ((country.development?.policyOutcomes?.healthCapacity || 0) + (country.development?.policyOutcomes?.humanCapital || 0)) * 0.001;
  const nationalMood = growth * 0.9 - Math.max(0, inflation - 3) * 0.5 - Math.max(0, unemployment - 5) * 0.7 + (stability - 50) * 0.08 + services * 0.5;
  const incumbentIds = new Set((government.coalitionPartyIds || []).map(String));
  const currentHos = government.headOfState?.name || null;
  const currentHog = government.headOfGovernment?.name || government.leader || null;
  const totalSupport = parties.reduce((sum, party) => sum + partyOppositionScore(party), 0) || 1;

  const adjusted = parties.map((party) => {
    const support = partyOppositionScore(party) / totalSupport * 100;
    const partyCandidate = candidateFor(country, party, electionType);
    const isIncumbent = incumbentIds.has(String(party.id))
      || (electionType === 'presidential' && Boolean(currentHos) && (party.leader === currentHos || (government.headOfState?.party && government.headOfState.party === party.name)))
      || (electionType !== 'presidential' && Boolean(currentHog) && (party.leader === currentHog || government.leaderParty === party.name));
    const proximity = (100 - Math.abs(ideologyScore(party) - electorate)) * 0.05 * Math.min(1, support / 4);
    const incumbentEffect = isIncumbent ? ((approval - 50) * 0.38 + (stability - 50) * 0.12 + nationalMood * 1.5) : 0;
    const turnoutVolatility = jitter(`${country.id}:${date}:${electionType}:${party.id}`) * 2;
    const score = Math.max(0.2, support + incumbentEffect + proximity + turnoutVolatility);
    return { party, partyId: party.id, partyName: party.name, candidate: partyCandidate.name, modeledCandidate: partyCandidate.modeled, isIncumbent, score, support, proximity };
  });

  const scoreTotal = adjusted.reduce((sum, item) => sum + item.score, 0) || 1;
  const results = adjusted.map((item) => ({ ...item, votePct: item.score / scoreTotal * 100, seats: 0 }));
  const turnoutPct = clamp(
    46 + (approval - 50) * 0.25 + (stability - 50) * 0.15 + (electionType === 'presidential' ? 4 : 0) - Math.max(0, unemployment - 8) * 0.3 + jitter(`${country.id}:${date}:turnout`) * 2.5,
    early ? 32 : 38,
    92
  );

  if (electionType === 'presidential') {
    const twoRound = /two-round|runoff/i.test(electionMethod);
    const sorted = [...results].sort((a, b) => b.votePct - a.votePct);
    let wentToRunoff = false;
    if (twoRound && sorted[0] && sorted[1] && sorted[0].votePct < 50) {
      wentToRunoff = true;
      const finalists = sorted.slice(0, 2);
      const others = sorted.slice(2);
      let first = finalists[0].votePct;
      let second = finalists[1].votePct;
      for (const other of others) {
        const distanceA = Math.abs(ideologyScore(other.party) - ideologyScore(finalists[0].party));
        const distanceB = Math.abs(ideologyScore(other.party) - ideologyScore(finalists[1].party));
        const toA = distanceA <= distanceB ? 0.62 : 0.38;
        first += other.votePct * toA;
        second += other.votePct * (1 - toA);
      }
      const finalTotal = first + second || 1;
      finalists[0].votePct = first / finalTotal * 100;
      finalists[1].votePct = second / finalTotal * 100;
      finalists[0].runoff = true;
      finalists[1].runoff = true;
      results.length = 0;
      results.push(finalists[0], finalists[1], ...others.map((item) => ({ ...item, votePct: item.votePct * 0.25 })));
    }
    results.sort((a, b) => b.votePct - a.votePct);
    const winner = results[0];
    winner.termsWonCandidate = true;
    return {
      type: electionType,
      office: office || procedure.headOfStateTitle,
      method: electionMethod,
      system: procedure.system,
      systemLabel: procedure.systemLabel,
      turnoutPct,
      totalSeats: 0,
      seatsModeled: true,
      results,
      winner,
      round: wentToRunoff ? 2 : 1,
      coalitionPartyIds: [winner.partyId],
      coalitionSeats: 0,
      majority: true,
      electorateIdeology: electorate,
      conditions: { approval, stability, inflation, unemployment, growth, nationalMood },
      early: Boolean(early)
    };
  }

  // Legislative / constituent vote: translate votes into seats for the elected chamber.
  const totalSeatsInfo = modeledSeatTotal(country);
  const totalSeats = totalSeatsInfo.seats;
  if (results.length === 1) {
    results[0].votePct = 100;
    results[0].seats = totalSeats;
  } else {
    allocateSeats(results, totalSeats, electionMethod);
  }
  results.sort((a, b) => (b.seats - a.seats) || (b.votePct - a.votePct));
  const winner = results[0];
  const majorityThreshold = totalSeats / 2;
  const coalition = [winner.partyId];
  let coalitionSeats = winner.seats || 0;
  if (winner.seats <= majorityThreshold) {
    for (const item of results.slice(1)) {
      if (coalitionSeats > majorityThreshold) break;
      if (!item.seats) continue;
      coalition.push(item.partyId);
      coalitionSeats += item.seats;
    }
  }
  return {
    type: electionType,
    office: office || government.legislature || 'Legislature',
    method: electionMethod,
    system: procedure.system,
    systemLabel: procedure.systemLabel,
    turnoutPct,
    totalSeats,
    seatsModeled: totalSeatsInfo.modeled,
    results,
    winner,
    round: 1,
    coalitionPartyIds: coalition,
    coalitionSeats,
    majority: coalitionSeats > majorityThreshold,
    electorateIdeology: electorate,
    conditions: { approval, stability, inflation, unemployment, growth, nationalMood },
    early: Boolean(early)
  };
}

/* ------------------------------------------------------------------ */
/* Government formation, cabinet and diplomatic effects                 */
/* ------------------------------------------------------------------ */

function assignCabinetParties(coalitionParties, totalSeats) {
  const sorted = [...coalitionParties].sort((a, b) => (b.seats || 0) - (a.seats || 0));
  if (!sorted.length) return [];
  const assignments = [];
  const slots = new Map(sorted.map((party) => [party.id, 0]));
  const seatTotal = sorted.reduce((sum, party) => sum + Math.max(1, party.seats || 0), 0) || sorted.length;
  for (let index = 0; index < CABINET_PORTFOLIOS.length; index += 1) {
    let best = sorted[0];
    let bestDeficit = -Infinity;
    for (const party of sorted) {
      const expected = (Math.max(1, party.seats || 0) / seatTotal) * CABINET_PORTFOLIOS.length;
      const deficit = expected - (slots.get(party.id) || 0);
      if (deficit > bestDeficit) { bestDeficit = deficit; best = party; }
    }
    slots.set(best.id, (slots.get(best.id) || 0) + 1);
    const [key, label] = CABINET_PORTFOLIOS[index];
    assignments.push({
      portfolio: key,
      title: `Minister of ${label}`,
      partyId: best.id,
      partyName: best.name,
      partyLeader: best.leader || null,
      source: 'Modeled party allocation after election',
      confidence: 'modeled',
      namedIndividual: false
    });
  }
  return assignments;
}

export function formCabinet(country, options = {}) {
  const government = country.government;
  const {
    month = null,
    date = null,
    electionId = null,
    electionType = null,
    system = getElectionSystem(country),
    coalitionPartyIds = government.coalitionPartyIds || [],
    formedBy = 'election'
  } = options;
  const parties = government.parties || [];
  const coalitionIds = coalitionPartyIds.map(String);
  let coalitionParties = parties.filter((party) => coalitionIds.includes(String(party.id)));
  if (!coalitionParties.length) {
    const leaderParty = parties.find((party) => party.name === government.leaderParty || party.leader === government.leader)
      || parties.find((party) => party.id === government.coalitionPartyIds?.[0]) || parties[0];
    if (leaderParty) coalitionParties = [leaderParty];
  }
  const totalSeats = Number(government.parliament?.seats) || Number(government.electionResults?.[0]?.totalSeats) || 0;
  const ministers = assignCabinetParties(coalitionParties, totalSeats);
  const cabinet = {
    id: `cabinet-${country.id}-${(government.cabinetHistory?.length || 0) + 1}`,
    formedMonth: month || (date ? String(date).slice(0, 7) : null),
    formedDate: date || null,
    electionId,
    electionType,
    system,
    formedBy,
    coalitionPartyIds: coalitionParties.map((party) => party.id),
    ministers,
    source: 'Modeled cabinet formation — portfolios assigned by party seat weight; no individual minister names are asserted where reliable 2026 data is unavailable',
    confidence: 'modeled'
  };
  government.cabinet = cabinet;
  if (!Array.isArray(government.cabinetHistory)) government.cabinetHistory = [];
  government.cabinetHistory.push({
    id: cabinet.id,
    formedMonth: cabinet.formedMonth,
    electionId,
    electionType,
    coalitionPartyIds: cabinet.coalitionPartyIds,
    partyNames: coalitionParties.map((party) => party.name),
    ministerCount: ministers.length,
    source: cabinet.source,
    confidence: 'modeled'
  });
  if (government.cabinetHistory.length > 20) government.cabinetHistory.splice(0, government.cabinetHistory.length - 20);
  return cabinet;
}

function officeRecord(previous, fields) {
  const party = fields.party || previous?.party || null;
  return {
    ...(previous || {}),
    name: fields.name,
    title: fields.title || previous?.title || null,
    office: fields.office || previous?.office || null,
    since: fields.since || fields.date || previous?.since || null,
    party,
    parties: party ? [party] : (previous?.parties || []),
    source: 'Simulated national election',
    confidence: 'simulated',
    electionId: fields.electionId || null,
    modeledCandidate: Boolean(fields.modeledCandidate)
  };
}

function applyOutcome(country, outcome, date, { worldState = null, early = false, electionId = null } = {}) {
  const government = country.government;
  const procedure = getElectionProcedure(country);
  const previousLeader = government.leader || null;
  const previousHos = government.headOfState?.name || null;
  const previousHog = government.headOfGovernment?.name || previousLeader;
  const previousLeaderPartyName = government.leaderParty || null;
  const winnerParty = government.parties.find((party) => party.id === outcome.winner.partyId);
  if (!winnerParty) return { leadershipChanged: false, changedOffice: null };

  let changedOffice = null;
  let newLeader = previousLeader;
  let newHos = previousHos;
  let newHog = previousHog;

  if (outcome.type === 'presidential') {
    if (outcome.system === 'presidential' || outcome.system === 'semi-presidential') {
      const hosTitle = procedure.headOfStateTitle;
      government.headOfState = officeRecord(government.headOfState, {
        name: outcome.winner.candidate,
        title: hosTitle,
        office: 'head-of-state',
        since: date,
        party: winnerParty.name,
        electionId,
        modeledCandidate: outcome.winner.modeledCandidate
      });
      newHos = outcome.winner.candidate;
      changedOffice = changedOffice || 'head-of-state';
      if (outcome.system === 'presidential') {
        government.headOfGovernment = officeRecord(government.headOfGovernment, {
          name: outcome.winner.candidate,
          title: procedure.headOfGovernmentTitle,
          office: 'head-of-government',
          since: date,
          party: winnerParty.name,
          electionId,
          modeledCandidate: outcome.winner.modeledCandidate
        });
        government.leader = outcome.winner.candidate;
        government.leaderTitle = government.headOfGovernment.title;
        government.leaderParty = winnerParty.name;
        newHog = outcome.winner.candidate;
        newLeader = outcome.winner.candidate;
        changedOffice = 'head-of-government';
        government.coalitionPartyIds = [winnerParty.id];
      }
    }
  } else if (outcome.type === 'legislative' || outcome.type === 'constituent') {
    const seatsModeled = Boolean(outcome.seatsModeled);
    government.parliament = {
      ...(government.parliament || {}),
      name: government.parliament?.name || government.legislature || outcome.office || 'Parliament',
      system: outcome.system === 'presidential' ? 'presidential' : outcome.system === 'constitutional-monarchy' ? 'parliamentary-monarchy' : 'parliamentary',
      seats: outcome.totalSeats,
      seatsModeled,
      composition: outcome.results.map((item) => ({ partyId: item.partyId, partyName: item.partyName, seats: item.seats, votePct: item.votePct })),
      lastElectionDate: date,
      lastElectionType: outcome.type,
      source: 'Simulated election result',
      confidence: 'simulated',
      compositionStatus: 'simulated',
      seatsUnknown: false,
      updatedMonth: String(date).slice(0, 7),
      representation: {
        totalSeats: outcome.totalSeats,
        modeled: outcome.seatsModeled,
        composition: outcome.results.map((item) => ({ partyId: item.partyId, partyName: item.partyName, seats: item.seats, votePct: item.votePct, seatsUnknown: false })),
        updatedMonth: String(date).slice(0, 7),
        source: 'Simulated election result',
        confidence: 'simulated',
        sourceKind: 'simulated-election',
        signature: 'election'
      }
    };
    for (const item of outcome.results) {
      const party = government.parties.find((entry) => entry.id === item.partyId);
      if (party) party.seats = item.seats;
    }
    if (outcome.system === 'presidential' || outcome.system === 'absolute-monarchy' || outcome.system === 'one-party' || outcome.system === 'theocratic' || outcome.system === 'transitional') {
      if (outcome.system === 'presidential') {
        const presidentParty = government.parties.find((party) => party.name === government.leaderParty || party.name === government.headOfState?.party);
        if (presidentParty) government.coalitionPartyIds = [presidentParty.id];
      }
    } else {
      government.coalitionPartyIds = outcome.coalitionPartyIds;
      const pmParty = government.parties.find((party) => party.id === outcome.coalitionPartyIds[0]) || winnerParty;
      const winnerResult = outcome.results.find((item) => item.partyId === pmParty.id);
      const winnerCandidate = winnerResult?.candidate || candidateFor(country, pmParty, 'legislative').name;
      government.headOfGovernment = officeRecord(government.headOfGovernment, {
        name: winnerCandidate,
        title: procedure.headOfGovernmentTitle,
        office: 'head-of-government',
        since: date,
        party: pmParty.name,
        electionId,
        modeledCandidate: winnerResult?.modeledCandidate
      });
      government.leader = winnerCandidate;
      government.leaderTitle = government.headOfGovernment.title;
      government.leaderParty = pmParty.name;
      newHog = winnerCandidate;
      newLeader = winnerCandidate;
      changedOffice = 'head-of-government';
    }
  }

  for (const item of outcome.results) {
    const party = government.parties.find((entry) => entry.id === item.partyId);
    if (party) {
      party.supportPct = item.votePct;
      party.lastSupportPct = item.votePct;
      party.unrepresentedUntilElection = false;
      if (item.seats != null) party.seats = item.seats;
    }
  }
  winnerParty.termsWon = (winnerParty.termsWon || 0) + 1;

  // Executive office change bookkeeping.
  const leaderChanged = Boolean(newLeader && previousLeader && newLeader !== previousLeader);
  const hosChanged = Boolean(newHos && previousHos && newHos !== previousHos);
  const hogChanged = Boolean(newHog && previousHog && newHog !== previousHog);
  const leadershipChanged = leaderChanged || hogChanged || hosChanged;
  if (leadershipChanged) {
    if (leaderChanged) government.leaderSinceYear = Number(String(date).slice(0, 4));
    else if (hogChanged) government.leaderSinceYear = Number(String(government.headOfGovernment?.since || date).slice(0, 4)) || government.leaderSinceYear;
    government.history.push({
      type: 'leadership-transition',
      date,
      month: String(date).slice(0, 7),
      office: changedOffice,
      from: previousLeader,
      to: newLeader,
      previousHeadOfState: previousHos,
      headOfState: newHos,
      previousHeadOfGovernment: previousHog,
      headOfGovernment: newHog,
      partyId: winnerParty.id,
      partyName: winnerParty.name,
      reason: 'election',
      electionId
    });
  }

  government.approval = clamp((government.approval ?? 50) + (leadershipChanged ? 5 : 1), 0, 100);
  government.stability = clamp((government.stability ?? 50) + (leadershipChanged ? 2 : 1), 0, 100);
  government.lastElectionDate = date;
  government.lastElectionYear = Number(String(date).slice(0, 4));

  const raceType = outcome.type;
  const historyEntry = {
    type: 'election-held',
    date,
    month: String(date).slice(0, 7),
    early: Boolean(early),
    electionType: raceType,
    office: outcome.office,
    system: outcome.system,
    method: outcome.method,
    turnoutPct: outcome.turnoutPct,
    round: outcome.round,
    totalSeats: outcome.totalSeats,
    winnerPartyId: winnerParty.id,
    winnerCandidate: outcome.winner.candidate,
    winnerPartyName: winnerParty.name,
    leadershipChanged,
    previousLeader,
    newLeader,
    coalitionPartyIds: [...(government.coalitionPartyIds || [])],
    results: outcome.results.map((item) => ({
      partyId: item.partyId,
      candidate: item.candidate,
      modeledCandidate: Boolean(item.modeledCandidate),
      votePct: item.votePct,
      seats: item.seats
    }))
  };
  government.history.push(historyEntry);
  if (government.history.length > 400) government.history.splice(0, government.history.length - 400);
  // Once a national election has been simulated, live reference refreshes must never overwrite this country's politics.
  if (government.baseline) government.baseline.lockedFromRefresh = true;
  if (!Array.isArray(government.electionResults)) government.electionResults = [];
  government.electionResults.push({
    id: `election-${electionId || `${country.id}-${date}`}`,
    date,
    month: String(date).slice(0, 7),
    type: raceType,
    office: outcome.office,
    system: outcome.system,
    winnerPartyId: winnerParty.id,
    winnerPartyName: winnerParty.name,
    winnerCandidate: outcome.winner.candidate,
    turnoutPct: outcome.turnoutPct,
    totalSeats: outcome.totalSeats,
    seatsModeled: outcome.seatsModeled,
    round: outcome.round,
    early: Boolean(early),
    coalitionPartyIds: [...(government.coalitionPartyIds || [])],
    results: historyEntry.results
  });
  if (government.electionResults.length > 20) government.electionResults.splice(0, government.electionResults.length - 20);

  // New administrations appoint a cabinet where the system requires one.
  const requiresCabinet = outcome.type === 'presidential'
    ? outcome.system === 'presidential'
    : outcome.system !== 'presidential' || leadershipChanged;
  if (requiresCabinet) {
    const cabinet = formCabinet(country, {
      month: String(date).slice(0, 7),
      date,
      electionId,
      electionType: raceType,
      system: outcome.system,
      coalitionPartyIds: government.coalitionPartyIds,
      formedBy: 'election'
    });
    government.history.push({
      type: 'cabinet-formed',
      date,
      month: String(date).slice(0, 7),
      electionId,
      cabinetId: cabinet.id,
      partyNames: cabinet.ministers.filter((minister) => minister.partyName).map((minister) => minister.partyName).filter((name, index, list) => list.indexOf(name) === index),
      ministerCount: cabinet.ministers.length,
      system: outcome.system,
      source: cabinet.source,
      confidence: 'modeled'
    });
  }
  establishCoalitionAgreement(country, String(date).slice(0, 7), government.coalitionPartyIds || [], {
    source: 'election',
    electionId,
    electionType: raceType,
    system: outcome.system,
    totalSeats: outcome.totalSeats || government.parliament?.seats || 0,
    coalitionSeats: outcome.coalitionSeats ?? government.parliament?.seats ?? 0,
    majority: outcome.majority,
    notify: false
  });

  if (worldState) {
    const eventId = `election-${country.id}-${date}-${raceType}`;
    worldState.events ||= [];
    worldState.events.push({
      id: eventId,
      type: 'election-held',
      countryId: country.id,
      month: String(date).slice(0, 7),
      date,
      electionType: raceType,
      office: outcome.office,
      system: outcome.system,
      turnoutPct: Math.round(outcome.turnoutPct * 10) / 10,
      winnerPartyId: winnerParty.id,
      winnerPartyName: winnerParty.name,
      winnerCandidate: outcome.winner.candidate,
      leadershipChanged,
      previousLeader,
      newLeader,
      results: historyEntry.results.slice(0, 6).map((item) => ({ partyId: item.partyId, candidate: item.candidate, votePct: Math.round(item.votePct * 10) / 10, seats: item.seats }))
    });
    if (worldState.events.length > 240) worldState.events.splice(0, worldState.events.length - 240);
  }

  applyDiplomaticPolicyShift(worldState, country, outcome, {
    previousLeaderPartyName,
    previousLeader,
    previousHos,
    previousHog,
    winnerParty,
    leadershipChanged,
    date
  });
  return { leadershipChanged, changedOffice, leaderChanged, hosChanged, hogChanged };
}

function applyDiplomaticPolicyShift(worldState, country, outcome, context) {
  if (!worldState?.countries?.[country.id] || !worldState.diplomacy) return;
  if (!context.leadershipChanged) return;
  const previousParty = (country.government.parties || []).find((party) => party.name === context.previousLeaderPartyName)
    || (country.government.parties || []).find((party) => party.name !== context.winnerParty.name && party.leader === context.previousLeader);
  const oldScore = previousParty ? ideologyScore(previousParty) : 0;
  const newScore = ideologyScore(context.winnerParty);
  const difference = newScore - oldScore;
  if (Math.abs(difference) < 12) return;
  const changes = {
    political: clamp(difference * 0.07, -4, 4),
    publicPosition: clamp(difference * 0.05, -3, 3),
    economic: clamp(difference * 0.03, -2, 2)
  };
  const month = String(context.date).slice(0, 7);
  const reason = `Policy shift after ${country.identity?.name || country.name || 'national'} election (${context.winnerParty.name})`;
  for (const other of Object.values(worldState.countries)) {
    if (String(other.id) === String(country.id)) continue;
    const hasRelationship = worldState.diplomacy.relationships?.[[String(country.id), String(other.id)].sort().join(':')];
    if (!worldState.baseline?.applied && !hasRelationship) continue;
    try {
      adjustRelationship(worldState, country.id, other.id, changes, month, reason);
    } catch {
      // Older or partially migrated worlds may not have the full relationship store; the election itself remains valid.
    }
  }
}

/* ------------------------------------------------------------------ */
/* Holding elections                                                   */
/* ------------------------------------------------------------------ */

function findElectionRace(country, preferredType) {
  const calendar = ensureElectionCalendar(country);
  const type = preferredType && preferredType !== 'none' ? preferredType : null;
  return (type && calendar.find((race) => race.type === type && race.competitive !== false))
    || calendar.find((race) => race.competitive !== false && race.type !== 'none' && race.nextDate && race.nextDate === country.government.nextElectionDate)
    || upcomingRace(calendar)
    || calendar.find((race) => race.type !== 'none')
    || null;
}

export function holdElection(country, date, { early = false, worldState = null, scheduled = false, race: providedRace = null, electionType = null } = {}) {
  const government = country.government;
  const regime = government.simulatedRegime || government.regimeClassification || null;
  if (regime && !isElectoral(regime)) return { held: false, reason: 'The current regime classification does not indicate competitive multiparty elections.' };
  const procedure = getElectionProcedure(country);
  const regimeOpened = Boolean(regime && isElectoral(regime) && !procedure.constitutionalCompetitive);
  if (!procedure.constitutionalCompetitive && !regimeOpened) return { held: false, reason: 'The constitutional system does not provide for competitive national elections.' };
  const parties = eligibleParties(country);
  if (parties.length < 2) return { held: false, reason: 'Form at least two parties before holding an election.' };
  const nextDate = toDateString(government.nextElectionDate);
  if (!scheduled && !early && (!nextDate || date < nextDate)) return { held: false, reason: 'No election is scheduled for this date.' };
  const race = providedRace || findElectionRace(country, electionType || government.nextElectionType);
  const type = electionType || race?.type || government.nextElectionType || procedure.primaryRace || 'legislative';
  const outcome = computeOutcome(country, date, {
    type,
    method: race?.method,
    office: race?.office,
    race,
    early,
    worldState
  });
  const electionId = `${country.id}-${date}-${type}-${(government.electionResults?.length || 0) + 1}`;
  const applied = applyOutcome(country, outcome, date, { worldState, early, electionId });

  // Advance the election calendar.
  const calendar = ensureElectionCalendar(country);
  const lastResult = { winnerPartyId: outcome.winner.partyId, winnerCandidate: outcome.winner.candidate, date, electionType: type, turnoutPct: Math.round(outcome.turnoutPct * 10) / 10, seats: outcome.winner.seats || 0 };
  if (race) {
    race.lastDate = date;
    race.electionRound = (race.electionRound || 0) + 1;
    race.lastResult = lastResult;
  }
  if (race && !early) {
    const term = race.termYears || government.electionCycleYears || procedure.termYears || 4;
    race.nextDate = addYearsDate(date, term);
    race.status = 'scheduled';
    race.lastProcessedDate = date;
    syncNextElection(country);
  } else if (government.electionCycleYears) {
    setElectionCycle(country, government.electionCycleYears, date);
  } else if (race) {
    race.nextDate = addYearsDate(date, race.termYears || procedure.termYears || 4);
    syncNextElection(country);
  } else if (calendar.length && type !== 'none') {
    const target = calendar.find((item) => item.type === type);
    if (target) {
      target.lastDate = date;
      target.nextDate = addYearsDate(date, target.termYears || procedure.termYears || 4);
      target.electionRound = (target.electionRound || 0) + 1;
    }
    syncNextElection(country);
  }

  const winnerParty = government.parties.find((party) => party.id === outcome.winner.partyId);
  return {
    held: true,
    winner: winnerParty,
    results: outcome.results,
    electionType: type,
    office: outcome.office,
    system: outcome.system,
    method: outcome.method,
    turnoutPct: outcome.turnoutPct,
    seatsModeled: outcome.seatsModeled,
    totalSeats: outcome.totalSeats,
    round: outcome.round,
    leadershipChanged: applied.leadershipChanged,
    changedOffice: applied.changedOffice,
    cabinet: government.cabinet,
    coalitionPartyIds: [...(government.coalitionPartyIds || [])]
  };
}

export function processDueElections(worldState, country, simulationMonth) {
  const government = country.government;
  const calendar = ensureElectionCalendar(country);
  const month = String(simulationMonth).slice(0, 7);
  const due = calendar.filter((race) => race
    && race.competitive !== false
    && race.type !== 'none'
    && race.nextDate
    && String(race.nextDate).slice(0, 7) <= month
    && race.lastProcessedDate !== race.nextDate);
  const results = [];
  for (const race of due) {
    const scheduledDate = String(race.nextDate).slice(0, 7) === month ? race.nextDate : `${month}-01`;
    const result = holdElection(country, scheduledDate, { worldState, scheduled: true, race });
    if (!result.held) {
      // Do not retry the same failed ballot every month; move to the next constitutional cycle.
      race.lastProcessedDate = race.nextDate;
      race.lastAttempt = { date: scheduledDate, reason: result.reason };
      race.nextDate = addYearsDate(scheduledDate, race.termYears || government.electionCycleYears || 4);
      race.electionRound = (race.electionRound || 0) + 1;
      syncNextElection(country);
    } else {
      race.lastProcessedDate = scheduledDate;
    }
    results.push(result);
  }
  if (due.length) syncNextElection(country);
  return results;
}

export function enactPoliticalReform(country, type) {
  const government = country.government;
  if (!['democraticOpening', 'antiCorruption', 'laborRights'].includes(type)) throw new TypeError('Unknown political reform');
  const reform = government.reformOutcomes;
  const before = reform[type];
  reform[type] = clamp(before + 25, 0, 100);
  if (type === 'laborRights') government.electorateIdeology = clamp((government.electorateIdeology ?? 0) - 5, -100, 100);
  government.approval = clamp(government.approval + (type === 'democraticOpening' ? 1 : -0.5), 0, 100);
  government.stability = clamp((government.stability ?? 50) + (type === 'antiCorruption' ? 1 : -1), 0, 100);
  if (type === 'democraticOpening' && reform.democraticOpening >= 100) {
    government.simulatedRegime = 'Electoral democracy';
    for (const race of ensureElectionCalendar(country)) {
      if (race.type !== 'none' && race.competitive === false) race.competitive = true;
    }
  }
  government.history.push({ type: 'reform-enacted', reform: type, progress: reform[type] });
  return { reform: type, progress: reform[type], completed: reform[type] === 100 };
}

export function advancePoliticalMonth(worldState, country, simulationMonth) {
  const government = country.government;
  const economy = country.economy;
  const economicStress = Math.max(0, (economy.inflation || 0) - 3) * 0.025 + Math.max(0, (economy.unemployment || 0) - 5) * 0.035;
  const growthSignal = Number.isFinite(economy.growth) ? clamp(economy.growth, -10, 10) * 0.018 : 0;
  const serviceSignal = ((country.development.policyOutcomes.healthCapacity || 0) + (country.development.policyOutcomes.humanCapital || 0)) * 0.001;
  const reformSignal = (government.reformOutcomes?.antiCorruption || 0) * 0.001 + (government.reformOutcomes?.laborRights || 0) * 0.0008;
  government.approval = clamp((government.approval ?? 50) + growthSignal + serviceSignal + reformSignal - economicStress, 0, 100);
  if (Number.isFinite(economy.unemployment) && (government.reformOutcomes?.laborRights || 0) > 0) economy.unemployment = clamp(economy.unemployment - government.reformOutcomes.laborRights * 0.00015, 0, 100);
  const unrest = Math.max(0, 42 - government.approval) * 0.025 + Math.max(0, (economy.unemployment || 0) - 12) * 0.03;
  government.stability = clamp((government.stability ?? 50) + (50 - (government.stability ?? 50)) * 0.005 - unrest - (government.eventStabilityImpulse || 0), 0, 100);
  government.monthlyPoliticalPressure = economicStress + unrest;
  const protestPressure = government.approval < 32 || (economy.unemployment ?? 0) >= 25 || (economy.inflation ?? 0) >= 60;
  const monthNumber = Number(simulationMonth.slice(0, 4)) * 12 + Number(simulationMonth.slice(5, 7));
  const priorProtestNumber = government.lastProtestMonth ? Number(government.lastProtestMonth.slice(0, 4)) * 12 + Number(government.lastProtestMonth.slice(5, 7)) : -1000;
  if (protestPressure && monthNumber - priorProtestNumber >= 3) {
    government.protests += 1;
    government.lastProtestMonth = simulationMonth;
    government.stability = clamp(government.stability - 2, 0, 100);
    worldState.events.push({ id: `protest-${country.id}-${simulationMonth}`, type: 'public-protest', countryId: country.id, month: simulationMonth, intensity: clamp((42 - government.approval) / 42, 0.1, 1) });
    if (worldState.events.length > 200) worldState.events.splice(0, worldState.events.length - 200);
  }
  const electionResults = processDueElections(worldState, country, simulationMonth);
  government.lastSimulatedMonth = simulationMonth;
  if (worldState && Array.isArray(government.parties) && government.parties.length) {
    processPoliticalPartyMonth(worldState, country, simulationMonth);
  }
  return { approval: government.approval, stability: government.stability, protest: protestPressure, elections: electionResults.filter((item) => item.held).length };
}

export function advanceWorldPoliticsRange(worldState, previousDate, currentDate) {
  const date = new Date(`${previousDate}T00:00:00.000Z`);
  const stop = new Date(`${currentDate}T00:00:00.000Z`);
  const updates = [];
  while (date < stop) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDate() === 1) {
      const month = date.toISOString().slice(0, 7);
      for (const country of Object.values(worldState.countries)) updates.push({ countryId: country.id, ...advancePoliticalMonth(worldState, country, month) });
    }
  }
  return updates;
}

/* ------------------------------------------------------------------ */
/* AI political parties, opposition and parliamentary system            */
/* ------------------------------------------------------------------ */

const round2 = (value) => Math.round(value * 100) / 100;
const capList = (list, limit) => { if (Array.isArray(list) && list.length > limit) list.splice(0, list.length - limit); return list; };
const monthOrdinal = (month) => {
  const [year, mon] = String(month || '').slice(0, 7).split('-').map(Number);
  return (Number.isFinite(year) ? year : 0) * 12 + (Number.isFinite(mon) ? mon : 1);
};
const issueFromMinistry = (ministryId) => ({
  finance: 'taxation', economy: 'economy', health: 'healthcare', healthcare: 'healthcare', education: 'education',
  welfare: 'welfare', defense: 'security', 'foreign-affairs': 'foreign-policy', energy: 'energy',
  environment: 'climate', infrastructure: 'infrastructure', transport: 'infrastructure', science: 'innovation',
  'internal-affairs': 'security', justice: 'governance', agriculture: 'agriculture', migration: 'immigration'
}[String(ministryId || '').toLowerCase()] || 'governance');

export function createPoliticalState() {
  return { version: 1, lastProcessedMonth: null, nextId: 1, countries: {} };
}

export function ensurePoliticalState(world) {
  if (!world) return createPoliticalState();
  if (!world.politics || typeof world.politics !== 'object') world.politics = createPoliticalState();
  const politics = world.politics;
  politics.version ||= 1;
  politics.lastProcessedMonth ??= null;
  if (!Number.isInteger(politics.nextId) || politics.nextId < 1) politics.nextId = 1;
  if (!politics.countries || typeof politics.countries !== 'object') politics.countries = {};
  for (const country of Object.values(world.countries || {})) politicalCountryState(world, country.id);
  return politics;
}

export function politicalCountryState(world, countryId) {
  const politics = world?.politics || (world ? ensurePoliticalState(world) : null);
  if (!politics) return null;
  const key = String(countryId);
  let state = politics.countries[key];
  if (!state || typeof state !== 'object') {
    state = {
      id: key,
      initializedMonth: null,
      lastAiMonth: null,
      lastRoutineMonth: null,
      approvalHistory: [],
      votes: [],
      oppositionActions: [],
      statements: [],
      campaignEvents: [],
      coalitionNegotiations: [],
      confidenceVotes: [],
      movements: [],
      alliances: [],
      partyChanges: [],
      partyActivity: {},
      cooldowns: {}
    };
    politics.countries[key] = state;
  }
  for (const field of ['approvalHistory', 'votes', 'oppositionActions', 'statements', 'campaignEvents', 'coalitionNegotiations', 'confidenceVotes', 'movements', 'alliances', 'partyChanges']) {
    if (!Array.isArray(state[field])) state[field] = [];
  }
  state.partyActivity ||= {};
  state.cooldowns ||= {};
  return state;
}

function partyAbbreviation(name, used) {
  const clean = String(name || 'Party').replace(/[^A-Za-z0-9\s]/g, ' ').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  let base = words.length > 1
    ? words.slice(0, 4).map((word) => word[0]).join('').toUpperCase()
    : clean.slice(0, 4).toUpperCase();
  if (base.length < 2) base = clean.slice(0, 3).toUpperCase().padEnd(2, 'P');
  let candidate = base;
  let counter = 2;
  while (used.has(candidate)) { candidate = `${base}${counter}`; counter += 1; }
  used.add(candidate);
  return candidate;
}

function partyColorFor(position) {
  if (position <= -55) return '#b83a3a';
  if (position <= -20) return '#d46a4c';
  if (position < 20) return '#c79a2e';
  if (position < 55) return '#3d7fb8';
  return '#2f5d9e';
}

function ideologyLabelFor(position) {
  if (position <= -60) return 'Left';
  if (position <= -20) return 'Centre-left';
  if (position < 20) return 'Centrist';
  if (position < 60) return 'Centre-right';
  return 'Right';
}

function buildPlatform(position, seed) {
  const tendency = clamp(position, -100, 100);
  const variance = (key) => Math.round(jitter(`${seed}:${key}`) * 8);
  return {
    economicAxis: Math.round(tendency),
    socialAxis: Math.round(clamp(tendency * 0.7 + jitter(`${seed}:social`) * 14, -100, 100)),
    economy: {
      taxLevel: clamp(Math.round(50 - tendency * 0.32 + variance('tax')), 0, 100),
      publicSpending: clamp(Math.round(50 - tendency * 0.34 + variance('spend')), 0, 100),
      marketDeregulation: clamp(Math.round(50 + tendency * 0.3 + variance('dereg')), 0, 100),
      tradeOpenness: clamp(Math.round(50 + tendency * 0.12 + variance('trade')), 0, 100),
      privatization: clamp(Math.round(50 + tendency * 0.28 + variance('priv')), 0, 100)
    },
    society: {
      welfareExpansion: clamp(Math.round(50 - tendency * 0.34 + variance('welfare')), 0, 100),
      healthcareAccess: clamp(Math.round(50 - tendency * 0.3 + variance('health')), 0, 100),
      educationInvestment: clamp(Math.round(50 - tendency * 0.26 + variance('education')), 0, 100),
      traditionalValues: clamp(Math.round(50 + tendency * 0.34 + variance('traditional')), 0, 100),
      immigrationOpenness: clamp(Math.round(50 - tendency * 0.3 + variance('immigration')), 0, 100),
      climateAction: clamp(Math.round(50 - tendency * 0.22 + variance('climate')), 0, 100),
      civilLiberties: clamp(Math.round(50 - tendency * 0.18 + variance('liberties')), 0, 100)
    }
  };
}

function promiseTemplates(position, isGoverning) {
  const left = position <= -15;
  const right = position >= 15;
  const templates = [
    {
      issue: 'taxation',
      title: left ? 'Raise effective taxes on high incomes and extractive rents' : right ? 'Lower the tax burden and simplify the tax code' : 'Keep taxes predictable while narrowing deficits',
      position: left ? -45 : right ? 45 : 0,
      priority: left || right ? 3 : 2
    },
    {
      issue: 'welfare',
      title: left ? 'Expand healthcare, housing support and social protection' : right ? 'Target welfare spending and reward employment' : 'Protect core services while improving delivery',
      position: left ? -50 : right ? 42 : 5,
      priority: 3
    },
    {
      issue: 'energy',
      title: left ? 'Accelerate renewable energy and climate investment' : right ? 'Prioritise energy security, affordability and domestic supply' : 'Balance energy security with a gradual transition',
      position: left ? -35 : right ? 35 : 0,
      priority: 2
    },
    {
      issue: 'governance',
      title: isGoverning ? 'Deliver the governing programme and defend the budget' : 'Hold the government to account and demand transparency',
      position: isGoverning ? 10 : -5,
      priority: isGoverning ? 4 : 3
    },
    {
      issue: 'security',
      title: right ? 'Strengthen borders, policing and national security' : left ? 'Invest in civilian security and rights-based policing' : 'Maintain professional security services under civilian oversight',
      position: right ? 40 : left ? -25 : 0,
      priority: 2
    }
  ];
  return templates;
}

function ensurePartyPromises(country, party, position, isGoverning, month) {
  if (Array.isArray(party.electionPromises) && party.electionPromises.length) return;
  const nextElection = country.government.nextElectionDate || null;
  party.electionPromises = promiseTemplates(position, isGoverning).map((template, index) => ({
    id: `${party.id}-promise-${index + 1}`,
    issue: template.issue,
    title: template.title,
    position: clamp(template.position, -100, 100),
    priority: template.priority,
    status: 'pending',
    kept: null,
    progress: 0,
    setMonth: month || null,
    targetElectionDate: nextElection,
    source: 'Modeled from party platform and election programme'
  }));
}

function buildVoterDemographics(party, position) {
  const support = clamp(Number.isFinite(party.supportPct) ? party.supportPct : 0, 0, 100);
  const left = -position / 100;
  const groups = [
    { id: 'young-urban', name: 'Young urban voters', sharePct: 22, factor: 0.86 + left * 0.22 },
    { id: 'workers', name: 'Industrial and service workers', sharePct: 27, factor: 0.9 + left * 0.28 },
    { id: 'middle', name: 'Middle-income families', sharePct: 24, factor: 1.02 - Math.abs(position) * 0.0008 },
    { id: 'rural', name: 'Rural and traditional communities', sharePct: 15, factor: 0.84 - left * 0.26 },
    { id: 'professionals', name: 'Business owners and professionals', sharePct: 12, factor: 0.86 - left * 0.3 }
  ];
  return {
    modeled: true,
    source: 'Modeled from party ideological position and generic demographic shares; not survey data',
    nationalSupportPct: round2(support),
    groups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      electorateSharePct: group.sharePct,
      supportPct: round2(clamp(support * group.factor, 0, 100)),
      relativeStrength: group.factor >= 1.05 ? 'strong' : group.factor <= 0.82 ? 'weak' : 'average'
    })),
    ageSupport: {
      young18to34: round2(clamp(support * (0.86 + left * 0.22), 0, 100)),
      middle35to54: round2(clamp(support * (0.98 + left * 0.04), 0, 100)),
      older55plus: round2(clamp(support * (1.08 - left * 0.14), 0, 100))
    },
    regionalSupport: {
      urban: round2(clamp(support * (0.9 + left * 0.2), 0, 100)),
      rural: round2(clamp(support * (1.08 - left * 0.2), 0, 100))
    }
  };
}

function buildPartyObjectives(party, isGoverning, position, coalitionIds) {
  const support = Number(party.supportPct) || 0;
  const goals = [
    { id: 'electoral', type: 'electoral', title: isGoverning ? 'Retain government and defend the governing record' : 'Grow the vote and win the next election', priority: 5, progress: round2(clamp(support, 0, 100)) },
    { id: 'policy', type: 'policy', title: position < -15 ? 'Expand social protection and public investment' : position > 15 ? 'Reduce taxes, regulation and fiscal pressure' : 'Build a pragmatic centrist coalition around stable services', priority: 4, progress: round2(clamp(40 + jitter(`${party.id}:policy`) * 18, 10, 85)) },
    { id: 'organisation', type: 'organisation', title: isGoverning ? 'Maintain coalition unity and cabinet discipline' : 'Build membership, regional branches and campaign finance', priority: 3, progress: round2(clamp(party.unity || 60, 0, 100)) }
  ];
  if (Array.isArray(coalitionIds) && coalitionIds.length > 1 && coalitionIds.includes(party.id)) {
    goals.push({ id: 'coalition', type: 'coalition', title: 'Hold the governing coalition together and deliver the agreement', priority: 5, progress: round2(clamp(party.coalitionLoyalty ?? 68, 0, 100)) });
  }
  return { primary: goals[0].title, goals, updatedMonth: null };
}

function buildPartyFactions(party, position, seed) {
  const strengthCore = 52 + Math.round(jitter(`${seed}:core`) * 8);
  const strengthWing = 100 - strengthCore;
  return [
    {
      id: `${party.id}-faction-mainstream`,
      name: 'Mainstream leadership wing',
      ideologyPosition: position,
      strengthPct: strengthCore,
      loyaltyPct: clamp(Math.round(76 + jitter(`${seed}:loyalty`) * 10), 50, 95),
      description: 'Party leadership, parliamentarians and organisational professionals.',
      modeled: true
    },
    {
      id: `${party.id}-faction-wing`,
      name: position <= 0 ? 'Radical reform wing' : 'National-conservative wing',
      ideologyPosition: clamp(position + (position <= 0 ? -28 : 28), -100, 100),
      strengthPct: strengthWing,
      loyaltyPct: clamp(Math.round(60 + jitter(`${seed}:wing`) * 14), 38, 82),
      description: 'Activist and regional wing pushing a more pronounced ideological line.',
      modeled: true
    }
  ];
}

function findParty(country, partyId) {
  return (country?.government?.parties || []).find((party) => String(party.id) === String(partyId)) || null;
}

function partySeatShare(country, party) {
  const info = getParliamentInfo(country);
  const entry = info.composition.find((item) => String(item.partyId) === String(party.id));
  if (entry && Number.isFinite(entry.seats)) return entry.seats;
  if (Number.isFinite(party.seats)) return party.seats;
  return 0;
}

export function ensurePartyModels(country, month = null) {
  const government = country?.government;
  if (!government) return [];
  if (!Array.isArray(government.parties)) government.parties = [];
  const parties = government.parties;
  const usedAbbr = new Set(parties.map((party) => party.abbreviation).filter(Boolean));
  const coalitionIds = new Set((government.coalitionPartyIds || []).map(String));
  const year = month ? Number(String(month).slice(0, 4)) : Number(String(government.lastElectionDate || government.nextElectionDate || '2026').slice(0, 4));
  for (const party of parties) {
    if (!party || typeof party !== 'object') continue;
    const position = Number.isFinite(party.ideologyPosition)
      ? clamp(party.ideologyPosition, -100, 100)
      : Number.isFinite(party.ideology) ? clamp(party.ideology, -100, 100) : clamp(ideologyScore(party), -100, 100);
    if (!Number.isFinite(party.ideologyPosition)) party.ideologyPosition = position;
    if (!party.abbreviation) {
      const abbreviation = partyAbbreviation(party.name, usedAbbr);
      party.abbreviation = abbreviation;
      party.abbreviationModeled = true;
    }
    if (!party.color) party.color = partyColorFor(position);
    if (!party.ideologyLabel && Array.isArray(party.ideologies) && party.ideologies.length) party.ideologyLabel = party.ideologies[0];
    if (!party.ideologyLabel && !party.realWorldData) party.ideologyLabel = ideologyLabelFor(position);
    const isGoverning = coalitionIds.has(String(party.id)) || party.role === 'governing';
    if (!party.platform) party.platform = buildPlatform(position, `${country.id}:${party.id}:${party.name}`);
    if (!party.platformSummary) {
      party.platformSummary = position < -30
        ? 'Higher public spending, stronger social protection and climate investment'
        : position > 30
          ? 'Lower taxes, market liberalisation, fiscal restraint and stronger security'
          : 'Pragmatic fiscal management, core public services and gradual reform';
    }
    if (!Number.isFinite(party.unity)) party.unity = clamp(Math.round(68 + jitter(`${country.id}:${party.id}:unity`) * 12 + (isGoverning ? 4 : 0)), 48, 92);
    if (!Number.isFinite(party.coalitionLoyalty)) party.coalitionLoyalty = clamp(Math.round(58 + (party.unity || 65) * 0.25 + (isGoverning ? 8 : -4)), 35, 92);
    if (!Number.isFinite(party.leadershipStrength)) party.leadershipStrength = clamp(Math.round(55 + (party.leader ? 12 : 0) + jitter(`${country.id}:${party.id}:lead`) * 12), 35, 88);
    ensurePartyPromises(country, party, position, isGoverning, month);
    if (!party.voterDemographics) party.voterDemographics = buildVoterDemographics(party, position);
    if (!party.objectives) party.objectives = buildPartyObjectives(party, isGoverning, position, government.coalitionPartyIds);
    if (!Array.isArray(party.internalFactions) || !party.internalFactions.length) party.internalFactions = buildPartyFactions(party, position, `${country.id}:${party.id}`);
    if (!party.leadership) {
      party.leadership = {
        leaderName: party.leader || null,
        leaderModeled: !party.leader,
        title: party.leader && government.leaderParty === party.name ? (government.leaderTitle || 'Party leader') : 'Party leader',
        sinceYear: party.leader ? (party.leaderSince || government.leaderSinceYear || year) : null,
        deputyLeader: null,
        deputyModeled: true,
        structure: party.realWorldData
          ? 'Party leadership and parliamentary group are AI-managed; deputy and executive posts are modeled'
          : 'Modeled party leadership: leader, deputy, parliamentary group and national executive committee',
        parliamentaryGroupLeader: party.leader || null,
        modeled: !party.leader
      };
    } else if (party.leader && party.leadership.leaderModeled) {
      party.leadership.leaderName = party.leader;
      party.leadership.leaderModeled = false;
      party.leadership.modeled = false;
    }
    if (!Number.isFinite(party.campaignFundsUsd)) {
      const gdp = Math.max(0, Number(country.economy?.gdp) || 0);
      const scale = gdp > 0 ? gdp * 0.000012 : 250000;
      party.campaignFundsUsd = Math.round(scale * Math.max(0.15, (Number(party.supportPct) || 0) / 40) * (0.7 + jitter(`${country.id}:${party.id}:funds`) * 0.25));
    }
    if (!Number.isFinite(party.fundraisingCapacity)) party.fundraisingCapacity = Math.round(Math.max(50000, party.campaignFundsUsd * 0.14));
    if (!Number.isFinite(party.politicalInfluence)) {
      const seats = partySeatShare(country, party);
      const total = Math.max(1, getParliamentInfo(country).totalSeats);
      party.politicalInfluence = clamp(Math.round(14 + (Number(party.supportPct) || 0) * 0.5 + (seats / total) * 35 + (isGoverning ? 12 : 0)), 1, 100);
    }
    if (!Number.isFinite(party.membershipCount)) {
      const population = Math.max(0, Number(country.population?.total) || 0);
      party.membershipCount = Math.round(Math.max(1200, population * 0.006 * Math.max(0.1, (Number(party.supportPct) || 0) / 100)));
      party.membershipModeled = true;
    }
    if (!Array.isArray(party.coalitionPartners)) party.coalitionPartners = [];
    if (!Array.isArray(party.rivals)) party.rivals = [];
    if (!party.relationships || typeof party.relationships !== 'object') party.relationships = {};
    if (!Array.isArray(party.recentActivities)) party.recentActivities = [];
    if (!Array.isArray(party.history)) party.history = [];
    if (!Array.isArray(party.electionAlliances)) party.electionAlliances = [];
    party.inGovernment = isGoverning;
    if (!party.playerControlled) party.playerControlled = false;
    if (party.foundedYear == null && party.source !== 'Player-registered party' && party.foundedYear !== 0) party.foundedYear = null;
  }
  refreshPartyRelationships(country);
  ensureParliamentRepresentation(country, month);
  return parties;
}

function refreshPartyRelationships(country) {
  const government = country?.government || {};
  const parties = government.parties || [];
  const coalitionIds = new Set((government.coalitionPartyIds || []).map(String));
  const agreement = government.coalitionAgreement;
  const activeCoalition = agreement && agreement.status === 'active' ? new Set((agreement.coalitionPartyIds || []).map(String)) : coalitionIds;
  for (const party of parties) {
    const relationships = {};
    const partners = [];
    const rivals = [];
    for (const other of parties) {
      if (other.id === party.id) continue;
      const bothCoalition = activeCoalition.has(String(party.id)) && activeCoalition.has(String(other.id));
      const distance = Math.abs((party.ideologyPosition || 0) - (other.ideologyPosition || 0));
      const pairSeed = [String(party.id), String(other.id)].sort().join('|');
      let score = 50 - distance * 0.34 + jitter(`${country.id}:${pairSeed}:relation`) * 10;
      if (bothCoalition) score += 28;
      else if (activeCoalition.has(String(party.id)) !== activeCoalition.has(String(other.id))) score -= 6;
      score = clamp(Math.round(score), 0, 100);
      const stance = bothCoalition ? 'coalition-partner' : score >= 64 ? 'ally' : score >= 45 ? 'cordial' : score >= 30 ? 'rival' : 'opponent';
      relationships[other.id] = { partyId: other.id, partyName: other.name, score, stance, bothCoalition, ideologicalDistance: Math.round(distance) };
      if (bothCoalition) partners.push(other.id);
      if (stance === 'rival' || stance === 'opponent' || (!activeCoalition.has(String(party.id)) && coalitionIds.has(String(other.id)))) rivals.push(other.id);
    }
    party.relationships = relationships;
    party.coalitionPartners = partners;
    party.rivals = rivals;
  }
}

export function getPoliticalCapabilities(country) {
  const government = country?.government || {};
  const procedure = getElectionProcedure(country);
  const system = procedure.system;
  const competitive = Boolean(procedure.competitive);
  const presidential = system === 'presidential';
  const semiPresidential = system === 'semi-presidential';
  const parliamentary = system === 'parliamentary';
  const constitutionalMonarchy = system === 'constitutional-monarchy';
  const absoluteMonarchy = system === 'absolute-monarchy';
  const oneParty = system === 'one-party';
  const theocratic = system === 'theocratic';
  const transitional = system === 'transitional';
  const parliamentaryConfidence = competitive && (parliamentary || semiPresidential || constitutionalMonarchy);
  const competitiveLegislature = competitive && !absoluteMonarchy && !oneParty && !theocratic && !transitional;
  let dominantParty = false;
  const parties = government.parties || [];
  if (parties.length && competitiveLegislature) {
    const info = getParliamentInfo(country);
    const largest = Math.max(0, ...info.composition.map((item) => item.seats || 0));
    dominantParty = info.totalSeats > 0 && largest / info.totalSeats >= 0.6;
  }
  return {
    system,
    systemLabel: procedure.systemLabel,
    competitive,
    constitutionalCompetitive: Boolean(procedure.constitutionalCompetitive),
    regimeCompetitive: Boolean(procedure.regimeCompetitive),
    presidential,
    semiPresidential,
    parliamentary,
    constitutionalMonarchy,
    absoluteMonarchy,
    oneParty,
    theocratic,
    transitional,
    parliamentaryConfidence,
    competitiveLegislature,
    dominantParty,
    canNoConfidence: parliamentaryConfidence,
    noConfidenceTarget: presidential ? null : (semiPresidential ? 'head-of-government' : (parliamentaryConfidence ? 'head-of-government' : null)),
    canQuestionMinisters: competitiveLegislature,
    canInvestigateGovernment: competitiveLegislature,
    canOrganizeDebates: competitiveLegislature,
    canProposeLegislation: competitiveLegislature || competitive,
    canLegalChallenge: competitiveLegislature,
    canProtest: competitiveLegislature,
    canDissolveEarly: parliamentaryConfidence,
    coalitionModel: presidential ? 'legislative-coalition' : competitive ? 'governing-coalition' : 'non-competitive',
    coalitionRule: procedure.coalitionRule,
    description: procedure.description,
    source: 'Derived from the existing constitutional system procedure'
  };
}

function partyCompositionStatus(parties) {
  const seats = parties.map((party) => ({ verified: party.seatsVerified === true, seats: Number(party.baselineSeats) || 0 }));
  if (!seats.length) return 'unavailable';
  if (seats.every((item) => item.verified)) return 'verified';
  if (seats.some((item) => item.verified)) return 'partial';
  return 'unavailable';
}

function allocationConfidence(parties) {
  const verified = parties.filter((party) => party.seatsVerified === true).length;
  if (!verified) return 'unavailable';
  return verified === parties.length ? 'medium' : 'low';
}

export function ensureParliamentRepresentation(country, month = null) {
  const government = country?.government;
  if (!government) return null;
  const parties = (government.parties || []).filter((party) => party && party.eligible !== false && !party.banned);
  const representedParties = parties.filter((party) => party.unrepresentedUntilElection !== true);
  const procedure = getElectionProcedure(country);
  const totalInfo = modeledSeatTotal(country);
  const totalSeats = totalInfo.seats;
  const method = government.electionCalendar?.find((race) => race.type === 'legislative')?.method || procedure.legislativeMethod;
  const existing = government.parliament || {};
  const existingComposition = Array.isArray(existing.composition) ? existing.composition : [];
  const existingTotal = Number(existing.seats);
  const electionComposition = existingComposition.length > 0 && existingComposition.reduce((sum, item) => sum + (Number(item.seats) || 0), 0) === totalSeats;
  const realSeatParties = parties.filter((party) => party.seatsVerified === true || Number.isFinite(party.baselineSeats));
  const hasRealWorldParties = realSeatParties.length > 0 || parties.some((party) => party.realWorldData === true);
  const realTotalSeats = totalInfo.modeled ? 0 : totalSeats;
  const realSeatInfo = (party) => {
    const known = party.realWorldData !== true || party.seatsVerified === true;
    return {
      seats: party.seatsVerified ? Math.max(0, Number(party.baselineSeats) || 0) : 0,
      seatsUnknown: !known
    };
  };
  const realSignature = `${parties.map((party) => `${party.id}:${party.seatsVerified ? Math.max(0, Number(party.baselineSeats) || 0) : (party.realWorldData === true ? 'unknown' : 'new')}:${party.unrepresentedUntilElection === true ? 'new' : 'represented'}`).join('|')}|${realTotalSeats}`;
  const simulatedAlready = existing.source === 'Simulated election result' || existing.representation?.sourceKind === 'simulated-election';
  if (hasRealWorldParties && !simulatedAlready) {
    if (existing.representation?.sourceKind === 'real-world-baseline' && existing.representation.signature === realSignature) {
      for (const item of existing.representation.composition) {
        const party = parties.find((entry) => String(entry.id) === String(item.partyId));
        if (party) {
          party.seats = item.seats;
          party.seatsUnknown = Boolean(item.seatsUnknown);
        }
      }
      return existing.representation;
    }
    const composition = parties.map((party) => {
      const seatInfo = realSeatInfo(party);
      return {
        partyId: party.id,
        partyName: party.name,
        seats: seatInfo.seats,
        votePct: Number.isFinite(party.supportPct) ? round2(party.supportPct) : null,
        seatsUnknown: seatInfo.seatsUnknown
      };
    });
    const allocated = composition.reduce((sum, item) => sum + item.seats, 0);
    const compositionComplete = realTotalSeats > 0 && allocated >= realTotalSeats;
    const verifiedParties = composition.filter((item) => !item.seatsUnknown).length;
    const compositionStatus = !verifiedParties ? 'unavailable' : compositionComplete ? 'verified' : 'partial';
    const representation = {
      totalSeats: realTotalSeats,
      totalSeatsUnknown: totalInfo.modeled,
      modeled: totalInfo.modeled,
      composition,
      compositionComplete,
      verifiedPartyCount: verifiedParties,
      compositionStatus,
      updatedMonth: null,
      source: 'Real-world baseline seat composition from the party database; seats unknown are not filled with modeled allocations',
      confidence: allocationConfidence(parties),
      sourceKind: 'real-world-baseline',
      signature: realSignature
    };
    government.parliament = {
      ...existing,
      name: existing.name || government.legislature || 'Parliament',
      system: existing.system || (procedure.system === 'presidential' ? 'presidential' : 'parliamentary'),
      seats: realTotalSeats,
      seatsModeled: totalInfo.modeled,
      seatsUnknown: totalInfo.modeled,
      composition: composition.map((item) => ({ ...item })),
      source: representation.source,
      confidence: representation.confidence,
      updatedMonth: null,
      compositionStatus,
      representation
    };
    for (const party of parties) {
      const entry = composition.find((item) => String(item.partyId) === String(party.id));
      party.seats = entry ? entry.seats : 0;
      party.seatsUnknown = entry ? Boolean(entry.seatsUnknown) : true;
    }
    return representation;
  }
  if (existing.lastElectionDate && electionComposition) {
    for (const item of existingComposition) {
      const party = parties.find((entry) => String(entry.id) === String(item.partyId));
      if (party) party.seats = item.seats;
    }
    if (!existing.representation) {
      government.parliament.representation = {
        totalSeats, modeled: Boolean(existing.seatsModeled),
        composition: existingComposition.map((item) => ({ ...item })),
        updatedMonth: String(existing.lastElectionDate).slice(0, 7),
        source: existing.source || 'Simulated election result', confidence: existing.confidence || 'simulated', signature: 'election'
      };
    }
    return government.parliament.representation;
  }
  const signature = `${parties.map((party) => `${party.id}:${party.name}:${Number(party.supportPct) || 0}:${party.eligible !== false}:${party.unrepresentedUntilElection === true ? 'new' : 'represented'}`).join('|')}|${totalSeats}|${method}|${procedure.system}|${procedure.competitive}`;
  if (existing.representation?.signature === signature && Array.isArray(existing.representation.composition) && existing.representation.composition.length) {
    for (const item of existing.representation.composition) {
      const party = parties.find((entry) => String(entry.id) === String(item.partyId));
      if (party) party.seats = item.seats;
    }
    return existing.representation;
  }
  let composition = [];
  if (!parties.length) {
    composition = [];
  } else if (!procedure.competitive || ['absolute-monarchy', 'one-party', 'theocratic', 'transitional'].includes(procedure.system)) {
    const ruling = parties.find((party) => (government.coalitionPartyIds || []).map(String).includes(String(party.id)))
      || parties.find((party) => party.role === 'governing') || parties[0];
    composition = parties.map((party) => ({
      partyId: party.id, partyName: party.name,
      seats: party.id === ruling?.id ? totalSeats : 0,
      votePct: round2(Number(party.supportPct) || 0)
    }));
  } else {
    const results = representedParties.map((party) => ({
      partyId: party.id, partyName: party.name,
      votePct: Math.max(0.1, Number(party.supportPct) || 0),
      seats: 0
    }));
    if (results.length === 1) results[0].seats = totalSeats;
    else if (results.length > 1) allocateSeats(results, totalSeats, method);
    composition = results.map((item) => ({ partyId: item.partyId, partyName: item.partyName, seats: item.seats, votePct: round2(item.votePct) }));
    for (const party of parties) {
      if (party.unrepresentedUntilElection === true) {
        composition.push({ partyId: party.id, partyName: party.name, seats: 0, votePct: round2(Number(party.supportPct) || 0) });
      }
    }
  }
  const representation = {
    totalSeats,
    modeled: totalInfo.modeled,
    composition,
    updatedMonth: month ? String(month).slice(0, 7) : (existing.lastElectionDate ? String(existing.lastElectionDate).slice(0, 7) : null),
    source: totalInfo.modeled ? 'Modeled parliamentary representation from baseline support and chamber-size model' : 'Seat total from reference baseline; composition modeled from party support',
    confidence: totalInfo.modeled ? 'modeled' : 'estimated',
    signature
  };
  government.parliament = {
    ...existing,
    name: existing.name || government.legislature || 'Parliament',
    system: existing.system || (procedure.system === 'presidential' ? 'presidential' : 'parliamentary'),
    seatsModeled: existing.seatsModeled ?? totalInfo.modeled,
    composition: composition.map((item) => ({ ...item })),
    source: existing.lastElectionDate ? existing.source : representation.source,
    confidence: existing.lastElectionDate ? existing.confidence : representation.confidence,
    updatedMonth: existing.lastElectionDate ? existing.updatedMonth : representation.updatedMonth,
    representation
  };
  for (const party of parties) {
    const entry = composition.find((item) => String(item.partyId) === String(party.id));
    party.seats = entry ? entry.seats : 0;
  }
  return representation;
}

export function getParliamentInfo(country) {
  const government = country?.government || {};
  const representation = ensureParliamentRepresentation(country, government.lastSimulatedMonth || null);
  const existing = government.parliament || {};
  const parties = government.parties || [];
  const totalSeats = Number(representation?.totalSeats) || Number(existing.seats) || 0;
  const composition = (representation?.composition || existing.composition || []).map((item) => {
    const party = parties.find((entry) => String(entry.id) === String(item.partyId));
    return {
      partyId: item.partyId,
      partyName: party?.name || item.partyName || String(item.partyId),
      seats: Number(item.seats) || 0,
      seatsUnknown: Boolean(item.seatsUnknown),
      votePct: Number.isFinite(Number(item.votePct ?? party?.supportPct)) ? round2(Number(item.votePct ?? party?.supportPct)) : null,
      color: party?.color || null,
      abbreviation: party?.abbreviation || null
    };
  }).sort((a, b) => b.seats - a.seats || b.votePct - a.votePct);
  const coalitionIds = (government.coalitionPartyIds || []).map(String);
  const coalitionSet = new Set(coalitionIds);
  const coalitionSeats = composition.filter((item) => coalitionSet.has(String(item.partyId))).reduce((sum, item) => sum + item.seats, 0);
  const opposition = composition.filter((item) => !coalitionSet.has(String(item.partyId)));
  const majorityThreshold = Math.floor(totalSeats / 2) + 1;
  return {
    name: existing.name || government.legislature || 'Parliament',
    system: existing.system || getPoliticalCapabilities(country).system,
    totalSeats,
    modeled: Boolean(representation?.modeled ?? existing.seatsModeled ?? true),
    source: representation?.source || existing.source || 'Modeled representation',
    confidence: representation?.confidence || existing.confidence || 'modeled',
    sourceKind: representation?.sourceKind || (existing.source === 'Simulated election result' ? 'simulated-election' : 'modeled'),
    compositionStatus: representation?.sourceKind === 'real-world-baseline'
      ? (representation.compositionStatus || (representation.verifiedPartyCount === 0 ? 'unavailable' : representation.compositionComplete ? 'verified' : 'partial'))
      : (existing.compositionStatus || (existing.source === 'Simulated election result' ? 'simulated' : 'modeled')),
    seatsUnknown: Boolean(existing.seatsUnknown || representation?.totalSeatsUnknown),
    updatedMonth: representation?.updatedMonth || existing.updatedMonth || null,
    composition,
    coalitionPartyIds: coalitionIds,
    oppositionPartyIds: opposition.map((item) => item.partyId),
    coalitionSeats,
    oppositionSeats: Math.max(0, totalSeats - coalitionSeats),
    majorityThreshold,
    hasMajority: coalitionSeats >= majorityThreshold,
    coalitionAgreement: government.coalitionAgreement || null
  };
}

/* ------------------------------------------------------------------ */
/* Coalition agreements and negotiations                               */
/* ------------------------------------------------------------------ */

function coalitionCommitments(parties) {
  if (!parties.length) return [];
  const avg = (getter) => parties.reduce((sum, party) => sum + (Number(getter(party.platform || {})) || 0), 0) / parties.length;
  const tax = avg((platform) => platform.economy?.taxLevel);
  const spending = avg((platform) => platform.economy?.publicSpending);
  const welfare = avg((platform) => platform.society?.welfareExpansion);
  const climate = avg((platform) => platform.society?.climateAction);
  const security = avg((platform) => platform.society?.traditionalValues);
  return [
    { issue: 'taxation', title: tax >= 55 ? 'Maintain or raise progressive revenue where fiscal needs require' : tax <= 45 ? 'Keep tax increases off the table and prioritise fiscal discipline' : 'Keep tax policy stable and predictable', position: Math.round(50 - tax) },
    { issue: 'public-spending', title: spending >= 52 ? 'Protect public services and targeted investment' : 'Tighten spending growth and prioritise measurable outcomes', position: Math.round(50 - spending) },
    { issue: 'welfare', title: welfare >= 52 ? 'Preserve welfare and healthcare commitments in the coalition programme' : 'Reform welfare delivery with stronger work incentives', position: Math.round(50 - welfare) },
    { issue: 'energy', title: climate >= 52 ? 'Continue climate and renewable-energy commitments' : 'Balance climate measures with energy affordability and security', position: Math.round(50 - climate) },
    { issue: 'security', title: security >= 55 ? 'Maintain a firm law-and-order and national-security posture' : 'Keep security policy under civilian oversight and rights safeguards', position: Math.round(50 - security) }
  ];
}

export function establishCoalitionAgreement(country, month, coalitionPartyIds = [], options = {}) {
  const government = country?.government;
  if (!government) return null;
  const ids = [...new Set((coalitionPartyIds || []).map(String))];
  const parties = (government.parties || []).filter((party) => ids.includes(String(party.id)));
  if (!parties.length) return null;
  const info = getParliamentInfo(country);
  const totalSeats = Number(options.totalSeats) || info.totalSeats || 0;
  const coalitionSeats = Number.isFinite(options.coalitionSeats)
    ? options.coalitionSeats
    : parties.reduce((sum, party) => sum + (Number(party.seats) || 0), 0);
  const threshold = Math.floor(totalSeats / 2) + 1;
  const singleParty = parties.length === 1;
  const capabilities = getPoliticalCapabilities(country);
  const avgUnity = parties.reduce((sum, party) => sum + (Number(party.unity) || 65), 0) / parties.length;
  const avgApproval = Number.isFinite(government.approval) ? government.approval : 50;
  const majority = coalitionSeats >= threshold;
  const status = 'active';
  const communities = coalitionCommitments(parties);
  const confidenceScore = clamp(Math.round((totalSeats > 0 ? coalitionSeats / totalSeats : 0) * 100 * 0.55 + avgUnity * 0.25 + avgApproval * 0.2 + (majority ? 8 : -14)), 0, 100);
  const sequence = (government.coalitionAgreementSequence || 0) + 1;
  government.coalitionAgreementSequence = sequence;
  const cabinet = government.cabinet;
  const portfolioAllocation = cabinet?.ministers?.length
    ? parties.map((party) => ({
        partyId: party.id,
        partyName: party.name,
        portfolios: cabinet.ministers.filter((minister) => String(minister.partyId) === String(party.id)).map((minister) => ({ portfolio: minister.portfolio, title: minister.title }))
      }))
    : [];
  const terms = [
    singleParty ? 'Single-party government: the governing party controls cabinet and the legislative programme' : 'Coalition partners support the agreed programme and budget in parliament',
    capabilities.parliamentaryConfidence ? 'Coalition parties support the government in confidence and no-confidence votes' : 'Coalition partners coordinate votes on shared legislative priorities without a parliamentary confidence requirement',
    ...communities.map((item) => item.title)
  ];
  const agreement = {
    id: `coalition-${country.id}-${sequence}`,
    countryId: String(country.id),
    status,
    formedMonth: month || null,
    formedDate: options.date || (month ? `${month}-01` : null),
    electionId: options.electionId || null,
    electionType: options.electionType || null,
    source: options.source || (singleParty ? 'single-party government' : 'coalition negotiation'),
    system: options.system || capabilities.system,
    coalitionModel: capabilities.coalitionModel,
    coalitionPartyIds: ids,
    coalitionPartyNames: parties.map((party) => party.name),
    singleParty,
    totalSeats,
    coalitionSeats,
    majorityThreshold: threshold,
    majority,
    canCommandMajority: majority,
    confidenceVoteRequired: capabilities.parliamentaryConfidence,
    confidenceScore,
    baselineConfidence: confidenceScore,
    disciplinePct: clamp(Math.round(50 + avgUnity * 0.35 + (singleParty ? 8 : 0)), 35, 92),
    terms,
    policyCommitments: communities.map((item) => ({ ...item, source: 'Modeled overlap of coalition party platforms' })),
    portfolioAllocation,
    violations: [],
    history: [{ month: month || null, event: singleParty ? 'single-party-government-established' : 'coalition-agreement-formed', source: options.source || 'modeled' }]
  };
  government.coalitionAgreement = agreement;
  if (options.notify) {
    government.history.push({
      type: singleParty ? 'government-formed' : 'coalition-formed',
      date: options.date || (month ? `${month}-01` : null),
      month: month || null,
      coalitionId: agreement.id,
      coalitionPartyIds: ids,
      coalitionPartyNames: agreement.coalitionPartyNames,
      coalitionSeats,
      totalSeats,
      majority,
      confidenceScore,
      source: agreement.source
    });
    capList(government.history, 400);
  }
  return agreement;
}

function partyPairCompatibility(a, b) {
  const distance = Math.abs((a.ideologyPosition || 0) - (b.ideologyPosition || 0));
  const rel = a.relationships?.[b.id]?.score ?? b.relationships?.[a.id]?.score ?? (50 - distance * 0.34);
  return clamp(Math.round(100 - distance * 0.42 + (rel - 50) * 0.25), 0, 100);
}

export function getCoalitionOptions(country) {
  const government = country?.government || {};
  const capabilities = getPoliticalCapabilities(country);
  const parties = (government.parties || []).filter((party) => party && party.eligible !== false && !party.banned);
  if (!parties.length) return [];
  const info = getParliamentInfo(country);
  const totalSeats = info.totalSeats;
  if (!totalSeats) return [];
  const nonCompetitive = !capabilities.competitiveLegislature;
  const eligible = [...parties].sort((a, b) => partySeatShare(country, b) - partySeatShare(country, a));
  if (nonCompetitive) {
    const ruling = eligible[0];
    return [{
      id: ruling.id, partyIds: [ruling.id], partyNames: [ruling.name], seats: partySeatShare(country, ruling), totalSeats,
      majority: true, sharePct: 100, ideologySpread: 0, compatibility: 100, unity: ruling.unity || 65, stabilityScore: 80,
      projectedConfidence: 80, score: 100, rounds: 0, winning: true,
      note: 'Non-competitive system: no multiparty coalition bargaining is modeled.'
    }];
  }
  const pool = eligible.slice(0, 8);
  const raw = [];
  const maxSize = Math.min(4, pool.length);
  for (let mask = 1; mask < (1 << pool.length); mask += 1) {
    const subset = pool.filter((_, index) => mask & (1 << index));
    if (!subset.length || subset.length > maxSize) continue;
    const seats = subset.reduce((sum, party) => sum + partySeatShare(country, party), 0);
    const majority = seats > totalSeats / 2;
    raw.push({ subset, seats, majority });
  }
  const winning = raw.filter((item) => item.majority);
  const chosenRaw = winning.length ? winning : raw.sort((a, b) => b.seats - a.seats).slice(0, 8);
  const largestId = eligible[0]?.id;
  const options = chosenRaw.map(({ subset, seats, majority }) => {
    const ids = subset.map((party) => party.id);
    const positions = subset.map((party) => party.ideologyPosition || 0);
    const spread = Math.max(...positions) - Math.min(...positions);
    let compat = 0; let pairs = 0;
    for (let i = 0; i < subset.length; i += 1) for (let j = i + 1; j < subset.length; j += 1) { compat += partyPairCompatibility(subset[i], subset[j]); pairs += 1; }
    compat = pairs ? compat / pairs : 100;
    const unity = subset.reduce((sum, party) => sum + (Number(party.unity) || 65), 0) / subset.length;
    const stabilityScore = clamp(Math.round((seats / totalSeats) * 40 + unity * 0.3 + compat * 0.25 - spread * 0.08), 0, 100);
    const continuity = largestId && ids.includes(largestId) ? 6 : 0;
    const overlap = coalitionCommitments(subset).filter((item) => Math.abs(item.position) <= 15).length;
    const score = clamp(round2(compat * 0.42 + stabilityScore * 0.4 + (majority ? 12 : 0) + continuity + overlap * 2), 0, 100);
    return {
      id: ids.join('+'),
      partyIds: ids,
      partyNames: subset.map((party) => party.name),
      seats,
      totalSeats,
      majority,
      winning: majority,
      sharePct: round2(seats / totalSeats * 100),
      ideologySpread: Math.round(spread),
      compatibility: Math.round(compat),
      unity: Math.round(unity),
      stabilityScore,
      projectedConfidence: clamp(Math.round(stabilityScore * 0.65 + compat * 0.25 + (majority ? 8 : -12)), 0, 100),
      score,
      rounds: clamp(1 + Math.round(spread / 45) + (majority ? 0 : 1), 1, 5),
      policyOverlap: overlap
    };
  }).sort((a, b) => b.score - a.score || b.seats - a.seats || a.partyIds.join('+').localeCompare(b.partyIds.join('+')));
  return options.slice(0, 18);
}

export function negotiateCoalition(world, countryId, month = null, options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return { ok: false, reason: 'Country not found.' };
  const government = country.government;
  const state = politicalCountryState(world, country.id);
  const now = month || government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  ensurePartyModels(country, now);
  const capabilities = getPoliticalCapabilities(country);
  const allOptions = getCoalitionOptions(country);
  if (!allOptions.length) return { ok: false, reason: 'No eligible parties are available for coalition formation.' };
  const requestedIds = Array.isArray(options.partyIds) && options.partyIds.length
    ? [...new Set(options.partyIds.map(String))]
    : null;
  let chosen = null;
  if (requestedIds) {
    chosen = allOptions.find((item) => item.partyIds.length === requestedIds.length && item.partyIds.every((id) => requestedIds.includes(String(id)))) || null;
    if (!chosen) {
      const subset = (government.parties || []).filter((party) => requestedIds.includes(String(party.id)) && party.eligible !== false);
      if (subset.length) {
        const info = getParliamentInfo(country);
        const seats = subset.reduce((sum, party) => sum + partySeatShare(country, party), 0);
        const positions = subset.map((party) => party.ideologyPosition || 0);
        const spread = positions.length ? Math.max(...positions) - Math.min(...positions) : 0;
        chosen = {
          id: subset.map((party) => party.id).join('+'), partyIds: subset.map((party) => party.id), partyNames: subset.map((party) => party.name),
          seats, totalSeats: info.totalSeats, majority: seats > info.totalSeats / 2, sharePct: round2(seats / Math.max(1, info.totalSeats) * 100),
          ideologySpread: Math.round(spread), compatibility: clamp(Math.round(100 - spread * 0.5), 0, 100),
          unity: Math.round(subset.reduce((sum, party) => sum + (party.unity || 65), 0) / subset.length),
          stabilityScore: clamp(Math.round((seats / Math.max(1, info.totalSeats)) * 40 + 30 + (100 - spread) * 0.2), 0, 100),
          projectedConfidence: clamp(Math.round(60 - spread * 0.35 + (seats > info.totalSeats / 2 ? 12 : -10)), 0, 100),
          score: clamp(Math.round(70 - spread * 0.3 + (seats > info.totalSeats / 2 ? 12 : -10)), 0, 100), rounds: 2
        };
      }
    }
  } else {
    chosen = allOptions[0];
  }
  if (!chosen) return { ok: false, reason: 'No coalition option matches the requested parties.' };
  if (options.requireMajority && !chosen.majority) return { ok: false, reason: 'Requested coalition does not command a parliamentary majority.', options: allOptions.slice(0, 8) };
  const negotiation = {
    id: `coalition-talks-${country.id}-${state.id ? '' : ''}${world.politics.nextId++}`,
    month: now,
    status: 'agreed',
    initiatedBy: options.initiatedBy || 'ai-parties',
    requestedPartyIds: requestedIds || chosen.partyIds,
    options: allOptions.slice(0, 8).map((item) => ({ id: item.id, partyIds: item.partyIds, partyNames: item.partyNames, seats: item.seats, totalSeats: item.totalSeats, majority: item.majority, compatibility: item.compatibility, stabilityScore: item.stabilityScore, projectedConfidence: item.projectedConfidence, score: item.score, rounds: item.rounds })),
    chosen: { ...chosen },
    rounds: Array.from({ length: Math.min(5, chosen.rounds || 1) }, (_, index) => ({
      round: index + 1,
      topic: index === 0 ? 'Government programme and fiscal envelope' : index === 1 ? 'Ministerial portfolios' : index === 2 ? 'Red lines and policy guarantees' : 'Coalition discipline and review mechanism',
      outcome: index === (chosen.rounds || 1) - 1 ? 'agreement-reached' : 'narrowed-differences'
    })),
    constitutionalNote: capabilities.parliamentaryConfidence
      ? 'Coalition parties must sustain parliamentary confidence under the existing constitutional procedure.'
      : capabilities.presidential
        ? 'The president forms the executive; this agreement coordinates legislative voting and does not create a parliamentary confidence requirement.'
        : 'Coalition formation follows the national constitutional model.'
  };
  government.coalitionPartyIds = [...chosen.partyIds];
  const info = getParliamentInfo(country);
  const largest = chosen.partyIds.map((id) => findParty(country, id)).filter(Boolean).sort((a, b) => (b.seats || 0) - (a.seats || 0))[0];
  if (capabilities.parliamentaryConfidence && largest) {
    const candidate = candidateFor(country, largest, 'legislative');
    const leaderChanged = Boolean(government.leader && government.leader !== candidate.name);
    government.leader = candidate.name;
    government.leaderParty = largest.name;
    government.leaderTitle = government.headOfGovernment?.title || government.leaderTitle;
    government.headOfGovernment = officeRecord(government.headOfGovernment, {
      name: candidate.name,
      title: government.leaderTitle,
      office: 'head-of-government',
      since: `${now}-01`,
      party: largest.name,
      modeledCandidate: candidate.modeled
    });
    if (leaderChanged) government.leaderSinceYear = Number(String(now).slice(0, 4));
  }
  const cabinet = formCabinet(country, {
    month: now,
    date: `${now}-01`,
    system: capabilities.system,
    coalitionPartyIds: government.coalitionPartyIds,
    formedBy: 'coalition-negotiation'
  });
  const agreement = establishCoalitionAgreement(country, now, government.coalitionPartyIds, {
    source: 'coalition-negotiation', system: capabilities.system, totalSeats: info.totalSeats, coalitionSeats: chosen.seats,
    majority: chosen.majority, notify: true
  });
  negotiation.chosen.partyNames = chosen.partyNames;
  negotiation.agreementId = agreement.id;
  negotiation.confidenceScore = agreement.confidenceScore;
  state.coalitionNegotiations.push(negotiation);
  capList(state.coalitionNegotiations, 20);
  government.history.push({
    type: 'cabinet-formed', date: `${now}-01`, month: now, cabinetId: cabinet.id,
    partyNames: cabinet.ministers.filter((minister) => minister.partyName).map((minister) => minister.partyName).filter((name, index, list) => list.indexOf(name) === index),
    ministerCount: cabinet.ministers.length, system: capabilities.system, source: cabinet.source, confidence: 'modeled'
  });
  capList(government.history, 400);
  if (world?.events) {
    world.events.push({
      id: `coalition-formed-${country.id}-${now}-${agreement.id}`, type: 'coalition-formed', countryId: country.id, month: now,
      coalitionId: agreement.id, coalitionPartyIds: [...agreement.coalitionPartyIds], coalitionPartyNames: [...agreement.coalitionPartyNames],
      coalitionSeats: agreement.coalitionSeats, totalSeats: agreement.totalSeats, majority: agreement.majority
    });
    capList(world.events, 240);
  }
  for (const id of agreement.coalitionPartyIds) {
    const party = findParty(country, id);
    if (party) addPartyActivity(party, now, 'coalition-negotiation', `Joined coalition agreement ${agreement.id}`);
  }
  refreshPartyRelationships(country);
  return { ok: true, negotiation, agreement, cabinet, options: allOptions.slice(0, 8), coalitionPartyIds: [...agreement.coalitionPartyIds] };
}

function addPartyActivity(party, month, type, detail, extra = {}) {
  if (!party) return;
  if (!Array.isArray(party.recentActivities)) party.recentActivities = [];
  party.recentActivities.unshift({ month: month || null, type, detail, ...extra });
  capList(party.recentActivities, 12);
  if (!Array.isArray(party.history)) party.history = [];
  party.history.unshift({ month: month || null, type, detail, ...extra });
  capList(party.history, 40);
}

/* ------------------------------------------------------------------ */
/* Parliamentary legislation and voting                                */
/* ------------------------------------------------------------------ */

function ministryLabel(ministryId) {
  const found = CABINET_PORTFOLIOS.find(([key]) => key === ministryId);
  return found ? found[1] : String(ministryId || 'Government').replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function responsibleMinisterFor(country, ministryId) {
  const key = ministryId || 'finance';
  const minister = country?.statecraft?.ministries?.find((entry) => entry.ministryId === key || entry.legacyGroup === key);
  return {
    ministryId: key,
    ministryName: minister?.ministryName || ministryLabel(key),
    ministerName: minister?.name || null,
    ministerTitle: minister?.title || `Minister of ${ministryLabel(key)}`,
    modeled: !minister?.name
  };
}

function policyPositionFromEffects(effects = {}, ministryId = '', statecraftMinistryId = '') {
  const ministry = String(statecraftMinistryId || ministryId || '').toLowerCase();
  if (Number.isFinite(effects.spending)) return clamp(50 - Number(effects.spending), -100, 100);
  if (Number.isFinite(effects.taxCut)) return clamp(Number(effects.taxCut), -100, 100);
  const growth = Number(effects.growth) || 0;
  const approval = Number(effects.approval) || 0;
  if (/health|welfare|education|environment|climate|housing|social/.test(ministry)) return -28;
  if (/defense|security|internal|police|border|military/.test(ministry)) return 22;
  if (/finance|economy|trade|tax/.test(ministry)) return growth > 0 && approval < 0 ? 12 : 4;
  if (/infrastructure|transport|energy|agriculture|science/.test(ministry)) return -6;
  return 0;
}

function deriveBillPosition(country, bill) {
  if (Number.isFinite(bill.policyPosition)) return clamp(bill.policyPosition, -100, 100);
  if (Number.isFinite(bill.ideologyPosition)) return clamp(bill.ideologyPosition, -100, 100);
  const fromEffects = policyPositionFromEffects(bill.effects || {}, bill.ministryId || bill.department, bill.ministryId);
  if (Math.abs(fromEffects) > 0.01) return fromEffects;
  const coalition = (country.government.coalitionPartyIds || []).map((id) => findParty(country, id)).filter(Boolean);
  if (coalition.length) return clamp(Math.round(coalition.reduce((sum, party) => sum + (party.ideologyPosition || 0), 0) / coalition.length), -100, 100);
  return 0;
}

function financialImpactFor(bill) {
  if (bill.financialImpact && typeof bill.financialImpact === 'object') {
    return {
      costUsd: Math.max(0, Number(bill.financialImpact.costUsd) || 0),
      budgetEffect: bill.financialImpact.budgetEffect || 'One-off programme cost charged to the treasury',
      summary: bill.financialImpact.summary || (Number(bill.financialImpact.costUsd) > 0 ? `Commits ${Math.round(Number(bill.financialImpact.costUsd)).toLocaleString('en-US')} USD` : 'No direct outlay asserted')
    };
  }
  if (typeof bill.financialImpact === 'string' && bill.financialImpact.trim()) return { costUsd: Math.max(0, Number(bill.costUsd) || 0), budgetEffect: bill.financialImpact, summary: bill.financialImpact };
  const cost = Math.max(0, Number(bill.costUsd) || Number(bill.financialImpact) || 0);
  return {
    costUsd: cost,
    budgetEffect: cost > 0 ? 'Programme spending charged through the responsible ministry budget' : 'No direct fiscal outlay; administrative and regulatory effects only',
    summary: cost > 0 ? `Estimated programme cost of ${Math.round(cost).toLocaleString('en-US')} USD` : 'Negligible direct fiscal cost in the current model'
  };
}

function defaultBillConsequences(country, bill) {
  if (Array.isArray(bill.expectedConsequences) && bill.expectedConsequences.length) return bill.expectedConsequences.map(String);
  const effects = bill.effects || {};
  const consequences = [];
  if (Number.isFinite(effects.approval)) consequences.push(effects.approval >= 0 ? 'Public approval expected to improve modestly' : 'Public approval expected to face pressure');
  if (Number.isFinite(effects.stability)) consequences.push(effects.stability >= 0 ? 'Political stability expected to strengthen' : 'Political stability may be tested');
  if (Number.isFinite(effects.growth)) consequences.push(effects.growth >= 0 ? 'Positive growth impulse modelled' : 'Growth drag modelled');
  if (Number.isFinite(effects.inflation)) consequences.push(effects.inflation <= 0 ? 'Inflation pressure expected to ease' : 'Inflation pressure may increase');
  if (Number.isFinite(effects.unemployment)) consequences.push(effects.unemployment <= 0 ? 'Employment conditions expected to improve' : 'Labour-market pressure may rise');
  if (/environment|climate|energy/.test(String(bill.issue || bill.ministryId || ''))) consequences.push('Environmental and energy transition effects monitored by the responsible ministry');
  if (/security|defense/.test(String(bill.issue || bill.ministryId || ''))) consequences.push('Security posture and civil-liberties safeguards remain under oversight');
  if (!consequences.length) consequences.push('Implementation will be monitored through the responsible ministry and fiscal framework');
  return consequences;
}

function billSponsorParty(country, bill) {
  const parties = country.government.parties || [];
  if (bill.sponsorPartyId) return findParty(country, bill.sponsorPartyId);
  if (bill.sponsor === 'opposition') {
    const coalition = new Set((country.government.coalitionPartyIds || []).map(String));
    return parties.filter((party) => party.eligible !== false && !coalition.has(String(party.id))).sort((a, b) => (b.supportPct || 0) - (a.supportPct || 0))[0] || null;
  }
  return parties.find((party) => (country.government.coalitionPartyIds || []).map(String).includes(String(party.id)))
    || parties.find((party) => party.role === 'governing') || parties[0] || null;
}

function isGovernmentBill(country, bill, sponsorParty) {
  if (bill.sponsor === 'opposition') return false;
  if (bill.sponsor === 'government' || bill.source === 'government' || bill.sourceProposalId) return true;
  const coalition = new Set((country.government.coalitionPartyIds || []).map(String));
  return Boolean(sponsorParty && coalition.has(String(sponsorParty.id)));
}

export function decidePartyVote(world, country, party, bill, month = null) {
  const government = country.government;
  const capabilities = getPoliticalCapabilities(country);
  const agreement = government.coalitionAgreement;
  const coalitionIds = new Set((government.coalitionPartyIds || []).map(String));
  const sponsorParty = billSponsorParty(country, bill);
  const sponsorId = sponsorParty ? String(sponsorParty.id) : null;
  const billPosition = deriveBillPosition(country, bill);
  const partyPosition = Number.isFinite(party.ideologyPosition) ? party.ideologyPosition : ideologyScore(party);
  const distance = Math.abs(partyPosition - billPosition);
  const alignment = clamp(100 - distance * 0.7, 0, 100);
  const issue = bill.issue || issueFromMinistry(bill.ministryId || bill.department);
  const coalitionMember = capabilities.competitiveLegislature && (coalitionIds.has(String(party.id)) || party.role === 'governing');
  const isSponsor = sponsorId && sponsorId === String(party.id);
  const governmentBill = isGovernmentBill(country, bill, sponsorParty);
  const approval = Number.isFinite(government.approval) ? government.approval : 50;
  const effects = bill.effects || {};
  const econ = country.economy || {};
  const fiscal = econ.fiscal || {};
  let score = (alignment - 50) * 0.78;

  if (!capabilities.competitiveLegislature) {
    const ruling = coalitionMember || isSponsor || party.role === 'governing';
    return {
      partyId: party.id, partyName: party.name, seats: partySeatShare(country, party),
      vote: ruling ? 'yes' : 'no', score: ruling ? 40 : -40, alignment: round2(alignment),
      coalition: Boolean(coalitionMember), isSponsor: Boolean(isSponsor), governmentBill,
      whipped: true, rebellion: false,
      reason: ruling ? 'Ruling-party discipline in a non-competitive constitutional system' : 'No autonomous parliamentary influence under the current constitutional system'
    };
  }

  const promise = (party.electionPromises || []).find((item) => item.issue === issue);
  if (promise) {
    const promiseDistance = Math.abs((promise.position || 0) - billPosition);
    score += ((100 - promiseDistance) / 100 - 0.45) * (6 + (promise.priority || 2) * 1.6);
  }
  if (isSponsor) score += 46;
  if (coalitionMember) {
    const discipline = Number(agreement?.disciplinePct) || Math.round(50 + (party.unity || 65) * 0.3);
    score += 30 + (discipline - 50) * 0.2;
    if (alignment < 35) score -= (35 - alignment) * 0.85;
    if (approval < 32 && effects.approval < 0) score -= 7;
  } else if (!isSponsor) {
    score -= 15;
    if (alignment >= 68) score += 12;
  }
  if (effects.approval > 0 && alignment >= 55) score += 4;
  if (effects.approval < 0 && alignment <= 45) score += 3;

  const gdp = Math.max(1, Number(econ.gdp) || 0);
  const cost = Math.max(0, Number(bill.financialImpact?.costUsd ?? bill.costUsd) || 0);
  const costRatio = cost / gdp;
  const rightWing = partyPosition > 15;
  const leftWing = partyPosition < -15;
  if (costRatio > 0.01 && rightWing) score -= Math.min(12, costRatio * 240 + 4);
  if (leftWing && /health|welfare|education|infrastructure|housing|climate/.test(issue) && cost > 0) score += 6;
  if (Number(effects.inflation) > 0.3 && rightWing) score -= 5;
  if (Number(effects.growth) > 0 && !rightWing) score += 3;

  const conflict = String(country.security?.conflictStatus || 'peace') !== 'peace';
  const inflation = Number(econ.inflation) || 0;
  const unemployment = Number(econ.unemployment) || 0;
  if (conflict && /security|defense|foreign/.test(issue)) score += 9;
  if (inflation > 9 && /tax|spending|welfare|energy/.test(issue) && rightWing) score -= 5;
  if (unemployment > 10 && /welfare|jobs|economy/.test(issue) && leftWing) score += 5;
  if (Number(fiscal.publicDebtSharePct) > 95 && cost > 0 && rightWing) score -= 6;

  const sponsorRelationship = sponsorParty && sponsorId !== String(party.id) ? party.relationships?.[sponsorId] : null;
  if (sponsorRelationship) {
    if (sponsorRelationship.score >= 68) score += 5;
    else if (sponsorRelationship.score <= 32) score -= 5;
  }
  if (governmentBill && !coalitionMember) {
    const leaderParty = findParty(country, government.coalitionPartyIds?.[0]);
    if (leaderParty && party.relationships?.[leaderParty.id]?.score <= 30) score -= 4;
  }
  const concessions = Array.isArray(bill.concessions) ? bill.concessions.length : 0;
  if (concessions) score += Math.min(18, concessions * 6);
  if (Number.isFinite(bill.negotiationBonus)) score += clamp(bill.negotiationBonus, -20, 20);
  if (bill.revised || bill.revisionCount > 0) score += Math.min(8, (bill.revisionCount || 1) * 4);
  if (bill.emergency || bill.nationalUnity) score += alignment >= 35 ? 10 : 2;

  score += jitter(`${country.id}:${bill.id || bill.title}:${month || ''}:${party.id}`) * 3;
  score = round2(score);

  let vote;
  let rebellion = false;
  const unity = Number(party.unity) || 65;
  const coalitionLoyalty = Number.isFinite(party.coalitionLoyalty) ? clamp(party.coalitionLoyalty, 0, 100) : unity;
  if (isSponsor) {
    vote = score >= -12 ? 'yes' : 'abstain';
  } else if (coalitionMember && governmentBill) {
    const rebelRisk = alignment < 35 && (unity < 62 || coalitionLoyalty < 45);
    if (rebelRisk && coalitionLoyalty <= 35) { vote = 'no'; rebellion = true; }
    else if (score >= 6) vote = 'yes';
    else if (rebelRisk && score < -6) { vote = 'no'; rebellion = true; }
    else if (rebelRisk && score < 2) { vote = 'abstain'; rebellion = true; }
    else vote = 'yes';
  } else {
    const threshold = unity >= 72 ? 3 : 7;
    if (score >= threshold) vote = 'yes';
    else if (score <= -12) vote = 'no';
    else vote = 'abstain';
  }

  const reason = vote === 'yes'
    ? (isSponsor ? 'Sponsoring party supports its own legislative proposal'
      : coalitionMember ? 'Coalition discipline and shared programme commitments'
        : alignment >= 68 ? `Constructive alignment with the party platform on ${issue}`
          : 'Party deems the proposal acceptable on balance')
    : vote === 'no'
      ? (coalitionMember ? `Coalition rebellion: the bill conflicts with the party's core ${issue} platform`
        : alignment <= 35 ? `Opposition to the proposal on ideological and ${issue} grounds`
          : 'Party opposes the proposal after weighing its programme and interests')
      : 'Mixed alignment: party abstains and presses for amendments';

  return {
    partyId: party.id,
    partyName: party.name,
    abbreviation: party.abbreviation || null,
    seats: partySeatShare(country, party),
    vote,
    score,
    alignment: round2(alignment),
    coalition: Boolean(coalitionMember),
    isSponsor: Boolean(isSponsor),
    governmentBill,
    whipped: Boolean((coalitionMember && governmentBill) || isSponsor),
    rebellion,
    reason
  };
}

function applyBillEffects(world, country, bill, vote, month) {
  const government = country.government;
  const effects = bill.effects || {};
  const approvalDelta = Number.isFinite(effects.approval) ? clamp(effects.approval * 0.35, -6, 6) : 0;
  const stabilityDelta = Number.isFinite(effects.stability) ? clamp(effects.stability * 0.5, -5, 5) : 0;
  if (approvalDelta) government.approval = clamp((government.approval ?? 50) + approvalDelta, 0, 100);
  if (stabilityDelta) government.stability = clamp((government.stability ?? 50) + stabilityDelta, 0, 100);
  const economy = country.economy;
  if (economy) {
    if (Number.isFinite(effects.growth)) economy.growth = round2((Number(economy.growth) || 0) + clamp(effects.growth * 0.25, -1.5, 1.5));
    if (Number.isFinite(effects.inflation)) economy.inflation = round2(Math.max(0, (Number(economy.inflation) || 0) + clamp(effects.inflation * 0.12, -1, 1)));
    if (Number.isFinite(effects.unemployment)) economy.unemployment = clamp(round2((Number(economy.unemployment) || 0) + clamp(effects.unemployment * 0.15, -1, 1)), 0, 100);
  }
  const sponsorId = bill.sponsorPartyId || null;
  const issue = bill.issue || issueFromMinistry(bill.ministryId);
  for (const party of government.parties || []) {
    if (party.id === sponsorId) {
      const promise = (party.electionPromises || []).find((item) => item.issue === issue);
      if (promise) {
        promise.progress = clamp(Math.round((promise.progress || 0) + 30), 0, 100);
        promise.status = 'in-progress';
      }
      party.politicalInfluence = clamp(Math.round((party.politicalInfluence || 30) + 3), 0, 100);
    }
    if (vote.partyVotes?.find((entry) => String(entry.partyId) === String(party.id))?.vote === 'yes') {
      party.unity = clamp((party.unity || 65) + 0.4, 0, 100);
    }
  }
  const record = { month: month || null, billId: bill.id, title: bill.title, passed: vote.passed, approvalDelta: round2(approvalDelta), stabilityDelta: round2(stabilityDelta), effects: { ...effects } };
  if (world) {
    const state = politicalCountryState(world, country.id);
    state.lastBillEffects = record;
  }
}

export function runParliamentaryVote(world, country, billInput = {}, month = null, options = {}) {
  if (!country) return { ok: false, reason: 'Country not found.' };
  const government = country.government;
  ensurePartyModels(country, month);
  const state = world ? politicalCountryState(world, country.id) : null;
  const now = month || government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  const capabilities = getPoliticalCapabilities(country);
  const info = getParliamentInfo(country);
  const totalSeats = info.totalSeats || 1;
  const sponsorParty = billSponsorParty(country, billInput);
  const bill = {
    id: billInput.id || `bill-${country.id}-${state ? world.politics.nextId++ : `${now}-${hashText(`${country.id}:${billInput.title}:${now}`) % 100000}`}`,
    title: billInput.title || 'Legislative proposal',
    ministryId: billInput.ministryId || billInput.department || 'finance',
    department: billInput.department || ministryLabel(billInput.ministryId || 'finance'),
    explanation: billInput.explanation || billInput.politicalExplanation || billInput.analysis || 'Legislative proposal submitted for parliamentary decision.',
    politicalExplanation: billInput.politicalExplanation || billInput.explanation || billInput.analysis || 'Legislative proposal submitted for parliamentary decision.',
    financialImpact: financialImpactFor(billInput),
    expectedConsequences: defaultBillConsequences(country, billInput),
    issue: billInput.issue || issueFromMinistry(billInput.ministryId || billInput.department),
    policyPosition: deriveBillPosition(country, billInput),
    sponsor: billInput.sponsor || (sponsorParty && (government.coalitionPartyIds || []).map(String).includes(String(sponsorParty.id)) ? 'government' : (billInput.sponsorPartyId ? 'opposition' : 'government')),
    sponsorPartyId: sponsorParty?.id || null,
    sponsorPartyName: sponsorParty?.name || 'Government',
    source: billInput.source || 'parliamentary-process',
    sourceProposalId: billInput.sourceProposalId || null,
    effects: billInput.effects || {},
    concessions: Array.isArray(billInput.concessions) ? [...billInput.concessions] : [],
    revisionCount: billInput.revisionCount || 0,
    revised: Boolean(billInput.revised),
    emergency: Boolean(billInput.emergency),
    nationalUnity: Boolean(billInput.nationalUnity),
    negotiationBonus: billInput.negotiationBonus || 0,
    breakdown: billInput.breakdown || null
  };
  const responsible = responsibleMinisterFor(country, bill.ministryId);
  const seatById = new Map(info.composition.map((item) => [String(item.partyId), item.seats || 0]));
  const parties = (government.parties || []).filter((party) => party && party.eligible !== false && !party.banned);
  const partyVotes = parties.map((party) => {
    const decision = decidePartyVote(world, country, party, bill, now);
    const seats = seatById.get(String(party.id)) || 0;
    return { ...decision, seats, votePct: round2(party.supportPct || 0) };
  }).sort((a, b) => b.seats - a.seats || b.votePct - a.votePct);
  let yesSeats = partyVotes.filter((entry) => entry.vote === 'yes').reduce((sum, entry) => sum + entry.seats, 0);
  let noSeats = partyVotes.filter((entry) => entry.vote === 'no').reduce((sum, entry) => sum + entry.seats, 0);
  let abstainSeats = partyVotes.filter((entry) => entry.vote === 'abstain').reduce((sum, entry) => sum + entry.seats, 0);
  const countedSeats = yesSeats + noSeats + abstainSeats;
  if (countedSeats < totalSeats && partyVotes.length) {
    const shortfall = totalSeats - countedSeats;
    const winner = [...partyVotes].sort((a, b) => b.seats - a.seats || b.votePct - a.votePct)[0];
    if (winner) {
      if (winner.vote === 'yes') yesSeats += shortfall;
      else if (winner.vote === 'no') noSeats += shortfall;
      else abstainSeats += shortfall;
    }
  }
  const threshold = info.majorityThreshold || Math.floor(totalSeats / 2) + 1;
  let passed = yesSeats >= threshold;
  if (!capabilities.competitiveLegislature) {
    passed = yesSeats >= threshold;
  }
  const supportPct = round2(totalSeats > 0 ? yesSeats / totalSeats * 100 : 0);
  const supportingParties = partyVotes.filter((entry) => entry.vote === 'yes').map((entry) => ({ partyId: entry.partyId, partyName: entry.partyName, seats: entry.seats }));
  const opposingParties = partyVotes.filter((entry) => entry.vote === 'no').map((entry) => ({ partyId: entry.partyId, partyName: entry.partyName, seats: entry.seats }));
  const abstainingParties = partyVotes.filter((entry) => entry.vote === 'abstain').map((entry) => ({ partyId: entry.partyId, partyName: entry.partyName, seats: entry.seats }));
  const vote = {
    id: `vote-${country.id}-${now}-${state ? world.politics.nextId++ : (hashText(`${bill.id}:${now}`) % 100000)}`,
    billId: bill.id,
    countryId: String(country.id),
    month: now,
    date: billInput.date || `${now}-01`,
    title: bill.title,
    responsibility: responsible,
    responsibleMinister: responsible.ministerTitle,
    ministryId: responsible.ministryId,
    department: responsible.ministryName,
    explanation: bill.explanation,
    politicalExplanation: bill.politicalExplanation,
    financialImpact: bill.financialImpact,
    expectedConsequences: bill.expectedConsequences,
    sponsor: bill.sponsor,
    sponsorPartyId: bill.sponsorPartyId,
    sponsorPartyName: bill.sponsorPartyName,
    issue: bill.issue,
    policyPosition: bill.policyPosition,
    system: capabilities.system,
    systemLabel: capabilities.systemLabel,
    constitutionalNote: capabilities.presidential
      ? 'The legislature votes on the proposal as a separate branch; this is not a confidence vote in the president.'
      : capabilities.parliamentaryConfidence
        ? 'The vote is taken under the parliamentary confidence procedure; a government defeat may carry political consequences.'
        : 'The vote follows the national constitutional procedure for the legislature.',
    partyVotes,
    supportingParties,
    opposingParties,
    abstainingParties,
    yesSeats,
    noSeats,
    abstainSeats,
    totalSeats,
    majorityThreshold: threshold,
    supportPct,
    passed,
    result: passed ? 'passed' : 'rejected',
    note: passed
      ? `Passed by ${yesSeats} votes to ${noSeats} (${supportPct}% of the chamber).`
      : `Rejected by ${noSeats} votes to ${yesSeats} (${supportPct}% support; ${threshold} needed).`,
    effectsApplied: false,
    source: 'Parliamentary vote model'
  };
  vote.yesVotes = yesSeats;
  vote.noVotes = noSeats;
  vote.abstainVotes = abstainSeats;

  if (passed) {
    government.laws ||= [];
    government.laws.unshift({
      id: bill.id, title: bill.title, month: now, date: vote.date, passed: true, status: 'enacted',
      ministryId: responsible.ministryId, department: responsible.ministryName, sponsorPartyId: bill.sponsorPartyId,
      sponsorPartyName: bill.sponsorPartyName, voteId: vote.id, yesSeats, noSeats, abstainSeats, totalSeats,
      supportPct, explanation: bill.explanation, financialImpact: bill.financialImpact,
      expectedConsequences: bill.expectedConsequences, source: 'Parliamentary vote model', confidence: 'simulated'
    });
    capList(government.laws, 50);
  }

  if (state) {
    state.votes.push({ ...vote, partyVotes: partyVotes.map((entry) => ({ ...entry })) });
    capList(state.votes, 60);
  }
  government.parliament ||= {};
  government.parliament.lastVote = vote;

  const majorityCoalition = (government.coalitionPartyIds || []).map(String);
  if (capabilities.competitiveLegislature && government.coalitionAgreement?.status === 'active' && isGovernmentBill(country, bill, sponsorParty)) {
    const agreement = government.coalitionAgreement;
    for (const entry of partyVotes) {
      if (!majorityCoalition.includes(String(entry.partyId))) continue;
      if (entry.vote === 'yes') continue;
      const violation = {
        month: now, voteId: vote.id, billId: bill.id, billTitle: bill.title, partyId: entry.partyId, partyName: entry.partyName,
        vote: entry.vote, rebellious: Boolean(entry.rebellion), severity: entry.vote === 'no' ? 2 : 1,
        detail: `${entry.partyName} voted ${entry.vote} on government bill "${bill.title}".`
      };
      agreement.violations.push(violation);
      capList(agreement.violations, 20);
      agreement.history.push({ month: now, event: 'coalition-discipline-violation', partyId: entry.partyId, partyName: entry.partyName, billTitle: bill.title, vote: entry.vote });
      capList(agreement.history, 30);
      const party = findParty(country, entry.partyId);
      if (party) {
        addPartyActivity(party, now, 'coalition-violation', `Voted ${entry.vote} against coalition position on ${bill.title}`);
        party.unity = clamp((party.unity || 65) - (entry.vote === 'no' ? 2 : 1), 0, 100);
      }
    }
    if (!passed) {
      agreement.confidenceScore = clamp((agreement.confidenceScore || 50) - 8, 0, 100);
      agreement.history.push({ month: now, event: 'government-bill-defeated', billTitle: bill.title });
      capList(agreement.history, 30);
    }
  }

  if (!passed && capabilities.competitiveLegislature && isGovernmentBill(country, bill, sponsorParty)) {
    government.approval = clamp((government.approval ?? 50) - 1.2, 0, 100);
    government.stability = clamp((government.stability ?? 50) - 1, 0, 100);
    government.history.push({ type: 'government-defeat', date: vote.date, month: now, billId: bill.id, voteId: vote.id, title: bill.title, yesSeats, noSeats, totalSeats, sponsorPartyName: bill.sponsorPartyName });
    capList(government.history, 400);
  }

  government.history.push({
    type: 'parliamentary-vote', date: vote.date, month: now, voteId: vote.id, billId: bill.id, title: bill.title,
    passed, result: vote.result, yesSeats, noSeats, abstainSeats, totalSeats, supportPct, majorityThreshold: threshold,
    ministryId: responsible.ministryId, responsibleMinister: responsible.ministerTitle, department: responsible.ministryName,
    sponsorPartyId: bill.sponsorPartyId, sponsorPartyName: bill.sponsorPartyName, issue: bill.issue,
    explanation: bill.explanation, financialImpact: bill.financialImpact, expectedConsequences: bill.expectedConsequences,
    supportingParties: supportingParties.map((item) => item.partyName), opposingParties: opposingParties.map((item) => item.partyName),
    abstainingParties: abstainingParties.map((item) => item.partyName), system: capabilities.system
  });
  capList(government.history, 400);

  if (world?.events && options.recordEvent !== false) {
    world.events.push({
      id: `vote-${country.id}-${vote.id}`, type: 'parliamentary-vote', countryId: country.id, month: now, date: vote.date,
      voteId: vote.id, billId: bill.id, title: bill.title, passed, supportPct, yesSeats, noSeats, totalSeats,
      sponsorPartyId: bill.sponsorPartyId, sponsorPartyName: bill.sponsorPartyName, issue: bill.issue
    });
    capList(world.events, 240);
  }

  if (passed && options.applyEffects !== false) {
    applyBillEffects(world, country, bill, vote, now);
    vote.effectsApplied = true;
  }
  if (bill.sponsorPartyId) {
    const sponsor = findParty(country, bill.sponsorPartyId);
    if (sponsor) addPartyActivity(sponsor, now, passed ? 'legislation-passed' : 'legislation-defeated', `${passed ? 'Secured passage of' : 'Failed to pass'} "${bill.title}"`, { billId: bill.id, voteId: vote.id });
  }
  return vote;
}

export function proposalToBill(country, proposal, options = {}) {
  const ministryId = proposal.ministryId || 'finance';
  const effects = proposal.effects || {};
  const option = proposal.options?.find((item) => item.id === (options.optionId || 'approve')) || proposal.options?.[0];
  const mergedEffects = { ...effects, ...(option?.effects || {}) };
  const title = proposal.title || 'Ministerial proposal';
  const explanation = proposal.recommendation || proposal.analysis || proposal.issue || `${title} submitted by the responsible ministry for parliamentary decision.`;
  return {
    id: options.billId || `bill-${country.id}-${proposal.id}`,
    sourceProposalId: proposal.id,
    title,
    ministryId,
    department: ministryLabel(ministryId),
    explanation,
    politicalExplanation: explanation,
    financialImpact: {
      costUsd: Math.max(0, Number(option?.costUsd ?? proposal.costUsd) || 0),
      budgetEffect: (option?.costUsd ?? proposal.costUsd) > 0 ? 'Charged to the treasury through the responsible ministry budget' : 'No direct outlay; administrative or regulatory measure',
      summary: (option?.costUsd ?? proposal.costUsd) > 0 ? `Cost of ${Math.round(Number(option?.costUsd ?? proposal.costUsd)).toLocaleString('en-US')} USD` : 'No direct fiscal cost asserted'
    },
    expectedConsequences: defaultBillConsequences(country, { ...proposal, effects: mergedEffects, ministryId }),
    issue: proposal.issue ? issueFromMinistry(ministryId) : issueFromMinistry(ministryId),
    policyPosition: policyPositionFromEffects(mergedEffects, ministryId),
    sponsor: 'government',
    effects: mergedEffects,
    concessions: proposal.concessions || [],
    revisionCount: proposal.revisionCount || 0,
    revised: Boolean(proposal.revisionCount),
    negotiationBonus: proposal.negotiationBonus || 0,
    date: options.date || null,
    source: 'statecraft-proposal'
  };
}

export function parliamentaryVoteForProposal(world, country, proposal, month = null, options = {}) {
  const bill = proposalToBill(country, proposal, options);
  const combinedEffects = { ...(proposal.effects || {}), ...(proposal.options?.find((item) => item.id === (options.optionId || 'approve'))?.effects || {}) };
  bill.effects = combinedEffects;
  return runParliamentaryVote(world, country, bill, month, { applyEffects: false, ...options });
}

export function proposeLegislation(world, countryId, input = {}, month = null, options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return { ok: false, reason: 'Country not found.' };
  ensurePartyModels(country, month);
  const state = politicalCountryState(world, country.id);
  const capabilities = getPoliticalCapabilities(country);
  if (!capabilities.canProposeLegislation && capabilities.competitiveLegislature) return { ok: false, reason: 'The current constitutional system does not permit this legislative procedure.' };
  const inputCopy = { ...input };
  if (!inputCopy.id) inputCopy.id = `bill-${country.id}-${world.politics.nextId++}`;
  if (!inputCopy.sponsor) inputCopy.sponsor = inputCopy.sponsorPartyId ? 'opposition' : 'government';
  if (inputCopy.sponsor === 'government' && !inputCopy.sponsorPartyId) {
    const leaderParty = findParty(country, country.government.coalitionPartyIds?.[0]) || (country.government.parties || [])[0];
    inputCopy.sponsorPartyId = leaderParty?.id || null;
  }
  const vote = runParliamentaryVote(world, country, inputCopy, month, { applyEffects: true, ...options });
  return { ok: true, billId: vote.billId, vote, passed: vote.passed, title: vote.title, state };
}

/* ------------------------------------------------------------------ */
/* Opposition monitoring and no-confidence procedure                    */
/* ------------------------------------------------------------------ */

export function assessGovernmentRecord(country) {
  const government = country?.government || {};
  const economy = country?.economy || {};
  const fiscal = economy.fiscal || {};
  const coalitionParties = (government.coalitionPartyIds || []).map((id) => findParty(country, id)).filter(Boolean);
  const averagePosition = coalitionParties.length
    ? coalitionParties.reduce((sum, party) => sum + (Number(party.ideologyPosition) || ideologyScore(party)), 0) / coalitionParties.length
    : clamp(Number(government.electorateIdeology) || 0, -100, 100);
  const approval = Number.isFinite(government.approval) ? government.approval : 50;
  const stability = Number.isFinite(government.stability) ? government.stability : 50;
  const growth = Number(economy.growth) || 0;
  const inflation = Number(economy.inflation) || 0;
  const unemployment = Number(economy.unemployment) || 0;
  const debt = Number(fiscal.publicDebtSharePct) || 0;
  const integrity = Number.isFinite(government.integrity) ? government.integrity : 50;
  const performanceScore = clamp(Math.round(50 + growth * 3 - Math.max(0, inflation - 3) * 2.2 - Math.max(0, unemployment - 5) * 2.2 - Math.max(0, debt - 70) * 0.25 + (approval - 50) * 0.25 + (stability - 50) * 0.12 + (integrity - 50) * 0.12), 0, 100);
  const issues = [];
  if (inflation > 6) issues.push({ issue: 'cost-of-living', label: 'Cost of living', severity: clamp((inflation - 4) / 12, 0.2, 1), detail: `Inflation is ${round2(inflation)}%, pressuring household budgets.` });
  if (unemployment > 7) issues.push({ issue: 'employment', label: 'Employment', severity: clamp((unemployment - 5) / 14, 0.2, 1), detail: `Unemployment stands at ${round2(unemployment)}%.` });
  if (growth < 1) issues.push({ issue: 'economy', label: 'Growth and investment', severity: clamp((1.5 - growth) / 10, 0.15, 1), detail: `GDP growth is ${round2(growth)}%, below the government's stated trajectory.` });
  if (debt > 85) issues.push({ issue: 'fiscal', label: 'Public debt', severity: clamp((debt - 70) / 60, 0.2, 1), detail: `Public debt is ${round2(debt)}% of GDP.` });
  if (approval < 42) issues.push({ issue: 'trust', label: 'Government trust', severity: clamp((45 - approval) / 40, 0.2, 1), detail: `Government approval is ${round2(approval)}%.` });
  if (integrity < 48) issues.push({ issue: 'governance', label: 'Integrity and transparency', severity: clamp((50 - integrity) / 35, 0.2, 1), detail: `Governance integrity is assessed at ${round2(integrity)}/100.` });
  if (String(country?.security?.conflictStatus || 'peace') !== 'peace') issues.push({ issue: 'security', label: 'Security and conflict', severity: 0.75, detail: 'The country is involved in an active conflict, raising scrutiny of security policy.' });
  const recentLaws = (government.laws || []).slice(0, 6).map((law) => ({ id: law.id, title: law.title, month: law.month, issue: law.issue, status: law.status, ministryId: law.ministryId, sponsorPartyName: law.sponsorPartyName }));
  const recentActions = (government.history || []).slice(-12).filter((entry) => ['parliamentary-vote', 'government-defeat', 'opposition-action', 'coalition-formed', 'leadership-transition', 'cabinet-formed'].includes(entry.type)).map((entry) => ({ type: entry.type, month: entry.month, title: entry.title || entry.billTitle || entry.coalitionPartyNames?.join(', ') || entry.type, passed: entry.passed, partyName: entry.partyName, partyId: entry.partyId }));
  if (issues.length < 2) issues.push({ issue: 'public-services', label: 'Public services', severity: clamp(0.3 + (50 - performanceScore) / 180, 0.1, 0.7), detail: 'Opposition parties continue to contest service delivery and budget priorities.' });
  return {
    policyPosition: Math.round(averagePosition),
    performanceScore,
    approval: round2(approval),
    stability: round2(stability),
    issues: issues.sort((a, b) => b.severity - a.severity),
    recentLaws,
    recentActions,
    indicators: { growth: round2(growth), inflation: round2(inflation), unemployment: round2(unemployment), debtSharePct: round2(debt), integrity: round2(integrity) },
    summary: performanceScore >= 62 ? 'Government record is relatively strong; opposition criticism is more selective.' : performanceScore >= 45 ? 'Mixed governing record; opposition parties target specific failures and alternatives.' : 'Weak governing record; opposition pressure and public dissatisfaction are elevated.'
  };
}

function oppositionCooldownReady(state, key, now, months) {
  const last = state.cooldowns[key];
  return !last || monthOrdinal(now) - monthOrdinal(last) >= months;
}
function setOppositionCooldown(state, key, month) { state.cooldowns[key] = month; }

function oppositionIssuesFor(country, party, record) {
  const promises = party.electionPromises || [];
  const preferredIssues = promises.filter((item) => item.priority >= 3).map((item) => item.issue);
  const scored = record.issues.map((item) => ({
    ...item,
    relevance: (preferredIssues.includes(item.issue) ? 0.35 : 0) + Math.abs((party.ideologyPosition || 0) - record.policyPosition) / 250
  }));
  return scored.sort((a, b) => (b.severity + b.relevance) - (a.severity + a.relevance));
}

function pickActionType(country, party, record, issues, capabilities, conflict) {
  const position = Number(party.ideologyPosition) || 0;
  const partySupport = Number(party.supportPct) || 0;
  const seats = partySeatShare(country, party);
  const top = issues[0] || { issue: 'governance', severity: 0.4, label: 'Governance' };
  const distance = Math.abs(position - record.policyPosition);
  const constructive = party.relationships?.[country.government.coalitionPartyIds?.[0]]?.stance === 'ally' || distance < 22;
  if (constructive && record.approval >= 52 && record.performanceScore >= 55 && distance < 30) return { type: 'support', issue: top.issue, tone: 'support', target: 'Government programme' };
  if (capabilities.parliamentaryConfidence && record.approval < 35 && partySupport >= 14 && seats >= 10 && conflict > 0.62) return { type: 'no-confidence', issue: 'governance', tone: 'opposition', target: 'Head of government' };
  if (record.indicators.integrity < 48 && capabilities.canInvestigateGovernment && seats > 0 && conflict > 0.45) return { type: 'investigate', issue: 'governance', tone: 'opposition', target: 'Responsible minister' };
  if ((record.indicators.inflation > 8 || record.indicators.unemployment > 9 || record.indicators.debtSharePct > 95) && capabilities.canQuestionMinisters) return { type: 'question-minister', issue: top.issue, tone: 'opposition', target: 'Finance minister' };
  if (distance > 38 && seats > 0 && (record.approval < 48 || top.severity > 0.45) && capabilities.canOrganizeDebates) return { type: 'debate', issue: top.issue, tone: 'opposition', target: 'Government policy' };
  if (seats > 0 && partySupport >= 10 && conflict > 0.52) return { type: 'propose-alternative', issue: top.issue, tone: 'opposition', target: 'Parliament' };
  if (record.recentLaws.length && conflict > 0.42 && capabilities.canProposeLegislation) return { type: 'demand-amendment', issue: record.recentLaws[0].issue || top.issue, tone: 'opposition', target: record.recentLaws[0].title };
  if (record.approval < 42 && partySupport >= 8 && capabilities.canProtest && (record.indicators.inflation > 8 || record.indicators.unemployment > 10 || record.performanceScore < 40)) return { type: 'demonstration', issue: top.issue, tone: 'opposition', target: 'Government policy' };
  if (record.recentLaws.length && conflict > 0.58 && capabilities.canLegalChallenge && partySupport >= 9) return { type: 'legal-challenge', issue: record.recentLaws[0].issue || top.issue, tone: 'opposition', target: record.recentLaws[0].title };
  if (top.severity > 0.52 || distance > 35) return { type: 'criticize', issue: top.issue, tone: 'opposition', target: 'Government record' };
  return { type: 'criticize', issue: 'governance', tone: 'critical', target: 'Government policy' };
}

function oppositionActionStatement(country, party, action, record, topIssue) {
  const govName = country.government.leaderParty || 'the governing coalition';
  const issueLabel = topIssue?.label || action.issue;
  switch (action.type) {
    case 'support': return `${party.name} welcomes the government's direction on ${issueLabel.toLowerCase()} and will support measures that match our programme, while pressing for stronger delivery.`;
    case 'criticize': return `${party.name} criticises ${govName} over ${issueLabel.toLowerCase()}: ${topIssue?.detail || 'the government must explain its record and change course.'}`;
    case 'question-minister': return `${party.name} has tabled a parliamentary question to the responsible minister over ${issueLabel.toLowerCase()} and demands a clear accounting of policy choices and costs.`;
    case 'investigate': return `${party.name} is requesting an investigation into the government's handling of ${issueLabel.toLowerCase()} and calls for publication of the relevant documents.`;
    case 'debate': return `${party.name} has requested a parliamentary debate on ${issueLabel.toLowerCase()}, arguing that the government's approach fails to meet the country's needs.`;
    case 'propose-alternative': return `${party.name} has introduced an alternative legislative proposal on ${issueLabel.toLowerCase()} as a direct challenge to the government's programme.`;
    case 'demand-amendment': return `${party.name} demands amendments to "${action.target}" to address ${issueLabel.toLowerCase()} and will withhold support unless the government negotiates changes.`;
    case 'demonstration': return `${party.name} is organising a peaceful demonstration over ${issueLabel.toLowerCase()}, calling on supporters to press for policy change within the law.`;
    case 'legal-challenge': return `${party.name} is filing a constitutional legal challenge against "${action.target}", arguing that the measure exceeds constitutional limits or violates protected rights.`;
    case 'no-confidence': return `${party.name} has filed a motion of no confidence in the head of government, citing the government's failure on ${issueLabel.toLowerCase()}.`;
    default: return `${party.name} is monitoring the government's record and will respond according to its programme.`;
  }
}

function recordOppositionAction(world, country, state, party, action, record, month, details = {}) {
  const historyType = {
    support: 'opposition-support', criticize: 'opposition-criticism', 'question-minister': 'parliamentary-question',
    investigate: 'opposition-investigation', debate: 'parliamentary-debate', 'propose-alternative': 'opposition-alternative',
    'demand-amendment': 'amendment-demand', demonstration: 'opposition-demonstration', 'legal-challenge': 'constitutional-challenge',
    'no-confidence': 'no-confidence-vote'
  }[action.type] || 'opposition-action';
  const entry = {
    id: `opposition-${country.id}-${world?.politics?.nextId || 0}-${hashText(`${month}:${party.id}:${action.type}`) % 1000}`,
    month,
    date: `${month}-01`,
    partyId: party.id,
    partyName: party.name,
    type: action.type,
    historyType,
    tone: action.tone || 'opposition',
    issue: action.issue,
    target: action.target,
    title: details.title || `${party.name}: ${action.type.replace(/-/g, ' ')}`,
    statement: details.statement || oppositionActionStatement(country, party, action, record, details.topIssue),
    voteId: details.voteId || null,
    billId: details.billId || null,
    confidenceVoteId: details.confidenceVoteId || null,
    publicSupportPct: round2(Number(party.supportPct) || 0),
    effects: details.effects || null,
    source: 'AI opposition monitoring'
  };
  state.oppositionActions.push(entry);
  capList(state.oppositionActions, 80);
  if (['question-minister', 'investigate', 'debate'].includes(action.type)) {
    state.statements.unshift({ month, partyId: party.id, partyName: party.name, type: action.type, text: entry.statement, target: action.target });
    capList(state.statements, 60);
  }
  country.government.history.push({
    type: historyType, date: entry.date, month, actionId: entry.id, partyId: party.id, partyName: party.name,
    issue: action.issue, target: action.target, title: entry.title, statement: entry.statement, tone: entry.tone,
    voteId: entry.voteId, billId: entry.billId, confidenceVoteId: entry.confidenceVoteId
  });
  capList(country.government.history, 400);
  if (world?.events) {
    world.events.push({
      id: `event-${entry.id}`, type: 'opposition-action', actionType: action.type, countryId: country.id, month,
      partyId: party.id, partyName: party.name, issue: action.issue, target: action.target, statement: entry.statement
    });
    capList(world.events, 240);
  }
  addPartyActivity(party, month, `opposition-${action.type}`, entry.title);
  return entry;
}

export function evaluateOppositionActions(world, countryId, month = null, options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return [];
  ensurePartyModels(country, month);
  const state = politicalCountryState(world, country.id);
  const capabilities = getPoliticalCapabilities(country);
  if (!capabilities.competitiveLegislature) return [];
  const now = month || country.government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  const record = assessGovernmentRecord(country);
  const coalitionIds = new Set((country.government.coalitionPartyIds || []).map(String));
  const opposition = (country.government.parties || [])
    .filter((party) => party && party.eligible !== false && !party.banned && !coalitionIds.has(String(party.id)))
    .sort((a, b) => (b.supportPct || 0) - (a.supportPct || 0));
  const actions = [];
  const maxParties = Math.max(1, Math.min(4, options.maxParties || 3));
  for (const party of opposition.slice(0, maxParties)) {
    const cooldownKey = `${country.id}:${party.id}:opposition`;
    if (!oppositionCooldownReady(state, cooldownKey, now, 1)) continue;
    const issues = oppositionIssuesFor(country, party, record);
    const topIssue = issues[0] || { issue: 'governance', label: 'Governance', detail: 'The government must explain its record.', severity: 0.4 };
    const distance = Math.abs((Number(party.ideologyPosition) || 0) - record.policyPosition);
    const conflict = clamp(distance / 120 + (50 - record.approval) / 90 + topIssue.severity * 0.45 + ((party.unity || 65) - 55) / 160, 0, 1);
    let action = pickActionType(country, party, record, issues, capabilities, conflict);
    if (action.type === 'no-confidence' && !(options.allowNoConfidence || options.mature)) {
      action = { type: 'criticize', issue: 'governance', tone: 'opposition', target: 'Government record' };
    }
    if (action.type === 'propose-alternative' && !(options.mature)) {
      action = { type: 'debate', issue: topIssue.issue, tone: 'opposition', target: 'Government policy' };
    }
    if (action.type === 'propose-alternative') {
      const altBill = {
        title: `${party.name} alternative on ${topIssue.label}`,
        ministryId: topIssue.issue === 'cost-of-living' || topIssue.issue === 'employment' || topIssue.issue === 'economy' ? 'finance' : topIssue.issue === 'security' ? 'internal-affairs' : topIssue.issue === 'governance' ? 'justice' : 'welfare',
        explanation: `${party.name} proposes an alternative to the government's record on ${topIssue.label.toLowerCase()}.`,
        politicalExplanation: `Opposition alternative legislation: ${topIssue.detail || record.summary}`,
        financialImpact: { costUsd: 0, budgetEffect: 'Offsetting reallocations within the existing fiscal envelope', summary: 'Opposition alternative: costed as revenue-neutral in the model' },
        expectedConsequences: ['Alternative legislative programme debated on the record', 'Opposition policy position documented for voters', 'Government required to defend its approach in parliament'],
        issue: topIssue.issue,
        policyPosition: Number(party.ideologyPosition) || 0,
        sponsor: 'opposition', sponsorPartyId: party.id, sponsorPartyName: party.name,
        effects: { approval: 0.2 }, source: 'opposition-alternative'
      };
      const vote = runParliamentaryVote(world, country, altBill, now, { applyEffects: false, recordEvent: true, allowEffects: false });
      const recorded = recordOppositionAction(world, country, state, party, action, record, now, {
        topIssue, voteId: vote.id, billId: vote.billId,
        title: `${party.name} introduces alternative legislation on ${topIssue.label}`,
        statement: `${oppositionActionStatement(country, party, action, record, topIssue)} The proposal "${altBill.title}" was tabled and recorded with ${vote.supportPct}% support.`
      });
      actions.push({ ...recorded, vote, supportPct: vote.supportPct, passed: vote.passed });
      setOppositionCooldown(state, cooldownKey, now);
      continue;
    }
    if (action.type === 'no-confidence') {
      const result = callConfidenceVote(world, country.id, now, { initiatorPartyId: party.id, reason: topIssue.detail, fromOpposition: true });
      if (result.called) {
        actions.push(result.action || { type: 'no-confidence', partyId: party.id, partyName: party.name, month: now, result });
        setOppositionCooldown(state, cooldownKey, now);
        continue;
      }
      action = { type: 'criticize', issue: 'governance', tone: 'opposition', target: 'Government record' };
    }
    if (action.type === 'legal-challenge') {
      const law = record.recentLaws[0];
      const entry = recordOppositionAction(world, country, state, party, action, record, now, {
        topIssue,
        title: `${party.name} files constitutional challenge to "${law?.title || 'government measure'}"`,
        statement: `${oppositionActionStatement(country, party, action, record, topIssue)} The challenge is recorded as filed; no court ruling is asserted by the model.`,
        effects: options.mature ? { approval: -0.2, stability: -0.2 } : null
      });
      actions.push(entry);
      setOppositionCooldown(state, cooldownKey, now);
      continue;
    }
    const entry = recordOppositionAction(world, country, state, party, action, record, now, { topIssue });
    if (options.mature && options.applyEffects !== false) {
      const delta = action.type === 'support' ? { approval: 0.35, stability: 0.2, partySupport: 0.1 }
        : action.type === 'demonstration' ? { approval: -0.5, stability: -0.7, partySupport: 0.25 }
          : action.type === 'investigate' || action.type === 'criticize' ? { approval: -0.3, stability: -0.15, partySupport: 0.12 }
            : action.type === 'debate' || action.type === 'demand-amendment' || action.type === 'question-minister' ? { approval: -0.15, stability: -0.05, partySupport: 0.08 }
              : { approval: 0, stability: 0, partySupport: 0 };
      country.government.approval = clamp((country.government.approval ?? 50) + delta.approval, 0, 100);
      country.government.stability = clamp((country.government.stability ?? 50) + delta.stability, 0, 100);
      if (delta.partySupport) party.pollingShift = round2((party.pollingShift || 0) + delta.partySupport);
      if (action.type === 'demonstration') country.government.protests = (country.government.protests || 0) + 0;
      entry.effects = delta;
      entry.applied = true;
    }
    actions.push(entry);
    setOppositionCooldown(state, cooldownKey, now);
  }
  return actions;
}

export function callConfidenceVote(world, countryId, month = null, options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return { ok: false, called: false, reason: 'Country not found.' };
  ensurePartyModels(country, month);
  const capabilities = getPoliticalCapabilities(country);
  if (!capabilities.canNoConfidence) {
    const reason = capabilities.presidential
      ? 'Presidential systems separate the executive from parliamentary confidence; a no-confidence vote in the head of government is not available.'
      : capabilities.absoluteMonarchy
        ? 'The absolute monarchy does not provide for parliamentary confidence votes.'
        : capabilities.oneParty
          ? 'The single-party constitutional system does not provide for competitive no-confidence votes.'
          : capabilities.theocratic
            ? 'The theocratic constitutional system does not provide for this confidence procedure.'
            : 'The current constitutional system does not provide for parliamentary no-confidence votes.';
    return { ok: false, called: false, reason, capabilities };
  }
  const government = country.government;
  const state = politicalCountryState(world, country.id);
  const now = month || government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  const info = getParliamentInfo(country);
  const initiator = options.initiatorPartyId ? findParty(country, options.initiatorPartyId) : null;
  const agreement = government.coalitionAgreement;
  const coalitionIds = new Set((government.coalitionPartyIds || []).map(String));
  const govPosition = assessGovernmentRecord(country).policyPosition;
  const approval = Number.isFinite(government.approval) ? government.approval : 50;
  const partyVotes = [];
  for (const party of (government.parties || []).filter((entry) => entry && entry.eligible !== false && !entry.banned)) {
    const seats = partySeatShare(country, party);
    const coalitionMember = coalitionIds.has(String(party.id));
    const position = Number(party.ideologyPosition) || 0;
    const distance = Math.abs(position - govPosition);
    let removeScore = (distance - 35) * 0.55 + (50 - approval) * 0.35 + jitter(`${country.id}:confidence:${now}:${party.id}`) * 6;
    let vote;
    if (party.id === initiator?.id) vote = 'yes';
    else if (coalitionMember) {
      const loyalty = Number(agreement?.confidenceScore ?? 55);
      const violations = agreement?.violations?.length || 0;
      removeScore -= 38 + (party.coalitionLoyalty || 65) * 0.25 - violations * 7;
      if (loyalty < 25 && approval < 28 && distance > 45) { vote = removeScore > 4 ? 'yes' : 'abstain'; }
      else vote = removeScore > 14 && approval < 20 ? 'yes' : 'no';
    } else {
      removeScore += 8;
      vote = removeScore >= 10 ? 'yes' : removeScore >= -4 ? 'abstain' : 'no';
    }
    partyVotes.push({
      partyId: party.id, partyName: party.name, seats, vote, coalition: coalitionMember,
      score: round2(removeScore), alignment: round2(100 - clamp(distance * 0.7, 0, 100)),
      reason: vote === 'yes' ? (coalitionMember ? 'Coalition partner withdraws confidence in the head of government' : 'Opposition votes to remove the head of government')
        : vote === 'no' ? (coalitionMember ? 'Coalition party reaffirms confidence in the government' : 'Party declines to support the motion')
          : 'Mixed assessment; party abstains on the confidence motion'
    });
  }
  const yesSeats = partyVotes.filter((entry) => entry.vote === 'yes').reduce((sum, entry) => sum + entry.seats, 0);
  const noSeats = partyVotes.filter((entry) => entry.vote === 'no').reduce((sum, entry) => sum + entry.seats, 0);
  const abstainSeats = partyVotes.filter((entry) => entry.vote === 'abstain').reduce((sum, entry) => sum + entry.seats, 0);
  const threshold = info.majorityThreshold || Math.floor(info.totalSeats / 2) + 1;
  const passed = yesSeats >= threshold; // In a no-confidence motion, passage means the government loses.
  const vote = {
    id: `confidence-${country.id}-${now}-${world.politics.nextId++}`,
    month: now,
    date: `${now}-01`,
    type: options.fromOpposition ? 'no-confidence' : 'confidence',
    initiatedByPartyId: initiator?.id || null,
    initiatedByPartyName: initiator?.name || options.initiatedBy || 'Opposition',
    reason: options.reason || 'Parliamentary confidence procedure',
    system: capabilities.system,
    systemLabel: capabilities.systemLabel,
    target: capabilities.noConfidenceTarget || 'head-of-government',
    targetLeader: government.leader || null,
    targetPartyName: government.leaderParty || null,
    coalitionPartyIds: [...coalitionIds],
    partyVotes,
    yesSeats, noSeats, abstainSeats,
    totalSeats: info.totalSeats,
    majorityThreshold: threshold,
    passed,
    governmentSurvives: !passed,
    result: passed ? 'government-loses-confidence' : 'government-wins-confidence',
    constitutionalNote: capabilities.semiPresidential
      ? 'The motion concerns the prime minister and government; the directly elected president remains in office under the semi-presidential constitution.'
      : 'The motion concerns the head of government under the parliamentary confidence procedure.',
    note: passed
      ? `The government lost the confidence vote ${yesSeats}-${noSeats}; it must resign or call an election under the constitutional procedure.`
      : `The government survived the confidence vote ${noSeats}-${yesSeats}.`
  };
  state.confidenceVotes.push(vote);
  capList(state.confidenceVotes, 24);
  government.history.push({
    type: passed ? 'no-confidence-vote' : 'confidence-vote', date: vote.date, month: now, voteId: vote.id,
    passed, governmentSurvives: !passed, yesSeats, noSeats, abstainSeats, totalSeats: info.totalSeats,
    initiatorPartyId: vote.initiatedByPartyId, initiatorPartyName: vote.initiatedByPartyName,
    targetLeader: vote.targetLeader, targetPartyName: vote.targetPartyName, reason: vote.reason,
    system: capabilities.system, result: vote.result
  });
  capList(government.history, 400);
  if (world.events) {
    world.events.push({
      id: `event-${vote.id}`, type: 'no-confidence-vote', countryId: country.id, month: now, voteId: vote.id,
      passed, yesSeats, noSeats, totalSeats: info.totalSeats, initiatorPartyName: vote.initiatedByPartyName,
      targetLeader: vote.targetLeader, targetPartyName: vote.targetPartyName
    });
    capList(world.events, 240);
  }
  let transition = null;
  if (passed) {
    government.stability = clamp((government.stability ?? 50) - 3, 0, 100);
    government.approval = clamp((government.approval ?? 50) - 1.5, 0, 100);
    if (agreement) {
      agreement.status = 'collapsed';
      agreement.collapsedMonth = now;
      agreement.collapseReason = 'No-confidence vote passed';
      agreement.history.push({ month: now, event: 'collapsed', reason: 'No-confidence vote passed', voteId: vote.id });
      capList(agreement.history, 30);
    }
    government.history.push({
      type: 'government-resigned', date: vote.date, month: now, reason: 'No-confidence vote passed', voteId: vote.id,
      previousLeader: government.leader || null, previousLeaderParty: government.leaderParty || null
    });
    capList(government.history, 400);
    const previousIds = [...coalitionIds];
    const alternatives = getCoalitionOptions(country).filter((option) => option.majority && option.partyIds.join('+') !== previousIds.sort().join('+'));
    if (alternatives.length && capabilities.canDissolveEarly) {
      const chosen = alternatives[0];
      transition = negotiateCoalition(world, country.id, now, { partyIds: chosen.partyIds, initiatedBy: 'post-confidence-vote', requireMajority: true });
    }
    if (!transition?.ok && capabilities.canDissolveEarly) {
      const electionDate = `${now}-15`;
      const election = holdElection(country, electionDate, { early: true, worldState: world });
      transition = { ok: election.held, earlyElection: true, election, note: election.held ? 'Early election called after the government lost confidence.' : `Early election could not be held: ${election.reason}` };
      if (election.held) {
        government.history.push({ type: 'early-election-called', date: electionDate, month: now, reason: 'Government lost a confidence vote', voteId: vote.id });
        capList(government.history, 400);
      }
    }
    vote.transition = transition;
  } else {
    government.stability = clamp((government.stability ?? 50) + 1, 0, 100);
    if (initiator) {
      initiator.politicalInfluence = clamp(Math.round((initiator.politicalInfluence || 30) - 2), 0, 100);
      addPartyActivity(initiator, now, 'confidence-motion-failed', `No-confidence motion against ${government.leader || 'the government'} failed ${yesSeats}-${noSeats}`);
    }
    if (agreement) {
      agreement.confidenceScore = clamp((agreement.confidenceScore || 50) + 5, 0, 100);
      agreement.history.push({ month: now, event: 'survived-confidence-vote', voteId: vote.id });
      capList(agreement.history, 30);
    }
    government.history.push({
      type: 'confidence-vote-survived', date: vote.date, month: now, voteId: vote.id, yesSeats, noSeats, totalSeats: info.totalSeats,
      initiatorPartyId: vote.initiatedByPartyId, initiatorPartyName: vote.initiatedByPartyName, targetLeader: vote.targetLeader
    });
    capList(government.history, 400);
  }
  const action = initiator ? {
    id: `opposition-${country.id}-confidence-${vote.id}`, month: now, partyId: initiator.id, partyName: initiator.name,
    type: 'no-confidence', tone: 'opposition', issue: 'governance', target: 'Head of government',
    title: `${initiator.name} files motion of no confidence`,
    statement: `${initiator.name} filed a motion of no confidence in ${government.leader || 'the head of government'}. The motion ${passed ? 'passed' : 'failed'} ${yesSeats}-${noSeats}.`,
    voteId: vote.id, confidenceVoteId: vote.id, effects: null, source: 'AI opposition monitoring'
  } : null;
  if (action) {
    state.oppositionActions.push(action);
    capList(state.oppositionActions, 80);
  }
  if (initiator) addPartyActivity(initiator, now, 'no-confidence-motion', action?.title || 'Filed no-confidence motion');
  return { ok: true, called: true, passed, governmentSurvives: !passed, vote, transition, action };
}

/* ------------------------------------------------------------------ */
/* Party splits, mergers, leadership, platforms, factions, alliances   */
/* ------------------------------------------------------------------ */

function uniquePartyName(country, base) {
  const parties = country?.government?.parties || [];
  const clean = String(base || 'New Movement').trim().replace(/\s+/g, ' ').slice(0, 40) || 'New Movement';
  if (!parties.some((party) => String(party.name).toLocaleLowerCase() === clean.toLocaleLowerCase())) return clean;
  let counter = 2;
  while (parties.some((party) => String(party.name).toLocaleLowerCase() === `${clean} ${counter}`.toLocaleLowerCase())) counter += 1;
  return `${clean} ${counter}`;
}

function nextPartyIdFor(country) {
  const parties = country.government.parties || [];
  let index = parties.length + 1;
  let id = `party-${country.id}-${index}`;
  while (parties.some((party) => String(party.id) === id)) { index += 1; id = `party-${country.id}-${index}`; }
  return id;
}

function makeNewPartyRecord(country, { name, leader, position, supportPct, month, source, reason, founder = null, leaderModeled = null, campaignFundsUsd = null }) {
  const cleanName = uniquePartyName(country, name);
  const year = Number(String(month || country.government.lastSimulatedMonth || '2026').slice(0, 4)) || 2026;
  const cleanLeader = String(leader || `${cleanName} founding leader`).trim().slice(0, 40);
  const party = {
    id: nextPartyIdFor(country),
    name: cleanName,
    leader: cleanLeader,
    leaderModeled: leaderModeled == null ? !(leader && leader !== `${cleanName} founding leader`) : Boolean(leaderModeled),
    ideology: clamp(Number(position) || 0, -100, 100),
    ideologyPosition: clamp(Number(position) || 0, -100, 100),
    supportPct: round2(clamp(Number(supportPct) || 0, 0, 100)),
    baseSupportPct: round2(clamp(Number(supportPct) || 0, 0, 100)),
    seats: 0,
    foundedYear: year,
    foundedMonth: String(month || `${year}-01`).slice(0, 7),
    termsWon: 0,
    source,
    modeled: true,
    eligible: true,
    unrepresentedUntilElection: true,
    playerControlled: Boolean(source && /player/i.test(source)),
    foundingReason: reason || 'New political movement',
    founder: founder || cleanLeader,
    campaignFundsUsd: campaignFundsUsd ?? 0
  };
  country.government.parties.push(party);
  ensurePartyModels(country, month);
  if (campaignFundsUsd != null) party.campaignFundsUsd = Math.round(campaignFundsUsd);
  party.politicalInfluence = clamp(Math.round(2 + party.supportPct * 0.45), 1, 20);
  party.unity = clamp(Math.round(58 + jitter(`${party.id}:new-unity`) * 10), 45, 78);
  return party;
}

function rebalanceSupportAfterChange(country, { excludeIds = [], targetTotal = 100 } = {}) {
  const parties = (country.government.parties || []).filter((party) => party.eligible !== false && !party.dissolved);
  if (!parties.length) return;
  const total = parties.reduce((sum, party) => sum + Math.max(0, Number(party.supportPct) || 0), 0);
  if (total <= 0) {
    for (const party of parties) party.supportPct = round2(targetTotal / parties.length);
  } else if (Math.abs(total - targetTotal) > 0.01) {
    const scale = targetTotal / total;
    for (const party of parties) party.supportPct = round2(Math.max(0.1, (Number(party.supportPct) || 0) * scale));
  }
  for (const party of parties) {
    if (party.voterDemographics) {
      party.voterDemographics.nationalSupportPct = round2(party.supportPct);
      party.voterDemographics = buildVoterDemographics(party, party.ideologyPosition || 0);
    }
  }
}

export function registerPlayerParty(world, countryId, options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return { ok: false, reason: 'Country not found.' };
  const now = options.month || country.government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  ensurePartyModels(country, now);
  const capabilities = getPoliticalCapabilities(country);
  if (!capabilities.competitiveLegislature) {
    return { ok: false, reason: 'Your own party cannot be registered under the current non-competitive constitutional system; party registration is managed by the AI simulation.' };
  }
  const parties = country.government.parties || [];
  const existing = parties.find((party) => party && (party.playerControlled || party.source === 'Player-registered party'));
  if (existing) {
    return { ok: false, reason: `You already have your own party (${existing.name}). Only one player party is allowed; AI manages all other party registration.` };
  }
  const cleanName = String(options.name || '').trim().replace(/\s+/g, ' ');
  const cleanLeader = String(options.leader || '').trim().replace(/\s+/g, ' ');
  const position = Number(options.position ?? options.ideology ?? options.ideologyPosition);
  if (cleanName.length < 2 || cleanName.length > 40 || cleanLeader.length < 2 || cleanLeader.length > 40) {
    return { ok: false, reason: 'Enter party and leader names between 2 and 40 characters.' };
  }
  if (!Number.isFinite(position)) return { ok: false, reason: 'Party platform must be a number.' };
  if ((country.government.parties || []).some((party) => String(party.name || '').toLocaleLowerCase() === cleanName.toLocaleLowerCase())) {
    return { ok: false, reason: 'A party with that name already exists.' };
  }
  const created = createNewPoliticalParty(world, country.id, {
    month: now,
    name: cleanName,
    leader: cleanLeader,
    position: clamp(position, -100, 100),
    source: 'Player-registered party',
    founder: cleanLeader,
    leaderModeled: false,
    reason: 'Registered by the player as their own political organisation',
    supportPct: options.supportPct
  });
  if (!created?.ok) return created;
  for (const party of country.government.parties || []) party.playerControlled = String(party.id) === String(created.party.id);
  created.party.playerControlled = true;
  return created;
}

export function createNewPoliticalParty(world, countryId, options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return { ok: false, reason: 'Country not found.' };
  const state = politicalCountryState(world, country.id);
  const now = options.month || country.government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  ensurePartyModels(country, now);
  if (options.source && /player/i.test(options.source) && (country.government.parties || []).some((party) => party.source === 'Player-registered party')) {
    return { ok: false, reason: 'Only one player party is allowed; AI manages all other party registration.' };
  }
  const capabilities = getPoliticalCapabilities(country);
  if (!capabilities.competitiveLegislature && !options.force) {
    return { ok: false, reason: 'New competitive parties cannot be registered under the current non-competitive constitutional system.' };
  }
  const proposedName = options.name || options.baseName || (options.region ? `${options.region} Regional Movement` : (options.position < -20 ? 'Social Justice Movement' : options.position > 20 ? 'National Renewal Movement' : 'Civic Reform Movement'));
  const used = new Set((country.government.parties || []).map((party) => party.abbreviation).filter(Boolean));
  const abbreviation = options.abbreviation ? partyAbbreviation(options.abbreviation, new Set([...used].filter((item) => item !== options.abbreviation))) : null;
  const support = clamp(Number(options.supportPct ?? (1.2 + jitter(`${country.id}:${proposedName}:new-support`) * 1.2 + 1.6)), 0.4, 8);
  const party = makeNewPartyRecord(country, {
    name: proposedName,
    leader: options.leader,
    position: options.position ?? options.ideologyPosition ?? 0,
    supportPct: support,
    month: now,
    source: options.source || 'AI political movement',
    reason: options.reason || 'New movement formed in response to public dissatisfaction and organisational opportunity',
    founder: options.founder || options.leader || null,
    leaderModeled: options.leaderModeled,
    campaignFundsUsd: options.campaignFundsUsd ?? Math.round(40000 + Math.abs(support) * 18000)
  });
  party.abbreviation = abbreviation || party.abbreviation;
  party.abbreviationModeled = !options.abbreviation;
  const fromParty = options.fromPartyId ? findParty(country, options.fromPartyId) : null;
  if (fromParty && fromParty.supportPct > support + 0.5) {
    fromParty.supportPct = round2(Math.max(0.5, fromParty.supportPct - support * (options.drawnFromParentPct ?? 0.6)));
  } else {
    const others = (country.government.parties || []).filter((entry) => entry.id !== party.id && entry.eligible !== false);
    const otherTotal = others.reduce((sum, entry) => sum + Math.max(0, Number(entry.supportPct) || 0), 0);
    if (otherTotal > 0) {
      for (const entry of others) entry.supportPct = round2(Math.max(0.1, entry.supportPct - support * (entry.supportPct / otherTotal)));
    }
  }
  rebalanceSupportAfterChange(country);
  ensurePartyModels(country, now);
  const movement = {
    id: `movement-${country.id}-${world.politics.nextId++}`,
    name: party.name,
    type: options.region ? 'regional-movement' : (options.reason || '').toLowerCase().includes('leadership') ? 'leadership-movement' : 'new-political-movement',
    partyId: party.id,
    founder: party.founder,
    leader: party.leader,
    ideologyPosition: party.ideologyPosition,
    supportPct: party.supportPct,
    region: options.region || null,
    status: 'active',
    foundedMonth: now,
    reason: party.foundingReason,
    source: 'AI political movement',
    modeled: true
  };
  state.movements.push(movement);
  capList(state.movements, 30);
  country.government.history.push({
    type: 'party-founded', date: `${now}-01`, month: now, partyId: party.id, name: party.name, abbreviation: party.abbreviation,
    leader: party.leader, leaderModeled: Boolean(party.leaderModeled), ideologyPosition: party.ideologyPosition,
    supportPct: party.supportPct, founder: party.founder, reason: party.foundingReason, source: party.source
  });
  capList(country.government.history, 400);
  if (world.events) {
    world.events.push({
      id: `party-founded-${country.id}-${party.id}-${now}`, type: 'party-founded', countryId: country.id, month: now,
      partyId: party.id, name: party.name, abbreviation: party.abbreviation, leader: party.leader,
      ideologyPosition: party.ideologyPosition, supportPct: party.supportPct, reason: party.foundingReason,
      founder: party.founder, modeled: true
    });
    capList(world.events, 240);
  }
  state.partyChanges.push({ month: now, type: 'new-party', partyId: party.id, partyName: party.name, reason: party.foundingReason });
  capList(state.partyChanges, 30);
  addPartyActivity(party, now, 'party-founded', `${party.name} founded by ${party.founder}`, { reason: party.foundingReason });
  refreshPartyRelationships(country);
  return { ok: true, party, movement, reason: party.foundingReason };
}

export function splitPoliticalParty(world, countryId, partyId, options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return { ok: false, reason: 'Country not found.' };
  ensurePartyModels(country, options.month);
  const party = findParty(country, partyId);
  if (!party) return { ok: false, reason: 'Party not found.' };
  if (party.eligible === false || party.dissolved) return { ok: false, reason: 'Party is no longer active.' };
  if (party.playerControlled && !options.allowPlayerControlled) return { ok: false, reason: 'The player-controlled party cannot be split by AI.' };
  const state = politicalCountryState(world, country.id);
  const now = options.month || country.government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  const capabilities = getPoliticalCapabilities(country);
  if (!capabilities.competitiveLegislature && !options.force) return { ok: false, reason: 'Party splits are not modelled under the current non-constitutional competitive system.' };
  const factions = Array.isArray(party.internalFactions) ? party.internalFactions : [];
  const chosenFaction = (options.factionId && factions.find((faction) => faction.id === options.factionId)) || [...factions].sort((a, b) => Math.abs(b.ideologyPosition - (party.ideologyPosition || 0)) - Math.abs(a.ideologyPosition - (party.ideologyPosition || 0)))[0] || null;
  const factionName = options.factionName || chosenFaction?.name || 'Dissident wing';
  const share = clamp(Number(options.supportSharePct ?? (16 + Math.abs(jitter(`${party.id}:split`)) * 16 + (party.unity < 50 ? 9 : 0))), 5, 45);
  const parentSupport = Math.max(0, Number(party.supportPct) || 0);
  const newSupport = round2(clamp(parentSupport * share / 100, 0.4, parentSupport - 0.3));
  const newPosition = clamp(Number(options.position ?? chosenFaction?.ideologyPosition ?? ((party.ideologyPosition || 0) + ((party.ideologyPosition || 0) <= 0 ? -24 : 24))), -100, 100);
  const baseName = options.name || `${party.name} ${factionName.replace(/wing/i, '').trim() || 'Reform'}`;
  const newParty = makeNewPartyRecord(country, {
    name: options.name || baseName,
    leader: options.leader || `${options.name || baseName} founding leader`,
    position: newPosition,
    supportPct: newSupport,
    month: now,
    source: 'AI party split',
    reason: options.reason || `Split from ${party.name} after a dispute over leadership and ${factionName.toLowerCase()} priorities`,
    founder: options.leader || `${options.name || baseName} founding committee`,
    leaderModeled: !options.leader,
    campaignFundsUsd: Math.round((Number(party.campaignFundsUsd) || 0) * (share / 100) * 0.5 + 25000)
  });
  party.supportPct = round2(Math.max(0.5, parentSupport - newSupport));
  party.baseSupportPct = party.supportPct;
  party.unity = clamp(Math.round((party.unity || 65) - 8 - (party.unity < 55 ? 4 : 0)), 20, 100);
  if (Array.isArray(party.internalFactions) && chosenFaction) {
    party.internalFactions = party.internalFactions.filter((faction) => faction.id !== chosenFaction.id);
    const remaining = party.internalFactions.reduce((sum, faction) => sum + faction.strengthPct, 0);
    if (remaining > 0) for (const faction of party.internalFactions) faction.strengthPct = Math.round(faction.strengthPct / remaining * 100);
  }
  country.government.stability = clamp((country.government.stability ?? 50) - 2, 0, 100);
  country.government.approval = clamp((country.government.approval ?? 50) - 0.5, 0, 100);
  const movement = {
    id: `movement-${country.id}-${world.politics.nextId++}`,
    name: newParty.name,
    type: 'party-split-movement',
    partyId: newParty.id,
    parentPartyId: party.id,
    parentPartyName: party.name,
    founder: newParty.founder,
    leader: newParty.leader,
    ideologyPosition: newParty.ideologyPosition,
    supportPct: newParty.supportPct,
    status: 'active',
    foundedMonth: now,
    reason: newParty.foundingReason,
    source: 'AI party split',
    modeled: true
  };
  state.movements.push(movement);
  capList(state.movements, 30);
  state.partyChanges.push({ month: now, type: 'party-split', partyId: party.id, partyName: party.name, newPartyId: newParty.id, newPartyName: newParty.name, supportSharePct: share, reason: newParty.foundingReason });
  capList(state.partyChanges, 30);
  country.government.history.push({
    type: 'party-split', date: `${now}-01`, month: now, partyId: party.id, partyName: party.name,
    newPartyId: newParty.id, newPartyName: newParty.name, leader: newParty.leader, leaderModeled: Boolean(newParty.leaderModeled),
    factionName, supportSharePct: round2(share), newPartySupportPct: newParty.supportPct,
    reason: newParty.foundingReason, source: 'AI party split'
  });
  capList(country.government.history, 400);
  if (world.events) {
    world.events.push({
      id: `party-split-${country.id}-${newParty.id}-${now}`, type: 'party-split', countryId: country.id, month: now,
      partyId: party.id, partyName: party.name, newPartyId: newParty.id, newPartyName: newParty.name,
      newPartyLeader: newParty.leader, supportSharePct: round2(share), reason: newParty.foundingReason
    });
    capList(world.events, 240);
  }
  addPartyActivity(party, now, 'party-split', `${factionName} split from the party to form ${newParty.name}`);
  addPartyActivity(newParty, now, 'party-founded', `${newParty.name} founded after splitting from ${party.name}`);
  rebalanceSupportAfterChange(country);
  ensurePartyModels(country, now);
  refreshPartyRelationships(country);
  return { ok: true, party, newParty, movement, factionName, supportSharePct: share, reason: newParty.foundingReason };
}

export function mergePoliticalParties(world, countryId, partyIds = [], options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return { ok: false, reason: 'Country not found.' };
  ensurePartyModels(country, options.month);
  const ids = [...new Set((partyIds || []).map(String))];
  if (ids.length < 2) return { ok: false, reason: 'At least two active parties are required for a merger.' };
  const parties = ids.map((id) => findParty(country, id)).filter((party) => party && party.eligible !== false && !party.dissolved);
  if (parties.length < 2) return { ok: false, reason: 'Select at least two active parties to merge.' };
  if (parties.some((party) => party.playerControlled) && !options.allowPlayerControlled) return { ok: false, reason: 'The player-controlled party cannot be merged by AI.' };
  const state = politicalCountryState(world, country.id);
  const now = options.month || country.government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  const capabilities = getPoliticalCapabilities(country);
  if (!capabilities.competitiveLegislature && !options.force) return { ok: false, reason: 'Party mergers are not modelled under the current constitutional system.' };
  const survivor = parties.find((party) => String(party.id) === String(options.survivorId)) || [...parties].sort((a, b) => (b.supportPct || 0) - (a.supportPct || 0))[0];
  const others = parties.filter((party) => party.id !== survivor.id);
  const totalSupportRaw = parties.reduce((sum, party) => sum + Math.max(0, Number(party.supportPct) || 0), 0);
  const totalSeats = parties.reduce((sum, party) => sum + (Number(party.seats) || 0), 0);
  const totalMembers = parties.reduce((sum, party) => sum + (Number(party.membershipCount) || 0), 0);
  const totalFunds = parties.reduce((sum, party) => sum + (Number(party.campaignFundsUsd) || 0), 0);
  const weighted = parties.reduce((sum, party) => sum + (Number(party.ideologyPosition) || 0) * Math.max(0.1, Number(party.supportPct) || 0), 0) / Math.max(0.1, totalSupportRaw);
  const previousNames = parties.map((party) => party.name);
  const newName = options.name ? uniquePartyName(country, options.name) : survivor.name;
  if (options.name) survivor.name = newName;
  survivor.supportPct = round2(clamp(totalSupportRaw, 0.5, 100));
  survivor.baseSupportPct = survivor.supportPct;
  survivor.seats = totalSeats;
  survivor.membershipCount = totalMembers;
  survivor.campaignFundsUsd = Math.round(totalFunds * 0.85);
  survivor.ideologyPosition = clamp(Math.round(weighted), -100, 100);
  if (Number.isFinite(survivor.ideology)) survivor.ideology = survivor.ideologyPosition;
  survivor.platform = buildPlatform(survivor.ideologyPosition, `${country.id}:${survivor.id}:merged`);
  survivor.color = partyColorFor(survivor.ideologyPosition);
  survivor.ideologyLabel = ideologyLabelFor(survivor.ideologyPosition);
  survivor.unity = clamp(Math.round(parties.reduce((sum, party) => sum + (party.unity || 65), 0) / parties.length - 4), 35, 90);
  survivor.coalitionLoyalty = clamp(Math.round(parties.reduce((sum, party) => sum + (party.coalitionLoyalty || 60), 0) / parties.length), 35, 92);
  survivor.electionPromises = [
    ...(survivor.electionPromises || []),
    ...others.flatMap((party) => (party.electionPromises || []).slice(0, 2))
  ].slice(0, 7).map((promise, index) => ({ ...promise, id: `${survivor.id}-merged-promise-${index + 1}`, source: 'Merged party programme' }));
  survivor.internalFactions = [
    ...(survivor.internalFactions || []).slice(0, 1),
    ...others.map((party) => ({
      id: `${survivor.id}-faction-${party.id}`, name: `${party.name} legacy wing`, ideologyPosition: party.ideologyPosition || 0,
      strengthPct: Math.max(10, Math.round((party.supportPct || 0) / Math.max(0.1, totalSupportRaw) * 100)),
      loyaltyPct: 58, description: `Members and activists joining from ${party.name}.`, modeled: true
    }))
  ];
  const renormalized = survivor.internalFactions.reduce((sum, faction) => sum + faction.strengthPct, 0) || 1;
  for (const faction of survivor.internalFactions) faction.strengthPct = Math.round(faction.strengthPct / renormalized * 100);
  for (const party of others) {
    party.eligible = false;
    party.dissolved = true;
    party.mergedInto = survivor.id;
    party.dissolvedMonth = now;
    party.supportPct = 0;
    party.seats = 0;
    party.recentActivities = [{ month: now, type: 'party-merged', detail: `Merged into ${survivor.name}` }, ...(party.recentActivities || [])].slice(0, 12);
  }
  const coalitionIds = (country.government.coalitionPartyIds || []).map(String).map((id) => (others.some((party) => String(party.id) === id) ? String(survivor.id) : id));
  country.government.coalitionPartyIds = [...new Set(coalitionIds)];
  if (country.government.coalitionAgreement) {
    const agreement = country.government.coalitionAgreement;
    agreement.coalitionPartyIds = (agreement.coalitionPartyIds || []).map((id) => (others.some((party) => String(party.id) === String(id)) ? survivor.id : id)).filter((id, index, list) => list.indexOf(id) === index);
    if (agreement.status === 'active') agreement.history.push({ month: now, event: 'merger', survivorId: survivor.id, mergedNames: others.map((party) => party.name) });
  }
  country.government.stability = clamp((country.government.stability ?? 50) + 1, 0, 100);
  country.government.approval = clamp((country.government.approval ?? 50) + 0.3, 0, 100);
  state.partyChanges.push({ month: now, type: 'party-merged', survivorId: survivor.id, survivorName: survivor.name, mergedPartyIds: others.map((party) => party.id), mergedPartyNames: others.map((party) => party.name) });
  capList(state.partyChanges, 30);
  country.government.history.push({
    type: 'party-merged', date: `${now}-01`, month: now, survivorId: survivor.id, survivorName: survivor.name,
    mergedPartyIds: others.map((party) => party.id), mergedPartyNames: others.map((party) => party.name),
    previousNames, supportPct: survivor.supportPct, totalSeats, reason: options.reason || 'Parties merged to consolidate allied support and parliamentary representation', source: options.source || 'AI party strategy'
  });
  capList(country.government.history, 400);
  if (world.events) {
    world.events.push({ id: `party-merged-${country.id}-${survivor.id}-${now}`, type: 'party-merged', countryId: country.id, month: now, survivorId: survivor.id, survivorName: survivor.name, mergedPartyNames: others.map((party) => party.name) });
    capList(world.events, 240);
  }
  addPartyActivity(survivor, now, 'party-merge', `Merged with ${others.map((party) => party.name).join(', ')}`);
  rebalanceSupportAfterChange(country);
  ensurePartyModels(country, now);
  refreshPartyRelationships(country);
  return { ok: true, party: survivor, mergedInto: survivor, mergedParties: others, previousNames, supportPct: survivor.supportPct, seats: survivor.seats };
}

export function changePartyLeader(world, countryId, partyId, newLeader, options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return { ok: false, reason: 'Country not found.' };
  const party = findParty(country, partyId);
  if (!party || party.eligible === false) return { ok: false, reason: 'Party not found.' };
  if (party.playerControlled && !options.playerInitiated) return { ok: false, reason: 'The player-controlled party leadership is not changed by AI.' };
  const clean = String(newLeader || '').trim().replace(/\s+/g, ' ');
  if (clean.length < 2 || clean.length > 40) return { ok: false, reason: 'Leader name must be between 2 and 40 characters.' };
  if (clean === party.leader) return { ok: false, reason: 'That person is already the party leader.' };
  ensurePartyModels(country, options.month);
  const state = politicalCountryState(world, country.id);
  const now = options.month || country.government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  const previous = party.leader || `${party.name} leadership`;
  const previousModeled = !party.leader;
  party.leader = clean;
  party.leaderModeled = Boolean(options.modeled ?? false);
  party.leadership ||= {};
  party.leadership.leaderName = clean;
  party.leadership.leaderModeled = Boolean(party.leaderModeled);
  party.leadership.sinceYear = Number(String(now).slice(0, 4)) || party.leadership.sinceYear || null;
  party.leadership.modeled = Boolean(party.leaderModeled);
  party.unity = clamp(Math.round((party.unity || 65) - (options.modeled ? 2 : 4) + (options.unityBoost || 0)), 20, 100);
  const government = country.government;
  const capabilities = getPoliticalCapabilities(country);
  let governmentChanged = false;
  const leadsGovernment = government.leaderParty === party.name
    || String(government.coalitionPartyIds?.[0]) === String(party.id)
    || government.headOfGovernment?.party === party.name;
  if (leadsGovernment && capabilities.parliamentaryConfidence) {
    government.leader = clean;
    government.leaderTitle = government.headOfGovernment?.title || government.headOfGovernment?.title || government.leaderTitle;
    government.leaderParty = party.name;
    government.leaderSinceYear = Number(String(now).slice(0, 4)) || government.leaderSinceYear;
    government.headOfGovernment = officeRecord(government.headOfGovernment, {
      name: clean, title: government.leaderTitle || 'Head of Government', office: 'head-of-government', since: `${now}-01`, party: party.name, modeledCandidate: Boolean(party.leaderModeled)
    });
    governmentChanged = true;
    if (government.cabinet?.ministers) {
      for (const minister of government.cabinet.ministers) {
        if (String(minister.partyId) === String(party.id) && minister.partyLeader) minister.partyLeader = clean;
      }
    }
  }
  if (government.cabinet?.ministers) {
    for (const minister of government.cabinet.ministers) if (String(minister.partyId) === String(party.id) && minister.partyLeader) minister.partyLeader = clean;
  }
  if (government.headOfState?.party === party.name && !capabilities.parliamentaryConfidence && Number.isFinite(government.headOfState?.since) === false) {
    // In presidential systems the separately elected president remains in office; only the party leadership changes.
  }
  state.partyChanges.push({ month: now, type: 'leadership-change', partyId: party.id, partyName: party.name, previousLeader: previous, newLeader: clean, modeled: Boolean(party.leaderModeled), governmentChanged });
  capList(state.partyChanges, 30);
  government.history.push({
    type: 'party-leadership-change', date: `${now}-01`, month: now, partyId: party.id, partyName: party.name,
    previousLeader: previous, previousLeaderModeled: previousModeled, newLeader: clean, newLeaderModeled: Boolean(party.leaderModeled),
    reason: options.reason || 'Leadership contest and internal party vote', governmentChanged,
    source: options.source || 'party leadership process'
  });
  capList(government.history, 400);
  if (world.events) {
    world.events.push({ id: `party-leadership-${country.id}-${party.id}-${now}`, type: 'party-leadership-change', countryId: country.id, month: now, partyId: party.id, partyName: party.name, previousLeader: previous, newLeader: clean, governmentChanged });
    capList(world.events, 240);
  }
  addPartyActivity(party, now, 'leadership-change', `${clean} elected party leader, succeeding ${previous}`);
  refreshPartyRelationships(country);
  return { ok: true, party, previousLeader: previous, newLeader: clean, governmentChanged, modeled: Boolean(party.leaderModeled) };
}

export function changePartyPlatform(world, countryId, partyId, newPosition, options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return { ok: false, reason: 'Country not found.' };
  const party = findParty(country, partyId);
  if (!party || party.eligible === false) return { ok: false, reason: 'Party not found.' };
  if (party.playerControlled && !options.playerInitiated) return { ok: false, reason: 'The player-controlled party platform is not changed by AI.' };
  if (!Number.isFinite(newPosition)) return { ok: false, reason: 'Platform position must be a number between -100 and 100.' };
  ensurePartyModels(country, options.month);
  const state = politicalCountryState(world, country.id);
  const now = options.month || country.government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  const oldPosition = Number(party.ideologyPosition) || 0;
  const target = clamp(newPosition, -100, 100);
  const shift = target - oldPosition;
  if (Math.abs(shift) < 3) return { ok: false, reason: 'The proposed platform change is too small to register.' };
  party.ideologyPosition = round2(target);
  if (Number.isFinite(party.ideology)) party.ideology = party.ideologyPosition;
  party.platform = buildPlatform(target, `${country.id}:${party.id}:platform:${now}`);
  party.color = partyColorFor(target);
  party.ideologyLabel = ideologyLabelFor(target);
  party.platformSummary = target < -30
    ? 'Higher public spending, stronger social protection and climate investment'
    : target > 30
      ? 'Lower taxes, market liberalisation, fiscal restraint and stronger security'
      : 'Pragmatic fiscal management, core public services and gradual reform';
  party.unity = clamp(Math.round((party.unity || 65) - 3 - Math.min(6, Math.abs(shift) * 0.08)), 20, 100);
  party.electionPromises = promiseTemplates(target, party.inGovernment).map((template, index) => ({
    ...template, id: `${party.id}-promise-${now}-${index + 1}`, status: 'pending', kept: null, progress: 0,
    setMonth: now, targetElectionDate: country.government.nextElectionDate || null,
    source: 'Revised party platform'
  }));
  const supportShift = round2(clamp((50 - Math.abs(target - (country.government.electorateIdeology || 0))) / 120 + (jitter(`${party.id}:${now}:platform`) * 0.5) - Math.abs(shift) * 0.015, -1.2, 1.4));
  party.supportPct = round2(clamp((Number(party.supportPct) || 0) + supportShift, 0.5, 95));
  party.baseSupportPct = party.supportPct;
  country.government.stability = clamp((country.government.stability ?? 50) - 0.5, 0, 100);
  state.partyChanges.push({ month: now, type: 'platform-change', partyId: party.id, partyName: party.name, previousPosition: oldPosition, newPosition: target, supportShift });
  capList(state.partyChanges, 30);
  country.government.history.push({
    type: 'party-platform-change', date: `${now}-01`, month: now, partyId: party.id, partyName: party.name,
    previousPosition: oldPosition, newPosition: target, previousLabel: ideologyLabelFor(oldPosition), newLabel: party.ideologyLabel,
    unifyNote: party.unity, reason: options.reason || 'Party conference adopted a revised programme', supportShift,
    source: options.source || 'party congress'
  });
  capList(country.government.history, 400);
  if (world.events) {
    world.events.push({ id: `party-platform-${country.id}-${party.id}-${now}`, type: 'party-platform-change', countryId: country.id, month: now, partyId: party.id, partyName: party.name, previousPosition: oldPosition, newPosition: target });
    capList(world.events, 240);
  }
  addPartyActivity(party, now, 'platform-change', `Party conference moved the platform from ${Math.round(oldPosition)} to ${Math.round(target)} on the left-right axis`);
  rebalanceSupportAfterChange(country);
  ensurePartyModels(country, now);
  refreshPartyRelationships(country);
  return { ok: true, party, previousPosition: oldPosition, newPosition: target, supportShift, unity: party.unity };
}

export function expelPartyFaction(world, countryId, partyId, options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return { ok: false, reason: 'Country not found.' };
  const party = findParty(country, partyId);
  if (!party || party.eligible === false) return { ok: false, reason: 'Party not found.' };
  if (party.playerControlled && !options.playerInitiated) return { ok: false, reason: 'The player-controlled party internal factions are not changed by AI.' };
  ensurePartyModels(country, options.month);
  const factions = Array.isArray(party.internalFactions) ? party.internalFactions : [];
  if (factions.length <= 1) return { ok: false, reason: 'The party has no separate faction that can be expelled.' };
  const target = (options.factionId && factions.find((faction) => faction.id === options.factionId))
    || [...factions].sort((a, b) => a.loyaltyPct - b.loyaltyPct)[0];
  const state = politicalCountryState(world, country.id);
  const now = options.month || country.government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  party.internalFactions = factions.filter((faction) => faction.id !== target.id);
  const remaining = party.internalFactions.reduce((sum, faction) => sum + faction.strengthPct, 0) || 1;
  for (const faction of party.internalFactions) faction.strengthPct = Math.round(faction.strengthPct / remaining * 100);
  const supportLoss = round2(clamp((Number(party.supportPct) || 0) * (Math.max(8, target.strengthPct) / 100) * 0.25, 0.2, 5));
  party.supportPct = round2(Math.max(0.5, (Number(party.supportPct) || 0) - supportLoss));
  party.baseSupportPct = party.supportPct;
  party.unity = clamp(Math.round((party.unity || 65) + (target.loyaltyPct < 50 ? 4 : -3)), 25, 100);
  const movement = {
    id: `movement-${country.id}-${world.politics.nextId++}`,
    name: `${target.name} (${party.name})`,
    type: 'expelled-faction',
    partyId: null, parentPartyId: party.id, parentPartyName: party.name,
    leader: target.name, ideologyPosition: target.ideologyPosition || party.ideologyPosition || 0,
    supportPct: supportLoss, status: 'active', foundedMonth: now,
    reason: options.reason || `${target.name} expelled after an internal dispute over discipline and policy`,
    source: 'party disciplinary action', modeled: true
  };
  state.movements.push(movement);
  capList(state.movements, 30);
  party.internalFactions.push({
    id: `${party.id}-faction-mainstream`, name: 'Mainstream leadership wing', ideologyPosition: party.ideologyPosition || 0,
    strengthPct: 100, loyaltyPct: clamp(Math.round((target.loyaltyPct || 55) + 15), 55, 95),
    description: 'Consolidated leadership and parliamentary group after the expulsion.', modeled: true
  });
  state.partyChanges.push({ month: now, type: 'faction-expelled', partyId: party.id, partyName: party.name, factionName: target.name, supportLoss });
  capList(state.partyChanges, 30);
  country.government.stability = clamp((country.government.stability ?? 50) - 1, 0, 100);
  country.government.history.push({
    type: 'faction-expelled', date: `${now}-01`, month: now, partyId: party.id, partyName: party.name,
    factionName: target.name, factionIdeologyPosition: target.ideologyPosition, supportLossPct: supportLoss,
    reason: movement.reason, source: 'party disciplinary action'
  });
  capList(country.government.history, 400);
  if (world.events) {
    world.events.push({ id: `faction-expelled-${country.id}-${party.id}-${now}`, type: 'faction-expelled', countryId: country.id, month: now, partyId: party.id, partyName: party.name, factionName: target.name, supportLossPct: supportLoss });
    capList(world.events, 240);
  }
  addPartyActivity(party, now, 'faction-expelled', `Expelled the ${target.name}; internal unity now ${party.unity}`);
  rebalanceSupportAfterChange(country);
  refreshPartyRelationships(country);
  return { ok: true, party, faction: target, movement, supportLossPct: supportLoss, unity: party.unity };
}

export function dissolvePoliticalParty(world, countryId, partyId, options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return { ok: false, reason: 'Country not found.' };
  ensurePartyModels(country, options.month);
  const party = findParty(country, partyId);
  if (!party) return { ok: false, reason: 'Party not found.' };
  if (party.eligible === false || party.dissolved) return { ok: false, reason: 'Party is already dissolved.' };
  if (party.playerControlled && !options.playerInitiated) return { ok: false, reason: 'The player-controlled party cannot be dissolved by AI.' };
  const activeOthers = (country.government.parties || []).filter((entry) => entry.id !== party.id && entry.eligible !== false && !entry.dissolved);
  if (!activeOthers.length) return { ok: false, reason: 'The last active party cannot be dissolved.' };
  const inCoalition = (country.government.coalitionPartyIds || []).map(String).includes(String(party.id));
  if (inCoalition && (Number(party.supportPct) || 0) > 12 && !options.force && !options.playerInitiated) return { ok: false, reason: 'A major governing party cannot be dissolved by AI without a forced political crisis.' };
  const state = politicalCountryState(world, country.id);
  const now = options.month || country.government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  const previousSupport = Number(party.supportPct) || 0;
  const previousSeats = Number(party.seats) || 0;
  party.eligible = false;
  party.dissolved = true;
  party.dissolvedMonth = now;
  party.supportPct = 0;
  party.seats = 0;
  party.recentActivities = [{ month: now, type: 'party-dissolved', detail: options.reason || 'Party dissolved after losing organisational capacity' }, ...(party.recentActivities || [])].slice(0, 12);
  if (previousSupport > 0) {
    const weightTotal = activeOthers.reduce((sum, entry) => sum + Math.max(0.1, Number(entry.supportPct) || 0), 0) || 1;
    for (const entry of activeOthers) entry.supportPct = round2((Number(entry.supportPct) || 0) + previousSupport * ((Number(entry.supportPct) || 0) / weightTotal));
  }
  country.government.coalitionPartyIds = (country.government.coalitionPartyIds || []).filter((id) => String(id) !== String(party.id));
  if (country.government.coalitionAgreement) {
    const agreement = country.government.coalitionAgreement;
    agreement.coalitionPartyIds = (agreement.coalitionPartyIds || []).filter((id) => String(id) !== String(party.id));
    agreement.coalitionPartyNames = (agreement.coalitionPartyNames || []).filter((name) => name !== party.name);
    agreement.history.push({ month: now, event: 'party-dissolved', partyId: party.id, partyName: party.name });
    capList(agreement.history, 30);
    if (agreement.coalitionPartyIds.length <= 1) agreement.singleParty = true;
  }
  for (const alliance of state.alliances) {
    if (alliance.status !== 'active') continue;
    alliance.partyIds = (alliance.partyIds || []).filter((id) => String(id) !== String(party.id));
    alliance.partyNames = (alliance.partyNames || []).filter((name) => name !== party.name);
    if (alliance.partyIds.length < 2) alliance.status = 'dissolved';
  }
  country.government.stability = clamp((country.government.stability ?? 50) - 0.8, 0, 100);
  state.partyChanges.push({ month: now, type: 'party-dissolved', partyId: party.id, partyName: party.name, previousSupportPct: previousSupport, previousSeats, reason: options.reason || 'Party dissolved' });
  capList(state.partyChanges, 30);
  const historyEntry = {
    type: 'party-dissolved', date: `${now}-01`, month: now, partyId: party.id, partyName: party.name,
    previousSupportPct: previousSupport, previousSeats, inCoalition,
    reason: options.reason || 'Party dissolved after losing organisational capacity and electoral relevance',
    source: options.source || 'party congress'
  };
  country.government.history.push(historyEntry);
  capList(country.government.history, 400);
  if (world.events) {
    world.events.push({ id: `party-dissolved-${country.id}-${party.id}-${now}`, type: 'party-dissolved', countryId: country.id, month: now, partyId: party.id, partyName: party.name, reason: historyEntry.reason });
    capList(world.events, 240);
  }
  rebalanceSupportAfterChange(country);
  ensurePartyModels(country, now);
  refreshPartyRelationships(country);
  if (inCoalition && !(country.government.coalitionPartyIds || []).length && getPoliticalCapabilities(country).parliamentaryConfidence) {
    const optionsList = getCoalitionOptions(country).filter((item) => item.majority);
    if (optionsList.length) negotiateCoalition(world, country.id, now, { partyIds: optionsList[0].partyIds, initiatedBy: 'post-dissolution' });
  }
  return { ok: true, party, previousSupportPct: previousSupport, previousSeats, redistributedSupportPct: previousSupport, coalitionChanged: inCoalition };
}

export function formElectoralAlliance(world, countryId, partyIds = [], options = {}) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return { ok: false, reason: 'Country not found.' };
  ensurePartyModels(country, options.month);
  const capabilities = getPoliticalCapabilities(country);
  if (!capabilities.competitiveLegislature && !options.force) return { ok: false, reason: 'Electoral alliances are not permitted under the current non-competitive constitutional system.' };
  const ids = [...new Set((partyIds || []).map(String))];
  const parties = ids.map((id) => findParty(country, id)).filter((party) => party && party.eligible !== false && !party.dissolved);
  if (parties.length < 2) return { ok: false, reason: 'At least two active parties are required for an electoral alliance.' };
  if (parties.some((party) => party.playerControlled) && !options.playerInitiated) return { ok: false, reason: 'The player-controlled party cannot be committed to an AI electoral alliance without player action.' };
  const state = politicalCountryState(world, country.id);
  const now = options.month || country.government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  const existing = state.alliances.find((alliance) => alliance.status === 'active' && ids.every((id) => alliance.partyIds.map(String).includes(id)));
  if (existing) return { ok: false, reason: 'These parties already have an active electoral alliance.' };
  const supportBonus = clamp(Number(options.supportBonus ?? 0.4), 0, 1.5);
  const nonMembers = (country.government.parties || []).filter((party) => party.eligible !== false && !party.dissolved && !ids.includes(String(party.id)));
  const nonMemberTotal = nonMembers.reduce((sum, party) => sum + Math.max(0, Number(party.supportPct) || 0), 0);
  if (nonMemberTotal > 0) {
    for (const party of nonMembers) party.supportPct = round2(Math.max(0.1, (Number(party.supportPct) || 0) - supportBonus * parties.length * ((Number(party.supportPct) || 0) / nonMemberTotal)));
  }
  for (const party of parties) {
    party.supportPct = round2((Number(party.supportPct) || 0) + supportBonus);
    party.baseSupportPct = party.supportPct;
    party.unity = clamp((party.unity || 65) + 1, 0, 100);
    party.politicalInfluence = clamp(Math.round((party.politicalInfluence || 30) + 1), 0, 100);
    party.electionAlliances ||= [];
    party.electionAlliances.push({ id: options.name || `${parties.map((item) => item.abbreviation || item.name).join('+')} alliance`, month: now, status: 'active', partyIds: ids });
  }
  const alliance = {
    id: `alliance-${country.id}-${world.politics.nextId++}`,
    name: options.name || `${parties.map((party) => party.name).join(' – ')} electoral alliance`,
    partyIds: ids, partyNames: parties.map((party) => party.name),
    month: now, purpose: options.purpose || 'Contest the next election under a common platform and seat arrangement',
    status: 'active', combinedSupportPct: round2(parties.reduce((sum, party) => sum + (party.supportPct || 0), 0)),
    combinedSeats: parties.reduce((sum, party) => sum + (Number(party.seats) || 0), 0),
    source: options.source || 'AI electoral strategy', confidence: 'modeled'
  };
  state.alliances.push(alliance);
  capList(state.alliances, 20);
  state.partyChanges.push({ month: now, type: 'electoral-alliance', allianceId: alliance.id, partyIds: ids, partyNames: alliance.partyNames });
  capList(state.partyChanges, 30);
  country.government.history.push({
    type: 'electoral-alliance', date: `${now}-01`, month: now, allianceId: alliance.id, allianceName: alliance.name,
    partyIds: ids, partyNames: alliance.partyNames, purpose: alliance.purpose, supportBonus: round2(supportBonus)
  });
  capList(country.government.history, 400);
  if (world.events) {
    world.events.push({ id: `alliance-${country.id}-${alliance.id}`, type: 'electoral-alliance', countryId: country.id, month: now, allianceId: alliance.id, allianceName: alliance.name, partyNames: alliance.partyNames, partyIds: ids });
    capList(world.events, 240);
  }
  for (const party of parties) addPartyActivity(party, now, 'electoral-alliance', `Joined ${alliance.name}`);
  rebalanceSupportAfterChange(country);
  refreshPartyRelationships(country);
  return { ok: true, alliance, parties, supportBonus };
}

/* ------------------------------------------------------------------ */
/* Coalition stability and AI monthly political behaviour              */
/* ------------------------------------------------------------------ */

export function checkCoalitionStability(world, country, month, options = {}) {
  const government = country?.government;
  const agreement = government?.coalitionAgreement;
  if (!agreeMentSafe(agreement) || agreement.status !== 'active' || agreement.singleParty) return { stable: true, strain: 0, skipped: true };
  const now = month || government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  const info = getParliamentInfo(country);
  const record = assessGovernmentRecord(country);
  const parties = (agreement.coalitionPartyIds || []).map((id) => findParty(country, id)).filter(Boolean);
  const lowUnity = parties.filter((party) => (Number(party.unity) || 65) < 48).length;
  const violations = (agreement.violations || []).length;
  const lostMajority = !info.hasMajority;
  const strain = clamp(Math.round(violations * 12 + (record.approval < 35 ? 16 : record.approval < 42 ? 8 : 0) + (record.performanceScore < 40 ? 12 : 0) + lowUnity * 10 + (lostMajority ? 28 : 0) + (agreement.confidenceScore < 32 ? 18 : 0)), 0, 100);
  const derivedConfidence = clamp(Math.round((agreement.baselineConfidence || 55) + (record.approval - 50) * 0.4 + (record.performanceScore - 50) * 0.25 - violations * 5 - lowUnity * 4 - (lostMajority ? 15 : 0)), 0, 100);
  agreement.confidenceScore = Math.round((agreement.confidenceScore || 50) * 0.6 + derivedConfidence * 0.4);
  const collapseThreshold = options.threshold ?? 22;
  const willingToCollapse = options.mature !== false && (
    strain >= 65 || agreement.confidenceScore <= collapseThreshold || (violations >= 3 && record.approval < 45) || (lostMajority && record.performanceScore < 42)
  );
  if (!willingToCollapse) return { stable: true, strain, confidenceScore: agreement.confidenceScore, violations, lostMajority };
  if (!oppositionCooldownReady(politicalCountryState(world, country.id), `${country.id}:coalition-collapse`, now, 18)) {
    return { stable: true, strain, confidenceScore: agreement.confidenceScore, violations, lostMajority, cooldown: true };
  }
  const reason = lostMajority
    ? 'Coalition lost its parliamentary majority'
    : violations >= 3
      ? 'Repeated violations of the coalition agreement in parliamentary votes'
      : record.approval < 35
        ? 'Government approval collapsed and coalition partners withdrew support'
        : 'Policy disagreements and internal divisions made the coalition unworkable';
  const result = collapseCoalition(world, country, now, reason);
  setOppositionCooldown(politicalCountryState(world, country.id), `${country.id}:coalition-collapse`, now);
  return { stable: false, strain, confidenceScore: 0, violations, lostMajority, collapsed: true, ...result };
}

function agreeMentSafe(value) { return Boolean(value && typeof value === 'object'); }

function collapseCoalition(world, country, month, reason) {
  const government = country.government;
  const agreement = government.coalitionAgreement;
  if (!agreement || agreement.status !== 'active') return { collapsed: false };
  const state = politicalCountryState(world, country.id);
  const now = month || government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7);
  const previousIds = [...(government.coalitionPartyIds || [])].map(String);
  const previousNames = previousIds.map((id) => findParty(country, id)?.name || id);
  agreement.status = 'collapsed';
  agreement.collapsedMonth = now;
  agreement.collapseReason = reason;
  agreement.confidenceScore = 0;
  agreement.history.push({ month: now, event: 'coalition-collapsed', reason, previousPartyIds: previousIds, previousPartyNames: previousNames });
  capList(agreement.history, 30);
  government.history.push({
    type: 'coalition-collapsed', date: `${now}-01`, month: now, coalitionId: agreement.id,
    coalitionPartyIds: previousIds, coalitionPartyNames: previousNames, confidenceScore: 0, reason, system: getPoliticalCapabilities(country).system
  });
  capList(government.history, 400);
  if (world.events) {
    world.events.push({ id: `coalition-collapsed-${country.id}-${now}-${agreement.id}`, type: 'coalition-collapsed', countryId: country.id, month: now, coalitionId: agreement.id, coalitionPartyNames: previousNames, reason });
    capList(world.events, 240);
  }
  for (const id of previousIds) {
    const party = findParty(country, id);
    if (party) addPartyActivity(party, now, 'coalition-collapsed', `Coalition collapsed over: ${reason}`);
  }
  const capabilities = getPoliticalCapabilities(country);
  const previousKey = [...previousIds].sort().join('+');
  const alternatives = capabilities.competitiveLegislature
    ? getCoalitionOptions(country).filter((option) => option.majority && option.partyIds.slice().sort().join('+') !== previousKey)
    : [];
  let outcome = null;
  if (alternatives.length) {
    outcome = negotiateCoalition(world, country.id, now, { partyIds: alternatives[0].partyIds, initiatedBy: 'post-collapse', requireMajority: true });
  }
  if (!outcome?.ok && capabilities.canDissolveEarly) {
    const electionDate = `${now}-25`;
    const election = holdElection(country, electionDate, { early: true, worldState: world });
    outcome = election.held
      ? { ok: true, earlyElection: true, election, note: 'Early election called after the coalition collapsed.' }
      : { ok: false, earlyElection: false, election, note: `Early election could not be held: ${election.reason}` };
    if (election.held) {
      government.history.push({ type: 'early-election-called', date: electionDate, month: now, reason: 'Coalition collapsed', previousCoalitionPartyIds: previousIds });
      capList(government.history, 400);
    }
  }
  return { collapsed: true, reason, previousPartyIds: previousIds, previousPartyNames: previousNames, outcome };
}

function ensureBaselineCoalitionAgreement(country, month = null) {
  const government = country?.government;
  if (!government) return null;
  const ids = (government.coalitionPartyIds || []).map(String).filter((id) => findParty(country, id));
  if (!ids.length) return null;
  if (!government.coalitionAgreement && (government.parties || []).length) {
    const info = getParliamentInfo(country);
    const coalitionSeats = ids.reduce((sum, id) => sum + (Number(findParty(country, id)?.seats) || 0), 0);
    return establishCoalitionAgreement(country, month || government.lastSimulatedMonth || government.lastElectionDate?.slice?.(0, 7) || null, ids, {
      source: government.lastElectionDate ? 'election' : 'baseline government', totalSeats: info.totalSeats,
      coalitionSeats, majority: coalitionSeats >= info.majorityThreshold, notify: false
    });
  }
  return government.coalitionAgreement;
}

function partyModeledLeaderName(country, party, kind = 'leadership') {
  return `${party.name} ${kind === 'deputy' ? 'deputy leader' : 'new leader'}`;
}

function routinePartyActivity(world, country, state, party, month, activity) {
  const seed = `${country.id}:${party.id}:${month}:${hashText(`${country.id}:${party.id}:${month}`) % 6}`;
  const kinds = ['statement', 'membership-drive', 'regional-outreach', 'fundraising', 'policy-conference', 'campaign-rally'];
  const kind = kinds[hashText(seed) % kinds.length];
  activity.lastActivityMonth = month;
  activity.activities = (activity.activities || 0) + 1;
  const activityRecord = { month, type: kind, detail: '' };
  if (kind === 'statement') {
    const stance = party.inGovernment ? 'defends the government record and sets out delivery priorities' : `challenges the government on ${(party.electionPromises || [])[0]?.issue || 'governance'}`;
    activityRecord.detail = `${party.name} ${stance}.`;
    activity.statements = (activity.statements || 0) + 1;
    state.statements.unshift({ month, partyId: party.id, partyName: party.name, type: 'policy-statement', text: activityRecord.detail, source: 'AI party routine' });
    capList(state.statements, 60);
  } else if (kind === 'membership-drive') {
    const growth = Math.max(10, Math.round((party.membershipCount || 1000) * (0.004 + Math.abs(jitter(seed)) * 0.01)));
    party.membershipCount = (party.membershipCount || 0) + growth;
    party.unity = clamp((party.unity || 65) + 0.3, 0, 100);
    activity.membershipDrives = (activity.membershipDrives || 0) + 1;
    activityRecord.detail = `Recruited ${growth.toLocaleString('en-US')} new members through local branches.`;
  } else if (kind === 'regional-outreach') {
    party.politicalInfluence = clamp(Math.round((party.politicalInfluence || 20) + 0.5), 0, 100);
    if (party.voterDemographics?.regionalSupport) {
      party.voterDemographics.regionalSupport.rural = round2(clamp((party.voterDemographics.regionalSupport.rural || 0) + 0.15, 0, 100));
      party.voterDemographics.regionalSupport.urban = round2(clamp((party.voterDemographics.regionalSupport.urban || 0) + 0.08, 0, 100));
    }
    activity.regionalOutreach = (activity.regionalOutreach || 0) + 1;
    activityRecord.detail = 'Opened regional offices and met local officials and community groups.';
  } else if (kind === 'fundraising') {
    const raised = Math.round(Math.max(2000, (party.fundraisingCapacity || 5000) * (0.55 + Math.abs(jitter(seed)) * 0.6)));
    party.campaignFundsUsd = Math.round((party.campaignFundsUsd || 0) + raised);
    activity.fundraising = (activity.fundraising || 0) + 1;
    activityRecord.detail = `Raised ${raised.toLocaleString('en-US')} USD for the campaign fund.`;
  } else if (kind === 'policy-conference') {
    party.unity = clamp((party.unity || 65) + 0.5, 0, 100);
    if (Array.isArray(party.electionPromises) && party.electionPromises.length) {
      const promise = party.electionPromises[hashText(seed) % party.electionPromises.length];
      promise.progress = clamp(Math.round((promise.progress || 0) + 4), 0, 100);
      if (promise.progress >= 100) { promise.kept = true; promise.status = 'fulfilled'; }
    }
    activityRecord.detail = 'Held a policy conference with activists, experts and elected representatives.';
  } else {
    const influence = clamp(Math.round((party.politicalInfluence || 20) + 0.7), 0, 100);
    party.politicalInfluence = influence;
    party.unity = clamp((party.unity || 65) + 0.2, 0, 100);
    activity.campaigns = (activity.campaigns || 0) + 1;
    state.campaignEvents.unshift({ month, partyId: party.id, partyName: party.name, type: 'campaign-rally', detail: `${party.name} held a campaign rally and published its local election priorities.` });
    capList(state.campaignEvents, 40);
    activityRecord.detail = 'Held a campaign rally and published local election priorities.';
  }
  addPartyActivity(party, month, kind, activityRecord.detail, { routine: true });
  activity.lastMonth = month;
}

function aiIntroduceLegislation(world, country, state, month, capabilities) {
  const government = country.government;
  const coalitionIds = (government.coalitionPartyIds || []).map(String);
  const coalitionParties = (government.parties || []).filter((party) => party.eligible !== false && coalitionIds.includes(String(party.id)));
  const sponsor = coalitionParties.sort((a, b) => (b.seats || 0) - (a.seats || 0))[0];
  if (!sponsor) return null;
  const promise = (sponsor.electionPromises || []).slice().sort((a, b) => (b.priority || 0) - (a.priority || 0))[0];
  const issue = promise?.issue || 'governance';
  const ministryId = { taxation: 'finance', economy: 'finance', welfare: 'welfare', healthcare: 'health', education: 'education', energy: 'energy', security: 'internal-affairs', governance: 'justice' }[issue] || 'finance';
  const left = (sponsor.ideologyPosition || 0) <= 0;
  const effects = issue === 'taxation'
    ? (left ? { approval: 0.7, stability: 0.2, growth: -0.05 } : { approval: -0.5, growth: 0.25, inflation: 0.1 })
    : issue === 'welfare' || issue === 'healthcare' || issue === 'education'
      ? { approval: 0.9, stability: 0.3, growth: 0.05 }
      : issue === 'energy'
        ? { approval: 0.4, stability: 0.15, growth: 0.12 }
        : issue === 'security'
          ? { approval: 0.2, stability: 0.5, growth: 0 }
          : { approval: 0.4, stability: 0.2, growth: 0.08 };
  const bill = {
    title: `${sponsor.name}: ${promise?.title || 'Government programme bill'}`,
    ministryId,
    explanation: `${sponsor.name} advances its governing programme on ${issue} through a parliamentary bill.`,
    politicalExplanation: `Government legislation sponsored by ${sponsor.name} in fulfilment of its election programme.`,
    financialImpact: { costUsd: 0, budgetEffect: 'Financed within the existing budget envelope or through reallocation', summary: 'Costed inside the existing fiscal framework in the simulation' },
    expectedConsequences: ['Governing programme advanced through parliament', 'Party promise progress recorded', 'Public and market reaction reflected in approval, stability and growth indicators'],
    issue, policyPosition: sponsor.ideologyPosition || 0, sponsor: 'government', sponsorPartyId: sponsor.id,
    effects, source: 'AI governing party', date: `${month}-01`
  };
  return runParliamentaryVote(world, country, bill, month, { applyEffects: true, recordEvent: true });
}

function maybeAiPartyChange(world, country, state, month, capabilities) {
  const government = country.government;
  const parties = (government.parties || []).filter((party) => party.eligible !== false && !party.dissolved);
  if (parties.length < 2 || !capabilities.competitiveLegislature) return null;
  if (!oppositionCooldownReady(state, `${country.id}:party-change`, month, 18)) return null;
  const record = assessGovernmentRecord(country);
  const crisis = record.approval < 35 || record.performanceScore < 38 || String(country.security?.conflictStatus || 'peace') !== 'peace';
  const roll = hashText(`${country.id}:${month}:party-change`) % 1000;
  const threshold = crisis ? 22 : 8;
  if (roll >= threshold) return null;
  const coalitionIds = new Set((government.coalitionPartyIds || []).map(String));
  const splittable = parties.filter((party) => !party.playerControlled && ((party.unity || 65) < 55 || (party.supportPct || 0) > 20) && (party.internalFactions || []).length > 0).sort((a, b) => (a.unity || 65) - (b.unity || 65));
  const small = parties.filter((party) => !party.playerControlled && !coalitionIds.has(String(party.id)) && (party.supportPct || 0) < 7 && (party.seats || 0) === 0).sort((a, b) => (a.supportPct || 0) - (b.supportPct || 0));
  const leadershipRisk = parties.filter((party) => !party.playerControlled && ((party.unity || 65) < 56 || ((party.leaderModeled || party.unity < 50) && (party.supportPct || 0) > 12))).sort((a, b) => (a.unity || 65) - (b.unity || 65));
  const underperforming = parties.filter((party) => !party.playerControlled && (party.supportPct || 0) > 3 && (party.unity || 65) < 70).sort((a, b) => (a.supportPct || 0) - (b.supportPct || 0));
  const options = [];
  if (crisis && splittable[0]) options.push({ type: 'split', weight: 3 });
  if (crisis && !parties.some((party) => party.competitiveCrisisParty) && record.approval < 35) options.push({ type: 'new-party', weight: 3 });
  if (roll < threshold * 0.35 && small.length >= 2) options.push({ type: 'merge', weight: 2 });
  if (leadershipRisk[0]) options.push({ type: 'leadership', weight: 2 });
  if (underperforming[0]) options.push({ type: 'platform', weight: 2 });
  if (small.length && small[0] && (small[0].supportPct || 0) < 2) options.push({ type: 'dissolve', weight: 2 });
  const nextElection = government.nextElectionDate;
  if (nextElection && small.length >= 2 && (monthOrdinal(String(nextElection).slice(0, 7)) - monthOrdinal(month)) <= 8 && (monthOrdinal(String(nextElection).slice(0, 7)) - monthOrdinal(month)) >= 1) options.push({ type: 'alliance', weight: 2 });
  if (!options.length) return null;
  const weighted = options.flatMap((option) => Array.from({ length: option.weight }, () => option));
  const chosen = weighted[hashText(`${country.id}:${month}:party-change-action`) % weighted.length];
  let result = null;
  if (chosen.type === 'split' && splittable[0]) {
    const target = splittable[0];
    const faction = [...(target.internalFactions || [])].sort((a, b) => Math.abs((b.ideologyPosition || 0) - (target.ideologyPosition || 0)) - Math.abs((a.ideologyPosition || 0) - (target.ideologyPosition || 0)))[0];
    result = splitPoliticalParty(world, country.id, target.id, {
      month, factionId: faction?.id,
      name: `${target.name} ${target.ideologyPosition <= 0 ? 'Left' : 'National'} ${target.ideologyPosition <= 0 ? 'Alliance' : 'Front'}`,
      leader: `${target.name} ${target.ideologyPosition <= 0 ? 'Left' : 'National'} Front leader`,
      reason: `Internal leadership and policy dispute inside ${target.name} produced a breakaway faction`,
      supportSharePct: clamp(15 + Math.abs(jitter(`${country.id}:${month}:split`)) * 12, 12, 32)
    });
  } else if (chosen.type === 'new-party') {
    const region = country.identity?.region || 'Regional';
    const positions = [-38, -18, 12, 32];
    const pos = positions[hashText(`${country.id}:${month}:new-party`) % positions.length];
    result = createNewPoliticalParty(world, country.id, {
      month, name: pos < -20 ? `${region} Social Movement` : pos > 20 ? `${region} Renewal Party` : 'Civic Reform Movement',
      position: pos, reason: crisis ? 'Public dissatisfaction with the governing parties and a major economic or political crisis' : 'New political movement formed by civic organisers and disaffected voters',
      supportPct: 1.6 + Math.abs(jitter(`${country.id}:${month}:new-support`)) * 1.8,
      leader: `${pos < -20 ? `${region} Social Movement` : pos > 20 ? `${region} Renewal Party` : 'Civic Reform Movement'} founding leader`
    });
  } else if (chosen.type === 'merge' && small.length >= 2) {
    const pair = small.slice(0, 2);
    if (Math.abs((pair[0].ideologyPosition || 0) - (pair[1].ideologyPosition || 0)) <= 45) {
      result = mergePoliticalParties(world, country.id, pair.map((party) => party.id), { month, reason: 'Small allied parties merged to consolidate support and avoid wasted votes' });
    }
  } else if (chosen.type === 'leadership' && leadershipRisk[0]) {
    const target = leadershipRisk[0];
    result = changePartyLeader(world, country.id, target.id, partyModeledLeaderName(country, target, 'new leader'), {
      month, modeled: true, reason: target.unity < 50 ? 'Party leadership replaced after internal revolt and weak unity' : 'Leadership contest held after a period of internal pressure'
    });
  } else if (chosen.type === 'platform' && underperforming[0]) {
    const target = underperforming[0];
    const direction = (target.ideologyPosition || 0) < 0 ? 18 : -18;
    result = changePartyPlatform(world, country.id, target.id, clamp((target.ideologyPosition || 0) + direction, -100, 100), {
      month, reason: 'Party conference revised the programme after disappointing polling and internal debate'
    });
  } else if (chosen.type === 'dissolve' && small[0]) {
    result = dissolvePoliticalParty(world, country.id, small[0].id, { month, reason: 'Party dissolved after membership collapse and repeated electoral irrelevance' });
  } else if (chosen.type === 'alliance' && small.length >= 2) {
    const pair = small.slice(0, 2);
    if (Math.abs((pair[0].ideologyPosition || 0) - (pair[1].ideologyPosition || 0)) <= 50) {
      result = formElectoralAlliance(world, country.id, pair.map((party) => party.id), { month, purpose: 'Coordinate candidates and support in the upcoming election' });
    }
  }
  if (result?.ok) setOppositionCooldown(state, `${country.id}:party-change`, month);
  return result?.ok ? { type: chosen.type, result } : null;
}

function processPoliticalPartyMonth(world, country, simulationMonth) {
  const government = country?.government;
  if (!government || !Array.isArray(government.parties) || !government.parties.length) return null;
  const worldState = world;
  const state = politicalCountryState(worldState, country.id);
  const now = String(simulationMonth || government.lastSimulatedMonth || String(worldState?.clock?.date || '2026-01-01')).slice(0, 7);
  if (state.lastAiMonth === now) return null;
  if (!state.initializedMonth) state.initializedMonth = now;
  const ageMonths = monthOrdinal(now) - monthOrdinal(state.initializedMonth);
  const mature = ageMonths >= 12;
  ensurePartyModels(country, now);
  ensureBaselineCoalitionAgreement(country, now);
  const capabilities = getPoliticalCapabilities(country);
  const info = getParliamentInfo(country);
  const record = assessGovernmentRecord(country);
  const snapshot = {
    month: now, approval: round2(government.approval ?? 50), stability: round2(government.stability ?? 50),
    coalitionSeats: info.coalitionSeats, oppositionSeats: info.oppositionSeats, totalSeats: info.totalSeats,
    performanceScore: record.performanceScore, coalitionPartyIds: [...(government.coalitionPartyIds || [])]
  };
  const priorSnapshot = state.approvalHistory[state.approvalHistory.length - 1];
  snapshot.approvalDelta = priorSnapshot ? round2(snapshot.approval - priorSnapshot.approval) : 0;
  snapshot.stabilityDelta = priorSnapshot ? round2(snapshot.stability - priorSnapshot.stability) : 0;
  state.approvalHistory.push(snapshot);
  capList(state.approvalHistory, 48);

  for (const party of (government.parties || []).filter((entry) => entry.eligible !== false && !entry.dissolved)) {
    const activity = state.partyActivity[party.id] || { lastMonth: null, activities: 0 };
    state.partyActivity[party.id] = activity;
    if (activity.lastMonth === now) continue;
    routinePartyActivity(worldState, country, state, party, now, activity);
    const spend = Math.round(Math.min((party.campaignFundsUsd || 0) * 0.05, Math.max(0, (party.fundraisingCapacity || 0) * 0.4)));
    party.campaignFundsUsd = Math.max(0, Math.round((party.campaignFundsUsd || 0) - spend));
  }

  if (mature) {
    const active = (government.parties || []).filter((party) => party.eligible !== false && !party.dissolved && Number(party.supportPct) > 0);
    if (active.length) {
      const coalitionIds = new Set((government.coalitionPartyIds || []).map(String));
      for (const party of active) {
        const base = Number.isFinite(party.baseSupportPct) ? party.baseSupportPct : party.supportPct;
        if (!Number.isFinite(party.baseSupportPct)) party.baseSupportPct = party.supportPct;
        const inCoalition = coalitionIds.has(String(party.id));
        const pollingError = jitter(`${country.id}:${party.id}:${now}:poll`);
        const economicSignal = inCoalition
          ? (record.performanceScore - 50) * 0.006 + (record.approval - 50) * 0.004
          : -(record.approval - 50) * 0.004 + (party.unity - 65) * 0.002;
        const shift = clamp(economicSignal + pollingError * 0.22 + (party.pollingShift || 0) * 0.25, -0.8, 0.8);
        party.supportPct = round2(clamp((Number(party.supportPct) || 0) + shift, 0.4, 95));
        party.pollingShift = round2((party.pollingShift || 0) * 0.7);
        if (party.supportPct < 1 && (party.seats || 0) === 0) party.marginal = true;
        if (party.voterDemographics) party.voterDemographics = buildVoterDemographics(party, party.ideologyPosition || 0);
        party.unity = clamp(round2((party.unity || 65) + ((pollingError > 0.55 && shift > 0) ? 0.25 : 0) - (party.unity > 82 ? 0.2 : 0)), 20, 100);
      }
      const totalSupport = active.reduce((sum, party) => sum + Math.max(0, Number(party.supportPct) || 0), 0);
      if (totalSupport > 0) {
        const scale = 100 / totalSupport;
        for (const party of active) party.supportPct = round2(party.supportPct * scale);
      }
    }
  }

  const oppositionActions = capabilities.competitiveLegislature
    ? evaluateOppositionActions(worldState, country.id, now, { mature, applyEffects: mature, allowNoConfidence: mature })
    : [];
  let coalitionStatus = null;
  if (mature && capabilities.competitiveLegislature) {
    coalitionStatus = checkCoalitionStability(worldState, country, now, { mature: true });
    if (oppositionCooldownReady(state, `${country.id}:ai-legislation`, now, 3)) {
      const legislationRoll = hashText(`${country.id}:${now}:ai-legislation`) % 100;
      if (legislationRoll < 48) {
        const vote = aiIntroduceLegislation(worldState, country, state, now, capabilities);
        if (vote) setOppositionCooldown(state, `${country.id}:ai-legislation`, now);
      }
    }
    if (oppositionCooldownReady(state, `${country.id}:party-change`, now, 18)) {
      maybeAiPartyChange(worldState, country, state, now, capabilities);
    }
  }
  state.lastAiMonth = now;
  if (!state.lastProcessedMonth || monthOrdinal(now) > monthOrdinal(state.lastProcessedMonth)) state.lastProcessedMonth = now;
  if (!worldState.politics.lastProcessedMonth || monthOrdinal(now) > monthOrdinal(worldState.politics.lastProcessedMonth)) worldState.politics.lastProcessedMonth = now;
  return { month: now, mature, oppositionActions: oppositionActions.length, coalitionStatus, snapshot };
}

/* ------------------------------------------------------------------ */
/* Read models for the political interface                             */
/* ------------------------------------------------------------------ */

function partySummary(world, country, party) {
  const seats = partySeatShare(country, party);
  const info = getParliamentInfo(country);
  const coalitionIds = new Set((country.government.coalitionPartyIds || []).map(String));
  return {
    id: party.id,
    name: party.name,
    officialName: party.officialName || null,
    abbreviation: party.abbreviation,
    abbreviationModeled: Boolean(party.abbreviationModeled),
    leader: party.leader || null,
    leaderModeled: party.leader ? Boolean(party.leaderModeled) : true,
    leaderSince: party.leaderSince || null,
    ideology: party.ideology || null,
    ideologies: [...(party.ideologies || [])],
    ideologyKnown: party.ideologyKnown !== false && Boolean(party.ideology || party.ideologyLabel),
    platformKnown: party.platformKnown !== false && Boolean(party.platformSummary || party.platform),
    ideologyPosition: party.ideologyPosition,
    ideologyLabel: party.ideologyLabel || null,
    platformSummary: party.platformSummary,
    supportPct: Number.isFinite(party.supportPct) ? round2(party.supportPct) : null,
    supportModeled: Boolean(party.supportModeled),
    supportSource: party.supportSource || null,
    seatsVerified: Boolean(party.seatsVerified),
    seatsUnknown: Boolean(party.seatsUnknown),
    seatSource: party.seatSource || null,
    wikidataId: party.wikidataId || null,
    website: party.website || null,
    logo: party.logo || null,
    logoNote: party.logoNote || null,
    headquarters: party.headquarters || null,
    source: party.source || null,
    lastVerified: party.lastVerified || null,
    asOf: party.asOf || null,
    confidence: party.confidence || null,
    unknownFields: [...(party.unknownFields || [])],
    realWorldData: Boolean(party.realWorldData),
    provenance: party.provenance || null,
    seats,
    seatSharePct: info.totalSeats ? round2(seats / info.totalSeats * 100) : 0,
    color: party.color,
    role: party.role || (coalitionIds.has(String(party.id)) ? 'governing' : (seats > 0 ? 'opposition' : 'extra-parliamentary')),
    inGovernment: coalitionIds.has(String(party.id)),
    coalitionPartnerIds: [...(party.coalitionPartners || [])],
    rivals: [...(party.rivals || [])],
    unity: round2(party.unity || 0),
    campaignFundsUsd: Math.round(party.campaignFundsUsd || 0),
    politicalInfluence: round2(party.politicalInfluence || 0),
    membershipCount: party.membershipCount || 0,
    membershipModeled: Boolean(party.membershipModeled),
    foundedYear: party.foundedYear,
    unrepresentedUntilElection: Boolean(party.unrepresentedUntilElection),
    modeled: Boolean(party.modeled),
    playerControlled: Boolean(party.playerControlled),
    playerRegistered: party.source === 'Player-registered party',
    eligible: party.eligible !== false && !party.dissolved,
    dissolved: Boolean(party.dissolved),
    primaryObjective: party.objectives?.primary || null,
    recentActivity: party.recentActivities?.[0] || null,
    recentActivities: (party.recentActivities || []).slice(0, 3),
    proposalId: party.id
  };
}

export function getPoliticalPartiesOverview(world, countryId) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return null;
  const state = politicalCountryState(world, country.id);
  ensurePartyModels(country, country.government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7));
  ensureBaselineCoalitionAgreement(country, country.government.lastSimulatedMonth);
  const capabilities = getPoliticalCapabilities(country);
  const info = getParliamentInfo(country);
  const parties = (country.government.parties || []).map((party) => partySummary(world, country, party)).sort((a, b) => b.seats - a.seats || (b.supportPct ?? -1) - (a.supportPct ?? -1) || a.name.localeCompare(b.name));
  return {
    countryId: String(country.id),
    countryName: country.identity?.name || String(country.id),
    system: capabilities,
    parliament: info,
    parties,
    activePartyCount: parties.filter((party) => party.eligible).length,
    totalSupport: round2(parties.filter((party) => party.eligible).reduce((sum, party) => sum + (Number.isFinite(party.supportPct) ? party.supportPct : 0), 0)),
    supportNote: 'Public support is shown only where derived from the baseline seat distribution; it is flagged as modeled, not survey polling.', 
    coalitionPartyIds: [...(country.government.coalitionPartyIds || [])],
    oppositionPartyIds: info.oppositionPartyIds,
    lastElectionDate: country.government.lastElectionDate || null,
    nextElectionDate: country.government.nextElectionDate || null,
    partyData: country.government?.partyData || country.government?.baseline?.partyData || null,
    partyChangeCount: state.partyChanges.length,
    lastProcessedMonth: state.lastProcessedMonth,
    source: country.government?.parliament?.compositionStatus === 'verified' || country.government?.parliament?.compositionStatus === 'partial'
      ? 'Real-world party database (Wikidata snapshots) with AI party state and existing electoral model'
      : 'Real-world party database (Wikidata snapshots); seat composition unavailable and not modeled'
  };
}

export function getPartyProfile(world, countryId, partyId) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return null;
  const party = findParty(country, partyId);
  if (!party) return null;
  ensurePartyModels(country, country.government.lastSimulatedMonth || String(world?.clock?.date || '2026-01-01').slice(0, 7));
  ensureBaselineCoalitionAgreement(country, country.government.lastSimulatedMonth);
  const state = politicalCountryState(world, country.id);
  const info = getParliamentInfo(country);
  const seats = partySeatShare(country, party);
  const summary = partySummary(world, country, party);
  const playerParty = (country.government.parties || []).find((entry) => entry.playerControlled || entry.source === 'Player-registered party') || null;
  const votes = state.votes.filter((vote) => (vote.partyVotes || []).some((entry) => String(entry.partyId) === String(party.id))).slice(-12).reverse().map((vote) => {
    const choice = (vote.partyVotes || []).find((entry) => String(entry.partyId) === String(party.id));
    return { id: vote.id, billId: vote.billId, month: vote.month, title: vote.title, passed: vote.passed, supportPct: vote.supportPct, vote: choice?.vote, reason: choice?.reason, seats: choice?.seats };
  });
  const actions = state.oppositionActions.filter((action) => String(action.partyId) === String(party.id)).slice(-12).reverse();
  const groupLeader = party.leadership?.parliamentaryGroupLeader || party.leader || null;
  return {
    ...summary,
    countryName: country.identity?.name || String(country.id),
    party: {
      ...party,
      seatSharePct: info.totalSeats ? round2(seats / info.totalSeats * 100) : 0,
      totalSeats: info.totalSeats,
      coalitionAgreement: country.government.coalitionAgreement || null
    },
    seatSharePct: info.totalSeats ? round2(seats / info.totalSeats * 100) : 0,
    totalSeats: info.totalSeats,
    parliamentName: info.name,
    governmentSeats: info.coalitionSeats,
    oppositionSeats: info.oppositionSeats,
    platform: party.platform,
    platformSummary: party.platformSummary,
    electionPromises: party.electionPromises || [],
    voterDemographics: party.voterDemographics || null,
    leadership: {
      ...(party.leadership || {}),
      parliamentaryGroupLeader: groupLeader,
      deputyLeaderModeled: party.leadership?.deputyModeled !== false,
      modeled: Boolean(party.leaderModeled)|| Boolean(party.leadership?.modeled)
    },
    internalFactions: party.internalFactions || [],
    unity: round2(party.unity || 0),
    objectives: party.objectives || { goals: [] },
    relationships: Object.values(party.relationships || {}).map((item) => ({
      ...item,
      otherParty: findParty(country, item.partyId) ? partySummary(world, country, findParty(country, item.partyId)) : null
    })).sort((a, b) => b.score - a.score),
    coalitionPartners: (party.coalitionPartners || []).map((id) => ({ id, name: findParty(country, id)?.name || id })),
    rivals: (party.rivals || []).map((id) => ({ id, name: findParty(country, id)?.name || id })),
    electionAlliances: party.electionAlliances || [],
    recentActivities: party.recentActivities || [],
    activityHistory: party.history || [],
    recentVotes: votes,
    oppositionActions: actions,
    campaignFundsUsd: Math.round(party.campaignFundsUsd || 0),
    fundraisingCapacity: Math.round(party.fundraisingCapacity || 0),
    membershipCount: party.membershipCount || 0,
    membershipModeled: Boolean(party.membershipModeled),
    politicalInfluence: round2(party.politicalInfluence || 0),
    playerPartyId: playerParty ? String(playerParty.id) : null,
    playerPartyName: playerParty ? playerParty.name : null,
    source: party.source || 'Simulation party model',
    modeled: Boolean(party.modeled || party.leaderModeled || party.abbreviationModeled)
  };
}

export function getOppositionOverview(world, countryId) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return null;
  const state = politicalCountryState(world, country.id);
  ensurePartyModels(country, country.government.lastSimulatedMonth);
  const capabilities = getPoliticalCapabilities(country);
  const record = assessGovernmentRecord(country);
  const coalitionIds = new Set((country.government.coalitionPartyIds || []).map(String));
  const parties = (country.government.parties || []).filter((party) => party && party.eligible !== false && !party.dissolved && !coalitionIds.has(String(party.id)));
  const actions = state.oppositionActions.slice(-30).reverse();
  const supportForGovernment = state.oppositionActions.filter((action) => action.month === state.lastAiMonth && action.type === 'support').length;
  return {
    countryId: String(country.id),
    countryName: country.identity?.name || String(country.id),
    system: capabilities,
    competitive: capabilities.competitiveLegislature,
    canNoConfidence: capabilities.canNoConfidence,
    constitutionalNote: capabilities.presidential
      ? 'Presidential systems do not use parliamentary no-confidence votes; opposition scrutiny operates through the legislature, questions, investigations, courts and elections.'
      : capabilities.parliamentaryConfidence
        ? 'Opposition can question ministers, demand debates and investigations, propose alternatives, challenge laws and — where the numbers allow — table a no-confidence motion.'
        : 'Autonomous opposition activity is not modelled under this non-competitive constitutional system.',
    record,
    parties: parties.map((party) => partySummary(world, country, party)).sort((a, b) => b.seats - a.seats || b.supportPct - a.supportPct),
    recentActions: actions,
    statements: state.statements.slice(0, 20),
    confidenceVotes: state.confidenceVotes.slice(-6).reverse(),
    lastConfidenceVote: state.confidenceVotes[state.confidenceVotes.length - 1] || null,
    supportActionsThisMonth: supportForGovernment,
    oppositionPressure: clamp(Math.round((100 - record.approval) * 0.45 + ((state.oppositionActions.slice(-6).length) * 5) + Math.max(0, 50 - record.performanceScore) * 0.35), 0, 100),
    source: 'Opposition monitoring derived from the existing government, approval, economy and legislative state'
  };
}

export function getParliamentaryVotes(world, countryId, limit = 30) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return [];
  const state = politicalCountryState(world, country.id);
  ensurePartyModels(country, country.government.lastSimulatedMonth);
  const votes = state.votes.slice(-Math.max(1, limit)).reverse();
  if (votes.length) return votes;
  if (country.government.parliament?.lastVote) return [country.government.parliament.lastVote];
  return [];
}

export function getParliamentOverview(world, countryId) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return null;
  const state = politicalCountryState(world, country.id);
  ensurePartyModels(country, country.government.lastSimulatedMonth);
  ensureBaselineCoalitionAgreement(country, country.government.lastSimulatedMonth);
  const capabilities = getPoliticalCapabilities(country);
  const info = getParliamentInfo(country);
  const votes = getParliamentaryVotes(world, country.id, 25);
  return {
    countryId: String(country.id),
    countryName: country.identity?.name || String(country.id),
    system: capabilities,
    parliament: info,
    composition: info.composition,
    coalitionSeats: info.coalitionSeats,
    oppositionSeats: info.oppositionSeats,
    majorityThreshold: info.majorityThreshold,
    hasMajority: info.hasMajority,
    votes,
    latestVote: votes[0] || null,
    recentLaws: (country.government.laws || []).slice(0, 15),
    voteCount: state.votes.length,
    lastVoteMonth: votes[0]?.month || null,
    legislativeNote: capabilities.presidential
      ? 'The legislature votes on bills as a separate branch. The president is not subject to parliamentary confidence.'
      : capabilities.semiPresidential
        ? 'The National Assembly votes on legislation and can hold the government accountable; the president has a separate direct mandate.'
        : capabilities.parliamentaryConfidence
          ? 'The government depends on parliamentary confidence and must negotiate or amend proposals without a reliable majority.'
          : 'The legislature functions within the non-competitive constitutional framework; multiparty opposition voting is not modelled.',
    source: info.source
  };
}

export function getCoalitionOverview(world, countryId) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return null;
  const state = politicalCountryState(world, country.id);
  ensurePartyModels(country, country.government.lastSimulatedMonth);
  const agreement = ensureBaselineCoalitionAgreement(country, country.government.lastSimulatedMonth);
  const capabilities = getPoliticalCapabilities(country);
  const info = getParliamentInfo(country);
  const options = getCoalitionOptions(country);
  const active = agreement && agreement.status === 'active' ? agreement : null;
  return {
    countryId: String(country.id),
    countryName: country.identity?.name || String(country.id),
    system: capabilities,
    coalitionModel: capabilities.coalitionModel,
    agreement: agreement || null,
    activeAgreement: active,
    negotiationStatus: active ? 'government-formed' : 'negotiation-possible',
    coalitionPartyIds: [...(country.government.coalitionPartyIds || [])],
    coalitionPartyNames: (country.government.coalitionPartyIds || []).map((id) => findParty(country, id)?.name || id),
    coalitionSeats: info.coalitionSeats,
    oppositionSeats: info.oppositionSeats,
    totalSeats: info.totalSeats,
    majorityThreshold: info.majorityThreshold,
    hasMajority: info.hasMajority,
    confidenceScore: active?.confidenceScore ?? agreement?.confidenceScore ?? 0,
    violations: active?.violations || agreement?.violations || [],
    disciplinePct: active?.disciplinePct || agreement?.disciplinePct || 0,
    options: options.slice(0, 12),
    negotiations: state.coalitionNegotiations.slice(-10).reverse(),
    cabinet: country.government.cabinet || null,
    constitutionalNote: capabilities.presidential
      ? 'In a presidential system the president forms the executive; coalition agreements coordinate legislative voting and carry no parliamentary confidence requirement.'
      : capabilities.semiPresidential
        ? 'The prime minister and government require parliamentary confidence; the directly elected president remains separate.'
        : capabilities.parliamentaryConfidence
          ? 'The governing coalition must command a parliamentary majority or sustain a minority government through negotiated support.'
          : 'One-party or monarchical systems do not conduct competitive coalition bargaining in this model.',
    source: agreement?.source || 'Coalition formation model'
  };
}

export function getPartyLeadershipOverview(world, countryId) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return null;
  const state = politicalCountryState(world, country.id);
  ensurePartyModels(country, country.government.lastSimulatedMonth);
  const capabilities = getPoliticalCapabilities(country);
  const parties = (country.government.parties || []).filter((party) => party.eligible !== false && !party.dissolved);
  const history = (country.government.history || []).filter((entry) => ['party-leadership-change', 'leadership-transition', 'cabinet-formed', 'party-split', 'party-merged'].includes(entry.type)).slice(-20).reverse();
  return {
    countryId: String(country.id),
    countryName: country.identity?.name || String(country.id),
    system: capabilities,
    headOfGovernment: country.government.headOfGovernment || null,
    headOfState: country.government.headOfState || null,
    leader: country.government.leader || null,
    leaderParty: country.government.leaderParty || null,
    parties: parties.map((party) => ({
      ...partySummary(world, country, party),
      leadership: party.leadership || null,
      internalFactions: party.internalFactions || [],
      unity: round2(party.unity || 0),
      leadershipStrength: round2(party.leadershipStrength || 0),
      objectives: party.objectives || null
    })).sort((a, b) => b.seats - a.seats || b.supportPct - a.supportPct),
    recentLeadershipEvents: history,
    partyChanges: state.partyChanges.slice(-15).reverse(),
    leadershipCrises: state.partyChanges.filter((change) => change.type === 'leadership-change' || change.type === 'party-split').slice(-8).reverse(),
    source: 'Party leadership records combined with existing head-of-state and head-of-government offices'
  };
}

export function getPoliticalMovements(world, countryId) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return null;
  const state = politicalCountryState(world, country.id);
  ensurePartyModels(country, country.government.lastSimulatedMonth);
  const parties = country.government.parties || [];
  const movements = [...state.movements];
  for (const party of parties) {
    if (party.source && /movement|player-registered|AI party split|AI political movement/i.test(party.source) && !movements.some((movement) => String(movement.partyId) === String(party.id))) {
      movements.push({
        id: `movement-party-${party.id}`, name: party.name, type: 'new-party-movement', partyId: party.id,
        founder: party.founder || party.leader, leader: party.leader, ideologyPosition: party.ideologyPosition,
        supportPct: party.supportPct, status: party.eligible === false ? 'inactive' : 'active',
        foundedMonth: party.foundedMonth || null, reason: party.foundingReason || party.source, source: party.source, modeled: true
      });
    }
  }
  for (const alliance of state.alliances) {
    if (alliance.status !== 'active') continue;
    if (!movements.some((movement) => movement.allianceId === alliance.id)) {
      movements.push({
        id: `movement-${alliance.id}`, name: alliance.name, type: 'electoral-alliance', allianceId: alliance.id,
        partyIds: alliance.partyIds, partyNames: alliance.partyNames, leader: alliance.partyNames?.[0] || null,
        supportPct: alliance.combinedSupportPct, status: 'active', foundedMonth: alliance.month,
        reason: alliance.purpose, source: alliance.source, modeled: true
      });
    }
  }
  return {
    countryId: String(country.id),
    countryName: country.identity?.name || String(country.id),
    movements: movements.sort((a, b) => String(b.foundedMonth || '').localeCompare(String(a.foundedMonth || '')) || String(a.name).localeCompare(String(b.name))),
    alliances: state.alliances.slice(-10).reverse(),
    partyChanges: state.partyChanges.slice(-15).reverse(),
    recentStatements: state.statements.slice(0, 15),
    campaignEvents: state.campaignEvents.slice(0, 15),
    source: 'Political movements, new parties, splits, factions and electoral alliances tracked by the simulation'
  };
}

export function getGovernmentApprovalOverview(world, countryId) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  if (!country) return null;
  const state = politicalCountryState(world, country.id);
  ensurePartyModels(country, country.government.lastSimulatedMonth);
  ensureBaselineCoalitionAgreement(country, country.government.lastSimulatedMonth);
  const capabilities = getPoliticalCapabilities(country);
  const record = assessGovernmentRecord(country);
  const history = state.approvalHistory.slice(-24);
  const first = history[0];
  const latest = history[history.length - 1];
  const earlier = history[Math.max(0, history.length - 4)];
  const trend = first && latest && earlier ? latest.approval - earlier.approval : 0;
  const approval = round2(Number.isFinite(country.government.approval) ? country.government.approval : 50);
  const stability = round2(Number.isFinite(country.government.stability) ? country.government.stability : 50);
  return {
    countryId: String(country.id),
    countryName: country.identity?.name || String(country.id),
    approval,
    stability,
    approvalLabel: approval >= 60 ? 'Strong' : approval >= 48 ? 'Moderate' : approval >= 35 ? 'Weak' : 'Critical',
    stabilityLabel: stability >= 65 ? 'Stable' : stability >= 48 ? 'Mixed' : 'Fragile',
    trend: round2(trend),
    approvalHistory: history,
    record,
    drivers: [
      { label: 'GDP growth', value: `${record.indicators.growth}%`, direction: record.indicators.growth >= 2 ? 'positive' : record.indicators.growth >= 0 ? 'neutral' : 'negative' },
      { label: 'Inflation', value: `${record.indicators.inflation}%`, direction: record.indicators.inflation <= 4 ? 'positive' : record.indicators.inflation <= 8 ? 'neutral' : 'negative' },
      { label: 'Unemployment', value: `${record.indicators.unemployment}%`, direction: record.indicators.unemployment <= 5 ? 'positive' : record.indicators.unemployment <= 9 ? 'neutral' : 'negative' },
      { label: 'Public debt', value: `${record.indicators.debtSharePct}% of GDP`, direction: record.indicators.debtSharePct <= 60 ? 'positive' : record.indicators.debtSharePct <= 90 ? 'neutral' : 'negative' },
      { label: 'Integrity', value: `${record.indicators.integrity}/100`, direction: record.indicators.integrity >= 55 ? 'positive' : record.indicators.integrity >= 45 ? 'neutral' : 'negative' }
    ],
    governmentRecord: record,
    recentOppositionActions: state.oppositionActions.slice(-12).reverse(),
    recentVotes: state.votes.slice(-6).reverse().map((vote) => ({ id: vote.id, title: vote.title, month: vote.month, passed: vote.passed, supportPct: vote.supportPct, yesSeats: vote.yesSeats, noSeats: vote.noSeats, totalSeats: vote.totalSeats })),
    coalitionSupport: (country.government.parties || []).filter((party) => (country.government.coalitionPartyIds || []).map(String).includes(String(party.id))).reduce((sum, party) => sum + (Number(party.supportPct) || 0), 0),
    capabilities,
    source: 'Derived from existing approval, stability, economic, legislative and opposition state'
  };
}

export function setPlayerControlledParty(world, countryId, partyId) {
  const country = world?.countries?.[String(countryId)] || world?.countries?.[countryId] || null;
  const party = findParty(country, partyId);
  if (!country || !party) return { ok: false, reason: 'Party or country not found.' };
  if (party.dissolved || party.eligible === false) return { ok: false, reason: 'Dissolved or inactive parties cannot be selected as your party.' };
  const ownRegistered = (country.government.parties || []).find((entry) => entry.source === 'Player-registered party' && String(entry.id) !== String(party.id));
  if (ownRegistered) {
    return { ok: false, reason: `You already have your own party (${ownRegistered.name}). Only one player party is allowed; AI manages all other party registration.` };
  }
  for (const entry of country.government.parties || []) entry.playerControlled = String(entry.id) === String(party.id);
  const state = politicalCountryState(world, country.id);
  state.partyChanges.push({ month: country.government.lastSimulatedMonth, type: 'player-control', partyId: party.id, partyName: party.name });
  capList(state.partyChanges, 30);
  return { ok: true, party };
}
