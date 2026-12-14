// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/recipes.ts.
/**
 * The body grid sets fitting heights. Each recipe places boxes in metres, with forward along -Z.
 */
import type { Builder } from "./model";
import type { BodyProfile } from "./profile";
import type { doorFrame } from "./profile";
import { P } from "./parts";

export interface RecipeCtx {
  cls: Builder["cls"];
  B: BodyProfile;
  doorF: ReturnType<typeof doorFrame>;
  iyFloor: number;
}

export interface Recipe {
  /** Target grid cell edge (m). */
  cell: number;
  /** Extra height above the class height for roof kit (m). */
  headroom: number;
  /** Rows of paint at the top of the greenhouse. */
  capRows: number;
  /** Chamfer the top side edges of the lower body (0 / 1). */
  chamfer: number;
  /** Arch radius multiplier on the wheel radius, and body rows kept above the arch. */
  archScale: number;
  fenderCells: number;
  /** Greenhouse inset from the body side (cells) and extra inset of the roof cap row. */
  cabInset: number;
  roofInset: number;
  /** Black B pillar (4-seaters). */
  bPillar: boolean;
  /** Pillar spacing along the side glass (m, 0 = none): buses. */
  pillarEvery: number;
  /** Glass in the rear screen (false = solid rear panel: vans). */
  rearGlass: boolean;
  /**
   * c-variety: open load bed behind the cab (pickup). boxy.ts lofts the bed walls + tailgate in exact metres from the body profile
   * (bottom = the loft top, so they never cover the rear tyres; outer faces carry the flank / rear livery) up to `bedRail(c)`,
   * `wall` m thick. The bed floor is the profile's tail / deck height.
   */
  bed?: { wall: number };
  /** c-variety: open top (roadster): the greenhouse is only the raked windscreen (no roof, pillars or side glass). */
  openTop?: boolean;
  build(b: Builder, c: RecipeCtx): void;
}

const base: Omit<Recipe, "build"> = {
  cell: 0.128, headroom: 0.4, capRows: 1, chamfer: 1, archScale: 0.98, fenderCells: 1, cabInset: 1, roofInset: 1, bPillar: true, pillarEvery: 0,
  rearGlass: true,
};
/** c-variety: pickup load-bed wall thickness (m). */
const BED_WALL = 0.1;

/** Snap a height to whole cell rows: returns [y0, y1] covering `rows` rows around the row that contains y. */
function rowsAt(b: Builder, y: number, rows = 1): [number, number] {
  const iy = Math.max(0, Math.round(y / b.sy - 0.5 - (rows - 1) / 2));
  return [(iy + 0.5) * b.sy - 0.01, (iy + rows - 0.5) * b.sy + 0.01];
}
/** Wing mirrors: a paint housing at the belt line outside the A pillar (boxy.ts adds the 1-texel glass on its rear face). */
function mirrors(b: Builder, c: RecipeCtx) {
  if (b.cls.omitMirrors) return;
  const { B } = c;
  const z = B.zOf(B.S.cabF) + 0.25;
  const x = Math.min(B.halfW(B.S.cabF) - 0.02, b.cls.width / 2 - b.sx * 0.5 - 0.01); // keep the outermost cell centre in range
  // c-detail: the housing is ONE grid row, snapped to the row holding y (the old 0.8-row range missed every centre on the compact)
  const [y0, y1] = rowsAt(b, B.beltY + b.sy * 0.6, 1);
  b.box(P.Paint, x, x + b.sx * 0.9, y0, y1, z - b.sz * 0.6, z + b.sz * 0.6, true, "mirror");
}

