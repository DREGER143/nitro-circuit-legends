import { Shape, defineAsset, random, SEED, sel, str, val } from "./_shared/modeling";
import { clump } from "./_shared/forms";
import { outcrop } from "./_shared/geology";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-snow-bank", title: "Glacial Drift", summary: "Wind-packed snow caught against exposed slate.", tags: ["alpine", "rock"],
  parameters: { kind: sel("Formation", "drift", ["drift", "outcrop"]), seed: SEED },
  build(a, v) {
    const s = new Shape(), r = random(val(v, "seed"));
    if (str(v, "kind") === "outcrop") {
      const tones = ["#394652", "#647380", "#53616c", "#b1c4d4", "#e8f1f5"];
      outcrop(s, 0, 0, 8.3, 5.5, 5.8, [[0, 1, 0], [0.46, 0.93, 1], [0.72, 0.73, 2],
        [0.81, 0.69, 3], [1, 0.39, 4]], tones, 9, r, 0.24, 2.8);
      for (let k = 0; k < 7; k++) {
        const az = k * 0.72, w = 0.65 + r();
        s.blob(8.3 * Math.cos(az), 0.15, 6.3 * Math.sin(az), w*1.25, w*0.82, w, tones[k % 3], az);
      }
      finish(a, s);
      return;
    }
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 1.75, z = r() - 0.5, h = 0.8 + r() * 1.3;
      clump(s, x, 0.1, z, 2.3, h, 1.8, "#56606a", "#78868e", "#becad3", 6, i, r);
      clump(s, x + 0.45, h * 0.55, z, 2.3, h * 0.72, 1.7, "#acbfce", "#d6e5ed", "#ffffff", 6, i, r);
    }
    finish(a, s);
  },
});
