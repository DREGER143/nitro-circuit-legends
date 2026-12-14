import { Shape, defineAsset, num, val } from "./_shared/modeling";
import { beam, finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-boardwalk",
  title: "Track Boardwalk",
  summary: "Timber pier extending along +Z from its landward sill, with capped piles and rails.",
  tags: ["racing", "coast", "pier"],
  parameters: { length: num("Length", 30, 10, 40, 1, "size", "m") },
  build(a, v) {
    const s = new Shape(),
      length = val(v, "length"),
      n = Math.ceil(length / 8);
    s.box(0, 0.79, length / 2, 3.8, 0.32, length, "#a07d58");
    for (let j = 0; j < Math.ceil(length / 0.7); j++) {
      const z = ((j + 0.5) * length) / Math.ceil(length / 0.7);
      s.quad(
        [-1.9, 0.96, z - 0.13],
        [1.9, 0.96, z - 0.13],
        [1.9, 0.96, z + 0.13],
        [-1.9, 0.96, z + 0.13],
        [0, 0, z],
        j % 3 ? "#cca373" : "#dab686",
      );
    }
    for (const x of [-1.91, 1.91]) {
      for (const y of [1.52, 1.98]) s.box(x, y, length / 2, 0.1, 0.1, length, "#eee1bd");
      for (let i = 0; i <= n; i++) {
        const z = (i * length) / n;
        s.box(x, -0.9, z, 0.29, 5.9, 0.29, "#846949");
        s.box(x, 2.11, z, 0.33, 0.2, 0.33, "#f5ecd4", true);
        if (i < n) beam(s, [x, -1.8, z], [x, 0.62, z + length / n], 0.1, "#987954");
      }
    }
    for (let j = 0; j < 4; j++) s.box(0, 0.13 + j * 0.21, -1.4 + j * 0.39, 3.1, 0.26, 0.46, "#c29a70");
    for (const x of [-1.47, 1.47]) {
      s.box(x, 1.08, length - 2.2, 0.24, 0.25, 0.24, "#48535a");
      s.box(x, 1.24, length - 2.2, 0.22, 0.12, 0.69, "#56626a");
    }
    finish(a, s);
  },
});
