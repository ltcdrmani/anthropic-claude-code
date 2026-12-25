// Character loading and procedural (IK-driven) animation.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const UP = V(0, 1, 0), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const bytes = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
const texLoader = new THREE.TextureLoader(), texCache = {};
export function tex(url, srgb = true, rep = 1) {
  const k = url + srgb + rep; if (texCache[k]) return texCache[k];
  const t = texLoader.load(url); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; return (texCache[k] = t);
}
const ctex = (n, srgb) => { const ext = /_(hair|brow|lash)$/.test(n) ? 'webp' : 'jpg', t = tex(`assets/chars/${n}.${ext}`, srgb); t.flipY = false; return t; };

export async function loadChar(name) {
  const d = await (await fetch(`assets/chars/${name}.json`)).json(), parts = [];
  for (const m of d.meshes) {
    const g = new THREE.BufferGeometry(), p = new Int16Array(bytes(m.pos)), pos = new Float32Array(p.length), u = new Int16Array(bytes(m.uv)), uv = new Float32Array(u.length);
    for (let i = 0; i < p.length; i++) pos[i] = p[i] / 8000; for (let i = 0; i < u.length; i++) uv[i] = u[i] / 16000;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(m.nor)), 3, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(bytes(m.si)), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(bytes(m.sw)), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(m.idx)), 1));
    const make = (suffix) => {
      const mat = new THREE.MeshStandardMaterial({ map: ctex(m.tex + suffix, true), roughness: { eyes: .12, teeth: .35, shoes: .6, hair: .92 }[m.mat] ?? 1, metalness: 0, side: m.two ? THREE.DoubleSide : THREE.FrontSide });
      if (m.mr) { const r = ctex(suffix && m.mat === 'skin' ? m.tex + suffix + '_mr' : m.mr, false); mat.roughnessMap = r; mat.bumpMap = r; mat.bumpScale = m.mat === 'skin' ? 1.6 : 2.2; }
      if (m.mask) { mat.alphaTest = m.mat === 'hair' ? .42 : .3; }
      if (m.mat === 'eyes' && name !== 'alex' && (name[0] === 'z' || name === 'boss')) { mat.emissive.set(name === 'boss' ? 0xff5010 : 0xc9c08a); mat.emissiveMap = mat.map; mat.emissiveIntensity = name === 'boss' ? 1.6 : .35; }
      if (m.glow) { mat.emissive.set(0xffffff); mat.emissiveMap = ctex(m.glow, true); mat.emissiveIntensity = 1.4; }
      if (m.mat === 'brow' || m.mat === 'lash') { mat.polygonOffset = true; mat.polygonOffsetFactor = -1; }
      return mat;
    };
    const mat = make(''), human = d.human && (m.mat === 'skin' || m.mat === 'cloth') ? make('h') : null;
    parts.push({ g, mat, human, kind: m.mat });
  }
  return { ...d, parts };
}

