// Vehicle foley uses measured mass and class to size the latch, chassis modes and debris.
import { Burst } from "./burst";
import { motors, unit, voicing } from "./engine";
import type { VehicleRecord } from "./types";

// Body-mode Hz, panel decay in seconds and latch Hz. A hinge creaks on release;
// the seal seats before the catch on closure. The heavier doors retain bass longer.
const panels = {
  kei: [408, 0.15, 3680], compact: [284, 0.22, 2540], sedan: [181, 0.33, 1850],
  utility: [117, 0.46, 1290], truck: [86, 0.58, 985]
} as const;

export function door(b: Burst, car: VehicleRecord, open: boolean) {
  const cls = car.variant.class;
  if (open) b.bandwidth(4150);
  if (cls === "bicycle" || cls === "scooter" || cls === "motorbike") return;
  if (cls === "bus") {
    b.band(0.014, open ? 0.70 : 0.52, open ? 2200 : 1540, 680, 0.65, 0.97, 0.037, 0.16);
    b.tone(0.08, 0.31, open ? 256 : 187, open ? 169 : 236, 0.22, "triangle", 0.027);
    b.tone(open ? 0.46 : 0.39, 0.22, 142, 72, open ? 0.44 : 0.65);
    return;
  }
  if (cls === "van") {
    const travel = open ? 0.59 : 0.46;
    b.band(0, 0.069, 2100, 1190, 1.1, 1.18);
    b.band(0.05, travel, open ? 760 : 1170, open ? 1450 : 560, 1.24, open ? 1.34 : 0.67, 0.048, travel * 0.61);
    for (let i = 0; i < 9; i++) {
      const at = 0.06 + i * travel / 10;
      b.tone(at, 0.075, 264 + i * 13, 174, 0.22, "triangle");
    }
    b.tone(travel, 0.28, open ? 211 : 156, 86, open ? 0.64 : 1.21, "triangle");
    b.band(travel + 0.018, 0.069, 2150, 1280, 1, 1.15);
    return;
  }
  const light = voicing(car) === motors.kei;
  const body = light ? panels.kei : cls === "compact" ? panels.compact : cls === "truck" ? panels.truck
    : cls === "suv" || cls === "pickup" ? panels.utility : panels.sedan;
  const massTrim = 1.04 - 0.08 * unit(car.handling.mass / 2600);
  const [mode, decay, latch] = body;
  const first = open ? 0.068 : 0.004;
  const catchAt = open ? 0.004 : 0.035;
  b.band(catchAt, 0.085, latch, latch * 0.62, 0.83, open ? 1.83 : 1.36);
  b.tone(catchAt + 0.017, 0.080, latch * 0.46, latch * 0.35, 0.48, "triangle");
  b.tone(first, decay * (open ? 0.85 : 1), mode * massTrim, mode * 0.65, open ? 0.86 : 1.55, "triangle");
  b.tone(first + 0.012, decay * 0.75, mode * 2.65, mode * 2.27, open ? 0.39 : 0.55);
  b.band(first, decay * 0.87, mode * 4.9, mode * 1.85, 0.83, open ? 0.96 : 1.38);
  // The hinge stop damps the opening panel. The seal compresses as the door seats.
  b.band(first + 0.032, Math.min(0.31, decay + 0.05), mode * 5.6, mode * 2.8, 0.75,
    1.4 * (open ? 1.06 : 1), 0.018, open ? 0.088 : 0.076);
  if (open) b.band(0.103, 0.18, mode * 3.9, mode * 5.8, 3.5, 0.38, 0.026);
}

function shatter(b: Burst, energy: number) {
  b.band(0.073, 0.58, 4880, 2700, 0.87, 2.15 * energy, 0.007, 0.14);
  for (let i = 0; i < 20; i++) {
    const fraction = i / 20;
    const delay = 0.22 + fraction * 1.65 + b.random() * 0.072;
    const hz = 1520 + b.random() * 3940;
    const level = (1 - fraction) ** 1.2 * 0.45 + 0.032;
    b.tone(delay, 0.13 + b.random() * 0.16, hz, hz * 0.97, level);
    b.band(delay + 0.007, 0.09, hz * 1.16, hz * 0.63, 1.3, level * 1.2);
  }
}

