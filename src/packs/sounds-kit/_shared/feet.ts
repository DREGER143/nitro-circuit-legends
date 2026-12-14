// The heel, sole and toe interact with different materials. A roll has separate hand, shoulder and heel contacts.
import { Burst } from "./burst";
import { unit } from "./engine";
import type { Surface } from "./types";

interface Sole {
  heel: number;
  grit: number;
  ring: number;
  length: number;
}
const soles: Record<Surface, Sole> = {
  asphalt: { heel: 135, grit: 1650, ring: 0.11, length: 0.083 },
  concrete: { heel: 190, grit: 2650, ring: 0.20, length: 0.065 },
  cobble: { heel: 214, grit: 1700, ring: 0.24, length: 0.086 },
  pavement: { heel: 158, grit: 2080, ring: 0.15, length: 0.077 },
  deck: { heel: 121, grit: 1170, ring: 0.30, length: 0.150 },
  sand: { heel: 76, grit: 2780, ring: 0.035, length: 0.166 },
  dirt: { heel: 100, grit: 990, ring: 0.065, length: 0.124 },
  grass: { heel: 89, grit: 3300, ring: 0.05, length: 0.157 },
  water: { heel: 99, grit: 2180, ring: 0.07, length: 0.215 }
};

function material(b: Burst, surface: Surface, k: number, j: number, offset: number) {
  const s = soles[surface];
  const hz = s.grit * j;
  switch (surface) {
    case "water":
      b.band(offset, 0.225, 770 * j, 3400 * j, 0.66, 0.88 * k, 0.013);
      for (let i = 0; i < 4; i++) {
        const f = (550 + b.random() * 810) * j;
        b.tone(offset + 0.036 + i * 0.027, 0.049, f, f * 1.82, k * 0.080);
      }
      break;
    case "sand":
    case "dirt":
      for (let i = 0; i < (surface === "sand" ? 6 : 3); i++) {
        const f = hz * (0.67 + b.random() * 0.65);
        b.band(offset + i * 0.018, s.length * 0.62, f, f * 0.61, 0.81, k * 0.47 / (1 + i * 0.22));
      }
      break;
    case "grass":
      b.band(offset, 0.13, 1150, 780, 0.65, k * 0.31, 0.016);
      b.band(offset + 0.038, 0.15, hz, hz * 1.35, 0.9, k * 0.42, 0.025);
      break;
    case "deck":
      b.tone(offset, 0.165, 256 * j, 227 * j, k * 0.16);
      b.tone(offset + 0.014, 0.115, 543 * j, 534 * j, k * 0.082);
      b.band(offset, 0.033, hz, 810, 1.60, k * 0.32);
      break;
    case "cobble":
      b.tone(offset + 0.039, 0.054, 377 * j, 301 * j, k * 0.12, "triangle");
      b.band(offset + 0.063, 0.047, hz * 1.6, hz, 1.7, k * 0.39);
      break;
    case "asphalt":
      // Soft rubber compresses before the grit drags across it.
      b.band(offset, 0.15, 1040 * j, 550 * j, 0.70, k * 0.71, 0.021);
      b.band(offset + 0.036, 0.09, 2880 * j, 1740 * j, 1.20, k * 0.29, 0.015);
      break;
    case "concrete":
      b.band(offset, 0.052, 3750 * j, 2590 * j, 0.68, k * 0.95, 0.003);
      b.tone(offset + 0.004, 0.066, 920 * j, 595 * j, k * 0.25, "triangle");
      break;
    case "pavement":
      // Two short slab modes, followed by a harder edge tick at toe-off.
      b.tone(offset, 0.17, 343 * j, 328 * j, k * 0.43);
      b.tone(offset + 0.005, 0.10, 704 * j, 690 * j, k * 0.17);
      b.band(offset, 0.049, 1580 * j, 980 * j, 1.12, k * 0.53);
      break;
  }
}

export function step(b: Burst, surface: Surface, running: boolean, weight = 1, offset = 0) {
  const s = soles[surface];
  // Loose dirt absorbs the high-frequency attack. Raise its soft contacts to carry over passing traffic.
  const contact = weight * (surface === "dirt" ? 1.65 : 1);
  const k = contact * (running ? 1.64 : 1.40) * (0.81 + b.random() * 0.39);
  const j = (0.84 + b.random() * 0.32) * (running ? 0.94 : 1.04);
  const heel = offset + 0.002 + b.random() * 0.011;
  const length = s.length * (0.86 + b.random() * 0.34) * (running ? 1.16 : 1);
  b.tone(heel, length, s.heel * j, s.heel * j * 0.53, k * (s.ring + 0.16), "triangle");
  const toe = heel + (running ? 0.038 : 0.065) + b.random() * (running ? 0.037 : 0.073);
  const push = k * (0.65 + b.random() * 0.57);
  b.tone(toe, length * 0.77, s.heel * j * 1.31, s.heel * j * 0.80, push * s.ring);
  material(b, surface, k, j, heel + 0.003);
  b.band(toe, length, s.grit * j * 0.66, s.grit * j * 0.94, 0.71, push * 0.48);
  if (surface === "pavement") b.tone(toe, 0.092, 1030 * j, 998 * j, push * 0.25, "triangle");
}

export function jump(b: Burst) {
  b.band(0, 0.126, 670, 1680, 0.76, 0.85, 0.016);
  b.tone(0.029, 0.10, 144, 73, 0.51, "triangle");
  b.band(0.094, 0.116, 1880, 1100, 1.4, 0.44, 0.026);
}

export function landing(b: Burst, surface: Surface, speed: number) {
  const k = unit(Math.abs(speed) / 11);
  step(b, surface, true, 0.54 + 0.57 * k);
  b.tone(0.013, 0.12 + 0.21 * k, 114 - k * 12, 44, 0.13 + 0.43 * k);
  b.band(0.045, 0.12 + k * 0.16, 520 + 420 * k, 230, 0.80, 0.09 + k * 0.35);
  if (k > 0.58) b.band(0.085, 0.18, 2230, 710, 0.66, k * 0.21, 0.020);
}

export function roll(b: Burst, surface: Surface) {
  const s = soles[surface];
  material(b, surface, 0.72, 1.06, 0);
  b.tone(0.025, 0.11, 153, 83, 0.22);
  b.band(0.075, 0.32, 1680, 530, 0.70, 0.47, 0.052);
  b.tone(0.157, 0.21, 117, 48, 0.39, "triangle", 0.016);
  b.band(0.225, 0.25, s.grit * 0.61, s.grit, 0.9, 0.33, 0.039);
  step(b, surface, false, 0.60, 0.38);
}
