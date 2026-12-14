import { Shape, SEED, col, defineAsset, num, random, str, val, type Vec3 } from "./_shared/modeling";
import { finish, red } from "./_shared/track";
export const { info, create } = defineAsset({
  id: "track-tyre-stack",
  title: "Track Tyre Stack",
  summary: "Hollow racing slicks with rounded shoulders and a painted impact band.",
  tags: ["racing", "tyre", "circuit"],
  parameters: {
    columns: num("Columns", 3, 1, 6, 1),
    height: num("Tyres high", 3, 2, 5, 1),
    band: col("Paint band", red),
    seed: SEED,
  },
  build(a, v) {
    const s = new Shape(),
      cols = Math.round(val(v, "columns")),
      rows = Math.round(val(v, "height")),
      band = str(v, "band"),
      rand = random(val(v, "seed"));
    for (let k = 0; k < cols; k++)
      for (let r = 0; r < rows; r++) {
        const x = (k - (cols - 1) / 2) * 0.83 + (rand() - 0.5) * 0.037,
          z = (rand() - 0.5) * 0.07,
          y = r * 0.293,
          turn = rand() * 0.15;
        const profile = [
          [0.225, 0],
          [0.363, 0.004],
          [0.422, 0.055],
          [0.422, 0.232],
          [0.368, 0.29],
          [0.225, 0.293],
        ];
        const body = r % 3 === 1 ? band : "#394047";
        const tones = ["#272b30", "#383c40", body, "#484b4f", "#55575b", "#262a30"];
        for (let j = 0; j < profile.length; j++)
          for (let i = 0; i < 10; i++) {
            const n = (j + 1) % profile.length;
            const point = (p: number, t: number): Vec3 => [
              x + Math.cos(turn + (t * Math.PI) / 5) * profile[p][0],
              y + profile[p][1],
              z + Math.sin(turn + (t * Math.PI) / 5) * profile[p][0],
            ];
            const mid = turn + ((i + 0.5) * Math.PI) / 5,
              inside: Vec3 = [x + 0.318 * Math.cos(mid), y + 0.146, z + 0.318 * Math.sin(mid)];
            s.quad(point(j, i), point(j, i + 1), point(n, i + 1), point(n, i), inside, tones[j]);
          }
      }
    finish(a, s);
  },
});
