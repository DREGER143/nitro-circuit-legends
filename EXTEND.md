# Extend this racing game

Recipes for the changes creators ask for most. Each copies a pattern that already works here. Run commands in the game
folder. After a code edit, rebuild with `node generate.mjs --config game.config.json` and check with `npm run validate`.
Play one input from load (tap the grid or press Play): the race must start, and the console must show no errors.
Effort is for an agent at medium effort.

## Car choice and looks (minutes to 2 hours)
- Premades: `node generate.mjs --follow-up custom-garage` adds Garage to the title screen for the current class;
  `--follow-up choose-a-car` also switches to the nine road cars. Players turn the car on the stand and pick body,
  pattern (none, band, twinStripes, rally, split, chequer, flames, bolt, dots), wheels (12 styles) and rim colour
  (8); hovercraft pick a glow colour. Paint and race number follow the seat. Choices are saved on the device.
- Fixed body: `--set params.carClass=regular --set params.playerVehicle=supercar` (bodies per class in `CREATOR.md`).
- More look fields: the vehicle pack also has spoiler (none, lip, wing, tall), tint (clear, smoke, dark, limo),
  roof and words. Add the field to `GarageChoice`, `garageOptions` and `garageFields` in `src/cars/garage-choice.ts`,
  add its row in `src/ui/garage.ts`, and pass it in `seatFinish` (`src/cars/view.ts`), where the look is built.
  Party peers check the fields too, so update both sides together. About 1-2 hours.
- A new body: copy a variant in `src/cars/classes.json` and its model in `src/packs/vehicles-kit/`. Handling and
  collision stay per class, so lap times are unchanged.

## A track picker (2-4 hours)
- Courses are generated at build into `assets/tracks/race-N.json`. Today the build writes one course unless the cup
  is on (`generate.mjs`, the line `request.params.races = config.features.cup ? ...`).
1. Let the build write `params.races` courses (1-5) without the cup, or start from `--follow-up three-course-cup`.
2. Add a Track button beside Garage on the title screen (`src/ui/screens.ts`, the `button('garage', ...)` line) that
   cycles `setTrack(i)` in `src/main.ts`. `showDestination(i)` already previews the chosen course.
3. Each course has its own time board, chosen by its fingerprint: keep it; read a board only after a finished race.
- Scenery per course: `params.environment` (circuit, coast, canyon, neon, alpine, volcano), `params.length`,
  `params.layout`, `params.elevation`; `coastal-circuit` is a premade.

## Points for drifting (half a day)
- Pattern: every drift ends in `endDrift` (`src/sim/car.ts`), which pushes a `driftBurst` moment with the seat and tier.
  Moments reach the HUD through `src/ui/moments.ts`. Results and points are set in `src/sim/race.ts` (`this.results`).
1. Add a score per seat: on each `driftBurst`, add tier x drift seconds (read `c.driftTime` before it resets).
2. Show the running score in the HUD (`src/ui/hud.ts`) and on the results (`src/ui/result-summary.ts`).
3. For a drift-score race, sort results by score instead of time. That is a new rule: give it its own board key
   (`rules-key.mjs`), keep the published time boards, and submit the score at the finish before reading the board.
- Drift must stay on (`features.drift`); `manual-nitro` lets players store the bursts.

## A simple career on top of the cup (half a day to a day)
- Pattern: the cup (`src/sim/cup.ts`, points table `POINTS` in `src/sim/race.ts`) already runs 1-5 courses and a podium.
  `--follow-up three-course-cup` turns it on. Device saves use `readDevice` and `writeDevice` (`src/device-storage.ts`).
1. Save the finished cup (position, points, and an optional prize such as coins) with `writeDevice`.
2. On the title screen, show the next event: the same courses with harder rivals (`params.cpuSkill` easy, normal,
   hard), more laps or a new class unlocked in the garage.
3. A pay-per-race team or upgrades are new rules: keep them off the time boards (unranked, or their own board key).
- Party play: each friend brings their saved garage choice; career progress stays per device.

## Other common asks
- Harder or easier rivals: `harder-rivals`, or `--set params.cpuSkill=easy`. Speed: `--set params.speed=relaxed`.
- Cockpit view: `cockpit-view`. Couch play: `split-screen`. Nitro: `manual-nitro`. Timing tower HUD: `broadcast-hud`.
- Menu look: `skin.style` and `skin.paletteId`; logo and billboard art with `skin.images`.
