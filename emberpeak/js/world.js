// The valley: terrain, sky, water, glowing forest, waterfalls, floating mountains and small wildlife.
import { TYPES, STORE } from './data.js';
import * as THREE from '../vendor/three.js';
import { time, sunDir } from './dragon.js';
import { Skin, part, sculpt, arc } from './sculpt.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const EDGE = 584, SIZE = EDGE * 2 + 272, SKY_EDGE = EDGE + 58, AREA = ((EDGE + 20) / 312) ** 2, LAKE = { x: -20, z: -150, r: 58 };
/** The dragons' home: level ground where nothing wild grows. */
export const BASE = { x: 0, z: 74, r: 44 };
const SEG = globalThis.matchMedia?.('(pointer:coarse)').matches ? 360 : 480, CELL = SIZE / SEG, FOG = new THREE.Color(0x6fa8b4), FOGD = .0027;

let seed = 1337; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const PERM = new Float32Array(4096).map(() => rnd());
const vh = (i, j) => PERM[((i * 73856093) ^ (j * 19349663)) & 4095];
function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), u = ss(0, 1, x - i), v = ss(0, 1, y - j); return lerp(lerp(vh(i, j), vh(i + 1, j), u), lerp(vh(i, j + 1), vh(i + 1, j + 1), u), v); }
const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 31; a *= .5; } return s; };

function shape(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  let h = (fbm(x * .011 + 40, z * .011 + 9) - .46) * 34 * ss(24, 130, r) + (fbm(x * .05, z * .05, 3) - .43) * 3 + 3;
  // wandering ponds where the ground dips; the hero lake with a cliff behind it
  const dx = x - LAKE.x, dz = z - LAKE.z, d = Math.hypot(dx, dz) + (noise(x * .04, z * .04) - .5) * 16;
  h = lerp(h, 1.6, 1 - ss(LAKE.r + 8, LAKE.r + 44, d)); h = lerp(h, -7, 1 - ss(LAKE.r - 18, LAKE.r + 2, d));
  const behind = ss(.05, .5, -dz / (Math.hypot(dx, dz) + 1e-3));
  h += behind * ss(LAKE.r + 1, LAKE.r + 11, d) * (1 - ss(150, 230, d)) * (33 + 13 * noise(x * .035, z * .035) + 9 * noise(x * .11, z * .11));
  h = lerp(h, 4, 1 - ss(BASE.r + 3, BASE.r + 30, Math.hypot(x - BASE.x, z - BASE.z)));
  const rim = ss(EDGE - 6, EDGE + 95, r + (noise(a * 5 + 20, 3) - .5) * 40);
  h += rim * (1 - .5 * ss(-120, -260, z)) * (58 + 95 * Math.pow(1 - Math.abs(noise(x * .013 + 5, z * .013) - .5) * 2, 2) + 16 * noise(x * .06, z * .06));
  return h;
}
const N = SEG + 1, H = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = shape(i * CELL - SIZE / 2, j * CELL - SIZE / 2);
/** Ground height, matching the drawn triangles. */
export function height(x, z) {
  const u = clamp((x + SIZE / 2) / CELL, 0, SEG - .001), v = clamp((z + SIZE / 2) / CELL, 0, SEG - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * N + i;
  return a + b < 1 ? H[o] + (H[o + 1] - H[o]) * a + (H[o + N] - H[o]) * b : H[o + N + 1] + (H[o + N] - H[o + N + 1]) * (1 - a) + (H[o + 1] - H[o + N + 1]) * (1 - b);
}
/** The trees, as the player wants them. size and dance follow what is asked for; leaves are two colours that mix from tree to tree, or a rainbow. */
export const trees = { size: 1, dance: 0, want: { size: 1, dance: 0 }, uTree: { value: new THREE.Vector4(1, 0, 0, 0) }, uLeafC: { value: new THREE.Color() }, uLeafD: { value: new THREE.Color() } };
export const steep = (x, z) => Math.hypot(height(x + 1.5, z) - height(x - 1.5, z), height(x, z + 1.5) - height(x, z - 1.5)) / 3;

// The railgun's pull. hole = target point and seconds since it opened (0 = calm); grow = 0..1 while the valley grows back.
export const hole = { value: new THREE.Vector4(0, 0, 0, 0) }, grow = { value: 1 }, dark = { value: 0 }, snowy = { value: 0 };   // dark = 0..1, how far night has fallen; snowy = 0..1, how much snow lies on the ground
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
/** How far along its fall into the hole something at (x, y, z) is, 0 to 1. */
export function pull(x, y, z) { const h = hole.value, q = clamp((h.w - Math.min(3.3, Math.hypot(x - h.x, y - h.y, z - h.z) / 95) - .4) / 1.7); return q * q * q; }
/** Move a point along that fall, spiralling round the hole. */
export function fall(x, y, z, e, out) { const h = hole.value, a = e * 4.5, dx = x - h.x, dz = z - h.z, c = Math.cos(a), s = Math.sin(a), k = 1 - e; return out.set(h.x + (dx * c - dz * s) * k, h.y + (y - h.y) * k, h.z + (dx * s + dz * c) * k); }
const VAC = `uniform vec4 uHole; uniform float uGrow; vec3 vac(vec3 w,vec3 o){ if(uHole.w<=0.&&uGrow>=1.) return w; float rn=fract(sin(dot(o.xz,vec2(1.29898,7.8233)))*4375.85); vec3 r=w-o;
 if(uHole.w<=0.) return o+r*smoothstep(rn*.55,rn*.55+.45,uGrow);
 vec3 d=o-uHole.xyz; float l=length(d); float t=uHole.w-min(l/95.,3.3)-rn*.8; float q=clamp((t+r.y*.012)/1.5,0.,1.); float e=q*q*q;
 r-=d/max(l,1.)*max(r.y,0.)*.3*smoothstep(0.,1.2,uHole.w); r.xz+=sin(uHole.w*31.+rn*40.+r.y)*.05*min(uHole.w,1.)*max(r.y,0.)*.25;
 float a=e*4.5,c=cos(a),s=sin(a); d.xz=mat2(c,s,-s,c)*d.xz; float b=q*q*3.*(rn+.3),cb=cos(b),sb=sin(b); r.xy=mat2(cb,sb,-sb,cb)*r.xy; return uHole.xyz+d*(1.-e)+r*(1.-e); }`;
const PROJ = `vec4 mvPosition=vec4(transformed,1.);
#ifdef USE_INSTANCING
 mvPosition=modelMatrix*(instanceMatrix*mvPosition); mvPosition.xyz=vac(mvPosition.xyz,instanceMatrix[3].xyz); mvPosition=viewMatrix*mvPosition;
#else
 mvPosition=modelViewMatrix*mvPosition;
#endif
 gl_Position=projectionMatrix*mvPosition;`;
const TREE = `uniform vec4 uTree; varying float vTree; vec3 treed(vec3 p,float ph){ float b=sin(uTime*4.4+ph)*uTree.y, y=max(p.y,0.); p.y*=1.+abs(b)*.07; p.x+=b*y*y*.006; p.z+=cos(uTime*2.2+ph)*uTree.y*y*y*.004; float a=b*y*.012, c=cos(a), s=sin(a); p.xz=mat2(c,s,-s,c)*p.xz; return p*uTree.x; }
`;
const pulled = s => { s.uniforms.uHole = hole; s.uniforms.uGrow = grow; s.vertexShader = VAC + '\n' + s.vertexShader.replace('#include <project_vertex>', PROJ); };
const trunks = new Map(), tk = (x, z) => Math.floor(x / 16) + ',' + Math.floor(z / 16);
/** Something solid to walk around. */
export function block(x, z, r) { const k = tk(x, z); (trunks.get(k) || trunks.set(k, []).get(k)).push([x, z, r]); }
/** Slide a walker of radius r out of tree trunks. */
export function pushOut(p, r) {
  if (hole.value.w > 0) return;                  // no trunks while the railgun has the valley
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const t of trunks.get(tk(p.x + i * 16, p.z + j * 16)) || []) {
    const dx = p.x - t[0], dz = p.z - t[1], d = Math.hypot(dx, dz), m = r + t[2] * (t[3] ? trees.size : 1); if (t[3] && trees.size < .15) continue; if (d < m && d > .001) { p.x = t[0] + dx / d * m; p.z = t[1] + dz / d * m; }
  }
}

// ---------- shared shader pieces ----------
const NOISE = `float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){return ns(p)*.5+ns(p*2.03+7.)*.25+ns(p*4.1+3.)*.125+ns(p*8.2)*.0625;}`;
// What the weather looks like right now; weather.js moves these. a, b and c are the sky at the horizon, in the dark of the clouds and in the light of them.
export const look = { uWx: { value: 0 }, uWa: { value: FOG.clone() }, uWb: { value: FOG.clone() }, uWc: { value: FOG.clone() }, uFogC: { value: FOG.clone() }, uFogK: { value: 1 }, uGust: { value: 0 }, uBow: { value: 0 }, uAur: { value: 0 }, uEcl: { value: 0 } };
const FOGF = `uniform vec3 uFogC; uniform float uFogK; vec3 fogIt(vec3 c,float d){float f=1.-exp(-d*d*${(FOGD * FOGD).toExponential(4)}*uFogK);return mix(c,uFogC,f);}`;
const SKY = `uniform vec3 uSun, uWa, uWb, uWc; uniform float uWx; vec3 skyCol(vec3 d){ float h=d.y; vec3 c=mix(vec3(${FOG.r.toFixed(4)},${FOG.g.toFixed(4)},${FOG.b.toFixed(4)}),vec3(.10,.31,.47),smoothstep(0.,.32,h)); c=mix(c,vec3(.03,.10,.25),smoothstep(.25,.95,h)); float s=max(dot(d,uSun),0.); c+=vec3(1.,.62,.32)*(pow(s,5.)*.42+pow(s,40.)*.5); return mix(c,mix(uWa,mix(uWb,uWc,.5),smoothstep(0.,.25,h)),uWx*.85); }`;

function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; }

