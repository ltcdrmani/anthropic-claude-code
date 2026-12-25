// Level construction: batched static geometry, props, containers, collision, navigation, terrain, water and sky.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex, clamp, lerp, smooth } from './rig.js';
const rnd = Math.random;
export const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
export function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
export function vnoise(x, z) { const i = Math.floor(x), j = Math.floor(z), u = smooth(x - i), v = smooth(z - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
export const fbm = (x, z, o = 4) => { let r = 0, a = .5; for (let k = 0; k < o; k++, a *= .5) { r += a * vnoise(x, z); x = x * 2.03 + 7; z = z * 2.03 + 3; } return r; };

// name: [texture, tile size in metres, colour, roughness, metalness]
const MATS = {
  brick: ['brick', 2, 0xffffff, .92], brickgrey: ['brick', 2, 0x9a9a9a, .92], asphalt: ['asphalt', 3, 0xffffff, .85], concrete: ['concrete', 3, 0xffffff, .88], darkconcrete: ['concrete', 4, 0x8c8f8a, .85], plaster: ['plaster', 3, 0xe9e2cf, .8], wainscot: ['plaster', 3, 0x6f8a80, .55], bluewall: ['plaster', 3, 0x8fa6b0, .8],
  vinyl: ['vinyl', 2.4, 0xffffff, .34], ceiling: ['ceiling', 2.4, 0xffffff, .95], locker: ['metal', 1.6, 0x5d7f92, .45, .35], lockerred: ['metal', 1.6, 0x8a3b33, .45, .35], steel: ['metal', 2, 0x8f979b, .4, .6], darksteel: ['metal', 2, 0x3c4145, .45, .6], olive: ['metal', 1.6, 0x5d6146, .6, .25], white: ['metal', 1.5, 0xd8d8d2, .5, .1], rust: ['rust', 1.6, 0xffffff, .9, .3], hazard: ['metal', 1, 0xd8a820, .55, .2],
  planks: ['planks', 1.6, 0xffffff, .75], greyplanks: ['planks', 1.8, 0x9b958c, .85], wood: ['wood', 1, 0xffffff, .55], darkwood: ['wood', 1, 0x7c5a48, .5], sand: ['sand', 5, 0xffffff, .95], rock: ['rock', 5, 0xd8d2c8, .92], shingle: ['shingle', 3, 0xffffff, .9], grass: ['grass', 6, 0xffffff, .95], dirt: ['dirt', 4, 0xffffff, .95], board: ['metal', 4, 0x24392e, .7], rubber: ['asphalt', 1, 0x9a9a9a, .9], cloth: ['concrete', 1, 0x7a8468, 1], paper: ['plaster', 1, 0xffffff, .95],
};
const cache = {};
export function mat(n) {
  if (cache[n]) return cache[n]; const d = MATS[n]; if (!d) throw Error('material ' + n);
  const hasN = !['grass'].includes(d[0]);
  return (cache[n] = new THREE.MeshStandardMaterial({ map: tex(`assets/tex/${d[0]}.jpg`), normalMap: hasN ? tex(`assets/tex/${d[0]}_n.jpg`, false) : null, normalScale: new THREE.Vector2(1, 1).multiplyScalar({ plaster: .35, ceiling: .5, concrete: .4, metal: .3, vinyl: .5, brick: .7 }[d[0]] ?? 1), color: d[2], roughness: d[3], metalness: d[4] || 0 }));
}
export const plain = (c, r = .7, m = 0, o = {}) => (cache['p' + c + r + m + JSON.stringify(o)] ||= new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }));
export const glow = (c, i = 2) => (cache['g' + c + i] ||= new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: i }));
const canvasTex = (w, h, f, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
export { canvasTex };

const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), pe = new THREE.Euler(), pv = new THREE.Vector3(), ps = new THREE.Vector3(1, 1, 1);
export const xf = (g, x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => { ps.setScalar(s); return g.applyMatrix4(pm.compose(pv.set(x, y, z), pq.setFromEuler(pe.set(rx, ry, rz, 'YXZ')), ps)); };
export function boxG(sx, sy, sz, tile = 1, ox = 0, oy = 0, oz = 0) { // box with metric UVs
  const g = new THREE.BoxGeometry(sx, sy, sz), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + ox, y = p.getY(i) + oy, z = p.getZ(i) + oz, nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)); u.setXY(i, (nx > .5 ? z : x) / tile, (ny > .5 ? z : y) / tile); }
  return g;
}

