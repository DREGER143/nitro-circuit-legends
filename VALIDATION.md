# Track Racing Template validation

## Round results and cup handover

In the two-round cup, seat 3 finishes at 80 s and leaves before the round closes. With an election before or after a provisional close, both drivers and spectators joining throughout the round agree on the order 3/0/1 and totals 27/27/20. A lap-one knockout clears a speculative 120 s finish. When two authorities announce different finals, each page takes the latest authority’s rows and scores together.

The uninterrupted race and its successor both close by 126 s when either remaining-driver deadline starts at 80 s. A 129-character driver name is shortened to 128 in active and final snapshots. These checks run in `tests/net-finish-handover.test.ts`.

## Known limits

- **39.** A successor can accept an authority’s finish for a seat outside the starting grid or a time outside the bounds used for driver poses.
- **43.** A late spectator can see a departed winner’s podium car with its stock pattern and wheels in place of the driver’s garage choices.
- If the leader leaves in the moment after the next leader crosses the line, before the old leader confirms it, the next leader scores its own crossing again: its best lap and points can come out wrong for that race.
- If a driver leaves before the old leader reports their finish, the next leader can lose that finish with rivals off or credit it to a computer driver with rivals on.

## Wall contact measurements

**27. Fixed in physics 4.** At 41.85° to the barrier, the twin hovercraft pod used to cross the face by 0.454 m. The regular muscle car crossed by 0.253 m. Both near models had zero overlap with the real barrier mesh after the fix. Their clearances were 0.020 m and 0.097 m. Each run pushed the body toward the same wall for 90 steps at a fixed angle and measured the final pose. The class tests also cover both walls, from rest and in motion. The model check places every vertex of all 17 intact near bodies inside its class’s rounded footprint.

The corner rule checks four rounded corners after contact. It corrects penetration above 0.03 m. Computer drivers leave a further 0.15 m when planning a line. They account for heading, drift angle and the wall face ahead. They release a drift earlier if the exit closes, steer and slow for a narrowing runout, and turn back onto the road after a spin. Class pace settings and the catch-up band are unchanged.

### Eight computer drivers on the first circuit

Seed 173, normal skill, three laps. All 24 physics 3 times on `5c06e521` matched the earlier measurements. Times below run from seat 0 through seat 7. The trial uses physics 4 with the old drivers. Changes are against physics 3. The field column compares the mean finish times. A correction counts one push by the corner rule. Physics 3 had no such rule.

| Class | Run | Finish order | Seconds by seat | Largest seat change | Field mean change | Corrections per car, max / mean |
|---|---|---|---|---:|---:|---:|
| Kart | v3 | `04132675` | 142.933, 143.958, 145.850, 144.350, 143.233, 152.608, 146.550, 148.700 | 0% | +0.000% | 0 / 0 |
| Kart | Trial | `04132675` | 142.933, 143.958, 145.850, 144.350, 143.233, 152.608, 146.550, 148.700 | 0% | +0.000% | 0 / 0 |
| Kart | v4 retuned | `04132675` | 142.933, 143.958, 145.850, 144.350, 143.233, 152.608, 146.550, 148.700 | 0% | +0.000% | 0 / 0 |
| Regular | v3 | `04263715` | 121.700, 135.375, 127.692, 132.700, 122.950, 136.425, 130.292, 134.092 | 0% | +0.000% | 0 / 0 |
| Regular | Trial | `02416375` | 121.700, 131.017, 123.375, 131.883, 124.958, 136.508, 131.467, 132.775 | -3.381% (seat 2) | -0.724% | 60 / 9.25 |
| Regular | v4 retuned | `04263715` | 121.692, 136.508, 128.967, 133.892, 123.275, 137.233, 131.283, 134.208 | +0.998% (seat 2) | +0.560% | 2 / 0.5 |
| Hovercraft | v3 | `02436571` | 90.992, 99.617, 92.308, 94.117, 93.275, 97.000, 94.542, 97.367 | 0% | +0.000% | 0 / 0 |
| Hovercraft | Trial | `02436571` | 90.992, 100.008, 92.742, 93.550, 93.100, 97.117, 94.267, 97.408 | -0.602% (seat 3) | -0.004% | 55 / 22.375 |
| Hovercraft | v4 retuned | `02436571` | 90.992, 99.708, 92.233, 94.433, 93.033, 97.292, 95.217, 97.875 | +0.714% (seat 6) | +0.206% | 3 / 0.375 |

The trial’s largest change in seconds was 4.358 s faster for regular seat 1. Seat 2 had the largest percentage change. With the retune, all three finish orders match physics 3 and all seats finish within 1%. Run `node --import tsx scripts/compare-corner-races.ts` for each seat’s time and change.

On the 1,249.53 m first circuit, the trial karts needed no corrections. Regular cars had 60 pushes while rejoining after a spin at 305–309 m and 14 while leaving drifts at 489–490 m and 919–922 m. Hovercraft had eight after a boost pad at 257–261 m and 15 after drift release at 920–927 m. At 1,071–1,086 m, the landing runout accounted for 110 more, plus 46 following a traffic bump. No push began during an active drift or in midair.

The retuned grid had seven pushes in all. None added speed. The largest forward shift along the road was 0.00029 m. Every seat that touched a corner finished slower than its own v3 baseline. The corrected seats were regular 2 and 6, and hovercraft 1. A second run kept the retuned drivers and disabled only the corner rule. Regular seat 2 completed its contact lap 1.81 s later with the rule on. Its final race time was 1.48 s faster, after different rocket hits on laps two and three.

### Keyboard race from eighth

Each pair shows seeds 1 and 2, in that order. The gap is the median CPU finish time relative to the keyboard driver. The band is the minimum and maximum catch-up multiplier seen during the two races. The last column is the largest distance between any rival and the driver, in laps.

| Skill, class and layout | Place v3 → v4 | CPU gap % v3 → v4 | Band v3 → v4 | Largest lap gap v3 → v4 |
|---|---|---|---|---|
| normal kart flowing | 2/1 → 2/1 | 6.3/3.3 → 6.3/3.3 | 0.920–1.040 → 0.920–1.040 | 0.301 → 0.301 |
| normal kart technical | 1/1 → 1/1 | 5.1/5.0 → 5.6/5.0 | 0.975–1.040 → 0.975–1.040 | 0.284 → 0.284 |
| normal kart mixed | 1/1 → 1/1 | 5.6/3.8 → 5.1/3.8 | 0.975–1.040 → 0.975–1.040 | 0.228 → 0.248 |
| normal regular flowing | 1/1 → 1/1 | 5.1/8.5 → 3.8/7.2 | 0.964–1.040 → 0.920–1.040 | 0.312 → 0.257 |
| normal regular technical | 3/1 → 3/1 | 3.0/4.8 → 3.1/4.6 | 0.920–1.040 → 0.920–1.040 | 0.273 → 0.314 |
| normal regular mixed | 2/1 → 2/1 | 1.0/6.2 → 2.1/5.1 | 0.920–1.040 → 0.920–1.040 | 0.242 → 0.278 |
| normal scifi flowing | 1/1 → 1/1 | 4.0/3.7 → 4.0/3.7 | 0.951–1.040 → 0.951–1.040 | 0.254 → 0.254 |
| normal scifi technical | 2/1 → 1/1 | 1.7/2.0 → 2.8/2.0 | 0.920–1.040 → 0.950–1.040 | 0.214 → 0.205 |
| normal scifi mixed | 1/1 → 1/1 | 3.0/4.9 → 3.0/4.9 | 0.947–1.040 → 0.947–1.040 | 0.210 → 0.210 |
| easy kart mixed | 2/1 → 1/1 | 2.5/11.1 → 6.2/11.1 | 0.920–1.040 → 0.920–1.040 | 0.436 → 0.436 |
| easy regular mixed | 1/1 → 1/1 | 17.8/21.4 → 18.9/20.3 | 0.943–1.040 → 0.943–1.040 | 0.561 → 0.602 |
| easy scifi mixed | 1/1 → 1/1 | 27.0/27.8 → 27.0/27.8 | 0.920–1.040 → 0.920–1.040 | 0.788 → 0.788 |

The built-in balance checks passed. The tighter one-point comparison missed most clearly on easy kart, mixed, seed 1. Its gap grew 3.7 points and the driver went from second to first. On lap two, 1.98 s after an item hit, the player reached the wall at 847.92 m and received 75 corrections. The seven CPUs received zero. The same place and gap change occurred with the corner rule alone. The seed-173 kart field already matched every baseline tick, so no class-wide pace adjustment was warranted.

