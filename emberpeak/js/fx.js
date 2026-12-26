// Battle effects: pooled glow particles plus short-lived meshes for beams, bolts, spikes and storms.
import * as THREE from '../vendor/three.js';
import { time } from './dragon.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = (a = 1) => (Math.random() - .5) * 2 * a, C = c => new THREE.Color(c);
const NS = `float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}`;
const glowMat = (frag, a, b, extra = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: time, a: { value: C(a) }, b: { value: C(b) }, k: { value: 1 } }, ...extra,
  vertexShader: `varying vec2 vU; varying vec3 vN,vV,vP; void main(){ vU=uv; vP=position; vN=normalize(normalMatrix*normal); vec4 m=modelViewMatrix*vec4(position,1.); vV=normalize(-m.xyz); gl_Position=projectionMatrix*m; }`,
  fragmentShader: `uniform float uTime,k; uniform vec3 a,b; varying vec2 vU; varying vec3 vN,vV,vP; ${NS} void main(){ float f=abs(dot(normalize(vN),vV)); ${frag} }` });
const F = {
  beam: `float n=ns(vec2(vU.x*9.,vU.y*7.-uTime*22.)); float c=pow(f,1.6); vec3 q=mix(b,a,c)*(.7+n*.9)+vec3(1.)*pow(f,7.)*1.3; gl_FragColor=vec4(q,(c*.85+n*.25)*k);`,
  plasma: `float t=uTime; float n=ns(vec2(vU.x*14.+vP.z*6.,vP.z*46.-t*16.))*.6+ns(vec2(vU.x*28.-vP.z*9.,vP.z*110.-t*30.))*.4; float c=pow(f,1.5); float s=smoothstep(.62,.9,n); vec3 q=mix(b,a,c*.8+s*.3)*(.55+n*.9)+vec3(1.)*pow(f,5.)*.45; gl_FragColor=vec4(q,min(1.,c*.95+s*.5+.18)*k*smoothstep(1.,.75,vP.z));`,
  orb: `float n=ns(vP.xy*4.+uTime*3.)*.6+ns(vP.yz*7.-uTime*4.)*.4; float c=pow(f,1.2); vec3 q=mix(b,a,smoothstep(.3,.8,n*.6+c*.5))*1.7+vec3(1.)*pow(f,5.)*n; gl_FragColor=vec4(q,k*(.35+c*.75));`,
  shell: `float n=ns(vec2(vU.x*26.,vU.y*13.)+uTime*.6); float r=pow(1.-f,2.4); vec2 h=fract(vec2(vU.x*18.,vU.y*9.)); float g=smoothstep(.46,.5,max(abs(h.x-.5),abs(h.y-.5))); gl_FragColor=vec4(mix(b,a,r)*1.4,(r*.9+g*.14*n+.03)*k);`,
  maw: `vec3 hot=a; float r=vU.y,q=vU.x*6.2832+7.*r; float n=ns(vec2(cos(q),sin(q))*3.5+r*4.+9.)*.65+ns(vec2(cos(q*2.),sin(q*2.))*6.+r*9.+20.)*.35; float e=smoothstep(0.,.08,r)*pow(1.-r,1.5); gl_FragColor=vec4(mix(b,hot,pow(1.-r,2.))*(.6+n*1.9),e*(.25+n)*k);`,
  ring: `float w=sin(vU.y*3.1416); gl_FragColor=vec4(mix(b,a,w)*1.5,w*w*k);`,
  slash: `float w=sin(vU.y*3.1416)*sin(vU.x*3.1416); gl_FragColor=vec4(mix(b,vec3(1.),w)*1.6,pow(w,1.5)*k);`,
  storm: `float n=ns(vec2(vU.x*7.+uTime*2.2+vU.y*5.,vU.y*5.-uTime*.9))*.6+ns(vec2(vU.x*18.+uTime*4.+vU.y*9.,vU.y*9.))*.4; float e=smoothstep(0.,.2,vU.y)*smoothstep(1.,.7,vU.y); gl_FragColor=vec4(mix(b,a,n)*1.1,smoothstep(.42,.85,n)*e*k*.8);`,
  veil: `float n=ns(vec2(vU.x*8.+uTime*1.4,vU.y*.8)); float e=smoothstep(1.,.15,vU.y)*smoothstep(0.,.06,vU.y); float s=smoothstep(0.,.1,vU.x)*smoothstep(1.,.9,vU.x); gl_FragColor=vec4(mix(a,b,vU.y+n*.4)*1.3,(.25+n*.8)*e*s*k);`,
};
const unit = { cyl: new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, .5), orb: new THREE.SphereGeometry(1, 28, 20), cone: new THREE.CylinderGeometry(1, .28, 1, 32, 12, true).translate(0, .5, 0), spike: new THREE.ConeGeometry(1, 1, 5).translate(0, .5, 0), rock: new THREE.IcosahedronGeometry(1, 1), plane: new THREE.PlaneGeometry(1, 1, 24, 1), shard: new THREE.ConeGeometry(.16, 1.5, 4).rotateX(Math.PI / 2) };
const orbitGeo = new THREE.TorusGeometry(1, .012, 6, 72).rotateX(Math.PI / 2);
const flat = (r0, r1, seg = 56) => { const g = new THREE.BufferGeometry(), p = [], u = [], ix = []; for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832; for (let j = 0; j < 2; j++) { const r = j ? r1 : r0; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); u.push(i / seg, j ? 1 : 0); } if (i < seg) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
unit.ring = flat(.78, 1); unit.disc = flat(.3, 1); unit.wide = flat(.24, 1, 96);
{ const g = new THREE.BufferGeometry(), p = [], u = [], ix = [], n = 16; for (let i = 0; i <= n; i++) { const a = -1.1 + i / n * 2.2, w = .16 * Math.sin(i / n * Math.PI); for (const s of [-1, 1]) { p.push(Math.sin(a) * (1 + s * w), Math.cos(a) * (1 + s * w), 0); u.push(i / n, s > 0 ? 1 : 0); } if (i < n) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); unit.slash = g; }

