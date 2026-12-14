// One car's fixed step: engine, steering, grip, drift and its charge, boosts, surfaces and barriers, in track space.
// The same step drives people and CPU drivers; the class's handling data makes kart, regular and scifi differ.
import type { CarClass, Item, Surface } from '../seams/ids';
import type { BoostSource, RaceMoment } from '../seams/race';
import { type Handling, surfaceCap, turnAt } from './handling';
import { emptyWhere, type RaceTrack, type Where } from './track';

/** What a driver asks of the car this step. */
export interface Controls {
  /** 0..1 */
  throttle: number;
  /** 0..1: brake, then reverse when stopped. */
  brake: number;
  /** -1 left .. +1 right */
  steer: number;
  /** Analog steering (stick, touch drag) is applied directly; digital keys ramp. */
  analog: boolean;
  drift: boolean;
  /** Pressed this step (edge). */
  item: boolean;
  nitro: boolean;
  /** Touch: a light push away from the barriers (it yields to a thumb that insists). 'guide' (a person's first lap):
   * the same push from the road's edge, with the throttle lifted when the car would still run wide. */
  assist?: boolean | 'guide';
}

export const neutral = (): Controls => ({ throttle: 0, brake: 0, steer: 0, analog: false, drift: false, item: false, nitro: false });

export interface Car {
  seat: number;
  carClass: CarClass;
  variant: number;
  h: Handling;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  vy: number;
  /** Kart hop above the body's base (visual and grip), and its vertical speed. */
  hop: number;
  hopV: number;
  /** In the air off a crest or a ramp (y and vy are a ballistic flight); `grade` is the road's last rise per metre. */
  airborne: boolean;
  grade: number;
  /** Attitude of the body for the view: pitch (nose up +) and roll (right side up +), eased. */
  pitch: number;
  roll: number;
  /** Extra body yaw a drift shows on screen (radians toward the inside), eased; collisions use `yaw`. */
  slipVis: number;
  /** Seconds since a nose-in barrier hit: the scrape that follows costs no more speed. */
  wallCool: number;
  /** Vertical load on the tyres: 1 on the flat, above in a dip, below over a crest (grip follows it). */
  load: number;
  /** Gliding (scifi, drift button held in the air), and seconds of glide used this flight. */
  gliding: boolean;
  glideTime: number;
  /** The stay-on-track guide's eased share (0..1), so it comes in and goes out smoothly. */
  guideEase: number;
  /** Direction of travel at the guide's last look (radians), for the path's own turning. */
  guideTravel: number;
  /** How much the guide helps this person (0..1, assist.ts `learnDriver`): 1 for a first race, then it follows how
   * they drive: the lost share of the evidence so far (`guideLost` against `guideSkill`). The clocks behind it: seconds
   * off the road, the last brake into a bend, a drift boost waiting to count, and the end of a spin's grace. */
  assistLevel: number;
  guideLost: number;
  guideSkill: number;
  guideDrift: number;
  guideDriftAt: number;
  guideCalm: number;
  /** Seconds since the player last steered (the guide steers for a player whose hands are off). */
  guideHands: number;
  guideOff: number;
  guideBrake: number;
  yawRate: number;
  steer: number;
  throttle: number;
  fwd: number;
  lat: number;
  accel: number;
  lateral: number;
  where: Where;
  surface: Surface;
  air: number;
  // drift
  driftDir: -1 | 0 | 1;
  driftTime: number;
  driftTier: number;
  driftTurn: number;
  driftLastYaw: number;
  driftExit: number;
  driftArmed: number;
  // boost
  boostTime: number;
  boostPower: number;
  boostSource: BoostSource | null;
  nitro: number;
  draft: number;
  draftHold: number;
  draftGrace: number;
  // contact and hits
  stun: 'spin' | 'tumble' | null;
  stunTime: number;
  wallStun: number;
  bumpTime: number;
  shield: number;
  cornerCorrections: number;
  recover: number;
  item: Item | null;
  itemRoll: number;
  // race
  progress: number;
  lastS: number;
  lap: number;
  lapStart: number;
  lastLap: number | null;
  bestLap: number | null;
  finishTime: number | null;
  wrongTime: number;
  stuckTime: number;
  stuckFrom: number;
  safeS: number;
  safeOffset: number;
  /** The safe point's sample index: the level hint at a crossing when the car is put back. */
  safeIndex: number;
  /** A person's own steer and throttle this step, before any assist (the race sets them; lessons read them). */
  heldSteer: number;
  heldThrottle: number;
  heldBrake: number;
  onPad: number;
  /** Controls applied this step (for the view). */
  input: Controls;
}

