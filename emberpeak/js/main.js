// The game loop: exploring, rivals, battles, the nest and hatching.
import * as THREE from '../vendor/three.js';
import { TYPE, TYPES, STAGES, stageOf, statsOf, movesOf, playerMoves, SKY, isGod, isBoss, BOSSES, DRILLS, GOD_DRILLS, dodgeWait, TRAIN_MAX, EVO, evoOf, formOf, fmt, loves, isNight, doubled, weather, WEATHERS, MOST, STORE } from './data.js';
import * as K from './combat.js';
import * as St from './state.js';
import { PROPS, PROP, makeProp, dropProp } from './props.js';
import { Look } from './look.js';
import { Base, makeTarget, makeRing, makeTotem } from './base.js';
import { Weather } from './weather.js';
import { ELEMENTS, ATTACKS, elementId } from './elements.js';
import { makeDrone } from './drone.js';
import { makeOmega } from './omega.js';
import { Dragon, presculpt, shapes, scales, sunDir } from './dragon.js';
import { BASE, World, height, steep, pushOut, hole, grow, pull, fall, EDGE, SKY_EDGE, LAKE, dark, look as air, trees } from './world.js';
import { FX } from './fx.js';
import { Chest } from './chests.js';
import * as snd from './audio.js';
import * as ui from './ui.js';
const $ = ui.$, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), nap = ms => new Promise(r => setTimeout(r, ms));

let S = St.load();
const coarse = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const low = S.quality === 'low' || (S.quality === 'auto' && (coarse || (navigator.hardwareConcurrency || 8) < 4));
const Q = low ? { shadow: 2048, grass: 15000, grassR: 34, trees: 150, leaves: 15, flora: .7, motes: 160, dpr: 2, floor: 1.5, detail: .85, bloom: false, near: 18, fine: 7, sight: 210 } : { shadow: 4096, grass: 44000, grassR: 48, trees: 230, leaves: 25, flora: 1, motes: 360, dpr: 2, floor: 1.5, detail: 1.15, bloom: true, near: 32, fine: 16, sight: 260 };
// `near` dragons live around the player and 300 more (200 in the store edition) are spread over the whole map. Only the closest `fine` are drawn in full detail.
Q.rivals = Q.near + (STORE ? 200 : 300);
// Monitors and TVs show far more of the valley, so fill the extra room: thicker, deeper grass, more plants, longer views, finer dragons.
if (!low && Math.max(screen.width, innerWidth) >= 1900) Object.assign(Q, { grass: 76000, grassR: 64, trees: 270, flora: 1.3, motes: 520, detail: 1.3, reach: 1.5 });

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: !Q.bloom, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08; renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false;
// Sharpness comes first: the picture never drops below the screen's own pixels, or 1.5x on very dense screens.
// Computers start at 1.5x or more, which smooths edges on ordinary monitors.
// Very large screens are capped by total pixels (4K and a little over, or 5K on Detailed), never below the screen's own on a 4K panel.
const full = () => { const want = Math.max(low ? 1 : 1.5, Math.min(devicePixelRatio || 1, Q.dpr)), most = S.quality === 'high' ? 15e6 : 9.5e6; return Math.min(want, Math.max(1, Math.sqrt(most / (innerWidth * innerHeight)))); }; let mapK = 1, ratio = full(), ease = 0, shadowEvery = 1, tick = 0;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(56, 1, .3, 2200), den = new THREE.Scene(), denCam = new THREE.PerspectiveCamera(34, 1, .1, 300);
let world, fx, denFx, composer, renderPass, bloom, look, now = 0, mode = 'title', P = null, rivals = [], battle = null, M = null, who = 'both', mintent = null, intent = null, goal = null, chase = null, grace = 6, usedYaw = 0, hintT = 0;
const view = { yaw: 0, pitch: .2, dist: 11, look: V(), pos: V(), w: 1, h: 1 }, keys = new Set(), stick = { x: 0, y: 0 };

function resize() {
  view.w = innerWidth; view.h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(view.w, view.h, false); composer?.setPixelRatio(ratio); composer?.setSize(view.w, view.h);
  view.u = clamp(Math.min(view.w / 1600, view.h / 900), 1, 2.6); document.documentElement.style.setProperty('--u', view.u.toFixed(3));   // controls grow with the screen
  mapK = Math.ceil(clamp(view.u * (devicePixelRatio || 1), 1, 4)); $('map').width = $('map').height = 150 * mapK;
  // ultrawide: ease the lens in so the sides do not stretch
  cam.aspect = view.w / view.h; cam.fov = view.w < view.h ? 68 : clamp(2 * Math.atan(Math.tan(.89) / cam.aspect) * 180 / Math.PI, 42, 56); view.fov = cam.fov; view.lens = 0; cam.updateProjectionMatrix(); const px = view.h * ratio / (2 * Math.tan(cam.fov * Math.PI / 360)); if (world) world.uPx.value = px; if (fx) fx.mat.uniforms.uPx.value = px; if (denFx) denFx.mat.uniforms.uPx.value = view.h * ratio / .6; denLayout();
}

// ---------- dragons in the valley ----------
class Beast {
  constructor(data, x, z, yaw = 0, armed = false, size = 1) { this.data = data; this.armed = armed; this.size = size; this.gun = { heat: 0, jam: false, next: 0, on: false, aim: V() }; this.titan = null; this.titanAt = 0; this.sky = null; this.skyAt = 0; this.snipe = null; this.snipeAt = 0; this.slayAt = 0; this.laserAt = 0; this.mega = null; this.megaAt = 0; this.armFor = 0; this.railAt = 0; this.pos = V(x, height(x, z), z); this.yaw = yaw; this.v = 0; this.air = 0; this.f = null; this.wait = Math.random() * 4; this.goal = null; this.busy = 0; this.fly = false; this.vy = 0; this.body(); }
  body() { this.dragon?.dispose(); this.dragon = new Dragon(this.data.type, stageOf(this.data), { detail: Q.detail * (this.armed ? 1 : .85) }); if (this.armed) { this.dragon.addMinigun(); this.dragon.addSniper(); this.dragon.addSlayer(); this.dragon.addPistol(); this.dragon.addAK(); this.dragon.addBoosters(); } const evo = this.armed && evoOf(this.data) ? this.data.evo : 0; if (evo) this.dragon.evolve(evo); const z = this.size * (1 + .06 * evo); if (z !== 1) { this.dragon.group.scale.setScalar(z); this.dragon.height *= z; this.dragon.radius *= z; } scene.add(this.dragon.group); this.stage = stageOf(this.data); this.sync(0); if (this.obj) this.wear(this.obj); }
  /** Look like an object. The dragon's skeleton stays, unseen, so every move and weapon still works. */
  wear(id) { if (this.prop) dropProp(this.prop); this.prop = null; this.obj = id; this.dragon.body.visible = !id; if (!id) return; const g = this.prop = makeProp(id); this.propK = this.dragon.height * 1.05 / this.size; g.scale.setScalar(this.propK); this.dragon.group.add(g); this.hop = 0; }
  /** Objects hop along the ground, bob and tilt in the air, and swell when they attack. */
  animate(dt) { const g = this.prop, v = Math.min(1, Math.abs(this.v) / 7), a = this.air, h = this.propK; this.hop += dt * (5 + v * 5); const s = Math.abs(Math.sin(this.hop)), j = s * v * (1 - a), act = this.dragon.act, k = act ? Math.sin(Math.PI * clamp(act.t / act.dur)) : 0, sq = (1 - s) * v * (1 - a) * .12; g.position.y = j * h * .22 + a * Math.sin(this.hop * .3) * h * .05; g.rotation.set(this.tilt + v * .12 * a - k * .2, 0, this.bank + Math.sin(this.hop) * v * .09 * (1 - a)); const f = 1 + k * .16 + this.dragon.flash * .08; g.scale.set(h * f * (1 + sq), h * f * (1 - sq), h * f * (1 + sq)); if (this.dragon.dead > .05) g.rotation.z += this.dragon.dead * 1.4; }
  get r() { return this.dragon.radius; }
  center = () => V(this.pos.x, this.pos.y + this.dragon.height * .52, this.pos.z);
  mouth = () => this.dragon.mouthPos();
  head() { return V(this.pos.x, this.pos.y + this.dragon.height * 1.12, this.pos.z); }
  face(x, z, dt, rate = 6) { const e = wrap(Math.atan2(x - this.pos.x, z - this.pos.z) - this.yaw), t = clamp(e * rate, -5, 5); this.yaw += t * dt; this.turn = t * .25; return Math.abs(e); }
  /** Walk in the facing direction, sliding along cliffs, trunks and the edge of the valley. */
  move(speed, dt) { const n = Math.max(1, Math.min(12, Math.ceil(Math.abs(this.v) * dt / 1.6))); for (let i = 0; i < n; i++) this.stepMove(speed, dt / n); }   // fast dragons move in small steps, so they never skip through a rock
  stepMove(speed, dt) {
    this.v += (speed - this.v) * Math.min(1, dt * 6); const d = this.v * dt, low = this.pos.y - height(this.pos.x, this.pos.z) < 14; let nx = this.pos.x + Math.sin(this.yaw) * d, nz = this.pos.z + Math.cos(this.yaw) * d; const ok = this.fly ? (x, z) => Math.hypot(x, z) < SKY_EDGE && height(x, z) < this.pos.y + 2.5 : this.onIsle ? () => true : (x, z) => (steep(x, z) < 1.25 || height(x, z) < height(this.pos.x, this.pos.z)) && Math.hypot(x, z) < EDGE;
    if (!ok(nx, nz)) { if (ok(nx, this.pos.z)) nz = this.pos.z; else if (ok(this.pos.x, nz)) nx = this.pos.x; else { nx = this.pos.x; nz = this.pos.z; this.v *= .5; this.stuck = true; } } this.pos.x = nx; this.pos.z = nz; if (low) pushOut(this.pos, Math.min(3.5, this.r * .55)); if (this.fly) world.pushIsles(this.pos, Math.min(6, this.r * .6));
  }
  floor() { const g = Math.max(height(this.pos.x, this.pos.z), -this.dragon.height * .3), i = this.pos.y - g > 12 ? world.isleTop(this.pos.x, this.pos.z, this.pos.y) : null; this.onIsle = i !== null; return i ?? g; }
  sync(dt) {
    const g = this.floor(), y0 = this.pos.y, rest = 1 + this.dragon.scale * Math.min(3, Math.max(1, this.size)); let up = 0;
    if (!dt) this.pos.y = g; else if (this.fly) { this.pos.y = Math.min(170, this.pos.y + this.vy * dt); if (this.pos.y < g + rest) this.pos.y += (g + rest - this.pos.y) * Math.min(1, dt * 9 * (1 + 3 * (this.fast || 0))); up = 1; }
    else { this.vy = 0; const d = g - this.pos.y; if (d < -1.6) { this.pos.y += Math.max(d, -17 * dt); up = 1; } else this.pos.y += d * Math.min(1, dt * 14 * (1 + 4 * (this.fast || 0))); }   // no wings out, or stepped off a ledge: glide down
    this.air += (up - this.air) * Math.min(1, dt * 4); const vy = dt ? (this.pos.y - y0) / dt : 0, k = Math.min(1, dt * 5);
    this.dragon.group.position.copy(this.pos); this.dragon.group.rotation.y = this.yaw; const s = Math.sin(this.yaw) * 1.4, c = Math.cos(this.yaw) * 1.4, sl = up ? clamp(-vy * .028, -.5, .5) : this.onIsle ? 0 : clamp(Math.atan2(height(this.pos.x - s, this.pos.z - c) - height(this.pos.x + s, this.pos.z + c), 2.8), -.4, .4);
    this.tilt = (this.tilt || 0) + (sl - (this.tilt || 0)) * Math.min(1, dt * (up ? 3 : 8)); this.bank = (this.bank || 0) + (up * clamp((this.turn || 0) * -.42, -.55, .55) - (this.bank || 0)) * k; this.dragon.body.rotation.set(this.tilt, 0, this.bank); this.climb = up * clamp(.35 + vy * .07 - Math.abs(this.v) * .012, .05, 1); if (this.prop && dt) this.animate(dt);
  }
  gone() { if (this.prop) dropProp(this.prop); this.prop = null; this.dragon.dispose(); this.tagEl?.remove(); }
}
const dist = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
const wildName = t => TYPE[t].name;

function clearSpot(x, z) { return height(x, z) > .6 && height(x, z) < 34 && steep(x, z) < .55 && Math.hypot(x, z) < EDGE - 14 && !inBase({ x, z }, 12); }
const LIGHT = .32;   // detail of far-off dragons, built as each one arrives so nothing hitches later
const around = () => { let n = 0; for (const r of rivals) if (!r.dying && dist(r, P) < 340) n++; return n; };
function spawn(near) {
  const wide = !near && P && around() >= Q.near;   // enough company here: settle anywhere on the map
  const r = St.rivalFor(S); let x, z, n = 0; if (near) r.level = Math.max(1, Math.min(r.level, St.active(S).level));
  do { if (near) { const a = P.yaw + (Math.random() - .5) * (near === 2 ? 5 : 1.1), d = near === 2 ? 44 + Math.random() * 22 : 27 + Math.random() * 9; x = P.pos.x + Math.sin(a) * d; z = P.pos.z + Math.cos(a) * d; } else if (wide) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * (EDGE - 16); x = Math.cos(a) * d; z = Math.sin(a) * d; } else { const a = Math.random() * 6.283, d = 58 + Math.random() ** .8 * 230; x = (P?.pos.x ?? 0) + Math.cos(a) * d; z = (P?.pos.z ?? 0) + Math.sin(a) * d; } }
  while (n++ < 80 && !(clearSpot(x, z) && (near || !P || Math.hypot(x - P.pos.x, z - P.pos.z) > 55) && rivals.every(q => Math.hypot(q.pos.x - x, q.pos.z - z) > 22)));
  if (!clearSpot(x, z)) { if (near) return spawn(false); x = 20; z = 30; }
  const b = new Beast({ ...r, name: wildName(r.type) }, x, z, Math.random() * 6.28); b.home = V(x, 0, z); b.bold = !near && Math.random() < 3 / Q.near; b.tagEl = ui.tag(b); rivals.push(b); b.dragon.lod(LIGHT, false); return b;
}
function setPlayer(d, x = P?.pos.x ?? -8, z = P?.pos.z ?? -22, yaw = P?.yaw ?? Math.PI) { boost(); P?.gone(); M?.gone(); mintent = null; P = new Beast(d, x, z, yaw, true, big()); M = new Beast(d, x - Math.cos(yaw) * (P.r + 3), z + Math.sin(yaw) * (P.r + 3), yaw, true, MINI * big()); control(who, true); wingsUi(); ui.moveButtons(d.type, press); document.body.classList.toggle('godly', TYPE[d.type].tier === 'god'); }
/** Take another dragon's body on the spot. Position, wounds and cooldowns carry over, for the mini dragon too. */
function canMorph() { if (mode !== 'play' || !P || P.dying || battle?.over) return false; if (rail || titans() || skies() || megas() || orb || P.snipe || M.snipe) { hint('Finish your attack first, then morph.', 2); return false; } return true; }
/** Become the dragon you are fighting, or the one you are chasing or standing nearest to. */
function copyFoe() {
  if (!canMorph()) return; const r = target(70); if (!r) return hint('No dragon close enough to copy.', 2);
  if (r.data.type === P.data.type) { if (P.obj) return become(null); return hint(`You are already ${isBoss(r.data) ? `the ${r.data.name}` : `a${/^[AEIOU]/.test(TYPE[r.data.type].name) ? 'n' : ''} ${TYPE[r.data.type].name} dragon`}.`, 2); } morph(r.data.type);
}
// ---------- hacker mode ----------
// Switches stay on until they are turned off or the page is reloaded. Runs happen once, and what they earn is saved.
const hacks = STORE ? {} : { god: false, nocd: false, speed: false, freeze: false, dance: false, vision: false, weak: false, onehit: false, shields: false, jam: false, auto: false, reflex: false, mirror: false, vamp: false, slowmo: false, crown: false, follow: false }, still = () => (!STORE && (hacks.freeze || hacks.dance || party > now || frost > now || !!grav || !!bub)) || !!battle?.r.orb || !!battle?.mind || !!paused; let paused = null, hacking = false, frost = 0, grav = null, volley = 0; /* ability timers */
function hackMenu() {
  if (mode !== 'play' || !P || P.dying || battle?.over || train) return; mode = 'settings'; hacking = true; keys.clear(); stick.x = stick.y = 0; snd.sfx('ui');
  ui.hack({ on: hacks, calm, onToggle: k => { hacks[k] = !hacks[k]; if (hacks[k] && k === 'dance') hacks.freeze = false; if (hacks[k] && k === 'freeze') hacks.dance = false; if (k === 'crown') { document.body.classList.toggle('owner', hacks.crown); if (hacks.crown) snd.sfx('win'); } if (hacks[k] && k === 'weak') hacks.onehit = false; if (hacks[k] && k === 'onehit') hacks.weak = false; if (k === 'vision') document.body.classList.toggle('matrix', hacks.vision); $('hack').classList.toggle('on', Object.values(hacks).some(Boolean)); snd.sfx('ui'); }, onRun: k => { if (k === 'scan') { snd.sfx('ui'); return scan(); } hackClose(); runHack(k); }, onClose: hackClose });
}
function hackClose() { hacking = false; ui.close(); mode = 'play'; }
// Growing: every step makes the player and the mini dragon 25% bigger and 50% stronger, on top of the last. Size stops at ten times, strength does not.
const GROW = STORE ? { size: 1.13, power: 1.07, most: 1.7, steps: 4 } : { size: 1.25, power: 1.5, most: 10, steps: 60 }; let grown = 0, growAt = 0; const big = () => Math.min(GROW.most, GROW.size ** grown);
/** Strength lives on the dragon's data where the battle rules see it, but hidden from the save. */
function boost() { for (const d of S.dragons) Object.defineProperty(d, 'boost', { value: d.id === S.active ? GROW.power ** grown : 1, configurable: true, enumerable: false }); }
/** After growing or evolving in a fight: full health at the new strength. */
function refit() { if (P.f && P.f.max !== Infinity) { const s = K.fighter(P.data, !STORE); P.f.max = P.f.hp = s.max; P.f.power = s.power; if (!STORE && battle?.r.f.boss) { P.f.floor = Math.ceil(s.max * .15); P.f.was = undefined; } if (M.f) { M.f.max = s.max; M.f.power = s.power; } } }
/** The Evolve button: the next growth stage at once, and past Ancient four more forms, each with its own colours, crystals and strength. */
let evolveAt = 0;
function evolve() {
  if (!P || P.dying || mode !== 'play' || battle?.over || rail || now < evolveAt) return; if (STORE && battle) return hint('Finish the fight first.', 2); if (P.obj) return hint('Turn back into a dragon first.', 2.5); const d = St.active(S), cost = St.evolveCost(d);
  if (S.crystals < cost) return hint(`Evolving costs ${fmt(cost)} diamonds. You have ${fmt(S.crystals)}.`, 4); const name = St.evolve(S); if (!name) return hint(`${d.name} is ${EVO[EVO.length - 1].name}, the final form.`, 3); evolveAt = now + 1.4; St.save(S); ui.gems(S.crystals); boost();
  const E = evoOf(d) || { a: TYPE[P.data.type].look.tip, b: TYPE[P.data.type].look.glow }; for (const b of [P, M]) { b.body(); fx.nova(b.center, E.a, E.b, Math.min(26, 12 * b.size)); fx.heal(b.center(), 40); } fx.burst(P.center(), 0xffffff, E.a, 2); refit(); P.dragon.play('roar', 1.5); snd.sfx('win'); snd.sfx('roar', .7);
  hint(`${d.name} evolved into ${/^[AE]/.test(name) ? 'an' : 'a'} ${name} dragon!`, 5);
}
// Dodge: a quick dash the way you are steering, or sideways in a fight. Nothing can hit you while it lasts.
const DODGE = STORE ? { cd: 1.1, time: .4, safe: .6, dist: 11 } : { cd: .8, time: .4, safe: .75, dist: 18 }; let dodgeAt = 0, dodgeSide = 1;
function dodge() {
  if (mode !== 'play' || !P || P.dying || battle?.over || rail || P.sky || now < dodgeAt || train?.over || (!STORE && battle?.mind) || (P.f && K.on(P.f, 'stun', now))) return; const x = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft')) + stick.x, y = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown')) - stick.y; let a = P.yaw;
  if (Math.hypot(x, y) > .2) a = view.yaw + Math.atan2(-x, y); else if (battle || train) { dodgeSide = -dodgeSide; a += dodgeSide * 1.45; } const e = wrap(a - P.yaw); P.dodge = { t: 0, x: Math.sin(a), z: Math.cos(a), l: DODGE.dist * Math.max(1, Math.sqrt(P.size)), roll: Math.abs(e) < .3 ? 0 : -Math.sign(e) }; dodgeAt = now + DODGE.cd * dodgeWait(P.data.train?.dodge || 0); P.safe = now + DODGE.safe; if (P.f) P.f.dodgeUntil = now + DODGE.safe;
  snd.sfx('flap'); if (!P.fly) fx.ring(V(P.pos.x, P.pos.y + .3, P.pos.z), 0xd8e8d0, 0x86a090, 3 * P.dragon.scale + 1, .45);
}
function dodgeStep(dt) {
  const D = P.dodge, f = x => 1 - (1 - x) ** 2, a = f(clamp(D.t / DODGE.time, 0, 1)); D.t += dt; const d = (f(clamp(D.t / DODGE.time, 0, 1)) - a) * D.l, x = P.pos.x + D.x * d, z = P.pos.z + D.z * d;
  if (P.fly ? Math.hypot(x, z) < SKY_EDGE && height(x, z) < P.pos.y + 2.5 : P.onIsle || (Math.hypot(x, z) < EDGE - 4 && steep(x, z) < 1.25)) { P.pos.x = x; P.pos.z = z; pushOut(P.pos, P.r * .55); } const L = TYPE[P.data.type].look; fx.emit(P.center(), 5, { c: 0xffffff, c2: evoOf(P.data)?.a ?? L.glow, speed: 1, size: .7, life: .5, r: P.r * .8 }); if (D.t >= DODGE.time) P.dodge = null;
}
/** The body leans into the dash, and rolls right over in the air. */
function dodgeLean() { if (!P.dodge) return; const k = clamp(P.dodge.t / DODGE.time, 0, 1); P.dragon.body.rotation.z += P.dodge.roll * (P.fly && !calm ? k * k * (3 - 2 * k) * 6.283 : Math.sin(k * 3.142) * .5); if (!P.dodge.roll) P.dragon.body.rotation.x += Math.sin(k * 3.142) * .22; }
function growTo(n) {
  if (!P || P.dying || mode !== 'play' || battle?.over || rail || now < growAt) return; if (STORE && battle) return hint('Finish the fight first.', 2); if (n > GROW.steps) { if (!STORE) return hint('You cannot get any stronger than this.', 3); n = 0; } growAt = now + .8; const up = n > grown; grown = n; $('small').hidden = !n; boost();
  P.size = big(); M.size = MINI * big(); for (const b of [P, M]) { b.body(); fx.nova(b.center, 0xffe9a0, 0xffa020, Math.min(30, 5 * b.size)); }
  refit();
  P.dragon.play('roar', 1.2); snd.sfx('roar', Math.max(.35, 1 / Math.sqrt(big()))); snd.sfx('holy'); const st = K.fighter(P.data, !STORE);
  hint(!up ? `${P.data.name} is back to normal size.` : `${P.data.name} grew! ${big() < GROW.most ? '' : 'Biggest size, still getting stronger. '}${big().toFixed(1)} times the size${st.max === Infinity ? '.' : `, ${grown < 6 ? (GROW.power ** grown).toFixed(1) : fmt(GROW.power ** grown)} times as strong.`}`, 4);
}
/** The owner's crown floats above the player's head, whatever body they are wearing. */
let crown = null;
function crownStep(dt) {
  if (!crown && hacks.crown) {
    crown = new THREE.Group(); const gold = new THREE.MeshStandardMaterial({ color: 0xffc83c, metalness: 1, roughness: .2, emissive: 0xa06000, emissiveIntensity: .35 }), gem = c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .7, roughness: .1 }), put = (g, m, x, y, z) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = true; crown.add(q); return q; };
    put(new THREE.CylinderGeometry(.5, .46, .26, 40, 1, true), gold, 0, 0, 0).material.side = THREE.DoubleSide; for (const y of [-.13, .13]) put(new THREE.TorusGeometry(y < 0 ? .46 : .5, .035, 10, 40).rotateX(Math.PI / 2), gold, 0, y, 0);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, s = Math.sin(a), c = Math.cos(a), q = put(new THREE.ConeGeometry(.13, .42, 4), gold, s * .5, .3, c * .5); q.rotation.y = a; put(new THREE.SphereGeometry(.05, 12, 8), gold, s * .5, .54, c * .5); put(new THREE.OctahedronGeometry(.065), gem([0xff2040, 0x20a0ff, 0x20e070][i % 3]), s * .5, 0, c * .5); } scene.add(crown);
  }
  if (!crown) return; crown.visible = hacks.crown && !P.dying; if (!crown.visible) return; const h = P.dragon.height, m = P.obj ? P.pos : P.mouth(), k = h * .24; crown.scale.setScalar(k); crown.position.set(m.x - (P.obj ? 0 : Math.sin(P.yaw) * h * .14), (P.obj ? P.pos.y + h * 1.15 : m.y + h * .42) + Math.sin(now * 2) * k * .12, m.z - (P.obj ? 0 : Math.cos(P.yaw) * h * .14)); crown.rotation.y += dt * .8;
}
/** Where dragon number `i` stands when they gather round the owner: rings of 10, 16, 22 and so on. */
function slot(i, r) { let k = 0, n = 10; while (i >= n) { i -= n; n += 6; k++; } const a = i / n * 6.283 + k * .3, l = P.r + 12 + k * 11 + r.r; return [P.pos.x + Math.sin(a) * l, P.pos.z + Math.cos(a) * l]; }
/** What the scanner prints: the target's real numbers from the battle rules. */
function scan() {
  const r = target(120); if (!r || r.dying) return ['no dragon in range']; const f = r.f || K.fighter(r.data), t = TYPE[r.data.type], pct = n => Math.round(n * 1000) / 10 + '%', out = [`target: ${r.data.name}, level ${r.data.level}`, `health ${fmt(f.hp)} / ${fmt(f.max)}, power ${fmt(f.power)}`, `danger: ${t.special.name}`];
  if (f.boss) out.push(`shield: ${r.wards >= 2 ? 'used up' : `${2 - (r.wards || 0)} left`}, ${STORE ? 'head gun gets' : 'all guns get'} through`, `weakness: each head gun round takes ${pct(K.SLAYER.share)}`); else out.push(r.data.type === 'phoenix' && !f.revived ? 'warning: comes back to life once' : 'shield: guard only', 'weakness: Sniper, Slayer and AK-47 end it in one hit'); return [...out, 'exploits ready'];
}
/** The virus drains a dragon until it shuts down, and jumps to the nearest healthy one every second and a half. */
let virus = null;
function virusStep(dt) {
  if (!virus) return; const V0 = virus; V0.on = V0.on.filter(r => rivals.includes(r) && !r.dying); if (!V0.on.length || rail) { virus = null; return; }
  for (const r of V0.on) if (Math.random() < dt * 20) fx.emit(r.center(), 2, { c: 0xc0ffcc, c2: 0x20e050, speed: 3, size: .6, life: .8, grav: -3, r: r.r });
  if (V0.left > 0 && now > V0.jump) { V0.jump = now + 1.5; let best = null, bd = 90; for (const q of rivals) { if (q.dying || V0.on.includes(q)) continue; for (const r of V0.on) { const d = dist(q, r); if (d < bd) { bd = d; best = q; } } } if (best) { V0.left--; infect(best); } }
  if (now < V0.beat) return; V0.beat = now + 1;
  for (const r of [...V0.on]) { if (battle?.r === r) { if (battle.over) continue; const n = Math.ceil(r.f.max * (r.f.boss ? .04 : .2)); r.f.hp = Math.max(0, r.f.hp - n); ui.pop(r.center(), fmt(n), 'crit'); after(r, { ko: r.f.hp === 0 }); } else if (!isBoss(r.data) && ++r.sick >= 5) sweep(q => q === r, null, 'hack'); }
}
function infect(r) { r.sick = 0; virus.on.push(r); fx.burst(r.center(), 0xd0ffd8, 0x20ff60, 1.2); ui.pop(r.head(), 'INFECTED', 'crit'); snd.sfx('zap'); }
function runHack(k) {
  if (k === 'stun' || k === 'swap' || k === 'ko') {
    if (!battle || battle.over || battle.r.orb) return hint('Start a fight first, then run that hack.', 3); const r = battle.r, f = r.f, p = P.f; snd.sfx('zap'); fx.burst(r.center(), 0xd0ffd8, 0x20ff60, 1.6);
    if (k === 'stun') { f.st.stun = now + 10; battle.act = null; r.dash = r.beam = r.hole = r.rays = r.bits = null; r.power = Math.max(r.power || 0, now + 10); $('warn').hidden = true; ui.pop(r.head(), 'STUNNED', 'crit'); return hint(`${r.data.name} is stunned for 10 seconds.`, 4); }
    if (k === 'swap') { const a = p.max === Infinity ? 1 : p.hp / p.max, b = f.hp / f.max; if (a >= b) return hint('You already have more health than your rival.', 3); f.hp = Math.max(1, Math.round(f.max * a)); p.hp = Math.round(p.max * b); fx.heal(P.center(), 50); return hint(`You swapped health with ${r.data.name}.`, 4); }
    ui.pop(r.head(), 'K.O.', 'crit'); f.hp = 0; return after(r, { ko: true });
  }
  if (k === 'free') return freeArmy(); if (k === 'grow') return growTo(grown + 1); if (k === 'shrink') return growTo(0);
  if (k === 'own') { const n = St.ownAll(S); St.save(S); snd.sfx('win'); fx.nova(P.center, 0xffe9a0, 0xffa020, 10); return hint(n ? `${n} new dragons are yours. Open Dragons to pick one.` : 'You already own every dragon.', 5); }
  if (k === 'kick') {
    const r = target(120); if (!r || r.dying) return hint('No dragon close enough to kick.', 3); const n = r.data.name; if (battle && battle.r !== r) return; if (battle) endBattle(); kick(r); spawnAt = Math.max(spawnAt, now + 3); $('hint').textContent = ''; return hint(`${n} was kicked from the valley.`, 4);
  }
  if (k === 'virus') { const r = target(120); if (!r || r.dying) return hint('No dragon close enough to infect.', 3); virus = { on: [], left: 7, jump: now + 1.5, beat: now + 1 }; infect(r); return hint(`Virus sent to ${r.data.name}. It is spreading.`, 4); }
  if (k === 'crash') {
    const r = target(90); if (!r || r.dying) return hint('No dragon close enough to crash.', 3); fx.burst(r.center(), 0xd0ffd8, 0x20ff60, 2); fx.nova(r.center, 0x90ffa8, 0x108030, 7); snd.sfx('zap'); ui.pop(r.head(), 'SYSTEM CRASH', 'crit');
    if (!isBoss(r.data) && !battle) return sweep(q => q === r, null, 'hack'); if (!battle) begin(r); if (battle?.r !== r) return;
    const f = r.f; f.hp = isBoss(r.data) ? Math.max(0, f.hp - Math.ceil(f.max / 3)) : 0; return after(r, { ko: f.hp === 0 });
  }
  if (k === 'gems') { S.crystals += St.GIFT; St.save(S); ui.gems(S.crystals); snd.sfx('win'); return hint(`Bank hacked: ${fmt(St.GIFT)} diamonds.`, 5); }
  if (battle || rail || titans() || skies() || megas() || orb || P.snipe || M.snipe) return hint('Finish your fight first, then run that hack.', 3);
  if (k === 'revive') { if (!empty) return hint('The dragons are already here.', 3); repopulate(); grace = 9; snd.sfx('holy'); return hint('The dragons are coming back.', 5); }
  if (k === 'kickall') { fill++; let n = 0; for (const r of [...rivals]) if (!r.dying) { kick(r); n++; } spawnAt = now + 60; for (const t in bossAt) bossAt[t] = now + 60; return hint(`You kicked all ${n} dragons. The valley is yours for a minute.`, 5); }
  if (k === 'bring') { let i = 0; for (const r of rivals) { if (r.dying) continue; let [x, z] = slot(i++, r); if (Math.hypot(x, z) > EDGE - 6) { const q = (EDGE - 6) / Math.hypot(x, z); x *= q; z *= q; } r.pos.set(x, height(x, z), z); pushOut(r.pos, r.r * .55); r.fly = false; r.goal = null; r.wait = 4; r.angry = false; r.home.set(x, 0, z); r.yaw = Math.atan2(P.pos.x - x, P.pos.z - z); r.sync(0); fx.burst(r.center(), 0xfff0c0, 0xffb030, .5); } grace = Math.max(grace, 8); huntAt = Math.max(huntAt, now + 12); snd.sfx('holy'); return hint(`${i} dragons came when you called.`, 5); }
  if (k === 'level') { const d = St.active(S); d.level += 10; St.save(S); if (P.stage !== stageOf(P.data)) P.body(); fx.nova(P.center, 0x90ffa8, 0x20c050, 10); fx.heal(P.center(), 50); P.dragon.play('roar', 1.2); snd.sfx('win'); return hint(`${d.name} jumped to level ${d.level}.`, 5); }
  if (k === 'chests') { let n = 0, got = 0; for (const c of [...chests]) { if (c.at) continue; got += St.openChest(S, c.golden); n++; c.group.removeFromParent(); chests.splice(chests.indexOf(c), 1); chestAt.push([now + 30 + n * .4, c.golden]); } St.save(S); ui.gems(S.crystals); if (n) snd.sfx('win'); return hint(n ? `Unlocked ${n} chests at once: ${fmt(got)} diamonds.` : 'Every chest is already open. New ones are on the way.', 5); }
  if (k === 'warp') {
    const r = boss(); if (!r) return hint('No rival god is in the valley right now.', 3); let a = Math.atan2(P.pos.x - r.pos.x, P.pos.z - r.pos.z), x, z, n = 0; const l = P.r + r.r + 16; do { x = r.pos.x + Math.sin(a) * l; z = r.pos.z + Math.cos(a) * l; a += .5; } while (!clearSpot(x, z) && n++ < 13);
    fx.burst(P.center(), 0xd0ffd8, 0x20ff60, 2); P.pos.set(x, height(x, z), z); P.fly = false; P.v = P.vy = 0; pushOut(P.pos, P.r * .55); P.yaw = view.yaw = Math.atan2(r.pos.x - x, r.pos.z - z); M.pos.set(x, P.pos.y, z); M.pos.x -= Math.cos(P.yaw) * (P.r + 3); M.pos.z += Math.sin(P.yaw) * (P.r + 3); intent = goal = chase = mintent = null; lift = null; wingsUi(); P.sync(0); M.sync(0); view.look.copy(P.center()); fx.burst(P.center(), 0xd0ffd8, 0x20ff60, 2); snd.sfx('zap'); hint(`Teleported to the ${r.data.name}.`, 4);
  }
}
function kick(r) { fx.burst(r.center(), 0xfff0c0, 0xffb030, 1); ui.pop(r.head(), 'KICKED', 'crit'); snd.sfx('boom', .4); if (isBoss(r.data)) bossAt[r.data.type] = now + 60; if (chase === r) chase = null; if (intent?.r === r) intent = null; if (mintent?.r === r) mintent = null; r.gone(); rivals.splice(rivals.indexOf(r), 1); }
function hackStep() {
  const e = battle?.r?.f; if (e) { e.weak = hacks.onehit ? Infinity : hacks.weak ? 3 : 1; e.jammed = hacks.jam; if (hacks.shields) { e.guardUntil = e.shield = e.wardUntil = 0; e.cd.guard = now + 1; e.st.thorns = 0; battle.r.guardT = 0; if (e.boss) battle.r.wards = 2; }
    if ((hacks.weak || hacks.onehit) && !battle.over && Math.random() < .5) fx.emit(battle.r.center(), 1, { c: 0xffe0d0, c2: 0xff2040, speed: 1.5, size: .9, life: .4, r: .5 }); }
  if (battle && !battle.over && !paused && !battle.mind) {
    if (hacks.reflex) { P.f.dodgeUntil = now + .12; const a = battle.act; if (a?.go && a.go - now < .16 && a.key !== 'claw') dodge(); }
    if (hacks.slowmo) { battle.next += tickDt * .75; if (battle.act?.go) battle.act.go += tickDt * .5; if (battle.r.power) battle.r.power += tickDt * .75; }
    if (hacks.vamp && e.hp < battle.last && P.f.max !== Infinity && P.f.hp < P.f.max) { P.f.hp = P.f.max; ui.pop(P.head(), 'Life steal', 'heal'); fx.heal(P.center()); } battle.last = e.hp;
    if (hacks.auto && !P.dodge && now > autoAt) { autoAt = now + .3; const f = P.f, r = battle.r, key = isGod(P.data) ? ['breath', 'special', 'guard'].find(k => K.ready(f, k, now)) : battle.act?.key === 'special' && battle.act.go && K.ready(f, 'guard', now) ? 'guard' : ['special', 'breath'].find(k => K.ready(f, k, now)); if (!intent && !P.sky && !M.sky && now > P.busy) { if (now >= (who === 'mini' ? M : P).skyAt && dist(P, r) < 90 && !orb) press('sky'); else if (key) press(key); } }
  }
  const f = P?.f; if (f && f.max !== Infinity) { if (hacks.god) { if (f.floor !== f.max) { f.was = f.floor; f.floor = f.max; } f.hp = f.max; for (const s of ['burn', 'poison', 'stun', 'slow', 'weaken', 'blind']) f.st[s] = 0; } else if (f.was !== undefined) { f.floor = f.was; f.was = undefined; } }
  if (hacks.nocd) for (const b of [P, M]) if (b) { b.titanAt = b.skyAt = b.snipeAt = b.megaAt = b.railAt = 0; orbAt = worldAt = suckAt = blAt = mindAt = timeAt = omAt = 0; for (const a in AB) AB[a].at = 0; b.gun.heat = 0; b.gun.jam = false; if (b.f) for (const k in b.f.cd) b.f.cd[k] = 0; }
}
function morphMenu() {
  if (!canMorph()) return;
  const back = () => { ui.close(); mode = 'play'; }; mode = 'settings'; keys.clear(); stick.x = stick.y = 0; const show = () => ui.morph(St.active(S), P.data.type, { tab: morphTab, objects: morphTab === 'objects' ? pictures() : [], obj: P.obj, onTab: t => { morphTab = t; snd.sfx('ui'); show(); }, onPick: t => { back(); if (t !== P.data.type) morph(t); else if (P.obj) become(null); }, onObject: o => { back(); if (o !== P.obj) become(o); }, onClose: back }); show();
}
let morphTab = 'dragons', pics = null;
/** A small picture of every object, drawn once with the game's own renderer. */
function pictures() {
  if (pics) return pics; const n = 152, rt = new THREE.WebGLRenderTarget(n, n, { samples: 4 }), sc = new THREE.Scene(), c = new THREE.PerspectiveCamera(28, 1, .1, 20), sun = new THREE.DirectionalLight(0xfff0d8, 3), cv = document.createElement('canvas'), x = cv.getContext('2d'), buf = new Uint8Array(n * n * 4), had = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha();
  cv.width = cv.height = n; sun.position.set(2, 3, 3); sc.add(sun, new THREE.HemisphereLight(0xdcecff, 0x50604a, 1.6)); sc.environment = scene.environment; sc.environmentIntensity = .6; c.position.set(1.5, 1.15, 2.7); c.lookAt(0, .47, 0); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0);
  pics = PROPS.map(({ id, name }) => { const g = makeProp(id); g.scale.setScalar(id === 'ufo' || id === 'car' || id === 'cannon' ? .8 : 1); sc.add(g); renderer.clear(); renderer.render(sc, c); renderer.readRenderTargetPixels(rt, 0, 0, n, n, buf); dropProp(g); const im = x.createImageData(n, n); for (let q = 0; q < n * n; q++) { const s = q * 4, t = ((n - 1 - (q / n | 0)) * n + q % n) * 4; for (let i = 0; i < 3; i++) im.data[t + i] = 255 * Math.pow(buf[s + i] / 255, 1 / 2.2); im.data[t + 3] = buf[s + 3]; } x.putImageData(im, 0, 0); return { id, name, pic: cv.toDataURL() }; });
  renderer.setRenderTarget(had); renderer.setClearColor(col, al); rt.dispose(); return pics;
}
/** Turn both dragons into an object, or back with null. Health, moves and level stay those of the dragon inside. */
function become(id) {
  for (const b of [P, M]) { b.wear(id); const L = id ? PROP[id].look : TYPE[b.data.type].look; fx.nova(b.center, L.tip, L.glow ?? L.base, 5 * b.size * b.dragon.scale); fx.burst(b.center(), 0xffffff, L.glow ?? L.base, 1.4 * b.size); if (!id) b.dragon.play('roar', 1); }
  snd.sfx('holy'); if (!id) snd.sfx('roar', 1.6 / P.dragon.scale); else for (const r of rivals) if (r.angry) { r.angry = false; r.bold = false; } const n = id && PROP[id].name.toLowerCase().replace('christmas', 'Christmas'); hint(id ? `${P.data.name} turned into ${id === 'moon' ? 'the' : /^[aeiou]/.test(n) ? 'an' : 'a'} ${n}.` : `${P.data.name} is a dragon again.`, 4);
}
function morph(type) {
  const was = [P, M], d = formOf(St.active(S), type); setPlayer(d);
  for (const [i, b] of [P, M].entries()) { const o = was[i]; b.pos.copy(o.pos); b.yaw = o.yaw; for (const k of ['fly', 'vy', 'v', 'air', 'gun', 'titanAt', 'skyAt', 'snipeAt', 'slayAt', 'laserAt', 'megaAt', 'railAt']) b[k] = o[k]; b.dragon.group.position.copy(b.pos); }
  const o = was[0].f; P.part = was[0].part ?? 1;
  if (o) { P.part = o.max === Infinity ? P.part : o.hp / o.max; const f = P.f = K.fighter(d, !STORE); if (f.max !== Infinity) f.hp = Math.max(1, Math.round(f.max * P.part)); if (!STORE && battle?.r.f?.boss && f.max !== Infinity) { f.floor = Math.ceil(f.max * .15); f.hp = Math.max(f.hp, f.floor); } for (const k of ['cd', 'st', 'poison', 'burnBy', 'poisonBy', 'guardUntil', 'revived', 'next']) f[k] = o[k]; M.f = miniFighter(); if (was[1].f) M.f.cd = was[1].f.cd; }
  intent = goal = null; wingsUi(); const t = TYPE[type], L = t.look; for (const b of [P, M]) { fx.nova(b.center, L.tip, L.glow, 6 * b.size * b.dragon.scale); fx.burst(b.center(), 0xffffff, L.glow, 1.5 * b.size); b.dragon.play('roar', 1.2); } snd.sfx('holy'); snd.sfx('roar', 1.6 / P.dragon.scale); hint(d === St.active(S) ? `${d.name} is back in its own body.` : `${d.name} morphed into ${type in BOSSES ? `the ${t.name}` : `a${/^[AEIOU]/.test(t.name) ? 'n' : ''} ${t.name} dragon`}.`, 4);
}
/** The rival gods wait somewhere near the player, and come back a minute after they fall. All but the Dark God go hunting. */
const bossAt = Object.fromEntries(Object.keys(BOSSES).map(k => [k, 0])), boss = type => type ? rivals.find(r => r.data.type === type) : rivals.filter(r => isBoss(r.data) && !r.dying).sort((a, b) => dist(a, P) - dist(b, P))[0]; const HUNTERS = Object.keys(BOSSES).filter(k => k !== 'darkgod'), hunter = r => (!STORE || P.data.level >= 10) && HUNTERS.includes(r.data.type) && !rivals.some(q => q !== r && !q.dying && HUNTERS.includes(q.data.type) && dist(q, P) < dist(r, P)); let huntAt = 0; const met = new Set();   // the closest hunter comes, one at a time; `met`: gods who have been here before
function summon(type, quiet) {
  if (boss(type)) return; let x, z, n = 0; const i = Object.keys(BOSSES).indexOf(type), side = [0, 2.2, 4.2, 1.1, 5.2][i] ?? i * 2.4; do { const a = P.yaw + side + (Math.random() - .5) * 2.4, d = i < 5 ? 60 + Math.random() * 35 : 110 + Math.random() * 130; x = P.pos.x + Math.sin(a) * d; z = P.pos.z + Math.cos(a) * d; } while (n++ < 80 && !(clearSpot(x, z) && rivals.every(q => Math.hypot(q.pos.x - x, q.pos.z - z) > 24)));
  if (!clearSpot(x, z)) { bossAt[type] = now + 2; return; } const b = new Beast({ type, name: TYPE[type].name, level: St.active(S).level }, x, z, Math.random() * 6.28); b.home = V(x, 0, z); b.tagEl = ui.tag(b); rivals.push(b); b.dragon.lod(LIGHT, false); if (HUNTERS.includes(type)) huntAt = Math.max(huntAt, now + (met.has(type) ? 25 : 12));
  met.add(type); if (!quiet) { snd.sfx('roar', .6); hint(`The ${b.data.name} has returned.`, 5); }
}
/** Rivals are matched to the dragon you bring, so switching dragons brings a new set. */
let fill = 0;
async function repopulate() { if (!STORE) timeOver(); const me = ++fill; empty = false; if (suck) { for (const r of suck.on) r.gone(); suck = null; } spawnAt = now + 1; Object.keys(bossAt).forEach((type, i) => bossAt[type] = now + 8 + Math.max(0, i - 4) * 3); for (const r of rivals) r.gone(); rivals = []; chase = intent = null; spawn(true); await nap(30); if (!P) return; for (const type of Object.keys(bossAt).slice(0, 5)) { summon(type, true); await nap(30); if (!P || me !== fill) return; } while (rivals.length < Q.rivals) { await nap(30); if (!P || me !== fill) return; if (rail) continue; spawn(false); } }

// ---------- the lobby: dragons on the start screen ----------
// Fliers go round [x, y, z] at a radius; walkers circle a spot in the meadow. They arrive one by one and leave when the game starts.
const LOBBY = [['stormgod', -34, 34, -70, 24], ['fire', 26, 1, -24, 5], ['darkgod', 24, 38, -84, 28], ['frost', 6, 1, -40, 6], ['wargod', -8, 50, -105, 40], ['voidgod', 44, 46, -92, 26], ['venomgod', -40, 40, -96, 30], ['aurora', 14, 22, -56, 17], ['venom', 38, 1, -44, 6], ['cosmic', -26, 24, -48, 14], ['solar', 40, 28, -64, 18], ['bloom', 17, 1, -56, 5], ['storm', 0, 30, -62, 30], ['magma', 32, 1, -13, 3.5], ['crystal', 44, 44, -110, 26], ['phoenix', -20, 42, -88, 20], ['tide', 48, 1, -30, 5], ['obsidian', 8, 46, -76, 34]];
let lobby = [];
async function fillLobby() {
  for (const [i, [type, x, y, z, l]] of LOBBY.slice(0, low ? 10 : 16).entries()) {
    await nap(low ? 140 : 90); if (mode !== 'title') return; if (!TYPE[type]) continue; const d = new Dragon(type, 2, { detail: .5, shadow: y < 2 }); scene.add(d.group);
    const q = { d, x, y, z, l, fly: y > 2, a: i * 2.4, v: (y > 2 ? 11 : 2.6) * (i % 2 ? 1 : -1), next: 3 + Math.random() * 9 }; lobby.push(q); lobbyMove(q, 0);
  }
}
function lobbyMove(q, dt) {
  const { d } = q, g = d.group, way = Math.sign(q.v); q.a += q.v / q.l * dt; const x = q.x + Math.cos(q.a) * q.l, z = q.z + Math.sin(q.a) * q.l, bob = Math.sin(now * .6 + q.l) * 2.5; g.position.set(x, q.fly ? q.y + bob : height(x, z), z); if (q.fly) g.position.y = Math.max(g.position.y, height(x, z) + 9);
  g.rotation.y = Math.atan2(-Math.sin(q.a) * way, Math.cos(q.a) * way); if (q.fly) d.body.rotation.z = way * .22; if (!dt) return;
  if ((q.next -= dt) < 0) { q.next = 7 + Math.random() * 10; d.play('roar', 1.4); } d.update(dt, { speed: Math.abs(q.v), turn: way * -.3, air: q.fly ? 1 : 0, climb: q.fly ? .45 + .3 * Math.cos(now * .6 + q.l) : 0 });
}
function clearLobby() { for (const q of lobby) q.d.dispose(); lobby = []; }

// ---------- the base: where your dragons live ----------
// Your other dragons rest, wander and fly here. Friendly dragons from the valley fill the empty nests. No wild dragon may enter.
const FOLK = low ? 6 : 8; let base, folk = [], folkKey = '', homeAt = 0; const inBase = (p, more = 0) => Math.hypot(p.x - BASE.x, p.z - BASE.z) < BASE.r + more;
async function settle() {
  const mine = S.dragons.filter(d => d.id !== S.active), key = S.active + ':' + mine.map(d => d.id + '.' + stageOf(d) + '.' + d.name).join(); if (key === folkKey) return; folkKey = key; for (const r of folk) r.gone(); folk = [];
  const kin = TYPES.filter(t => t.tier === 'elemental' && !mine.some(d => d.type === t.id)), list = [...mine].sort((a, b) => b.level - a.level).slice(0, FOLK); for (let i = 0; list.length < FOLK - 1 && i < kin.length; i++) list.push({ type: kin[i].id, name: `${kin[i].name} friend`, level: Math.max(1, (St.active(S)?.level || 1) - i % 3), friend: true });
  for (const [i, d] of list.entries()) { const n = base.nests[[0, 2, 3, 4, 6, 7, 1, 5][i]], r = new Beast(d, n.x, n.z, n.a); r.nest = n; r.mode = i % 5 === 3 ? 'fly' : i % 2 ? 'walk' : 'rest'; r.wait = 6 + i * 3; r.spin = i * 1.7; r.tagEl = ui.tag(r); folk.push(r); r.dragon.lod(LIGHT, false); await nap(60); if (folkKey !== key) { return; } }
}
function folkStep(dt) {
  if (!STORE && P && inBase(P.pos, 6)) for (const k in AB) if (k !== 'abGems') AB[k].at -= dt * 3;   // the God Base recharges abilities four times as fast
  if (now > homeAt) { homeAt = now + 1; if (P && dist(P, { pos: BASE }) < 230) settle(); if (P && $('base').dataset.in !== String(inBase(P.pos, 6))) { const i = inBase(P.pos, 6); $('base').dataset.in = i; $('base').querySelector('span').textContent = i ? 'Valley' : 'Base'; $('base').ariaLabel = i ? 'Go back to the valley' : 'Go to your dragon base'; if (i && !battle && !train && !bed) hint(STORE ? 'Your base. Tap one of your dragons to play as it.' : 'Welcome to your God Base. Your abilities recharge 4 times faster here.', 5); } }
  if (P && !battle && (train || inBase(P.pos, 14))) { grace = Math.max(grace, 3); huntAt = Math.max(huntAt, now + 6); }
  for (const r of folk) {
    const vis = seen(r); r.dragon.group.visible = vis; if (!vis) continue; const near = !train && !battle && r.mode !== 'fly' && dist(r, P) < P.r + r.r + 7; r.fly = r.mode === 'fly'; r.turn = 0;
    if (r.mode === 'fly') { r.spin += dt * .22; const l = 24 + r.nest.x % 5, x = BASE.x + Math.sin(r.spin) * l, z = BASE.z + Math.cos(r.spin) * l; r.vy = clamp((base.y + 25 - r.pos.y) * 1.2, -8, 8); r.face(x + Math.cos(r.spin) * 9, z - Math.sin(r.spin) * 9, dt, 3); r.move(11, dt); if ((r.wait -= dt) < -40) { r.mode = 'walk'; r.goal = r.nest; } }
    else if (near) { r.face(P.pos.x, P.pos.z, dt, 3); r.move(0, dt); if (!r.met) { r.met = true; r.dragon.play('roar', 1); fx.heal(r.head(), 8); } }
    else if (r.mode === 'rest') { r.move(0, dt); if ((r.wait -= dt) < 0) { r.mode = Math.random() < .2 ? 'fly' : 'walk'; r.wait = 0; r.met = false; } }
    else if (r.goal) { const g = Math.hypot(r.goal.x - r.pos.x, r.goal.z - r.pos.z); if (g < 1.8 || r.stuck || (r.wait -= dt) < -20) { const at = r.goal === r.nest && g < 3; r.goal = null; r.stuck = false; r.wait = at ? 25 + Math.random() * 25 : 2 + Math.random() * 4; if (at) r.mode = 'rest'; } else { r.face(r.goal.x, r.goal.z, dt, 2.4); r.move(2.4 + r.dragon.scale * 2.4, dt); } }
    else { r.move(0, dt); if ((r.wait -= dt) < 0) { const a = Math.random() * 6.28, l = 5 + Math.random() * (BASE.r - 18); r.goal = Math.random() < .35 ? r.nest : { x: BASE.x + Math.cos(a) * l, z: BASE.z + Math.sin(a) * l }; r.wait = 0; } }
    r.sync(dt); r.rests = clamp((r.rests || 0) + (r.mode === 'rest' && !near ? dt : -dt * 1.5), 0, 1); r.dragon.update(dt, { speed: Math.abs(r.v), turn: r.turn, dead: r.rests * .5, air: r.air > .1 ? r.air : 0, climb: r.climb });
  }
}
/** Take the player (and the mini dragon) somewhere at once. */
function place(x, z, yaw) { intent = goal = chase = mintent = null; lift = null; P.fly = false; P.v = P.vy = 0; getUp(); P.pos.set(x, height(x, z), z); P.yaw = view.yaw = yaw; M.pos.set(x - Math.cos(yaw) * (P.r + 3), P.pos.y, z + Math.sin(yaw) * (P.r + 3)); M.yaw = yaw; M.fly = false; wingsUi(); P.sync(0); M.sync(0); view.look.copy(P.center()); view.pos.set(x - Math.sin(yaw) * 16, P.pos.y + 7, z - Math.cos(yaw) * 16); usedYaw = now; }
function free(what) { if (mode !== 'play' || !P || P.dying || train) return false; if (battle || rail || suck || orb || titans() || skies() || megas() || P.snipe || M.snipe) { hint(battle ? `Finish or leave the fight first, then ${what}.` : `Finish your attack first, then ${what}.`, 3); return false; } return true; }
function goBase() { if (!free(inBase(P?.pos ?? BASE, 6) ? 'go back' : 'go home')) return; const out = inBase(P.pos, 6); out ? place(-8, -22, Math.PI) : place(BASE.x, BASE.z - BASE.r + 13, 0); homeAt = 0; snd.sfx('holy'); fx.heal(P.center(), 40); if (out) hint('Back in the valley.', 3); }
// Bed: your dragon curls up in its own nest at the base, the one with the gold rim, and sleeps until you move, press the button again or do anything else.
let bed = null;
function layDown() {
  if (bed) return getUp(); if (!free('go to bed')) return; const b = base.bed, a = b.rotation.y, s = clamp(P.dragon.height / 4, .8, 2.4); base.fit(s); place(b.position.x, b.position.z, a); bed = { t: 0, z: now + 1.6, s }; homeAt = 0; keys.clear(); document.body.classList.add('asleep'); $('bBed').ariaPressed = true;
  M.pos.copy(base.crib.position); M.pos.y = P.pos.y; M.v = 0; M.yaw = a; M.sync(0); view.yaw = a + Math.PI - .55; view.pitch = .5; view.pos.set(P.pos.x + Math.sin(a - .55) * 22, P.pos.y + 11, P.pos.z + Math.cos(a - .55) * 22); snd.sfx('ui'); hint(coarse ? 'Good night. Move the stick to get up.' : 'Good night. Move or press 9 to get up.', 6);
}
function getUp() { if (!bed) return; bed = null; document.body.classList.remove('asleep'); $('bBed').ariaPressed = false; if (P) { P.v = 0; P.dragon.play('roar', 1); } hint('Good morning!', 2); }
function bedStep(dt) {
  if (P) P.rest = clamp((P.rest || 0) + (bed ? dt : -dt * 2.5), 0, 1); if (!bed) return; bed.t += dt; usedYaw = now; if (battle || train || rail || P.fly || P.dying || P.dodge || intent || chase || goal || mintent || P.sky || M.sky || titans() || megas() || P.snipe || M.snipe || orb || suck || Math.hypot(P.pos.x - base.bed.position.x, P.pos.z - base.bed.position.z) > 3) return getUp();
  if (now > bed.z) { bed.z = now + 1.9; const h = P.mouth().add(V(0, P.dragon.height * .22, 0)); ui.pop(h, 'Z', ''); fx.after(.35, () => bed && ui.pop(h, 'z', 'note')); const q = M.mouth().add(V(0, M.dragon.height * .3, 0)); fx.after(.9, () => bed && ui.pop(q, 'z', 'note')); }
}
function ride(r) { if (r.data.friend) { r.dragon.play('roar', 1.1); snd.sfx('roar', 1.2); fx.heal(r.head(), 20); return hint(`${r.data.name} is happy to see you.`, 3); } S.active = r.data.id; St.save(S); arrive(St.active(S)); hint(`You are now ${r.data.name}.`, 4); }

// ---------- training ----------
// Four drills in the yard of the base. A medal raises one skill of the active dragon for good, up to TRAIN_MAX.
let train = null; const trainEnd = 1.6;
function trainMenu() { if (!free('train')) return; mode = 'settings'; keys.clear(); stick.x = stick.y = 0; snd.sfx('ui'); const done = () => { ui.close(); mode = 'play'; }; ui.training(St.active(S), { onStart: id => { done(); startDrill(id); }, onClose: done }); }
function startDrill(id) {
  const D = [...GOD_DRILLS, ...DRILLS].find(d => d.id === id); if (P.obj) become(null); place(BASE.x, BASE.z - 6, 0); fx.nova(P.center, 0xffe0a0, 0x30a090, 8); train = { D, t: -3, n: 0, tried: 0, left: D.time, things: [], next: 0, want: null, guardAt: -9, lock: 0, over: 0 }; homeAt = 0;
  if (id === 'power') for (let i = 0; i < 3; i++) addTarget();
  if (id === 'speed') { const R = Math.max(8, P.r * 1.9), pts = []; for (let i = 0; i < D.total; i++) { const a = Math.PI + i / D.total * 6.283 * 1.25, l = 52 + (i % 3) * 16, x = BASE.x + Math.sin(a) * l, z = BASE.z + Math.cos(a) * l; pts.push(V(x, Math.max(base.y, height(x, z)) + 30 + [0, 9, 4, 13][i % 4], z)); } pts.forEach((p, i) => { const m = makeRing(R); m.position.copy(p); m.lookAt(i ? pts[i - 1] : P.pos); m.R = R; m.lit(!i); scene.add(m); train.things.push(m); }); view.yaw = P.yaw = Math.PI; }
  if (id === 'health') { const m = makeTotem(); m.position.set(BASE.x, base.y + .1, BASE.z + 15); m.scale.setScalar(1.2); scene.add(m); train.things.push(m); }
  if (!STORE && id === 'range') for (let i = 0; i < 9; i++) addGem(); if (!STORE) { base.god.hot = id === 'trial' ? 2 : 1; train.combo = 0; }
  document.body.classList.add('fighting', 'training'); $('flee').hidden = false; $('flee').textContent = 'Stop training'; $('drill').hidden = false; $('drillName').textContent = D.name; hint(coarse ? D.touch : D.keys, 9); if (id === 'speed') takeOff(); snd.sfx('guard');
}
function addTarget() { const m = makeTarget(); let x, z, k = 0; do { const a = Math.random() * 6.28, l = 6 + Math.random() * (BASE.r - 19); x = BASE.x + Math.cos(a) * l; z = BASE.z + Math.sin(a) * l; } while (k++ < 40 && (Math.hypot(x - P.pos.x, z - P.pos.z) < P.r + 9 || train.things.some(q => Math.hypot(q.position.x - x, q.position.z - z) < 9))); m.position.set(x, base.y + .1, z); m.lookAt(P.pos.x, base.y + .1, P.pos.z); m.scale.setScalar(Math.max(1, Math.sqrt(P.size)) * .01); m.big = Math.max(1, Math.sqrt(P.size)); scene.add(m); train.things.push(m); }
/** A crystal that flies round the player's court. In the God Trial it leaves again if nobody shoots it. */
function addGem(lives = 0) {
  const m = new THREE.Mesh(gemGeo ??= new THREE.OctahedronGeometry(1.5).scale(1, 1.6, 1), new THREE.MeshStandardMaterial({ color: ELEMENTS[gemN % 10][2], emissive: ELEMENTS[gemN % 10][3], emissiveIntensity: 1.3, roughness: .12, flatShading: true })), E = ELEMENTS[gemN++ % 10]; m.fly = { a: lives ? view.yaw + (Math.random() - .5) * .6 : Math.random() * 6.283, l: lives ? 17 : 13 + Math.random() * 15, y: 6 + Math.random() * 11, w: (Math.random() < .5 ? -1 : 1) * (.14 + Math.random() * .3) * (lives ? .4 : 1), p: Math.random() * 6, E, until: lives ? now + lives : Infinity, t: 0, at: lives ? P.pos.clone() : V(BASE.x, base.y, BASE.z) };
  m.scale.setScalar(.01); m.position.set(0, -99, 0); m.drop = () => { m.removeFromParent(); m.material.dispose(); }; scene.add(m); train.things.push(m); return m;
}
let gemGeo, gemN = 0;
function gemsFly(T, dt) {
  for (const m of [...T.things]) { const F = m.fly; if (!F) continue; F.t += dt; F.a += F.w * dt; m.position.set(F.at.x + Math.sin(F.a) * F.l, F.at.y + F.y + Math.sin(F.t * 1.7 + F.p) * 2, F.at.z + Math.cos(F.a) * F.l); m.rotation.y += dt * 2.4; m.scale.setScalar(Math.min(1, F.t * 4, Math.max(.01, (F.until - now) * 4)) * Math.max(1, P.size ** .3)); if (now > F.until) { T.things.splice(T.things.indexOf(m), 1); m.drop(); score(T, false, m.position, 'Missed'); } }
}
/** One test of a God Base drill passed or failed: count it, keep the combo, and finish after the last one. */
function score(T, ok, p, word) {
  if (train !== T || T.over) return; T.combo = ok ? T.combo + 1 : 0; if (ok) T.n++; ui.pop(p, word || (T.combo > 2 ? `Combo ${T.combo}!` : 'Yes!'), ok ? T.combo > 4 ? 'inf' : 'crit' : 'mine'); if (ok && T.combo % 5 === 0) { fx.nova(P.center, 0xfff0b0, 0xffa020, 9); snd.sfx('win'); }
  if (T.D.id === 'range' ? T.n >= T.D.total : ++T.done >= T.D.total) T.over = now + 1;
}
function shootGem(T, at) {
  if (now < P.busy) return; const L = T.things.filter(m => m.fly && m.fly.t > .15), off = m => Math.abs(wrap(Math.atan2(m.position.x - P.pos.x, m.position.z - P.pos.z) - P.yaw)), m = at || L.filter(m => off(m) < .7).sort((a, b) => off(a) - off(b))[0]; if (!m) return L.length && hint('Turn to face a crystal.', 1.5);
  P.busy = now + .3; P.yaw = Math.atan2(m.position.x - P.pos.x, m.position.z - P.pos.z); P.dragon.play('breath', .4); const [, , a, b] = m.fly.E, p = m.position.clone(); fx.ray(P.mouth(), p, a, b, .5, .3); fx.burst(p, a, b, 1.1); snd.sfx('chest'); T.things.splice(T.things.indexOf(m), 1); m.drop(); score(T, true, p); if (T.D.id === 'range' && !T.over) addGem();
}
/** The God Trial: the golden dragon throws a meteor, a ball of starfire or a crystal, faster and faster. */
function trialStep(T) {
  if (now < T.next || T.tried >= T.D.total) return; T.done ??= 0; if (!T.bag?.length) T.bag = ['dodge', 'guard', 'gem'].sort(() => Math.random() - .5); const what = T.bag.pop(), k = T.tried++ / T.D.total; T.next = now + 2.7 - k * .9; const god = base.god; god.breath = .8;
  if (what === 'gem') { addGem(3.2); snd.sfx('ui'); hint('Shatter the crystal!', 1.4); }
  if (what === 'dodge') { hint('Dodge!', 1.2); const at = P.pos.clone(), R = P.r + 9 * Math.sqrt(P.size); fx.tell(() => at, 1, R * .55); snd.sfx('warn'); fx.meteor(at, 0xffd060, 0x8a5a10, 1.6, .45, () => { snd.sfx('boom', .6); const ok = now < (P.safe || 0) || Math.hypot(P.pos.x - at.x, P.pos.z - at.z) > R; if (!ok && train === T) { P.dragon.flash = 1; P.dragon.play('hit', .4); } score(T, ok, P.head(), ok ? '' : 'Hit'); }); }
  if (what === 'guard') { snd.sfx('warn'); fx.tell(() => P.pos, 1.1, P.r * 1.3); $('warn').textContent = 'Guard!'; fx.after(.45, () => { if (train === T && !T.over) $('warn').hidden = false; }); const from = () => god.mouth(); fx.shot(from, P.center, { a: 0xfff0b0, b: 0x40a0ff, size: 2.2, lift: 2, trail: 14, speed: Math.max(8, from().distanceTo(P.center()) / .9), delay: .35, hit: p => { $('warn').hidden = true; if (train !== T) return; const ok = now - T.guardAt < 1; snd.sfx(ok ? 'clang' : 'boom', .7); fx.burst(p, 0xfff0b0, 0x40a0ff, ok ? .8 : 1.3); if (!ok) { P.dragon.flash = 1; P.dragon.play('hit', .4); } score(T, ok, P.head(), ok ? '' : 'Hit'); } }); }
}
function trainPress(key, at) {
  const T = train; if (T.over || T.t < 0) return; if (key === 'guard') { if (now < T.lock) return; T.guardAt = now; T.lock = now + 1.15; P.guardT = now + 1; fx.shield(P.center, 0xd0f0ff, TYPE[P.data.type].look.glow, P.dragon.height * .8, 1); return snd.sfx('guard'); }
  if (!STORE && T.D.god) return shootGem(T, at);
  if (T.D.id !== 'power') return hint({ health: 'Only Guard helps here.', dodge: 'Only Dodge helps here.', speed: 'Fly through the gold ring.' }[T.D.id], 2); if (T.want || now < P.busy) return;
  const m = at || [...T.things].sort((a, b) => a.position.distanceTo(P.pos) - b.position.distanceTo(P.pos))[0]; if (m) T.want = { m, key: key === 'special' ? 'special' : 'breath' };
}
function trainStep(dt) {
  const T = train, id = T.D.id; T.t += dt; $('drillNum').textContent = T.t < 0 ? `Ready in ${Math.ceil(-T.t)}` : `${T.n} of ${T.D.total}`; $('drillBar').style.transform = `scaleX(${T.D.time ? clamp(T.left / T.D.time, 0, 1) : 1 - T.tried / T.D.total})`; for (const m of T.things) if (m.big) { const s = m.scale.x; m.scale.setScalar(s + (m.big - s) * Math.min(1, dt * 7)); } else if (m.gem) m.gem.rotation.y += dt * 1.5;
  if (T.over) { if (now > T.over) finishDrill(); return; } if (T.t < 0) return; if (T.D.time && (T.left -= dt) <= 0) { T.over = now + .6; return; }
  if (!STORE && T.D.god) { gemsFly(T, dt); if (id === 'trial') trialStep(T); }
  if (id === 'power' && T.want) {
    const { m, key } = T.want, d = Math.hypot(m.position.x - P.pos.x, m.position.z - P.pos.z), reach = P.r + 15; if (d > reach) { if (!T.want.go) { T.want.go = true; goal = m.position.clone(); } else if (!goal) T.want = null; }
    else { goal = null; if (P.face(m.position.x, m.position.z, dt, 12) < .5 && now > P.busy) { T.want = null; T.things.splice(T.things.indexOf(m), 1); addTarget(); const t = TYPE[P.data.type], L = t.look; let hit = false; const c = () => m.position.clone().add(V(0, 3.2 * m.big, 0)); P.busy = now + .62; P.dragon.play(key, .8); snd.attack(key, t);
      fx.cast(key, t.id === 'divine' ? 'ball' : t.special.kind, { m: P.mouth, b: P.center, t: c, yaw: () => P.yaw, size: P.dragon.scale }, L.glow, L.tip, () => { if (hit) return; hit = true; fx.burst(c(), 0xffd890, 0xc07a30, 1); snd.sfx('hit'); m.removeFromParent(); if (train !== T || T.over) return; T.n++; ui.pop(c(), String(T.n), 'crit'); if (T.n >= T.D.total) T.over = now + 1; }); } }
  }
  if (id === 'speed') { const m = T.things[T.n]; if (m && P.center().distanceTo(m.position) < m.R + P.r * .4) { T.n++; m.visible = false; fx.ring(m.position, 0xffe090, 0xffa030, m.R * 1.4, .5); fx.emit(m.position, 40, { c: 0xffe090, c2: 0xffa030, speed: 9, size: .8, life: .8 }); snd.sfx('chest'); if (T.n >= T.D.total) T.over = now + .8; else T.things[T.n].lit(true); } if (!P.fly && !T.over) takeOff(); }
  if (id === 'dodge' && now > T.next && T.tried < T.D.total) {
    T.tried++; T.next = now + 2.1 - T.tried * .06; const at = P.pos.clone(), R = P.r + 9 * Math.sqrt(P.size); fx.tell(() => at, 1, R * .55); snd.sfx('warn'); fx.meteor(at, 0xff9040, 0x5a3020, 1.6, .45, () => { snd.sfx('boom', .6); if (train !== T) return; const ok = now < (P.safe || 0) || Math.hypot(P.pos.x - at.x, P.pos.z - at.z) > R; if (ok) T.n++; else { P.dragon.flash = 1; P.dragon.play('hit', .4); } ui.pop(P.head(), ok ? (!STORE && now < field ? 'Blocked!' : 'Dodged!') : 'Hit', ok ? 'heal' : 'mine'); if (T.tried >= T.D.total) T.over = now + 1; });
  }
  if (id === 'health' && now > T.next && T.tried < T.D.total) {
    T.tried++; T.next = now + 2.7 + Math.random() * .9; const m = T.things[0], from = () => m.position.clone().add(V(0, 7.2, 0)); snd.sfx('warn'); fx.tell(() => P.pos, 1, P.r * 1.3); $('warn').textContent = 'Guard!'; fx.after(.35 + Math.random() * .3, () => { if (train === T && !T.over) $('warn').hidden = false; });
    fx.shot(from, P.center, { a: 0xffa080, b: 0xff3010, size: 1.2, lift: 1, trail: 9, speed: Math.max(8, from().distanceTo(P.center()) / .85), delay: .3, hit: p => { $('warn').hidden = true; if (train !== T) return; const ok = now - T.guardAt < 1; snd.sfx(ok ? 'clang' : 'boom', .7); fx.burst(p, ok ? 0xd0f0ff : 0xffa080, ok ? 0x4090ff : 0xff3010, .8); if (ok) T.n++; else { P.dragon.flash = 1; P.dragon.play('hit', .4); } ui.pop(P.head(), ok ? 'Blocked!' : 'Hit', ok ? 'heal' : 'mine'); if (T.tried >= T.D.total) T.over = now + 1; } });
  }
  if ((id === 'dodge' || id === 'health' || T.D.god) && !inBase(P.pos, -6)) { const a = Math.atan2(P.pos.x - BASE.x, P.pos.z - BASE.z); P.pos.x = BASE.x + Math.sin(a) * (BASE.r - 6); P.pos.z = BASE.z + Math.cos(a) * (BASE.r - 6); }
}
function clearDrill() { if (!STORE) base.god.hot = 0; for (const m of train.things) m.drop ? m.drop() : m.removeFromParent(); train = null; goal = null; document.body.classList.remove('fighting', 'training'); $('flee').hidden = true; $('flee').textContent = 'Leave battle'; $('drill').hidden = true; $('warn').hidden = true; $('hint').textContent = ''; }
function finishDrill() {
  const { D, n, left } = train, medal = D.id === 'speed' ? n < D.total ? 0 : 1 + [...D.marks, ...(STORE ? [] : [58])].filter(m => left >= m).length : Math.max(D.marks.filter(m => n >= m).length, !STORE && n >= D.total ? 4 : 0); clearDrill(); if (P.fly) place(BASE.x, BASE.z - 6, 0); const d = St.active(S), was = statsOf(d), ws = (D.gives || [D.id]).map(id => St.trained(S, id, medal)), w = { from: Math.min(...ws.map(q => q.from)), to: Math.min(...ws.map(q => q.to)), crystals: ws.reduce((a, q) => a + q.crystals, 0) }, up = ws.some(q => q.to > q.from), is = statsOf(d); St.save(S); ui.gems(S.crystals); mode = 'settings'; keys.clear(); stick.x = stick.y = 0; const back = () => { mode = 'play'; };
  snd.sfx(medal ? 'win' : 'lose'); if (medal) fx.heal(P.center(), 50); const show = v => v === Infinity ? '∞' : fmt(v), rows = medal ? [...(D.gives ? D.gives.map((id, i) => [`${DRILLS.find(q => q.id === id).skill} training`, `Level ${ws[i].to} of ${TRAIN_MAX}`]) : [[`${D.skill} training`, `Level ${w.to} of ${TRAIN_MAX}`]]), ...(D.id === 'power' || D.god ? [['Power', was.power === is.power ? show(is.power) : `${show(was.power)} to ${show(is.power)}`]] : []), ...(D.id === 'health' || D.id === 'trial' ? [['Health', was.hp === is.hp ? show(is.hp) : `${show(was.hp)} to ${show(is.hp)}`]] : []), ['Diamonds', '+' + fmt(w.crystals)]] : [];
  ui.result(['No medal yet', 'Bronze medal', 'Silver medal', 'Gold medal', STORE ? '' : 'God medal! Perfect!'][medal], [D.id === 'speed' ? n < D.total ? `You flew through ${n} of ${D.total} rings before the time ran out.` : `All ${D.total} rings, with ${Math.floor(left)} seconds left.` : `${n} of ${D.total} ${D.verb}.`, medal ? !up ? `${d.name} already has full ${D.skill.toLowerCase()} training.` : `${d.name} is stronger for good.` : 'Try again to earn a medal.'], rows, [['Train again', () => { back(); startDrill(D.id); }], ['Done', back, true]]);
}
function stopDrill() { clearDrill(); if (P.fly) place(BASE.x, BASE.z - 6, 0); hint('Training stopped.', 3); }

// ---------- battle ----------
function begin(r) {
  if (battle || train || rail || r.orb || mode !== 'play') return; battle = { r, act: null, next: now + 1.3, start: now, over: false }; P.f = K.fighter(P.data, !STORE); if (M) M.f = miniFighter(); if (mintent) mintent.r = r; r.f = K.fighter(r.data); if (!STORE && r.f.boss) P.f.floor = P.f.max === Infinity ? 0 : Math.ceil(P.f.max * .15); chase = null; goal = null; snd.play('battle'); r.dragon.play('roar', 1.1); snd.sfx('roar', 1.1 / Math.sqrt(r.dragon.scale)); $('foe').hidden = false; $('copy').querySelector('span').textContent = `Copy ${r.data.name}`; $('copy').ariaLabel = `Morph into ${r.data.name}`; $('flee').hidden = false; document.body.classList.add('fighting'); hint(r.f.boss ? STORE ? `The ${r.data.name} is far stronger than a wild dragon. Watch for red rings, and Guard!` : `The ${r.data.name} survives infinite damage. Watch for red rings, and keep hitting him!` : !STORE && isGod(P.data) ? 'Every move does infinite damage.' : 'Use your four attacks. Guard when the red warning appears.', 5); view.orbit = 0;
}
function endBattle() { const r = battle?.r; huntAt = now + 40; if (r) r.fly = false; battle = null; intent = null; grace = 7; if (P) P.f = null; if (M) M.f = null; mintent = null; if (r) { r.f = null; r.rage = false; r.wards = r.power = r.next = r.shove = r.dash = r.beam = r.hole = r.rays = r.bits = undefined; } $('foe').hidden = true; $('flee').hidden = true; $('warn').hidden = true; document.body.classList.remove('fighting'); snd.play('explore'); }
function flee(msg = 'You slipped away. The rival has recovered.') { if (!battle || battle.over || battle.r.orb) return; for (const b of [P, M]) if (b) { b.titan = b.mega = null; skyEnd(b); } const r = battle.r; r.goal = r.home.clone(); r.bold = false; endBattle(); hint(msg, 4); }

/** Attack buttons: run to the target if needed, then strike. */
function press(key) {
  if (train) return mode === 'play' && trainPress(key);
  if (mode !== 'play' || battle?.over) return; if (!STORE && battle?.mind && key !== 'rail') return mindHit(key); if (!STORE && key === 'rail') return fireRail(); if (rail) return hint('The railgun is still feeding.', 2); if (key === 'sky') return skyPlasma(); const mv = movesOf(P.data.type).find(m => m.key === key);
  if (who !== 'me' && M && (key !== 'guard' || isGod(P.data) || battle)) {      // the same buttons, used by the mini dragon
    if (key === 'guard' && !isGod(P.data)) { if (who === 'both' && K.ready(P.f, 'guard', now)) guard(P); else if (K.ready(M.f, 'guard', now)) { guard(M); guard(P, true); } return; }
    const r = battle?.r || chase || [...rivals].filter(q => !q.dying).sort((a, b) => dist(a, P) - dist(b, P))[0]; if (!r) return hint(!STORE && empty ? 'The dragons are gone. Call them back from Hack (J).' : 'No rivals nearby yet. Give them a moment.', 3); mintent = { key, r, mv }; if (!battle) { chase = r; intent = goal = null; } if (who === 'mini') return;
  }
  if (battle) { if (key === 'guard' && !isGod(P.data)) { if (K.ready(P.f, 'guard', now)) guard(P); return; } intent = { key, r: battle.r, mv }; goal = null; return; }
  if (key === 'guard' && !isGod(P.data)) { P.guardT = now + 1.2; fx.shield(P.center, 0xbfe8ff, TYPE[P.data.type].look.glow, P.dragon.height * .8, 1.2); snd.sfx('guard'); return; }
  const r = chase || [...rivals].filter(q => !q.dying).sort((a, b) => dist(a, P) - dist(b, P))[0]; if (!r) return hint(!STORE && empty ? 'The dragons are gone. Call them back from Hack (J).' : 'No rivals nearby yet. Give them a moment.', 3); intent = { key, r, mv }; chase = r; goal = null; if (dist(r, P) > 26) hint(`Running to ${r.data.name} for ${mv.name}.`, 3);
}
function guard(b, free) { if (!free) K.use(b.f, 'guard', now); const T = STORE ? 1.7 : K.UP.guard; b.guardT = now + T; const L = TYPE[b.data.type].look; fx.shield(b.center, STORE ? 0xd0f0ff : 0xfff0b0, STORE ? L.glow : 0xffb020, b.dragon.height * (STORE ? .78 : .95), T); if (!STORE) { fx.heal(b.center(), 30); fx.ring(b.center(), 0xfff0b0, 0xffa820, 5 * b.dragon.scale + 3, .7); } snd.sfx('guard'); }

function strike(a, d, key) {
  const t = TYPE[a.data.type], L = t.look, special = key === 'special', god = isGod(a.data); K.use(a.f, key, now); a.busy = now + (key === 'claw' ? .6 : special ? 1.25 : .85);
  a.dragon.play(key === 'claw' ? 'claw' : key === 'guard' ? 'roar' : special ? 'special' : 'breath', key === 'claw' ? .62 : special || god ? 1.5 : .95); a.v = key === 'claw' ? 5 : 0; snd.attack(key, t);
  const a1 = L.crest === 'crystal' && t.id !== 'obsidian' ? L.horn : L.glow, b1 = L.tip; if (key === 'guard') a.guardT = now + 1; if (t.special.fx === 'shield' && special) fx.after(.4, () => fx.shield(a.center, L.rim ?? L.glow, L.glow, a.dragon.height * .75, 2));
  const up = !STORE && (a === P || a === M), size = a.dragon.scale * clamp(a.size, 1, 3) * (up ? 1.9 : 1);
  fx.cast(key, (t.id === 'divine' || (!STORE && t.id === 'robogod' && key === 'breath')) && key !== 'claw' ? 'plasma' : t.special.kind, { m: a.mouth, b: a.center, t: d.center, yaw: () => a.yaw, size }, a1, b1, (part, first) => land(a, d, key, part, first));
  if (up && (key === 'breath' || special)) { fx.after(.75, () => { if (d.f && K.alive(d.f) && !a.dying && battle && !battle.over) fx.cast(key, key === 'breath' && t.id !== 'divine' && t.id !== 'robogod' ? 'ball' : t.special.kind, { m: a.mouth, b: a.center, t: d.center, yaw: () => a.yaw, size }, a1, b1, (part, first) => land(a, d, key, part * .5, first)); });   // upgraded: every attack comes twice, and its blast catches the dragons around the target
    fx.after(1, () => { if (rail || mode !== 'play') return; const c = d.center(); fx.nova(() => c, a1, b1, special ? 16 : 9); sweep(r => r !== d && r.center().distanceTo(c) < (special ? 45 : 25), d, true); }); }
}
function land(a, d, key, part, first) {
  if (!battle || battle.over || !a.f || !d.f || !K.alive(d.f) || !K.alive(a.f) || (!STORE && paused && d === P)) return; const mine = d === P, r = K.hit(a.f, d.f, key, now, { part, first, soft: mine ? K.FURY : 1 }), p = d.center().add(V(0, d.dragon.height * .3, 0));
  if (!STORE && mine && hacks.mirror && !r.missed) bounce(a, r.dmg);
  if (!battle || battle.over) return; if (r.immune) return; if (r.missed) return ui.pop(p, r.dodged ? (!STORE && now < field ? 'Blocked!' : 'Dodged!') : 'Missed', 'note'); d.dragon.flash = r.guarded ? .3 : 1; if (!r.guarded && !d.dragon.act) d.dragon.play('hit', .4); snd.sfx(r.guarded ? 'clang' : key === 'claw' ? 'hit' : 'boom', clamp(.4 + part * .6, 0, 1.1)); if (r.guarded) ui.pop(p.clone().add(V(0, .8, 0)), 'Guarded', 'note'); if (calm) fx.shake = 0;
  ui.pop(p, r.dmg === Infinity ? '∞' : fmt(r.dmg), (mine ? 'mine ' : '') + (r.dmg === Infinity ? 'inf' : r.crit || (key === 'special' && part > .4) ? 'crit' : '')); if (r.crit) ui.pop(p.clone().add(V(0, 1.1, 0)), 'Critical', 'note');
  if (r.healed > 0) { ui.pop(a.head(), '+' + fmt(r.healed), 'heal'); fx.heal(a.center()); } if (r.reflected) ui.pop(a.head(), fmt(r.reflected) + ' thorns', 'note'); if (r.status) ui.pop(d.head(), r.status, 'note'); if (r.selfStatus) ui.pop(a.head(), r.selfStatus, 'note'); after(d, r);
}
/** Mirror hack: the blow you took hurts the rival too, for at least a tenth of its health. */
function bounce(r, dmg) { const f = r.f, n = Math.ceil(Math.max(Math.min(dmg, f.max), f.max * .1)); f.hp = Math.max(0, f.hp - n); r.dragon.flash = 1; ui.pop(r.head(), fmt(n) + ' bounced', 'crit'); fx.burst(r.center(), 0xd0ffd8, 0x20ff60, .8); after(r, { ko: f.hp <= 0 }); }
function after(d, r) { if (d.f?.boss && !d.rage && d.f.hp > 0 && d.f.hp < d.f.max / 2) { d.rage = true; d.dragon.play('roar', 1.4); snd.sfx('roar', .55); fx.nova(d.center, BOSSES[d.data.type].a, BOSSES[d.data.type].b, 13); hint(`The ${d.data.name} is furious. Finish him!`, 4); } if (r.revived) { ui.pop(d.head(), 'Reborn', 'crit'); fx.nova(d.center, 0xffc040, 0xff5010, 9); fx.heal(d.center(), 40); d.dragon.play('roar', 1); snd.sfx('roar'); } if (r.ko) finish(d); }

function finish(loser) {
  const B = battle; B.over = true; B.overAt = now; $('flee').hidden = true; $('hint').textContent = ''; $('warn').hidden = true; loser.dying = now; loser.fly = false; fx.burst(loser.center(), TYPE[loser.data.type].look.glow, 0xffffff, 2); snd.sfx('boom'); snd.sfx('roar', .8); intent = null;
  if (loser === P) { setTimeout(() => snd.sfx('lose'), 700); setTimeout(() => { snd.play('explore'); ui.result(`${P.data.name} is worn out`, [`${B.r.data.name} won this one. Your dragon keeps its level and heals fully.`], [], [['Return to the meadow', () => { B.r.goal = B.r.home.clone(); endBattle(); P.dying = 0; P.pos.set(-8, height(-8, -22), -22); P.fly = false; wingsUi(); P.yaw = Math.PI; P.dragon.dead = 0; view.yaw = P.yaw; }]]); }, 1900); return; }
  const w = St.win(S, loser.data); St.save(S);
  setTimeout(() => { snd.sfx('win'); if (w.evolved) { fx.nova(P.center, TYPE[P.data.type].look.tip, 0xffffff, 12); P.body(); P.dragon.play('roar', 1.4); snd.sfx('roar', .9); } else fx.heal(P.center(), 50); ui.gems(S.crystals); const g = isGod(w.dragon); for (const r of rivals) if (r !== loser && !r.dying) { r.data.level++; r.tagEl.lastChild.textContent = r.data.level; }
    const up = (a, b) => g ? ['∞', 'as always'] : [`${fmt(a)} to ${fmt(b)}`]; const eggs = true;
    ui.result(w.evolved ? `${w.dragon.name} is now ${stageOf(w.dragon) === 1 ? 'a Guardian' : 'an Ancient'}` : isBoss(loser.data) ? `You defeated the ${loser.data.name}` : `${w.dragon.name} reached level ${w.dragon.level}`, [isBoss(loser.data) ? `${w.dragon.name} ${STORE ? 'beat a god' : 'is the only true god here'}, and is now level ${w.dragon.level}.` : w.evolved ? `Level ${w.dragon.level}. Bigger, stronger, and it shows.` : `You beat ${loser.data.name}. The other rivals grew stronger too.`], [['Health', ...up(w.before.hp, w.after.hp)], ['Power', ...up(w.before.power, w.after.power)], ['Diamonds', '+' + fmt(w.crystals), `(${S.crystals.toLocaleString('en')} in all)`]], [['Keep exploring', () => { endBattle(); if (P.stage !== stageOf(P.data)) P.body(); }], ...(eggs ? [['Look at eggs', () => { endBattle(); shop(); }, true]] : [])]); }, wideT > now || titans() || megas() ? 4600 : skies() ? 2700 : 1500);   // let the cloud be seen first
}

function battleStep(dt) {
  const { r } = battle, d = dist(P, r), gap = P.r + r.r; if (battle.over) return; for (const b of [P, r]) { const t = K.tick(b.f, now); if (t) { ui.pop(b.center(), fmt(t.dmg), b === P ? 'mine' : ''); fx.emit(b.center(), 12, { c: t.dot === 'poison' ? 0xa0ff30 : 0xff7020, c2: 0xffd060, speed: 3, size: .6, life: .6, grav: -3, r: 1 }); after(b, t); if (!battle || battle.over) return; } }
  if (!STORE && paused) return; if (!STORE && battle.mind) return mindStep(r, dt); if (r.f.boss && !still()) { godStep(r, dt); if (!battle || battle.over) return; }
  r.fly = P.fly || P.pos.y - r.pos.y > 6; r.vy = clamp((P.pos.y - r.pos.y) * 1.6, -16, 16); const lvl = Math.abs(P.pos.y - r.pos.y) < 9;
  if (d > (r.f.boss ? 420 : 62) + P.r * 2) return flee('You outran the rival. It has recovered.');
  // the rival: pick a move, close the distance, warn before heavy hits, strike
  const f = r.f, stun = still() || K.on(f, 'stun', now); let speed = 0; if (stun) { battle.act = null; if (still()) r.vy = 0; else if (Math.random() < dt * 8) fx.emit(r.head(), 3, { c: 0xfff080, speed: 2, size: .4, life: .4 }); }
  const want = battle.act ? battle.act.range + gap : gap + 5.5; if (!still()) r.face(P.pos.x, P.pos.z, dt, 5);
  if (!stun && now > r.busy) { if (d > want) speed = (6 + r.dragon.scale * 6) * (r.f.boss ? d > 40 ? 3.5 : 1.3 : 1) * (!STORE && hacks.slowmo ? .3 : 1); else if (d < gap * .9) speed = -3; if (battle.act) { if (d <= want + .5 && lvl && !battle.act.go) { battle.act.go = now + battle.act.windup; if (battle.act.key === 'special') { const w = $('warn'); w.textContent = isGod(P.data) ? 'Heavy attack coming' : 'Heavy attack: Guard!'; w.hidden = false; fx.tell(() => P.pos, battle.act.windup + .35, P.r * 1.5); snd.sfx('warn'); r.dragon.play('roar', battle.act.windup); } }
      if (battle.act.go && now >= battle.act.go) { const a = battle.act; battle.act = null; battle.next = now + a.wait + (a.key === 'special' ? 1.2 : .4); strike(r, P, a.key); setTimeout(() => $('warn').hidden = true, 600); } } else if (now > battle.next) { const c = K.think(f, P.f, now); if (r.rage || r.data.type === 'wargod') { c.wait *= .6; c.windup *= .85; } if (c.key === 'guard') { guard(r); battle.next = now + c.wait; } else if (K.ready(f, c.key, now)) battle.act = { ...c, range: movesOf(r.data.type).find(m => m.key === c.key).range }; } }
  if (stun) $('warn').hidden = true; r.move(speed, dt); push(P, r);
}
// The rival gods' own powers. Both raise a shield twice a fight and send a shockwave that throws you back. The Dark God calls
// meteors, the Thunder God calls lightning and strikes from behind, and the others take theirs from `GODS`.
function godStep(r, dt) {
  const f = r.f, q = f.hp / f.max, C = BOSSES[r.data.type], storm = r.data.type === 'stormgod'; r.power ??= now + 4; r.wards ??= 0;
  if (r.shove) { const s = r.shove, x = P.pos.x + s.x * dt, z = P.pos.z + s.z * dt; if (Math.hypot(x, z) < EDGE - 4 && (P.fly || steep(x, z) < 1.25 || height(x, z) < P.pos.y)) { P.pos.x = x; P.pos.z = z; pushOut(P.pos, P.r * .55); } s.multiplyScalar(Math.exp(-dt * 3.2)); if (s.length() < 1) r.shove = null; }
  if (r.wards < 2 && q < (r.wards ? 1 / 3 : 2 / 3)) { r.wards++; f.wardUntil = now + K.WOUND.ward; f.st = {}; fx.shield(r.center, C.a, C.shield, r.dragon.height * .95, K.WOUND.ward); r.dragon.play('roar', 1.2); snd.sfx('roar', .55); snd.sfx('guard'); hint(`The ${r.data.name} raised a shield. ${STORE ? 'Only your head gun can pierce it' : 'Your guns shoot right through it'}!`, 3.5); r.power = now + .6; r.next = 'rain'; }
  if (GODS[r.data.type]) return powerStep(r, dt);
  if (now < r.power || K.on(f, 'stun', now)) return; const kind = r.next || 'wave'; r.next = kind === 'wave' ? 'rain' : 'wave'; r.power = now + (r.rage ? 4.5 : 7);
  const live = () => battle?.r === r && !battle.over;
  if (kind === 'wave' && storm) {   // vanish in a flash of sparks and land behind the player
    const a = P.yaw + Math.PI, l = P.r + r.r + 6, x = P.pos.x + Math.sin(a) * l, z = P.pos.z + Math.cos(a) * l; if (Math.hypot(x, z) < EDGE - 8 && steep(x, z) < 1) { fx.burst(r.center(), C.a, C.shield, 2); r.pos.set(x, P.fly ? P.pos.y : height(x, z), z); pushOut(r.pos, r.r * .55); r.yaw = P.yaw; fx.burst(r.center(), C.a, C.shield, 2); snd.sfx('zap'); }
  }
  if (kind === 'wave') { fx.tell(() => r.pos, .9, 13); snd.sfx('warn'); fx.after(.9, () => { if (!live()) return; fx.nova(r.center, C.a, C.b, 20); snd.sfx('boom'); const d = V(P.pos.x - r.pos.x, 0, P.pos.z - r.pos.z), l = d.length(); if (l < 30) { r.shove = d.normalize().multiplyScalar(isGod(P.data) ? 34 : 48); godHit(r, 1.6); } }); }
  else for (let i = 0; i < (r.rage ? 8 : 5); i++) fx.after(storm ? i >> 1 : i * .45, () => { if (!live()) return; const a = Math.random() * 6.28, l = i % 2 ? 3 + Math.random() * 11 : 0, x = P.pos.x + Math.cos(a) * l, z = P.pos.z + Math.sin(a) * l, at = V(x, l || P.fly ? Math.max(0, height(x, z)) : P.pos.y, z); if (P.fly) at.y = P.pos.y; fx.tell(() => at, .9, 6); const land = () => { snd.sfx('boom', .7); if (live() && at.distanceTo(P.pos) < 6 + P.r) godHit(r, 1.1); }; if (storm) fx.after(.9, () => { fx.bolt(at, C.a, 46); fx.burst(at, C.a, C.shield, 1.4); land(); }); else fx.after(.25, () => fx.doom(at, land)); });
}
/** Which attacks each god uses, in turn (the last one also follows a shield), and the seconds between them: calm, then enraged. */
const GODS = {
  wargod: [['charge', 'beam', 'quake'], 4.8, 3.4], voidgod: [['hole', 'blink'], 6, 4.6], venomgod: [['fangs', 'pools'], 5.2, 3.8],
  frostgod: [['shards', 'cage'], 4.8, 3.6], seagod: [['waves', 'bombs'], 5, 3.8], sungod: [['rays', 'stars'], 5.6, 4.4], moongod: [['blades', 'blink'], 5.4, 4.2], earthgod: [['fangs', 'quake'], 4.8, 3.6],
  stargod: [['stars', 'hole'], 5.4, 4.2], crystalgod: [['cage', 'shards'], 4.8, 3.6], windgod: [['twisters', 'charge'], 5.8, 4.6], flamegod: [['charge', 'pools'], 5, 3.8], timegod: [['echo', 'blink', 'rays'], 5.4, 4.2],
};
GODS.chaosgod = [[...new Set(Object.values(GODS).flatMap(g => g[0]))], 5, 4.2];
/** The Chaos God turns the colours of the god whose attack he is about to use. */
function steal(r, kind) { const from = Object.keys(GODS).find(k => GODS[k][0].includes(kind)), { a, b, shield } = BOSSES[from]; Object.assign(BOSSES.chaosgod, { a, b, shield }); const m = r.dragon.halo.children[0].material; m.color.set(shield); m.emissive.set(shield); }
const LOW = ['fangs', 'pools', 'quake', 'waves'];   // these stay on the ground, so a flying player gets bombs instead
function powerStep(r, dt) {
  const type = r.data.type, [set, calmly, enraged] = GODS[type], on = () => battle?.r === r && !battle.over;
  for (const hold of [warHold, voidHold, venomHold, bitHold]) { hold(r, dt); if (!on()) return; }
  if (now < r.power || K.on(r.f, 'stun', now)) return; let kind = set.includes(r.next) || r.next === 'bombs' ? r.next : r.next === 'rain' ? set.at(-1) : set[0]; r.next = set[(set.indexOf(kind) + 1) % set.length]; r.power = now + (r.rage ? enraged : calmly);
  if (P.fly && type !== 'wargod' && LOW.includes(kind)) kind = 'bombs';
  if (type === 'chaosgod') { const any = () => { const L = set.filter(k => k !== kind && !(P.fly && LOW.includes(k))); return L[Math.random() * L.length | 0]; }; steal(r, kind); r.next = any(); if (r.rage) { const live = aliveFor(r), two = any(); fx.after(1.9, () => { if (live() && !r.rays) { steal(r, two); ATTACK[two](r, two); } }); } }   // enraged, he uses two at once
  ATTACK[kind](r, kind);
}
const aliveFor = r => { const b = battle; return () => battle === b && b?.r === r && !b.over && !still(); };
/** War: charges, a sweeping beam, and rings of fire from the ground. */
function warHold(r, dt) {
  const C = BOSSES[r.data.type];
  if (r.dash) { const D = r.dash; D.t += dt; const k = clamp(D.t / .32, 0, 1); r.pos.lerpVectors(D.from, D.to, k); if (!r.fly) r.pos.y = height(r.pos.x, r.pos.z); r.yaw = D.yaw; fx.emit(r.center(), 6, { c: 0xffd080, c2: 0xff4a08, speed: 4, size: 1.1, life: .6, r: 2 }); if (!D.hit && r.center().distanceTo(P.center()) < r.r + P.r + 1.5) { D.hit = true; snd.sfx('boom', .8); fx.burst(P.center(), C.a, C.shield, 1.2); godHit(r, 1); } if (k >= 1) { r.dash = null; pushOut(r.pos, r.r * .55); } }
  if (r.beam) {
    const B = r.beam; B.t += dt; const m = r.mouth(), want = P.center().sub(m).normalize(); B.dir.lerp(want, 1 - Math.exp(-dt * 1.7)).normalize(); r.yaw = Math.atan2(B.dir.x, B.dir.z);
    if (B.t > .3 + B.n * .45 && B.n < 4) { B.n++; const q = P.center().sub(m), l = q.dot(B.dir); if (l > 0 && l < 90 && q.addScaledVector(B.dir, -l).length() < 2.6 + P.r) godHit(r, .8); } if (B.t > 2) r.beam = null;
  }
}
function warDo(r, kind) {
  const live = aliveFor(r), C = BOSSES[r.data.type], pal = r.data.type === 'wargod' ? GOLD : [C.a, C.shield, C.a, C.b, C.shield, C.b];
  if (kind === 'charge') for (let i = 0; i < 3; i++) fx.after(i * .95, () => { if (!live()) return; const at = P.pos.clone(); fx.tell(() => at, .6, 5); if (!i) { snd.sfx('warn'); r.dragon.play('roar', .6); } fx.after(.6, () => {
    if (!live()) return; const d = V(at.x - r.pos.x, 0, at.z - r.pos.z), l = d.length() || 1, to = at.clone().addScaledVector(d, 5 / l); if (Math.hypot(to.x, to.z) > EDGE - 6 || (!r.fly && steep(to.x, to.z) > 1.25)) to.copy(at); r.dash = { t: 0, from: r.pos.clone(), to, yaw: Math.atan2(d.x, d.z) }; r.dragon.play('claw', .5); snd.sfx('roar', .8); }); });
  else if (kind === 'beam') { snd.sfx('warn'); r.dragon.play('roar', .8); fx.tell(() => r.pos, .8, r.r * 2); fx.after(.8, () => { if (!live()) return; const m = r.mouth(), d = P.center().sub(m).normalize().applyAxisAngle(V(0, 1, 0), Math.random() < .5 ? .7 : -.7); r.beam = { t: 0, n: 0, dir: d }; r.dragon.play('breath', 2); snd.sfx('sky'); fx.titanBeam(() => r.mouth(), () => d, 2, 1.7, 90, pal); }); }
  else { snd.sfx('warn'); fx.tell(() => r.pos, .8, 9); const at = r.pos.clone(); for (let w = 0; w < 3; w++) fx.after(.8 + w * .55, () => { if (!live()) return; const R = 8 + w * 8, n = 7 + w * 3; snd.sfx('boom', .8); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + w; fx.geyser(V(at.x + Math.cos(a) * R, 0, at.z + Math.sin(a) * R), C.a, C.shield); } if (Math.abs(Math.hypot(P.pos.x - at.x, P.pos.z - at.z) - R) < 4 + P.r * .5 && P.pos.y - height(P.pos.x, P.pos.z) < 7) godHit(r, 1.3); }); }
}
/** One shot from the mouth at a spot marked on the ground (or in the air, for a flying player). */
function lob(r, C, wait, size, mult, then) { const at = P.center(); fx.tell(() => at, wait + .3, 5); fx.after(wait, () => battle?.r === r && !battle.over && !still() && fx.shot(r.mouth, () => at, { a: C.a, b: C.shield, size, speed: 70, lift: 3, trail: 10, hit: p => { fx.burst(p, C.a, C.shield, 1.5); snd.sfx('boom', .6); then?.(at); if (battle?.r === r && !battle.over && at.distanceTo(P.center()) < 4.5 + P.r) godHit(r, mult); } })); }
/** The Void God: a black hole that drags the player in and then bursts, and three blinks with a shot from each side. */
function voidHold(r, dt) {
  const C = BOSSES[r.data.type], live = () => battle?.r === r && !battle.over && !still();
  if (r.hole) {
    const H = r.hole; if (H.b !== battle) { r.hole = null; return; } H.t += dt; const d = V(H.at.x - P.pos.x, 0, H.at.z - P.pos.z), l = d.length();
    if (H.t > .5 && l > 1 && l < 48 && !P.dodge) { const s = Math.min(l, (isGod(P.data) ? 9 : 11) * dt) / l, x = P.pos.x + d.x * s, z = P.pos.z + d.z * s; if (P.fly || steep(x, z) < 1.25 || height(x, z) < P.pos.y) { P.pos.x = x; P.pos.z = z; pushOut(P.pos, P.r * .55); } }
    if (H.t > 3) { r.hole = null; fx.nova(() => H.at, C.a, C.b, 13); snd.sfx('boom'); if (H.at.distanceTo(P.center()) < 9 + P.r) godHit(r, 1.7); }
  }
}
function voidDo(r, kind) {
  const C = BOSSES[r.data.type], live = aliveFor(r);
  if (kind === 'hole') { const a = Math.random() * 6.28, l = 13 + P.r, x = P.pos.x + Math.sin(a) * l, z = P.pos.z + Math.cos(a) * l, at = V(x, Math.max(P.center().y, height(x, z) + 3), z); r.hole = { t: 0, at, b: battle }; fx.maw(at, 1.7, 3, () => cam.position); fx.tell(() => at, 3, 9); snd.sfx('dark'); snd.sfx('warn'); hint('A black hole! Run, fly or dodge away from it.', 2.6); }
  else for (let i = 0; i < 3; i++) fx.after(i * 1.15, () => {
    if (!live()) return; const a = P.yaw + 2.1 * (i + 1) + Math.random(), l = P.r + r.r + 12, x = P.pos.x + Math.sin(a) * l, z = P.pos.z + Math.cos(a) * l;
    if (Math.hypot(x, z) < EDGE - 8 && steep(x, z) < 1) { fx.burst(r.center(), C.a, C.shield, 1.6); r.pos.set(x, P.fly ? P.pos.y : height(x, z), z); pushOut(r.pos, r.r * .55); r.yaw = Math.atan2(P.pos.x - x, P.pos.z - z); fx.burst(r.center(), C.a, C.shield, 1.6); snd.sfx('zap'); }
    r.dragon.play('breath', .8); lob(r, C, .55, 1.9, 1);
  });
}
/** The Venom God: pools of acid that keep burning, three lines of fangs along the ground, and venom bombs for a flying player. */
function venomHold(r, dt) {
  const live = () => battle?.r === r && !battle.over && !still(), low = () => P.pos.y - height(P.pos.x, P.pos.z) < 5;
  r.pools = (r.pools || []).filter(q => q.b === battle && now < q.until); if (now > (r.sting || 0) && low() && r.pools.some(q => Math.hypot(P.pos.x - q.x, P.pos.z - q.z) < 4.6 + P.r * .4)) { r.sting = now + .7; godHit(r, .4); if (!live()) return; }
}
function venomDo(r, kind) {
  const C = BOSSES[r.data.type], live = aliveFor(r), low = () => P.pos.y - height(P.pos.x, P.pos.z) < 5;
  if (kind === 'pools') { const B = battle; snd.sfx('warn'); r.dragon.play('roar', .8); hint(`${r.data.type === 'venomgod' ? 'Acid' : 'Burning'} pools! Get out of them, or fly.`, 2.6); for (let i = 0; i < (r.rage ? 7 : 5); i++) { const a = i * 1.257 + Math.random() * .6, l = i ? 9 + Math.random() * 5 : 0, x = P.pos.x + Math.cos(a) * l, z = P.pos.z + Math.sin(a) * l, at = V(x, Math.max(0, height(x, z)), z); fx.tell(() => at, .9, 5); fx.after(.9, () => { if (!live()) return; fx.pool(at, 5, C.a, C.shield, 6); fx.burst(at, C.a, C.shield, .7); if (!i) snd.sfx('water'); r.pools.push({ x, z, until: now + 5.6, b: B }); }); } }
  else { snd.sfx('warn'); r.dragon.play('special', 1); fx.tell(() => r.pos, .8, r.r * 2); const from = r.pos.clone(), yaw = Math.atan2(P.pos.x - from.x, P.pos.z - from.z); let hit = false; fx.tell(() => P.pos, .8, 4);
    for (let j = 1; j <= 9; j++) fx.after(.8 + j * .08, () => { if (!live()) return; if (j % 3 === 1) snd.sfx('boom', .5); for (const s of [-.42, 0, .42]) { const l = r.r + j * 4.5, x = from.x + Math.sin(yaw + s) * l, z = from.z + Math.cos(yaw + s) * l; fx.spikes(V(x, 0, z), C.a, C.b, Q.near > 14 ? 5 : 4, 'rock', 1.8); if (!hit && low() && Math.hypot(P.pos.x - x, P.pos.z - z) < 2.8 + P.r * .5) { hit = true; godHit(r, 1.4); if (!live()) return; } } }); }
}
/** Anything a god throws that travels: `v` is its velocity; it can curve (`turn`), follow the player (`home`), hug the ground, or be a wall `wide` units across. */
function bit(r, q) {
  Object.assign(q, { b: battle, t: 0 }); (r.bits ||= []).push(q); const C = BOSSES[r.data.type], g = new THREE.Group(), add = (kind, geo, ...sc) => { const m = fx.mesh(kind, geo, C.a, C.shield); m.scale.set(...sc); g.add(m); return m; }; let m, L;
  if (q.look === 'shard') { add('orb', 'shard', 3, 3, 2.2); add('orb', 'orb', .55, .55, .55); } else if (q.look === 'blade') { m = add('slash', 'slash', 3, 3, 3); m.rotation.x = Math.PI / 2; } else if (q.look === 'twister') L = [0, 1, 2].map(i => add('storm', 'cone', 2.6 + i, 11 - i * 1.6, 2.6 + i)); else L = [0, 1, 2].map(i => { const w = add('veil', 'plane', q.wide - i, 7 - i * .6, 1); w.position.set(0, 3, -i * .9); w.rotation.x = -.18 + i * .14; return w; });
  g.position.copy(q.p); const it = fx.add(g, 99, (f, dt) => {
    if (q.dead || q.t >= q.life || battle !== q.b || battle.over) { g.visible = false; it && (it.t = 99); return; } g.position.copy(q.p); if (!L || q.wide) g.rotation.y = Math.atan2(q.v.x, q.v.z); if (m) g.rotation.y = q.t * 14; if (q.look === 'shard') g.lookAt(q.p.clone().add(q.v)); const e = Math.min(1, q.t * 5, (q.life - q.t) * 4); if (L) L.forEach((w, i) => { w.material.uniforms.k.value = e; if (!q.wide) w.rotation.y = -q.t * (9 - i * 2); }); else g.scale.setScalar(Math.max(.01, e));
    if (dt && Math.random() < .5) fx.emit(q.p.clone().add(q.wide ? V(q.v.z, 0, -q.v.x).normalize().multiplyScalar((Math.random() - .5) * q.wide).add(V(0, Math.random() * 5, 0)) : V(0, L ? Math.random() * 8 : 0, 0)), 2, { c: C.a, c2: C.shield, speed: L ? 5 : 1.5, size: .7, life: .5 });
  });
}
function bitHold(r, dt) {
  if (r.rays) {
    const R = r.rays, C = R.at; R.t += dt; r.pos.copy(R.pos); r.vy = 0; R.dirs.forEach((d, i) => { const a = R.a + R.spin * R.t + i * 6.2832 / R.dirs.length; d.set(Math.sin(a), R.rise, Math.cos(a)).normalize(); });
    if (R.t > .5 && now > (R.again || 0)) for (const d of R.dirs) { const q = P.center().sub(C), l = q.dot(d); if (l > 0 && l < 48 && q.addScaledVector(d, -l).length() < 1.6 + P.r) { R.again = now + .8; godHit(r, .8); if (battle?.r !== r || battle.over) return; break; } } if (R.t > 3.4) r.rays = null;
  }
  if (!r.bits?.length) return; r.bits = r.bits.filter(q => !q.dead && q.t < q.life && q.b === battle);
  for (const q of r.bits) {
    q.t += dt; if (q.turn) q.v.applyAxisAngle(V(0, 1, 0), q.turn * dt); if (q.home) { const d = V(P.pos.x - q.p.x, 0, P.pos.z - q.p.z), s = q.v.length(); if (d.lengthSq() > 1) q.v.lerp(d.setLength(s), 1 - Math.exp(-dt * q.home)).setLength(s); }
    q.p.addScaledVector(q.v, dt); if (q.ground) q.p.y = P.fly && q.home ? P.pos.y : Math.max(0, height(q.p.x, q.p.z)); if (q.once?.hit || now < (q.again || 0) || q.t < .15) continue;
    const d = P.center().sub(q.p); let hit; if (q.wide) { const n = q.v.clone().normalize(), l = d.dot(n); hit = Math.abs(l) < 1.6 + P.r * .5 && Math.abs(d.x * n.z - d.z * n.x) < q.wide / 2 && P.pos.y - q.p.y < 6; } else if (q.ground) hit = Math.hypot(d.x, d.z) < q.rad + P.r * .6 && Math.abs(P.pos.y - q.p.y) < 10; else hit = d.length() < q.rad + P.r;
    if (hit) { if (q.once) q.once.hit = true; q.again = now + 1; if (q.look === 'shard') q.dead = true; fx.burst(P.center(), BOSSES[r.data.type].a, BOSSES[r.data.type].shield, .6); godHit(r, q.mult); if (battle?.r !== r || battle.over) return; }
  }
}
function bitDo(r, kind) {
  const C = BOSSES[r.data.type], live = aliveFor(r), toP = () => Math.atan2(P.pos.x - r.pos.x, P.pos.z - r.pos.z); snd.sfx('warn');
  if (kind === 'bombs') { r.dragon.play('breath', 2); for (let i = 0; i < 4; i++) fx.after(i * .55, () => live() && lob(r, C, .5, 1.7, .9)); }
  else if (kind === 'shards') { r.dragon.play('roar', .7); fx.tell(() => P.pos, .8, 4); for (let w = 0; w < 3; w++) fx.after(.75 + w * .65, () => { if (!live()) return; r.dragon.play('breath', .5); snd.sfx('ice'); const m = r.mouth(), d = P.center().sub(m).normalize(), once = {}; for (let i = -3; i <= 3; i++) bit(r, { look: 'shard', p: m.clone(), v: d.clone().applyAxisAngle(V(0, 1, 0), i * .24).multiplyScalar(40), life: 1.3, rad: .8, mult: .75, once }); }); }
  else if (kind === 'waves') { r.dragon.play('roar', .8); fx.tell(() => P.pos, .9, 6); hint('Great waves! Fly over them, or dodge through.', 2.6); for (let w = 0; w < 3; w++) fx.after(.9 + w * .85, () => { if (!live()) return; snd.sfx('water'); const a = toP(), o = [0, 8, -8][w], p = V(r.pos.x + Math.cos(a) * o, 0, r.pos.z - Math.sin(a) * o); bit(r, { look: 'wave', p, v: V(Math.sin(a), 0, Math.cos(a)).multiplyScalar(26), life: 2.2, wide: 20, ground: true, mult: .95, once: {} }); }); }
  else if (kind === 'blades') { r.dragon.play('special', 1); fx.tell(() => r.pos, .7, r.r * 2); fx.after(.7, () => { if (!live()) return; snd.sfx('claw'); const a = toP(), y = P.center().y; for (let i = 0; i < 7; i++) { const q = a + (i - 3) * .5; bit(r, { look: 'blade', p: V(r.pos.x, y, r.pos.z), v: V(Math.sin(q), 0, Math.cos(q)).multiplyScalar(25), turn: i === 3 ? 0 : i % 2 ? 1.15 : -1.15, life: 4, rad: 1.9, mult: .8 }); } }); }
  else if (kind === 'twisters') { r.dragon.play('roar', .9); snd.sfx('wind'); hint('Tornadoes! They follow you, so keep running.', 2.6); for (let i = 0; i < 3; i++) { const a = toP() + (i - 1) * 1.1; bit(r, { look: 'twister', p: V(r.pos.x + Math.sin(a) * 5, r.pos.y, r.pos.z + Math.cos(a) * 5), v: V(Math.sin(a), 0, Math.cos(a)).multiplyScalar(10 + i * 1.5), home: 1.3, life: 6, rad: 2.4, ground: true, mult: .7 }); } }
  else if (kind === 'rays') { r.dragon.play('roar', .8); fx.tell(() => r.pos, .8, r.r * 2.4); hint('Turning beams! Fly up, or run with them.', 2.6); fx.after(.8, () => { if (!live()) return; snd.sfx('sky'); const c = r.center(), p = P.center(), R = r.rays = { t: 0, at: c, pos: r.pos.clone(), a: toP() + 1.047, spin: (Math.random() < .5 ? -1 : 1) * .8, rise: (p.y - c.y) / Math.max(6, Math.hypot(p.x - c.x, p.z - c.z)), dirs: [V(0, 0, 1), V(0, 0, 1), V(0, 0, 1)] }; for (const d of R.dirs) fx.titanBeam(() => c, () => d, 3.4, 1.1, 48, [C.a, C.shield, C.a, C.b, C.shield, C.b]); }); }
  else if (kind === 'stars') for (let j = 0; j < 4; j++) fx.after(j * .6, () => { if (!live()) return; const a = toP(), once = {}; for (const o of [0, 11, -11]) { const x = P.pos.x + Math.cos(a) * o, z = P.pos.z - Math.sin(a) * o, at = V(x, P.fly ? P.center().y : Math.max(0, height(x, z)), z); fx.tell(() => at, .95, 5); fx.meteor(at, C.a, C.shield, 1.5, .4, () => { if (!o) snd.sfx('boom', .6); if (!once.hit && live() && at.distanceTo(P.center()) < 4.4 + P.r) { once.hit = true; godHit(r, .95); } }); } });
  else if (kind === 'cage') { const at = P.pos.clone(), mid = P.center(), R = 8 + P.r, n = 11; r.dragon.play('special', 1); fx.tell(() => at, 1.8, R); hint('A crystal trap! Get out before it shatters.', 2.6); snd.sfx('crack'); for (let i = 0; i < n; i++) { const a = i / n * 6.2832; fx.after(.15 + i * .03, () => live() && fx.spikes(V(at.x + Math.sin(a) * R, 0, at.z + Math.cos(a) * R), C.a, C.shield, 3, 'crystal', .9)); } fx.after(1.8, () => { if (!live()) return; fx.nova(() => mid, C.a, C.shield, R + 2); snd.sfx('ice'); if (mid.distanceTo(P.center()) < R + .5) godHit(r, 1.6); }); }
  else if (kind === 'echo') { r.dragon.play('roar', 1); hint('Your past is exploding! Keep moving.', 2.6); for (let i = 0; i < 9; i++) fx.after(i * .4, () => { if (!live()) return; const at = P.center(), low = P.pos.clone(); fx.tell(() => low, .85, 4); fx.after(.85, () => { if (!live()) return; fx.burst(at, C.a, C.shield, .7); fx.ring(at, C.a, C.shield, 6, .5); if (i % 2) snd.sfx('boom', .4); if (at.distanceTo(P.center()) < 2.6 + P.r) godHit(r, .7); }); }); }
}
const ATTACK = { charge: warDo, beam: warDo, quake: warDo, hole: voidDo, blink: voidDo, fangs: venomDo, pools: venomDo, bombs: bitDo, shards: bitDo, waves: bitDo, blades: bitDo, twisters: bitDo, rays: bitDo, stars: bitDo, cage: bitDo, echo: bitDo };
function godHit(r, mult) { if (!STORE && paused) return; const h = K.shoot(r.f, P.f, now, undefined, mult); if (h.missed) return ui.pop(P.head(), h.dodged ? (!STORE && now < field ? 'Blocked!' : 'Dodged!') : 'Missed', 'note'); if (h.immune) return; if (!STORE && hacks.mirror) { bounce(r, h.dmg); if (!battle || battle.over) return; } P.dragon.flash = h.guarded ? .3 : 1; if (h.guarded) ui.pop(P.head(), 'Guarded', 'note'); else if (!P.dragon.act) P.dragon.play('hit', .4); ui.pop(P.center(), fmt(Math.max(1, h.dmg)), 'mine crit'); after(P, h); }
function push(a, b) { const d = dist(a, b), m = (a.r + b.r) * .82; if (d < m && d > .01) { const k = (m - d) * .5 / d, x = (a.pos.x - b.pos.x) * k, z = (a.pos.z - b.pos.z) * k; a.pos.x += x; a.pos.z += z; b.pos.x -= x; b.pos.z -= z; } }

// ---------- exploring ----------
function playerStep(dt) {
  let mx = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft')) + stick.x, my = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown')) - stick.y; const held = !STORE && !!battle?.mind; if (held) mx = my = 0; const m = Math.min(1, Math.hypot(mx, my)), fast = keys.has('shift') && !battle, top = (9 + P.dragon.scale * 6) * (1 + .04 * (P.data.train?.speed || 0)) * Math.sqrt(P.size) * (fast ? 1.5 : 1) * (hacks.speed ? 3 : 1) * boostBy() * (P.fly ? battle ? 1.2 : 1.75 : 1); let rise = held ? 0 : keys.has(' ') - keys.has('c'), aim = null; let speed = 0; P.turn = 0;
  if (bed) { if (m > .15 || rise) getUp(); else { P.move(0, dt); return; } }
  if (P.dodge) dodgeStep(dt); if (P.sky) { skyStep(P, dt); P.move(0, dt); return; }
  const stun = P.f && K.on(P.f, 'stun', now), down = battle?.over && P.dying; if (down || stun) { P.move(0, dt); return; }
  if (rise) { aim = null; } if (m > .15) { intent = goal = null; chase = null; const a = view.yaw + Math.atan2(-mx, my); P.face(P.pos.x + Math.sin(a), P.pos.z + Math.cos(a), dt, 9); speed = top * m; if (now < P.busy) speed *= .25; }
  else if (intent || chase) { const r = intent?.r || chase, d = dist(P, r), reach = P.r + r.r + (intent ? intent.mv.range : 3.5), e = P.face(r.pos.x, r.pos.z, dt, 8), dy = Math.abs(P.pos.y - r.pos.y); if (P.fly && !battle) aim = height(r.pos.x, r.pos.z) + 2.5; if (r.dying || !rivals.includes(r)) { intent = chase = null; } else if (d > reach) speed = now < P.busy ? 0 : top * (battle ? .95 : 1); else if (dy < 9 || (battle && !P.fly)) { if (!battle) begin(r); if (intent && now > P.busy && e < .6 && K.ready(P.f, intent.key, now)) { const k = intent.key; intent = null; strike(P, r, k); } } }
  else if (goal) { const d = Math.hypot(goal.x - P.pos.x, goal.z - P.pos.z); if (goal.up !== undefined) aim = d < 7 ? goal.up : goal.up + 9; if (d < (goal.up === undefined ? 1.2 : 2.6) && goal.up !== undefined && Math.abs(P.pos.y - goal.up) > 4.5) { speed = 0; } else if (d < 1.2 || (P.stuck && d < 9)) goal = null; else { const e = P.face(goal.x, goal.z, dt, 8); speed = top * Math.min(1, d / 4) * (e > 1.2 ? .35 : 1); } }
  else if (train?.D.id === 'health') P.face(BASE.x, BASE.z + 15, dt, 5); else if (battle && !battle.over) P.face(battle.r.pos.x, battle.r.pos.z, dt, 5);
  if (P.fast > .05 && m <= .15 && (goal || intent || chase)) { const to = goal || (intent?.r || chase).pos; speed = Math.min(speed, 4 + 2 * Math.hypot(to.x - P.pos.x, to.z - P.pos.z)); }   // brake before arriving
  P.move(speed, dt); if (!P.fly && P.air > .5 && !P.onIsle && Math.hypot(P.pos.x, P.pos.z) > EDGE - 3) { P.fly = true; wingsUi(); }   // stepped off a far mountain
  if (P.fly) {
    if (train?.D.id === 'speed' && !rise && train.things[train.n]) { aim = train.things[train.n].position.y - P.dragon.height * .52; lift = null; }
    let vy = rise * (fast ? 24 : 15) * (1 + 1.6 * P.fast); if (!rise && aim !== null) vy = clamp((aim - P.pos.y) * 1.8, -22, 22); if (P.stuck && speed > 1 && height(P.pos.x + Math.sin(P.yaw) * 4, P.pos.z + Math.cos(P.yaw) * 4) > P.pos.y - 2) vy = 16 * (1 + 3 * P.fast); if (lift !== null) { if (rise || aim !== null || P.pos.y > lift - 1) lift = null; else vy = 10; } if (battle && P.pos.y > height(P.pos.x, P.pos.z) + 15) vy = Math.min(vy, -7);
    P.vy += (vy - P.vy) * Math.min(1, dt * 5); if (rise < 0 && P.pos.y < P.floor() + 1.6 + P.dragon.scale) land_(); if (now > flapAt && P.climb > .3) { flapAt = now + .75; snd.sfx('flap'); }
  }
  P.stuck = false; if (P.air > .5 && Math.random() < dt * 22) fx.emit(P.center(), 1, { c: TYPE[P.data.type].look.glow, speed: 1, size: .4, life: 1, r: 2 });
}
// Supersonic boosters: two rockets on the back, for you and your mini, on the ground and in the air. The owner's never run dry.
const BO = { k: STORE ? 2.6 : 5, fight: 2, burn: STORE ? 7 : Infinity, fill: 10 }; let boosting = false, fuel = 1, boomAt = 0;
const boostBy = () => 1 + ((battle ? BO.fight : BO.k) - 1) * (P.fast || 0);
function setBoost(on = !boosting) {
  if (on === boosting) return; if (on) { if (mode !== 'play' || !P || P.dying || train || rail) return; if (fuel < .15) return hint('The boosters are refuelling. Give them a moment.', 2); getUp(); }
  boosting = on; if (on) { P.dragon.play('roar', .7); if (now > boomAt) { boomAt = now + 1.2; snd.sfx('boost'); for (const b of [P, M]) if (b) fx.ring(b.center(), 0xffffff, 0x60b0ff, 9 * b.dragon.scale + 4, .7); } hint(STORE ? 'Supersonic boosters on!' : `Supersonic boosters on! ${coarse ? 'Tap Boost' : 'Press ='} again to stop.`, 3); }
  const q = $('boost'); q.classList.toggle('on', on); q.ariaPressed = on;
}
function boostStep(dt) {
  if (boosting) { fuel = Math.max(0, fuel - dt / BO.burn); if (P.dying || train || rail || bed) setBoost(false); else if (!fuel) { setBoost(false); hint('The boosters are empty. They refuel on their own.', 3); } } else fuel = Math.min(1, fuel + dt / BO.fill);
  $('boost').lastChild.style.transform = `scaleY(${(1 - fuel).toFixed(3)})`; P.fast = clamp((P.fast || 0) + (boosting ? dt * 2.5 : -dt * 2), 0, 1); if (M) M.fast = P.fast;
  for (const b of [P, M]) { if (!b) continue; const burn = P.fast * clamp(.3 + Math.abs(b.v) / 40, 0, 1); b.dragon.boost(Math.min(1, P.fast * 2), burn); if (P.fast > .4 && b.v > 25 && Math.random() < dt * 40) { const p = b.center(); p.x -= Math.sin(b.yaw) * b.r * 1.6; p.z -= Math.cos(b.yaw) * b.r * 1.6; fx.emit(p, 2, { c: 0xd8f0ff, c2: 0x3a80ff, speed: 2, size: .8 * b.dragon.scale + .3, life: .7, r: .5 }); } }
}
let flapAt = 0, lift = null;
function takeOff() { if (P.fly || P.dying || mode !== 'play' || (train && train.D.id !== 'speed')) return; P.fly = true; P.vy = 13; lift = P.pos.y + 11; snd.sfx('flap'); fx.ring(V(P.pos.x, P.pos.y + .3, P.pos.z), 0xd8e8d0, 0x86a090, 4 * P.dragon.scale + 1.5, .6); wingsUi(); if (!train) hint(coarse ? 'Use the arrows to climb and descend. Tap the wings to land.' : 'Space climbs, C descends, F lands. Hold Shift to go faster.', 6); }
function land_() { if (!P?.fly || train) return; if (Math.hypot(P.pos.x, P.pos.z) > EDGE - 3 && (P.floor(), !P.onIsle)) { hint('Too rough to land here. Fly back over the valley.', 3); return; } P.fly = false; wingsUi(); }
function wingsUi() { const f = !!P?.fly; document.body.classList.toggle('airborne', f); $('fly').ariaPressed = f; $('fly').querySelector('span').textContent = f ? 'Land' : 'Fly'; }

// ---------- the mini dragon ----------
// A half-size copy of the player's dragon that follows it. It shares the player's health, shield and level but has its own cooldowns, and cannot be hurt.
const MINI = .5;
function miniFighter() { const f = K.fighter(P.data, !STORE), own = P.f, share = {}; for (const k of ['hp', 'shield', 'guardUntil', 'st']) share[k] = { get: () => own[k], set: v => { own[k] = v; } }; return Object.defineProperties(f, share); }
/** Choose who the attack buttons, nukes, Titan Cannon and railgun belong to: the player's dragon, the mini dragon, or both at once. */
const NEXT = { both: 'mini', mini: 'me', me: 'both' }, uses = B => who === 'both' || (who === 'mini') === (B === M), lead = () => who === 'mini' && M ? M : P;
function control(to, quiet) {
  who = to; const b = $('mini'); b.dataset.who = to; b.querySelector('span').textContent = { both: 'Both', mini: 'Mini', me: 'Me' }[to]; b.ariaLabel = { both: 'You and your mini dragon attack together', mini: 'Only your mini dragon attacks', me: 'Only you attack' }[to]; document.body.classList.toggle('minis', to === 'mini'); if (to === 'me') mintent = null; if (to === 'mini') intent = null; if (quiet) return;
  snd.sfx('ui'); hint({ both: `You and Mini ${P.data.name} attack together.`, mini: `Only Mini ${P.data.name} attacks.`, me: `Only ${P.data.name} attacks.` }[to], 3); if (to !== 'me') M.dragon.play('roar', 1);
}
function miniStep(dt) {
  if (bed) { M.move(0, dt); M.sync(dt); M.dragon.group.position.y += P.rest * base.crib.top * base.crib.scale.x; M.dragon.update(dt, { dead: P.rest * .5 }); return; }
  if (M.stage !== P.stage) M.body(); const foe = battle && !battle.over ? battle.r : null, top = (12 + P.dragon.scale * 9) * Math.sqrt(P.size) * boostBy(), dy = P.pos.y - M.pos.y; let speed = 0; M.turn = 0;
  M.fly = P.fly || dy > 5 || now < (M.hop || 0); M.vy += (clamp((P.pos.y + (P.fly ? 1 : now < (M.hop || 0) ? 14 : 2) - M.pos.y) * 2, -24, 26) - M.vy) * Math.min(1, dt * 6);
  if (mintent && (mintent.r.dying || !rivals.includes(mintent.r))) mintent = null;
  if (M.sky) skyStep(M, dt);
  else if (rail?.by === M || P.dying || (P.f && K.on(P.f, 'stun', now))) M.v *= .8;
  else if (mintent) { const { r, key, mv } = mintent, d = dist(M, r), e = M.face(r.pos.x, r.pos.z, dt, 10); if (d > M.r + r.r + mv.range) speed = now < M.busy ? 0 : top * 1.1; else { if (!battle) begin(r); if (battle && !battle.over && now > M.busy && e < .6 && K.ready(M.f, key, now)) { mintent = null; strike(M, r, key); } } }
  else {
    const c = Math.cos(P.yaw), s = Math.sin(P.yaw), o = P.r + 2.6 + M.r, x = P.pos.x + c * o - s * o * .35, z = P.pos.z - s * o - c * o * .35, d = Math.hypot(x - M.pos.x, z - M.pos.z);
    if (d > 60 + 80 * P.fast || (Math.abs(dy) > 45)) { M.pos.set(x, Math.max(P.pos.y, height(x, z)), z); M.yaw = P.yaw; }
    else if (d > (M.going ? 1.2 : 3)) { M.going = true; if (now > M.busy) { M.face(x, z, dt, 8); speed = Math.min(top * 1.9, 2 + d * (2.4 + 5 * P.fast)); } if (M.stuck && d > 10) M.hop = now + 1.6; }
    else { M.going = false; const t = foe || null; t ? M.face(t.pos.x, t.pos.z, dt, 5) : M.face(M.pos.x + s, M.pos.z + c, dt, 3); }
  }
  M.stuck = false; M.move(speed, dt); const g = dist(M, P), m = (M.r + P.r) * .85; if (g < m && g > .01) { M.pos.x += (M.pos.x - P.pos.x) * (m - g) / g; M.pos.z += (M.pos.z - P.pos.z) * (m - g) / g; }
  if (foe) { const g = dist(M, foe), m = (M.r + foe.r) * .8; if (g < m && g > .01) { M.pos.x += (M.pos.x - foe.pos.x) * (m - g) / g; M.pos.z += (M.pos.z - foe.pos.z) * (m - g) / g; } }
  M.sync(dt); M.dragon.update(dt, { speed: Math.abs(M.v) * 1.6, turn: M.turn, battle: !!battle, guard: M.guardT > now, dead: false, air: M.air > .1 ? M.air : 0, climb: M.climb });
}

// ---------- treasure ----------
const chests = []; let chestAt = [];
function addChest(golden) {
  if (golden) { const free = world.isles.filter(g => g.userData.s > 9 && Math.hypot(g.position.x, g.position.z) + g.userData.s * .5 < SKY_EDGE - 5 && !chests.some(c => c.isle === g)), g = free[Math.floor(Math.random() * free.length)]; if (!g) return; for (let i = 0; i < 30; i++) { const a = Math.random() * 6.28, d = Math.random() * g.userData.s * .5, x = g.position.x + Math.cos(a) * d, z = g.position.z + Math.sin(a) * d, y = world.isleTop(x, z, 999); if (y === null) continue; const c = new Chest(scene, x, y - .08, z, true); c.isle = g; g.attach(c.group); chests.push(c); return; } return; }
  for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, d = 18 + Math.sqrt(Math.random()) * (EDGE - 40), x = Math.cos(a) * d, z = Math.sin(a) * d; if (height(x, z) < 1 || steep(x, z) > .4 || inBase({ x, z }, 4) || chests.some(c => Math.hypot(c.pos.x - x, c.pos.z - z) < 40)) continue; const p = V(x, 0, z); pushOut(p, 2.5); const c = new Chest(scene, p.x, height(p.x, p.z) - .06, p.z, false); c.update(0, 0); chests.push(c); return; }
}
function treasure(dt) {
  for (const c of [...chests]) {
    if (c.update(dt, now)) { c.group.removeFromParent(); chests.splice(chests.indexOf(c), 1); chestAt.push([now + 45, c.golden]); continue; }
    if (hole.value.w > 0) continue; c.group.visible = c.pos.distanceToSquared(cam.position) < 420 ** 2; if (c.at || !P || mode !== 'play' || battle || train) continue;
    if (Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z) < P.r + 2.6 && Math.abs(c.pos.y - P.pos.y) < 6) { c.at = now; const n = St.openChest(S, c.golden); St.save(S); ui.gems(S.crystals); snd.sfx('chest'); const p = c.pos.clone().add(V(0, 1.6, 0)); ui.pop(p, '+' + fmt(n), 'crit'); fx.emit(p, 90, { c: 0x90f4ff, c2: 0xffd060, speed: 9, dir: V(0, 1.1, 0), spread: .6, size: .55, life: 1.5, grav: 10, drag: .4 }); fx.light(p, 0xffd070, 120, 1.2); fx.ring(p, 0xffe090, 0xffa030, 4, .7); hint(`${c.golden ? 'Golden chest' : 'Treasure chest'}: ${fmt(n)} diamonds.`, 4); if (goal?.chest === c) goal = null; }
  }
  for (const q of [...chestAt]) if (now > q[0]) { chestAt.splice(chestAt.indexOf(q), 1); addChest(q[1]); }
}

// ---------- the minigun on your dragon's back ----------
// Hold to fire. It picks its own target, and shooting a wild dragon starts the fight.
const target = far => battle?.r || (rail ? null : [chase, ...[...rivals].sort((a, b) => dist(a, P) - dist(b, P))].find(r => r && !r.dying && r.pos.distanceTo(P.pos) < far));
function gunStep(B, dt) {
  const gun = B.gun, mine = uses(B), shown = B === lead(), down = P.dying || battle?.over || (P.f && K.on(P.f, 'stun', now)), want = mine && firing('g') && !down, near = target(52);
  const fire = want && !gun.jam; if (fire && !gun.on) { snd.sfx('spin'); gun.next = Math.max(gun.next, now + .22); } gun.on = fire;
  gun.heat = clamp(gun.heat + (fire ? dt / K.GUN.hot : -dt / K.GUN.cool), 0, 1); if (gun.heat >= 1 && !gun.jam) { gun.jam = true; snd.sfx('hot'); hint('The minigun overheated. Give it a moment.', 2.5); } if (gun.jam && gun.heat <= .02) gun.jam = false; if (gun.jam && Math.random() < dt * 20) fx.emit(B.dragon.muzzle.getWorldPosition(V()), 1, { c: 0x9aa0a0, speed: 1, size: .9, life: 1, grav: -2 });
  const m = B.dragon.muzzle.getWorldPosition(V()); if (near) gun.aim.copy(near.center()); else { const d = V(Math.sin(B.yaw), B.fly ? -.28 : -.03, Math.cos(B.yaw)); gun.aim.copy(m); for (let i = 0; i < 60; i++) { gun.aim.addScaledVector(d, 2); if (gun.aim.y < Math.max(0, height(gun.aim.x, gun.aim.z))) break; } }
  megaStep(B, dt, mine && !down); laserStep(B, dt, mine && !down); slayStep(B, dt, mine && !down); snipeStep(B, dt, mine && !down); titanStep(B, dt, mine && !down); const T = B.titan; B.dragon.aimGun(dt, T ? T.at : near || fire ? gun.aim : null, fire, gun.heat, T ? Math.min(1, T.t / TI.slug) : 0, T ? Math.max(0, 1 - Math.abs(T.t - TI.slug - .05) * 5) + (T.t > TI.beam && T.t < TI.end ? .5 : 0) : 0);
  // both guns share one rhythm: together they fire as a pair, once a second, to keep the flashing down
  if (fire && now >= gun.next && (now >= nukeAt || nukedAt === now)) {
    nukedAt = now; gun.next = nukeAt = now + 1 / K.GUN.rate; const w = near ? near.r * .3 : 1.1, to = gun.aim.clone().add(V((Math.random() - .5) * w, (Math.random() - .5) * w, (Math.random() - .5) * w)); snd.sfx('gun');
    fx.emit(B.dragon.turret.getWorldPosition(V()), 1, { c: 0xffc040, speed: 4, dir: V(Math.cos(B.yaw), 1, -Math.sin(B.yaw)), spread: .3, size: .22, life: .6, grav: 14 });   // spent brass
    fx.shell(m, to, () => { snd.sfx('nuke'); blast(to, near); wideT = now + 5.5; gunHit(near, K.GUN.mult); });
  }
  if (shown) { const b = $('gun'); b.lastChild.style.transform = `scaleY(${gun.heat.toFixed(3)})`; b.classList.toggle('on', fire); b.classList.toggle('jam', gun.jam); }
}
let nukeAt = 0, nukedAt = -1;

/** Damage from either back-mounted gun. The first hit on a wild dragon starts the fight. */
function gunHit(near, mult, pierce) {
  if (STORE && who === 'both') mult *= .6;   // two guns at once, each a little weaker
  if (!near || rail || near.dying || !rivals.includes(near) || mode !== 'play') return; if (!battle) begin(near); if (battle?.r !== near || battle.over) return;
  if (!STORE) { mult *= 2; chain(near); if (pierce === undefined) { pierce = 'gun'; ammoHit([near]); } }   // every gun carries element ammo and cuts through a god's shield
  const r = K.shoot(P.f, near.f, now, undefined, mult, pierce), inf = r.dmg === Infinity; if (r.immune) return; near.dragon.flash = Math.max(near.dragon.flash, .3); ui.pop(near.center().add(V((Math.random() - .5) * 2, near.dragon.height * .3, 0)), inf ? '∞' : fmt(Math.max(1, Math.round(r.dmg))), inf ? 'inf' : mult > 4 ? 'crit' : ''); after(near, r);
}

// ---------- gun abilities (owner only): the four buttons in the bottom left ----------
const AB = { abAll: { key: '[', cd: 9, hold: 5 }, abIce: { key: ']', cd: 14, hold: 8, reach: 260 }, abZap: { key: ';', cd: 5, reach: 220, max: low ? 7 : 12 }, abPull: { key: ',', cd: 9, hold: 2.4, reach: 140 }, abMet: { key: '.', cd: 8, reach: 240, max: low ? 6 : 10 }, abField: { key: '/', cd: 18, hold: 12 }, abWarp: { key: '\\', cd: 3, reach: 450 }, abDrone: { key: "'", cd: 22, hold: 15, reach: 120 }, abTwist: { key: 'f2', cd: 10, hold: 5 }, abQuake: { key: 'f4', cd: 8, reach: 170, hold: 2.2 }, abEyes: { key: 'f8', cd: 9, hold: 4, reach: 160 }, abHeal: { key: 'f9', cd: 12, hold: 10 }, abClone: { key: '`', cd: 25, hold: 20 }, abRoar: { key: 'f6', cd: 5, reach: 130 }, abRing: { key: 'f7', cd: 14, hold: 10 }, abGems: { key: 'f10', cd: 20, hold: 4, gift: 50000 }, pwVolcano: { cd: 12, reach: 150, hold: 5 }, pwSky: { cd: 12, reach: 260, hold: 5 }, pwRocket: { cd: 8, reach: 240, max: low ? 10 : 18 }, pwSpike: { cd: 7, reach: 120, max: low ? 8 : 14 }, pwRage: { cd: 30, hold: 12 }, pwDisco: { cd: 20, hold: 12 }, pwShrink: { cd: 25, hold: 20, reach: 200 }, pwBubble: { cd: 14, hold: 5, reach: 130 }, pwGold: { cd: 15, reach: 110, max: low ? 10 : 20, pay: 2000 }, pwSlam: { cd: 7 }, pwRain: { cd: 10, hold: 4 }, pwSaw: { cd: 14, hold: 6 }, pwConf: { cd: 14, reach: 170, max: 12 }, pwBomb: { cd: 12, reach: 200, hold: 3 }, pwFog: { cd: 12, reach: 150, hold: 7 }, pwShow: { cd: 10, hold: 6 } }; let slam = null, rainbow = null, saws = null, bomb = null, fog = null, show = null; let volcano = null, skyRay = null, rageTo = 0, party = 0, tiny = [], tinyTo = 0, bub = null; let clones = [], cloneTo = 0, ringTo = 0, ringAt = 0, gemFall = null; let twist = null, quake = null, eyes = null, healTo = 0, healAt = 0; let field = 0, dronesTo = 0; const drones = []; for (const a in AB) AB[a].at = 0; if (!STORE) for (const [e] of ELEMENTS) for (const [a, , , cd, reach] of ATTACKS) AB[elementId(e, a)] = { cd, reach, e, a, at: 0 }; let zapAt = 0;
/** A gun's trigger: its own key or button, or every gun at once during Fire All. */
const firing = k => keys.has(k) || (!STORE && now < volley && !battle?.over);
/** Every gun hit jumps to the three nearest dragons as lightning, at most once a second. */
function chain(r) {
  if (now < zapAt) return; const c = r.center(), L = rivals.filter(q => q !== r && !q.dying && !q.taken && !isBoss(q.data) && q.pos.distanceTo(r.pos) < 60).sort((a, b) => dist(a, r) - dist(b, r)).slice(0, 3); if (!L.length) return; zapAt = now + 1;
  for (const q of L) fx.ray(c.clone(), q.center(), 0xffffff, 0x40b0ff, .3, .4); sweep(q => L.includes(q), r, true);
}
function ability(id) {
  const A = AB[id]; if (mode !== 'play' || !P || P.dying || battle?.over || rail || train || battle?.mind || suck || grav || (P.f && K.on(P.f, 'stun', now))) return; if (now < A.at) return hint(`Ready in ${Math.ceil(A.at - now)} seconds.`, 1.5);
  getUp(); const near = target(A.reach || 200), L = rivals.filter(r => !r.dying && !r.taken && !r.orb && r.pos.distanceTo(P.pos) < (A.reach || 0)); if (A.reach && !near && !L.length) return hint('No dragons close enough.', 2); A.at = now + A.cd;
  if (id === 'abAll') { volley = now + A.hold; for (const b of [P, M]) if (b && uses(b)) { b.titanAt = b.snipeAt = b.megaAt = 0; b.gun.heat = 0; b.gun.jam = false; } orbAt = blAt = 0; fireBlaster(); snd.sfx('spin'); hint('Every gun is firing!', 2.5); }
  if (id === 'abIce') { frost = now + A.hold; if (battle) { battle.act = null; $('warn').hidden = true; } for (const r of L) { r.v = r.vy = 0; r.iced = true; if (dist(r, P) < 130 && seen(r)) { fx.shield(r.center, 0xe8fbff, 0x60c8ff, r.dragon.height * .8, A.hold); fx.emit(r.center(), 14, { c: 0xffffff, c2: 0x80d8ff, speed: 3, size: .6, life: 1.2, grav: 2, r: r.r }); } } fx.nova(P.center, 0xf0fcff, 0x50b8ff, 30); snd.sfx('holy'); hint('The whole valley is frozen for 8 seconds.', 3); }
  if (id === 'abZap') {
    const Z = L.sort((a, b) => (b === battle?.r) - (a === battle?.r) || dist(a, P) - dist(b, P)).slice(0, A.max); let from = P.center(); snd.sfx('boom'); snd.sfx('railcharge'); P.dragon.play('roar', .9);
    for (const [i, r] of Z.entries()) { const c = r.center(); fx.ray(from.clone(), c.clone(), 0xffffff, 0x50a0ff, .45, .7); if (i < (calm ? 1 : 5)) fx.bolt(c, 0x60b0ff); from = c; }   // all in one go: a single flash
    const foe = battle?.r || Z.find(r => isBoss(r.data)) || Z[0]; for (let i = 0; i < (isBoss(foe.data) ? 4 : 1); i++) fx.after(i * .35, () => gunHit(foe, Infinity, true)); sweep(r => r !== foe && !isBoss(r.data) && Z.includes(r), foe, true);
  }
  ability2(id, A, near, L); ability3(id, A, near); ability4(id, A); ability5(id, A, near, L); ability6(id, A, near, L); if (A.e) elementPower(ELEMENTS.find(q => q[0] === A.e), A, near, L);
  if (id === 'abPull') { const at = near ? near.center() : P.center(); at.y = Math.max(0, height(at.x, at.z)) + 9; grav = { t: 0, n: 0, at, foe: near, on: rivals.filter(r => !r.dying && !r.taken && !r.orb && r.pos.distanceTo(at) < A.reach).map(r => ({ r, from: r.pos.clone(), fly: r.fly })) }; fx.maw(at, 5, A.hold + .3, () => cam.position); snd.sfx('suck'); hint(`The gravity bomb caught ${grav.on.length} ${grav.on.length === 1 ? 'dragon' : 'dragons'}.`, 3); }
}
/** Meteors, Shield, Warp and Drones. Returns nothing; `L` is every dragon in reach. */
function ability2(id, A, near, L) {
  if (id === 'abMet') {
    const Z = L.sort((a, b) => (b === battle?.r) - (a === battle?.r) || dist(a, P) - dist(b, P)).slice(0, A.max); snd.sfx('railcharge'); hint(`${Z.length} ${Z.length === 1 ? 'meteor is' : 'meteors are'} falling.`, 2.5); if (!Z.length) return;
    for (const [i, r] of Z.entries()) fx.meteor(r.center(), 0xffc060, 0xff5010, 1.6 + r.dragon.height * .14, i * .12);
    fx.after(.75 + Z.length * .06, () => { if (mode !== 'play') return; snd.sfx('nuke'); if (!calm) fx.shake = Math.max(fx.shake, .5); const foe = battle?.r || Z.find(r => isBoss(r.data)) || Z[0]; for (let i = 0; i < (isBoss(foe.data) ? 5 : 1); i++) fx.after(i * .35, () => gunHit(foe, Infinity, true)); sweep(r => !isBoss(r.data) && Z.includes(r), foe, true); });
  }
  if (id === 'abField') { field = now + A.hold; for (const b of [P, M]) if (b) { fx.shield(b.center, 0xfff4c8, 0xffb020, b.dragon.height * 1.05, A.hold); fx.ring(b.center(), 0xfff0b0, 0xffa820, 5 * b.dragon.scale * b.size + 3, .7); } snd.sfx('guard'); snd.sfx('holy'); hint(`Nothing can hurt you for ${A.hold} seconds.`, 3); }
  if (id === 'abWarp') {
    const r = battle?.r || [...L].filter(r => dist(r, P) > 30).sort((a, b) => dist(a, P) - dist(b, P))[0] || near; let a = battle ? r.yaw + Math.PI : Math.atan2(P.pos.x - r.pos.x, P.pos.z - r.pos.z), x, z, n = 0; const l = P.r + r.r + 10, from = P.center(), up = P.fly || r.pos.y - height(r.pos.x, r.pos.z) > 6; do { x = r.pos.x + Math.sin(a) * l; z = r.pos.z + Math.cos(a) * l; a += .5; } while (!clearSpot(x, z) && n++ < 13);
    fx.burst(from, 0xe0ffff, 0x30d0ff, 2); P.pos.set(x, up ? Math.max(r.pos.y, height(x, z) + 2) : height(x, z), z); P.fly = up; P.v = P.vy = 0; if (!up) pushOut(P.pos, P.r * .55); P.yaw = view.yaw = Math.atan2(r.pos.x - x, r.pos.z - z); M.pos.set(x - Math.cos(P.yaw) * (P.r + 3), P.pos.y, z + Math.sin(P.yaw) * (P.r + 3)); intent = goal = mintent = null; lift = null; wingsUi(); P.sync(0); M.sync(0); view.look.copy(P.center()); fx.ray(from, P.center(), 0xffffff, 0x30d0ff, .4, .5); fx.nova(P.center, 0xe0ffff, 0x30b0ff, 18); snd.sfx('zap'); P.dragon.play('claw', .6);
    const c = P.pos.clone(); fx.after(.2, () => { gunHit(r, Infinity, true); sweep(q => q !== r && !isBoss(q.data) && q.pos.distanceTo(c) < 35, r, true); });
  }
  if (id === 'abDrone') { dronesTo = now + A.hold; if (!drones.length) for (let i = 0; i < 4; i++) { const g = makeDrone(); scene.add(g); drones.push({ g, next: 0, kick: 0 }); } for (const [i, d] of drones.entries()) { d.g.visible = true; d.g.position.copy(P.center()); d.next = now + .8 + i * .3; } snd.sfx('spin'); hint(`Four drones are guarding you for ${A.hold} seconds.`, 3); }
}
/** Tornado, Quake, Laser Eyes and Heal. */
function ability3(id, A, near) {
  if (id === 'abTwist') { twist = { t: 0, n: 0, on: [-.5, 0, .5].map(a => ({ p: V(P.pos.x + Math.sin(P.yaw + a) * (P.r + 6), 0, P.pos.z + Math.cos(P.yaw + a) * (P.r + 6)), a: P.yaw + a })) }; for (const w of twist.on) fx.vortex(() => w.p, 0x7aa2b8, 0x2e5068, A.hold, false, 3.2); snd.sfx('suck'); P.dragon.play('special', 1.2); hint('Three tornadoes are hunting dragons.', 3); }
  if (id === 'abQuake') { quake = { t: 0, n: 0, at: P.pos.clone(), foe: false }; P.dragon.play('claw', .7); const g = quake.at.clone(); g.y = Math.max(0, height(g.x, g.z)) + .4; fx.ring(g, 0xffe0a0, 0xc06020, 30, 1); snd.sfx('boom'); if (!calm) fx.shake = Math.max(fx.shake, .6); hint('Earthquake!', 2); }
  if (id === 'abEyes') { eyes = { t: 0, n: 0, r: near, dir: V(Math.sin(P.yaw), 0, Math.cos(P.yaw)) }; snd.sfx('sky'); for (const s of [-1, 1]) fx.titanBeam(() => eyeAt(s), () => eyes?.dir || V(0, 0, 1), A.hold, .5 * Math.sqrt(P.size), 220, [0xffffff, 0xff2030, 0xff6040, 0xc00010, 0xff4050, 0xa00010]); hint('Laser Eyes!', 2); }
  if (id === 'abHeal') { healTo = now + A.hold; healAt = 0; for (const b of [P, M]) if (b) { fx.heal(b.center(), 60); fx.nova(b.center, 0xe0ffd0, 0x40e070, 6 * b.size * b.dragon.scale + 4); } snd.sfx('holy'); hint(`Full health, and healing for ${A.hold} seconds.`, 3); }
}
/** Clones, Sonic Roar, Fire Ring and Diamond Rain. */
function ability4(id, A) {
  if (id === 'abClone') { dropClones(); cloneTo = now + A.hold; const n = low ? 2 : 3; for (let i = 0; i < n; i++) { const a = P.yaw + [-.75, .75, -1.5][i], l = P.r * 2 + 9, c = new Beast(P.data, P.pos.x + Math.sin(a) * l, P.pos.z + Math.cos(a) * l, P.yaw, false, P.size); c.tagEl && (c.tagEl.hidden = true); c.pos.y = Math.max(c.pos.y, P.pos.y); c.slot = i; c.next = now + .6 + i * .4; clones.push(c); c.sync(0); fx.burst(c.center(), 0xe0f4ff, 0x50a0ff, 1.2); c.dragon.play('roar', 1); } snd.sfx('holy'); snd.sfx('roar', .8); hint(`${n} clones will fight for you for ${A.hold} seconds.`, 3); }
  if (id === 'abRoar') {
    P.dragon.play('roar', 1.1); snd.sfx('roar', .5); snd.sfx('boom'); const at = P.pos.clone(), yaw = battle ? Math.atan2(battle.r.pos.x - at.x, battle.r.pos.z - at.z) : P.yaw; P.yaw = yaw; if (!calm) fx.shake = Math.max(fx.shake, .5);
    const m = P.mouth(), to = m.clone().add(V(Math.sin(yaw) * A.reach * .7, 0, Math.cos(yaw) * A.reach * .7)); for (let i = 0; i < 3; i++) fx.after(.15 + i * .22, () => fx.wave(() => m, () => to, 0x4a90b0, 0x143c5c, 9 + i * 5, 14 + i * 12));
    const hit = r => { const x = r.pos.x - at.x, z = r.pos.z - at.z, l = Math.hypot(x, z); return l < A.reach && (l < 14 || Math.abs(wrap(Math.atan2(x, z) - yaw)) < .9); }; for (let i = 0; i < 4; i++) fx.after(.4 + i * .35, () => { if (mode === 'play') reap(hit); });
  }
  if (id === 'abRing') { ringTo = now + A.hold; ringAt = 0; const g = P.pos.clone(); g.y += .4; fx.ring(g, 0xffd080, 0xff5010, P.r + 18, .8); snd.sfx('boom'); hint(`A ring of fire burns around you for ${A.hold} seconds.`, 3); }
  if (id === 'abGems') { S.crystals += A.gift; St.save(S); ui.gems(S.crystals); snd.sfx('win'); if (!gemFall) { const geo = new THREE.OctahedronGeometry(.55, 0).scale(1, 1.25, 1), mat = new THREE.MeshStandardMaterial({ color: 0x9ff6ff, emissive: 0x18a8c8, emissiveIntensity: .7, metalness: .2, roughness: .08, flatShading: true }); gemFall = { end: 0, on: Array.from({ length: low ? 40 : 80 }, () => { const m = new THREE.Mesh(geo, mat); scene.add(m); return m; }) }; } gemFall.end = now + A.hold; for (const m of gemFall.on) { m.position.set(P.pos.x + (Math.random() - .5) * 44, P.pos.y + 12 + Math.random() * 46, P.pos.z + (Math.random() - .5) * 44); m.fall = 13 + Math.random() * 7; m.turn = 2 + Math.random() * 4; m.visible = true; } hint(`It is raining diamonds: ${fmt(A.gift)} for you.`, 4); }
}
/** The eight that live in the Powers menu. */
function ability5(id, A, near, L) {
  const foeOf = Z => battle?.r || Z.find(r => isBoss(r.data)) || Z[0], close = (a, b) => (b === battle?.r) - (a === battle?.r) || dist(a, P) - dist(b, P), kill = (Z, late, times = 5) => fx.after(late, () => { if (mode !== 'play') return; const Y = Z.filter(r => !r.dying && rivals.includes(r)), foe = foeOf(Y); if (!foe) return; for (let i = 0; i < (isBoss(foe.data) ? times : 1); i++) fx.after(i * .35, () => gunHit(foe, Infinity, true)); sweep(r => r !== foe && !isBoss(r.data) && Y.includes(r), foe, true); });
  if (id === 'pwVolcano') { const by = c => rivals.filter(r => !r.dying && !r.taken && dist(r, c) < 28).length, q = (battle?.r || [...L].sort((a, b) => by(b) - by(a))[0] || near).pos.clone(); volcano = { t: 0, n: 0, at: q }; fx.spikes(q.clone(), 0xff6020, 0x3a221a, low ? 12 : 22, 'rock', 9); snd.sfx('nuke'); if (!calm) fx.shake = Math.max(fx.shake, .5); hint('A volcano is erupting!', 3); }
  if (id === 'pwSky') { skyRay = { t: 0, n: 0, ray: 0, r: near, at: near.pos.clone() }; const top = () => skyRay ? V(skyRay.at.x, skyRay.at.y + 150, skyRay.at.z) : V(0, -999, 0); fx.titanBeam(top, () => V(0, -1, .001), A.hold, 3.2, 152, [0xffffff, 0xffc040, 0xffe080, 0xff8010, 0xffd060, 0xff7020]); snd.sfx('sky'); hint('A laser from space is hunting dragons.', 3); }
  if (id === 'pwRocket') { const Z = [...L].sort(close).slice(0, A.max); if (!Z.length) return; for (let i = 0; i < Math.max(Z.length, 8); i++) { const r = Z[i % Z.length]; fx.after(i * .06, () => fx.shot(() => P.center().add(V(0, P.dragon.height * .5, 0)), () => r.center(), { a: 0xffe0a0, b: 0xff5020, size: .95, speed: 48, lift: 14 + (i % 4) * 5, trail: 14, hit: p => fx.burst(p, 0xffd080, 0xff4010, 1.6) })); } snd.sfx('spin'); kill(Z, 1.5); hint(`Rockets away: ${Z.length} ${Z.length === 1 ? 'target' : 'targets'}.`, 2.5); }
  if (id === 'pwSpike') { const Z = [...L].sort(close).slice(0, A.max); if (!Z.length) return; for (const [i, r] of Z.entries()) fx.after(i * .04, () => fx.spikes(r.pos.clone(), 0x70f0ff, 0x4060ff, low ? 8 : 12, 'crystal', 3.5 + r.r * .6)); const g = P.pos.clone(); g.y += .4; fx.ring(g, 0xd0ffff, 0x4080ff, 30, .8); snd.sfx('guard'); snd.sfx('boom'); kill(Z, .35); }
  if (id === 'pwRage') { rageTo = now + A.hold; P.dragon.play('roar', 1.2); snd.sfx('roar', .7); fx.nova(P.center, 0xffd0a0, 0xff2010, 14); hint(`Rage! Nothing needs to recharge for ${A.hold} seconds.`, 4); }
  if (id === 'pwDisco') { party = now + A.hold; if (battle) { battle.act = null; $('warn').hidden = true; } snd.sfx('win'); hint('Disco time! Every dragon has to dance.', 3); }
  if (id === 'pwShrink') { growBack(); tinyTo = now + A.hold; for (const r of L) { r.dragon.group.scale.setScalar(.3); const f = battle?.r === r ? r.f : null; tiny.push({ r, f }); if (f) f.power *= .15; if (dist(r, P) < 120) fx.burst(r.center(), 0xe0c0ff, 0x9040ff, .5); } snd.sfx('implode'); hint(`You shrank ${L.length} ${L.length === 1 ? 'dragon' : 'dragons'}. Tiny dragons hit softly.`, 3); }
  if (id === 'pwBubble') { bub = { t: 0, on: L.map(r => ({ r, y: r.pos.y, x: r.pos.x, z: r.pos.z, fly: r.fly, k: Math.random() * 6 })) }; for (const r of [...L].sort(close).slice(0, low ? 10 : 18)) fx.shield(r.center, 0x8a80a0, 0x2c5670, r.dragon.height * .85, A.hold); if (battle) { battle.act = null; $('warn').hidden = true; } snd.sfx('flap'); hint(`${L.length} ${L.length === 1 ? 'dragon is' : 'dragons are'} floating away in bubbles.`, 3); }
}
function growBack() { for (const { r, f } of tiny) { if (rivals.includes(r) && !r.taken) r.dragon.group.scale.setScalar(1); if (f && r.f === f) f.power /= .15; } tiny = []; }
function menuPowerStep(dt) {
  if (tiny.length) { if (now > tinyTo) growBack(); else for (const T of tiny) if (!T.f && battle?.r === T.r && T.r.f) { T.f = T.r.f; T.f.power *= .15; } }
  if (P.dying || rail) { volcano = skyRay = bub = null; rageTo = 0; return; }
  if (volcano) { const T = volcano; T.t += dt; if (T.t > T.n * .5) { const a = T.n * 2.4, l = T.n ? 6 + T.n * 2.2 : 0, p = V(T.at.x + Math.sin(a) * l, 0, T.at.z + Math.cos(a) * l); p.y = height(p.x, p.z); fx.geyser(p, 0xffb040, 0xff3008); fx.emit(V(T.at.x, T.at.y + 5, T.at.z), low ? 40 : 90, { c: 0xffd060, c2: 0xff2804, speed: 30, dir: V(0, 1.5, 0), spread: .45, size: 2.2, life: 1.8, grav: 20, drag: .2, r: 2 }); if (T.n % 2 === 0) fx.burst(p.clone().setY(p.y + 3), 0xffa030, 0xff2004, 2.2); if (T.n++ % 3 === 0) snd.sfx('boom'); reap(r => Math.hypot(r.pos.x - T.at.x, r.pos.z - T.at.z) < 30 + r.r); } if (T.t > AB.pwVolcano.hold) volcano = null; }
  if (skyRay) {
    const T = skyRay; T.t += dt; if (!T.r || T.r.dying || !rivals.includes(T.r)) T.r = target(AB.pwSky.reach); if (T.r) { const d = V(T.r.pos.x - T.at.x, 0, T.r.pos.z - T.at.z), l = d.length(), m = Math.min(l, 55 * dt); if (l > .1) T.at.addScaledVector(d, m / l); T.at.y = Math.max(0, height(T.at.x, T.at.z)); }
    if (T.t > T.ray) { T.ray = T.t + .09; const up = T.at.clone(); up.y += 160; fx.ray(up, T.at.clone(), 0xffe0a0, 0xff8a18, 1.6, .3); }
    fx.emit(T.at.clone(), low ? 6 : 14, { c: 0xfff0c0, c2: 0xff7010, speed: 16, dir: V(0, .8, 0), spread: .9, size: 1.4, life: .6, grav: 12, r: 2 }); if (T.t > .3 + T.n * .4) { T.n++; reap(r => Math.hypot(r.pos.x - T.at.x, r.pos.z - T.at.z) < 8 + r.r); } if (T.t > AB.pwSky.hold) skyRay = null;
  }
  if (now < rageTo) { for (const b of [P, M]) if (b) { b.titanAt = b.skyAt = b.snipeAt = b.megaAt = 0; b.gun.heat = 0; b.gun.jam = false; if (b.f) for (const k in b.f.cd) b.f.cd[k] = 0; } orbAt = blAt = 0; for (const a in AB) if (!['pwRage', 'abGems', 'abClone'].includes(a)) AB[a].at = Math.min(AB[a].at, now + .8); fx.emit(P.center(), low ? 2 : 4, { c: 0xffc060, c2: 0xff1808, speed: 3, dir: V(0, 1, 0), spread: .4, size: 1.1, life: .7, grav: -5, r: P.r }); }
  if (now < party && Math.random() < dt * 12) { const h = [0xff50a0, 0x50d0ff, 0xffe040, 0x70ff80, 0xb070ff][Math.random() * 5 | 0], a = Math.random() * 6.283, l = 6 + Math.random() * 40; fx.emit(V(P.pos.x + Math.sin(a) * l, P.pos.y + 14, P.pos.z + Math.cos(a) * l), 10, { c: h, c2: 0xffffff, speed: 3, size: .6, life: 2, grav: 3 }); }   // confetti, not flashing lights
  if (bub) {
    const T = bub, H = AB.pwBubble.hold; T.t += dt; const e = clamp(T.t / H, 0, 1); for (const o of T.on) { const r = o.r; if (r.dying || !rivals.includes(r)) continue; r.fly = true; r.v = r.vy = 0; r.pos.set(o.x + Math.sin(now * 1.3 + o.k) * 1.5 * e, o.y + e * 17 + Math.sin(now * 2 + o.k) * .5, o.z + Math.cos(now * 1.1 + o.k) * 1.5 * e); }
    if (T.t > H) { bub = null; const on = T.on.filter(o => !o.r.dying && rivals.includes(o.r)); for (const o of on) { o.r.fly = o.fly; if (dist(o.r, P) < 120) fx.emit(o.r.center(), 16, { c: 0xffffff, c2: 0x80d0ff, speed: 9, size: .5, life: .6 }); } snd.sfx('zap'); reap(r => on.some(o => o.r === r)); const foe = battle?.r; if (foe && on.some(o => o.r === foe) && isBoss(foe.data)) for (let i = 1; i < 5; i++) fx.after(i * .35, () => gunHit(foe, Infinity, true)); }
  }
}
/** The second eight of the Powers menu. */
function ability6(id, A, near, L) {
  const close = (a, b) => (b === battle?.r) - (a === battle?.r) || dist(a, P) - dist(b, P);
  if (id === 'pwGold') {
    const Z = [...L].sort(close).slice(0, A.max), plain = Z.filter(r => !isBoss(r.data)).length; for (const r of Z) fx.shield(r.center, 0xffc030, 0xc87808, r.dragon.height * .62, 1.1); fx.ring(P.center(), 0xfff0a0, 0xffb010, 34, .8); snd.sfx('holy');
    fx.after(1, () => { if (mode !== 'play') return; for (const r of Z) if (!r.dying) fx.emit(r.center(), low ? 14 : 30, { c: 0xfff0a0, c2: 0xffa808, speed: 9, dir: V(0, 1, 0), spread: .8, size: .7, life: 1.3, grav: 14 }); S.crystals += plain * A.pay; reap(r => Z.includes(r)); St.save(S); ui.gems(S.crystals); snd.sfx('win'); if (plain) hint(`${plain} ${plain === 1 ? 'dragon' : 'dragons'} turned to gold: ${fmt(plain * A.pay)} diamonds.`, 4); });
  }
  if (id === 'pwSlam') { slam = { t: 0, y: P.pos.y, fly: P.fly, hit: false }; P.fly = true; lift = null; P.dragon.play('roar', .7); snd.sfx('flap'); if (!P.sky) fx.ring(V(P.pos.x, P.pos.y + .3, P.pos.z), 0xffe0b0, 0xd06020, 8, .5); }
  if (id === 'pwRain') { rainbow = { t: 0, n: 0, ray: 0, yaw: battle ? Math.atan2(battle.r.pos.x - P.pos.x, battle.r.pos.z - P.pos.z) : near ? Math.atan2(near.pos.x - P.pos.x, near.pos.z - P.pos.z) : P.yaw }; P.yaw = rainbow.yaw; P.dragon.play('special', A.hold); snd.sfx('sky'); }
  if (id === 'pwSaw') { if (!saws) { const metal = new THREE.MeshStandardMaterial({ color: 0xd8e0e8, metalness: .85, roughness: .2, flatShading: true }), gold = new THREE.MeshStandardMaterial({ color: 0xffb030, emissive: 0xff7010, emissiveIntensity: .5, metalness: .6, roughness: .3 }), disc = new THREE.CylinderGeometry(1, 1, .14, 24), hub = new THREE.CylinderGeometry(.42, .42, .26, 16), tooth = new THREE.ConeGeometry(.3, .75, 4); saws = { t: 0, n: 0, on: Array.from({ length: 6 }, () => { const g = new THREE.Group(); g.add(new THREE.Mesh(disc, metal), new THREE.Mesh(hub, gold)); for (let i = 0; i < 10; i++) { const a = i * .6283, m = new THREE.Mesh(tooth, metal); m.position.set(Math.cos(a) * 1.18, 0, Math.sin(a) * 1.18); m.rotation.set(0, -a, -1.571 - .4); g.add(m); } scene.add(g); return g; }) }; } saws.t = saws.n = 0; saws.live = true; for (const g of saws.on) g.visible = true; snd.sfx('spin'); hint('Six saw blades are spinning around you.', 3); }
  if (id === 'pwConf') {
    const Z = L.filter(r => !isBoss(r.data)).sort((a, b) => dist(a, P) - dist(b, P)).slice(0, A.max), gods = L.filter(r => isBoss(r.data)); if (battle) { battle.act = null; $('warn').hidden = true; } snd.sfx('zap'); hint(Z.length ? `${Z.length} ${Z.length === 1 ? 'dragon is' : 'dragons are'} confused and attacking each other!` : 'The gods are too proud to be confused by nobody.', 3.5);
    for (let k = 0; k < 3; k++) fx.after(.3 + k * .9, () => { if (mode !== 'play') return; const Y = Z.filter(r => !r.dying && !r.taken && rivals.includes(r)), foes = [...Y, ...gods.filter(r => !r.dying && rivals.includes(r))]; if (foes.length < 2) return; const down = new Set(); for (const [i, r] of Y.entries()) { const q = foes[(i + 1 + k) % foes.length]; if (q === r) continue; r.yaw = Math.atan2(q.pos.x - r.pos.x, q.pos.z - r.pos.z); r.dragon.play('breath', .8); if (dist(r, P) < 130) fx.beam(r.mouth, () => q.center(), { a: 0xffffff, b: TYPE[r.data.type].look.glow, w: .3, dur: .5 }); if (i % 2 === k % 2 || k === 2 || isBoss(q.data)) down.add(q); } fx.after(.45, () => reap(r => down.has(r))); });
  }
  if (id === 'pwBomb') { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: 0x1c1f24, metalness: .7, roughness: .3 })), l = new THREE.Mesh(new THREE.TorusGeometry(1.02, .1, 8, 32), new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff2010, emissiveIntensity: 1.6 })); g.add(m, l); g.scale.setScalar(1.5); scene.add(g); bomb = { t: 0, n: 0, r: near, g, at: near.head() }; snd.sfx('railcharge'); hint(`A mega bomb is stuck to ${isBoss(near.data) ? 'the ' : ''}${near.data.name}!`, 3); }
  if (id === 'pwFog') { fog = { t: 0, n: 0, r: near, at: near.pos.clone() }; snd.sfx('suck'); hint('A poison cloud is following your enemies.', 3); }
  if (id === 'pwShow') { show = { t: 0, n: 0 }; snd.sfx('win'); hint('Fireworks, just for you!', 3); }
}
function bombOff() { if (!bomb) return; scene.remove(bomb.g); bomb.g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); bomb = null; }
function morePowerStep(dt) {
  if (P.dying || rail) { if (slam && !slam.fly) P.fly = false; slam = rainbow = fog = show = null; bombOff(); if (saws?.live) saws.t = 99; }
  if (slam) {
    const T = slam, g = Math.max(0, height(P.pos.x, P.pos.z)); T.t += dt; P.vy = 0; P.fly = true; P.safe = Math.max(P.safe || 0, now + .15); if (P.f) P.f.dodgeUntil = Math.max(P.f.dodgeUntil || 0, now + .15); const up = clamp(T.t / .55, 0, 1), dn = clamp((T.t - .7) / .22, 0, 1), top = Math.max(T.y, g) + 24; P.pos.y = dn ? top + (g - top) * dn * dn : T.y + (top - T.y) * (1 - (1 - up) ** 2);
    if (dn >= 1) { slam = null; P.pos.y = g; P.fly = false; wingsUi(); const c = P.pos.clone(); c.y += .4; fx.ring(c, 0xffe8b0, 0xff7020, 48, .9); fx.ring(c, 0xffffff, 0xffb040, 26, .6); fx.burst(c, 0xffd080, 0xff6010, 2.5); fx.spikes(P.pos.clone(), 0xff8030, 0x4a3528, low ? 10 : 18, 'rock', P.r + 9); snd.sfx('nuke'); if (!calm) fx.shake = Math.max(fx.shake, .8); for (let i = 0; i < 4; i++) fx.after(i * .35, () => { if (mode === 'play') reap(r => i ? r === battle?.r && dist(r, c0) < 60 : dist(r, c0) < 60); }); const c0 = { pos: c }; }
  }
  if (rainbow) {
    const T = rainbow, C = [0xf01824, 0xe86408, 0xd0a010, 0x14b830, 0x1858e8, 0x7c1ce8], sw = Math.sin(T.t * 2.4) * .75; T.t += dt; P.v = 0; if (T.t > T.ray) { T.ray = T.t + .06; const m = P.mouth(); C.forEach((c, i) => { const a = T.yaw + sw, x = m.x + Math.sin(a) * 130, z = m.z + Math.cos(a) * 130, h = 2.5 - i; fx.ray(m.clone().add(V(0, h * .16, 0)), V(x, Math.max(height(x, z), 0) + 22 + h * 7.5, z), c, c, 1.15, .13); }); }
    if (T.t > .2 + T.n * .25) { T.n++; reap(r => { const x = r.pos.x - P.pos.x, z = r.pos.z - P.pos.z, l = Math.hypot(x, z); return l < 130 && Math.abs(wrap(Math.atan2(x, z) - T.yaw - sw)) < .22 + r.r / Math.max(6, l); }); } if (T.t > AB.pwRain.hold) rainbow = null;
  }
  if (saws?.live) {
    const T = saws, H = AB.pwSaw.hold; T.t += dt; const k = clamp(T.t / H, 0, 1), l = P.r + 5 + Math.sin(k * Math.PI) * 22, s = Math.sqrt(P.size) * 2.8 * Math.min(1, T.t * 4, Math.max(.01, (H - T.t) * 4)); T.on.forEach((g, i) => { const a = T.t * 2.6 + i * 1.047, x = P.pos.x + Math.cos(a) * l, z = P.pos.z + Math.sin(a) * l; g.position.set(x, Math.max(P.pos.y, height(x, z)) + 3.4, z); g.rotation.set(.45, -T.t * 16, 0); g.scale.setScalar(Math.max(.01, s)); if (Math.random() < .5) fx.emit(g.position, 1, { c: 0xfff0c0, c2: 0xff9020, speed: 4, size: .4, life: .35 }); });
    if (T.t > T.n * .25) { T.n++; reap(r => dist(r, P) < l + 5 + r.r); } if (T.t > H) { T.live = false; for (const g of T.on) g.visible = false; }
  }
  if (bomb) {
    const T = bomb, H = AB.pwBomb.hold; T.t += dt; if (!T.r.dying && rivals.includes(T.r)) T.at.copy(T.r.head()); T.g.position.copy(T.at); T.g.rotation.set(T.t, T.t * 1.7, 0); T.g.scale.setScalar(1.5 + .25 * Math.sin(T.t * 6)); if (T.t > T.n * .75 && T.n < 4) { T.n++; snd.sfx('ui'); }
    if (T.t > H) { const c = T.at.clone(); bombOff(); fx.nova(() => c, 0xffe0a0, 0xff5010, 60); fx.burst(c, 0xffd080, 0xff3808, 5); c.y = Math.max(0, height(c.x, c.z)) + .5; fx.ring(c, 0xfff0c0, 0xff8020, 80, 1.1); snd.sfx('nuke'); if (!calm) fx.shake = Math.max(fx.shake, .8); const o = { pos: c }; for (let i = 0; i < 6; i++) fx.after(i * .35, () => { if (mode === 'play') reap(r => i ? r === battle?.r && isBoss(r.data) && dist(r, o) < 80 : dist(r, o) < 80); }); }
  }
  if (fog) {
    const T = fog; T.t += dt; if (!T.r || T.r.dying || !rivals.includes(T.r)) T.r = target(AB.pwFog.reach); if (T.r) { const d = V(T.r.pos.x - T.at.x, 0, T.r.pos.z - T.at.z), l = d.length(); if (l > .1) T.at.addScaledVector(d, Math.min(l, 16 * dt) / l); T.at.y = Math.max(0, height(T.at.x, T.at.z)); }
    for (let i = 0; i < (low ? 5 : 10); i++) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * 20; fx.emit(V(T.at.x + Math.sin(a) * q, T.at.y + Math.random() * 6, T.at.z + Math.cos(a) * q), 1, { c: 0x90e040, c2: 0x206818, speed: 1, size: 4, life: 1.6, grav: -.6 }); }
    if (T.t > .3 + T.n * .5) { T.n++; reap(r => Math.hypot(r.pos.x - T.at.x, r.pos.z - T.at.z) < 21 + r.r); } if (T.t > AB.pwFog.hold) fog = null;
  }
  if (show) {
    const T = show; T.t += dt; if (T.t > T.n * (calm ? 1 : .45)) { const C = [[0xff5070, 0xffd0a0], [0x50c8ff, 0xe0ffff], [0xffd040, 0xff8020], [0x70ff90, 0xe0ffa0], [0xc070ff, 0xffa0f0]][T.n++ % 5], a = view.yaw + (Math.random() - .5) * 1.2, l = 50 + Math.random() * 25, p = V(P.pos.x + Math.sin(a) * l, P.pos.y + 15 + Math.random() * 14, P.pos.z + Math.cos(a) * l); fx.shot(() => V(p.x, P.pos.y + 1, p.z), () => p, { a: C[0], b: C[1], size: .4, speed: 40, lift: 0, trail: 8, hit: () => { fx.emit(p, low ? 130 : 260, { c: C[0], c2: C[1], speed: 22, size: 2.4, life: 2.1, grav: 5, drag: 1.3 }); snd.sfx('boom', .4); } }); }
    if (T.t > AB.pwShow.hold) show = null;
  }
}
// ---------- the hundred element powers ----------
let acts = [], riderAt = 0;
const dim = (c, k) => ((c >> 16) * k | 0) << 16 | ((c >> 8 & 255) * k | 0) << 8 | (c & 255) * k | 0;
/** Element ammo: the guns move on to the next element every second and a half, and whatever they hit gets that element's touch. */
let ammoAt = 0, ammoWas = -1; const ammo = () => ELEMENTS[Math.floor(now / 1.5) % ELEMENTS.length];
function ammoHit(hit) {
  if (!hit.length || now < ammoAt) return; ammoAt = now + .5; const E = ammo(), [id, , a, b] = E; for (const r of hit.slice(0, low ? 2 : 5)) { const c = r.center(); fx.burst(c, a, b, 1.1 + r.dragon.height * .06); fx.ring(V(c.x, r.pos.y + .4, c.z), a, b, r.r * 1.6 + 6, .6); }
  if (id === 'gold') { S.crystals += 500 * hit.length; St.save(S); ui.gems(S.crystals); } elementTouch(E, hit);
}
function ammoStep(dt) {
  const i = Math.floor(now / 1.5) % ELEMENTS.length, [, , a, b] = ELEMENTS[i]; if (i !== ammoWas) { ammoWas = i; document.body.classList.add('ammo'); document.body.style.setProperty('--ammo', '#' + a.toString(16).padStart(6, '0')); }
  for (const B of [P, M]) if (B && uses(B) && !P.dying && B.dragon.muzzle && Math.random() < dt * (low ? 10 : 24)) fx.emit([B.dragon.muzzle, B.dragon.titanMuzzle, B.dragon.rifleTip, B.dragon.akTip][Math.random() * 4 | 0].getWorldPosition(V()), 1, { c: a, c2: b, speed: .6, size: .55 * Math.sqrt(B.size), life: .5, grav: -1 });
}
/** Hurts what `test` picks, then the element adds its own touch, at most twice a second. */
function elementHit(E, test, at) {
  const hit = rivals.filter(r => !r.dying && !r.taken && !r.orb && test(r)); if (!hit.length || mode !== 'play') return; const plain = hit.filter(r => !isBoss(r.data)); reap(test); const [id, , a, b] = E;
  if (id === 'gold' && plain.length) { S.crystals += plain.length * 500; St.save(S); ui.gems(S.crystals); for (const r of plain.slice(0, 6)) fx.emit(r.center(), 10, { c: a, c2: b, speed: 8, dir: V(0, 1, 0), spread: .7, size: .6, life: 1, grav: 12 }); }
  elementTouch(E, hit, at);
}
function elementTouch(E, hit, at) {
  const [id, , a, b] = E; if (now < riderAt) return; riderAt = now + .5; const near = (r, l) => hit.some(q => q !== r && dist(q, r) < l), more = l => rivals.filter(r => !r.dying && !r.taken && !hit.includes(r) && !isBoss(r.data) && near(r, l));
  if (id === 'fire') { const Y = more(22); if (Y.length) fx.after(.6, () => { for (const r of Y) fx.burst(r.center(), a, b, .7); if (mode === 'play') reap(r => Y.includes(r)); }); }
  if (id === 'ice') { frost = Math.max(frost, now + 3); if (battle) { battle.act = null; $('warn').hidden = true; } }
  if (id === 'thunder') { const Y = more(80).slice(0, 3); for (const r of Y) fx.ray(hit[0].center(), r.center(), a, b, .3, .4); if (Y.length) reap(r => Y.includes(r)); }
  if (id === 'water') for (const r of rivals) { const d = dist(r, P); if (!r.dying && !r.taken && d < 45 && d > .1) { const x = r.pos.x + (r.pos.x - P.pos.x) / d * 14, z = r.pos.z + (r.pos.z - P.pos.z) / d * 14; if (clearSpot(x, z)) { r.pos.x = x; r.pos.z = z; fx.emit(r.center(), 8, { c: a, c2: b, speed: 7, size: .7, life: .6, grav: 9 }); } } }
  if (id === 'poison' && !fog) fog = { t: AB.pwFog.hold - 3, n: 8, r: null, at: hit[0].pos.clone() };
  if (id === 'shadow') { if (P.f && P.f.max !== Infinity) { const n = Math.min(P.f.max - P.f.hp, P.f.max * .25); P.f.hp += n; if (n > 1) ui.pop(P.head(), '+' + fmt(n), 'heal'); } fx.ray(hit[0].center(), P.center(), a, b, .25, .4); }
  if (id === 'light' && now > field) { field = now + 3; fx.shield(P.center, a, b, P.dragon.height * 1.05, 3); }
  if (id === 'cosmic') { const o = at || hit[0].pos; for (const r of rivals) if (!r.dying && !r.taken && r !== battle?.r && Math.hypot(r.pos.x - o.x, r.pos.z - o.z) < 70) { r.pos.x += (o.x - r.pos.x) * .45; r.pos.z += (o.z - r.pos.z) * .45; r.pos.y = Math.max(r.pos.y, height(r.pos.x, r.pos.z)); } }
  if (id === 'wind') for (const k in AB) if (k !== 'abGems') AB[k].at -= 1.5;
}
function elementPower(E, A, near, L) {
  const [, name, a, b] = E, what = ATTACKS.find(q => q[0] === A.a)[1], da = dim(a, .45), db = dim(b, .45), close = (p, q) => (q === battle?.r) - (p === battle?.r) || dist(p, P) - dist(q, P), Z = [...L].sort(close).slice(0, low ? 7 : 12), start = P.pos.clone(), hit = (test, at) => elementHit(E, test, at), again = (late, test, at) => { for (let i = 0; i < 4; i++) fx.after(late + i * .35, () => hit(r => i ? r === battle?.r && isBoss(r.data) && test(r) : test(r), at)); }, act = (hold, step) => acts.push({ t: 0, n: 0, hold, step });
  hint(`${name} ${what}!`, 2); P.dragon.play(A.a === 'beam' || A.a === 'wave' ? 'special' : 'roar', 1); snd.sfx(A.a === 'twister' ? 'suck' : A.a === 'beam' ? 'sky' : A.a === 'orbs' ? 'spin' : 'boom');
  if (A.a === 'storm') { for (const [i, r] of Z.entries()) fx.meteor(r.center(), a, b, 1.2 + r.dragon.height * .1, i * .06); again(.9, r => Z.includes(r)); }
  if (A.a === 'beam') { let r0 = near; const dir = V(Math.sin(P.yaw), 0, Math.cos(P.yaw)); act(2.6, (T, dt) => { if (!r0 || r0.dying || !rivals.includes(r0)) r0 = target(A.reach); const m = P.mouth(); if (r0) { P.face(r0.pos.x, r0.pos.z, dt, 7); dir.lerp(r0.center().sub(m).normalize(), Math.min(1, dt * 10)).normalize(); } if (T.t > T.n * .35) { T.n++; const q = V(); hit(r => { q.copy(r.center()).sub(m); const l = q.dot(dir); return l > 0 && l < 200 && q.addScaledVector(dir, -l).length() < 5 + r.r; }); } }); fx.titanBeam(() => P.mouth(), () => dir, 2.6, 1.3 * Math.sqrt(P.size), 200, [a, b, a, b, a, b]); }
  if (A.a === 'wave') { const to = near ? near.pos : V(P.pos.x + Math.sin(P.yaw), 0, P.pos.z + Math.cos(P.yaw)), yaw = Math.atan2(to.x - P.pos.x, to.z - P.pos.z), m = P.mouth(), end = m.clone().add(V(Math.sin(yaw) * 75, 0, Math.cos(yaw) * 75)); P.yaw = yaw; for (let i = 0; i < 3; i++) fx.after(.1 + i * .3, () => fx.wave(() => m, () => end, da, db, 8 + i * 4, 16 + i * 10)); again(.5, r => { const x = r.pos.x - start.x, z = r.pos.z - start.z, l = Math.hypot(x, z); return l < A.reach && (l < 14 || Math.abs(wrap(Math.atan2(x, z) - yaw)) < 1); }); }
  if (A.a === 'bomb') { const r0 = near; fx.shot(() => P.mouth(), () => r0.center(), { a, b, size: 1.7, speed: 60, lift: 9, trail: 18, hit: p => { const o = { pos: p.clone() }; fx.nova(() => o.pos, a, b, 34); fx.burst(o.pos, a, b, 3); snd.sfx('nuke'); if (!calm) fx.shake = Math.max(fx.shake, .5); again(.05, r => dist(r, o) < 45, o.pos); } }); }
  if (A.a === 'ring') { const g = start.clone(); g.y += .5; fx.ring(g, a, b, A.reach, 1.4); fx.ring(g, a, b, A.reach * .6, 1.1); act(1.4, T => { const rad = T.t / 1.4 * A.reach; for (let i = 0; i < (low ? 6 : 14); i++) { const q = Math.random() * 6.283, x = start.x + Math.sin(q) * rad, z = start.z + Math.cos(q) * rad; fx.emit(V(x, Math.max(0, height(x, z)) + .5, z), 1, { c: a, c2: b, speed: 5, dir: V(0, 1, 0), spread: .3, size: 1.6, life: .7 }); } if (T.t > T.n * .25) { T.n++; hit(r => dist(r, { pos: start }) < rad + r.r, start); } }); }
  if (A.a === 'spikes') { for (const [i, r] of Z.entries()) fx.after(i * .04, () => fx.spikes(r.pos.clone(), a, b, low ? 7 : 11, 'crystal', 3 + r.r * .6)); again(.35, r => Z.includes(r)); }
  if (A.a === 'rockets') { for (let i = 0; i < Math.max(6, Z.length); i++) { const r = Z[i % Z.length]; if (r) fx.after(i * .06, () => fx.shot(() => P.center(), () => r.center(), { a, b, size: .8, speed: 52, lift: 10 + (i % 3) * 7, trail: 12, hit: p => fx.burst(p, a, b, 1.3) })); } again(1.3, r => Z.includes(r)); }
  if (A.a === 'twister') { const w = P.pos.clone().add(V(Math.sin(P.yaw) * (P.r + 6), 0, Math.cos(P.yaw) * (P.r + 6))); let r0 = near; fx.vortex(() => w, da, db, 4.5, false, 3.6); act(4.2, (T, dt) => { if (!r0 || r0.dying || !rivals.includes(r0)) r0 = target(A.reach); if (r0) { const x = r0.pos.x - w.x, z = r0.pos.z - w.z, l = Math.hypot(x, z); if (l > .1) { const k = Math.min(l, 45 * dt) / l; w.x += x * k; w.z += z * k; } } if (T.t > .2 + T.n * .35) { T.n++; hit(r => Math.hypot(r.pos.x - w.x, r.pos.z - w.z) < 13 + r.r, w); } }); }
  if (A.a === 'orbs') act(7, T => { const l = P.r + 9 + Math.sin(T.t * 1.4) * 5; for (let i = 0; i < 5; i++) { const q = T.t * 3.2 + i * 1.257, p = V(P.pos.x + Math.cos(q) * l, P.pos.y + P.dragon.height * .5 + Math.sin(T.t * 3 + i) * 1.2, P.pos.z + Math.sin(q) * l); fx.emit(p, low ? 2 : 3, { c: a, c2: b, speed: .8, size: 2.8, life: .3, r: .4 }); } if (T.t > T.n * .4) { T.n++; hit(r => dist(r, P) < l + 5 + r.r); } });
  if (A.a === 'rain') { const by = c => rivals.filter(r => !r.dying && !r.taken && dist(r, c) < 28).length, o = (battle?.r || [...L].sort((p, q) => by(q) - by(p))[0] || near).pos.clone(); act(4.5, T => { if (battle?.r && !battle.over) o.copy(battle.r.pos); for (let i = 0; i < (low ? 7 : 16); i++) { const q = Math.random() * 6.283, l = Math.sqrt(Math.random()) * 28; fx.emit(V(o.x + Math.sin(q) * l, o.y + 26 + Math.random() * 6, o.z + Math.cos(q) * l), 1, { c: a, c2: b, speed: 34, dir: V(0, -1, 0), spread: .04, size: 1.3, life: .85, drag: 0 }); } if (T.t > .6 + T.n * .45) { T.n++; hit(r => Math.hypot(r.pos.x - o.x, r.pos.z - o.z) < 28 + r.r, o); } }); }
}
function actStep(dt) { if (P.dying || rail) acts = []; if (!acts.length) return; for (const T of acts) { T.t += dt; T.step(T, dt); } acts = acts.filter(T => T.t < T.hold); }
function powersMenu() {
  if (mode !== 'play' || !P || P.dying || battle?.over || rail || train) return; const back = () => { ui.close(); mode = 'play'; }; mode = 'settings'; keys.clear(); stick.x = stick.y = 0; snd.sfx('ui');
  ui.powers(id => Math.max(0, Math.ceil(AB[id].at - now)), { onUse: id => { back(); document.activeElement?.blur?.(); ability(id); }, onClose: back });
}
function dropClones() { for (const c of clones) { fx.burst(c.center(), 0xe0f4ff, 0x50a0ff, 1); c.gone(); } clones = []; }
function cloneStep(dt) {
  if (now > cloneTo || P.dying || rail) return dropClones(); const foe = battle && !battle.over ? battle.r : null, top = (14 + P.dragon.scale * 9) * Math.sqrt(P.size) * boostBy(), taken = new Set();
  for (const c of clones) {
    const prey = foe || (battle || mode !== 'play' ? null : rivals.filter(r => !r.dying && !r.taken && !isBoss(r.data) && !taken.has(r) && dist(r, P) < 70).sort((a, b) => dist(a, c) - dist(b, c))[0]); if (prey) taken.add(prey);
    const a = prey ? c.slot * 2.1 + 1 + now * .15 : P.yaw + [-.75, .75, -1.5][c.slot], q = prey || P, l = q.r + c.r + (prey ? 7 : 11), x = q.pos.x + Math.sin(a) * l, z = q.pos.z + Math.cos(a) * l, d = Math.hypot(x - c.pos.x, z - c.pos.z), y = Math.max(q.pos.y, height(c.pos.x, c.pos.z));
    if (dist(c, P) > 160) { c.pos.set(P.pos.x + Math.sin(a) * l, P.pos.y + 1, P.pos.z + Math.cos(a) * l); continue; } c.fly = q.fly || y - c.pos.y > 5 || c.stuck; c.stuck = false; c.vy = clamp((y + (c.fly ? 1.5 : 0) - c.pos.y) * 2, -20, 24);
    if (d > (c.going ? 2 : 5)) { c.going = true; c.face(x, z, dt, 8); c.move(Math.min(d * 2.2, top * 1.6), dt); } else { c.going = false; prey ? c.face(prey.pos.x, prey.pos.z, dt, 7) : c.face(c.pos.x + Math.sin(P.yaw), c.pos.z + Math.cos(P.yaw), dt, 4); c.move(0, dt); }
    c.sync(dt); c.dragon.group.visible = true; c.dragon.update(dt, { speed: Math.abs(c.v), turn: c.turn, battle: !!foe, air: c.air > .1 ? c.air : 0, climb: c.climb }); if (Math.random() < dt * 14) fx.emit(c.center(), 1, { c: 0xd0ecff, c2: 0x4090ff, speed: 1, size: .5, life: .9, r: c.r, grav: -1 });
    if (prey && now > c.next && dist(c, prey) < c.r + prey.r + 28) { c.next = now + 1.3; c.dragon.play('breath', .8); const L = TYPE[P.data.type].look, to = prey.center(); fx.beam(c.mouth, () => to, { a: 0xffffff, b: L.glow, w: .4, dur: .45 }); fx.burst(to, L.glow, L.tip, .6); snd.sfx('hit', .6); if (foe) gunHit(foe, Infinity, true); else sweep(r => r === prey, null, true); }
  }
}
function ringStep() {
  const l = P.r + 15, n = low ? 16 : 26; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, x = P.pos.x + Math.sin(a) * l, z = P.pos.z + Math.cos(a) * l; fx.emit(V(x, P.fly ? P.pos.y + Math.random() * 2 : Math.max(0, height(x, z)) + .3, z), 1, { c: 0xffc050, c2: 0xff3808, speed: 5, dir: V(Math.cos(a) * .5, 1.3, -Math.sin(a) * .5), spread: .25, size: 2.1, life: .9, grav: -5 }); }
  if (now > ringAt) { ringAt = now + .45; reap(r => dist(r, P) < l + r.r + 2); }
}
const eyeAt = s => P.mouth().add(V(Math.cos(P.yaw) * s * .28, .3, -Math.sin(P.yaw) * s * .28).multiplyScalar(P.dragon.scale * P.size));
/** Hurts the dragon being fought, and destroys the others that `caught` picks. With no fight on, a god or the first dragon caught starts one. */
function reap(caught) { const L = rivals.filter(r => !r.dying && !r.taken && !r.orb && caught(r)); if (!L.length) return; const foe = L.includes(battle?.r) ? battle.r : battle ? null : L.find(r => isBoss(r.data)); if (foe) gunHit(foe, Infinity, true); sweep(r => r !== foe && !isBoss(r.data) && L.includes(r), foe, true); }
function wildStep(dt) {
  if (clones.length) cloneStep(dt); if (P.dying || rail) ringTo = 0; else if (now < ringTo) ringStep();
  if (gemFall?.on[0].visible) for (const m of gemFall.on) { m.position.y -= m.fall * dt; m.rotation.y += m.turn * dt; m.rotation.x += m.turn * .3 * dt; const g = Math.max(0, height(m.position.x, m.position.z)) + .5; if (m.position.y < g) { fx.emit(m.position, 3, { c: 0xe0ffff, c2: 0x40d0f0, speed: 4, size: .4, life: .5 }); if (now < gemFall.end - 1.5) m.position.set(P.pos.x + (Math.random() - .5) * 44, P.pos.y + 25, P.pos.z + (Math.random() - .5) * 44); else m.position.y = -999; } if (now > gemFall.end + 2) m.visible = false; }
  if (P.dying || rail) { twist = quake = eyes = null; healTo = 0; return; }
  if (twist) {
    const T = twist; T.t += dt; for (const w of T.on) { const r = rivals.filter(r => !r.dying && !r.taken && Math.hypot(r.pos.x - w.p.x, r.pos.z - w.p.z) < 90).sort((a, b) => Math.hypot(a.pos.x - w.p.x, a.pos.z - w.p.z) - Math.hypot(b.pos.x - w.p.x, b.pos.z - w.p.z))[0]; if (r) w.a += clamp(wrap(Math.atan2(r.pos.x - w.p.x, r.pos.z - w.p.z) - w.a), -dt * 4, dt * 4); w.p.x += Math.sin(w.a) * 34 * dt; w.p.z += Math.cos(w.a) * 34 * dt; }
    if (T.t > .3 + T.n * .4) { T.n++; reap(r => T.on.some(w => Math.hypot(r.pos.x - w.p.x, r.pos.z - w.p.z) < 11 + r.r)); } if (T.t > AB.abTwist.hold - .4) twist = null;
  }
  if (quake) {
    const Q0 = quake, A = AB.abQuake; Q0.t += dt; const rad = Q0.t / A.hold * A.reach;
    if (Q0.t > Q0.n * .2) { const i = Q0.n++; for (let k = 0; k < (low ? 3 : 5); k++) { const a = k * (low ? 2.094 : 1.257) + i * .7, x = Q0.at.x + Math.sin(a) * rad, z = Q0.at.z + Math.cos(a) * rad, y = height(x, z); if (y > 0) fx.spikes(V(x, y, z), 0xff9040, 0x4a3528, 6, 'rock', 4); } reap(r => Math.hypot(r.pos.x - Q0.at.x, r.pos.z - Q0.at.z) < rad); }
    if (Q0.t > A.hold) quake = null;
  }
  if (eyes) {
    const E = eyes; E.t += dt; if (!E.r || E.r.dying || !rivals.includes(E.r)) E.r = target(AB.abEyes.reach); const m = P.mouth(); if (E.r) { P.face(E.r.pos.x, E.r.pos.z, dt, 6); E.dir.lerp(E.r.center().sub(m).normalize(), Math.min(1, dt * 9)).normalize(); }
    if (E.t > .25 + E.n * .4) { E.n++; const q = V(); reap(r => { q.copy(r.center()).sub(m); const l = q.dot(E.dir); return l > 0 && l < 220 && q.addScaledVector(E.dir, -l).length() < 4 + r.r; }); } if (E.t > AB.abEyes.hold) eyes = null;
  }
  if (now < healTo && P.f && P.f.max !== Infinity && now > healAt) { healAt = now + .5; const n = P.f.max - P.f.hp; P.f.hp = P.f.max; for (const s of ['burn', 'poison', 'stun', 'slow', 'weaken', 'blind']) P.f.st[s] = 0; if (n > 1) { ui.pop(P.head(), '+' + fmt(n), 'heal'); fx.heal(P.center(), 16); } }
}
/** Drones circle the player and take turns shooting, a small ray each, with no big flashes. */
function droneStep(dt) {
  if (P.dying || rail) dronesTo = 0; const left = dronesTo - now; if (left < -.8) { for (const d of drones) d.g.visible = false; return; }
  const s = Math.sqrt(P.size) * 1.1, foe = left > 0 ? target(AB.abDrone.reach) : null;
  for (const [i, d] of drones.entries()) {
    const a = now * .9 + i * 1.571, l = P.r + 4 * s, c = P.center(), to = V(c.x + Math.cos(a) * l, c.y + P.dragon.height * .45 + Math.sin(now * 2.3 + i * 2) * .5 + (left < 0 ? 14 * -left : 0), c.z + Math.sin(a) * l), g = d.g; g.visible = true; g.position.lerp(to, Math.min(1, dt * 9)); d.kick = Math.max(0, d.kick - dt * 5); g.scale.setScalar(s * (1 + d.kick * .15) * (left < 0 ? clamp(1 + left / .8, .01, 1) : 1)); g.spin(dt);
    const at = foe ? foe.center() : g.position.clone().add(V(Math.sin(P.yaw) * 10, 0, Math.cos(P.yaw) * 10)); g.lookAt(at); if (!foe || now < d.next || foe.dying || battle?.over) continue;
    d.next = now + 1.2; d.kick = 1; const p = at.clone(); fx.ray(g.position.clone(), p, 0xf0ffff, 0x30d0ff, .2, .25); fx.emit(p, 6, { c: 0xffffff, c2: 0x40c8ff, speed: 6, size: .4, life: .4 }); snd.sfx('gun', .5); if (i % 2) gunHit(foe, Infinity, true); else { const q = rivals.filter(r => r !== foe && !r.dying && !r.taken && !isBoss(r.data) && r.pos.distanceTo(P.pos) < AB.abDrone.reach).sort((a, b) => dist(a, P) - dist(b, P))[0]; if (q) { fx.ray(g.position.clone(), q.center(), 0xf0ffff, 0x30d0ff, .2, .25); sweep(r => r === q, foe, true); } else gunHit(foe, Infinity, true); }
  }
}
function gravStep(dt) {
  const G = grav, T = AB.abPull.hold; G.t += dt; const e = clamp(G.t / T, 0, 1) ** 2;
  for (const { r, from } of G.on) { if (r.dying || !rivals.includes(r)) continue; const k = isBoss(r.data) ? e * .6 : e * .94, a = e * 4, x = (from.x - G.at.x) * (1 - k), z = (from.z - G.at.z) * (1 - k); r.fly = true; r.v = r.vy = 0; r.pos.set(G.at.x + x * Math.cos(a) - z * Math.sin(a), 0, G.at.z + x * Math.sin(a) + z * Math.cos(a)); r.pos.y = Math.max(from.y + (G.at.y - from.y) * k, height(r.pos.x, r.pos.z)); }
  if (G.t < T) return; grav = null; snd.sfx('implode'); fx.nova(() => G.at, 0xf0e0ff, 0x8030ff, 34); fx.burst(G.at, 0xffffff, 0x9040ff, 3); if (!calm) fx.shake = Math.max(fx.shake, .5);
  const on = G.on.filter(({ r }) => !r.dying && rivals.includes(r)); for (const g of on) g.r.fly = g.fly; const L = on.map(g => g.r), foe = battle?.r || L.find(r => isBoss(r.data)) || G.foe;
  if (foe && L.includes(foe)) for (let i = 0; i < (isBoss(foe.data) ? 4 : 1); i++) fx.after(i * .35, () => gunHit(foe, Infinity, true)); sweep(r => r !== foe && !isBoss(r.data) && L.includes(r), foe, true);
}
function abilityStep(dt) { if (drones.length) droneStep(dt); wildStep(dt); menuPowerStep(dt); morePowerStep(dt); actStep(dt); ammoStep(dt); if (now < field) { P.safe = Math.max(P.safe || 0, now + .2); if (P.f) { P.f.dodgeUntil = Math.max(P.f.dodgeUntil || 0, now + .2); for (const s of ['burn', 'poison', 'stun', 'slow', 'weaken', 'blind']) P.f.st[s] = 0; } } if (grav) { if (rail || P.dying) grav = null; else gravStep(dt); } for (const id in AB) { const A = AB[id], b = A.key && $(id); if (!b) continue; b.lastChild.style.transform = `scaleY(${clamp((A.at - now) / A.cd, 0, 1).toFixed(3)})`; b.classList.toggle('on', id === 'abAll' ? now < volley : id === 'abIce' ? now < frost : id === 'abPull' ? !!grav : id === 'abField' ? now < field : id === 'abDrone' ? now < dronesTo : id === 'abTwist' ? !!twist : id === 'abQuake' ? !!quake : id === 'abEyes' ? !!eyes : id === 'abHeal' ? now < healTo : id === 'abClone' ? clones.length > 0 : id === 'abRing' ? now < ringTo : id === 'abGems' && now < (gemFall?.end || 0)); } }

// The Titan Cannon: charge, one giant bullet, then a plasma beam across the valley. It finishes its shot even if the bullet already won.
const TI = { slug: .9, beam: 1.7, end: 4.3 }, titans = () => P?.titan || M?.titan; let wideT = 0;
function titanStep(B, dt, can) {
  const b = $('titan'); if (B.titan && (P.dying || rail)) B.titan = null;
  if (!B.titan && can && firing('h') && !rail && now >= B.titanAt) { const r = target(K.TITAN.reach); B.titan = { t: 0, r, at: V(), dir: V(), n: 0 }; B.titanAt = now + K.TITAN.cd; B.titan.at.copy(r ? r.center() : B.center().add(V(Math.sin(B.yaw) * 70, B.fly ? -14 : 1, Math.cos(B.yaw) * 70))); snd.sfx('railcharge'); }
  if (B === lead()) { b.lastChild.style.transform = `scaleY(${clamp((B.titanAt - now) / K.TITAN.cd, 0, 1).toFixed(3)})`; b.classList.toggle('on', !!B.titan); } if (!B.titan) return;
  const T = B.titan, t0 = T.t, hit = t => t0 < t && T.t >= t, m = () => B.dragon.titanMuzzle.getWorldPosition(V()); T.t += dt; if (T.r && !T.r.dying && rivals.includes(T.r)) T.at.copy(T.r.center());
  T.dir.copy(T.at).sub(m()).normalize(); if (!B.fly && T.dir.y < -.03 && T.at.y > B.pos.y - 3) { T.dir.y = -.03; T.dir.normalize(); }
  if (T.t < TI.slug) fx.emit(m(), 2, { c: 0xffffff, c2: 0x40a8ff, speed: 3, size: .7, life: .3 });
  if (hit(TI.slug)) { snd.sfx('railfire'); fx.slug(m(), T.at.clone(), () => { snd.sfx('boom'); gunHit(T.r, K.TITAN.bullet); }); }
  if (hit(TI.beam)) { snd.sfx('railfire'); snd.sfx('nuke'); fx.titanBeam(m, () => T.dir, TI.end - TI.beam, K.TITAN.w); }
  for (let i = T.n; i < K.TITAN.ticks && T.t > TI.beam + .3 + i * .36; i++) { T.n++; gunHit(T.r, K.TITAN.beam); const o = m(), q = V(); sweep(r => { q.copy(r.center()).sub(o); const l = q.dot(T.dir); return l > 0 && l < 300 && q.addScaledVector(T.dir, -l).length() < K.TITAN.kill; }, T.r); }
  if (T.t >= TI.end) B.titan = null;
}

// The AK-47: charge, then the biggest laser in the game. It holds steady for three seconds and kills everything it covers.
const MG = { fire: 1, stop: 4.2, end: 4.5 }, megas = () => P?.mega || M?.mega, GOLD = [0xfffbe0, 0xffa010, 0xffc840, 0xff5a08, 0xffb040, 0xff3a10];
function megaStep(b, dt, can) {
  const D = b.dragon, fwd = V(Math.sin(b.yaw), 0, Math.cos(b.yaw)); if (b.mega && (P.dying || rail)) b.mega = null;
  if (!b.mega && can && firing('k') && !rail && !b.sky && now >= b.megaAt) { const r = target(160); b.mega = { t: 0, r, n: 0, at: r ? r.center() : b.center().addScaledVector(fwd, 120).add(V(0, b.fly ? -14 : 1, 0)), dir: fwd.clone() }; b.megaAt = now + K.AK.cd; snd.sfx('railcharge'); }
  if (b === lead()) { const q = $('ak'); q.lastChild.style.transform = `scaleY(${clamp((b.megaAt - now) / K.AK.cd, 0, 1).toFixed(3)})`; q.classList.toggle('on', !!b.mega); }
  const T = b.mega; if (!T) return D.aimAK(dt, b.center().addScaledVector(fwd, 60), false, 0, 0);
  const t0 = T.t, m = D.akTip.getWorldPosition(V()); T.t += dt; if (T.r && !T.r.dying && rivals.includes(T.r)) T.at.copy(T.r.center()); if (dist({ pos: T.at }, b) > 3) b.face(T.at.x, T.at.z, dt, 5); T.dir.copy(T.at).sub(m).normalize(); if (!b.fly && T.dir.y < -.05) { T.dir.y = -.05; T.dir.normalize(); }
  const on = T.t >= MG.fire && T.t < MG.stop; D.aimAK(dt, T.at, T.t < MG.stop, Math.min(1, T.t / MG.fire) * (T.t < MG.stop ? 1 : 0), on ? 1 : 0);
  if (T.t < MG.fire) for (let i = 0; i < 4; i++) { const v = V(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(); fx.emit(m.clone().addScaledVector(v, 6), 1, { c: 0xfff0b0, c2: 0xff8010, speed: 15, dir: v.negate(), spread: .02, size: .8, life: .38, drag: 0 }); }
  if (t0 < MG.fire && T.t >= MG.fire) { snd.sfx('mega'); fx.titanBeam(() => D.akTip.getWorldPosition(V()), () => T.dir, MG.stop - MG.fire, K.AK.w * b.size, K.AK.len, GOLD); }
  if (on) { fx.shake = Math.max(fx.shake, calm ? 0 : .22); if (T.t > MG.fire + .15 + T.n * .25) { T.n++; gunHit(T.r, K.BIG.ak); const q = V(), w = K.AK.kill * b.size; sweep(r => { q.copy(r.center()).sub(m); const l = q.dot(T.dir); return l > 0 && l < K.AK.len && q.addScaledVector(T.dir, -l).length() < w; }, T.r, true); } }
  if (T.t >= MG.end) b.mega = null;
}

// The Orbit Cannon: a star with six planets circles over the player's back. Fired, one flies to every rival god, wherever they are,
// hauls them back in orbit and crushes them together. With no god in the valley it takes the nearest dragon.
const OR = { go: .8, hit: 1.9, haul: 3, crush: 4.4, end: 5.2, cd: STORE ? 25 : 5.5 }; let orb = null, orbAt = 0, moon = null, moonK = 0;
function fireOrbit() {
  if (mode !== 'play' || !P || P.dying || battle?.over || orb || suck) return; if (rail) return hint('The railgun is still feeding.', 2); if (now < orbAt) return hint(`The Orbit Cannon is recharging: ${Math.ceil(orbAt - now)} seconds.`, 2);
  let L = STORE ? [] : rivals.filter(r => isBoss(r.data) && !r.dying); if (battle && !L.includes(battle.r)) L.push(battle.r); if (!L.length) { const t = target(150); if (t && !t.dying) L = [t]; } if (!L.length) return hint(!STORE && empty ? 'The dragons are gone. Call them back from Hack (J).' : 'No dragon to aim at yet. Give them a moment.', 3);
  L.sort((a, b) => dist(a, P) - dist(b, P)); orb = { t: 0, gods: L.filter(r => isBoss(r.data)).length, on: L.map((r, i) => { const g = fx.orbit(); scene.add(g); g.visible = false; return { r, g, side: i - (L.length - 1) / 2 }; }) }; orbAt = now + OR.cd; snd.sfx('railcharge'); lead().dragon.play('roar', OR.go);
  hint(orb.gods > 1 ? 'Orbit Cannon locked on to every god.' : `Orbit Cannon locked on to ${isBoss(L[0].data) ? 'the ' : ''}${L[0].data.name}.`, 3);
}
function orbHome(b) { const h = b.dragon.height; return V(b.pos.x - Math.sin(b.yaw) * h * .1, b.pos.y + h * 1.5, b.pos.z - Math.cos(b.yaw) * h * .1); }
function orbitStep(dt) {
  const B = lead(); moon ??= (() => { const g = fx.orbit(); scene.add(g); return g; })(); moonK += ((orb || now < orbAt ? 0 : 1) - moonK) * Math.min(1, dt * 3); moon.visible = moonK > .02 && !P.dying; moon.position.copy(orbHome(P)); moon.position.y += Math.sin(now * 1.7) * .15; moon.scale.setScalar(Math.max(.001, P.dragon.height * .26 * moonK)); moon.spin(dt * 1.2);
  const q = $('orbit'); q.lastChild.style.transform = `scaleY(${clamp((orbAt - now) / OR.cd, 0, 1).toFixed(3)})`; q.classList.toggle('on', !!orb); if (!orb) return;
  const O = orb, t0 = O.t; O.t += dt; const hit = t => t0 < t && O.t >= t, from = orbHome(B), ease = f => f * f * (3 - 2 * f); if (rail || P.dying) { for (const { r, g } of O.on) { fx.drop(g); r.orb = null; } orb = null; return; }
  if (hit(OR.go)) { snd.sfx('sky'); fx.burst(from, 0xfff0c0, 0xffa030, 2); } if (hit(OR.hit)) snd.sfx('suck');
  for (const o of O.on) {
    const { r, g } = o, gone = !rivals.includes(r) || (r.dying && !o.dead); if (gone || o.dead) { g.visible = false; continue; } const big = r.dragon.height * 1.15 + 1.5; g.visible = true; g.spin(dt * (O.t < OR.hit ? 3 : 3 + (O.t - OR.hit) * 5));
    if (O.t < OR.go) { g.position.copy(from); g.position.y += O.t * 2; g.scale.setScalar(B.dragon.height * (.26 + .5 * O.t / OR.go)); }
    else if (O.t < OR.hit) { const f = ease((O.t - OR.go) / (OR.hit - OR.go)); g.position.copy(from).lerp(r.center(), f); g.position.y += Math.sin(f * Math.PI) * 14 + 2 * (1 - f); g.scale.setScalar(B.dragon.height * .76 * (1 - f) + big * f); fx.emit(g.position, 3, { c: 0xfff0c0, c2: 0xff9030, speed: 2, size: .9, life: .6 }); }
    else {
      if (!r.orb) { r.orb = o; r.angry = false; r.fly = true; r.vy = 0; o.from = r.pos.clone(); const a = P.yaw + o.side * .8, l = P.r + r.r + 21 * (1 + Math.abs(o.side)); o.to = V(P.pos.x + Math.sin(a) * l, 0, P.pos.z + Math.cos(a) * l); o.to.y = Math.max(P.pos.y, height(o.to.x, o.to.z)) + 1.5; r.dragon.play('roar', 1.4); }
      const f = ease(clamp((O.t - OR.hit) / (OR.haul - OR.hit), 0, 1)); r.pos.copy(o.from).lerp(o.to, f); r.pos.y += Math.sin(f * Math.PI) * Math.min(40, o.from.distanceTo(o.to) * .3); r.pos.y = Math.max(r.pos.y, height(r.pos.x, r.pos.z) + 3); r.fly = true; r.v = r.vy = 0; r.yaw += dt * (1 + f * 5);
      g.position.copy(r.center()); g.scale.setScalar(big * (1 - .75 * ease(clamp((O.t - OR.haul) / (OR.crush - OR.haul), 0, 1)))); if (O.t > OR.haul) fx.emit(g.position, 4, { c: 0xfff0c0, c2: 0xff7020, speed: 9, size: .8, life: .5, r: 1 });
    }
  }
  if (hit(OR.crush)) {
    snd.sfx('implode'); if (!STORE) snd.sfx('win'); let n = 0, gods = 0, got = 0, held = null; for (const o of O.on) { const r = o.r; if (!rivals.includes(r) || r.dying) continue; o.dead = true; n++; if (isBoss(r.data)) gods++; const c = r.center(); r.fly = false; r.orb = null; if (STORE) { n--; fx.nova(() => c, 0xfff4d0, 0xff8020, 12); gunHit(r, K.BIG.orbit); continue; } fx.nova(() => c, 0xfff4d0, 0xff8020, 18); fx.burst(c, 0xffffff, TYPE[r.data.type].look.glow, 2); ui.pop(c, '∞', 'inf'); if (chase === r) chase = null; if (battle?.r === r) held = r; else { r.dying = now; got += St.win(S, r.data).crystals; } }
    fx.shake = calm ? 0 : .8; if (got) { St.save(S); ui.gems(S.crystals); if (!held && P.stage !== stageOf(P.data)) P.body(); } if (n) hint(gods ? `One shot. ${gods > 1 ? `${gods > 2 ? 'All' : 'Both'} god dragons are` : 'The god dragon is'} gone.${got ? ` ${fmt(got)} diamonds.` : ''}` : `One shot. ${n > 1 ? `${n} dragons are` : 'The dragon is'} gone.`, 6); if (held && !battle.over) { held.f.hp = 0; after(held, { ko: true }); }
  }
  if (O.t >= OR.end) { for (const { r, g } of O.on) { fx.drop(g); r.orb = null; } orb = null; }
}

// Control: a vortex over the player sucks up every dragon in the valley, gods too. The strongest come back out as an army that
// follows the player and attacks whatever they fight. The rest stay inside as souls, and every soul makes the army hit harder.
const CT = STORE ? { pull: 2.6, out: 3.1, cd: 30, show: 4, reach: 90 } : { pull: 2.6, out: 3.1, cd: 5, show: low ? 14 : 24 }; let army = [], souls = 0, suck = null, suckAt = 0, biteAt = 0;
function takeControl() {
  if (mode !== 'play' || !P || P.dying || battle?.over || suck) return; if (rail || orb || titans() || skies() || megas() || P.snipe || M.snipe) return hint('Finish your attack first.', 2); if (now < suckAt) return hint(`Control is recharging: ${Math.ceil(suckAt - now)} seconds.`, 2);
  if (STORE && army.length >= CT.show) return hint('Your team is full. Remove a dragon in Team first.', 3); const L = STORE ? rivals.filter(r => !r.dying && !isBoss(r.data) && dist(r, P) < CT.reach).sort((a, b) => dist(a, P) - dist(b, P)).slice(0, CT.show - army.length) : rivals.filter(r => !r.dying && !r.taken); if (STORE && !L.length) return hint('No wild dragon close enough.', 3); if (!L.length) return hint(!STORE && empty ? 'The dragons are gone. Call them back from Hack (J).' : 'No wild dragons right now. New ones are on the way.', 3);
  if (battle) endBattle(); fill++; intent = goal = chase = mintent = virus = null; rivals = rivals.filter(r => !L.includes(r)); spawnAt = Infinity; suckAt = now + CT.cd;
  for (const r of L) { r.tagEl.hidden = true; r.angry = r.bold = false; r.fly = true; r.v = r.vy = 0; r.from = r.pos.clone(); r.lateness = Math.min(1, dist(r, P) / 300) * .9; if (isBoss(r.data)) bossAt[r.data.type] = now + 60; }
  suck = { t: 0, on: L }; fx.maw(orbHome(P).add(V(0, P.dragon.height * .5, 0)), 1.6 * Math.sqrt(P.size), CT.pull + .4, () => cam.position); P.dragon.play('special', CT.pull); snd.sfx('suck'); hint(STORE ? 'Nearby dragons are being pulled to you.' : 'Every dragon is being pulled to you.', 3);
}
function controlStep(dt) {
  const b = $('control'); b.lastChild.style.transform = `scaleY(${clamp((suckAt - now) / CT.cd, 0, 1).toFixed(3)})`; b.classList.toggle('on', !!suck);
  if (suck) {
    const K0 = suck, t0 = K0.t, at = orbHome(P).add(V(0, P.dragon.height * .5, 0)); K0.t += dt;
    for (const r of K0.on) { const f = clamp((K0.t - r.lateness) / (CT.pull - .9), 0, 1), e = f * f * f, a = e * 6, dx = (r.from.x - at.x) * (1 - e), dz = (r.from.z - at.z) * (1 - e), g = r.dragon.group; r.pos.set(at.x + dx * Math.cos(a) - dz * Math.sin(a), r.from.y + (at.y - r.from.y) * e + Math.sin(f * Math.PI) * 9, at.z + dx * Math.sin(a) + dz * Math.cos(a)); g.position.copy(r.pos); g.rotation.set(e * 4, r.yaw + e * 9, 0); g.scale.setScalar(Math.max(.001, 1 - e)); g.visible = f < 1 && seen(r); if (g.visible && dist(r, P) < 120) r.dragon.update(dt, { battle: true, air: 1, climb: 1 }); }
    if (t0 < CT.pull && K0.t >= CT.pull) { snd.sfx('implode'); fx.nova(P.center, 0xe8d0ff, 0x7020e0, Math.min(26, 12 * P.size)); fx.heal(P.center(), 40); }
    if (K0.t >= CT.out) {
      souls += K0.on.length; const n = K0.on.length, all = [...army, ...K0.on].sort((a, b) => isBoss(b.data) - isBoss(a.data) || b.data.level - a.data.level); army = all.slice(0, CT.show); for (const r of all.slice(CT.show)) r.gone();
      for (const r of army) if (K0.on.includes(r)) { r.out = 0; r.pos.copy(P.center()); r.fly = true; r.vy = 6; r.tagEl.classList.add('mine'); r.dragon.group.rotation.set(0, r.yaw, 0); r.dragon.play('roar', 1.2); }
      suck = null; empty = false; spawnAt = now + 6; snd.sfx('win'); snd.sfx('roar', .6); armyLabel(); hint(`You control ${n} ${n === 1 ? 'dragon' : 'dragons'}${souls > n ? `, ${souls} in all` : ''}. Pick a fight and they attack.`, 6);
    }
  }
  const foe = battle && !battle.over && !battle.r.orb ? battle.r : null;
  for (const [i, r] of army.entries()) {
    r.out = Math.min(1, (r.out ?? 1) + dt * 1.3); let x, z, y; if (foe) { const a = i / army.length * 6.283 + now * .25, l = foe.r + r.r + 2 + (i % 3) * 5; x = foe.pos.x + Math.sin(a) * l; z = foe.pos.z + Math.cos(a) * l; y = foe.pos.y; } else { const god = isBoss(r.data), side = i % 2 ? 1 : -1, w = god ? P.r + 24 + (i >> 1) * 16 : P.r + 9 + (i >> 1) % 4 * 8, f = god ? 26 + i * 7 : 4 + (i >> 3) * 13, s = Math.sin(P.yaw), c = Math.cos(P.yaw); x = P.pos.x + s * f + c * w * side; z = P.pos.z + c * f - s * w * side; y = P.pos.y; }
    const l = Math.hypot(x - r.pos.x, z - r.pos.z), up = foe ? foe.fly || i % 3 === 2 : P.fly; if (l > 240) { r.pos.set(x, Math.max(y, height(x, z)) + 6, z); r.out = 0; continue; } r.fly = up || l > 45 || (r.stuck && l > 10); r.stuck = false; r.vy = clamp((Math.max(y, height(r.pos.x, r.pos.z)) + (up ? 3 + (i % 4) * 2.5 : 7) - r.pos.y) * 1.4, -20, 20);
    if (l > (r.going ? 2 : 6)) { r.going = true; r.face(x, z, dt, 6); r.move(Math.min(l * 1.8, 42), dt); } else { r.going = false; const q = foe || P; r.face(foe ? q.pos.x : r.pos.x + Math.sin(P.yaw), foe ? q.pos.z : r.pos.z + Math.cos(P.yaw), dt, 5); r.move(0, dt); }
    r.sync(dt); const g = r.dragon.group; g.scale.setScalar(Math.max(.001, r.out)); g.visible = seen(r); if (g.visible) { r.dragon.update(dt, { speed: Math.abs(r.v), turn: r.turn, battle: !!foe, air: r.air > .1 ? r.air : 0, climb: r.climb }); if (Math.random() < dt * 1.5) fx.emit(r.center(), 1, { c: 0xe0c0ff, c2: 0x8030ff, speed: 1, size: .5, life: 1, r: r.r, grav: -1 }); }
  }
  if (foe && P.f && now > biteAt) {
    const near = army.filter(r => dist(r, foe) < foe.r + r.r + 16); if (near.length) { biteAt = now + (STORE ? .8 : .3); const r = near[Math.random() * near.length | 0], L = TYPE[r.data.type].look; r.dragon.play(Math.random() < .5 ? 'claw' : 'breath', .7); const to = foe.center(); fx.beam(r.mouth, () => to, { a: 0xffffff, b: L.glow, w: .28, dur: .3 }); fx.burst(to, L.glow, L.tip, .5); snd.sfx('hit', .5); gunHit(foe, STORE ? .05 + .05 * army.length : (isBoss(r.data) ? 3 : 1.2) * (1 + souls / 25), false); }
  }
}
function armyLabel() { $('control').querySelector('span').textContent = souls ? `Army ${souls}` : 'Control'; $('team').hidden = !souls; }
/** Sends one dragon back to the wild where it stands. A second copy of a god that is already out there leaves the valley instead. */
function release(r) {
  army.splice(army.indexOf(r), 1); souls--; fx.burst(r.center(), 0xe8d0ff, 0x8030ff, .7); if (isBoss(r.data) && rivals.some(q => q.data.type === r.data.type && !q.dying)) return r.gone();
  r.tagEl.classList.remove('mine'); r.dragon.group.scale.setScalar(1); r.out = 1; r.taken = r.angry = r.bold = r.going = r.stuck = false; r.fly = false; r.vy = 0; r.home = V(r.pos.x, 0, r.pos.z); rivals.push(r); grace = Math.max(grace, 9); huntAt = Math.max(huntAt, now + 30);
}
function freeArmy() { const n = souls; if (!n) return hint('You are not controlling any dragons.', 3); if (battle) return hint('Finish the fight first.', 3); for (const r of [...army]) release(r); souls = 0; armyLabel(); snd.sfx('holy'); hint(`You removed ${n} ${n === 1 ? 'dragon' : 'dragons'} from your team.`, 4); }
function teamMenu() {
  if (!P || P.dying || !(mode === 'play' || teaming)) return; if (battle || suck) return hint(battle ? 'Finish the fight first.' : 'Wait until they are all in.', 2); mode = 'settings'; teaming = true; keys.clear(); stick.x = stick.y = 0;
  const done = f => () => { f(); armyLabel(); snd.sfx('ui'); teamMenu(); };
  ui.team(army, souls - army.length, { onRemove: r => { const i = army.indexOf(r); if (i < 0) return; done(() => release(r))(); const b = document.querySelectorAll('.team button'); b[Math.min(i, b.length - 1)]?.focus({ preventScroll: true }); }, onInside: done(() => { souls = army.length; }), onAll: () => { teamClose(); freeArmy(); }, onClose: teamClose });
}
let teaming = false; function teamClose() { teaming = false; ui.close(); mode = 'play'; }

// The Omega Gun: always at the owner's side. It charges, then fires one beam as long as the world and turns it full circle.
// Every dragon it passes is gone, gods and shields included, near or far, on the ground or in the air.
const OM = { fire: 1.1, turn: 3.6, end: 5.6, cd: 1 }; let om = null, omAt = 0, omCam = 0; const omGuns = new Map();
function omGun(b) {
  if (omGuns.has(b)) return omGuns.get(b); for (const [k, g] of omGuns) if (k !== P && k !== M) { scene.remove(g); g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); omGuns.delete(k); }
  const g = makeOmega(); g.lift = 0; scene.add(g); omGuns.set(b, g); return g;
}
function fireOmega() {
  if (mode !== 'play' || !P || P.dying || train || om || bl || suck || orb || battle?.over) return; if (rail) return hint('Wait for the black hole to finish.', 2); if (battle?.mind) return hint('Finish the mind control first.', 2); if (now < omAt) return hint(`The Omega Gun is recharging: ${Math.ceil(omAt - now)} seconds.`, 2);
  if (!rivals.some(r => !r.dying)) return hint(empty ? 'The dragons are gone. Call them back from Hack (J).' : 'No dragons yet. Give them a moment.', 3);
  getUp(); const L = lead(), r = battle?.r; om = { t: 0, a: 0, yaw: r ? Math.atan2(r.pos.x - L.pos.x, r.pos.z - L.pos.z) - .5 : view.yaw, by: [P, M].filter(b => uses(b)), dir: V(0, 0, 1), n: 0, gods: 0, got: 0 }; omAt = now + OM.end + OM.cd; snd.sfx('railcharge'); for (const b of om.by) b.dragon.play('roar', OM.fire); hint('Omega Gun charging...', 2);
}
function omegaKill(r) {
  if (r.dying || r.taken || !rivals.includes(r)) return; const O = om, god = isBoss(r.data), far = dist(r, P) > 170; O.n++; if (god) O.gods++; if (chase === r) chase = null; if (intent?.r === r && battle?.r !== r) intent = null; if (mintent?.r === r && battle?.r !== r) mintent = null;
  if (!far) { const c = r.center(); fx.burst(c, 0xffffff, TYPE[r.data.type].look.glow, god ? 1.4 : .6); if (god || O.n % 3 === 0) ui.pop(c, '∞', 'inf'); }
  if (battle?.r === r) { if (!battle.over) { r.f.hp = 0; after(r, { ko: true }); } return; }
  O.got += St.win(S, r.data).crystals; r.fly = false; if (far) { if (god) bossAt[r.data.type] = now + 60; r.gone(); rivals.splice(rivals.indexOf(r), 1); } else r.dying = now;
}
function omegaStep(dt) {
  const q = $('omega'); q.lastChild.style.transform = `scaleY(${clamp((omAt - now) / (OM.end + OM.cd), 0, 1).toFixed(3)})`; q.classList.toggle('on', !!om); const O = om; let power = 0;
  if (O) {
    const t0 = O.t; O.t += dt; if (rail || P.dying) { om = null; return; } power = clamp(O.t / OM.fire, 0, 1) * clamp((OM.fire + OM.turn + .3 - O.t) / .4, 0, 1); const was = O.a, f = clamp((O.t - OM.fire) / OM.turn, 0, 1); O.a = f * 6.2832; const y = O.yaw + O.a; O.dir.set(Math.sin(y), -.012, Math.cos(y)).normalize();
    if (t0 < OM.fire && O.t >= OM.fire) { snd.sfx('sky'); snd.sfx('nuke'); hint('OMEGA GUN!', 2); for (const b of O.by) { b.dragon.play('special', OM.turn); fx.titanBeam(() => omGun(b).tip.getWorldPosition(V()), () => O.dir, OM.turn + .15, 8 * clamp(Math.sqrt(b.size) * b.dragon.height / 5, .6, 3) * 1.7, 900, [0xffffff, 0xffa818, 0x50e8ff, 0x1890ff, 0xff60c8, 0xff1888]); } fx.ring(P.center(), 0xffffff, 0xffb030, 26, 1.1); }
    if (O.t < OM.fire) for (const b of O.by) fx.emit(omGun(b).tip.getWorldPosition(V()), 5, { c: 0xffffff, c2: Math.random() < .5 ? 0x40e8ff : 0xff40b0, speed: 4, size: .7, life: .35, r: 1.4 });
    if (!calm && O.t < OM.fire + OM.turn) { view.yaw = wrap(view.yaw + clamp(wrap(y - view.yaw), -1, 1) * Math.min(1, dt * 7)); usedYaw = now; }   // the camera turns with the beam, so it never sweeps across the lens
    if (f > 0 && was < 6.2832) { const L = lead().pos; for (const r of [...rivals]) { const a = ((Math.atan2(r.pos.x - L.x, r.pos.z - L.z) - O.yaw) % 6.2832 + 6.2832) % 6.2832; if (f === 1 || (a <= O.a + .06 && a >= was - .25)) omegaKill(r); if (om !== O) return; } }
    if (t0 < OM.fire + OM.turn && O.t >= OM.fire + OM.turn) { snd.sfx('win'); if (O.got) { St.save(S); ui.gems(S.crystals); if (!battle && P.stage !== stageOf(P.data)) P.body(); } spawnAt = Math.max(spawnAt, now + 4); grace = Math.max(grace, 9); if (!battle) hint(`The Omega Gun destroyed ${O.n} ${O.n === 1 ? 'dragon' : 'dragons'}${O.gods ? `, ${O.gods} of them ${O.gods === 1 ? 'a god' : 'gods'}` : ''}: ${fmt(O.got)} diamonds.`, 6); }
    if (O.t >= OM.end) om = null;
  }
  for (const b of [P, M]) {
    if (!b) continue; const g = omGun(b), h = b.dragon.height, mine = O && O.by.includes(b), s = Math.sin(b.yaw), c = Math.cos(b.yaw), k = h * (.17 + .2 * (g.lift += ((mine && O.t < OM.fire + OM.turn + .3 ? 1 : 0) - g.lift) * Math.min(1, dt * 6)));
    g.visible = !P.dying && !P.obj && !bed && !train && !rail && mode === 'play'; g.position.set(b.pos.x - c * h * (.72 - .72 * g.lift), b.dragon.group.position.y + h * (.78 + .75 * g.lift) + Math.sin(now * 1.9 + (b === M)) * h * .025, b.pos.z + s * h * (.72 - .72 * g.lift));
    if (mine && O.t < OM.end - .8) g.lookAt(g.position.clone().add(O.dir)); else g.rotation.set(0, b.yaw, 0); g.scale.setScalar(k); g.spin(dt, mine ? power : 0); g.updateMatrixWorld(true);
  }
}
// The Infinity Blaster: a golden cannon rises over the shoulder and fires one homing bullet. The blast does infinite damage, shields or not.
// Mid-fight it goes for the rival; otherwise for the War God, who is dragged into view from anywhere on the map; otherwise for the nearest dragon.
const BL = { fire: .7, end: 1.6, cd: STORE ? 18 : 1.8, reach: STORE ? 32 : 160 }; let bl = null, blAt = 0; const blGuns = new Map();
function blGun(b) {
  if (blGuns.has(b)) return blGuns.get(b); for (const [k, g] of blGuns) if (k !== P && k !== M) { scene.remove(g); g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); blGuns.delete(k); }
  const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: 0xe8b040, metalness: .75, roughness: .28 }), dark = new THREE.MeshStandardMaterial({ color: 0x1a1a22, metalness: .7, roughness: .4 }), glow = new THREE.MeshStandardMaterial({ color: 0x401470, emissive: 0x7020e0, emissiveIntensity: .55, metalness: .3, roughness: .2 });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; }, tube = (a, c, l) => new THREE.CylinderGeometry(a, c, l, 24).rotateX(Math.PI / 2);
  add(tube(.2, .24, 1.7), dark, 0, 0, .5); add(tube(.34, .3, .28), gold, 0, 0, 1.4); add(tube(.36, .4, .7), gold, 0, 0, -.45); add(new THREE.SphereGeometry(.34, 24, 16), glow, 0, 0, -.9); for (const z of [.1, .5, .9]) add(new THREE.TorusGeometry(.25, .05, 10, 28), glow, 0, 0, z);
  for (const x of [-.24, .24]) add(new THREE.TorusGeometry(.22, .07, 12, 30), gold, x, .56, -.35); add(new THREE.BoxGeometry(.1, .3, .3), dark, 0, .36, -.35); scene.add(g); g.visible = false; blGuns.set(b, g); return g;
}
function fireBlaster() {
  if (mode !== 'play' || !P || P.dying || battle?.over || bl || suck || orb) return; if (rail) return hint('Wait for the black hole to finish.', 2); if (now < blAt) return hint(`The ${STORE ? 'Star' : 'Infinity'} Blaster is recharging: ${Math.ceil(blAt - now)} seconds.`, 2);
  const war = !STORE && rivals.find(r => r.data.type === 'wargod' && !r.dying), r = battle?.r || war || target(150); if (!r || r.dying) return hint(!STORE && empty ? 'The dragons are gone. Call them back from Hack (J).' : 'No dragon to aim at yet. Give them a moment.', 3);
  if (!STORE && r === war && !battle && dist(r, P) > 80) { const l = P.r + 46; r.pos.set(P.pos.x + Math.sin(P.yaw) * l, 0, P.pos.z + Math.cos(P.yaw) * l); r.pos.y = Math.max(P.pos.y, height(r.pos.x, r.pos.z)) + 8; r.fly = true; r.v = r.vy = 0; r.angry = false; r.sync(.01); fx.nova(r.center, 0xffe0a0, 0xa040ff, 12); }
  bl = { t: 0, r, by: [P, M].filter(b => uses(b)) }; blAt = now + BL.cd; view.yaw = Math.atan2(r.pos.x - P.pos.x, r.pos.z - P.pos.z); usedYaw = now; snd.sfx('railcharge'); hint(`${STORE ? 'Star' : 'Infinity'} Blaster locked on to ${isBoss(r.data) ? 'the ' : ''}${r.data.name}.`, 2);
}
function blasterStep(dt) {
  const q = $('blaster'); q.lastChild.style.transform = `scaleY(${clamp((blAt - now) / BL.cd, 0, 1).toFixed(3)})`; q.classList.toggle('on', !!bl); if (!bl) return; const B = bl, r = B.r, t0 = B.t; B.t += dt;
  if (rail || P.dying || !rivals.includes(r)) { for (const b of B.by) blGun(b).visible = false; bl = null; return; }
  const up = clamp(B.t / .35, 0, 1) * clamp((BL.end - B.t) / .3, 0, 1), aim = r.center(), kick = B.t > BL.fire ? Math.exp((BL.fire - B.t) * 7) : 0; if (!r.dying && !battle) { r.v = 0; r.vy = 0; }
  for (const b of B.by) {
    const g = blGun(b), h = b.dragon.height, s = Math.sin(b.yaw), c = Math.cos(b.yaw), k = h * .34; if (B.t < BL.fire + .3) b.face(aim.x, aim.z, dt, 9); g.visible = up > .01; g.position.set(b.pos.x + c * h * .5 + s * h * .15, b.pos.y + h * (.7 + .5 * up), b.pos.z - s * h * .5 + c * h * .15); g.lookAt(aim); g.translateZ(-kick * k * .8); g.scale.setScalar(Math.max(.001, k * up));
    const tip = () => g.localToWorld(V(0, 0, 1.6)); if (B.t < BL.fire) fx.emit(tip(), 3, { c: 0xffe9a0, c2: 0xa040ff, speed: 2, size: .5 * b.size + .2, life: .3 });
    if (t0 < BL.fire && B.t >= BL.fire) { const from = tip(); b.dragon.play('roar', .8); if (b === B.by[0]) snd.sfx('sky'); fx.burst(from, 0xffffff, 0xffb030, .9); fx.shot(() => from, () => r.center(), { a: 0xffe08a, b: 0x9a30ff, size: 1.3 * Math.max(.6, Math.min(3, b.size)), speed: Math.max(75, from.distanceTo(aim)), lift: 0, trail: 12, hit: b === B.by[0] ? () => blasterHit(r) : null }); }
  }
  if (B.t >= BL.end) { for (const b of B.by) blGun(b).visible = false; bl = null; }
}
function blasterHit(r) {
  if (mode !== 'play' || rail || r.dying || r.taken || r.orb || !rivals.includes(r)) return; if (STORE) { const c = r.center(); snd.sfx('nuke'); fx.nova(() => c, 0xfff0c0, 0x9a30ff, 18); fx.nuke(c, V(c.x - P.pos.x, 0, c.z - P.pos.z), 10); return gunHit(r, K.BIG.blaster); } const at = r.center(), L = rivals.filter(q => q === r || (!q.dying && !q.orb && !q.taken && q.center().distanceTo(at) < BL.reach)); let got = 0, n = 0;
  snd.sfx('nuke'); fx.nova(() => at, 0xfff0c0, 0x9a30ff, 26); fx.nuke(at, V(at.x - P.pos.x, 0, at.z - P.pos.z), 16); fx.shake = calm ? 0 : .8; wideT = now + 2;
  for (const q of L) { ui.pop(q.center(), '∞', 'inf'); if (chase === q) chase = null; if (q === battle?.r) continue; n++; q.fly = false; q.dying = now; got += St.win(S, q.data).crystals; }
  if (got) { St.save(S); ui.gems(S.crystals); if (!battle && P.stage !== stageOf(P.data)) P.body(); } hint(`${STORE ? '' : 'Infinite damage! '}${isBoss(r.data) ? 'The ' : ''}${r.data.name} is gone${n > (battle ? 0 : 1) ? `, with ${L.length - 1} more in the blast` : ''}.`, 5);
  if (battle && !battle.over && L.includes(battle.r)) { battle.r.f.hp = 0; after(battle.r, { ko: true }); }
}

// Time Stop: everything but you, your mini and your team stands still. While it lasts, each press makes every dragon near you hit itself.
// An ordinary dragon is beaten by one blow. A god, and the dragon you are fighting, needs three.
const TS = { hold: 20, cd: 6, reach: 200, blows: 2, gap: 1.2 }; let timeAt = 0;
function timeStop() {
  if (mode !== 'play' || !P || P.dying || battle?.over) return; if (paused) return selfHit(); if (rail || suck || battle?.r.orb || battle?.mind) return hint(battle?.mind ? 'Finish Mind Control first.' : 'Finish your attack first.', 2);
  if (now < timeAt) return hint(`Time Stop is recharging: ${Math.ceil(timeAt - now)} seconds.`, 2); paused = { until: now + TS.hold, next: now + .4 }; document.body.classList.add('paused'); $('warn').hidden = true; for (const r of rivals) r.blows = 0;
  if (battle) { battle.act = null; const r = battle.r; r.dash = r.beam = r.shove = r.hole = r.rays = r.bits = null; } P.dragon.play('roar', 1); fx.nova(P.center, 0xb8d8f0, 0x3070c0, 13); snd.sfx('implode'); hint('Time is paused! Now press Hit self.', 6);
}
function timeOver() {
  if (!paused) return; paused = null; timeAt = now + TS.cd; document.body.classList.remove('paused'); if (battle && !battle.over) { battle.next = now + 1.5; battle.r.power = Math.max(battle.r.power || 0, now + 2.5); } if (mode === 'play') { snd.sfx('holy'); if (!battle?.over) hint('Time is moving again.', 2.5); }
}
function selfHit() {
  if (now < paused.next) return; const L = rivals.filter(r => !r.dying && !r.taken && !r.orb && dist(r, P) < TS.reach).sort((a, b) => dist(a, P) - dist(b, P)); if (!L.length) return hint('No dragon close enough.', 2);
  paused.next = now + TS.gap; paused.until = Math.max(paused.until, now + 1); let got = 0, n = 0; for (const r of L) { r.moving = now + .85; r.dragon.play('claw', .62); }
  fx.after(.34, () => {
    if (mode !== 'play' || rail) return; let show = low ? 6 : 12; snd.sfx('hit'); snd.sfx('boom', .6); if (!calm) fx.shake = Math.max(fx.shake, .35);
    for (const r of L) {
      if (r.dying || r.taken || !rivals.includes(r)) continue; const f = battle?.r === r ? r.f : null, blow = r.blows = (r.blows || 0) + 1, g = TYPE[r.data.type].look, c = r.head(); if (show-- > 0) { fx.burst(c, g.glow, 0xffffff, .9); ui.pop(c, f ? fmt(Math.ceil(f.max / TS.blows)) : 'Ouch!', 'crit'); }
      if (f) { if (battle.over) continue; r.dragon.flash = 1; f.hp = blow >= TS.blows ? 0 : Math.max(0, f.hp - Math.ceil(f.max / TS.blows)); after(r, { ko: f.hp <= 0 }); continue; }
      if (isBoss(r.data) && blow < TS.blows) { r.dragon.flash = 1; continue; } r.dying = now; r.fly = false; n++; if (chase === r) chase = null; if (intent?.r === r) intent = null; if (mintent?.r === r) mintent = null; got += St.win(S, r.data).crystals;
    }
    if (n) { St.save(S); ui.gems(S.crystals); if (!battle && P.stage !== stageOf(P.data)) P.body(); hint(`${n} beat ${n === 1 ? 'itself' : 'themselves'}: ${fmt(got)} diamonds.`, 4); } else if (!battle?.over) hint('They hit themselves! Press again.', 3);
  });
}
function timeStep() { if (paused && (now > paused.until || rail || P?.dying)) timeOver(); const b = $('time'); b.classList.toggle('on', !!paused); b.lastChild.style.transform = `scaleY(${(paused ? (paused.until - now) / TS.hold : clamp((timeAt - now) / TS.cd, 0, 1)).toFixed(3)})`; const t = paused ? 'Hit self' : 'Time'; if (b.children[1].textContent !== t) b.children[1].textContent = t; }

// Mind Control: take over the dragon you are fighting. The move keys steer it, the attack buttons make it hit wild dragons for you,
// and a second press before time runs out makes it join the team for good.
const MC = { hold: 25, cd: 6, far: 200 }; let mindAt = 0;
function mindControl() {
  if (mode !== 'play' || !battle || battle.over || P.dying || rail || battle.r.orb) return battle ? null : hint('Start a fight first, then take over its mind.', 3); const r = battle.r; if (battle.mind) return mindJoin(r); if (paused) return hint('Time is paused. Wait until it moves again.', 2);
  if (now < mindAt) return hint(`Mind Control is recharging: ${Math.ceil(mindAt - now)} seconds.`, 2); battle.mind = { until: now + MC.hold, ring: 0 }; battle.act = null; r.dash = r.beam = r.shove = null; $('warn').hidden = true; intent = mintent = goal = null;
  P.dragon.play('roar', 1); for (let i = 0; i < 4; i++) fx.after(i * .12, () => battle && fx.beam(() => P.head(), () => r.head(), { a: 0xf0c8ff, b: 0x9020ff, w: .22, dur: .5 })); fx.nova(() => r.head(), 0xf4d8ff, 0x9020ff, 7); snd.sfx('holy'); snd.sfx('suck');
  hint(`You control ${isBoss(r.data) ? 'the ' : ''}${r.data.name}! Press again to keep it.`, 7);
}
function mindJoin(r) {
  mindAt = now + MC.cd; endBattle(); rivals.splice(rivals.indexOf(r), 1); if (isBoss(r.data)) bossAt[r.data.type] = now + 60; r.out = 1; r.angry = r.bold = r.going = false; r.tagEl.classList.add('mine'); army.unshift(r); souls++; armyLabel(); r.dragon.play('roar', 1.2); fx.nova(r.center, 0xf4d8ff, 0x9020ff, 10); snd.sfx('win'); hint(`${isBoss(r.data) ? 'The ' : ''}${r.data.name} joined your team.`, 5);
}
function mindHit(key) {
  const T = battle.mind, r = battle.r; if (key === 'guard' || T.hit || now < (T.busy || 0)) return; const q = rivals.filter(v => v !== r && !v.dying && !v.taken && !v.orb && !isBoss(v.data) && dist(v, r) < 150).sort((a, b) => dist(a, r) - dist(b, r))[0];
  if (!q) return hint('No other wild dragon close enough to attack.', 2); T.hit = { q, key: key === 'sky' ? 'claw' : key }; T.free = dist(q, P) + 20;
}
function mindStep(r, dt) {
  const T = battle.mind, h = r.dragon.height; if (now > T.until) { battle.mind = null; mindAt = now + MC.cd; battle.next = now + 1.5; r.power = Math.max(r.power || 0, now + 3); return hint(`${r.data.name} broke free!`, 3); }
  const x = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft')) + stick.x, y = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown')) - stick.y, m = Math.min(1, Math.hypot(x, y)), up = keys.has(' ') - keys.has('c'), top = 13 + r.dragon.scale * 6; let speed = 0;
  if (up > 0) r.fly = true; r.vy = r.fly ? up * 14 : 0; if (r.fly && up < 0 && r.pos.y - height(r.pos.x, r.pos.z) < 1) r.fly = false;
  if (T.hit && (T.hit.q.dying || !rivals.includes(T.hit.q))) T.hit = null;
  if (m > .15) { T.hit = null; const a = view.yaw + Math.atan2(-x, y); r.face(r.pos.x + Math.sin(a), r.pos.z + Math.cos(a), dt, 7); speed = top * m; }
  else if (T.hit) {
    const { q, key } = T.hit, reach = r.r + q.r + (key === 'claw' ? 2 : 16), e = r.face(q.pos.x, q.pos.z, dt, 8); if (q.fly || q.pos.y > r.pos.y + 6) { r.fly = true; r.vy = clamp((q.pos.y - r.pos.y) * 2, -14, 14); } q.v = 0;
    if (dist(r, q) > reach) speed = top * 1.6; else if (e < .6) { T.hit = null; T.busy = now + 1; const t = TYPE[r.data.type], L = t.look; r.dragon.play(key === 'special' ? 'special' : key, key === 'claw' ? .62 : 1.2); snd.attack(key, t); let done = false; fx.cast(key, t.special.kind, { m: r.mouth, b: r.center, t: q.center, yaw: () => r.yaw, size: r.dragon.scale }, L.glow, L.tip, () => { if (!done) { done = true; sweep(v => v === q, null, 'mind'); } }); }
  }
  r.move(speed, dt); const d = dist(r, P), far = Math.max(MC.far, T.hit ? T.free : 0); if (d > far) { r.pos.x = P.pos.x + (r.pos.x - P.pos.x) / d * far; r.pos.z = P.pos.z + (r.pos.z - P.pos.z) / d * far; } push(P, r);
  if (now > T.ring) { T.ring = now + .5; const c = r.head(); fx.ring(V(c.x, c.y + h * .12, c.z), 0xf4d8ff, 0x9020ff, 1 + h * .16, .7); } if (Math.random() < dt * 14) fx.emit(r.head(), 1, { c: 0xf0c8ff, c2: 0x8020ff, speed: 1.5, size: .5, life: .9, grav: -2, r: .8 });
}
function mindUi() { const b = $('mind'), T = battle?.mind; b.classList.toggle('on', !!T); b.lastChild.style.transform = `scaleY(${(T ? (T.until - now) / MC.hold : clamp((mindAt - now) / MC.cd, 0, 1)).toFixed(3)})`; const t = T ? 'Keep it' : 'Mind'; if (b.children[1].textContent !== t) b.children[1].textContent = t; }

// The laser pistol: tap or hold. The beam is instant and stops at the first dragon, hill, tree or floating mountain in its way.
function laserStep(b, dt, can) {
  const D = b.dragon, want = can && firing('r') && !rail, r = target(K.LASER.reach), fwd = V(Math.sin(b.yaw), 0, Math.cos(b.yaw)), at = r && !r.dying ? r.center() : b.center().addScaledVector(fwd, 90); if (want) b.armFor = now + .7; D.aimPistol(dt, b.armFor > now ? at : b.center().addScaledVector(fwd, 60), b.armFor > now); if (b === lead()) $('laser').classList.toggle('on', want);
  if (!want || now < b.laserAt || D.armUp < .55) return; b.laserAt = now + 1 / K.LASER.rate; D.pistolKick = 1; if (b === lead() || uses(M) !== uses(P)) snd.sfx('laser');
  const m = D.pistolTip.getWorldPosition(V()), d = at.clone().sub(m), far = Math.min(d.length(), K.LASER.reach), p = m.clone(), q = V(); d.normalize(); let struck = null;
  for (let l = 2; l < far + 1; l += .8) { p.copy(m).addScaledVector(d, l); struck = rivals.find(v => !v.dying && v.center().distanceTo(p) < v.r * .8); if (struck) break; const g = height(p.x, p.z); if (p.y <= Math.max(0, g)) break; q.copy(p); if (p.y - g < 9) pushOut(q, .1); world.pushIsles(q, .1); if (l > 5 && q.distanceToSquared(p) > 1e-4) break; }
  fx.laser(m, p.clone(), STORE ? 1 : 2.6); if (!STORE) for (const s of [1, -1]) { const o = V(d.z, 0, -d.x).multiplyScalar(s * b.size * .7); fx.ray(m.clone().add(o), p.clone().add(o)); } if (struck && (!battle || struck === battle.r)) gunHit(struck, K.LASER.mult);
}

// The head gun: hold to fire. Every round kills, and it is the one weapon that cuts through a rival god's shield. It goes for them first.
let slaySound = 0;
function slayStep(b, dt, can) {
  const D = b.dragon, fire = can && firing('v') && !rail, g = boss(), r = battle?.r || (g && !g.dying && g.pos.distanceTo(P.pos) < 130 && !(target(40) && g.pos.distanceTo(P.pos) > 60) ? g : target(K.SLAYER.reach)), at = r && !r.dying ? r.center() : D.slayerTip.getWorldPosition(V()).addScaledVector(V(Math.sin(b.yaw), 0, Math.cos(b.yaw)), 60); D.aimSlayer(dt, at, fire); if (b === lead()) $('slayer').classList.toggle('on', fire);
  if (!fire || now < b.slayAt) return; b.slayAt = now + 1 / K.SLAYER.rate; if (now > slaySound) { slaySound = now + .09; snd.sfx('slayer'); }
  const w = r ? r.r * .4 : 1.5; fx.tracer(D.slayerTip.getWorldPosition(V()), at.clone().add(V((Math.random() - .5) * w, (Math.random() - .5) * w, (Math.random() - .5) * w)));
  if (!r || r.dying || !rivals.includes(r)) return; if (STORE) return gunHit(r, K.BIG.slay, true); if (!battle && !isBoss(r.data)) return sweep(q => q === r, null, 'slay'); if (!battle) begin(r); if (battle?.r !== r || battle.over) return;
  if (!STORE) ammoHit([r]); const h = K.slay(r.f); r.dragon.flash = Math.max(r.dragon.flash, .35); ui.pop(at.add(V((Math.random() - .5) * 3, r.dragon.height * .25, 0)), h.dmg === Infinity ? '∞' : fmt(h.dmg), h.dmg === Infinity ? 'inf' : ''); after(r, h);
}

// The tail sniper: the tail curls up, one instant plasma beam flies out, and it bursts on the first thing it touches. Anything in the burst dies.
const SN = { fire: .42, end: .95 };
function snipeStep(b, dt, can) {
  if (b.snipe && (P.dying || rail)) b.snipe = null; const fwd = V(Math.sin(b.yaw), 0, Math.cos(b.yaw));
  if (!b.snipe && can && firing('t') && !rail && !b.sky && now >= b.snipeAt) {
    const foes = battle ? [battle.r] : rivals.filter(r => !r.dying && r.pos.distanceTo(P.pos) < K.SNIPE.reach).sort((x, y) => (y === chase) - (x === chase) || dist(x, P) - dist(y, P)), r = (who === 'both' && b === M && foes[1]) || foes[0];   // together they pick different targets
    b.snipe = { t: 0, r, at: r ? r.center() : b.center().addScaledVector(fwd, 120) }; b.snipeAt = now + K.SNIPE.cd; snd.sfx('spin');
  }
  const T = b.snipe, D = b.dragon; if (b === lead()) { const q = $('snipe'); q.lastChild.style.transform = `scaleY(${clamp((b.snipeAt - now) / K.SNIPE.cd, 0, 1).toFixed(3)})`; q.classList.toggle('on', !!T); }
  if (!T) return D.aimRifle(dt, b.center().addScaledVector(fwd, -30).add(V(0, 9, 0)), 0, 0);
  const t0 = T.t; T.t += dt; if (T.r && !T.r.dying && rivals.includes(T.r)) T.at.copy(T.r.center()); D.aimRifle(dt, T.at, T.t < SN.end - .25 ? 1 : 0, T.t < SN.fire ? T.t / SN.fire : 0);
  if (t0 < SN.fire && T.t >= SN.fire) {
    const m = D.rifleTip.getWorldPosition(V()), d = T.at.clone().sub(m).normalize(), p = m.clone(), q = V();
    for (let l = 5; l < 420; l += 1.2) { p.copy(m).addScaledVector(d, l); const g = height(p.x, p.z); if (p.y <= Math.max(0, g) || rivals.some(r => !r.dying && r.center().distanceTo(p) < r.r)) break; q.copy(p); if (p.y - g < 9) pushOut(q, .2); world.pushIsles(q, .2); if (q.distanceToSquared(p) > 1e-4) break; }
    snd.sfx('snipe'); fx.snipe(m, p.clone(), STORE ? 1 : 2.6); const inside = r => r.center().distanceTo(p) < K.SNIPE.blast; if (STORE) { if (T.r && inside(T.r)) gunHit(T.r, K.BIG.snipe); } else { if (battle && inside(battle.r)) gunHit(battle.r, Infinity); } sweep(inside, null, 'snipe');
  }
  if (T.t >= SN.end) b.snipe = null;
}

// Sky Plasma: leap into the air, then a plasma blast that kills everything in its path, whichever dragon fires it.
const SK = { fire: 1.1, stop: 3, end: 3.3, r: STORE ? 13 : 32, len: STORE ? 300 : 600, w: STORE ? 4.5 : 10 }, skies = () => P?.sky || M?.sky, VIOLET = [0xffe6ff, 0xb020ff, 0xd060ff, 0x5010e0, 0xe080ff, 0x7020ff];
function skyPlasma() {
  const on = [P, M].filter(b => b && uses(b)), able = on.filter(b => !b.sky && now >= b.skyAt); if (P.dying || (P.f && K.on(P.f, 'stun', now))) return;
  if (!able.length) return on.some(b => b.sky) ? null : hint(`Sky Plasma is recharging: ${Math.ceil(Math.min(...on.map(b => b.skyAt)) - now)} seconds.`, 2);
  for (const b of able) { const r = target(110); b.sky = { t: 0, r, n: 0, air: b.fly, y: b.pos.y + 15, at: r ? r.center() : V(b.pos.x + Math.sin(b.yaw) * 60, 0, b.pos.z + Math.cos(b.yaw) * 60), dir: V(0, 0, 1) }; if (!r) b.sky.at.y = Math.max(0, height(b.sky.at.x, b.sky.at.z)) + 1; b.skyAt = now + SKY.cd; fx.ring(V(b.pos.x, b.pos.y + .3, b.pos.z), 0xf0d0ff, 0xa040ff, 4 * b.dragon.scale * b.size + 1.5, .6); }
  intent = goal = mintent = null; snd.sfx('flap'); snd.sfx('railcharge'); if (able.includes(P)) { P.fly = true; lift = null; wingsUi(); }
}
function skyEnd(b) { if (!b.sky) return; const { air } = b.sky; b.sky = null; b.dragon.lookP = 0; if (!air) b.fly = false; if (b === P) wingsUi(); }
function skyStep(b, dt) {
  const T = b.sky, t0 = T.t, hit = t => t0 < t && T.t >= t; T.t += dt; if (P.dying || rail) return skyEnd(b);
  if (T.r && !T.r.dying && rivals.includes(T.r)) T.at.copy(T.r.center()); b.face(T.at.x, T.at.z, dt, 9); b.fly = true; b.vy += (clamp((T.y - b.pos.y) * 3, -8, 24) - b.vy) * Math.min(1, dt * 7);
  const m = b.mouth(); T.dir.copy(T.at).sub(m).normalize(); b.dragon.lookP = clamp(-Math.asin(T.dir.y) * 1.3, -.8, .9);
  if (T.t < SK.fire) for (let i = 0; i < 3; i++) { const v = V(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(); fx.emit(m.clone().addScaledVector(v, 4), 1, { c: 0xf0c0ff, c2: 0x9030ff, speed: 11, dir: v.negate(), spread: .02, size: .7, life: .34, drag: 0 }); }
  if (hit(SK.fire - .2)) b.dragon.play('special', 2.2);
  if (hit(SK.fire)) { snd.sfx('sky'); fx.titanBeam(() => b.mouth(), () => T.dir, SK.stop - SK.fire, SK.w, SK.len, VIOLET); }
  if (T.t > SK.fire + .2 && T.t < SK.stop && T.t > SK.fire + .2 + T.n * .25) { T.n++; gunHit(T.r, K.BIG.sky, false); const q = V(); sweep(r => { q.copy(r.center()).sub(m); const l = q.dot(T.dir); return l > 0 && l < SK.len && q.addScaledVector(T.dir, -l).length() < SK.r; }, T.r, true); }
  if (T.t >= SK.end) skyEnd(b);
}

/** The Divine dragon's guns are infinite for every rival caught in them, not only the one it aimed at. */
const blast = (p, aimed) => sweep(r => r.center().distanceTo(p) < K.GUN.blast, aimed);
function sweep(caught, aimed, any = false) {
  if (STORE) return;   // there, a shot hurts only the dragon it was aimed at
  if ((!any && !isGod(P.data)) || rail || mode !== 'play') return; let n = 0, got = 0; if (any === 'slay' || any === 'snipe') ammoHit(rivals.filter(r => !r.dying && !r.taken && r !== battle?.r && caught(r)));
  for (const r of [...rivals]) { if (r === aimed || r === battle?.r || r.dying || !caught(r)) continue; if (isBoss(r.data)) { if (!battle) gunHit(r, Infinity); continue; } r.dying = now; r.fly = false; n++; const w = St.win(S, r.data); ui.pop(r.center(), '∞', 'inf'); if (r.dragon.group.visible) fx.burst(r.center(), TYPE[r.data.type].look.glow, 0xffffff, 1); if (chase === r) chase = null; got += w.crystals; }
  if (n) { hint(any === 'mind' ? `Your puppet beat a wild dragon: ${fmt(got)} diamonds.` : any === 'snipe' || any === 'slay' || any === 'hack' ? `${any === 'hack' ? 'Crashed' : any === 'slay' ? 'Gunned down' : 'Sniped'} ${n} ${n === 1 ? 'dragon' : 'dragons'}: ${fmt(got)} diamonds.` : `The blast caught ${n} more ${n === 1 ? 'dragon' : 'dragons'}: ${fmt(got)} diamonds.`, 5); if (!battle && P.stage !== stageOf(P.data)) { P.body(); fx.nova(P.center, TYPE[P.data.type].look.tip, 0xffffff, 12); snd.sfx('roar', .9); } St.save(S); ui.gems(S.crystals); }
}

// ---------- the orbital railgun ----------
// Charge, fire from the mouth, then a black hole pulls in the whole valley except the player's dragon, collapses, and life grows back.
let rail = null; const RAIL = { fire: 1.5, open: 2, shut: 8, still: 11, done: 16 };
function fireRail() { if (suck) return; if (orb) return hint('Wait for the Orbit Cannon to finish.', 2);
  if (rail || !isGod(P.data)) return; const B = who === 'both' && M && now < P.railAt && now >= M.railAt ? M : lead(); if (now < B.railAt) return hint(`The railgun is recharging: ${Math.ceil(B.railAt - now)} seconds.`, 2);
  const foe = battle?.r || (chase && !chase.dying ? chase : null); if (foe) B.yaw = Math.atan2(foe.pos.x - B.pos.x, foe.pos.z - B.pos.z); if (battle) endBattle();
  const s = Math.sin(B.yaw), c = Math.cos(B.yaw); let top = B.pos.y; for (let d = 10; d <= 62; d += 4) top = Math.max(top, height(B.pos.x + s * d, B.pos.z + c * d));
  rail = { t: 0, by: B, at: V(B.pos.x + s * 58, top + 17, B.pos.z + c * 58), got: 0, gems: 0, from: P.data.level, taken: [] }; intent = goal = chase = null; spawnAt = Infinity; view.yaw = B.yaw; usedYaw = now;
  B.dragon.play('special', 3); B.dragon.gunOn = 1; snd.sfx('railcharge'); hint('Orbital Railgun charging.', 2);
}
// The World Orbit: any dragon can fire it. Planets circle the hole while it swallows the whole world, then everything explodes.
// The land grows back. The dragons do not, until they are called back or the player changes dragons.
let worldAt = 0, empty = false;
function fireWorld() {
  if (mode !== 'play' || !P || P.dying || battle?.over || rail || suck) return; if (orb || titans() || skies() || megas() || P.snipe || M.snipe) return hint('Finish your attack first.', 2); if (now < worldAt) return hint(`The World Orbit is recharging: ${Math.ceil(worldAt - now)} seconds.`, 2);
  if (battle) endBattle(); fill++; const B = lead(), s = Math.sin(B.yaw), c = Math.cos(B.yaw); let top = B.pos.y; for (let d = 10; d <= 62; d += 4) top = Math.max(top, height(B.pos.x + s * d, B.pos.z + c * d));
  const g = fx.orbit(); scene.add(g); rail = { t: 0, by: B, world: g, at: V(B.pos.x + s * 58, top + 24, B.pos.z + c * 58), got: 0, gems: 0, from: P.data.level, taken: [] }; intent = goal = chase = mintent = virus = null; spawnAt = Infinity; view.yaw = B.yaw; usedYaw = now; worldAt = now + 8;
  B.dragon.play('special', 3); snd.sfx('railcharge'); hint('World Orbit launched.', 2);
}
function worldOrbit(R, dt) {
  const g = R.world, f = clamp(R.t / RAIL.fire, 0, 1), e = f * f * (3 - 2 * f), h = R.by.dragon.height, crush = clamp((R.t - RAIL.shut + .8) / .8, 0, 1); g.visible = R.t < RAIL.shut; if (!g.visible) return;
  g.position.copy(orbHome(R.by)).lerp(R.at, e); g.position.y += Math.sin(f * Math.PI) * 10; g.scale.setScalar((h * .4 * (1 - e) + (15 + 9 * clamp((R.t - RAIL.open) / 5, 0, 1)) * e) * (1 - crush * .95)); g.star.visible = R.t < RAIL.open; g.spin(dt * (1.5 + R.t * .6)); if (f < 1) fx.emit(g.position, 5, { c: 0xfff0c0, c2: 0xff9030, speed: 3, size: 1.2, life: .7 });
}
function railStep(dt) {
  const w = $('world'); w.lastChild.style.transform = `scaleY(${clamp((worldAt - now) / 8, 0, 1).toFixed(3)})`; w.classList.toggle('on', !!rail?.world);
  if (!rail) return; const R = rail, B = R.by, t0 = R.t; R.t += dt; const hit = t => t0 < t && R.t >= t, m = B.mouth(); if (R.world) worldOrbit(R, dt);
  if (R.t < RAIL.open + .6) { B.v *= .8; B.dragon.lookP = clamp(Math.atan2(m.y - R.at.y, 50) * 1.4, -.8, .5); } else B.dragon.lookP *= .95;
  if (!R.world && R.t < RAIL.fire) for (let i = 0; i < 4; i++) { const v = V(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(); fx.emit(m.clone().addScaledVector(v, 5), 1, { c: 0x70e0ff, c2: 0xffe0a0, speed: 13, dir: v.negate(), spread: .02, size: .5, life: .36, drag: 0 }); }
  if (!R.world && hit(RAIL.fire)) { snd.sfx('railfire'); fx.beam(B.mouth, () => R.at, { a: 0xffffff, b: 0x48c8ff, w: .8, dur: 1.1 }); fx.burst(m, 0xc0f4ff, 0x48a8ff, 1.6); fx.shake = .6; B.v = -7; }
  if (hit(RAIL.open)) { snd.sfx('suck'); fx.nova(() => R.at, 0x9fe8ff, 0x5040ff, 9); fx.maw(R.at, R.world ? 8 : 5.5, RAIL.shut - RAIL.open, () => cam.position); hole.value.set(R.at.x, R.at.y, R.at.z, .001); hint(R.world ? 'The whole world is going in. Except you.' : 'Everything goes in. Except you.', 4); }
  if (R.t > RAIL.open && R.t < RAIL.shut) {
    hole.value.w = R.t - RAIL.open; fx.shake = Math.max(fx.shake, .1 + .1 * hole.value.w / 6); if (R.t > RAIL.open + 1.4) B.dragon.gunOn = .35;
    for (const r of [...rivals]) { r.taken ??= r.pos.clone().add(V(0, r.dragon.height * .4, 0)); const o = r.taken, e = pull(o.x, o.y, o.z), g = r.dragon.group; r.dying = r.dying || now; r.fly = false; fall(o.x, o.y, o.z, e, g.position); g.position.y -= r.dragon.height * .4 * (1 - e); g.scale.setScalar(Math.max(1e-3, 1 - e)); g.rotation.set(e * 5, r.yaw + e * 7, e * 3); r.pos.x = g.position.x; r.pos.z = g.position.z; r.dragon.group.visible = true; r.dragon.update(dt, { battle: true, air: Math.min(1, e * 6), climb: 1 }); if (e >= 1) swallow(r); }
    for (const c of [...chests]) { if (c.at) continue; c.home ??= c.pos.clone(); const o = c.home, e = pull(o.x, o.y, o.z); if (!c.isle) { fall(o.x, o.y, o.z, e, c.group.position); c.group.scale.setScalar(Math.max(1e-3, (1 - e) * 1.1)); c.group.rotation.x = e * 6; } if (e >= 1) { R.gems += St.openChest(S, c.golden); R.chests = (R.chests || 0) + 1; c.group.removeFromParent(); chests.splice(chests.indexOf(c), 1); chestAt.push([Infinity, c.golden]); } }
  }
  if (hit(RAIL.shut)) {
    for (const r of [...rivals]) swallow(r); hole.value.w = 99; if (R.world) { snd.sfx('nuke'); fx.nuke(R.at.clone(), V(Math.sin(B.yaw), 0, Math.cos(B.yaw)), 75); wideT = now + 5; for (let i = 0; i < 5; i++) fx.after(.3 + i * .25, () => fx.ring(V(R.at.x, Math.max(0, height(R.at.x, R.at.z)) + 2 + i * 3, R.at.z), 0xffe0a0, 0xff5a10, 120 + i * 60, 2.2)); } B.dragon.gunOn = 0; snd.sfx('implode'); const p = R.at; fx.beam(() => V(p.x, p.y + 320, p.z), () => V(p.x, Math.max(0, height(p.x, p.z)), p.z), { a: 0xffffff, b: 0x60b8ff, w: 3.4, dur: 1.5 });
    fx.nova(() => p, 0xffffff, 0x60c0ff, 34); const gy = Math.max(0, height(p.x, p.z)) + 1.5; for (let i = 0; i < 4; i++) fx.after(i * .16, () => fx.ring(V(p.x, gy, p.z), 0xd0f4ff, 0x4880ff, 60 + i * 22, 1.5)); fx.light(p, 0xa0e0ff, 900, 1.4); fx.shake = 1.1; ui.pop(p, '∞', 'inf'); St.save(S); ui.gems(S.crystals); ui.plate('me', P.data, null, now);
  }
  if (R.world && hit(RAIL.shut + 1.6)) { snd.sfx('win'); hint(`The whole world exploded. ${R.got} dragons are gone: ${fmt(R.gems)} diamonds.`, 5); } else if (hit(RAIL.shut + 1.6)) { snd.sfx('win'); const L = P.data.level; hint(`Swallowed ${R.got} ${R.got === 1 ? 'rival' : 'rivals'} and ${R.chests || 0} chests: ${fmt(R.gems)} diamonds.${L > R.from ? ` ${P.data.name} rose from level ${R.from} to ${L}.` : ''}`, 7); }
  if (R.t > RAIL.still) { hole.value.w = 0; grow.value = clamp((R.t - RAIL.still) / (RAIL.done - RAIL.still), 0, 1); }
  if (R.t >= RAIL.done) { grow.value = 1; B.dragon.lookP = 0; rail = null; if (R.world) { fx.drop(R.world); empty = true; hint('The world grew back. The dragons did not. Call them back from Hack (J).', 7); if (P.stage !== stageOf(P.data)) P.body(); } else B.railAt = now + 5; spawnAt = R.world ? Infinity : now + .5; grace = 8; chestAt = chestAt.map(([, g], i) => [now + 1 + i * .4, g]); }
}
function swallow(r) { const i = rivals.indexOf(r); if (i < 0) return; rivals.splice(i, 1); r.gone(); const w = St.win(S, r.data); rail.got++; rail.gems += w.crystals; fx.emit(rail.at, 26, { c: TYPE[r.data.type].look.glow, c2: 0xffffff, speed: 14, size: .9, life: .6 }); snd.sfx('boom', .5); }

function roam(r, dt) {
  if (r.orb) return; if (!hacks.follow && inBase(r.pos, 5) && r !== chase && r !== intent?.r && r !== mintent?.r) { const a = Math.atan2(r.pos.x - BASE.x, r.pos.z - BASE.z); r.pos.x += Math.sin(a) * dt * 20; r.pos.z += Math.cos(a) * dt * 20; if (r.goal && inBase(r.goal, 5)) r.goal = null; }
  if (still()) { r.v = r.turn = r.vy = 0; return; }
  if (hacks.follow) {   // the owner's court: everyone keeps a place around the player and nobody starts a fight
    const [x, z] = slot(rivals.indexOf(r), r), l = Math.hypot(x - r.pos.x, z - r.pos.z); r.angry = false; r.goal = null; r.home.set(r.pos.x, 0, r.pos.z); r.fly = P.fly || l > 60 || (r.stuck && l > 12); r.vy = clamp((Math.max(P.pos.y, height(r.pos.x, r.pos.z)) + (P.fly ? 0 : 8) - r.pos.y) * 1.2, -18, 18); r.stuck = false;
    if (l > (r.going ? 2 : 7)) { r.going = true; r.face(x, z, dt, 5); r.move(Math.min(l * 1.5, 34), dt); } else { r.going = false; r.face(P.pos.x, P.pos.z, dt, 3); r.move(0, dt); } return;
  }
  const d = dist(r, P); if (chase === r || intent?.r === r) { if (d < 24) { r.face(P.pos.x, P.pos.z, dt, 4); r.move(0, dt); return; } }
  if (hunter(r) && !P.obj && !battle && !rail && now > huntAt && grace <= 0 && mode === 'play' && d < 170) {   // the hunter: he finds you on the ground or in the air
    if (!r.angry) { r.angry = true; r.dragon.play('roar', 1.4); snd.sfx('roar', .55); hint(`The ${r.data.name} is coming for you!`, 5); } r.fly = P.fly || P.pos.y - r.pos.y > 6; r.vy = clamp((P.pos.y - r.pos.y) * 1.2, -14, 14); r.face(P.pos.x, P.pos.z, dt, 5); r.move((8 + r.dragon.scale * 6) * 1.4, dt); if (d < P.r + r.r + 12) begin(r); return;
  }
  if (HUNTERS.includes(r.data.type) && r.fly) r.fly = false;
  if (r.bold && !P.obj && !P.fly && P.pos.y - r.pos.y < 8 && !battle && grace <= 0 && d < 30 && mode === 'play') { if (!r.angry) { r.angry = true; r.dragon.play('roar', 1); snd.sfx('roar', 1.2); hint(`${r.data.name} wants to fight you.`, 4); } r.face(P.pos.x, P.pos.z, dt, 5); r.move(8 + r.dragon.scale * 4, dt); if (d < P.r + r.r + 5) begin(r); return; } r.angry = false;
  if (r.goal) { const g = Math.hypot(r.goal.x - r.pos.x, r.goal.z - r.pos.z); if (g < 2.5 || r.stuck || (r.wait -= dt) < -22) { r.goal = null; r.wait = 1 + Math.random() * 5; r.stuck = false; } else { r.face(r.goal.x, r.goal.z, dt, 2.4); r.move(2.4 + r.dragon.scale * (r.trot || 2.5), dt); return; } }
  r.move(0, dt); r.turn = 0; if ((r.wait -= dt) < 0) { const a = Math.random() * 6.28, l = 12 + Math.random() * 38, x = clamp(r.pos.x + Math.cos(a) * l, r.home.x - 60, r.home.x + 60), z = clamp(r.pos.z + Math.sin(a) * l, r.home.z - 60, r.home.z + 60); if (clearSpot(x, z)) { r.goal = V(x, 0, z); r.wait = 0; r.trot = Math.random() < .3 ? 7 : 2.5; } else r.wait = .5; if (Math.random() < .12 && d < 90) r.dragon.play('roar', 1.2); }
}

let spawnAt = 0, strayAt = 0, fineAt = 0;
/** In view, or close enough for its shadow to matter. */
const frustum = new THREE.Frustum(), ball = new THREE.Sphere(), viewM = new THREE.Matrix4();
function seen(r) { if (!P) return true; const d = dist(r, P); if (d > Q.sight) return false; if (d < 40) return true; ball.center.copy(r.pos); ball.radius = r.dragon.height * 2 + 10; return frustum.intersectsSphere(ball); }
/** Full detail and shadows go to the closest dragons only; the rest wear a lighter body that looks the same from there. */
function detail() { const L = [...rivals, ...army, ...folk].sort((a, b) => dist(a, P) - dist(b, P)); for (const [i, r] of L.entries()) { const d = dist(r, P), f = r === battle?.r || (i < Q.fine && d < 95); r.dragon.lod(f ? null : LIGHT, i < Q.fine * 1.5 && d < 110); } }

let tickDt = 0, autoAt = 0;
// Weather: comes and goes by itself. When it changes in the middle of a fight, the dragons in it gain or lose their extra power at once.
let sky = null, drip = 0;
function skyTurn(was, late) {
  const is = weather.on, night = weather.night, D = P.data; if (is === was && night === late) return; const fresh = is.filter(k => !was.includes(k)).pop(), gone = was.find(k => !is.includes(k)), W = WEATHERS[fresh];
  for (const [f, d] of [[P.f, D], [M?.f, D], [battle?.r.f, battle?.r.data]]) if (f) f.power *= (doubled(d) ? 2 : 1) / (doubled(d, was, late) ? 2 : 1);
  if (is !== was) { snd.weather(...sky.hum()); if (W) { snd.sfx(fresh === 'fire' ? 'fire' : 'wind'); hint(`${W.shout} ${loves(D, fresh) ? D.name + ' has' : W.who + ' have'} double power.`, 6); } else if (gone && night === late) hint(`${WEATHERS[gone].name}: it is over.`, 3); }
  if (!STORE && night !== late) { if (night) snd.sfx('wind'); hint(!night ? 'The sun is coming up.' : isNight(D) ? `Night has fallen! ${D.name} has double power.` : 'Night has fallen! Night dragons have double power.', night ? 6 : 3); }
}
/** The weather panel. A choice stays until it is changed; Automatic gives the clock back. It can also be opened in a fight. */
function weatherMenu() {
  if (mode !== 'play' || !P || P.dying || battle?.over) return; mode = 'settings'; keys.clear(); stick.x = stick.y = 0; snd.sfx('ui');
  ui.weatherPanel({ name: P.data.name, boosted: id => !isGod(P.data) && (id === 'night' ? isNight(P.data) : loves(P.data, id)), now: () => ({ wx: !sky.held ? ['auto'] : weather.on.length ? weather.on : [''], day: [sky.heldDay ? weather.night ? 'night' : 'day' : 'auto'], ...grove }), onPick: setSky, onClose: () => { ui.close(); mode = 'play'; } });
}
const GROVE = STORE ? null : { size: { none: 0, tiny: .3, normal: 1, giant: 2.4 }, leaf: { green: null, autumn: [0xe85a10, 0xf0b020], pink: [0xff7ab8, 0xffd0e4], gold: [0xf0b010, 0xffe070], ice: [0x60c8f0, 0xe0f8ff], dark: [0x5a20a0, 0xa040e0], rainbow: [0xffffff, 0xffffff] }, move: { still: 0, dance: calm ? .3 : 1 } }, grove = { size: ['normal'], leaf: ['green'], move: ['still'] };
function setSky(kind, id) {
  snd.sfx('ui'); if (!STORE && GROVE[kind]) { grove[kind] = [id]; const v = GROVE[kind][id]; if (kind === 'size') trees.want.size = v; else if (kind === 'move') trees.want.dance = v; else { const u = trees.uTree.value; u.z = v ? .94 : 0; u.w = id === 'rainbow' ? 1 : 0; if (v) { trees.uLeafC.value.set(v[0]); trees.uLeafD.value.set(v[1]); } } return; }
  const auto = id === 'auto', was = weather.on, late = weather.night;
  if (kind === 'day') { sky.heldDay = !auto; if (auto) sky.sunset = Math.max(sky.sunset, 20); else weather.night = id === 'night'; }
  else if (auto) { sky.held = false; sky.t = Math.max(sky.t, 20); weather.on = weather.on.length > 1 ? weather.on.slice(-1) : weather.on; }
  else { const on = sky.held ? weather.on : []; sky.held = true; weather.on = !id ? [] : on.includes(id) ? on.filter(k => k !== id) : [...on, id].slice(-MOST); }   // a fourth one pushes out the oldest
  skyTurn(was, late);
}
function weatherStep(dt) {
  if (mode === 'play' && !paused) { const was = weather.on, late = weather.night; if (!STORE) sky.day(dt); sky.clock(dt); skyTurn(was, late); }
  sky.update(dt, cam.position, fx, P.pos); if ((drip -= dt) > 0) return; drip = .25;
  for (const r of [...rivals, ...folk, ...army]) if (r.tagEl) r.tagEl.classList.toggle('wet', doubled(r.data));
  if (weather.on.length || weather.night) for (const r of [P, M, ...rivals.filter(r => dist(r, P) < 90)]) if (r && !r.dying && doubled(r.data)) fx.emit(r.center(), low ? 3 : 7, { c: 0xffffff, c2: WEATHERS[weather.on.find(k => loves(r.data, k))]?.dot ?? 0x8a3cff, speed: 2.5, dir: V(0, 1, 0), spread: .6, size: .5 * Math.sqrt(r.dragon.scale), life: 1, r: r.r * 1.1, grav: -1 });   // a glow on every dragon that is stronger now
}
function step(dt) {
  now += dt; if (battle?.over && mode === 'play' && now - battle.overAt > 9 && $('result').hidden) { const lost = !!P?.dying; endBattle(); if (lost) { P.dying = 0; P.dragon.dead = 0; place(-8, -22, Math.PI); wingsUi(); } }   // never stay stuck in a finished fight
  tickDt = dt; if (base) { base.update(dt, cam.position, fx); if (mode === 'play' && P) { if (train) trainStep(dt); bedStep(dt); folkStep(dt); } } if (mode === 'title') for (const q of lobby) lobbyMove(q, dt); if (!STORE && mode === 'play') { hackStep(); virusStep(dt); mindUi(); timeStep(); } if (mode === 'play' || mode === 'title') {
    if (P && mode === 'play') { boostStep(dt); playerStep(dt); miniStep(dt); gunStep(P, dt); gunStep(M, dt); orbitStep(dt); controlStep(dt); blasterStep(dt); if (!STORE) { omegaStep(dt); abilityStep(dt); } } else if (!STORE) for (const g of omGuns.values()) g.visible = false; if (battle) battleStep(dt); if (!battle && grace > 0) grace -= dt;
    if (P && now > fineAt) { fineAt = now + .35; detail(); } frustum.setFromProjectionMatrix(viewM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const dt0 = dt; if (!STORE) railStep(dt); for (const [i, r] of [...rivals].entries()) { if (r.taken) continue; let dt = dt0; if (P && !r.dying && r !== battle?.r && !r.fly && dist(r, P) > Q.sight + 20) { r.dragon.group.visible = false; r.rest = (r.rest || 0) + dt; if ((tick + i) % 6) continue; dt = Math.min(.2, r.rest); r.rest = 0; } const fight = battle?.r === r; if (r.dying) { r.move(0, dt); if (now - r.dying > 3.2) { r.sink = (r.sink || 0) + dt * 2.2; if (r.sink > 5) { r.gone(); rivals.splice(rivals.indexOf(r), 1); spawnAt = Math.min(spawnAt > now ? spawnAt : Infinity, now + 1); continue; } } } else if (!fight && P) roam(r, dt); r.sync(dt); if (r.sink) { r.dragon.group.position.y -= r.sink; fx.emit(r.center(), 1, { c: TYPE[r.data.type].look.glow, speed: 2, size: .6, life: 1.2, grav: -3, r: 2 }); }
      if (!STORE && (hacks.dance || party > now) && !r.dying) { const g = r.dragon.group, w = now * 5 + r.home.x; g.position.y += Math.abs(Math.sin(w)) * r.dragon.height * .22; g.rotation.y = r.yaw + Math.sin(w * .5) * 1.1; r.dragon.body.rotation.z = Math.sin(w) * .16; }
      if (!STORE && (hacks.freeze || frost > now || (paused && !(r.moving > now))) && !r.dying) { r.dragon.group.visible = seen(r); continue; }
      const far = P ? dist(r, P) : 0; r.lag = (r.lag || 0) + dt; if (P && far < 170 && r.dragon.group.visible && (far < 70 || (tick + i) % (far < 120 ? 3 : 5) === 0)) { const dt = r.lag; r.lag = 0; r.dragon.update(dt, { speed: Math.abs(r.v), turn: r.turn, battle: fight || r.angry, guard: r.guardT > now, dead: !!r.dying, air: r.air > .1 ? r.air : 0, climb: r.climb }); } r.dragon.group.visible = seen(r); }
    // the valley is large, so dragons left far behind move on and new ones appear nearer the player
    if (P && !rail && !battle && !orb) for (const r of rivals) if (isBoss(r.data) && !r.dying && dist(r, P) > 380) { r.gone(); rivals.splice(rivals.indexOf(r), 1); break; }   // the gods never fall far behind
    if (P && !rail && now > strayAt) { strayAt = now + .6; const r = rivals.find(r => !r.dying && !r.orb && !isBoss(r.data) && r !== battle?.r && r !== chase && r !== intent?.r && r !== mintent?.r && dist(r, P) > 340); if (r && around() < Q.near) { r.gone(); rivals.splice(rivals.indexOf(r), 1); spawnAt ||= now; } }
    if (P && mode === 'play' && !rail) for (const type in bossAt) { const b = boss(type); if (b?.dying) bossAt[type] = now + 60; else if (!b && !battle && now > bossAt[type] && rivals.length > 2) { summon(type, !met.has(type)); break; } }
    if (P && rivals.length < Q.rivals - army.length && !battle && now > spawnAt && spawnAt) { spawn(rivals.filter(r => !r.dying && dist(r, P) < 75).length < 4 ? 2 : false); spawnAt = now + (rivals.length < Q.near ? .5 : .2); }
    if (P) { P.sync(dt); if (P.rest) P.dragon.group.position.y += P.rest * base.bed.top * base.bed.scale.x * (bed ? 1 : .6); dodgeLean(); $('dodge').lastChild.style.transform = `scaleY(${clamp((dodgeAt - now) / DODGE.cd, 0, 1).toFixed(3)})`; if (!STORE) crownStep(dt); world.trample = P.air > .3 ? .01 : 1.2 + P.dragon.scale; const t = battle?.r || chase; if (t && !t.dying) { P.dragon.lookY = clamp(wrap(Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z) - P.yaw), -.8, .8); } else P.dragon.lookY *= .95; P.dragon.update(dt, { speed: P.v, turn: P.turn, battle: !!battle, guard: P.guardT > now, dead: P.dying ? 1 : (P.rest || 0) * .5, air: P.air > .1 ? P.air : 0, climb: P.climb }); if (P.f && mode === 'play') { ui.plate('me', P.data, P.f, now); } else ui.plate('me', P.data, null, now); if (battle) ui.plate('foe', battle.r.data, battle.r.f, now); const A = lead(); ui.cooldowns(P.data.type, A.f, now, rail ? 'rail' : (who === 'mini' ? mintent : intent)?.key, !$('warn').hidden && !isGod(P.data), rail?.by === A ? now + 5 : who === 'both' && M ? Math.min(P.railAt, M.railAt) : A.railAt, who === 'both' && M ? Math.min(P.skyAt, M.skyAt) : A.skyAt); }
  }
  treasure(dt); if (P && mode !== 'title') weatherStep(dt); fx.update(dt); camera(dt); world.update(!STORE && paused ? 0 : dt, P && mode !== 'title' ? P.pos : V(-8, 3, -30), cam.position, P ? [P.pos, ...rivals.filter(r => dist(r, P) < 90).map(r => r.pos)] : []); overlay(dt);
  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').textContent = '';
}
function hint(t, s = 4) { $('hint').textContent = t; hintT = s; }

function camera(dt) {
  const k = 1 - Math.exp(-dt * 5);
  if (mode === 'title' || !P) { const a = calm ? 0 : Math.sin(now * .05) * .35; view.pos.set(-10 + Math.sin(a) * 40, height(-10, 8) + 8.5, 16); view.look.set(-16, 25, -150); cam.position.copy(view.pos); cam.lookAt(view.look); return; }
  const s = P.dragon.scale, h = P.dragon.height; let tx = P.pos.x, ty = P.pos.y + h * .85, tz = P.pos.z, D = view.dist * (s > 1 ? .2 + s * .85 : .55 + s * .5) * (1 + P.air * .4) * (view.w < view.h ? 1.3 : 1), yaw = view.yaw, pitch = view.pitch;
  if (bed) { const q = base.crib.position; tx += (q.x - tx) * .45; tz += (q.z - tz) * .45; D = Math.max(D, 7.4 * bed.s / Math.min(.6, Math.tan(cam.fov * Math.PI / 360) * cam.aspect)); }   // both beds in view
  if (!STORE && P) { omCam += ((om && om.t < OM.fire + OM.turn ? 1 : 0) - omCam) * Math.min(1, dt * 3.5); if (omCam > .01) { D += (Math.max(D, h * 3.4 + 9) - D) * omCam; pitch += (.36 - pitch) * omCam; ty += h * .7 * omCam; } }   // step back to see the Omega Gun and its beam
  D *= 1 + (P.size - 1) * .75; if (battle) { const r = battle.r, d = dist(P, r), a = Math.atan2(r.pos.x - P.pos.x, r.pos.z - P.pos.z); view.yaw += wrap(a + 1.05 - .7 * (view.wide || 0) + (view.orbit || 0) - view.yaw) * (1 - Math.exp(-dt * 2)); yaw = view.yaw; tx = (P.pos.x + r.pos.x) / 2; tz = (P.pos.z + r.pos.z) / 2; ty = (P.pos.y + r.pos.y) / 2 + Math.max(h, r.dragon.height) * .5; D = (6 + d * .8 + (P.dragon.scale * P.size + r.dragon.scale) * 5.2) * (view.w < view.h ? 1.35 : 1); pitch = Math.max(.2, view.pitch); }
  else if (rail && !rail.world && rail.t < RAIL.fire + .35 && !calm) { const B = rail.by, q = B.dragon.height; yaw = B.yaw + 2.15; pitch = .06; D = 5 + q * 1.1; tx = B.pos.x + Math.sin(B.yaw) * q * .55; tz = B.pos.z + Math.cos(B.yaw) * q * .55; ty = B.pos.y + q * .8; }   // swing round to see the gun
  else if (rail && rail.t > RAIL.open && rail.t < RAIL.shut + 1) D *= rail.world ? 1.8 : 1.35;
  else if (now > usedYaw + 1.4 && P.v > 2) view.yaw += wrap(P.yaw - view.yaw) * (1 - Math.exp(-dt * 1.5));
  if (megas()?.t > MG.fire - .5 && !calm) { D = Math.max(D, 62); pitch = Math.max(pitch, .3); }
  const wide = wideT > now && !calm ? 1 : 0; view.wide = (view.wide || 0) + (wide - (view.wide || 0)) * (1 - Math.exp(-dt * (wide ? 2.6 : 1.1))); const W = view.wide * view.wide * (3 - 2 * view.wide); if ((titans()?.t > TI.slug - .4 || skies()) && !calm) D = Math.max(D, 46); D += (Math.max(D, 42) - D) * W; pitch += (.13 - pitch) * W; if (Math.abs(W - (view.lens || 0)) > .002) { view.lens = W; cam.fov = view.fov + (Math.max(view.fov, 76) - view.fov) * W; cam.updateProjectionMatrix(); }   // pull back, widen the lens and tilt up to take in the cloud
  view.look.lerp(V(tx, ty, tz), 1 - Math.exp(-dt * 9 * (1 + 2.2 * (P.fast || 0)))); const c = Math.cos(pitch), p = V(view.look.x - Math.sin(yaw) * c * D, view.look.y + Math.sin(pitch) * D, view.look.z - Math.cos(yaw) * c * D); pushOut(p, .6 + 6 * (view.lens || 0)); p.y = Math.max(p.y, height(p.x, p.z) + 1.1, 1); view.pos.lerp(p, 1 - Math.exp(-dt * 8 * (1 + 2.2 * (P.fast || 0)))); view.pos.y = Math.max(view.pos.y, height(view.pos.x, view.pos.z) + .9); cam.position.copy(view.pos); if (fx.shake > .01 && !calm) cam.position.add(V((Math.random() - .5) * fx.shake, (Math.random() - .5) * fx.shake, 0)); cam.lookAt(view.look); if (view.lens > .002) cam.rotateX(.4 * view.lens);
}

const pv = V(); const project = p => { pv.copy(p).project(cam); return { x: (pv.x + 1) / 2 * view.w, y: (1 - pv.y) / 2 * view.h, ok: pv.z < 1 }; };
const map = $('map').getContext('2d');
function overlay(dt) {
  ui.floatsUpdate(dt, project); const show = mode === 'play' && P;
  for (const r of [...rivals, ...army, ...folk]) { const e = r.tagEl, d = show ? dist(r, P) : 999, s = d < 95 && !battle && !r.dying ? project(r.head()) : null; e.hidden = !s?.ok; if (s?.ok) { e.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-100%)`; e.classList.toggle('on', r === chase || r.angry === true); } }
  if (!show) return; const c = map, R = 75, z = .46; c.setTransform(mapK, 0, 0, mapK, 0, 0); c.clearRect(0, 0, 150, 150); c.save(); c.beginPath(); c.arc(R, R, R - 1, 0, 7); c.clip(); c.fillStyle = '#0c2624cc'; c.fillRect(0, 0, 150, 150); c.translate(R, R); c.rotate(view.yaw + Math.PI); c.scale(z, z); c.translate(-P.pos.x, -P.pos.z); c.fillStyle = '#2f8f94'; c.beginPath(); c.arc(LAKE.x, LAKE.z, LAKE.r - 6, 0, 7); c.fill(); c.strokeStyle = '#f6ecd655'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, EDGE, 0, 7); c.stroke();
  for (const q of chests) if (!q.at) { const x = q.pos.x, y = q.pos.z, k = q.golden ? 9 : 7; c.fillStyle = q.golden ? '#ffb52e' : '#70f0e0'; c.beginPath(); c.moveTo(x, y - k); c.lineTo(x + k, y); c.lineTo(x, y + k); c.lineTo(x - k, y); c.fill(); }
  const m = (75 - 8) / z; { let x = BASE.x - P.pos.x, y = BASE.z - P.pos.z; const l = Math.hypot(x, y); if (l > m) { x *= m / l; y *= m / l; } c.save(); c.translate(P.pos.x + x, P.pos.z + y); c.rotate(-(view.yaw + Math.PI)); c.fillStyle = '#ffd26a'; c.beginPath(); c.moveTo(0, -15); c.lineTo(15, 0); c.lineTo(10, 0); c.lineTo(10, 13); c.lineTo(-10, 13); c.lineTo(-10, 0); c.lineTo(-15, 0); c.fill(); c.restore(); }
  for (const r of rivals) if (!r.dying) { let x = r.pos.x - P.pos.x, y = r.pos.z - P.pos.z; const l = Math.hypot(x, y), far = l > m; if (l > 340 && !isBoss(r.data)) continue; if (far) { x *= m / l; y *= m / l; } c.fillStyle = r === (battle?.r || chase) ? '#ff8b3d' : isBoss(r.data) ? BOSSES[r.data.type].dot : TYPE[r.data.type].tier === 'legendary' ? '#ffcf6b' : '#f6ecd6'; c.beginPath(); c.arc(P.pos.x + x, P.pos.z + y, (far ? 4 : 7) * (isBoss(r.data) ? 1.7 : 1), 0, 7); c.fill(); } c.restore();
  c.save(); c.translate(R, R); c.rotate(-(P.yaw - view.yaw)); c.fillStyle = '#86ecd8'; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.fill(); c.restore();
}

// ---------- the den: a turntable for eggs and dragons ----------
const D = { obj: null, key: '', yaw: .7, spin: 0, zoom: 1, egg: null, type: null, taps: 0, wob: 0, r: 4, cy: 2, stage: 0, sel: null };
function buildDen() {
  den.background = new THREE.Color(0x1d5558); den.fog = new THREE.Fog(0x1d5558, 26, 60); den.environment = world.env; den.environmentIntensity = .7; const k = new THREE.DirectionalLight(0xffe0b4, 3.4); k.position.set(6, 9, 8); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); Object.assign(k.shadow.camera, { left: -11, right: 11, top: 12, bottom: -8 }); k.shadow.normalBias = .05; const rim = new THREE.DirectionalLight(0x5fe8d8, 2.6); rim.position.set(-7, 6, -8); den.add(k, rim, new THREE.HemisphereLight(0xa8dcd8, 0x23402c, .9));
  const g = new THREE.CylinderGeometry(6.2, 7, 1.1, 48, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < .5) { const a = Math.atan2(p.getZ(i), p.getX(i)), q = 1 + .06 * Math.sin(a * 7) + .04 * Math.sin(a * 13 + p.getY(i) * 5); p.setX(i, p.getX(i) * q); p.setZ(i, p.getZ(i) * q); } g.computeVertexNormals(); const stone = new THREE.Mesh(g, [new THREE.MeshStandardMaterial({ color: 0x2c3f38, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x40524a, roughness: .9, bumpMap: scales(), bumpScale: 2 })]); stone.position.y = -.56; stone.receiveShadow = true; const floor = new THREE.Mesh(new THREE.CircleGeometry(70, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x16352c, roughness: 1 })); floor.position.y = -1.05; floor.receiveShadow = true; den.add(stone, floor);
  const caps = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 8, 0, 6.3, 0, 1.6), new THREE.MeshStandardMaterial({ color: 0x3aa898, emissive: 0x2fe0c0, emissiveIntensity: .55, roughness: .6 }), 46), stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .14, 1, 7), new THREE.MeshStandardMaterial({ color: 0xa8d0c0, roughness: .8 }), 46), o = new THREE.Object3D(); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 9 + (i * 7.3) % 15, h = .8 + (i * 1.7) % 3.2; o.position.set(Math.cos(a) * r, -1.05 + h, Math.sin(a) * r); o.scale.set(.35 + h * .22, .25 + h * .1, .35 + h * .22); o.updateMatrix(); caps.setMatrixAt(i, o.matrix); o.position.y = -1.05 + h / 2; o.scale.set(1, h, 1); o.updateMatrix(); stems.setMatrixAt(i, o.matrix); } den.add(caps, stems); denFx = new FX(den, () => 0, 1200);
}
function denLayout() { const w = view.w, h = view.h, tall = w <= 760; denCam.aspect = w / h; tall ? denCam.setViewOffset(w, h, 0, h * .27, w, h) : denCam.setViewOffset(w, h, Math.min(500 * (view.u || 1), w) / 2, 0, w, h); denCam.fov = tall ? 58 : 34; denCam.updateProjectionMatrix(); }
/** Steel bands, rivets and lights for the Robot God's egg. */
function robotEgg(m) {
  const steel = new THREE.MeshStandardMaterial({ color: 0xc4ced6, metalness: .85, roughness: .25 }), lit = new THREE.MeshStandardMaterial({ color: 0x083038, emissive: 0x20e8ff, emissiveIntensity: 1.6 }), red = new THREE.MeshStandardMaterial({ color: 0x380604, emissive: 0xff2a14, emissiveIntensity: 1.8 }), put = (geo, q, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, q); o.position.set(x, y, z); m.add(o); return o; }, at = y => Math.sqrt(Math.max(0, 1 - y * y / 1.742)) * (1 - y / 1.32 * .17);
  for (const y of [-.62, 0, .62]) { const r = at(y); put(new THREE.TorusGeometry(r + .01, .055, 10, 60).rotateX(Math.PI / 2), steel, 0, y); put(new THREE.TorusGeometry(r + .045, .02, 8, 60).rotateX(Math.PI / 2), lit, 0, y); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; put(new THREE.SphereGeometry(.035, 10, 8), steel, Math.cos(a) * (r + .02), y + .13, Math.sin(a) * (r + .02)); } }
  for (const s of [1, -1]) { put(new THREE.CylinderGeometry(.2, .2, .1, 28).rotateX(Math.PI / 2), steel, 0, .3, s * (at(.3) + .01)); put(new THREE.SphereGeometry(.13, 20, 14), red, 0, .3, s * (at(.3) + .04)); } put(new THREE.CylinderGeometry(.02, .03, .4, 10), steel, 0, 1.48); put(new THREE.SphereGeometry(.07, 16, 12), red, 0, 1.7);
}
function makeEgg(type) {
  const t = TYPE[type], d = new Dragon(type, 0, { detail: .5 }), mat = d.mats[0]; d.mats.shift(); d.dispose(); const g = new THREE.SphereGeometry(1, 64, 48), p = g.attributes.position, sk = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - y * .17; p.setXYZ(i, p.getX(i) * k, y * 1.32, p.getZ(i) * k); sk[i * 4 + 2] = 1; } g.computeVertexNormals(); g.setAttribute('aSk', new THREE.BufferAttribute(sk, 4)); const m = new THREE.Mesh(g, mat); m.castShadow = true; mat.userData.u.uAmt.value = Math.max(.9, t.look.glowAmt); if (t.id === 'divine') { mat.metalness = .85; mat.userData.u.uBase.value.set(0xffc040); mat.userData.u.uDark.value.set(0xd08a20); } const G = new THREE.Group(); m.position.y = 1.32; G.add(m); if (!STORE && t.id === 'robogod') robotEgg(m); G.scale.setScalar(t.tier === 'god' ? 1.5 : 1.15); return G;
}
function denShow(kind, type, stage = 0, evo = 0) {
  const key = kind + type + stage + evo; if (D.key === key) return; D.key = key; if (D.obj instanceof Dragon) D.obj.dispose(); else D.obj?.removeFromParent(); D.type = type; D.egg = null;
  if (kind === 'egg') { D.egg = D.obj = makeEgg(type); den.add(D.egg); D.r = 5.4; D.cy = TYPE[type].tier === 'god' ? 2 : 1.5; } else { const g = D.obj = new Dragon(type, stage, { detail: Q.detail }); if (mode === 'nest') { g.addMinigun(); g.addSniper(); g.addSlayer(); g.addPistol(); g.addAK(); } if (evo) g.evolve(evo); den.add(g.group); D.r = g.height * 1.25 + g.reach * 1.35; D.cy = g.height * .5; }
}
function denStep(dt) {
  now += dt; if (!D.drag) { D.yaw += (D.spin + (calm ? 0 : .22)) * dt; D.spin *= Math.exp(-3 * dt); } if (D.egg) { D.wob *= Math.exp(-3.5 * dt); const m = D.egg.children[0]; m.rotation.y = D.yaw; D.egg.rotation.z = Math.sin(now * 26) * D.wob * .16; m.material.userData.u.uCharge.value = Math.max(D.taps * .16, D.wob * .5); D.egg.position.y = Math.abs(Math.sin(now * 13)) * D.wob * .12; } else if (D.obj) { D.obj.group.rotation.y = D.yaw; D.obj.update(dt, D.pose || {}); }
  denFx.update(dt); const R = D.r * 1.75 * D.zoom * (view.w <= 760 ? .85 : 1); denCam.position.set(0, D.cy + R * .16, R); denCam.lookAt(0, D.cy, 0); if (Math.random() < dt * 5) denFx.emit(V((Math.random() - .5) * 14, Math.random() * 5, (Math.random() - .5) * 10), 1, { c: 0x60ffd8, speed: .4, size: .18, life: 3, grav: -.1, drag: .2 }); sunDir.value.set(.45, .67, .6);
}

function enterDen(m) { mode = m; $('hud').hidden = true; keys.clear(); intent = goal = null; denLayout(); renderPass && (renderPass.scene = den, renderPass.camera = denCam); for (const r of [...rivals, ...army, ...folk]) r.tagEl.hidden = true; }
function leaveDen() { ui.close(); mode = 'play'; $('hud').hidden = false; sunDir.value.copy(world.sun); renderPass && (renderPass.scene = scene, renderPass.camera = cam); ui.gems(S.crystals); }
function shop(first = !S.dragons.length) { enterDen('shop'); D.sel = D.shop || (STORE ? 'fire' : 'divine'); D.taps = 0; const draw = () => { denShow('egg', D.sel); ui.eggShop(S, { sel: D.sel, first, onSel: t => { D.sel = D.shop = t; snd.sfx('ui'); draw(); }, onBuy: t => { if (St.buyEgg(S, t)) { St.save(S); hatchery(); } }, onClose: leaveDen }); }; draw(); }
function hatchery() {
  enterDen('hatch'); const type = S.pending; denShow('egg', type); D.taps = 0; const b = ui.hatching(type); let done = false; const tap = D.tap = async () => { if (done) return; D.taps++; D.wob = 1; snd.sfx('crack'); denFx.emit(V(0, 1.7, 1), 16, { c: TYPE[type].look.glow, c2: TYPE[type].look.tip, speed: 5, size: .35, life: .7, grav: 7 }); const left = 5 - D.taps; $('hMsg').textContent = left > 2 ? 'It heard you. Keep going.' : left > 0 ? 'The shell is cracking.' : 'Here it comes.'; if (left > 0) return; done = true; b.disabled = true; D.tap = null; await nap(500);
    const L = TYPE[type].look, st = !STORE && TYPE[type].tier === 'god' ? 2 : 0; denFx.nova(() => V(0, 1.6, 0), L.tip, L.glow, TYPE[type].tier === 'god' ? 16 : 7); denFx.burst(V(0, 1.6, 0), 0xffffff, L.glow, 2); snd.sfx('boom'); denShow('dragon', type, st); D.yaw = .7; D.obj.play('roar', 1.5); snd.sfx('roar', st ? .75 : 2.1); if (st) { snd.sfx('win'); D.pose = { battle: true }; } await nap(1300); ui.naming(type, name => { D.pose = null; const d = St.hatch(S, name); St.save(S); leaveDen(); arrive(d); }); }; b.onclick = tap;
}
function nestView(sel = S.active) { enterDen('nest'); D.sel = sel; const d0 = () => S.dragons.find(d => d.id === D.sel); D.stage = stageOf(d0()); const draw = () => { const d = d0(); denShow('dragon', d.type, D.stage, D.stage === 2 && evoOf(d) ? d.evo : 0); ui.nest(S, { sel: D.sel, stage: D.stage, onSel: id => { D.sel = id; D.stage = stageOf(d0()); snd.sfx('ui'); draw(); }, onStage: i => { D.stage = i; draw(); D.obj.play('roar', 1.2); }, onActive: id => { S.active = id; St.save(S); leaveDen(); arrive(St.active(S)); }, onName: (id, n) => { const q = S.dragons.find(d => d.id === id); q.name = St.cleanName(n, q.type); St.save(S); draw(); }, onEggs: () => shop(false), onClose: leaveDen }); }; draw(); }
function arrive(d) { if (battle) endBattle(); setPlayer(d); view.yaw = P.yaw; view.look.copy(P.center()); view.pos.copy(P.center()).add(V(0, 5, 14)); P.dragon.play('roar', 1.3); snd.sfx('roar', 1.6 / P.dragon.scale); repopulate(); grace = 9; if (!STORE && isGod(d)) setTimeout(() => mode === 'play' && !rail && hint(coarse ? 'Tap Orbital Railgun to swallow the whole valley.' : 'Press 5 to fire the Orbital Railgun and swallow the whole valley.', 7), 9500); hint(coarse ? 'Use the stick to move. Tap a dragon to fight it.' : STORE ? 'Move with W A S D. Click a dragon, or press 1, to attack. Press 3 to Guard when you see the red warning. F to fly, Y to dodge. All the other keys are in Settings.' : 'Move with W A S D or click the ground. Click a dragon, or press 1, to attack. F flies, Y dodges, 6 evolves. Each button shows its key, and Settings lists them all.', 9); }

// ---------- input ----------
addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (e.target.matches?.('input') && k !== 'escape') return; if (k === 'm' && !e.repeat) { S.sound.mute = !S.sound.mute; snd.setVolume(S.sound); St.save(S); hint(S.sound.mute ? 'Sound muted' : 'Sound on', 2); } if (!STORE && k === 'j' && !e.repeat) { hacking ? hackClose() : hackMenu(); return; } if (k === 'escape' && mode === 'play' && train) return stopDrill(); if (k === 'escape' && mode === 'settings') { $('result').hidden = true; hacking = false; ui.close(); mode = 'play'; return; } if (k === 'escape' && (mode === 'nest' || (mode === 'shop' && S.dragons.length))) return leaveDen(); if (!STORE && k === 'f3') { e.preventDefault(); if (!e.repeat) weatherMenu(); return; } if (mode !== 'play') return; if (train) { if ('y'.includes(k) || (k === 'shift' && train.D.id === 'dodge')) { if (!e.repeat) dodge(); return; } if (!e.repeat && '234'.includes(k)) { const m = playerMoves(P.data.type)[+k - 1]; if (m) press(m.key); return; } if (k.startsWith('arrow') || k === ' ') e.preventDefault(); if (/^(arrow.*|[wasdc ]|shift)$/.test(k)) keys.add(k); return; } if (k === '7' && !e.repeat) { trainMenu(); return; } if (k === '8' && !e.repeat) { goBase(); return; } if (k === '=' && !e.repeat) { setBoost(); return; } if (k === '9' && !e.repeat) { layDown(); return; } if (k === '0' && !e.repeat) { if (grown) growTo(0); return; } if (k.startsWith('arrow') || k === ' ') { if (!(k === ' ' && e.target.matches?.('button'))) e.preventDefault(); } if (k === ' ' && !battle?.over && (STORE || !battle?.mind)) { if (e.target.matches?.('button')) { e.target.blur(); e.preventDefault(); } if (!e.repeat && !P.fly) takeOff(); } if (k === 'f' && !e.repeat && !battle?.over && (STORE || !battle?.mind)) P.fly ? land_() : takeOff(); if (!STORE && k === 'q' && !e.repeat) { mindControl(); return; } if (!STORE && k === 'n' && !e.repeat) { timeStop(); return; } if ((k === 'y' || (k === 'shift' && battle)) && !e.repeat) { dodge(); return; } if (k === '6' && !e.repeat) { evolve(); return; } if (k === 'i' && !e.repeat) { fireBlaster(); return; } if (k === 'l' && !e.repeat) { teamMenu(); return; } if (k === 'e' && !e.repeat) { takeControl(); return; } if (k === 'u' && !e.repeat) { growTo(grown + 1); return; } if (!STORE && k === 'p' && !e.repeat) { fireWorld(); return; } if (!STORE && k === '-' && !e.repeat) { fireOmega(); return; } if (!STORE && k === 'enter' && !e.repeat && !e.target.matches?.('button')) { powersMenu(); return; } if (!STORE) { const a = Object.keys(AB).find(a => AB[a].key === k); if (a) { e.preventDefault(); if (!e.repeat) ability(a); return; } } if (k === 'o' && !e.repeat) { fireOrbit(); return; } if (k === 'z' && !e.repeat) { copyFoe(); return; } if (k === 'x' && !e.repeat) { morphMenu(); return; } if (k === 'b' && !e.repeat && !battle?.over) control(NEXT[who]); keys.add(k); if (!e.repeat && '12345'.includes(k) && k) { const m = playerMoves(P.data.type)[+k - 1]; if (m) press(m.key); } });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
const ray = new THREE.Raycaster(), ptr = new Map(); let pinch = 0, moved = 0;
function groundAt(x, y) { ray.setFromCamera(new THREE.Vector2(x / view.w * 2 - 1, 1 - y / view.h * 2), cam); const o = ray.ray.origin, d = ray.ray.direction; for (let t = 1; t < 320; t += .6) { const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t; if (py < Math.max(0, height(px, pz))) return V(px, py, pz); } return null; }
const cv = $('view'); cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptr.size === 1) moved = 0; document.activeElement?.blur?.(); });
cv.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) { return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (ptr.size === 2) { const [a, b] = [...ptr.values()], l = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(pinch / l); pinch = l; moved = 99; return; } moved += Math.abs(dx) + Math.abs(dy); if (moved < 7) return; if (mode === 'play') { if (battle) view.orbit = (view.orbit || 0) - dx * .006; else view.yaw -= dx * .006; view.pitch = clamp(view.pitch + dy * .004, -.05, 1.1); usedYaw = now; } else { D.drag = true; D.yaw += dx * .01; D.spin = dx * .5; } });
const up = e => { if (!ptr.delete(e.pointerId)) return; pinch = 0; D.drag = false; if (e.type === 'pointerup' && moved < 7) tapAt(e.clientX, e.clientY); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); const zoom = k => { view.dist = clamp(view.dist * k, 6, 24); D.zoom = clamp(D.zoom * k, .45, 1.5); }; cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .001)); }, { passive: false });
function tapAt(x, y) {
  if (mode === 'hatch') return D.tap?.(); if (mode !== 'play' || battle?.over) return; if (train) { if (train.D.id === 'power' || train.D.god) { let m = null, l = 70; for (const q of train.things) { const s = project(q.position.clone().add(V(0, train.D.god ? 0 : 3, 0))), d = Math.hypot(s.x - x, s.y - y); if (s.ok && d < l) { l = d; m = q; } } if (m) return trainPress('breath', m); } const g = train.D.id === 'speed' ? null : groundAt(x, y); if (g) goal = g; return; }
  if (!battle) for (const r of folk) { const s = project(r.center()), t = project(r.head()); if (s.ok && dist(r, P) < 90 && Math.hypot(s.x - x, s.y - y) < Math.max(26, Math.abs(s.y - t.y) * 1.2)) return ride(r); }
  let best = null, bd = 1e9; for (const r of rivals) { if (r.dying) continue; const s = project(r.center()), t = project(r.head()); if (!s.ok) continue; const R = Math.max(34, Math.abs(s.y - t.y) * 1.5), d = Math.hypot(s.x - x, s.y - y); if (d < R && d < bd) { bd = d; best = r; } }
  if (best) { if (battle) { if (best === battle.r) press('breath'); return; } chase = best; intent = goal = null; snd.sfx('ui'); hint(`Chasing ${best.data.name}, level ${best.data.level}.`, 3); return; } for (const c of chests) { if (c.at || !c.group.visible) continue; const s = project(c.pos.clone().add(V(0, .8, 0))); if (s.ok && Math.hypot(s.x - x, s.y - y) < Math.max(30, 1500 / c.pos.distanceTo(cam.position))) { if (c.pos.y > P.pos.y + 7) { if (!P.fly) takeOff(); } goal = V(c.pos.x, c.pos.y, c.pos.z); goal.chest = c; if (P.fly) goal.up = c.pos.y + 2.4; chase = intent = null; snd.sfx('ui'); hint(c.golden ? 'Flying to the golden chest.' : 'Heading for the chest.', 3); return; } }
  const g = groundAt(x, y); if (g && !battle && !bed && inBase(P.pos) && [base.bed, base.crib].some(b => Math.hypot(g.x - b.position.x, g.z - b.position.z) < 4.4 * b.scale.x)) return layDown(); if (g) { goal = g; chase = intent = null; fx.ring(g.setY(Math.max(0, height(g.x, g.z)) + .25), 0x86ecd8, 0x2fa090, 1.6, .5); }
}
{ const s = $('stick'), k = s.firstElementChild; let id = null; const mv = e => { const b = s.getBoundingClientRect(); let x = (e.clientX - b.left) / b.width * 2 - 1, y = (e.clientY - b.top) / b.height * 2 - 1; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; k.style.transform = `translate(${x * 40}px,${y * 40}px)`; }; s.onpointerdown = e => { id = e.pointerId; s.setPointerCapture(id); mv(e); }; s.onpointermove = e => e.pointerId === id && mv(e); s.onpointerup = s.onpointercancel = () => { id = null; stick.x = stick.y = 0; k.style.transform = ''; }; }
if (!STORE) { $('powers').onclick = () => { $('powers').blur(); powersMenu(); }; for (const a in AB) if ($(a)) $(a).onclick = () => { $(a).blur(); ability(a); }; } $('boost').onclick = () => { $('boost').blur(); setBoost(); }; $('fly').onclick = () => { if (!battle?.over) P.fly ? land_() : takeOff(); $('fly').blur(); }; $('copy').onclick = () => { $('copy').blur(); copyFoe(); }; if (!STORE) $('time').onclick = () => { $('time').blur(); timeStop(); }; if (!STORE) $('mind').onclick = () => { $('mind').blur(); mindControl(); }; $('dodge').onclick = () => { $('dodge').blur(); dodge(); }; $('evolve').onclick = () => { $('evolve').blur(); evolve(); }; $('blaster').onclick = () => { $('blaster').blur(); fireBlaster(); }; $('team').onclick = () => { $('team').blur(); teamMenu(); }; $('control').onclick = () => { $('control').blur(); takeControl(); }; $('small').onclick = () => { $('small').blur(); growTo(0); }; $('grow').onclick = () => { $('grow').blur(); growTo(grown + 1); }; if (!STORE) $('omega').onclick = () => { $('omega').blur(); fireOmega(); }; if (!STORE) $('world').onclick = () => { $('world').blur(); fireWorld(); }; $('orbit').onclick = () => { $('orbit').blur(); fireOrbit(); }; if (!STORE) $('hack').onclick = () => { $('hack').blur(); hackMenu(); }; $('morph').onclick = () => { $('morph').blur(); morphMenu(); }; $('mini').onclick = () => { if (P && !battle?.over) control(NEXT[who]); $('mini').blur(); }; for (const [id, k] of [['up', ' '], ['down', 'c'], ['gun', 'g'], ['titan', 'h'], ['snipe', 't'], ['slayer', 'v'], ['laser', 'r'], ['ak', 'k']]) { const b = $(id), once = k === 'h' || k === 't' || k === 'r' || k === 'k', off = () => once ? setTimeout(() => keys.delete(k), 160) : keys.delete(k);   // a quick tap still fires
  b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(k); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = off; b.oncontextmenu = e => e.preventDefault(); }
$('bEggs').onclick = () => { if (rail) return hint('Wait for the valley to grow back.', 3); if (battle) return hint('Finish or leave the battle first.', 3); shop(false); }; $('bNest').onclick = () => { if (rail) return hint('Wait for the valley to grow back.', 3); if (battle) return hint('Finish or leave the battle first.', 3); nestView(); }; $('flee').onclick = () => { $('flee').blur(); train ? stopDrill() : flee(); }; $('base').onclick = () => { $('base').blur(); goBase(); }; $('bBed').onclick = () => { $('bBed').blur(); layDown(); }; $('bTrain').onclick = () => { $('bTrain').blur(); trainMenu(); }; if (!STORE) $('bWx').onclick = () => { $('bWx').blur(); weatherMenu(); };
$('bSound').onclick = () => { if (battle?.over || mode !== 'play') return; const back = () => { ui.close(); mode = 'play'; }; mode = 'settings'; keys.clear(); ui.settings(S, { onSound: v => { Object.assign(S.sound, v); snd.setVolume(S.sound); St.save(S); }, onQuality: q => { S.quality = q; St.save(S); location.reload(); }, onClose: back }); };

// ---------- frame ----------
let last = 0, slow = 0, frames = 0, checkAt = 0;
function draw() { if (tick++ % shadowEvery === 0) renderer.shadowMap.needsUpdate = true; const d = mode === 'shop' || mode === 'hatch' || mode === 'nest'; if (composer) { look.cam = d ? denCam : cam; look.beams = d ? 0 : (1 - dark.value) * (1 - air.uWx.value * .85) * (1 - air.uEcl.value); composer.render(); } else renderer.render(d ? den : scene, d ? denCam : cam); return d; }
function frame(t) {
  requestAnimationFrame(frame); if (!STORE && globalThis.__ember.hold) { last = t; return; } const raw = (t - last) / 1000; last = t; if (raw > 1) return; const dt = Math.min(.05, raw);
  if (mode === 'settings') { overlay(0); draw(); return; } (mode === 'shop' || mode === 'hatch' || mode === 'nest') ? denStep(dt) : step(dt); draw();
  // if the device cannot keep up, shed costs that are hard to see, and only then a little resolution
  frames++; if (t > checkAt) { const fps = frames * 1000 / (t - checkAt + 2500); if (checkAt && t > 9000 && S.quality !== 'high' && fps < 30) { if (++slow > 1) { slow = 0; shed(); } } else slow = 0; frames = 0; checkAt = t + 2500; }
}
function shed() {
  ease++; const g = world.grassMesh.geometry; if (ease === 1) { if (bloom) bloom.enabled = false; if (look) look.enabled = false; shadowEvery = 2; } else if (ease === 2) { g.instanceCount = Math.round(Q.grass * .6); world.reach = .7; } else if (ease === 3) { Q.near = Math.min(Q.near, 14); Q.fine = 4; Q.sight = 150; shadowEvery = 4; world.reach = .5; g.instanceCount = Math.round(Q.grass * .4); } else { const least = Math.min(devicePixelRatio || 1, Q.floor, full()); if (ratio > least) { ratio = Math.max(least, ratio * .88); resize(); draw(); } }
}

async function boot() {
  const bar = $('load').firstElementChild, prog = f => { bar.style.transform = `scaleX(${f})`; return nap(16); }; ui.setup(); await prog(.1);
  world = new World(scene, renderer, Q); await prog(.5); fx = new FX(scene, (x, z) => Math.max(0, height(x, z))); base = new Base(scene, height(BASE.x, BASE.z), low); sky = new Weather(scene, world, low, calm, (n, k) => snd.sfx(n, k)); buildDen(); await prog(.6);
  if (Q.bloom) { const T = await import('../vendor/three.js'), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }); composer = new T.EffectComposer(renderer, rt); renderPass = new T.RenderPass(scene, cam); bloom = new T.UnrealBloomPass(new THREE.Vector2(4, 4), .34, .55, .92); look = new Look(world.sun); composer.addPass(renderPass); composer.addPass(look); composer.addPass(bloom); composer.addPass(new T.OutputPass()); }
  resize(); addEventListener('resize', () => { if (ease < 4) ratio = full(); resize(); }); for (let i = 0; i < 32; i++) addChest(false); for (let i = 0; i < 13; i++) addChest(true); await prog(.7); for (const [i, t] of ['fire', 'tide', 'grove'].entries()) { presculpt(t, S.dragons.length ? stageOf(St.active(S)) : 0, Q.detail); await prog(.75 + i * .05); }
  if (St.active(S)) { setPlayer(St.active(S)); await prog(.92); } camera(.016); step(.016); draw(); await prog(1); requestAnimationFrame(t => { last = t; frame(t); });
  const b = $('play'); const label = () => b.textContent = S.dragons.length ? 'Return to the valley' : S.pending ? 'Hatch your egg' : 'Choose your first egg'; label(); b.disabled = false; $('load').hidden = true; b.focus({ preventScroll: true });
  if (!STORE) St.connectCloud(S, other => { if (mode !== 'title') return; S = other; if (P) { P.gone(); P = null; M?.gone(); M = null; } if (St.active(S)) setPlayer(St.active(S)); label(); try { localStorage.setItem('emberpeak.save.v1', JSON.stringify(S)); } catch { /* fine */ } });
  fillLobby(); b.onclick = () => { snd.start(); snd.setVolume(S.sound); snd.play('explore'); $('title').hidden = true; ui.gems(S.crystals); clearLobby(); if (S.pending) return hatchery(); if (!S.dragons.length) return shop(true); mode = 'play'; $('hud').hidden = false; arrive(St.active(S)); };
}
boot().catch(e => { console.error(e); $('play').textContent = 'This device could not start the 3D view'; $('tag').textContent = 'Dragon Master needs WebGL 2. Try a current version of Chrome, Safari, Edge or Firefox.'; });
// a handle for automated tests (the store build removes it)
if (!STORE || globalThis.__TEST__) globalThis.__ember = { weather, trees, get sky() { return sky; }, set blAt(v) { blAt = v; }, get army() { return army; }, get paused() { return paused; }, get souls() { return souls; }, set suckAt(v) { suckAt = v; }, get grown() { return grown; }, growTo(n) { growAt = 0; growTo(n); }, get lobby() { return lobby; }, hacks, Q, fireOrbit, get orb() { return orb; }, get om() { return om; }, get boosting() { return boosting; }, get omGuns() { return omGuns; }, set omAt(v) { omAt = v; }, set orbAt(v) { orbAt = v; }, renderer, morph, shapes,  get fx() { return fx; }, get boss() { return boss('darkgod'); }, get thunder() { return boss('stormgod'); }, get war() { return boss('wargod'); }, god: type => boss(type), set huntAt(v) { huntAt = v; }, become, evolve, dodge, get folk() { return folk; }, get train() { return train; }, startDrill, goBase, layDown, get bed() { return bed; }, trainMenu, runHack: STORE ? null : runHack, trainPress, BASE, get base() { return base; }, get look() { return look; }, set evolveAt(v) { evolveAt = v; }, get s() { return S; }, get P() { return P; }, get rivals() { return rivals; }, get battle() { return battle; }, get mode() { return mode; }, get now() { return now; }, get cam() { return cam; }, chests, get world() { return world; }, takeOff, get ratio() { return ratio; }, tapAt, project, view, press, begin, step, denStep, get rail() { return rail; }, get titan() { return titans(); }, get gun() { return P.gun; }, get M() { return M; }, get skies() { return skies(); }, control, get who() { return who; }, keys, hole, grow, draw, D };
