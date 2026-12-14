import { Shape, SEED, col, defineAsset, num, random, sel, shade, str, val, type Vec3 } from "./_shared/modeling";
import { clump, lathe, mix, triFlat } from "./_shared/forms";
import { finish } from "./_shared/track";
export const { info, create } = defineAsset({
  id: "track-tree",
  title: "Track Park Tree",
  summary: "Roadside canopy, columnar poplar, layered evergreen or hedge clump with a forked silhouette.",
  tags: ["racing", "parkland", "tree"],
  parameters: {
    kind: sel("Crown", "broadleaf", ["broadleaf", "conifer", "poplar", "bush", "woodland", "copse"]),
    height: num("Height", 7, 1, 16, 0.25, "height", "m"),
    leafColor: col("Foliage", "#62994c"),
    seed: SEED,
  },
  build(a, v) {
    const s = new Shape(),
      h = val(v, "height"),
      kind = str(v, "kind"),
      rand = random(val(v, "seed"));
    const leaf = mix(str(v, "leafColor"), rand() < 0.5 ? "#739349" : "#327969", 0.12),
      dark = shade(leaf, 0.58),
      top = mix(leaf, "#c2d878", 0.35);
    const yaw = rand() * 6.28,
      bush = kind === "bush",
      poplar = kind === "poplar";
    if (kind === "copse") {
      // A little family of trees has a ragged crown line and daylight between the trunks.
      for (const [u, v, scale] of [[-0.38, 0.07, 0.78], [0.16, -0.16, 1], [0.52, 0.14, 0.59]]) {
        const x = u * h, z = v * h, size = scale * h;
        lathe(s, x, z, [[-0.15 * size, 0.049 * size], [0.67 * size, 0.024 * size]], 6,
          "#79644e", false, false, yaw);
        for (let k = 0; k < 3; k++) {
          const t = yaw + u * 3 + k * 2.4, reach = k === 2 ? 0.025 : 0.16;
          clump(s, x + Math.cos(t) * reach * size, (0.61 + k * 0.08) * size, z + Math.sin(t) * reach * size,
            0.30 * size, (0.24 + rand() * 0.055) * size, 0.27 * size,
            dark, mix(leaf, top, k * 0.09), top, 6, t, rand, 0.83);
        }
      }
      finish(a, s);
      return;
    }
    if (kind === "woodland") {
      // A distant, spreading oak: two uneven crown lobes and a recessed trunk.
      lathe(s, 0, 0, [[-0.22 * h, 0.047 * h], [0.64 * h, 0.028 * h]], 5, "#60543e", false, false);
      for (let k = 0; k < 2; k++) {
        const out = (k ? -0.17 : 0.2) * h, cy = (k ? 0.67 : 0.5) * h;
        const w = h * (k ? 0.43 : 0.37);
        clump(s, Math.cos(yaw) * out, cy, Math.sin(yaw) * out, w, h * (k ? 0.34 : 0.3), w * 0.92,
          dark, mix(leaf, top, 0.15 * k), top, 5, yaw + k, rand, 0.93);
      }
      finish(a, s);
      return;
    }
    lathe(
      s,
      0,
      0,
      [
        [0, 0.078 * h, "#625447"],
        [0.08 * h, 0.053 * h, "#87694e"],
        [(bush ? 0.22 : 0.61) * h, 0.023 * h, "#705641"],
      ],
      bush ? 5 : 7,
      "#816448",
      false,
      false,
      yaw,
    );
    if (kind === "conifer") {
      for (let k = 0; k < 3; k++) {
        const y = 0.18 + k * 0.19,
          r = 0.31 - k * 0.065,
          peak = k === 2 ? 1 : y + 0.49;
        const rim: Vec3[] = Array.from({ length: 12 }, (_, i) => {
          const angle = yaw + (i * Math.PI) / 6 + k * 0.4,
            reach = h * r * (i % 2 ? 0.75 : 0.95 + rand() * 0.13);
          return [Math.cos(angle) * reach, h * (y + (i % 2 ? 0.05 : 0)), Math.sin(angle) * reach];
        });
        for (let i = 0; i < 12; i++) {
          const j = (i + 1) % 12,
            inside: Vec3 = [0, h * (y + 0.12), 0];
          triFlat(s, rim[i], rim[j], [0, h * peak, 0], inside, leaf, i % 2 ? dark : leaf, top);
          s.tri(rim[i], rim[j], [0, h * (y - 0.025), 0], inside, dark);
        }
      }
    } else {
      for (let k = 0; k < 3; k++) {
        const angle = yaw + k * 2.3,
          out = k === 2 ? 0.028 : bush ? 0.2 : poplar ? 0.072 : 0.205;
        const x = Math.cos(angle) * out * h,
          z = Math.sin(angle) * out * h;
        const cy = bush
          ? k === 2
            ? 0.61
            : 0.38
          : poplar
            ? k === 2
              ? 0.72
              : 0.49
            : k === 2
              ? 0.755
              : 0.6 + rand() * 0.065;
        const rx = (bush ? 0.45 : poplar ? 0.14 : k === 2 ? 0.3 : 0.28) * h,
          ry = (k === 2 ? 1 - cy : bush ? 0.42 : poplar ? 0.31 : 0.245) * h;
        if (!bush && k !== 2) s.tube([0, h * 0.32, 0], [x, cy * h, z], h * 0.037, h * 0.017, 5, "#796249", false);
        clump(
          s,
          x,
          cy * h,
          z,
          rx,
          ry,
          rx * 0.86,
          dark,
          k === 2 ? mix(leaf, top, 0.17) : leaf,
          top,
          bush ? 5 : 8,
          angle,
          rand,
          bush ? 0.92 : 0.8,
        );
      }
    }
    if (!bush && kind !== "conifer") {
      for (let k = 0; k < 3; k++) {
        const angle = yaw + k * 2.1,
          x = Math.cos(angle),
          z = Math.sin(angle);
        const a0: Vec3 = [h * x * 0.041, h * 0.085, h * z * 0.041],
          b0: Vec3 = [h * x * 0.105, 0, h * z * 0.105];
        s.tube(a0, b0, h * 0.035, h * 0.011, 4, "#715741", false);
      }
    }
    finish(a, s);
  },
});
