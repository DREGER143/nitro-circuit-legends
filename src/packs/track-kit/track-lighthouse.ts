import { Shape, defineAsset, flag, on } from "./_shared/modeling";
import { clump } from "./_shared/forms";
import { cream, finish, steel } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-lighthouse",
  title: "Track Lighthouse",
  summary: "Coral-striped tapering light station with a glazed lantern, gallery rail and copper cap.",
  tags: ["racing", "coast", "landmark"],
  parameters: { headland: flag("Rocky headland", false) },
  build(a, v) {
    const s = new Shape(),
      light = new Shape(),
      coral = "#e55945";
    const levels = [
      [-1.4, 4],
      [1.2, 4],
      [2, 3.3],
      [7.4, 2.9],
      [11.3, 2.62],
      [16.4, 2.22],
      [20.4, 1.98],
      [22.4, 1.9],
      [23.1, 2.85],
      [23.5, 2.85],
    ];
    for (let j = 1; j < levels.length; j++) {
      const [y, r] = levels[j - 1],
        [h, w] = levels[j];
      s.tube(
        [0, y, 0],
        [0, h, 0],
        r,
        w,
        16,
        ["#8e9686", cream, cream, coral, cream, coral, cream, cream, steel][j - 1],
        j === levels.length - 1,
      );
    }
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6,
        next = ((i + 1) * Math.PI) / 6;
      const x = Math.cos(angle),
        z = Math.sin(angle);
      s.tube([x * 2.65, 23.45, z * 2.65], [x * 2.65, 24.7, z * 2.65], 0.06, 0.06, 4, steel, false);
      s.tube(
        [x * 2.65, 24.65, z * 2.65],
        [Math.cos(next) * 2.65, 24.65, Math.sin(next) * 2.65],
        0.07,
        0.07,
        4,
        steel,
        false,
      );
      if (i % 2 === 0)
        s.tube([x * 1.63, 23.4, z * 1.63], [x * 1.63, 26.25, z * 1.63], 0.105, 0.105, 4, steel, false);
    }
    light.tube([0, 23.65, 0], [0, 26.15, 0], 1.52, 1.52, 12, "#fff0b0");
    s.tube([0, 26.2, 0], [0, 27.9, 0], 2.3, 0.22, 16, coral);
    s.tube([0, 27.8, 0], [0, 28.8, 0], 0.15, 0.04, 6, steel);
    for (const [y, z] of [
      [4, 3.22],
      [13.8, 2.48],
      [18.2, 2.14],
    ]) {
      s.box(0, y, z, 0.84, 1.5, 0.15, cream);
      s.box(0, y, z + 0.1, 0.63, 1.18, 0.12, "#355465");
    }
    if (on(v, "headland")) {
      s.transformFrom(0, 0, 4.6, 0);
      light.transformFrom(0, 0, 4.6, 0);
      clump(s, 0, 0.55, 0, 11.6, 4.7, 9.4, "#596d6b", "#9fa998", "#acb77e", 10, 0.34, null, 1);
      for (const [x, z, w] of [
        [-8, 2.4, 5.8],
        [6.2, 3.1, 6.9],
        [4.5, -6.1, 5.3],
        [-3.9, -7.4, 4.1],
      ]) {
        clump(s, x, 0, z, w, w * 0.52, w * 0.8, "#566d72", "#99a399", "#c3bda4", 7, x, null, 1);
      }
    }
    finish(a, s);
    a.unlit(a.root, light);
  },
});
