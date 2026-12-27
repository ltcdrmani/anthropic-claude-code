// Battle rules with no graphics, so they can be tested on their own.
import { TYPE, statsOf, movesOf, isGod, isBoss, STORE } from './data.js';

/** Wild dragons hit this much harder, since they never dodge or time their moves. */
export const FURY = 1.4;

/** The owner's upgraded moves: `power` times the damage, half the wait, a longer Guard that lets nothing through, heals and throws hits back. */
export const UP = { power: 3, wait: .5, guard: 4, heal: .15, back: 1 };
export function fighter(d, up = false) {
  const s = statsOf(d);
  return { up, type: d.type, level: d.level, god: isGod(d), boss: isBoss(d), floor: 0, woundAt: 0, wardUntil: 0, hp: s.hp, max: s.hp, power: s.power,
    guardUntil: 0, cd: { claw: 0, breath: 0, guard: 0, special: 0 }, st: {}, poison: 0, shield: 0, revived: false, next: 0 };
}
export const alive = f => f.hp > 0;
export const on = (f, name, now) => (f.st[name] || 0) > now;
export const ready = (f, key, now) => now >= f.cd[key] && !on(f, 'stun', now);

export function use(f, key, now) {
  const m = movesOf(f.type).find(m => m.key === key);
  f.cd[key] = now + m.cd * (on(f, 'slow', now) ? 1.5 : 1) * (f.up ? UP.wait : 1);
  if (key === 'guard') { f.guardUntil = now + (f.up ? UP.guard : 1.7); if (f.up && f.max !== Infinity) f.hp = Math.min(f.max, f.hp + f.max * UP.heal); }
  return m;
}

const heal = (f, n) => { const b = f.hp; f.hp = Math.min(f.max, f.hp + n); return f.max === Infinity ? 0 : f.hp - b; };

/** What the big weapons do. Infinite here; in the store edition, a share of the player's power for each hit. */
export const BIG = STORE ? { sky: .28, ak: .16, snipe: 1.1, orbit: 1.9, blaster: 1.9, slay: .045 } : { sky: Infinity, ak: Infinity, snipe: Infinity, orbit: Infinity, blaster: Infinity };
/** Infinite damage kills anything but the Dark God: each hit takes a fixed share of him, and he shrugs off hits that come too fast. */
export const WOUND = { share: .035, gap: .4, ward: 4 };   // `ward`: seconds his shield holds, raised at two thirds and one third of his health
/** Hacks: `d.weak` multiplies every hit a dragon takes, and Infinity means one hit ends it, through any shield. `a.jammed` makes its attacks miss. */
const tough = d => TYPE[d.type].might?.hp ?? 1;   // the War God also shrugs off part of the hits that take a share of his health
function broken(d, r) { r.dmg = Infinity; d.hp = 0; d.shield = 0; r.ko = true; return r; }
function infinite(d, r, now, k = 1, thru = false) {   // `k`: the upgraded guns take twice the share a move does
  if (d.weak === Infinity) return broken(d, r);
  if (!d.boss) { r.dmg = Infinity; d.hp = 0; d.shield = 0; r.ko = true; return r; }   // nothing, not even rebirth, survives it
  if (now < d.woundAt || (now < d.wardUntil && !thru)) { r.immune = true; return r; }
  d.woundAt = now + WOUND.gap; r.dmg = Math.ceil(d.max * WOUND.share * k * (d.weak || 1) / tough(d)); d.hp = Math.max(0, d.hp - r.dmg); r.ko = d.hp === 0; return r;
}
/** The AK-47's laser, the biggest beam in the game: seconds to recharge, beam width, length, and how far from its centre it kills. */
export const AK = { cd: STORE ? 20 : 5, w: STORE ? 15 : 34, len: 700, kill: STORE ? 24 : 60 };
/** The laser pistol: shots a second, share of power, and reach. Hold or tap; it never overheats. */
export const LASER = { rate: STORE ? 3 : 12, mult: STORE ? .22 : 30, reach: STORE ? 140 : 300 };
/** The head gun: rounds a second, reach, and the share of the Dark God each round takes. It was made to kill him, so his shield does not stop it. */
export const SLAYER = { rate: STORE ? 9 : 24, reach: STORE ? 130 : 240, share: .03 };
export function slay(d) {
  const r = { dmg: 0, revived: false, ko: false }; if (!alive(d)) return r; if (!d.boss || d.weak === Infinity) return infinite(d, r, 0);
  r.dmg = Math.ceil(d.max * SLAYER.share * (d.weak || 1) / tough(d)); d.hp = Math.max(0, d.hp - r.dmg); r.ko = d.hp === 0; return r;
}
/** Health lost in a fight never goes below `floor`. The player has one against the Dark God, so that fight cannot be lost. */
const lose = (d, n) => { d.hp = Math.max(d.floor || 0, d.hp - n); };

