// From a plan to a closed centre line. The curvature along the track is piecewise linear: every arc is entered and
// left on a spiral (curvature ramping from zero), so a car's steering never jumps. Headings depend only on the
// corners, so the end point is linear in the straights' lengths: the loop is closed by choosing those lengths
// (least change from the drawn ones, each above its minimum), then sampled every `step` metres from the start line.
import type { CornerKind } from '../src/seams/track';
import { pieceTurn, SIMPLE, type Plan } from './plan';

/** A stretch of linearly varying curvature (1/m, + turns right). */
interface Stretch {
  length: number;
  k0: number;
  k1: number;
  /** Which piece it belongs to (-1 for a straight), and which straight. */
  piece: number;
  straight: number;
}

export interface CentreLine {
  count: number;
  step: number;
  lap: number;
  x: Float64Array;
  z: Float64Array;
  /** Heading (radians, atan2(dz, dx)) and curvature at each sample. */
  heading: Float64Array;
  curvature: Float64Array;
  /** Distance (from the start line) where each piece starts and ends, and the straights' final lengths. */
  pieces: { from: number; to: number; apex: number; angle: number; radius: number; dir: 1 | -1; kind: CornerKind; arcs: number }[];
  straights: number[];
  /** Where the start straight ends (distance of the first braking point's piece). */
  startStraightEnd: number;
}

/** Arcs of a piece as stretches. The spiral on each side is up to 40% of the arc and at most 22 m (kart scale). */
/** Fast corners (kinks, sweepers, esses) grow with the class's lengths; the corners a car brakes or drifts for
 *  (bends, hairpins, chicanes, doubles, carousels) with its radius scale. */
export function radiusFactor(kind: CornerKind, scale: number, radiusScale: number): number {
  return kind === 'kink' || kind === 'sweeper' || kind === 'esses' ? scale : radiusScale;
}

function pieceStretches(plan: Plan, index: number, scale: number, radiusScale: number): Stretch[] {
  const out: Stretch[] = [];
  const factor = radiusFactor(plan.pieces[index].kind, scale, radiusScale);
  for (const part of plan.pieces[index].parts) {
    if ('gap' in part) {
      if (part.gap > 0) out.push({ length: part.gap * scale, k0: 0, k1: 0, piece: index, straight: -1 });
      continue;
    }
    const radius = part.radius * factor;
    const k = Math.sign(part.arc) / radius;
    const arcLength = Math.abs(part.arc) * radius;
    const spiral = Math.min(arcLength * 0.4, 22 * factor, arcLength);
    // Turn = k * (constant + spiral): the two half spirals together turn as much as one spiral at full curvature.
    const constant = Math.max(0, arcLength - spiral);
    out.push({ length: spiral, k0: 0, k1: k, piece: index, straight: -1 });
    if (constant > 0) out.push({ length: constant, k0: k, k1: k, piece: index, straight: -1 });
    out.push({ length: spiral, k0: k, k1: 0, piece: index, straight: -1 });
  }
  return out;
}

const H = 0.25;

/** Walks stretches from heading `h0`, returning the displacement and the end heading. */
function walk(stretches: readonly Stretch[], h0: number): { dx: number; dz: number; heading: number } {
  let x = 0, z = 0, h = h0;
  for (const s of stretches) {
    const n = Math.max(1, Math.ceil(s.length / H)), d = s.length / n;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) * d;
      const mid = h + s.k0 * u + ((s.k1 - s.k0) * u * u) / (2 * s.length);
      x += d * Math.cos(mid);
      z += d * Math.sin(mid);
    }
    h += (s.k0 + s.k1) * 0.5 * s.length;
  }
  return { dx: x, dz: z, heading: h };
}

/**
 * Lengths of the straights that close the loop: minimise sum((L - N)^2 / N) with sum(L * u) = -D and L >= minimum.
 * Returns null if the straights cannot close it (they point too much one way) or one would grow beyond `longest`.
 */
