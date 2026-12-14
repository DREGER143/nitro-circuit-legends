import { Shape, defineAsset } from "./_shared/modeling";
import { extrusion, finish, steel } from "./_shared/track";
import { rim } from "./_shared/wheel";

export const { info, create } = defineAsset({
  id: "track-mine-head",
  title: "Track Mine Head",
  summary: "Raked timber headframe with a winding sheave, cable house and two loaded ore tubs.",
  tags: ["racing", "canyon", "landmark"],
  parameters: {},
  build(a) {
    const s = new Shape(),
      timber = "#754c37",
      sun = "#b88758";
    for (const face of [-1, 1]) {
      const z = face * 2.5;
      s.beam([-5, -1, z * 1.5], [-2.1, 22, z], 0.85, timber);
      s.beam([7, -1, z * 1.6], [2.1, 22, z], 0.96, sun);
      for (let j = 0; j < 3; j++) {
        const u = j / 3,
          v = (j + 1) / 3,
          left = -5 + 2.9 * u,
          right = 7 - 4.9 * u;
        s.beam([left, 22 * u, z * (1.5 - 0.5 * u)], [7 - 4.9 * v, 22 * v, z * (1.6 - 0.6 * v)], 0.48, sun);
        s.beam([right, 22 * u, z * (1.6 - 0.6 * u)], [-5 + 2.9 * v, 22 * v, z * (1.5 - 0.5 * v)], 0.49, timber);
      }
    }
    s.box(0, 19.2, 0, 7.1, 0.69, 6.2, timber);
    s.tube([0, 22.6, -2.9], [0, 22.6, 2.9], 0.57, 0.57, 10, steel);
    for (const z of [-0.54, 0.54]) {
      rim(s, 22.6, z, 4.0, 0.49, 0.35, "#823d2c", 18);
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4;
        s.beam([0, 22.6, z], [3.65 * Math.cos(a), 22.6 + 3.65 * Math.sin(a), z], 0.23, steel);
      }
    }
    s.beam([3.47, 24.6, 0], [13, 6.3, 0], 0.15, steel);
    s.beam([-3.84, 22.8, 0], [-3.84, 0, 0], 0.15, steel);
    s.box(13, 2.1, 0, 7.5, 5.1, 6.6, "#b58056");
    extrusion(
      s,
      13,
      8.3,
      [
        [-3.8, 4.52],
        [0, 6.38],
        [3.8, 4.52],
      ],
      "#687373",
    );
    s.box(13, 1.55, 3.32, 2.8, 3.1, 0.11, "#483e38");
    for (const z of [5.5, 6.9]) s.box(-3, 0.12, z, 18, 0.22, 0.14, steel);
    for (const x of [-8.2, -2.4]) {
      for (const dx of [-1.18, 1.18])
        for (const z of [5.46, 6.94]) s.tube([x + dx, 0.64, z - 0.16], [x + dx, 0.64, z + 0.16], 0.43, 0.43, 8, steel);
      s.taper(x, 6.2, 2.9, 1.65, 0.82, x, 6.2, 4, 2.25, 2.48, "#a0553b");
      s.box(x, 2.45, 6.2, 4.12, 0.25, 2.36, "#555553");
      for (const dx of [-0.91, 0.42]) s.tube([x + dx, 2.52, 6.2], [x + dx + 0.14, 3.2, 6.2], 0.97, 0.38, 6, "#525452");
    }
    finish(a, s);
  },
});
