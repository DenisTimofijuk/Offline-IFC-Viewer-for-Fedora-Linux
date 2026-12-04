// A disposable worker owns each WASM heap. No IFC contents enter logs or storage.
// Suppress upstream diagnostics, which may contain model data.
for (const key of ['log', 'info', 'warn', 'error', 'debug']) console[key] = () => {};
self.onmessage = async ({ data }) => {
  let api, model;
  try {
    const { IfcAPI, LogLevel } = await import('./vendor/web-ifc-api.js');
    api = new IfcAPI();
    api.SetWasmPath(new URL('./vendor/', import.meta.url).href, true);
    await api.Init(undefined, true); // Single thread: no SharedArrayBuffer / CPU-specific native binary.
    api.SetLogLevel(LogLevel.LOG_LEVEL_OFF);
    self.postMessage({ type: 'progress', text: 'Reading IFC and generating geometry…' });
    model = api.OpenModel(new Uint8Array(await data.arrayBuffer()), {
      COORDINATE_TO_ORIGIN: true,
      ALLOW_INCOMPATIBLE_SCHEMA_ALIASES: false,
    });
    if (model < 0 || !api.IsModelOpen(model)) throw new Error();
    const schema = api.GetModelSchema(model);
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
          self.postMessage({ type: 'mesh', vertices, indices,
            matrix: placed.flatTransformation, color: placed.color,
          }, [vertices.buffer, indices.buffer]);
          count++;
        } finally { geometry.delete(); }
      }
    });
    if (!count) {
      self.postMessage({ type: 'error', text: 'No renderable solid geometry. The IFC may be unsupported, malformed, or contain only non-solid entities.' });
    } else {
      self.postMessage({ type: 'done', count, schema });
    }
  } catch {
    self.postMessage({ type: 'error', text: 'Could not load IFC. It may be malformed, use an unsupported schema or geometry, or exceed available memory. Clear and try a smaller file.' });
  } finally {
    if (api && model >= 0) { try { api.CloseModel(model); } catch {} }
    self.close();
  }
};
