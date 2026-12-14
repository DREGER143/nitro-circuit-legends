import { pick, range, type Rng } from './rng';
import { prop, Site, type Prop } from './scenery-site';

/** Last intersection of a ray from the centre of the map with the outer envelope
 * of the lap. Follows elongated courses without folding back into a hairpin. */
function skyline(site: Site, angle: number, distance: number) {
  const dx = Math.cos(angle), dz = Math.sin(angle), { c } = site;
  let reach = 0;
  for (let i = 0; i < c.count; i += 4) {
    const along = c.x[i] * dx + c.z[i] * dz, across = c.z[i] * dx - c.x[i] * dz;
    const d2 = distance * distance - across * across;
    if (d2 > 0) reach = Math.max(reach, along + Math.sqrt(d2));
  }
  return { x: reach * dx, z: reach * dz };
}
const TAU = Math.PI * 2;
function variation(r: Rng) { return range(r, 0.81, 1.29); }
const tree = (kind: string, height: number, leafColor: string, seed: number, spread: number, tris = 168) =>
  prop('tree', { kind, height, leafColor, seed }, height * spread, height, tris);
const crowns = [tree('broadleaf', 9, '#608549', 9, 0.53), tree('broadleaf', 13, '#7c994f', 24, 0.53),
  tree('conifer', 12, '#3c7056', 37, 0.34, 110), tree('poplar', 12, '#759742', 6, 0.23), tree('bush', 2, '#8eaa52', 19, 0.72, 80)];
const woods = ['#416d4b', '#597a44', '#436d55'].map((color, i) =>
  tree('woodland', 16, color, 17 + i * 19, 0.63, 50));
const copses = ['#658647', '#47764e', '#82914d'].map((color, i) => tree('copse', 14, color, 23 + i * 11, 0.86, 252));
const profiles: Array<[string, number, number, string]> = [
  ['ridge', 148, 31, '#a26351'], ['mesa', 103, 55, '#b36d48'], ['butte', 52, 67, '#af6950'],
  ['ridge', 132, 47, '#ae6e59'], ['mesa', 83, 39, '#c47e51'], ['butte', 38, 43, '#ba7550'],
];
// Extend the lowest rock ring through the hillside across the full footprint of a distant mesa.
const mesas = profiles.map(([kind, width, height, rock], k) => prop('mesa', { kind, width, height, rock, distant: true, embed: Math.min(30, Math.ceil(width * 0.3)), seed: 21 + k * 17 }, width * 0.66, height, 285));
const foothills = [31, 47, 64].map((width, k) => prop('mesa', { kind: k === 0 ? 'butte' : 'ridge', width,
  height: [19, 21, 15][k], embed: 3 + k, rock: '#ac6846', distant: k === 2, seed: 39 + k * 7 }, width * 0.66, 21, k === 2 ? 285 : 1980));
const spires = [11, 20, 33].map((height, k) => prop('rock-spire', { height, seed: 12 + k * 19 }, height * 0.4, height, 516));
const stones = [2.2, 4, 5.8].map((size, k) => prop('boulder', { size, seed: [1, 5, 34][k], rock: ['#bf8c64', '#ac7655', '#a36649'][k] }, size * 0.88, size * 0.72, 180));
const cacti = ['saguaro', 'barrel', 'prickly'].map((kind, k) => {
  const height = [5.6, 1.15, 2][k];
  return prop('cactus', { kind, height, seed: [1, 13, 31][k] }, height * 0.5, height, 210);
});
const scrub = prop('desert-shrub', { size: 2.3, seed: 4 }, 1.65, 1.6, 90);

const yucca = prop('desert-shrub', { kind: 'yucca', size: 3, seed: 12 }, 2.3, 1.65, 36);
const scree = prop('boulder', { kind: 'scree', size: 5.5, rock: '#b88967', seed: 9 }, 5.5, 1.25, 65);
const washes = [5, 6].map((size, i) =>
  prop('boulder', { kind: 'wash', size, seed: 32 + i * 11 }, size * 0.36, 0.45, 204, size));
type Band = 0 | 1 | 2;

function place(site: Site, r: Rng, p: Prop, x: number, z: number, size: number, band?: Band, yaw = r() * TAU) {
  return site.add(p, x, z, yaw, size, undefined, band);
}

