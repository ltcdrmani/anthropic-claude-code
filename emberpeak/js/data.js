/** True only in the edition made for other people (`store/build.mjs`): no hacks, no infinite power. The build deletes the other branch. */
export const STORE = typeof __STORE__ !== 'undefined' && __STORE__;
// Every dragon type, its look, and its moves. Colours are hex; `look` feeds the sculptor in dragon.js.
//
// look: base/dark/belly skin colours, glow (light in the scale grooves), mem/tip wing membrane,
//   horn colour, eye colour, pattern (0 plain, 1 stripes, 2 rosettes, 3 glowing cracks, 4 dipped limbs),
//   horns/crest/tail part styles, build (proportions preset), metal, rough, rim (edge sheen).
// special: kind picks the visual, fx picks what it does besides damage.

import { FORMS } from './forms.js';

const T = (id, name, tier, element, cost, blurb, look, breath, special) =>
  ({ id, name, tier, element, cost, blurb, look, breath, special });

export const TYPES = [
  T('fire', 'Fire', 'elemental', 'Fire', 60, 'Quick to anger. Its burns keep hurting after the hit.',
    { base: 0xa8321a, dark: 0x3a0f0a, belly: 0xe09a4e, glow: 0xff5a14, glowAmt: .55, mem: 0xb5381a, tip: 0xffa040, horn: 0x2a1a16, eye: 0xffb020, pattern: 1, horns: 'sweep', crest: 'spike', tail: 'spade', build: 'balanced' },
    'Ember Breath', { name: 'Cinder Comet', kind: 'ball', fx: 'burn', desc: 'A rolling fireball that sets the target alight.' }),
  T('grove', 'Grove', 'elemental', 'Grove', 60, 'Old forest blood. Every thornburst feeds it.',
    { base: 0x3f7a35, dark: 0x16301a, belly: 0xb9b878, glow: 0x9dff5a, glowAmt: .25, mem: 0x5c9440, tip: 0xc8e070, horn: 0x6b4a2c, eye: 0xd8f060, pattern: 2, horns: 'antler', crest: 'leaf', tail: 'leaf', build: 'heavy' },
    'Spore Breath', { name: 'Thornburst', kind: 'spikes', fx: 'lifesteal', desc: 'Roots erupt under the target and return its strength to you.' }),
  T('storm', 'Storm', 'elemental', 'Storm', 60, 'Hears thunder a day early. Can stun with a strike.',
    { base: 0x4a5a80, dark: 0x1a2140, belly: 0xc2c8d8, glow: 0x8fc4ff, glowAmt: .5, mem: 0x5a6aa8, tip: 0xffe070, horn: 0xd8d2b8, eye: 0xfff080, pattern: 1, horns: 'spear', crest: 'fin', tail: 'blade', build: 'sleek' },
    'Spark Breath', { name: 'Skybreaker', kind: 'bolt', fx: 'stun', desc: 'Calls lightning that can leave the target stunned.' }),
  T('tide', 'Tide', 'elemental', 'Tide', 60, 'Moves on land as if swimming. Slows whatever it soaks.',
    { base: 0x1f7488, dark: 0x0b2c44, belly: 0xb8ded2, glow: 0x40ffe0, glowAmt: .35, mem: 0x2a93a0, tip: 0x9affea, horn: 0xbfd8cc, eye: 0x7affea, pattern: 4, horns: 'finned', crest: 'fin', tail: 'fan', build: 'long' },
    'Brine Breath', { name: 'Riptide Surge', kind: 'wave', fx: 'slow', desc: 'A wall of water that slows the target’s attacks.' }),
  T('frost', 'Frost', 'elemental', 'Frost', 60, 'Leaves rime where it sleeps. Its beam chills to the bone.',
    { base: 0x9fc4d8, dark: 0x466c90, belly: 0xf0f8fb, glow: 0x9fe8ff, glowAmt: .3, mem: 0x8fc0e0, tip: 0xf0fcff, horn: 0xdff4ff, eye: 0x70d8ff, pattern: 4, horns: 'crown', crest: 'crystal', tail: 'crystal', build: 'balanced', rough: .32 },
    'Rime Breath', { name: 'Glacier Lance', kind: 'beam', fx: 'slow', desc: 'A freezing beam that slows the target’s attacks.' }),
  T('shadow', 'Shadow', 'elemental', 'Shadow', 60, 'Hard to see, harder to hurt. Drains what it strikes.',
    { base: 0x3a3048, dark: 0x100c18, belly: 0x6a5a7c, glow: 0xb060ff, glowAmt: .45, mem: 0x402a5c, tip: 0x9a50e0, horn: 0x17121f, eye: 0xd080ff, pattern: 3, horns: 'twist', crest: 'spike', tail: 'blade', build: 'sleek' },
    'Gloom Breath', { name: 'Nightfall Rend', kind: 'volley', fx: 'lifesteal', desc: 'Shadow claws fly out and bring health back.' }),

  T('magma', 'Magma', 'legendary', 'Magma', 220, 'A walking volcano with cooling rock for skin.',
    { base: 0x3a2622, dark: 0x140c0b, belly: 0x9a3a18, glow: 0xff4a08, glowAmt: 1.7, mem: 0x7a2410, tip: 0xff7a18, horn: 0x1c1412, eye: 0xff8a10, pattern: 3, horns: 'ram', crest: 'plate', tail: 'club', build: 'heavy', rough: .85 },
    'Slag Breath', { name: 'Caldera Eruption', kind: 'eruption', fx: 'burn', pow: 1.1, desc: 'Lava bursts up beneath the target and keeps burning.' }),
  T('crystal', 'Crystal', 'legendary', 'Crystal', 220, 'Grown, not born. Turns light into armour.',
    { base: 0x9a7fc8, dark: 0x4a3a88, belly: 0xe8dcff, glow: 0xe0a0ff, glowAmt: .6, mem: 0xb090e8, tip: 0xffc8f8, horn: 0xe0c0ff, eye: 0xff90e8, pattern: 0, horns: 'crystal', crest: 'crystal', tail: 'crystal', build: 'balanced', metal: .35, rough: .18, rim: 0x90e8ff },
    'Shard Breath', { name: 'Prism Lance', kind: 'beam', fx: 'shield', desc: 'A splitting beam that wraps you in a crystal shield.' }),
  T('eclipse', 'Eclipse', 'legendary', 'Eclipse', 240, 'Day stops where it stands. Rivals weaken in its shade.',
    { base: 0x241c20, dark: 0x080608, belly: 0x6a3a28, glow: 0xffa040, glowAmt: .9, mem: 0x1c1216, tip: 0xff9030, horn: 0xc88838, eye: 0xffc060, pattern: 4, horns: 'crescent', crest: 'spike', tail: 'blade', build: 'regal', rim: 0xff9a40 },
    'Corona Breath', { name: 'Umbral Corona', kind: 'singularity', fx: 'weaken', desc: 'A black sun that weakens every blow the target lands.' }),
  T('solar', 'Solar', 'legendary', 'Solar', 240, 'Carries noon in its chest. Often strikes twice as hard.',
    { base: 0xd8942c, dark: 0x8a4412, belly: 0xffe8a8, glow: 0xffd040, glowAmt: .8, mem: 0xe8a030, tip: 0xfff0a0, horn: 0xf8e0a0, eye: 0xfff0a0, pattern: 1, horns: 'crown', crest: 'flame', tail: 'plume', build: 'regal', metal: .25, rim: 0xffe080 },
    'Daybreak Breath', { name: 'Solar Flare', kind: 'nova', fx: 'crit', desc: 'An explosion of light with a high chance to land double damage.' }),
  T('tempest', 'Tempest', 'legendary', 'Tempest', 240, 'The storm’s elder sibling. Brings its own weather.',
    { base: 0x2c4c58, dark: 0x0c1c28, belly: 0x9fc4c4, glow: 0x60ffe8, glowAmt: .8, mem: 0x33707c, tip: 0xb0fff0, horn: 0xe8f0e0, eye: 0xa0fff0, pattern: 3, horns: 'spear', crest: 'fin', tail: 'fan', build: 'long', rim: 0x80ffe8 },
    'Gale Breath', { name: 'Cyclone Crown', kind: 'vortex', fx: 'stun', desc: 'A tornado lifts the target and can leave it stunned.' }),
  T('briar', 'Briar', 'legendary', 'Briar', 220, 'All thorns. Hitting it hurts you too.',
    { base: 0x5a4030, dark: 0x22160f, belly: 0x9a8a58, glow: 0xff3a6a, glowAmt: .35, mem: 0x7a2c40, tip: 0xe05070, horn: 0x3c2417, eye: 0xff5070, pattern: 2, horns: 'antler', crest: 'spike', tail: 'club', build: 'heavy', dense: 1 },
    'Nettle Breath', { name: 'Bramble Cage', kind: 'spikes', fx: 'reflect', desc: 'Cages the target and coats you in thorns that hit back.' }),
  T('aurora', 'Aurora', 'legendary', 'Aurora', 240, 'Wings like the northern sky. Heals as it dances.',
    { base: 0x2c6a7a, dark: 0x1c2458, belly: 0xc0f0e0, glow: 0x60ffb0, glowAmt: .8, mem: 0x30b890, tip: 0xe070ff, horn: 0xd0ffe8, eye: 0x90ffd0, pattern: 4, horns: 'finned', crest: 'fin', tail: 'plume', build: 'long', rim: 0xd070ff },
    'Polar Breath', { name: 'Aurora Veil', kind: 'wave', fx: 'heal', desc: 'Curtains of light strike the target and heal you.' }),
  T('meteor', 'Meteor', 'legendary', 'Meteor', 240, 'Fell from the sky and liked it here.',
    { base: 0x5c5450, dark: 0x201c1e, belly: 0x8a7a6c, glow: 0xff7a30, glowAmt: 1, mem: 0x5a3c34, tip: 0xffa060, horn: 0x35302f, eye: 0xffa050, pattern: 3, horns: 'ram', crest: 'plate', tail: 'club', build: 'heavy', metal: .3, rough: .6 },
    'Impact Breath', { name: 'Starfall', kind: 'meteors', fx: 'multi', desc: 'Five falling stars, each one a separate hit.' }),
  T('abyss', 'Abyss', 'legendary', 'Abyss', 240, 'From water with no floor. Its lights are lures.',
    { base: 0x14283c, dark: 0x050c18, belly: 0x3c5a70, glow: 0x30b0ff, glowAmt: 1.1, mem: 0x123a58, tip: 0x40e0ff, horn: 0x9ab8c0, eye: 0x60f0ff, pattern: 2, horns: 'finned', crest: 'fin', tail: 'fan', build: 'long', rough: .28, rim: 0x3090ff },
    'Trench Breath', { name: 'Maw of the Deep', kind: 'vortex', fx: 'drain', desc: 'A whirlpool that slows the target and drains its health to you.' }),
  T('obsidian', 'Obsidian', 'legendary', 'Obsidian', 220, 'Volcanic glass, sharpened. No guard stops it.',
    { base: 0x1c1a20, dark: 0x050507, belly: 0x3c3440, glow: 0xff3050, glowAmt: .35, mem: 0x221820, tip: 0x8a2038, horn: 0x0c0b0f, eye: 0xff4060, pattern: 0, horns: 'sweep', crest: 'crystal', tail: 'blade', build: 'sleek', metal: .55, rough: .16, rim: 0xb0b8d8 },
    'Razor Breath', { name: 'Glassblade Storm', kind: 'volley', fx: 'pierce', desc: 'Glass blades that cut straight through a guard.' }),
  T('bloom', 'Bloom', 'legendary', 'Bloom', 220, 'Flowers open when it passes. The great healer.',
    { base: 0xc06a88, dark: 0x5c7a40, belly: 0xffe4d8, glow: 0xffa0d0, glowAmt: .45, mem: 0xe88aa8, tip: 0xffe0a0, horn: 0x7a9a50, eye: 0xffd060, pattern: 2, horns: 'antler', crest: 'leaf', tail: 'leaf', build: 'balanced', rim: 0xffc0e0 },
    'Pollen Breath', { name: 'Petal Tempest', kind: 'nova', fx: 'bigheal', desc: 'A storm of petals that restores a third of your health.' }),
  T('dune', 'Dune', 'legendary', 'Dune', 220, 'Swims through sand. Its storms make rivals miss.',
    { base: 0xb8905c, dark: 0x6a4424, belly: 0xf0dcb0, glow: 0xffd080, glowAmt: .2, mem: 0xc89058, tip: 0xf8dca0, horn: 0x5a3c28, eye: 0x50d8d0, pattern: 1, horns: 'ram', crest: 'plate', tail: 'spade', build: 'long', rough: .8 },
    'Grit Breath', { name: 'Sandstorm Siege', kind: 'vortex', fx: 'blind', desc: 'Blinding sand that makes the target miss.' }),
  T('cosmic', 'Cosmic', 'legendary', 'Cosmic', 280, 'Its scales are a map of somewhere else.',
    { base: 0x2a2058, dark: 0x0a0824, belly: 0x5a4a98, glow: 0xa0c0ff, glowAmt: 1.1, mem: 0x3a2080, tip: 0xff70d0, horn: 0xc0c8ff, eye: 0xc0e0ff, pattern: 2, horns: 'crescent', crest: 'crystal', tail: 'plume', build: 'regal', metal: .3, rough: .3, rim: 0xff80e0 },
    'Nebula Breath', { name: 'Event Horizon', kind: 'singularity', fx: 'percent', desc: 'Gravity tears away a share of the target’s remaining health.' }),
  T('venom', 'Venom', 'legendary', 'Venom', 220, 'Bright colours are a warning. Its poison stacks.',
    { base: 0x5a9a1c, dark: 0x2a1040, belly: 0xd8e860, glow: 0xb0ff20, glowAmt: .7, mem: 0x5a2a80, tip: 0xb0f030, horn: 0x2c1838, eye: 0xf0ff40, pattern: 1, horns: 'twist', crest: 'spike', tail: 'blade', build: 'sleek', rough: .3 },
    'Acid Breath', { name: 'Toxic Deluge', kind: 'volley', fx: 'poison', desc: 'Venom that stacks each time it lands.' }),
  T('lunar', 'Lunar', 'legendary', 'Lunar', 240, 'Silver and patient. Pulls the moon down with it.',
    { base: 0x8a94a8, dark: 0x343c58, belly: 0xf0f0f4, glow: 0xc0d8ff, glowAmt: .6, mem: 0x7080b0, tip: 0xe8f0ff, horn: 0xf0f0ff, eye: 0xc8e0ff, pattern: 4, horns: 'crescent', crest: 'fin', tail: 'spade', build: 'regal', metal: .4, rough: .3, rim: 0xc8d8ff },
    'Moonlit Breath', { name: 'Moonfall', kind: 'moon', fx: 'weaken', pow: 1.15, desc: 'One enormous falling moon that weakens the target.' }),
  T('phoenix', 'Phoenix', 'legendary', 'Phoenix', 280, 'Falls once, rises once. Every battle.',
    { base: 0xd04a1c, dark: 0x7a1428, belly: 0xffc860, glow: 0xffa020, glowAmt: 1, mem: 0xe8601c, tip: 0xffe060, horn: 0xffc850, eye: 0xffe880, pattern: 4, horns: 'plume', crest: 'flame', tail: 'plume', build: 'regal', rim: 0xffc040 },
    'Pyre Breath', { name: 'Rebirth Blaze', kind: 'nova', fx: 'revive', desc: 'A burning explosion. Once per battle, Phoenix rises again after falling.' }),

  T('divine', 'Divine', 'god', 'Divine', STORE ? 5000 : 0, STORE ? 'The strongest egg there is, for players who have earned it.' : 'The strongest egg there is. Hatches fully grown, with infinite health and infinite damage.',
    { base: 0xfff0d6, dark: 0xd09a38, belly: 0xffe2a0, glow: 0xffd870, glowAmt: .75, mem: 0xf0dca8, tip: 0xffc850, horn: 0xffb020, eye: 0x70e0ff, pattern: 4, horns: 'divine', crest: 'gold', tail: 'spade', build: 'god', metal: .22, rough: .3, rim: 0xfff0b0, hornMetal: 1 },
    'Divine Fireball', { name: 'Plasma Beam', kind: 'plasma', fx: 'none', desc: STORE ? 'A stream of plasma from the mouth.' : 'A stream of plasma from the mouth. Infinite damage. Its jaws also hold the Orbital Railgun, which swallows everything except you.' }),
];
export const TYPE = Object.fromEntries(TYPES.map(t => [t.id, t]));
for (const f of FORMS) TYPE[f.id] = f;   // morph only
/** The rival god. He is not in TYPES, so he has no egg and never appears as an ordinary wild dragon. */
TYPE.darkgod = T('darkgod', 'Dark God', 'dark', 'Shadow', 0, 'The Divine dragon’s rival.',
  { base: 0x1e141a, dark: 0x060306, belly: 0x5c1220, glow: 0xff2440, glowAmt: .9, mem: 0x4a0c1a, tip: 0xff3850, horn: 0x5a0a12, eye: 0xff4020, pattern: 3, horns: 'divine', crest: 'spike', tail: 'blade', build: 'god', metal: .3, rough: .34, rim: 0xff5060, hornMetal: 1, halo: 0xff1830 },
  'Eclipse Fire', { name: 'Ruin Beam', kind: 'plasma', fx: 'none', desc: 'A crimson beam from the mouth.' });
