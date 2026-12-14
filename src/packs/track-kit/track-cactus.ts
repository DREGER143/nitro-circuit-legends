import { Shape, SEED, defineAsset, num, random, sel, str, val, type Vec3 } from "./_shared/modeling";
import { clump, rotateFrom, triFlat } from "./_shared/forms";
import { finish } from "./_shared/track";

/** Corrugated flanks and a rounded crown, with warm cuticles along the ridges. */
function column(s: Shape, h: number, r: number, barrel: boolean, turn: number): void {
  const profile = barrel
    ? [
        [0, 0.65],
        [0.18, 0.92],
        [0.56, 1],
        [0.82, 0.88],
        [0.93, 0.55],
      ]
    : [
        [0, 0.79],
        [0.19, 1],
        [0.76, 0.91],
        [0.94, 0.75],
      ];
  const sides = barrel ? 16 : 10,
    colors = ["#41745b", "#69a577", "#aac484"];
  const rings = profile.map(([y, rad]) =>
    Array.from({ length: sides }, (_, i): Vec3 => {
      const t = (i * 2 * Math.PI) / sides + turn,
        rr = r * rad * (i % 2 ? 0.83 : 1.07);
      return [rr * Math.cos(t), y * h, rr * Math.sin(t)];
    }),
  );
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    for (let k = 0; k < rings.length - 1; k++) {
      const low = k === 0 ? colors[0] : colors[1],
        a = i % 2 ? low : colors[1],
        b = j % 2 ? low : colors[2];
      const inside: Vec3 = [0, h * 0.4, 0],
        p = rings[k],
        q = rings[k + 1];
      triFlat(s, p[i], p[j], q[j], inside, a, b, b);
      triFlat(s, p[i], q[j], q[i], inside, a, b, a);
    }
    s.tri(rings.at(-1)![i], rings.at(-1)![j], [0, h, 0], [0, h * 0.5, 0], i % 2 ? colors[1] : colors[2]);
  }
}
export const { info, create } = defineAsset({
  id: "track-cactus",
  title: "Track Cactus",
  summary: "Fluted saguaro, flowering barrel or fruiting paddle cactus with seeded branching.",
  tags: ["racing", "canyon", "cactus"],
  parameters: {
    kind: sel("Species", "saguaro", ["saguaro", "barrel", "prickly"]),
    height: num("Height", 4.6, 0.5, 8, 0.1, "height", "m"),
    seed: SEED,
  },
  build(a, v) {
    const s = new Shape(),
      h = val(v, "height"),
      kind = str(v, "kind"),
      rand = random(val(v, "seed")),
      spin = (rand() - 0.5) * 1.2;
    if (kind === "prickly") {
      const pad = (x: number, y: number, z: number, w: number, l: number, angle: number) => {
        const start = s.mark();
        clump(s, 0, 0, 0, w * h, l * h, 0.068 * h, "#4d7764", "#76a67b", "#b1c682", 6, 0, null, 1);
        rotateFrom(s, start, 0, spin * 0.23, angle);
        s.transformFrom(start, x * h, y * h, z * h);
      };
      pad(0, 0.25, 0, 0.165, 0.3, 0.1);
      pad(-0.145, 0.49, 0, 0.15, 0.26, 0.53);
      pad(0.15, 0.52, 0.015, 0.15, 0.29, -0.46);
      pad(0.27, 0.78, 0, 0.115, 0.205, -0.3);
      pad(-0.29, 0.68, 0, 0.105, 0.18, 0.75);
      pad(0.03, 0.77, -0.02, 0.1, 0.18, 0.36);
      for (const [x, y] of [
        [0.28, 0.96],
        [-0.35, 0.81],
        [0.01, 0.91],
      ])
        clump(s, x * h, y * h, 0, 0.04 * h, 0.05 * h, 0.036 * h, "#9f4953", "#cd6060", "#e9946c", 4);
    } else if (kind === "barrel") {
      column(s, h * 0.96, h * 0.43, true, spin);
      for (let i = 0; i < 4; i++) {
        const t = i * 1.57 + spin;
        clump(
          s,
          Math.cos(t) * h * 0.12,
          h * 0.925,
          Math.sin(t) * h * 0.12,
          h * 0.072,
          h * 0.071,
          h * 0.065,
          "#c27c37",
          "#eba13d",
          "#f8d577",
          4,
        );
      }
    } else {
      column(s, h, h * 0.086, false, spin);
      const count = (2 + Math.floor(rand() * 5)) % 5;
      for (let i = 0; i < count; i++) {
        const t = spin + i * 2.72,
          dx = Math.cos(t),
          dz = Math.sin(t),
          reach = h * (0.16 + rand() * 0.12);
        const base = h * (0.25 + i * 0.1 + rand() * 0.14),
          top = Math.min(h * 0.95, base + h * (0.25 + rand() * 0.17)),
          r = h * 0.055;
        const path: Vec3[] = [
          [dx * h * 0.05, base, dz * h * 0.05],
          [dx * reach, base + h * 0.088, dz * reach],
          [dx * (reach + r * 0.42), base + h * 0.15, dz * (reach + r * 0.42)],
          [dx * (reach + r * 0.42), top - r * 0.7, dz * (reach + r * 0.42)],
        ];
        const rings = path.map((p, k) =>
          Array.from({ length: 5 }, (_, j): Vec3 => {
            const next = path[Math.min(3, k + 1)],
              prev = path[Math.max(0, k - 1)];
            const dr = (next[0] - prev[0]) * dx + (next[2] - prev[2]) * dz,
              dy = next[1] - prev[1],
              len = Math.hypot(dr, dy);
            const radius = k === 0 ? r * 0.86 : k === 3 ? r * 0.81 : r;
            const u = radius * Math.cos((j * 2 * Math.PI) / 5),
              v = radius * Math.sin((j * 2 * Math.PI) / 5);
            return [
              p[0] + u * dz + (v * dx * dy) / len,
              p[1] - (v * dr) / len,
              p[2] - u * dx + (v * dz * dy) / len,
            ];
          }),
        );
        for (let j = 0; j < 5; j++) {
          const n = (j + 1) % 5,
            color = j % 2 ? "#72a780" : "#579372";
          for (let k = 0; k < 3; k++)
            s.quad(rings[k][j], rings[k][n], rings[k + 1][n], rings[k + 1][j], path[k], color);
          s.tri(rings[3][j], rings[3][n], [path[3][0], top, path[3][2]], path[3], "#9cbb86");
        }
      }
    }
    finish(a, s);
  },
});
