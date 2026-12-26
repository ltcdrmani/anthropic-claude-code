// Dragon bodies: skeleton, sculpted skin, horns, wings, eyes, shaders and animation.
import * as THREE from '../vendor/three.js';
import { TYPE, EVO, STORE } from './data.js';
import { Skin, part, sculpt, tube, arc, reachOut } from './sculpt.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mir = p => [-p[0], p[1], p[2]];

// ---------- shared textures ----------
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

/** Overlapping reptile scales. R = height, G = per-scale tone, B = soft noise for patterns. Tiles. */
let scaleTex;
export function scales() {
  if (scaleTex) return scaleTex;
  const S = 1024, C = 16, r = rng(77), cv = new Uint8Array(S * S * 4), pts = [];
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) pts.push([(i + (j % 2) * .5 + (r() - .5) * .34) / C, (j + .5 + (r() - .5) * .3) / C, r()]);
  const lat = [4, 8, 16].map(n => ({ n, v: Array.from({ length: n * n }, r) }));
  const noise = (x, y) => { let s = 0, a = .55; for (const { n, v } of lat) { const fx = x * n, fy = y * n, i = Math.floor(fx), j = Math.floor(fy), u = ss(0, 1, fx - i), w = ss(0, 1, fy - j), g = (a, b) => v[(a % n) + (b % n) * n]; s += a * lerp(lerp(g(i, j), g(i + 1, j), u), lerp(g(i, j + 1), g(i + 1, j + 1), u), w); a *= .5; } return s; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, ci = Math.floor(u * C), cj = Math.floor(v * C); let f1 = 9, f2 = 9, id = 0, du = 0;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const p = pts[((ci + a + C) % C) + ((cj + b + C) % C) * C]; let dx = u - p[0], dy = v - p[1];
      dx -= Math.round(dx); dy -= Math.round(dy); const d = Math.hypot(dx * .82, dy * 1.12) * C;
      if (d < f1) { f2 = f1; f1 = d; id = p[2]; du = dx * C; } else if (d < f2) f2 = d;
    }
    const edge = ss(.02, .32, f2 - f1), keel = 1 - Math.min(1, f1 * 1.5);
    const h = edge * (.62 + .25 * keel - du * .34), o = (y * S + x) * 4;       // tilted: the tailward rim lifts over the next scale
    cv[o] = clamp(h) * 255; cv[o + 1] = id * 255; cv[o + 2] = noise(u, v) * 255; cv[o + 3] = 255;
  }
  scaleTex = new THREE.DataTexture(cv, S, S); scaleTex.wrapS = scaleTex.wrapT = THREE.RepeatWrapping;
  scaleTex.generateMipmaps = true; scaleTex.minFilter = THREE.LinearMipmapLinearFilter; scaleTex.magFilter = THREE.LinearFilter; scaleTex.anisotropy = 8; scaleTex.needsUpdate = true;
  return scaleTex;
}

// ---------- materials ----------
export const time = { value: 0 }, sunDir = { value: new THREE.Vector3(0, 1, 0) };
const col = h => new THREE.Color(h);

const VERT = `attribute vec4 aSk; varying vec3 vR; varying vec3 vRN; varying vec4 vSk;\n`;
const PUT = `#include <begin_vertex>\n vR=position; vRN=normal; vSk=aSk;`;

function skinMaterial(L) {
  const m = new THREE.MeshStandardMaterial({ roughness: L.rough ?? .5, metalness: L.metal ?? .04 });
  const u = m.userData.u = { uTex: { value: scales() }, uBase: { value: col(L.base) }, uDark: { value: col(L.dark) }, uBelly: { value: col(L.belly) }, uGlow: { value: col(L.glow) },
    uRim: { value: col(L.rim ?? L.glow) }, uAmt: { value: L.glowAmt }, uPat: { value: L.pattern }, uFlash: { value: 0 }, uCharge: { value: 0 }, uTime: time, uTint: { value: new THREE.Color(0, 0, 0) } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = VERT + s.vertexShader.replace('#include <begin_vertex>', PUT);
    s.fragmentShader = `uniform sampler2D uTex; uniform vec3 uBase,uDark,uBelly,uGlow,uRim,uTint; uniform float uAmt,uFlash,uCharge,uTime; uniform float uPat;
varying vec3 vR; varying vec3 vRN; varying vec4 vSk; vec3 gW; float gH; float gGlow; float gPlate;
vec4 tri(vec3 p){ return texture2D(uTex,p.zy)*gW.x+texture2D(uTex,p.zx)*gW.y+texture2D(uTex,p.yx)*gW.z; }
vec4 triG(vec3 p,vec3 x,vec3 y){ return textureGrad(uTex,p.zy,x.zy,y.zy)*gW.x+textureGrad(uTex,p.zx,x.zx,y.zx)*gW.y+textureGrad(uTex,p.yx,x.yx,y.yx)*gW.z; }
float folds(vec3 p){ return sin(p.z*8.5+p.y*2.4)*smoothstep(-1.5,-.9,p.z)*smoothstep(.75,.2,p.z); }   // ribs under the hide
vec3 bumpN(vec3 N,vec3 P,float hx,float hy,float h,float dir){ vec3 dx=dFdx(P),dy=dFdy(P); vec3 a=cross(dy,N),b=cross(N,dx); float det=dot(dx,a)*dir; vec3 g=sign(det)*((hx-h)*a+(hy-h)*b); return normalize(abs(det)*N-g); }
` + s.fragmentShader
      .replace('#include <color_fragment>', `
 gW=pow(abs(normalize(vRN)),vec3(5.)); gW/=gW.x+gW.y+gW.z;
 float nz=tri(vR*.11+.3).b, n2=tri(vR*.27).b, n3=tri(vR*.9+.6).b, grit=tri(vR*4.3).b;
 float up=vRN.y, belly=smoothstep(.2,.75,vSk.x), head=step(.5,vSk.z);
 // broad plates along the back, mid-sized scales on the flanks, fine ones on the face, limbs and by the belly
 float zone=up+(n3-.5)*.5-vSk.w*.55; float fr=head>.5?(up>.35?1.35:2.1):zone>.52?.62:zone>-.28?1.05:1.75;
 vec3 gx=dFdx(vR),gy=dFdy(vR); vec4 sc=triG(vR*fr,gx*fr,gy*fr); gH=sc.r;
 vec3 base=mix(vec3(dot(uBase,vec3(.3,.59,.11))),uBase,.84), dark=mix(vec3(dot(uDark,vec3(.3,.59,.11))),uDark,.8);
 vec3 c=mix(base,dark,clamp(smoothstep(.0,.95,up)*.66+(nz-.5)*.9+(n3-.5)*.35,0.,1.));
 c=mix(c,c*vec3(1.12,.98,.80),smoothstep(.45,.75,n3)*.5); c=mix(c,dark*.6,vSk.w*smoothstep(1.25,.1,vR.y)*.55);
 float mask=0.;
 if(uPat>.5&&uPat<1.5){ float st=sin(vR.z*5.2+sin(vR.y*2.3)*1.3+(nz-.5)*9.); mask=smoothstep(.25,.6,st)*(1.-belly)*smoothstep(-.5,.4,up+.35); c=mix(c,uDark*.7,mask*.85); }
 else if(uPat>1.5&&uPat<2.5){ float sp=smoothstep(.55,.64,n2); float ring=sp*(1.-smoothstep(.66,.74,n2)); c=mix(c,uDark*.8,ring*.8*(1.-belly)); mask=smoothstep(.64,.76,n2)*(1.-belly); c=mix(c,uBase*1.35,mask*.6); }
 else if(uPat>2.5&&uPat<3.5){ float r=1.-abs(nz-.5)*13.; mask=smoothstep(.0,1.,r)+smoothstep(.62,.9,n2)*.4; c=mix(c,uDark,.35); }
 else if(uPat>3.5){ float dip=clamp(vSk.w*(1.-smoothstep(.1,1.5,vR.y))+smoothstep(2.8,5.6,-vR.z),0.,1.); c=mix(c,uDark,dip*.85); mask=dip*.5+.12; }
 c=mix(c,uBelly,belly*.92);
 c*=mix(.68+sc.g*.62,.9+.2*n3,belly); c*=.82+.36*grit;
 float pl=vSk.y*7.+(n3-.5)*.5; gPlate=belly>.05?smoothstep(0.,.3,fract(pl))*smoothstep(1.,.86,fract(pl)):1.; gPlate*=.86+.14*grit;
 c*=mix(1.,.45+.55*gPlate,belly); gH=mix(gH,gPlate*.8+gH*.12,belly);
 float cav=smoothstep(.02,.5,gH); c=mix(c*vec3(.30,.25,.22),c,cav); c+=c*smoothstep(.72,.92,gH)*(.35+.3*grit)*(1.-belly);   // grime between scales, wear on their keels
 c*=mix(.62,1.,smoothstep(-.9,.15,up)); if(uPat<3.5) c=mix(c,dark*.45,head*smoothstep(.5,.75,n3)*.35);
 float mouth=step(1.5,vSk.x); c=mix(c,vec3(.34,.05,.06)*(.6+.6*n2),mouth); gH=mix(gH,.5,mouth);
 gGlow=(1.-smoothstep(.0,.3,gH))*mask*(1.-mouth)*(1.-belly*.7);
 float dots=smoothstep(.8,.95,sc.g)*smoothstep(.35,.6,gH)*smoothstep(.5,.62,n2)*(1.-belly)*smoothstep(.75,.1,abs(up-.25));
 gGlow+=dots*.55;
 diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+.10+(.5-gH)*.45+(.5-sc.g)*.22+(grit-.5)*.35,.16,1.); roughnessFactor=mix(roughnessFactor,.25,step(1.5,vSk.x));`)
      .replace('#include <normal_fragment_maps>', `
 { float k=1./(1.+length(vViewPosition)*.02); vec3 X=gx*fr,Y=gy*fr;
   float hx=mix(triG(vR*fr+X,X,Y).r,gPlate*.8+dFdx(gPlate)*.8,belly), hy=mix(triG(vR*fr+Y,X,Y).r,gPlate*.8+dFdy(gPlate)*.8,belly), h0=mix(sc.r,gPlate*.8,belly);
   float amp=.040/max(fr,.7)*k*(1.-step(1.5,vSk.x)); float rib=.9*(1.-vSk.w)*(1.-head)*(1.-belly)*smoothstep(.75,.2,abs(up)); float f0=folds(vR);
   hx+=rib*(folds(vR+gx)-f0)*fr; hy+=rib*(folds(vR+gy)-f0)*fr; hx+=dFdx(grit)*.5; hy+=dFdy(grit)*.5; normal=bumpN(normal,-vViewPosition,hx*amp,hy*amp,h0*amp,faceDirection); }`)
      .replace('#include <emissivemap_fragment>', `
 float pulse=.75+.25*sin(uTime*1.7+vR.z*1.3); float fres=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.5);
 totalEmissiveRadiance+=uGlow*gGlow*(uAmt*pulse*1.5+uCharge*3.)+uRim*fres*(.03+uAmt*.08)+uTint+vec3(1.)*uFlash*.7;
 totalEmissiveRadiance+=uGlow*uCharge*.5*smoothstep(1.6,2.6,vR.z)*(1.-gH*.6);`);
  };
  m.customProgramCacheKey = () => 'skin'; return m;
}

function hornMaterial(L) {
  const m = new THREE.MeshStandardMaterial({ roughness: L.hornMetal ? .22 : .38, metalness: L.hornMetal ? .92 : .08 });
  const gem = L.crest === 'crystal' || L.horns === 'crystal';
  const u = m.userData.u = { uBase: { value: col(L.horn) }, uGlow: { value: col(L.glow) }, uTip: { value: col(L.tip) }, uGem: { value: gem ? 1 : 0 }, uAmt: { value: L.glowAmt }, uFlash: { value: 0 }, uTex: { value: scales() } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = VERT + s.vertexShader.replace('#include <begin_vertex>', PUT);
    // aSk.y runs base→tip; aSk.x picks horn (0), tooth/claw (1), coloured frill or leaf (2)
    s.fragmentShader = `uniform vec3 uBase,uGlow,uTip; uniform float uGem,uAmt,uFlash; uniform sampler2D uTex; varying vec3 vR; varying vec3 vRN; varying vec4 vSk; float gR;\n` + s.fragmentShader
      .replace('#include <normal_fragment_maps>', `if(vSk.x<.5){ vec3 P=-vViewPosition,dx=dFdx(P),dy=dFdy(P); vec3 a=cross(dy,normal),b=cross(normal,dx); float det=dot(dx,a)*faceDirection; vec3 q=sign(det)*(dFdx(gR)*a+dFdy(gR)*b)*.022; normal=normalize(abs(det)*normal-q); }`)
      .replace('#include <color_fragment>', `float g=texture2D(uTex,vec2(vSk.y*.7,vR.x*.6+vR.y*.4)).b; float ang=atan(vRN.x,vRN.z); gR=(.5+.5*sin(vSk.y*64.+(g-.5)*7.))*(1.-vSk.y)+.18*texture2D(uTex,vec2(ang*.3183,vSk.y*.5)).b; float ring=gR;
 vec3 c=uBase*(.42+.55*g+.4*ring*(1.-vSk.y*.6)); c*=mix(vec3(.62,.55,.48),vec3(1.),smoothstep(0.,.3,vSk.y)); c=mix(c,c*1.9+.04,smoothstep(.55,1.,vSk.y));
 if(vSk.x>.5&&vSk.x<1.5) c=mix(vec3(.40,.29,.15),vec3(.80,.74,.60),smoothstep(0.,.6,vSk.y))*(.75+.4*g);
 if(vSk.x>1.5) c=mix(uBase,uTip,smoothstep(.1,.9,vSk.y))*(.7+.5*g);
 diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=(vSk.x>.5&&vSk.x<1.5)?vec3(0.):mix(uGlow,uTip,.5)*(uGem*.35+(vSk.x>1.5?.35:.0))*(.2+vSk.y)*(.4+uAmt); totalEmissiveRadiance+=vec3(uFlash*.5);`);
  };
  m.customProgramCacheKey = () => 'horn'; return m;
}

