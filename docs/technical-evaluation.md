# Technical evaluation and Phase 1 checkpoint

> Historical Phase 1 record. The architecture was accepted; current behavior and
> verification are described in the README and v1-validation.md. Deferred-feature
> statements and estimates below refer to the earlier proof of concept.

Evaluated 2026-12-04 on Fedora 43, Intel Core i7-4790. This CPU's reported flags
include AVX2 but not ADX. No IfcOpenShell native binary was executed.

## Decision

Use **web-ifc WebAssembly + Three.js WebGL 2**, a plain browser interface and a
small Python standard-library server bound exclusively to `127.0.0.1`. Package
all runtime assets locally. The implementation is self-contained and contains
no private model data, external project assets or native Python IFC dependencies.

Adapting an existing viewer is feasible. For this infrequently used personal
tool, the inspected full viewers introduce more behavior to remove/audit than a
small interface around established libraries. This is a new application shell,
not a new IFC parser or geometry engine. Keep IFC-Lite's small Three.js example
as the fallback if actual user files expose web-ifc geometry problems. Revisit
That Open Components only if performance or inspection requirements grow.

## Candidates and evidence

| Candidate | Findings from inspected source | Decision |
| --- | --- | --- |
| [ifc-bcf-viewer](https://github.com/arsray146/ifc-bcf-viewer) | Closest ready-made viewer; Three.js + web-ifc, AGPL-3.0. The inspected page is about 1 MB of HTML/application code, with substantial BCF, editing and other functionality. Its page loads external fonts/CDN scripts and includes an analytics script. Core WASM is locally vendored. | Adaptable with removal of analytics/external loads and a local dependency audit, but not offline/private as delivered. Large retained surface for this task; not selected. |
| [engine_web-ifc](https://github.com/ThatOpen/engine_web-ifc) | MPL-2.0 parsing/geometry library, browser single-thread WASM and mesh/property APIs. Includes demonstration viewer sources, rather than a finished minimal desktop app. | Selected parser. Use its packaged WASM and API directly, with no native IFC dependency or scratch parser. |
| [engine_components](https://github.com/ThatOpen/engine_components) | MIT BIM component library. Inspected core 3.6.0 depends on Fragments, camera-controls, Three.js and web-ifc peers plus other libraries. IfcLoader converts IFC to Fragments in memory; offline use requires explicit local WASM/worker configuration rather than automatic hosted resolution. | Capable route to selection, hiding and measurements with less feature code, but more packages and integration/version coupling. No external pre-conversion is inherently required. Defer. |
| [ifc-lite](https://github.com/LTplus-AG/ifc-lite) | MPL-2.0 Rust/WASM engine. Main viewer is WebGPU-based and its current dependency list includes many optional capabilities and analytics SDKs. A separate small Three.js/WebGL example uses parser, geometry and data packages, with streaming, batching, picking and a property panel already implemented. | Full viewer not selected for minimal maintenance/older-GPU compatibility. The WebGL example is the strongest ready-made alternative and could save inspection/UI implementation work, at the cost of more parser/geometry/data packages. WebGPU is not mandatory for the engine. No comparative performance/geometry benchmark was run. |

Inspected upstream snapshots (repository main branches change; these are evaluation
anchors, not the application dependency versions):

- ifc-bcf-viewer: [`2e2269cb`](https://github.com/arsray146/ifc-bcf-viewer/tree/2e2269cb5c3f3d2f5478631a951388a453abab12).
- engine_web-ifc: [`7b7f9ee8`](https://github.com/ThatOpen/engine_web-ifc/tree/7b7f9ee8df121e88adfc9da3c95a7737604ee769).
- engine_components: [`6bedaa4a`](https://github.com/ThatOpen/engine_components/tree/6bedaa4a593d37092d5eb4e04992d09d3e98320d).
- ifc-lite: [`5bbaf245`](https://github.com/LTplus-AG/ifc-lite/tree/5bbaf245e98bf58d01f51c11f17030fef3e9ee62).

Key source checks: [viewer external loads](https://github.com/arsray146/ifc-bcf-viewer/blob/2e2269cb5c3f3d2f5478631a951388a453abab12/viewer/index.html),
[web-ifc build/runtime variants](https://github.com/ThatOpen/engine_web-ifc/blob/7b7f9ee8df121e88adfc9da3c95a7737604ee769/README.md),
[Components dependency manifest](https://github.com/ThatOpen/engine_components/blob/6bedaa4a593d37092d5eb4e04992d09d3e98320d/packages/core/package.json),
[IFC loader](https://github.com/ThatOpen/engine_components/blob/6bedaa4a593d37092d5eb4e04992d09d3e98320d/packages/core/src/fragments/IfcLoader/index.ts),
[IFC-Lite viewer manifest](https://github.com/LTplus-AG/ifc-lite/blob/5bbaf245e98bf58d01f51c11f17030fef3e9ee62/apps/viewer/package.json),
[IFC-Lite WebGL example](https://github.com/LTplus-AG/ifc-lite/tree/5bbaf245e98bf58d01f51c11f17030fef3e9ee62/examples/threejs-viewer).
Analytics dependencies alone do not prove every deployment sends telemetry; the
recommendation concerns the work required to audit and simplify these viewers.

## Reuse evaluation

A read-only review of a separate local prototype found useful patterns for
vendored Three.js/OrbitControls, local import maps, ray-based selection,
measurement interactions, bounded pixel ratio and rendering only on changes.
Its preconverted-model workflow did not meet direct arbitrary-IFC loading.
This project independently implements the applicable patterns and installs its
own pinned upstream libraries, without depending on another project's source,
assets, dependencies or model data.

## Implemented architecture

```text
Fedora launcher -> Python asset server (127.0.0.1, random free port)
               -> browser + local Three.js / OrbitControls
Local file picker / drop -> disposable worker -> local web-ifc JS + WASM
                                            -> mesh buffers -> WebGL 2
```

Runtime pins: `three@0.184.0`, `web-ifc@0.0.81`. These are deliberate fixed trial
versions, not a promise of universal compatibility. `package-lock.json` pins
package integrity. No bundler/framework is required: the build copies an explicit
asset list and license texts. Built runtime is approximately 10 MB on disk;
Node/npm and Playwright are build/test tools only. Runtime requirements are
Python 3 and a WebGL 2 browser. A per-user application menu installer is provided
but has not been run as part of this checkpoint.

The worker is single-threaded, avoiding SharedArrayBuffer/cross-origin isolation
and native x86 IFC dependencies. WASM instructions are translated by the browser;
there is no application-level ADX requirement. This removes the specific native
IfcOpenShell obstacle, not every possible browser/driver compatibility risk.
Rendering uses no WebGPU. The machine's CPU model alone does not identify its
active GPU or guarantee WebGL acceleration.

File bytes never go to the server. It serves only a fixed asset allowlist, rejects
foreign Host headers, provides no upload handler or directory browsing, and sets
a Content Security Policy allowing only local code/assets/connections. Upstream
parser console output is suppressed to avoid logging private entities. Models
are held in memory; there is no persistence, export, telemetry or service worker.
A new file or cancellation terminates the worker and disposes rendered meshes.
The parser closes its model after producing geometry. IFC data is never rewritten.

## Bounded verification results

Completed on the target Fedora/i7-4790 computer:

- Build and JavaScript syntax checks passed.
- Three server tests passed: built assets/WASM MIME/CSP/loopback binding;
  traversal, source, private and directory paths rejected; foreign Host and POST
  rejected.
- Playwright Firefox 142.0.1: startup, empty-file and malformed-file checks passed.
  This automated test browser is separate from the desktop-browser interactive
  acceptance check.
- One external local IFC, read without copying it into this project: drag/drop,
  nonempty rendered image, rotation, zoom, pan, fit and clear passed. A before/
  after in-memory byte hash confirmed the original file was unchanged.
- The browser harness blocked non-application requests. The final strengthened
  smoke test was also run inside a fresh Linux network namespace containing
  only loopback, with no external interface or Internet route; it passed. No
  external requests or
  uncaught browser errors were observed. It saved no private screenshots, traces,
  contents, property output, filenames or hashes. Browser image comparisons and
  source-file hashes existed only in test process memory.

The harness closes its browser and server in a finally block. Private models
and generated test artifacts are excluded from the repository.

**Full acceptance remains open:** the core proof of concept was tested on the
target computer with Internet unavailable in an isolated OS network namespace.
Interactive testing in a normal desktop browser, a visual geometry-completeness review against the original
model, and the deferred functional requirements remain. One file cannot establish
support for arbitrary IFCs. Do not equate render success with full IFC validation.

## Requirements checkpoint

| Requirement | Phase 1 state |
| --- | --- |
| Direct local IFC without pre-conversion | Implemented and tested with one actual user file |
| Drag/drop; rotation/zoom/pan; automatic fit | Implemented and browser-tested |
| Perspective camera | Implemented |
| Orthographic; top/front/side | Deferred |
| Object selection and IFC property inspection | Deferred; worker currently releases parser after geometry extraction |
| Hide/isolate | Deferred |
| Basic distance measurement | Deferred; units must be resolved and verified before labels are trusted |
| Malformed/unsupported-file errors | Empty/malformed cases tested; generic parser failures, empty geometry, worker errors and 120-second timeout handled |
| Entirely local assets and loopback serving | Implemented; automated network and server checks passed |
| Offline operation on target computer | Core smoke test passed with loopback only and no Internet route; interactive visual acceptance still pending |

## Compatibility limits and remaining effort

- WebGL 2, module workers, import maps and WebAssembly support are required.
  A browser graphics failure produces an error; no native/GPU fallback is bundled.
  Software rendering may work but can be slow. Hardware-accelerated rendering and
  memory ceilings have not been benchmarked.
- Expected web-ifc schema families include IFC2X3, IFC4 and IFC4X3; broad schema
  support is not demonstrated by this single-file test. Incompatible schema alias
  fallback is explicitly disabled. No IFCZIP/IFCXML/IFCX or proprietary formats.
- Solid meshes only; non-solid annotations/curves, representation variants,
  materials/transparency and some complex BREP/boolean entities may be absent or
  imperfect. A partially supported file can render without a detailed omission
  inventory. No completeness or engineering-accuracy claim is made.
- Each placed geometry currently becomes a separate Three.js mesh. Large/federated
  models can be slow or exhaust memory; there is no batching, instancing or BVH.
  Keep this simple until a real file demonstrates a need. Loading is cancellable
  and bounded by a 120-second timeout; no hard file-size guarantee is offered.
- Georeferencing is shifted for display precision; the source is unchanged.
  World-coordinate display and measurement-unit mapping are not yet exposed.
- Future inspection should retain a worker-owned model, preserve express IDs on
  meshes and request properties on demand. Escape all property text via DOM
  textContent. Do not put IFC strings into HTML or console output.

Estimated remaining focused implementation/verification effort, assuming the
current engine renders the owner's files acceptably:

| Work | Estimate |
| --- | --- |
| Orthographic camera and standard views with robust fitting | 2–3 hours |
| Selection, on-demand attributes/property sets and hide/isolate | 4–6 hours |
| Surface-to-surface two-point measurement with verified units and visible endpoints | 3–5 hours |
| Lifecycle/error polish, repeat-load checks and final offline Fedora acceptance | 2–4 hours |
| Total | **11–18 hours (roughly 2–3 focused working days)** |

Precise snapping, comprehensive schema validation, large-model optimization and
unsupported geometry repair are outside that estimate. Parser incompatibilities
would require a bounded comparison with IFC-Lite's WebGL example before further
work. Phase 1 stops here, before expanding functionality.
