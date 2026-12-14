// Scenery animation shares the world clock and the kit materials.
import { BufferGeometry, Float32BufferAttribute, Color, Group, Matrix4, Mesh, Object3D } from 'three';
import { StaticBatch } from '../kit3d/packs';
import { batchRigidParts } from '../packs/vehicles-kit/_shared/rigid-batches';
import { gripHeight } from '../packs/track-kit/_shared/gondola';
import { RIG_SLOTS } from '../cars/rig';
import type { SceneryKind, Track, TrackQuery, WorldKit } from '../seams/track';
import { seaLevelOf } from './coast';
import type { Ground } from './ground';
import type { Look } from './looks';
import { phoneSkips } from './sponsors';
import { pageMaterial } from './page-materials';

const atmosphere = new Set(['track-dust-devil', 'track-tumbleweed', 'track-gull-flock', 'track-sky-traffic']);
type Motion = 'spin' | 'flag' | 'crowd' | 'bunting' | 'boat' | 'flock' | 'brush' | 'vortex' | 'screen' | 'stream' | 'tram' | 'steam' | 'melt';
type Tick = (time: number, dt: number, x: number, z: number) => void;
const byEnvironment: Record<string, Record<string, Motion>> = {
  alpine: { 'track-cable-pylon': 'tram', 'track-flag-row': 'flag' },
  volcano: { 'track-steam-vent': 'steam', 'track-lava-pool': 'melt' },
  circuit: { 'track-big-wheel': 'spin', 'track-grandstand': 'crowd', 'track-flag-row': 'flag' },
  coast: { 'track-boat': 'boat', 'track-flag-row': 'flag', 'track-pier-gate': 'bunting', 'track-gull-flock': 'flock' },
  canyon: { 'track-dust-devil': 'vortex', 'track-tumbleweed': 'brush' },
  neon: { 'track-neon-sign': 'screen', 'track-billboard': 'screen', 'track-sky-traffic': 'stream' },
};

function pedaloLevel(track: Track, x: number, z: number) {
  for (const pool of track.data.crossings ?? []) {
    const span = (pool.upper.to - pool.upper.from + track.lap) % track.lap;
    if (Math.hypot(x - pool.x, z - pool.z) > span / 2 + 6) continue;
    const lower = (pool.lower.to - pool.lower.from + track.lap) % track.lap;
    const i = Math.round((pool.lower.from + lower / 2) / track.step) % track.count;
    return track.y[i] - 1.3;
  }
  return seaLevelOf(track.data) - 0.02;
}

