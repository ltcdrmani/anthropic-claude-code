// The game loop: exploring, rivals, battles, the nest and hatching.
import * as THREE from '../vendor/three.js';
import { TYPE, STAGES, stageOf, statsOf, movesOf, isGod, fmt } from './data.js';
import * as K from './combat.js';
import * as St from './state.js';
import { Dragon, presculpt, scales, sunDir } from './dragon.js';
import { World, height, steep, pushOut, EDGE, LAKE } from './world.js';
import { FX } from './fx.js';
import * as snd from './audio.js';
import * as ui from './ui.js';
const { $ } = ui, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), nap = ms => new Promise(r => setTimeout(r, ms));

let S = St.load();
const coarse = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const low = S.quality === 'low' || (S.quality === 'auto' && (coarse || (navigator.hardwareConcurrency || 8) < 4));
const Q = low ? { shadow: 1024, grass: 11000, grassR: 34, trees: 150, leaves: 15, flora: .55, motes: 160, dpr: 1.25, detail: .72, bloom: false, rivals: 7 } : { shadow: 2048, grass: 32000, grassR: 48, trees: 230, leaves: 25, flora: 1, motes: 360, dpr: 1.75, detail: 1, bloom: true, rivals: 9 };

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: !Q.bloom, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08; renderer.shadowMap.enabled = true;
let ratio = Math.min(devicePixelRatio || 1, Q.dpr);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(56, 1, .3, 1400), den = new THREE.Scene(), denCam = new THREE.PerspectiveCamera(34, 1, .1, 300);
let world, fx, denFx, composer, renderPass, bloom, now = 0, mode = 'title', P = null, rivals = [], battle = null, intent = null, goal = null, chase = null, grace = 6, usedYaw = 0, hintT = 0;
const view = { yaw: 0, pitch: .2, dist: 11, look: V(), pos: V(), w: 1, h: 1 }, keys = new Set(), stick = { x: 0, y: 0 };

function resize() {
  view.w = innerWidth; view.h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(view.w, view.h, false); composer?.setPixelRatio(ratio); composer?.setSize(view.w, view.h);
  cam.aspect = view.w / view.h; cam.fov = view.w < view.h ? 68 : 56; cam.updateProjectionMatrix(); const px = view.h * ratio / (2 * Math.tan(cam.fov * Math.PI / 360)); if (world) world.uPx.value = px; if (fx) fx.mat.uniforms.uPx.value = px; if (denFx) denFx.mat.uniforms.uPx.value = view.h * ratio / .6; denLayout();
}

// ---------- dragons in the valley ----------
class Beast {
  constructor(data, x, z, yaw = 0) { this.data = data; this.pos = V(x, height(x, z), z); this.yaw = yaw; this.v = 0; this.air = 0; this.f = null; this.wait = Math.random() * 4; this.goal = null; this.busy = 0; this.body(); }
  body() { this.dragon?.dispose(); this.dragon = new Dragon(this.data.type, stageOf(this.data), { detail: Q.detail }); scene.add(this.dragon.group); this.stage = stageOf(this.data); this.sync(0, 0); }
  get r() { return this.dragon.radius; }
  center = () => V(this.pos.x, this.pos.y + this.dragon.height * .52, this.pos.z);
  mouth = () => this.dragon.mouthPos();
  head() { return V(this.pos.x, this.pos.y + this.dragon.height * 1.12, this.pos.z); }
  face(x, z, dt, rate = 6) { const e = wrap(Math.atan2(x - this.pos.x, z - this.pos.z) - this.yaw), t = clamp(e * rate, -5, 5); this.yaw += t * dt; this.turn = t * .25; return Math.abs(e); }
  /** Walk in the facing direction, sliding along cliffs, trunks and the edge of the valley. */
  move(speed, dt) {
    this.v += (speed - this.v) * Math.min(1, dt * 6); const d = this.v * dt; let nx = this.pos.x + Math.sin(this.yaw) * d, nz = this.pos.z + Math.cos(this.yaw) * d; const ok = (x, z) => (steep(x, z) < 1.25 || height(x, z) < height(this.pos.x, this.pos.z)) && Math.hypot(x, z) < EDGE;
    if (!ok(nx, nz)) { if (ok(nx, this.pos.z)) nz = this.pos.z; else if (ok(this.pos.x, nz)) nx = this.pos.x; else { nx = this.pos.x; nz = this.pos.z; this.v *= .5; this.stuck = true; } } this.pos.x = nx; this.pos.z = nz; if (this.air < .4) pushOut(this.pos, this.r * .55);
  }
  sync(dt, want = 0) { this.air += (want - this.air) * Math.min(1, dt * 3); const h = Math.max(height(this.pos.x, this.pos.z), -this.dragon.height * .3) + this.air * (3 + this.dragon.scale); this.pos.y = dt ? this.pos.y + (h - this.pos.y) * Math.min(1, dt * 14) : h; this.dragon.group.position.copy(this.pos); this.dragon.group.rotation.y = this.yaw; const s = Math.sin(this.yaw) * 1.4, c = Math.cos(this.yaw) * 1.4, sl = this.air > .4 ? 0 : Math.atan2(height(this.pos.x - s, this.pos.z - c) - height(this.pos.x + s, this.pos.z + c), 2.8); this.tilt = (this.tilt || 0) + (clamp(sl, -.4, .4) - (this.tilt || 0)) * Math.min(1, dt * 8); this.dragon.body.rotation.x = this.tilt; }
  gone() { this.dragon.dispose(); this.tagEl?.remove(); }
}
const dist = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
const wildName = t => TYPE[t].name;

