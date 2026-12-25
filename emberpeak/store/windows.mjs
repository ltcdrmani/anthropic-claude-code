// Wraps dist/web as an app. `node windows.mjs` makes the Windows one; `node windows.mjs linux` is for testing.
import { packager } from '@electron/packager';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
const at = p => new URL(p, import.meta.url), platform = process.argv[2] || 'win32';
await rm(at('dist/app/'), { recursive: true, force: true }); await mkdir(at('dist/app/'), { recursive: true });
await cp(at('dist/web/'), at('dist/app/web/'), { recursive: true }); await cp(at('app.cjs'), at('dist/app/app.cjs'));
await writeFile(at('dist/app/package.json'), JSON.stringify({ name: 'dragon-master', productName: 'Dragon Master', version: '1.0.0', main: 'app.cjs' }));
// A Windows icon file is a small header around the PNG.
const png = await readFile(at('icon.png')), head = Buffer.alloc(22); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18); await writeFile(at('dist/icon.ico'), Buffer.concat([head, png]));
const version = JSON.parse(await readFile(at('package.json'))).devDependencies.electron;
console.log(await packager({ dir: at('dist/app/').pathname, out: at('dist/').pathname, name: 'Dragon Master', platform, arch: 'x64', electronVersion: version, asar: true, overwrite: true, prune: false, icon: at('dist/icon.ico').pathname, win32metadata: { ProductName: 'Dragon Master', FileDescription: 'Dragon Master' } }));
