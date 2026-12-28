// Builds a level's scenery: ground, buildings, towers, props, vegetation, sky and lights.
import * as THREE from 'three';
import { A, Batch, boxGeo, loadSky } from './assets.js';
import { Physics } from './physics.js';
import { buildTruck } from './vehicles.js';
import { buildGun, buildGrenade } from './weapons.js';
import { NOISE, DETAIL, ENV, skyDome, mountains } from './look.js';

const rngOf = s => () => ((s = Math.imul(s ^ s >>> 15, s | 1), s ^= s + Math.imul(s ^ s >>> 7, s | 61), (s ^ s >>> 14) >>> 0) / 4294967296);
const pick = (r, a) => a[Math.floor(r() * a.length)];

// Lighting presets. u = where the sun sits in the sky photo, so shadows match the picture.
export const TIMES = {
  night:    { cloud: 0.38, sky: 'night', u: .30, el: 38, sun: 0xa9c0ff, si: 2.7, env: 1.3, bg: .34, fog: 0x18213a, fd: .009, exp: 1.22, hill: 0x2b3347 },
  dawn:     { cloud: 0.5, sky: 'overcast', u: .055, el: 16, sun: 0xffc48a, si: 3.3, env: 0.9, bg: .95, fog: 0xb39c84, fd: .0052, exp: 0.97, hill: 0x9a8a78 },
  day:      { cloud: 0.5, sky: 'day', u: .60, el: 27, sun: 0xffe2b8, si: 4.7, env: 0.9, bg: 1, fog: 0xc9b89c, fd: .0036, exp: 0.89, hill: 0xb09c80 },
  noon:     { cloud: 0.56, sky: 'noon', u: .60, el: 44, sun: 0xfff0d8, si: 5.0, env: 0.92, bg: 1, fog: 0xbfb6a4, fd: .0034, exp: 0.82, hill: 0xa89a84 },
  sunset:   { cloud: 0.55, sky: 'sunset', u: .60, el: 13, sun: 0xffcfa8, si: 4.3, env: 1.3, bg: .95, fog: 0xab9688, fd: .0052, exp: 1.06, hill: 0x8a6c62 },
  fire:     { cloud: 0.62, sky: 'fire', u: .665, el: 12, sun: 0xffc9a0, si: 4.1, env: 1.45, bg: 1, fog: 0x98807c, fd: .0055, exp: 1.1, hill: 0x6c5054 },
  overcast: { cloud: 0.5, sky: 'overcast', u: .055, el: 40, sun: 0xe8e4dc, si: 2.3, env: 1.25, bg: .9, fog: 0x9b9c9a, fd: .0075, exp: 1.08, hill: 0x80807c },
  storm:    { cloud: 0, sky: 'overcast', u: .055, el: 45, sun: 0xffcf96, si: 1.6, env: 1.15, bg: .5, fog: 0xa07a4e, fd: .026, exp: 1.0, hill: 0x8f6d48 },
};

export class World {
  constructor(scene, def, seed) {
    this.scene = scene; this.def = def; this.rnd = rngOf(seed);
    this.hx = def.size[0]; this.hz = def.size[1];
    this.phys = new Physics(this.hx, this.hz);
    this.root = new THREE.Group(); scene.add(this.root);
    this.batch = new Batch(); this.ladders = []; this.props = []; this.lights = []; this.fires = []; this.towers = {}; this.tankSpots = [];
    this.roads = []; this.keep = []; this.spin = []; this.zones = []; this.armouries = []; this.pads = []; this.time = TIMES[def.time];
  }
  solid(x, y, z, w, h, d, o) { return this.phys.add(x, y, z, w, h, d, o); }
  clearOf(x, z, r) { return !this.zones.some(q => x > q[0] - r && x < q[1] + r && z > q[2] - r && z < q[3] + r) && !this.phys.boxes.some(b => b.y0 < 2 && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r); }

  // ---------- builder vocabulary used by levels.js ----------
  road(pts, w = 6) { this.roads.push({ pts, w }); }

