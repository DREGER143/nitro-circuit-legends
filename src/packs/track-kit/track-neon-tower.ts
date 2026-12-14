import { Shape, SEED, col, defineAsset, flag, on, num, random, str, val } from "./_shared/modeling";
import { facade, finishFacade } from "./_shared/highrise";

export const { info, create } = defineAsset({
  id: "track-neon-tower",
  title: "Track Neon Tower",
  summary: "Setback office tower with broken ribbons of office windows, a luminous crown and a rooftop spine.",
  tags: ["racing", "neon", "building"],
  parameters: { bakedNight: flag("Baked night lighting", false), height: num("Height", 58, 20, 90, 1, "height", "m"), color: col("Crown", "#50dbed"), seed: SEED },
  build(a, v) {
    const s = new Shape(),
      g = new Shape(),
      r = random(val(v, "seed")),
      form = val(v, "seed") % 3,
      h = val(v, "height") / (form === 0 ? 1.16 : form === 1 ? 1.03 : 1),
      color = str(v, "color");
    const w = 8 + h * (0.12 + r() * 0.16),
      d = w * (0.64 + r() * 0.35),
      top = 0.66 + 0.12 * r();
    const lamps = ["#7c9da9", "#89b9c8", "#526a92", "#475c7d", "#cca984"];
    facade(s, g, 0, 0, -0.6, h * top + 0.6, w, d, Math.ceil((h * top) / 4.4), "#30445b", lamps, r);
    const x = (r() - 0.5) * w * 0.25;
    facade(
      s,
      g,
      x,
      0,
      h * top,
      h * (0.94 - top),
      w * 0.74,
      d * 0.86,
      Math.ceil((h * (0.94 - top)) / 4.3),
      "#43556d",
      lamps,
      r,
    );
    g.box(x, h * 0.938, 0, w * 0.76, 0.52, d * 0.88, color);
    s.box(x, h * 0.957, 0, w * 0.62, h * 0.043, d * 0.72, "#36435b");
    g.box(x, h * 0.979, 0, w * 0.63, 0.2, d * 0.73, color);
    const spine = x - w * 0.21;
    s.box(spine, h * 0.88, d * 0.43, 0.92, h * 0.24, 0.7, "#405166");
    g.box(spine, h * 0.88, d * 0.43 + 0.36, 0.31, h * 0.24, 0.13, color);
    if (form === 0) {
      s.tube([x, h * 0.98, 0], [x, h * 1.115, 0], w * 0.33, 0.27, 4, "#565979");
      g.tube([x, h * 1.08, 0], [x, h * 1.16, 0], 0.16, 0.12, 5, color);
      for (const side of [-1, 1]) g.box(x + side * w * 0.35, h * 0.82, d * 0.435, 0.48, h * 0.22, 0.11, color);
    } else if (form === 1) {
      for (const side of [-1, 1]) {
        const xx = x + side * w * 0.19;
        s.box(xx, h * 0.994, 0, w * 0.19, h * 0.065, d * 0.55, "#414a62");
        g.box(xx, h * 1.027, 0, w * 0.2, 0.44, d * 0.56, color);
      }
    }
    finishFacade(a, s, g, on(v, "bakedNight"));
  },
});
