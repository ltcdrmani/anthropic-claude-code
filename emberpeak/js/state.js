// The save file: collection, levels, diamonds (stored as `crystals`). Stored in this browser, and in the player's
// claude.ai account when the page runs there.
import { TYPE, TYPES, STAGES, EVO, DRILLS, TRAIN_MAX, MEDALS, stageOf, statsOf, STORE } from './data.js';

const KEY = STORE ? 'dragonmaster.save.v1' : 'emberpeak.save.v1';   // the first name of the game; changing it would lose saves
export const GIFT = STORE ? 150 : 1_000_000;
export const fresh = () => ({ v: 1, crystals: GIFT, gift: true, wins: 0, dragons: [], active: null, pending: null, nextId: 1,
  sound: { music: .6, fx: .8, mute: false }, quality: 'auto', at: 0 });

/** Accept only well-formed saves; anything odd in a field falls back to its default. */
export function clean(raw) {
  const s = fresh();
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return s;
  const num = (v, d) => Number.isFinite(v) && v >= 0 ? v : d;
  s.crystals = Math.floor(num(raw.crystals, 0)) + (raw.gift === true ? 0 : GIFT);   // saves from before the gift receive it once
  s.wins = Math.floor(num(raw.wins, 0)); s.at = num(raw.at, 0);
  for (const d of Array.isArray(raw.dragons) ? raw.dragons : [])
    if (d && Object.hasOwn(TYPE, d.type)) s.dragons.push({ id: num(d.id, 0), type: d.type, name: cleanName(d.name, d.type),
      level: Math.max(1, Math.floor(num(d.level, 1))), wins: Math.floor(num(d.wins, 0)), ...(num(d.evo, 0) >= 1 ? { evo: Math.min(EVO.length, Math.floor(d.evo)) } : {}),
      ...(d.train && typeof d.train === 'object' ? { train: Object.fromEntries(DRILLS.map(q => [q.id, Math.min(TRAIN_MAX, Math.floor(num(d.train[q.id], 0)))])) } : {}) });
  s.nextId = Math.max(num(raw.nextId, 1), 1, ...s.dragons.map(d => d.id + 1));
  s.active = s.dragons.some(d => d.id === raw.active) ? raw.active : s.dragons[0]?.id ?? null;
  s.pending = Object.hasOwn(TYPE, raw.pending ?? '') ? raw.pending : null;
  if (raw.sound) s.sound = { music: Math.min(1, num(raw.sound.music, .6)), fx: Math.min(1, num(raw.sound.fx, .8)), mute: !!raw.sound.mute };
  if (['auto', 'high', 'low'].includes(raw.quality)) s.quality = raw.quality;
  return s;
}
export const cleanName = (n, type) => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 18) || TYPE[type].name;

export const active = s => s.dragons.find(d => d.id === s.active) || null;

/** The God Egg is free here (not in the store edition); so is the first egg, if it is one of the six elementals. */
export const priceOf = (s, type) => s.dragons.length || TYPE[type].tier !== 'elemental' ? TYPE[type].cost : 0;

export function buyEgg(s, type) {
  const cost = priceOf(s, type);
  if (s.pending || s.crystals < cost) return false;
  s.crystals -= cost; s.pending = type; return true;
}
export function hatch(s, name) {
  if (!s.pending) return null;
  const d = { id: s.nextId++, type: s.pending, name: cleanName(name, s.pending), level: 1, wins: 0 };
  s.dragons.push(d); s.active = d.id; s.pending = null; return d;
}

/** The Evolve button: the next growth stage at once, then the forms past Ancient. Free here; diamonds in the store edition. */
export const evolveCost = d => STORE ? stageOf(d) < 2 ? [120, 250][stageOf(d)] : EVO[d.evo || 0]?.cost ?? 0 : 0;
export function evolve(s) {
  const d = active(s), cost = evolveCost(d), n = stageOf(d); if (s.crystals < cost || (n === 2 && (d.evo || 0) >= EVO.length)) return null;
  s.crystals -= cost; if (n < 2) d.level = STAGES[n + 1].from; else d.evo = (d.evo || 0) + 1; return n < 2 ? STAGES[n + 1].name : EVO[d.evo - 1].name;
}