function wingMaterial(L) {
  const m = new THREE.MeshStandardMaterial({ roughness: .68, metalness: .0, side: THREE.DoubleSide });
  const u = m.userData.u = { uA: { value: col(L.mem) }, uB: { value: col(L.tip) }, uD: { value: col(L.dark) }, uGlow: { value: col(L.glow) }, uAmt: { value: L.glowAmt }, uTime: time, uSun: sunDir, uFlash: { value: 0 }, uTex: { value: scales() } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = VERT + s.vertexShader.replace('#include <begin_vertex>', PUT);
    // aSk = (across the panel, along the finger, panel number, -)
    s.fragmentShader = `uniform vec3 uA,uB,uD,uGlow,uSun; uniform float uAmt,uTime,uFlash; uniform sampler2D uTex; varying vec3 vR; varying vec3 vRN; varying vec4 vSk; float gV,gC;\n` + s.fragmentShader
      .replace('#include <color_fragment>', `float n=texture2D(uTex,vSk.xy*vec2(.5,.35)+vSk.z*.37).b, n3=texture2D(uTex,vSk.xy*vec2(1.6,.9)+vSk.z*.21).b;
 float a=abs(vSk.x-.5)*2.; float br=abs(sin((vSk.x*6.+vSk.y*3.5*(vSk.x>.5?-1.:1.))*3.14159+(n-.5)*5.)); float v2=abs(sin((vSk.y*9.-abs(vSk.x-.5)*7.+(n3-.5)*4.)*3.14159*.5));
 gV=max((1.-smoothstep(.0,.13,br))*.8,(1.-smoothstep(.0,.09,v2))*.5)*smoothstep(1.,.75,vSk.y);
 vec3 c=mix(uA,uB,smoothstep(.45,1.05,vSk.y+(n-.5)*.5)); c=mix(c,uD,smoothstep(.75,1.,a)*.55+(1.-smoothstep(0.,.25,vSk.y))*.6); float n4=texture2D(uTex,vSk.xy*vec2(5.,2.2)+vSk.z*.13).b, hide=texture2D(uTex,vSk.xy*vec2(3.2,2.6)).r;
 float cr=sin(vSk.x*44.+(n-.5)*26.+vSk.y*5.)*(.35+.65*vSk.y); gC=cr*.5*smoothstep(1.02,.6,a)+n4*.8+hide*.18;            // creases fanning out between the fingers
 float edge=vSk.z>4.5?1.:1.-(.012+.085*smoothstep(.52,.78,texture2D(uTex,vec2(vSk.x*1.7+vSk.z*.31,vSk.z*.17)).b)+.03*n4); if(vSk.z<4.5&&vSk.z>.5&&vSk.y>edge&&a<.93) discard;   // worn, nicked trailing edge
 vec3 lum=vec3(dot(c,vec3(.3,.59,.11))); c=mix(lum,c,.84)*(.55+n3*.5+n4*.45)*(.9+.12*cr); c=mix(c,uD*.7,gV*.6); c=mix(c,uD*.55,smoothstep(edge-.09,edge,vSk.y)*.6); c=mix(c,c*vec3(.6,.55,.5),smoothstep(.62,.75,n)*.45); diffuseColor.rgb=c;`)
      .replace('#include <normal_fragment_maps>', `{ vec3 P=-vViewPosition,dx=dFdx(P),dy=dFdy(P); vec3 A=cross(dy,normal),B=cross(normal,dx); float det=dot(dx,A); vec3 q=sign(det)*(dFdx(gC)*A+dFdy(gC)*B)*.035/(1.+length(P)*.02); normal=normalize(abs(det)*normal-q); }`)
      .replace('#include <emissivemap_fragment>', `vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz); float through=clamp(-dot(normal,sv),0.,1.);
 totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.86,.66)*(through*.95*(.6+.8*n3)+.03)*(1.-gV*.75);
 totalEmissiveRadiance+=uGlow*(gV*.5+smoothstep(.93,1.,vSk.y)*.5)*uAmt*(.7+.3*sin(uTime*1.4+vSk.y*5.))+vec3(uFlash*.5);`);
  };
  m.customProgramCacheKey = () => 'wing'; return m;
}

const eyeTex = {};
function eyeTexture(h) {
  if (eyeTex[h]) return eyeTex[h];
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.scale(2, 2); const k = col(h), hex = '#' + k.getHexString(), r = rng(h + 5);
  g.fillStyle = '#120a08'; g.fillRect(0, 0, 256, 256);
  const gr = g.createRadialGradient(128, 128, 8, 128, 128, 104); gr.addColorStop(0, '#' + k.clone().lerp(new THREE.Color(1, .9, .6), .45).getHexString()); gr.addColorStop(.3, hex); gr.addColorStop(.6, '#' + k.clone().multiplyScalar(.62).getHexString()); gr.addColorStop(.86, '#' + k.clone().multiplyScalar(.2).getHexString()); gr.addColorStop(1, '#080404');
  g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 106, 0, 7); g.fill();
  for (let i = 0; i < 420; i++) { const a = r() * 6.283; g.strokeStyle = r() < .5 ? 'rgba(0,0,0,.28)' : 'rgba(255,255,230,.2)'; g.lineWidth = 1 + r() * 1.5; g.beginPath(); g.moveTo(128 + Math.cos(a) * 26, 128 + Math.sin(a) * 26); g.lineTo(128 + Math.cos(a + .08) * (60 + r() * 42), 128 + Math.sin(a + .08) * (60 + r() * 42)); g.stroke(); }
  g.fillStyle = '#030202'; g.beginPath(); g.ellipse(128, 128, 11, 86, 0, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return eyeTex[h] = t;
}

// ---------- proportions ----------
const BUILD = {
  balanced: {}, heavy: { body: 1.2, legR: 1.25, neck: .86, tailL: .9, head: 1.1, wing: .94 }, sleek: { body: .84, legR: .86, neck: 1.08, tailL: 1.12, head: .95, wing: 1.05 },
  long: { body: .88, legR: .9, neck: 1.22, tailL: 1.22, head: .98, legL: .92 }, regal: { body: 1, neck: 1.16, wing: 1.16, head: 1, legL: 1.06 },
  god: { body: 1.1, legR: 1.1, neck: 1.18, wing: 1.5, head: 1.06, legL: 1.08, tailL: 1.15 },
};
// hatchlings: big head, big eyes, short snout, neck and tail, little wings
const STAGE = [
  { scale: .5, head: 1.62, snout: .66, eye: 1.28, neck: .62, tailL: .62, wing: .52, body: 1.06, legL: .82, legR: 1.12, horn: .4, crest: .5 },
  { scale: .8, head: 1.22, snout: .88, eye: 1.16, neck: .88, tailL: .88, wing: .84, body: .96, legL: .98, legR: .96, horn: .75, crest: .85 },
  { scale: 1.12, head: 1, snout: 1, eye: 1, neck: 1, tailL: 1, wing: 1, body: 1, legL: 1, legR: 1, horn: 1, crest: 1 },
];

const NAMES = ['root', 'hips', 'chest', 'n1', 'n2', 'n3', 'head', 'jaw', 't1', 't2', 't3', 't4', 't5', 't6'];
for (const s of ['L', 'R']) NAMES.push('fu' + s, 'fl' + s, 'ff' + s, 'hu' + s, 'hl' + s, 'ha' + s, 'hf' + s, 'wa' + s, 'wb' + s, 'wc' + s, 'w1' + s, 'w2' + s, 'w3' + s, 'w4' + s);
const BI = Object.fromEntries(NAMES.map((n, i) => [n, i]));

function plan(type, stage) {
  const L = TYPE[type].look, b = BUILD[L.build], s = STAGE[stage], f = k => (b[k] ?? 1) * (s[k] ?? 1);
  const H = 2.0 * f('legL'), W = f('body'), N = f('neck'), TL = f('tailL'), hs = f('head') * 1.24, J = {}, P = {};
  const set = (n, parent, p) => { J[n] = p; P[n] = parent; };
  set('root', null, [0, H, -.1]); set('hips', 'root', [0, H, -1.05]); set('chest', 'root', [0, H + .06, .55]);
  const n0 = [0, H + .3, 1.45], n1 = [0, H + .3 + .42 * N, 1.45 + .62 * N], n2 = [0, H + .3 + .95 * N, 1.45 + 1.02 * N], hd = [0, H + .3 + 1.36 * N, 1.45 + 1.5 * N];
  set('n1', 'chest', n0); set('n2', 'n1', n1); set('n3', 'n2', n2); set('head', 'n3', hd); set('jaw', 'head', [0, hd[1] - .09 * hs, hd[2] + .1 * hs]);
  let py = H + .02, pz = -1.6; const st = .78 * TL, drop = [.10, .26, .32, .26, .14, .04];
  for (let i = 1; i <= 6; i++) { set('t' + i, i > 1 ? 't' + (i - 1) : 'hips', [0, py, pz]); py -= drop[i - 1] * H * .5; pz -= st; }
  const tEnd = [0, py + .05, pz];
  for (const [S, m] of [['L', 1], ['R', -1]]) {
    const x = v => v * m * Math.sqrt(W);
    set('fu' + S, 'chest', [x(.46), H - .02, 1.02]); set('fl' + S, 'fu' + S, [x(.66), H * .53, .62]); set('ff' + S, 'fl' + S, [x(.64), .2, .98]);
    set('hu' + S, 'hips', [x(.42), H + .02, -1.05]); set('hl' + S, 'hu' + S, [x(.7), H * .56, -.55]); set('ha' + S, 'hl' + S, [x(.64), H * .29, -1.36]); set('hf' + S, 'ha' + S, [x(.64), .19, -1.08]);
    const wg = f('wing') * 1.12, w = (a, y, z) => [m * (.3 * W + a * wg), H + .55 * W + y * wg, .75 + z * wg];
    set('wa' + S, 'chest', w(0, 0, 0)); set('wb' + S, 'wa' + S, w(1.25, .42, -.62)); set('wc' + S, 'wb' + S, w(2.6, .72, .42));
    for (let i = 1; i <= 4; i++) set('w' + i + S, 'wc' + S, w(2.6, .72, .42));
    J['tips' + S] = [w(6.7, .3, -.9), w(5.9, 0, -2.75), w(4.5, -.25, -3.75), w(2.75, -.42, -3.85)];
    J['side' + S] = [m * .3 * W, H + .3, -1.35];
  }
  return { L, J, P, H, W, N, TL, hs, s, stage, tEnd, scale: s.scale * (type === 'divine' ? 1.4 : type === 'robogod' ? 1.5 : type === 'darkgod' ? 1.7 : type === 'stormgod' ? 1.65 : type === 'wargod' ? 1.9 : type === 'voidgod' ? 1.7 : type === 'venomgod' ? 1.75 : TYPE[type].look.halo ? 1.7 : 1), snout: s.snout, type };
}

