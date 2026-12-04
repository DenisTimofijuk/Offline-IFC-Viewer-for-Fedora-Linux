# Project scope

Maintain a small, standalone, offline IFC viewer for Fedora Linux using plain
JavaScript, Three.js/WebGL 2, web-ifc/WASM and a Python standard-library asset
server. The architecture is accepted. Do not repeat technology comparisons,
add frameworks/backends/services/dependencies, or optimize hypothetical large
models. Implement only requested viewer functionality.

# Privacy and security

- Never publish personal IFCs, derived geometry/properties, model screenshots,
  traces, private project details, local filesystem paths, credentials or logs.
- Private acceptance input stays outside this repository. Read it only; never
  modify originals. Retain private test data only in process memory, discard it
  on completion, and print generic results rather than raw exceptions or values.
- Serve an explicit allowlist of local assets on 127.0.0.1 only. Keep Host
  validation, restrictive CSP, no upload endpoint and no request/model logging.
- No analytics, telemetry, CDN assets, remote APIs, model persistence or service
  workers. IFC strings are untrusted: render them through textContent, never HTML.
- Pin dependencies. Preserve upstream license texts and source links. Own code is
  MIT; do not imply that this overrides web-ifc's MPL-2.0 obligations.
- Use repository-local generic Git author/committer metadata. Review the exact
  staged tree and commit metadata before any public push. Never force-push.

# Implementation

Retain the model in a disposable worker while viewing, preserve entity IDs on
meshes and query properties only on demand. Keep rendering event driven. Dispose
workers, geometries, materials and measurement helpers on replacement/clear.
Unknown or ambiguous length units must disable measurement rather than guess.

# Bounded verification

Use targeted checks for changes, then one consolidated regression on the final
candidate. Reuse existing tests; do not build extra test infrastructure. Verify
measurements against synthetic known dimensions and SI/conversion-based IFC
units. For actual private IFCs, use the existing optional environment input with
no saved artifacts. Verify offline operation on Fedora in a network namespace
with loopback only. Do not repeat passing checks unless changes invalidate them.
Keep public synthetic fixture generation separate from private acceptance data.
Track processes started by tests and stop them in finally/cleanup handlers.

Prepare requested work on a branch and draft PR; report limitations honestly.
Do not merge or expand scope without instruction. Never claim completeness or
engineering accuracy based solely on a successful render.
