// Where a figure-eight passes over itself. A crossing is kept only if there is exactly one, the two legs meet at a
// clear angle and neither leg crosses near the start; the upper leg then rises on a bridge (height.ts), the lower stays
// at ground level, and the walls of the upper leg close in to a parapet over the deck.
import type { CentreLine } from './centre';

export interface Crossing {
  /** Distances of the crossing point on the upper and lower legs, and where it is. */
  upper: number;
  lower: number;
  x: number;
  z: number;
  /** Angle between the legs, radians (0..pi/2). */
  angle: number;
  /** Half the length of each leg that lies over or under the other (walls included), metres. */
  span: number;
  /** Height of the upper road above the lower over the span, metres. */
  clearance: number;
  /** Length of each ramp up to the deck and down again, metres. */
  ramp: number;
}

const wrap = (v: number, lap: number) => ((v % lap) + lap) % lap;

/** Every place two segments far apart along the loop cross, clustered: null unless there is exactly one, steep enough. */
export function findCrossing(c: CentreLine, widestWall: number, scale: number): Crossing | null {
  const { count: n, x, z, step, lap } = c;
  const ignore = Math.round(80 / step);
  const cell = 20, grid = new Map<number, number[]>();
  const key = (a: number, b: number) => (a + 4096) * 8192 + (b + 4096);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (const [px, pz] of [[x[i], z[i]], [x[j], z[j]]]) {
      const k = key(Math.floor(px / cell), Math.floor(pz / cell));
      const list = grid.get(k);
      if (!list) grid.set(k, [i]); else if (list[list.length - 1] !== i) list.push(i);
    }
  }
  const hits: { i: number; j: number; ti: number; tj: number }[] = [];
  for (const list of grid.values()) {
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const i = Math.min(list[a], list[b]), j = Math.max(list[a], list[b]);
      if (Math.min(j - i, n - (j - i)) < ignore) continue;
      const i2 = (i + 1) % n, j2 = (j + 1) % n;
      const ax = x[i2] - x[i], az = z[i2] - z[i], bx = x[j2] - x[j], bz = z[j2] - z[j];
      const den = ax * bz - az * bx;
      if (Math.abs(den) < 1e-9) continue;
      const qx = x[j] - x[i], qz = z[j] - z[i];
      const ti = (qx * bz - qz * bx) / den, tj = (qx * az - qz * ax) / den;
      if (ti < 0 || ti > 1 || tj < 0 || tj > 1) continue;
      if (!hits.some(h => h.i === i && h.j === j)) hits.push({ i, j, ti, tj });
    }
  }
  if (!hits.length) return null;
  // One crossing only (hits within 60 m on both legs are the same one).
  const first = hits[0];
  if (hits.some(h => Math.abs(h.i - first.i) * step > 60 || Math.abs(h.j - first.j) * step > 60)) return null;
  const { i, j, ti, tj } = first;
  const di = wrap((i + ti) * step, lap), dj = wrap((j + tj) * step, lap);
  const i2 = (i + 1) % n, j2 = (j + 1) % n;
  const ax = x[i2] - x[i], az = z[i2] - z[i], bx = x[j2] - x[j], bz = z[j2] - z[j];
  const cos = Math.abs(ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz));
  const angle = Math.acos(Math.min(1, cos));
  if (angle < (40 * Math.PI) / 180) return null;
  // The upper leg is the one further from the start line (its ramps must stay out of the flat start zone).
  const fromStart = (d: number) => Math.min(d, lap - d);
  const [upper, lower] = fromStart(di) >= fromStart(dj) ? [di, dj] : [dj, di];
  const span = (widestWall + 2) / Math.sin(angle) + 8;
  const clearance = 6.5 + 1.5 * (scale - 1);
  // Wild laps only (the only ones that cross): a 10 % ramp at its steepest, short enough to leave room for jumps.
  const ramp = Math.ceil((1.5 * clearance) / 0.1);
  return { upper, lower, x: x[i] + ax * ti, z: z[i] + az * ti, angle, span, clearance, ramp };
}

/** True when samples i and j are the two legs at the crossing (their walls may overlap there: one is a bridge). */
export function inCrossing(cross: Crossing | null, c: CentreLine, i: number, j: number): boolean {
  if (!cross) return false;
  const near = (k: number, d: number) => { const a = Math.abs(k * c.step - d); return Math.min(a, c.lap - a) <= cross.span + 12; };
  return (near(i, cross.upper) && near(j, cross.lower)) || (near(i, cross.lower) && near(j, cross.upper));
}
