// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/livery-paint.ts.
/**
 * render/vehicles/livery-paint.ts — the pixel painter of the car livery atlas (stream c-look, wave 2).
 *
 * Paints every class DIRECTLY IN METRES at VEHICLE_LOOK.texelsPerMetre (16 px/m): no projection of the coarse voxel recipe grid any
 * more (the old march gave staircase pillars, ragged two-tone edges and lamps that never landed on vans / buses). Each atlas texel of a
 * region (right / left / top / front / rear) knows the body-frame point it covers (the lofted body of boxy.ts samples the same
 * profile.ts functions) and a per-class "paint job" decides what is there:
 *   paint / two-tone bands / stripes (Stripe), sills + bumpers + cladding (Trim), wheel wells (Well), glass + pillars (greenhouse),
 *   head / tail lamps (3-tone: bezel, lens, bright core), grille slats, indicators, reflectors, door shut lines + handles, plate glyph
 *   blocks, lettering (POLICE, SWAT, TAXI, bus destination board), badges, per-class details (hood vents, side intakes, roof stripe ...).
 * A texel stores  R  part id (vehicles/parts.ts),  G  shade byte (SHADE_ONE = 1.0: panel lines, highlights, ramps),
 *                 B  effect id: 1..8 plate glyph block, FX_CORE lens core, FX_RIM lens bezel (the material boosts / dims their glow).
 * The tables below are pure data per class: add a car = add an entry to LOOKS (+ a recipe/profile), see ARCHITECTURE.md "Add a car".
 */
import { busBody } from "./car-config";
import type { VehicleClass } from "./car-config";
import { VEHICLE_LOOK } from "./car-config";
import { bodyProfile, doorFrame } from "./profile";
import { hardwareParts, P } from "./parts";
import { RECIPES } from "./recipes";
import type { ClassLivery, RegionKey } from "./livery";
import { SHADE_ONE, FX_CORE, FX_RIM, Cv, clamp, isPaint, sh, type Ctx, type LampSpec, type Look } from "./livery-kit";
import { decorate } from "./livery-detail";

const LAMP_DEFAULT: LampSpec = { x0: 0.5, x1: 0.98, h: 0.13, drop: 0.07, shape: "rect" };
const base: Look = {
  head: { ...LAMP_DEFAULT, x0: 0.4, h: 0.14 }, tail: LAMP_DEFAULT, grille: { w: 0.34, chrome: false },
  bumperPart: P.Trim, bumperH: 0.22, sill: 0.1, sillPart: P.Trim, plate: true, doors: 2,
};

const pressed: Look = { ...base, head: { x0: .61, x1: .91, h: .14, drop: .05, shape: "rect" },
  grille: { w: .45, chrome: false, slots: true, hFull: true }, bumperH: .10,
  tail: { x0: .63, x1: .94, h: .20, drop: .055, shape: "rect" } };
const square: Look = { ...base, head: { x0: .47, x1: .85, h: .22, drop: .055, shape: "rect" },
  grille: { w: .38, chrome: true }, bumperH: .16, tail: { x0: .49, x1: .94, h: .17, drop: .06, shape: "rect" } };
const bright: Look = { ...base, head: { x0: .61, x1: .97, h: .17, drop: .035, shape: "rect" },
  grille: { w: .56, chrome: true, hFull: true }, bumperPart: P.Chrome, bumperH: .12, chromeSill: true };