const rows = {
  compact: {
    ...base, cell: 0.119, capRows: 1, bPillar: false,
    build(b, c) {
      mirrors(b, c);
      // c-look10: hatchback roof spoiler: a body-coloured lip on the roof's trailing edge (the hatch look)
      const { B, cls } = c;
      const zr = B.zOf(B.S.roofR) - b.sz*0.42, w = B.halfW(B.S.roofR) * 0.5;
      b.box(P.Paint, -w, w, cls.height - b.sy * 0.13, cls.height + b.sy * 0.48, zr, zr + b.sz * 1.5,false,"hatchLip");
      exhaust(b, c);
    },
  },
  sedan: {
    ...base,
    build(b, c) {
      mirrors(b, c);
      exhaust(b, c);
    },
  },
  taxi: {
    ...base, headroom: 0.5,
    build(b, c) {
      mirrors(b, c);
      exhaust(b, c);
      const { B } = c;
      const roofZ = (B.zOf(B.S.roofR) + B.zOf(B.S.roofF)) / 2;
      // roof sign: lit amber box
      b.box(P.Sign, -b.sx * 1.6, b.sx * 1.6, b.cls.height, b.cls.height + b.sy * 1.05, roofZ - b.sz, roofZ + b.sz);
    },
  },
  police: {
    ...base, headroom: 0.5,
    build(b, c) {
      mirrors(b, c);
      const { B, cls } = c;
      // roof light bar
      const roofZ = (B.zOf(B.S.roofR) + B.zOf(B.S.roofF)) / 2;
      const w = cls.width * 0.5;
      b.box(P.Trim, -w / 2, w / 2, cls.height, cls.height + b.sy * 0.55, roofZ - b.sz * 0.6, roofZ + b.sz * 0.6);
      b.box(P.BarRed, -w / 2, -b.sx * 0.4, cls.height + b.sy * 0.55, cls.height + b.sy * 1.5, roofZ - b.sz * 0.6, roofZ + b.sz * 0.6);
      b.box(P.BarBlue, b.sx * 0.4, w / 2, cls.height + b.sy * 0.55, cls.height + b.sy * 1.5, roofZ - b.sz * 0.6, roofZ + b.sz * 0.6);
      // push bar
      b.box(P.Trim, -cls.width * 0.3, cls.width * 0.3, B.floorY + b.sy * 0.2, B.floorY + b.sy * 1.6, -cls.length / 2 - b.sz * 0.3, -cls.length / 2 + b.sz * 0.4);
      exhaust(b, c);
    },
  },
  sports: {
    ...base, cell: 0.119, capRows: 1, bPillar: false, cabInset: 1, roofInset: 1, archScale: 1.0,
    build(b, c) {
      mirrors(b, c);
      exhaust(b, c);
    },
  },
  tuner: {
    ...base, cell: 0.115, archScale: 1.02,
    build(b, c) {
      const { B, cls } = c;
      mirrors(b, c);
      const tip = cls.length / 2, x = cls.width * 0.30, y = B.bottom(-1);
      b.box(P.Exhaust, x - 0.12, x + 0.12, y - 0.075, y + 0.085, tip - 0.14, tip + 0.035, false, "tailpipe");
      const chin = cls.width * 0.37;
      b.box(P.Gloss, -chin, chin, B.bottom(1) - 0.055, B.bottom(1) + 0.018, -tip - 0.032, -tip + 0.17, false, "fitting");
      for (const u of [0.83, 0.91]) {
        const z = B.zOf(u), w = B.halfW(u), y = B.bottom(u) + (u > 0.9 ? 0.12 : 0.22);
        b.box(P.Trim, w - 0.10, w + 0.045, y, y + 0.043, z - 0.075, z + 0.13, true, "fitting");
      }
    }
  },
  hotHatch: {
    ...base, cell: 0.115, archScale: 1.03,
    build(b, c) {
      mirrors(b, c);
      exhaust(b, c, true);
      const z = c.B.zOf(c.B.S.roofR), w = c.cls.width * 0.39, h = c.cls.height;
      b.box(P.Gloss, -w, w, h - 0.015, h + 0.075, z - 0.095, z + 0.21, false, "hatchLip");
    }
  },
  rallyCar: {
    ...base, cell: 0.11, archScale: 1.07,
    build(b, c) {
      mirrors(b, c);
      exhaust(b, c);
      const { B, cls } = c;
      const z = B.zOf(0.65), y = B.top(0.65);
      b.box(P.Trim, -0.64, 0.64, y - 0.06, y + 0.06, z - 0.06, z + 0.13, false, "fitting");
      for (const x of [0.055, 0.36])
        b.box(P.Gloss, x, x + 0.25, y + 0.05, y + 0.30, z - 0.115, z + 0.075, true, "drivingLamp");
      const roofZ = B.zOf(0.025);
      b.box(P.Paint2, -0.27, 0.27, cls.height, cls.height + 0.115, roofZ - 0.20, roofZ + 0.21, false, "roofScoop");
      for (const axle of [-cls.wheelbase / 2, cls.wheelbase / 2]) {
        const flapZ = axle + cls.wheelRadius * 1.16;
        b.box(P.Trim, cls.track / 2 - cls.wheelWidth * 0.56, cls.width / 2 - 0.012,
          0.10, cls.wheelRadius + 0.13, flapZ, flapZ + 0.045, true, "mudFlap");
      }
    }
  },
  midEngine: {
    ...base, cell: 0.112, cabInset: 1, archScale: 1.01,
    build(b, c) {
      mirrors(b, c);
      exhaust(b, c, true);
      const { B, cls } = c;
      const front = B.zOf(B.S.cabR) + 0.04, rear = B.zOf(-0.82);
      const top = Math.max(B.top(B.S.cabR), B.top(-0.62), B.top(-0.82)) + 0.012;
      const w = cls.width * 0.31;
      b.box(P.Gloss, -w, w, top - 0.10, top, front, rear, false, "fitting");
      for (let i = 0; i < 5; i++) {
        const z = front + (rear - front) * (i + 0.45) / 5;
        b.box(P.Trim, -w + 0.045, w - 0.045, top, top + 0.043, z, z + 0.073, false, "fitting");
      }
    }
  },
  muscle: {
    ...base, cell: 0.128, chamfer: 1, bPillar: true,
    build(b, c) {
      mirrors(b, c);
      const { B, cls } = c;
      // raised hood scoop with a dark intake
      const hz = (B.zOf(B.S.cabF) + B.zOf(0.85)) / 2;
      const top = b.topAt(0, hz);
      b.box(P.Paint, -cls.width * 0.14, cls.width * 0.14, top - 0.01, top + b.sy * 0.9, hz - cls.length * 0.07, hz + cls.length * 0.07);
      exhaust(b, c, true);
    },
  },
  suv: {
    ...base, cell: 0.136, capRows: 2, chamfer: 0, rearGlass: true, cabInset: 1, roofInset: 0, archScale: 1.02,
    build(b, c) {
      mirrors(b, c);
      // c-look10: a roof rack (two rails and two cross bars) over the atlas rails
      const { B, cls } = c;
      const z0 = B.zOf(B.S.roofF) + 0.25, z1 = B.zOf(B.S.roofR) - 0.25;
      const hx = B.halfW(0) * B.S.tumble * 0.74;
      const y0 = cls.height, y1 = cls.height + b.sy * 0.8;
      b.box(P.Silver, hx - b.sx * 0.8, hx, y0, y1, z0, z1, true);
      for (const f of [0.08, 0.92]) { const z = z0 + (z1 - z0) * f; b.box(P.Trim, -hx, hx, y0, y1, z - b.sz * 0.5, z + b.sz * 0.5); }
      exhaust(b, c);
    },
  },
  van: {
    // c-look10: a delivery-blue secondary (the ivory one vanished on the white van): parcel icon, band
    ...base, cell: 0.153, capRows: 2, chamfer: 0, rearGlass: false, bPillar: false, cabInset: 1, roofInset: 0, archScale: 1.02,
    build(b, c) {
      mirrors(b, c);
      exhaust(b, c);
    },
  },
  bus: {
    ...base, cell: 0.204, capRows: 1, chamfer: 0, bPillar: false, pillarEvery: 1.6, rearGlass: true, cabInset: 1, roofInset: 0, archScale: 1.0, headroom: 0.3,
    build(b, c) {
      exhaust(b, c);
      // c-look10: two roof air-conditioning pods (cream) and a big wing mirror on each front corner
      const { B, cls } = c;
      for (const u of [0.15, -0.45]) { const z = B.zOf(u); b.box(P.Paint2, -0.55, 0.55, cls.height, cls.height + b.sy * 0.95, z - 0.6, z + 0.6); }
      const mz = B.zOf(0.955);
      b.box(P.Trim, cls.width / 2 - b.sx * 1.05, cls.width / 2, 1.28, 1.7, mz - b.sz * 0.8, mz + b.sz * 0.2, true, "mirror");
    },
  },
  swat: {
    ...base, cell: 0.153, capRows: 2, chamfer: 0, rearGlass: false, bPillar: false, cabInset: 1, roofInset: 0, headroom: 0.6, archScale: 1.02,
    build(b, c) {
      mirrors(b, c);
      const { B, cls } = c;
      const roofZ = B.zOf(0.1);
      const w = cls.width * 0.62;
      b.box(P.Trim, -w / 2, w / 2, cls.height, cls.height + b.sy * 0.55, roofZ - b.sz * 0.6, roofZ + b.sz * 0.6);
      b.box(P.BarRed, -w / 2, -b.sx * 0.4, cls.height + b.sy * 0.55, cls.height + b.sy * 1.45, roofZ - b.sz * 0.6, roofZ + b.sz * 0.6);
      b.box(P.BarBlue, b.sx * 0.4, w / 2, cls.height + b.sy * 0.55, cls.height + b.sy * 1.45, roofZ - b.sz * 0.6, roofZ + b.sz * 0.6);
      b.box(P.Trim, -cls.width * 0.34, cls.width * 0.34, B.floorY + b.sy * 0.2, B.floorY + b.sy * 1.8, -cls.length / 2 - b.sz * 0.3, -cls.length / 2 + b.sz * 0.4);
      exhaust(b, c);
    },
  },
  // ---- c-variety (wave 4): pickup (open bed + cargo), roadster (open top), ice-cream van (roof cone; the awning is painted)
  pickup: {
    ...base, cell: 0.136, capRows: 1, chamfer: 0, bPillar: false, rearGlass: true, cabInset: 1, roofInset: 0, archScale: 1.04,
    bed: { wall: BED_WALL },
    build(b, c) {
      bedCargo(b, c);
      mirrors(b, c);
      // chunky black push bar: it's the rammer
      const { B, cls } = c;
      b.box(P.Trim, -cls.width * 0.38, cls.width * 0.38, B.floorY + b.sy * 0.1, B.floorY + b.sy * 1.9, -cls.length / 2 - b.sz * 0.35, -cls.length / 2 + b.sz * 0.4);
      exhaust(b, c, true);
    },
  },
  roadster: {
    ...base, cell: 0.119, capRows: 1, chamfer: 1, bPillar: false, rearGlass: false, cabInset: 1, roofInset: 1, archScale: 1.0, headroom: 0.3,
    openTop: true,
    build(b, c) {
      mirrors(b, c);
      rollHoops(b, c);
      exhaust(b, c, true);
    },
  },
  icecream: {
    ...base, cell: 0.153, capRows: 2, chamfer: 0, rearGlass: false, bPillar: false, cabInset: 1, roofInset: 0, archScale: 1.02, headroom: 1.3,
    build(b, c) {
      mirrors(b, c);
      roofCone(b, c);
      exhaust(b, c);
    },
  },
  // f-tanker: a cab-over fuel truck: the cab on the nose, a round tank (stepped boxes) on the chassis deck behind it
  tanker: {
    ...base, cell: 0.204, capRows: 1, chamfer: 0, rearGlass: false, bPillar: false, cabInset: 1, roofInset: 0, archScale: 1.02, headroom: 0.75,
    build(b, c) {
      mirrors(b, c);
      fuelTank(b, c);
      exhaust(b, c);
    },
  },
} satisfies Record<string, Recipe>;
const serviceRecipes = {
  estate: { ...rows.van, cell: .12, rearGlass: true, bPillar: true },
  ambulance: { ...rows.van, cabInset: .55 },
  townVan: { ...rows.van, cell: .12, rearGlass: true },
  minibus: { ...rows.van, rearGlass: true, pillarEvery: 1.08, capRows: 2 },
  keiVan: { ...rows.van, cell: .11, rearGlass: true, cabInset: .4 },
  crewPickup: { ...rows.van, rearGlass: true, bed: { wall: .1 } },
  ladderTruck: { ...rows.van, cell: .17, cabInset: .45, bPillar: true },
  boxTruck: { ...rows.van, cabInset: .55 },
  keiTruck: { ...rows.van, cell: .11, rearGlass: true, cabInset: .5, bed: { wall: .07 } },
  routeBus: { ...rows.bus, cell: .16, cabInset: .45, pillarEvery: 1.26 },
  townBus: { ...rows.bus, cell: .17, cabInset: .55, pillarEvery: 1.47 }
} satisfies Record<string, Recipe>;
export const RECIPES: Record<keyof typeof rows | keyof typeof serviceRecipes, Recipe> = { ...rows, ...serviceRecipes };

