// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/livery.ts.
import { VEHICLE_LOOK, type VehicleClass } from "./car-config";
import { RECIPES } from "./recipes";
import { paintClass, SHADE_ONE } from "./livery-paint";
import { P } from "./parts";
export type RegionKey = "right" | "left" | "top" | "front" | "rear";
export interface Region { x: number; y: number; w: number; h: number }
export interface ClassLivery { regions: Record<RegionKey, Region>; W: number; L: number; H: number }

export { SHADE_ONE };
export const UNDERBODY_TEXEL: [number, number] = [0.5, 0.5];

/** Five local projections and one plain underside texel. */
const canvases = new Map<string, { words?: string; destination?: string; canvas: ReturnType<typeof makeLivery> }>();
export function buildLivery(cls: VehicleClass, paint = true) {
  if (!paint) return makeLivery(cls, false);
  const entry = canvases.get(cls.id);
  if (entry && entry.words === cls.words && entry.destination === cls.destination) return entry.canvas;
  const canvas = makeLivery(cls, true);
  canvases.set(cls.id, { words: cls.words, destination: cls.destination, canvas });
  return canvas;
}
function makeLivery(cls: VehicleClass, paint: boolean) {
  const tpm = VEHICLE_LOOK.texelsPerMetre;
  const w = Math.ceil(cls.width * tpm), l = Math.ceil(cls.length * tpm);
  const h = Math.ceil((cls.height + RECIPES[cls.recipe].headroom) * tpm);
  let width = 1;
  function region(w: number, h: number) {
    const x = width;
    width += w;
    return { x, y: 0, w, h };
  }
  const regions = { right: region(l,h), left: region(l,h), top: region(w,l), front: region(w,h), rear: region(w,h) };
  const height = Math.max(l,h);
  const layout = { regions, W: cls.width, L: cls.length, H: cls.height };
  const data = new Uint8Array(paint ? width * height * 4 : 4);
  data.set([P.Trim, SHADE_ONE, 0, 255]);
  if (paint) paintClass(cls, layout, data, width);
  return { width, height, data, layout };
}
/** Atlas texel coordinates of a body-frame point on a face with normal n (planar projection by dominant axis). */
export function liveryUV(cl: ClassLivery, x: number, y: number, z: number, nx: number, ny: number, nz: number, out: [number, number]): [number, number] {
  const tpm = VEHICLE_LOOK.texelsPerMetre;
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  let r: Region, u: number, v: number;
  if (ay >= ax && ay >= az) {
    if (ny < 0) { out[0] = UNDERBODY_TEXEL[0]; out[1] = UNDERBODY_TEXEL[1]; return out; }
    r = cl.regions.top; u = x * tpm + cl.regions.top.w / 2; v = (z + cl.L / 2) * tpm;
  } else if (ax >= az) {
    r = nx > 0 ? cl.regions.right : cl.regions.left; u = (z + cl.L / 2) * tpm; v = y * tpm;
  } else {
    r = nz < 0 ? cl.regions.front : cl.regions.rear; u = x * tpm + r.w / 2; v = y * tpm;
  }
  // clamp half a texel inside the region (faces may graze its border)
  out[0] = r.x + Math.max(0.01, Math.min(r.w - 0.01, u));
  out[1] = r.y + Math.max(0.01, Math.min(r.h - 0.01, v));
  return out;
}
