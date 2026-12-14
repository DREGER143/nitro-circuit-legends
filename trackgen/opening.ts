// How long after the green light the last car on the grid clears the first corner, at full throttle, with core's own
// launch (src/sim/handling.ts at the `fast` speed) and the racing line's speed limit through the corner. The owner's
// test: a new player has steered through a corner about ten seconds after Play (3.5 s of countdown).
import type { CarClass } from '../src/seams/ids';
import { HANDLING } from '../src/sim/handling';

/** Seconds from GO to the first corner's exit for the back grid slot, at most. */
export const OPENING_LIMIT: Readonly<Record<CarClass, number>> = { kart: 6.5, regular: 7, scifi: 7 };
/** The launch the critic measured: first motion 0.6 s after GO when the throttle is held through the count. */
export const LAUNCH_DELAY = 0.6;

export interface OpeningInput {
  lap: number;
  step: number;
  /** Racing-line target speed per centre sample, m/s. */
  speed: ArrayLike<number>;
  /** Grid slot distances along the lap (just behind the line: near `lap`). */
  grid: readonly { distance: number }[];
  /** Corners in lap order; the first one starting after the line is the first corner. */
  corners: readonly { from: number; to: number }[];
}

/** Seconds from GO to the first corner's exit for the back slot, and the metres it covers. */
export function openingTime(input: OpeningInput, carClass: CarClass): { seconds: number; metres: number } {
  const h = HANDLING[carClass];
  const { lap, step, speed } = input;
  const n = speed.length;
  const behind = Math.max(...input.grid.map(g => (lap - g.distance) % lap));
  const first = input.corners.slice().filter(c => c.from > 0 && c.from < lap / 2).sort((a, b) => a.from - b.from)[0];
  if (!first) return { seconds: Infinity, metres: Infinity };
  const end = first.to + behind;
  const dt = 1 / 120;
  let s = 0, v = 0, t = LAUNCH_DELAY;
  while (s < end && t < 60) {
    const d = ((s - behind) % lap + lap) % lap;
    const i = Math.floor(d / step) % n, f = d / step - Math.floor(d / step);
    const limit = speed[i] + (speed[(i + 1) % n] - speed[i]) * f;
    const knee = h.knee * h.top;
    const taper = v < knee ? 1 : 1 + (h.tail - 1) * Math.min(1, Math.max(0, (v - knee) / Math.max(1e-3, h.top - knee)));
    v = Math.min(v + h.accel * taper * dt, h.top, Math.max(limit, 1));
    s += v * dt;
    t += dt;
  }
  return { seconds: t, metres: end };
}
