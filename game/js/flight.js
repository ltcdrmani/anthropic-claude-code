// The helicopter you fly. It behaves like the tank: walk up, press E, and it becomes the player's vehicle.
import * as THREE from 'three';
import { buildGunship } from './vehicles.js';
import { audio } from './audio.js';
import { angDiff } from './actors.js';
import { held, mouse, look } from './input.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (r, dt) => 1 - Math.exp(-r * dt);
export const ROCKETS = 6, CEILING = 30;
const R = 1.5; // body radius used for collisions

export function spawnHeli(G) {
  const p = G.world.pads[0]; if (!p) return null; const m = buildGunship(), hp = 420 + G.level * 28; G.scene.add(m.root);
  const h = { air: true, x: p.x, z: p.z, y: 0, pad: p, yaw: p.ry, hp, max: hp, m, vx: 0, vz: 0, vy: 0, spin: 0, pitch: 0, roll: 0, rockets: ROCKETS, load: 0, cool: 0, mg: 0, side: 1, speed: 0 };
  h.box = G.world.phys.add(p.x, 0, p.z, R * 2, 2.6, R * 2, { mobile: h }); return h;
}
export function board(G, h) { const P = G.player; P.tank = h; h.view = null; h.land = false; h.auto = 0; P.scope = P.focus = false; P.reloadT = 0; P.yaw = h.yaw; G.vp = -.2; G.turnV = 0; G.rig.visible(false); G.ui.weapon(G); audio.click(500, .6); G.ui.toast('Space: up.  Shift: down.  G: rocket.  E: land'); }
// E while flying: come down and get out, if there is open ground below.
export function toggleLanding(G) { const h = G.player.tank; if (h.y < .6) { G.leaveTank(); return; } if (!h.land && !openGround(G, h)) { G.ui.toast('Fly over open ground to land'); return; } h.land = !h.land; h.auto = 0; G.ui.toast(h.land ? 'Landing' : 'Landing stopped'); }
function openGround(G, h) { return !G.world.phys.boxes.some(b => b !== h.box && b.y1 > .4 && b.y0 < h.y + 1 && h.x > b.x0 - R && h.x < b.x1 + R && h.z > b.z0 - R && h.z < b.z1 + R); }

