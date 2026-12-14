import { Shape, col, defineAsset, num, str, val, type Vec3 } from "./_shared/modeling";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-neon-arch",
  title: "Track Neon Arch",
  summary: "Twin swept portal ribs, suspended crown and chasing luminous inlays around a clear drive-through span.",
  tags: ["racing", "neon", "landmark"],
  parameters: {
    span: num("Clear span", 25, 14, 44, 0.1, "size", "m"),
    color: col("Outer strip", "#46e5ed"),
    accent: col("Inner strip", "#ff629d"),
  },
  build(a, v) {
    const s = new Shape(),
      g = new Shape(),
      w = val(v, "span") / 2,
      h = 8.4 + w * 0.14;
    const color = str(v, "color"),
      accent = str(v, "accent");
    for (const side of [-1, 1]) {
      s.bevelBox(side * (w + 1.2), 0.6, 0, 2.3, 1.9, 5.5, 0.22, "#43536b");
      for (const rib of [-1, 1]) {
        const path: Vec3[] = [
          [side * (w + 1.2), 0, rib * 1.95],
          [side * (w + 1.2), h * 0.58, rib * 1.95],
          [side * (w * 0.81), h, rib * 1.65],
          [side * (w * 0.54), h + 1.25, rib * 1.4],
          [0, h + 1.25, rib * 1.4],
        ];
        for (let i = 1; i < path.length; i++) {
          const p = path[i - 1],
            q = path[i];
          s.tube(p, q, 0.89, 0.89, 6, "#42526d");
          for (const [offset, tint, width] of [
            [0.79, color, 0.22],
            [-0.78, accent, 0.13],
          ] as const) {
            g.tube(
              [p[0], p[1], p[2] + rib * offset],
              [q[0], q[1], q[2] + rib * offset],
              width,
              width,
              5,
              tint,
              false,
            );
          }
        }
        for (const p of path.slice(1, -1)) s.box(p[0], p[1], 0, 0.63, 0.55, Math.abs(p[2]) * 2, "#475774");
      }
    }
    s.bevelBox(0, h + 1.5, 0, w * 0.92, 1.67, 3.5, 0.32, "#31405b");
    // A raised signal fin defines the gate even when buildings fill the opening.
    const cap = h + 2.3;
    for (const side of [-1, 1]) {
      s.tube([side * w * 0.48, h + 1.38, 0], [0, cap + 1.24, 0], 0.42, 0.42, 4, "#455673");
      g.tube([side * w * 0.48, h + 1.69, 0], [0, cap + 1.56, 0], 0.18, 0.18, 4, accent);
    }
    for (const side of [-1, 1])
      for (let i = -2; i <= 2; i++) {
        const x = i * 0.96,
          y = h + 1.55 - Math.abs(i) * 0.1;
        g.tube(
          [x - 0.26, y - 0.37, side * 2.32],
          [x + 0.26, y + 0.37, side * 2.32],
          0.16,
          0.16,
          4,
          i === 0 ? "#dcfffc" : accent,
          false,
        );
      }
    finish(a, s);
    a.unlit(a.root, g);
  },
});
