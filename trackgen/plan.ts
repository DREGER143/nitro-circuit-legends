// The plan of a track: the corners a player will meet, in order, before any geometry. A corner piece is one or more
// arcs (signed angle, + turns right; radius) with short fixed gaps inside it; the straights between pieces are left
// open and sized later so the loop closes. Every number here is at kart scale (the class scale multiplies lengths).
import type { TrackLayout, TrackLength } from '../src/seams/ids';
import type { CornerKind } from '../src/seams/track';
import { PIECE_COUNT } from './classes';
import { range, weighted, type Rng } from './rng';

export type Part = { arc: number; radius: number } | { gap: number };

export interface Piece {
  kind: CornerKind;
  parts: Part[];
  /** Part of a motif (a switchback): its hand is never flipped to close the turn. */
  locked?: boolean;
}

export interface Plan {
  /** +1: the loop turns right overall (clockwise from above). */
  turn: 1 | -1;
  pieces: Piece[];
  /** Nominal length of the straight after each piece; [last] leads into the start straight, which is index 0's
   *  straight before piece 0. straights[0] is the start straight. */
  straights: number[];
  /** Shortest each straight may become when the loop is closed. */
  minimum: number[];
  /** The corners turn to zero in total: the loop crosses itself once (a figure-eight). */
  figureEight?: boolean;
}

const DEG = Math.PI / 180;

const WEIGHTS: Readonly<Record<TrackLayout, Readonly<Record<CornerKind, number>>>> = {
  flowing: { kink: 2.6, sweeper: 5, bend: 1, hairpin: 0.3, chicane: 0.2, esses: 3.4, double: 1.4, carousel: 1.4 },
  technical: { kink: 0.5, sweeper: 0.6, bend: 4, hairpin: 2.6, chicane: 3.2, esses: 1, double: 2.4, carousel: 0.4 },
  mixed: { kink: 1.6, sweeper: 2.6, bend: 2.6, hairpin: 1.6, chicane: 1.6, esses: 2, double: 1.6, carousel: 0.9 },
};

const STRAIGHT: Readonly<Record<TrackLayout, readonly [number, number]>> = {
  flowing: [60, 150],
  technical: [18, 55],
  mixed: [28, 100],
};

/** The three families differ in how many corners, which motifs and how long the straights are. Every track has
 *  its start straight (at least START_STRAIGHT, kart scale: 120 m clear after the line); flowing and mixed add a
 *  back straight at least as long; technical folds back on itself with switchbacks. */
export const START_STRAIGHT = 175;
/** The first corner's largest angle, degrees: a sweeper eight cars survive. */
export const FIRST_CORNER_MAX = 62;
const FAMILY: Readonly<Record<TrackLayout, { pieces: number; switchbacks: [number, number]; backStraight: number }>> = {
  flowing: { pieces: -1, switchbacks: [0, 0], backStraight: 1 },
  technical: { pieces: 1, switchbacks: [1, 2], backStraight: 0 },
  mixed: { pieces: 0, switchbacks: [0, 1], backStraight: 1 },
};

/** Angle (degrees) and radius (m) ranges of the simple kinds. */
export const SIMPLE: Readonly<Record<'kink' | 'sweeper' | 'bend' | 'hairpin' | 'carousel', { angle: [number, number]; radius: [number, number] }>> = {
  kink: { angle: [14, 30], radius: [70, 130] },
  sweeper: { angle: [45, 105], radius: [38, 68] },
  bend: { angle: [65, 115], radius: [17, 28] },
  hairpin: { angle: [150, 190], radius: [12, 16] },
  carousel: { angle: [198, 228], radius: [22, 30] },
};

/** How strongly each piece wants to turn the loop's way (the rest turn against it). */
const WITH_TURN: Readonly<Record<TrackLayout, number>> = { flowing: 0.68, technical: 0.6, mixed: 0.64 };

