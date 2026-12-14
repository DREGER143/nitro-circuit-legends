// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/wheel.ts.
import type { Point } from "./baker";

type Emit = (points: Point[], inside: Point, color: string) => void;
const recess = "#2d3439";
// Each face has a lip, a recessed web and a hub. Offset webs lean into the wheel.
const faces: Record<string, [number, number, number, number, number]> = {
  // facets, bright sectors per repeat, repeat, hub radius, web twist in facets
  turbine: [15, 2, 3, 0.19, 1.35],
  star: [15, 1, 3, 0.19, 0],
  mesh: [16, 1, 2, 0.34, 1.4],
  disc: [12, 1, 1, 0.15, 0],
  dish: [15, 1, 1, 0.34, 0],
  spoke: [16, 1, 2, 0.13, 0],
  steel: [15, 2, 3, 0.32, 0],
  cover: [15, 4, 5, 0.4, 0.75],
  chrome: [15, 2, 3, 0.22, 0.6],
  wire: [18, 1, 2, 0.1, 0.38],
  cast: [12, 2, 4, 0.25, -0.7],
  utility: [12, 2, 3, 0.36, 0],
  vented: [16, 3, 4, 0.29, 1.2]
};
// The traffic shell fills the wheel wells. Keep the lower tread, a continuous
// dark sidewall and one unbroken hub so spoke sectors cannot alias at distance.
export function trafficHub(radius: number, width: number, side: number, rim: string, emit: Emit) {
  const outer: Point[] = Array.from({ length: 8 }, (_, i) => {
    const a = i * Math.PI / 4;
    return [side * width * 0.5, -radius * Math.cos(a), radius * Math.sin(a)];
  });
  const origin: Point = [0, 0, 0];
  emit(outer, origin, "#272d30");
  for (const i of [7, 0]) {
    const a = outer[i], b = outer[(i + 1) % 8];
    emit([a, b, [-b[0], b[1], b[2]], [-a[0], a[1], a[2]]], origin, "#1c2225");
  }
  const h = radius * 0.36, x = side * (width * 0.5 + 0.003);
  emit([[x, -h, -h], [x, h, -h], [x, h, h], [x, -h, h]], origin, rim);
}

export function wheelFaces(
  radius: number,
  width: number,
  side: number,
  emit: Emit,
  rims = "#dee4e3",
  segments = 10,
  style = "star",
  detail: "near" | "mid" | "far" = "near",
  compact = false,
  whitewall = false,
  rimScale = 1
) {
  const [count, bright, repeat, hub, twist] = faces[style] ?? faces.star;
  const n = detail === "near" ? count : segments;
  const ring = (depth: number, r: number, i: number): Point => {
    const a = Math.PI + (2 * Math.PI * i) / n;
    const size = radius * r * (r < 1 ? rimScale : 1);
    return [width * depth * side, size * Math.cos(a), size * Math.sin(a)];
  };
  const origin: Point = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const quad = (x: number, r: number, xx: number, rr: number, color: string, offset = 0, start = 0) =>
      emit(
        [ring(x, r, i + start), ring(x, r, i + 1 + start), ring(xx, rr, i + 1 + offset), ring(xx, rr, i + offset)],
        origin,
        color
      );
    const sector = i % repeat < bright ? rims : recess;
    const shoulder = detail === "near" ? 0.37 : 0.48;
    if (detail === "far" && compact && i > 0 && i < n-1) {
      emit([ring(0.5, 1, i), ring(0.5, 1, i + 1), ring(style === "utility" ? 0.56 : 0.508, 0, 0)], origin, recess);
      continue;
    }
    if (detail !== "far" || (!compact && (i === 0 || i === n - 1))) quad(-0.5, 1, shoulder, 1, "#181d20");
    const outerRim = whitewall && detail !== "far" ? 0.83 : 0.70;
    quad(shoulder, 1, 0.5, outerRim, detail === "far" ? "#51575a" : "#363b40");
    if (detail !== "near") {
      if (whitewall && detail === "mid")
        quad(0.5, outerRim, 0.507, 0.61, "#f3e9d0");
      const radius = whitewall && detail === "mid" ? 0.61 : outerRim;
      emit([ring(0.507, radius, i), ring(0.507, radius, i + 1), ring(style === "utility" ? 0.56 : 0.508, 0, 0)],
        origin, sector);
      continue;
    }
    quad(0.5, whitewall ? 0.83 : 0.7, 0.508, 0.61, whitewall ? "#fff2d8" : "#c1c9c9");
    const depth = style === "dish" ? 0.3 : style === "utility" ? 0.56 : 0.508;
    if (style === "mesh") {
      quad(0.508, 0.61, depth, 0.425, sector, 0.85);
      quad(depth, 0.425, depth, hub, i % 2 ? rims : recess, 0, 0.85);
    } else quad(0.508, 0.61, depth, hub, sector, twist);
    const hubColor =
      style === "disc" || style === "cover" ? rims : style === "utility" ? "#60696d" : "#c4cecf";
    const phase = style === "mesh" ? 0 : twist;
    emit([ring(depth, hub, i + phase), ring(depth, hub, i + 1 + phase), ring(depth, 0, 0)], origin, hubColor);
    if (!compact) emit([ring(-0.5, 1, i), ring(-0.5, 1, i + 1), ring(-0.5, 0, 0)], origin, "#222629");
  }
}
