// Game rules: player, weapons, projectiles, missions and camera.
import * as THREE from 'three';
import { A } from './assets.js';
import { World } from './world.js';
import { FX } from './fx.js';
import { audio } from './audio.js';
import { Soldier } from './soldier.js';
import { Enemy, EnemyTank, Hostage, angDiff } from './actors.js';
import { WEAPONS } from './weapons.js';
import { buildTank, buildHeli } from './vehicles.js';
import { LEVELS, diffFor } from './levels.js';
import { held, drain, release } from './input.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (r, dt) => 1 - Math.exp(-r * dt), TURN = 2.5;
const fwdOf = y => V(-Math.sin(y), 0, -Math.cos(y));

export class Game {
  constructor(renderer, scene, camera, ui) { Object.assign(this, { renderer, scene, camera, ui }); this.enemies = []; this.hostages = []; this.shells = []; this.packs = []; this.state = 'menu'; this.level = 0; this.cam = { x: 0, y: 3, z: 0, yaw: 0, pitch: 0, fov: 60, dist: 3.4 }; this.t = 0; this.hq = 1; Soldier.camera = camera; }

  async load(i, seed = 7 + i * 13) {
    this.fx ||= new FX(this.scene); this.unload(); this.level = i; const L = this.def = LEVELS[i]; this.diff = diffFor(i); const w = this.world = new World(this.scene, L, seed); L.build(w); await w.finish(this.renderer, this.hq); this.fx.setScene(w.time); this.fx.dust = L.storm ? .9 : .05; w.fires.forEach(f => this.fx.blaze(f.x, f.y, f.z, f.s)); w.phys.boxes.forEach(b => { if (b.crush) b.prop = b.crush; }); w.props.forEach(p => { if (p.box) p.box.prop = p; });
    const [x, z] = L.start; this.player = { x, z, y: 0, vy: 0, yaw: 0, aimYaw: 0, hp: 100, max: 100, speed: 0, air: false, climb: null, tank: null, dead: false, cool: 0, reloadT: 0, scope: false, pitch: 0, boost: 0, vx: 0, vz: 0, hurtT: 9, stepT: 0, invuln: 0 };
    this.owned = i >= 5 ? [0, 1, 2, 3, 4] : L.weapon ? [0, L.weapon] : [0]; this.ammo = WEAPONS.map(w => w.mag); this.w = L.weapon;
    this.rig = new Soldier(this.scene, 'marcos', WEAPONS[this.w].id); const patch = new THREE.Mesh(new THREE.PlaneGeometry(.12, .08), new THREE.MeshStandardMaterial({ map: A.tex.flag, roughness: .9 })); this.patch = patch; this.scene.add(patch);
    this.tanks = w.tankSpots.map(t => { const m = buildTank('player'); this.scene.add(m.root); m.root.position.set(t.x, 0, t.z); m.root.rotation.y = t.ry; const o = { x: t.x, z: t.z, y: 0, yaw: t.ry, ty: t.ry, hp: 520 + i * 25, max: 520 + i * 25, m, speed: 0, cool: 0, kick: 0 }; o.box = w.phys.add(t.x, 0, t.z, 3.8, 2.4, 3.8, { mobile: o }); return o; });
    this.addAll(L.enemies, L.tanks); (L.hostages || []).forEach(([hx, hz]) => this.hostages.push(new Hostage(this, hx, hz)));
    this.told = false; this.stage = -1; this.stats = { kills: 0, shots: 0, hits: 0, time: 0, deaths: 0 }; this.scatterPacks(); this.cam.yaw = 0; this.cam.x = x; this.cam.z = z + 4; this.cam.y = 2.2; this.nextStage(); this.shadow && w.shadowSize(this.shadow); this.ui.level(this); this.updateCamera(1);
  }
  unload() {
    [...this.enemies, ...this.hostages].forEach(e => e.dispose()); this.enemies = []; this.hostages = []; this.shells.forEach(s => this.scene.remove(s.m)); this.shells = []; this.packs.forEach(p => this.scene.remove(p.m)); this.packs = []; this.rig?.dispose(); this.rig = null; this.patch && this.scene.remove(this.patch); (this.tanks || []).forEach(t => this.scene.remove(t.m.root)); this.tanks = []; if (this.heli) { this.scene.remove(this.heli.root); this.heli = null; } this.smokeMark = null; this.world?.dispose(); this.world = null;
  }
  addAll(list = [], tanks = [], alarm) { for (const [t, x, z, o] of list) this.enemies.push(new Enemy(this, t, x, z, o)); for (const [x, z] of tanks) { const t = new EnemyTank(this, x, z); t.awake = !!alarm; this.enemies.push(t); } }