/** Scanline intersections give pairs of infield boundaries, including on folded loops. */
function infieldClusters(site: Site, r: Rng, desert: boolean) {
  const { c } = site;
  const low = Math.min(...c.z), high = Math.max(...c.z);
  const sites: { x: number; z: number; clearance: number }[] = [];
  for (let z = low + 17; z < high; z += 34) {
    const cuts: number[] = [];
    for (let i = 0, j = c.count - 1; i < c.count; j = i++) {
      if ((c.z[i] > z) !== (c.z[j] > z)) cuts.push(c.x[i] + (c.x[j] - c.x[i]) * (z - c.z[i]) / (c.z[j] - c.z[i]));
    }
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k += 2) for (let x = cuts[k] + 21; x < cuts[k + 1]; x += 35) {
      let nearest = Infinity;
      for (let i = 0; i < c.count; i += 4) nearest = Math.min(nearest, (c.x[i] - x) ** 2 + (c.z[i] - z) ** 2);
      if (nearest > 35 ** 2) sites.push({ x, z, clearance: Math.sqrt(nearest) + 16 * r() });
    }
  }
  sites.sort((a, b) => b.clearance - a.clearance);
  const groves: typeof sites = [];
  for (const anchor of sites) {
    if (groves.some(g => Math.hypot(g.x - anchor.x, g.z - anchor.z) < 92)) continue;
    groves.push(anchor);
    if (desert) {
      const yaw = r() * TAU, size = Math.sqrt(site.scale) * variation(r);
      const bench = pick(r, foothills);
      place(site, r, bench, anchor.x, anchor.z, size, undefined, yaw);
      for (let j = 0; j < 16; j++) {
        const u = range(r, -53, 53) * size, v = range(r, -24, 24) * size;
        const p = j < 2 ? pick(r, spires) : j % 3 ? scree : yucca;
        place(site, r, p, anchor.x + u * Math.cos(yaw) - v * Math.sin(yaw),
          anchor.z + u * Math.sin(yaw) + v * Math.cos(yaw), range(r, 1.1, 1.85));
      }
      continue;
    }
    const species = pick(r, [...woods, ...copses, ...crowns.slice(0, 4)]), yaw = r() * TAU;
    place(site, r, species, anchor.x, anchor.z, range(r, 1.05, 1.23), 0);
    for (let j = 0; j < 34; j++) {
      const u = (r() + r() - 1) * 54, v = (r() + r() - 1) * 28;
      const p = j % 3 ? species : pick(r, crowns);
      place(site, r, p, anchor.x + u * Math.cos(yaw) - v * Math.sin(yaw),
        anchor.z + v * Math.cos(yaw) + u * Math.sin(yaw), variation(r) * Math.sqrt(site.scale), j < 2 ? 0 : 1);
    }
  }
}

function woodland(site: Site, r: Rng, phase: number) {
  const { c } = site;
  // Grow coherent stands from irregular parcels. The long and short axes run
  // across hills as well as along them. Clear aspects have no stand behind them.
  const distantScale = Math.sqrt(site.scale);
  const parcels = Math.round(6 + c.lap / (340 * distantScale));
  for (let k = 0; k < parcels; k++) {
    const a = phase + (k + range(r, -0.28, 0.28)) * TAU / parcels;
    if (k % 5 === 3) continue;
    const { x, z } = skyline(site, a, range(r, 102, 244));
    const yaw = a + range(r, 0.55, 2.2), cos = Math.cos(yaw), sin = Math.sin(yaw);
    const length = range(r, 125, 215) * distantScale, width = range(r, 56, 99) * distantScale, dominant = pick(r, woods);
    const bend = range(r, -45, 45), height = distantScale * range(r, 1.02, 1.45);
    for (let j = 0; j < 190; j++) {
      const u = range(r, -1, 1), v = range(r, -1, 1);
      if (u * u + v * v > 1) continue;
      const along = u * length, across = v * width + bend * Math.sin(u * 3);
      const px = x + cos * along - sin * across, pz = z + sin * along + cos * across;
      const p = j % 7 === 0 ? pick(r, copses) : j % 8 === 0 ? crowns[2] : j % 5 === 0 ? pick(r, woods) : dominant;
      place(site, r, p, px, pz, height * range(r, 0.8, 1.24));
    }
  }
}

function desertFloor(site: Site, r: Rng) {
  const { c } = site, groups = Math.ceil(c.lap / 19);
  const phase = r() * TAU;
  const cover = [scree, yucca, scrub, stones[0], yucca, scrub, scree, yucca];
  for (let k = 0; k < groups; k++) {
    const d = (k + r() * 0.65) * c.lap / groups;
    const side = (k + Math.floor(phase)) % 2 ? -1 : 1;
    const back = range(r, 5.5, 14);
    const f = site.frame(d, side, back);
    if (k % 3 !== 1) place(site, r, pick(r, washes), f.x, f.z, variation(r), 0, f.yaw + range(r, -0.85, 0.85));
    for (let j = 0; j < 8; j++) {
      const q = site.frame(d + range(r, -12, 13), side, back + range(r, -3, 10));
      const p = cover[j];
      place(site, r, p, q.x, q.z, range(r, 0.78, 1.36) * Math.sqrt(site.scale));
    }
  }
}

