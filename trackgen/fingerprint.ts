// The fingerprint of a track: the corner sequence a player would notice from the start line, never the seed. Each
// corner is its kind, its hand, its size in 30-degree steps and how long the straight after it is (short, medium,
// long, at the class's scale). Two tracks with the same fingerprint drive alike even if their seeds differ.
import type { CornerKind } from '../src/seams/track';
import type { CentreLine } from './centre';

const LETTER: Readonly<Record<CornerKind, string>> = {
  kink: 'k', sweeper: 's', bend: 'b', hairpin: 'h', chicane: 'c', esses: 'e', double: 'd', carousel: 'o',
};

export function fingerprint(centre: CentreLine, scale: number): string {
  const { pieces, lap } = centre;
  const order = pieces.slice().sort((a, b) => a.from - b.from);
  return order
    .map((p, i) => {
      const next = order[(i + 1) % order.length];
      const gap = (((next.from - p.to) % lap) + lap) % lap;
      const straight = gap < 45 * scale ? 's' : gap < 110 * scale ? 'm' : 'l';
      return `${LETTER[p.kind]}${p.dir > 0 ? 'R' : 'L'}${Math.round(p.angle / 30)}${straight}`;
    })
    .join('.');
}
