// buildWorld (seam: src/seams/track.ts): the environment's light, fog and sky, the ground, the road with its
// kerbs and barriers, the start gantry with its lamps, boost pads, item boxes, and the scenery baked into static
// batches by area. Everything static is merged; what moves (boxes, lamps, pads) is pooled or owns one material.
import { Group, Matrix4, Mesh, MeshBasicMaterial, Object3D, Vector3, type BufferGeometry } from 'three';
import type { Track, TrackWorld, WorldKit } from '../seams/track';
import { createLightRig } from '../kit3d/lights';
import { createSky } from '../kit3d/sky';
import { StaticBatch, type PackObject } from '../kit3d/packs';
import { buildGround } from './ground';
import { seaLevelOf } from './coast';
import { lookOf } from './looks';
import { MeshBuilder, rgb, type V3 } from './mesh';
import { createTrackQuery } from './query';
import { bakeLifeScenery, createLife, selectLifeParts } from './life';
import { buildRoad } from './road';
import { createHazardView } from './hazards';
import { addFoundations, buildingFootprints, footprintCorners, groundNaturalBase, standOnLegs, wideBase } from './feet';
import { createBranding } from './branding';
import { pageMaterial } from './page-materials';
import { phoneSkips } from './sponsors';

/** The generator's class scale (trackgen/classes.ts), for the size of props on the road. */
const CLASS_SCALE = { kart: 1, regular: 1.45, scifi: 1.8 } as const;
const SKY_RADIUS = 1400;
const AREA = 170;
const FAR_AREA = 420;
const WATER_PROPS = new Set(['track-boat', 'track-buoy', 'track-boardwalk', 'track-surf-rock', 'track-pier-gate', 'track-lighthouse']);

