# Operation Nausena

A third-person 3D action game for the browser. Ten missions, five weapons, tanks, towers and hostage rescue.

## Run it

It is a static site with no build step, but it must be served over HTTP:

```bash
npx serve .
```

Then open `/game/`.

## Controls

| Key | Action |
| --- | --- |
| Arrow keys | Move, turn, climb |
| Space | Jump |
| F or click | Fire (aim locks on to whoever you face) |
| R | Reload |
| Q, or 1 to 5 | Change weapon |
| Z | Sniper scope |
| E | Board or leave the tank, climb down |
| V | Voice commands (Chrome or Edge, needs the microphone) |
| P, M | Pause, sound |

## Where to change things

- `js/levels.js`: missions, enemy placement and `diffFor`, the difficulty curve
- `js/weapons.js`: damage, magazine size, reload time
- `js/actors.js`: enemy types and behaviour
- `js/world.js`: buildings, scenery and lighting presets
- `js/look.js`: weathering, fog, clouds and mountains

## Credits

- [three.js](https://threejs.org) 0.180 (MIT), in `vendor/`
- People: built for this game from MakeHuman body, clothing and skin data (CC0), taken from the `ara3d-data` package. Gear, camouflage and headwear are original.
- Idle, walk and run animations: from `Soldier.glb` in the three.js examples (a Mixamo character). Check the Mixamo terms before selling the game.
- Skies and most textures: Poly Haven and ambientCG (CC0), via three.js and the `aframe-enviropacks` package
- Brick and smoke textures: three.js examples
