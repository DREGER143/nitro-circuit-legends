// A kart-width rostrum and a separate open, two-handled gold cup.
import { defineAsset, sel, type V, trim, ivory } from "./_shared/modeling";
import { digit } from "./_shared/numbers";
export const { info, create } = defineAsset(
  "race-podium",
  "Podium and Trophy",
  "Three grid places or a gold winner's cup.",
  { kind: sel("Kind", ["podium", "trophy"]) },
  (a, v) => {
    const p = a.fixed;
    if (v.kind === "podium") {
      for (const [x, h, n, accent] of [
        [0, 1.15, 1, "#f6b337"],
        [-2.66, 0.83, 2, "#bfccd7"],
        [2.66, 0.63, 3, "#cb8960"],
      ] as const) {
        p.hull(
          [
            [-1.25, x, 1.23, 0, h - 0.07],
            [-1.15, x, 1.3, 0, h - 0.07],
            [1.15, x, 1.3, 0, h - 0.07],
            [1.25, x, 1.22, 0, h - 0.07],
          ],
          "#354151",
          false,
        );
        p.box([x, h - 0.062, 0], [2.6, 0.094, 2.52], accent);
        p.box([x, h - 0.013, 0], [2.54, 0.026, 2.46], "#465566");
        const z = 1.252,
          mid = h * 0.46;
        digit(p, n, [x, mid, z], Math.min(0.57, h * 0.7), ivory);
        for (const s of [-1, 1]) {
          for (let j = 0; j < 3; j++) {
            const edge = x + s * (0.7 + j * 0.12);
            const pts: V[] = [
              [edge - 0.055, mid - 0.08, z],
              [edge + 0.014, mid - 0.08, z],
              [edge + 0.09, mid + 0.08, z],
              [edge + 0.021, mid + 0.08, z],
            ];
            p.face(pts, accent);
          }
        }
      }
    } else {
      const gold = "#eaae3b",
        light = "#ffda72",
        shade = "#a86621";
      p.turn(
        [0, 0, 0],
        [0, 1, 0],
        [
          [0, 0.113, trim],
          [0.035, 0.113, "#50545b"],
          [0.062, 0.099, trim],
          [0.07, 0.097, trim],
        ],
        12,
      );
      p.turn(
        [0, 0, 0],
        [0, 1, 0],
        [
          [0.069, 0.079, shade],
          [0.081, 0.081, light],
          [0.11, 0.038, gold],
          [0.18, 0.025, shade],
          [0.208, 0.048, light],
          [0.216, 0.065, shade],
          [0.244, 0.086, gold],
          [0.316, 0.125, gold],
          [0.409, 0.143, gold],
          [0.43, 0.147, light],
          [0.45, 0.147, light],
          [0.45, 0.132, shade],
          [0.424, 0.132, shade],
          [0.31, 0.109, gold],
          [0.251, 0.054, shade],
        ],
        16,
      );
      for (const s of [-1, 1]) {
        const points: V[] = [
          [s * 0.13, 0.398, 0],
          [s * 0.183, 0.406, 0],
          [s * 0.198, 0.386, 0],
          [s * 0.187, 0.344, 0],
          [s * 0.158, 0.312, 0],
          [s * 0.103, 0.286, 0],
        ];
        const rings = points.map(([x, y, z], i) => {
          const prev = points[Math.max(i - 1, 0)],
            next = points[Math.min(i + 1, points.length - 1)];
          const dx = next[0] - prev[0],
            dy = next[1] - prev[1],
            d = Math.hypot(dx, dy);
          return Array.from({ length: 6 }, (_, j) => {
            const t = (j * Math.PI) / 3;
            return [
              x + (dy / d) * 0.015 * Math.cos(t),
              y - (dx / d) * 0.015 * Math.cos(t),
              z + 0.015 * Math.sin(t),
            ] as V;
          });
        });
        p.shell(rings, () => light);
      }
    }
  },
);
