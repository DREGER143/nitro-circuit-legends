import { roadCabin } from "./road-cabin";
// Place seats, footwells, dashboard and the driver-side steering wheel.
import { type Vec3 } from "./modeling";
import { cabinFloor, hasBenches, pedalPoint, seatPositions, seatX, steerZ, steerY, type Design, type Damage } from "./design";
import { Surfaces, benchBack, benchCushion, rubber, hardware, liner, ink, cloth } from "./body-surfaces";

// Fit seats, head rests, dashboard and steering wheel to the design sockets.
export function cabinFittings(design: Design, surfaces: Surfaces, damage: Damage) {
  for (const side of [-1, 1]) {
    const [x, y, z] = pedalPoint(design, side);
    surfaces.lit.box(x, y - 0.011, z, side === 1 ? 0.105 : 0.075, 0.022, 0.095, rubber);
  }
  if (roadCabin(design, surfaces, damage)) {
    dashboardAndWheel(design, surfaces, seatX(design), true);
    return;
  }
  const xSeat = seatX(design),
    seatColor = damage === "wrecked" ? "#383b3d" : design.addOns.includes("roofSign") ? "#70695a" : cloth;
  for (const [x, y, z] of seatPositions(design)) {
    if (hasBenches(design)) {
      // The pelvis sits toward the back of the cushion, leaving a padded lip beneath the thighs.
      surfaces.lit.taper(x, z + 0.055, 0.5, 0.48, y - 0.095, x, z + 0.055, 0.54, 0.5, y, benchCushion);
      surfaces.lit.taper(x, z - 0.18, 0.53, 0.075, y - 0.013, x, z - 0.25, 0.49, 0.09, y + 0.49, benchBack);
      const floor = cabinFloor(design);
      const height = y - 0.095 - floor;
      surfaces.lit.box(x, floor + height / 2, z - 0.07, 0.12, height + 0.012, 0.12, hardware(design), true);
      continue;
    }
    if (design.addOns.includes("bed")) {
      surfaces.lit.taper(x, z, 0.38, 0.4, y - 0.13, x, z, 0.435, 0.47, y + 0.003, seatColor);
    } else {
      surfaces.lit.bevelBox(x, y - 0.067, z, 0.426, 0.139, 0.455, 0.033, seatColor);
    }
    const lift = 0.21;
    surfaces.lit.taper(
      x,
      z - 0.193,
      0.427,
      0.112,
      y - 0.019,
      x,
      z - 0.266,
      0.358,
      0.092,
      y + 0.383 + lift,
      seatColor
    );
    surfaces.lit.box(x, y + 0.405 + lift, z - 0.268, 0.13, 0.09, 0.055, rubber);
    surfaces.lit.taper(
      x,
      z - 0.277,
      0.242,
      0.113,
      y + 0.41 + lift,
      x,
      z - 0.284,
      0.211,
      0.096,
      y + 0.546 + lift,
      seatColor
    );
    if (design.addOns.includes("roofSign") && damage !== "wrecked") {
      surfaces.lit.panel(x, y + 0.48 + lift, z - 0.22, "+z", 0.187, 0.093, "#d9d6c6");
    }
  }
  dashboardAndWheel(design, surfaces, xSeat);
}

function dashboardAndWheel(design: Design, surfaces: Surfaces, xSeat: number, coach = false) {
  const dashboardZ = coach ? steerZ(design)+.37 : design.cab[3] - 0.14;
  if (!coach) surfaces.lit.bevelBox(0, design.belt - 0.047, dashboardZ, design.width * 0.86, 0.153, 0.31, 0.038, liner);
  const driverSide = design.driverSide === "right" ? -1 : 1,
    x = driverSide * xSeat,
    y = steerY(design),
    z = steerZ(design);
  surfaces.lit.tube([x, y - 0.073, z + 0.025], [x, y - 0.105, dashboardZ], 0.047, 0.065, 6, rubber);
  const point = (angle: number): Vec3 => [
    x + 0.145 * Math.cos(angle),
    y + 0.145 * Math.sin(angle) * 0.87,
    z + 0.145 * Math.sin(angle) * 0.49
  ];
  const segments = design.pixel.compactDetail ? 8 : 12;
  for (let i = 0; i < segments; i++)
    surfaces.lit.tube(
      point((i * 2 * Math.PI) / segments),
      point(((i + 1) * 2 * Math.PI) / segments),
      0.018,
      0.018,
      design.pixel.compactDetail ? 4 : 5,
      rubber,
      false
    );
  for (const angle of [0, Math.PI, 1.5 * Math.PI])
    surfaces.lit.tube([x, y, z], point(angle), 0.018, 0.012, 4, "#444d50", false);
  surfaces.lit.box(x, y, z, 0.111, 0.064, 0.042, liner);
  if (coach) return;
  surfaces.lit.box(x, design.belt + 0.045, dashboardZ - 0.033, 0.36, 0.058, 0.13, "#283136");
  const ventZ = dashboardZ - 0.158;
  for (const side of [-1, 1])
    surfaces.lit.panel(side * design.width * 0.3, design.belt - 0.038, ventZ, "-z", 0.118, 0.037, ink);
}
