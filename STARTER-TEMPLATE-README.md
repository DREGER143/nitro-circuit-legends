# Track Racing Template

Current version: **0.18.0**

Races stay smooth on slower phones and laptops. When frames keep arriving late, the game draws a smaller picture and a smaller shadow map, and a laptop that still cannot keep 60 fps settles on a steady 30. On-time frames bring the detail back. A device that keeps up sees no change. `params.quality` `low` now also lightens phones, `high` keeps the full picture without adapting, and `params.frameRate` `30` holds every device at 30 fps. [The settings](CREATOR.md#race-settings)

The pause menu fits small embeds: at 480×270, Resume, Restart and Quit sit side by side without overflowing.

Steering answers sooner. People's cars take a fuller wheel from a standstill on the keys, a half-pushed stick or a half-dragged thumb gives more of the lock, and the road car and hovercraft turn in sooner and a little more at speed. A drift keeps its own feel, and computer drivers keep their handling. `params.steering` chooses `quick` (default), `classic` (the steering up to 0.16.0) or `sharp`. [The setting](CREATOR.md#race-settings)

Every menu fits the screen: on short landscape phones, folding phones and small embeds the garage keeps every row on screen and long names wrap between their arrows, and the race results keep every row, button and offer inside the edges.

The results now carry the three pushes, each a switch that starts on: a review request once per player when the results of their first finished race open (`reviewPush`), **Share result**, **Race friends** and the time **Challenge** (`socialPush`), and an interstitial between races, a rewarded **Turbo start** and a 2-credit **Turbo pack** for an unranked next race (`monetizationPush`). **Race again** stays free. [The switches](CREATOR.md#nineteen-switches)

Karts, hovercraft, race fittings and coastal boats come from Vehicles.

WebGPU that fails after the game has started (a Windows notebook driver that loses the device or hands out an unusable canvas texture) now switches the running game to WebGL 2 in place, instead of leaving a blank scene under the HUD.

Start-up no longer hangs on Windows notebooks whose graphics driver stalls: when WebGPU has not started after 4 s it switches to WebGL 2, and the loading screen stops waiting for shader builds after 7 s., matching the catalogue and package.

Start-up now falls back to WebGL 2 when WebGPU finds an adapter but cannot create a device (a common Windows driver case) or loses it during start-up, instead of never reaching ready.

Made games now carry EXTEND.md: short recipes for car looks, a track picker, drift points and a career. A new follow-up opens the garage without changing the car class.

The game can now unpack drivers on older browsers and draw in standard color on WebGL 2 devices that need it. Startup also needs `Array.prototype.at`, which Safari added in 15.4.

Race a closed circuit from behind the vehicle or from the driver’s seat. Steer into a bend, hold a drift until the sparks change colour, then release for a boost. The saved game opens on the eight-kart grid of the seed **173** park circuit. **Play** starts the countdown. **Party** opens the invited group’s lobby when available.

Set `params.camera` to `chase` (default), `cockpit` or `both`. With `both`, each local driver can switch views during the race. The device remembers the choice. The nine car cockpits frame the road above the wheel and both hands, including in the right-hand-drive tuner. The rally car and supercar put the driver slightly closer to the centre of the windscreen. [Driving controls](CREATOR.md#race-settings)

The **Hot hatch** in the regular-car garage uses the European hatch casting with stepped arches, twin roof stripes and a raised rear wing. Choose `params.carClass: "regular"` and `params.playerVehicle: "hatch"` to start a made game with this car.

The garage starts off. Enable `features.garage` to prefetch its module and add **Garage** to the title screen. A named player vehicle locks the body and leaves its finishes open. All bodies in a class use the same handling and collision size. Half-width × half-length is 0.85 × 1.125 m for karts, 1.05 × 2.57 m for cars and 1.45 × 2.36 m for craft. The dart’s rear fins span 2.50 m, leaving 0.20 m per side parallel to a barrier. Physics 4 keeps the rounded corners on the driving side of the wall, even when a vehicle faces it at an angle. Each player can turn a vehicle on the stand and save a body and finish for each class on this device. Karts and cars offer patterns, wheels and rims. Hovercraft offer a glow colour. In an online cup, each driver brings their saved choice when they join. Cars, karts and hovercraft use the factory finish for an invalid paint choice. On a shared screen, only the first player uses the garage. Every seat keeps its paint colour and number. [Garage controls](CREATOR.md#garage)

Set `params.playerVehicle` to `auto` for a rotating solo grid, or choose a body from the selected class. **Restart** keeps the whole grid. Starting another race rotates the rivals. Late spectators see the official finishing order, including drivers who have left. A contested pickup keeps its original 1.1-second delay before use. A solo cup keeps the player’s car through the final race. With automatic vehicle selection, party seats without a valid choice use the body at their seat’s place in class order and its stock finish. Vehicles Kit 0.2.0 supplies the nine regular cars. Racers Kit 0.3.0 supplies four karts and four hovercraft. [Vehicle names](CREATOR.md#three-car-classes)

## First version and follow-ups

Tap or click the grid or **Play**, press **Enter** or hold **W** to race. On a controller, choose **Play** with **A**. Touch accelerates automatically. The opening grid has no required car or course selection. Race three laps against seven rivals, cross the finish line, then replay or challenge a friend on that course’s time board. Friends in an online lobby each press **Play** once to ready up.

**Cup standings** are the only switch that changed default, from on to off. The default generated course count (`levels.generate.params.races`) changed from 3 to 1. To restore the three-course cup, its between-course previews and points tables, run the championship follow-up in a made game. With seed 173 the opening course and its physics-4 time board also serve the single race.

```sh
node generate.mjs --follow-up three-course-cup
```

Drift, boost pads, item boxes, rivals, minimap, music and driving assist stay on. Each helps with the race at hand. Online party (2–4) and best-time challenges stay on so friends can race together or chase a finish. A prompt uses the active device’s binding, then disappears when the driver performs the action. Braking is taught on a fast approach to a tight bend and items when ready to use.

Car choice stays on the grid behind the optional **Garage** button. Restore it with `node generate.mjs --follow-up custom-garage` (`{"features":{"garage":true}}`): players pick the body, pattern, wheels and rim colour, or a hover glow. Or set a fixed vehicle, for example `{"params":{"carClass":"regular","playerVehicle":"rally"}}`. Ghosts, hazards, knockout laps, nitro and split screen also remain opt-in. The Coast Circuit example now includes online party. An existing config with `"party":false` still plays solo. Older multi-course requests retain their cup unless they explicitly turn it off.

Open `GAME-GUIDE.md` in the made game for the ten premade commands, current switches, asset paths and Studio Editor controls. A road-going supercar and the nine-body garage use the existing stylized car models. Race music plays by default.

| Studio number | Default | Range (step 1) |
|---|---:|---|
| `params.laps` | 3 | 1–9 laps per race |
| `params.grid` | 8 | 2–8 racers, including the player |
| `params.races` | 1 | 1–5 courses with the cup on |

For example, run `node generate.mjs --set features.cup=on --set params.races=4`. With the cup off, the game saves the requested length for later and builds one track. Turning the cup on uses that saved length. Older requests can still specify `levels.generate.params.races`. When both counts are present, the Studio value controls the build. The generator writes the effective course count for the runtime. CPU skill, length, elevation and speed use named presets. Kit 2.4 exposes only numbers as Studio tunables.

The finish-time board includes the configured speed, laps, grid and CPU skill. Each new value gets its own key. Harder rivals can affect traffic and finishing times. The cup switch normally changes the key, with the released seed-173 park opener sharing its historical key. Cup length alone leaves each shared course’s time board intact. Standings add points across finishes. The fixed class values for top speed, acceleration, braking and grip live in `src/sim/handling.ts`. A source edit there retains the same board signature, and there is no tested adjustment range for those values. Test URLs on localhost, 127.0.0.1 and [::1] can override speed and laps for practice. Local overrides that change the race rules make the finish unranked. Other hosts always use the saved values.

### Next to build

Counts are distinct games among 52 racing games with follow-ups from November 22 to 24 (23 of them on the retired street racing template). Recipes for agents today, including car looks, a track picker, drift points and a career: [EXTEND.md](EXTEND.md).

- More cars and real car classes, with spoiler and tint in the garage (24 games asked to choose and customise their car).
- Higher-detail cars and world (18 games).
- A track picker over several generated courses (17 games).
- A front end with car, track and difficulty choice, volume and language (16 games).
- Drift-score races and a simple career of cups on its own boards (11 games asked for new modes).

## Make a game

From the template with dependencies installed, generate an example into a fresh directory.

```sh
node generate.mjs --schema
node generate.mjs --config examples/circuit-race.game.json --check
node generate.mjs --config examples/circuit-race.game.json --out ../my-race --no-trailer
```

Serve `../my-race/dist/` over HTTP. Drive with the arrow keys, hold Space through a turn, press E for an item and Q for nitro. Touch uses automatic throttle and a steering zone on the left. Controllers use the left stick. In a generated game with dependencies installed, `npm run build` rebuilds the runtime.

Use `--seed 0` to fix a new game's seed. An empty config in a fresh output draws one. The saved `game.config.json` reproduces the course and look after moving the game to another folder. A bare `node generate.mjs --no-trailer` rebuilds the local saved config. [Every setting and switch, including how to make a second game](CREATOR.md)

To change the coast example into a mountain race, set `params.environment` to `"alpine"` in `../my-race/game.config.json`, and rebuild from the template folder.

```sh
node generate.mjs --config ../my-race/game.config.json --out ../my-race --no-trailer
```

The saved seed keeps the course reproducible. `trackgen/` builds the course, `src/world/` draws it and `src/sim/` runs the race. Cars, effects, sound and the HUD live in `src/cars/`, `src/fx/`, `src/audio/` and `src/ui/`. [Subsystems, data files and owners](SOURCE-MAP.md)

| Example | Race | Look |
|---|---|---|
| [Circuit race](examples/circuit-race.game.json) | Regular cars on a short, flowing coast course. Save a best lap and chase its ghost. | Motorsport timing tower, sunset palette |
| [Kart party](examples/kart-party.game.json) | Karts on three mixed alpine courses. Each intermediate lap can knock out the last driver. | Arcade instruments, daylight palette |
| [Hover league](examples/hover-league.game.json) | Hovercraft on long, technical neon tracks with hazards and boost pads. | Hover instruments, midnight palette |

The six places are circuit, coast, canyon, neon, alpine and volcano. Choose gentle, rolling or wild elevation, or let the class choose. One config selects laps, grid size, speed, CPU skill, time, detail and up to five races. Courses can have a full-width jump, an optional side ramp, a drop-off or a long, low hovercraft jump. Nineteen switches set the rules. Knockout laps, ghosts and hazards start off. Music and driving assist start on. The guide eases the wheel and throttle near the edge and fades as the driver learns the course.

The survey found a bridge on 79–114 of 200 wild medium and long mixed/flowing tracks in each class and environment, above the 30% target. Allow 2–5 seconds to generate a wild track and up to 20 seconds for a difficult seed. [Generator survey](evidence/generator/survey-crossings-wild.txt)

Item rows are at most about 12 seconds apart at the design pace. A contested box has one winner. The earlier pickup wins, with ties going to the lower seat. The winning pickup sets the box’s respawn time. After an item hit, CPU items spare the player for 40 seconds and a hit CPU rival for 45 seconds.

A creator can put a logo on the start banner and an image on up to four trackside boards. On desktop, low detail uses smaller shadows and a shorter detail radius. [Images, detail and all nineteen switches](CREATOR.md)

An online room admits up to four people and fits a smaller grid. The round announcement fixes who races. Later arrivals watch until the next grid. Cup points stay with the seat’s current owner. A replacement starts at zero. Drivers and spectators take the official finishing order and cup points together when the authority changes. Spectators see the standings without a personal placing. [Known limits](VALIDATION.md#known-limits)

A completed finish reads your best time and submits to the current course board. Leaving before the finish makes no leaderboard calls. Regeneration retains the published definitions for prior courses.

A hidden page leaves its car parked, fading and clear of other racers. In a round that started with at least two people, the first human finish starts a 40-second limit. Another 40-second limit runs while every remaining human racer is away, even before anyone finishes. A returning racer cancels the away timer. After three seconds reconnecting, the page continues the race locally. Open Pause and choose **Rejoin party**, or use **Retry** in the lobby or on the results. [Party timing and item awards](ARCHITECTURE.md#what-a-page-believes-in-a-party)

## Maintainer gates

| Command | What it checks |
|---|---|
| `npm run check:template` | Manifest assembly, types, stored courses, unit/integration tests and both renderer entries |
| `npm run smoke:v2` | Six generated races and a custom opening screen, keyboard and touch controls, cup progression and solo replay |
| `npm run perf -- --restarts` | Five pause restarts on Coast, Circuit and Neon on both tiers. |
| `npm run perf -- --six-places` | Five minutes per place and tier, fixed-step and frame percentiles, page memory and five restarts per row. Use `npm run perf` for the extra all-off canyon. |
| `npm run shaders` | Live test of exact WGSL submitted by the generated games against the city and pinned vehicle pack |
| `node scripts/heap-sample.mjs /tmp/racing-heap.json` | Sample allocations for 60 seconds, repeat warm, then collect heap each minute during ten minutes of cup driving |

The earlier seed-173 smoke passed all three examples, both switch extremes and 12 touch journeys. The saved default reached race results with zero empty-index draw warnings. The forced WebGL 2 race also finished. The local listing films run 30 seconds in each orientation with the game mix. [Landscape](listing/trailer-landscape.mp4) · [Portrait](listing/trailer-portrait.mp4) · [Gate receipts](VALIDATION.md)

A real phone, Safari, a physical controller and a hosted PlayDrop run remain unverified. Hosted owner/admin access and unrelated-user denial were also untested. [0.14.0 gate results and manager’s matrix](VALIDATION.md#local-checks-for-the-merged-0140-fleet)

## Measured scene cost

The 0.12.0 fleet ran for five minutes in each place on each tier. The eight-seat grids used karts, regular cars and hovercraft. The desktop used 1920×1080. Chrome emulated a 1280×720 phone with 4× CPU throttle on the same Mac Studio. Peak triangles and draws are independent. The table compares 0.11.0 → 0.12.0.

| Place | Desktop peak triangles / draws | Phone peak triangles / draws |
|---|---:|---:|
| Circuit | 367,058 / 190 → 369,009 / 181 | 285,796 / 168 → 267,103 / 153 |
| Coast | 268,480 / 121 → 258,147 / 114 | 210,195 / 91 → 198,628 / 84 |
| Neon | 290,018 / 135 → 289,541 / 132 | 224,033 / 108 → 216,747 / 104 |
| Alpine | 402,117 / 147 → 402,466 / 150 | 296,056 / 133 → 268,048 / 135 |
| Volcano | 261,689 / 158 → 265,647 / 154 | 214,100 / 136 → 209,048 / 130 |
| Canyon | 395,374 / 182 → 397,983 / 182 | 289,166 / 158 → 274,506 / 157 |

All twelve rows met their frame cadence and triangle ceiling. Canyon peaked highest on phone, at 274,506 of 300,000 triangles. The perf command exited 1 on resource checks. All twelve fresh-grid heap checks failed. Ten of twelve restart series passed in that run. After the grid fix, all six restart series rerun on Coast, Circuit and Neon passed. [Frame times, OS load and memory](VALIDATION.md#fleet-five-minute-performance-gate)

## Scope and migration

Choose another template for streets and traffic, deliveries and police pursuit, open world driving, performance upgrades, more than eight racers, on-foot play, currency or story campaigns, public matchmaking, or in-game track editing.

A 0.10.2 Grand Prix config becomes a generated circuit cup. Supported settings, the seed, opening art, logo, trackside image and interface colours carry over. A retired profile or street level returns a migration error naming 0.10.2 and the Walk and Drive City Template (`gameplay_walk_drive_city`).

[Architecture](ARCHITECTURE.md) · [Source map](SOURCE-MAP.md) · [Provenance](PROVENANCE.md) · [0.14.0 delivery status](DELIVERY.md)
