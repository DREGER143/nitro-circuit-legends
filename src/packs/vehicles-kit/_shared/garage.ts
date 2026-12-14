// Factory equipment is the default. A garage changes only options offered for that body.
import { doorNumbers, lookOptions } from "./look";
import type { Bike } from "./bike-design";
import type { Design } from "./design";
import { flag, sel, type Values } from "./modeling";

const carWheels = lookOptions.wheels;
const bikeWheels = ["wire", "cast", "disc"] as const;
export const carAccessories = ["roofRack", "spoiler", "bullBar", "sideSteps", "lightBar"] as const;
export const bikeAccessories = ["basket", "rearRack", "panniers", "topBox", "carrier"] as const;
const labels = {
  roofRack: "Roof rack", spoiler: "Rear spoiler", bullBar: "Bull bar", sideSteps: "Side steps",
  lightBar: "Police light bar", basket: "Front basket", rearRack: "Rear rack", panniers: "Touring bags",
  topBox: "Top box", carrier: "Rear carrier"
};
const byBody = {
  openCoupe: ["spoiler", "sideSteps"],
  coupe: ["spoiler", "roofRack"], saloon: ["roofRack", "spoiler"], hatch: ["roofRack", "spoiler"],
  utility: ["bullBar", "sideSteps", "roofRack"], box: ["roofRack", "sideSteps", "bullBar"],
  bus: ["roofRack", "sideSteps"], roadster: ["panniers", "topBox", "carrier"],
  stepThrough: ["carrier", "topBox", "panniers"], diamond: ["basket", "rearRack", "panniers"]
} as const;

export interface GarageSelection {
  readonly wheelStyle?: string;
  readonly addOns?: readonly string[];
}
export const factoryCarWheel = (design: Design) => design.pixel.wheels ?? "star";
export function optionsFor(design: Design | Bike) {
  const bicycle = design.body === "diamond";
  const wheels = "saddle" in design ? bikeWheels : carWheels;
  const factory = "wheel" in design ? factoryCarWheel(design) : bicycle ? "wire" : design.style === "tokyo" && design.body === "stepThrough" ? "disc" : "cast";
  const alternatives = "saddle" in design ? bikeWheels : design.body === "utility" || design.body === "bus"
    ? ["steel", "utility", "dish"] : ["chrome", "spoke", "cover"];
  const addOns: readonly string[] = design.role === "police" ? ["lightBar", "bullBar", "sideSteps"]
    : "serviceRoof" in design && design.serviceRoof ? ["bullBar", "sideSteps"] : byBody[design.body];
  return {
    ...("pixel" in design ? {...lookOptions, number:doorNumbers, secondary:"any", rims:"any", glow:["none","#rrggbb"]} : {}),
    ...("saddle" in design ? { pattern: lookOptions.pattern, number:doorNumbers, secondary:"any", rims:"any", glow:["none","#rrggbb"] } : {}),
    wheels,
    body: design.body, paint: "any" as const, trim: "any" as const, factoryWheel: factory,
    wheelStyles: [...new Set([factory, ...alternatives])].filter((w) => (wheels as readonly string[]).includes(w)).slice(0, 3),
    addOns, installed: addOns.filter((part) => (design.addOns as readonly string[]).includes(part))
  };
}
export function garageControls(cycle: boolean) {
  const names = cycle ? bikeAccessories : carAccessories;
  return {
    wheelStyle: sel("Wheel style", "factory", ["factory", ...(cycle ? bikeWheels : carWheels)]),
    ...Object.fromEntries(names.map((key) => [key, flag(labels[key], false)]))
  };
}
export function garageDefaults(design: Design | Bike, values: Values, touched: ReadonlySet<string>) {
  for (const name of "saddle" in design ? bikeAccessories : carAccessories) {
    if (name === "spoiler") continue;
    if (!touched.has(name)) values[name] = (design.addOns as readonly string[]).includes(name);
  }
}
export function garageDesign<T extends Design | Bike>(design: T, values: Values): T {
  const options = optionsFor(design);
  const wheel = options.wheelStyles.includes(String(values.wheelStyle)) ? String(values.wheelStyle) : options.factoryWheel;
  const enabled = (name: string) => name === "spoiler" ? values.spoiler !== "none" : values[name] === true;
  const fitted = design.addOns.filter((name) => !options.addOns.includes(name) || enabled(name));
  for (const name of options.addOns)
    if (enabled(name) && !(fitted as string[]).includes(name)) (fitted as string[]).push(name);
  const changed = fitted.length !== design.addOns.length || fitted.some((name, i) => name !== design.addOns[i]);
  if (!changed && wheel === options.factoryWheel) return design;
  return { ...design, ...("saddle" in design ? { wheelStyle: wheel } : { wheel }), addOns: fitted, garage: true };
}
