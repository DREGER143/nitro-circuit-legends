import { Shape, type Vec3 } from "./modeling";

/** Extruded annular sector in the XY plane, viewed from either direction of travel. */
export function rim(
  s: Shape,
  y: number,
  z: number,
  radius: number,
  width: number,
  depth: number,
  color: string,
  segments: number,
  from = 0,
  to = Math.PI * 2,
) {
  function corner(i: number, inset: number, face: number): Vec3 {
    const a = from + ((to - from) * i) / segments;
    return [Math.cos(a) * (radius - inset), y + Math.sin(a) * (radius - inset), z + (face * depth) / 2];
  }
  for (let i = 0; i < segments; i++) {
    const face = (j: number) => [corner(j, 0, -1), corner(j, 0, 1), corner(j, width, 1), corner(j, width, -1)];
    const a = face(i),
      b = face(i + 1);
    const mid = corner(i + 0.5, width / 2, 0);
    for (let k = 0; k < 4; k++) s.quad(a[k], b[k], b[(k + 1) % 4], a[(k + 1) % 4], mid, color);
    if (to - from < Math.PI * 2) {
      if (!i) s.quad(a[0], a[1], a[2], a[3], mid, color);
      if (i === segments - 1) s.quad(b[0], b[1], b[2], b[3], mid, color);
    }
  }
}
