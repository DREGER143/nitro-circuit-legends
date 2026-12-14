import { Shape, SEED, defineAsset, random, val } from "./_shared/modeling";
import { clump } from "./_shared/forms";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-surf-rock",
  title: "Track Surf Rock",
  summary: "Weathered granite outcrop with pale upper facets and a dark tidal skirt.",
  tags: ["racing", "coast", "rock"],
  parameters: { seed: SEED },
  build(a, v) {
    const s = new Shape(),
      r = random(val(v, "seed"));
    for (const [x, z, size] of [
      [-1.5, 0.3, 1.8],
      [0.65, -0.3, 2.45],
      [2.8, 0.6, 0.88],
    ]) {
      clump(
        s,
        x,
        size * 0.18,
        z,
        size,
        size * (0.65 + r() * 0.32),
        size * 0.75,
        "#425c60",
        "#819590",
        "#b8b8a0",
        6,
        r(),
        r,
        0.78,
      );
    }
    finish(a, s);
  },
});
