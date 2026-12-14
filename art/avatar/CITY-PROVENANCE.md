# Official PlayDrop Avatars in `gameplay_walk_drive_city` (`0.5.0`)

Every humanoid in the template (player, sidewalk pedestrians, vehicle drivers, and police officers) is an official `@playdrop/avatar` **0.3.5** character built on the canonical `playdrop-humanoid@1` rig (29 bones), 25 canonical visual parts, `playdrop-avatar-skin@3` PNG skin images, and canonical locomotion clips (`core_idle`, `core_walk`, `core_run`, `core_jump`, `core_sit`, `core_interact`).

## Reproducible Dependency Snapshot

Copied from the sibling templates and donor `playdrop-original-voxel-vice` (`069e31340f3d23fb0e4159fadd2fb0d47c025790`), built from `https://github.com/playdrop-ai/playdrop`. `avatar` 0.3.5 is from commit `5520596c8c6347c9921da972538d3b056b3dcea6` (avatar source commit `72d7e4a51caa24e932d61c4018345789e11d31b1`); `procedural` 0.1.3 is from commit `b15147ba7c93c69c043847818229d01f2d9ab86a`:

| Package | SHA-256 |
| --- | --- |
| `vendor/playdrop-avatar-0.3.5.tgz` | `0f9f65e76ea5bf782736083a33907a3a044c3daa8e156c960748782676fe3f20` |
| `vendor/playdrop-procedural-0.1.3.tgz` | `5759de12da48a736c32c181fa25ed40171d461c79bfff8837c6f1e11bc2db2d1` |

`build.mjs` aliases `three/webgpu`, `three/tsl`, and bare `three` imports from `@playdrop/avatar` to a single `three/src` module tree so `Object3D`, `Bone`, `Skeleton`, and `SkinnedMesh` instances are never duplicated.

## Canonical `playdrop-avatar-skin@3` Skins

Ten canonical `playdrop-avatar-skin@3` PNG outfits (256×320 lossless RGBA) and their editable `playdrop-avatar-skin-editor@1` `.skin.json` sources are retained in `assets/avatar/` from `playdrop-original-voxel-vice/assets/avatar/`:
- Player: `player-male.png`, `player-female.png`
- Police: `police-male.png`, `police-female.png`
- Civilians: `civ-casual-m.png`, `civ-casual-f.png`, `civ-jogger-m.png`, `civ-jogger-f.png`, `civ-worker-m.png`, `civ-worker-f.png`

## Single-Draw Merged Mesh & Sampled Canonical Clips (`src/avatar.ts`)

1. **Creation**: `createOfficialAvatar(skin)` calls `createAvatarFromSkinImage(skin, { renderMode: "box", joints: "on", showSkeleton: false })`, detaches viewer-only debug helpers and demo weapon attachments, and collects the 29 canonical bones (`mixamorig:*` and `jointflex:*`).
2. **Single-Draw Merge**: Because all 10 skins use opaque, non-transmissive, non-emissive PBR materials (`mergeableSkin(skin) === true`), all 25 canonical part atlases are packed with 1-texel replicated gutters into a shared `CityAvatarAtlas` and the 25 part geometries are concatenated into a single `SkinnedMesh` bound to the official 29-bone skeleton (1 draw call per humanoid).
3. **Sampled Canonical Clips**: During release generation, one sampler instance per template (`humanoid_male_v1`, `humanoid_female_v1`) seeks through the official `capabilities.timeline` clips (`core_idle`, `core_walk`, `core_run`, `core_jump`, `core_sit`, `core_interact`) at 30 Hz and stores local bone transforms plus measured planted-foot `groundSpeed`. Runtime playback interpolates these samples at foot-locked cadence (`speed / clip.groundSpeed`), applies turn lean on the spine, and solves the 9 `jointflex:*` helper bones (`solveHelpers()`).

## 0.5.0: the loader is shared, the render mode is a parameter

- The integration described above now lives in the shared 3D kit, `src/kit3d/avatar.ts` (one source: `contract/kit3d/avatar.ts`); `src/avatar.ts` only names the city's ten skins. Every character (player, pedestrians, riders, hostile groups) is created by the package (`createAvatarFromSkinImage`), decoded from PNG bytes (`decodeAvatarSkinPng`), then merged to one skinned mesh on one shared atlas and one shared material.
- The package's two render modes are used as the package intends: `AvatarSystem.loadFromUrls(urls, { renderMode })` takes `box` or `voxel`, and the city passes the mode that matches `params.worldStyle`. In `voxel` the outer layer of a skin (hair, hats, armour) is real voxels: the merge keeps them, with one flat atlas patch per skin material (`tests/next-kit3d.test.ts` proves it on the package's astronaut skin).
- The ten skins now carry an outer head layer, so `voxel` shows hair and hats as voxels. It is derived, not drawn: `node --import tsx scripts/avatar-outer-layer.mts` raises every hair and hat texel of the head's inner faces into the outer layer of the `.skin.json`, recompiles the PNG with the package's compiler and checks that it decodes to the same skin. In `box` mode the package projects the layer back onto the head, so the default look is unchanged. The PNGs in `assets/avatar/` are therefore no longer byte-identical to the donor's (the table of hashes above describes the two vendored packages, which are unchanged).
- **Not done: skins from the avatars pack.** The ten PNGs in `assets/avatar/` are still the `playdrop-avatar-skin@3` outfits that came with the Voxel Vice donor, with their editor sources. They are valid package skins, but they are not the first-party skins of the avatars pack. From this worker the avatars pack could not be read (`playdrop search` answered 403 and no `playdrop/asset-pack/avatars` item is listed for the account). Next step: pin pack skins the way `src/packs/city-kit/` pins the city kit (a copy with version and hash, placed by `contract/sync-kit.mjs`) and map the ten roles onto them.

Release builds store the atlas, mesh attributes, bind poses and six sampled clips in `dist/assets/avatar/actors.bin`. Development loads the authoring package directly. `tests/avatar-cache.test.ts` compares vertices, atlas pixels and sampled poses against the live package in both render modes.
