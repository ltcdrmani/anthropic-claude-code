// Treasure chests: wooden ones on the valley floor, golden ones on top of the floating mountains.
import * as THREE from '../vendor/three.js';
import { mergeGeometries } from '../vendor/three.js';

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const half = (r, len, x, grow = 0) => new THREE.CylinderGeometry(r, r, len, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(x, 0, r - grow);
let kit;
function parts() {
  if (kit) return kit;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#8a5a30'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) { g.fillStyle = ['#8f5f34', '#7c4f29', '#96683a', '#84552d'][i]; g.fillRect(0, i * 64, 256, 62); g.fillStyle = '#2b180b'; g.fillRect(0, i * 64 + 61, 256, 3); for (let k = 0; k < 16; k++) { g.strokeStyle = `rgba(40,20,8,${.12 + (k % 4) * .07})`; g.beginPath(); const y = i * 64 + 4 + k * 3.6; g.moveTo(0, y); g.bezierCurveTo(80, y + Math.sin(k * 2.1) * 5, 170, y - Math.cos(k * 1.7) * 5, 256, y); g.stroke(); } }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const wood = new THREE.MeshStandardMaterial({ map, roughness: .7 }), rich = new THREE.MeshStandardMaterial({ map, color: 0xd05068, roughness: .4 }), iron = new THREE.MeshStandardMaterial({ color: 0xb98a3c, metalness: .9, roughness: .34 }), gold = new THREE.MeshStandardMaterial({ color: 0xffc23c, metalness: 1, roughness: .2, emissive: 0x6a3c00, emissiveIntensity: .7 });
  const heap = new THREE.MeshStandardMaterial({ color: 0x9ff4ff, emissive: 0x38c8e8, emissiveIntensity: .8, roughness: .08, metalness: .2, flatShading: true });
  const W = 2.2, D = 1.4, H = 1, X = [-.98, -.36, .36, .98];
  const base = mergeGeometries([box(W, .14, D, 0, .07, 0), box(W, H, .12, 0, H / 2, D / 2 - .06), box(W, H, .12, 0, H / 2, -D / 2 + .06), box(.12, H, D, W / 2 - .06, H / 2, 0), box(.12, H, D, -W / 2 + .06, H / 2, 0)]);
  const trim = mergeGeometries([...X.flatMap(x => [box(.17, H + .02, .06, x, H / 2, D / 2 + .02), box(.17, H + .02, .06, x, H / 2, -D / 2 - .02)]), box(W + .08, .13, D + .1, 0, .065, 0), box(W + .08, .1, .07, 0, H - .05, D / 2 + .02), box(.4, .44, .1, 0, H - .12, D / 2 + .07)]);
  const lid = half(D / 2, W, 0), lidTrim = mergeGeometries(X.map(x => half(D / 2 + .045, .17, x, .045)));
  const gems = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26); gems.push(new THREE.OctahedronGeometry(.13 + (i % 4) * .035).rotateX(i).rotateZ(i * 1.7).translate(Math.cos(a) * r * .85, .82 + .22 * (1 - r) + (i % 3) * .03, Math.sin(a) * r * .5)); }
  const ray = (top, bot) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(top) } }, vertexShader: 'varying vec2 u; varying float f; void main(){ u=uv; vec4 m=modelViewMatrix*vec4(position,1.); f=abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz))); gl_Position=projectionMatrix*m; }', fragmentShader: `uniform vec3 c; varying vec2 u; varying float f; void main(){ gl_FragColor=vec4(c,pow(1.-u.y,1.7)*f*f*${bot}); }` });
  return kit = { base, trim, lid, lidTrim, gems: mergeGeometries(gems), wood, rich, iron, gold, heap, beam: new THREE.CylinderGeometry(.5, .8, 26, 20, 1, true).translate(0, 13, 0), rayG: ray(0xffc850, '.5'), rayW: ray(0x70f0e0, '.32') };
}

export class Chest {
  constructor(parent, x, y, z, golden) {
    const k = parts(); this.golden = golden; this.open = 0; this.at = 0; const g = this.group = new THREE.Group(), mesh = (geo, mat, to) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
    mesh(k.base, golden ? k.rich : k.wood, g); mesh(k.trim, golden ? k.gold : k.iron, g); this.gems = mesh(k.gems, k.heap, g); this.gems.visible = false;
    this.hinge = new THREE.Group(); this.hinge.position.set(0, 1, -.7); mesh(k.lid, golden ? k.rich : k.wood, this.hinge); mesh(k.lidTrim, golden ? k.gold : k.iron, this.hinge); g.add(this.hinge);
    this.beam = new THREE.Mesh(k.beam, golden ? k.rayG : k.rayW); this.beam.renderOrder = 4; g.add(this.beam); g.position.set(x, y, z); g.rotation.y = Math.random() * 6.28; g.scale.setScalar(golden ? 1.35 : 1.1); parent.add(g); this.pos = new THREE.Vector3();
  }
  update(dt, now) { this.group.getWorldPosition(this.pos); if (this.at) { this.open = Math.min(1, this.open + dt * 2.2); const o = 1 - (1 - this.open) ** 3; this.hinge.rotation.x = -o * 1.9; this.gems.visible = true; this.beam.visible = false; const f = now - this.at; if (f > 3) this.group.scale.multiplyScalar(Math.exp(-dt * 5)); return f > 4.2; } return false; }
}
