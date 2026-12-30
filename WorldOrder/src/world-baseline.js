import { LEADER_DATA, COUNTRY_META_2026, BASELINE_META } from './world-baseline-data.js?v=2';
import { PARTY_DATABASE, PARTY_DATABASE_META } from './political-parties-data.js?v=1';
import { COUNTRY_STATS_2026, WORLD_BANK_META } from './world-baseline-stats.js?v=2';
import {
  NUMERIC_ISO3, clamp, hash32, seeded, addMonths, monthIndex, parseMonth, countryName
} from './statecraft-utils.js?v=2';
import {
  ORG_SEEDS, CURRENCY_BY_ISO3, ISO3_TO_CENTRAL_BANK, CENTRAL_BANK_BY_ID
} from './statecraft-data.js?v=1';

export const WORLD_BASELINE_VERSION = '2026.1';
export const BASELINE_AS_OF = BASELINE_META.asOf;
export const RELATIONSHIP_DIMENSIONS = Object.freeze(['political', 'economic', 'security', 'publicPosition', 'treatyCommitments']);
export const DIMENSION_LABELS = Object.freeze({
  political: 'Political relations',
  economic: 'Economic relations',
  security: 'Security cooperation',
  publicPosition: 'Public diplomatic position',
  treatyCommitments: 'Treaty commitments'
});

/* ------------------------------------------------------------------ */
/* Constitutional / electoral system classification                    */
/* ------------------------------------------------------------------ */

const list = (text) => new Set(text.trim().split(/\s+/));

const PRESIDENTIAL = list(`
  USA MEX BRA ARG CHL COL PER ECU BOL PRY URY VEN CRI DOM GTM HND SLV NIC PAN
  PHL IDN KOR TWN NGA KEN TZA UGA RWA BDI ZMB ZWE MWI GHA SEN CIV BEN TGO SLE LBR GMB
  AGO MOZ COD COG GAB CMR TCD CAF DJI GNQ ERI SYC COM MDG MRT SDN EGY SYR YEM DZA TUN TUR
  AZE KAZ UZB TKM TJK KGZ MNG BLR CYP SSD
`);

const SEMI_PRESIDENTIAL = list(`
  FRA RUS UKR ROU PRT POL BGR MNG LKA TWN MDA TLS HTI GNB
`);

const PARLIAMENTARY = list(`
  GBR DEU ITA ESP NLD BEL LUX DNK NOR SWE FIN ISL IRL AUT CHE CZE SVK HUN SVN EST LVA LTU
  HRV SRB MNE MKD ALB XKX BIH GRC MLT SMR IND PAK BGD NPL SGP ISR LBN IRQ
  ZAF BWA LSO MUS NAM ETH SOM ARM GEO GUY
  CAN AUS NZL PNG FJI WSM VUT TUV NRU SLB ATG BHS BRB BLZ DMA GRD KNA LCA VCT TTO JAM SUR
`);

const CONSTITUTIONAL_MONARCHY = list(`
  GBR DNK NOR SWE ESP NLD BEL LUX AND MCO LIE JPN MYS KHM BTN THA JOR MAR LSO
  CAN AUS NZL PNG FJI WSM VUT TUV NRU SLB ATG BHS BRB BLZ DMA GRD KNA LCA VCT
`);

const ABSOLUTE_MONARCHY = list(`SAU ARE QAT KWT BHR OMN SWZ`);
const ONE_PARTY = list(`CHN PRK VNM LAO CUB ERI`);
const THEOCRATIC = list(`IRN VAT AFG`);
const TRANSITIONAL = list(`SYR LBY SDN SSD HTI YEM MMR MLI NER BFA GAB TCD`);

export const SYSTEM_DEFINITIONS = Object.freeze({
  presidential: { label: 'Presidential republic', headOfState: 'President', headOfGovernment: 'President', competitive: true, electionType: 'presidential', termYears: 5 },
  'semi-presidential': { label: 'Semi-presidential republic', headOfState: 'President', headOfGovernment: 'Prime Minister', competitive: true, electionType: 'presidential', termYears: 5 },
  parliamentary: { label: 'Parliamentary republic', headOfState: 'President', headOfGovernment: 'Prime Minister', competitive: true, electionType: 'parliamentary', termYears: 4 },
  'constitutional-monarchy': { label: 'Constitutional monarchy', headOfState: 'Monarch', headOfGovernment: 'Prime Minister', competitive: true, electionType: 'parliamentary', termYears: 4 },
  'absolute-monarchy': { label: 'Absolute monarchy', headOfState: 'Monarch', headOfGovernment: 'Monarch', competitive: false, electionType: 'none', termYears: null },
  'one-party': { label: 'One-party state', headOfState: 'President', headOfGovernment: 'Premier', competitive: false, electionType: 'none', termYears: 5 },
  theocratic: { label: 'Theocratic republic', headOfState: 'Supreme Leader', headOfGovernment: 'President', competitive: false, electionType: 'none', termYears: 4 },
  transitional: { label: 'Transitional / interim government', headOfState: 'Head of State', headOfGovernment: 'Head of Government', competitive: false, electionType: 'constituent', termYears: null }
});

export function classifyPoliticalSystem(iso3) {
  const iso = String(iso3 || '').toUpperCase();
  if (PRESIDENTIAL.has(iso)) return 'presidential';
  if (SEMI_PRESIDENTIAL.has(iso)) return 'semi-presidential';
  if (CONSTITUTIONAL_MONARCHY.has(iso)) return 'constitutional-monarchy';
  if (ABSOLUTE_MONARCHY.has(iso)) return 'absolute-monarchy';
  if (ONE_PARTY.has(iso)) return 'one-party';
  if (THEOCRATIC.has(iso)) return 'theocratic';
  if (TRANSITIONAL.has(iso)) return 'transitional';
  if (PARLIAMENTARY.has(iso)) return 'parliamentary';
  return 'parliamentary';
}

const OFFICE_TITLES = Object.freeze({
  GBR: { hos: 'King' }, JPN: { hos: 'Emperor' }, SAU: { hos: 'King' }, MAR: { hos: 'King' }, JOR: { hos: 'King' },
  KWT: { hos: 'Emir' }, QAT: { hos: 'Emir' }, BHR: { hos: 'King' }, OMN: { hos: 'Sultan' }, ARE: { hos: 'President' },
  MYS: { hos: 'Yang di-Pertuan Agong' }, KHM: { hos: 'King' }, THA: { hos: 'King' }, BTN: { hos: 'Druk Gyalpo' },
  SWZ: { hos: 'King', hog: 'Prime Minister' }, LSO: { hos: 'King' }, BEL: { hos: 'King' }, NLD: { hos: 'King' },
  DNK: { hos: 'King' }, NOR: { hos: 'King' }, SWE: { hos: 'King' }, ESP: { hos: 'King' }, LUX: { hos: 'Grand Duke' },
  MCO: { hos: 'Prince' }, LIE: { hos: 'Prince' }, AND: { hos: 'Co-Prince' }, VAT: { hos: 'Pope', hog: 'President of the Governorate' },
  CHN: { hos: 'President', hog: 'Premier' }, PRK: { hos: 'Supreme Leader', hog: 'Premier' }, VN: { hos: 'General Secretary', hog: 'Prime Minister' },
  LAO: { hos: 'General Secretary', hog: 'Prime Minister' }, CUB: { hos: 'President', hog: 'Prime Minister' },
  IRN: { hos: 'Supreme Leader', hog: 'President' }, AFG: { hos: 'Supreme Leader', hog: 'Prime Minister' },
  RUS: { hos: 'President', hog: 'Prime Minister' }, FRA: { hos: 'President', hog: 'Prime Minister' },
  UKR: { hog: 'Prime Minister' }, DEU: { hos: 'Federal President', hog: 'Chancellor' }, CHE: { hos: 'President of the Confederation', hog: 'President of the Confederation' },
  ISR: { hog: 'Prime Minister' }, IND: { hog: 'Prime Minister' }, PAK: { hog: 'Prime Minister' },
  CAN: { hos: 'King', hog: 'Prime Minister' }, AUS: { hos: 'King', hog: 'Prime Minister' }, NZL: { hos: 'King', hog: 'Prime Minister' },
  ZAF: { hos: 'President', hog: 'President' }, ETH: { hos: 'President', hog: 'Prime Minister' },
  VAT: { hos: 'Pope', hog: 'President of the Governorate' }, SMR: { hos: 'Captain Regent', hog: 'Secretary of State' }
});

const CUSTOM_LEADERS = Object.freeze({
  MEX: { hos: { name: 'Claudia Sheinbaum', since: '2024-10-01', parties: ['Morena'] }, hog: { name: 'Claudia Sheinbaum', since: '2024-10-01', parties: ['Morena'] }, confidence: 'medium' },
  ITA: { hog: { name: 'Giorgia Meloni', since: '2022-10-22', parties: ['Brothers of Italy'] }, confidence: 'high' },
  MAR: { hos: { name: 'Mohammed VI', since: '1999-07-23', parties: [] }, hog: { name: 'Aziz Akhannouch', since: '2021-10-07', parties: ['National Rally of Independents'] }, confidence: 'medium' },
  VEN: { hos: { name: 'Nicolás Maduro', since: '2013-04-19', parties: ['United Socialist Party of Venezuela'] }, hog: { name: 'Nicolás Maduro', since: '2013-04-19', parties: ['United Socialist Party of Venezuela'] }, confidence: 'low', note: 'Contested 2024 presidential result; opposition disputes incumbency.' },
  SRB: { hos: { name: 'Aleksandar Vučić', since: '2017-05-31', parties: ['Serbian Progressive Party'] }, confidence: 'medium' },
  GNB: { hos: { name: 'Umaro Sissoco Embaló', since: '2020-02-27', parties: ['Madem G15'] }, confidence: 'medium' },
  TCD: { hos: { name: 'Mahamat Déby', since: '2021-04-20', parties: ['Patriotic Salvation Movement'] }, hog: { name: 'Allamaye Halina', since: '2024-05-23', parties: [] }, confidence: 'medium' },
  SYR: { hog: { name: 'Mohammed al-Bashir', since: '2024-12-10', parties: [] }, confidence: 'medium', note: 'Transitional administration following the December 2024 leadership change.' },
  PSE: { hog: { name: 'Mohammad Mustafa', since: '2024-03-31', parties: ['Fatah'] }, confidence: 'high' },
  COD: { hog: { name: 'Judith Suminwa', since: '2024-06-12', parties: ['Union for Democracy and Social Progress'] }, confidence: 'high' },
  KWT: { hog: { name: 'Ahmad Al-Abdullah Al-Sabah', since: '2024-05-15', parties: [] }, confidence: 'high' },
  BWA: { hog: { name: 'Duma Boko', since: '2024-11-01', parties: ['Umbrella for Democratic Change'] } },
  CHL: { hog: { name: 'Gabriel Boric', since: '2022-03-11', parties: ['Broad Front'] } },
  PER: { hog: { name: 'José Jerí', since: '2025-10-10', parties: ['Alliance for Progress', 'We Are Peru Democratic Party'] } },
  TWN: { confidence: 'medium' },
  XKX: { hos: { name: 'Vjosa Osmani', since: '2021-04-04', parties: ['Vetëvendosje'] }, hog: { name: 'Albin Kurti', since: '2021-03-22', parties: ['Vetëvendosje'] }, confidence: 'medium' }
});

