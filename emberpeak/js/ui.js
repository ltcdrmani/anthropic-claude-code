// Interface: heads-up display, panels and floating numbers. Names are player text, so they only ever go in as textContent.
import { FORM_GROUPS } from './forms.js';
import { TYPES, TYPE, STAGES, stageOf, statsOf, playerMoves, isGod, fmt, css, STORE } from './data.js';
import { active, priceOf } from './state.js';

export const $ = id => document.getElementById(id);
const I = { time: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2.600a7.400 7.400 0 1 1 0 14.800 7.400 7.400 0 0 1 0-14.800zM8.700 8.300v7.400h2.300V8.300zm4.300 0v7.400h2.300V8.300z', mind: 'M12 2a8 8 0 0 0-8 8c0 2.600 1.200 4.600 3 6v5h9v-3h2.500v-4H20.500L19 10a7 7 0 0 0-7-8zm0 4a4 4 0 1 1-4 4h2a2 2 0 1 0 2-2z', blaster: 'M7 7c2.200 0 3.600 1.600 5 3.300C13.400 8.600 14.800 7 17 7a5 5 0 0 1 0 10c-2.200 0-3.600-1.600-5-3.300C10.600 15.400 9.200 17 7 17A5 5 0 0 1 7 7zm0 2.800a2.200 2.200 0 0 0 0 4.400c1 0 2-1 3.200-2.200C9 10.800 8 9.800 7 9.800zm10 0c-1 0-2 1-3.200 2.200 1.200 1.200 2.200 2.200 3.200 2.200a2.200 2.200 0 0 0 0-4.400z', team: 'M8 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zm0 2c-3.500 0-7 1.800-7 4.500V20h14v-2.500C15 14.800 11.500 13 8 13zM16 6h7v2.500h-7z', control: 'M12 2c5.500 0 10 4 10 9h-3c0-3.300-3-6-7-6-4.400 0-7 3-7 6.500S7.800 17 11 17s5-2 5-4.500S14.500 9 12.500 9 9.500 10 9.500 12H7c0-3 2-5.500 5.500-5.500S19 9 19 12.500 16 20 11 20 2 16.500 2 11.500 6 2 12 2z', grow: 'M12 1l6 7h-4v5h-4V8H6zM3 15h2v5h14v-5h2v7H3z', world: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm-1.500 2.300c-1.800.6-3 1.800-3.500 3.400l2.500 1.500 2-1.200-.5-1.700 1.200-1zM13 12.500l-1 2.200 1.500 2.200c1.500-.4 2.700-1.500 3.200-3zM1 11h3v2H1zM20 11h3v2h-3zM11 0h2v3h-2zM11 21h2v3h-2zM3.500 5l1.500-1.500 2 2L5.500 7zM17 18.500l1.500-1.500 2 2-1.500 1.500zM17 5.500l2-2L20.500 5l-2 2zM3.500 19l2-2L7 18.500l-2 2z', orbit: 'M12 8.500a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7zM2.200 17.300C.5 14.500 4.500 9.500 11 5.800S22.600 1.500 23.500 4.200c.6 1.700-1 4.300-3.700 6.900l-1.300-1.500c1.900-1.900 3-3.600 2.700-4.500-.5-1.300-4.800-.2-9.200 2.400S3.600 14.900 4.200 16.200c.3.7 1.900.7 4 .1l.5 1.900c-3.200.9-5.700.7-6.500-.9zM18 15.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z', hack: 'M2 3h20v18H2zM4 7v12h16V7zM6 9.500l1.400-1.400 3.900 3.900-3.900 3.900L6 14.500 8.500 12zM12 14.500h6v2h-6z', morph: 'M12 3a9 9 0 0 1 8.5 6H23l-4 5-4-5h2.3A6 6 0 0 0 7 8.700L4.700 6.700A9 9 0 0 1 12 3zM5 10l4 5H6.700A6 6 0 0 0 17 15.300l2.300 2A9 9 0 0 1 3.500 15H1z', ak: 'M1 9l5 1h5l1-1h5l1-1h1v1h4v2h-6v1h-3c0 3 1 5 3 7l-3 1c-2-2-3-5-3-8h-1l-2 4H6l1-4-1-1-5 2z', copy: 'M8 2h13v13h-4V6H8zM3 8h12v13H3zM9 10.500l-3.500 4h2V18h3v-3.500h2z', laser: 'M2 6h13v2h2v3h-7l-1 2H7l-1 6H2l1.500-8H2zM18.500 8.700H23v1.600h-4.500zM18 5.500l3-2 .8 1.200-3 2zM18 13.500l3 2 .8-1.200-3-2z', slayer: 'M2 7h10v2h10v2H12v1h10v2H12v2H9l-2 5H4l1-5H2z', snipe: 'M1 11h3l1-1h5V9h6v1h7v2h-7l-1 1h-3l-1 4H9l1-4H6l-2 3H1zM8 5h7v2h-2v2h-3V7H8z', sky: 'M12 1l3 5 7-2-4 6 2 3h-5l3 10-6-7-6 7 3-10H4l2-3-4-6 7 2z', claw: 'M4 21C4 13 6 7 11 2c-1 6-1 12-3 19zM10 22c0-8 2-14 7-19-1 6-1 13-3 19zM16 22c0-6 1-11 5-15 0 5-1 10-2 15z', breath: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 4 1-2 2-5 1-9zm0 12c-1 2-2 2-2 4a2 2 0 0 0 4 0c0-2-1-2-2-4z', guard: 'M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5zm0 3v14c3-2 5-4 5-7V7z', mini: 'M12 6c2 0 3 1 3 3l7-4c0 6-3 9-7 10l-3 6-3-6C5 14 2 11 2 5l7 4c0-2 1-3 3-3zM17 1l1 2 2 1-2 1-1 2-1-2-2-1 2-1z', titan: 'M1 7h6l1 2h9V7h3v10h-3v-2H8l-1 2H1zm9 4v2h5v-2zM21 9l2-2v10l-2-2z', gun: 'M1 8h7v2h14v1H8v1h14v1H8v1h14v1H8v2H6l-1 4H2l1-4H1zm2-4h4v3H3z', rail: 'M2 9h13l2 2h5v2h-5l-2 2H2zm3 2v2h8v-2zM5 5h2v3H5zm4 0h2v3H9zM5 16h2v3H5zm4 0h2v3H9zM19 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1z', special: 'M12 1l2.6 7.2L22 9l-5.600 4.700L18 21l-6-4-6 4 1.600-7.300L2 9l7.400-.8z', gem: 'M7 3h10l5 6-10 13L2 9zm1.500 2L6 8h4zm7 0L14 8h4zM12 5l-2 3h4zM6 10l5 7-2-7zm12 0l-3 0-2 7z', egg: 'M12 2c4 0 8 7 8 12a8 8 0 0 1-16 0C4 9 8 2 12 2z', dragon: 'M2 4c5 0 8 2 10 5 1-3 4-5 10-5-2 2-3 5-3 8-2-1-4 0-5 2l1 3 3 1-2 3c-4 1-7-1-8-4-1-2-3-4-6-5 1-3 1-6 0-8z', fly: 'M12 21l-2-7C7 12 4 12 1 14 2 8 5 4 10 3c-1 3 0 5 2 7 2-2 3-4 2-7 5 1 8 5 9 11-3-2-6-2-9 0z', up: 'M12 4l9 10h-5v6H8v-6H3z', down: 'M12 20l9-10h-5V4H8v6H3z', sound: 'M3 9h4l6-5v16l-6-5H3zm12-1c3 2 3 6 0 8zm2-4c6 4 6 12 0 16l-1-2c4-3 4-9 0-12z', x: 'M5 3l7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z' };
export const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const shell = t => `<span class="shell" style="background:linear-gradient(160deg,${css(t.look.tip)},${css(t.look.base)} 55%,${css(t.look.dark)})"></span>`;
export const stageName = d => STAGES[stageOf(d)].name;
const set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };

