// The track generator, run by `generate.mjs` when the script runs (never in the game). One function:
//
//   generateTrack(request: TrackRequest): TrackData
//
//   request = { seed, index, environment, length, layout, carClass, time?, elevation? }   (types in src/seams/track.ts)
//   elevation: gentle | rolling | wild | auto (the class's own: regular gentle, scifi rolling, kart wild). The result
//   carries heights, banks and jump ramps within that setting's limits (height.ts), `crossings` when a wild track is
//   a figure-eight over a bridge, and `seaLevel` on the coast. No brow hides a tight corner.
//   The track's own seed is levelSeed(seed, index) = (seed + index) % 2^31 (template-kit.mjs), stored as `seed`.
//   Same request, same JSON, on every machine. Also exported: validateTrack(track): string[] (empty when valid).
//   Throws only if no valid track is found in 3000 draws (it has never happened on the surveyed seeds).
//
// The outline depends on seed, length, layout and car class; the environment sets how hilly it is and dresses it
// (scenery, sky), so changing the environment in a config keeps the outline. Steps: a plan of corners (plan.ts), a closed centre line
// (centre.ts), width, kerbs and walls and the self-clearance check (edges.ts), the racing line (line.ts), the grid,
// checkpoints, pads and boxes (furniture.ts), scenery (scenery.ts), the fingerprint, then the stored form.
import type { TrackData, TrackRequest } from '../src/seams/track';
import { TRACK_FORMAT } from '../src/seams/track';
import { CLASS_ELEVATION } from '../src/seams/ids';
import { CLIFF } from '../src/world/coast';
import { buildCentre, type CentreLine } from './centre';
import { CLASS_SHAPES, ENVIRONMENT_TIME, LAP_RANGE } from './classes';
import { buildEdges, clearOfItself, round2, rightVectors, type Edges } from './edges';
import { fingerprint } from './fingerprint';
import { checkpoints, fillBoxGaps, gridSlots, padsAndBoxes } from './furniture';
import { racingLine } from './line';
import { drawPlan, FIRST_CORNER_MAX } from './plan';
import { buildProfile, ELEVATION, LANDING } from './height';
import { placeHazards } from './hazards';
import { OPENING_LIMIT, openingTime } from './opening';

/** Draws before giving up (short technical laps with a sweeper first and three jumps can need well over a thousand). */
const MAX_DRAWS = 6000;

/** Metres (kart scale) from the start line to the first corner: the grid launches straight into a wide sweeper. */
export const OPEN_RUN: Readonly<Record<'kart' | 'regular' | 'scifi', number>> = { kart: 26, regular: 20, scifi: 26 };
import { findCrossing, inCrossing, type Crossing } from './crossing';
import { hash, rng } from './rng';
import { placeScenery } from './scenery';

export type { TrackData, TrackRequest };
export { validateTrack } from './validate';
import { validateTrack } from './validate';

export interface GenerationStats {
  /** Draws until a valid track: plans that did not turn a full turn, did not close, were too long or short, or crossed. */
  draws: number;
  rejected: { plan: number; close: number; lap: number; shape: number; clear: number; height: number; cross: number; opening: number };
  lapTime: number;
}

export function generateTrack(request: TrackRequest): TrackData {
  return generateTrackDetailed(request).track;
}

