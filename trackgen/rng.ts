// Seeded randomness for the generator: one stream per purpose, so adding scenery never moves a corner.
export type Rng = () => number;

/** Mulberry32: fast, 32-bit state, good enough for layout choices. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable 32-bit hash of numbers and words (FNV-1a over their text). */
export function hash(...parts: (string | number)[]): number {
  let h = 0x811c9dc5;
  const text = parts.join('|');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const range = (r: Rng, lo: number, hi: number): number => lo + (hi - lo) * r();
export const pick = <T>(r: Rng, items: readonly T[]): T => items[Math.min(items.length - 1, Math.floor(r() * items.length))];

/** Picks a key by weight. */
export function weighted<K extends string>(r: Rng, weights: Readonly<Record<K, number>>): K {
  const keys = Object.keys(weights) as K[];
  let total = 0;
  for (const k of keys) total += Math.max(0, weights[k]);
  let x = r() * total;
  for (const k of keys) {
    x -= Math.max(0, weights[k]);
    if (x < 0) return k;
  }
  return keys[keys.length - 1];
}
