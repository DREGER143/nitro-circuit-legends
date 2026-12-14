// node --import tsx trackgen/view/building-check.ts [--baseline]
// Inspect finished scenery batches at the oriented corners of each support. Use --baseline with the
// original build.ts to measure its placement datum where a footprint had no physical footing vertex.
import { readdirSync, readFileSync } from 'node:fs';
import { Mesh, Scene } from 'three';
import { generateTrack } from '../index';
import { ENVIRONMENTS } from '../../src/seams/ids';
import { FRAME_BUDGETS } from '../../src/kit3d/budget';
import { createMaterialSet } from '../../src/kit3d/materials';
import { PackLoader, type PackModule } from '../../src/kit3d/packs';
import { modules } from '../../src/packs/track-kit';
import { buildWorld } from '../../src/world/build';
import { buildGround } from '../../src/world/ground';
import { lookOf } from '../../src/world/looks';
import { decodeTrack } from '../../src/world/decode';
import { seaLevelOf } from '../../src/world/coast';
import { buildingFootprints, footprintCorners, legsOf, standOnLegs, wideBase } from '../../src/world/feet';

const baseline = process.argv.includes('--baseline');
const materials = createMaterialSet();
const packs = new PackLoader(materials, modules as unknown as Record<string, PackModule>);
const kit = { materials, packs, scene: new Scene(), budget: FRAME_BUDGETS.desktop };
const counts = new Map<string, { items: number; floatingItems: number; corners: number; floatingCorners: number }>();
let tracks = 0, worst = 0;
function check(json: unknown) {
  const track = decodeTrack(json);
  const { scenery, environment, time } = track.data;
  const ground = buildGround(track, lookOf(environment, time), { margin: 560, tiles: 3, cells: 129 });
  const shapes = scenery.kinds.map(spec => buildingFootprints(spec, kit));
  const samples = new Map<number, Map<number, number>>();
  const water = seaLevelOf(track.data);
  const items = [];
  for (const [k, x, z, yaw, scale] of scenery.items) {
    const spec = scenery.kinds[k];
    const base = shapes[k][0];
    if (!base || (base.naturalBase && !wideBase(base, scale))) continue;
    if (environment === 'coast' && ground.heightAt(x, z) < water + 0.2 &&
      !['track-boardwalk', 'track-pier-gate', 'track-lighthouse', 'track-surf-rock'].includes(spec.id)) continue;
    const feet = standOnLegs(x, z, yaw, scale, shapes[k].flatMap(footprintCorners), ground.heightAt).feet;
    for (const f of feet) {
      const u = Math.fround(f.x), v = Math.fround(f.z);
      if (!samples.has(u)) samples.set(u, new Map());
      samples.get(u)!.set(v, Infinity);
    }
    const legs = legsOf(spec);
    const original = legs ? standOnLegs(x, z, yaw, scale, legs, ground.heightAt).y : ground.standAt(x, z);
    items.push({ id: spec.id, feet, natural: !!base.naturalBase, original: environment === 'coast' ? Math.max(water, original) : original });
  }
  const world = buildWorld(track, kit);
  for (const mesh of world.root.children) {
    if (!(mesh instanceof Mesh) || mesh.matrixAutoUpdate) continue;
    const p = mesh.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const column = samples.get(p.getX(i));
      if (!column) continue;
      const z = p.getZ(i), old = column.get(z);
      if (old !== undefined && p.getY(i) < old) column.set(z, p.getY(i));
    }
  }
  for (const { id, feet, natural, original } of items) {
    const row = counts.get(id) ?? { items: 0, floatingItems: 0, corners: 0, floatingCorners: 0 };
    counts.set(id, row);
    let bad = 0;
    for (const f of feet) {
      const bottom = samples.get(Math.fround(f.x))!.get(Math.fround(f.z))!;
      // Bevels, round bases and open structures can have no original vertex at a bounding corner.
      // In the original build measure the placement datum there. A new footing must supply an actual vertex.
      const gap = (baseline && !natural ? Math.min(original, bottom) : bottom) - f.ground;
      if (gap > 0.3) bad++;
      worst = Math.max(worst, gap);
    }
    row.items++; row.corners += feet.length; row.floatingCorners += bad;
    if (bad) row.floatingItems++;
  }
  world.dispose();
  for (const g of [...ground.tiles, ...ground.sea, ...ground.glow]) g.dispose();
  tracks++;
}

for (const environment of ENVIRONMENTS) for (let seed = 0; seed < 8; seed++) {
  check(JSON.parse(JSON.stringify(generateTrack({ environment, seed, index: 0, carClass: 'kart', length: 'medium', layout: 'mixed' }))));
}
const cup = new URL('../../assets/tracks/', import.meta.url);
for (const file of readdirSync(cup).filter(f => /^race-.*\.json$/.test(f)).sort()) check(JSON.parse(readFileSync(new URL(file, cup), 'utf8')));
packs.dispose();
materials.dispose();
console.table(Object.fromEntries([...counts].sort()));
const rows = [...counts.values()];
const sum = (key: keyof typeof rows[number]) => rows.reduce((n, row) => n + row[key], 0);
console.log(`${tracks} tracks, ${sum('floatingItems')}/${sum('items')} floating items, ${sum('floatingCorners')}/${sum('corners')} floating corners, worst ${worst.toFixed(2)} m`);
if (!baseline && sum('floatingCorners')) process.exitCode = 1;
