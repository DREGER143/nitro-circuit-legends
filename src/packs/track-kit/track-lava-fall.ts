import { Shape, defineAsset, type Vec3 } from "./_shared/modeling";
import { triFlat } from "./_shared/forms";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-lava-fall", title: "Caldera Spillway", summary: "A stepped basalt escarpment split by an incandescent lava cascade.",
  tags: ["volcano", "landmark"], parameters: {},
  build(a) {
    const rock = new Shape(), lava = new Shape();
    // Cross-sections from the buried headrace to the apron, looking uphill along -Z.
    const profile = [[-110, 24, 16], [-68, 34, 11], [-40, 34, 5], [-23, 32, 2], [-10, 34, 0], [-5, 32, -1],
      [-1, 17, -2], [5, 16, -3], [9, 14, -2], [13, 3, 0], [21, -1, 4], [30, -4, 6], [44, -13, 4], [52, -23, 3]];
    const widths = [-1, -0.68, -0.34, 0, 0.37, 0.71, 1];
    for (let j = 1; j < profile.length; j++) {
      const bank = (row: number, k: number): Vec3 => {
        const [z, h, x] = profile[row], u = widths[k];
        return [x + 29 * u, h - (Math.max(0, h) + 8) * u * u - 3 * Math.abs(u), z - 4 * u * u];
      };
      for (let k = 0; k + 1 < widths.length; k++) {
        const p = bank(j - 1, k), q = bank(j - 1, k + 1), r = bank(j, k + 1), s = bank(j, k);
        const inside: Vec3 = [0, -30, -30], tone = ["#392f38", "#514049", "#533b38", "#624239", "#493941"][(j * 2 + k) % 5];
        rock.tri(p, q, r, inside, tone);
        rock.tri(p, r, s, inside, tone);
      }
      // Bury the flanks deep into the drawn slope on both sides of the apron.
      for (const k of [0, widths.length - 1]) {
        const p = bank(j - 1, k), q = bank(j, k);
        rock.quad(p, q, [q[0], -35, q[2]], [p[0], -35, p[2]], [0, -30, 0], "#493740");
      }
      const stripe = (row: number, offset: number): Vec3 => {
        const [z, h, x] = profile[row], w = z > 8 ? 1.45 : z < -20 ? 0.65 : 0.87;
        const stream = offset * w * (1 + 0.18 * Math.sin(1.7 * row + offset * 0.31));
        return [x + stream, h + 0.48, z + 0.34];
      };
      const edges = [-5, -4.5, -3.3, -2.2, -1.8, -0.5, 1, 1.4, 2.6, 3.4, 4.6], colors = ["#a83321", "#e8561c", "#ff9e37", "#ffcc62", "#ff8e27", "#e85319", "#ff9734", "#ffc65a", "#ed6021", "#ff9f39", "#aa3522"];
      for (let k = 1; k < edges.length; k++) {
        const p = stripe(j - 1, edges[k - 1]), q = stripe(j - 1, edges[k]);
        const r = stripe(j, edges[k]), s = stripe(j, edges[k - 1]);
        const inside: Vec3 = [0, -30, -30];
        const tone = (row: number, lane: number) => lane === 0 || lane === edges.length - 1
          ? colors[lane] : colors[Math.max(1, Math.min(colors.length - 2, lane + Math.round(1.7 * Math.sin(row * 1.1 + lane * 0.7))))];
        triFlat(lava, p, q, r, inside, tone(j - 1, k - 1), tone(j - 1, k), tone(j, k));
        triFlat(lava, p, r, s, inside, tone(j - 1, k - 1), tone(j, k), tone(j, k - 1));
      }
    }
    finish(a, rock);
    a.unlit(a.root, lava);
  },
});
