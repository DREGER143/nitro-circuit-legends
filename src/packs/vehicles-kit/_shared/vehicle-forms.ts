// Wheel profiles adapted from City Kit vehicle-forms.ts.
import { Color } from "three";
import type { Shape, Vec3 } from "./modeling";

const scratch = new Color();

function vertex(shape: Shape, point: Vec3, normal: Vec3) {
  shape.positions.push(point[0], point[1], point[2]);
  shape.normals.push(normal[0], normal[1], normal[2]);
  shape.colors.push(scratch.r, scratch.g, scratch.b);
}
function push(shape: Shape, first: Vec3, second: Vec3, third: Vec3, a: Vec3, b: Vec3, c: Vec3): void {
  const ux = second[0] - first[0],
    uy = second[1] - first[1],
    uz = second[2] - first[2],
    vx = third[0] - first[0],
    vy = third[1] - first[1],
    vz = third[2] - first[2];
  const gx = uy * vz - uz * vy,
    gy = uz * vx - ux * vz,
    gz = ux * vy - uy * vx;
  if (Math.hypot(gx, gy, gz) < 1e-10) return;
  const flip = gx * a[0] + gy * a[1] + gz * a[2] < 0;
  vertex(shape, first, a);
  vertex(shape, flip ? third : second, flip ? c : b);
  vertex(shape, flip ? second : third, flip ? b : c);
}

/**
 * Revolves a profile of (x, radius, colour) points about the X axis through (cx, cy, cz). Normals are smooth
 * around the axis and sharp between profile segments. `outward` (1 or -1) mirrors the profile along X.
 */
export function lathe(
  shape: Shape,
  cx: number,
  cy: number,
  cz: number,
  profile: ReadonlyArray<readonly [number, number, string]>,
  segments: number,
  outward = 1
): void {
  for (let profileIndex = 0; profileIndex < profile.length - 1; profileIndex++) {
    const startPoint = profile[profileIndex],
      endPoint = profile[profileIndex + 1];
    const ax = startPoint[0] * outward,
      bx = endPoint[0] * outward;
    let nx = -(endPoint[1] - startPoint[1]) * outward,
      nr = (bx - ax) * outward;
    const length = Math.hypot(nx, nr);
    if (length < 1e-9) continue;
    nx /= length;
    nr /= length;
    scratch.set(startPoint[2]);
    for (let i = 0; i < segments; i++) {
      const t0 = (i / segments) * Math.PI * 2,
        t1 = ((i + 1) / segments) * Math.PI * 2;
      const c0 = Math.cos(t0),
        s0 = Math.sin(t0),
        c1 = Math.cos(t1),
        s1 = Math.sin(t1);
      const a0: Vec3 = [cx + ax, cy + startPoint[1] * c0, cz + startPoint[1] * s0],
        a1: Vec3 = [cx + ax, cy + startPoint[1] * c1, cz + startPoint[1] * s1];
      const b0: Vec3 = [cx + bx, cy + endPoint[1] * c0, cz + endPoint[1] * s0],
        b1: Vec3 = [cx + bx, cy + endPoint[1] * c1, cz + endPoint[1] * s1];
      const n0: Vec3 = [nx, nr * c0, nr * s0],
        n1: Vec3 = [nx, nr * c1, nr * s1];
      push(shape, a0, a1, b1, n0, n1, n1);
      push(shape, a0, b1, b0, n0, n1, n0);
    }
  }
}
