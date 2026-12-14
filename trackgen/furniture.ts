// What sits on the road: the grid, the checkpoints, boost pads on corner exits (on the racing line, so the good line
// pays) and rows of item boxes across the straights.
import type { TrackLength } from '../src/seams/ids';
import { MAX_GRID } from '../src/seams/ids';
import type { BoostPad, GridSlot, ItemBox, Ramp } from '../src/seams/track';
import type { CentreLine } from './centre';
import type { Edges } from './edges';
import { round2 } from './edges';
import type { Line } from './line';
import type { Rng } from './rng';

const wrap = (v: number, lap: number) => ((v % lap) + lap) % lap;

function sampleAt(centre: CentreLine, d: number): { i: number; f: number } {
  const t = wrap(d, centre.lap) / centre.step;
  const i = Math.floor(t) % centre.count;
  return { i, f: t - Math.floor(t) };
}

export function gridSlots(centre: CentreLine, edges: Edges, scale: number, firstTurn: 1 | -1): GridSlot[] {
  const slots: GridSlot[] = [];
  const hw = edges.halfWidth[0];
  for (let k = 0; k < MAX_GRID; k++) {
    // Staggered two abreast, 6.4 m (kart scale) between cars on the same side: the back of the grid launches close to
    // the first corner.
    const distance = wrap(-(5 + k * 3.2) * scale, centre.lap);
    // Pole sits on the inside of the first corner.
    const side = (k % 2 === 0 ? 1 : -1) * firstTurn;
    const offset = side * hw * 0.42;
    const { i, f } = sampleAt(centre, distance);
    const j = (i + 1) % centre.count;
    const cx = centre.x[i] + (centre.x[j] - centre.x[i]) * f, cz = centre.z[i] + (centre.z[j] - centre.z[i]) * f;
    const rx = edges.rightX[i], rz = edges.rightZ[i];
    // forward = (-rz... ) from right = (-fz, fx): fx = rz, fz = -rx; yaw from forward = (-sin yaw, -cos yaw).
    const fx = rz, fz = -rx;
    slots.push({ distance: round2(distance), offset: round2(offset), x: round2(cx + rx * offset), z: round2(cz + rz * offset), y: 0, yaw: Math.round(Math.atan2(-fx, -fz) * 1000) / 1000 });
  }
  return slots;
}

export function checkpoints(lap: number, scale: number): number[] {
  const k = Math.max(4, Math.min(10, Math.round(lap / (150 * scale))));
  return Array.from({ length: k }, (_, j) => round2((lap * j) / k));
}

const PADS: Readonly<Record<TrackLength, number>> = { short: 3, medium: 4, long: 5 };
const ROWS: Readonly<Record<TrackLength, number>> = { short: 2, medium: 3, long: 4 };

/** Least distance from a corner's exit to an item box row, metres at kart scale (the lap's main rows). */
export const BOX_AFTER_CORNER = 45;
/** Least straight road before any box row, metres at kart scale (validated; rows that close a long gap may stand on
 *  the short straights of a technical lap). */
export const BOX_STRAIGHT_BEFORE = 12;

