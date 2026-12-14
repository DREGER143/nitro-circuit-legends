import { type Assembly, type Part, type V } from "../modeling";
import { kartLayouts } from "../layouts";
import { bucket, pedal } from "../cockpit";
import { kartSteer } from "../kart-steer";
import { coarseFinish, roadWheel } from "./panels";

// Alternating tread blocks wrap the crown and turn down the shoulders.
function trailWheel(p: Part, radius: number, width: number, s: number, near: boolean) {
  const n = near ? 24 : 8;
  const rings = [[-0.5, 0.82], [-0.37, 1], [0.04, 1], [0.38, 1], [0.5, 0.82], [0.5, 0.53]]
    .map(([x, scale], band) => Array.from({ length: n }, (_, i): V => {
      const a = i * 2 * Math.PI / n;
      const cut = near && (band === 1 || band === 3) && i % 3 === (band === 1 ? 1 : 2);
      const r = radius * scale * (cut ? 0.9 : 1);
      return [s * width * x, r * Math.cos(a), s * r * Math.sin(a)];
    }));
  if (!near) rings.splice(1, 3, ...(coarseFinish(p) ? [rings[2]] : [rings[1], rings[3]]));
  p.shell(rings, (band, i) => {
    if (i < 0) return band === 0 ? "#303338" : p.look.rims ?? "#cdb587";
    if (near && band === 4) return "#373b40";
    return (i + band) % 3 === 0 ? "#424345" : "#202327";
  });
  if (near) {
    p.turn([s * width * 0.50, 0, 0], [s, 0, 0],
      [[0.001, radius * 0.37, "#52575c"], [0.009, radius * 0.25, p.look.rims ?? "#cab790"]], 6);
  }
}

export function rollingChassis(a: Assembly, variant: keyof typeof kartLayouts, near: boolean) {
  const { seat, hands, track, wheelRadius, wheelbase } = kartLayouts[variant];
  const p = a.fixed;
  bucket(p, [...seat], near);
  a.socket("seat", [...seat]);
  a.socket("camera", [0, seat[1] + 0.99, seat[2] - 0.35]);
  kartSteer(a, hands, near, variant === "heavy");
  for (const s of [1, -1]) {
    const suffix = s === 1 ? "L" : "R";
    const x = (s * track) / 2;
    const steer = a.part("steerF" + suffix, [x, wheelRadius, wheelbase / 2]);
    for (const front of [true, false]) {
      const wheel = front
        ? a.part("wheelF" + suffix, [0, 0, 0], steer)
        : a.part("wheelR" + suffix, [x, wheelRadius, -wheelbase / 2]);
      if (variant === "buggy" && !a.look.wheels) trailWheel(wheel, wheelRadius, front ? 0.29 : 0.40, s, near);
      else {
        const width = variant === "buggy" ? (front ? 0.29 : 0.40) : variant === "heavy" ? (front ? 0.30 : 0.355) : (front ? 0.26 * 0.73 : 0.346);
        roadWheel(wheel, wheelRadius, width / (near ? 1.015 : 1.04), s, near);
      }
    }
    const foot: V = [s * 0.145, seat[1] - 0.04, 0.48];
    a.socket("foot" + suffix, foot);
    if (near) pedal(p, foot);
    a.socket("spark" + suffix, [x, 0.014, -wheelbase / 2]);
  }
}
