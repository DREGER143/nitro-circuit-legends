// Handling data of the three car classes. One step (`car.ts`) drives all three; each class differs on purpose:
// - kart: light and nimble. Snappy launch, tight steering, short grippy slides, hop into a drift, quick mini-turbos.
//   Numbers after Sparkdrift GP's 150cc kart (playdrop-original-karting src/game/kart.js TUNE, CLASS.medium).
// - regular: a race car with weight. Slower to launch, higher top speed, steering that widens with speed, a long
//   powerslide that needs catching, momentum through bumps, braking matters.
// - scifi: an anti-gravity craft. The fastest and floatiest: grip fades at speed, the air brake carves corners,
//   slides keep their speed, walls are glanced off. Numbers after the sci-fi racer's Pro class
//   (playdrop-original-scifi-racer src/physics/constants.ts).
// Every number is at the `fast` speed; `scaled()` applies `relaxed` and `extreme`.
import type { CarClass, Speed, Steering, Surface } from '../seams/ids';

export interface Handling {
  /** Road top speed, m/s. */
  top: number;
  reverse: number;
  /** Launch push m/s², full up to knee × top, then fading to tail × accel at top. */
  accel: number;
  knee: number;
  tail: number;
  reverseAccel: number;
  brake: number;
  /** Rolling drag off the throttle: coast + coastV × speed, m/s². */
  coast: number;
  coastV: number;
  /** 1/s: speed above the cap bleeds off exponentially. */
  bleed: number;
  /** Yaw rate rad/s at low speed and at top speed (plain steering). */
  turnLow: number;
  turnTop: number;
  /** Speed (m/s) for full steering authority; below it the car cannot turn on the spot. */
  turnFull: number;
  /** Share of steering at a standstill while on the throttle. */
  pivot: number;
  /** s for the chassis yaw to follow the wheel (weight). */
  yawLag: number;
  /** 1/s digital steer ramp and return. */
  steerRamp: number;
  steerReturn: number;
  /** While drifting: the wheel's key ramp, return and ramp fade at top speed, and the chassis yaw lag (the slide keeps
   * the class's own response whatever the `steering` setting). */
  slide: { ramp: number; back: number; fade: number; lag: number };
  /** Share of the plain yaw rate a key's full lock has at a standstill (full from a third of top speed). */
  keyLow: number;
  /** Share of the keys' steering ramp lost at top speed. */
  keyFade: number;
  /** Lateral velocity damping 1/s, and the share of it lost at top speed. */
  grip: number;
  gripFade: number;
  /** Share of scrubbed sideways speed carried forward. */
  gripKeep: number;
  /** Air brake (scifi): × yaw rate and × grip while braking above a third of top speed. 0 = none. */
  airbrake: number;
  /** Glide (scifi): share of gravity while the drift button is held in the air (1 = no glide), and its air steering. */
  glide: number;
  glideSteer: number;
  /** How much vertical load (dips heavy, crests light) changes grip: 0 none, 1 all of it. */
  load: number;
  drift: {
    /** × top to start, × top under which it breaks. */
    min: number;
    keep: number;
    /** rad/s arc with a neutral stick, added steering into it, removed steering out of it. */
    base: number;
    modIn: number;
    modOut: number;
    /** Lateral damping while drifting, and s for grip to come back after. */
    grip: number;
    exitGrip: number;
    /** m/s outward slide at the start. */
    kick: number;
    /** m/s of hop at the start (kart), 0 for none. */
    hop: number;
    /** s of charge (neutral stick) for tiers 1, 2, 3. */
    tiers: [number, number, number];
    /** Charge rate bonus steering into the drift, malus steering out of it. */
    chargeIn: number;
    chargeOut: number;
    /** Burst per tier: seconds, × top cap, × top of instant speed. */
    turbo: [number, number, number];
    power: [number, number, number];
    surge: [number, number, number];
    /** A drift pays for a corner: share paid on a dead straight, rad of road turn for full pay. */
    straight: number;
    turnFull: number;
    /** Visual body slip into the drift, rad (for cars; the sim's own slip is physical). */
    slipVisual: number;
    /** Share of the engine's push kept while drifting. */
    push: number;
  };
  boost: {
    /** m/s² push while a boost runs below its cap. */
    accel: number;
    padTime: number;
    padPower: number;
    /** Start boost per tier (good, great, perfect): seconds, power. */
    startTime: [number, number, number];
    startPower: number;
  };
  /** × top on kerbs and off the track, and 1/s bleed down to it. */
  kerb: number;
  rough: number;
  roughBleed: number;
  wall: {
    bounce: number;
    glanceBounce: number;
    bounceMax: number;
    loss: number;
    glanceLoss: number;
    /** Glancing contacts turn the car along the wall by this share. */
    align: number;
    /** s of no throttle after a head-on hit. */
    stun: number;
  };
  /** Body half width and half length (m) for walls and contact. */
  halfWidth: number;
  halfLength: number;
  /** Measured model footprint corner radius (m). Physics v3 uses the original capsule. */
  cornerRadius: number;
  /** Contact mass (a heavy car shoves a light one). */
  mass: number;
  /** Seconds of reduced grip after a bump so the shove carries, and that grip. */
  bumpTime: number;
  bumpGrip: number;
}

