// Open basket strips and paired touring bags identify the town bicycle and touring motorcycle.
import type { Bike } from "./bike-design";
import type { Lod } from "./design";
import type { Shape, Vec3 } from "./modeling";

export function townBasket(shape: Shape, bike: Bike, lod: Lod) {
  const z = bike.wheelBase / 2 + 0.025;
  const y = bike.wheelRadius * 2 + 0.085;
  const centre: Vec3 = [0, y + 0.12, z];
  for (let wall = 0; wall < 4; wall++) {
    const point = (u: number, v: number, relief: number): Vec3 => {
      const width = 0.15 + v * 0.051 + relief;
      const depth = 0.105 + v * 0.038 + relief;
      const side = wall < 2 ? 1 : -1;
      return wall % 2 === 0
        ? [u * width, y + v * 0.228, z + side * depth]
        : [side * width, y + v * 0.228, z + u * depth];
    };
    function strip(a: number, b: number, low: number, high: number, colour: string, relief = 0) {
      shape.quad(point(a, low, relief), point(b, low, relief), point(b, high, relief), point(a, high, relief), centre, colour);
    }
    if (lod === "far") {
      strip(-1, 1, 0, 1, "#9b7148");
      continue;
    }
    for (const h of lod === "mid" ? [0, 0.48, 0.88] : [0, 0.2, 0.4, 0.6, 0.8, 0.92]) {
      strip(-1, 1, h, Math.min(1, h + 0.1), h > 0.8 ? "#725338" : "#c5945b");
    }
    for (const u of [-0.91, -0.47, 0, 0.47, 0.91]) {
      strip(u, u + 0.068, 0.104, 0.9, "#9a6a43", 0.002);
    }
  }
  if (lod !== "far") shape.box(0, y, z, 0.3, 0.015, 0.211, "#846441");
}

export function touringBags(shape: Shape, bike: Bike, lod: Lod) {
  if (lod === "far") return;
  for (const side of [-1, 1]) {
    const x = side * 0.201;
    const y = bike.saddle[1] - 0.123;
    const z = -bike.wheelBase * 0.387;
    if (lod === "mid") {
      shape.box(x, y, z, 0.129, 0.228, 0.341, "#644b3c");
      continue;
    }
    shape.bevelBox(x, y, z, 0.129, 0.228, 0.341, 0.026, "#644b3c");
    if (lod === "near") {
      shape.box(x, y + 0.094, z, 0.14, 0.048, 0.352, "#805f44");
      shape.panel(side * 0.269, y + 0.014, z, side > 0 ? "+x" : "-x", 0.031, 0.084, "#c4b895");
    }
  }
}
