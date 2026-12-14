// North Quay linehaul equipment. Trailer roots sit on the road directly under the kingpin.
import {
  Workshop,
  Shape,
  shell,
  ring,
  stencil,
  vent,
  alloy,
  ink,
  iron,
  rubber,
  ivory,
  sides,
} from './road-workshop';

export const fifthWheelZ = -2.72,
  trailerAxleZ = -5.65;
export type FreightKind = 'tractor' | 'flatbed' | 'box';
const pinHeight = 1.15;
const enamel = '#ffffff';
const amber = '#f9b351',
  red = '#ac433c',
  blue = '#294c57';

function markerRail(w: Workshop, z: number, y: number) {
  const s = w.fixed;
  s.box(0, y, z, 2.22, 0.14, 0.16, iron);
  for (const side of sides) {
    s.box(side * 0.9, y, z - 0.1, 0.31, 0.1, 0.06, red);
    s.box(side * 0.61, y, z - 0.1, 0.16, 0.1, 0.06, ivory);
  }
}

export function highwayTractor(w: Workshop) {
  const s = w.fixed,
    paint = new Shape(),
    cap = w.trim;
  // Open ladder frame and pressed channel crossmembers are visible when driving bobtail.
  for (const side of sides) s.box(side * 0.45, 0.75, -0.48, 0.15, 0.28, 6.8, ink);
  for (const z of [fifthWheelZ - 0.97, fifthWheelZ, -1.45, -0.62, 1.45, 2.72])
    s.box(0, 0.75, z, 1.04, 0.21, 0.14, iron);
  for (const side of sides) {
    for (const [name, z] of [
      ['Front', 2.12],
      ['Drive', fifthWheelZ + 0.49],
      ['Rear', fifthWheelZ - 0.56],
    ] as const)
      w.axle(name + (side > 0 ? 'L' : 'R'), [side * 0.96, 0.48, +z.toFixed(4)], 0.48, 0.33, name === 'Front');
    paint.bevelBox(side * 0.95, 1.03, fifthWheelZ - 0.04, 0.49, 0.13, 2.12, 0.055, enamel);
    s.box(side * 0.99, 0.54, fifthWheelZ - 1.06, 0.46, 0.64, 0.065, rubber);
    s.tube([side * 0.88, 0.81, -0.66], [side * 0.88, 0.81, 0.47], 0.274, 0.274, 10, alloy);
    for (const z of [-0.48, 0.3])
      s.tube([side * 0.88, 0.81, z], [side * 0.88, 0.81, z + 0.075], 0.291, 0.291, 10, iron);
    for (const [y, x] of [
      [0.59, 1.08],
      [0.89, 1.0],
    ])
      s.box(side * x, y, 1.02, 0.32, 0.12, 0.83, alloy);
  }
  shell(
    paint,
    [
      [1.17, 0.77, 0.93, 1.73],
      [1.65, 0.72, 0.97, 1.78],
      [2.76, 0.63, 0.87, 1.6],
      [3.04, 0.56, 0.88, 1.55],
    ],
    enamel,
  );
  for (const side of sides) {
    shell(
      paint,
      [
        [1.52, 0.25, 0.92, 1.1, side * 0.92],
        [1.78, 0.26, 1.02, 1.29, side * 0.92],
        [2.54, 0.26, 1.0, 1.28, side * 0.92],
        [2.92, 0.25, 0.82, 1.14, side * 0.92],
      ],
      enamel,
    );
    s.bevelBox(side * 0.92, 1.12, 2.89, 0.44, 0.22, 0.21, 0.04, ink);
    s.panel(side * 0.92, 1.13, 3.0, '+z', 0.31, 0.125, ivory);
  }
  s.bevelBox(0, 1.17, 3.05, 1.08, 0.83, 0.13, 0.075, alloy);
  s.box(0, 1.19, 3.124, 0.88, 0.63, 0.02, ink);
  for (let x = -0.36; x < 0.41; x += 0.12) s.box(x, 1.19, 3.145, 0.048, 0.59, 0.04, alloy);
  s.bevelBox(0, 0.6, 3.07, 2.26, 0.23, 0.17, 0.055, alloy);
  // The windscreen opening has a split mullion, a dashboard and an actual view along the bonnet.
  shell(
    paint,
    [
      [-0.94, 0.95, 1.05, 1.47],
      [-0.63, 1.07, 0.99, 1.48],
      [1.43, 1.06, 0.99, 1.48],
      [1.57, 0.94, 1.12, 1.77],
    ],
    enamel,
  );
  shell(
    paint,
    [
      [-0.97, 0.95, 1.67, 2.74],
      [-0.79, 1.02, 1.67, 2.96],
      [-0.29, 1.03, 1.67, 2.96],
      [-0.17, 0.98, 1.67, 2.67],
    ],
    enamel,
  );
  // Rear sleeper window, pressed belt and gladhand lines remain visible above the open fifth wheel.
  s.bevelBox(0, 2.39, -0.961, 1.27, 0.48, 0.055, 0.039, ink);
  s.box(0, 2.4, -0.999, 1.1, 0.32, 0.021, '#57818a');
  s.box(0, 2.4, -1.013, 0.054, 0.35, 0.024, iron);
  s.box(0, 1.95, -0.969, 1.88, 0.135, 0.041, cap);
  // Glazing has a front face only. A seated driver sees the street through the opening.
  // The solid outer doors carry a lower stamping, recessed glass and window frame on their own hinge.
  const out: [number, number, number] = [0, 2.15, 0.62];
  s.quad([-1.0, 1.8, 1.43], [1.0, 1.8, 1.43], [1.0, 2.685, 1.2], [-1.0, 2.685, 1.2], out, '#6e99a2');
  s.box(0, 2.726, 0.61, 2.03, 0.112, 1.54, cap);
  s.panel(0, 2.653, 0.62, '-y', 1.98, 1.52, '#4a5458');
  for (const side of sides) {
    const pivot: [number, number, number] = [side * 1.04, 1.05, 1.34];
    const doorPaint = new Shape();
    const door = w.part(side > 0 ? 'doorFL' : 'doorFR', pivot, (t) => {
      doorPaint.box(0, 0.41, -0.66, 0.088, 0.81, 1.36, enamel);
      t.box(side * 0.044, 0.55, -0.65, 0.024, 0.12, 1.32, cap);
      const q = (x: number, y: number, z: number): [number, number, number] => [side * x, y, z];
      t.quad(
        q(0.0, 0.79, -1.31),
        q(0.0, 0.79, 0.0),
        q(-0.04, 1.64, -0.14),
        q(-0.04, 1.64, -1.31),
        q(-0.6, 1, -0.6),
        '#547c87',
      );
      doorPaint.beam(q(0, 0.79, -1.31), q(-0.04, 1.64, -1.31), 0.09, enamel);
      doorPaint.beam(q(-0.04, 1.64, -1.31), q(-0.04, 1.64, -0.14), 0.075, enamel);
      t.box(side * 0.048, 0.71, -1.11, 0.04, 0.06, 0.22, ink);
    });
    w.assembly.paint(door, doorPaint, w.paint, 0.76, 0.085);
    w.hinges.push({ node: door, angle: -side * 1.16 });
  }
  for (const side of sides) {
    s.beam([side * 0.36, 1.65, -0.965], [side * 0.39, 1.22, -1.13], 0.059, side > 0 ? '#b74738' : '#526a83');
    s.beam([side * 0.39, 1.22, -1.13], [side * 0.2, 1.06, -1.07], 0.059, side > 0 ? '#b74738' : '#526a83');

    s.beam([side * 1.045, 1.78, 1.43], [side * 1.0, 2.69, 1.21], 0.055, iron);
    s.box(side * 0.96, 2.21, -0.085, 0.12, 0.87, 0.13, cap);

    s.box(side * 1.065, 2.38, -0.56, 0.055, 0.32, 0.41, ink);
    s.box(side * 1.097, 2.395, -0.56, 0.022, 0.21, 0.32, '#51818b');
    s.beam([side * 1.03, 1.92, 1.05], [side * 1.34, 2.24, 0.99], 0.052, iron);
    s.bevelBox(side * 1.34, 2.29, 0.99, 0.13, 0.36, 0.17, 0.028, alloy);
    s.tube([side * 1.066, 1.24, -0.84], [side * 1.066, 2.5, -0.84], 0.118, 0.118, 8, alloy);
    s.tube([side * 1.066, 2.48, -0.84], [side * 1.066, 3.16, -0.89], 0.071, 0.071, 8, iron);
    s.box(side * 0.47, 1.79, 0.31, 0.51, 0.17, 0.53, ink);
    s.box(side * 0.47, 2.03, 0.035, 0.48, 0.53, 0.14, blue);
  }

  shell(
    s,
    [
      [-0.25, 0.98, 2.66, 2.79],
      [0.79, 1.02, 2.68, 2.84],
      [1.35, 1.02, 2.68, 2.77],
    ],
    cap,
  );
  for (const x of [-0.78, -0.39, 0, 0.39, 0.78]) s.box(x, 2.78, 1.28, 0.13, 0.08, 0.17, amber);
  // A deep brow shades the cream-faced tach and road-speed dial. Air gauges and
  // the trailer brake controls form a separate centre stack within the driver's reach.
  s.box(0, 1.83, 1.25, 1.91, 0.23, 0.38, ink);
  s.bevelBox(0.32, 2.02, 1.18, 0.88, 0.28, 0.23, 0.03, '#53483f');
  for (const [x, r] of [
    [0.57, 0.086],
    [0.34, 0.086],
    [0.14, 0.047],
    [-0.008, 0.047],
  ]) {
    s.tube([x, 2.033, 1.066], [x, 2.033, 1.053], r + 0.009, r + 0.009, 12, alloy);
    s.tube([x, 2.033, 1.052], [x, 2.033, 1.048], r, r, 12, '#dfd3ab');
    for (const n of [-2, -1, 0, 1, 2])
      s.panel(x + Math.sin(n) * r * 0.72, 2.033 + Math.cos(n) * r * 0.72, 1.045, '-z', 0.011, 0.013, ink);
    s.beam([x, 2.033, 1.043], [x - r * 0.49, 2.033 + r * 0.33, 1.042], 0.011, '#a54936');
  }
  s.box(-0.26, 1.946, 1.13, 0.27, 0.21, 0.17, iron);
  for (const [x, c] of [
    [-0.33, amber],
    [-0.21, red],
  ] as const)
    s.bevelBox(x, 1.94, 1.035, 0.07, 0.07, 0.045, 0.01, c);
  s.panel(-0.57, 1.86, 1.055, '-z', 0.28, 0.039, alloy);
  const steering = w.part('steeringWheel', [0.475, 1.915, 0.83], (t) => {
    ring(t, [0, 0, 0], 0.158, 0.014, 'z', ink);
    for (const [x, y] of [
      [-0.14, 0.038],
      [0.14, 0.038],
      [0, -0.142],
    ])
      t.beam([0, -0.013, 0], [x, y, 0], 0.018, alloy);
    t.bevelBox(0, -0.008, -0.008, 0.116, 0.06, 0.043, 0.013, '#684b3e');
  });
  w.steeringWheel = steering;
  w.seat([0.47, 1.88, 0.31], [1.64, 0, 0.79]);
  w.assembly.socket('cabView', 0.45, 2.3, 0.23);
  w.assembly.socket('roofTop', 0, 2.84, 0.79);
  w.assembly.socket('fifthWheel', 0, pinHeight, fifthWheelZ);
  // Two jaws form a rear-facing V. The cylindrical pin seats in the throat above the drive axles.
  w.part('fifthWheel', [0, pinHeight, fifthWheelZ], (t) => {
    t.box(0, -0.14, 0, 0.76, 0.16, 0.61, iron);
    t.box(0, -0.055, 0.2, 0.83, 0.11, 0.39, ink);
    for (const side of sides) {
      t.taper(side * 0.279, -0.1, 0.31, 0.48, -0.105, side * 0.279, -0.1, 0.33, 0.5, 0, ink);
      t.beam([side * 0.225, -0.055, -0.23], [side * 0.43, -0.055, -0.47], 0.14, ink);
    }
  });
  s.box(0, 0.98, -0.93, 1.32, 0.079, 0.36, alloy);
  w.assembly.paint(w.assembly.root, paint, w.paint, 0.76, 0.085);
  markerRail(w, fifthWheelZ - 1.16, 0.76);
}

