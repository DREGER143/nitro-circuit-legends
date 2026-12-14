// Original cut-corner racing numerals in a common five-by-seven cap box.
import { ShapeUtils, Vector2 } from "three";
import { type Part, type V, trim } from "./modeling";
const glyphs = [
  ["0,1.3 1.9,0 3.55,0 3.55,5.75 4.8,5.75 4.8,7 .25,7 .25,5.75 1.9,5.75 1.9,1.8 .55,2.65"],
  [
    ".1,1 .95,0 4.08,0 5,.88 5,3.02 1.67,5.55 1.67,5.72 5,5.72 5,7 0,7 0,5.1 3.42,2.55 3.42,1.35 1.7,1.35 1.7,2.12 .1,2.12",
  ],
  [
    "0,0 4.08,0 5,.91 5,2.82 4.23,3.43 5,4.05 5,6.06 4.05,7 0,7 0,5.64 3.35,5.64 3.35,4.13 1.2,4.13 1.2,2.79 3.35,2.79 3.35,1.36 0,1.36",
  ],
  [
    "2.65,0 4.4,0 4.4,4.13 5.05,4.13 5.05,5.46 4.4,5.46 4.4,7 2.88,7 2.88,5.46 0,5.46 0,4.15",
    "1.34,4.13 2.88,4.13 2.88,1.76",
  ],
  ["0,0 4.9,0 4.9,1.37 1.58,1.37 1.58,2.68 4.06,2.68 5,3.63 5,6.06 4.06,7 0,7 0,5.65 3.39,5.65 3.39,4.04 0,4.04"],
  [
    "1,0 4.75,0 4.75,1.34 1.65,1.34 1.65,2.74 4.05,2.74 5,3.68 5,6.05 4.07,7 .94,7 0,6.04 0,1",
    "1.65,4.03 1.65,5.66 3.36,5.66 3.36,4.03",
  ],
  ["0,0 5,0 5,1.32 2.47,7 .70,7 3.29,1.42 0,1.42"],
  [
    ".93,0 4.07,0 5,.95 5,2.78 4.28,3.44 5,4.08 5,6.04 4.04,7 .96,7 0,6.04 0,4.08 .73,3.44 0,2.78 0,.95",
    "1.62,1.31 1.62,2.79 3.38,2.79 3.38,1.31",
    "1.62,4.09 1.62,5.68 3.38,5.68 3.38,4.09",
  ],
];
const digits = glyphs.map((glyph) => {
  const rings = glyph.map((path) =>
    path.split(" ").map((pair) => {
      const [x, y] = pair.split(",").map(Number);
      return new Vector2(x - 2.5 + (3.5 - y) * 0.085, 3.5 - y);
    }),
  );
  const points = rings.flat();
  const faces = ShapeUtils.triangulateShape(rings[0], rings.slice(1)).filter(
    ([a, b, c]) => Math.abs(points[b].clone().sub(points[a]).cross(points[c].clone().sub(points[a]))) > 1e-7,
  );
  return { points, faces };
});
export function digit(p: Part, n: number, [x, y, z]: V, height: number, color = trim) {
  const { points, faces } = digits[n - 1],
    scale = height / 7;
  for (const face of faces)
    p.face(
      face.map((i) => [x + points[i].x * scale, y + points[i].y * scale, z]),
      color,
    );
}
