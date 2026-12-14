import { Shape, type Assembly, type Vec3 } from "./modeling";
import { mix } from "./forms";

export const steel = "#324854",
  silver = "#a9b9b8",
  cream = "#f2ead8",
  ink = "#202c37",
  red = "#d73c37";
export const choose = <T>(list: readonly T[], rand: () => number): T => list[Math.floor(rand() * list.length)];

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

export type Point2 = readonly [number, number];
/** Convex end profile extruded along X. Points are (depth, height). */
export function extrusion(s: Shape, x: number, width: number, profile: Point2[], color: string): void {
  const mid: Vec3 = [
    x,
    profile.reduce((v, p) => v + p[1], 0) / profile.length,
    profile.reduce((v, p) => v + p[0], 0) / profile.length,
  ];
  const ends = [-1, 1].map((side) => profile.map(([z, y]): Vec3 => [x + (side * width) / 2, y, z]));
  for (const face of ends)
    for (let i = 1; i < face.length - 1; i++) s.tri(face[0], face[i], face[i + 1], mid, color);
  for (let i = 0; i < profile.length; i++) {
    const j = (i + 1) % profile.length;
    s.quad(ends[0][i], ends[1][i], ends[1][j], ends[0][j], mid, color);
  }
}

/** Flat filled decal on either side of an XY sheet. */
export function decal(s: Shape, xy: Point2[], z: number, facing: number, color: string): void {
  const points = xy.map(([x, y]): Vec3 => [x, y, z]);
  const inside: Vec3 = [points[0][0], points[0][1], z - facing];
  for (let i = 1; i < points.length - 1; i++) s.tri(points[0], points[i], points[i + 1], inside, color);
}

/** Tensioned fabric with a fly-end taper, a contrasting hoist and a return fold. */
export function pennant(
  s: Shape,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color: string,
  phase = 0,
): void {
  const rails = [0, 0.2, 0.56, 0.79, 1].map((u, i) => {
    const depth = z + Math.sin(u * 7 + phase) * w * 0.21 * u;
    const high = y - h * (u * 0.18 + Math.sin(u * 5) * 0.07);
    return [
      [x + w * u, high, depth],
      [x + w * u, high - h * (1 - u * 0.52), depth + 0.035 * w * u],
    ] as [Vec3, Vec3];
  });
  for (let i = 0; i < rails.length - 1; i++)
    for (const side of [-1, 1])
      s.quad(
        rails[i][0],
        rails[i + 1][0],
        rails[i + 1][1],
        rails[i][1],
        [x, y, z + side * w],
        i === 0 ? mix(color, cream, 0.5) : i === 2 ? mix(color, ink, 0.12) : color,
      );
}

export function guardrail(s: Shape, a: number, b: number, y: number, z: number, spacing = 2.4): void {
  const n = Math.ceil((b - a) / spacing);
  for (let i = 0; i <= n; i++) s.box(a + ((b - a) * i) / n, y + 0.48, z, 0.08, 0.96, 0.08, silver);
  for (const h of [0.44, 0.96]) s.box((a + b) / 2, y + h, z, b - a + 0.1, 0.075, 0.085, steel);
}
