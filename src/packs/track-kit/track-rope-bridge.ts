import { Shape, defineAsset, num, val, type Vec3 } from "./_shared/modeling";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-rope-bridge",
  title: "Track Rope Bridge",
  summary: "Sagging timber planks and knotted hand ropes between two sandstone needles.",
  tags: ["racing", "canyon", "bridge"],
  parameters: {
    span: num("Clear span", 26, 16, 44, 0.01, "size", "m"),
    clearance: num("Clear height", 10, 8, 19, 0.01, "size", "m"),
  },
  build(a, v) {
    const s = new Shape(),
      w = val(v, "span") / 2,
      h = val(v, "clearance"),
      reach = w + 2.6;
    const sag = (x: number) => h + 0.35 + 3.85 * (x / reach) ** 2;
    for (const sign of [-1, 1]) {
      const x = sign * reach,
        colors = ["#a35f46", "#d78c5f", "#b66a49", "#e1aa79", "#b46d4e", "#df9564"];
      const levels = [
        [-2, 2.6],
        [h * 0.34, 2.55],
        [h * 0.45, 2.15],
        [h * 0.68, 1.9],
        [h * 0.74, 2.3],
        [h + 3.4, 1.75],
        [h + 4.25, 2.15],
      ];
      const faces = levels.map(([y, r], layer) =>
        Array.from({ length: 8 }, (_, k): Vec3 => {
          const angle = (k * Math.PI) / 4 + 0.14 * sign,
            rough = 0.91 + 0.08 * Math.sin(3 * k + sign);
          const lean = Math.sin(layer * 0.74 + sign) * 0.32;
          return [
            x + lean + r * rough * Math.cos(angle),
            y + 0.27 * Math.sin(angle + layer * 0.57),
            r * rough * Math.sin(angle) + 0.16 * Math.sin(layer),
          ];
        }),
      );
      for (let j = 0; j < faces.length - 1; j++)
        for (let k = 0; k < 8; k++) {
          const n = (k + 1) % 8;
          s.quad(faces[j][k], faces[j][n], faces[j + 1][n], faces[j + 1][k], [x, h / 2, 0], colors[j]);
        }
      const cap = faces[faces.length - 1];
      for (let k = 1; k < cap.length - 1; k++) s.tri(cap[0], cap[k], cap[k + 1], [x, h, 0], "#deae7e");
      for (const z of [-1.22, 1.22]) s.beam([x, h + 3.6, z], [x, h + 6.95, z], 0.37, "#644b38");
    }
    const n = Math.ceil((2 * reach) / 0.88);
    for (let j = 0; j < n; j++) {
      const x = ((2 * (j + 0.5)) / n - 1) * reach;
      s.box(
        x,
        sag(x),
        0,
        (2 * reach) / n - 0.04,
        0.29,
        2.8 + 0.12 * Math.cos(j),
        ["#a27452", "#c0976e", "#b1825c"][j % 3],
      );
    }
    for (const z of [-1.22, 1.22])
      for (let j = 0; j < 14; j++) {
        const x = ((2 * j) / 14 - 1) * reach,
          next = x + (2 * reach) / 14;
        for (const y of [-0.17, 2.4])
          s.beam([x, sag(x) + y, z], [next, sag(next) + y, z], y < 0 ? 0.26 : 0.17, "#664832");
        s.beam([x, sag(x), z], [x, sag(x) + 2.43, z], 0.14, "#e1be8e");
      }
    finish(a, s);
  },
});
