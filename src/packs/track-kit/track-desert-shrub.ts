import { Shape, SEED, col, defineAsset, num, random, sel, str, val, type Vec3 } from "./_shared/modeling";
import { clump, mix } from "./_shared/forms";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-desert-shrub",
  title: "Track Desert Shrub",
  summary: "Dusty sage shoots with folded silvery leaf clusters on wood stems.",
  tags: ["racing", "canyon", "scrub"],
  parameters: { kind: sel("Growth", "sage", ["sage", "yucca", "brush"]), foliage: col("Brush foliage", "#88916a"), size: num("Spread", 1.35, 0.35, 3, 0.05, "size", "m"), seed: SEED },
  build(a, v) {
    const s = new Shape(),
      size = val(v, "size"),
      rand = random(val(v, "seed")),
      spin = rand() * 6.28;
    if (str(v, "kind") === "brush") {
      // A low cushion of foliage. An angled shoulder and uneven crown catch the grazing light.
      const leaf = str(v, "foliage");
      clump(s, -size * 0.12, size * 0.19, 0, size * 0.44, size * 0.45, size * 0.37,
        mix(leaf, "#434c3d", 0.57), leaf, mix(leaf, "#c3b276", 0.35), 4, spin, rand, 1);
      clump(s, size * 0.27, size * 0.16, size * 0.08, size * 0.36, size * 0.29, size * 0.31,
        mix(leaf, "#484f39", 0.5), leaf, mix(leaf, "#caba89", 0.42), 4, spin + 1.4, rand, 1);
      finish(a, s);
      return;
    }
    if (str(v, "kind") === "yucca") {
      // Two rosettes sharing a root bed. A raised spine gives each blade a lit and shaded face.
      for (const [cx, cz, spread] of [[0, 0, 0.53], [0.32, -0.19, 0.31]]) {
        for (let i = 0; i < 9; i++) {
          const angle = spin + i * 2.4, dx = Math.cos(angle), dz = Math.sin(angle);
          const length = size * spread * (0.72 + rand() * 0.28);
          const reach = length * (i < 6 ? 1 : 0.55), height = length * (i < 6 ? 0.89 : 1.8);
          const x = cx * size, z = cz * size, w = length * 0.12;
          const spine: Vec3 = [x + dx * reach * 0.28, height * 0.49, z + dz * reach * 0.28];
          const tip: Vec3 = [x + dx * reach, height, z + dz * reach];
          for (const side of [-1, 1]) {
            const root: Vec3 = [x + side * dz * w, -0.12 * size, z - side * dx * w];
            const tone = side < 0 ? "#698273" : "#a4aa7c";
            s.tri(root, spine, tip, [x, 0, z], tone);
          }
        }
      }
      finish(a, s);
      return;
    }
    for (let i = 0; i < 5; i++) {
      const t = spin + i * 2.4,
        dx = Math.cos(t),
        dz = Math.sin(t),
        out = size * (0.18 + rand() * 0.13),
        h = size * (0.17 + rand() * 0.11);
      const x = dx * out,
        z = dz * out;
      s.tube(
        [dx * 0.009 * size, 0, dz * 0.009 * size],
        [x, h, z],
        0.028 * size,
        0.012 * size,
        3,
        "#866b50",
        false,
      );
      for (let k = 0; k < 3; k++) {
        const u = 0.48 + k * 0.2,
          angle = t + (k - 1) * 0.92,
          w = size * (0.049 + rand() * 0.018),
          len = size * (0.19 + rand() * 0.12);
        const root: Vec3 = [x * u, h * u, z * u],
          ex = Math.cos(angle),
          ez = Math.sin(angle);
        const mx = root[0] + ex * len * 0.56,
          mz = root[2] + ez * len * 0.56,
          my = root[1] + len * 0.51;
        const left: Vec3 = [mx + ez * w, my, mz - ex * w],
          right: Vec3 = [mx - ez * w, my + w * 0.48, mz + ex * w];
        const tip: Vec3 = [root[0] + ex * len, root[1] + len * (0.7 + 0.2 * k), root[2] + ez * len];
        const mid: Vec3 = [
          (root[0] + left[0] + right[0] + tip[0]) / 4,
          (root[1] + left[1] + right[1] + tip[1]) / 4,
          (root[2] + left[2] + right[2] + tip[2]) / 4,
        ];
        s.tri(root, left, right, mid, "#6e8568");
        s.tri(left, right, tip, mid, "#b3b284");
        s.tri(root, left, tip, mid, "#859a77");
        s.tri(root, right, tip, mid, "#9ea77c");
      }
    }
    finish(a, s);
  },
});
