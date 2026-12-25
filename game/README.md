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
| Mouse or trackpad | Look around and aim |
| Click (or F) | Fire |
| Right-click, two-finger click, or Z | Focus: zoom in on the target (scope on the sniper rifle) |
| Up, Down, or W, S | Move, climb ladders |
| A, D | Step sideways |
| Left, Right | Turn; without a mouse, aim locks on to whoever you face |
| Space | Jump |
| Q, or 1 to 5 | Change weapon |
| E | Board or leave the tank, climb down |
| V | Voice commands (Chrome or Edge, needs the microphone) |
| P, M | Pause, sound |

Reloading is automatic: at once when the magazine is empty, and a top-up in quiet moments.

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
