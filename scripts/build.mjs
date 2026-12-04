import { cp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
await rm('dist', { recursive: true, force: true });
await cp('src', 'dist', { recursive: true });
await mkdir('dist/vendor', { recursive: true });
await cp('LICENSE', 'dist/LICENSE.txt');
await cp('THIRD-PARTY-NOTICES.md', 'dist/THIRD-PARTY-NOTICES.txt');
const assets = {
  'three/build/three.module.js': 'three.module.js',
  'three/build/three.core.js': 'three.core.js',
  'three/examples/jsm/controls/OrbitControls.js': 'OrbitControls.js',
  'three/LICENSE': 'THREE-LICENSE.txt',
  'web-ifc/web-ifc-api.js': 'web-ifc-api.js',
  'web-ifc/web-ifc.wasm': 'web-ifc.wasm',
  'web-ifc/LICENSE.md': 'WEB-IFC-LICENSE.txt',
};
const hashes = {};
for (const [source, target] of Object.entries(assets)) {
  await cp(`node_modules/${source}`, `dist/vendor/${target}`);
  hashes[target] = createHash('sha256').update(await readFile(`dist/vendor/${target}`)).digest('hex');
}
await writeFile('dist/vendor/manifest.json', JSON.stringify({
  versions: { three: '0.184.0', 'web-ifc': '0.0.81' }, sha256: hashes,
}, null, 2) + '\n');
console.log('Offline runtime built in dist/ (including licenses and asset hashes).');