const rows = {
  pressed, square, bright,
  citySquare: { ...square, bezel: true },
  desertSill: { ...bright, sillPart: P.Paint2, sill: .23 },
  touringTail: { ...pressed, tail: { x0: .64, x1: .94, h: .38, drop: .02, shape: "tall" } },
  estate: { ...pressed, tail: { ...pressed.tail, h: .31, shape: "tall" } },
  ambulance: { ...bright, bumperH: .19, grille: { w: .55, chrome: true, hFull: true } },
  townVan: { ...pressed, clad: .11, doors: 1 },
  minibus: { ...bright, head: { ...bright.head, h: .23 }, bumperH: .18 },
  keiVan: { ...square, head: { ...square.head, x0: .53, h: .24 }, doors: 1 },
  crewPickup: { ...bright, grille: { w: .63, chrome: true, hFull: true }, clad: .14 },
  ladderTruck: { ...bright, head: { ...square.head, x0: .66, x1: .96, h: .24 }, bumperH: .23 },
  boxTruck: { ...base, grille: { w: .52, chrome: false, hFull: true }, doors: 1 },
  keiTruck: { ...square, grille: { w: .39, chrome: false, slots: true }, bumperH: .11 },
  routeBus: { ...square, head: { ...square.head, x0: .67, h: .21 }, bumperH: .18 },
  townBus: { ...pressed, tail: { ...pressed.tail, h: .35, shape: "tall" } },
  wideChrome: { ...bright, grille: { w: .71, chrome: true, hFull: true },
    head: { x0: .72, x1: .98, h: .21, drop: .045, shape: "rect" } },
  pressedSport: { ...pressed, head: { x0: .54, x1: .91, h: .14, drop: .02, shape: "wedge" },
    tail: { x0: .28, x1: .85, h: .12, drop: .04, shape: "strip" } },
  squareSport: { ...square, head: { x0: .44, x1: .88, h: .16, drop: .025, shape: "rect" },
    tail: { x0: .22, x1: .91, h: .31, drop: .03, shape: "quad" }, bumperPart: P.Gloss },
  brightSport: { ...bright, bumperH: .065, head: { x0: .50, x1: .96, h: .17, drop: .025, shape: "rect" },
    tail: { x0: .25, x1: .93, h: .13, drop: .05, shape: "strip" } },
  // c-look10: the compact gets bug-eye round headlamps and tall hatchback tail lamps (its own face, not a small sedan)
  compact: { ...base, head: { x0: 0.4, x1: 0.8, h: 0.3, drop: 0.03, shape: "round" }, tail: { x0: 0.8, x1: 0.99, h: 0.34, drop: 0.07, shape: "tall" }, grille: { w: 0.3, chrome: false }, stripe: 0.16, doors: 1 },
  sedan: { ...base, grille: { w: 0.34, chrome: true }, stripe: 0.16 },
  taxi: { ...base },
  police: { ...base },
  sports: { ...base, head: { x0: 0.4, x1: 0.98, h: 0.11, drop: 0.05, shape: "wedge" }, tail: { x0: 0.3, x1: 0.98, h: 0.1, drop: 0.06, shape: "strip" }, grille: { w: 0.4, chrome: false, hFull: true }, bumperPart: P.Gloss, bumperH: 0.2, sill: 0.16, sillPart: P.Gloss, stripe: 0.2, doors: 1 },
  tuner: { ...base, head: { x0: 0.43, x1: 0.95, h: 0.14, drop: 0.045, shape: "wedge" },
    tail: { x0: 0.29, x1: 0.94, h: 0.29, drop: 0.065, shape: "quad" }, grille: { w: 0.52, chrome: false, hFull: true },
    bumperPart: P.Gloss, bumperH: 0.15, sillPart: P.Gloss, sill: 0.10, doors: 1 },
  hotHatch: { ...base, head: { x0: 0.5, x1: 0.97, h: 0.17, drop: 0.055, shape: "wedge" },
    tail: { x0: 0.63, x1: 0.91, h: 0.32, drop: 0.07, shape: "tall" }, grille: { w: 0.53, chrome: false, hFull: true },
    bumperPart: P.Gloss, bumperH: 0.13, clad: 0.035, sill: 0.06, doors: 1 },
  rallyCar: { ...base, head: { x0: 0.46, x1: 0.94, h: 0.16, drop: 0.07, shape: "rect" },
    tail: { x0: 0.35, x1: 0.93, h: 0.21, drop: 0.1, shape: "rect" }, grille: { w: 0.38, chrome: true },
    bumperH: 0.18, sill: 0.085, doors: 1 },
  tourer: { ...base, roundBeams: { centres: [0.73], radius: 0.15, drop: 0.075 }, head: { x0: 0.51, x1: 0.91, h: 0.27, drop: 0.025, shape: "round" },
    tail: { x0: 0.39, x1: 0.84, h: 0.16, drop: 0.07, shape: "rect" }, grille: { w: 0.51, chrome: true, hFull: true },
    bumperPart: P.Chrome, bumperH: 0.09, sill: 0.085, doors: 1 },
  midEngine: { ...base, head: { x0: 0.34, x1: 0.93, h: 0.11, drop: 0.045, shape: "wedge" },
    tail: { x0: 0.18, x1: 0.94, h: 0.095, drop: 0.07, shape: "strip" }, grille: { w: 0.66, chrome: false },
    bumperPart: P.Gloss, bumperH: 0.17, sillPart: P.Gloss, sill: 0.10, doors: 1 },
  fastback: { ...base, roundBeams: { centres: [0.42, 0.76], radius: 0.132, drop: 0.19 }, head: { x0: 0.32, x1: 0.95, h: 0.31, drop: 0.04, shape: "quad" }, tail: { x0: 0.4, x1: 0.92, h: 0.2, drop: 0.08, shape: "rect" }, grille: { w: 0.96, chrome: false, hFull: true }, bumperH: 0.13, doors: 1 },
  muscle: { ...base, head: { x0: 0.33, x1: 0.98, h: 0.32, drop: 0.04, shape: "quad" }, tail: { x0: 0.3, x1: 0.98, h: 0.14, drop: 0.08, shape: "rect" }, grille: { w: 0.31, chrome: true, hFull: true }, bumperPart: P.Chrome, bumperH: 0.14, chromeSill: true, stripe: 0.26, doors: 1 },
  suv: { ...base, head: { x0: 0.42, x1: 0.97, h: 0.2, drop: 0.08, shape: "rect" }, tail: { x0: 0.72, x1: 0.98, h: 0.34, drop: 0.1, shape: "tall" }, grille: { w: 0.4, chrome: false, hFull: true }, bumperH: 0.26, sill: 0.1, clad: 0.28, stripe: 0.16 },
  van: { ...base, head: { x0: 0.42, x1: 0.97, h: 0.2, drop: 0.08, shape: "rect" }, tail: { x0: 0.8, x1: 0.98, h: 0.56, drop: 0.14, shape: "tall" }, grille: { w: 0.42, chrome: false, hFull: true }, bumperH: 0.26, clad: 0.12, doors: 1 },
  bus: { ...base, head: { x0: 0.72, x1: 0.98, h: 0.2, drop: 0.1, shape: "rect", y0: 0.62 }, tail: { x0: 0.72, x1: 0.98, h: 0.45, drop: 0.1, shape: "tall", y0: 0.8 }, grille: { w: 0.3, chrome: false }, bumperH: 0.2, clad: 0.0 , doors: 2 },
  swat: { ...base, head: { x0: 0.42, x1: 0.97, h: 0.2, drop: 0.08, shape: "rect" }, tail: { x0: 0.8, x1: 0.98, h: 0.56, drop: 0.14, shape: "tall" }, grille: { w: 0.42, chrome: false, hFull: true }, bumperH: 0.28, clad: 0.16, doors: 1 },
  // c-variety: pickup = big chrome-framed truck grille, tall tail lamps on the bed corners (y0: the tailgate's upper corners), fender
  // cladding; roadster = round headlamps, chrome bumpers + a small chrome grille, slim tail strip; ice-cream van = retro chrome
  pickup: { ...base, head: { x0: 0.5, x1: 0.97, h: 0.2, drop: 0.07, shape: "rect" }, tail: { x0: 0.8, x1: 0.99, h: 0.32, drop: 0, shape: "tall", y0: 0.94 }, grille: { w: 0.48, chrome: true, hFull: true }, bumperH: 0.26, sill: 0.1, clad: 0.14, stripe: 0.18, doors: 1 },
  roadster: { ...base, roundBeams: { centres: [0.69], radius: 0.145, drop: 0.035 }, head: { x0: 0.24, x1: 0.62, h: 0.22, drop: 0.03, shape: "round" }, tail: { x0: 0.42, x1: 0.95, h: 0.1, drop: 0.05, shape: "strip" }, grille: { w: 0.2, chrome: true }, bumperPart: P.Chrome, bumperH: 0.12, sill: 0.08, stripe: 0.2, doors: 1 },
  icecream: { ...base, head: { x0: 0.46, x1: 0.94, h: 0.22, drop: 0.08, shape: "round" }, tail: { x0: 0.8, x1: 0.98, h: 0.5, drop: 0.14, shape: "tall" }, grille: { w: 0.4, chrome: true, hFull: true }, bumperPart: P.Chrome, bumperH: 0.22, sill: 0.1, doors: 1 },
  // f-tanker: a flat truck face: square lamps low on the cab, a wide black grille, tall tail lamps on the chassis corners
  tanker: { ...base, head: { x0: 0.6, x1: 0.97, h: 0.16, drop: 0.12, shape: "rect" }, tail: { x0: 0.78, x1: 0.98, h: 0.5, drop: 0.1, shape: "tall" }, grille: { w: 0.5, chrome: true, hFull: true }, bumperH: 0.24, sill: 0.1, clad: 0.1, doors: 1 },
} satisfies Record<string, Look>;
export const LOOKS: Record<keyof typeof rows, Look> = rows;

