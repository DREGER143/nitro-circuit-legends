// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/profile.ts.
/**
 * render/vehicles/profile.ts — class silhouettes as data (owner: v1b-cars).
 *
 * The side/plan profile of every body style (carried over from the R2-G2 lofted bodies, which had
 * already been tuned to read as sedan / sports / muscle / SUV / van / bus). The voxel generator
 * (model.ts) samples these functions at voxel centres, so one data table drives the chunky silhouettes:
 *   top line:   tail → deck → belt (under the cabin) → hood → nose, heights as fractions of class height
 *   greenhouse: cabin stations (rear base, roof rear, roof front, windscreen base) + roof tumblehome
 *   plan view:  superellipse exponents per end (low = pointed/rounded, high = boxy)
 *   arches:     arch radius / fender hump from the wheel radius
 * Body frame: origin = ground centre, +X right, +Y up, forward = −Z; u ∈ [−1 rear … +1 front].
 */
import type { VehicleClass } from "./car-config";

/**
 * Body style data. Heights are fractions of the class height H, stations are u ∈ [−1 rear, +1 front].
 * top line: tail (u=−1) → deck (u=deckU) → belt under the cabin → hood (at hoodU) → nose (u=1).
 */
export interface StyleShape {
  recordCab?: boolean;
  tail: number; deck: number; deckU: number; belt: number; hood: number; hoodU: number; nose: number;
  /** cabin stations: cabin rear base, roof rear, roof front, windscreen base */
  cabR: number; roofR: number; roofF: number; cabF: number;
  /** roof width / cabin base width */
  tumble: number;
  /** plan-view superellipse exponents (front, rear): low = rounded/pointed, high = boxy */
  nF: number; nR: number;
  /** extra half-width over the rear / front arches (m) */
  flareR: number; flareF: number;
  /** fender hump: minimum clearance of the top line above each wheel (m) */
  fender: number;
  /** floor height (× wheel radius) and how high the bumper bottoms rise at the ends (m) */
  floor: number; endLift: number;
  /** side glass stops behind this station (vans: cargo panels behind the B pillar) */
  glassRear: number;
  /** shoulder radius of the lower body section (m) */
  shoulder: number;
}

