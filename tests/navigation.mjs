// Public synthetic navigation checks; no product test API or private artifacts.
import assert from 'node:assert/strict';
import { syntheticIfc } from './synthetic-ifc.mjs';

export async function verifyNavigation(page, load, progress = () => {}) {
  // Observe the existing controls only in this test page, not in application source.
  await page.evaluate(async () => {
    const { OrbitControls } = await import('./vendor/OrbitControls.js');
    const THREE = await import('./vendor/three.module.js');
    const update = OrbitControls.prototype.update;
    OrbitControls.prototype.update = function (...args) {
      const result = update.apply(this, args); window.__testControls = this; return result;
    };
    const updateScene = THREE.Scene.prototype.updateMatrixWorld;
    THREE.Scene.prototype.updateMatrixWorld = function (...args) {
      window.__testScene = this; return updateScene.apply(this, args);
    };
    // Capture the exact event ray before the app changes its target. This box is
    // authored public geometry, not an extracted bounding box from a private file.
    window.addEventListener('pointerup', event => {
      if (!event.altKey || !window.__testControls) return;
      const rect = document.querySelector('canvas').getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1,
        -(event.clientY - rect.top) / rect.height * 2 + 1), window.__testControls.object);
      window.__expectedPivot = ray.ray.intersectBox(new THREE.Box3(
        new THREE.Vector3(23.75, -2, -.5), new THREE.Vector3(24.75, -1, .5)), new THREE.Vector3())?.toArray();
    }, true);
  });
  const centre = [25.25, -1.5, 0]; // Combined centre of BOTH geometry parts of entity #37.
  const firstPart = [24.25, -1.5, 0];
  const close = (a, b, tolerance = 1e-7) => assert(a.length === b.length && a.every((value, i) => Math.abs(value - b[i]) < tolerance), 'Navigation vectors differ');
  async function snapshot() {
    return page.evaluate(async centre => {
      const THREE = await import('./vendor/three.module.js');
      const c = window.__testControls, camera = c.object;
      const markers = window.__testScene.children.flatMap(group => group.children).filter(object => object.isPoints);
      camera.updateMatrixWorld();
      return { target: c.target.toArray(), position: camera.position.toArray(),
        direction: camera.position.clone().sub(c.target).normalize().toArray(),
        distance: camera.position.distanceTo(c.target), zoom: camera.zoom,
        span: camera.isPerspectiveCamera ? 2 * camera.position.distanceTo(c.target) * Math.tan(camera.fov * Math.PI / 360) : (camera.top - camera.bottom) / camera.zoom,
        centre: new THREE.Vector3(...centre).project(camera).toArray(),
        near: camera.near, far: camera.far, minDistance: c.minDistance,
        markers: markers.map(marker => ({ position: marker.position.toArray(), size: marker.material.size })) };
    }, centre);
  }
  async function clickWorld(point, alt = false) {
    const pixel = await page.evaluate(async point => {
      const { Vector3 } = await import('./vendor/three.module.js');
      const camera = window.__testControls.object; camera.updateMatrixWorld();
      const p = new Vector3(...point).project(camera), rect = document.querySelector('canvas').getBoundingClientRect();
      return { x: rect.x + (p.x + 1) * rect.width / 2, y: rect.y + (1 - p.y) * rect.height / 2 };
    }, point);
    if (alt) await page.keyboard.down('Alt');
    try { await page.mouse.click(pixel.x, pixel.y); }
    finally { if (alt) await page.keyboard.up('Alt'); }
  }
  async function rotate() {
    const box = await page.locator('canvas').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 75, box.y + box.height / 2 + 30, { steps: 5 }); await page.mouse.up();
  }
  async function zoom() {
    const before = await snapshot(), box = await page.locator('canvas').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -180);
    await page.waitForFunction(before => {
      const c = window.__testControls;
      return Math.abs(c.object.zoom - before.zoom) > 1e-8 || Math.abs(c.object.position.distanceTo(c.target) - before.distance) > 1e-8;
    }, before);
  }
  progress('navigation fixture and instrumentation');
  await load(Buffer.from(syntheticIfc('metre', { separation: 50, multipleParts: true })));
  for (const mode of ['perspective', 'orthographic']) {
    progress(`${mode}: selection-centred orbit`);
    await page.locator('#camera').selectOption(mode); await page.locator('#fit').click();
    await page.locator('[data-view=front]').click();
    // Clicking empty space clears selection without moving the view.
    const canvas = await page.locator('canvas').boundingBox();
    await page.mouse.click(canvas.x + 5, canvas.y + 5);
    assert(await page.locator('#orbitSelection').isDisabled()); assert(await page.locator('#focusSelection').isDisabled());
    const whole = await snapshot(); await clickWorld(firstPart);
    await page.waitForFunction(() => document.getElementById('selection').textContent.includes('#37'));
    const selected = await snapshot(); close(selected.target, whole.target); close(selected.position, whole.position);
    await page.locator('#orbitSelection').click();
    const orbited = await snapshot(); close(orbited.target, centre); close(orbited.direction, whole.direction);
    assert(Math.abs(orbited.distance - whole.distance) < 1e-7 && Math.abs(orbited.span - whole.span) < 1e-7);
    assert.equal(orbited.markers.length, 1); assert.equal(orbited.markers[0].size, 7);
    assert(orbited.near < whole.near && orbited.minDistance < whole.minDistance);
    await rotate(); await zoom();
    let state = await snapshot(); close(state.target, centre); close(state.centre.slice(0, 2), [0, 0]);
    progress(`${mode}: focus selection and F shortcut`);
    await page.locator('#focusSelection').click();
    progress(`${mode}: focused framing`);
    const focused = await snapshot(); close(focused.target, centre);
    assert(focused.span < whole.span / 10, 'Focus did not frame the small entity');
    // Every corner of the combined visible entity bounds must fit, including depth.
    progress(`${mode}: focused bounds fit`);
    assert(await page.evaluate(async () => {
      const { Vector3 } = await import('./vendor/three.module.js');
      const camera = window.__testControls.object; camera.updateMatrixWorld();
      return [23.75, 26.75].every(x => [-2, -1].every(y => [-.5, .5].every(z => {
        const p = new Vector3(x, y, z).project(camera); return Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1;
      })));
    }), 'Focused geometry outside viewport or depth range');
    progress(`${mode}: F shortcut restores framing`);
    await zoom(); await page.keyboard.press('f');
    state = await snapshot(); close(state.target, centre); assert(Math.abs(state.span - focused.span) < 1e-7);
    progress(`${mode}: camera switch and standard views`);
    await page.locator('#camera').selectOption(mode === 'perspective' ? 'orthographic' : 'perspective');
    state = await snapshot(); close(state.target, centre); close(state.centre.slice(0, 2), [0, 0]);
    await page.locator('#camera').selectOption(mode);
    const beforeViews = await snapshot();
    for (const view of ['top', 'bottom', 'front', 'rear', 'left', 'right']) {
      await page.locator(`[data-view=${view}]`).click(); state = await snapshot();
      close(state.target, centre); close(state.centre.slice(0, 2), [0, 0]); assert(Math.abs(state.span - beforeViews.span) < 1e-7);
    }
    await page.locator('[data-view=front]').click();
    progress(`${mode}: exact surface pivot`);
    const beforePivot = await snapshot(), queries = await page.evaluate(() => window.__propertyQueries);
    await clickWorld([24.4, -1.35, .5], true);
    state = await snapshot(); close(state.target, await page.evaluate(() => window.__expectedPivot));
    close(state.direction, beforePivot.direction); assert(Math.abs(state.span - beforePivot.span) < 1e-7);
    close(state.markers[0].position, state.target);
    assert.match(await page.locator('#pivotStatus').innerText(), /surface point/);
    assert.match(await page.locator('#selection').innerText(), /#37/);
    assert.equal(await page.evaluate(() => window.__propertyQueries), queries, 'Alt-click selected an object');
    const custom = state.target;
    await rotate(); await zoom(); state = await snapshot(); close(state.target, custom);
    await page.locator('[data-view=rear]').click(); close((await snapshot()).target, custom);
    await page.locator('#camera').selectOption(mode === 'perspective' ? 'orthographic' : 'perspective');
    close((await snapshot()).target, custom); await page.locator('#camera').selectOption(mode);
    await page.locator('[data-view=front]').click();
    progress(`${mode}: pivot restrictions and measurement precedence`);
    await page.locator('#clipAxis').selectOption('x'); await page.locator('#clipFlip').uncheck();
    await page.locator('#clipPosition').evaluate(node => { node.value = '1000'; node.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.locator('#clip').check(); await clickWorld(firstPart, true); close((await snapshot()).target, custom);
    await page.locator('#clip').uncheck(); await page.locator('#hide').click();
    await clickWorld(firstPart, true); close((await snapshot()).target, custom);
    assert(await page.locator('#orbitSelection').isDisabled()); assert(await page.locator('#focusSelection').isDisabled());
    await page.locator('#show').click(); await page.locator('#measure').click();
    await clickWorld(firstPart, true); close((await snapshot()).target, custom);
    assert.match(await page.locator('#measurement').innerText(), /First point set/);
    await page.keyboard.press('Escape');
    progress(`${mode}: Fit model reset`);
    await page.locator('#fit').click(); state = await snapshot(); close(state.target, [0, 0, 0]);
    assert.equal(state.markers.length, 0); assert(state.span > focused.span * 10);
    assert.match(await page.locator('#pivotStatus').innerText(), /model centre/);
    await page.locator('[data-view=front]').click(); await clickWorld(firstPart); await page.locator('#focusSelection').click();
  }
  progress('navigation replacement and clear');
  // Replacement and explicit clear must both release selection and marker state.
  await load(Buffer.from(syntheticIfc()));
  assert(await page.locator('#focusSelection').isDisabled()); assert.equal((await snapshot()).markers.length, 0);
  close((await snapshot()).target, [0, 0, 0]);
  await page.locator('[data-view=front]').click();
  await clickWorld([2.75, -1.5, 0]); await page.locator('#focusSelection').click();
  await page.locator('#clear').click(); assert.equal((await snapshot()).markers.length, 0);
  close((await snapshot()).target, [0, 0, 0]); assert(await page.locator('#orbitSelection').isDisabled());
  assert(await page.locator('#focusSelection').isDisabled());
  console.log('PASS: multipart selection orbit, exact Alt-click pivot, focus/F, close-up rotation/zoom, camera/view consistency, visibility/clipping/measurement restrictions and navigation reset in both cameras');
}
