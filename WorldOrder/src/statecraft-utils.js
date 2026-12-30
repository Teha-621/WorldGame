import {
  COUNTRY_PROFILES, REGION_FALLBACK, SYSTEM_OVERRIDES
} from './statecraft-data.js?v=1';

export const NUMERIC_ISO3 = Object.freeze({
  '004':'AFG','008':'ALB','012':'DZA','020':'AND','024':'AGO','032':'ARG','036':'AUS','040':'AUT','044':'BHS','048':'BHR','050':'BGD','051':'ARM','052':'BRB','056':'BEL','064':'BTN','068':'BOL','070':'BIH','072':'BWA','076':'BRA','096':'BRN','100':'BGR','104':'MMR','108':'BDI','112':'BLR','116':'KHM','120':'CMR','124':'CAN','132':'CPV','140':'CAF','144':'LKA','148':'TCD','152':'CHL','156':'CHN','158':'TWN','170':'COL','174':'COM','178':'COG','180':'COD','188':'CRI','191':'HRV','192':'CUB','196':'CYP','203':'CZE','204':'BEN','208':'DNK','214':'DOM','218':'ECU','818':'EGY','222':'SLV','226':'GNQ','231':'ETH','232':'ERI','233':'EST','242':'FJI','246':'FIN','250':'FRA','258':'PYF','260':'ATF','262':'DJI','266':'GAB','268':'GEO','270':'GMB','275':'PSE','276':'DEU','288':'GHA','300':'GRC','304':'GRL','320':'GTM','324':'GIN','328':'GUY','332':'HTI','336':'VAT','340':'HND','344':'HKG','348':'HUN','352':'ISL','356':'IND','360':'IDN','364':'IRN','368':'IRQ','372':'IRL','376':'ISR','380':'ITA','384':'CIV','388':'JAM','392':'JPN','398':'KAZ','400':'JOR','404':'KEN','408':'PRK','410':'KOR','414':'KWT','417':'KGZ','418':'LAO','422':'LBN','426':'LSO','428':'LVA','430':'LBR','434':'LBY','440':'LTU','442':'LUX','446':'MAC','450':'MDG','454':'MWI','458':'MYS','462':'MDV','466':'MLI','470':'MLT','478':'MRT','480':'MUS','484':'MEX','496':'MNG','498':'MDA','499':'MNE','504':'MAR','508':'MOZ','512':'OMN','516':'NAM','520':'NRU','524':'NPL','528':'NLD','540':'NCL','548':'VUT','554':'NZL','558':'NIC','562':'NER','566':'NGA','578':'NOR','586':'PAK','591':'PAN','598':'PNG','600':'PRY','604':'PER','608':'PHL','616':'POL','620':'PRT','624':'GNB','626':'TLS','634':'QAT','642':'ROU','643':'RUS','646':'RWA','682':'SAU','686':'SEN','688':'SRB','690':'SYC','694':'SLE','702':'SGP','703':'SVK','704':'VNM','705':'SVN','706':'SOM','710':'ZAF','716':'ZWE','724':'ESP','728':'SSD','729':'SDN','732':'ESH','740':'SUR','748':'SWZ','752':'SWE','756':'CHE','760':'SYR','762':'TJK','764':'THA','768':'TGO','780':'TTO','784':'ARE','788':'TUN','792':'TUR','795':'TKM','798':'TUV','800':'UGA','804':'UKR','807':'MKD','818':'EGY','826':'GBR','834':'TZA','840':'USA','854':'BFA','858':'URY','860':'UZB','862':'VEN','876':'WLF','882':'WSM','887':'YEM','894':'ZMB','383':'XKX'
});

export const ISO3_TO_NUMERIC = Object.freeze(Object.fromEntries(Object.entries(NUMERIC_ISO3).map(([num, iso]) => [iso, num])));

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const round = (value, digits = 2) => {
  if (!Number.isFinite(value)) return 0;
  const p = 10 ** digits;
  return Math.round(value * p) / p;
};
export const toNumber = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

