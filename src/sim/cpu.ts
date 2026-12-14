// Circuit rivals use the same steering, pedals and drift button as the player.
import type { CpuSkill } from '../seams/ids';
import type { Car, Controls } from './car';
import { turnAt, type Handling } from './handling';
import type { HazardField, HazardSpot } from './hazards';
import { SHOCKWAVE_RADIUS, type RaceItems } from './items';
import type { TrafficCar } from './race';
import { emptyWhere, type RaceTrack } from './track';

export interface Skill {
  /** Corner and straight speed targets as shares of the class's handling limits. */
  pace: Record<Car['carClass'], number>;
  variance: number;
  /** Pedal target; hard drivers carry naturally gained corner speed above the engine cap. */
  top: Record<Car['carClass'], number>;
  /** Seconds of margin before the braking point. */
  anticipation: number;
  /** Maximum radius where this driver tries a drift, by class. */
  driftRadius: Record<Car['carClass'], number>;
}

// Three-lap keyboard and CPU comparisons run on generated circuits in sim-balance.test.ts.
// The regular car uses a lower easy corner pace for a driver who never drifts.
export const SKILLS: Record<CpuSkill, Skill> = {
  easy: {
    pace: { kart: 0.84, regular: 0.78, scifi: 0.72 }, top: { kart: 0.86, regular: 0.86, scifi: 0.68 },
    variance: 0, anticipation: 0.4, driftRadius: { kart: 100, regular: 40, scifi: 52 },
  },
  normal: {
    pace: { kart: 0.90, regular: 1.045, scifi: 0.99 }, top: { kart: 0.95, regular: 0.99, scifi: 0.97 },
    variance: 0.035, anticipation: 0.28, driftRadius: { kart: 112, regular: 56, scifi: 68 },
  },
  hard: {
    pace: { kart: 1.0, regular: 1.08, scifi: 1.0 }, top: { kart: 1.02, regular: 1.045, scifi: 0.992 },
    variance: 0.055, anticipation: 0.2, driftRadius: { kart: 120, regular: 75, scifi: 73 },
  },
};

// Braking margin in seconds, extra traffic clearance in metres, defensive share of road width.
export const TEMPERAMENTS = [
  { name: 'late braker', hazardMargin: 1, margin: -0.16, clearance: 0, cover: 0.22, wide: 0.20, rocket: 70, mine: 25, shieldPlace: 2 },
  { name: 'blocker', hazardMargin: 2, margin: 0, clearance: 0, cover: 0.62, wide: 0, rocket: 70, mine: 25, shieldPlace: 2 },
  { name: 'clean', hazardMargin: 3, margin: 0.05, clearance: 1.4, cover: 0.22, wide: 0, rocket: 70, mine: 25, shieldPlace: 2 },
  { name: 'item hoarder', hazardMargin: 2, margin: 0, clearance: 0, cover: 0.22, wide: 0, rocket: 40, mine: 14, shieldPlace: 1 },
] as const;