/** A second rival god, who comes looking for the player. */
TYPE.stormgod = T('stormgod', 'Thunder God', 'dark', 'Storm', 0, 'He rides the storm, and he is looking for you.',
  { base: 0x24407c, dark: 0x080e28, belly: 0xc8d8f0, glow: 0x60d8ff, glowAmt: 1, mem: 0x2c58b0, tip: 0xfff080, horn: 0xe8e4c0, eye: 0xfff27a, pattern: 3, horns: 'crescent', crest: 'fin', tail: 'plume', build: 'god', metal: .3, rough: .3, rim: 0x90e8ff, hornMetal: 1, halo: 0x40c8ff },
  'Tempest Fire', { name: 'Heaven’s Wrath', kind: 'bolt', fx: 'slow', desc: 'Lightning from a clear sky that slows the target’s attacks.' });
/** The strongest rival god. `might` lifts him above the others, and he never stops attacking. */
TYPE.wargod = T('wargod', 'War God', 'dark', 'War', 0, 'He lives to fight, and he has chosen you.',
  { base: 0x4a4650, dark: 0x17141a, belly: 0xd86a20, glow: 0xff7a18, glowAmt: 1.2, mem: 0xb83c08, tip: 0xffc23a, horn: 0xffb030, eye: 0xffd040, pattern: 3, horns: 'ram', crest: 'spike', tail: 'blade', build: 'god', metal: .55, rough: .32, rim: 0xff9a40, hornMetal: 1, halo: 0xff6a10 },
  'War Fire', { name: 'Final Battle', kind: 'ball', fx: 'burn', desc: 'A falling war star that burns the target.' });
