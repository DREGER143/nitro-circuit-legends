// Independent bolt-on pieces for regular cars. Position the local origin on the mounting surface.
import { defineAsset, sel, num, paint, trim } from "./_shared/modeling";
import { rearWing } from "./_shared/kart-frame";
export const { info, create } = defineAsset(
  "race-trim",
  "Race Trim",
  "Rear spoiler, front splitter or roof fin for a road car.",
  {
    paint: { type: "color", label: "Enamel", default: "#314955", affects: "material" },
    secondary: { type: "color", label: "Edge", default: "#d5a355", affects: "geometry" },
    part: sel("Part", ["wing", "splitter", "roofFin"]), width: num("Width (m)", 1.55, 0.12, 2.4, 0.01) },
  (a, v) => {
    const p = a.fixed,
      w = Number(v.width), edge = String(v.secondary);
    if (v.part === "wing") rearWing(p, w, 0.29, 0, edge);
    if (v.part === "splitter") {
      p.hull(
        [
          [-0.17, 0, w * 0.49, 0, 0.045],
          [0.075, 0, w * 0.5, 0.009, 0.062],
          [0.19, 0, w * 0.44, 0.018, 0.059],
          [0.235, 0, w * 0.394, 0.024, 0.043],
        ],
        paint,
        true, trim,
      );
      p.hull([[0.199, 0, w * 0.426, 0.032, 0.054], [0.24, 0, w * 0.393, 0.03, 0.043]], edge, true);
      for (const s of [-1, 1]) {
        p.hull(
          [
            [-0.155, s * w * 0.46, w * 0.015, 0.045, 0.129],
            [-0.105, s * w * 0.46, w * 0.022, 0.04, 0.16],
            [0.09, s * w * 0.464, w * 0.019, 0.045, 0.072],
          ],
          edge,
          true, trim,
        );
        p.box([s * w * 0.29, 0.059, 0.075], [w * 0.075, 0.022, 0.055], "#849393");
      }
    }
    if (v.part === "roofFin") {
      // Width is the fin's footprint; its length and height scale with it.
      p.hull([[-w * 0.97, 0, w * 0.33, 0, w * 0.1],
        [-w * 0.68, 0, w * 0.55, 0, w * 0.14], [w * 0.81, 0, w * 0.29, 0, w * 0.1],
        [w * 0.99, 0, w * 0.1, 0, w * 0.05]], trim);
      p.hull(
        [
          [-w * 0.86, 0, w * 0.24, w * 0.07, w * 0.88],
          [-w * 0.76, 0, w * 0.39, w * 0.06, w * 0.96],
          [-w * 0.55, 0, w * 0.5, 0, w * 0.88],
          [w * 0.88, 0, w * 0.16, 0, w * 0.1],
        ],
        paint,
        true,
        trim,
      );
      p.hull([[-w * 0.82, 0, w * 0.16, w * 0.86, w * 0.93],
        [-w * 0.74, 0, w * 0.24, w * 0.89, w * 0.98],
        [w * 0.72, 0, w * 0.095, w * 0.12, w * 0.2]], edge);
    }
  },
  (v) => ({ width: v.part === "roofFin" ? 0.22 : 1.55 }),
);