The normal technical hovercraft on seed 1 went from second to first. Its gap rose 1.1 points. The rule alone had already shifted the gap by that amount. Retuning cut seat 5’s pushes from 112 to 18. Regular cars held all eight reference places. Their largest median-gap change was 1.3 points on flowing.

### Local checks for physics 4

The CPU and balance suites passed all 20 tests. Hard beat easy by at least 6% on both loops in each class. The kart fields earned the required drift bursts. The nine generated hovercraft races completed 144 car-laps with zero wall hits, rescues or corner corrections. The worst stand-in field was easy hovercraft on Foundry. Seat 4 had 26 pushes after traffic contact and the eight-seat mean was 3.25. That row had eight traffic contacts and zero wall hits in 24 car-laps.

The three-keyboard-driver race with elimination off still finishes in order 0/2/1. One correction to seat 0 changes the exact ticks. The rule alone and the retuned build gave identical results in this race with no CPUs. The test checks all three finish ticks, best laps and points against those physics 4 values.

On `6750947ee`, the full suite passed 440/440 with zero failures, skips or TODOs. It included the camera, garage, ghost, party-results and feature-switch page tests. Current ghosts recorded physics 4. Both a physics 3 ghost and an unversioned ghost replayed while a slower new lap became the competitive best. The original full run exposed the old physics 3 tick expectation in the elimination test. After updating those exact ticks, the six elimination tests and the full suite passed.

TypeScript, the build, manifest assembly and all three shipped course checks passed. All 68 catalogue checks passed against the branch’s complete catalogue metadata. Kit sync passed with the same pins. Chrome passed all 18 driving cases and the custom opening screen with zero console or page errors. The emulated controller confirmed Play, accelerated, braked, paused and resumed.

All 22 shader cases matched the physics 3 hash sets. All 30 full SHA-256 hashes matched, with zero rejected. [Shader report](evidence/shaders/report.json)

The median eight-car fixed step cost 47.9 µs over 2,000 steps, against a 400 µs limit. Five restarts were flat in each of six class and screen-size combinations. The fifth collected heap ranged from -0.347 to +0.632 MiB relative to the fresh grid. Geometry and texture counts stayed constant through all 30 restarts. [Restart memory](evidence/perf/five-restarts.json)

A real phone, Safari, a physical controller, a hosted PlayDrop run and a human play check of the new CPU lines remain unverified. Hosted owner/admin access and unrelated-user denial also remain unverified.

## Local checks for the merged 0.14.0 fleet