function piece(r: Rng, kind: CornerKind, dir: 1 | -1): Piece {
  if (kind === 'chicane') {
    const a = range(r, 32, 50), b = a + range(r, -8, 8);
    return { kind, parts: [{ arc: dir * a * DEG, radius: range(r, 14, 22) }, { gap: range(r, 3, 9) }, { arc: -dir * b * DEG, radius: range(r, 14, 22) }] };
  }
  if (kind === 'esses') {
    const parts: Part[] = [];
    const count = r() < 0.55 ? 3 : 4;
    let sign = dir;
    for (let i = 0; i < count; i++) {
      if (i) parts.push({ gap: range(r, 0, 7) });
      parts.push({ arc: sign * range(r, 38, 68) * DEG, radius: range(r, 22, 40) });
      sign = -sign as 1 | -1;
    }
    return { kind, parts };
  }
  if (kind === 'double') {
    return { kind, parts: [{ arc: dir * range(r, 50, 90) * DEG, radius: range(r, 18, 32) }, { gap: range(r, 12, 30) }, { arc: dir * range(r, 45, 90) * DEG, radius: range(r, 17, 30) }] };
  }
  const s = SIMPLE[kind];
  return { kind, parts: [{ arc: dir * range(r, s.angle[0], s.angle[1]) * DEG, radius: range(r, s.radius[0], s.radius[1]) }] };
}

const arcs = (p: Piece) => p.parts.filter((x): x is { arc: number; radius: number } => 'arc' in x);
export const pieceTurn = (p: Piece): number => arcs(p).reduce((sum, a) => sum + a.arc, 0);

/**
 * Draws a plan whose turning sums to exactly one full turn. Returns null when the drawn corners cannot be bent to a
 * full turn within their kinds' ranges (the caller draws again).
 */
/** `figureEight`: the corners turn as much left as right (a total of zero), so the loop crosses itself once. */
export function drawPlan(r: Rng, length: TrackLength, layout: TrackLayout, figureEight = false): Plan | null {
  const turn: 1 | -1 = r() < 0.5 ? 1 : -1;
  const family = FAMILY[layout];
  const [lo, hi] = PIECE_COUNT[length];
  const count = Math.max(5, lo + Math.floor(r() * (hi - lo + 1)) + family.pieces);
  const pieces: Piece[] = [];
  let last: CornerKind | null = null;
  // Switchbacks: a hairpin, a short straight, a hairpin the other way. The track folds back beside itself.
  const switchbacks = family.switchbacks[0] + Math.floor(r() * (family.switchbacks[1] - family.switchbacks[0] + 1));
  const folds = new Set<number>();
  for (let k = 0; k < switchbacks; k++) {
    const at = 1 + Math.floor(r() * Math.max(1, count - 2));
    if (!folds.has(at) && !folds.has(at - 1) && !folds.has(at + 1) && at + 1 < count) folds.add(at);
  }
  for (let i = 0; i < count; i++) {
    if (folds.has(i - 1)) continue; // the second hairpin was pushed with the first
    if (folds.has(i)) {
      const dir: 1 | -1 = r() < 0.5 ? 1 : -1;
      const first = piece(r, 'hairpin', dir), second = piece(r, 'hairpin', (-dir) as 1 | -1);
      first.locked = second.locked = true;
      pieces.push(first, second);
      last = 'hairpin';
      continue;
    }
    let kind = weighted(r, WEIGHTS[layout]);
    // Two compound pieces or two hairpins in a row read as one muddle: draw again once.
    if (last && kind === last && (kind === 'hairpin' || kind === 'chicane' || kind === 'carousel')) kind = weighted(r, WEIGHTS[layout]);
    // The first corner comes within a few seconds of the green light: a wide, forgiving sweeper (45-70 degrees) that a
    // full grid of eight takes side by side, never a hairpin.
    if (i === 0) kind = 'sweeper';
    const dir: 1 | -1 = r() < (figureEight ? 0.5 : WITH_TURN[layout]) ? turn : (-turn as 1 | -1);
    const made = piece(r, kind, dir);
    if (i === 0) for (const part of made.parts) if ('arc' in part) { part.arc = Math.sign(part.arc) * Math.min(Math.abs(part.arc), FIRST_CORNER_MAX * DEG); part.radius = Math.min(52, Math.max(part.radius, 42)); }
    pieces.push(made);
    last = kind;
  }
  // Flip hands, one corner at a time, while a flip brings the total closer to a full turn (keeps left and right mixed).
  const target = figureEight ? 0 : 2 * Math.PI * turn;
  for (let guard = 0; guard < pieces.length; guard++) {
    const total = pieces.reduce((s, p) => s + pieceTurn(p), 0);
    let best = -1, bestError = Math.abs(target - total);
    for (let i = 0; i < pieces.length; i++) {
      if (pieces[i].locked) continue;
      const t = pieceTurn(pieces[i]);
      if (Math.abs(t) < 0.2) continue;
      const error = Math.abs(target - (total - 2 * t));
      if (error < bestError - 1e-6) { bestError = error; best = i; }
    }
    if (best < 0 || Math.abs(target - total) < 0.6) break;
    for (const part of pieces[best].parts) if ('arc' in part) part.arc = -part.arc;
  }
  if (!bendToFullTurn(pieces, target)) return null;
  const [smin, smax] = STRAIGHT[layout];
  const straights = pieces.map(() => range(r, smin, smax));
  const minimum = pieces.map(() => 14);
  straights[0] = range(r, 185, 240);
  minimum[0] = START_STRAIGHT;
  // The straight between the two hairpins of a switchback: long enough to pass, short enough to fold tight.
  for (let i = 1; i < pieces.length; i++) if (pieces[i].locked && pieces[i - 1].locked) { straights[i] = range(r, 40, 80); minimum[i] = 30; }
  // A back straight as long as the start straight, ending in the tightest corner available.
  if (family.backStraight && pieces.length > 3) {
    const candidates = pieces.map((p, i) => ({ i, tight: p.kind === 'hairpin' ? 3 : p.kind === 'bend' || p.kind === 'double' ? 2 : p.kind === 'chicane' ? 1 : 0 }))
      .filter(c => c.i >= 2 && c.i <= pieces.length - 1 && !(pieces[c.i].locked && pieces[c.i - 1]?.locked));
    candidates.sort((a, b) => b.tight - a.tight || a.i - b.i);
    const pick = candidates[Math.floor(r() * Math.min(2, candidates.length))];
    if (pick) { straights[pick.i] = range(r, 190, 250); minimum[pick.i] = 150; }
  }
  return { turn, pieces, straights, minimum, figureEight };
}