  house(x, z, w, d, h, o = {}) {
    const B = this.batch, r = this.rnd, tint = o.tint ?? pick(r, [0xf2dcc0, 0xe6cba8, 0xd9c2a4, 0xf0e2cf, 0xcdb798]);
    const M = o.mat || 'mud', wood = pick(r, [0x7a8c8a, 0x9a7a58, 0x5f7d86, 0x8a6a4a]);
    B.add(M, boxGeo(w, h, d, 3), [x, h / 2, z], tint, [0, 0, 0], [1, 1, 1], true);
    B.box(M, x, .18, z, w + .22, .36, d + .22, 0x9c8a74, 3);
    // parapet
    const ph = .5 + r() * .25, t = .24;
    for (const [px, pz, pw, pd] of [[x, z - d / 2 + t / 2, w, t], [x, z + d / 2 - t / 2, w, t], [x - w / 2 + t / 2, z, t, d], [x + w / 2 - t / 2, z, t, d]]) B.box(M, px, h + ph / 2, pz, pw, ph, pd, tint, 3);
    this.solid(x, 0, z, w, h + ph, d);
    // openings on all four faces
    const face = (n, cx, cz, len, ry) => {
      const put = (mat, off, y, out, bw, bh, bd, col, uv) => {
        const ox = n === 'e' ? out : n === 'w' ? -out : off, oz = n === 's' ? out : n === 'n' ? -out : off;
        B.add(mat, boxGeo(bw, bh, bd, uv || 1.6), [cx + ox, y, cz + oz], col, [0, ry, 0]);
      };
      const floors = Math.max(1, Math.floor(h / 3)), slots = Math.max(1, Math.floor(len / 2.6));
      const doorAt = (o.door || 's') === n ? Math.floor(slots / 2) : -1;
      for (let f = 0; f < floors; f++) for (let s = 0; s < slots; s++) {
        const off = (s + .5) * len / slots - len / 2, y0 = f * 3;
        if (f === 0 && s === doorAt) {
          put('poly', off, 1.08, .0, 1.12, 2.16, .1, 0x14100c);
          put('wood', off, 1.06, .03, 1.0, 2.1, .1, wood, 1.2);
          put('wood', off, 2.24, .08, 1.5, .18, .22, 0x6b5138);
          for (const s2 of [-1, 1]) put('wood', off + s2 * .62, 1.1, .06, .14, 2.2, .18, 0x6b5138);
          put('concrete', off, .1, .42, 1.6, .2, .7, 0xb8aa98);
        } else if (r() < .72) {
          put('glass', off, y0 + 1.75, .0, .94, 1.04, .08, r() < .5 ? 0x11161a : 0x1d2226);
          for (const [a, b, c, e] of [[0, .56, 1.14, .1], [0, -.56, 1.26, .12], [-.52, 0, .1, 1.1], [.52, 0, .1, 1.1], [0, 0, .05, 1.0], [0, .05, .95, .05]]) put('wood', off + a, y0 + 1.75 + b, .06, c, e, .13, 0x71583e);
          if (r() < .5) for (const s2 of [-1, 1]) put('wood', off + s2 * .86, y0 + 1.75, .05, .56, 1.12, .06, wood, 1.2);
        }
      }
      if (r() < .8) for (let i = 0; i < len / 1.1; i++) { // exposed roof beams
        const off = (i + .5) * 1.1 - len / 2; if (Math.abs(off) < len / 2 - .2) put('wood', off, h - .28, .22, .16, .16, .5, 0x6f573d);
      }
    };
    face('s', x, z + d / 2, w, 0); face('n', x, z - d / 2, w, 0); face('e', x + w / 2, z, d, Math.PI / 2); face('w', x - w / 2, z, d, Math.PI / 2);
    // small things that make a building look lived in: pipes, cooling units, wires, rubble along the walls
    const q = rngOf(Math.round(x * 73 + z * 31) + 5), sd = q() < .5 ? -1 : 1, px0 = x + sd * (w / 2 + .06), pz0 = z + (q() - .5) * d * .7;
    B.cyl('steel', px0, h / 2, z + d / 2 - .3, .045, .045, h, 0x7d7668, 0, 8); B.box('steel', px0, h - .1, z + d / 2 - .3, .16, .16, .16, 0x6a6458);
    if (q() < .7) { const y = h > 5 ? 4.6 : 2.45; B.box('paint', px0 + sd * .2, y, pz0, .42, .55, .8, 0xc9c5b8); B.cyl('poly', px0 + sd * .42, y, pz0, .22, .22, .02, 0x33353a, [0, 0, Math.PI / 2], 18); for (const s of [-1, 1]) B.box('steel', px0 + sd * .18, y - .3, pz0 + s * .3, .4, .03, .03, 0x55504a); B.box('poly', px0 + sd * .02, y - .9, pz0 + .3, .03, 1.2, .03, 0x2c2c2a); }
    for (let i = 0; i < 9; i++) { const a = q() < .5, s = q() < .5 ? -1 : 1, o = .18 + q() * .5, k = .1 + q() * .2; B.add(q() < .6 ? 'brick' : 'concrete', boxGeo(k * 1.7, k * .8, k, 1), [a ? x + (q() - .5) * w : x + s * (w / 2 + o), k * .3, a ? z + s * (d / 2 + o) : z + (q() - .5) * d], 0xb59a86, [q() * .5, q() * 6, q() * .4]); }
    // rooftop clutter
    if (r() < .6) { const rx = x + (r() - .5) * w * .5, rz = z + (r() - .5) * d * .5; B.cyl('paint', rx, h + .95, rz, .6, .6, 1.3, pick(r, [0x2a2c30, 0x3b5a78, 0xb9b6ac])); B.box('steel', rx, h + .18, rz, 1.1, .3, 1.1, 0x55504a); }
    if (r() < .5) { const rx = x - w * .3, rz = z + d * .25; B.cyl('steel', rx, h + 1.2, rz, .03, .03, 2.4, 0x777777, 0, 6); for (let i = 0; i < 4; i++) B.box('steel', rx, h + 1.7 + i * .2, rz, .9 - i * .15, .025, .025, 0x888888); }
    if (o.awning ?? r() < .4) {
      const s = o.door === 'n' ? -1 : 1, zz = z + s * (d / 2 + .95);
      B.add('cloth', boxGeo(Math.min(w * .8, 4.5), .04, 2, 2), [x, 2.55, zz], pick(r, [0x8c3b2e, 0x3f5f6b, 0xa8895a, 0x5a6b48]), [s * .2, 0, 0]);
      for (const sx of [-1, 1]) B.cyl('wood', x + sx * Math.min(w * .4, 2.25) * .95, 1.2, zz + s * .85, .05, .05, 2.4, 0x7a6248, 0, 6);
    }
  }
  wall(x0, z0, x1, z1, h = 2.6, mat = 'mud', tint = 0xdcc6a6, t = .4) {
    const w = Math.abs(x1 - x0) + t, d = Math.abs(z1 - z0) + t, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    this.batch.add(mat, boxGeo(w, h, d, 3), [x, h / 2, z], tint, [0, 0, 0], [1, 1, 1], true);
    this.batch.box(mat, x, h + .06, z, w + .14, .14, d + .14, 0xa8967c, 3);
    this.solid(x, 0, z, w, h, d);
  }
  fence(x0, z0, x1, z1, h = 2.8) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 2.5), B = this.batch, ry = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 0 : Math.PI / 2;
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n;
      B.box('concrete', x, h / 2, z, .14, h, .14, 0xa9a49a); B.box('steel', x, h + .22, z, .05, .6, .05, 0x555049, 1, [ry ? 0 : .6, 0, ry ? -.6 : 0]);
    }
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    for (let k = 0; k < 9; k++) B.box('steel', mx, .25 + k * (h - .3) / 8, mz, L, .018, .018, 0x8d8a84, 1, [0, ry, 0]);
    for (let k = 0; k < 2; k++) { // razor-wire coils
      const pts = []; for (let i = 0; i <= L * 7; i++) { const a = i * .9; pts.push(new THREE.Vector3(i / 7 - L / 2, h + .3 + Math.sin(a + k * 3) * .24, Math.cos(a + k * 3) * .24)); }
      B.add('steel', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length, .012, 3), [mx, 0, mz], 0xa3a29d, [0, ry, 0]);
    }
    this.solid(mx, 0, mz, ry ? .3 : L, h + .4, ry ? L : .3, { soft: true });
  }
  crushable(mesh, x, y, z, w, h, d, o = {}) {
    mesh.position.set(x, y, z); mesh.traverse(m => { m.castShadow = m.receiveShadow = true; }); this.root.add(mesh);
    const p = { mesh, x, y, z, ...o }; p.box = this.solid(x, y, z, w, h, d, { crush: p }); return p;
  }
  crate(x, z, s = 1.2, y = 0, ry = 0) {
    this.geoCrate ||= (() => {
      const b = new Batch(); b.box('wood', 0, .5, 0, .94, .94, .94, 0xb39a72, 1);
      for (const a of [-1, 1]) for (const c of [-1, 1]) { b.box('wood', a * .47, .5, c * .47, .1, 1, .1, 0x7e6747, 1); b.box('wood', 0, .5 + a * .46, c * .47, 1, .1, .1, 0x7e6747, 1); b.box('wood', a * .47, .5 + c * .46, 0, .1, .1, 1, 0x7e6747, 1); }
      return b.build();
    })();
    const g = this.geoCrate.clone(); g.scale.setScalar(s); g.rotation.y = ry; return this.crushable(g, x, y, z, s, s, s);
  }
  sandbags(x, z, len = 3, along = 'x', h = 1.05) {
    const key = `sb${len}${h}`;
    this[key] ||= (() => {
      const b = new Batch(), n = Math.round(len / .55), rows = Math.round(h / .21), g = new THREE.SphereGeometry(.5, 8, 6);
      for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r % 2 ? 1 : 0); i++) for (const zz of [-.17, .17])
        b.add('sack', g, [(i + (r % 2 ? 1 : .5)) * len / n - len / 2, .11 + r * .2, zz], [0xb5a483, 0xa89672, 0xc0ae8c][(i * 7 + r * 3) % 3], [0, (i * 37 % 7 - 3) * .03, 0], [.62, .27, .4]);
      return b.build();
    })();
    const g = this[key].clone(); if (along === 'z') g.rotation.y = Math.PI / 2;
    return this.crushable(g, x, 0, z, along === 'x' ? len : .75, h, along === 'x' ? .75 : len);
  }
  barrel(x, z) { // explosive fuel drum
    this.geoBarrel ||= (() => { const b = new Batch(); b.cyl('paint', 0, .45, 0, .3, .3, .9, 0x9c2f22, 0, 20); for (const y of [.03, .3, .6, .88]) b.add('paint', new THREE.TorusGeometry(.3, .018, 5, 20), [0, y, 0], 0x7a2219, [Math.PI / 2, 0, 0]); b.cyl('poly', 0, .45, 0, .304, .304, .13, 0xd8b13a, 0, 20); return b.build(); })();
    const g = this.geoBarrel.clone(); g.rotation.y = this.rnd() * 6;
    const p = this.crushable(g, x, 0, z, .6, .9, .6, { hp: 25, kind: 'barrel', blast: 5, dmg: 130, ty: .5 }); this.props.push(p); return p;
  }
  fuelTank(x, z, tag = 'fuel') {
    const b = new Batch(), R = 2.6, H = 5.2;
    b.cyl('paint', 0, H / 2 + .3, 0, R, R, H, 0xc9c3b2, 0, 40); b.cyl('paint', 0, H + .5, 0, .5, R, .5, 0xbab4a4, 0, 40); b.cyl('concrete', 0, .15, 0, R + .4, R + .5, .3, 0x9c968a, 0, 40);
    for (const y of [1.6, 3.2, 4.8]) b.add('paint', new THREE.TorusGeometry(R + .01, .04, 5, 40), [0, y, 0], 0x9a9484, [Math.PI / 2, 0, 0]);
    b.cyl('paint', 0, 2.4, 0, R + .012, R + .012, .7, 0x9b3324, 0, 40);
    for (let i = 0; i < 14; i++) b.box('steel', R + .16, .5 + i * .38, 0, .04, .04, .5, 0x777777); for (const s of [-1, 1]) b.box('steel', R + .16, 3, s * .25, .04, 5.6, .04, 0x777777);
    b.cyl('steel', -R - .5, .8, 0, .12, .12, 1.8, 0x7a4a2a, [0, 0, Math.PI / 2]);
    const g = b.build(); g.position.set(x, 0, z); this.root.add(g);
    const p = { mesh: g, x, y: 0, z, hp: 260, kind: 'fuel', tag, blast: 11, dmg: 170, ty: 2.4, big: true, r: R }; p.box = this.solid(x, 0, z, R * 1.85, H + .6, R * 1.85); this.props.push(p); return p;
  }
  truck(x, z, ry = 0, tag = 'vehicle', wreck = false) {
    const g = buildTruck(); g.position.set(x, 0, z); g.rotation.y = ry; this.root.add(g);
    const side = Math.abs(Math.sin(ry)) > .7, w = side ? 6.2 : 2.4, d = side ? 2.4 : 6.2;
    const p = { mesh: g, x, y: 0, z, hp: 320, kind: 'truck', tag, blast: 7, dmg: 120, ty: 1.2, big: true, r: 1.3 }; p.box = this.solid(x, 0, z, w, 2.5, d);
    if (wreck) { g.traverse(m => { if (m.isMesh) m.material = A.mat.char; }); this.fires.push({ x, y: 1.1, z, s: 1 }); p.hp = 0; } else this.props.push(p);
    return p;
  }
  radio(x, z, tag = 'radio') {
    const b = new Batch(); b.box('paint', 0, .6, 0, 1.5, 1.2, .8, 0x4d5340); b.box('poly', 0, .8, .41, 1.2, .6, .03, 0x17191a); for (let i = 0; i < 5; i++) b.box('glow', -.45 + i * .2, 1, .43, .06, .04, .02, i % 2 ? 0x44ff66 : 0xffaa33);
    for (let i = 0; i < 3; i++) { const a = i * 2.09; b.cyl('steel', Math.cos(a) * .35, 4.6, -.9 + Math.sin(a) * .35, .035, .035, 9.2, 0xa04030, 0, 6); }
    for (let i = 0; i < 16; i++) b.add('steel', new THREE.TorusGeometry(.35, .018, 4, 3), [0, .5 + i * .56, -.9], 0xb0b0a8, [Math.PI / 2, 0, i % 2]);
    b.box('glow', 0, 9.3, -.9, .16, .16, .16, 0xff2a1a);
    const g = b.build(); g.position.set(x, 0, z); this.root.add(g);
    const p = { mesh: g, x, y: 0, z, hp: 90, kind: 'radio', tag, blast: 3, dmg: 30, ty: .8, r: .7 }; p.box = this.solid(x, 0, z - .4, 1.5, 1.4, 1.7); this.props.push(p); return p;
  }
  tent(x, z, ry = 0) {
    const b = this.batch, side = ry ? 1 : 0, w = side ? 6 : 4, d = side ? 4 : 6, sh = new THREE.Shape([new THREE.Vector2(-2, 0), new THREE.Vector2(-1.9, 1.3), new THREE.Vector2(0, 2.7), new THREE.Vector2(1.9, 1.3), new THREE.Vector2(2, 0)]);
    b.add('cloth', new THREE.ExtrudeGeometry(sh, { depth: 6, bevelEnabled: false }), [x - (side ? 3 : 0), 0, z - (side ? 0 : 3)], pick(this.rnd, [0x7c7455, 0x8a7d5e, 0x6b6a4c]), [0, side ? Math.PI / 2 : 0, 0]);
    const e = (dx, y, dz, a, c, f, col, m = 'cloth') => b.box(m, x + (side ? dz : dx), y, z + (side ? dx : dz), side ? f : a, c, side ? a : f, col);
    for (const s of [-1, 1]) { e(0, 1.0, s * 3.02, 1.3, 2, .04, 0x1c1a14); e(0, 2.72, s * 3.2, .07, .07, .8, 0x6b543a, 'wood'); }
    this.solid(x, 0, z, w, 2.6, d);
  }
  net(x, z, w = 8, d = 8) { // camouflage netting canopy on poles
    const b = this.batch, g = new THREE.PlaneGeometry(w, d, 8, 8); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, 3.6 - 1.1 * (Math.pow(p.getX(i) / w * 2, 2) + Math.pow(p.getZ(i) / d * 2, 2)) * .5 + (this.rnd() - .5) * .12); g.computeVertexNormals();
    b.add('cloth', g, [x, 0, z], 0x5b5b3c); for (const a of [-1, 1]) for (const c of [-1, 1]) { b.cyl('wood', x + a * w * .46, 1.35, z + c * d * .46, .06, .06, 2.7, 0x6b543a, 0, 6); this.solid(x + a * w * .46, 0, z + c * d * .46, .2, 2.6, .2); }
  }
  lamp(x, z, on = true) {
    (this.posts ||= []).push([x, z]);
    const b = this.batch; b.cyl('steel', x, 2.6, z, .05, .08, 5.2, 0x6b6860, 0, 8); b.box('steel', x + .5, 5.15, z, 1.1, .07, .07, 0x6b6860); b.box('paint', x + 1, 5.1, z, .5, .12, .22, 0x4a4a48);
    this.solid(x, 0, z, .22, 5, .22);
    if (on) { b.box('glow', x + 1, 5.03, z, .4, .04, .16, 0xffd9a0); this.lights.push({ x: x + 1, y: 4.8, z, c: 0xffb469, i: 60, d: 20, cone: true }); }
  }
  ladder(x, z, nx, nz, y1, topx, topz) { // (nx,nz) points from the ladder into the tower
    const b = this.batch, sx = Math.abs(nz), sz = Math.abs(nx);
    for (const s of [-1, 1]) b.box('steel', x + s * .27 * sx, y1 / 2 + .5, z + s * .27 * sz, .06, y1 + 1, .06, 0x8a7a55);
    for (let y = .3; y < y1 + .8; y += .32) b.box('steel', x, y, z, .54 * sx + .04, .04, .54 * sz + .04, 0x9a8a62);
    this.solid(x, 0, z, .6 * sx + .08, y1 - .6, .6 * sz + .08, { soft: true }); const L = { x: x - nx * .42, z: z - nz * .42, nx, nz, y1, topx, topz }; this.ladders.push(L); return L;
  }
  watchtower(name, x, z, H = 8) { // ladder on the south side
    const b = this.batch, W = 2.1, wood = 0x9c8462;
    for (const a of [-1, 1]) for (const c of [-1, 1]) { b.box('wood', x + a * 1.75, (H + 3) / 2, z + c * 1.75, .24, H + 3, .24, wood); this.solid(x + a * 1.75, 0, z + c * 1.75, .3, H, .3); }
    const br = Math.hypot(3.5, H / 2), an = Math.atan2(H / 2, 3.5);
    for (let k = 0; k < 2; k++) for (const s of [-1, 1]) for (const q of [-1, 1]) {
      b.box('wood', x, H / 4 + k * H / 2, z + s * 1.75 + q * .06, br, .13, .08, 0x86704f, 2, [0, 0, q * an]); b.box('wood', x + s * 1.75 + q * .06, H / 4 + k * H / 2, z, .08, .13, br, 0x86704f, 2, [q * an, 0, 0]);
    }
    b.box('wood', x, H - .1, z, W * 2 + .3, .2, W * 2 + .3, 0x8b7350, 1.6); this.solid(x, H - .2, z, W * 2 + .3, .2, W * 2 + .3, { deck: true });
    const rail = (cx, cz, w, d) => {
      for (const y of [.35, .7, 1.02]) b.box('wood', cx, H + y, cz, w, .13, d, 0x8f7753);
      this.solid(cx, H, cz, w, 1.1, d, { soft: true });
    };
    rail(x, z - W, W * 2, .1); rail(x - W, z, .1, W * 2); rail(x + W, z, .1, W * 2); rail(x - 1.35, z + W, 1.5, .1); rail(x + 1.35, z + W, 1.5, .1);
    for (const s of [-1, 1]) b.add('steel', boxGeo(W * 2 + 1, .05, W + .8, 1), [x, H + 3.05, z + s * 1.2], 0x8a5a3c, [s * .28, 0, 0]);
    this.ladder(x, z + W + .28, 0, -1, H, x, z + .8);
    this.towers[name] = { x, z, y: H, r: W };
    this.lights.push({ x, y: H + 2.4, z, c: 0xffc27a, i: 14, d: 9, small: true });
  }
  clocktower(name, x, z, H = 16) {
    const b = this.batch, S = 5, tint = 0xe0b48c;
    b.add('brick', boxGeo(S, H, S, 3.2), [x, H / 2, z], 0xe8c8a8, [0, 0, 0], [1, 1, 1], true); b.box('concrete', x, .5, z, S + .7, 1, S + .7, 0xb9a68c);
    for (const y of [5.2, 10.2, H - .5]) b.box('concrete', x, y, z, S + .45, .32, S + .45, 0xd8c6aa);
    for (const a of [-1, 1]) for (const c of [-1, 1]) b.box('concrete', x + a * S / 2, H / 2, z + c * S / 2, .55, H, .55, 0xd2bd9e);
    for (const [dx, dz, ry] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) {
      const f = new THREE.Mesh(new THREE.CircleGeometry(1.45, 40), new THREE.MeshStandardMaterial({ map: A.tex.clock, roughness: .5, emissive: 0xffd9a0, emissiveMap: A.tex.clock, emissiveIntensity: .35 }));
      f.position.set(x + dx * (S / 2 + .06), 13, z + dz * (S / 2 + .06)); f.rotation.y = ry; this.root.add(f);
      b.add('concrete', new THREE.TorusGeometry(1.55, .16, 8, 36), [x + dx * (S / 2 + .05), 13, z + dz * (S / 2 + .05)], 0xd8c6aa, [0, ry, 0]);
      for (const y of [3, 7.6]) { b.add('glass', boxGeo(.7, 1.9, .1), [x + dx * (S / 2) , y, z + dz * (S / 2)], 0x15181a, [0, ry, 0]); b.add('concrete', boxGeo(1.1, .2, .3), [x + dx * (S / 2 + .05), y - 1.05, z + dz * (S / 2 + .05)], 0xcdb99b, [0, ry, 0]); }
    }
    this.solid(x, 0, z, S + .3, H - .1, S + .3);
    const W = 3.4; b.box('concrete', x, H - .15, z, W * 2, .3, W * 2, 0xc9b596); this.solid(x, H - .3, z, W * 2, .3, W * 2, { deck: true });
    const rail = (cx, cz, w, d) => { b.box('concrete', cx, H + .95, cz, w + .1, .14, d + .1, 0xd8c6aa); const L = Math.max(w, d), n = Math.round(L / .45); for (let i = 0; i <= n; i++) { const t = (i / n - .5) * L; b.cyl('concrete', cx + (w > d ? t : 0), H + .45, cz + (w > d ? 0 : t), .07, .09, .9, 0xc9b596, 0, 8); } this.solid(cx, H, cz, w, 1.1, d, { soft: true }); };
    rail(x, z - W + .1, W * 2, .14); rail(x - W + .1, z, .14, W * 2); rail(x + W - .1, z, .14, W * 2); rail(x - 2.05, z + W - .1, 2.7, .14); rail(x + 2.05, z + W - .1, 2.7, .14);
    for (const a of [-1, 1]) for (const c of [-1, 1]) { b.box('brick', x + a * 1.9, H + 1.9, z + c * 1.9, .55, 3.8, .55, tint, 3.2); this.solid(x + a * 1.9, H, z + c * 1.9, .55, 3.8, .55); }
    b.box('concrete', x, H + 3.95, z, 5, .35, 5, 0xd2bd9e); b.add('paint', new THREE.SphereGeometry(2.2, 28, 14, 0, 6.3, 0, Math.PI / 2), [x, H + 4.1, z], 0x4f7a6c); b.cyl('steel', x, H + 7, z, .03, .06, 1.6, 0xc9a24a, 0, 8);
    b.cyl('steel', x, H + 3.1, z, .25, .55, .8, 0xa07a35, 0, 20);
    this.ladder(x, z + W + .3, 0, -1, H, x, z + 2.7);
    for (const y of [4, 8, 12]) for (const s of [-1, 1]) b.box('steel', x + s * .27, y, z + W - .3, .05, .05, 1.2, 0x7a6b4a);
    this.towers[name] = { x, z, y: H, r: W };
  }
  bunker(x, z, face = 's') {
    const b = this.batch; b.add('concrete', boxGeo(6, 2.1, 4.4, 3), [x, 1.05, z], 0xb5ad9c, [0, 0, 0], [1, 1, 1], true); b.box('concrete', x, 2.3, z, 6.8, .5, 5.2, 0xa39b8a, 3);
    const s = face === 's' ? 1 : -1; b.box('poly', x, 1.45, z + s * 2.18, 4, .4, .12, 0x0c0b0a); b.box('concrete', x, 1.18, z + s * 2.3, 4.4, .14, .3, 0xbcb4a3); this.solid(x, 0, z, 6.4, 2.55, 4.8);
  }
  cage(x, z, face = 's') { // hostage cell, open at the front
    const s = face === 's' ? 1 : -1, w = 5, d = 4;
    this.wall(x - w / 2, z - s * d / 2, x + w / 2, z - s * d / 2, 2.7, 'concrete', 0x9f9789, .3); this.wall(x - w / 2, z - d / 2, x - w / 2, z + d / 2, 2.7, 'concrete', 0x9f9789, .3); this.wall(x + w / 2, z - d / 2, x + w / 2, z + d / 2, 2.7, 'concrete', 0x9f9789, .3);
    this.batch.box('steel', x, 2.85, z, w + .8, .08, d + .8, 0x7a5a42, 1); for (let i = 0; i < 9; i++) if (Math.abs(i - 4) > 2) this.batch.cyl('steel', x - w / 2 + .3 + i * .55, 1.35, z + s * d / 2, .025, .025, 2.7, 0x4b4742, 0, 6);
    for (const q of [-1, 1]) this.solid(x + q * 1.95, 0, z + s * d / 2, .9, 2.7, .15, { soft: true });
    this.lights.push({ x, y: 2.5, z, c: 0xffd08a, i: 10, d: 8, small: true });
  }
  // A weapon room you can walk into: racks on the walls, ammunition crates, a lit sign over the door.
  armoury(x, z, face = 's', items = ['rifle', 'launcher', 'nade']) {
    const ry = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[face], C = Math.round(Math.cos(ry)), S = Math.round(Math.sin(ry)), W = 8, D = 6.6, H = 3.2, t = .3, b = this.batch, side = !!S, at = (lx, lz) => [x + lx * C + lz * S, z - lx * S + lz * C];
    const put = (m, lx, y, lz, w, h, d, col, uv = 2.5, solid) => { const [px, pz] = at(lx, lz), ww = side ? d : w, dd = side ? w : d; b.add(m, boxGeo(ww, h, dd, uv), [px, y, pz], col); if (solid) this.solid(px, y - h / 2, pz, ww, h, dd); };
    const wall = (lx, lz, w, d, y = H / 2, h = H) => { put('concrete', lx, y, lz, w, h, d, 0xa9a698, 3, true); };
    wall(0, -D / 2, W, t); for (const s of [-1, 1]) { wall(s * W / 2, 0, t, D + t); wall(s * (W / 4 + .6), D / 2, W / 2 - 1.2, t); } wall(0, D / 2, 2.4, t, 2.85, .7);
    for (const [lx, lz, w, d] of [[0, -D / 2 + .17, W - .4, .04], [-W / 2 + .17, 0, .04, D - .3], [W / 2 - .17, 0, .04, D - .3]]) put('inner', lx, H / 2, lz, w, H, d, 0xcfcabb); put('inner', 0, .03, 0, W - .1, .06, D + .2, 0x8f8b82); // lining and floor stay dry
    put('steel', 0, H + .12, 0, W + .9, .22, D + .9, 0x6d6a5e, 1.5, true); for (let i = 0; i < 16; i++) put('steel', -W / 2 - .3 + i * .573, H + .27, 0, .16, .08, D + 1, 0x7b7768, 1.5); put('inner', 0, H - .02, 0, W - .3, .04, D - .3, 0xb5b1a4);
    for (const s of [-1, 1]) { put('steel', s * 1.24, 1.25, D / 2, .12, 2.5, .42, 0x4f5a3c); put('steel', s * 1.86, 1.2, D / 2 + .22, 1.15, 2.35, .06, 0x55613f); for (let i = 0; i < 3; i++) put('steel', s * 1.86, .5 + i * .75, D / 2 + .26, 1.1, .07, .05, 0x3f492e); } put('steel', 0, 2.5, D / 2, 2.6, .12, .42, 0x4f5a3c);
    // sign and lamps
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.7, .56), new THREE.MeshBasicMaterial({ map: A.tex.armoury })); { const [px, pz] = at(0, D / 2 + .2); sg.position.set(px, 2.88, pz); sg.rotation.y = ry; this.root.add(sg); }
    for (const s of [-1, 1]) put('glow', s * 1.62, 2.88, D / 2 + .2, .12, .3, .08, 0x6cff9a); put('glow', 0, H - .07, -.6, 2.6, .05, .14, 0xfff2d6); put('steel', 0, H - .035, -.6, 2.8, .03, .26, 0x8a8a84);
    { const [px, pz] = at(0, -.3); this.lights.unshift({ x: px, y: 2.75, z: pz, c: 0xffe2b0, i: 40, d: 11, small: true }); }
    // furniture: gun boards on the back and side walls, a bench, shelves and crates
    put('wood', 0, 1.75, -D / 2 + .24, 6.6, 1.7, .06, 0x8a7350, 1.4); put('wood', 0, .86, -D / 2 + .55, 5.4, .08, .8, 0x9a8058, 1.4, true); for (const s of [-1, 0, 1]) put('wood', s * 2.55, .42, -D / 2 + .55, .1, .84, .7, 0x6e5a3c, 1.4);
    for (const y of [.5, 1.15, 1.8]) put('steel', W / 2 - .45, y, -.5, .55, .05, 3.2, 0x59614a); for (const k of [-2.1, 1.1]) put('steel', W / 2 - .45, 1, k, .55, 2, .05, 0x454c39); { const [px, pz] = at(W / 2 - .45, -.5); this.solid(px, 0, pz, side ? 3.2 : .6, 2, side ? .6 : 3.2); }
    const box = (lx, y, lz, w, h, d, c = 0x4f5938) => { put('paint', lx, y + h / 2, lz, w, h, d, c); put('steel', lx, y + h * .78, lz, w + .015, .02, d + .015, 0x2f3522); put('steel', lx - w / 2 - .008, y + h * .6, lz, .02, .05, .1, 0x9b9b90); };
    for (const y of [.53, 1.18, 1.83]) for (let i = 0; i < 4; i++) if ((i * 7 + y * 100 | 0) % 5) box(W / 2 - .45, y, -1.75 + i * .8, .34, .24 + (i % 2) * .08, .55, [0x4f5938, 0x5d5a3c, 0x46503a][i % 3]);
    const pile = (lx, lz, l) => { for (const [dx, y, dz] of l) box(lx + dx, y, lz + dz, .9, .42, .5); const [px, pz] = at(lx, lz); this.solid(px, 0, pz, 1.1, .9, 1.1); }; pile(-W / 2 + .85, 2.0, [[0, 0, -.28], [0, 0, .28], [.03, .43, 0]]); for (let i = 0; i < 9; i++) b.cyl('gun', ...(([px, pz]) => [px, .95, pz])(at(-2.1 + i * .075, -D / 2 + .5)), .017, .019, .12, 0xc09a48, 0, 10);
    box(1.9, .9, -D / 2 + .5, .6, .26, .36, 0x5d5a3c);
    // what you can take
    const stock = [], hang = (id, lx, y, s, tilt = 0) => { const g = buildGun(id), [px, pz] = at(lx, -D / 2 + .34); g.scale.setScalar(s); g.position.set(px, y, pz); g.rotation.set(0, ry - Math.PI / 2, tilt, 'YXZ'); this.root.add(g); stock.push(g); return g; };
    if (items.includes('rifle')) { hang('rifle', -2.0, 1.36, 1.35); hang('rifle', -2.0, 1.86, 1.35); hang('rifle', -2.0, 2.32, 1.35); } if (items.includes('launcher')) { hang('launcher', 1.0, 1.42, 1.3); hang('launcher', 1.0, 2.0, 1.3); } else hang('mg', .9, 1.7, 1.3);
    if (items.includes('nade')) for (let i = 0; i < 6; i++) { const g = buildGrenade(), [px, pz] = at(-.5 + (i % 3) * .16, -D / 2 + .5 + (i / 3 | 0) * .16); g.scale.setScalar(1.5); g.position.set(px, .97, pz); this.root.add(g); stock.push(g); }
    const rect = side ? [x - D / 2 - .4, x + D / 2 + .4, z - W / 2 - .4, z + W / 2 + .4] : [x - W / 2 - .4, x + W / 2 + .4, z - D / 2 - .4, z + D / 2 + .4], [dx, dz] = at(0, D / 2 + 2); this.zones.push(rect); this.keep.push([x, z, 5]);
    this.armouries.push({ x, z, rect, face, items, stock, door: { x: dx, z: dz }, t: 0 });
  }
  helipad(x, z, ry = 0) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(5.4, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: A.tex.pad, roughness: .9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.position.set(x, .03, z); m.receiveShadow = true; this.root.add(m);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .2; this.batch.cyl('steel', x + Math.cos(a) * 5.2, .07, z + Math.sin(a) * 5.2, .1, .13, .12, 0x3a3a36, 0, 10); this.batch.box('glow', x + Math.cos(a) * 5.2, .15, z + Math.sin(a) * 5.2, .1, .05, .1, 0x7dffb0); }
    this.zones.push([x - 5.5, x + 5.5, z - 5.5, z + 5.5]); this.keep.push([x, z, 6.5]); this.pads.push({ x, z, ry });
  }
  tank(x, z, ry = 0) { this.tankSpots.push({ x, z, ry }); this.keep.push([x, z, 6]); }
  flagpole(x, z) { this.batch.cyl('steel', x, 4, z, .04, .06, 8, 0xb8b8b0, 0, 8); this.solid(x, 0, z, .2, 6, .2); }

  // ---------- finish: ground, plants, hills, light ----------
  async finish(renderer, hq = 1) {
    const { hx, hz, root, time: T, rnd } = this;
    const sky = await loadSky(renderer, T.sky), sc = this.scene;
    sc.background = new THREE.Color(T.fog); sc.environment = sky.env; sc.environmentIntensity = T.env;
    sc.fog = new THREE.FogExp2(T.fog, T.fd);
    // Mask painted from the layout: red = packed road, green = contact shade round buildings.
    const cw = 1024, S = cw / Math.max(hx, hz) / 2, c = document.createElement('canvas'); c.width = c.height = cw; const g = c.getContext('2d');
    const P = (x, z) => [cw / 2 + x * S, cw / 2 + z * S]; g.fillStyle = '#000'; g.fillRect(0, 0, cw, cw); g.globalCompositeOperation = 'lighter';
    g.lineCap = g.lineJoin = 'round';
    for (const r of this.roads) for (const [k, a] of [[1.35, .3], [1, .45], [.75, .3]]) { g.strokeStyle = `rgba(255,0,0,${a})`; g.lineWidth = r.w * S * k; g.beginPath(); r.pts.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](...P(x, z))); g.stroke(); }
    g.filter = 'blur(5px)'; g.fillStyle = 'rgba(0,255,0,.75)'; for (const b of this.phys.boxes) if (b.y0 < .3 && b.x1 - b.x0 + b.z1 - b.z0 > 1.6) { const [a, d] = P(b.x0 - .5, b.z0 - .5); g.fillRect(a, d, (b.x1 - b.x0 + 1) * S, (b.z1 - b.z0 + 1) * S); }
    g.filter = 'none'; const mask = new THREE.CanvasTexture(c); mask.flipY = false; this.mask = mask;
    const R = 340, seg = 150, geo = new THREE.PlaneGeometry(R * 2, R * 2, seg, seg); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, w = v => Math.sign(v) * Math.pow(Math.abs(v) / R, 1.7) * R; // denser near the middle
    const h = (x, z) => { const o = Math.max(Math.abs(x) - hx - 4, Math.abs(z) - hz - 4, 0); if (!o) return 0; const n = Math.sin(x * .031 + 1.3) * Math.cos(z * .027) + .5 * Math.sin(x * .083 + z * .05) + .22 * Math.sin(z * .19 - x * .13) + .1 * Math.sin(x * .41 + z * .33); return Math.min(1, o / 55) * (3.2 + 3.4 * n) * (o > 110 ? Math.max(.2, 1 - (o - 110) / 120) : 1); };
    for (let i = 0; i < pos.count; i++) { const x = w(pos.getX(i)), z = w(pos.getZ(i)); pos.setXYZ(i, x, h(x, z), z); } geo.computeVertexNormals();
    const gm = new THREE.MeshStandardMaterial({ map: A.tex.sand, normalMap: A.tex.sand_n, normalScale: new THREE.Vector2(1.3, 1.3), roughness: .97, envMapIntensity: .85 });
    gm.onBeforeCompile = s => {
      Object.assign(s.uniforms, { tMud: { value: A.tex.mud }, tRock: { value: A.tex.rock }, uOct: DETAIL, tMask: { value: mask }, uWet: ENV.wet, uRain: ENV.rain, uTime: ENV.time, uS: { value: 1 / Math.max(hx, hz) / 2 } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=position.xz/3.4; vNormalMapUv=position.xz/3.4;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW; uniform sampler2D tMud,tRock,tMask; uniform float uS,uWet,uRain,uTime;
${NOISE}
vec2 drops(vec2 p){vec2 s=vec2(0.);for(int k=0;k<2;k++){vec2 q=p*(k==0?2.3:3.7)+float(k)*17.,i=floor(q),f=fract(q)-.5;float r=h2(i),c=uTime*(.9+.5*r)+r*9.,a=fract(c);vec2 o=(vec2(h2(i+floor(c)),h2(i+floor(c)+7.))-.5)*.4,d=f-o;float l=length(d),w=(l-a*.42)*26.;s+=d/max(l,.02)*sin(w)*exp(-w*w*.12)*(1.-a);}return s;}`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,vec3(dot(reflectedLight.indirectSpecular,vec3(.3,.45,.25))),min(.88,uRain*1.3));')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor*(1.-.42*uWet),.045,pud);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if(pud>.01){vec2 w=vec2(vn(q*3.+uTime*.9),vn(q*3.+9.-uTime*.8))-.5;vec2 rp=w*(.03+.05*uRain)+(vFogDepth<22.?drops(q)*.22*uRain:vec2(0.));normal=normalize(mix(normal,normalize((viewMatrix*vec4(rp.x,1.,rp.y,0.)).xyz),pud));}`)
        .replace('#include <map_fragment>', `
vec2 q=vW.xz; float n1=fbm(q*.07), n2=vn(q*.035+7.), n3=fbm(q*.6+3.);
vec3 a=texture2D(map,vMapUv).rgb, a2=texture2D(map,q.yx/11.7).rgb, m=texture2D(tMud,q/6.3).rgb, rk=texture2D(tRock,q/5.).rgb, rf=texture2D(tRock,q/1.7).rgb;
vec3 g=mix(a,a2,.45)*vec3(1.04,1.,.92); g=mix(g,vec3(dot(g,vec3(.33)))*vec3(1.1,1.,.86),.35); g=mix(g,m*vec3(.82,.82,.8),smoothstep(.42,.62,n1)*.7);
vec2 wq=q+(vec2(vn(q*.45),vn(q*.45+19.))-.5)*2.6+(vec2(vn(q*2.1+5.),vn(q*2.1+31.))-.5)*.7; vec2 mu=wq*uS+.5,mv=q*uS+.5; vec2 k=(mu.x>0.&&mu.x<1.&&mu.y>0.&&mu.y<1.)?vec2(texture2D(tMask,mu).r,texture2D(tMask,mv).g):vec2(0.);
float rd=smoothstep(.12,.85,k.r+(n3-.5)*.55); g=mix(g,mix(a*vec3(.74,.7,.66),rk*.9,.3),rd*.8);
float rut=smoothstep(.5,.62,k.r)*(1.-smoothstep(.72,.9,k.r)); g*=1.-rut*.2*(.5+vn(q*6.));
float gv=smoothstep(.54,.7,n3)*(.35+.65*rd); g=mix(g,rf*1.35*vec3(1.05,.97,.9),gv*.55);
g*=1.-.3*smoothstep(.56,.74,fbm(q*.19+40.)); g*=1.-k.g*.45; g*=.8+.4*n2;
g=mix(g,rk*1.2*vec3(1.1,.97,.84),smoothstep(2.5,7.,vW.y+n1*5.-2.)*.55);
float flat0=1.-smoothstep(.1,.5,abs(vW.y)), lv=fbm(q*.16+60.)+.1*rut+.05*(n3-.5), pud=uWet<.02?0.:flat0*smoothstep(.755-.15*uWet,.79-.15*uWet,lv);
g*=1.-.4*uWet; g=mix(g,g*.42,pud);
diffuseColor.rgb*=g;`);
    };
    const ground = new THREE.Mesh(geo, gm); ground.receiveShadow = true; ground.renderOrder = 8; root.add(ground); this.groundMat = gm;
    this.sunVec(T); if (!this.def.storm) { this.sky = skyDome(sky.bg, T, this.sunDir); root.add(this.sky); }
    root.add(this.hills = mountains(T, this.sunDir, A.tex, this.hx * 3 + this.hz));
    this.wires(); this.scatter(h, hq);
    this.static = this.batch.build(); root.add(this.static);
    this.lightRig(T);
    this.phys.buildGrid();
  }
  wires() { // sagging cables between neighbouring lamp posts
    const L = this.posts || []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const [ax, az] = L[i], [bx, bz] = L[j], d = Math.hypot(bx - ax, bz - az); if (d > 48) continue; for (const o of [0, .22]) this.batch.add('poly', new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(ax, 5.1 + o, az), new THREE.Vector3((ax + bx) / 2, 4.9 + o - d * .045, (az + bz) / 2), new THREE.Vector3(bx, 5.1 + o, bz)), 16, .012, 4), [0, 0, 0], 0x15130f); }
  }
  scatter(h, hq) {
    const { hx, hz, rnd, root } = this, D = new THREE.Object3D(), col = new THREE.Color();
    const inst = (geo, mat, list, shadow, tint) => {
      if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((p, i) => { D.position.set(p.x, p.y, p.z); D.rotation.set(p.rx || 0, p.r, p.rz || 0); D.scale.set(p.s, p.s * (p.sy || 1), p.s); D.updateMatrix(); m.setMatrixAt(i, D.matrix); if (tint) m.setColorAt(i, col.setHSL(.09 + rnd() * .02, tint, .55 + rnd() * .3)); });
      m.castShadow = shadow; m.receiveShadow = true; root.add(m); return m;
    };
    const onRoad = (x, z) => this.roads.some(r => r.pts.some((p, i) => { const q = r.pts[i + 1]; if (!q) return false; const dx = q[0] - p[0], dz = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) < r.w * .55; }));
    const kept = (x, z, r) => this.keep.some(k => Math.hypot(x - k[0], z - k[1]) < k[2] + r);
    // grass tufts, in clumps
    const g1 = new THREE.PlaneGeometry(1, .62); g1.translate(0, .29, 0); const g2 = g1.clone().rotateY(Math.PI / 2.0), grass = mergePlain([g1, g2]), list = []; const nn = grass.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0);
    const clumps = Math.round((this.def.grass ?? 1) * 150 * hq);
    for (let i = 0; i < clumps; i++) { const cx = (rnd() * 2 - 1) * (hx + 22), cz = (rnd() * 2 - 1) * (hz + 22); for (let k = 0; k < 11; k++) { const x = cx + (rnd() + rnd() - 1) * 4.5, z = cz + (rnd() + rnd() - 1) * 4.5; if (!this.clearOf(x, z, .35) || onRoad(x, z)) continue; list.push({ x, y: h(x, z), z, r: rnd() * 6, s: .35 + rnd() * .6 }); } }
    const edge = []; for (const b of this.phys.boxes) if (b.y0 < .3 && b.y1 > .8 && !b.mobile && !b.crush && !b.soft) { const w = b.x1 - b.x0, d = b.z1 - b.z0; if (w + d < 4) continue; for (let i = 0; i < (w + d) * 1.5; i++) { const s = rnd() < .5 ? -1 : 1, o = .08 + rnd() * rnd() * 1.1, along = rnd(); edge.push(rnd() < w / (w + d) ? [b.x0 + w * along, s > 0 ? b.z1 + o : b.z0 - o] : [s > 0 ? b.x1 + o : b.x0 - o, b.z0 + d * along]); } }
    const indoors = (x, z) => this.zones.some(q => x > q[0] && x < q[1] && z > q[2] && z < q[3]); for (let i = edge.length; i--;) if (indoors(...edge[i])) edge.splice(i, 1);
    for (const [x, z] of edge) if (rnd() < .33 * hq && !onRoad(x, z)) list.push({ x, y: 0, z, r: rnd() * 6, s: .3 + rnd() * .5 });
    inst(grass, A.mat.grass, list, false, .3);
    const twig = mergePlain([0, 1, 2].map(i => { const p = new THREE.PlaneGeometry(1.5, 1.05); p.translate(0, .46, 0); p.rotateY(i * Math.PI / 3); return p; })), tn = twig.attributes.normal, shrubs = []; for (let i = 0; i < tn.count; i++) tn.setXYZ(i, 0, 1, 0);
    for (let i = 0; i < 70 * hq * (this.def.grass ?? 1); i++) { const x = (rnd() * 2 - 1) * (hx + 26), z = (rnd() * 2 - 1) * (hz + 26); if (this.clearOf(x, z, .9) && !onRoad(x, z) && !kept(x, z, 1)) shrubs.push({ x, y: h(x, z) - .05, z, r: rnd() * 6, s: .7 + rnd() * .9 }); }
    inst(twig, A.mat.shrub, shrubs, true, .22);
    // rocks: small loose stones, plus boulders that give cover
    A.stone.computeBoundingBox(); const bb = A.stone.boundingBox, sz = bb.getSize(new THREE.Vector3()), k = 1 / Math.max(sz.x, sz.z), small = [], big = [];
    const st = A.stone.clone(); st.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); st.scale(k, k, k);
    if (!st.attributes.color) st.setAttribute('color', new THREE.BufferAttribute(new Float32Array(st.attributes.position.count * 3).fill(1), 3));
    for (let i = 0; i < 520; i++) { const x = (rnd() * 2 - 1) * (hx + 14), z = (rnd() * 2 - 1) * (hz + 14); if (this.clearOf(x, z, .3)) small.push({ x, y: h(x, z) - .04, z, r: rnd() * 6, s: .05 + rnd() * rnd() * .42 }); }
    for (const [x, z] of edge) if (rnd() < .8) small.push({ x, y: -.03, z, r: rnd() * 6, s: .05 + rnd() * rnd() * .3 });
    const boulder = (x, z, s) => { big.push({ x, y: h(x, z) - s * .1, z, r: rnd() * 6, s, sy: 1.15 }); if (Math.abs(x) < hx && Math.abs(z) < hz) this.solid(x, 0, z, s * .78, Math.min(sz.y * k * s, s) * 1.0, s * .78); };
    for (const [x, z, s] of this.def.rocks || []) boulder(x, z, s);
    for (let i = 0; i < 46; i++) { const a = rnd() * 6.28, x = Math.cos(a) * (hx + 6 + rnd() * 26), z = Math.sin(a) * (hz + 6 + rnd() * 26); if (Math.abs(x) > hx + 3 || Math.abs(z) > hz + 3) boulder(x, z, 2 + rnd() * 6); }
    inst(st, A.mat.rock, small, false, .12); inst(st, A.mat.rock, big, true, .12);
    // date palms
    const palms = (this.def.palms || []).map(([x, z]) => ({ x, z })); for (let i = 0; i < 10; i++) { const x = (rnd() < .5 ? -1 : 1) * (hx + 4 + rnd() * 12), z = (rnd() * 2 - 1) * hz; palms.push({ x, z, out: 1 }); }
    const { trunk, leaves } = palmGeo(rnd); const pl = palms.map(p => { if (!p.out) this.solid(p.x, 0, p.z, .5, 5, .5); return { x: p.x, y: h(p.x, p.z) - .1, z: p.z, r: rnd() * 6, s: .85 + rnd() * .4 }; });
    inst(trunk, A.mat.wood, pl, true); inst(leaves, A.mat.frond, pl, true);
  }
  sunVec(T) { const a = (T.u - .5) * Math.PI * 2, el = T.el * Math.PI / 180; this.sunDir = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)); }
  lightRig(T) {
    const s = this.sun = new THREE.DirectionalLight(T.sun, T.si); s.castShadow = true; const c = s.shadow.camera; c.left = c.bottom = -36; c.right = c.top = 36; c.near = 1; c.far = 190; s.shadow.normalBias = .06; s.shadow.bias = -.0004;
    this.root.add(s, s.target);
    const dark = T.sky === 'night' ? 1 : T.sky === 'fire' || T.sky === 'sunset' ? .5 : 0;
    const ls = this.lights.filter(l => dark || l.small).slice(0, 7);
    for (const l of ls) { const p = new THREE.PointLight(l.c, l.i * (dark || .5), l.d, 1.8); p.position.set(l.x, l.y, l.z); this.root.add(p); if (l.cone && dark === 1) { const m = new THREE.Mesh(new THREE.ConeGeometry(2.6, 4.8, 24, 1, true), coneMat()); m.position.set(l.x, l.y - 2.3, l.z); this.root.add(m); } }
  }
  shadowSize(n) { const s = this.sun.shadow; s.mapSize.set(n, n); if (s.map) { s.map.dispose(); s.map = null; } }
  follow(x, z) { // keep the shadow window on the player; snap to texels to stop shimmer
    const st = 72 / this.sun.shadow.mapSize.x * 8; x = Math.round(x / st) * st; z = Math.round(z / st) * st;
    this.sun.target.position.set(x, 0, z); this.sun.position.copy(this.sunDir).multiplyScalar(95).add(this.sun.target.position);
  }
  dispose() {
    this.scene.remove(this.root); this.mask?.dispose(); this.sun?.shadow.map?.dispose();
    this.root.traverse(o => { if (o.geometry && o.geometry !== A.stone) o.geometry.dispose(); }); this.groundMat?.dispose();
  }
}
function coneMat() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float y,f;varying vec3 n,e;void main(){y=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-p.xyz;f=smoothstep(2.,8.,-p.z);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float y,f;varying vec3 n,e;void main(){float s=abs(dot(n,e))/max(length(n)*length(e),1e-4);gl_FragColor=vec4(vec3(1.,.72,.42)*.09*pow(clamp(y,0.,1.),2.2)*s*s*f,1.);}' });
}
function mergePlain(gs) { const b = new Batch(); gs.forEach(g => b.add('x', g)); return mergeB(b.parts.x); }
import { mergeGeometries as mergeB } from '../vendor/jsm/utils/BufferGeometryUtils.js';
function palmGeo(rnd) {
  const b = new Batch(), curve = new THREE.CatmullRomCurve3([[0, 0, 0], [.15, 2.2, .05], [.5, 4.4, .1], [1.05, 6.4, .1]].map(p => new THREE.Vector3(...p)));
  b.add('t', new THREE.TubeGeometry(curve, 14, .17, 9), [0, 0, 0], 0x8d7455); for (let i = 1; i < 26; i++) { const p = curve.getPoint(i / 26); b.add('t', new THREE.CylinderGeometry(.215, .165, .14, 9), [p.x, p.y, p.z], i % 2 ? 0x7d6648 : 0x967c59); }
  for (let i = 0; i < 19; i++) {
    const g = new THREE.PlaneGeometry(1.1, 3.2, 2, 7), p = g.attributes.position, el = -.25 + (i % 3) * .42 + rnd() * .2;
    for (let k = 0; k < p.count; k++) { const t = (p.getY(k) + 1.6) / 3.2, x = p.getX(k); p.setXYZ(k, x, Math.sin(el) * t * 3 - t * t * 1.5 - Math.abs(x) * .45, Math.cos(el) * t * 3); }
    g.computeVertexNormals(); b.add('l', g, [1.05, 6.4, .1], 0xffffff, [0, i * 2.4, 0]);
  }
  return { trunk: mergeB(b.parts.t), leaves: mergeB(b.parts.l) };
}