const KART: Handling = {
  top: 25,
  reverse: 8,
  accel: 19,
  knee: 0.55,
  tail: 0.09,
  reverseAccel: 11,
  brake: 32,
  coast: 2.6,
  coastV: 0.06,
  bleed: 2,
  turnLow: 2.5,
  turnTop: 1.15,
  turnFull: 5,
  pivot: 0.6,
  yawLag: 0.05,
  steerRamp: 12,
  steerReturn: 16,
  keyLow: 0.55,
  keyFade: 0.35,
  slide: { ramp: 12, back: 16, fade: 0.35, lag: 0.05 },
  grip: 14,
  gripFade: 0,
  gripKeep: 0.6,
  airbrake: 0,
  glide: 1,
  glideSteer: 0,
  load: 0.8,
  drift: {
    min: 0.4,
    keep: 0.25,
    base: 1.1,
    modIn: 0.92,
    modOut: 0.62,
    grip: 7,
    exitGrip: 0.08,
    kick: 2.4,
    hop: 3.5,
    // Quick mini-turbos: a short corner reaches the first spark, a long one the third (fourth round: bursts were
    // under one a lap on the wild cup).
    tiers: [0.4, 0.95, 1.7],
    chargeIn: 0.45,
    chargeOut: -0.5,
    turbo: [0.85, 1.35, 1.9],
    power: [1.26, 1.3, 1.34],
    surge: [0.04, 0.07, 0.1],
    straight: 0.25,
    turnFull: 0.5,
    slipVisual: 0.46,
    push: 1,
  },
  boost: { accel: 45, padTime: 1, padPower: 1.34, startTime: [0.5, 0.8, 1.2], startPower: 1.3 },
  kerb: 0.85,
  rough: 0.5,
  roughBleed: 2.5,
  wall: { bounce: 0.35, glanceBounce: 0.08, bounceMax: 4, loss: 0.6, glanceLoss: 0.12, align: 0.75, stun: 0.18 },
  halfWidth: 0.85,
  halfLength: 1.125,
  cornerRadius: 0.25,
  mass: 1,
  bumpTime: 0.4,
  bumpGrip: 2.5,
};

