// A cut sail is a two-sided, cambered cloth surface. Tack, clew and head are
// the three rig attachment points. A wider head and a fuller leech suit the dinghy.
import { Shape, type Vec3 } from "../geometry/modeling";

export function cutSail(
  s: Shape, tack: Vec3, clew: Vec3, head: Vec3, headChord: number, camber: number,
  cloth: string, flash: string, tape: string, flashFrom: number, flashTo: number,
) {
  const rows = [0, 0.055, 0.27, 0.286, 0.54, 0.558, 0.76, 0.778, flashFrom, flashTo, 0.95, 1];
  const courses = [...new Set(rows)].sort((a, b) => a - b);
  const across = [0, 0.12, 0.43, 0.66, 0.92, 1];
  const point = (u: number, v: number): Vec3 => {
    const chord = 1 - v + headChord * v + Math.sin(v * Math.PI) * 0.095;
    return [
      tack[0] + (head[0] - tack[0]) * v + (clew[0] - tack[0]) * u * chord
        + camber * chord * Math.sin(u * Math.PI),
      tack[1] + (head[1] - tack[1]) * v + (clew[1] - tack[1]) * u * (1 - v),
      tack[2] + (head[2] - tack[2]) * v + (clew[2] - tack[2]) * u * chord,
    ];
  };
  for (let j = 1; j < courses.length; j++) {
    const a = courses[j - 1], b = courses[j];
    for (let i = 1; i < across.length; i++) {
      const l = across[i - 1], r = across[i];
      const batten = (a === 0.27 || a === 0.54 || a === 0.76) && l >= 0.43;
      const patch = a === 0 && (l === 0 || r === 1) || a === 0.95;
      const color = batten || patch ? tape : a >= flashFrom && b <= flashTo ? flash : cloth;
      for (const side of [-1, 1])
        s.quad(point(l, a), point(r, a), point(r, b), point(l, b), [side * 30, tack[1], tack[2]], color);
    }
  }
}
