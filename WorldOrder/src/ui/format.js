/**
 * Shared formatting helpers, XSS-safe escaping, and lightweight in-memory
 * historical series tracker (never mutates worldState save schema).
 */

export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function countryFlag(country) {
  const iso2 = country?.identity?.iso2;
  if (!iso2 || iso2.length !== 2) return '🏳';
  const upper = iso2.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '🏳';
  return [...upper].map((c) => String.fromCodePoint(c.charCodeAt(0) + 127397)).join('');
}

export function fmtCompactUsd(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(abs >= 1e11 ? 0 : 1)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(abs >= 1e8 ? 0 : 1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(0)}K`;
  return `${sign}$${Math.round(abs)}`;
}

export function fmtCompactNum(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(abs >= 1e8 ? 1 : 2)}M`;
  if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${Math.round(abs).toLocaleString()}`;
}

export function fmtPct(value, digits = 1, signed = false) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const prefix = signed && value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(digits)}%`;
}

export function fmtScore(value, digits = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return `${value.toFixed(digits)}`;
}

export function fmtDateShort(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '—';
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(date).toUpperCase();
}

export function fmtQuantityKg(kg) {
  if (!Number.isFinite(kg)) return '—';
  if (kg >= 1e9) return `${(kg / 1e9).toFixed(2)} Mt`;
  if (kg >= 1e6) return `${(kg / 1e6).toFixed(1)} kt`;
  return `${Math.round(kg).toLocaleString()} kg`;
}

export function relationTier(score) {
  if (!Number.isFinite(score)) return { label: 'Neutral', cls: '', color: '#B2BBC5' };
  if (score >= 60) return { label: 'Allied', cls: 'pos', color: '#63AE83' };
  if (score >= 25) return { label: 'Friendly', cls: 'pos', color: '#7FC09B' };
  if (score >= 5) return { label: 'Cordial', cls: 'blue', color: '#6C9BC8' };
  if (score > -10) return { label: 'Neutral', cls: '', color: '#B2BBC5' };
  if (score > -35) return { label: 'Strained', cls: 'warn', color: '#D6A34F' };
  return { label: 'Hostile', cls: 'danger', color: '#C96B68' };
}

export function tierClass(value, low = 35, high = 65) {
  if (!Number.isFinite(value)) return '';
  if (value >= high) return 'pos';
  if (value <= low) return 'neg';
  return 'warn';
}

export function meterClass(value, low = 35, high = 65) {
  if (!Number.isFinite(value)) return '';
  if (value >= high) return 'pos';
  if (value <= low) return 'danger';
  return 'warn';
}

export function ideologyLabel(value) {
  if (!Number.isFinite(value)) return 'Centrist';
  if (value <= -55) return 'Far Left';
  if (value <= -20) return 'Progressive';
  if (value < 20) return 'Centrist';
  if (value < 55) return 'Conservative';
  return 'Right Wing';
}

export function ideologyColor(value) {
  const palette = [
    [-100, '#C96B68'],
    [-50, '#D68658'],
    [0, '#D5AC68'],
    [50, '#6C9BC8'],
    [100, '#506FA0']
  ];
  const v = Math.max(-100, Math.min(100, Number.isFinite(value) ? value : 0));
  if (v <= -40) return palette[0][1];
  if (v <= -12) return palette[1][1];
  if (v < 12) return palette[2][1];
  if (v < 45) return palette[3][1];
  return palette[4][1];
}

export function formatYearTag(value, year, simulatedMonth) {
  if (value == null || !Number.isFinite(value)) return 'No data';
  if (simulatedMonth) return `${simulatedMonth} sim`;
  return year ? `${year} obs` : 'Obs';
}

/* --- In-memory historical series per country (for real trend charts) --- */
const MAX_POINTS = 60;
const seriesStore = new Map();

export function resetSeriesHistory() {
  seriesStore.clear();
}

export function recordCountrySnapshot(country, label) {
  if (!country) return;
  let store = seriesStore.get(country.id);
  if (!store) {
    store = [];
    seriesStore.set(country.id, store);
  }
  const existing = store[store.length - 1];
  if (existing && existing.label === label) return;
  store.push({
    label,
    gdp: Number.isFinite(country.economy?.gdp) ? country.economy.gdp : null,
    growth: Number.isFinite(country.economy?.growth) ? country.economy.growth : null,
    inflation: Number.isFinite(country.economy?.inflation) ? country.economy.inflation : null,
    unemployment: Number.isFinite(country.economy?.unemployment) ? country.economy.unemployment : null,
    treasury: Number.isFinite(country.economy?.fiscal?.treasuryStock) ? country.economy.fiscal.treasuryStock : null,
    debt: Number.isFinite(country.economy?.fiscal?.debtStock) ? country.economy.fiscal.debtStock : null,
    approval: Number.isFinite(country.government?.approval) ? country.government.approval : null,
    stability: Number.isFinite(country.government?.stability) ? country.government.stability : null,
    population: Number.isFinite(country.population?.total) ? country.population.total : null
  });
  if (store.length > MAX_POINTS) store.splice(0, store.length - MAX_POINTS);
}

export function getCountrySeries(countryId) {
  return seriesStore.get(countryId) || [];
}
