import { Shape, SEED, col, defineAsset, num, random, sel, str, val } from "./_shared/modeling";
import { roundel } from "./_shared/forms";
import { beam, cream, decal, finish, ink, red, silver, steel, type Point2 } from "./_shared/track";
export const { info, create } = defineAsset({
  id: "track-billboard",
  title: "Track Billboard",
  summary: "Double-sided enamel hoarding with a screen-printed racing graphic and braced steel feet.",
  tags: ["racing", "sign", "circuit"],
  parameters: {
    width: num("Width", 12, 6, 18, 0.5, "size", "m"),
    height: num("Panel height", 3.3, 2, 5, 0.1, "height", "m"),
    colorA: col("Field", "#126179"),
    colorB: col("Graphic", red),
    pattern: sel("Print", "chevrons", ["stripes", "chevrons", "roundel", "split"]),
    seed: SEED,
  },
  build(a, v) {
    const s = new Shape(),
      w = val(v, "width"),
      h = val(v, "height"),
      y = 1.65 + h / 2,
      A = str(v, "colorA"),
      B = str(v, "colorB"),
      kind = str(v, "pattern"),
      rand = random(val(v, "seed"));
    for (const x of [-w * 0.32, w * 0.32]) {
      s.bevelBox(x, 0.13, 0, 0.77, 0.26, 1.05, 0.05, "#a9a99e", true);
      s.box(x, 1.1, 0, 0.2, 1.75, 0.21, steel);
      beam(s, [x, 0.3, -0.34], [x, 1.78, 0], 0.08, silver);
    }
    s.box(0, y, 0, w, h, 0.26, ink);
    const face = new Shape();
    const shift = (rand() - 0.5) * 0.09;
    for (const sign of [-1, 1]) {
      const f = sign === 1 ? "+z" : "-z";
      face.panel(0, y, 0.135 * sign, f, w - 0.1, h - 0.1, A);
      const print = (p: Point2[], color: string, layer = 0) =>
        decal(
          face,
          p.map(([u, t]) => [u * w * sign, y + t * h]),
          sign * (0.143 + 0.004 * layer),
          sign,
          color,
        );
      if (kind === "roundel") {
        const r = Math.min(0.38 * h, 0.23 * w);
        roundel(face, w * (-0.13 + shift) * sign, y, 0.15 * sign, r, 22, cream, sign as 1 | -1);
        roundel(face, w * (-0.13 + shift) * sign, y, 0.159 * sign, r * 0.64, 22, B, sign as 1 | -1);
        for (let i = 0; i < 3; i++)
          print(
            [
              [0.15, -0.16 + i * 0.13],
              [0.4 - i * 0.03, -0.16 + i * 0.13],
              [0.42 - i * 0.03, -0.11 + i * 0.13],
              [0.15, -0.11 + i * 0.13],
            ],
            cream,
          );
      } else if (kind === "chevrons") {
        for (let i = 0; i < 3; i++) {
          const x = -0.43 + i * 0.26 + shift,
            c = i === 1 ? cream : B;
          print(
            [
              [x, 0.41],
              [x + 0.12, 0.41],
              [x + 0.27, 0],
              [x + 0.15, 0],
            ],
            c,
          );
          print(
            [
              [x + 0.15, 0],
              [x + 0.27, 0],
              [x + 0.12, -0.41],
              [x, -0.41],
            ],
            c,
          );
        }
      } else if (kind === "stripes") {
        for (let i = 0; i < 5; i++) {
          const x = -0.46 + i * 0.16 + shift;
          print(
            [
              [x, -0.43],
              [x + 0.07, -0.43],
              [x + 0.2, 0.43],
              [x + 0.13, 0.43],
            ],
            i === 1 ? cream : B,
          );
        }
      } else {
        print(
          [
            [-0.47, -0.43],
            [0.47, -0.43],
            [0.47, 0.43],
            [0.18 + shift, 0.43],
          ],
          B,
        );
        print(
          [
            [-0.45, -0.43],
            [-0.39, -0.43],
            [0.25 + shift, 0.43],
            [0.19 + shift, 0.43],
          ],
          cream,
          1,
        );
      }
    }
    finish(a, s);
    finish(a, face, a.part("screen"));
  },
});