export class World {
  constructor(scene) { this.g = new THREE.Group(); this.scene = scene; scene.add(this.g); this.batch = {}; this.cols = []; this.lights = []; this.boxes = []; this.inst = {}; this.tick = []; this.ground = () => 0; this.bounds = [-50, -50, 50, 50]; this.blocked = null; this.fires = []; }
  add(m, geo, shadow = true) { // batch a world-space geometry
    if (geo.index) geo = geo.toNonIndexed(); geo.computeBoundingSphere(); const c = geo.boundingSphere.center, k = m + '|' + Math.floor(c.x / 36) + '|' + Math.floor(c.z / 36) + '|' + shadow; for (const a of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(a)) geo.deleteAttribute(a);
    (this.batch[k] ||= []).push(geo);
  }
  box(m, x, y, z, sx, sy, sz, o = {}) { // y is the bottom
    const t = (MATS[m] || [0, 1])[1], ry = o.ry || 0; this.add(m, xf(boxG(sx, sy, sz, t, ry ? 0 : x, y + sy / 2, ry ? 0 : z), x, y + sy / 2, z, ry, o.rx || 0, o.rz || 0), o.shadow !== false);
    if (o.collide !== false) return this.col(x, z, sx / 2, sz / 2, y, y + sy, ry);
  }
  col(x, z, hx, hz, y0 = 0, y1 = 3, ry = 0, o = {}) { const c = { x, z, hx, hz, y0, y1, c: Math.cos(ry), s: Math.sin(ry), r: Math.hypot(hx, hz), ...o }; this.cols.push(c); return c; }
  mesh(geo, m, x = 0, y = 0, z = 0, ry = 0) { const o = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; this.g.add(o); return o; }
  instance(key, parts, x, y, z, ry = 0, s = 1, rx = 0, rz = 0) { const e = (this.inst[key] ||= { parts, m: [] }); ps.setScalar(s); e.m.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s))); }
  light(x, y, z, color, int, dist = 12, o = {}) { const l = { x, y, z, color: new THREE.Color(color), int, dist, on: true, flick: 0, ...o }; this.lights.push(l); return l; }
  // straight wall between two points. gaps: [from, to, kind] in metres along the wall; kind: door | win | open
  wall(m, x0, z0, x1, z1, h, gaps = [], o = {}) {
    const len = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / len, dz = (z1 - z0) / len, ry = Math.atan2(-dz, dx), t = o.t || .2, y = o.y || 0, w = o.wains;
    const seg = (a, b, y0, y1, mm = m, th = t) => { if (b - a < .01 || y1 - y0 < .01) return; const c = (a + b) / 2, X = x0 + dx * c, Z = z0 + dz * c, ax = Math.abs(dx) > .99 ? 0 : Math.abs(dz) > .99 ? 1 : 2; if (ax === 0) this.box(mm, X, y + y0, Z, b - a, y1 - y0, th); else if (ax === 1) this.box(mm, X, y + y0, Z, th, y1 - y0, b - a); else this.box(mm, X, y + y0, Z, b - a, y1 - y0, th, { ry }); };
    const full = (a, b) => { if (w) { seg(a, b, 0, 1.15, w, t + .015); seg(a, b, 1.15, 1.22, 'darkwood', t + .05); seg(a, b, 1.22, h); } else seg(a, b, 0, h); };
    let p = 0; for (const [a, b, k = 'door'] of [...gaps].sort((q, r) => q[0] - r[0])) {
      full(p, a); p = b; if (k === 'open') continue; if (k === 'door') { seg(a, b, 2.2, h); seg(a - .07, a, 0, 2.27, 'darkwood', t + .08); seg(b, b + .07, 0, 2.27, 'darkwood', t + .08); seg(a, b, 2.2, 2.27, 'darkwood', t + .08); }
      else { seg(a, b, 0, .95, w || m); seg(a, b, 2.35, h); for (let q = a; q <= b + .01; q += (b - a) / Math.max(1, Math.round((b - a) / 1.1))) seg(q - .03, q + .03, .95, 2.35, 'white', .08); seg(a, b, 1.6, 1.65, 'white', .07); const c = (a + b) / 2, gl = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 1.4), glass()); gl.position.set(x0 + dx * c, y + 1.65, z0 + dz * c); gl.rotation.y = ry; this.g.add(gl); this.col(x0 + dx * c, z0 + dz * c, (b - a) / 2, t / 2, .9, 2.4, ry, { glass: true }); }
    } full(p, len);
  }
  finish() {
    for (const [k, l] of Object.entries(this.batch)) { const [m, , , s] = k.split('|'), g = mergeGeometries(l), o = new THREE.Mesh(g, MATS[m] ? mat(m) : cache[m]); o.castShadow = s === 'true'; o.receiveShadow = true; this.g.add(o); l.forEach((x) => x.dispose()); } this.batch = {};
    for (const e of Object.values(this.inst)) { // split into 40 m cells so off-screen groups are culled
      const cells = {}; for (const m of e.m) (cells[Math.floor(m.elements[12] / 40) + ',' + Math.floor(m.elements[14] / 40)] ||= []).push(m);
      for (const l of Object.values(cells)) for (const p of e.parts) { const o = new THREE.InstancedMesh(p.g, p.m, l.length); l.forEach((m, i) => o.setMatrixAt(i, m)); o.castShadow = p.shadow !== false; o.receiveShadow = true; o.computeBoundingSphere(); this.g.add(o); }
    } this.inst = {}; this.buildNav();
  }
  // ---------- collision ----------
  near(x, z) { // colliders by 4 m cell
    if (!this.hash) { this.hash = new Map(); for (const c of this.cols) for (let i = Math.floor((c.x - c.r - .8) / 4); i <= Math.floor((c.x + c.r + .8) / 4); i++) for (let j = Math.floor((c.z - c.r - .8) / 4); j <= Math.floor((c.z + c.r + .8) / 4); j++) { const k = i * 4096 + j; let a = this.hash.get(k); if (!a) this.hash.set(k, (a = [])); a.push(c); } }
    return this.hash.get(Math.floor(x / 4) * 4096 + Math.floor(z / 4)) || [];
  }
  resolve(p, r, y = p.y, nav = false) {
    for (const c of this.near(p.x, p.z)) { if (c.off || y + .35 > c.y1 || y + 1.6 < c.y0) continue; const dx = p.x - c.x, dz = p.z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c, qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez); if (d >= r) continue; if (nav) return true;
      if (d < 1e-5) { const a = c.hx - Math.abs(lx), b = c.hz - Math.abs(lz); if (a < b) { ex = Math.sign(lx) || 1; ez = 0; d = -a; } else { ex = 0; ez = Math.sign(lz) || 1; d = -b; } } else { ex /= d; ez /= d; }
      const nx = lx + ex * (r - d), nz = lz + ez * (r - d); p.x = c.x + nx * c.c + nz * c.s; p.z = c.z - nx * c.s + nz * c.c; }
    if (this.blocked) { const f = this.blocked, d = f(p.x, p.z) + r; if (d > 0) { if (nav) return true; const e = .15, gx = f(p.x + e, p.z) - f(p.x - e, p.z), gz = f(p.x, p.z + e) - f(p.x, p.z - e), l = Math.hypot(gx, gz) || 1; p.x -= gx / l * d; p.z -= gz / l * d; } }
    const b = this.bounds; if (nav) return p.x < b[0] + r || p.z < b[1] + r || p.x > b[2] - r || p.z > b[3] - r; p.x = clamp(p.x, b[0] + r, b[2] - r); p.z = clamp(p.z, b[1] + r, b[3] - r); return false;
  }
  ray(o, d, max, see = false) { // nearest static hit distance
    let best = max, hit = null;
    for (const c of this.cols) { if (c.off || (see && (c.glass || c.low))) continue; const ox = o.x - c.x, oz = o.z - c.z, t = ox * -d.x + oz * -d.z; if (t < -c.r - 1 || t - c.r > best) continue; const lx = ox * c.c - oz * c.s, lz = ox * c.s + oz * c.c, dx = d.x * c.c - d.z * c.s, dz = d.x * c.s + d.z * c.c; let a = 0, b = best, ax = 0;
      const sl = (p, v, l, h, k) => { if (Math.abs(v) < 1e-9) { if (p < l || p > h) b = -1; return; } let q = (l - p) / v, w = (h - p) / v; if (q > w) [q, w] = [w, q]; if (q > a) { a = q; ax = k; } if (w < b) b = w; }; sl(lx, dx, -c.hx, c.hx, 1); sl(lz, dz, -c.hz, c.hz, 2); sl(o.y, d.y, c.y0, c.y1, 3); if (a <= b && a > 0 && a < best) { best = a; hit = { c, ax, sx: Math.sign(dx), sz: Math.sign(dz), sy: Math.sign(d.y) }; } }
    // terrain, cave walls
    const step = .5; let pg = 1; for (let s = step; s < Math.min(best, 90); s += step) { const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s; if (y < this.ground(x, z) || (this.ceil && y > this.ceil(x, z))) { best = Math.max(.05, s - step * .5); hit = { terrain: true }; break; } }
    let n = null; if (hit) { n = new THREE.Vector3(0, 1, 0); if (hit.c) { const c = hit.c; if (hit.ax === 1) n.set(-hit.sx * c.c, 0, hit.sx * c.s); else if (hit.ax === 2) n.set(-hit.sz * c.s, 0, -hit.sz * c.c); else n.set(0, -hit.sy, 0); } } return { t: best, hit, n };
  }
  los(ax, ay, az, bx, by, bz) { const d = pv.set(bx - ax, by - ay, bz - az).clone(), l = d.length(); if (l < .1) return true; d.divideScalar(l); return !this.ray({ x: ax, y: ay, z: az }, d, l, true).hit; }
  // ---------- navigation: breadth-first distance fields ----------
  buildNav() {
    this.hash = null; const b = this.bounds, C = (this.cell = Math.max(.5, Math.sqrt((b[2] - b[0]) * (b[3] - b[1]) / 26000))); this.nw = Math.ceil((b[2] - b[0]) / C); this.nh = Math.ceil((b[3] - b[1]) / C); this.walk = new Uint8Array(this.nw * this.nh); const p = { x: 0, y: 0, z: 0 };
    for (let j = 0; j < this.nh; j++) for (let i = 0; i < this.nw; i++) { p.x = b[0] + (i + .5) * C; p.z = b[1] + (j + .5) * C; p.y = this.ground(p.x, p.z); this.walk[j * this.nw + i] = this.resolve(p, .34, p.y, true) || (this.noWalk && this.noWalk(p.x, p.z)) ? 0 : 1; } this.fields = {};
  }
  idx(x, z) { const i = clamp(Math.floor((x - this.bounds[0]) / this.cell), 0, this.nw - 1), j = clamp(Math.floor((z - this.bounds[1]) / this.cell), 0, this.nh - 1); return j * this.nw + i; }
  field(name, srcs) { const N = this.nw * this.nh, f = (this.fields[name] ||= new Uint16Array(N)), q = (this.q ||= new Int32Array(N + 64)), W = this.nw, wk = this.walk; f.fill(65535); let h = 0, t = 0; for (const s of srcs) { let k = this.idx(s.x, s.z); f[k] = 0; q[t++] = k; }
    while (h < t) { const k = q[h++], d = f[k] + 1, x = k % W; if (x > 0 && wk[k - 1] && f[k - 1] > d) { f[k - 1] = d; q[t++] = k - 1; } if (x < W - 1 && wk[k + 1] && f[k + 1] > d) { f[k + 1] = d; q[t++] = k + 1; } if (k >= W && wk[k - W] && f[k - W] > d) { f[k - W] = d; q[t++] = k - W; } if (k < N - W && wk[k + W] && f[k + W] > d) { f[k + W] = d; q[t++] = k + W; } } }
  flow(name, x, z, out) { const f = this.fields[name]; out.x = out.z = 0; if (!f) return 65535; const k = this.idx(x, z), W = this.nw, d = f[k]; let best = d, bx = 0, bz = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { if (!i && !j) continue; const m = k + j * W + i; if (m < 0 || m >= f.length || Math.abs((k % W) + i - (m % W)) > 0) continue; if (Math.max(Math.abs(i), Math.abs(j)) === 2) { const h = k + Math.sign(j) * W + Math.sign(i); if (!this.walk[h] || !this.walk[k + Math.sign(j) * W] || !this.walk[k + Math.sign(i)]) continue; } else if (i && j && (!this.walk[k + i] || !this.walk[k + j * W])) continue; const v = f[m] + Math.hypot(i, j) * .7; if (f[m] < 65535 && v < best) { best = v; bx = i; bz = j; } } const l = Math.hypot(bx, bz); if (l) { out.x = bx / l; out.z = bz / l; } return d; }
  freeNear(x, z, r0, r1) { for (let i = 0; i < 40; i++) { const a = rnd() * 6.283, r = lerp(r0, r1, rnd()), X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, b = this.bounds; if (X < b[0] || Z < b[1] || X > b[2] || Z > b[3]) continue; if (this.walk[this.idx(X, Z)]) return { x: X, z: Z }; } return null; }
  dispose() { this.scene.remove(this.g); this.g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); }); }
}
let _glass; const glass = () => (_glass ||= new THREE.MeshStandardMaterial({ color: 0x8fb0c0, roughness: .06, metalness: .2, transparent: true, opacity: .22, side: THREE.DoubleSide, depthWrite: false }));

