// The surface groups and hardware finishes are shared by every car body.
import { Shape, type Vec3 } from "./modeling";
import { type Design, type Lamp, lampNames } from "./design";

export const rubber = "#24292c",
  ink = "#182229",
  chrome = "#b7c3c5",
  liner = "#293238",
  cloth = "#535b5c",
  benchCushion = "#4a9ab5",
  benchBack = "#39768e",
  cabinDeck = "#687477";
export { burnt } from "./collision-finish";
export class Surfaces {
  readonly windows: { kind: "side" | "rear" | "windscreen"; corners: Vec3[] }[] = [];
  readonly flarePoints: Partial<Record<Lamp, Array<{ position: Vec3; facing: Vec3; size: number }>>> = {};
  flare(name: Lamp, position: Vec3, facing: Vec3, size: number) {
    (this.flarePoints[name] ??= []).push({ position, facing, size });
  }
  glass = new Shape();
  paint = new Shape();
  trim = new Shape();
  lit = new Shape();
  lights: Partial<Record<Lamp, Shape>> = {};
  constructor(design: Design) {
    for (const name of lampNames(design)) this.lights[name] = new Shape();
  }
}
// Painted or rubber fittings follow the regional finish on window sills, pulls and access hardware.
export function hardware(design: Design) {
  if (design.style === "tokyo" && design.role !== "taxi") return "#555f5e";
  if (design.style === "european") return "#505650";
  return chrome;
}
// Interpolate a scalar between two endpoints.
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
