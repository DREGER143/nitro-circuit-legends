import { Shape, SEED, col, defineAsset, num, random, str, val, type Vec3 } from "./_shared/modeling";
import { mix } from "./_shared/forms";
import { beam, cream, finish, red, silver, steel } from "./_shared/track";
export const { info, create } = defineAsset({
  id: "track-tent",
  title: "Track Hospitality Marquee",
  summary: "Banded canvas peaks, scalloped valances and open picnic tables.",
  tags: ["racing", "marquee", "circuit"],
  parameters: { width: num("Width", 12, 6, 20, 0.5, "size", "m"), color: col("Canvas", red), seed: SEED },
  build(a, v) {
    const s = new Shape(),
      w = val(v, "width"),
      n = Math.max(1, Math.round(w / 5.8)),
      bay = w / n,
      d = 2.45,
      rand = random(val(v, "seed")),
      c = str(v, "color");
    for (let i = 0; i <= n; i++)
      for (const z of [-d, d]) {
        const x = (i / n - 0.5) * w;
        s.box(x, 0.065, z, 0.31, 0.13, 0.31, steel, true);
        s.box(x, 1.46, z, 0.115, 2.79, 0.115, silver);
        beam(s, [x, 2.2, z], [x + (i === n ? -0.55 : 0.55), 2.82, z], 0.055);
      }
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5 - n / 2) * bay,
        peak: Vec3 = [x, 4.28 + rand() * 0.3, -0.12],
        inside: Vec3 = [x, 2.1, 0];
      const corners: Vec3[] = [
        [x - bay / 2, 2.86, -d],
        [x + bay / 2, 2.86, -d],
        [x + bay / 2, 2.86, d],
        [x - bay / 2, 2.86, d],
      ];
      for (let k = 0; k < 4; k++) {
        const A = corners[k],
          B = corners[(k + 1) % 4];
        const point = (u: number, drop = 0): Vec3 => [
          A[0] + (B[0] - A[0]) * u,
          2.86 - drop,
          A[2] + (B[2] - A[2]) * u,
        ];
        for (let p = 0; p < 5; p++) {
          const u = p / 5,
            t = (p + 1) / 5,
            color = p % 2 === 0 ? cream : c;
          s.tri(point(u), point(t), peak, inside, color);
          s.tri(point(u), point(t), peak, [x, 8, 0], mix(color, "#928b79", 0.24));
          if ((k === 1 && i < n - 1) || (k === 3 && i > 0)) continue;
          const m = point((u + t) / 2, 0.26);
          s.quad(point(u), point(t), point(t, 0.16), point(u, 0.16), inside, color);
          s.tri(point(u, 0.16), point(t, 0.16), m, inside, color);
        }
      }
      s.tube(peak, [x, peak[1] + 0.14, -0.12], 0.065, 0.036, 5, steel);
      const tz = (rand() - 0.5) * 0.55;
      s.box(x, 0.89, tz, bay * 0.53, 0.14, 0.84, "#bd8f5c");
      for (const z of [-0.77, 0.77]) s.box(x, 0.51, tz + z, bay * 0.52, 0.13, 0.31, "#bc8c5c");
      for (const sign of [-1, 1]) {
        const px = x + sign * bay * 0.18;
        for (const side of [-1, 1]) beam(s, [px, 0.02, tz + side * 0.81], [px, 0.85, tz - side * 0.31], 0.075);
        s.box(px, 0.42, tz, 0.14, 0.13, 1.75, steel);
      }
    }
    finish(a, s);
  },
});