/** A finished drill. `medal` is an index into MEDALS, which says how many levels that skill of the active dragon goes up. */
export function trained(s, id, medal) {
  const d = active(s), from = d.train?.[id] || 0, to = Math.min(TRAIN_MAX, from + MEDALS[medal]), crystals = [0, 10, 20, 35, 80][medal] * (STORE ? 1 : 500);
  if (medal) d.train = { ...d.train, [id]: to }; s.crystals += crystals; return { from, to, crystals };
}

/** The owner's collection: one of every dragon not owned yet, at the active dragon's level. Returns how many joined. */
export function ownAll(s) {
  let n = 0; for (const t of TYPES) if (!s.dragons.some(d => d.type === t.id)) { s.dragons.push({ id: s.nextId++, type: t.id, name: t.name, level: active(s)?.level ?? 1, wins: 0 }); n++; }
  return n;
}

/** One victory: the active dragon (only) gains a level; crystals depend on the rival. */
export function win(s, rival) {
  const d = active(s), before = statsOf(d), stage = stageOf(d);
  d.level++; d.wins++; s.wins++;
  const crystals = Math.round((32 + rival.level * 6) * (TYPE[rival.type].tier === 'legendary' ? 1.6 : 1)) + (TYPE[rival.type].tier === 'dark' ? STORE ? 600 : 50000 : 0);
  s.crystals += crystals;
  return { dragon: d, crystals, before, after: statsOf(d), evolved: stageOf(d) > stage };
}

/** What a treasure chest holds. Golden ones sit on the floating mountains. */
export function openChest(s, golden, rnd = Math.random) { const n = Math.round((golden ? 20 : 2) + rnd() * (golden ? 30 : 6)) * (STORE ? 6 : 1000); s.crystals += n; return n; }

/** Rivals track the dragon you bring and gain an edge as your total victories mount. */
export function rivalFor(s, rnd = Math.random) {
  const lv = active(s)?.level || 1;
  const pool = TYPES.filter(t => t.tier === 'elemental' || (t.tier === 'legendary' && lv >= 3 && rnd() < .5));
  const type = pool[Math.floor(rnd() * pool.length)].id;
  const edge = Math.min(2, Math.floor(s.wins / 15));
  return { type, level: Math.max(1, lv + Math.floor(rnd() * 4) - 2 + (lv > 3 ? edge : 0)) };
}

// ---------- storage ----------
let cloud = null, timer = 0, busy = false, dirty = false;
export function load() { try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch { return fresh(); } }

export function save(s) {
  s.at = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window: play on without */ }
  dirty = true;
  clearTimeout(timer); timer = setTimeout(() => push(s), 1500);
}
async function push(s) {
  if (!cloud || !dirty || busy) return;
  busy = true; dirty = false;
  try { await cloud.set(JSON.parse(JSON.stringify(s))); } catch { dirty = true; }
  busy = false;
}
/** Account save, where the host offers one. Calls back with a save from another device if it is newer. */
export async function connectCloud(s, adopt) {
  if (STORE) return;
  try {
    const c = globalThis.claude; if (!c?.use) return;
    const [db, user] = await Promise.all([c.use('db'), c.use('user')]);
    if (!db || !user) return;
    const ref = db.doc(`data/users/${await user.id()}/save`), snap = await ref.get();
    if (snap.metadata?.fromCache) return;        // an unconfirmed read must not lead to an overwrite
    cloud = ref;
    const other = snap.exists ? clean(snap.data()) : null;
    if (other && other.at > s.at && other.dragons.length) adopt(other);
    else if (s.dragons.length) { dirty = true; push(s); }
  } catch { /* the browser copy is still there */ }
}