const PARTY_ALIASES = Object.freeze({
  'Republican Party': 'Republican Party', 'Democratic Party': 'Democratic Party',
  'Labour Party': 'Labour Party', 'Conservative Party': 'Conservative Party',
  'Labour Party (UK)': 'Labour Party', 'Renaissance': 'Renaissance', 'The Republicans': 'The Republicans',
  'Socialist Party': 'Socialist Party', 'Christian Democratic Union': 'CDU', 'Social Democratic Party of Germany': 'SPD',
  'Christian Social Union in Bavaria': 'CSU', 'Brothers of Italy': 'Brothers of Italy', 'Five Star Movement': 'Five Star Movement',
  'Democratic Party (Italy)': 'Democratic Party', 'United Russia': 'United Russia', 'Communist Party of the Russian Federation': 'Communist Party',
  'Chinese Communist Party': 'Chinese Communist Party', 'Bharatiya Janata Party': 'Bharatiya Janata Party', 'Indian National Congress': 'Indian National Congress',
  'Liberal Democratic Party': 'Liberal Democratic Party', 'Constitutional Democratic Party of Japan': 'Constitutional Democratic Party',
  'Workers\' Party': 'Workers\' Party', 'Liberal Party of Canada': 'Liberal Party of Canada', 'Conservative Party of Canada': 'Conservative Party of Canada',
  'Australian Labor Party': 'Australian Labor Party', 'Liberal Party of Australia': 'Liberal Party of Australia',
  'Justice and Development Party': 'Justice and Development Party', 'African National Congress': 'African National Congress',
  'Democratic Party of Korea': 'Democratic Party of Korea', 'People Power Party': 'People Power Party', 'Likud': 'Likud',
  'Yesh Atid': 'Yesh Atid', 'Democratic Progressive Party': 'Democratic Progressive Party', 'Kuomintang': 'Kuomintang',
  'Morena': 'Morena', 'National Action Party': 'National Action Party', 'Civic Coalition': 'Civic Coalition', 'Law and Justice': 'Law and Justice',
  'Alliance \'90/The Greens': 'Greens', 'Alternative for Germany': 'AfD', 'Die Linke': 'Die Linke',
  'Free Democratic Party': 'FDP', 'Christian Social Union in Bavaria': 'CSU'
});

/* ------------------------------------------------------------------ */
/* Documented election schedule anchors (last / next known contests)    */
/* ------------------------------------------------------------------ */

const ELECTION_ANCHORS = Object.freeze({
  USA: [
    { type: 'presidential', lastDate: '2024-11-05', nextDate: '2028-11-07', termYears: 4, office: 'President', method: 'electoral-college' },
    { type: 'legislative', lastDate: '2024-11-05', nextDate: '2026-11-03', termYears: 2, office: 'Congress', method: 'single-member-districts' }
  ],
  GBR: [{ type: 'legislative', lastDate: '2024-07-04', nextDate: '2029-07-04', termYears: 5, office: 'House of Commons', method: 'first-past-the-post' }],
  FRA: [
    { type: 'presidential', lastDate: '2022-04-24', nextDate: '2027-04-11', termYears: 5, office: 'President', method: 'two-round' },
    { type: 'legislative', lastDate: '2024-06-30', nextDate: '2029-06-30', termYears: 5, office: 'National Assembly', method: 'two-round' }
  ],
  DEU: [{ type: 'legislative', lastDate: '2025-02-23', nextDate: '2029-02-25', termYears: 4, office: 'Bundestag', method: 'mixed-member-proportional' }],
  RUS: [
    { type: 'presidential', lastDate: '2024-03-17', nextDate: '2030-03-17', termYears: 6, office: 'President', method: 'two-round' },
    { type: 'legislative', lastDate: '2021-09-19', nextDate: '2026-09-20', termYears: 5, office: 'State Duma', method: 'mixed' }
  ],
  CHN: [{ type: 'legislative', lastDate: '2023-03-05', nextDate: '2028-03-05', termYears: 5, office: 'National People\'s Congress', method: 'appointed-electoral', competitive: false }],
  IND: [{ type: 'legislative', lastDate: '2024-04-19', nextDate: '2029-04-19', termYears: 5, office: 'Lok Sabha', method: 'first-past-the-post' }],
  JPN: [{ type: 'legislative', lastDate: '2024-10-27', nextDate: '2028-10-27', termYears: 4, office: 'House of Representatives', method: 'mixed-member-proportional' }],
  BRA: [
    { type: 'presidential', lastDate: '2022-10-02', nextDate: '2026-10-04', termYears: 4, office: 'President', method: 'two-round' },
    { type: 'legislative', lastDate: '2022-10-02', nextDate: '2026-10-04', termYears: 4, office: 'National Congress', method: 'open-list-proportional' }
  ],
  ZAF: [{ type: 'legislative', lastDate: '2024-05-29', nextDate: '2029-05-29', termYears: 5, office: 'National Assembly', method: 'party-list-proportional' }],
  TUR: [{ type: 'presidential', lastDate: '2023-05-28', nextDate: '2028-05-14', termYears: 5, office: 'President', method: 'two-round' }],
  ISR: [{ type: 'legislative', lastDate: '2022-11-01', nextDate: '2026-10-27', termYears: 4, office: 'Knesset', method: 'party-list-proportional' }],
  IRN: [
    { type: 'presidential', lastDate: '2024-07-05', nextDate: '2028-06-16', termYears: 4, office: 'President', method: 'two-round', restricted: true },
    { type: 'legislative', lastDate: '2024-03-01', nextDate: '2028-03-01', termYears: 4, office: 'Islamic Consultative Assembly', method: 'majority', restricted: true }
  ],
  KOR: [
    { type: 'presidential', lastDate: '2025-06-03', nextDate: '2030-06-03', termYears: 5, office: 'President', method: 'plurality' },
    { type: 'legislative', lastDate: '2024-04-10', nextDate: '2028-04-12', termYears: 4, office: 'National Assembly', method: 'mixed-member-proportional' }
  ],
  ITA: [{ type: 'legislative', lastDate: '2022-09-25', nextDate: '2027-09-26', termYears: 5, office: 'Parliament', method: 'mixed' }],
  ESP: [{ type: 'legislative', lastDate: '2023-07-23', nextDate: '2027-07-23', termYears: 4, office: 'Cortes Generales', method: 'proportional' }],
  CAN: [{ type: 'legislative', lastDate: '2025-04-28', nextDate: '2029-04-28', termYears: 4, office: 'House of Commons', method: 'first-past-the-post' }],
  AUS: [{ type: 'legislative', lastDate: '2025-05-03', nextDate: '2028-05-03', termYears: 3, office: 'House of Representatives', method: 'ranked-choice' }],
  POL: [
    { type: 'presidential', lastDate: '2025-06-01', nextDate: '2030-06-01', termYears: 5, office: 'President', method: 'two-round' },
    { type: 'legislative', lastDate: '2023-10-15', nextDate: '2027-10-15', termYears: 4, office: 'Sejm', method: 'proportional' }
  ],
  UKR: [{ type: 'presidential', lastDate: '2019-04-21', nextDate: null, termYears: 5, office: 'President', status: 'postponed', postponementReason: 'Martial law; elections suspended during wartime', method: 'two-round' }],
  MEX: [{ type: 'presidential', lastDate: '2024-06-02', nextDate: '2030-06-02', termYears: 6, office: 'President', method: 'plurality' }],
  IDN: [
    { type: 'presidential', lastDate: '2024-02-14', nextDate: '2029-02-14', termYears: 5, office: 'President', method: 'two-round' },
    { type: 'legislative', lastDate: '2024-02-14', nextDate: '2029-02-14', termYears: 5, office: 'People\'s Representative Council', method: 'open-list-proportional' }
  ],
  ARG: [{ type: 'presidential', lastDate: '2023-10-22', nextDate: '2027-10-31', termYears: 4, office: 'President', method: 'two-round' }],
  NGA: [{ type: 'presidential', lastDate: '2023-02-25', nextDate: '2027-02-20', termYears: 4, office: 'President', method: 'plurality' }],
  EGY: [{ type: 'presidential', lastDate: '2023-12-10', nextDate: '2030-12-10', termYears: 6, office: 'President', method: 'two-round', restricted: true }],
  SAU: [{ type: 'none', lastDate: null, nextDate: null, termYears: null, office: 'Consultative Assembly', method: 'appointed', competitive: false }],
  EU_COUNCIL: []
});

/* ------------------------------------------------------------------ */
/* Baseline lookup helpers                                              */
/* ------------------------------------------------------------------ */

export function iso3ForCountry(country) {
  if (!country) return '';
  const direct = country.identity?.iso3;
  if (direct) return String(direct).toUpperCase();
  const numeric = String(country.id ?? '').padStart(3, '0');
  if (NUMERIC_ISO3[numeric]) return NUMERIC_ISO3[numeric];
  const name = String(country.identity?.name || country.name || '').trim().toLowerCase();
  for (const [iso, rec] of Object.entries(LEADER_DATA)) {
    if (String(rec.country || '').trim().toLowerCase() === name) return iso;
  }
  return '';
}

function cleanParties(parties) {
  const out = [];
  for (const raw of parties || []) {
    const name = String(raw || '').trim();
    if (!name || /^independent politician$/i.test(name) || /^military dictatorship$/i.test(name)) continue;
    const alias = PARTY_ALIASES[name] || name;
    if (!out.includes(alias)) out.push(alias);
  }
  return out;
}

function chooseGoverningParty(hog, hos) {
  const hogParties = cleanParties(hog?.parties);
  if (hogParties.length) return hogParties[0];
  const hosParties = cleanParties(hos?.parties);
  if (hosParties.length) return hosParties[0];
  return null;
}

function partyId(iso, name) {
  const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  return `${String(iso).toLowerCase()}-${slug || 'party'}`;
}

function leaderRecord(iso, raw, office, title, fallbackName = null) {
  if (!raw && !fallbackName) return null;
  return {
    name: raw?.name || fallbackName,
    title,
    office,
    since: raw?.since || null,
    party: cleanParties(raw?.parties)[0] || null,
    parties: cleanParties(raw?.parties),
    source: raw?.name ? 'Wikidata officeholder statements (snapshot 2026-01-01)' : 'Estimated/curated 2026 baseline',
    confidence: raw?.name ? 'medium' : 'low'
  };
}

function titlesFor(iso, system) {
  const def = SYSTEM_DEFINITIONS[system] || SYSTEM_DEFINITIONS.parliamentary;
  const override = OFFICE_TITLES[iso] || {};
  return {
    hos: override.hos || def.headOfState,
    hog: override.hog || (system === 'presidential' || system === 'one-party' ? def.headOfGovernment : def.headOfGovernment)
  };
}

function derivedElectionSchedule(iso, system, leaders, anchorList) {
  const def = SYSTEM_DEFINITIONS[system];
  if (Array.isArray(anchorList) && anchorList.length) {
    return anchorList.map((item) => ({
      type: item.type,
      office: item.office || (item.type === 'presidential' ? 'President' : 'Parliament'),
      lastDate: item.lastDate || null,
      nextDate: item.nextDate || null,
      termYears: item.termYears ?? def.termYears,
      method: item.method || (system === 'presidential' ? 'plurality' : 'parliamentary'),
      competitive: item.competitive ?? (def.competitive && !item.restricted),
      status: item.status || (item.nextDate ? 'scheduled' : 'not-scheduled'),
      postponementReason: item.postponementReason || null,
      confidence: 'high',
      source: 'Curated 2026 constitutional/electoral calendar'
    }));
  }
  if (!def.competitive) {
    return [{
      type: def.electionType === 'none' ? 'none' : def.electionType,
      office: system === 'absolute-monarchy' ? 'Throne / succession' : 'Legislature',
      lastDate: null,
      nextDate: null,
      termYears: def.termYears,
      method: system === 'absolute-monarchy' ? 'hereditary-succession' : 'controlled-or-appointed',
      competitive: false,
      status: 'not-scheduled',
      confidence: 'medium',
      source: 'Constitutional system classification'
    }];
  }
  const hog = leaders.headOfGovernment || leaders.headOfState;
  const hos = leaders.headOfState || leaders.headOfGovernment;
  const since = hog?.since || hos?.since || null;
  const term = def.termYears || 4;
  const legislativeTerm = system === 'presidential' ? 4 : term;
  const legislativeSince = system === 'parliamentary' || system === 'constitutional-monarchy'
    ? since
    : (hos?.since || since);
  const addTerm = (start, years) => {
    if (!start) return null;
    const [y, m, d] = String(start).split('-').map(Number);
    if (!y) return null;
    return new Date(Date.UTC(y + years, (m || 1) - 1, d || 1)).toISOString().slice(0, 10);
  };
  const cycle = (start, years) => {
    if (!start || !years) return { lastDate: start || null, nextDate: null };
    let next = addTerm(start, years);
    let last = start;
    for (let guard = 0; guard < 40 && next && next <= BASELINE_AS_OF; guard += 1) {
      last = next;
      next = addTerm(next, years);
    }
    return { lastDate: last, nextDate: next };
  };
  const legislativeCycle = cycle(legislativeSince, legislativeTerm);
  const elections = [{
    type: 'legislative',
    office: system === 'presidential' ? 'Legislature' : 'Parliament',
    lastDate: legislativeCycle.lastDate,
    nextDate: legislativeCycle.nextDate,
    termYears: legislativeTerm,
    method: system === 'presidential' ? 'modeled-single-member' : 'modeled-proportional',
    competitive: true,
    status: legislativeCycle.nextDate ? 'scheduled' : 'estimated',
    confidence: 'low',
    source: 'Derived from constitutional term length and officeholder start date'
  }];
  if (system === 'presidential' || system === 'semi-presidential') {
    const presidentialCycle = cycle(hos?.since || since, term);
    elections.unshift({
      type: 'presidential',
      office: 'President',
      lastDate: presidentialCycle.lastDate,
      nextDate: presidentialCycle.nextDate,
      termYears: term,
      method: term >= 5 ? 'two-round' : 'plurality',
      competitive: true,
      status: 'estimated',
      confidence: 'low',
      source: 'Derived from constitutional term length and officeholder start date'
    });
  }
  return elections;
}

