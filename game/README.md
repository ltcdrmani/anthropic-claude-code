# Operation Panther

A third-person 3D action game for the browser. Ten missions, seven weapons and grenades, tanks, a helicopter, towers, changing weather and hostage rescue.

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
| Q, or 1 to 7 | Change weapon |
| G | Throw a grenade (in the helicopter: fire a rocket) |
| E | Board or leave the tank or helicopter, climb down |
| Helicopter | Fly with the move keys, Space goes up, Shift or C goes down, E lands |
| V | Voice commands (Chrome or Edge, needs the microphone) |
| P, M | Pause, sound |

Reloading is automatic: at once when the magazine is empty, and a top-up in quiet moments.

## Weapon rooms, weather and the helicopter

- Every mission has a weapon room (green on the compass). Walk in to take the assault rifle and grenades. These run out; the racks refill after 40 seconds. The original five weapons never run out.
- You carry the rocket launcher (7) in every mission, and its rockets never run out.
- Each mission starts clear, rainy or stormy at random and can change while you play. Mission 7 is always a sandstorm. Rain makes it harder for enemies to see and hear you. Add `?weather=clear`, `rain` or `storm` to the address to choose the starting weather.
- Missions 3, 4, 5, 6, 8, 9 and 10 have a helicopter (blue on the compass). Its rockets reload by themselves, and its landing pad repairs it.

Infinite health is on by default. Switch it off in the main menu or the pause menu; it also covers the tank and the helicopter.

## Where to change things

- `js/levels.js`: missions, enemy placement and `diffFor`, the difficulty curve
- `js/weapons.js`: damage, magazine size, reload time
- `js/actors.js`: enemy types and behaviour
- `js/world.js`: buildings, scenery and lighting presets
- `js/weather.js`: rain, storms and lightning
- `js/flight.js`: the helicopter
- `js/look.js`: weathering, fog, clouds and mountains

After changing a `.glb` or `.hdr` file, run `python3 tools/pack.py`: the game loads the packed copies in `assets/packed/`.

## Credits

- [three.js](https://threejs.org) 0.180 (MIT), in `vendor/`
- People: built for this game from MakeHuman body, clothing and skin data (CC0), taken from the `ara3d-data` package. Gear, camouflage and headwear are original.
- Idle, walk and run animations: from `Soldier.glb` in the three.js examples (a Mixamo character). Check the Mixamo terms before selling the game.
- Skies and most textures: Poly Haven and ambientCG (CC0), via three.js and the `aframe-enviropacks` package
- Brick and smoke textures: three.js examples
