import type { Shore } from '../src/world/coast';
import type { Environment } from '../src/seams/ids';
import type { CentreLine } from './centre';
import { round2 } from './edges';
import { prop, type Site } from './scenery-site';

export function lapStraights(c: CentreLine) {
  return c.pieces.slice(1).map((next, k) => ({
    start: c.pieces[k].to, length: next.from - c.pieces[k].to,
  })).sort((a, b) => b.length - a.length);
}

/** Silhouette a landmark beyond a bend, looking along the tangent the driver is leaving.
 * A folded course can have another stretch of road in that direction. Walk past it until
 * the whole foundation fits, keeping the same apparent bearing from the approach. */
export function bendVista(site: Site, asset: ReturnType<typeof prop>, distance: number, bearing: number, size: number) {
  const i = site.index(distance), { c, e } = site, rx = e.rightX[i], rz = e.rightZ[i];
  for (let ahead = 58 * site.scale; ahead < 530 * site.scale; ahead += 7 * site.scale) {
    const x = c.x[i] + (rz + rx * bearing) * ahead, z = c.z[i] + (-rx + rz * bearing) * ahead;
    if (site.wallClearance(x, z) < asset.radius * size + 9) continue;
    if (site.add(asset, x, z, Math.atan2(-rz, rx), size, undefined, 0)) return true;
  }
  return false;
}

type Gateway = 'bridge-banner' | 'rope-bridge' | 'pier-gate' | 'holo-ring' | 'light-gate';
/** Width and depth of one foundation outside the clear span, then worst mesh cost. */
const piers: Record<Gateway, [number, number, number]> = {
  'bridge-banner': [3.4, 4.6, 984], 'rope-bridge': [5.65, 5.3, 1932], 'pier-gate': [2.5, 4, 936],
  'holo-ring': [4.8, 2.8, 1168], 'light-gate': [0.94, 0.94, 132],
};

function gateway(site: Site, d: number, id: Gateway) {
  const { c, e } = site;
  d = (d % c.lap + c.lap) % c.lap;
  // In a constrained layout the start gantry can sit between two tunnel ribs.
  const gridDepth = id === 'light-gate' ? 2.25 * Math.sqrt(site.scale) : 8 * site.scale;
  if (Math.min(d, c.lap - d) < gridDepth) return;
  const i = site.index(d);
  const [width, depth, cost] = piers[id];
  if (!site.overheadClear(d, depth / 2) || Math.abs(c.curvature[i]) > 0.00001) return;
  const span = round2(e.wallLeft[i] + e.wallRight[i] + 6);
  if (span > 44 || span < (id === 'rope-bridge' ? 16 : 14)) return;
  const shift = (e.wallRight[i] - e.wallLeft[i]) / 2, rx = e.rightX[i], rz = e.rightZ[i];
  const delta = d - Math.round(d / c.step) * c.step;
  const x = c.x[i] + rx * shift + rz * delta, z = c.z[i] + rz * shift - rx * delta;
  const feet = [];
  // Tile each foundation with small enclosing discs to check the full footprint on both arms of a folded lap.
  const nx = Math.ceil(width / 1.5), nz = Math.ceil(depth / 1.5);
  for (const side of [-1, 1]) for (let u = 0; u < nx; u++) for (let v = 0; v < nz; v++) {
    const across = side * (span / 2 + width * (u + 0.5) / nx), along = depth * ((v + 0.5) / nz - 0.5);
    feet.push({ x: x + across * rx + along * rz, z: z + across * rz - along * rx, radius: Math.hypot(width / nx, depth / nz) / 2 });
  }
  if (!site.feetClear(feet)) return;
  const p = prop(id, { span, clearance: round2(9.3 * site.scale) }, 0, 18, cost);
  return { p, x, z, yaw: Math.atan2(-rz, rx), feet };
}

function crossing(site: Site, id: Gateway, gaps: ReturnType<typeof lapStraights>) {
  for (const gap of gaps) {
    const limit = gap.length - 4;
    if (limit < 4) continue;
    if (id === 'light-gate') {
      for (const spacing of [7, 6.5, 6]) for (let n = 10; n >= 8; n--) {
        const run = spacing * (n - 1);
        for (let offset = limit - run; offset >= 3; offset -= 1) {
          if (!site.overheadClear(gap.start + offset + run / 2, run / 2 + 0.47)) continue;
          const rows = Array.from({ length: n }, (_, k) => gateway(site, gap.start + offset + k * spacing, id));
          if (!rows.every(row => row !== undefined)) continue;
          for (const row of rows) site.add(row.p, row.x, row.z, row.yaw, 1, row.feet, 0);
          return gap;
        }
      }
    } else {
      for (let offset = limit; offset >= 3; offset -= 2) {
        const row = gateway(site, gap.start + offset, id);
        if (row && site.add(row.p, row.x, row.z, row.yaw, 1, row.feet, 0)) return gap;
      }
    }
  }
}

