# Make a track racing game

A player presses **Play**, steers into the first corner and races to the flag. Hold a drift through a bend and release it when the sparks change colour. The default is a single eight-kart race on a park circuit. Start from one of the three [example configs](examples) to change the race.

## Generate a game

From the template with its dependencies installed, run the following commands. The first checks the config without writing files. The second writes a playable project to a new folder.

```sh
node generate.mjs --config examples/circuit-race.game.json --check
node generate.mjs --config examples/circuit-race.game.json --out ../my-coast-race --no-trailer
```

Serve the generated `dist/` over HTTP. A keyboard player steers and drives with the arrow keys, drifts with Space, uses an item with E and spends nitro with Q. Touch applies throttle automatically. Drag sideways on the left to steer and use the buttons on the right. A standard controller uses the left stick to steer.

## Edit and rebuild

Make a second game in a new folder. This example changes a gentle coastal time challenge into a short mountain knockout. Paste this complete JSON into `mountain.game.json` beside the template's generator.

```json
{
  "profile": "kart-party",
  "seed": 275,
  "params": { "environment": "alpine", "layout": "technical", "length": "short", "elevation": "rolling", "laps": 3 },
  "features": { "cup": false, "elimination": true, "hazards": true },
  "skin": { "style": "arcade", "paletteId": "daylight" }
}
```

```sh
node generate.mjs --config mountain.game.json --out ../my-mountain-race --no-trailer
```

The two games share seed 275. In the second, the grid is on snow, the karts face tighter turns and the leader’s lap can knock out the last driver. Each project keeps its choices in `game.config.json` and the course in `assets/tracks/race-1.json`. To tune the second game, edit its saved config and run the following from the installed template.

```sh
node generate.mjs --config ../my-mountain-race/game.config.json --out ../my-mountain-race --no-trailer
```

Regeneration replaces the stored courses. After editing a stored course by hand, use `npm run build` in the generated project with dependencies installed. A different seed makes a new course with the same rules. A fresh export starts without the template’s seed-173 listing films. Rebuilding a game preserves its own attached media. `--seed 0` is valid.

## Race settings

Each example in the right column is a complete JSON fragment. Combine fields under the same parent key. Explicit choices override the profile.

| Setting | What to choose | Example config |
|---|---|---|
| Profile | Start with `kart-party` (items), `circuit-race` (regular cars and nitro) or `hover-league` (craft and pads). Omit it for the single park race. | `{"profile":"kart-party"}` |
| Seed | Use an integer from 0 to 2147483647. Fresh generation draws one when omitted. Race two uses the next seed, wrapping to zero. | `{"seed":275}` |
| Car class | Choose how the vehicle steers, slides and takes a hit. `kart`, `regular`, `scifi`. Default `kart`. | `{"params":{"carClass":"kart"}}` |
| Driving camera | Choose `chase` for the view behind the vehicle (default), `cockpit` for the driver’s seat or `both` to let players switch. | `{"params":{"camera":"both"}}` |
| Player vehicle | Choose a body from the selected class or use `auto`. | `{"params":{"carClass":"regular","playerVehicle":"roadster"}}` |
| Environment | Choose the scenery, landmarks and available hazards. `circuit`, `coast`, `canyon`, `neon`, `alpine`, `volcano`. Default `circuit`. | `{"params":{"environment":"circuit"}}` |
| Track length | Set the approximate lap length. `short`, `medium`, `long`. Default `medium`. | `{"params":{"length":"medium"}}` |
| Track layout | Favor sweeping turns, tight turns or a mix. `flowing`, `technical`, `mixed`. Default `mixed`. | `{"params":{"layout":"mixed"}}` |
| Track elevation | Choose how much the road climbs, banks and jumps. `auto`, `gentle`, `rolling`, `wild`. Default `auto`. | `{"params":{"elevation":"auto"}}` |
| Laps | Set laps per race. 1–9. Default `3`. | `{"params":{"laps":3}}` |
| Grid size | Set grid capacity, including people and CPU drivers. 2–8. Default `8`. | `{"params":{"grid":8}}` |
| Race speed | Scale top speed, launch and braking to 80%, 100% or 120%. `relaxed`, `fast`, `extreme`. Default `fast`. | `{"params":{"speed":"fast"}}` |
| Steering response | How quickly your car answers keys, stick and touch. `quick` turns in sooner than 0.16.0, `classic` keeps the 0.16.0 steering, `sharp` is the most direct. CPU drivers and drifts keep their handling. `classic` and `sharp` keep their own time boards. `quick`, `classic`, `sharp`. Default `quick`. | `{"params":{"steering":"sharp"}}` |
| CPU skill | Set the pace of CPU drivers when rivals are on. `easy`, `normal`, `hard`. Default `normal`. | `{"params":{"cpuSkill":"normal"}}` |
| Time of day | Choose lighting. Auto uses the place’s own time of day. `auto`, `day`, `dusk`, `night`. Default `auto`. | `{"params":{"time":"auto"}}` |
| Scene detail | `auto` (default) starts at the full picture and keeps the race smooth on a slow phone or laptop: when frames keep arriving late it draws a smaller picture, then a smaller shadow map, then (60 fps devices) a steady 30 fps, and brings the detail back after on-time frames. A device that keeps up, on any screen from 48 to 240 Hz, keeps the full picture. `low` starts lighter on every device (smaller shadows, less distant detail on desktop) and still adapts. `high` keeps the full picture and never adapts, as before 0.18.0. `auto`, `low`, `high`. | `{"params":{"quality":"low"}}` |
| Frame rate | `auto` (default) draws at 60 fps on desktop and 30 fps on phones. `30` draws at a steady 30 fps on every device, for slower laptops and longer battery. The race itself runs the same at either rate. `auto`, `30`. | `{"params":{"frameRate":"30"}}` |
| Cup length | Generate 1–5 tracks in one cup. The default game generates one track. The championship follow-up generates three. Older inputs can specify the count under `levels.generate.params.races`. | `{"features":{"cup":true},"params":{"races":3}}` |
| Fidelity | This version supports the standard game. | `{"fidelity":"standard"}` |

