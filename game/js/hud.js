// Everything drawn over the 3D view.
import { mouse } from './input.js';
import * as THREE from 'three';
import { WEAPONS } from './weapons.js';
import { ROCKETS } from './flight.js';
const $ = id => document.getElementById(id), v = new THREE.Vector3(), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export class Hud {
  constructor() { this.cx = $('compass').firstElementChild.getContext('2d'); this.dirs = []; this.hitT = 0; this.toastT = 0; }
  show(b) { $('hud').hidden = !b; }
  objective(t, i, n) { $('goalText').textContent = t; $('goalStep').textContent = `Objective ${i + 1} of ${n}`; }
  count(n) { const s = n ? `${n} left` : ''; if (s !== this.cs) $('goalCount').textContent = this.cs = s; }
  toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); this.toastT = 3.2; }
  hit(k) { this.hitT = k ? .3 : .16; $('hitm').className = k ? 'k' : ''; }
  hitFrom(a) { const e = document.createElement('i'); e.style.transform = `rotate(${-a}rad)`; $('dirs').append(e); this.dirs.push({ e, t: 1 }); if (this.dirs.length > 5) this.dirs.shift().e.remove(); }
  weapon(G) {
    const P = G.player, W = WEAPONS[G.w]; $('wname').textContent = P.tank ? P.tank.air ? 'Gun and rockets' : 'Cannon and machine gun' : W.name; $('mag').textContent = P.tank ? P.tank.air ? `${P.tank.rockets} / ${ROCKETS}` : '' : W.melee ? '' : `${G.ammo[G.w]} / ${W.stock ? G.spare[G.w] : W.rocket ? '∞' : W.mag}`; const n = $('nades'); n.textContent = `Grenades ${G.nades}`; n.hidden = !!P.tank || (!G.nades && !G.owned.some(i => WEAPONS[i].stock));
    $('slots').replaceChildren(...WEAPONS.map((w, i) => { const s = document.createElement('span'); s.textContent = `${i + 1} ${w.short}`; s.className = i === G.w && !P.tank ? 'on' : G.owned.includes(i) && !G.dry(i) ? '' : 'off'; return s; }));
  }
  update(G, dt, cam, W, H) {
    const P = G.player; if (!P) return; const tk = P.tank, hp = tk ? tk.hp / tk.max : P.hp / 100; $('hpBar').style.transform = `scaleX(${Math.max(0, Math.min(1, hp))})`; $('hpBar').style.background = hp < .3 ? 'var(--red)' : P.boost > 0 ? 'var(--saf)' : 'var(--ink)'; const n = G.endless ? '∞' : String(Math.max(0, Math.ceil(tk ? hp * 100 : P.hp))); if (n !== this.hn) $('hpNum').textContent = this.hn = n; const ht = tk ? tk.air ? 'Helicopter armour' : 'Tank armour' : P.boost > 0 ? 'Adrenaline' : 'Health'; if (ht !== this.ht) $('hpTxt').textContent = this.ht = ht;
    const w = WEAPONS[G.w], r = tk ? tk.air ? tk.rockets / ROCKETS : 1 - Math.max(0, tk.cool) / 2.4 : P.reloadT > 0 ? 1 - P.reloadT / w.reload : w.mag ? G.ammo[G.w] / w.mag : 1; $('relBar').style.transform = `scaleX(${r})`; $('relBar').style.background = P.reloadT > 0 || (tk && r < 1) ? 'var(--saf)' : 'var(--ink)';
    $('dmg').style.opacity = Math.max(P.hp < 30 ? .35 + .15 * Math.sin(G.t * 5) : 0, Math.max(0, .7 - P.hurtT * 1.6)); const pr = G.state === 'play' ? G.prompt() : ''; if (pr !== this.pr) $('prompt').textContent = this.pr = pr;
    if ((this.toastT -= dt) < 0) $('toast').classList.remove('on'); for (const d of [...this.dirs]) { d.t -= dt; d.e.style.opacity = Math.max(0, d.t); if (d.t <= 0) { d.e.remove(); this.dirs.splice(this.dirs.indexOf(d), 1); } }
    $('scope').hidden = !P.scope; const T = G.target, ret = $('ret'); let rx = W / 2, ry = H * .46; if (T && !P.scope) { v.copy(T.p).project(cam); if (v.z < 1) { rx = (v.x * .5 + .5) * W; ry = (-v.y * .5 + .5) * H; } } const mo = mouse.on && G.state === 'play' && !(w.melee && !tk); if (mo) { rx = mouse.locked ? W / 2 : (mouse.x * .5 + .5) * W; ry = mouse.locked ? H / 2 : (-mouse.y * .5 + .5) * H; this.rx = rx; this.ry = ry; } ret.style.display = P.scope || P.climb || (w.melee && !T && !tk) ? 'none' : ''; ret.className = T && (!mo || T.o.alive || T.o.hp > 0) ? 'lock' : ''; this.rx = this.rx == null ? rx : this.rx + (rx - this.rx) * Math.min(1, dt * 22); this.ry = this.ry == null ? ry : this.ry + (ry - this.ry) * Math.min(1, dt * 22); ret.style.transform = `translate(${this.rx}px,${this.ry}px)`;
    this.hitT -= dt; $('hitm').style.opacity = this.hitT > 0 ? 1 : 0; $('hitm').style.transform = P.scope ? `translate(${W / 2}px,${H / 2}px)` : `translate(${this.rx}px,${this.ry}px)`;
    const m = G.mark, el = $('marker'); if (m && G.state === 'play') { v.set(m.x, m.y, m.z).project(cam); let x = (v.x * .5 + .5) * W, y = (-v.y * .5 + .5) * H; if (v.z > 1) { x = v.x > 0 ? 40 : W - 40; y = H * .5; } x = Math.max(34, Math.min(W - 34, x)); y = Math.max(96, Math.min(H * .74, y)); el.style.display = ''; el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; el.lastElementChild.textContent = Math.round(Math.hypot(m.x - P.x, m.z - P.z)) + ' m'; } else el.style.display = 'none';
    const boss = G.enemies.find(e => e.type === 'boss' && e.alive); $('boss').hidden = !boss; if (boss) $('boss').querySelector('i').style.transform = `scaleX(${boss.hp / boss.max})`;
    const c = this.cx, yaw = G.cam.yaw, X = a => 320 - wrap(a - yaw) * 230; c.clearRect(0, 0, 640, 56); c.fillStyle = '#f4ecdc'; c.font = '600 26px "Saira Condensed",sans-serif'; c.textAlign = 'center'; c.shadowColor = '#000'; c.shadowBlur = 5;
    for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, x = X(a); if (Math.abs(x - 320) > 310 || Math.abs(wrap(a - yaw)) > 1.5) continue; c.globalAlpha = 1 - Math.abs(x - 320) / 330; if (i % 6 === 0) c.fillText('NWSE'[i / 6], x, 26); else c.fillRect(x - 1, 14, 2, i % 3 ? 7 : 12); }
    const dot = (o, col, s) => { const a = wrap(Math.atan2(-(o.x - P.x), -(o.z - P.z)) - yaw), x = 320 - Math.max(-1.33, Math.min(1.33, a)) * 230; c.globalAlpha = 1; c.fillStyle = col; c.beginPath(); c.moveTo(x, 34); c.lineTo(x + s, 50); c.lineTo(x - s, 50); c.fill(); };
    for (const e of G.enemies) if (e.alive && (e.see || e.state === 'combat') && Math.hypot(e.x - P.x, e.z - P.z) < 60) dot(e, '#e04a38', 5); if (!tk) for (const a of G.world?.armouries || []) dot(a.door, a.t > 0 ? '#4f7f60' : '#6cff9a', 7); if (G.chopper && !tk && !G.chopper.dead) dot(G.chopper, '#8fd0ff', 7); if (m) dot(m, '#f2902f', 9); c.globalAlpha = 1;
  }
}
