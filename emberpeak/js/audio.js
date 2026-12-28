// All sound is synthesised here: two original pieces of music and every battle effect.
let ac, out, music, fx, noiseBuf, mode = null, timer = 0, step = 0, next = 0; const vol = { music: .6, fx: .8, mute: false };
const hz = n => 440 * 2 ** ((n - 69) / 12);

export function start() {
  if (ac) { ac.resume?.(); return; }
  const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!A) return;
  ac = new A(); out = ac.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 5; out.connect(ac.destination);
  music = ac.createGain(); fx = ac.createGain(); fx.connect(out); music.connect(out);
  const rv = ac.createConvolver(), len = ac.sampleRate * 2.2, b = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; } rv.buffer = b;
  const g = ac.createGain(); g.gain.value = .22; music.connect(rv); fx.connect(rv); rv.connect(g); g.connect(out);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  setVolume(vol); timer = setInterval(tick, 40);
  document.addEventListener('visibilitychange', () => document.hidden ? ac.suspend() : ac.resume());
}
export function setVolume(v) { Object.assign(vol, v); if (!ac) return; music.gain.setTargetAtTime(vol.mute ? 0 : vol.music * .5, ac.currentTime, .05); fx.gain.setTargetAtTime(vol.mute ? 0 : vol.fx * .9, ac.currentTime, .03); }
/** The sound that goes on behind the weather: how loud, and how bright (a hiss of rain at 5200, a low roar at 420). */
let drops, muffle; export function weather(loud, bright) {
  if (!ac || (!drops && !loud)) return; if (!drops) { const s = ac.createBufferSource(), h = ac.createBiquadFilter(), l = muffle = ac.createBiquadFilter(); drops = ac.createGain(); s.buffer = noiseBuf; s.loop = true; h.type = 'highpass'; h.frequency.value = 90; l.type = 'lowpass'; l.frequency.value = 5200; drops.gain.value = 0; s.connect(h); h.connect(l); l.connect(drops); drops.connect(fx); s.start(); }
  if (loud) muffle.frequency.setTargetAtTime(bright, ac.currentTime, .3); drops.gain.setTargetAtTime(loud, ac.currentTime, .4);
}
export function play(m) { if (mode === m) return; mode = m; step = 0; if (ac) next = ac.currentTime + .08; }

function tone(bus, t, f, dur, { type = 'sine', g = .2, to = f, a = .005, cut = 0, det = 0, q = .7 } = {}) {
  const o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(18, to), t + dur); o.detune.value = det;
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(.0008, t + dur); let n = o; if (cut) { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; l.Q.value = q; o.connect(l); n = l; } n.connect(e); e.connect(bus); o.start(t); o.stop(t + dur + .05);
}
function hiss(bus, t, dur, { f = 1200, to = f, q = 1, g = .3, type = 'bandpass', a = .005 } = {}) {
  const s = ac.createBufferSource(), l = ac.createBiquadFilter(), e = ac.createGain(); s.buffer = noiseBuf; s.loop = true; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(l); l.connect(e); e.connect(bus); s.start(t, Math.random()); s.stop(t + dur + .05);
}

