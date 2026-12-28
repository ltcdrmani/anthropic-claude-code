// Rain (owner only): it starts by itself every few minutes, the sky turns grey, and water and sea dragons hit twice as hard until it stops.
import * as THREE from '../vendor/three.js';
import { time } from './dragon.js';
import { height, dark } from './world.js';
import { weather } from './data.js';

export const SHOWER = { first: 60, last: 75, gap: [100, 200] }, NIGHT = { first: 100, last: 90, day: 180 };   // seconds of play
export class Rain {
  constructor(scene, world, low) {
    this.k = 0; this.t = SHOWER.first; this.sunset = NIGHT.first; this.sunC = world.light.color.clone(); this.moonC = new THREE.Color(0x9cc0ff); this.black = new THREE.Color(0x0b1b2c); this.scene = scene; this.world = world; this.low = low; this.sunlight = world.light.intensity; this.fill = world.fill.intensity; this.env = scene.environmentIntensity; this.fog = scene.fog.color.clone(); this.grey = new THREE.Color(0x5f8590);
    const n = low ? 1500 : 3000, g = new THREE.InstancedBufferGeometry(), at = new Float32Array(n * 4); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < at.length; i++) at[i] = Math.random(); g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); g.instanceCount = n;
    // every drop falls inside a box that travels with the camera, so a few thousand are enough for the whole valley
    const mat = this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: time, k: { value: 0 }, cam: { value: new THREE.Vector3() } },
      vertexShader: `attribute vec4 at; uniform float t, k; uniform vec3 cam; varying float a; void main() { vec3 box = vec3(64., 44., 64.), v = vec3(3., -46. - at.w * 14., 1.5), p = at.xyz * box + v * t; p = mod(p - cam + box * .5, box) - box * .5; vec3 up = -normalize(v), side = normalize(cross(p + vec3(.001), up)); float d = length(p); a = (1. - position.y * .8) * smoothstep(1.5, 6., d) * (1. - smoothstep(22., 32., d)) * step(at.w, k); p += cam + up * position.y * (1.1 + at.w * 1.1) + side * position.x * (${low ? '.02 + d * .0016' : '.011 + d * .0009'}); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `varying float a; void main() { gl_FragColor = vec4(.78, .9, .98, a * ${low ? '.85' : '.55'}); }` });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; scene.add(this.mesh);
  }
  /** Runs the clock. Returns true when it starts or stops raining. */
  clock(dt) { if ((this.t -= dt) > 0) return false; weather.rain = !weather.rain; this.t = weather.rain ? SHOWER.last : SHOWER.gap[0] + Math.random() * (SHOWER.gap[1] - SHOWER.gap[0]); return true; }
  /** Day and night. Returns true at nightfall and at sunrise. */
  day(dt) { if ((this.sunset -= dt) > 0) return false; weather.night = !weather.night; this.sunset = weather.night ? NIGHT.last : NIGHT.day; return true; }
  update(dt, cam, fx, focus) {
    const to = weather.rain ? 1 : 0, late = weather.night ? 1 : 0; if (this.k === to && !to && !late && !dark.value) return; const n = dark.value += Math.sign(late - dark.value) * Math.min(Math.abs(late - dark.value), dt / 6); this.k += Math.sign(to - this.k) * Math.min(Math.abs(to - this.k), dt / 4); const k = this.k, w = this.world;
    this.mesh.visible = k > 0; this.mat.uniforms.k.value = k; this.mat.uniforms.cam.value.copy(cam); w.uRain.value = k; w.light.intensity = this.sunlight * (1 - k * .5) * (1 - n * .62); w.fill.intensity = this.fill * (1 - k * .25) * (1 - n * .55); w.hemi.intensity = 1.15 * (1 - n * .45); w.light.color.copy(this.sunC).lerp(this.moonC, n); this.scene.environmentIntensity = this.env * (1 - k * .25) * (1 - n * .65); this.scene.fog.color.copy(this.fog).lerp(this.grey, k).lerp(this.black, n);
    for (let n = dt * k * (this.low ? 40 : 130); n > Math.random(); n--) { const a = Math.random() * 6.283, l = 3 + Math.sqrt(Math.random()) * 30, x = focus.x + Math.sin(a) * l, z = focus.z + Math.cos(a) * l; fx.emit({ x, y: Math.max(1.6, height(x, z)) + .12, z }, 2, { c: 0xe8f8ff, c2: 0x90c8e0, speed: 2.4, dir: UP, spread: .7, size: .16, life: .28, grav: 14 }); }   // splashes
  }
}
const UP = new THREE.Vector3(0, 1, 0);
