// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/model.ts.
// Fittings use the height of the highest occupied cell at each ground position.
import { factory, unpack } from "./factory";
import type { VehicleClass } from "./car-config";
import { bodyProfile, doorFrame, type BodyProfile } from "./profile";
import { P } from "./parts";
import { RECIPES, spoilers, type Recipe } from "./recipes";

/** One recipe add-on box (metres; x range mirrored when `mirror`; `kit` = an optional spoiler kit). */
export interface AddOnBox { part: number; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; mirror: boolean; kit: boolean; kind?: "roofFixture" | "mirror" | "fairing" | "fitting" | "drivingLamp" | "roofScoop" | "hatchLip" | "mudFlap" | "tailpipe" }

/** Context handed to a recipe: metre-space boxes on the occupancy grid. */
export class Builder {
  readonly nx: number; readonly ny: number; readonly nz: number;
  readonly sx: number; readonly sy: number; readonly sz: number;
  readonly n: number;
  /** Number of solid rows through the highest fitting support in each column. */
  heights: Uint8Array;
  readonly boxes: AddOnBox[] = [];
  readonly cls: VehicleClass;
  readonly B: BodyProfile;
  readonly recipe: Recipe;

  constructor(cls: VehicleClass, recipe: Recipe) {
    this.cls = cls;
    this.recipe = recipe;
    this.B = bodyProfile(cls);
    const s = recipe.cell;
    const odd = (v: number) => { const k = Math.max(3, Math.round(v)); return k % 2 === 0 ? k + 1 : k; };
    this.nx = odd(cls.width / s);
    this.nz = Math.max(6, Math.round(cls.length / s));
    const ny0 = Math.max(4, Math.round(cls.height / s));
    this.sx = cls.width / this.nx;
    this.sz = cls.length / this.nz;
    this.sy = cls.height / ny0;
    this.ny = ny0 + Math.ceil(recipe.headroom / this.sy);
    this.n = this.nx * this.ny * this.nz;
    this.heights = new Uint8Array(this.nx * this.nz);
  }

  idx(ix: number, iy: number, iz: number) { return ix + this.nx * (iy + this.ny * iz); }
  inGrid(ix: number, iy: number, iz: number) { return ix >= 0 && iy >= 0 && iz >= 0 && ix < this.nx && iy < this.ny && iz < this.nz; }
  X(ix: number) { return (ix + 0.5 - this.nx / 2) * this.sx; }
  Y(iy: number) { return (iy + 0.5) * this.sy; }
  Z(iz: number) { return (iz + 0.5 - this.nz / 2) * this.sz; }
  /** Station u (−1 rear … +1 front) of cell column iz. */
  U(iz: number) { return Math.max(-1, Math.min(1, -this.Z(iz) / (this.cls.length / 2))); }
  ix(x: number) { return Math.floor(x / this.sx + this.nx / 2); }
  iy(y: number) { return Math.floor(y / this.sy); }
  iz(z: number) { return Math.floor(z / this.sz + this.nz / 2); }


  /** An add-on box (metres; x range mirrored when `mirror`): fills the occupancy and is rebuilt by boxy.ts. */
  box(part: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mirror = false, kind?: AddOnBox["kind"]) {
    this.boxes.push({ part, x0, x1, y0, y1, z0, z1, mirror, kit: false, kind });
    this.each(x0, x1, y0, y1, z0, z1, mirror, (_, ix, iy, iz) => {
      const i = ix + this.nx * iz;
      this.heights[i] = Math.max(this.heights[i], iy + 1);
    });
  }
  /** An optional spoiler-kit box (no occupancy: kits never change the stock silhouette). */
  kit(part: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mirror = false) {
    this.boxes.push({ part, x0, x1, y0, y1, z0, z1, mirror, kit: true });
  }
  each(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mirror: boolean, f: (i: number, ix: number, iy: number, iz: number) => void) {
    // c-variety: visit only the cell rows / columns the box can touch (one cell of margin; the exact tests below decide), so tall
    // grids with many add-on boxes (ice-cream van cone) stay cheap at boot
    const izA = Math.max(0, Math.floor(Math.min(z0, z1) / this.sz + this.nz / 2 - 1.5)), izB = Math.min(this.nz - 1, Math.ceil(Math.max(z0, z1) / this.sz + this.nz / 2 + 0.5));
    const iyA = Math.max(0, Math.floor(Math.min(y0, y1) / this.sy - 1.5)), iyB = Math.min(this.ny - 1, Math.ceil(Math.max(y0, y1) / this.sy + 0.5));
    for (let iz = izA; iz <= izB; iz++) {
      const z = this.Z(iz);
      if (z < z0 || z > z1) continue;
      for (let iy = iyA; iy <= iyB; iy++) {
        const y = this.Y(iy);
        if (y < y0 || y > y1) continue;
        for (let ix = 0; ix < this.nx; ix++) {
          const x = this.X(ix);
          const ok = mirror ? Math.abs(x) >= x0 && Math.abs(x) <= x1 : x >= x0 && x <= x1;
          if (ok) f(this.idx(ix, iy, iz), ix, iy, iz);
        }
      }
    }
  }
  /** Highest solid row of the column nearest (x, z), in metres (0 if empty). */
  topAt(x: number, z: number) {
    const ix = Math.max(0, Math.min(this.nx - 1, this.ix(x))), iz = Math.max(0, Math.min(this.nz - 1, this.iz(z)));
    return this.heights[ix + iz * this.nx] * this.sy;
  }
}

