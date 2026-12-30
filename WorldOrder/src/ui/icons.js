/**
 * Unified crisp SVG iconography for World Order.
 * Single consistent stroke weight (1.8) across all navigation, windows, and actions.
 */

const PATHS = {
  overview: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9.5 20v-6h5v6"/>',
  government: '<path d="M3 21h18"/><path d="M5 21V11"/><path d="M9.5 21V11"/><path d="M14.5 21V11"/><path d="M19 21V11"/><path d="M2.5 11h19L12 3z"/>',
  economy: '<path d="M3 20h18"/><path d="M6 16v-4"/><path d="M10.5 16V8"/><path d="M15 16v-6"/><path d="M19.5 16V5"/>',
  diplomacy: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 3.8 9A14 14 0 0 1 12 21a14 14 0 0 1-3.8-9A14 14 0 0 1 12 3z"/>',
  military: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  population: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.4 2.9-5.5 6.5-5.5s6.5 2.1 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16.5 14.7c2.7.3 5 1.9 5 4.8"/>',
  infrastructure: '<path d="M2 20h20"/><path d="M4 20V9l4-3 4 3v11"/><path d="M12 20V5l4-2 4 2v15"/><path d="M7 13h2"/><path d="M15 10h2"/><path d="M15 14h2"/>',
  technology: '<path d="M9 3h6"/><path d="M10 3v5.5L4.5 19A1.5 1.5 0 0 0 5.8 21h12.4a1.5 1.5 0 0 0 1.3-2L14 8.5V3"/><path d="M7 15h10"/>',
  news: '<path d="M4 20h15a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v12a2 2 0 0 1-1 1.7"/><path d="M8 8h10"/><path d="M8 12h6"/><path d="M8 16h8"/>',
  crisis: '<path d="M12 3 2.5 20h19L12 3z"/><path d="M12 9v5"/><circle cx="12" cy="17" r=".8" fill="currentColor"/>',
  projects: '<path d="m12 3 9 4.5-9 4.5-9-4.5L12 3z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/><path d="M3.5 7.5 2 11l3.5.5"/>',
  // UI Controls
  bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  search: '<circle cx="11" cy="11" r="7.5"/><path d="m20 20-3.8-3.8"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  target: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4"/><path d="M12 18v4"/><path d="M2 12h4"/><path d="M18 12h4"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  expand: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/>',
  pause: '<rect x="6" y="4" width="4" height="16" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" fill="currentColor" stroke="none"/>',
  play: '<path d="M6 4l14 8-14 8V4z" fill="currentColor" stroke="none"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  treasury: '<rect x="3" y="6" width="18" height="13" rx="1.5"/><path d="M3 10h18"/><circle cx="12" cy="14.5" r="1.5"/>',
  gdp: '<path d="m3 17 6-6 4 4 8-8"/><path d="M16 7h5v5"/>',
  approval: '<path d="M7 11v9H4v-9h3z"/><path d="M7 11l3.5-7a1.5 1.5 0 0 1 2.7.9V9h5.3a2 2 0 0 1 1.9 2.5l-1.4 6A2 2 0 0 1 17 19H7"/>',
  stability: '<path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7l-2.5 6a2.5 2.5 0 0 0 5 0L5 7z"/><path d="M19 7l-2.5 6a2.5 2.5 0 0 0 5 0L19 7z"/>',
  trade: '<path d="M4 8h13l-3-3"/><path d="M20 16H7l3 3"/>',
  markets: '<path d="M4 19h16"/><path d="M4 15l4-4 3 3 5-6 4 3"/>',
  budget: '<path d="M12 2v20"/><path d="M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  industry: '<path d="M2 20h20"/><path d="M4 20V10l5 3v-3l5 3V6h6v14"/>',
  parliament: '<path d="M4 20a8 8 0 0 1 16 0"/><path d="M7 20a5 5 0 0 1 10 0"/><circle cx="12" cy="18" r="1.3" fill="currentColor"/>',
  policy: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="1.5"/><path d="M3 10h18"/><path d="M8 3v4"/><path d="M16 3v4"/>',
  reform: '<path d="M12 3v18"/><path d="m5 8 7-5 7 5"/><path d="M5 16h14"/>',
  inbox: '<path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14l2 8v6H3v-6L5 5z"/>',
  save: '<path d="M5 3h11l3 3v15H5V3z"/><path d="M8 3v5h8V3"/><rect x="8" y="13" width="8" height="5"/>',
  load: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 19h16"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6z"/><path d="M9 3v15"/><path d="M15 6v15"/>',
  warning: '<path d="M12 3 2.5 20h19L12 3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r=".7" fill="currentColor"/>',
  crown: '<path d="m3 18 2-10 4.5 4L12 5l2.5 7L19 8l2 10H3z"/>',
  handshake: '<path d="m8 11 4 4 4-4"/><path d="M3 7h5l4 4 4-4h5"/><path d="M3 7v10h18V7"/>',
  road: '<path d="M6 20 9 4"/><path d="M18 20 15 4"/><path d="M12 6v2"/><path d="M12 11v2"/><path d="M12 16v2"/>',
  rail: '<rect x="6" y="3" width="12" height="13" rx="2"/><path d="M6 10h12"/><path d="m8 21 2-5"/><path d="m16 21-2-5"/>',
  power: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
  hospital: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8"/><path d="M8 12h8"/>',
  university: '<path d="m2 9 10-5 10 5-10 5-10-5z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5"/>',
  layers: '<path d="m12 3 9 4.5-9 4.5-9-4.5L12 3z"/><path d="m3 12.5 9 4.5 9-4.5"/>',
  // National security & public safety
  shield: '<path d="M12 22s8-3.8 8-10V5l-8-3-8 3v7c0 6.2 8 10 8 10z"/><path d="M9 11h6"/><path d="M9 15h6"/>',
  eye: '<path d="M2.5 12s4-6.8 9.5-6.8S21.5 12 21.5 12s-4 6.8-9.5 6.8S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  badge: '<path d="M12 3 4 7v5.5c0 4.3 3.3 7.6 8 8.5 4.7-.9 8-4.2 8-8.5V7l-8-4z"/><circle cx="12" cy="10.5" r="2.4"/><path d="M8 17.4c.9-1.9 2.3-2.4 4-2.4s3.1.5 4 2.4"/>',
  emergency: '<path d="M6 19h12"/><path d="M7 19v-5a5 5 0 0 1 10 0v5"/><path d="M12 3v2"/><path d="m5 6 1.5 1.5"/><path d="m19 6-1.5 1.5"/><path d="M4 22h16"/>',
  border: '<path d="M3 20V8l4-3 4 3v12"/><path d="M11 20V8l4-3 4 3v12"/><path d="M3 12h18"/><path d="M3 16h18"/>',
  scale: '<path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7l-2.5 6a2.5 2.5 0 0 0 5 0L5 7z"/><path d="M19 7l-2.5 6a2.5 2.5 0 0 0 5 0L19 7z"/><path d="M8 21h8"/>'
};

export function icon(name, size = 16, extraClass = '') {
  const path = PATHS[name] || (name === 'organizations' ? PATHS.handshake : PATHS.overview);
  return `<span class="ui-icon ${extraClass}" style="width:${size}px;height:${size}px" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg></span>`;
}

export function leaderSilhouetteSvg() {
  return `<svg viewBox="0 0 64 76" fill="none" aria-hidden="true">
    <circle cx="32" cy="24" r="12" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.5"/>
    <path d="M10 72c0-15 9-24 22-24s22 9 22 24" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5"/>
    <path d="M26 49l6 9 6-9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}