export function crash(b: Burst, car: VehicleRecord, speed: number) {
  const energy = unit(Math.abs(speed) / (80 / 3.6));
  const mass = unit(Math.log2(car.handling.mass / 160) / 5);
  // The bumper flexes on a parking tap. Only higher speeds buckle successive panels.
  const contact = 0.68 + 1.34 * energy;
  b.tone(0, 0.25 + energy * 0.37, 235 - 60 * mass, 87 - 27 * mass, contact, "triangle");
  b.band(0.008, 0.18 + energy * 0.24, 1380 - 310 * mass, 415, 0.83, contact * 1.45, 0.005, 0.018);
  b.tone(0.029, 0.14, 398, 287, 0.33 + energy * 0.28);
  // A low-speed bumper skin and its mounts flex back after contact.
  if (energy < 0.40) {
    const rebound = 1 - unit((energy - 0.18) / 0.22);
    b.band(0.044, 0.25 + 0.14 * energy, 960 - 180 * mass, 345, 0.80,
      1.38 * (0.94 + 0.32 * energy) * rebound, 0.021, 0.092);
  }
  if (energy <= 0.19) return;
  const crush = energy ** 2;
  const panels = 2 + Math.round(energy * 7);
  for (let i = 0; i < panels; i++) {
    const f = 720 + b.random() * 1600;
    const delay = 0.028 + i * (0.035 + energy * 0.144);
    const force = crush * (1.47 - i / panels * 0.73);
    b.band(delay, 0.17 + 0.53 * energy, f, f * 0.62, 0.71, force * 3.10, 0.012, 0.13 * energy);
    b.tone(delay + 0.019, 0.20 + 0.39 * energy, f * 0.32, f * 0.22, force * 1.21, "triangle");
  }
  if (energy > 0.65) {
    b.bandwidth(3850);
    // As the body folds, ringing struts and the dragging undertray outlast the first contact.
    for (let i = 0; i < 4; i++) {
      const at = 0.13 + i * 0.48;
      const f = 1170 - i * 142;
      b.band(at, 0.74, f * 1.34, f * 0.76, 1.9, (3.4 - i * 0.35) * crush, 0.063, 0.25);
      b.tone(at + 0.025, 0.62, f, f * 0.68, (1.63 - i * 0.22) * crush, "triangle", 0.086);
    }
    if (car.variant.class !== "bicycle" && car.variant.class !== "motorbike" && car.variant.class !== "scooter") shatter(b, crush);
    for (let i = 0; i < 7; i++) {
      const hz = 194 + b.random() * 249;
      const delay = 1.37 + 0.19 * i + b.random() * 0.048;
      b.tone(delay, 0.23, hz, hz * 0.71, crush * 0.58 / (1 + i * 0.56), "triangle");
    }
  }
}
export function scrape(b: Burst, speed: number) {
  const k = unit(Math.abs(speed) / 18);
  for (let i = 0; i < 5; i++) {
    b.band(i * 0.075, 0.11 + k * 0.09, 840 + k * 2030, 630 + b.random() * 890, 2.4, 0.20 + k * 0.35, 0.015);
    b.tone(i * 0.075 + 0.016, 0.085, 1160 + b.random() * 200, 715, 0.05 + k * 0.05, "triangle");
  }
}
export function gear(b: Burst, car: VehicleRecord) {
  const weight = unit(car.handling.mass / 3500);
  b.tone(0, 0.15, 185 - 62 * weight, 71, 0.75, "triangle");
  b.band(0.012, 0.091, 1510, 630, 1.1, 1.06);
  b.tone(0.047, 0.085, 345, 181, 0.24);
}
/** A tyre catching on drift exit, followed by the short swell as power returns. */
export function driftBoost(b: Burst, car: VehicleRecord) {
  const wheel = Math.max(0.20, car.wheelRadius);
  b.band(0, 0.13, 1530, 830, 0.81, 1.25, 0.014);
  b.band(0.039, 0.32, 820, 2470, 0.90, 1.44, 0.10);
  b.tone(0.043, 0.25, 48 / wheel, 87 / wheel, 0.56, "triangle", 0.069);
}

export function bicycleBell(b: Burst) {
  for (const delay of [0, 0.103]) {
    b.tone(delay, 0.47, 2385, 2380, 0.17);
    b.tone(delay, 0.38, 2433, 2428, 0.10);
    b.tone(delay, 0.105, 5470, 5360, 0.065);
  }
}
