/**
 * Shared presentational builders matching the styles.css contract.
 * Every helper returns an HTML string; dynamic text is escaped by callers
 * or by the helper itself where noted.
 */

import { icon } from './icons.js?v=35';
import { esc } from './format.js?v=35';

export function sectionBlock(title, body, { iconName = '', meta = '' } = {}) {
  return `<section class="section-block">
    <div class="section-head">
      <h3>${iconName ? icon(iconName, 13) : ''}${esc(title)}</h3>
      ${meta ? `<span class="section-head-meta">${esc(meta)}</span>` : ''}
    </div>
    <div class="section-body">${body}</div>
  </section>`;
}

export function statTile({ label, value, sub = '', accent = '', valueClass = '' }) {
  return `<div class="stat-tile ${accent ? `accent-${accent}` : ''}">
    <div class="stat-tile-label">${esc(label)}</div>
    <div class="stat-tile-value ${valueClass}">${esc(value)}</div>
    ${sub ? `<div class="stat-tile-sub">${esc(sub)}</div>` : ''}
  </div>`;
}

export function statGrid(tiles, cols = 4) {
  return `<div class="grid-${cols}">${tiles.map(statTile).join('')}</div>`;
}

/** valueHtml must already be safe HTML. */
export function ledgerRow(key, valueHtml) {
  return `<div class="ledger-row"><span class="ledger-key">${esc(key)}</span><span class="ledger-val">${valueHtml}</span></div>`;
}

export function ledgerList(rows) {
  return `<div>${rows.map((row) => ledgerRow(row.key, row.value)).join('')}</div>`;
}

export function meterBlock({ label, value, pct, cls = '', valueText = '' }) {
  const safePct = Number.isFinite(pct) ? pct : value;
  const width = Number.isFinite(safePct) ? Math.max(0, Math.min(100, safePct)) : 0;
  const text = valueText || (typeof value === 'string' ? value : Number.isFinite(value) ? Number(value).toFixed(1) : '—');
  return `<div class="meter-block">
    <div class="meter-head"><span class="meter-label">${esc(label)}</span><span class="meter-val">${esc(text)}</span></div>
    <div class="meter-track"><div class="meter-fill ${cls}" style="width:${width.toFixed(1)}%"></div></div>
  </div>`;
}

export function tag(text, cls = '') {
  return `<span class="tag ${cls}">${esc(text)}</span>`;
}

export function dataTable(headers, rowsHtml, { className = '' } = {}) {
  const head = headers.map((header) => {
    const label = typeof header === 'string' ? header : header.label;
    const right = typeof header === 'object' && header.right ? ' class="right"' : '';
    return `<th${right}>${esc(label)}</th>`;
  }).join('');
  return `<div class="data-table-wrap"><table class="data-table ${className}"><thead><tr>${head}</tr></thead><tbody>${rowsHtml.join('')}</tbody></table></div>`;
}

/**
 * Range slider wired through the window manager's delegated input/change
 * handlers. `data-slider` maps to a handler name, `data-out` to the element
 * updated live while dragging.
 */
export function sliderControl({ name, label, min, max, step = 1, value, suffix = '', out, disabled = false, base = 1 }) {
  const actual = Number.isFinite(Number(value)) ? Number(value) : 0;
  const outKey = out || name;
  return `<div class="slider-control">
    <div class="slider-head"><span>${esc(label)}</span><b data-slider-out="${esc(outKey)}">${esc(String(actual))}${esc(suffix)}</b></div>
    <input class="gs-slider" type="range" data-slider="${esc(name)}" data-out="${esc(outKey)}" data-suffix="${esc(suffix)}" data-base="${esc(String(base))}" min="${esc(String(min))}" max="${esc(String(max))}" step="${esc(String(step))}" value="${esc(String(actual))}" ${disabled ? 'disabled' : ''}>
  </div>`;
}

export function ministryRow({ key, label, share, amount, max = 100 }) {
  const pct = Number.isFinite(share) ? Math.round(share * 1000) / 10 : 0;
  return `<div class="ministry-row">
    <span class="ministry-name">${esc(label)}</span>
    <input class="gs-slider" type="range" data-slider="ministry" data-ministry="${esc(key)}" data-out="ministry-${esc(key)}" data-suffix="%" min="0" max="${esc(String(max))}" step="1" value="${esc(String(Math.round(pct)))}">
    <span class="ministry-pct" data-slider-out="ministry-${esc(key)}">${esc(String(Math.round(pct)))}%</span>
    <span class="ministry-amt">${esc(amount || '—')}</span>
  </div>`;
}

export function segGroup(items, activeValue, { action, param = 'value' } = {}) {
  return `<div class="seg-group">${items.map((item) => {
    const active = String(item.value) === String(activeValue);
    return `<button class="seg-btn ${active ? 'active' : ''}" data-action="${esc(action)}" data-${esc(param)}="${esc(String(item.value))}">${esc(item.label)}</button>`;
  }).join('')}</div>`;
}

export function optionCards(items, activeValue, { action, param = 'value' } = {}) {
  return `<div class="option-card-grid">${items.map((item) => {
    const active = item.value !== undefined && String(item.value) === String(activeValue);
    return `<button class="option-card ${active ? 'active' : ''}" data-action="${esc(action)}" ${item.value !== undefined ? `data-${esc(param)}="${esc(String(item.value))}"` : ''} ${item.disabled ? 'disabled' : ''}>
      <strong>${esc(item.title)}</strong>
      ${item.subtitle ? `<span>${esc(item.subtitle)}</span>` : ''}
    </button>`;
  }).join('')}</div>`;
}

export function emptyBox(iconName, title, text) {
  return `<div class="empty-box">
    ${icon(iconName, 34)}
    <h4>${esc(title)}</h4>
    <p>${esc(text)}</p>
  </div>`;
}

export function noteLine(text) {
  return `<p class="note-line">${esc(text)}</p>`;
}

export function feedbackBar(message, kind = '') {
  return `<div class="feedback-bar ${kind === 'ok' ? 'is-ok' : kind === 'err' ? 'is-err' : ''}">${esc(message)}</div>`;
}

export function cohortBar(segments) {
  return `<div class="cohort-bar">${segments.map((segment) => `<div class="cohort-seg" title="${esc(segment.label)}" style="width:${Math.max(0, segment.pct).toFixed(1)}%;background:${segment.color}">${segment.pct >= 12 ? esc(`${Math.round(segment.pct)}%`) : ''}</div>`).join('')}</div>`;
}
