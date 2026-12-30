/**
 * Shared helpers for the 19 expansion windows: country pickers, effect chips,
 * feedback normalisation and status tags. All values come from statecraft
 * overview functions — nothing here computes or invents statistics.
 */

import { esc, fmtCompactUsd, fmtPct } from '../format.js?v=35';
import { ledgerRow, ledgerList, noteLine, tag } from '../components.js?v=35';
import { formatMonth, nameOf } from './helpers.js?v=38';

export function resultFeedback(result, fallback = 'Done.') {
  if (!result) return { message: fallback, kind: 'ok', toast: true };
  if (result.ok === false || result.error) {
    return { message: result.reason || result.message || result.error || fallback, kind: 'err', toast: true };
  }
  return { message: result.message || fallback, kind: result.kind || 'ok', toast: true };
}

export function activeCountryId(ctx, st, key = 'countryId') {
  const id = st?.[key];
  if (id != null && id !== '' && ctx.world?.countries?.[String(id)]) return String(id);
  if (ctx.activeId && ctx.world?.countries?.[String(ctx.activeId)]) return String(ctx.activeId);
  const first = Object.keys(ctx.world?.countries || {})[0];
  return first ? String(first) : null;
}

export function countryName(ctx, id) {
  if (id == null) return '—';
  return ctx.world?.countries?.[String(id)]?.name || nameOf(ctx, id) || 'Unknown';
}

export function listCountries(ctx) {
  const countries = ctx.world?.countries || {};
  return Object.entries(countries)
    .map(([id, c]) => ({ id: String(id), name: c?.name || nameOf(ctx, id) || String(id) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function countrySelect(ctx, { selected = '', excludeId = null, noneLabel = '' } = {}) {
  const options = listCountries(ctx);
  const head = noneLabel ? `<option value="">${esc(noneLabel)}</option>` : '';
  const body = options
    .filter((item) => String(item.id) !== String(excludeId ?? ''))
    .map((item) => `<option value="${esc(item.id)}" ${String(item.id) === String(selected) ? 'selected' : ''}>${esc(item.name)}</option>`)
    .join('');
  return `<select class="gs-input" data-change="st-country" data-role="country-picker">${head}${body}</select>`;
}

export function formatUsd(value) {
  if (!Number.isFinite(Number(value)) || Number(value) === 0) return '$0';
  const n = Number(value);
  if (Math.abs(n) >= 1e6) return fmtCompactUsd(n);
  if (Math.abs(n) >= 1000) return `$${(n / 1000).toFixed(1)}k`;
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

export function formatUsdBn(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1000) return `$${(n / 1000).toFixed(2)}T`;
  return `$${n.toFixed(1)}B`;
}

export function labelize(key) {
  return String(key || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\bPct\b/g, '%')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

export function effectChips(effects) {
  if (!effects) return '<span class="muted">—</span>';
  let entries = [];
  if (Array.isArray(effects)) {
    entries = effects.map((entry) => {
      if (Array.isArray(entry)) return [entry[0], entry[1]];
      if (entry && typeof entry === 'object') return [entry.key || entry.label || entry.name || '', entry.value ?? entry.delta ?? entry.amount ?? ''];
      return [String(entry), ''];
    });
  } else if (typeof effects === 'object') {
    entries = Object.entries(effects);
  } else {
    return `<span class="muted">${esc(String(effects))}</span>`;
  }
  if (!entries.length) return '<span class="muted">—</span>';
  return entries.map(([k, v]) => {
    const num = Number(v);
    const sign = Number.isFinite(num) && num > 0 ? '+' : '';
    const shown = Number.isFinite(num) ? `${sign}${fmtPct(num, 2)}` : esc(String(v));
    return `<span class="tag">${esc(labelize(k))} ${esc(shown)}</span>`;
  }).join(' ');
}

const OK_STATUS = new Set(['approved', 'active', 'accepted', 'operating', 'completed', 'resolved', 'idle', 'confirmed', 'current', 'open', 'passed', 'member', 'ratified']);
const WARN_STATUS = new Set(['pending', 'open', 'negotiation', 'renegotiation', 'review', 'scheduled', 'proposed', 'submitted', 'deferred', 'warning']);
const BAD_STATUS = new Set(['rejected', 'cancelled', 'canceled', 'withdrawn', 'declined', 'terminated', 'expired', 'failed', 'suspended', 'missed', 'arrears']);

export function statusTag(status) {
  const key = String(status || '—').toLowerCase();
  const cls = BAD_STATUS.has(key) ? 'danger' : WARN_STATUS.has(key) ? 'warn' : OK_STATUS.has(key) ? 'ok' : '';
  return tag(String(status || '—').replace(/(^|[-_ ])([a-z])/g, (m, p, c) => `${p === '-' || p === '_' ? ' ' : p}${c.toUpperCase()}`), cls);
}

export function ledger(rows) {
  return rows.map(([k, v]) => ledgerRow(k, v)).join('');
}

export function historyBlock(entries, title = 'Recent record', limit = 12) {
  const list = Array.isArray(entries) ? entries.slice(0, limit) : [];
  if (!list.length) return `<p class="muted">No recorded decisions yet.</p>`;
  const rows = list.map((entry) => `<tr>
    <td class="mono">${esc(formatMonth(entry.month || entry.createdMonth || entry.decidedMonth || entry.startedMonth))}</td>
    <td>${esc(labelize(entry.type || entry.kind || 'event'))}</td>
    <td>${esc(entry.title || entry.label || entry.name || '—')}${entry.detail ? `<div class="muted">${esc(entry.detail)}</div>` : ''}</td>
  </tr>`);
  return `<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Month</th><th>Type</th><th>${esc(title)}</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

export function meterRow(label, value, { suffix = '%', max = 100, digits = 0 } = {}) {
  const n = Number.isFinite(Number(value)) ? Number(value) : 0;
  const pct = Math.max(0, Math.min(100, (n / max) * 100));
  const cls = pct >= 65 ? 'good' : pct >= 40 ? 'mid' : 'bad';
  return `<div class="meter-row">
    <span>${esc(label)}</span>
    <div class="meter"><div class="meter-fill ${cls}" style="width:${pct.toFixed(1)}%"></div></div>
    <b class="mono">${esc(`${n.toFixed(digits)}${suffix}`)}</b>
  </div>`;
}

export function note(text) {
  return text ? noteLine(text) : '';
}

export function signed(v, digits = 1) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return `${n > 0 ? '+' : ''}${n.toFixed(digits)}`;
}

export function safeArray(v) {
  return Array.isArray(v) ? v : [];
}