/**
 * Land a move. `part` splits a multi-hit special, `soft` scales a wild dragon’s damage (see FURY).
 * Returns { dmg, guarded, crit, missed, healed, reflected, status, revived, ko }.
 */
export function hit(a, d, key, now, { rnd = Math.random, part = 1, soft = 1, first = true } = {}) {
  const r = { dmg: 0, guarded: false, crit: false, missed: false, healed: 0, reflected: 0, status: null, revived: false, ko: false };
  const mv = movesOf(a.type).find(m => m.key === key), fx = key === 'special' ? TYPE[a.type].special.fx : 'none';
  if (!alive(a) || !alive(d)) return r;
  if (now < d.dodgeUntil) { r.missed = r.dodged = true; return r; }
  if (a.jammed) { r.missed = true; return r; }
  if (!STORE && d.weak === Infinity) return broken(d, r);
  if (!STORE && a.god) return infinite(d, r, now, a.up ? 2 : 1);         // infinite on every move, Guard included
  if (now < d.wardUntil) { r.immune = true; return r; }
  if (on(a, 'blind', now) && rnd() < .4) { r.missed = true; return r; }
  let dmg = a.power * mv.mult * part * soft * (d.weak || 1) * (.92 + rnd() * .16) * (a.up ? UP.power : 1);
  if (rnd() < (fx === 'crit' ? .5 : .07)) { r.crit = true; dmg *= fx === 'crit' ? 2 : 1.6; }
  if (on(a, 'weaken', now)) dmg *= .65;
  if (fx === 'percent' && d.hp !== Infinity) dmg += d.hp * .14;
  if (now < d.guardUntil && fx !== 'pierce') { r.guarded = true; if (d.up) { r.reflected = Math.round(dmg * UP.back); lose(a, Math.min(r.reflected, a.hp - 1)); return r; } dmg *= .2; }
  if (d.shield > 0) { const s = Math.min(d.shield, dmg); d.shield -= s; dmg -= s; }
  r.dmg = Math.max(1, Math.round(dmg));
  lose(d, r.dmg);
  if (on(d, 'thorns', now)) { r.reflected = Math.round(r.dmg * .35); a.hp = Math.max(1, a.hp - r.reflected); }

  if (fx === 'lifesteal') r.healed = heal(a, r.dmg * .4);
  if (fx === 'drain') r.healed = heal(a, r.dmg * .45);
  if (first && !r.guarded) {
    const set = (n, s, label) => { d.st[n] = now + s; r.status = label; };
    if (fx === 'burn') { set('burn', 4, 'Burning'); d.burnBy = a.power * .16 * soft; }
    if (fx === 'poison') { d.poison = Math.min(4, d.poison + 1); set('poison', 7, 'Poison ×' + d.poison); d.poisonBy = a.power * .09 * soft; }
    if (fx === 'stun' && rnd() < .65) set('stun', 1.6, 'Stunned');
    if (fx === 'slow' || fx === 'drain') set('slow', 5, 'Slowed');
    if (fx === 'weaken') set('weaken', 5.5, 'Weakened');
    if (fx === 'blind') set('blind', 5.5, 'Blinded');
  }
  if (first) {                                   // effects on the attacker land even against a guard
    if (fx === 'heal') r.healed = heal(a, a.max * .16);
    if (fx === 'bigheal') r.healed = heal(a, a.max * .33);
    if (fx === 'shield') { a.shield = a.max * .22; r.selfStatus = 'Crystal shield'; }
    if (fx === 'reflect') { a.st.thorns = now + 6; r.selfStatus = 'Thorns'; }
  }
  settle(d, r);
  return r;
}

