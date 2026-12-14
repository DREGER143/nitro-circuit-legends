# Sources for Track Racing 0.12.0

The bundled `playdrop-avatar-0.3.5+inflate.1.tgz` is the archive from commit `0acb361e7`, SHA-256 `41473352f363c2db7ee8d36b3337be3eb02e779aba92bbba5fe73055031f184a`. It applies `contract/avatar-skin-inflate.patch` to PlayDrop avatar 0.3.5 and uses Three.js’s MIT-licensed fflate 0.8.2 for PNG skins. The gzip avatar bake uses the shared `contract/kit3d-cache/load.ts` loader with the game’s existing MIT-licensed fflate 0.8.3.

The racing simulation and seed generator run locally from this template. The three first-party references below contributed different parts. The machine-readable record lists source revisions, paths, units, destinations, tuning changes and exclusions. [PROVENANCE.json](PROVENANCE.json)

## Sparkdrift GP

The 150cc kart’s `TUNE` supplied the 19 m/s² launch, 32 m/s² braking and steering rates of 2.5 to 1.15 rad/s. Racing keeps the acceleration knee at 55% of road speed, 9% remaining launch force near the cap and a 0.05 s yaw response. The kart starts a drift at 40% of road speed and drops it below 25%. A neutral slide turns at 1.1 rad/s. Steering into or out of it adds 0.92 or subtracts 0.62 rad/s. The lateral kick is 2.4 m/s. These values live in `src/sim/handling.ts`.

Racing lowered the road cap from 27 to 25 m/s. Charge thresholds changed from 0.65/1.40/2.35 s to 0.40/0.95/1.70 s. Release bursts changed from 0.55/1.00/1.50 s to 0.85/1.35/1.90 s. A straight earns a quarter of the corner payout.

Drafting follows the donor’s 2.4–16 m wake with a 1.5 s fill, 0.35 s grace, 0.9 s drain and an automatic slingshot after 1.6 s at full charge. Position-weighted item boxes favor defence in front and recovery at the back. Racing supplies five items with its own odds, collision rules and effects. Shared-screen views, lap/place readouts and the podium follow the donor’s race flow. The engine, courses, models, named racers, soundtrack, spark currency and crash minigames stayed in the donor. [Kart tuning and drafting](https://github.com/playdrop-ai/playdrop-original-karting/blob/93c755c677182f7ba95a3e196b11ba873d1d6de5/src/game/kart.js) · [Item definitions](https://github.com/playdrop-ai/playdrop-original-karting/blob/93c755c677182f7ba95a3e196b11ba873d1d6de5/src/game/item-defs.js)

## Blast Racers

The hovercraft follows the Pro handling reference. Racing uses the 120 Hz step, 1.4/s overspeed bleed, 0.6/0.42 rad/s inward/outward drift adjustment, 2.6 m/s lateral kick, 0.1 s grip recovery and the 0.6/1.3/2.2 s charge thresholds. Neutral drift turns at 0.85 rad/s here, up from 0.72. The three release kicks add 4/7/10% of road speed, compared with the donor’s 6/11/17%. The racing craft caps at 42 m/s, launches at 22 m/s² and brakes at 26 m/s². Grip falls with speed. Air braking tightens the line, a slide keeps momentum and a glancing wall hit turns the hull down the road.

Racing supplies four procedural hulls, its track-space glide and its engine and thruster sounds. The donor kept its repulsor solver, heat, overcharge, hull damage, craft models, courses, score and progression. One asset came over directly, Barlow Condensed Black Italic for the motorsport HUD. Its font licence ships with the file. [Physics constants](https://github.com/playdrop-ai/playdrop-original-scifi-racer/blob/60ecff059612b50804c6f6be32a51720e31cdc54/src/physics/constants.ts) · [Feel notes](https://github.com/playdrop-ai/playdrop-original-scifi-racer/tree/60ecff059612b50804c6f6be32a51720e31cdc54/docs/feel) · [Font sources and licences](src/ui/fonts/SOURCES.md)

## Walk and Drive City Template

Private room admission, clock calibration, presence, authority election and the compressed frame envelope came from the city’s `src/net/` and `server/relay.ts`. Racing sends car, item and result packets for 2–4 players at 15 Hz with a 6,000-byte frame limit. It keeps the relay’s payloads opaque. City traffic, pedestrians, pursuit, jobs, deliveries, city entities, maps and HUD stayed with the city. [City source checkout](https://github.com/playdrop-ai/playdrop-templates/tree/0b6dcaaa8176c4d481a50fc2e4e61230dd6514ca/apps/templates/gameplay_walk_drive_city)

Nine regular car bodies come from vehicles-kit. Four karts and four hovercraft come from racers-kit. The packs carry the Voxel Vice pixel surfaces and paint the race numbers. Racing sets the finishes, fits the spoilers and poses the drivers. The city’s avatar bake supplied the atlas, mesh, bind pose and sampled-clip workflow. Eight original skin PNGs and their editable sources came through the city from Voxel Vice. The racing bake changes the female player's hat and jacket from gold to violet. Host skin lookup follows the shooter's avatar-family resolution and falls back to a seat outfit. Five city font files supply Nunito, Barlow Semi Condensed and Chakra Petch weights. The remaining UI fonts have individual source and licence records. [Original driver assets and revisions](art/avatar/CITY-PROVENANCE.md) · [Racing bake](art/avatar/README.md) · [Fonts](src/ui/fonts/SOURCES.md)

The renderer adopts the city’s uniform field order for the shared lit shaders. Its browser gate supplied exact WGSL hashing, both triangle ceilings, 4× CPU throttle on the phone tier, forced collections and comparison after five restarts. The pinned city receipt contains 74 full hashes. Two additional moving-part stages belong to a specific vehicles-kit pin. The recorder uses the shared kit and the city and shooter’s preflight and sound-capture pattern. Racing's director follows the generated course. [City uniform order](https://github.com/playdrop-ai/playdrop-templates/blob/0f3b43c1355e82d699b84b6801ea0387f5548eac/apps/templates/gameplay_walk_drive_city/src/city/shader-uniforms.ts) · [Shader reference](scripts/city-shaders.json) · [Vehicle pin](scripts/vehicle-shaders.json)

## Retained notices

The party codec uses fflate 0.8.3 to compress and expand race frames. Its MIT licence credits Arjun Barrett (2026). The JavaScript bundles carry the notice. [fflate source](https://github.com/101arrowz/fflate) · [Vendored licence](vendor/FFLATE-LICENSE)

Three.js 0.183.2 uses the MIT licence. PlayDrop supplies the vendored avatar 0.3.5, procedural 0.1.3, SDK declarations 0.35.1 and room server 0.37.2. The four pinned packs identify their source bytes in `src/packs/*/pack.json`. Earlier Street Racing releases used Prompt Pursuit and the sphere kit. Their historical extraction and MIT notices stay with the project. [Vendor notices](vendor) · [Historical file-level provenance](PROVENANCE.json)