export function createCar(seat: number, carClass: CarClass, variant: number, h: Handling, track: RaceTrack, slot: number): Car {
  const g = track.grid[slot];
  const car: Car = {
    seat, carClass, variant, h,
    x: g.x, y: 0, z: g.z, yaw: g.yaw, vx: 0, vz: 0, vy: 0, hop: 0, hopV: 0, airborne: false, grade: 0, pitch: 0, roll: 0, slipVis: 0, wallCool: 0, load: 1, gliding: false, glideTime: 0, guideEase: 0, guideTravel: 0, assistLevel: 1, guideLost: 0, guideSkill: 0, guideDrift: 0, guideDriftAt: 0, guideCalm: -9, guideHands: 0, guideOff: 0, guideBrake: -9, yawRate: 0, steer: 0, throttle: 0, fwd: 0, lat: 0,
    accel: 0, lateral: 0, where: emptyWhere(), surface: 'road', air: 0,
    driftDir: 0, driftTime: 0, driftTier: 0, driftTurn: 0, driftLastYaw: 0, driftExit: 1, driftArmed: 0,
    boostTime: 0, boostPower: 1, boostSource: null, nitro: 0, draft: 0, draftHold: 0, draftGrace: 0,
    stun: null, stunTime: 0, wallStun: 0, bumpTime: 0, shield: 0, cornerCorrections: 0, recover: 0, item: null, itemRoll: 0,
    progress: 0, lastS: 0, lap: 0, lapStart: 0, lastLap: null, bestLap: null, finishTime: null, wrongTime: 0,
    stuckTime: 0, stuckFrom: 0, safeS: 0, safeOffset: 0, safeIndex: -1, heldSteer: 0, heldThrottle: 0, heldBrake: 0, onPad: -1, input: neutral(),
  };
  // No hint on the grid: the slot's height picks the level (a grid never sits on a crossing, but say it).
  track.locate(car.x, car.z, -1, car.where, g.y);
  car.y = car.where.y;
  car.lastS = car.where.s;
  // Behind the line: progress starts negative so crossing it begins lap 1.
  car.progress = car.where.s > track.length / 2 ? car.where.s - track.length : car.where.s;
  car.safeS = car.where.s;
  car.safeOffset = car.where.offset;
  car.safeIndex = car.where.index;
  return car;
}

export const speedOf = (c: Car) => Math.hypot(c.vx, c.vz);

/** Start or extend a boost. Overlapping boosts partly add (longer + 0.3 × shorter, at most 3 s). */
export function giveBoost(c: Car, source: BoostSource, time: number, power: number, surge = 0) {
  if (time <= 0) return;
  if (c.boostTime > 0) {
    const long = Math.max(c.boostTime, time), short = Math.min(c.boostTime, time);
    c.boostTime = Math.min(3, long + 0.3 * short);
    if (power >= c.boostPower) {
      c.boostPower = power;
      c.boostSource = source;
    }
  } else {
    c.boostTime = time;
    c.boostPower = power;
    c.boostSource = source;
  }
  // The instant shove of a burst is skipped while the brake is held (braking never adds speed).
  if (surge > 0 && !(c.input?.brake > 0)) {
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    c.vx += fx * surge;
    c.vz += fz * surge;
  }
}

const moment = (c: Car, type: RaceMoment['type'], value = 0): RaceMoment => ({ type, seat: c.seat, value, x: c.x, y: c.y, z: c.z });