const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = Q(), q2 = Q();
function frame(out, dir, hinge) { // orientation whose X is dir, Z close to hinge
  const x = t3.copy(dir).normalize(), z = t4.copy(hinge).addScaledVector(x, -hinge.dot(x)).normalize();
  M2.makeBasis(x, t2.crossVectors(z, x), z); return out.setFromRotationMatrix(M2);
}
export class Rig {
  constructor(tpl, { human = false, scale = 1, tint } = {}) {
    this.tpl = tpl; this.root = new THREE.Group(); this.root.scale.setScalar(scale); this.bone = {}; this.rest = {}; this.scale = scale;
    const bones = tpl.bones.map((b) => { const o = new THREE.Bone(); o.name = b.n; this.bone[b.n] = o; this.rest[b.n] = V(...b.pos); return o; });
    tpl.bones.forEach((b, i) => { const p = b.p < 0 ? null : tpl.bones[b.p]; bones[i].position.copy(this.rest[b.n]); if (p) { bones[i].position.sub(this.rest[p.n]); bones[b.p].add(bones[i]); } else this.root.add(bones[i]); });
    this.root.updateMatrixWorld(true); this.skel = new THREE.Skeleton(bones); this.meshes = [];
    const sphere = new THREE.Sphere(V(0, tpl.height / 2, 0), tpl.height * .9);
    for (const p of tpl.parts) {
      let mat = human && p.human ? p.human : p.mat;
      if (tint && p.kind === 'cloth') { mat = mat.clone(); mat.color.set(tint); }
      const m = new THREE.SkinnedMesh(p.g, mat); m.bind(this.skel, new THREE.Matrix4()); m.castShadow = !['eyes', 'teeth', 'brow', 'lash'].includes(p.kind); m.receiveShadow = true; m.boundingSphere = sphere; m.userData.part = p; m.frustumCulled = false;
      this.root.add(m); this.meshes.push(m);
    }
    const r = this.rest; this.q = {}; for (const b of tpl.bones) this.q[b.n] = Q();
    this.limb = {};
    for (const s of 'LR') {
      const arm = this.mkLimb('uarm' + s, 'larm' + s, 'hand' + s, V(0, -.2, -1)), leg = this.mkLimb('uleg' + s, 'lleg' + s, 'foot' + s, V(0, 0, 1)); this.limb['arm' + s] = arm; this.limb['leg' + s] = leg;
      const fd = r['fingA' + s].clone().sub(r['hand' + s]).normalize(), th = r['thumb' + s].clone().sub(r['hand' + s]).normalize(); th.addScaledVector(fd, -th.dot(fd)).normalize();
      const palm = V().crossVectors(fd, th).multiplyScalar(s === 'L' ? 1 : -1); // out of the palm
      this['handRest' + s] = frame(Q(), fd, th).invert(); this['curl' + s] = V().crossVectors(fd, palm).normalize(); this['thumbAx' + s] = palm.clone().multiplyScalar(s === 'L' ? 1 : -1);
    }
    this.hipH = r.hips.y; this.legLen = this.limb.legL.a + this.limb.legL.b; this.phase = Math.random(); this.t = Math.random() * 50; this.twitch = 0; this.seed = Math.random();
    this.pose = { hips: V(), hipsE: new THREE.Euler(0, 0, 0, 'YXZ'), spine: new THREE.Euler(0, 0, 0, 'YXZ'), chest: new THREE.Euler(0, 0, 0, 'YXZ'), neck: new THREE.Euler(0, 0, 0, 'YXZ'), head: new THREE.Euler(0, 0, 0, 'YXZ'), jaw: 0,
      footL: V(), footR: V(), footPL: 0, footPR: 0, footYL: .12, footYR: -.12, handL: V(), handR: V(), poleL: V(.5, -.6, -.6), poleR: V(-.5, -.6, -.6), kneeL: V(.12, 0, 1), kneeR: V(-.12, 0, 1), hqL: null, hqR: null, curlL: .5, curlR: .5 };
  }
  setHuman(h) { for (const m of this.meshes) { const p = m.userData.part; if (p.human) m.material = h ? p.human : p.mat; } }
  mkLimb(a, b, c, pole) {
    const A = this.rest[a], B = this.rest[b], C = this.rest[c], d1 = B.clone().sub(A), d2 = C.clone().sub(B), h = V().crossVectors(C.clone().sub(A).normalize(), pole).normalize();
    return { a: d1.length(), b: d2.length(), n: [a, b, c], r1: frame(Q(), d1, h).invert(), r2: frame(Q(), d2, h).invert() };
  }
  world(n, out) { return out.copy(this._p[n]); }
  // model-space forward kinematics for the trunk, then IK for the limbs
  apply() {
    const p = this.pose, q = this.q, r = this.rest, P = (this._p ||= Object.fromEntries(Object.keys(r).map((k) => [k, V()])));
    q.hips.setFromEuler(p.hipsE); P.hips.copy(r.hips).add(p.hips);
    const chain = (n, par, e) => { q[n].copy(q[par]); if (e) q[n].multiply(q1.setFromEuler(e)); P[n].copy(r[n]).sub(r[par]).applyQuaternion(q[par]).add(P[par]); };
    chain('spine', 'hips', p.spine); chain('chest', 'spine', p.chest); chain('neck', 'chest', p.neck); chain('head', 'neck', p.head); chain('jaw', 'head'); q.jaw.multiply(q1.setFromAxisAngle(t1.set(1, 0, 0), p.jaw * .55));
    if (p.hold) p.hold(P);
    for (const s of 'LR') {
      const sg = s === 'L' ? 1 : -1; chain('clav' + s, 'chest'); chain('uarm' + s, 'clav' + s);
      // shrug the shoulder toward high or forward hand targets
      const reach = t1.copy(p['hand' + s]).sub(P['uarm' + s]); const up = clamp(reach.y / .5, -.2, 1) * .35, fw = clamp(reach.z / .6, -.3, 1) * .28;
      q['clav' + s].multiply(q1.setFromAxisAngle(t2.set(0, 0, 1), up * sg)).multiply(q1.setFromAxisAngle(t2.set(0, 1, 0), -fw * sg)); chain2(P, r, q, 'uarm' + s, 'clav' + s);
      this.solve(this.limb['arm' + s], p['hand' + s], p['pole' + s]);
      if (p['hq' + s]) q['hand' + s].copy(p['hq' + s]).multiply(this['handRest' + s]); else q['hand' + s].copy(q['larm' + s]);
      const c = p['curl' + s], ax = this['curl' + s];
      q['fingA' + s].copy(q['hand' + s]).multiply(q1.setFromAxisAngle(ax, c * 1.25)); q['fingB' + s].copy(q['fingA' + s]).multiply(q1.setFromAxisAngle(ax, c * 1.5)); q['thumb' + s].copy(q['hand' + s]).multiply(q1.setFromAxisAngle(ax, c * .35));
      chain2(P, r, q, 'uleg' + s, 'hips'); this.solve(this.limb['leg' + s], p['foot' + s], p['knee' + s]);
      q['foot' + s].setFromEuler(eu.set(p['footP' + s], p['footY' + s] + p.hipsE.y * .5, 0, 'YXZ')); q['toe' + s].copy(q['foot' + s]).multiply(q1.setFromAxisAngle(t1.set(1, 0, 0), -Math.max(0, p['footP' + s]) * .8));
      if (p.limp) q['foot' + s].copy(q['lleg' + s]), q['toe' + s].copy(q['lleg' + s]);
    }
    for (const b of this.tpl.bones) { const o = this.bone[b.n]; if (b.p < 0) { o.quaternion.copy(q[b.n]); o.position.copy(P[b.n]); } else o.quaternion.copy(q2.copy(q[this.tpl.bones[b.p].n]).invert()).multiply(q[b.n]); }
  }
  solve(L, target, pole) {
    const [a, b, c] = L.n, P = this._p, A = P[a], d = t1.copy(target).sub(A), len = clamp(d.length(), .12, (L.a + L.b) * .998); d.normalize();
    const h = _h.crossVectors(d, pole).normalize(), ca = clamp((L.a * L.a + len * len - L.b * L.b) / (2 * L.a * len), -1, 1), sa = Math.sqrt(1 - ca * ca), side = _s.crossVectors(h, d);
    const u = _u.copy(d).multiplyScalar(ca).addScaledVector(side, sa).normalize(); P[b].copy(A).addScaledVector(u, L.a); P[c].copy(A).addScaledVector(d, len);
    const l = _l.copy(P[c]).sub(P[b]).normalize(); frame(this.q[a], u, h).multiply(L.r1); frame(this.q[b], l, h).multiply(L.r2);
  }
  // legs + trunk for ground locomotion. vx/vz are in character space (m/s at scale 1).
  locomote(dt, vx, vz, o = {}) {
    const p = this.pose, r = this.rest, sp = Math.hypot(vx, vz), run = smooth((sp - 2.3) / 2.2), H = this.legLen; this.t += dt;
    const stride = lerp(lerp(.5, .95, clamp(sp / 1.6)), 2.35, run) * (H / .85) * (o.stride || 1); this.phase = (this.phase + dt * sp / stride * (sp > .05 ? 1 : 0)) % 1; this.amp = lerp(this.amp || 0, clamp(sp / .7), 1 - Math.exp(-dt * 9));
    const A = this.amp, duty = lerp(.62, .36, run), dx = sp > .01 ? vx / sp : (this.dx || 0), dz = sp > .01 ? vz / sp : (this.dz ?? 1); this.dx = lerp(this.dx || 0, dx, .2); this.dz = lerp(this.dz ?? 1, dz, .2);
    const crouch = o.crouch || 0, limp = o.limp || 0;
    for (const s of 'LR') {
      const sg = s === 'L' ? 1 : -1, ph = (this.phase + (s === 'L' ? 0 : .5)) % 1, bad = limp * (s === 'R' ? 1 : 0); let f, lift = 0, pitch = 0;
      const reach = stride * duty * .5;
      if (ph < duty) { const k = ph / duty; f = lerp(reach, -reach, k); pitch = k < .15 ? lerp(-.35, 0, k / .15) : k > .6 ? lerp(0, .75, (k - .6) / .4) : 0; lift = k > .6 ? (k - .6) / .4 * .07 : 0; }
      else { const k = (ph - duty) / (1 - duty), e = smooth(k); f = lerp(-reach, reach, e); lift = Math.sin(Math.PI * Math.pow(k, .75)) * lerp(.11, .34, run) * (1 - bad * .85) + (1 - k) * .07; pitch = lerp(.75, -.35, e); }
      const foot = p['foot' + s], w = lerp(.62, .32, run * A) * (o.wide || 1);
      foot.set(r['foot' + s].x * w + this.dx * f * A, r['foot' + s].y + lift * A, r['foot' + s].z + this.dz * f * A + (1 - A) * sg * .07 * (o.stance ?? 1));
      p['footP' + s] = pitch * A * (1 - bad * .6); p['footY' + s] = sg * lerp(.18, .04, A) - bad * .6; p['knee' + s].set(sg * lerp(.18, .05, A) - bad * .3, 0, 1);
    }
    const c = Math.cos(this.phase * Math.PI * 4), s1 = Math.sin(this.phase * Math.PI * 2 + .5), br = Math.sin(this.t * 1.7);
    p.hips.set(-s1 * .025 * A * (1 - run) + limp * .03 * s1, -lerp(.018, .045, run) * (1 - A * 0) - A * lerp(.02, .06, run) + c * lerp(.014, .038, run) * A * (run > .5 ? -1 : 1) - crouch * .3 + br * .003 - limp * .035 * (1 - s1) * A, 0);
    p.hipsE.set(lerp(.02, .16, run) * A * Math.max(-.3, this.dz) + crouch * .25, s1 * lerp(.08, .16, run) * A, s1 * .045 * A + limp * .09 * s1);
    p.spine.set(.03 + run * .06 * A, -s1 * .08 * A, -s1 * .03 * A); p.chest.set(br * .012, -s1 * .14 * A, 0); p.neck.set(-.02, 0, 0); p.head.set(-lerp(0, .14, run) * A, 0, 0);
    return { run, s1, A, br };
  }
  // relaxed arm swing
  swingArms({ run, A }, m = 1) {
    const p = this.pose, r = this.rest, ph = this.phase * Math.PI * 2;
    for (const s of 'LR') {
      const sg = s === 'L' ? 1 : -1, k = -Math.sin(ph + (s === 'L' ? 0 : Math.PI) + 1.2) * A * m, sh = r['uarm' + s];
      p['hand' + s].set(sh.x + sg * lerp(.10, .02, run) , sh.y - lerp(.50, .27, run) + Math.max(0, k) * lerp(.03, .16, run) + p.hips.y, sh.z + .06 + k * lerp(.17, .26, run) + run * .16); p['pole' + s].set(sg * .35, -.3, -1); p['hq' + s] = null; p['curl' + s] = lerp(.25, .75, run);
    }
  }
}
const _h = V(), _s = V(), _u = V(), _l = V(), eu = new THREE.Euler();
function chain2(P, r, q, n, par) { P[n].copy(r[n]).sub(r[par]).applyQuaternion(q[par]).add(P[par]); }
export { frame, clamp, lerp, smooth, V, Q };

