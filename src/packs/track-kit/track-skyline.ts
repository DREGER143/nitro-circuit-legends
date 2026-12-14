import { Shape, SEED, defineAsset, flag, on, random, val } from "./_shared/modeling";
import { facade, finishFacade } from "./_shared/highrise";

export const { info, create } = defineAsset({
  id: "track-skyline",
  title: "Track Skyline",
  summary: "A distant city district with staggered rooflines, scattered office lights and rooftop beacons.",
  tags: ["racing", "neon", "skyline"],
  parameters: { bakedNight: flag("Baked night lighting", false), seed: SEED },
  build(a, v) {
    const s = new Shape(),
      g = new Shape(),
      r = random(val(v, "seed"));
    for (let j = 0; j < 7; j++) {
      const x = (j - 3) * 20,
        z = (r() - 0.5) * 23,
        h = 20 + r() * 48,
        w = 13 + r() * 10,
        d = 12 + r() * 6;
      facade(
        s,
        g,
        x,
        z,
        -1,
        h + 1,
        w,
        d,
        Math.ceil(h / 9),
        j % 2 ? "#27364f" : "#344158",
        ["#567198", "#4b6287", "#968977", "#71819a"],
        r,
      );
      if (j % 3 === 0) {
        s.box(x, h + 2, z, w * 0.5, 4, d * 0.55, "#36415d");
        g.box(x, h + 4.1, z, w * 0.52, 0.55, d * 0.57, "#8c88b6");
      }
    }
    finishFacade(a, s, g, on(v, "bakedNight"));
  },
});
