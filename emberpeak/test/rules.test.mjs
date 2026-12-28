import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMS } from '../js/forms.js';
import { TYPES, TYPE, statsOf, stageOf, movesOf, formOf, BOSSES, weather, WEATHERS } from '../js/data.js';
import { FURY, fighter, hit, use, think, tick, ready, alive, shoot, slay, GUN, TITAN } from '../js/combat.js';
import { fresh, clean, buyEgg, hatch, win, active, rivalFor, openChest, ownAll, evolve, trained } from '../js/state.js';

const mid = () => .5;
const count = t => TYPES.filter(x => x.tier === t).length;

test('6 elemental, 16 legendary, 2 gods, all with distinct moves', () => {
  assert.deepEqual([count('elemental'), count('legendary'), count('god')], [6, 16, 2]);
  assert.equal(new Set(TYPES.map(t => t.special.name)).size, 24);
  assert.equal(new Set(TYPES.map(t => t.breath)).size, 24);
  assert.equal(new Set(TYPES.map(t => t.special.kind + t.special.fx)).size, 24);
  assert.equal(TYPE.divine.cost, 0); assert.equal(TYPE.robogod.cost, 0); assert.ok(fighter({ type: 'robogod', level: 1 }).god && stageOf({ type: 'robogod', level: 1 }) === 2 && movesOf('robogod').some(m => m.key === 'rail'));
});
test('legendaries beat ordinary dragons at the same level and stay finite', () => {
  for (const level of [1, 5, 12, 500]) {
    const e = statsOf({ type: 'fire', level });
    for (const t of TYPES.filter(t => t.tier === 'legendary')) {
      const s = statsOf({ type: t.id, level });
      assert.ok(s.hp > e.hp && s.power > e.power && Number.isFinite(s.hp + s.power));
    }
  }
});
test('divine is infinite on every move, at every level, and hatches fully grown', () => {
  for (const level of [1, 40]) for (const m of movesOf('divine')) {
    const a = fighter({ type: 'divine', level }), d = fighter({ type: 'phoenix', level: 99 });
    d.guardUntil = 99; d.shield = 1e9;
    const r = hit(a, d, m.key, 0);
    assert.equal(r.dmg, Infinity); assert.ok(r.ko); assert.equal(d.hp, 0);
    hit(fighter({ type: 'cosmic', level: 99 }), a, 'special', 0);
    assert.equal(a.hp, Infinity);
  }
  assert.equal(stageOf({ type: 'divine', level: 1 }), 2);
});
test('each win levels only the active dragon and always raises its power', () => {
  const s = fresh(); buyEgg(s, 'fire'); hatch(s, 'A'); s.crystals = 60; assert.ok(buyEgg(s, 'tide')); hatch(s, 'B');
  for (let i = 0; i < 20; i++) { const r = win(s, { type: 'grove', level: 1 }); assert.ok(r.after.power > r.before.power && r.after.hp > r.before.hp && r.crystals > 0); }
  assert.equal(active(s).level, 21); assert.equal(s.dragons[0].level, 1);
});
test('eggs: first is free, later ones cost, and you cannot overspend', () => {
  const s = fresh(); s.crystals = 0; assert.ok(buyEgg(s, 'fire')); assert.ok(!buyEgg(s, 'tide')); hatch(s, '  ');
  assert.equal(s.dragons[0].name, 'Fire'); assert.ok(!buyEgg(s, 'cosmic')); assert.ok(buyEgg(s, 'divine')); assert.equal(s.crystals, 0);
});
test('saves survive a round trip and reject junk', () => {
  const s = fresh(); buyEgg(s, 'fire'); hatch(s, 'Ash'); win(s, { type: 'fire', level: 1 });
  assert.deepEqual(clean(JSON.parse(JSON.stringify(s))), s);
  assert.equal(clean({ v: 1, dragons: [{ type: '__proto__' }, null], crystals: 'x' }).dragons.length, 0);
  assert.equal(clean({ v: 1, dragons: [{ type: 'constructor' }], pending: 'toString' }).pending, null);
});
test('a million diamonds arrive once, in new and old saves', () => {
  assert.equal(fresh().crystals, 1e6); const old = clean({ v: 1, crystals: 38, dragons: [] }); assert.equal(old.crystals, 1000038);
  assert.equal(clean(JSON.parse(JSON.stringify(old))).crystals, 1000038); assert.ok(openChest(old, true) >= 20000 && openChest(old, false) >= 2000);
});
test('guarding cuts a heavy hit to about a fifth, except against Glassblade Storm', () => {
  const go = (type, guard) => { const a = fighter({ type, level: 5 }), d = fighter({ type: 'fire', level: 5 }); if (guard) use(d, 'guard', 0); return hit(a, d, 'special', .5, { rnd: mid }).dmg; };
  assert.ok(go('storm', true) < go('storm', false) * .22);
  assert.equal(go('obsidian', true), go('obsidian', false));
});
test('nuke minigun: over time weaker than claws, at most one sky-filling blast a second, blunted by guard, infinite only for Divine', () => {
  const a = fighter({ type: 'fire', level: 5 }), d = () => fighter({ type: 'tide', level: 5 }), one = shoot(a, d(), 0, mid).dmg;
  assert.ok(one > a.power && GUN.rate <= 1);   // never more than one great flash a second const g = d(); use(g, 'guard', 0); assert.ok(shoot(a, g, .5, mid).dmg < one * .21);
  const p = fighter({ type: 'phoenix', level: 1 }); p.hp = .01; assert.ok(shoot(a, p, 0, mid).revived);
  const r = shoot(fighter({ type: 'divine', level: 1 }), fighter({ type: 'phoenix', level: 90 }), 0); assert.ok(r.ko && r.dmg === Infinity);
});
test('titan cannon: huge but no instant win against an equal, unless Divine', () => {
  const a = fighter({ type: 'fire', level: 13 }), d = fighter({ type: 'tide', level: 13 }), full = d.hp; shoot(a, d, 0, mid, TITAN.bullet); for (let i = 0; i < TITAN.ticks; i++) shoot(a, d, 1, mid, TITAN.beam);
  assert.ok(d.hp < full * .5); const e = fighter({ type: 'cosmic', level: 60 }); assert.ok(shoot(fighter({ type: 'divine', level: 1 }), e, 0, mid, TITAN.bullet).ko);
});
test('the Dark God survives infinite damage for a while, always falls, and can never win', () => {
  const lv = 9, me = fighter({ type: 'fire', level: lv }), god = fighter({ type: 'divine', level: 1 }), b = fighter({ type: 'darkgod', level: lv });
  assert.ok(b.hp < Infinity && !TYPES.some(t => t.id === 'darkgod')); let n = 0, now = 0;
  while (b.hp > 0) { assert.ok(!shoot(god, b, now, mid).immune); assert.ok(b.hp === 0 || shoot(god, b, now + .1, mid).immune); n++; now += .5; }
  assert.equal(n, 29); const w = fighter({ type: 'darkgod', level: lv }); w.wardUntil = 5; assert.ok(shoot(god, w, 1, mid).immune && hit(me, w, 'special', 1, { rnd: mid }).immune && w.hp === w.max); const c = fighter({ type: 'darkgod', level: lv }); me.floor = 50;
  for (let i = 0; i < 300; i++) hit(c, me, 'special', i * 10, { rnd: mid, soft: FURY }); assert.equal(me.hp, 50);
});
test('growing makes a dragon stronger without touching its save', () => {
  const d = { id: 1, type: 'fire', name: 'A', level: 6, wins: 0 }, a = statsOf(d); Object.defineProperty(d, 'boost', { value: 2.25, configurable: true, enumerable: false });
  assert.ok(Math.abs(statsOf(d).hp / a.hp - 2.25) < .01 && Math.abs(fighter(formOf(d, 'tide')).power / fighter({ ...d, type: 'tide' }).power - 2.25) < .02); assert.ok(!JSON.stringify(d).includes('boost'));
});
test('the War God is the strongest rival god', () => { const s = t => statsOf({ type: t, level: 7 }); for (const t of Object.keys(BOSSES).filter(t => t !== 'wargod')) assert.ok(s('wargod').hp > s(t).hp * 1.5 && s('wargod').power > s(t).power * 1.4); });
test('all rival gods are bosses: wounded by infinity, never eggs or ordinary rivals', () => {
  for (const type of Object.keys(BOSSES)) { const b = fighter({ type, level: 7 }), r = shoot(fighter({ type: 'divine', level: 1 }), b, 1, mid); assert.ok(b.boss && !r.ko && b.hp > 0 && !TYPES.includes(TYPE[type])); assert.equal(stageOf({ type, level: 1 }), 2); }
});
test('the head gun cuts down the Dark God through his shield, and anything else in one round', () => {
  const b = fighter({ type: 'darkgod', level: 9 }); b.wardUntil = 1e9; let n = 0; while (b.hp > 0) { assert.ok(slay(b).dmg > 0); n++; } assert.ok(n >= 32 && n <= 35);
  const p = fighter({ type: 'phoenix', level: 50 }); assert.ok(slay(p).ko && p.hp === 0);
});
test('the owner gets one of every dragon, once, and the save keeps them', () => {
  const s = fresh(); s.pending = 'fire'; hatch(s, 'A'); s.dragons[0].level = 6; const n = ownAll(s); assert.equal(n, TYPES.length - 1); assert.equal(ownAll(s), 0); assert.equal(active(s).name, 'A');
  const c = clean(JSON.parse(JSON.stringify(s))); assert.equal(c.dragons.length, TYPES.length); assert.equal(new Set(c.dragons.map(d => d.id)).size, TYPES.length); assert.ok(c.dragons.every(d => d.level === 6));
});
test('vulnerability hacks: weak spots multiply damage, one hit ends anything, jammed attacks miss', () => {
  const me = () => fighter({ type: 'fire', level: 5 }), foe = type => fighter({ type, level: 5 }), a = foe('tide'), b = foe('tide'); b.weak = 3;
  const x = hit(me(), a, 'claw', 1, { rnd: mid }).dmg, y = hit(me(), b, 'claw', 1, { rnd: mid }).dmg; assert.ok(Math.abs(y / x - 3) < .1);
  for (const type of ['phoenix', 'darkgod']) for (const f of [d => hit(me(), d, 'claw', 1, { rnd: mid }), d => shoot(me(), d, 1, mid, 1), d => slay(d)]) { const d = foe(type); d.weak = Infinity; d.wardUntil = 99; assert.ok(f(d).ko && d.hp === 0); }
  const p = me(), j = foe('darkgod'); j.jammed = true; assert.ok(hit(j, p, 'claw', 1, { rnd: mid }).missed && shoot(j, p, 1, mid).immune); assert.equal(p.hp, p.max);
});
test('morphing changes the body, follows the real dragon, and a god stays a god', () => {
  const d = { id: 1, type: 'fire', name: 'A', level: 6, wins: 0 }, f = formOf(d, 'storm'); assert.equal(f.type, 'storm'); assert.equal(f.name, 'A'); d.level++; assert.equal(f.level, 7); assert.equal(d.type, 'fire');
  assert.ok(statsOf(f).hp < Infinity && fighter(formOf(d, 'divine')).god); assert.equal(formOf(d, 'fire'), d);
  assert.equal(fighter(formOf({ ...d, type: 'divine' }, 'tide')).hp, Infinity);
});
test('there are 100 extra forms, all different, and none is an egg or a wild rival', () => {
  assert.equal(FORMS.length, 100); for (const k of [f => f.id, f => f.name, f => f.special.name, f => f.special.kind + f.special.fx, f => f.look.base + '/' + f.look.glow]) assert.equal(new Set(FORMS.map(k)).size, 100);
  for (const f of FORMS) { assert.equal(TYPE[f.id], f); assert.ok(!TYPES.includes(f) && !TYPES.some(t => t.name === f.name)); const a = fighter({ type: f.id, level: 5 }), b = fighter({ type: 'fire', level: 5 }); assert.ok(hit(a, b, 'special', 0, { rnd: mid }).dmg > 0); }
});
test('sky plasma kills anything outright, through guard, shield and rebirth', () => {
  const a = fighter({ type: 'fire', level: 1 }), d = fighter({ type: 'phoenix', level: 90 }); use(d, 'guard', 0); d.shield = 1e6;
  const r = shoot(a, d, .5, mid, Infinity); assert.ok(r.ko && !r.revived && d.hp === 0);
});
test('phoenix rises exactly once', () => {
  const a = fighter({ type: 'fire', level: 90 }), d = fighter({ type: 'phoenix', level: 1 });
  assert.ok(hit(a, d, 'special', 0).revived); assert.ok(alive(d)); assert.ok(hit(a, d, 'special', 0).ko);
});

