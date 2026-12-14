// A development viewer for generated tracks (never part of the game): generates a track in the page, builds the world
// with the game's own code and kit, and shows it from the chase camera's height, from a low aerial and from above.
// Driven by trackgen/view/shoot.mjs through window.trackView.
import { PerspectiveCamera, Scene } from 'three';
// @ts-expect-error virtual module made by shoot.mjs
import { MODULES } from 'track-registry';
import { createMaterialSet } from '../../src/kit3d/materials';
import { PackLoader } from '../../src/kit3d/packs';
import { createWebGPURenderer, renderFrame } from '../../src/kit3d/renderer';
import { selectBudget } from '../../src/kit3d/budget';
import { decodeTrack, buildWorld, createTrackQuery, minimapOutline } from '../../src/world/index';
import type { TrackRequest, TrackWorld, Track } from '../../src/seams/track';
import { generateTrackDetailed } from '../index';

interface Shot { view: 'chase' | 'aerial' | 'top' | 'start' | 'pad' | 'box' | 'jump' | 'bank' | 'crest' | 'plunge' | 'under' | 'deck' | 'beneath' | 'hazard' | 'hazard2' | 'hazard3' | 'pit' | 'jump2' | 'jump3' | 'haz60' | 'haz20' | 'board' | 'boardside' | 'titleL' | 'titleR'; distance?: number; offset?: number }

const materials = createMaterialSet();
const packs = new PackLoader(materials, MODULES);
const container = document.getElementById('app')!;
const renderer = await createWebGPURenderer(container, { antialias: true });
const scene = new Scene();
const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 1600);
let world: TrackWorld | null = null;
let track: Track | null = null;
let lastBuild = { generateMs: 0, buildMs: 0 };

