// Project the same stock livery onto near and traffic shells. Fixed fittings keep their own colours.
import type { Grid } from "./baker";
import type { VehicleClass } from "./car-config";
import type { ClassLivery } from "./livery";
import { PATTERNS, type PatternPoint } from "./livery-pattern";
import { bodyProfile } from "./profile";
import { eachTextTexel, textWidth } from "./livery-font";
import { P } from "./parts";

export function applyStockFinish(cls: VehicleClass, grid: Grid, layout: ClassLivery, mid = false) {
  const B = bodyProfile(cls);
  const masks = { none: 0, band: 0, twinStripes: 1, rally: 2, flames: 3, chequer: 4, split: 5, dots: 6, bolt: 7 };
  const mask = PATTERNS[masks[cls.pattern ?? "none"]];
  const start = (cls.length - cls.wheelbase) / 2 + B.archR;
  for (const [key, r] of Object.entries(layout.regions)) {
    const side = key === "left" || key === "right";
    const p: PatternPoint = { key, x: 0, y: 0, f: 0, high: B.beltY, low: B.floorY,
      length: cls.length, width: cls.width, start, span: cls.wheelbase - B.archR * 2 };
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      const index = (r.y + y) * grid.width + r.x + x;
      const value = grid.keys[index], part = Math.floor(value / 8);
      if (part !== P.Paint) continue;
      p.x = (x + 0.5 - r.w / 2) / 16;
      p.y = (y + 0.5) / 16;
      p.f = (side ? x + 0.5 : y + 0.5) / 16;
      const pointY = p.y;
      const z = cls.length / 2 - p.f;
      const travel = p.f / cls.length;
      // Repeat the print at a larger pitch on long bodies and traffic shells.
      const pitch = Math.max(1,cls.length/4.8) * (mid ? 2.5 : 1) * (cls.compactDetail ? 1.5 : 1);
      if (cls.pattern === "dots" || cls.pattern === "chequer") {
        p.x /= pitch; p.f /= pitch;
        p.y = p.low + (p.y-p.low) / pitch;
      }
      const boltHeight = B.beltY * (0.36 + 0.58 * travel - (travel > 0.54 ? 0.20 : 0));
      if (cls.coarsePrint && mid) {
        p.f = (Math.floor(p.f * 3) + .5) / 3;
        p.y = (Math.floor(p.y * 6) + .5) / 6;
      }
      const secondary = cls.pattern === "twinStripes" && cls.look === "fastback"
        ? !side && Math.abs(Math.abs(p.x) - cls.width * 0.155) < cls.width * 0.077
        : cls.pattern === "bolt" && cls.look === "rallyCar" ? side && Math.abs(p.y - boltHeight) < 0.095
        : cls.pattern === "band" ? side && p.y < B.floorY + 0.25 : mask?.(p);
      const printArea = !cls.compactDetail || !mid || (side && travel > .23 && travel < .78) ||
        (key === "top" && cls.pattern === "twinStripes");
      const dotBand = !mid || cls.pattern !== "dots" || (side && p.y < p.low + .32);
      if (secondary && printArea && dotBand) grid.keys[index] = P.Paint2 * 8 + value % 8;
      p.y = pointY;
      if (side && cls.look === "tourer") {
        const behind = cls.wheelbase / 2 - B.archR - z;
        if (behind >= 0 && behind < 0.42 && p.y > B.beltY * 0.55 + behind * 0.36 && p.y < B.beltY * 0.82)
          grid.keys[index] = (y % 2 ? P.Chrome : P.Grille) * 8 + 2;
      }
      if (side && cls.look === "midEngine") {
        const ahead = z + cls.wheelbase / 2 - B.archR;
        if (ahead > 0 && ahead < 0.72 && p.y > B.beltY * 0.36 + ahead * 0.4 && p.y < B.beltY * 0.84)
          grid.keys[index] = P.Gloss * 8 + 1;
      }
    }
    // Leave a solid field behind service lettering where the side band crosses the doors.
    if (side && cls.doorLettering && cls.words && !cls.number) {
      const word = cls.words;
      const w = textWidth(word);
      const left = Math.round((cls.length / 2 - (cls.door.front + (cls.door.rear ?? cls.door.split)) / 2) * 16 - w / 2);
      const bottom = Math.floor((B.beltY - B.S.shoulder) * 16) - 6;
      const put = (x: number, y: number, part: number) => {
        if (x >= 0 && x < r.w && y >= 0 && y < r.h) grid.keys[(r.y + y) * grid.width + r.x + x] = part * 8 + 2;
      };
      for (let y = -1; y <= 5; y++) for (let x = -1; x <= w; x++) put(left + x, bottom + y, P.Silver);
      eachTextTexel(word, (x, y) => put(left + (key === "right" ? w - 1 - x : x), bottom + y, P.Gloss));
    }
    if (side && cls.number && !cls.words) {
      const w = textWidth(cls.number);
      const centre = (cls.length / 2 - (cls.door.front + cls.door.split) / 2) * 16;
      const left = Math.round(centre - w / 2), bottom = Math.round(cls.door.sill * 16) + 1;
      const put = (x: number, y: number, part: number) => {
        if (x >= 0 && x < r.w && y >= 0 && y < r.h) grid.keys[(r.y + y) * grid.width + r.x + x] = part * 8 + 2;
      };
      for (let y = -1; y <= 5; y++) for (let x = -1; x <= w; x++) put(left + x, bottom + y, P.Gloss);
      eachTextTexel(cls.number, (x, y) => put(left + (key === "right" ? w - x - 1 : x), bottom + y, P.Paint2));
    }
  }
}