const baseStyles = {
  sedan: { tail: 0.6, deck: 0.62, deckU: -0.8, belt: 0.6, hood: 0.57, hoodU: 0.82, nose: 0.5, cabR: -0.6, roofR: -0.46, roofF: 0.14, cabF: 0.3, tumble: 0.8, nF: 3.4, nR: 4.2, flareR: 0.01, flareF: 0.01, fender: 0.05, floor: 0.5, endLift: 0.12, glassRear: -2, shoulder: 0.12 },
  compact: { tail: 0.56, deck: 0.58, deckU: -0.9, belt: 0.58, hood: 0.53, hoodU: 0.82, nose: 0.46, cabR: -0.95, roofR: -0.82, roofF: 0.2, cabF: 0.38, tumble: 0.82, nF: 3.0, nR: 5.0, flareR: 0.02, flareF: 0.02, fender: 0.05, floor: 0.5, endLift: 0.1, glassRear: -2, shoulder: 0.12 },
  sports: { tail: 0.68, deck: 0.7, deckU: -0.72, belt: 0.64, hood: 0.5, hoodU: 0.7, nose: 0.36, cabR: -0.48, roofR: -0.2, roofF: 0.06, cabF: 0.42, tumble: 0.7, nF: 2.3, nR: 3.4, flareR: 0.07, flareF: 0.03, fender: 0.07, floor: 0.38, endLift: 0.06, glassRear: -2, shoulder: 0.14 },
  muscle: { tail: 0.66, deck: 0.67, deckU: -0.82, belt: 0.66, hood: 0.65, hoodU: 0.9, nose: 0.6, cabR: -0.52, roofR: -0.4, roofF: -0.06, cabF: 0.1, tumble: 0.82, nF: 10, nR: 9, flareR: 0.04, flareF: 0.02, fender: 0.05, floor: 0.45, endLift: 0.12, glassRear: -2, shoulder: 0.08 },
  suv: { tail: 0.62, deck: 0.62, deckU: -0.95, belt: 0.6, hood: 0.57, hoodU: 0.85, nose: 0.52, cabR: -0.99, roofR: -0.94, roofF: 0.3, cabF: 0.5, tumble: 0.86, nF: 5, nR: 7, flareR: 0.03, flareF: 0.03, fender: 0.06, floor: 0.75, endLift: 0.16, glassRear: -2, shoulder: 0.1 },
  van: { tail: 0.5, deck: 0.5, deckU: -0.95, belt: 0.48, hood: 0.44, hoodU: 0.88, nose: 0.38, cabR: -0.995, roofR: -0.985, roofF: 0.56, cabF: 0.8, tumble: 0.92, nF: 6, nR: 10, flareR: 0.01, flareF: 0.01, fender: 0.05, floor: 0.6, endLift: 0.1, glassRear: 0.28, shoulder: 0.08 },
  bus: { tail: 0.38, deck: 0.38, deckU: -0.98, belt: 0.38, hood: 0.38, hoodU: 0.98, nose: 0.36, cabR: -0.998, roofR: -0.99, roofF: 0.975, cabF: 0.997, tumble: 0.96, nF: 12, nR: 12, flareR: 0, flareF: 0, fender: 0.04, floor: 0.6, endLift: 0.12, glassRear: -2, shoulder: 0.1 },
  // c-variety: a crew-less work pickup. The lower body stops at the LOAD-BED FLOOR behind the cab (tail / deck); the bed walls and the
  // tailgate are recipe boxes painted with the flank livery (recipes.ts `bed`), so the rear wheels' fender humps read as wheel tubs.
  pickup: { tail: 0.525, deck: 0.525, deckU: -0.25, belt: 0.7, hood: 0.62, hoodU: 0.9, nose: 0.57, cabR: -0.2, roofR: -0.17, roofF: 0.26, cabF: 0.44, tumble: 0.88, nF: 10, nR: 40, flareR: 0.02, flareF: 0.02, fender: -0.2, floor: 0.72, endLift: 0.14, glassRear: -2, shoulder: 0.08 },
  // c-variety: open two-seat roadster. The greenhouse is only the raked windscreen (recipe `openTop`): roofR..roofF is where the
  // missing roof would be (the windscreen top height), so the driver sits on show above a low belt.
  // f-tanker: a cab-over truck: the cab stands on the nose, a flat low chassis deck runs behind it (the tank is recipe boxes on that deck)
  tanker: { tail: 0.4, deck: 0.4, deckU: 0.42, belt: 0.56, hood: 0.56, hoodU: 0.985, nose: 0.52, cabR: 0.47, roofR: 0.5, roofF: 0.95, cabF: 0.99, tumble: 0.94, nF: 12, nR: 14, flareR: 0, flareF: 0, fender: -0.2, floor: 0.7, endLift: 0.12, glassRear: -2, shoulder: 0.08 },
  roadster: { tail: 0.6, deck: 0.62, deckU: -0.76, belt: 0.58, hood: 0.54, hoodU: 0.8, nose: 0.42, cabR: -0.3, roofR: -0.28, roofF: 0.08, cabF: 0.24, tumble: 0.82, nF: 3.4, nR: 3.6, flareR: 0.08, flareF: 0.08, fender: 0.07, floor: 0.42, endLift: 0.07, glassRear: -2, shoulder: 0.13 },
} satisfies Record<string, StyleShape>;