With `both`, the first race starts in chase. Press **V**, press **D-pad Up**, or tap the **camera** button on the touch HUD. With a shared keyboard, **V** switches the WASD driver and **M** switches the arrow-key driver. Each local view remembers its choice on this device. Look-back still works in either view. The countdown uses the grid camera.

### Three car classes

| Class | What the player feels at fast speed | Auto elevation |
|---|---|---|
| `kart` | Quick steering, a hop into a drift and short charges for exit boosts. Road cap 25 m/s. | Wild |
| `regular` | Heavier on entry. Brake before tight turns and catch the longer slide on exit. Road cap 33 m/s. | Gentle |
| `scifi` | Hover above the road, air-brake into a bend and hold drift in the air to glide. Road cap 42 m/s. | Rolling |

Physics 4 checks the rounded corners against the wall face. The corner radii are 0.25 m for karts, 0.20 m for cars and 0.30 m for hovercraft. Held at 41.85°, the twin craft’s pod cleared the wall by 0.020 m. It used to pass 0.454 m through. Physics 4 has its own time boards and best laps. Older ghosts still replay.

The saved game starts at seed 173. Its eight karts race a single park circuit with wild elevation and an optional side ramp. The three-course championship adds courses 174 and 175 with their truss bridges.

Set `params.playerVehicle` to one of these names.

| Class | Vehicle names in grid order |
|---|---|
| Kart | `classic`, `sprint`, `buggy`, `heavy` |
| Regular | `coupe`, `hatch`, `muscle`, `tourer`, `fastback`, `roadster`, `supercar`, `rally`, `tuner` |
| Hover craft | `twin`, `dart`, `wedge`, `heavy` |

With `auto` (the default), each new solo race advances the grid one place. **Restart** keeps every seat in the same vehicle. **Race again** after results, **Play** from the menu and the next course all advance the grid. The player takes the next body each race, or each new cup when cups are on. A named body stays with the player as rivals rotate. Rotation starts over when the page reloads. The default party grid follows seat order through the class list and wraps at the end. Older configs work as written. The vehicle name `estate` translates to `tourer`.

