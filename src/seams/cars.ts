/**
 * The cars seam: what the cars stream gives the rest of the game. Owned by `racing/cars`.
 *
 * - `carSpec(class, variant)`: the measured shape of a car, for the simulation (footprint, wheelbase or hover
 *   height, collision), the camera (eye, chase framing) and the interface (seat colour and number).
 * - `createCarView`, `createFx`, `createAudio`: the three views of a race. Each is fed one `CarsFrame` per
 *   rendered frame and never reaches into the simulation; they only read the frame and its events.
 *
 * Car-local frame, the same as `packs/vehicles-kit`: metres, +Z forward, +Y up, +X to the driver's left, origin
 * on the ground under the middle of the wheelbase (a hover craft: under its centre of lift).
 *
 * `CarsFrame` is the cars' own shape of a frame, in car conventions (+Z forward, +X left, quaternions). It is built
 * from core's `RaceView` (`src/seams/race.ts`, the truth for what a frame shows) by the pure adapter
 * `carsFrame(view, previous)` in `src/cars/frame.ts`, which core calls in `main.ts`.
 *
 * Seat colours and numbers are plain data at the top of this file: the ui and the minimap import them.
 */
import type { GarageChoice } from '../cars/garage-choice';
import type { Camera, Object3D, Vector3 } from "three";
import type { CarClass, Environment, Item, Phase, RaceEvent, Surface } from "./ids";
import type { ScreenView } from "./race";
import type { MaterialSet } from "../kit3d/materials";
import type { PackLoader } from "../kit3d/packs";
import type { AvatarPlayback } from "../kit3d/avatar-playback";

export type Vec3 = readonly [x: number, y: number, z: number];
export type Quat = readonly [x: number, y: number, z: number, w: number];

// ---------------------------------------------------------------------------------------------------------------
// Telling racers apart
// ---------------------------------------------------------------------------------------------------------------

/** Eight seat colours and the car numbers, in `./seats` (plain data, no import). */
export { SEAT_COLORS, seatColor, seatNumber } from "./seats";

// ---------------------------------------------------------------------------------------------------------------
// Classes, variants and specs
// ---------------------------------------------------------------------------------------------------------------

/** Variants of each class, generic kinds. The first is the class default. Data: `src/cars/classes.json`. */
/** Seconds a knocked-out car stays on the road (coasting, its driver reacting) before it leaves in a puff. */
export const OUT_SHOW = 3.2;

export const CAR_VARIANTS = {
  kart: ["classic", "sprint", "buggy", "heavy"],
  regular: ["coupe", "hatch", "muscle", "tourer", "fastback", "roadster", "supercar", "rally", "tuner"],
  scifi: ["twin", "dart", "wedge", "heavy"],
} as const satisfies Record<CarClass, readonly string[]>;
export type CarVariant<C extends CarClass = CarClass> = (typeof CAR_VARIANTS)[C][number];

export interface CarSpec {
  readonly class: CarClass;
  readonly variant: string;
  /** Generic kind shown to a creator, e.g. "Open kart". */
  readonly label: string;
  /** Bounding box of the body at rest, centred on x, from the ground (or hover base) up. */
  readonly length: number;
  readonly width: number;
  readonly height: number;
  /** Axle spacing and wheel track, 0 on a hover craft. */
  readonly wheelbase: number;
  readonly track: number;
  readonly wheelRadius: number;
  /** Height of the hull's underside above the track at rest, 0 on wheels. */
  readonly hoverHeight: number;
  /** Collision: a capsule along Z (centre, half length between the cap centres, radius), in car space. */
  readonly collider: { readonly center: Vec3; readonly halfLength: number; readonly radius: number };
  /** The driver's hip point, and the grip points of the hands with the wheel or stick centred. */
  readonly seat: Vec3;
  readonly hands: { readonly left: Vec3; readonly right: Vec3 };
  readonly grip: "wheel" | "stick";
  /** The driver's eyes at rest, and a chase framing that keeps the driver visible (core's camera may use it). */
  readonly eye: Vec3;
  readonly chase: { readonly height: number; readonly distance: number; readonly lookAhead: number };
  /** Where boost flames and drift sparks come from, in car space. */
  readonly exhausts: readonly Vec3[];
  readonly sparkPoints: readonly Vec3[];
}