function clearSpot(x, z) { return height(x, z) > .6 && height(x, z) < 34 && steep(x, z) < .55 && Math.hypot(x, z) < EDGE - 14; }
function spawn(near) {
  const r = St.rivalFor(S); let x, z, n = 0; if (near) r.level = Math.max(1, Math.min(r.level, St.active(S).level));
  do { if (near) { const a = P.yaw + (Math.random() - .5) * 1.1, d = 27 + Math.random() * 9; x = P.pos.x + Math.sin(a) * d; z = P.pos.z + Math.cos(a) * d; } else { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * (EDGE - 20); x = Math.cos(a) * d; z = Math.sin(a) * d; } }
  while (n++ < 80 && !(clearSpot(x, z) && (near || !P || Math.hypot(x - P.pos.x, z - P.pos.z) > 55) && rivals.every(q => Math.hypot(q.pos.x - x, q.pos.z - z) > 34)));
  if (!clearSpot(x, z)) { if (near) return spawn(false); x = 20; z = 30; }
  const b = new Beast({ ...r, name: wildName(r.type) }, x, z, Math.random() * 6.28); b.home = V(x, 0, z); b.bold = !near && Math.random() < .35; b.tagEl = ui.tag(b); rivals.push(b); return b;
}
function setPlayer(d, x = P?.pos.x ?? -8, z = P?.pos.z ?? -22, yaw = P?.yaw ?? Math.PI) { P?.gone(); P = new Beast(d, x, z, yaw); ui.moveButtons(d.type, press); }
/** Rivals are matched to the dragon you bring, so switching dragons brings a new set. */
async function repopulate() { for (const r of rivals) r.gone(); rivals = []; chase = intent = null; spawn(true); while (rivals.length < Q.rivals) { await nap(30); if (!P) return; spawn(false); } }

// ---------- battle ----------
function begin(r) {
  if (battle || mode !== 'play') return; battle = { r, act: null, next: now + 1.3, start: now, over: false }; P.f = K.fighter(P.data); r.f = K.fighter(r.data); chase = null; goal = null; snd.play('battle'); r.dragon.play('roar', 1.1); snd.sfx('roar', 1.1 / Math.sqrt(r.dragon.scale)); $('foe').hidden = false; $('flee').hidden = false; document.body.classList.add('fighting'); hint(isGod(P.data) ? 'Every move does infinite damage.' : 'Use your four attacks. Guard when the red warning appears.', 5); view.orbit = 0;
}
function endBattle() { const r = battle?.r; battle = null; intent = null; grace = 7; if (P) P.f = null; if (r) r.f = null; $('foe').hidden = true; $('flee').hidden = true; $('warn').hidden = true; document.body.classList.remove('fighting'); snd.play('explore'); }
function flee(msg = 'You slipped away. The rival has recovered.') { if (!battle || battle.over) return; const r = battle.r; r.goal = r.home.clone(); r.bold = false; endBattle(); hint(msg, 4); }

/** Attack buttons: run to the target if needed, then strike. */
function press(key) {
  if (mode !== 'play' || battle?.over) return; const mv = movesOf(P.data.type).find(m => m.key === key);
  if (battle) { if (key === 'guard' && !isGod(P.data)) { if (K.ready(P.f, 'guard', now)) guard(P); return; } intent = { key, r: battle.r, mv }; goal = null; return; }
  if (key === 'guard' && !isGod(P.data)) { P.guardT = now + 1.2; fx.shield(P.center, 0xbfe8ff, TYPE[P.data.type].look.glow, P.dragon.height * .8, 1.2); snd.sfx('guard'); return; }
  const r = chase || [...rivals].filter(q => !q.dying).sort((a, b) => dist(a, P) - dist(b, P))[0]; if (!r) return hint('No rivals nearby yet. Give them a moment.', 3); intent = { key, r, mv }; chase = r; goal = null; if (dist(r, P) > 26) hint(`Running to ${r.data.name} for ${mv.name}.`, 3);
}
function guard(b) { K.use(b.f, 'guard', now); b.guardT = now + 1.7; const L = TYPE[b.data.type].look; fx.shield(b.center, 0xd0f0ff, L.glow, b.dragon.height * .78); snd.sfx('guard'); }

function strike(a, d, key) {
  const t = TYPE[a.data.type], L = t.look, special = key === 'special', god = isGod(a.data); K.use(a.f, key, now); a.busy = now + (key === 'claw' ? .6 : special ? 1.25 : .85);
  a.dragon.play(key === 'claw' ? 'claw' : key === 'guard' ? 'roar' : special ? 'special' : 'breath', key === 'claw' ? .62 : special || god ? 1.5 : .95); a.v = key === 'claw' ? 5 : 0; snd.attack(key, t);
  const a1 = L.crest === 'crystal' && t.id !== 'obsidian' ? L.horn : L.glow, b1 = L.tip; if (key === 'guard') a.guardT = now + 1; if (t.special.fx === 'shield' && special) fx.after(.4, () => fx.shield(a.center, L.rim ?? L.glow, L.glow, a.dragon.height * .75, 2));
  fx.cast(key, god && key !== 'claw' ? 'plasma' : t.special.kind, { m: a.mouth, b: a.center, t: d.center, yaw: () => a.yaw, size: a.dragon.scale }, a1, b1, (part, first) => land(a, d, key, part, first));
}
function land(a, d, key, part, first) {
  if (!battle || battle.over || !a.f || !d.f || !K.alive(d.f) || !K.alive(a.f)) return; const mine = d === P, r = K.hit(a.f, d.f, key, now, { part, first, soft: mine ? K.FURY : 1 }), p = d.center().add(V(0, d.dragon.height * .3, 0));
  if (r.missed) return ui.pop(p, 'Missed', 'note'); d.dragon.flash = r.guarded ? .3 : 1; if (!r.guarded && !d.dragon.act) d.dragon.play('hit', .4); snd.sfx(r.guarded ? 'clang' : key === 'claw' ? 'hit' : 'boom', clamp(.4 + part * .6, 0, 1.1)); if (r.guarded) ui.pop(p.clone().add(V(0, .8, 0)), 'Guarded', 'note'); if (calm) fx.shake = 0;
  ui.pop(p, r.dmg === Infinity ? '∞' : fmt(r.dmg), (mine ? 'mine ' : '') + (r.dmg === Infinity ? 'inf' : r.crit || (key === 'special' && part > .4) ? 'crit' : '')); if (r.crit) ui.pop(p.clone().add(V(0, 1.1, 0)), 'Critical', 'note');
  if (r.healed > 0) { ui.pop(a.head(), '+' + fmt(r.healed), 'heal'); fx.heal(a.center()); } if (r.reflected) ui.pop(a.head(), fmt(r.reflected) + ' thorns', 'note'); if (r.status) ui.pop(d.head(), r.status, 'note'); if (r.selfStatus) ui.pop(a.head(), r.selfStatus, 'note'); after(d, r);
}
function after(d, r) { if (r.revived) { ui.pop(d.head(), 'Reborn', 'crit'); fx.nova(d.center, 0xffc040, 0xff5010, 9); fx.heal(d.center(), 40); d.dragon.play('roar', 1); snd.sfx('roar'); } if (r.ko) finish(d); }

