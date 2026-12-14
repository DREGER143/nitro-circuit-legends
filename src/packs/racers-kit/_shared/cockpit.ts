// Bucket rim, seat foam and leg bolsters follow a single open, folded shell.
import { type Part, type V, trim, leather, ivory, steel } from "./modeling";
export function bucket(p: Part, hip: V, near: boolean) {
  const [, y, z] = hip;
  // The driver straddles a 40 cm cushion, with a forward lip under the thighs.
  const rows: [number, number, number, number][] = [
    [z + 0.29, y - 0.055, 0.22, 0.065],
    [z + 0.07, y - 0.08, 0.245, 0.105],
    [z - 0.12, y - 0.054, 0.24, 0.105],
    [z - 0.208, y + 0.112, 0.224, 0.04],
    [z - 0.232, y + 0.177, 0.19, 0.012],
  ];
  const rings = (near ? rows : [rows[0], rows[2], rows[4]]).map(([depth, h, w, lip]) => {
    const backOffset = depth < z - 0.16 ? -0.046 : -0.014;
    return [
      [-w, h + lip, depth],
      [-w * 0.73, h, depth],
      [w * 0.73, h, depth],
      [w, h + lip, depth],
      [w + 0.015, h + lip - 0.04, depth + backOffset],
      [-w - 0.015, h + lip - 0.04, depth + backOffset],
    ] as V[];
  });
  // Row order is front to back; the cushion faces up and the backrest faces forward.
  if (!near) {
    p.shell(
      rings.map((r) => [r[0], r[3], r[4], r[5]]),
      (_, s) => (s === 0 ? leather : trim),
    );
  } else p.shell(rings, (_, s) => (s === 1 ? leather : s === 0 || s === 2 ? "#62574e" : s === 4 ? "#444d56" : trim));
  // An open hoop leaves daylight between the top of the shell and the padded crosspiece.
  for (const s of [-1, 1])
    p.rod([s * 0.162, y + 0.087, z - 0.24], [s * 0.143, y + 0.307, z - 0.286], 0.018, steel, near ? 6 : 3);
  p.rod([-0.16, y + 0.307, z - 0.286], [0.16, y + 0.307, z - 0.286], 0.036, leather, near ? 8 : 3);
  if (near) {
    for (const s of [-1, 1])
      p.rod([s * 0.126, y + 0.307, z - 0.286], [s * 0.14, y + 0.307, z - 0.286], 0.037, ivory, 8);
  }
}
export function pedal(p: Part, pos: V) {
  const [x, y, z] = pos;
  p.rod([x, y - 0.069, z - 0.04], [x, y, z], 0.017, steel);
  p.hull(
    [
      [z - 0.06, x, 0.048, y - 0.027, y - 0.013],
      [z + 0.045, x, 0.047, y + 0.005, y + 0.02],
    ],
    trim,
    false,
  );
}
