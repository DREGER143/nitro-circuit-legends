import { Shape, defineAsset, random, type Vec3 } from "./_shared/modeling";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-tumbleweed",
  title: "Track Tumbleweed",
  summary: "A hollow ball of forked desert stems, with a round rolling silhouette.",
  tags: ["racing", "canyon", "plant"],
  parameters: {},
  build(a) {
    const stems = new Shape(), rand = random(47);
    for (let j = 0; j < 21; j++) {
      const az = j * 2.4, el = Math.asin(2 * (j + 0.5) / 21 - 1);
      const point = (theta: number, phi: number, r: number): Vec3 =>
        [r * Math.cos(theta) * Math.cos(phi), r * Math.sin(phi), r * Math.sin(theta) * Math.cos(phi)];
      const fork = point(az, el, 0.61), color = ["#9c6234", "#c99350", "#784c32"][j % 3];
      stems.tube(point(az - 0.6, el, 0.18), fork, 0.048, 0.037, 3, color, false);
      for (const side of [-1, 1]) {
        const tip = point(az + side * 0.45, el + 0.35 * rand(), 0.94);
        stems.tube(fork, tip, 0.039, 0.026, 3, color, false);
        stems.tube(tip, point(az + side * 0.87, el - 0.25, 1), 0.027, 0.012, 3, color, false);
      }
    }
    finish(a, stems, a.part("brush"));
  },
});
