import { lapStraights } from './scenery-landmarks';
import { BEACH, type Shore } from '../src/world/coast';
import type { TrackCrossing } from '../src/seams/track';
import { pick, range, type Rng } from './rng';
import { prop, type Site } from './scenery-site';

/** A tall prop is inland only if the lap itself lies between its footprint and the open sea.
 * Bin the seaward outline once because the paddock may try many sites on a folded track. */
export function coastalSite(site: Site, shore: Shore) {
  const { c } = site, cell = 4;
  const minX = Math.min(...c.x), maxX = Math.max(...c.x);
  const bins = Math.ceil((maxX - minX) / cell) + 1;
  const south = new Float64Array(bins).fill(-Infinity);
  const north = new Float64Array(bins).fill(Infinity);
  for (let i = 0; i < c.count; i++) {
    const bin = Math.floor((c.x[i] - minX) / cell);
    south[bin] = Math.max(south[bin], c.z[i]);
    north[bin] = Math.min(north[bin], c.z[i]);
  }
  return {
    ...shore,
    inland(x: number, z: number, radius: number) {
      for (let i = Math.floor((x - radius - minX) / cell); i <= Math.floor((x + radius - minX) / cell); i++) {
        if (i < 0 || i >= bins || z + radius > south[i] || z - radius < north[i]) return false;
      }
      return true;
    },
  };
}

