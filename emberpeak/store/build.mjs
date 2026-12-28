// Builds the edition for other people into dist/web: one script, local fonts, no hacks, no infinite power, no test handle.
// `node build.mjs --test` keeps the test handle and writes to dist/test instead.
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
// The switch becomes a plain `true` in every file, so the bundler can delete whatever it rules out.
const edition = { name: 'edition', setup(b) { b.onLoad({ filter: /emberpeak\/js\/[a-z]+\.js$/ }, async ({ path }) => ({ contents: (await readFile(path, 'utf8')).replace(/export const STORE = [^\n]*\n/, '').replace(/(import \{[^}]*?), STORE \}/, '$1 }').replace(/\bSTORE\b/g, 'true') })); } };
const test = process.argv.includes('--test'), src = new URL('../', import.meta.url), out = new URL(test ? 'dist/test/' : 'dist/web/', import.meta.url);
await rm(out, { recursive: true, force: true }); await mkdir(out, { recursive: true });
await build({ entryPoints: [new URL('js/main.js', src).pathname], outfile: new URL('game.js', out).pathname, bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'none', logOverride: { 'duplicate-object-key': 'silent' }, plugins: [edition], define: { 'globalThis.__TEST__': String(test) } });
let page = await readFile(new URL('index.html', src), 'utf8');
const swap = (a, b) => { const was = page; page = page.replace(a, b); if (page === was) throw new Error(`index.html changed: ${a}`); };
swap(/<script>\/\* A host[\s\S]*?<\/script>\n/, ''); swap(/<meta name="claude:search"[^>]*>\n/, '<meta name="description" content="Hatch, raise and ride with dragons in a glowing valley, and battle wild dragons and gods.">\n');
swap(/<link rel="preconnect"[^\n]*\n/, ''); swap(/<link rel="stylesheet" href="https:[^\n]*\n/, '<link rel="icon" href="icon.png">\n<link rel="stylesheet" href="fonts/fonts.css">\n');
swap('<button id="bWx"></button>', ''); swap('<button id="world"></button>', ''); swap('<button id="omega"></button><button id="powers"></button>', ''); swap('<div id="abil" role="group" aria-label="Gun abilities"><button id="abAll"></button><button id="abIce"></button><button id="abZap"></button><button id="abPull"></button><button id="abMet"></button><button id="abField"></button><button id="abWarp"></button><button id="abDrone"></button></div><div id="abil2" role="group" aria-label="More abilities"><button id="abTwist"></button><button id="abQuake"></button><button id="abEyes"></button><button id="abHeal"></button><button id="abClone"></button><button id="abRoar"></button><button id="abRing"></button><button id="abGems"></button></div>', ''); swap('<button id="hack"></button>', ''); swap('<button id="mind"></button>', ''); swap('<button id="time"></button>', ''); swap('js/main.js', 'game.js');
await writeFile(new URL('index.html', out), page);
await writeFile(new URL('styles.css', out), await readFile(new URL('styles.css', src)));
await cp(new URL('fonts/', import.meta.url), new URL('fonts/', out), { recursive: true });
await cp(new URL('icon.png', import.meta.url), new URL('icon.png', out)).catch(() => console.warn('no icon.png yet'));
await cp(new URL('vendor/three.LICENSE.txt', src), new URL('three.LICENSE.txt', out));
// Stop the build if anything meant only for the owner slipped through.
const game = await readFile(new URL('game.js', out), 'utf8'), bad = ['Hacker mode', 'data-hack', 'Hack the bank', 'crashed', 'onehit', 'World Orbit', 'Orbital Railgun charging', 'Infinity Blaster', 'Omega Gun', 'Gravity Bomb', 'Meteor Storm', 'Force Field', 'Warp Strike', 'Gun Drones', 'Laser Eyes', 'Sonic Roar', 'Space Laser', 'element powers', 'Freezes everyone', 'shoot right through', 'Gold Touch', 'God Base', 'Night has fallen', 'Weather control', 'Tree control', 'Acid rain', 'CHAOS STORM', 'God Trial', 'Crystal Storm', 'mega bomb', 'poison cloud', 'swarm of homing', 'Rage! Nothing', 'Diamond Rain', 'Earthquake', 'Fire All', 'Chain Lightning', 'Robot God', 'KICKED', 'Fighting hacks', 'Instant win', 'Life steal', 'Teleported to the', '1000000,', 'nfinite health', 'nfinite damage', 'Orbital Railgun', 'Mind Control', 'Time Stop', 'Time is paused', ...(test ? [] : ['__ember'])].filter(w => game.includes(w));
if (bad.length) throw new Error('Owner-only code is still in the build: ' + bad.join(', '));
console.log(`${out.pathname}: game.js ${(game.length / 1e6).toFixed(2)} MB, clean`);
