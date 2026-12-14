// At traffic distance keep broad masses, lettering and the lit centre of each lens.
import { busBody } from "./car-config";
import type { VehicleClass } from "./car-config";
import type { buildLivery } from "./livery";
import { hardwareParts, P } from "./parts";
import { eachTextTexel, textWidth } from "./livery-font";
import { bodyProfile } from "./profile";

export function trafficPaint(cls: VehicleClass, local: ReturnType<typeof buildLivery>, detail: "mid" | "far") {
  const { width, height, layout } = local,
    keys = new Uint16Array(width * height).fill(P.Paint * 8 + 2);
  const B = bodyProfile(cls),
    far = detail === "far" || !!cls.compactDetail,
    midLenses = detail === "mid" && (!cls.compactDetail || cls.doorLettering),
    police = cls.recipe === "police" || (detail === "far" && cls.patrol),
    taxi = cls.look === "taxi";
  for (const [face, r] of Object.entries(layout.regions)) {
    function put(x: number, y: number, part: number, shade = 2) {
      if (x >= 0 && x < r.w && y >= 0 && y < r.h) keys[(r.y + y) * width + r.x + x] = part * 8 + shade;
    }
    const side = face === "left" || face === "right";
    const station = face === "front" ? 1 : -1;
    const endTop = B.top(station), endBottom = B.bottom(station);
    const endReach = Math.floor(B.halfW(station * 0.985) * 16);
    for (let y = 0; y < r.h; y++)
      for (let x = 0; x < r.w; x++) {
        const z = cls.length / 2 - ((side ? x : y) + 0.5) / 16,
          h = (y + 0.5) / 16;
        const door = z < cls.door.front && z > (cls.door.rear ?? cls.door.split);
        let part: number = P.Paint;
        let shade = 2;
        if (side) {
          if (!far && ((busBody(cls) && h > 0.45 && h < 0.95) ||
              ((cls.look === "van" || cls.look === "swat") && h > B.beltY-0.58 && h < B.beltY-0.34))) part = P.Paint2;
          if (police && door) part = P.Paint2;
          if (!far && cls.recipe !== "icecream" && !(cls.recipe === "van" && cls.words) && h >= cls.door.sill && h < B.beltY) {
            const shoulder = Math.floor((B.beltY - B.S.shoulder) * 16) - 1;
            if (door && y === shoulder) shade = 3;
            for (const edge of [cls.door.front, cls.door.split, cls.door.rear]) {
              if (edge === undefined) continue;
              if (Math.abs(z - edge) <= 1/32) shade = 0;
              if (z > edge + 0.06 && z < edge + 0.20 && edge !== cls.door.front && y === shoulder - 1)
                part = P.Silver;
            }
          }
          if (h < cls.door.sill + 0.04) part = P.Trim;
          if (!far && cls.look === "sports" && !cls.words && h >= 0.28 && h < 0.5) {
            const intakeEnd = -cls.wheelbase / 2 + B.archR + 0.03;
            if (z >= intakeEnd && z < intakeEnd + 0.35) part = x % 2 && h > 0.34 ? P.Silver : P.Gloss;
          }
          if (!far && taxi && door && y === Math.floor(B.beltY * 16) - 3 && (x >> 1) % 2 === 0) part = P.Paint2;
        } else if (face === "top") {
          if (police && z > cls.cab[3] - 0.03) part = P.Paint2;
        } else {
          const front = face === "front",
            top = endTop;
          const reach = Math.max(3, endReach);
          const distance = Math.abs(x + 0.5 - r.w / 2),
            row = Math.floor((top - 0.15) * 16);
          if (h < endBottom + 0.13) part = cls.bumper ? hardwareParts[cls.bumper] : P.Trim;
          if (y === row || (midLenses && y === row + 1)) {
            if (distance <= reach && distance > reach * (cls.look === "sports" ? 0.38 : 0.46)) {
              part = front ? P.Head : P.Tail;
              if (!front && distance < reach * 0.62) part = P.Reverse;
            } else if (front) part = P.Grille;
          }
          if (y === row - 1 && distance > reach * 0.58 && distance <= reach * 0.86) part = P.Indicator;
          if ((!front || police || taxi) && distance < 3 && (y === row - 1 || (!far && y === row - 2))) part = P.Plate;
          if (
            midLenses &&
            (part === P.Head || part === P.Tail) &&
            (Math.floor(distance) === reach - 2 || (cls.look === "sports" && front && y === row + 1))
          ) {
            put(x, y, part, 4);
            continue;
          }
        }
        if (!far && !side && face !== "top" && (cls.words?.length ?? 0) <= 6) {
          const row = Math.floor((endTop - 0.15) * 16);
          const reach = endReach;
          const dx = Math.abs(x + 0.5 - r.w / 2);
          if (y === row + 1 && face === "front" && dx < reach * 0.45) part = P.Silver;
          if (y === row - 2 && dx < reach * 0.98 && part !== P.Plate) part = P.Trim;
          if (face === "rear" && y === row + 1 && dx < reach * 0.55) part = P.Tail;
        }
        if (detail === "mid" && cls.look === "citySquare" && face === "front") {
          const dx = Math.abs(x+.5-r.w/2)/(cls.width*8);
          const top = endTop-.055, bottom = top-.22;
          if (dx >= .39 && dx <= .94 && h >= bottom-.063 && h <= top+.063) {
            part = dx >= .47 && dx <= .85 && h >= bottom && h <= top ? P.Head : P.Gloss;
            shade = part === P.Head && dx < .65 ? 4 : 2;
          }
        }
        if (cls.look === "touringTail" && face === "rear" && detail === "mid") {
          const dx = Math.abs(x+.5-r.w/2)/(cls.width*8);
          const drop = endTop - h;
          if (dx > .62 && dx < .91 && drop > .03 && drop < .42) {
            part = drop < .26 ? P.Tail : P.Reverse;
            shade = dx < .77 ? 4 : 2;
          }
        }
        if ((cls.look === "desertSill" || cls.look === "citySquare") && side && h < B.floorY+.23) part=P.Paint2;
        if (detail === "mid" && cls.loadRoof && face === "front") {
          const ax = Math.abs(x+.5-r.w/2)/(cls.width*8);
          const bottom = endBottom, top = endTop;
          if (ax < .47 && h > bottom+.18 && h < top-.20)
            part = y % 3 === 0 ? P.Silver : P.Grille;
          if (h < bottom+.16) part = P.Chrome;
        }
        put(x, y, part, shade);
      }
    if (!cls.doorLettering && !far && side && (taxi || police || (cls.words && cls.style !== "van" && cls.style !== "responseVan" && cls.style !== "bus")) && !(taxi && (cls.words?.length ?? 0) > 5)) {
      const word = cls.words ?? (taxi ? "TAXI" : "POLICE");
      const centre = (cls.length / 2 - (cls.door.front + (cls.door.rear ?? cls.door.split)) / 2) * 16;
      const w = textWidth(word);
      if (cls.words && w > 24 && face === "right") continue;
      eachTextTexel(word, (x, y) =>
        put(
          Math.round(centre - w / 2) + (face === "right" ? w - 1 - x : x),
          Math.floor((cls.door.sill + 0.12) * 16) + y,
          police ? P.Paint : P.Paint2
        )
      );
    }
  }
  keys[0] = P.Well * 8 + 2;
  return { width, height, keys };
}
