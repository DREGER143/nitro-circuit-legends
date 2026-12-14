// Tyres, wheel covers, spokes and hubs at the three vehicle detail levels.
import { Color } from "three";
import { type Lod } from "./design";
import { type Bike } from "./bike-design";
import { type Vec3 } from "./modeling";
import { lathe } from "./vehicle-forms";
import { BikePiece, dark, silver } from "./bike-parts";

// The two traffic wheels keep their original metre coordinates across paint and damage.
const wheels = new Map<string, { rims: string | undefined; piece: BikePiece }>();
export function cycleWheel(piece: BikePiece, bike: Bike, z: number, lod: Lod) {
  if (lod !== "far") {
    drawWheel(piece, bike, z, lod);
    if (lod === "mid") preserveWheelReach(piece, z, bike.wheelRadius);
    return;
  }
  const key = [bike.id, z, !!(bike.garage || bike.compact)].join("/");
  let entry = wheels.get(key);
  if (!entry || entry.rims !== bike.rims) {
    entry = { rims: bike.rims, piece: new BikePiece(lod) };
    drawWheel(entry.piece, bike, z, lod);
    preserveWheelReach(entry.piece, z, bike.wheelRadius);
    wheels.set(key, entry);
  }
  const source = entry.piece.lit;
  piece.lit.positions.push(...source.positions);
  piece.lit.normals.push(...source.normals);
  piece.lit.colors.push(...source.colors);
}
function drawWheel(piece: BikePiece, bike: Bike, z: number, lod: Lod) {
  const r = bike.wheelRadius,
    w = bike.tyre / 2,
    thin = bike.body === "diamond";
  const inner = r * (thin ? 0.86 : 0.59);
  const color = bike.rims ?? "#dfe8e9";
  const segments =
    lod === "near" ? (bike.compact ? 8 : 16) : lod === "mid" && !bike.garage && !bike.compact ? 10 : 6;
  const profile: [number, number, string][] =
    lod === "near"
      ? [
          [-w * 0.7, inner, color],
          [-w, r * (thin ? 0.92 : 0.73), "#b8afa0"],
          [-w * 0.99, r * (thin ? 0.95 : 0.8), "#1c2026"],
          [-w * 0.6, r, "#25282c"],
          [w * 0.6, r, "#303236"],
          [w * 0.99, r * (thin ? 0.95 : 0.8), "#b8afa0"],
          [w, r * (thin ? 0.92 : 0.73), color],
          [w * 0.7, inner, color],
          [-w * 0.7, inner, color]
        ]
      : [
          [-w, inner, dark],
          [-w, r, "#33383e"],
          [w, r, dark],
          [w, inner, color]
        ];
  if ((bike.garage || bike.compact) && lod === "far") {
    // Each side joins a six-sided tread to an open four-sided rim in ten triangles.
    const radial = (angle: number, x: number, radius: number): Vec3 =>
      [x, r + radius * Math.cos(angle), z + radius * Math.sin(angle)];
    const axle: Vec3 = [0, r, z];
    for (const side of [-1, 1]) for (const start of [0, Math.PI]) {
      const tread = [0, 1, 2, 3].map(i => radial(start + i * Math.PI / 3, 0, r));
      const rim = [0, 1, 2].map(i => radial(start + i * Math.PI / 2, side * w, inner));
      piece.lit.tri(tread[0], tread[1], rim[0], axle, dark);
      piece.lit.tri(rim[0], tread[1], rim[1], axle, dark);
      piece.lit.tri(tread[1], tread[2], rim[1], axle, dark);
      piece.lit.tri(rim[1], tread[2], rim[2], axle, dark);
      piece.lit.tri(tread[2], tread[3], rim[2], axle, dark);
    }
    rimEdge(piece, r, z, inner, color);
    return;
  }
  lathe(piece.lit, 0, r, z, profile, segments);
  if (lod !== "near") rimEdge(piece, r, z, inner, color);
  if (lod === "far") return;
  const wheel =
    bike.wheelStyle ??
    (thin ? "wire" : bike.style === "tokyo" && bike.body === "stepThrough" ? "disc" : "cast");
  if (wheel === "disc" && bike.garage && lod === "mid") {
    for (const side of [-1, 1])
      lathe(
        piece.lit,
        0,
        r,
        z,
        [
          [w * 0.75, inner, color],
          [w * 0.75, 0, color]
        ],
        segments,
        side
      );
    return;
  }
  if (wheel === "disc") {
    discWheelFace(piece, r, z, w, inner, bike, lod, segments);
    return;
  }
  spokesAndHub(lod, wheel, r, z, piece, inner, w, thin);
}

