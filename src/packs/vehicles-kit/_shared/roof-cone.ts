// A moulded vanilla scoop and wafer cone mounted upright on the ice-cream van's roof joint.
import type { Shape, Vec3 } from "./modeling";
import type { Lod } from "./design";

export function roofCone(shape: Shape, height: number, z: number, lod: Lod) {
  const sides = lod === "far" ? 4 : lod === "mid" ? 6 : 10;
  const ring = (radius: number, y: number): Vec3[] => Array.from({ length: sides }, (_, i) => {
    const angle = Math.PI * (i * 2 + 1) / sides;
    return [Math.cos(angle) * radius, height + y, z + Math.sin(angle) * radius];
  });
  const inside: Vec3 = [0, height + 0.4, z];
  const tip: Vec3 = [0, height - 0.045, z];
  const crown: Vec3 = [0, height + 0.84, z];
  const rim = ring(0.275, 0.48);
  const scoop = ring(0.326, 0.60);
  const upper = ring(0.218, 0.786);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    shape.tri(tip, rim[i], rim[j], inside, i % 2 ? "#c68b49" : "#dea863");
    shape.quad(rim[i], scoop[i], scoop[j], rim[j], inside, "#eddcb7");
    if (lod === "far") shape.tri(scoop[i], crown, scoop[j], inside, "#ffefd2");
    else {
      shape.quad(scoop[i], upper[i], upper[j], scoop[j], inside, "#fff0cc");
      shape.tri(upper[i], crown, upper[j], inside, "#fff5da");
    }
  }
}