// ---------- geometry ----------
function bodyParts(p) {
  const { J, W, H, hs } = p, a = [], R = p.s.legR * (BUILD[p.L.build].legR ?? 1), spine = [], add = (...q) => a.push(part(...q));
  const sp = (A, B, r1, r2, bone, o) => { const arcv = spine.length; spine.push([A, B, r1, r2, bone]); add(A, B, r1, r2, BI[bone], { ...o, arc: arcv }); };
  const nr = W * .4 + .05;
  sp(J.t6, p.tEnd, .085 * W, .035, 't6', { prev: BI.t5, k: .05 });
  sp(J.t5, J.t6, .135 * W, .085 * W, 't5', { prev: BI.t4, next: BI.t6, k: .06 });
  sp(J.t4, J.t5, .19 * W, .135 * W, 't4', { prev: BI.t3, next: BI.t5, k: .08 });
  sp(J.t3, J.t4, .255 * W, .19 * W, 't3', { prev: BI.t2, next: BI.t4, k: .1 });
  sp(J.t2, J.t3, .335 * W, .255 * W, 't2', { prev: BI.t1, next: BI.t3, k: .15 });
  sp(J.t1, J.t2, .43 * W, .335 * W, 't1', { prev: BI.hips, next: BI.t2, k: .2 });
  sp([0, H - .02, -1.35], [0, H - .06, -.35], .5 * W, .53 * W, 'hips', { next: BI.root, k: .3, sx: .92 });
  sp([0, H - .06, -.35], [0, H - .1, .75], .55 * W, .74 * W, 'chest', { prev: BI.root, k: .35, sx: .9 });
  sp([0, H + .02, .85], J.n1, .66 * W, nr * 1.12, 'chest', { next: BI.n1, k: .3 });
  sp(J.n1, J.n2, nr * 1.1, nr * .8, 'n1', { prev: BI.chest, next: BI.n2, k: .2 });
  sp(J.n2, J.n3, nr * .8, nr * .66, 'n2', { prev: BI.n1, next: BI.n3, k: .12 });
  sp(J.n3, J.head, nr * .66, .2 * hs + .02, 'n3', { prev: BI.n2, next: BI.head, k: .1 });
  add([0, H - .52 * W, .95], [0, H - .42 * W, .1], .2 * W, .16 * W, BI.chest, { k: .3, arc: 7.2 });      // breastbone
  add([0, H + .5 * W, .9], [0, H + .42 * W, -1.2], .11 * W, .09 * W, BI.root, { k: .25, prev: BI.chest, next: BI.hips });
  for (const S of ['L', 'R']) {
    const m = S === 'L' ? 1 : -1, b = n => BI[n + S], j = n => J[n + S], o = (q, r, k = .16) => ({ prev: q ? b(q) : undefined, next: r ? b(r) : undefined, k, limb: 1 });
    const off = (q, x, y, z) => [q[0] + x * m, q[1] + y, q[2] + z];
    // front leg: shoulder, upper arm, forearm, paw
    add(off(j('fu'), -.02, .1, -.02), off(j('fu'), .06, -.32, -.08), .3 * R, .25 * R, b('fu'), { ...o(0, 0, .24), prev: BI.chest });
    add(j('fu'), j('fl'), .25 * R, .165 * R, b('fu'), { ...o(0, 'fl', .16), prev: BI.chest });
    add(j('fl'), j('ff'), .175 * R, .105 * R, b('fl'), o('fu', 'ff', .1));
    add(off(j('fl'), 0, -.12, .06), mix3(j('fl'), j('ff'), .55), .15 * R, .1 * R, b('fl'), o(0, 0, .12));
    add(j('fl'), off(j('fl'), .02, .06, -.16), .11 * R, .05, b('fl'), o(0, 0, .1));                       // elbow
    // muscle groups that show under the hide
    add(off(j('fu'), .1, .06, .06), off(mix3(j('fu'), j('fl'), .55), .07, 0, .05), .235 * R, .11 * R, b('fu'), { ...o(0, 0, .07), prev: BI.chest });
    add(off(j('fu'), .03, -.06, -.17), off(mix3(j('fu'), j('fl'), .85), 0, 0, -.09), .22 * R, .09 * R, b('fu'), { ...o(0, 0, .07), prev: BI.chest });
    add(off(j('fu'), -.14, .52 * W, -.24), off(j('fu'), .02, .08, .02), .13 * W, .2 * W, BI.chest, { k: .12 });
    add(off(j('fl'), .06, -.02, .04), off(mix3(j('fl'), j('ff'), .5), .03, 0, .03), .135 * R, .06 * R, b('fl'), o(0, 0, .05));
    add(off(j('hu'), .13, .02, .2), off(mix3(j('hu'), j('hl'), .85), .03, 0, .08), .3 * R, .125 * R, b('hu'), { ...o(0, 0, .09), prev: BI.hips });
    add(off(j('hu'), .1, .02, -.26), off(mix3(j('hu'), j('hl'), .8), .02, 0, -.12), .28 * R, .11 * R, b('hu'), { ...o(0, 0, .08), prev: BI.hips });
    // hind leg: haunch, thigh, shin, foot
    add(off(j('hu'), 0, .1, -.06), off(j('hu'), .1, -.38, .16), .4 * R, .32 * R, b('hu'), { ...o(0, 0, .26), prev: BI.hips });
    add(j('hu'), j('hl'), .34 * R, .185 * R, b('hu'), { ...o(0, 'hl', .18), prev: BI.hips });
    add(j('hl'), j('ha'), .195 * R, .1 * R, b('hl'), o('hu', 'ha', .1));
    add(off(j('hl'), 0, -.05, -.12), mix3(j('hl'), j('ha'), .6), .16 * R, .09 * R, b('hl'), o(0, 0, .12));
    add(j('ha'), j('hf'), .1 * R, .1 * R, b('ha'), o('hl', 'hf', .07));
    for (const [n, z] of [['ff', .0], ['hf', .0]]) {
      const c = j(n), f = b(n);
      add(off(c, 0, -.03, -.02), off(c, 0, -.06, .16 * R), .125 * R, .1 * R, f, o(0, 0, .08));
      for (const t of [-1, 0, 1]) { const q = off(c, t * .1 * R, -.04, .14 * R), k = off(c, t * .17 * R, -.03, .3 * R), e = off(c, t * .21 * R, -.115, .43 * R); add(q, k, .068 * R, .058 * R, f, o(0, 0, .035)); add(k, e, .058 * R, .05 * R, f, o(0, 0, .02)); }
      add(off(c, -.06 * R, -.05, -.05), off(c, -.12 * R, -.12, -.2 * R), .06 * R, .042 * R, f, o(0, 0, .04));
    }
    // wing arm
    const wr = .5 + .5 * p.s.wing; 
    add(off(j('wa'), -.12, -.2, .02), j('wa'), .27 * wr * W, .17 * wr, b('wa'), { ...o(0, 0, .25), prev: BI.chest, next: b('wa') });
    add(j('wa'), j('wb'), .165 * wr, .1 * wr, b('wa'), { ...o(0, 'wb', .1), prev: BI.chest });
    add(j('wb'), j('wc'), .11 * wr, .075 * wr, b('wb'), o('wa', 'wc', .05));
    add(off(j('wc'), 0, 0, 0), off(j('wc'), .02, .02, .03), .1 * wr, .08 * wr, b('wc'), o('wb', 0, .06));
  }
  p.spine = spine; return a;
}

function headParts(p) {
  const { J, hs } = p, [, hy, hz] = J.head, sn = p.snout, ey = p.s.eye, a = [], A = (x, y, z) => [x * hs, hy + y * hs, hz + z * hs];
  const h = (q, r, r1, r2, o) => a.push(part(A(...q), A(...r), r1 * hs, r2 * hs, BI.head, { k: .09 * hs, ...o, k: (o?.k ?? .09) * hs }));
  const end = .36 + .72 * sn;
  h([0, .04, -.04], [0, .075, .3], .255, .235, { sx: 1.02 });
  h([0, .02, .3], [0, -.035, end], .2, .115, { sx: 1.12, k: .12 });
  h([0, .13, .3], [0, .055, end - .06], .07, .05, { k: .08 });                              // nose bridge
  h([0, -.02, end - .02], [0, -.035, end + .03], .118, .1, { sx: 1.2, k: .06 });
  for (const m of [1, -1]) {
    h([m * .15, .235, .08], [m * .205, .2, .47], .07, .05, { k: .04 }); h([m * .2, .0, .3], [m * .16, .0, .62 * sn + .1], .05, .022, { k: .045 }); h([m * .2, -.02, -.08], [m * .2, -.1, .16], .13, .09, { k: .05 });                   // brow
    h([m * .195, .19, .48], [m * .085, .1, .74 * sn + .1], .042, .022, { k: .035 });
    h([m * .17, -.03, .02], [m * .17, -.06, .3], .125, .08, { k: .1 });                     // cheek
    h([m * .065, .055, end - .02], [m * .06, .05, end + .02], .052, .045, { k: .04 });      // nostril mound
    h([m * .1, .07, end + .02], [m * .085, .06, end + .08], .024, .022, { cut: true, k: .02 });
    h([m * .27, .105, .385], [m * .215, .105, .385], .075 * ey, .07 * ey, { cut: true, k: .03 }); // socket
  }
  const last = p.spine[p.spine.length - 1]; a.push(part(last[0], last[1], last[2], last[3], BI.n3, { prev: BI.n2, next: BI.head, k: .1 * hs }));
  const lip = hy - .075 * hs, back = hz + .16 * hs;
  const jaw = [], j = (q, r, r1, r2, o) => jaw.push(part(A(...q), A(...r), r1 * hs, r2 * hs, BI.jaw, { ...o, k: (o?.k ?? .08) * hs }));
  j([0, -.1, .02], [0, -.115, .4], .15, .125, { sx: 1.25 }); j([0, -.115, .4], [0, -.105, end - .05], .125, .07, { sx: 1.25 });
  j([0, -.17, end - .16], [0, -.18, end - .08], .04, .03, { k: .08 });
  return { up: a, jaw, lip, back, A, end };
}

const cache = new Map();
/** Sculpt (or fetch) the shared geometry for one type at one stage. `detail` below 1 means a coarser mesh. */
function geometry(type, stage, detail) {
  const key = type + stage + detail; if (cache.has(key)) return cache.get(key);
  const p = plan(type, stage), { J, hs, W, H, L } = p, skin = new Skin(), horn = new Skin(), wing = new Skin();
  const parts = bodyParts(p), hd = headParts(p), { A } = hd, cell = .062 / detail;
  const mark = (x, y, z, nx, ny, nz, q) => {
    const fwd = ss(1.1, 1.9, z), under = -(ny * (1 - fwd * .4) - nz * fwd * .8), wide = z > 1.2 ? .34 : z < -1.5 ? .3 * (1 - ss(-1.5, -5, z)) + .05 : .42;
    const b = (q.limb && Math.abs(x) > .3 * W ? 0 : 1) * ss(.3, .7, under) * (1 - ss(wide * .8 * W, wide * 1.15 * W, Math.abs(x)));
    return [b, z > 1.2 ? (z + y) * .9 : z * 1.35, 0, q.limb];
  };
  sculpt(skin, parts, cell, { mark, keep: (x, y, z) => !(z > hd.back + .1 * hs && y > J.head[1] - .5 * hs), sharp: 10 });
  const soft = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25; };
  const hc = .027 * hs / Math.max(.75, detail);
  const upClip = (d, x, y, z) => z > hd.back ? soft(d, (hd.lip - y) * ss(hd.back, hd.back + .1 * hs, z) - (1 - ss(hd.back, hd.back + .1 * hs, z)), .03 * hs) : d;
  sculpt(skin, hd.up, hc, { clip: upClip, sharp: 14 / hs, keep: (x, y, z) => (z - J.head[2]) + (y - J.head[1]) > -.42 * hs,
    mark: (x, y, z, nx, ny) => [y < hd.lip + .03 * hs && ny < -.45 && z > hd.back ? 2 : 0, 0, 1, 0] });
  sculpt(skin, hd.jaw, hc, { clip: (d, x, y) => soft(d, y - (hd.lip - .012 * hs), .025 * hs), sharp: 14,
    mark: (x, y, z, nx, ny) => [y > hd.lip - .05 * hs && ny > .45 ? 2 : ny < -.3 ? .75 : .2, (z - J.head[2]) * 1.2, 1, 0] });

  // --- horns, teeth, claws, spines ---
  const one = b => () => [[BI[b], 1]], hl = p.s.horn, gem = L.crest === 'crystal';
  const cone = (pos, dir, len, r, bend, bone, o = {}) => tube(horn, arc(pos, dir, len, bend, o.n || 6), f => Math.max(.002, r * Math.pow(1 - f, o.pow ?? .75)), o.sides || 6, one(bone), { sk: [o.kind ?? 0, 0, 0, 0], flat: o.flat, ridge: o.ridge });
  for (let i = 0; i < 9; i++) for (const m of [1, -1]) {
    const f = i / 8, z = lerp(.34, hd.end + .01, f), x = lerp(.185, .085, f) * m, big = i === 7 ? 1.9 : [1.2, .5, .85, 1.45, .6, .95, .55, 0, .8][i];
    cone(A(x, -.055, z), [m * .1, -1, .05], .085 * hs * big, .02 * hs * (i === 7 ? 1.4 : 1), [0, 0, -.35], 'head', { kind: 1, n: 4, sides: 5 });
    if (i < 8) cone(A(x * .93, -.1, z + .035), [m * .12, 1, .05], .07 * hs * (i === 6 ? 1.7 : .8), .017 * hs, [0, 0, -.3], 'jaw', { kind: 1, n: 4, sides: 5 });
  }
  const tongue = arc(A(0, -.085, .16), [0, .1, 1], (hd.end - .3) * hs, [0, .35, 0], 6); tube(skin, tongue, f => .055 * hs * (1 - f * f * .85), 6, one('jaw'), { sk: [2, 0, 1, 0], flat: 1.3 });
  hornSet(L.horns, cone, A, hs, hl, wing, L);
  const R = p.s.legR * (BUILD[L.build].legR ?? 1);
  for (const S of ['L', 'R']) for (const n of ['ff', 'hf']) { const c = J[n + S], m = S === 'L' ? 1 : -1;
    for (const t of [-1, 0, 1]) cone([c[0] + t * .212 * R, c[1] - .1, c[2] + .44 * R], [t * .15, -.05, 1], .2 * R, .047 * R, [0, -1.5, 0], n + S);
    cone([c[0] - .12 * R * m, c[1] - .11, c[2] - .2 * R], [0, -.1, -1], .13 * R, .035 * R, [0, -1.2, 0], n + S); }
  crest(p, cone, horn, wing, parts);
  wings(p, wing, horn, skin);

  const g = { p, skin: skin.geometry(), horn: horn.geometry(), wing: wing.geometry(), hd };
  if (gem) { for (const k of ['horn']) { const q = g[k].toNonIndexed(); q.computeVertexNormals(); g[k] = q; } }
  g.wing.computeVertexNormals();
  g.form = TYPE[type].tier === 'form'; g.used = 0; cache.set(key, g);
  if (g.form) { const idle = [...cache].filter(([k, q]) => q.form && !q.used && q !== g); for (const [k, q] of idle.slice(0, Math.max(0, idle.length - 4))) { q.skin.dispose(); q.horn.dispose(); q.wing.dispose(); cache.delete(k); } }   // keep the last few morphs, free the rest
  return g;
}