function makeCtx(cls: VehicleClass): Ctx {
  const B = bodyProfile(cls);
  const rc = RECIPES[cls.recipe];
  const L = cls.length;
  const stock = LOOKS[cls.look] ?? base;
  const look = cls.bumper ? { ...stock, bumperPart:hardwareParts[cls.bumper] } : stock;
  const archR = Math.max(cls.wheelRadius * rc.archScale + 0.01, cls.wheelRadius + 0.035);
  // plan-view corner: the first station from the nose where the plan outline turns steeper than 45 degrees (side vs front dominance)
  let corner = 0.5;
  for (let k = 0; k < 60; k++) {
    const u = 1 - k * 0.005, u2 = u - 0.005;
    const slope = (B.halfW(u2) - B.halfW(u)) / (0.005 * L / 2);
    if (slope < 1) { corner = (1 - u) * L / 2; break; }
  }
  let h = 2166136261;
  for (let i = 0; i < cls.look.length; i++) h = Math.imul(h ^ cls.look.charCodeAt(i), 16777619);
  return {
    cls, B, look, W: cls.width, L, H: cls.height, hw: cls.width / 2, tpm: VEHICLE_LOOK.texelsPerMetre,
    axF: L / 2 - cls.wheelbase / 2, axR: L / 2 + cls.wheelbase / 2, archR,
    df: doorFrame(cls), noseTop: B.top(0.985), tailTop: B.top(-0.985), noseBot: B.bottom(1), tailBot: B.bottom(-1),
    corner, seed: h >>> 0, rc,
  };
}