export interface CpuDriver {
  temperament: typeof TEMPERAMENTS[number];
  steeringWait: number;
  heldWheel: number;
  seat: number;
  skill: Skill;
  jitter: number;
  lane: number;
  phase: number;
  trafficSpeed: number;
  passLane: number;
  passTime: number;
  band: number;
  lastDrift: number;
  rejoining: boolean;
  itemWait: number;
  itemRandom: () => number;
  reaction: number;
  miss: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

export function createCpu(seat: number, skill: CpuSkill, rng: () => number, seed = 0): CpuDriver {
  // A seeded rotation and direction deal every style once per four consecutive seats.
  const deal = Math.imul(seed ^ (seed >>> 16), 0x9e3779b1) >>> 0;
  const temperament = TEMPERAMENTS[((deal >>> 16) + seat * (deal & 1 ? 1 : -1)) & 3];
  return {
    seat, temperament, steeringWait: 0, heldWheel: 0, skill: SKILLS[skill], jitter: 0.96 + 0.08 * rng(),
    lane: (seat % 2 ? 1 : -1) * (0.24 + 0.28 * rng()), phase: rng() * 2 * Math.PI,
    rejoining: false, itemWait: 0, itemRandom: rng, reaction: { easy: 0.85, normal: 0.32, hard: 0.12 }[skill],
    miss: { easy: 0.4, normal: 0.15, hard: 0.04 }[skill],
    lastDrift: -100, trafficSpeed: Infinity, passLane: 0, passTime: 0, band: 1,
  };
}

/** Positive gap means the leading person is ahead. */
export function catchUp(driver: CpuDriver, gapMetres: number) {
  // Kinder ahead than behind: a CPU driver far ahead of the leading person eases off up to 8 % (at 72 m), one behind
  // pushes at most 4 % (at 60 m), so a new player is never left alone and a fast one still has to race.
  driver.band = 1 + (gapMetres < 0 ? Math.max(gapMetres / 900, -0.08) : Math.min(gapMetres / 1500, 0.04));
}

// Constant-steer circles at 120 Hz (sim-cpu): radius is ground speed / yaw rate.
// At full drift steer, lateral / forward speed was 0.28, 0.51, 0.65 for kart,
// regular and scifi. Lateral damping balances rotation at slip ≈ yaw rate / grip.
// Tabulate its inverse once per handling setup, including the speed-dependent fade.
const circles = new WeakMap<Handling, number[][]>();
export function cornerSpeed(h: Handling, radius: number, drift: boolean) {
  let curves = circles.get(h);
  const increment = h.top / 20;
  if (!curves) {
    curves = [[], []];
    for (const mode of [0, 1]) {
      for (let i = 1; i <= 32; i++) {
        const speed = i * increment;
        const rate = mode ? h.drift.base + h.drift.modIn : turnAt(h, speed);
        const grip = mode ? h.drift.grip : h.grip * (1 - h.gripFade * Math.min(1, speed / h.top) ** 2);
        curves[mode].push(speed * Math.hypot(1, rate / grip) / rate);
      }
    }
    circles.set(h, curves);
  }
  const curve = curves[Number(drift)];
  let lo = 0, hi = curve.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (curve[mid] < radius) lo = mid + 1;
    else hi = mid;
  }
  if (lo === 0) return increment;
  const share = clamp((radius - curve[lo - 1]) / (curve[lo] - curve[lo - 1]), 0, 1);
  return (lo + share) * increment;
}

function separation(a: number, b: number, length: number) {
  const gap = a - b;
  return gap > length / 2 ? gap - length : gap < -length / 2 ? gap + length : gap;
}

// The track publishes all objects in one batch. Project each forecast once for the whole grid.
type PredictedSpot = { s: number; offset: number; radius: number; active: boolean; index: number };

export class HazardForecast {
  private readonly near: PredictedSpot[] = [];
  private readonly far: PredictedSpot[] = [];
  private readonly where = emptyWhere();
  private nearCount = 0;
  private farCount = 0;

  constructor(private field: HazardField, private track: RaceTrack) {
    this.update(0);
  }

  update(time: number) {
    this.nearCount = this.sample(time + 0.4, this.near);
    this.farCount = this.sample(time + 0.8, this.far);
  }

  private sample(time: number, out: PredictedSpot[]) {
    const count = this.field.read(time);
    for (let i = 0; i < count; i++) {
      const spot: HazardSpot & { distance?: number; offset?: number } = this.field.ahead[i];
      const p = out[i] ??= { s: 0, offset: 0, radius: 0, active: false, index: -1 };
      p.active = spot.active;
      if (!p.active) continue;
      p.radius = spot.radius;
      if (spot.distance !== undefined && spot.offset !== undefined) {
        p.s = spot.distance;
        p.offset = spot.offset;
      } else {
        const w = this.track.locate(spot.x, spot.z, p.index, this.where, spot.y);
        p.s = w.s;
        p.offset = w.offset;
        p.index = w.index;
      }
    }
    return count;
  }

  avoid(d: CpuDriver, c: Car, lane: number, left: number, right: number) {
    let target = lane, nearest = Infinity;
    const speed = Math.max(5, c.fwd);
    const margin = d.temperament.hazardMargin;
    for (let i = 0; i < Math.max(this.nearCount, this.farCount); i++) {
      const near = i < this.nearCount ? this.near[i] : undefined;
      const far = i < this.farCount ? this.far[i] : undefined;
      const first = near?.active ? near : far;
      if (!first?.active) continue;
      const arrival = separation(first.s, c.where.s, this.track.length) / speed;
      const p = arrival <= 0.6 ? near : far;
      if (!p?.active) continue;
      const gap = separation(p.s, c.where.s, this.track.length);
      if (gap < -p.radius || gap >= nearest || arrival > 1.3 + margin * 0.2) continue;
      // Aim for the offset at interception, even during the last fraction of a second.
      const offset = near?.active && far?.active
        ? near.offset + (far.offset - near.offset) * clamp((arrival - 0.4) / 0.4, -1, 2)
        : p.offset;
      const clearance = p.radius + c.h.halfWidth + margin;
      if (offset < Math.min(lane, c.where.offset) - clearance ||
          offset > Math.max(lane, c.where.offset) + clearance) continue;
      const goLeft = offset - left > right - offset ||
        (offset - left === right - offset && c.where.offset < offset);
      target = goLeft ? Math.min(lane, offset - clearance - 1) : Math.max(lane, offset + clearance + 1);
      nearest = gap;
    }
    return target;
  }
}

