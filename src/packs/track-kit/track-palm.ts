import { Shape, SEED, defineAsset, num, random, sel, str, val, type Vec3 } from "./_shared/modeling";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-palm",
  title: "Track Palm",
  summary: "Wind-bent coconut palms, pleated fans and paired beach palms.",
  tags: ["racing", "coast", "plant"],
  parameters: {
    kind: sel("Crown", "coconut", ["coconut", "fan", "cluster"]),
    height: num("Height", 10, 4, 14, 0.1, "height", "m"),
    seed: SEED,
  },
  build(a, v) {
    const s = new Shape(),
      rand = random(val(v, "seed")),
      kind = str(v, "kind");
    const h = val(v, "height"),
      cluster = kind === "cluster",
      fan = kind === "fan";
    for (let n = 0; n < (cluster ? 2 : 1); n++) {
      const tall = h * (n ? 0.72 : 1),
        x = n ? -h * 0.11 : 0,
        sign = n ? -1 : 1;
      const lean = sign * tall * (0.16 + rand() * 0.15),
        crown = tall * (fan ? 0.75 : 0.84);
      const base: Vec3 = [x, -0.25, 0],
        knee: Vec3 = [x + lean * 0.26, crown * 0.55, 0];
      const top: Vec3 = [x + lean, crown, tall * 0.04];
      s.tube(base, knee, tall * 0.036, tall * 0.024, 6, "#958264", false);
      s.tube(knee, top, tall * 0.024, tall * 0.017, 6, "#beaa79", false);
      s.tube([top[0] - lean * 0.08, crown * 0.94, top[2]], top, tall * 0.031, tall * 0.035, 5, "#89964c", false);
      const leaves = cluster ? 7 : fan ? 10 : 9,
        phase = rand() * 6;
      for (let i = 0; i < leaves; i++) {
        const angle = i * 2.4 + phase,
          dx = Math.cos(angle),
          dz = Math.sin(angle);
        const l = tall * (0.34 + 0.12 * rand()) * (fan ? 0.66 : 1),
          lift = (i % 3) * 0.042 * tall;
        const point = (distance: number, y: number, width = 0): Vec3 => [
          top[0] + dx * distance - dz * width,
          crown + y,
          top[2] + dz * distance + dx * width,
        ];
        const ridge = point(l * 0.48, tall * 0.105 + lift);
        const left = point(l * (fan ? 0.83 : 0.49), lift + tall * 0.035, l * (fan ? 0.46 : 0.18));
        const right = point(l * (fan ? 0.83 : 0.5), lift + tall * 0.025, -l * (fan ? 0.46 : 0.18));
        const tip = point(l, (fan ? 0.12 : -0.14) * tall + lift);
        const faces = [
          [top, left, ridge],
          [top, ridge, right],
        ];
        if (fan || cluster) faces.push([ridge, left, tip], [ridge, tip, right]);
        else {
          // Split each feather into fingers. The notches survive against a bright sky at chase height.
          const mid = point(l * 0.71, lift - tall * 0.005);
          for (const [side, edge] of [
            [-1, right],
            [1, left],
          ] as const) {
            const feather = point(l * 0.79, lift - tall * 0.074, side * l * 0.18);
            const finger = point(l * 0.94, lift - tall * 0.11, side * l * 0.095);
            faces.push([edge, ridge, feather], [ridge, mid, feather], [ridge, mid, finger], [mid, tip, finger]);
          }
        }
        for (const [k, [p, q, t]] of faces.entries()) {
          const color = ["#418c54", "#77a84b", "#247853", "#569642"][(k + (i % 2)) % 4];
          for (const side of [-1, 1]) s.tri(p, q, t, [ridge[0], crown + side * 3 * h, ridge[2]], color);
        }
      }
    }
    finish(a, s);
  },
});
