/** Validate a single normalized country feature collection before it is rendered. */
export function normalizeCountryFeatures(features, topologyIds = []) {
  if (!Array.isArray(features)) return features;
  return features.map((feature, index) => {
    if (!feature || typeof feature !== 'object') return feature;
    const candidates = [feature.properties?.id, feature.id, topologyIds[index]];
    const rawId = candidates.find((candidate) => /^\d{1,3}$/.test(String(candidate ?? '').trim()))
      ?? candidates.find((candidate) => String(candidate ?? '').trim())
      ?? '';
    const id = /^\d{1,3}$/.test(String(rawId ?? '')) ? String(rawId).padStart(3, '0') : String(rawId ?? '');
    return { ...feature, properties: { ...(feature.properties || {}), id } };
  }).filter(feature => feature?.properties?.id && /^\d{3}$/.test(feature.properties.id));
}

export function validateCountryFeatures(features) {
  const errors = [];
  if (!Array.isArray(features) || features.length === 0) return { valid: false, errors: ['Country dataset is empty'] };
  const ids = new Set();
  for (const feature of features) {
    const id = feature?.properties?.id;
    const name = feature?.properties?.name;
    if (typeof id !== 'string' || !/^\d{3}$/.test(id)) errors.push(`Invalid or missing ISO numeric ID: ${String(id)}`);
    else if (ids.has(id)) errors.push(`Duplicate country ID: ${id}`);
    else ids.add(id);
    if (typeof name !== 'string' || !name.trim()) errors.push(`Country ${String(id)} has no name`);
    const geometry = feature?.geometry;
    if (!geometry || !['Polygon', 'MultiPolygon'].includes(geometry.type)) errors.push(`Country ${String(id)} has invalid geometry type`);
    else if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length === 0) errors.push(`Country ${String(id)} has empty geometry`);
  }
  return { valid: errors.length === 0, errors };
}