export function voxelGrid(cls: VehicleClass): Builder {
  const recipe = RECIPES[cls.recipe];
  const b = new Builder(cls, recipe);
  const packed = factory[cls.id]?.columns;
  const columns = packed ? unpack(packed) : measureColumns(b);
  b.heights.set(columns.subarray(1));
  const iyFloor = columns[0], doorF = doorFrame(cls);
  const ctx = { cls, B: b.B, doorF, iyFloor };
  recipe.build(b, ctx);
  const z = -(cls.cab[1] + cls.cab[2]) / 2;
  const stockBoxes = b.boxes.length;
  if (cls.roof === "lightBar" && cls.recipe !== "police" && cls.recipe !== "swat") {
    const w = cls.width * 0.34, y = cls.height;
    b.box(P.Trim,-w,w,y,y+.065,z-.10,z+.10);
    b.box(P.BarRed,-w,-.055,y+.065,y+.23,z-.10,z+.10);
    b.box(P.BarBlue,.055,w,y+.065,y+.23,z-.10,z+.10);
  }
  if (cls.roof === "sign" && cls.recipe !== "taxi")
    b.box(P.Sign,-.47,.47,cls.height,cls.height+.31,z-.14,z+.14);
  for (const box of b.boxes.slice(stockBoxes)) box.kind = "roofFixture";
  spoilers(b, ctx, { wingZ: cls.length / 2 - 0.55, wingW: cls.width * 0.84 });

  return b;
}