export function fly(G, dt) {
  const P = G.player, h = P.tank, ph = G.world.phys, i = ph.boxes.indexOf(h.box); if (i >= 0) ph.boxes.splice(i, 1);
  h.spin = Math.min(1, h.spin + dt / 1.3); const mo = mouse.on; if (mo && mouse.idle > 2.5 && (held.left || held.right)) mouse.on = false;
  const tn = (held.left || (!mo && held.sideL) ? 1 : 0) - (held.right || (!mo && held.sideR) ? 1 : 0), side = mo ? (held.sideR ? 1 : 0) - (held.sideL ? 1 : 0) : 0, mv = (held.up ? 1 : 0) - (held.down ? .6 : 0), yaw0 = h.yaw;
  G.turnV += (tn * 1.7 - G.turnV) * ease(5, dt);
  if (mo) { if (h.view == null) h.view = h.yaw; const lk = look(dt, 1); h.view += lk.x + G.turnV * dt; G.vp = clamp(G.vp + lk.y, -1.15, .3); h.yaw += clamp(angDiff(h.yaw, h.view) * 4, -2.1, 2.1) * dt; } else { h.view = null; h.yaw += G.turnV * dt; }
  const g = ph.ground(h.x, h.z, h.y, R, .4), low = h.y - g, ready = h.spin > .75;
  if (h.land && (mv || side || held.rise)) h.land = false; // any movement takes back control
  if (ready && low < .3 && (mv > 0 || side) && !held.sink) h.auto = 1; if (h.auto && (low > 4.5 || held.sink)) h.auto = 0; // pushing forward on the ground lifts off by itself
  let up = held.rise && ready ? 6.5 : held.sink || h.land ? -5.5 : h.auto ? 4 : 0; if (up < 0) up = Math.max(up, -(.9 + low * 1.3)); if (up > 0) up = Math.min(up, Math.max(0, (CEILING - h.y) * 1.5));
  h.vy += (up - h.vy) * ease(3.2, dt); h.y = Math.max(g, h.y + h.vy * dt); if (h.y <= g && h.vy < 0) { if (h.vy < -.5) { audio.step(true, h.x, h.z, 3); } h.vy = 0; }
  const f = V(-Math.sin(h.yaw), 0, -Math.cos(h.yaw)), r = V(Math.cos(h.yaw), 0, -Math.sin(h.yaw)), can = low > .5 && !h.land ? 1 : 0, a = mv * 17 * can, s = side * 11 * can;
  h.vx += (f.x * a + r.x * s - h.vx) * ease(low < .1 ? 8 : 1.25, dt); h.vz += (f.z * a + r.z * s - h.vz) * ease(low < .1 ? 8 : 1.25, dt);
  const ox = h.x, oz = h.z, v = Math.hypot(h.vx, h.vz); ph.move(h, h.vx * dt, h.vz * dt, R, 3.4, .4); const rx = (h.x - ox) / dt, rz = (h.z - oz) / dt, real = Math.hypot(rx, rz); h.bump = Math.max(0, (h.bump || 0) - dt);
  if (real < v * .6 && v > 3) { const edge = Math.abs(h.x) > ph.hx - R - .1 || Math.abs(h.z) > ph.hz - R - .1; if (v > 8 && !h.bump && !edge) { h.bump = 1; G.hurtPlayer(v * 2.5); G.fx.shake = .6; audio.boom(h.x, h.z, .35); } h.vx = rx; h.vz = rz; }
  Object.assign(h.box, { x0: h.x - R, x1: h.x + R, y0: h.y, y1: h.y + 2.6, z0: h.z - R, z1: h.z + R }); ph.boxes.push(h.box); const off = low > 1.5; if (off !== h.off) { h.off = off; ph.dirty = true; }
  P.x = h.x; P.z = h.z; P.y = h.y; P.yaw = h.yaw; P.speed = h.speed = real; P.vx = rx; P.vz = rz; P.air = false; P.vy = 0;
  const vf = h.vx * f.x + h.vz * f.z, vs = h.vx * r.x + h.vz * r.z; h.pitch += (-vf * .017 - (a - vf) * .006 * can - h.pitch) * ease(4, dt); h.roll += (-vs * .02 - (h.yaw - yaw0) / dt * -.1 * Math.min(1, v / 8) - h.roll) * ease(4, dt);
  // on its pad the crew patches it up and reloads
  if (low < .2 && Math.hypot(h.x - h.pad.x, h.z - h.pad.z) < 5) { h.hp = Math.min(h.max, h.hp + 35 * dt); h.load += dt * 3; } h.load += dt; if (h.rockets >= ROCKETS) h.load = 0; else if (h.load > 3.5) { h.load = 0; h.rockets++; G.ui.weapon(G); }

  const T = G.target = mo ? G.mouseAim(120) : G.findTarget(110, 1.0), A = T ? T.p : mo ? G.aimPt : V(h.x, 0, h.z).addScaledVector(f, 14 + h.y * 1.6).setY(.8); h.cool -= dt; h.mg -= dt; h.m.root.updateMatrixWorld(true);
  const q = h.m.root.worldToLocal(A.clone()).sub(h.m.gun.position), gy = clamp(Math.atan2(-q.x, -q.z), -1.9, 1.9), gp = clamp(Math.atan2(q.y, Math.hypot(q.x, q.z)), -1.3, .25); h.m.gun.rotation.set(gp, gy, 0, 'YXZ');
  if (held.fire && h.mg <= 0 && ready) { h.mg = .08; const m = h.m.gun.localToWorld(V(0, -.13, -1.3)), d = A.clone().sub(m).normalize(); for (const k of ['x', 'y', 'z']) d[k] += (Math.random() - .5) * .026; d.normalize(); G.stats.shots++; G.fx.muzzle(m, d, 1.5); G.bullet(m, d, 130, 26); G.fx.casing(m, r); audio.shot('mg'); G.fx.shake = Math.max(G.fx.shake, .05); if ((h.n = (h.n || 0) + 1) % 6 === 0) G.noise(h.x, h.z, 60); }
  if (h.want && h.cool <= 0) { if (h.rockets > 0 && ready) { h.rockets--; h.cool = .45; h.side *= -1; const m = h.m.root.localToWorld(V(h.side * 1.98, 1.16, -.9)), d = A.clone().sub(m).normalize(); G.shoot({ from: m, dir: d, speed: 70, dmg: 240, blast: 5.5, rocket: true }); G.fx.puff(m.x, m.y, m.z, 6, 1.6, .9, .4, [.8, .78, .74], .4, 1.4); G.fx.shake = Math.max(G.fx.shake, .2); audio.shot('rocket'); G.noise(h.x, h.z, 80); G.ui.weapon(G); } else if (h.rockets <= 0) { audio.dry(); G.ui.toast('Rockets reloading'); } } h.want = false;
  if (off && (h.heard = (h.heard || 0) - dt) <= 0) { h.heard = 1; G.noise(h.x, h.z, 42 * G.weather.sight); } // everyone nearby hears the rotor
  if (h.land && h.y < .15) { h.land = false; G.leaveTank(); }
}