// At street distance the inner edge shares the sidewall triangles with the dark tread.
function rimEdge(piece: BikePiece, radius: number, z: number, inner: number, rim: string) {
  const color = new Color(rim);
  const { positions, colors } = piece.lit;
  for (let i = 0; i < positions.length; i += 3) {
    const distance = Math.hypot(positions[i + 1] - radius, positions[i + 2] - z);
    if (Math.abs(distance - inner) < 0.00001) color.toArray(colors, i);
  }
}

function spokesAndHub(
  lod: string,
  wheel: string,
  r: number,
  z: number,
  piece: BikePiece,
  inner: number,
  w: number,
  thin: boolean
) {
  const spokes = lod === "near" ? (wheel === "wire" ? 12 : 6) : wheel === "wire" ? 5 : 4;
  for (let i = 0; i < spokes; i++) {
    const angle = (i * Math.PI * 2) / spokes;
    const point = (radius: number, a: number, x: number): Vec3 => [
      x,
      r + radius * Math.cos(a),
      z + radius * Math.sin(a)
    ];
    const width = wheel === "wire" ? 0.055 : 0.21;
    for (const side of [-1, 1]) {
      piece.lit.quad(
        point(inner, angle, side * w * 0.4),
        point(inner, angle + width, side * w * 0.4),
        point(r * 0.12, angle + 0.74, side * w * 0.7),
        point(r * 0.12, angle + 0.34, side * w * 0.7),
        [-side, r, z],
        silver
      );
    }
  }
  if (lod === "near") {
    const hub = r * (thin ? 0.12 : 0.25);
    lathe(
      piece.lit,
      0,
      r,
      z,
      [
        [-w * 1.04, 0, silver],
        [-w * 1.04, hub, dark],
        [w * 1.04, hub, silver],
        [w * 1.04, 0, silver]
      ],
      8
    );
  }
}

function discWheelFace(
  piece: BikePiece,
  r: number,
  z: number,
  w: number,
  inner: number,
  bike: Bike,
  lod: string,
  segments: number
) {
  for (const side of [-1, 1])
    lathe(
      piece.lit,
      0,
      r,
      z,
      [
        [w * 0.65, inner, bike.rims ?? silver],
        [w * 0.96, inner * 0.83, "#c7c7b9"],
        ...(bike.garage && !bike.compact && lod === "near"
          ? ([
              [w * 1.01, inner * 0.32, "#9ba7a5"],
              [w * 1.04, inner * 0.22, "#4e6063"],
              [w * 1.12, inner * 0.15, "#a9b6b5"]
            ] as [number, number, string][])
          : []),
        [w * (bike.garage ? 1.12 : 1), 0, bike.rims ?? silver]
      ],
      segments,
      side
    );
}

function preserveWheelReach(piece: BikePiece, axle: number, radius: number) {
  const points = piece.lit.positions;
  let reach = 0;
  for (let i = 2; i < points.length; i += 3) reach = Math.max(reach, Math.abs(points[i] - axle));
  for (let i = 2; i < points.length; i += 3) points[i] = axle + (points[i] - axle) * radius / reach;
}
