// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/livery-font.ts.
// Glyphs have five rows. Their rows run from top to bottom.
const G: Record<string, string> = {
  F: "111100110100100", G: "111100101101111", H: "101101111101101", J: "001001001101111",
  Q: "111101101111001", Z: "111001010100111",
  A: "010101111101101", B: "110101110101110", C: "111100100100111", D: "110101101101110", E: "111100110100111",
  I: "111010010010111", K: "101101110101101", L: "100100100100111", M: "101111111101101", N: "110101101101101",
  O: "111101101101111", P: "110101110100100", R: "110101110101101", S: "111100111001111", T: "111010010010010",
  U: "101101101101111", V: "101101101101010", X: "101101010101101", Y: "101101010010010",
  "0": "111101101101111", "1": "010110010010111", "2": "111001111100111", "3": "111001111001111", "4": "101101111001001",
  "5": "111100111001111", "6": "111100111101111", "7": "111001001010010", "8": "111101111101111", "9": "111101111001111",
  "-": "000000111000000", " ": "000000000000000",
};

// On a foreshortened deck the corner of a rounded bowl touches its stem only diagonally.
const deckBowls: Record<string, string> = {
  B: "111101111101111", D: "111101101101111", P: "111101111100100", R: "111101111101101"
};

// W needs two extra columns.
const W5 = "1000110001101011010101010";

export const GLYPH_W = 3;
export const GLYPH_H = 5;
export const GLYPH_PITCH = 4;

const isW = (c: string) => c === "W" || c === "w";

/** Width in texels of `text` (glyphs + 1 texel gaps). */
export const textWidth = (text: string, _deck = false) => {
  let w = text.length * GLYPH_PITCH - 1;
  for (const c of text) if (isW(c)) w += 2;
  return Math.max(0, w);
};

/** Calls `put(x, y)` for every lit texel of `text`: x = 0.. from the reading start, y = 0 at the BASELINE going up (0..4). */
export function eachTextTexel(text: string, put: (x: number, y: number) => void, deck = false) {
  let x = 0;
  for (let k = 0; k < text.length; k++) {
    const wide = isW(text[k]), n = wide ? 5 : GLYPH_W;
    const letter = text[k].toUpperCase();
    const g = wide ? W5 : (deck ? deckBowls[letter] : undefined) ?? G[letter] ?? G[" "];
    for (let row = 0; row < GLYPH_H; row++) for (let col = 0; col < n; col++) {
      if (g[row * n + col] === "1") put(x + col, GLYPH_H - 1 - row);
    }
    x += n + 1;
  }
}