/**
 * f-tanker: the round tank: five stacked bands of a 12-gon. Seen from the side every band has the same normal, so the bands carry the
 * roundness in colour: a dark belly, silver flanks, a brushed crown, and a belt in the truck's own colour round the middle. Paint
 * domes on both ends, saddles on the deck, a catwalk with a hatch, an amber hazard placard (lit Sign texels) on each flank and the rear.
 */
function fuelTank(b: Builder, c: RecipeCtx) {
  const { B, cls } = c;
  const deck = B.S.deck * cls.height, r = Math.min(cls.width / 2 - 0.2, 1.05), cy = deck + 0.06 + r;
  const z0 = B.zOf(B.S.cabR) + 0.32, z1 = cls.length / 2 - 0.22, span = z1 - z0, zm = z0 + span * 0.5;
  const bands: [number, number, number, number][] = [[-1, -0.78, 0.55, P.Trim], [-0.78, -0.4, 0.88, P.Chrome], [-0.4, 0.4, 1, P.Paint2], [0.4, 0.78, 0.88, P.Paint2], [0.78, 1, 0.55, P.Silver]];
  for (const [y0, y1, w, part] of bands) b.box(part, -r * w, r * w, cy + r * y0, cy + r * y1, z0 + 0.14, z1 - 0.14);
  for (const [y0, y1, w] of bands) for (const [za, zb] of [[z0, z0 + 0.14], [z1 - 0.14, z1]]) b.box(P.Paint, -r * w * 0.9, r * w * 0.9, cy + r * y0 * 0.9, cy + r * y1 * 0.9, za, zb);
  b.box(P.Paint, -r - 0.02, r + 0.02, cy - r * 0.16, cy + r * 0.16, z0 + 0.5, z1 - 0.5); // the belt
  for (const f of [0.22, 0.78]) b.box(P.Trim, -r * 0.7, r * 0.7, deck, cy - r * 0.7, z0 + span * f - 0.16, z0 + span * f + 0.16);
  b.box(P.Trim, -0.22, 0.22, cy + r, cy + r + 0.06, z0 + 0.3, z1 - 0.3);
  b.box(P.Silver, -0.3, 0.3, cy + r + 0.06, cy + r + 0.2, zm - 0.3, zm + 0.3);
  for (const sg of [-1, 1]) b.box(P.Sign, Math.min(sg * (r + 0.02), sg * (r + 0.05)), Math.max(sg * (r + 0.02), sg * (r + 0.05)), cy - 0.3, cy + 0.3, zm - 0.3, zm + 0.3);
  b.box(P.Sign, -0.3, 0.3, cy - 0.3, cy + 0.3, z1, z1 + 0.03);
}