/** A middling player: attacks when ready, guards about half of the telegraphed heavies. */
export function duel(p, r, guardRate, rnd = Math.random) {
  const a = fighter(p), b = fighter(r); let act = null, nextP = 0, nextR = 1.2;
  for (let t = 0; t < 120; t += .1) {
    for (const f of [a, b]) tick(f, t);
    if (!alive(a)) return [false, t]; if (!alive(b)) return [true, t];
    if (act && t >= act.at) { hit(b, a, act.key, t, { soft: FURY, rnd }); act = null; }
    if (!act && t >= nextR && ready(b, 'claw', t)) {
      const c = think(b, a, t, rnd); use(b, c.key, t); nextR = t + c.windup + c.wait;
      if (c.key !== 'guard') act = { key: c.key, at: t + c.windup };
      if (c.key === 'special' && rnd() < guardRate && ready(a, 'guard', t)) { use(a, 'guard', t); a.guardUntil = t + 1.7; nextP = t + 1; }
    }
    if (t >= nextP) for (const k of ['special', 'breath', 'claw']) if (ready(a, k, t)) { use(a, k, t); hit(a, b, k, t, { rnd }); nextP = t + .95; break; }
  }
  return [false, 120];
}
test('fights are winnable, not free, and rivals really hurt', () => {
  const rate = (p, g) => { let w = 0, T = 0; for (let i = 0; i < 5000; i++) { const s = fresh(); s.dragons = [{ id: 1, ...p }]; s.active = 1; s.wins = p.level; const [ok, t] = duel(p, rivalFor(s), g); w += ok; T += t; } return [w / 5000, T / 5000]; };
  for (const level of [1, 4, 8, 14, 30]) for (const type of ['fire', 'cosmic']) {
    const [w, t] = rate({ type, level }, .5); console.log(type, level, 'win', w.toFixed(2), 'seconds', t.toFixed(1));
    assert.ok(w > .5, `${type} ${level} ${w}`); assert.ok(t > 5);
  }
});

