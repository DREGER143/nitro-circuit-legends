import { Shape, defineAsset, type Vec3 } from "./_shared/modeling";
import { finish } from "./_shared/track";

export const { info, create } = defineAsset({
  id: "track-gull-flock",
  title: "Track Harbour Gulls",
  summary: "Seven banking gulls in a loose echelon, with swept wings and dark primaries.",
  tags: ["racing", "coast", "wildlife"],
  parameters: {},
  build(a) {
    const birds = new Shape();
    for (const [x, z, size] of [[0, 0, 1.2], [-3, -2, 1], [3.6, -2.5, 1.1], [6, -4.2, 1], [-5.5, -4.8, 1.15], [-9, -6.3, 1], [9.3, -7, 0.9]]) {
      const at = (dx: number, y: number, dz: number): Vec3 => [x + dx * size, y * size, z + dz * size];
      birds.tube(at(0, 0, -0.66), at(0, 0.02, 0.56), 0.045, 0.17, 5, "#e5ded0");
      birds.tube(at(0, 0.02, 0.55), at(0, 0, 0.86), 0.15, 0.02, 5, "#d8a043");
      for (const side of [-1, 1]) {
        const breast = at(0, 0, 0.28), tail = at(0, 0, -0.46);
        const wrist = at(side * 0.92, 0.55, 0.18), elbow = at(side * 1.02, 0.42, -0.29);
        const tip = at(side * 1.88, 0.68, -0.47);
        for (const face of [-1, 1]) {
          const inside = at(0, face * 8, 0);
          birds.quad(breast, wrist, elbow, tail, inside, face > 0 ? "#c6bea8" : "#fff9e4");
          birds.tri(wrist, tip, elbow, inside, "#435061");
        }
      }
    }
    finish(a, birds, a.part("flock"));
  },
});
