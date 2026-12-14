// Enamel, transfers and stamped plates on the original frame stations.
import { Color } from "three";
import { TexelCanvas } from "./pixel/canvas";
import { bakeFace, type Point } from "./pixel/baker";
import { eachTextTexel, textWidth } from "./pixel/livery-font";
import { patternBits } from "./pixel/livery-pattern";
import type { Bike } from "./bike-design";
import type { BikePiece } from "./bike-parts";
import { Shape, WHITE } from "./modeling";
import type { Lod } from "./design";

export const bikeFinishes: Record<string, readonly [string, string, string]> = {
  "motorbike/american/1": ["band", "TWIN", "28"],
  "motorbike/european/1": ["split", "TOUR", "61"],
  "motorbike/middle-east/1": ["rally", "ROAD", "35"],
  "motorbike/tokyo/1": ["bolt", "CITY", "47"],
  "scooter/american/1": ["split", "ZIP", "16"],
  "scooter/european/1": ["band", "CLUB", "54"],
  "scooter/middle-east/1": ["chequer", "TOWN", "73"],
  "scooter/tokyo/1": ["twinStripes", "POST", "82"],
  "bicycle/american/1": ["bolt", "PATH", "12"],
  "bicycle/european/1": ["rally", "PARK", "39"],
  "bicycle/middle-east/1": ["split", "ROAD", "65"],
  "bicycle/tokyo/1": ["chequer", "LANE", "24"]
};

const paint = 0,
  trim = 1,
  highlight = 2,
  outline = 3,
  ivory = 4;
const ink: Point = new Color("#212930").toArray() as Point;
const paper: Point = new Color("#ffedbc").toArray() as Point;
function finish(piece: BikePiece, key: number) {
  if (key === outline || key === ivory) return { buffer: piece.lit, color: key === outline ? ink : paper };
  const shade = key === highlight ? 1 : 0.86;
  return { buffer: key === trim ? piece.trim : piece.paint, color: [shade, shade, shade] as Point };
}

const masks: Record<string, number> = { rally: 2, flames: 4, chequer: 8, split: 16, dots: 32, bolt: 64 };
function stripe(pattern: string, u: number, v: number) {
  if (pattern === "band") return v > 0.32 && v < 0.65;
  if (pattern === "twinStripes") return (v > 0.24 && v < 0.4) || (v > 0.56 && v < 0.72);
  return !!(
    patternBits({
      key: "left",
      x: 0,
      y: v,
      f: 2 * u,
      high: 1,
      low: 0,
      length: 2,
      width: 1,
      start: 0,
      span: 2
    }) & masks[pattern]
  );
}

function enamel(bike: Bike, width: number, height: number) {
  const grid = new TexelCanvas(width, height, paint);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (y === height - 1) grid.set(x, y, highlight);
      else if (y === 0) grid.set(x, y, outline);
      else if (y < height / 4 || stripe(bike.pattern!, (x + 0.5) / width, (y + 0.5) / height))
        grid.set(x, y, trim);
    }
  return grid;
}

function bake(piece: BikePiece, face: Point[], uv: [number, number][], normal: Point, grid: TexelCanvas) {
  bakeFace(face, uv, normal, { width: grid.w, height: grid.h, keys: Uint16Array.from(grid.part) }, (key) =>
    finish(piece, key)
  );
}