/** Select the same placements for the static bake and the live layer, including previously saved tracks. */
export function selectLifeParts(track: Track, kit: WorldKit, ground: Ground, query: TrackQuery) {
  const { scenery, environment } = track.data, phone = kit.budget.tier !== 'desktop';
  const limits: Record<Motion, number> = {
    tram: 1, steam: Infinity, melt: Infinity, spin: 1, flag: RIG_SLOTS * 2, crowd: phone ? 2 : 4, bunting: 1, boat: phone ? 5 : RIG_SLOTS * 2, flock: 1,
    brush: phone ? 2 : 3, vortex: phone ? 2 : 3, screen: Infinity, stream: phone ? 2 : 3,
  };
  const chosen = new Map<number[], Motion | 'omit'>();
  const candidates: { row: number[]; motion: Motion; distance: number; infieldBoat: boolean }[] = [];
  for (const [index, row] of scenery.items.entries()) {
    const [kind, x, z, , , band] = row, spec = scenery.kinds[kind];
    const motion = byEnvironment[environment]?.[spec?.id];
    if (!motion || spec.params.animate === false || !kit.packs.has(spec.id) || spec.params.fixture === 'floodlight') continue;
    if (phone && phoneSkips(scenery, row, index)) continue;
    if (environment === 'coast' && motion === 'flag' && ground.heightAt(x, z) < seaLevelOf(track.data) + 0.2) continue;
    const infieldBoat = motion === 'boat' && spec.params.kind === 'pedalo';
    if (infieldBoat) {
      const water = pedaloLevel(track, x, z), yaw = row[3], size = row[4];
      // A small cove can dry out on the coarser phone mesh. Test the full hull.
      const dry = [-1.1, 1.1].some(u => [-1.8, 0, 1.8].some(v =>
        ground.heightAt(x + size * (u * Math.cos(yaw) + v * Math.sin(yaw)),
          z + size * (v * Math.cos(yaw) - u * Math.sin(yaw))) > water - 0.2));
      if (dry) { chosen.set(row, 'omit'); continue; }
    }
    const p = query.locate(x, z);
    const f = query.pointAt(p.distance, 0);
    candidates.push({ row, motion, infieldBoat, distance: Math.hypot(x - f.x, z - f.z) });
  }
  candidates.sort((a, b) => Number(b.infieldBoat) - Number(a.infieldBoat) || a.distance - b.distance);
  const flagRows = candidates.filter(c => c.motion === 'flag');
  if (phone) limits.flag = Math.min(RIG_SLOTS, Math.ceil(flagRows.length * 0.65));
  for (const { row, motion } of candidates) {
    if (limits[motion] <= 0) {
      if (motion === 'boat') chosen.set(row, 'omit');
      continue;
    }
    chosen.set(row, motion);
    limits[motion]--;
  }
  // Fold the area's static props into four cullable districts. A long night-city or
  // canyon layout can span dozens of original areas; far relief keeps its own shadow band.
  const districts = new Map<number, StaticBatch>();
  const { minX, maxX, minZ, maxZ } = track.data.bounds;
  // Each pickup has two independently moving meshes. Leave those draws available
  // on pickup-heavy layouts by sharing the two scenery shadow bands across districts.
  const densePickups = track.data.boxes.length >= 14;
  function batchFor(batch: StaticBatch, row: number[]) {
    const quadrant = (row[1] > (minX + maxX) / 2 ? 1 : 0) + (row[2] > (minZ + maxZ) / 2 ? 2 : 0);
    const key = (densePickups ? 0 : quadrant) + (row[5] === 2 ? 4 : 0);
    const existing = districts.get(key);
    if (existing) return existing;
    districts.set(key, batch);
    return batch;
  }
  return { motions: chosen, batchFor };
}

function spawnFixture(kit: WorldKit, spec: SceneryKind, motion: Motion) {
  return kit.packs.spawn(spec.id, motion === 'crowd' ? { ...spec.params, cheer: true } : spec.params);
}

/** Bake the fixed structure into its original area. A standalone weather/traffic row is always live or culled. */
export function bakeLifeScenery(batch: StaticBatch, spec: SceneryKind, matrix: Matrix4, kit: WorldKit, motion?: Motion | 'omit') {
  if (atmosphere.has(spec.id) || motion === 'boat' || motion === 'omit') return;
  if (!motion) { kit.packs.bake(batch, spec.id, spec.params, matrix); return; }
  const fixture = spawnFixture(kit, spec, motion);
  fixture.parts[motion]?.removeFromParent();
  batch.addObject(fixture.object, matrix);
  fixture.dispose();
}

