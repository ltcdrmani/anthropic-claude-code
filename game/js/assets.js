// Loads textures, skies and models, and holds the shared PBR materials.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from '../vendor/jsm/loaders/HDRLoader.js';
import { mergeGeometries } from '../vendor/jsm/utils/BufferGeometryUtils.js';

import { installFog, weather, WALL, PLASTER, METAL, METAL_R } from './look.js';
installFog();

export const A = { tex: {}, mat: {}, uniforms: {}, sky: {}, soldier: null, stone: null };
const base = new URL('../assets/', import.meta.url).href;
const texLoader = new THREE.TextureLoader();

async function tex(name, srgb = true, ext = 'jpg') {
  const t = await texLoader.loadAsync(`${base}tex/${name}.${ext}`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const PEOPLE = ['marcos', 'guard', 'rifle', 'elite', 'boss', 'hostage', 'hostage2'];
export async function loadAssets(progress) {
  const names = [['sand'], ['sand_n', 0], ['mud'], ['mud_n', 0], ['rock'], ['rock_n', 0], ['wood'], ['wood_n', 0],
    ['metal_n', 0], ['metal_r', 0], ['brick'], ['concrete'], ...PEOPLE.flatMap(n => [['h_' + n], ['h_' + n + '_n', 0]]), ['smoke', 1, 'png']];
  let done = 0; const total = names.length + 2;
  const tick = v => { progress(++done / total); return v; };
  await Promise.all([
    ...names.map(async ([n, s = 1, e]) => { A.tex[n] = await tex(n, !!s, e); tick(); }),
    new GLTFLoader().loadAsync(base + 'model/people.glb').then(g => { A.soldier = g; tick(); }),
    new GLTFLoader().loadAsync(base + 'model/stone.glb').then(g => { g.scene.traverse(o => { if (o.isMesh) A.stone = o.geometry; }); tick(); }),
  ]);
  for (const n of PEOPLE) A.tex['h_' + n].flipY = A.tex['h_' + n + '_n'].flipY = false;

  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0, envMapIntensity: 1, ...o });
  const n = v => new THREE.Vector2(v, v), T = A.tex;
  Object.assign(A.mat, {
    mud: std({ map: T.mud, normalMap: T.mud_n, normalScale: n(1.1) }),
    concrete: std({ map: T.concrete, normalMap: T.rock_n, normalScale: n(.45), roughness: .88 }),
    rock: std({ map: T.rock, normalMap: T.rock_n, normalScale: n(1.2) }),
    wood: std({ map: T.wood, normalMap: T.wood_n, normalScale: n(.9), roughness: .85 }),
    brick: std({ map: T.brick, bumpMap: T.brick, bumpScale: 1.4 }),
    paint: std({ normalMap: T.metal_n, normalScale: n(.5), roughnessMap: T.metal_r, roughness: 1.15, metalness: .3 }),
    steel: std({ normalMap: T.metal_n, normalScale: n(.35), roughnessMap: T.metal_r, roughness: .95, metalness: .85 }),
    gun: std({ roughness: .42, metalness: .75 }),
    poly: std({ roughness: .7, metalness: .05 }),
    cloth: std({ roughness: 1, side: THREE.DoubleSide, map: T.concrete }),
    sack: std({ roughness: 1, map: T.sand, normalMap: T.sand_n, normalScale: n(1.5) }),
    glass: std({ roughness: .08, metalness: .6 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: true }),
    char: std({ map: T.rock, color: 0x2a2624, roughness: 1 }),
  });

  A.mat.wood.color.setScalar(1.75);
  weather(A.mat.mud, PLASTER, '', { tBrick: { value: T.brick } }); weather(A.mat.concrete, WALL); weather(A.mat.brick, WALL); weather(A.mat.paint, METAL, METAL_R); weather(A.mat.steel, METAL, METAL_R);
  weather(A.mat.wood, 'diffuseColor.rgb *= .7 + .6 * fbm(q * 1.4 + p.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))), .3);'); weather(A.mat.cloth, 'diffuseColor.rgb *= .62 + .75 * fbm(q * 1.1); dirt = smoothstep(.5, .75, fbm(q * 2.6 + 8.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .26, .18), dirt * .4);');

  A.tex.twigs = canvasTex(512, 384, (g, w, h) => {
    const br = (x, y, a, l, t) => { if (t < .6 || l < 5) return; const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; g.strokeStyle = `hsl(${28 + Math.random() * 14},${20 + Math.random() * 14}%,${34 + Math.random() * 24}%)`; g.lineWidth = t; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); if (t < 2.6 && Math.random() < .75) { g.fillStyle = `hsl(${46 + Math.random() * 26},${22 + Math.random() * 16}%,${38 + Math.random() * 20}%)`; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(nx + (Math.random() - .5) * 16, ny + (Math.random() - .5) * 16, 4.5, 2, Math.random() * 3, 0, 7); g.fill(); } } const n = 2 + (Math.random() < .5); for (let i = 0; i < n; i++) br(nx, ny, a + (Math.random() - .5) * 1.25, l * (.68 + Math.random() * .2), t * .7); };
    for (let i = 0; i < 9; i++) br(w / 2 + (Math.random() - .5) * 40, h, -Math.PI / 2 + (i - 4) * .27, 62 + Math.random() * 22, 6);
  });
  A.tex.blades = canvasTex(256, 256, (g, w, h) => {
    for (let i = 0; i < 95; i++) {
      const x = w * (.12 + .76 * Math.random()), lean = (Math.random() - .5) * 120, t = h * (.05 + Math.random() * .6);
      const L = 52 + Math.random() * 30;
      g.strokeStyle = `hsl(${36 + Math.random() * 18},${28 + Math.random() * 22}%,${L}%)`;
      g.lineWidth = 1.5 + Math.random() * 3; g.beginPath(); g.moveTo(w / 2 + (x - w / 2) * .45, h);
      g.quadraticCurveTo(x, h * .6, x + lean, t); g.stroke();
    }
  });
  A.tex.frond = canvasTex(128, 512, (g, w, h) => {
    for (let y = 8; y < h - 4; y += 5) for (const s of [-1, 1]) {
      const L = Math.sin(Math.PI * Math.min(1, (y + 40) / (h + 30))) * w * .5;
      g.strokeStyle = `hsl(${68 + Math.random() * 22},${28 + Math.random() * 18}%,${20 + Math.random() * 16}%)`;
      g.lineWidth = 3.4; g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w / 2 + s * L, y - 30 - Math.random() * 10); g.stroke();
    }
    g.fillStyle = '#6d6638'; g.fillRect(w / 2 - 3, 0, 6, h);
  });
  A.tex.flag = canvasTex(192, 128, (g, w, h) => {
    ['#ff9933', '#f5f5f0', '#138808'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * h / 3, w, h / 3 + 1); });
    g.strokeStyle = '#000080'; g.lineWidth = 2.5; g.beginPath(); g.arc(w / 2, h / 2, 17, 0, 7); g.stroke();
    g.lineWidth = 1; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(a) * 17, h / 2 + Math.sin(a) * 17); g.stroke(); }
  });
  A.tex.clock = canvasTex(256, 256, (g) => {
    g.fillStyle = '#e9dfc4'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.strokeStyle = '#2c241b'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.stroke();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.lineWidth = i % 3 ? 5 : 10; g.beginPath(); g.moveTo(128 + Math.cos(a) * 88, 128 + Math.sin(a) * 88); g.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); g.stroke(); }
    g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(128, 128); g.lineTo(88, 92); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(150, 48); g.stroke();
  });
  const grassMat = new THREE.MeshStandardMaterial({ map: A.tex.blades, alphaTest: .35, side: THREE.DoubleSide, roughness: 1 });
  const frondMat = new THREE.MeshStandardMaterial({ map: A.tex.frond, alphaTest: .4, side: THREE.DoubleSide, roughness: .8 });
  const shrubMat = new THREE.MeshStandardMaterial({ map: A.tex.twigs, alphaTest: .3, side: THREE.DoubleSide, roughness: 1 });
  // light both sides of a blade the same way
  grassMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  shrubMat.onBeforeCompile = grassMat.onBeforeCompile; A.mat.shrub = shrubMat; A.mat.grass = grassMat; A.mat.frond = frondMat;
}

