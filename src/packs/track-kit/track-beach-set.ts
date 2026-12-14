import { Shape, col, defineAsset, sel, str, type Vec3 } from "./_shared/modeling";
import { cream, finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-beach-set",
  title: "Track Beach Set",
  summary: "Scalloped two-colour parasol, fringed beach towels and a lidded cooler.",
  tags: ["racing", "coast", "beach"],
  parameters: { kind: sel("Equipment", "parasol", ["parasol", "volley net", "board rack"]), color: col("Canvas", "#ff7352") },
  build(a, v) {
    const s = new Shape(),
      color = str(v, "color");
    if (str(v, "kind") === "volley net") {
      for (const x of [-4.7, 4.7]) {
        s.tube([x, -1, 0], [x, 3.15, 0], 0.13, 0.13, 6, color);
        s.beam([x, 2.9, 0], [x * 1.24, -0.35, 0.32], 0.052, cream);
      }
      for (let i = 0; i <= 16; i++) s.box(-4.5 + i * 9 / 16, 2.16, 0, 0.043, 1.18, 0.045, "#425e64");
      for (const y of [1.58, 1.96, 2.35, 2.75]) s.box(0, y, 0, 9.4, y === 2.75 ? 0.17 : 0.047, 0.065, y === 2.75 ? cream : "#425e64");
      s.blob(3.25, 0.38, 1.4, 0.36, 0.36, 0.36, "#f5ae43");
      finish(a, s);
      return;
    }
    if (str(v, "kind") === "board rack") {
      for (const x of [-2.5, 2.5]) s.box(x, 0.79, 0, 0.21, 2.25, 0.68, "#846442");
      s.box(0, 1.32, 0, 5.5, 0.23, 0.28, "#ab8053");
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 1.16, h = 3.35 + i % 3 * 0.32;
        s.slab([[-0.32, 0.02], [0.33, 0.02], [0.59, h*0.48], [0.46, h*0.78], [0, h], [-0.44, h*0.82], [-0.57, h*0.51]],
          0.14, 0.35, [color, "#f4c454", "#3fa6aa", "#e66e54"][i], x);
        s.panel(x, h*0.61, 0.36, "+z", 0.98, 0.19, cream);
        s.panel(x, h*0.70, 0.36, "+z", 0.89, 0.105, cream);
      }
      finish(a, s);
      return;
    }
    s.tube([0, -0.15, 0], [0, 3.32, 0], 0.06, 0.06, 6, "#9d794c");
    const edge = (i: number, r: number, h: number): Vec3 => [
      r * Math.cos((i * Math.PI) / 6),
      h,
      r * Math.sin((i * Math.PI) / 6),
    ];
    for (let i = 0; i < 12; i++) {
      const tint = i % 2 ? cream : color,
        left = edge(i, 2.25, 2.4),
        right = edge(i + 1, 2.25, 2.4);
      for (const side of [-1, 1]) {
        const inside: Vec3 = [0, side * 8, 0];
        s.tri([0, 3.35, 0], edge(i, 1.42, 3.06), edge(i + 1, 1.42, 3.06), inside, tint);
        s.quad(edge(i, 1.42, 3.06), left, right, edge(i + 1, 1.42, 3.06), inside, tint);
      }
      s.tri(left, right, edge(i + 0.5, 2.18, 2.11), [0, 2.4, 0], tint);
    }
    for (const [x, z, tint] of [
      [1.4, 0.3, color],
      [-0.63, 1.9, "#4ab6af"],
    ] as const) {
      s.box(x, 0.032, z, 0.95, 0.064, 2.05, tint);
      for (const end of [-0.77, 0.77]) s.box(x, 0.069, z + end, 0.94, 0.012, 0.14, cream);
    }
    s.box(-1.2, 0.25, -0.65, 0.83, 0.48, 0.56, "#3789a1");
    s.box(-1.2, 0.52, -0.65, 0.88, 0.12, 0.61, cream);
    finish(a, s);
  },
});
