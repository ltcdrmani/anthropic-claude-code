// Sculpting: smooth-blended capsules ("clay") turned into one continuous skinned skin mesh.
// A part runs from a to b with radii r1..r2. It belongs to `bone`, and bends into `prev` near a and `next` near b.
import * as THREE from '../vendor/three.js';

const _v = [0, 0, 0];
function dist(p, x, y, z) {
  x = (x - p.ax) / p.sx; y -= p.ay; z -= p.az;
  let t = (x * p.bx + y * p.by + z * p.bz) / p.l2; t = t < 0 ? 0 : t > 1 ? 1 : t; p.t = t;
  const dx = x - p.bx * t, dy = (y - p.by * t) / p.sy, dz = z - p.bz * t;
  return (Math.sqrt(dx * dx + dy * dy + dz * dz) - (p.r1 + (p.r2 - p.r1) * t)) * p.lip;
}
export function part(a, b, r1, r2, bone, o = {}) {
  const sx = o.sx || 1, sy = o.sy || 1;
  const bx = (b[0] - a[0]) / sx, by = b[1] - a[1], bz = b[2] - a[2];
  return { ax: a[0], ay: a[1], az: a[2], bx, by, bz, l2: bx * bx + by * by + bz * bz || 1e-9, r1, r2, sx, sy, lip: Math.min(1, sx, sy),
    bone, prev: o.prev ?? bone, next: o.next ?? bone, k: o.k ?? .15, cut: !!o.cut, arc: o.arc, limb: o.limb ? 1 : 0, t: 0 };
}

function field(parts, n, x, y, z, clip) {
  let d = 1e3;
  for (let i = 0; i < n; i++) {
    const p = parts[i], e = dist(p, x, y, z), k = p.k;
    if (p.cut) { const h = Math.max(k - Math.abs(-e - d), 0) / k; d = Math.max(d, -e) + h * h * k * .25; }
    else { const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * .25; }
  }
  return clip ? clip(d, x, y, z) : d;
}

/** Distance from q, along direction u, to where the clay ends. */
export function reachOut(parts, q, u, from) {
  let t = from; for (let i = 0; i < 40; i++) { const d = field(parts, parts.length, q[0] + u[0] * t, q[1] + u[1] * t, q[2] + u[2] * t); if (d > -.004) break; t += Math.max(.01, -d * .8); }
  return t;
}

/** A growing buffer that several sculpted pieces and tubes are written into. */
export class Skin {
  constructor() { this.p = []; this.n = []; this.s = []; this.si = []; this.sw = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(x, y, z, nx, ny, nz, sk, bones) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.s.push(sk[0], sk[1], sk[2], sk[3]);
    let tot = 0; for (let j = 0; j < 4; j++) tot += bones[j]?.[1] || 0;
    for (let j = 0; j < 4; j++) { this.si.push(bones[j]?.[0] || 0); this.sw.push(bones[j] ? bones[j][1] / tot : 0); }
    return this.count - 1;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aSk', new THREE.Float32BufferAttribute(this.s, 4));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.i); return g;
  }
}

