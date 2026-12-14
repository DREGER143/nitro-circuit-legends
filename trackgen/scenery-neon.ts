import { lapStraights } from './scenery-landmarks';
import { pick, range, type Rng } from './rng';
import { prop, type Site } from './scenery-site';

export function nightCity(site: Site, r: Rng) {
  const { c } = site,
    outward = -Math.sign(c.curvature.reduce((a, b) => a + b, 0));
  const towers = [33, 46, 59, 68, 78, 90].map((height, i) =>
    prop(
      'neon-tower',
      { bakedNight: true, height, color: ['#60bdcc', '#d599c6', '#99aad3', '#f7bb8e'][i % 4], seed: i + 2 },
      8 + height * 0.18,
      height,
      660,
    ),
  );
  const skyline = [1, 5, 7].map((seed) => prop('skyline', { seed, bakedNight: true }, 17, 72, 1150, 73));
  const signs = ['pulse', 'orbit'].map((pattern, i) =>
    prop('neon-sign', { animate: true, pattern, color: i ? '#ffa078' : '#f37ba9' }, 0.82, 7.3, 285, 5.2),
  );
  // A pair of light boxes behind the paddock marks the approach even under the ordinary starting gantry.
  for (const side of [-1, 1])
    for (const back of [7, 13, 20, 28]) {
      const f = site.frame(-32 * site.scale, side, back),
        t = site.index(-59 * site.scale);
      if (site.add(signs[side > 0 ? 1 : 0], f.x, f.z, Math.atan2(c.x[t] - f.x, c.z[t] - f.z), 1.45, undefined, 0))
        break;
    }
  const board = prop('billboard', { animate: true, width: 15, height: 4.4, pattern: 'roundel', colorA: '#647ba5', colorB: '#ffcc9e' }, 0.75, 6.1, 300, 7.6);
  const straights = [...lapStraights(c), { start: c.startStraightEnd - c.straights[0], length: c.straights[0] }];
  for (const gap of straights.filter(g => g.length >= 40 * site.scale).slice(0, 3)) {
    const d = gap.start + gap.length * 0.7, i = site.index(d - Math.min(gap.length * 0.6, 38 * site.scale));
    billboard: for (const side of [outward, -outward]) for (const back of [10, 18, 28, 41]) {
      const f = site.frame(d, side, back);
      if (site.add(board, f.x, f.z, Math.atan2(c.x[i] - f.x, c.z[i] - f.z), 1, undefined, 0)) break billboard;
    }
  }
  // Sequential chevron panels follow the outer radius of the banked hairpins.
  const arrows = [-1, 1].map(dir => prop('neon-sign', { pattern: dir < 0 ? 'left' : 'right',
    color: '#ffae64', animate: false }, 1, 10.5, 148, 5.2));
  for (const bend of c.pieces.filter(p => p.kind === 'hairpin')) {
    for (const fraction of [0.38, 0.66, 0.89]) {
      const d = bend.from + fraction * (bend.to - bend.from), target = site.index(d - 19 * site.scale);
      for (const back of [5.4, 9, 16]) {
        const f = site.frame(d, -bend.dir, back);
        const yaw = Math.atan2(c.x[target] - f.x, c.z[target] - f.z);
        if (site.add(arrows[bend.dir > 0 ? 1 : 0], f.x, f.z, yaw, 0.9, undefined, 0)) break;
      }
    }
  }
  const mast = prop('light-mast', {}, 2.75, 12.4, 220);
  for (let k = 0, d = 0; d < c.lap; k++, d += range(r, 45, 61) * Math.sqrt(site.scale)) {
    for (const side of [outward, -outward]) {
      for (const back of [4.8, 8, 14, 22, 37]) {
        const f = site.frame(d, side, back);
        if (site.add(mast, f.x, f.z, f.yaw, 1, undefined, 0)) break;
      }
    }
    if (k % 3 === 0) {
      const target = site.index(d - 23 * site.scale),
        side = k % 2 ? -outward : outward;
      for (const back of [6, 12, 20, 32, 44]) {
        const f = site.frame(d + 7, side, back);
        if (
          site.add(signs[(k / 3) % 2], f.x, f.z, Math.atan2(c.x[target] - f.x, c.z[target] - f.z), 1.15, undefined, 0)
        )
          break;
      }
    }
  }
  // Buildings follow the course perimeter in districts. Shorter foreground blocks reveal the upper crowns.
  for (let d = 0; d < c.lap; d += range(r, 42, 60)) {
    for (const distance of [range(r, 81, 124), range(r, 136, 177)]) {
      const f = site.frame(d, outward, distance);
      site.add(
        pick(r, towers),
        f.x,
        f.z,
        (Math.round((f.yaw * 4) / Math.PI) * Math.PI) / 4,
        range(r, 1.05, 1.3),
        undefined,
        distance > 130 ? 2 : 1,
      );
    }
  }
  const xRadius = Math.max(...c.x.map(Math.abs)) + 330,
    zRadius = Math.max(...c.z.map(Math.abs)) + 330;
  const districts = Math.ceil((Math.PI * (xRadius + zRadius)) / 194);
  for (let i = 0; i < districts; i++) {
    const angle = ((i + r() * 0.25) * 2 * Math.PI) / districts;
    site.add(
      pick(r, skyline),
      xRadius * Math.cos(angle),
      zRadius * Math.sin(angle),
      Math.PI / 2 - angle,
      range(r, 0.95, 1.28),
      undefined,
      2,
    );
  }
}