export function hash32(text) {
  let hash = 2166136261;
  const str = String(text);
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function seeded(key, min = 0, max = 1) {
  return min + (hash32(key) % 100000) / 100000 * (max - min);
}

export function pickFrom(list, key) {
  if (!Array.isArray(list) || !list.length) return null;
  return list[hash32(key) % list.length];
}

export function parseMonth(month) {
  const [y, m] = String(month || '2025-01').split('-').map(Number);
  return { y: Number.isFinite(y) ? y : 2025, m: Number.isFinite(m) ? m : 1 };
}

export function monthIndex(month) {
  const { y, m } = parseMonth(month);
  return y * 12 + (m - 1);
}

export function monthFromIndex(index) {
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
}

export function addMonths(month, delta) {
  return monthFromIndex(monthIndex(month) + Math.trunc(delta));
}

export function diffMonths(later, earlier) {
  return monthIndex(later) - monthIndex(earlier);
}

export function currentMonth(world) {
  const date = world?.clock?.date || '2025-01-01';
  return String(date).slice(0, 7);
}

export function resolveCountry(world, countryOrId) {
  if (!world || !countryOrId) return null;
  if (typeof countryOrId === 'object' && countryOrId.id != null) return world.countries?.[countryOrId.id] || null;
  return world.countries?.[String(countryOrId)] || null;
}

export function countryName(country) {
  return country?.identity?.name || country?.name || `Country ${country?.id || ''}`.trim();
}

export function countryIso3(country) {
  if (!country) return '';
  const direct = country.identity?.iso3;
  if (direct) return String(direct).toUpperCase();
  const profile = COUNTRY_PROFILES[String(country.id)];
  if (profile?.iso3) return profile.iso3;
  return NUMERIC_ISO3[String(country.id).padStart(3, '0')] || '';
}

export function countryRegion(country) {
  const direct = country?.identity?.region;
  if (direct) return direct;
  const override = COUNTRY_PROFILES[String(country?.id)];
  if (override?.region) return override.region;
  return 'Other';
}

export function findCountryIdByIso3(world, iso3) {
  const target = String(iso3 || '').toUpperCase();
  if (!target) return null;
  for (const country of Object.values(world?.countries || {})) {
    if (countryIso3(country) === target) return country.id;
  }
  return null;
}

export function getCountryProfile(country) {
  const id = String(country?.id || '');
  const override = COUNTRY_PROFILES[id] || {};
  const region = override.region || countryRegion(country);
  const fallback = REGION_FALLBACK[region] || REGION_FALLBACK['Europe & Central Asia'];
  const income = String(country?.identity?.incomeLevel || '');
  const highIncome = /high/i.test(income);
  const lowIncome = /low/i.test(income) && !/lower middle/i.test(income);
  const lowerMiddle = /lower middle/i.test(income);
  const gdp = toNumber(country?.economy?.gdp, 0);
  const population = toNumber(country?.population?.total, 0);
  const resourceRents = Math.max(0, toNumber(country?.economy?.naturalResourceRentsPct, 0));
  const industry = toNumber(country?.development?.industry, /high/i.test(income) ? 55 : lowIncome ? 24 : 38);
  const education = toNumber(country?.development?.education, /high/i.test(income) ? 74 : lowIncome ? 36 : 54);
  const healthcare = toNumber(country?.development?.healthcare, /high/i.test(income) ? 74 : lowIncome ? 34 : 54);
  const infrastructure = toNumber(country?.development?.infrastructure, /high/i.test(income) ? 68 : lowIncome ? 28 : 46);

  const jitter = (key, span = 6) => seeded(`${id}|${key}`, -span, span);
  const energyBase = override.energyMix || fallback.energyMix || { oil: 32, gas: 22, coal: 20, nuclear: 6, hydro: 10, solar: 5, wind: 5, other: 0 };
  const mixRaw = {};
  let mixSum = 0;
  for (const key of ['oil', 'gas', 'coal', 'nuclear', 'hydro', 'solar', 'wind', 'other']) {
    const base = Math.max(0, toNumber(energyBase[key], 0));
    const adjusted = Math.max(0, base + (base > 2 ? jitter(`mix-${key}`, Math.min(3, base * 0.15)) : 0));
    mixRaw[key] = adjusted;
    mixSum += adjusted;
  }
  const energyMix = Object.fromEntries(Object.entries(mixRaw).map(([key, value]) => [key, mixSum > 0 ? round(value / mixSum * 100, 1) : 0]));

  const climate = override.climate || (lowIncome && /Sub-Saharan|South Asia/.test(region) ? 'tropical' : /desert|Middle East/.test(region) ? 'desert' : 'temperate');
  const mediaFreedom = clamp(override.mediaFreedom ?? fallback.mediaFreedom + jitter('media', 8), 5, 98);
  const judicialIndependence = clamp(override.judicialIndependence ?? fallback.judicialIndependence + jitter('judicial', 10), 5, 98);
  const corruption = clamp(override.corruption ?? clamp(fallback.corruption - jitter('corruption', 12), 5, 95), 2, 98);
  const softPower = clamp(override.softPower ?? clamp((override.cultureExportsBn || 5) * 1.5 + (highIncome ? 35 : 16) + jitter('soft', 8), 8, 96), 5, 98);
  const researchCapacity = clamp(override.researchCapacity ?? clamp(fallback.researchCapacity + jitter('research', 10), 8, 97), 5, 98);
  const defenseIndustry = clamp(override.defenseIndustry ?? clamp(fallback.defenseIndustry + jitter('defense-industry', 8), 5, 98), 4, 98);
  const militarySpendingShare = clamp(override.militarySpendingShare ?? (highIncome ? 1.7 : lowIncome ? 1.4 : 1.8) + jitter('mil-spend', 0.5), 0.3, 7);
  const waterStress = clamp(override.waterStress ?? fallback.waterStress + jitter('water', 10), 5, 98);
  const climateRisk = clamp(override.climateRisk ?? fallback.climateRisk + jitter('climate-risk', 8), 5, 98);

  const specialization = new Set();
  if (override.topProducts) {
    const keyMap = {
      crudeOil: 'crude-oil', naturalGas: 'natural-gas', coal: 'coal', electricity: 'electricity',
      agricultural: 'agricultural-products', food: 'food-products', metals: 'metals', minerals: 'minerals',
      timber: 'timber', chemicals: 'chemicals', industrial: 'industrial-products', vehicles: 'vehicles',
      machinery: 'machinery', electronics: 'electronics', pharmaceuticals: 'pharmaceuticals',
      construction: 'construction-materials', military: 'military-equipment'
    };
    for (const key of Object.keys(override.topProducts)) {
      if (keyMap[key]) specialization.add(keyMap[key]);
    }
  } else {
    const auto = ['agricultural-products', 'electricity', 'construction-materials'];
    if (resourceRents > 8) auto.push('crude-oil', 'natural-gas', 'minerals', 'coal');
    if (industry > 55) auto.push('industrial-products', 'machinery');
    if (education > 65) auto.push('pharmaceuticals', 'electronics');
    if (researchCapacity > 70) auto.push('electronics', 'machinery');
    for (const id of auto) specialization.add(id);
  }

  const tourismArrivalsM = override.tourismArrivalsM ?? (highIncome ? 12 : lowerMiddle ? 3 : 1) * (0.5 + seeded(`${id}|tourism`, 0, 2.2));
  const tourismRevenueBn = override.tourismRevenueBn ?? tourismArrivalsM * (highIncome ? 1.7 : 0.9);
  const defenseSpend = gdp * militarySpendingShare / 100;
  const sectorStructure = {
    agricultureShare: clamp((lowIncome ? 22 : lowerMiddle ? 12 : highIncome ? 2.4 : 7) + (specialization.has('agricultural-products') ? 4 : 0) + jitter('agri', 1.5), 0.5, 35),
    industryShare: clamp((highIncome ? 22 : lowIncome ? 22 : 28) + (specialization.has('industrial-products') ? 5 : 0), 10, 45),
    servicesShare: 0
  };
  sectorStructure.servicesShare = Math.max(20, 100 - sectorStructure.agricultureShare - sectorStructure.industryShare);
  sectorStructure.manufacturingShare = clamp((highIncome ? 13 : lowIncome ? 9 : 14) + (specialization.has('vehicles') || specialization.has('machinery') || specialization.has('electronics') ? 4 : 0), 4, 30);

  const energyExports = (specialization.has('crude-oil') && resourceRents > 6) || Boolean(override.energyMix && /RUS|SAU|NOR|ARE|QAT|KAZ|DZA|NGA|IRN/.test(override.iso3 || ''));
  const energyDependency = clamp(energyExports ? 30 + seeded(`${id}|dep`, 0, 20) : 100 - (energyMix.nuclear * 0.9 + energyMix.hydro + energyMix.solar + energyMix.wind + energyMix.other), 15, 95);

  return {
    id, iso3: override.iso3 || countryIso3(country), region, name: countryName(country),
    incomeLevel: income || 'Not classified', highIncome, lowIncome, lowerMiddle,
    gdp, population, resourceRents, industry, education, healthcare, infrastructure,
    climate, waterStress, climateRisk, energyMix, energyExports, energyDependency,
    mediaFreedom, judicialIndependence, corruption, softPower, researchCapacity, defenseIndustry,
    militarySpendingShare, defenseSpend, tourismArrivalsM: round(tourismArrivalsM, 1), tourismRevenueBn: round(tourismRevenueBn, 1),
    sectorStructure,
    specialization,
    universities: override.universities || [`${countryName(country)} National University`, `${countryName(country)} Institute of Technology`],
    techCompanies: override.techCompanies || [`${countryName(country)} Digital Systems`, `${countryName(country)} Industrial Group`],
    cultureExportsBn: override.cultureExportsBn ?? round((highIncome ? 16 : 3) * (0.4 + seeded(`${id}|culture`, 0, 1.6)), 1),
    sourceNote: override.iso3 ? 'Curated strategic anchors combined with observed country data' : 'Modeled estimates derived from observed World Bank baselines'
  };
}

export function determineSystemId(country) {
  const form = String(country?.government?.formOfGovernment || '').toLowerCase();
  if (form.includes('absolute monarchy')) return 'absolute-monarchy';
  if (form.includes('constitutional monarchy')) return 'constitutional-monarchy';
  if (form.includes('single-party')) return 'single-party';
  if (form.includes('military')) return 'military';
  if (form.includes('semi-presidential')) return 'semi-presidential';
  if (form.includes('parliamentary')) return 'parliamentary';
  if (form.includes('presidential')) return 'presidential';
  const id = String(country?.id || '');
  if (SYSTEM_OVERRIDES[id]) return SYSTEM_OVERRIDES[id];
  const regime = String(country?.government?.regimeClassification || '').toLowerCase();
  if (regime.includes('closed autocracy')) return 'single-party';
  if (regime.includes('electoral autocracy')) return 'presidential';
  if (regime.includes('liberal democracy')) return 'parliamentary';
  if (regime.includes('electoral democracy')) return 'presidential';
  return 'other';
}
