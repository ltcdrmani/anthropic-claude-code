# Last Bell

A 3D third-person zombie survival story that runs in the browser. Desktop, keyboard and mouse.

Run it from any static web server, for example `npx serve game`, then open the page. There is no build step.

- `js/levels.js`: the story, one function per chapter
- `js/game.js`: player, teammates, zombies, combat, HUD
- `js/world.js`: level building, terrain, water, sky, props
- `js/rig.js`, `js/guns.js`, `js/audio.js`: characters, weapons, synthesised sound
- `../game-tools`: scripts that built the character and texture files

`index.html?chapter=N` starts at a later chapter (0 school, 1 streets, 2 base, 3 beach, 4 ocean, 5 island, 6 cave, 7 rescue).

## Credits

- [three.js](https://threejs.org) (MIT), see `vendor/three-LICENSE.txt`
- Character shapes, skins and clothes: MakeHuman data (CC0)
- Furniture: Poly Haven (CC0)
- Tree bark, leaves and ground: EZ-Tree by Daniel Greenheck (MIT)
