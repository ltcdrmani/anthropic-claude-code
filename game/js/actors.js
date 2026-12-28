// Enemies, enemy tanks and hostages: senses, decisions and movement.
import * as THREE from 'three';
import { Soldier } from './soldier.js';
import { buildTank } from './vehicles.js';
import { audio } from './audio.js';

export const TYPES = {
  guard:  { hp: 60,  gun: 'ak', uniform: 'guard', speed: 3.0, burst: 2, rate: .19, rest: 1.5, dmg: 1, acc: 1, near: 7, far: 22 },
  rifle:  { hp: 80,  gun: 'ak', uniform: 'rifle', speed: 3.6, burst: 4, rate: .13, rest: 1.25, dmg: 1, acc: 1, near: 8, far: 26 },
  smg:    { hp: 65,  gun: 'uzi', uniform: 'rifle', speed: 4.4, burst: 7, rate: .085, rest: 1.1, dmg: .65, acc: .85, near: 4, far: 13 },
  elite:  { hp: 125, gun: 'ak', uniform: 'elite', speed: 4.0, burst: 5, rate: .11, rest: .95, dmg: 1.15, acc: 1.2, near: 8, far: 28 },
  heavy:  { hp: 260, gun: 'mg', uniform: 'elite', speed: 2.0, burst: 14, rate: .1, rest: 1.6, dmg: .8, acc: .8, near: 8, far: 32, scale: 1.08 },
  sniper: { hp: 70,  gun: 'sniper', uniform: 'guard', speed: 2.5, burst: 1, rate: 1, rest: 3.0, dmg: 3.4, acc: 1.5, near: 20, far: 95, still: true, warn: 1.0 },
  rpg:    { hp: 80,  gun: 'launcher', uniform: 'guard', speed: 3.0, burst: 1, rate: 1, rest: 4.0, dmg: 1, acc: 1, near: 12, far: 45, rocket: true },
  boss:   { hp: 1500, gun: 'mg', uniform: 'boss', speed: 3.4, burst: 18, rate: .085, rest: 1.2, dmg: 1, acc: 1, near: 9, far: 34, scale: 1.14 },
};
const turn = (a, b, m) => { let d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + Math.max(-m, Math.min(m, d)); };
export const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// Line of sight to the player, ignoring the vehicle they are sitting in.
const sees = (ph, P, a, b) => { const o = P.tank?.box, i = o ? ph.boxes.indexOf(o) : -1; if (i >= 0) ph.boxes.splice(i, 1); const r = ph.los(a, b); if (i >= 0) ph.boxes.push(o); return r; };
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

