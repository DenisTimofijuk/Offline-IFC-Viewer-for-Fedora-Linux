# v1.0 candidate validation

This record covers the existing lightweight offline architecture. No framework,
backend service, native IFC dependency or additional npm dependency was added.
The worker retains the IFC until clear/replacement, and selection triggers
on-demand attribute, occurrence/type property-set and quantity queries.

## Checks

Final consolidated regression **passed** on 2026-12-04 on Fedora 43 with an
Intel Core i7-4790, using cached Playwright Firefox 142.0.1. The build, five Python
checks, five Node unit/geometry checks, synthetic browser integration and actual
local IFC acceptance all passed inside a loopback-only network namespace. No
external or upload requests or uncaught browser errors were observed. The input
IFC was unchanged. All owned test browsers and servers exited; no private test
artifacts were retained. No further code changes followed this regression.

The bounded regression consists of:

- Five Python checks for server asset allowlisting, WASM MIME/CSP/loopback,
  private/traversal paths, foreign Host/upload rejection, and the menu installer's
  quoting, desktop validity, missing-build handling and uninstall behavior.
- Five Node checks using authored public IFC data. Metre, millimetre and
  conversion-based foot declarations produce a 2 × 3 × 4 m prism within 0.00001 m
  at mesh bounds, independent of screen clicks. Missing, unsupported and ambiguous
  units disable measurement. Occurrence/type property sets and quantities are
  queried from the same fixtures.
- One Firefox integration run covering perspective/orthographic cameras, all six
  standard views, entity picking/highlighting, lazy safe properties, hide/isolate/
  show, a known 1 m surface measurement, adjustable/reversible clipping, navigation,
  idle rendering and worker cleanup on replacement/cancellation. The screen-click
  measurement allows 0.02 m pointer-pixel tolerance at the fixed test viewport;
  the precise unit/geometry conversion is checked separately above.
- Optional actual local IFC acceptance on the target Fedora computer: direct
  load/drop, cameras, clipping, selection, on-demand properties, visibility and
  clear; the original is checked unchanged. Private properties and pixels are not copied into test results. No private
  screenshots, traces, filenames, hashes or extracted properties are saved/logged.

The integration test blocks non-application requests. The final regression runs
inside an isolated Linux network namespace containing only loopback, without an
Internet route, leaving the host's normal connection unchanged. It uses cached
Playwright Firefox on the Fedora target. Tests close owned browsers and servers
in finally blocks. Three in-memory screenshots of public synthetic geometry
check highlighting and clipping; private acceptance uses none.

The per-user application-menu entry and local icon are installed on the target
and pass desktop-file-validate. The integration harness exercises launch.sh with
--no-browser so it can own and reliably stop the server. Interactive menu opening
in a normal desktop session remains a user workflow rather than a headless test.

## Actual limitations

- Solid uncompressed IFC geometry only. Parser support and geometry completeness
  are not guaranteed for every schema/representation or exporter. Large files
  can exhaust browser memory; loading has a 120-second timeout.
- A single selected entity, a single clipping plane and one two-point measurement
  at a time. No filled section cap, snapping, editing, export, federation, walk
  mode, model persistence or automatic file association.
- Measurements are straight-line distances on rendered triangulated surfaces,
  displayed in metres. Only verified SI metre prefixes and conversion-based length
  units are accepted. Unknown/ambiguous declarations disable measurement. Shown
  decimal places are not a claim of click, tessellation or engineering accuracy.
- Property values retain their own IFC representation and units. Nested references
  in attributes are shown as IDs; expanded psets/quantities use a simple textual
  panel. Complex relations can be slow or unsupported; errors are shown generically.
- Geometry is centered for display. Standard views use model axes, not geographic
  north or inferred building facades. Browser/driver WebGL 2 support is required;
  this project introduces no native ADX-dependent IFC code.
- Application offline/network controls do not govern browser extensions or
  browser-owned services outside the page. No browser binary is bundled.

See the README for usage, AGENTS.md for bounded development/privacy rules and
THIRD-PARTY-NOTICES.md for retained dependency licensing obligations.