/** Ends a drift; pays its burst when `pay` and a tier is reached. */
export function endDrift(c: Car, pay: boolean, out: RaceMoment[]) {
  if (c.driftDir === 0) return;
  const d = c.h.drift;
  if (pay && c.driftTier > 0) {
    const share = Math.min(1, d.straight + c.driftTurn / d.turnFull);
    const t = c.driftTier - 1;
    giveBoost(c, 'drift', d.turbo[t] * share, 1 + (d.power[t] - 1) * share, d.surge[t] * c.h.top * share);
    out.push(moment(c, 'driftBurst', c.driftTier));
  }
  c.driftDir = 0;
  c.driftTime = 0;
  c.driftTier = 0;
  c.driftTurn = 0;
  c.driftExit = 0;
}

const exp = Math.exp;
/** Arcade gravity (m/s²) for flights, and the share of it a slope pushes along the road. */
export const GRAVITY = 30;
const SLOPE = 0.5;
/** Seconds a glide can hold a craft up in one flight. */
const GLIDE_MAX = 2;
/** Slower than this a car stays on the road over a lip or a crest. */
const LAUNCH_SPEED = 7;
/** Metres either side over which the road's vertical curvature is measured. */
const BEND = 3;

/**
 * Height: on the ground the car follows the road and its vertical speed is the road's rise; it leaves the ground when
 * the road falls away faster than gravity can follow (v² × the crest's curvature > g, or a step down such as a lip),
 * flies ballistically, and lands with a strength from the vertical closing speed.
 */
/** 0..: how much the road's bank leans into the way the car is turning (radians, never negative). */
function bankHelp(c: Car): number {
  if (c.airborne || Math.abs(c.yawRate) < 0.05) return 0;
  // Bank + lowers the right edge, which helps a right-hand turn (yaw rate negative).
  return Math.max(0, c.where.bank * -Math.sign(c.yawRate));
}

function terrain(c: Car, w: Where, track: RaceTrack, dt: number, out: RaceMoment[], glideHeld: boolean) {
  const along = Math.max(0, c.vx * w.tx + c.vz * w.tz);
  const ground = w.y;
  const roadVy = along * w.grade;
  if (!c.airborne) {
    // The road's vertical curvature over a few metres (negative over a crest), from the centre line.
    const yb = track.pointAt(w.s - BEND, 0).y, ya = track.pointAt(w.s + BEND, 0).y, y0 = track.pointAt(w.s, 0).y;
    const bend = (ya - 2 * y0 + yb) / (BEND * BEND);
    const drop = c.y + c.vy * dt - ground;
    c.load += (1 + (along * along * bend) / GRAVITY - c.load) * (1 - exp(-12 * dt));
    if (along > LAUNCH_SPEED && (along * along * -bend > GRAVITY * 1.05 || drop > 0.18)) {
      c.airborne = true;
      c.air = 0;
      c.glideTime = 0;
      c.y += c.vy * dt;
    } else {
      c.y = ground;
      c.vy = roadVy;
    }
  } else {
    // Glide (scifi): holding the drift button in the air takes most of gravity away for up to two seconds.
    const glide = c.h.glide < 1 && glideHeld && c.glideTime < GLIDE_MAX && c.air > 0.15;
    if (glide && !c.gliding) out.push(moment(c, 'glide', 1));
    c.gliding = glide;
    if (glide) c.glideTime += dt;
    c.vy -= GRAVITY * (glide ? c.h.glide : 1) * dt;
    if (glide && c.vy < -3) c.vy += (-3 - c.vy) * (1 - exp(-3 * dt));
    c.y += c.vy * dt;
    // A real flight (not a skip over a seam) is a jump: said once it has lasted a tenth of a second.
    if (c.air < 0.1 && c.air + dt >= 0.1) out.push(moment(c, 'jump', clamp((c.vy + GRAVITY * 0.1) / 10 + (c.y - ground) / 3, 0.1, 1)));
    c.air += dt;
    if (c.y <= ground) {
      const impact = Math.max(0, roadVy - c.vy);
      const strength = clamp(impact / 18, 0, 1);
      c.y = ground;
      c.vy = roadVy;
      c.airborne = false;
      c.gliding = false;
      c.load = 1 + strength;
      if (c.air > 0.12) {
        out.push(moment(c, 'landing', Math.max(0.05, strength)));
        // One rule for every class: a clean landing (nose along the travel, a real flight, no barrier) pays a short
        // burst; a crooked one costs a little speed.
        const v = Math.hypot(c.vx, c.vz) || 1;
        const aligned = (-Math.sin(c.yaw) * c.vx + -Math.cos(c.yaw) * c.vz) / v;
        if (c.air > 0.3 && aligned > 0.97 && c.wallStun <= 0) giveBoost(c, 'pad', 0.5, 1 + (c.h.boost.padPower - 1) * 0.7, c.h.top * 0.03);
        else {
          const keep = 1 - 0.12 * strength;
          c.vx *= keep;
          c.vz *= keep;
        }
      }
      c.air = 0;
    }
  }
  c.grade = w.grade;
  // Body attitude: the road under the car (pitch from the grade along the nose, roll from the bank across it), or
  // the flight path's slope in the air, eased so a lip does not snap the nose.
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  const facing = fx * w.tx + fz * w.tz;
  const speed = Math.hypot(c.vx, c.vz);
  const pitch = c.airborne ? Math.atan2(c.vy, Math.max(4, speed)) * 0.6 : Math.atan(w.grade) * facing;
  const roll = c.airborne ? c.roll * 0.98 : -w.bank * facing;
  const k = 1 - exp(-(c.airborne ? 4 : 14) * dt);
  c.pitch += (pitch - c.pitch) * k;
  c.roll += (roll - c.roll) * k;
}
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/**
 * Steps one car by dt (≤ 1/60 s). `rules` are the drift and boostPads switches. Moments are appended to `out`.
 */
