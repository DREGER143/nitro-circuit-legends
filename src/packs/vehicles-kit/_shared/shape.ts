// Build and merge flat-shaded vertex-colour primitives in vehicle-local metres.
import { BufferAttribute, BufferGeometry, Color } from "three";

export type Vec3 = readonly [number, number, number];
const pigments = new Map<string, Color>();

/** Collects flat-shaded coloured triangles. Every primitive winds its faces away from an inside point. */
export class Shape {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];

  /** The number of vertices so far: pass it to `gradeY`, `shadeFrom` or `transformFrom` to treat what follows. */
  mark(): number {
    return this.positions.length / 3;
  }

  /**
   * Baked shade: multiplies the colour of every vertex added since `from` by a factor that goes from `f0` at
   * height `y0` to `f1` at `y1` (clamped outside). Walls darker at their foot, bodies darker underneath.
   */
  gradeY(from: number, y0: number, y1: number, f0: number, f1: number): this {
    for (let i = from * 3; i < this.positions.length; i += 3) {
      const fraction = Math.min(1, Math.max(0, (this.positions[i + 1] - y0) / (y1 - y0 || 1)));
      const multiplier = f0 + (f1 - f0) * fraction;
      this.colors[i] *= multiplier;
      this.colors[i + 1] *= multiplier;
      this.colors[i + 2] *= multiplier;
    }
    return this;
  }

  /** Baked shade by a function of the vertex position: `factor(x, y, z)` multiplies the colour. */
  shadeFrom(from: number, factor: (x: number, y: number, z: number) => number): this {
    for (let i = from * 3; i < this.positions.length; i += 3) {
      const multiplier = factor(this.positions[i], this.positions[i + 1], this.positions[i + 2]);
      this.colors[i] *= multiplier;
      this.colors[i + 1] *= multiplier;
      this.colors[i + 2] *= multiplier;
    }
    return this;
  }

  /** Moves every vertex added since `from` (and turns its normal): `yaw` about Y, then the offset. */
  transformFrom(from: number, dx: number, dy: number, dz: number, yaw = 0): this {
    const cosine = Math.cos(yaw),
      sine = Math.sin(yaw);
    for (let i = from * 3; i < this.positions.length; i += 3) {
      const x = this.positions[i],
        z = this.positions[i + 2];
      this.positions[i] = x * cosine + z * sine + dx;
      this.positions[i + 1] += dy;
      this.positions[i + 2] = -x * sine + z * cosine + dz;
      const nx = this.normals[i],
        nz = this.normals[i + 2];
      this.normals[i] = nx * cosine + nz * sine;
      this.normals[i + 2] = -nx * sine + nz * cosine;
    }
    return this;
  }

  /**
   * A box with every edge bevelled by `bevel`: the form that catches light. Vertical edges and the top rim are
   * chamfered; with `open` the bottom face and bottom chamfer are left out (it sits on something).
   */
  bevelBox(
    cx: number,
    cy: number,
    cz: number,
    width: number,
    height: number,
    depth: number,
    bevel: number,
    color: string,
    open = false
  ): this {
    const bevelSize = Math.max(
      0,
      Math.min(bevel, width / 2 - 1e-4, height / 2 - 1e-4, depth / 2 - 1e-4)
    );
    if (bevelSize <= 1e-4) return this.box(cx, cy, cz, width, height, depth, color, open);
    const inside: Vec3 = [cx, cy, cz];
    const ring = (inset: number, y: number): Vec3[] => {
      const x = width / 2 - inset,
        z = depth / 2 - inset,
        k = bevelSize; // octagon: the corner is cut by k
      return [
        [-x + k, y, -z],
        [x - k, y, -z],
        [x, y, -z + k],
        [x, y, z - k],
        [x - k, y, z],
        [-x + k, y, z],
        [-x, y, z - k],
        [-x, y, -z + k]
      ].map((p) => [cx + p[0], cy + p[1], cz + p[2]] as Vec3);
    };
    const rings: Vec3[][] = open
      ? [ring(0, -height / 2), ring(0, height / 2 - bevelSize), ring(bevelSize, height / 2)]
      : [
          ring(bevelSize, -height / 2),
          ring(0, -height / 2 + bevelSize),
          ring(0, height / 2 - bevelSize),
          ring(bevelSize, height / 2)
        ];
    for (let ringIndex = 0; ringIndex < rings.length - 1; ringIndex++)
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        this.quad(
          rings[ringIndex][i],
          rings[ringIndex][j],
          rings[ringIndex + 1][j],
          rings[ringIndex + 1][i],
          inside,
          color
        );
      }
    const top = rings[rings.length - 1];
    for (let i = 1; i < 7; i++) this.tri(top[0], top[i], top[i + 1], inside, color);
    if (!open) {
      const bottom = rings[0];
      for (let i = 1; i < 7; i++) this.tri(bottom[0], bottom[i], bottom[i + 1], inside, color);
    }
    return this;
  }

  get triangles(): number {
    return this.positions.length / 9;
  }
  get empty(): boolean {
    return this.positions.length === 0;
  }

  /** One triangle whose normal points away from `inside`. */
  tri(first: Vec3, second: Vec3, third: Vec3, inside: Vec3, color: string): this {
    let ux = second[0] - first[0],
      uy = second[1] - first[1],
      uz = second[2] - first[2];
    let vx = third[0] - first[0],
      vy = third[1] - first[1],
      vz = third[2] - first[2];
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-9) return this;
    nx /= length;
    ny /= length;
    nz /= length;
    let next = second,
      last = third;
    if (nx * (first[0] - inside[0]) + ny * (first[1] - inside[1]) + nz * (first[2] - inside[2]) < 0) {
      next = third;
      last = second;
      nx = -nx;
      ny = -ny;
      nz = -nz;
      ux = vx;
      uy = vy;
      uz = vz;
    }
    let pigment = pigments.get(color);
    if (!pigment) {
      pigment = new Color(color);
      if (pigments.size >= 256) pigments.clear();
      pigments.set(color, pigment);
    }
    for (const point of [first, next, last]) {
      this.positions.push(point[0], point[1], point[2]);
      this.normals.push(nx, ny, nz);
      this.colors.push(pigment.r, pigment.g, pigment.b);
    }
    return this;
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, inside: Vec3, color: string): this {
    return this.tri(a, b, c, inside, color).tri(a, c, d, inside, color);
  }

  /** Axis-aligned box centred at (cx, cy, cz). `open` leaves the bottom face out (it sits on something). */
  box(
    cx: number,
    cy: number,
    cz: number,
    width: number,
    height: number,
    depth: number,
    color: string,
    open = false
  ): this {
    return this.taper(
      cx,
      cz,
      width,
      depth,
      cy - height / 2,
      cx,
      cz,
      width,
      depth,
      cy + height / 2,
      color,
      open
    );
  }

  /** A box whose top rectangle differs from its bottom rectangle: wedges, chamfers, pitched and tapered forms. */
  taper(
    bx: number,
    bz: number,
    bw: number,
    bd: number,
    y0: number,
    tx: number,
    tz: number,
    tw: number,
    td: number,
    y1: number,
    color: string,
    open = false
  ): this {
    const inside: Vec3 = [(bx + tx) / 2, (y0 + y1) / 2, (bz + tz) / 2];
    const bottomCorners: Vec3[] = [
      [bx - bw / 2, y0, bz - bd / 2],
      [bx + bw / 2, y0, bz - bd / 2],
      [bx + bw / 2, y0, bz + bd / 2],
      [bx - bw / 2, y0, bz + bd / 2]
    ];
    const topCorners: Vec3[] = [
      [tx - tw / 2, y1, tz - td / 2],
      [tx + tw / 2, y1, tz - td / 2],
      [tx + tw / 2, y1, tz + td / 2],
      [tx - tw / 2, y1, tz + td / 2]
    ];
    for (let i = 0; i < 4; i++)
      this.quad(
        bottomCorners[i],
        bottomCorners[(i + 1) % 4],
        topCorners[(i + 1) % 4],
        topCorners[i],
        inside,
        color
      );
    this.quad(topCorners[0], topCorners[1], topCorners[2], topCorners[3], inside, color);
    if (!open)
      this.quad(bottomCorners[0], bottomCorners[1], bottomCorners[2], bottomCorners[3], inside, color);
    return this;
  }

  /** An axis-aligned panel just outside a wall: centre, outward axis (+x, -x, +y, -y, +z, -z), width and height. */
  panel(
    cx: number,
    cy: number,
    cz: number,
    facing: "+x" | "-x" | "+y" | "-y" | "+z" | "-z",
    width: number,
    height: number,
    color: string
  ): this {
    const sign = facing[0] === "+" ? 1 : -1;
    const axis = facing[1];
    const inside: Vec3 =
      axis === "x" ? [cx - sign, cy, cz] : axis === "y" ? [cx, cy - sign, cz] : [cx, cy, cz - sign];
    const depthPoint = (u: number, v: number): Vec3 =>
      axis === "x" ? [cx, cy + v, cz + u] : axis === "y" ? [cx + u, cy, cz + v] : [cx + u, cy + v, cz];
    return this.quad(
      depthPoint(-width / 2, -height / 2),
      depthPoint(width / 2, -height / 2),
      depthPoint(width / 2, height / 2),
      depthPoint(-width / 2, height / 2),
      inside,
      color
    );
  }

  /** A round or square bar from `a` to `b` with radius `ra` at a and `rb` at b. `segments` 4 gives a square bar. */
  tube(
    startPoint: Vec3,
    endPoint: Vec3,
    ra: number,
    rb: number,
    segments: number,
    color: string,
    caps = true
  ): this {
    const ax = endPoint[0] - startPoint[0],
      ay = endPoint[1] - startPoint[1],
      az = endPoint[2] - startPoint[2];
    const length = Math.hypot(ax, ay, az);
    if (length < 1e-6) return this;
    const dx = ax / length,
      dy = ay / length,
      dz = az / length;
    // a vector not parallel to the axis
    let ux = 0,
      uy = 1,
      uz = 0;
    if (Math.abs(dy) > 0.9) {
      ux = 1;
      uy = 0;
    }
    let vx = dy * uz - dz * uy,
      vy = dz * ux - dx * uz,
      vz = dx * uy - dy * ux;
    const vl = Math.hypot(vx, vy, vz);
    vx /= vl;
    vy /= vl;
    vz /= vl;
    ux = vy * dz - vz * dy;
    uy = vz * dx - vx * dz;
    uz = vx * dy - vy * dx;
    const inside: Vec3 = [
      (startPoint[0] + endPoint[0]) / 2,
      (startPoint[1] + endPoint[1]) / 2,
      (startPoint[2] + endPoint[2]) / 2
    ];
    const offset = segments === 4 ? Math.PI / 4 : 0;
    const ring = (centre: Vec3, radius: number): Vec3[] =>
      Array.from({ length: segments }, (_, i) => {
        const angle = offset + (i / segments) * Math.PI * 2;
        const radialCos = Math.cos(angle) * radius,
          radialSin = Math.sin(angle) * radius;
        return [
          centre[0] + ux * radialCos + vx * radialSin,
          centre[1] + uy * radialCos + vy * radialSin,
          centre[2] + uz * radialCos + vz * radialSin
        ] as Vec3;
      });
    const lower = ring(startPoint, ra),
      upper = ring(endPoint, rb);
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      if (rb > 1e-6) this.quad(lower[i], lower[j], upper[j], upper[i], inside, color);
      else this.tri(lower[i], lower[j], endPoint, inside, color);
    }
    if (caps)
      for (let i = 1; i < segments - 1; i++) {
        if (ra > 1e-6) this.tri(lower[0], lower[i], lower[i + 1], inside, color);
        if (rb > 1e-6) this.tri(upper[0], upper[i], upper[i + 1], inside, color);
      }
    return this;
  }

  /** A square bar between two points. */
  beam(a: Vec3, b: Vec3, thickness: number, color: string): this {
    return this.tube(a, b, thickness * Math.SQRT1_2, thickness * Math.SQRT1_2, 4, color);
  }

  /**
   * A side silhouette swept across X: `profile` lists (z, y, halfWidth) around a convex outline. Car bodies, roofs,
   * awnings. Faces between consecutive points, and one cap on each side.
   */
  loft(profile: ReadonlyArray<readonly [number, number, number]>, color: string, cx = 0): this {
    const count = profile.length;
    let mz = 0,
      my = 0;
    for (const point of profile) {
      mz += point[0];
      my += point[1];
    }
    const inside: Vec3 = [cx, my / count, mz / count];
    for (let i = 0; i < count; i++) {
      const currentPoint = profile[i],
        nextPoint = profile[(i + 1) % count];
      this.quad(
        [cx - currentPoint[2], currentPoint[1], currentPoint[0]],
        [cx + currentPoint[2], currentPoint[1], currentPoint[0]],
        [cx + nextPoint[2], nextPoint[1], nextPoint[0]],
        [cx - nextPoint[2], nextPoint[1], nextPoint[0]],
        inside,
        color
      );
    }
    for (const side of [-1, 1])
      for (let i = 1; i < count - 1; i++) {
        const originPoint = profile[0],
          currentPoint = profile[i],
          nextPoint = profile[i + 1];
        this.tri(
          [cx + side * originPoint[2], originPoint[1], originPoint[0]],
          [cx + side * currentPoint[2], currentPoint[1], currentPoint[0]],
          [cx + side * nextPoint[2], nextPoint[1], nextPoint[0]],
          inside,
          color
        );
      }
    return this;
  }

  /** A faceted ball: tree crowns, bushes, knobs. 24 triangles. */
  blob(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    color: string,
    turn = 0
  ): this {
    const inside: Vec3 = [cx, cy, cz];
    const sides = 6;
    const ring = (height: number, scale: number): Vec3[] =>
      Array.from({ length: sides }, (_, i) => {
        const angle = turn + (i / sides) * Math.PI * 2;
        return [
          cx + Math.cos(angle) * rx * scale,
          cy + height * ry,
          cz + Math.sin(angle) * rz * scale
        ] as Vec3;
      });
    const upper = ring(0.42, 0.82),
      lower = ring(-0.42, 0.82);
    const top: Vec3 = [cx, cy + ry, cz],
      bottom: Vec3 = [cx, cy - ry, cz];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.tri(upper[i], upper[j], top, inside, color);
      this.quad(lower[i], lower[j], upper[j], upper[i], inside, color);
      this.tri(lower[i], lower[j], bottom, inside, color);
    }
    return this;
  }

  /** An outline in the XY plane (convex or star-shaped around its centre) given thickness along Z. */
  slab(
    outline: ReadonlyArray<readonly [number, number]>,
    z0: number,
    z1: number,
    color: string,
    cx = 0,
    cy = 0
  ): this {
    const inside: Vec3 = [cx, cy, (z0 + z1) / 2];
    const count = outline.length;
    for (let i = 0; i < count; i++) {
      const currentPoint = outline[i],
        nextPoint = outline[(i + 1) % count];
      this.quad(
        [cx + currentPoint[0], cy + currentPoint[1], z0],
        [cx + nextPoint[0], cy + nextPoint[1], z0],
        [cx + nextPoint[0], cy + nextPoint[1], z1],
        [cx + currentPoint[0], cy + currentPoint[1], z1],
        inside,
        color
      );
      this.tri(
        [cx, cy, z0],
        [cx + currentPoint[0], cy + currentPoint[1], z0],
        [cx + nextPoint[0], cy + nextPoint[1], z0],
        inside,
        color
      );
      this.tri(
        [cx, cy, z1],
        [cx + currentPoint[0], cy + currentPoint[1], z1],
        [cx + nextPoint[0], cy + nextPoint[1], z1],
        inside,
        color
      );
    }
    return this;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute("normal", new BufferAttribute(new Float32Array(this.normals), 3));
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(this.colors), 3));
    return geometry;
  }
}

/** Concatenates coloured geometries (position, normal, color; indexed or not) into one non-indexed geometry. */
export function mergeColored(parts: readonly BufferGeometry[]): BufferGeometry {
  const count = parts.reduce((n, part) => n + (part.index?.count ?? part.attributes.position.count), 0);
  const merged = new BufferGeometry();
  for (const name of ["position", "normal", "color"]) {
    const values = new Float32Array(count * 3);
    let offset = 0;
    for (const part of parts) {
      const attr = part.attributes[name], index = part.index;
      const length = index?.count ?? part.attributes.position.count;
      if (!index && attr instanceof BufferAttribute && !attr.normalized && attr.itemSize === 3)
        values.set(attr.array, offset);
      else for (let i = 0; i < length; i++) {
        const v = index?.getX(i) ?? i;
        values[offset + i*3] = attr ? attr.getX(v) : Number(name === "color");
        values[offset + i*3+1] = attr ? attr.getY(v) : 1;
        values[offset + i*3+2] = attr ? attr.getZ(v) : Number(name === "color");
      }
      offset += length*3;
    }
    merged.setAttribute(name, new BufferAttribute(values, 3));
  }
  return merged;
}