function planLane(d: CpuDriver, c: Car, cars: readonly TrafficCar[], track: RaceTrack, dt: number,
  speed: number, width: number, reach: number, look: number, boostPads: boolean, items: RaceItems | null | undefined, finalLap: boolean, hazards?: HazardForecast) {
  const h = c.h, w = c.where;
  const aimS = w.s + look;
  const easy = d.skill === SKILLS.easy;
  d.phase += dt * (easy ? 0.8 : 0.23);
  const preferred = width * (d.lane + (easy ? 0.32 : 0.10) * Math.sin(d.phase));
  let lane = clamp(preferred + 0.24 * track.line(aimS), -width, width);
  const bend = track.curvature(aimS);
  if (d.temperament.wide && Math.abs(bend) > 0.012 && Math.sin(d.phase) > 0.35)
    lane += Math.sign(bend) * width * d.temperament.wide;
  let crowded = false, challenged = false;
  const laneLeft = Math.max(-width, reach - w.wallLeft), laneRight = Math.min(width, w.wallRight - reach);
  let left = laneLeft, right = laneRight;
  let trafficSpeed = Infinity;
  let lead: Car | undefined, nearest = Infinity;
  d.passTime -= dt;
  for (let i = 0; i < cars.length; i++) {
    const other = cars[i];
    if (!other || other.out || other === c || other.recover > 0) continue;
    const gap = separation(other.where.s, w.s, track.length);
    if (other.finishTime === null && gap < 0 && gap >= -0.6 * Math.max(2, other.fwd)) challenged = true;
    if (gap < -8 || gap > 18 + speed * 0.65) continue;
    const side = other.where.offset - w.offset;
    const clearance = h.halfWidth + other.h.halfWidth + 1.7 + d.temperament.clearance;
    crowded = true;
    if (Math.abs(gap) < 8 && Math.abs(side) < 6) {
      if (side > 0 || (side === 0 && c.seat < other.seat)) right = Math.min(right, other.where.offset - clearance);
      else left = Math.max(left, other.where.offset + clearance);
    }
    if (gap > 0 && gap < nearest && Math.abs(side) < clearance + 1 &&
        (other.fwd < speed + 1.5 || gap < 12)) {
      lead = other;
      nearest = gap;
    }
  }
  if (lead) {
    const clearance = h.halfWidth + lead.h.halfWidth + 1.7 + d.temperament.clearance;
    const o = lead.where.offset;
    if (d.passTime <= 0 && nearest > 5) {
      const passLeft = o - clearance, passRight = o + clearance;
      const favorLeft = w.offset < o - 0.8 || (w.offset < o + 0.8 && o > 0);
      if (passLeft >= left || passRight <= right) {
        d.passLane = passLeft >= left && (favorLeft || passRight > right) ? passLeft : passRight;
        d.passTime = 1.5;
      }
    }
    if (Math.abs(w.offset - o) < clearance) {
      // Leave room to brake even if the other driver starts braking at corner entry.
      const space = nearest - h.halfLength - lead.h.halfLength - 3 - speed * (0.2 + 0.18 * d.temperament.clearance);
      trafficSpeed = Math.max(3, lead.fwd + space * 0.65);
    }
  }
  if (d.passTime > 0) lane = d.passLane;
  else if (boostPads && !crowded) {
    for (let i = 0; i < track.pads.length; i++) {
      const pad = track.pads[i];
      const ahead = separation(pad.s, w.s, track.length);
      if (ahead < -pad.length || ahead > look + 14 || Math.abs(pad.offset - lane) > pad.halfWidth + 3) continue;
      const weight = clamp((look + 14 - ahead) / 14, 0, 1);
      lane += weight * (clamp(lane, pad.offset - pad.halfWidth, pad.offset + pad.halfWidth) - lane);
    }
  }
  if (challenged && (finalLap || d.temperament.name === 'blocker') && Math.abs(bend) > 0.008) {
    const inside = -Math.sign(bend) * width * d.temperament.cover;
    lane = bend > 0 ? Math.min(lane, inside) : Math.max(lane, inside);
  }
  if (items && !c.shield) lane = items.avoidMine(c, lane, width, look + 8);
  if (hazards && left <= right) lane = hazards.avoid(d, c, lane, left, right);
  lane = left <= right ? clamp(lane, left, right) : w.offset;
  lane = clamp(lane, laneLeft, laneRight);
  // Committed to a jump: in the last stretch before a lip no lane change (a car crossing the road as it takes off
  // keeps that sideways speed in the air and lands in the wall). On a side kicker, stay on it or beside it.
  const lip = lipAhead(track, w.s, Math.max(20, speed * 1.4));
  if (lip) {
    const on = w.offset >= lip.from && w.offset <= lip.to;
    lane = on || lip.from < -50 ? w.offset : w.offset < lip.from ? Math.min(w.offset, lip.from - 1.5) : Math.max(w.offset, lip.to + 1.5);
    lane = clamp(lane, laneLeft, laneRight);
  }

  d.trafficSpeed = trafficSpeed;
  return lane;
}