export async function loadSky(renderer, name) {
  if (A.sky[name]) return A.sky[name];
  const [hdr, bg] = await Promise.all([new HDRLoader().loadAsync(`${base}sky/${name}.hdr`), texLoader.loadAsync(`${base}sky/${name}.jpg`)]);
  hdr.mapping = bg.mapping = THREE.EquirectangularReflectionMapping;
  bg.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(hdr).texture;
  pm.dispose(); hdr.dispose();
  return A.sky[name] = { env, bg };
}

// ---------- geometry batching: everything sharing a material becomes one mesh ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

export function boxGeo(w, h, d, uv = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (uv) { // uv in metres, so textures keep one real-world scale on every wall
    const a = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; a.setXY(k, a.getX(k) * dims[f][0] / uv, a.getY(k) * dims[f][1] / uv); }
  }
  return g;
}

export class Batch {
  constructor() { this.parts = {}; }
  add(mat, geo, p = [0, 0, 0], color = 0xffffff, r = [0, 0, 0], s = [1, 1, 1], ground = false) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(_m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), _s.set(...s)));
    const n = g.attributes.position.count, col = new Float32Array(n * 3); _c.set(color);
    for (let i = 0; i < n; i++) {
      const k = ground ? .62 + .38 * Math.min(1, Math.max(0, g.attributes.position.getY(i)) / 1.6) : 1;
      col[i * 3] = _c.r * k; col[i * 3 + 1] = _c.g * k; col[i * 3 + 2] = _c.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (this.parts[mat] ||= []).push(g);
    return this;
  }
  box(mat, x, y, z, w, h, d, color, uv = 2.5, r) { return this.add(mat, boxGeo(w, h, d, uv), [x, y, z], color, r); }
  cyl(mat, x, y, z, r1, r2, h, color, rot, seg = 14) { return this.add(mat, new THREE.CylinderGeometry(r1, r2, h, seg), [x, y, z], color, rot || [0, 0, 0]); }
  build(shadow = true) {
    const grp = new THREE.Group();
    for (const k in this.parts) {
      const m = new THREE.Mesh(mergeGeometries(this.parts[k]), A.mat[k]);
      m.castShadow = shadow && k !== 'glow'; m.receiveShadow = k !== 'glow'; grp.add(m);
    }
    return grp;
  }
}
