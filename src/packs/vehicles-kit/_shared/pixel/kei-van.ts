import type { Face } from "./boxy";
import type { VehicleClass } from "./car-config";
// The service stripe follows the sliding panel. Both rear lights and the hatch latch clear the glass.
import type { Grid } from "./baker";
import type { ClassLivery, Region } from "./livery";
import { P } from "./parts";
export function keiVanPrint(grid: Grid, layout: ClassLivery, mid: boolean) {
  function rect(r: Region, x: number, y: number, w: number, h: number, part: number, shade = 2) {
    for (let j = y; j < Math.min(r.h, y + h); j++)
      grid.keys.fill(
        part * 8 + shade,
        (r.y + j) * grid.width + r.x + x,
        (r.y + j) * grid.width + r.x + Math.min(r.w, x + w)
      );
  }
  for (const key of ["left", "right"] as const) {
    const r = layout.regions[key];
    const doorFront = 25,
      doorRear = 46;
    rect(r, doorFront, 11, r.w - doorFront, 18, P.Paint);
    rect(r, doorFront, 16, r.w - doorFront, 3, P.Paint2);
    rect(r, doorFront, 19, r.w - doorFront, 1, P.Paint, 3);
    for (const start of [33, 38]) for (let y = 0; y < 3; y++) rect(r, start - y, 16 + y, 2, 1, P.Plate);
    if (key === "left") {
      for (const x of [doorFront, doorRear]) rect(r, x, 8, 1, 19, P.Trim, 1);
      rect(r, doorFront, 27, doorRear - doorFront + 1, 1, P.Trim);
      rect(r, doorFront + 2, 20, 2, 1, P.Gloss);
      if (!mid) {
        rect(r, doorFront + 2, 21, 1, 1, P.Chrome);
        rect(r, doorRear + 1, 17, 5, 1, P.Gloss);
      }
    }
  }
  const r = layout.regions.rear;
  rect(r, 0, 16, r.w, 14, P.Paint);
  for (const x of [2, 13]) {
    rect(r, x, 19, 9, 9, P.Gloss);
    rect(r, x + 1, 20, 7, 7, P.Glass);
    rect(r, x + 1, 26, 7, 1, P.Glass, 4);
  }
  rect(r, 9, 17, 6, 1, P.Trim);
  rect(r, 10, 18, 4, 1, P.Chrome);
}

// The cargo lining is visible through the sliding door and the raised hatch.
export function keiVanBay(cls: VehicleClass, emit: (face: Face) => void) {
  const w = cls.width * 0.393,
    low = cls.door.sill + 0.082,
    high = cls.height - 0.047;
  const front = -cls.door.split + 0.012,
    rear = -cls.cab[0] - 0.022;
  emit({
    points: [
      [-w, low, front],
      [w, low, front],
      [w, low, rear],
      [-w, low, rear]
    ],
    normal: [0, 1, 0],
    part: P.Interior,
    mount: "body"
  });
  emit({
    points: [
      [-w, high, front],
      [w, high, front],
      [w, high, rear],
      [-w, high, rear]
    ],
    normal: [0, -1, 0],
    part: P.Silver,
    mount: "body"
  });
  emit({
    points: [
      [w, low, front],
      [w, low, rear],
      [w, high, rear],
      [w, high, front]
    ],
    normal: [-1, 0, 0],
    part: P.Silver,
    mount: "body"
  });
  const edge = -(cls.openings?.find((door) => door.name === "doorBusMiddle")?.rear ?? cls.door.split - 1.28);
  for (const [a, b, mount] of [
    [front, edge, "doorBusMiddle"],
    [edge, rear, "body"]
  ] as const)
    emit({
      points: [
        [-w, low, a],
        [-w, low, b],
        [-w, high, b],
        [-w, high, a]
      ],
      normal: [1, 0, 0],
      part: P.Silver,
      mount
    });
}
