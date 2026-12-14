import { Shape, defineAsset, num, val } from "./_shared/modeling";
import { rim } from "./_shared/wheel";

export const { info, create } = defineAsset({
  id: "track-holo-ring",
  title: "Track Holo Ring",
  summary: "A split orbital dial with luminous ticks, a cyan inner rim and a magenta outer crown.",
  tags: ["racing", "neon", "landmark"],
  parameters: {
    span: num("Clear span", 26, 14, 44, 0.01, "size", "m"),
    clearance: num("Clear height", 9, 8, 19, 0.01, "size", "m"),
  },
  build(a, v) {
    const s = new Shape(),
      w = val(v, "span") / 2,
      h = val(v, "clearance");
    const inner = Math.hypot(w, h),
      start = -Math.atan2(h, w),
      end = Math.PI - start;
    rim(s, h, 0, inner + 1.0, 1.0, 1.2, "#36648b", 30, start, end);
    for (const face of [-0.64, 0.64]) rim(s, h, face, inner + 0.56, 0.56, 0.1, "#65fff2", 26, start, end);
    for (let j = 0; j < 8; j++) {
      const step = (end - start) / 8,
        a0 = start + j * step + 0.03;
      rim(s, h, 0, inner + 2.15, 0.52, 0.72, j % 4 < 2 ? "#ff5898" : "#88bfff", 3, a0, a0 + step - 0.07);
    }
    for (let j = 0; j <= 20; j++) {
      const angle = start + ((end - start) * j) / 20;
      const r = inner + 1.65,
        long = j % 5 === 0 ? 1.95 : 0.85;
      s.beam(
        [r * Math.cos(angle), h + r * Math.sin(angle), 0],
        [(r + long) * Math.cos(angle), h + (r + long) * Math.sin(angle), 0],
        j % 5 === 0 ? 0.55 : 0.25,
        "#fff0be",
      );
    }
    for (const sign of [-1, 1]) s.box(sign * (w + 1), -0.04, 0, 2, 1.8, 2.7, "#58819b");
    a.unlit(a.root, s);
  },
});