export class Enemy {
  constructor(G, type, x, z, o = {}) {
    const t = this.t = TYPES[type]; this.G = G; this.type = type; this.tag = o.g; this.x = this.hx = x; this.z = this.hz = z; this.y = 0; this.vy = 0; this.still = t.still || o.still;
    if (o.tw) { const w = G.world.towers[o.tw]; this.x = this.hx = w.x + (o.dx || 0); this.z = this.hz = w.z + (o.dz || 0); this.y = w.y; this.still = this.perch = true; }
    else if (!G.world.phys.free(x, z)) { const c = G.world.phys.nearestFree(x, z); if (c) { this.x = this.hx = c[0] + .5 - G.world.hx; this.z = this.hz = c[1] + .5 - G.world.hz; } }
    this.hp = this.max = t.hp * (type === 'boss' ? 1 : G.diff.hp); this.yaw = o.yaw ?? Math.random() * 6.3; this.patrol = o.p ? [[this.x, this.z], o.p] : null; this.pi = 1; this.state = 'patrol'; this.aware = 0; this.see = false; this.sense = Math.random() * .2; this.rest = 1; this.shots = 0; this.cool = 0; this.lost = 0; this.path = []; this.think = 0; this.pause = Math.random() * 3; this.speed = 0; this.alive = true; this.last = null; this.stuck = 0; this.stepT = 0;
    this.rig = new Soldier(G.scene, t.uniform, t.gun); if (t.scale) this.rig.root.scale.setScalar(t.scale); if (o.hunt) { this.alert(true); this.hunt = true; }
  }
  get eye() { return { x: this.x, y: this.y + 1.55, z: this.z }; }
  alert(quiet) { if (this.state === 'combat' || !this.alive) return; this.state = 'combat'; this.rest = this.G.diff.react * (.7 + Math.random() * .6); this.lost = 0; this.last = { x: this.G.player.x, z: this.G.player.z }; this.think = 0; if (!quiet) for (const e of this.G.enemies) if (e !== this && e.alive && Math.hypot(e.x - this.x, e.z - this.z) < 16) e.hear(this.last); }
  hear(p) { if (this.state === 'combat' || !this.alive) return; this.state = 'search'; this.last = { ...p }; this.path = []; this.think = 0; this.searchT = 9; this.aware = Math.max(this.aware, .5); }
  hurt(d, from) { if (!this.alive) return; this.hp -= d; this.flinch = .18; if (this.type === 'boss' && !this.called && this.hp < this.max * .5) { this.called = true; this.G.bossCall(this); } if (this.hp <= 0) { this.alive = false; this.rig.kill(); this.deadT = 0; this.G.onKill(this); } else if (from) this.alert(); }
  goto(x, z) { this.path = this.G.world.phys.path(this.x, this.z, x, z); }
  walk(dt, sp) {
    const p = this.path[0]; if (!p) { this.speed = 0; return false; } const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz); if (d < .4) { this.path.shift(); return this.path.length > 0; }
    const ox = this.x, oz = this.z; this.G.world.phys.move(this, dx / d * sp * dt, dz / d * sp * dt); const m = Math.hypot(this.x - ox, this.z - oz) / dt; this.speed += (m - this.speed) * Math.min(1, dt * 8); this.mdir = yawTo(dx, dz);
    if (m < sp * .3) { this.stuck += dt; if (this.stuck > .8) { this.stuck = 0; this.path = []; } } else this.stuck = 0; return true;
  }
  update(dt) {
    const G = this.G, P = G.player, ph = G.world.phys, t = this.t;
    if (!this.alive) { this.deadT += dt; if (this.y > 0 && !this.perch) this.y = Math.max(0, this.y - 6 * dt); this.rig.update(dt, this); return; }
    const dx = P.x - this.x, dz = P.z - this.z, dy = P.y + 1.2 - (this.y + 1.5), dist = Math.hypot(dx, dz), toP = yawTo(dx, dz), D = G.diff; let aiming = false;
    if ((this.sense -= dt) <= 0) { this.sense = .14; const view = P.dead ? 0 : (P.tank ? 60 : this.type === 'sniper' ? 100 : D.view * G.weather.sight) * (this.state === 'patrol' ? 1 : 1.5), fov = this.state === 'combat' ? 3.2 : 1.05; this.see = dist < view && Math.abs(angDiff(this.yaw, toP)) < fov && sees(ph, P, this.eye, { x: P.x, y: P.y + (P.tank ? 1.9 : 1.35), z: P.z }) || (dist < 1.6 && !P.dead && this.state === 'combat');
      if (this.see) { this.aware += .14 * (this.state === 'patrol' ? D.notice * (2.2 - Math.min(1.7, dist / view * 1.7)) : 4); if (this.aware >= 1) this.alert(); } else if (this.state === 'patrol') this.aware = Math.max(0, this.aware - .05); }
    if (this.flinch > 0) this.flinch -= dt;
    if (this.state === 'patrol') {
      if (this.patrol && !this.still) { if (this.pause > 0) { this.pause -= dt; this.speed = 0; if (this.path.length) this.pause = 0; } else if (!this.path.length) { this.goto(...this.patrol[this.pi]); this.pi ^= 1; this.pause = this.path.length ? 0 : 2; this.arr = true; } if (this.path.length && !this.walk(dt, 1.45)) this.pause = 1.5 + Math.random() * 2.5; if (this.speed > .3) this.yaw = turn(this.yaw, this.mdir, 4 * dt); }
      else { this.speed = 0; this.pause -= dt; if (this.pause < 0) { this.pause = 2.5 + Math.random() * 4; this.look = this.yaw + (Math.random() - .5) * 2.4; } if (this.look != null) this.yaw = turn(this.yaw, this.look, 1.3 * dt); }
    } else if (this.state === 'search') {
      if ((this.think -= dt) <= 0) { this.think = 2.5; if (!this.still) this.goto(this.last.x + (Math.random() - .5) * 6, this.last.z + (Math.random() - .5) * 6); } if (this.walk(dt, t.speed * .7)) this.yaw = turn(this.yaw, this.mdir, 6 * dt); else this.yaw = turn(this.yaw, yawTo(this.last.x - this.x, this.last.z - this.z) + Math.sin(this.searchT) * .8, 2.5 * dt);
      if ((this.searchT -= dt) <= 0) { this.state = 'patrol'; this.aware = 0; this.path = []; if (this.patrol) this.pause = 0; else if (!this.still) { this.patrol = [[this.x, this.z], [this.hx, this.hz]]; this.pi = 1; this.pause = .5; } }
    } else {
      if (this.see) { this.lost = 0; this.last = { x: P.x, z: P.z }; } else this.lost += dt;
      if (P.dead) { this.speed = 0; this.path = []; }
      else if (!this.still) {
        if ((this.think -= dt) <= 0) {
          this.think = 1.8 + Math.random() * 2;
          if (P.y > 4 && (!P.tank || P.tank.air) && !(this.see && dist > 14 && dist < t.far)) { // player is up a tower: back off to where shots are possible, for both sides
            for (let k = 0; k < 8; k++) { const a = Math.random() * 6.3, r = 17 + Math.random() * 12, nx = P.x + Math.cos(a) * r, nz = P.z + Math.sin(a) * r; if (Math.abs(nx) < G.world.hx - 2 && Math.abs(nz) < G.world.hz - 2 && ph.free(nx, nz) && ph.los({ x: nx, y: 1.5, z: nz }, { x: P.x, y: P.y + 1.35, z: P.z })) { this.goto(nx, nz); this.think = 5; break; } }
          } else if (!this.see || dist > t.far) { this.goto(this.last.x + (Math.random() - .5) * 3, this.last.z + (Math.random() - .5) * 3); if (this.hunt) this.last = { x: P.x, z: P.z }; }
          else { const a = Math.atan2(-dz, -dx) + (Math.random() - .5) * 1.5, r = Math.max(t.near, Math.min(t.far * .8, dist + (Math.random() - .6) * 7)), nx = P.x + Math.cos(a) * r, nz = P.z + Math.sin(a) * r; if (ph.free(nx, nz)) this.goto(nx, nz); }
        }
        this.walk(dt, this.shots > 0 && this.see ? 1.5 : t.speed * (this.flinch > 0 ? .4 : 1));
      } else this.speed = 0;
      if (this.see) { this.yaw = turn(this.yaw, toP, 6.5 * dt); aiming = true; } else if (this.speed > .3) this.yaw = turn(this.yaw, this.mdir, 6 * dt); else this.yaw = turn(this.yaw, yawTo(this.last.x - this.x, this.last.z - this.z), 3 * dt);
      if (!this.hunt && this.lost > 11) { this.state = 'search'; this.searchT = 7; this.think = 0; }
      this.rest -= dt; this.cool -= dt;
      if (this.see && !P.dead && Math.abs(angDiff(this.yaw, toP)) < .35) {
        if (this.rest <= 0 && this.shots <= 0) { if (t.warn && !this.warned) { this.warned = true; this.rest = t.warn; G.fx.fire.emit(this.x, this.y + 1.6, this.z, 0, 0, 0, .8, 1.6, .4, 6, 1, .6, 1); } else { this.warned = false; this.shots = Math.ceil(t.burst * (.6 + Math.random() * .6)); } }
        if (this.shots > 0 && this.cool <= 0) { this.shots--; this.cool = t.rate; if (!this.shots) this.rest = t.rest * D.rest * (.7 + Math.random() * .7); this.fire(dist); }
      }
    }
    if (this.path.length === 0 && this.state !== 'patrol' && this.speed > 0 && this.still) this.speed = 0;
    if (!this.perch) { const g = ph.ground(this.x, this.z, this.y + .05); this.y += (g - this.y) * Math.min(1, dt * 12); }
    if (this.speed > .5 && dist < 30 && (this.stepT -= dt * this.speed) <= 0) { this.stepT = 1.5; audio.step(this.speed > 2.4, this.x, this.z, 1.6); }
    const L = Math.hypot(dx, dy, dz) || 1; this.rig.update(dt, { x: this.x, y: this.y, z: this.z, yaw: this.yaw, speed: this.speed, back: this.speed > .5 && this.mdir != null && Math.abs(angDiff(this.yaw, this.mdir)) > 1.9, aiming, dir: aiming ? new THREE.Vector3(dx / L, dy / L, dz / L) : null });
  }
  fire(dist) {
    const G = this.G, P = G.player, t = this.t, m = this.rig.muzzle(new THREE.Vector3()), to = new THREE.Vector3(P.x, P.y + (P.tank ? 1.6 : 1.2), P.z), d = to.clone().sub(m).normalize(); this.rig.recoil = 1;
    if (t.rocket) { G.shoot({ from: m, dir: d.add(new THREE.Vector3((Math.random() - .5) * .05, .02, (Math.random() - .5) * .05)).normalize(), speed: 30, dmg: 42 + G.level * 2, blast: 4.2, enemy: true, rocket: true }); audio.shot('rocket', this.x, this.z); G.fx.puff(m.x - d.x * 1.6, m.y, m.z - d.z * 1.6, 5, 1.8, 1, .4, [.8, .78, .74], .4, 1.6); return; }
    G.fx.muzzle(m, d, t.gun === 'mg' ? 1.2 : .9); audio.shot(t.gun, this.x, this.z);
    let p = G.diff.acc * t.acc * Math.max(.15, 1.25 - dist / (t.far * 1.5)); if (P.speed > 2.5) p *= .62; if (P.y > 4) p *= P.tank ? 1.3 : .5; if (P.air) p *= .6; const hit = (P.tank && !P.tank.air) || Math.random() < p * (P.tank ? 1.5 : 1), miss = hit ? .12 : .9;
    const e = to.clone().add(new THREE.Vector3((Math.random() - .5) * 2 * miss, (Math.random() - .3) * miss, (Math.random() - .5) * 2 * miss)); const r = e.clone().sub(m).normalize(), L = hit ? m.distanceTo(e) : Math.min(90, G.world.phys.ray(m, r, 90), r.y < 0 ? -m.y / r.y : 90), end = m.clone().addScaledVector(r, L); G.fx.tracer(m, end, [6, 2.6, 1]);
    if (hit) G.hurtPlayer(G.diff.dmg * t.dmg * (P.tank ? P.tank.air ? 1.2 : .2 : 1), this); else if (L < 85) G.fx.impact(end);
  }
  dispose() { this.rig.dispose(); }
}

