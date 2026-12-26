# Dragon Master

A 3D dragon game for the browser: hatch, name, raise and battle 23 kinds of dragon in a glowing valley.
There is no build step. Serve this folder with any static server and open `index.html`; on the deployed site it is at `/emberpeak`.

| File | What it holds |
| --- | --- |
| `js/data.js` | Every dragon type, its look, moves, prices and stat formulas |
| `js/combat.js` | Battle rules, with no graphics |
| `js/state.js` | Collection, levels, diamonds, chest rewards and saving |
| `js/sculpt.js`, `js/dragon.js` | Dragon modelling, scale shaders and animation |
| `js/data.js` note | The Dark God (`darkgod`), Thunder God (`stormgod`) War God (`wargod`), Void God (`voidgod`), Venom God (`venomgod`) and eleven more (Frost, Sea, Sun, Moon, Earth, Star, Crystal, Wind, Flame, Time, Chaos) are bosses outside the `TYPES` list: no eggs, never ordinary rivals |
| `js/forms.js` | The 100 extra dragons for the Morph power, in ten families |
| `js/props.js` | The 24 objects for the Morph power |
| `js/world.js` | Terrain, the railgun's pull, sky, water, forest, floating mountains, wildlife |
| `js/chests.js` | Treasure chests |
| `js/fx.js`, `js/audio.js` | Attack effects; synthesised music and sound |
| `js/base.js` | The dragons' home and the training yard: court, nests, targets, rings |
| `js/omega.js` | The Omega Gun, the owner's strongest weapon (not in the store build) |
| `js/look.js` | Finishing pass on computers: soft shade, sunbeams, colour |
| `js/main.js`, `js/ui.js` | Game loop, controls, camera, panels |
| `vendor/three.js` | Three.js 0.188.0 with its post-processing passes, bundled (MIT) |

Run the rules tests with `npm test` (Node 22 or later).

Progress is saved in the browser's local storage. On claude.ai it is also saved to the player's account.

## Two editions

This folder, served as it is, is the owner's edition with everything in it. `store/` builds the edition for other people:
no hacker mode, no Mind Control, World Orbit, Omega Gun, Robot God or railgun, weapons and gods with normal numbers, a priced God Egg, its own save, and local fonts.
One constant, `STORE` in `js/data.js`, picks between them, and the build deletes the other branch and fails if any of it is left.

    cd store && npm install
    npm run build       # dist/web, a folder to zip for itch.io
    npm run windows     # dist/Dragon Master-win32-x64

`node build.mjs --test` keeps the handle that automated tests use.