// Runs every step, whether or not anyone is flying: rotor, engine wind-down, wreck and replacement.
export function updateHelicopter(G, dt) {
  const h = G.chopper; if (!h) return; const flying = G.player.tank === h, fx = G.fx, m = h.m;
  if (h.dead) { if (h.y > 0) { h.fall = (h.fall || 0) + 13 * dt; h.y = Math.max(0, h.y - h.fall * dt); h.yaw += 3.4 * dt; h.roll += (.5 - h.roll) * dt; if (Math.random() < .6) fx.puff(h.x, h.y + 2, h.z, 1, 2.4, 1.6, .6, [.14, .13, .12]); if (h.y <= 0) { fx.explode(h.x, 1, h.z, 8); audio.boom(h.x, h.z, 1.1); fx.blaze(h.x, 1.5, h.z, 1.3, 26); G.blast(h.x, .5, h.z, 5, 90); h.box = G.world.phys.add(h.x, 0, h.z, 3, 1.8, 3); h.roll = .25; h.pitch = -.08; } }
    if ((h.back -= dt) <= 0) { G.scene.remove(m.root); G.world.phys.remove(h.box); G.world.phys.dirty = true; G.chopper = spawnHeli(G); G.ui.toast('A replacement helicopter is on the pad'); return; } }
  else if (!flying) { h.spin = Math.max(0, h.spin - dt * .22); h.pitch *= .9; h.roll *= .9; }
  m.root.position.set(h.x, h.y, h.z); m.root.rotation.set(h.pitch, h.yaw, h.roll, 'YXZ'); if (flying && h.y > 1) { m.root.position.y += Math.sin(G.t * 1.7) * .06; m.root.rotation.z += Math.sin(G.t * 1.1) * .008; }
  if (!h.dead || h.y > 0) { m.rotor.rotation.y += h.spin * 31 * dt; m.tail.rotation.x += h.spin * 44 * dt; } m.blur.material.opacity = h.dead ? 0 : .2 * h.spin * h.spin; m.blur2.material.opacity = m.blur.material.opacity;
  if (!h.dead && h.spin > .5 && h.y < 11 && Math.random() < dt * 60 * (1 - h.y / 11)) { const a = Math.random() * 6.3, k = fx.lit, w = G.weather.now.wet, c = [.62 - .1 * w, .5, .38 + .1 * w]; fx.smoke.emit(h.x + Math.cos(a) * 3.4, .25, h.z + Math.sin(a) * 3.4, Math.cos(a) * 10, .5, Math.sin(a) * 10, 1.4, 1.2, 4, c[0] * k, c[1] * k, c[2] * k, .26 * (1 - w * .4), { drag: 1.4 }); }
}
// Shot down: the crewman is thrown clear and the wreck falls.
export function shotDown(G) { const P = G.player, h = P.tank; h.vx = h.vz = 0; G.leaveTank(true); h.dead = true; h.back = 22; G.world.phys.remove(h.box); G.world.phys.dirty = true; if (h.y < .1) h.y = .1; G.fx.explode(h.x, h.y + 1.5, h.z, 7); audio.boom(h.x, h.z); G.burn(h.m.root); P.hp = Math.min(P.hp, 60); P.invuln = 2.5; G.ui.toast('Helicopter lost. Another will reach the pad soon.'); }
