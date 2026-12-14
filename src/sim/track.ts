// What the simulation asks of a track, and a stand-in built from a closed loop of control points until the tracks
// stream's `src/seams/track.ts` query is merged (then `fromTrackQuery` adapts it here and the stand-in goes).
import type { Surface } from '../seams/ids';
import type { Track, TrackFrame, TrackQuery } from '../seams/track';

/** Where a point is on the track. Offset is + to the right of the direction of travel. */
export interface Where {
  s: number;
  offset: number;
  /** Sample index, the hint for the next call. */
  index: number;
  y: number;
  /** Unit tangent (direction of travel) at s. */
  tx: number;
  tz: number;
  surface: Surface;
  halfWidth: number;
  /** Distance from the centre line to the barrier face on each side (positive). */
  wallLeft: number;
  wallRight: number;
  pitch: number;
  bank: number;
  /** Rise per metre along the direction of travel. */
  grade: number;
}

export interface PadSpot {
  s: number;
  length: number;
  offset: number;
  halfWidth: number;
}

export interface RaceTrack {
  length: number;
  /** `hint`: the car's last `index` (or -1 without one); `y`: the car's height, which picks the level at a crossing
   * when there is no hint. */
  locate(x: number, z: number, hint: number, out: Where, y?: number): Where;
  /** World point at distance s and side offset. The object may be reused by the next call: read it, do not keep it. */
  pointAt(s: number, offset: number): { x: number; y: number; z: number; tx: number; tz: number };
  /** Signed curvature (1/m, + = turning left) at s. */
  curvature(s: number): number;
  /** Racing line side offset at s (for CPU drivers). */
  line(s: number): number;
  /** Grid slots, 0 on pole: position and yaw. */
  grid: { x: number; z: number; yaw: number; y?: number }[];
  pads: PadSpot[];
  boxes: { s: number; offset: number }[];
  /** Jumps: where the lip is (s, metres along the lap) and, for a side kicker, the offsets it covers. */
  lips: { s: number; from: number; to: number }[];
  /** Centre line for drawing: samples of [x, y, z, halfWidth, wallLeft, wallRight]. */
  outline: number[][];
}

export const KERB = 0.9;

export function emptyWhere(): Where {
  return { s: 0, offset: 0, index: 0, y: 0, tx: 0, tz: -1, surface: 'road', halfWidth: 8, wallLeft: 10, wallRight: 10, pitch: 0, bank: 0, grade: 0 };
}

/** Yaw of a direction (see the race seam's conventions: yaw 0 faces -Z, forward = (-sin, -cos)). */
export function yawOf(dx: number, dz: number): number {
  return Math.atan2(-dx, -dz);
}

/** Columns of a closed centre line (one entry per sample, evenly spaced), as the stored track carries them. */
export interface LoopColumns {
  x: ArrayLike<number>;
  z: ArrayLike<number>;
  y?: ArrayLike<number>;
  halfWidth: ArrayLike<number>;
  /** Distance from the centre line to the barrier face on each side. */
  wallLeft: ArrayLike<number>;
  wallRight: ArrayLike<number>;
  /** Racing line offset per sample; computed from curvature when absent. */
  line?: ArrayLike<number>;
}

/** The parts of the tracks stream's `TrackData` (playdrop-track@1) the simulation reads. */
export interface StoredTrack {
  centre: { x: number[]; z: number[]; y: number[]; halfWidth: number[]; wallLeft: number[]; wallRight: number[] };
  grid: { x: number; z: number; yaw: number }[];
  pads: { distance: number; offset: number; length: number; width: number }[];
  boxes: { distance: number; offset: number }[];
  line: { offset: number[] };
}

/** A race track from the stored format. */
export function trackFromData(d: StoredTrack): RaceTrack {
  const t = loopTrack({ ...d.centre, line: d.line?.offset?.length === d.centre.x.length ? d.line.offset : undefined });
  if (d.grid?.length) t.grid = d.grid.map(g => ({ x: g.x, z: g.z, yaw: g.yaw }));
  t.pads = (d.pads ?? []).map(p => ({ s: p.distance, length: p.length, offset: p.offset, halfWidth: p.width / 2 }));
  t.boxes = (d.boxes ?? []).map(b => ({ s: b.distance, offset: b.offset }));
  return t;
}