const CURATED_ELECTION_FIXES = Object.freeze({
  UKR: true
});

const STATS_META = Object.freeze({
  source: WORLD_BANK_META.source,
  retrieved: WORLD_BANK_META.retrieved,
  confidence: WORLD_BANK_META.confidence,
  note: 'Offline World Bank WDI snapshot; each value carries its observation year. Missing values are left empty rather than estimated.'
});

export function statsBaseline(iso3) {
  const iso = String(iso3 || '').toUpperCase();
  const raw = COUNTRY_STATS_2026[iso] || null;
  if (!raw) return { fields: {}, meta: null, ...STATS_META };
  return { fields: { ...raw.fields }, meta: raw.meta ? { ...raw.meta } : null, ...STATS_META };
}

const STATS_FIELD_MAP = Object.freeze({
  population: ['population', 'population', 'total'], populationGrowth: ['population', 'growthBaseline', 'growth'],
  birthRate: ['population', 'birthRatePer1000'], deathRate: ['population', 'deathRatePer1000'],
  netMigration: ['population', 'netMigrationAnnual'], urbanShare: ['population', 'urbanization'],
  lifeExpectancy: ['population', 'lifeExpectancy'], laborForce: ['population', 'workforceBaseline', 'workforce'],
  gdp: ['economy', 'gdp'], gdpPerCapita: ['economy', 'gdpPerCapita'], gdpGrowth: ['economy', 'growthBaseline', 'growth'],
  inflation: ['economy', 'inflationBaseline', 'inflation'], unemployment: ['economy', 'unemployment'],
  naturalResourceRents: ['economy', 'naturalResourceRentsPct'],
  taxRevenueShare: ['economy.fiscal', 'taxRevenueSharePct'], expenditureShare: ['economy.fiscal', 'expenditureSharePct'],
  publicDebtShare: ['economy.fiscal', 'publicDebtSharePct'],
  merchandiseExports: ['trade', 'merchandiseExports'], merchandiseImports: ['trade', 'merchandiseImports']
});

function applyStatsToCountry(country, iso) {
  const stats = statsBaseline(iso);
  const fields = stats.fields || {};
  if (!country || !Object.keys(fields).length) return;
  if (country.identity && stats.meta) {
    country.identity.iso2 ||= stats.meta.iso2 || null;
    country.identity.region ||= stats.meta.region || null;
    country.identity.incomeLevel ||= stats.meta.income || null;
    country.identity.capital ||= stats.meta.capital || null;
  }
  const provenance = {};
  const setIfEmpty = (target, key, value) => { if (target[key] == null) target[key] = value; };
  for (const [field, [value, year]] of Object.entries(fields)) {
    if (!Number.isFinite(value)) continue;
    const [scope, primary, alias] = STATS_FIELD_MAP[field] || [];
    if (scope) {
      const target = scope.includes('.') ? country[scope.split('.')[0]]?.[scope.split('.')[1]] : country[scope];
      if (target) {
        setIfEmpty(target, primary, value);
        if (alias) setIfEmpty(target, alias, value);
      }
    }
    if (field === 'population') { if (country.population.year == null) country.population.year = year; }
    if (field === 'gdp') { if (country.economy.gdpYear == null) country.economy.gdpYear = year; }
    if (field === 'gdpPerCapita') { if (country.economy.gdpPerCapitaYear == null) country.economy.gdpPerCapitaYear = year; }
    if (field === 'gdpGrowth') { if (country.economy.growthYear == null) country.economy.growthYear = year; }
    if (field === 'inflation') { if (country.economy.inflationYear == null) country.economy.inflationYear = year; }
    if (field === 'unemployment') { if (country.economy.unemploymentYear == null) country.economy.unemploymentYear = year; }
    if (field === 'populationGrowth') { if (country.population.growthYear == null) country.population.growthYear = year; }
    if (field === 'birthRate') { if (country.population.birthRateYear == null) country.population.birthRateYear = year; }
    if (field === 'deathRate') { if (country.population.deathRateYear == null) country.population.deathRateYear = year; }
    if (field === 'netMigration') { if (country.population.netMigrationYear == null) country.population.netMigrationYear = year; }
    if (field === 'urbanShare') { if (country.population.urbanizationYear == null) country.population.urbanizationYear = year; }
    if (field === 'lifeExpectancy') { if (country.population.lifeExpectancyYear == null) country.population.lifeExpectancyYear = year; }
    if (field === 'laborForce') { if (country.population.workforceYear == null) country.population.workforceYear = year; }
    if (field === 'naturalResourceRents') { if (country.economy.naturalResourceRentsYear == null) country.economy.naturalResourceRentsYear = year; }
    if (field === 'merchandiseExports') { if (country.trade.exportsYear == null) country.trade.exportsYear = year; }
    if (field === 'merchandiseImports') { if (country.trade.importsYear == null) country.trade.importsYear = year; }
    if (field === 'taxRevenueShare') { if (country.economy.fiscal.taxRevenueYear == null) country.economy.fiscal.taxRevenueYear = year; }
    if (field === 'expenditureShare') { if (country.economy.fiscal.expenditureYear == null) country.economy.fiscal.expenditureYear = year; }
    if (field === 'publicDebtShare') { if (country.economy.fiscal.publicDebtYear == null) country.economy.fiscal.publicDebtYear = year; }
    provenance[field] = { source: stats.source, retrieved: stats.retrieved, observationYear: year, confidence: stats.confidence };
  }
  const age = {};
  for (const [field, key] of [['childrenShare', 'childrenPct'], ['workingAgeShare', 'workingAgePct'], ['olderShare', 'olderPct']]) {
    if (fields[field]) age[key] = fields[field][0];
  }
  if (Object.keys(age).length === 3) {
    age.year = fields.workingAgeShare?.[1] || null;
    country.population.baselineAgeDistribution ||= { ...age };
    if (!country.population.ageDistribution) country.population.ageDistribution = { ...age };
  }
  if (country.population.workingAgeBaseline == null && Number.isFinite(country.population.total) && Number.isFinite(country.population.baselineAgeDistribution?.workingAgePct)) {
    country.population.workingAgeBaseline = country.population.total * country.population.baselineAgeDistribution.workingAgePct / 100;
  }
  if (country.economy.fiscal.treasuryStock == null && Number.isFinite(country.economy.gdp) && country.economy.gdp > 0) country.economy.fiscal.treasuryStock = country.economy.gdp * 0.02;
  if (country.trade.gdpAnchor == null && Number.isFinite(country.economy.gdp)) country.trade.gdpAnchor = country.economy.gdp;
  country.statisticsBaseline = { source: stats.source, retrieved: stats.retrieved, confidence: stats.confidence, asOf: BASELINE_AS_OF, fields: provenance };
}