function closeStraights(nominal: number[], minimum: number[], dirs: [number, number][], dx: number, dz: number, longest: number): number[] | null {
  const n = nominal.length;
  const fixed = new Array<boolean>(n).fill(false);
  let lengths = nominal.slice();
  for (let iteration = 0; iteration <= n; iteration++) {
    // Free straights: L = N + N * (lambda . u). Constraint: sum over free (N + N lambda.u) u + sum over fixed M u = -D.
    let a = 0, b = 0, c = 0, rx = -dx, rz = -dz;
    for (let i = 0; i < n; i++) {
      const [ux, uz] = dirs[i];
      if (fixed[i]) {
        rx -= minimum[i] * ux;
        rz -= minimum[i] * uz;
        continue;
      }
      const w = nominal[i];
      a += w * ux * ux;
      b += w * ux * uz;
      c += w * uz * uz;
      rx -= nominal[i] * ux;
      rz -= nominal[i] * uz;
    }
    const det = a * c - b * b;
    if (Math.abs(det) < 1e-6) return null;
    const lx = (c * rx - b * rz) / det, lz = (a * rz - b * rx) / det;
    lengths = nominal.map((N, i) => (fixed[i] ? minimum[i] : N + N * (lx * dirs[i][0] + lz * dirs[i][1])));
    let changed = false;
    for (let i = 0; i < n; i++) if (!fixed[i] && lengths[i] < minimum[i] - 1e-6) { fixed[i] = true; changed = true; }
    if (!changed) break;
  }
  for (let i = 0; i < n; i++) if (lengths[i] < minimum[i] - 1e-3 || lengths[i] > longest) return null;
  return lengths;
}

/** Turns a plan into a closed, sampled centre line, or null if it does not close well. */
/** `openRun`: metres from the start line to where the first corner begins (the line moves along the start straight
 *  so the first corner comes within a few seconds of the green light); omitted, the line sits 48 m into the straight. */
