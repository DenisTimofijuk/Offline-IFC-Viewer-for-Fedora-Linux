import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { Vector3, Matrix4, Box3 } from 'three';
import { resolveLengthUnit } from '../src/units.js';
import { syntheticIfc } from './synthetic-ifc.mjs';
const require = createRequire(import.meta.url);
const types = require('web-ifc');

for (const unit of ['metre', 'millimetre', 'foot', 'unknown']) test(`IFC geometry and length declaration: ${unit}`, async () => {
  const api = new types.IfcAPI();
  await api.Init(undefined, true); api.SetLogLevel(types.LogLevel.LOG_LEVEL_OFF);
  const model = api.OpenModel(new TextEncoder().encode(syntheticIfc(unit)), { COORDINATE_TO_ORIGIN: true });
  try {
    const result = resolveLengthUnit(api, model, types);
    if (unit === 'unknown') { assert.equal(result.verified, false); return; }
    assert.equal(result.verified, true);
    const expectedFactor = { metre: 1, millimetre: .001, foot: .3048 }[unit];
    assert.equal(result.metresPerUnit, expectedFactor);
    const box = new Box3(); let count = 0;
    api.StreamAllMeshes(model, flat => {
      if (flat.expressID !== 25) return;
      for (let i = 0; i < flat.geometries.size(); i++) {
        const placed = flat.geometries.get(i), geometry = api.GetGeometry(model, placed.geometryExpressID);
        try {
          const vertices = api.GetVertexArray(geometry.GetVertexData(), geometry.GetVertexDataSize());
          const matrix = new Matrix4().fromArray(placed.flatTransformation);
          for (let j = 0; j < vertices.length; j += 6) box.expandByPoint(new Vector3(vertices[j], vertices[j + 1], vertices[j + 2]).applyMatrix4(matrix).multiplyScalar(result.metresPerUnit));
          count++;
        } finally { geometry.delete(); }
      }
    }, false);
    assert(count > 0);
    const dimensions = box.getSize(new Vector3()).toArray().sort((a, b) => a - b);
    dimensions.forEach((value, i) => assert(Math.abs(value - [2, 3, 4][i]) < 1e-5, 'Known dimensions differ from metres'));
    const psets = await api.properties.getPropertySets(model, 25, true, false);
    assert(psets.some(set => set.Name.value === 'Synthetic pset'));
    assert(psets.some(set => set.Name.value === 'Synthetic quantities'));
    const typeSets = await api.properties.getPropertySets(model, 25, true, true);
    assert(typeSets.some(set => set.Name.value === 'Synthetic type pset'));
  } finally { api.CloseModel(model); api.Dispose(); }
});

test('ambiguous and unsupported declarations disable measurement', () => {
  const fake = units => ({ GetLineIDsWithType: () => ({ size: () => 1, get: () => 1 }),
    GetLine: (_, id) => ({ 1: { UnitsInContext: { value: 2 } }, 2: { Units: units },
      3: { expressID: 3, type: types.IFCSIUNIT, UnitType: { value: 'LENGTHUNIT' }, Name: { value: 'METRE' }, Prefix: { value: 'UNKNOWN' } },
      4: { expressID: 4, type: types.IFCSIUNIT, UnitType: { value: 'LENGTHUNIT' }, Name: { value: 'METRE' }, Prefix: null } })[id] });
  for (const units of [[{ value: 3 }], [{ value: 4 }, { value: 4 }], []]) assert.equal(resolveLengthUnit(fake(units), 0, types).verified, false);
});