export function getCountryBaseline(iso3) {
  const iso = String(iso3 || '').toUpperCase();
  const raw = LEADER_DATA[iso] || null;
  const meta = COUNTRY_META_2026[iso] || {};
  const custom = CUSTOM_LEADERS[iso] || null;
  const system = classifyPoliticalSystem(iso);
  const def = SYSTEM_DEFINITIONS[system];
  const titles = titlesFor(iso, system);

  const rawHos = custom?.hos || raw?.hos || null;
  const rawHog = custom?.hog || raw?.hog || null;

  let hos = leaderRecord(iso, rawHos, 'head-of-state', titles.hos);
  let hog = leaderRecord(iso, rawHog, 'head-of-government', titles.hog);

  if (!hos && hog && (system === 'presidential' || system === 'absolute-monarchy' || system === 'transitional')) hos = { ...hog, office: 'head-of-state', title: titles.hos };
  if (!hog && hos) {
    const unified = system === 'presidential' || system === 'one-party' || system === 'absolute-monarchy' || system === 'theocratic' || system === 'transitional';
    hog = unified ? { ...hos, office: 'head-of-government', title: titles.hog } : null;
  }
  if (!hos && !hog) {
    hos = { name: null, title: titles.hos, office: 'head-of-state', since: null, party: null, parties: [], source: 'Unavailable in 2026 snapshot', confidence: 'unavailable' };
    hog = system === 'parliamentary' || system === 'constitutional-monarchy' || system === 'semi-presidential'
      ? { name: null, title: titles.hog, office: 'head-of-government', since: null, party: null, parties: [], source: 'Unavailable in 2026 snapshot', confidence: 'unavailable' }
      : { ...hos, office: 'head-of-government', title: titles.hog };
  }

  const chief = hog?.name ? hog : hos;
  let governingPartyName = chooseGoverningParty(rawHog, rawHos) || custom?.party || (system === 'one-party' ? cleanParties(raw?.hos?.parties || raw?.hog?.parties)[0] : null);
  const partyEntry = PARTY_DATABASE[iso] || null;
  const partyRecords = Array.isArray(partyEntry?.parties) ? partyEntry.parties : [];
  const dbGoverning = partyRecords.find((party) => party.role === 'governing' || party.inGovernment) || null;
  if (dbGoverning?.name) governingPartyName = dbGoverning.name;

  const normalizePartyName = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const alignedSystem = ['one-party', 'theocratic', 'absolute-monarchy'].includes(system);
  const parties = [];
  const usedPartyIds = new Set();
  for (const rec of partyRecords) {
    if (!rec?.name) continue;
    const namedId = partyId(iso, PARTY_ALIASES[rec.name] || rec.officialName && PARTY_ALIASES[rec.officialName] || rec.name);
    let id = namedId;
    let suffix = 2;
    while (usedPartyIds.has(id)) { id = `${namedId}-${suffix}`; suffix += 1; }
    usedPartyIds.add(id);
    const isGoverning = rec.role === 'governing' || rec.inGovernment
      || (governingPartyName && normalizePartyName(rec.name) === normalizePartyName(governingPartyName));
    const seats = Number.isFinite(rec.seats) ? rec.seats : null;
    const support = Number.isFinite(rec.supportPct) ? rec.supportPct : null;
    parties.push({
      id,
      name: rec.name,
      officialName: rec.officialName || null,
      abbreviation: rec.abbreviation || null,
      abbreviationModeled: !rec.abbreviation,
      wikidataId: rec.wikidataId || null,
      logo: rec.logo || null,
      logoNote: rec.logoNote || null,
      website: rec.website || null,
      headquarters: rec.headquarters || null,
      foundedYear: rec.foundedYear ?? null,
      leader: rec.leader || null,
      leaderModeled: !rec.leader,
      leaderSince: rec.leaderSince || null,
      ideology: rec.ideology || null,
      ideologies: Array.isArray(rec.ideologies) ? [...rec.ideologies] : [],
      ideologyKnown: Boolean(rec.ideologyKnown ?? rec.ideology),
      ideologyPosition: Number.isFinite(rec.ideologyPosition) ? rec.ideologyPosition : 0,
      ideologyPositionModeled: true,
      ideologyPositionSource: rec.ideologyPositionSource || null,
      platform: rec.platform ? JSON.parse(JSON.stringify(rec.platform)) : undefined,
      platformSummary: rec.platformSummary || null,
      platformKnown: Boolean(rec.platformKnown ?? rec.ideology),
      platformModeled: Boolean(rec.platformModeled),
      supportPct: support,
      baseSupportPct: support,
      supportModeled: Boolean(rec.supportModeled),
      supportSource: rec.supportSource || null,
      seats,
      baselineSeats: seats,
      seatsVerified: Boolean(rec.seatsVerified),
      seatSource: rec.seatSource || null,
      role: isGoverning
        ? 'governing'
        : (alignedSystem && Number(rec.seats) > 0
          ? 'aligned'
          : (['opposition', 'extra-parliamentary', 'unknown'].includes(rec.role) ? rec.role : 'extra-parliamentary')),
      inGovernment: isGoverning,
      coalitionMember: Boolean(rec.coalitionMember) || isGoverning,
      modeled: true,
      realWorldData: true,
      eligible: true,
      status: rec.status || 'registered',
      statusConfidence: rec.statusConfidence || 'low',
      source: rec.source || PARTY_DATABASE_META.source,
      retrieved: rec.retrieved || PARTY_DATABASE_META.retrieved,
      lastVerified: rec.lastVerified || PARTY_DATABASE_META.asOf,
      asOf: rec.asOf || PARTY_DATABASE_META.asOf,
      confidence: rec.confidence || 'low',
      unknownFields: Array.isArray(rec.unknownFields) ? [...rec.unknownFields] : [],
      provenance: rec.provenance ? { ...rec.provenance } : { authority: 'Wikidata', asOf: PARTY_DATABASE_META.asOf }
    });
  }

  // If the source snapshot has no party item for the officeholder's organisation,
  // record the real party named by the officeholder rather than inventing a bloc.
  if (governingPartyName && !parties.some((party) => normalizePartyName(party.name) === normalizePartyName(governingPartyName) || party.inGovernment)) {
    parties.unshift({
      id: partyId(iso, PARTY_ALIASES[governingPartyName] || governingPartyName),
      name: governingPartyName,
      officialName: null, abbreviation: PARTY_ALIASES[governingPartyName] || null, abbreviationModeled: !PARTY_ALIASES[governingPartyName], wikidataId: null,
      logo: null, logoNote: null, website: null, headquarters: null, foundedYear: null,
      leader: chief?.name || null, leaderModeled: !chief?.name, leaderSince: chief?.since || null,
      ideology: null, ideologies: [], ideologyKnown: false, ideologyPosition: 0, ideologyPositionModeled: true,
      platformSummary: 'Party identified from the officeholder party membership record; further fields are unknown.',
      platformKnown: false, platformModeled: true, supportPct: null, baseSupportPct: null, supportModeled: false, supportSource: null,
      seats: null, baselineSeats: null, seatsVerified: false, seatSource: null,
      role: 'governing', inGovernment: true, coalitionMember: true, modeled: true, realWorldData: true, eligible: true,
      status: 'registered', statusConfidence: 'low',
      source: 'Officeholder party membership (P102) in the 2026 baseline snapshot',
      retrieved: PARTY_DATABASE_META.retrieved, lastVerified: PARTY_DATABASE_META.asOf, asOf: PARTY_DATABASE_META.asOf,
      confidence: 'low', unknownFields: ['leader', 'ideology', 'seats', 'website', 'logo', 'foundedYear'],
      provenance: { authority: 'WorldOrder baseline', asOf: PARTY_DATABASE_META.asOf }
    });
  }

  const coalition = parties.filter((p) => p.role === 'governing' || p.coalitionMember).map((p) => p.id);
  const governingPartyRecord = parties.find((p) => p.role === 'governing') || null;
  if (governingPartyRecord) governingPartyName = governingPartyRecord.name;
  const chamber = partyEntry?.primaryChamber || null;
  const elections = derivedElectionSchedule(iso, system, { headOfState: hos, headOfGovernment: hog }, ELECTION_ANCHORS[iso]);
  const scheduledElections = elections.filter((e) => e.nextDate).sort((a, b) => String(a.nextDate).localeCompare(String(b.nextDate)));
  const currentElection = scheduledElections[0] || elections[0] || null;

  let currency = meta.currency || null;
  let currencyCode = null;
  if (CURRENCY_BY_ISO3[iso]) { currencyCode = CURRENCY_BY_ISO3[iso][0]; if (!currency) currency = CURRENCY_BY_ISO3[iso][1]; }
  const cbId = ISO3_TO_CENTRAL_BANK[iso] || null;
  const centralBank = meta.centralBank || (cbId ? CENTRAL_BANK_BY_ID[cbId]?.name : null) || null;

  const legislature = meta.legislature || null;
  const lowConfidenceFields = [];
  if (!meta.legislature) lowConfidenceFields.push('legislature');
  if (!centralBank) lowConfidenceFields.push('centralBank');
  if (!currency) lowConfidenceFields.push('currency');
  if (!raw && !custom) lowConfidenceFields.push('leadership');

  return {
    iso3: iso,
    countryName: raw?.country || null,
    system,
    systemLabel: def.label,
    competitive: def.competitive,
    headOfState: hos,
    headOfGovernment: hog,
    governingParty: governingPartyName,
    parties,
    coalitionPartyIds: coalition,
    legislature,
    parliament: {
      name: chamber?.name || legislature,
      system: system === 'presidential' ? 'presidential' : system === 'constitutional-monarchy' ? 'parliamentary-monarchy' : def.competitive ? 'parliamentary' : 'non-competitive',
      seats: Number.isFinite(chamber?.totalSeats) ? chamber.totalSeats : null,
      compositionStatus: partyEntry?.seatCompositionStatus || 'unavailable',
      source: chamber?.source || (partyEntry ? PARTY_DATABASE_META.source : null),
      confidence: partyEntry?.seatCompositionStatus === 'verified' ? 'high' : partyEntry?.seatCompositionStatus === 'partial' ? 'medium' : 'unavailable',
      note: partyEntry?.seatCompositionNote || (chamber?.totalSeats
        ? 'Chamber size is from the real-world baseline; party seats are asserted only where the source snapshot or a published election result supports them.'
        : 'Seat-level composition is not asserted where reliable 2026 data is unavailable.')
    },
    elections,
    nextElection: currentElection ? { ...currentElection } : null,
    currency,
    currencyCode,
    centralBank,
    centralBankId: cbId,
    dataAsOf: BASELINE_META.asOf,
    retrieved: BASELINE_META.retrieved,
    partyData: {
      source: PARTY_DATABASE_META.source,
      retrieved: PARTY_DATABASE_META.retrieved,
      asOf: PARTY_DATABASE_META.asOf,
      partyCount: parties.length,
      seatCompositionStatus: partyEntry?.seatCompositionStatus || 'unavailable'
    },
    source: custom || raw ? 'Wikidata officeholder/party snapshot 2026-01-01 + real-world political party database + curated constitutional classification' : 'Constitutional classification + real-world party database',
    confidence: custom?.confidence || (raw ? 'medium' : 'low'),
    note: custom?.note || null,
    lowConfidenceFields,
    stats: statsBaseline(iso),
    leadershipConfidence: custom?.confidence || (raw ? 'medium' : 'low'),
    electionConfidence: ELECTION_ANCHORS[iso] ? 'high' : def.competitive ? 'low' : 'medium',
    provenance: {
      asOf: BASELINE_META.asOf,
      retrieved: BASELINE_META.retrieved,
      source: 'Wikidata officeholder/party/legislature/central-bank statements (2026-01-01 snapshot); curated constitutional, electoral and diplomatic anchors',
      confidence: custom?.confidence || (raw ? 'medium' : 'low'),
      verified: Boolean(raw && raw.hos?.name),
      estimated: !raw || Boolean(custom)
    }
  };
}

export function getCountryBaselineForCountry(country) {
  const iso = iso3ForCountry(country);
  return iso ? getCountryBaseline(iso) : null;
}

export function getSystemDefinition(system) {
  return SYSTEM_DEFINITIONS[system] || SYSTEM_DEFINITIONS.parliamentary;
}

export function getElectionProcedure(iso3) {
  const baseline = getCountryBaseline(iso3);
  return {
    iso3: baseline.iso3,
    system: baseline.system,
    systemLabel: baseline.systemLabel,
    competitive: baseline.competitive,
    headOfState: baseline.headOfState?.title,
    headOfGovernment: baseline.headOfGovernment?.title,
    legislature: baseline.legislature,
    electionType: SYSTEM_DEFINITIONS[baseline.system]?.electionType || 'parliamentary',
    simultaneousElections: baseline.elections.filter((e) => e.nextDate && e.type !== 'none').length > 1,
    elections: baseline.elections
  };
}

/* ------------------------------------------------------------------ */
/* Apply to country models                                             */
/* ------------------------------------------------------------------ */

export function applyCountryBaseline(country, options = {}) {
  if (!country) return null;
  const iso = iso3ForCountry(country);
  if (!iso) return null;
  const baseline = getCountryBaseline(iso);
  if (!country.identity) country.identity = {};
  if (!country.economy) country.economy = {};
  if (!country.population) country.population = {};
  if (!country.trade) country.trade = {};
  applyStatsToCountry(country, iso);
  if (country.identity) {
    if (!country.identity.iso3) country.identity.iso3 = iso;
    if (!country.identity.currency) country.identity.currency = baseline.currency || null;
    country.identity.currencyCode ||= baseline.currencyCode || null;
    country.identity.centralBank ||= baseline.centralBank || null;
    country.identity.legislature ||= baseline.legislature || null;
  }
  const gov = country.government ||= {};
  const def = SYSTEM_DEFINITIONS[baseline.system];

  gov.baseline = {
    version: WORLD_BASELINE_VERSION,
    asOf: BASELINE_AS_OF,
    retrieved: BASELINE_META.retrieved,
    iso3: iso,
    source: baseline.source,
    confidence: baseline.confidence,
    verified: baseline.provenance.verified,
    estimated: baseline.provenance.estimated,
    lowConfidenceFields: baseline.lowConfidenceFields,
    note: baseline.note,
    refreshedAtMonth: options.month || null,
    lockedFromRefresh: false
  };
  gov.partyData = { ...(baseline.partyData || {}) };
  gov.headOfState = { ...baseline.headOfState, provenance: { ...baseline.provenance, field: 'headOfState' } };
  gov.headOfGovernment = { ...baseline.headOfGovernment, provenance: { ...baseline.provenance, field: 'headOfGovernment' } };
  gov.offices = {
    headOfState: gov.headOfState,
    headOfGovernment: gov.headOfGovernment,
    legislature: baseline.legislature,
    parliament: { ...baseline.parliament },
    centralBank: baseline.centralBank,
    currency: baseline.currency,
    currencyCode: baseline.currencyCode
  };
  gov.politicalSystem = baseline.system;
  gov.politicalSystemLabel = baseline.systemLabel;
  gov.formOfGovernment = baseline.systemLabel;
  gov.type = baseline.system;
  gov.competitive = baseline.competitive;
  gov.leader = baseline.headOfGovernment?.name || baseline.headOfState?.name || null;
  gov.leaderTitle = baseline.headOfGovernment?.name ? baseline.headOfGovernment.title : baseline.headOfState?.title || null;
  gov.leaderSinceYear = Number(String((baseline.headOfGovernment?.since || baseline.headOfState?.since || '').slice(0, 4)) || 0) || gov.leaderSinceYear || null;
  gov.leaderParty = baseline.governingParty || null;
  gov.legislature = baseline.legislature || gov.legislature || null;
  gov.currency = baseline.currency || gov.currency || null;
  gov.currencyCode = baseline.currencyCode || gov.currencyCode || null;
  gov.centralBank = baseline.centralBank || gov.centralBank || null;
  gov.centralBankId = baseline.centralBankId || gov.centralBankId || null;
  if (!Array.isArray(gov.parties) || !gov.parties.length) {
    gov.parties = baseline.parties.map((p) => ({ ...p }));
    gov.coalitionPartyIds = [...baseline.coalitionPartyIds];
  } else if (options.overwriteParties) {
    gov.parties = baseline.parties.map((p) => ({ ...p }));
    gov.coalitionPartyIds = [...baseline.coalitionPartyIds];
  }
  if (!gov.parliament || typeof gov.parliament !== 'object') gov.parliament = {};
  if (!gov.parliament.composition) {
    gov.parliament.name ||= baseline.parliament.name || null;
    if (Number.isFinite(baseline.parliament.seats)) gov.parliament.seats = baseline.parliament.seats;
    gov.parliament.seatsModeled = !Number.isFinite(baseline.parliament.seats);
    gov.parliament.source = baseline.parliament.source || null;
    gov.parliament.confidence = baseline.parliament.confidence || 'unavailable';
    gov.parliament.compositionStatus = baseline.parliament.compositionStatus || 'unavailable';
  }
  gov.electionCalendar = baseline.elections.map((e) => ({ ...e }));
  const next = baseline.nextElection;
  const competitiveNext = next && next.nextDate && next.competitive !== false && baseline.competitive;
  if (competitiveNext) {
    gov.nextElectionDate = next.nextDate;
    gov.nextElectionType = next.type;
    gov.lastElectionYear = Number(String(next.lastDate || '').slice(0, 4)) || gov.lastElectionYear || null;
    gov.lastElectionDate = next.lastDate || gov.lastElectionDate || null;
    gov.electionCycleYears = next.termYears || def.termYears || gov.electionCycleYears || null;
  } else {
    gov.nextElectionDate = null;
    gov.nextElectionType = 'none';
    gov.electionCycleYears = baseline.competitive ? (next?.termYears || def.termYears || gov.electionCycleYears || null) : null;
  }
  gov.electoralSystem = {
    type: SYSTEM_DEFINITIONS[baseline.system]?.electionType || 'none',
    headOfStateMethod: baseline.system === 'parliamentary' || baseline.system === 'constitutional-monarchy' ? 'indirect-or-hereditary' : baseline.competitive ? 'popular-election' : 'non-competitive',
    headOfGovernmentMethod: baseline.system === 'presidential' || baseline.system === 'absolute-monarchy' || baseline.system === 'one-party' ? 'same-as-head-of-state' : 'parliamentary-confidence',
    simultaneousElections: baseline.elections.filter((e) => e.nextDate && e.type !== 'none').length > 1,
    source: 'Constitutional system classification',
    confidence: 'medium'
  };
  if (!Array.isArray(gov.history)) gov.history = [];
  if (country.diplomacy) {
    country.diplomacy.baseline = {
      asOf: BASELINE_AS_OF,
      source: baseline.provenance.source,
      confidence: baseline.confidence
    };
  }
  return baseline;
}

