// Bare metal, torn lenses and soot are baked into the same atlas as the stock paint.
import type { Grid, Point } from "./baker";
import type { VehicleClass } from "./car-config";
import type { ClassLivery } from "./livery";
import { P } from "./parts";
import { bodyProfile } from "./profile";
import type { Face } from "./boxy";

const scrapeParts = new Set<number>([P.Paint, P.Paint2, P.Trim, P.Chrome, P.Silver, P.Plate, P.Stripe]);

export function collisionPaint(
  cls: VehicleClass,
  grid: Grid,
  layout: ClassLivery,
  wreck: boolean,
  mid: boolean
) {
  const profile = bodyProfile(cls);
  for (const [face, r] of Object.entries(layout.regions)) {
    const side = face === "left" || face === "right";
    for (let y = 0; y < r.h; y++)
      for (let x = 0; x < r.w; x++) {
        const i = (r.y + y) * grid.width + r.x + x;
        const part = grid.keys[i] >> 3;
        if (part === P.Tail && face === "rear" && x < r.w / 2 && !wreck) {
          grid.keys[i] = (x === Math.floor(r.w * 0.23) + (y & 1) ? P.Silver : P.Gloss) * 8 + 1;
          continue;
        }
        if (!scrapeParts.has(part)) continue;
        const belt = Math.floor(profile.beltY * 16);
        let metal = false,
          dark = false;
        if (side) {
          const step = mid ? 0 : Math.floor(x / 9) % 3;
          const corner = x < 8 || x > r.w - 10;
          const scrape = corner || (face === "left" && x > r.w * 0.32 && x < r.w * 0.86);
          metal = scrape && y >= belt - 5 - step && y < belt - 3 - step;
          dark = scrape && (y === belt - 6 - step || (corner && y === belt - 3 - step));
        } else if (face === "top") {
          const edge = Math.floor(y / (mid ? 6 : 3));
          dark = y < (wreck ? 15 : 9) && x < (wreck ? r.w * 0.86 : r.w * 0.48) - edge;
          metal = !wreck && ((dark && y === 4) || (y > r.h - 7 && x < r.w * 0.48 - (r.h - y)));
        } else {
          const shoulder = Math.floor(profile.top(face === "front" ? 1 : -1) * 16);
          dark = x < r.w * 0.43 - Math.abs(y - shoulder + 3) && y > shoulder - 8;
          metal = dark && (y === shoulder - 3 || y === shoulder - 5 + Math.floor(x / 5));
        }
        if (mid && cls.fittedDoors && side) {
          const corner = x < 8 || x > r.w - 9;
          metal =
            (corner || (face === "left" && x > r.w / 3 && x < r.w * 0.74)) && y >= belt - 6 && y < belt - 4;
          dark = corner && y === belt - 4;
        }
        if (mid && cls.recipe === "icecream" && (face === "front" || face === "rear")) {
          dark = x < r.w / 3 && y >= belt - 8;
          metal = dark && y === belt - 5;
        }
        if (metal || dark) grid.keys[i] = (metal && !wreck ? P.Silver : P.Well) * 8 + (metal ? 2 : 0);
      }
  }
}

// Pull the nose back behind a raised bonnet lip. All adjoining faces share the same fold.
export function crushedNose([x, y, z]: Point, cls: VehicleClass): Point {
  const reach = Math.min(0.89, cls.length * 0.18);
  const t = Math.max(0, (z - cls.length / 2 + reach) / reach);
  return [x, y + t * (0.24 + (x / cls.width) * 0.15), z - t * reach * 0.54];
}

export function looseBumper(cls: VehicleClass, rear: boolean, wreck: boolean, emit: (face: Face) => void) {
  const profile = bodyProfile(cls),
    dir = rear ? 1 : -1;
  const w = profile.halfW(rear ? -0.96 : 0.96);
  const base = profile.bottom(rear ? -1 : 1);
  const point = (side: number, top: number, outer: number): Point => {
    const loose = side === (rear ? -1 : 1);
    const y = loose ? (wreck ? 0.095 : 0.12) : base + 0.075;
    return [side * w, y + top * 0.115, dir * (cls.length / 2 + 0.01 + (loose ? 0.15 : 0) + outer * 0.08)];
  };
  const mount = rear ? "bumperRear" : "bumperFront";
  for (const [a, b, c, d, normal, part] of [
    [point(-1, 0, 1), point(1, 0, 1), point(1, 1, 1), point(-1, 1, 1), [0, 0, dir], P.Trim],
    [point(-1, 1, 0), point(1, 1, 0), point(1, 1, 1), point(-1, 1, 1), [0, 1, 0], P.Silver],
    [point(-1, 0, 0), point(-1, 0, 1), point(-1, 1, 1), point(-1, 1, 0), [-1, 0, 0], P.Well],
    [point(1, 0, 0), point(1, 0, 1), point(1, 1, 1), point(1, 1, 0), [1, 0, 0], P.Well]
  ] as const)
    emit({ points: [a, b, c, d], normal: [...normal], mount, part });
}
