import type { Vec3 } from './modeling';
import type { Surfaces } from './body-surfaces';
import { eachTextTexel, textWidth } from './pixel/livery-font';
// Coordinates are rear-to-front fractions of half-length. Widths are fractions of body half-width.
// The sill panels follow the wheel openings. The independent upper panels can enclose a cabin,
// an open bed or a parcel body without stretching a passenger-car loft over the load.
export type RoadFamily = 'cruiser' | 'hatch' | 'pickup' | 'parcel' | 'bus';
type Section = [number, number, number];
export interface Coach {
  sides: Section[]; // longitude, shoulder width, waist height in metres
  cabin: [number, number, number, number]; // backlight foot/header, screen header/foot
  roof: number;
  eave: number;
}
export function roadSections(f: RoadFamily, height: number, crew: boolean): Coach {
  switch (f) {
    case 'cruiser':
      return {
        sides: [
          [-1, 0.92, 0.74],
          [-0.87, 0.99, 0.87],
          [-0.61, 1, 0.99],
          [-0.38, 0.95, 0.94],
          [0.45, 0.91, 0.84],
          [0.68, 0.98, 0.78],
          [0.92, 0.91, 0.76],
          [0.93, 0.91, 0.68],
          [1, 0.89, 0.68],
        ],
        cabin: [-0.52, -0.345, 0.18, 0.57],
        roof: 1.46,
        eave: 0.69,
      };
    case 'hatch':
      return {
        sides: [
          [-1, 0.94, 0.86],
          [-0.89, 0.99, 0.91],
          [-0.52, 1, 0.92],
          [0.26, 0.97, 0.82],
          [0.62, 0.99, 0.77],
          [0.89, 0.98, 0.62],
          [0.91, 0.95, 0.54],
          [1, 0.92, 0.54],
        ],
        cabin: [-0.97, -0.44, 0.52, 0.82],
        roof: 1.452,
        eave: 0.86,
      };
    case 'pickup':
      return {
        sides: [
          [-1, 0.95, 1.34],
          [-0.88, 0.95, 1.34],
          [-0.84, 1, 1.34],
          [-0.82, 1, 1.34],
          [-0.42, 1, 1.34],
          [-0.38, 0.95, 1.34],
          [0.03, 0.95, 1.34],
          [0.05, 0.98, 1.42],
          [0.65, 0.98, 1.42],
          [0.72, 0.96, 1.32],
          [0.94, 0.96, 1.32],
          [1, 0.87, 1.19],
        ],
        cabin: [crew ? -0.24 : 0.015, crew ? -0.21 : 0.045, 0.37, 0.66],
        roof: height - 0.1,
        eave: 0.79,
      };
    case 'parcel':
      return {
        sides: [
          [-1, 0.94, 1.11],
          [-0.89, 0.98, 1.11],
          [0.13, 0.98, 1.11],
          [0.22, 0.9, 1.32],
          [0.77, 1, 1.38],
          [1, 0.85, 1.14],
        ],
        cabin: [0.18, 0.14, 0.78, 0.985],
        roof: 2.84,
        eave: 0.91,
      };
    case 'bus':
      return {
        sides: [
          [-1, 0.92, 1.62],
          [-0.88, 1, 1.58],
          [-0.58, 1, 1.38],
          [0.35, 1, 1.22],
          [0.88, 0.95, 1.1],
          [1, 0.89, 1.18],
        ],
        cabin: [-1, -0.945, 0.944, 1],
        roof: 2.48,
        eave: 0.92,
      };
  }
}
export function shoulder(sections: Section[], u: number) {
  const i = sections.findIndex((p) => p[0] >= u);
  if (i <= 0) return sections[i < 0 ? sections.length - 1 : 0].slice(1);
  const [a, b] = [sections[i - 1], sections[i]],
    t = (u - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export type Quad = [Vec3, Vec3, Vec3, Vec3];
function mix(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
export function uv(q: Quad, u: number, v: number) {
  return mix(mix(q[0], q[1], u), mix(q[3], q[2], u), v);
}
export function label(s: Surfaces, text: string, panel: Quad, inside: Vec3, color: string, layer = s.lit) {
  const width = textWidth(text);
  eachTextTexel(text, (x, y) =>
    layer.quad(
      uv(panel, x / width, y / 5),
      uv(panel, (x + 1) / width, y / 5),
      uv(panel, (x + 1) / width, (y + 1) / 5),
      uv(panel, x / width, (y + 1) / 5),
      inside,
      color,
    ),
  );
}
