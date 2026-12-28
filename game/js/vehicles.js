// Procedural vehicles. All point along -Z.
import * as THREE from 'three';
import { A, Batch } from './assets.js';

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

// The helicopter you fly: a smooth lofted body, stub wings with rocket pods, a chin gun and skids.
export function buildGunship() {
  const C = 0x59646a, C2 = 0x444e54, K = 0x1c1e20, rx = [Math.PI / 2, 0, 0], root = new THREE.Group(), b = new Batch();
  // stations along the body: z, half width, half height, centre height, squareness
  const ST = [[-4.7, .05, .05, 1.3, 2], [-4.55, .27, .2, 1.3, 2.1], [-3.9, .56, .41, 1.36, 2.4], [-3.1, .8, .66, 1.5, 2.6], [-2.1, 1.0, 1.04, 1.8, 2.8], [-.8, 1.08, 1.16, 1.88, 3], [.8, 1.06, 1.14, 1.9, 3], [1.9, .86, .95, 2.0, 2.6], [2.8, .5, .62, 2.2, 2.3], [3.8, .31, .38, 2.36, 2], [5.6, .23, .27, 2.46, 2], [7.4, .17, .2, 2.56, 2], [7.7, .04, .06, 2.58, 2]];
  const at = z => { let i = 0; while (i < ST.length - 2 && z > ST[i + 1][0]) i++; const a = ST[Math.max(0, i - 1)], p = ST[i], q = ST[i + 1], n = ST[Math.min(ST.length - 1, i + 2)], t = Math.max(0, Math.min(1, (z - p[0]) / (q[0] - p[0]))), d = q[0] - p[0]; return [1, 2, 3, 4].map(k => { const m0 = (q[k] - a[k]) / (q[0] - a[0] || 1) * d, m1 = (n[k] - p[k]) / (n[0] - p[0] || 1) * d, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * q[k] + (t3 - t2) * m1; }); };
  const skin = (z0, z1, a0, a1, off, nz, na) => { // angle 0 is the right side, a quarter turn is the top
    const P = [], U = [], I = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= na; i++) { const z = z0 + (z1 - z0) * j / nz, a = a0 + (a1 - a0) * i / na, [w, h, y, e] = at(z), c = Math.cos(a), s = Math.sin(a), r = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e); P.push(c * r * (Math.max(.01, w) + off), y + s * r * (Math.max(.01, h) + off), z); U.push(z / 2, a); if (j < nz && i < na) { const k = j * (na + 1) + i, m = k + na + 1; I.push(k, k + 1, m, k + 1, m + 1, m); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  };
  const PI = Math.PI; b.add('hull', skin(-4.7, 7.7, -PI / 2, PI * 1.5, 0, 74, 34), [0, 0, 0], C);
  for (const s of [-1, 1]) { // glazing: windscreen halves, side windows, cabin windows
    const f = (z0, z1, a0, a1) => b.add('glass', skin(z0, z1, s > 0 ? a0 : PI - a1, s > 0 ? a1 : PI - a0, .03, 22, 16), [0, 0, 0], 0x12202b);
    f(-3.35, -1.75, .52, PI / 2 - .04); f(-3.0, -1.75, -.02, .46); f(-1.6, -.95, .05, .62); f(.75, 1.35, .1, .6); b.add('hull', skin(-.82, .62, s > 0 ? -.72 : PI - .66, s > 0 ? .66 : PI + .72, .02, 22, 18), [0, 0, 0], C2); b.add('glass', skin(-.55, .35, s > 0 ? .1 : PI - .56, s > 0 ? .56 : PI - .1, .035, 16, 10), [0, 0, 0], 0x12202b); b.box('steel', s * 1.1, 1.72, .45, .04, .05, .2, 0x9a9c98);
    // skids
    b.cyl('steel', s * 1.18, .1, -.35, .055, .055, 4.2, 0x3a3d3d, rx, 12); b.add('steel', new THREE.TorusGeometry(.38, .055, 8, 10, PI / 2.6), [s * 1.18, .48, -2.44], 0x3a3d3d, [0, -PI / 2, -PI / 2]); for (const z of [-1.5, .9]) b.cyl('steel', s * .96, .52, z, .04, .05, 1.0, 0x3a3d3d, [0, 0, s * .5], 10);
    // stub wing, rocket pod and missile rail
    b.box('hull', s * 1.6, 1.42, .1, 1.3, .09, .72, C2, 1, [0, 0, s * -.05]); b.cyl('hull', s * 1.98, 1.16, -.05, .21, .21, 1.35, 0x4a5236, rx, 22); b.cyl('steel', s * 1.98, 1.16, -.74, .16, .21, .06, K, rx, 22); for (let i = 0; i < 7; i++) { const a = i * PI / 3, r = i ? .11 : 0; b.cyl('poly', s * 1.98 + Math.cos(a) * r, 1.16 + Math.sin(a) * r, -.775, .036, .036, .02, 0x050505, rx, 10); } b.box('steel', s * 1.98, 1.37, .0, .06, .14, .5, K);
    // engine intakes and exhausts
    b.cyl('hull', s * .5, 3.12, .55, .3, .34, 2.1, C2, rx, 18); b.cyl('poly', s * .5, 3.12, -.52, .24, .24, .05, 0x0a0a0a, rx, 18); b.cyl('steel', s * .56, 3.12, 1.75, .2, .24, .4, 0x5b5148, [PI / 2, 0, s * .22], 16);
    b.box('glow', s * 1.12, 1.62, -2.2, .05, .06, .1, s > 0 ? 0x30ff60 : 0xff3020); b.box('hull', s * .72, 2.62, 6.3, 1.25, .06, .5, C2); b.box('hull', s * 1.34, 2.72, 6.35, .05, .7, .62, C2);
  }
  b.add('hull', new THREE.SphereGeometry(1, 24, 14), [0, 3.05, .5], C, [0, 0, 0], [.72, .42, 2.0]); b.cyl('steel', 0, 3.55, .1, .1, .17, .7, 0x4a4b49, 0, 14); b.cyl('steel', 0, 3.86, .1, .26, .22, .16, 0x35373a, 0, 16);
  b.add('hull', profile([[6.9, 2.5], [7.75, 4.15], [8.3, 4.15], [7.95, 2.5]], .16, .05), [0, 0, 0], C2); b.box('steel', 0, 1.9, 7.5, .05, .7, .05, 0x3a3d3d, 1, [-.4, 0, 0]); b.box('glow', 0, 4.24, 8.0, .08, .08, .08, 0xff2a1a);
  b.add('poly', new THREE.SphereGeometry(.24, 18, 12), [0, .92, -3.75], K); b.cyl('glass', 0, .93, -3.98, .11, .11, .03, 0x223a52, rx, 16); b.cyl('steel', .75, 2.75, -3.2, .012, .012, .7, 0x888888, rx, 6);
  root.add(b.build());
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(.62, .42), new THREE.MeshStandardMaterial({ map: A.tex.flag, roughness: .7 })); for (const s of [-1, 1]) { const m = s > 0 ? fl : fl.clone(); m.position.set(s * .31, 2.45, 4.6); m.rotation.y = s * PI / 2; root.add(m); }
  const gun = new THREE.Group(); gun.position.set(0, .86, -2.75); const q = new Batch(); q.cyl('gun', 0, 0, 0, .17, .2, .22, 0x2a2c2e, 0, 16); q.box('gun', 0, -.13, -.1, .16, .16, .5, 0x26282a); for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3; q.cyl('gun', Math.cos(a) * .035, -.13 + Math.sin(a) * .035, -.75, .016, .016, .95, 0x1c1d1f, rx, 8); } q.cyl('gun', 0, -.13, -1.1, .06, .06, .05, 0x1c1d1f, rx, 12); gun.add(q.build()); root.add(gun);
  const rotor = new THREE.Group(); rotor.position.set(0, 3.95, .1); const r = new Batch(); for (let i = 0; i < 4; i++) { const a = i * PI / 2; r.box('poly', Math.cos(a) * 2.75, 0, -Math.sin(a) * 2.75, 4.7, .045, .3, 0x202326, 0, [.05, a, 0]); r.box('steel', Math.cos(a) * .4, 0, -Math.sin(a) * .4, .5, .08, .13, 0x4a4b49, 0, [0, a, 0]); r.box('poly', Math.cos(a) * 4.95, .001, -Math.sin(a) * 4.95, .3, .047, .3, 0xc9b24a, 0, [.05, a, 0]); } rotor.add(r.build()); root.add(rotor);
  const disc = (n, x, y, z, vert) => { const m = new THREE.Mesh(new THREE.RingGeometry(n * .12, n, 48, 1), new THREE.MeshBasicMaterial({ color: 0x1a1d20, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })); m.position.set(x, y, z); if (vert) m.rotation.y = PI / 2; else m.rotation.x = -PI / 2; root.add(m); return m; }, blur = disc(5.1, 0, 3.96, .1), blur2 = disc(.85, .24, 3.75, 8.0, true);
  const tail = new THREE.Group(); tail.position.set(.2, 3.75, 8.0); const u = new Batch(); for (let i = 0; i < 2; i++) u.box('poly', 0, 0, 0, .03, 1.7, .14, 0x202326, 0, [i * PI / 2, 0, 0]); tail.add(u.build()); root.add(tail);
  return { root, rotor, tail, gun, blur, blur2 };
}