const REGULAR: Handling = {
  top: 33,
  reverse: 9,
  // Fifth round: a stronger launch (12.5 -> 15.5 m/s², the taper later) and earlier turn-in (less yaw lag, a
  // quicker wheel), still the heaviest and least nimble of the three.
  accel: 15.5,
  knee: 0.55,
  tail: 0.12,
  reverseAccel: 8,
  brake: 30,
  coast: 1.8,
  coastV: 0.045,
  bleed: 1.5,
  turnLow: 1.9,
  turnTop: 0.66,
  turnFull: 6,
  pivot: 0.4,
  yawLag: 0.05,
  steerRamp: 10,
  steerReturn: 10,
  keyLow: 0.55,
  keyFade: 0.35,
  slide: { ramp: 10, back: 10, fade: 0.35, lag: 0.05 },
  grip: 10,
  gripFade: 0.25,
  gripKeep: 0.75,
  airbrake: 0,
  glide: 1,
  glideSteer: 0,
  load: 1,
  drift: {
    min: 0.35,
    keep: 0.22,
    base: 0.72,
    modIn: 0.62,
    modOut: 0.5,
    grip: 2.6,
    exitGrip: 0.65,
    kick: 3.4,
    hop: 0,
    tiers: [0.8, 1.7, 2.8],
    chargeIn: 0.4,
    chargeOut: -0.45,
    turbo: [0.5, 0.9, 1.3],
    power: [1.18, 1.22, 1.26],
    surge: [0.02, 0.03, 0.045],
    straight: 0.25,
    turnFull: 0.55,
    slipVisual: 0.6,
    push: 0.9,
  },
  boost: { accel: 32, padTime: 1, padPower: 1.28, startTime: [0.5, 0.8, 1.1], startPower: 1.22 },
  kerb: 0.9,
  rough: 0.6,
  roughBleed: 1.6,
  wall: { bounce: 0.3, glanceBounce: 0.06, bounceMax: 5, loss: 0.65, glanceLoss: 0.16, align: 0.65, stun: 0.25 },
  halfWidth: 1.05,
  halfLength: 2.57,
  cornerRadius: 0.20,
  mass: 1.6,
  bumpTime: 0.35,
  bumpGrip: 3,
};

const SCIFI: Handling = {
  // The fast class (fifth round: 42 -> 52 m/s, 187 km/h at fast): it must feel faster than the others on the straights.
  top: 52,
  reverse: 10,
  accel: 27,
  knee: 0.6,
  tail: 0.1,
  reverseAccel: 12,
  brake: 32,
  coast: 1.1,
  coastV: 0.025,
  bleed: 1.4,
  turnLow: 2.2,
  turnTop: 0.78,
  turnFull: 4,
  pivot: 0.7,
  yawLag: 0.07,
  steerRamp: 9,
  steerReturn: 12,
  keyLow: 0.55,
  keyFade: 0.35,
  slide: { ramp: 9, back: 12, fade: 0.35, lag: 0.07 },
  grip: 7.5,
  gripFade: 0.25,
  gripKeep: 0.82,
  airbrake: 0.75,
  glide: 0.32,
  glideSteer: 1.4,
  load: 0.6,
  drift: {
    min: 0.45,
    keep: 0.3,
    base: 0.85,
    modIn: 0.6,
    modOut: 0.42,
    grip: 3.2,
    exitGrip: 0.1,
    kick: 2.6,
    hop: 0,
    tiers: [0.6, 1.3, 2.2],
    chargeIn: 0.4,
    chargeOut: -0.45,
    turbo: [0.6, 1.0, 1.4],
    power: [1.2, 1.25, 1.3],
    surge: [0.04, 0.07, 0.1],
    straight: 0.4,
    turnFull: 0.45,
    slipVisual: 0.25,
    push: 0.92,
  },
  boost: { accel: 60, padTime: 1.1, padPower: 1.32, startTime: [0.5, 0.8, 1.2], startPower: 1.28 },
  kerb: 0.95,
  rough: 0.7,
  roughBleed: 1.5,
  wall: { bounce: 0.45, glanceBounce: 0.12, bounceMax: 5, loss: 0.4, glanceLoss: 0.06, align: 0.85, stun: 0.14 },
  halfWidth: 1.45,
  halfLength: 2.36,
  cornerRadius: 0.30,
  mass: 0.9,
  bumpTime: 0.45,
  bumpGrip: 2,
};

