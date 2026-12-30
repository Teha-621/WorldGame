/**
 * Theme-matched, zero-dependency inline SVG charts for grand strategy windows.
 * Renders crisply at any DPI, offline-safe, matching the slate/brass palette.
 */

import { esc, ideologyColor } from './format.js?v=35';

/**
 * Clean line/area chart for real simulation series.
 */
export function renderLineChartSvg(points, {
  width = 480,
  height = 165,
  color = '#D5AC68',
  formatValue = (v) => v.toFixed(1),
  unitLabel = '',
  emptyMessage = 'Advance simulation time to populate trend data.'
} = {}) {
  const valid = (points || []).filter((p) => Number.isFinite(p?.value));
  if (valid.length < 2) {
    const single = valid[0];
    return `<div class="empty-box" style="padding:26px 14px">
      <p style="font-size:11.5px;color:var(--text-secondary)">${single ? `Latest: <b class="mono gold">${esc(formatValue(single.value))}</b> (${esc(single.label)}). ` : ''}${esc(emptyMessage)}</p>
    </div>`;
  }

  const padL = 56;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const vals = valid.map((p) => p.value);
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  if (Math.abs(max - min) < 1e-9) {
    const pad = Math.abs(min) * 0.05 || 1;
    min -= pad;
    max += pad;
  } else {
    const pad = (max - min) * 0.12;
    min -= pad;
    max += pad;
  }

  const xAt = (i) => padL + (i / (valid.length - 1)) * innerW;
  const yAt = (v) => padT + innerH - ((v - min) / (max - min)) * innerH;

  const linePath = valid.map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(p.value).toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${xAt(valid.length - 1).toFixed(1)},${(padT + innerH).toFixed(1)} L${xAt(0).toFixed(1)},${(padT + innerH).toFixed(1)} Z`;

  const gridTicks = [0, 0.5, 1].map((t) => {
    const v = min + (max - min) * t;
    const y = yAt(v).toFixed(1);
    return `<line class="chart-grid-line" x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}"/>
      <text class="chart-axis-text" x="${padL - 8}" y="${Number(y) + 3}" text-anchor="end">${esc(formatValue(v))}</text>`;
  }).join('');

  const last = valid[valid.length - 1];
  const gradId = `cg-${Math.random().toString(36).slice(2, 8)}`;

  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(unitLabel || 'Trend chart')}">
    <defs>
      <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${color}" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="${color}" stop-opacity="0.02"/>
      </linearGradient>
    </defs>
    ${gridTicks}
    <path d="${areaPath}" fill="url(#${gradId})"/>
    <path d="${linePath}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${xAt(valid.length - 1).toFixed(1)}" cy="${yAt(last.value).toFixed(1)}" r="3.5" fill="${color}" stroke="#1F2935" stroke-width="1.5"/>
    <text class="chart-axis-text" x="${padL}" y="${height - 7}" text-anchor="start">${esc(valid[0].label)}</text>
    <text class="chart-axis-text" x="${width - padR}" y="${height - 7}" text-anchor="end">${esc(last.label)}</text>
  </svg>`;
}

/**
 * Horizontal comparative bar chart (e.g. Revenue vs Expenditure, Sector Comparison).
 */
export function renderBarCompareSvg(bars, { width = 460, formatValue = (v) => String(v) } = {}) {
  const valid = (bars || []).filter((b) => Number.isFinite(b.value));
  if (!valid.length) return '<p class="note-line">Insufficient baseline data for comparison.</p>';
  const max = Math.max(...valid.map((b) => Math.abs(b.value)), 1e-6);
  const rowH = 28;
  const height = valid.length * rowH + 8;
  const labelW = 115;
  const valW = 86;
  const barW = width - labelW - valW - 14;

  const rows = valid.map((b, i) => {
    const y = i * rowH + 6;
    const w = Math.max(2, (Math.abs(b.value) / max) * barW);
    return `<text x="0" y="${y + 13}" fill="#B2BBC5" font-size="11" font-family="Inter, sans-serif">${esc(b.label)}</text>
      <rect x="${labelW}" y="${y + 2}" width="${barW}" height="14" rx="1" fill="#273342" stroke="#526071" stroke-width="0.6"/>
      <rect x="${labelW}" y="${y + 2}" width="${w.toFixed(1)}" height="14" rx="1" fill="${b.color || '#6C9BC8'}"/>
      <text x="${width}" y="${y + 13}" text-anchor="end" fill="#F0F2F4" font-size="11" font-weight="600" font-family="JetBrains Mono, monospace">${esc(formatValue(b.value))}</text>`;
  }).join('');

  return `<svg viewBox="0 0 ${width} ${height}" role="img">${rows}</svg>`;
}