test('dodging avoids every hit for a moment', () => {
  const a = fighter({ type: 'fire', level: 9 }), d = fighter({ type: 'tide', level: 9 }); d.dodgeUntil = 5;
  for (const key of ['claw', 'breath', 'special']) assert.ok(hit(a, d, key, 4.9).dodged); assert.ok(shoot(a, d, 4.9).dodged); assert.equal(d.hp, d.max);
  assert.ok(hit(a, d, 'claw', 5.1).dmg > 0);
});
test('evolving climbs the stages, then four forms, each stronger, and is saved', () => {
  const s = fresh(); s.pending = 'fire'; const d = hatch(s, 'Ember'), names = []; let was = statsOf(d).power;
  for (let n; (n = evolve(s));) { names.push(n); assert.ok(statsOf(d).power > was); was = statsOf(d).power; }
  assert.deepEqual(names, ['Guardian', 'Ancient', 'Mythic', 'Titan', 'Celestial', 'Eternal']); assert.equal(clean(JSON.parse(JSON.stringify(s))).dragons[0].evo, 4);
});

test('training raises a skill for good, stops at the top, and is saved', () => {
  const s = fresh(); s.pending = 'fire'; const d = hatch(s, 'Ember'), was = statsOf(d); assert.deepEqual(trained(s, 'power', 0), { from: 0, to: 0, crystals: 0 }); assert.equal(d.train, undefined);
  assert.equal(trained(s, 'power', 3).to, 6); assert.ok(statsOf(d).power > was.power); assert.equal(statsOf(d).hp, was.hp); for (let i = 0; i < 5; i++) trained(s, 'power', 3); trained(s, 'health', 1);
  const c = clean(JSON.parse(JSON.stringify(s))).dragons[0]; assert.equal(c.train.power, 30); assert.equal(c.train.health, 2); assert.equal(c.train.speed, 0); assert.ok(statsOf(c).hp > was.hp);
  assert.equal(clean({ v: 1, dragons: [{ id: 1, type: 'fire', name: 'x', level: 1, wins: 0, train: { power: 999, dodge: 'a' } }] }).dragons[0].train.power, 30);
});
test('upgraded moves hit three times as hard, wait half as long, and Guard throws hits back', () => {
  const mk = up => fighter({ type: 'fire', level: 12 }, up), foe = () => fighter({ type: 'tide', level: 40 }), a = hit(mk(false), foe(), 'breath', 0, { rnd: mid }).dmg, b = hit(mk(true), foe(), 'breath', 0, { rnd: mid }).dmg; assert.ok(Math.abs(b / a - 3) < .05);
  const p = mk(true), q = mk(false); use(p, 'special', 0); use(q, 'special', 0); assert.equal(p.cd.special * 2, q.cd.special);
  p.hp = 100; use(p, 'guard', 0); const h = p.hp, e = foe(), r = hit(e, p, 'claw', 3, { rnd: mid }); assert.ok(h > 100 && p.hp === h && r.guarded && e.hp < e.max);
});