function trailerChassis(w: Workshop, flat: boolean) {
  const s = w.fixed,
    paint = new Shape();
  for (const side of sides) {
    s.box(side * 0.53, 0.99, -3.39, 0.19, 0.34, 8.38, ink);
    for (const [axle, z] of [trailerAxleZ + 0.51, trailerAxleZ - 0.51].entries())
      w.axle('Axle' + (axle + 1) + (side > 0 ? 'L' : 'R'), [side * 0.99, 0.47, z], 0.47, 0.33);
    s.box(side * 1.02, 0.57, -6.73, 0.44, 0.69, 0.065, rubber);
  }
  paint.box(0, 1.23, -3.32, 2.36, 0.16, 8.5, enamel);
  w.part('kingpin', [0, pinHeight, 0], (t) => {
    t.tube([0, 0, 0], [0, -0.16, 0], 0.069, 0.069, 10, alloy);
    t.tube([0, -0.145, 0], [0, -0.195, 0], 0.094, 0.094, 10, iron);
  });
  w.assembly.socket('roofTop', 0, flat ? 1.344 : 3.595, -3.32);
  w.assembly.socket('kingpin', 0, pinHeight, 0);
  w.part('landingLegs', [0, 0, -1.77], (t) => {
    for (const side of sides) {
      t.box(side * 0.81, 0.74, 0, 0.17, 0.83, 0.17, iron);
      t.box(side * 0.81, 0.28, 0, 0.105, 0.48, 0.105, alloy);
      t.box(side * 0.81, 0.058, 0, 0.32, 0.11, 0.4, ink);
    }
    t.beam([-0.81, 0.55, 0], [0.81, 1.04, 0], 0.061, iron);
  });
  markerRail(w, -7.55, 0.66);
  for (const [index, z] of [-0.72, -3.32, -5.98].entries())
    w.assembly.socket('cargo' + index, 0, flat ? 1.344 : 1.31, z);
  for (const side of sides)
    for (let z = -7.12; z < 0.83; z += 0.85) {
      s.box(side * 1.186, 1.224, z, 0.035, 0.059, 0.45, ivory);
      s.box(side * 1.186, 1.224, z + 0.28, 0.035, 0.059, 0.1, flat ? amber : red);
    }
  w.assembly.paint(w.assembly.root, paint, w.paint, 0.76, 0.085);
}

