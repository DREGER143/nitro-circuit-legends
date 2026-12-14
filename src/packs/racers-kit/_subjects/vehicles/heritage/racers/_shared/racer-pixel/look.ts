// Public finish names match vehicles-kit. Undefined fields preserve the legacy paint pass.
import type { ProceduralParameterDefinition } from "@playdrop/procedural";
import { sel } from "../modeling";

export const patterns = ["none", "band", "twinStripes", "rally", "split", "chequer", "flames", "bolt", "dots"] as const;
export const wheels = [
  "star",
  "mesh",
  "disc",
  "dish",
  "spoke",
  "steel",
  "cover",
  "chrome",
  "utility",
  "vented",
  "wire",
  "cast",
  "turbine",
] as const;

function color(label: string, value: string): ProceduralParameterDefinition {
  return { type: "color", label, default: value, affects: label === "Paint" ? "material" : "geometry" };
}
export const lookControls = {
  paint: color("Paint", "#ffffff"),
  secondary: color("Secondary", "#f2efe6"),
  pattern: sel("Pattern", patterns),
  number: sel("Race number", ["none", ...Array.from({ length: 100 }, (_, i) => String(i))]),
  glow: sel("Glow", ["none", "#e8402f", "#2f7de8", "#28c9d8"]),
};
export const wheelControls = { wheels: sel("Wheels", wheels), rims: color("Rims", "#dee4e3") };

export interface RacerLook {
  paint?: string;
  secondary?: string;
  pattern?: string;
  number?: string;
  glow?: string;
  wheels?: string;
  rims?: string;
  words?: string;
}