// Only the highest solid cell of each column is needed by fittings and roof furniture.
export function measureColumns(b: Builder) {
  const {cls, recipe} = b;
  const { nx, ny, nz, sx, sy, sz, B } = b;
  const S = B.S;
  const L = cls.length, r = cls.wheelRadius;
  const occ = new Uint8Array(b.n);
  const lowerSolid = new Uint8Array(b.n);
  const cabVol = new Uint8Array(b.n);

  // ---- 1. lower body (stepped silhouette) + fender humps: the occupancy used to place fittings
  const archCenters: [number, number][] = [];
  for (const sg of [-1, 1]) for (const sz2 of [-1, 1]) archCenters.push([sg * cls.track / 2, sz2 * cls.wheelbase / 2]);
  const archR = r * recipe.archScale + 0.01;
  const xIn = Math.max(0.2, cls.track / 2 - cls.wheelWidth / 2 - 0.04);
  for (let iz = 0; iz < nz; iz++) {
    const u = b.U(iz), z = b.Z(iz);
    const yt = B.top(u), yb = B.bottom(u);
    const hw = B.halfW(u);
    const nearArch = archCenters.some(([, az]) => Math.abs(z - az) < archR); // d-perf2: most rows of cells have no arch to look at
    for (let iy = 0; iy < ny; iy++) {
      const y = b.Y(iy);
      for (let ix = 0; ix < nx; ix++) {
        const x = b.X(ix);
        if (Math.abs(x) > hw + 1e-6) continue;
        let top = yt;
        if (nearArch && Math.abs(x) >= xIn) for (const [ax, az] of archCenters) {
          if (Math.sign(ax) !== Math.sign(x)) continue;
          const dz = Math.abs(z - az);
          if (dz < archR) top = Math.max(top, r + Math.sqrt(archR * archR - dz * dz) + sy * recipe.fenderCells);
        }
        if (y > top || y < yb) continue;
        const i = b.idx(ix, iy, iz);
        occ[i] = 1;
        lowerSolid[i] = 1;
      }
    }
  }
  // wheel arches: every cell that touches the tyre's disc (or lies outboard of it) is empty
  for (let iz = 0; iz < nz; iz++) {
    const z = b.Z(iz);
    if (!archCenters.some(([, az]) => Math.abs(z - az) - sz / 2 < archR)) continue; // d-perf2: a boot cost: no arch reaches this row
    for (let iy = 0; iy < ny; iy++) {
      const y = b.Y(iy);
      const dy = Math.max(Math.abs(y - r) - sy / 2, 0);
      if (dy >= archR) continue;
      for (let ix = 0; ix < nx; ix++) {
        const x = b.X(ix);
        if (Math.abs(x) + sx / 2 <= xIn) continue;
        for (const [ax, az] of archCenters) {
          if (Math.sign(ax) !== Math.sign(x)) continue;
          const dz = Math.max(Math.abs(z - az) - sz / 2, 0);
          if (dz < archR && Math.hypot(dz, dy) < archR) { const i = b.idx(ix, iy, iz); occ[i] = 0; lowerSolid[i] = 0; }
        }
      }
    }
  }
  // shoulder chamfer: round the top side edges of the lower body (not under the greenhouse)
  if (recipe.chamfer > 0) {
    const kill: number[] = [];
    for (let iz = 0; iz < nz; iz++) for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const i = b.idx(ix, iy, iz);
      if (!lowerSolid[i]) continue;
      if (b.inGrid(ix, iy + 1, iz) && lowerSolid[b.idx(ix, iy + 1, iz)]) continue;
      const u = b.U(iz);
      if (u > S.cabR && u < S.cabF && B.top(u) <= B.beltY * 1.03) continue; // cabin sits on it
      const out = ix >= nx / 2 ? ix + 1 : ix - 1;
      if (b.inGrid(out, iy, iz) && lowerSolid[b.idx(out, iy, iz)]) continue;
      if (Math.abs(ix - (nx - 1) / 2) < nx * 0.25) continue;
      kill.push(i);
    }
    for (const i of kill) { occ[i] = 0; lowerSolid[i] = 0; }
  }

  // ---- 2. greenhouse shell: roof cap / pillars are solid, panes are glass (2), the cabin stays empty
  const belt = B.beltY;
  for (let iz = 0; iz < nz; iz++) {
    const u = b.U(iz);
    if (u < S.cabR - 1e-6 || u > S.cabF + 1e-6) continue;
    const roofH = B.roof(u);
    const hw0 = B.halfW(u);
    for (let iy = 0; iy < ny; iy++) {
      const y = b.Y(iy);
      if (y > roofH || y < belt - sy * 0.6) continue;
      const topRow = y > roofH - sy;
      const hw = hw0 - sx * (recipe.cabInset + (topRow ? recipe.roofInset : 0));
      for (let ix = 0; ix < nx; ix++) {
        if (Math.abs(b.X(ix)) > hw) continue;
        const i = b.idx(ix, iy, iz);
        if (!lowerSolid[i]) cabVol[i] = 1;
      }
    }
  }
  const inside = (ix: number, iy: number, iz: number) => b.inGrid(ix, iy, iz) && (lowerSolid[b.idx(ix, iy, iz)] === 1 || cabVol[b.idx(ix, iy, iz)] === 1);
  const doorF = doorFrame(cls);
  const bPillarIz = b.iz(doorF.hingeZ + doorF.length);
  for (let iz = 0; iz < nz; iz++) {
    const u = b.U(iz);
    for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
      const i = b.idx(ix, iy, iz);
      if (!cabVol[i]) continue;
      const nb = [inside(ix + 1, iy, iz), inside(ix - 1, iy, iz), inside(ix, iy + 1, iz), inside(ix, iy - 1, iz), inside(ix, iy, iz + 1), inside(ix, iy, iz - 1)];
      if (nb.every(Boolean)) continue; // cabin cavity
      const outward = ix >= nx / 2 ? 0 : 1;
      const sideEdge = !nb[outward] && Math.abs(ix - (nx - 1) / 2) > 0.5;
      const flat = u >= S.roofR - 1e-6 && u <= S.roofF + 1e-6;
      let above = 0;
      while (b.inGrid(ix, iy + above + 1, iz) && cabVol[b.idx(ix, iy + above + 1, iz)]) above++;
      const isB = recipe.bPillar && iz === bPillarIz;
      const isBus = recipe.pillarEvery > 0 && ((((u + 1) * L) / 2) % recipe.pillarEvery) < sz * 1.05;
      const solid = (flat && above < recipe.capRows) || (sideEdge && (!nb[5] || !nb[4] || isB || isBus)) || u < S.glassRear || (!nb[4] && !recipe.rearGlass);
      occ[i] = solid ? 1 : 2;
    }
  }

  const iyFloor = (() => { for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) if (occ[b.idx(ix, iy, iz)] === 1) return iy; return 0; })();
  const columns = new Uint8Array(nx * nz + 1);
  columns[0] = iyFloor;
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++)
    for (let iy = ny - 1; iy >= 0; iy--) {
      if (occ[b.idx(ix, iy, iz)] !== 1) continue;
      columns[1 + ix + nx * iz] = iy + 1;
      break;
    }
  return columns;
}
