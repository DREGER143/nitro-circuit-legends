// The ground around the track: flat where the race is, rising into the environment's relief further out (rolling
// hills for a park, a rim of banded slopes for a canyon), coloured in patches and strata. Drawn as a grid of tiles so the
// camera culls the far side; it receives shadows and casts none.
import type { BufferGeometry } from 'three';
import type { Track } from '../seams/track';
import type { Look } from './looks';
import { MeshBuilder, mixRgb, noise, rgb, type V3 } from './mesh';
import { BEACH, seaLevelOf, shoreOf } from './coast';

export interface Ground {
  tiles: BufferGeometry[];
  /** The sea (coast only), drawn lit, receiving no shadow. */
  sea: BufferGeometry[];
  /** Unlit (lava on a volcano): drawn with the unlit material, no shadow. */
  glow: BufferGeometry[];
  /** Ground height at a point, metres. */
  heightAt(x: number, z: number): number;
  /** Where a prop stands: the verge's height beside the barriers, the ground further out. */
  standAt(x: number, z: number): number;
  /** Distance from a point to the nearest barrier line (0 inside the walls), metres. */
  clearance(x: number, z: number): number;
  triangles: number;
}

const FLAT = 20;
/** On a coast, metres from the road's flat margin down to the infield lagoon's water. */
const LAGOON_SHORE = 45;