/** A race track from evenly spaced closed centre-line columns. */
export function loopTrack(c: LoopColumns): RaceTrack {
  const n = c.x.length;
  const X = Float64Array.from(c.x), Z = Float64Array.from(c.z);
  const Y = c.y ? Float64Array.from(c.y) : new Float64Array(n);
  const HW = Float64Array.from(c.halfWidth), WL = Float64Array.from(c.wallLeft), WR = Float64Array.from(c.wallRight);
  const S = new Float64Array(n), TX = new Float64Array(n), TZ = new Float64Array(n), K = new Float64Array(n);
  let length = 0;
  for (let i = 0; i < n; i++) {
    S[i] = length;
    const j = (i + 1) % n;
    length += Math.hypot(X[j] - X[i], Z[j] - Z[i]);
  }
  const ds = length / n;
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n, b = (i + 1) % n;
    const dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1;
    TX[i] = dx / l;
    TZ[i] = dz / l;
  }
  const span = Math.max(1, Math.round(4 / ds));
  for (let i = 0; i < n; i++) {
    const a = (i + n - span) % n, b = (i + span) % n;
    // Heading change: + when turning left (yaw grows turning left).
    let d = yawOf(TX[b], TZ[b]) - yawOf(TX[a], TZ[a]);
    d = Math.atan2(Math.sin(d), Math.cos(d));
    K[i] = d / (2 * span * ds);
  }
  // Racing line when the track has none: lean to the inside of corners, smoothed so the apex sits inside.
  let lineAt: Float64Array;
  if (c.line) lineAt = Float64Array.from(c.line);
  else {
    const raw = Array.from(K, (k, i) => -Math.max(-1, Math.min(1, k * 45)) * (HW[i] - 2));
    lineAt = new Float64Array(n);
    const win = Math.round(22 / ds);
    for (let i = 0; i < n; i++) {
      let acc = 0;
      for (let k = -win; k <= win; k++) acc += raw[(i + k + n) % n] * (1 - Math.abs(k) / (win + 1));
      lineAt[i] = acc / (win + 1);
    }
  }
  const wrapS = (s: number) => ((s % length) + length) % length;
  const at = (s: number) => {
    const f = wrapS(s) / ds;
    const i = Math.floor(f) % n;
    return { i, j: (i + 1) % n, u: f - Math.floor(f) };
  };
  const track: RaceTrack = {
    length,
    locate(x, z, hint, out) {
      let best = -1, bestD = Infinity, bestU = 0;
      const scan = (from: number, to: number) => {
        for (let k = from; k <= to; k++) {
          const i = ((k % n) + n) % n, j = (i + 1) % n;
          const ex = X[j] - X[i], ez = Z[j] - Z[i];
          const l2 = ex * ex + ez * ez || 1;
          let u = ((x - X[i]) * ex + (z - Z[i]) * ez) / l2;
          u = u < 0 ? 0 : u > 1 ? 1 : u;
          const px = X[i] + ex * u - x, pz = Z[i] + ez * u - z;
          const d = px * px + pz * pz;
          if (d < bestD) {
            bestD = d;
            best = i;
            bestU = u;
          }
        }
      };
      const reach = Math.ceil(24 / ds);
      scan(hint - reach, hint + reach);
      const wl = Math.max(WL[best], WR[best]);
      if (bestD > (wl + 6) * (wl + 6)) scan(0, n - 1);
      const i = best, j = (i + 1) % n, u = bestU;
      const cx = X[i] + (X[j] - X[i]) * u, cz = Z[i] + (Z[j] - Z[i]) * u;
      let tx = TX[i] + (TX[j] - TX[i]) * u, tz = TZ[i] + (TZ[j] - TZ[i]) * u;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      const offset = (x - cx) * -tz + (z - cz) * tx;
      const hw = HW[i] + (HW[j] - HW[i]) * u;
      const o = Math.abs(offset);
      out.s = wrapS(S[i] + (S[j] - S[i] + (j === 0 ? length : 0)) * u);
      out.offset = offset;
      out.index = i;
      out.y = Y[i] + (Y[j] - Y[i]) * u;
      out.tx = tx;
      out.tz = tz;
      out.halfWidth = hw;
      out.wallLeft = WL[i] + (WL[j] - WL[i]) * u;
      out.wallRight = WR[i] + (WR[j] - WR[i]) * u;
      out.surface = o <= hw ? 'road' : o <= hw + KERB ? 'kerb' : 'rough';
      out.grade = (Y[j] - Y[i]) / Math.max(1e-3, Math.hypot(X[j] - X[i], Z[j] - Z[i]));
      out.pitch = Math.atan(out.grade);
      out.bank = 0;
      return out;
    },
    pointAt(s, offset) {
      const { i, j, u } = at(s);
      let tx = TX[i] + (TX[j] - TX[i]) * u, tz = TZ[i] + (TZ[j] - TZ[i]) * u;
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      return { x: X[i] + (X[j] - X[i]) * u - tz * offset, y: Y[i] + (Y[j] - Y[i]) * u, z: Z[i] + (Z[j] - Z[i]) * u + tx * offset, tx, tz };
    },
    curvature(s) {
      const { i, j, u } = at(s);
      return K[i] + (K[j] - K[i]) * u;
    },
    line(s) {
      const { i, j, u } = at(s);
      return lineAt[i] + (lineAt[j] - lineAt[i]) * u;
    },
    grid: [],
    pads: [],
    boxes: [],
    lips: [],
    outline: Array.from(X, (x, i) => [x, Y[i], Z[i], HW[i], WL[i], WR[i]]),
  };
  // Default grid: two columns behind the start line, 7 m apart in rows, staggered.
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2), side = slot % 2 === 0 ? -1 : 1;
    const q = track.pointAt(length - 8 - row * 7 - (side > 0 ? 3.5 : 0), side * Math.min(3.2, HW[0] * 0.4));
    track.grid.push({ x: q.x, z: q.z, yaw: yawOf(q.tx, q.tz) });
  }
  return track;
}

