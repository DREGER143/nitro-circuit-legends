import { Shape, defineAsset, random, val, SEED, type Vec3 } from "./_shared/modeling";
import { triFlat } from "./_shared/forms";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-lava-pool", title: "Lava Pool Rim", summary: "A raised clinker rim encloses a glowing lakelet streaked with floating crust.",
  tags: ["volcano", "lava"], parameters: { seed: SEED },
  build(a, v) {
    const s = new Shape(), melt = new Shape(), r = random(val(v, "seed"));
    const rim: Vec3[] = [], mouth: Vec3[] = [], base: Vec3[] = [];
    for (let i = 0; i < 15; i++) {
      const angle = i * Math.PI * 2 / 15, radius = 0.85 + 0.15 * r();
      const x = 6.4 * Math.cos(angle) * radius, z = 3.9 * Math.sin(angle) * radius;
      base.push([x * 1.2, -2, z * 1.2]);
      rim.push([x, 0.96 + r() * 0.35, z]);
      mouth.push([x * 0.86, 0.82, z * 0.86]);
    }
    for (let i = 0; i < rim.length; i++) {
      const j = (i + 1) % rim.length;
      s.quad(base[i], base[j], rim[j], rim[i], [0, 0, 0], i % 3 ? "#593934" : "#41383e");
      s.quad(rim[i], rim[j], mouth[j], mouth[i], [0, -1, 0], "#85412e");
      triFlat(melt, mouth[i], mouth[j], [0.4, 0.82, 0.1], [0, 0, 0], "#c74018", "#ef601a", "#ffcd61");
    }
    for (let i = 0; i < 5; i++) {
      const x = (r() - 0.5) * 5.7, z = (r() - 0.5) * 2.7;
      melt.blob(x, 0.84, z, 0.45 + r() * 0.65, 0.06, 0.22 + r() * 0.3, "#833625", i);
    }
    finish(a, s);
    a.unlit(a.part("melt"), melt);
  },
});
