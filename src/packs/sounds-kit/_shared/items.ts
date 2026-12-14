// Original game foley. Each action occupies one bounded mixer voice, including its reflections.
import type { Burst } from "./burst";
import type { SoundEvent } from "./types";

type Action<K extends SoundEvent["kind"]> = Extract<SoundEvent, { kind: K }>;
type Firearm = "sidearm" | "automatic" | "shotgun" | "precision";

function firearm(item: string): Firearm {
  switch (item) {
    case "smg": case "rifle": case "automatic": return "automatic";
    case "shotgun": return "shotgun";
    case "sniper": case "precision": return "precision";
    default: return "sidearm";
  }
}

export function swing(b: Burst, item: string) {
  if (item === "fist") {
    b.band(0, 0.14, 720, 1750, 0.68, 1.18, 0.037);
  } else if (item === "knife") {
    b.band(0, 0.125, 3700, 7100, 1.1, 0.92, 0.028);
    b.tone(0.027, 0.092, 2850, 1670, 0.10);
  } else if (item === "baton" || item === "crowbar") {
    b.band(0, 0.17, 1170, 2980, 1.5, 1.12, 0.057);
    b.band(0.081, 0.086, 2800, 1240, 2.3, 0.74);
  } else {
    b.band(0, 0.32, 380, 1390, 0.76, 1.72, 0.12);
    b.band(0.083, 0.16, 1380, 670, 0.90, 0.95, 0.062);
  }
}

function bottleBreak(b: Burst) {
  b.tone(0, 0.088, 702, 562, 0.81, "triangle");
  b.band(0.008, 0.16, 4410, 2300, 0.62, 1.78);
  for (let i = 0; i < 11; i++) {
    const hz = 1570 + b.random() * 3610;
    const at = 0.044 + i * 0.058 + b.random() * 0.037;
    b.tone(at, 0.17, hz, hz * 0.987, 0.31 / (1 + i * 0.22));
    b.tone(at + 0.018, 0.062, hz * 1.37, hz * 1.34, 0.085 / (1 + i * 0.17));
  }
}

export function hit(b: Burst, e: Action<"hit">) {
  const k = e.knockout ? 1.18 : 1;
  if (e.item === "fire-bottle") return bottleBreak(b);
  if (e.item === "fist") {
    b.tone(0, 0.14, 167, 69, 1.08 * k);
    b.band(0.005, 0.095, 1250, 470, 0.84, 1.30 * k);
  } else if (["sidearm", "automatic", "shotgun", "precision"].includes(e.role)) {
    b.band(0, 0.084, 2250, 680, 0.77, 1.42 * k);
    b.tone(0.021, 0.13, 680, e.knockout ? 270 : 540, .58 * k, "triangle");
  } else if (e.item === "knife") {
    b.band(0, 0.064, 4740, 1610, 0.67, 1.3 * k);
    b.band(0.026, 0.16, 3100, 760, 2.4, 0.84 * k, 0.013);
    b.tone(0.013, 0.19, 1845, 1780, 0.17 * k);
  } else if (e.item === "baton" || e.item === "crowbar") {
    b.tone(0, 0.17, 358, 191, 0.93 * k, "triangle");
    b.tone(0.016, 0.19, 1160, 1115, 0.24 * k);
    b.band(0, 0.066, 1580, 540, 0.85, 1.4 * k);
  } else {
    b.tone(0, 0.16, 594, 466, 0.81 * k);
    b.tone(0.006, 0.22, 208, 171, 0.86 * k);
    b.band(0.003, 0.073, 1420, 610, 1.3, 1.36 * k);
  }
}

export function hurt(b: Burst, down: boolean) {
  b.band(0, 0.23, 368, 155, 0.64, 1.29);
  b.tone(0.011, 0.26, 131, 67, 0.95);
  b.band(0.035, 0.23, 960, 455, 0.86, 0.64, 0.037);
  if (down) b.band(0.23, 0.39, 790, 274, 0.73, 0.91, 0.022);
}

export function toss(b: Burst, item: string) {
  b.band(0, 0.24, 860, 340, 0.86, 0.83, 0.062);
  if (item === "fire-bottle") {
    b.tone(0.01, 0.19, 1135, 1050, 0.31);
    b.tone(0.042, 0.15, 2890, 2770, 0.093);
    b.band(0.074, 0.20, 717, 1130, 2.4, 0.69, 0.052);
  } else {
    b.tone(0.018, 0.092, 624, 359, 0.32, "triangle");
  }
}