export function setup() {
  $('bEggs').innerHTML = icon('egg') + '<span>Eggs</span>'; $('bNest').innerHTML = icon('dragon') + '<span>Dragons</span>'; $('bSound').innerHTML = icon('sound') + '<span>Settings</span>';
  $('fly').innerHTML = icon('fly') + '<span>Fly</span><kbd>F</kbd>'; $('up').innerHTML = icon('up'); $('down').innerHTML = icon('down');
  $('mini').innerHTML = icon('mini') + '<span>Both</span><kbd>B</kbd>'; $('mini').ariaLabel = 'Control your mini dragon';
  $('titan').innerHTML = icon('titan') + '<span>Titan</span><kbd>H</kbd><i></i>'; $('titan').ariaLabel = 'Titan Cannon, giant bullet and plasma beam';
  $('morph').innerHTML = icon('morph') + '<span>Morph</span><kbd>X</kbd>'; $('morph').ariaLabel = 'Morph into another dragon or an object';
  $('copy').innerHTML = icon('copy') + '<span>Copy</span><kbd>Z</kbd>';
  $('ak').innerHTML = icon('ak') + '<span>AK-47</span><kbd>K</kbd><i></i>'; $('ak').ariaLabel = 'AK-47, giant laser';
  if (!STORE) $('hack').innerHTML = icon('hack') + '<span>Hack</span><kbd>J</kbd>'; if (!STORE) $('hack').ariaLabel = 'Hacker mode';
  $('orbit').innerHTML = icon('orbit') + '<span>Orbit</span><kbd>O</kbd><i></i>'; $('orbit').ariaLabel = 'Orbit Cannon, destroys every god dragon';
  if (!STORE) { $('mind').innerHTML = icon('mind') + '<span>Mind</span><kbd>Q</kbd><i></i>'; $('mind').ariaLabel = 'Mind Control the dragon you are fighting'; }
  if (!STORE) { $('time').innerHTML = icon('time') + '<span>Time</span><kbd>N</kbd><i></i>'; $('time').ariaLabel = 'Time Stop: pause time, then make the dragons hit themselves'; }
  if (!STORE) $('world').innerHTML = icon('world') + '<span>World</span><kbd>P</kbd><i></i>'; if (!STORE) $('world').ariaLabel = 'World Orbit, swallows and explodes the whole world';
  $('grow').innerHTML = icon('grow') + '<span>Grow</span><kbd>U</kbd>'; $('grow').ariaLabel = 'Grow bigger and stronger';
  $('control').innerHTML = icon('control') + '<span>Control</span><kbd>E</kbd><i></i>'; $('control').ariaLabel = STORE ? 'Win wild dragons over to your team' : 'Suck up every dragon and control them';
  $('team').innerHTML = icon('team') + '<span>Team</span><kbd>L</kbd>'; $('team').ariaLabel = 'Your team, remove dragons';
  $('blaster').innerHTML = icon('blaster') + '<span>Blaster</span><kbd>I</kbd><i></i>'; $('blaster').ariaLabel = STORE ? 'Star Blaster, homing exploding bullet' : 'Infinity Blaster, exploding bullet with infinite damage';
  $('laser').innerHTML = icon('laser') + '<span>Laser</span><kbd>R</kbd>'; $('laser').ariaLabel = 'Laser pistol';
  $('slayer').innerHTML = icon('slayer') + '<span>Slayer</span><kbd>V</kbd><i></i>'; $('slayer').ariaLabel = 'Heavy machine gun on your head';
  $('snipe').innerHTML = icon('snipe') + '<span>Sniper</span><kbd>T</kbd><i></i>'; $('snipe').ariaLabel = 'Tail sniper, exploding plasma shot';
  $('gun').innerHTML = icon('gun') + '<span>Nukes</span><kbd>G</kbd><i></i>'; $('gun').ariaLabel = 'Nuke minigun, hold to fire';
  $('bEggs').ariaLabel = 'Eggs'; $('bNest').ariaLabel = 'Dragons'; $('bSound').ariaLabel = 'Sound and settings';
}
export const gems = n => { $('gems').innerHTML = icon('gem') + Math.floor(n).toLocaleString('en'); $('gems').ariaLabel = n + ' diamonds'; };

