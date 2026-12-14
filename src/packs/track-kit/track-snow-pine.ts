import { Shape, defineAsset, random, SEED, val, type Vec3 } from "./_shared/modeling";
import { triFlat } from "./_shared/forms";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-snow-pine", title: "Snow-Laden Fir",
  summary: "Shelves of drooping evergreen boughs with scalloped mantles of snow.", tags: ["alpine", "forest"],
  parameters: { seed: SEED },
  build(a, v) {
    const s = new Shape(), r = random(val(v, "seed"));
    const spindly = val(v, "seed") % 2 === 1;
    const tall = (spindly ? 1.1 : 0.85) + r() * 0.22, wide = (spindly ? 0.76 : 0.99) + r() * 0.16;
    const wind = r() * Math.PI * 2;
    s.tube([0, -1, 0], [0, 5, 0], 0.46, 0.22, 5, "#64554d", false);
    for (let layer = 0; layer < 4; layer++) {
      const spread = (3.5 - 0.62 * layer) * wide, h = (2.1 + layer * 1.83) * tall;
      const turn = r() * 2, inside: Vec3 = [0, h + 0.4, 0];
      const skirt: Vec3[] = [], snow: Vec3[] = [];
      for (let i = 0; i < 12; i++) {
        const az = turn + i * Math.PI / 6, tip = i % 2 === 0, radius = spread * (tip ? 1 : 0.71);
        const x = radius * Math.cos(az), z = radius * Math.sin(az);
        const y = h + (tip ? -0.44 : 0.28) + r() * 0.47;
        skirt.push([x, y, z]);
        const cover = 0.65 + 0.13 * Math.cos(az - wind) + 0.19 * r();
        snow.push([cover * x, y + (1 - cover) * 2.7, cover * z]);
      }
      for (let i = 0; i < skirt.length; i++) {
        const j = (i + 1) % skirt.length;
        s.quad(skirt[i], skirt[j], snow[j], snow[i], inside, i % 2 ? "#23594f" : "#16443e");
        triFlat(s, snow[i], snow[j], [0.16, h + (3.2 - 0.2 * layer) * tall, 0], inside,
          i % 4 ? "#a9c7cb" : "#739d9d", i % 2 ? "#c9dfdf" : "#eef5ef", "#f9fcf3");
        s.tri(skirt[i], skirt[j], [0, h + 0.15, 0], [0, h + 1, 0], "#254e47");
      }
    }
    finish(a, s);
  },
});
