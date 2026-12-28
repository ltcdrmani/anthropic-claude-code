// The weather: every few minutes a different kind blows in for a while, and makes some dragons twice as strong (data.js says which).
// This file holds how each kind looks and sounds. Everything fades from one to the next.
import * as THREE from '../vendor/three.js';
import { time } from './dragon.js';
import { height, snowy, dark, look } from './world.js';
import { weather, WEATHERS, STORE } from './data.js';

export const SPELL = { first: 60, last: 75, gap: [60, 120] }, NIGHT = { first: 100, last: 90, day: 180 };   // seconds of play
const UP = new THREE.Vector3(0, 1, 0), toward = (a, b, d) => a + Math.sign(b - a) * Math.min(Math.abs(b - a), d);

// Things in the air. s: streak, dot or leaf; n: how many (phones, computers); v: speed; vr: how much faster the fastest ones are; w: size; far: how much bigger with distance; len: streak length; c, c2: colours; a: strength; sway; box: the space they fill.
const L = (s, n, v, w, c, c2, a, more = {}) => ({ s, n, v, w, c, c2, a, vr: .3, far: .0016, len: 1.1, sway: 0, box: [56, 36, 56], ...more });
const RAIN = L('streak', [1500, 3000], [3, -46, 1.5], .011, [.78, .9, .98], [.78, .9, .98], .55, { far: .0009, box: [64, 44, 64] }), FLAKES = L('dot', [1500, 3400], [1.6, -2.6, .8], .07, [.86, .92, .97], [.86, .92, .97], .9, { vr: .8, sway: .8, box: [52, 34, 52] });
const EMBERS = L('dot', [900, 2200], [9, 1.6, 5], .05, [1.8, .8, .2], [1.6, .32, .04], 1, { vr: .7, sway: 1.3 });
const haze = (c, v, a) => L('dot', [50, 130], v, 5, c, c, a, { far: 0, vr: .5, sway: 2, box: [80, 18, 80] });
// How each kind looks. a, b, c: the sky at the horizon, in dark cloud and in light cloud. sky: how much of the real sky it hides. sun, fill: how bright the light stays. tint: the colour of the light. fog: how thick. hum: loudness and brightness of the sound.
const K = o => ({ sky: .93, sun: .5, fill: .75, tint: null, fog: 1, snow: 0, gust: 0, bow: 0, aur: 0, ecl: 0, air: [], hum: [0, 900], ...o });
const LOOKS = {
  '': K({ a: null, sky: 0, sun: 1, fill: 1 }),
  rain: K({ a: [.115, .235, .279], b: [.11, .155, .20], c: [.42, .49, .54], air: [RAIN], splash: [0xe8f8ff, 0x90c8e0, 1], hum: [.07, 5200] }),
  snow: K({ a: [.29, .40, .46], b: [.22, .29, .35], c: [.46, .53, .58], sun: .58, fill: 1, snow: 1, air: [FLAKES] }),
  fire: K({ a: [.42, .125, .04], b: [.10, .03, .03], c: [.55, .14, .03], sun: .8, fill: .5, tint: 0xff7a38, air: [EMBERS], fireballs: 2.6, hum: [.26, 420] }),
  ...(STORE ? {} : {
    drizzle: K({ a: [.24, .38, .42], b: [.24, .32, .37], c: [.52, .60, .64], sky: .75, sun: .75, fill: .9, air: [{ ...RAIN, n: [500, 1000], v: [1, -26, .5], len: .6, a: .5 }], splash: [0xe8f8ff, 0x90c8e0, .3], hum: [.025, 6500] }),
    thunder: K({ a: [.07, .11, .16], b: [.035, .045, .075], c: [.20, .23, .30], sun: .32, fill: .6, gust: .8, air: [{ ...RAIN, v: [9, -50, 4] }], splash: [0xe8f8ff, 0x90c8e0, 1.2], bolts: [0xa8c8ff, 4.5], hum: [.1, 4200] }),
    hurricane: K({ a: [.12, .17, .18], b: [.05, .075, .085], c: [.25, .31, .32], sun: .3, fill: .6, fog: 6, gust: 2.4, air: [{ ...RAIN, v: [38, -34, 18], len: 1.6, a: .6 }, haze([.45, .55, .58], [30, -1, 14], .07)], splash: [0xe8f8ff, 0x90c8e0, 1.4], bolts: [0xc0d8ff, 8], hum: [.24, 1500] }),
    acid: K({ a: [.17, .26, .05], b: [.07, .10, .03], c: [.34, .46, .10], sun: .5, tint: 0xd8ff70, fog: 2, air: [{ ...RAIN, c: [.55, 1, .15], c2: [.8, 1, .3], a: .7 }], splash: [0xd0ff50, 0x50a010, 1], hum: [.07, 3600] }),
    cloudy: K({ a: [.27, .35, .38], b: [.20, .25, .29], c: [.50, .55, .58], sun: .5, fill: .95, gust: .2, hum: [.03, 500] }),
    hail: K({ a: [.17, .26, .32], b: [.11, .15, .20], c: [.36, .43, .50], sun: .45, snow: .35, air: [L('dot', [700, 1500], [2, -34, 1], .06, [.92, .98, 1], [.7, .85, .95], 1, { far: .0012 })], splash: [0xffffff, 0xc0e0f0, .8, 5], hum: [.12, 7000] }),
    sleet: K({ a: [.21, .30, .36], b: [.14, .19, .24], c: [.38, .45, .50], sun: .48, fog: 2, snow: .5, gust: .5, air: [{ ...RAIN, n: [800, 1600], v: [8, -34, 4] }, { ...FLAKES, n: [800, 1600], v: [6, -10, 3] }], splash: [0xe8f8ff, 0x90c8e0, .5], hum: [.06, 4200] }),
    blizzard: K({ a: [.42, .50, .56], b: [.36, .44, .50], c: [.52, .60, .65], sun: .4, fill: .9, fog: 28, snow: 1, gust: 2, air: [{ ...FLAKES, n: [2200, 5200], v: [26, -7, 13], vr: .6 }, haze([.8, .87, .92], [22, -1, 11], .1)], hum: [.2, 1100] }),
    wind: K({ a: [.32, .46, .46], b: [.30, .40, .42], c: [.62, .70, .70], sky: .55, sun: .85, fill: 1, gust: 2.6, air: [L('streak', [120, 260], [46, -.5, 23], .014, [.9, 1, .96], [.9, 1, .96], .22, { len: 7, far: .0006, box: [90, 24, 90] }), L('leaf', [90, 220], [19, -1.5, 10], .13, [.30, .42, .10], [.50, .40, .12], 1, { sway: 2.5, vr: .6 })], hum: [.2, 800] }),
    tornado: K({ a: [.17, .20, .15], b: [.06, .075, .06], c: [.27, .30, .24], sun: .4, fog: 3, gust: 2.6, twister: true, air: [L('leaf', [160, 420], [24, 1, 12], .12, [.22, .18, .10], [.30, .30, .16], 1, { sway: 3, vr: .7 }), haze([.35, .35, .28], [24, 0, 12], .07)], hum: [.34, 520] }),
    sand: K({ a: [.50, .33, .14], b: [.40, .25, .10], c: [.60, .42, .20], sun: .65, tint: 0xffb860, fog: 24, gust: 2, air: [L('dot', [1400, 3400], [30, -.6, 15], .035, [.85, .62, .32], [.65, .44, .2], .85, { vr: .8, sway: 1 }), haze([.62, .42, .19], [24, 0, 12], .16)], hum: [.24, 1300] }),
    fog: K({ a: [.36, .43, .45], b: [.34, .41, .43], c: [.42, .49, .51], sun: .35, fill: .9, fog: 46, air: [haze([.62, .70, .72], [1.2, 0, .6], .13)] }),
    leaves: K({ a: [.42, .36, .24], b: [.40, .34, .26], c: [.72, .56, .36], sky: .5, sun: .95, fill: 1, tint: 0xffc070, gust: .8, air: [L('leaf', [420, 1100], [4, -2.4, 2], .2, [.85, .26, .04], [.85, .58, .08], 1, { sway: 2.4, vr: .8 })], hum: [.05, 700] }),
    petals: K({ a: [.62, .42, .50], b: [.46, .36, .50], c: [.86, .62, .72], sky: .6, sun: .95, fill: 1.1, tint: 0xffd0dc, gust: .5, air: [L('leaf', [600, 1600], [6, -1.3, 3], .14, [.85, .16, .40], [.92, .42, .58], 1, { sway: 2.6, vr: .8 })] }),
    heat: K({ a: [.80, .50, .20], b: [.62, .40, .20], c: [.95, .70, .36], sky: .6, sun: 1.25, fill: 1.1, tint: 0xffb050, fog: 2.5, air: [L('dot', [200, 500], [.5, 1.6, .3], .035, [1.4, 1, .45], [1.2, .75, .3], .6, { sway: 1.2 })] }),
    ash: K({ a: [.17, .12, .11], b: [.06, .045, .045], c: [.24, .16, .14], sun: .35, fill: .6, tint: 0xff9a70, fog: 8, air: [{ ...FLAKES, n: [1200, 2600], c: [.34, .31, .30], c2: [.16, .15, .15] }, { ...EMBERS, n: [160, 380], v: [2, -1.4, 1] }], fireballs: 5, hum: [.2, 260] }),
    rainbow: K({ a: [.34, .56, .66], b: [.22, .46, .66], c: [.72, .82, .86], sky: .5, sun: 1.05, fill: 1.1, bow: 1, air: [L('dot', [160, 420], [.3, -.5, .2], .03, [1, .7, 1], [.6, 1, 1], .8, { sway: 1 })] }),
    aurora: K({ a: [.05, .13, .17], b: [.015, .03, .07], c: [.03, .06, .11], sky: .9, sun: .3, fill: .7, tint: 0x90ffd0, aur: 1, air: [L('dot', [160, 420], [.2, .4, .1], .03, [.4, 1.4, .9], [.8, .5, 1.5], .8, { sway: 1.2 })] }),
    meteor: K({ a: [.13, .08, .16], b: [.03, .025, .075], c: [.10, .06, .14], sky: .88, sun: .4, fill: .7, tint: 0xffc0a0, fireballs: 1.3, air: [L('streak', [26, 60], [34, -26, 12], .016, [1.8, 1.1, .5], [1.5, 1.4, 1.2], .9, { len: 5, far: .002, box: [150, 70, 150] })], hum: [.1, 200] }),
    eclipse: K({ a: [.20, .09, .09], b: [.02, .015, .05], c: [.045, .03, .085], sky: .95, sun: .16, fill: .5, tint: 0xb090ff, ecl: 1, hum: [.05, 160] }),
    chaos: K({ a: [.40, .05, .28], b: [.10, .02, .22], c: [.62, .10, .50], sun: .55, tint: 0xff70d0, fog: 2, gust: 1.4, bolts: [0xff60c0, 3.4], air: [L('dot', [500, 1300], [-6, 5, 4], .055, [1.7, .2, .9], [.3, .8, 1.8], 1, { vr: 1.4, sway: 4 }), L('streak', [200, 460], [-14, 20, 9], .016, [1.4, .3, 1], [.5, .3, 1.6], .7, { len: 2 })], hum: [.2, 360] }),
  }),
};

