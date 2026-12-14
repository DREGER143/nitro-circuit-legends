// Four-stroke firing order, gearbox hysteresis and original class voicings, all in SI units.
import type { VehicleClass, VehicleRecord } from "./types";

type Family = VehicleClass | "kei";
export interface Motor {
  cylinders: number;
  idle: number;
  redline: number;
  gears: number;
  brightness: number;
  burble: number;
  diesel: number;
  horn: number;
}

function motor(cylinders: number, idle: number, redline: number, gears: number,
  brightness: number, burble: number, diesel: number, horn: number): Motor {
  return { cylinders, idle, redline, gears, brightness, burble, diesel, horn };
}

export const motors: Record<Family, Motor> = {
  // cylinders, idle/limit rpm, gear count, exhaust edge, half-order burble, injector clatter, horn Hz
  scooter: motor(1, 1860, 8700, 1, 1.42, 0.08, 0, 715),
  kei: motor(2, 1080, 7600, 4, 1.23, 0.09, 0, 585),
  motorbike: motor(2, 1260, 9400, 6, 1.12, 0.54, 0, 545),
  compact: motor(4, 880, 6450, 5, 0.99, 0.12, 0, 465),
  sedan: motor(6, 720, 5850, 5, 0.74, 0.10, 0, 381),
  taxi: motor(4, 810, 5600, 5, 0.87, 0.12, 0, 428),
  police: motor(8, 695, 6050, 6, 0.94, 0.34, 0, 363),
  muscle: motor(8, 630, 5450, 4, 0.72, 0.80, 0, 330),
  sports: motor(8, 990, 8650, 7, 1.35, 0.21, 0, 505),
  suv: motor(6, 660, 5100, 5, 0.68, 0.37, 0, 296),
  pickup: motor(8, 625, 4650, 5, 0.64, 0.53, 0, 264),
  van: motor(4, 795, 3900, 5, 0.86, 0.14, 0.56, 320),
  truck: motor(6, 600, 2900, 6, 0.72, 0.32, 0.84, 158),
  bus: motor(6, 550, 2200, 4, 0.65, 0.41, 1, 111),
  bicycle: motor(0, 0, 0, 1, 0, 0, 0, 0)
};

export const unit = (value: number) => Math.max(0, Math.min(1, value));
export const firingHz = (rpm: number, cylinders: number) => rpm * cylinders / 120;

const keiLabel = /\bkei\b/i;
export function voicing(record: VehicleRecord) {
  return motors[keiLabel.test(record.variant.label) ? "kei" : record.variant.class];
}

export function selectedGear(speed: number, topSpeed: number, gears: number, previous: number) {
  const travel = unit(Math.abs(speed) / topSpeed) * gears;
  const next = Math.min(gears - 1, Math.floor(travel));
  if (previous < 0 || Math.abs(next - previous) > 1) return next;
  if (next > previous && travel < next + 0.035) return previous;
  if (next < previous && travel > previous - 0.13) return previous;
  return next;
}

export function engineRpm(p: Motor, speed: number, topSpeed: number, gear: number, throttle: number, grounded: boolean) {
  if (!p.cylinders) return 0;
  const ratio = unit(Math.abs(speed) / topSpeed);
  const inGear = unit(ratio * p.gears - gear);
  const base = gear === 0 ? 0 : 0.45 + 0.11 * gear / p.gears;
  const road = base + (1 - base) * inGear;
  const free = grounded ? 0.14 * throttle * (1 - ratio) : unit(throttle);
  return p.idle + (p.redline - p.idle) * Math.max(free, road);
}

export function distanceGain(metres: number) {
  const edge = unit((60 - metres) / 12);
  return edge / (1 + Math.max(0, metres - 1.5) * 0.14);
}

export function stereoPan(dx: number, dz: number, yaw: number) {
  // In the sound seam +Z faces forward, so the listener's right ear lies at -X at zero yaw.
  return Math.max(-0.96, Math.min(0.96, (dz * Math.sin(yaw) - dx * Math.cos(yaw)) / Math.max(1.3, Math.hypot(dx, dz))));
}

export function doppler(distance: number, last: number, dt: number) {
  if (dt <= 0 || dt > 0.35) return 1;
  const radialSpeed = Math.max(-40, Math.min(40, (distance - last) / dt));
  return 343 / (343 + radialSpeed);
}