const brush = ['#727f48', '#56794d', '#93956c', '#a69b75'].map((foliage, i) =>
  prop('desert-shrub', { kind: 'brush', size: 3, foliage, seed: 3 + i * 11 }, 2.1, 2.2, 32));

/** Low thickets spread in drifts between the taller groves or rock formations.
 * Each bank follows a stretch of verge, then tapers away, leaving gaps between banks. */
function brushBanks(site: Site, desert: boolean, r: Rng) {
  const { c, scale } = site;
  const groups = Math.ceil(c.lap / 46);
  for (const side of [-1, 1]) for (let k = 0; k < groups; k++) {
    const d = (k + r()) * c.lap / groups;
    const setback = range(r, 12, 81), length = range(r, 16, 38), depth = range(r, 7, 22);
    const species = brush[(desert ? 2 : 0) + (r() < 0.5 ? 0 : 1)];
    const size = range(r, 0.82, 1.32) * Math.sqrt(scale);
    const density = Math.ceil(11 * scale * c.lap / (c.lap + 700));
    for (let j = 0; j < density * 3; j++) {
      const u = range(r, -1, 1), v = range(r, -1, 1);
      if (u * u + v * v > 1) continue;
      const f = site.frame(d + u * length, side, setback + depth * (v + 0.5 * u));
      place(site, r, species, f.x, f.z, size * range(r, 0.65, 1.5));
    }
  }
}

export function landscape(site: Site, desert: boolean, r: Rng) {
  const { c } = site, phase = r() * TAU;
  if (desert) {
    desertFloor(site, r);
    infieldClusters(site, r, true);
    for (let layer = 0; layer < 2; layer++) {
      const count = Math.round(12 + c.lap / 195) + 3 * layer;
      for (let k = 0; k < count; k++) {
        const a = phase + (k + layer * 0.47 + r() * 0.32) * TAU / count;
        const d = (layer ? range(r, 254, 344) : range(r, 129, 192)) * Math.sqrt(site.scale);
        const { x, z } = skyline(site, a, d);
        const p = layer ? pick(r, mesas.slice(0, 4)) : pick(r, mesas);
        place(site, r, p, x, z, variation(r) * Math.sqrt(site.scale), 2, Math.PI / 2 - a + range(r, -0.55, 0.55));
      }
    }
    for (const p of c.pieces) {
      const d = p.apex, outside = -Math.sign(c.curvature[site.index(d)] || p.dir);
      const bench = pick(r, foothills);
      for (const setback of [49, 64, 81]) {
        const f = site.frame(d, outside, setback);
        if (place(site, r, bench, f.x, f.z, variation(r), undefined, f.yaw + range(r, -0.47, 0.47))) break;
      }
    }
  } else {
    infieldClusters(site, r, false);
    woodland(site, r, phase);
  }
  // Isolated thickets between the larger masses; leave meadow and bare desert between groups.
  const groups = Math.ceil(c.lap / (desert ? 22 : 27));
  const sections = Array.from({ length: groups }, (_, k) => k);
  for (let k = groups - 1; k > 0; k--) {
    const j = Math.floor(r() * (k + 1));
    [sections[k], sections[j]] = [sections[j], sections[k]];
  }
  for (const section of sections) {
    const d = (section + r()) * c.lap / groups, side = r() < 0.5 ? -1 : 1;
    const setback = range(r, 16, desert ? 108 : 85);
    const { x, z, yaw } = site.frame(d, side, setback);
    const dominant = desert ? pick(r, [scree, yucca, cacti[0], cacti[2], stones[1]]) : pick(r, [...crowns, ...woods]);
    const formation = desert && r() < 0.23;
    const fringe = pick(r, [crowns[4], crowns[1], woods[1]]);
    for (let j = 0; j < 19; j++) {
      const u = (r() + r() - 1) * 32, v = (r() + r() - 1) * 18;
      const px = x + u * Math.cos(yaw) + v * Math.sin(yaw), pz = z - u * Math.sin(yaw) + v * Math.cos(yaw);
      const p = formation && j < 2 ? pick(r, spires) : j % 3 ? dominant : desert ? pick(r, [scree, yucca, ...cacti, scrub]) : fringe;
      place(site, r, p, px, pz, variation(r) * Math.sqrt(site.scale));
    }
  }
  brushBanks(site, desert, r);
}