/**
 * Scales the arcs that turn the way the error needs (or shrinks those against it) so the plan turns exactly 2*pi * turn.
 * Simple pieces may stretch to 0.75..1.3 of their drawn angle (the kind is named again from the final geometry);
 * compound pieces keep their shape.
 */
function bendToFullTurn(pieces: Piece[], target: number): boolean {
  for (let pass = 0; pass < 8; pass++) {
    const total = pieces.reduce((s, p) => s + pieceTurn(p), 0);
    const error = target - total;
    if (Math.abs(error) < 1e-9) return true;
    const adjustable = pieces.filter(p => !p.locked && (p.parts.length === 1 || p.kind === 'double'));
    let room = 0;
    for (const p of adjustable) {
      const t = pieceTurn(p);
      // Growing arcs that turn with the error, shrinking those against it.
      room += Math.sign(t) === Math.sign(error) ? Math.abs(t) * 0.3 : Math.abs(t) * 0.25;
    }
    if (room < Math.abs(error) * 0.999) {
      if (pass === 0) return false;
    }
    const share = Math.min(1, Math.abs(error) / Math.max(room, 1e-9));
    for (const p of adjustable) {
      const t = pieceTurn(p);
      const factor = Math.sign(t) === Math.sign(error) ? 1 + 0.3 * share : 1 - 0.25 * share;
      for (const a of arcs(p)) a.arc *= factor;
    }
  }
  const total = pieces.reduce((s, p) => s + pieceTurn(p), 0);
  if (Math.abs(target - total) > 0.5 * DEG) return false;
  // Absorb the last fraction of a degree in the largest simple arc.
  const simple = pieces.filter(p => !p.locked && p.parts.length === 1).sort((a, b) => Math.abs(pieceTurn(b)) - Math.abs(pieceTurn(a)))[0];
  if (!simple) return false;
  arcs(simple)[0].arc += target - total;
  return true;
}
