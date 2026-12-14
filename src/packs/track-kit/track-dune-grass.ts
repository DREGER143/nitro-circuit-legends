import { Shape, SEED, defineAsset, flag, on, random, val, type Vec3 } from "./_shared/modeling";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-dune-grass",
  title: "Track Dune Grass",
  summary: "Small leaning clumps of sea oats with folded olive and straw blades.",
  tags: ["racing", "coast", "plant"],
  parameters: { seed: SEED, drift: flag("Sand drift", false) },
  build(a, v) {
    const s = new Shape(),
      r = random(val(v, "seed"));
    const drift = on(v, "drift");
    if (drift) {
      // A wind-scoured asymmetric sand lens with small tufts on its lee face.
      const crest: Vec3 = [-1.1, 0.74, 0.18];
      const edge = Array.from({ length: 8 }, (_, j): Vec3 => {
        const t = j * Math.PI / 4;
        return [4.9 * Math.cos(t), -0.46, 2.7 * Math.sin(t)];
      });
      for (let j = 0; j < 8; j++) s.tri(edge[j], edge[(j + 1) % 8], crest, [0, -1, 0], j < 4 ? "#eed19a" : "#dcc395");
    }
    for (let i = 0; i < (drift ? 9 : 10); i++) {
      const base = s.positions.length / 3;
      const t = r() * 6.28,
        x = Math.cos(t) * r() * 0.9,
        z = Math.sin(t) * r() * 0.66;
      const dx = Math.cos(t) * 0.18,
        dz = Math.sin(t) * 0.18,
        h = 0.42 + r() * 0.8;
      const tip: Vec3 = [x + 0.34 + dx * 2, h, z + dz * 2];
      const ridge: Vec3 = [x + 0.14, h * 0.55, z];
      for (const k of [-1, 1]) {
        const edge: Vec3 = [x - k * dz, -0.1, z + k * dx];
        const foot: Vec3 = [x, -0.08, z];
        for (const side of [-1, 1]) {
          const inside: Vec3 = [x + side * 4, -3, z + side * 4];
          s.tri(edge, foot, ridge, inside, k > 0 ? "#b8ad70" : "#849457");
          s.tri(edge, ridge, tip, inside, k > 0 ? "#aaab61" : "#75824a");
        }
      }
      if (drift) s.transformFrom(base, (i % 3 - 1) * 1.52, 0.48, (Math.floor(i / 3) - 1) * 0.66);
    }
    finish(a, s);
  },
});