TYPE.wargod.might = { hp: 2.5, power: 1.5 };
/** Bends space: opens black holes that drag the player in, and blinks around them. */
TYPE.voidgod = T('voidgod', 'Void God', 'dark', 'Void', 0, 'He comes from where there is nothing, and he wants to take you back.',
  { base: 0x2a1648, dark: 0x07030f, belly: 0x7a3cc0, glow: 0xc060ff, glowAmt: 1.1, mem: 0x3c1478, tip: 0xff70e8, horn: 0xd8c8f0, eye: 0xff90ff, pattern: 2, horns: 'crown', crest: 'crystal', tail: 'fan', build: 'god', metal: .35, rough: .28, rim: 0xb070ff, hornMetal: 1, halo: 0xa030ff },
  'Null Fire', { name: 'Event Horizon', kind: 'singularity', fx: 'weaken', desc: 'A black hole that weakens the target’s attacks.' });
/** Poisons the ground: pools of acid, lines of fangs, and venom bombs for anyone in the air. */
TYPE.venomgod = T('venomgod', 'Venom God', 'dark', 'Venom', 0, 'Where he walks, nothing grows. Do not stand still.',
  { base: 0x1e4a24, dark: 0x061208, belly: 0xc8d850, glow: 0x80ff28, glowAmt: 1.1, mem: 0x2c7020, tip: 0xe0ff50, horn: 0x20281a, eye: 0xf0ff40, pattern: 1, horns: 'twist', crest: 'plate', tail: 'club', build: 'god', metal: .25, rough: .3, rim: 0xa0ff60, hornMetal: 1, halo: 0x60ff20 },
  'Plague Fire', { name: 'Serpent Rain', kind: 'volley', fx: 'poison', desc: 'Venom that stacks each time it lands.' });
