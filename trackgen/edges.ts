// Road width, kerbs and barrier lines from the centre line's curvature, and the check that the walls of one part of
// the loop stay clear of every other part (flat tracks never cross themselves).
import type { KerbSpan } from '../src/seams/track';
import type { CentreLine } from './centre';
import type { ClassShape } from './classes';

export interface Edges {
  halfWidth: Float64Array;
  wallLeft: Float64Array;
  wallRight: Float64Array;
  kerbs: KerbSpan[];
  kerbLeft: Float64Array;
  kerbRight: Float64Array;
  rightX: Float64Array;
  rightZ: Float64Array;
}

/** Least verge between the outer edge of a kerb (or the road edge) and a barrier, metres at kart scale: more than a
 *  kart's width, so a car on the line never scrapes (core measured scrapes with 1 m, Nov 22). */
export const MIN_VERGE = 2.6;

/** Barrier thickness the drawn walls use; clearances include it. */
export const BARRIER = 0.8;

export function rightVectors(x: Float64Array, z: Float64Array): { rightX: Float64Array; rightZ: Float64Array } {
  const n = x.length, rightX = new Float64Array(n), rightZ = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n, b = (i + 1) % n;
    const tx = x[b] - x[a], tz = z[b] - z[a], l = Math.hypot(tx, tz) || 1;
    rightX[i] = -tz / l;
    rightZ[i] = tx / l;
  }
  return { rightX, rightZ };
}

const wrap = (i: number, n: number) => ((i % n) + n) % n;

function smooth(values: Float64Array, radius: number, mode: 'max' | 'mean'): Float64Array {
  const n = values.length, out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let acc = mode === 'max' ? -Infinity : 0;
    for (let j = -radius; j <= radius; j++) {
      const v = values[wrap(i + j, n)];
      acc = mode === 'max' ? Math.max(acc, v) : acc + v;
    }
    out[i] = mode === 'max' ? acc : acc / (2 * radius + 1);
  }
  return out;
}

export function buildEdges(centre: CentreLine, shape: ClassShape): Edges {
  const { count: n, step, curvature: K } = centre;
  const s = shape.scale, rs = shape.radius;
  const hw = shape.width / 2;
  const halfWidth = new Float64Array(n).fill(hw);
  const { rightX, rightZ } = rightVectors(centre.x, centre.z);
  const metres = (m: number) => Math.max(1, Math.round(m / step));

  // Kerbs: on the inside wherever the road bends tighter than 60 m (kart scale), and on the outside of the exit of
  // corners tighter than 32 m. Runs are padded, merged and kept when longer than 8 m.
  const inside = new Int8Array(n), outside = new Int8Array(n);
  const exitShift = metres(9 * s);
  for (let i = 0; i < n; i++) {
    const k = K[i];
    if (Math.abs(k) >= 1 / (60 * rs)) inside[i] = Math.sign(k);
    if (Math.abs(k) >= 1 / (32 * rs)) outside[wrap(i + exitShift, n)] = -Math.sign(k);
  }
  const kerbLeft = new Float64Array(n), kerbRight = new Float64Array(n);
  const pad = metres(4 * s);
  const mark = (flags: Int8Array, width: number) => {
    for (let i = 0; i < n; i++) {
      if (!flags[i]) continue;
      for (let j = -pad; j <= pad; j++) {
        const at = wrap(i + j, n);
        if (flags[i] > 0) kerbRight[at] = Math.max(kerbRight[at], width);
        else kerbLeft[at] = Math.max(kerbLeft[at], width);
      }
    }
  };
  mark(inside, 1.1 * s);
  mark(outside, 1.4 * s);
  // Keep the grid and the start line clean.
  const gridBack = metres(45 * s), gridFront = metres(25 * s);
  for (let j = -gridBack; j <= gridFront; j++) { kerbLeft[wrap(j, n)] = 0; kerbRight[wrap(j, n)] = 0; }
  const kerbs: KerbSpan[] = [];
  for (const side of [-1, 1] as const) {
    const w = side < 0 ? kerbLeft : kerbRight;
    // Start the scan where there is no kerb so a run never wraps.
    let start = 0;
    while (start < n && w[start] > 0) start++;
    if (start === n) continue;
    for (let k = 0; k < n; k++) {
      const i = wrap(start + k, n);
      if (w[i] > 0 && w[wrap(i - 1, n)] === 0) {
        let len = 0, width = 0;
        while (len < n && w[wrap(i + len, n)] > 0) { width = Math.max(width, w[wrap(i + len, n)]); len++; }
        if (len * step >= 8) kerbs.push({ side, from: round2(i * step), to: round2(((i + len) % n) * step), width: round2(width) });
        else for (let j = 0; j < len; j++) w[wrap(i + j, n)] = 0;
      }
    }
  }

  // Walls: a run-off on each side that grows on the outside of tight corners (more after the apex), limited on the
  // inside so the inner wall never folds over itself (it stays well inside the corner's radius).
  const reach = new Float64Array(n);
  for (let i = 0; i < n; i++) reach[i] = Math.min(1, Math.abs(K[i]) * 24 * rs);
  const grow = smooth(smooth(reach, metres(10 * s), 'max'), metres(6 * s), 'mean');
  const tight = smooth(new Float64Array(Array.from(K, Math.abs)), metres(12 * rs), 'max');
  const wallLeft = new Float64Array(n), wallRight = new Float64Array(n);
  const later = metres(8 * s);
  for (let i = 0; i < n; i++) {
    const k = K[wrap(i - later, n)] || K[i];
    const outerSide = -Math.sign(k); // the outside of a right-hander is the left (-1)
    const extra = grow[wrap(i - later, n)] * 8 * s;
    const base = 2.6 * s;
    let left = hw + kerbLeft[i] + base + (outerSide < 0 ? extra : 0);
    let right = hw + kerbRight[i] + base + (outerSide > 0 ? extra : 0);
    // Inner limit: 0.8 of the tightest radius nearby, never less than the road, the kerb and MIN_VERGE.
    const limit = tight[i] > 1e-6 ? 0.8 / tight[i] : Infinity;
    if (K[i] > 0) right = Math.max(hw + kerbRight[i] + MIN_VERGE * s, Math.min(right, limit));
    if (K[i] < 0) left = Math.max(hw + kerbLeft[i] + MIN_VERGE * s, Math.min(left, limit));
    wallLeft[i] = left;
    wallRight[i] = right;
  }
  const wl = smooth(wallLeft, metres(5 * s), 'mean'), wr = smooth(wallRight, metres(5 * s), 'mean');
  for (let i = 0; i < n; i++) {
    wallLeft[i] = round2(Math.max(wl[i], hw + kerbLeft[i] + MIN_VERGE * s));
    wallRight[i] = round2(Math.max(wr[i], hw + kerbRight[i] + MIN_VERGE * s));
  }
  return { halfWidth, wallLeft, wallRight, kerbs, kerbLeft, kerbRight, rightX, rightZ };
}

