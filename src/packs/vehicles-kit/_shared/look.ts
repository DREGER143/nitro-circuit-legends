// Shared by the garage, procedural controls, placements and creator JSON.
export const lookOptions = {
  pattern: ["none", "band", "twinStripes", "rally", "split", "chequer", "flames", "bolt", "dots"],
  wheels: [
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
    "cast"
  ],
  spoiler: ["none", "lip", "wing", "tall"],
  roof: ["none", "rack", "lightBar", "sign"],
  tint: ["clear", "smoke", "dark", "limo"]
} as const;

export const doorNumbers = ["none", ...Array.from({ length: 100 }, (_, i) => i)] as const;

export interface VehicleAppearance {
  readonly paint?: string;
  readonly secondary?: string;
  readonly trim?: string;
  readonly pattern?: (typeof lookOptions.pattern)[number];
  readonly words?: string;
  readonly number?: number | "none";
  readonly wheels?: string;
  readonly rims?: string;
  readonly spoiler?: (typeof lookOptions.spoiler)[number];
  readonly roof?: (typeof lookOptions.roof)[number];
  readonly tint?: (typeof lookOptions.tint)[number];
  readonly glow?: string;
}