TYPE.voidgod.might = { hp: 1.5, power: 1.05 }; TYPE.venomgod.might = { hp: 1.6, power: 1 };

export const STAGES = [
  { name: 'Hatchling', from: 1, mult: 1 },
  { name: 'Guardian', from: 5, mult: 1.18 },
  { name: 'Ancient', from: 12, mult: 1.4 },
];
/** Past Ancient, the Evolve button leads through these: `a` and `b` are its lights, `base` its scales, `mult` its strength over an Ancient. */
export const EVO = [
  { name: 'Mythic', a: 0xffc850, b: 0xe06a10, base: 0xa86a1c, dark: 0x3a1c08, mult: STORE ? 1.08 : 1.6, cost: 400 },
  { name: 'Titan', a: 0xff4a30, b: 0x7a0c10, base: 0x3c3e48, dark: 0x101014, mult: STORE ? 1.16 : 2.6, cost: 1200 },
  { name: 'Celestial', a: 0x68d4ff, b: 0x5a2ee0, base: 0x22347c, dark: 0x0a0e30, mult: STORE ? 1.25 : 4.2, cost: 3000 },
  { name: 'Eternal', a: 0xfff0d8, b: 0xff86dc, base: 0xe6e0f0, dark: 0x8a7ab0, mult: STORE ? 1.35 : 7, cost: 7000 },
];
/** Training: four drills, one for each skill. `marks` are what bronze, silver and gold take; for flying, the seconds left for silver and gold. */
export const TRAIN_MAX = 10, TRAIN_GAIN = STORE ? .02 : .1;
export const DRILLS = [
  { id: 'power', skill: 'Power', name: 'Target practice', total: 12, time: 40, marks: [5, 8, 12], verb: 'targets smashed', gain: `+${Math.round(TRAIN_GAIN * 100)}% power each level`, about: 'Smash 12 targets in 40 seconds.', keys: 'Press 2 or 4 to smash the nearest target, or click one.', touch: 'Tap a target, or use your breath button.' },
  { id: 'health', skill: 'Health', name: 'Guard drill', total: 8, marks: [4, 6, 8], verb: 'shots blocked', gain: `+${Math.round(TRAIN_GAIN * 100)}% health each level`, about: 'Block 8 shots with Guard. Timing matters.', keys: 'Press 3 to Guard just before each shot hits you.', touch: 'Tap Guard just before each shot hits you.' },
  { id: 'dodge', skill: 'Dodge', name: 'Meteor dodge', total: 12, marks: [6, 9, 12], verb: 'meteors dodged', gain: 'Dodge recharges 5% faster each level', about: 'Get out of the way of 12 meteors.', keys: 'Press Y or Shift to dodge when the red ring closes.', touch: 'Tap Dodge when the red ring closes.' },
  { id: 'speed', skill: 'Speed', name: 'Ring flight', total: 10, time: 90, marks: [25, 45], verb: 'rings', gain: '+4% speed each level', about: 'Fly through 10 rings in 90 seconds.', keys: 'Steer into the gold ring with W A S D. Your dragon climbs by itself.', touch: 'Steer into the gold ring with the stick.' },
];
export const evoOf = d => stageOf(d) === 2 ? EVO[(d.evo || 0) - 1] : undefined;
export const TIER_MULT = { elemental: 1, legendary: 1.4, form: 1.4, dark: STORE ? 1 : 7, god: STORE ? 1.8 : Infinity };
if (STORE) { TYPE.darkgod.might = { hp: 1.9, power: .7 }; TYPE.stormgod.might = { hp: 2, power: .7 }; TYPE.wargod.might = { hp: 2.4, power: .75 }; TYPE.voidgod.might = { hp: 2.1, power: .72 }; TYPE.venomgod.might = { hp: 2.2, power: .7 }; }

