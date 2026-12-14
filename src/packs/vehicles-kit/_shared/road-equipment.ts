import type { Vec3 } from "./modeling";
import { chrome, hardware, rubber, type Surfaces } from "./body-surfaces";
import { shellCab, type Design } from "./design";

export function stepsAndRoofRails(design: Design, far: boolean, surfaces: Surfaces, roof: Surfaces) {
  if (design.garage && design.addOns.includes("sideSteps") && !design.addOns.includes("bed")) {
    for (const side of [-1, 1]) {
      const x = side * (design.width / 2 + 0.04);
      const y = Math.max(0.13, design.clearance + 0.025);
      if (far) surfaces.lit.panel(x, y, 0, side > 0 ? "+x" : "-x", design.base * 0.68, 0.07, chrome);
      else surfaces.lit.box(x, y, 0, 0.17, 0.072, design.base * 0.68, chrome, true);
    }
  }
  if (design.addOns.includes("roofRack")) {
    const [, rear, front] = shellCab(design),
      y = design.height + 0.153;
    for (const side of [-1, 1]) {
      const x = side * design.width * 0.28;
      if (far)
        roof.lit.panel(x, y, (rear + front) / 2, side === 1 ? "+x" : "-x", front - rear, 0.081, rubber);
      else {
        roof.lit.box(x, y, (rear + front) / 2, 0.074, 0.081, front - rear, chrome, true);
        for (const z of [rear + 0.19, front - 0.19])
          roof.lit.box(x, design.height + 0.05, z, 0.091, 0.14, 0.19, rubber, true);
      }
    }
  }
  if (design.addOns.includes("rackBars") && design.pixel.roof === "rack" && !far) {
    const [, rear, front] = design.cab;
    for (const t of [0.18, 0.5, 0.82]) {
      roof.lit.box(
        0,
        design.height + 0.153,
        rear + t * (front - rear),
        design.width * 0.7,
        0.047,
        0.083,
        rubber,
        true
      );
    }
  }
}

export function externalSpareWheel(
  design: Design,
  part: (name: string) => Surfaces,
  end: number,
  near: boolean,
  far: boolean
) {
  if (design.addOns.includes("spareWheel")) {
    const gate = part("tailgate");
    const z = -end - 0.074,
      y = design.tail + 0.023,
      radius = design.radius * 0.91;
    if (near) {
      const edge = design.width * 0.37;
      for (const h of [design.tail - 0.18, design.tail + 0.23]) {
        gate.lit.box(edge, h, -end - 0.046, 0.12, 0.046, 0.071, "#636c6a");
      }
      gate.lit.box(-edge * 0.78, design.tail + 0.03, -end - 0.059, 0.172, 0.044, 0.065, rubber);
    }
    // The spare and its silver centre swing with the rear door.
    const n = far ? 6 : near ? 12 : 10;
    gate.lit.tube([0, y, z], [0, y, z - 0.178], radius, radius, n, rubber, false);
    if (far) {
      const disk = (i: number): Vec3 => [
        Math.sin((i * 2 * Math.PI) / n) * radius,
        y + Math.cos((i * 2 * Math.PI) / n) * radius,
        z - 0.178
      ];
      for (let i = 1; i < n - 1; i++) gate.lit.tri(disk(0), disk(i), disk(i + 1), [0, y, z], rubber);
      gate.lit.panel(0, y, z - 0.224, "-z", radius * 0.85, radius * 0.85, chrome);
    } else {
      gate.lit.tube([0, y, z - 0.178], [0, y, z - 0.198], radius, radius * 0.83, n, "#333a3b", false);
      gate.lit.tube([0, y, z - 0.198], [0, y, z - 0.204], radius * 0.83, radius * 0.54, n, rubber, false);
      gate.lit.tube([0, y, z - 0.205], [0, y, z - 0.222], radius * 0.54, radius * 0.48, n, chrome);
      if (near)
        for (let i = 0; i < 5; i++) {
          const a = (2 * Math.PI * i) / 5;
          gate.lit.panel(
            Math.sin(a) * radius * 0.31,
            y + Math.cos(a) * radius * 0.31,
            z - 0.224,
            "-z",
            0.042,
            0.041,
            rubber
          );
        }
    }
  }
}

export function roofLadder(design: Design, end: number, far: boolean, roof: Surfaces) {
  if (design.addOns.includes("ladder")) {
    const z = -end - 0.103,
      cx = design.width * 0.306;
    const low = design.belt - 0.11,
      high = design.height + 0.042;
    for (const x of [cx - 0.17, cx + 0.17]) {
      if (far) roof.lit.panel(x, (high + low) / 2, z, "-z", 0.042, high - low, hardware(design));
      else {
        roof.lit.box(x, (high + low) / 2, z, 0.039, high - low, 0.046, hardware(design));
        for (const y of [low + 0.12, high - 0.13])
          roof.lit.box(x, y, z + 0.059, 0.038, 0.04, 0.119, rubber);
      }
    }
    const rungs = far ? 3 : 6;
    for (let i = 0; i < rungs; i++) {
      const y = low + 0.075 + (i * (high - low - 0.2)) / (rungs - 1);
      if (far) roof.lit.panel(cx, y, z - 0.026, "-z", 0.31, 0.038, hardware(design));
      else roof.lit.box(cx, y, z - 0.009, 0.309, 0.034, 0.034, hardware(design));
    }
  }
}