/** Surface-nets meshing of the parts, skipping empty space block by block. `mark(x,y,z,nx,ny,nz,part)` gives the skin attributes. */
export function sculpt(out, parts, cell, { clip, keep, mark, sharp = 9 } = {}) {
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of parts) {
    if (p.cut) continue;
    const r = Math.max(p.r1, p.r2) + .02, a = [p.ax, p.ay, p.az], b = [p.ax + p.bx * p.sx, p.ay + p.by, p.az + p.bz], s = [p.sx, p.sy, 1];
    for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], a[i] - r * s[i], b[i] - r * s[i]); hi[i] = Math.max(hi[i], a[i] + r * s[i], b[i] + r * s[i]); }
  }
  const B = 6, pad = cell * 2, nb = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i] + pad * 2) / cell / B)), N = nb.map(n => n * B + 1);
  lo = lo.map(v => v - pad);
  const grid = new Float32Array(N[0] * N[1] * N[2]).fill(9), sy = N[0], sz = N[0] * N[1];
  const halfD = cell * B * .5 * 1.733, near = [], blocks = [];
  for (let bz = 0; bz < nb[2]; bz++) for (let by = 0; by < nb[1]; by++) for (let bx = 0; bx < nb[0]; bx++) {
    const cx = lo[0] + (bx + .5) * B * cell, cy = lo[1] + (by + .5) * B * cell, cz = lo[2] + (bz + .5) * B * cell;
    let min = 1e9; const ds = parts.map(p => { const d = dist(p, cx, cy, cz); if (!p.cut && d < min) min = d; return d; });
    if (min > halfD + .12) continue;
    let n = 0; for (let i = 0; i < parts.length; i++) if (ds[i] < Math.max(min, 0) + halfD * 2 + parts[i].k) near[n++] = parts[i];
    blocks.push([bx, by, bz]);
    for (let k = 0; k <= B; k++) for (let j = 0; j <= B; j++) {
      let g = bx * B + (by * B + j) * sy + (bz * B + k) * sz;
      for (let i = 0; i <= B; i++, g++) grid[g] = field(near, n, lo[0] + (bx * B + i) * cell, lo[1] + (by * B + j) * cell, lo[2] + (bz * B + k) * cell, clip);
    }
  }
  const ids = new Int32Array(grid.length).fill(-1), base = out.count, e = cell * .6, np = parts.length;
  const F = (x, y, z) => field(parts, np, x, y, z, clip);
  const corner = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1], cells = [];
  for (const [bx, by, bz] of blocks) for (let k = 0; k < B; k++) for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) {
    const gx = bx * B + i, gy = by * B + j, gz = bz * B + k, g = gx + gy * sy + gz * sz;
    let mask = 0; for (let c = 0; c < 8; c++) if (grid[g + corner[c]] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let sx = 0, syy = 0, szz = 0, n = 0;
    for (let a = 0; a < 8; a++) for (let ax = 1; ax < 8; ax <<= 1) {
      const b = a | ax; if (b === a || ((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const da = grid[g + corner[a]], db = grid[g + corner[b]], t = da / (da - db);
      sx += (a & 1) + (ax === 1 ? t : 0); syy += ((a >> 1) & 1) + (ax === 2 ? t : 0); szz += ((a >> 2) & 1) + (ax === 4 ? t : 0); n++;
    }
    const x = lo[0] + (gx + sx / n) * cell, y = lo[1] + (gy + syy / n) * cell, z = lo[2] + (gz + szz / n) * cell;
    if (keep && !keep(x, y, z)) continue;
    let nx = F(x + e, y, z) - F(x - e, y, z), ny = F(x, y + e, z) - F(x, y - e, z), nz = F(x, y, z + e) - F(x, y, z - e);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    // skin weights: nearest parts, each split along its length between neighbouring bones
    let min = 1e9, best = null; const w = new Map(), ds = [];
    for (const p of parts) { if (p.cut) { ds.push(1e9); continue; } const d = dist(p, x, y, z); ds.push(d); if (d < min) { min = d; best = p; } }
    parts.forEach((p, q) => {
      const v = Math.exp(-(ds[q] - min) * sharp); if (v < .02) return;
      const add = (b, a) => a > 0 && w.set(b, (w.get(b) || 0) + a * v);
      if (p.t < .5) { add(p.bone, .5 + p.t); add(p.prev, .5 - p.t); } else { add(p.bone, 1.5 - p.t); add(p.next, p.t - .5); }
    });
    const bones = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4);
    ids[g] = out.vert(x, y, z, nx, ny, nz, mark(x, y, z, nx, ny, nz, best), bones); cells.push(g, mask);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? out.i.push(a, c, b, a, d, c) : out.i.push(a, b, c, a, c, d); };
  for (let q = 0; q < cells.length; q += 2) {
    const g = cells[q], m = cells[q + 1], s0 = m & 1;
    if (s0 !== ((m >> 1) & 1)) quad(ids[g], ids[g - sy], ids[g - sy - sz], ids[g - sz], !s0);
    if (s0 !== ((m >> 2) & 1)) quad(ids[g], ids[g - sz], ids[g - 1 - sz], ids[g - 1], !s0);
    if (s0 !== ((m >> 4) & 1)) quad(ids[g], ids[g - 1], ids[g - 1 - sy], ids[g - sy], !s0);
  }
  return base;
}

/** A tapered tube along points. `bones(i, n)` gives the weights for ring i. Used for horns, claws, spines, wing fingers. */
export function tube(out, pts, radius, sides, bones, { sk = [0, 0, 1, 1], flat = 1, ridge = 0 } = {}) {
  const n = pts.length, P = pts.map(p => new THREE.Vector3(...p)), base = out.count;
  let up = new THREE.Vector3(0, 1, 0); const T = new THREE.Vector3(), X = new THREE.Vector3(), N = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    T.subVectors(P[Math.min(i + 1, n - 1)], P[Math.max(i - 1, 0)]).normalize();
    if (i === 0 && Math.abs(T.y) > .95) up.set(0, 0, 1);
    X.crossVectors(up, T).normalize(); up = new THREE.Vector3().crossVectors(T, X);
    const f = i / (n - 1), r = radius(f) * (1 + (ridge && i % 2 ? ridge : 0)), b = bones(f);
    for (let j = 0; j < sides; j++) {
      const a = j / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      N.copy(X).multiplyScalar(c).addScaledVector(up, s);
      const px = P[i].x + (X.x * c * flat + up.x * s) * r, py = P[i].y + (X.y * c * flat + up.y * s) * r, pz = P[i].z + (X.z * c * flat + up.z * s) * r;
      out.vert(px, py, pz, N.x, N.y, N.z, [sk[0], f, sk[2], sk[3]], b);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * sides + j, b = base + i * sides + (j + 1) % sides, c = a + sides, d = b + sides;
    out.i.push(a, b, d, a, d, c);
  }
  return base;
}
/** Points along a curve that starts at p, heads along dir, and bends toward `bend`. */
export function arc(p, dir, len, bend, n = 8) {
  const pts = [[...p]], d = new THREE.Vector3(...dir).normalize(), b = new THREE.Vector3(...bend), c = new THREE.Vector3(...p), st = len / (n - 1);
  for (let i = 1; i < n; i++) { d.addScaledVector(b, 1 / (n - 1)).normalize(); c.addScaledVector(d, st); pts.push([c.x, c.y, c.z]); }
  return pts;
}
