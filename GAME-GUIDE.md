# Nitro Circuit Legends
Track Racing Template. Profile circuit-race, mode default.

## Switches
- `party` off — Race online in a private party of two to four players.
- `localParty` off — Let two to four people race on the same desktop screen.
- `rivals` on — Fill empty grid seats with computer drivers. Set params.cpuSkill to easy, normal or hard. Set params.grid up to 8 racers including you.
- `drift` on — Hold a slide through a corner to charge an exit burst.
- `boostPads` on — Cross a marked strip to accelerate.
- `items` off — Drive through a box to collect an item, then use it during the race.
- `nitro` on — Spend boost earned from a drift burst, slipstream or pad.
- `cup` off — Score points across tracks. With the cup off, you race one track. Your saved params.races takes effect when you turn the cup on.
- `minimap` on — Show the course outline and every racer.
- `leaderboard` on — Save your best time and challenge a friend through PlayDrop.
- `elimination` off — At the end of every lap but the last, the racer in last place is out, down to two; the final lap is a race to the line.
- `ghost` off — In solo play, race a faded car after saving a lap on this course or opening a challenge that carries one.
- `hazards` off — Add course obstacles that can spin, slow or push a racer.
- `music` on — Play the built-in race score over the engines. The interface style selects the score. Music rises on the final lap.
- `assist` on — Ease steering and throttle near a road edge or barrier. Help fades as a driver times the start, brakes and drifts. It returns when they run off the road or hit a barrier.
- `garage` off — Choose a vehicle and finish for solo races or an online party seat. In split screen the first player uses the device choice.
- `reviewPush` on — Ask once per player for a PlayDrop review when the first race they finish shows its results, alone on that screen. Never before or during a race.
- `socialPush` on — Share result and Race friends (party invite) on the race results, and the friend time Challenge. Off hides them; times still post to the leaderboard.
- `monetizationPush` on — On the race results: an interstitial between races at most every 2.5 minutes, an optional rewarded turbo start and a 2-credit turbo pack for the next race (unranked). Race again stays free.

## Numbers you can tune
- `params.laps` — Laps per race, 3 (range 1–9, step 1)
- `params.grid` — Total grid size, 8 racers (range 2–8, step 1)
- `params.races` — Cup tracks (one race when cup is off), 1 (range 1–5, step 1)
`node generate.mjs --set params.laps=3`

## Premade follow-ups
- Drive a supercar in solo races — `node generate.mjs --follow-up road-supercar`
- Choose and customise a road car in the garage — `node generate.mjs --follow-up choose-a-car`
- Customise my vehicle in the garage — `node generate.mjs --follow-up custom-garage`
- Build a longer coastal circuit — `node generate.mjs --follow-up coastal-circuit`
- Use a motorsport timing tower — `node generate.mjs --follow-up broadcast-hud`
- Make the rivals harder — `node generate.mjs --follow-up harder-rivals`
- Race a three-course championship — `node generate.mjs --follow-up three-course-cup`
- Drive from the cockpit — `node generate.mjs --follow-up cockpit-view`
- Spend nitro on the straights — `node generate.mjs --follow-up manual-nitro`
- Race friends in split screen — `node generate.mjs --follow-up split-screen`

## Add content
Recipes for bigger changes (car looks, a track picker, drift points, a career): EXTEND.md. Set params.carClass and params.playerVehicle for an existing body. Detail: models in src/packs/vehicles-kit/, bodies in src/cars/classes.json. Set params.environment for scenery, skin.style and skin.paletteId for the HUD. Add tracks in trackgen/, scenery in src/world/ and music in src/audio/music.ts.
Bind art with `skin.images` (hero, logo, billboard). Paths are relative to the config; bound copies go in `assets/skin/`.

## Verify
`npm run validate`

In-place regeneration keeps editable source and rebuilds generated files. Follow-up commands refuse before overwriting edits.
