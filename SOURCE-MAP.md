# Track racing source map

Start at `generate.mjs` for a creator change and at `src/main.ts` for a frame of play. All paths below are relative to the template.

| Change | Files to read or edit | Owner |
|---|---|---|
| Public controls and presets | `template.json`, `scripts/manifest-defaults.json`, `scripts/assemble-manifest.mjs`, `examples/` | Contract |
| Seed, config migration, course files and listing | `generate.mjs`, `scripts/legacy-config.mjs`, `assets/tracks/`, `scripts/write-prefetch.mjs`, `catalogue.json` | Contract |
| Corners, elevation, four jump shapes, CPU lap and fingerprint | `trackgen/index.ts`, `plan.ts`, `height.ts`, `line.ts`, `validate.ts`, `fingerprint.ts` in `trackgen/` | Tracks |
| Six places, hazards, start logo and trackside billboards | `trackgen/scenery*.ts`, `trackgen/hazards.ts`, `src/world/{build,looks,query,hazards,life,branding}.ts`, `src/world/descriptors.json`, `src/packs/track-kit/` | Tracks |
| Adaptive driving assist, handling, CPU drivers, items, knockout and lap ghosts | `src/sim/{car,handling,assist,cpu,items,hazards,race,ghost,cup}.ts` | Core |
| Player inputs, camera, view layout, detail budget and shader field order | `src/input/`, `src/camera/`, `src/frame/`, `src/main.ts` | Core |
| Online lobby, accepted poses, item awards, shared cup table and authority changes | `src/net/{party,protocol,codec,race-link}.ts`, `server/{relay,policy,catch-up}.ts` | Core |
| Four karts, nine cars, four hovercraft, seated drivers and podium | `src/cars/classes.json`, `src/cars/`, `src/packs/racers-kit/`, `src/packs/vehicles-kit/` | Cars |
| Driver skins and bake | `scripts/bake-avatars.ts`, `art/avatar/`, `assets/avatar/`, `src/driver-avatars.ts` | Contract bake, cars playback |
| Effects, engines, music and event cues | `src/fx/`, `src/audio/{index,music,cues,voices,synthesis}.ts`, `src/packs/sounds-kit/` | Cars |
| Title, lobby, controls, gauges, results and skins | `src/ui/{index,frame,screens,hud,touch}.ts`, `src/ui/skin.json`, `src/ui/fonts/`, `index.html` | UI |
| Shared IDs and interfaces | `src/seams/ids.ts` plus `race.ts`, `track.ts`, `cars.ts` and `ui.ts` in that folder | Lead and respective streams |
| Build-time listing name, renderer entries, licences and package pins | `build.mjs`, `vendor/`, `src/kit3d/`, `src/packs/`, `package-lock.json` | Contract sync |
| Export, rebuild, notices, leaderboard and challenge declarations | `tests/v2-generation.test.mjs`, `build.mjs`, `generate.mjs` | Contract |
| Ordinary play, heap, throughput and shader gates | `tests/v2-browser.mjs`, `tests/v2-shaders.mjs`, `scripts/{gate-cases,perf,heap-sample,shaders}.mjs`, `evidence/` | Contract |
| Review, social and monetization pushes at the race results | `src/pushes.ts`, `src/push-text.ts` (twenty languages), `tests/pushes-page.test.mjs`, `tests/three-pushes.mjs` (landing-gate fixture) | Core runtime |
| Trailer director and capture adapter | `trailer.mjs`, `scripts/film.mjs`, `src/race-film.ts`, `src/listing-pilot.ts`, `src/listing-presentation.ts` | Contract director and core runtime |

After editing a producer descriptor, run `node scripts/assemble-manifest.mjs`. After editing track generation, run `npm run build:track-writer`, regenerate and run `npm run check:content` to compare the stored courses against the editable producer. The v2 generator and trailer kit are synchronized from the repository’s `contract/` folder. Each procedural pack identifies its source pin in its own `pack.json`.

[Creator settings](CREATOR.md) · [Runtime design](ARCHITECTURE.md) · [Source and license records](PROVENANCE.md)