On `2d13293cb`, TypeScript and the build passed. The full suite ran one file at a time and finished with 432 passes, three wall tests then marked TODO, and zero failures across 435 tests. The two-player relay elimination test passed on its first run. The party page tests restored two rounds of cup history and agreed on the seat 3 champion whether the winner left before or after close. Chrome passed 18 driving cases across six configurations and three screen sizes, plus the custom opening screen. The regular-class coast race reached results and replayed. The smoke reported zero console or page errors. The emulated SDK controller confirmed Play, accelerated, braked, paused and resumed. All 22 shader cases matched their per-case hash sets at `b1af129e7`. The union of 30 full SHA-256 digests also matched, with zero rejected. [Shader report](https://github.com/playdrop-ai/playdrop-templates/blob/9609c47496acc4a3aed66fa040c59b9d0c92380f/apps/templates/gameplay_track_racing/evidence/shaders/report.json)

All 17 intact near models fit the measured class bodies. Half-width × half-length is 0.85 × 1.125 m for karts, 1.05 × 2.57 m for cars and 1.45 × 2.36 m for craft. Tyres, craft pods and physical mounts sit inside. Every mesh reaches within 0.30 m of both sides. The dart’s rear V-fins span 2.500 m, up from 1.880 m, leaving 0.200 m per side. The wedge is 2.883 m across, down from 3.623 m. Physics version 3 introduced separate time boards and competitive ghost records.

The numbered near classic kart uses four body draws, up from three. The pipe and chassis each carry one plain glow mesh. The regression compares every glow vertex against the pack at rest and with the chassis and exhaust displaced. It failed on the rig before `c3adb99cf`. The garage-off grid uses 38 racer draws and 28,667 triangles. The page loads no garage module and makes no garage storage calls.

City passed typecheck and all 602 tests across 87 files. The default bundle was 3,505 KB. Chrome checked 330 layouts with zero issues, and the writer accepted all 104 layouts across four regions. The keyboard smoke walked, boarded, drove and opened the home garage in one session with zero console or page errors.

Vehicles Kit 0.2.0 passed typecheck and all 12 tests. Validation covered 68 variants, 2,448 fitted builds and 1,836 garage builds. In 1,224 bounds builds, stock and fitted bodies stayed within 0.01 m of near detail at every damage state. Fleet proof showed 30 vehicles. Its 26 traffic slots used 19 draws and 13,434 triangles, with 25 warmed programs and zero new programs. With shadows, WebGL and WebGPU each used 43 draws and 47,014 triangles on desktop, and 37 draws and 33,694 triangles on the emulated phone. All four city styles matched the regional receipt’s 74 shader hashes, including 26 vehicle texts. Each used 66 pipelines, with zero late.

Racers Kit 0.3.0 passed typecheck and all four colour and preview tests. Validation covered six modules, eight bodies and 128 legacy combinations.

On a full checkout, the root suite passed 723 of 725 tests, with two skips. All 89 demand tests passed.

A real phone, Safari, a physical controller and a hosted PlayDrop run remain unverified. Hosted owner/admin access and unrelated-user denial were also untested.

## Manager’s five-minute matrix for 0.14.0

The manager measured six places on desktop and an emulated phone for five minutes each on `2d9a335b`. The renderer has not changed since. Across all 12 runs, 99.9–100% of frames arrived on time at the desktop target of 60 fps and the phone target of 30 fps. Canyon-grid had both triangle peaks, 400,910 of 600,000 on desktop and 274,675 of 300,000 on phone. All 12 five-restart series stayed flat. All 12 rows failed the overall gate because collected heap grew by 2.5–6.4 MB within a single race, as it did on `main` in 0.11.0. The same resource check also compares geometry and texture counts. Geometry counts differed in 11 rows, and texture counts matched in all 12. The racing workspace log is `notes/perf/track-matrix.log`. [Per-run measurements](evidence/perf/report.json)

## Earlier 0.14.0 local checks

The disposal test initially retained 25 geometries after its fifth cycle, against an expected 22. It passed alone on this branch. The same test on `origin/city-modes` also retained 25. In a separate run, the camera test timed out waiting for Chrome. It passed in the full suite with one file at a time. The party garage test passed alone. Reusing one relay port reproduced a reset from a pooled HTTP connection. Closing each matchmaking connection fixed it. All ten relay tests passed with both servers on that port.

## Earlier 0.14.0 party garage checks

On November 22, 2026 at about 19:28 EST, two separate contexts in Chrome 157.0.8103.80 joined one loopback room. The game used port 25370 and the relay used 25371. Each driver used the title-screen garage before joining. The host picked a muscle car with a chequer pattern, disc wheels and gold rims. The guest picked a roadster with dots, mesh wheels and cyan rims.

Both pages received the same two bodies and finishes on the first grid. The red car carried number 1 and the blue car number 2. Both drivers accelerated past 5 m/s with the keyboard. Neither page reported an error. The two trackside views in `racers-garage-party.jpg` come from the host and guest pages in the local drive evidence folder.

The relay test checks the actual roster after a guest sends a wrong class, unknown name, wrong type or extra field. The relay drops a wrong-class record or a record with no usable fields. A valid body survives a retired finish, and only recognized fields reach the guest’s roster entry. The host keeps its own choice. The class tag distinguishes the two bodies both named `heavy`. The enabled client checks the record again before building an entrant. An older-style peer sends no choice, watches the first round and races in the second.

With the garage off, the hosted-client test records the original join options and a bodyless `here` message. Reading a peer choice would throw in that test. A disabled room also receives an unsolicited choice and returns a roster without the field. At the longest allowed names, the class and choice occupy 90 JSON bytes for a kart, 94 for a regular car and 46 for a craft. These counts exclude the message envelope. Race frames carry no garage data. The built-page test checks the two online cup grids, the stock fallback and a shared keyboard/controller grid where only seat 0 gets the save. The fleet tests check the paint and number passed to the models.

The shipped solo garage baseline passed 386/386. The full template suite ran once from 19:29 to 19:41 EST on November 22, 2026. All 389 tests passed in 729.7 seconds with one file and at most one browser at a time. There were zero skips, cancellations and timeouts. The machine’s one-minute load average was 33.71 at the start, 141.96 at a 19:36 sample and 57.19 at the end. TypeScript, all three saved course checks, manifest assembly, the build, all 23 prefetch paths, the targeted kit sync and both root pixel-core tests passed.

The CPU now buffers its pose before judging pickups from the same packet. The tests cover a pickup at the new position and its restored mine.

## Earlier 0.14.0 solo garage checks

Local Chrome, November 22, 2026, New York time. The five fleet tests passed on the untouched 0.13.1 checkout and again after the change. The updated fleet test passes real finish choices to both packs and checks the seat paint and number. The garage record tests cover every allowed value, unknown and wrong-class names, damaged JSON, separate class saves and a browser that blocks storage.

On the original desktop title grid, seat models and drivers used 32 draws and 28,667 triangles. The scene contained 777 objects. A fixed camera on the same seed-173 grid rendered 63 draws and 233,912 triangles. Both the default and explicitly disabled garage matched these measurements after the change. A saved buggy was already on the device. The off page made zero garage storage calls, fetched no garage module, showed no garage entry and started the original kart.

The built-page test opened Garage from the title by keyboard and controller, turned the model with the stick and a touch drag, changed options, returned to the entry and reloaded the page. The saved buggy entered two races of the cup with its finish while the rival grid advanced. Layout checks covered 1920 × 1080, 1280 × 720, 844 × 390, 640 × 360 and 390 × 844. They checked visible bounds, control intersections and 44-pixel touch targets.

In ordinary local play, the tuned kart, car and craft each drove away from the grid. Reviewing the first photographs led to a separate line for the turn hint on short screens. The final six-view sheet includes the front door, all three interface skins on desktop, and emulated phones in landscape (640 × 360 at 2×) and portrait (390 × 844). Each capture retains its original pixels in `racers-garage.jpg` in the local drive evidence folder.

Manifest assembly, TypeScript, all three shipped CPU laps, the build and the prefetch check passed. The catalogue guard passed 60/60 using the branch’s catalogue metadata with the working template overlaid in scratch. The targeted kit sync check ran before each commit.

The full template suite ran once and passed 386/386 in 1,079.5 seconds, with zero skips, cancellations or timeouts. It ran at most two test files and one browser at a time. The machine reported a one-minute load average of 26.36 at baseline, 128.54 just before the full suite and 247.13 during the run. The controller checks used the host test adapter and the phone checks used Chrome touch emulation.

## Cockpit sightlines in 0.13.1

On November 22, 2026, all 17 fitted bodies passed the cockpit geometry test at 16∶9, 844∶390, 390∶844 and 8∶9. The test uses the shipped avatar, wheel vertices from the actual car and the working camera. It checks the rim or grips, both palms, helmet clearance and the road 24 m ahead.

On desktop, each of the nine cars cleared the central windscreen at 20%, 36% and 52% of picture height. At least 29 of 31 rays across each row cleared the car. Three more rays across the middle cleared the dashboard at 62% of picture height. The whole wheel rim was below 65%, and both palms were below 75% in the resting driving pose. The wheel stayed in frame through steering, drift, boost, contact, item use, jumps, braking, kerbs and gliding. Switching out of the cockpit restored the exterior geometry and the driver's original arm pose.

| Vehicle | Eye position | Downward pitch and vertical field of view |
|---|---|---|
| Regular car | 0.845 m above the seat, 0.301 m forward and 0.122 m inboard. The tuner mirrors the offset. | 3.4° down, 58° desktop field of view. The muscle car, fastback, supercar and rally car use 0.9° down. |
| Rally car | 0.92 m above the seat, 0.26 m forward and 0.045 m inboard to see over the four bonnet lamps. | 0.9° down, 58° desktop field of view. |
| Kart | 0.088 m above the jaw at full scale, at least 0.16 m forward. | Existing 31.5° base pitch and 103.1° base field of view. |
| Hovercraft | 0.15 m above the jaw at full scale, up 0.062 m. Same forward clearance as the karts. | 15.5° base pitch and 110.0° base field of view. |

The car lens follows the face forward when the driver braces. Open vehicles adjust pitch and field of view as the driver leans. All three classes allow extra horizontal room on narrow panes and widen the lens on boost. The template fits the inner trim to the pack's windscreen edges and places the wheel and animated arms together for the cockpit draw.

The local Chrome play check used the seed-173 circuit and an eight-vehicle grid. Reviewed all nine cars at 1920 × 1080 between 7.2 and 12.6 race seconds, the desktop kart and craft, and the emulated phone at 1280 × 720 and 390 × 844. The nine-car sheet has one labelled 960 × 540 frame per car, including the right-hand-drive tuner. The five-view comparison keeps the previous sheet's layout and frame sizes. The local pictures are `output/drive/racers-cockpit.jpg` and `output/drive/racers-cockpit-cars.jpg` in the PlayDrop drive evidence folder.

The targeted kit sync check passed after the shared ghost and camera storage helper moved to the template's `src/device-storage.ts`. TypeScript, the three shipped CPU laps, manifest assembly and the build passed. The repository catalogue guard passed 60/60 against the branch's complete catalogue metadata, including this checkout's version changes. All 20 prefetch entries matched the built files. The full template suite passed 376/376 in 244.5 seconds on one run, with zero skips, cancellations or timeouts. Browser checks ran one browser at a time.

## Cockpit camera in 0.13.0

Local Chrome, November 22, 2026. The new tests use the fitted vehicles and the shipped avatar. All 17 bodies passed at 16:9, 844:390, 390:844 and 8:9. For each body the test projects the wheel rim or both grips and both palms, then casts a ray through the vehicle to a point on the road 24 m ahead. The rally car needs a higher eye to see over its bonnet lamps. Steer, drift, boost, hit, item, jump, braking, kerb and glide poses also passed the head-clearance check.

Played the seed-173 circuit with the HUD, using keyboard controls on desktop and touch input on the emulated phone. Reviewed the kart, coupe and twin-boom craft at 1920 × 1080, plus the phone tier at 1280 × 720 and 390 × 844. The first pictures exposed a missing inner windscreen pillar and excessive roll during contact. The final pictures show the inner frame, both gloved hands, the controls and the road. The phone landscape image uses a 640 × 360 CSS viewport at device scale 2. The delivered contact sheet retains the original five image sizes.

The fitted cars already omit their separate coverage-glass meshes when built and after detail changes. Only the driver's cockpit draw uses two-sided cabin surfaces. Other views use the original materials. The head and helmet remain on the avatar in every view.

The built-page test counts camera storage calls and keyboard listeners. Chase and fixed cockpit each made zero camera storage calls and mounted zero camera buttons. Switchable mode added one key listener. It accepted a tap and ignored V typed into a text field. In a split race the WASD driver's V and the other driver's D-pad Up switched their own views. The touch button cleared the other controls, map and gauge at all three smoke sizes and 1280 × 720.

The one-seat grid test compares with counts measured on `f78999de`. The counts include the driver.

| Body | Scene nodes under car root | Draws | Triangles |
|---|---:|---:|---:|
| Classic kart | 68 | 4 | 3,970 |
| Coupe | 102 | 5 | 3,384 |
| Twin-boom craft | 68 | 4 | 3,324 |

A separate built-game comparison used the original sources at `f78999de` and the new build with explicit chase. The first live samples fell one simulation tick apart. Repeating with a fixed clock and seed gave identical whole-scene counts at matching race times. Both builds had 778 scene nodes and five window keydown listeners. At the paused grid each drew 101 calls and 275,201 triangles. At 0.517 race seconds each drew 103 calls and 273,181 triangles.

On November 22, 2026, the full template suite passed 376/376 in 246 seconds, up from 370/370. There were zero skips and zero timeouts. The machine's 1/5/15-minute load averages were 13.18 / 24.20 / 45.70 at the start and 55.04 / 38.84 / 46.49 at the end. Browser runs were serialized. The manifest assembly check, TypeScript, the build and all three shipped course checks passed. The racing version check passed in the sparse checkout. The repository-wide catalogue guard requires at least 20 templates and found one there. Running the same guard against all template metadata from the local commit passed 60/60.

This check used emulated touch and controller input.

## Party fixes in 0.12.0

- Box respawns. In `net-items.test.ts`, “a late claim for the previous spawn” cleared the new mine before the fix. The mine now stays with its driver.

- Leader change. In `net-items.test.ts`, “a new leader keeps a pickup” produced zero rockets after a stale snapshot. The new leader now fires one, even with a duplicate delivery.

- Best-time replies. In `party-results-page.test.mjs`, “a newer best-time read” showed 12 s after the fresh 9 s read returned. The HUD now shows 9 s.

- Cup history. In `party-results-page.test.mjs`, “late cup history” kept only the final. The page now keeps all three rounds and shows the official winner with 42 points.

- Cup film. In `trailer-director.test.ts`, “a 4-course film” missed the pass and “a 5-course film” missed the pass and pad. Both now show every course and all three highlights.

## 0.12.0 fleet adoption

The supplied 0.11.0 baseline at `906b26ab` passed 356 tests. The fleet adoption run passed all 362 tests, with zero skips.
TypeScript, the three generated CPU laps, manifest assembly, the build and both racing catalogue checks passed.
The template pin check matched. Four of six root kit tests passed in the sparse checkout. The other two require the absent city template.

The model checks rebuilt all 17 race bodies and checked the mirrored effect sockets. The seated avatars’ hips, palms
and soles landed within 3.5 cm of their targets at rest. The chase tests framed the largest measured body in each class across five aspect ratios.

Chrome started three eight-seat races at 1280 × 720 with keyboard throttle. The hot rod and twin jet showed rear number 1,
their seated drivers and bright exhaust cores. The hot hatch showed its driver through the rear opening. Regular cars carry their numbers on the doors.
At that revision, Restart moved the player from the coupe to the hatch and brought the tuner into seat eight. With the restart fix, that change happens on Race again. Restart keeps all eight seats.
All three cars accelerated in the chase view without a page error. The local three-panel capture is `output/drive/racers-a1-races.jpg` in the PlayDrop output folder.

### Fleet browser checks

All 22 generated games submitted the same 30 distinct WGSL texts as 0.11.0. Every full SHA-256 matched the city reference. The gate now checks the rebuilt vehicles-kit pin with the existing two exception hashes. Neither exception was used. Chrome reported zero page errors. [Shader receipt](evidence/shaders/fleet-0.12.0.json)

Smoke passed in 208.4 s. The keyboard drove 11 finishes, four cup podiums and two single-race replays. The separate touch check passed in 86.3 s across six games in portrait and landscape. The SDK controller started, accelerated, braked, paused and resumed. [Smoke results](evidence/smoke-fleet-0.12.0.json)

Three consecutive solo starts put the coupe, hatch and muscle car in seat one. All nine bodies appeared across the three eight-car grids. The overhead pictures show each seat’s finish. The desktop and phone sheets use the chase camera on Alpine, Coast and Neon. Chrome took those pictures after timing and restart checks. The three JPEGs are in the local PlayDrop output folder under `output/drive/racers-a2-{desktop,phone,regular}.jpg`. [Image sizes, hashes and seat order](evidence/fleet-pictures-0.12.0.json)

### Fleet five-minute performance gate

Mac Studio, Apple M1 Max, 64 GiB RAM, Chrome 157.0.8103.80, WebGPU, November 22, 2026. Each place ran for five real minutes per tier with eight seats. Coast used regular cars and Neon used craft. The other four places used karts. Desktop ran at 1920×1080 and targeted 60 FPS. Chrome emulated the 1280×720 phone at 4× CPU throttle and targeted 30 FPS. The gate sampled the one-minute OS load throughout each drive. [Frame, load and restart measurements](evidence/perf/fleet-0.12.0.json)

The tables compare 0.11.0 → the initial 0.12.0 run. A single value means the rounded result matched. Triangle and draw peaks are independent.

| Place | Desktop peak triangles / draws | Phone peak triangles / draws |
|---|---:|---:|
| Circuit | 367,058 / 190 → 369,009 / 181 | 285,796 / 168 → 267,103 / 153 |
| Coast | 268,480 / 121 → 258,147 / 114 | 210,195 / 91 → 198,628 / 84 |
| Neon | 290,018 / 135 → 289,541 / 132 | 224,033 / 108 → 216,747 / 104 |
| Alpine | 402,117 / 147 → 402,466 / 150 | 296,056 / 133 → 268,048 / 135 |
| Volcano | 261,689 / 158 → 265,647 / 154 | 214,100 / 136 → 209,048 / 130 |
| Canyon | 395,374 / 182 → 397,983 / 182 | 289,166 / 158 → 274,506 / 157 |

| Place | Tier | Fixed step median / p95 ms | Scene frame median / p95 ms | FPS | On time | Load mean / peak | Page MiB | Fresh-grid heap Δ B | Geometry / texture Δ | Five restarts flat |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Circuit | desktop | 0.050 / 0.110 → 0.050 / 0.080 | 16.67 / 16.67 | 59.95 | 99.99% → 99.98% | 35.56 / 51.83 → 53.59 / 101.66 | 103.61 → 121.33 | +4,554,360 → +4,344,536 | +2 / +0 | Yes |
| Circuit | phone | 0.020 / 0.590 → 0.020 / 0.595 | 33.33 / 33.34 | 29.89 → 29.90 | 99.97% | 52.64 / 75.96 → 61.97 / 90.23 | 90.66 → 96.53 | +4,433,008 → +4,575,656 | +4 / +0 | Yes |
| Coast | desktop | 0.040 / 0.070 → 0.035 / 0.065 | 16.67 / 16.67 | 60.01 → 59.97 | 100.00% → 99.98% | 16.57 / 24.07 → 111.70 / 179.87 | 78.66 → 97.90 | +1,523,616 → +5,171,564 | +1 / +0 | Yes → No · [rerun passed](#restart-and-rotation-follow-up) |
| Coast | phone | 0.015 / 0.470 → 0.015 / 0.530 | 33.33 / 33.34 | 29.99 → 29.89 | 99.96% → 99.70% | 24.37 / 42.41 → 69.44 / 178.88 | 73.46 → 91.56 | +3,477,196 → +6,680,100 | +6 / +0 → +23 / +0 | Yes → No · [rerun passed](#restart-and-rotation-follow-up) |
| Neon | desktop | 0.050 / 0.085 → 0.040 / 0.080 | 16.67 / 16.67 | 59.86 | 99.97% → 99.96% | 106.59 / 169.58 → 38.21 / 47.27 | 148.73 → 164.83 | +6,110,856 → +7,914,044 | -16 / +0 | Yes |
| Neon | phone | 0.025 / 0.635 → 0.025 / 0.595 | 33.33 / 33.34 | 29.71 → 29.74 | 99.90% → 99.92% | 27.60 / 48.20 → 24.40 / 43.65 | 119.43 → 129.53 | +5,437,352 → +7,487,940 | -18 / +0 | Yes |
| Alpine | desktop | 0.045 / 0.090 → 0.045 / 0.075 | 16.67 / 16.67 | 59.95 | 99.99% | 18.17 / 27.38 → 20.51 / 47.32 | 105.06 → 115.14 | +3,847,204 → +5,077,800 | +8 / +0 → +7 / +0 | Yes |
| Alpine | phone | 0.015 / 0.550 → 0.015 / 0.565 | 33.33 / 33.34 | 29.90 → 29.91 | 99.98% | 29.70 / 38.71 → 53.93 / 82.35 | 90.16 → 95.39 | +3,837,328 → +4,747,164 | +7 / +0 → +9 / +0 | Yes |
| Volcano | desktop | 0.050 / 0.110 → 0.045 / 0.080 | 16.67 / 16.67 | 60.01 → 59.99 | 100.00% → 99.98% | 28.49 / 73.74 → 49.46 / 66.90 | 70.85 → 84.28 | +3,846,796 → +4,757,772 | +11 / +0 → +13 / +0 | Yes |
| Volcano | phone | 0.020 / 0.600 → 0.020 / 0.590 | 33.33 / 33.34 | 30.00 → 29.96 | 99.99% → 99.97% | 66.90 / 79.38 → 49.15 / 74.60 | 69.47 → 78.27 | +3,769,512 → +4,116,320 | +12 / +0 → +13 / +0 | Yes |
| Canyon | desktop | 0.050 / 0.080 → 0.050 / 0.085 | 16.67 / 16.67 | 59.94 → 59.95 | 99.99% | 43.96 / 65.50 → 29.66 / 41.49 | 112.42 → 113.78 | +4,463,744 → +3,922,100 | +0 / +0 | Yes |
| Canyon | phone | 0.020 / 0.600 → 0.020 / 0.595 | 33.33 / 33.34 | 29.91 → 29.88 | 99.98% → 99.97% | 42.99 / 67.10 → 40.71 / 68.97 | 88.66 → 94.61 | +4,316,124 → +5,159,136 | +3 / +0 | Yes |

All twelve rows met cadence and the 600,000 desktop or 300,000 phone triangle ceiling. Alpine phone fell from 296,056 to 268,048 triangles. An earlier five-minute Alpine phone run peaked at 263,118 triangles and 129 draws. It averaged 29.92 FPS with 99.98% on time. Its one-minute OS load averaged 22.78 and peaked at 36.43. Canyon had the highest phone peak at 274,506, with 25,494 triangles to spare. The player kept the near model throughout. On phone, regular rivals switched to mid detail at 36 m from the closest local car and returned to near detail inside 30 m. Karts and craft kept the near model throughout. The eight-car simulation took 33.5 µs per fixed step against the 400 µs limit.

The full perf command exited 1. All twelve fresh-grid heap increases exceeded the gate’s allowance of 1 MiB or 5%, whichever is larger. Geometry counts changed in eleven rows. Texture counts held in all twelve. Ten restart series passed. Coast failed on both tiers because Restart advanced the solo grid and built different seat finishes. The follow-up below reran the restart series. The five-minute fresh-grid checks still have their earlier results.

The fleet adoption suite passed 362/362 tests in 374.6 s with zero skips. TypeScript, the three stored CPU laps, manifest assembly and the WebGPU/WebGL 2 build passed. The root kit sync matched, both pixel-core tests passed and both racing catalogue checks passed.

### Restart and rotation follow-up

All six five-restart series passed. The gate accelerated from the grid, returned to the menu and started a new race on the same page. It collected the heap at that countdown and after each of five pause restarts. Every sample kept the initial geometry and texture counts and met the original heap allowance. The desktop used 1920×1080. The emulated phone used 1280×720 at 4× CPU throttle. [Five-restart measurements](https://github.com/playdrop-ai/playdrop-templates/blob/dbfb4b52984c1a44b6fa6ce5343b414324adc106/apps/templates/gameplay_track_racing/evidence/perf/five-restarts.json)

| Place | Tier | Earlier fifth Δ B | Heap Δ B after restarts 1, 2, 3, 4, 5 | Geometries / textures throughout |
|---|---|---:|---|---:|
| Coast | desktop | +5,695,080 | +315,472 / +112,636 / +135,684 / +178,620 / +719,580 | 91 / 8 |
| Coast | phone | +5,301,452 | -181,292 / +328,904 / +368,192 / +210,808 / +281,880 | 90 / 8 |
| Circuit | desktop | +535,972 | -407,324 / -604,616 / -576,168 / -582,016 / +33,520 | 83 / 8 |
| Circuit | phone | +600,944 | +89,772 / +396,228 / -44,964 / +490,244 / +937,780 | 81 / 8 |
| Neon | desktop | -79,360 | +193,244 / +278,568 / +602,432 / +98,720 / +147,904 | 111 / 8 |
| Neon | phone | +264,800 | +297,148 / +102,352 / +439,876 / +241,920 / +807,240 | 110 / 8 |

One desktop page ran 20 consecutive solo regular races on Coast, seed 275, with eight seats. The keyboard driver finished a one-lap race on the simulation clock before each **Race again**. Chrome collected the heap during each new countdown. The probe counted the vehicle prototypes still in the loader maps after each sample. [Per-race heap bytes, renderer counts and live builds before and after](evidence/perf/coast-rotation.json)

Previously, PackLoader kept one prototype per module and option set until loader disposal. Replacing a seat disposed its handle and kept that prototype. All 72 seat and body combinations had appeared by race nine. Heap still rose from 33,153,668 B at race nine to 34,680,952 B at race 20. A separate 60-race run confirmed continued growth. Heap snapshots showed 820 more live GPU bind groups between races 10 and 30.

Each seat now owns the loader for its current body and detail levels. Replacing the body frees its prototypes. The renderer also removes each retired draw’s private bindings from the shared textures. The fixed run kept eight vehicle builds and eight textures at every sample. Geometry count was 139 at race one and 91 at races 2–20. Collected heap stayed between 21.23 and 21.68 MiB at races 9–20 and ended at 21.32 MiB.

The full template suite passed 364/364 in 297.3 s with zero skips. TypeScript caught a vehicle name given as a number in the new loader test. After using the named tuner, the five fleet tests and TypeScript passed. The three stored CPU laps, manifest check, WebGPU/WebGL 2 build and both racing catalogue checks passed.

The sections below record 0.11.0.

## Final gameplay receipts at `73f908a8`

Measured locally on November 22, 2026 UTC, after merging gameplay `73f908a8087b` into `racing/contract` at `db89d465`. The lead reported **352/352 template tests** at this gameplay revision.

| Receipt | Result | Evidence |
|---|---|---|
| Film | Two 30.00 s films at 30 fps. Each covers the three-course cup, the truss crossing and the points podium. | [Landscape](listing/trailer-landscape.mp4) · [Portrait](listing/trailer-portrait.mp4) · [Frame and sound checks](trailer-report.json) |
| Shader | Pass. 30/30 distinct WGSL texts in 22 games matched the 74-text city set. 25 were shared by all games. 0 rejected, 0 page errors. | [Per-game hashes and city reference](evidence/shaders/report.json) |
| Heap | 783.7 MiB sampled in 60.05 s. Retained +1,474,496 B cold and +627,408 B warm. Ten-minute change +4.77 MiB. | [Allocation profile and minute samples](evidence/perf/heap-final.json) |
| Performance | 12/12 triangle ceilings, 12/12 cadence targets, 0/12 same-grid resource checks and 12/12 five-restart series passed. 0/12 rows met every condition. | [Five-minute performance gate](#five-minute-performance-gate) |

**Ordinary play.** Smoke passed in 289.6 s. Keyboard input reached 11 results, four cup podiums and two single-race replays across the default, the three examples and both extremes of all 15 switches. Twelve phone journeys steered, braked and accelerated again. A seventh game displayed the creator’s palette, hero and logo. The desktop journeys shortened the races and advanced Chrome’s clock. The nine race pictures showed distinct vehicles, courses and HUDs at all three sizes. Two further races ran through to results. The saved three-lap default on WebGPU emitted **zero** “Draw with an index count of 0” warnings (95 initial draws). The all-off canyon with WebGPU removed used WebGL 2 (32 initial draws). Neither reported a page error. [Smoke and renderer receipts](evidence/smoke-final.json)

**Film.** The generated seed-173 game supplied the preview director, CPU racers, three stored courses and pre-mute sound mix. The director advanced through the opening, race cuts, finish, cup podium and closing title without a Play click. The capture uses the game’s listing title in place of the opening menu and inserts a five-second second-course truss crossing with its own audio at 15 s. The local host fixture stayed in preview for the director. Frame-cadence checks saw no loading card, pause sheet, game menu or touch controls in either delivered take. Both complete movies decoded, and the first and last frames and contact sheets showed the opening grid and final trophy with the title. [Landscape frames](listing/trailer-landscape-contact-sheet.png) · [Portrait frames](listing/trailer-portrait-contact-sheet.png)

| Film | Size | Pictures / distinct | Video / audio length | Mean game audio | Still seconds | Capture time |
|---|---:|---:|---:|---:|---:|---:|
| Landscape | 960×540 | 900 / 899 | 30.00 / 30.00 s | -16.1 dB | 0 | 53.87 s |
| Portrait | 540×960 | 900 / 894 | 30.00 / 29.92 s | -16.5 dB | 0 | 53.74 s |

The two local captures took 1.79× the combined playing time against the 1× target. The standard maintainer command and private hosting remain separate delivery checks.

To repeat these seed-173 takes, generate the saved config with `--no-trailer --out <game>`. From the template, run `node scripts/local-film.mjs <game> landscape`, then the same command with `portrait`. The CLI on PATH must include its browser screencast recorder. Run `npm run trailer:check -- --project <game>` to decode and check the attached files.

## Collected heap over ten minutes

Chrome 157.0.8103.80, desktop WebGPU, seed 173. The 32 KiB V8 sampler included objects later collected. 783.7 MiB sampled in 60.05 s. Retained +1,474,496 B cold and +627,408 B warm. Ten-minute change +4.77 MiB. A fresh grid on the same page separated the two minute-long windows. The warm minute also opened the ten-minute drive. [Allocation profile and forced collections](evidence/perf/heap-final.json)

| Minute | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Collected MiB | 20.07 | 20.67 | 20.67 | 21.95 | 22.17 | 22.29 | 22.36 | 23.50 | 23.57 | 23.62 | 24.84 |
| Course | 1 | 1 | 1 | 2 | 2 | 2 | 2 | 3 | 3 | 3 | 1 |

The least-squares slope was +0.43 MiB/min across all eleven collections. Geometry count went from 86 to 89 and textures from 8 to 8. The series rose in steps on entering courses two and three and again on returning to course one. Values on course three stayed within 0.13 MiB for three consecutive samples. The ten-minute window shows an upward slope without a sustained plateau. It does not establish how the heap behaves over additional cups.

## Five-minute performance gate

Mac Studio, Apple M1 Max, 64 GiB RAM, Chrome 157.0.8103.80, WebGPU. Each case ran for five real minutes. Desktop used 1920×1080 at 60 fps. The phone tier used 1280×720 at 30 fps with 4× CPU throttling on the same Mac. Triangle ceilings are 600,000 and 300,000 respectively. Peak triangles and draw calls are independent maxima. [Historical measurements](https://github.com/playdrop-ai/playdrop-templates/blob/99026aa6d/apps/templates/gameplay_track_racing/evidence/perf/report.json)

| Place | Desktop peak triangles / draws | Phone peak triangles / draws |
|---|---:|---:|
| Circuit | 367,058 / 190 | 285,796 / 168 |
| Coast | 268,480 / 121 | 210,195 / 91 |
| Neon | 290,018 / 135 | 224,033 / 108 |
| Alpine | 402,117 / 147 | 296,056 / 133 |
| Volcano | 261,689 / 158 | 214,100 / 136 |
| Canyon | 395,374 / 182 | 289,166 / 158 |

| Place | Tier | Fixed step median / p95 ms | Scene frame median / p95 ms | FPS | On time | Load mean / peak | Page MiB | Same-grid heap Δ B | Geometry / texture Δ | Five restarts flat |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Circuit | desktop | 0.050 / 0.110 | 16.67 / 16.67 | 59.95 | 99.99% | 35.56 / 51.83 | 103.61 | +4,554,360 | +2 / +0 | Yes |
| Circuit | phone | 0.020 / 0.590 | 33.33 / 33.34 | 29.89 | 99.97% | 52.64 / 75.96 | 90.66 | +4,433,008 | +4 / +0 | Yes |
| Coast | desktop | 0.040 / 0.070 | 16.67 / 16.67 | 60.01 | 100.00% | 16.57 / 24.07 | 78.66 | +1,523,616 | +1 / +0 | Yes |
| Coast | phone | 0.015 / 0.470 | 33.33 / 33.34 | 29.99 | 99.96% | 24.37 / 42.41 | 73.46 | +3,477,196 | +6 / +0 | Yes |
| Neon | desktop | 0.050 / 0.085 | 16.67 / 16.67 | 59.86 | 99.97% | 106.59 / 169.58 | 148.73 | +6,110,856 | -16 / +0 | Yes |
| Neon | phone | 0.025 / 0.635 | 33.33 / 33.34 | 29.71 | 99.90% | 27.60 / 48.20 | 119.43 | +5,437,352 | -18 / +0 | Yes |
| Alpine | desktop | 0.045 / 0.090 | 16.67 / 16.67 | 59.95 | 99.99% | 18.17 / 27.38 | 105.06 | +3,847,204 | +8 / +0 | Yes |
| Alpine | phone | 0.015 / 0.550 | 33.33 / 33.34 | 29.90 | 99.98% | 29.70 / 38.71 | 90.16 | +3,837,328 | +7 / +0 | Yes |
| Volcano | desktop | 0.050 / 0.110 | 16.67 / 16.67 | 60.01 | 100.00% | 28.49 / 73.74 | 70.85 | +3,846,796 | +11 / +0 | Yes |
| Volcano | phone | 0.020 / 0.600 | 33.33 / 33.34 | 30.00 | 99.99% | 66.90 / 79.38 | 69.47 | +3,769,512 | +12 / +0 | Yes |
| Canyon | desktop | 0.050 / 0.080 | 16.67 / 16.67 | 59.94 | 99.99% | 43.96 / 65.50 | 112.42 | +4,463,744 | +0 / +0 | Yes |
| Canyon | phone | 0.020 / 0.600 | 33.33 / 33.34 | 29.91 | 99.98% | 42.99 / 67.10 | 88.66 | +4,316,124 | +3 / +0 | Yes |

Fixed-step time measures one 120 Hz Race.step call. Scene frame time measures the interval between consecutive rendered scene timestamps. Percentiles use nearest rank. OS load varied during the measurements. Each tier ran alone within this gate. The gate requires at least 95% of frames within 16.9 ms on desktop or 33.5 ms on the phone tier, and observed FPS within the target band. Phone page estimates exclude graphics-driver memory.

Desktop held 60 fps and the emulated phone held 30 fps in all six places under the measured load. Mean one-minute OS load per run ranged from 16.57 to 106.59, with a peak of 169.58.

12/12 triangle ceilings, 12/12 cadence targets, 0/12 same-grid resource checks and 12/12 five-restart series passed. 0/12 rows met every condition. Phone page estimates were 69.47–119.43 MiB against 1 GB. The five-minute same-grid check allows the larger of 1 MiB and 5% collected heap growth and requires geometry and texture counts to match. Heap deltas ranged from +1,523,616 to +6,110,856 B. The independent eight-car simulation benchmark measured 33.3 µs per step against a 400 µs limit. 12/12 rows exceeded the heap allowance, 11/12 changed geometry count and 0/12 changed texture count. Alpine phone peaked at 296,056 triangles against 300,000. The earlier head reached 303,114.

## Repository tests

The detached full checkout at `f76efa4f` passed 281 root tests with two opt-in skips and passed all 74 demand tests. Both full-suite commands passed on their first run, with zero failures. [Commands, counts and durations](evidence/repository-tests.md)

The 0.11.0 review recorded outstanding resource, creator-export and hosted checks. [Historical review](https://github.com/playdrop-ai/playdrop-templates/blob/28f74ac44/apps/templates/gameplay_track_racing/VALIDATION.md#what-still-needs-verification)

## Earlier gameplay at `0d137af1`

The game, seed and stored courses in these local receipts come from `0d137af1858c` on November 22, 2026 UTC. The lead reported **329/329** template tests at that revision. The lead subsequently marked `73f908a8` code-final and reported 352/352 template tests there. The final-head receipts above supersede these measurements.

| Receipt | Result at `0d137af1` | Evidence |
|---|---|---|
| Film | Two 30.00 s H.264 films of the eight-kart cup. Both include the second course’s truss, the last course and the cup podium. | [Landscape](https://github.com/playdrop-ai/playdrop-templates/blob/3695fcc7/apps/templates/gameplay_track_racing/listing/trailer-landscape.mp4) · [Portrait](https://github.com/playdrop-ai/playdrop-templates/blob/3695fcc7/apps/templates/gameplay_track_racing/listing/trailer-portrait.mp4) · [Capture details](https://github.com/playdrop-ai/playdrop-templates/blob/3695fcc7/apps/templates/gameplay_track_racing/trailer-report.json) |
| Shader | Pass. All 30 distinct WGSL texts in 22 generated games matched the city’s 74-text set. The games shared 25 texts. Zero exceptions used, zero rejections and zero page errors. | [Exact-text hashes and all cases](https://github.com/playdrop-ai/playdrop-templates/blob/3695fcc7/apps/templates/gameplay_track_racing/evidence/shaders/report.json) |
| Heap | 770.2 MiB sampled per cold 60 s, retained +1,851,272 B cold / +525,648 B warm. Ten-minute change +4.91 MiB. | [Cold and warm profile and ten-minute samples](https://github.com/playdrop-ai/playdrop-templates/blob/3695fcc7/apps/templates/gameplay_track_racing/evidence/perf/heap-final.json) |
| Performance | 11/12 triangle budgets, 12/12 cadence targets, 0/12 same-grid resource checks and 12/12 five-restart series passed. 0/12 rows passed every condition. | [Frame times and resources](#five-minute-performance-at-0d137af1) |

**Ordinary play.** The complete smoke passed in 175.7 s. Six generated games covered the default, three profiles/examples and all fifteen switches on and off. Desktop reached 11 results, four podiums and two replays. Twelve phone journeys steered, braked and regained speed. A seventh game checked the creator’s hero, logo and palette. Nine example pictures show the car, driver and HUD in all three aspect ratios. The desktop smoke advances Chrome’s clock and shortens races. In two additional complete races, the saved three-lap default emitted **zero** “Draw with an index count of 0” warnings (95 initial draws), and the WebGL 2 all-off canyon reached results (32 initial draws). Neither reported a page error. The first smoke attempt read the logo’s empty alt attribute. Using the name exposed through `aria-labelledby` fixed the probe. [Smoke receipt](https://github.com/playdrop-ai/playdrop-templates/blob/3695fcc7/apps/templates/gameplay_track_racing/evidence/smoke-final.json)

**Film.** Landscape is 960×540, 900 distinct pictures and −15.7 dB mean. Portrait is 540×960, 899 distinct pictures and −15.9 dB. Both decoded all 900 frames at 30 fps with zero detected still seconds. Picture and container are exactly 30.00 s on each. Audio is 30.00 s and 29.92 s respectively. Processing took 52.76 s and 52.15 s (1.76× and 1.74× the playing time against the owner’s 1× target). The retained cuts show the title on the first grid, racing without a menu, the second course’s red truss at 15–20 s, the third finish and the points podium. The last picture carries the title. [Landscape frames](https://github.com/playdrop-ai/playdrop-templates/blob/3695fcc7/apps/templates/gameplay_track_racing/listing/trailer-landscape-contact-sheet.png) · [Portrait frames](https://github.com/playdrop-ai/playdrop-templates/blob/3695fcc7/apps/templates/gameplay_track_racing/listing/trailer-portrait-contact-sheet.png)

The standard maintainer command stopped before recording because the new slug was unregistered. The local review script used the CLI’s browser recorder, the game’s real pre-mute mix, CPU simulation and preview director. It advanced the stalled title via Play, masked the native race UI, supplied the middle-course shot and timed the closing title over the live podium. In an unmasked diagnostic, the third-course loading screen visibly covered the take from 19.9441 to 20.5592 s. Frame 601 (20.0333 s) is in the contract notes with the handoff to Core. Neither delivered film shows this card. The stock director and hosted workflow still need their own successful take.

### Earlier ten-minute heap

Chrome 157.0.8103.80, seed 173, desktop WebGPU. The 32 KiB V8 sampler included objects later collected. The cold race allocated an estimated **770.2 MiB in 60.01 s**. Forced-GC retained growth was **+1,851,272 B cold** (19,527,968 → 21,379,240 B) and **+525,648 B warm** (21,114,124 → 21,639,772 B). A fresh grid on the same page separated the two windows. The largest attributed cold allocations were Three.js Matrix4.decompose (78.0 MiB), the WebGPU draw path (42.8 MiB) and stepCar (33.3 MiB).

The warm minute began one uninterrupted ten-minute cup drive. Collected heap in MiB at minute 0 through 10 was **20.14, 20.64, 20.63, 21.89, 22.18, 22.20, 22.37, 23.68, 23.65, 23.62, 25.04**. Course numbers at those samples were 1/1/1/2/2/2/2/3/3/3/1. Net change was +4.91 MiB and the least-squares slope was +0.45 MiB/min. The series rose in steps at course loads. Heap remained near 23.6 MiB for three consecutive samples on course three, then rose to 25.04 MiB when the next cup returned to course one. The ten-minute run shows an upward slope without a sustained plateau. Textures stayed at eight. Geometry counts went from 87 at the start to 89 on return. [Per-minute driving and allocations](https://github.com/playdrop-ai/playdrop-templates/blob/3695fcc7/apps/templates/gameplay_track_racing/evidence/perf/heap-final.json)

### Five-minute performance at 0d137af1

November 22, 2026. Apple M1 Max, Chrome 157.0.8103.80, WebGPU. Each case drove for five real minutes. Desktop used 1920×1080 at 60 fps. The emulated phone used 1280×720 at 30 fps with 4× CPU throttle. The six-place matrix uses the full canyon grid with hazards. The all-off canyon was driven in smoke. Triangle ceilings are 600,000 desktop and 300,000 phone. Each geometry column reports independent maxima. [Raw frame, load and restart measurements](https://github.com/playdrop-ai/playdrop-templates/blob/3695fcc7/apps/templates/gameplay_track_racing/evidence/perf/report.json)

| Place and game | Desktop triangles / draws | Phone triangles / draws |
|---|---:|---:|
| Circuit · default | 369,792 / 179 | 281,648 / 163 |
| Coast · circuit-race | 266,125 / 121 | 204,088 / 91 |
| Neon · hover-league | 283,866 / 130 | 226,051 / 108 |
| Alpine · kart-party | 395,262 / 143 | 303,114 / 136 |
| Volcano · all-on | 271,309 / 143 | 213,444 / 132 |
| Canyon · canyon-grid | 396,877 / 177 | 289,080 / 155 |

| Place | Tier | Fixed step median / p95 ms | Scene frame median / p95 ms | FPS | On time | Load mean / peak | Page MiB | Same-grid heap Δ B | Geometry / texture Δ | Five restarts flat |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Circuit | desktop | 0.050 / 0.095 | 16.67 / 16.67 | 59.95 | 99.99% | 55.98 / 104.27 | 111.23 | +4,282,168 | +2 / +0 | Yes |
| Circuit | phone | 0.015 / 0.400 | 33.33 / 33.34 | 29.92 | 99.98% | 27.26 / 44.92 | 90.04 | +4,440,260 | +4 / +0 | Yes |
| Coast | desktop | 0.045 / 0.150 | 16.67 / 16.67 | 60.00 | 100.00% | 24.03 / 35.08 | 79.09 | +1,487,936 | +1 / +0 | Yes |
| Coast | phone | 0.015 / 0.315 | 33.33 / 33.34 | 30.00 | 99.99% | 25.49 / 33.83 | 72.07 | +3,547,292 | +4 / +0 | Yes |
| Neon | desktop | 0.055 / 0.085 | 16.67 / 16.67 | 59.87 | 99.97% | 49.57 / 151.42 | 140.77 | +5,813,660 | -16 / +0 | Yes |
| Neon | phone | 0.025 / 0.620 | 33.33 / 33.34 | 29.74 | 99.92% | 88.08 / 165.14 | 119.37 | +6,003,532 | -18 / +0 | Yes |
| Alpine | desktop | 0.045 / 0.110 | 16.67 / 16.67 | 59.96 | 99.99% | 38.53 / 56.69 | 105.12 | +4,262,028 | +7 / +0 | Yes |
| Alpine | phone | 0.015 / 0.395 | 33.33 / 33.34 | 29.92 | 99.98% | 28.32 / 33.67 | 90.18 | +3,801,024 | +7 / +0 | Yes |
| Volcano | desktop | 0.045 / 0.145 | 16.67 / 16.67 | 60.00 | 100.00% | 26.71 / 40.60 | 71.00 | +3,850,652 | +12 / +0 | Yes |
| Volcano | phone | 0.015 / 0.435 | 33.33 / 33.34 | 30.00 | 100.00% | 35.53 / 64.54 | 69.30 | +3,715,380 | +12 / +0 | Yes |
| Canyon | desktop | 0.055 / 0.105 | 16.67 / 16.67 | 59.95 | 99.99% | 74.54 / 150.69 | 104.57 | +3,995,864 | +0 / +0 | Yes |
| Canyon | phone | 0.020 / 0.540 | 33.33 / 33.34 | 29.91 | 99.98% | 29.20 / 40.67 | 88.20 | +3,463,544 | +1 / +0 | Yes |

A fixed step times one 120 Hz Race.step call. Frame time is the interval between rendered scene timestamps. Median and p95 use the nearest rank. The cadence gate requires 95% of frames within 16.9/33.5 ms and observed FPS in the gate’s target band. Load is the one-minute OS load average sampled throughout each run. These are observed Chrome results. Other worktrees resumed testing during this round. GPU scan-out, phone battery and physical display pacing remain unmeasured.

Desktop held the 60 fps target and the emulated phone held 30 fps in all six places. Mean host load ranged from 24.03 to 88.08, with a peak of 165.14. This run records actual observed cadence under that load. This earlier run did not establish idle-host timing.

11/12 triangle budgets, 12/12 cadence targets, 0/12 same-grid resource checks and 12/12 five-restart series passed. 0/12 rows passed every condition. Alpine on phone exceeded its ceiling by 3,114 triangles at 281.60 s in race 2 (racing, 90 km/h, 136 draws at that frame). The busiest triangle count was 396,877 in canyon on desktop. 6/6 phone rows met the 1 GB page budget (69.30–119.37 MiB). The independent eight-car simulation benchmark took 32.9 µs median against a 400 µs limit. The same-grid resource check allows the larger of 1 MiB and 5% collected heap growth and requires matching geometry and texture counts. Collected grid heap changed by +1,487,936 to +6,003,532 B. 12/12 exceeded its allowance, 11/12 changed geometry count and 0/12 changed texture count. Phone page memory excludes the graphics driver.

## Previous integrated revisions

The previous integrated gameplay revision was `55a0dddb` (November 22, 2026 UTC). The manifest and CLI schema expose **15 switches**. The default enables driving assist. The three stored courses at seeds 17031–17033 matched the editable generator and passed their CPU laps. TypeScript passed. The vendored kits matched their repository sources.

At `548c9553`, which has the same game code, **36 of 36** tests passed across `cars-audio`, `cars-fx-switches`, `detail-budget`, `sim-assist-level`, `sim-elimination`, `sim-cup` and `net-items`. These Node tests exercise the desktop detail budgets, adaptive assist, knockout order, audio cues, item awards, pose limits on remote finishes and whole shared-state checks. They use simulated inputs and audio. The code and CSS line count including JSON is 23,143/26,000 in `src/` and 3,902/6,000 in `trackgen/`, excluding synchronized `src/kit3d` and `src/packs` from the game count.

At `693ab2ae`, all **26 generation tests** passed. An exported seed-zero game rebuilt in place after relocation. Its config, catalogue, stored tracks and every runtime file matched the original bytes. The JS bundles carried the complete, named fflate notice and excluded the old prefetch entry. A five-track game declared five boards and a challenge on the first. Rebuilding it with leaderboards off removed both declarations. An old grip-only config generated a four-track Grand Prix.

At `aeef569d`, both full repository suites passed in the detached checkout. Root passed 281 with two opt-in skips. Demand passed all 74. On the integrated baseline, Demand daily’s fake version lookup failed once and passed both retries. [All suite counts and failure owner](evidence/repository-tests.md)

## Hive rename handoff

The lead’s patch replaces the old catalogue entry at `wiki/templates.md:36`. It passes `git apply --check` on Hive `ef738f55` with the existing local sentence about the tropical harbour and neon city. Applying the patch is still with the lead.

The platform working tree at `76fdcd24e9` contained 220 old-name occurrences on 172 lines in 45 files, 12 tracked. The Hive wiki had four occurrences on four lines in two files. The inventory in the contract notes lists every path and line. The final track-kit gallery and README use the current directory.

| Contract notes handoff | SHA-256 |
|---|---|
| `for-lead.diff` | `abcaaeaf094cc1c99024bb1d3eb4b19abd3a8ec82a939373b5909d40a2c70e1b` |
| `old-name-references.md` | `63f990ac4a8beaaa81a8347913e0c7fdddb656d28e00d694d9282b93bac230a5` |

## Earlier measurements

| Revision or receipt | What was measured |
|---|---|
| Round-six game based on `3f65bf95`, smoke receipt `d8ff2d5e` | Six game configs reached 11 finishes, four cup podiums, two single-race replays and 12 touch journeys in 250.2 s. A seventh game showed custom palette, hero and logo. The switch matrix then had 14 switches. Smoke used a shortened race and accelerated desktop clock. |
| `3f65bf95` and regenerated default `382bc697` | In the first minute, V8 sampled 687.1 and 664.4 MiB of allocations respectively. On the regenerated default the collected heap grew 1,271,804 B in the first minute and 309,996 B in the warm minute. [Heap samples](evidence/perf/heap-r6.md) |
| `447d347e` and `0efb54c7` | Round-six shader tests recorded 32 texts in 22 games. Three came from the title banner and volcanic ash. The coast and volcano ghost cases finished and saved a lap. [Round-six shader analysis](evidence/shaders/shaders-by-stream.md) |
| Tracks receipt `638b2c39` | After the banner, ash and billboard changes, all 30 distinct shader texts in 22 generated games matched the city allowlist. Zero rejected. This run preceded the integrated gameplay revision above. [Tracks shader report](https://github.com/playdrop-ai/playdrop-templates/blob/638b2c39/apps/templates/gameplay_track_racing/evidence/shaders/report.json) |
| Round-six receipts `6aa36e8b` and `0efb54c7` | Local pages shared knockout and standings. Saved and challenge ghosts deviated by at most 2.19 m and 2.26 m on the driven lap. WebGL 2 reached results. A simulated SDK controller drove, paused and resumed. |
| Round-six validation record `533b9c6e` | The local CLI project validator accepted the template, regenerated default, three examples and the creator guide’s second game with installed dependencies. It reported the optional format-script advisory. |
| `f731726a` plus the isolated capture patch listed in the receipt | Two earlier default films had 900 distinct frames each over 30 seconds with game audio. They show the earlier game. [Film receipt](evidence/trailer/default-film.json) |

## Earlier five-minute performance gate

Round-six gameplay based on `3f65bf95`, generated default and examples from `382bc697`, matrix recorded in `533b9c6e`. The report records the machine and settings but no per-row Git revision. Apple M1 Max, Chrome 157.0.8103.80, November 22, 2026. Each row used five real minutes of keyboard driving on WebGPU. Desktop used 1920×1080 at 60 fps. The emulated phone used 1280×720 at 30 fps and 4× CPU throttling. The ceilings are 600,000 and 300,000 triangles. Draw calls and triangles are independent maxima. Canyon has both an empty grid with every switch off and a full grid with hazards.

| Place and game | Desktop triangles / draws | Phone triangles / draws |
|---|---:|---:|
| Circuit · default | 356,256 / 120 | 268,259 / 97 |
| Coast · circuit-race | 285,337 / 131 | 231,236 / 99 |
| Neon · hover-league | 252,035 / 129 | 196,078 / 108 |
| Alpine · kart-party | 391,646 / 142 | 288,658 / 119 |
| Volcano · all-on | 193,106 / 117 | 149,878 / 96 |
| Canyon · all-off | 319,459 / 54 | 259,047 / 55 |
| Canyon · canyon-grid | 369,793 / 121 | 275,334 / 98 |

The frame target is 95% on time. Host load above 3 suspends that judgment. Page memory excludes the graphics driver. The same-grid resource check allows a collected heap increase up to the greater of 1 MiB and 5% of baseline and requires unchanged geometry and texture counts. Each of five further restarts is compared with the post-drive grid. The CPU times measure simulation and render submission, excluding GPU execution.

| Game | Tier | On time | Peak load | CPU sim / render ms | Page MiB | Heap change B | Geometry / texture change | Five restarts flat | Five-minute gate |
|---|---|---:|---:|---:|---:|---:|---:|---|---|
| default | desktop | 100.0% | 137.90 | 0.07 / 1.08 | 102.08 | +3,276,924 | +3 / +0 | Yes | Fail |
| default | phone | 100.0% | 40.85 | 0.32 / 4.63 | 81.74 | +3,217,960 | +2 / +0 | Yes | Fail |
| circuit-race | desktop | 100.0% | 113.94 | 0.07 / 1.24 | 71.94 | +1,651,796 | +1 / +0 | Yes | Fail |
| circuit-race | phone | 99.9% | 125.90 | 0.31 / 5.79 | 72.99 | +3,925,444 | +0 / +0 | Yes | Fail |
| hover-league | desktop | 100.0% | 198.21 | 0.08 / 1.13 | 92.55 | +4,389,180 | -6 / +0 | Yes | Fail |
| hover-league | phone | 100.0% | 144.30 | 0.46 / 5.61 | 75.77 | +3,770,224 | -5 / +0 | Yes | Fail |
| kart-party | desktop | 100.0% | 258.88 | 0.08 / 1.16 | 98.85 | +3,629,388 | +1 / +0 | Yes | Fail |
| kart-party | phone | 100.0% | 250.78 | 0.34 / 5.33 | 83.45 | +2,918,432 | +0 / +0 | Yes | Fail |
| all-on | desktop | 100.0% | 92.48 | 0.09 / 1.15 | 61.37 | +3,429,176 | +10 / +0 | Yes | Fail |
| all-on | phone | 100.0% | 80.39 | 0.42 / 5.12 | 56.80 | +3,759,476 | +10 / +0 | Yes | Fail |
| all-off | desktop | 100.0% | 149.87 | 0.03 / 0.63 | 57.00 | +1,314,644 | +0 / +0 | Yes | Fail |
| all-off | phone | 100.0% | 220.75 | 0.07 / 2.77 | 53.41 | +1,450,496 | +0 / +0 | Yes | Fail |
| canyon-grid | desktop | 100.0% | 208.85 | 0.09 / 1.22 | 96.85 | +3,249,800 | +3 / +0 | Yes | Fail |
| canyon-grid | phone | 100.0% | 97.59 | 0.42 / 4.58 | 81.88 | +3,452,216 | +3 / +0 | Yes | Fail |

14/14 rows met the triangle ceiling. 7/7 phone rows used less than 1 GB of measured page memory. 14/14 stayed flat over five consecutive restarts. 0/14 stayed within the same-grid resource allowance across five minutes. The full gate passed 0/14 rows. Host load allowed a frame-cadence judgment in 0/14.

All fourteen five-minute rows exceeded the collected heap allowance, with increases of 1,314,644 to 4,389,180 bytes. The overall triangle peak came in the alpine cup’s second race at 190.56 s and 90 km/h.

[Historical per-row samples, peak frames and renderer resources](https://github.com/playdrop-ai/playdrop-templates/blob/533b9c6e/apps/templates/gameplay_track_racing/evidence/perf/report.json)