export function applyWorldBaseline(countryModels, options = {}) {
  const applied = [];
  for (const country of countryModels) {
    const result = applyCountryBaseline(country, options);
    if (result) applied.push({ countryId: country.id, iso3: result.iso3, system: result.system });
  }
  return {
    version: WORLD_BASELINE_VERSION,
    asOf: BASELINE_AS_OF,
    retrieved: BASELINE_META.retrieved,
    appliedAt: new Date().toISOString(),
    countryCount: applied.length,
    countries: applied
  };
}

/* ------------------------------------------------------------------ */
/* Country-specific diplomatic baseline                                */
/* ------------------------------------------------------------------ */

const ORG_BLOC_INDEX = (() => {
  const index = {};
  for (const org of ORG_SEEDS) {
    const members = new Set();
    if (org.memberFilter?.iso3) for (const iso of org.memberFilter.iso3) members.add(iso);
    if (org.memberFilter?.exclude) {
      for (const iso of Object.keys(LEADER_DATA)) {
        if (org.memberFilter.includeAll && !org.memberFilter.exclude.includes(iso)) members.add(iso);
      }
    }
    index[org.id] = { org, members };
  }
  return index;
})();

const ORG_MEMBERSHIP_CACHE = new Map();
export function organizationMembershipFor(iso3) {
  const iso = String(iso3 || '').toUpperCase();
  if (ORG_MEMBERSHIP_CACHE.has(iso)) return ORG_MEMBERSHIP_CACHE.get(iso);
  const memberships = [];
  for (const [id, entry] of Object.entries(ORG_BLOC_INDEX)) {
    if (entry.members.has(iso)) memberships.push({ id, name: entry.org.abbreviation || entry.org.name, type: entry.org.type });
  }
  ORG_MEMBERSHIP_CACHE.set(iso, memberships);
  return memberships;
}

export function sharedOrganizations(isoA, isoB) {
  const a = new Set(organizationMembershipFor(isoA).map((m) => m.id));
  return organizationMembershipFor(isoB).filter((m) => a.has(m.id)).map((m) => m.id);
}

const DIMENSION_WEIGHTS = Object.freeze({ political: 0.3, economic: 0.25, security: 0.25, publicPosition: 0.1, treatyCommitments: 0.1 });

function relationScalar(dims) {
  const total = RELATIONSHIP_DIMENSIONS.reduce((sum, key) => sum + (Number(dims[key]) || 0) * DIMENSION_WEIGHTS[key], 0);
  return Math.round(clamp(total, -100, 100) * 10) / 10;
}

