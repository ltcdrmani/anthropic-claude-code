// All sound is synthesised with Web Audio, so there are no audio files to load.
let ctx, master, verb, noise, wind, engine, rotor, rain, patter, muted = false; const L = { x: 0, z: 0, yaw: 0 };
export const audio = {
  start() {
    if (ctx) { ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; master = ctx.createGain(); master.gain.value = muted ? 0 : .8; master.connect(comp).connect(ctx.destination);
    const n = ctx.sampleRate * 2; noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const ir = ctx.createBuffer(2, ctx.sampleRate * 1.8, ctx.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let lp = 0; for (let i = 0; i < q.length; i++) { const t = i / q.length; lp += ((Math.random() * 2 - 1) - lp) * (.5 - .4 * t); q[i] = lp * Math.pow(1 - t, 3.2) * (i < 900 ? 0 : 1); } }
    verb = ctx.createConvolver(); verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = .55; verb.connect(vg).connect(master);
    const loop = (f, q, type = 'lowpass') => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(master); s.start(); return { g: g.gain, f: b.frequency }; };
    wind = loop(420, .8, 'bandpass'); rotor = loop(160, 1); rain = loop(1900, .4, 'bandpass'); patter = loop(5200, .5, 'highpass'); const lfo = ctx.createOscillator(), la = ctx.createGain(); lfo.frequency.value = 13; lfo.type = 'sawtooth'; la.gain.value = 120; lfo.connect(la).connect(rotor.f); lfo.start();
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = 38; o2.frequency.value = 57; f.type = 'lowpass'; f.frequency.value = 190; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(master); o.start(); o2.start(); engine = { g: g.gain, o, o2 };
  },
  mute(v) { muted = v; if (master) master.gain.setTargetAtTime(v ? 0 : .8, ctx.currentTime, .05); }, get muted() { return muted; },
  pause(p) { if (ctx) p ? ctx.suspend() : ctx.resume(); },
  listen(x, z, yaw) { L.x = x; L.z = z; L.yaw = yaw; },
  out(x, z, vol, ref = 14) { // distance and left/right placement
    const g = ctx.createGain(), p = ctx.createStereoPanner(); let v = vol, pan = 0, d = 0;
    if (x != null) { const dx = x - L.x, dz = z - L.z; d = Math.hypot(dx, dz); v *= ref / (ref + d); pan = d > 1 ? (dx * Math.cos(L.yaw) - dz * Math.sin(L.yaw)) / d * .75 : 0; }
    g.gain.value = v; p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(master); const s = ctx.createGain(); s.gain.value = .35 + Math.min(1, d / 50); p.connect(s).connect(verb); return g;
  },
  burst(o, f0, f1, dur, vol, type = 'lowpass', q = .7, at = 0) { const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b).connect(g).connect(o); s.start(t, Math.random() * 1.5, dur + .05); },
  tone(o, f0, f1, dur, vol, type = 'sine', at = 0) { const t = ctx.currentTime + at, s = ctx.createOscillator(), g = ctx.createGain(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(g).connect(o); s.start(t); s.stop(t + dur + .03); },
  shot(id, x, z) {
    if (!ctx || muted) return; const k = { pistol: [5200, .16, .55, 170], uzi: [6200, .11, .42, 190], ak: [4600, .17, .5, 140], mg: [4200, .2, .62, 110], sniper: [5200, .5, 1, 85], cannon: [2600, .9, 1.3, 58], rifle: [5600, .16, .5, 155], launcher: [2400, .7, .9, 80], rocket: [2400, .7, .9, 80] }[id] || [5000, .15, .5, 150], o = this.out(x, z, k[2]);
    this.burst(o, k[0] * (.9 + Math.random() * .2), 260, k[1], 1); this.burst(o, 9000, 3000, .022, .8, 'highpass'); this.tone(o, k[3], 38, k[1] * 1.1, 1, 'triangle');
    if (id === 'rocket' || id === 'launcher') this.burst(this.out(x, z, .6), 900, 3800, .8, 1, 'bandpass', .8, .04);
    if (id === 'sniper') { this.burst(this.out(x, z, .2), 2500, 1800, .05, 1, 'bandpass', 4, .5); this.burst(this.out(x, z, .2), 1900, 2600, .05, 1, 'bandpass', 4, .72); }
  },
  boom(x, z, s = 1) { if (!ctx || muted) return; const o = this.out(x, z, 1.5 * s, 26); this.burst(o, 1400, 50, 1.7 * s, 1); this.tone(o, 72, 22, 1.1 * s, 1.2, 'sine'); this.burst(o, 5000, 700, .16, .7); this.burst(o, 900, 300, 1.8, .16, 'bandpass', 1, .35); },
  thunder(near = .5) { if (!ctx || muted) return; const o = this.out(null, 0, .35 + .6 * near); if (near > .45) { this.burst(o, 7000, 900, .22, .8 * near); this.burst(o, 4200, 500, .3, .6 * near, 'lowpass', .7, .1); } for (let i = 0; i < 6; i++) this.burst(o, 420 - i * 45, 45, 1.2 + Math.random() * .9, .9 - i * .11, 'lowpass', .8, .06 + i * (.28 + Math.random() * .22)); this.tone(o, 58, 24, 1.9, .55, 'sine', .08); },
  click(f = 2200, v = .25, at = 0) { if (!ctx || muted) return; this.burst(this.out(null, 0, v), f, f * .6, .04, 1, 'bandpass', 5, at); },
  reload(id, dur) { this.click(1500, .4, .08); this.click(900, .5, dur * .35); this.click(1800, .5, dur * .68); this.click(2600, .5, dur * .88); this.click(2100, .5, dur * .94); },
  step(run, x, z, v = 1) { if (!ctx || muted) return; this.burst(this.out(x, z, (run ? .13 : .07) * v, 5), 900 + Math.random() * 400, 260, .09, 1, 'bandpass', .8); },
  slash() { if (!ctx || muted) return; this.burst(this.out(null, 0, .35), 900, 4200, .16, 1, 'bandpass', 2.5); }, stab() { if (!ctx || muted) return; this.burst(this.out(null, 0, .7), 900, 160, .12, 1); this.tone(this.out(null, 0, .4), 120, 50, .1, 1); },
  hurt() { if (!ctx || muted) return; const o = this.out(null, 0, .5); this.tone(o, 130, 62, .17, .8, 'sawtooth'); this.burst(o, 700, 200, .14, .8); }, hit() { this.click(3200, .22); }, dry() { this.click(2600, .3); },
  pick() { if (!ctx || muted) return; const o = this.out(null, 0, .16); [523, 659, 784].forEach((f, i) => this.tone(o, f, f, .28, .7, 'sine', i * .08)); }, radio() { if (!ctx || muted) return; const o = this.out(null, 0, .11); this.burst(o, 2400, 1900, .12, 1, 'bandpass', 3); this.tone(o, 1150, 1150, .07, .5, 'square', .12); },
  alarm(x, z) { if (!ctx || muted) return; const o = this.out(x, z, .16, 40); for (let i = 0; i < 4; i++) this.tone(o, 420, 760, .55, .7, 'sawtooth', i * .65); },
  drum(v = 1) { if (!ctx || muted) return; const o = this.out(null, 0, .3 * v); this.tone(o, 92, 42, .3, 1); this.burst(o, 700, 120, .08, .35); },
  sting(win) { if (!ctx || muted) return; const o = this.out(null, 0, .16); (win ? [196, 247, 294, 392] : [220, 208, 165, 110]).forEach((f, i) => { this.tone(o, f, f * .998, 1.5, .5, 'sawtooth', i * .16); this.tone(o, f / 2, f / 2, 1.7, .6, 'triangle', i * .16); }); },
  frame(w, eng, heli, wet = 0, inside = false) { if (!ctx) return; const t = ctx.currentTime; wind.g.setTargetAtTime(w * .13, t, .6); wind.f.setTargetAtTime(330 + 170 * Math.sin(t * .4) + w * 160, t, .5); engine.g.setTargetAtTime(eng ? .1 + eng * .07 : 0, t, .15); engine.o.frequency.setTargetAtTime(34 + eng * 26, t, .25); engine.o2.frequency.setTargetAtTime(51 + eng * 38, t, .25); rotor.g.setTargetAtTime(heli * .8, t, .3); rain.g.setTargetAtTime(wet * (inside ? .2 : .15), t, .35); rain.f.setTargetAtTime(inside ? 700 : 1900, t, .2); patter.g.setTargetAtTime(wet * (inside ? .004 : .035), t, .35); },
};