/** The next jump lip within `reach` metres ahead, or null. */
function lipAhead(track: RaceTrack, s: number, reach: number) {
  for (const l of track.lips) {
    let d = l.s - s;
    if (d < -track.length / 2) d += track.length;
    if (d >= 0 && d <= reach) return l;
  }
  return null;
}

const WALL_MARGIN = 0.15;
// Seconds of barrier runout visible at each class’s speed.
const WALL_LOOK = { kart: 0.13, regular: 0.14, scifi: 0.30 };
const forecastWhere = emptyWhere();

// Project the rounded body onto the road normal.
function bodyReach(h: Handling, cosine: number, sine: number) {
  return (h.halfWidth - h.cornerRadius) * Math.abs(cosine) +
    (h.halfLength - h.cornerRadius) * Math.abs(sine) + h.cornerRadius;
}

function projectedWallExcess(c: Car, track: RaceTrack, reach: number) {
  const h = c.h, w = c.where;
  // Follow the current arc to the next barrier face. A narrowing runoff can close on a
  // car which is already travelling back toward the road. Drift release accelerates it.
  const forecast = WALL_LOOK[c.carClass];
  const twist = c.yawRate * forecast * 0.5;
  const aheadX = c.x + forecast * (c.vx * Math.cos(twist) + c.vz * Math.sin(twist));
  const aheadZ = c.z + forecast * (c.vz * Math.cos(twist) - c.vx * Math.sin(twist));
  const ahead = track.locate(aheadX, aheadZ, w.index, forecastWhere, c.y);
  const futureYaw = c.yaw + c.yawRate * forecast - Math.atan2(-ahead.tx, -ahead.tz);
  const futureReach = bodyReach(h, Math.cos(futureYaw), Math.sin(futureYaw)) + WALL_MARGIN;
  const sweptReach = Math.max(reach, futureReach);
  return ahead.offset - clamp(ahead.offset, sweptReach - ahead.wallLeft, ahead.wallRight - sweptReach);
}

function clearExit(c: Car, track: RaceTrack, dir: number, preview: number, driftRadius: number,
  lane: number, pace: number, braking: number, margin: number) {
  const h = c.h, w = c.where;
  // Plan room for the full burst and the braking distance into the next corner.
  let exit = preview;
  while (exit < preview + h.top * 5 && -dir * track.curvature(w.s + exit) > 1 / (1.12 * driftRadius)) exit += 8;
  const burst = h.top * h.drift.power[2];
  const exitDistance = burst * h.drift.turbo[2];
  const runout = exitDistance + burst * burst / (2 * braking);
  for (let ahead = exit; ahead < exit + runout; ahead += 6) {
    const reversal = track.curvature(w.s + ahead) * dir;
    if (reversal <= 0.004) continue;
    const radius = Math.max(3, 1 / reversal + dir * lane);
    const limit = cornerSpeed(h, radius, reversal > 1 / driftRadius) * pace;
    if (burst * burst > limit * limit + 2 * braking * Math.max(0, ahead - exit - exitDistance - margin)) {
      return false;
    }
  }
  return true;
}