/** The look of everything that is on together: colours in the middle, everything else at its strongest. */
const mixed = new Map(); function lookOf(on) {
  if (on.length < 2) return LOOKS[on[0] || '']; const key = [...on].sort().join(); if (mixed.has(key)) return mixed.get(key);
  const A = on.map(k => LOOKS[k]), mid = f => A.reduce((t, l) => t + f(l), 0) / A.length, most = f => Math.max(...A.map(f)), one = k => A.find(l => l[k])?.[k], T = A.filter(l => l.tint !== null).map(l => new THREE.Color(l.tint)), rgb = k => [0, 1, 2].map(i => mid(l => l[k][i]));
  const X = { a: rgb('a'), b: rgb('b'), c: rgb('c'), sky: most(l => l.sky), sun: (mid(l => l.sun) + Math.min(...A.map(l => l.sun))) / 2, fill: mid(l => l.fill), tint: T.length ? T.reduce((t, c) => t.add(c), new THREE.Color(0)).multiplyScalar(1 / T.length).getHex() : null, fog: most(l => l.fog), snow: most(l => l.snow), gust: most(l => l.gust), bow: most(l => l.bow), aur: most(l => l.aur), ecl: most(l => l.ecl), air: A.flatMap(l => l.air), splash: one('splash'), fireballs: one('fireballs'), bolts: one('bolts'), twister: one('twister'), hum: A.map(l => l.hum).sort((p, q) => q[0] - p[0])[0] }; mixed.set(key, X); return X;
}
/** One kind of thing in the air. It fills a box that travels with the camera, so a few thousand are enough for the whole valley. */
function fallers(o, low) {
  const n = o.n[low ? 0 : 1], g = new THREE.InstancedBufferGeometry(), at = new Float32Array(n * 4).map(Math.random), q = low && o.s === 'streak' ? 1.75 : 1, U = v => ({ value: v }), V3 = a => U(new THREE.Vector3(...a));
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: time, k: U(0), cam: U(new THREE.Vector3()), kind: U(['streak', 'dot', 'leaf'].indexOf(o.s)), v: V3(o.v), box: V3(o.box), c1: V3(o.c), c2: V3(o.c2), opt: U(new THREE.Vector4(o.vr, o.w * q, o.far * q, o.len)), sway: U(o.sway), al: U(Math.min(1, o.a * (low && o.s === 'streak' ? 1.5 : 1))) },
    vertexShader: `attribute vec4 at; uniform float t, k, kind, sway; uniform vec3 cam, v, box, c1, c2; uniform vec4 opt; varying float a; varying vec2 q; varying vec3 c;
 void main() { vec3 p = at.xyz * box + v * (1. + at.w * opt.x) * t + sway * vec3(sin(t * .9 + at.x * 40.), .4 * sin(t * 1.7 + at.y * 40.), cos(t * .7 + at.z * 40.)); p = mod(p - cam + box * .5, box) - box * .5; float d = length(p), w = opt.y * (.65 + at.y * .7) + d * opt.z;
  a = smoothstep(1.5, 5. + opt.y * 1.5, d) * (1. - smoothstep(.34, .5, d / box.x)) * step(at.w, k); q = vec2(position.x, position.y * 2. - 1.); c = mix(c1, c2, fract(at.x * 7.3 + at.z * 3.1));
  if (kind < .5) { vec3 up = -normalize(v); p += up * position.y * opt.w * (1. + at.w) + normalize(cross(p + vec3(.001), up)) * position.x * w; a *= 1. - position.y * .8; }
  else { vec3 z = normalize(p + vec3(.001)), x = normalize(cross(z, vec3(0., 1., 0.))), y = cross(x, z); vec2 r = q; if (kind > 1.5) { float s = t * (1. + at.y * 2.) + at.x * 60.; r.y *= .25 + .75 * abs(cos(t * 2.3 + at.z * 50.)); r = mat2(cos(s), sin(s), -sin(s), cos(s)) * r; } p += (x * r.x + y * r.y) * w; }
  gl_Position = projectionMatrix * viewMatrix * vec4(p + cam, 1.); }`,
    fragmentShader: 'uniform float kind, al; varying float a; varying vec2 q; varying vec3 c; void main() { float l = length(q), f = kind < .5 ? 1. : kind < 1.5 ? smoothstep(1., .25, l) : step(abs(q.y), .62 * (1. - q.x * q.x)); if (f * a < .004) discard; gl_FragColor = vec4(c * (kind > 1.5 ? .75 + .25 * smoothstep(.0, .12, abs(q.y)) : 1.), al * a * f); }' }));
  m.frustumCulled = false; m.renderOrder = 6; m.visible = false; return m;
}
const far = (focus, from, to) => { const a = Math.random() * 6.283, l = from + Math.random() * (to - from), x = focus.x + Math.sin(a) * l, z = focus.z + Math.cos(a) * l; return new THREE.Vector3(x, Math.max(0, height(x, z)) + .5, z); };