// ---------- prop library ----------
export const PROPS = {};
const dec = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
export async function loadProps() {
  await Promise.all(['chair', 'armchair', 'cabinet', 'table', 'shelf', 'sofa', 'bench'].map(async (n) => {
    const d = await (await fetch(`assets/props/${n}.json`)).json(); PROPS[n] = d.map((m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(dec(m.pos, Float32Array), 3)); g.setAttribute('normal', new THREE.BufferAttribute(dec(m.nor, Float32Array), 3)); g.setAttribute('uv', new THREE.BufferAttribute(dec(m.uv, Float32Array), 2)); g.setIndex(new THREE.BufferAttribute(dec(m.idx, Uint16Array), 1)); g.userData.keep = true;
      const T = (f, s) => { const t = tex('assets/props/' + f, s); t.flipY = false; return t; }, mr = m.mr ? T(m.mr, false) : null; return { g, m: new THREE.MeshStandardMaterial({ map: T(m.map, true), normalMap: m.normal ? T(m.normal, false) : null, roughnessMap: mr, metalnessMap: mr, roughness: 1, metalness: mr ? 1 : 0 }) }; });
  }));
  const keep = (g) => { g.userData.keep = true; return g; }, M = (l) => keep(mergeGeometries(l.map((g) => { g = g.index ? g.toNonIndexed() : g; return g; }))), B = (sx, sy, sz, x, y, z, t = 1, ...r) => xf(boxG(sx, sy, sz, t), x, y, z, ...r), C = (r0, r1, h, x, y, z, n = 12, ...r) => xf(new THREE.CylinderGeometry(r0, r1, h, n), x, y, z, ...r);
  PROPS.desk = [{ g: M([B(.62, .03, .5, 0, .74, 0)]), m: mat('wood') }, { g: M([B(.56, .1, .42, 0, .66, 0), ...[[-.27, -.2], [.27, -.2], [-.27, .2], [.27, .2]].map(([x, z]) => C(.014, .014, .72, x, .36, z, 8)), B(.02, .02, .4, -.27, .12, 0), B(.02, .02, .4, .27, .12, 0)]), m: mat('darksteel') }];
  PROPS.lamp = [{ g: M([B(1.24, .06, .32, 0, 0, 0)]), m: mat('white') }]; // ceiling fixture housing
  for (const [n, m] of [['locker', 'locker'], ['lockerred', 'lockerred']]) PROPS[n] = [{ g: M([B(.4, 1.86, .44, 0, .99, 0, 1.6), B(.36, 1.78, .02, 0, .99, .225, 1.6), ...[1.62, 1.67, 1.72, .3, .35].map((y) => B(.2, .014, .012, 0, y, .238)), B(.4, .08, .4, 0, .04, 0), B(.03, .12, .03, .13, 1.02, .245)]), m: mat(m) }];
  PROPS.barrel = [{ g: M([C(.29, .29, .88, 0, .44, 0, 20), C(.305, .305, .03, 0, .3, 0, 20), C(.305, .305, .03, 0, .6, 0, 20), C(.3, .3, .03, 0, .87, 0, 20)]), m: mat('rust') }];
  PROPS.pallet = [{ g: M([...[-.45, -.22, 0, .22, .45].map((z) => B(1.2, .03, .16, 0, .13, z)), ...[-.5, 0, .5].map((x) => B(.1, .1, 1, x, .06, 0))]), m: mat('greyplanks') }];
  PROPS.cone = [{ g: M([C(.03, .16, .6, 0, .32, 0, 14), B(.4, .04, .4, 0, .02, 0)]), m: plain(0xc8481a, .6) }, { g: M([C(.075, .105, .12, 0, .36, 0, 14)]), m: plain(0xdddddd, .5) }];
  PROPS.jersey = [{ g: M([xf(new THREE.ExtrudeGeometry(new THREE.Shape([[-.3, 0], [.3, 0], [.3, .12], [.12, .36], [.09, .85], [-.09, .85], [-.12, .36], [-.3, .12]].map((p) => new THREE.Vector2(...p))), { depth: 2, bevelEnabled: false }), 0, 0, -1)]), m: mat('concrete') }];
  PROPS.sandbag = [{ g: M([xf(new THREE.SphereGeometry(.3, 10, 7).scale(1, .38, .6), 0, .11, 0)]), m: mat('cloth') }];
  PROPS.log = [{ g: M([xf(new THREE.CylinderGeometry(.13, .16, 2.2, 10, 4), 0, .14, 0, 0, 0, Math.PI / 2)]), m: mat('greyplanks') }];
  PROPS.cot = [{ g: M([B(.75, .1, 1.9, 0, .46, 0), xf(new THREE.SphereGeometry(.3, 10, 6).scale(1, .3, .6), 0, .55, -.75)]), m: mat('cloth') }, { g: M([B(.8, .04, 1.95, 0, .4, 0), ...[[-.37, -.9], [.37, -.9], [-.37, .9], [.37, .9]].map(([x, z]) => C(.02, .02, .8, x, .4, z, 6))]), m: mat('darksteel') }];
  // rocks: noisy icospheres
  for (let k = 0; k < 3; k++) { const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, u = g.attributes.uv, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = vnoise(v.x * 1.4 + k * 9 + 5, v.y * 1.4 + v.z * 1.7 + 5), b = vnoise(v.x * 4 + v.y * 3 + 20, v.z * 4 + k * 5 + 20), c = Math.floor(vnoise(v.x * 2 + 40, v.z * 2 + v.y * 2 + 40 + k) * 5) / 5; v.multiplyScalar(.55 + a * .45 + b * .14 + c * .22); v.y *= .72; p.setXYZ(i, v.x, v.y, v.z); u.setXY(i, v.x * .5 + v.y * .25, v.z * .5 + v.y * .45); } const h = mergeV(g); PROPS['rock' + k] = [{ g: keep(h), m: mat('rock') }]; }
  // trees
  const leafM = (t, c = 0xffffff) => { const m = new THREE.MeshStandardMaterial({ map: tex(`assets/tex/leaf_${t}.webp`), alphaTest: .45, side: THREE.DoubleSide, roughness: .85, color: c }); return m; };
  const bark = (b) => new THREE.MeshStandardMaterial({ map: tex(`assets/tex/bark_${b}.jpg`), normalMap: tex(`assets/tex/bark_${b}_n.jpg`, false), roughness: .95 });
  const tube = (a, b, r0, r1, n = 7) => { const d = b.clone().sub(a), l = d.length(), g = new THREE.CylinderGeometry(r1, r0, l, n, 1, true), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * Math.max(1, Math.round(r0 * 8)), u.getY(i) * l * .5); g.translate(0, l / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l))); g.translate(a.x, a.y, a.z); return g; };
  const card = (p, w, h, r, up = .5) => { const g = new THREE.PlaneGeometry(w, h); g.translate(0, h * .5, 0); g.rotateX((r() - .5) * 2.4 - up * .3); g.rotateY(r() * 6.28); g.translate(p.x, p.y, p.z); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, p.x * .12, .9, p.z * .12); return g; };
  const V3 = THREE.Vector3;
  for (const [name, bk, lf, bare] of [['oak0', 'oak', 'oak'], ['oak1', 'oak', 'ash'], ['dead', 'oak', null, 1]]) { const r = rng(name.length * 77 + name.charCodeAt(3)), wood = [], leaf = []; const grow = (a, dir, len, rad, lv) => { let p = a.clone(), d = dir.clone(); const n = lv < 2 ? 4 : 2; for (let i = 0; i < n; i++) { const q = p.clone().addScaledVector(d, len / n); wood.push(tube(p, q, rad * (1 - i / n * .5), rad * (1 - (i + 1) / n * .5), lv ? 5 : 9)); p = q; d.add(new V3(r() - .5, r() * .25, r() - .5).multiplyScalar(.4)).normalize(); if (lv < 3 && i > 0) { const k = lv === 0 ? 3 : 2; for (let j = 0; j < k; j++) { const b = r() * 6.28, dd = new V3(Math.cos(b), .45 + r() * .5, Math.sin(b)).addScaledVector(d, .5).normalize(); grow(p, dd, len * (.5 + r() * .15), rad * .45, lv + 1); } } } if (lv >= 2 && !bare) for (let j = 0; j < (lv === 2 ? 3 : 2); j++) leaf.push(card(p.clone().add(new V3(r() - .5, r() - .5, r() - .5)), 1.7, 1.7, r)); }; grow(new V3(0, -.2, 0), new V3(0, 1, 0), 4.4, .24, 0); PROPS[name] = [{ g: M(wood), m: bark(bk) }]; if (leaf.length) PROPS[name].push({ g: M(leaf), m: leafM(lf, 0x9aa58a) }); }
  { const r = rng(5), leaf = []; for (let i = 0; i < 74; i++) { const h = 1.4 + i / 74 * 8.2, w = (1 - (h - 1.4) / 9) * 2.5 + .35, a = i * 2.4, g = new THREE.PlaneGeometry(w * .95, w * 1.2); g.translate(0, w * .55, 0); g.rotateX(1.75 + r() * .25); g.rotateY(a); g.translate(0, h, 0); const n = g.attributes.normal; for (let k = 0; k < 4; k++) n.setXYZ(k, Math.sin(a) * .5, .8, Math.cos(a) * .5); leaf.push(g); } PROPS.pine = [{ g: M([tube(new V3(0, -.2, 0), new V3(.05, 5, 0), .2, .12, 8), tube(new V3(.05, 5, 0), new V3(0, 9.8, 0), .12, .02, 6)]), m: bark('pine') }, { g: M(leaf), m: leafM('pine', 0x8fa08c) }]; }
  const frond = canvasTex(256, 512, (c, w, h) => { c.lineWidth = 7; c.strokeStyle = '#6d7a3a'; c.beginPath(); c.moveTo(w / 2, h); c.lineTo(w / 2, 10); c.stroke(); for (let y = h - 40; y > 8; y -= 6) { const L = Math.sin(Math.PI * Math.min(1, (h - y) / h * .92 + .1)) * w * .48; for (const s of [-1, 1]) { c.strokeStyle = `hsl(${75 + Math.random() * 25} ${35 + Math.random() * 20}% ${20 + Math.random() * 16}%)`; c.lineWidth = 4.5; c.beginPath(); c.moveTo(w / 2, y); c.quadraticCurveTo(w / 2 + s * L * .6, y - 22, w / 2 + s * L, y + 6 + Math.random() * 10); c.stroke(); } } });
  for (let k = 0; k < 2; k++) { const r = rng(31 + k), wood = [], lf = []; let p = new V3(0, -.2, 0), d = new V3(.16 + k * .16, 1, .05).normalize(); for (let i = 0; i < 8; i++) { const q = p.clone().addScaledVector(d, .85); wood.push(tube(p, q, .17 - i * .011, .16 - i * .011, 9)); wood.push(xf(new THREE.CylinderGeometry(.18 - i * .011, .165 - i * .011, .05, 9), q.x, q.y, q.z)); p = q; d.y += .1; d.normalize(); } for (let i = 0; i < 17; i++) { const L = 2.9 + r() * .7, g = new THREE.PlaneGeometry(1.15, L, 2, 7); g.translate(0, L / 2, 0); const a = g.attributes.position, tilt = .15 + (i % 4) * .33 + r() * .2; for (let j = 0; j < a.count; j++) { const t = a.getY(j) / L, x = a.getX(j), ang = tilt + t * 1.35, o = L * .85; a.setXYZ(j, x, Math.sin(Math.PI / 2 - ang) * t * o + .1 - Math.abs(x) * .45, Math.cos(Math.PI / 2 - ang) * t * o); } g.computeVertexNormals(); g.rotateY(i / 17 * 6.28 * 2.6 + r()); g.translate(p.x, p.y, p.z); const n = g.attributes.normal; for (let j = 0; j < n.count; j++) if (n.getY(j) < 0) n.setXYZ(j, -n.getX(j), -n.getY(j), -n.getZ(j)); lf.push(g); }
    PROPS['palm' + k] = [{ g: M(wood), m: bark('pine') }, { g: M(lf), m: new THREE.MeshStandardMaterial({ map: frond, alphaTest: .4, side: THREE.DoubleSide, roughness: .7 }) }]; const co = []; for (let i = 0; i < 4; i++) co.push(xf(new THREE.SphereGeometry(.12, 10, 8), p.x + Math.cos(i * 1.7) * .22, p.y - .12, p.z + Math.sin(i * 1.7) * .22)); PROPS['palm' + k].push({ g: M(co), m: plain(0x4a3320, .9) }); }
  const blades = (c0) => canvasTex(256, 256, (c, w, h) => { for (let i = 0; i < 90; i++) { const x = 20 + Math.random() * (w - 40), L = 60 + Math.random() * 180, b = (Math.random() - .5) * 70; c.strokeStyle = `hsl(${c0 + Math.random() * 26} ${24 + Math.random() * 22}% ${13 + Math.random() * 20}%)`; c.lineWidth = 3 + Math.random() * 3; c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x, h - L * .6, x + b, h - L); c.stroke(); } });
  for (const [n, h] of [['tuft', 62], ['dry', 38]]) { const l = []; for (let i = 0; i < 3; i++) { const g = new THREE.PlaneGeometry(.95, .6); g.translate(0, .27, 0); g.rotateY(i * 1.05); const m = g.attributes.normal; for (let j = 0; j < 4; j++) m.setXYZ(j, 0, 1, 0); l.push(g); } PROPS[n] = [{ g: M(l), m: new THREE.MeshStandardMaterial({ map: blades(h), alphaTest: .35, side: THREE.DoubleSide, roughness: 1 }), shadow: false }]; }
}
function mergeV(g) { // weld positions for smooth normals, keep per-vertex UVs
  const p = g.attributes.position, m = new Map(), n = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), k = (i) => p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3);
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); for (let j = 0; j < 3; j++) { const q = k(i + j), v = m.get(q) || new THREE.Vector3(); v.add(b); m.set(q, v); } }
  for (let i = 0; i < p.count; i++) { const v = m.get(k(i)); a.copy(v).normalize(); n.set([a.x, a.y, a.z], i * 3); } g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g;
}