/** Smooth value noise in [0, 1]. */
function smoothNoise(x: number, z: number, seed: number): number {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = noise(xi, zi, seed), b = noise(xi + 1, zi, seed), c = noise(xi, zi + 1, seed), d = noise(xi + 1, zi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, z: number, seed: number): number {
  return smoothNoise(x, z, seed) * 0.55 + smoothNoise(x * 2.1, z * 2.1, seed + 1) * 0.3 + smoothNoise(x * 4.3, z * 4.3, seed + 2) * 0.15;
}

export function buildGround(track: Track, look: Look, options: { margin: number; tiles: number; cells: number }): Ground {
  const { data, count: n, x, z, y, bank, wallLeft, wallRight, rightX, rightZ } = track;
  const seed = data.seed % 10007;
  // Every second sample: position, widest wall, height and bank.
  const sx: number[] = [], sz: number[] = [], sw: number[] = [], sy: number[] = [], sb: number[] = [], srx: number[] = [], srz: number[] = [];
  let widest = 0;
  for (let i = 0; i < n; i += 2) {
    sx.push(x[i]); sz.push(z[i]); sw.push(Math.max(wallLeft[i], wallRight[i]) + 1.5); sy.push(y[i]); sb.push(bank[i]); srx.push(rightX[i]); srz.push(rightZ[i]);
  }
  // The same widest wall the generator used (every sample), so the shore lies where the scenery expects it.
  for (let i = 0; i < n; i++) widest = Math.max(widest, wallLeft[i], wallRight[i]);
  const shore = look.relief === 'coast' ? shoreOf(x, z, widest, data.seed) : null;
  const SEA_LEVEL = seaLevelOf(data);
  const lake = !!(look.ice || look.lava);
  let lowest = Infinity;
  for (let i = 0; i < n; i++) lowest = Math.min(lowest, y[i]);
  const lakeLevel = lowest - 2.2;
  /** Nearest sample, clearance beyond its widest wall, the banked road height carried out sideways, and the
   *  inverse-distance mean height of the track around the point (the base the far relief stands on). */
  const near = (px: number, pz: number) => {
    let best = Infinity, k = 0, wsum = 0, ysum = 0, low = Infinity;
    const surfaceOf = (q: number) => {
      const o = (px - sx[q]) * srx[q] + (pz - sz[q]) * srz[q];
      return sy[q] - Math.max(-sw[q] - 3, Math.min(sw[q] + 3, o)) * Math.tan(sb[q]);
    };
    for (let q = 0; q < sx.length; q++) {
      const dx = sx[q] - px, dz = sz[q] - pz, d2 = dx * dx + dz * dz;
      const w = 1 / ((d2 + 900) * (d2 + 900));
      wsum += w; ysum += w * sy[q];
      const c = Math.sqrt(d2) - sw[q];
      if (c < best) { best = c; k = q; }
      // Where two levels of road are near (a bridge), the ground follows the lower one.
      if (c < 4) low = Math.min(low, surfaceOf(q));
    }
    // On a steep bank the drawn ground stays well below the low verge (the skirt covers the step), so it never stands
    // above what the query reports where a car can go.
    const sink = 1.4 + 6 * Math.abs(Math.tan(sb[k]));
    return { c: Math.max(0, best), surface: Math.min(low, surfaceOf(k)) - sink + 0.7, base: ysum / wsum };
  };
  const clearance = (px: number, pz: number) => near(px, pz).c;
  const relief = (px: number, pz: number, c: number): number => {
    if (c < FLAT) return 0;
    const ramp = Math.min(1, (c - FLAT) / (look.relief === 'cliffs' ? 160 : 220));
    const shape = fbm(px / (look.relief === 'cliffs' ? 300 : 210), pz / (look.relief === 'cliffs' ? 300 : 210), seed);
    if (look.relief === 'cliffs') return Math.pow(ramp, 1.5) * look.reliefHeight * (0.3 + shape * 0.9);
    // Alpine: meadows by the road, then peaks rising all round (snow above the snow line).
    if (look.relief === 'mountains') { const peak = Math.min(1, Math.max(0, (c - 120) / 260)); return ramp * ramp * look.reliefHeight * 0.18 * (0.4 + shape) + Math.pow(peak, 1.4) * look.reliefHeight * (0.5 + shape * 1.1); }
    // Volcano: black slopes rising to the crater's rim all round, the track down in the caldera.
    if (look.relief === 'crater') { const rimAt = Math.min(1, Math.max(0, (c - 90) / 200)); return ramp * look.reliefHeight * 0.08 * shape + Math.pow(rimAt, 1.2) * look.reliefHeight * (0.75 + 0.35 * shape); }
    // A coast headland stays low inland, so the sea shows across it from the road.
    if (look.relief === 'coast') return ramp * ramp * look.reliefHeight * 0.25 * shape;
    // Hills and city: a rise toward a rim far out, so the horizon is a skyline of hills, not a flat line.
    const rim = Math.min(1, Math.max(0, (c - 260) / 220));
    return ramp * ramp * look.reliefHeight * (0.25 + shape) + rim * rim * look.reliefHeight * 1.6 * (0.4 + shape);
  };
  // Inside the track's loop (winding number not zero, so both lobes of a figure-eight), from a sparse outline.
  const ox: number[] = [], oz: number[] = [];
  for (let i = 0; i < n; i += 4) { ox.push(x[i]); oz.push(z[i]); }
  const inside = (px: number, pz: number): boolean => {
    let wind = 0;
    for (let k = 0; k < ox.length; k++) {
      const ax = ox[k], az = oz[k], bx = ox[(k + 1) % ox.length], bz = oz[(k + 1) % ox.length];
      const cross = (bx - ax) * (pz - az) - (px - ax) * (bz - az);
      if (az <= pz) { if (bz > pz && cross > 0) wind++; } else if (bz <= pz && cross < 0) wind--;
    }
    return wind !== 0;
  };
  const heightAt = (px: number, pz: number): number => {
    const { c, surface, base } = near(px, pz);
    // Under and beside the road the ground follows the banked road, 0.7 m down (the verge and its skirt cover it);
    // further out it blends to the relief standing on the track's mean height around.
    const t = Math.min(1, c / (FLAT + 30));
    const blend = t * t * (3 - 2 * t);
    // On a coast the island falls away from the road to low dunes a little above the sea, so the water shows over it.
    const far = shore ? SEA_LEVEL + 2.2 + relief(px, pz, c) : base - 0.24 + relief(px, pz, c);
    let h = (surface - 0.7) * (1 - blend) + far * blend;
    if (shore) {
      // Inside the loop, well away from the road, the island opens on a lagoon of sea water: water on both sides.
      if (c > FLAT && inside(px, pz)) { const u = Math.min(1, (c - FLAT) / LAGOON_SHORE), e = u * u * (3 - 2 * u); h = h * (1 - e) + (SEA_LEVEL - 1.2) * e; }
    }
    // Alpine: a frozen lake fills the loop; volcano: a lava lake (the caldera's floor), both a little under the road.
    if (lake && c > FLAT && inside(px, pz)) {
      const u = Math.min(1, (c - FLAT) / LAGOON_SHORE), e = u * u * (3 - 2 * u);
      h = h * (1 - e) + (lakeLevel - 0.8) * e;
    }
    if (shore) {
      const dzs = shore.seaward(px, pz);
      if (dzs > 0) h = SEA_LEVEL - Math.min(4, 0.6 + dzs * 0.06);
      else if (dzs > -BEACH) { const u = -dzs / BEACH, e = u * u * (3 - 2 * u); h = (SEA_LEVEL + 0.5) * (1 - e) + Math.min(h, base + 1.5) * e; }
    }
    return h;
  };

  const b = data.bounds;
  const minX = b.minX - options.margin, maxX = b.maxX + options.margin, minZ = b.minZ - options.margin, maxZ = b.maxZ + options.margin;
  const N = options.cells, dx = (maxX - minX) / N, dz = (maxZ - minZ) / N;
  const H = new Float64Array((N + 1) * (N + 1));
  for (let r = 0; r <= N; r++) for (let c = 0; c <= N; c++) H[r * (N + 1) + c] = heightAt(minX + c * dx, minZ + r * dz);
  /** The drawn triangle under a point: its three vertex indices and weights (the same split as the tiles below). */
  const triangleAt = (px: number, pz: number): [number, number, number, number, number, number] | null => {
    const fc = (px - minX) / dx, fr = (pz - minZ) / dz;
    const c = Math.floor(fc), r = Math.floor(fr);
    if (c < 0 || r < 0 || c >= N || r >= N) return null;
    const u = fc - c, v = fr - r, W = N + 1;
    const a = r * W + c, bb = a + 1, cc = a + W + 1, d = a + W;
    if ((r + c) % 2 === 0) return v >= u ? [a, d, cc, 1 - v, v - u, u] : [a, cc, bb, 1 - u, v, u - v];
    return u + v <= 1 ? [a, d, bb, 1 - u - v, v, u] : [bb, d, cc, 1 - v, 1 - u, u + v - 1];
  };
  const drawnAt = (px: number, pz: number): number => {
    const t = triangleAt(px, pz);
    return t ? H[t[0]] * t[3] + H[t[1]] * t[4] + H[t[2]] * t[5] : heightAt(px, pz);
  };
  // On the coast a bridge spans a lagoon: under the deck, either side of the lower road's causeway, the ground falls
  // below a pool of sea water a little under the lower road.
  const lagoons: { x: number; z: number; y: number; radius: number }[] = [];
  if (shore) for (const cr of data.crossings ?? []) {
    const lap = n * data.step, span = (k: { from: number; to: number }) => ((k.to - k.from) % lap + lap) % lap;
    const radius = span(cr.upper) / 2 + 6, lowerMid = cr.lower.from + span(cr.lower) / 2;
    const at = Math.round(lowerMid / data.step) % n, pool = { x: cr.x, z: cr.z, y: y[at] - 1.3, radius };
    lagoons.push(pool);
    const reach = Math.round((span(cr.lower) / 2 + radius) / data.step);
    for (let r = 0; r <= N; r++) for (let c = 0; c <= N; c++) {
      const px = minX + c * dx, pz = minZ + r * dz, dist = Math.hypot(px - pool.x, pz - pool.z);
      if (dist > radius) continue;
      let corridor = false;
      for (let k = -reach; k <= reach && !corridor; k++) {
        const q = ((at + k) % n + n) % n;
        corridor = Math.hypot(px - x[q], pz - z[q]) < Math.max(wallLeft[q], wallRight[q]) + 2.5;
      }
      if (!corridor) H[r * (N + 1) + c] = Math.min(H[r * (N + 1) + c], pool.y - 2.5);
    }
  }
  // Carve the grid so no drawn triangle stands above the road's surface anywhere a car can go (inside the walls): a
  // coarse triangle can otherwise span from under a low road to the slope or the other leg above it.
  for (let pass = 0; pass < 4; pass++) {
    let carved = 0;
    for (let i = 0; i < n; i++) for (const f of [0, 0.5]) {
      const j = (i + 1) % n, lerp = (p: ArrayLike<number>) => p[i] + (p[j] - p[i]) * f;
      const cx = lerp(x), cz = lerp(z), cy = lerp(y), tb = Math.tan(lerp(bank)), rx = lerp(rightX), rz = lerp(rightZ);
      const left = lerp(wallLeft) + 0.6, right = lerp(wallRight) + 0.6;
      for (let o = -left; o <= right + 1e-6; o += Math.min(0.5, (left + right) / 8)) {
        const px = cx + o * rx, pz = cz + o * rz, t = triangleAt(px, pz);
        if (!t) continue;
        const over = H[t[0]] * t[3] + H[t[1]] * t[4] + H[t[2]] * t[5] - (cy - o * tb - 0.4);
        if (over > 0) { H[t[0]] -= over; H[t[1]] -= over; H[t[2]] -= over; carved++; }
      }
    }
    if (!carved) break;
  }
  /** Where a prop stands: on the drawn (carved) ground, or on the verge beside the road. */
  const standAt = (px: number, pz: number): number => {
    const { c, surface } = near(px, pz);
    // The verge's height only where it is this road's own verge: on a folded section a higher leg nearby must not
    // lift a prop into the air above the drawn slope.
    const drawn = drawnAt(px, pz);
    return c < 3 && surface - 0.09 - drawn < 1.5 ? Math.max(surface - 0.09, drawn) : drawn;
  };
  const base = rgb(look.ground), alt = rgb(look.groundAlt);
  const strata = look.strata.map(h => rgb(h));
  const colourAt = (cx: number, cz: number, h: number, slope: number): V3 => {
    // Soft patches of the two ground tones, a few per hundred metres.
    const patch = fbm(cx / 90, cz / 90, seed + 9);
    const t = Math.min(1, Math.max(0, (patch - 0.38) / 0.24));
    let colour = mixRgb(base, alt, t);
    if (h > 0.5) {
      // Higher ground warms toward the relief's colours in a smooth gradient (no bands: the props carry strata).
      const t = Math.min(1, h / (look.relief === 'cliffs' ? 46 : 40));
      const high = mixRgb(strata[1 % strata.length], strata[2 % strata.length], fbm(cx / 120, cz / 120, seed + 3));
      colour = mixRgb(colour, high, t * (look.relief === 'cliffs' ? 0.85 : 0.55));
      if (look.relief === 'cliffs') colour = colour.map(v => v * (1 - Math.min(0.18, slope * 0.35))) as V3;
    }
    if (shore && look.sea) {
      const dzs = shore.seaward(cx, cz);
      if (dzs > -BEACH - 8) colour = mixRgb(colour, rgb(look.sea.sand), Math.min(1, (dzs + BEACH + 8) / 14));
      // The lagoon's beach: low ground near the water is sand.
      if (h < SEA_LEVEL + 2.5) colour = mixRgb(colour, rgb(look.sea.sand), Math.min(1, (SEA_LEVEL + 2.5 - h) / 1.5));
    }
    // Alpine: rock shows on steep slopes, snow lies above the snow line. Volcano: ash on the flats, glowing crust by lava.
    if (look.relief === 'mountains') {
      colour = mixRgb(colour, strata[0], Math.min(1, Math.max(0, (slope - 0.35) * 2.2)));
      if (look.snowLine !== undefined && h - lowest > look.snowLine) colour = mixRgb(colour, rgb(0xf6f9fc), Math.min(1, (h - lowest - look.snowLine) / 10));
    }
    if (look.lava && h < lakeLevel + 1.5) colour = mixRgb(colour, rgb(look.lava.crust), Math.min(1, (lakeLevel + 1.5 - h) / 1.5));
    const shade = 0.975 + 0.05 * noise(Math.floor(cx / 7), Math.floor(cz / 7), seed);
    return colour.map(v => v * shade) as V3;
  };
  // One colour per grid vertex (slope from its neighbours), blended across the faces: no square patches.
  const C: V3[] = new Array((N + 1) * (N + 1));
  const hAt = (r: number, c: number) => H[Math.max(0, Math.min(N, r)) * (N + 1) + Math.max(0, Math.min(N, c))];
  for (let r = 0; r <= N; r++) for (let c = 0; c <= N; c++) {
    const h = hAt(r, c);
    const slope = Math.min(1, Math.hypot(hAt(r, c + 1) - hAt(r, c - 1), hAt(r + 1, c) - hAt(r - 1, c)) / (2 * Math.max(dx, dz)));
    C[r * (N + 1) + c] = colourAt(minX + c * dx, minZ + r * dz, h, slope);
  }
  const tiles: BufferGeometry[] = [];
  let triangles = 0;
  const per = Math.ceil(N / options.tiles);
  for (let tr = 0; tr < options.tiles; tr++) for (let tc = 0; tc < options.tiles; tc++) {
    const m = new MeshBuilder();
    for (let r = tr * per; r < Math.min(N, (tr + 1) * per); r++) for (let c = tc * per; c < Math.min(N, (tc + 1) * per); c++) {
      const p = (rr: number, cc: number): V3 => [minX + cc * dx, H[rr * (N + 1) + cc], minZ + rr * dz];
      const k = (rr: number, cc: number) => C[rr * (N + 1) + cc];
      const a = p(r, c), bb = p(r, c + 1), cc2 = p(r + 1, c + 1), d = p(r + 1, c);
      // Up-facing order: z grows "down" the grid, so (a, d, c) and (a, c, b) face +y.
      if ((r + c) % 2 === 0) {
        m.triBlend(a, d, cc2, k(r, c), k(r + 1, c), k(r + 1, c + 1));
        m.triBlend(a, cc2, bb, k(r, c), k(r + 1, c + 1), k(r, c + 1));
      } else {
        m.triBlend(a, d, bb, k(r, c), k(r + 1, c), k(r, c + 1));
        m.triBlend(bb, d, cc2, k(r, c + 1), k(r + 1, c), k(r + 1, c + 1));
      }
    }
    triangles += m.triangles;
    const g = m.build();
    if (g) tiles.push(g);
  }
  const sea: BufferGeometry[] = [];
  if (shore && look.sea) {
    const m = new MeshBuilder();
    const shallow = rgb(look.sea.shallow), deep = rgb(look.sea.deep), foam = rgb(look.sea.foam);
    const columns = 48, x0 = minX - 600, x1 = maxX + 600, far = 1300;
    for (let k = 0; k < columns; k++) {
      const xa = x0 + ((x1 - x0) * k) / columns, xb = x0 + ((x1 - x0) * (k + 1)) / columns;
      const za = shore.shoreZ(xa), zb = shore.shoreZ(xb);
      // Foam on the waterline, then shallow to deep water in bands out to the horizon.
      m.quadBlend([xa, SEA_LEVEL + 0.03, za - 1.5], [xa, SEA_LEVEL + 0.03, za + 2.5], [xb, SEA_LEVEL + 0.03, zb + 2.5], [xb, SEA_LEVEL + 0.03, zb - 1.5], foam, foam, foam, foam);
      // A line of surf a few metres out.
      const surf = mixRgb(foam, shallow, 0.45);
      m.quadBlend([xa, SEA_LEVEL + 0.02, za + 7], [xa, SEA_LEVEL + 0.02, za + 9.5], [xb, SEA_LEVEL + 0.02, zb + 9.5], [xb, SEA_LEVEL + 0.02, zb + 7], surf, shallow, shallow, surf);
      const bands = [2.5, 30, 110, 320, far];
      for (let q = 0; q + 1 < bands.length; q++) {
        const c0 = mixRgb(shallow, deep, Math.min(1, q / 2.2)), c1 = mixRgb(shallow, deep, Math.min(1, (q + 1) / 2.2));
        m.quadBlend([xa, SEA_LEVEL, za + bands[q]], [xa, SEA_LEVEL, za + bands[q + 1]], [xb, SEA_LEVEL, zb + bands[q + 1]], [xb, SEA_LEVEL, zb + bands[q]], c0, c1, c1, c0);
      }
    }
    // The -Z sea, mirrored, ending where the +Z sea begins.
    for (let k = 0; k < columns; k++) {
      const xa = x0 + ((x1 - x0) * k) / columns, xb = x0 + ((x1 - x0) * (k + 1)) / columns;
      const za = Math.min(shore.northZ(xa), shore.shoreZ(xa)), zb = Math.min(shore.northZ(xb), shore.shoreZ(xb));
      m.quadBlend([xa, SEA_LEVEL + 0.03, za - 2.5], [xa, SEA_LEVEL + 0.03, za + 1.5], [xb, SEA_LEVEL + 0.03, zb + 1.5], [xb, SEA_LEVEL + 0.03, zb - 2.5], foam, foam, foam, foam);
      const bands = [2.5, 30, 110, 320, far];
      for (let q = 0; q + 1 < bands.length; q++) {
        const c0 = mixRgb(shallow, deep, Math.min(1, q / 2.2)), c1 = mixRgb(shallow, deep, Math.min(1, (q + 1) / 2.2));
        m.quadBlend([xa, SEA_LEVEL, za - bands[q + 1]], [xa, SEA_LEVEL, za - bands[q]], [xb, SEA_LEVEL, zb - bands[q]], [xb, SEA_LEVEL, zb - bands[q + 1]], c1, c0, c0, c1);
      }
    }
    // The infield lagoon: one sheet over the loop's box, a hair under the sea (the ground hides it where it is land).
    {
      let lx = Infinity, hx = -Infinity, lz = Infinity, hz = -Infinity;
      for (let i = 0; i < n; i++) { lx = Math.min(lx, x[i]); hx = Math.max(hx, x[i]); lz = Math.min(lz, z[i]); hz = Math.max(hz, z[i]); }
      const w = SEA_LEVEL - 0.02, mid = mixRgb(shallow, deep, 0.35);
      m.quadBlend([lx, w, lz], [lx, w, hz], [hx, w, hz], [hx, w, lz], mid, mid, mid, mid);
    }
    // Lagoons under coast bridges: a disc of shallow water; the ground's own bank draws the waterline.
    for (const pool of lagoons) {
      const segments = 24, rim = pool.radius + Math.max(dx, dz);
      for (let k = 0; k < segments; k++) {
        const a0 = (k / segments) * Math.PI * 2, a1 = ((k + 1) / segments) * Math.PI * 2;
        const p = (a: number, rr: number): V3 => [pool.x + Math.sin(a) * rr, pool.y, pool.z + Math.cos(a) * rr];
        m.quadBlend(p(a0, 0.01), p(a0, rim), p(a1, rim), p(a1, 0.01), mixRgb(shallow, deep, 0.5), shallow, shallow, mixRgb(shallow, deep, 0.5));
      }
    }
    triangles += m.triangles;
    const g = m.build();
    if (g) sea.push(g);
  }
  // A frozen lake (lit, with the sea) or a lava lake and lava rivers (unlit) in the loop and down the slopes.
  const glow: BufferGeometry[] = [];
  if (lake) {
    let lx = Infinity, hx = -Infinity, lz = Infinity, hz = -Infinity;
    for (let i = 0; i < n; i++) { lx = Math.min(lx, x[i]); hx = Math.max(hx, x[i]); lz = Math.min(lz, z[i]); hz = Math.max(hz, z[i]); }
    const m = new MeshBuilder(), w = lakeLevel, cells = 8;
    // The sheet in tiles of two tones, so ice shows cracks and lava shows crust.
    for (let a = 0; a < cells; a++) for (let b = 0; b < cells; b++) {
      const x0 = lx + ((hx - lx) * a) / cells, x1 = lx + ((hx - lx) * (a + 1)) / cells, z0 = lz + ((hz - lz) * b) / cells, z1 = lz + ((hz - lz) * (b + 1)) / cells;
      const k = noise(a, b, seed + 31);
      const c0 = look.ice ? mixRgb(rgb(look.ice.light), rgb(look.ice.dark), k * 0.6) : mixRgb(rgb(look.lava!.hot), rgb(look.lava!.crust), 0.15 + k * 0.5);
      const c1 = look.ice ? mixRgb(rgb(look.ice.light), rgb(look.ice.dark), 0.2 + k * 0.4) : mixRgb(rgb(look.lava!.hot), rgb(0xffd25a), 0.3 * k);
      m.quadBlend([x0, w, z0], [x0, w, z1], [x1, w, z1], [x1, w, z0], c0, c1, c0, c1);
    }
    if (look.lava) {
      // Rivers of lava down the caldera's slopes: ribbons from the rim toward the track, a little above the ground.
      for (let k = 0; k < 6; k++) {
        const angle = (k / 6) * Math.PI * 2 + (seed % 17) * 0.3, cx = (lx + hx) / 2, cz = (lz + hz) / 2;
        const reach = Math.max(hx - lx, hz - lz) / 2;
        let prev: [V3, V3] | null = null;
        for (let s = 0; s <= 24; s++) {
          const rr = reach * 0.85 + s * 14, wob = Math.sin(s * 0.7 + k) * 0.08;
          const px = cx + Math.cos(angle + wob) * rr, pz = cz + Math.sin(angle + wob) * rr;
          if (near(px, pz).c < 25) { prev = null; continue; }
          const sx = -Math.sin(angle + wob) * (3 + 0.12 * s), sz = Math.cos(angle + wob) * (3 + 0.12 * s);
          const l: V3 = [px - sx, drawnAt(px - sx, pz - sz) + 0.25, pz - sz], r: V3 = [px + sx, drawnAt(px + sx, pz + sz) + 0.25, pz + sz];
          if (prev) {
            const hot = rgb(look.lava.hot), bright = mixRgb(hot, rgb(0xffd25a), 0.4);
            m.quadBlend(prev[0], l, r, prev[1], hot, hot, bright, bright);
            m.quadBlend(prev[1], r, l, prev[0], bright, bright, hot, hot);
          }
          prev = [l, r];
        }
      }
    }
    triangles += m.triangles;
    const g = m.build();
    if (g) (look.lava ? glow : sea).push(g);
  }
  return { tiles, sea, glow, heightAt: drawnAt, standAt, clearance, triangles };
}