export function buildWorld(track: Track, kit: WorldKit): TrackWorld {
  const { data } = track;
  const { scene, materials, packs, budget } = kit;
  const phone = budget.tier !== 'desktop';
  const look = lookOf(data.environment, data.time);
  const scale = CLASS_SCALE[data.carClass];
  const query = createTrackQuery(track);
  const root = new Group();
  root.name = 'track-world';
  scene.add(root);
  const owned: BufferGeometry[] = [];
  const ownedMaterials: { dispose(): void }[] = [];
  // The glowing materials whose colour changes (pads, lamps, box cores): clones of the kit's unlit material made once
  // for the page (page-materials.ts) and re-used by every world, so no course change compiles a shader; white again
  // at each build.
  const ownUnlit = (key: string) => { const material = pageMaterial(materials, key, () => materials.unlit.clone()); material.color.setHex(0xffffff); return material; };
  const spawned: PackObject[] = [];
  const addMesh = (geometry: BufferGeometry, cast: boolean, unlit = false) => {
    const mesh = new Mesh(geometry, unlit ? materials.unlit : materials.lit);
    mesh.castShadow = cast;
    mesh.receiveShadow = !unlit;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    root.add(mesh);
    owned.push(geometry);
    return mesh;
  };

  // Light, fog, sky.
  const lights = createLightRig(scene, budget, look.light);
  lights.setSun(look.sun[0], look.sun[1], look.sun[2]);
  lights.fog.density = look.fogDensity;
  const sky = createSky(root, materials, new Vector3(...look.sun), look.sky, { radius: SKY_RADIUS, clouds: look.clouds, seed: data.seed });

  // Ground, road, barriers.
  const ground = buildGround(track, look, { margin: phone ? 420 : 560, tiles: 3, cells: phone ? 87 : 129 });
  for (const tile of ground.tiles) addMesh(tile, false);
  for (const water of ground.sea) addMesh(water, false).receiveShadow = false;
  for (const lava of ground.glow) addMesh(lava, false, true);
  const road = buildRoad(track, query, look, scale, 48, ground.heightAt);
  for (const chunk of road.chunks) addMesh(chunk, true);
  for (const chunk of road.glow) addMesh(chunk, false, true);

  // Boost pads: chevrons on a dark plate, one unlit mesh whose colour pulses.
  const padMesh = new MeshBuilder();
  const padBase = rgb(look.pad.base), padGlow = rgb(look.pad.glow);
  const lift = (d: number, o: number, h: number): V3 => { const f = query.pointAt(d, o); return [f.x, f.y + h, f.z]; };
  for (const pad of data.pads) {
    const d0 = pad.distance, d1 = pad.distance + pad.length, w = pad.width / 2, o = pad.offset;
    padMesh.quad(lift(d0, o - w, 0.03), lift(d0, o + w, 0.03), lift(d1, o + w, 0.03), lift(d1, o - w, 0.03), padBase);
    for (let k = 0; k < 3; k++) {
      const a = d0 + pad.length * (0.12 + k * 0.28), tip = a + pad.length * 0.18, t = pad.length * 0.08;
      for (const side of [-1, 1]) {
        const outer = o + side * w * 0.78;
        const quad = [lift(a, outer, 0.05), lift(tip, o, 0.05), lift(tip + t, o, 0.05), lift(a + t, outer, 0.05)];
        if (side > 0) padMesh.quad(quad[0], quad[3], quad[2], quad[1], padGlow);
        else padMesh.quad(quad[0], quad[1], quad[2], quad[3], padGlow);
      }
    }
  }
  const padMaterial = ownUnlit('pads');
  const padGeometry = padMesh.build();
  const pads = padGeometry ? new Mesh(padGeometry, padMaterial) : null;
  if (pads && padGeometry) { root.add(pads); owned.push(padGeometry); }

  // Start gantry over the line, its front toward the grid.
  const start = query.pointAt(0, 0);
  const gantry = packs.spawn('track-gantry', { span: Math.round(Math.min(30, Math.max(12, (track.wallLeft[0] + track.wallRight[0]) - 1))) });
  spawned.push(gantry);
  const centreOffset = (track.wallRight[0] - track.wallLeft[0]) / 2;
  gantry.object.position.set(start.x + start.rightX * centreOffset, start.y + 0.0, start.z + start.rightZ * centreOffset);
  gantry.object.rotation.y = Math.atan2(-start.forwardX, -start.forwardZ);
  gantry.object.scale.setScalar(Math.max(1, Math.sqrt(scale)));
  root.add(gantry.object);
  const lamps: MeshBasicMaterial[] = [];
  for (let k = 0; k < 5; k++) {
    const lamp = gantry.object.getObjectByName(`lamp-${k}`) as Mesh | undefined;
    if (!lamp) continue;
    const material = ownUnlit(`gantry-lamp-${k}`);
    lamp.material = material;
    lamps.push(material);
  }

  // Item boxes: pooled objects, the cores share one pulsing material.
  const coreMaterial = ownUnlit('box-cores');
  const boxes: { object: Object3D; active: boolean; grow: number; spin: number }[] = [];
  for (const [index, box] of data.boxes.entries()) {
    const item = packs.spawn('track-item-box', {});
    spawned.push(item);
    const f = query.pointAt(box.distance, box.offset);
    item.object.position.set(f.x, f.y + 1.05 * Math.sqrt(scale), f.z);
    item.object.scale.setScalar(Math.sqrt(scale));
    const core = item.object.getObjectByName('core') as Mesh | undefined;
    if (core) core.material = coreMaterial;
    root.add(item.object);
    boxes.push({ object: item.object, active: true, grow: 1, spin: index * 0.7 });
  }

  // Scenery: one static batch per area and band; far relief never casts a shadow.
  const lifeParts = selectLifeParts(track, kit, ground, query);
  const kinds = data.scenery.kinds;
  const batches = new Map<string, { batch: StaticBatch; cast: boolean }>();
  // The sponsor boards actually drawn (a phone drops some): the creator's billboard image goes on a few of them.
  const boardsDrawn: { row: readonly number[]; matrix: Matrix4 }[] = [];
  const footprints = kinds.map(spec => buildingFootprints(spec, kit));
  const foundations = new Map<StaticBatch, MeshBuilder>();
  const liveSills = new Map<string, number>();
  const stoneHex = { mountains: 0xa7a5a0, cliffs: 0xa47756, coast: 0xb2a48b, city: 0x485569,
    hills: 0x94938b, crater: 0x655d61 }[look.relief];
  const stone = rgb(stoneHex), cap = rgb(stoneHex, 1.16);
  const matrix = new Matrix4(), place = new Matrix4(), turn = new Matrix4(), size = new Matrix4();
  for (const [k, row] of data.scenery.items.entries()) {
    const [kind, x, z, yaw, s, band] = row;
    if (phone && phoneSkips(data.scenery, row, k)) continue;
    const spec = kinds[kind];
    if (!spec || !packs.has(spec.id)) continue;
    // On an island nothing that belongs on land stands in the water.
    if (look.relief === 'coast' && !WATER_PROPS.has(spec.id) && ground.heightAt(x, z) < seaLevelOf(data) + 0.2) continue;
    // Near props batch by 170 m areas (culled with the camera and the shadow), far ones by 420 m areas.
    const area = band === 2 ? FAR_AREA : AREA;
    const key = `${Math.floor(x / area)},${Math.floor(z / area)},${band === 2 ? 'far' : 'near'}`;
    let entry = batches.get(key);
    if (!entry) batches.set(key, (entry = { batch: new StaticBatch(), cast: band !== 2 }));
    const batch = lifeParts.batchFor(entry.batch, row);
    const motion = lifeParts.motions.get(row);
    let at = ground.standAt(x, z);
    if (look.relief === 'coast') at = Math.max(seaLevelOf(data), at);
    const base = footprints[kind][0];
    if (base && !base.naturalBase && motion !== 'omit') {
      let walls = foundations.get(batch);
      if (!walls) foundations.set(batch, (walls = new MeshBuilder()));
      at = addFoundations(walls, footprints[kind], x, z, yaw, s, at, ground.heightAt, stone, cap);
      if (motion) liveSills.set(x + ',' + z, at);
    }
    place.makeTranslation(x, at, z);
    turn.makeRotationY(yaw);
    size.makeScale(s, s, s);
    matrix.multiplyMatrices(place, turn).multiply(size);
    if (spec.id === 'track-billboard') boardsDrawn.push({ row, matrix: matrix.clone() });
    // Preserve the silhouette and any moving parts of a broad natural landmark. Only the buried
    // band of its fixed mesh extends to the slope, using the model's original rock, snow or earth.
    if (base?.naturalBase && wideBase(base, s)) {
      const { feet } = standOnLegs(x, z, yaw, s, footprintCorners(base), ground.heightAt);
      if (feet.some((foot, i) => at + base.naturalBase![i][1] * s > foot.ground + 0.05)) {
        const local = new StaticBatch();
        bakeLifeScenery(local, spec, matrix, kit, motion);
        for (const mesh of local.build(materials)) {
          groundNaturalBase(mesh.geometry, at, s, ground.heightAt);
          batch.addGeometry(mesh.geometry, mesh.material === materials.unlit);
        }
        continue;
      }
    }
    bakeLifeScenery(batch, spec, matrix, kit, motion);
  }
  for (const [batch, walls] of foundations) {
    const geometry = walls.build();
    if (geometry) batch.addGeometry(geometry);
  }
  for (const { batch, cast } of batches.values()) {
    for (const mesh of batch.build(materials, { castShadow: cast, receiveShadow: true })) {
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
      owned.push(mesh.geometry);
    }
  }
  packs.flush();

  let triangles = 0, drawCalls = 0;
  root.traverse(node => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    drawCalls++;
    const g = mesh.geometry;
    triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });

  // Animated crowds, cables and screens share the exact placement of their baked structure.
  const life = createLife(track, look, kit, { ...ground,
    standAt: (x, z) => liveSills.get(x + ',' + z) ?? ground.standAt(x, z),
  }, query, root, lifeParts);
  // Hazards on the road (drawn from hazardsAt; the switch hides them). Counted apart: they move.
  const hazards = createHazardView(track, kit, ground.heightAt);
  root.add(hazards.root);
  // The start straight's banner, which carries the game's title once setBranding gives it.
  const branding = createBranding(track, query, look, kit, scale, boardsDrawn);
  root.add(branding.root);

  let clock = 0, lit = 0, features = { boostPads: true, items: true };
  const setStartLights = (count: number) => {
    lit = count;
    for (let k = 0; k < lamps.length; k++) {
      const on = count >= 6 || k < count;
      lamps[k].color.setHex(count >= 6 ? 0x3dff6a : on ? 0xff2a1a : 0x2a0a0a);
    }
  };
  setStartLights(0);

  return {
    root,
    lights,
    stats: { triangles: triangles + life.triangles + hazards.triangles + branding.triangles, drawCalls: drawCalls + life.drawCalls + hazards.drawCalls + branding.drawCalls },
    update(dt, cameraX, _cameraY, cameraZ, focusX, focusZ) {
      clock += dt;
      life.update(dt, focusX, focusZ, cameraX, _cameraY, cameraZ);
      sky.object.position.set(cameraX, 0, cameraZ);
      hazards.setCamera(cameraX, _cameraY, cameraZ);
      lights.follow(focusX, focusZ);
      const pulse = 0.7 + 0.3 * Math.sin(clock * 7);
      padMaterial.color.setRGB(pulse, pulse, pulse);
      const glow = 0.75 + 0.25 * Math.sin(clock * 4);
      coreMaterial.color.setRGB(glow, glow, glow);
      for (const box of boxes) {
        box.grow = box.active ? Math.min(1, box.grow + dt * 2.5) : 0;
        box.object.visible = features.items && box.grow > 0.01;
        box.object.rotation.set(0.35, clock * 1.6 + box.spin, 0.2);
        box.object.scale.setScalar(Math.sqrt(scale) * box.grow * (1 + 0.04 * Math.sin(clock * 5 + box.spin)));
      }
      if (lit === 0 && lamps.length) setStartLights(0);
    },
    setBox(index, active) {
      const box = boxes[index];
      if (box) box.active = active;
    },
    setStartLights,
    setRaceTime(seconds) { hazards.setRaceTime(seconds); },
    setBranding(next) { branding.set(next); },
    setFeatures(next) {
      features = { boostPads: next.boostPads, items: next.items };
      hazards.setVisible(next.hazards ?? true);
      if (pads) pads.visible = next.boostPads;
      for (const box of boxes) box.object.visible = next.items && box.grow > 0.01;
    },
    dispose() {
      life.dispose();
      hazards.dispose();
      branding.dispose();
      for (const object of spawned) object.dispose();
      sky.dispose();
      root.removeFromParent();
      for (const geometry of owned) geometry.dispose();
      for (const material of ownedMaterials) material.dispose();
      scene.remove(lights.hemisphere, lights.ambient, lights.sun, lights.sun.target);
      lights.sun.shadow.dispose();
      if (scene.fog === lights.fog) scene.fog = null;
    },
  };
}
