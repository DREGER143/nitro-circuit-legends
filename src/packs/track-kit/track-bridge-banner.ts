import { Shape, defineAsset, num, val } from "./_shared/modeling";
import { cream, decal, finish, steel } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-bridge-banner",
  title: "Track Bridge Banner",
  summary: "Covered spectator crossing on braced steel towers with double-sided racing banners.",
  tags: ["racing", "circuit", "bridge"],
  parameters: {
    span: num("Clear span", 26, 14, 44, 0.01, "size", "m"),
    clearance: num("Clear height", 9, 8, 19, 0.01, "size", "m"),
  },
  build(a, v) {
    const s = new Shape(),
      w = val(v, "span") / 2,
      h = val(v, "clearance");
    for (const side of [-1, 1]) {
      const x = side * (w + 1.65);
      s.box(x, -0.15, 0, 3.3, 1.7, 4.5, "#acaaa1");
      for (const z of [-1.8, 1.8]) {
        for (const dx of [-1.29, 1.29]) s.box(x + dx, h / 2, z, 0.48, h, 0.52, steel);
        for (let j = 0; j < 3; j++)
          for (const dir of [-1, 1]) {
            s.beam([x - dir * 1.3, (j * h) / 3, z], [x + dir * 1.3, ((j + 1) * h) / 3, z], 0.19, "#729194");
          }
      }
    }
    s.box(0, h + 0.29, 0, 2 * w + 6.6, 0.58, 4.35, steel);
    s.box(0, h + 3.96, 0, 2 * w + 7.25, 0.36, 5.1, cream);
    for (const side of [-1, 1]) {
      const z = side * 2.05,
        width = 2 * w + 6.4;
      s.box(0, h + 1.25, z, width, 1.44, 0.19, "#126574");
      for (let j = 0; j <= 10; j++) {
        const x = (j / 10 - 0.5) * width;
        s.beam([x, h + 1.8, z], [x, h + 3.86, z], 0.17, steel);
        if (j < 10) s.beam([x, h + 1.95, z], [x + width / 10, h + 3.76, z], 0.13, "#648285");
      }
      for (const sign of [-1, 1])
        for (let j = 0; j < 3; j++) {
          const x = sign * (w * 0.45 + j * 1.5);
          decal(
            s,
            [
              [x - 0.55, h + 0.65],
              [x + 0.25, h + 0.65],
              [x + 1.0, h + 1.85],
              [x + 0.2, h + 1.85],
            ],
            z + side * 0.12,
            side,
            j === 0 ? "#efb848" : cream,
          );
        }
    }
    finish(a, s);
  },
});
