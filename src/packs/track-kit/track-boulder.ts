import { Shape, SEED, col, defineAsset, num, random, sel, str, val, type Vec3 } from "./_shared/modeling";
import { lathe, stone } from "./_shared/forms";
import { sandstone } from "./_shared/geology";
import { finish } from "./_shared/track";
export const { info, create } = defineAsset({
  id: "track-boulder",
  title: "Track Boulder Cluster",
  summary: "One to four weather-rounded sandstone blocks with broken facets and shaded feet.",
  tags: ["racing", "canyon", "rock"],
  parameters: { kind: sel("Formation", "blocks", ["blocks", "wash", "scree"]), size: num("Size", 2.4, 0.5, 6, 0.1, "size", "m"), rock: col("Rock", "#b87755"), seed: SEED },
  build(a, v) {
    const s = new Shape(),
      size = val(v, "size"),
      rand = random(val(v, "seed")),
      tones = sandstone(str(v, "rock")),
      n = 1 + Math.floor(rand() * 4),
      spin = rand() * 6.28;
    if (str(v, "kind") === "scree") {
      // Fractured, half-buried flakes, with one sunlit bedding plane.
      for (let i = 0; i < 5; i++) {
        const angle = spin + i * 2.4, offset = i ? size * (0.3 + rand() * 0.45) : 0;
        const x = Math.cos(angle) * offset, z = Math.sin(angle) * offset;
        const width = size * (i ? 0.10 + rand() * 0.13 : 0.38);
        const turn = spin + rand() * 0.7;
        const point = (u: number, h: number, v: number): Vec3 => [
          x + width * (u * Math.cos(turn) - v * Math.sin(turn)), h * width,
          z + width * (u * Math.sin(turn) + v * Math.cos(turn)),
        ];
        const rim = [[-1, -0.24], [-0.45, -0.68], [0.84, -0.39], [1, 0.32], [-0.62, 0.58]];
        const top = rim.map(([u,v]) => point(u * 0.87, 0.44 + u * 0.17, v * 0.87));
        const foot = rim.map(([u,v]) => point(u, -0.4, v));
        for (let j = 0; j < rim.length; j++) {
          const next = (j + 1) % rim.length;
          s.quad(foot[j], foot[next], top[next], top[j], [x, 0, z], tones[i % 3]);
          if (j > 0 && j < rim.length - 1) s.tri(top[0], top[j], top[next], [x, 0, z], tones[4]);
        }
      }
      finish(a, s);
      return;
    }
    if (str(v, "kind") === "wash") {
      // A shallow gravel bar with pointed ends, a silt seam and embedded cobbles.
      const stations = [-1, -0.72, -0.32, 0.13, 0.55, 0.82, 1];
      const banks = stations.map((u, i) => {
        const x = u * size, centre = size * 0.105 * Math.sin(u * 3 + spin);
        const w = size * (0.12 + rand() * 0.14) * Math.max(0.03, 1 - u * u);
        return { x, z: centre, w, y: 0.035 + (i % 2) * 0.02 };
      });
      for (let i = 1; i < banks.length; i++) {
        const a = banks[i - 1], b = banks[i];
        for (const side of [-1, 1]) {
          s.quad([a.x, 0.015, a.z + side * a.w], [b.x, 0.015, b.z + side * b.w],
            [b.x, b.y, b.z], [a.x, a.y, a.z], [a.x, -1, a.z], side > 0 ? "#ad7048" : "#bc8052");
        }
      }
      for (let i = 0; i < 10; i++) {
        const u = rand() * 1.84 - 0.92, x = size * u;
        const z = size * (0.105 * Math.sin(u * 3 + spin) + (rand() - 0.5) * 0.65 * (1 - u * u));
        const w = size * (0.026 + rand() * 0.053);
        const shade = i % 3 === 0 ? "#885d47" : "#c39672";
        lathe(s, x, z, [[-0.03, w * 0.88], [w * 0.34, w], [w * 0.73, w * 0.52]], 4, shade, true, false, rand() * 6.28);
      }
      finish(a, s);
      return;
    }
    for (let i = 0; i < n; i++) {
      const t = spin + i * 2.3,
        r = size * (i === 0 ? 0.53 : 0.16 + rand() * 0.17),
        h = r * (0.63 + rand() * 0.58),
        out = i === 0 ? 0 : size * (0.38 + rand() * 0.09);
      stone(
        s,
        Math.cos(t) * out,
        h * 0.48,
        Math.sin(t) * out,
        r,
        h,
        r * (0.72 + rand() * 0.35),
        tones[0],
        tones[4],
        tones[3],
        rand,
        i === 0 ? 9 : 7,
        0.31,
        t,
      );
    }
    finish(a, s);
  },
});
