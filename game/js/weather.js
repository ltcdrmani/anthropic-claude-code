// Rain and thunderstorms. Weather is picked at random for each mission and can change while you play.
// It drives the sky, fog, light, wet surfaces, rain, lightning and sound together from a few smoothly moving numbers.
import * as THREE from 'three';
import { ENV } from './look.js';
import { A } from './assets.js';
import { audio } from './audio.js';

const lerp = (a, b, t) => a + (b - a) * t, rand = (a, b) => a + Math.random() * (b - a);
const KINDS = { clear: { rain: 0, cover: 0, wind: .25 }, rain: { rain: .55, cover: .62, wind: .5 }, storm: { rain: 1, cover: 1, wind: 1 } };
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches; // softer lightning

const rainVS = `attribute vec4 seed;uniform float t,amount;uniform vec2 wind;uniform vec4 room;varying float a;varying vec2 u;
void main(){vec3 B=vec3(34.,17.,34.);vec3 v=vec3(wind.x*7.,-(19.+7.*seed.w),wind.y*7.);vec3 p=mod(seed.xyz*B+v*t-cameraPosition,B)-.5*B+cameraPosition;
vec3 d=normalize(v),e=p-cameraPosition;float L=length(e);vec3 s=cross(d,e);s/=max(length(s),1e-4);
p+=s*position.x*max(.009,L*.0014)+d*position.y*(.45+.35*seed.w);u=uv;
bool under=p.x>room.x&&p.x<room.y&&p.z>room.z&&p.z<room.w&&p.y<3.4;
a=(seed.w<=amount&&p.y>0.&&!under)?smoothstep(.6,2.2,L)*(1.-smoothstep(11.,16.5,L)):0.;gl_Position=a>0.?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.);}`;
const rainFS = 'varying float a;varying vec2 u;uniform vec3 col;void main(){float x=1.-abs(u.x*2.-1.);gl_FragColor=vec4(col,a*x*.42*smoothstep(0.,.3,u.y)*(1.-smoothstep(.6,1.,u.y)));}';
const splashVS = `attribute vec4 seed;uniform float t,amount;uniform vec4 room;varying float k;varying vec2 u;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){float c=t*(2.+seed.w)+seed.x*7.,n=floor(c);k=fract(c);vec2 r=vec2(h(seed.xy+n*.013),h(seed.yz+n*.017)),q=mod(r*26.-cameraPosition.xz,26.)-13.+cameraPosition.xz;u=position.xz*2.;
bool under=q.x>room.x&&q.x<room.y&&q.y>room.z&&q.y<room.w;bool on=seed.w<=amount&&!under;gl_Position=on?projectionMatrix*viewMatrix*vec4(vec3(q.x,.035,q.y)+position*(.05+.26*k),1.):vec4(2.,2.,2.,1.);}`;
const splashFS = 'varying float k;varying vec2 u;uniform vec3 col;void main(){float r=length(u),w=smoothstep(.62,.8,r)*(1.-smoothstep(.85,1.,r))+(1.-smoothstep(0.,.3,r))*(1.-smoothstep(0.,.35,k));gl_FragColor=vec4(col*1.25,w*(1.-k)*.5);}';

function instanced(base, n) {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
  const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n; return g;
}