// ---------- music ----------
// Exploring: slow Lydian pads with a wandering wooden flute. Battle: 7/8 war drums under a Phrygian riff.
const PADS = [[50, 57, 64, 66], [47, 54, 62, 69], [55, 62, 66, 73], [52, 59, 64, 71]], TUNE = [74, 0, 78, 0, 81, 80, 78, 0, 76, 0, 73, 0, 74, 0, 0, 0, 69, 0, 73, 76, 78, 0, 80, 0, 81, 0, 78, 0, 76, 0, 0, 0];
const RIFF = [38, 38, 50, 38, 39, 38, 45, 38, 38, 50, 38, 43, 41, 39], LEAD = [62, 0, 63, 0, 0, 65, 0, 63, 0, 62, 0, 0, 58, 0, 57, 0, 0, 58, 0, 62, 0, 63, 0, 65, 0, 69, 68, 0], ROOT = [0, 0, -4, 1];
function tick() {
  if (!ac || ac.state !== 'running' || !mode) return; if (next < ac.currentTime) next = ac.currentTime + .05;
  while (next < ac.currentTime + .22) {
    const t = next, s = step++;
    if (mode === 'explore') {
      if (s % 16 === 0) for (const n of PADS[(s / 16) % 4]) { tone(music, t, hz(n), 7.6, { type: 'sawtooth', g: .055, a: 2, cut: 620, det: -6 }); tone(music, t, hz(n), 7.6, { type: 'triangle', g: .07, a: 2.4, cut: 1100, det: 7 }); }
      const k = TUNE[s % 32]; if (k && Math.floor(s / 32) % 2 === 0) { tone(music, t, hz(k), 1.5, { g: .10, a: .07 }); tone(music, t, hz(k) * 2, .9, { g: .018, a: .09 }); hiss(music, t, .22, { f: hz(k) * 2, q: 9, g: .03, a: .04 }); }
      if (s % 8 === 5) tone(music, t, hz(PADS[Math.floor(s / 16) % 4][s % 3] + 24), 2.2, { type: 'triangle', g: .035 }); next += .46;
    } else {
      const bar = Math.floor(s / 14) % 4, i = s % 14, r = ROOT[bar];
      if ([0, 4, 7, 11].includes(i)) { tone(music, t, 92, .34, { g: .6, to: 38 }); hiss(music, t, .07, { f: 300, g: .22, type: 'lowpass' }); }
      if ([3, 10].includes(i)) { hiss(music, t, .17, { f: 1700, to: 700, g: .3, q: .6 }); tone(music, t, 190, .13, { g: .22, to: 110 }); }
      if (i % 2 === 0 || bar === 3) hiss(music, t, .045, { f: 7800, g: .07, type: 'highpass' });
      if (bar === 3 && i > 9) tone(music, t, 150 - (i - 10) * 18, .2, { g: .34, to: 55 });
      tone(music, t, hz(RIFF[i] + r), .19, { type: 'sawtooth', g: .15, cut: 850, q: 5 }); tone(music, t, hz(RIFF[i] + r - 12), .2, { type: 'square', g: .07, cut: 300 });
      const m = LEAD[s % 28]; if (m && s % 112 >= 28) for (const d of [-7, 7]) tone(music, t, hz(m + r + 12), .42, { type: 'sawtooth', g: .05, cut: 2100, a: .02, det: d });
      if (i === 0) for (const n of [50, 57, 62]) tone(music, t, hz(n + r), 1.9, { type: 'sawtooth', g: .035, cut: 900, a: .12 }); next += .145;
    }
  }
}

