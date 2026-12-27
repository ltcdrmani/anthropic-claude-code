// The dragons' home: a stone court with nests, columns, a pool, fires and a training yard, on level ground behind the meadow.
import * as THREE from '../vendor/three.js';
import { mergeGeometries } from '../vendor/three.js';
import { BASE, block } from './world.js';
import { GodBase } from './godbase.js';
import { TYPES, STORE } from './data.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), cyl = (a, b, h, x, y, z, n = 16) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z);
const at = (a, r) => [BASE.x + Math.sin(a) * r, BASE.z + Math.cos(a) * r];   // angle 0 is the back of the court; the gate faces the meadow
const GOD = !STORE;   // the owner's court is white marble, gold and blue fire; the store edition keeps the plain one
function floorMap() {
  const c = document.createElement('canvas'), n = c.width = c.height = 1024, g = c.getContext('2d'); g.fillStyle = GOD ? '#c8a050' : '#6f7a74'; g.fillRect(0, 0, n, n); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647; g.translate(n / 2, n / 2);
  for (let k = 0; k < 13; k++) { const r0 = k * 39, r1 = r0 + 39, m = Math.max(1, Math.round(r1 * .11)); for (let i = 0; i < m; i++) { const a = (i + k % 2 * .5) / m * 6.2832, b = a + 6.2832 / m, v = 96 + R() * 46, w = k === 6 || k === 11; g.beginPath(); g.arc(0, 0, r1 - 1.5, a + 1.5 / r1, b - 1.5 / r1); g.arc(0, 0, r0 + 1.5, b - 1.5 / Math.max(9, r0), a + 1.5 / Math.max(9, r0), true); g.closePath(); g.fillStyle = GOD ? w ? `rgb(${v * .2 | 0},${v * .42 | 0},${v * 1.05 | 0})` : `rgb(${v * .55 + 106 | 0},${v * .55 + 101 | 0},${v * .55 + 92 | 0})` : w ? `rgb(${v * 1.12 | 0},${v * .82 | 0},${v * .5 | 0})` : `rgb(${v * .94 | 0},${v | 0},${v * .96 | 0})`; g.fill(); } }
  for (let i = 0; i < 5000; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 512; g.fillStyle = `rgba(${R() < .5 ? GOD ? '150,140,130' : '30,50,34' : '190,200,180'},${R() * .13})`; g.fillRect(Math.cos(a) * r, Math.sin(a) * r, 2 + R() * 7, 2 + R() * 7); }
  g.strokeStyle = g.fillStyle = GOD ? '#b8790e' : '#e6b85a'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 150, 0, 7); g.stroke(); for (const q of [1, -1]) { g.beginPath(); g.moveTo(0, -30); g.quadraticCurveTo(q * 60, -120, q * 128, -58); g.quadraticCurveTo(q * 92, -52, q * 96, -8); g.quadraticCurveTo(q * 62, -22, q * 54, 22); g.quadraticCurveTo(q * 32, 2, 0, 44); g.fill(); } g.beginPath(); g.moveTo(0, -112); g.lineTo(17, -72); g.lineTo(11, 60); g.lineTo(0, 122); g.lineTo(-11, 60); g.lineTo(-17, -72); g.fill();   // the emblem: a dragon with open wings
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}