function hornSet(kind, cone, A, hs, k, wing, L) {
  const c = (x, y, z, dir, len, r, bend, o) => { for (const m of [1, -1]) cone(A(x * m, y, z), [dir[0] * m, dir[1], dir[2]], len * hs * k, r * hs * (.5 + .5 * k), [bend[0] * m, bend[1], bend[2]], 'head', { n: 14, sides: 8, ridge: .1, ...o }); };
  const jowl = () => { c(.2, -.03, .0, [.7, -.1, -1], .32, .045, [0, .5, 0], { n: 7 }); c(.19, -.1, .1, [.7, -.45, -1], .22, .035, [0, .4, 0], { n: 6 }); };
  const small = () => { c(.15, .27, .32, [.25, .8, -.6], .16, .03, [0, 0, -.6], { n: 6 }); c(.05, .13, .78, [.1, 1, -.4], .07, .025, [0, 0, -.5], { n: 4 }); };
  switch (kind) {
    case 'sweep': c(.13, .19, .02, [.32, .55, -1], 1.05, .085, [-.1, .75, .1]); jowl(); small(); break;
    case 'antler': c(.12, .2, .06, [.55, .8, -.7], 1.05, .07, [0, .5, .3]); c(.25, .48, -.2, [.9, .5, .3], .4, .04, [0, .8, 0]); c(.36, .75, -.36, [.3, .8, -.9], .42, .038, [0, .5, 0]); c(.3, .58, -.27, [.4, .9, .5], .36, .034, [0, .3, 0]); jowl(); break;
    case 'spear': c(.12, .2, .1, [.18, .6, -1], 1.3, .062, [0, -.25, 0]); c(.17, .1, -.02, [.4, .15, -1], .8, .05, [0, .2, 0]); small(); break;
    case 'finned': c(.13, .2, .04, [.3, .35, -1], .75, .055, [0, .4, 0]); small(); for (const m of [1, -1]) frill(wing, A, m, hs, k); break;
    case 'crown': c(.07, .23, .12, [.12, 1, -.75], .75, .055, [0, .1, -.3]); c(.15, .19, .06, [.4, .75, -.85], .95, .065, [0, .35, 0]); c(.2, .08, .0, [.7, .3, -1], .7, .055, [0, .5, 0]); c(.2, -.04, .02, [.8, -.15, -1], .45, .042, [0, .5, 0]); break;
    case 'twist': c(.13, .2, .04, [.6, .55, -.8], 1.15, .072, [-1.4, .9, -.4], { ridge: .22 }); c(.19, .02, .0, [.7, 0, -1], .5, .045, [-.6, .3, 0]); small(); break;
    case 'ram': c(.15, .17, .06, [.75, .55, -.8], 1.35, .115, [.5, -2.9, 2.6], { n: 18, ridge: .16 }); jowl(); small(); break;
    case 'crystal': for (const [x, y, z, l, r] of [[.05, .26, .2, .42, .06], [.13, .22, .06, .72, .075], [.2, .1, -.02, .55, .06], [.2, -.03, .02, .34, .05]]) c(x, y, z, [x * 2.4, .75 - (.25 - y) * 2, -.9], l, r, [0, 0, 0], { n: 3, sides: 5, ridge: 0, pow: .45 }); break;
    case 'crescent': c(.14, .2, .08, [.95, .35, -.5], 1.2, .078, [-1.7, 1.9, .3], { n: 16, ridge: .05 }); jowl(); break;
    case 'plume': for (let i = 0; i < 6; i++) c(.04 + i * .032, .27 - i * .045, .08 - i * .02, [.1 + i * .13, .9 - i * .14, -.9], 1.05 - i * .1, .05, [0, -.5, -.2], { kind: 2, ridge: 0, n: 9, sides: 5, flat: 2.2, pow: .5 }); break;
    case 'divine': c(.13, .21, .08, [.42, .75, -.95], 1.5, .1, [-.35, 1.1, -.2], { n: 18, ridge: .09 }); c(.19, .13, .0, [.75, .35, -1], 1.05, .075, [-.1, 1, 0], { n: 14 }); c(.2, .0, -.02, [.8, -.05, -1], .75, .06, [0, .9, 0]); c(.17, -.12, .08, [.7, -.4, -1], .45, .045, [0, .8, 0]); c(.05, .26, .26, [.05, 1, -.55], .42, .04, [0, 0, -.5]); small(); break;
  }
}

function frill(wing, A, m, hs, k) {
  const ang = [.85, .3, -.25, -.75], base = A(.2 * m, .02, .02), rays = ang.map((a, i) => [base[0] + m * .36 * hs * k, base[1] + Math.sin(a) * .62 * hs * k, base[2] - Math.cos(a) * [.7, .85, .75, .5][i] * hs * k]);
  const b = [[BI.head, 1]];
  for (let r = 0; r < 3; r++) { const s = wing.count; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const v = j / 4, u = i / 4 * (1 - .22 * Math.sin(Math.PI * v)), q = mix3(base, mix3(rays[r], rays[r + 1], v), u); wing.vert(...q, m, 0, 0, [v, i / 4, r + 5, 0], b); } grid(wing, s, 4, 4); }
}
function grid(out, s, nu, nv) { for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = s + i * (nv + 1) + j, b = a + nv + 1; out.i.push(a, b, a + 1, a + 1, b, b + 1); } }

function crest(p, cone, horn, wing, parts) {
  const { L, J, W, tEnd } = p, k = p.s.crest, pts = [], up = (A, B) => { const dz = B[2] - A[2], dy = B[1] - A[1], l = Math.hypot(dz, dy); return dz < 0 ? [0, -dz / l, dy / l] : [0, dz / l, -dy / l]; };
  for (const [A, B, r1, r2, bone] of p.spine) { const n = Math.max(2, Math.round(Math.hypot(B[1] - A[1], B[2] - A[2]) / .2)); let u = up(A, B);
    for (let i = 0; i < n; i++) { const f = i / n, c = mix3(A, B, f), r = reachOut(parts, c, u, lerp(r1, r2, f) * .5) - .015; pts.push({ q: [0, c[1] + u[1] * r, c[2] + u[2] * r], u, bone, f }); } }
  const N = pts.length, size = i => (.35 + .65 * Math.sin(Math.PI * clamp(i / N * 1.02)) ) * (1 + .35 * ss(.55, .8, i / N)) * k;
  const each = (step, fn) => { for (let i = 1; i < N - 1; i += step) fn(pts[i], size(i), i); };
  const lean = (u, a) => [0, u[1] * (1 - a) - u[2] * a * .2, u[2] * (1 - a) - a];
  switch (L.crest) {
    case 'spike': case 'gold': each(L.dense ? 1 : 2, (a, s, i) => { cone(a.q, lean(a.u, .5), .42 * s, .062 * s + .01, [0, .3, -.6], a.bone); if (L.dense) for (const m of [1, -1]) cone([m * .2 * W, a.q[1] - .07, a.q[2]], [m * .9, .6, -.6], .27 * s, .035, [0, 0, -.4], a.bone, { n: 4 }); }); break;
    case 'plate': each(3, (a, s) => cone(a.q, lean(a.u, .28), .46 * s, .17 * s, [0, 0, -.4], a.bone, { flat: .3, sides: 8, pow: .55 })); break;
    case 'crystal': each(2, (a, s, i) => { cone(a.q, lean(a.u, .35), (i % 4 < 2 ? .5 : .3) * s, .07 * s, [0, 0, 0], a.bone, { n: 3, sides: 5, pow: .4 }); if (i % 3 === 0) for (const m of [1, -1]) cone([m * .13 * W, a.q[1] - .04, a.q[2]], [m * .7, .8, -.5], .26 * s, .045, [0, 0, 0], a.bone, { n: 3, sides: 5, pow: .4 }); }); break;
    case 'leaf': each(2, (a, s, i) => cone(a.q, lean(a.u, .55), .55 * s, .1 * s, [0, -.7, -.2], a.bone, { kind: 2, flat: i % 4 < 2 ? 1.5 : .5, sides: 6, pow: .5, n: 7 })); break;
    case 'flame': each(1, (a, s, i) => cone(a.q, lean(a.u, .45 + .15 * Math.sin(i * 2.1)), (.5 + .18 * Math.sin(i * 3.7)) * s, .06 * s, [0, .8, -.3], a.bone, { kind: 2, flat: .6, sides: 5, pow: .6, n: 7 })); break;
    case 'fin': { const s0 = wing.count; pts.forEach((a, i) => { const h = .62 * size(i) * (.82 + .18 * Math.cos(i * Math.PI)), l = lean(a.u, .35); for (let j = 0; j <= 2; j++) wing.vert(0, a.q[1] + l[1] * h * j / 2 - .03, a.q[2] + l[2] * h * j / 2, 1, 0, 0, [i % 2 ? 1 : 0, .25 + j * .37, 9, 0], [[BI[a.bone], 1]]); }); grid(wing, s0, N - 1, 2);
      each(1, (a, s, i) => { if (i % 2 === 0) cone(a.q, lean(a.u, .35), .64 * s, .024, [0, 0, 0], a.bone, { n: 3, sides: 4 }); }); }
  }
  // tail tip
  const b = 't6', [, ty, tz] = tEnd, q = [0, ty, tz + .1];
  const sheet = (rays, sc) => { for (let r = 0; r < rays.length - 1; r++) { const s = wing.count; for (let i = 0; i <= 5; i++) for (let j = 0; j <= 4; j++) { const v = j / 4, u = i / 5 * (1 - sc * Math.sin(Math.PI * v)), e = mix3(rays[r], rays[r + 1], v); wing.vert(q[0] + e[0] * u, q[1] + e[1] * u, q[2] + e[2] * u, 0, 1, 0, [v, i / 5, r + 2, 0], [[BI[b], 1]]); } grid(wing, s, 5, 4); } for (const r of rays) cone(q, r, Math.hypot(...r) * 1.02, .028, [0, 0, 0], b, { n: 4, sides: 5 }); };
  switch (L.tail) {
    case 'spade': cone(q, [0, 0, -1], .85 * k, .12, [0, 0, 0], b, { sides: 8 }); sheet([[-.05, 0, -.95 * k], [-.48 * k, 0, -.3 * k], [0, 0, .06]], -.12); sheet([[.05, 0, -.95 * k], [.48 * k, 0, -.3 * k], [0, 0, .06]], -.12); break;
    case 'club': for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 1 - 2 * (i + .5) / 14, r = Math.sqrt(1 - y * y); cone([0, ty, tz - .02], [Math.cos(a) * r, y, Math.sin(a) * r], .42 * k, .15, [0, 0, 0], b, { n: 4 }); } break;
    case 'fan': sheet([-1, -.55, 0, .55, 1].map(a => [Math.sin(a) * 1.15 * k, 0, -Math.cos(a) * 1.15 * k]), .16); break;
    case 'blade': cone(q, [0, .25, -1], 1.15 * k, .15, [0, .7, 0], b, { flat: .28, sides: 8, pow: .5, n: 9 }); cone(q, [0, -.7, -1], .5 * k, .09, [0, .2, 0], b, { flat: .3 }); break;
    case 'plume': for (let i = -3; i <= 3; i++) cone(q, [i * .16, .1 - Math.abs(i) * .03, -1], (1.75 - Math.abs(i) * .2) * k, .06, [i * .12, i % 2 ? .6 : -.5, 0], b, { kind: 2, flat: 2, sides: 5, pow: .45, n: 12 }); break;
    case 'crystal': for (let i = 0; i < 7; i++) cone(q, [Math.cos(i * 2.4) * .45, Math.sin(i * 2.4) * .45, -1], (.85 - i * .06) * k, .085, [0, 0, 0], b, { n: 3, sides: 5, pow: .4 }); break;
    case 'leaf': for (const x of [-1, 0, 1]) cone(q, [x * .7, .1, -1], (1.05 - Math.abs(x) * .3) * k, .19, [-x * .4, .4, 0], b, { kind: 2, flat: 1.6, sides: 6, pow: .5, n: 9 });
  }
}