// ---------- effects ----------
const N = (...a) => tone(fx, ...a), H = (...a) => hiss(fx, ...a);
const S = {
  claw: t => { for (let i = 0; i < 3; i++) H(t + .16 + i * .035, .14, { f: 3400 - i * 500, to: 800, g: .4, q: 2 }); },
  hit: (t, k = 1) => { N(t, 170, .22, { g: .55 * k, to: 44 }); H(t, .12, { f: 900, to: 200, g: .5 * k, type: 'lowpass' }); H(t, .05, { f: 2600, g: .25 * k }); },
  boom: (t, k = 1) => { N(t, 120, .9, { g: .8 * k, to: 26 }); H(t, .9, { f: 1400, to: 80, g: .6 * k, type: 'lowpass' }); H(t + .03, .3, { f: 3200, to: 600, g: .16 }); },
  roar: (t, k = 1) => { for (const [f, d] of [[82, 0], [123, 9], [61, -11]]) tone(fx, t, f / k, 1.05, { type: 'sawtooth', g: .24, to: f / k * .55, a: .09, cut: 780, q: 4, det: d }); H(t, 1, { f: 520 / k, to: 210, g: .55, q: 1.6, a: .1 }); H(t + .05, .7, { f: 1500 / k, to: 600, g: .16, q: 2, a: .1 }); },
  fire: t => { H(t + .2, .75, { f: 420, to: 1500, g: .55, q: .7, a: .06 }); H(t + .2, .6, { f: 120, g: .5, type: 'lowpass', a: .05 }); },
  thunder: (t, k = 1) => { N(t, 62, 2.2, { g: .5 * k, to: 26 }); H(t, 2.6, { f: 700, to: 60, g: .55 * k, type: 'lowpass', a: .05 }); H(t + .5, 1.8, { f: 380, to: 70, g: .3 * k, type: 'lowpass', a: .3 }); },
  zap: t => { for (let i = 0; i < 9; i++) N(t + .2 + i * .045 + Math.random() * .02, 500 + Math.random() * 2600, .05, { type: 'sawtooth', g: .15, to: 120 }); H(t + .2, .5, { f: 4800, to: 900, g: .4 }); S.boom(t + .28, .7); },
  ice: t => { for (let i = 0; i < 12; i++) N(t + .2 + i * .04, 1700 + Math.random() * 3200, .35, { type: 'triangle', g: .07 }); H(t + .2, .8, { f: 5200, to: 2400, g: .2, q: 3 }); },
  water: t => { H(t + .2, 1.1, { f: 320, to: 1250, g: .6, q: .9, a: .2 }); for (let i = 0; i < 6; i++) N(t + .3 + i * .1, 280 + Math.random() * 300, .12, { g: .1, to: 720 }); },
  earth: t => { for (let i = 0; i < 6; i++) { N(t + .25 + i * .05, 90 + Math.random() * 60, .25, { g: .3, to: 40 }); H(t + .25 + i * .05, .12, { f: 700, g: .3, q: .8 }); } },
  wind: t => { H(t + .2, 1.6, { f: 380, to: 1050, g: .5, q: 4, a: .3 }); H(t + .3, 1.4, { f: 900, to: 420, g: .35, q: 5, a: .4 }); },
  dark: t => { for (const f of [55, 58.3, 82]) N(t + .15, f, 1.4, { type: 'sawtooth', g: .18, to: f * .6, cut: 420, a: .25 }); H(t + .2, 1.2, { f: 2400, to: 160, g: .3, q: 3, a: .5 }); },
  holy: t => { [62, 69, 74, 78, 81].forEach((n, i) => N(t + .1 + i * .03, hz(n), 1.5, { type: 'triangle', g: .13, a: .03 })); S.boom(t + .3); },
  plasma: t => { for (const d of [-14, 0, 14]) N(t + .28, 110, 1.25, { type: 'sawtooth', g: .2, to: 220, cut: 2600, q: 6, det: d }); H(t + .28, 1.2, { f: 2600, to: 5200, g: .32, q: 1.5 }); S.boom(t + .62); },
  gun: t => { N(t, 140, .22, { type: 'square', g: .22, to: 40, cut: 700 }); H(t, .3, { f: 1800, to: 260, g: .45, q: .7 }); },
  nuke: t => { S.boom(t, .95); N(t, 58, 2.8, { g: .6, to: 18 }); H(t + .05, 4.2, { f: 700, to: 45, g: .5, type: 'lowpass', a: .03 }); }, spin: t => { N(t, 90, .35, { type: 'sawtooth', g: .08, to: 420, cut: 1400 }); }, hot: t => { H(t, .9, { f: 5200, to: 1800, g: .22, a: .04 }); },
  slayer: t => { H(t, .07, { f: 2600, to: 500, g: .32, q: .6 }); N(t, 190, .09, { type: 'square', g: .13, to: 55, cut: 900 }); },
  mega: t => { S.boom(t, 1.1); N(t, 55, 3.4, { type: 'sawtooth', g: .34, to: 34, cut: 900, a: .05 }); N(t, 220, 3.2, { type: 'sawtooth', g: .13, to: 110, cut: 2000, a: .08 }); N(t, 660, 3, { type: 'sine', g: .06, to: 330, cut: 4000, a: .2 }); H(t, 3.3, { f: 1800, to: 400, g: .42, q: .7, a: .06 }); },
  laser: t => { N(t, 1900, .2, { type: 'sawtooth', g: .15, to: 220, cut: 5200 }); N(t, 950, .16, { type: 'square', g: .07, to: 130, cut: 3000 }); },
  snipe: t => { H(t, .09, { f: 5200, to: 900, g: .6, q: .6 }); N(t, 1500, .32, { type: 'sawtooth', g: .2, to: 90, cut: 4200 }); S.boom(t + .06, .85); H(t + .1, 1.3, { f: 900, to: 90, g: .35, type: 'lowpass' }); },
  boost: t => { S.boom(t, 1.2); N(t, 90, 1.1, { type: 'sawtooth', g: .16, to: 340, cut: 1800, a: .05 }); H(t, 1.3, { f: 900, to: 3200, g: .3 }); },
  sky: t => { S.boom(t, .8); N(t, 70, 1.9, { type: 'sawtooth', g: .3, to: 38, cut: 1100, a: .03 }); N(t, 420, 1.7, { type: 'sawtooth', g: .12, to: 130, cut: 2600, a: .05 }); H(t, 1.9, { f: 2600, to: 500, g: .4, q: .8, a: .03 }); },
  railcharge: t => { for (const d of [0, 7, 12]) N(t, 55 * 2 ** (d / 12), 1.5, { type: 'sawtooth', g: .12, to: 440 * 2 ** (d / 12), cut: 1800, q: 5, a: .5 }); H(t, 1.5, { f: 300, to: 6000, g: .22, q: 3, a: .9 }); for (let i = 0; i < 7; i++) N(t + .25 + i * .15, 300 + i * 130, .1, { type: 'square', g: .07, cut: 2400 }); },
  railfire: t => { N(t, 1800, .7, { type: 'sawtooth', g: .3, to: 60, cut: 5000 }); H(t, .5, { f: 7000, to: 300, g: .7, q: .7 }); S.boom(t, 1.2); N(t, 60, 1.6, { g: .7, to: 24 }); },
  suck: t => { H(t, 5.6, { f: 160, to: 1500, g: .5, q: 2.5, a: 2.5 }); H(t, 5.6, { f: 70, to: 260, g: .7, q: 1, type: 'lowpass', a: 1.5 }); for (const f of [41, 43.6, 61]) N(t, f, 5.6, { type: 'sawtooth', g: .14, to: f * 2.4, cut: 500, a: 2 }); },
  implode: t => { S.boom(t, 1.5); N(t, 48, 3, { g: .9, to: 18 }); H(t, 2.8, { f: 900, to: 50, g: .8, type: 'lowpass' }); H(t, 1.2, { f: 6000, to: 700, g: .3 }); },
  guard: t => { for (const f of [523, 784, 1307]) N(t, f, .55, { type: 'triangle', g: .13 }); H(t, .2, { f: 3000, g: .12 }); }, clang: t => { for (const f of [410, 1130, 1870, 2690]) N(t, f, .5, { type: 'square', g: .06, to: f * .985 }); H(t, .06, { f: 4200, g: .4 }); },
  warn: t => { N(t, 220, .28, { type: 'square', g: .1, cut: 1300 }); N(t + .3, 220, .32, { type: 'square', g: .1, cut: 1300 }); }, win: t => [62, 66, 69, 74, 78].forEach((n, i) => { N(t + i * .11, hz(n), .7, { type: 'triangle', g: .22 }); N(t + i * .11, hz(n - 12), .7, { type: 'sawtooth', g: .06, cut: 1400 }); }),
  lose: t => [62, 58, 55, 50].forEach((n, i) => N(t + i * .24, hz(n), .9, { type: 'triangle', g: .2 })), crack: t => { for (let i = 0; i < 5; i++) H(t + i * .03, .04, { f: 1500 + Math.random() * 2500, g: .5, q: 2 }); N(t, 300, .1, { g: .2, to: 120 }); }, flap: t => { H(t, .34, { f: 260, to: 110, g: .4, q: .8, a: .09, type: 'lowpass' }); H(t + .04, .22, { f: 700, to: 300, g: .1, a: .06 }); }, chest: t => { N(t, 130, .3, { type: 'sawtooth', g: .08, to: 210, cut: 500 }); [74, 78, 81, 86, 90, 93].forEach((n, i) => N(t + .2 + i * .07, hz(n), .9, { type: 'triangle', g: .16 })); }, ui: t => N(t, 660, .09, { type: 'triangle', g: .1, to: 880 }),
};
const KIND = { ball: 'fire', spikes: 'earth', bolt: 'zap', wave: 'water', beam: 'ice', volley: 'wind', eruption: 'fire', singularity: 'dark', nova: 'fire', vortex: 'wind', meteors: 'fire', moon: 'dark', plasma: 'plasma' };
const BREATH = { Fire: 'fire', Magma: 'fire', Solar: 'fire', Phoenix: 'fire', Meteor: 'fire', Frost: 'ice', Crystal: 'ice', Lunar: 'ice', Storm: 'zap', Tempest: 'wind', Dune: 'wind', Aurora: 'ice', Tide: 'water', Abyss: 'water', Shadow: 'dark', Eclipse: 'dark', Void: 'dark', Time: 'dark', Chaos: 'plasma', Earth: 'earth', Cosmic: 'dark', Obsidian: 'dark', Divine: 'fire', Robot: 'plasma' };
export function sfx(name, k) { if (ac && !vol.mute) S[name]?.(ac.currentTime + .005, k); }
export function attack(key, type) { if (key === 'claw') return sfx('claw'); if (key === 'guard') return sfx(type.tier === 'god' ? 'holy' : 'guard'); if (key === 'breath') return sfx(BREATH[type.element] || 'wind'); sfx(KIND[type.special.kind] || 'fire'); }
