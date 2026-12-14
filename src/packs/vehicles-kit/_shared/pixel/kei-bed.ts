// A low canvas-covered load on the ribbed deck, with two webbing straps.
import type { Face } from "./boxy";
import type { Point } from "./baker";
import { P } from "./parts";

export function keiBed(
  emit: (face: Face) => void,
  half: number,
  floor: number,
  front: number,
  rear: number,
  axle: number,
  radius: number,
  far: boolean
) {
  const quad = (points: Point[], normal: Point, part: number, shade = 2, mount = "body") =>
    emit({ points, normal, part, shade, mount });
  const lead = front + 0.18,
    end = front + (rear - front) * 0.74,
    halfLoad = half * 0.68;
  const section = (z: number): Point[] => [
    [-halfLoad, floor, z],
    [-halfLoad, floor + 0.31, z],
    [-halfLoad * 0.76, floor + 0.51, z],
    [halfLoad * 0.68, floor + 0.54, z],
    [halfLoad, floor + 0.32, z],
    [halfLoad, floor, z]
  ];
  const stations = far ? [lead, end] : [lead, lead + 0.18, lead + 0.23, end - 0.23, end - 0.18, end];
  const normals: Point[] = [
    [-1, 0, 0],
    [-1, 0.6, 0],
    [0, 1, 0],
    [1, 0.6, 0],
    [1, 0, 0]
  ];
  for (let i = 1; i < stations.length; i++) {
    const a = section(stations[i - 1]),
      b = section(stations[i]);
    for (let j = 0; j < 5; j++)
      quad(
        [a[j], b[j], b[j + 1], a[j + 1]],
        normals[j],
        !far && (i === 2 || i === 4) ? P.Trim : P.Amber,
        j === 2 ? 3 : 1
      );
  }
  for (const [z, dir] of [
    [lead, -1],
    [end, 1]
  ])
    quad(section(z), [0, 0, dir], P.Amber, 1);
  if (far) return;
  for (const side of [-1, 1]) {
    const x = side * (half - 0.105),
      z = axle + radius + 0.06;
    const flap: Point[] = [
      [x - 0.1, 0.15, z + 0.036],
      [x + 0.1, 0.15, z + 0.036],
      [x + 0.1, radius + 0.12, z],
      [x - 0.1, radius + 0.12, z]
    ];
    quad(flap, [0, 0, 1], P.Trim);
    quad(
      flap.map(([x, y, z]) => [x, y, z - 0.012]),
      [0, 0, -1],
      P.Trim
    );
  }
}

// Rolled lips and barrel hinges on the outward face of each drop side.
export function dropSide(tail: boolean) {
  const width = 24,
    height = 8,
    keys = new Uint16Array(width * height).fill(P.Trim * 8 + 2);
  for (let x = 0; x < width; x++) {
    keys[7 * width + x] = P.Exhaust * 8 + 2;
    keys[3 * width + x] = P.Exhaust * 8 + 1;
  }
  for (const x of tail ? [2, 19] : [2, 11, 20]) {
    keys.fill(P.Chrome * 8 + 2, x, x + 3);
    keys[width + x + 1] = P.Silver * 8 + 1;
    keys[2 * width + x + 1] = P.Silver * 8 + 1;
  }
  return { width, height, keys };
}
