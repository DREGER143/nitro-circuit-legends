// Encode each lamp switch and resolve its colour against the shared game clock.
import { Color } from "three";
import { lens, type Lamp } from "./design";
export interface LampState {
  head: boolean;
  brake: boolean;
  reverse: boolean;
  indicator: "off" | "left" | "right" | "hazard";
  roof: boolean;
  beacons: boolean;
}
export const lampsOff: LampState = {
  head: false,
  brake: false,
  reverse: false,
  indicator: "off",
  roof: false,
  beacons: false
};
export const channels = Object.keys(lens) as Lamp[];
export const daylightLens = {
  ...lens,
  head: { ...lens.head, off: "#d9dbd2" },
  brake: { ...lens.brake, off: "#c01418" },
  reverse: { ...lens.reverse, off: "#b9bcc0" },
  indicatorLeft: { ...lens.indicatorLeft, off: "#d8761a" },
  indicatorRight: { ...lens.indicatorRight, off: "#d8761a" }
};
export function daylightLenses(variant: {module: string}) {
  return variant.module === "vehicle-two-wheeler" || "daylightLenses" in variant;
}
const daylightOff = channels.map(n => new Color(daylightLens[n].off));
const runningTail = new Color("#de1720");
export const offColors = channels.map((n) => new Color(lens[n].off));
// Linear radiance is intentionally above white on a lit lens. The city ACES pass handles the highlight.
export const onColors = channels.map((n) => new Color(lens[n].on).multiplyScalar(lens[n].intensity));
// A shared unlit material supplies peak radiance. Its vertex and instance colours are fractions of this gain.
export const lampGain = Math.max(...channels.map(name => lens[name].intensity));
export const dimTail = new Color("#9e1521");
// Pack the active lamp switches into a circuit mask.
export function lampBits(state: LampState) {
  return (
    +state.head |
    (+state.brake << 1) |
    (+state.reverse << 2) |
    (+(state.indicator === "left" || state.indicator === "hazard") << 3) |
    (+(state.indicator === "right" || state.indicator === "hazard") << 4) |
    (+state.roof << 5) |
    (+state.beacons << 6)
  );
}
// Select the blink phase at the supplied time.
export function lampPhase(seconds: number) {
  return Math.floor(seconds * 3) % 2 | (Math.floor(seconds * 4) % 2 << 1);
}
// Resolve the lens tint from the circuit switches and blink phase.
export function lampColor(i: number, bits: number, phase: number, daylight = false): Color {
  if (i === 1 && !(bits & 2) && bits & 1) return daylight ? runningTail : dimTail;
  const on =
    i >= 6
      ? bits & 64 && (i === 6 ? !(phase & 2) : phase & 2)
      : bits & (1 << i) && ((i !== 3 && i !== 4) || !(phase & 1));
  return on ? onColors[i] : (daylight ? daylightOff : offColors)[i];
}
