import { Shape, col, defineAsset, num, str, val } from "./_shared/modeling";
import { roundel } from "./_shared/forms";
import { beam, cream, finish, ink, red, silver, steel } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-gantry",
  title: "Track Start Gantry",
  summary: "Twin steel pylons carry a lattice bridge, finish chequers and independent start lenses.",
  tags: ["racing", "circuit", "signal"],
  parameters: { span: num("Clear span", 18, 12, 30, 1, "size", "m"), color: col("Pylon livery", red) },
  build(a, v) {
    const s = new Shape(),
      half = val(v, "span") / 2,
      color = str(v, "color"),
      pier = half + 0.72;
    for (const x of [-pier, pier]) {
      s.bevelBox(x, 0.29, 0, 1.44, 0.58, 1.75, 0.1, "#aba99d", true);
      s.taper(x, 0, 1.16, 1.35, 0.58, x, 0, 1.14, 1.33, 0.94, cream, true);
      s.taper(x, 0, 1.14, 1.33, 0.94, x, 0, 1.03, 1.23, 2.55, color, true);
      s.taper(x, 0, 1.03, 1.23, 2.55, x, 0, 0.77, 1.03, 6.8, cream, true);
      for (const z of [-0.48, 0.48]) s.box(x, 4.93, z, 0.36, 3.25, 0.22, steel);
      s.bevelBox(x, 6.42, 0, 1.16, 1.56, 1.38, 0.12, color);
    }
    for (const z of [-0.5, 0.5]) {
      for (const y of [5.82, 7.0]) s.box(0, y, z, 2 * pier, 0.15, 0.15, steel);
      const bays = Math.ceil(pier / 1.15);
      for (let i = 0; i < bays; i++) {
        const x = -pier + (2 * pier * i) / bays,
          end = x + (2 * pier) / bays;
        beam(s, [x, 5.87, z], [(x + end) / 2, 6.93, z], 0.073, silver);
        beam(s, [(x + end) / 2, 6.93, z], [end, 5.87, z], 0.073, silver);
      }
      const w = pier * 1.85,
        cells = Math.round(w / 0.32),
        tile = w / cells;
      s.box(0, 6.95, z, w, 2 * tile + 0.1, 0.19, cream);
      for (let i = 0; i < cells; i++)
        for (let j = 0; j < 2; j++)
          if ((i + j) % 2 === 0)
            s.panel(
              (i + 0.5) * tile - w / 2,
              6.95 + (j - 0.5) * tile,
              z + Math.sign(z) * 0.098,
              z > 0 ? "+z" : "-z",
              tile,
              tile,
              ink,
            );
    }
    const ties = Math.ceil(pier / 1.8);
    for (let i = 0; i <= ties; i++) s.box(((2 * i) / ties - 1) * pier, 6.98, 0, 0.14, 0.13, 1.09, silver);
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.96;
      s.box(x, 6.2, 0.6, 0.13, 1.15, 0.17, steel);
      s.bevelBox(x, 5.67, 0.72, 0.86, 1.1, 0.49, 0.09, ink);
      roundel(s, x, 5.64, 0.97, 0.345, 12, steel, 1, ink, 0.065);
      s.box(x, 6.12, 1.03, 0.76, 0.08, 0.45, steel);
      const lens = new Shape();
      roundel(lens, x, 5.64, 1.04, 0.272, 14, "#ffffff", 1, "#ffffff", 0.025);
      const m = a.light(a.root, lens, "#ff392c")!;
      m.name = "lamp-" + i;
      a.parts[m.name] = m;
    }
    finish(a, s);
  },
});
