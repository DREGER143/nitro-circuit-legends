// A short oval outlet under the valance. Three bevels surround the recessed bore.
import type { Face } from "./boxy";
import type { Point } from "./baker";
import { P } from "./parts";

export function tailpipe(
  x: number,
  bottom: number,
  mouth: number,
  width: number,
  height: number,
  fullSleeve: boolean,
  emit: (face: Face) => void,
) {
  const ring = (w: number, h: number, z: number): Point[] => [
    [x - w, bottom + h, z],
    [x - w * 0.58, bottom + height - h, z],
    [x + w * 0.58, bottom + height - h, z],
    [x + w, bottom + h, z],
  ];
  const outer = ring(width / 2, height, mouth);
  const inner = ring(width * 0.36, height * 0.83, mouth - 0.012);
  const back = ring(width / 2, height, mouth - 0.1);
  const face = (points: Point[], normal: Point, part: number, shade: number) =>
    emit({ points, normal, part, shade, mount: "body" });
  for (let i = 0; i < 3; i++) face([outer[i], outer[i + 1], inner[i + 1], inner[i]], [0, 0, 1], P.Exhaust, 2);
  face(inner, [0, 0, 1], P.Well, 0);
  face([outer[3], outer[0], back[0], back[3]], [0, 1, 0], P.Trim, 1);
  if (fullSleeve) {
    for (let i = 0; i < 3; i++)
      face([outer[i], outer[i + 1], back[i + 1], back[i]], [i - 1, -1, 0], P.Trim, 1);
    face(back, [0, 0, -1], P.Well, 0);
  }
}
