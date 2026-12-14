import { Shape, defineAsset, random, SEED, val, sel, str, type Vec3 } from "./_shared/modeling";
import { triFlat } from "./_shared/forms";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-obsidian-spire", title: "Obsidian Outcrop", summary: "Jointed black volcanic glass with sharp fractures and plum-blue reflecting planes.",
  tags: ["volcano", "rock"], parameters: { kind: sel("Formation", "spire", ["spire", "boulder"]), seed: SEED },
  build(a, v) {
    const s = new Shape(), r = random(val(v, "seed")), spire = str(v, "kind") === "spire";
    for (let k = 0; k < 5; k++) {
      const az = k * 2.4, size = k ? 1.6 + r() * 1.3 : 3.8, reach = k ? size * 1.3 : 0;
      const x = reach * Math.cos(az), z = reach * Math.sin(az), h = size * (spire ? 3.6 + r() * 1.8 : 0.7 + r());
      const ring = (i: number, radius: number, lift: number): Vec3 => [x + radius * Math.cos(az + i * Math.PI / 3) + lift * 0.17,
        lift, z + radius * 0.75 * Math.sin(az + i * Math.PI / 3)];
      const base = [], neck = [];
      for (let i = 0; i < 6; i++) {
        base.push(ring(i, size * (0.9 + 0.15 * r()), -2.2));
        neck.push(ring(i, size * (0.42 + 0.21 * r()), h * (0.56 + 0.25 * r())));
      }
      const tip: Vec3 = [x + h * 0.21 - size * 0.22, h, z + size * 0.21], inside: Vec3 = [x, h * 0.35, z];
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6, tone = ["#302b36", "#505060", "#262735", "#52414a", "#393747", "#262934"][i];
        triFlat(s, base[i], base[j], neck[j], inside, "#352729", "#382b30", tone);
        triFlat(s, base[i], neck[j], neck[i], inside, "#33282b", tone, tone);
        s.tri(neck[i], neck[j], tip, inside, i % 3 ? tone : "#766370");
      }
    }
    finish(a, s);
  },
});
