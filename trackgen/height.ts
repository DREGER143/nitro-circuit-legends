// Height, banks and jumps along the centre line, by the elevation setting (owner, November 22: "I don't want them to
// be totally flat on the ground that's boring"), within limits agreed with core (notes/tracks/for-core.md):
// - gentle (regular's own): a real circuit: rises and dips, cambered corners, a crest or two, at most one jump;
// - rolling (scifi's own): long climbs and drops, banked sweepers, two to four jumps with a long run after the lip;
// - wild (kart's own): a modern kart racer: a climb to a high point and a plunge, steep banked turns, jumps on most
//   straights.
// Every setting has a minimum rise and fall per lap. The grid and the first 130 m after the line stay flat and
// straight; jumps only on straights with a clear landing; banks lower the inside of a corner and ease over 50 m.
import type { Elevation, Environment, TrackLayout } from '../src/seams/ids';
import type { BoostPad, ItemBox, Ramp } from '../src/seams/track';
import type { CentreLine } from './centre';
import type { Crossing } from './crossing';
import type { ClassShape } from './classes';
import { BOX_AFTER_CORNER } from './furniture';
import { round2 } from './edges';
import type { Rng } from './rng';

export type ElevationSetting = Exclude<Elevation, 'auto'>;
const DEG = Math.PI / 180;
/** Limits and amounts per elevation. Grade and bank are maxima; `crest` multiplies the class's crest radius (a
 *  tighter crest lifts a car off); `relief` multiplies the environment's hills; `rise` is the least rise and fall a
 *  lap must have (metres, kart scale); `jumps` the range of jumps a lap gets; `lip` and `landing` multiply the class's. */
export const ELEVATION: Readonly<Record<ElevationSetting, { grade: number; bank: number; crest: number; relief: number; rise: number; jumps: [number, number]; lip: number; landing: number; peak: boolean }>> = {
  gentle: { grade: 0.08, bank: 12 * DEG, crest: 1, relief: 1.2, rise: 5, jumps: [0, 1], lip: 1, landing: 1, peak: false },
  rolling: { grade: 0.13, bank: 20 * DEG, crest: 0.75, relief: 2.4, rise: 12, jumps: [2, 4], lip: 1.1, landing: 1.7, peak: false },
  wild: { grade: 0.2, bank: 32 * DEG, crest: 0.5, relief: 3.4, rise: 20, jumps: [3, 6], lip: 1.3, landing: 1.25, peak: true },
};
/** The gentle setting's limits (kept for callers that do not know the setting). */
export const MAX_GRADE = ELEVATION.gentle.grade;
export const MAX_BANK = ELEVATION.gentle.bank;
/** Vertical radius a crest or a dip may not be tighter than, metres, per class scale 1 / 1.45 / 1.8. */
export const CREST_RADIUS = { kart: 30, regular: 50, scifi: 80 } as const;
/** Least crest radius from 60 m before a tight corner to its exit, metres at kart scale: from a chase camera about 3 m up
 *  the road stays in sight about 40 m over the brow (a brow there hid the exit of a double in the real game). */
export const SIGHT_RADIUS = 250;
/** A corner tighter than this radius (kart scale) needs the road ahead in sight over any brow. */
export const SIGHT_CORNER = 45;

/** True when the profile has a crest and a dip of at least `drop` metres within `reach` metres either side. */
export function crestAndDip(y: ArrayLike<number>, step: number, drop: number, reach: number): boolean {
  const n = y.length, w = Math.round(reach / step);
  let crest = false, dip = false;
  for (let i = 0; i < n && !(crest && dip); i += 2) {
    let lowA = Infinity, lowB = Infinity, highA = -Infinity, highB = -Infinity;
    for (let k = 1; k <= w; k++) {
      const a = y[(i - k + n) % n], b = y[(i + k) % n];
      lowA = Math.min(lowA, a); lowB = Math.min(lowB, b); highA = Math.max(highA, a); highB = Math.max(highB, b);
    }
    if (y[i] - lowA >= drop && y[i] - lowB >= drop && y[i] >= highA && y[i] >= highB) crest = true;
    if (highA - y[i] >= drop && highB - y[i] >= drop && y[i] <= lowA && y[i] <= lowB) dip = true;
  }
  return crest && dip;
}