On an eight-seat solo regular grid with cups off and `auto` selected, the first three starts put the coupe, hatch and muscle car in seat one. All nine bodies appear across those grids. Numbers and paint follow the seat. [Grid and frame checks](VALIDATION.md#fleet-browser-checks)

Gentle courses still rise and dip. Rolling adds stronger climbs and crests. Wild can include launches and elevated crossings. The four jump shapes are a full-width ramp, a side ramp with road to pass beside it, a drop-off and a long, low ramp for hovercraft glides. The class, elevation and seed determine which appear. At least 30% of wild medium and long tracks in the mixed and flowing layouts must have a crossing. The 50-seed survey found 79–114 crossings per 200 tracks in each class and environment. Allow about 2–5 seconds to generate a wild course and up to 20 seconds for a difficult seed. The wild-crossing survey peaked at 18.1 seconds. The broader survey peaked at 19.6 seconds. [Crossing survey](evidence/generator/survey-crossings-wild.txt) · [All layouts](evidence/generator/survey-seeds0-49.txt)

### Six places

| Environment | What to look for | Hazards when enabled |
|---|---|---|
| `circuit` | Daylight, pit buildings, grandstands and a park around the track | Rolling tyres and cone slaloms |
| `coast` | Blue water, a lighthouse, a pier and beach huts | Crabs and beach balls |
| `canyon` | Dusk, terraced cliffs, camps and a rock arch | Boulders and tumbleweeds |
| `neon` | Night, bright kerbs and towers against the skyline | Patrol drones and gates |
| `alpine` | Snow, chalets, a frozen lake and a cable car | Snowballs and ice |
| `volcano` | Night, black rock, a lava lake and a crater rim | Falling lava bombs and moving magma |

## Garage

Set `features.garage` to `true` to add **Garage** to the title screen. It starts off. The stand shows the next solo vehicle. With `playerVehicle` set to `auto`, browse four karts, nine regular cars or four hovercraft. Karts and cars offer nine paint patterns, twelve wheel styles and eight rim colours. Hovercraft offer eight glow colours. The seat sets the paint and race number.

Drag to turn the vehicle and tap the arrows to change a choice. With keys or a controller, use up and down to move between the stand, vehicle, finish options and Back. Left and right turn the stand or change the focused option. Enter or A activates the focused button. Escape or B goes back.

Each change is saved on this device for this class. With `playerVehicle` set to `auto`, a saved body stays through a solo cup. Naming a vehicle locks the garage to that body. Players can still change its finish. Each class uses one race body for contacts and handling. Changing a look leaves lap times alone. Rivals keep rotating. Opening the garage and leaving without changing anything keeps the creator’s vehicle setting. If the browser blocks storage, the choice lasts for this visit.

Choose a body and finish on the title screen before joining an online party. The lobby has no garage. Each member brings their choice for the room’s class and keeps it on every course of the cup. The relay and each page check the class, field names and values. With automatic vehicle selection, an invalid record or an older peer with no choice gets the body at `seat % number of bodies` and the seat’s stock finish. A valid finish-only choice keeps that seat’s usual body. The paint colour and race number always come from the seat.

In split screen, the front-door player (seat 0) gets the device’s choice. Every other local seat and every CPU driver uses the usual body for its seat and the stock finish.

## Nineteen switches

Each config fragment shows the template default. A profile can choose a different value.

| Switch | What it does | When to change it | Default config |
|---|---|---|---|
| `party` | Open a private online lobby for up to four racers. A two- or three-seat grid caps the room at that size. | Turn off for a solo or shared-screen game. | `{"features":{"party":true}}` |
| `localParty` | Give each local driver a view and controls on one desktop, up to four seats. | Turn on for a couch race. | `{"features":{"localParty":false}}` |
| `rivals` | Fill spare grid slots with CPU drivers. | Turn off for a clear time trial or a race between friends only. | `{"features":{"rivals":true}}` |
| `drift` | Hold a slide through a corner and release a charged boost. | Turn off for a grip-handling race. | `{"features":{"drift":true}}` |
| `boostPads` | Cross a marked strip on the ground to gain speed. | Turn off when speed should come from driving alone. | `{"features":{"boostPads":true}}` |
| `items` | Collect a box and use its item. Rows are spaced for a pickup about every 12 seconds at racing pace. CPU attacks spare a recently hit player for 40 seconds and a hit CPU rival for 45 seconds. | Turn off for a race decided by the driving line. | `{"features":{"items":true}}` |
| `nitro` | Store boost from a drift burst, slipstream or pad and spend it on demand. | Turn on to let players save a burst for a straight. | `{"features":{"nitro":false}}` |
| `cup` | Award points across tracks and rank drivers on the final podium. | Turn on to play a multi-race cup. | `{"features":{"cup":false}}` |
| `minimap` | Show the course outline and racer positions. | Turn off for a race that asks drivers to read the road ahead. | `{"features":{"minimap":true}}` |
| `leaderboard` | Record a finish time on each track’s board. The first track can send a friend challenge when the host supports it. | Turn on for a best-time competition. | `{"features":{"leaderboard":false}}` |
| `elimination` | When the leader completes a non-final lap, drop the last racer if more than two remain. The final lap is a race to the line. | Turn on for knockout racing with at least three starters and two laps. | `{"features":{"elimination":false}}` |
| `ghost` | In solo play, show the best saved lap on this course or a lap sent with a matching challenge. | Turn on to give a solo driver a line and pace to beat. | `{"features":{"ghost":false}}` |
| `hazards` | Place obstacles that can spin, slow or push a car. Each place has its own hazards. | Turn on for a race that rewards dodging as well as cornering. | `{"features":{"hazards":false}}` |
| `music` | Play the interface style’s music through the countdown and final lap. | Turn off to feature the engines and race sounds on their own. | `{"features":{"music":true}}` |
| `garage` | Add a vehicle and finish picker to the title screen. | Turn on for players who want to choose their vehicle before racing alone or with friends. | `{"features":{"garage":false}}` |
| `assist` | Ease the wheel and throttle when a driver is about to leave the road or hit a barrier. Help fades as they learn. | Turn off for experienced drivers who want raw handling in a time trial or competitive cup. | `{"features":{"assist":true}}` |
| `reviewPush` | Ask once per player for a PlayDrop review when the results of the first race they finish open. Nothing else shows on that screen. | Turn off to never ask for a review. | `{"features":{"reviewPush":true}}` |
| `socialPush` | **Share result** and **Race friends** (the online party invite) on later race results, and the friend time **Challenge**. | Turn off to hide them. Finish times still post to the leaderboard. | `{"features":{"socialPush":true}}` |
| `monetizationPush` | On later race results: an interstitial between races at most every 2.5 minutes, an optional rewarded **Turbo start** and a 2-credit **Turbo pack** for the next race. A turbo race is unranked. **Race again** stays free. | Turn off for a game with no ads or shop. | `{"features":{"monetizationPush":true}}` |

The three pushes act only on the results of a solo race on one screen, never before a race, during one, in a party or in split screen. A turbo start is the perfect launch held longer (one extra launch length for the ad, two with the pack as well); that race posts no leaderboard time and records no ghost lap. The text follows the language PlayDrop gives the player, in all twenty PlayDrop languages.

Driving assist starts at full strength for each person. It steps aside for braking, drifts, jumps, side ramps and pads. Timing the start, braking into bends and holding drifts to a boost can fade the help within a lap. Running off the road or into a barrier can bring help back within half a second. The level carries into the next race.

Knockout applies within a single race or within each race of a cup. The active field must have at least three drivers and the leader must have another lap to run. A grid of two races to the flag. A one-lap race also runs to the flag. A knocked-out player watches the leader.

Ghost recording runs for one local driver playing solo. The first completed lap sets a target for the same course fingerprint, class and speed. A challenge can supply a target when the leaderboard is enabled. Enabling online or split-screen as menu options still lets a player choose solo. These are conditions during play, so the switches can be combined freely.

In a party, the round announcement fixes the racers. Friends who arrive later watch until the next grid. A full room starts with the people it admitted. Each seat keeps its owner’s cup points until someone else takes it. Each page credits a friend’s progress from the movement and timestamp of each pose, including poses delivered together after a delay. The current authority supplies one official finish list, knockouts and cup table. A successor inherits both 40-second deadlines. Spectators see the official rows without a personal placing. A departed winner’s podium car can show stock wheels and pattern. [Known limits](VALIDATION.md#known-limits) The earlier pickup wins a contested box, with ties going to the lower seat. Only the winning claim sets the respawn time.

An away car stops, fades and clears the racing line for collisions and items. In a round that started with two or more people, the field gets up to 40 seconds from the first human finish. A separate 40-second clock runs while all unfinished human racers are away and resets when one returns. After three seconds without reconnecting, the racer continues on their own page. **Rejoin party** on Pause or **Retry** in the lobby or on the results returns to the same party.

## Game identity and look

| Setting | What it does | Example config |
|---|---|---|
| Game name | Save the creator’s lowercase game slug. | `{"game":{"name":"mountain-race"}}` |
| Title | Display the creator’s title on the first screen. The default game has no invented title. | `{"game":{"title":"Mountain Race"}}` |
| Description | Save a description for this game. | `{"game":{"description":"A three-lap mountain knockout."}}` |
| Interface style | Arcade uses outlined numerals, motorsport a timing tower, hover illuminated instruments. | `{"skin":{"style":"motorsport"}}` |
| Named palette | Choose daylight, sunset or midnight. | `{"skin":{"paletteId":"sunset"}}` |
| `hudPlate` | Interface plates and buttons. Override one colour in the named palette. | `{"skin":{"palette":{"hudPlate":"#14213d"}}}` |
| `hudInk` | Interface lettering and icons. Override one colour in the named palette. | `{"skin":{"palette":{"hudInk":"#ffffff"}}}` |
| `hudShade` | Interface outlines and shadows. Override one colour in the named palette. | `{"skin":{"palette":{"hudShade":"#0a1128"}}}` |
| `hudAccent` | Your racer, selection and the speed gauge. Override one colour in the named palette. | `{"skin":{"palette":{"hudAccent":"#29b6f6"}}}` |
| `hudGold` | First place, best laps and the podium. Override one colour in the named palette. | `{"skin":{"palette":{"hudGold":"#ffcc33"}}}` |
| `hudAlert` | Wrong way, final lap and hits. Override one colour in the named palette. | `{"skin":{"palette":{"hudAlert":"#ff4136"}}}` |
| `hudBoost` | Boost, nitro and drift charge. Override one colour in the named palette. | `{"skin":{"palette":{"hudBoost":"#ff8a1f"}}}` |
| `hudGood` | Ready, places gained and the start. Override one colour in the named palette. | `{"skin":{"palette":{"hudGood":"#4cd964"}}}` |
| Opening art | Use a 1600×900 image behind Play and Party. The fallback is the live track. | `{"skin":{"images":{"hero":"art/opening.jpg"}}}` |
| Title art | Use a 1024×512 transparent logo on the opening screen, in the lobby and on the start banner. | `{"skin":{"images":{"logo":"art/title.png"}}}` |
| Trackside art | Use a 1024×512 image on up to four boards facing the road per lap. Without one, the boards keep the place’s painted colours. | `{"skin":{"images":{"billboard":"art/board.jpg"}}}` |

Image paths are relative to the input JSON. The listing icon and hero are separate listing assets. `skin.effectivePalette` in the saved file is a computed value. Edit `skin.paletteId` or an individual colour to change it.

## Trailer settings

Generation saves the game immediately. While the shared kit has filming paused, every build reports a deferred trailer, including a rebuild with `--film`. The standalone `node trailer.mjs` prints the paused reason and exits. For an explicitly requested recording, maintainers can run `node trailer.mjs --maintainer-film`. Use `--link` when generating to save the HTTPS play link for a future closing card.

| Setting | Purpose | Config |
|---|---|---|
| Seed | Set the director seed. | `{"trailer":{"seed":1}}` |
| Shots | Order the grid start, corner and finish. An array applies to both orientations. | `{"trailer":{"shots":["start","corner","finish"]}}` |
| Per-shot duration | Change the length of a named shot in seconds. | `{"trailer":{"overrides":{"corner":{"seconds":10}}}}` |
| Total duration | Set the total duration per orientation. | `{"trailer":{"seconds":30}}` |

Use `node generate.mjs --schema` for the full input format, including per-orientation shot lists. [Source map](SOURCE-MAP.md) · [Validation](VALIDATION.md)
