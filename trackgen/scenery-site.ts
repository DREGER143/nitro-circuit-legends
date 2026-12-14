import type { Scenery, SceneryKind } from '../src/seams/track';
import type { CentreLine } from './centre';
import { round2, type Edges } from './edges';

/** Round plants use a single disc. Cover long facades by a row of smaller discs so the
 * front apron can sit beside the raceway without reserving half the start straight. */
export interface Prop extends SceneryKind { radius: number; halfLength: number; height: number; triangles: number }
export function prop(id: string, params: SceneryKind['params'], radius: number, height: number, triangles: number, halfLength = 0): Prop {
  return { id: 'track-' + id, params, radius, halfLength, height, triangles };
}
interface Disc { x: number; z: number; radius: number; woodland?: boolean }
const cell = (x: number) => Math.floor(x / 32);
const key = (x: number, z: number) => x * 65536 + z;
function insert<T>(grid: Map<number, T[]>, x: number, z: number, value: T) {
  const k = key(x, z), list = grid.get(k);
  if (list) list.push(value); else grid.set(k, [value]);
}
function segmentDistance(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2;
}

/** The priority of a row `finish` always keeps. */
const KEEP = -4;

export class Site {
  readonly data: Scenery = { kinds: [], items: [] };
  private kinds = new Map<Prop, number>();
  private gridView?: { x: number; z: number; back: number; launch: number };
  private occupied = new Map<number, Disc[]>();
  private samples = new Map<number, number[]>();
  private road = new Map<number, number[]>();
  private lx: Float64Array; private lz: Float64Array;
  private rx: Float64Array; private rz: Float64Array;
  private remaining: number;
  private phoneAllowance: number;
  readonly compactFacilities: boolean;
  private costs: number[] = [];
  private priorities: number[] = [];
  private liveKinds = new Set<string>();
  constructor(readonly c: CentreLine, readonly e: Edges, readonly scale: number, desert: boolean, private overheadExclusions: readonly { from: number; to: number }[] = [], seasonal = false) {
    this.lx = c.x.map((x, i) => x - e.wallLeft[i] * e.rightX[i]);
    this.lz = c.z.map((z, i) => z - e.wallLeft[i] * e.rightZ[i]);
    this.rx = c.x.map((x, i) => x + e.wallRight[i] * e.rightX[i]);
    this.rz = c.z.map((z, i) => z + e.wallRight[i] * e.rightZ[i]);
    // Reserve the ordinary road per sample and the extra wall length around tight bends.
    // Count connected bend runs once, including their approach and exit.
    const threshold = 1 / (5 * e.halfWidth[0] + 2);
    let tightMetres = 0, tight = Math.abs(c.curvature[c.count - 1]) >= threshold;
    for (const curvature of c.curvature) {
      const next = Math.abs(curvature) >= threshold;
      if (next) tightMetres += c.step + (tight ? 0 : 28);
      tight = next;
    }
    let road = c.count * (desert ? 47 : 61) + tightMetres * 95 + 4500;
    if (seasonal) {
      // Budget the outside tyre wall only where the run-off is wide enough for it.
      // A tight inside edge or a narrow verge still draws ordinary barrier segments.
      let columns = 0;
      const reach = Math.round(15 / c.step), lead = Math.round(8 / c.step);
      for (let i = 0; i < c.count; i++) {
        const side = -Math.sign(c.curvature[i] + c.curvature[(i - lead + c.count) % c.count]);
        const wall = side > 0 ? e.wallRight : e.wallLeft, kerb = side > 0 ? e.kerbRight : e.kerbLeft;
        if (!side || wall[i] - e.halfWidth[i] - kerb[i] <= 6 * scale) continue;
        let tight = false;
        for (let j = -reach; j <= reach && !tight; j++) {
          tight = Math.abs(c.curvature[(i + j + c.count) % c.count]) >= 1 / (5 * e.halfWidth[i]);
        }
        if (!tight) continue;
        const n = (i + 1) % c.count;
        const dx = c.x[n] - c.x[i] + side * ((wall[n] + 0.42) * e.rightX[n] - (wall[i] + 0.42) * e.rightX[i]);
        const dz = c.z[n] - c.z[i] + side * ((wall[n] + 0.42) * e.rightZ[n] - (wall[i] + 0.42) * e.rightZ[i]);
        columns += Math.max(1, Math.round(Math.hypot(dx, dz) / 0.85));
      }
      road = Math.min(road, c.count * 63 + columns * 60 + 2200);
    }
    // The same world ceiling applies to long straights and large vehicle classes.
    // Reserve terrain, sky, grid, hazards and the animated fixtures before dressing the lap.
    this.remaining = 249000 - (seasonal ? 54000 : 55000) - road;
    this.phoneAllowance = 185000 - road - 35000;
    this.compactFacilities = this.phoneAllowance < 65000;
    // The world installs its own gantry. Its scaled piers can extend past the wall.
    const span = Math.round(Math.min(30, Math.max(12, e.wallLeft[0] + e.wallRight[0] - 1)));
    for (const sign of [-1, 1]) {
      const offset = (e.wallRight[0] - e.wallLeft[0]) / 2 + sign * (span / 2 + 0.72) * Math.sqrt(scale);
      this.reserve({ x: c.x[0] + offset * e.rightX[0], z: c.z[0] + offset * e.rightZ[0], radius: 1.15 * Math.sqrt(scale) });
    }
    // Index the swept road quads, including the sightline around an inside wall.
    for (let i = 0; i < c.count; i++) {
      const j = (i + 1) % c.count;
      if (i % 3 === 0) {
        const reach = 90 + Math.max(e.wallLeft[i], e.wallRight[i]);
        for (let u = cell(c.x[i] - reach); u <= cell(c.x[i] + reach); u++) {
          for (let v = cell(c.z[i] - reach); v <= cell(c.z[i] + reach); v++) insert(this.samples, u, v, i);
        }
      }
      const pad = c.curvature[i] || c.curvature[j] ? 30 : 0;
      const x0 = cell(Math.min(this.lx[i], this.rx[i], this.lx[j], this.rx[j]) - pad);
      const x1 = cell(Math.max(this.lx[i], this.rx[i], this.lx[j], this.rx[j]) + pad);
      const z0 = cell(Math.min(this.lz[i], this.rz[i], this.lz[j], this.rz[j]) - pad);
      const z1 = cell(Math.max(this.lz[i], this.rz[i], this.lz[j], this.rz[j]) + pad);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) insert(this.road, x, z, i);
    }
  }
  /** Winding works for both lobes of a crossing, where the inside side reverses. */
  inLoop(x: number, z: number) {
    const { c } = this;
    let winding = 0;
    for (let i = 0; i < c.count; i += 4) {
      const j = i + 4 < c.count ? i + 4 : 0;
      if ((c.z[i] > z) === (c.z[j] > z)) continue;
      const cross = (c.x[j] - c.x[i]) * (z - c.z[i]) - (x - c.x[i]) * (c.z[j] - c.z[i]);
      if (c.z[i] <= z && cross > 0) winding++;
      if (c.z[i] > z && cross < 0) winding--;
    }
    return winding !== 0;
  }
  wallClearance(x: number, z: number) {
    const { c, e } = this;
    let gap = Infinity;
    for (let i = 0; i < c.count; i += 2) {
      gap = Math.min(gap, Math.hypot(c.x[i] - x, c.z[i] - z) - Math.max(e.wallLeft[i], e.wallRight[i]));
    }
    return gap;
  }
  index(d: number) { return (Math.round(d / this.c.step) % this.c.count + this.c.count) % this.c.count; }
  frame(d: number, side: number, setback: number) {
    const i = this.index(d), { c, e } = this;
    const offset = side * ((side < 0 ? e.wallLeft[i] : e.wallRight[i]) + setback);
    return { x: c.x[i] + offset * e.rightX[i], z: c.z[i] + offset * e.rightZ[i], yaw: Math.atan2(-side * e.rightX[i], -side * e.rightZ[i]) };
  }
  /** Measure from the closest arm of the lap, including for a grove on a folded infield. */
  private band(x: number, z: number) {
    const { c, e } = this;
    const samples = this.samples.get(key(cell(x), cell(z)));
    if (!samples) return 2;
    let band = 2;
    for (const i of samples) {
      const dx = x - c.x[i], dz = z - c.z[i];
      const wall = dx * e.rightX[i] + dz * e.rightZ[i] < 0 ? e.wallLeft[i] : e.wallRight[i];
      const d2 = dx * dx + dz * dz;
      if (d2 <= (22 + wall) ** 2) return 0;
      if (d2 <= (90 + wall) ** 2) band = 1;
    }
    return band;
  }
  private clear(disc: Disc, tall: boolean, gap: number) {
    const { x, z, radius } = disc, { c, e } = this;
    const reach = radius + gap + 0.04; // clearance after stored centre / item rounding
    const solid = reach * reach, sight = (radius + 30.05) ** 2;
    for (let u = cell(x - reach); u <= cell(x + reach); u++) for (let v = cell(z - reach); v <= cell(z + reach); v++) {
      const k = key(u, v);
      const others = this.occupied.get(k);
      if (others) for (const other of others) {
        // Adjacent woodland crowns can interlock; trunks and all solid props stay clear.
        const spacing = disc.woodland && other.woodland ? 0.69 : 1;
        if ((x - other.x) ** 2 + (z - other.z) ** 2 < (spacing * (radius + other.radius) + 0.1) ** 2) return false;
      }
      const list = this.road.get(k);
      if (!list) continue;
      for (const i of list) {
        const j = (i + 1) % c.count, dx = x - c.x[i], dz = z - c.z[i];
        const side = dx * e.rightX[i] + dz * e.rightZ[i];
        // Between sample cross-sections, a point in the road lies behind its facing wall.
        const nextSide = (x - c.x[j]) * e.rightX[j] + (z - c.z[j]) * e.rightZ[j];
        const right = side > 0, wx = right ? this.rx : this.lx, wz = right ? this.rz : this.lz;
        const along = dx * e.rightZ[i] - dz * e.rightX[i];
        const past = (x - c.x[j]) * e.rightZ[j] - (z - c.z[j]) * e.rightX[j];
        if ((side <= e.wallRight[i] || nextSide <= e.wallRight[j]) && (side >= -e.wallLeft[i] || nextSide >= -e.wallLeft[j]) &&
          along >= 0 && past <= 0) return false;
        const inside = tall && along >= -radius && past <= radius && (side * c.curvature[i] > 0 || nextSide * c.curvature[j] > 0);
        if (segmentDistance(x, z, wx[i], wz[i], wx[j], wz[j]) < (inside ? sight : solid)) return false;
      }
    }
    return true;
  }
  /** Keep tall scenery out of both views of the landmark, from the back row and just past the stripe. */
  protectGridView(x: number, z: number) {
    this.gridView = { x, z, back: this.index(-30 * this.scale), launch: this.index(5 * this.scale) };
  }

  private blocksGridView(d: Disc) {
    const v = this.gridView;
    if (!v) return false;
    const { x, z } = this.c, clearance = (d.radius + 5 * Math.sqrt(this.scale)) ** 2;
    return segmentDistance(d.x, d.z, x[v.back], z[v.back], v.x, v.z) < clearance ||
      segmentDistance(d.x, d.z, x[v.launch], z[v.launch], v.x, v.z) < clearance;
  }

  overheadClear(d: number, depth: number) {
    const lap = this.c.lap, margin = depth + this.c.step;
    return this.overheadExclusions.every(({ from, to }) => {
      const length = (to - from + lap) % lap;
      const along = ((d - from + margin) % lap + lap) % lap;
      return along > length + 2 * margin;
    });
  }
  feetClear(feet: Disc[]) { return feet.every(foot => this.clear(foot, false, 2)); }
  private reserve(d: Disc) {
    for (let u = cell(d.x - d.radius - 0.1); u <= cell(d.x + d.radius + 0.1); u++) {
      for (let v = cell(d.z - d.radius - 0.1); v <= cell(d.z + d.radius + 0.1); v++) insert(this.occupied, u, v, d);
    }
  }
  /** Takes back the last prop added (its ground stays reserved). */
  undoLast() { this.data.items.pop(); this.costs.pop(); this.priorities.pop(); }
  /** Keeps a placed row whatever the phone and triangle allowances (a guaranteed sponsor board: 250 triangles). */
  protect(row: readonly number[]) { const i = this.data.items.indexOf(row as number[]); if (i >= 0) this.priorities[i] = KEEP; }
  /** Keeps a sight line free of later props: discs of `radius` along it, between 8% and 92% of its length. */
  reserveSight(ax: number, az: number, bx: number, bz: number, radius: number) {
    const length = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(length / radius));
    for (let k = 0; k <= n; k++) {
      const t = 0.08 + (0.84 * k) / n;
      this.reserve({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, radius });
    }
  }
  add(p: Prop, x: number, z: number, yaw: number, scale: number, feet?: Disc[], bandOverride?: 0 | 1 | 2) {
    if (this.remaining < p.triangles) return false;
    x = round2(x); z = round2(z); scale = round2(scale); yaw = Math.round(yaw * 10000) / 10000;
    const discs = feet ?? [];
    if (!feet) {
      const n = p.halfLength ? Math.ceil(p.halfLength / Math.max(2, Math.min(3.5, p.radius))) : 1;
      const half = p.halfLength * scale / n;
      const radius = Math.hypot(half, p.radius * scale);
      for (let i = 0; i < n; i++) {
        const along = half * (2 * i + 1 - n);
        discs.push({ x: x + along * Math.cos(yaw), z: z - along * Math.sin(yaw), radius, woodland: p.params.kind === 'woodland' });
      }
    }
    if (p.height * scale > 4 && discs.some(d => this.blocksGridView(d))) return false;
    for (const d of discs) if (!this.clear(d, p.height * scale > 3 && !(feet && p.radius === 0), p.id === 'track-tyre-stack' ? 0.81 : 2)) return false;
    for (const d of discs) this.reserve(d);
    let kind = this.kinds.get(p);
    if (kind === undefined) {
      kind = this.data.kinds.push({ id: p.id, params: p.params }) - 1;
      this.kinds.set(p, kind);
    }
    this.data.items.push([kind, x, z, yaw, scale, bandOverride ?? this.band(x, z)]);
    this.costs.push(p.triangles);
    // Preserve the whole paddock and the arch. Sample minor details independently
    // across the lap when a layout spends more of its allowance on tyre walls.
    const id = p.id, n = this.costs.length;
    const scatter = (n * 0.61803398875) % 1;
    const important = id === 'track-grandstand' || id === 'track-pit-building' ||
      ['track-gull-flock', 'track-dust-devil', 'track-tumbleweed', 'track-sky-traffic', 'track-big-wheel', 'track-bridge-banner', 'track-rope-bridge', 'track-mine-head', 'track-pier-gate', 'track-holo-ring', 'track-light-gate'].includes(id) ||
      ['track-cable-pylon', 'track-lava-fall', 'track-observatory'].includes(id) || (id === 'track-chalet' && bandOverride === 0) ||
      id === 'track-rock-arch' || id === 'track-neon-arch' || id === 'track-boardwalk' ||
      (id === 'track-rock-spire' && bandOverride === 0) || p.params.kind === 'cinder cone' ||
      id === 'track-lighthouse' || p.params.kind === 'lifeguard' || (id === 'track-boat' && bandOverride === 0) ||
      (id === 'track-mesa' && p.params.distant === true);
    const landmark = id === 'track-billboard' || id === 'track-marshal-post' || id === 'track-flag-row';
    const backdropAnchor = ((id === 'track-tree' || id === 'track-palm' || id === 'track-beach-set' || id === 'track-beach-hut') && bandOverride === 0) || id === 'track-skyline' || id === 'track-surf-rock';
    const landscape = p.params.kind === 'woodland' || id === 'track-rock-spire' || p.params.kind === 'wash';
    // Even a long phone layout should retain a flag row and both kinds of changing city display.
    const firstLive = p.params.animate === true && !this.liveKinds.has(id);
    if (firstLive) this.liveKinds.add(id);
    this.priorities.push(firstLive ? -3 : important ? -2 : backdropAnchor ? -1 : scatter - (landmark ? 0.42 : landscape ? 0.16 : 0) - (p.triangles <= 70 ? 0.20 : 0));
    return true;
  }
  finish(): Scenery {
    const rows = this.data.items;
    const order = rows.map((_, i) => i).sort((a, b) => this.priorities[a] - this.priorities[b]);
    const shared: number[] = [], middle: number[] = [], far: number[] = [];
    for (const i of order) {
      const cost = this.costs[i];
      if (this.priorities[i] === KEEP || (cost <= this.phoneAllowance && cost <= this.remaining)) {
        shared.push(i);
        this.phoneAllowance -= cost;
        this.remaining -= cost;
      } else if (rows[i][5] === 2) far.push(i);
      else if (rows[i][5] === 1) middle.push(i);
    }
    // The renderer skips odd far rows and every fourth middle row on a phone.
    // Interleave desktop detail with the shared composition while those slots exist.
    // Spend desktop-only slots on the landforms and layered crowns visible above the scrub.
    for (const extras of [middle, far]) extras.sort((a, b) => this.costs[a] - this.costs[b]);
    const selected: number[][] = [];
    for (const i of shared) {
      for (;;) {
        const k = selected.length;
        const extras = k % 4 === 3 && middle.length ? middle : k % 2 === 1 ? far : undefined;
        const extra = extras?.pop();
        if (extra === undefined) break;
        if (this.costs[extra] > this.remaining) continue;
        selected.push(rows[extra]);
        this.remaining -= this.costs[extra];
      }
      selected.push(rows[i]);
    }
    this.data.items = selected;
    return this.data;
  }
}