/** Darken a colour until white text reads on it. */
const deep = h => { let c = [h >> 16, h >> 8 & 255, h & 255]; const l = (c[0] * .3 + c[1] * .59 + c[2] * .11); if (l > 105) c = c.map(v => v * 105 / l); return `rgb(${c.map(Math.round)})`; };

export function moveButtons(type, press) {
  const L = TYPE[type].look, cs = ['linear-gradient(150deg,#a02fd0,#3a1a78)', deep(type === 'obsidian' ? 0x7a2036 : L.mem), '#3b6a86', css(L.dark), 'linear-gradient(150deg,#1d6f8c,#24304f)'], box = $('moves'); box.textContent = '';
  playerMoves(type).forEach((m, i) => { const b = el('button', 'mv'); b.id = 'mv-' + m.key; b.style.setProperty('--c', i === 3 ? `linear-gradient(150deg,${deep(L.base)},${deep(L.dark)})` : cs[i]); b.innerHTML = `<kbd>${i + 1}</kbd>${icon(m.key)}<i></i>`; b.insertBefore(el('span', '', m.name), b.lastChild); b.ariaLabel = m.name; b.onpointerdown = e => { e.preventDefault(); press(m.key); }; b.onclick = e => { if (e.detail === 0) press(m.key); }; box.append(b); });
}
export function cooldowns(type, f, now, want, urge, railAt = 0, skyAt = 0) { for (const m of playerMoves(type)) { const b = $('mv-' + m.key); if (!b) continue; const left = m.key === 'sky' ? Math.max(0, skyAt - now) / m.cd : m.key === 'rail' ? Math.max(0, railAt - now) / m.cd : f ? Math.max(0, f.cd[m.key] - now) / m.cd : 0; b.lastChild.style.transform = `scaleY(${Math.min(1, left).toFixed(3)})`; b.classList.toggle('want', want === m.key); b.classList.toggle('urge', urge && m.key === 'guard'); } }

