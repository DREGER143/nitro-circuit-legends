// Fixed load bodies and passenger-service fittings join the same paint and moving door batches as the cab.
import type { Design, Door, Damage } from './design';
import type { Vec3 } from './modeling';
import type { Surfaces } from './body-surfaces';
import { uv, label, type Quad } from './road-sections';
const sides = [-1, 1],
  iron = '#536872',
  ink = '#24333d',
  bright = '#cbd4ce',
  honey = '#dda449',
  white = '#ffffff';
const inside: Vec3 = [0, 0.52, 0];
export function parcelBox(
  d: Design,
  body: Surfaces,
  part: (name: string) => Surfaces,
  back: number,
  far: boolean,
  near: boolean,
) {
  const w = d.width / 2,
    l = d.length / 2;
  // A dropped load floor, insulated box, chamfered leading brow and a continuous subframe.
  const rear = -l + 0.06,
    nose = back * l + 0.06,
    floor = 1.11,
    top = 3.34,
    cz = (rear + nose) / 2;
  body.lit.box(0, 0.84, cz, 1.46, 0.44, nose - rear - 0.024, ink);
  body.lit.box(0, floor - 0.062, cz, w * 1.92, 0.124, nose - rear, iron);
  const ring = (s: number, z: number, h: number): Vec3 => [s * w * 0.95, h, z];
  for (const s of sides) {
    const side: Quad = [
      ring(s, rear, floor),
      ring(s, nose, floor),
      ring(s, nose, top - 0.29),
      ring(s, rear, top - 0.12),
    ];
    const band = (low: number, high: number, surface: Surfaces['lit'], color: string) =>
      surface.quad(uv(side, 0, low), uv(side, 1, low), uv(side, 1, high), uv(side, 0, high), inside, color);
    band(0, 0.15, body.paint, white);
    band(0.15, 0.38, body.trim, white);
    band(0.38, 1, body.lit, '#ddd9c2');
    body.paint.quad(
      side[3],
      side[2],
      [s * w * 0.81, top - 0.14, nose - 0.24],
      [s * w * 0.84, top, rear],
      inside,
      white,
    );
    if (!far) {
      const x = s * (w * 0.95 - 0.035);
      const insideWall: Quad = [
        [x, floor, rear],
        [x, floor, nose],
        [x, top - 0.32, nose],
        [x, top - 0.15, rear],
      ];
      const outside: Vec3 = [s * (w + 0.3), 2, cz];
      body.lit.quad(...insideWall, outside, '#bd9d73');
      body.lit.quad(
        insideWall[3],
        insideWall[2],
        [s * w * 0.81, top - 0.18, nose - 0.24],
        [s * w * 0.84, top - 0.04, rear],
        outside,
        '#c7b793',
      );
      if (near)
        for (const y of [1.48, 2.04]) body.lit.box(x - s * 0.01, y, cz, 0.035, 0.069, nose - rear, iron);
      if (near) body.lit.box(x, 2.16, rear - 0.02, 0.085, 2.19, 0.14, iron);
    }
    if (!far) {
      if (near)
        for (const z of [rear + 0.08, cz - 0.36, nose - 0.11])
          body.lit.box(s * w * 0.95, 2.14, z, 0.028, 2.05, 0.045, bright);
      const plaque = (u: number, v: number): Vec3 => [
        s * (w * 0.95 + 0.017),
        1.92 + v * 0.63,
        cz + s * (0.5 - u) * 1.68,
      ];
      body.lit.quad(plaque(0, 0), plaque(1, 0), plaque(1, 1), plaque(0, 1), inside, '#32525e');
      const word = (u: number, v: number): Vec3 => {
        const p = plaque(u, v);
        return [p[0] + s * 0.002, p[1], p[2]];
      };
      label(
        body,
        'POST',
        [word(0.1, 0.17), word(0.9, 0.17), word(0.9, 0.82), word(0.1, 0.82)],
        inside,
        '#f6e8bf',
      );
      const door = part(s > 0 ? 'doorRL' : 'doorRR');
      door.lit.box(s * w * 0.472, 2.17, rear - 0.066, w * 0.94, 2.18, 0.09, '#c4ccc4');
      // A lapped rubber astragal travels with the first door across the narrow centre joint.
      if (s > 0) door.lit.box(0.006, 2.174, rear - 0.113, 0.045, 2.176, 0.017, iron);
      door.lit.box(s * w * 0.46, 2.15, rear - 0.119, 0.055, 1.93, 0.045, iron);
    }
  }
  body.paint.quad(
    [-w * 0.84, top, rear],
    [w * 0.84, top, rear],
    [w * 0.81, top - 0.14, nose - 0.24],
    [-w * 0.81, top - 0.14, nose - 0.24],
    inside,
    white,
  );
  body.paint.quad(
    [-w * 0.95, floor, nose],
    [w * 0.95, floor, nose],
    [w * 0.81, top - 0.14, nose - 0.24],
    [-w * 0.81, top - 0.14, nose - 0.24],
    [0, 1, rear],
    white,
  );
  if (!far) {
    body.lit.quad(
      [-w * 0.84, top - 0.04, rear],
      [w * 0.84, top - 0.04, rear],
      [w * 0.81, top - 0.18, nose - 0.24],
      [-w * 0.81, top - 0.18, nose - 0.24],
      [0, top + 1, cz],
      '#ded8bf',
    );
    body.lit.box(0, 2.11, nose - 0.053, w * 1.88, 2.01, 0.094, '#b79f7c');
    body.lit.quad(
      [-w * 0.94, 3.07, nose - 0.1],
      [w * 0.94, 3.07, nose - 0.1],
      [w * 0.81, top - 0.18, nose - 0.24],
      [-w * 0.81, top - 0.18, nose - 0.24],
      [0, 0, nose + 1],
      '#cec3a8',
    );
    body.lit.box(0, 3.27, rear - 0.017, w * 1.89, 0.18, 0.14, iron);
    if (near) for (const h of [1.6, 2.3]) body.lit.box(0, h, nose - 0.108, w * 1.85, 0.095, 0.055, iron);
  }
  part('bootLid').lit.panel(0, 3.27, rear - 0.003, '-z', 1.73, 0.14, iron);
  if (far) body.lit.panel(0, 2.17, rear - 0.11, '-z', w * 1.89, 2.12, '#c4ccc4');
}
export function busEquipment(
  d: Design,
  doors: Door[],
  body: Surfaces,
  rr: Surfaces,
  damage: Damage,
  far: boolean,
  near: boolean,
  q: Quad,
  wide: (u: number) => number,
) {
  const w = d.width / 2,
    l = d.length / 2;
  const sign = (u: number, v: number, dz = 0.006): Vec3 => {
    const p = uv(q, u, v);
    return [p[0], p[1], p[2] + dz];
  };
  const circuit = damage === 'wrecked' ? rr.lit : rr.lights.roof!;
  (far ? circuit : rr.lit).quad(
    sign(0.08, 0.79),
    sign(0.92, 0.79),
    sign(0.92, 0.964),
    sign(0.08, 0.964),
    inside,
    far ? '#cccccc' : ink,
  );
  if (!far)
    for (const u of [0.095, 0.88])
      circuit.quad(
        sign(u, 0.82, 0.009),
        sign(u + 0.025, 0.82, 0.009),
        sign(u + 0.025, 0.94, 0.009),
        sign(u, 0.94, 0.009),
        inside,
        '#bdbdbd',
      );
  if (!far) {
    for (const s of sides) {
      const z = -l * 0.79;
      // Fresh-air grilles above the rear drive axle.
      for (let i = 0; i < 4; i++)
        body.lit.panel(
          s * (wide(z / l) + 0.005),
          1.22 + i * 0.065,
          z,
          s > 0 ? '+x' : '-x',
          0.62,
          0.035,
          iron,
        );
    }
    if (near) {
      // Service hatch and cooling vanes sit below the rear saloon glass.
      body.lit.panel(0, 1.23, -l - 0.007, '-z', 1.32, 0.38, ink);
      for (let row = 0; row < 4; row++)
        body.lit.panel(0, 1.09 + 0.086 * row, -l - 0.011, '-z', 1.19, 0.034, iron);
    }
    const text = d.words ?? '04 CITY';
    if (near || text.length <= 6)
      label(
        rr,
        text,
        [
          sign(0.14, 0.812, 0.009),
          sign(0.86, 0.812, 0.009),
          sign(0.86, 0.94, 0.009),
          sign(0.14, 0.94, 0.009),
        ],
        inside,
        '#ffffff',
        circuit,
      );
    for (const door of doors) {
      const z = (door.front + door.rear) / 2;
      for (let i = 0; i < 3; i++) {
        body.lit.box(-w * (0.91 - i * 0.13), 0.245 + i * 0.15, z, 0.22, 0.087, 0.99, i === 0 ? honey : iron);
        body.lit.box(-w * (0.83 - i * 0.13), 0.318 + i * 0.15, z, 0.044, 0.15, 1.025, ink);
      }
      body.lit.box(-w * 0.67, 0.635, z, 0.29, 0.12, 1.12, iron);
    }
  }
}