  // ---------- missions ----------
  nextStage() {
    this.stage++; const S = this.def.stages[this.stage]; this.check = { x: this.player.x, z: this.player.z, y: this.player.y }; if (!S) { this.win(); return; }
    if (S.alarm) { audio.alarm(0, 0); } this.addAll(S.spawn, S.tanks, S.alarm);
    if (S.t === 'extract') { const h = buildHeli(), [x, z] = this.def.heli; h.root.position.set(x, 60, z - 50); this.scene.add(h.root); this.heli = { ...h, x, z, t: 0, y: 60 }; for (const b of this.world.phys.boxes.filter(b => b.crush && Math.abs((b.x0 + b.x1) / 2 - x) < 6 && Math.abs((b.z0 + b.z1) / 2 - z) < 8)) this.crush(b); }
    if (S.t === 'reach' || S.t === 'extract') this.smokeMark = this.fx.blaze(S.x, .2, S.z, 1, Infinity, [.25, .85, .32]); else if (this.smokeMark) { this.smokeMark.life = 0; this.smokeMark = null; }
    this.ui.objective(S.text, this.stage, this.def.stages.length); if (this.stage) { audio.radio(); }
  }
  targetsOf(S) { return S.t === 'destroy' ? this.world.props.filter(p => p.tag === S.tag && p.hp > 0) : S.t === 'killAll' ? this.enemies.filter(e => e.alive) : S.t === 'killGroup' ? this.enemies.filter(e => e.alive && e.tag === S.g) : S.t === 'rescue' ? this.hostages.filter(h => !h.free) : []; }
  checkStage() {
    const S = this.def.stages[this.stage], P = this.player; if (!S || P.dead) return; let done = false, mark = null; const near = l => l.reduce((b, o) => { const d = Math.hypot(o.x - P.x, o.z - P.z); return !b || d < b.d ? { x: o.x, z: o.z, y: (o.y || 0) + 2.4, d } : b; }, null);
    if (S.t === 'reach') { done = Math.hypot(P.x - S.x, P.z - S.z) < S.r && P.y < 3; mark = { x: S.x, y: 1.6, z: S.z }; }
    else if (S.t === 'climb') { const t = this.world.towers[S.tower]; done = P.y > t.y - .3 && !P.climb && Math.abs(P.x - t.x) < t.r + 1; mark = { x: t.x, y: t.y + 1.5, z: t.z }; const l = this.world.ladders.find(l => Math.hypot(l.topx - t.x, l.topz - t.z) < 4); if (l && P.y < 1 && Math.hypot(P.x - l.x, P.z - l.z) < 40) mark = { x: l.x, y: 1.6, z: l.z }; }
    else if (S.t === 'board') { done = !!P.tank; mark = near(this.tanks); }
    else if (S.t === 'extract') { const h = this.heli; if (P.tank && Math.hypot(P.x - S.x, P.z - S.z) < 9) this.leaveTank(); done = h.y < .2 && Math.hypot(P.x - S.x, P.z - S.z) < S.r && this.hostages.every(q => Math.hypot(q.x - S.x, q.z - S.z) < S.r + 6); mark = { x: S.x, y: 1.6, z: S.z }; }
    else { const l = this.targetsOf(S); done = !l.length; mark = near(l); this.left = l.length; }
    this.mark = mark; if (P.y > 4 && !P.climb && mark && mark.y < 4 && ['reach', 'extract', 'rescue', 'board'].includes(S.t) && !this.told) { this.told = true; this.ui.toast('Press E at the ladder to climb down'); } this.ui.count(['destroy', 'killAll', 'killGroup', 'rescue'].includes(S.t) ? this.left : 0); if (done) this.nextStage();
  }
  win() { this.state = 'won'; this.wonT = 0; audio.sting(true); release(); this.ui.won(this); }
  die() { const P = this.player; P.dead = true; P.scope = false; this.rig.kill(); this.stats.deaths++; this.deadT = 0; this.state = 'dying'; audio.sting(false); release(); }
  retry() { // back to where the current objective started, enemies calm down
    const P = this.player, c = this.check, w = this.world; this.rig.dispose(); this.rig = new Soldier(this.scene, 'marcos', WEAPONS[this.w].id); Object.assign(P, { x: c.x, z: c.z, y: c.y, vy: 0, dead: false, hp: 100, tank: null, climb: null, scope: false, reloadT: 0, invuln: 3, speed: 0 }); if (c.y < 1) { const f = w.phys.nearestFree(c.x, c.z); if (f && !w.phys.free(c.x, c.z)) { P.x = f[0] + .5 - w.hx; P.z = f[1] + .5 - w.hz; } } this.ammo = WEAPONS.map(w => w.mag); this.shells.forEach(s => this.scene.remove(s.m)); this.shells = [];
    for (const e of this.enemies) if (e.alive && !e.isTank) { e.state = e.hunt ? 'combat' : 'patrol'; e.aware = 0; e.shots = 0; e.rest = 3; e.path = []; if (Math.hypot(e.x - P.x, e.z - P.z) < 14 && !e.still) { const f = w.phys.nearestFree(e.hx, e.hz); if (f) { e.x = f[0] + .5 - w.hx; e.z = f[1] + .5 - w.hz; } } }
    this.enemies.forEach(e => { if (e.isTank) e.reload = 5; }); this.state = 'play'; this.ui.objective(this.def.stages[this.stage].text, this.stage, this.def.stages.length);
  }
  bossCall(b) { this.ui.toast('The Viper calls his guard'); this.addAll([['elite', b.x + 6, b.z, { hunt: 1 }], ['elite', b.x - 6, b.z, { hunt: 1 }], ['smg', b.x, b.z - 6, { hunt: 1 }]]); }
  onKill(e) { this.stats.kills++; this.ui.kill(); if (e.isTank) this.world.phys.dirty = true; }