// ---------- terrain ----------
export function terrain(w, f, m, x0, z0, x1, z1, step, tint) {
  const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step), g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); const p = g.attributes.position, u = g.attributes.uv, t = MATS[m][1], col = tint ? new Float32Array(p.count * 3) : null, c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = f(x, z); p.setY(i, y); u.setXY(i, x / t, z / t); if (tint) { tint(c, x, z, y); col.set([c.r, c.g, c.b], i * 3); } } g.computeVertexNormals(); let mm = mat(m); if (tint) { g.setAttribute('color', new THREE.BufferAttribute(col, 3)); mm = mm.clone(); mm.vertexColors = true; }
  const o = w.mesh(g, mm); o.castShadow = false; return o;
}
// ---------- water ----------
const WAVES = [[.9, .1, .32, .055, 1.1], [.3, .95, .16, .09, 1.4], [-.6, .8, .09, .19, 1.9], [.8, -.5, .05, .34, 2.6]]; // dir, height, frequency, speed
export const waveH = (x, z, t, a = 1) => { let y = 0; for (const [dx, dz, h, f, s] of WAVES) y += h * Math.sin((x * dx + z * dz) * f * 6.283 + t * s); return y * a; };
export function water(w, { size = 600, amp = 1, color = 0x0a2a33, y = 0, shore = null, seg = 160 } = {}) {
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = (v) => Math.sign(v) * Math.pow(Math.abs(v) / (size / 2), 2.2) * size / 2; p.setX(i, f(p.getX(i))); p.setZ(i, f(p.getZ(i))); }
  const nt = tex('assets/tex/water_n.jpg', false), m = new THREE.MeshStandardMaterial({ color, roughness: .13, metalness: .05, normalMap: nt, normalScale: new THREE.Vector2(.55, .55) }), u = (m.userData.u = { uT: { value: 0 }, uA: { value: amp }, uShore: { value: new THREE.Vector4(...(shore || [0, 0, 0, 0])) } });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    const wv = WAVES.map(([a, b, h, f, sp]) => `h+=${h.toFixed(3)}*sin(k=dot(q,vec2(${a.toFixed(3)},${b.toFixed(3)}))*${(f * 6.283).toFixed(4)}+uT*${sp.toFixed(2)}); d+=vec2(${a.toFixed(3)},${b.toFixed(3)})*${(h * f * 6.283).toFixed(4)}*cos(k);`).join('');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT,uA;varying vec3 vW;varying float vH;').replace('#include <beginnormal_vertex>', `vec3 wp0=(modelMatrix*vec4(position,1.)).xyz;vec2 q=wp0.xz,d=vec2(0.);float h=0.,k;${wv}h*=uA;d*=uA;vec3 objectNormal=normalize(vec3(-d.x,1.,-d.y));\n#ifdef USE_TANGENT\nvec3 objectTangent=vec3(tangent.xyz);\n#endif`).replace('#include <begin_vertex>', 'vec3 transformed=position+vec3(0.,h,0.);vW=wp0;vH=h;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT,uA;uniform vec4 uShore;varying vec3 vW;varying float vH;')
      .replace('#include <normal_fragment_maps>', `vec3 n1=texture2D(normalMap,vW.xz*.11+vec2(uT*.018,uT*.012)).xyz*2.-1.,n2=texture2D(normalMap,vW.zx*.27-vec2(uT*.03,-uT*.022)).xyz*2.-1.,n3=texture2D(normalMap,vW.xz*.031+uT*.004).xyz*2.-1.;vec2 nn=(n1.xy+n2.xy*.7+n3.xy)*.42;normal=normalize(normal+(viewMatrix*vec4(nn.x,0.,nn.y,0.)).xyz);`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat tx=texture2D(normalMap,vW.xz*.16+uT*.01).x*.6+texture2D(normalMap,vW.zx*.41-uT*.015).y*.4;float foam=smoothstep(.36,.62,vH/max(uA,.2)+(tx-.5)*.9)*.35*step(.3,uA);
if(uShore.w>.5){float s=uShore.w>1.5?length(vW.xz-uShore.xy)-uShore.z:(vW.z-uShore.z);float b=s-1.6+sin(uT*.6)*1.4+(tx-.5)*5.;foam=max(foam,smoothstep(1.4,.0,abs(b))*.8);foam=max(foam,smoothstep(1.2,.0,abs(b-5.-sin(uT*.6+1.)*1.5))*.4*tx*1.6);diffuseColor.rgb=mix(diffuseColor.rgb*3.4+vec3(.03,.09,.08),diffuseColor.rgb,smoothstep(0.,16.,s));}
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.84,.86),clamp(foam*smoothstep(.3,.62,tx+foam*.3),0.,.9));`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.7,foam);'); };
  const o = w.mesh(g, m, 0, y, 0); o.castShadow = false; o.frustumCulled = false; w.tick.push((dt, t, f) => { u.uT.value = t; if (f && size > 500) { o.position.x = Math.round(f.x / 4) * 4; o.position.z = Math.round(f.z / 4) * 4; } }); return o;
}
// ---------- sky ----------
export function sky(w, { top = 0x0a1020, mid = 0x2b3346, low = 0x7a4a35, sun = [0, .15, 1], sunc = 0xffb070, stars = 0, cloud = .6, disc = .9995 }) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(mid) }, c: { value: new THREE.Color(low) }, s: { value: new THREE.Vector3(...sun).normalize() }, sc: { value: new THREE.Color(sunc) }, st: { value: stars }, cl: { value: cloud }, t: { value: 0 }, dc: { value: disc } },
    vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}',
    fragmentShader: `varying vec3 v;uniform vec3 a,b,c,s,sc;uniform float st,cl,t,dc;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float f(vec2 p){float r=0.,k=.5;for(int i=0;i<5;i++){r+=k*n(p);p=p*2.03+3.1;k*=.5;}return r;}
