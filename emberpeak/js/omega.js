// The Omega Gun's model: a white and gold cannon with three turning rings and a star in its heart. Owner's version only.
import * as THREE from '../vendor/three.js';

/** Points along +z. `tip` is where the beam leaves; `spin(dt, power)` turns the rings and lights the core, power 0 to 1. */
export function makeOmega() {
  const g = new THREE.Group(), mat = (color, o) => new THREE.MeshStandardMaterial({ color, ...o }), white = mat(0xf4f1ea, { metalness: .35, roughness: .22 }), gold = mat(0xf0b03c, { metalness: .85, roughness: .22 }), dark = mat(0x17151f, { metalness: .7, roughness: .4 }), hot = mat(0x102838, { emissive: 0x40e8ff, emissiveIntensity: .9, roughness: .2 }), pink = mat(0x301028, { emissive: 0xff40b0, emissiveIntensity: .9, roughness: .2 });
  const put = (geo, m, x = 0, y = 0, z = 0, to = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; to.add(o); return o; }, tube = (a, b, l, n = 28) => new THREE.CylinderGeometry(a, b, l, n).rotateX(Math.PI / 2);
  put(new THREE.LatheGeometry([[0, -1.35], [.2, -1.33], [.42, -1.1], [.5, -.7], [.46, -.25], [.34, .05], [.3, .2]].map(q => new THREE.Vector2(...q)), 36).rotateX(Math.PI / 2), white);   // body
  put(tube(.21, .25, 1.9), dark, 0, 0, 1); put(tube(.47, .27, .5), gold, 0, 0, 2); put(tube(.4, .2, .52), dark, 0, 0, 2.01); const star = put(new THREE.IcosahedronGeometry(.19, 1), hot, 0, 0, 2.08);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a), y = Math.sin(a); put(tube(.05, .05, 1.75, 12), i % 2 ? hot : pink, x * .31, y * .31, .95); const f = put(new THREE.BoxGeometry(.055, .62, .85), gold, x * .62, y * .62, -.85); f.rotation.z = a - Math.PI / 2; f.rotation.x = 0; }
  put(new THREE.SphereGeometry(.2, 24, 16), hot, 0, .47, -.6); put(new THREE.TorusGeometry(.23, .05, 10, 28), gold, 0, .47, -.6).rotation.x = Math.PI / 2; put(tube(.3, .36, .2), gold, 0, 0, -1.2); put(tube(.24, .1, .12), hot, 0, 0, -1.36);
  const rings = [.35, .9, 1.45].map((z, i) => { const r = new THREE.Group(); r.position.z = z; put(new THREE.TorusGeometry(.5 + i * .06, .045, 12, 48), gold, 0, 0, 0, r); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.2832; put(new THREE.OctahedronGeometry(.085), k % 2 ? hot : pink, Math.cos(a) * (.5 + i * .06), Math.sin(a) * (.5 + i * .06), 0, r); } g.add(r); return r; });
  const tip = new THREE.Object3D(); tip.position.z = 2.35; g.add(tip); g.tip = tip;
  g.spin = (dt, k) => { rings.forEach((r, i) => r.rotation.z += dt * (i % 2 ? -1 : 1) * (.8 + k * 11)); star.rotation.y += dt * 3; star.scale.setScalar(1 + k * .9); hot.emissiveIntensity = .9 + k * 2.2; pink.emissiveIntensity = .9 + k * 2.2; };
  return g;
}
