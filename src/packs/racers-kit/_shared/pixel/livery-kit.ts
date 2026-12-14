// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/livery-kit.ts.
import { TexelCanvas } from "./canvas";
/**
 * render/vehicles/livery-kit.ts — shared types and the raster canvas of the livery painter (stream c-look).
 * See livery-paint.ts (base layers, per-class data) and livery-detail.ts (decals, lettering, plate, shading).
 */
import type { RoundBeams } from "./round-lamps";
import type { VehicleClass } from "./car-config";
import type { BodyProfile, doorFrame } from "./profile";
import type { RECIPES } from "./recipes";
import { P } from "./parts";
import type { Region, RegionKey } from "./livery";

export const SHADE_ONE = 200;
/** B channel: plate glyph blocks 1..PLATE_BLOCKS, lens core, lens bezel. */
export const PLATE_BLOCKS = 8;
export const FX_CORE = 16;
export const FX_RIM = 32;

export type Lens = "rect" | "wedge" | "round" | "quad" | "strip" | "tall";
export interface LampSpec {
  /** Half-width fractions (of W/2) the lens spans, inner → outer. */
  x0: number; x1: number;
  /** Lens height (m) and its top edge below the nose / tail top (m). */
  h: number; drop: number;
  shape: Lens;
  /** Lens bottom is fixed instead of hanging below the top edge (m above the ground): tall lamps. */
  y0?: number;
}
export interface Look {
  bezel?: boolean;
  roundBeams?: RoundBeams;
  head: LampSpec;
  tail: LampSpec;
  /** Grille half width fraction + slat rows style; false = none. */
  grille: { w: number; chrome: boolean; slots?: boolean; hFull?: boolean } | false;
  bumperPart: number; bumperH: number;
  /** Rocker panel height above the floor line and its part. */
  sill: number; sillPart: number;
  /** Black cladding up to this height above the sill (SUV, van, SWAT, bus). */
  clad?: number;
  /** Centre stripe over hood + roof + deck (invisible unless the garage turns stripes on). */
  stripe?: number;
  /** Chrome strip along the top of the sill. */
  chromeSill?: boolean;
  plate: boolean;
  /** Two-door coupe or tall body: door count along the side (1 or 2). */
  doors: 1 | 2;
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** One atlas region being painted, with the body-frame point of every texel. */
export class Cv extends TexelCanvas {
  /** Body-frame point of the texel centre (x signed, right = +), distance from the front / rear end plane, station u. */
  X: Float32Array; Y: Float32Array; Z: Float32Array; F: Float32Array; R: Float32Array; U: Float32Array;
  constructor(readonly key: RegionKey, readonly region: Region) {
    super(region.w, region.h, P.Paint);
    const n = this.w * this.h;
    this.X = new Float32Array(n); this.Y = new Float32Array(n); this.Z = new Float32Array(n);
    this.F = new Float32Array(n); this.R = new Float32Array(n); this.U = new Float32Array(n);
  }

}

export const isPaint = (p: number) => p === P.Paint || p === P.Paint2 || p === P.Stripe;
export const sh = (v: number) => Math.max(1, Math.min(255, Math.round(v * SHADE_ONE)));

export interface Ctx {
  cls: VehicleClass; B: BodyProfile; look: Look;
  W: number; L: number; H: number; hw: number; tpm: number;
  /** Front / rear axle distance from the front end plane (m). */
  axF: number; axR: number; archR: number;
  df: ReturnType<typeof doorFrame>;
  noseTop: number; tailTop: number; noseBot: number; tailBot: number;
  /** Distance from the end plane past which a side texel is the flank (the plan-view corner), per end. */
  corner: number;
  seed: number;
  rc: (typeof RECIPES)[keyof typeof RECIPES];
}
