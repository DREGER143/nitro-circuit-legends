// Adapted from Voxel Vice revision 4d705376, src/config/vehicles.ts.
import type { STYLES, StyleShape } from "./profile";
import type { LOOKS } from "./livery-paint";
import type { RECIPES } from "./recipes";

export type Pattern = "none" | "band" | "twinStripes" | "rally" | "split" | "chequer" | "flames" | "bolt" | "dots";
export interface PixelLook {
  doorLettering?: boolean;
  compactDetail?: boolean;
  coarsePrint?: boolean;
  fittedDoors?: boolean;
  style: keyof typeof STYLES;
  recipe: keyof typeof RECIPES;
  look: keyof typeof LOOKS;
  pattern?: Pattern;
  spoiler?: "none" | "lip" | "wing" | "tall";
  number?: string;
  rims?: string;
  rimScale?: number;
  wheels?: string;
  whitewall?: boolean;
  tint?: "clear" | "smoke" | "dark" | "limo";
  roof?: "none" | "rack" | "lightBar" | "sign";
  glow?: string;
  bumper?: "body" | "dark" | "chrome";
  mirrors?: "body" | "dark" | "chrome";
  contrastRoof?: boolean;
}
export interface VehicleClass extends PixelLook {
  die?: Partial<StyleShape>;
  fixedBed?: boolean;
  omitMirrors?: boolean;
  emptyBed?: boolean;
  id: string;
  openings?: { name:string; front:number; rear:number; side:number }[];
  rearLeaves?: boolean;
  boxDoors?: boolean;
  tailgate?: boolean;
  loadRoof?: number;
  cargoRise?: number;
  rollBar?: boolean;
  patrol?: boolean;
  destination?: string;
  length: number;
  width: number;
  height: number;
  track: number;
  wheelRadius: number;
  wheelWidth: number;
  wheelbase: number;
  seats: number;
  cab: readonly number[];
  door: { front: number; split: number; rear?: number; sill: number };
  words?: string;
}
// Geometry constants from config/vehicle-look.ts and config/vehicle-damage.ts.
export const VEHICLE_LOOK = { texelsPerMetre: 16, pixel: { line: 0.55, highlight: 1.16, lens: 1.35, slat: 0.45 } };
export const busBody = (cls: VehicleClass) => ["bus", "routeBus", "townBus"].includes(cls.recipe);
export const coachGlass = (cls: VehicleClass) => busBody(cls) || ["van", "responseVan", "minibus", "keiVan", "townVan"].includes(cls.style);
export const detailedTrafficEnds = (cls: VehicleClass) => !cls.words && (cls.look === "sports" || cls.look === "sedan");
export const workEndPaint = (cls: VehicleClass) => !cls.words &&
  ["compact","muscle","pickup","suv","tanker"].includes(cls.recipe);
export const routeText = (cls: VehicleClass) => cls.destination ?? (cls.recipe === "townBus" ? "TOWN" : cls.look === "bright" ? "5 PORT" : "7 CITY");