export function boxTrailer(w: Workshop) {
  trailerChassis(w, false);
  const s = w.fixed,
    paint = new Shape();
  // Independent walls around a hollow cargo bay. Sliding rear leaves can uncover the actual load.
  for (const side of sides) {
    s.box(side * 1.14, 2.39, -3.32, 0.095, 2.15, 8.47, w.trim);
    paint.box(side * 1.195, 1.58, -3.32, 0.034, 0.4, 8.41, enamel);
    for (let z = -7.39; z < 0.9; z += 0.94) s.box(side * 1.195, 2.42, z, 0.033, 2.06, 0.047, alloy);
    paint.box(side * 1.212, 2.43, -3.23, 0.028, 0.8, 2.47, enamel);
    stencil(s, 'QUAY', [side * 1.231, 2.43, -3.23], side > 0 ? '+x' : '-x', 0.09, ivory);
  }
  s.box(0, 2.39, 0.88, 2.31, 2.15, 0.105, w.trim);
  s.bevelBox(0, 3.52, -3.32, 2.43, 0.15, 8.55, 0.045, alloy);
  for (const side of sides) {
    const door = w.part('rearDoor' + (side > 0 ? 'L' : 'R'), [side * 1.14, 1.31, -7.55], (t) => {
      const x = -side * 0.563;
      t.bevelBox(x, 1.075, 0, 1.104, 2.13, 0.118, 0.021, w.trim);
      t.box(x, 1.075, 0.061, 0.99, 2.01, 0.032, '#a79676');
      for (const y of [0.17, 0.82, 1.48, 2.01]) t.box(x, y, 0.085, 1.02, 0.066, 0.047, alloy);
      for (const edge of [-1, 1]) t.box(x + edge * 0.494, 1.075, 0.084, 0.048, 2.03, 0.046, iron);
      t.box(x, 1.075, -0.075, 0.065, 2.05, 0.065, iron);
      t.box(x - side * 0.105, 0.72, -0.113, 0.27, 0.052, 0.047, iron);
      for (const y of [0.37, 1.74]) t.box(-side * 0.12, y, -0.063, 0.32, 0.086, 0.052, alloy);
    });
    w.hinges.push({ node: door, angle: -side * Math.PI * 0.51 });
  }
  w.assembly.paint(w.assembly.root, paint, w.paint, 0.76, 0.085);
}

