// What the generator assumes about each car class and environment. Core owns the real handling; these numbers only
// size the track (so a lap takes about the same time in every class) and give the CPU line a target speed, which
// core may recompute from `RacingLine.assumed`.
import type { CarClass, Environment, TrackLength } from '../src/seams/ids';
import type { TrackTime } from '../src/seams/track';

export interface ClassShape {
  /** Multiplies the plan's straights, gaps, lap length and the furniture's sizes. */
  scale: number;
  /** Multiplies every corner radius (faster classes need wider corners for a drift to pay: core, Nov 22). */
  radius: number;
  /** Road width edge line to edge line, metres. */
  width: number;
  /** Handling the racing line's speeds assume (the `fast` speed setting). */
  topSpeed: number;
  lateralGrip: number;
  braking: number;
  acceleration: number;
  /** Half the car's width plus a margin: the racing line keeps this far inside the edge lines. */
  lineMargin: number;
}

export const CLASS_SHAPES: Readonly<Record<CarClass, ClassShape>> = {
  // Top speeds are core's (Nov 22: 90, 119 and 151 km/h at the fast setting). Hairpins come out at 12-16 m for a kart,
  // 23-30 m for a regular car and 28-37 m for a sci-fi craft (core asked 12-20, 20-45 and 25-55).
  kart: { scale: 1, radius: 1, width: 12, topSpeed: 25, lateralGrip: 13, braking: 14, acceleration: 7, lineMargin: 1.5 },
  regular: { scale: 1.45, radius: 1.9, width: 14, topSpeed: 33, lateralGrip: 15, braking: 16, acceleration: 7.5, lineMargin: 1.8 },
  scifi: { scale: 1.8, radius: 2.3, width: 17, topSpeed: 42, lateralGrip: 18, braking: 19, acceleration: 9, lineMargin: 1.9 },
};

/** Lap length in metres for a kart (other classes multiply by their scale). */
export const LAP_RANGE: Readonly<Record<TrackLength, readonly [number, number]>> = {
  short: [860, 1150],
  medium: [1150, 1500],
  long: [1550, 2000],
};

/** How many corner pieces (a chicane or esses counts once). */
export const PIECE_COUNT: Readonly<Record<TrackLength, readonly [number, number]>> = {
  short: [5, 7],
  medium: [7, 10],
  long: [10, 13],
};

export const ENVIRONMENT_TIME: Readonly<Record<Environment, TrackTime>> = {
  alpine: 'day',
  volcano: 'night',
  circuit: 'day',
  coast: 'day',
  canyon: 'dusk',
  neon: 'night',
};
