import { Shape, SEED, col, defineAsset, num, random, str, val, type Vec3 } from "./_shared/modeling";
import { outcrop, sandstone, talus } from "./_shared/geology";
import { finish } from "./_shared/track";

/** Clip rock surfaces at sediment heights. Exposed soffits and end faces share the same beds. */
function cut(poly: Vec3[], level: number, above: boolean): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length],
      keep = p[1] >= level === above,
      next = q[1] >= level === above;
    if (keep) out.push(p);
    if (keep !== next) {
      const u = (level - p[1]) / (q[1] - p[1]);
      out.push([p[0] + u * (q[0] - p[0]), level, p[2] + u * (q[2] - p[2])]);
    }
  }
  return out;
}
export const { info, create } = defineAsset({
  id: "track-rock-arch",
  title: "Track Rock Arch",
  summary: "Natural stratified sandstone bridge with a clear road portal and undercut shoulders.",
  tags: ["racing", "canyon", "arch"],
  parameters: {
    span: num("Clear span", 26, 16, 44, 1, "size", "m"),
    footing: num("Abutment width multiplier", 1, 0.4, 1, 0.05),
    height: num("Clear height", 14, 10, 30, 1, "height", "m"),
    rock: col("Sandstone", "#c8643a"),
    seed: SEED,
  },
  build(a, v) {
    const s = new Shape(),
      w = val(v, "span") / 2,
      h = val(v, "height"),
      footing = val(v, "footing"),
      rand = random(val(v, "seed")),
      tones = sandstone(str(v, "rock"));
    // Each station is X, underside elevation, crest elevation and half-depth (elevations in units of clearance).
    const stations = [
      [-w - h * 1.0, 0, 0.09, 0.29],
      [-w - h * 0.74, 0, 0.46, 0.4],
      [-w - h * 0.52, 0, 1.03, 0.39],
      [-w - h * 0.34, 0, 1.3, 0.37],
      [-w - h * 0.22, 0.54, 1.36, 0.34],
      [-w, 1.01, 1.4, 0.29],
      [-w * 0.6, 1.13, 1.45, 0.245],
      [-w * 0.14, 1.23, 1.48, 0.22],
      [w * 0.32, 1.15, 1.47, 0.24],
      [w * 0.72, 1.08, 1.42, 0.28],
      [w, 1.02, 1.47, 0.31],
      [w + h * 0.2, 0.64, 1.44, 0.345],
      [w + h * 0.34, 0, 1.62, 0.39],
      [w + h * 0.54, 0, 1.21, 0.4],
      [w + h * 0.7, 0, 0.59, 0.42],
      [w + h * 0.95, 0, 0.12, 0.3],
    ];
    const rings = stations.map(([station, low, high, depth]) => {
      const x = Math.abs(station) <= w ? station : Math.sign(station) * (w + (Math.abs(station) - w) * footing);
      const drift = (rand() - 0.5) * h * 0.14,
        lo = low * h,
        hi = (high + (rand() - 0.5) * 0.055) * h,
        d = depth * h * (0.9 + rand() * 0.2),
        b = Math.min((hi - lo) * 0.2, h * 0.088);
      return [
        [x, lo, drift - d * 0.6],
        [x, lo, drift + d * 0.57],
        [x, lo + b, drift + d * 0.96],
        [x, hi - b * 1.5, drift + d],
        [x, hi, drift + d * 0.64],
        [x, hi, drift - d * 0.54],
        [x, hi - b, drift - d],
        [x, lo + b, drift - d * 0.96],
      ] as Vec3[];
    });
    const levels = [-0.1, 0.12, 0.3, 0.34, 0.52, 0.7, 0.74, 0.97, 1.06, 1.22, 1.27, 1.42, 2].map((y) => y * h);
    const palette = [0, 1, 3, 2, 4, 5, 1, 2, 4, 3, 4, 5];
    const bedded = (p: Vec3[], inside: Vec3) => {
      for (let k = 0; k < levels.length - 1; k++) {
        const section = cut(cut(p, levels[k], true), levels[k + 1], false);
        for (let j = 1; j < section.length - 1; j++)
          s.tri(section[0], section[j], section[j + 1], inside, tones[palette[k]]);
      }
    };
    for (let i = 0; i < rings.length - 1; i++) {
      const a0 = rings[i],
        a1 = rings[i + 1],
        inside: Vec3 = [
          (a0[0][0] + a1[0][0]) / 2,
          (a0[0][1] + a1[0][1] + a0[4][1] + a1[4][1]) / 4,
          (a0[2][2] + a0[6][2] + a1[2][2] + a1[6][2]) / 4,
        ];
      for (let j = 0; j < 8; j++) {
        const k = (j + 1) % 8;
        bedded([a0[j], a0[k], a1[k]], inside);
        bedded([a0[j], a1[k], a1[j]], inside);
      }
    }
    for (const r of [rings[0], rings.at(-1)!]) bedded(r, [0, h * 0.5, 0]);
    for (const sign of [-1, 1]) {
      const footX = sign * (w + footing * h * 0.52),
        crest = sign === 1 ? 0.74 : 0.55;
      outcrop(
        s,
        footX,
        h * 0.28,
        h * 0.41 * footing,
        h * 0.29,
        h * crest,
        [
          [0, 1, 0],
          [0.12 / crest, 0.83, 1],
          [0.3 / crest, 0.63, 3],
          [0.34 / crest, 0.65, 2],
          [0.89, 0.41, 4],
          [1, 0.32, 3],
        ],
        tones,
        13,
        rand,
        0.17,
      );
    }
    for (const sign of [-1, 1])
      for (let i = 0; i < 4; i++)
        talus(
          s,
          sign * (w + footing * h * (0.53 + rand() * 0.44)),
          (rand() - 0.5) * h * 0.86,
          footing * h * (0.06 + rand() * 0.1),
          tones,
          rand,
        );
    finish(a, s);
  },
});