/** c-variety: pickup load-bed rail height (m above ground: just under the cab's window line). */
export const bedRail = (B: BodyProfile) => B.beltY - 0.05;

/** c-variety: cargo in the pickup bed: crates in the secondary colour (wood by default) and a silver tool chest behind the cab. */
function bedCargo(b: Builder, c: RecipeCtx) {
  const { B, cls } = c;
  const floor = B.S.deck * cls.height;
  const zCab = B.zOf(B.S.cabR);
  const hw = cls.width / 2 - BED_WALL - 0.06;
  b.box(P.Silver, -hw, hw, floor + 0.01, floor + b.sy * 2.2, zCab + 0.14, zCab + 0.14 + b.sz * 3);
  if (cls.emptyBed) return; // Leave its slatted load deck free for mounted cargo.
  const zMid = (zCab + cls.length / 2) / 2 + 0.1;
  b.box(P.Paint2, cls.width * 0.04, cls.width * 0.36, floor + 0.01, floor + b.sy * 2.6, zMid - 0.34, zMid + 0.16);
  b.box(P.Paint2, -cls.width * 0.38, -cls.width * 0.08, floor + 0.01, floor + b.sy * 1.6, zMid + 0.2, zMid + 0.7);
}

/**
 * c-variety: the ice-cream van's roof sign: an upside-down waffle cone (lit amber Sign texels: it glows at night) stacked from
 * shrinking boxes, a vanilla scoop (secondary) and a cherry (tail-lamp red). Over the cargo box, behind the cab.
 */
