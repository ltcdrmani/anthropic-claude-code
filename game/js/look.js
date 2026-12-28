// Shared shading: atmospheric fog, weathering of walls and vehicles, sky dome with clouds, and lit mountains.
import * as THREE from 'three';

export const DETAIL = { value: 5 }; // noise layers: lowered on the Low and Medium graphics settings
// Weather values shared by every material: how wet surfaces are, how hard it rains, how strong the wind is.
export const ENV = { wet: { value: 0 }, rain: { value: 0 }, wind: { value: .25 }, time: { value: 0 } };
export const NOISE = `
uniform int uOct;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){if(i>=uOct)break;s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s*.97/(1.-2.*a);}`;

// Fog that pools near the ground and glows towards the sun, applied to every built-in material.
export function installFog() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying float vFogY;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\nvFogDepth = length(mvPosition.xyz); vFogY = dot(viewMatrix[1].xyz, mvPosition.xyz) + cameraPosition.y;\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; varying float vFogDepth; varying float vFogY; uniform float fogDensity;\n#endif';
  C.fog_fragment = `#ifdef USE_FOG
float fd = vFogDepth * fogDensity; float fogLow = 1. + 1.3 * exp(-max(vFogY, 0.) * .22);
float fogFactor = 1. - exp(-fd * fd * fogLow - fd * .16 * fogLow); vec3 fc = fogColor;
#if defined(STANDARD) && NUM_DIR_LIGHTS > 0
float sunA = max(dot(-vViewPosition / max(length(vViewPosition), 1e-4), directionalLights[0].direction), 0.); fc += directionalLights[0].color * (.055 * pow(sunA, 3.) + .11 * pow(sunA, 14.));
#endif
gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, fogFactor);
#endif`;
}

// Adds colour and roughness code to a standard material. The code sees p (object position), n (object normal) and q (flat wall coordinates).
export function weather(mat, colour, rough = '', uniforms = {}) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, { uOct: DETAIL, uWet: ENV.wet });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObjP, vObjN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position; vObjN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vObjP, vObjN; uniform float uWet; ${Object.keys(uniforms).map(k => `uniform sampler2D ${k};`).join('')} ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 p = vObjP, n = vObjN / max(length(vObjN), 1e-4); vec2 q = abs(n.y) > .7 ? p.xz : abs(n.x) > .6 ? p.zy : p.xy; float dirt = 0.;\n${colour}\nfloat soak = uWet * (.7 + .3 * vn(q * 1.7)); diffuseColor.rgb *= 1. - .36 * soak;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}\nroughnessFactor *= 1. - .5 * soak;`);
  };
  mat.customProgramCacheKey = () => colour + rough;
}
export const WALL = `
float side = step(abs(n.y), .5), big = fbm(q * .22 + 9.), mid = fbm(q * .9);
diffuseColor.rgb *= .8 + .42 * big; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) * vec3(1.05, 1., .94), .35 * mid);
float streak = fbm(vec2(q.x * 2.6, q.y * .22 + 4.)); diffuseColor.rgb *= 1. - side * .42 * smoothstep(.48, .74, streak);
float foot = (1. - smoothstep(0., 1.1 + mid * .9, p.y)) * side; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.21, .15, .1), foot * .55);`;
export const PLASTER = WALL + `
float hole = fbm(q * .55 + 21.) + .1 * vn(q * 7.), open = smoothstep(.665, .68, hole) * side, rim = smoothstep(.635, .665, hole) * side;
diffuseColor.rgb *= 1. - .35 * rim * (1. - open); diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(tBrick, q / vec2(1.7, 1.7)).rgb * vec3(.62, .56, .5), open);
float cr = abs(fbm(q * 1.3 + 40.) - .5); diffuseColor.rgb *= 1. - .38 * side * (1. - smoothstep(.002, .012, cr)) * smoothstep(.45, .6, big);`;
export const METAL = `
float up = smoothstep(.35, .95, n.y), nz = fbm(q * 2.3), grime = 1. - smoothstep(.1, 1.3, p.y);
dirt = clamp(up * (.3 + .6 * nz) + grime * (.35 + .75 * nz) + .28 * smoothstep(.45, .75, nz), 0., .85);
float rust = smoothstep(.66, .74, fbm(q * 3.7 + 17.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .065, .03), rust * .75);
float drip = smoothstep(.55, .8, fbm(vec2(q.x * 9., q.y * .8))) * (1. - up); diffuseColor.rgb *= 1. - .38 * drip;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .27, .18), dirt * .72);`;
// Aircraft skin: panel joints, rivets, light soot and dust, no rust.
export const HULL = `
float nz = fbm(q * 1.6); dirt = clamp(smoothstep(.35, .95, n.y) * .22 * nz + (1. - smoothstep(.2, 1.4, p.y)) * .5 * nz, 0., .6);
vec2 cell = vec2(p.z / .92, p.y / .74), g0 = abs(fract(cell) - .5), px0 = max(fwidth(cell), vec2(.0005)); float seam = max(smoothstep(.5 - .006 - px0.x, .5, g0.x) * min(1., .012 / px0.x), smoothstep(.5 - .008 - px0.y, .5, g0.y) * min(1., .016 / px0.y));
diffuseColor.rgb *= (.9 + .2 * nz) * (.96 + .08 * h2(floor(cell + .5))) * (1. - .5 * clamp(seam, 0., 1.)); diffuseColor.rgb *= 1. - .45 * smoothstep(1.6, 2.8, p.z) * (1. - smoothstep(3., 5.5, p.z)) * smoothstep(2.3, 3., p.y);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .26, .18), dirt * .6);`;
export const METAL_R = 'roughnessFactor = clamp(roughnessFactor + dirt * .5 + rust * .4, .05, 1.);';

// ---------- sky ----------
export function skyDome(bg, T, sunDir) {
  const night = T.sky === 'night', m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uOct: DETAIL, map: { value: bg }, sun: { value: sunDir }, sunC: { value: new THREE.Color(T.sun) }, haze: { value: new THREE.Color(T.fog) }, amt: { value: T.cloud ?? .5 }, k: { value: T.bg }, night: { value: night ? 1 : 0 }, t: { value: 0 }, gloom: { value: 0 }, flash: { value: 0 } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=vec4(p.xy,p.w*.99999,p.w);}',
    fragmentShader: `varying vec3 d;uniform sampler2D map;uniform vec3 sun,sunC,haze;uniform float amt,k,night,t,gloom,flash;${NOISE}
