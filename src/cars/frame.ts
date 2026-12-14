// The one adapter from core's `RaceView` (the truth, in core's conventions) to the cars' `CarsFrame` (car-local
// +Z forward, +X left, quaternions). Pure: no three, no state but the previous frame it is given.
//
// Core: yaw 0 faces -Z and grows turning left; a nose-to-(-Z) model takes rotation (pitch, yaw, roll) in 'YXZ'.
// Steer +1 is full right, drift dir +1 slides right, lateral + is toward the right, throttle < 0 is the brake.
// Cars: models face +Z with +X on the driver's left, so the rotation is core's attitude times a half turn about Y,
// and every right-positive sign flips.
import type { RaceView, RacerView, RaceMoment } from "../seams/race";
import type { BoostKind, CarsEvent, CarsFrame, CarsProjectile, CarsRacer, Quat } from "../seams/cars";
import { variantId } from "./specs";
import { driverSkin } from "./skins";

/** Quaternion of Euler (x = pitch, y = yaw, z = roll) in 'YXZ' order, then a half turn about +Y. */
export function carQuaternion(pitch: number, yaw: number, roll: number): Quat {
  return carQuaternionInto(pitch, yaw, roll, [0, 0, 0, 1]);
}

/** The same, written into `out`. */
export function carQuaternionInto(pitch: number, yaw: number, roll: number, out: number[]): Quat {
  const c1 = Math.cos(pitch / 2), s1 = Math.sin(pitch / 2);
  const c2 = Math.cos(yaw / 2), s2 = Math.sin(yaw / 2);
  const c3 = Math.cos(roll / 2), s3 = Math.sin(roll / 2);
  // three.js Quaternion.setFromEuler, order 'YXZ'.
  const x = s1 * c2 * c3 + c1 * s2 * s3;
  const y = c1 * s2 * c3 - s1 * c2 * s3;
  const z = c1 * c2 * s3 - s1 * s2 * c3;
  const w = c1 * c2 * c3 + s1 * s2 * s3;
  // q * (0, 1, 0, 0): the half turn about +Y.
  out[0] = -z; out[1] = w; out[2] = x; out[3] = -y;
  return out as unknown as Quat;
}

const flip = (dir: number): -1 | 0 | 1 => (dir > 0 ? -1 : dir < 0 ? 1 : 0);
const unit = (v: number): number => Math.max(0, Math.min(1, v));

type Mutable<T> = { -readonly [K in keyof T]: T[K] extends readonly (infer U)[] ? U[] : T[K] extends object ? Mutable<T[K]> : T[K] };
type Racer = Mutable<CarsRacer>;
type Moment = Mutable<CarsEvent>;
type Shot = Mutable<CarsProjectile>;
type Frame = Mutable<Omit<CarsFrame, "racers" | "events" | "projectiles" | "local" | "ghosts">> & { racers: Racer[]; events: Moment[]; projectiles: Shot[]; local: number[]; ghosts: Racer[] };

function blankRacer(): Racer {
  return {
    seat: -1, class: "kart", variant: "", skin: "", person: false, position: [0, 0, 0], rotation: [0, 0, 0, 1], velocity: [0, 0, 0],
    speed: 0, speedNorm: 0, accel: 0, lateral: 0, steer: 0, throttle: 0, brake: 0, surface: "road", airborne: false, air: 0,
    gliding: false, drift: { dir: 0, tier: 0, charge: 0 }, boost: { level: 0, kind: null }, draft: 0, nitro: 0, item: null,
    shield: false, stun: null, spin: 0, stunLength: 0, recovering: false, near: -1, place: 0, lap: 0, finished: false,
    danger: false, out: false, outFor: 0, present: true,
  };
}

/** Fills `out` from core's racer; `out` still holds this seat's previous frame (or a blank one). */
function racer(r: RacerView, out: Racer, glideStart: boolean, dt = 0): void {
  const same = out.seat === r.seat;
  const own = (r as RacerView & { gliding?: boolean }).gliding;
  // Core's `grounded` is false only for a drift hop; a flight off a crest or a ramp shows as `air` > 0.
  const flying = !r.grounded || r.air > 0;
  out.gliding = own ?? (flying && (glideStart || (same && out.gliding)));
  out.stunLength = r.stun ? (same && out.stun === r.stun && out.stunLength > 0 ? Math.max(out.stunLength, r.stunTime) : r.stunTime) : 0;
  const boostKind: BoostKind | null = r.boost.source;
  out.seat = r.seat;
  out.class = r.carClass;
  out.finish = r.finish;
  out.variant = variantId(r.carClass, r.variant);
  out.skin = driverSkin(r.seat, r.kind === "cpu" ? undefined : r.avatar);
  out.person = r.kind !== "cpu";
  out.position[0] = r.x; out.position[1] = r.y; out.position[2] = r.z;
  carQuaternionInto(r.pitch, r.yaw, r.roll, out.rotation);
  out.velocity[0] = r.vx; out.velocity[1] = r.vy; out.velocity[2] = r.vz;
  out.speed = r.speed;
  out.speedNorm = r.speedNorm;
  out.accel = r.accel;
  out.lateral = -r.lateral;
  out.steer = -r.steer;
  out.throttle = unit(r.throttle);
  out.brake = r.speed > 0.5 ? unit(-r.throttle) : 0;
  out.surface = r.surface;
  out.airborne = flying;
  out.air = flying ? r.air : 0;
  out.drift.dir = flip(r.drift.dir);
  out.drift.tier = r.drift.tier;
  out.drift.charge = r.drift.charge;
  out.boost.level = boostKind ? unit(r.boost.power) : 0;
  out.boost.kind = boostKind;
  out.draft = unit(r.draft);
  out.nitro = unit(r.nitro);
  out.item = r.itemRoll > 0 ? null : r.item;
  out.shield = r.shield > 0;
  out.stun = r.stun;
  out.spin = r.stun && out.stunLength > 0 ? unit(r.stunTime / out.stunLength) : 0;
  out.recovering = r.recovering > 0;
  out.near = r.near;
  out.place = r.position;
  out.lap = r.lap;
  out.finished = r.finishTime !== null;
  // Knocked out: the seconds since, counted here from the race clock (core keeps only the flag).
  const knocked = r.out === true;
  out.outFor = knocked ? (same && out.out ? out.outFor + Math.max(0, dt) : 0) : 0;
  out.out = knocked;
  out.danger = r.danger === true && !knocked;
  out.present = r.present !== false;
}

