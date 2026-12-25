// Procedural vehicles. All point along -Z.
import * as THREE from 'three';
import { Batch } from './assets.js';

const V = (x, y) => new THREE.Vector2(x, y);
// Extrudes a side profile (list of [z,y]) across the vehicle's width.
function profile(pts, width, bevel = .03) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => V(p[0], p[1]))), { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -(width / 2 - bevel)); g.rotateY(-Math.PI / 2); return g; // x->z, z->-x
}
const wheelRot = [0, 0, Math.PI / 2];

export function buildTank(kind = 'enemy') {
  const pal = kind === 'player' ? [0x6f6a48, 0x565538, 0x7d7654] : [0x8a7450, 0x6e5a3c, 0x9a835c], dark = 0x25231f;
  const h = new Batch(), root = new THREE.Group();
  h.add('paint', profile([[-3.35, .95], [-2.5, 1.42], [3.0, 1.5], [3.3, 1.2], [3.1, .55], [-2.9, .5]], 2.3), [0, 0, 0], pal[0]);
  for (const s of [-1, 1]) {
    // track run: a rounded loop with individual shoes
    const L = 2.55, R = .47, cy = .5, per = 4 * L + 2 * Math.PI * R, n = 74, shoe = new THREE.BoxGeometry(.6, .07, per / n * .84);
    for (let i = 0; i < n; i++) {
      let d = i / n * per, z, y, a;
      if (d < 2 * L) { z = -L + d; y = cy + R; a = 0; } else if (d < 2 * L + Math.PI * R) { a = (d - 2 * L) / R; z = L + Math.sin(a) * R; y = cy + Math.cos(a) * R; }
      else if (d < 4 * L + Math.PI * R) { z = L - (d - 2 * L - Math.PI * R); y = cy - R; a = Math.PI; } else { a = Math.PI + (d - 4 * L - Math.PI * R) / R; z = -L + Math.sin(a) * R; y = cy + Math.cos(a) * R; }
      h.add('steel', shoe, [s * 1.48, y, z], i % 2 ? 0x3a352e : 0x453f36, [a, 0, 0]);
    }
    for (let i = 0; i < 6; i++) { const z = -2.1 + i * .84; h.cyl('paint', s * 1.48, .42, z, .37, .37, .46, pal[1], wheelRot, 22); h.cyl('steel', s * 1.72, .42, z, .13, .16, .08, dark, wheelRot, 12); h.add('poly', new THREE.TorusGeometry(.35, .05, 6, 22), [s * 1.7, .42, z], 0x1c1b1a, [0, Math.PI / 2, 0]); }
    for (const z of [-2.55, 2.55]) h.cyl('steel', s * 1.48, .52, z, .36, .36, .4, 0x4b463c, wheelRot, 14);
    h.box('paint', s * 1.46, 1.13, 0, .74, .06, 6.3, pal[0]);
    for (let i = 0; i < 6; i++) h.box('paint', s * 1.85, .93, -2.4 + i * .95, .05, .5, .9, pal[i % 3], 1, [0, 0, s * .06]);
    h.box('paint', s * 1.5, 1.3, 1.6, .55, .3, 1.7, pal[2]); h.box('paint', s * 1.5, 1.28, -.7, .5, .24, 1.2, pal[1]);
    h.cyl('steel', s * .85, 1.12, -3.12, .11, .11, .16, 0x2f2d28, [Math.PI / 2, 0, 0]); h.box('glow', s * .85, 1.12, -3.21, .12, .12, .02, 0xffeec0);
    h.cyl('paint', s * .6, 1.45, 3.35, .24, .24, 1.0, pal[1], wheelRot, 14); h.box('glow', s * 1.3, 1.1, 3.28, .14, .08, .03, 0xaa1c10);
  }
  for (let i = 0; i < 9; i++) h.box('steel', 0, 1.51, 1.35 + i * .17, 1.7, .04, .07, 0x35322b);
  for (let i = 0; i < 5; i++) h.box('paint', -.9 + i * .45, 1.2, -2.98, .38, .28, .1, pal[2], 1, [-.95, 0, 0]);
  root.add(h.build());
  const turret = new THREE.Group(); turret.position.set(0, 1.5, .1); root.add(turret); const t = new Batch();
  const sh = new THREE.Shape([V(-.55, 1.6), V(.55, 1.6), V(1.28, .7), V(1.32, -1.0), V(.9, -1.75), V(-.9, -1.75), V(-1.32, -1.0), V(-1.28, .7)]);
  const tg = new THREE.ExtrudeGeometry(sh, { depth: .42, bevelEnabled: true, bevelSize: .16, bevelThickness: .14, bevelSegments: 3 }); tg.rotateX(-Math.PI / 2); t.add('paint', tg, [0, .16, 0], pal[0]);
  t.cyl('steel', 0, .02, 0, 1.15, 1.2, .14, dark, 0, 30);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) t.box('paint', s * (1.24 - i * .17), .4, -.62 - i * .28, .34, .46, .3, pal[(i + 2) % 3], 1, [0, s * .68, 0]);
  t.cyl('paint', .5, .86, .25, .36, .4, .26, pal[2], 0, 20); t.cyl('steel', .5, 1.0, .25, .3, .3, .05, 0x3b382f, 0, 20); t.cyl('paint', -.5, .82, .35, .32, .34, .12, pal[1], 0, 20);
  t.box('paint', -.55, .92, -.55, .3, .34, .36, pal[1]); t.box('glass', -.55, .95, -.74, .22, .2, .02, 0x223040);
  t.box('paint', 0, .45, 1.95, 2.1, .4, .55, pal[2]); for (let i = 0; i < 6; i++) t.cyl('steel', -1.0 + i * .4, .72, 1.95, .015, .015, .55, 0x3a372f, 0, 5);
  t.cyl('cloth', -.45, .74, 1.95, .13, .13, .9, 0x6d6748, wheelRot, 10); t.cyl('steel', -1.0, 1.7, 1.3, .008, .02, 2.2, 0x222222, 0, 5);
  t.box('gun', .5, 1.2, -.2, .08, .12, .8, 0x2a2a2c); t.cyl('gun', .5, 1.22, -.95, .022, .022, .9, 0x2a2a2c, [Math.PI / 2, 0, 0], 8); t.box('paint', .72, 1.14, -.1, .18, .2, .3, 0x4b4d33);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) t.cyl('steel', s * (1.2 + (i % 2) * .16), .62, -.1 + i * .22, .05, .05, .3, 0x4c4a40, [-.9, 0, s * -.4], 8);
  turret.add(t.build());
  const barrel = new THREE.Group(); barrel.position.set(0, .42, -1.5); turret.add(barrel); const b = new Batch(), rx = [Math.PI / 2, 0, 0];
  b.box('paint', 0, 0, -.12, .74, .46, .5, pal[1]); b.cyl('paint', 0, 0, -.6, .15, .2, .7, pal[2], rx, 18); b.cyl('paint', 0, 0, -2.4, .085, .105, 3.7, pal[0], rx, 18); b.cyl('paint', 0, 0, -2.5, .15, .15, .7, pal[2], rx, 18); b.cyl('steel', 0, 0, -4.2, .1, .1, .22, 0x34322c, rx, 18); b.cyl('gun', .27, .05, -.6, .025, .025, .6, 0x2a2a2c, rx, 8);
  barrel.add(b.build());
  if (kind === 'player') { const f = new Batch(); f.cyl('steel', 1.05, 1.5, 1.4, .012, .015, 1.7, 0xb0b0a8, 0, 6); turret.add(f.build()); }
  return { root, turret, barrel };
}