// Retain the loft's triangulation. The four widths of a tapered tank need not lie in one plane.
export function enamelLoft(piece: BikePiece, bike: Bike, lod: Lod, profile: Point[]) {
  const shell = new Shape().loft(profile, WHITE);
  const zs = profile.map((p) => p[0]),
    ys = profile.map((p) => p[1]);
  const z0 = Math.min(...zs),
    dz = Math.max(...zs) - z0,
    y0 = Math.min(...ys),
    dy = Math.max(...ys) - y0;
  const width = Math.max(...profile.map((p) => p[2]));
  const grid = lod === "near" ? enamel(bike, bike.compact ? 6 : 12, bike.compact ? 5 : 8) : undefined;
  for (let i = 0; i < shell.positions.length; i += 9) {
    const face = [0, 3, 6].map((j) => shell.positions.slice(i + j, i + j + 3) as Point);
    const normal = shell.normals.slice(i, i + 3) as Point;
    const side = Math.abs(normal[0]) > 0.55;
    const front = normal[2] > 0.65 && bike.body === "stepThrough";
    if (lod === "far" && normal[1] < -0.6) continue;
    if (grid && (side || front)) {
      bake(
        piece,
        face,
        face.map(([x, y, z]) => [
          (front ? 0.5 + x / (2 * width) : (z - z0) / dz) * (grid.w - 0.00001),
          ((y - y0) / dy) * (grid.h - 0.00001)
        ]),
        normal,
        grid
      );
    } else {
      const v = (face.reduce((sum, p) => sum + p[1], 0) / 3 - y0) / dy;
      const u = (face.reduce((sum, p) => sum + p[2], 0) / 3 - z0) / dz;
      const accent = v < 0.24 || ((side || front) && stripe(bike.pattern!, u, v));
      const key = normal[1] > 0.6 ? highlight : normal[1] < -0.6 ? outline : accent ? trim : paint;
      const { buffer, color } = finish(piece, key);
      buffer.positions.push(...shell.positions.slice(i, i + 9));
      buffer.normals.push(...shell.normals.slice(i, i + 9));
      for (let j = 0; j < 3; j++) buffer.colors.push(...color);
    }
  }
}

function transfer(
  piece: BikePiece,
  text: string,
  centre: Point,
  right: Point,
  up: Point,
  normal: Point,
  plate: boolean,
  bike: Bike
) {
  const w = Math.max(9, textWidth(text) + 4),
    h = plate ? 9 : 11;
  const grid = new TexelCanvas(w, h, outline);
  grid.rect(1, w - 1, 1, h - 1, plate ? ivory : trim);
  if (!plate && !bike.compact) {
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) grid.set(x, y, stripe(bike.pattern!, x / w, y / h) ? trim : paint);
    grid.rect(1, w - 1, h - 2, h - 1, highlight);
  }
  eachTextTexel(text, (x, y) =>
    grid.set(x + Math.floor((w - textWidth(text)) / 2), y + (plate ? 2 : 4), plate ? outline : ivory)
  );
  const corner = (u: number, v: number): Point => centre.map((p, i) => p + u * right[i] + v * up[i]) as Point;
  bake(
    piece,
    [corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5)],
    [
      [0, 0],
      [w - 0.00001, 0],
      [w - 0.00001, h - 0.00001],
      [0, h - 0.00001]
    ],
    normal,
    grid
  );
}

export function bikeTransfers(body: BikePiece, bike: Bike) {
  const a = bike.wheelBase / 2,
    sy = bike.saddle[1];
  const diamond = bike.body === "diamond",
    scooter = bike.body === "stepThrough";
  if (diamond) {
    const bottom = bike.crank!,
      neck: Point = [0, bike.grip[1] - 0.19, bike.wheelBase * 0.315];
    const dy = neck[1] - bottom[1],
      dz = neck[2] - bottom[2],
      length = Math.hypot(dy, dz);
    for (const side of [-1, 1])
      transfer(
        body,
        bike.words!,
        [side * 0.033, bottom[1] + dy * 0.6, bottom[2] + dz * 0.6],
        [0, -side * dy * 0.54, -side * dz * 0.54],
        [0, (dz / length) * 0.059, (-dy / length) * 0.059],
        [side, 0, 0],
        false,
        bike
      );
  } else {
    for (const side of [-1, 1]) {
      const centre: Point = scooter
        ? [side * 0.233, sy - 0.189, -a * 0.75]
        : [side * 0.157, sy + 0.126, 0.148];
      transfer(
        body,
        bike.words!,
        centre,
        [0, 0, -side * (scooter ? 0.39 : 0.246)],
        [scooter ? 0 : side * 0.028, scooter ? 0.07 : 0.072, 0],
        [side, 0, 0],
        false,
        bike
      );
    }
  }
  const rack = diamond && bike.addOns.includes("rearRack");
  const y = diamond ? (rack ? 2 * bike.wheelRadius : sy - 0.125) : sy - (scooter ? 0.205 : 0.131);
  const z = diamond ? (rack ? -a - 0.212 : bike.saddle[2] - 0.11) : -a - (scooter ? 0.179 : 0.139);
  transfer(
    body,
    bike.number!,
    [0, y, z],
    [-(diamond ? 0.11 : 0.162), 0, 0],
    [0, diamond ? 0.063 : 0.094, -0.014],
    [0, 0, -1],
    true,
    bike
  );
}
