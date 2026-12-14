import { Shape, SEED, defineAsset, num, random, sel, str, val } from "./_shared/modeling";
import { lathe } from "./_shared/forms";
import { cream, finish, pennant, red, silver, steel } from "./_shared/track";
export const { info, create } = defineAsset({
  id: "track-flag-row",
  title: "Track Flag Row",
  summary: "Wind-filled club pennants on collared aluminium masts.",
  tags: ["racing", "flags", "circuit"],
  parameters: {
    fixture: sel("Fixture", "flags", ["flags", "floodlight"]),
    count: num("Poles", 5, 2, 8, 1),
    colors: sel("Palette", "club", ["club", "coast", "sunset", "alpine"]),
    seed: SEED,
  },
  build(a, v) {
    const s = new Shape(),
      n = Math.round(val(v, "count")),
      rand = random(val(v, "seed"));
    if (str(v, "fixture") === "floodlight") {
      s.box(0, 0.16, 0, 0.85, 0.32, 0.85, "#aaa99d");
      lathe(s, 0, 0, [[0.32, 0.17], [9, 0.09]], 6, silver);
      s.box(0, 8.76, 0.38, 0.14, 0.16, 0.84, steel);
      s.box(0, 9.02, 0.81, 1.95, 0.59, 0.32, steel);
      for (const x of [-0.46, 0.46]) s.panel(x, 9.02, 0.975, "+z", 0.82, 0.42, cream);
      finish(a, s);
      return;
    }
    const cloth = new Shape();
    const palettes: Record<string, string[]> = {
      club: [red, "#126777", "#e5a933", red],
      coast: ["#36899a", "#e5b155", "#526c9a"],
      alpine: ["#cc3946", "#ecf5fa", "#43778d"],
      sunset: ["#d45436", "#924462", "#e5ad49"],
    };
    const colors = palettes[str(v, "colors")],
      offset = Math.floor(rand() * colors.length);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 3.35 - 0.78,
        h = 5.3 + rand() * 0.3;
      lathe(
        s,
        x,
        0,
        [
          [0, 0.24, steel],
          [0.14, 0.24, steel],
          [0.22, 0.12, silver],
          [0.35, 0.12, silver],
        ],
        5,
        silver,
        true,
        false,
      );
      s.tube([x, 0.3, 0], [x, h, 0], 0.08, 0.052, 5, silver, false);
      lathe(
        s,
        x,
        0,
        [
          [h - 0.03, 0.073],
          [h + 0.065, 0.07],
          [h + 0.12, 0.01],
        ],
        4,
        cream,
        true,
        false,
      );
      pennant(cloth, x, h - 0.15, 0, 1.65 + rand() * 0.3, 0.97, colors[(i + offset) % colors.length], rand() * 0.9);
    }
    finish(a, s);
    finish(a, cloth, a.part("flag"));
  },
});
