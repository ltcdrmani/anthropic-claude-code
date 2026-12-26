// The hundred element powers: ten elements times ten attacks. Owner's version only.
// Each element has a light and a deep colour, and does something of its own whenever it hits (see `elementHit` in main.js).
export const ELEMENTS = [
  ['fire', 'Fire', 0xffb040, 0xff3a08, 'Burns the dragons standing close by too'],
  ['ice', 'Ice', 0xe0f8ff, 0x3c9cf0, 'Freezes everyone for 3 seconds'],
  ['thunder', 'Thunder', 0xfff890, 0xe0a800, 'Jumps to 3 more dragons'],
  ['water', 'Water', 0x90e0ff, 0x0c5cd0, 'Washes dragons away from you'],
  ['poison', 'Poison', 0xc0ff60, 0x3c9c10, 'Leaves a poison cloud behind'],
  ['shadow', 'Shadow', 0xb080ff, 0x3c0c90, 'Steals health for you'],
  ['light', 'Light', 0xfffbe0, 0xffc850, 'Shields you for 3 seconds'],
  ['gold', 'Gold', 0xffe880, 0xd08c00, 'Pays 500 extra diamonds a dragon'],
  ['cosmic', 'Cosmic', 0xff90f0, 0x8018d0, 'Pulls more dragons in'],
  ['wind', 'Wind', 0xd0fff0, 0x30b090, 'Recharges your abilities faster'],
];
/** id, name, what it does, seconds to recharge, reach. */
export const ATTACKS = [
  ['storm', 'Storm', 'Falls from the sky on nearby dragons', 6, 200],
  ['beam', 'Beam', 'A beam that follows dragons', 6, 170],
  ['wave', 'Wave', 'Three waves roll out in front', 5, 110],
  ['bomb', 'Bomb', 'Flies to a dragon and explodes', 6, 200],
  ['ring', 'Ring', 'A ring spreads all around you', 6, 90],
  ['spikes', 'Spikes', 'Spikes shoot up under dragons', 5, 120],
  ['rockets', 'Rockets', 'Rockets that never miss', 6, 220],
  ['twister', 'Twister', 'A tornado that hunts dragons', 8, 130],
  ['orbs', 'Orbs', 'Five orbs circle around you', 9, 0],
  ['rain', 'Rain', 'Pours down on a crowd', 8, 160],
];
export const elementId = (e, a) => `x-${e}-${a}`;