function finish(loser) {
  const B = battle; B.over = true; $('flee').hidden = true; $('hint').textContent = ''; $('warn').hidden = true; loser.dying = now; fx.burst(loser.center(), TYPE[loser.data.type].look.glow, 0xffffff, 2); snd.sfx('boom'); snd.sfx('roar', .8); intent = null;
  if (loser === P) { setTimeout(() => snd.sfx('lose'), 700); setTimeout(() => { snd.play('explore'); ui.result(`${P.data.name} is worn out`, [`${B.r.data.name} won this one. Your dragon keeps its level and heals fully.`], [], [['Return to the meadow', () => { B.r.goal = B.r.home.clone(); endBattle(); P.dying = 0; P.pos.set(-8, height(-8, -22), -22); P.yaw = Math.PI; P.dragon.dead = 0; view.yaw = P.yaw; }]]); }, 1900); return; }
  const w = St.win(S, loser.data); St.save(S);
  setTimeout(() => { snd.sfx('win'); if (w.evolved) { fx.nova(P.center, TYPE[P.data.type].look.tip, 0xffffff, 12); P.body(); P.dragon.play('roar', 1.4); snd.sfx('roar', .9); } else fx.heal(P.center(), 50); ui.gems(S.crystals); const g = isGod(w.dragon); for (const r of rivals) if (r !== loser && !r.dying) { r.data.level++; r.tagEl.lastChild.textContent = r.data.level; }
    const up = (a, b) => g ? ['∞', 'as always'] : [`${fmt(a)} to ${fmt(b)}`]; const eggs = S.crystals >= 60;
    ui.result(w.evolved ? `${w.dragon.name} is now ${stageOf(w.dragon) === 1 ? 'a Guardian' : 'an Ancient'}` : `${w.dragon.name} reached level ${w.dragon.level}`, [w.evolved ? `Level ${w.dragon.level}. Bigger, stronger, and it shows.` : `You beat ${loser.data.name}. The other rivals grew stronger too.`], [['Health', ...up(w.before.hp, w.after.hp)], ['Power', ...up(w.before.power, w.after.power)], ['Crystals', '+' + w.crystals, `(${S.crystals.toLocaleString('en')} in all)`]], [['Keep exploring', () => { endBattle(); if (P.stage !== stageOf(P.data)) P.body(); }], ...(eggs ? [['Look at eggs', () => { endBattle(); shop(); }, true]] : [])]); }, 1500);
}

function battleStep(dt) {
  const { r } = battle, d = dist(P, r), gap = P.r + r.r; if (battle.over) return; for (const b of [P, r]) { const t = K.tick(b.f, now); if (t) { ui.pop(b.center(), fmt(t.dmg), b === P ? 'mine' : ''); fx.emit(b.center(), 12, { c: t.dot === 'poison' ? 0xa0ff30 : 0xff7020, c2: 0xffd060, speed: 3, size: .6, life: .6, grav: -3, r: 1 }); after(b, t); if (!battle || battle.over) return; } }
  if (d > 62) return flee('You outran the rival. It has recovered.');
  // the rival: pick a move, close the distance, warn before heavy hits, strike
  const f = r.f, stun = K.on(f, 'stun', now); let speed = 0; if (stun) { battle.act = null; if (Math.random() < dt * 8) fx.emit(r.head(), 3, { c: 0xfff080, speed: 2, size: .4, life: .4 }); }
  const want = battle.act ? battle.act.range + gap : gap + 5.5; r.face(P.pos.x, P.pos.z, dt, 5);
  if (!stun && now > r.busy) { if (d > want) speed = 6 + r.dragon.scale * 6; else if (d < gap * .9) speed = -3; if (battle.act) { if (d <= want + .5 && !battle.act.go) { battle.act.go = now + battle.act.windup; if (battle.act.key === 'special') { const w = $('warn'); w.textContent = isGod(P.data) ? 'Heavy attack coming' : 'Heavy attack: Guard!'; w.hidden = false; fx.tell(() => P.pos, battle.act.windup + .35, P.r * 1.5); snd.sfx('warn'); r.dragon.play('roar', battle.act.windup); } }
      if (battle.act.go && now >= battle.act.go) { const a = battle.act; battle.act = null; battle.next = now + a.wait + (a.key === 'special' ? 1.2 : .4); strike(r, P, a.key); setTimeout(() => $('warn').hidden = true, 600); } } else if (now > battle.next) { const c = K.think(f, P.f, now); if (c.key === 'guard') { guard(r); battle.next = now + c.wait; } else if (K.ready(f, c.key, now)) battle.act = { ...c, range: movesOf(r.data.type).find(m => m.key === c.key).range }; } }
  if (stun) $('warn').hidden = true; r.move(speed, dt); push(P, r);
}
function push(a, b) { const d = dist(a, b), m = (a.r + b.r) * .82; if (d < m && d > .01) { const k = (m - d) * .5 / d, x = (a.pos.x - b.pos.x) * k, z = (a.pos.z - b.pos.z) * k; a.pos.x += x; a.pos.z += z; b.pos.x -= x; b.pos.z -= z; } }

