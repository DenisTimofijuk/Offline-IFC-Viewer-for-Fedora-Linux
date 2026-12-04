# Offline IFC Viewer

Phase 1 proof of concept for Fedora Linux. Opens an uncompressed local `.ifc`
directly with WebAssembly and renders it with WebGL 2. Supports file picker,
drag/drop, orbit, pan, zoom, automatic fit, fit button, clear and cancel.

This is **not the finished viewer**. Orthographic/standard views, object
selection/properties, hide/isolate and distance measurement are deferred until
after the [technical evaluation](docs/technical-evaluation.md).

## Install and run

Requires Python 3, Firefox (recommended) or Chromium with WebGL 2. Building also
requires Node.js 22+ and npm. On Fedora, if missing:

```bash
sudo dnf install python3 nodejs npm firefox
npm ci --ignore-scripts --no-audit --no-fund
npm run build
./launch.sh
```

Dependency download needs Internet **once**. Afterwards `./launch.sh` requires
only Python, a browser and the built `dist/` folder. No npm, Internet connection,
CDN, native IFC library or conversion service is needed at runtime. Keep
`server.py`, `launch.sh` and `dist/` together when moving the installed viewer.
The build copies pinned assets and license texts locally and records their hashes
in `dist/vendor/manifest.json`. Do not run `npm update` as routine maintenance.

The launcher opens the browser and leaves a terminal running the loopback server.
Close that terminal or press Ctrl+C when finished; closing the browser tab alone
does not stop the server. Each launch chooses a free loopback port. Drop one IFC
onto the page or use **Open IFC**. Left drag rotates, right drag pans, scroll zooms.
A new file replaces the previous model. **Clear / cancel** releases model geometry
and terminates the parser worker. A slow load times out after 120 seconds.

Optional Fedora application menu entry, generated without changing system files:

```bash
python3 scripts/install-launcher.py
```

This registers a user menu launcher pointing to this project's current location;
rerun after moving the folder. To remove it, delete
`~/.local/share/applications/offline-ifc-viewer.desktop`.

## Privacy and limitations

IFC bytes remain in browser/worker memory. There is no upload route, filename or
model logging, persistent model storage, analytics, external font, API or runtime
network dependency. The Python server binds only to `127.0.0.1`, validates the
Host header and serves an explicit allowlist of built assets. It cannot serve
IFC files or the source project. A restrictive Content Security Policy blocks
external app connections. These guarantees concern this application; browser
extensions and browser-owned networking are outside its control.

Original files are read only. Keep private IFCs outside this project. Common IFC
extensions and test artifact directories are ignored by Git as a further guard;
never force-add private data. No model is included with the application.

Loading success does not establish that every IFC entity rendered correctly.
Some schemas/geometry may be unsupported, and very large models can exhaust
browser memory. The proof of concept renders solids only, uses a perspective
camera and provides no editing/exporting. See the evaluation for compatibility,
validation evidence and remaining work.

## Bounded verification

```bash
npm run build
npm test
TEST_BROWSER=firefox node tests/browser-smoke.mjs
IFC_TEST_FILE=/absolute/path/to/local-model.ifc TEST_BROWSER=firefox node tests/browser-smoke.mjs
```

Playwright is pinned as a development-only dependency. If its Firefox test browser
is absent, `npx playwright install firefox` requires Internet once. It is not
needed to run the application. Browser tests block all non-application requests;
they retain no screenshots, trace, properties, contents, model filename or hash.
When provided, the IFC stays outside the application tree and its original bytes
are checked unchanged. The test only prints generic pass/fail results. The Phase 1 run also passed in a
Linux network namespace with only loopback
and no Internet route. Interactive testing in the installed browser and visual
completeness review remain separate acceptance steps.