float dens(vec2 p){float w=fbm(p*.5+7.);return smoothstep(1.-amt*.72,1.42-amt*.5,fbm(p*1.15+w*1.4)+w*.55);}
void main(){vec3 v=normalize(d);vec2 uv=vec2(atan(v.z,v.x)*.15915494+.5,asin(clamp(v.y,-1.,1.))*.31830989+.5);vec3 c=textureLod(map,uv,0.).rgb*k;
float s=max(dot(v,sun),0.);
if(night>.5){c*=.75;vec2 g=floor(uv*vec2(1500.,750.));float st=h2(g);vec2 f=fract(uv*vec2(1500.,750.))-.5;c+=step(.996,st)*(1.-smoothstep(.05,.42,length(f)))*vec3(.8,.88,1.)*(.25+.9*h2(g+3.))*smoothstep(.05,.3,v.y);
 c+=vec3(1.,.97,.88)*(smoothstep(.99955,.99965,s)*1.7*(.75+.25*vn(v.xy*90.))+.09*pow(s,60.)+.035*pow(s,8.));}
else c+=sunC*(smoothstep(.9996,.9998,s)*14.+.55*pow(s,220.)+.2*pow(s,22.)+.07*pow(s,5.));
if(v.y>.015&&amt>0.){vec2 p=v.xz/(v.y+.14)*1.25+vec2(t*.006,t*.002);float a=dens(p);if(a>.002){float lit=uOct<3?.55+.5*a:clamp(.62+(a-dens(p+sun.xz*.16))*1.5,0.,1.25);
 vec3 dark=mix(haze,c,.35)*.72,lt=mix(vec3(dot(c,vec3(.33))),sunC,.5)*(night>.5?.16:1.02);vec3 cl=mix(dark,lt,lit)+(night>.5?.05:.5)*sunC*pow(s,9.)*(1.-a);c=mix(c,cl,a*.88*smoothstep(.015,.16,v.y));}}
c=mix(c,haze+sunC*(night>.5?.02:.12)*pow(s,3.),.88*exp(-max(v.y,0.)*(night>.5?9.:7.)));
if(gloom>.01){vec2 p=v.xz/(max(v.y,0.)+.22)*.9+vec2(t*.03,t*.012);float b=fbm(p+fbm(p*.6)*1.6);vec3 g=haze*(.42+1.05*b)*(night>.5?1.7:1.);g=mix(g,haze,.8*exp(-max(v.y,0.)*6.));g+=flash*vec3(.5,.6,.85)*(.35+b)*smoothstep(-.05,.4,v.y+.2);c=mix(c,g,clamp(gloom*1.15,0.,1.)*.94);}gl_FragColor=vec4(c,1.);}`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), m); o.frustumCulled = false; o.renderOrder = 10; return o; // drawn last, so hidden sky costs nothing
}

// ---------- mountains: a ring of eroded ridges lit by the same sun ----------
export function mountains(T, sunDir, tex, seed) {
  const fr = x => x - Math.floor(x), h = (i, j) => fr(Math.sin(i * 127.1 + j * 311.7 + seed) * 43758.5453), sm = f => f * f * (3 - 2 * f), mix = (a, b, t) => a + (b - a) * t;
  const no = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = sm(x - i), w = sm(z - j); return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), w); };
  const ridged = (x, z) => { let a = .55, s = 0, w = 1, f = 1; for (let o = 0; o < 6; o++) { let r = 1 - Math.abs(no(x * f + o * 9.7, z * f + o * 4.3) * 2 - 1); r *= r * w; s += r * a; w = Math.min(1, r * 1.7); a *= .52; f *= 2.07; } return s; };
  const NA = 640, NR = 84, pos = new Float32Array((NA + 1) * NR * 3), idx = [];
  for (let j = 0; j < NR; j++) for (let i = 0; i <= NA; i++) {
    const a = (i % NA) / NA * Math.PI * 2, r = 165 + 560 * Math.pow(j / (NR - 1), 1.25), x = Math.cos(a) * r, z = Math.sin(a) * r, e = sm(Math.min(1, Math.max(0, (r - 185) / 260))), tall = .55 + .75 * no(x * .0032 + 50, z * .0032);
    const y = -3 + e * tall * (ridged(x * .0068 + 3, z * .0068) * 112 - 10) + Math.max(0, r - 420) * .1, k = (j * (NA + 1) + i) * 3; pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
    if (j < NR - 1 && i < NA) { const p = j * (NA + 1) + i, q = p + NA + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let j = 0; j < NR; j++) { const a = j * (NA + 1), b = a + NA; N.setXYZ(b, N.getX(a), N.getY(a), N.getZ(a)); }
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uOct: DETAIL, rock: { value: tex.rock }, mud: { value: tex.mud }, sun: { value: sunDir }, sunC: { value: new THREE.Color(T.sun) }, si: { value: T.si }, haze: { value: new THREE.Color(T.fog) }, tint: { value: new THREE.Color(T.hill) }, fd: { value: T.fd }, amb: { value: T.sky === 'night' ? .1 : .34 } },
    vertexShader: 'varying vec3 w,nn;void main(){w=position;nn=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 w,nn;uniform sampler2D rock,mud;uniform vec3 sun,sunC,haze,tint;uniform float si,fd,amb;${NOISE}
void main(){vec3 n=normalize(nn);if(n.y<0.)n=-n;vec2 q=w.xz*.11;float b0=fbm(q+w.y*.09),bx=fbm(q+vec2(.1,0.)+w.y*.09),bz=fbm(q+vec2(0.,.1)+w.y*.09);n=normalize(n+vec3(b0-bx,0.,b0-bz)*4.2);
float st=1.-smoothstep(.55,.86,n.y),band=fbm(vec2(w.y*.16+fbm(w.xz*.02)*3.,fbm(w.xz*.008)*4.));vec3 r=texture2D(rock,w.zy/19.).rgb*abs(n.x)+texture2D(rock,w.xy/19.).rgb*abs(n.z)+texture2D(rock,w.xz/19.).rgb*n.y*.6;vec3 a=mix(texture2D(mud,w.xz/23.).rgb*.85,r*1.9*(.78+.35*band),st)*mix(vec3(1.),tint*1.7,.55);
float L=max(dot(n,sun),0.);vec3 c=a*(sunC*L*si*.3+mix(haze,vec3(.55,.62,.75)*dot(haze,vec3(.34)),.5)*amb*(1.+n.y)*1.25);
vec3 v=w-cameraPosition;float D=length(v),f=1.-exp(-D*(.00115+fd*.16)*(.65+.95*exp(-max(w.y,0.)*.03)));float s=max(dot(v/D,sun),0.);gl_FragColor=vec4(mix(c,haze+sunC*(.12*pow(s,3.)+.12*pow(s,14.)),clamp(f,0.,.96)),1.);}`,
  });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 9; return o;
}
