import { Shape, defineAsset } from "./_shared/modeling";
import { beam, finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-light-mast",
  title: "Track Light Mast",
  summary: "Raked circuit floodlight with a cantilevered yoke and four luminous lamp heads.",
  tags: ["racing", "neon", "lighting"],
  parameters: {},
  build(a) {
    const s = new Shape(),
      g = new Shape();
    s.box(0, 0.32, 0, 1.1, 0.85, 1.25, "#677486");
    s.tube([0, 0.6, 0], [0, 10.8, 0], 0.33, 0.17, 6, "#798b9b");
    beam(s, [0, 10.6, 0], [0, 12.2, 2.5], 0.17, "#7c8b9e");
    beam(s, [0, 9.6, 0], [0, 11.9, 2.05], 0.1, "#546375");
    s.box(0, 12.18, 2.45, 3.75, 0.2, 0.3, "#8394a7");
    for (const x of [-1.38, -0.46, 0.46, 1.38]) {
      s.box(x, 12.02, 2.59, 0.88, 0.6, 0.62, "#4a5870");
      g.box(x, 11.9, 2.78, 0.73, 0.4, 0.38, "#e5faff");
    }
    finish(a, s);
    a.unlit(a.root, g);
  },
});