export function driveCpu(d: CpuDriver, c: Car, cars: readonly TrafficCar[], track: RaceTrack, dt: number,
  driftOn: boolean, out: Controls, boostPads = true, items?: RaceItems | null, finalLap = false, danger = false, hazards?: HazardForecast): Controls {
  const h = c.h, w = c.where;
  const speed = Math.max(0, c.fwd);
  const width = Math.max(0, w.halfWidth - h.halfWidth - 0.8);
  const look = clamp(6 + speed * 0.43, 8, 31);
  const aimS = w.s + look;
  const driftRadius = d.skill.driftRadius[c.carClass];
  const preview = clamp(speed * 0.22, 3, 10);
  const k = track.curvature(w.s + preview);
  const dir = -Math.sign(k);
  // Allow for travel toward the inside while the chassis unwinds at release.
  const lateralSpeed = c.vx * -w.tz + c.vz * w.tx;
  const noseX = -Math.sin(c.yaw), noseZ = -Math.cos(c.yaw);
  const along = noseX * w.tx + noseZ * w.tz;
  const across = -noseX * w.tz + noseZ * w.tx;
  const slipAngle = Math.atan((h.drift.base + h.drift.modIn) / h.drift.grip);
  const driftReach = bodyReach(h, Math.cos(slipAngle), Math.sin(slipAngle));
  const sliding = driftOn && !d.rejoining && (c.driftDir || Math.abs(k) > 1 / driftRadius);
  const reach = Math.max(bodyReach(h, along, across), sliding ? driftReach : 0) + WALL_MARGIN;
  const insideSpeed = Math.max(0, dir * lateralSpeed);
  const room = (dir > 0 ? w.wallRight : w.wallLeft) - dir * w.offset - reach;
  const normalUnwind = h.yawLag + 0.5 / h.drift.grip;
  const closingSpeed = Math.max(insideSpeed, speed * Math.sin(slipAngle));
  const unwind = c.carClass === 'regular' && room < 2 * closingSpeed ? 0.62 : normalUnwind;
  // On a wide road the extra paved room can absorb part of a long drift release.
  const spare = 0.5 * Math.max(0, width - 2 * (driftReach + WALL_MARGIN));
  const inside = dir * w.offset + Math.max(insideSpeed * normalUnwind, insideSpeed * unwind - spare);
  let lane = planLane(d, c, cars, track, dt, speed, width, reach, look, boostPads, items, finalLap, hazards);
  const effort = d.band * (d.jitter + d.skill.variance * Math.sin(d.phase * 0.83)) * (danger ? 1.025 : 1);
  const pace = d.skill.pace[c.carClass] * effort;
  const braking = h.brake * 0.70;
  const margin = speed * (d.skill.anticipation + d.temperament.margin) + 3;
  const horizon = margin + speed * speed / (2 * braking) + 10;
  const excess = projectedWallExcess(c, track, reach);
  if (excess) lane = clamp(lane - excess, reach - w.wallLeft, w.wallRight - reach);
  const driftReady = Math.abs(k) > 1 / driftRadius && speed >= h.drift.min * h.top + 0.6;
  let drift = driftOn && driftReady && c.progress - d.lastDrift > speed * 0.65;
  if (c.driftDir) {
    drift = driftOn && c.driftDir === dir && (Math.abs(k) > 1 / (1.12 * driftRadius) ||
      c.driftTier === 0) && inside < width + (c.driftTier === 0 ? 1.4 : 0.25);
    d.lastDrift = c.progress;
  } else if (inside > width - 2) drift = false;
  if (excess && (c.driftDir || Math.sign(excess) === -dir)) drift = false;
  if (drift && !c.driftDir && c.carClass !== 'kart') {
    drift = clearExit(c, track, dir, preview, driftRadius, lane, pace, braking, margin);
  }
  // In the heavy car, how firmly each driver carries the throttle between braking zones
  // makes straights another place to pass, even when both drivers choose similar lines.
  const throttlePace = c.carClass === 'regular' ? 1 + 0.065 * Math.sin(d.phase) : 1;
  let target = throttlePace * h.top * d.skill.top[c.carClass] * effort * (c.boostTime > 0 ? c.boostPower : 1);
  // Over its own pace a driver only lifts (a burst or a slope may carry it there); it brakes for what binds below it.
  const paceTarget = target;
  for (let a = 0; a <= horizon; a += 5) {
    const bend = track.curvature(w.s + a);
    if (Math.abs(bend) < 0.004) continue;
    const radius = Math.max(3, 1 / Math.abs(bend) + Math.sign(bend) * lane);
    const slide = drift && -Math.sign(bend) === (c.driftDir || dir);
    const limit = cornerSpeed(h, radius, slide) * pace;
    target = Math.min(target, Math.sqrt(limit * limit + 2 * braking * Math.max(0, a - margin)));
  }
  target = Math.min(target, d.trafficSpeed);

  // Pure pursuit follows the velocity vector. In a slide the nose is already
  // pointing into the bend; targeting the chord with the nose alone runs wide.
  // At craft speed a sudden lane change can leave the car travelling sideways off a crest.
  const aimLane = c.carClass === 'scifi' && speed > h.top * 0.85
    ? clamp(lane, w.offset - 0.15 * look, w.offset + 0.15 * look) : lane;
  const p = track.pointAt(aimS, aimLane);
  const dx = p.x - c.x, dz = p.z - c.z;
  const travel = Math.hypot(c.vx, c.vz);
  const fx = travel > 3 && c.fwd > 0 ? c.vx / travel : -Math.sin(c.yaw);
  const fz = travel > 3 && c.fwd > 0 ? c.vz / travel : -Math.cos(c.yaw);
  const cross = -fz * dx + fx * dz;
  const distance = Math.max(4, Math.hypot(dx, dz));
  const gain = 2 * Math.max(5, travel) / distance;
  const pathTurn = -k * travel / Math.max(0.6, 1 + k * lane);
  const grip = c.driftDir ? h.drift.grip : h.grip * (1 - h.gripFade * Math.min(1, speed / h.top) ** 2);
  const slip = Math.atan2(c.lat, Math.max(1, speed));
  const yaw = gain * (cross / distance + Math.atan(pathTurn / grip) + slip +
    (pathTurn + c.yawRate) * h.yawLag);
  let wheel = yaw / Math.max(0.4, turnAt(h, speed));
  if (c.driftDir && drift) {
    const delta = yaw * c.driftDir - h.drift.base;
    wheel = c.driftDir * delta / (delta > 0 ? h.drift.modIn : h.drift.modOut);
  } else if (drift) wheel = dir;
  if (excess) {
    wheel = clamp(wheel - excess * 1.5, -1, 1);
    target = Math.min(target, Math.max(h.turnFull, speed - Math.abs(excess) * (c.carClass === 'regular' ? 10 : 12)));
  }
  if (along < 0.35) {
    // Spun or nose-in: unwind the slide and pivot back toward the road.
    drift = false;
    target = Math.min(target, h.turnFull + 2);
    wheel = Math.sign(-noseZ * dx + noseX * dz) || 1;
  }
  let pivot = false;
  if (c.stun) d.rejoining = true;
  if (d.rejoining && !c.stun) {
    // Keep the turning circle small after a spin until the nose and velocity both follow the road.
    const aim = track.pointAt(w.s + 10, w.offset * 0.45);
    const dx = aim.x - c.x, dz = aim.z - c.z;
    const error = Math.atan2(-noseZ * dx + noseX * dz, noseX * dx + noseZ * dz);
    d.rejoining = Math.abs(error) > 0.18 || c.fwd < -0.3;
    if (d.rejoining) {
      drift = false;
      // Facing backwards against a barrier, the shorter turn can run into it for the entire U-turn.
      const atBarrier = Math.abs(w.offset) > width && along < -0.4;
      const turn = atBarrier ? Math.sign(w.offset) : clamp(3 * error, -1, 1);
      pivot = Math.abs(excess) > 0 && Math.sign(excess) === Math.sign(across);
      wheel = turn * (c.fwd < -0.3 ? -1 : 1);
      target = h.turnFull;
    }
  }
  // A hit can leave the chassis sliding backwards for several seconds. Guide the rear
  // along the road until the tyres regain forward drive.
  const backingRoom = lateralSpeed > 0 ? w.wallRight - w.offset : w.wallLeft + w.offset;
  const rollingBack = d.rejoining && c.fwd < -0.5 && backingRoom < reach + Math.abs(lateralSpeed) * 1.2;
  if (rollingBack) {
    const rearTarget = track.pointAt(w.s - look, w.offset * 0.35);
    const dx = rearTarget.x - c.x, dz = rearTarget.z - c.z;
    const rearError = Math.atan2(noseZ * dx - noseX * dz, -noseX * dx - noseZ * dz);
    wheel = -clamp(3 * rearError, -1, 1);
    drift = false;
  }
  out.analog = true;
  out.item = out.nitro = false;
  out.drift = !c.stun && drift && (c.driftDir !== 0 || c.steer * dir >= -0.1);
  if (d.skill === SKILLS.easy) {
    d.steeringWait -= dt;
    if (d.steeringWait <= 0) {
      d.heldWheel = wheel;
      d.steeringWait = 0.10;
    }
    wheel = d.heldWheel;
  }
  out.steer = c.stun ? 0 : clamp(wheel, -1, 1);
  out.throttle = !c.stun && speed < target ? clamp((target - speed) / 1.5, 0.2, 1) : 0;
  out.brake = c.stun || target >= paceTarget ? 0 : clamp((speed - target) / 2, 0, 1);
  // Both pedals let a nearly stationary car turn its nose without driving into the face.
  if (pivot) { out.throttle = 1; out.brake = 1; }
  if (rollingBack) { out.throttle = 0; out.brake = 0; }
  // Aim a second down the centre line. Cut the glide short if our projected path will miss the landing lane.
  if (c.airborne && h.glide < 1 && !c.stun) {
    const landing = track.pointAt(w.s + speed, 0);
    const side = (landing.x - c.x - c.vx) * -w.tz + (landing.z - c.z - c.vz) * w.tx;
    out.steer = clamp(side / 5 + slip * 2, -1, 1);
    out.drift = Math.abs(side) < width * 0.6;
  }
  return out;
}

