// The relief and paint of each coachbuilt box share one grid per outside face.
import type { Face } from "./boxy";
import type { Grid, Point } from "./baker";
import type { VehicleClass } from "./car-config";
import { P } from "./parts";
import { eachTextTexel, textWidth } from "./livery-font";
import { PARCEL } from "./livery-class";

type Emit = (face: Face) => void;
function print(w: number, h: number, base: number) {
  const keys = new Uint16Array(w * h).fill(base * 8 + 2);
  function rect(x: number, y: number, width: number, height: number, part: number, shade = 2) {
    for (let j = Math.max(0, y); j < Math.min(h, y + height); j++)
      keys.fill(part * 8 + shade, j * w + Math.max(0, x), j * w + Math.min(w, x + width));
  }
  return { width: w, height: h, keys, rect };
}

function sidePrint(cls: VehicleClass, detail: "near" | "mid" | "far", mirror: boolean) {
  const far = detail === "far",
    fine = detail === "near" && !cls.compactDetail;
  const ambulance = cls.recipe === "ambulance",
    fire = cls.recipe === "ladderTruck";
  const field = fire || ambulance || cls.boxDoors ? P.Paint : P.Plate;
  const w = 48,
    h = 24,
    panel = print(w, h, field),
    fill = panel.rect;
  fill(0, 0, w, 1, P.Trim);
  fill(0, h - 1, w, 1, field, 3);
  fill(0, fire ? 12 : 7, w, fire ? 9 : 5, fire || cls.boxDoors ? P.Paint2 : ambulance ? P.DecalRed : P.Paint);
  if (far) {
    const stripe = print(1, 3, field);
    stripe.rect(0, 1, 1, 1, fire || cls.boxDoors ? P.Paint2 : ambulance ? P.DecalRed : P.Paint);
    return stripe;
  }
  if (ambulance) {
    fill(0, 6, w, 1, P.Reflector, 4);
    fill(0, 8, w, 1, P.Paint2);
    fill(14, 3, 20, 17, P.Plate);
    fill(17, 9, 14, 5, P.DecalRed);
    fill(22, 5, 5, 13, P.DecalRed);
  } else if (fire) {
    const sharedFrame = detail === "mid" && cls.coarsePrint;
    if (sharedFrame) fill(0,1,w,10,P.Trim);
    for (const x of [2, 17, 32]) {
      if (!sharedFrame) fill(x, 1, 14, 10, P.Trim);
      fill(x + 1, 2, 12, 8, P.Silver);
      if (fine) {
        for (const y of [4, 6, 8]) fill(x + 1, y, 12, 1, P.Silver, 1);
        fill(x + 5, 2, 4, 1, P.Gloss);
      }
    }
    if (!far) {
      const word = "FIRE",
        size = textWidth(word);
      eachTextTexel(word, (x, y) => {
        const at = Math.floor((w - size) / 2) + x;
        if (at >= 0 && at < w) fill(mirror ? w - 1 - at : at, 14 + y, 1, 1, P.Gloss);
      });
    }
  } else {
    if (cls.boxDoors) {
      fill(0, 12, w, 1, P.Plate);
      fill(0, 5, w, 1, P.Amber);
    }
    fill(0, 6, w, 1, P.Paint2);
    fill(15, 5, 18, 15, P.Plate);
    PARCEL.forEach((row, j) =>
      [...row].forEach((c, i) => {
        if (c === "x")
          fill(17 + i, 17 - j, 1, 1, j < 2 ? P.Paint2 : j === 2 ? P.Trim : P.Amber, j < 2 ? 3 : 2);
      }),
    );
  }
  if (!far) {
    for (const x of [0, w - 1]) fill(x, 0, 1, h, P.Silver);
    if (ambulance || fire)
      for (const x of [2, w - 4]) {
        fill(x, 21, 3, 2, mirror ? P.BarRed : P.BarBlue);
        fill(x + 1, 21, 1, 1, mirror ? P.BarRed : P.BarBlue, 4);
      }
  }
  return panel;
}