export function generateTrackDetailed(request: TrackRequest): { track: TrackData; stats: GenerationStats } {
  const { environment, length, layout, carClass } = request;
  // levelSeed(seed, index) of template-kit.mjs: the race's own seed.
  const seed = (request.seed + request.index) % 2147483648;
  const shape = CLASS_SHAPES[carClass];
  const scale = shape.scale;
  const [lapMin, lapMax] = LAP_RANGE[length];
  const elevation = request.elevation && request.elevation !== 'auto' ? request.elevation : CLASS_ELEVATION[carClass];
  const rejected = { plan: 0, close: 0, lap: 0, shape: 0, clear: 0, height: 0, cross: 0, opening: 0, boxes: 0 };
  // Wild medium and long flowing or mixed tracks often climb over themselves: a figure-eight with a bridge.
  const wantsCrossing = elevation === 'wild' && length !== 'short' && layout !== 'technical' && hash('crossing', seed, length, layout, carClass) % 100 < 65;
  for (let draw = 0; draw < MAX_DRAWS; draw++) {
    const r = rng(hash('plan', seed, length, layout, carClass, draw));
    // A figure-eight is wanted: most of the draws go to it (a coast island seldom closes one with room for its hills).
    const plan = drawPlan(r, length, layout, wantsCrossing && draw < (environment === 'coast' ? 2000 : 2500));
    if (!plan) { rejected.plan++; continue; }
    // Samples every 2.5 m for a kart, sparser for the wider corners of faster classes (3.4 m regular, 3.8 m scifi).
    const raw = buildCentre(plan, scale, shape.radius, (lapMin + (lapMax - lapMin) * (plan.figureEight ? 0.5 + 0.45 * r() : 0.2 + 0.6 * r())) * scale, 2.5 * Math.sqrt(shape.radius), OPEN_RUN[carClass] * scale);
    if (!raw) { rejected.close++; continue; }
    if (raw.lap < lapMin * scale * 0.9 || raw.lap > lapMax * scale * 1.1) { rejected.lap++; continue; }
    // Turn and centre it: the start straight faces a seeded direction, the loop's box is centred on the origin.
    const spin = r() * Math.PI * 2;
    // On the coast the back straight faces the sea (+Z): the track runs along the water for a long stretch.
    const centre = place(raw, environment === 'coast' ? seaward(raw) : spin);
    const box = bounds(centre);
    const w = box.maxX - box.minX, h = box.maxZ - box.minZ;
    if (Math.max(w, h) / Math.max(1, Math.min(w, h)) > 3.2) { rejected.shape++; continue; }
    const edges = buildEdges(centre, shape);
    let cross: Crossing | null = null;
    if (plan.figureEight) {
      let widest = 0;
      for (let i = 0; i < centre.count; i++) widest = Math.max(widest, edges.wallLeft[i], edges.wallRight[i]);
      cross = findCrossing(centre, widest, scale);
      if (!cross || !crossingFits(cross, centre, scale)) { rejected.cross++; continue; }
      deckWalls(centre, edges, cross);
    }
    const crossing = cross;
    if (!clearOfItself(centre, edges, shape.radius, crossing ? (i, j) => inCrossing(crossing, centre, i, j) : undefined).ok) { rejected.clear++; continue; }
    const line = racingLine(centre, edges, shape);
    const firstTurn = centre.pieces.slice().sort((a, b) => a.from - b.from)[0]?.dir ?? 1;
    // The back of the grid clears the first corner within the class's few seconds of the green light, or the draw goes.
    const opening = openingTime({ lap: centre.lap, step: centre.step, speed: line.speed, grid: gridSlots(centre, edges, scale, firstTurn), corners: centre.pieces }, carClass);
    const firstPiece = centre.pieces.slice().filter(p => p.from > 0 && p.from < centre.lap / 2).sort((a, b) => a.from - b.from)[0];
    if (opening.seconds > OPENING_LIMIT[carClass] || !firstPiece || firstPiece.kind === 'hairpin' || firstPiece.angle > FIRST_CORNER_MAX + 6) { rejected.opening++; continue; }
    const furnished = padsAndBoxes(centre, edges, line, length, scale, rng(hash('furniture', seed, length, layout, carClass)));
    const profile = buildProfile(centre, shape, carClass, environment, layout, furnished.pads, furnished.boxes, rng(hash('height', seed, length, layout, carClass, environment, elevation, draw)), elevation, cross);
    if (!profile) { rejected.height++; continue; }
    // Items keep coming: no run between box rows longer than BOX_GAP_SECONDS at the class's pace.
    if (!fillBoxGaps(centre, line.speed, furnished.boxes, profile.pads, profile.ramps, edges.halfWidth[0], scale, shape.radius, LANDING[carClass] * ELEVATION[elevation].landing)) { rejected.boxes++; continue; }
    const time = request.time && request.time !== 'auto' ? request.time : ENVIRONMENT_TIME[environment];
    const crossings = cross ? [{ x: round2(cross.x), z: round2(cross.z), clearance: round2(cross.clearance), upper: { from: round2(wrapLap(cross.upper - cross.span, centre.lap)), to: round2(wrapLap(cross.upper + cross.span, centre.lap)) }, lower: { from: round2(wrapLap(cross.lower - cross.span, centre.lap)), to: round2(wrapLap(cross.lower + cross.span, centre.lap)) } }] : [];
    const hazards = placeHazards(centre, edges, environment, scale, rng(hash('hazards', seed, environment, length, layout, carClass)), profile.ramps, profile.pads, furnished.boxes, crossings, LANDING[carClass] * ELEVATION[elevation].landing);
    const scenery = placeScenery(centre, edges, environment, scale, rng(hash('scenery', seed, environment, length, layout, carClass)), seed, profile.ramps, crossings);
    const track: TrackData = {
      format: TRACK_FORMAT,
      seed,
      index: request.index,
      environment,
      time,
      length,
      layout,
      carClass,
      elevation,
      fingerprint: fingerprint(centre, scale),
      lap: round2(centre.lap),
      step: centre.step,
      clockwise: plan.turn > 0,
      centre: {
        x: Array.from(centre.x, round2),
        z: Array.from(centre.z, round2),
        y: Array.from(profile.y),
        bank: Array.from(profile.bank),
        halfWidth: Array.from(edges.halfWidth, round2),
        wallLeft: Array.from(edges.wallLeft, round2),
        wallRight: Array.from(edges.wallRight, round2),
      },
      corners: centre.pieces
        .slice()
        .sort((a, b) => a.from - b.from)
        .map(p => ({ kind: p.kind, dir: p.dir, from: round2(p.from), to: round2(p.to), apex: round2(p.apex), angle: Math.round(p.angle), radius: round2(p.radius) })),
      kerbs: edges.kerbs,
      checkpoints: checkpoints(centre.lap, scale),
      grid: gridSlots(centre, edges, scale, firstTurn),
      pads: profile.pads,
      boxes: furnished.boxes,
      ramps: profile.ramps,
      crossings,
      hazards,
      ...(environment === 'coast' ? { seaLevel: round2(Math.min(...profile.y) - CLIFF) } : {}),
      line: {
        offset: Array.from(line.offset, round2),
        speed: Array.from(line.speed, v => Math.round(v * 10) / 10),
        assumed: { topSpeed: shape.topSpeed, lateralGrip: shape.lateralGrip, braking: shape.braking, acceleration: shape.acceleration },
      },
      scenery,
      bounds: sceneryBounds(centre, edges, scenery.items),
    };
    // A bridge must pass its own checks (clearance over the whole deck, the exact query with a height) or the draw goes.
    if (cross && validateTrack(track).length) { rejected.cross++; continue; }
    return { track, stats: { draws: draw + 1, rejected, lapTime: line.lapTime } };
  }
  throw new Error(`No valid ${length} ${layout} track for seed ${seed} in ${MAX_DRAWS} draws (${JSON.stringify(rejected)})`);
}