const PAIR_BASELINES = Object.freeze([
  // key sorted ISO3 alpha; values are the six documented dimensions plus context
  ['RUS:UKR', -88, -80, -96, -88, -90, -90, 'Full-scale war since 2022; diplomatic relations severed; extensive sanctions and contested occupied territories.'],
  ['RUS:USA', -68, -50, -76, -64, -58, -64, 'Post-2022 sanctions, NATO tensions and arms-control erosion; limited strategic dialogue.'],
  ['RUS:GBR', -62, -45, -72, -62, -55, -58, 'Sanctions, expulsions and NATO confrontation over Ukraine.'],
  ['RUS:DEU', -55, -48, -68, -58, -50, -52, 'Sanctions and reduced energy trade after 2022; NATO member.'],
  ['RUS:FRA', -50, -40, -65, -55, -48, -50, 'Sanctions and NATO tensions with limited diplomatic channels.'],
  ['RUS:POL', -72, -58, -82, -70, -62, -70, 'NATO eastern flank; sanctions and mutual expulsions.'],
  ['RUS:EST', -72, -55, -82, -68, -62, -68, 'NATO/Baltic tensions and border disputes.'],
  ['RUS:LVA', -70, -55, -80, -68, -62, -66, 'NATO/Baltic tensions.'],
  ['RUS:LTU', -68, -55, -80, -66, -60, -66, 'NATO/Baltic tensions and transit disputes.'],
  ['RUS:FIN', -58, -52, -70, -62, -50, -55, 'NATO accession in 2023 and closure of the border.'],
  ['RUS:BLR', 78, 80, 88, 70, 90, 78, 'Union State military and economic integration.'],
  ['RUS:CHN', 68, 66, 62, 58, 70, 66, 'Strategic alignment, expanded trade and military-political coordination.'],
  ['RUS:IND', 46, 42, 40, 45, 35, 42, 'Long-standing arms and energy partnership despite Western pressure.'],
  ['RUS:IRN', 50, 44, 48, 40, 46, 46, 'Expanded security, drone and energy cooperation.'],
  ['RUS:PRK', 52, 20, 55, 42, 50, 45, 'Mutual security commitments and sanctions defiance.'],
  ['RUS:KAZ', 62, 68, 62, 62, 78, 64, 'EAEU/CSTO partner with complex sovereignty sensitivities.'],
  ['RUS:ARM', 48, 50, 52, 46, 58, 50, 'CSTO/EAEU ally amid friction over security guarantees.'],
  ['RUS:GEO', -58, -45, -64, -58, -48, -55, 'Frozen territorial conflicts and no diplomatic ties after 2008.'],
  ['RUS:MDA', -42, -38, -45, -42, -35, -40, 'Transnistria and energy leverage; pro-EU government in Chisinau.'],
  ['USA:CHN', -40, -22, -46, -42, -30, -36, 'Strategic competition, tariffs and technology restrictions with continued trade.'],
  ['USA:IRN', -78, -62, -84, -76, -68, -74, 'Sanctions, nuclear dispute and regional proxy confrontation.'],
  ['USA:PRK', -82, -86, -86, -78, -74, -80, 'Sanctions and hostile relations; no diplomatic normalization.'],
  ['USA:VEN', -55, -42, -48, -50, -42, -48, 'Sanctions and political crisis; occasional humanitarian channels.'],
  ['USA:CUB', -55, -48, -38, -46, -42, -46, 'Long-standing embargo and normalization stalemate.'],
  ['USA:SYR', -60, -55, -55, -58, -48, -55, 'Sanctions and civil-war legacy; cautious post-2024 reassessment.'],
  ['USA:AFG', -55, -62, -65, -55, -50, -58, 'Taliban-led government not recognized; sanctions and frozen reserves.'],
  ['USA:ISR', 80, 68, 84, 78, 86, 78, 'Treaty-level strategic partnership and military aid.'],
  ['USA:SAU', 58, 52, 62, 56, 62, 58, 'Security partnership and energy cooperation.'],
  ['USA:ARE', 55, 54, 58, 52, 58, 54, 'Security and technology partnership.'],
  ['USA:QAT', 52, 50, 58, 50, 55, 52, 'Major non-NATO ally hosting CENTCOM.'],
  ['USA:EGY', 52, 46, 55, 50, 58, 52, 'Strategic security cooperation and aid.'],
  ['USA:JOR', 58, 48, 60, 54, 62, 56, 'Major non-NATO ally and security partner.'],
  ['USA:JPN', 76, 72, 80, 72, 84, 76, 'Treaty alliance, mutual trade and security cooperation.'],
  ['USA:KOR', 72, 66, 78, 68, 80, 72, 'Mutual defense treaty and deep economic ties.'],
  ['USA:AUS', 82, 68, 86, 74, 88, 80, 'ANZUS treaty, Five Eyes and AUKUS.'],
  ['USA:GBR', 86, 72, 88, 78, 92, 84, 'Special relationship, NATO and Five Eyes.'],
  ['USA:CAN', 86, 82, 84, 78, 92, 84, 'USMCA, NATO and NORAD.'],
  ['USA:NZL', 78, 60, 78, 68, 84, 74, 'Five Eyes and ANZUS partner.'],
  ['USA:TWN', 48, 40, 55, 45, 42, 45, 'Strong unofficial ties, arms sales and strategic ambiguity; no formal recognition.'],
  ['USA:MEX', 58, 68, 55, 54, 72, 60, 'USMCA partners with migration and security friction.'],
  ['USA:BRA', 48, 44, 38, 42, 40, 42, 'Broad cooperation with trade and climate differences.'],
  ['USA:IND', 56, 52, 55, 52, 55, 54, 'Major defense partner and Quad member.'],
  ['USA:PAK', -12, -8, -18, -20, -12, -14, 'Counterterrorism relationship strained by Afghanistan legacy.'],
  ['USA:TUR', 36, 30, 46, 34, 52, 40, 'NATO ally with divergences on Russia and regional policy.'],
  ['USA:HUN', 22, 25, 28, 18, 40, 26, 'NATO ally with political friction over rule of law.'],
  ['USA:PHL', 62, 52, 68, 58, 66, 62, 'Mutual defense treaty and visiting forces agreement.'],
  ['USA:THA', 52, 52, 54, 48, 56, 52, 'Treaty ally with broad trade ties.'],
  ['USA:COL', 54, 48, 56, 52, 58, 54, 'Security and trade partnership.'],
  ['USA:CHL', 48, 52, 42, 46, 54, 48, 'Trade agreement and broad cooperation.'],
  ['USA:ARG', 42, 38, 35, 36, 38, 38, 'Broad relationship with renewed political alignment.'],
  ['USA:POL', 66, 54, 70, 62, 70, 66, 'NATO ally with close security cooperation.'],
  ['USA:UKR', 56, 44, 58, 54, 48, 54, 'Major military and financial assistance since 2022.'],
  ['CHN:IRN', 46, 52, 38, 38, 42, 44, 'Comprehensive strategic partnership and oil trade.'],
  ['CHN:PRK', 52, 48, 42, 40, 55, 46, 'Treaty relationship and economic lifeline.'],
  ['CHN:RUS', 68, 66, 62, 58, 70, 66, 'No-limits strategic partnership and expanded trade.'],
  ['CHN:IND', -38, -28, -52, -38, -30, -38, 'Border standoff and strategic rivalry with large trade ties.'],
  ['CHN:JPN', -36, -14, -44, -44, -26, -32, 'Territorial disputes and historical memory with major trade.'],
  ['CHN:KOR', -12, 12, -22, -26, -8, -8, 'Major trade partner with THAAD and security frictions.'],
  ['CHN:TWN', -82, -30, -78, -72, -55, -72, 'Sovereignty dispute; military pressure and no recognition by Beijing.'],
  ['CHN:AUS', -24, 6, -32, -32, -12, -20, 'Trade recovery alongside security and Pacific tensions.'],
  ['CHN:PHL', -12, 14, -38, -34, -4, -14, 'South China Sea incidents amid deep trade ties.'],
  ['CHN:VNM', 10, 30, -22, -18, 8, 4, 'Party ties and major trade with maritime disputes.'],
  ['CHN:PAK', 68, 62, 66, 60, 72, 66, 'All-weather partnership and CPEC.'],
  ['CHN:SAU', 54, 60, 42, 44, 46, 52, 'Energy, investment and expanded diplomatic ties.'],
  ['CHN:ARE', 48, 55, 38, 38, 40, 46, 'Comprehensive strategic partnership and trade hub.'],
  ['CHN:BRA', 46, 54, 32, 36, 38, 44, 'BRICS partner and leading trade relationship.'],
  ['CHN:ZAF', 44, 50, 34, 36, 40, 42, 'BRICS and trade partner.'],
  ['CHN:ETH', 42, 48, 38, 36, 42, 42, 'Infrastructure finance and diplomatic partnership.'],
  ['CHN:SRB', 48, 52, 40, 42, 45, 48, 'Infrastructure investment and political support on Kosovo.'],
  ['IND:PAK', -68, -62, -78, -68, -58, -68, 'Kashmir conflict, cross-border incidents and suspended trade.'],
  ['IND:CHN', -38, -28, -52, -38, -30, -38, 'Border standoff and strategic competition.'],
  ['IND:BGD', 18, 26, 16, 18, 24, 20, 'Trade and connectivity with water-sharing and political frictions.'],
  ['IND:NPL', 62, 58, 50, 56, 66, 58, 'Treaty of Peace and Friendship with open border.'],
  ['IND:LKA', 56, 50, 48, 52, 58, 52, 'Neighbourly cooperation with Chinese influence concerns.'],
  ['IND:RUS', 46, 42, 40, 45, 35, 42, 'Long-standing arms and energy partnership.'],
  ['IND:USA', 56, 52, 55, 52, 55, 54, 'Major defense partner and Quad member.'],
  ['IND:JPN', 66, 62, 62, 60, 68, 64, 'Quad, investment and infrastructure partnership.'],
  ['IND:AUS', 60, 52, 60, 58, 62, 58, 'Quad partner and trade agreement.'],
  ['IND:IRN', 22, 24, 18, 20, 20, 22, 'Chabahar port and regional connectivity with sanctions constraints.'],
  ['ISR:IRN', -88, -92, -94, -88, -82, -90, 'Active regional confrontation and existential hostility; no diplomatic relations.'],
  ['ISR:PSE', -78, -70, -82, -82, -50, -72, 'Occupation, Gaza war and stalled statehood process.'],
  ['ISR:LBN', -62, -45, -78, -68, -42, -60, 'Cross-border conflict and Hezbollah confrontation.'],
  ['ISR:SYR', -55, -38, -66, -58, -30, -50, 'Post-2024 transition and repeated strikes amid uncertain ties.'],
  ['ISR:JOR', 50, 48, 55, 42, 70, 50, 'Peace treaty and security coordination with public friction.'],
  ['ISR:EGY', 46, 46, 52, 36, 65, 46, 'Cold peace with security and gas cooperation.'],
  ['ISR:ARE', 48, 52, 45, 38, 45, 46, 'Abraham Accords normalization and trade.'],
  ['ISR:BHR', 42, 40, 42, 32, 42, 40, 'Abraham Accords normalization.'],
  ['ISR:MAR', 38, 36, 38, 30, 40, 36, 'Normalization and defense ties.'],
  ['ISR:SAU', 10, 14, 8, -8, 4, 6, 'No formal normalization; quiet security contacts and suspended talks.'],
  ['ISR:TUR', -32, -22, -38, -42, -18, -30, 'Trade and tourism strained by Gaza and regional rivalry.'],
  ['IRN:SAU', 14, 18, 10, 8, 16, 12, '2023 Beijing-brokered restoration with cautious de-escalation.'],
  ['IRN:ARE', 18, 24, 12, 14, 16, 16, 'Trade and de-escalation channels.'],
  ['IRN:QAT', 38, 44, 32, 34, 34, 36, 'Energy and diplomatic mediation partnership.'],
  ['IRN:TUR', 22, 26, 18, 20, 18, 20, 'Trade and regional coordination with Syria/Caucasus rivalry.'],
  ['IRN:IRQ', 42, 46, 38, 38, 38, 40, 'Deep political and economic ties.'],
  ['IRN:SYR', 38, 44, 40, 36, 44, 40, 'Long-standing alliance legacy amid post-2024 uncertainty.'],
  ['SAU:ARE', 54, 62, 52, 48, 58, 54, 'GCC partners and economic rivals.'],
  ['SAU:YEM', -30, -25, -55, -45, -20, -35, 'Civil war and Houthi conflict; Saudi-led coalition.'],
  ['SAU:EGY', 58, 60, 55, 54, 62, 58, 'Economic and security partnership.'],
  ['SAU:PAK', 54, 50, 56, 52, 56, 54, 'Energy, investment and defense ties.'],
  ['SAU:ISR', 10, 14, 8, -8, 4, 6, 'No formal normalization; suspended talks after Gaza war.'],
  ['TUR:GRC', -25, 8, -36, -28, 30, -18, 'NATO allies with Aegean disputes and Cyprus questions.'],
  ['TUR:CYP', -42, -28, -46, -42, -20, -38, 'Cyprus division and non-recognition of the northern administration.'],
  ['TUR:ARM', -28, 10, -22, -24, -10, -16, 'Border normalization talks with historical and Karabakh tensions.'],
  ['ARM:AZE', -55, -42, -72, -60, -45, -55, 'Karibakh conflict aftermath and border incidents.'],
  ['SRB:XKX', -68, -45, -65, -62, -50, -60, 'Non-recognition and Kosovo sovereignty dispute.'],
  ['GEO:RUS', -58, -45, -64, -58, -48, -55, 'Occupied territories and no diplomatic relations.'],
  ['BLR:UKR', -66, -58, -68, -68, -52, -62, 'Belarus assisted Russian invasion; border tensions.'],
  ['BLR:POL', -58, -46, -62, -60, -48, -55, 'Border crisis, sanctions and hybrid pressure.'],
  ['BLR:LTU', -56, -48, -60, -58, -45, -54, 'Sanctions and border tensions.'],
  ['BLR:LVA', -52, -44, -56, -54, -42, -50, 'Sanctions and border tensions.'],
  ['UKR:POL', 62, 68, 58, 58, 74, 64, 'Close wartime support with grain and transport disputes.'],
  ['UKR:DEU', 58, 56, 62, 58, 62, 58, 'Major military, financial and humanitarian support.'],
  ['UKR:FRA', 58, 52, 62, 58, 60, 58, 'Military and political support.'],
  ['UKR:GBR', 68, 58, 72, 68, 72, 68, 'Leading security assistance and defense cooperation.'],
  ['UKR:USA', 56, 44, 58, 54, 48, 54, 'Major military and financial assistance since 2022.'],
  ['UKR:CHN', -20, 18, -22, -20, -12, -8, 'Trade ties alongside disagreements over Russia.'],
  ['UKR:IRN', -58, -42, -60, -62, -45, -54, 'Iranian drone transfers to Russia.'],
  ['UKR:PRK', -52, -62, -55, -55, -45, -52, 'North Korean troops and munitions support for Russia.'],
  ['GBR:FRA', 68, 68, 74, 64, 78, 70, 'NATO/EU defense partners with trade and migration friction.'],
  ['GBR:DEU', 66, 64, 70, 62, 76, 68, 'NATO allies and major trade partners.'],
  ['GBR:IRL', 58, 74, 48, 56, 70, 62, 'Common travel area and trade with Brexit frictions.'],
  ['FRA:DEU', 76, 82, 76, 68, 86, 78, 'Franco-German engine of EU integration.'],
  ['DEU:POL', 58, 64, 62, 52, 70, 62, 'EU/NATO partners with rule-of-law and reparations frictions.'],
  ['IND:BRA', 46, 50, 36, 40, 42, 44, 'BRICS and IBSA partners.'],
  ['ZAF:ZWE', 36, 40, 26, 30, 36, 34, 'ANC solidarity and SADC membership with migration friction.'],
  ['RWA:COD', -52, -38, -58, -56, -40, -48, 'M23 conflict and accusations of Rwandan intervention.'],
  ['ETH:ERI', -38, -26, -42, -38, -28, -36, 'Post-war border and port disputes.'],
  ['EGY:ETH', -30, -20, -34, -32, -22, -28, 'GERD Nile water dispute with trade ties.'],
  ['DZA:MAR', -54, -46, -54, -52, -42, -52, 'Western Sahara and closed border.'],
  ['VEN:GUY', -46, -32, -48, -46, -36, -42, 'Essequibo territorial claim and border tensions.'],
  ['ARG:GBR', -26, 10, -24, -34, 8, -14, 'Malvinas/Falklands sovereignty dispute with trade.'],
  ['COL:VEN', -26, 14, -28, -32, -10, -16, 'Border trade restoration amid political distrust.'],
  ['ARM:TUR', -28, 10, -22, -24, -10, -16, 'Normalization talks and historical grievance.'],
  ['CHN:IRN', 46, 52, 38, 38, 42, 44, 'Comprehensive strategic partnership and oil trade.'],
  ['USA:IRN', -78, -62, -84, -76, -68, -74, 'Sanctions, nuclear dispute and regional proxy confrontation.']
]);

const PAIR_BASELINE_MAP = (() => {
  const map = new Map();
  for (const row of PAIR_BASELINES) {
    const [key] = row;
    const [a, b] = key.split(':');
    map.set(pairKeyIso(a, b), row);
  }
  return map;
})();

function pairKeyIso(a, b) {
  return [String(a).toUpperCase(), String(b).toUpperCase()].sort().join(':');
}

const NON_RECOGNITION = Object.freeze(Object.fromEntries(Object.entries({
  'TWN:CHN': 'Beijing claims Taiwan as a province; most states maintain unofficial ties with Taipei.',
  'ISR:PSE': 'Israel disputes Palestinian statehood; many UN members recognize Palestine.',
  'SRB:XKX': 'Serbia does not recognize Kosovo; five EU states also withhold recognition.',
  'RUS:XKX': 'Russia does not recognize Kosovo.',
  'CHN:XKX': 'China does not recognize Kosovo.',
  'ESH:MAR': 'Western Sahara sovereignty is disputed; Morocco administers most of the territory.'
}).map(([k, v]) => [pairKeyIso(...k.split(':')), v])));

