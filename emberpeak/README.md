# Emberpeak

A 3D dragon game for the browser: hatch, name, raise and battle 23 kinds of dragon in a glowing valley.
There is no build step. Serve this folder with any static server and open `index.html`; on the deployed site it is at `/emberpeak`.

| File | What it holds |
| --- | --- |
| `js/data.js` | Every dragon type, its look, moves, prices and stat formulas |
| `js/combat.js` | Battle rules, with no graphics |
| `js/state.js` | Collection, levels, diamonds, chest rewards and saving |
| `js/sculpt.js`, `js/dragon.js` | Dragon modelling, scale shaders and animation |
| `js/data.js` note | The Dark God (`darkgod`), Thunder God (`stormgod`) and War God (`wargod`) are bosses outside the `TYPES` list: no eggs, never ordinary rivals |
| `js/forms.js` | The 100 extra dragons for the Morph power, in ten families |
| `js/props.js` | The 24 objects for the Morph power |
| `js/world.js` | Terrain, the railgun's pull, sky, water, forest, floating mountains, wildlife |
| `js/chests.js` | Treasure chests |
| `js/fx.js`, `js/audio.js` | Attack effects; synthesised music and sound |
| `js/main.js`, `js/ui.js` | Game loop, controls, camera, panels |
| `vendor/three.js` | Three.js 0.188.0 with its post-processing passes, bundled (MIT) |

Run the rules tests with `npm test` (Node 22 or later).

Progress is saved in the browser's local storage. On claude.ai it is also saved to the player's account.
