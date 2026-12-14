import { Shape, SEED, defineAsset, num, random, val } from "./_shared/modeling";
import { outcrop, sandstone, talus, type Bed } from "./_shared/geology";
import { finish } from "./_shared/track";
export const { info, create } = defineAsset({
  id: "track-rock-spire",
  title: "Track Rock Spire",
  summary: "Wind-cut sandstone hoodoo with a narrow neck and a resistant dark cap.",
  tags: ["racing", "canyon", "hoodoo"],
  parameters: { height: num("Height", 17, 5, 40, 0.5, "height", "m"), seed: SEED },
  build(a, v) {
    const s = new Shape(),
      h = val(v, "height"),
      seed = Math.round(val(v, "seed")),
      rand = random(seed),
      tones = sandstone("#c97547");
    // Eroded caps taper into needles; harder capstone survives as a broad shelf.
    const cap = [0.35, 0.72, 0.51][Math.abs(seed) % 3];
    const beds: Bed[] = [
      [0, 1, 0],
      [0.15, 0.76, 1],
      [0.24, 0.73, 3],
      [0.28, 0.57, 4],
      [0.49, 0.52, 1],
      [0.57, 0.6, 5],
      [0.6, 0.5, 4],
      [0.8, 0.34, 3],
      [0.83, cap * 0.92, 0],
      [0.94, cap, 2],
      [1, cap * 0.7, 6],
    ];
    outcrop(s, 0, 0, h * 0.29, h * 0.25, h, beds, tones, 16, rand, 0.14, h * 0.18);
    outcrop(
      s,
      -h * 0.16,
      h * 0.045,
      h * 0.16,
      h * 0.16,
      h * 0.37,
      [
        [0, 1, 0],
        [0.37, 0.78, 1],
        [0.59, 0.62, 3],
        [0.74, 0.6, 4],
        [1, 0.29, 5],
      ],
      tones,
      10,
      rand,
      0.14,
      h * 0.12,
    );
    for (let i = 0; i < 3; i++)
      talus(s, (rand() - 0.5) * h * 0.52, (rand() - 0.5) * h * 0.42, h * (0.04 + rand() * 0.045), tones, rand);
    finish(a, s);
  },
});
