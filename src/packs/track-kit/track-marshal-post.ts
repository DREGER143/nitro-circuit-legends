import { Shape, SEED, defineAsset, random, val } from "./_shared/modeling";
import { lathe } from "./_shared/forms";
import { beam, cream, extrusion, finish, ink, pennant, silver, steel } from "./_shared/track";
export const { info, create } = defineAsset({
  id: "track-marshal-post",
  title: "Track Marshal Post",
  summary: "Open-front marshal shelter with a signal flag and a fire bottle in its cradle.",
  tags: ["racing", "official", "circuit"],
  parameters: { seed: SEED },
  build(a, v) {
    const s = new Shape(),
      orange = "#eb6729",
      rand = random(val(v, "seed"));
    s.bevelBox(-0.28, 0.13, 0, 2.76, 0.26, 2.15, 0.06, "#bbb7a9", true);
    s.box(-0.28, 1.27, -0.84, 2.4, 2.1, 0.14, cream);
    s.box(-0.28, 1.7, -0.75, 1.68, 0.76, 0.06, "#387282");
    for (const x of [-1.43, 0.87]) {
      s.box(x, 0.75, 0, 0.13, 1.05, 1.78, orange);
      for (const z of [-0.86, 0.86]) s.box(x, (2.62 + z * 0.15) / 2, z, 0.13, 2.62 + z * 0.15, 0.13, steel);
      s.box(x, 1.27, 0, 0.2, 0.08, 1.86, cream);
    }
    s.box(-0.5, 0.69, 0.84, 1.84, 0.86, 0.16, cream);
    s.box(-0.5, 0.52, 0.93, 1.82, 0.23, 0.045, orange);
    s.box(-0.5, 1.17, 0.83, 1.98, 0.14, 0.36, steel);
    extrusion(
      s,
      -0.28,
      2.92,
      [
        [-1.08, 2.43],
        [-1.08, 2.63],
        [1.16, 2.97],
        [1.16, 2.77],
      ],
      orange,
    );
    s.box(-0.28, 2.8, 1.165, 2.91, 0.095, 0.055, cream);
    s.box(-0.35, 0.94, -0.35, 1.72, 0.13, 0.57, "#a88666");
    for (const x of [-1.04, 0.34]) s.box(x, 0.57, -0.35, 0.11, 0.76, 0.36, steel);
    beam(s, [0.84, 1.15, 0.85], [1.08, 2.34, 0.94], 0.035, silver);
    pennant(s, 1.05, 2.22, 0.94, 0.89, 0.62, rand() > 0.5 ? "#f6bc38" : "#54aa7d", rand() * 3);
    s.box(1.28, 0.07, -0.1, 0.58, 0.14, 0.6, steel);
    s.box(1.28, 0.68, -0.31, 0.4, 1.12, 0.09, orange);
    lathe(
      s,
      1.28,
      -0.04,
      [
        [0.15, 0.13],
        [0.22, 0.18],
        [0.75, 0.18],
        [0.87, 0.1],
        [0.91, 0.065],
      ],
      8,
      "#d53429",
      true,
      false,
    );
    lathe(
      s,
      1.28,
      -0.04,
      [
        [0.47, 0.182],
        [0.55, 0.182],
      ],
      8,
      cream,
      false,
      false,
    );
    s.box(1.28, 0.97, -0.04, 0.26, 0.1, 0.1, ink);
    beam(s, [1.4, 0.93, -0.04], [1.5, 0.48, -0.06], 0.035, ink);
    finish(a, s);
  },
});