export function flatbedTrailer(w: Workshop) {
  trailerChassis(w, true);
  const s = w.fixed,
    paint = new Shape();
  for (let i = 0; i < 11; i++)
    s.box((i - 5) * 0.21, 1.327, -3.32, 0.204, 0.034, 8.43, i % 3 === 0 ? '#a27852' : '#bf986a');
  for (const side of sides) {
    paint.box(side * 1.127, 1.91, 0.82, 0.098, 1.22, 0.13, enamel);
    for (let z = -7.17; z < 0.69; z += 1.18) s.box(side * 1.18, 1.36, z, 0.083, 0.18, 0.15, iron);
  }
  for (const y of [1.57, 1.89, 2.28, 2.5]) paint.box(0, y, 0.82, 2.28, 0.085, 0.13, enamel);
  w.assembly.paint(w.assembly.root, paint, w.paint, 0.76, 0.085);
}

// Small entry for a game that only needs highway equipment.
export function createRoadFreight(
  kind: FreightKind,
  paint = kind === 'tractor' ? '#a94231' : '#286573',
  trim = ivory,
) {
  const w = new Workshop(paint, trim);
  ({ tractor: highwayTractor, box: boxTrailer, flatbed: flatbedTrailer })[kind](w);
  return w.finish(
    'road/' + { tractor: 'highway-tractor', box: 'box-trailer', flatbed: 'flatbed-trailer' }[kind],
  );
}
