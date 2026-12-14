// Adapted from Voxel Vice revision 4d705376, src/render/vehicles/recipes.ts and boxy.ts.
import type { Face } from "./boxy";
import { dropSide, keiBed } from "./kei-bed";
import { RECIPES } from "./recipes";
import { P } from "./parts";
import type { Point } from "./baker";
import type { VehicleClass } from "./car-config";
import { bodyProfile } from "./profile";

export function loadBody(cls: VehicleClass, far: boolean, emit: (face: Face) => void) {
  const B = bodyProfile(cls);
  if (RECIPES[cls.recipe].bed) {
    const rear = cls.length * 0.494,
      front = -cls.cab[0] + 0.012;
    const w = cls.width * 0.475,
      top = B.beltY - 0.05,
      floor = B.S.deck * cls.height;
    const kei = cls.recipe === "keiTruck";
    for (const side of [-1, 1]) {
      const x = side * w,
        inside = x - side * 0.1;
      for (const [xa, xb, ya, yb, normal, part] of [
        [x, x, floor, top, [side, 0, 0], kei ? P.Trim : undefined],
        [inside, x, top, top, [0, 1, 0], kei || cls.rollBar ? P.Paint2 : P.Silver],
        [inside, inside, floor, top, [-side, 0, 0], P.Trim]
      ] as const)
        emit({
          points: [
            [xa, ya, front],
            [xa, ya, rear],
            [xb, yb, rear],
            [xb, yb, front]
          ],
          print: kei && !far && normal[0] === side ? dropSide(false) : undefined,
          normal: [...normal],
          mount: "body",
          part
        });
    }
    emit({
      points: [
        [-w, floor, rear],
        [w, floor, rear],
        [w, top, rear],
        [-w, top, rear]
      ],
      normal: [0, 0, 1],
      part: kei ? P.Trim : undefined,
      print: kei && !far ? dropSide(true) : undefined,
      mount: "tailgate"
    });
    if (kei) keiBed(emit,w,floor,front,rear,cls.wheelbase/2,cls.wheelRadius,far);
    if (cls.rollBar) {
      const z = -cls.cab[0]+.10, y = cls.height+.175;
      const edge = w - .09;
      const panel = (points: Point[], normal: Point, part: number) =>
        emit({points, normal, mount:"roofGear", part});
      for (const side of [-1,1]) {
        const x = side * edge, inner = x - side * .075;
        panel([[x,top,z],[x,top,z+.27],[x,y,z+.13],[x,y,z]], [side,0,0], P.Trim);
        panel([[x,top,z],[inner,top,z],[inner,y-.065,z],[x,y-.065,z]], [0,0,-1], P.Chrome);
        panel([[x,top,z+.27],[inner,top,z+.27],[inner,y,z+.13],[x,y,z+.13]], [0,0,1], P.Trim);
      }
      panel([[-edge,y,z],[edge,y,z],[edge,y,z+.10],[-edge,y,z+.10]], [0,1,0], P.Chrome);
      for (const end of [-1,1]) {
        const at = end < 0 ? z : z+.10;
        panel([[-edge,y,at],[edge,y,at],[edge,y-.065,at],[-edge,y-.065,at]], [0,0,end], P.Chrome);
      }
    }
    return;
  }
  if (cls.recipe !== "tanker") return;
  const r = Math.min(cls.width / 2 - 0.2, 1.05),
    cy = B.S.deck * cls.height + 0.06 + r;
  const front = -cls.cab[0] + 0.32,
    rear = cls.length / 2 - 0.22;
  const levels = far
    ? [
        [0.52, -0.95],
        [1, -0.45],
        [1, 0.45],
        [0.52, 0.95]
      ]
    : [
        [0.52, -1],
        [0.89, -0.78],
        [1, -0.4],
        [1, -0.13],
        [1, 0.13],
        [1, 0.4],
        [0.89, 0.78],
        [0.52, 1]
      ];
  const ring = [...levels, ...[...levels].reverse().map(([x, y]) => [-x, y])];
  const at = (i: number, z: number, scale: number): Point => [
    ring[i][0] * r * scale,
    cy + ring[i][1] * r * scale,
    z
  ];
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length,
      h = (ring[i][1] + ring[j][1]) / 2;
    const part = Math.abs(h) < 0.1 ? P.Paint : h < -0.65 ? P.Trim : P.Paint2;
    const normal: Point = [(ring[i][0] + ring[j][0]) / 2, h, 0];
    const slices = far
      ? [[front, 1, rear, 1]]
      : [
          [front, 0.84, front + 0.2, 1],
          [front + 0.2, 1, rear - 0.2, 1],
          [rear - 0.2, 1, rear, 0.84]
        ];
    for (const [z0, s0, z1, s1] of slices)
      emit({
        points: [at(i, z0, s0), at(j, z0, s0), at(j, z1, s1), at(i, z1, s1)],
        normal,
        mount: "body",
        part
      });
  }
  if (!far) {
    for (const side of [-1, 1]) {
      const x = side * (r + 0.004),
        z = (front + rear) / 2;
      emit({
        points: [
          [x, cy - 0.22, z],
          [x, cy, z - 0.22],
          [x, cy + 0.22, z],
          [x, cy, z + 0.22]
        ],
        normal: [side, 0, 0],
        mount: "body",
        part: P.Amber
      });
    }
  }
  for (const [z, dir] of [
    [front, -1],
    [rear, 1]
  ]) {
    // Horizontal strips keep the belt continuous across both end caps.
    for (let i = 1; i < levels.length; i++) {
      const scale = far ? 1 : 0.84;
      emit({
        points: [
          at(i - 1, z, scale),
          at(i, z, scale),
          at(ring.length - 1 - i, z, scale),
          at(ring.length - i, z, scale)
        ],
        normal: [0, 0, dir],
        mount: "body",
        part: P.Paint
      });
    }
  }
}
