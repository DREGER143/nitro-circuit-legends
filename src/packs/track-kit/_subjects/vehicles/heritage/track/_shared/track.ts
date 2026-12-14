import { Shape, type Assembly, type Vec3 } from "./modeling";

const steel = "#324854";
export const cream = "#f2ead8";

/** Sun-warmed upward faces and cool ambient shade, baked into the shared lit draw. */
export function finish(assembly: Assembly, shape: Shape, parent = assembly.root): void {
  for (let i = 0; i < shape.colors.length; i += 3) {
    const ny = shape.normals[i + 1];
    const light = ny < -0.35 ? 0.67 : ny > 0.45 ? 1.06 : 0.92;
    shape.colors[i] *= light;
    shape.colors[i + 1] *= light;
    shape.colors[i + 2] *= ny > 0.45 ? light * 0.96 : light;
  }
  assembly.lit(parent, shape);
}

export function beam(s: Shape, a: Vec3, b: Vec3, radius: number, color = steel): void {
  s.tube(a, b, radius, radius, 4, color);
}