export class Weather {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer; this.now = { rain: 0, cover: 0, wind: .25, wet: 0 }; this.flash = 0; this.pulses = [];
    const u = this.u = { t: { value: 0 }, amount: { value: 0 }, wind: { value: new THREE.Vector2(.3, .1) }, room: { value: new THREE.Vector4(1, 0, 1, 0) }, col: { value: new THREE.Color() } };
    const mk = (geo, n, vs, fs) => { const m = new THREE.Mesh(instanced(geo, n), new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.frustumCulled = false; m.visible = false; m.renderOrder = 12; scene.add(m); return m; };
    this.drops = mk(new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), 5200, rainVS, rainFS); this.rings = mk(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), 700, splashVS, splashFS);
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 8, 11), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); this.bolt.visible = false; this.bolt.frustumCulled = false; this.bolt.renderOrder = 11; scene.add(this.bolt);
  }
  // Called when a mission loads. `force` fixes the weather, for the menu and for testing.
  start(world, fx, hq, storm, force) {
    this.world = world; this.fx = fx; this.sand = !!storm; this.T = world.time; const T = this.T, c = v => new THREE.Color(v); this.pulses = []; this.flash = 0; this.bolt.visible = false; this.thunders = [];
    this.base = { fog: c(T.fog), sun: c(T.sun), white: c(0xbfd4ff) }; const L = this.base.fog, lum = L.r * .3 + L.g * .55 + L.b * .15, k = T.sky === 'night' ? .62 : .5; this.grey = c(0).setRGB(lum * k * .94, lum * k * 1.02, lum * k * 1.12); this.fogC = c(T.fog);
    const r = Math.random(); this.kind = this.sand ? 'clear' : force || (r < .34 ? 'clear' : r < .67 ? 'rain' : 'storm'); this.turn = rand(45, 100); this.next = rand(3, 7);
    this.drops.geometry.instanceCount = Math.round(5200 * Math.min(1, hq)); this.rings.geometry.instanceCount = Math.round(700 * Math.min(1, hq)); const G = KINDS[this.kind]; Object.assign(this.now, G, { wet: G.rain ? 1 : 0 }); this.apply(0);
  }
  set(kind, now) { this.kind = kind; if (now) { const G = KINDS[kind]; Object.assign(this.now, G, { wet: G.rain ? 1 : 0 }); this.apply(0); } }
  get sight() { return 1 - .26 * this.now.rain; } // how well the enemy sees and hears in the rain
  update(dt, cam, playing) {
    if (!this.world) return; const n = this.now, G = KINDS[this.kind], e = r => 1 - Math.exp(-dt * r);
    if (playing && !this.sand && (this.turn -= dt) <= 0) { const o = Object.keys(KINDS).filter(k => k !== this.kind); this.kind = o[Math.floor(Math.random() * o.length)]; this.turn = rand(50, 110); }
    n.cover += (G.cover - n.cover) * e(.22); n.rain += ((G.rain && n.cover > .3 ? G.rain : 0) - n.rain) * e(.3); if (!G.rain && n.rain < .004) n.rain = 0; n.wind += (G.wind - n.wind) * e(.3); n.wet += ((n.rain > .05 ? 1 : 0) - n.wet) * e(n.rain > .05 ? .16 : .035);
    if (this.kind === 'storm' && n.cover > .75 && (this.next -= dt) <= 0) this.strike(cam);
    this.flash = 0; for (const p of this.pulses) { p.t += dt; if (p.t > 0) this.flash = Math.max(this.flash, p.a * Math.exp(-p.t * 9)); } this.pulses = this.pulses.filter(p => p.t < .8); this.bolt.visible = this.pulses.some(p => p.t > 0 && p.t < .13);
    this.thunders = this.thunders.filter(q => { if ((q.t -= dt) > 0) return true; audio.thunder(q.near); return false; });
    ENV.time.value += dt; this.u.t.value += dt; this.apply(dt, cam);
  }
  strike(cam, dist = rand(110, 330)) {
    this.next = rand(6, 17); const a = Math.atan2(-Math.sin(cam.rotation.y), -Math.cos(cam.rotation.y)) + rand(-1.1, 1.1), x = cam.position.x + Math.sin(a) * dist, z = cam.position.z + Math.cos(a) * dist, k = calm ? .3 : .55 + .45 * (1 - dist / 330);
    this.pulses = calm ? [{ t: 0, a: k }] : [{ t: 0, a: k * .7 }, { t: -rand(.12, .2), a: k }]; this.thunders.push({ t: dist / 170 + .15, near: 1 - dist / 380 });
    const P = [], right = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)); const seg = (p, q, w) => { const s = right.clone().multiplyScalar(w), v = [p.clone().sub(s), p.clone().add(s), q.clone().sub(s), q.clone().add(s)]; for (const i of [0, 1, 2, 1, 3, 2]) P.push(v[i].x, v[i].y, v[i].z); };
    const run = (p, n, w, spread, drop) => { for (let i = 0; i < n; i++) { const q = p.clone().addScaledVector(right, rand(-1, 1) * spread).setY(p.y - drop * rand(.7, 1.3)); seg(p, q, w); if (w > .3 && Math.random() < .2) run(q.clone(), 6, w * .4, spread * 1.5, drop * .6); p = q; } };
    run(new THREE.Vector3(x, 150, z), 26, dist * .0024, 5, 6.2); this.bolt.geometry.dispose(); this.bolt.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  }
  apply(dt, cam) {
    const n = this.now, T = this.T, B = this.base, w = this.world, s = this.scene, c = n.cover, f = this.flash, night = T.sky === 'night';
    this.fogC.copy(B.fog).lerp(this.grey, c * .85); if (f) this.fogC.lerp(B.white, f * (night ? .16 : .3)); s.fog.color.copy(this.fogC); s.background?.copy?.(this.fogC); s.fog.density = T.fd + .0042 * c;
    s.environmentIntensity = T.env * (1 - .22 * c) * (1 + f * (night ? 2.2 : .9)); this.renderer.toneMappingExposure = T.exp * (1 + .3 * c);
    w.sun.intensity = T.si * (1 - .74 * c) + f * 6; w.sun.color.copy(B.sun).lerp(B.white, Math.max(c * .55, f));
    if (w.sky) { const u = w.sky.material.uniforms; u.haze.value.copy(this.fogC); u.gloom.value = c; u.flash.value = f; u.sunC.value.copy(B.sun).multiplyScalar(1 - .95 * c); }
    if (w.hills) { const u = w.hills.material.uniforms; u.haze.value.copy(this.fogC).multiplyScalar(night ? 1 - .5 * c : 1); u.si.value = w.sun.intensity; u.fd.value = s.fog.density; u.sunC.value.copy(w.sun.color); }
    for (const p of [this.fx.smoke, this.fx.fire]) { p.m.uniforms.uFog.value = s.fog.density; p.m.uniforms.uFogC.value.copy(this.fogC); }
    ENV.wet.value = n.wet; ENV.rain.value = n.rain; ENV.wind.value = this.sand ? 1.3 : n.wind; A.mat.rock.roughness = 1 - .5 * n.wet;
    this.u.amount.value = n.rain; const g = Math.sin(ENV.time.value * .31) * .5 + .8; this.u.wind.value.set(n.wind * .95 * g, n.wind * .4); const l = night ? .34 : .5 + .5 * Math.min(1, this.fogC.g * 2.2); this.u.col.value.setRGB(l * .86 + f, l * .93 + f, l + f);
    this.drops.visible = this.rings.visible = n.rain > .01;
    let q = null; if (cam) for (const a of w.armouries) { const d = Math.hypot(a.x - cam.position.x, a.z - cam.position.z); if (d < 30 && (!q || d < q.d)) q = { d, r: a.rect }; } if (q) this.u.room.value.set(...q.r); else this.u.room.value.set(1, 0, 1, 0);
    this.inside = !!q && cam.position.x > q.r[0] && cam.position.x < q.r[1] && cam.position.z > q.r[2] && cam.position.z < q.r[3];
  }
}
