// Sponsor boards a driver reads: a `track-billboard` with nothing the generator placed between its face and the road
// over the 60 m before it. Shared by the generator (it guarantees two a lap), validation and the world (the creator's
// billboard image goes on these).
import type { Scenery } from '../seams/track';

/** Road distances behind a board the chase camera reads it from, metres (times the class scale). */
export const SPONSOR_EYES = [15, 35, 55] as const;
/** How far a prop's centre must stay from a sight line, metres (times its own scale when larger). */
export const SPONSOR_CLEARANCE = 1.6;

export interface CentreSamples { x: ArrayLike<number>; z: ArrayLike<number>; count: number; step: number }

/** Index of the centre sample nearest (x, z). */
function nearest(c: CentreSamples, x: number, z: number): number {
  let best = Infinity, k = 0;
  for (let i = 0; i < c.count; i++) { const d = (c.x[i] - x) ** 2 + (c.z[i] - z) ** 2; if (d < best) { best = d; k = i; } }
  return k;
}

/** The sight lines (eye on the centre line behind the board, then the board) for one board row. */
export function sightLines(c: CentreSamples, row: readonly number[], scale: number): [number, number, number, number][] {
  const k = nearest(c, row[1], row[2]);
  return SPONSOR_EYES.map(back => {
    const i = ((k - Math.round((back * scale) / c.step)) % c.count + c.count) % c.count;
    return [c.x[i], c.z[i], row[1], row[2]];
  });
}

/** True when no other scenery item stands within reach of any of the board's sight lines (far band ignored). */
export function clearView(c: CentreSamples, scenery: Scenery, row: readonly number[], scale: number): boolean {
  for (const [ax, az, bx0, bz0] of sightLines(c, row, scale)) {
    const bx = bx0 - ax, bz = bz0 - az, L2 = bx * bx + bz * bz || 1;
    for (const other of scenery.items) {
      if (other === row || other[5] === 2) continue;
      const t = ((other[1] - ax) * bx + (other[2] - az) * bz) / L2;
      if (t < 0.08 || t > 0.92) continue;
      if (Math.hypot(ax + bx * t - other[1], az + bz * t - other[2]) < SPONSOR_CLEARANCE * Math.max(1, other[4])) return false;
    }
  }
  return true;
}

/** Every sponsor board row (all `track-billboard` kinds: each pattern is its own kind). */
export function sponsorRows(scenery: Scenery): number[][] {
  const kinds = new Set(scenery.kinds.flatMap((k, i) => (k.id === 'track-billboard' ? [i] : [])));
  return scenery.items.filter(r => kinds.has(r[0]));
}

/** The board rows with a clear view. */
export function clearSponsors(c: CentreSamples, scenery: Scenery, scale: number): number[][] {
  return sponsorRows(scenery).filter(r => clearView(c, scenery, r, scale));
}

/** Natural filler (woods, scrub, rocks): a phone draws none of it far off. */
const FILLER = new Set(['track-tree', 'track-snow-pine', 'track-palm', 'track-desert-shrub', 'track-cactus', 'track-boulder', 'track-dune-grass', 'track-snow-bank']);

/** The scenery a phone does not draw: far filler, three in four other far rows, every other middle-distance row (two
 *  in three of the alpine woods, the densest); never anything beside the road or a sponsor board (the creator's
 *  billboard).
 *  Shared by the world and its life. */
export function phoneSkips(scenery: Scenery, row: readonly number[], index: number): boolean {
  const band = row[5], id = scenery.kinds[row[0]]?.id ?? '';
  if (band === 0 || id === 'track-billboard') return false;
  if (band === 2) return FILLER.has(id) || index % 4 !== 0;
  return id === 'track-snow-pine' ? index % 3 !== 0 : index % 2 === 1;
}