export const HANDLING: Record<CarClass, Handling> = { kart: KART, regular: REGULAR, scifi: SCIFI };

/** Speed setting: × top speed, launch and brakes; plain steering × k^-0.75 so faster speeds ask for drifts. */
export const SPEED_SCALE: Record<Speed, number> = { relaxed: 0.8, fast: 1, extreme: 1.2 };

export function scaled(carClass: CarClass, speed: Speed): Handling {
  const h = HANDLING[carClass];
  const k = SPEED_SCALE[speed];
  const turn = Math.pow(k, -0.75);
  return {
    ...h,
    top: h.top * k,
    accel: h.accel * k,
    brake: h.brake * k,
    turnTop: h.turnTop * turn,
    drift: { ...h.drift },
    boost: { ...h.boost, accel: h.boost.accel * k },
    wall: { ...h.wall },
  };
}

/**
 * The `steering` setting, applied to people's cars only (CPU drivers keep the class's handling). Multipliers on the
 * wheel's key ramp and return, the chassis yaw lag and the plain yaw rate at top speed; the share of a key's full lock
 * at a standstill and of its ramp lost at top speed. A drift keeps the class's own wheel ramp and yaw lag.
 * `quick` (0.17.0): the heavier car and the craft turn in sooner and a little more at speed; the kart, already the
 * nimblest, gets a quicker wheel and full key steering from the start. `classic` is the handling up to 0.16.0.
 */
export interface SteeringFeel { ramp: number; back: number; lag: number; top: number; keyLow: number; keyFade: number }
const CLASSIC_FEEL: SteeringFeel = { ramp: 1, back: 1, lag: 1, top: 1, keyLow: 0.55, keyFade: 0.35 };
export const STEERING_FEEL: Record<Steering, Record<CarClass, SteeringFeel>> = {
  classic: { kart: CLASSIC_FEEL, regular: CLASSIC_FEEL, scifi: CLASSIC_FEEL },
  quick: {
    kart: { ramp: 1, back: 1, lag: 1, top: 1.1, keyLow: 0.85, keyFade: 0.35 },
    regular: { ramp: 1.6, back: 1.3, lag: 0.7, top: 1.18, keyLow: 0.85, keyFade: 0.15 },
    scifi: { ramp: 1.6, back: 1.3, lag: 0.7, top: 1.18, keyLow: 0.85, keyFade: 0.15 },
  },
  sharp: {
    kart: { ramp: 2, back: 1.5, lag: 0.7, top: 1.1, keyLow: 1, keyFade: 0 },
    regular: { ramp: 2.2, back: 1.6, lag: 0.5, top: 1.3, keyLow: 1, keyFade: 0 },
    scifi: { ramp: 2.2, back: 1.6, lag: 0.5, top: 1.3, keyLow: 1, keyFade: 0 },
  },
};

/** A person's handling under the `steering` setting. */
export function steered(h: Handling, carClass: CarClass, steering: Steering): Handling {
  if (steering === 'classic') return h;
  const f = STEERING_FEEL[steering][carClass];
  return {
    ...h,
    steerRamp: h.steerRamp * f.ramp,
    steerReturn: h.steerReturn * f.back,
    yawLag: h.yawLag * f.lag,
    turnTop: h.turnTop * f.top,
    keyLow: f.keyLow,
    keyFade: f.keyFade,
  };
}

/** Speed cap share on each surface. */
export function surfaceCap(h: Handling, surface: Surface): number {
  return surface === 'rough' ? h.rough : surface === 'kerb' ? h.kerb : 1;
}

/** Plain steering yaw rate available at a forward speed (rad/s). */
export function turnAt(h: Handling, speed: number): number {
  const v = Math.abs(speed);
  const f = Math.min(1, v / h.top);
  return (h.turnLow + (h.turnTop - h.turnLow) * f) * Math.min(1, v / h.turnFull);
}