/** Weight 0..1 per sample: 1 in a tight corner and the 60 m before it, eased in over 20 m and out 15 m after (the
 *  generator widens it by `margin` metres and corners so the stored track passes the check). */
export function sightZone(K: ArrayLike<number>, step: number, radiusScale: number, s: number, margin = 0): Float64Array {
  const n = K.length, zone = new Float64Array(n);
  const before = Math.round(((60 + margin) * s) / step), ease = Math.round((20 * s) / step), after = Math.round(((15 + margin) * s) / step);
  for (let i = 0; i < n; i++) {
    if (Math.abs(K[i]) <= 1 / ((SIGHT_CORNER + margin) * radiusScale)) continue;
    for (let k = -before - ease; k <= after + ease; k++) {
      const w = k < -before ? (k + before + ease) / ease : k > after ? (after + ease - k) / ease : 1;
      const at = ((i + k) % n + n) % n;
      zone[at] = Math.max(zone[at], Math.max(0, Math.min(1, w)));
    }
  }
  return zone;
}
/** Clear straight road after a lip, metres (core: a car leaves at top speed plus a burst, about 1 s of flight). */
export const LANDING = { kart: 45, regular: 70, scifi: 90 } as const;
/** Lip height of a jump ramp, metres, and the steepest face (radians). */
export const LIP = { kart: 1.4, regular: 1.8, scifi: 2.2 } as const;
export const RAMP_FACE = (14 * Math.PI) / 180;

/** How hilly each environment is (metres of relief along the lap at kart scale). */
const RELIEF: Readonly<Record<Environment, number>> = { circuit: 11, canyon: 13, coast: 3.5, neon: 5, alpine: 15, volcano: 12 };
const JUMPS: Readonly<Record<TrackLayout, number>> = { flowing: 0.55, technical: 0.35, mixed: 0.6 };

export interface Profile {
  y: Float64Array;
  bank: Float64Array;
  ramps: Ramp[];
  /** The boost pads left once jumps took their place (rolling and wild give a jump priority over a pad). */
  pads: BoostPad[];
}

const wrap = (i: number, n: number) => ((i % n) + n) % n;

