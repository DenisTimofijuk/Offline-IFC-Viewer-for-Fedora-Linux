// No private screenshots, traces, model contents, filenames or raw errors are retained.
import { chromium, firefox } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { syntheticIfc } from './synthetic-ifc.mjs';
import { verifyNavigation } from './navigation.mjs';
let browser, stage = 'server startup';
const server = spawn('bash', ['launch.sh', '--no-browser'], { stdio: ['ignore', 'pipe', 'ignore'] });
try {
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error()), 10000);
    server.stdout.on('data', chunk => {
      const match = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (match) { clearTimeout(timer); resolve(match[0]); }
    });
    server.on('error', () => { clearTimeout(timer); reject(new Error()); });
    server.on('exit', () => { clearTimeout(timer); reject(new Error()); });
  });
  stage = 'browser startup';
  browser = await (process.env.TEST_BROWSER === 'firefox' ? firefox : chromium).launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: 'block' });
  let external = 0, errors = 0;
  // Observe real worker messages without adding a test API to the product.
  await context.addInitScript(() => {
    const OriginalWorker = window.Worker;
    window.__activeWorkers = 0;
    window.Worker = class extends OriginalWorker {
      constructor(...args) { super(...args); this.testActive = true; window.__activeWorkers++; }
      terminate() {
        if (this.testActive) { window.__activeWorkers--; this.testActive = false; }
        return super.terminate();
      }
      postMessage(message, ...rest) {
        if (message?.type === 'properties') window.dispatchEvent(new Event('test-property-query'));
        return super.postMessage(message, ...rest);
      }
    };
    window.__propertyQueries = 0;
    window.addEventListener('test-property-query', () => window.__propertyQueries++);
  });
  await context.route('**/*', route => {
    if (!route.request().url().startsWith(url)) { external++; return route.abort(); }
    if (route.request().method() !== 'GET') { errors++; return route.abort(); }
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', () => errors++);
  page.on('dialog', async dialog => { errors++; await dialog.dismiss(); });
  await page.goto(url); await page.waitForSelector('canvas');
  const input = page.locator('#file');
  async function load(buffer, drop = false) {
    if (drop) {
      const transfer = await page.evaluateHandle(array => {
        const dt = new DataTransfer();
        dt.items.add(new File([new Uint8Array(array)], 'local-model.ifc', { type: 'application/octet-stream' })); return dt;
      }, [...buffer]);
      await page.dispatchEvent('#viewport', 'drop', { dataTransfer: transfer }); await transfer.dispose();
    } else await input.setInputFiles({ name: 'local-model.ifc', mimeType: 'application/octet-stream', buffer });
    await page.waitForFunction(() => ['loaded', 'error'].includes(document.getElementById('status').dataset.state), null, { timeout: 125000 });
    assert.equal(await page.locator('#status').getAttribute('data-state'), 'loaded');
  }
  if (!process.env.NAVIGATION_ONLY) {
  stage = 'malformed input';
  for (const buffer of [Buffer.alloc(0), Buffer.from('not an IFC')]) {
    await input.setInputFiles({ name: 'invalid.ifc', mimeType: 'application/octet-stream', buffer });
    await page.waitForFunction(() => document.getElementById('status').dataset.state === 'error');
    assert.notEqual(await page.locator('#tools').getAttribute('disabled'), null);
  }
  stage = 'synthetic load and camera views';
  await load(Buffer.from(syntheticIfc('millimetre')), true);
  assert.match(await page.locator('#units').innerText(), /millimetre/);
  assert.equal(await page.evaluate(() => window.__propertyQueries), 0, 'Properties were eagerly requested');
  assert.equal(await page.evaluate(() => window.__activeWorkers), 1, 'Model worker was not retained');
  for (const camera of ['orthographic', 'perspective', 'orthographic']) {
    await page.locator('#camera').selectOption(camera);
    for (const view of ['top', 'bottom', 'front', 'rear', 'left', 'right']) {
      await page.locator(`[data-view=${view}]`).click();
      assert.equal(await page.locator(`[data-view=${view}]`).getAttribute('aria-pressed'), 'true');
    }
  }
  await page.locator('[data-view=front]').click();
  // Public synthetic model bounds after centering: x [-3.25,3.25], y [-2,2], z [-1.5,1.5].
  // Independent projection for the fitted front orthographic camera (no product test hooks).
  async function pixel(x, y) {
    const rect = await page.locator('canvas').boundingBox();
    const radius = Math.hypot(6.5, 4, 3) / 2;
    const span = radius * 2.3 / Math.min(1, rect.width / rect.height);
    return { x: rect.x + rect.width / 2 + x / span * rect.height,
      y: rect.y + rect.height / 2 - y / span * rect.height };
  }
  async function clickAt(x, y) { const p = await pixel(x, y); await page.mouse.click(p.x, p.y); }
  stage = 'selection and on-demand properties';
  const unselectedImage = await page.locator('canvas').screenshot(); // Public synthetic pixels, in memory only.
  await clickAt(-2.2, 0);
  await page.waitForFunction(() => document.getElementById('properties').textContent.includes('Synthetic pset'));
  assert.match(await page.locator('#selection').innerText(), /#25/);
  assert.equal(await page.locator('#properties img').count(), 0, 'IFC text interpreted as HTML');
  assert.match(await page.locator('#properties').innerText(), /Known prism/);
  assert.match(await page.locator('#properties').innerText(), /Synthetic type pset/);
  assert.match(await page.locator('#properties').innerText(), /Synthetic quantities/);
  assert.match(await page.locator('#properties pre').first().textContent(), /<img src=x/);
  assert.equal(await page.evaluate(() => window.__propertyQueries), 1);
  assert(!(await page.locator('canvas').screenshot()).equals(unselectedImage), 'Highlight did not change rendering');
  stage = 'isolate excludes other entity';
  await page.locator('#isolate').click();
  await clickAt(2.5, -1.5);
  assert.match(await page.locator('#selection').innerText(), /No object/);
  stage = 'hide excludes selected entity';
  await clickAt(-2.2, 0); await page.locator('#hide').click();
  await clickAt(-2.2, 0); assert.match(await page.locator('#selection').innerText(), /No object/);
  stage = 'show all restores cube';
  await page.locator('#show').click();
  await clickAt(2.5, -1.5); await page.waitForFunction(() => document.getElementById('selection').textContent.includes('#37'));
  stage = 'surface measurement in verified metres';
  await page.locator('#measure').click();
  await clickAt(-2.25, -.5); await clickAt(-2.25, .5);
  // Pointer coordinates are pixel-quantized; precise scaling is checked in units.test.mjs.
  const measured = parseFloat(await page.locator('#measurement').innerText());
  assert(Math.abs(measured - 1) < .02, 'Known one-metre surface distance outside pointer tolerance');
  await page.keyboard.press('Escape');
  stage = 'cross-section rendering and clipped picking';
  await page.locator('#clipAxis').selectOption('x'); await page.locator('#clip').check();
  assert(!(await page.locator('canvas').screenshot()).equals(unselectedImage), 'Clipping did not change rendering');
  await clickAt(-2.2, 0); assert.match(await page.locator('#selection').innerText(), /No object/);
  await page.locator('#clipFlip').check(); await clickAt(-2.2, 0);
  await page.waitForFunction(() => document.getElementById('selection').textContent.includes('#25'));
  await page.locator('#clipPosition').evaluate(node => { node.value = '250'; node.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.match(await page.locator('#clipValue').innerText(), /^25\.0%/);
  await page.locator('#clip').uncheck();
  stage = 'navigation and event-driven rendering';
  const rect = await page.locator('canvas').boundingBox();
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + 70, y + 30, { steps: 4 }); await page.mouse.up();
  await page.mouse.wheel(0, -150);
  await page.mouse.move(x, y); await page.mouse.down({ button: 'right' });
  await page.mouse.move(x + 30, y, { steps: 3 }); await page.mouse.up({ button: 'right' });
  await page.locator('#fit').click();
  // Instrument draw calls only for idle verification, with no model-data inspection.
  assert.equal(await page.evaluate(async () => {
    const prototype = WebGL2RenderingContext.prototype, original = prototype.drawElements;
    let draws = 0; prototype.drawElements = function (...args) { draws++; return original.apply(this, args); };
    try { await new Promise(resolve => setTimeout(resolve, 200)); return draws; }
    finally { prototype.drawElements = original; }
  }), 0, 'Idle rendering continued');
  stage = 'replacement, unknown units, cancellation and clear';
  await load(Buffer.from(syntheticIfc('unknown')));
  assert(await page.locator('#measure').isDisabled());
  assert.match(await page.locator('#units').innerText(), /disabled/);
  await input.setInputFiles({ name: 'cancel.ifc', mimeType: 'application/octet-stream', buffer: Buffer.from(syntheticIfc()) });
  await page.locator('#clear').click();
  assert.notEqual(await page.locator('#tools').getAttribute('disabled'), null);
  assert(await page.locator('#empty').isVisible());
  assert.equal(await page.evaluate(() => window.__activeWorkers), 0, 'Worker survived clear');
  console.log('PASS: cameras, six views, entity picking, on-demand safe properties, visibility, millimetre measurement, clipping, navigation, idle rendering, replacement and cancellation');
  }
  stage = 'selection orbit, custom pivot, focus and reset';
  await verifyNavigation(page, load, step => { stage = step; });
  if (process.env.IFC_TEST_FILE) {
    stage = 'private local IFC acceptance';
    const bytes = await readFile(process.env.IFC_TEST_FILE);
    const originalHash = createHash('sha256').update(bytes).digest('hex');
    await load(bytes, true);
    assert(await page.locator('#fit').isEnabled());
    await page.locator('#camera').selectOption('perspective'); await page.locator('[data-view=top]').click();
    await page.locator('#clip').check(); await page.locator('#clip').uncheck();
    // Locate one visible surface for private on-demand inspection; never copy its text out of the browser.
    let found = false, pickedPoint;
    const box = await page.locator('canvas').boundingBox();
    for (const [u, v] of [[.5,.5],[.4,.4],[.6,.6],[.3,.5],[.7,.5],[.5,.3],[.5,.7]]) {
      await page.mouse.click(box.x + box.width * u, box.y + box.height * v);
      found = await page.locator('#hide').isEnabled();
      if (found) { pickedPoint = { x: box.x + box.width * u, y: box.y + box.height * v }; break; }
    }
    assert(found, 'No private-model surface selected');
    await page.waitForFunction(() => document.getElementById('properties').querySelector('dl') !== null);
    await page.keyboard.down('Alt');
    try { await page.mouse.click(pickedPoint.x, pickedPoint.y); }
    finally { await page.keyboard.up('Alt'); }
    assert.match(await page.locator('#pivotStatus').innerText(), /surface point/);
    await page.locator('#orbitSelection').click(); await page.locator('#focusSelection').click();
    await page.locator('#camera').selectOption('orthographic');
    await page.locator('[data-view=front]').click(); await page.locator('#focusSelection').click();
    await page.locator('#fit').click();
    assert.match(await page.locator('#pivotStatus').innerText(), /model centre/);
    await page.locator('#isolate').click(); await page.locator('#show').click();
    await page.locator('#clear').click();
    assert.equal(await page.evaluate(() => window.__activeWorkers), 0);
    assert.equal(createHash('sha256').update(await readFile(process.env.IFC_TEST_FILE)).digest('hex'), originalHash);
    console.log('PASS: actual local IFC load, cameras, clipping, properties, surface/selection pivot, focus, reset, isolate/show and original unchanged; no private artifacts retained');
  }
  assert.equal(external, 0, 'External app request attempted'); assert.equal(errors, 0, 'Browser errors or unsafe content');
  console.log('PASS: no external requests, upload requests or uncaught browser errors');
} catch {
  console.error(`FAIL: ${stage}. No private diagnostics retained.`); process.exitCode = 1;
} finally {
  try { await browser?.close(); }
  finally {
    server.kill('SIGTERM');
    if (server.exitCode === null && server.signalCode === null) await once(server, 'exit');
  }
}
