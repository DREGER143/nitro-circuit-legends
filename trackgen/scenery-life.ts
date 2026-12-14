// Reserve the swept footprint at generation time, including the ends of each animation.
import type { Shore } from '../src/world/coast';
import { lapStraights } from './scenery-landmarks';
import { prop, type Site } from './scenery-site';

export function harbourGulls(site: Site, shore: Shore) {
  const back = lapStraights(site.c)[0];
  if (!back) return;
  const gulls = prop('gull-flock', {}, 33, 12, 400);
  for (const fraction of [0.72, 0.42, 1, 0.12]) {
    const startX = site.c.x[site.index(back.start + back.length * fraction)];
    for (const shift of [0, 35, -35, 70, -70]) {
      const x = startX + shift;
      // The formation as well as the orbit must stay over the water on a curved shoreline.
      let coast = -Infinity;
      for (let dx = -36; dx <= 36; dx += 2) coast = Math.max(coast, shore.shoreZ(x + dx));
      for (const distance of [39, 54, 72, 94]) {
        if (site.add(gulls, x, coast + distance, 0, 1, undefined, 0)) return;
      }
    }
  }
}

export function desertWind(site: Site) {
  const devil = prop('dust-devil', {}, 5.6, 14, 500, 6.5);
  const weed = prop('tumbleweed', {}, 1.25, 2.2, 640, 7.5);
  for (const [index, p] of [devil, weed, devil, weed, devil, weed].entries()) {
    const d = site.c.lap * (index + 0.52) / 6;
    place: for (const shift of [0, -13, 13, -34, 34, -67, 67]) {
      const i = site.index(d + shift), outside = -Math.sign(site.c.curvature[i] || 1);
      for (const side of [outside, -outside]) for (const extra of [0, 9, 24, 42]) {
        const f = site.frame(d + shift, side, (p === devil ? 38 : 7) + extra);
        if (site.add(p, f.x, f.z, f.yaw, p === devil ? 1 + index * 0.08 : 1.13, undefined, 0)) break place;
      }
    }
  }
}

export function cityTraffic(site: Site) {
  const rows = site.data.items.filter(row => site.data.kinds[row[0]].id === 'track-neon-tower');
  const pairs = rows.flatMap((a, i) => rows.slice(i + 1).map(b => ({
    x: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2,
    yaw: Math.atan2(a[2] - b[2], b[1] - a[1]), length: Math.hypot(a[1] - b[1], a[2] - b[2]),
  }))).filter(p => p.length > 107 && p.length < 174).sort((a, b) => Math.abs(a.length - 133) - Math.abs(b.length - 133));
  const selected: { x: number; z: number }[] = [];
  for (const pair of pairs) {
    if (selected.some(p => Math.hypot(p.x - pair.x, p.z - pair.z) < 82)) continue;
    const lane = selected.length;
    const traffic = prop('sky-traffic', { color: ['#61e1ed', '#ffa17c', '#e8a4ec'][lane], altitude: 14 + lane * 4 }, 1, 24, 180, 34);
    if (site.add(traffic, pair.x, pair.z, pair.yaw + (lane % 2) * Math.PI, 1, undefined, 0)) selected.push(pair);
    if (selected.length === 3) return;
  }
}