/** A closed loop through control points (Catmull-Rom), sampled every 2 m, with pads on the longest straights. */
export function standInTrack(points: { x: number; z: number }[], opts: { halfWidth: number; runoff: number; scale?: number } = { halfWidth: 8, runoff: 3 }): RaceTrack {
  const scale = opts.scale ?? 1;
  const p = points.map(q => ({ x: q.x * scale, z: q.z * scale }));
  const dense: { x: number; z: number }[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], d = p[(i + 2) % p.length];
    for (let j = 0; j < 40; j++) {
      const t = j / 40, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      dense.push({ x: f(a.x, b.x, c.x, d.x), z: f(a.z, b.z, c.z, d.z) });
    }
  }
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const total = cum[dense.length];
  const n = Math.round(total / 2);
  const ds = total / n;
  const x: number[] = [], z: number[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i * ds;
    while (cum[j + 1] < s) j++;
    const a = dense[j], b = dense[(j + 1) % dense.length];
    const u = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    x.push(a.x + (b.x - a.x) * u);
    z.push(a.z + (b.z - a.z) * u);
  }
  const hw = opts.halfWidth, wall = hw + KERB + opts.runoff;
  const track = loopTrack({ x, z, halfWidth: x.map(() => hw), wallLeft: x.map(() => wall), wallRight: x.map(() => wall) });
  // Pads on the two longest straights, item rows a third and two thirds of the way round.
  const straights: { s: number; len: number }[] = [];
  let runStart = -1;
  for (let i = 0; i < n * 2; i++) {
    if (Math.abs(track.curvature((i % n) * ds)) < 0.006) {
      if (runStart < 0) runStart = i;
    } else if (runStart >= 0) {
      if (i - runStart > 20 && runStart < n) straights.push({ s: (runStart % n) * ds, len: (i - runStart) * ds });
      runStart = -1;
    }
  }
  straights.sort((a, b) => b.len - a.len);
  for (const st of straights.slice(0, 2)) track.pads.push({ s: (st.s + st.len * 0.35) % total, length: 6, offset: 0, halfWidth: 2.2 });
  for (const f of [0.3, 0.65]) for (const o of [-4.5, -1.5, 1.5, 4.5]) track.boxes.push({ s: total * f, offset: o * (hw / 8) });
  return track;
}