export function serviceBody(cls: VehicleClass, detail: "near" | "mid" | "far", emit: Emit) {
  const ambulance = cls.recipe === "ambulance",
    fire = cls.recipe === "ladderTruck";
  const far = detail === "far",
    near = detail === "near";
  const front = -cls.cab[0] + (fire || ambulance ? 0.05 : 0.18);
  const rear = cls.length / 2 + (ambulance || cls.boxDoors ? 0.035 : 0);
  const top = cls.loadRoof!,
    low = (fire ? 0.43 : ambulance ? 0.412 : 0.44) * cls.height;
  const half = cls.width * 0.499;
  const quad = (points: Point[], normal: Point, part: number, mount = "body", print?: Grid) =>
    emit({ points, normal, part, mount, print });
  const skin = fire || ambulance || cls.boxDoors ? P.Paint : P.Plate;
  quad(
    [
      [-half, top, front],
      [half, top, front],
      [half, top, rear],
      [-half, top, rear],
    ],
    [0, 1, 0],
    skin,
  );
  quad(
    [
      [-half, low, front],
      [half, low, front],
      [half, top, front],
      [-half, top, front],
    ],
    [0, 0, -1],
    skin,
  );
  for (const side of [-1, 1]) {
    const x = side * half;
    quad(
      [
        [x, low, front],
        [x, low, rear],
        [x, top, rear],
        [x, top, front],
      ],
      [side, 0, 0],
      skin,
      "body",
      sidePrint(cls, detail, side > 0),
    );
  }
  if (cls.boxDoors) {
    parcelDoors(cls,emit,low,top,rear,far);
    if (near) {
      const w = half - .022, z = front + .026, y = top - .018;
      quad([[-w,low,z],[w,low,z],[w,y,z],[-w,y,z]],[0,0,1],P.Silver);
      for (const side of [-1,1]) {
        const x = side*w;
        quad([[x,low,z],[x,low,rear],[x,y,rear],[x,y,z]],[-side,0,0],P.Silver);
      }
      quad([[-w,y,z],[w,y,z],[w,y,rear],[-w,y,rear]],[0,-1,0],P.Silver);
      quad([[-w,low+.015,z],[w,low+.015,z],[w,low+.015,rear],[-w,low+.015,rear]],[0,1,0],P.Interior);
    }
  } else if (far) {
    quad(
      [
        [-half, low, rear],
        [half, low, rear],
        [half, top, rear],
        [-half, top, rear],
      ],
      [0, 0, 1],
      skin,
    );
  } else if (ambulance) {
    const leaf = cls.width * 0.4;
    for (const side of [-1, 1]) {
      const x = side * leaf,
        mount = side < 0 ? "doorRL" : "doorRR";
      const jamb = print(4, 16, P.Paint);
      if (!far) {
        jamb.rect(1, 13, 2, 2, side < 0 ? P.BarRed : P.BarBlue, 4);
        jamb.rect(1, 2, 2, 1, P.Tail, 4);
      }
      quad(
        [
          [x, low, rear],
          [side * half, low, rear],
          [side * half, top, rear],
          [x, top, rear],
        ],
        [0, 0, 1],
        skin,
        "body",
        jamb,
      );
      const p = print(14, 24, P.Paint);
      p.rect(0, 0, 1, 24, P.Trim);
      p.rect(0, 7, 14, 4, P.DecalRed);
      p.rect(0, 6, 14, 1, P.Reflector, 4);
      p.rect(2, 13, 10, 8, P.Gloss);
      p.rect(3, 14, 8, 6, P.Glass);
      if (!far) {
        p.rect(2, 5, 2, 2, P.Trim);
        p.rect(12, 3, 2, 1, P.Silver);
        p.rect(12, 20, 2, 1, P.Silver);
      }
      quad(
        [
          [0, low, rear],
          [x, low, rear],
          [x, top, rear],
          [0, top, rear],
        ],
        [0, 0, 1],
        skin,
        mount,
        p,
      );
    }
    if (near)
      quad(
        [
          [-half, low + 0.02, front],
          [half, low + 0.02, front],
          [half, low + 0.02, rear],
          [-half, low + 0.02, rear],
        ],
        [0, 1, 0],
        P.Trim,
      );
  } else {
    const p = print(28, 24, fire ? P.Paint : P.Silver);
    p.rect(2, 1, 24, 21, P.Trim);
    p.rect(3, 2, 22, 19, P.Silver);
    if (!far) {
      for (let y = 4; y < 21; y += 3) p.rect(3, y, 22, 1, P.Silver, 1);
      p.rect(11, 3, 6, 1, P.Gloss);
      if (fire)
        for (const [x, part] of [
          [0, P.BarRed],
          [26, P.BarBlue],
        ])
          p.rect(x, 21, 2, 2, part, 4);
    }
    quad(
      [
        [-half, low, rear],
        [half, low, rear],
        [half, top, rear],
        [-half, top, rear],
      ],
      [0, 0, 1],
      skin,
      "body",
      p,
    );
  }
  if (!fire) return;
  const y = Math.max(top, cls.height) + 0.2,
    start = front - 0.93;
  const railHeight = near ? 0.18 : 0.207; // Simplified rails include the diagonal brace caps.
  for (const side of [-1, 1]) {
    const x = side * 0.38;
    quad(
      [
        [x, y, start],
        [x, y, rear],
        [x, y + railHeight, rear],
        [x, y + railHeight, start],
      ],
      [side, 0, 0],
      P.Exhaust,
      "roofGear",
    );
    quad(
      [
        [x - 0.04, y + railHeight, start],
        [x + 0.04, y + railHeight, start],
        [x + 0.04, y + railHeight, rear],
        [x - 0.04, y + railHeight, rear],
      ],
      [0, 1, 0],
      P.Silver,
      "roofGear",
    );
  }
  if (near && !cls.compactDetail)
    for (const side of [-1, 1]) {
      const x = side * 0.385,
        span = (rear - start) / 9;
      for (let i = 0; i < 9; i++) {
        const za = start + i * span,
          zb = za + span;
        const a = y + (i % 2 ? 0.17 : 0.01),
          b = y + (i % 2 ? 0.01 : 0.17);
        quad(
          [
            [x, a, za],
            [x, b, zb],
            [x, b + 0.037, zb],
            [x, a + 0.037, za],
          ],
          [side, 0, 0],
          P.Trim,
          "roofGear",
        );
      }
    }
  if (!far) {
    for (const z of [front + 0.4, rear - 0.4]) {
      for (const side of [-1, 1]) {
        // Both saddles show in elevation. Their feet spread over the locker roof.
        quad(
          [[side*.48, top, z-.18], [side*.48, top, z+.18], [side*.36, y+.10, z]],
          [side, .3, 0], P.Trim, "roofGear"
        );
      }
    }
  }
  const rungs = near && !cls.compactDetail ? 15 : far ? 3 : 7;
  for (let i = 0; i < rungs; i++) {
    const z = start + 0.12 + ((rear - start - 0.24) * i) / (rungs - 1);
    quad(
      [
        [-0.38, y + 0.1, z],
        [0.38, y + 0.1, z],
        [0.38, y + 0.1, z + 0.066],
        [-0.38, y + 0.1, z + 0.066],
      ],
      [0, 1, 0],
      P.Chrome,
      "roofGear",
    );
  }
}

