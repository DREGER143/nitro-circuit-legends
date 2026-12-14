import { Shape, defineAsset, random, type Vec3 } from "./_shared/modeling";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-dust-devil",
  title: "Track Dust Devil",
  summary: "Broken spirals of airborne ochre sand, narrowing to a wind-scoured foot.",
  tags: ["racing", "canyon", "weather"],
  parameters: {},
  build(a) {
    const sand = new Shape(), rand = random(67);
    const tones = ["#f0be90", "#f3d3a0", "#dda77e", "#f3c693"];
    const centre = (height: number) => 0.09 * height + 0.34 * Math.sin(height * 0.47);
    const at = (height: number, radius: number, angle: number): Vec3 =>
      [centre(height) + Math.cos(angle) * radius, height, Math.sin(angle) * radius];
    // Gaps between tapered strokes let the terrain show through the vortex.
    for (let ring = 0; ring < 8; ring++) {
      for (let stroke = 0; stroke < 3; stroke++) {
        const start = ring * 1.29 + stroke * 2.09 + rand() * 0.45;
        const sweep = 1.22 + rand() * 0.66, base = ring * 1.44 + stroke * 0.36;
        const point = (j: number, top: boolean) => {
          const u = j / 4, h = base + u * (0.78 + ring * 0.09);
          const r = 0.52 + h * 0.29 + 0.19 * Math.sin(start + 5 * u);
          const width = top ? Math.sin(u * Math.PI) * (0.16 + ring * 0.041) : 0;
          return at(h + width, r + width * 0.4, start + u * sweep);
        };
        for (let j = 0; j < 4; j++) {
          const p = point(j, false), q = point(j + 1, false), u = point(j + 1, true), v = point(j, true);
          const angle = start + (j + 0.5) * sweep / 4;
          for (const r of [0, 9]) sand.quad(p, q, u, v, at(base, r, angle), tones[(ring + stroke) % 4]);
        }
      }
    }
    // Small wind-borne clumps break the strands into a veil. Bias lighting upward to evoke scattering in sand.
    for (let j = 0; j < 50; j++) {
      const h = 11.8 * rand() ** 1.45, angle = h * 1.63 + rand() * 3.8;
      const [x, y, z] = at(h, (0.36 + h * 0.3) * (0.62 + 0.66 * rand()), angle);
      const r = (0.085 + rand() * 0.09) * (1 + h * 0.045), inside: Vec3 = [x, y, z];
      const points: Vec3[] = [[x - r, y, z], [x + r, y, z], [x, y - r, z + r], [x, y + r, z - r * 0.4]];
      for (const [i, k, m] of [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]]) {
        sand.tri(points[i], points[k], points[m], inside, tones[j % 4]);
      }
    }
    for (let j = 0; j < sand.normals.length; j += 3) {
      const x = sand.normals[j] * 0.35, y = 0.92 + sand.normals[j + 1] * 0.17, z = sand.normals[j + 2] * 0.35;
      const length = Math.hypot(x, y, z);
      sand.normals[j] = x / length;
      sand.normals[j + 1] = y / length;
      sand.normals[j + 2] = z / length;
    }
    finish(a, sand, a.part("vortex"));
  },
});
