// Local coachwork uses the measured fleet's moving panels, axle stations and colour channels.
// Each upper body is formed in the same frame as its glazing, lamps and opening door.
type Vec3 = readonly [number, number, number];
// A compatibility kit also imports this module in isolation. Its casting tools and
// vehicle measurements are the entire interface required from that kit.
interface Design {
  id: string;
  length: number;
  width: number;
  height: number;
  radius: number;
  seatY: number;
  seatZ: readonly number[];
  driverSide: string;
  seatOffset?: number;
}
interface Surfaces {
  trim: {
    panel(x: number, y: number, z: number, face: '-z', width: number, height: number, color: string): void;
  };
  lit: {
    loft(points: readonly Vec3[], color: string): void;
    box(x: number, y: number, z: number, width: number, height: number, depth: number, color: string): void;
  };
}
const families: Record<string, string> = {
  'police/american/1': 'cruiser',
  'taxi/american/1': 'taxi',
  'taxi/tokyo/1': 'taxi',
  'compact/european/1': 'hatch',
  'compact/american/1': 'hatch',
  'sports/european/4': 'hatch',
  'pickup/american/1': 'pickup',
  'pickup/middle-east/1': 'pickup',
  'truck/american/2': 'parcel',
  'bus/american/1': 'bus',
};
export const hasStreetCasting = (id: string) => id in families;
const steel = '#70848a',
  ivory = '#eee5cd';
// Stations are fractions of half the vehicle length, rear to front. The body builder samples
// these sections before cutting doors, glazing, arches, paint and lamps into the shell.
const taxiDie = {
  rise: 0.34,
  cabR: -0.85,
  roofR: -0.76,
  roofF: 0.4,
  cabF: 0.66,
  tail: 0.48,
  deck: 0.51,
  deckU: -0.925,
  belt: 0.505,
  hood: 0.43,
  hoodU: 0.81,
  nose: 0.36,
  tumble: 0.86,
  nF: 3.1,
  nR: 5.3,
  flareR: 0.05,
  flareF: 0.055,
  shoulder: 0.13,
  glassRear: -2,
};
export function streetDie(id: string) {
  return families[id] === 'taxi' ? taxiDie : undefined;
}
export function streetCab(d: Design, original: readonly number[]) {
  const die = streetDie(d.id);
  return die ? [die.cabR, die.roofR, die.roofF, die.cabF].map((v) => (v * d.length) / 2) : original;
}
export function streetHeight(d: Design) {
  return d.height + (streetDie(d.id)?.rise ?? 0);
}

export function streetCastings(
  d: Design,
  body: Surfaces,
  _panels: Map<string, Surfaces>,
  detail?: 'mid' | 'far',
) {
  if (!streetDie(d.id)) return;
  const h = streetHeight(d),
    w = d.width / 2,
    l = d.length / 2,
    die = taxiDie;
  if (detail === 'far') {
    body.trim.panel(0, h * 0.44, -l - 0.003, '-z', d.width * 0.5, 0.065, '#ffffff');
    return;
  }
  // Continuous coach roof, from the rear bench to the forward-raked windshield.
  body.lit.loft(
    [
      [die.roofR * l - 0.04, h - 0.036, w * 0.68],
      [die.roofF * l + 0.056, h - 0.036, w * 0.69],
      [die.roofF * l - 0.035, h + 0.046, w * 0.66],
      [die.roofR * l + 0.07, h + 0.064, w * 0.64],
    ],
    ivory,
  );
  body.trim.panel(0, die.tail * h - 0.14, -l - 0.003, '-z', d.width * 0.5, 0.066, '#ffffff');
  if (!detail) {
    // Divider behind the front seats and a single upholstered bench across the enlarged passenger bay.
    // Seat-to-floor partition uprights meet the crossrail at both ends.
    for (const side of [-1, 1])
      body.lit.box(side * w * 0.67, d.seatY + 0.2, d.seatZ[0] - 0.38, 0.041, 0.88, 0.041, steel);
    body.lit.box(0, d.seatY + 0.12, d.seatZ[0] - 0.38, w * 1.47, 0.49, 0.065, '#69533e');
    body.lit.box(-w*0.33, d.seatY + 0.43, d.seatZ[0] - 0.38, w*0.66, 0.19, 0.033, '#9caa9c');
    body.lit.box(0, d.seatY + 0.64, d.seatZ[0] - 0.38, w * 1.38, 0.045, 0.048, steel);
  }
}

export function streetSockets(d: Design): Record<string, Vec3> {
  const family = families[d.id];
  if (!family) return {};
  const x = (d.driverSide === 'right' ? -1 : 1) * (d.seatOffset ?? d.width * 0.235);
  const out: Record<string, Vec3> = { cabView: [x, d.seatY + 0.81, d.seatZ[0] + 0.05] };
  if (family === 'pickup') out.cargoDeck = [0, d.radius * 1.62, -d.length * 0.31];
  if (family === 'parcel') out.cargoDeck = [0, 1.11, -d.length * 0.21];
  return out;
}
