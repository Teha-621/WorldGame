/**
 * Small shared derivation helpers used by the dedicated window modules.
 */

import { esc, fmtCompactUsd, fmtPct, fmtDateShort, getCountrySeries } from '../format.js?v=35';
import { AGREEMENT_TYPES, agreementDefinition } from '../../diplomacy.js?v=14';

export function formatMonth(monthStr) {
  if (!monthStr) return '—';
  const match = /^(\d{4})-(\d{2})/.exec(String(monthStr));
  if (!match) return String(monthStr);
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(date)
    .toUpperCase();
}

export function formatDate(value) {
  if (!value) return '—';
  if (/^\d{4}-\d{2}$/.test(value)) return formatMonth(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return fmtDateShort(value);
  return String(value);
}

export function pointsFor(countryId, field) {
  return getCountrySeries(countryId)
    .map((snapshot) => ({ label: snapshot.label, value: snapshot[field] }))
    .filter((point) => Number.isFinite(point.value));
}

export function nameOf(ctx, id) {
  if (id == null) return 'Unknown';
  return ctx.models.get(String(id))?.identity?.name || 'Unknown';
}

export function countryOf(ctx, id) {
  if (id == null) return null;
  return ctx.models.get(String(id)) || null;
}

export function agreementLabel(type) {
  return agreementDefinition(type)?.label || AGREEMENT_TYPES.find((entry) => entry[0] === type)?.[1] || type || 'Agreement';
}

export function agreementThreshold(type) {
  const catalog = agreementDefinition(type);
  if (catalog) return catalog.threshold;
  const found = AGREEMENT_TYPES.find((entry) => entry[0] === type);
  return found ? found[2] : 0;
}

export function fmtSignedPct(value, digits = 1) {
  if (!Number.isFinite(value)) return '—';
  return fmtPct(value, digits, true);
}

export function fmtPrice(market) {
  if (!market || !Number.isFinite(market.price)) return '—';
  const digits = market.price >= 1000 ? 0 : market.price >= 100 ? 1 : 2;
  return `$${market.price.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${market.unit || ''}`.trim();
}

export function severityLabel(severity) {
  switch (Number(severity)) {
    case 1: return 'Minor';
    case 2: return 'Moderate';
    case 3: return 'Serious';
    case 4: return 'Severe';
    case 5: return 'Catastrophic';
    default: return 'Unknown';
  }
}

export function describeEffectEntries(effects) {
  if (!effects || typeof effects !== 'object') return [];
  return Object.entries(effects)
    .filter(([, value]) => typeof value === 'number' && Number.isFinite(value) && value !== 0)
    .map(([key, value]) => {
      const sign = value > 0 ? '+' : '';
      const text = Math.abs(value) < 1 && Math.abs(value) >= 0.001 ? value.toFixed(3) : value.toFixed(Math.abs(value) >= 10 ? 0 : 2);
      switch (key) {
        case 'growth': return `Growth ${sign}${text} pts`;
        case 'inflation': return `Inflation ${sign}${text} pts`;
        case 'stability': return `Stability ${sign}${text}`;
        case 'approval': return `Approval ${sign}${text}`;
        case 'unemployment': return `Unemployment ${sign}${text} pts`;
        default: return `${key.replace(/([A-Z])/g, ' $1')} ${sign}${text}`;
      }
    });
}

export function effectTagsHtml(effects, cls) {
  const entries = describeEffectEntries(effects);
  if (!entries.length) return `<span class="tag">No modeled effect</span>`;
  return entries.map((text) => `<span class="tag ${cls}">${esc(text)}</span>`).join('');
}

export function sumValues(list, selector) {
  return list.reduce((total, item) => {
    const value = selector(item);
    return total + (Number.isFinite(value) ? value : 0);
  }, 0);
}

export function agreementPartnerIds(world, countryId) {
  const partnerIds = new Set();
  for (const agreement of world.diplomacy?.agreements || []) {
    if (!agreement.countryIds?.includes(String(countryId))) continue;
    for (const id of agreement.countryIds) {
      if (String(id) !== String(countryId)) partnerIds.add(String(id));
    }
  }
  return partnerIds;
}

export function fmtCostShare(cost, gdp) {
  if (!Number.isFinite(cost)) return '—';
  const pctText = Number.isFinite(gdp) && gdp > 0 ? ` (${fmtPct(cost * 100, 2)} of GDP)` : '';
  const usdText = Number.isFinite(gdp) && gdp > 0 ? ` — ${fmtCompactUsd(cost * gdp)}` : '';
  return `Cost ${fmtPct(cost * 100, 1)} of GDP${usdText}`;
}
