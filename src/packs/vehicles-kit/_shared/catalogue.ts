// Resolve game requests against measured records, with own designs ahead of adapted bodies.
import { freightRecords } from "./freight-measured";
import { vehicleRecords } from "./lookup";
import { applyVehicleConfig, applyVehicleMix, type VehicleAppearance } from "./config";
export * from "./config";
import { designs } from "./design";
import { bikes } from "./bike-design";
import { optionsFor, type GarageSelection } from "./garage";
export type { GarageSelection } from "./garage";
export type VehicleVariant = RoadRecord["variant"];
// Seeded traffic keeps the original stable order. Explicit equipment is discoverable alongside it.
type RoadRecord = (typeof vehicleRecords)[number] | (typeof freightRecords)[number];
let catalogueRows: readonly RoadRecord[] | undefined;
function roadRecords() {
  return catalogueRows ??= [...vehicleRecords, ...freightRecords];
}
type VariantRef = string | { readonly id: string };
export interface VehicleRequest extends VehicleAppearance, GarageSelection {
  readonly variant?: string;
  readonly class?: string;
  readonly style?: string;
  readonly seed?: number;
  readonly role?: string;
}
// List variants matching the requested regional style and class.
export function vehicleVariants(style: string, cls?: string) {
  const matches = roadRecords()
    .map((record) => record.variant)
    .filter((v) => v.style === style && (!cls || v.class === cls));
  return cls ? matches : matches.sort((a, b) => Number("basedOn" in a) - Number("basedOn" in b));
}
// Read measured geometry and attachment data for a variant.
export function vehicleInfo(variant: VariantRef) {
  const id = typeof variant === "string" ? variant : variant.id;
  const info = roadRecords().find((record) => record.variant.id === id);
  if (!info) throw new RangeError("Unknown city vehicle " + id);
  return info;
}
// Select the matching catalogue variant from a request.
export function resolveVehicle(request: VehicleRequest = {}) {
  if (request.variant) return vehicleInfo(request.variant).variant;
  const matches = vehicleRecords.filter(
    ({ variant: v }) =>
      (!request.style || v.style === request.style) &&
      (!request.class || v.class === request.class) &&
      (request.role ? v.role === request.role : v.role !== "ambulance" && v.role !== "fire" && (v.role !== "police" || request.class === "police"))
  );
  if (!matches.length) throw new RangeError("No city vehicle matches " + JSON.stringify(request));
  const seed = Number.isFinite(request.seed) ? Math.trunc(request.seed!) : 0;
  return matches[((seed % matches.length) + matches.length) % matches.length].variant;
}
/** Paint, trim, interchangeable wheels and fittings available to the specified factory body. */
export function garageOptions(variant: VariantRef) {
  const id = typeof variant === "string" ? variant : variant.id;
  const design = designs.find((d) => d.id === id) ?? bikes.find((b) => b.id === id);
  if (!design) {
    const freight = freightRecords.find(row => row.variant.id === id);
    if (!freight) throw new RangeError("Unknown garage vehicle " + id);
    return { body:freight.variant.parameters.kind, paint:"any" as const,trim:"any" as const,factoryWheel:"steel",
      pattern:[] as readonly string[], spoiler:[] as readonly string[], tint:[] as readonly string[],
      wheels:["steel"],wheelStyles:["steel"],addOns:[] as readonly string[],installed:[] as string[] };
  }
  return optionsFor(design);
}
// Translate a variant and its state into procedural module parameters.
export function vehicleParameters(
  variant: VariantRef,
  lod: "near" | "mid" | "far",
  damage: "intact" | "dented" | "wrecked",
  appearance: VehicleAppearance & GarageSelection = {}
) {
  const parameters: Record<string, string | number | boolean> = { ...vehicleInfo(variant).variant.parameters, lod, damage };
  if (vehicleInfo(variant).variant.module === "road-freight" && appearance.paint) parameters.paintColor = appearance.paint;
  const secondary = appearance.secondary ?? appearance.trim;
  if (secondary !== undefined) parameters.trimColor = secondary;
  for (const key of ["pattern","wheels","rims","roof","tint","number","glow"] as const) {
    const value = appearance[key];
    if (value !== undefined) parameters[key] = value;
  }
  if (appearance.words !== undefined) parameters.words = appearance.words;
  const row = vehicleInfo(variant).variant;
  if (appearance.wheelStyle !== undefined) parameters.wheelStyle = appearance.wheelStyle;
  if (!("daylightLenses" in row) && appearance.wheels !== undefined) parameters.wheelStyle = appearance.wheels;
  if (appearance.addOns) {
    const options = garageOptions(variant);
    for (const name of options.addOns) parameters[name] = appearance.addOns.includes(name);
    if ("daylightLenses" in vehicleInfo(variant).variant && appearance.addOns.includes("roofRack")) parameters.roofRack = true;
  }
  if (appearance.spoiler !== undefined) parameters.spoiler = appearance.spoiler;
  return parameters;
}
export const vehicleCatalogue = {
  get records() { return roadRecords(); },
  variants: vehicleVariants,
  resolve: resolveVehicle,
  info: vehicleInfo,
  vehicleParameters,
  garageOptions,
  applyVehicleConfig,
  applyVehicleMix
};
