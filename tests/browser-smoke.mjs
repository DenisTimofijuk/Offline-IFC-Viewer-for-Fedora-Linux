// No traces, screenshots, model data or raw exception messages are saved or logged.
import { chromium, firefox } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

let browser;
const server = spawn('python3', ['server.py', '--no-browser'], { stdio: ['ignore', 'pipe', 'ignore'] });
try {
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server did not start')), 10000);
    server.stdout.on('data', chunk => {
      const match = chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (match) { clearTimeout(timer); resolve(match[0]); }
    });
    server.on('error', () => { clearTimeout(timer); reject(new Error('Server did not start')); });
  });
  const kind = process.env.TEST_BROWSER === 'firefox' ? firefox : chromium;
  browser = await kind.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1100, height: 750 }, serviceWorkers: 'block' });
  const external = [], errors = [];
  await context.route('**/*', route => {
    if (!route.request().url().startsWith(url)) {
      external.push(true); return route.abort();
    }
    assert.equal(route.request().method(), 'GET', 'Unexpected runtime write request');
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', () => errors.push(true));
  await page.goto(url);
  await page.waitForSelector('canvas', { timeout: 15000 });
  assert.equal(await page.locator('#status').getAttribute('data-state'), null);
  const input = page.locator('#file');
  await input.setInputFiles({ name: 'empty.ifc', mimeType: 'application/octet-stream', buffer: Buffer.alloc(0) });
  await page.waitForFunction(() => document.getElementById('status').dataset.state === 'error');
  assert.match(await page.locator('#status').innerText(), /empty/);
  await input.setInputFiles({ name: 'invalid.ifc', mimeType: 'application/octet-stream', buffer: Buffer.from('not an IFC') });
  await page.waitForFunction(() => document.getElementById('status').dataset.state === 'error', null, { timeout: 30000 });
  assert.match(await page.locator('#status').innerText(), /Could not load IFC|No renderable/);
  console.log('PASS: startup, empty file, malformed file, local-only requests');

  if (process.env.IFC_TEST_FILE) {
    const bytes = await readFile(process.env.IFC_TEST_FILE); // Never copied into project or served over HTTP.
    const originalHash = createHash('sha256').update(bytes).digest('hex');
    const emptyImage = await page.locator('canvas').screenshot(); // In memory only.
    // Use drag/drop and a generic browser-side filename to protect the original name.
    const transfer = await page.evaluateHandle(array => {
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array(array)], 'local-model.ifc', { type: 'application/octet-stream' }));
      return dt;
    }, [...bytes]);
    await page.dispatchEvent('#viewport', 'drop', { dataTransfer: transfer });
    await transfer.dispose();
    await page.waitForFunction(() => ['loaded', 'error'].includes(document.getElementById('status').dataset.state), null, { timeout: 125000 });
    assert.equal(await page.locator('#status').getAttribute('data-state'), 'loaded', 'Local IFC failed to load');
    const loadedImage = await page.locator('canvas').screenshot();
    assert(!loadedImage.equals(emptyImage), 'Canvas did not change after IFC load');
    const bounds = await page.locator('canvas').boundingBox();
    const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + 110, y + 55, { steps: 8 }); await page.mouse.up();
    const orbitImage = await page.locator('canvas').screenshot();
    assert(!orbitImage.equals(loadedImage), 'Rotation did not change image');
    await page.mouse.wheel(0, -180);
    await page.waitForTimeout(200);
    const zoomImage = await page.locator('canvas').screenshot();
    assert(!zoomImage.equals(orbitImage), 'Zoom did not change image');
    await page.mouse.move(x, y); await page.mouse.down({ button: 'right' });
    await page.mouse.move(x + 80, y, { steps: 6 }); await page.mouse.up({ button: 'right' });
    const panImage = await page.locator('canvas').screenshot();
    assert(!panImage.equals(zoomImage), 'Pan did not change image');
    await page.locator('#fit').click();
    assert(!(await page.locator('canvas').screenshot()).equals(panImage), 'Fit did not change image');
    await page.locator('#clear').click();
    assert.equal(await page.locator('#fit').isDisabled(), true);
    assert.equal(await page.locator('#empty').isVisible(), true);
    assert.equal(createHash('sha256').update(await readFile(process.env.IFC_TEST_FILE)).digest('hex'), originalHash,
      'Original IFC changed');
    console.log('PASS: local IFC drag/drop, rendered image, orbit, zoom, pan, fit, clear, original unchanged');
  }
  assert.equal(external.length, 0, 'Runtime attempted external requests');
  assert.equal(errors.length, 0, 'Uncaught browser errors');
  console.log('PASS: no external requests or uncaught browser errors');
} catch {
  console.error('FAIL: browser smoke test. No private diagnostics retained. Rerun without IFC_TEST_FILE to diagnose startup.');
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  if (server.exitCode === null && server.signalCode === null) await once(server, 'exit');
}
