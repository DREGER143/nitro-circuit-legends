import { Shape, SEED, col, defineAsset, random, str, val, type Vec3 } from "./_shared/modeling";
import { mix, rotateFrom, roundel } from "./_shared/forms";
import { beam, cream, decal, finish, ink, pennant, silver, steel } from "./_shared/track";
export const { info, create } = defineAsset({
  id: "track-camp",
  title: "Track Spectator Camp",
  summary: "Two-tone touring camper with a striped roll-out awning, folding chairs, ice chest and pennant.",
  tags: ["racing", "canyon", "camper"],
  parameters: { color: col("Touring livery", "#439697"), seed: SEED },
  build(a, v) {
    const s = new Shape(),
      c = str(v, "color"),
      rand = random(val(v, "seed")),
      zc = -1.11,
      glass = "#416d80";
    const profile = [
      [-2.86, 0.49],
      [-2.86, 2.05],
      [-2.61, 2.36],
      [1.53, 2.36],
      [2.27, 1.55],
      [2.68, 1.39],
      [2.79, 0.81],
      [2.65, 0.49],
    ];
    const rings = [zc - 0.96, zc + 0.96].map((z) => profile.map(([x, y]): Vec3 => [x, y, z]));
    const mid: Vec3 = [-0.2, 1.4, zc];
    for (const side of rings)
      for (let i = 1; i < side.length - 1; i++) s.tri(side[0], side[i], side[i + 1], mid, cream);
    for (let i = 0; i < profile.length; i++) {
      const j = (i + 1) % profile.length;
      s.quad(rings[0][i], rings[1][i], rings[1][j], rings[0][j], mid, i === 3 ? glass : cream);
    }
    for (const side of [-1, 1]) {
      const z = zc + side * 0.967,
        f = side > 0 ? "+z" : "-z";
      decal(
        s,
        [
          [-2.855, 0.5],
          [2.64, 0.5],
          [2.77, 0.86],
          [2.72, 1.1],
          [-2.855, 1.1],
        ],
        z,
        side,
        c,
      );
      for (const x of [-2.14, -1.19, -0.2]) {
        s.panel(x, 1.76, z, f, 0.84, 0.67, steel);
        s.panel(x, 1.76, z + side * 0.008, f, 0.74, 0.56, glass);
        s.panel(x - 0.14, 1.76, z + side * 0.013, f, 0.04, 0.57, silver);
      }
      decal(
        s,
        [
          [0.66, 1.47],
          [2.15, 1.47],
          [1.48, 2.24],
          [0.66, 2.24],
        ],
        z,
        side,
        steel,
      );
      decal(
        s,
        [
          [0.74, 1.54],
          [2.0, 1.54],
          [1.43, 2.17],
          [0.74, 2.17],
        ],
        z + side * 0.012,
        side,
        glass,
      );
      s.box(0.48, 1.32, z, 0.047, 1.6, 0.035, steel);
      s.box(0.8, 1.27, z + side * 0.035, 0.26, 0.06, 0.065, ink);
      s.panel(-1.6, 1.16, z + side * 0.011, f, 2.4, 0.054, c);
      for (const x of [-1.83, 1.76]) {
        roundel(s, x, 0.454, z + side * 0.02, 0.454, 12, ink, side as 1 | -1, "#394047", 0.135);
        roundel(s, x, 0.454, z + side * 0.158, 0.242, 10, silver, side as 1 | -1);
        roundel(s, x, 0.454, z + side * 0.166, 0.124, 8, c, side as 1 | -1);
      }
    }
    s.bevelBox(-0.52, 2.43, zc, 3.55, 0.16, 1.72, 0.055, silver);
    s.taper(-0.48, zc, 3.35, 1.59, 2.49, -0.72, zc, 2.78, 1.43, 2.81, "#cbaf8b");
    s.bevelBox(-0.72, 2.84, zc, 2.95, 0.13, 1.55, 0.04, cream);
    s.box(2.74, 0.68, zc, 0.16, 0.18, 1.96, steel);
    s.box(2.75, 0.96, zc, 0.08, 0.24, 0.86, ink);
    for (const z of [-0.69, 0.69]) s.box(2.73, 1.03, zc + z, 0.12, 0.22, 0.35, "#f5cf86");
    // Twin wipers, a split windshield and a luggage rail give the coach a readable front.
    for (const sign of [-1, 1]) {
      beam(s, [2.24, 1.6, zc + sign * 0.45], [2.06, 1.79, zc + sign * 0.71], 0.018, ink);
      s.box(1.92, 1.65, zc + sign * 1.025, 0.13, 0.18, 0.15, steel);
    }
    beam(s, [1.54, 2.365, zc], [2.28, 1.55, zc], 0.03, silver);
    const left = -2.58,
      right = 0.49,
      near = -0.1,
      far = 1.77;
    for (let i = 0; i < 7; i++) {
      const x = left + ((right - left) * i) / 7,
        x1 = left + ((right - left) * (i + 1)) / 7,
        color = i % 2 ? cream : c;
      const p: Vec3[] = [
        [x, 2.24, near],
        [x1, 2.24, near],
        [x1, 1.95, far],
        [x, 1.95, far],
      ];
      for (const y of [0, 4]) s.quad(p[0], p[1], p[2], p[3], [x, y, 0], color);
      s.box((x + x1) / 2, 1.89, far, (right - left) / 7, 0.12, 0.045, color);
    }
    for (const x of [left + 0.04, right - 0.04]) {
      beam(s, [x, 0, far], [x, 1.95, far], 0.031, silver);
      beam(s, [x, 1.58, far], [x, 2.01, far - 0.35], 0.026, silver);
    }
    const chair = (x: number, z: number, yaw: number, color: string) => {
      const m = s.mark();
      for (const side of [-0.25, 0.25]) {
        beam(s, [side, 0.02, -0.3], [side, 0.59, 0.25], 0.034, silver);
        beam(s, [side, 0.02, 0.29], [side, 0.98, -0.32], 0.034, silver);
      }
      s.box(0, 0.48, 0, 0.5, 0.06, 0.45, color);
      const from = s.mark();
      s.box(0, 0.74, -0.24, 0.5, 0.48, 0.059, color);
      rotateFrom(s, from, -0.23, 0, 0, [0, 0.74, -0.24]);
      s.box(0, 0.9, -0.267, 0.5, 0.07, 0.065, cream);
      s.transformFrom(m, x, 0, z, yaw);
    };
    chair(-1.87, 0.65, rand() * 0.35, c);
    chair(-0.02, 1.04, -0.38 - rand() * 0.25, "#cd7544");
    s.bevelBox(-0.94, 0.2, 1.22, 0.65, 0.39, 0.44, 0.045, mix(c, ink, 0.18), true);
    s.bevelBox(-0.94, 0.42, 1.22, 0.69, 0.105, 0.47, 0.03, cream);
    beam(s, [1.1, 2.29, zc - 0.72], [1.1, 3.59, zc - 0.72], 0.033, steel);
    pennant(s, 1.1, 3.54, zc - 0.72, 0.84, 0.4, "#e88b43", rand());
    finish(a, s);
  },
});
