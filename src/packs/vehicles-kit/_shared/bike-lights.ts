// Headlamp housings, hanging crash fittings, reflectors and two-wheeler signals.
import { reflectorCentre } from "./bike-design";
import { WHITE, type Vec3 } from "./modeling";
import { dark } from "./bike-parts";
import { type BikeFrameGeometry } from "./bike-dimensions";

export function lampGeometry(frame: BikeFrameGeometry) {
  const { bike, diamond, gy, scooter, a, neck } = frame;
  const tokyo = bike.style === "tokyo" && !diamond,
    european = bike.style === "european";
  const desert = bike.style === "middle-east" && !diamond;
  const lightY = diamond ? gy - 0.125 : scooter ? gy + 0.001 : gy - 0.14;
  const headZ = bike.addOns.includes("basket") ? a + 0.184 : neck[2] + (scooter ? 0.108 : 0.16);
  const headWidth = diamond
    ? 0.074
    : tokyo
      ? 0.242
      : european
        ? 0.224
        : desert
          ? 0.233
          : scooter
            ? 0.208
            : 0.19;
  return { ...frame, tokyo, european, desert, lightY, headZ, headWidth };
}

type BikeLampGeometry = ReturnType<typeof lampGeometry>;

export function headlampHousing(lamp: BikeLampGeometry) {
  const { far, tokyo, desert, fork, lightY, headZ, headWidth, body, neck, scooter, near, metal } = lamp;
  if (!far && (tokyo || desert)) {
    const wy = tokyo ? 0.155 : 0.195;
    fork.paint.bevelBox(0, lightY, headZ - 0.068, headWidth * 1.34, wy + 0.029, 0.124, 0.025, WHITE);
    fork.lit.panel(0, lightY, headZ - 0.003, "+z", headWidth, wy * 0.9, dark);
    if (tokyo) {
      // The slot pair belongs to the leg shield below the independently steered lamp cowl.
      for (const dy of [0.067, 0.105])
        body.lit.panel(0, neck[1] - dy, neck[2] + 0.09, "+z", 0.173, 0.018, "#687470");
    } else {
      for (const side of [-1, 1])
        fork.lit.box(side * 0.14, lightY - 0.003, headZ + 0.014, 0.016, 0.207, 0.024, "#b0b6ad", true);
    }
  } else if (!far) {
    const housing = scooter ? fork.paint : fork.lit;
    housing.tube(
      [0, lightY, headZ - 0.125],
      [0, lightY, headZ - 0.011],
      headWidth * 0.43,
      headWidth * 0.58,
      near ? 10 : 6,
      scooter ? WHITE : dark
    );
    fork.lit.tube(
      [0, lightY, headZ - 0.009],
      [0, lightY, headZ],
      headWidth * 0.576,
      headWidth * 0.53,
      near ? 10 : 6,
      metal,
      false
    );
  }
}

export function headlampCondition(lamp: BikeLampGeometry) {
  const { damage, fork, lightY, headZ, headWidth, tokyo, desert, european, far, diamond, near, frameRod } =
    lamp;
  if (damage === "intact") {
    fork.lamp(
      "head",
      [0, lightY, headZ + 0.002],
      1,
      headWidth * (tokyo || desert ? 0.91 : 0.79),
      headWidth * (european ? 0.79 : tokyo ? 0.44 : 0.68),
      european && !far
    );
  } else if (!far || damage === "dented") {
    // The housing has an empty socket. A split piece of cowl and the broken lamp
    // hang off the exposed side of the fork, outside the chassis silhouette.
    const centre: Vec3 = [0, lightY, headZ - 0.018];
    if (!far) fork.lit.panel(0, lightY, headZ + 0.004, "+z", headWidth * 0.79, headWidth * 0.58, "#252b30");
    if (damage === "dented") {
      const anchor: Vec3 = [0.11, lightY - 0.042, headZ];
      const tip: Vec3 = [diamond ? 0.23 : 0.31, lightY - (diamond ? 0.18 : 0.235), headZ + 0.09];
      if (near) frameRod(fork.lit, anchor, tip, 0.012, "#414b47");
      if (near)
        fork.lit.bevelBox(tip[0], tip[1], tip[2], diamond ? 0.083 : 0.12, 0.083, 0.102, 0.014, dark);
      if (!near) {
        const half = diamond ? .0415 : .06;
        const edge: Vec3 = [tip[0]+half, tip[1]+.0275, tip[2]+.037];
        fork.lit.tri(tip, edge, [tip[0]+half-.014, tip[1]+.0275, tip[2]+.051], centre, dark);
        if (far) { fork.paint.tri(anchor, edge, tip, centre, WHITE); return; }
      }
      const corner: Vec3 = [tip[0] - 0.053, tip[1] - 0.025, tip[2] + 0.056];
      fork.lit.tri(tip, corner, [tip[0] + 0.021, tip[1] + 0.028, tip[2] + 0.04], centre, "#596461");
      if (!diamond) {
        const back: Vec3 = [0.1, lightY - 0.09, headZ - 0.25];
        const torn: Vec3 = [tip[0] - 0.043, tip[1] + 0.094, tip[2] - 0.13];
        fork.paint.quad(anchor, back, torn, tip, centre, WHITE);
        fork.lit.tri(torn, [tip[0] - 0.064, tip[1] + 0.061, tip[2] - 0.064], tip, centre, "#464e4c");
      }
    }
  }
}

export function rearBikeLamps(lamp: BikeLampGeometry) {
  const {
    diamond,
    a,
    scooter,
    r,
    sy,
    far,
    body,
    near,
    damage,
    bike,
    tokyo,
    european,
    fork,
    lightY,
    headZ
  } = lamp;
  const tailZ = diamond ? -a - 0.218 : -a - (scooter ? 0.184 : 0.145);
  const tailY = diamond ? 2 * r + 0.057 : sy - (scooter ? 0.115 : 0.039);
  if (!diamond && !far) body.lit.box(0, tailY, tailZ + 0.029, 0.194, 0.087, 0.052, dark, true);
  if (diamond && (near || damage === "intact"))
    body.lit.panel(...reflectorCentre(bike), "-z", 0.076, 0.05, "#eb403e");
  else if (!diamond) {
    body.lamp(
      "brake",
      [0, tailY, tailZ],
      -1,
      tokyo ? 0.187 : european ? 0.109 : 0.153,
      european ? 0.084 : 0.069,
      european && !far
    );
    for (const side of [-1, 1]) {
      const channel = side > 0 ? "indicatorLeft" : "indicatorRight";
      if (damage === "intact" || side === -1)
        fork.lamp(channel, [side * 0.176, lightY - 0.053, headZ - 0.014], 1, 0.061, 0.04);
      body.lamp(channel, [side * 0.144, tailY - 0.014, tailZ - 0.004], -1, 0.055, 0.036);
    }
  }
}