// ---------- poses ----------
const gd = V(), gr = V(), gu = V(), gq = Q(), gm = new THREE.Matrix4(), fd = V(), th = V(), wr = V(), wq = Q();
// Holds a gun: `ready` 0 = lowered, 1 = shouldered. gun.position/quaternion are written in character space.
export function survivorPose(rig, dt, s) {
  const p = rig.pose, w = s.weapon, long = w && w.long; p.limp = 0; rig.t += 0;
  const L = rig.locomote(dt, s.vx, s.vz, { crouch: s.crouch || 0 }); rig.ready = lerp(rig.ready ?? 1, s.ready, 1 - Math.exp(-dt * 11)); const R = rig.ready, pit = s.pitch * R;
  if (!w) { rig.swingArms(L); p.hold = null; p.head.x = -s.pitch * .5; rig.apply(); return; }
  const tw = long ? -.5 : -.12; p.chest.y += tw * R; p.spine.y += tw * .4 * R; p.neck.y = -tw * .7 * R; p.head.y = -tw * .7 * R; p.spine.x -= pit * .25; p.chest.x -= pit * .35; p.head.x -= pit * .35; p.head.z = long ? -.1 * R : 0;
  p.chest.x += s.recoil * -.05; rig.rl = lerp(rig.rl || 0, s.reload > 0 ? 1 : 0, 1 - Math.exp(-dt * 12));
  p.hold = (P) => {
    const sh = P.uarmR, low = 1 - R, sw = Math.sin(rig.phase * Math.PI * 4) * .02 * L.A;
    gd.set(lerp(0, .55, low), Math.sin(pit) - low * .45 + rig.rl * .35 + s.recoil * .1, Math.cos(pit) - low * .25).normalize();
    gr.crossVectors(gd, UP).normalize(); gu.crossVectors(gr, gd); // gr = character's right
    const g = w.obj.position;
    if (long) g.copy(sh).addScaledVector(gd, (w.lop || .3) - s.recoil * .05 - low * .1).addScaledVector(gr, -.045).addScaledVector(gu, -.045 - low * .16 + sw);
    else g.set(-.03 - low * .06, sh.y - .02 - low * .24 + sw, sh.z * .3).addScaledVector(gd, .46 - low * .16 - s.recoil * .05).addScaledVector(gu, 0);
    gm.makeBasis(wr.copy(gr).negate(), gu, gd); w.obj.quaternion.setFromRotationMatrix(gm); if (rig.rl > .01) w.obj.quaternion.multiply(gq.setFromAxisAngle(t1.set(0, 0, 1), rig.rl * .5));
    const oq = w.obj.quaternion, at = (v) => t2.set(...v).applyQuaternion(oq).add(g);
    fd.set(.12, -.42, .9).normalize().applyQuaternion(oq); th.set(0, .95, .3).applyQuaternion(oq);
    p.handR.copy(at([0, -.028, -.005])).addScaledVector(fd, -.085).addScaledVector(wr.set(1, 0, 0).applyQuaternion(oq), -.032); p.hqR = frame(rig._hr ||= Q(), fd, th); p.curlR = .8; p.poleR.set(-.55, -.75, -.35);
    if (rig.rl > .3) { const k = Math.sin(s.reload * Math.PI * 4) * .5 + .5; const m = at([0, -.10 - k * .16, w.mag ?? .1]); p.handL.copy(m); p.handL.x += .06; fd.set(-.5, .7, .3); th.set(.2, .3, .9); }
    else if (long) { fd.set(-.72, .32, .5).applyQuaternion(oq); th.set(.2, .1, 1).applyQuaternion(oq); p.handL.copy(at(w.fore)).addScaledVector(fd, -.075).addScaledVector(wr.set(0, 1, 0).applyQuaternion(oq), -.035); }
    else { fd.set(-.5, -.3, .8).applyQuaternion(oq); th.set(.1, .9, .4).applyQuaternion(oq); p.handL.copy(at([.028, -.04, .015])).addScaledVector(fd, -.085); }
    p.hqL = frame(rig._hl ||= Q(), fd, th); p.curlL = long ? .75 : .7; p.poleL.set(.5, -.85, -.1);
  };
  rig.apply();
}
export function zombiePose(rig, dt, s) {
  const p = rig.pose, k = rig.seed, run = s.speed > 2.6, boss = s.boss; p.limp = 0; p.hold = null;
  const L = rig.locomote(dt, 0, s.speed / rig.scale, { crouch: boss ? .32 : .12 + k * .15, limp: run || boss ? 0 : .35 + k * .65, stride: run ? .9 : .8, wide: boss ? 1.1 : 1 }), t = rig.t, r = rig.rest;
  const tw = Math.max(0, Math.sin(t * (1.3 + k)) * Math.sin(t * 2.7 + k * 9) - .72) * 3, sway = Math.sin(t * 1.1 + k * 6);
  p.spine.x += .16 + k * .14 + (run ? .12 : 0); p.chest.x += .16 + (boss ? .14 : 0); p.chest.z += sway * .06 + (k - .5) * .25; p.neck.x = -.1; p.head.x = -.22 - (run ? .15 : 0); p.head.z = (k - .5) * .9 + tw * .5 * Math.sin(t * 40); p.head.y = sway * .12 + tw * .3;
  p.jaw = .35 + .2 * Math.sin(t * 2.1 + k * 5) + (s.attack > 0 ? .6 : 0) + tw * .3 + (s.roar || 0); p.curlL = p.curlR = .42; p.hqL = p.hqR = null;
  if (s.hit > 0) { p.chest.x -= s.hit * .5; p.chest.y += s.hit * .5 * (k > .5 ? 1 : -1); p.head.x -= s.hit * .5; }
  const style = boss ? 3 : s.alert ? (k < .4 ? 0 : k < .75 ? 1 : 2) : 2; const U = r.uarmL.y, H = rig.hipH, f = H / .95;
  for (const sd of 'LR') {
    const sg = sd === 'L' ? 1 : -1, h = p['hand' + sd], ph = Math.sin(rig.phase * Math.PI * 2 + (sg > 0 ? 0 : Math.PI)), up = style === 0 || (style === 1 && (sg > 0) === (k > .55));
    if (up) h.set(sg * (.16 + .06 * Math.sin(t * 1.9 + sg)), U - .08 + .07 * Math.sin(t * 2.3 + sg * 2 + k * 8) - k * .08, .62 + .05 * sway); else h.set(sg * (.34 + k * .06) * f, H - .02 * f + .04 * Math.sin(t * 1.4 + sg), (.16 + ph * .16 * L.A) * f);
    if (boss) h.set(sg * .62, H * .92 + ph * .1, .5 + ph * .32 * L.A);
    if (s.attack > 0) { const a = s.attack, w = a < .4 ? smooth(a / .4) : 1 - smooth((a - .4) / .3), z = a > .3 ? smooth((a - .3) / .25) * (1 - smooth((a - .75) / .25)) : 0; h.x = lerp(h.x, sg * lerp(.38, .05, z) * f, .9); h.y = lerp(h.y, U + (w * .38 - z * .25) * f, Math.max(w, z)); h.z = lerp(h.z, (.25 + z * .55) * f, Math.max(w, z)); if (sg > 0) p.chest.x += z * .35 - w * .2; }
    p['pole' + sd].set(sg * .7, -.6, -.3); if (up || s.attack > 0) { fd.set(-sg * .1, .15 - .3 * k, 1); th.set(-sg, .3, 0); p['hq' + sd] = frame(rig['_z' + sd] ||= Q(), fd, th); }
  }
  if (s.climb > 0) { p.hips.y -= s.climb * H * .8; }
  rig.apply();
}
// Collapse. t: 0..1 progress, dir: 1 falls on the back, -1 on the face
export function deathPose(rig, dt, t, dir) {
  const p = rig.pose, r = rig.rest, H = rig.hipH, f = H / .95, k = rig.seed, e = t < .8 ? Math.pow(t / .8, 2.1) : 1, kn = Math.sin(Math.min(1, t * 1.25) * Math.PI); p.hold = null; p.limp = t > .3 ? 1 : 0;
  if (!rig._d) rig._d = { hl: p.handL.clone(), hr: p.handR.clone(), fl: p.footL.clone(), fr: p.footR.clone() }; const d = rig._d, b = t > .8 ? Math.sin((t - .8) / .2 * Math.PI) * .02 : 0;
  p.hips.set(0, lerp(0, -H + .13 * f + b, e), lerp(0, -.35 * dir * f, e)); p.hipsE.set(-dir * 1.52 * e + (dir < 0 ? 0 : kn * .1), (k - .5) * .5 * e, (k - .5) * .5 * e); p.spine.set(kn * .2 * dir - .05 * e, 0, (k - .5) * .3 * e); p.chest.set(kn * .15 * dir, (k - .5) * .5 * e, 0); p.neck.set(0, 0, 0); p.head.set(.1 * dir * e, (k - .5) * 1.8 * e, (k - .3) * .6 * e); p.jaw = .5;
  p.footL.lerpVectors(d.fl, t1.set(.17 * f, .08, (.42 + k * .12) * dir * f), e); p.footR.lerpVectors(d.fr, t1.set(-.2 * f, .08, (.5 - k * .25) * dir * f), e); p.kneeL.set(.7, .5, dir > 0 ? .5 : -.4); p.kneeR.set(-.7, .5, dir > 0 ? .5 : -.4); p.footPL = p.footPR = 0;
  p.handL.lerpVectors(d.hl, t1.set((.55 + k * .15) * f, .06, (-.55 - k * .35) * dir * f), e); p.handR.lerpVectors(d.hr, t1.set(-.6 * f, .06, (-.95 + k * .7) * dir * f), e); p.poleL.set(1, .1, 0); p.poleR.set(-1, .1, 0); p.hqL = p.hqR = null; p.curlL = p.curlR = .3;
  rig.apply();
}
// Sitting on the raft; paddle: 0 = resting, otherwise a stroke phase
export function sitPose(rig, dt, s) {
  const p = rig.pose, H = rig.hipH; rig.t += dt; const t = rig.t; p.hold = null; p.limp = 0; p.hips.set(0, -H + .2 + .004 * Math.sin(t * 1.6), 0); p.hipsE.set(-.12, 0, 0); p.spine.set(.2, 0, 0); p.chest.set(.12 + .015 * Math.sin(t * 1.6), 0, 0); p.neck.set(0, 0, 0); p.head.set(-.12, Math.sin(t * .4 + rig.seed * 9) * .5, 0); p.jaw = 0;
  p.footL.set(.17, .09, .48); p.footR.set(-.17, .09, .42); p.kneeL.set(.35, 1, .2); p.kneeR.set(-.35, 1, .2); p.footPL = p.footPR = 0; p.poleL.set(.8, -.3, -.4); p.poleR.set(-.8, -.3, -.4); p.hqL = p.hqR = null; p.curlL = p.curlR = .4;
  if (s.paddle) { const a = s.paddle, sd = s.side || 1, c = Math.cos(a), n = Math.sin(a); p.chest.y = -sd * .2 * c; p.spine.x += .16 * c; const top = t1.set(sd * .1, .74 + .04 * n, .34 + .1 * c), low = t2.set(sd * .42, .42 - .08 * Math.max(0, -n), .42 + .22 * c); (sd > 0 ? p.handR : p.handL).copy(top); (sd > 0 ? p.handL : p.handR).copy(low); p.curlL = p.curlR = .9; if (s.obj) { s.obj.position.copy(low); s.obj.quaternion.setFromUnitVectors(UP, t3.copy(top).sub(low).normalize()); } }
  else { p.handL.set(.2, .52, .32); p.handR.set(-.2, .5, .3); }
  rig.apply();
}
