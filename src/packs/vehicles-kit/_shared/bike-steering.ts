// The fork steers about the head tube, carrying the front wheel and its fender.
import { type Lod } from "./design";
import { Shape, WHITE, type Vec3 } from "./modeling";
import { dark } from "./bike-parts";
import { type BikeFrameGeometry } from "./bike-dimensions";

function mudguard(shape: Shape, x: number, z: number, radius: number, halfWidth: number, lod: Lod) {
  const steps = lod === "near" ? 8 : 4;
  const point = (i: number, side: number, ridge: boolean): Vec3 => {
    const angle = -1.12 + (i * 2.19) / steps;
    const r = radius + (ridge ? 0.052 : 0.026);
    return [
      x + side * (ridge ? halfWidth * 0.57 : halfWidth),
      radius + r * Math.cos(angle),
      z + r * Math.sin(angle)
    ];
  };
  for (let i = 0; i < steps; i++) {
    const inside: Vec3 = [x, radius, z];
    shape.quad(
      point(i, -1, true),
      point(i, 1, true),
      point(i + 1, 1, true),
      point(i + 1, -1, true),
      inside,
      WHITE
    );
    for (const side of [-1, 1])
      shape.quad(
        point(i, side, false),
        point(i, side, true),
        point(i + 1, side, true),
        point(i + 1, side, false),
        inside,
        "#676767"
      );
  }
}

export function steeringFork(frame: BikeFrameGeometry) {
  const { far, bike, r, a, neck, diamond, damage, frameRod, fork, metal, gy, gz, gx, near, lod } = frame;
  for (const side of far ? [0] : [-1, 1]) {
    const x = side * (bike.tyre / 2 + 0.025);
    const tip: Vec3 = [x, r, a],
      crown: Vec3 = [x * 0.88, neck[1], neck[2]];
    const radius = diamond ? 0.02 : 0.033;
    if (damage === "dented" && !far) {
      const buckle: Vec3 = [x + 0.18, r + (neck[1] - r) * 0.54, a + 0.075];
      frameRod(fork.lit, tip, buckle, radius, metal);
      frameRod(fork.lit, buckle, crown, radius * 1.13, "#737d81");
    } else frameRod(fork.lit, tip, crown, radius, dark);
  }
  if (far) {
    if (!diamond) {
      const valanced = bike.addOns.includes("valancedFender");
      const tip = a + (r + (valanced ? .06 : .052)) * Math.sin(valanced ? 1.17 : 1.07);
      fork.paint.quad([-bike.tyre/2,2*r+.05,a], [bike.tyre/2,2*r+.05,a],
        [bike.tyre/2,r+.14,tip], [-bike.tyre/2,r+.14,tip], [0,r,a], WHITE);
    }
    fork.lit.panel(0, gy, gz, "+z", 2*(gx+.047), .05, dark);
    fork.lit.panel(0, (neck[1]+gy)/2, gz, "+z", .035, gy-neck[1], metal);
  }
  if (damage !== "wrecked" && !near && bike.addOns.includes("mirrors")) {
    for (const sign of damage === "dented" ? [-1] : [-1, 1]) {
      fork.lit.panel(sign*(gx+.033), gy+.151, gz+.075, "+z", .095, .073, dark);
      fork.lit.panel(sign*gx, gy+.072, gz+.072, "+z", .014, .145, metal);
    }
  }
  if (!far) {
    frameRod(fork.lit, neck, [0, gy - 0.041, gz + 0.049], 0.03, dark);
    for (const side of [-1, 1]) {
      frameRod(
        fork.lit,
        [0, gy - 0.041, gz + 0.049],
        [side * gx * 0.7, gy - 0.006, gz + 0.015],
        0.018,
        metal
      );
      frameRod(
        fork.lit,
        [side * gx * 0.7, gy - 0.006, gz + 0.015],
        [side * (gx + 0.047), gy, gz],
        0.025,
        dark
      );
      if (
        near &&
        bike.addOns.includes("mirrors") &&
        (damage === "intact" || (damage === "dented" && side === -1))
      ) {
        frameRod(
          fork.lit,
          [side * gx * 0.7, gy + 0.015, gz + 0.01],
          [side * (gx + 0.018), gy + 0.145, gz + 0.07],
          0.009,
          metal
        );
        fork.lit.bevelBox(side * (gx + 0.033), gy + 0.151, gz + 0.075, 0.095, 0.073, 0.035, 0.006, dark);
        fork.lit.panel(side * (gx + 0.033), gy + 0.152, gz + 0.055, "-z", 0.079, 0.05, metal);
      }
    }
    if (!diamond) mudguard(fork.paint, 0, a, r, bike.tyre * 0.69, lod);
  }
}

export function valancedFender(frame: BikeFrameGeometry) {
  const { bike, far, r, a, fork, near, metal } = frame;
  if (bike.addOns.includes("valancedFender") && !far) {
    // Deep painted skirts wrap the front wheel, with a rolled chrome edge.
    for (const side of [-1, 1]) {
      const x = side * (bike.tyre * 0.68 + 0.008);
      const centre: Vec3 = [0, r, a];
      for (let i = 0; i < 8; i++) {
        const point = (step: number, radius: number): Vec3 => {
          const angle = -1.36 + (step * 2.53) / 8;
          return [x, r + Math.cos(angle) * radius, a + Math.sin(angle) * radius];
        };
        fork.paint.quad(
          point(i, r + 0.06),
          point(i + 1, r + 0.06),
          point(i + 1, r - 0.034),
          point(i, r - 0.034),
          centre,
          WHITE
        );
        if (near)
          fork.lit.quad(
            point(i, r - 0.034),
            point(i + 1, r - 0.034),
            point(i + 1, r - 0.043),
            point(i, r - 0.043),
            centre,
            metal
          );
      }
    }
  }
}
