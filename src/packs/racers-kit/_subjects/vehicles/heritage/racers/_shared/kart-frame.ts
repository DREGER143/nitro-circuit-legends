import { type Assembly, type Part, type V, trim, steel, glow, paint, ivory } from "./modeling";
export function cage(a: Assembly, y: number, height: number, near: boolean) {
  const p = a.fixed;
  for (const s of [-1, 1]) {
    const path: V[] = [
      [s * 0.39, y, 0.48],
      [s * 0.46, height - 0.08, 0.17],
      [s * 0.49, height - 0.032, -0.36],
      [s * 0.54, y + 0.05, -0.79],
    ];
    for (let j = 1; j < path.length; j++) p.rod(path[j - 1], path[j], 0.044, trim, near ? 8 : 4);
    if (near) p.rod([s * 0.4, y + 0.07, -0.7], [s * 0.37, height - 0.26, -0.44], 0.021, steel);
  }
  p.box([0, height - 0.07, -0.36], [1.03, 0.13, 0.12], trim);
  for (const s of [-1, 1]) {
    p.box([s * 0.31, height - 0.072, -0.426], [0.33, 0.081, 0.018], glow);
  }
  const whip = a.part("antenna", [0.47, height - 0.055, -0.36]);
  whip.rod([0, 0, 0], [0.06, 0.47, -0.05], 0.013, steel, near ? 6 : 3);
  whip.hull(
    [
      [-0.058, -0.069, 0.124, 0.337, 0.462],
      [-0.04, -0.069, 0.124, 0.339, 0.464],
    ],
    paint,
    false,
  );
  whip.box([-0.133, 0.403, -0.061], [0.082, 0.111, 0.008], ivory);
}
export function motor(p: Part, y: number, z: number, heavy: boolean, near: boolean) {
  const w = heavy ? 0.5 : 0.34;
  p.hull(
    [
      [z - 0.17, 0, w * 0.49, y - 0.08, y + 0.11],
      [z + 0.08, 0, w * 0.53, y - 0.08, y + 0.16],
    ],
    "#565e68",
    near,
  );
  if (!near) return;
  for (const s of [-1, 1]) {
    const x = s * w * 0.32;
    for (let k = 0; k < 4; k++)
      p.box(
        [x, y + 0.098 + k * 0.029, z - 0.025],
        [w * 0.51 - 0.006 * k, 0.018, 0.2 - 0.013 * k],
        k === 3 ? steel : "#778089",
      );
    p.rod([x, y + 0.205, z - 0.03], [x, y + 0.231, z + 0.006], 0.023, trim);
  }
}
export function rearWing(p: Part, width: number, y: number, z: number, edge: string) {
  for (const side of [-1, 1]) {
    const foot = side * width * 0.26;
    p.hull([[z - 0.11, foot, width * 0.039, 0, 0.027], [z + 0.09, foot, width * 0.032, 0, 0.023]], steel);
    p.hull([[z - 0.085, foot, width * 0.014, 0.02, y],
      [z + 0.018, foot, width * 0.022, 0.02, y],
      [z + 0.073, foot, width * 0.015, 0.02, y - 0.11]], trim);
    const tip = side * width * 0.489;
    p.hull([[z - 0.175, tip, width * 0.009, y - 0.05, y + 0.08],
      [z - 0.125, tip, width * 0.014, y - 0.082, y + 0.092],
      [z + 0.142, tip, width * 0.013, y - 0.071, y + 0.023],
      [z + 0.19, tip, width * 0.009, y - 0.048, y - 0.003]], edge, true, trim);
  }
  // A full-span extruded airfoil with a rolled leading edge and an upswept trailing lip.
  const chord = [[-0.15, 0.059], [-0.151, 0.033], [-0.04, -0.018],
    [0.112, -0.046], [0.17, -0.04], [0.184, -0.021], [0.147, 0.002], [-0.045, 0.022]];
  const sections = [-1, 1].map(side => chord.map(([depth, rise]): V =>
    [side * width * 0.485, y + rise, z + depth]));
  // Looking towards +X, a positive winding in Z,Y is reversed.
  p.shell(sections.map(ring => ring.reverse()), (_, face) => face === 2 ? edge : paint);
}

export function stack(a: Assembly, s: number, base: number, near: boolean) {
  const side = s === 1 ? "L" : "R";
  const pipe = a.part("stack" + side, [s * 0.535, base + 0.19, -0.85]);
  pipe.turn(
    [0, 0, 0],
    [0, 1, 0],
    near
      ? [
          [0, 0.083, trim],
          [0.13, 0.113, "#62707b"],
          [0.56, 0.113, steel],
          [0.59, 0.078, trim],
          [0.8, 0.081, steel],
        ]
      : [
          [0, 0.1, trim],
          [0.59, 0.113, steel],
          [0.8, 0.082, steel],
        ],
    near ? 9 : 5,
  );
  pipe.turn(
    [0, 0.78, 0.045],
    [0, 0, -1],
    near
      ? [
          [0, 0.093, trim],
          [0.11, 0.105, steel],
          [0.15, 0.105, steel],
          [0.15, 0.075, trim],
          [0.128, 0.071, "#191c22"],
        ]
      : [
          [0, 0.093, trim],
          [0.15, 0.105, steel],
          [0.15, 0.075, "#191c22"],
        ],
    near ? 10 : 5,
  );
  a.socket("exhaust" + side, [0, 0.78, -0.105], pipe);
}
