// The enamel blanks use the same stepped alphabet as the fleet body transfers.
import { eachTextTexel, GLYPH_H, GLYPH_W } from "../../vehicles/_shared/pixel/livery-font";
import type { Part, V } from "./modeling";

export function digit(p: Part, n: number, [x, y, z]: V, height: number, color: string) {
  // The two open counters and indented waist survive the reduction to a kart-side roundel.
  if (n === 8) {
    const rows = ["0111110", "1100011", "1000001", "1100011", "0111110", "1100011", "1000001", "1100011", "0111110"];
    const step = height / rows.length;
    rows.forEach((row, j) => [...row].forEach((pixel, i) => {
      if (pixel === "0") return;
      const u = x + (i - 3.5) * step, v = y + (3.5 - j) * step;
      p.face([[u, v, z], [u + step, v, z], [u + step, v + step, z], [u, v + step, z]], color);
    }));
    return;
  }
  const pitch = height / GLYPH_H;
  eachTextTexel(String(n), (col, row) => {
    const left = x + (col - GLYPH_W / 2) * pitch;
    const base = y + (row - GLYPH_H / 2) * pitch;
    p.face([[left, base, z], [left + pitch, base, z],
      [left + pitch, base + pitch, z], [left, base + pitch, z]], color);
  });
}
