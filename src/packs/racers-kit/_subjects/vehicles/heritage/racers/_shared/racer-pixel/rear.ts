// Rear fittings face -Z. A positive rake tips the top toward the nose for the chase view.
import { Color } from "three";
import { type Part, type V, trim } from "../modeling";
import { eachTextTexel, textWidth } from "../../../vehicles/_shared/pixel/livery-font";

export function rearFace(p: Part, [x, y, z]: V, w: number, h: number, colour: string, rake = 0, skew = 0) {
  const face: V[] = [
    [x + w / 2, y - h / 2 + skew, z - (h * rake) / 2],
    [x - w / 2, y - h / 2 - skew, z - (h * rake) / 2],
    [x - w / 2, y + h / 2 - skew, z + (h * rake) / 2],
    [x + w / 2, y + h / 2 + skew, z + (h * rake) / 2],
  ];
  p.face(face, colour);
}

// A fluted lens with a long hot filament. Six triangles carry the full gradient even at far detail.
export function tailLamp(p: Part, [x, y, z]: V, w: number, h: number, rise = 0, rake = 0.24) {
  const rim = new Color(p.look.glow ?? "#ffffff");
  if (!p.look.glow) rim.multiplyScalar(0.55);
  const lip = rim.clone().lerp(new Color("white"), 0.3);
  const buf = p.buffer("glow");
  const point = (u: number, v: number): V => [x + u * w, y + v * h + u * rise, z + v * h * rake];
  const points = [
    point(-0.5, -0.5),
    point(-0.5, 0.5),
    point(0.5, 0.5),
    point(0.5, -0.5),
    point(-0.34, 0),
    point(0.34, 0),
  ];
  const edge = rim.toArray(),
    core = [1, 1, 1];
  const colours = [edge, p.look.glow ? lip.toArray() : edge, edge, edge, core, core];
  for (const index of [0, 1, 4, 1, 2, 5, 1, 5, 4, 2, 3, 5, 3, 0, 4, 3, 4, 5]) {
    buf.pos.push(...points[index]);
    buf.col.push(...colours[index]);
  }
}

// Paint the established block font in horizontal runs. Both digits fit the same panel.
export function rearNumber(
  p: Part,
  [x, y, z]: V,
  width: number,
  height: number,
  rake = 0.22,
  paper: string | null = "#f9efd9",
  ink = trim,
) {
  const n = p.look.number;
  if (!n) return;
  const cols = textWidth(n);
  const unit = Math.min(width / (cols + 1.2), height / 6.2);
  if (paper) rearFace(p, [x, y, z], width, height, paper, rake);
  const rows = Array.from({ length: 5 }, () => Array<boolean>(cols).fill(false));
  eachTextTexel(n, (i, j) => {
    rows[j][i] = true;
  });
  for (let j = 0; j < rows.length; j++) {
    const dy = (j - 2) * unit;
    for (let i = 0; i < cols; ) {
      if (!rows[j][i]) {
        i++;
        continue;
      }
      const start = i++;
      while (rows[j][i]) i++;
      rearFace(
        p,
        [x + ((cols - start - i) * unit) / 2, y + dy, z + rake * dy - 0.0008],
        (i - start) * unit,
        unit,
        ink,
        rake,
      );
    }
  }
}
