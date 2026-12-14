import { Shape, SEED, col, defineAsset, flag, num, on, random, sel, str, val } from "./_shared/modeling";
import { outcrop, sandstone, talus, type Bed } from "./_shared/geology";
import { finish } from "./_shared/track";
export const { info, create } = defineAsset({
  id: "track-mesa",
  title: "Track Canyon Mesa",
  summary: "Eroded canyon tableland with recessed bedding planes, fluted escarpments and an outwash fan.",
  tags: ["racing", "canyon", "mesa"],
  parameters: {
    distant: flag("Distant silhouette", false),
    width: num("Width", 72, 20, 160, 1, "size", "m"),
    height: num("Height", 41, 15, 90, 1, "height", "m"),
    embed: num("Depth below grade", 0, 0, 30, 0.5, "size", "m"),
    kind: sel("Landform", "mesa", ["mesa", "butte", "ridge"]),
    rock: col("Sandstone", "#c8643a"),
    seed: SEED,
  },
  build(a, v) {
    const s = new Shape(),
      w = val(v, "width"),
      h = val(v, "height"),
      kind = str(v, "kind"),
      tones = sandstone(str(v, "rock")),
      rand = random(val(v, "seed"));
    const rx = w * 0.44,
      rz = w * (kind === "ridge" ? 0.16 : kind === "butte" ? 0.32 : 0.29),
      lip = kind === "butte" ? 0.44 : kind === "ridge" ? 0.76 : 0.65;
    const beds: Bed[] = [
      [0, 1, 0],
      [0.12, 0.85, 1],
      [0.28, 0.73, 2],
      [0.32, 0.75, 3],
      [0.35, 0.7, 4],
      [0.64, lip * 0.98, 1],
      [0.7, lip * 1.01, 3],
      [0.73, lip * 0.966, 2],
      [0.89, lip * 0.94, 0],
      [0.91, lip * 1.05, 4],
      [0.975, lip * 1.055, 5],
      [1, lip * 0.97, 3],
    ];
    if (on(v, "distant")) {
      // Keep the cap, sediment seam and stepped shoulder readable across the valley.
      const embed = val(v, "embed");
      const main = [beds[0], beds[2], beds[4], beds[5], beds[7], beds[9], beds[11]];
      outcrop(s, -w * 0.065, 0, rx, rz, h, main, tones, 15, rand, 0.17, embed);
      outcrop(s, w * 0.24, -rz * 0.2, w * 0.26, rz * 0.79, h * 0.56,
        [[0, 1, 0], [0.42, 0.72, 2], [0.84, 0.6, 1], [0.92, 0.65, 4], [1, 0.59, 3]], tones, 10, rand, 0.13, embed);
      finish(a, s);
      return;
    }
    outcrop(s, -w * 0.065, 0, rx, rz, h, beds, tones, kind === "ridge" ? 40 : 32, rand, 0.17);
    // A lower, set-back headland breaks the skyline into eroded benches.
    const spur = kind === "butte" ? 0.22 : 0.31;
    const benchHeight = 0.49 + rand() * 0.15;
    const bench: Bed[] = [
      [0, 1, 0],
      [0.12 / benchHeight, 0.86, 1],
      [0.28 / benchHeight, 0.7, 2],
      [0.32 / benchHeight, 0.72, 3],
      [0.35 / benchHeight, 0.67, 4],
      [0.9, 0.59, 0],
      [0.94, 0.64, 4],
      [1, 0.6, 3],
    ];
    outcrop(s, w * 0.255, -rz * 0.23, w * spur, rz * 0.83, h * benchHeight, bench, tones, 21, rand, 0.2);
    // The toes of eroded buttresses interrupt the apron and carry the main ledge into the valley.
    for (let k = 0; k < 3; k++) {
      const t = (0.17 + k * 0.34) * Math.PI,
        reach = 0.69,
        hh = 0.46 + rand() * 0.23;
      const rib: Bed[] = [
        [0, 1, 0],
        [0.12 / hh, 0.74, 1],
        [0.28 / hh, 0.53, 2],
        [0.32 / hh, 0.55, 3],
        [0.35 / hh, 0.48, 4],
        [0.95, 0.3, 1],
        [1, 0.23, 4],
      ];
      outcrop(
        s,
        -w * 0.065 + Math.cos(t) * rx * reach,
        Math.sin(t) * rz * reach,
        rx * (0.16 + rand() * 0.07),
        rz * 0.43,
        h * hh,
        rib,
        tones,
        12,
        rand,
        0.13,
      );
    }
    for (let i = 0; i < 9; i++) {
      const t = rand() * 6.28;
      talus(
        s,
        -w * 0.05 + Math.cos(t) * rx * 0.95,
        Math.sin(t) * rz * 0.95,
        w * (0.017 + rand() * 0.03),
        tones,
        rand,
      );
    }
    s.transformFrom(0, 0, -val(v, "embed"), 0);
    finish(a, s);
  },
});
