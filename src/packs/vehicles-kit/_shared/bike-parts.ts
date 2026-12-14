// Coloured surfaces, lens samples and tubes for the two-wheeler parts.
import { type Lamp, type Lod } from "./design";
import { type Bike } from "./bike-design";
import { Shape, WHITE, type Vec3 } from "./modeling";

export class BikePiece {
  lit = new Shape();
  paint = new Shape();
  trim = new Shape();
  fixed = new Shape();
  constructor(readonly lod: Lod = "near") {}
  lamps = new Map<Lamp, Shape>();
  points: { name: Lamp; position: Vec3; normalOffset: number; size: number }[] = [];
  lamp(name: Lamp, position: Vec3, end: number, width: number, height: number, oval = false) {
    const shape = this.lamps.get(name) ?? new Shape();
    this.lamps.set(name, shape);
    const normalOffset = shape.normals.length;
    const [x, y, z] = position;
    if (oval) {
      const edge = (i: number): Vec3 => [
        x + (Math.cos((i * Math.PI) / 5) * width) / 2,
        y + (Math.sin((i * Math.PI) / 5) * height) / 2,
        z
      ];
      for (let i = 0; i < 10; i++) {
        const inner = (j: number): Vec3 => {
          const p = edge(j);
          return [x + (p[0] - x) * 0.61, y + (p[1] - y) * 0.61, z];
        };
        const inside: Vec3 = [x, y, z - end];
        shape.quad(edge(i), edge(i + 1), inner(i + 1), inner(i), inside, "#c4c4c4");
        shape.tri(position, inner(i), inner(i + 1), inside, WHITE);
      }
    } else if (this.lod === "far") {
      const a: Vec3 = [x - width / 2, y - height / 2, z],
        b: Vec3 = [x + width / 2, y - height / 2, z];
      const c: Vec3 = [x + width / 2, y + height / 2, z],
        d: Vec3 = [x - width / 2, y + height / 2, z];
      const mid: Vec3 = [x, y + height / 2, z],
        inside: Vec3 = [x, y, z - end];
      shape.tri(a, b, mid, inside, WHITE);
      shape.tri(b, c, mid, inside, "#b9b9b9");
      shape.tri(mid, d, a, inside, "#b9b9b9");
    } else {
      const bands = [
        [-0.39, 0.22],
        [0, 0.56],
        [0.39, 0.22]
      ];
      for (const [offset, fraction] of bands)
        shape.panel(
          x + offset * width,
          y,
          z,
          end === 1 ? "+z" : "-z",
          width * fraction,
          height,
          offset ? "#b9b9b9" : WHITE
        );
    }
    this.points.push({ name, position, normalOffset, size: Math.max(width, height) });
  }
}

export const dark = "#252c32",
  silver = "#b8c8ca";

export const neckOf = (bike: Bike): Vec3 => [0, bike.grip[1] - 0.19, bike.wheelBase * 0.315];

export function rod(shape: Shape, a: Vec3, b: Vec3, radius: number, color: string, lod: Lod) {
  if (lod !== "far") {
    shape.tube(a, b, radius, radius, lod === "near" ? 7 : 4, color, false);
    return;
  }
  // A narrow silhouette strip on both sides for a far frame tube.
  const dy = b[1] - a[1],
    dz = b[2] - a[2],
    length = Math.hypot(dy, dz) || 1;
  for (const side of [-1, 1]) {
    const edge = (p: Vec3, dir: number): Vec3 => [
      p[0] + side * (0.006 + radius * 0.22),
      p[1] + ((dir * dz) / length) * radius,
      p[2] - ((dir * dy) / length) * radius
    ];
    shape.quad(edge(a, -1), edge(b, -1), edge(b, 1), edge(a, 1), [-side, 0, 0], color);
  }
}