export function stepCar(c: Car, inp: Controls, dt: number, track: RaceTrack, rules: { drift: boolean; pads: boolean }, out: RaceMoment[]) {
  const drift = rules.drift;
  const h = c.h;
  c.input = inp;
  let throttle = inp.throttle, brake = inp.brake, steerIn = inp.steer;
  if (c.stunTime > 0) {
    c.stunTime -= dt;
    throttle = 0;
    brake = 0;
    steerIn = 0;
    if (c.stunTime <= 0) c.stun = null;
  }
  if (c.wallStun > 0) {
    c.wallStun -= dt;
    throttle = 0;
  }
  if (c.recover > 0) c.recover = Math.max(0, c.recover - dt);
  if (c.shield > 0) c.shield = Math.max(0, c.shield - dt);
  if (c.bumpTime > 0) c.bumpTime -= dt;
  if (c.wallCool > 0) c.wallCool -= dt;

  // Steering wheel: analog follows the stick quickly, keys ramp in and return faster.
  if (inp.analog) c.steer += (steerIn - c.steer) * (1 - exp(-30 * dt));
  else {
    // Keys ramp in more slowly as speed grows (a tap is a small correction at speed) and return quickly.
    const back = steerIn === 0 || Math.sign(steerIn) !== Math.sign(c.steer);
    const fast = Math.min(1, Math.abs(c.fwd) / h.top);
    const slide = c.driftDir !== 0;
    const rate = (back ? (slide ? h.slide.back : h.steerReturn) : slide ? h.slide.ramp * (1 - h.slide.fade * fast) : h.steerRamp * (1 - h.keyFade * fast)) * dt;
    c.steer += clamp(steerIn - c.steer, -rate, rate);
  }
  c.throttle = throttle > 0 ? throttle : -brake;

  let fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
  let rx = -fz, rz = fx;
  let fwd = c.vx * fx + c.vz * fz;
  const fwd0 = fwd;
  const sp = Math.abs(fwd);
  const spFrac = Math.min(1, sp / h.top);

  // Boost and caps.
  if (c.boostTime > 0) {
    c.boostTime -= dt;
    if (c.boostTime <= 0) {
      c.boostTime = 0;
      c.boostPower = 1;
      c.boostSource = null;
    }
  }
  const boosting = c.boostTime > 0;
  const surf = surfaceCap(h, c.surface);
  // Elimination: the racer about to be knocked out finds a last push (2.5 % more top speed), so the chase is a race.
  const lastPush = (c as Car & { danger?: boolean }).danger ? 1.025 : 1;
  const capBase = h.top * (boosting ? 1 : surf) * (1 + c.draft * 0.06) * lastPush;
  const cap = boosting ? h.top * c.boostPower : capBase;

  // Longitudinal. The brake beats the engine and every boost; both pedals at rest hold the car still. The push after
  // being put back on the road needs the throttle (a parked car stays parked).
  let a = 0;
  if (brake > 0 && fwd > 0.5) a = -h.brake * brake;
  else if (brake > 0 && throttle > 0) a = fwd > 0 ? -Math.min(h.brake, fwd / dt) : 0;
  else if (boosting && brake === 0 && (throttle > 0 || c.boostSource !== 'recover') && fwd < cap && fwd > -1) a = Math.max(h.boost.accel, throttle * h.accel);
  else if (throttle > 0 && fwd > -0.5) {
    if (fwd < cap) {
      const knee = h.knee * cap;
      const taper = fwd < knee ? 1 : 1 + (h.tail - 1) * clamp((fwd - knee) / Math.max(1e-3, cap - knee), 0, 1);
      a = h.accel * taper * throttle;
    }
  } else if (brake > 0) {
    if (fwd > 0.5) a = -h.brake * brake;
    else if (fwd > -h.reverse) a = -h.reverseAccel * brake;
  } else {
    const drag = h.coast + h.coastV * sp;
    a = fwd > 0 ? -drag : fwd < 0 ? drag : 0;
  }
  if (c.driftDir !== 0 && a > 0) a *= h.drift.push;
  if (c.airborne) a = -Math.sign(fwd) * (0.02 * sp);
  else if (c.grade !== 0) {
    // A share of gravity along the slope: uphill slows, downhill helps (the nose's share of the road's grade).
    const along = -Math.sin(c.yaw) * c.where.tx + -Math.cos(c.yaw) * c.where.tz;
    a -= SLOPE * GRAVITY * Math.sin(Math.atan(c.grade)) * along;
  }
  if (c.stun) a = -Math.sign(fwd) * 1.2 * sp;
  let nf = fwd + a * dt;
  if ((a < 0 && fwd > 0 && nf < 0 && throttle === 0 && brake === 0) || (a > 0 && fwd < 0 && nf > 0 && brake === 0 && throttle === 0)) nf = 0;
  if (fwd > cap && !(boosting && throttle >= 0 && fwd < cap)) {
    const bleed = c.surface === 'rough' && !boosting ? h.roughBleed : h.bleed;
    nf = cap + (Math.min(nf, fwd) - cap) * exp(-bleed * dt);
  }
  fwd = nf;

  // Drift start, hold and release.
  const d = h.drift;
  if (drift && c.stunTime <= 0) {
    if (inp.drift && c.driftDir === 0 && !c.airborne) {
      if (c.driftArmed === 0 && d.hop > 0 && c.hop <= 0 && !c.airborne && sp > 3) {
        c.hopV = d.hop;
        c.driftArmed = 0.6;
      } else if (c.driftArmed === 0) c.driftArmed = 0.6;
      if (Math.abs(c.steer) >= (inp.analog ? 0.18 : 0.3) && sp >= d.min * h.top && c.wallStun <= 0) {
        c.driftDir = c.steer > 0 ? 1 : -1;
        c.driftTime = 0;
        c.driftTier = 0;
        c.driftTurn = 0;
        c.driftLastYaw = Math.atan2(c.where.tx, c.where.tz);
        const kv = -c.driftDir * d.kick;
        c.vx += rx * kv;
        c.vz += rz * kv;
        out.push(moment(c, 'driftStart', c.driftDir));
      }
    }
    if (!inp.drift) c.driftArmed = 0;
    else if (c.driftArmed > 0 && c.driftDir === 0) c.driftArmed = Math.max(0.0001, c.driftArmed - dt);
    if (c.driftDir !== 0) {
      if (!inp.drift) endDrift(c, true, out);
      else if (sp < d.keep * h.top) endDrift(c, false, out);
    }
  } else if (c.driftDir !== 0) endDrift(c, false, out);

  // Yaw.
  const dirSign = fwd >= -0.3 ? 1 : -1;
  let target: number;
  if (c.driftDir !== 0) {
    const into = c.steer * c.driftDir;
    const arc = d.base + (into > 0 ? d.modIn * into : d.modOut * into);
    target = -c.driftDir * arc;
    const rate = 1 + (into > 0 ? d.chargeIn * into : d.chargeOut * -into);
    c.driftTime += dt * Math.max(0.2, rate);
    let tier = 0;
    while (tier < 3 && c.driftTime >= d.tiers[tier]) tier++;
    if (tier > c.driftTier) {
      c.driftTier = tier;
      out.push(moment(c, 'driftTier', tier));
    }
    const roadYaw = Math.atan2(c.where.tx, c.where.tz);
    let dy = roadYaw - c.driftLastYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    c.driftTurn += Math.abs(dy);
    c.driftLastYaw = roadYaw;
  } else {
    let turn = turnAt(h, fwd);
    if (sp < h.turnFull && throttle > 0) turn = Math.max(turn, h.turnLow * h.pivot);
    // Keys are all or nothing: below a third of top speed their full lock turns gently (a launch holds its line).
    if (!inp.analog) turn *= h.keyLow + (1 - h.keyLow) * Math.min(1, sp / (h.top * 0.35));
    if (c.airborne) turn *= c.gliding ? 0.45 * h.glideSteer : 0.45;
    // A corner banked toward its inside turns tighter (the road leans the car into it).
    turn *= 1 + 0.9 * bankHelp(c);
    if (h.airbrake > 0 && brake > 0 && fwd > h.top / 3) turn *= 1 + h.airbrake * brake;
    target = -c.steer * turn * dirSign;
  }
  if (c.stun === 'spin') target = 9 * (c.seat % 2 ? 1 : -1);
  c.yawRate += (target - c.yawRate) * (1 - exp(-dt / (c.driftDir !== 0 ? h.slide.lag : h.yawLag)));
  c.yaw += c.yawRate * dt;

  // Grip: the velocity follows the nose at the class's rate.
  const vx0 = c.vx + fx * (fwd - fwd0), vz0 = c.vz + fz * (fwd - fwd0);
  fx = -Math.sin(c.yaw);
  fz = -Math.cos(c.yaw);
  rx = -fz;
  rz = fx;
  let f2 = vx0 * fx + vz0 * fz;
  const lat = vx0 * rx + vz0 * rz;
  let grip = h.grip * (1 - h.gripFade * spFrac * spFrac);
  if (h.airbrake > 0 && brake > 0 && fwd > h.top / 3) grip *= 1 + h.airbrake * brake;
  if (c.driftDir !== 0) grip = d.grip;
  else if (c.driftExit < d.exitGrip) {
    c.driftExit += dt;
    grip = d.grip + (grip - d.grip) * Math.min(1, c.driftExit / d.exitGrip);
  }
  if (c.bumpTime > 0) grip = Math.min(grip, h.bumpGrip);
  if (c.stun) grip = 3;
  if (c.hop > 0) grip *= 0.5;
  // Load: a dip presses the car down (more grip), a crest lifts it (less); a bank into the turn holds it.
  grip *= (1 + h.load * (Math.max(0.35, Math.min(1.7, c.load)) - 1)) * (1 + 1.5 * bankHelp(c));
  if (c.airborne) grip = c.gliding ? 0.6 : 0.15;
  const nl = lat * exp(-grip * dt);
  // The scrubbed sideways speed is partly handed to the nose (a slide does not bleed it all), but never more than
  // keeps the speed it had: turning must not create speed.
  if (f2 > 0) {
    const keepAll = Math.sqrt(Math.max(0, f2 * f2 + lat * lat - nl * nl));
    f2 += (keepAll - f2) * (c.driftDir !== 0 ? 0.8 : h.gripKeep);
  }
  const nvx = fx * f2 + rx * nl, nvz = fz * f2 + rz * nl;
  c.accel = (f2 - fwd0) / dt;
  c.lateral = c.lateral + ((f2 * c.yawRate * -1) - c.lateral) * (1 - exp(-10 * dt));
  c.vx = nvx;
  c.vz = nvz;
  c.fwd = f2;
  c.lat = nl;

  // Hop (kart drift).
  if (c.hop > 0 || c.hopV > 0) {
    c.hopV -= GRAVITY * 1.3 * dt;
    c.hop += c.hopV * dt;
    if (c.hop <= 0) {
      c.hop = 0;
      c.hopV = 0;
    }
  }
  // The drift shows on the body: the nose turns further into the corner than the physics' slip.
  c.slipVis += ((c.driftDir !== 0 ? c.driftDir * d.slipVisual : 0) - c.slipVis) * (1 - exp(-(c.driftDir !== 0 ? 9 : 6) * dt));

  // Move, then the track answers: surface, height, barriers.
  c.x += c.vx * dt;
  c.z += c.vz * dt;
  const w = track.locate(c.x, c.z, c.where.index, c.where);
  // Glide is the drift button in the air: with `drift` off, holding it does nothing.
  terrain(c, w, track, dt, out, inp.drift && rules.drift);
  c.surface = c.airborne || c.hop > 0.05 ? 'air' : w.surface;
  const sideHalf = h.halfWidth + Math.abs(Math.sin(c.yaw - Math.atan2(-w.tx, -w.tz))) * (h.halfLength - h.halfWidth);
  const over = w.offset > 0 ? w.offset + sideHalf - w.wallRight : -w.offset + sideHalf - w.wallLeft;
  if (over > 0 && c.recover <= 0) {
    const side = w.offset > 0 ? 1 : -1;
    // Outward normal (toward the barrier) = side × right of travel.
    const nx = -w.tz * side, nz = w.tx * side;
    c.x -= nx * over;
    c.z -= nz * over;
    const vn = c.vx * nx + c.vz * nz;
    if (vn > 0) {
      const v = Math.hypot(c.vx, c.vz) || 1;
      const inc = clamp(vn / v, 0, 1);
      const bounce = Math.min(h.wall.bounceMax, (h.wall.glanceBounce + (h.wall.bounce - h.wall.glanceBounce) * inc) * vn);
      const loss = c.wallCool > 0 ? 0 : h.wall.glanceLoss + (h.wall.loss - h.wall.glanceLoss) * inc;
      c.vx -= nx * (vn + bounce);
      c.vz -= nz * (vn + bounce);
      const tvx = c.vx, tvz = c.vz, tl = Math.hypot(tvx, tvz);
      if (tl > 0) {
        const keep = Math.max(0, tl - loss * vn) / tl;
        c.vx *= keep;
        c.vz *= keep;
      }
      if (inc < 0.6 && tl > 2) {
        // Glancing: the nose turns along the barrier.
        const along = Math.atan2(-c.vx, -c.vz);
        let dy = along - c.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        c.yaw += dy * h.wall.align * Math.min(1, 12 * dt * (1 + 3 * inc));
      }
      if (inc > 0.5 && vn > 6) {
        // Nose-in: never a dead stop. The car glances off along the barrier with a share of its speed, turned
        // toward the side it was already heading.
        const tx = w.tx * -side, tz = w.tz * -side;
        const fwdAlong = -Math.sin(c.yaw) * w.tx + -Math.cos(c.yaw) * w.tz;
        const dir = fwdAlong >= 0 ? 1 : -1;
        const keep = 0.45 * v;
        const now = c.vx * w.tx * dir + c.vz * w.tz * dir;
        if (now < keep) {
          c.vx += w.tx * dir * (keep - now);
          c.vz += w.tz * dir * (keep - now);
        }
        void tx;
        void tz;
        const along = Math.atan2(-w.tx * dir, -w.tz * dir);
        let dy = along - c.yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        c.yaw += dy * 0.8;
        c.wallStun = h.wall.stun;
        c.wallCool = 0.35;
        endDrift(c, false, out);
        c.yawRate = 0;
      }
      if (vn > 1.5) out.push(moment(c, 'wall', clamp(vn / 14, 0.05, 1)));
    }
  }

  // Boost pads: only a car on the ground (not in flight, not on a drift hop: the safe point's predicate) touches one.
  let pad = -1;
  for (let i = 0; i < track.pads.length && !c.airborne && c.hop <= 0.05; i++) {
    const p = track.pads[i];
    let ds = w.s - p.s;
    if (ds < -track.length / 2) ds += track.length;
    if (ds >= 0 && ds <= p.length && Math.abs(w.offset - p.offset) <= p.halfWidth + h.halfWidth * 0.5) pad = i;
  }
  if (pad >= 0 && pad !== c.onPad && rules.pads) {
    giveBoost(c, 'pad', h.boost.padTime, h.boost.padPower);
    const s = Math.hypot(c.vx, c.vz);
    if (s < h.top) {
      const k = h.top / Math.max(1, s);
      c.vx = s > 1 ? c.vx * k : -Math.sin(c.yaw) * h.top;
      c.vz = s > 1 ? c.vz * k : -Math.cos(c.yaw) * h.top;
    }
    out.push(moment(c, 'boostPad', pad));
  }
  c.onPad = pad;
}

