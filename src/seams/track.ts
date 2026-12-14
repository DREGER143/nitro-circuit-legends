// The tracks stream's seam (docs/racing-template-streams.md): the stored track, its decoder, the track query, the
// drawn world and the minimap outline. Types and constants only; the code behind them lives in `src/world/`
// (`decodeTrack`, `createTrackQuery`, `buildWorld`, `minimapOutline`, exported from `src/world/index.ts` with the
// signatures below) and the generator in `trackgen/` (run by `generate.mjs` when the script runs, never in the
// game). Ask the tracks stream for a change; do not fork this file. Shared words come from `./ids`.
//
// Revision 1, November 21, 2026, 23:55 UTC. Revision 1.1, November 22, 00:25: comments only (scenery yaw, carousel).
// Revision 2, November 22, 02:10: `elevation` in the request and the stored track; optional `y` in `locate`.
// Revision 3, November 22, 04:10: `hazards` in the stored track, `hazardsAt` (src/world/hazards.ts), `setRaceTime`,
// `setBranding`. Revision 3.1 (November 22, 06:40): `Ramp.kind`, `from`, `to` (side ramps, drop-offs, glides).
//
// Conventions (the same as `race.ts`)
// - Metres, seconds, radians, metres per second. `y` is up. Yaw 0 faces -Z; yaw grows turning left (seen from above,
//   counter-clockwise): forward = (-sin yaw, 0, -cos yaw), right = (cos yaw, 0, -sin yaw).
// - Track space: `distance` along the centre line from the start/finish line in the direction of the race,
//   0 <= distance < lap; `offset` across it, + to the right of the direction of travel.
// - The centre line is a closed loop of `count` samples spaced exactly `step` metres apart along it: sample i sits at
//   distance i * step, and the last joins the first. Between two samples everything (position, right vector,
//   height, bank, width, walls) is linear in the fraction, so the drawn road and the query agree exactly.
// - Height and bank are carried from the first revision. On a flat track every `y` and `bank` is 0. Bank is a roll
//   about the direction of travel; a positive bank lowers the right edge (the banking of a right-hand corner): the
//   surface height at offset o is y - o * tan(bank).
// - A stored track is plain JSON (numbers rounded to centimetres or milliradians), made once by the generator and
//   shipped with the game; a saved config rebuilds the same track.
import type { Group, Scene } from 'three';
import type { FrameBudget } from '../kit3d/budget';
import type { LightRig } from '../kit3d/lights';
import type { MaterialSet } from '../kit3d/materials';
import type { PackLoader } from '../kit3d/packs';
import type { CarClass, Elevation, Environment, Surface, TimeOfDay, TrackLayout, TrackLength } from './ids';

export const TRACK_FORMAT = 'playdrop-track@1';

/** The resolved time of day of one track (`auto` in a config becomes the environment's own). */
export type TrackTime = Exclude<TimeOfDay, 'auto'>;

// ---- what the generator is asked ----------------------------------------------------------------------------------

/** One generated track. `trackgen/index.ts` exports `generateTrack(request: TrackRequest): TrackData`. */
export interface TrackRequest {
  /** The game's seed. Race `index` of a cup is generated from seed + index (the direction page: seed, seed + 1...). */
  seed: number;
  /** Race in the cup, 0-based. */
  index: number;
  environment: Environment;
  length: TrackLength;
  layout: TrackLayout;
  /** Scales lap length, road width and corner radii so a lap takes about the same time in every class. */
  carClass: CarClass;
  /** Default: the environment's own. */
  time?: TimeOfDay;
  /** How much the track climbs, drops, banks and jumps. Default `auto`: the class's own (`CLASS_ELEVATION`). */
  elevation?: Elevation;
}

// ---- the stored track ---------------------------------------------------------------------------------------------