function roofCone(b: Builder, c: RecipeCtx) {
  const { B, cls } = c;
  const z = B.zOf(-0.12);
  let y = cls.height;
  const row = (part: number, half: number) => { b.box(part, -half, half, y + 0.005, y + b.sy - 0.005, z - half, z + half); y += b.sy; };
  for (const half of [0.08, 0.17, 0.17, 0.32]) row(P.Sign, half);
  row(P.Paint2, 0.47); row(P.Paint2, 0.47); row(P.Paint2, 0.32);
  row(P.Tail, 0.08);
}

/** c-variety: roadster headrest fairings (roll hoops) on the rear deck behind the two seats. */
function rollHoops(b: Builder, c: RecipeCtx) {
  const { B, doorF } = c;
  // right behind the seat backs (boxy.ts seats: back at seatZ + 0.08 .. + 0.22, seatZ = hinge + 0.78 door lengths)
  const z = doorF.hingeZ + doorF.length * 0.78 + 0.22;
  const x = Math.max(0.28, B.halfW(0) * 0.42);
  // low, long humps (longer than tall, stepped down toward the tail) so they read as fairings, not cubes
  for (const sg of [-1, 1]) {
    b.box(P.Paint, sg * x - 0.14, sg * x + 0.14, B.beltY - 0.02, B.beltY + b.sy * 1.5, z, z + 0.24, false, "fairing");
    b.box(P.Paint, sg * x - 0.1, sg * x + 0.1, B.beltY - 0.02, B.beltY + b.sy * 0.6, z + 0.25, z + 0.62, false, "fairing");
  }
}

