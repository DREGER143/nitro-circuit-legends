import { Shape } from "./modeling";

/** The grip is the origin, so a car can be placed directly on a haul rope. */
export function gondola(color: string) {
  const s = new Shape(), frame = "#344555";
  s.box(0, -0.8, 0, 0.2, 1.6, 0.26, frame);
  s.box(0, -0.08, 0, 1.05, 0.26, 0.41, frame);
  s.taper(0, 0, 3.45, 2.45, -4.65, 0, 0, 4.25, 3.0, -3.53, color);
  s.taper(0, 0, 4.25, 3, -3.53, 0, 0, 3.82, 2.72, -1.89, "#35627a");
  for (const sign of [-1, 1]) for (const x of [-1.82, -0.03, 1.82]) {
    s.beam([x * 1.06, -3.54, sign * 1.51], [x, -1.87, sign * 1.37], 0.12, "#f0e2c7");
  }
  s.box(0, -3.56, 0, 4.28, 0.18, 3.02, "#fff2d7");
  s.bevelBox(0, -1.83, 0, 4.0, 0.42, 2.91, 0.13, color);
  return s;
}

/** An open two-person chair. The hanger, skiers and skis travel as one carrier. */
export function chair(side: number) {
  const s = new Shape(), steel = "#394f65";
  s.beam([-0.48, 0, 0], [0.48, 0, 0], 0.24, steel);
  s.beam([0, 0, 0], [0, -1.25, -0.9], 0.23, steel);
  s.beam([0, -1.25, -0.9], [0, -3.15, -0.9], 0.20, steel);
  s.box(0, -3.45, -0.1, 3.35, 0.31, 1.62, "#c5433c");
  s.box(0, -2.95, -0.86, 3.35, 1.01, 0.22, "#cf5443");
  for (const sign of [-1, 1]) {
    const x = sign * 0.74;
    s.box(x, -2.86, -0.19, 0.84, 0.99, 0.63, sign * side > 0 ? "#efae37" : "#268b98");
    s.blob(x, -2.13, -0.17, 0.37, 0.38, 0.38, "#eee9d7");
    s.box(x, -2.15, 0.15, 0.6, 0.16, 0.12, "#334660");
    for (const dx of [-0.23, 0.23]) {
      s.beam([x + dx, -3.25, -0.12], [x + dx, -3.43, 0.74], 0.29, steel);
      s.beam([x + dx, -3.43, 0.74], [x + dx, -4.13, 0.85], 0.29, steel);
      s.box(x + dx, -4.24, 0.96, 0.21, 0.1, 2.4, "#ed774b");
    }
    s.beam([sign * 1.56, -3.2, -0.79], [sign * 1.56, -2.86, 0.78], 0.12, steel);
  }
  s.box(0, -2.87, 0.78, 3.18, 0.12, 0.13, steel);
  return s;
}

export const ropeHeight = (u: number, height: number) => height + 4 * u + 2.4 * u * u;

/** Sample the twelve straight cable sections at the grip, including between mesh vertices. */
export function gripHeight(u: number, height: number) {
  const left = Math.floor((u + 1) * 6) / 6 - 1, fraction = (u - left) * 6;
  return ropeHeight(left, height) * (1 - fraction) + ropeHeight(left + 1 / 6, height) * fraction;
}