export class World {
  constructor(scene, renderer, q) {
    this.scene = scene; this.q = q; this.far = []; this.trample = 2.4; this.reach = q.reach ?? 1; this.sun = new THREE.Vector3(.62, .5, -.42).normalize(); sunDir.value.copy(this.sun); this.uSun = sunDir;
    scene.fog = new THREE.FogExp2(FOG, FOGD);
    this.light = new THREE.DirectionalLight(0xffd9a8, 3.5); this.light.castShadow = true; const sh = this.light.shadow; sh.mapSize.set(q.shadow, q.shadow); Object.assign(sh.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 10, far: 260 }); sh.bias = -.0006; sh.normalBias = .06;
    scene.add(this.light, this.light.target, this.hemi = new THREE.HemisphereLight(0x9fd4ee, 0x35502e, 1.15));
    this.fill = new THREE.DirectionalLight(0x8fc8ff, .75); this.fill.position.set(-.5, .5, .8); scene.add(this.fill);     // bounce, so shaded sides keep their detail
    this.sky(renderer); this.ground(); this.water(); this.grass(); this.forest(); this.flora(); this.islands(); this.falls(); this.motes(); this.flyers(); this.herd();
    // These shaders are painted in display colours. With post-processing the frame is converted later, so undo that here.
    const unlit = []; scene.traverse(o => { const m = o.material; if (m?.isShaderMaterial && m.blending !== THREE.AdditiveBlending && m !== this.skyMat && !unlit.includes(m)) unlit.push(m); });
    if (q.bloom) scene.traverse(o => { const m = o.material; if (!m?.isShaderMaterial || m.blending === THREE.AdditiveBlending || m.userData.lin) return; m.userData.lin = true; m.fragmentShader = m.fragmentShader.replace(/}\s*$/, 'gl_FragColor.rgb=pow(max(gl_FragColor.rgb,0.),vec3(2.1))*.92; }'); m.needsUpdate = true; });
    for (const m of unlit) { m.uniforms.uDark = dark; m.fragmentShader = 'uniform float uDark;\n' + m.fragmentShader.replace(/}\s*$/, 'gl_FragColor.rgb*=mix(vec3(1.),vec3(.21,.32,.52),uDark); }'); m.needsUpdate = true; }   // these draw their own light, so night has to reach them by hand
  }

  sky(renderer) {
    const mat = this.skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: this.uSun, uTime: time, uDark: dark, ...look },
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `uniform float uTime, uDark, uBow, uAur, uEcl; varying vec3 vD; ${SKY} ${NOISE}
 vec2 hit(vec3 d,vec3 c,float r){ float b=dot(d,c); float k=b*b-dot(c,c)+r*r; return vec2(k,b-sqrt(max(k,0.))); }
 vec3 world(vec3 d,vec3 c,float r,vec3 a,vec3 b,vec3 bg,float sc){ vec2 h=hit(d,c,r); if(h.x<0.||h.y<0.) return bg; vec3 n=(d*h.y-c)/r; float l=max(dot(n,normalize(uSun+vec3(.5,.1,.9))),0.); float band=fb(vec2(n.y*sc+fb(n.xz*3.)*1.2,n.x*.8)*2.); vec3 s=mix(a,b,smoothstep(.25,.65,band)); float rim=pow(1.-max(dot(n,-d),0.),3.); s=s*l*1.0+rim*vec3(.35,.6,.75)*.35; return mix(bg,bg*.8+s*.85,smoothstep(0.,.02*r,sqrt(h.x))*.92); }
 void main(){ vec3 d=normalize(vD); vec3 c=skyCol(d);
  if(d.y>0.){ vec2 st=d.xz/(d.y+.25)*90.; float s=hs(floor(st)); c+=step(.9965,s)*smoothstep(.45,.0,length(fract(st)-.5))*smoothstep(.25,.7,d.y)*1.4; }
  vec3 P=vec3(-2.9,2.35,-5.2); vec3 nrm=normalize(vec3(.42,.86,.30)); float tr=dot(P,nrm)/dot(d,nrm); vec2 ph=hit(d,P,1.05); vec3 rp=d*tr-P; float rr=length(rp); float ring=smoothstep(1.35,1.45,rr)*smoothstep(2.35,2.2,rr)*(.45+.55*ns(vec2(rr*16.,1.)))*step(0.,tr); vec3 rc=vec3(.85,.72,.62)*ring*.34;
  bool front=tr<ph.y; if(!front||ph.x<0.) c+=rc; c=world(d,P,1.05,vec3(.75,.50,.38),vec3(.36,.52,.62),c,2.6); if(front&&ph.x>=0.) c+=rc;
  c=world(d,vec3(3.4,3.1,-5.),.26,vec3(.7,.75,.8),vec3(.45,.5,.6),c,5.); c=world(d,vec3(.8,4.4,-5.),.13,vec3(.8,.6,.5),vec3(.6,.4,.4),c,5.);
  vec3 aur=vec3(0.); if(d.y>.01){ vec2 u=d.xz/(d.y+.12); float n=fb(u*1.1+vec2(uTime*.004,0.)); float n2=fb(u*2.6-vec2(uTime*.006,3.)); float cl=smoothstep(.47,.8,n+n2*.32)*smoothstep(.02,.18,d.y); float li=pow(max(dot(d,uSun),0.),3.); vec2 su=normalize(uSun.xz)*.16; float thick=fb((u+su)*1.1+vec2(uTime*.004,0.))+fb((u+su)*2.6-vec2(uTime*.006,3.))*.32, edge=clamp((n+n2*.32-thick)*3.2+.45,0.,1.); vec3 cc=mix(vec3(.26,.33,.46),mix(vec3(.80,.84,.90),vec3(1.45,1.02,.70),li*.85+.12),edge); c=mix(c,cc,cl*.82);   // clouds: bright toward the sun, blue in their own shade
   vec2 az=normalize(d.xz+1e-5); vec2 sw=az*2.6+ns(az*3.+uTime*.05)*.9+d.y*.7; float band=smoothstep(.42,.85,ns(sw*1.7+vec2(uTime*.05,-uTime*.03)))*smoothstep(.22,.36,d.y)*smoothstep(.85,.4,d.y); float ray=.55+.45*ns(az*24.+uTime*.3); aur=mix(vec3(.10,.95,.62),vec3(.55,.25,1.),smoothstep(.3,.7,d.y))*band*ray; c+=aur*(1.-cl)*smoothstep(.55,-.2,dot(d,uSun))*(.42+uDark*3.); }   // northern lights, away from the sun
  if(uDark>0.){ vec3 g=c*vec3(.10,.15,.27); float up=smoothstep(.02,.3,d.y), cd=smoothstep(.5,.8,fb(d.xz/(max(d.y,0.)+.12)*1.1+vec2(uTime*.004,0.)));
   if(d.y>0.){ vec2 st=d.xz/(d.y+.25)*70.; float s=hs(floor(st)+9.); g+=step(.972,s)*smoothstep(.34,.0,length(fract(st)-.5))*up*(1.-cd)*(.6+.4*sin(uTime*1.3+s*900.))*vec3(.85,.93,1.)*1.1; }
   float m=acos(clamp(dot(d,uSun),-1.,1.)); vec3 sx=normalize(cross(uSun,vec3(0.,1.,0.))), sy=cross(sx,uSun); vec2 mp=vec2(dot(d,sx),dot(d,sy))/.085; float mare=fb(mp*1.7+4.); vec3 moon=mix(vec3(.62,.68,.78),vec3(1.05,1.08,1.1),smoothstep(.3,.6,mare)); g+=vec3(.25,.38,.62)*(exp(-m*9.)*.55+exp(-m*3.)*.14); g=mix(g,moon,smoothstep(.088,.083,m)); c=mix(c,g,uDark); }   // stars, and a full moon where the sun was
  if(uWx>0.){ vec2 u=d.xz/(max(d.y,0.)+.16); float n=fb(u*1.3+vec2(uTime*.02,0.)); vec3 g=mix(uWa,mix(uWb,uWc,smoothstep(.2,.75,n)),smoothstep(0.,.24,d.y)); c=mix(c,g*mix(vec3(1.),vec3(.2,.28,.45),uDark),uWx); }   // whatever the weather does to the sky
  c+=aur*uAur*1.5;
  if(uBow>0.){ vec3 o=normalize(vec3(-uSun.x,-.12,-uSun.z)); float an=degrees(acos(clamp(dot(d,o),-1.,1.))); for(int i=0;i<2;i++){ float t=i==0?(an-34.)/5.:(52.-an)/7.; if(t>0.&&t<1.) c+=clamp(vec3(1.5-abs(t*4.-3.4),1.5-abs(t*4.-2.),1.5-abs(t*4.-.7)),0.,1.)*smoothstep(0.,.2,t)*smoothstep(1.,.8,t)*(i==0?.75:.22)*uBow*smoothstep(-.02,.06,d.y); } if(an<34.) c+=.035*uBow; }   // a rainbow with a faint second one outside it
  if(uEcl>0.){ float m=acos(clamp(dot(d,uSun),-1.,1.)); vec3 sx=normalize(cross(uSun,vec3(0.,1.,0.))), sy=cross(sx,uSun); float an=atan(dot(d,sy),dot(d,sx)), rays=.6+.7*ns(vec2(an*3.2+9.,uTime*.12)); vec3 cor=vec3(1.,.93,.86)*(exp(-max(m-.09,0.)*22.)*1.3*rays+exp(-max(m-.09,0.)*5.)*.22); c=mix(c,mix(c+cor,vec3(.004,.003,.01),smoothstep(.092,.086,m)),uEcl); }   // the moon in front of the sun
  gl_FragColor=vec4(c,1.); }` });
    const m = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 20), mat); m.frustumCulled = false; m.renderOrder = -5; this.scene.add(m);
    // reflections for scales and eyes come from the same sky, with a forest-coloured floor
    const s = new THREE.Scene(), f = new THREE.Mesh(new THREE.CircleGeometry(400, 24), new THREE.MeshBasicMaterial({ color: 0x1c3020 })); f.rotation.x = -Math.PI / 2; f.position.y = -30;
    const sunBall = new THREE.Mesh(new THREE.SphereGeometry(26, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 9, 5) })); sunBall.position.copy(this.sun).multiplyScalar(300);
    s.add(m.clone(), f, sunBall); const pm = new THREE.PMREMGenerator(renderer); this.env = pm.fromScene(s, .02, 1, 1000).texture; this.scene.environment = this.env; this.scene.environmentIntensity = .55; pm.dispose();
  }

  ground() {
    const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, H[i]); g.computeVertexNormals();
    // height + grass density, read by the grass and the water shaders
    const d = new Uint16Array(N * N * 4), toH = THREE.DataUtils.toHalfFloat; const nn = g.attributes.normal;
    for (let i = 0; i < N * N; i++) { const x = p.getX(i), z = p.getZ(i), h = H[i]; const k = ss(.8, .92, nn.getY(i)) * ss(.5, 1.5, h) * (1 - ss(34, 52, h)) * ss(.24, .42, fbm(x * .03 + 9, z * .03, 2) + .12) * ss(BASE.r - 3, BASE.r, Math.hypot(x - BASE.x, z - BASE.z)); d.set([toH(h), toH(k), toH(nn.getY(i)), toH(1)], i * 4); }
    const t = this.hTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0 });
    m.onBeforeCompile = s => { s.uniforms.uTime = time; s.uniforms.uSnowy = snowy; s.uniforms.uH = { value: t };
      s.vertexShader = 'varying vec3 vW; varying vec3 vWN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=position; vWN=normal;');
      s.fragmentShader = `varying vec3 vW; varying vec3 vWN; uniform float uTime, uSnowy; uniform sampler2D uH; ${NOISE}\n float gn; float caus;\n` + s.fragmentShader.replace('#include <color_fragment>', `
 vec2 w=vW.xz; float n=fb(w*.045), f=fb(w*.7), ff=ns(w*3.1)*.6+ns(w*7.3)*.4; float sl=normalize(vWN).y; float grassy=texture2D(uH,w/${SIZE.toFixed(1)}+.5).g;
 vec3 moss=mix(vec3(.045,.125,.045),vec3(.12,.21,.055),smoothstep(.25,.65,n)); moss=mix(moss,vec3(.04,.17,.12),smoothstep(.5,.75,fb(w*.021+20.))); moss*=.62+f*.8;
 vec3 soil=vec3(.16,.115,.07)*(.6+f*.9); vec3 sand=vec3(.36,.30,.2)*(.75+ff*.4);
 float str=fb(vec2(w.x*.13+w.y*.09,vW.y*.55)); vec3 rock=mix(vec3(.14,.14,.135),vec3(.34,.30,.26),str*1.3)*(.55+.75*fb(vec2(w.x+w.y,vW.y*2.2)*.5)); float rk=1.-smoothstep(.70,.86,sl+(f-.45)*.16), rg=0.; if(rk>.01){ vec2 a=vec2(w.x*.8+w.y*.6,vW.y), b=a+vec2(fb(a*.35),fb(a*.3+9.))*3.; float cr=1.-abs(ns(b*vec2(.42,.6))-.5)*2., c2=1.-abs(ns(b*vec2(1.5,2.1)+5.)-.5)*2., led=abs(fract(vW.y*.21+fb(a*.12)*1.6)-.5)*2.; float crack=smoothstep(.93,1.,cr)+smoothstep(.94,1.,c2)*.45; rock*=1.12-crack*.62; rock*=.74+.5*smoothstep(.0,.75,led); rock=mix(rock,rock*vec3(1.22,1.02,.80),smoothstep(.4,.7,ns(a*.09+3.))); rg=(ns(b*1.1)*.9+ns(b*3.7)*.45-crack*1.1+smoothstep(0.,.35,led)*.9)*rk; }   // ledges, cracks and warm bands in the cliffs
 rock=mix(rock,vec3(.08,.17,.07),smoothstep(.45,.7,fb(vec2(w.x-w.y,vW.y)*.22))*.65);
 vec3 c=mix(soil,moss,smoothstep(.0,.5,grassy+f*.3)); c=mix(rock,c,smoothstep(.70,.86,sl+(f-.45)*.16)); c=mix(sand,c,smoothstep(.35,1.7,vW.y+(f-.45)*1.2)); 
 float wet=1.-smoothstep(.0,.7,vW.y); c*=1.-wet*.45; caus=0.; if(vW.y<0.){ vec2 q=w*.55; float a=ns(q+uTime*.5),b=ns(q*1.3-uTime*.4); caus=pow(1.-abs(a-b),9.)*smoothstep(-7.,-.3,vW.y); c=mix(c,vec3(.02,.09,.1),smoothstep(0.,-6.,vW.y)*.85); }
 c*=.8+ff*.4; c*=1.-.2*smoothstep(.15,.8,grassy)*step(0.,vW.y); gn=f*.6+ff*.25+rg; if(uSnowy>0.) c=mix(c,vec3(.50,.57,.65)*(.86+f*.28),smoothstep(1.15-uSnowy*1.05,1.45-uSnowy*1.05,f*.55+.45)*smoothstep(.62,.84,sl+(f-.45)*.2)*smoothstep(.5,1.3,vW.y)*.94); diffuseColor.rgb=c;`)
        .replace('#include <normal_fragment_maps>', `{ vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition); float k=.55/(1.+length(vViewPosition)*.05); float hx=dFdx(gn)*k,hy=dFdy(gn)*k; vec3 a=cross(dy,normal),b=cross(normal,dx); float det=dot(dx,a); normal=normalize(abs(det)*normal-sign(det)*(hx*a+hy*b)); }`)
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=vec3(.12,.5,.45)*caus*.35; { float v=1.-abs(ns(vW.xz*.16+3.)-.5)*46.; float e=smoothstep(.0,1.,v)*smoothstep(.5,.8,ns(vW.xz*.03+7.))*smoothstep(.35,.8,ns(vW.xz*2.2))*step(.6,vW.y)*smoothstep(.8,.95,normalize(vWN).y); totalEmissiveRadiance+=vec3(.05,.55,.42)*e*(.35+.2*sin(uTime*1.3+vW.x*.3)); }`); };
    // beyond the mountains, a sea of mist hides where the land stops
    const mist = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: time, ...look }, vertexShader: 'varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }', fragmentShader: `varying vec3 vW; uniform float uTime; uniform vec3 uFogC; ${NOISE} void main(){ float r=length(vW.xz); float n=fb(vW.xz*.012+uTime*.01); gl_FragColor=vec4(uFogC*(.92+n*.3*smoothstep(900.,400.,r)),smoothstep(365.,412.,r+n*20.)); }` });
    for (const y of [34, 52]) { const d = new THREE.Mesh(new THREE.RingGeometry(350, 1350, 72, 1).rotateX(-Math.PI / 2), mist); d.position.y = y; d.renderOrder = 1; this.scene.add(d); }
    const mesh = this.mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this.scene.add(mesh);
  }

  water() {
    const m = this.waterMat = new THREE.ShaderMaterial({ transparent: true, uniforms: { uTime: time, ...look, uSun: this.uSun, uH: { value: this.hTex }, uRip: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) } },
      vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uTime; uniform sampler2D uH; uniform vec4 uRip[4]; varying vec3 vW; ${SKY} ${NOISE} ${FOGF}
 float wv(vec2 p){ return ns(p*.35+uTime*vec2(.35,.2))*.55+ns(p*.9-uTime*vec2(.3,.5))*.28+ns(p*2.3+uTime*vec2(.6,-.4))*.12; }
 void main(){ vec2 p=vW.xz; float g=texture2D(uH,p/${SIZE.toFixed(1)}+.5).r; float dep=-g; if(dep<-.6) discard; float dist=length(cameraPosition-vW); float e=.12+dist*.004;
  float h=wv(p); vec3 n=normalize(vec3(-(wv(p+vec2(e,0.))-h)/e,4.6+dist*.03,-(wv(p+vec2(0.,e))-h)/e)); vec3 v=normalize(cameraPosition-vW); float fr=.04+.96*pow(1.-max(dot(n,v),0.),4.5); vec3 r=reflect(-v,n); r.y=abs(r.y);
  vec3 deep=vec3(.008,.11,.15), sh=vec3(.06,.44,.42); vec3 c=mix(sh,deep,smoothstep(0.,4.5,dep)); c+=vec3(.05,.5,.45)*smoothstep(.62,.8,ns(p*.25+uTime*.1))*smoothstep(1.,5.,dep)*.14;
  vec3 rc=skyCol(r)*.95; { vec3 q=vW; float t=1.5, hit=0.; for(int i=0;i<${this.q.bloom ? 22 : 12};i++){ q=vW+r*t; vec4 g2=texture2D(uH,q.xz/${SIZE.toFixed(1)}+.5); if(q.y<g2.r){ float b=t/1.6; for(int k=0;k<4;k++){ float m=(b+t)*.5; vec3 o=vW+r*m; if(o.y<texture2D(uH,o.xz/${SIZE.toFixed(1)}+.5).r) t=m; else b=m; } q=vW+r*t; hit=1.; break; } t*=${this.q.bloom ? '1.26' : '1.5'}; if(q.y>95.) break; }
   if(hit>.5){ vec4 g2=texture2D(uH,q.xz/${SIZE.toFixed(1)}+.5); vec3 lnd=mix(mix(vec3(.60,.53,.42),vec3(.44,.50,.50),smoothstep(-14.,14.,q.x+20.))*(.45+1.*fb(vec2((q.x+q.z)*.08,q.y*.9))),vec3(.22,.42,.17)*(.7+.6*ns(q.xz*.5)),smoothstep(.68,.88,g2.b)); rc=mix(fogIt(lnd,dist+t),vec3(.14,.46,.54),.22); } }   // the hills and cliffs, mirrored
  c=mix(c,rc,clamp(fr*1.1+.04,0.,.86)); c+=vec3(1.,.8,.55)*pow(max(dot(r,uSun),0.),180.)*2.2; c+=vec3(1.,.9,.7)*step(.975,hs(floor(p*3.)+floor(uTime*2.)))*smoothstep(.22,.05,length(fract(p*3.)-.5))*pow(max(dot(r,uSun),0.),14.)*1.5;
  float edge=dep+(ns(p*1.7+uTime*.4)-.5)*.35; float foam=smoothstep(.42,.05,edge)*.7*(.4+.6*ns(p*4.-uTime)); 
  for(int i=0;i<4;i++){ vec4 q=uRip[i]; float d=length(p-q.xy); foam+=q.z*smoothstep(.5,0.,abs(d-fract(uTime*.7)*q.w))*(1.-fract(uTime*.7))*.4; }
  c=mix(c,vec3(.75,.92,.92),clamp(foam,0.,1.)); float a=clamp(smoothstep(-.25,1.3,dep)*.55+fr*.5+foam,0.,.97); gl_FragColor=vec4(fogIt(c,dist),a); }` });
    const w = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), m); w.rotation.x = -Math.PI / 2; w.renderOrder = 1; this.scene.add(w); this.lake = w;
  }

  // A carpet of grass that follows the camera; each tuft reads its height from the terrain texture.
  grass() {
    const g = new THREE.InstancedBufferGeometry(), v = [], ix = [], R = this.q.grassR;
    for (let b = 0; b < 8; b++) { const a = b * 2.4 + rnd(), r = .06 + rnd() * .52, x = Math.cos(a) * r, z = Math.sin(a) * r, w = .036 + rnd() * .022, f = a + rnd(), h = .42 + rnd() * .62, o = v.length / 3; for (let k = 0; k < 3; k++) { const t = k / 2, l = t * t * .3; v.push(x + Math.cos(f) * w * (1 - t) - Math.sin(f) * l, t * h, z + Math.sin(f) * w * (1 - t) + Math.cos(f) * l, x - Math.cos(f) * w * (1 - t) - Math.sin(f) * l, t * h, z - Math.sin(f) * w * (1 - t) + Math.cos(f) * l); } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); const n = this.q.grass, off = new Float32Array(n * 4); for (let i = 0; i < n; i++) off.set([rnd() * R * 2, rnd() * R * 2, rnd() * 6.28, rnd()], i * 4);
    g.setAttribute('aO', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = n;
    const m = this.grassMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, lights: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), uTime: time, uC: { value: new THREE.Vector3() }, uP: { value: new THREE.Vector4(0, 0, 0, 1) }, uH: { value: this.hTex }, uSun: this.uSun, uHole: hole, uGrow: grow, uSnowy: snowy, ...look },
      vertexShader: `#include <common>
#include <shadowmap_pars_vertex>
${VAC} attribute vec4 aO; uniform float uTime, uGust; uniform vec3 uC; uniform vec4 uP; uniform sampler2D uH; varying float vT,vR,vD,vS; varying vec3 vP; ${NOISE}
 void main(){ float R=${R.toFixed(1)}; vec2 b=mod(aO.xy-uC.xz,2.*R)-R+uC.xz; vec4 h=texture2D(uH,b/${SIZE.toFixed(1)}+.5); float d=length(b-uC.xz); float s=h.g*(1.-smoothstep(R*.62,R,d))*(.55+aO.w*.75); s*=step(.12,h.g)*.82; 
  float c=cos(aO.z),q=sin(aO.z); vec3 p=position; p.xz=mat2(c,-q,q,c)*p.xz; p*=vec3(s*(1.25+d*.012),s*(.5+.85*ns(b*.2)),s*(1.25+d*.012)); vT=position.y; float wind=ns(b*.09+uTime*vec2(.7,.4))-.4; p.xz+=vec2(.55,.35)*(wind*(1.+uGust)+uGust*.45)*vT*vT*s; vec2 away=b-uP.xz; float dd=length(away); p.xz+=away/(dd+.1)*smoothstep(uP.w,0.,dd)*vT*.8; p.y*=1.-.65*smoothstep(uP.w,0.,dd);
  vec4 w=vec4(b.x+p.x,h.r+p.y-.04,b.y+p.z,1.); w.xyz=vac(w.xyz,vec3(b.x,h.r,b.y)); vR=aO.w; vS=ns(b*.05+4.); vec4 mv=viewMatrix*w; vD=length(mv.xyz); vP=w.xyz; gl_Position=projectionMatrix*mv; vec3 transformedNormal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec4 worldPosition=w;
#include <shadowmap_vertex>
 }`,
      fragmentShader: `#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
 varying float vT,vR,vD,vS; varying vec3 vP; uniform float uTime, uSnowy; uniform vec3 uSun; ${FOGF} void main(){ float k=clamp(vT,0.,1.); vec3 a=mix(vec3(.05,.125,.045),vec3(.075,.155,.05),vR), b=mix(vec3(.29,.41,.11),vec3(.13,.37,.16),smoothstep(.3,.7,vS)); b=mix(b,vec3(.44,.40,.17),smoothstep(.62,.95,fract(vR*7.3))*smoothstep(.45,.75,1.-vS)*.75); vec3 c=mix(a,b,k*k*.55+k*.45)*(.72+vR*.55); c=mix(c,vec3(.50,.57,.65)*(.75+vR*.3),uSnowy*smoothstep(.05,.75,k+vR*.35)*.88);
  float lit=getShadowMask(); vec3 e=normalize(vP-cameraPosition); c*=mix(vec3(.64,.75,.84),vec3(1.2,1.12,.95),lit); c+=vec3(.42,.46,.10)*pow(max(dot(e,uSun),0.),3.)*k*k*lit*.55; if(vR>.93) c+=vec3(.1,.9,.7)*smoothstep(.6,1.,vT)*(.6+.4*sin(uTime*2.+vR*400.)); gl_FragColor=vec4(fogIt(c*1.55,vD),1.); }` });
    const mesh = this.grassMesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; this.scene.add(mesh);
  }

  /** Instances of one geometry, split into map tiles so tiles out of view cost nothing. */
  scatter(geo, mat, list, { shadow = false, tile = 210, far = 0, tree = false } = {}) {
    const cells = new Map(); for (const it of list) { const k = Math.floor(it.x / tile) + ',' + Math.floor(it.z / tile); (cells.get(k) || cells.set(k, []).get(k)).push(it); }
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (const L of cells.values()) { const m = new THREE.InstancedMesh(geo, mat, L.length); L.forEach((t, i) => { o.position.set(t.x, t.y, t.z); o.rotation.set(t.rx || 0, t.r ?? 0, t.rz || 0); o.scale.set(t.s, t.sy ?? t.s, t.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (t.c !== undefined) m.setColorAt(i, c.set(t.c)); }); m.castShadow = shadow; m.receiveShadow = shadow; if (shadow && tree) m.customDepthMaterial = this.treeDepth ??= (() => { const q = new THREE.MeshDepthMaterial(); q.onBeforeCompile = s => { pulled(s); s.uniforms.uTime = time; s.uniforms.uTree = trees.uTree; s.vertexShader = 'uniform float uTime;\n' + TREE + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTree=0.;\n#ifdef USE_INSTANCING\n vTree=instanceMatrix[3].x*.31+instanceMatrix[3].z*.23;\n#endif\n transformed=treed(transformed,vTree);'); }; q.customProgramCacheKey = () => 'treedepth'; return q; })(); else if (shadow) m.customDepthMaterial = this.depthMat ??= (() => { const q = new THREE.MeshDepthMaterial(); q.onBeforeCompile = pulled; q.customProgramCacheKey = () => 'pulled'; return q; })(); m.computeBoundingSphere(); if (tree) (this.woods ??= []).push([m, m.boundingSphere.radius]); this.scene.add(m); if (far) this.far.push([m, far]); }
  }
  spots(n, test, tries = n * 14) { const a = []; while (a.length < n && tries-- > 0) { const r = Math.sqrt(rnd()) * (EDGE + 20), t = rnd() * 6.283, x = Math.cos(t) * r, z = Math.sin(t) * r, y = height(x, z); if (Math.hypot(x - BASE.x, z - BASE.z) > BASE.r + 3 && (STORE || Math.hypot(x - BASE.x, z - BASE.z - 60) > 24) && test(x, y, z, r)) a.push({ x, y, z, r: rnd() * 6.28, s: 1 }); } return a; }

  /** Plant material: vertex colour, soft sway, and glow stored in vertex-colour alpha (as attribute aG). */
  plantMat({ sway = .02, map = null, back = .5, rough = .8, grain = '', tree = 0 } = {}) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, side: THREE.DoubleSide, map, alphaTest: map ? .42 : 0, alphaToCoverage: !!map });
    m.onBeforeCompile = s => { pulled(s); s.uniforms.uTime = time; s.uniforms.uSnowy = snowy; s.uniforms.uSun = this.uSun; if (tree) { s.uniforms.uTree = trees.uTree; s.uniforms.uLeafC = trees.uLeafC; s.uniforms.uLeafD = trees.uLeafD; }
      s.vertexShader = 'attribute float aG; varying float vG; varying vec3 vRest; uniform float uTime;\n' + (tree ? TREE : '') + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vG=aG; vRest=position; float ph=0.;\n#ifdef USE_INSTANCING\n ph=instanceMatrix[3].x*.31+instanceMatrix[3].z*.23;\n#endif\n transformed.x+=sin(uTime*1.1+ph+position.y*.35)*position.y*${sway.toFixed(4)}; transformed.z+=cos(uTime*.9+ph*1.3+position.x*.4)*position.y*${(sway * .7).toFixed(4)};${tree ? ' vTree=ph; transformed=treed(transformed,ph);' : ''}`);
      s.fragmentShader = (tree === 2 ? 'varying float vTree; uniform vec4 uTree; uniform vec3 uLeafC, uLeafD;\n' : '') + 'varying float vG; varying vec3 vRest; uniform float uTime, uSnowy; uniform vec3 uSun;' + NOISE + '\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${grain ? 'float gr=' + grain + '; diffuseColor.rgb*=.45+1.1*gr;' : ''}${tree === 2 ? ' if(uTree.z>0.){ float th=fract(vTree*.731), lu=dot(diffuseColor.rgb,vec3(.3,.55,.15))*4.2; vec3 lc=uTree.w>.5?clamp(abs(fract(th+uTime*.03+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.)*.85+.06:mix(uLeafC,uLeafD,th); diffuseColor.rgb=mix(diffuseColor.rgb,lc*lu,uTree.z); }' : ''}`).replace('#include <emissivemap_fragment>', `if(uSnowy>0.) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.57,.65),uSnowy*smoothstep(.25,.75,dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz)+(ns(vRest.xz*2.3+vRest.y)-.5)*.5)*(1.-min(vG,1.))*.85); vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.95,.55)*max(-dot(normal,sv),0.)*${back.toFixed(2)}*(1.-min(vG,1.)); totalEmissiveRadiance+=diffuseColor.rgb*vG*(.75+.25*sin(uTime*1.5+vRest.y*2.+vRest.x*3.));`); };
    m.customProgramCacheKey = () => 'plant' + tree + sway + back + !!map + grain; return m;
  }

  forest() {
    const bark = [], roots = 6, trunk = (seedv) => {      // twisted trunk with buttress roots and spreading boughs
      seed = seedv; const b = new Build(), h = 20 + rnd() * 6, tw = rnd() * 3; const base = b.n; const SI = 18, RI = 14;
      for (let i = 0; i <= RI; i++) { const f = i / RI, y = f * f * h - .8, r = 1.05 * (1 - f * .55) + 2.0 * Math.exp(-(y + .8) * .62); for (let j = 0; j <= SI; j++) { const a = j / SI * 6.283 + f * 1.1 + tw, lobe = 1 + (.42 * Math.exp(-y * .2) + .1) * Math.sin(a * roots - f * 5) ; const x = Math.cos(a) * r * lobe + Math.sin(f * 4 + tw) * f * 1.2, z = Math.sin(a) * r * lobe + Math.cos(f * 3 + tw) * f; const sh = .55 + .45 * (lobe - .6); b.v(x, y, z, .17 * sh, .125 * sh + .05 * (1 - f), .085 * sh, lobe < .82 && y < 9 ? .0 : 0); } } b.grid(base, RI, SI);
      const tops = []; for (let k = 0; k < 7; k++) { const a = k * .9 + rnd() * .5, f = .62 + k / 7 * .38, y = f * f * h - .8, l = 6 + rnd() * 5, P = arc([Math.sin(f * 4 + tw) * f * 1.2, y, Math.cos(f * 3 + tw) * f], [Math.cos(a), .35 + rnd() * .3, Math.sin(a)], l, [0, .5, 0], 6); b.tube(P, u => .42 * (1 - u * .8), 6, [.15, .115, .08], 0); tops.push(P[5]); }
      tops.push([Math.sin(4 + tw) * 1.2, h + 1.5, Math.cos(3 + tw)]); return { geo: b.geo(), tops, h };
    };
    const leaf = canvasTex(1024, 1024, (g, w) => { g.scale(4, 4); seed = 9; for (let i = 0; i < 95; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 96, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, l = 13 + rnd() * 13; g.save(); g.translate(x, y); g.rotate(a + rnd() - .5); const q = 150 + rnd() * 105; g.fillStyle = `rgb(${q},${q},${q})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * .62, l, 0); g.quadraticCurveTo(0, l * .62, -l, 0); g.fill(); g.strokeStyle = 'rgba(40,40,40,.4)'; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); } });
    const crown = (tops, sd, pal) => { seed = sd; const b = new Build(true); for (const t of tops) { const R = 3.4 + rnd() * 1.8; for (let i = 0; i < this.q.leaves; i++) { const u = rnd() * 2 - 1, a = rnd() * 6.28, s = Math.sqrt(1 - u * u), d = R * (.65 + rnd() * .4), n = new THREE.Vector3(Math.cos(a) * s, u * .55 + .15, Math.sin(a) * s), c = [t[0] + n.x * d * 1.25, t[1] + n.y * d * .85, t[2] + n.z * d * 1.25], L = .45 + .65 * clamp(n.y * .8 + .4); b.card(c, n, 1.5 + rnd() * .9, rnd() * 6.28, pal.map(v => v * L * (.8 + rnd() * .4)), rnd() < .05 ? .9 : 0); } } return b.geo(); };
    const vines = (tops, sd) => { seed = sd; const b = new Build(); for (const t of tops) for (let i = 0; i < 4; i++) { const a = rnd() * 6.28, r = 1 + rnd() * 3.6, x = t[0] + Math.cos(a) * r, z = t[2] + Math.sin(a) * r, l = 3 + rnd() * 7, k = rnd() < .6 ? [.03, .55, .45] : [.36, .12, .7], y0 = t[1] - .5; const s0 = b.n; for (let j = 0; j <= 8; j++) { const y = y0 - j / 8 * l, w = .012 + (j % 2) * .05, g = .1 + (j % 2) * 1.0; b.v(x - w, y, z, ...k, g); b.v(x + w, y, z, ...k, g); b.v(x, y, z - w, ...k, g); b.v(x, y, z + w, ...k, g); if (j) for (const o of [0, 2]) { const q = s0 + j * 4 + o; b.i.push(q - 4, q - 3, q, q - 3, q + 1, q); } } } return b.geo(); };
    const mb = this.plantMat({ sway: 0, back: 0, rough: .92, grain: 'fb(vec2(atan(vRest.z,vRest.x)*7.+vRest.y*.5,vRest.y*.55))*.75+ns(vec2(atan(vRest.z,vRest.x)*22.,vRest.y*1.6))*.35', tree: 1 }), ml = this.plantMat({ sway: .0016, map: leaf, back: .9, tree: 2 }), mv = this.plantMat({ sway: .0025, back: 0, tree: 1 });
    const pals = [[.16, .38, .12], [.09, .34, .22], [.26, .36, .10]];
    seed = 4242; const all = this.spots(Math.round(this.q.trees * AREA), (x, y, z, r) => { if (y < 1.6 || y > 62 || r < 46 || steep(x, z) > .75) return false; const dl = Math.hypot(x - LAKE.x, z - LAKE.z); if (dl < LAKE.r + 14 || (Math.abs(x + 8) < 34 && z < 0 && z > LAKE.z)) return false; if (fbm(x * .018 + 60, z * .018, 2) < .34) return false; const k = tk(x, z); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const t of trunks.get(tk(x + i * 16, z + j * 16)) || []) if (Math.hypot(t[0] - x, t[1] - z) < 11) return false; (trunks.get(k) || trunks.set(k, []).get(k)).push([x, z, 1.9]); return true; });
    all.forEach(t => { t.s = .8 + rnd() * .75; }); for (const L of trunks.values()) for (const t of L) { const m = all.find(q => q.x === t[0]); t[2] = 1.7 * m.s; t[3] = true; }
    for (let k = 0; k < 3; k++) { const t = trunk(101 + k * 57), L = all.filter((_, i) => i % 3 === k); this.scatter(t.geo, mb, L, { shadow: true, far: 540, tile: 160, tree: true }); this.scatter(crown(t.tops, 55 + k, pals[k]), ml, L, { shadow: true, far: 540, tile: 160, tree: true }); this.scatter(vines(t.tops, 77 + k), mv, L, { far: 330, tile: 140, tree: true }); this.treeKit ??= []; this.treeKit.push([t, crown(t.tops.slice(0, 5), 5 + k, pals[k]), mb, ml]); }
  }

  flora() {
    const q = this.q.flora, dry = lo => (x, y, z) => y > lo && y < 50 && steep(x, z) < .6, near = (x, y, z) => y > .25 && y < 3.2 && steep(x, z) < .6, m = this.plantMat({ sway: .03, back: .6, rough: .58, grain: '.22+.42*fb(vRest.xz*7.+vRest.y*4.)+.22*ns(vec2(atan(vRest.z,vRest.x)*26.,vRest.y*3.))' });
    const add = (n, test, make, size, tint) => { const b = new Build(); make(b); const L = this.spots(Math.round(n * q * AREA), test); L.forEach(t => { t.s = size[0] + rnd() * (size[1] - size[0]); if (tint) t.c = tint[Math.floor(rnd() * tint.length)]; }); this.scatter(b.geo(), m, L, { far: 185, tile: 105, shadow: !!this.q.bloom }); };
    const wild = lo => { const d = dry(lo); return (x, y, z, r) => d(x, y, z) && fbm(x * .04 + 3, z * .04 + 8, 2) > (r < 40 ? .46 : .36); };
    seed = 808;
    add(900, wild(1.2), b => { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + rnd() * .3, l = 1.5 + rnd() * .6; b.blade(arc([0, 0, 0], [Math.cos(a) * .7, 1, Math.sin(a) * .7], l, [0, -1.5, 0], 9), .3, [.02, .10, .04], [.09, .32, .11], .0, .06, 9); } }, [.8, 1.9]);                                   // fringe ferns
    add(420, wild(1.2), b => { for (const [x, z, h, r] of [[0, 0, 1.5, .62], [.55, .3, .9, .4], [-.35, .5, .62, .3]]) { b.tube(arc([x, -.1, z], [.12, 1, .05], h, [0, .2, 0], 5), u => .09 * r * 1.9 * (1 - u * .35), 7, [.55, .75, .7], .15); b.cap(x + .12 * h, h - .05, z + .05 * h, r); } }, [.7, 2.3], [0xffffff, 0x9fffe0, 0xd0b0ff, 0x90d8ff]);           // lantern caps
    add(520, wild(1.2), b => { for (let i = 0; i < 5; i++) { const a = i * 1.3, h = 1.1 + (i % 3) * .45, P = arc([Math.cos(a) * .1, 0, Math.sin(a) * .1], [Math.cos(a) * .35, 1, Math.sin(a) * .35], h, [Math.cos(a) * .6, -.5, Math.sin(a) * .6], 7); b.tube(P, u => .028 * (1 - u * .5), 4, [.06, .25, .12], 0); b.bell(P[6], .2); } }, [.8, 1.8], [0xffffff, 0xffb0e8, 0x90f0ff, 0xc0a0ff]);        // bell lilies
    add(240, wild(1.4), b => b.spiral(), [.8, 2.2], [0xffffff, 0xff9ad8, 0xffc890]);                                  // helix fans
    add(420, near, b => { for (let i = 0; i < 11; i++) { const a = rnd() * 6.28, r = rnd() * .5, h = 1.3 + rnd(), P = arc([Math.cos(a) * r, -.4, Math.sin(a) * r], [Math.cos(a) * .15, 1, Math.sin(a) * .15], h, [.1, 0, .1], 5); b.tube(P, u => .025 * (1 - u * .3), 4, [.08, .3, .14], 0); b.tube([P[3], P[4]], () => .032, 5, [.08, .75, .55], .9); } }, [.8, 1.5]);        // glow reeds
    const rock = new Build(); { const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, seen = new Map(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .72 + .5 * noise(x * 1.7 + 9, z * 1.7 + y * 2.1 + 9), mo = y > .35 ? 1 : 0, s = .7 + .5 * noise(x * 4 + 50, y * 4 + z * 3 + 50); rock.v(x * k * 1.2, y * k * .8, z * k, lerp(.19, .06, mo) * s, lerp(.18, .17, mo) * s, lerp(.165, .06, mo) * s, 0); const key = [x, y, z].map(v => Math.round(v * 500)).join(); if (!seen.has(key)) seen.set(key, i); rock.i.push(seen.get(key)); } }
    const R = this.spots(Math.round(260 * AREA), (x, y, z, r) => r > 16 && y > -2.5); R.forEach(t => { t.s = .35 + rnd() ** 3 * 3.2; t.y -= t.s * .15; if (t.s > 1.4) { const k = tk(t.x, t.z); (trunks.get(k) || trunks.set(k, []).get(k)).push([t.x, t.z, t.s * .85]); } }); this.scatter(rock.geo(), this.plantMat({ sway: 0, back: 0, rough: .95, grain: 'fb(vRest.xz*3.+vRest.y*2.)' }), R, { shadow: true, far: 420 });
  }

  islands() {
    this.isles = []; const mk = sd => { seed = sd; const b = new Build(), RI = 40, SI = 88, spike = 1.7 + rnd() * 1.1, o = rnd() * 50, base = b.n;
      for (let i = 0; i <= RI; i++) for (let j = 0; j <= SI; j++) { const f = i / RI, a = (j % SI) / SI * 6.283, cx = Math.cos(a), cz = Math.sin(a), lobe = .72 + .55 * noise(cx * 1.5 + o + 5, cz * 1.5 + o + 5); let r, y;
        if (f < .3) { const u = f / .3; r = u; y = .10 * (1 - u * u) + .12 * noise(cx * u * 3 + o, cz * u * 3 + o) * (1 - u); } else { const u = (f - .3) / .7; r = Math.pow(1 - Math.pow(u, 1.55), .85) * (1.02 - .13 * Math.sin(u * 9 + o)); y = -u * spike * (.75 + .5 * noise(cx * 2 + o + 9, cz * 2 + o)); r *= 1 + (.62 * noise(cx * 3.2 + o + 20, y * 1.4 + cz * 3.2 + 40) - .36) * Math.min(1, u * 6) + .1 * (noise(cx * 9 + 70, y * 5 + cz * 9 + 70) - .5); }
        const x = cx * r * lobe, z = cz * r * lobe, up = f < .33, s = .6 + .8 * noise(x * 6 + 60, y * 9 + z * 6 + 60), mo = !up && noise(x * 5 + 80, z * 5 + 80 + y * 2) > .56; const c = up ? [.10 * s, .27 * s, .085 * s] : mo ? [.07 * s, .19 * s, .07 * s] : [.27 * s, .235 * s, .205 * s]; b.v(x, y, z, ...c, 0); }
      b.grid(base, RI, SI, true); for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = .62 + rnd() * .25, l = .25 + rnd() * .6; b.tube([[Math.cos(a) * r, -.06, Math.sin(a) * r], [Math.cos(a) * r * 1.02, -.06 - l * .5, Math.sin(a) * r * 1.02], [Math.cos(a) * r, -.06 - l, Math.sin(a) * r]], u => .012 * (1 - u * .6), 4, [.10, .32, .16], .25); } return b.geo(); };
    const geos = [31, 77, 123, 211].map(mk), mat = this.plantMat({ sway: 0, back: 0, rough: .95, grain: 'fb(vec2(vRest.x+vRest.z,vRest.y*2.2)*7.)*.7+fb(vec2(vRest.x-vRest.z,vRest.y*.5)*16.)*.45' });
    // composed for the opening view over the lake, then spread around the valley
    const at = [[-78, 74, -262, 30], [34, 96, -305, 42], [-150, 112, -330, 50], [96, 62, -218, 17], [-12, 128, -400, 58], [150, 104, -290, 34], [-215, 70, -190, 26], [-34, 60, -214, 9], [62, 118, -240, 14], [230, 86, -80, 34], [-245, 96, 40, 38], [180, 74, 150, 24], [60, 98, 250, 44], [-120, 84, 220, 30], [-190, 120, -60, 20], [260, 128, 90, 26], [-40, 72, 160, 15],
      [390, 92, -210, 46], [470, 120, 60, 38], [360, 78, 250, 30], [420, 132, 380, 54], [150, 88, 430, 36], [-40, 116, 520, 48], [-250, 82, 400, 32], [-430, 110, 300, 50], [-380, 74, 130, 26], [-520, 126, 20, 44], [-400, 90, -170, 34], [-470, 118, -330, 52], [310, 100, -420, 40], [540, 96, -120, 28]];
    at.forEach(([x, y0, z, s0], i) => { const s = s0 * .62, y = y0 + 22 + s * .5, g = new THREE.Group(), r = i * 1.7; g.position.set(x, y, z); const m = new THREE.Mesh(geos[i % 4], mat); m.scale.set(s, s * (.85 + (i % 3) * .25), s); m.rotation.y = r; g.add(m); g.userData = { x, y, z, p: i * 1.3, s, mesh: m };
      seed = 900 + i; for (let k = 0; k < Math.min(7, 2 + s / 7); k++) { const [t, c, mb, ml] = this.treeKit[k % 3], a = rnd() * 6.28, d = rnd() * s * .45, sc = .34 + rnd() * .3; for (const [gg, mm] of [[t.geo, mb], [c, ml]]) { const q = new THREE.Mesh(gg, mm); q.position.set(Math.cos(a) * d, s * .08, Math.sin(a) * d); q.scale.setScalar(sc * (s > 15 ? .8 : .45)); g.add(q); } }
      this.scene.add(g); this.isles.push(g); });
  }

  falls() {
    const m = this.fallMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: time, ...look },
      vertexShader: `attribute vec3 aF; varying vec3 vF; varying float vD; void main(){ vF=aF; vec4 mv=modelViewMatrix*vec4(position,1.); vD=length(mv.xyz); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float uTime; varying vec3 vF; varying float vD; ${NOISE} ${FOGF} void main(){ float x=vF.x,y=vF.y,w=vF.z; float t=uTime*(1.15); float s=ns(vec2(x*w*1.5,y*.16-t*1.3))*.55+ns(vec2(x*w*4.,y*.4-t*2.6))*.45; float str=ns(vec2(x*w*2.6,y*.035-t*.35)); float e=smoothstep(0.,.16,x)*smoothstep(1.,.84,x); float a=e*(.35+.75*smoothstep(.3,.75,s*.7+str*.45)); vec3 c=mix(vec3(.26,.55,.62),vec3(.93,1.,1.),smoothstep(.3,.72,s)); gl_FragColor=vec4(fogIt(c,vD*.8),a*smoothstep(1.,.62,fract(min(vF.y/max(1.,999.),.999)))); }` });
    const mist = []; this.wet = [];
    const ribbon = (P, side, wid) => { const n = 26, v = [], f = [], ix = []; let L = 0, prev = null; for (let i = 0; i <= n; i++) { const p = P(i / n); if (prev) L += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]); prev = p; for (let j = 0; j <= 4; j++) { const u = j / 4, w = wid * (1 + .25 * i / n), b = Math.sin(u * Math.PI) * wid * .12; v.push(p[0] + side[0] * (u - .5) * w - side[1] * b, p[1], p[2] + side[1] * (u - .5) * w + side[0] * b); f.push(u, L, wid * .6); if (i < n && j < 4) { const a = i * 5 + j; ix.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(f, 3)); g.setIndex(ix); g.computeBoundingSphere(); const q = new THREE.Mesh(g, m); q.renderOrder = 2; return q; };
    // cliff falls into the hero lake
    for (const [a, w] of [[-1.62, 15], [-1.98, 6], [-1.27, 8], [-2.3, 4], [-.95, 4.5]]) { const dx = Math.cos(a), dz = Math.sin(a); let r1 = 0, top = -9; for (let r = LAKE.r - 14; r < LAKE.r + 34; r += 1) { const h = height(LAKE.x + dx * r, LAKE.z + dz * r); if (h > top + .4) { top = h; r1 = r; } if (r1 && h < top - 2) break; }
      let lip = r1; for (let r = LAKE.r - 14; r < r1; r += .5) if (height(LAKE.x + dx * r, LAKE.z + dz * r) > top * .86) { lip = r; break; }
      const y0 = height(LAKE.x + dx * lip, LAKE.z + dz * lip) + .5, out = lip - 13; const fall = ribbon(u => { const r = lip + 3 - (lip + 3 - out) * Math.pow(u, .55); const y = u < .08 ? y0 : y0 * (1 - Math.pow((u - .08) / .92, 1.5)); return [LAKE.x + dx * r, Math.max(y, 0), LAKE.z + dz * r]; }, [-dz, dx], w); this.scene.add(fall); this.wet.push(fall); mist.push([LAKE.x + dx * out, 1, LAKE.z + dz * out, w * 1.1, 9]); }
    // thin falls from the larger floating mountains, dissolving into mist
    this.isles.forEach((g, i) => { const { s } = g.userData; if (s < 12) return; seed = 60 + i; for (let k = 0; k < (s > 24 ? 2 : 1); k++) { const a = Math.atan2(-g.position.z, -g.position.x) + (rnd() - .5) * 1.4, dx = Math.cos(a), dz = Math.sin(a), l = s * (1.3 + rnd() * .7), r = s * .74; const q = ribbon(u => [dx * (r + 2 + Math.sqrt(u) * 3), -u * l + 1, dz * (r + 2 + Math.sqrt(u) * 3)], [-dz, dx], s * .1 + 1); q.material = this.thinMat ??= (() => { const c = m.clone(); c.uniforms.uTime = time; c.fragmentShader = c.fragmentShader.replace(/smoothstep\(1\.,\.62,.*?\.999\)\)\)/, 'smoothstep(62.,12.,vF.y)'); return c; })(); g.add(q); } });
    // mist sprites
    const g = new THREE.BufferGeometry(), v = [], a = []; seed = 5; for (const [x, y, z, w, n] of mist) for (let i = 0; i < n; i++) { v.push(x + (rnd() - .5) * w * 1.5, y + rnd() * 3, z + (rnd() - .5) * w * 1.2); a.push(rnd() * 6.28, 5 + rnd() * 7); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(a, 2));
    const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: time, uPx: this.uPx = { value: 700 } }, vertexShader: `attribute vec2 aM; uniform float uTime,uPx; varying float vA; void main(){ vec3 p=position; float t=fract(uTime*.09+aM.x); p.y+=t*7.; p.x+=sin(aM.x*9.+t*3.)*2.; vA=sin(t*3.14)*.3; vec4 mv=viewMatrix*vec4(p,1.); gl_PointSize=aM.y*(.7+t)*uPx/-mv.z; gl_Position=projectionMatrix*mv; }`, fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(.78,.92,.95),pow(max(1.-d,0.),1.6)*vA); }` });
    const p = new THREE.Points(g, pm); p.renderOrder = 3; p.frustumCulled = false; this.scene.add(p); this.wet.push(p);
  }

  motes() {
    const n = this.q.motes, v = new Float32Array(n * 3), a = new Float32Array(n * 2); seed = 71; for (let i = 0; i < n; i++) { v.set([rnd() * 80, rnd() * 14, rnd() * 80], i * 3); a.set([rnd(), rnd()], i * 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setAttribute('aM', new THREE.BufferAttribute(a, 2));
    this.moteMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: time, uC: { value: new THREE.Vector3() }, uH: { value: this.hTex }, uPx: this.uPx }, vertexShader: `attribute vec2 aM; uniform float uTime,uPx; uniform vec3 uC; uniform sampler2D uH; varying vec4 vC; void main(){ vec3 p=position; p.x+=sin(uTime*.3+aM.x*40.)*2.+uTime*.35; p.z+=cos(uTime*.25+aM.y*40.)*2.; p.xz=mod(p.xz-uC.xz,80.)-40.+uC.xz; float h=max(texture2D(uH,p.xz/${SIZE.toFixed(1)}+.5).r,0.); p.y=h+.4+mod(p.y+uTime*.12*(aM.x-.3),13.); float tw=.45+.55*sin(uTime*(1.+aM.y*2.)+aM.x*50.); vec3 c=aM.y<.55?vec3(.25,1.,.8):aM.y<.8?vec3(1.,.8,.4):vec3(.85,.5,1.); vec4 mv=viewMatrix*vec4(p,1.); vC=vec4(c,tw*smoothstep(40.,25.,length(p.xz-uC.xz))); gl_PointSize=(.05+aM.x*.09)*uPx/-mv.z*2.2; gl_Position=projectionMatrix*mv; }`, fragmentShader: `varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=exp(-d*d*5.)-.007; gl_FragColor=vec4(vC.rgb*1.4,max(a,0.)*vC.a); }` });
    const p = new THREE.Points(g, this.moteMat); p.frustumCulled = false; p.renderOrder = 4; this.scene.add(p);
  }

  // Sky rays: broad-winged gliders circling the floating mountains.
  flyers() {
    const b = new Build(), base = b.n, U = 18, V = 14; for (let i = 0; i <= V; i++) for (let j = 0; j <= U; j++) { const f = i / V, u = j / U * 2 - 1, w = Math.pow(Math.sin(Math.PI * Math.pow(f, .62)), .8) * (1 - .3 * f) + .015, x = u * w * 2.6, z = (0.5 - f) * 2.3 - Math.abs(u) ** 1.6 * w * 1.2, t = (1 - u * u) * .28 * Math.sin(Math.PI * Math.min(1, f + .08)), sp = Math.sin(u * 14) * Math.sin(f * 17) > .55; b.v(x, t, z, .06 + sp * .1, .2 + sp * .7, .3 + sp * .6, sp ? 1.2 : .04); } b.grid(base, V, U); b.tube([[0, .02, -.6], [0, 0, -2], [0, 0, -4.2]], u => .06 * (1 - u) + .008, 5, [.08, .3, .38], .3);
    const mat = this.plantMat({ sway: 0, back: .4 }), old = mat.onBeforeCompile; mat.onBeforeCompile = s => { old(s); s.vertexShader = s.vertexShader.replace('transformed.x+=', 'transformed.y+=sin(uTime*1.7+ph-abs(position.x)*.7)*position.x*position.x*.13;\n transformed.x+='); }; mat.customProgramCacheKey = () => 'ray';
    this.rays = new THREE.InstancedMesh(b.geo(), mat, 16); this.rays.frustumCulled = false; this.scene.add(this.rays); this.o = new THREE.Object3D();
  }

  // Lantern deer: shy grazers that bolt when a dragon comes close.
  herd() {
    const s = new Skin(), P = [], a = (...q) => P.push(part(...q)); a([0, 1.25, -.55], [0, 1.28, .45], .27, .3, 0, { k: .2 }); a([0, 1.35, .5], [0, 2.0, .95], .19, .1, 0, { k: .2 }); a([0, 2.05, .95], [0, 1.95, 1.4], .125, .06, 0, { k: .08 }); a([0, 1.35, -.75], [0, 1.6, -1.0], .06, .03, 0, { k: .1 });
    [[.17, .42], [-.17, .42], [.17, -.55], [-.17, -.55]].forEach(([x, z], i) => { a([x, 1.15, z], [x * 1.1, .6, z + (i < 2 ? .02 : -.12)], .13, .055, i + 1, { k: .12 }); a([x * 1.1, .6, z + (i < 2 ? .02 : -.12)], [x * 1.1, .03, z], .05, .045, i + 1, { k: .04 }); });
    sculpt(s, P, .055, { mark: (x, y, z, nx, ny) => [0, 0, 0, 0] }); const b = new Build(); for (let i = 0; i < s.count; i++) { const y = s.p[i * 3 + 1], ny = s.n[i * 3 + 1], z = s.p[i * 3 + 2], sp = Math.sin(z * 17 + 1) * Math.sin(y * 21) > .62 && y > 1.1 && z < 1.1 && ny > -.3, l = ny < -.3 ? 1.6 : 1; b.v(s.p[i * 3], y, z, sp ? .3 : .24 * l, sp ? 1 : .17 * l, sp ? .85 : .13 * l, sp ? 1.1 : 0); } b.i = s.i; const legs = Array.from({ length: s.count }, (_, i) => s.si[i * 4]);
    for (const m of [1, -1]) { for (const [d, l] of [[[.35, 1, -.3], .8], [[.75, .8, .2], .5]]) b.tube(arc([m * .05, 2.13, .92], [d[0] * m, d[1], d[2]], l, [0, .7, .3], 7), u => .026 * (1 - u * .7), 5, [.35, .95, .85], .9); b.tube([[m * .09, 2.12, .9], [m * .28, 2.2, .82]], u => .05 * (1 - u), 5, [.2, .14, .1], 0); b.tube([[m * .1, 2.06, 1.1], [m * .125, 2.06, 1.1]], () => .03, 6, [.02, .02, .02], 0); }
    while (legs.length < b.n) legs.push(0); const g = b.geo(); g.setAttribute('aL', new THREE.Float32BufferAttribute(legs, 1)); const n = 14, st = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('aS', st);
    const mat = this.plantMat({ sway: 0, back: 0 }), old = mat.onBeforeCompile; mat.onBeforeCompile = q => { old(q); q.vertexShader = 'attribute float aL; attribute vec2 aS;\n' + q.vertexShader.replace('transformed.x+=', 'if(aL>.5){ float f=mod(aL,2.)<.5?0.:3.14; if(aL>2.5) f+=2.6; transformed.z+=sin(aS.x+f)*aS.y*(1.15-position.y)*.62; transformed.y+=max(cos(aS.x+f),0.)*aS.y*.16; } else transformed.y+=sin(aS.x*2.)*aS.y*.05;\n transformed.x+='); }; mat.customProgramCacheKey = () => 'deer';
    this.deerMesh = new THREE.InstancedMesh(g, mat, n); this.deerMesh.frustumCulled = false; this.deerMesh.castShadow = true; this.scene.add(this.deerMesh); this.deerS = st; seed = 321;
    this.deer = []; for (let k = 0; k < n; k++) { const h = k < 5 ? [30, 12] : k < 10 ? [-70, 60] : [95, -70]; let x, z, t = 0; do { x = h[0] + (rnd() - .5) * 40; z = h[1] + (rnd() - .5) * 40; } while (height(x, z) < 1 && t++ < 30); this.deer.push({ x, z, hx: h[0], hz: h[1], a: rnd() * 6, v: 0, ph: 0, t: rnd() * 5, tx: x, tz: z, s: .8 + rnd() * .35 }); }
  }

  /** The top of a floating mountain under this point, if a dragon at height y could stand on it. */
  isleTop(x, z, y) {
    let best = null; for (const g of this.isles) { const { s, mesh } = g.userData, p = g.position; if (g.scale.x < .9 || Math.hypot(x - p.x, z - p.z) > s * 1.35 || y < p.y - s * .25) continue;
      this.ray ??= new THREE.Raycaster(); this.ray.set(new THREE.Vector3(x, p.y + s * 1.2, z), new THREE.Vector3(0, -1, 0)); mesh.updateWorldMatrix(true, false); const h = this.ray.intersectObject(mesh, false)[0]; if (h && y > h.point.y - 3 && (best === null || h.point.y > best)) best = h.point.y; } return best;
  }
  /** Keep a flyer out of the rock below a floating mountain's rim. */
  pushIsles(p, r) {
    for (const g of this.isles) { const { s } = g.userData, q = g.position, below = q.y - p.y; if (hole.value.w > 0 || g.scale.x < .9 || below < -1 || below > s * 2) continue; const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || 1, m = s * .95 * (1 - below / (s * 2)) + r; if (d < m) { p.x = q.x + dx / d * m; p.z = q.z + dz / d * m; } }
  }

  /** Trees grow, shrink and start dancing over a second or two. */
  treeStep(dt) {
    const T = trees, u = T.uTree.value, d = T.want.size - T.size; if (d) { T.size = Math.abs(d) < .004 ? T.want.size : T.size + d * (1 - Math.exp(-dt * 2.2)); u.x = Math.max(.001, T.size); for (const [m, r] of this.woods) m.boundingSphere.radius = r + Math.max(0, T.size - 1) * 48; }
    T.dance += (T.want.dance - T.dance) * (1 - Math.exp(-dt * 2)); u.y = T.dance < .004 ? 0 : T.dance;
  }
  update(dt, focus, cam, threats) {
    this.treeStep(dt);
    time.value += dt; const T = time.value; this.light.position.copy(focus).addScaledVector(this.sun, 130); this.light.target.position.copy(focus); this.grassMat.uniforms.uC.value.copy(focus); this.grassMat.uniforms.uP.value.set(focus.x, 0, focus.z, this.trample); for (const [m, d] of this.far) { const s = m.boundingSphere, r = d * this.reach + s.radius; m.frustumCulled = hole.value.w <= 0; m.visible = (s.center.x - cam.x) ** 2 + (s.center.y - cam.y) ** 2 + (s.center.z - cam.z) ** 2 < r * r; } this.moteMat.uniforms.uC.value.copy(cam);
    for (const g of this.isles) { const u = g.userData, y = u.y + Math.sin(T * .22 + u.p) * 1.6; if (hole.value.w > 0) { const e = pull(u.x, y, u.z); fall(u.x, y, u.z, e, g.position); g.scale.setScalar(Math.max(1e-4, 1 - e)); g.rotation.set(e * 2, e * 3, 0); } else { g.position.set(u.x, y, u.z); g.rotation.set(0, 0, 0); g.scale.setScalar(Math.max(1e-4, ss(hash(u.x, u.z) * .4, hash(u.x, u.z) * .4 + .6, grow.value))); } g.visible = g.scale.x > .01; }
    { const dry = hole.value.w > 0 ? ss(1.2, 4.6, hole.value.w) : 1 - ss(0, 1, grow.value); this.lake.position.y = -9 * dry; for (const w of this.wet) w.visible = dry < .25; }
    const o = this.o; for (let i = 0; i < 16; i++) { const big = i < 5, c = big ? [-40, 78, -190] : this.isles[i % this.isles.length].position.toArray(), R = big ? 46 + i * 11 : 45 + (i % 4) * 12, w = (.06 + (i % 3) * .015) * (i % 2 ? 1 : -1), a = T * w + i * 2.1; o.position.set(c[0] + Math.cos(a) * R, c[1] - 12 + (i % 5) * 7 + Math.sin(T * .3 + i) * 4, c[2] + Math.sin(a) * R); o.rotation.set(0, -a + (w > 0 ? 0 : Math.PI), w > 0 ? -.25 : .25, 'YXZ'); o.scale.setScalar(big ? 3 : 1.7 + (i % 3) * .6); o.updateMatrix(); this.rays.setMatrixAt(i, o.matrix); } this.rays.instanceMatrix.needsUpdate = true;
    this.deer.forEach((d, i) => { let want = 0; const near = threats.find(t => Math.hypot(t.x - d.x, t.z - d.z) < 15); if (near) { const a = Math.atan2(d.x - near.x, d.z - near.z); d.tx = d.x + Math.sin(a) * 24; d.tz = d.z + Math.cos(a) * 24; d.run = 2.2; } d.run = Math.max(0, (d.run || 0) - dt); d.t -= dt; if (d.t < 0 && !d.run) { d.t = 4 + Math.random() * 9; d.tx = d.hx + (Math.random() - .5) * 46; d.tz = d.hz + (Math.random() - .5) * 46; } const dx = d.tx - d.x, dz = d.tz - d.z, l = Math.hypot(dx, dz); if (l > 1.5) want = d.run ? 13 : 1.7; d.v += (want - d.v) * Math.min(1, dt * 4); if (l > .5) { let e = Math.atan2(dx, dz) - d.a; e = Math.atan2(Math.sin(e), Math.cos(e)); d.a += e * Math.min(1, dt * 5); } const nx = d.x + Math.sin(d.a) * d.v * dt, nz = d.z + Math.cos(d.a) * d.v * dt; if (height(nx, nz) > .3 && steep(nx, nz) < 1.1 && Math.hypot(nx, nz) < EDGE) { d.x = nx; d.z = nz; } else { d.tx = d.hx; d.tz = d.hz; }
      d.ph += dt * d.v * 1.6; o.position.set(d.x, height(d.x, d.z) + Math.abs(Math.sin(d.ph)) * (d.v > 6 ? .35 : 0), d.z); o.rotation.set(0, d.a, 0); o.scale.setScalar(d.s); o.updateMatrix(); this.deerMesh.setMatrixAt(i, o.matrix); this.deerS.setXY(i, d.ph, clamp(d.v / 5, 0, 1.4)); }); this.deerMesh.instanceMatrix.needsUpdate = true; this.deerS.needsUpdate = true;
  }
}

/** Small mesh builder: positions, colours and a glow value per vertex. */
class Build {
  constructor(uv) { this.p = []; this.c = []; this.g = []; this.u = uv ? [] : null; this.nr = uv ? [] : null; this.i = []; }
  get n() { return this.p.length / 3; }
  v(x, y, z, r, g, b, glow) { this.p.push(x, y, z); this.c.push(r, g, b); this.g.push(glow); }
  grid(s, a, b, flip) { for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const p = s + i * (b + 1) + j, q = p + b + 1; flip ? this.i.push(p, p + 1, q, p + 1, q + 1, q) : this.i.push(p, q, p + 1, p + 1, q, q + 1); } }
  tube(P, r, sides, c, glow) { const s = this.n, n = P.length; for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], T = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), X = new THREE.Vector3(0, 1, 0).cross(T); if (X.lengthSq() < .01) X.set(1, 0, 0); X.normalize(); const Y = new THREE.Vector3().crossVectors(T, X), R = r(i / (n - 1)); for (let j = 0; j <= sides; j++) { const q = j / sides * 6.283, C = Math.cos(q) * R, S = Math.sin(q) * R, k = .8 + .3 * (i % 2); this.v(P[i][0] + X.x * C + Y.x * S, P[i][1] + X.y * C + Y.y * S, P[i][2] + X.z * C + Y.z * S, c[0] * k, c[1] * k, c[2] * k, glow); } } this.grid(s, n - 1, sides, true); }
  card(c, n, size, rot, col, glow) { const s = this.n, X = new THREE.Vector3(Math.cos(rot), .3, Math.sin(rot)).cross(n).normalize(), Y = new THREE.Vector3().crossVectors(n, X); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.v(c[0] + (X.x * a + Y.x * b) * size, c[1] + (X.y * a + Y.y * b) * size, c[2] + (X.z * a + Y.z * b) * size, ...col, glow); this.u.push((a + 1) / 2, (b + 1) / 2); this.nr.push(n.x, n.y + .25, n.z); } this.i.push(s, s + 1, s + 2, s, s + 2, s + 3); }
  blade(P, w, c0, c1, g0, g1, teeth) { const s = this.n, n = P.length; P.forEach((p, i) => { const f = i / (n - 1), q = P[Math.min(n - 1, i + 1)], a = P[Math.max(0, i - 1)], d = Math.hypot(q[0] - a[0], q[2] - a[2]) || 1, nx = -(q[2] - a[2]) / d, nz = (q[0] - a[0]) / d, W = w * Math.sin(Math.PI * Math.min(1, f * .92 + .08)) * (i % 2 ? 1 : .45), G = lerp(g0, g1, f * f * f); for (const k of [-1, 0, 1]) this.v(p[0] + nx * W * k, p[1] - Math.abs(k) * W * .3, p[2] + nz * W * k, lerp(c0[0], c1[0], f), lerp(c0[1], c1[1], f), lerp(c0[2], c1[2], f), G); }); this.grid(s, n - 1, 2); }
  cap(x, y, z, r) { const s = this.n, A = 6, B = 16; for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const f = i / A, a = j / B * 6.283, R = r * Math.sin(f * 1.75) * (1 + .05 * Math.sin(a * 5)), sp = Math.sin(a * 6 + i) * Math.sin(i * 2.3) > .5; this.v(x + Math.cos(a) * R, y + r * (Math.cos(f * 1.75) * .62), z + Math.sin(a) * R, sp ? .7 : .10 + f * .1, sp ? 1 : .28 + f * .45, sp ? .95 : .36 + f * .4, sp ? .9 : f * f * .65); } this.grid(s, A, B, true); const t = this.n; for (let i = 0; i <= 3; i++) for (let j = 0; j <= B; j++) { const f = i / 3, a = j / B * 6.283, R = r * lerp(.12, .97, f); this.v(x + Math.cos(a) * R, y + r * lerp(.06, -.1, f), z + Math.sin(a) * R, .35, j % 2 ? 1 : .65, j % 2 ? .9 : .6, 1.0); } this.grid(t, 3, B); }
  bell(p, r) { const s = this.n, A = 5, B = 10; for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) { const f = i / A, a = j / B * 6.283, R = r * (.15 + Math.sin(f * 1.5) * .8 + (f > .85 ? (j % 2 ? .35 : .05) : 0)); this.v(p[0] + Math.cos(a) * R, p[1] - f * r * 2.1, p[2] + Math.sin(a) * R, lerp(.35, .9, f), lerp(.35, .75, f), 1, .15 + f * f * 1.1); } this.grid(s, A, B); }
  spiral() { const s = this.n, n = 40; for (let i = 0; i <= n; i++) { const f = i / n, a = f * 17, r = .04 + f * .5, y = .05 + f * 1.3, w = .16 + f * .3; for (let k = 0; k <= 2; k++) { const q = k / 2, R = r + q * w; this.v(Math.cos(a) * R, y + q * w * .75, Math.sin(a) * R, lerp(.5, 1, q), lerp(.10, .38, q) * (.6 + .4 * f), lerp(.22, .5, q), q > .9 ? .8 : .05); } } this.grid(s, n, 2); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(this.g, 1)); if (this.u) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); if (this.nr) { g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nr, 3)); g.normalizeNormals(); } else g.computeVertexNormals(); return g; }
}
