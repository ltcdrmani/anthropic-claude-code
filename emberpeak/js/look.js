// The finishing pass on computers: soft shade where things meet, sunbeams through the trees, and a gentle colour grade.
// It runs straight after the scene is drawn, while the depth of every pixel is still at hand.
import * as THREE from '../vendor/three.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Look {
  constructor(sun) {
    this.enabled = true; this.needsSwap = true; this.clear = false; this.renderToScreen = false; this.sun = sun; this.cam = null; this.beams = 1;
    this.half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
    // red: how open a point is to the sky. green: how much sun reaches the eye along this line.
    this.shade = mat({ tD: { value: null }, uP: { value: new THREE.Vector4() }, uNF: { value: new THREE.Vector2() }, uSun: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3() }, uAsp: { value: 1 } }, `
 varying vec2 vUv; uniform sampler2D tD; uniform vec4 uP; uniform vec2 uNF; uniform vec3 uSun, uDir; uniform float uAsp;
 float Z(vec2 u){ float d=texture2D(tD,u).x; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
 vec3 at(vec2 u,float z){ return vec3((u*2.-1.)*uP.xy*z,-z); }
 void main(){ float z=Z(vUv), rnd=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float ao=1.;
  if(z<110.){ vec3 p=at(vUv,z), dx=dFdx(p), dy=dFdy(p), n=normalize(cross(dx,dy)); float R=1.5, r=min(R/(uP.y*z*2.),.16), o=0.;
   for(int i=0;i<12;i++){ float f=(float(i)+.5)/12., a=float(i)*2.39996+rnd*6.2832; vec2 u=vUv+vec2(cos(a)/uAsp,sin(a))*r*f; vec3 v=at(u,Z(u))-p; float l=dot(v,v); o+=max(dot(v,n)-.02*z*.12-.03,0.)/(l+.06)*smoothstep(R*R*2.2,0.,l); }
   ao=mix(clamp(1.-o*.17,.35,1.),1.,smoothstep(45.,110.,z)); }
  float beam=0.; if(uSun.z>0.){ vec2 s=(uSun.xy-vUv)*.92, u=vUv; float w=1., t=0.; for(int i=0;i<22;i++){ vec2 q=u+s*(float(i)+rnd)/22.; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec2 k=(q-uSun.xy)*vec2(uAsp,1.); beam+=step(.99999,texture2D(tD,q).x)*w*exp(-dot(k,k)*2.); } t+=w; w*=.965; } beam=beam/t*uSun.z; }
  vec3 ray=normalize(vec3((vUv*2.-1.)*uP.xy,-1.)); float haze=(1.-exp(-min(z,400.)*.0075))*pow(max(dot(ray,uDir),0.),5.)*step(.001,uDir.x*uDir.x+uDir.y*uDir.y+uDir.z*uDir.z);   // blue: warm haze in the air toward the sun
  gl_FragColor=vec4(ao,beam,haze,1.); }`);
    this.mix = mat({ tC: { value: null }, tS: { value: null }, uPx: { value: new THREE.Vector2() } }, `
 varying vec2 vUv; uniform sampler2D tC,tS; uniform vec2 uPx;
 void main(){ vec3 c=texture2D(tC,vUv).rgb; { vec2 e=uPx*.5; vec3 a=texture2D(tC,vUv+vec2(e.x,0.)).rgb,b=texture2D(tC,vUv-vec2(e.x,0.)).rgb,d=texture2D(tC,vUv+vec2(0.,e.y)).rgb,f=texture2D(tC,vUv-vec2(0.,e.y)).rgb; vec3 lo=min(c,min(min(a,b),min(d,f))),hi=max(c,max(max(a,b),max(d,f))); c=clamp(c+(c*4.-a-b-d-f)*.16,lo,hi); }   // crisper, without halos
  vec3 s=vec3(0.); for(int i=0;i<4;i++) for(int j=0;j<4;j++) s+=texture2D(tS,vUv+(vec2(float(i),float(j))-1.5)*uPx).rgb; s/=16.;
  float lum=dot(c,vec3(.2126,.7152,.0722)); float ao=mix(s.r,1.,smoothstep(.8,2.5,lum)); c*=mix(vec3(.10,.16,.24),vec3(1.),ao);   // shade leans blue, and never dims a light
  c+=vec3(1.,.72,.42)*(s.g*.30+s.b*.20);
  lum=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(lum),c,1.12); c=.18*pow(max(c,0.)/.18,vec3(1.08)); c*=mix(vec3(.94,1.,1.07),vec3(1.05,1.,.95),smoothstep(.03,.6,lum));
  vec2 q=vUv-.5; c*=1.-dot(q,q)*.42; gl_FragColor=vec4(c,1.); }`);
  }
  setSize(w, h) { this.half.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); this.mix.uniforms.uPx.value.set(1 / this.half.width, 1 / this.half.height); }
  render(renderer, out, src) {
    const c = this.cam, u = this.shade.uniforms, e = c.projectionMatrix.elements; u.tD.value = src.depthTexture; u.uP.value.set(1 / e[0], 1 / e[5], 0, 0); u.uNF.value.set(c.near, c.far); u.uAsp.value = c.aspect;
    const s = u.uSun.value.copy(this.sun).transformDirection(c.matrixWorldInverse), front = -s.z; if (this.beams && front > .05) { const k = Math.min(1, (front - .05) / .5); s.set(s.x / front * e[0] * .5 + .5, s.y / front * e[5] * .5 + .5, k * this.beams); } else s.set(0, 0, 0);
    u.uDir.value.set(0, 0, 0); if (this.beams) u.uDir.value.copy(this.sun).transformDirection(c.matrixWorldInverse);
    const go = (m, t) => { this.quad.material = m; renderer.setRenderTarget(t); renderer.render(this.scene, this.eye); }, auto = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
    go(this.shade, this.half); this.mix.uniforms.tC.value = src.texture; this.mix.uniforms.tS.value = this.half.texture; go(this.mix, this.renderToScreen ? null : out); renderer.shadowMap.needsUpdate = auto;
  }
  dispose() { this.half.dispose(); this.shade.dispose(); this.mix.dispose(); }
}
