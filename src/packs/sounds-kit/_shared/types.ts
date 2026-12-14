// The pinned module sits beside the city's authoritative seam and the vehicles pack.
export * from "../../../seams/sounds";
export type { CityStyle, VehicleClass } from "../../../seams/ids";
export type { Surface } from "../../../seams/world";

/** The public measured lookup satisfies this type directly, including its readonly records. */
export interface VehicleRecord {
  readonly variant: {
    readonly id: string;
    readonly label: string;
    readonly class: import("../../../seams/ids").VehicleClass;
    readonly style: import("../../../seams/ids").CityStyle;
  };
  readonly handling: {
    readonly mass: number;
    readonly topSpeed: number;
    readonly drive: "front" | "rear" | "all";
  };
  readonly wheelRadius: number;
}
