// Clip a painted convex face in texel space. Carry its local position through each cut.
export type Point = [number, number, number];
type Vertex = [number, number, number, number, number];
export interface Grid {
  width: number;
  height: number;
  keys: Uint16Array;
}
export interface Buffers {
  positions: number[];
  normals: number[];
  colors: number[];
}
export interface Finish {
  buffer: Buffers;
  color: Point;
}
type Resolve = (key: number, point: readonly number[]) => Finish | undefined;

function clip(points: Vertex[], axis: 3 | 4, edge: number, sign: number) {
  const out: Vertex[] = [];
  let a = points[points.length - 1];
  for (const b of points) {
    const da = (a[axis] - edge) * sign,
      db = (b[axis] - edge) * sign;
    if (da * db < 0) {
      const t = da / (da - db);
      out.push([a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t,
        a[3]+(b[3]-a[3])*t, a[4]+(b[4]-a[4])*t]);
    }
    if (db >= 0) out.push(b);
    a = b;
  }
  return out;
}

function emit(polygon: (Vertex | Point)[], outward: Point, resolve: Resolve, key: number) {
  if (polygon.length < 3) return;
  const finish = resolve(key, polygon[0]);
  if (!finish) return;
  const { buffer, color } = finish;
  const a = polygon[0];
  for (let i = 2; i < polygon.length; i++) {
    let b = polygon[i - 1],
      c = polygon[i];
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2];
    const vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    let length = Math.hypot(nx, ny, nz);
    if (length < 1e-7) continue;
    if (nx * outward[0] + ny * outward[1] + nz * outward[2] < 0) {
      [b, c] = [c, b];
      length = -length;
    }
    for (const p of [a, b, c]) {
      buffer.positions.push(p[0], p[1], p[2]);
      buffer.normals.push(nx / length, ny / length, nz / length);
      buffer.colors.push(color[0], color[1], color[2]);
    }
  }
}

export function bakeFace(
  points: Point[],
  uv: [number, number][],
  outward: Point,
  grid: Grid,
  resolve: Resolve,
  solid?: number
) {
  if (solid !== undefined) {
    emit(points, outward, resolve, solid);
    return;
  }
  const face = points.map((p, i): Vertex => [p[0], p[1], p[2], uv[i][0], uv[i][1]]);
  const u0 = Math.floor(Math.min(...uv.map((p) => p[0]))),
    u1 = Math.floor(Math.max(...uv.map((p) => p[0])));
  const v0 = Math.floor(Math.min(...uv.map((p) => p[1]))),
    v1 = Math.floor(Math.max(...uv.map((p) => p[1])));
  const width = u1 - u0 + 1;
  const used = new Uint8Array(width * (v1 - v0 + 1));
  const index = (x: number, y: number) => (y - v0) * width + x - u0;
  const inside = u0 >= 0 && v0 >= 0 && u1 < grid.width && v1 < grid.height;
  const sample = inside ? (x: number, y: number) => grid.keys[y * grid.width + x] :
    (x: number, y: number) => grid.keys[Math.max(0, Math.min(y, grid.height-1)) * grid.width +
      Math.max(0, Math.min(x, grid.width-1))];
  for (let y = v0; y <= v1; y++)
    for (let x = u0; x <= u1; x++) {
      if (used[index(x, y)]) continue;
      const key = sample(x, y);
      let right = x + 1,
        top = y + 1;
      while (right <= u1 && !used[index(right, y)] && sample(right, y) === key) right++;
      extend: while (top <= v1) {
        for (let u = x; u < right; u++) if (used[index(u, top)] || sample(u, top) !== key) break extend;
        top++;
      }
      for (let v = y; v < top; v++) used.fill(1, index(x, v), index(right, v));
      let poly = face;
      if (x > u0) poly = clip(poly, 3, x, 1);
      if (right <= u1) poly = clip(poly, 3, right, -1);
      if (y > v0) poly = clip(poly, 4, y, 1);
      if (top <= v1) poly = clip(poly, 4, top, -1);
      emit(poly, outward, resolve, key);
    }
}

// A small printed panel can have its own texel pitch across several sloping faces.
export function bakePanel(points: Point[], uv: [number,number][], normal: Point, grid: Grid, resolve: Resolve) {
  let polygon = points.map((p,i): Vertex => [...p,...uv[i]]);
  for (const [axis,edge,sign] of [[3,0,1],[3,grid.width,-1],[4,0,1],[4,grid.height,-1]] as const) {
    polygon = clip(polygon,axis,edge,sign);
    if (polygon.length < 3) return;
  }
  bakeFace(polygon.map(p => [p[0],p[1],p[2]]), polygon.map(p => [
    Math.max(0,Math.min(grid.width-0.00001,p[3])), Math.max(0,Math.min(grid.height-0.00001,p[4]))
  ]), normal, grid, resolve);
}
