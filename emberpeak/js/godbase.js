// The God Base (owner only), where the God Trial is held too: what turns the plain court in base.js into a home for a god. A golden dragon as tall as a tower with a sun
// behind it, rings turning round a star above the court, a beam into the sky, ten element crystals and a golden gate.
import * as THREE from '../vendor/three.js';
import { mergeGeometries } from '../vendor/three.js';
import { BASE, block } from './world.js';
import { Dragon } from './dragon.js';
import { ELEMENTS } from './elements.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), cyl = (a, b, h, x, y, z, n = 24) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), all = L => mergeGeometries(L.map(q => q.index ? q.toNonIndexed() : q));
const FAR = 60, STAR = 82, TOP = 11;   // how far behind the centre the statue stands, the height of the star, and of the statue's pedestal
const sheen = (vert, frag, uniforms) => new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: `varying vec2 q; varying vec3 n, v; void main() { q = uv; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; ${vert} gl_Position = projectionMatrix * p; }`, fragmentShader: `varying vec2 q; varying vec3 n, v; uniform float t; ${frag}` });

export class GodBase {
  constructor(group, y, low) {
    const g = this.group = new THREE.Group(); group.add(g); this.y = y; this.t = 0; this.hot = 0; this.low = low; this.breath = 3; const time = this.time = { value: 0 };
    const gold = new THREE.MeshStandardMaterial({ color: 0xf0b040, metalness: .92, roughness: .24, emissive: 0x6a3a04, emissiveIntensity: .35 }), marble = new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: .35 }), sun = new THREE.MeshStandardMaterial({ color: 0xffd880, emissive: 0xffa020, emissiveIntensity: 1.1, metalness: .5, roughness: .3 });
    const add = (geo, mat, cast = !low, to = g) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; to.add(m); return m; }, X = BASE.x, Z = BASE.z, back = Z + FAR;
    // the pedestal: marble steps with gold edges
    const S = [], G = []; [[14, 3.5], [11.5, 3.5], [9.5, 4]].reduce((h, [r, k]) => { S.push(cyl(r, r + .5, k + .02, X, y + h + k / 2, back, 8)); G.push(cyl(r + .35, r + .35, .5, X, y + h + k - .4, back, 8)); return h + k; }, 0); block(X, back, 15);
    // gold spheres on top of the columns
    for (let i = 0; i < 11; i++) { const a = (i / 5 - 1) * 2.05, r = BASE.r - 5.5; G.push(new THREE.SphereGeometry(1.35, 16, 12).translate(X + Math.sin(a) * r, y + 18.7, Z + Math.cos(a) * r)); }
    // the gate: a golden arch over the two towers
    G.push(new THREE.TorusGeometry(18, .9, 12, 72).translate(X, y + 11, Z - BASE.r + 7.7)); for (let i = 0; i < 9; i++) { const a = (i - 4) * .33; G.push(new THREE.OctahedronGeometry(1).scale(.8, i === 4 ? 3.6 : 2.1, .8).rotateZ(-a).translate(X + Math.sin(a) * 20.4, y + 11 + Math.cos(a) * 20.4, Z - BASE.r + 7.7)); }
    add(all(S), marble); add(all(G), gold);
    this.film = add(new THREE.CircleGeometry(17.2, 64).translate(X, y + 11, Z - BASE.r + 7.7), sheen('', 'void main() { vec2 p = q * 2. - 1.; float r = length(p), a = atan(p.y, p.x), w = sin(a * 5. + r * 9. - t * 1.6) * .5 + .5; vec3 c = mix(vec3(.25, .6, 1.), vec3(1., .75, .3), w); gl_FragColor = vec4(c * (pow(r, 5.) * .55 + w * r * .07), 1.); }', { t: time }), false);
    // the statue: a real dragon model in solid gold, frozen in the middle of a roar
    const d = this.statue = new Dragon('divine', 2, { detail: low ? .5 : .8, shadow: !low }); d.play('roar', 2); for (let i = 0; i < 30; i++) d.update(1 / 30, { battle: true }); if (d.gun) d.gun.visible = false; d.group.traverse(o => { if (o.isMesh) o.material = o.material.transparent && !o.isSkinnedMesh ? sun : gold; if (o.isSprite || o.isPoints) o.visible = false; });
    d.group.scale.setScalar(3.5 * d.group.scale.x); d.group.position.set(X, y + TOP, back); d.group.rotation.set(0, Math.PI, 0); g.add(d.group);
    // the sun behind it
    const disc = this.sun = new THREE.Group(), rays = []; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832, l = i % 2 ? 5 : 9; rays.push(new THREE.ConeGeometry(1.15, l, 4).scale(1, 1, .4).translate(0, 22.3 + l / 2, 0).rotateZ(a)); }
    add(all([new THREE.TorusGeometry(21, .9, 10, 90), new THREE.TorusGeometry(17.5, .4, 8, 80), ...rays]), sun, false, disc); disc.position.set(X, y + TOP + 18, back + 11); g.add(disc);
    // the star over the court and the rings that turn round it
    const star = this.star = new THREE.Group(); star.position.set(X, y + STAR, Z); g.add(star); add(new THREE.IcosahedronGeometry(3.4, 3), new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffd070, emissiveIntensity: 2.2 }), false, star);
    this.rings = [9, 13, 17.5].map((r, i) => { const L = [new THREE.TorusGeometry(r, .5 + i * .12, 10, 80)]; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832; L.push(new THREE.OctahedronGeometry(1.05 + i * .15).translate(Math.cos(a) * r, Math.sin(a) * r, 0)); } return add(all(L), gold, false, star); });
    // the beam of light, seen from the whole valley
    this.beam = add(new THREE.CylinderGeometry(3.2, 1.6, 330, 28, 1, true).translate(X, y + STAR + 165, Z), sheen('', 'void main() { float e = abs(dot(normalize(n), normalize(v))); float s = .75 + .25 * sin(q.y * 60. - t * 5.); gl_FragColor = vec4(vec3(1., .8, .42) * e * e * s * (1. - q.y) * .5, 1.); }', { t: time }), false);
    // glowing runes that turn on the floor, faster while the player trains
    this.runes = add(new THREE.PlaneGeometry(76, 76).rotateX(-Math.PI / 2).translate(0, 0, 0), sheen('', 'uniform float hot; float band(float r, float a, float w) { return smoothstep(w, 0., abs(r - a)); } void main() { vec2 p = (q * 2. - 1.) * 38.; float r = length(p), a = atan(p.y, p.x), o = 0.; o += band(r, 18.5, .22) + band(r, 23.5, .22); float k = 24., s = fract(a / 6.2832 * k + t * .12), c = floor(a / 6.2832 * k + t * .12); c = mod(c, k); vec2 z = vec2(s * 2. - 1., (r - 21.) / 1.9); if (abs(z.x) < .62 && abs(z.y) < 1.) { float h = fract(sin(c * 12.99) * 437.5), d = min(abs(z.x + h * .7 - .35), abs(z.y - z.x * (h * 3. - 1.5))); d = min(d, abs(length(z - vec2(0., h - .5)) - .45)); o += smoothstep(.13, .03, d); } float pulse = .5 + .5 * sin(r * .5 - t * (2. + hot * 3.)); vec3 g = mix(vec3(.2, .55, 1.), vec3(1., .65, .15), clamp(hot, 0., 1.)); gl_FragColor = vec4(g * o * (.35 + .35 * pulse + hot * .3), 1.); }', { t: time, hot: this.heat = { value: 0 } }), false); this.runes.position.set(X, y + .16, Z);
    // six floating temples high above, light pouring down from each
    const SM = [cyl(6.5, 5.6, 1.4, 0, 0, 0, 10), new THREE.ConeGeometry(5.6, 9, 8).rotateX(Math.PI).translate(0, -5.2, 0), cyl(5, 5, .8, 0, 8.4, 0, 20)], SG = [new THREE.TorusGeometry(6.5, .35, 8, 36).rotateX(Math.PI / 2).translate(0, .5, 0), new THREE.SphereGeometry(4.3, 20, 10, 0, 6.3, 0, 1.57).translate(0, 8.8, 0), new THREE.ConeGeometry(.6, 4, 8).translate(0, 14.6, 0)]; for (let i = 0; i < 6; i++) { const a = i * 1.0472; SM.push(cyl(.45, .55, 7.4, Math.sin(a) * 4.2, 4.3, Math.cos(a) * 4.2, 10)); }
    const fall = sheen('', 'void main() { float e = 1. - abs(q.x * 2. - 1.), w = .6 + .4 * sin(q.x * 40. + sin(q.y * 9. + t) * 2.) * sin(q.y * 30. + t * 6.); gl_FragColor = vec4(mix(vec3(.35, .7, 1.), vec3(1., .85, .5), q.y) * e * w * q.y * .75, 1.); }', { t: time });
    this.temples = Array.from({ length: 6 }, (_, i) => { const q = new THREE.Group(); q.add(new THREE.Mesh(i ? this.tm : this.tm = all(SM), marble), new THREE.Mesh(i ? this.tg : this.tg = all(SG), gold), new THREE.Mesh(i ? this.tc : this.tc = new THREE.OctahedronGeometry(1.4).scale(1, 1.6, 1).translate(0, 4.6, 0), sun)); const f = new THREE.Mesh(i ? this.tf : this.tf = new THREE.PlaneGeometry(5, 30).translate(0, -15.5, 6.7), fall); q.add(f); g.add(q); return q; });
    // two golden dragons guard the gate
    if (!low) for (const s of [1, -1]) { const w = new Dragon('divine', 1, { detail: .5, shadow: false }); w.play('roar', 2); for (let i = 0; i < 30; i++) w.update(1 / 30, { battle: true }); if (w.gun) w.gun.visible = false; w.group.traverse(o => { if (o.isMesh) o.material = gold; }); w.group.scale.setScalar(2.1); const x = X + s * 31, z = Z - 40; w.group.position.set(x, y + 4, z); w.group.rotation.y = Math.PI - s * .35; g.add(w.group); add(all([cyl(5, 5.6, 4, x, y + 2, z, 8)]), marble); add(all([cyl(5.25, 5.25, .5, x, y + 3.7, z, 8)]), gold); block(x, z, 5.5); }
    // two serpents of light wind round the star
    const bead = new THREE.SphereGeometry(1, 10, 8); this.snakes = [[0xffe090, 0xffa020], [0xb0e8ff, 0x3088ff]].map(([c, e]) => { const m = new THREE.InstancedMesh(bead, new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: 1.5, roughness: .3 }), low ? 34 : 60); m.frustumCulled = false; g.add(m); return m; });
    // ten crystals, one for each element
    const gem = new THREE.OctahedronGeometry(1.7).scale(1, 1.9, 1); this.gems = ELEMENTS.map(([, , a, b]) => add(gem, new THREE.MeshStandardMaterial({ color: a, emissive: b, emissiveIntensity: .9, roughness: .12, metalness: .1, flatShading: true }), false));
  }
  mouth() { return this.statue.mouthPos(V()); }
  update(dt, near, fx) {
    const t = this.t += dt, y = this.y; this.time.value = t; this.sun.rotation.z = t * .06; this.rings.forEach((r, i) => r.rotation.set(t * (.34 - i * .09) + i, t * (.22 + i * .07), 0)); this.star.position.y = y + STAR + Math.sin(t * .7) * 1.2;
    this.gems.forEach((m, i) => { const a = t * .09 + i * .62832; m.position.set(BASE.x + Math.sin(a) * 31, y + 24 + Math.sin(t * 1.1 + i * 1.9) * 1.5, BASE.z + Math.cos(a) * 31); m.rotation.y = t * .8 + i; });
    const H = this.heat; H.value += ((this.hot ? 1 : 0) - H.value) * Math.min(1, dt * 2); this.runes.rotation.y = t * .05;
    this.temples.forEach((q, i) => { const a = i * 1.0472 + .5 + t * .025; q.position.set(BASE.x + Math.sin(a) * 58, y + 62 + (i % 2) * 9 + Math.sin(t * .5 + i * 2) * 2, BASE.z + Math.cos(a) * 58); q.rotation.y = a + Math.PI; });
    const M = new THREE.Matrix4(); this.snakes.forEach((m, j) => { const n = m.count; for (let i = 0; i < n; i++) { const u = i / n, a = t * 1.1 + j * Math.PI - u * 5.5, h = STAR - 6 + Math.sin(t * .4 + j * 2 - u * 2.4) * 17, l = 25 + Math.sin(t * .6 - u * 4) * 4, s = (i ? .95 : 1.7) * (1 - u) + .12; m.setMatrixAt(i, M.makeScale(s, s, s).setPosition(BASE.x + Math.sin(a) * l, y + h, BASE.z + Math.cos(a) * l)); } m.instanceMatrix.needsUpdate = true; });
    if (!near) return;
    if (Math.random() < dt * (this.low ? 6 : 16)) { const a = Math.random() * 6.283, l = Math.sqrt(Math.random()) * 36; fx.emit(V(BASE.x + Math.sin(a) * l, y + .5, BASE.z + Math.cos(a) * l), 1, { c: 0xfff0b0, c2: 0xffa020, speed: 1.4, dir: V(0, 1, 0), spread: .15, size: .45, life: 3, grav: -1, drag: .2 }); }
    // every few seconds the statue breathes starlight
    if ((this.breath -= dt) < 0) { if (this.breath < -2.6) this.breath = 7; const m = this.statue.mouthPos(V()), q = V(0, .35, -1).normalize(); fx.emit(m, this.low ? 1 : 3, { c: 0xfff0c0, c2: 0x50b0ff, speed: 26, dir: q, spread: .16, size: 2.4, life: 1.3, drag: .9 }); }
  }
}
