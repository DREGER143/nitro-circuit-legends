import { CAR_CLASSES, type CarClass } from '../src/seams/ids';
import type { Ramp, TrackCrossing } from '../src/seams/track';
import { CLASS_SHAPES } from './classes';
import { ELEVATION, LANDING, LIP } from './height';

type Interval = { from: number; to: number };

function landingFor(ramp: Ramp, carClass: CarClass) {
  const modes = Object.values(ELEVATION).filter(mode =>
    Math.abs(Math.min(2.5, LIP[carClass] * mode.lip) - ramp.height) < 0.011);
  return LANDING[carClass] * Math.max(...(modes.length ? modes : Object.values(ELEVATION)).map(mode => mode.landing));
}

/** Both arms of a bridge reserve the span: a gantry below the deck can stick through it. */
export function overheadExclusions(scale: number, ramps: readonly Ramp[], crossings: readonly TrackCrossing[]): Interval[] {
  const carClass = CAR_CLASSES.find(id => CLASS_SHAPES[id].scale === scale)!;
  return [
    ...ramps.map(q => ({ from: q.distance - 40 * scale, to: q.distance + q.length + landingFor(q, carClass) })),
    ...crossings.flatMap(q => [q.upper, q.lower]),
  ];
}
