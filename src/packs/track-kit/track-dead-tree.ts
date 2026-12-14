import { Shape, defineAsset, random, SEED, val, type Vec3 } from "./_shared/modeling";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-dead-tree", title: "Cinder Snag", summary: "A lightning-split, charred trunk with bare, crooked forks.",
  tags: ["volcano", "tree"], parameters: { seed: SEED },
  build(a, v) {
    const s = new Shape(), r = random(val(v, "seed")), bark = "#54413f";
    s.tube([0, -1.4, 0], [0.1, 3.4, 0], 0.74, 0.43, 6, bark);
    s.tube([0.1, 3.4, 0], [-0.8, 6.9, 0.4], 0.44, 0.24, 5, bark);
    s.tube([-0.8, 6.9, 0.4], [-0.4, 9.5, 0.6], 0.25, 0.06, 4, "#74605b");
    for (let i = 0; i < 5; i++) {
      const az = i * 2.4 + r() * 0.6, y = 2.5 + i;
      const x = Math.cos(az), z = Math.sin(az), elbow: Vec3 = [2.1 * x, y + 0.6, z * 2.1];
      s.tube([-0.1 * i, y, 0], elbow, 0.25, 0.17, 4, bark);
      s.tube(elbow, [2.9 * x, y + 2.7, 2.6 * z], 0.18, 0.05, 4, "#655151");
      s.tube(elbow, [3.2 * x - z * 0.9, y + 1.2, 3.2 * z + x], 0.13, 0.03, 4, bark);
    }
    finish(a, s);
  },
});
