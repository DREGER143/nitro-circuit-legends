# Provenance

Vehicles Kit 0.2.0 ships 56 four-wheelers and 12 two-wheelers. PlayDrop added seven sports cars, an armoured van and a tanker to the earlier 59 vehicles. The original City Kit license is retained in LICENSE. No external car models, badges, textures or animation clips are included.

| Source | Use |
| --- | --- |
| PlayDrop templates, revision 26862946, packs/city-kit/src/assets/_shared/modeling.ts and vehicle-forms.ts | Shape builder, vertex colours, two-wheeler lathe profiles, assembly, controls and procedural wrapper. The vehicle wrapper applies the selected class palette. |
| packs/city-kit/package.json, package-lock.json, tsconfig.json, LICENSE, vendor/playdrop-procedural-0.1.3.tgz, scripts/build.mjs | Pack tooling, dependency lock, license, procedural SDK tarball and deterministic manifest/archive builder. |
| packs/city-kit/src/assets/city-car.ts | Historical reference for paint, chrome, glazing and lamp housings. The comparison builds this module directly. |
| apps/templates/gameplay_walk_drive_city/src/config.ts, features.ts, city-assets.ts | Current template dimensions and fallback mapping in the comparison. |
| PlayDrop city template, revision d0d12950, src/render-vehicles.ts and src/vehicles/ | Street detail selection, fleet slot reuse, moving handovers, shadow submission and procedural occupant fitting moved into the reusable pack runtime. |
| PlayDrop city template, revision 2bb99cba, src/render-vehicles.ts and src/vehicles/effects.ts | Camera-frame submission, model lifetime and the pooled skid, smoke, respray, landing and collision effects. The game supplies its surface heights, palette and simulation signals. |
| packs/city-kit/src/assets/city-building.ts, city-tree.ts and street-lamp.ts | Street scenery, read at capture time through the existing modules. The road gallery also uses city-kit/street-road and the city template’s classic and neon palettes, kit3d/lights and kit3d/sky. |
| contract/kit3d/packs.ts and materials.ts | The traffic proof uses the runtime's own PackLoader, material set and static batching. |
| Three.js 0.183.2, `examples/jsm/math/ConvexHull.js` (MIT) | The measurement script builds convex shadow hulls from the pack’s own far vehicle meshes. The implementation is imported from the installed Three.js package. |
| apps/templates/gameplay_solo_fps/vendor/playdrop-avatar-0.3.5.tgz and packs/weapons-kit/scripts/avatar-reference.mjs | Official avatar and tarball-reading reference for the driver proof. All seated joint rotations are procedural. |
| apps/templates/gameplay_walk_drive_city/assets/avatar/police-male.skin.json, civ-worker-f.skin.json, civ-casual-m.skin.json, civ-worker-m.skin.json, player-male.skin.json, civ-jogger-m.skin.json, civ-casual-f.skin.json | Existing city character skins used with the official avatar in the driver and chase photographs. |
| packs/city-kit/scripts/validate.mjs, capture-previews.mjs | Procedural contract checks, catalogue checks and Chrome capture conventions. |

The American cars use the Voxel Vice cabin profiles at the pack’s chassis dimensions. The four-seat muscle roof extends rearward for head clearance. The response van and tanker use the Voxel Vice swat and tanker dimensions. The pickup bed and tanker bands adapt the shapes in src/render/vehicles/recipes.ts. Two-wheeler frames, live pedal and fork pivots, saddle and controls are authored in this pack. City Kit’s `city-motorbike.ts` supplied the visual reference for the open bicycle frame, scooter shield and road-bike tank.

The optional historical comparison scripts use the original city-car module. Set
`LEGACY_CITY_KIT` to the absolute path of a city-kit source directory from commit
`fc998a12` to reproduce those sheets after city-kit retires that module. The pack builds and standalone galleries use the local vehicle sources. The occupied-seat capture uses the pack loaded by the running city.

## Voxel Vice