const NO_GHOSTS: RacerView[] = [];
const TIERED = new Set(["driftTier", "driftBurst", "startBoost"]);
const PLACED = new Set(["finish", "overtake", "overtaken"]);
const STRENGTH = new Set(["wall", "bump", "landing", "itemHit", "hazardHit"]);

function moment(m: RaceMoment, out: Moment): void {
  out.type = m.type;
  out.seat = m.seat;
  out.at[0] = m.x; out.at[1] = m.y; out.at[2] = m.z;
  out.tier = TIERED.has(m.type) ? m.value : undefined;
  out.place = PLACED.has(m.type) ? m.value : undefined;
  out.strength = STRENGTH.has(m.type) ? unit(m.value) : undefined;
  out.digit = m.type === "countdown" ? m.value : undefined;
  out.item = m.item;
  out.other = m.other;
}

/**
 * Builds the cars' frame from core's view. Pass the previous result: it is updated in place and returned (no
 * allocation per frame once the pools have grown), and it carries what spans frames (stun length, the glide).
 */
export function carsFrame(view: RaceView, previous?: CarsFrame): CarsFrame {
  const out = ((previous as unknown) ?? { phase: view.phase, time: 0, countdown: 0, laps: 0, paused: false, racers: [], events: [], local: [], projectiles: [], ghosts: [] }) as Frame;
  const dt = previous ? view.time - previous.time : 0;
  out.phase = view.phase;
  out.time = view.time;
  out.countdown = view.countdown;
  out.laps = view.laps;
  out.paused = view.paused;
  const racers = out.racers;
  for (let i = 0; i < view.racers.length; i++) {
    const r = view.racers[i];
    // Keep each seat's record: find it where it was (usually the same index), else start a fresh one there.
    if (i >= racers.length) racers.push(blankRacer());
    if (racers[i].seat !== r.seat) {
      let k = -1;
      for (let j = i + 1; j < racers.length; j++) if (racers[j].seat === r.seat) { k = j; break; }
      if (k > 0) { const t = racers[i]; racers[i] = racers[k]; racers[k] = t; }
      else racers[i].seat = -1;
    }
    let glide = false;
    for (let e = 0; e < view.events.length; e++) if (view.events[e].type === "glide" && view.events[e].seat === r.seat) glide = true;
    racer(r, racers[i], glide, dt);
  }
  let count = view.racers.length;
  if (view.phase === "podium") {
    // Results can outlive a driver and the body currently assigned to their seat.
    for (const row of view.results) {
      const index = view.racers.findIndex(r => r.seat === row.seat);
      let car: Racer;
      if (index < 0) {
        if (racers[count]?.seat !== row.seat) racers[count] = blankRacer();
        car = racers[count++];
        car.seat = row.seat;
        car.skin = driverSkin(row.seat);
        car.finished = true;
        car.finish = undefined;
      } else {
        car = racers[index];
      }
      const variant = variantId(row.carClass, row.variant);
      if (car.variant !== variant || car.class !== row.carClass) car.finish = undefined;
      car.class = row.carClass;
      car.variant = variant;
      car.person = row.kind !== "cpu";
    }
  }
  racers.length = count;
  const events = out.events;
  for (let i = 0; i < view.events.length; i++) {
    if (i >= events.length) events.push({ type: "go", seat: 0, at: [0, 0, 0] });
    moment(view.events[i], events[i]);
  }
  events.length = view.events.length;
  out.local.length = view.views.length;
  for (let i = 0; i < view.views.length; i++) out.local[i] = view.views[i].seat;
  const shots = out.projectiles;
  for (let i = 0; i < view.projectiles.length; i++) {
    const p = view.projectiles[i];
    if (i >= shots.length) shots.push({ id: 0, kind: "rocket", owner: 0, position: [0, 0, 0], heading: 0, age: 0, radius: 0 });
    const o = shots[i];
    o.id = p.id; o.kind = p.kind; o.owner = p.owner;
    o.position[0] = p.x; o.position[1] = p.y; o.position[2] = p.z;
    o.heading = p.yaw + Math.PI; o.age = p.age; o.radius = p.radius;
  }
  shots.length = view.projectiles.length;
  // The ghost of the best lap (core's `ghosts`, when the switch is on).
  const ghostViews = (view as RaceView & { ghosts?: RacerView[] }).ghosts ?? NO_GHOSTS;
  const ghosts = out.ghosts ?? (out.ghosts = []);
  for (let i = 0; i < ghostViews.length; i++) {
    if (i >= ghosts.length) ghosts.push(blankRacer());
    racer(ghostViews[i], ghosts[i], false);
  }
  ghosts.length = ghostViews.length;
  return out as unknown as CarsFrame;
}