// mushroom cloud pieces and the shell that makes them
unit.cap = new THREE.SphereGeometry(1, 84, 56); unit.stem = new THREE.CylinderGeometry(1.15, 1.5, 1, 56, 40, true).translate(0, .5, 0);
unit.shell = new THREE.LatheGeometry([[0, -.42], [.1, -.4], [.13, -.25], [.13, .12], [.09, .32], [0, .46]].map(q => new THREE.Vector2(...q)), 16).rotateX(Math.PI / 2).scale(1.7, 1.7, 1.7); unit.band = new THREE.CylinderGeometry(.235, .235, .13, 16, 1, true).rotateX(Math.PI / 2);
unit.horn = new THREE.LatheGeometry([[.03, 0], [.14, .004], [.45, .012], [.8, .024], [1, .042], [1, .3], [1, .6], [1, 1]].map(q => new THREE.Vector2(...q)), 48).rotateX(Math.PI / 2);
const slugMat = new THREE.MeshStandardMaterial({ color: 0xc8e8ff, metalness: .9, roughness: .2, emissive: 0x40a0ff, emissiveIntensity: 1.2 });
const shellMat = new THREE.MeshStandardMaterial({ color: 0x4c5a3a, metalness: .5, roughness: .4 }), bandMat = new THREE.MeshStandardMaterial({ color: 0xffd21c, emissive: 0xffa800, emissiveIntensity: .8 });
const N3 = `float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));} float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const smokeMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: time, k: { value: 1 }, heat: { value: 1 }, seed: { value: 0 } },
  vertexShader: `uniform float uTime,seed; varying vec3 vP,vN,vV; varying float vB; ${N3} void main(){ vec3 q=position*2.6+vec3(seed,-uTime*1.6,seed*.7); float b=n3(q)*.65+n3(q*2.3)*.35; vB=b; vP=position; vec3 p=position+normal*(b-.45)*.55; vN=normalize(normalMatrix*normal); vec4 m=modelViewMatrix*vec4(p,1.); vV=normalize(-m.xyz); gl_Position=projectionMatrix*m; }`,
  fragmentShader: `uniform float uTime,k,heat,seed; varying vec3 vP,vN,vV; varying float vB; ${N3} void main(){ vec3 q=vP*5.+vec3(seed,-uTime*2.2,0.); float n=n3(q)*.55+n3(q*2.2)*.3+n3(q*4.5)*.15+(n3(q*10.)-.5)*.16+(n3(q*21.)-.5)*.1; float f=abs(dot(normalize(vN),vV)); float glow=smoothstep(.75,.25,n*.6+vB*.55)*heat; vec3 smoke=mix(vec3(.07,.055,.05),vec3(.42,.36,.32),clamp(vB*.7+n*.5+vN.y*.25-.1,0.,1.)); vec3 c=mix(smoke,mix(vec3(1.,.22,.02),vec3(1.5,.95,.4),glow),glow); gl_FragColor=vec4(c,k*smoothstep(.05,.55,f+(n-.5)*.5)*.95); }` });

export class FX {
  constructor(scene, ground = () => 0, max = 3600) {
    this.scene = scene; this.ground = ground; this.max = max; this.items = []; this.head = 0; this.shake = 0; this.timers = [];
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max); this.vel = new Float32Array(max * 3); this.meta = new Float32Array(max * 5); // life, max, gravity, drag, size
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('aS', new THREE.BufferAttribute(this.size, 1)); for (const k in g.attributes) g.attributes[k].setUsage(THREE.DynamicDrawUsage);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: { value: 700 } }, vertexShader: `attribute vec4 aC; attribute float aS; uniform float uPx; varying vec4 vC; void main(){ vC=aC; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=min(aS*uPx/-m.z,max(260.,uPx*.2)); gl_Position=projectionMatrix*m; }`, fragmentShader: `varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=max(exp(-d*d*4.)-.018,0.); gl_FragColor=vec4(vC.rgb*(1.+a),a*vC.a); }` });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 6; scene.add(this.points);
    this.lights = [0, 1].map(() => { const l = new THREE.PointLight(0xffffff, 0, 34, 1.6); scene.add(l); return l; }); this.li = 0;
  }
  after(s, fn) { this.timers.push([s, fn]); }
  light(p, c, power = 60, dur = .5) { const l = this.lights[this.li = (this.li + 1) % 2]; l.position.copy(p); l.color.set(c); l.userData = { p: power, t: 0, d: dur }; l.intensity = power; return l; }
  emit(p, n, { c = 0xffffff, c2 = c, speed = 3, dir = null, spread = 1, size = .4, life = .8, grav = 0, drag = 1.5, r = 0 } = {}) {
    const a = C(c), b = C(c2), v = V(); for (let i = 0; i < n; i++) { const k = this.head = (this.head + 1) % this.max, f = Math.random(); v.set(R(), R(), R()); if (v.lengthSq() > 1) v.normalize(); if (dir) v.multiplyScalar(spread).add(dir); v.multiplyScalar(speed * (.5 + Math.random() * .7));
      this.pos.set([p.x + R(r), p.y + R(r), p.z + R(r)], k * 3); this.vel.set([v.x, v.y, v.z], k * 3); this.col.set([a.r + (b.r - a.r) * f, a.g + (b.g - a.g) * f, a.b + (b.b - a.b) * f, 1], k * 4); const l = life * (.6 + Math.random() * .7); this.meta.set([l, l, grav, drag, size * (.5 + Math.random())], k * 5); } }
  add(mesh, dur, step, own = true) { this.scene.add(mesh); const it = { mesh, dur, t: 0, step, own }; this.items.push(it); step?.(0, 0, mesh); return it; }
  mesh(kind, geo, a, b) { const m = new THREE.Mesh(unit[geo], glowMat(F[kind], a, b)); m.renderOrder = 5; return m; }

  update(dt) {
    for (const t of [...this.timers]) if ((t[0] -= dt) <= 0) { this.timers.splice(this.timers.indexOf(t), 1); t[1](); }
    for (let i = this.items.length - 1; i >= 0; i--) { const it = this.items[i]; it.t += dt; const f = Math.min(1, it.t / it.dur); it.step?.(f, dt, it.mesh); if (f >= 1) { it.mesh.removeFromParent(); if (it.own) it.mesh.traverse(m => m.material?.dispose()); this.items.splice(i, 1); it.done?.(); } }
    for (const l of this.lights) if (l.intensity > 0) { const u = l.userData; u.t += dt; l.intensity = Math.max(0, u.p * (1 - u.t / u.d)); }
    const { pos, vel, meta, col, size } = this; for (let k = 0; k < this.max; k++) { const m = k * 5; if (meta[m] <= 0) { if (size[k]) size[k] = 0; continue; } meta[m] -= dt; const f = Math.max(0, meta[m] / meta[m + 1]), d = Math.exp(-meta[m + 3] * dt), j = k * 3; vel[j] *= d; vel[j + 1] = vel[j + 1] * d - meta[m + 2] * dt; vel[j + 2] *= d; pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt; col[k * 4 + 3] = Math.min(1, f * 2.2); size[k] = meta[m + 4] * (.45 + .55 * f); }
    for (const k of ['position', 'aC', 'aS']) this.geo.attributes[k].needsUpdate = true; this.shake *= Math.exp(-5 * dt);
  }

  // ----- building blocks -----
  burst(p, a, b, k = 1) { this.emit(p, 46 * k, { c: a, c2: b, speed: 9 * Math.sqrt(k), size: .7, life: .7, grav: 4 }); this.emit(p, 10 * k, { c: 0xffffff, c2: a, speed: 3, size: 1.8, life: .3 }); this.ring(p, a, b, 3.4 * Math.sqrt(k), .45); this.light(p, a, 90 * k, .45); this.shake = Math.max(this.shake, .22 * k); }
  ring(p, a, b, r = 4, dur = .6) { const m = this.mesh('ring', 'ring', a, b); m.position.copy(p); this.add(m, dur, f => { m.scale.setScalar(.2 + r * (1 - (1 - f) ** 2.5)); m.material.uniforms.k.value = 1 - f; }); }
  slash(p, yaw, a, s = 1.6) { for (let i = 0; i < 3; i++) { const m = this.mesh('slash', 'slash', 0xffffff, a); m.position.copy(p).add(V(Math.cos(yaw) * (i - 1) * .42 * s, 0, -Math.sin(yaw) * (i - 1) * .42 * s)); m.rotation.set(0, yaw, -.9, 'YXZ'); this.add(m, .26 + i * .03, f => { m.scale.setScalar(s * (.7 + f * .7)); m.rotation.z = -1.3 + f * 1.5; m.material.uniforms.k.value = 1 - f * f; }); } this.emit(p, 22, { c: 0xfff0d0, c2: a, speed: 8, size: .35, life: .4, grav: 9 }); this.shake = Math.max(this.shake, .16); }
  shot(from, to, { a, b, size = .6, speed = 34, lift = 1.5, geo = 'orb', trail = 5, delay = 0, hit }) {
    const go = () => { const p0 = from().clone(), end = to(), m = this.mesh('orb', geo, a, b), dur = Math.max(.14, p0.distanceTo(end) / speed), q = V(), last = p0.clone(); this.light(p0, a, 40, .3);
      const it = this.add(m, dur, (f, dt) => { q.lerpVectors(p0, to(), f); q.y += Math.sin(f * Math.PI) * lift; if (geo === 'shard') { m.lookAt(q.clone().add(q.clone().sub(last))); } m.position.copy(q); last.copy(q); m.scale.setScalar(size * (geo === 'shard' ? 1 : .9 + .15 * Math.sin(f * 40))); if (dt) this.emit(q, trail, { c: a, c2: b, speed: 1.6, size: size * .95, life: .45, grav: -1 }); }); it.done = () => hit?.(m.position.clone()); };
    delay ? this.after(delay, go) : go(); }
  beam(from, to, { a, b, w = .4, dur = .9 }) { const m = this.mesh('beam', 'cyl', a, b), g = this.mesh('beam', 'cyl', b, b), o = new THREE.Group(); o.add(m, g); this.add(o, dur, (f, dt) => { const p = from(), t = to(), l = p.distanceTo(t) * Math.min(1, f * 7), e = Math.min(1, f * 9) * Math.min(1, (1 - f) * 6); o.position.copy(p); o.lookAt(t); const j = 1 + Math.sin(f * 90) * .09; m.scale.set(w * e * j, w * e * j, l); g.scale.set(w * 2.5 * e, w * 2.5 * e, l); g.material.uniforms.k.value = .22; if (dt) { const h = p.clone().lerp(t, Math.min(1, f * 7)); this.emit(h, 7, { c: a, c2: b, speed: 8, size: .55, life: .4, grav: 3 }); this.emit(p, 2, { c: a, c2: b, speed: 2, size: .8, life: .25 }); this.light(h, a, 70, .2); this.shake = Math.max(this.shake, .1); } }); }
  bolt(p, a, h = 34) { const pts = [], g = new THREE.Group(); let x = R(5), z = R(5); for (let i = 0; i <= 12; i++) { const f = i / 12; pts.push(V(p.x + x * (1 - f) + R(1.3) * (1 - f), p.y + h * (1 - f), p.z + z * (1 - f) + R(1.3) * (1 - f))); } const seg = (u, v, w) => { const m = this.mesh('beam', 'cyl', 0xffffff, a); m.position.copy(u); m.lookAt(v); m.scale.set(w, w, u.distanceTo(v)); g.add(m); }; for (let i = 0; i < 12; i++) { seg(pts[i], pts[i + 1], .13); if (Math.random() < .4) seg(pts[i], pts[i].clone().add(V(R(4), -2.5 - Math.random() * 2, R(4))), .05); } this.add(g, .5, f => g.children.forEach(m => m.material.uniforms.k.value = 1.2 * (1 - f))); this.light(p, a, 110, .5); }   // one smooth fade, never a flicker
  spikes(p, a, b, n = 11, kind = 'thorn', rad = 2.4) { const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: kind === 'thorn' ? 0x4a3320 : b, emissive: a, emissiveIntensity: kind === 'thorn' ? .25 : .9, roughness: kind === 'thorn' ? .8 : .2, metalness: .1, flatShading: true }), L = []; for (let i = 0; i < n; i++) { const m = new THREE.Mesh(unit.spike, mat), q = i / n * 6.28 + R(.3), d = rad * (.25 + Math.random() * .8), x = p.x + Math.cos(q) * d, z = p.z + Math.sin(q) * d; m.position.set(x, this.ground(x, z) - .3, z); m.rotation.set(Math.sin(q) * -.45 + R(.15), 0, Math.cos(q) * .45 + R(.15)); m.castShadow = true; g.add(m); L.push([m, 2 + Math.random() * 2.6, .22 + Math.random() * .22, i * .018]); this.emit(m.position, 5, { c: a, c2: b, speed: 5, size: .5, life: .6, grav: 9, dir: V(0, 1, 0) }); }
    this.add(g, 1.7, f => { const t = f * 1.7; for (const [m, h, w, d] of L) { const e = Math.max(.001, Math.min(1, (t - d) * 9)) * Math.min(1, (1 - f) * 5); m.scale.set(w, h * e, w); } }); this.shake = Math.max(this.shake, .3); }
  geyser(p, a, b) { const q = V(p.x, this.ground(p.x, p.z) + .2, p.z); for (let i = 0; i < 9; i++) this.after(i * .07, () => { this.emit(q, 24, { c: a, c2: b, speed: 15, dir: V(0, 1.2, 0), spread: .35, size: .8, life: 1, grav: 17, drag: .4, r: 1 }); this.light(q, a, 110, .3); }); this.ring(q, a, b, 6, .8); this.spikes(p, a, 0x2a1512, 8, 'rock', 2); this.shake = .5; }
  meteor(p, a, b, size = .9, delay = 0, hit) { this.after(delay, () => { const s = p.clone().add(V(-16 + R(4), 30, R(10))), g = new THREE.Group(), core = new THREE.Mesh(unit.rock, new THREE.MeshStandardMaterial({ color: b, emissive: a, emissiveIntensity: .9, roughness: .9, flatShading: true })), halo = this.mesh('orb', 'orb', a, b); halo.scale.setScalar(1.35); g.add(core, halo); g.scale.setScalar(size); const it = this.add(g, .55, (f, dt) => { g.position.lerpVectors(s, p, f * f * .4 + f * .6); core.rotation.set(f * 9, f * 7, 0); if (dt) this.emit(g.position, 9, { c: a, c2: b, speed: 2, size: size * 1.2, life: .6 }); }); it.done = () => { this.burst(p, a, b, .7 + size * .6); hit?.(); }; }); }
  vortex(to, a, b, dur = 1.6, dn = false) { const g = new THREE.Group(), L = [0, 1, 2].map(i => { const m = this.mesh('storm', 'cone', a, b); m.scale.set(2.2 + i * .9, 8 - i * 1.2, 2.2 + i * .9); if (dn) m.scale.y *= .75; g.add(m); return m; }); this.add(g, dur, (f, dt) => { const p = to(), e = Math.min(1, f * 5) * Math.min(1, (1 - f) * 4); g.position.set(p.x, this.ground(p.x, p.z) - .3, p.z); L.forEach((m, i) => { m.rotation.y = -f * (24 - i * 6); m.material.uniforms.k.value = e; }); if (dt) for (let i = 0; i < 7; i++) { const q = Math.random() * 6.28, h = Math.random() * 6, r = 1 + h * .45; this.emit(V(p.x + Math.cos(q) * r, g.position.y + h, p.z + Math.sin(q) * r), 1, { c: a, c2: b, speed: 13, dir: V(-Math.sin(q), .25, Math.cos(q)), spread: .1, size: .5, life: .5 }); } this.shake = Math.max(this.shake, .12); }); }
  wave(from, to, a, b, tall = 5, wide = 9) { const p0 = from().clone(), g = new THREE.Group(), L = [0, 1, 2].map(i => { const m = this.mesh('veil', 'plane', a, b); m.position.set(0, tall / 2 - .4, -i * .9); m.scale.set(wide - i, tall - i * .6, 1); m.rotation.x = -.18 + i * .14; g.add(m); return m; }), end = to().clone(), d = end.clone().sub(p0); d.y = 0; const l = d.length() + 5; d.normalize(); g.rotation.y = Math.atan2(d.x, d.z); this.add(g, .95, (f, dt) => { const s = f * l, x = p0.x + d.x * s, z = p0.z + d.z * s; g.position.set(x, Math.max(0, this.ground(x, z)), z); const e = Math.min(1, f * 6) * Math.min(1, (1 - f) * 4); L.forEach(m => m.material.uniforms.k.value = e); if (dt) for (let i = 0; i < 6; i++) { const w = R(wide / 2); this.emit(V(x + d.z * w, g.position.y + Math.random() * tall * .8, z - d.x * w), 1, { c: a, c2: b, speed: 5, dir: V(d.x, .6, d.z), spread: .5, size: .6, life: .6, grav: 6 }); } }); }
  hole(to, a, b, dur = 1.5) { const g = new THREE.Group(), k = new THREE.Mesh(unit.orb, new THREE.MeshBasicMaterial({ color: 0x020104 })), h = this.mesh('orb', 'orb', a, b), r = this.mesh('ring', 'disc', a, b); h.scale.setScalar(1.18); h.material.side = THREE.BackSide; r.rotation.x = .35; r.scale.setScalar(3); g.add(k, h, r); this.add(g, dur, (f, dt) => { const e = Math.min(1, f * 4) * Math.min(1, (1 - f) * 7), p = to(); g.position.copy(p).y += 2.6; g.scale.setScalar(Math.max(.001, e * 1.35)); r.rotation.z = f * 9; if (dt) for (let i = 0; i < 8; i++) { const v = V(R(), R(.6), R()).normalize(), q = g.position.clone().addScaledVector(v, 5 + Math.random() * 2); this.emit(q, 1, { c: a, c2: b, speed: 11, dir: v.negate().add(V(-v.z * .5, 0, v.x * .5)), spread: .05, size: .45, life: .45, drag: 0 }); } this.shake = Math.max(this.shake, .14); }); this.after(dur, () => this.burst(to().add(V(0, 1.5, 0)), a, b, 1.6)); }
  /** The railgun's black hole: a dark core, a lensed rim that faces the camera, and a glowing disc it feeds from. */
  maw(p, size, dur, cam) {
    const g = new THREE.Group(), core = new THREE.Mesh(unit.orb, new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })), glow = this.mesh('orb', 'orb', 0x9fe8ff, 0x3a50ff), rim = this.mesh('ring', 'ring', 0xfff4d0, 0xffa040), discs = [0, 1].map(i => { const m = this.mesh('maw', 'wide', i ? 0x80d8ff : 0xffe0a0, i ? 0x5030ff : 0xff6a18); m.scale.setScalar(4.6 - i * 1.3); m.material.uniforms.k.value = .8; m.rotation.set(.34 + i * .1, 0, .16); return m; });
    glow.material.side = THREE.BackSide; glow.scale.setScalar(1.12); rim.rotation.order = 'YXZ'; g.add(core, glow, rim, ...discs); g.position.copy(p);
    this.add(g, dur, (f, dt) => { const t = f * dur, e = Math.min(1, t / .7) * (f > .955 ? (1 - f) / .045 : 1), s = size * Math.max(.001, e * (1 + .05 * Math.sin(t * 9) + f * .5)); g.scale.setScalar(s); rim.lookAt(cam()); rim.rotateX(Math.PI / 2); rim.scale.setScalar(1.36); discs.forEach((d, i) => { d.rotation.y = -t * (2.4 + i * 1.6); });
      if (dt) for (let i = 0; i < 16; i++) { const v = V(R(), R(.7), R()).normalize(), r = 26 + Math.random() * 30, q = p.clone().addScaledVector(v, r), sw = V(-v.z, 0, v.x).multiplyScalar(.5); this.emit(q, 1, { c: 0x9fe8ff, c2: 0xffc070, speed: r * 1.5, dir: v.negate().add(sw), spread: .02, size: .7, life: .62, drag: 0 }); } });
  }
  /** A nuclear shell: flies nose first with a smoke trail, then goes off. */
  shell(from, to, hit) {
    const d = from.distanceTo(to), g = new THREE.Group(), v = to.clone().sub(from).normalize(), up = Math.min(2.5, d * .04), at = f => from.clone().lerp(to, f).add(V(0, Math.sin(f * Math.PI) * up, 0));
    g.add(new THREE.Mesh(unit.shell, shellMat), new THREE.Mesh(unit.band, bandMat)); const it = this.add(g, Math.max(.08, d / 62), (f, dt) => { const p = at(f); g.lookAt(at(Math.min(1, f + .02)).add(f > .97 ? v : V())); g.position.copy(p); if (dt) { this.emit(p, 3, { c: 0xffb050, c2: 0xff5a10, speed: 1.2, size: .8, life: .35 }); this.emit(p, 1, { c: 0x505860, speed: .6, size: 1, life: .8, grav: -1 }); } }, false);
    it.done = () => { this.nuke(to, v); hit?.(); }; this.emit(from, 12, { c: 0xfff0b0, c2: 0xff8a20, speed: 9, dir: v, spread: .35, size: 1, life: .16 });
  }
  /** A crimson meteor falling on a spot. `hit` runs when it lands. */
  doom(to, hit) {
    const from = to.clone().add(V(R(14), 58, R(14))), m = this.mesh('orb', 'orb', 0xffc0b0, 0xff1830), p = V(); this.add(m, .7, (f, dt) => { p.lerpVectors(from, to, f * f); m.position.copy(p); m.scale.setScalar(2.4); if (dt) this.emit(p, 7, { c: 0xff7050, c2: 0x90001c, speed: 2.5, size: 1.7, life: .6 }); }).done = () => {
      this.burst(to, 0xff8060, 0xd00828, 1.8); this.emit(to, 26, { c: 0x40202a, speed: 8, size: 2, life: 1.2, grav: -1 }); this.ring(V(to.x, to.y + .4, to.z), 0xffb0a0, 0xff1830, 9, .7); hit?.(); };
  }
  /** One heavy machine-gun round: a thin tracer and sparks. No lights, since it fires fast. */
  tracer(from, to) {
    const L = from.distanceTo(to), d = to.clone().sub(from).normalize(), m = this.mesh('beam', 'cyl', 0xfff4d0, 0xffa030); m.position.copy(from); m.lookAt(to); this.add(m, .09, f => { m.scale.set(.16 * (1 - f * .6), .16 * (1 - f * .6), L); m.material.uniforms.k.value = .9 * (1 - f); });
    this.emit(from, 3, { c: 0xfff0b0, c2: 0xff9020, speed: 9, dir: d, spread: .3, size: .6, life: .12 }); this.emit(to, 9, { c: 0xfff0c0, c2: 0xff7a18, speed: 11, size: .55, life: .4, grav: 9 });
  }
  /** Six small planets on three tilted orbits around a glowing star. Unit sized; `spin(dt)` turns it. */
  orbit() {
    const g = new THREE.Group(), star = this.mesh('orb', 'orb', 0xfff4c0, 0xffa020), rings = []; star.scale.setScalar(.2); g.add(star);
    [[0x40a0ff, 0xff6a30], [0xffd070, 0x9a60ff], [0x50e0a0, 0xff5080]].forEach((cs, i) => {
      const o = new THREE.Group(), line = new THREE.Mesh(orbitGeo, new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); o.rotation.set(.35 + i * 1.05, i * .9, 0); o.add(line); const q = new THREE.Group(); o.add(q);
      cs.forEach((c, j) => { const m = new THREE.Mesh(unit.orb, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .55, roughness: .45 })), a = j * Math.PI + i; m.position.set(Math.cos(a), 0, Math.sin(a)); m.scale.setScalar(.12 + .03 * ((i + j) % 3)); q.add(m); if (j === i % 2) { const b = new THREE.Mesh(unit.ring, new THREE.MeshBasicMaterial({ color: 0xffe8b0, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false })); b.scale.setScalar(1.9); b.rotation.x = .5; m.add(b); } });
      rings.push([q, 1.6 + i * .5]); g.add(o);
    });
    g.star = star; g.spin = dt => { for (const [q, v] of rings) q.rotation.y += v * dt; g.rotation.y += dt * .5; }; return g;
  }
  drop(g) { g.removeFromParent(); g.traverse(m => m.material?.dispose()); }
  /** A pistol laser: one straight red line that is there at once and fades, with a scorch of sparks where it ends. */
  /** A plain red ray beside the pistol's main shot. */
  ray(from, to, a = 0xffd0d8, b = 0xff2038, w = .16, dur = .24) { const L = from.distanceTo(to), m = this.mesh('beam', 'cyl', a, b); m.position.copy(from); m.lookAt(to); this.add(m, dur, f => { const e = (1 - f) ** .8 * w; m.scale.set(e, e, L); m.material.uniforms.k.value = .8 * (1 - f); }); }
  laser(from, to, s = 1) {
    const L = from.distanceTo(to), g = new THREE.Group(), core = this.mesh('beam', 'cyl', 0xffffff, 0xff5060), halo = this.mesh('beam', 'cyl', 0xff3048, 0xff0018); g.add(core, halo); g.position.copy(from); g.lookAt(to); const d = to.clone().sub(from).normalize();
    this.add(g, .26, f => { const e = (1 - f) ** .8; core.scale.set(.13 * s * e, .13 * s * e, L); halo.scale.set(.42 * s * e, .42 * s * e, L); halo.material.uniforms.k.value = .55 * e; }); this.emit(from, 6, { c: 0xffd0d0, c2: 0xff2030, speed: 7, dir: d, spread: .3, size: .5, life: .16 });
    this.emit(to, 26, { c: 0xffe0d0, c2: 0xff1828, speed: 12, size: .6, life: .5, grav: 8 }); this.ring(to, 0xffd0d0, 0xff2030, 2.6, .3); this.shake = Math.max(this.shake, .08);
  }
  /** A sniper shot: an instant plasma line that bursts where it touches something. */
  snipe(from, to, s = 1) {
    const L = from.distanceTo(to), g = new THREE.Group(), core = this.mesh('beam', 'cyl', 0xf0fff8, 0x20ff98), halo = this.mesh('beam', 'cyl', 0x40ffa8, 0x00a060); g.add(core, halo); g.position.copy(from); g.lookAt(to);
    this.add(g, .55, f => { const e = (1 - f) ** 1.3; core.scale.set(.32 * s * e, .32 * s * e, L); halo.scale.set(1.3 * s * e, 1.3 * s * e, L); halo.material.uniforms.k.value = .45 * e; }); const d = to.clone().sub(from).normalize();
    this.emit(from, 16, { c: 0xf0fff8, c2: 0x20ff98, speed: 14, dir: d, spread: .35, size: 1, life: .25 }); for (let i = 0; i < 26; i++) this.emit(from.clone().addScaledVector(d, L * i / 26), 1, { c: 0xb0ffd8, c2: 0x10d080, speed: 1.5, size: .7, life: .8 });
    const gy = Math.max(0, this.ground(to.x, to.z)); for (const [r, t, k] of [[13 * s, .7, .5], [21 * s, 1, .28]]) { const m = this.mesh('orb', 'orb', 0xc0ffe4, 0x08c870); m.position.copy(to); this.add(m, t, f => { m.scale.setScalar(1 + r * (1 - (1 - f) ** 3)); m.material.uniforms.k.value = Math.min(1, f * 10) * (1 - f) ** 1.5 * k; }); }
    this.ring(V(to.x, gy + .5, to.z), 0xe0fff0, 0x20e090, 38, 1.1); this.emit(to, 110, { c: 0xd0ffe8, c2: 0x10d080, speed: 30, size: 1.3, life: 1.2, grav: 6, drag: 1.6 }); this.emit(to, 24, { c: 0x506058, speed: 7, size: 3, life: 1.6, grav: -2 }); this.light(to, 0x50ffb0, 260, .8); this.shake = Math.max(this.shake, .5);
  }
  /** The Titan Cannon's round: a huge glowing slug with a shock cone. */
  slug(from, to, hit) {
    const d = from.distanceTo(to), v = to.clone().sub(from).normalize(), g = new THREE.Group(), body = new THREE.Mesh(unit.shell, slugMat), aura = this.mesh('orb', 'orb', 0xffffff, 0x48b8ff); body.scale.setScalar(2.6); aura.scale.set(1.3, 1.3, 3); aura.material.uniforms.k.value = .55; g.add(body, aura); g.position.copy(from); g.lookAt(to); let n = 0;
    const it = this.add(g, Math.max(.14, d / 95), (f, dt) => { g.position.lerpVectors(from, to, f); g.rotateZ(dt * 20); if (dt) { this.emit(g.position, 8, { c: 0xe0fbff, c2: 0x3088ff, speed: 3, size: 1.4, life: .5 }); if (n++ % 3 === 0) this.ring(g.position.clone(), 0xffffff, 0x58c0ff, 2.6, .35); } }, false);
    it.done = () => { aura.material.dispose(); this.burst(to, 0xffffff, 0x40a8ff, 3); this.ring(V(to.x, Math.max(0, this.ground(to.x, to.z)) + .4, to.z), 0xffffff, 0x48b0ff, 34, 1); this.shake = Math.max(this.shake, .8); hit?.(); };
    this.emit(from, 30, { c: 0xffffff, c2: 0x40a8ff, speed: 16, dir: v, spread: .4, size: 1.6, life: .3 }); this.light(from, 0x80d0ff, 160, .3); this.shake = Math.max(this.shake, .5);
  }
  /** Plasma on a colossal scale: 10 times the width and height of the Divine Plasma Beam and 20 times the length, so 2,000 times its volume. */
  titanBeam(from, dir, dur = 2.6, w = 5.5, len = 300, [c1, c2, c3, c4, c5, c6] = [0xc8f6ff, 0x0a78ff, 0x30a0ff, 0x1030ff, 0x60c0ff, 0x2040ff]) {
    const o = new THREE.Group(), layer = (a, b, k, s, blending) => { const m = new THREE.Mesh(unit.horn, glowMat(F.plasma, a, b, { blending, side: THREE.FrontSide })); m.renderOrder = 5 - s * .01; m.userData = { k, s }; o.add(m); return m; }; layer(c1, c2, 1, 1, THREE.NormalBlending); layer(c3, c4, .55, 1.7, THREE.NormalBlending); layer(c5, c6, .3, 2.5, THREE.AdditiveBlending); const at = V(); let ring = 0;
    this.add(o, dur, (f, dt) => { const p = from(), d = dir(), up = Math.min(1, f * 7), e = up * Math.min(1, (1 - f) * 5); o.position.copy(p); o.lookAt(at.copy(p).add(d)); for (const m of o.children) { const j = 1 + Math.sin(f * 60 * m.userData.s) * .03; m.scale.set(w * m.userData.s * e * j, w * m.userData.s * e * j, len * Math.max(.02, up)); m.material.uniforms.k.value = m.userData.k * e; }
      if (!dt) return; for (let i = 0; i < 6; i++) { at.copy(p).addScaledVector(d, len * up * Math.random() ** 1.6); this.emit(at, 2, { c: c1, c2, speed: 26, size: 1.5, life: .6, r: w * .6 }); } at.copy(p).addScaledVector(d, 22); this.light(at, c3, 190, .3); this.shake = Math.max(this.shake, .35); });
  }
  /** A valley-sized blast. The shell bursts on its target and the great cloud climbs from ground zero just behind it, so the fight stays in view. */
  nuke(p, v = V(0, 0, 1), s = 50) {
    const l = Math.hypot(v.x, v.z) || 1, x = p.x + v.x / l * s * 3, z = p.z + v.z / l * s * 3, base = V(x, Math.max(0, this.ground(p.x, p.z)) - 3, z), zero = V(x, base.y + s * .8, z);
    const hit = this.mesh('orb', 'orb', 0xff9a3a, 0xe03a06); hit.position.copy(p); this.add(hit, .5, f => { hit.scale.setScalar(2 + 9 * (1 - (1 - f) ** 3)); hit.material.uniforms.k.value = (1 - f) ** 1.6 * .5; });
    const ball = this.mesh('orb', 'orb', 0xff9a3a, 0xe03a06); ball.position.copy(zero); this.add(ball, 1.5, f => { ball.scale.setScalar(s * (.6 + 1.9 * (1 - (1 - f) ** 3))); ball.material.uniforms.k.value = Math.min(1, f * 6) * (1 - f) ** 1.5 * .42; });   // swells rather than flashes
    this.ring(V(x, Math.max(0, this.ground(p.x, p.z)) + 1, z), 0xffd9a0, 0xff7a30, 17 * s, 4.5); this.emit(p, 40, { c: 0xffd070, c2: 0xff4a08, speed: 30, size: 1.4, life: 1.2, grav: 9, drag: 1.2 }); this.emit(zero, 110, { c: 0xffd070, c2: 0xff4a08, speed: 270, size: 8, life: 3, grav: 40, drag: .9, r: s }); this.light(p, 0xffa040, 260, 1.2); this.shake = Math.max(this.shake, .9);
    this.zero = zero; this.clouds = (this.clouds || 0) + 1; if (this.clouds > 4) { this.clouds--; return; }
    const g = new THREE.Group(), mk = geo => { const m = new THREE.Mesh(unit[geo], smokeMat()); m.renderOrder = 4; g.add(m); return m; }, cap = mk('cap'), stem = mk('stem'), skirt = mk('cap'); g.position.copy(base); g.rotation.y = Math.random() * 6.28; const seed = Math.random() * 50; for (const m of g.children) m.material.uniforms.seed.value = seed;
    const it = this.add(g, 9, f => { const e = 1 - (1 - f) ** 3.4, h = s * (1.6 + 6 * e), r = s * (1.4 + 3.8 * e), fade = Math.min(1, f * 16) * Math.min(1, (1 - f) * 3); cap.position.y = h; cap.scale.set(r, r * .6, r); stem.scale.set(s * (.8 + .6 * e), h, s * (.8 + .6 * e)); skirt.position.y = .4; skirt.scale.set(s * (1 + 1.1 * e), s * (.5 + .4 * e), s * (1 + 1.1 * e)); for (const m of [cap, stem, skirt]) { m.material.uniforms.k.value = fade * (m === skirt ? .6 : 1); m.material.uniforms.heat.value = Math.max(0, 1 - f * 1.5); } }); it.done = () => this.clouds--;
  }
  /** A bubbling pool on the ground that stays for `dur` seconds. */
  pool(p, r, a, b, dur) { const m = this.mesh('orb', 'orb', a, b); m.position.set(p.x, this.ground(p.x, p.z) + .1, p.z); this.add(m, dur, (f, dt) => { const e = Math.min(1, f * dur * 3) * Math.min(1, (1 - f) * dur); m.scale.set(r * e + .01, r * .16 * e + .01, r * e + .01); m.material.uniforms.k.value = .85 * e; if (dt && Math.random() < dt * 16) { const q = Math.random() * 6.28, l = r * Math.sqrt(Math.random()) * .9; this.emit(V(p.x + Math.cos(q) * l, m.position.y + .3, p.z + Math.sin(q) * l), 2, { c: a, c2: b, speed: 2, dir: V(0, 1, 0), spread: .3, size: .8, life: .9, grav: -1 }); } }); }
  nova(from, a, b, rad = 11) { const p = from().clone(), m = this.mesh('orb', 'orb', a, b); m.position.copy(p); this.add(m, .7, f => { m.scale.setScalar(.5 + rad * .8 * (1 - (1 - f) ** 3)); m.material.uniforms.k.value = (1 - f) ** 1.6 * .8; }); for (let i = 0; i < 3; i++) this.after(i * .1, () => this.ring(p, a, b, rad * (.7 + i * .2), .8)); this.emit(p, 150, { c: a, c2: b, speed: 21, size: .8, life: 1.1, drag: 2 }); this.light(p, a, 260, .8); this.shake = Math.max(this.shake, .45); }
  shield(at, a, b, r, dur = 1.7) { const m = this.mesh('shell', 'orb', a, b); this.add(m, dur, f => { m.position.copy(at()); m.scale.setScalar(r * (.85 + .15 * Math.min(1, f * 10))); m.material.uniforms.k.value = Math.min(1, f * 12) * Math.min(1, (1 - f) * 6); }); }
  heal(p, n = 26) { this.emit(p, n, { c: 0x90ff80, c2: 0xe0ffb0, speed: 3, dir: V(0, 1, 0), spread: .8, size: .5, life: 1.1, grav: -2, r: 1.2 }); }
  tell(to, dur, r = 3.6) { const m = this.mesh('ring', 'ring', 0xff5030, 0xff2010); this.add(m, dur, f => { const p = to(); m.position.set(p.x, this.ground(p.x, p.z) + .35, p.z); m.scale.setScalar(r * (1.9 - f * .9)); m.material.uniforms.k.value = .5 + .5 * f; }); }

  /**
   * Play an attack. `m` is the attacker's mouth, `b` its body centre, `t` the target's centre (all functions, so moving
   * dragons stay connected). Calls land(share, first) as each hit arrives.
   */
  cast(key, special, { m, b: bd, t, yaw, size }, a, b, land) {
    const at = (s, share = 1, first = true) => this.after(s, () => land(share, first));
    if (key === 'claw') { this.after(.26, () => { this.slash(t(), yaw(), a, 1.1 + size * .5); land(1, true); }); return; }
    if (key === 'breath' && special !== 'plasma') { for (let i = 0; i < 13; i++) this.after(.22 + i * .03, () => { const p = m(), d = t().sub(p), l = d.length(); this.emit(p, 13, { c: a, c2: b, speed: l * 2.6, dir: d.normalize(), spread: .15, size: .5 + size * .45, life: .5, drag: .4, r: .1 }); if (i % 4 === 0) this.light(p, a, 60, .25); }); this.after(.5, () => { this.burst(t(), a, b, .55); land(1, true); }); return; }
    if (key === 'breath') { this.after(.3, () => this.shot(m, t, { a: 0xfff0b0, b: 0xff9a20, size: 1.5, speed: 30, lift: .6, trail: 20, hit: p => { this.burst(p, 0xffe080, 0xff8010, 2.2); this.nova(() => p, 0xffd060, 0xff7010, 7); land(1, true); } })); return; }
    if (key === 'guard') { this.nova(bd, 0xfff0c0, 0xffc040, 14); at(.25); return; }
    const S = .34; switch (special) {
      case 'plasma': this.after(S, () => { this.beam(m, t, { a: 0xe0fbff, b: 0x50a8ff, w: .55, dur: 1.15 }); }); this.after(S + .35, () => { this.burst(t(), 0xc0f0ff, 0x6080ff, 2); land(1, true); }); break;
      case 'ball': this.after(S, () => this.shot(m, t, { a, b, size: .75 + size * .35, trail: 12, hit: p => { this.burst(p, a, b, 1.6); land(1, true); } })); break;
      case 'beam': this.after(S, () => this.beam(m, t, { a, b, w: .2 + size * .13, dur: 1 })); [.2, .5, .8].forEach((s, i) => at(S + s, 1 / 3, i === 0)); break;
      case 'bolt': [0, .16, .34].forEach((s, i) => this.after(S + s, () => { this.bolt(t(), a); this.burst(t(), a, b, .7); land(1 / 3, i === 0); })); break;
      case 'spikes': this.after(S, () => { this.spikes(t(), a, b, 14); land(1, true); }); break;
      case 'eruption': this.after(S, () => this.geyser(t(), a, b)); [.1, .4].forEach((s, i) => at(S + s, .5, !i)); break;
      case 'wave': this.after(S, () => this.wave(bd, t, a, b, 3.5 + size * 2, 7 + size * 3)); at(S + .7); break;
      case 'volley': for (let i = 0; i < 5; i++) this.shot(m, () => t().add(V(0, (i - 2) * .25, 0)), { a, b, size: .75, speed: 44, lift: 1 + i % 3, geo: 'shard', trail: 4, delay: S + i * .09, hit: p => { this.emit(p, 14, { c: a, c2: b, speed: 7, size: .5, life: .4 }); this.shake = .15; land(.2, i === 0); } }); break;
      case 'vortex': this.after(S, () => this.vortex(t, a, b, 1.5)); [.3, .7, 1.1].forEach((s, i) => at(S + s, 1 / 3, !i)); break;
      case 'singularity': this.after(S, () => this.hole(t, a, b, 1.2)); at(S + 1.22); break;
      case 'nova': this.after(S, () => this.nova(bd, a, b, 13)); this.after(S + .22, () => { this.burst(t(), a, b, 1.2); land(1, true); }); break;
      case 'meteors': for (let i = 0; i < 5; i++) this.meteor(t().add(V(R(1.6), -.4, R(1.6))), a, 0x4a3a34, .55, S + i * .17, () => land(.2, i === 0)); break;
      case 'moon': this.meteor(t(), a, 0xb8c0d0, 2.6, S, () => { this.nova(t, a, b, 9); land(1, true); }); break;
    }
  }
}