/** `god` marks a Divine dragon that has morphed: it keeps its infinite health and damage in any shape. */
export const isGod = d => !STORE && (d.type === 'divine' || !!d.god);
/** Dragon `d` wearing another type's body. Level, name and wins still read from `d`, and it is never saved. */
export const formOf = (d, type) => type === d.type ? d : Object.create(d, { type: { value: type }, god: { value: isGod(d) }, kin: { value: d.type } });
/** The rival gods: their colours for shockwaves and shields. */
export const BOSSES = { darkgod: { a: 0xff5060, b: 0x70000c, shield: 0xff1030, dot: '#ff2844' }, stormgod: { a: 0xb0f0ff, b: 0x1840c0, shield: 0x40b0ff, dot: '#4cc8ff' }, wargod: { a: 0xffd080, b: 0xc03000, shield: 0xff8020, dot: '#ff9a1e' }, voidgod: { a: 0xe8b0ff, b: 0x4a10a0, shield: 0xa030ff, dot: '#c266ff' }, venomgod: { a: 0xd8ff80, b: 0x1c7010, shield: 0x60ff20, dot: '#8dff3a' } };
export const isBoss = d => d.type in BOSSES;
export const stageOf = d => isGod(d) || (isBoss(d) && !(STORE && d.kin)) ? 2 : d.level >= 12 ? 2 : d.level >= 5 ? 1 : 0;