// ---------- exploring ----------
function playerStep(dt) {
  let mx = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft')) + stick.x, my = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown')) - stick.y; const m = Math.min(1, Math.hypot(mx, my)), glide = keys.has('shift') && !battle, top = (9 + P.dragon.scale * 6) * (glide ? 1.55 : 1); let speed = 0; P.turn = 0;
  const stun = P.f && K.on(P.f, 'stun', now), down = battle?.over && P.dying; if (down || stun) { P.move(0, dt); return; }
  if (m > .15) { intent = goal = null; chase = null; const a = view.yaw + Math.atan2(-mx, my); P.face(P.pos.x + Math.sin(a), P.pos.z + Math.cos(a), dt, 9); speed = top * m; if (now < P.busy) speed *= .25; }
  else if (intent || chase) { const r = intent?.r || chase, d = dist(P, r), reach = P.r + r.r + (intent ? intent.mv.range : 3.5), e = P.face(r.pos.x, r.pos.z, dt, 8); if (r.dying || !rivals.includes(r)) { intent = chase = null; } else if (d > reach) speed = now < P.busy ? 0 : top * (battle ? .95 : 1); else { if (!battle) begin(r); if (intent && now > P.busy && e < .6 && K.ready(P.f, intent.key, now)) { const k = intent.key; intent = null; strike(P, r, k); } } }
  else if (goal) { const d = Math.hypot(goal.x - P.pos.x, goal.z - P.pos.z); if (d < 1.2 || (P.stuck && d < 9)) goal = null; else { const e = P.face(goal.x, goal.z, dt, 8); speed = top * Math.min(1, d / 4) * (e > 1.2 ? .35 : 1); } }
  else if (battle && !battle.over) P.face(battle.r.pos.x, battle.r.pos.z, dt, 5);
  P.stuck = false; P.move(speed, dt); P.wantAir = glide && speed > 2 ? 1 : 0; if (P.air > .5 && Math.random() < dt * 22) fx.emit(P.center(), 1, { c: TYPE[P.data.type].look.glow, speed: 1, size: .4, life: 1, r: 2 });
}
function roam(r, dt) {
  const d = dist(r, P); if (chase === r || intent?.r === r) { if (d < 24) { r.face(P.pos.x, P.pos.z, dt, 4); r.move(0, dt); return; } }
  if (r.bold && !battle && grace <= 0 && d < 30 && mode === 'play') { if (!r.angry) { r.angry = true; r.dragon.play('roar', 1); snd.sfx('roar', 1.2); hint(`${r.data.name} wants to fight you.`, 4); } r.face(P.pos.x, P.pos.z, dt, 5); r.move(8 + r.dragon.scale * 4, dt); if (d < P.r + r.r + 5) begin(r); return; } r.angry = false;
  if (r.goal) { const g = Math.hypot(r.goal.x - r.pos.x, r.goal.z - r.pos.z); if (g < 2.5 || r.stuck || (r.wait -= dt) < -22) { r.goal = null; r.wait = 1 + Math.random() * 5; r.stuck = false; } else { r.face(r.goal.x, r.goal.z, dt, 2.4); r.move(2.4 + r.dragon.scale * (r.trot || 2.5), dt); return; } }
  r.move(0, dt); r.turn = 0; if ((r.wait -= dt) < 0) { const a = Math.random() * 6.28, l = 12 + Math.random() * 38, x = clamp(r.pos.x + Math.cos(a) * l, r.home.x - 60, r.home.x + 60), z = clamp(r.pos.z + Math.sin(a) * l, r.home.z - 60, r.home.z + 60); if (clearSpot(x, z)) { r.goal = V(x, 0, z); r.wait = 0; r.trot = Math.random() < .3 ? 7 : 2.5; } else r.wait = .5; if (Math.random() < .12 && d < 90) r.dragon.play('roar', 1.2); }
}

let spawnAt = 0;
function step(dt) {
  now += dt; if (mode === 'play' || mode === 'title') {
    if (P && mode === 'play') playerStep(dt); if (battle) battleStep(dt); if (!battle && grace > 0) grace -= dt;
    for (const r of [...rivals]) { const fight = battle?.r === r; if (r.dying) { r.move(0, dt); if (now - r.dying > 3.2) { r.sink = (r.sink || 0) + dt * 2.2; if (r.sink > 5) { r.gone(); rivals.splice(rivals.indexOf(r), 1); spawnAt = now + 3; continue; } } } else if (!fight && P) roam(r, dt); r.sync(dt, 0); if (r.sink) { r.dragon.group.position.y -= r.sink; fx.emit(r.center(), 1, { c: TYPE[r.data.type].look.glow, speed: 2, size: .6, life: 1.2, grav: -3, r: 2 }); }
      if (P && dist(r, P) < 170) r.dragon.update(dt, { speed: Math.abs(r.v), turn: r.turn, battle: fight || r.angry, guard: r.guardT > now, dead: !!r.dying }); r.dragon.group.visible = !P || dist(r, P) < 260; }
    if (P && rivals.length < Q.rivals && !battle && now > spawnAt && spawnAt) { spawn(rivals.length < 3); spawnAt = now + 1.5; }
    if (P) { P.sync(dt, P.wantAir || 0); const t = battle?.r || chase; if (t && !t.dying) { P.dragon.lookY = clamp(wrap(Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z) - P.yaw), -.8, .8); } else P.dragon.lookY *= .95; P.dragon.update(dt, { speed: P.v, turn: P.turn, battle: !!battle, guard: P.guardT > now, dead: !!P.dying, air: P.air > .15 ? P.air : 0 }); if (P.f && mode === 'play') { ui.plate('me', P.data, P.f, now); } else ui.plate('me', P.data, null, now); if (battle) ui.plate('foe', battle.r.data, battle.r.f, now); ui.cooldowns(P.data.type, P.f, now, intent?.key, !$('warn').hidden && !isGod(P.data)); }
  }
  fx.update(dt); camera(dt); world.update(dt, P && mode !== 'title' ? P.pos : V(-8, 3, -30), cam.position, P ? [P.pos, ...rivals.map(r => r.pos)] : []); overlay(dt);
  if (hintT > 0 && (hintT -= dt) <= 0) $('hint').textContent = '';
}
function hint(t, s = 4) { $('hint').textContent = t; hintT = s; }

