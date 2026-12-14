import { Shape, SEED, defineAsset, random, val } from "./_shared/modeling";
import { lathe } from "./_shared/forms";
import { beam, cream, finish, ink, silver, steel } from "./_shared/track";
export const { info, create } = defineAsset({
  id: "track-camera-tower",
  title: "Track Camera Tower",
  summary: "Braced broadcast scaffold with an access ladder, tripod camera and headset operator.",
  tags: ["racing", "camera", "circuit"],
  parameters: { seed: SEED },
  build(a, v) {
    const s = new Shape();
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        s.box(x * 1.12, 0.11, z * 0.96, 0.46, 0.22, 0.46, "#bab5a8", true);
        s.tube([x * 1.12, 0.21, z * 0.96], [x * 0.98, 4.4, z * 0.84], 0.087, 0.071, 4, silver, false);
        s.box(x * 0.98, 4.89, z * 0.86, 0.065, 0.9, 0.065, silver);
      }
    for (const k of [0, 1]) {
      const y = k * 2.03 + 0.23,
        lo = 1.12 - k * 0.067,
        hi = lo - 0.067;
      for (const side of [-1, 1]) {
        s.tube([-lo, y, side * lo * 0.857], [hi, y + 2.03, side * hi * 0.857], 0.053, 0.053, 4, steel, false);
        s.tube([lo, y, side * lo * 0.857], [-hi, y + 2.03, side * hi * 0.857], 0.047, 0.047, 4, silver, false);
        s.tube([side * lo, y, -lo * 0.857], [side * hi, y + 2.03, hi * 0.857], 0.065, 0.065, 4, steel, false);
      }
    }
    s.box(0, 2.3, 0, 2.18, 0.12, 1.9, steel);
    s.box(0, 4.33, 0, 2.36, 0.23, 2.1, steel);
    s.box(0, 4.48, 0, 2.39, 0.08, 2.13, "#b09b80");
    for (const z of [-0.86, 0.86]) s.box(0, 5.36, z, 2.04, 0.075, 0.075, silver);
    for (const x of [-0.98, 0.98]) s.box(x, 5.36, 0, 0.075, 0.075, 1.79, silver);
    for (const x of [-0.48, -0.12]) s.tube([x, 0.16, -1.22], [x, 4.9, -0.99], 0.035, 0.035, 4, steel, false);
    for (let j = 0; j < 12; j++)
      s.tube(
        [-0.48, 0.26 + j * 0.35, -1.215 + j * 0.017],
        [-0.12, 0.26 + j * 0.35, -1.215 + j * 0.017],
        0.035,
        0.035,
        4,
        silver,
        false,
      );
    for (let i = 0; i < 3; i++) {
      const t = i * 2.094;
      beam(s, [0.32 + Math.cos(t) * 0.48, 4.52, 0.12 + Math.sin(t) * 0.48], [0.32, 5.48, 0.12], 0.046, ink);
    }
    s.box(0.32, 5.67, 0.15, 0.42, 0.39, 0.62, steel);
    s.tube([0.32, 5.68, 0.41], [0.32, 5.68, 0.76], 0.115, 0.2, 8, ink);
    s.tube([0.32, 5.68, 0.762], [0.32, 5.68, 0.78], 0.145, 0.145, 8, "#518aa2");
    s.box(0.32, 5.9, 0.49, 0.43, 0.055, 0.41, ink);
    s.box(0.32, 5.9, 0.04, 0.15, 0.1, 0.3, steel);
    for (const x of [-0.44, -0.19]) s.box(x, 4.77, -0.28, 0.17, 0.49, 0.19, ink);
    const shirt = random(val(v, "seed"))() > 0.5 ? "#c48146" : "#4d7f82";
    s.taper(-0.32, -0.3, 0.39, 0.23, 5.01, -0.29, -0.27, 0.51, 0.32, 5.54, shirt);
    lathe(
      s,
      -0.27,
      -0.27,
      [
        [5.54, 0.125],
        [5.58, 0.15],
        [5.79, 0.152],
        [5.84, 0.115],
      ],
      6,
      "#be8865",
      true,
      false,
    );
    s.box(-0.27, 5.84, -0.23, 0.31, 0.075, 0.36, "#374a55");
    s.box(-0.41, 5.72, -0.27, 0.068, 0.145, 0.14, ink);
    beam(s, [-0.51, 5.4, -0.24], [-0.52, 5.17, -0.17], 0.084, shirt);
    beam(s, [-0.07, 5.43, -0.24], [0.09, 5.45, 0.11], 0.08, shirt);
    finish(a, s);
  },
});