export function padsAndBoxes(centre: CentreLine, edges: Edges, line: Line, length: TrackLength, scale: number, r: Rng): { pads: BoostPad[]; boxes: ItemBox[] } {
  const { lap, pieces } = centre;
  const ahead = (from: number, to: number) => wrap(to - from, lap);
  const nextCorner = (d: number) => Math.min(...pieces.map(p => ahead(d, p.from)));
  // Nothing between the grid and the first corner's exit: the field launches straight into it.
  const firstExit = pieces.slice().filter(p => p.from > 0 && p.from < lap / 2).sort((a, b) => a.from - b.from)[0]?.to ?? 30 * scale;
  const inGrid = (d: number) => d > lap - 50 * scale || d < firstExit + 10 * scale;
  const lineAt = (d: number) => {
    const { i, f } = sampleAt(centre, d);
    return line.offset[i] + (line.offset[(i + 1) % centre.count] - line.offset[i]) * f;
  };
  const padLength = 8 * scale, padWidth = 3.6 * scale;
  const hw = edges.halfWidth[0];
  // Pads: corner exits with room after them, best first (the longest run to the next corner).
  const candidates = pieces
    .map(p => { const d = wrap(p.to + 4 * scale, lap); return { d, room: nextCorner(d) }; })
    .filter(c => c.room > 45 * scale && !inGrid(c.d))
    .sort((a, b) => b.room - a.room);
  const pads: BoostPad[] = [];
  for (const c of candidates) {
    if (pads.length >= PADS[length]) break;
    if (pads.some(p => Math.min(ahead(p.distance, c.d), ahead(c.d, p.distance)) < 110 * scale)) continue;
    const want = lineAt(c.d + padLength / 2);
    const limit = hw - padWidth / 2 - 0.4;
    pads.push({ distance: round2(c.d), offset: round2(Math.max(-limit, Math.min(limit, want))), length: round2(padLength), width: round2(padWidth) });
  }
  pads.sort((a, b) => a.distance - b.distance);
  // Item box rows: across straights at least 90 m long, well clear of the last corner's exit (seen from far, never
  // filling the view while a car still turns), and away from pads.
  const straights: { d: number; room: number }[] = [];
  for (const p of pieces) {
    const room = nextCorner(wrap(p.to + 0.01, lap));
    if (room > 90 * scale) straights.push({ d: wrap(p.to + Math.max(BOX_AFTER_CORNER * scale, room * (0.35 + r() * 0.15)), lap), room });
  }
  straights.sort((a, b) => b.room - a.room);
  const boxes: ItemBox[] = [];
  let row = 0;
  for (const s of straights) {
    if (row >= ROWS[length]) break;
    if (inGrid(s.d)) continue;
    if (pads.some(p => Math.min(ahead(p.distance, s.d), ahead(s.d, p.distance)) < 25 * scale)) continue;
    if (boxes.some(b => Math.min(ahead(b.distance, s.d), ahead(s.d, b.distance)) < 90 * scale)) continue;
    for (const f of [-0.66, -0.22, 0.22, 0.66]) boxes.push({ distance: round2(s.d), offset: round2(f * hw), row });
    row++;
  }
  boxes.sort((a, b) => a.distance - b.distance || a.offset - b.offset);
  // Rows renumbered in race order.
  let current = -1, last = -1;
  for (const b of boxes) { if (b.distance !== last) { current++; last = b.distance; } b.row = current; }
  return { pads, boxes };
}

/** The longest a driver goes from one item box row to the next, seconds on the class's racing line (validated). */
export const BOX_GAP_SECONDS = 12;
/** A box row stands where the road was straight (curvature under this, times the class radius) since the exit. */
export const BOX_STRAIGHT = 1 / 63;

/** Seconds along the racing line from each sample to the next lap's start: `at(d)` is the time at distance d. */
export function lineClock(speed: ArrayLike<number>, step: number, lap: number) {
  const n = speed.length, t = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) t[i + 1] = t[i] + step / Math.max(1, speed[i]);
  const at = (d: number) => { const u = wrap(d, lap) / step, i = Math.floor(u) % n; return t[i] + (t[i + 1] - t[i]) * (u - Math.floor(u)); };
  /** Seconds driving forward from distance a to distance b. */
  const between = (a: number, b: number) => wrap(at(b) - at(a), t[n]);
  return { lapTime: t[n], at, between };
}

/** The longest stretch between consecutive item box rows (round the lap), seconds on the racing line. */
export function longestBoxGap(rows: readonly number[], clock: ReturnType<typeof lineClock>): number {
  const d = [...new Set(rows)].sort((a, b) => a - b);
  if (!d.length) return clock.lapTime;
  let worst = 0;
  for (let k = 0; k < d.length; k++) worst = Math.max(worst, d.length === 1 ? clock.lapTime : clock.between(d[k], d[(k + 1) % d.length]));
  return worst;
}

