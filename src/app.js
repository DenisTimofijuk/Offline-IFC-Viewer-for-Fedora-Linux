import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

const $ = id => document.getElementById(id);
const viewport = $('viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#e2e8ef');
const camera = new THREE.PerspectiveCamera(45, 1, .01, 100000);
camera.position.set(10, 8, 10);
let renderer, controls, worker, timeout, model = new THREE.Group();
// web-ifc supplies Y-up geometry. Further centering is display-only.
scene.add(model, new THREE.HemisphereLight(0xffffff, 0x667788, 2.5));
const light = new THREE.DirectionalLight(0xffffff, 2);
light.position.set(10, 20, 15);
scene.add(light);
function status(text, state = 'ready') {
  $('status').textContent = text;
  $('status').dataset.state = state;
}
function render() { if (renderer) renderer.render(scene, camera); }
function stopWorker() {
  clearTimeout(timeout);
  worker?.terminate();
  worker = undefined;
}
function clear() {
  stopWorker();
  for (const mesh of model.children) { mesh.geometry.dispose(); mesh.material.dispose(); }
  model.clear();
  model.position.set(0, 0, 0);
  $('empty').hidden = false;
  $('fit').disabled = $('clear').disabled = true;
  render();
}
function fit() {
  if (!model.children.length) return;
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, .001);
  const angle = Math.min(THREE.MathUtils.degToRad(camera.fov) / 2,
    Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect));
  const distance = radius / Math.sin(angle) * 1.15;
  const direction = camera.position.clone().sub(controls.target).normalize();
  camera.position.copy(center).addScaledVector(direction, distance);
  camera.near = Math.max(radius / 10000, .00001);
  camera.far = Math.max(distance + radius * 10, camera.near * 100);
  camera.updateProjectionMatrix();
  controls.target.copy(center);
  controls.minDistance = radius / 1000;
  controls.maxDistance = distance * 10;
  controls.update(); render();
}
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  viewport.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', 'IFC model: drag to rotate, right drag to pan, scroll to zoom');
  controls = new OrbitControls(camera, renderer.domElement);
  controls.addEventListener('change', render); // No continuous idle rendering.
  new ResizeObserver(() => {
    const w = viewport.clientWidth, h = Math.max(viewport.clientHeight, 1);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h, false); render();
  }).observe(viewport);
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault(); stopWorker();
    status('Graphics context lost. Reload the viewer and try a smaller model.', 'error');
  });
} catch {
  status('WebGL 2 could not start. Check Firefox graphics acceleration and the Fedora graphics driver.', 'error');
  $('file').disabled = true;
}
async function open(file) {
  if (!renderer) return;
  clear();
  if (!file || !/\.ifc$/i.test(file.name)) {
    status('Choose one uncompressed .ifc file. IFCZIP and IFCXML are not supported in this proof of concept.', 'error'); return;
  }
  if (!file.size) { status('The selected file is empty.', 'error'); return; }
  $('clear').disabled = false;
  status('Loading local IFC… Clear / cancel stops loading.', 'loading');
  // Transfer File directly; reading happens inside a fresh worker, with no upload.
  const current = worker = new Worker('./ifc-worker.js', { type: 'module' });
  function fail(text) { if (worker !== current) return; clear(); status(text, 'error'); }
  current.onerror = event => {
    event.preventDefault(); fail('IFC engine could not start or stopped unexpectedly. Check local assets, browser compatibility, and available memory.');
  };
  current.onmessage = ({ data }) => {
    if (worker !== current) return;
    if (data.type === 'mesh') {
      const geometry = new THREE.BufferGeometry();
      const buffer = new THREE.InterleavedBuffer(data.vertices, 6);
      geometry.setAttribute('position', new THREE.InterleavedBufferAttribute(buffer, 3, 0));
      geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(buffer, 3, 3));
      geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
      const c = data.color;
      const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({
        color: new THREE.Color(c.x, c.y, c.z), side: THREE.DoubleSide,
        transparent: c.w < 1, opacity: c.w, depthWrite: c.w >= 1,
      }));
      mesh.applyMatrix4(new THREE.Matrix4().fromArray(data.matrix));
      model.add(mesh);
    } else if (data.type === 'progress') status(data.text, 'loading');
    else if (data.type === 'error') fail(data.text);
    else if (data.type === 'done') {
      stopWorker();
      const box = new THREE.Box3().setFromObject(model);
      if (box.isEmpty() || !Number.isFinite(box.min.length() + box.max.length())) {
        clear(); status('The IFC produced invalid geometry bounds.', 'error'); return;
      }
      model.position.sub(box.getCenter(new THREE.Vector3()));
      $('empty').hidden = true;
      $('fit').disabled = false;
      fit();
      status(`Loaded ${data.schema} · ${data.count} geometry parts. Geometry may be incomplete; this proof of concept does not validate IFC completeness.`, 'loaded');
    }
  };
  current.postMessage(file);
  timeout = setTimeout(() => fail('Loading exceeded 120 seconds. The file may be too complex for this proof of concept.'), 120000);
}
$('file').addEventListener('change', event => {
  const file = event.target.files[0]; event.target.value = ''; if (file) open(file).catch(() => {
    clear(); status('Could not read the selected local file.', 'error');
  });
});
$('fit').addEventListener('click', fit);
$('clear').addEventListener('click', () => { clear(); status('Cleared. Open or drop one .ifc file.'); });
for (const name of ['dragenter', 'dragover']) document.addEventListener(name, event => {
  event.preventDefault(); viewport.classList.add('drag');
});
document.addEventListener('dragleave', event => { if (!event.relatedTarget) viewport.classList.remove('drag'); });
document.addEventListener('drop', event => {
  event.preventDefault(); viewport.classList.remove('drag');
  if (event.dataTransfer.files.length !== 1) { status('Drop exactly one IFC file.', 'error'); return; }
  open(event.dataTransfer.files[0]).catch(() => { clear(); status('Could not read the dropped file.', 'error'); });
});
window.addEventListener('pagehide', stopWorker);