/** Region-local texel → body-frame point tables. */
function mapRegion(c: Ctx, cv: Cv) {
  const { B, L, W, tpm } = c;
  const endU = (ax: number, front: boolean) => {
    // station u ∈ [0.55, 1] (front) / [-1, -0.55] (rear) where the plan outline reaches |x| = ax
    let lo = 0.55, hi = 1;
    if (ax >= B.halfW(front ? lo : -lo)) return front ? lo : -lo;
    for (let k = 0; k < 16; k++) {
      const mid = (lo + hi) / 2;
      if (B.halfW(front ? mid : -mid) > ax) lo = mid; else hi = mid;
    }
    return front ? (lo + hi) / 2 : -(lo + hi) / 2;
  };
  const side = cv.key === "right" || cv.key === "left", top = cv.key === "top";
  for (let i = 0; i < (top ? cv.h : cv.w); i++) {
    let x = (i + 0.5 - cv.w / 2) / tpm;
    let z = (i + 0.5) / tpm - L / 2;
    let u = clamp(-z / (L / 2), -1, 1);
    let y = 0;
    if (side) x = (cv.key === "right" ? 1 : -1) * B.halfW(u);
    else if (top) {
      y = Math.max(B.top(u), B.roof(u) > B.top(u) + 0.02 && u > B.S.cabR && u < B.S.cabF ? B.roof(u) : 0);
    } else {
      u = endU(Math.abs(x), cv.key === "front");
      z = B.zOf(u);
    }
    for (let j = 0; j < (top ? cv.w : cv.h); j++) {
      const k = top ? i * cv.w + j : j * cv.w + i;
      cv.X[k] = top ? (j + 0.5 - cv.w / 2) / tpm : x;
      cv.Y[k] = top ? y : (j + 0.5) / tpm;
      cv.Z[k] = z; cv.U[k] = u;
      cv.F[k] = z + L / 2; cv.R[k] = L / 2 - z;
    }
  }
  void W;
}

