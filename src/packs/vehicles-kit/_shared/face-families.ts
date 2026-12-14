// Match each street's small passenger, large passenger and commercial fascias to the vehicle's purpose.
import type { BodyDimensions, CarRecord } from "./body-programs";

export const families = ["Small cars", "Large cars", "Work vehicles", "Two-wheelers"] as const;
export function faceFamily(cls: string, body?: string) {
  if (cls === "bicycle" || cls === "motorbike" || cls === "scooter") return families[3];
  if (["van", "truck", "pickup", "bus"].includes(cls)) return families[2];
  return cls === "compact" || (cls === "police" && body === "hatch") ? families[0] : families[1];
}

// Wheel tooling follows the commercial and passenger fittings, with the sports alloys and trail tyres retained.
export function familyWheel(car: CarRecord, wheel: BodyDimensions["wheel"]): BodyDimensions["wheel"] {
  const family = faceFamily(car.class, car.body);
  if (car.style === "european" && family === "Work vehicles") return "steel";
  if (car.style === "european" && car.body === "hatch" && family === "Large cars") return "dish";
  if (car.style === "tokyo" && family === "Work vehicles") return "steel";
  if (car.style === "tokyo" && car.body === "saloon") return "dish";
  return wheel;
}
