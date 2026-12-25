// Axis-aligned collision world, raycasts and grid pathfinding. No rendering here.
export class Physics {
  constructor(hx, hz) { this.boxes = []; this.hx = hx; this.hz = hz; this.dirty = true; }
  add(x, y, z, w, h, d, o = {}) {
    const b = { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, ...o };
    this.boxes.push(b); this.dirty = true; return b;
  }
  remove(b) { const i = this.boxes.indexOf(b); if (i >= 0) { this.boxes.splice(i, 1); this.dirty = true; } }
  ground(x, z, y, r = .2, step = .5) {
    let g = 0;
    for (const b of this.boxes) if (b.y1 > g && b.y1 <= y + step && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) g = b.y1;
    return g;
  }
  // Moves pos by (dx,dz) and slides along walls. onCrush lets tanks flatten light props.
  move(pos, dx, dz, r = .35, h = 1.7, step = .5, onCrush) {
    const dist = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(dist / (r * .8))); let hit = false;
    for (let i = 0; i < n; i++) for (const ax of ['x', 'z']) {
      const d = (ax === 'x' ? dx : dz) / n; if (!d) continue;
      pos[ax] += d;
      for (const b of [...this.boxes]) {
        if (b.y1 <= pos.y + step || b.y0 >= pos.y + h) continue;
        if (pos.x <= b.x0 - r || pos.x >= b.x1 + r || pos.z <= b.z0 - r || pos.z >= b.z1 + r) continue;
        if (onCrush && b.crush) { onCrush(b); continue; }
        // Already overlapping before this step: allow moving out, never deeper in.
        const lo = b[ax + '0'] - r, hi = b[ax + '1'] + r;
        const back = d > 0 ? pos[ax] - lo : hi - pos[ax];
        if (back <= Math.abs(d) + .02) pos[ax] = d > 0 ? lo : hi;
        else if ((lo + hi) / 2 * Math.sign(d) > pos[ax] * Math.sign(d)) pos[ax] -= d;
        hit = true;
      }
    }
    const X = this.hx - r, Z = this.hz - r;
    pos.x = Math.max(-X, Math.min(X, pos.x)); pos.z = Math.max(-Z, Math.min(Z, pos.z));
    return hit;
  }
  // Distance to the first box along a ray, or Infinity. Soft boxes (railings, nets) do not stop bullets.
  ray(o, d, max = 300, camera = false) {
    let best = Infinity; this.hit = null;
    for (const b of this.boxes) {
      if (b.soft && !camera) continue;
      let t0 = 0, t1 = Math.min(max, best), ok = true;
      for (const a of ['x', 'y', 'z']) {
        const dv = d[a], ov = o[a], lo = b[a + '0'], hi = b[a + '1'];
        if (Math.abs(dv) < 1e-7) { if (ov < lo || ov > hi) { ok = false; break; } continue; }
        let ta = (lo - ov) / dv, tb = (hi - ov) / dv; if (ta > tb) [ta, tb] = [tb, ta];
        if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
        if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < best && t0 <= max && t0 > 0) { best = t0; this.hit = b; }
    }
    return best;
  }
  los(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz) || 1e-6;
    return this.ray(a, { x: dx / L, y: dy / L, z: dz / L }, L) >= L - .05;
  }
  buildGrid() { this.grid = this.inflate(.5); this.wide = null; this.dirty = false; }
  inflate(r) { // blocked cells for a body of radius r
    const W = this.W = Math.ceil(this.hx * 2), H = this.H = Math.ceil(this.hz * 2), g = new Uint8Array(W * H);
    for (const b of this.boxes) {
      if (b.y0 > 1.5 || b.y1 < .45 || (r > 1 && (b.crush || (b.mobile && b.mobile.alive !== false)))) continue;
      const i0 = Math.max(0, Math.ceil(b.x0 - r + this.hx - .5)), i1 = Math.min(W - 1, Math.floor(b.x1 + r + this.hx - .5));
      const j0 = Math.max(0, Math.ceil(b.z0 - r + this.hz - .5)), j1 = Math.min(H - 1, Math.floor(b.z1 + r + this.hz - .5));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) g[j * W + i] = 1;
    }
    for (let i = 0; i < W; i++) g[i] = g[(H - 1) * W + i] = 1;
    for (let j = 0; j < H; j++) g[j * W] = g[j * W + W - 1] = 1;
    return g;
  }
  cell(x, z) { return [Math.max(0, Math.min(this.W - 1, Math.floor(x + this.hx))), Math.max(0, Math.min(this.H - 1, Math.floor(z + this.hz)))]; }
  free(x, z) { if (this.dirty) this.buildGrid(); const [i, j] = this.cell(x, z); return !this.grid[j * this.W + i]; }
  nearestFree(x, z, g = null) {
    if (this.dirty) this.buildGrid(); g ||= this.grid;
    const [ci, cj] = this.cell(x, z);
    for (let r = 0; r < 14; r++) {
      let best = null, bd = 1e9;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= this.W || j >= this.H || g[j * this.W + i]) continue;
        const d = Math.hypot(i - ci, j - cj); if (d < bd) { bd = d; best = [i, j]; }
      }
      if (best) return best;
    }
    return null;
  }
  // A* on a 1 m grid, then string-pulled so characters do not walk in zig-zags.
  path(ax, az, bx, bz, wide = false) {
    if (this.dirty) this.buildGrid(); const gr = wide ? this.wide ||= this.inflate(2.15) : this.grid;
    const s = this.nearestFree(ax, az, gr), e = this.nearestFree(bx, bz, gr); if (!s || !e) return [];
    const W = this.W, H = this.H, g = gr, N = W * H, S = s[1] * W + s[0], E = e[1] * W + e[0];
    const cost = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N), heap = [];
    const h = k => { const dx = Math.abs(k % W - e[0]), dz = Math.abs((k / W | 0) - e[1]); return dx + dz - .59 * Math.min(dx, dz); };
    const push = (f, k) => { let i = heap.length; heap.push([f, k]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t[1]; };
    cost[S] = 0; push(h(S), S);
    while (heap.length) {
      const k = pop(); if (closed[k]) continue; closed[k] = 1; if (k === E) break;
      const i = k % W, j = k / W | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const q = nj * W + ni; if (g[q] || closed[q] || (di && dj && (g[j * W + ni] || g[nj * W + i]))) continue;
        const c = cost[k] + (di && dj ? 1.414 : 1); if (c < cost[q]) { cost[q] = c; from[q] = k; push(c + h(q), q); }
      }
    }
    if (from[E] < 0 && S !== E) return [];
    const pts = []; for (let k = E; k >= 0; k = from[k]) pts.push([k % W, k / W | 0]); pts.reverse();
    const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 3); for (let t = 0; t <= n; t++) { const x = a[0] + .5 + (b[0] - a[0]) * t / (n || 1), z = a[1] + .5 + (b[1] - a[1]) * t / (n || 1); if (g[(z | 0) * W + (x | 0)]) return false; } return true; };
    const out = []; let i = 0;
    while (i < pts.length - 1) { let j = Math.min(pts.length - 1, i + 24); while (j > i + 1 && !clear(pts[i], pts[j])) j--; out.push({ x: pts[j][0] + .5 - this.hx, z: pts[j][1] + .5 - this.hz }); i = j; }
    return out;
  }
}