/** The turn that points the outward side of the start straight (the grid) toward +Z, the sea. */
function seaward(c: CentreLine): number {
  // The start straight's outward side faces the sea: the grid sees the water beside it (the critic's coast grid
  // showed only a strip of it).
  const mid = c.lap - 15;
  const i = Math.round(mid / c.step) % c.count, j = (i + 1) % c.count;
  const ux = c.x[j] - c.x[i], uz = c.z[j] - c.z[i];
  let cx = 0, cz = 0;
  for (let k = 0; k < c.count; k++) { cx += c.x[k]; cz += c.z[k]; }
  cx /= c.count; cz /= c.count;
  let nx = -uz, nz = ux;
  if (nx * (c.x[i] - cx) + nz * (c.z[i] - cz) < 0) { nx = -nx; nz = -nz; }
  return Math.PI / 2 - Math.atan2(nz, nx);
}

const wrapLap = (d: number, lap: number) => ((d % lap) + lap) % lap;

/** The bridge's ramps and deck stay out of the start zone and away from the lower leg's own span. */
function crossingFits(x: Crossing, c: CentreLine, scale: number): boolean {
  const reach = x.span + x.ramp + 40, gap = (a: number, b: number) => { const d = Math.abs(a - b); return Math.min(d, c.lap - d); };
  if (gap(x.upper, 0) < reach + 140 * scale || gap(x.lower, 0) < x.span + 160 * scale) return false;
  return gap(x.upper, x.lower) > reach + x.span + 60;
}