void main(){vec3 d=normalize(v);float y=max(d.y,0.);vec3 k=mix(c,b,smoothstep(0.,.22,y));k=mix(k,a,smoothstep(.12,.75,y));float g=max(dot(d,s),0.);k+=sc*(pow(g,6.)*.22+pow(g,40.)*.4);k+=sc*smoothstep(dc,dc+.0004,g)*5.;if(st>0.){vec2 q=d.xz/(d.y+.35)*150.;float z=h(floor(q));k+=st*step(.9955,z)*smoothstep(.45,.1,length(fract(q)-.5))*smoothstep(.05,.3,y)*(.4+.6*h(floor(q)+3.));}vec2 p=d.xz/(d.y+.12)*1.1+t*.006;float e=f(p+f(p*1.7)*.6),l=f(p+s.xz*.22);float q=smoothstep(.72-cl*.45,.95-cl*.25,e)*smoothstep(.0,.16,d.y);vec3 cc=mix(b*.55,mix(c,sc,.4)*1.15,clamp((e-l)*2.+.35+g*.3,0.,1.));k=mix(k,cc,q*.88);gl_FragColor=vec4(k,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const o = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), m); o.frustumCulled = false; o.renderOrder = -10; w.g.add(o); w.sky = m; w.tick.push((dt, t, f, cam) => { m.uniforms.t.value = t; if (cam) o.position.copy(cam.position); }); return o;
}
