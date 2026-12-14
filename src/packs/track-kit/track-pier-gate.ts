import { Shape, defineAsset, num, val } from "./_shared/modeling";
import { cream, finish, pennant } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-pier-gate",
  title: "Track Pier Gate",
  summary: "Timber harbour entrance with a string of signal flags and caged amber lanterns.",
  tags: ["racing", "coast", "landmark"],
  parameters: {
    span: num("Clear span", 26, 14, 44, 0.01, "size", "m"),
    clearance: num("Clear height", 9, 8, 19, 0.01, "size", "m"),
  },
  build(a, v) {
    const s = new Shape(),
      cloth = new Shape(),
      w = val(v, "span") / 2,
      h = val(v, "clearance"),
      wood = "#955e3f";
    for (const sign of [-1, 1]) {
      const x = sign * (w + 1.2);
      for (const z of [-1.15, 1.15]) {
        s.tube([x, -2, z], [x, h + 3.4, z], 0.74, 0.63, 8, wood);
        for (const y of [1.1, 2.1, h + 1.5]) s.tube([x, y, z], [x, y + 0.33, z], 0.79, 0.79, 8, "#4c5552", false);
        s.beam([x, h - 0.5, z], [x - sign * 3.9, h + 2.1, z], 0.47, wood);
      }
      s.box(x, h + 3.38, 0, 2.2, 0.47, 3.9, "#507c79");
      s.beam([x, h + 3.3, 0], [x, h + 7.6, 0], 0.17, cream);
      pennant(cloth, x, h + 7.5, 0, 3.6, 1.8, sign > 0 ? "#e05c40" : "#258f9a");
      const lx = x - sign * 3.2;
      s.beam([lx, h + 0.8, 0], [lx, h + 2.8, 0], 0.12, "#413f38");
      s.tube([lx, h + 0.1, 0], [lx, h + 1.25, 0], 0.47, 0.62, 6, "#ffd376");
      for (const y of [h + 0.06, h + 1.28]) s.tube([lx, y, 0], [lx, y + 0.3, 0], 0.73, 0.38, 6, "#374d50");
    }
    for (const z of [-1.15, 1.15]) s.box(0, h + 2.6, z, 2 * w + 5, 0.88, 0.75, wood);
    for (let j = 0; j <= 12; j++) {
      const u = j / 12,
        x = (2 * u - 1) * w;
      const y = h + 4.7 + 1.97 * (2 * u - 1) ** 2;
      if (j < 12) {
        const next = (j + 1) / 12;
        s.beam([x, y, 0], [(2 * next - 1) * w, h + 4.7 + 1.97 * (2 * next - 1) ** 2, 0], 0.1, cream);
        pennant(cloth, x, y, 0, w / 8, 1.5, ["#e65945", cream, "#28939c", "#eab547"][j % 4]);
      }
    }
    finish(a, s);
    finish(a, cloth, a.part("bunting"));
  },
});