function wings(p, wing, horn, skin) {
  const { J } = p, wr = .5 + .5 * p.s.wing;
  for (const S of ['L', 'R']) {
    const m = S === 'L' ? 1 : -1, W0 = J['wc' + S], E = J['wb' + S], A0 = J['wa' + S], tips = J['tips' + S], side = J['side' + S], bi = n => BI[n + S];
    const fing = tips.map(t => { const len = Math.hypot(t[0] - W0[0], t[1] - W0[1], t[2] - W0[2]); return u => { const q = mix3(W0, t, u); q[1] += Math.sin(Math.PI * u) * len * .085; q[2] += Math.sin(Math.PI * u) * len * .05; return q; }; });
    fing.forEach((f, i) => tube(skin, Array.from({ length: 9 }, (_, j) => f(j / 8)), u => lerp(.062, .012, u) * wr * (1 + .35 * Math.exp(-((u - .42) ** 2) * 160)), 6, () => [[bi('w' + (i + 1)), 1]], { sk: [0, 0, 1, 1] }));
    const claw = arc([W0[0], W0[1], W0[2] + .05], [m * .2, .5, 1], .36 * wr, [0, -1.4, 0], 6); tube(horn, claw, f => Math.max(.002, .055 * wr * (1 - f)), 6, () => [[bi('wc'), 1]], { sk: [0, 0, 0, 0] });
    const NU = 9, NV = 7;
    for (let r = 0; r < 3; r++) { const s = wing.count; for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
      const v = j / NV, sc = Math.sin(Math.PI * v), u = i / NU * (1 - .17 * sc), q = mix3(fing[r](u), fing[r + 1](u), v); q[1] -= sc * u * .22 * wr;
      wing.vert(...q, 0, 1, 0, [v, i / NU, r + 1, 0], [[bi('w' + (r + 1)), 1 - v], [bi('w' + (r + 2)), v]]); } grid(wing, s, NU, NV); }
    // inner membrane, from the arm down to the last finger and the flank
    { const s = wing.count, arm = v => v < .5 ? [mix3(W0, E, v * 2), [[bi('wb'), 1]]] : [mix3(E, A0, v * 2 - 1), [[bi('wa'), 1]]];
      const NW = 10; for (let i = 0; i <= NU; i++) for (let j = 0; j <= NW; j++) {
        const v = j / NW, [a, ab] = arm(v), sc = Math.sin(Math.PI * v), e = mix3(tips[3], side, v), u0 = i / NU, u = u0 * (1 - .2 * sc), q = mix3(a, e, u); q[1] -= sc * u * .28 * wr; if (v === 0) { const z = fing[3](u0); q[0] = z[0]; q[1] = z[1]; q[2] = z[2]; }
        const w = new Map(), put = (b, x) => x > 0 && w.set(b, (w.get(b) || 0) + x); put(ab[0][0], (1 - u) * (v === 0 ? 0 : 1)); put(bi('w4'), v === 0 ? 1 : u * (1 - v)); put(BI.root, u * v);
        wing.vert(...q, 0, 1, 0, [v, u0, 4, 0], [...w]); } grid(wing, s, NU, NW); }
    // the small sail in front of the elbow
    { const s = wing.count; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 6; j++) { const v = j / 6, a = v < .5 ? mix3(A0, E, v * 2) : mix3(E, W0, v * 2 - 1), c = mix3(A0, W0, v), q = mix3(a, c, i / 4 * .8); wing.vert(...q, 0, 1, 0, [v, .1 + i * .08, 5, 0], [[bi('wa'), 1 - v], [bi('wb'), v]]); } grid(wing, s, 4, 6); }
  }
}

// ---------- the living dragon ----------
const eyeGeo = new THREE.SphereGeometry(1, 20, 14), lidGeo = new THREE.SphereGeometry(1.09, 18, 8, 0, Math.PI * 2, 0, Math.PI * .5);
{ const p = eyeGeo.attributes.position, uv = eyeGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, .5 + p.getX(i) * .55, p.getZ(i) > 0 ? .5 + p.getY(i) * .55 : 0); }