export const STYLES = {
  ...baseStyles,
  estate: { ...baseStyles.compact, recordCab: true, belt: .60, nose: .49, nF: 4.2, nR: 6.4 },
  ambulance: { ...baseStyles.tanker, recordCab: true, deckU: -.01, deck: .412, tail: .412, belt: .55, nose: .51, nF: 6 },
  responseVan: { ...baseStyles.van, recordCab: true, glassRear: .604 / 2.62 },
  townVan: { ...baseStyles.van, recordCab: true, belt: .56, nose: .40, glassRear: .015, nF: 3.4, tumble: .86 },
  minibus: { ...baseStyles.van, recordCab: true, belt: .50, glassRear: -2, tumble: .935, nF: 5 },
  keiVan: { ...baseStyles.van, recordCab: true, belt: .53, nose: .50, glassRear: .065, nF: 16, nR: 11, tumble: .95 },
  crewPickup: { ...baseStyles.pickup, recordCab: true, deckU: -.44, deck: .43, tail: .43, belt: .64, nose: .56, tumble: .94 },
  ladderTruck: { ...baseStyles.tanker, recordCab: true, deckU: .12, deck: .43, tail: .43, belt: .56, nose: .555, nF: 14 },
  boxTruck: { ...baseStyles.tanker, recordCab: true, deckU: .23, deck: .44, tail: .44, belt: .55, nose: .49, nF: 6 },
  keiTruck: { ...baseStyles.pickup, recordCab: true, deckU: -.14, deck: .34, tail: .34, belt: .56, nose: .525, nF: 18, tumble: .94 },
  routeBus: { ...baseStyles.bus, recordCab: true, belt: .44, nose: .43, tail: .43, nF: 16, tumble: .96 },
  townBus: { ...baseStyles.bus, recordCab: true, belt: .45, nose: .416, tail: .432, nF: 4.6, nR: 5.4, tumble: .89 },
  keiHatch: { ...baseStyles.compact, cabR: -.95, roofR: -.88, roofF: .57, cabF: .82,
    tumble: .94, nF: 7, nR: 9, belt: .55, shoulder: .055 },
  townSaloon: { ...baseStyles.sedan, cabR: -.74, roofR: -.55, roofF: .22, cabF: .48,
    tumble: .86, nF: 5, nR: 5 },
  shortTrail: { ...baseStyles.suv, cabF: .60, roofF: .46, tumble: .93, nF: 7 },
  highCab: { ...baseStyles.sedan, cabR: -.78, roofR: -.67, roofF: .33, cabF: .52,
    tumble: .91, belt: .55, nF: 6, nR: 6 },
  estateCab: { ...baseStyles.compact, cabR: -.96, roofR: -.86, roofF: .19, cabF: .52,
    tumble: .85, nF: 4, nR: 7 },
  fourSeatMuscle: { ...baseStyles.muscle, cabR:-0.78, roofR:-0.61 },
  fastback: { ...baseStyles.muscle, cabR: -0.85, roofR: -0.41, roofF: -0.04, cabF: 0.23, deckU: -0.93 },

  tourer: { ...baseStyles.roadster, tail: 0.58, deck: 0.62, deckU: -0.91, belt: 0.62, hood: 0.55,
  nose: 0.45, cabR: -0.82, roofR: -0.57, roofF: -0.13, cabF: 0.16, tumble: 0.77, nF: 3.9, nR: 3.1 },
  midEngine: { ...baseStyles.sports, tail: 0.69, deck: 0.71, deckU: -0.83, belt: 0.66, hood: 0.48,
  nose: 0.40, cabR: -0.32, roofR: -0.16, roofF: 0.19, cabF: 0.63, tumble: 0.75, nF: 3.6, nR: 5.8 },

  hotHatch: { ...baseStyles.compact, cabR: -0.91, roofR: -0.77, roofF: 0.17, cabF: 0.48,
  tail: 0.62, nF: 5, nR: 8, flareR: 0.085, flareF: 0.09, tumble: 0.86, shoulder: 0.08 },
  rallyCar: { ...baseStyles.sedan, cabR: -0.79, roofR: -0.58, roofF: 0.12, cabF: 0.38,
  deckU: -0.87, tail: 0.66, deck: 0.66, belt: 0.62, hood: 0.56, nose: 0.52,
  nF: 6.1, nR: 6.5, floor: 0.69, flareR: 0.085, flareF: 0.075 },

  tuner: { ...baseStyles.sports, deckU: -0.83, tail: 0.64, deck: 0.66, belt: 0.61, nose: 0.52, hood: 0.59,
  cabR: -0.71, roofR: -0.44, roofF: 0.07, cabF: 0.39, nF: 5.6, nR: 7.5, flareF: 0.10, flareR: 0.12,
  shoulder: 0.075, tumble: 0.81 },
} satisfies Record<string, StyleShape>;

export function styleOf(cls: VehicleClass): StyleShape {
  const style: StyleShape = STYLES[cls.style];
  const die = cls.die;
  if (die) return { ...style, ...die, recordCab:true };
  if (!style.recordCab) return style;
  const [cabR, roofR, roofF, cabF] = cls.cab.map(z => 2 * z / cls.length);
  return { ...style, cabR, roofR, roofF, cabF };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** piecewise smooth curve through (u, y) keys (flat tangents at the keys: plateaus read as panels) */
function curve(keys: [number, number][], u: number) {
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [u1, y1] = keys[i];
    if (u <= u1) {
      const [u0, y0] = keys[i - 1];
      return y0 + (y1 - y0) * smooth(u0, u1, u);
    }
  }
  return keys[keys.length - 1][1];
}
const smax = (a: number, b: number, k: number) => {
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
  return a * (1 - h) + b * h + k * h * (1 - h) * 0.5;
};

