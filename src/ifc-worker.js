import { resolveLengthUnit } from './units.js';
// Upstream errors can contain private model strings: never forward raw diagnostics.
for (const key of ['log', 'info', 'warn', 'error', 'debug']) console[key] = () => {};
let api, model = -1, types, loading = false;
function release() {
  if (api && model >= 0) { try { api.CloseModel(model); } catch {} }
  model = -1;
  try { api?.Dispose(); } catch {}
  api = undefined;
}
self.onmessage = async ({ data }) => {
  if (data.type === 'properties') {
    if (!api || model < 0 || !Number.isInteger(data.id) || data.id <= 0) return;
    try {
      // Direct attributes retain references; only the selected entity's psets are expanded.
      const attributes = api.GetLine(model, data.id, false);
      const sets = await api.properties.getPropertySets(model, data.id, true, false);
      let warning;
      try {
        const typeSets = await api.properties.getPropertySets(model, data.id, true, true);
        for (const set of typeSets) if (!sets.some(existing => existing.expressID === set.expressID)) sets.push(set);
      } catch { warning = 'Some type-level property sets could not be read.'; }
      self.postMessage({ type: 'properties', request: data.request, id: data.id,
        entityType: api.GetNameFromTypeCode(attributes.type), attributes, sets, warning });
    } catch { self.postMessage({ type: 'propertyError', request: data.request, text: 'Properties could not be read for this entity.' }); }
    return;
  }
  if (data.type === 'close') { release(); self.close(); return; }
  if (data.type !== 'open' || loading) return;
  loading = true;
  try {
    types = await import('./vendor/web-ifc-api.js');
    api = new types.IfcAPI();
    api.SetWasmPath(new URL('./vendor/', import.meta.url).href, true);
    await api.Init(undefined, true);
    api.SetLogLevel(types.LogLevel.LOG_LEVEL_OFF);
    self.postMessage({ type: 'progress', text: 'Reading IFC and generating geometry…' });
    model = api.OpenModel(new Uint8Array(await data.file.arrayBuffer()), {
      COORDINATE_TO_ORIGIN: true, ALLOW_INCOMPATIBLE_SCHEMA_ALIASES: false,
    });
    if (model < 0 || !api.IsModelOpen(model)) throw new Error();
    const units = resolveLengthUnit(api, model, types);
    let count = 0;
    api.StreamAllMeshes(model, flat => {
      for (let i = 0; i < flat.geometries.size(); i++) {
        const placed = flat.geometries.get(i);
        if (placed.geomType && placed.geomType !== 0) continue;
        const geometry = api.GetGeometry(model, placed.geometryExpressID);
        try {
          const vertices = api.GetVertexArray(geometry.GetVertexData(), geometry.GetVertexDataSize()).slice();
          const indices = api.GetIndexArray(geometry.GetIndexData(), geometry.GetIndexDataSize()).slice();
          if (!vertices.length || !indices.length) continue;
          self.postMessage({ type: 'mesh', id: flat.expressID, vertices, indices,
            matrix: placed.flatTransformation, color: placed.color }, [vertices.buffer, indices.buffer]);
          count++;
        } finally { geometry.delete(); }
      }
    }, false); // Explicit source units: the main thread applies our verified scale exactly once.
    if (!count) throw new Error();
    self.postMessage({ type: 'done', count, schema: api.GetModelSchema(model), units });
    // Keep the worker/model alive for on-demand property queries.
  } catch {
    release();
    self.postMessage({ type: 'error', text: 'Could not load IFC solid geometry. The file may be malformed, unsupported, or exceed available memory.' });
    self.close();
  } finally { loading = false; }
};
