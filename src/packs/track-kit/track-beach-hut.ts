import { Shape, col, defineAsset, sel, str } from "./_shared/modeling";
import { beam, cream, extrusion, finish, pennant } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-beach-hut",
  title: "Track Beach Hut",
  summary: "A raised timber cabana or lookout with shuttered windows, a verandah and steps.",
  tags: ["racing", "coast", "building"],
  parameters: { kind: sel("Building", "hut", ["hut", "lifeguard"]), color: col("Paint", "#2fa69d") },
  build(a, v) {
    const s = new Shape(),
      lookout = str(v, "kind") === "lifeguard",
      color = str(v, "color");
    const deck = lookout ? 3.35 : 0.72,
      wood = "#b58e60",
      w = lookout ? 4.2 : 5.4;
    for (const x of [-1, 1])
      for (const z of [-1.9, 2.15]) {
        s.box(x * w * 0.45, deck / 2 - 0.3, z, 0.28, deck + 0.8, 0.28, wood);
        if (lookout) beam(s, [x * w * 0.45, 0.45, z], [-x * w * 0.45, deck - 0.25, z], 0.085, cream);
      }
    s.box(0, deck, 0, w + 0.8, 0.3, 5.1, wood);
    s.box(0, deck + 1.38, -0.55, w, 2.5, 3.45, color);
    for (let i = 0; i < 5; i++) s.box(0, deck + 0.35 + i * 0.22, 1.19, w, 0.035, 0.05, cream);
    s.box(0, deck + 1.8, 1.21, w * 0.78, 1.15, 0.08, cream);
    for (const k of [-1, 0, 1]) s.box(k * w * 0.245, deck + 1.83, 1.27, w * 0.222, 0.9, 0.06, "#294f5b");
    // The driver approaches from inland and sees the landward shutters first.
    s.box(0, deck + 1.57, -2.3, w * 0.69, 1.24, 0.12, cream);
    for (const x of [-0.17, 0.17]) {
      s.box(w * x, deck + 1.57, -2.38, w * 0.285, 1.02, 0.08, "#385d65");
      for (const y of [-0.32, 0, 0.32]) s.box(w * x, deck + 1.57 + y, -2.44, w * 0.29, 0.11, 0.09, "#8eb5a7");
    }
    for (const side of [-1, 1]) {
      s.box(side * w * 0.505, deck + 1.7, -0.55, 0.09, 1, 2.18, "#365d67");
      s.box(side * w * 0.5, deck + 1.2, -0.55, 0.16, 0.11, 2.3, cream);
      s.box(side * w * 0.48, deck + 1.35, 2.25, 0.12, 2.7, 0.12, cream);
    }
    extrusion(
      s,
      0,
      w + 1.1,
      [
        [-2.7, deck + 2.5],
        [-0.65, deck + 3.85],
        [2.75, deck + 2.65],
        [2.75, deck + 2.5],
      ],
      lookout ? "#df634c" : "#f6db8a",
    );
    for (let j = 0; j < (lookout ? 10 : 3); j++) {
      const steps = lookout ? 10 : 3;
      s.box(w * 0.25, deck * (1 - j / steps), 2.65 + j * 0.35, 1.2, 0.16, 0.43, wood);
    }
    if (lookout) {
      beam(s, [w * 0.25, 0, 6.1], [w * 0.25, deck, 2.55], 0.17, wood);
      s.box(-w * 0.16, deck + 0.85, 2.38, w * 0.58, 0.11, 0.11, cream);
      beam(s, [-1.8, deck, 1.9], [-1.8, deck + 5.2, 1.9], 0.07, cream);
      pennant(s, -1.8, deck + 5.15, 1.9, 1.7, 0.76, "#ffb72e");
    }
    finish(a, s);
  },
});