export class Base {
  constructor(scene, y, low) {
    const g = this.group = new THREE.Group(); this.y = y; this.fires = []; this.nests = []; scene.add(g); const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
    const stone = new THREE.MeshStandardMaterial({ color: GOD ? 0xd8d2c6 : 0x8f9a92, roughness: GOD ? .35 : .85 }), dark = new THREE.MeshStandardMaterial({ color: GOD ? 0xc8bca4 : 0x4d5a58, roughness: GOD ? .5 : .9 }), gold = new THREE.MeshStandardMaterial({ color: 0xe0a840, metalness: .9, roughness: .32 }), wood = new THREE.MeshStandardMaterial({ color: 0x6a4426, roughness: .9 }), straw = new THREE.MeshStandardMaterial({ color: 0xc69a4c, roughness: 1 }), cloth = new THREE.MeshStandardMaterial({ color: GOD ? 0x1c48b8 : 0x8a1f2c, roughness: .8, side: THREE.DoubleSide }), glow = new THREE.MeshStandardMaterial({ color: GOD ? 0x90d0ff : 0xffb050, emissive: GOD ? 0x2a80ff : 0xff7a1a, emissiveIntensity: 2.4 });
    const R = BASE.r - 4; add(new THREE.CircleGeometry(R, 96).rotateX(-Math.PI / 2).translate(BASE.x, y + .1, BASE.z), new THREE.MeshStandardMaterial({ map: floorMap(), roughness: GOD ? .3 : .8 }), false); add(new THREE.CylinderGeometry(R + .6, R + 1.6, 1.2, 96, 1, true).translate(BASE.x, y - .5, BASE.z), dark, false);
    // columns round the back, joined by beams
    const S = [], G = [], B = [], K = [], F = []; let W = [], N = []; const cols = 11, ring = R - 1.5, span = 2.05; for (let i = 0; i < cols; i++) {
      const a = (i / (cols - 1) * 2 - 1) * span, [x, z] = at(a, ring), h = 15; S.push(cyl(1.15, 1.35, h, x, y + h / 2, z, 14), cyl(2, 2.2, 1, x, y + .5, z, 8), cyl(2, 1.4, 1.1, x, y + h + .5, z, 8)); G.push(cyl(1.45, 1.45, .35, x, y + 1.6, z, 14), cyl(1.32, 1.32, .35, x, y + h - .8, z, 14)); block(x, z, 1.6);
      if (i) { const b = a - span / (cols - 1), [mx, mz] = at(b, ring * Math.cos(span / (cols - 1))), l = 2 * ring * Math.sin(span / (cols - 1)) + 2.6; S.push(new THREE.BoxGeometry(l, 1.5, 2.6).rotateY(b).translate(mx, y + 16.7, mz)); if (i % 2) { const f = new THREE.PlaneGeometry(4.2, 8.5, 6, 1), p = f.attributes.position; for (let q = 0; q < p.count; q++) { p.setZ(q, Math.sin(p.getX(q) * 2.2) * .22); if (p.getY(q) < 0) p.setY(q, p.getY(q) + Math.abs(p.getX(q)) * .6); } B.push(f.rotateY(b + Math.PI).translate(mx, y + 11.7, mz)); const e = new THREE.OctahedronGeometry(.85).scale(1, 1.5, .2).rotateY(b).translate(mx - Math.sin(b) * .35, y + 12.4, mz - Math.cos(b) * .35); G.push(e); } }
    }
    // the gate: two towers with fires on top
    for (const q of [1, -1]) { const [x, z] = at(Math.PI + q * .34, ring); S.push(cyl(2.1, 2.7, 11, x, y + 5.5, z, 8)); K.push(cyl(2.9, 2.2, 1.3, x, y + 11.5, z, 8)); G.push(cyl(2.35, 2.35, .4, x, y + 9.6, z, 8)); block(x, z, 2.7); this.fires.push(V(x, y + 12.6, z)); F.push(new THREE.SphereGeometry(1.7, 12, 6, 0, 6.3, 0, 1.57).scale(1, .5, 1).translate(x, y + 12.1, z)); }
    for (const a of [.75, -.75, 2.35, -2.35]) { const [x, z] = at(a, 13); K.push(cyl(.35, .6, 2.6, x, y + 1.3, z, 8), cyl(1.5, .7, .9, x, y + 2.9, z, 10)); F.push(new THREE.SphereGeometry(1.2, 10, 6, 0, 6.3, 0, 1.57).scale(1, .45, 1).translate(x, y + 3.3, z)); block(x, z, 1.1); this.fires.push(V(x, y + 3.6, z)); }
    // nests: a ring of branches filled with straw, some with an egg. The one in the middle is the player's own bed: it has a gold rim and grows to fit
    let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, eggs = []; for (let i = 0; i < 9; i++) {
      const own = i === 8, a = own ? 0 : (i % 2 ? 1 : -1) * (.54 + (i >> 1) * .36), W0 = W, N0 = N; if (own) { W = []; N = []; }
      const [x, z] = at(a, R - 9.5); if (!own) this.nests.push({ x, z, a: a + Math.PI }); N.push(new THREE.CylinderGeometry(3.5, 3.9, .5, 20).translate(x, y + .3, z)); for (let k = 0; k < 34; k++) { const q = k / 34 * 6.283, l = 2.6 + rnd() * 1.4; W.push(new THREE.CylinderGeometry(.1, .17, l, 5).rotateZ(1.57 + (rnd() - .5) * .5).rotateY(-q + 1.57 + (rnd() - .5) * .5).translate(x + Math.cos(q) * 3.9, y + .35 + rnd() * .75, z + Math.sin(q) * 3.9)); } if (!own && i % 4 === 1) eggs.push([x, z]);
      if (own) { const b = this.bed = new THREE.Group(), home = L => mergeGeometries(L.map(q => q.index ? q.toNonIndexed() : q)).translate(-x, -y, -z); for (const [geo, mat] of [[home(W), wood], [home(N), straw], [new THREE.TorusGeometry(4.45, .16, 8, 56).rotateX(Math.PI / 2).translate(0, .3, 0), gold]]) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; b.add(m); } b.position.set(x, y, z); b.rotation.y = Math.PI; b.top = .4; g.add(b); this.crib = b.clone(); this.crib.top = .4; g.add(this.crib); this.fit(1); W = W0; N = N0; }
    }
    const E = eggs.map(([x, z], i) => { const m = add(new THREE.SphereGeometry(.75, 20, 14).scale(1, 1.35, 1).rotateZ(.25), new THREE.MeshStandardMaterial({ color: [0x3fa8a0, 0xb0503a, 0x7a58c0][i % 3], roughness: .35, emissive: [0x0c4a48, 0x4a1408, 0x281060][i % 3], emissiveIntensity: .7 })); m.position.set(x + Math.sin(Math.atan2(BASE.x - x, BASE.z - z)) * 2.7 , y + 1.2, z + Math.cos(Math.atan2(BASE.x - x, BASE.z - z)) * 2.7); return m; });
    // a drinking pool
    const [px, pz] = at(Math.PI + 1.05, R - 9); S.push(new THREE.TorusGeometry(5, .7, 8, 40).rotateX(Math.PI / 2).translate(px, y + .45, pz)); add(new THREE.CircleGeometry(4.9, 40).rotateX(-Math.PI / 2).translate(px, y + .5, pz), new THREE.MeshStandardMaterial({ color: 0x1f8f9c, roughness: .06, metalness: .3, emissive: 0x0a4a55, emissiveIntensity: .8 }), false); this.pool = [px, pz];
    const all = L => mergeGeometries(L.map(q => q.index ? q.toNonIndexed() : q)); add(all(S), stone); add(all(G), gold); add(all(K), dark); add(all(W), wood); add(all(N), straw, false); add(all(B), cloth); add(all(F), glow, false); if (!STORE) this.god = new GodBase(g, y, low);
  }
  /** Size the player's nest, and keep the mini's half-size one beside it, a little towards the court so neither touches a neighbour. */
  fit(s) { const b = this.bed, a = b.rotation.y; b.scale.setScalar(s); this.crib.scale.setScalar(s / 2); this.crib.position.set(b.position.x + (Math.cos(a) * .5 + Math.sin(a) * .866) * 7.2 * s, b.position.y, b.position.z + (Math.cos(a) * .866 - Math.sin(a) * .5) * 7.2 * s); }
  update(dt, cam, fx) { const d = Math.hypot(cam.x - BASE.x, cam.z - BASE.z); this.group.visible = d < 620; if (!STORE && d < 620) this.god.update(dt, d < 190, fx); if (d < 170) for (const p of this.fires) if (Math.random() < dt * 26) fx.emit(p, 1, { c: GOD ? 0xd0f0ff : 0xffc050, c2: GOD ? 0x1c60ff : 0xff4a08, speed: 1.2, dir: V(0, 1.2, 0), spread: .5, size: 1.5, life: .8, grav: -3, r: .6 }); }
}