test('the owner\'s guns shoot through a god\'s shield; other infinite hits do not', () => {
  const me = fighter({ type: 'fire', level: 13 }), god = () => { const g = fighter({ type: 'darkgod', level: 13 }); g.wardUntil = 99; return g; }, a = god(), b = god();
  assert.ok(shoot(me, a, 1, () => .5, Infinity, 'gun').dmg > 0 && a.hp < a.max);
  assert.ok(shoot(me, b, 1, () => .5, Infinity, true).immune && b.hp === b.max);
});

test('rain doubles the power of water and sea dragons, snow that of ice dragons, a firestorm that of fire dragons, and nothing else', () => {
  const T = ['tide', 'abyss', 'f-kraken', 'seagod', 'frost', 'f-glacier', 'frostgod', 'fire', 'f-lava', 'phoenix', 'sungod', 'flamegod', 'crystal', 'divine'].map(type => ({ type, level: 12 })), dry = T.map(statsOf);
  for (const [now, from, to] of [['rain', 0, 4], ['snow', 4, 7], ['fire', 7, 12]]) { weather.on = [now]; const wet = T.map(statsOf); weather.on = [];
    T.forEach((d, i) => { assert.equal(wet[i].hp, dry[i].hp); const k = wet[i].power === Infinity ? 1 : wet[i].power / dry[i].power; assert.ok(Math.abs(k - (i >= from && i < to ? 2 : 1)) < .01, now + ' ' + d.type + ' ' + k); }); }
  assert.deepEqual(T.map(statsOf), dry);
});