export class EnemyTank {
  constructor(G, x, z, o = {}) { this.G = G; this.x = x; this.z = z; this.y = 0; this.yaw = o.yaw ?? Math.PI; this.tag = o.g || 'etank'; this.hp = this.max = 420 + G.level * 18; this.alive = true; this.isTank = true; this.reload = 3 + Math.random() * 2; this.think = 0; this.path = []; this.ty = this.yaw; this.speed = 0; this.m = buildTank('enemy'); G.scene.add(this.m.root); this.see = false; this.sense = 0; this.home = [x, z]; this.box = G.world.solid(x, 0, z, 3.6, 2.3, 3.6, { mobile: this }); this.pitch = 0; }
  hurt(d) { if (!this.alive) return; this.hp -= d; this.awake = true; if (this.hp <= 0) { this.alive = false; const g = this.G; g.fx.explode(this.x, 1.6, this.z, 9); audio.boom(this.x, this.z, 1.2); g.burn(this.m.root); g.fx.blaze(this.x, 1.9, this.z, 1.4, 60); this.m.turret.rotation.z = .12; this.m.turret.position.y += .1; g.onKill(this); } }
  hear() { this.awake = true; } alert() { this.awake = true; }
  update(dt) {
    if (!this.alive) return; const G = this.G, P = G.player, ph = G.world.phys, dx = P.x - this.x, dz = P.z - this.z, d = Math.hypot(dx, dz), R = 2.0; const i = ph.boxes.indexOf(this.box); if (i >= 0) ph.boxes.splice(i, 1);
    if ((this.sense -= dt) <= 0) { this.sense = .2; this.see = !P.dead && d < 75 && sees(ph, P, { x: this.x, y: 2.3, z: this.z }, { x: P.x, y: P.y + 1.4, z: P.z }); if (this.see) this.awake = true; }
    let sp = 0; if (this.awake && !P.dead) {
      if ((this.think -= dt) <= 0) { this.think = 4 + Math.random() * 3; if (!this.see || d > 42) this.path = ph.path(this.x, this.z, P.x + (Math.random() - .5) * 14, P.z + (Math.random() - .5) * 14, true); else if (Math.random() < .7) { const a = Math.random() * 6.3; this.path = ph.path(this.x, this.z, this.x + Math.cos(a) * 11, this.z + Math.sin(a) * 11, true); } else this.path = []; }
      const p = this.path[0]; if (p && !(this.see && d < 13)) { const w = yawTo(p.x - this.x, p.z - this.z); this.yaw = turn(this.yaw, w, .95 * dt); if (Math.hypot(p.x - this.x, p.z - this.z) < 2) this.path.shift(); else if (Math.abs(angDiff(this.yaw, w)) < .5) sp = 4.2; }
      const aim = this.see ? yawTo(dx, dz) : this.yaw; this.ty = turn(this.ty, aim, 1.15 * dt); this.reload -= dt;
      if (this.see && this.reload < 0 && Math.abs(angDiff(this.ty, yawTo(dx, dz))) < .07) { this.reload = Math.max(2.6, 4.6 - G.level * .16); const m = this.m.barrel.localToWorld(new THREE.Vector3(0, 0, -4.5)), lead = d / 48; const to = new THREE.Vector3(P.x + (P.vx || 0) * lead * .55 + (Math.random() - .5) * 2.2, P.y + (P.tank ? 1.2 : .5), P.z + (P.vz || 0) * lead * .55 + (Math.random() - .5) * 2.2); G.shoot({ from: m, dir: to.sub(m).normalize(), speed: 48, dmg: 48 + G.level * 2, blast: 4.5, enemy: true }); G.fx.muzzle(m, new THREE.Vector3(-Math.sin(this.ty), 0, -Math.cos(this.ty)), 5); audio.shot('cannon', this.x, this.z); this.kick = 1; }
    }
    this.speed += (sp - this.speed) * Math.min(1, dt * 2); if (this.speed > .05) ph.move(this, -Math.sin(this.yaw) * this.speed * dt, -Math.cos(this.yaw) * this.speed * dt, R, 2.3, .5, b => G.crush(b)); if (this.speed > 1 && Math.random() < dt * 8) G.fx.puff(this.x + Math.sin(this.yaw) * 3, .3, this.z + Math.cos(this.yaw) * 3, 1, 2.6, 1.6, .3);
    Object.assign(this.box, { x0: this.x - 1.8, x1: this.x + 1.8, z0: this.z - 1.8, z1: this.z + 1.8 }); ph.boxes.push(this.box); this.kick = (this.kick || 0) * Math.exp(-dt * 6);
    const m = this.m; m.root.position.set(this.x, 0, this.z); m.root.rotation.set(this.kick * .03, this.yaw, 0); m.turret.rotation.y = this.ty - this.yaw; m.barrel.position.z = -1.5 + this.kick * .5;
  }
  dispose() { this.G.scene.remove(this.m.root); this.m.root.traverse(o => o.geometry?.dispose()); }
}

