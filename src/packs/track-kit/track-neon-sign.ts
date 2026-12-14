import { Shape, col, defineAsset, sel, str } from "./_shared/modeling";
import { beam, decal, finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-neon-sign",
  title: "Track Neon Sign",
  summary: "Double-faced freestanding panel with layered luminous chevrons or an orbital glyph.",
  tags: ["racing", "neon", "sign"],
  parameters: { pattern: sel("Glyph", "orbit", ["orbit", "pulse", "left", "right"]), color: col("Phosphor", "#ff729e") },
  build(a, v) {
    const s = new Shape(),
      g = new Shape(),
      color = str(v, "color");
    const pattern = str(v, "pattern");
    const lift = pattern === "left" || pattern === "right" ? 3.2 : 0;
    for (const x of [-3.8, 3.8]) {
      s.box(x, 0.18, 0, 1.15, 0.42, 1.5, "#4a5a74");
      s.box(x, 2.05 + lift / 2, 0, 0.33, 4 + lift, 0.37, "#59738a");
    }
    const board = s.mark();
    s.bevelBox(0, 5.1, 0, 10.2, 4.3, 0.55, 0.21, "#30455b");
    for (const side of [-1, 1]) {
      const z = side * 0.29;
      decal(
        s,
        [
          [-4.85, 3.15],
          [4.85, 3.15],
          [4.85, 7.05],
          [-4.85, 7.05],
        ],
        z,
        side,
        "#19273d",
      );
      const paint = (points: [number, number][], tint: string) => decal(g, points, z + side * 0.02, side, tint);
      if (pattern === "left" || pattern === "right") {
        const direction = pattern === "right" ? 1 : -1;
        for (const offset of [-2.85, 0, 2.85]) {
          const arrow: [number, number][] = [[-1.12, -1.48], [-0.18, -1.48], [1.2, 0], [-0.18, 1.48], [-1.12, 1.48], [0.19, 0]];
          // Two convex strokes share the point. The printed rear face mirrors the sign.
          const pt = (i: number): [number, number] => [offset + direction * arrow[i][0], 5.1 + arrow[i][1]];
          paint([pt(0), pt(1), pt(2), pt(5)], color);
          paint([pt(5), pt(2), pt(3), pt(4)], color);
        }
      } else if (pattern === "orbit") {
        for (let j = 0; j < 16; j++) {
          if (j === 3 || j === 11) continue;
          const p = (i: number, radius: number): [number, number] => [
            Math.cos((i * Math.PI) / 8) * radius * 1.72,
            5.1 + Math.sin((i * Math.PI) / 8) * radius,
          ];
          paint([p(j, 1.53), p(j + 1, 1.53), p(j + 1, 1.13), p(j, 1.13)], color);
        }
        paint(
          [
            [-3.8, 4.1],
            [-3.5, 3.8],
            [3.8, 6.1],
            [3.5, 6.4],
          ],
          "#a0fff4",
        );
      } else {
        // Symmetric pulse glyph: under racing conditions it must never signal a false turn.
        for (const sign of [-1, 1]) {
          const strip = (points: [number, number][], tint: string) =>
            paint(
              points.map(([x, y]) => [sign * x, y] as [number, number]),
              tint,
            );
          strip(
            [
              [0.8, 5.1],
              [1.5, 5.1],
              [2.85, 6.48],
              [2.14, 6.48],
            ],
            color,
          );
          strip(
            [
              [0.8, 5.1],
              [1.5, 5.1],
              [2.85, 3.72],
              [2.14, 3.72],
            ],
            "#98fbea",
          );
          strip(
            [
              [3.1, 4.83],
              [4.02, 4.83],
              [4.02, 5.37],
              [3.1, 5.37],
            ],
            color,
          );
        }
        paint(
          [
            [-0.55, 5.1],
            [0, 5.67],
            [0.55, 5.1],
            [0, 4.53],
          ],
          "#effcee",
        );
      }
    }
    beam(g, [-4.85, 7.13, 0], [3.2, 7.13, 0], 0.085, color);
    if (lift) { s.transformFrom(board, 0, lift, 0); g.transformFrom(0, 0, lift, 0); }
    finish(a, s);
    a.unlit(a.part("screen"), g);
  },
});