  // ---------- health packs: random spots, reappearing elsewhere ----------
  scatterPacks() { const n = 4 + (this.level > 5 ? 1 : 0); for (let i = 0; i < n; i++) this.addPack(i === 0 && this.level > 1); }
  addPack(boost) {
    const w = this.world; let x, z, k = 0; do { x = (Math.random() * 2 - 1) * (w.hx - 5); z = (Math.random() * 2 - 1) * (w.hz - 5); } while (++k < 60 && (!w.clearOf(x, z, 1) || Math.hypot(x - this.player.x, z - this.player.z) < 9 || this.packs.some(p => Math.hypot(x - p.x, z - p.z) < 14))); const f = w.phys.nearestFree(x, z); if (f) { x = f[0] + .5 - w.hx; z = f[1] + .5 - w.hz; }
    const g = new THREE.Group(), c = boost ? 0xd8902a : 0xe9e6dc, m = new THREE.MeshStandardMaterial({ color: c, roughness: .6 }), r = new THREE.MeshStandardMaterial({ color: boost ? 0x2a2622 : 0xb3201a, roughness: .6, emissive: boost ? 0 : 0x5a0805 }); const box = new THREE.Mesh(new THREE.BoxGeometry(.62, .4, .3), m); box.position.y = .22; for (const [a, b] of [[.26, .08], [.08, .26]]) { const q = new THREE.Mesh(new THREE.BoxGeometry(a, b, .32), r); q.position.y = .22; g.add(q); } const hd = new THREE.Mesh(new THREE.TorusGeometry(.08, .018, 6, 14, Math.PI), r); hd.position.y = .42; g.add(box, hd); g.traverse(o => o.castShadow = true);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, 1.5, 20, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(boost ? 0xff9a2a : 0x46e07a) } }, vertexShader: 'varying float y,f;void main(){y=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);f=abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)))*smoothstep(1.5,5.,-p.z);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float y,f;uniform vec3 c;void main(){gl_FragColor=vec4(c*pow(clamp(1.-y,0.,1.),2.5)*f*f*.3,1.);}' })); glow.position.y = .75; g.add(glow); g.position.set(x, 0, z); this.scene.add(g); this.packs.push({ x, z, m: g, box, boost, t: Math.random() * 6 });
  }
  updatePacks(dt) {
    const P = this.player; for (const p of [...this.packs]) { p.m.rotation.y += dt * .9; const full = p.boost ? P.hp >= 150 : P.hp >= P.max; if (P.dead || P.y > 1.5 || Math.hypot(P.x - p.x, P.z - p.z) > (P.tank ? 2.8 : 1.15) || (full && !P.tank)) continue;
      if (P.tank) { if (P.tank.hp >= P.tank.max) continue; P.tank.hp = Math.min(P.tank.max, P.tank.hp + 160); this.ui.toast('Tank repaired'); } else if (p.boost) { P.hp = Math.min(150, P.hp + 75); P.boost = 12; this.ui.toast('Adrenaline: faster and tougher for 12 seconds'); } else { P.hp = Math.min(P.max, P.hp + 45); this.ui.toast('Health restored'); }
      audio.pick(); this.scene.remove(p.m); this.packs.splice(this.packs.indexOf(p), 1); this.respawn = [...(this.respawn || []), { t: 22, boost: p.boost }]; }
    this.respawn = (this.respawn || []).filter(r => { if ((r.t -= dt) > 0) return true; this.addPack(r.boost); return false; });
  }

  // ---------- damage ----------
  hurtPlayer(d, from) {
    const P = this.player; if (P.dead || P.invuln > 0 || this.state !== 'play') return; if (from) this.ui.hitFrom(Math.atan2(-(from.x - P.x), -(from.z - P.z)) - this.cam.yaw);
    if (P.tank) { P.tank.hp -= d; this.fx.impact(V(P.x, 1.6, P.z), 'metal'); if (P.tank.hp <= 0) { const t = P.tank; this.leaveTank(); this.fx.explode(t.x, 1.5, t.z, 8); audio.boom(t.x, t.z); this.burn(t.m.root); this.fx.blaze(t.x, 1.8, t.z, 1.2, 40); t.dead = true; P.hp = Math.min(P.hp, 60); P.invuln = 1.5; this.tankT = 14; this.ui.toast('Tank lost. A replacement is on its way.'); } return; }
    P.hp -= d * (P.boost > 0 ? .5 : 1); P.hurtT = 0; audio.hurt(); this.fx.shake = Math.max(this.fx.shake, .16); if (P.hp <= 0) { P.hp = 0; this.die(); }
  }
  burn(g) { g.traverse(o => { if (o.isMesh) o.material = A.mat.char; }); }
  crush(b) { const p = b.crush; if (p.hp > 0) { this.hitProp(p, 999); return; } this.world.phys.remove(b); this.world.root.remove(p.mesh); this.fx.puff(p.x, p.y + .5, p.z, 6, 1.6, 1.2, .5); for (let i = 0; i < 8; i++) this.fx.smoke.emit(p.x, p.y + .5, p.z, (Math.random() - .5) * 5, 2 + Math.random() * 3, (Math.random() - .5) * 5, .9, .16, .1, .3 * this.fx.lit, .22 * this.fx.lit, .13 * this.fx.lit, 1, { grav: 10, fade: .01 }); }
  hitProp(p, d) {
    if (!(p.hp > 0)) return; p.hp -= d; if (p.hp > 0) return; p.hp = 0; const w = this.world; this.fx.explode(p.x, p.ty, p.z, p.blast); audio.boom(p.x, p.z, p.big ? 1.2 : .7); const i = w.props.indexOf(p); if (i >= 0) w.props.splice(i, 1);
    if (p.big) { this.burn(p.mesh); if (p.kind === 'fuel') { p.mesh.scale.y = .55; p.mesh.rotation.z = .05; p.box.y1 *= .55; } this.fx.blaze(p.x, p.kind === 'fuel' ? 2.8 : 1.6, p.z, p.kind === 'fuel' ? 2.4 : 1.4); } else { w.phys.remove(p.box); w.root.remove(p.mesh); this.fx.blaze(p.x, .1, p.z, .5, 9); } this.blast(p.x, p.ty, p.z, p.blast, p.dmg);
  }
  blast(x, y, z, r, dmg, byEnemy) {
    const f = (o, h = 1) => { const d = Math.hypot(o.x - x, (o.y || 0) + h - y, o.z - z); return d < r ? 1 - .75 * d / r : 0; };
    for (const e of [...this.enemies]) if (e.alive) { const k = f(e); if (k) e.hurt(dmg * k * (e.isTank ? (byEnemy ? .15 : .8) : byEnemy ? .4 : 1.2), true); } const P = this.player, k = f(P); if (k) this.hurtPlayer(Math.min(byEnemy ? dmg : 60, dmg) * k * (P.tank ? 1.2 : 1), { x, z });
    setTimeout2(this, .12, () => { if (!this.world) return; for (const p of [...this.world.props]) { const q = f(p, p.ty); if (q) this.hitProp(p, dmg * q); } for (const b of [...this.world.phys.boxes]) if (b.crush && !(b.crush.hp > 0) && Math.hypot((b.x0 + b.x1) / 2 - x, (b.z0 + b.z1) / 2 - z) < r * .55) this.crush(b); }); this.noise(x, z, 60);
  }
  noise(x, z, r) { for (const e of this.enemies) if (e.alive && Math.hypot(e.x - x, e.z - z) < r) e.hear({ x: this.player.x, z: this.player.z }); }
  shoot(o) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(o.rocket ? .05 : .07, .35, 4, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 4, 1.6) })); m.position.copy(o.from); m.lookAt(o.from.clone().add(o.dir)); this.scene.add(m); this.shells.push({ ...o, p: o.from.clone(), life: 4, m }); }
  updateShells(dt) {
    for (const s of [...this.shells]) {
      const step = s.speed * dt, P = this.player, ph = this.world.phys, own = s.enemy ? null : P.tank?.box; let hit = null, t = step; const i = own ? ph.boxes.indexOf(own) : -1; if (i >= 0) ph.boxes.splice(i, 1); const r = ph.ray(s.p, s.dir, step); if (own) ph.boxes.push(own); if (r < t) { t = r; hit = true; } if (s.p.y + s.dir.y * t < .05) { t = clamp((s.p.y - .05) / -s.dir.y, 0, step); hit = true; }
      const q = V(); for (let k = 0; k < 4 && !hit; k++) { q.copy(s.p).addScaledVector(s.dir, step * k / 4); for (const e of s.enemy ? [P] : this.enemies) if ((s.enemy ? !P.dead : e.alive) && !e.isTank && Math.hypot(e.x - q.x, e.z - q.z) < (P === e && P.tank ? 2 : .7) && q.y > e.y - .2 && q.y < e.y + 2.4) { hit = true; t = step * k / 4; } }
      s.p.addScaledVector(s.dir, t); s.m.position.copy(s.p); s.life -= dt; if (s.rocket || Math.random() < .5) this.fx.puff(s.p.x, s.p.y, s.p.z, 1, .8, .9, .3, [.75, .72, .68], .2, .15);
      if (hit || s.life < 0) { this.scene.remove(s.m); s.m.geometry.dispose(); this.shells.splice(this.shells.indexOf(s), 1); this.fx.explode(s.p.x, Math.max(.3, s.p.y), s.p.z, s.blast); audio.boom(s.p.x, s.p.z, .8); this.blast(s.p.x, s.p.y, s.p.z, s.blast, s.dmg, s.enemy); }
    }
  }

  // ---------- aiming: the nearest visible target near the direction you face ----------
  findTarget(range, cone) {
    const P = this.player, eye = V(P.x, P.y + (P.tank ? 2.2 : 1.5), P.z), best = { s: 1e9, o: null }, ph = this.world.phys, own = P.tank?.box, i = own ? ph.boxes.indexOf(own) : -1; if (i >= 0) ph.boxes.splice(i, 1); const S = this.def.stages[this.stage];
    const test = (o, y, w) => { const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz); if (d > range || d < .1) return; const a = Math.abs(angDiff(P.yaw, Math.atan2(-dx, -dz))); if (a > cone + Math.min(.5, .9 / d)) return; const s = (a * 26 + d * .45 + w) * (o === this.lock ? .75 : 1); if (s >= best.s) return; const to = { x: o.x, y, z: o.z }; const v = V(to.x, to.y, to.z).sub(eye), L = v.length(); v.divideScalar(L); const r = ph.ray(eye, v, L); if (r < L - .1) { const b = ph.hit; if (!(b && (b.prop === o || b.mobile === o))) return; } best.s = s; best.o = o; best.y = y; };
    for (const e of this.enemies) if (e.alive) test(e, e.y + (e.isTank ? 1.7 : 1.25), 0); for (const p of this.world.props) test(p, p.ty, S?.tag === p.tag && p.tag ? 4 : 22); if (own) ph.boxes.push(own); this.lock = best.o; return best.o && { o: best.o, p: V(best.o.x, best.y, best.o.z) };
  }
  bullet(from, dir, range, dmg) {
    const ph = this.world.phys, P = this.player, own = P.tank?.box, i = own ? ph.boxes.indexOf(own) : -1; if (i >= 0) ph.boxes.splice(i, 1); let t = ph.ray(from, dir, range), box = ph.hit, who = null; if (own) ph.boxes.push(own); if (dir.y < 0) { const g = (from.y - .02) / -dir.y; if (g < t) { t = g; box = null; } }
    for (const e of this.enemies) { if (!e.alive || e.isTank) continue; const dx = e.x - from.x, dz = e.z - from.z, h = Math.hypot(dir.x, dir.z) || 1e-6, k = (dx * dir.x + dz * dir.z) / (h * h); if (k < 0 || k > Math.min(t, range)) continue; const off = Math.hypot(from.x + dir.x * k - e.x, from.z + dir.z * k - e.z), y = from.y + dir.y * k - e.y; if (off < .36 && y > 0 && y < 1.85) { t = k; who = e; this.head = y > 1.5; } }
    const end = from.clone().addScaledVector(dir, Math.min(t, range)); this.fx.tracer(from, end); let hit = false;
    if (who) { who.hurt(dmg * (this.head ? 1.8 : 1), true); this.fx.impact(end, 'blood'); hit = true; } else if (box && t < range) { if (box.mobile?.isTank) { box.mobile.hurt(dmg * .3); this.fx.impact(end, 'metal'); hit = true; } else if (box.prop?.hp > 0) { this.hitProp(box.prop, dmg); this.fx.impact(end, 'metal'); hit = true; } else this.fx.impact(end); } else if (t < range) this.fx.impact(end); if (hit) { this.stats.hits++; this.ui.hit(who && !who.alive); audio.hit(); } return end;
  }
  setWeapon(i) { const P = this.player; if (!this.owned.includes(i) || i === this.w || P.tank) { if (!this.owned.includes(i)) this.ui.toast(`${WEAPONS[i].short} unlocks in mission ${[1, 2, 3, 5, 6][i]}`); return; } this.w = i; P.reloadT = 0; P.scope = false; P.cool = .3; this.rig.setGun(WEAPONS[i].id); audio.click(1700, .35); this.ui.weapon(this); }
  reload() { const P = this.player, W = WEAPONS[this.w]; if (W.melee || P.reloadT > 0 || P.tank || P.climb || this.ammo[this.w] >= W.mag) return; P.reloadT = W.reload; P.scope = false; audio.reload(W.id, W.reload); }
  leaveTank() { const P = this.player, t = P.tank; if (!t) return; P.tank = null; t.speed = 0; const f = this.world.phys.nearestFree(t.x + Math.cos(t.yaw) * 3.2, t.z - Math.sin(t.yaw) * 3.2); if (f) { P.x = f[0] + .5 - this.world.hx; P.z = f[1] + .5 - this.world.hz; } this.world.phys.dirty = true; this.rig.visible(true); P.y = 0; P.yaw = t.yaw; this.ui.weapon(this); }
  use() {
    const P = this.player; if (P.tank) { this.leaveTank(); return; } if (P.climb) return; const t = this.tanks.find(t => !t.dead && Math.hypot(t.x - P.x, t.z - P.z) < 4.7); if (t) { P.tank = t; P.scope = false; P.reloadT = 0; P.x = t.x; P.z = t.z; P.yaw = t.yaw; this.rig.visible(false); this.ui.weapon(this); audio.click(500, .6); return; }
    const l = this.world.ladders.find(l => P.y > l.y1 - .4 && Math.hypot(P.x - l.topx, P.z - l.topz) < 2); if (l) { P.climb = l; this.slide = true; P.x = l.x; P.z = l.z; P.y = l.y1 - .2; P.yaw = Math.atan2(-l.nx, -l.nz); P.scope = false; }
  }
  prompt() { const P = this.player; if (P.scope) return ''; if (P.tank) return Math.abs(P.tank.speed) < 1 && !this.target && !held.fire ? 'E  Leave tank' : ''; if (P.climb) return this.slide ? '' : 'Up  Climb'; if (this.tanks.some(t => !t.dead && Math.hypot(t.x - P.x, t.z - P.z) < 4.7)) return 'E  Board tank'; for (const l of this.world.ladders) { if (P.y > l.y1 - .4 && Math.hypot(P.x - l.topx, P.z - l.topz) < 1.8) return 'E  Climb down'; if (P.y < 1 && Math.hypot(P.x - l.x, P.z - l.z) < 2) return 'Hold Up  Climb ladder'; } return ''; }

  // ---------- one simulation step ----------
  step(dt) {
    if (!this.world) return; this.t += dt; const P = this.player, playing = this.state === 'play'; runTimers(this, dt);
    for (const a of drain()) { if (a === 'pause') { this.ui.pause(); continue; } if (a === 'mute') { audio.mute(!audio.muted); this.ui.toast(audio.muted ? 'Sound off' : 'Sound on'); continue; } if (a === 'voice') { this.ui.voice(); continue; } if (!playing) continue; if (a === 'jump') this.jump = .15; else if (a === 'reload') this.reload(); else if (a === 'use') this.use(); else if (a === 'next') { const l = this.owned; this.setWeapon(l[(l.indexOf(this.w) + 1) % l.length]); } else if (a === 'scope') { if (WEAPONS[this.w].scope && !P.tank && !P.climb && !P.reloadT) P.scope = !P.scope; else if (!P.tank) this.ui.toast('Only the sniper rifle has a scope'); } else if (a[0] === 'w') this.setWeapon(+a[1]); }
    if (this.state === 'pause' || this.state === 'menu') return; if (playing) { this.stats.time += dt; this.control(dt); }
    if (this.state === 'dying' && (this.deadT += dt) > 2.4) { this.state = 'dead'; this.ui.dead(this); } if (this.state === 'won') this.wonT += dt;
    for (const e of [...this.enemies]) e.update(dt); if (this.enemies.length > 26) { const c = this.enemies.find(e => !e.alive && !e.isTank && e.deadT > 6); if (c) { c.dispose(); this.enemies.splice(this.enemies.indexOf(c), 1); } }
    for (const h of this.hostages) { h.update(dt); if (!h.free && playing && !P.tank && P.y < 1 && Math.hypot(P.x - h.x, P.z - h.z) < 1.9) { h.free = true; audio.pick(); this.ui.toast('Hostage freed. They will follow you.'); } }
    this.updateShells(dt); if (playing) { this.updatePacks(dt); this.checkStage(); } this.updateHeli(dt); this.poseRig(dt);
    for (const t of this.tanks) { const m = t.m; t.kick *= Math.exp(-dt * 6); m.root.position.set(t.x, 0, t.z); m.root.rotation.set(t.kick * .03 - (t.acc || 0) * .02, t.yaw, 0); m.turret.rotation.y = t.ty - t.yaw; m.barrel.position.z = -1.5 + t.kick * .55; m.barrel.rotation.x += ((t.pitch || 0) - m.barrel.rotation.x) * ease(8, dt); }
    if (this.tankT > 0 && (this.tankT -= dt) <= 0) this.spareTank(); this.updateCamera(dt); this.fx.update(dt, this.camera.position); this.music(dt); audio.listen(P.x, P.z, this.cam.yaw); audio.frame(this.def.storm ? 3 : 1, P.tank ? .3 + Math.abs(P.tank.speed) / 8 : 0, this.heli ? clamp(18 / (12 + Math.hypot(P.x - this.heli.x, P.z - this.heli.z) + this.heli.y), 0, 1) : 0); this.world.follow(P.x + -Math.sin(this.cam.yaw) * 15, P.z - Math.cos(this.cam.yaw) * 15);
  }
  spareTank() { const w = this.world, s = w.tankSpots[0]; if (!s) return; const m = buildTank('player'); this.scene.add(m.root); const o = { x: s.x, z: s.z, y: 0, yaw: s.ry, ty: s.ry, hp: 560, max: 560, m, speed: 0, cool: 0, kick: 0 }; o.box = w.phys.add(s.x, 0, s.z, 3.8, 2.4, 3.8, { mobile: o }); this.tanks.push(o); this.ui.toast('A replacement tank is waiting where you found the first'); }
  music(dt) { const hot = this.enemies.some(e => e.alive && (e.state === 'combat' || e.awake)); this.heat = clamp((this.heat || 0) + (hot ? dt : -dt * .4), 0, 4); this.beat = (this.beat || 0) - dt; if (this.beat <= 0 && this.state === 'play') { this.bi = ((this.bi || 0) + 1) % 8; this.beat = .3; if (this.heat > .8 && [0, 3, 4, 6].includes(this.bi)) audio.drum(this.bi ? .55 : 1); } }

  control(dt) {
    const P = this.player, ph = this.world.phys, W = WEAPONS[this.w]; P.cool -= dt; P.boost = Math.max(0, P.boost - dt); P.invuln = Math.max(0, P.invuln - dt); P.hurtT += dt; if (P.hp > P.max && P.boost <= 0) P.hp = Math.max(P.max, P.hp - dt * 4);
    if (P.tank) return this.driveTank(dt);
    const tn = (held.left ? 1 : 0) - (held.right ? 1 : 0); this.turnV = (this.turnV || 0) + (tn * TURN * (P.scope ? .16 : 1) - (this.turnV || 0)) * ease(tn ? 9 : 16, dt); if (P.climb) return this.climb(dt); P.yaw += this.turnV * dt;
    let mv = (held.up ? 1 : 0) - (held.down ? .62 : 0); if (P.scope) { P.pitch = clamp(P.pitch + mv * .28 * dt, -.8, .5); mv = 0; }
    if (this.offL && Math.hypot(P.x - this.offL.x, P.z - this.offL.z) > 1.8) this.offL = null;
    if (held.up && !P.scope) for (const l of this.world.ladders) if (l !== this.offL && P.y < 1 && Math.hypot(P.x - l.x, P.z - l.z) < 1.0 && -Math.sin(P.yaw) * l.nx - Math.cos(P.yaw) * l.nz > .35) { P.climb = l; this.slide = false; P.x = l.x; P.z = l.z; return; }
    const sp = 5.3 * (W.slow || 1) * (P.boost > 0 ? 1.25 : 1) * (W.melee ? 1.08 : 1) * mv, ox = P.x, oz = P.z; P.v = (P.v || 0) + (sp - (P.v || 0)) * ease(P.air ? 2.5 : 10, dt);
    let dx = -Math.sin(P.yaw) * P.v * dt, dz = -Math.cos(P.yaw) * P.v * dt; if (this.lunge > 0) { this.lunge -= dt; dx += this.ld.x * 8 * dt; dz += this.ld.z * 8 * dt; } ph.move(P, dx, dz); P.speed = Math.hypot(P.x - ox, P.z - oz) / dt; P.vx = (P.x - ox) / dt; P.vz = (P.z - oz) / dt;
    this.jump = (this.jump || 0) - dt; if (this.jump > 0 && !P.air) { P.vy = 6.1; P.air = true; this.jump = 0; } const g = ph.ground(P.x, P.z, P.y, .22); if (P.air || P.y > g + .5) { P.air = true; P.vy -= 15.5 * dt; P.y += P.vy * dt; this.topY = Math.max(this.topY ?? P.y, P.y); if (P.y <= g && P.vy <= 0) { P.y = g; P.air = false; const f = this.topY - g; this.topY = null; audio.step(true, P.x, P.z, 2); if (f > 5) this.hurtPlayer((f - 4) * 9); P.vy = 0; } } else { P.y += (g - P.y) * ease(18, dt); this.topY = null; }
    if (!P.air && P.speed > 1 && (P.stepT -= dt * P.speed) < 0) { P.stepT = 1.75; audio.step(P.speed > 3, P.x, P.z, W.melee ? .6 : 1); if (P.speed > 4) this.fx.puff(P.x, .06, P.z, 1, .8, .8, .2); }
    if (!W.melee && P.speed > 4.5) for (const e of this.enemies) if (e.state === 'patrol' && e.alive && !e.isTank && Math.hypot(e.x - P.x, e.z - P.z) < 6) e.aware += dt * .55; // running is loud up close
    const T = this.target = this.findTarget(W.melee ? 3.6 : W.range, W.melee ? 1.1 : P.scope ? .12 : .62);
    if (T && held.fire && !tn && !P.scope) P.yaw += clamp(angDiff(P.yaw, Math.atan2(-(T.p.x - P.x), -(T.p.z - P.z))), -1, 1) * ease(5, dt);
    if (P.reloadT > 0) { if ((P.reloadT -= dt) <= 0) { P.reloadT = 0; this.ammo[this.w] = W.mag; this.ui.weapon(this); } }
    P.aimT = held.fire ? 1.6 : Math.max(0, (P.aimT || 0) - dt); const fresh = held.fire && !this.was; this.was = held.fire;
    if (held.fire && P.cool <= 0 && !P.reloadT && (W.auto || fresh || P.cool < -.12 || W.melee)) this.attack(W, T);
  }
  attack(W, T) {
    const P = this.player; P.cool = 1 / W.rate;
    if (W.melee) { this.rig.slash = 1; audio.slash(); if (T) { const d = V(T.p.x - P.x, 0, T.p.z - P.z), L = d.length(); d.normalize(); P.yaw = Math.atan2(-d.x, -d.z); if (L > 1.3) { this.ld = d; this.lunge = Math.min(.24, (L - 1.1) / 8); } const o = T.o; setTimeout2(this, .16, () => { if (P.dead) return; if (o.alive && Math.hypot(o.x - P.x, o.z - P.z) < 2.6) { audio.stab(); this.stats.hits++; if (o.isTank) { this.fx.impact(V(o.x, 1.4, o.z), 'metal'); return; } const back = Math.abs(angDiff(o.yaw, Math.atan2(-(o.x - P.x), -(o.z - P.z)))) < 1.3; o.hurt(o.state !== 'combat' || back ? 999 * (o.type === 'boss' ? .1 : 1) : W.dmg, true); this.fx.impact(V(o.x, o.y + 1.25, o.z), 'blood'); this.ui.hit(!o.alive); } else if (o.hp > 0 && o.kind) this.hitProp(o, 12); }); } return; }
    if (this.ammo[this.w] <= 0) { audio.dry(); this.reload(); return; } this.ammo[this.w]--; this.stats.shots++; const m = P.scope ? V(P.x, P.y + 1.55, P.z).addScaledVector(fwdOf(P.yaw), .5) : this.rig.muzzle(V()); const eye = V(P.x, P.y + 1.5, P.z);
    let d; if (P.scope) { d = this.scopeDir(); if (T) { const w = T.p.clone().sub(eye).normalize(); if (w.angleTo(d) < .05) d = w; } } else d = (T ? T.p.clone() : eye.clone().addScaledVector(fwdOf(P.yaw), 40).setY(P.y > 4 ? 0 : 1.3 + P.y)).sub(eye).normalize();
    const s = W.spread * Math.PI / 180 * (P.speed > 2 ? 1.5 : 1); d.x += (Math.random() - .5) * 2 * s; d.y += (Math.random() - .5) * 1.4 * s; d.z += (Math.random() - .5) * 2 * s; d.normalize(); const end = this.bullet(eye.clone().addScaledVector(d, .3), d, W.range, W.dmg); if (!P.scope) { const vis = end.clone().sub(m).normalize(); this.fx.tr[this.fx.ti].m.visible = false; this.fx.tracer(m, end); this.fx.muzzle(m, vis, { pistol: .7, uzi: .8, mg: 1.25, sniper: 1.5 }[W.id]); }
    this.rig.recoil = Math.min(1.4, W.kick * 1.4); this.fx.shake = Math.max(this.fx.shake, W.kick * .07); if (P.scope) P.pitch += .012; audio.shot(W.id); this.noise(P.x, P.z, W.noise); this.ui.weapon(this); if (this.ammo[this.w] <= 0) setTimeout2(this, .18, () => this.reload());
  }
  scopeDir() { const P = this.player, c = Math.cos(P.pitch); return V(-Math.sin(P.yaw) * c, Math.sin(P.pitch), -Math.cos(P.yaw) * c); }
  climb(dt) {
    const P = this.player, l = P.climb, u = held.up ? 1 : held.down ? -1 : 0; if (u) this.slide = false; const k = u || (this.slide ? -1.9 : 0); P.speed = k * 3; P.y += k * 3.1 * dt; P.yaw += angDiff(P.yaw, Math.atan2(-l.nx, -l.nz)) * ease(10, dt); P.air = false; P.vy = 0; if (P.y >= l.y1) { P.y = l.y1; P.x = l.topx; P.z = l.topz; P.climb = null; P.speed = 0; } else if (P.y <= 0 && k < 0) { P.y = 0; P.climb = null; this.offL = l; P.z = l.z - l.nz * .7; P.x = l.x - l.nx * .7; } P.y = Math.max(0, P.y); if (k && (P.stepT -= dt) < 0) { P.stepT = .32; audio.click(480, .22); } this.target = null;
    if (this.jump > 0) { this.jump = 0; P.climb = null; P.air = true; P.vy = 1; P.x -= l.nx * .8; P.z -= l.nz * .8; }
  }
  driveTank(dt) {
    const P = this.player, t = P.tank, ph = this.world.phys, i = ph.boxes.indexOf(t.box); if (i >= 0) ph.boxes.splice(i, 1); const tn = (held.left ? 1 : 0) - (held.right ? 1 : 0), mv = (held.up ? 8 : 0) - (held.down ? 5 : 0); this.turnV = (this.turnV || 0) + (tn * 1.25 - (this.turnV || 0)) * ease(6, dt); t.yaw += this.turnV * dt * (mv < 0 ? -1 : 1) * 1; const v0 = t.speed; t.speed += (mv - t.speed) * ease(1.9, dt); t.acc = clamp((t.speed - v0) / dt * .2, -1, 1); const ox = t.x, oz = t.z;
    ph.move(t, -Math.sin(t.yaw) * t.speed * dt, -Math.cos(t.yaw) * t.speed * dt, 1.95, 2.3, .5, b => this.crush(b)); const real = Math.hypot(t.x - ox, t.z - oz) / dt; if (real < Math.abs(t.speed) * .4) t.speed *= .8; Object.assign(t.box, { x0: t.x - 1.9, x1: t.x + 1.9, z0: t.z - 1.9, z1: t.z + 1.9 }); ph.boxes.push(t.box); P.x = t.x; P.z = t.z; P.y = 0; P.yaw = t.yaw; P.speed = real; P.vx = (t.x - ox) / dt; P.vz = (t.z - oz) / dt;
    for (const e of this.enemies) if (e.alive && !e.isTank && !e.perch && real > 1.5 && Math.hypot(e.x - t.x, e.z - t.z) < 2.3) { e.hurt(e.type === 'boss' ? 200 * dt : 999, true); } if (real > 1.5 && Math.random() < dt * 22) for (const s of [-1.4, 1.4]) this.fx.puff(t.x + Math.sin(t.yaw) * 2.8 + Math.cos(t.yaw) * s, .25, t.z + Math.cos(t.yaw) * 2.8 - Math.sin(t.yaw) * s, 1, 2.4, 1.7, .32);
    const T = this.target = this.findTarget(95, .95), want = T ? Math.atan2(-(T.p.x - t.x), -(T.p.z - t.z)) : t.yaw; t.ty += clamp(angDiff(t.ty, want), -2.4 * dt, 2.4 * dt); t.pitch = T ? clamp(Math.atan2(T.p.y - 1.9, Math.hypot(T.p.x - t.x, T.p.z - t.z)), -.2, .3) : 0; t.cool -= dt; t.mg = (t.mg || 0) - dt; const on = Math.abs(angDiff(t.ty, want)) < .06;
    if (held.fire) { t.m.root.updateMatrixWorld(true); const f = fwdOf(t.ty); if (t.cool <= 0 && (on || !T)) { t.cool = 2.4; t.kick = 1; const m = t.m.barrel.localToWorld(V(0, 0, -4.4)); const d = (T ? T.p.clone().setY(T.p.y - .3) : m.clone().addScaledVector(f, 50).setY(.8)).sub(m).normalize(); this.shoot({ from: m, dir: d, speed: 95, dmg: 230, blast: 5.2 }); this.fx.muzzle(m, f, 5); this.fx.puff(m.x, .3, m.z, 8, 3, 1.4, .4); this.fx.shake = .5; audio.shot('cannon'); this.noise(t.x, t.z, 80); } if (T && !T.o.isTank && on && t.mg <= 0) { t.mg = .11; const m = t.m.barrel.localToWorld(V(.27, .05, -1)), d = T.p.clone().sub(m).normalize(); d.x += (Math.random() - .5) * .03; d.z += (Math.random() - .5) * .03; this.fx.muzzle(m, f, 1); this.bullet(m, d.normalize(), 80, 22); audio.shot('mg'); } }
  }
  poseRig(dt) {
    const P = this.player, r = this.rig; if (!r) return; const show = !P.tank && !P.scope; if (show !== r.shown) { r.visible(show); r.shown = show; } this.patch.visible = show && !P.climb; if (!show && !P.dead) { return; } const T = this.target; let aiming = (P.aimT > 0 || P.reloadT > 0 || (T && T.o.alive)) && !WEAPONS[this.w].melee, yaw = P.yaw, dir = null;
    if (aiming) { const e = V(P.x, P.y + 1.42, P.z), to = T ? T.p.clone() : e.clone().addScaledVector(fwdOf(P.yaw), 20); dir = to.sub(e).normalize(); yaw = P.yaw + clamp(angDiff(P.yaw, Math.atan2(-dir.x, -dir.z)), -.9, .9); } P.vyaw = (P.vyaw ?? yaw) + angDiff(P.vyaw ?? yaw, yaw) * ease(14, dt);
    r.update(dt, { x: P.x, y: P.y, z: P.z, yaw: P.vyaw, speed: P.speed, back: P.v < -.2, aiming, dir, air: P.air, climb: !!P.climb, reloading: P.reloadT > 0 ? 1 - P.reloadT / WEAPONS[this.w].reload : 0 }); if (!r.dead) { const sp = r.b.Spine2; sp.updateWorldMatrix(true, false); if (!this.sewn) { const p = r.k.near.attributes.position; let z = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < .12 && Math.abs(p.getY(i) - 1.425) < .03) z = Math.max(z, p.getZ(i)); this.sewn = new THREE.Matrix4().makeTranslation(0, 1.425, z + .003); }
      const k = r.skin.skeleton; this.patch.matrixAutoUpdate = false; const bend = b => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, k.boneInverses[k.bones.indexOf(b)]).elements, m2 = bend(sp), m1 = bend(r.b.Spine1), M = this.patch.matrix; m2.forEach((v, i) => { M.elements[i] = v * .75 + m1[i] * .25; }); M.multiply(this.sewn); } // sewn to the top of the pack
  }
  updateHeli(dt) { const h = this.heli; if (!h) return; h.t += dt; const k = clamp(h.t / 9, 0, 1), e = 1 - Math.pow(1 - k, 3); h.y = 55 * (1 - e); if (this.state === 'won') { h.up = (h.up || 0) + dt; h.y = h.up * h.up * 1.6; } h.root.position.set(h.x, h.y, h.z - 60 * (1 - e) - (h.up || 0) ** 2 * 2); h.root.rotation.set(h.up ? -.12 : (1 - e) * .18, Math.PI / 2 * .0 + .5, 0); h.rotor.rotation.y += dt * 27; h.tail.rotation.x += dt * 34; if (h.y < 14 && Math.random() < dt * 40) { const a = Math.random() * 6.3, k = this.fx.lit; this.fx.smoke.emit(h.x + Math.cos(a) * 4, .3, h.z + Math.sin(a) * 4, Math.cos(a) * 9, .6, Math.sin(a) * 9, 1.6, 1.5, 4.5, .62 * k, .5 * k, .38 * k, .3, { drag: 1.3 }); } if (h.y < .1 && !h.box) h.box = this.world.phys.add(h.x, 0, h.z, 3, 3, 6); }

  updateCamera(dt) {
    const P = this.player, c = this.cam, cam = this.camera, sh = this.fx.shake, j = () => (Math.random() - .5) * sh; let fov = 62;
    if (P.scope) { const d = this.scopeDir(), T = this.target; if (!this.wasScope) { this.wasScope = true; let p = P.y > 4 ? -.16 : 0; if (T) { const e = V(P.x, P.y + 1.55, P.z), w = T.p.clone().sub(e).normalize(); P.yaw = Math.atan2(-w.x, -w.z); p = Math.asin(w.y); } else { const eye = { x: P.x, y: P.y + 1.55, z: P.z }, near = this.enemies.filter(e => e.alive && this.world.phys.los(eye, { x: e.x, y: e.y + 1.3, z: e.z })).map(e => [Math.hypot(e.x - P.x, e.z - P.z) + (e.tag && e.tag === this.def.stages[this.stage]?.g ? 0 : 200), e]).sort((a, b) => a[0] - b[0])[0]; if (near) { const e = near[1]; P.yaw = Math.atan2(-(e.x - P.x), -(e.z - P.z)); p = Math.atan2(e.y + 1.2 - P.y - 1.55, Math.hypot(e.x - P.x, e.z - P.z)); } } P.pitch = p; } else if (T && !held.up && !held.down && !held.left && !held.right) { const w = T.p.clone().sub(V(P.x, P.y + 1.55, P.z)).normalize(); P.yaw += angDiff(P.yaw, Math.atan2(-w.x, -w.z)) * ease(3, dt); P.pitch += (Math.asin(w.y) - P.pitch) * ease(3, dt); } cam.position.set(P.x, P.y + 1.55, P.z).addScaledVector(d, P.y > 4 ? .75 : .3); const sway = .0016; cam.rotation.set(P.pitch + Math.sin(this.t * 1.1) * sway + j() * .1, P.yaw + Math.cos(this.t * .8) * sway + j() * .1, 0, 'YXZ'); cam.fov += (13 - cam.fov) * ease(16, dt); c.yaw = P.yaw; cam.updateProjectionMatrix(); return; }
    this.wasScope = false; if (this.state === 'dying' || this.state === 'dead') c.yaw += dt * .15; else c.yaw += angDiff(c.yaw, P.yaw) * ease(P.tank ? 3.2 : 8.5, dt);
    const T = this.target; let pitch = P.y > 4 ? -.3 : -.075; if (P.climb) pitch = .12; if (T && T.o.alive && !P.tank) { const v = T.p.clone().sub(V(P.x, P.y + 1.9, P.z)); pitch = clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)) * .8 - .06, -.65, .35); } if (P.tank) pitch = -.17; c.pitch += (pitch - c.pitch) * ease(3.5, dt);
    const aim = P.aimT > 0 && !P.tank, dist = P.tank ? 9.5 : this.state === 'dying' || this.state === 'dead' ? 5 : aim ? 2.5 : 3.3, side = P.tank ? 0 : P.climb ? .3 : aim ? .8 : .95, up = P.tank ? 4.1 : this.state === 'dying' || this.state === 'dead' ? 2.6 : 1.86; if (aim) fov = 55; if (P.speed > 5 && !P.tank) fov = 65;
    const f = fwdOf(c.yaw), r = V(Math.cos(c.yaw), 0, -Math.sin(c.yaw)), cp = Math.cos(c.pitch), look = V(f.x * cp, Math.sin(c.pitch), f.z * cp); const k = ease(22, dt); c.px = (c.px ?? P.x) + (P.x - (c.px ?? P.x)) * k; c.py = (c.py ?? P.y) + (P.y - (c.py ?? P.y)) * ease(12, dt); c.pz = (c.pz ?? P.z) + (P.z - (c.pz ?? P.z)) * k; if (Math.hypot(c.px - P.x, c.pz - P.z) > 6) { c.px = P.x; c.py = P.y; c.pz = P.z; }
    const own = P.tank?.box, ph = this.world.phys, bi = own ? ph.boxes.indexOf(own) : -1; if (bi >= 0) ph.boxes.splice(bi, 1); const head = V(c.px, c.py + up, c.pz), sd = Math.min(side, Math.max(.05, ph.ray(head, r, side + .3) - .3)); const piv = head.addScaledVector(r, sd), back = look.clone().negate(), room = ph.ray(piv, back, dist + .4); const want = Math.min(dist, Math.max(.5, room - .35)); c.dist += (want - c.dist) * (want < c.dist ? 1 : ease(4, dt)); if (own) ph.boxes.push(own);
    cam.position.copy(piv).addScaledVector(back, c.dist); cam.position.y = Math.max(.35, cam.position.y); cam.position.x += j() * .22; cam.position.y += j() * .22; cam.rotation.set(c.pitch + j() * .03, c.yaw + j() * .03, j() * .03, 'YXZ'); cam.fov += (fov - cam.fov) * ease(7, dt); cam.updateProjectionMatrix();
  }
}
function setTimeout2(G, t, f) { (G.timers ||= []).push({ t, f, l: G.world }); }
function runTimers(G, dt) { const l = G.timers || []; G.timers = []; for (const q of l) { if (q.l !== G.world) continue; if ((q.t -= dt) <= 0) q.f(); else G.timers.push(q); } }