test('night doubles the power of night dragons, and nothing else', () => {
  const T = ['shadow', 'eclipse', 'lunar', 'f-phantom', 'darkgod', 'voidgod', 'moongod', 'fire', 'solar', 'tide', 'cosmic', 'divine'].map(type => ({ type, level: 12 })), dry = T.map(statsOf); weather.night = true; const late = T.map(statsOf); weather.night = false;
  T.forEach((d, i) => { assert.equal(late[i].hp, dry[i].hp); const k = late[i].power === Infinity ? 1 : late[i].power / dry[i].power; assert.ok(Math.abs(k - (i < 7 ? 2 : 1)) < .01, d.type + ' ' + k); });
});

test('every weather makes some dragon stronger, and weather and night do not add up', () => {
  const all = Object.values(TYPE).map(t => t.element); for (const [id, w] of Object.entries(WEATHERS)) { assert.ok(w.loves.length, id); for (const e of w.loves) assert.ok(all.includes(e), `${id} names ${e}`); }
  const d = { type: 'shadow', level: 12 }, dry = statsOf(d).power; weather.on = ['rain', 'fog', 'eclipse']; weather.night = true; const both = statsOf(d).power; weather.on = []; weather.night = false; assert.ok(Math.abs(both / dry - 2) < .01);
});
