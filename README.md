# Offline IFC Viewer for Fedora Linux

A lightweight **v1.0 candidate** for viewing uncompressed local IFC files.
Everything runs on your computer: web-ifc/WASM, Three.js/WebGL 2 and a small
Python asset server. No IFC conversion, account, cloud service or native IFC
library is required. Dependencies remain pinned to the accepted architecture.

## Install and launch

Requires Python 3 and a WebGL 2 browser. Building also needs Node.js 22+ and npm.
On Fedora, install missing prerequisites and build once while online:

```bash
sudo dnf install python3 nodejs npm firefox
npm ci --ignore-scripts --no-audit --no-fund
npm run build
python3 scripts/install-launcher.py
```

Launch **Offline IFC Viewer** from the Fedora application menu, or run:

```bash
./launch.sh
```

After building, Internet, Node/npm and Playwright are unnecessary at runtime.
The menu entry uses a terminal to keep the server lifecycle visible. Close that
terminal or press Ctrl+C when finished; closing the browser tab alone does not
stop the server. Each launch uses a free port on `127.0.0.1`.

The menu entry points to the current installation. Rerun the installer after
moving the folder. It respects `XDG_DATA_HOME` and installs only for the current
user. Remove the entry with `python3 scripts/install-launcher.py --uninstall`.
For a portable runtime, keep `server.py`, `launch.sh` and `dist/` together; copy
`scripts/install-launcher.py` too if application-menu integration is wanted.
No file association or double-click IFC opening is installed.

## Use

- **Open IFC** or drop one `.ifc` anywhere in the window. Opening another file
  replaces the current model. **Clear / cancel** releases the geometry and worker.
- Left drag rotates, right drag pans, scroll zooms; **Fit model** restores framing
  and orbit around all visible objects and removes the custom pivot marker. Switch between perspective and orthographic
  cameras. Top/bottom,
  front/rear and left/right views follow the displayed axes: +Y up, +Z front,
  +X right. They are model-axis views, not inferred geographic directions.
- Click a surface to highlight its IFC entity and read attributes and property
  sets on demand. All geometry parts sharing that entity ID are selected.
  References are displayed as `#ID`; expand property sets for their nested data.
  Attributes/property values retain their original IFC representation and units.
  Ordinary selection never moves the camera.
- **Orbit around selection** sets the orbit target to the world-space bounding-box
  centre of all visible geometry parts of the selected entity. It recentres the
  view while retaining its direction and approximate zoom, so close-up rotation
  stays centred on the element.
- **Focus selection**, or **F** outside form controls, fits the selected entity and
  uses its centre as the orbit target. Both actions require a valid selection and
  support perspective and orthographic cameras.
- **Alt + left click** on a visible surface sets the exact hit point as the orbit
  pivot, marked by a small teal dot. It preserves the selection and zoom. Hidden
  and clipped surfaces are ignored. In measurement mode, Alt-click continues
  measurement instead of changing the pivot. Camera switching preserves the pivot;
  standard views retain the active pivot and inspection framing. Fit model resets
  this navigation state; replacing or clearing a model also removes the selection.
- **Hide selected**, **Isolate selected**, and **Show all** change visibility.
  Hidden or clipped surfaces cannot be selected or measured.
- Enable **Measure distance**, then click two visible surface points. Red markers
  and a segment show the straight-line distance in **metres**. A third click
  starts another measurement. Esc exits measurement; **Clear measurement** removes
  the result. There is no vertex/edge snapping or survey-accuracy guarantee.
- **Cross-section** enables one adjustable X, Y or Z clipping plane. Move its
  position through the model bounds or reverse the kept side. The cut is open,
  without a filled cap. Coordinates are relative to the centered display origin.
  Visibility and clipping changes clear measurements to avoid stale endpoints.

Geometry is explicitly loaded in source length units and scaled once using the
IFC project's declared unit. SI metre prefixes and conversion-based length units
(such as feet) are supported. Missing, unsupported or conflicting declarations
leave the geometry in source units and **disable measurement**. Unit conversion
is verified against authored models of known dimensions; it is never guessed
from the apparent size of a building.

## Privacy and security

IFC bytes and queried properties stay in browser/worker memory. There are no
uploads, model/filename logs, persistent model storage, analytics, external fonts,
CDNs, runtime APIs or service workers. The server binds only to `127.0.0.1`,
validates Host, serves a fixed asset allowlist and rejects uploads and directory
browsing. A restrictive CSP blocks external application connections. IFC strings
are inserted as text, never HTML. Browser-owned networking and extensions are
outside the application's control.

Original files are read only. Keep personal IFCs outside the repository. Models,
local configuration, dependencies and generated artifacts are ignored by Git.
Never force-add private inputs, screenshots, extracted data, traces or logs.

## Limitations

WebGL 2, module workers, import maps and WebAssembly are required. The CPU has no
application-level ADX requirement. Unsupported representations may render
incompletely even when a file opens; this is a viewer, not an IFC validator.
Only solid geometry and uncompressed `.ifc` are supported, not IFCZIP, IFCXML,
IFCX, non-solid annotations or multi-model federation. Large models may exhaust
browser memory or load slowly; loads stop after 120 seconds. Geometry is shifted
for display precision; georeferenced coordinate inspection is not provided.
Property expansion can be slow on complex relations; failures are reported
without logging model data. The cross-section has one plane and no cap; measurement
uses the displayed triangulated surfaces, with six decimal places shown rather
than an assertion of that accuracy. No editing or model export is included.

## Verification

```bash
npm run build
npm test
npm run test:units
TEST_BROWSER=firefox npm run test:browser
```

Playwright 1.56.1 is development-only. If its test browser is missing,
`npx playwright install firefox` requires Internet once. Browser tests use authored
synthetic geometry and block non-application requests. For optional private
acceptance, set `IFC_TEST_FILE` to an external local file; the test uses a generic
browser-side filename, checks the original unchanged, and saves no private
screenshots, contents, properties, hashes or traces. Results are generic pass/fail.
See [validation and limitations](docs/v1-validation.md) for the actual verification
record. The [Phase 1 evaluation](docs/technical-evaluation.md) is historical.

## License

Own code: [MIT](LICENSE). Runtime dependencies retain their licenses, including
Three.js MIT and web-ifc MPL-2.0. The build preserves unmodified dependency files,
full license texts, project notices and asset hashes in `dist/`. See
[third-party notices](THIRD-PARTY-NOTICES.md) before redistribution.