const straw = new THREE.MeshStandardMaterial({ color: 0xc69a4c, roughness: 1 }), post = new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: .9 }), rings = [0xf2ead8, 0xd03a28, 0xf2ead8, 0xd03a28].map(color => new THREE.MeshStandardMaterial({ color, roughness: .7 })); let dummy;
/** A practice target: a straw figure with a bullseye. Geometry is shared, so removing one costs nothing. */
export function makeTarget() {
  dummy ??= [[mergeGeometries([cyl(.22, .3, 5, 0, 2.5, 0, 8), box(4, .3, .3, 0, 3.6, 0)]), post], [mergeGeometries([new THREE.SphereGeometry(.75, 14, 10).translate(0, 5.3, 0), cyl(1, .7, 2.6, 0, 3, 0, 14)]), straw], ...[1.7, 1.25, .8, .36].map((r, i) => [new THREE.CylinderGeometry(r, r, .14 + i * .06, 28).rotateX(Math.PI / 2).translate(0, 3.2, 1.05), rings[i]])];
  const g = new THREE.Group(); for (const [geo, mat] of dummy) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); } return g;
}
/** A ring to fly through. */
export function makeRing(r) { const m = new THREE.MeshStandardMaterial({ color: 0x40d0c0, emissive: 0x20a090, emissiveIntensity: .8, roughness: .3 }), g = new THREE.Mesh(new THREE.TorusGeometry(r, r * .055, 10, 56), m); g.lit = on => { m.color.set(on ? 0xffc040 : 0x40d0c0); m.emissive.set(on ? 0xff9a10 : 0x20a090); m.emissiveIntensity = on ? 2.2 : .8; }; g.drop = () => { g.removeFromParent(); g.geometry.dispose(); m.dispose(); }; return g; }
/** The crystal that throws light at you in the Guard drill. */
export function makeTotem() { const g = new THREE.Group(), c = new THREE.Mesh(new THREE.OctahedronGeometry(1.5).scale(1, 1.8, 1), new THREE.MeshStandardMaterial({ color: 0xff7050, emissive: 0xd02a10, emissiveIntensity: 1.6, roughness: .15, flatShading: true })); g.add(new THREE.Mesh(cyl(1, 1.7, 3, 0, 1.5, 0, 8), post)); c.position.y = 6; c.castShadow = true; g.add(c); g.gem = c; return g; }