/**
 * True when no wall of one part of the loop comes within a car's length of another part's wall, and no inner wall
 * is wider than the corner's radius. Points closer than `ignore` metres along the loop are the same bend.
 */
export function clearOfItself(centre: CentreLine, edges: Edges, radiusScale: number, exempt?: (i: number, j: number) => boolean): { ok: boolean; worst: number } {
  const { count: n, step, x, z, curvature: K } = centre;
  const ignore = Math.round((46 * radiusScale) / step);
  const cell = 16;
  const grid = new Map<number, number[]>();
  const key = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
  for (let i = 0; i < n; i++) {
    const k = key(Math.floor(x[i] / cell), Math.floor(z[i] / cell));
    let list = grid.get(k);
    if (!list) grid.set(k, (list = []));
    list.push(i);
  }
  let worst = Infinity;
  const reach = Math.max(...edges.wallLeft, ...edges.wallRight) * 2 + 2 * BARRIER + 2;
  const span = Math.ceil(reach / cell);
  for (let i = 0; i < n; i++) {
    // The inner wall must stay inside the radius (else its line loops back on itself).
    const inner = K[i] > 0 ? edges.wallRight[i] : edges.wallLeft[i];
    if (Math.abs(K[i]) > 1e-6 && inner * Math.abs(K[i]) > 0.86) return { ok: false, worst: 0 };
    const cx = Math.floor(x[i] / cell), cz = Math.floor(z[i] / cell);
    for (let a = -span; a <= span; a++) for (let b = -span; b <= span; b++) {
      const list = grid.get(key(cx + a, cz + b));
      if (!list) continue;
      for (const j of list) {
        if (j <= i) continue;
        const along = Math.min(j - i, n - (j - i));
        if (along < ignore || exempt?.(i, j)) continue;
        const vx = x[j] - x[i], vz = z[j] - z[i], d = Math.hypot(vx, vz);
        const sideI = vx * edges.rightX[i] + vz * edges.rightZ[i] > 0 ? edges.wallRight[i] : edges.wallLeft[i];
        const sideJ = -vx * edges.rightX[j] - vz * edges.rightZ[j] > 0 ? edges.wallRight[j] : edges.wallLeft[j];
        const need = sideI + sideJ + 2 * BARRIER + 2;
        worst = Math.min(worst, d - need);
        if (d < need) return { ok: false, worst: d - need };
      }
    }
  }
  return { ok: true, worst };
}

export const round2 = (v: number) => Math.round(v * 100) / 100;