const BLOC_EFFECTS = Object.freeze({
  'org-nato': { political: 42, economic: 30, security: 68, publicPosition: 38, treatyCommitments: 78, label: 'NATO collective-defence membership' },
  'org-eu': { political: 60, economic: 76, security: 44, publicPosition: 52, treatyCommitments: 70, label: 'European Union single market and treaties' },
  'org-eurozone': { economic: 10 },
  'org-usmca': { political: 42, economic: 62, security: 34, publicPosition: 32, treatyCommitments: 55, label: 'USMCA free-trade agreement' },
  'org-mercosur': { political: 38, economic: 48, security: 20, publicPosition: 30, treatyCommitments: 42, label: 'Mercosur customs union' },
  'org-asean': { political: 32, economic: 44, security: 24, publicPosition: 28, treatyCommitments: 36, label: 'ASEAN community' },
  'org-gcc': { political: 48, economic: 58, security: 48, publicPosition: 42, treatyCommitments: 58, label: 'GCC common market and security cooperation' },
  'org-eaeu': { political: 52, economic: 62, security: 48, publicPosition: 46, treatyCommitments: 66, label: 'Eurasian Economic Union' },
  'org-sco': { political: 30, economic: 24, security: 38, publicPosition: 24, treatyCommitments: 32, label: 'SCO cooperation' },
  'org-brics': { political: 24, economic: 22, security: 14, publicPosition: 20, treatyCommitments: 16, label: 'BRICS partnership' },
  'org-opec': { economic: 32, security: 10, publicPosition: 18, treatyCommitments: 26, label: 'OPEC production coordination' },
  'org-cptpp': { economic: 38, political: 24, security: 12, publicPosition: 18, treatyCommitments: 34, label: 'CPTPP trade rules' },
  'org-au': { political: 20, economic: 20, security: 12, publicPosition: 18, treatyCommitments: 20, label: 'African Union membership' },
  'org-rcep': { economic: 34, political: 16, security: 8, publicPosition: 14, treatyCommitments: 28, label: 'RCEP trade agreement' }
});

const FIVE_EYES = ['USA', 'GBR', 'CAN', 'AUS', 'NZL'];
const US_TREATY_ALLIES = ['JPN', 'KOR', 'AUS', 'NZL', 'PHL', 'THA'];
const EU_ISO = new Set(ORG_BLOC_INDEX['org-eu']?.members || []);
const NATO_ISO = new Set(ORG_BLOC_INDEX['org-nato']?.members || []);
const RCEP_ISO = new Set(['CHN', 'JPN', 'KOR', 'AUS', 'NZL', ...(ORG_BLOC_INDEX['org-asean']?.members || [])]);
const CPTPP_ISO = new Set(ORG_BLOC_INDEX['org-cptpp']?.members || []);
const USMCA_ISO = new Set(['USA', 'CAN', 'MEX']);

function baselineForIsoPair(isoA, isoB) {
  const a = String(isoA).toUpperCase();
  const b = String(isoB).toUpperCase();
  if (!a || !b || a === b) return null;
  const key = pairKeyIso(a, b);
  const explicit = PAIR_BASELINE_MAP.get(pairKeyIso(a, b));
  const sanity = NON_RECOGNITION[key];
  const dims = { political: 0, economic: 0, security: 0, publicPosition: 0, treatyCommitments: 0 };
  const treaties = [];
  const tradeAgreements = [];
  const disagreements = [];
  const incidents = [];
  let historicalContext = '';
  let confidence = 'low';
  let source = 'Modeled from documented memberships and alignments';
  let explicitEntry = null;

  if (explicit) {
    const [, pol, econ, sec, pub, treaty, scalar, context] = explicit;
    dims.political = pol; dims.economic = econ; dims.security = sec; dims.publicPosition = pub; dims.treatyCommitments = treaty;
    historicalContext = context || '';
    confidence = 'medium';
    source = 'Curated 2026 diplomatic baseline from documented public relationships';
    explicitEntry = explicit;
    if (sec <= -55) incidents.push({ month: BASELINE_AS_OF.slice(0, 7), type: 'strategic-tension', summary: context || 'Documented strategic confrontation', source, confidence: 'medium' });
  }

  const shared = sharedOrganizations(a, b);
  const add = (field, value) => { dims[field] += value; };
  for (const orgId of shared) {
    const effect = BLOC_EFFECTS[orgId];
    if (!effect) continue;
    add('political', effect.political || 0);
    add('economic', effect.economic || 0);
    add('security', effect.security || 0);
    add('publicPosition', effect.publicPosition || 0);
    add('treatyCommitments', effect.treatyCommitments || 0);
    if (effect.label) treaties.push({ name: effect.label, organizationId: orgId, asOf: BASELINE_AS_OF, source: 'Membership baseline', confidence: 'high' });
  }
  if (a === 'USA' && b === 'USA') { /* noop */ }
  const both = new Set([a, b]);
  const isPair = (x, y) => (a === x && b === y) || (a === y && b === x);

  if (both.has('USA') && (both.has('GBR') || both.has('CAN') || both.has('AUS') || both.has('NZL'))) {
    add('security', 14); add('political', 8); add('publicPosition', 6);
    treaties.push({ name: 'Five Eyes intelligence partnership', asOf: BASELINE_AS_OF, source: 'Documented alliance', confidence: 'high' });
  }
  for (const ally of US_TREATY_ALLIES) {
    if (isPair('USA', ally)) {
      add('security', 12); add('political', 6); add('treatyCommitments', 8);
      treaties.push({ name: 'US bilateral mutual-defense treaty', asOf: BASELINE_AS_OF, source: 'Documented treaty alliance', confidence: 'high' });
    }
  }
  if (isPair('USA', 'ISR') || isPair('USA', 'JOR') || isPair('USA', 'QAT') || isPair('USA', 'EGY')) {
    treaties.push({ name: 'Major non-NATO ally / security assistance framework', asOf: BASELINE_AS_OF, source: 'Documented security partnership', confidence: 'high' });
  }
  if (isPair('USA', 'UKR')) {
    treaties.push({ name: 'Bilateral security agreement (2024)', asOf: BASELINE_AS_OF, source: 'Documented security agreement', confidence: 'high' });
  }
  if (isPair('UK', 'UKR')) { /* noop */ }
  if (isPair('GBR', 'UKR') || isPair('FRA', 'UKR') || isPair('DEU', 'UKR')) {
    treaties.push({ name: 'Bilateral security commitments and assistance', asOf: BASELINE_AS_OF, source: 'Documented security cooperation', confidence: 'high' });
  }
  if (isPair('RUS', 'BLR')) {
    treaties.push({ name: 'Union State and CSTO collective security', asOf: BASELINE_AS_OF, source: 'Documented treaty alliance', confidence: 'high' });
  }
  if (isPair('RUS', 'PRK')) {
    treaties.push({ name: 'Comprehensive Strategic Partnership Treaty (2024)', asOf: BASELINE_AS_OF, source: 'Documented treaty', confidence: 'high' });
  }
  if (RCEP_ISO.has(a) && RCEP_ISO.has(b) && !(isPair('CHN', 'JPN') || isPair('CHN', 'KOR'))) {
    add('economic', 8);
    tradeAgreements.push({ name: 'RCEP', asOf: BASELINE_AS_OF, source: 'Regional trade agreement membership', confidence: 'high' });
  }
  if (CPTPP_ISO.has(a) && CPTPP_ISO.has(b)) tradeAgreements.push({ name: 'CPTPP', asOf: BASELINE_AS_OF, source: 'Trade agreement membership', confidence: 'high' });
  if (USMCA_ISO.has(a) && USMCA_ISO.has(b)) tradeAgreements.push({ name: 'USMCA', asOf: BASELINE_AS_OF, source: 'Trade agreement membership', confidence: 'high' });
  if (EU_ISO.has(a) && EU_ISO.has(b)) tradeAgreements.push({ name: 'EU single market', asOf: BASELINE_AS_OF, source: 'EU membership', confidence: 'high' });
  if (isPair('GBR', 'EU') ) { /* noop */ }
  if ((a === 'GBR' && EU_ISO.has(b)) || (b === 'GBR' && EU_ISO.has(a))) {
    add('economic', 12); add('political', 4);
    tradeAgreements.push({ name: 'EU–UK Trade and Cooperation Agreement', asOf: BASELINE_AS_OF, source: 'Trade agreement', confidence: 'high' });
  }
  if (isPair('USA', 'MEX') || isPair('USA', 'CAN') || isPair('CAN', 'MEX')) { add('economic', 10); }
  if (isPair('UKR', 'POL') || isPair('UKR', 'LTU') || isPair('UKR', 'LVA') || isPair('UKR', 'EST')) { add('political', 6); add('security', 4); }

  // Explicit rows already include bloc baseline aligned to documented posture; avoid double-counting hostile pairs.
  if (explicit) {
    dims.political = explicit[1]; dims.economic = explicit[2]; dims.security = explicit[3]; dims.publicPosition = explicit[4]; dims.treatyCommitments = explicit[5];
  }

  // Regional/membership fallback for unlisted pairs.
  for (const keyDim of RELATIONSHIP_DIMENSIONS) dims[keyDim] = Math.round(clamp(dims[keyDim], -100, 100) * 10) / 10;

  // Add economic baseline from documented blocs if still zero-ish and both are EU etc already done.
  if (!explicit && dims.political === 0 && dims.economic === 0) {
    dims.economic = Math.round(clamp(seeded(`${key}:econ`, -4, 12), -10, 15));
    dims.political = Math.round(clamp(seeded(`${key}:pol`, -6, 10), -10, 15));
    historicalContext = 'No major documented alignment or dispute; modeled low-salience relationship.';
    source = 'Modeled neutral baseline (no documented alignment or dispute)';
  }

  const scalar = explicit ? explicit[6] : relationScalar(dims);
  let recognition = { recognized: true, status: 'full-diplomatic-relations', note: null, source: 'UN membership / standard diplomatic practice', confidence: 'medium' };
  if (sanity) recognition = { recognized: false, status: 'disputed-sovereignty', note: sanity, source: 'Documented sovereignty dispute', confidence: 'medium' };
  else if (isPair('RUS', 'UKR')) recognition = { recognized: true, status: 'severed-diplomatic-relations', note: 'Diplomatic relations severed after the 2022 invasion; consular and limited contact channels only.', source: 'Documented diplomatic status', confidence: 'high' };
  else if (isPair('RUS', 'GEO')) recognition = { recognized: true, status: 'no-diplomatic-relations', note: 'Diplomatic relations severed after the 2008 war; interests sections only.', source: 'Documented diplomatic status', confidence: 'high' };
  else if (isPair('USA', 'TWN') || isPair('GBR', 'TWN') || isPair('FRA', 'TWN') || isPair('JPN', 'TWN')) recognition = { recognized: false, status: 'unofficial-relations', note: 'Maintains unofficial ties with Taipei without formal recognition of the Republic of China.', source: 'Documented diplomatic practice', confidence: 'medium' };
  else if (isPair('PSE', 'USA') || isPair('PSE', 'GBR') || isPair('PSE', 'FRA') || isPair('PSE', 'DEU')) recognition = { recognized: false, status: 'limited-recognition', note: 'Many UN members recognize Palestine; this state has not extended full bilateral recognition.', source: 'Documented recognition practice', confidence: 'medium' };

  const sanctionsActive = EXPLICIT_SANCTIONS.has(pairKeyIso(a, b));
  const treatyCommitments = dims.treatyCommitments;

  return {
    dimensions: { ...dims },
    scalar,
    recognition,
    historicalContext,
    treaties,
    tradeAgreements,
    disagreements: explicit && explicit[1] <= -25 ? [{ topic: historicalContext || 'Political dispute', severity: 'high', asOf: BASELINE_AS_OF }] : [],
    sanctions: sanctionsActive ? [{ scope: 'comprehensive-or-sweeping', status: 'active', sinceMonth: '2022-02', source: 'Documented sanctions regimes (modeled summary)', confidence: 'medium' }] : [],
    incidents: incidents,
    recentInteractions: [],
    ongoingNegotiations: [],
    baseline: {
      asOf: BASELINE_AS_OF,
      source,
      confidence,
      verified: false,
      estimated: true,
      anchor: explicitEntry ? 'curated-pair' : shared.length ? 'shared-memberships' : 'modeled-default'
    }
  };
}

const EXPLICIT_SANCTIONS = new Set([
  'RUS:UKR', 'RUS:USA', 'RUS:GBR', 'RUS:DEU', 'RUS:FRA', 'RUS:POL', 'RUS:EST', 'RUS:LVA', 'RUS:LTU', 'RUS:FIN',
  'IRN:USA', 'IRN:ISR', 'PRK:USA', 'PRK:KOR', 'PRK:JPN', 'USA:VEN', 'USA:CUB', 'USA:SYR', 'USA:AFG', 'BLR:USA', 'BLR:EU' // EU entry won't match pair; explicit rows cover major
].map((k) => pairKeyIso(...k.split(':'))));