/** Authored stand-in loops (from the 0.10 template's circuits, scaled up to race length). */
export const STAND_IN_LOOPS: Record<string, { points: { x: number; z: number }[]; scale: number }> = {
  foundry: {
    scale: 1.75,
    points: [
      { x: -110, z: -80 }, { x: -50, z: -80 }, { x: 0, z: -48 }, { x: 0, z: 0 }, { x: 0, z: 50 }, { x: -13, z: 80 },
      { x: 0, z: 110 }, { x: 0, z: 140 }, { x: -8, z: 163 }, { x: -26, z: 174 }, { x: -44, z: 163 }, { x: -52, z: 140 },
      { x: -52, z: 108 }, { x: -95, z: 78 }, { x: -152, z: 40 }, { x: -165, z: -25 }, { x: -160, z: -60 }, { x: -140, z: -80 },
    ],
  },
  riverside: {
    scale: 2,
    points: [
      { x: 0, z: 0 }, { x: 0, z: 50 }, { x: -25, z: 100 }, { x: -95, z: 115 }, { x: -150, z: 75 }, { x: -165, z: 0 },
      { x: -160, z: -55 }, { x: -140, z: -90 }, { x: -85, z: -90 }, { x: -20, z: -55 },
    ],
  },
};

/**
 * The race track over the tracks stream's query (`src/world`). Its wall distances run from the point to each barrier;
 * the simulation's run from the centre line, so they are converted here. Its curvature is + turning right; the
 * simulation's is + turning left.
 */
export function trackFromQuery(t: Track, q: TrackQuery): RaceTrack {
  const tp = q.locate(t.x[0], t.z[0]);
  const fr: TrackFrame = q.pointAt(0, 0);
  const lo = { offset: 0, speed: 0 };
  const pt = { x: 0, y: 0, z: 0, tx: 0, tz: -1 };
  const n = t.count;
  const race: RaceTrack = {
    length: t.lap,
    locate(x, z, hint, out, y) {
      q.locate(x, z, hint >= 0 && hint < n ? hint : undefined, tp, y);
      out.s = tp.distance;
      out.offset = tp.offset;
      out.index = tp.index;
      out.y = tp.height;
      out.tx = tp.forwardX;
      out.tz = tp.forwardZ;
      out.surface = tp.surface;
      out.halfWidth = tp.halfWidth;
      out.wallLeft = tp.wallLeft - tp.offset;
      out.wallRight = tp.wallRight + tp.offset;
      out.pitch = Math.atan(tp.grade);
      out.bank = tp.bank;
      out.grade = tp.grade;
      return out;
    },
    pointAt(s, offset) {
      q.pointAt(s, offset, fr);
      pt.x = fr.x;
      pt.y = fr.y;
      pt.z = fr.z;
      pt.tx = fr.forwardX;
      pt.tz = fr.forwardZ;
      return pt;
    },
    curvature(s) {
      const f = ((((s % t.lap) + t.lap) % t.lap) / t.lap) * n;
      const i = Math.floor(f) % n, j = (i + 1) % n, u = f - Math.floor(f);
      return -(t.curvature[i] + (t.curvature[j] - t.curvature[i]) * u);
    },
    line(s) {
      return q.lineAt(s, lo).offset;
    },
    grid: t.data.grid.map(g => ({ x: g.x, z: g.z, yaw: g.yaw, y: g.y })),
    pads: t.data.pads.map(p => ({ s: p.distance, length: p.length, offset: p.offset, halfWidth: p.width / 2 })),
    boxes: t.data.boxes.map(b => ({ s: b.distance, offset: b.offset })),
    lips: (t.data.ramps ?? []).map(r => ({ s: r.distance + r.length, from: r.kind === 'side' ? r.from ?? -99 : -99, to: r.kind === 'side' ? r.to ?? 99 : 99 })).sort((a, b) => a.s - b.s),
    outline: Array.from({ length: n }, (_, i) => [t.x[i], t.y[i], t.z[i], t.halfWidth[i], t.wallLeft[i], t.wallRight[i]]),
  };
  return race;
}
