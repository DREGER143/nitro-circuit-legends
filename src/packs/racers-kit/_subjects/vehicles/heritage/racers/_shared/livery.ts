// Clip markings in panel coordinates, then lift them along the actual triangle normal.
// Shared edges of planar polygons can be drawn as one face, also at far detail.
import { Vector3 } from "three";
import type { Part, Section, V } from "./modeling";

type Vertex = { point: Vector3; u: number; v: number; z: number };
export type Livery = { scheme: string; accent: string; rear: number };

function cut(poly: Vertex[], axis: "u" | "v" | "z", edge: number, sign: number) {
  const result: Vertex[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[(i + poly.length - 1) % poly.length],
      b = poly[i];
    const da = sign * (a[axis] - edge),
      db = sign * (b[axis] - edge);
    if (da * db < 0) {
      const t = da / (da - db);
      result.push({
        point: a.point.clone().lerp(b.point, t),
        u: a.u + (b.u - a.u) * t,
        v: a.v + (b.v - a.v) * t,
        z: a.z + (b.z - a.z) * t,
      });
    }
    if (db >= 0) result.push(b);
  }
  return result;
}

export function markHull(
  part: Part,
  rings: V[][],
  stations: Section[],
  livery: Livery,
  painted: (side: number) => boolean,
) {
  const { scheme, accent } = livery;
  const stripe = scheme === "stripe";
  part.node.updateWorldMatrix(true, false);
  const origin = new Vector3().setFromMatrixPosition(part.node.matrixWorld);
  const split = Math.abs(stations[0][1] + origin.x) > 0.05;
  const bands = stripe
    ? split
      ? [[-0.32, 0.32]]
      : [
          [-0.56, -0.19],
          [0.19, 0.56],
        ]
    : scheme === "band"
      ? [[0.44, 0.83]]
      : [[-Infinity, livery.rear]];
  const axis = stripe ? "u" : scheme === "band" ? "v" : "z";
  const vertices = rings.map((ring, j) => {
    const [, x, w, b, t] = stations[j];
    return ring.map(([px, py, pz]) => ({
      point: new Vector3(px, py, pz),
      u: (px - x) / w,
      v: (py - b) / (t - b),
      z: pz + origin.z,
    }));
  });
  function panel(face: Vertex[]) {
    const [a, b, c] = face.map((v) => v.point);
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if (n.y < -0.55 || (stripe && Math.abs(n.z) < 0.5 && n.y < 0.5)) return;
    // A tapered chamfer can twist. Follow the same triangle fan as the base hull.
    if (face.slice(3).some((v) => Math.abs(n.dot(v.point.clone().sub(a))) > 1e-7)) {
      for (let i = 1; i < face.length - 1; i++) panel([face[0], face[i], face[i + 1]]);
      return;
    }
    for (const [low, high] of bands) {
      const clipped = cut(Number.isFinite(low) ? cut(face, axis, low, 1) : face, axis, high, -1);
      if (clipped.length < 3) continue;
      const points = clipped.map((v) => v.point.clone().addScaledVector(n, 0.004));
      // A clipping plane through a bevel vertex can leave a zero-area sliver.
      for (let i = 1; i < points.length - 1; i++) {
        if (
          points[i]
            .clone()
            .sub(points[0])
            .cross(points[i + 1].clone().sub(points[0]))
            .lengthSq() > 1e-16
        )
          part.face(
            [points[0], points[i], points[i + 1]].map((v) => v.toArray() as V),
            accent,
          );
      }
    }
  }
  panel([...vertices[0]].reverse());
  panel(vertices[vertices.length - 1]);
  for (let j = 1; j < vertices.length; j++) {
    const a = vertices[j - 1],
      b = vertices[j];
    for (let i = 0; i < a.length; i++) {
      if (!painted(i)) continue;
      const k = (i + 1) % a.length;
      panel([a[i], a[k], b[k], b[i]]);
    }
  }
}
