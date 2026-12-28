// Boot, render pipeline, quality control, menus and the frame loop.
import { DETAIL } from './look.js';
import { Soldier } from './soldier.js';
import * as THREE from 'three';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from '../vendor/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from '../vendor/jsm/postprocessing/ShaderPass.js';
import { loadAssets } from './assets.js';
import { Game } from './game.js';
import { Hud } from './hud.js';
import { audio } from './audio.js';
import { LEVELS } from './levels.js';
import { WEAPONS } from './weapons.js';
import { initInput, whenFlying, capture, uncapture, mouse, release, tap, voice, held, runCommand } from './input.js';

const $ = id => document.getElementById(id), canvas = $('view'), qs = new URLSearchParams(location.search);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('marcos.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('marcos.' + k, JSON.stringify(v)); } catch {} } };
const touch = matchMedia('(pointer:coarse)').matches;

// ---------- renderer ----------
let renderer; try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { $('loadTxt').textContent = 'This game needs WebGL 2. Please try a recent Chrome, Edge, Firefox or Safari.'; throw new Error('no webgl'); }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .08, 900);
const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, px: { value: new THREE.Vector2() }, hurt: { value: 0 }, night: { value: 0 }, sun: { value: new THREE.Vector3() } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;uniform float t,hurt,night;uniform vec2 px;uniform vec3 sun;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 d=u-.5;float r=dot(d,d);vec2 ca=d*r*.006;vec3 c=vec3(texture2D(tDiffuse,u+ca).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-ca).b);
vec3 b=(texture2D(tDiffuse,u+vec2(px.x,0.)).rgb+texture2D(tDiffuse,u-vec2(px.x,0.)).rgb+texture2D(tDiffuse,u+vec2(0.,px.y)).rgb+texture2D(tDiffuse,u-vec2(0.,px.y)).rgb)*.25;c+=clamp(c-b,-.08,.08)*.6;
if(sun.z>.01){vec2 s=(sun.xy-u)/14.,q=u+s*h(u*vec2(917.,613.)+fract(t));float g=0.;for(int i=0;i<13;i++){vec3 k=texture2D(tDiffuse,q).rgb;float n=length((q-sun.xy)*vec2(1.6,1.));g+=max(0.,dot(k,vec3(.33))-.72)*(1.-smoothstep(.08,.5,n));q+=s;}c+=vec3(1.,.86,.66)*g*sun.z*.1;}
c=pow(clamp(c,0.,1.),vec3(.93));float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.1-hurt*.5-night*.16);c=mix(c*vec3(.97,1.,1.03),c*vec3(1.025,1.,.97),smoothstep(.15,.75,l));c=mix(c,c*c*(3.-2.*c),.5);
c*=1.-r*.3;c+=(h(u*vec2(1920.,1080.)+fract(t)*91.)-.5)*(.016+night*.012);gl_FragColor=vec4(clamp(c,0.,1.),1.);}` });
// An invalid pixel (possible on some graphics cards) would be smeared into a black block by the bloom, so remove any first.
const clean = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 u;uniform sampler2D tDiffuse;
bool ok(vec3 c){return c.r>=0.&&c.g>=0.&&c.b>=0.&&c.r<6e4&&c.g<6e4&&c.b<6e4;}
void main(){vec3 c=texture2D(tDiffuse,u).rgb;if(!ok(c)){vec2 p=2./vec2(textureSize(tDiffuse,0));vec3 s=vec3(0.);float n=0.;for(int i=0;i<4;i++){vec2 o=i==0?vec2(p.x,0.):i==1?vec2(-p.x,0.):i==2?vec2(0.,p.y):vec2(0.,-p.y);vec3 q=texture2D(tDiffuse,u+o).rgb;if(ok(q)){s+=q;n+=1.;}}c=n>0.?s/n:vec3(.2);}gl_FragColor=vec4(min(c,vec3(40.)),1.);}` });
let safe = qs.has('safe'), checks = 0, bad = 0; // safe: draw straight to the screen with no effects
let scale = 1, composer, gtao, bloom, Q = 2, W = 1, H = 1; const QN = ['Low', 'Medium', 'High'];
const game = new Game(renderer, scene, camera, {}); // ui is filled in below
function pipeline(q) {
  Q = q; composer?.dispose?.(); gtao?.dispose?.(); bloom?.dispose(); bloom = null; W = innerWidth; H = innerHeight; const pr = Math.min(devicePixelRatio, [1, 1, 1.5][q], Math.sqrt([1.3e6, 2.1e6, 3.7e6][q] / (W * H))) * scale; renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
  const rt = new THREE.WebGLRenderTarget(W * pr, H * pr, { type: THREE.HalfFloatType, samples: q ? 4 : 2 }); composer = new EffectComposer(renderer, rt); composer.setPixelRatio(pr); composer.setSize(W, H); composer.addPass(new RenderPass(scene, camera)); gtao = null;
  if (q === 2) { gtao = new GTAOPass(scene, camera, W * pr * .5, H * pr * .5); gtao.updateGtaoMaterial({ radius: .7, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: 10 }); gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 10 }); hideForAO(gtao); composer.addPass(gtao); }
  composer.addPass(clean); if (q) { bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .32, .55, .95); composer.addPass(bloom); } composer.addPass(new OutputPass()); composer.addPass(grade); grade.uniforms.px.value.set(1 / (W * pr), 1 / (H * pr)); camera.aspect = W / H; camera.updateProjectionMatrix();
  DETAIL.value = [2, 4, 5][q]; Soldier.near = [9, 16, 24][q]; game.shadow = [1024, 2048, 3072][q]; game.hq = [.45, .8, 1.15][q]; if (game.world?.sun) game.world.shadowSize(game.shadow); for (const s of [game.fx?.smoke, game.fx?.fire]) if (s) s.m.uniforms.uH.value = H * pr;
}
// Ambient occlusion must ignore see-through things (smoke, glows, light cones).
function hideForAO(p) {
  p._overrideVisibility = () => scene.traverse(o => { if (o.visible && (o.isPoints || (o.isMesh && (o.material.transparent || o.material.alphaTest || o.material.fog === false)))) { o.visible = false; p._visibilityCache.push(o); } });
  const size = p.setSize.bind(p); p.setSize = (w, h) => size(Math.ceil(w / 2), Math.ceil(h / 2)); // half resolution is plenty for soft contact shadows
}
let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => composer && pipeline(Q), 120); });