export function createLife(track: Track, look: Look, kit: WorldKit, ground: Ground, query: TrackQuery, root: Group,
  placements = selectLifeParts(track, kit, ground, query)) {
  const group = new Group();
  group.name = 'track-life';
  root.add(group);
  const ticks: Tick[] = [], owned: { dispose(): void }[] = [];
  const flags: Group[] = [], boats: Group[] = [];
  const wisps: Object3D[] = [];
  const screens = new Map<string, StaticBatch>();
  const { materials } = kit;
  const sea = seaLevelOf(track.data);

  // Reuse the game's fourteen-joint rigid draw. Each original Group remains the animated pivot.
  // The helper caches by its first source geometry. A world batch has unique placements, so give it
  // a private cache key even when two laps borrow the same flag or boat prototype.
  function rig(parent: Object3D, name: string, pivots: Object3D[]) {
    for (let start = 0; start < pivots.length; start += RIG_SLOTS) {
      const batch = new Group();
      batch.name = name;
      parent.add(batch);
      for (const pivot of pivots.slice(start, start + RIG_SLOTS)) batch.add(pivot);
      const first = batch.getObjectByName('lit') as Mesh;
      first.geometry = first.geometry.clone();
      const key = first.geometry;
      batch.traverse(node => {
        if ((node as Mesh).isMesh) (node as Mesh).receiveShadow = false;
      });
      owned.push({ dispose: batchRigidParts(batch) });
      key.dispose();
    }
  }

  function wheel(rotor: Object3D) {
    const cabins = Array.from({ length: 16 }, (_, j) => rotor.getObjectByName(`cabin-${j}`)!);
    rig(rotor, 'gondolas', cabins);
    ticks.push(time => {
      const angle = time * 0.095;
      rotor.rotation.z = angle;
      for (let j = 0; j < cabins.length; j++) cabins[j].rotation.z = -angle;
    });
  }

  for (const [row, motion] of placements.motions) {
    if (motion === 'omit') continue;
    const [kind, x, z, yaw, scale] = row, spec = track.data.scenery.kinds[kind];
    const fixture = spawnFixture(kit, spec, motion);
    const part = fixture.parts[motion];
    if (!part) { fixture.dispose(); continue; }
    const base = new Group();
    const waterY = motion === 'boat' && spec.params.kind === 'pedalo' ? pedaloLevel(track, x, z) : sea;
    const y = motion === 'boat' || motion === 'flock' ? waterY :
      look.relief === 'coast' ? Math.max(sea, ground.standAt(x, z)) : ground.standAt(x, z);
    base.name = spec.id;
    base.position.set(x, y, z);
    base.rotation.y = yaw;
    base.scale.setScalar(scale);
    base.add(part);
    base.updateMatrixWorld(true);
    part.traverse(n => {
      const mesh = n as Mesh;
      if (!mesh.isMesh) return;
      mesh.material = motion === 'melt' || motion === 'screen' || motion === 'stream' ? materials.unlit : materials.lit;
      mesh.castShadow = false;
    });
    const phase = x * 0.31 + z * 0.19;
    if (motion === 'flag') {
      flags.push(base);
      ticks.push(t => {
        const wave = 3.7 * t + phase;
        // Every point sewn to a mast stays on local z=0 as the folds fill and relax.
        part.scale.z = 1.38 + 0.95 * Math.sin(wave) + 0.26 * Math.sin(wave * 2.3);
      });
    } else if (motion === 'screen' || motion === 'melt') {
      let batch = screens.get(spec.id);
      if (!batch) screens.set(spec.id, batch = new StaticBatch());
      batch.addObject(base);
    } else {
      if (motion === 'boat') boats.push(base); else group.add(base);
      if (motion === 'spin') wheel(part);
      if (motion === 'tram') {
        const half = Number(spec.params.span) / 2, height = Number(spec.params.height);
        const cars = [fixture.parts['valley-car'], fixture.parts['summit-car']];
        ticks.push(t => {
          // A reversible aerial tram slows at the opposing terminals. Its grip follows
          // the same piecewise-linear rope as the model, including on the uphill side.
          const travel = 0.92 * Math.sin(t * 2.1 / half + 0.38);
          for (let k = 0; k < cars.length; k++) {
            const u = k ? travel : -travel;
            cars[k].position.x = half * u;
            cars[k].position.y = gripHeight(u, height);
          }
        });
      }
      if (motion === 'steam') {
        const cone = spec.params.kind === 'cinder cone';
        const throat = part.localToWorld(fixture.parts['wisp-0'].position.clone());
        for (let j = 0; j < 3; j++) {
          const puff = fixture.parts['wisp-' + j];
          group.attach(puff);
          wisps.push(puff);
          ticks.push(t => {
            const u = (t * 0.24 + Math.abs(phase) + j / 3) % 1;
            const w = scale * Math.sin(Math.PI * u) * (0.73 + 1.1 * u);
            puff.scale.setScalar(Math.max(0.001, w));
            puff.position.set(throat.x + scale * (3 * u * u + 0.31 * Math.sin(6 * u + j)),
              throat.y + scale * (u * (cone ? 8.7 : 7.8) - 0.35), throat.z + scale * 0.61 * u);
          });
        }
        base.removeFromParent();
      }
      if (motion === 'bunting') ticks.push(t => { part.scale.z = 1.35 + 1.1 * Math.sin(3.8 * t + phase); });
      if (motion === 'crowd') {
        let near = false, elapsed = 2;
        ticks.push((_t, dt, fx, fz) => {
          const d2 = (fx - x) ** 2 + (fz - z) ** 2;
          if (!near && d2 < 60 ** 2) { near = true; elapsed = 0; }
          if (d2 > 68 ** 2) near = false;
          elapsed = Math.min(1.45, elapsed + dt);
          part.position.y = 0.41 * Math.sin(Math.PI * elapsed / 1.45) ** 2;
        });
      }
      if (motion === 'boat') ticks.push(t => {
        part.position.y = 0.19 * Math.sin(t * 1.47 + phase);
        part.rotation.z = 0.062 * Math.sin(t * 1.27 + phase);
        part.rotation.x = 0.026 * Math.sin(t * 1.66 + phase);
      });
      if (motion === 'flock') ticks.push(t => {
        const angle = t * 0.32 + phase;
        part.position.set(18 * Math.cos(angle), 11 + 1.5 * Math.sin(angle * 2), 12 * Math.sin(angle));
        part.rotation.set(0, Math.atan2(-18 * Math.sin(angle), 12 * Math.cos(angle)), 0.16);
        part.scale.y = 0.95 + 0.84 * Math.sin(t * 5.8);
      });
      if (motion === 'stream') {
        part.position.y = Number(spec.params.altitude ?? 18);
        // One dash spacing per cycle. Only the two distant end lights exchange places.
        ticks.push(t => { part.position.x = ((t * 10 + Math.abs(phase)) % 9) - 4.5; });
      }
      if (motion === 'brush' || motion === 'vortex') {
        const brush = motion === 'brush', radius = brush ? 7.5 : 6.5;
        // Sample the rendered terrain on the swept line once. Ground queries allocate interpolation tuples.
        const heights = new Float64Array(33);
        for (let j = 0; j < heights.length; j++) {
          const dx = radius * (j / 16 - 1) * scale;
          heights[j] = (ground.heightAt(x + dx * Math.cos(yaw), z - dx * Math.sin(yaw)) - y) / scale;
        }
        ticks.push(t => {
          const u = 0.5 + 0.5 * Math.sin(t * (brush ? 0.61 : 0.24) + phase);
          const fj = u * 32, j = Math.min(31, Math.floor(fj));
          part.position.x = (2 * u - 1) * radius;
          part.position.y = heights[j] + (heights[j + 1] - heights[j]) * (fj - j);
          if (brush) {
            part.position.y += 0.94 + 0.07 * Math.abs(Math.sin(3.2 * t + phase));
            part.rotation.z = -part.position.x;
          } else part.rotation.y = 1.7 * t + phase;
        });
      }
    }
    // Spawned clones borrow prototype geometry. Their fixed structure can go now.
    fixture.dispose();
  }

  rig(group, 'geothermal-steam', wisps);
  rig(group, 'flag', flags);
  rig(group, 'track-boat', boats);
  for (const [id, batch] of screens) {
    const mesh = batch.build(materials)[0], tint = pageMaterial(materials, `life-screen-${id}`, () => materials.unlit.clone()); // made once for the page
    mesh.name = id === 'track-lava-pool' ? 'pulsing-lava' : id + '-screens';
    mesh.material = tint;
    group.add(mesh);
    tint.color.setHex(0xffffff);
    owned.push(mesh.geometry);
    if (id === 'track-lava-pool') {
      const crust = new Color(0xe79b71), hot = new Color(0xfff1ca);
      ticks.push(t => { tint.color.lerpColors(crust, hot, 0.5 + 0.5 * Math.sin(t * 1.7)); });
      continue;
    }
    const a = new Color(id === 'track-billboard' ? 0xffacdf : 0xffa4ad);
    const b = new Color(id === 'track-billboard' ? 0x84f6ff : 0x9afffa);
    const offset = id === 'track-billboard' ? 2.4 : 0;
    ticks.push(t => { tint.color.lerpColors(a, b, 0.5 + 0.5 * Math.sin(t * 1.1 + offset)); });
  }

  // A camera-centred sampling volume over world-anchored flakes. Wrapping each flake
  // separately keeps ash moving past a speeding kart without a draw per particle.
  let ash: ((t: number, x: number, y: number, z: number) => void) | undefined;
  if (track.data.environment === 'volcano') {
    const count = kit.budget.tier === 'desktop' ? 96 : 48;
    const geometry = new BufferGeometry(), positions = new Float32BufferAttribute(new Float32Array(count * 9), 3);
    const colors: number[] = [], flakes: number[][] = [], wrap = (n: number, width: number) => n - width * Math.floor(n / width + 0.5);
    for (let i = 0; i < count; i++) {
      const tone = new Color(i % 9 === 0 ? '#d48354' : i % 3 === 0 ? '#b6a5a2' : '#988e90');
      for (let j = 0; j < 3; j++) colors.push(tone.r, tone.g, tone.b);
      flakes.push([i * 17.73, i * 7.31, i * 23.81, 0.018 + (i % 7) * 0.012]);
    }
    geometry.setAttribute('position', positions);
    // The same vertex layout as every other unlit mesh of the world (position, normal, colour), so the shared unlit
    // material submits the shader text it already submits (a layout without normals compiled two new stages).
    geometry.setAttribute('normal', new Float32BufferAttribute(new Float32Array(count * 9).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    const mesh = new Mesh(geometry, materials.unlit);
    mesh.name = 'windblown-ash';
    mesh.frustumCulled = false;
    group.add(mesh);
    owned.push(geometry);
    ash = (t, x, y, z) => {
      mesh.position.set(x, y, z);
      for (let i = 0; i < count; i++) {
        const [sx, sy, sz, radius] = flakes[i], a = 1.7 * t + sx;
        const px = wrap(sx + t * 0.92 + 0.45 * Math.sin(a) - x, 37);
        const py = wrap(sy - t * (0.75 + radius * 3) - y, 15);
        const pz = wrap(sz + t * 0.36 - z, 37), dx = radius * Math.cos(a), dz = radius * Math.sin(a);
        positions.setXYZ(i * 3, px - dx, py, pz - dz);
        positions.setXYZ(i * 3 + 1, px + dx, py + radius * 0.5, pz + dz);
        positions.setXYZ(i * 3 + 2, px + dz, py + radius * 1.5, pz - dx);
      }
      positions.needsUpdate = true;
    };
  }

  let time = 0, drawCalls = 0, triangles = 0;
  function update(dt: number, focusX: number, focusZ: number, cameraX = 0, cameraY = 0, cameraZ = 0) {
    time += dt;
    ash?.(time, cameraX, cameraY, cameraZ);
    for (let i = 0; i < ticks.length; i++) ticks[i](time, dt, focusX, focusZ);
  }
  update(0, Infinity, Infinity);
  group.traverse(node => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    drawCalls++;
    triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
  });
  return { drawCalls, triangles, update, dispose() {
    group.removeFromParent();
    for (const resource of owned) resource.dispose();
  } };
}
