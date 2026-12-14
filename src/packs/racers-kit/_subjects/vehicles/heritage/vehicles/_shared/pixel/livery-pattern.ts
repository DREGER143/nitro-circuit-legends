// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/livery-pattern.ts.
/** A point in metres on a planar projection. The caller places the pattern band. */
export interface PatternPoint {
  key: string;
  x: number;
  y: number;
  f: number;
  high: number;
  low: number;
  length: number;
  width: number;
  start: number;
  span: number;
}
type Mask = (p: PatternPoint) => boolean;

const fract = (v: number) => v - Math.floor(v);
const tri = (v: number) => Math.abs(fract(v) * 2 - 1);
const side = (p: PatternPoint) => p.key === "right" || p.key === "left";


// Two unequal peaks on the lower side panel, scaled to each body's paint field.
export function peaks(u: number, v: number) {
  return v < Math.max(0.63 - 1.85 * Math.abs(u - 0.35), 0.84 - 2.55 * Math.abs(u - 0.68));
}
export const peakPanel: Mask = p => side(p) && peaks(p.f / p.length, (p.y - p.low) / (p.high - p.low));

// Three overlapping blades form the outer flame and its smaller bright centre.
export const FLAME = {
  blades: [
    { at: -0.04, h: 1.0, base: 0.44 },
    { at: 0.25, h: 0.88, base: 0.42 },
    { at: 0.52, h: 0.7, base: 0.38 },
  ] as readonly { at: number; h: number; base: number }[],
  /** How far (share of the span) a full-height blade leans back, the bend of that lean, and the extra hook over the last stretch. */
  sweep: 0.2, bend: 1.4, hook: 0.2,
  /** The core: width share of the blade and the stretch of its height. */
  core: { w: 0.5, from: 0.1, to: 0.72 },
};
function flame(p: PatternPoint): number {
  if (!side(p)) return 0;
  const Hb = p.high - p.low, y = (p.y - p.low - 0.03) / Hb;
  if (y < 0 || y >= 1 || p.span < 1) return 0;
  const x = (p.f - p.start) / p.span;
  let out = 0;
  for (const b of FLAME.blades) {
    const s = y / b.h;
    if (s >= 1) continue;
    const c = b.at + b.base * 0.5 + FLAME.sweep * Math.pow(s, FLAME.bend) + FLAME.hook * Math.pow(s, 3.5);
    const w = b.base * 0.5 * Math.pow(1 - s, 0.85) * (0.55 + 0.45 * Math.min(1, s * 6 + 0.4));
    const d = Math.abs(x - c);
    if (d >= w) continue;
    out = Math.max(out, d < w * FLAME.core.w && s > FLAME.core.from && s < FLAME.core.to ? 2 : 1);
  }
  return out;
}
const flameCore: Mask = (p) => flame(p) === 2;

/** Mask number (LIVERIES `bit`) -> predicate. Index 0 is unused. */
/** Effect-byte bit of the flame core (bit 8; the seven pattern masks use bits 1..7). */
export const FLAME_CORE_BIT = 128;

export const PATTERNS: (Mask | null)[] = [
  null,
  // Twin stripes
  (p) => !side(p) && Math.abs(Math.abs(p.x) - p.width * 0.11) < p.width * 0.034,
  // Rally band
  (p) => p.key !== "top" && (Math.abs(p.y - p.high * 0.52) < 0.07 || Math.abs(p.y - p.high * 0.52 - 0.17) < 0.032),
  // Flames
  (p) => flame(p) > 0,
  // Chequers
  (p) => {
    const cell = 0.125;
    if (p.key === "top") return p.f < cell * 4 && (Math.floor(p.x / cell) + Math.floor(p.f / cell)) % 2 === 0;
    const inBand = p.y > p.low + 0.1 && p.y < p.low + 0.1 + cell * 2;
    return inBand && (Math.floor((side(p) ? p.f : p.x) / cell) + Math.floor(p.y / cell)) % 2 === 0;
  },
  // Split
  (p) => p.key !== "top" && p.y < p.high * (side(p) ? 0.42 + 0.5 * (p.f / p.length) : 0.68),
  // Dots
  (p) => {
    const u = side(p) || p.key === "top" ? p.f : p.x, v = side(p) ? p.y : p.key === "top" ? p.x : p.y;
    const tu = Math.floor(u * 16 + 1e-4), tv = Math.floor(v * 16 + 1e-4);
    const dx = ((((tu + (Math.floor(tv / 9) & 1) * 4) % 9) + 9) % 9) - 4, dy = ((tv % 9) + 9) % 9 - 4;
    return dx * dx + dy * dy <= 5;
  },
  // Lightning
  (p) => side(p) && Math.abs(p.y - (p.high * 0.5 + (tri(p.f / 1.1) - 0.5) * 0.36)) < 0.075,
];

export function patternBits(p: PatternPoint) {
    let bits = 0;
    for (let m = 1; m < PATTERNS.length; m++) if (PATTERNS[m]!(p)) bits |= 1 << (m - 1);
    if (flameCore(p)) bits |= FLAME_CORE_BIT; // c-garage12: the second flame colour (read only while the flames pattern is fitted)
    return bits;
}