// ---------- screens ----------
const hud = new Hud(), screens = ['load', 'menu', 'pick', 'help', 'brief', 'paused', 'dead', 'won']; let open = store.get('open', 1), cur = store.get('cur', 0), from = 'menu', busy = false;
function show(id) { for (const s of screens) $(s).hidden = s !== id; $('screen').hidden = !id; $('screen').classList.toggle('solid', id === 'load'); hud.show(!id); $('touch').hidden = !!id || !touch; canvas.style.cursor = id ? '' : 'none'; if (id) { release(); uncapture(); $(id).querySelector('.main,.back')?.focus({ preventScroll: true }); $('screen').scrollTop = 0; } else document.activeElement?.blur(); }
const nap = () => new Promise(r => setTimeout(r, 30));
async function loadLevel(i, menu) { if (busy) return; busy = true; show('load'); $('loadTxt').textContent = menu ? 'Loading' : LEVELS[i].name; await nap(); try { await game.load(i, undefined, menu ? 'clear' : qs.get('weather')); for (const s of [game.fx.smoke, game.fx.fire]) s.m.uniforms.uH.value = H * renderer.getPixelRatio(); const T = game.world.time; grade.uniforms.night.value = T.sky === 'night' ? 1 : 0; renderer.compile(scene, camera); checks = 0; } finally { busy = false; } }
async function menu() { await loadLevel(5, true); game.state = 'menu'; const c = Math.min(cur, 9); $('go').textContent = c ? `Continue: mission ${c + 1}` : 'Start mission 1'; $('qualB').textContent = 'Graphics: ' + QN[Q]; show('menu'); }
async function brief(i) { cur = i; store.set('cur', i); await loadLevel(i); const L = LEVELS[i]; game.state = 'menu'; $('bPlace').textContent = `Mission ${i + 1}. ${L.place}`; $('bName').textContent = L.name; $('bText').textContent = L.brief; $('bTip').textContent = L.tip; show('brief'); }
function play() { audio.start(); audio.pause(false); game.state = 'play'; show(null); capture(); }
function list() { $('list').replaceChildren(...LEVELS.map((L, i) => { const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('b'), d = document.createElement('div'), s = document.createElement('span'); n.textContent = i + 1; d.textContent = L.name; s.textContent = L.place; d.append(s); b.append(n, d); b.disabled = i >= open; b.onclick = () => brief(i); li.append(b); return li; })); $('unlock').hidden = open >= 10; }
$('go').onclick = () => { audio.start(); brief(Math.min(cur, 9)); }; $('pickB').onclick = () => { list(); show('pick'); }; $('helpB').onclick = () => { from = 'menu'; show('help'); }; $('unlock').onclick = () => { open = 10; store.set('open', 10); list(); }; $('qualB').onclick = () => { const q = (Q + 1) % 3; store.set('q', q); scale = 1; pipeline(q); auto = false; $('qualB').textContent = 'Graphics: ' + QN[q]; };
function endless(v) { game.endless = v; store.set('endless', v); document.querySelectorAll('.godB').forEach(b => b.textContent = 'Infinite health: ' + (v ? 'On' : 'Off')); }
endless(store.get('endless', true)); document.querySelectorAll('.godB').forEach(b => b.onclick = () => endless(!game.endless));
document.querySelectorAll('.back').forEach(b => b.onclick = () => show(from)); document.querySelectorAll('.menuB').forEach(b => b.onclick = menu); $('bGo').onclick = play; $('resume').onclick = play; $('restart').onclick = $('restart2').onclick = () => brief(cur); $('retry').onclick = () => { game.retry(); play(); }; $('nextB').onclick = () => cur < 9 ? brief(cur + 1) : (cur = 0, menu());
const time = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
Object.assign(game.ui, {
  level: G => { hud.weapon(G); }, objective: (...a) => hud.objective(...a), count: n => hud.count(n), toast: t => hud.toast(t), hit: k => hud.hit(k), kill() {}, hitFrom: a => hud.hitFrom(a), weapon: G => hud.weapon(G),
  pause() { if (game.state === 'play') { game.state = 'pause'; audio.pause(true); show('paused'); } else if (game.state === 'pause') play(); }, voice: () => voice.toggle(t => hud.toast(t)),
  dead() { show('dead'); }, won(G) { const s = G.stats; open = Math.max(open, Math.min(10, cur + 2)); store.set('open', open); store.set('cur', Math.min(9, cur + 1)); setTimeout(() => { if (game.state !== 'won') return; const nx = LEVELS[cur + 1]; $('wTitle').textContent = nx ? 'Mission complete' : 'Everyone is home'; const gain = nx && nx.weapon > LEVELS[cur].weapon ? ` New weapon: ${WEAPONS[nx.weapon].name.toLowerCase()}.` : ''; $('wText').textContent = nx ? `Next: ${nx.name}.${gain}` : 'All ten missions complete. Jai Hind.'; $('wStats').replaceChildren(...[['Time', time(s.time)], ['Enemies down', s.kills], ['Accuracy', s.shots ? Math.round(Math.min(1, s.hits / s.shots) * 100) + '%' : 'Knife only'], ['Times hit down', s.deaths]].flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; })); $('nextB').textContent = nx ? 'Next mission' : 'Finish'; show('won'); }, cur === 9 ? 4500 : 2200); },
});
document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'play') tap('pause'), game.step(0); });

