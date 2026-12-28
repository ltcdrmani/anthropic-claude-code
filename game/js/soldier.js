// The animated human figure: walk/run clips from the rig, with arms, head and torso posed by inverse kinematics
// so that hands really hold the weapon and the weapon really points at its target.
import * as THREE from 'three';
import { clone } from '../vendor/jsm/utils/SkeletonUtils.js';
import { A } from './assets.js';
import { buildGun } from './weapons.js';

const v = () => new THREE.Vector3(), q = () => new THREE.Quaternion();
const a0 = v(), b0 = v(), c0 = v(), d0 = v(), e0 = v(), t0 = v(), p0 = v(), g0 = v(), q0 = q(), q1 = q(), q2 = q(), m0 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const people = {};
// Each person is one mesh in two levels of detail, sharing a skeleton. The atlas holds skin, cloth, webbing and plastic, so shine is chosen by area.
function person(name) {
  if (people[name]) return people[name]; const m = new THREE.MeshStandardMaterial({ map: A.tex['h_' + name], normalMap: A.tex['h_' + name + '_n'], vertexColors: true, roughness: .92, metalness: 0 }); m.normalScale.set(1.15, 1.15);
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nvec2 at = vMapUv; if (at.x > .5 && at.y < .5) roughnessFactor = .6; else if (at.x < .125 && at.y > .75 && at.y < .875) roughnessFactor = .15; else if (at.x > .5 && at.x < .75 && at.y > .75) roughnessFactor = .5; else if (at.x < .25 && at.y > .5 && at.y < .75) roughnessFactor = .7;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 2.1;'); }; // light bounced from the ground, so faces stay readable in shade
  const p = people[name] = { m }; A.soldier.scene.traverse(o => { if (o.isMesh) for (const k of ['near', 'far']) if (o.name === name + '_' + k) p[k] = o.geometry; }); return p;
}
function basis(f, t, out) { const y = f.clone().normalize(), x = t.clone().addScaledVector(y, -t.dot(y)).normalize(), z = v().crossVectors(x, y); return out.setFromRotationMatrix(m0.makeBasis(x, y, z)); }
// Hand poses as (finger direction, thumb-side direction) in gun space.
const GRIP_R = basis(v().set(-.12, -.42, -1), v().set(0, 1, -.4), q()), GRIP_L = basis(v().set(.75, .35, -.6), v().set(-.55, 0, -.85), q()), GRIP_L2 = basis(v().set(.25, -.45, -1), v().set(0, 1, -.4), q());