/** Over the deck the walls close in to a parapet 1.4 m beyond the road edge, with no kerbs. */
function deckWalls(c: CentreLine, e: Edges, x: Crossing): void {
  for (let i = 0; i < c.count; i++) {
    const d = Math.abs(i * c.step - x.upper), along = Math.min(d, c.lap - d);
    if (along > x.span + 6) continue;
    e.wallLeft[i] = e.wallRight[i] = round2(e.halfWidth[i] + 1.4);
    e.kerbLeft[i] = e.kerbRight[i] = 0;
  }
  e.kerbs = e.kerbs.filter(k => {
    const length = wrapLap(k.to - k.from, c.lap);
    for (let t = 0; t <= length; t += c.step) {
      const a = Math.abs(wrapLap(k.from + t, c.lap) - x.upper);
      if (Math.min(a, c.lap - a) <= x.span + 6) return false;
    }
    return true;
  });
}

function place(c: CentreLine, angle: number): CentreLine {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const x = new Float64Array(c.count), z = new Float64Array(c.count);
  for (let i = 0; i < c.count; i++) {
    x[i] = c.x[i] * cos - c.z[i] * sin;
    z[i] = c.x[i] * sin + c.z[i] * cos;
  }
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < c.count; i++) { minX = Math.min(minX, x[i]); maxX = Math.max(maxX, x[i]); minZ = Math.min(minZ, z[i]); maxZ = Math.max(maxZ, z[i]); }
  const mx = (minX + maxX) / 2, mz = (minZ + maxZ) / 2;
  for (let i = 0; i < c.count; i++) { x[i] -= mx; z[i] -= mz; }
  return { ...c, x, z, heading: c.heading.map(h => h + angle) };
}

function bounds(c: CentreLine) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < c.count; i++) { minX = Math.min(minX, c.x[i]); maxX = Math.max(maxX, c.x[i]); minZ = Math.min(minZ, c.z[i]); maxZ = Math.max(maxZ, c.z[i]); }
  return { minX, maxX, minZ, maxZ };
}

function sceneryBounds(c: CentreLine, e: Edges, items: number[][]) {
  const { rightX, rightZ } = rightVectors(c.x, c.z);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const add = (x: number, z: number) => { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); };
  for (let i = 0; i < c.count; i++) {
    add(c.x[i] + rightX[i] * e.wallRight[i], c.z[i] + rightZ[i] * e.wallRight[i]);
    add(c.x[i] - rightX[i] * e.wallLeft[i], c.z[i] - rightZ[i] * e.wallLeft[i]);
  }
  for (const it of items) add(it[1], it[2]);
  return { minX: round2(minX), maxX: round2(maxX), minZ: round2(minZ), maxZ: round2(maxZ) };
}
