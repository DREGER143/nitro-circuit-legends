import { Shape, type Assembly, type Vec3 } from "./modeling";
import { finish } from "./track";

/** Rows of office glazing on all four faces. Leave irregular unlit bays and service floors. */
export function facade(
  lit: Shape,
  glow: Shape,
  x: number,
  z: number,
  base: number,
  h: number,
  w: number,
  d: number,
  floors: number,
  body: string,
  lamps: string[],
  r: () => number,
) {
  lit.box(x, base + h / 2, z, w, h, d, body);
  for (let f = 0; f < floors; f++) {
    const y = base + (h * (f + 0.56)) / floors,
      strip = Math.min(1.2, (h / floors) * 0.25);
    for (let face = 0; face < 4; face++) {
      const side = face < 2 ? 1 : -1,
        acrossX = face % 2 === 0,
        bays = 2 + Math.floor(r() * 3);
      const point = (u: number, dy: number): Vec3 =>
        acrossX ? [x + u * w, y + dy, z + side * (d / 2 + 0.035)] : [x + side * (w / 2 + 0.035), y + dy, z + u * d];
      for (let j = 0; j < bays; j++) {
        if (r() < 0.25) continue;
        const left = (j + 0.09) / bays - 0.5,
          right = (j + 0.89) / bays - 0.5;
        glow.quad(
          point(left, 0),
          point(right, 0),
          point(right, strip),
          point(left, strip),
          [x, y, z],
          lamps[Math.floor(r() * lamps.length)],
        );
      }
    }
  }
}

/** Distant night facades use baked moonlight and share the window material in the world batch. */
export function finishFacade(a: Assembly, body: Shape, windows: Shape, bakedNight: boolean) {
  if (bakedNight) {
    body.gradeY(0, 0, 76, 0.18, 0.42);
    for (let v = 0; v < body.colors.length; v += 3) {
      const shade = 0.76 + 0.18 * body.normals[v] + 0.12 * body.normals[v + 1];
      for (let c = 0; c < 3; c++) body.colors[v + c] *= shade;
    }
    body.positions.push(...windows.positions);
    body.normals.push(...windows.normals);
    body.colors.push(...windows.colors);
    a.unlit(a.root, body);
  } else {
    finish(a, body);
    a.unlit(a.root, windows);
  }
}