// ------------------------------------------------------------------ lamps
/**
 * Lamp texel class at (ax, y) of a lamp spec on an end face: 0 = no lamp, 1 = bezel, 2 = lens, 3 = bright core,
 * 4 = the dimmer high-beam lens ring of a quad headlamp, 5 = the clear reverse lens (rear only; white when backing up).
 * Tall lamps (compact, SUV, van, bus, pickup, ice-cream, SWAT) put the reverse lens in their LOWER third, not at the lamp's middle:
 */
function lampAt(c: Ctx, sp: LampSpec, front: boolean, ax: number, y: number): number {
  const top = (front ? c.noseTop : c.tailTop) - sp.drop;
  const y1 = sp.y0 !== undefined ? sp.y0 + sp.h : top;
  const y0 = sp.y0 !== undefined ? sp.y0 : top - sp.h;
  const a0 = sp.x0 * c.hw, a1 = sp.x1 * c.hw;
  if (ax < a0 - 1e-6 || ax > a1 + 1e-6) return 0;
  const tpm = c.tpm;
  const nxr = (ax - a0) / Math.max(1e-6, a1 - a0); // 0 inner .. 1 outer
  let by0 = y0, by1 = y1;
  if (sp.shape === "wedge") { by0 = y0 + (1 - nxr) * (y1 - y0) * 0.55; by1 = y1 - nxr * 0.0; }
  if (sp.shape === "strip") { by0 = y0; by1 = y1; }
  if (y < by0 - 1e-6 || y > by1 + 1e-6) return 0;
  const wt = Math.max(1, Math.round((a1 - a0) * tpm)), ht = Math.max(1, Math.round((by1 - by0) * tpm));
  const ix = Math.min(wt - 1, Math.floor((ax - a0) * tpm)), iy = Math.min(ht - 1, Math.floor((y - by0) * tpm));
  if (sp.shape === "round") {
    // a pixel circle in the middle of the box
    const r = Math.min(wt, ht) / 2;
    const cx = wt / 2, cy = ht / 2;
    const d = Math.hypot(ix + 0.5 - cx, iy + 0.5 - cy);
    if (d > r) return 0;
    if (d > r - 1.05) return 1;
    if (d < 1.6 && ix + 0.5 <= cx + 0.1 && iy + 0.5 >= cy - 0.1) return 3;
    return 2;
  }
  if (sp.shape === "quad") {
    // c-detail: quad round lamps (muscle): two pixel circles side by side, each a chrome bezel ring around a lens with a bright
    // centre; the inner lamp is the high beam (a dimmer lens ring, the bright core stays)
    const cw = Math.floor(wt / 2), cell = ix < cw ? 0 : 1, lx = ix - cell * cw;
    const r = Math.min(cw, ht) / 2;
    const d = Math.hypot(lx + 0.5 - cw / 2, iy + 0.5 - ht / 2);
    if (d > r + 0.05) return 0;
    if (d > r - 1.05) return 1;
    if (!front && cell === 0 && d < 1.2) return 5;
    if (d < 0.75) return 3;
    return cell === 0 ? 4 : 2;
  }
  // rounded corners on lamps big enough to carry them
  if (wt >= 5 && ht >= 3 && sp.shape !== "strip" && (ix === 0 || ix === wt - 1) && (iy === 0 || iy === ht - 1)) return 0;
  if (sp.shape === "tall") {
    if (ht >= 5 && wt >= 3) {
      if (ix === 0 || ix === wt - 1 || iy === 0 || iy === ht - 1) return 1;
      // vertical split: brake core in the upper third, c-look10: a clear reverse lens (white when backing up) in the lower third
      if (!front && iy <= Math.min(3, Math.floor(ht / 3))) return 5;
      return iy >= ht - 3 && iy < ht - 1 && ix === 1 ? 3 : 2;
    }
    return ix === 0 || ix === wt - 1 ? 1 : 2;
  }
  if (sp.shape === "strip") {
    if (ht >= 4 && (iy === 0 || iy === ht - 1)) return 1;
    if (!front && ix < 2) return 5; // c-look10: the inner end of the strip is the reverse lens
    // a core every 5 texels along the strip (sport brake blocks)
    return ix % 5 === 2 ? 3 : 2;
  }
  const edge = ix === 0 || ix === wt - 1 || iy === 0 || iy === ht - 1;
  if (ht >= 4 && wt >= 5 && edge) return 1;
  // c-look10: the inner two columns of a wide rear lamp are the reverse lens
  if (!front && wt >= 6 && ix >= 1 && ix <= Math.max(2, Math.round(wt * 0.2)) && !edge) return 5;
  if (!front && ht < 4 && ix < Math.min(2,Math.ceil(wt/3))) return 5;
  // bright core: two texels at the outer top of the lens
  if (iy >= ht - 2 && ix >= wt - 3 && ix < wt - 1 && ht >= 3) return 3;
  if (ht < 4 && iy === ht - 1 && ix >= wt - 3) return 3;
  return 2;
}