export function buildTruck() {
  const b = new Batch(), c = 0x64633f, c2 = 0x4d4c31, k = 0x1d1c1a;
  b.box('steel', 0, .75, .1, 1.0, .22, 6, 0x2c2a26);
  b.add('paint', profile([[-3.0, .75], [-3.05, 1.35], [-2.1, 1.5], [-1.7, 2.25], [-.75, 2.3], [-.7, .75]], 2.1, .05), [0, 0, 0], c);
  b.box('glass', 0, 1.86, -1.93, 1.75, .56, .04, 0x1b2429, 1, [.49, 0, 0]);
  for (const s of [-1, 1]) {
    b.box('glass', s * 1.055, 1.88, -1.2, .02, .48, .62, 0x1b2429); b.box('paint', s * 1.07, 1.1, -1.2, .02, .75, .9, c2); b.box('steel', s * 1.2, 1.9, -1.75, .22, .3, .05, k);
    b.cyl('steel', s * .78, 1.08, -3.07, .14, .14, .06, 0xcfcab8, [Math.PI / 2, 0, 0], 16);
    for (const z of [-2.2, 1.05, 2.15]) { b.cyl('poly', s * .95, .5, z, .5, .5, .34, k, wheelRot, 24); b.cyl('paint', s * 1.13, .5, z, .27, .27, .03, c2, wheelRot, 16); b.cyl('steel', s * 1.16, .5, z, .1, .1, .05, 0x55534a, wheelRot, 10); }
    b.box('paint', s * .95, 1.05, -2.25, .5, .08, 1.3, c2); b.box('wood', s * 1.13, 1.45, 1.2, .06, .7, 3.7, 0x6e6748, 1);
    b.cyl('paint', s * .9, .72, -.15, .24, .24, .8, c2, [Math.PI / 2, 0, 0], 14);
  }
  b.box('steel', 0, .62, -3.18, 2.2, .24, .16, 0x35332c); for (let i = 0; i < 7; i++) b.box('steel', -.42 + i * .14, 1.05, -3.06, .05, .42, .05, k);
  b.box('wood', 0, 1.06, 1.2, 2.3, .1, 3.7, 0x6e6748, 1); b.box('wood', 0, 1.45, 3.05, 2.3, .7, .06, 0x6e6748, 1); b.box('wood', 0, 1.45, -.62, 2.3, .7, .06, 0x6e6748, 1);
  const arc = new THREE.Shape(); arc.moveTo(-1.16, 0); arc.lineTo(-1.14, .8); arc.quadraticCurveTo(-1.05, 1.25, 0, 1.3); arc.quadraticCurveTo(1.05, 1.25, 1.14, .8); arc.lineTo(1.16, 0);
  b.add('cloth', new THREE.ExtrudeGeometry(arc, { depth: 3.6, bevelEnabled: false, curveSegments: 10 }), [0, 1.75, -.6], 0x777150);
  for (let i = 0; i < 5; i++) b.box('cloth', 0, 3.03, -.55 + i * .88, 1.3, .05, .07, 0x5d583d);
  return b.build();
}