function camera(dt) {
  const k = 1 - Math.exp(-dt * 5);
  if (mode === 'title' || !P) { const a = calm ? 0 : Math.sin(now * .05) * .35; view.pos.set(-10 + Math.sin(a) * 40, height(-10, 8) + 8.5, 16); view.look.set(-16, 25, -150); cam.position.copy(view.pos); cam.lookAt(view.look); return; }
  const s = P.dragon.scale, h = P.dragon.height; let tx = P.pos.x, ty = P.pos.y + h * .85, tz = P.pos.z, D = view.dist * (.55 + s * .45) * (view.w < view.h ? 1.3 : 1), yaw = view.yaw, pitch = view.pitch;
  if (battle) { const r = battle.r, d = dist(P, r), a = Math.atan2(r.pos.x - P.pos.x, r.pos.z - P.pos.z); view.yaw += wrap(a + 1.05 + (view.orbit || 0) - view.yaw) * (1 - Math.exp(-dt * 2)); yaw = view.yaw; tx = (P.pos.x + r.pos.x) / 2; tz = (P.pos.z + r.pos.z) / 2; ty = (P.pos.y + r.pos.y) / 2 + Math.max(h, r.dragon.height) * .5; D = (6 + d * .8 + (P.dragon.scale + r.dragon.scale) * 5.2) * (view.w < view.h ? 1.35 : 1); pitch = Math.max(.2, view.pitch); }
  else if (now > usedYaw + 1.4 && P.v > 2) view.yaw += wrap(P.yaw - view.yaw) * (1 - Math.exp(-dt * 1.5));
  view.look.lerp(V(tx, ty, tz), 1 - Math.exp(-dt * 9)); const c = Math.cos(pitch), p = V(view.look.x - Math.sin(yaw) * c * D, view.look.y + Math.sin(pitch) * D, view.look.z - Math.cos(yaw) * c * D); pushOut(p, .6); p.y = Math.max(p.y, height(p.x, p.z) + 1.1, 1); view.pos.lerp(p, 1 - Math.exp(-dt * 8)); view.pos.y = Math.max(view.pos.y, height(view.pos.x, view.pos.z) + .9); cam.position.copy(view.pos); if (fx.shake > .01 && !calm) cam.position.add(V((Math.random() - .5) * fx.shake, (Math.random() - .5) * fx.shake, 0)); cam.lookAt(view.look);
}