// ------------------------------------------------------------------ the five regions
function paintSide(c: Ctx, cv: Cv) {
  const { B, L, look, cls, df } = c;
  const right = cv.key === "right";
  for (let j = 0; j < cv.h; j++) {
    for (let i = 0; i < cv.w; i++) {
      const k = j * cv.w + i;
      const f = cv.F[k], rr = cv.R[k], y = cv.Y[k], u = cv.U[k];
      let p: number = P.Paint;
      let fx = 0;
      const bot = B.bottom(u);
      // wheel arch: inner wall + a lip ring on cladded classes
      let well = false;
      for (const ax of [c.axF, c.axR]) {
        const dz = f - ax;
        if (Math.abs(dz) < c.archR) { const top = cls.wheelRadius + Math.sqrt(c.archR * c.archR - dz * dz); if (y < top) well = true; }
      }
      if (well) p = P.Well;
      else if (y < bot + look.sill) p = look.sillPart;
      else if (look.clad !== undefined && look.clad > 0 && y < bot + look.sill + look.clad) p = P.Trim;
      // arch lip ring (fender trim) on the cladded classes and the bus
      if (!well && (look.clad || cls.look === "bus")) {
        for (const ax of [c.axF, c.axR]) {
          const d = Math.hypot(f - ax, y - cls.wheelRadius);
          if (d >= c.archR && d < c.archR + 0.07 && y > cls.wheelRadius - 0.02) p = P.Trim;
        }
      }
      // bumpers wrap onto the flank at both ends
      const bumpLen = 0.24;
      if ((f < bumpLen || rr < bumpLen) && y < bot + look.bumperH) p = look.bumperPart;
      // lamps wrap around the corner
      const hy1 = c.noseTop - look.head.drop, hy0 = look.head.y0 ?? hy1 - look.head.h;
      const hy1b = look.head.y0 !== undefined ? look.head.y0 + look.head.h : hy1;
      if (f < c.corner + 0.1 && y >= hy0 - 1e-6 && y <= hy1b + 1e-6 && f < 0.34 && look.head.shape !== "round" && look.head.shape !== "quad") { p = P.Head; fx = f < 0.14 ? FX_CORE : FX_RIM; }
      const ty1 = look.tail.y0 !== undefined ? look.tail.y0 + look.tail.h : c.tailTop - look.tail.drop;
      const ty0 = look.tail.y0 ?? ty1 - look.tail.h;
      if (rr < c.corner + 0.1 && y >= ty0 - 1e-6 && y <= ty1 + 1e-6 && rr < 0.3) { p = P.Tail; fx = rr < 0.12 ? FX_CORE : FX_RIM; }
      cv.part[k] = p; cv.fx[k] = fx;
    }
  }
  void L; void df; void right;
}