// The rounded footprint is the hull of four circles centred one radius in from the sides.
const CORNER_SLOP = 0.03;
const cornerWhere = emptyWhere();

export function correctWallCorners(c: Car, track: RaceTrack) {
  const { halfWidth, halfLength, cornerRadius: radius } = c.h;
  if (c.recover > 0) return;
  // The road is inside both barriers. Leave the ordinary racing line on the original fast path.
  if (c.where.halfWidth - Math.abs(c.where.offset) > halfLength + halfWidth + 1) return;
  const n = track.outline.length, step = track.length / n;
  for (let pass = 0; pass < 4; pass++) {
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    let deepest = CORNER_SLOP, nx = 0, nz = 0, side = 0;
    for (let i = 0; i < 4; i++) {
      const x = (i & 1 ? 1 : -1) * (halfWidth - radius);
      const z = (i & 2 ? 1 : -1) * (halfLength - radius);
      const px = c.x - fz * x + fx * z, pz = c.z + fx * x + fz * z;
      const w = track.locate(px, pz, c.where.index, cornerWhere, c.y);
      const sign = w.offset >= 0 ? 1 : -1;
      const col = sign > 0 ? 5 : 4;
      // Use the actual face between the two barrier samples, including a taper in the runoff.
      const j = (w.index + 1) % n;
      const a = track.pointAt(w.index * step, sign * track.outline[w.index][col]);
      const ax = a.x, az = a.z; // pointAt borrows its return value.
      const b = track.pointAt(j * step, sign * track.outline[j][col]);
      const dx = b.x - ax, dz = b.z - az, length = Math.hypot(dx, dz);
      if (!length) continue;
      const normalX = -sign * dz / length, normalZ = sign * dx / length;
      const depth = (px - ax) * normalX + (pz - az) * normalZ + radius;
      if (depth > deepest) {
        deepest = depth;
        nx = normalX;
        nz = normalZ;
        side = sign;
      }
    }
    if (!side) break;
    c.x -= nx * deepest;
    c.z -= nz * deepest;
    c.cornerCorrections++;
    track.locate(c.x, c.z, c.where.index, c.where, c.y);
  }
}
