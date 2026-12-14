// Hazards (switch `hazards`): tracks places, moves and draws the environment's moving obstacles and says where each
// is at any race time (`hazardsAt`, the same on every page); core hits cars with them. A hit is never a dead stop:
// a spin keeps 60 % of the speed and throws the car clear, a bump shoves the car sideways and keeps most of it, a slow costs about 40 %. One hit
// per object per pass (a second of immunity to that object), a short grace after any hit.
import { endDrift, type Car } from './car';
import type { RaceMoment } from '../seams/race';

/** One object at one race time, as tracks' `hazardsAt` fills it. */
export interface HazardSpot {
  hazard: number;
  object: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  active: boolean;
  effect: 'spin' | 'bump' | 'slow';
}

/** Fills `out` with every hazard object at `time` (seconds since the green light); returns how many it wrote. */
export type HazardsAt = (time: number, out: HazardSpot[]) => number;

/** A car's own radius for the hit test, by class (half its width, about). */
const CAR_RADIUS = { kart: 0.9, regular: 1.1, scifi: 1.1 } as const;

export class HazardField {
  private spots: HazardSpot[] = [];
  /** Race time until which a car ignores an object (key: seat * 4096 + hazard * 64 + object), and any object. */
  private immune = new Map<number, number>();
  private grace = new Float64Array(16);

  constructor(private readonly at: HazardsAt) {}

  /** Where the objects are at `time` (for the CPU drivers to look ahead): fills a reused list (`ahead`), returns
   * the count. */
  readonly ahead: HazardSpot[] = [];
  read(time: number) {
    return this.at(time, this.ahead);
  }

  /** Hits the given cars (those this page steps) at `time`; moments go to `out`. */
  step(time: number, cars: readonly Car[], out: RaceMoment[]) {
    if (time <= 0) return;
    const n = this.at(time, this.spots);
    for (const c of cars) {
      if (c.finishTime !== null || this.grace[c.seat] > time) continue;
      const r = CAR_RADIUS[c.carClass];
      for (let i = 0; i < n; i++) {
        const h = this.spots[i];
        if (!h.active) continue;
        const dx = c.x - h.x, dz = c.z - h.z, dy = c.y + 0.5 - h.y, reach = h.radius + r;
        if (dx * dx + dz * dz > reach * reach || Math.abs(dy) > h.radius + 1.5) continue;
        const key = c.seat * 4096 + h.hazard * 64 + h.object;
        // Still touching an object that hit it: no second hit until the car is clear of it for a moment.
        if ((this.immune.get(key) ?? -1) > time) {
          this.immune.set(key, time + 0.5);
          continue;
        }
        this.immune.set(key, time + 1);
        this.grace[c.seat] = time + 0.4;
        out.push(hit(c, h, dx, dz, out));
        break;
      }
    }
  }
}

/** The reaction: always moving afterwards, never a dead stop. */
function hit(c: Car, h: HazardSpot, dx: number, dz: number, out: RaceMoment[]): RaceMoment {
  const speed = Math.hypot(c.vx, c.vz);
  if (h.effect === 'spin' && !c.shield) {
    endDrift(c, false, out);
    c.boostTime = 0;
    c.boostPower = 1;
    c.boostSource = null;
    c.stun = 'spin';
    c.stunTime = c.carClass === 'scifi' ? 0.5 : 0.6;
    // Spun and thrown clear of the object, with most of the way forward kept.
    const keep = 0.6, d = Math.hypot(dx, dz) || 1, push = Math.max(3, speed * 0.15);
    c.vx = c.vx * keep + (dx / d) * push;
    c.vz = c.vz * keep + (dz / d) * push;
    c.fwd *= keep;
    c.lat *= keep;
  } else if (h.effect === 'bump' || (h.effect === 'spin' && c.shield)) {
    // Shoved away from the object's centre, a quarter of the speed turned sideways, 90 % kept.
    const d = Math.hypot(dx, dz) || 1, push = Math.max(4, speed * 0.25);
    c.vx = c.vx * 0.9 + (dx / d) * push;
    c.vz = c.vz * 0.9 + (dz / d) * push;
  } else {
    // Slowed and glancing off its side (a block, a cone, a crab is not driven through).
    const d = Math.hypot(dx, dz) || 1;
    c.vx = c.vx * 0.6 + (dx / d) * 3;
    c.vz = c.vz * 0.6 + (dz / d) * 3;
    c.fwd *= 0.6;
  }
  const strength = Math.min(1, 0.35 + speed / Math.max(1, c.h.top));
  return { type: 'hazardHit', seat: c.seat, value: strength, x: c.x, y: c.y, z: c.z };
}
