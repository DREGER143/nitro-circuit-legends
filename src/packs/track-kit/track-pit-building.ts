import { Shape, SEED, col, defineAsset, flag, num, random, str, val } from "./_shared/modeling";
import { mix } from "./_shared/forms";
import { beam, cream, decal, finish, guardrail, ink, red, silver, steel } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-pit-building",
  title: "Track Pit Building",
  summary: "Working pit lane with recessed service stalls, a spectators’ terrace and panoramic race control.",
  tags: ["racing", "pit", "circuit"],
  parameters: { snow: flag("Snow cover", false), length: num("Length", 80, 40, 140, 1, "size", "m"), accent: col("Team accent", red), apron: flag("Marked pit apron", false), seed: SEED },
  build(a, v) {
    const s = new Shape(),
      l = val(v, "length"),
      c = str(v, "accent"),
      rand = random(val(v, "seed")),
      left = -l / 2,
      right = l / 2;
    const control = Math.min(16, l * 0.25),
      end = right - control,
      cx = right - control / 2;
    const n = Math.round((end - left) / 5.5),
      bay = (end - left) / n,
      wall = "#d5cec0",
      glass = "#40778a";
    if (v.apron) {
      // Service bays run flush with the garage slab, with a marked circulation lane.
      s.box(0, 0.045, 7.25, l, 0.11, 6.1, "#777a76", true);
      s.box(0, 0.106, 9.05, l - 0.24, 0.012, 0.14, cream);
      for (let i = 0; i < n; i++) {
        const x = left + i * bay + 0.21;
        s.box(x, 0.105, 6.35, 0.13, 0.012, 3.95, "#eac472");
        s.box(x + 0.63, 0.105, 8.27, 1.35, 0.012, 0.13, "#eac472");
      }
    }
    s.box(0, 0.11, 0, l, 0.22, 8.4, "#bab5a6", true);
    s.box(0, 1.95, -3.13, l, 3.8, 0.7, steel);
    s.box(0, 3.86, -0.18, l, 0.36, 7.6, wall);
    s.box(0, 3.76, 3.68, l, 0.32, 0.4, ink);
    for (let i = 0; i < n; i++) {
      const x = left + bay * (i + 0.5),
        opening = bay - 0.78;
      s.box(x - bay / 2 + 0.23, 1.92, -0.12, 0.46, 3.6, 7.28, wall);
      for (const sign of [-1, 1]) s.box(x + sign * (opening / 2 + 0.09), 1.85, 3.5, 0.19, 3.36, 0.22, c);
      s.box(x, 3.45, 3.48, opening + 0.36, 0.22, 0.28, c);
      const open = i % 4 === 1 || (i % 4 !== 0 && rand() < 0.3),
        doorH = open ? 0.75 : 3.12,
        top = 3.38;
      s.box(x, top - doorH / 2, 3.28, opening, doorH, 0.13, open ? silver : "#85949b");
      for (let j = 1; j < doorH / 0.31; j++) s.panel(x, top - j * 0.31, 3.351, "+z", opening - 0.12, 0.035, steel);
      if (open) {
        s.box(x, 0.235, 1.3, opening + 0.15, 0.035, 4.31, "#646762");
        s.box(x, 1.82, 0.44, opening + 0.3, 3.23, 0.26, "#34434b");
        s.box(x, 1.9, 0.64, opening - 0.42, 1.5, 0.12, "#49555b");
        s.box(x, 0.68, 0.94, opening - 0.6, 0.86, 0.85, c);
        s.box(x, 1.14, 0.94, opening - 0.48, 0.12, 0.98, cream);
        for (let j = -2; j < 3; j++) {
          const tx = x + j * opening * 0.14;
          s.box(tx, 1.84 + (j % 2) * 0.1, 0.73, 0.08, 0.47, 0.12, silver);
          s.box(tx, 2.06 + (j % 2) * 0.1, 0.73, 0.19, 0.09, 0.12, cream);
        }
      } else s.box(x, 0.64, 3.38, 0.65, 0.09, 0.11, ink);
      if (i % 3 !== 2) {
        const banner = i % 3 === 0 ? c : "#386277";
        s.box(x, 4.26, 3.47, bay - 0.26, 0.57, 0.13, banner);
        for (let j = 0; j < 3; j++) {
          const xx = x - opening * 0.37 + j * 0.4;
          decal(
            s,
            [
              [xx, 4.02],
              [xx + 0.19, 4.02],
              [xx + 0.65, 4.49],
              [xx + 0.46, 4.49],
            ],
            3.55,
            1,
            cream,
          );
        }
      }
    }
    // Roof access housings and ventilation grilles break up the long, low roofline.
    for (let k = 0; k < Math.max(1, Math.round(n / 4)); k++) {
      const x = left + (k + 0.66) * bay * 3.4;
      s.bevelBox(x, 4.42, -1.24, bay * 1.23, 0.8, 1.82, 0.12, "#b7bab1");
      for (let j = 0; j < 5; j++) s.box(x + (j - 2) * bay * 0.192, 4.53, -0.315, bay * 0.12, 0.35, 0.048, steel);
    }
    guardrail(s, left + 0.25, end, 4.04, 3.0);
    guardrail(s, left + 0.25, end, 4.04, -3.62);
    s.box(cx, 2.1, 0, control, 3.9, 7.12, wall);
    s.box(cx, 4.82, -0.09, control - 0.46, 1.65, 6.9, cream);
    s.bevelBox(cx, 5.73, 0, control + 0.25, 0.3, 7.48, 0.09, c);
    s.taper(cx, 0, control - 0.6, 6.38, 5.84, cx, 0, control - 0.12, 7.02, 7.66, glass);
    for (let j = 0; j <= 5; j++) {
      const x = cx + (control - 0.6) * (j / 5 - 0.5);
      beam(s, [x, 5.83, 3.2], [cx + (x - cx) * 1.032, 7.64, 3.52], 0.072, cream);
    }
    for (const dir of [-1, 1])
      for (const z of [-2.1, 0, 2.1])
        beam(
          s,
          [cx + (dir * (control - 0.6)) / 2, 5.84, z],
          [cx + (dir * (control - 0.12)) / 2, 7.66, z * 1.1],
          0.07,
          silver,
        );
    s.bevelBox(cx, 7.77, 0, control + 1.0, 0.32, 7.85, 0.1, ink);
    s.box(cx, 7.98, 0, control + 0.38, 0.14, 7.4, cream);
    for (let i = 0; i < 3; i++) {
      const x = cx + (i - 1) * control * 0.27;
      s.box(x, 4.78, 3.41, control * 0.23, 0.74, 0.12, steel);
      s.box(x, 1.73, 3.59, control * 0.22, 2.68, 0.12, mix(glass, ink, 0.3));
    }
    for (let i = 0; i < 2; i++) {
      const x = cx + (i - 0.5) * 2.7;
      s.bevelBox(x, 8.28, -1.75, 1.9, 0.58, 1.27, 0.1, silver);
      for (let j = 0; j < 4; j++) s.box(x + (j - 1.5) * 0.33, 8.58, -1.75, 0.16, 0.035, 0.87, steel);
    }
    beam(s, [cx + control * 0.35, 8.05, -2], [cx + control * 0.35, 10.15, -2], 0.07);
    if (v.snow) {
      s.bevelBox(cx, 8.13, 0, control + 0.65, 0.26, 7.65, 0.1, "#f1f6f9");
      for (let i = 0; i < n; i++) {
        const x = left + (i + 0.5) * bay;
        s.blob(x, 4.04, -2, bay * 0.56, 0.46, 1.8, "#e3eff5", i);
      }
    }
    finish(a, s);
  },
});
