// A gun drone: a small white and gold flyer with four turning rotors and one glowing eye. Owner's version only.
import * as THREE from '../vendor/three.js';

/** Points along +z. `spin(dt)` turns the rotors. */
export function makeDrone() {
  const g = new THREE.Group(), mat = (color, o) => new THREE.MeshStandardMaterial({ color, ...o }), white = mat(0xf2efe8, { metalness: .4, roughness: .25 }), gold = mat(0xf0b03c, { metalness: .85, roughness: .25 }), dark = mat(0x20262c, { metalness: .6, roughness: .4 }), eye = mat(0x9ff4ff, { emissive: 0x30c8ff, emissiveIntensity: 2 }), blade = mat(0xbfe8ff, { transparent: true, opacity: .45, side: THREE.DoubleSide });
  const put = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  put(new THREE.SphereGeometry(.42, 20, 14).scale(1, .7, 1.25), white); put(new THREE.SphereGeometry(.2, 16, 12), eye, 0, .02, .42); put(new THREE.TorusGeometry(.24, .05, 8, 24), gold, 0, .02, .44);
  for (const s of [-1, 1]) put(new THREE.CylinderGeometry(.06, .08, .8, 10).rotateX(Math.PI / 2), dark, s * .22, -.25, .4);
  const rotors = []; for (const x of [-1, 1]) for (const z of [-1, 1]) { const arm = put(new THREE.BoxGeometry(.09, .07, .9), gold, x * .42, .08, z * .4); arm.rotation.y = x * z * .8; put(new THREE.CylinderGeometry(.09, .09, .16, 10), dark, x * .75, .16, z * .72); rotors.push(put(new THREE.BoxGeometry(.95, .02, .11), blade, x * .75, .27, z * .72)); }
  g.spin = dt => rotors.forEach((r, i) => r.rotation.y += dt * (i % 2 ? -26 : 26));
  return g;
}