function straight(d: CpuDriver, c: Car, track: RaceTrack, out: Controls, seconds: number) {
  if (d.rejoining || c.fwd < 0.55 * c.h.top || Math.abs(out.steer) > 0.3 || out.brake || out.drift || c.boostTime > 0.1 && c.boostSource !== 'nitro') return false;
  const reach = c.h.top * seconds;
  for (let ahead = 0; ahead <= reach; ahead += 6)
    if (Math.abs(track.curvature(c.where.s + ahead)) > 0.006) return false;
  return true;
}

/** Tactical inputs are decided on the simulation clock, separately from the steering loop. */
export function cpuAbilities(d: CpuDriver, c: Car, cars: readonly TrafficCar[], track: RaceTrack, dt: number,
  positions: number[], items: RaceItems | null, nitro: boolean, out: Controls) {
  if (c.stun || c.finishTime !== null || c.recover > 0) return;
  // Hard drivers spend a quarter tank on shorter straights and finish the burn while the exit is clear.
  // When easing off ahead of the pack, they save that charge for the next challenge.
  const hard = d.skill === SKILLS.hard;
  const reserve = hard ? (c.boostSource === 'nitro' ? 0 : 0.25) : 0.5;
  out.nitro = nitro && (!hard || d.band >= 0.99) && c.nitro > reserve && straight(d, c, track, out, hard ? 1 : 1.5);
  if (!items || !c.item || c.itemRoll > 0) {
    d.itemWait = d.reaction;
    return;
  }
  d.itemWait -= dt;
  if (d.itemWait > 0) return;
  d.itemWait = d.reaction;
  let useful = false;
  if (c.item === 'burst') useful = straight(d, c, track, out, 1.8);
  else if (c.item === 'shield' && (positions[c.seat] <= d.temperament.shieldPlace || items.rocketNear(c))) useful = true;
  else for (const o of cars) {
    if (!o || o.out || o.away || o === c || o.finishTime !== null) continue;
    const gap = o.progress - c.progress;
    switch (c.item) {
      case 'rocket': useful = positions[o.seat] === positions[c.seat] - 1 && gap > 0 && gap <= d.temperament.rocket; break;
      case 'mine': useful = gap < 0 && gap >= -d.temperament.mine; break;
      case 'shield': useful = o.item === 'shockwave' && Math.hypot(o.x - c.x, o.z - c.z) <= 14; break;
      case 'shockwave': {
        const dy = o.y + o.hop - c.y;
        useful = Math.abs(dy) <= 3 && Math.hypot(o.x - c.x, o.z - c.z, dy) <= SHOCKWAVE_RADIUS;
        break;
      }
    }
    if (useful) break;
  }
  out.item = useful && d.itemRandom() >= d.miss;
}