export function buildCentre(plan: Plan, scale: number, radiusScale: number, targetLap: number, targetStep = 2.5, openRun?: number): CentreLine | null {
  const pieces = plan.pieces.map((_, i) => pieceStretches(plan, i, scale, radiusScale));
  // Heading before each straight: straight 0 starts at heading 0; straight i (i >= 1) follows piece i - 1... the
  // order is S0 P0 S1 P1 ... S(n-1) P(n-1), then back to S0.
  const n = pieces.length;
  const dirs: [number, number][] = [];
  let heading = 0, dx = 0, dz = 0;
  for (let i = 0; i < n; i++) {
    dirs.push([Math.cos(heading), Math.sin(heading)]);
    const w = walk(pieces[i], heading);
    dx += w.dx;
    dz += w.dz;
    heading = w.heading;
  }
  const minimum = plan.minimum.map(s => s * scale);
  // Stretch or shrink the drawn straights together so the lap comes out near the length asked for.
  const arcsLength = pieces.reduce((sum, list) => sum + list.reduce((s, st) => s + st.length, 0), 0);
  const drawn = plan.straights.reduce((s, v) => s + v, 0) * scale;
  const factor = Math.max(0.4, (targetLap - arcsLength) / drawn);
  const nominal = plan.straights.map((s, i) => Math.max(minimum[i] * 1.05, s * scale * factor));
  const lengths = closeStraights(nominal, minimum, dirs, dx, dz, 360 * scale);
  if (!lengths) return null;

  // The whole loop as stretches, then walked finely so it can be resampled by distance.
  const all: Stretch[] = [];
  for (let i = 0; i < n; i++) {
    all.push({ length: lengths[i], k0: 0, k1: 0, piece: -1, straight: i });
    all.push(...pieces[i]);
  }
  const lap = all.reduce((s, st) => s + st.length, 0);
  // The grid (eight cars, 30 m at kart scale) and a little run-in stand before the line on the same straight.
  const startLine = openRun !== undefined ? lengths[0] - openRun : Math.min(48 * scale, lengths[0] - 70 * scale);
  if (startLine < 40 * scale) return null;
  const count = Math.round(lap / targetStep);
  const step = lap / count;

  // Fine walk: position, heading and curvature at every H metres (and exactly at each stretch's ends).
  const fineS: number[] = [], fineX: number[] = [], fineZ: number[] = [], fineH: number[] = [], fineK: number[] = [];
  let s0 = 0, x = 0, z = 0, h = 0;
  const spans: { piece: number; from: number; to: number }[] = [];
  for (const st of all) {
    const m = Math.max(1, Math.ceil(st.length / H)), d = st.length / m;
    if (st.piece >= 0) {
      const last = spans[spans.length - 1];
      if (last && last.piece === st.piece) last.to = s0 + st.length;
      else spans.push({ piece: st.piece, from: s0, to: s0 + st.length });
    }
    for (let i = 0; i < m; i++) {
      const u0 = i * d, u1 = u0 + d, um = u0 + d / 2;
      const turnAt = (u: number) => st.k0 * u + ((st.k1 - st.k0) * u * u) / (2 * Math.max(st.length, 1e-9));
      fineS.push(s0 + u0);
      fineX.push(x);
      fineZ.push(z);
      fineH.push(h + turnAt(u0));
      fineK.push(st.k0 + ((st.k1 - st.k0) * u0) / Math.max(st.length, 1e-9));
      const mid = h + turnAt(um);
      x += d * Math.cos(mid);
      z += d * Math.sin(mid);
      if (i === m - 1) h += turnAt(u1);
    }
    s0 += st.length;
  }
  // Closure residue (rounding of the fine walk): spread it linearly so the loop meets itself exactly.
  const ex = x, ez = z;
  if (Math.hypot(ex, ez) > 0.5) return null;
  for (let i = 0; i < fineS.length; i++) {
    const f = fineS[i] / lap;
    fineX[i] -= ex * f;
    fineZ[i] -= ez * f;
  }

  const X = new Float64Array(count), Z = new Float64Array(count), HD = new Float64Array(count), K = new Float64Array(count);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const s = (startLine + i * step) % lap;
    if (i === 0 || s < fineS[j]) j = 0;
    while (j + 1 < fineS.length && fineS[j + 1] <= s) j++;
    const next = j + 1 < fineS.length ? j + 1 : 0;
    const sNext = next === 0 ? lap : fineS[next];
    const f = (s - fineS[j]) / Math.max(sNext - fineS[j], 1e-9);
    X[i] = fineX[j] + (fineX[next] - fineX[j]) * f;
    Z[i] = fineZ[j] + (fineZ[next] - fineZ[j]) * f;
    HD[i] = fineH[j] + (fineH[next] + (next === 0 ? (plan.figureEight ? 0 : 2 * Math.PI * plan.turn) : 0) - fineH[j]) * f;
    K[i] = fineK[j] + (fineK[next] - fineK[j]) * f;
  }

  const rebase = (s: number) => ((s - startLine) % lap + lap) % lap;
  const corners = spans.map(span => {
    const p = plan.pieces[span.piece];
    const arcList = p.parts.filter((q): q is { arc: number; radius: number } => 'arc' in q);
    const angle = arcList.reduce((sum, a) => sum + Math.abs(a.arc), 0) * 180 / Math.PI;
    const factor = radiusFactor(p.kind, scale, radiusScale);
    const radius = Math.min(...arcList.map(a => a.radius)) * factor;
    // Apex: the middle of the tightest arc's stretch run.
    let apex = (span.from + span.to) / 2, tight = 0;
    for (let i = 0; i < fineS.length; i += 4) {
      if (fineS[i] < span.from || fineS[i] > span.to) continue;
      if (Math.abs(fineK[i]) > tight + 1e-6) { tight = Math.abs(fineK[i]); apex = fineS[i]; }
    }
    // The middle of the run at the tightest curvature, not its first sample.
    let end = apex;
    for (let i = 0; i < fineS.length; i++) if (fineS[i] > apex && fineS[i] <= span.to && Math.abs(fineK[i]) >= tight - 1e-6) end = fineS[i];
    apex = (apex + end) / 2;
    const net = pieceTurn(p);
    return {
      from: rebase(span.from), to: rebase(span.to), apex: rebase(apex), angle, radius,
      dir: (Math.sign(arcList[0].arc) || 1) as 1 | -1,
      kind: nameKind(p.kind, angle, radius / factor, net), arcs: arcList.length,
    };
  });
  return {
    count, step, lap, x: X, z: Z, heading: HD, curvature: K, pieces: corners, straights: lengths,
    startStraightEnd: rebase(lengths[0]),
  };
}

/** Names a corner from what it became (simple corners were bent to close the loop). */
function nameKind(planned: CornerKind, angle: number, radius: number, _net: number): CornerKind {
  if (planned === 'chicane' || planned === 'esses' || planned === 'double') return planned;
  if (angle < 35) return 'kink';
  if (angle >= 200 || (planned === 'carousel' && angle >= 175)) return 'carousel';
  if (angle >= 140 && radius < SIMPLE.bend.radius[1]) return 'hairpin';
  if (radius >= 34) return 'sweeper';
  return 'bend';
}
