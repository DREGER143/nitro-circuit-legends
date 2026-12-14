// Hazards (the `hazards` switch): two or three zones per lap of things on the road a driver reads from far and
// dodges. Placed here once, from the track's seed; where they are at any race time is src/world/hazards.ts.
// Zones sit on straights or gentle bends, never on the grid, a jump's run-up or landing, a bridge, a pad or a box row,
// and never two within 150 m.
import type { Environment } from '../src/seams/ids';
import type { BoostPad, HazardEffect, HazardKind, HazardMotion, ItemBox, Ramp, TrackCrossing, TrackHazard } from '../src/seams/track';
import type { CentreLine } from './centre';
import type { Edges } from './edges';
import { round2 } from './edges';
import type { Rng } from './rng';

interface Spec { kind: HazardKind; motion: HazardMotion; effect: HazardEffect; count: [number, number]; period: [number, number]; radius: number; height: number; span: number }

/** Per place, the kinds a zone may hold (sizes at kart scale). */
export const HAZARDS: Readonly<Record<Environment, readonly Spec[]>> = {
  circuit: [
    { kind: 'tyre', motion: 'cross', effect: 'bump', count: [2, 3], period: [4.5, 6.5], radius: 0.95, height: 0.95, span: 14 },
    { kind: 'cone', motion: 'still', effect: 'slow', count: [5, 7], period: [1, 1], radius: 0.6, height: 0.6, span: 22 },
  ],
  coast: [
    { kind: 'crab', motion: 'cross', effect: 'slow', count: [3, 4], period: [5, 7], radius: 0.85, height: 0.5, span: 16 },
    { kind: 'ball', motion: 'cross', effect: 'bump', count: [2, 3], period: [3.5, 5], radius: 1.0, height: 1.0, span: 14 },
  ],
  canyon: [
    { kind: 'boulder', motion: 'cross', effect: 'spin', count: [1, 2], period: [6, 8], radius: 1.2, height: 1.2, span: 12 },
    { kind: 'tumbleweed', motion: 'cross', effect: 'slow', count: [2, 4], period: [3.5, 5], radius: 0.95, height: 0.95, span: 18 },
  ],
  alpine: [
    { kind: 'snowball', motion: 'cross', effect: 'spin', count: [1, 2], period: [5.5, 7.5], radius: 1.3, height: 1.3, span: 12 },
    { kind: 'ice', motion: 'still', effect: 'slow', count: [4, 6], period: [1, 1], radius: 0.9, height: 0.8, span: 22 },
  ],
  volcano: [
    { kind: 'lava-bomb', motion: 'drop', effect: 'spin', count: [3, 4], period: [4.5, 6], radius: 1.1, height: 1.1, span: 20 },
    { kind: 'magma', motion: 'cross', effect: 'bump', count: [1, 2], period: [6, 8], radius: 1.2, height: 1.2, span: 12 },
  ],
  neon: [
    { kind: 'drone', motion: 'patrol', effect: 'bump', count: [2, 2], period: [5, 7], radius: 1.1, height: 1.5, span: 22 },
    { kind: 'gate', motion: 'gate', effect: 'slow', count: [5, 5], period: [2.6, 3.4], radius: 0.9, height: 0.9, span: 0 },
  ],
};

/** Least gap between two zones and between a zone and anything it must keep clear of, metres at kart scale. */
const ZONE_GAP = 150, CLEAR = 30;

export function placeHazards(c: CentreLine, e: Edges, environment: Environment, scale: number, r: Rng,
  ramps: readonly Ramp[], pads: readonly BoostPad[], boxes: readonly ItemBox[], crossings: readonly TrackCrossing[], landing: number): TrackHazard[] {
  const { lap, step, count: n, curvature: K } = c;
  const s = scale, wrap = (d: number) => ((d % lap) + lap) % lap;
  const gap = (a: number, b: number) => { const d = Math.abs(wrap(a) - wrap(b)); return Math.min(d, lap - d); };
  const within = (d: number, from: number, to: number) => wrap(d - from) <= wrap(to - from);
  const specs = HAZARDS[environment];
  if (!specs?.length) return [];
  const blocked = (d0: number, d1: number, bend: number) => {
    for (let d = d0; d <= d1; d += step) {
      if (wrap(d) > lap - 70 * s || wrap(d) < 150 * s) return true;
      if (Math.abs(K[Math.round(wrap(d) / step) % n]) > 1 / (bend * s)) return true;
      if (ramps.some(q => within(d, q.distance - 45 * s, q.distance + q.length + landing + 15 * s))) return true;
      if (crossings.some(x => within(d, x.upper.from - 40 * s, x.upper.to + 40 * s) || within(d, x.lower.from - 20 * s, x.lower.to + 20 * s))) return true;
      if (pads.some(p => gap(d, p.distance + p.length / 2) < CLEAR * s) || boxes.some(b => gap(d, b.distance) < CLEAR * s)) return true;
    }
    return false;
  };
  const want = 2 + (r() < 0.5 ? 1 : 0), first = Math.floor(r() * specs.length);
  const zones: TrackHazard[] = [];
  // Straights first; later tries accept gentler bends (still never a corner).
  for (let t = 0; t < 240 && zones.length < want; t++) {
    const spec = specs[(first + zones.length) % specs.length];
    // The last tries take a shorter zone (a busy wild lap leaves little straight between its jumps).
    const span = spec.span * s * (t < 160 ? 1 : 0.5);
    const d = wrap(r() * lap);
    if (zones.some(z => gap(z.distance, d) < ZONE_GAP * s)) continue;
    if (blocked(d - span - 10 * s, d + span + 10 * s, t < 80 ? 70 : t < 160 ? 40 : 28)) continue;
    const i = Math.round(d / step) % n, hw = e.halfWidth[i];
    const count = spec.count[0] + Math.floor(r() * (spec.count[1] - spec.count[0] + 1));
    const edge = hw - spec.radius * s - 0.3;
    const sideways = spec.motion === 'cross' || spec.motion === 'patrol';
    zones.push({
      kind: spec.kind, motion: spec.motion, effect: spec.effect,
      distance: round2(d), span: round2(span),
      from: round2(sideways || spec.motion === 'still' || spec.motion === 'gate' ? -edge : 0), to: round2(sideways || spec.motion === 'still' || spec.motion === 'gate' ? edge : 0),
      count,
      period: round2(spec.period[0] + r() * (spec.period[1] - spec.period[0])),
      phase: round2(r()),
      radius: round2(spec.radius * s), height: round2(spec.height * s),
    });
  }
  return zones.sort((a, b) => a.distance - b.distance);
}