function paintEnd(c: Ctx, cv: Cv, front: boolean) {
  const { B, look, W } = c;
  const hwN = c.hw;
  const sp = front ? look.head : look.tail;
  const topY = front ? c.noseTop : c.tailTop;
  const botY = front ? c.noseBot : c.tailBot;
  for (let j = 0; j < cv.h; j++) {
    for (let i = 0; i < cv.w; i++) {
      const k = j * cv.w + i;
      const ax = Math.abs(cv.X[k]), y = cv.Y[k], u = cv.U[k];
      let p: number = P.Paint;
      let fx = 0;
      const bot = B.bottom(u);
      if (y < bot + 0.06 && cv.part[k] === P.Paint) p = P.Trim; // splitter lip / diffuser edge
      if (y < bot + look.bumperH) p = look.bumperPart;
      // grille (front) in the bumper + above it
      if (front && look.grille) {
        const gw = look.grille.w * hwN;
        const gy0 = bot + look.bumperH + 0.03;
        const gy1 = look.grille.hFull ? Math.max(gy0 + 0.1, topY - 0.05) : Math.min(topY - 0.05, gy0 + 0.1);
        if (ax < gw && y >= gy0 && y < gy1) p = P.Grille;
        // lower intake slot in the bumper
        if (ax < gw * 0.8 && y >= bot + 0.05 && y < bot + look.bumperH - 0.04 && look.bumperPart !== P.Chrome) p = P.Grille;
      }
      if (c.cls.look === "hotHatch" && p === P.Grille && ((i + (j & 1)) % 3 === 0)) p = P.Trim;
      // lamps
      if (front && look.bezel && ax >= sp.x0*hwN-.065 && ax <= sp.x1*hwN+.065 &&
          y <= topY-sp.drop+.065 && y >= topY-sp.drop-sp.h-.065) p = P.Gloss;
      const lm = front && look.roundBeams ? 0 : lampAt(c, sp, front, ax, y);
      if (lm) {
        p = front ? P.Head : lm === 5 ? P.Reverse : P.Tail;
        fx = lm === 3 ? FX_CORE : lm === 1 || lm === 4 ? FX_RIM : 0;
        if (lm === 1 && (sp.shape === "round" || sp.shape === "quad")) p = P.Chrome;
      }
      cv.part[k] = p; cv.fx[k] = fx;
    }
  }
  void W;
}

function paintTop(c: Ctx, cv: Cv) {
  const { B, look, cls } = c;
  for (let j = 0; j < cv.h; j++) {
    for (let i = 0; i < cv.w; i++) {
      const k = j * cv.w + i;
      const ax = Math.abs(cv.X[k]), u = cv.U[k];
      let p: number = P.Paint;
      if (look.stripe && ax < look.stripe / 2 && cv.F[k] > 0.25 && cv.R[k] > 0.25 && cls.look !== "police" && cls.look !== "taxi") p = P.Stripe;
      void B; void u;
      cv.part[k] = p;
    }
  }
}

// ------------------------------------------------------------------ greenhouse (glass, pillars, roof)
function greenhouse(c: Ctx, cv: Cv) {
  const { cls, B } = c;
  const S = B.S, rc = c.rc, tpm = c.tpm;
  const H = cls.height, belt = B.beltY;
  const capH = rc.capRows * 0.128;
  const roofPart = cls.look === "police" || cls.look === "taxi" ? P.Paint : cls.look === "swat" ? P.Paint2 : P.Stripe;
  const inset = 0.128 * rc.cabInset + 0.02;
  const frame = 1.2 / tpm, pillar = 1.6 / tpm;
  const df = c.df;
  const bZ = df.hingeZ + df.length;
  const set = (i: number, j: number, p: number) => { cv.part[j * cv.w + i] = p; cv.fx[j * cv.w + i] = 0; };
  for (let j = 0; j < cv.h; j++) {
    for (let i = 0; i < cv.w; i++) {
      const a = (i + 0.5) / tpm, cc = (j + 0.5) / tpm;
      if (cv.key === "right" || cv.key === "left") {
        const z = a - cls.length / 2, y = cc, u = -z / (cls.length / 2);
        if (u < S.cabR || u > S.cabF || y < belt - 0.02) continue;
        const ry = B.roof(u);
        if (y > ry + 0.02) continue;
        const flat = u >= S.roofR && u <= S.roofF;
        if (flat && y > H - capH) set(i, j, roofPart);
        else if (u < S.glassRear) set(i, j, P.Paint); // van / SWAT cargo panels: plain paint, no window frame
        else if (ry - (flat ? capH : 0) - y < (flat ? frame : pillar) || y - belt < frame) set(i, j, P.Gloss);
        else if (rc.bPillar && Math.abs(z - bZ) < pillar) set(i, j, P.Gloss);
        else if (rc.pillarEvery && (z + cls.length / 2) % rc.pillarEvery < .085) set(i, j, P.Gloss);
        else set(i, j, P.Glass);
      } else if (cv.key === "front" || cv.key === "rear") {
        const x = (i + 0.5 - cv.w / 2) / tpm, y = cc;
        if (y < belt - 0.02 || y > H + 0.02) continue;
        const uEnd = cv.key === "front" ? S.cabF : S.cabR, uRoof = cv.key === "front" ? S.roofF : S.roofR;
        const hb = B.halfW(uEnd) - inset, hr = (B.halfW(uRoof) - inset) * S.tumble;
        const t = clamp((y - belt) / Math.max(0.05, H - belt), 0, 1);
        const hw = hb + (hr - hb) * t;
        if (Math.abs(x) > hw + 0.02) continue;
        if (cv.key === "rear" && !rc.rearGlass) continue; // solid rear doors keep their own livery (tail lamps, seams)
        if (H - y < frame * 1.5 || hw - Math.abs(x) < pillar || y - belt < frame) set(i, j, P.Gloss);
        else set(i, j, P.Glass);
      } else {
        const x = (i + 0.5 - cv.w / 2) / tpm, z = cc - cls.length / 2, u = -z / (cls.length / 2);
        if (u < S.cabR || u > S.cabF) continue;
        const hb = B.halfW(u) - inset;
        if (Math.abs(x) > hb + 0.02) continue;
        const flat = u >= S.roofR && u <= S.roofF;
        const hr = hb * S.tumble;
        if (flat && Math.abs(x) <= hr + 0.02) set(i, j, roofPart);
        else if (hb - Math.abs(x) < frame || Math.abs(u - S.roofF) * cls.length / 2 < frame || Math.abs(u - S.roofR) * cls.length / 2 < frame) set(i, j, P.Gloss);
        else if (u > S.roofF ? true : rc.rearGlass) set(i, j, P.Glass);
        else set(i, j, P.Paint);
      }
    }
  }
}

