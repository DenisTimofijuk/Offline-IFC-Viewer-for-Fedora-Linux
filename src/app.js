import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

const $ = id => document.getElementById(id);
const viewport = $('viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#e2e8ef');
let camera = new THREE.PerspectiveCamera(45, 1, .01, 100000);
camera.position.set(10, 8, 10);
let renderer, controls, worker, timeout, loaded = false, selected = null, propertyRequest = 0;
let lengthUnit, measuring = false, points = [], orthoSpan = 10, inspectionBox = null, navigationRadius = 1;
const model = new THREE.Group(), annotations = new THREE.Group(), pivotMarkers = new THREE.Group();
const bounds = new THREE.Box3(), clipPlane = new THREE.Plane();
const raycaster = new THREE.Raycaster();
scene.add(model, annotations, pivotMarkers, new THREE.HemisphereLight(0xffffff, 0x667788, 2.5));
const light = new THREE.DirectionalLight(0xffffff, 2);
light.position.set(10, 20, 15); scene.add(light);
function status(text, state = 'ready') { $('status').textContent = text; $('status').dataset.state = state; }
function render() { if (renderer) renderer.render(scene, camera); }
function stopWorker() {
  clearTimeout(timeout);
  worker?.postMessage({ type: 'close' });
  worker?.terminate(); // Termination also reclaims the entire worker-owned WASM heap.
  worker = undefined;
}
function disposeGroup(group) {
  for (const mesh of group.children) { mesh.geometry.dispose(); mesh.material.dispose(); }
  group.clear();
}
function resetMeasurement() {
  points = []; disposeGroup(annotations);
  $('measurement').textContent = 'Choose two points on visible surfaces.'; render();
}
function setMeasuring(active) {
  measuring = active && loaded && lengthUnit?.verified;
  $('measure').setAttribute('aria-pressed', String(Boolean(measuring)));
  if (!measuring && points.length === 1) resetMeasurement();
  viewport.style.cursor = measuring ? 'crosshair' : '';
}
function select(id) {
  selected = id; propertyRequest++;
  for (const mesh of model.children) mesh.material.emissive.setHex(mesh.userData.id === id ? 0x665500 : 0);
  $('hide').disabled = $('isolate').disabled = id === null;
  $('orbitSelection').disabled = $('focusSelection').disabled = selectedBounds().isEmpty();
  $('selection').textContent = id === null ? 'No object selected' : `IFC entity #${id}`;
  $('properties').replaceChildren();
  if (id !== null) {
    $('properties').textContent = 'Reading IFC properties…';
    worker?.postMessage({ type: 'properties', id, request: propertyRequest });
  }
  render();
}
function clear() {
  stopWorker(); loaded = false; lengthUnit = undefined; setMeasuring(false);
  resetMeasurement(); select(null); disposeGroup(model);
  resetPivot();
  if (controls) {
    camera.position.sub(controls.target); controls.target.set(0, 0, 0); controls.update();
  }
  model.position.set(0, 0, 0); model.scale.setScalar(1);
  bounds.makeEmpty();
  $('empty').hidden = false;
  $('fit').disabled = $('clear').disabled = true; $('tools').disabled = true;
  $('measure').disabled = true; $('units').textContent = 'Length units unavailable.';
  $('clip').checked = false; $('clipPosition').value = '500'; $('clipValue').textContent = '50%';
  if (renderer) renderer.clippingPlanes = [];
  render();
}
function aspect() { return viewport.clientWidth / Math.max(viewport.clientHeight, 1); }
function updateProjection() {
  if (camera.isPerspectiveCamera) camera.aspect = aspect();
  else {
    camera.top = orthoSpan / 2; camera.bottom = -orthoSpan / 2;
    camera.left = -orthoSpan * aspect() / 2; camera.right = orthoSpan * aspect() / 2;
  }
  camera.updateProjectionMatrix();
}
function bindControls(target = new THREE.Vector3()) {
  controls?.dispose();
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  controls.addEventListener('change', () => {
    updateDepthRange();
    if (pivotMarkers.children.length) pivotMarkers.children[0].position.copy(controls.target);
    render();
  });
  controls.update();
}
function visibleBounds(id) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const mesh of model.children) if (mesh.visible && (id === undefined || mesh.userData.id === id)) box.expandByObject(mesh);
  return box;
}
function selectedBounds() { return selected === null ? new THREE.Box3() : visibleBounds(selected); }
function resetPivot() {
  inspectionBox = null; disposeGroup(pivotMarkers);
  $('pivotStatus').textContent = 'Orbit pivot: model centre';
}
function markPivot(label) {
  disposeGroup(pivotMarkers);
  const marker = new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]),
    new THREE.PointsMaterial({ color: 0x16869a, size: 7, sizeAttenuation: false, depthTest: false, transparent: true, opacity: .8 }));
  marker.position.copy(controls.target); marker.renderOrder = 20; pivotMarkers.add(marker);
  $('pivotStatus').textContent = `Orbit pivot: ${label}`;
}
function navigationLimits(box) {
  const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, .000001);
  navigationRadius = radius;
  const distance = camera.position.distanceTo(controls.target);
  const extent = Math.max(bounds.getSize(new THREE.Vector3()).length() / 2 +
    controls.target.distanceTo(bounds.getCenter(new THREE.Vector3())), radius);
  // Local scale permits close inspection; retain enough depth/zoom range for model context.
  controls.minDistance = Math.max(radius / 10000, 1e-8);
  controls.maxDistance = Math.max(extent * 20, distance * 10);
  controls.minZoom = Math.min(1, orthoSpan / Math.max(extent * 40, 1e-8), camera.zoom);
  controls.maxZoom = Math.max(1, orthoSpan / Math.max(radius / 1000, 1e-8), camera.zoom);
  updateDepthRange(); updateProjection();
}
function updateDepthRange() {
  if (!loaded || bounds.isEmpty()) return;
  const distance = camera.position.distanceTo(controls.target);
  const extent = bounds.getSize(new THREE.Vector3()).length() / 2 +
    controls.target.distanceTo(bounds.getCenter(new THREE.Vector3()));
  camera.near = Math.max(Math.min(navigationRadius / 1000, distance / 100), 1e-8);
  camera.far = Math.max(distance + extent * 2, camera.near * 100);
  camera.updateProjectionMatrix();
}
function recenter(target, box, label) {
  if (box.isEmpty() || !Number.isFinite(box.min.length() + box.max.length())) return;
  // Translate camera and target together: viewing direction, distance and zoom are unchanged.
  camera.position.add(target.clone().sub(controls.target)); controls.target.copy(target);
  inspectionBox = box.clone(); navigationLimits(box); markPivot(label);
  controls.update(); render();
}
function orbitSelection() {
  const box = selectedBounds();
  if (!box.isEmpty()) recenter(box.getCenter(new THREE.Vector3()), box, 'selection centre');
}
function focusSelection() {
  const box = selectedBounds();
  if (box.isEmpty()) return;
  inspectionBox = box.clone(); fit(undefined, box); markPivot('selection centre'); render();
}
function fit(direction, box = visibleBounds()) {
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, .000001);
  const vector = direction || camera.position.clone().sub(controls.target).normalize();
  let distance;
  if (camera.isPerspectiveCamera) {
    const angle = Math.min(THREE.MathUtils.degToRad(camera.fov) / 2,
      Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * aspect()));
    distance = radius / Math.sin(angle) * 1.15;
  } else {
    orthoSpan = radius * 2.3 / Math.min(1, aspect()); camera.zoom = 1; distance = radius * 3;
  }
  camera.position.copy(center).addScaledVector(vector, distance);
  controls.target.copy(center); navigationLimits(box); controls.update(); render();
}
function switchCamera(mode) {
  const target = controls.target.clone(), position = camera.position.clone(), up = camera.up.clone();
  const direction = position.clone().sub(target).normalize();
  const near = camera.near, far = camera.far;
  if (mode === 'orthographic' && camera.isPerspectiveCamera) {
    orthoSpan = 2 * position.distanceTo(target) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    camera = new THREE.OrthographicCamera(-1, 1, 1, -1, near, far);
  } else if (mode === 'perspective' && camera.isOrthographicCamera) {
    const distance = orthoSpan / camera.zoom / (2 * Math.tan(THREE.MathUtils.degToRad(45) / 2));
    camera = new THREE.PerspectiveCamera(45, aspect(), near, Math.max(far, distance * 10));
    position.copy(target).addScaledVector(direction, distance);
  } else return;
  camera.position.copy(position); camera.up.copy(up);
  updateProjection(); bindControls(target);
  navigationLimits(inspectionBox || visibleBounds()); controls.update(); render();
}
const views = { top: [0, 1, 0], bottom: [0, -1, 0], front: [0, 0, 1], rear: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0] };
function standardView(name) {
  const target = controls.target.clone(), distance = camera.position.distanceTo(target);
  camera.up.set(0, 1, 0);
  if (name === 'top') camera.up.set(0, 0, -1);
  if (name === 'bottom') camera.up.set(0, 0, 1);
  // OrbitControls caches its up-axis transform at construction.
  bindControls(controls.target.clone());
  document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === name)));
  const direction = new THREE.Vector3(...views[name]);
  if (inspectionBox) {
    camera.position.copy(target).addScaledVector(direction, distance);
    navigationLimits(inspectionBox); controls.update(); render();
  } else fit(direction);
}
function updateClip() {
  resetMeasurement();
  if (!$('clip').checked || bounds.isEmpty()) { renderer.clippingPlanes = []; render(); return; }
  const axis = $('clipAxis').value, fraction = Number($('clipPosition').value) / 1000;
  const location = THREE.MathUtils.lerp(bounds.min[axis], bounds.max[axis], fraction);
  const normal = new THREE.Vector3(); normal[axis] = $('clipFlip').checked ? -1 : 1;
  const point = new THREE.Vector3(); point[axis] = location;
  clipPlane.setFromNormalAndCoplanarPoint(normal, point);
  renderer.clippingPlanes = [clipPlane];
  $('clipValue').textContent = `${(fraction * 100).toFixed(1)}% · ${location.toFixed(4)} ${lengthUnit?.verified ? 'm' : 'source units'} from display origin`;
  render();
}
function pick(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  const pointer = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1,
    -(event.clientY - rect.top) / rect.height * 2 + 1);
  camera.updateMatrixWorld(); model.updateMatrixWorld(true);
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObjects(model.children.filter(mesh => mesh.visible), false)
    .find(hit => !renderer.clippingPlanes.length || clipPlane.distanceToPoint(hit.point) >= -1e-7);
}
function measure(point) {
  if (points.length === 2) resetMeasurement();
  points.push(point.clone());
  const radius = Math.max(bounds.getSize(new THREE.Vector3()).length() * .003, 1e-7);
  const marker = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8), new THREE.MeshBasicMaterial({ color: 0xc80034, depthTest: false }));
  marker.position.copy(point); marker.renderOrder = 10; annotations.add(marker);
  if (points.length === 2) {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0xc80034, depthTest: false }));
    line.renderOrder = 10; annotations.add(line);
    $('measurement').textContent = `${points[0].distanceTo(points[1]).toFixed(6)} m · straight-line distance`;
  } else $('measurement').textContent = 'First point set. Choose the second surface point.';
  render();
}
function showProperties(data) {
  $('selection').textContent = `${data.entityType} · #${data.id}`;
  const panel = $('properties'); panel.replaceChildren();
  const attributes = document.createElement('dl');
  const format = value => {
    if (value === null) return '—';
    if (Array.isArray(value)) return value.map(format).join(', ');
    if (typeof value === 'object') {
      if (value.type === 5 && 'value' in value) return `#${value.value}`;
      if ('value' in value) return String(value.value);
      return JSON.stringify(value, null, 2);
    }
    return String(value);
  };
  for (const [key, value] of Object.entries(data.attributes)) {
    if (key === 'type' || key === 'expressID') continue;
    const term = document.createElement('dt'), description = document.createElement('dd');
    term.textContent = key; description.textContent = format(value); attributes.append(term, description);
  }
  panel.append(attributes);
  if (data.warning) { const warning = document.createElement('p'); warning.textContent = data.warning; panel.append(warning); }
  const title = document.createElement('h3'); title.textContent = 'Property sets / quantities'; panel.append(title);
  if (!data.sets.length) {
    const message = document.createElement('p'); message.textContent = 'No property sets found.'; panel.append(message);
  }
  for (const set of data.sets) {
    const details = document.createElement('details'), summary = document.createElement('summary'), content = document.createElement('pre');
    summary.textContent = format(set.Name ?? `Set #${set.expressID}`);
    content.textContent = JSON.stringify(set, null, 2); details.append(summary, content); panel.append(details);
  }
}
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); viewport.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', 'IFC model: drag to rotate, right drag to pan, scroll to zoom, click to select or measure');
  bindControls();
  new ResizeObserver(() => { updateProjection(); renderer.setSize(viewport.clientWidth, Math.max(viewport.clientHeight, 1), false); render(); }).observe(viewport);
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault(); clear(); $('file').disabled = true;
    status('Graphics context lost. Reload the viewer and try a smaller model.', 'error');
  });
  let down;
  renderer.domElement.addEventListener('pointerdown', event => { if (event.button === 0) down = [event.clientX, event.clientY]; });
  renderer.domElement.addEventListener('pointercancel', () => { down = undefined; });
  renderer.domElement.addEventListener('pointerup', event => {
    if (!loaded || event.button !== 0 || !down) return;
    const start = down; down = undefined;
    if (Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 4) return;
    const hit = pick(event);
    if (measuring) { if (hit) measure(hit.point); }
    else if (event.altKey) {
      if (hit) recenter(hit.point, visibleBounds(hit.object.userData.id), 'surface point');
    } else select(hit ? hit.object.userData.id : null);
  });
} catch {
  status('WebGL 2 could not start. Check browser graphics acceleration and the Fedora driver.', 'error'); $('file').disabled = true;
}
function open(file) {
  if (!renderer) return;
  clear();
  if (!file || !/\.ifc$/i.test(file.name)) { status('Choose one uncompressed .ifc file. IFCZIP and IFCXML are not supported.', 'error'); return; }
  if (!file.size) { status('The selected file is empty.', 'error'); return; }
  $('clear').disabled = false; status('Loading local IFC… Clear / cancel stops loading.', 'loading');
  const current = worker = new Worker('./ifc-worker.js', { type: 'module' });
  const fail = text => { if (worker === current) { clear(); status(text, 'error'); } };
  current.onerror = event => { event.preventDefault(); fail('IFC engine stopped unexpectedly. Check local assets, browser compatibility, and available memory.'); };
  current.onmessage = ({ data }) => {
    if (worker !== current) return;
    if (data.type === 'mesh') {
      const geometry = new THREE.BufferGeometry(), buffer = new THREE.InterleavedBuffer(data.vertices, 6);
      geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0));
      geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(buffer, 3, 3));
      geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
      const c = data.color;
      const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: new THREE.Color(c.x, c.y, c.z),
        side: THREE.DoubleSide, transparent: c.w < 1, opacity: c.w, depthWrite: c.w >= 1 }));
      mesh.userData.id = data.id; mesh.applyMatrix4(new THREE.Matrix4().fromArray(data.matrix)); model.add(mesh);
    } else if (data.type === 'progress') status(data.text, 'loading');
    else if (data.type === 'error') fail(data.text);
    else if (data.type === 'properties' && data.request === propertyRequest && data.id === selected) showProperties(data);
    else if (data.type === 'propertyError' && data.request === propertyRequest) $('properties').textContent = data.text;
    else if (data.type === 'done') {
      clearTimeout(timeout); lengthUnit = data.units;
      model.scale.setScalar(lengthUnit.verified ? lengthUnit.metresPerUnit : 1);
      bounds.setFromObject(model);
      if (bounds.isEmpty() || !Number.isFinite(bounds.min.length() + bounds.max.length())) { fail('The IFC produced invalid geometry bounds.'); return; }
      model.position.sub(bounds.getCenter(new THREE.Vector3())); bounds.setFromObject(model);
      loaded = true; $('empty').hidden = true; $('fit').disabled = false; $('tools').disabled = false;
      $('measure').disabled = !lengthUnit.verified;
      $('units').textContent = lengthUnit.verified ? `IFC length unit: ${lengthUnit.label}. Display and measurements: metres.` : 'Length unit missing, unsupported or ambiguous. Measurement disabled; geometry uses source units.';
      fit(); status(`Loaded ${data.schema} · ${data.count} geometry parts. Some IFC representations may be unsupported.`, 'loaded');
    }
  };
  current.postMessage({ type: 'open', file });
  timeout = setTimeout(() => fail('Loading exceeded 120 seconds. Try a smaller or simpler file.'), 120000);
}
function safeOpen(file) { try { open(file); } catch { clear(); status('Could not read the selected local file.', 'error'); } }
$('file').addEventListener('change', event => { const file = event.target.files[0]; event.target.value = ''; if (file) safeOpen(file); });
$('fit').addEventListener('click', () => { resetPivot(); fit(); });
$('orbitSelection').addEventListener('click', orbitSelection);
$('focusSelection').addEventListener('click', focusSelection);
$('clear').addEventListener('click', () => { clear(); status('Cleared. Open or drop one .ifc file.'); });
$('camera').addEventListener('change', () => switchCamera($('camera').value));
for (const button of document.querySelectorAll('[data-view]')) button.addEventListener('click', () => standardView(button.dataset.view));
for (const name of ['hide', 'isolate']) $(name).addEventListener('click', () => {
  if (selected === null) return;
  for (const mesh of model.children) mesh.visible = name === 'hide' ? mesh.visible && mesh.userData.id !== selected : mesh.userData.id === selected;
  resetMeasurement(); select(null);
});
$('show').addEventListener('click', () => { for (const mesh of model.children) mesh.visible = true; resetMeasurement(); render(); });
$('measure').addEventListener('click', () => { setMeasuring(!measuring); if (measuring) { select(null); resetMeasurement(); } });
$('resetMeasure').addEventListener('click', resetMeasurement);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') { setMeasuring(false); resetMeasurement(); }
  if (event.key.toLowerCase() === 'f' && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !event.target.closest('input, textarea, select, [contenteditable]') && !selectedBounds().isEmpty()) {
    event.preventDefault(); focusSelection();
  }
});
for (const name of ['clip', 'clipAxis', 'clipFlip']) $(name).addEventListener('change', updateClip);
$('clipPosition').addEventListener('input', updateClip);
for (const name of ['dragenter', 'dragover']) document.addEventListener(name, event => { event.preventDefault(); viewport.classList.add('drag'); });
document.addEventListener('dragleave', event => { if (!event.relatedTarget) viewport.classList.remove('drag'); });
document.addEventListener('drop', event => {
  event.preventDefault(); viewport.classList.remove('drag');
  if (event.dataTransfer.files.length !== 1) { status('Drop exactly one IFC file.', 'error'); return; }
  safeOpen(event.dataTransfer.files[0]);
});
window.addEventListener('pagehide', stopWorker);