export class Soldier {
  constructor(scene, uniform, gun) {
    this.scene = scene; this.root = new THREE.Group(); scene.add(this.root); const m = this.model = clone(A.soldier.scene); this.root.add(m); const k = this.k = person(uniform), extra = []; this.b = {};
    m.traverse(o => { if (o.isMesh) { if (o.name === uniform + '_near') { this.skin = o; o.material = k.m; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } else extra.push(o); } if (o.isBone) this.b[o.name.replace(/^mixamorig:?/, '')] = o; }); extra.forEach(o => o.removeFromParent());
    this.mixer = new THREE.AnimationMixer(m); this.act = {}; for (const c of A.soldier.animations) if (c.name !== 'TPose') { const a = this.act[c.name] = this.mixer.clipAction(c); a.play(); a.setEffectiveWeight(c.name === 'Idle' ? 1 : 0); a.time = Math.random() * c.duration; }
    this.root.updateMatrixWorld(true); this.hand = {}; this.curl = [];
    for (const s of ['Right', 'Left']) { const h = this.b[s + 'Hand'], inv = h.matrixWorld.clone().invert(), o = v().setFromMatrixPosition(h.matrixWorld), at = n => v().setFromMatrixPosition(this.b[s + 'Hand' + n].matrixWorld); const f = at('Middle1').sub(o).transformDirection(inv), t = at('Index1').sub(at('Pinky1')).transformDirection(inv); this.hand[s] = basis(f, t, q()).invert(); }
    for (const s of ['Right', 'Left']) for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (const i of [1, 2, 3]) { const bone = this.b[`${s}Hand${f}${i}`]; if (bone) this.curl.push([bone, bone.quaternion.clone().multiply(q().setFromAxisAngle(X, f === 'Index' && i === 1 && s === 'Right' ? .5 : 1.0))]); }
    this.aim = 0; this.recoil = 0; this.slash = 0; this.dead = 0; this.climbT = 0; this.w = [1, 0, 0]; this.dir = v().set(0, 0, -1); this.setGun(gun); this.fall = Math.random() < .5 ? 1 : -1;
  }
  setGun(id) { if (this.gunId === id) return; this.gunId = id; if (this.gun) { this.scene.remove(this.gun); this.gun.traverse(o => o.geometry?.dispose()); } this.gun = id ? buildGun(id) : null; if (this.gun) this.scene.add(this.gun); }
  muzzle(out) { return this.gun ? this.gun.localToWorld(out.copy(this.gun.userData.muzzle)) : out.copy(this.root.position).setY(this.root.position.y + 1.4); }
  worldRot(bone, wq) { bone.parent.getWorldQuaternion(q2).invert(); bone.quaternion.copy(q2.multiply(wq)); bone.updateWorldMatrix(false, true); }
  spin(bone, axis, ang) { bone.getWorldQuaternion(q0); this.worldRot(bone, q1.setFromAxisAngle(axis, ang).multiply(q0)); }
  ik(side, target, pole, hq) {
    const u = this.b[side + 'Arm'], l = this.b[side + 'ForeArm'], h = this.b[side + 'Hand']; a0.setFromMatrixPosition(u.matrixWorld); b0.setFromMatrixPosition(l.matrixWorld); c0.setFromMatrixPosition(h.matrixWorld);
    const L1 = a0.distanceTo(b0), L2 = b0.distanceTo(c0), D = d0.copy(target).sub(a0), dist = Math.min(L1 + L2 - .004, Math.max(.12, D.length())); D.normalize(); const cs = Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)));
    p0.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); e0.copy(a0).addScaledVector(D, cs * L1).addScaledVector(p0, Math.sqrt(1 - cs * cs) * L1); const end = t0.copy(a0).addScaledVector(D, dist);
    u.getWorldQuaternion(q0); q1.setFromUnitVectors(b0.sub(a0).normalize(), c0.copy(e0).sub(a0).normalize()); this.worldRot(u, q1.multiply(q0));
    b0.setFromMatrixPosition(l.matrixWorld); c0.setFromMatrixPosition(h.matrixWorld); l.getWorldQuaternion(q0); q1.setFromUnitVectors(c0.sub(b0).normalize(), end.sub(b0).normalize()); this.worldRot(l, q1.multiply(q0)); if (hq) this.worldRot(h, hq);
  }
  // s: {x,y,z,yaw,speed,back,aiming,dir,air,climb,kneel,captive,lod}
  update(dt, s) {
    const r = this.root; r.position.set(s.x, s.y, s.z); r.rotation.set(0, s.yaw, 0);
    const cam = Soldier.camera; if (cam) { const d = Math.hypot(cam.position.x - s.x, cam.position.y - s.y, cam.position.z - s.z) * cam.fov / 60, g = d > (Soldier.near || 22) * (this.skin.geometry === this.k.far ? .9 : 1) ? this.k.far : this.k.near; if (this.skin.geometry !== g) this.skin.geometry = g; }
    if (this.dead) return this.die(dt, s);
    const sp = Math.abs(s.speed), run = Math.max(0, Math.min(1, (sp - 1.9) / 1.8)), walk = Math.max(0, Math.min(1, sp / 1.2)) * (1 - run), tw = [1 - Math.min(1, walk + run), walk, run], k = 1 - Math.exp(-dt * 10);
    ['Idle', 'Walk', 'Run'].forEach((n, i) => { this.w[i] += (tw[i] - this.w[i]) * k; this.act[n].setEffectiveWeight(this.w[i]); }); const sg = s.back ? -1 : 1; this.act.Walk.timeScale = sg * Math.max(.6, sp / 1.55); this.act.Run.timeScale = sg * Math.max(.6, sp / 5.2) * 1.05;
    this.mixer.update(s.air ? dt * .15 : dt); this.model.position.y = 0; const B = this.b;
    r.updateMatrixWorld(true); const right = g0.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw)).clone(), fwd = v().set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
    if (s.kneel) { this.model.position.y = -.44; r.updateMatrixWorld(true); this.spin(B.RightUpLeg, right, .1); this.spin(B.LeftUpLeg, right, .1); this.spin(B.RightLeg, right, -1.62); this.spin(B.LeftLeg, right, -1.62); this.spin(B.RightFoot, right, -.75); this.spin(B.LeftFoot, right, -.75); this.spin(B.Spine, right, -.18); }
    if (s.air) { this.spin(B.RightUpLeg, right, .85); this.spin(B.RightLeg, right, -1.15); this.spin(B.LeftUpLeg, right, .2); this.spin(B.LeftLeg, right, -.7); }
    if (s.climb) { this.climbT += s.speed * dt * 2.6; const c = Math.sin(this.climbT), up = i => .25 + .5 * (.5 + .5 * i * c); this.spin(B.RightUpLeg, right, .3 + up(1)); this.spin(B.RightLeg, right, -.5 - up(1)); this.spin(B.LeftUpLeg, right, .3 + up(-1)); this.spin(B.LeftLeg, right, -.5 - up(-1));
      for (const [n, i] of [['Right', -1], ['Left', 1]]) { t0.copy(r.position).addScaledVector(right, n === 'Right' ? .24 : -.24).addScaledVector(fwd, .4).setY(s.y + 1.62 + i * c * .22); this.ik(n, t0.clone(), v().copy(right).multiplyScalar(n === 'Right' ? .6 : -.6).setY(-1)); } if (this.gun) this.gun.visible = false; return; }
    if (s.captive) { for (const [n, i] of [['Right', 1], ['Left', -1]]) { p0.setFromMatrixPosition(B.Head.matrixWorld); t0.copy(p0).addScaledVector(right, .125 * i).addScaledVector(fwd, -.03).setY(p0.y + .045); this.ik(n, t0.clone(), v().copy(right).multiplyScalar(i).addScaledVector(fwd, .25)); } return; }
    if (!this.gun) return; if (this.far = s.lod) { this.gun.visible = true; }
    this.gun.visible = true; for (const [bone, cq] of this.curl) bone.quaternion.copy(cq);
    this.aim += ((s.aiming ? 1 : 0) - this.aim) * (1 - Math.exp(-dt * 11)); this.recoil *= Math.exp(-dt * 13); if (s.dir) this.dir.lerp(s.dir, 1 - Math.exp(-dt * 18)).normalize();
    const pitch = Math.asin(Math.max(-1, Math.min(1, this.dir.y))) * this.aim, knife = this.gunId === 'knife'; this.spin(B.Spine1, right, pitch * .55 - .06 * this.aim); this.spin(B.Spine, right, -.05 - run * .05);
    if (this.aim > .3 && !knife) { this.spin(B.Spine1, UP, -.28 * this.aim); this.spin(B.Neck, UP, .28 * this.aim); this.spin(B.Head, right, pitch * .3); }
    const g = this.gun, sh = a0.setFromMatrixPosition(B.RightArm.matrixWorld).clone();
    if (knife) {
      this.slash = Math.max(0, this.slash - dt * 3.1); const u = 1 - this.slash, sw = this.slash > 0 ? Math.sin(Math.min(1, u * 1.35) * Math.PI) : 0, ac = this.slash > 0 ? -1 + 2 * Math.min(1, u * 1.35) : 0;
      const hand = sh.clone().addScaledVector(fwd, .3 + .36 * sw).addScaledVector(right, .06 - .32 * (ac + (this.slash > 0 ? 1 : 0)) * .8).setY(sh.y - .26 + .2 * sw); const d = fwd.clone().addScaledVector(right, -.45 - ac * .8 * sw).setY(.25 - .3 * sw).normalize();
      g.position.copy(hand); g.quaternion.setFromRotationMatrix(m0.lookAt(v(), d, UP)); g.updateMatrixWorld(); q0.copy(g.quaternion).multiply(GRIP_R).multiply(this.hand.Right); this.ik('Right', hand.clone().addScaledVector(d, -.08), v().copy(right).setY(-1), q0.clone());
      if (this.toss > 0) this.toss = Math.max(0, this.toss - 1 / 55); const tk = this.toss > 0 ? Math.sin(Math.min(1, (1 - this.toss) * 1.6) * Math.PI) : 0, lh = b0.setFromMatrixPosition(B.LeftArm.matrixWorld).clone().addScaledVector(fwd, .33).addScaledVector(right, .08); lh.y += .6 * tk - .2; this.ik('Left', lh, v().copy(right).multiplyScalar(-.7).setY(-1)); return;
    }
    const pist = this.gunId === 'pistol', low = v().copy(fwd).multiplyScalar(.75).addScaledVector(right, pist ? -.2 : -.62).setY(-.62).normalize(), d = low.lerp(this.dir, this.aim).normalize(), rt = v().crossVectors(d, UP).normalize(), up = v().crossVectors(rt, d);
    const reach = pist ? .47 : this.gunId === 'uzi' ? .36 : .27, k2 = this.recoil * .05, bob = Math.sin(performance.now() * .0017 + r.id) * .004;
    const grip = sh.clone().addScaledVector(d, (pist ? .28 : .2) * (1 - this.aim) + reach * this.aim - k2).addScaledVector(rt, (pist ? -.17 : -.07) * this.aim - .1 * (1 - this.aim)).addScaledVector(up, (pist ? .1 : .035) * this.aim + bob); grip.y -= .2 * (1 - this.aim);
    if (s.reloading) { const t = Math.sin(s.reloading * Math.PI); d.y -= .35 * t; d.normalize(); grip.y -= .06 * t; }
    g.position.copy(grip); g.quaternion.setFromRotationMatrix(m0.lookAt(v(), d, UP)); g.quaternion.multiply(q1.setFromAxisAngle(X, this.recoil * .06)); g.updateMatrixWorld();
    q0.copy(g.quaternion).multiply(GRIP_R).multiply(this.hand.Right); this.ik('Right', grip.clone().addScaledVector(d, -.075).addScaledVector(rt, .025).addScaledVector(up, .0), v().copy(right).multiplyScalar(.75).setY(-1), q0.clone());
    const f = g.localToWorld(v().copy(g.userData.fore)); if (this.toss > 0) { this.toss = Math.max(0, this.toss - 1 / 55); const u = 1 - this.toss, k = u < .28 ? u / .28 : Math.max(0, 1 - (u - .28) / .5), sh2 = b0.setFromMatrixPosition(B.LeftArm.matrixWorld).clone(), w = u < .28 ? -.32 * k : .55 * k; f.lerp(sh2.addScaledVector(fwd, w).addScaledVector(right, -.14).setY(sh2.y + .42 * k), Math.min(1, k * 1.6)); } // throwing a grenade overhand
    if (s.reloading) f.lerp(grip.clone().setY(grip.y - .22), Math.abs(Math.sin(s.reloading * Math.PI * 2)));
    q0.copy(g.quaternion).multiply(pist ? GRIP_L2 : GRIP_L).multiply(this.hand.Left); this.ik('Left', f.addScaledVector(d, pist ? -.06 : -.05).addScaledVector(up, pist ? -.02 : -.055).addScaledVector(rt, pist ? 0 : -.045), v().copy(right).multiplyScalar(-.45).setY(-1), q0.clone());
  }
  kill() { this.dead = .001; const up = this.fall > 0, k1 = Math.random() * .3; // on the back a knee may point up; face down the shins lift instead
    if (this.gun) this.gunV = 1.2; this.pose = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'Spine', 'Neck'].map(n => { const b = this.b[n], r = () => (Math.random() - .5); const o = { LeftUpLeg: [up ? .5 + k1 : 0, 0, .18], RightUpLeg: [up ? .16 : 0, 0, -.2], LeftLeg: [up ? -.62 - k1 * 1.1 : -.5 - k1, 0, 0], RightLeg: [up ? -.2 : -.2 - k1, 0, 0], LeftArm: [.5, r(), r()], RightArm: [.4, r(), r()], LeftForeArm: [0, 0, .7 + r()], RightForeArm: [0, 0, -.7 + r()], Spine: [.1 * r(), .3 * r(), .25 * r()], Neck: [r() * .6, r(), 0] }[n]; return [b, b.quaternion.clone(), b.quaternion.clone().multiply(q().setFromEuler(new THREE.Euler(...o)))]; }); }
  die(dt, s) { // collapse: knees buckle, then the body tips over
    this.dead = Math.min(1, this.dead + dt * 1.75); const t = this.dead, e = t * t * (3 - 2 * t), f = Math.min(1, t * 1.6); for (const [b, a, z] of this.pose) b.quaternion.slerpQuaternions(a, z, Math.min(1, f * 1.2));
    this.root.rotation.set(this.fall * 1.5 * e, s.yaw, 0, 'YXZ'); this.root.position.y = s.y + .16 * e; if (this.gun) { const g = this.gun; this.gunV -= 9.8 * dt; g.position.y = Math.max(s.y + .04, g.position.y + this.gunV * dt); if (g.position.y > s.y + .05) g.rotation.z += dt * 3; else g.rotation.set(0, g.rotation.y, Math.PI / 2); }
  }
  visible(x) { this.root.visible = x; if (this.gun) this.gun.visible = x; }
  dispose() { this.scene.remove(this.root); this.setGun(null); this.mixer.stopAllAction(); this.root.traverse(o => o.skeleton?.dispose()); }
}
