import { Shape, defineAsset, sel, str, type Vec3 } from "./_shared/modeling";
import { clump, lathe } from "./_shared/forms";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-steam-vent", title: "Sulphur Fumarole", summary: "A sulphur-stained throat with three wind-bent puffs of vapour.",
  tags: ["volcano", "vent"], parameters: { kind: sel("Vent", "fumarole", ["fumarole", "cinder cone"]) },
  build(a, v) {
    const s = new Shape();
    const cone = str(v, "kind") === "cinder cone";
    if (cone) {
      const hot = new Shape(), n = 14;
      const ring = (i: number, radius: number, h: number): Vec3 => {
        const t = (i % n) * 2 * Math.PI / n, ripple = Math.sin(3 * t) * 0.09 + Math.sin(5 * t) * 0.055;
        return [radius * (1 + ripple) * Math.cos(t) + 0.16 * h, 1.65 * h + (h > 0 ? Math.sin(3 * t + 1) * 0.85 : 0),
          radius * (0.86 + ripple) * Math.sin(t)];
      };
      // Broken shelves across the flank catch the light. Narrow gaps between
      // clinker plates carry a branching tongue of lava from the crater lip.
      const beds = [[16, -4], [10.8, 3.4], [8.2, 5.5], [8.35, 5.85], [5.3, 9.25], [3.4, 13]];
      const ash = ["#513d47", "#715451", "#9b6953", "#513b46", "#775451"];
      const seams = [0.43, 0.25, 0.71, 0.73, 0.38, 0.55];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const edge = (p: Vec3, q: Vec3, t: number): Vec3 => [
          p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + 0.10, p[2] + (q[2] - p[2]) * t];
        for (let k = 0; k + 1 < beds.length; k++) {
          const [r, y] = beds[k], [rr, yy] = beds[k + 1];
          const a = ring(i, r, y), b = ring(j, r, y), c = ring(j, rr, yy), d = ring(i, rr, yy);
          const tone = i % 3 === 1 && k !== 2 ? "#493642" : ash[k];
          s.quad(a, b, c, d, [0, 4, 0], tone);
          if ((i + 1) % 4) continue;
          const u = seams[k], v = seams[k + 1], width = 0.045 + 0.014 * k;
          hot.quad(edge(a, b, u-width), edge(a, b, u+width), edge(d, c, v+width), edge(d, c, v-width),
            [0, 4, 0], k > 2 ? "#ff883d" : "#d45436");
        }
        hot.quad(ring(i, 3.4, 13), ring(j, 3.4, 13), ring(j, 2.6, 12.7), ring(i, 2.6, 12.7), [0, 8, 0], "#ffb547");
      }
      a.unlit(a.root, hot);
    } else lathe(s, 0, 0, [[-1.5, 2.6, "#382d30"], [0.25, 2.2, "#735241"], [1.55, 1.32, "#ad8960"], [1.42, 0.83, "#978058"], [0.6, 0.68, "#453736"]], 9, "#715644", true, false);
    const steam = a.part("steam");
    for (let k = 0; k < 3; k++) {
      const p = new Shape(), w = (0.7 + k * 0.27) * (cone ? 1.9 : 1);
      clump(p, 0, 0, 0, w, w * 0.95, w * 1.16, "#81797d", "#aaa8a7", "#c9c6bf", 6, k);
      if (cone) {
        clump(p, w * 0.82, w * 0.22, w * 0.32, w * 0.9, w * 0.75, w, "#857c82", "#aaa4ab", "#c0b9bc", 6, k + 1);
        clump(p, -w * 0.85, w * 0.38, 0, w, w * 0.84, w * 0.83, "#81777b", "#aca6a7", "#c4bab5", 6, k + 2);
      }
      a.lit(a.part("wisp-" + k, steam, (cone ? 2 : 0) + k * 0.48, (cone ? 13 * 1.65 : 1.7) + 1.7 * k, 0), p);
    }
    finish(a, s);
  },
});
