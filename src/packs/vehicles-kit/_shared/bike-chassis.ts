// Build the bicycle drivetrain, scooter apron, roadster cradle, saddle and crash cover.
import { enamelLoft } from "./bike-finish";
import { pillionPeg } from "./bike-design";
import { WHITE, type Vec3 } from "./modeling";
import { lathe } from "./vehicle-forms";
import { dark } from "./bike-parts";
import { type BikeFrameGeometry } from "./bike-dimensions";

export function bicycleDrivetrain(frame: BikeFrameGeometry) {
  const { frameRod, body, collar, sy, sz, metal, bike, damage, r, a, crank, bottom, near } = frame;
  frameRod(body.lit, collar, [0, sy, sz], 0.018, metal);
  if (bike.addOns.includes("rearRack")) {
    if (damage === "dented") {
      // Its front mounts hold. The rear mounting stay has let go on the near side.
      const rail = (side: number, u: number): Vec3 => [
        side * 0.09 + u * 0.26,
        2 * r + 0.068 - u * 0.37 - side * u * 0.075,
        -a + 0.21 - u * 0.56
      ];
      for (const side of [-1, 1]) frameRod(body.lit, rail(side, 0), rail(side, 1), 0.023, metal);
      for (const u of [0, 0.53, 1]) frameRod(body.lit, rail(-1, u), rail(1, u), 0.018, metal);
      frameRod(body.lit, [0.06, r + 0.016, -a], rail(1, 0.72), 0.014, dark);
      body.lit.box(0.26, 2 * r - 0.29, -a - 0.35, 0.099, 0.055, 0.023, "#ae4c3d");
    } else {
      body.lit.box(0, 2 * r + 0.068, -a, 0.17, 0.023, 0.43, dark, true);
      for (const side of [-1, 1])
        frameRod(
          body.lit,
          [side * 0.053, r + 0.016, -a],
          [side * 0.074, 2 * r + 0.055, -a - 0.14],
          0.012,
          metal
        );
    }
  }
  const ring = 0.094;
  lathe(
    crank.lit,
    0.054,
    bottom[1],
    bottom[2],
    [
      [0, ring * 0.68, metal],
      [0, ring, metal],
      [0.014, ring, metal],
      [0.014, ring * 0.68, metal]
    ],
    near ? 12 : 6
  );
  for (const side of [-1, 1]) {
    const z = bottom[2] + side * (bike.foot[2] - bottom[2]);
    frameRod(crank.lit, [side * 0.07, bottom[1], bottom[2]], [side * 0.08, bottom[1], z], 0.016, metal);
    if (!near) crank.lit.box(side * bike.foot[0], bottom[1] - 0.017, z, 0.102, 0.034, 0.075, dark);
  }
  for (const h of [-0.067, 0.067])
    frameRod(body.lit, [0.064, bottom[1] + h, bottom[2]], [0.064, r + h * 0.43, -a], 0.008, "#626d72");
}

export function stepThroughBody(frame: BikeFrameGeometry) {
  const { far, bike, body, a, sy, r, neck, gy, near, metal } = frame;
  if (far && bike.addOns.includes("topBox")) {
    // The large case defines the back of this silhouette. Keep the apron and small wheels legible.
    enamelLoft(body, bike, frame.lod,
      [
        [-a - 0.14, sy - 0.035, 0.17],
        [-a + 0.03, r - 0.018, 0.15],
        [0.014, r + 0.044, 0.155]
      ]
    );
  } else
    enamelLoft(body, bike, frame.lod,
      [
        [-a - 0.17, sy - 0.13, 0.13],
        [-a + 0.05, r - 0.018, 0.15],
        [-0.01, r + 0.038, 0.16],
        [0.015, sy - 0.113, 0.175],
        [-0.16, sy - 0.025, 0.205],
        [-a - 0.09, sy - 0.024, 0.175]
      ]
    );
  enamelLoft(body, bike, frame.lod,
    [
      [0.19, r * 0.88, 0.171],
      [0.39, r * 0.91, 0.172],
      [neck[2] + 0.086, gy - 0.29, 0.205],
      [neck[2] + 0.008, gy - 0.181, 0.145],
      [neck[2] - 0.088, gy - 0.26, 0.14]
    ]
  );
  if (!far) {
    body.paint.box(0, bike.foot[1] - 0.045, 0.1, 0.39, 0.078, 0.53, WHITE, true);
    body.lit.box(0, bike.foot[1] - 0.004, 0.09, 0.34, 0.008, 0.45, dark, true);
    if (near)
      for (const side of [-1, 1]) {
        const bump = body.paint.mark();
        body.paint.bevelBox(side * 0.16, sy - 0.236, -a * 0.75, 0.14, 0.21, 0.59, 0.028, WHITE);
        body.paint.gradeY(bump, sy - 0.34, sy - 0.13, 0.66, 1);

        for (const i of [-1, 0, 1])
          body.lit.panel(
            side * 0.232,
            sy - 0.228 + i * 0.034,
            -a * 0.78,
            side > 0 ? "+x" : "-x",
            0.23,
            0.014,
            "#596b69"
          );
      }
  }
}