const LAB = { burn: 'Burning', stun: 'Stunned', slow: 'Slowed', weaken: 'Weakened', blind: 'Blinded', thorns: 'Thorns' };
export function plate(who, d, f, now) {
  const s = statsOf(d), hp = f ? f.hp : s.hp, max = f ? f.max : s.hp, q = max === Infinity ? 1 : hp / max;
  set(who + 'Name', d.name); set(who + 'Sub', `Level ${d.level} ${stageName(d)}` + (d.name === TYPE[d.type].name ? '' : ', ' + TYPE[d.type].name)); set(who + 'HpN', !STORE && max === Infinity ? '∞ health' : `${fmt(hp)} / ${fmt(max)}`); set(who + 'Pow', `Power ${fmt(s.power)}`);
  const b = $(who + 'Hp'); b.style.transform = `scaleX(${q})`; b.className = max === Infinity ? 'inf' : q < .3 ? 'low' : ''; $(who + 'Shield').style.transform = `scaleX(${f && max !== Infinity ? Math.min(1, f.shield / max) : 0})`;
  const st = f ? Object.keys(LAB).filter(k => (f.st[k] || 0) > now).map(k => LAB[k]) : []; if (f?.poison) st.push('Poison ×' + f.poison); if (f?.shield > 0) st.push('Shield'); set(who + 'St', st.join(', '));
}

// ---------- floating numbers and name tags ----------
const floats = [];
export function pop(p, text, cls = '') { const e = el('div', 'dmg ' + cls, text); $('float').append(e); floats.push({ e, p: p.clone(), t: 0, dx: (Math.random() - .5) * 60, dur: cls.includes('inf') ? 1.9 : 1.15 }); if (floats.length > 26) floats.shift().e.remove(); }
export function floatsUpdate(dt, project) { for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i]; f.t += dt; const k = f.t / f.dur; if (k >= 1) { f.e.remove(); floats.splice(i, 1); continue; } const s = project(f.p); f.e.style.opacity = s.ok ? Math.min(1, (1 - k) * 2.5) : 0; f.e.style.transform = `translate(${s.x + f.dx * k}px,${s.y - 30 - 95 * (1 - (1 - k) ** 2)}px) translate(-50%,-50%) scale(${1 + .5 * Math.max(0, 1 - f.t * 7)})`; } }
export function tag(b) { const e = el('div', 'tag' + (TYPE[b.data.type].tier === 'legendary' ? ' leg' : TYPE[b.data.type].tier === 'dark' ? ' dark ' + b.data.type : '')); e.append(el('span', '', b.data.name + ' '), el('b', '', b.data.level)); e.hidden = true; $('float').append(e); return e; }

// ---------- panels ----------
let restore = null;
export function open(title, { onClose } = {}) {
  const p = $('panel'), h = el('header'), t = el('h2', '', title); t.id = 'pTitle'; p.textContent = ''; h.append(t); if (onClose) { const x = el('button', 'x'); x.innerHTML = icon('x'); x.ariaLabel = 'Close'; x.onclick = onClose; h.append(x); }
  p.append(h); if (p.hidden) restore = document.activeElement; p.hidden = false; p.scrollTop = 0; return p;
}
export function close() { $('panel').hidden = true; restore?.focus?.({ preventScroll: true }); restore = null; }
const kv = rows => { const d = el('dl', 'kv'); for (const [k, v, more] of rows) { const dd = el('dd', '', v); if (more) dd.append(el('span', '', ' ' + more)); d.append(el('dt', '', k), dd); } return d; };
function typeFacts(t) { const god = t.tier === 'god', s = statsOf({ type: t.id, level: 1 }); return kv([['Element', t.element], ['Health', fmt(s.hp), god ? 'at every level' : 'at level 1'], ['Power', fmt(s.power), god ? 'on every move' : 'at level 1'], ['Breath', t.breath], ['Special', t.special.name, t.special.desc]]); }