export function spray(b: Burst, item: string, on: boolean) {
  const can = item === "spray-can";
  b.band(0, 0.055, 1990, 1260, 1.6, 0.54);
  b.band(0.017, on ? 0.80 : 0.16, can ? 5300 : 3210, on ? 4150 : 950,
    0.59, can ? 0.67 : 0.88, 0.021, on ? 0.51 : 0);
  if (!can && on) b.band(0.036, 0.72, 726, 1110, 0.76, 0.79, 0.062, 0.43);
}

export function shot(b: Burst, e: Action<"shot">) {
  // One report per gameplay event. The caller controls repetition.
  const role = e.role === "sidearm" || e.role === "automatic" || e.role === "shotgun" || e.role === "precision" ? e.role : firearm(e.item);
  switch (role) {
    case "sidearm":
      b.band(0, 0.11, 2940, 980, 0.63, 2.18);
      b.tone(0.006, 0.15, 320, 105, 0.86, "triangle");
      b.band(0.112, 0.19, 1530, 750, 1.1, 0.71);
      break;
    case "automatic":
      b.band(0, 0.079, 3740, 1670, 0.79, 2.12);
      b.tone(0, 0.10, 412, 176, 0.72, "triangle");
      b.band(0.041, 0.072, 890, 2610, 1.8, 1.24);
      b.band(0.137, 0.13, 2150, 1120, 1.2, 0.54);
      break;
    case "shotgun":
      b.band(0, 0.25, 1590, 420, 0.58, 2.04, 0.006, 0.032);
      b.tone(0.01, 0.35, 168, 58, 1.17);
      b.band(0.021, 0.21, 3240, 1290, 0.69, 1.26);
      b.band(0.19, 0.41, 869, 405, 0.74, 0.83, 0.025);
      break;
    case "precision":
      b.band(0, 0.091, 4950, 1990, 0.83, 2.17);
      b.tone(0.005, 0.22, 253, 86, 0.99, "triangle");
      b.band(0.161, 0.17, 2470, 1120, 0.85, 1.07);
      b.band(0.338, 0.24, 1500, 720, 0.91, 0.62);
      b.band(0.55, 0.28, 890, 475, 1.08, 0.33);
  }
}

// Contact material and timing distinguish the four prop actions even in a quiet scene.
function click(b: Burst, delay: number, hz: number, level: number, length = 0.07) {
  b.band(delay, length, hz * 1.55, hz * 0.72, 1.2, level);
  b.tone(delay + 0.004, length * 1.13, hz * 0.61, hz * 0.43, level * 0.42, "triangle");
}
export function mechanism(b: Burst, item: string, reload: boolean) {
  const role = firearm(item);
  if (!reload) {
    switch (role) {
      case "sidearm": return click(b, 0, 2260, 0.79, 0.055);
      case "automatic":
        click(b, 0, 1470, 0.86);
        return click(b, 0.039, 2640, 0.37, 0.041);
      case "shotgun": return click(b, 0, 705, 0.94, 0.12);
      case "precision":
        click(b, 0, 3240, 0.58, 0.042);
        return b.tone(0.012, 0.14, 1190, 1130, 0.18);
    }
  }
  switch (role) {
    case "sidearm":
      click(b, 0, 2140, 0.66);
      click(b, 0.23, 790, 1.15, 0.10);
      return click(b, 0.32, 2430, 0.78);
    case "automatic":
      b.band(0, 0.15, 2240, 740, 1.61, 0.68, 0.026);
      click(b, 0.29, 575, 1.26, 0.12);
      click(b, 0.46, 1770, 0.76);
      return click(b, 0.52, 2370, 0.69);
    case "shotgun":
      for (let i = 0; i < 3; i++) click(b, i * 0.20, 902 + i * 94, 0.92);
      b.band(0.62, 0.23, 680, 1870, 1.7, 1.04, 0.041);
      return click(b, 0.81, 590, 1.03);
    case "precision":
      click(b, 0, 1940, 0.80);
      b.band(0.08, 0.23, 1180, 520, 2.3, 0.95, 0.052);
      click(b, 0.45, 1250, 0.63);
      b.band(0.63, 0.18, 700, 1580, 2.4, 0.79, 0.047);
      return click(b, 0.82, 1280, 1.03);
  }
}
