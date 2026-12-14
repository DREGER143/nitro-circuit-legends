// Describe each vehicle’s mass, centre of mass, driven axle and maximum speed in SI units.
import type { Vec3 } from "./modeling";

export interface Handling {
  mass: number;
  centreOfMass: Vec3;
  drive: "front" | "rear" | "all";
  topSpeed: number;
}

// The origin is the axle midpoint on the ground. Positive longitudinal bias moves weight to the front axle.
export function handling(
  mass: number,
  height: number,
  forward: number,
  drive: Handling["drive"],
  topSpeed: number
): Handling {
  return { mass, centreOfMass: [0, height, forward], drive, topSpeed };
}
