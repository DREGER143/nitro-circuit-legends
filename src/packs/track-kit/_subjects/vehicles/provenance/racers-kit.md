# Sources and licence

Racers Kit 0.3.0 ships four karts and four hovercraft. PlayDrop authored this pack for the Track Racing Template. Its geometry is built locally from measured sections, wheel profiles, tubing, a folded bucket seat and original numeral outlines. The pack and its pinned copy contain no code, geometry, texture or character extracted from either original racing game.

- **Sparkdrift GP** informed the low driving position between exposed axles, the wider rear tyres, the placement of the engine behind the seat and the relationship between the steering column and the palms. The racing template's class manifest supplies the actual dimensions. The original kart files were read as proportion references. [Kart layout](https://github.com/playdrop-ai/playdrop-original-karting/blob/93c755c677182f7ba95a3e196b11ba873d1d6de5/src/gfx/kart-model.js) · [Kart parts](https://github.com/playdrop-ai/playdrop-original-karting/blob/93c755c677182f7ba95a3e196b11ba873d1d6de5/src/gfx/kart-parts.js)
- **Blast Racers** supplied the visual reference for long paired pontoons, a shorter central pilot pod, panel bands and aft propulsion. Twinrail informed the two rails around a separate pilot tub. Wasp supplied the forked prow and single-bore proportions. Quadjet informed the four corner pods. Viper and Ironclad supplied the ram nose, armour layering and engine housing references. Hull stations, cooling slots, air brakes, pads and jet profiles were authored for this pack. [Hero image](https://github.com/playdrop-ai/playdrop-original-scifi-racer/blob/60ecff059612b50804c6f6be32a51720e31cdc54/listing/hero-landscape.png) · [Racer families](https://github.com/playdrop-ai/playdrop-original-scifi-racer/tree/60ecff059612b50804c6f6be32a51720e31cdc54/art/racers)
- **Voxel Vice** supplied the shared pixel canvas, font, paint masks and wheel shapes through vehicles-kit. Its source comments retain the original revision. The racer castings, heat shield, flame pods, compressor cases and air brakes live outside that core. The arrow wedge visor, squared jets and chequer plates, and the hauler’s ram and shuttered transom, are original pack geometry. [Shared pixel core](https://github.com/playdrop-ai/playdrop-templates/blob/f9d6765140fbaffd479fac24ae061466318f87a5/packs/racers-kit/src/assets/_shared/pixel/README.md) · [Racer builders](https://github.com/playdrop-ai/playdrop-templates/blob/f9d6765140fbaffd479fac24ae061466318f87a5/packs/racers-kit/src/assets/_shared/racer-pixel)
- **PlayDrop template kits** supply the procedural module interface, material roles and part/socket conventions. The validator compares the pack to the racing class manifest. The preview studio imports the template's renderer, lights, sky, pack loader and official avatar system. It uses the city's jogger skin and seat rig to test reach. That avatar appears only in the studio render. [Vehicles Kit](https://github.com/playdrop-ai/playdrop-templates/blob/f9d6765140fbaffd479fac24ae061466318f87a5/packs/vehicles-kit/README.md) · [Shared 3D kit](https://github.com/playdrop-ai/playdrop-templates/blob/f9d6765140fbaffd479fac24ae061466318f87a5/contract/kit3d/README.md) · [Official seat fitting](https://github.com/playdrop-ai/playdrop-templates/blob/f9d6765140fbaffd479fac24ae061466318f87a5/packs/vehicles-kit/src/assets/_shared/seat-rig.ts)

Original pack sources are © 2026 PlayDrop and distributed under the repository's pack MIT licence. The original games and the official avatar package retain their respective ownership and notices. [Pack licence](https://github.com/playdrop-ai/playdrop-templates/blob/f9d6765140fbaffd479fac24ae061466318f87a5/packs/racers-kit/LICENSE)

## Shared pixel builder

The original Voxel Vice builder is from revision `4d705376`. Vehicles Kit adapted and extended it for the fleet. The first 32-file copy came from Vehicles Kit at `fb3f5ed33`. The 0.3.0 copy includes its later silhouette and colour fixes through `35ee7698f`. Review 25 updated the damage undertray in `boxy.ts`. The shared files come from Vehicles Kit 0.2.0 through `tools/copy-pixel-core.sh`. The repository pixel-core tests check both pack copies. The Vehicles Kit provenance records the upstream components and credits. [Vehicles Kit provenance](https://github.com/playdrop-ai/playdrop-templates/blob/f9d6765140fbaffd479fac24ae061466318f87a5/packs/vehicles-kit/PROVENANCE.md#voxel-vice)

| File in Racers Kit | Vehicles Kit source |
| --- | --- |
| `src/assets/_shared/pixel/README.md` | `packs/vehicles-kit/src/assets/_shared/pixel/README.md` |
| `src/assets/_shared/pixel/baker.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/baker.ts` |
| `src/assets/_shared/pixel/boxy.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/boxy.ts` |
| `src/assets/_shared/pixel/canvas.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/canvas.ts` |
| `src/assets/_shared/pixel/car-config.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/car-config.ts` |
| `src/assets/_shared/pixel/damage.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/damage.ts` |
| `src/assets/_shared/pixel/factory-data.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/factory-data.ts` |
| `src/assets/_shared/pixel/factory.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/factory.ts` |
| `src/assets/_shared/pixel/kei-bed.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/kei-bed.ts` |
| `src/assets/_shared/pixel/kei-van.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/kei-van.ts` |
| `src/assets/_shared/pixel/lens-core.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/lens-core.ts` |
| `src/assets/_shared/pixel/livery-class.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/livery-class.ts` |
| `src/assets/_shared/pixel/livery-detail.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/livery-detail.ts` |
| `src/assets/_shared/pixel/livery-font.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/livery-font.ts` |
| `src/assets/_shared/pixel/livery-kit.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/livery-kit.ts` |
| `src/assets/_shared/pixel/livery-paint.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/livery-paint.ts` |
| `src/assets/_shared/pixel/livery-pattern.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/livery-pattern.ts` |
| `src/assets/_shared/pixel/livery-variety.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/livery-variety.ts` |
| `src/assets/_shared/pixel/livery.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/livery.ts` |
| `src/assets/_shared/pixel/model.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/model.ts` |
| `src/assets/_shared/pixel/paint-grid.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/paint-grid.ts` |
| `src/assets/_shared/pixel/pane-bays.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/pane-bays.ts` |
| `src/assets/_shared/pixel/parts.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/parts.ts` |
| `src/assets/_shared/pixel/profile.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/profile.ts` |
| `src/assets/_shared/pixel/recipes.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/recipes.ts` |
| `src/assets/_shared/pixel/round-lamps.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/round-lamps.ts` |
| `src/assets/_shared/pixel/service-body.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/service-body.ts` |
| `src/assets/_shared/pixel/stock-finish.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/stock-finish.ts` |
| `src/assets/_shared/pixel/tailpipe.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/tailpipe.ts` |
| `src/assets/_shared/pixel/traffic-paint.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/traffic-paint.ts` |
| `src/assets/_shared/pixel/wheel.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/wheel.ts` |
| `src/assets/_shared/pixel/work-bodies.ts` | `packs/vehicles-kit/src/assets/_shared/pixel/work-bodies.ts` |
