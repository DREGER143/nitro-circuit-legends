// Recover the glazed bays from a painted side. The gaps between the spans are solid pillars.
import type { Point } from "./baker";

export function paneBays(positions: number[], start: number, side: boolean): Point[][] {
  const axis = side ? 2 : 0;
  const triangles: { left: number; right: number; points: Point[] }[] = [];
  for (let i = start; i < positions.length; i += 9) {
    const points = [i, i + 3, i + 6].map((k) => positions.slice(k, k + 3) as Point);
    triangles.push({
      left: Math.min(...points.map((p) => p[axis])),
      right: Math.max(...points.map((p) => p[axis])),
      points
    });
  }
  triangles.sort((a, b) => a.left - b.left);
  const bays: typeof triangles = [];
  for (const triangle of triangles) {
    const bay = bays[bays.length - 1];
    if (!bay || triangle.left > bay.right + 0.00001) bays.push(triangle);
    else {
      bay.right = Math.max(bay.right, triangle.right);
      bay.points.push(...triangle.points);
    }
  }
  return bays.map(({ left, right, points }) => {
    const heights = points.map((p) => p[1]),
      bottom = Math.min(...heights),
      top = Math.max(...heights);
    return [
      [left, bottom],
      [right, bottom],
      [right, top],
      [left, top]
    ].map(([u, h]) =>
      points.reduce((best, p) =>
        Math.hypot(p[axis] - u, p[1] - h) < Math.hypot(best[axis] - u, best[1] - h) ? p : best
      )
    );
  });
}