export class Weather {
  constructor(scene, world, low, calm, snd) {
    Object.assign(this, { scene, world, low, calm, snd, t: SPELL.first, bag: [], held: false, heldDay: false, sunset: NIGHT.first, next: 0, spin: 0, air: new Map(), idle: true });
    this.sunlight = world.light.intensity; this.fill = world.fill.intensity; this.env = scene.environmentIntensity; this.fog = scene.fog.color.clone(); this.thick = scene.fog.density; this.sunC = world.light.color.clone(); this.moonC = new THREE.Color(0x9cc0ff); this.black = new THREE.Color(0x0b1b2c);
    this.now = { sun: 1, fill: 1, tint: this.sunC.clone() }; this.tint = new THREE.Color(); this.fogTo = new THREE.Color();
  }
  /** Runs the clock: every kind once in a mixed order before any comes back, and rain first of all. */
  clock(dt) {
    if (this.held || (this.t -= dt) > 0) return; if (weather.on.length) { weather.on = []; this.t = SPELL.gap[0] + Math.random() * (SPELL.gap[1] - SPELL.gap[0]); return; }
    if (!this.bag.length) { this.bag = Object.keys(WEATHERS); if (!STORE) { for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } if (!this.begun) this.bag = ['rain', ...this.bag.filter(k => k !== 'rain')]; this.begun = true; } } weather.on = [this.bag.shift()]; this.t = SPELL.last;
  }
  /** How the weather sounds now: loudness and brightness. */
  hum() { return lookOf(weather.on).hum; }
  /** Day and night (owner only). */
  day(dt) { if (this.heldDay || (this.sunset -= dt) > 0) return; weather.night = !weather.night; this.sunset = weather.night ? NIGHT.last : NIGHT.day; }
  update(dt, cam, fx, focus) {
    const X = lookOf(weather.on), any = weather.on.length > 0, N = dark.value = toward(dark.value, weather.night ? 1 : 0, dt / 6), w = this.world, C = this.now, e = 1 - Math.exp(-dt * 1.1); if (!any && this.idle && !N) return;
    snowy.value = toward(snowy.value, X.snow, dt / (X.snow > snowy.value ? 9 : 14));   // snow settles, and melts more slowly
    let live = false; for (const o of X.air) if (!this.air.has(o)) { const m = fallers(o, this.low); this.scene.add(m); this.air.set(o, m); }
    for (const [o, m] of this.air) { const k = m.material.uniforms.k; k.value = toward(k.value, X.air.includes(o) ? 1 : 0, dt / 4); if (m.visible = k.value > 0) { live = true; m.material.uniforms.cam.value.copy(cam); } }
    const go = (u, to) => { u.value += (to - u.value) * e; if (Math.abs(u.value - to) < .002) u.value = to; }; const was = look.uWx.value; go(look.uWx, X.sky); go(look.uGust, X.gust); go(look.uBow, X.bow); go(look.uAur, X.aur); go(look.uEcl, X.ecl); go(look.uFogK, X.fog);
    if (X.a) for (const [u, c] of [['uWa', X.a], ['uWb', X.b], ['uWc', X.c]]) { const v = look[u].value; if (was < .01) v.setRGB(...c); else { v.r += (c[0] - v.r) * e; v.g += (c[1] - v.g) * e; v.b += (c[2] - v.b) * e; } }
    const cover = Math.min(1, look.uWx.value * 1.08); look.uFogC.value.copy(this.fog).lerp(look.uWa.value, cover);
    C.sun += (X.sun - C.sun) * e; C.fill += (X.fill - C.fill) * e; C.tint.lerp(X.tint === null ? this.sunC : this.tint.set(X.tint), e); this.idle = !any && !live && !look.uWx.value && !snowy.value && !look.uGust.value && look.uFogK.value === 1 && Math.abs(C.sun - 1) < .004; if (this.idle) { C.sun = C.fill = 1; C.tint.copy(this.sunC); }
    w.light.color.copy(C.tint).lerp(this.moonC, N * .8); w.light.intensity = this.sunlight * C.sun * (1 - N * .62); w.fill.intensity = this.fill * C.fill * (1 - N * .55); w.hemi.intensity = 1.15 * (.55 + .45 * Math.min(1, C.fill)) * (1 - N * .45); this.scene.environmentIntensity = this.env * (.45 + .55 * Math.min(1, C.fill)) * (1 - N * .65);
    const v = look.uWa.value; this.scene.fog.color.copy(this.fog).lerp(this.fogTo.setRGB(v.r ** 1.75, v.g ** 1.75, v.b ** 1.75), cover).lerp(this.black, N * .85);   // the sky draws its own colours, so match how they come out on screen
    this.scene.fog.density = this.thick * Math.sqrt(look.uFogK.value);
    if (X.splash) for (let n = dt * X.splash[2] * (this.low ? 40 : 130); n > Math.random(); n--) { const a = Math.random() * 6.283, l = 3 + Math.sqrt(Math.random()) * 30, x = focus.x + Math.sin(a) * l, z = focus.z + Math.cos(a) * l; fx.emit({ x, y: Math.max(1.6, height(x, z)) + .12, z }, 2, { c: X.splash[0], c2: X.splash[1], speed: X.splash[3] || 2.4, dir: UP, spread: .7, size: .16, life: .28, grav: 14 }); }
    // Things that happen at a distance and hurt nobody. None of them for people who asked for less motion, and never closer together than a second.
    if (this.calm || look.uWx.value < .45) return; if (X.twister && (this.spin -= dt) < 0) { this.spin = 1.5; const at = this.twist ??= Math.random() * 6.283; fx.vortex(() => { const a = at + time.value * .05; return { x: focus.x + Math.sin(a) * 85, z: focus.z + Math.cos(a) * 85 }; }, 0x6c6c5c, 0x2c2c24, 3, false, 11, true); }
    if ((this.next -= dt) > 0 || (!X.fireballs && !X.bolts)) return; const ball = X.fireballs && !(X.bolts && Math.random() < .4); this.next = Math.max(1.1, (ball ? X.fireballs : X.bolts[1]) * (.6 + Math.random() * .8));
    if (ball) fx.meteor(far(focus, 45, 95), 0xff8020, 0x902008, 1.5, 0, () => { fx.shake = Math.min(fx.shake, .1); });
    else { const p = far(focus, 60, 140); fx.bolt(p, X.bolts[0], 80); fx.after(.5 + p.distanceTo(focus) / 160, () => this.snd('thunder', .7)); }
  }
}