export function beach(site: Site, shore: ReturnType<typeof coastalSite>, r: Rng, crossings: readonly TrackCrossing[], lightX: number) {
  const { c } = site;
  const palms = ['cluster', 'fan', 'coconut', 'coconut'].map((kind, k) => {
    const height = [11, 7, 13, 9][k];
    return prop('palm', { kind, height, seed: 11 + k }, height * 0.58, height, 220);
  });
  const huts = ['#4da99b', '#e48862', '#76a9cd'].map((color) => prop('beach-hut', { color }, 4.5, 4.5, 580));
  const guard = prop('beach-hut', { kind: 'lifeguard', color: '#e88e62' }, 6.6, 8.7, 770);
  const pierLength = 40;
  const pier = prop('boardwalk', { length: pierLength }, 2.3, 2.3, 680);
  const sail = ['#f87951', '#44aabe', '#f0ae38'].map((color) =>
    prop('boat', { kind: 'sailboat', color }, 4.7, 9.5, 200),
  );
  const motor = prop('boat', { kind: 'motorboat', color: '#439998' }, 4.7, 2.4, 230);
  const rocks = [3, 7].map((seed) => prop('surf-rock', { seed }, 4.3, 2.6, 72));
  const grass = prop('dune-grass', { seed: 8 }, 1.1, 1.2, 80);
  const parasols = ['#ed634e', '#379eaa', '#edb239'].map((color) => prop('beach-set', { color }, 3, 3.4, 225));
  const xmin = Math.min(...c.x),
    xmax = Math.max(...c.x);
  const back = lapStraights(c)[0];
  const coastalX = c.x[site.index(back.start + back.length * 0.69)];
  let harbourX = coastalX, pierZ = shore.shoreZ(coastalX) + 0.2;
  for (const offset of [0, 12, -12, 26, -26, 45, -45, 78, -78]) {
    harbourX = coastalX + offset;
    pierZ = shore.shoreZ(harbourX) + 0.2;
    const piles = Array.from({ length: 12 }, (_, i) => ({ x: harbourX, z: pierZ - 1.5 + i * 3.8, radius: 2.8 }));
    if (site.add(pier, harbourX, pierZ, 0, 1, piles, 0)) break;
  }
  // Two short boardwalks follow the beach at water level. Test the whole deck against
  // the shoreline so a straight section cannot cut through a curving cliff or cross a cove.
  const deckLength = 22, deck = prop('boardwalk', { length: deckLength }, 2.3, 2.3, 656);
  for (const side of [-1, 1]) for (const shift of [7, 14, 23, 35]) {
    const x = harbourX + side * shift, z = shore.shoreZ(x) + 0.2;
    const dx = side * deckLength, dz = shore.shoreZ(x + dx) - shore.shoreZ(x);
    const yaw = Math.atan2(dx, dz);
    const feet = Array.from({ length: 9 }, (_, i) => {
      const d = -1.4 + i * (deckLength + 1.4) / 8;
      return { x: x + d * Math.sin(yaw), z: z + d * Math.cos(yaw), radius: 2.8 };
    });
    if (feet.every(q => Math.abs(shore.seaward(q.x, q.z)) < 2.2) && site.add(deck, x, z, yaw, 1, feet, 0)) break;
  }
  const buoy = prop('buoy', {}, 1.1, 2.55, 58);
  for (let k = -4; k <= 4; k++) {
    const x = harbourX + k * 14, z = shore.shoreZ(x) + 17 + 4 * Math.cos(k * 0.7);
    site.add(buoy, x, z, 0, 1.25, undefined, 0);
  }
  for (let i = 0; i < 22; i++) {
    const x = lightX + range(r, -24, 24),
      z = shore.shoreZ(x) + range(r, -6, 12);
    site.add(pick(r, rocks), x, z, r() * 6.28, range(r, 1.2, 2.4));
  }
  for (const [side, z, boat] of [
    [1, 27, motor],
    [-1, 34, sail[0]],
  ] as const) {
    const x = harbourX + side * 5.2;
    const hull = [-2, 0, 2.7].map((d) => ({ x, z: pierZ + z + d, radius: 1.8 }));
    site.add(boat, x, pierZ + z, 0, 1.08, hull, 0);
  }
  guardSite: for (const shift of [14, -14, 26, -26, 42, -42, 72, -72, 99]) {
    const x = harbourX + shift;
    for (const depth of [4, 5]) {
      if (site.add(guard, x, shore.shoreZ(x) - depth, 0.25, 0.74, undefined, 0)) break guardSite;
    }
  }
  for (let x = xmin - 65; x <= xmax + 65; x += range(r, 31, 47)) {
    if (Math.abs(x - harbourX) > 36 && r() < 0.65) {
      site.add(pick(r, sail), x, shore.shoreZ(x) + range(r, 38, 86), range(r, -2.9, 2.9), range(r, 1.1, 1.55));
    }
    if (shore.seaward(x, shore.shoreZ(x) - 6) > -5) continue;
    site.add(
      pick(r, huts),
      x,
      shore.shoreZ(x) - range(r, BEACH * 0.22, BEACH * 0.3),
      range(r, -0.35, 0.35),
      range(r, 0.73, 0.9),
    );
    for (let j = 0; j < 3; j++) {
      const px = x + range(r, -12, 12);
      site.add(pick(r, parasols), px, shore.shoreZ(px) - range(r, 2.6, 5.2), r() * 6.28, range(r, 0.85, 1.2));
    }
    if (r() < 0.45) site.add(pick(r, rocks), x, shore.shoreZ(x) + range(r, -2, 7), r() * 6.28, range(r, 0.8, 1.55));
  }
  // The bridge lagoon is raised above the open sea. Keep sea oats and their sand
  // mounds off the water, including the sloping shoreline on the coarser phone terrain.
  const lagoons = crossings.map(({ x, z, upper }) => ({
    x, z, radius: ((upper.to - upper.from + c.lap) % c.lap) / 2 + 6 + 20,
  }));
  const dryBank = (x: number, z: number, radius: number) =>
    lagoons.every(pool => Math.hypot(pool.x - x, pool.z - z) > pool.radius + radius);

  // Moor the pedal boats just inside the lagoon's fully submerged contour. The two hulls
  // are separated even when a narrow loop has room for only one small patch of open water.
  const berths: { x: number; z: number }[] = [];
  const pedalos = ['#dc593f', '#f4af32'].map(color => prop('boat', { kind: 'pedalo', color }, 2.25, 2.2, 300));
  for (let k = 0; k < 96 && berths.length < 2; k++) for (const side of [-1, 1]) {
    const f = site.frame(c.lap * k / 96, side, 76);
    if (site.wallClearance(f.x, f.z) < 69 || !site.inLoop(f.x, f.z) || !dryBank(f.x, f.z, 3)) continue;
    if (berths.some(p => Math.hypot(p.x - f.x, p.z - f.z) < 11)) continue;
    if (site.add(pedalos[berths.length], f.x, f.z, f.yaw + 0.55, 1.2, undefined, 0)) { berths.push(f); break; }
  }
  // Narrow islands sometimes have two small coves instead of a broad central lagoon.
  // Find their deepest points before falling back to the raised water under a bridge.
  if (berths.length < 2 && !lagoons.length) {
    const candidates = [];
    const minZ = Math.min(...c.z), maxZ = Math.max(...c.z);
    for (let x = xmin + 7; x < xmax; x += 7) for (let z = minZ + 7; z < maxZ; z += 7) {
      if (!site.inLoop(x, z)) continue;
      const depth = site.wallClearance(x, z);
      if (depth >= 57) candidates.push({ x, z, depth });
    }
    for (const { x, z } of candidates.sort((a, b) => b.depth - a.depth)) {
      if (berths.some(p => Math.hypot(p.x - x, p.z - z) < 8)) continue;
      if (site.add(pedalos[berths.length], x, z, berths.length - 0.6, 0.92, undefined, 0)) berths.push({ x, z });
      if (berths.length === 2) break;
    }
  }
  // On folded islands the open water can be confined to the raised basin around the crossing.
  for (const pool of lagoons) for (let k = 0; k < 64 && berths.length < 2; k++) {
    const a = k * 2.4, radius = (pool.radius - 20) * [0.67, 0.74, 0.55][k % 3];
    const x = pool.x + radius * Math.cos(a), z = pool.z + radius * Math.sin(a);
    if (site.wallClearance(x, z) < 4.8 || berths.some(p => Math.hypot(p.x - x, p.z - z) < 6.5)) continue;
    if (site.add(pedalos[berths.length], x, z, a, 1.06, undefined, 0)) berths.push({ x, z });
  }

  if (berths.length === 1 && lagoons.length) {
    const berth = berths[0];
    for (const pool of lagoons) {
      const inward = Math.atan2(pool.z - berth.z, pool.x - berth.x);
      let paired = false;
      for (const offset of [0, 0.52, -0.52, 1.05, -1.05, 1.57, -1.57, 2.1, -2.1]) {
        const a = inward + offset, x = berth.x + 6.4 * Math.cos(a), z = berth.z + 6.4 * Math.sin(a);
        if (Math.hypot(x - pool.x, z - pool.z) >= pool.radius - 24) continue;
        if (site.add(pedalos[1], x, z, a - 0.4, 0.96, undefined, 0)) { paired = true; break; }
      }
      if (paired) break;
    }
  }

  // Short beachfronts beside the inland legs. Keep each collection on one dry bank
  // and give the large props the outside of the turn before filling the dunes with palms.
  const net = prop('beach-set', { kind: 'volley net', color: '#cf6244' }, 1.8, 3.2, 350, 5.9);
  const rack = prop('beach-set', { kind: 'board rack', color: '#287ea1' }, 0.85, 4.1, 220, 2.9);
  for (const [i, bend] of c.pieces.entries()) {
    const d = bend.from - 18;
    if (shore.seaward(c.x[site.index(d)], c.z[site.index(d)]) > -38) continue;
    const club = [i % 3 === 0 ? guard : huts[i % huts.length], i % 2 ? net : rack,
      parasols[i % 3], parasols[(i + 1) % 3]];
    for (const [j, p] of club.entries()) {
      const station = d + [-3, 14, 22, 30][j];
      beachSite: for (const side of [-bend.dir, bend.dir]) for (const back of [10, 16, 23, 31]) {
        const f = site.frame(station, side, back), radius = Math.hypot(p.halfLength, p.radius);
        if (shore.seaward(f.x, f.z) > -radius - 6 || !dryBank(f.x, f.z, radius) ||
          (site.inLoop(f.x, f.z) && site.wallClearance(f.x, f.z) > 34 - radius)) continue;
        if (site.add(p, f.x, f.z, f.yaw + 0.24, p === guard ? 0.94 : 1.14, undefined, 0)) break beachSite;
      }
    }
  }
  // Plant small groves on the inland approaches and exits. At the apex the
  // inside sightline must stay open; deep infield sand can be below the lagoon.
  for (const bend of c.pieces) {
    for (const d of [bend.to + 12, bend.from - 15]) {
      let count = 0;
      for (const side of [-bend.dir, bend.dir]) {
        for (let k = 0; k < 10 && count < 3; k++) {
          const f = site.frame(d + range(r, -14, 12), side, range(r, 12, 32));
          if (!shore.inland(f.x, f.z, 7) || shore.seaward(f.x, f.z) > -9) continue;
          if (site.add(pick(r, palms), f.x, f.z, r() * 6.28, range(r, 0.8, 1.16), undefined, 0)) count++;
        }
        if (count) break;
      }
      if (count >= 2) break;
    }
  }
  // Sea oats and low sand hummocks leave the water visible. Group palms in distinct groves
  // with long open stretches between them, including openings beside the boardwalk.
  const dune = prop('dune-grass', { drift: true, seed: 8 }, 5.1, 1.8, 80);
  for (let d = 0; d < c.lap; d += range(r, 9, 16)) for (const side of [-1, 1]) {
    const f = site.frame(d, side, range(r, 6, 23));
    if (shore.seaward(f.x, f.z) < -3 && dryBank(f.x, f.z, dune.radius * 1.35)) {
      site.add(dune, f.x, f.z, f.yaw + range(r, -0.6, 0.6), range(r, 0.8, 1.35));
      for (let j = 0; j < 4; j++) {
        const x = f.x + range(r, -11, 11), z = f.z + range(r, -7, 7);
        if (shore.seaward(x, z) < -2 && dryBank(x, z, grass.radius * 1.8)) site.add(grass, x, z, f.yaw, range(r, 1.05, 1.8));
      }
    }
  }
  const canopy = prop('tree', { kind: 'copse', height: 11, leafColor: '#517e64', seed: 14 }, 9.5, 11, 252);
  // A few copses on the island's interior; the dunes on either shore stay low.
  for (let x = xmin; x < xmax; x += range(r, 18, 32)) {
    const z = (shore.northZ(x) + shore.shoreZ(x)) / 2 + range(r, -18, 18);
    if (shore.inland(x, z, 12)) site.add(canopy, x, z, r() * 6.28, range(r, 0.9, 1.2));
  }
}