export function getPairRelationshipBaseline(isoA, isoB) {
  return baselineForIsoPair(isoA, isoB);
}

export function pairRelationshipKey(countryIdA, countryIdB) {
  return [String(countryIdA), String(countryIdB)].sort().join(':');
}

export function ensureRelationshipState(world) {
  if (!world) return null;
  world.diplomacy ||= {};
  world.diplomacy.relationships ||= {};
  world.diplomacy.relationshipOverrides ||= {};
  return world.diplomacy.relationships;
}

function materializeBase(world, a, b, base) {
  return {
    pair: [String(a), String(b)],
    ...base,
    baseline: { ...base.baseline, scalarAnchor: base.scalar, applied: true },
    lastUpdatedMonth: world?.clock?.date?.slice(0, 7) || BASELINE_AS_OF.slice(0, 7),
    revision: 0
  };
}

export function getPairRelationship(world, a, b) {
  if (!world || a == null || b == null || String(a) === String(b)) return null;
  const key = pairRelationshipKey(a, b);
  const stored = world.diplomacy?.relationships?.[key];
  if (stored) return stored;
  const ca = world.countries?.[a];
  const cb = world.countries?.[b];
  if (!ca || !cb) return null;
  const isoA = iso3ForCountry(ca);
  const isoB = iso3ForCountry(cb);
  if (!isoA || !isoB) return null;
  const base = baselineForIsoPair(isoA, isoB);
  if (!base) return null;
  return { pair: [String(a), String(b)], ...base, baseline: { ...base.baseline, scalarAnchor: base.scalar } };
}

export function applyBaselineRelationships(world) {
  if (!world?.countries) return [];
  const relationships = ensureRelationshipState(world);
  const ids = Object.keys(world.countries);
  const isoCache = new Map(ids.map((id) => [id, iso3ForCountry(world.countries[id])]));
  const summary = [];
  for (const country of Object.values(world.countries)) {
    country.diplomacy ||= {};
    country.diplomacy.relations ||= {};
    country.diplomacy.relationDimensions ||= {};
    country.diplomacy.recognition ||= {};
  }
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const a = ids[i];
      const b = ids[j];
      const key = pairRelationshipKey(a, b);
      let rel = relationships[key];
      let base;
      if (!rel) {
        base = baselineForIsoPair(isoCache.get(a), isoCache.get(b));
        if (!base) continue;
        if (base.baseline.anchor === 'curated-pair' || base.baseline.confidence === 'medium' || base.sanctions.length || !base.recognition.recognized) {
          rel = materializeBase(world, a, b, base);
          relationships[key] = rel;
        }
      } else {
        base = rel;
      }
      const scalar = base.scalar ?? relationScalar(base.dimensions);
      const ca = world.countries[a];
      const cb = world.countries[b];
      ca.diplomacy.relations[b] = scalar;
      cb.diplomacy.relations[a] = scalar;
      if (rel) {
        ca.diplomacy.relationDimensions[b] = { ...rel.dimensions };
        cb.diplomacy.relationDimensions[a] = { ...rel.dimensions };
        if (!rel.recognition.recognized) {
          ca.diplomacy.recognition[b] = { ...rel.recognition };
          cb.diplomacy.recognition[a] = { ...rel.recognition };
        }
        rel.baseline.applied = true;
        rel.baseline.appliedAtMonth = world.clock?.date?.slice(0, 7) || BASELINE_AS_OF.slice(0, 7);
        rel.lastUpdatedMonth = rel.baseline.appliedAtMonth;
      }
      summary.push({ key, scalar });
    }
  }
  world.diplomacy ||= {};
  world.diplomacy.sanctions ||= [];
  for (const rel of Object.values(relationships)) {
    if (!rel.sanctions?.length || !rel.pair) continue;
    const key = pairRelationshipKey(rel.pair[0], rel.pair[1]);
    if (world.diplomacy.sanctions.some((item) => item.key === key)) continue;
    const baselineSanction = rel.sanctions.find((item) => item.status === 'active');
    if (!baselineSanction) continue;
    world.diplomacy.sanctions.push({
      key,
      countryIds: [String(rel.pair[0]), String(rel.pair[1])],
      status: 'active',
      imposedMonth: baselineSanction.sinceMonth || BASELINE_AS_OF.slice(0, 7),
      tradeRestrictionPct: 20,
      scope: baselineSanction.scope || 'comprehensive-or-sweeping',
      source: baselineSanction.source || 'Bundled 2026 diplomatic baseline',
      confidence: baselineSanction.confidence || 'medium',
      baseline: true
    });
  }
  for (const rel of Object.values(relationships)) {
    const treatyText = (rel.treaties || []).map((t) => `${t.name || ''}`.toLowerCase()).join(' ');
    const isAlliance = rel.dimensions.security >= 65 && rel.dimensions.treatyCommitments >= 60 && /nato|mutual-defense|collective|five eyes|union state|comprehensive strategic partnership|anzus/.test(treatyText);
    if (!isAlliance) continue;
    const [a, b] = rel.pair;
    for (const [x, y] of [[a, b], [b, a]]) {
      const country = world.countries[x];
      if (!country?.diplomacy) continue;
      country.diplomacy.alliances ||= [];
      if (!country.diplomacy.alliances.includes(y)) country.diplomacy.alliances.push(y);
    }
    rel.alliance = true;
  }
  return summary;
}

export function baselinePartnersFor(world, countryId, limit = 5) {
  const out = [];
  for (const [key, rel] of Object.entries(world?.diplomacy?.relationships || {})) {
    if (!rel.pair.includes(String(countryId))) continue;
    const otherId = rel.pair[0] === String(countryId) ? rel.pair[1] : rel.pair[0];
    out.push({ countryId: otherId, scalar: rel.scalar, dimensions: rel.dimensions, recognition: rel.recognition });
  }
  return out.sort((x, y) => y.scalar - x.scalar).slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* Data refresh architecture: reference updates never overwrite sim    */
/* ------------------------------------------------------------------ */

export function createDataRefreshState() {
  return {
    baseline: {
      version: WORLD_BASELINE_VERSION,
      asOf: BASELINE_AS_OF,
      retrieved: BASELINE_META.retrieved,
      source: BASELINE_META.source,
      confidence: BASELINE_META.confidence
    },
    reference: {
      asOf: BASELINE_AS_OF,
      retrieved: BASELINE_META.retrieved,
      source: BASELINE_META.source,
      confidence: BASELINE_META.confidence,
      lastAttemptMonth: null,
      lastSuccessMonth: null,
      status: 'bundled-baseline',
      error: null
    },
    snapshots: [
      { id: 'snap-baseline-2026-01', label: '2026 baseline bundle', asOf: BASELINE_AS_OF, retrieved: BASELINE_META.retrieved, source: BASELINE_META.source, kind: 'historical-baseline', countryCount: Object.keys(LEADER_DATA).length }
    ],
    history: []
  };
}

export function ensureDataRefreshState(world) {
  if (!world) return null;
  world.dataRefresh ||= createDataRefreshState();
  const state = world.dataRefresh;
  state.baseline ||= { version: WORLD_BASELINE_VERSION, asOf: BASELINE_AS_OF, retrieved: BASELINE_META.retrieved, source: BASELINE_META.source, confidence: BASELINE_META.confidence };
  state.reference ||= { ...state.baseline, lastAttemptMonth: null, lastSuccessMonth: null, status: 'bundled-baseline', error: null };
  state.snapshots ||= [];
  state.history ||= [];
  return state;
}

/**
 * Merge refreshed reference data into simulation-owned state without touching
 * simulation history (elections, agreements, treaties, contracts, incidents).
 * Only fields explicitly marked simulation-safe are updated, and only while a
 * country's baseline has not been evolved by the simulation.
 */
export function applyReferenceRefresh(world, payload = null, month = null) {
  const state = ensureDataRefreshState(world);
  const attemptMonth = month || world?.clock?.date?.slice(0, 7) || BASELINE_AS_OF.slice(0, 7);
  state.reference.lastAttemptMonth = attemptMonth;
  if (!payload || typeof payload !== 'object') {
    state.reference.status = 'offline-using-stored-baseline';
    state.reference.error = 'Reference source unavailable; bundled baseline retained.';
    state.history.push({ month: attemptMonth, status: state.reference.status, updatedFields: 0, preservedSimulationRecords: true });
    if (state.history.length > 50) state.history.splice(0, state.history.length - 50);
    return { ok: false, status: state.reference.status, updated: [], preservedSimulationHistory: true };
  }
  const updated = [];
  const countries = payload.countries || {};
  for (const [isoRaw, fresh] of Object.entries(countries)) {
    const iso = String(isoRaw).toUpperCase();
    const country = Object.values(world.countries || {}).find((c) => iso3ForCountry(c) === iso);
    if (!country) continue;
    const gov = country.government ||= {};
    const simulated = Boolean(gov.baseline?.lockedFromRefresh)
      || (gov.electionResults || []).length > 0
      || (gov.history || []).some((h) => h.type === 'election' || h.type === 'election-held' || h.type === 'leadership-transition');
    const record = { iso3: iso, countryId: country.id, fields: [], preservedSimulationChanges: simulated };
    // Simulation-owned political/economic values are never overwritten once the game has evolved them.
    country.identity ||= {};
    if (!simulated) {
      if (fresh.currency && !gov.currency) { gov.currency = fresh.currency; record.fields.push('currency'); }
      if (fresh.centralBank && !gov.centralBank) { gov.centralBank = fresh.centralBank; record.fields.push('centralBank'); }
      if (fresh.legislature && !gov.legislature) { gov.legislature = fresh.legislature; record.fields.push('legislature'); }
    }
    if (fresh.provenance) {
      gov.referenceData = {
        asOf: fresh.provenance.asOf || BASELINE_AS_OF,
        retrieved: fresh.provenance.retrieved || BASELINE_META.retrieved,
        source: fresh.provenance.source || BASELINE_META.source,
        confidence: fresh.provenance.confidence || 'medium',
        refreshedMonth: attemptMonth,
        simulationValuesPreserved: true
      };
    }
    updated.push(record);
  }
  state.reference.status = 'refreshed-reference-only';
  state.reference.lastSuccessMonth = attemptMonth;
  state.reference.error = null;
  state.reference.asOf = payload.asOf || state.reference.asOf;
  state.snapshots.push({
    id: `snap-ref-${attemptMonth}-${state.snapshots.length + 1}`,
    label: `Reference refresh ${attemptMonth}`,
    asOf: payload.asOf || BASELINE_AS_OF,
    retrieved: new Date().toISOString(),
    kind: 'current-reference',
    countryCount: updated.length
  });
  if (state.snapshots.length > 12) state.snapshots.splice(0, state.snapshots.length - 12);
  state.history.push({ month: attemptMonth, status: state.reference.status, updatedFields: updated.reduce((s, u) => s + u.fields.length, 0), preservedSimulationRecords: true });
  if (state.history.length > 50) state.history.splice(0, state.history.length - 50);
  return { ok: true, status: state.reference.status, updated, preservedSimulationHistory: true };
}

export function getDataRefreshStatus(world) {
  const state = ensureDataRefreshState(world);
  const countries = Object.values(world?.countries || {});
  const withBaseline = countries.filter((c) => c.government?.baseline).length;
  return {
    ...state.reference,
    baselineVersion: state.baseline.version,
    baselineAsOf: state.baseline.asOf,
    baselineSource: state.baseline.source,
    countriesWithBaseline: withBaseline,
    countryCount: countries.length,
    snapshots: state.snapshots.slice(-6),
    simulationHistoryCounts: {
      elections: countries.reduce((sum, c) => sum + (c.government?.electionResults?.length || 0), 0),
      tradeContracts: world?.expansion?.trade?.contracts?.length || 0,
      agreements: world?.diplomacy?.agreements?.length || 0,
      negotiations: (world?.expansion?.trade?.offers?.length || 0) + (world?.diplomacy?.agreementNegotiations?.length || 0)
    }
  };
}

export function getOrganizationMemberships(iso3) {
  return organizationMembershipFor(iso3);
}

export { relationScalar };