/** The owner's upgraded guns are plated in gold; the store edition keeps plain steel. */
const PLATE = c => STORE ? c : 0xe2a836;
export class Dragon {
  constructor(type, stage, { detail = 1, shadow = true } = {}) {
    this.type = type; this.stage = stage; const g = this.shape = geometry(type, stage, detail), p = g.p; g.used++; this.plan = p; const L = p.L;
    this.group = new THREE.Group(); this.body = new THREE.Group(); this.group.add(this.body); this.body.scale.setScalar(p.scale); this.scale = p.scale;
    this.bones = NAMES.map(n => { const b = new THREE.Bone(); b.name = n; return b; }); this.b = Object.fromEntries(NAMES.map((n, i) => [n, this.bones[i]])); this.rest = {};
    for (const n of NAMES) { const q = p.J[n], par = p.P[n], o = par ? p.J[par] : [0, 0, 0]; this.b[n].position.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]); this.rest[n] = this.b[n].position.clone(); if (par) this.b[par].add(this.b[n]); }
    this.body.add(this.b.root); this.body.updateMatrixWorld(true);
    // inverse bind matrices from rest positions, so the pose at creation does not matter
    const inv = NAMES.map(n => new THREE.Matrix4().makeTranslation(-p.J[n][0], -p.J[n][1], -p.J[n][2])); this.skeleton = new THREE.Skeleton(this.bones, inv);
    this.mats = [skinMaterial(L), hornMaterial(L), wingMaterial(L)];
    this.meshes = [g.skin, g.horn, g.wing].map((q, i) => { const m = new THREE.SkinnedMesh(q, this.mats[i]); m.bind(this.skeleton, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = i === 0; this.body.add(m); return m; });
    const hs = p.hs, er = .073 * hs * p.s.eye, em = this.eyeMat = new THREE.MeshStandardMaterial({ map: eyeTexture(L.eye), emissiveMap: eyeTexture(L.eye), emissive: 0xffffff, emissiveIntensity: .3, roughness: .03, metalness: 0 });
    const lm = new THREE.MeshStandardMaterial({ color: col(L.base).lerp(col(L.dark), .55), roughness: .6 }); this.mats.push(em, lm); this.lids = [];
    for (const m of [1, -1]) { const e = new THREE.Group(); e.position.set(m * .181 * hs, .108 * hs, .385 * hs); e.scale.setScalar(er); e.rotation.y = m * 1.12; const ball = new THREE.Mesh(eyeGeo, em), lid = new THREE.Mesh(lidGeo, lm); ball.rotation.y = -m * .12; e.add(ball, lid); this.lids.push([lid, m]); this.b.head.add(e); }
    this.mouth = new THREE.Object3D(); this.mouth.position.set(0, -.1 * hs, (g.hd.end + .12) * hs); this.b.head.add(this.mouth);
    if (TYPE[type].look.halo) this.addHalo(hs, TYPE[type].look.halo); if (type === 'divine') this.addHalo(hs); if (!STORE && TYPE[type].tier === 'god') this.addRailgun(hs, g.hd.end); if (!STORE && type === 'robogod') this.addRobot(hs, g.hd.end);
    this.height = (p.J.head[1] + .4 * hs) * p.scale; this.radius = 1.55 * p.scale * (type === 'divine' ? 1.05 : 1); this.reach = p.J.head[2] * p.scale;
    this.phase = Math.random() * 9; this.gait = 0; this.speed = 0; this.turn = 0; this.sprd = 0; this.jawT = 0; this.jaw = 0; this.act = null; this.dead = 0; this.guard = 0; this.flash = 0; this.charge = 0; this.lookY = 0; this.lookP = 0; this.battle = 0; this.air = 0; this.wing = 0; this.effort = 0; this.blink = 2;
  }
  /** A form past Ancient: new colours in scales, wings and horns, glowing crystals along the back, and from the third form a ring of light. */
  evolve(n) {
    const E = EVO[n - 1]; if (!E) return; const [s, h, w] = this.mats.map(m => m.userData.u), to = (u, c, k) => u.value.lerp(col(c), k), hs = this.plan.hs;
    to(s.uBase, E.base, .72); to(s.uDark, E.dark, .7); to(s.uBelly, E.a, .45); to(s.uGlow, E.a, .85); s.uRim.value = col(E.a); s.uAmt.value = Math.max(s.uAmt.value, .5 + n * .2); to(h.uBase, E.a, .6); to(h.uGlow, E.a, .85); to(h.uTip, E.a, .7); h.uAmt.value = Math.max(h.uAmt.value, .6); to(w.uA, E.b, .7); to(w.uB, E.a, .65); to(w.uD, E.dark, .6); to(w.uGlow, E.a, .85); w.uAmt.value = Math.max(w.uAmt.value, .5 + n * .15);
    const gem = new THREE.MeshStandardMaterial({ color: E.b, emissive: E.a, emissiveIntensity: .55, roughness: .08, metalness: .1, flatShading: true }); this.mats.push(gem);
    const shard = (bone, x, y, z, l, rx, rz) => { const m = new THREE.Mesh(new THREE.ConeGeometry(l * .17, l, 5).translate(0, l * .4, 0), gem); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; this.b[bone].add(m); }, { H, W, J } = this.plan, k = .7 + n * .16;
    for (const m of [1, -1]) { for (let i = 0; i < 1 + n; i++) shard('chest', m * (.34 + i * .06) * W, H + .42 * W - J.chest[1], .3 - i * .3, (.62 - i * .07) * k, -.35 - i * .08, -m * (.45 + i * .1)); shard('hips', m * .3 * W, H + .4 * W - J.hips[1], -.1, .5 * k, -.6, -m * .5); }
    for (let i = 1; i <= 5; i++) shard('t' + i, 0, .16 * (1.2 - i * .12), 0, (.42 - i * .045) * k, -.75, 0); if (n > 1) for (let i = 0; i < 5; i++) { const a = (i - 2) * .42; shard('head', Math.sin(a) * .2 * hs, .3 * hs, -.05 * hs, (.42 - Math.abs(i - 2) * .07) * hs * k, -.55, -a); }
    if (n > 2 && !this.halo) this.addHalo(hs, E.a);
  }
  /** Swap to a lighter body for dragons far away, or back with null. The skeleton stays, so nothing jumps. */
  lod(detail, shadow) {
    if (this.lodNow !== detail) { this.lodNow = detail; const g = detail ? geometry(this.type, this.stage, detail) : this.shape; [g.skin, g.horn, g.wing].forEach((q, i) => this.meshes[i].geometry = q); for (const [lid] of this.lids) lid.parent.visible = !detail; }
    if (this.shade !== shadow) { this.shade = shadow; for (const m of this.meshes) m.castShadow = shadow; }
  }
  addHalo(hs, color) {
    const g = this.halo = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: color ?? 0xffc040, metalness: 1, roughness: .15, emissive: color ?? 0xffb030, emissiveIntensity: 1.5 });
    g.add(new THREE.Mesh(new THREE.TorusGeometry(.62 * hs, .028 * hs, 10, 64), gold), new THREE.Mesh(new THREE.TorusGeometry(.74 * hs, .012 * hs, 8, 64), gold));
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, l = i % 2 ? .12 : .24, c = new THREE.Mesh(new THREE.ConeGeometry(.026 * hs, l * hs, 5), gold); c.position.set(Math.cos(a) * (.76 + l / 2) * hs, Math.sin(a) * (.76 + l / 2) * hs, 0); c.rotation.z = a - Math.PI / 2; g.add(c); }
    g.position.set(0, .62 * hs, -.42 * hs); g.rotation.x = -.42; this.mats.push(gold); this.b.head.add(g);
  }
  /** The orbital railgun: twin rails and golden coils, held between the jaws. It slides forward to fire. */
  addRobot(hs, end) {
    const { J, W } = this.plan, b = this.b, std = (color, o) => { const m = new THREE.MeshStandardMaterial({ color, ...o }); this.mats.push(m); return m; }, steel = std(0xb8c4ce, { metalness: .85, roughness: .24 }), dark = std(0x20272e, { metalness: .75, roughness: .4 }), lit = std(0x083038, { emissive: 0x18c8f0, emissiveIntensity: .75, roughness: .2 }), red = std(0x380604, { emissive: 0xff2a14, emissiveIntensity: 1.8, roughness: .2 });
    const put = (to, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; b[to].add(o); return o; }, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Z = V3(0, 0, 1), v = q => V3(...q);
    // steel collars around the neck and tail, fitted to the body: measure the skin in a thin slice at each joint
    const pos = this.shape.skin.attributes.position, p = V3(), q = V3(), chain = ['n1', 'n2', 'n3', 'head'], tail = ['t1', 't2', 't3', 't4', 't5', 't6'];
    const collar = (at, dir, bone, w) => { const near = []; for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).sub(at); const a = p.dot(dir); if (Math.abs(a) < .07 && p.lengthSq() < 1.4) { q.copy(p).addScaledVector(dir, -a); near.push(q.clone()); } } if (near.length < 8) return;
      const c = V3(); for (const n of near) c.add(n); c.divideScalar(near.length); const r = near.map(n => n.distanceTo(c)).sort((x, y) => x - y)[near.length * .8 | 0], o = at.clone().add(c).sub(v(J[bone])), ring = new THREE.Group(); for (const [R, t, m] of [[r * 1.06, r * .13, steel], [r * 1.17, r * .045, lit]]) { const k = new THREE.Mesh(new THREE.TorusGeometry(R, t, 10, 36), m); k.scale.z = w; k.castShadow = true; ring.add(k); } ring.position.copy(o); ring.quaternion.setFromUnitVectors(Z, dir); b[bone].add(ring); };
    for (const L of [chain, tail]) for (let i = 0; i < L.length - 1; i++) { const s = v(J[L[i]]), e = v(J[L[i + 1]]), d = e.clone().sub(s).normalize(); for (const f of L === tail ? [.5] : [.3, .8]) collar(s.clone().lerp(e, f), d, L[i], 1.7); }
    // the reactor in the chest, joints with glowing hubs, and shoulder armour
    const disc = (r, h) => new THREE.CylinderGeometry(r, r, h, 28), front = put('chest', disc(.3 * W, .16).rotateX(Math.PI / 2), dark, 0, -.26, .98 + .12 * W); put('chest', new THREE.TorusGeometry(.3 * W, .055, 12, 36), steel, 0, front.position.y, front.position.z + .08); put('chest', new THREE.SphereGeometry(.2 * W, 24, 16), lit, 0, front.position.y, front.position.z + .05);
    for (const [S, m] of [['L', 1], ['R', -1]]) {
      for (const [n, r] of [['fu', .25], ['fl', .16], ['hu', .3], ['hl', .2], ['ha', .13]]) { const x = m * (n[1] === 'u' ? .17 * W : .1); put(n + S, disc(r, .14).rotateZ(Math.PI / 2), steel, x, 0, 0); put(n + S, disc(r * .62, .17).rotateZ(Math.PI / 2), dark, x + m * .01, 0, 0); put(n + S, disc(r * .34, .2).rotateZ(Math.PI / 2), lit, x + m * .015, 0, 0); }
      for (const [n, r] of [['wa', .2], ['wb', .15], ['wc', .13]]) { put(n + S, new THREE.SphereGeometry(r, 20, 14), steel); put(n + S, new THREE.TorusGeometry(r * 1.02, r * .16, 8, 24), lit); }
      const horn = put('head', new THREE.CylinderGeometry(.012 * hs, .02 * hs, .55 * hs, 8), steel, m * .2 * hs, .42 * hs, -.12 * hs); horn.rotation.set(-.35, 0, -m * .3); put('head', new THREE.SphereGeometry(.045 * hs, 14, 10), red, m * .28 * hs, .68 * hs, -.215 * hs);
      put('head', disc(.13 * hs, .07 * hs).rotateZ(Math.PI / 2), steel, m * .26 * hs, .02 * hs, .08 * hs); put('head', disc(.07 * hs, .09 * hs).rotateZ(Math.PI / 2), lit, m * .265 * hs, .02 * hs, .08 * hs);
    }
    // a red visor over each eye, joined by a bridge across the nose
    this.eyeMat.emissiveIntensity = .8; for (const m of [1, -1]) { const f = new THREE.Group(); f.position.set(m * .2 * hs, .115 * hs, .4 * hs); f.rotation.y = m * .3; const bar = new THREE.CapsuleGeometry(.05 * hs, .24 * hs, 6, 16).rotateX(Math.PI / 2), rim = new THREE.CapsuleGeometry(.066 * hs, .27 * hs, 6, 16).rotateX(Math.PI / 2); const a = new THREE.Mesh(rim, dark), c = new THREE.Mesh(bar, red); a.scale.x = .55; c.position.x = m * .03 * hs; c.scale.x = .55; a.castShadow = true; f.add(a, c); b.head.add(f); }
  }
  addRailgun(hs, end) {
    const g = this.gun = new THREE.Group(), slide = this.gunSlide = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x38424c, metalness: .95, roughness: .3 }), gold = new THREE.MeshStandardMaterial({ color: 0xffb938, metalness: 1, roughness: .22 }), core = this.gunCore = new THREE.MeshStandardMaterial({ color: 0x0a3040, emissive: 0x48d8ff, emissiveIntensity: 1.2, roughness: .3 });
    const L = end * .95 * hs, put = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; slide.add(m); return m; }, r = .05 * hs;
    for (const m of [1, -1]) { put(new THREE.BoxGeometry(r * .55, r * 1.5, L), steel, m * r * .85, 0, L / 2); put(new THREE.BoxGeometry(r * .3, r * .4, L * .98), gold, m * r * 1.2, r * .5, L / 2); put(new THREE.ConeGeometry(r * .55, r * 4, 4).rotateX(Math.PI / 2), steel, m * r * .95, 0, L + r * 1.8); }
    put(new THREE.CylinderGeometry(r * .42, r * .42, L * 1.02, 12).rotateX(Math.PI / 2), core, 0, 0, L / 2);
    this.coils = []; for (let i = 0; i < 7; i++) { const c = put(new THREE.TorusGeometry(r * (1.45 - i * .04), r * .2, 8, 24), i % 2 ? steel : gold, 0, 0, L * (.42 + i * .092)); this.coils.push(c); }
    g.position.set(0, -.085 * hs, .1 * hs); g.add(slide); this.b.head.add(g); this.mats.push(steel, gold, core); this.gunOut = 0; this.gunHeat = 0; this.gunRest = .34 * hs; this.gunReach = .5 * hs; this.mouth.position.set(0, 0, L + r * 4); slide.add(this.mouth);
  }
  /** A six-barrel minigun on a saddle between the wings, set to one side so it fires past the neck. */
  addBoosters() {
    const { H, W } = this.plan, k = .5 + .5 * Math.min(1.4, W), G = this.jets = new THREE.Group(), mat = (color, o) => { const m = new THREE.MeshStandardMaterial({ color, ...o }); this.mats.push(m); return m; }, shell = mat(0xe9edf0, { metalness: .4, roughness: .25 }), red = mat(0xd02818, { metalness: .3, roughness: .35 }), dark = mat(0x1c2026, { metalness: .8, roughness: .45 }); this.flames = [];
    const glow = (c, o) => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false }); this.mats.push(m); return m; }, outer = glow(0x2a78ff, .55), inner = glow(0xc8f0ff, .85);
    for (const s of [1, -1]) {
      const R = new THREE.Group(), put = (geo, m, x = 0, y = 0, z = 0, to = R) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = m !== outer && m !== inner; to.add(o); return o; }, tube = (a, b, l) => new THREE.CylinderGeometry(a, b, l, 24).rotateX(Math.PI / 2);
      put(tube(.2, .2, 1.15), shell); put(new THREE.ConeGeometry(.2, .5, 24).rotateX(Math.PI / 2), red, 0, 0, .82); for (const z of [-.3, .35]) put(tube(.215, .215, .1), red, 0, 0, z); put(tube(.13, .24, .28), dark, 0, 0, -.7); put(new THREE.BoxGeometry(.5, .09, .3), dark, -s * .34, 0, .05);
      for (const a of [0, 2.1, 4.2]) { const f = put(new THREE.BoxGeometry(.035, .34, .36), red, Math.sin(a) * -.3 * s, Math.cos(a) * .3, -.42); f.rotation.z = Math.sin(a) ? Math.atan2(.3 * s * Math.sin(a), .3 * Math.cos(a)) : 0; }
      const F = new THREE.Group(); F.position.z = -.82; R.add(F); for (const [m, r, l] of [[outer, .22, 2.6], [inner, .12, 1.5]]) put(new THREE.ConeGeometry(r, l, 18, 1, true).rotateX(-Math.PI / 2), m, 0, 0, -l / 2, F); this.flames.push(F);
      R.position.set(s * (.62 * W + .3 * k), .12 * W, 0); R.scale.setScalar(k); G.add(R);
    }
    G.position.set(0, H - this.plan.J.chest[1], -.75); G.visible = false; this.b.chest.add(G);
  }
  /** `out` 0 to 1 folds the boosters out; `burn` 0 to 1 is the flame. */
  boost(out, burn) { if (!this.jets) return; this.jets.visible = out > .02; if (!this.jets.visible) return; for (const r of this.jets.children) r.scale.setScalar((.5 + .5 * Math.min(1.4, this.plan.W)) * out); for (const f of this.flames) { f.visible = burn > .02; f.scale.set(.8 + .2 * burn, .8 + .2 * burn, Math.max(.01, burn * (.85 + .15 * Math.sin(this.phase * 40)))); } }
  addMinigun() {
    const { H, W } = this.plan, k = .55 + .45 * Math.min(1, W), G = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: PLATE(0x59626b), metalness: .95, roughness: .32 }), dark = new THREE.MeshStandardMaterial({ color: 0x1d2226, metalness: .8, roughness: .5 }), brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: .28 }), leather = new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: .85 });
    const hot = this.barrelMat = new THREE.MeshStandardMaterial({ color: 0x4a5259, metalness: .95, roughness: .3, emissive: 0xff4010, emissiveIntensity: 0 }); this.mats.push(steel, dark, brass, leather, hot);
    const put = (to, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; to.add(m); return m; }, cyl = (r, l, n = 18, r2 = r) => new THREE.CylinderGeometry(r, r2, l, n).rotateX(Math.PI / 2);
    const top = .60 * W, chest = this.plan.J.chest; G.position.set(0, H - chest[1], -.42);      // chest-bone space; the saddle sits behind the wing roots
    const strap = put(G, new THREE.TorusGeometry(1, .05, 8, 48), leather, 0, -.09, 0); strap.scale.set(.63 * W, .69 * W, 1.3);
    put(G, new THREE.BoxGeometry(.62 * k, .1, .62), leather, 0, top, 0); put(G, new THREE.BoxGeometry(.5 * k, .07, .5), dark, 0, top + .08, 0);
    const base = [.3 * k, top + .1, .02]; put(G, new THREE.CylinderGeometry(.09, .15, .72, 14), steel, base[0], base[1] + .34, base[2]);
    const box = put(G, new THREE.BoxGeometry(.3, .34, .46), dark, -.24 * k, top + .28, -.02); for (const z of [-.13, .13]) put(box, new THREE.BoxGeometry(.32, .36, .04), brass, 0, 0, z);
    for (let i = 0; i <= 12; i++) { const f = i / 12, m = put(G, cyl(.022, .17, 8), brass, -.1 * k + f * (base[0] - .02 + .1 * k), top + .46 + Math.sin(f * Math.PI) * .16 + f * .44, .0); m.rotation.y = .15; }   // ammunition belt
    const T = this.turret = new THREE.Group(); T.position.set(base[0], base[1] + .86, base[2]); T.scale.setScalar(1.45); T.rotation.order = 'YXZ'; G.add(T);
    put(T, cyl(.15, .46), steel, 0, 0, -.06); put(T, cyl(.11, .2, 18, .15), dark, 0, 0, -.38); put(T, new THREE.BoxGeometry(.1, .1, .34), dark, 0, .17, -.08); for (const m of [1, -1]) put(T, new THREE.BoxGeometry(.05, .26, .16), steel, m * .17, -.06, 0);
    const B = this.barrels = new THREE.Group(); B.position.z = .17; T.add(B); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; put(B, cyl(.026, 1.15, 10), hot, Math.cos(a) * .082, Math.sin(a) * .082, .575); } for (const z of [.1, .55, 1.08]) put(B, cyl(.122, .05, 22), z > 1 ? brass : steel, 0, 0, z); put(B, cyl(.03, 1.1, 8), dark, 0, 0, .55);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.z = 1.4; T.add(this.muzzle); this.spin = 0; this.b.chest.add(G);
    // the Titan Cannon, on the other side of the saddle
    const glow = this.titanMat = new THREE.MeshStandardMaterial({ color: 0x0c2a3a, emissive: 0x38c8ff, emissiveIntensity: .7, roughness: .3 }); this.mats.push(glow); const C = this.titan = new THREE.Group(), cx = -.42 * k; C.position.set(cx, top + 1.1, .02); C.scale.setScalar(1.45); C.rotation.order = 'YXZ'; G.add(C);
    put(G, new THREE.CylinderGeometry(.11, .17, .95, 14), steel, cx, top + .55, .02); put(C, cyl(.2, .62, 8), dark, 0, 0, -.1); put(C, cyl(.15, .16, 8, .2), steel, 0, 0, .29); put(C, cyl(.12, 1.25, 20, .15), steel, 0, 0, .95); for (const m of [1, -1]) put(C, new THREE.BoxGeometry(.05, .14, 1.15), dark, m * .15, 0, .85);
    for (let i = 0; i < 4; i++) put(C, new THREE.TorusGeometry(.165, .026, 8, 24), glow, 0, 0, .5 + i * .27); put(C, cyl(.19, .2, 8, .15), dark, 0, 0, 1.62); put(C, cyl(.11, .02), glow, 0, 0, 1.725); for (const m of [1, -1]) put(C, new THREE.BoxGeometry(.03, .1, .4), glow, m * .19, .05, -.1);
    this.titanMuzzle = new THREE.Object3D(); this.titanMuzzle.position.z = 1.8; C.add(this.titanMuzzle);
  }
  /** A plasma sniper rifle clamped near the end of the tail, on a pivot so it can point anywhere while the tail moves. */
  addSniper() {
    const k = .8 + .2 * this.plan.W, G = this.rifle = new THREE.Group(), R = new THREE.Group(), mat = (color, metalness, roughness, extra) => { const m = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra }); this.mats.push(m); return m; };
    const steel = mat(PLATE(0x56606a), .95, .3), dark = mat(0x1a1f23, .7, .5), glow = this.rifleMat = mat(0x06281a, .2, .3, { emissive: 0x30ff9a, emissiveIntensity: .9 });
    const put = (geo, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; R.add(q); return q; }, cyl = (r, l, n = 18, r2 = r) => new THREE.CylinderGeometry(r, r2, l, n).rotateX(Math.PI / 2), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    put(box(.15, .2, .8), dark, 0, 0, 0); put(box(.1, .15, .5), dark, 0, -.05, -.6); put(box(.12, .3, .1), dark, 0, -.07, -.87); put(box(.09, .28, .16), dark, 0, -.2, -.12).rotation.x = .3; put(box(.1, .22, .2), glow, 0, -.17, .18);
    put(cyl(.045, 1.7), steel, 0, .02, 1.2); put(cyl(.075, .5), dark, 0, .02, .62); for (let i = 0; i < 5; i++) put(new THREE.TorusGeometry(.068, .014, 8, 20), glow, 0, .02, .98 + i * .2); put(cyl(.085, .24, 8), dark, 0, .02, 2.1); put(cyl(.05, .02), glow, 0, .02, 2.225);
    put(cyl(.065, .5), dark, 0, .22, .02); put(cyl(.095, .14, 18, .065), dark, 0, .22, .33); put(cyl(.082, .015), glow, 0, .22, .405); for (const z of [-.12, .15]) put(box(.05, .1, .05), steel, 0, .13, z);
    put(new THREE.CylinderGeometry(.05, .07, .34, 12), steel, 0, -.22, .02); R.position.y = .42; this.rifleTip = new THREE.Object3D(); this.rifleTip.position.set(0, .02, 2.3); R.add(this.rifleTip);
    const clamp_ = new THREE.Mesh(new THREE.TorusGeometry(.17, .05, 8, 24), dark); clamp_.scale.setScalar(k); this.b.t4.add(clamp_); G.add(R); G.scale.setScalar(k * 1.15); this.b.t4.add(G); this.rifleAt = null; this.sting = this.stingTo = 0;
  }
  /** Point the rifle at a world position; `raise` (0 to 1) curls the tail over the back to clear the body. */
  aimRifle(dt, target, raise, charge) {
    if (!this.rifle) return; this.stingTo = raise; if (!this.rifleAt) this.rifleAt = target.clone(); this.rifleAt.lerp(target, 1 - Math.exp(-dt * 16)); this.rifle.lookAt(this.rifleAt); this.rifleMat.emissiveIntensity = .9 + charge * 6;
  }
  /** A twin-barrelled heavy machine gun strapped to the top of the head, on a swivel. */
  addSlayer() {
    const hs = this.plan.hs, G = this.slayer = new THREE.Group(), mat = (color, metalness, roughness, extra) => { const m = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra }); this.mats.push(m); return m; };
    const steel = mat(PLATE(0x6a737a), .95, .3), dark = mat(0x1c2023, .75, .45), brass = mat(0xc89038, 1, .3), hot = this.slayerHot = mat(0x201008, .6, .4, { emissive: 0xff5a18, emissiveIntensity: 0 });
    const put = (geo, m, x = 0, y = 0, z = 0, to = G) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; to.add(q); return q; }, cyl = (r, l, n = 16) => new THREE.CylinderGeometry(r, r, l, n).rotateX(Math.PI / 2), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    put(box(.3, .2, .62), dark, 0, .16, -.05); put(box(.2, .05, .4), steel, 0, .28, -.05); put(box(.05, .1, .04), dark, 0, .34, .1); put(box(.16, .2, .3), brass, -.24, .12, -.02); for (let i = 0; i < 5; i++) put(cyl(.022, .16, 8), brass, -.16 + i * .012, .27, -.14 + i * .055).rotation.y = Math.PI / 2;
    for (const x of [-.085, .085]) { put(cyl(.034, .95), steel, x, .17, .68); put(cyl(.056, .46), dark, x, .17, .5); for (let i = 0; i < 4; i++) put(new THREE.TorusGeometry(.057, .009, 6, 16), steel, x, .17, .34 + i * .11); put(cyl(.052, .13, 8), hot, x, .17, 1.18); }
    this.slayerTip = new THREE.Object3D(); this.slayerTip.position.set(0, .17, 1.26); G.add(this.slayerTip); const base = new THREE.Group(); put(new THREE.CylinderGeometry(.09, .15, .16, 16), dark, 0, 0, 0, base); put(new THREE.TorusGeometry(.15, .03, 8, 20).rotateX(Math.PI / 2), steel, 0, -.05, 0, base);
    base.scale.setScalar(hs); base.position.set(0, .4 * hs, -.02 * hs); G.scale.setScalar(hs); G.position.copy(base.position); this.b.head.add(base, G); this.slayerAt = null; this.slayerHeat = 0;
  }
  aimSlayer(dt, target, firing) {
    if (!this.slayer) return; if (!this.slayerAt) this.slayerAt = target.clone(); this.slayerAt.lerp(target, 1 - Math.exp(-dt * 18)); this.slayer.lookAt(this.slayerAt); this.slayerHeat += ((firing ? 1 : 0) - this.slayerHeat) * Math.min(1, dt * 2); this.slayerHot.emissiveIntensity = this.slayerHeat * 3;
  }
  /** An AK-47 strapped to the outside of the left forearm: wooden furniture, gas tube, curved magazine, and a glowing barrel. */
  addAK() {
    const J = this.plan.J, k = .92 + .08 * this.plan.W, G = this.ak = new THREE.Group(), R = new THREE.Group(), mat = (color, metalness, roughness, extra) => { const m = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra }); this.mats.push(m); return m; };
    const steel = mat(PLATE(0x2a2d31), .85, .38), wood = mat(0x9a4c1c, .05, .45), dark = mat(0x15171a, .6, .5), hot = this.akMat = mat(0x402004, .2, .3, { emissive: 0xffa820, emissiveIntensity: .8 });
    const put = (geo, m, x = 0, y = 0, z = 0, rx = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.x = rx; q.castShadow = true; R.add(q); return q; }, cyl = (r, l, n = 16) => new THREE.CylinderGeometry(r, r, l, n).rotateX(Math.PI / 2), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    // side profiles, drawn as (forward, up) and given thickness
    const side = (pts, t) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); return new THREE.ExtrudeGeometry(s, { depth: t - .02, bevelSize: .012, bevelThickness: .01, bevelSegments: 2 }).translate(0, 0, -(t - .02) / 2).rotateY(-Math.PI / 2); };
    put(side([[-.34, -.06], [.34, -.06], [.34, .06], [.28, .1], [-.28, .1], [-.34, .04]], .1), steel); put(side([[-.34, .05], [-.34, -.07], [-1, -.24], [-1.04, .0], [-.6, .03]], .085), wood); put(box(.09, .25, .03), dark, 0, -.12, -1.03, -.1);
    put(side([[-.2, -.06], [-.09, -.06], [-.16, -.36], [-.27, -.34]], .075), wood); put(new THREE.TorusGeometry(.055, .011, 8, 18).rotateY(Math.PI / 2), steel, 0, -.1, -.03);
    const mag = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * .75; mag.push([.06 + .62 * (1 - Math.cos(a)), -.05 - .62 * Math.sin(a)]); } for (let i = 8; i >= 0; i--) { const a = i / 8 * .75; mag.push([.22 + .48 * (1 - Math.cos(a)), -.05 - .5 * Math.sin(a)]); } put(side(mag, .07), steel);
    put(side([[.34, -.055], [.8, -.045], [.8, .03], [.34, .04]], .11), wood); put(side([[.38, .06], [.78, .06], [.78, .12], [.38, .13]], .08), wood); put(cyl(.03, .34), steel, 0, .09, .93); put(cyl(.03, .95), steel, 0, 0, 1.2); put(box(.03, .15, .05), steel, 0, .09, 1.46); put(box(.05, .05, .07), steel, 0, .13, .3); put(box(.14, .025, .06), steel, -.04, .03, .12);
    for (let i = 0; i < 4; i++) put(new THREE.TorusGeometry(.05, .014, 8, 20), hot, 0, 0, 1.08 + i * .1); put(cyl(.05, .17, 10), steel, 0, 0, 1.72); put(cyl(.034, .02), hot, 0, 0, 1.81);
    this.akTip = new THREE.Object3D(); this.akTip.position.set(0, 0, 1.86); R.add(this.akTip); G.add(R); G.scale.setScalar(k); const f = J.flL, h = J.ffL, d = [0, 1, 2].map(i => (h[i] - f[i]) * .5); G.position.set(d[0] + .3, d[1] + .1, d[2]); this.b.flL.add(G);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(.17, .04, 8, 22).rotateX(Math.PI / 2), dark); strap.position.set(...d); this.b.flL.add(strap); this.akAim = null; this.akUp = this.akTo = 0;
  }
  /** `charge` is 0 at rest and 1 at full power; `kick` pushes the gun back while the laser runs. */
  aimAK(dt, target, up, charge, kick) {
    if (!this.ak) return; this.akTo = up ? 1 : 0; if (!this.akAim) this.akAim = target.clone(); this.akAim.lerp(target, 1 - Math.exp(-dt * 16)); this.ak.lookAt(this.akAim); this.ak.children[0].position.z = -.14 * kick * (1 + .25 * Math.sin(this.phase * 60)); this.akMat.emissiveIntensity = .8 + charge * 6;
  }
  /** A laser pistol strapped to the outside of the right forearm. The arm lifts to fire it. */
  addPistol() {
    const J = this.plan.J, k = 1.15 + .1 * this.plan.W, G = this.pistol = new THREE.Group(), R = new THREE.Group(), mat = (color, metalness, roughness, extra) => { const m = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra }); this.mats.push(m); return m; };
    const white = mat(PLATE(0xe4e8ec), .35, .28), dark = mat(0x1b1f25, .7, .4), red = this.pistolMat = mat(0x300406, .2, .3, { emissive: 0xff2030, emissiveIntensity: 1.3 });
    const put = (geo, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = true; R.add(q); return q; }, cyl = (r, l, r2 = r, n = 20) => new THREE.CylinderGeometry(r, r2, l, n).rotateX(Math.PI / 2), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
    put(new THREE.CapsuleGeometry(.1, .36, 8, 20).rotateX(Math.PI / 2), white, 0, .06, .02); put(box(.07, .05, .4), dark, 0, .16, 0); put(box(.05, .06, .05), red, 0, .2, .14); put(box(.1, .3, .15), dark, 0, -.12, -.12).rotation.x = .28; put(new THREE.TorusGeometry(.065, .014, 8, 18).rotateY(Math.PI / 2), dark, 0, -.06, .05);
    put(cyl(.045, .42), dark, 0, .06, .42); for (let i = 0; i < 3; i++) put(new THREE.TorusGeometry(.075 - i * .01, .018, 10, 22), red, 0, .06, .32 + i * .1); put(cyl(.04, .1, .075), white, 0, .06, .66); put(new THREE.SphereGeometry(.036, 14, 10), red, 0, .06, .71); put(box(.215, .04, .22), red, 0, .06, -.02);
    this.pistolTip = new THREE.Object3D(); this.pistolTip.position.set(0, .06, .76); R.add(this.pistolTip); G.add(R); G.scale.setScalar(k); const f = J.flR, h = J.ffR, d = [0, 1, 2].map(i => (h[i] - f[i]) * .5); G.position.set(d[0] - .3, d[1], d[2] + .05); this.b.flR.add(G);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(.17, .04, 8, 22).rotateX(Math.PI / 2), dark); strap.position.set(d[0], d[1], d[2]); this.b.flR.add(strap); this.pistolAt = null; this.armUp = this.armTo = this.pistolKick = 0;
  }
  aimPistol(dt, target, up) {
    if (!this.pistol) return; this.armTo = up ? 1 : 0; if (!this.pistolAt) this.pistolAt = target.clone(); this.pistolAt.lerp(target, 1 - Math.exp(-dt * 20)); this.pistol.lookAt(this.pistolAt); this.pistolKick *= Math.exp(-dt * 12); this.pistol.children[0].position.z = -.16 * this.pistolKick; this.pistol.children[0].rotation.x = -.35 * this.pistolKick; this.pistolMat.emissiveIntensity = 1.3 + 5 * this.pistolKick;
  }
  /** Turn the minigun toward a world point (or straight ahead), spin the barrels, and show their heat. */
  aimGun(dt, target, firing, heat, charge = 0, kick = 0) {
    if (!this.turret) return; const T = this.turret, k = 1 - Math.exp(-dt * 12); let y = 0, x = 0;
    if (target) { const q = T.parent.worldToLocal(target.clone()).sub(T.position); y = clamp(Math.atan2(q.x, q.z), -2.5, 2.5); x = clamp(-Math.atan2(q.y, Math.hypot(q.x, q.z)), -1.1, .75); }
    T.rotation.y += (y - T.rotation.y) * k; T.rotation.x += (x - T.rotation.x) * k; const C = this.titan; if (target) { const q = C.parent.worldToLocal(target.clone()).sub(C.position); y = clamp(Math.atan2(q.x, q.z), -2.5, 2.5); x = clamp(-Math.atan2(q.y, Math.hypot(q.x, q.z)), -1.1, .75); } C.rotation.y += (y - C.rotation.y) * k; C.rotation.x += (x - C.rotation.x) * k; C.position.z = .02 - kick * .35; this.titanMat.emissiveIntensity = .7 + charge * 5; this.spin += ((firing ? 34 : 0) - this.spin) * (1 - Math.exp(-dt * (firing ? 9 : 2))); this.barrels.rotation.z += this.spin * dt; this.barrels.position.z = .17 - (firing ? Math.random() * .035 : 0); this.barrelMat.emissiveIntensity = heat * heat * 2.2;
  }
  /** Start an attack or reaction pose: claw, breath, special, hit, roar. */
  play(name, dur = .6) { this.act = { name, t: 0, dur }; }
  tint(c, a) { this.mats[0].userData.u.uTint.value.set(c).multiplyScalar(a); }

  update(dt, { speed = 0, turn = 0, battle = false, guard = false, dead = false, air = 0, climb = 0 } = {}) {
    const k = (a, b, r) => a + (b - a) * (1 - Math.exp(-r * dt)), b = this.b, s = this.scale, T = this.phase += dt;
    this.speed = k(this.speed, speed, 8); this.turn = k(this.turn, clamp(turn, -1.2, 1.2), 5); this.battle = k(this.battle, battle ? 1 : 0, 4); this.guard = k(this.guard, guard ? 1 : 0, 12); this.dead = k(this.dead, +dead, 3.2); this.air = k(this.air, air, 5);
    this.effort = k(this.effort, climb, 3); this.wing += dt * lerp(1.6, 3.2 + 4.4 * this.effort, this.air); this.flash = k(this.flash, 0, 9); for (const m of this.mats) if (m.userData.u?.uFlash) m.userData.u.uFlash.value = this.flash;
    const v = this.speed / s, run = clamp((v - 3.5) / 7), move = clamp(v / 1.6) * (1 - this.dead) * (1 - this.air); this.gait += dt * v * lerp(1.55, .95, run);
    let lunge = 0, rear = 0, jaw = .03 + .03 * Math.sin(T * 1.3), neck = 0, flap = 0, swipe = 0, charge = 0, recoil = 0;
    if (this.act) {
      const a = this.act; a.t += dt; const f = a.t / a.dur, bell = Math.sin(Math.PI * clamp(f));
      if (a.name === 'claw') { swipe = f < .4 ? -ss(0, .4, f) * .7 : ss(.4, .62, f) * 1.7 - .7 - ss(.7, 1, f); lunge = ss(.2, .5, f) - ss(.6, 1, f); jaw = bell * .5; rear = bell * .22; }
      if (a.name === 'breath' || a.name === 'special') { const w = a.name === 'special' ? 1 : .6, hold = ss(.18, .32, f) - ss(.82, 1, f); jaw = hold * .72; neck = (ss(0, .2, f) - ss(.2, .34, f)) * w * -.9 + hold * .28; rear = (ss(0, .22, f) - ss(.25, .5, f)) * .3 * w; charge = (ss(0, .25, f) - ss(.5, 1, f)); flap = hold * w; }
      if (a.name === 'roar') { jaw = bell * .75; neck = -bell * .35; rear = bell * .28; flap = bell; }
      if (a.name === 'hit') { recoil = bell; jaw = bell * .4; }
      if (f >= 1) this.act = null;
    }
    this.charge = k(this.charge, charge, 14); this.mats[0].userData.u.uCharge.value = this.charge * (this.gun ? .22 : this.halo ? .3 : 1); this.jaw = k(this.jaw, this.gun ? Math.max(jaw * .75, .2) : jaw, 22);
    if (this.gun) { this.gunOut = k(this.gunOut, this.gunOn ? 1 : 0, 5); this.gunHeat = k(this.gunHeat, this.gunOn || 0, 4); this.gun.rotation.x = this.jaw * .52; this.gunSlide.position.z = this.gunRest + this.gunReach * this.gunOut; this.gunCore.emissiveIntensity = 1.2 + this.gunHeat * 9; this.coils.forEach((c, i) => c.scale.setScalar(1 + this.gunHeat * .16 * Math.sin(T * 30 - i * 1.1))); }
    const g = this.gait, br = Math.sin(T * 1.7) * .02 * (1 - move), bob = Math.sin(g * 2) * move * lerp(.03, .11, run), D = this.dead, G = this.guard, dn = D * (this.plan.H * .74);
    b.root.position.set(0, this.rest.root.y + bob + br - G * .28 - dn - this.battle * .07, this.rest.root.z + lunge * .7 - recoil * .45);
    b.root.rotation.set(-rear * .55 + Math.sin(g * 2 + .8) * .05 * run * move + recoil * -.12 + this.air * -.12, 0, D * .32 + this.turn * -.09 * run);
    b.chest.rotation.set(-rear * .3 + Math.sin(g * 2) * .06 * run, this.turn * .1 + Math.sin(g) * .05 * move + swipe * .2, Math.sin(g) * .04 * move); b.hips.rotation.set(rear * .4 + Math.sin(g * 2 + 2) * .07 * run, -this.turn * .1 - Math.sin(g) * .05 * move, -Math.sin(g) * .04 * move);
    // neck and head: sway, aim, stay level
    const sw = Math.sin(T * .8) * .05, low = this.battle * .16 + run * .24 * move + G * .1;
    const ny = this.lookY / 4 + this.turn * .16;
    b.n1.rotation.set(low + neck * .4 + D * .5 + br, ny + sw, D * .1); b.n2.rotation.set(low * .7 + neck * .3 + D * .35 - rear * -.1, ny + sw * .8, 0); b.n3.rotation.set(-low * .6 + neck * .1 + this.lookP * .4 + D * .1, ny - sw * .5, 0);
    b.head.rotation.set(-low * .75 - neck * .55 + rear * .75 + this.lookP * .5 - D * .55 + Math.sin(T * 1.1) * .025 - (jaw > .2 ? .12 : 0) + G * .3, ny - sw, Math.sin(T * .57) * .05 + recoil * .2);
    b.jaw.rotation.x = this.jaw + D * .15;
    for (let i = 1; i <= 6; i++) b['t' + i].rotation.set(Math.sin(T * 1.1 - i * .6) * .035 + (i < 3 ? D * .02 : -D * .05) + run * move * .07 * (i < 3 ? 1 : -.4), Math.sin(T * (1 + this.battle * .8) - i * .55) * (.07 + this.battle * .06) - this.turn * .17 + Math.sin(g - i * .7) * .07 * move + swipe * .1, 0);
    if (this.rifle) { const st = this.sting = k(this.sting, Math.max(this.stingTo, .16 * (1 - D)), 11); [.5, .46, .36, .2].forEach((r, i) => { const q = b['t' + (i + 1)].rotation; q.x += r * st; q.y *= 1 - st * .7; }); }
    // legs: trot — diagonal pairs swing together
    for (const [S, m] of [['L', 0], ['R', Math.PI]]) {
      const sg = S === 'L' ? 1 : -1, sd = clamp(this.dead), A = lerp(.36, .62, run) * move;
      const leg = (ph) => { const sn = Math.sin(ph), lift = Math.max(0, Math.cos(ph)); return [sn, lift]; };
      const [f, fl] = leg(g + m), [h, hl] = leg(g + m + Math.PI - .35 * run), tuck = this.air, cr = G * .3 + this.battle * .06;
      b['fu' + S].rotation.set(-f * A + tuck * .5 + cr - sd * .9 - rear * .1, 0, sg * (sd * .35)); b['fl' + S].rotation.set(-fl * 1.05 * A * 1.4 - tuck * .9 - cr * 2 - sd * .35 + rear * .15, 0, 0); b['ff' + S].rotation.set(f * A * .5 + fl * 1.3 * A + tuck * .7 + cr + sd * 1.15, 0, 0);
      b['hu' + S].rotation.set(-h * A - tuck * .35 - cr * .8 - sd * 1.1 + rear * .1, 0, sg * sd * .3); b['hl' + S].rotation.set(hl * A * 1.25 + tuck * .9 + cr * 1.7 + sd * 2, 0, 0); b['ha' + S].rotation.set(-hl * A * 1.1 - tuck * .5 - cr * 1.3 - sd * 1.6, 0, 0); b['hf' + S].rotation.set(h * A * .55 + hl * .5 * A + tuck * .6 + cr * .4 + sd * .6, 0, 0);
      if (S === 'R' && this.act?.name === 'claw') { b.fuR.rotation.x += swipe * -1.25; b.fuR.rotation.z -= Math.abs(swipe) * .25; b.flR.rotation.x += Math.min(0, swipe) * 1.2; b.ffR.rotation.x -= swipe * .5; }
      // wings: folded along the flank, opening for battle, flight, roars and guarding
      const open = clamp(Math.max(this.battle * .62, run * move * .3, G * .55, flap, this.air, recoil * .8) - D * .4 + .02 * Math.sin(T * 1.1)); if (S === 'L') this.sprd = k(this.sprd, open, 5);
      const o = this.sprd, c = 1 - o, beat = Math.sin(this.wing) * lerp(.05 * o, .24 + .4 * this.effort, this.air) + Math.sin(T * 14) * flap * .1, lag = Math.sin(this.wing - .9) * lerp(.04, .16 + .26 * this.effort, this.air) * o;
      b['wa' + S].rotation.set(c * -.25 + G * .3, sg * (c * .92 - G * .25), sg * (c * .52 + .16 * o + beat + D * -.5), 'YXZ');
      b['wb' + S].rotation.set(0, sg * -c * 2.02, sg * (lag * .5)); b['wc' + S].rotation.set(0, sg * c * 1.72, sg * lag);
      for (let i = 1; i <= 4; i++) b['w' + i + S].rotation.set(0, sg * c * [.62, .32, .04, -.3][i - 1], sg * (lag * .6 - c * .05 * i));
    }
    if (this.pistol) { const u = this.armUp = k(this.armUp, this.armTo * (1 - D), 14); if (u > .01) { b.fuR.rotation.x += (-1.15 - b.fuR.rotation.x) * u; b.flR.rotation.x += (-.35 - b.flR.rotation.x) * u; b.ffR.rotation.x += (.5 - b.ffR.rotation.x) * u; } }
    if (this.ak) { const u = this.akUp = k(this.akUp, this.akTo * (1 - D), 12); if (u > .01) { b.fuL.rotation.x += (-1.15 - b.fuL.rotation.x) * u; b.flL.rotation.x += (-.35 - b.flL.rotation.x) * u; b.ffL.rotation.x += (.5 - b.ffL.rotation.x) * u; } }
    this.blink -= dt; if (this.blink < -.16) this.blink = 1.5 + Math.random() * 4; const shut = this.blink < 0 ? Math.sin(-this.blink / .16 * Math.PI) : 0, mad = this.battle * .3 + (this.act ? .1 : 0);
    for (const [lid, m] of this.lids) lid.rotation.set(-.62 + mad * 1.1 + Math.max(shut * 1.5, Math.min(1.7, D * 3.6)), 0, m * mad * .8);
    this.eyeMat.emissiveIntensity = (.45 + this.battle * .5 + this.charge * 1.5) * (1 - D);
    if (this.halo) this.halo.rotation.z = T * .25;
  }
  mouthPos(v = new THREE.Vector3()) { return this.mouth.getWorldPosition(v); }
  dispose() {
    if (this.shape) { this.shape.used--; this.shape = null; } this.group.traverse(o => { if (o.isMesh && !this.meshes.includes(o) && o.geometry !== eyeGeo && o.geometry !== lidGeo) o.geometry.dispose(); });   // guns and halos are built per dragon
    this.skeleton.dispose(); for (const m of this.mats) m.dispose(); this.group.removeFromParent(); }
}
/** Shape one type ahead of time, so it does not hitch when it first appears. */
export const shapes = () => [...cache.values()].filter(q => q.form).length;
export const presculpt = (type, stage, detail) => geometry(type, stage, detail);