function parcelDoors(cls: VehicleClass, emit: Emit, low: number, top: number, rear: number, far: boolean) {
  const half = cls.width * 0.499,
    leaf = cls.width * 0.4;
  const panel = (
    a: number,
    b: number,
    y0: number,
    y1: number,
    z: number,
    part: number,
    mount = "body",
    grid?: Grid
  ) =>
    emit({
      points: [
        [a, y0, z],
        [b, y0, z],
        [b, y1, z],
        [a, y1, z]
      ],
      normal: [0, 0, 1],
      part,
      mount,
      print: grid
    });
  for (const side of [-1, 1]) {
    const x = side * leaf,
      mount = side < 0 ? "doorRL" : "doorRR";
    panel(x, side * half, low, top, rear, P.Paint2);
    const face = print(16, 24, P.Paint);
    face.rect(0, 0, 1, 24, P.Trim);
    face.rect(0, 7, 16, 5, P.Paint2);
    face.rect(0, 12, 16, 1, P.Plate);
    if (!far) {
      face.rect(0, 5, 16, 1, P.Amber);
      face.rect(4, 1, 2, 22, P.Trim);
      face.rect(4, 2, 1, 20, P.Chrome);
      face.rect(2, 7, 5, 1, P.Chrome);
      for (const y of [2, 18]) {
        face.rect(13, y, 3, 2, P.Trim);
        face.rect(13, y + 1, 3, 1, P.Chrome);
      }
      emit({
        points: [
          [0, low, rear - 0.025],
          [x, low, rear - 0.025],
          [x, top, rear - 0.025],
          [0, top, rear - 0.025]
        ],
        normal: [0, 0, -1],
        part: P.Silver,
        mount
      });
    }
    panel(0, x, low, top, rear, P.Paint, mount, face);
  }
  {
    const y = low - 0.23,
      z = rear + 0.085;
    panel(-half, half, y - 0.13, y, z, P.Chrome, "bumperRear");
    if (far) return;
    emit({
      points: [
        [-half, y, rear - 0.06],
        [half, y, rear - 0.06],
        [half, y, z],
        [-half, y, z]
      ],
      normal: [0, 1, 0],
      mount: "bumperRear",
      part: P.Trim
    });
  }
}