const HACKS = [['god', 'Can’t be hurt', 'Your health never drops.'], ['nocd', 'No waiting', 'Every weapon and move recharges at once.'], ['speed', 'Triple speed', 'Run and fly three times faster.'], ['freeze', 'Freeze everyone', 'All other dragons stop like statues.'], ['dance', 'Dance party', 'Every dragon dances instead of fighting.'], ['vision', 'Hacker vision', 'See the valley in green code colors.']];
const WEAK = [['weak', 'Weak spot', 'Your hits do triple damage to the dragon you fight.'], ['onehit', 'One-hit knockout', 'Any hit beats any dragon, even a god.'], ['shields', 'Break shields', 'Nobody can guard or raise a shield.'], ['jam', 'Jam their attacks', 'Everything your rival tries misses you.']];
const OWNER = [['crown', 'Owner’s crown', 'A golden crown and an OWNER badge.'], ['follow', 'Everyone obeys', 'All dragons follow you and never start a fight.']];
const ORDERS = [['grow', 'Grow', 'Bigger and stronger, every time you use it.'], ['shrink', 'Normal size', 'Back to your usual size and strength.'], ['bring', 'Bring everyone', 'Calls every dragon in the valley to you.'], ['kick', 'Kick a dragon', 'Removes the one you are fighting, or the nearest.'], ['kickall', 'Kick everyone', 'Empties the valley for a minute, gods too.'], ['revive', 'Bring dragons back', 'Fills the valley again after the World Orbit.'], ['free', 'Free your army', 'Lets go of every dragon you control.'], ['own', 'Own every dragon', 'Adds every dragon to your collection.']];
const PROBES = [['scan', 'Scan for weaknesses', 'Shows the nearest dragon’s health, power and weakness.'], ['virus', 'Send a virus', 'Drains a dragon, then jumps to the ones nearby.']];
const RUNS = [['crash', 'Crash a dragon', 'Shuts down the one you are fighting, or the nearest. Gods lose a third of their health.'], ['warp', 'Teleport to a god', 'Jumps you to the nearest rival god.'], ['level', '10 levels up', 'Your dragon grows on the spot.'], ['chests', 'Open every chest', 'Unlocks all the treasure in the valley.'], ['gems', 'Hack the bank', 'Adds 1,000,000 diamonds.']];
/** The hacker's terminal: switches that stay on, and programs that run once. */
export function hack({ on, calm, onToggle, onRun, onClose }) {
  const p = open('Hacker mode', { onClose }), log = el('pre', 'log'), sw = el('div', 'hacks'), wk = el('div', 'hacks'), ow = el('div', 'hacks'), rn = el('div', 'hacks'); log.setAttribute('aria-hidden', 'true'); let text = '> connecting to dragon master...\n> cracking the dragon code... done\n> ACCESS GRANTED', n = calm ? 1e9 : 0;
  const type = () => { if (!log.isConnected) return; n = Math.min(n + 3, text.length); log.textContent = text.slice(0, n); log.scrollTop = 1e6; if (n < text.length) setTimeout(type, 24); }, say = t => { const idle = n >= text.length; text += '\n> ' + t; if (calm) n = text.length; if (idle) type(); };
  const make = (box, [k, name, desc], fn) => { const b = el('button'); b.dataset.hack = k; b.append(el('b', '', name), el('span', '', desc)); b.onclick = () => fn(k); box.append(b); return b; }, show = () => { for (const b of p.querySelectorAll('[data-hack]:has(i)')) { const v = on[b.dataset.hack]; b.ariaPressed = v; b.lastChild.textContent = v ? 'ON' : 'OFF'; } };
  const flip = k => { onToggle(k); show(); say(`${k}.exe ${on[k] ? 'running' : 'stopped'}`); };
  for (const h of PROBES) make(wk, h, k => { const out = onRun(k); if (out) { p.scrollTop = 0; for (const t of out) say(t); } }); for (const [box, list] of [[ow, OWNER], [wk, WEAK], [sw, HACKS]]) for (const h of list) make(box, h, flip).append(el('i')); for (const h of ORDERS) make(ow, h, onRun); for (const h of RUNS) make(rn, h, onRun);
  p.append(log, el('h3', '', 'Owner hacks'), ow, el('h3', '', 'Vulnerability hacks'), wk, el('h3', '', 'Switch on or off'), sw, el('h3', '', 'Run once'), rn); show(); type();
}
/** The dragons under control, each with a button that sends it back to the wild. */
export function team(list, inside, { onRemove, onInside, onAll, onClose }) {
  const top = $('panel').hidden ? 0 : $('panel').scrollTop, p = open('Your team', { onClose }), n = list.length + inside; if (!n) { p.append(el('p', 'lead', 'Nobody is on your team. Use Control to suck up dragons.')); return; }
  p.append(el('p', 'lead', 'Dragons you remove go back to the wild. You can fight them or catch them again.')); const all = el('button', 'big', `Remove all ${n}`); all.id = 'teamAll'; all.style.width = '100%'; all.onclick = onAll; p.append(all);
  const box = el('div', 'team'), row = (name, sub, label, fn) => { const r = el('div'), t = el('span'), b = el('button', '', 'Remove'); t.append(el('b', '', name), el('small', '', sub)); b.ariaLabel = label; b.onclick = fn; r.append(t, b); box.append(r); };
  for (const r of list) row(r.data.name, `Level ${r.data.level}`, `Remove ${r.data.name}`, () => onRemove(r)); if (inside) row(`${inside} more inside you`, 'They make your team hit harder', `Remove the ${inside} dragons inside you`, onInside);
  p.append(box); p.scrollTop = top;
}
/** Every body the dragon can take. Its own comes first. */
export function morph(d, now, { tab, objects, obj, onTab, onPick, onObject, onClose }) {
  const p = open('Morph into', { onClose }), top = el('div', 'seg'); top.role = 'group'; top.ariaLabel = 'Morph into'; for (const [k, n] of [['dragons', 'Dragons'], ['objects', 'Objects']]) { const b = el('button', '', n); b.dataset.tab = k; b.ariaPressed = k === tab; b.onclick = () => onTab(k); top.append(b); } p.append(top);
  if (tab === 'objects') {
    p.append(el('p', 'lead', 'You can still move, fly and use every weapon. Wild dragons will not recognise you.')); if (obj) { const b = el('button', 'big', 'Turn back into a dragon'); b.id = 'unprop'; b.style.width = '100%'; b.style.marginBottom = '10px'; b.onclick = () => onObject(null); p.append(b); }
    const g = el('div', 'eggs'); for (const o of objects) { const e = el('button', 'egg'), i = el('img'); i.src = o.pic; i.alt = ''; i.width = i.height = 76; e.dataset.obj = o.id; e.ariaPressed = o.id === obj; e.append(i, el('span', '', o.name)); e.onclick = () => onObject(o.id); g.append(e); } p.append(g); return;
  }
  p.append(el('p', 'lead', `${d.name} keeps its name and level.${STORE ? ' Its strength stays the same; only its looks and moves change.' : !STORE && isGod(d) ? ' It stays infinite in every form.' : ''} Your mini dragon changes too.`));
  const find = el('input'), none = el('p', 'lead', 'No dragon has that name.'); find.type = 'text'; find.id = 'find'; find.placeholder = 'Search dragons'; find.ariaLabel = 'Search dragons'; find.autocomplete = 'off'; none.hidden = true; p.append(find, none);
  const tile = (g, q, label, cls = '') => { const e = el('button', 'egg' + cls); e.dataset.form = q.id; e.ariaPressed = !obj && q.id === now; e.innerHTML = shell(q) + `<span>${label}</span>`; e.onclick = () => onPick(q.id); g.append(e); };
  for (const [name, list] of [['Gods', [TYPE.divine, TYPE.darkgod, TYPE.stormgod, TYPE.wargod]], ['Elemental dragons', TYPES.filter(q => q.tier === 'elemental')], ['Legendary dragons', TYPES.filter(q => q.tier === 'legendary')], ...FORM_GROUPS]) { const s = el('section'), g = el('div', 'eggs'); for (const q of list) tile(g, q, q.id === d.type ? `${q.name} (you)` : q.name); s.append(el('h3', '', name), g); p.append(s); }
  find.oninput = () => { const w = find.value.trim().toLowerCase(); let any = false; for (const s of p.querySelectorAll('section')) { const all = s.firstChild.textContent.toLowerCase().includes(w); let n = 0; for (const e of s.querySelectorAll('.egg')) { e.hidden = !(all || e.textContent.toLowerCase().includes(w)); n += !e.hidden; } s.hidden = !n; any ||= n > 0; } none.hidden = any; };
}