/** The measured spec of one variant (by id, or by index as core's `RacerView.variant`); unknown falls back to the default. */
export { carSpec, carVariants, defaultVariant } from "../cars/specs";

// ---------------------------------------------------------------------------------------------------------------
// What the views read each frame (a subset of core's RaceView)
// ---------------------------------------------------------------------------------------------------------------

export type BoostKind = "start" | "drift" | "pad" | "nitro" | "item" | "slipstream" | "recover";

/** One racer as the views read it. Built from core's `RacerView` by `carsFrame` (`src/cars/frame.ts`). */
export interface CarsRacer {
  readonly finish?: GarageChoice;
  readonly seat: number;
  readonly class: CarClass;
  readonly variant: string;
  /** Avatar skin id known to the `AvatarPlayback` (a person's own avatar or the seat's CPU driver). */
  readonly skin: string;
  readonly person: boolean;
  /** Interpolated for this rendered frame, world space; y is the ground (or hover base) under the car. */
  readonly position: Vec3;
  /** The car's attitude for a model whose nose is +Z and whose left is +X. */
  readonly rotation: Quat;
  readonly velocity: Vec3;
  /** Signed forward speed, m/s, and speed over the class's top speed (above 1 while boosting). */
  readonly speed: number;
  readonly speedNorm: number;
  /** Body loads, m/s²: forward (+) and toward the car's LEFT (+), for lean, squat and dive. */
  readonly accel: number;
  readonly lateral: number;
  /** Visual steer: -1 full right .. +1 full left (car +X is left). */
  readonly steer: number;
  /** 0..1 each (a negative throttle in core's frame is the brake). */
  readonly throttle: number;
  readonly brake: number;
  readonly surface: Surface;
  readonly airborne: boolean;
  /** Seconds in the air (0 on the ground). */
  readonly air: number;
  /** A craft gliding after a lip (from the `glide` moment until it lands, or core's own flag when it sends one). */
  readonly gliding: boolean;
  /** Drift: direction of the slide (-1 right, +1 left, 0 none), charge tier 0..MAX_DRIFT_TIER and progress 0..1. */
  readonly drift: { readonly dir: -1 | 0 | 1; readonly tier: number; readonly charge: number };
  /** Boost strength 0..1 now and its source. */
  readonly boost: { readonly level: number; readonly kind: BoostKind | null };
  /** 0..1 slipstream charge and nitro meter. */
  readonly draft: number;
  readonly nitro: number;
  readonly item: Item | null;
  readonly shield: boolean;
  /** Hit reaction: `spin` or `tumble`, and 0..1 left of it (1 at the hit, 0 at recovery). */
  readonly stun: "spin" | "tumble" | null;
  readonly spin: number;
  /** Seconds the current stun lasts in all (kept frame to frame by the adapter). */
  readonly stunLength: number;
  /** Being put back on the track: drawn faded. */
  readonly recovering: boolean;
  /** Seat of the nearest rival within 14 m (the driver glances at it), -1 if none. */
  readonly near: number;
  /** 1..8 now, the lap (1-based), and whether this racer crossed the finish. */
  readonly place: number;
  readonly lap: number;
  readonly finished: boolean;
  /** Knockout laps: last while the leader nears the line (the driver glances back, a red ring pulses under it). */
  readonly danger: boolean;
  /** Knocked out, and for how many seconds: the car coasts with its driver's reaction, then leaves in a puff. */
  readonly out: boolean;
  readonly outFor: number;
  /** False while a party member's page is hidden or offline: the car waits where it stopped, drawn faded (no
   * sound, no effects, no marks, no shadow) until they are back. */
  readonly present: boolean;
}