export function buildHeli() {
  const root = new THREE.Group(), b = new Batch(), c = 0x5d665e, c2 = 0x47504a;
  b.add('paint', profile([[-4.2, 1.2], [-4.4, 1.6], [-3.6, 2.25], [-2.7, 2.95], [-1.2, 3.25], [2.2, 3.25], [3.3, 2.9], [3.3, 2.1], [2.4, .95], [-3.4, .85]], 2.3, .22), [0, 0, 0], c);
  b.add('paint', profile([[2.6, 3.1], [9.2, 3.2], [9.4, 2.85], [3.0, 2.0]], .7, .12), [0, 0, 0], c); b.add('paint', profile([[8.3, 3.0], [9.8, 5.2], [10.5, 5.2], [9.7, 2.9]], .22, .05), [0, 0, 0], c2); b.box('paint', 0, 3.1, 8.7, 3, .1, .7, c2);
  b.box('paint', 0, 3.6, .3, 1.5, .75, 3.2, c2); for (const s of [-1, 1]) {
    b.cyl('steel', s * .75, 3.55, .4, .3, .34, 2.2, 0x3b3e3b, [Math.PI / 2, 0, 0], 16); b.box('poly', s * 1.16, 2.0, .3, .04, 1.55, 2.2, 0x0e0f10); b.box('glass', s * 1.16, 2.2, -2.2, .03, .7, .9, 0x1a2530); for (let i = 0; i < 2; i++) b.box('glass', s * 1.17, 2.25, 1.9 + i * .0, .03, .5, .5, 0x1a2530);
    b.cyl('poly', s * 1.25, .38, .9, .38, .38, .25, 0x1b1b1b, wheelRot, 18); b.cyl('steel', s * 1.15, .75, .9, .06, .06, .9, 0x777777, 0, 8);
  }
  b.box('glass', 0, 2.42, -3.2, 1.9, .9, .05, 0x16222c, 1, [.62, 0, 0]); b.cyl('poly', 0, .32, -3.0, .3, .3, .22, 0x1b1b1b, wheelRot, 16); b.cyl('steel', 0, 4.2, .3, .14, .2, .7, 0x3a3a38, 0, 10); b.box('glow', 0, 5.25, 10.2, .12, .12, .12, 0xff2a1a);
  root.add(b.build());
  const rotor = new THREE.Group(); rotor.position.set(0, 4.5, .3); const r = new Batch(); for (let i = 0; i < 5; i++) { const a = i * Math.PI * .4; r.box('poly', Math.cos(a) * 3.9, 0, -Math.sin(a) * 3.9, 7.2, .05, .34, 0x26282a, 0, [0, a, 0]); } rotor.add(r.build()); root.add(rotor);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(7.6, 40), new THREE.MeshBasicMaterial({ color: 0x15171a, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false })); disc.rotation.x = -Math.PI / 2; rotor.add(disc);
  const tail = new THREE.Group(); tail.position.set(.35, 4.8, 10); const q = new Batch(); for (let i = 0; i < 4; i++) q.box('poly', 0, 0, 0, .04, 2.6, .18, 0x26282a, 0, [i * Math.PI / 4, 0, 0]); tail.add(q.build()); root.add(tail);
  return { root, rotor, tail };
}
