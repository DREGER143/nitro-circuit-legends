// PlayDrop gameplay template v2: the seeded random source. Canonical copy: contract/kit/seeded-random.mjs.
// No imports, so it loads in a browser bundle as well as in Node. Vendored beside template-kit.mjs
// (`node contract/sync-kit.mjs`); never edit a copy.

/** Small deterministic random source for level generators: same seed, same sequence, on every machine. */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
