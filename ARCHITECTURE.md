# Track racing architecture

One saved config produces one to five closed courses. One 120 Hz simulation drives all three car classes. The world, cars, camera, sound and HUD read the same race state. Each generated project can build from its own files and installed dependencies.

## Generation and build

1. `scripts/assemble-manifest.mjs` joins the controls in `scripts/manifest-defaults.json` with the world, car and UI descriptors. It compares IDs with the shared seam. The v2 kit resolves profile defaults, explicit overrides, the seed and image bindings.
2. `generate.mjs` passes the base seed and race index to the bundled track writer. The writer advances the seed once per race. The request includes class, place, length, layout, elevation and time. With cup off, the generator writes a single race.
3. The producer lays out corners, elevation and banks, then adds the grid, racing line, moving scenery and hazards. The generator removes disabled pads, boxes and hazards and checks each final course with a CPU lap. Play reads those JSON files from `assets/tracks/`.
4. The avatar bake packs eight seat outfits and the rig into `assets/avatar/actors.bin`. The build resolves all Three imports through one Three.js 0.183.2 tree. WebGPU is the first backend. A browser without an adapter can use WebGL 2.
5. The emitted catalogue lists runtime files, including lazy chunks. The bundle takes its fallback title from the build-time `__LISTING_NAME__` string. The prefetch list stays in the catalogue. When leaderboards are on, the catalogue declares one time board per course and names the first board in `app.challenge`. With leaderboards off it omits both declarations. The generation report records the seed, look, bindings and film outcome. A generated game carries the build step and sheds maintainer tests.

## From Play to results

Input normalizes keyboard, controller and touch for each local seat. The race steps the cars, CPU drivers, drift, items and contact in track space. A course query gives distance along the road, offset, height, bank and surface. The simulator ranks the grid and emits events such as a lap, a burst, a hit or a finish. Cup standings accumulate results across tracks.

A knockout removes the last active driver when the leader finishes an intermediate lap and more than two racers are running. Solo ghost recording samples the player's lap, encodes 62 distance/offset pairs and keeps the fastest on this device for that game, course and rules. A challenge payload can supply the ghost. Hazard motion is a function of the stored course and race time. Its rendered position and hit test share the same calculation.

`RaceView` carries the racers, events, view rectangles and teaching prompts. `carsFrame` converts coordinates for the models, driver poses and effects. `uiFrame` converts the same state into per-view instruments and menus. The chase camera follows each local car. The music follows the style, countdown and final lap. The host controls audio permission.

## Friends and split screen

Local play uses one simulation with one camera and HUD per seat, up to the grid size or four people. Online play declares the private room `game`. It admits up to the smaller of the configured grid and four people. A full room counts the admitted members for Ready. Pages send frames at 15 Hz with a 6,000-byte budget. The relay accepts up to 20 per second per sender.

## What a page believes in a party

Each page simulates its own car. For a friend’s car, `RaceLink.verify` limits credited distance using the distance and elapsed time between the sender’s timestamped poses, bounded by boosted speed. Queued poses retain their own times when delivered together. A stationary car earns no distance. A late watcher uses the age of the round for its first pose. A reported lap or finish counts only when that progress supports it. The page running the race (the authority) steps the CPU cars. It shares the results, completed cup rounds and seat identities so points follow the seat’s current owner and a replacement starts at zero. The official order includes a finisher who has since left.

Two cars can reach an item box before their pages hear from each other. `claimBox` gives that pickup to the earlier arrival and breaks a tie by seat number. Using the item consumes the recorded award. Before applying a newer snapshot from the authority, `readShared` checks the whole shared state, including CPU cars, items, knockout state, results and cup standings.

The grid locks when the round is announced. Late joiners watch until the next grid. Hiding a tab clears input and pauses its sound. An offline race pauses during driving. Online, the room keeps racing, marks the hidden member away and can elect another visible page. The away car stays at its last position, drops out of contact, and fades after its driver slumps. Returning pages catch up from shared state. With two or more human starters, the first human finish starts a 40-second clock that survives the finisher’s departure. A second 40-second clock runs while every remaining human racer is away and resets when one returns. Either deadline closes the race with projected times for unfinished drivers.

A reconnecting page gives the room three seconds to recover. After that, or once the party is gone, the racer’s page drops the shared clock and continues the race locally. CPU drivers take over friends’ cars when rivals are enabled. Otherwise those cars leave the race. A spectator who loses the connection returns to the title. The HUD reports the loss. Pause offers Rejoin party. The lobby and results offer Retry for the same party.

## Measurement

Loopback capture telemetry exposes frame counts, drawing-buffer size, geometry, draw calls, triangles and race progress. The ordinary-play smoke uses the same visible buttons, keyboard and touch controls as the player. Performance sampling uses a separate five-minute real-time window per tier. The heap sampler separately measures gross allocation and collected heap. The live shader test compares full SHA-256 digests of actual WebGPU modules with the city and pinned vehicle stages. [Measured results](VALIDATION.md) · [Files and owners](SOURCE-MAP.md)