The 56 four-wheelers adapt the builder from the PlayDrop first-party game Voxel Vice, revision `4d705376`, at the owner's request. The car code lives in `src/assets/_shared/pixel/`. The builder supplies flat vertex colours for the kit's existing materials. Racers Kit 0.3.0 copies this shared source through `tools/copy-pixel-core.sh`. The snapshot is an input only to the historical comparison. [Racers Kit file map](https://github.com/playdrop-ai/playdrop-templates/blob/f9d6765140fbaffd479fac24ae061466318f87a5/packs/racers-kit/PROVENANCE.md#shared-pixel-builder)

| Original path at that revision | Use in this pack |
| --- | --- |
| `src/config/vehicles.ts` | `car-config.ts` keeps a local geometry record. `../work-cars.ts` adapts the response van and tanker dimensions to the pack's records, seats and handling. |
| `src/config/vehicle-look.ts` | The local constants keep the paint density, line shades and lamp highlights. |
| `src/config/vehicle-damage.ts` | Historical reference for wheel, door and crumple measurements. The comparison reads the original constants. |
| `src/render/vehicles/instance-data.ts` | Historical reference for panel identifiers in the comparison. The pack uses named mounts and lamp circuits. |
| `src/render/vehicles/profile.ts` | Keeps the silhouette curves. Wheel arches use pack measurements. The cabin can follow four record stations. Doors follow measured splits. |
| `src/render/vehicles/model.ts` | Builds a local grid per record and carries named fittings to the loft. |
| `src/render/vehicles/recipes.ts` | Places equipment against the local profile. `work-bodies.ts` adapts the open pickup bed and tanker. |
| `src/render/vehicles/boxy.ts` | Emits loft faces, windows and door skins to the baker. Mirror housings sit on their front door shoulders and move with the hinges. Traffic uses a simpler loft. |
| `src/render/vehicles/parts.ts` | Retains the part meanings. Paint, trim, glazing, hardware and lamps resolve to the pack's surfaces. |
| `src/render/vehicles/wheel.ts` | Adapts the tyre prism to coloured faces with a recessed rim, hub and selectable spokes. The existing pivots steer and roll the wheel. |
| `src/render/vehicles/livery.ts` | Defines five projections for each car. The stock builder decodes the measured projections, and custom looks use the local painter. |
| `src/render/vehicles/livery-kit.ts` | Splits the reusable cell canvas into `canvas.ts`. Car coordinates and painter types stay in `livery-kit.ts`. |
| `src/render/vehicles/livery-paint.ts` | Fits class faces to the local profiles. Lamp cores and bezels become shade keys for the baker. |
| `src/render/vehicles/livery-detail.ts` | Fits signs, word marks, shut lines and window frames to the pack's bodies. Bus text uses the full glyph height. |
| `src/render/vehicles/livery-class.ts` | Places class details such as the parcel mark, sliding-door lines and rear glass in the local projections. |
| `src/render/vehicles/livery-variety.ts` | Fits pickup bed details, roadster gills and the ice-cream van's service hatch and icons to the local record. |
| `src/render/vehicles/livery-font.ts` | Exposes glyph width and a cell visitor for upright letters, digits and deck markings. |
| `src/render/vehicles/livery-pattern.ts` | Provides reusable pattern masks for the car and bike finish painters. |
| `src/render/materials/vehicle.ts` and `src/render/vehicle-view.ts` | The comparison adapter in `scripts/comparison/vice.mjs` translates the source colours, glass masks and wheel finish for the reference pictures. |

The helicopter's vertex-colour lettering in `src/render/vehicles/heli.ts` was a reference for baking. This pack supplies the face clipper, colour keys, traffic painter, damage texels, pane measurements and integration with the kit's doors, seats, sockets and lamp circuits.

### Rows authored in this pack

The following names are the keys used by car records. They identify new rows, including rows that extend a Voxel Vice shape or fitting set.

| Table | New keys |
| --- | --- |
| Styles, recipes and looks for estates and work vehicles | `estate`, `ambulance`, `townVan`, `minibus`, `keiVan`, `crewPickup`, `ladderTruck`, `boxTruck`, `keiTruck`, `routeBus`, `townBus` |
| Other styles | `fourSeatMuscle`, `fastback`, `tourer`, `midEngine`, `hotHatch`, `rallyCar`, `tuner`, `keiHatch`, `townSaloon`, `shortTrail`, `highCab`, `estateCab` |
| Other recipes | `midEngine`, `hotHatch`, `rallyCar`, `tuner` |
| Other looks | `fastback`, `tourer`, `midEngine`, `hotHatch`, `rallyCar`, `tuner`, `pressed`, `square`, `bright`, `citySquare`, `desertSill`, `touringTail`, `wideChrome`, `pressedSport`, `squareSport`, `brightSport` |

The classic roadster uses the adapted roadster rows. Its stock finish, wheel faces and fit to the pack chassis were authored here. The fastback pairs its new style and face with the adapted muscle recipe. The tourer uses the sedan recipe.

The bike paint layouts, frame badges, plates and wheel finishes were drawn for this pack on its original two-wheeler frames. They use the shared canvas, font, pattern masks and face baker. The covered kei load, drop-side hardware, van door graphics and twin parcel doors were also drawn here.
