// Creator settings are JSON. Request overrides win over a variant's overrides, then its class.
import { readPanelText } from "./panel-text";
import { garageOptions, resolveVehicle, type VehicleRequest, type VehicleVariant } from "./catalogue";

type VehicleClass = VehicleVariant["class"];
export type { VehicleAppearance } from "./look";
import { lookOptions, type VehicleAppearance } from "./look";
export type VehicleMix = Readonly<Partial<Record<VehicleClass, number>>>;
export interface VehicleConfig {
  readonly byClass?: Readonly<Partial<Record<VehicleClass, VehicleAppearance>>>;
  readonly byVariant?: Readonly<Record<string, VehicleAppearance>>;
  readonly traffic?: VehicleMix;
  readonly parked?: VehicleMix;
}

export function paintHex(value: unknown) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;
}
export function applyVehicleConfig<T extends VehicleRequest>(config: VehicleConfig, request: T) {
  const variant = resolveVehicle(request);
  const result = { ...request, variant: variant.id };
  // Missing fields inherit. A supplied but retired value clears only its own override.
  function set(key: string, value: unknown) {
    if (value === undefined) Reflect.deleteProperty(result, key);
    else Reflect.set(result, key, value);
  }
  for (const layer of [config.byClass?.[variant.class], config.byVariant?.[variant.id], request]) {
    if (!layer) continue;
    for (const key of ["paint", "rims", "glow"] as const) {
      const value = layer[key];
      if (value !== undefined) set(key, key === "glow" && value === "none" ? value : paintHex(value));
    }
    const secondary = layer.secondary !== undefined ? layer.secondary : layer.trim;
    if (secondary !== undefined) {
      set("secondary", paintHex(secondary));
      set("trim", result.secondary);
    }
    if (layer.words !== undefined) set("words", readPanelText(layer.words));
    const n = layer.number;
    if (n !== undefined) set("number", n === "none" || (Number.isInteger(n) && n >= 0 && n <= 99) ? n : undefined);
    for (const key of ["pattern", "wheels", "roof", "spoiler", "tint"] as const) {
      const value = layer[key];
      if (value === undefined) continue;
      const options = key === "wheels" ? garageOptions(variant).wheels :
        variant.module === "vehicle-two-wheeler" && key !== "pattern" ? [] : lookOptions[key];
      set(key, (options as readonly string[]).includes(value) ? value : undefined);
    }
  }
  if (request.wheelStyle !== undefined) {
    if (request.wheels === undefined) set("wheels", undefined);
    set("wheelStyle", (garageOptions(variant).wheels as readonly string[]).includes(request.wheelStyle) ? request.wheelStyle : undefined);
  }
  if (request.addOns !== undefined) {
    const options = garageOptions(variant).addOns;
    set("addOns", Array.isArray(request.addOns) && request.addOns.every(name => options.includes(name)) ? request.addOns : undefined);
  }
  return result as Omit<T, keyof VehicleAppearance> & VehicleAppearance & { variant: string };
}
/** Street palette colours apply only when the creator supplied no paint override. */
export function configuredStreetPaint(config: VehicleConfig, variant: VehicleVariant) {
  const raw = config.byVariant?.[variant.id]?.paint;
  const value = raw === undefined ? config.byClass?.[variant.class]?.paint : raw;
  return value === undefined ? undefined : paintHex(value) ?? variant.paints[0];
}
/** Replace relative weights and omit zeroes. An empty result deliberately spawns no vehicles. */
export function applyVehicleMix(config: VehicleConfig, use: "traffic" | "parked", base: VehicleMix): VehicleMix {
  const result: Partial<Record<VehicleClass, number>> = {};
  for (const [name, weight] of Object.entries({ ...base, ...config[use] })) {
    if (!Number.isFinite(weight) || weight < 0) throw new RangeError("Invalid vehicle weight for " + name);
    if (weight > 0) result[name as VehicleClass] = weight;
  }
  return result;
}