/** Two chrome exhaust tips under the rear bumper (left; muscle: both sides). */
function exhaust(b: Builder, c: RecipeCtx, dual = false) {
  const { cls, iyFloor } = c;
  const z = cls.length / 2;
  const y = (iyFloor + 0.5) * b.sy;
  const xs = dual ? [-cls.width * 0.3, cls.width * 0.3] : [-cls.width * 0.3];
  for (const x of xs) {
    b.box(P.Exhaust, x - b.sx * 0.4, x + b.sx * 0.4, y - b.sy * 0.3, y + b.sy * 0.3, z - b.sz * 0.2, z + b.sz * 0.9);
  }
}

/** Optional spoiler kits at the deck: lip (ducktail), wing on stanchions, tall wing. */
export function spoilers(b: Builder, c: RecipeCtx, o: { wingZ: number; wingW: number }) {
  const { B, cls } = c;
  // c-variety: a pickup's kits sit on the bed rails / tailgate top (the deck at the centre line is the bed floor)
  const bed = !!RECIPES[cls.recipe].bed;
  const deck = cls.loadRoof ?? (bed ? bedRail(B) : b.topAt(0, B.zOf(-0.86)) || B.top(-0.86));
  const zR = o.wingZ;
  const hw = o.wingW / 2;
  // lip: a one-voxel ducktail along the trailing edge (pickup: along the tailgate top)
  if (bed) b.kit(P.SpoilerA, -cls.width * 0.46, cls.width * 0.46, deck, deck + b.sy * 0.9, cls.length / 2 - 0.2, cls.length / 2 + 0.02);
  else b.kit(P.SpoilerA, -cls.width * 0.4, cls.width * 0.4, deck, deck + b.sy * 0.9, B.zOf(-0.84), B.zOf(-0.93));
  // wing: blade on two stanchions (its own columns, so the tall wing can use different ones)
  const wing = (part: number, stanX: number, h0: number, h1: number, zA: number, zB: number, span: number) => {
    b.kit(part, stanX - b.sx * 0.6, stanX + b.sx * 0.6, deck, deck + b.sy * h0, zR - b.sz * 0.5, zR + b.sz * 0.5, true);
    b.kit(part, -span, span, deck + b.sy * h0, deck + b.sy * h1, zR - b.sz * zA, zR + b.sz * zB);
  };
  wing(P.SpoilerB, bed ? cls.width / 2 - b.sx * 0.7 : b.sx * 2.5, 2, 3, 1.2, 0.6, hw);
  // tall wing: higher and wider
  wing(P.SpoilerC, bed ? cls.width / 2 - b.sx * 0.7 : b.sx * 3.5, 4, 5, 1.4, 0.8, hw * 1.1);
}