// ---------- frame loop ----------
let last = performance.now(), auto = store.get('q', null) === null, slow = 0, seen = 0, skip = 0; const STEP = 1 / 60; let acc = 0;
function menuCam(t) { const P = game.player; if (!P || !game.rig) return; const brf = !$('brief').hidden; const a = (brf ? .55 : 2.55) + Math.sin(t * .12) * .13, r = brf ? 3.4 : 2.35; camera.position.set(P.x + Math.sin(a) * r, 1.45 + Math.sin(t * .2) * .06, P.z + Math.cos(a) * r); const s = Math.min(.8, W / H * .42); camera.lookAt(P.x - Math.cos(a) * s, 1.38, P.z + Math.sin(a) * s); camera.fov += (48 - camera.fov) * .2; camera.updateProjectionMatrix(); }
function frame(now) {
  requestAnimationFrame(frame); let dt = Math.min(.1, (now - last) / 1000); last = now; if (busy || !game.world || self.__hold) return; const t = now / 1000;
  if (game.state === 'menu') { game.rig.update(dt, { ...game.player, speed: 0, yaw: 0, aiming: false }); menuCam(t); game.fx.update(dt, camera.position); game.weather.update(dt, camera, false); game.world.follow(game.player.x, game.player.z); game.patch.visible = false; }
  else { acc += dt; let n = 0; while (acc >= STEP && n++ < 5) { game.step(STEP); acc -= STEP; } if (n >= 5) acc = 0; if (!$('hud').hidden) hud.update(game, dt, camera, W, H); }
  draw(t); if (auto && game.state === 'play' && ++seen > 90) { slow = slow * .97 + dt * .03; if (seen > 200 && slow > .024) { seen = 0; slow = 0; if (Q) { pipeline(Q - 1); } else if (scale > .5) { scale -= .15; pipeline(0); } } }
}
const sv = new THREE.Vector3(), sf = new THREE.Vector3();
function rays() { const s = grade.uniforms.sun.value, w = game.world; s.z = 0; if (!Q || !w?.sunDir || !w.sky || w.time.sky === 'night') return; camera.updateMatrixWorld(); const f = camera.getWorldDirection(sf).dot(w.sunDir); if (f < .35) return; sv.copy(camera.position).addScaledVector(w.sunDir, 100).project(camera); const e = Math.max(Math.abs(sv.x), Math.abs(sv.y)); s.set(sv.x * .5 + .5, sv.y * .5 + .5, Math.max(0, Math.min(1, (1.5 - e) * 2)) * (1 - game.weather.now.cover)); }
function draw(t) { if (game.state === 'pause' && skip++ % 20) return; rays(); grade.uniforms.t.value = t; if (game.world?.sky) game.world.sky.material.uniforms.t.value = t; grade.uniforms.hurt.value = game.player ? Math.max(0, .5 - game.player.hurtT) : 0; if (safe) { renderer.setRenderTarget(null); renderer.render(scene, camera); } else composer.render(); if (!safe && !(++checks % (checks < 150 ? 30 : 240))) health(); }
// Some graphics drivers fail at one of the effects. If much of the finished picture is pure black, switch to the plain renderer.
function black() { const g = renderer.getContext(), w = g.drawingBufferWidth, h = g.drawingBufferHeight, a = new Uint8Array(h * 4); let n = 0; renderer.setRenderTarget(null); for (let i = 0; i < 8; i++) { g.readPixels(Math.floor((i + .5) / 8 * w), 0, 1, h, g.RGBA, g.UNSIGNED_BYTE, a); for (let k = 0; k < a.length; k += 4) if (a[k] + a[k + 1] + a[k + 2] < 9) n++; } return n / (8 * h); }
function health() { const b = black(); bad = b > .25 ? bad + 1 : 0; if (bad > 1) { safe = true; console.warn('Black picture detected (' + Math.round(b * 100) + '%), effects switched off'); } }

(async () => {
  try { await loadAssets(p => { $('load').querySelector('i').style.transform = `scaleX(${p})`; }); } catch (e) { console.error(e); $('loadTxt').textContent = 'Some game files could not be loaded. Check your connection and reload the page.'; return; }
  whenFlying(() => !!game.player?.tank?.air); await (document.fonts?.ready); pipeline(qs.has('q') ? +qs.get('q') : store.get('q', touch ? 1 : 2)); initInput(() => game.state === 'play', canvas, () => { if (game.state === 'play') game.ui.pause(); }); self.__marcos = { game, hud, held, tap, mouse, brief, play, menu, draw, pipeline, black, isSafe: () => safe, runCommand, camera, scene, renderer, THREE }; await menu(); requestAnimationFrame(frame);
})();