export function buildProfile(c: CentreLine, shape: ClassShape, carClass: keyof typeof CREST_RADIUS, environment: Environment, layout: TrackLayout,
  pads: BoostPad[], boxes: ItemBox[], r: Rng, elevation: ElevationSetting = 'gentle', cross: Crossing | null = null): Profile | null {
  const set = ELEVATION[elevation];
  const { count: n, step, lap, curvature: K } = c;
  const s = shape.scale;
  const flatFrom = lap - 60 * s, flatTo = 130 * s; // grid behind the line, 130 m clear after it
  const inStart = (d: number) => d >= flatFrom || d <= flatTo;
  const gapTo = (d: number, at: number) => { const a = Math.abs(d - at); return Math.min(a, lap - a); };

  // Rolling hills: random heights every 90-170 m (none in the start zone), joined by a periodic Catmull-Rom.
  const amplitude = RELIEF[environment] * s * set.relief * (0.65 + 0.35 * r());
  const knots: { d: number; h: number }[] = [];
  // A random walk of heights, each step as steep as the setting's grade allows over its length, held within the
  // amplitude: long climbs and drops rather than ripples.
  let h = 0;
  for (let d = flatTo + 40 * s; d < flatFrom - 30 * s;) {
    const gap = (90 + 80 * r()) * s;
    const stepUp = (r() * 2 - 1) * set.grade * 0.55 * gap;
    h = Math.max(-amplitude, Math.min(amplitude, h + (Math.abs(h + stepUp) > amplitude ? -stepUp : stepUp)));
    knots.push({ d, h });
    d += gap;
  }
  if (set.peak && knots.length > 4) {
    // A long climb to the lap's high point (half the setting's grade), then a plunge off it (nearly the full grade).
    const k = 2 + Math.floor(r() * Math.max(1, knots.length - 4));
    const top = amplitude * 1.6, bottom = -amplitude * 0.7;
    const peakAt = knots[k].d;
    const climb = (top - bottom) / (set.grade * 0.45), drop = (top - bottom) / (set.grade * 0.85);
    for (const q of knots) {
      if (q.d >= peakAt - climb && q.d <= peakAt) q.h = bottom + ((top - bottom) * (q.d - (peakAt - climb))) / climb;
      else if (q.d > peakAt && q.d <= peakAt + drop) q.h = top + ((bottom - top) * (q.d - peakAt)) / drop;
    }
    knots.push({ d: peakAt, h: top });
    knots.sort((a, b) => a.d - b.d);
  }
  knots.push({ d: flatFrom, h: 0 }, { d: lap + flatTo, h: 0 }, { d: lap + flatTo + 1, h: 0 });
  knots.unshift({ d: flatTo, h: 0 }, { d: flatFrom - lap, h: 0 });
  knots.sort((a, b) => a.d - b.d);
  const raw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let d = i * step;
    if (d < flatTo) { raw[i] = 0; continue; }
    if (d > flatFrom) { raw[i] = 0; continue; }
    let k = 0;
    while (k + 1 < knots.length && knots[k + 1].d <= d) k++;
    const p0 = knots[Math.max(0, k - 1)], p1 = knots[k], p2 = knots[Math.min(knots.length - 1, k + 1)], p3 = knots[Math.min(knots.length - 1, k + 2)];
    const t = (d - p1.d) / Math.max(1e-6, p2.d - p1.d);
    // Smoothstep weights between the knots keep the profile flat at each knot: hills and dips, never kinks.
    const e = t * t * (3 - 2 * t);
    void p0; void p3;
    raw[i] = p1.h + (p2.h - p1.h) * e;
  }
  // Smooth twice over 40 m so crests round off, then scale to the grade and radius limits.
  const smooth = (v: Float64Array, metres: number) => {
    const w = Math.max(1, Math.round(metres / step)), out = new Float64Array(n);
    for (let i = 0; i < n; i++) { let a = 0; for (let j = -w; j <= w; j++) a += v[wrap(i + j, n)]; out[i] = a / (2 * w + 1); }
    return out;
  };
  // Jumps first (they need flat road): on a straight with a clear landing, away from pads, boxes and the start.
  const ramps: Ramp[] = [];
  const lip = Math.min(2.5, LIP[carClass] * set.lip), rampLength = Math.ceil(lip / Math.tan(RAMP_FACE) / step) * step;
  const longest = carClass === 'scifi' ? Math.ceil((rampLength * 1.8) / step) * step : rampLength;
  const landing = LANDING[carClass] * set.landing, approach = 40 * s;
  const [fewest, most] = set.jumps;
  const wanted = Math.min(most, fewest + Math.floor(r() * (most - fewest + 1)) + (fewest === 0 && r() < JUMPS[layout] ? 1 : 0));
  if (wanted > 0) {
    const busy = (d0: number, d1: number) => (elevation === 'gentle' && pads.some(p => p.distance + p.length > d0 && p.distance < d1)) || (elevation === 'gentle' && boxes.some(b => b.distance > d0 && b.distance < d1)) || boxes.some(b => b.distance > d0 - 40 * s && b.distance < d0);
    const straight = (d0: number, d1: number, bendRadius: number) => {
      for (let d = d0; d <= d1; d += step) if (Math.abs(K[wrap(Math.round(d / step), n)]) > 1 / (bendRadius * shape.radius)) return false;
      return true;
    };
    // `tight`: a figure-eight short of jumps may use the road nearer its start and its bridge (the first corner's exit,
    // the deck's own ramps) and bends down to 64 m (class radius scale), still inside what validation allows.
    const firstExit = c.pieces.filter(p => p.from > 0 && p.from < lap / 2).sort((a, b) => a.from - b.from)[0]?.to ?? flatTo;
    const find = (bendRadius: number, tight = false) => {
      const candidates: number[] = [];
      for (let i = 0; i < n; i += 2) {
        const d = i * step, d0 = d - approach, d1 = d + longest + landing;
        if (tight ? d0 < flatTo + 55 * s || d < firstExit + 28 * s || d1 > flatFrom - 55 * s : d0 < flatTo + 100 * s || d1 > flatFrom - 90 * s) continue;
        if (!straight(d0 + approach * 0.5, d1, bendRadius) || busy(d0, d1 + 10)) continue;
        if (cross) {
          const upper = cross.span + cross.ramp + (tight ? 12 : 30) * s, lower = cross.span + (tight ? 25 : 40) * s;
          let near = false;
          for (let q = d0 - (tight ? 10 : 20) * s; q <= d1 + (tight ? 10 : 20) * s && !near; q += 5) near = gapTo(q, cross.upper) < upper || gapTo(q, cross.lower) < lower;
          if (near) continue;
        }
        candidates.push(i);
      }
      return candidates;
    };
    // Straight run-ups and landings first; if the lap has too few, gentler bends are allowed (never a corner).
    const passes: [number, boolean][] = elevation === 'gentle' ? [[400, false]] : cross ? [[90, false], [70, false], [64, true]] : [[90, false], [70, false]];
    for (const [bendRadius, tight] of passes) {
      const candidates = find(bendRadius, tight);
      while (ramps.length < wanted && candidates.length) {
        const i = candidates.splice(Math.floor(r() * candidates.length), 1)[0];
        const d = i * step;
        if (ramps.some(q => Math.abs(q.distance - d) < (elevation === 'gentle' ? 250 : 48) * s + landing + longest)) continue;
        ramps.push({ distance: round2(d), length: round2(rampLength), height: round2(lip) });
      }
      if (ramps.length >= fewest) break;
    }
    // Still short on a figure-eight: pack the jumps in lap order over all the room there is (random picks can leave
    // gaps a third jump would have fitted).
    if (cross && ramps.length < fewest) {
      const packed: Ramp[] = [];
      for (const i of find(64, true)) {
        const d = i * step;
        if (packed.length >= wanted) break;
        if (packed.some(q => Math.min(Math.abs(q.distance - d), lap - Math.abs(q.distance - d)) < 48 * s + landing + longest)) continue;
        packed.push({ distance: round2(d), length: round2(rampLength), height: round2(lip) });
      }
      if (packed.length > ramps.length) ramps.splice(0, ramps.length, ...packed);
    }
    ramps.sort((a, b) => a.distance - b.distance);
    // Jumps that differ within a lap: a full-width kicker, a side kicker with road beside it (and a pad beyond it on
    // its side), a drop-off ledge, and for craft a long glide ramp first.
    const kinds: Ramp['kind'][] = elevation === 'gentle' ? ['full'] : carClass === 'scifi' ? ['glide', 'side', 'full', 'step'] : ['full', 'side', 'step'];
    const offset = elevation === 'gentle' || carClass === 'scifi' ? 0 : Math.floor(r() * kinds.length);
    ramps.forEach((q, k) => {
      const kind = kinds[(k + offset) % kinds.length] ?? 'full';
      q.kind = kind;
      if (kind === 'glide') { q.length = round2(Math.ceil((rampLength * 1.8) / step) * step); q.height = round2(Math.min(3, lip * 1.2)); }
      if (kind === 'step') { q.length = round2(2 * step); q.height = round2(Math.max(1.4, lip * 0.9)); }
      if (kind === 'side') {
        const hw = (shape.width / 2) * 0.9, side = r() < 0.5 ? -1 : 1;
        q.from = round2(side > 0 ? 0.08 * hw : -(hw - 0.4)); q.to = round2(side > 0 ? hw - 0.4 : -0.08 * hw);
      }
    });
  }
  // Too few jumps for the setting (rolling at least two, wild three): the caller draws another lap.
  if (ramps.length < fewest) return null;
  // The start zone is level at zero, the hills rising out of it over 150 m. Each jump's run-up and landing is a
  // straight grade between the heights at its two ends, blended in over 50 m: the jump keeps the hill it sits on.
  // Products and blends of smooth curves stay smooth, so neither grade nor bank ever jumps.
  const smoothstep = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
  const taper = new Float64Array(n);
  const reach = Math.round((150 * s) / step);
  // The bridge: both legs are level at zero over their zones, and the upper one rises on ramps to the deck.
  const inCross = (d: number) => !!cross && (gapTo(d, cross.upper) <= cross.span + cross.ramp + 10 || gapTo(d, cross.lower) <= cross.span + 25);
  const startFlat = Array.from({ length: n }, (_, i) => inStart(i * step) || inCross(i * step));
  for (let i = 0; i < n; i++) {
    let away = reach;
    for (let k = 0; k <= reach && away === reach; k++) if (startFlat[wrap(i + k, n)] || startFlat[wrap(i - k, n)]) away = k;
    taper[i] = smoothstep(away / reach);
  }
  const y = smooth(smooth(raw, 30 * s), 30 * s);
  for (let i = 0; i < n; i++) y[i] *= taper[i];
  const level = new Float64Array(n); // 1 where a jump's road is levelled, 0 away from it
  const blend = Math.round((50 * s) / step);
  for (const q of ramps) {
    const i0 = Math.round((q.distance - approach) / step), i1 = Math.round((q.distance + q.length + landing + 15 * s) / step);
    const ya = y[wrap(i0, n)], yb = y[wrap(i1, n)];
    const slope = (yb - ya) / Math.max(1, i1 - i0);
    for (let k = i0 - blend; k <= i1 + blend; k++) {
      const w = k < i0 ? smoothstep((k - (i0 - blend)) / blend) : k > i1 ? smoothstep((i1 + blend - k) / blend) : 1;
      const line = ya + slope * (k - i0);
      const at = wrap(k, n);
      y[at] = y[at] * (1 - w) + line * w;
      level[at] = Math.max(level[at], w);
    }
  }
  for (let i = 0; i < n; i++) taper[i] *= 1 - level[i];
  const radius = CREST_RADIUS[carClass] * set.crest;
  let maxGrade = 0, maxBend = 0;
  for (let i = 0; i < n; i++) {
    const a = y[wrap(i - 1, n)], b = y[i], cc = y[wrap(i + 1, n)];
    maxGrade = Math.max(maxGrade, Math.abs(cc - a) / (2 * step));
    maxBend = Math.max(maxBend, Math.abs(cc - 2 * b + a) / (step * step));
  }
  const fit = Math.min(1, (set.grade * 0.95) / Math.max(maxGrade, 1e-9), (0.85 / radius) / Math.max(maxBend, 1e-9));
  for (let i = 0; i < n; i++) y[i] *= fit;
  // A crest must not hide a tight corner: from 60 m before one to its exit, crests are spread to at least SIGHT_RADIUS
  // (a driver sees the corner's exit over the brow). Spreading only lowers the brow, so grades fall too.
  const zone = sightZone(K, step, shape.radius, s, 10), limit = (step * step) / (SIGHT_RADIUS * s * 1.1), general = (step * step * 0.95) / radius;
  for (let pass = 0; pass < 400; pass++) {
    let spread = 0;
    for (let i = 0; i < n; i++) {
      const bend = y[wrap(i + 1, n)] - 2 * y[i] + y[wrap(i - 1, n)];
      if (zone[i] && bend < -limit * 1.0001) { y[i] += zone[i] * 0.5 * (bend + limit); spread++; }
      // Spreading a brow can sharpen the dips at its feet: hold every bend inside the setting's own radius too.
      else if (taper[i] > 0 && Math.abs(bend) > general * 1.0001) { y[i] += 0.5 * (bend - Math.sign(bend) * general); spread++; }
    }
    if (!spread) break;
  }

  // Not enough rise and fall for the setting: the caller draws another track.
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < n; i++) { low = Math.min(low, y[i]); high = Math.max(high, y[i]); }
  // A coast island keeps its hills low so the sea shows over them: it needs only part of the rise.
  if (high - low < set.rise * s * (environment === 'coast' ? 0.6 : 1)) return null;
  // Gentle laps still show a crest and a dip a driver sees (rolling and wild have far more): a high point with 2 m (class-scaled) of fall on both sides
  // within 160 m, and a low point with as much rise on both sides.
  if (elevation === 'gentle' && !crestAndDip(y, step, 1.5 * s, 160 * s)) return null;

  // Banks: the inside of a corner lowered, more for tighter corners, eased over 50 m.
  const bankFactor = elevation === 'gentle' && r() < 0.2 ? 0 : 0.6 + 0.4 * r();
  const bankRadius = 26 * shape.radius;
  const target = new Float64Array(n);
  for (let i = 0; i < n; i++) target[i] = Math.sign(K[i]) * set.bank * bankFactor * Math.min(1, Math.abs(K[i]) * bankRadius);
  const bank = smooth(smooth(target, 25), 25);
  for (let i = 0; i < n; i++) bank[i] *= taper[i];

  // The deck and its ramps on the upper leg.
  if (cross) {
    for (let i = 0; i < n; i++) {
      const g = gapTo(i * step, cross.upper);
      const t = g <= cross.span ? 1 : g >= cross.span + cross.ramp ? 0 : smoothstep(1 - (g - cross.span) / cross.ramp);
      if (t > 0) { y[i] += cross.clearance * t; bank[i] = 0; }
    }
  }
  // The kickers, on the flattened road.
  for (const ramp of ramps) {
    const k0 = Math.round(ramp.distance / step), k1 = Math.round((ramp.distance + ramp.length) / step);
    if (ramp.kind === 'side') continue; // drawn and queried as a separate wedge on part of the road
    if (ramp.kind === 'step') {
      // A drop-off: the run-up rises gently by the drop over the approach, then the road falls away at the ledge. The
      // rise rides on the hill's own slope there, so the drop shrinks to keep the run-up inside the setting's grade, and
      // the ledge becomes a plain kicker if too little is left.
      const a0 = Math.round((ramp.distance - approach) / step);
      const slope = (y[wrap(k1, n)] - y[wrap(a0, n)]) / ((k1 - a0) * step);
      const room = ((set.grade * 0.92 - Math.abs(slope)) * (k1 - a0) * step) / 1.5;
      if (room < 1) { ramp.kind = 'full'; ramp.length = round2(rampLength); ramp.height = round2(lip); }
      else {
        ramp.height = round2(Math.min(ramp.height, room));
        for (let k = a0; k <= k1; k++) { const t = (k - a0) / (k1 - a0); y[wrap(k, n)] += ramp.height * t * t * (3 - 2 * t); }
        continue;
      }
    }
    for (let k = k0; k <= k1; k++) { const t = (k - k0) / (k1 - k0); y[wrap(k, n)] += ramp.height * (t * t * (3 - 2 * t) * 0.35 + t * 0.65); }
  }
  for (let i = 0; i < n; i++) { y[i] = Math.round(y[i] * 100) / 100; bank[i] = Math.round(bank[i] * 1000) / 1000; }
  const clear = (p: BoostPad) => !ramps.some(q => p.distance + p.length > q.distance - approach && p.distance < q.distance + q.length + landing + 10);
  // On rolling and wild a jump takes its straight: an item box row in its run-up or landing moves to just before the
  // run-up if that spot is straight and clear of a corner's exit, or goes.
  const straightAt = (d: number) => {
    for (let q = d - BOX_AFTER_CORNER * s; q <= d + 10 * s; q += step) if (Math.abs(K[wrap(Math.round(q / step), n)]) > 1 / (90 * shape.radius)) return false;
    return true;
  };
  for (let k = boxes.length - 1; k >= 0; k--) {
    const b = boxes[k];
    for (const q of ramps) {
      if (!(b.distance > q.distance - approach && b.distance < q.distance + q.length + landing + 10)) continue;
      const to = ((q.distance - approach - 12 * s) % lap + lap) % lap;
      if (straightAt(to) && !ramps.some(o => o !== q && to > o.distance - approach - 5 && to < o.distance + o.length + landing + 10)) b.distance = round2(to);
      else boxes.splice(k, 1);
      break;
    }
  }
  boxes.sort((a, b) => a.distance - b.distance || a.offset - b.offset);
  let row = -1, last = -1;
  for (const b of boxes) { if (b.distance !== last) { row++; last = b.distance; } b.row = row; }
  const sidePads: BoostPad[] = ramps.filter(q => q.kind === 'side').map(q => {
    const mid = ((q.from ?? 0) + (q.to ?? 0)) / 2;
    return { distance: round2(((q.distance + q.length + landing * 0.45) % lap + lap) % lap), offset: round2(mid), length: round2(8 * s), width: round2(Math.min(3.6 * s, Math.abs((q.to ?? 0) - (q.from ?? 0)))) };
  });
  return { y, bank, ramps, pads: pads.filter(clear).concat(sidePads).sort((a, b) => a.distance - b.distance) };
}
