# Third-party software

The project's own source code is MIT licensed (see LICENSE). Dependencies retain
their respective licenses; this project's license does not replace them.

| Package | Version | License | Source |
| --- | --- | --- | --- |
| Three.js, including OrbitControls | 0.184.0 | MIT | https://github.com/mrdoob/three.js/tree/r184 |
| web-ifc, including its packaged WASM runtime | 0.0.81 | MPL-2.0 | https://github.com/ThatOpen/engine_web-ifc |
| Playwright / playwright-core (development only) | 1.56.1 | Apache-2.0 | https://github.com/microsoft/playwright/tree/v1.56.1 |

Runtime dependency files are copied unmodified from the pinned npm packages.
Their full license texts are included in dist/vendor/ by the build. Retain those
texts and upstream source availability when redistributing the built application.
Modifications to MPL-covered source files remain subject to MPL-2.0; the viewer
does not modify those files. npm's lockfile records package integrity and registry
locations. Test browser binaries are not included with the application.
