import { Shape, defineAsset, type Vec3 } from "./_shared/modeling";
import { mix, rotateFrom, triFlat } from "./_shared/forms";
import { finish } from "./_shared/track";
export const { info, create } = defineAsset({
  id: "track-item-box",
  title: "Track Item Box",
  summary: "Opaque prismatic shell with four pierced compass stars and a separately pulseable inner crystal.",
  tags: ["racing", "pickup", "item"],
  parameters: {},
  build(a) {
    const s = new Shape(),
      core = new Shape(),
      r = 0.65,
      b = 0.53;
    const hues = ["#12a9bb", "#3e75df", "#9957cb", "#f06c89", "#fcca69", "#54cab0"];
    const inside: Vec3 = [0, 0, 0];
    // Six inset faces and the twelve planes between their cut edges form a closed bevel.
    for (let f = 0; f < 6; f++) {
      const mark = s.mark(),
        base = hues[f],
        other = hues[(f + 1) % 6],
        ry = f < 4 ? (f * Math.PI) / 2 : 0,
        rx = f === 4 ? -Math.PI / 2 : f === 5 ? Math.PI / 2 : 0;
      const contour = (i: number, extent: number): Vec3 => {
        const t = (i * Math.PI) / 4,
          cs = Math.cos(t),
          sn = Math.sin(t),
          m = Math.max(Math.abs(cs), Math.abs(sn));
        return [(cs * extent) / m, (sn * extent) / m, r];
      };
      const radial = (i: number, rad: number, depth: number): Vec3 => [
        Math.cos((i * Math.PI) / 4) * rad,
        Math.sin((i * Math.PI) / 4) * rad,
        depth,
      ];
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8,
          A = contour(i, b),
          B = contour(j, b);
        const radius = (k: number) => (f < 4 ? (k % 2 ? 0.215 : 0.41) : 0.26);
        const C = radial(j, radius(j), r - 0.012),
          D = radial(i, radius(i), r - 0.012);
        const tone = mix(base, other, i / 8),
          edge = mix(tone, "#c0fcfd", 0.48);
        triFlat(s, A, B, C, inside, edge, tone, base);
        triFlat(s, A, C, D, inside, edge, base, tone);
        const E = radial(i, 0.135, r - 0.025),
          F = radial(j, 0.135, r - 0.025);
        s.quad(D, C, F, E, inside, f < 4 ? "#fff8df" : edge);
        s.quad(
          E,
          F,
          radial(j, 0.144, r - 0.09),
          radial(i, 0.144, r - 0.09),
          [0, 0, r - 0.04],
          mix(base, "#283652", 0.3),
        );
      }
      rotateFrom(s, mark, rx, ry, 0);
    }
    for (let axis = 0; axis < 3; axis++)
      for (const u of [-1, 1])
        for (const v of [-1, 1]) {
          const p = (t: number, d: number, e: number): Vec3 =>
            axis === 0 ? [t, d * u, e * v] : axis === 1 ? [e * v, t, d * u] : [d * u, e * v, t];
          s.quad(p(-b, r, b), p(b, r, b), p(b, b, r), p(-b, b, r), inside, mix(hues[axis], hues[axis + 3], 0.5));
        }
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        for (const z of [-1, 1])
          s.tri([x * r, y * b, z * b], [x * b, y * r, z * b], [x * b, y * b, z * r], inside, "#b6eae1");
    // This enclosed inner volume fills the sightline through all six ports at oblique angles.
    core.bevelBox(0, 0, 0, 1.045, 1.045, 1.045, 0.13, "#ffffff");
    const m = a.light(a.root, core, "#41f9ea")!;
    m.name = "core";
    a.parts.core = m;
    finish(a, s);
  },
});