/**
 * Parliamentary hemicycle seat visualization colored by party ideology.
 * Real seat allocation computed from party.supportPct (100 total seat dots).
 */
export function renderParliamentHemicycleSvg(parties, totalSeats = 100) {
  if (!Array.isArray(parties) || !parties.length) {
    return `<div class="empty-box" style="padding:24px 12px">
      <p>No political parties registered yet. Form parties below to populate the parliament chamber.</p>
    </div>`;
  }

  const ordered = [...parties].sort((a, b) => (a.ideology ?? 0) - (b.ideology ?? 0));
  const totalPct = ordered.reduce((s, p) => s + (Number.isFinite(p.supportPct) ? p.supportPct : 0), 0) || 1;
  const seatAssignments = [];
  let remaining = totalSeats;

  ordered.forEach((party, idx) => {
    const share = (party.supportPct || 0) / totalPct;
    const seats = idx === ordered.length - 1 ? remaining : Math.round(share * totalSeats);
    const clamped = Math.max(0, Math.min(remaining, seats));
    remaining -= clamped;
    const color = party.color || ideologyColor(party.ideology);
    for (let i = 0; i < clamped; i++) {
      seatAssignments.push({ color, party: party.name });
    }
  });

  // Arrange seats on concentric arcs (5 rows)
  const cx = 210;
  const cy = 195;
  const rows = [
    { r: 78, count: 12 },
    { r: 102, count: 16 },
    { r: 126, count: 20 },
    { r: 150, count: 24 },
    { r: 174, count: 28 }
  ];

  const coords = [];
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const t = row.count === 1 ? 0.5 : i / (row.count - 1);
      const angle = Math.PI - t * Math.PI;
      coords.push({
        angle,
        x: cx + Math.cos(angle) * row.r,
        y: cy - Math.sin(angle) * row.r
      });
    }
  }
  // Sort left-to-right across the arc so party blocs sit contiguously
  coords.sort((a, b) => b.angle - a.angle);

  const dots = coords.slice(0, totalSeats).map((pt, i) => {
    const seat = seatAssignments[i] || { color: '#435164', party: 'Vacant' };
    return `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="7" fill="${seat.color}" stroke="#1F2935" stroke-width="1"><title>${esc(seat.party)}</title></circle>`;
  }).join('');

  const legend = ordered.map((party) => {
    const color = party.color || ideologyColor(party.ideology);
    const seats = Math.round(((party.supportPct || 0) / totalPct) * totalSeats);
    return `<span class="hemicycle-legend-item"><span class="party-swatch" style="background:${color}"></span>${esc(party.name)} <b class="mono">${seats}</b></span>`;
  }).join('');

  return `<div class="hemicycle-wrap">
    <svg viewBox="0 0 420 212" role="img" aria-label="Parliament seat distribution">
      <path d="M126,195 A84,84 0 0,1 294,195" fill="none" stroke="rgba(213,172,104,0.2)" stroke-width="1" stroke-dasharray="3 4"/>
      ${dots}
      <text x="${cx}" y="182" text-anchor="middle" fill="#D5AC68" font-family="Cinzel, Georgia, serif" font-size="14" font-weight="700">${totalSeats}</text>
      <text x="${cx}" y="198" text-anchor="middle" fill="#8895A4" font-family="Inter, sans-serif" font-size="9.5" letter-spacing="1.8">CHAMBER SEATS</text>
    </svg>
    <div class="hemicycle-legend">${legend}</div>
  </div>`;
}

/**
 * Compact circular radial gauge (used in Military Readiness & Defense Infra).
 */
export function renderGaugeSvg(value, { label = '', color = '#6C9BC8', size = 104 } = {}) {
  const safeVal = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  const r = 40;
  const c = 2 * Math.PI * r;
  const dash = (safeVal / 100) * c;
  return `<div style="display:flex;flex-direction:column;align-items:center;gap:4px">
    <svg width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${esc(label)}">
      <circle cx="50" cy="50" r="${r}" fill="none" stroke="#273342" stroke-width="8"/>
      <circle cx="50" cy="50" r="${r}" fill="none" stroke="${color}" stroke-width="8"
        stroke-dasharray="${dash.toFixed(1)} ${c.toFixed(1)}"
        stroke-linecap="butt" transform="rotate(-90 50 50)"/>
      <text x="50" y="50" text-anchor="middle" dominant-baseline="central" fill="#F0F2F4" font-family="JetBrains Mono, monospace" font-size="17" font-weight="700">${Number.isFinite(value) ? safeVal.toFixed(0) : '—'}</text>
    </svg>
    <span style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--text-secondary);font-weight:600">${esc(label)}</span>
  </div>`;
}