export interface CarsEvent {
  readonly type: RaceEvent;
  readonly seat: number;
  /** Detail by type: drift tier or start boost tier (1..3), item, the other seat, strength 0..1, new position. */
  readonly tier?: number;
  readonly item?: Item;
  readonly other?: number;
  readonly strength?: number;
  readonly place?: number;
  /** Countdown digit for `countdown`. */
  readonly digit?: number;
  readonly at: Vec3;
}

export interface CarsProjectile {
  readonly id: number;
  readonly kind: "rocket" | "mine" | "shockwave";
  readonly owner: number;
  readonly position: Vec3;
  /** Heading of the nose in car convention: the angle from +Z toward +X (core's yaw + PI). */
  readonly heading: number;
  readonly age: number;
  readonly radius: number;
}

export interface CarsFrame {
  readonly phase: Phase;
  /** Race clock in seconds (negative during the countdown), and the countdown digit (3, 2, 1, 0 otherwise). */
  readonly time: number;
  readonly countdown: number;
  readonly laps: number;
  readonly paused: boolean;
  readonly racers: readonly CarsRacer[];
  /** Events since the previous frame, each once. */
  readonly events: readonly CarsEvent[];
  /** Seats of the people on this screen (one, or two to four in split screen), in view order. */
  readonly local: readonly number[];
  readonly projectiles: readonly CarsProjectile[];
  /** The `ghost` switch: the best lap's ghost car(s), drawn faded in the seat colour, no effects, no sound. */
  readonly ghosts: readonly CarsRacer[];
}

// ---------------------------------------------------------------------------------------------------------------
// The three views
// ---------------------------------------------------------------------------------------------------------------

export type Tier = "desktop" | "mobile";

export interface CarViewDeps {
  /** Racers are added under it. */
  readonly parent: Object3D;
  readonly materials: MaterialSet;
  /** Bundles `racers-kit` and `vehicles-kit` modules. */
  readonly loader: PackLoader;
  /** A seat owns this loader across detail changes. Replacing the seat's body releases its prototypes. */
  readonly createVehicleLoader?: () => PackLoader;
  /** The game's avatars (`AvatarSystem` live, or the baked `CachedAvatars`). */
  readonly avatars: AvatarPlayback;
  readonly tier: Tier;
}

export type GridBody = Pick<CarsRacer, "seat" | "class" | "variant" | "skin" | "finish">;

export interface CarView {
  readonly object: Object3D;
  /**
   * Avatars that arrived after the cars were built (a party member's own skin, loaded once the roster exists): each
   * driver whose shown skin changes is swapped in place (the car stays); until then it wears its seat's outfit.
   * Keep every playback given here alive until `dispose` (drivers keep using the one they were built from).
   */
  setAvatars?(avatars: AvatarPlayback & { has?(id: string): boolean }): void;
  /** Builds the cars and drivers of a grid before the race (call behind the loading screen or the lobby). */
  prepare(racers: readonly GridBody[]): void;
  /** Places, animates and poses every racer for this frame. `dt` is the rendered frame's seconds. */
  update(frame: CarsFrame, dt: number): void;
  /** The car root of a seat (camera target, labels), or null. */
  root(seat: number): Object3D | null;
  /** Parks a seat's car, empty, at a world spot with a heading (from +Z toward +X); null hands it back to the frame. */
  park(seat: number, at: { x: number; y: number; z: number; heading: number } | null): void;
  /** The driver's head in world space (name labels, podium camera). */
  head(seat: number, out: Vector3): Vector3 | null;
  /** Shows the inside faces of one cabin for its own draw. Null restores the outer finish. */
  cabin(seat: number | null): void;
  /** Places this seat's live camera from the current driver pose and sprung chassis. */
  cockpit(seat: number, camera: ScreenView["camera"], aspect: number, boost: number): void;
  /** Objects to stage for `warmUpScene` (every surface of every class in the grid). */
  warm(): Object3D[];
  /** Draws and triangles submitted by the cars and drivers (colour pass). */
  stats(): { draws: number; triangles: number };
  dispose(): void;
}

