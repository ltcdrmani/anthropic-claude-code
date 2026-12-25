// Keyboard, touch buttons and optional voice commands, all reduced to one small set of actions.
export const held = {}; const taps = [];
export const tap = a => taps.push(a), drain = () => taps.splice(0);
const HOLD = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', KeyF: 'fire', Enter: 'fire', ControlLeft: 'fire', ControlRight: 'fire' };
const TAP = { Space: 'jump', KeyR: 'reload', KeyQ: 'next', KeyE: 'use', KeyZ: 'scope', KeyV: 'voice', KeyM: 'mute', KeyP: 'pause', Escape: 'pause', Digit1: 'w0', Digit2: 'w1', Digit3: 'w2', Digit4: 'w3', Digit5: 'w4' };
export function initInput(playing, canvas) {
  addEventListener('keydown', e => { if (e.metaKey || e.altKey) return; const h = HOLD[e.code], t = TAP[e.code]; if (!playing()) { if (e.code === 'Escape' || e.code === 'KeyP') tap('pause'); return; } if (h || t) e.preventDefault(); if (h) held[h] = 1; if (t && !e.repeat) tap(t); });
  addEventListener('keyup', e => { const h = HOLD[e.code]; if (h) held[h] = 0; }); addEventListener('blur', () => release());
  canvas.addEventListener('mousedown', e => { if (playing()) { if (e.button === 0) held.fire = 1; else if (e.button === 2) tap('scope'); } }); addEventListener('mouseup', () => held.fire = 0); canvas.addEventListener('contextmenu', e => e.preventDefault());
  for (const b of document.querySelectorAll('[data-hold]')) { const k = b.dataset.hold; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); held[k] = 1; b.classList.add('on'); }); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { held[k] = 0; b.classList.remove('on'); }); }
  for (const b of document.querySelectorAll('[data-tap]')) b.addEventListener('pointerdown', e => { e.preventDefault(); tap(b.dataset.tap); });
}
export function release() { for (const k in held) held[k] = 0; }

// Voice: works in Chrome and Edge when the page is allowed to use the microphone.
const WORDS = [[/\b(hold|cease|stop fire|stop firing)\b/, () => held.fire = 0], [/\b(fire|shoot|attack|stab)\b/, () => pulse('fire', 900)], [/\breload\b/, () => tap('reload')], [/\bjump\b/, () => tap('jump')], [/\bknife\b/, () => tap('w0')], [/\bpistol\b/, () => tap('w1')], [/\b(uzi|oozie|uzis)\b/, () => tap('w2')], [/\bmachine ?gun\b/, () => tap('w3')], [/\bsniper\b/, () => tap('w4')], [/\b(next|change|switch)\b/, () => tap('next')], [/\b(scope|zoom)\b/, () => tap('scope')], [/\b(enter|exit|use|tank|open)\b/, () => tap('use')], [/\b(forward|go|run|move|climb)\b/, () => { held.down = 0; held.up = 1; }], [/\b(back|retreat)\b/, () => { held.up = 0; pulse('down', 1200); }], [/\bstop\b/, () => { held.up = held.down = 0; }], [/\bleft\b/, () => pulse('left', 330)], [/\bright\b/, () => pulse('right', 330)], [/\bpause\b/, () => tap('pause')]];
const pulse = (k, ms) => { held[k] = 1; clearTimeout(pulse[k]); pulse[k] = setTimeout(() => held[k] = 0, ms); };
export function runCommand(text) { let n = 0, t = ' ' + text.toLowerCase() + ' '; if (/machine ?gun/.test(t)) t = t.replace(/machine ?gun/, ' machinegun '); for (const [re, f] of WORDS) if (re.test(t)) { f(); n++; if (n === 1 && f === WORDS[0][1]) break; } return n; }
let rec = null;
export const voice = {
  on: false,
  toggle(say) {
    if (this.on) { this.on = false; rec?.stop(); say('Voice commands off'); return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) { say('This browser has no voice recognition. Try Chrome.'); return; }
    rec = new SR(); rec.continuous = true; rec.interimResults = true; rec.lang = 'en-IN'; let seen = {};
    rec.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) { const words = e.results[i][0].transcript.trim().split(/\s+/), from = seen[i] || 0; if (words.length > from) { const t = words.slice(from).join(' '); if (runCommand(t) || e.results[i].isFinal) { seen[i] = words.length; say('“' + t + '”'); } } } };
    rec.onerror = e => { if (/not-allowed|service-not-allowed|audio-capture/.test(e.error)) { this.on = false; say('Microphone is blocked on this page, so voice commands are off.'); } }; rec.onend = () => { seen = {}; if (this.on) try { rec.start(); } catch {} };
    try { rec.start(); this.on = true; say('Voice on. Say: fire, reload, jump, next, left, right, go, stop'); } catch { say('Voice commands could not start.'); }
  },
};