export interface TrackData {
  format: typeof TRACK_FORMAT;
  /** The track's own seed (the game's seed + index) and what it was asked. */
  seed: number;
  index: number;
  environment: Environment;
  time: TrackTime;
  length: TrackLength;
  layout: TrackLayout;
  carClass: CarClass;
  /** The resolved elevation setting. */
  elevation: Exclude<Elevation, 'auto'>;
  /** From the corner sequence a player would notice (kinds, directions, lengths of straights), never the seed. */
  fingerprint: string;
  /** Lap length in metres (= count * step). */
  lap: number;
  /** Metres between consecutive centre samples. */
  step: number;
  /** Seen from above, the race goes clockwise. */
  clockwise: boolean;
  centre: TrackCentre;
  /** Corners in race order, for the minimap, the CPU drivers, the fingerprint and the camera. */
  corners: TrackCorner[];
  /** Kerb strips outside the road edge. */
  kerbs: KerbSpan[];
  /** Distances along the track, ascending; [0] is 0, the start/finish line. A lap counts when all are passed in order. */
  checkpoints: number[];
  /** Up to `MAX_GRID` slots, pole first, behind the start line. */
  grid: GridSlot[];
  /** Boost strips on the road (empty when the generator was told so; the `boostPads` switch also hides them). */
  pads: BoostPad[];
  /** Item boxes; core's `BoxView.index` is the index in this list. */
  boxes: ItemBox[];
  /** Jumps. */
  ramps: Ramp[];
  /** Where the track passes over itself (wild figure-eights): cars on the upper and the lower span never collide;
   *  a query there without a hint needs the car's height (`locate(..., y)`). Empty on most tracks. */
  crossings?: TrackCrossing[];
  /** Coast only: the sea's height, metres (below a cliff-topped headland the track runs along). */
  seaLevel?: number;
  /** Things on the road to dodge (the `hazards` switch): where they move is `hazardsAt(track, raceTime, out)`
   *  (src/world/hazards.ts), the same on every client. Absent on tracks made before them. */
  hazards?: TrackHazard[];
  /** The line a good driver takes, per centre sample, with the target speed of `carClass` at the `fast` speed. */
  line: RacingLine;
  /** Everything beside the road that is not the road, kerbs or barriers. */
  scenery: Scenery;
  /** Axis-aligned bounds of the walls and scenery, metres. */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

/** Columns of the centre line, one entry per sample (all the same length, `count`). */
export interface TrackCentre {
  x: number[];
  z: number[];
  /** Height of the road centre, metres. */
  y: number[];
  /** Roll, radians; + lowers the right edge. */
  bank: number[];
  /** Half the road's width (edge line to edge line), metres. */
  halfWidth: number[];
  /** Distance from the centre line to the face of the barrier on each side, metres (> halfWidth). */
  wallLeft: number[];
  wallRight: number[];
}

export type CornerKind =
  | 'kink' // under 35 degrees, taken flat out
  | 'sweeper' // fast, long radius
  | 'bend' // a medium corner near 90 degrees
  | 'hairpin' // 140 degrees or more, tight
  | 'chicane' // a quick left-right or right-left
  | 'esses' // three or more linked alternating bends
  | 'double' // two same-direction apexes with a short gap
  | 'carousel'; // a long constant-radius loop of about 180 degrees or more, wider than a hairpin

export interface TrackCorner {
  kind: CornerKind;
  /** +1 right-hander, -1 left-hander (for a chicane or esses: the direction of the first part). */
  dir: 1 | -1;
  /** Distance where the turn begins and ends, and of the apex (tightest point). */
  from: number;
  to: number;
  apex: number;
  /** Degrees of heading change (absolute, summed over the parts). */
  angle: number;
  /** Tightest centre-line radius, metres. */
  radius: number;
}

export interface KerbSpan {
  /** -1 left side, +1 right side. */
  side: 1 | -1;
  from: number;
  to: number;
  /** Width outside the road edge, metres. */
  width: number;
}

export interface GridSlot {
  /** Position on the track: distance (just before the lap's end, i.e. behind the line) and offset. */
  distance: number;
  offset: number;
  /** World position and facing. */
  x: number;
  z: number;
  y: number;
  yaw: number;
}

export interface BoostPad {
  /** Start of the pad along the track and its centre across it. */
  distance: number;
  offset: number;
  length: number;
  width: number;
}

export interface ItemBox {
  distance: number;
  offset: number;
  /** Boxes placed across the road together share a row. */
  row: number;
}

export interface Ramp {
  distance: number;
  length: number;
  /** Lip height above the road, metres (a `step` drops this far instead). */
  height: number;
  /** `full` (absent on older tracks): a kicker across the whole road. `side`: a kicker on part of the road only,
   *  between offsets `from` and `to` (+ right), with drivable road beside it; the query's height includes it there.
   *  `step`: no kicker, the road drops `height` metres at `distance + length` (a ledge to fly off). `glide`: a long, low
   *  full-width kicker for craft (a longer flight). Every kind keeps its straight landing span. */
  kind?: 'full' | 'side' | 'step' | 'glide';
  from?: number;
  to?: number;
}

/** What a hazard looks like. */
export type HazardKind = 'tyre' | 'cone' | 'crab' | 'ball' | 'boulder' | 'tumbleweed' | 'drone' | 'gate' | 'snowball' | 'ice' | 'lava-bomb' | 'magma';
/** How it moves: `cross` rolls or scuttles across the road between `from` and `to` and back; `still` stands (a
 *  chicane of cones); `patrol` hovers along the lap over `distance +- span`, sweeping across; `gate` is a beam across
 *  the road, on for the first half of its period; `drop` falls onto a marked spot and lies there a moment. */
export type HazardMotion = 'cross' | 'still' | 'patrol' | 'gate' | 'drop';
/** What a hit does (core): `spin` as an item hit, `bump` knocked aside keeping most speed, `slow` loses about 40%. */
export type HazardEffect = 'spin' | 'bump' | 'slow';

export interface TrackHazard {
  kind: HazardKind;
  motion: HazardMotion;
  effect: HazardEffect;
  /** The zone's centre along the lap and its half-length, metres; `count` objects are spread along it. */
  distance: number;
  span: number;
  /** Offsets across the road the objects move between (or stand at), metres, + right. */
  from: number;
  to: number;
  count: number;
  /** Seconds per cycle and where in the cycle (0..1) it is at race time 0. */
  period: number;
  phase: number;
  /** Hit radius, metres (at the class's scale), and the height of the object's centre above the road. */
  radius: number;
  height: number;
}

/** One hazard object at one moment (`hazardsAt`). */
export interface HazardPoint {
  /** Index in `TrackData.hazards`, and the object within it. */
  hazard: number;
  object: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  /** False while it cannot hit (a gate switched off, a bomb still in the air or gone). */
  active: boolean;
  effect: HazardEffect;
  /** Along the lap and across the road, for a CPU that wants to steer round it. */
  distance: number;
  offset: number;
}

export interface TrackCrossing {
  /** The crossing point. */
  x: number;
  z: number;
  /** Height of the upper road above the lower over both spans, metres. */
  clearance: number;
  /** Distances along the track of the bridge deck (upper) and of the road under it (lower). */
  upper: { from: number; to: number };
  lower: { from: number; to: number };
}

export interface RacingLine {
  /** Offset of the line at each centre sample, metres. */
  offset: number[];
  /** Target speed at each centre sample, m/s, for `carClass` at the `fast` speed: braking and accelerating included. */
  speed: number[];
  /** What `speed` assumed, so core can recompute it for another class or speed setting. */
  assumed: { topSpeed: number; lateralGrip: number; braking: number; acceleration: number };
}

/** Pack modules (by id) and their shared parameters, and every placed copy. */
export interface Scenery {
  kinds: SceneryKind[];
  /** One row per object: [kind index, x, z, yaw, scale, band]. `yaw` here is the module's rotation about +Y
   *  (three's rotation.y: its front, +Z, faces (sin yaw, cos yaw)); it stands on the ground's height at (x, z).
   *  Band 0 trackside, 1 near, 2 far: the phone tier drops part of band 2 first, then band 1. */
  items: number[][];
}

export interface SceneryKind {
  /** A `playdrop-procedural@1` module id bundled with the game (track-kit, or a pinned pack). */
  id: string;
  params: Record<string, string | number | boolean>;
}

// ---- the decoded track --------------------------------------------------------------------------------------------

/** `decodeTrack(json: unknown): Track` checks the format and builds the arrays below once. It throws on bad data. */
export interface Track {
  readonly data: TrackData;
  readonly count: number;
  readonly step: number;
  readonly lap: number;
  readonly x: Float64Array;
  readonly z: Float64Array;
  readonly y: Float64Array;
  readonly bank: Float64Array;
  readonly halfWidth: Float64Array;
  readonly wallLeft: Float64Array;
  readonly wallRight: Float64Array;
  /** Unit right vector at each sample (the mitre of the two neighbouring segments), on the ground plane. */
  readonly rightX: Float64Array;
  readonly rightZ: Float64Array;
  /** Signed curvature of the centre line at each sample, 1/m, + turning right. */
  readonly curvature: Float64Array;
  /** Kerb width per sample and side (0 where none). */
  readonly kerbLeft: Float64Array;
  readonly kerbRight: Float64Array;
}

// ---- the query ----------------------------------------------------------------------------------------------------

/** Where a point is, in track space. Plain numbers, filled in place: no allocation per call. */
export interface TrackPoint {
  /** The sample at or before the point: pass it as the next call's `hint`. */
  index: number;
  /** Fraction (0..1) between sample `index` and the next. */
  fraction: number;
  /** Along the track from the start line, 0 <= distance < lap. */
  distance: number;
  /** Across the track, + right of travel. */
  offset: number;
  /** Surface height under the point, metres. */
  height: number;
  /** Unit surface normal. */
  normalX: number;
  normalY: number;
  normalZ: number;
  /** Unit direction of travel on the ground plane, and the right vector across it. */
  forwardX: number;
  forwardZ: number;
  rightX: number;
  rightZ: number;
  /** Yaw of the direction of travel (race.ts convention). */
  yaw: number;
  /** Road surface under the point: `road`, `kerb`, `pad`, `rough` (off the road, inside the walls) or `air`. */
  surface: Surface;
  /** Half the road width here. */
  halfWidth: number;
  /** Metres from the point to the face of the left and right barrier, measured across the track (< 0: beyond it).
   *  Push a car back along -right (left wall) or +right (right wall). */
  wallLeft: number;
  wallRight: number;
  bank: number;
  /** Rise per metre along the track (0 when flat). */
  grade: number;
}

/** `createTrackQuery(track: Track): TrackQuery`. */
export interface TrackQuery {
  readonly track: Track;
  /**
   * Where (x, z) is. With a hint (the last `index` of the same car) it costs one or two small solves; without one it
   * searches a grid of the samples. Exact: it inverts the same bilinear patches the road mesh is drawn from.
   * `y` (optional): the car's height, used only without a hint where two levels of road overlap (a crossing).
   */
  locate(x: number, z: number, hint?: number, out?: TrackPoint, y?: number): TrackPoint;
  /** The world point at a distance and offset (distance wraps): fills x, y, z and the frame in `out`. */
  pointAt(distance: number, offset: number, out?: TrackFrame): TrackFrame;
  /** The racing line at a distance (interpolated): its offset and target speed. */
  lineAt(distance: number, out?: { offset: number; speed: number }): { offset: number; speed: number };
  /** Forward distance from `from` to `to` around the loop, in [0, lap). */
  ahead(from: number, to: number): number;
}

export interface TrackFrame {
  x: number;
  y: number;
  z: number;
  yaw: number;
  forwardX: number;
  forwardZ: number;
  rightX: number;
  rightZ: number;
  bank: number;
  halfWidth: number;
}

// ---- the drawn world ----------------------------------------------------------------------------------------------

/** What `buildWorld` draws with. Create the material set first, before any other material (kit3d rule). */
export interface WorldKit {
  /** Lights and fog are added here; the world's objects go under `TrackWorld.root`, which is added here too. */
  scene: Scene;
  materials: MaterialSet;
  /** With every module of `packs/track-kit` and the pinned pack modules the track's scenery names. */
  packs: PackLoader;
  /** kit3d's budget: `mobile` draws fewer far props and a smaller shadow map. Split screen passes `mobile`. */
  budget: FrameBudget;
}

/** `buildWorld(track: Track, kit: WorldKit): TrackWorld`. Static geometry is merged: a few draw calls in all. */
export interface TrackWorld {
  readonly root: Group;
  readonly lights: LightRig;
  /** Each rendered frame: the sky follows the camera, the shadow follows `focusX/Z` (the player's car), boxes spin. */
  update(dt: number, cameraX: number, cameraY: number, cameraZ: number, focusX: number, focusZ: number): void;
  /** An item box taken (false) or grown back (true), by its index in `TrackData.boxes`. */
  setBox(index: number, active: boolean): void;
  /** The start gantry: 0 dark, 1..5 red lamps lit, 6 green (go). */
  setStartLights(lit: number): void;
  /** Shows or hides what a switched-off system adds to the track (`boostPads`, `items`, `hazards`). */
  setFeatures(features: { boostPads: boolean; items: boolean; hazards?: boolean }): void;
  /** Seconds since the green light (the race clock every client shares): the hazards move to where `hazardsAt` says. */
  setRaceTime(seconds: number): void;
  /** The game's title (and logo image, if the creator set one) on the start straight's banner; a `billboard` image for
   *  the boards beside the track if the skin offers one. Call once after the world is built; optional. */
  setBranding(branding: { title?: string; logo?: CanvasImageSource; billboard?: CanvasImageSource }): void;
  /** Triangles and draw calls of what the world draws, counted once at build. */
  readonly stats: { triangles: number; drawCalls: number };
  /** Removes everything from the scene and frees geometry the world made. The material set and packs stay. */
  dispose(): void;
}

// ---- the minimap --------------------------------------------------------------------------------------------------

/** `minimapOutline(track: Track): MinimapOutline`. Map units are 0..1 across the longer side, y down (screen). */
export interface MinimapOutline {
  /** The centre line as [u0, v0, u1, v1, ...], closed (the last joins the first), about 1 point per 4 metres. */
  points: number[];
  /** Width over height of the outline's box; draw the map in a box of this shape. */
  aspect: number;
  /** Road width in map units, for the stroke. */
  roadWidth: number;
  /** The start/finish line: position and the direction of travel (radians, screen space). */
  start: { u: number; v: number; angle: number };
  /** World x, z to map u, v (writes into `out`). */
  toMap(x: number, z: number, out?: { u: number; v: number }): { u: number; v: number };
}