/** Egg shop. `first` limits it to the free starter eggs. */
export function eggShop(s, { sel, first, onSel, onBuy, onClose }) {
  const top = $('panel').hidden ? 0 : $('panel').scrollTop, keep = document.activeElement?.dataset?.egg, p = open(first ? 'Choose your first egg' : 'Eggs', { onClose: first ? null : onClose }), t = TYPE[sel], price = priceOf(s, sel);
  if (!first) { const g = el('p', 'lead', `You have ${s.crystals.toLocaleString('en')} diamonds. Win battles and open chests to find more.`); p.append(g); }
  p.append(Object.assign(el('h3', '', t.name + (t.tier === 'legendary' ? ', a legendary dragon' : t.tier === 'god' ? ', the God Egg' : '')), { style: 'margin-top:12px' }), el('p', 'lead', t.blurb), typeFacts(t));
  const b = el('button', 'big'); b.style.width = '100%'; b.id = 'buy'; const short = price - s.crystals; b.disabled = short > 0; b.textContent = short > 0 ? `${short} more diamonds needed` : price ? `Buy for ${price} diamonds` : !STORE && t.tier === 'god' ? 'Hatch the God Egg for free' : `Hatch the ${t.name} egg`; b.onclick = () => onBuy(sel); p.append(b);
  for (const [tier, name] of first ? [['god', 'The God Egg'], ['elemental', 'Elemental eggs']] : [['god', 'The God Egg'], ['elemental', 'Elemental eggs'], ['legendary', 'Legendary eggs']]) {
    p.append(el('h3', '', name)); const g = el('div', 'eggs'); for (const q of TYPES.filter(q => q.tier === tier)) { const c = priceOf(s, q.id), e = el('button', 'egg' + (tier === 'god' ? ' god' : '') + (c > s.crystals ? ' poor' : '')); e.dataset.egg = q.id; e.ariaPressed = q.id === sel; e.innerHTML = shell(q) + `<span>${tier === 'god' ? 'God Egg' : q.name}</span>` + `<small>${c ? icon('gem') + c : 'Free'}</small>`; e.onclick = () => onSel(q.id); g.append(e); } p.append(g); }
  p.scrollTop = top; if (keep) p.querySelector(`[data-egg="${keep}"]`)?.focus({ preventScroll: true });
}

