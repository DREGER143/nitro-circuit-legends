// Convert the local livery into material and shade keys for the near and traffic bakers.
import type { Grid } from "./baker";
import { coachGlass, detailedTrafficEnds, workEndPaint, type VehicleClass } from "./car-config";
import { buildLivery } from "./livery";
import { eachTextTexel, textWidth } from "./livery-font";
import { FX_CORE, FX_RIM } from "./livery-kit";
import { P } from "./parts";
import { bodyProfile } from "./profile";
import { trafficPaint } from "./traffic-paint";

const lensParts = new Set<number>([P.Head, P.Tail, P.Reverse, P.Sign, P.BarBlue, P.BarRed, P.Indicator]);

export function paintGrid(cls: VehicleClass, damaged: boolean, detail?: "mid" | "far") {
  const paintEnds =
    detail === "mid" && !cls.compactDetail &&
    !damaged &&
    (detailedTrafficEnds(cls) || workEndPaint(cls) || (!!cls.pattern && !cls.words));
  const coach = coachGlass(cls);
  const upperPaint = detail === "mid" && coach;
  const livery = buildLivery(cls, !detail || paintEnds || upperPaint);
  const { data, width, height } = livery;
  const grid = detail
    ? trafficPaint(cls, livery, detail)
    : { width, height, keys: new Uint16Array(width * height) };
  if (detail && !paintEnds && !upperPaint) return { grid, layout: livery.layout };
  const { keys } = grid;
  const layoutTop = livery.layout.regions.top;
  const profile = bodyProfile(cls);
  const beltRow = Math.floor(profile.beltY * 16);
  for (let i = 0; i < keys.length; i++) {
    if (
      upperPaint &&
      cls.look === "icecream" &&
      i % width >= livery.layout.regions.front.x &&
      Math.floor(i / width) >= beltRow
    ) {
      const r = livery.layout.regions.front;
      const front = i % width < r.x + r.w,
        x = (i % width) - r.x - (front ? 0 : r.w);
      const y = Math.floor(i / width);
      keys[i] = (front && y < cls.height * 16 - 2 && x > 2 && x < r.w - 3 ? P.Glass : P.Paint2) * 8 + 2;
      continue;
    }
    if (
      upperPaint &&
      (Math.floor(i / width) < beltRow || (i % width >= layoutTop.x && i % width < layoutTop.x + layoutTop.w))
    )
      continue;
    if (paintEnds && i % width < livery.layout.regions.front.x &&
        !(upperPaint && profile.S.recordCab && i % width < layoutTop.x)) continue;
    let part = data[i * 4],
      shade = data[i * 4 + 1] / 200;
    const effect = data[i * 4 + 2];
    if (part === P.Stripe) part = P.Paint;
    if (part === P.Plate && effect >= 1 && effect <= 8) part = P.Grille;
    let level = shade < 0.65 ? 0 : shade < 0.88 ? 1 : shade > 1.07 ? 3 : 2;
    if (
      cls.look === "icecream" &&
      i % width < livery.layout.regions.top.x &&
      Math.floor(i / width) > beltRow - 9
    ) {
      if (part === P.Sign) part = P.Amber;
      if (part === P.Tail || part === P.Indicator) part = P.DecalRed;
    }
    if (cls.compactDetail && !detail && !lensParts.has(part)) level = 2;
    if (lensParts.has(part)) level = effect === FX_CORE ? 4 : effect === FX_RIM ? 0 : 2;
    if (upperPaint) {
      level = 2;
      if (cls.look === "icecream" && i % width < livery.layout.regions.top.x) {
        const right = i % width < livery.layout.regions.left.x;
        const r = livery.layout.regions[right ? "right" : "left"];
        const f = ((i % width) - r.x) / 16,
          h = Math.floor(i / width) / 16;
        if (f > cls.length * 0.36) {
          part = P.Paint2;
          if (f > cls.length * 0.43 && f < cls.length * 0.65 && h > cls.height * 0.6 && h < cls.height * 0.79)
            part = right
              ? P.Glass
              : h > cls.height * 0.68 && h < cls.height * 0.73 && Math.floor(f * 4) % 2
                ? P.Silver
                : P.Gloss;
          if (h < beltRow / 16 + 0.06 && Math.floor(f * 4) % 2 === 0) part = P.Paint;
        }
      }
    }
    keys[i] = part * 8 + level;
  }
  if (cls.look === "icecream" || (cls.look === "van" && cls.words)) {
    const word = cls.words ?? "ICE CREAM",
      w = textWidth(word);
    for (const side of ["left", "right"] as const) {
      if (upperPaint && side === "right" && w > 24) continue;
      const r = livery.layout.regions[side],
        start = Math.round(r.w * 0.68 - w / 2);
      eachTextTexel(word, (x, y) => {
        const u = start + (side === "right" ? w - 1 - x : x);
        if (u >= 0 && u < r.w)
          keys[(Math.floor(cls.height * 16) - 5 + y) * width + r.x + u] = P.Gloss * 8 + 2;
      });
    }
  }
  return { grid: { width, height, keys } satisfies Grid, layout: livery.layout };
}
