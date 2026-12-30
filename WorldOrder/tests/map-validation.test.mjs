import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCountryFeatures, validateCountryFeatures } from '../src/validate.js';

const polygon = (id, name) => ({ type: 'Feature', properties: { id, name }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } });

test('accepts distinct countries with non-empty polygon geometry', () => {
  assert.deepEqual(validateCountryFeatures([polygon('616', 'Poland'), polygon('276', 'Germany')]), { valid: true, errors: [] });
});

test('normalizes TopoJSON numeric feature IDs into stable three-digit country keys', () => {
  const normalized = normalizeCountryFeatures([
    { type: 'Feature', id: 4, properties: { id: '', name: 'Afghanistan' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } },
    { type: 'Feature', id: '36', properties: { name: 'Australia' }, geometry: { type: 'MultiPolygon', coordinates: [[[[0, 0], [1, 0], [1, 1], [0, 0]]]] } }
  ]);
  assert.deepEqual(normalized.map((feature) => feature.properties.id), ['004', '036']);
  assert.equal(validateCountryFeatures(normalized).valid, true);
});

test('recovers IDs from source TopoJSON geometries when converted features omit them', () => {
  const features = [
    { type: 'Feature', properties: { id: '', name: 'Afghanistan' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } },
    { type: 'Feature', properties: { name: 'Australia' }, geometry: { type: 'MultiPolygon', coordinates: [[[[0, 0], [1, 0], [1, 1], [0, 0]]]] } }
  ];
  const normalized = normalizeCountryFeatures(features, [4, 36]);
  assert.deepEqual(normalized.map((feature) => feature.properties.id), ['004', '036']);
  assert.equal(validateCountryFeatures(normalized).valid, true);
});

test('rejects duplicate country identifiers', () => {
  const result = validateCountryFeatures([polygon('616', 'Poland'), polygon('616', 'Duplicate')]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes('Duplicate country ID')));
});

test('rejects missing IDs and malformed geometries', () => {
  const result = validateCountryFeatures([{ type: 'Feature', properties: { name: 'Unknown' }, geometry: { type: 'Point', coordinates: [0, 0] } }]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes('Invalid or missing ISO numeric ID')));
  assert.ok(result.errors.some((error) => error.includes('invalid geometry type')));
});

test('rejects an empty country dataset', () => {
  assert.deepEqual(validateCountryFeatures([]), { valid: false, errors: ['Country dataset is empty'] });
});