export function nest(s, { sel, stage, onSel, onStage, onActive, onName, onEggs, onClose }) {
  const d = s.dragons.find(q => q.id === sel), t = TYPE[d.type], top = $('panel').hidden ? 0 : $('panel').scrollTop, p = open(d.name, { onClose }), st = statsOf(d);
  p.append(el('p', 'lead', `Level ${d.level} ${stageName(d)}, ${t.name}`), kv([['Health', fmt(st.hp)], ['Power', fmt(st.power)], ['Victories', String(d.wins)], ['Special', t.special.name, t.special.desc], ...(isGod(d) || stageOf(d) === 2 ? [] : [['Next stage', `${STAGES[stageOf(d) + 1].name} at level ${STAGES[stageOf(d) + 1].from}`]])]));
  if (!isGod(d)) { const g = el('div', 'seg'); g.role = 'group'; g.ariaLabel = 'Preview a growth stage'; STAGES.forEach((q, i) => { const b = el('button', '', q.name); b.ariaPressed = i === stage; b.onclick = () => onStage(i); g.append(b); }); p.append(g); } else p.append(el('p', '', 'Divine hatched fully grown.'));
  p.append(el('p', '', 'Drag to turn your dragon. Scroll or pinch to look closer.'));
  const r = el('div', 'row'), a = el('button', 'big', s.active === d.id ? 'Exploring now' : `Explore with ${d.name}`); a.disabled = s.active === d.id; a.onclick = () => onActive(d.id); r.append(a); p.append(r);
  const l = el('label', '', 'Name'), i = el('input'); i.type = 'text'; i.id = 'rename'; l.htmlFor = 'rename'; i.maxLength = 18; i.value = d.name; i.autocomplete = 'off'; i.onchange = () => onName(d.id, i.value); p.append(l, i);
  p.append(el('h3', '', s.dragons.length === 1 ? 'Your dragon' : `Your ${s.dragons.length} dragons`)); const L = el('div', 'list'); for (const q of s.dragons) { const b = el('button'); b.ariaPressed = q.id === sel; b.innerHTML = shell(TYPE[q.type]); const x = el('span'); x.append(el('b', '', q.name), el('small', '', `Level ${q.level} ${stageName(q)}, ${TYPE[q.type].name}`)); b.append(x); if (q.id === s.active) b.append(el('em', '', 'Active')); b.onclick = () => onSel(q.id); L.append(b); } p.append(L);
  const e = el('div', 'row'), g = el('button', 'quiet', 'Get another egg'); g.onclick = onEggs; e.append(g); p.append(e); p.scrollTop = top;
}

