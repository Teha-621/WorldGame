/* Map fixes: antimeridian stripes, sharper borders, neighbour-safe colours. */

const DETAIL_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json';
const PALETTE = ['#4E7A8C', '#7A8F5A', '#A8825A', '#8A6F8F', '#A06666', '#5F8F7E'];

/* Make a ring continuous when it crosses the 180° meridian. */
function unwrapRing(ring) {
  let offset = 0;
  let crossed = false;
  const out = ring.map(([lon, lat], i) => {
    if (i > 0) {
      const step = lon - ring[i - 1][0];
      if (step > 180) { offset -= 360; crossed = true; }
      if (step < -180) { offset += 360; crossed = true; }
    }
    return [lon + offset, lat];
  });
  // A ring around the pole (Antarctica) does not close: close it along the pole.
  if (offset !== 0) {
    out.push([out[out.length - 1][0], -90], [out[0][0], -90], [...out[0]]);
  }
  return { ring: out, crossed, polar: offset !== 0 };
}

function fixGeometry(geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  let crossed = false;
  let polar = false;
  let fixed = polygons.map((polygon) => polygon.map((ring) => {
    const result = unwrapRing(ring);
    crossed ||= result.crossed;
    polar ||= result.polar;
    return result.ring;
  }));
  // Russia, Fiji: move the pieces on the far side next to the main body.
  if (crossed && !polar) {
    fixed = fixed.map((polygon) => {
      const outer = polygon[0];
      const mean = outer.reduce((sum, point) => sum + point[0], 0) / outer.length;
      return mean < -90 ? polygon.map((ring) => ring.map(([lon, lat]) => [lon + 360, lat])) : polygon;
    });
  }
  return { type: 'MultiPolygon', coordinates: fixed };
}

/* Returns the same countries (same IDs, so old saves still load) with
   50m borders, plus a background layer that fills holes such as Kosovo. */
export async function improveAtlas(features) {
  const byId = new Map();
  let base = [];
  try {
    const response = await fetch(DETAIL_URL);
    if (!response.ok) throw new Error(`Detail atlas failed (${response.status})`);
    const topology = await response.json();
    base = window.topojson.feature(topology, topology.objects.countries).features;
    for (const feature of base) {
      if (feature.id == null || !feature.geometry) continue;
      const id = String(feature.id).padStart(3, '0');
      const g = feature.geometry;
      const parts = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      byId.set(id, [...(byId.get(id) || []), ...parts]);
    }
  } catch (error) {
    console.warn('Using low-detail borders:', error);
  }
  return {
    features: features.map((feature) => {
      const parts = byId.get(feature.properties.id);
      const geometry = parts ? { type: 'MultiPolygon', coordinates: parts } : feature.geometry;
      return { ...feature, geometry: fixGeometry(geometry) };
    }),
    base: base.filter((f) => f.geometry).map((f) => ({ ...f, geometry: fixGeometry(f.geometry) }))
  };
}

/* Greedy graph colouring: neighbouring countries never share a colour. */
export function politicalColors(topology) {
  const geometries = topology.objects.countries.geometries;
  const neighbors = window.topojson.neighbors(geometries);
  const picks = [];
  const used = new Array(PALETTE.length).fill(0);
  geometries.forEach((_, i) => {
    const taken = new Set(neighbors[i].map((n) => picks[n]));
    const free = PALETTE.map((__, c) => c).filter((c) => !taken.has(c));
    const pool = free.length ? free : PALETTE.map((__, c) => c);
    picks[i] = pool.reduce((best, c) => (used[c] < used[best] ? c : best), pool[0]);
    used[picks[i]] += 1;
  });
  return new Map(geometries.map((g, i) => [String(g.id).padStart(3, '0'), PALETTE[picks[i]]]));
}

/* Zoom so the world fills the whole map width. */
export function showWorld(map) {
  map.invalidateSize();
  const zoom = Math.max(2, Math.ceil(Math.log2(map.getSize().x / 256) * 4) / 4);
  map.setView([25, 12], zoom);
}