/** Side/plan profile of a class as functions of u (−1 rear … +1 front). */
export function bodyProfile(cls: VehicleClass) {
  const S = styleOf(cls);
  const L = cls.length, W = cls.width, H = cls.height, r = cls.wheelRadius;
  const floorY = Math.max(0.12, r * S.floor);
  const axleU = cls.wheelbase / L; // front axle at +axleU, rear at −axleU
  const archR = r * 1.13;
  /** outer face of the tyre (m from the centre line) less the 2.5 cm the tread may stand proud of the fender */
  const tyreHalf = cls.track / 2 + cls.wheelWidth / 2 - 0.025;
  const topKeys: [number, number][] = [[-1, S.tail * H], [S.deckU, S.deck * H], [S.cabR, S.belt * H], [S.cabF, S.belt * H * 0.985], [S.hoodU, S.hood * H], [1, S.nose * H]];
  /** wheel arch top (m above ground) at station u, or 0 away from the wheels */
  const archTop = (u: number) => {
    let top = 0;
    for (const a of [axleU, -axleU]) {
      const dz = Math.abs(u - a) * (L / 2);
      if (dz < archR) top = Math.max(top, r + Math.sqrt(archR * archR - dz * dz));
    }
    return top;
  };
  const top = (u: number) => {
    const base = curve(topKeys, u);
    let fend = 0;
    for (const a of [axleU, -axleU]) {
      const dz = Math.abs(u - a) * (L / 2);
      if (dz < archR * 1.5) fend = Math.max(fend, r + Math.sqrt(Math.max(0, (archR * 1.5) ** 2 - dz * dz)) * 0.72 + S.fender);
    }
    return smax(base, fend, 0.12);
  };
  const bottom = (u: number) => floorY + S.endLift * smooth(0.8, 1, Math.abs(u));
  const halfW = (u: number) => {
    const n = u >= 0 ? S.nF : S.nR;
    const base = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), n)), 1 / n);
    let flare = 0;
    for (const [a, f] of [[axleU, S.flareF], [-axleU, S.flareR]] as const) {
      const dz = Math.abs(u - a) * (L / 2);
      flare = Math.max(flare, f * smooth(archR * 1.9, archR * 0.6, dz));
    }
    // c-polish4: a tapering nose (low nF) used to pinch the body 10-18 cm inside the front tyres; the fenders now swell to
    // the tyre's outer face (2.5 cm of tread stays proud) over the arch, then melt back into the plan curve
    let fill = 0;
    for (const a of [axleU, -axleU]) {
      const dz = Math.abs(u - a) * (L / 2);
      fill = Math.max(fill, tyreHalf * smooth(archR * 1.9, archR * 0.55, dz));
    }
    return Math.max(0, Math.max((W / 2 - Math.max(S.flareF, S.flareR)) * base + flare * base, Math.min(W / 2, fill)));
  };
  const roof = (u: number) => curve([[S.cabR, S.belt * H], [S.roofR, H], [S.roofF, H], [S.cabF, S.belt * H * 0.985]], u);
  return { S, L, W, H, r, floorY, axleU, archR, archTop, top, bottom, halfW, roof, beltY: S.belt * H, zOf: (u: number) => -u * (L / 2) };
}

export type BodyProfile = ReturnType<typeof bodyProfile>;

/**
 * Driver/passenger door panel in body space (origin = ground centre, forward = −Z): hinge at the
 * front edge (`hingeZ`), panel extends backwards by `length`, from `sill` up to `top`, at x = ±halfWidth.
 * Used by render/vehicle-view.ts to swing an animated door during enter/exit.
 */
export function doorFrame(cls: VehicleClass) {
  const B = bodyProfile(cls);
  const { front, split, sill } = cls.door;
  return { hingeZ: -front, length: front-split, sill, top: B.beltY-0.03, halfWidth: B.halfW(0), windowTop: cls.height*0.92 };
}

/** Four-door classes (a rear door pair behind the front doors): sedans and the SUV, not vans / buses. */
export const hasRearDoors = (cls: VehicleClass) => cls.door.rear !== undefined;

/**
 * c-detail: z of the rear door's REAR edge (body frame, forward = −Z): the old painted seam (1.9 door lengths behind the hinge),
 * pulled in to clear the rear arch (`archR` = the body's arch radius). The boxy body's rear door panel and the livery's shut line
 * both use it, so a knocked-off rear door leaves exactly the painted outline.
 */
export function rearDoorEnd(cls: VehicleClass, archR: number) {
  return -(cls.door.rear ?? cls.door.split);
}