export function hatching(type) { const p = open(type === 'divine' ? 'The God Egg' : `${TYPE[type].name} egg`), m = el('p', 'lead', 'Tap the egg to help it hatch.'); m.id = 'hMsg'; const r = el('div', 'row'), b = el('button', 'big', 'Tap the egg'); b.id = 'tapEgg'; r.append(b); p.append(m, r); b.focus({ preventScroll: true }); return b; }
export function naming(type, done) {
  const t = TYPE[type], p = open(`It’s a ${t.name} dragon`.replace('a E', 'an E').replace('a A', 'an A').replace('a O', 'an O')), f = el('form'), l = el('label', '', 'Name your dragon'), i = el('input'), b = el('button', 'big', 'Set out together'); i.type = 'text'; i.id = 'newName'; l.htmlFor = 'newName'; i.maxLength = 18; i.placeholder = t.name; i.autocomplete = 'off'; b.style.cssText = 'width:100%;margin-top:14px'; f.append(l, i, b); f.onsubmit = e => { e.preventDefault(); i.blur(); done(i.value); }; p.append(el('p', 'lead', t.blurb), f, typeFacts(t)); if (!matchMedia('(pointer:coarse)').matches) i.focus();
}
export function settings(s, { onSound, onQuality, onClose }) {
  const p = open('Sound and settings', { onClose }); for (const [k, n] of [['music', 'Music volume'], ['fx', 'Battle sound volume']]) { const l = el('label', '', n), r = el('input'); r.type = 'range'; r.id = 'v-' + k; l.htmlFor = r.id; r.min = 0; r.max = 100; r.value = s.sound[k] * 100; r.oninput = () => onSound({ [k]: r.value / 100 }); p.append(l, r); }
  const m = el('button', 'quiet'); m.id = 'mute'; const show = () => { m.textContent = s.sound.mute ? 'Turn sound on' : 'Mute all sound'; m.ariaPressed = s.sound.mute; }; show(); m.onclick = () => { onSound({ mute: !s.sound.mute }); show(); }; const r = el('div', 'row'); r.append(m); p.append(r);
  p.append(el('h3', '', 'Graphics')); const g = el('div', 'seg'); for (const [k, n] of [['auto', 'Automatic'], ['high', 'Detailed'], ['low', 'Light']]) { const b = el('button', '', n); b.ariaPressed = s.quality === k; b.onclick = () => onQuality(k); g.append(b); } p.append(g, el('p', '', 'Changing this reloads the valley. Your dragons are saved.'));
  p.append(el('h3', '', 'Controls'), kv([['Move', 'W A S D or arrow keys'], ['Go to a place', 'Click or tap the ground'], ['Chase a rival', 'Click or tap it'], ['Fly or land', 'F'], ['Nuke minigun', 'Hold G'], ['Titan Cannon', 'H'], ['Laser pistol', 'R (tap or hold)'], ['AK-47 giant laser', 'K'], ['Orbit Cannon' + (STORE ? '' : ' (one shot for every god)'), 'O'], ...(STORE ? [] : [['World Orbit (explodes the world)', 'P']]), ['Tail sniper', 'T'], ['Head machine gun', 'V (hold)'], ['Morph into a dragon or object', 'X'], ['Copy the dragon you fight', 'Z'], ['Grow bigger and stronger', 'U'], [STORE ? 'Win over nearby dragons' : 'Suck up and control every dragon', 'E'], ['See your team and remove dragons', 'L'], [STORE ? 'Star Blaster' : 'Infinity Blaster (goes for the War God)', 'I'], ...(STORE ? [] : [['Mind Control, in a fight', 'Q'], ['Time Stop, then make them hit themselves', 'N'], ['Hacker mode', 'J']]), ['You, mini or both attack', 'B'], ['Climb', 'Hold Space'], ['Descend', 'Hold C'], ['Go faster', 'Hold Shift'], ['Attack', '1, 2, 3 and 4'], ['Look around', 'Drag'], ['Mute', 'M']]));
}
export function result(title, lines, rows, buttons) { const r = $('result'); r.textContent = ''; const h = el('h2', '', title); h.id = 'rTitle'; r.append(h); for (const l of lines) r.append(el('p', '', l)); if (rows.length) r.append(kv(rows)); buttons.forEach(([t, fn, quiet], i) => { const b = el('button', quiet ? 'quiet' : 'big', t); if (quiet) b.style.cssText = 'width:100%;margin-top:8px'; b.onclick = () => { r.hidden = true; fn(); }; r.append(b); if (!i) setTimeout(() => b.focus({ preventScroll: true }), 350); }); r.hidden = false; }