export class Hostage {
  constructor(G, x, z) { this.G = G; this.x = x; this.z = z; this.y = 0; this.yaw = Math.PI; this.free = false; this.path = []; this.think = 0; this.speed = 0; this.rig = new Soldier(G.scene, G.hostages.length % 2 ? 'hostage2' : 'hostage', null); this.stuck = 0; }
  update(dt) {
    const G = this.G, P = G.player, d = Math.hypot(P.x - this.x, P.z - this.z);
    if (this.free) { this.think -= dt; if (d > 3.4 && (P.y < 2 || P.tank?.air)) { if (this.think <= 0) { this.think = .6; this.path = G.world.phys.path(this.x, this.z, P.x, P.z); } const w = Enemy.prototype.walk.call(this, dt, d > 8 ? 6.2 : 4.2); if (w && this.mdir != null) this.yaw = turn(this.yaw, this.mdir, 8 * dt); } else { this.speed *= .8; this.path = []; } }
    else if (d < 12) this.yaw = turn(this.yaw, yawTo(P.x - this.x, P.z - this.z), 2 * dt);
    this.rig.update(dt, { x: this.x, y: 0, z: this.z, yaw: this.yaw, speed: this.speed, kneel: !this.free, captive: !this.free });
  }
  dispose() { this.rig.dispose(); }
}