function size(width: number, height: number) {
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  (renderer.domElement as HTMLCanvasElement).style.width = width + 'px';
  (renderer.domElement as HTMLCanvasElement).style.height = height + 'px';
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

async function load(request: TrackRequest, tier: 'desktop' | 'mobile') {
  world?.dispose();
  const t0 = performance.now();
  const { track: data, stats } = generateTrackDetailed(request);
  const t1 = performance.now();
  track = decodeTrack(JSON.parse(JSON.stringify(data)));
  const built = buildWorld(track, { scene, materials, packs, budget: selectBudget(tier, tier === 'mobile') });
  world = built;
  // A test billboard image (1024 x 512): bold bands and a word, so the boards read in pictures.
  const test = document.createElement('canvas');
  test.width = 1024; test.height = 512;
  const g = test.getContext('2d')!;
  g.fillStyle = '#ffcc00'; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = '#e8203a'; g.fillRect(0, 0, 340, 512);
  g.fillStyle = '#111111'; g.font = '900 150px system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText('TEST', 400, 256);
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(170, 256, 120, 0, Math.PI * 2); g.fill();
  built.setBranding({ title: 'Grand Prix of the Sea', billboard: test });
  const t2 = performance.now();
  lastBuild = { generateMs: t1 - t0, buildMs: t2 - t1 };
  const outline = minimapOutline(track);
  // Anything that would draw nothing (Chrome warns "Draw with an index count of 0"): name it.
  const empties: string[] = [];
  scene.traverse(node => {
    const mesh = node as unknown as { isMesh?: boolean; isInstancedMesh?: boolean; count?: number; name: string; geometry?: { index: { count: number } | null; attributes: { position?: { count: number } }; drawRange: { count: number } } };
    if (!mesh.isMesh || !mesh.geometry) return;
    const g = mesh.geometry, count = g.index ? g.index.count : g.attributes.position?.count ?? 0;
    if (count === 0 || g.drawRange.count === 0 || (mesh.isInstancedMesh && mesh.count === 0)) empties.push(mesh.name || node.parent?.name || 'unnamed');
  });
  return { ...lastBuild, draws: stats.draws, lap: data.lap, fingerprint: data.fingerprint, corners: data.corners.length, scenery: data.scenery.items.length, world: built.stats, outlinePoints: outline.points.length / 2, empties };
}

function frame(shot: Shot) {
  if (!track || !world) throw new Error('no track');
  const query = createTrackQuery(track);
  const lap = track.lap;
  let fx = 0, fz = 0;
  const k = track.data.scenery.kinds.findIndex(x => x.id === 'track-billboard');
  const boardRow = shot.view === 'boardside' ? track.data.scenery.items.filter(r => r[0] === k)[shot.distance ?? 0] : undefined;
  if (boardRow) {
    // Off the road, 16 m in front of a sponsor board's face toward the road and a little to one side, looking at its feet.
    const [, bx, bz, yaw] = boardRow;
    const p = query.locate(bx, bz), road = query.pointAt(p.distance, 0);
    const towards = Math.sin(yaw) * (road.x - bx) + Math.cos(yaw) * (road.z - bz) >= 0 ? 1 : -1;
    const dx = Math.sin(yaw) * towards, dz = Math.cos(yaw) * towards;
    camera.up.set(0, 1, 0);
    camera.position.set(bx + dx * 16 + dz * 6, road.y + 3, bz + dz * 16 - dx * 6);
    camera.lookAt(bx, road.y + 1.5, bz);
    fx = bx; fz = bz;
  } else if (shot.view === 'top') {
    const b = track.data.bounds;
    const w = b.maxX - b.minX, h = b.maxZ - b.minZ;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const fov = (camera.fov * Math.PI) / 180;
    const height = (Math.max(h, w / camera.aspect) * 0.55) / Math.tan(fov / 2) + 20;
    camera.position.set(cx, height, cz + 0.01);
    camera.up.set(0, 0, -1);
    camera.lookAt(cx, 0, cz);
    fx = cx; fz = cz;
  } else {
    camera.up.set(0, 1, 0);
    // 'pad' and 'box': from the chase camera's height, a few metres before the first pad or box row.
    let bankAt = 0;
    if (shot.view === 'bank') { let best = 0; const t = track; t.bank.forEach((b, i) => { if (Math.abs(b) > best) { best = Math.abs(b); bankAt = i * t.step; } }); }
    if (shot.view === 'crest') { let best = -Infinity; const t = track; t.y.forEach((v, i) => { if (v > best) { best = v; bankAt = i * t.step + 10; } }); }
    if (shot.view === 'plunge') { let best = 0; const t = track; t.y.forEach((v, i) => { const g = t.y[(i + 4) % t.count] - v; if (g < best && !t.data.ramps.some(q => Math.abs(q.distance - i * t.step) < 40)) { best = g; bankAt = i * t.step; } }); }
    const target = shot.view === 'pad' ? track.data.pads[0]?.distance : shot.view === 'box' ? track.data.boxes[0]?.distance
      : shot.view === 'jump' || shot.view === 'jump2' || shot.view === 'jump3' ? (() => { const q = track.data.ramps[shot.view === 'jump' ? 0 : shot.view === 'jump2' ? 1 : 2]; return q ? q.distance - 10 : undefined; })() : shot.view === 'bank' || shot.view === 'crest' || shot.view === 'plunge' ? bankAt - 4
      : shot.view === 'under' && track.data.crossings?.[0] ? track.data.crossings[0].lower.from - 12
      : shot.view === 'beneath' && track.data.crossings?.[0] ? track.data.crossings[0].lower.from + ((track.data.crossings[0].lower.to - track.data.crossings[0].lower.from + track.lap) % track.lap) / 2 + 2
      : shot.view === 'deck' && track.data.crossings?.[0] ? track.data.crossings[0].upper.from - 40
      : shot.view === 'pit' ? track.lap - 250 * (track.data.carClass === 'kart' ? 1 : track.data.carClass === 'regular' ? 1.45 : 1.8)
      : shot.view === 'board' ? (() => { const k = track.data.scenery.kinds.findIndex(x => x.id === 'track-billboard'); const row = track.data.scenery.items.find(r => r[0] === k); return row ? query.locate(row[1], row[2]).distance - 22 : undefined; })()
      : shot.view === 'titleL' || shot.view === 'titleR' ? 70 * (track.data.carClass === 'kart' ? 1 : track.data.carClass === 'regular' ? 1.45 : 1.8) - 30
      : shot.view === 'haz60' || shot.view === 'haz20' ? (() => { const z = track.data.hazards?.[0]; return z ? z.distance - z.span + 6 - (shot.view === 'haz60' ? 60 : 20) : undefined; })()
      : shot.view.startsWith('hazard') ? (() => { const z = track.data.hazards?.[shot.view === 'hazard' ? 0 : shot.view === 'hazard2' ? 1 : 2]; return z ? z.distance - z.span * 0.6 - 4 : undefined; })() : undefined;
    const d = target !== undefined ? target - 6 : shot.distance ?? 0;
    const line = query.lineAt(d);
    const o = shot.view === 'titleL' || shot.view === 'titleR' ? (shot.view === 'titleL' ? -0.75 : 0.75) * track.halfWidth[Math.round(d / track.step) % track.count] : shot.offset ?? line.offset;
    const car = query.pointAt(d, o);
    const back = shot.view === 'aerial' ? 70 : shot.view === 'start' ? 16 : 7.5;
    const up = shot.view === 'aerial' ? 45 : shot.view === 'start' ? 6.5 : 3.1;
    const behind = query.pointAt(d - back, o);
    const ahead = query.pointAt(d + (shot.view === 'aerial' ? 40 : 14), o);
    camera.position.set(behind.x, behind.y + up, behind.z);
    camera.lookAt(ahead.x, ahead.y + (shot.view === 'aerial' ? 0 : 1.2), ahead.z);
    fx = car.x; fz = car.z;
    void lap;
  }
  // Hazard shots pick a moment when the zone is on (a gate's beam lit); others show 2.2 s into the race.
  const zone = shot.view.startsWith('haz') ? track.data.hazards?.[shot.view === 'hazard2' ? 1 : shot.view === 'hazard3' ? 2 : 0] : undefined;
  world.setRaceTime(zone && zone.motion === 'gate' ? zone.period * (((1 - zone.phase) % 1) + 0.2) : 2.2);
  world.update(1 / 60, camera.position.x, camera.position.y, camera.position.z, fx, fz);
  // From above the haze would hide the map: thin it for that shot only.
  const fog = scene.fog as { density: number } | null;
  const keep = fog?.density ?? 0;
  // From above: no clouds in the way, and a near plane that keeps the road above the verge in the depth buffer.
  const sky = scene.getObjectByName('kit-sky');
  if (shot.view === 'top') { if (fog) fog.density = 0.0002; if (sky) sky.visible = false; camera.near = 20; }
  camera.updateProjectionMatrix();
  renderFrame(renderer, scene, camera);
  if (fog) fog.density = keep;
  if (sky) sky.visible = true;
  camera.near = 0.1;
  camera.updateProjectionMatrix();
  const info = renderer.info.render;
  return { triangles: info.triangles, drawCalls: info.drawCalls, camera: camera.position.toArray().map(v => Math.round(v)) };
}

(window as unknown as { trackView: unknown }).trackView = {
  size, load,
  async show(shot: Shot) {
    let result = frame(shot);
    for (let k = 0; k < 3; k++) { await new Promise(r => requestAnimationFrame(r)); result = frame(shot); }
    return result;
  },
  lights(n: number) { world?.setStartLights(n); },
  /** Builds and disposes the same track n times, rendering each: geometry and texture counts must stay flat. */
  async restarts(request: TrackRequest, n: number) {
    const counts: { geometries: number; textures: number; children: number }[] = [];
    for (let k = 0; k < n; k++) {
      await load(request, 'desktop');
      frame({ view: 'chase', distance: 50 });
      await new Promise(r => requestAnimationFrame(r));
      const memory = renderer.info.memory;
      counts.push({ geometries: memory.geometries, textures: memory.textures, children: scene.children.length });
    }
    return counts;
  },
};
document.title = 'ready';
