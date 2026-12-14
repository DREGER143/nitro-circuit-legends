// Seat pads and controls are built around the retained pelvis, pedal and steering points.
import {
  cabinFloor,
  seatPositions,
  steerY,
  steerZ,
  type Design,
  type Damage,
} from './design';
import type { Surfaces } from './body-surfaces';
import { coachFamily } from './road-bodies';
export function roadCabin(d: Design, s: Surfaces, damage: Damage) {
  const f = coachFamily(d.id) ?? (d.id === 'taxi/american/1' || d.id === 'taxi/tokyo/1' ? 'taxi' : undefined);
  if (!f) return false;
  const floor = cabinFloor(d),
    z = steerZ(d),
    y = steerY(d),
    driver = seatPositions(d)[0][0],
    w = d.width * (f === 'bus' ? 0.32 : 0.43);
  const cloth =
    damage === 'wrecked'
      ? '#403c39'
      : {
          cruiser: '#344b60',
          hatch: '#934e39',
          pickup: '#88644a',
          parcel: '#3a616d',
          bus: '#4a9ab5',
          taxi: '#865d45',
        }[f];
  const ink = '#27373e',
    trim = '#afb8b1';
  for (const [i, [x, hip, row]] of seatPositions(d).entries()) {
    const width = f === 'bus' ? 0.51 : f === 'pickup' ? 0.53 : 0.44;
    const back = i === 0 || f === 'cruiser' ? 0.56 : 0.46,
      pad = s.lit;
    pad.box(
      x,
      (floor + hip - 0.09) / 2 - 0.004,
      row,
      width * 0.62,
      Math.max(0.035, hip - floor - 0.09) + 0.008,
      0.31,
      ink,
    );
    pad.bevelBox(x, hip - 0.051, row + 0.055, width, 0.102, 0.5, 0.025, cloth);
    pad.taper(x, row - 0.17, width, 0.114, hip - 0.004, x, row - 0.26, width * 0.91, 0.13, hip + back, cloth);
    if (f !== 'bus') pad.bevelBox(x, hip + back + 0.064, row - 0.26, width * 0.57, 0.16, 0.112, 0.023, cloth);
    // Double-stitched inserts and bolsters set off the individual seats in a roof cutaway.
    for (const side of [-1, 1])
      pad.beam(
        [x + side * width * 0.42, hip + 0.009, row + 0.23],
        [x + side * width * 0.42, hip + 0.051, row - 0.113],
        0.046,
        cloth,
      );
    if (f === 'taxi' && i === 2)
      pad.box(0, hip - 0.052, row + 0.047, Math.abs(x) * 1.45, 0.095, 0.442, cloth);
  }
  // Keep the face of every console beyond the wheel rim. The bus leaves the entire
  // kerb-side footwell open beside its independent operator's desk.
  const edge = z + (f === 'bus' ? 0.21 : 0.275);
  const upper = y + (f === 'parcel' ? 0.16 : f === 'pickup' ? 0.11 : 0.073);
  const centre = f === 'bus' ? driver : 0;
  const half = f === 'bus' ? 0.47 : w;
  const dash = s.lit;
  dash.loft(
    [
      [edge, upper - 0.21, half * 0.96],
      [edge + 0.17, upper - 0.23, half],
      [edge + 0.19, upper + 0.037, half],
      [edge, upper, half * 0.96],
    ],
    ink,
    centre,
  );
  dash.box(
    centre,
    (floor + upper - 0.14) / 2,
    edge + 0.15,
    half * 1.86,
    upper - 0.14 - floor + 0.02,
    0.1,
    ink,
  );
  const faceZ = edge - 0.051;
  const fascia = (x: number, h: number, width: number, height: number, c: string, inset = 0) =>
    dash.box(x, h, edge - 0.016 + inset, width, height, 0.068, c);
  const tile = (x: number, h: number, width: number, height: number, c: string) =>
    dash.panel(x, h, faceZ - (height < 0.051 ? 0.007 : 0.003), '-z', width, height, c);
  const dial = (x: number, h: number, r: number) => {
    dash.tube([x, h, faceZ], [x, h, faceZ - 0.005], r, r, 12, trim);
    dash.tube([x, h, faceZ - 0.006], [x, h, faceZ - 0.009], r * 0.87, r * 0.87, 12, '#233437');
    for (const n of [-2, -1, 0, 1, 2]) {
      const a = n * 0.95;
      dash.panel(
        x + r * 0.66 * Math.sin(a),
        h + r * 0.66 * Math.cos(a),
        faceZ - 0.011,
        '-z',
        0.009,
        0.012,
        '#e3d8b8',
      );
    }
    dash.beam([x, h, faceZ - 0.013], [x + r * 0.5, h + r * 0.39, faceZ - 0.015], 0.009, '#ed9b48');
  };
  const buttons = (x: number, h: number, n: number, spacing: number, color: string) => {
    for (let i = 0; i < n; i++)
      tile(x + i * spacing, h, spacing * 0.69, 0.022, i === n - 1 ? '#da9660' : color);
  };
  switch (f) {
    case 'cruiser':
      fascia(driver, upper, 0.41, 0.17, '#344654');
      dial(driver + 0.084, upper + 0.009, 0.064);
      dial(driver - 0.066, upper + 0.008, 0.05);
      // Radio stack and officer's angled terminal alongside the instrument binnacle.
      fascia(-0.035, upper + 0.058, 0.38, 0.225, '#243039');
      tile(-0.055, upper + 0.084, 0.265, 0.125, '#65989b');
      for (let n = 0; n < 3; n++)
        tile(-0.055 + n * 0.023, upper + 0.115 - n * 0.031, 0.17 - n * 0.025, 0.009, '#cfdec9');
      buttons(-0.159, upper - 0.024, 6, 0.046, trim);
      break;
    case 'taxi':
      fascia(driver, upper - 0.013, 0.39, 0.12, '#614c39');
      tile(driver, upper - 0.002, 0.32, 0.055, '#dfcba1');
      buttons(driver - 0.13, upper - 0.017, 6, 0.05, ink);
      fascia(0, upper + 0.072, 0.33, 0.163, '#3b3930');
      tile(0, upper + 0.08, 0.261, 0.091, '#302a20');
      // Amber seven-segment fare digits on the raised meter.
      for (const x of [-0.075, -0.018, 0.061]) {
        for (const dy of [-0.025, 0.026]) tile(x, upper + 0.08 + dy, 0.037, 0.008, '#f6be56');
        for (const dx of [-0.018, 0.018]) tile(x + dx, upper + 0.08, 0.007, 0.041, '#f6be56');
      }
      break;
    case 'hatch':
      fascia(driver, upper, 0.35, 0.184, '#5d3e36');
      dial(driver + 0.047, upper + 0.002, 0.078);
      buttons(driver - 0.119, upper - 0.009, 3, 0.037, '#c5c5b3');
      fascia(0, upper - 0.064, 0.24, 0.095, ink);
      tile(0, upper - 0.054, 0.18, 0.018, '#b1b7ad');
      break;
    case 'pickup':
      fascia(0, upper - 0.009, w * 1.88, 0.148, '#79543b', 0.032);
      fascia(driver, upper + 0.019, 0.47, 0.146, '#a08b70');
      tile(driver, upper + 0.028, 0.39, 0.067, ink);
      buttons(driver - 0.17, upper + 0.036, 8, 0.045, '#dcc9a2');
      tile(driver + 0.061, upper + 0.008, 0.012, 0.026, '#ed9955');
      tile(-driver, upper - 0.014, 0.215, 0.026, trim);
      break;
    case 'parcel':
      fascia(driver, upper - 0.021, 0.57, 0.177, '#48585c');
      dial(driver + 0.118, upper - 0.013, 0.065);
      tile(driver - 0.079, upper + 0.006, 0.205, 0.058, '#87aca2');
      buttons(driver - 0.165, upper - 0.055, 5, 0.043, trim);
      fascia(-0.125, upper + 0.021, 0.34, 0.212, '#c3b28b');
      tile(-0.125, upper + 0.019, 0.26, 0.158, '#ede6cb');
      for (let i = 0; i < 4; i++) tile(-0.13, upper + 0.064 - i * 0.026, 0.183 - i * 0.014, 0.008, '#5a6962');
      break;
    case 'bus':
      fascia(driver, upper - 0.024, 0.7, 0.168, '#386065');
      dial(driver + 0.174, upper - 0.019, 0.059);
      tile(driver - 0.008, upper - 0.002, 0.18, 0.063, '#9cc1a9');
      buttons(driver - 0.26, upper - 0.019, 3, 0.039, '#b4c7bf');
      break;
  }
  if (f === 'pickup' || f === 'hatch') {
    // Transmission tunnel with a short gated lever between the front seats.
    const tunnel = f === 'pickup' ? 0.19 : 0.12,
      cz = d.seatZ[0] + 0.23;
    s.lit.bevelBox(0, floor + tunnel / 2 - 0.004, cz, 0.25, tunnel, 0.58, 0.023, ink);
    s.lit.beam(
      [0, floor + tunnel - 0.01, cz + 0.14],
      [0.035, floor + tunnel + 0.21, cz + 0.055],
      0.029,
      trim,
    );
    s.lit.bevelBox(0.035, floor + tunnel + 0.225, cz + 0.055, 0.068, 0.067, 0.082, 0.016, cloth);
  }
  if (f === 'bus') {
    // Low farebox beside the driver's knee and two grounded handrails clear of the windscreen.
    s.lit.box(-0.18, (floor + 1.34) / 2, d.seatZ[0] + 0.19, 0.26, 1.34 - floor + 0.013, 0.29, '#486366');
    s.lit.bevelBox(-0.18, 1.39, d.seatZ[0] + 0.19, 0.295, 0.15, 0.34, 0.03, ink);
    s.lit.panel(-0.18, 1.469, d.seatZ[0] + 0.18, '+y', 0.11, 0.15, '#85b9b4');
    for (const row of [-0.7, 3.8])
      s.lit.beam([-0.42, floor - 0.02, row], [-0.42, row > 0 ? 2.494 : 2.46, row], 0.042, '#d6a656');
  }
  return true;
}