export function roadsterBody(frame: BikeFrameGeometry) {
  const { body, sy, neck, a, far, r, near, bike, frameRod, metal, damage } = frame;
  enamelLoft(body, bike, frame.lod,
    [
      [0.016, sy - 0.018, 0.12],
      [neck[2] - 0.1, sy + 0.026, 0.13],
      [neck[2] - 0.068, sy + 0.159, 0.11],
      [neck[2] - 0.18, sy + 0.225, 0.157],
      [0.04, sy + 0.178, 0.174],
      [-0.077, sy + 0.06, 0.112]
    ]
  );
  enamelLoft(body, bike, frame.lod,
    [
      [-a - 0.135, sy - 0.068, 0.097],
      [-0.03, sy - 0.152, 0.13],
      [-0.04, sy - 0.081, 0.16],
      [-a * 0.6, sy - 0.041, 0.164],
      [-a - 0.08, sy + 0.026, 0.12]
    ]
  );
  if (!far) body.lit.box(0, r + 0.118, -0.008, 0.3, 0.29, 0.38, dark);
  if (!far) {
    for (const side of [-1, 1]) {
      frameRod(body.lit, [side * 0.1, r, -a], [side * 0.13, r + 0.047, -0.02], 0.041, dark);
      frameRod(
        body.lit,
        [side * 0.11, r + 0.07, -a + 0.08],
        [side * 0.145, sy - 0.028, -0.38],
        0.031,
        metal
      );
      frameRod(body.lit, [side * 0.12, r + 0.06, 0.115], neck, 0.031, metal);
    }
    frameRod(body.lit, [-0.16, r + 0.113, 0.23], [-0.18, r - 0.018, -0.09], 0.029, metal);
    frameRod(body.lit, [-0.18, r - 0.018, -0.09], [-0.207, r + 0.039, -a - 0.053], 0.067, metal);
    for (let i = 0; i < (near ? 5 : 2); i++)
      body.lit.box(
        0,
        r + 0.199 + i * 0.033,
        0.061,
        0.34,
        0.012,
        0.19,
        damage === "dented" ? "#717c7d" : "#a3acaf",
        true
      );
    if (near) body.lit.box(0, sy + 0.217, neck[2] - 0.2, 0.055, 0.015, 0.061, metal);
  }
}

export function looseSideCover(frame: BikeFrameGeometry) {
  const { damage, far, diamond, a, sy, r, scooter, body, near } = frame;
  if (damage === "dented" && !diamond) {
    // A loose side cover pivots on its remaining front fastener.
    const z = -a * 0.46,
      y = sy - 0.16;
    const inside: Vec3 = [0, r, z];
    const surface = (u: number, v: number, lip = 0): Vec3 => [
      0.246 + 0.137 * v + lip,
      y - 0.037 * u - (scooter ? 0.295 : 0.335) * v,
      z + 0.18 - 0.39 * u - 0.065 * v
    ];
    const top = surface(0.1, 0),
      rear = surface(0.89, 0);
    const corner = surface(1, 0.24),
      heel = surface(0.9, 0.9);
    const foot = surface(0.65, 1),
      nose = surface(0.1, 0.89);
    if (far) { body.paint.quad(top, rear, heel, foot, inside, WHITE); return; }
    body.paint.quad(top, rear, corner, heel, inside, WHITE);
    body.paint.quad(top, heel, foot, nose, inside, WHITE);
    body.paint.tri(top, nose, surface(0, 0.18), inside, WHITE);
    if (near) {
      body.lit.panel(0.239, y + 0.037, z, "+x", 0.38, 0.14, "#393f42");
      body.lit.tube([0.236, y + 0.057, z + 0.14], top, 0.012, 0.012, 4, "#83877e", false);
      // The one exposed tab and two shallow moulded slots stay within the panel.
      body.lit.quad(
        surface(0.25, 0.54, 0.003),
        surface(0.74, 0.54, 0.003),
        surface(0.74, 0.59, 0.003),
        surface(0.25, 0.59, 0.003),
        inside,
        "#505c5d"
      );
      body.lit.quad(
        surface(0.25, 0.68, 0.003),
        surface(0.65, 0.68, 0.003),
        surface(0.65, 0.73, 0.003),
        surface(0.25, 0.73, 0.003),
        inside,
        "#505c5d"
      );
      body.lit.box(top[0] + 0.004, top[1], top[2], 0.012, 0.034, 0.038, "#8b928a", true);
    }
  }
}

export function saddleAndCarrier(frame: BikeFrameGeometry) {
  const { bike, far, sy, frameRod, body, a, metal, r, sz, diamond, trim, scooter, near } = frame;
  if (bike.addOns.includes("carrier") && !far) {
    const y = sy + 0.047;
    for (const side of [-1, 1]) {
      frameRod(body.lit, [side * 0.117, y, -a + 0.044], [side * 0.117, y, -a - 0.27], 0.014, metal);
      frameRod(body.lit, [side * 0.091, r + 0.09, -a], [side * 0.117, y, -a - 0.2], 0.014, metal);
    }
    for (const z of [-a, -a - 0.13, -a - 0.265]) body.lit.box(0, y, z, 0.233, 0.022, 0.032, metal);
  }
  // Saddle top is the contact surface; the seat socket is the rider's hips.
  const back = bike.pillion ? bike.pillion[2] - 0.14 : sz - 0.118;
  const width = diamond ? 0.095 : 0.153;
  const backY = bike.pillion?.[1] ?? sy;
  if (!far || diamond)
    body.lit.loft(
      [
        [back, backY - 0.045, width * 0.85],
        [sz + 0.14, sy - 0.057, width * 0.62],
        [sz + 0.145, sy - 0.01, width * 0.65],
        [sz - 0.04, sy + 0.001, width],
        [back + 0.04, backY + 0.001, width]
      ],
      dark
    );
  if (!diamond && !far) {
    for (const side of [-1, 1])
      if (!scooter)
        body.lit.box(side * bike.foot[0], bike.foot[1] - 0.012, bike.foot[2], 0.105, 0.024, 0.058, dark);
    if (near && bike.pillion) {
      for (const side of [-1, 1]) {
        const [x, y, z] = pillionPeg(bike, side);
        body.lit.box(x, y - 0.015, z, 0.146, 0.03, 0.057, dark);
      }
    }
  }
}
