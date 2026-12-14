import { Shape, defineAsset, num, val } from "./_shared/modeling";

export const { info, create } = defineAsset({
  id: "track-light-gate",
  title: "Track Light Gate",
  summary: "Faceted luminous ribs with clipped shoulders and a warm signal across the crown.",
  tags: ["racing", "neon", "tunnel"],
  parameters: {
    span: num("Clear span", 26, 14, 44, 0.01, "size", "m"),
    clearance: num("Clear height", 9, 8, 19, 0.01, "size", "m"),
  },
  build(a, v) {
    const s = new Shape(),
      w = val(v, "span") / 2 + 0.44,
      h = val(v, "clearance");
    for (const sign of [-1, 1]) {
      const x = sign * w,
        knee = sign * w * 0.74;
      s.box(x, h / 2 - 0.6, 0, 0.8, h + 1.2, 0.88, "#4098ac");
      for (const z of [-0.46, 0.46]) s.box(x, h * 0.61, z, 0.35, h * 0.78, 0.08, "#76fff1");
      s.beam([x, h, 0], [knee, h + 3.4, 0], 0.68, "#76fff1");
      s.beam([knee, h + 3.4, 0], [sign * 1.45, h + 3.4, 0], 0.46, "#ad8cff");
    }
    s.box(0, h + 3.4, 0, 2.9, 0.65, 0.69, "#ff78a2");
    a.unlit(a.root, s);
  },
});