// ------------------------------------------------------------------ main entry
export function paintClass(cls: VehicleClass, cl: ClassLivery, data: Uint8Array, width: number) {
  const c = makeCtx(cls);
  cl.H = cls.height + RECIPES[cls.recipe].headroom;
  for (const key of ["right", "left", "top", "front", "rear"] as RegionKey[]) {
    const cv = new Cv(key, cl.regions[key]);
    mapRegion(c, cv);
    if (key === "right" || key === "left") paintSide(c, cv);
    else if (key === "top") paintTop(c, cv);
    else paintEnd(c, cv, key === "front");
    if (!busBody(cls)) greenhouse(c, cv);
    decorate(c, cv);
    if (key === "front" || key === "rear") {
      // The turn signal sits below the outer end of each lens.
      const spec = key === "front" ? c.look.head : c.look.tail;
      const y = Math.floor(((key === "front" ? c.noseTop : c.tailTop) - spec.drop - spec.h) * c.tpm) - 1;
      for (let i = 0; i < cv.w; i++) {
        const dx = Math.abs((i + 0.5 - cv.w / 2) / c.tpm) / c.hw;
        if (dx >= spec.x0 + 0.12 && dx < spec.x0 + 0.33)
          cv.set(i, y, P.Indicator, 1, dx < spec.x0 + 0.22 ? FX_CORE : 0);
      }
    }
    if (key === "left" || key === "right") {
      for (let i = 0; i < cv.w; i++) {
        const z = c.L / 2 - (i + 0.5) / c.tpm;
        if (z < (cls.door.rear ?? cls.door.split) || z > cls.door.front) continue;
        const y = Math.floor((c.B.top(cv.U[i]) - c.B.S.shoulder) * c.tpm) - 1;
        if (cv.at(i,y) === P.Paint && cv.shade[y * cv.w + i] >= 1) cv.shadeAt(i,y,1.16);
      }
    }
    for (let j = 0; j < cv.h; j++) {
      for (let i = 0; i < cv.w; i++) {
        const o = ((cv.region.y + j) * width + cv.region.x + i) * 4;
        data[o] = cv.part[j * cv.w + i];
        data[o + 1] = sh(cv.shade[j * cv.w + i]);
        data[o + 2] = cv.fx[j * cv.w + i];
      }
    }
  }
}

export { SHADE_ONE, FX_CORE, FX_RIM, PLATE_BLOCKS } from "./livery-kit";
export { isPaint };