export function statsOf(d) {
  if (isGod(d)) return { hp: Infinity, power: Infinity };
  const own = TYPE[STORE && d.kin || d.type];   // in the store edition a morph changes looks and moves, not strength
  const m = TIER_MULT[own.tier] * STAGES[stageOf(d)].mult * (1 + .12 * (d.level - 1)) * (d.boost || 1) * (evoOf(d)?.mult ?? 1), T = d.train;   // `boost`: strength from growing, never saved
  const k = own.might; return { hp: Math.round(310 * m * (k?.hp ?? 1) * (1 + TRAIN_GAIN * (T?.health || 0))), power: Math.round(14 * m * (k?.power ?? 1) * (1 + TRAIN_GAIN * (T?.power || 0)) * 10) / 10 };
}

/** The four buttons, plus the Divine dragon's railgun. `range` is the reach beyond the two bodies; `cd` is seconds between uses. */
/** The player's buttons: Sky Plasma takes the place of Claw, which wild dragons still use. */
export const SKY = { key: 'sky', name: 'Sky Plasma', cd: 15 };
export const playerMoves = type => movesOf(type).map(m => m.key === 'claw' ? SKY : m);
export function movesOf(type) {
  const t = TYPE[type], god = !STORE && t.tier === 'god';
  return [
    { key: 'claw', name: 'Claw', mult: 1, cd: .85, range: 1.2 },
    { key: 'breath', name: t.breath, mult: 1.55, cd: 2.6, range: 17 },
    { key: 'guard', name: 'Guard', mult: god ? 1 : 0, cd: 3, range: 30 },
    { key: 'special', name: t.special.name, mult: 2.9 * (t.special.pow || 1), cd: 7, range: 22 },
    ...(!STORE && god ? [{ key: 'rail', name: 'Orbital Railgun', mult: 9, cd: 24, range: 400 }] : []),
  ];
}

export const fmt = n => n === Infinity ? '∞' : Math.abs(n) >= 1e9 ? n.toLocaleString('en', { notation: 'compact', maximumFractionDigits: 1 }) : Math.round(n).toLocaleString('en');
export const css = h => '#' + h.toString(16).padStart(6, '0');