export interface FxDeps {
  readonly parent: Object3D;
  readonly materials: MaterialSet;
  readonly tier: Tier;
  /** Spark and flame origins come from the car view's roots. */
  readonly cars: Pick<CarView, "root">;
  /** Bundles `racers-kit`: thrown and worn items are drawn as its `race-item` models when given. */
  readonly loader?: PackLoader;
  /** The `items` switch (default on): off builds no item view and does no item work per frame. */
  readonly items?: boolean;
}

export interface Fx {
  readonly object: Object3D;
  /** Simulates particles, trails, flashes and podium moments from the frame and its events. */
  update(frame: CarsFrame, dt: number): void;
  /** Camera-facing parts (smoke billboards, speed lines) for the view about to render. Split screen: per view. */
  beforeRender(camera: Camera, seat: number): void;
  /** The track's light: at `dusk` and `night` every car throws a headlamp pool on the road ahead (default `day`). */
  setTime(time: "day" | "dusk" | "night"): void;
  /** The track's environment: a hazard hit throws its family's burst (snow, embers, tyres and cones...). */
  setEnvironment?(environment: Environment): void;
  /** Screen moments the camera and interface may echo: shake 0..1 and a flash colour, per local seat. */
  feel(seat: number): { shake: number; flash: string | null; flashLevel: number };
  warm(): Object3D[];
  stats(): { draws: number; triangles: number };
  dispose(): void;
}

export interface AudioDeps {
  readonly music?: { style: "arcade" | "motorsport" | "hover"; on: boolean };
  readonly context: AudioContext;
  /** Upstream of the speaker gain (`PageAudio.preMuteBus`). */
  readonly output: AudioNode;
  readonly tier: Tier;
}

export interface RaceAudio {
  setMusic?(music: NonNullable<AudioDeps["music"]>): void;
  /** Engines, tyres, impacts, items, crowd: from the frame and its events, heard from the local seats. */
  update(frame: CarsFrame, dt: number): void;
  /** Silences everything at once (pause, hidden page); `resume` brings the beds back. */
  pause(): void;
  resume(): void;
  dispose(): void;
}

// ---------------------------------------------------------------------------------------------------------------
// The podium
// ---------------------------------------------------------------------------------------------------------------

export interface PodiumDeps {
  readonly parent: Object3D;
  readonly materials: MaterialSet;
  /** Bundles `racers-kit` (the rostrum and the cup). */
  readonly loader: PackLoader;
  readonly avatars: AvatarPlayback;
  readonly tier: Tier;
  /** The car view: the podium parks every car, empty, behind or beside its standing driver. */
  readonly cars?: Pick<CarView, "park">;
  /** The track's grid slots, pole first (world position and core's yaw); the podium stands 27 m past the pole row. */
  readonly grid?: readonly { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number }[];
}

/** One finisher: core's `ResultRow` fits (`seat`, `position`), with the driver's avatar when known. */
export interface PodiumEntry {
  readonly seat: number;
  readonly place: number;
  readonly skin?: string;
}

/** A camera point: world position, the point it looks at and a vertical field of view in degrees. */
export interface PodiumShot {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
}

export interface Podium {
  readonly object: Object3D;
  /** Moves the podium to a track's start straight (also done from `deps.grid`). */
  place(grid: PodiumDeps["grid"]): void;
  /** Later avatars (see `CarView.setAvatars`): the next `show` uses them. */
  setAvatars?(avatars: AvatarPlayback & { has?(id: string): boolean }): void;
  /** Stands the finishers: first, second and third on the steps, the others beside it; parks their cars. */
  show(results: readonly PodiumEntry[]): void;
  update(dt: number): void;
  /** Confetti faces the camera of the view about to render. */
  beforeRender(camera: Camera): void;
  /**
   * Three points core can cut between: wide, the winner with the cup, a low hero angle. `aspect` is the view's
   * width over height (default 16:9); below 1 (a phone held upright) the shots stand back so all three steps fit.
   */
  cameras(aspect?: number): readonly PodiumShot[];
  /** Hands the cars back to the frame and hides the podium. */
  hide(): void;
  dispose(): void;
}

export { createCarView } from "../cars/view";
export { createPodium } from "../cars/podium";
export { createFx } from "../fx/index";
export { createAudio } from "../audio/index";