/**
 * More box rows where the existing ones leave a long run without items: until no gap between rows is longer than
 * BOX_GAP_SECONDS on the racing line. A new row stands on a straight past a corner's exit (straight from
 * BOX_AFTER_CORNER before it), off the grid and the first corner, clear of pads and of jumps' run-ups and landings.
 * Returns false if a gap cannot be closed (the draw goes).
 */
export function fillBoxGaps(centre: CentreLine, speed: ArrayLike<number>, boxes: ItemBox[], pads: readonly BoostPad[], ramps: readonly Ramp[],
  hw: number, scale: number, radius: number, landing: number): boolean {
  const { lap, step, count: n, curvature: K, pieces } = centre;
  const clock = lineClock(speed, step, lap);
  const ahead = (from: number, to: number) => wrap(to - from, lap);
  const firstExit = pieces.slice().filter(p => p.from > 0 && p.from < lap / 2).sort((a, b) => a.from - b.from)[0]?.to ?? 30 * scale;
  // Judged on the curvature the game decodes from the stored (centimetre) centre line too, which validation reads.
  const xr = Array.from(centre.x, round2), zr = Array.from(centre.z, round2), bent = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n, b = (i + 1) % n;
    let ax = xr[i] - xr[a], az = zr[i] - zr[a], bx = xr[b] - xr[i], bz = zr[b] - zr[i];
    const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1;
    ax /= la; az /= la; bx /= lb; bz /= lb;
    bent[i] = Math.max(Math.abs(K[i]), Math.abs((2 * (ax * bz - az * bx)) / (la + lb)));
  }
  const limit = BOX_STRAIGHT / radius;
  const ok = (d: number) => {
    if (d > lap - 54 * scale || d < firstExit + 6 * scale) return false;
    const at = Math.round(d / step);
    for (let k = -Math.round((BOX_STRAIGHT_BEFORE + 2) * scale / step); k <= Math.round(6 * scale / step); k++) if (bent[((at + k) % n + n) % n] > limit) return false;
    if (pads.some(p => ahead(p.distance - 12 * scale, d) < p.length + 24 * scale)) return false;
    // Not on a jump's last 10 m (class scale) of run-up, its kicker or its landing.
    if (ramps.some(q => ahead(q.distance - 10 * scale, d) < q.length + landing + 17 * scale)) return false;
    return true;
  };
  const candidates: number[] = [];
  for (let i = 0; i < n; i++) if (ok(i * step)) candidates.push(round2(i * step));
  const rows = () => [...new Set(boxes.map(b => b.distance))].sort((a, b) => a - b);
  const target = BOX_GAP_SECONDS - 0.4;
  for (let guard = 0; guard < 40; guard++) {
    const d = rows();
    if (!d.length) {
      if (!candidates.length) return false;
      add(candidates[0]);
      continue;
    }
    let worst = -1, worstGap = 0;
    for (let k = 0; k < d.length; k++) {
      const gap = d.length === 1 ? clock.lapTime : clock.between(d[k], d[(k + 1) % d.length]);
      if (gap > worstGap) { worstGap = gap; worst = k; }
    }
    if (worstGap <= target) return true;
    const from = d[worst], to = d[(worst + 1) % d.length];
    const span = d.length === 1 ? lap : ahead(from, to);
    // The latest spot within reach of the row before, at least 60 m (class scale) from both rows.
    let pick = -1, pickTime = -1;
    for (const c of candidates) {
      const along = ahead(from, c);
      if (along < 60 * scale || along > span - 60 * scale) continue;
      const time = clock.between(from, c);
      if (time <= target && time > pickTime) { pick = c; pickTime = time; }
    }
    if (pick < 0) return false;
    add(pick);
  }
  return false;
  function add(d: number) {
    for (const f of [-0.66, -0.22, 0.22, 0.66]) boxes.push({ distance: d, offset: round2(f * hw), row: 0 });
    boxes.sort((a, b) => a.distance - b.distance || a.offset - b.offset);
    let current = -1, last = -1;
    for (const b of boxes) { if (b.distance !== last) { current++; last = b.distance; } b.row = current; }
  }
}