const pv = V(); const project = p => { pv.copy(p).project(cam); return { x: (pv.x + 1) / 2 * view.w, y: (1 - pv.y) / 2 * view.h, ok: pv.z < 1 }; };
const map = $('map').getContext('2d');
function overlay(dt) {
  ui.floatsUpdate(dt, project); const show = mode === 'play' && P;
  for (const r of rivals) { const e = r.tagEl, d = show ? dist(r, P) : 999, s = d < 95 && !battle && !r.dying ? project(r.head()) : null; e.hidden = !s?.ok; if (s?.ok) { e.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-100%)`; e.classList.toggle('on', r === chase || r.angry === true); } }
  if (!show) return; const c = map, R = 75, z = .62; c.clearRect(0, 0, 150, 150); c.save(); c.beginPath(); c.arc(R, R, R - 1, 0, 7); c.clip(); c.fillStyle = '#0c2624cc'; c.fillRect(0, 0, 150, 150); c.translate(R, R); c.rotate(view.yaw + Math.PI); c.scale(z, z); c.translate(-P.pos.x, -P.pos.z); c.fillStyle = '#2f8f94'; c.beginPath(); c.arc(LAKE.x, LAKE.z, LAKE.r - 6, 0, 7); c.fill(); c.strokeStyle = '#f6ecd655'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, EDGE, 0, 7); c.stroke();
  const m = (75 - 8) / z; for (const r of rivals) if (!r.dying) { let x = r.pos.x - P.pos.x, y = r.pos.z - P.pos.z; const l = Math.hypot(x, y), far = l > m; if (far) { x *= m / l; y *= m / l; } c.fillStyle = r === (battle?.r || chase) ? '#ff8b3d' : TYPE[r.data.type].tier === 'legendary' ? '#ffcf6b' : '#f6ecd6'; c.beginPath(); c.arc(P.pos.x + x, P.pos.z + y, far ? 4 : 7, 0, 7); c.fill(); } c.restore();
  c.save(); c.translate(R, R); c.rotate(-(P.yaw - view.yaw)); c.fillStyle = '#86ecd8'; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.fill(); c.restore();
}

// ---------- the den: a turntable for eggs and dragons ----------
const D = { obj: null, key: '', yaw: .7, spin: 0, zoom: 1, egg: null, type: null, taps: 0, wob: 0, r: 4, cy: 2, stage: 0, sel: null };
function buildDen() {
  den.background = new THREE.Color(0x1d5558); den.fog = new THREE.Fog(0x1d5558, 26, 60); den.environment = world.env; den.environmentIntensity = .7; const k = new THREE.DirectionalLight(0xffe0b4, 3.4); k.position.set(6, 9, 8); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); Object.assign(k.shadow.camera, { left: -11, right: 11, top: 12, bottom: -8 }); k.shadow.normalBias = .05; const rim = new THREE.DirectionalLight(0x5fe8d8, 2.6); rim.position.set(-7, 6, -8); den.add(k, rim, new THREE.HemisphereLight(0xa8dcd8, 0x23402c, .9));
  const g = new THREE.CylinderGeometry(6.2, 7, 1.1, 48, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < .5) { const a = Math.atan2(p.getZ(i), p.getX(i)), q = 1 + .06 * Math.sin(a * 7) + .04 * Math.sin(a * 13 + p.getY(i) * 5); p.setX(i, p.getX(i) * q); p.setZ(i, p.getZ(i) * q); } g.computeVertexNormals(); const stone = new THREE.Mesh(g, [new THREE.MeshStandardMaterial({ color: 0x2c3f38, roughness: 1 }), new THREE.MeshStandardMaterial({ color: 0x40524a, roughness: .9, bumpMap: scales(), bumpScale: 2 })]); stone.position.y = -.56; stone.receiveShadow = true; const floor = new THREE.Mesh(new THREE.CircleGeometry(70, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x16352c, roughness: 1 })); floor.position.y = -1.05; floor.receiveShadow = true; den.add(stone, floor);
  const caps = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 8, 0, 6.3, 0, 1.6), new THREE.MeshStandardMaterial({ color: 0x3aa898, emissive: 0x2fe0c0, emissiveIntensity: .55, roughness: .6 }), 46), stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09, .14, 1, 7), new THREE.MeshStandardMaterial({ color: 0xa8d0c0, roughness: .8 }), 46), o = new THREE.Object3D(); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 9 + (i * 7.3) % 15, h = .8 + (i * 1.7) % 3.2; o.position.set(Math.cos(a) * r, -1.05 + h, Math.sin(a) * r); o.scale.set(.35 + h * .22, .25 + h * .1, .35 + h * .22); o.updateMatrix(); caps.setMatrixAt(i, o.matrix); o.position.y = -1.05 + h / 2; o.scale.set(1, h, 1); o.updateMatrix(); stems.setMatrixAt(i, o.matrix); } den.add(caps, stems); denFx = new FX(den, () => 0, 1200);
}
function denLayout() { const w = view.w, h = view.h, tall = w <= 760; denCam.aspect = w / h; tall ? denCam.setViewOffset(w, h, 0, h * .27, w, h) : denCam.setViewOffset(w, h, Math.min(500, w) / 2, 0, w, h); denCam.fov = tall ? 58 : 34; denCam.updateProjectionMatrix(); }
function makeEgg(type) {
  const t = TYPE[type], d = new Dragon(type, 0, { detail: .5 }), mat = d.mats[0]; d.mats.shift(); d.dispose(); const g = new THREE.SphereGeometry(1, 64, 48), p = g.attributes.position, sk = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - y * .17; p.setXYZ(i, p.getX(i) * k, y * 1.32, p.getZ(i) * k); sk[i * 4 + 2] = 1; } g.computeVertexNormals(); g.setAttribute('aSk', new THREE.BufferAttribute(sk, 4)); const m = new THREE.Mesh(g, mat); m.castShadow = true; mat.userData.u.uAmt.value = Math.max(.9, t.look.glowAmt); if (t.id === 'divine') { mat.metalness = .85; mat.userData.u.uBase.value.set(0xffc040); mat.userData.u.uDark.value.set(0xd08a20); } const G = new THREE.Group(); m.position.y = 1.32; G.add(m); G.scale.setScalar(t.id === 'divine' ? 1.5 : 1.15); return G;
}
function denShow(kind, type, stage = 0) {
  const key = kind + type + stage; if (D.key === key) return; D.key = key; if (D.obj instanceof Dragon) D.obj.dispose(); else D.obj?.removeFromParent(); D.type = type; D.egg = null;
  if (kind === 'egg') { D.egg = D.obj = makeEgg(type); den.add(D.egg); D.r = 5.4; D.cy = type === 'divine' ? 2 : 1.5; } else { const g = D.obj = new Dragon(type, stage, { detail: Q.detail }); den.add(g.group); D.r = g.height * 1.25 + g.reach * 1.35; D.cy = g.height * .5; }
}
function denStep(dt) {
  now += dt; if (!D.drag) { D.yaw += (D.spin + (calm ? 0 : .22)) * dt; D.spin *= Math.exp(-3 * dt); } if (D.egg) { D.wob *= Math.exp(-3.5 * dt); const m = D.egg.children[0]; m.rotation.y = D.yaw; D.egg.rotation.z = Math.sin(now * 26) * D.wob * .16; m.material.userData.u.uCharge.value = Math.max(D.taps * .16, D.wob * .5); D.egg.position.y = Math.abs(Math.sin(now * 13)) * D.wob * .12; } else if (D.obj) { D.obj.group.rotation.y = D.yaw; D.obj.update(dt, D.pose || {}); }
  denFx.update(dt); const R = D.r * 1.75 * D.zoom * (view.w <= 760 ? .85 : 1); denCam.position.set(0, D.cy + R * .16, R); denCam.lookAt(0, D.cy, 0); if (Math.random() < dt * 5) denFx.emit(V((Math.random() - .5) * 14, Math.random() * 5, (Math.random() - .5) * 10), 1, { c: 0x60ffd8, speed: .4, size: .18, life: 3, grav: -.1, drag: .2 }); sunDir.value.set(.45, .67, .6);
}

function enterDen(m) { mode = m; $('hud').hidden = true; keys.clear(); intent = goal = null; denLayout(); renderPass && (renderPass.scene = den, renderPass.camera = denCam); for (const r of rivals) r.tagEl.hidden = true; }
function leaveDen() { ui.close(); mode = 'play'; $('hud').hidden = false; sunDir.value.copy(world.sun); renderPass && (renderPass.scene = scene, renderPass.camera = cam); ui.gems(S.crystals); }
function shop(first = !S.dragons.length) { enterDen('shop'); D.sel = first ? 'fire' : D.shop || 'divine'; D.taps = 0; const draw = () => { denShow('egg', D.sel); ui.eggShop(S, { sel: D.sel, first, onSel: t => { D.sel = D.shop = t; snd.sfx('ui'); draw(); }, onBuy: t => { if (St.buyEgg(S, t)) { St.save(S); hatchery(); } }, onClose: leaveDen }); }; draw(); }
function hatchery() {
  enterDen('hatch'); const type = S.pending; denShow('egg', type); D.taps = 0; const b = ui.hatching(type); let done = false; const tap = D.tap = async () => { if (done) return; D.taps++; D.wob = 1; snd.sfx('crack'); denFx.emit(V(0, 1.7, 1), 16, { c: TYPE[type].look.glow, c2: TYPE[type].look.tip, speed: 5, size: .35, life: .7, grav: 7 }); const left = 5 - D.taps; $('hMsg').textContent = left > 2 ? 'It heard you. Keep going.' : left > 0 ? 'The shell is cracking.' : 'Here it comes.'; if (left > 0) return; done = true; b.disabled = true; D.tap = null; await nap(500);
    const L = TYPE[type].look, st = type === 'divine' ? 2 : 0; denFx.nova(() => V(0, 1.6, 0), L.tip, L.glow, type === 'divine' ? 16 : 7); denFx.burst(V(0, 1.6, 0), 0xffffff, L.glow, 2); snd.sfx('boom'); denShow('dragon', type, st); D.yaw = .7; D.obj.play('roar', 1.5); snd.sfx('roar', st ? .75 : 2.1); if (st) { snd.sfx('win'); D.pose = { battle: true }; } await nap(1300); ui.naming(type, name => { D.pose = null; const d = St.hatch(S, name); St.save(S); leaveDen(); arrive(d); }); }; b.onclick = tap;
}
function nestView(sel = S.active) { enterDen('nest'); D.sel = sel; const d0 = () => S.dragons.find(d => d.id === D.sel); D.stage = stageOf(d0()); const draw = () => { const d = d0(); denShow('dragon', d.type, D.stage); ui.nest(S, { sel: D.sel, stage: D.stage, onSel: id => { D.sel = id; D.stage = stageOf(d0()); snd.sfx('ui'); draw(); }, onStage: i => { D.stage = i; draw(); D.obj.play('roar', 1.2); }, onActive: id => { S.active = id; St.save(S); leaveDen(); arrive(St.active(S)); }, onName: (id, n) => { const q = S.dragons.find(d => d.id === id); q.name = St.cleanName(n, q.type); St.save(S); draw(); }, onEggs: () => shop(false), onClose: leaveDen }); }; draw(); }
function arrive(d) { if (battle) endBattle(); setPlayer(d); view.yaw = P.yaw; view.look.copy(P.center()); view.pos.copy(P.center()).add(V(0, 5, 14)); P.dragon.play('roar', 1.3); snd.sfx('roar', 1.6 / P.dragon.scale); repopulate(); grace = 9; hint(coarse ? 'Move with the stick or tap the ground. Tap a dragon to fight it.' : 'Move with W A S D or click the ground. Click a dragon, or press 1, to attack.', 9); }

// ---------- input ----------
addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (e.target.matches?.('input') && k !== 'escape') return; if (k === 'm' && !e.repeat) { S.sound.mute = !S.sound.mute; snd.setVolume(S.sound); St.save(S); hint(S.sound.mute ? 'Sound muted' : 'Sound on', 2); } if (k === 'escape' && mode === 'settings') { ui.close(); mode = 'play'; return; } if (k === 'escape' && (mode === 'nest' || (mode === 'shop' && S.dragons.length))) return leaveDen(); if (mode !== 'play') return; if (k.startsWith('arrow') || k === ' ') { if (!(k === ' ' && e.target.matches?.('button'))) e.preventDefault(); } keys.add(k); if (!e.repeat && '1234'.includes(k) && k) press(['claw', 'breath', 'guard', 'special'][+k - 1]); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
const ray = new THREE.Raycaster(), ptr = new Map(); let pinch = 0, moved = 0;
function groundAt(x, y) { ray.setFromCamera(new THREE.Vector2(x / view.w * 2 - 1, 1 - y / view.h * 2), cam); const o = ray.ray.origin, d = ray.ray.direction; for (let t = 1; t < 320; t += .6) { const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t; if (py < Math.max(0, height(px, pz))) return V(px, py, pz); } return null; }
const cv = $('view'); cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptr.size === 1) moved = 0; document.activeElement?.blur?.(); });
cv.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) { return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (ptr.size === 2) { const [a, b] = [...ptr.values()], l = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(pinch / l); pinch = l; moved = 99; return; } moved += Math.abs(dx) + Math.abs(dy); if (moved < 7) return; if (mode === 'play') { if (battle) view.orbit = (view.orbit || 0) - dx * .006; else view.yaw -= dx * .006; view.pitch = clamp(view.pitch + dy * .004, -.05, 1.1); usedYaw = now; } else { D.drag = true; D.yaw += dx * .01; D.spin = dx * .5; } });
const up = e => { if (!ptr.delete(e.pointerId)) return; pinch = 0; D.drag = false; if (e.type === 'pointerup' && moved < 7) tapAt(e.clientX, e.clientY); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); const zoom = k => { view.dist = clamp(view.dist * k, 6, 24); D.zoom = clamp(D.zoom * k, .45, 1.5); }; cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .001)); }, { passive: false });
function tapAt(x, y) {
  if (mode === 'hatch') return D.tap?.(); if (mode !== 'play' || battle?.over) return; let best = null, bd = 1e9; for (const r of rivals) { if (r.dying) continue; const s = project(r.center()), t = project(r.head()); if (!s.ok) continue; const R = Math.max(34, Math.abs(s.y - t.y) * 1.5), d = Math.hypot(s.x - x, s.y - y); if (d < R && d < bd) { bd = d; best = r; } }
  if (best) { if (battle) { if (best === battle.r) press('claw'); return; } chase = best; intent = goal = null; snd.sfx('ui'); hint(`Chasing ${best.data.name}, level ${best.data.level}.`, 3); return; } const g = groundAt(x, y); if (g) { goal = g; chase = intent = null; fx.ring(g.setY(Math.max(0, height(g.x, g.z)) + .25), 0x86ecd8, 0x2fa090, 1.6, .5); }
}
{ const s = $('stick'), k = s.firstElementChild; let id = null; const mv = e => { const b = s.getBoundingClientRect(); let x = (e.clientX - b.left) / 64 - 1, y = (e.clientY - b.top) / 64 - 1; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; k.style.transform = `translate(${x * 40}px,${y * 40}px)`; }; s.onpointerdown = e => { id = e.pointerId; s.setPointerCapture(id); mv(e); }; s.onpointermove = e => e.pointerId === id && mv(e); s.onpointerup = s.onpointercancel = () => { id = null; stick.x = stick.y = 0; k.style.transform = ''; }; }
$('bEggs').onclick = () => { if (battle) return hint('Finish or leave the battle first.', 3); shop(false); }; $('bNest').onclick = () => { if (battle) return hint('Finish or leave the battle first.', 3); nestView(); }; $('flee').onclick = () => flee();
$('bSound').onclick = () => { if (battle?.over) return; const back = () => { ui.close(); mode = 'play'; }; mode = 'settings'; keys.clear(); ui.settings(S, { onSound: v => { Object.assign(S.sound, v); snd.setVolume(S.sound); St.save(S); }, onQuality: q => { S.quality = q; St.save(S); location.reload(); }, onClose: back }); };

// ---------- frame ----------
let last = 0, slow = 0, frames = 0, checkAt = 0;
function draw() { const d = mode === 'shop' || mode === 'hatch' || mode === 'nest'; if (composer) composer.render(); else renderer.render(d ? den : scene, d ? denCam : cam); return d; }
function frame(t) {
  requestAnimationFrame(frame); if (globalThis.__ember.hold) { last = t; return; } const raw = (t - last) / 1000; last = t; if (raw > 1) return; const dt = Math.min(.05, raw);
  if (mode === 'settings') { overlay(0); draw(); return; } (mode === 'shop' || mode === 'hatch' || mode === 'nest') ? denStep(dt) : step(dt); draw();
  // drop resolution a little at a time if the device cannot keep up
  frames++; if (t > checkAt) { const fps = frames * 1000 / (t - checkAt + 2500); if (checkAt && fps < 34 && ratio > .6) { if (++slow > 1) { ratio = Math.max(.6, ratio * .82); if (composer && ratio < .9) bloom.enabled = false; slow = 0; resize(); } } else slow = 0; frames = 0; checkAt = t + 2500; }
}

async function boot() {
  const bar = $('load').firstElementChild, prog = f => { bar.style.transform = `scaleX(${f})`; return nap(16); }; ui.setup(); await prog(.1);
  world = new World(scene, renderer, Q); await prog(.5); fx = new FX(scene, (x, z) => Math.max(0, height(x, z))); buildDen(); await prog(.6);
  if (Q.bloom) { const T = await import('../vendor/three.js'), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); composer = new T.EffectComposer(renderer, rt); renderPass = new T.RenderPass(scene, cam); bloom = new T.UnrealBloomPass(new THREE.Vector2(4, 4), .34, .55, .92); composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(new T.OutputPass()); }
  resize(); addEventListener('resize', resize); await prog(.7); for (const [i, t] of ['fire', 'tide', 'grove'].entries()) { presculpt(t, S.dragons.length ? stageOf(St.active(S)) : 0, Q.detail); await prog(.75 + i * .05); }
  if (St.active(S)) { setPlayer(St.active(S)); await prog(.92); } camera(.016); step(.016); draw(); await prog(1); requestAnimationFrame(t => { last = t; frame(t); });
  const b = $('play'); const label = () => b.textContent = S.dragons.length ? 'Return to the valley' : S.pending ? 'Hatch your egg' : 'Choose your first egg'; label(); b.disabled = false; $('load').hidden = true; b.focus({ preventScroll: true });
  St.connectCloud(S, other => { if (mode !== 'title') return; S = other; if (P) { P.gone(); P = null; } if (St.active(S)) setPlayer(St.active(S)); label(); try { localStorage.setItem('emberpeak.save.v1', JSON.stringify(S)); } catch { /* fine */ } });
  b.onclick = () => { snd.start(); snd.setVolume(S.sound); snd.play('explore'); $('title').hidden = true; ui.gems(S.crystals); if (S.pending) return hatchery(); if (!S.dragons.length) return shop(true); mode = 'play'; $('hud').hidden = false; arrive(St.active(S)); };
}
boot().catch(e => { console.error(e); $('play').textContent = 'This device could not start the 3D view'; $('tag').textContent = 'Emberpeak needs WebGL 2. Try a current version of Chrome, Safari, Edge or Firefox.'; });
// a handle for automated tests
globalThis.__ember = { get s() { return S; }, get P() { return P; }, get rivals() { return rivals; }, get battle() { return battle; }, get mode() { return mode; }, get now() { return now; }, get cam() { return cam; }, view, press, begin, step, denStep, draw, D, renderer };
