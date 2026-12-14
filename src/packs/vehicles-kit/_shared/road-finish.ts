// Apply the garage's existing paint masks directly to each movable body panel.
import type { Design } from './design';
import type { Surfaces } from './body-surfaces';
import type { Vec3 } from './modeling';
import { PATTERNS } from './pixel/livery-pattern';
type Quad = [Vec3, Vec3, Vec3, Vec3];
const masks = {
  none: 0,
  band: 0,
  twinStripes: 1,
  rally: 2,
  flames: 3,
  chequer: 4,
  split: 5,
  dots: 6,
  bolt: 7,
};
export function coachworkFinish(
  d: Design,
  layer: Surfaces,
  p: Quad,
  inside: Vec3,
  side: number,
  near: boolean,
  service: boolean,
) {
  const pattern = d.pixel.pattern;
  if (pattern === 'none' || (!pattern && !service) || pattern === 'twinStripes') return;
  const point = (x: number, y: number): Vec3 => {
    const a = p[0],
      b = p[1],
      c = p[2],
      e = p[3];
    return [
      a[0] + (b[0] - a[0]) * x + side * 0.002,
      (1 - x) * (a[1] + (e[1] - a[1]) * y) + x * (b[1] + (c[1] - b[1]) * y),
      a[2] + (b[2] - a[2]) * x,
    ];
  };
  const strip = (a: number, b: number, lo: number, hi: number) =>
    layer.trim.quad(point(a, lo), point(b, lo), point(b, hi), point(a, hi), inside, '#ffffff');
  if (!pattern || pattern === 'band' || pattern === 'rally') {
    strip(0, 1, service ? 0.15 : 0.18, service ? 0.36 : 0.28);
    if (pattern === 'rally') strip(0, 1, 0.36, 0.405);
    return;
  }
  const scale = near ? 0.125 : 0.36,
    nx = Math.max(1, Math.ceil(Math.abs(p[1][2] - p[0][2]) / scale)),
    ny = near ? 5 : 2;
  const mask = PATTERNS[masks[pattern]]!;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const at = point((i + 0.5) / nx, (j + 0.5) / ny),
        low = d.clearance,
        high = d.belt;
      if (
        mask({
          key: side === 1 ? 'left' : 'right',
          x: at[0],
          y: at[1],
          f: d.length / 2 - at[2],
          low,
          high,
          length: d.length,
          width: d.width,
          start: 0,
          span: d.length,
        })
      )
        strip(i / nx, (i + 1) / nx, j / ny, (j + 1) / ny);
    }
}