type Straight = ReturnType<typeof lapStraights>[number];

/** Judge a whole approach. A prop directly ahead for one frame can be behind the driver
 * a second later on a hairpin. Measure the worst bearing over the last few seconds. */
function approach(site: Site, straight: Straight, x: number, z: number) {
  const { c, e } = site;
  const end = straight.start + straight.length;
  let score = Infinity;
  for (const seconds of [1, 2, 3, 4]) {
    const i = site.index(end - Math.min(0.95 * straight.length, seconds * 24 * site.scale));
    const dx = x - c.x[i], dz = z - c.z[i], dist = Math.hypot(dx, dz);
    const ahead = (dx * e.rightZ[i] - dz * e.rightX[i]) / Math.max(1, dist);
    score = Math.min(score, 200 * ahead - 0.13 * dist / site.scale);
  }
  return score;
}

const gridAssets = {
  circuit: prop('big-wheel', {}, 5.6, 40, 2552, 19.4),
  coast: prop('lighthouse', { headland: true }, 14, 34, 904),
  canyon: prop('mesa', { kind: 'butte', distant: true, width: 44, height: 32, embed: 2, seed: 13 }, 26, 32, 335),
  neon: prop('holo-ring', { span: 19, clearance: 8 }, 2, 25, 1168, 16),
  alpine: prop('chalet', { kind: 'hotel', trim: '#23655e' }, 8.1, 14, 3200, 9.5),
  volcano: prop('steam-vent', { kind: 'cinder cone', animate: true }, 19, 31, 480),
};

/** Look down the grid tangent, with the landmark beside the driver's view of the bend.
 * Reserve the foundation first, before any incidental scenery competes for the site. */
export function gridLandmark(site: Site, environment: Environment, shore?: Shore) {
  const { c, e, scale } = site;
  const asset = gridAssets[environment];
  const firstSite = environment === 'circuit' ? 78 : 54;
  const baseSize = (environment === 'alpine' ? 1.5 : 1) * Math.sqrt(scale);
  const rx = e.rightX[0], rz = e.rightZ[0];
  const side = shore ? Math.sign(rz) : -c.pieces[0].dir;
  for (let ahead = firstSite * scale; ahead < c.lap + 180; ahead += 6 * scale) {
    for (const bearing of [0.8, 0.67, 0.54]) {
      const across = ahead * side * bearing;
      const dx = ahead * rz + across * rx, dz = -ahead * rx + across * rz;
      const x = c.x[0] + dx, z = c.z[0] + dz;
      // On a folded coast the next headland may push the beacon further offshore.
      const size = shore ? baseSize * Math.min(2.4, Math.max(1, ahead / (76 * scale))) : baseSize;
      if (shore && shore.seaward(x, z) < asset.radius * size + 2) continue;
      if (site.add(asset, x, z, Math.atan2(-dx, -dz), size, undefined, 0)) {
        site.protectGridView(x, z);
        return x;
      }
    }
  }
}

function besideStraight(site: Site, back: Straight, environment: Environment) {
  const p = environment === 'canyon' ? prop('mine-head', {}, 18.2, 27, 1152)
    : prop('neon-tower', { bakedNight: true, height: 62, color: '#52eee8', seed: 6 }, 20, 62, 660);
  const end = back.start + back.length;
  const i = site.index(end - Math.min(back.length * 0.7, 65 * site.scale));
  const sites = [];
  for (const side of [-1, 1]) for (let along = -20; along <= 88; along += 6) {
    for (const setback of [18, 28, 40, 54, 70, 90]) {
      const f = site.frame(end + along * site.scale, side, setback);
      sites.push({ ...f, score: approach(site, back, f.x, f.z),
        yaw: Math.atan2(site.c.x[i] - f.x, site.c.z[i] - f.z) });
    }
  }
  for (const f of sites.sort((a, b) => b.score - a.score)) {
    if (site.add(p, f.x, f.z, f.yaw, 1, undefined, 0)) return;
  }
}

export function landmarks(site: Site, environment: Environment) {
  const { c } = site, gaps = lapStraights(c), back = gaps[0];
  if (!back) return;
  const gridApproach = { start: c.pieces[c.pieces.length - 1].to, length: c.straights[0] };
  const available = [...gaps, gridApproach];
  if (environment === 'neon') {
    const tunnel = crossing(site, 'light-gate', available);
    const ring = crossing(site, 'holo-ring', [...available.filter(g => g !== tunnel), ...available.filter(g => g === tunnel)]);
    if (ring !== back) besideStraight(site, back, environment);
  } else {
    const gate = environment === 'circuit' ? 'bridge-banner' : environment === 'coast' ? 'pier-gate' : 'rope-bridge';
    crossing(site, gate, available);
    if (environment === 'canyon') besideStraight(site, back, environment);
  }
}