/** The tail sniper: seconds between shots, reach, and the radius of the blast, which kills whatever it catches. */
export const SNIPE = { cd: STORE ? 7 : 1.5, reach: STORE ? 300 : 600, blast: STORE ? 32 : 150 };
/** The Titan Cannon: one giant bullet, then a sustained beam that lands in ticks. */
export const TITAN = { bullet: STORE ? 1.1 : 120, beam: STORE ? .2 : 50, ticks: 6, cd: STORE ? 18 : 3.6, reach: STORE ? 95 : 260, w: STORE ? 5.5 : 14, kill: STORE ? 14 : 40 };
/** One nuclear round from the minigun: heavy, but the gun overheats. Blunted by guards and shields; infinite from the Divine dragon. */
// One blast a second: they fill the sky, and fast full-screen flashing is a seizure risk.
export const GUN = { rate: 1, mult: STORE ? .5 : 50, hot: STORE ? 4 : Infinity, cool: STORE ? 2.6 : 1.2, blast: 1700 };   // rounds a second, share of power, seconds to overheat, seconds to cool, blast radius
export function shoot(a, d, now, rnd = Math.random, mult = GUN.mult, pierce = false) {
  const r = { dmg: 0, guarded: false, revived: false, ko: false }; if (!alive(a) || !alive(d)) return r;
  if (now < d.dodgeUntil) { r.immune = r.missed = r.dodged = true; return r; } if (a.jammed) { r.immune = r.missed = true; return r; } if (!STORE && (a.god || mult === Infinity || d.weak === Infinity)) return infinite(d, r, now, mult === Infinity ? (pierce === 'gun' ? 6 : 4) : 1, pierce === 'gun'); if (now < d.wardUntil && !pierce) { r.immune = true; return r; }
  let dmg = a.power * mult * (d.weak || 1) * (.8 + rnd() * .4); if (now < d.guardUntil) { r.guarded = true; dmg *= .2; }
  if (d.shield > 0) { const s = Math.min(d.shield, dmg); d.shield -= s; dmg -= s; }
  r.dmg = dmg; lose(d, dmg); settle(d, r); return r;
}

function settle(d, r) {
  if (d.hp > 0) return;
  if (d.type === 'phoenix' && !d.revived) { d.revived = true; d.hp = Math.round(d.max * .4); d.st = {}; d.poison = 0; r.revived = true; }
  else r.ko = true;
}

/** Damage over time. Call often; returns a hit result once a second while something is burning. */
export function tick(f, now) {
  if (!alive(f) || now < f.next) return null;
  f.next = now + 1;
  if (!on(f, 'poison', now)) f.poison = 0;
  const dmg = (on(f, 'burn', now) ? f.burnBy : 0) + (f.poison ? f.poisonBy * f.poison : 0);
  if (!dmg) return null;
  const r = { dmg: Math.max(1, Math.round(dmg)), dot: f.poison ? 'poison' : 'burn', revived: false, ko: false };
  lose(f, r.dmg);
  settle(f, r);
  return r;
}

/** What a wild dragon does next: { key, windup, wait }. Specials are telegraphed so they can be guarded. */
export function think(f, foe, now, rnd = Math.random) {
  const slow = on(f, 'slow', now) ? 1.55 : 1, wait = (1.25 + rnd() * .9) * slow;
  if (ready(f, 'guard', now) && foe.hp < Infinity && rnd() < .13) return { key: 'guard', windup: 0, wait: 1.1 };
  if (ready(f, 'special', now) && rnd() < .42) return { key: 'special', windup: 1.15, wait: wait + .5 };
  if (ready(f, 'breath', now) && rnd() < .5) return { key: 'breath', windup: .45, wait };
  return { key: 'claw', windup: .28, wait };
}
