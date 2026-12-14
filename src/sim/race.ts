// One race: the grid, the countdown and start boosts, every car's fixed step, contact between cars, laps,
// positions, wrong way, recovery, the finish and the results. Cars this page does not own (friends on other
// clients, CPU drivers run by the party leader) are placed by `setRemote` and only collide.
import type { GarageChoice } from '../cars/garage-choice';
import { OUT_SHOW } from '../seams/cars';
import type { CarClass, CpuSkill, Phase, Speed, Steering, Switches } from '../seams/ids';
import type { RaceMoment, ResultRow } from '../seams/race';
import { type Car, type Controls, correctWallCorners, createCar, endDrift, giveBoost, neutral, speedOf, stepCar } from './car';
import { type CpuDriver, HazardForecast, catchUp, createCpu, cpuAbilities, driveCpu } from './cpu';
import { HazardField, type HazardsAt } from './hazards';
import { RaceItems } from './items';
import { scaled, steered } from './handling';
import { edgeAssist, learnDriver, noteDriver, seedLevel } from './assist';
import type { RaceTrack } from './track';

export const COUNTDOWN = 3;
const COAST_RULES = { drift: false, pads: false };
const ITEM_START = 12;
const PLAYER_START_GRACE = 15;
/** A person hit by an item is spared the CPU drivers' items for this long, about a lap (more than one hit a lap is no fun). */
const ITEM_SPARE = 40;
/** A CPU driver hit by an item is spared the other CPU drivers' items for about a lap: with a box row every 12 s, a
 * pack of CPU drivers would otherwise spend the race hitting each other. */
const CPU_SPARE = 45;
/** Seconds after the last person finishes before the results (CPU drivers still racing get estimated times). */
const FINISH_HOLD = 4;
/** With two or more people racing: seconds after the first of them finishes before the race closes on the rest
 * (a friend whose page is hidden, or who is far behind, gets a projected time; nobody waits for ever). */
const STRAGGLER_LIMIT = 40;
/** Cup points by finishing place. */
export const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

export type Owner = 'local' | 'remote' | 'cpu';

export interface Entrant {
  seat: number;
  id: string;
  name: string;
  owner: Owner;
  finish?: GarageChoice;
  variant: number;
  avatar?: string;
  /** Local view index for local players. */
  view: number;
  /** Turbo start layers from the results offers (rewarded or bought): a perfect launch held longer. Unranked. */
  turbo?: number;
}

export interface RaceSetup {
  track: RaceTrack;
  carClass: CarClass;
  speed: Speed;
  /** How quickly people's cars answer the wheel (`params.steering`); absent: `quick`. CPU drivers keep the class's own. */
  steering?: Steering;
  cpuSkill: CpuSkill;
  laps: number;
  switches: Switches;
  hazardsAt?: HazardsAt;
  entrants: Entrant[];
  seed: number;
  /** Whether this page runs the CPU drivers (alone, or the party leader). */
  runsCpu: boolean;
  /** People the round started with, when that is more than this page can count (it arrived after one left). */
  starters?: readonly number[];
  /** Each person's assist level carried from their last race in this session (by entrant id); 1 when absent. */
  assistLevels?: Record<string, number>;
}

export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RaceCar extends Car {
  /** A friend whose page is hidden or dropped: the car waits where it is and nothing touches it until they return. */
  away: boolean;
  out: boolean;
  outFor: number;
  outLap: number | null;
  danger: boolean;
}

/** Standalone physics cars have no race status. */
/** `away`: a friend whose page is hidden; its car waits where it stopped, out of everyone's way. */
export type TrafficCar = Car & { out?: boolean; away?: boolean };

function comparePlace(a: RaceCar, b: RaceCar) {
  if (a.out || b.out) return Number(a.out) - Number(b.out) || (b.outLap ?? 0) - (a.outLap ?? 0) || a.seat - b.seat;
  if (a.finishTime !== null || b.finishTime !== null) {
    if (a.finishTime === null) return 1;
    if (b.finishTime === null) return -1;
    return a.finishTime - b.finishTime || a.seat - b.seat;
  }
  return b.progress - a.progress || a.seat - b.seat;
}

export class Race {
  readonly cars: RaceCar[] = [];
  readonly cpu = new Map<number, CpuDriver>();
  readonly entrants: Entrant[];
  readonly entrantBySeat: Entrant[] = [];
  private readonly order: RaceCar[] = [];
  private readonly drained: RaceMoment[] = [];
  private readonly coastEvents: RaceMoment[] = [];
  private readonly idle = neutral();
  phase: Phase = 'countdown';
  /** Race clock: negative during the countdown. */
  time = -COUNTDOWN;
  events: RaceMoment[] = [];
  results: ResultRow[] = [];
  /** Authority-owned completed finishes and knockouts; the placed table itself once sealed. */
  officialRows: ResultRow[] = [];
  positions: number[] = [];
  gaps: number[] = [];
  private pressAt = new Map<number, number>();
  private overtakeCool: number[] = [];
  private lastShove: number[] = [];
  /** When each car was last hit by an item (race time). */
  private lastItemHit: number[] = [];
  /** Last leader crossing processed, including on an authority handover. */
  eliminationLap = 0;
  private allPeopleDone = -1;
  /** Absolute race times. Only the authority starts or cancels a deadline. */
  deadlines: { finish: number | null; away: number | null } = { finish: null, away: null };
  /** People on the grid when the race was made (a later departure does not change what the others were promised). */
  private readonly peopleAtStart: number;
  private rng: () => number;
  private scratch: Controls = neutral();
  private assisted: Controls = neutral();
  private guided: Controls = neutral();
  private readonly hazards?: HazardField;
  private readonly forecast?: HazardForecast;
  private readonly hazardCars?: RaceCar[];
  readonly items: RaceItems | null;
  private readonly burning: boolean[] = [];
  private readonly coveredSource: Car['boostSource'][] = [];
  private readonly coveredPower: number[] = [];
  readonly rules: { drift: boolean; pads: boolean };
  /** This page steps the CPU drivers (alone, or holding the party's authority); it changes on a handover. */
  runsCpu: boolean;

  constructor(readonly setup: RaceSetup) {
    if (!setup.switches.boostPads || !setup.switches.items) {
      this.setup = { ...setup, track: { ...setup.track,
        pads: setup.switches.boostPads ? setup.track.pads : [],
        boxes: setup.switches.items ? setup.track.boxes : [],
      } };
    }
    this.entrants = setup.entrants.filter(e => setup.switches.rivals || e.owner !== 'cpu').map(e => ({ ...e }));
    this.runsCpu = setup.runsCpu;
    this.rng = mulberry(setup.seed * 7919 + 13);
    this.items = setup.switches.items ? new RaceItems(setup.track, mulberry(setup.seed ^ 0x51ed270b)) : null;
    this.rules = { drift: setup.switches.drift, pads: setup.switches.boostPads };
    const h = scaled(setup.carClass, setup.speed);
    const personal = steered(h, setup.carClass, setup.steering ?? 'quick');
    // People start at the back of the grid: the first race is a climb through the field.
    const people = this.entrants.filter(e => e.owner !== 'cpu');
    const cpus = this.entrants.filter(e => e.owner === 'cpu');
    const order = [...cpus, ...people];
    order.forEach((e, i) => {
      const car = Object.assign(createCar(e.seat, setup.carClass, e.variant, e.owner === 'cpu' ? h : personal, setup.track, Math.min(7, i)),
        { away: false, out: false, outFor: 0, outLap: null, danger: false });
      if (e.owner !== 'cpu') seedLevel(car, setup.assistLevels?.[e.id]);
      this.entrantBySeat[e.seat] = e;
      this.order.push(car);
      this.cars[e.seat] = car;
      if (e.owner === 'cpu') this.cpu.set(e.seat, createCpu(e.seat, setup.cpuSkill, this.rng, this.setup.seed));
    });
    if (setup.switches.hazards && setup.hazardsAt) {
      this.hazards = new HazardField(setup.hazardsAt);
      this.hazardCars = [];
      this.forecast = new HazardForecast(this.hazards, setup.track);
    }
    this.peopleAtStart = Math.max(people.length, setup.starters?.length ?? 0);
    this.positions = this.cars.map(() => 0);
    this.gaps = this.cars.map(() => 0);
    this.rank();
  }

  car(seat: number) {
    return this.cars[seat];
  }

  get lapLength() {
    return this.setup.track.length;
  }

  /** One fixed step. `controls` by seat for the local players. */
  step(dt: number, controls: Map<number, Controls>) {
    const prev = this.time;
    this.time += dt;
    const { track } = this.setup;
    if (this.phase === 'countdown') {
      for (let n = 3; n >= 1; n--) if (prev < -n + 1e-9 && this.time >= -n) this.moment(-1, 'countdown', n, 0, 0, 0);
      for (const e of this.entrants) {
        if (e.owner !== 'local') continue;
        const c = controls.get(e.seat);
        this.cars[e.seat].heldThrottle = c?.throttle ?? 0;
        if (c && c.throttle > 0) {
          if (!this.pressAt.has(e.seat)) this.pressAt.set(e.seat, this.time);
        } else this.pressAt.delete(e.seat);
      }
      if (this.time >= 0) {
        this.phase = 'racing';
        this.moment(-1, 'go', 0, 0, 0, 0);
        for (const e of this.entrants) this.launch(e, controls.get(e.seat));
      } else return;
    }
    if (this.phase !== 'racing' && this.phase !== 'finished') return;

    if (this.runsCpu && this.cpu.size) this.forecast?.update(this.time);
    const firstEvent = this.events.length;
    const items = this.items;
    // Mild catch-up: CPU drivers ease off ahead of the leading person and push a little behind them.
    let lead = -Infinity, activeGrid = 0, protectedPeople = 0, sparedCpus = 0, cpus = 0;
    for (let i = 0; i < this.entrants.length; i++) {
      const e = this.entrants[i];
      // Who is a CPU driver, knocked out or not: a shot a CPU driver fired stays a CPU driver's shot.
      if (items && e.owner === 'cpu') cpus |= 1 << e.seat;
      if (this.cars[e.seat].out) continue;
      activeGrid++;
      const since = this.time - (this.lastItemHit[e.seat] ?? -Infinity);
      if (items && e.owner !== 'cpu' && (this.time < PLAYER_START_GRACE || since < ITEM_SPARE)) protectedPeople |= 1 << e.seat;
      if (items && e.owner === 'cpu' && since < CPU_SPARE) sparedCpus |= 1 << e.seat;
      if (e.owner !== 'cpu' && this.cars[e.seat].finishTime === null) lead = Math.max(lead, this.cars[e.seat].progress);
    }
    // With no person racing, pace the CPU field around the chasing pack.
    const chasePack = lead === -Infinity && activeGrid > 0;
    let gapScale = 1;
    if (chasePack) {
      // Pace the field around the nearest pursuer. Pacing the front pair against third
      // can slow the challenger as much as the leader and leave the same driver ahead for laps.
      lead = this.order[Math.min(1, activeGrid - 1)].progress;
      gapScale = this.setup.cpuSkill === 'easy' ? 6 : 12;
    }
    for (let i = 0; i < this.entrants.length; i++) {
      const e = this.entrants[i];
      const car = this.cars[e.seat];
      if (car.out) {
        if (car.outFor < OUT_SHOW) this.coastOut(car, dt);
        continue;
      }
      if (e.owner === 'remote') continue;
      if (e.owner === 'cpu' && !this.runsCpu) continue;
      const covered = this.coveredPower[e.seat];
      if (covered) {
        if (car.boostSource === 'nitro') {
          car.boostSource = this.coveredSource[e.seat];
          car.boostPower = covered;
        }
        this.coveredPower[e.seat] = 0;
      }
      if (e.owner === 'cpu') catchUp(this.cpu.get(e.seat)!, (lead - car.progress) * gapScale);
      let inp: Controls;
      if (car.finishTime !== null && (e.owner !== 'cpu' || this.closed)) {
        // People coast past the line; after results no CPU starts another racing manoeuvre.
        const cpu = this.cpu.get(e.seat) ?? createCpu(e.seat, 'easy', this.rng, this.setup.seed);
        this.cpu.set(e.seat, cpu);
        inp = driveCpu(cpu, car, this.cars, track, dt, false, this.scratch, this.rules.pads);
        inp.throttle *= 0.6;
      } else if (e.owner === 'cpu') {
        inp = driveCpu(this.cpu.get(e.seat)!, car, this.cars, track, dt, this.rules.drift,
          this.scratch, this.rules.pads, items, car.lap === this.setup.laps, car.danger, this.forecast);
      } else {
        inp = controls.get(e.seat) ?? this.idle;
        car.heldSteer = inp.steer;
        car.heldThrottle = inp.throttle;
        car.heldBrake = inp.brake;
        // Switch `assist`: the stay-on-track guide for every person on every lap and every input (assist.ts; it acts
        // only when the car would leave the road within 0.6 s). Off: no guide; a touch player keeps its own light
        // push away from the barriers (assist: true from the input). CPU drivers never use it.
        if (this.setup.switches.assist && inp.assist !== 'guide') inp = Object.assign(this.guided, inp, { assist: 'guide' });
        else if (!this.setup.switches.assist && inp.assist === 'guide') inp = Object.assign(this.guided, inp, { assist: false });
        if (this.setup.switches.assist && this.phase === 'racing' && car.finishTime === null)
          learnDriver(car, inp, this.setup.track, dt, this.time);
        if (inp.assist) inp = edgeAssist(car, inp, this.assisted, this.setup.track);
      }
      if (e.owner === 'cpu' && (items || this.setup.switches.nitro))
        cpuAbilities(this.cpu.get(e.seat)!, car, this.cars, track, dt, this.positions, this.time >= ITEM_START ? items : null, this.setup.switches.nitro, inp);
      if (items) this.itemInput(items, car, inp.item, dt);
      if (this.setup.switches.nitro) this.spendNitro(car, inp, dt);
      const x = car.x, z = car.z;
      // A stopped skid can retain a sub-centimetre-per-second reverse velocity. Let the engine start from rest.
      if (inp.throttle > 0 && car.fwd < 0 && car.vx ** 2 + car.vz ** 2 < 0.01 ** 2) car.vx = car.vz = 0;
      const wasAirborne = car.airborne, before = this.events.length;
      stepCar(car, inp, dt, track, this.rules, this.events);
      // A barrier or a drift boost tells how a person drives (the assist level, assist.ts).
      if (e.owner !== 'cpu' && this.setup.switches.assist && this.phase === 'racing') {
        for (let i = before; i < this.events.length; i++) {
          const m = this.events[i];
          if (m.seat === e.seat && (m.type === 'wall' || m.type === 'driftBurst')) noteDriver(car, m.type, this.time, m.value);
        }
      }
      // Carry a sustained glide through a clean touchdown. Its reward scales with time held,
      // on top of the ordinary landing burst; a sideways or off-road touchdown earns none.
      if (wasAirborne && !car.airborne && car.glideTime > 0.15 && car.surface !== 'rough' &&
          car.boostSource === 'pad' && car.wallStun <= 0 && !car.stun &&
          -Math.sin(car.yaw) * car.vx - Math.cos(car.yaw) * car.vz > 0.97 * speedOf(car)) {
        const charge = Math.min(1, car.glideTime / 0.7);
        giveBoost(car, 'pad', 1.6 * charge, car.h.boost.padPower, car.h.top * 0.06 * charge);
      }
      this.progress(car);
      items?.collect(car, x, z, this.positions[e.seat], activeGrid, this.time, this.events);
    }
    // All cars have advanced to this tick. Remove the last car before resolving impacts and wakes.
    const decideElimination = this.setup.switches.elimination && this.runsCpu;
    if (decideElimination) {
      this.rank();
      this.elimination();
    }
    if (this.hazards && this.hazardCars) {
      let count = 0;
      for (const car of this.order) {
        if (!car.out && this.owns(car.seat)) this.hazardCars[count++] = car;
      }
      this.hazardCars.length = count;
      this.hazards.step(this.time, this.hazardCars, this.events);
    }
    if (this.runsCpu) items?.step(dt, this.time, this.cars, this.events, this.time >= ITEM_START, protectedPeople, sparedCpus, cpus);
    if (items) for (let i = firstEvent; i < this.events.length; i++) {
      const m = this.events[i];
      if (m.type === 'itemHit') this.lastItemHit[m.seat] = this.time;
    }
    this.contact();
    this.slipstream(dt);
    if (this.setup.switches.nitro) {
      for (let i = firstEvent; i < this.events.length; i++) {
        const e = this.events[i];
        const gain = e.type === 'driftBurst' ? 0.18 * e.value : e.type === 'slipstream' ? 0.25 : e.type === 'boostPad' ? 0.1 : 0;
        if (gain) {
          const c = this.car(e.seat);
          c.nitro = Math.min(1, c.nitro + gain);
        }
      }
    }
    if (!decideElimination) this.rank();
    this.finishRules();
    for (const car of this.order) {
      if (!car.out && !car.away && this.owns(car.seat)) correctWallCorners(car, track);
    }
  }

  /** Every page coasts from the last pose it showed, including cars normally placed by the network. */
  private coastOut(c: RaceCar, dt: number) {
    const remaining = OUT_SHOW - c.outFor;
    const elapsed = Math.min(dt, remaining);
    c.steer = c.yawRate = c.draft = c.stunTime = 0;
    c.stun = null;
    const speed = speedOf(c);
    c.boostTime = 0;
    // Wall and landing responses still shape the pose. Only the knockout is a race event.
    stepCar(c, this.idle, elapsed, this.setup.track, COAST_RULES, this.coastEvents);
    this.coastEvents.length = 0;
    // Even a downhill or a clean landing cannot power an eliminated car.
    c.boostTime = 0;
    c.boostPower = 1;
    c.boostSource = null;
    const limit = Math.max(0, speed - (c.h.coast + c.h.coastV * speed) * elapsed);
    const next = speedOf(c);
    const done = remaining <= dt + 1e-9;
    if (done || next > limit) {
      const scale = done ? 0 : limit / next;
      c.vx *= scale;
      c.vz *= scale;
      c.fwd *= scale;
      c.lat *= scale;
    }
    if (done) c.vy = 0;
    c.outFor = done ? OUT_SHOW : c.outFor + elapsed;
  }

  private itemInput(items: RaceItems, c: Car, pressed: boolean, dt: number) {
    c.itemRoll = c.itemRoll <= dt + 1e-9 ? 0 : c.itemRoll - dt;
    if (!pressed || !c.item) return;
    items.use(c, this.aheadOf(c.seat), this.events, this.runsCpu);
  }

  /** The nearest car ahead in the order still racing and present (an away friend's parked car is never a target). */
  aheadOf(seat: number) {
    let best: RaceCar | undefined;
    for (const o of this.cars) {
      if (!o || o.out || o.away || o.finishTime !== null || this.positions[o.seat] >= this.positions[seat]) continue;
      if (!best || this.positions[o.seat] > this.positions[best.seat]) best = o;
    }
    return best;
  }

  private spendNitro(c: Car, input: Controls, dt: number) {
    if (!input.nitro || c.nitro <= 1e-9 || c.stun || c.finishTime !== null) {
      this.burning[c.seat] = false;
      return;
    }
    if (!this.burning[c.seat]) this.moment(c.seat, 'nitro', 1, c.x, c.y, c.z);
    this.burning[c.seat] = true;
    c.nitro = Math.max(0, c.nitro - dt * 0.5);
    if (c.boostSource !== 'nitro' && c.boostTime > 2 * dt) {
      if (c.boostPower >= 1.4) return;
      // Overlay one tick of nitro on the running boost, preserving its clock and power on release.
      this.coveredSource[c.seat] = c.boostSource;
      this.coveredPower[c.seat] = c.boostPower;
      const remaining = c.boostTime;
      giveBoost(c, 'nitro', 2 * dt, 1.4);
      c.boostTime = remaining;
    } else giveBoost(c, 'nitro', 2 * dt, 1.4);
  }

  private launch(e: Entrant, c: Controls | undefined) {
    const car = this.cars[e.seat];
    const h = car.h;
    let tier = 0;
    if (e.owner === 'cpu') {
      const r = this.rng();
      tier = r < 0.25 ? 0 : r < 0.6 ? 1 : r < 0.9 ? 2 : 3;
    } else if (e.owner === 'local' && c?.assist === true) {
      // Touch throttles by itself, so a touch start is a fair one: no stall, a small burst.
      tier = 1;
    } else if (e.owner === 'local' && c && c.throttle > 0) {
      const held = -(this.pressAt.get(e.seat) ?? 0);
      // Held from the first light: a stall, except on a person's first lap (the countdown is theirs to ignore).
      // Pressed while the 1 shows: the later, the bigger the boost. Held from before the 1: no boost, no stall.
      tier = held > 1 ? 0 : held <= 0.4 ? 3 : held <= 0.7 ? 2 : 1;
    }
    // A turbo start (pushes.ts) is the perfect launch, held one more launch's length per layer.
    const turbo = e.owner === 'local' ? Math.max(0, Math.min(2, e.turbo ?? 0)) : 0;
    if (turbo) {
      tier = 3;
      giveBoost(car, 'start', h.boost.startTime[2] * (1 + turbo), h.boost.startPower);
      this.moment(e.seat, 'startBoost', tier, car.x, car.y, car.z);
    } else if (tier > 0) {
      giveBoost(car, 'start', h.boost.startTime[tier - 1], h.boost.startPower);
      this.moment(e.seat, 'startBoost', tier, car.x, car.y, car.z);
    }
  }

  /** Track progress, laps, wrong way, stuck recovery. */
  private progress(c: Car) {
    const L = this.setup.track.length;
    const s = c.where.s;
    let ds = s - c.lastS;
    if (ds < -L / 2) ds += L;
    else if (ds > L / 2) ds -= L;
    c.lastS = s;
    c.progress += ds;
    const laps = this.setup.laps;
    const lap = Math.floor(c.progress / L) + 1;
    if (c.finishTime === null && lap > c.lap && lap >= 1) {
      if (c.lap >= 1) {
        const t = this.time - c.lapStart;
        c.lastLap = t;
        c.bestLap = c.bestLap === null ? t : Math.min(c.bestLap, t);
      }
      c.lap = lap;
      c.lapStart = this.time;
      if (lap > laps) {
        c.finishTime = this.time;
        endDrift(c, false, this.events);
        this.rank();
        this.moment(c.seat, 'finish', this.positions[c.seat], c.x, c.y, c.z);
      } else if (lap > 1) {
        this.moment(c.seat, 'lap', lap, c.x, c.y, c.z);
        if (lap === laps) this.moment(c.seat, 'finalLap', lap, c.x, c.y, c.z);
      }
    }
    // Wrong way: travelling against the track for a second.
    const v = speedOf(c);
    const along = (c.vx * c.where.tx + c.vz * c.where.tz) / Math.max(0.1, v);
    const facing = -Math.sin(c.yaw) * c.where.tx + -Math.cos(c.yaw) * c.where.tz;
    if ((v > 3 && along < -0.3) || (v <= 3 && facing < -0.5)) c.wrongTime += 1 / 120;
    else c.wrongTime = 0;
    // Safe point for a recovery: on the road with the wheels on it (not in flight or on a hop), upright, moving forward.
    if (c.where.surface === 'road' && !c.airborne && c.hop <= 0.05 && !c.stun && along > 0.5) {
      c.safeS = s;
      c.safeOffset = c.where.offset;
      c.safeIndex = c.where.index;
    }
    // Stuck: no progress for 4 s while the race runs.
    if (Math.abs(c.progress - c.stuckFrom) > 4) {
      c.stuckFrom = c.progress;
      c.stuckTime = 0;
    } else if (c.finishTime === null && !c.stun && (c.input?.throttle ?? 0) > 0.5) c.stuckTime += 1 / 120;
    // Stuck means trying to go and not getting anywhere: a parked car (no throttle) is left where it is.
    if (c.stuckTime > 4 || c.wrongTime > 6) this.recover(c);
  }

  /** Puts a car back on the track a little behind where it was safe, facing the right way. */
  recover(c: Car) {
    if (this.car(c.seat)?.out) return;
    const t = this.setup.track;
    const s = c.safeS - 4;
    const p = t.pointAt(s, Math.max(-3, Math.min(3, c.safeOffset)));
    c.x = p.x;
    c.z = p.z;
    c.yaw = Math.atan2(-p.tx, -p.tz);
    c.vx = -Math.sin(c.yaw) * 4;
    c.vz = -Math.cos(c.yaw) * 4;
    c.yawRate = 0;
    c.stun = null;
    c.stunTime = 0;
    c.recover = 1.2;
    c.stuckTime = 0;
    c.wrongTime = 0;
    c.stuckFrom = c.progress;
    endDrift(c, false, this.events);
    // Back on the road at the safe point's level (a crossing's hint and height), on the ground, the flight over.
    t.locate(c.x, c.z, c.safeIndex, c.where, p.y);
    c.y = c.where.y;
    c.vy = 0;
    c.airborne = false;
    c.air = 0;
    c.gliding = false;
    c.glideTime = 0;
    c.hop = 0;
    c.hopV = 0;
    c.surface = c.where.surface;
    let ds = c.where.s - c.lastS;
    if (ds < -t.length / 2) ds += t.length;
    else if (ds > t.length / 2) ds -= t.length;
    c.progress += ds;
    c.lastS = c.where.s;
    giveBoost(c, 'recover', 0.6, 1.1);
    if (this.entrantBySeat[c.seat]?.owner !== 'cpu' && this.setup.switches.assist) noteDriver(c, 'recover', this.time);
    this.moment(c.seat, 'recover', 0, c.x, c.y, c.z);
  }

  /**
   * Slipstream (after Sparkdrift GP's drafting): tucked in a rival's wake, close behind and inside a cone, both fast,
   * the meter fills in 1.5 s and the top speed rises a little; pulling out with a full meter (or holding it 1.6 s)
   * fires a slingshot burst.
   */
  private slipstream(dt: number) {
    const cars = this.cars;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (!c || c.out || !this.owns(c.seat) || c.stun || c.finishTime !== null) continue;
      const sp = Math.hypot(c.vx, c.vz);
      let wake = 0;
      if (sp > c.h.top * 0.55 && c.recover <= 0) {
        const tx = c.vx / sp, tz = c.vz / sp;
        for (let j = 0; j < cars.length; j++) {
          const o = cars[j];
          if (!o || o.out || o.away || o === c || o.recover > 0) continue;
          const dx = o.x - c.x, dz = o.z - c.z;
          const along = dx * tx + dz * tz;
          if (along < 2.4 || along > 16) continue;
          const across = Math.abs(dx * -tz + dz * tx);
          const half = 1.25 + 0.1 * (along - 2.4);
          const os = Math.hypot(o.vx, o.vz);
          if (across > half || os < c.h.top * 0.5 || (o.vx * tx + o.vz * tz) / os < 0.9) continue;
          wake = Math.max(wake, (along < 8 ? 1 : 1 - ((along - 8) / 8) * 0.65) * (1 - (across / half) ** 2));
        }
      }
      if (wake > 0) {
        c.draft = Math.min(1, c.draft + (dt / 1.5) * wake);
        c.draftHold = c.draft >= 1 ? c.draftHold + dt : 0;
        c.draftGrace = 0.35;
        if (c.draft >= 1 && c.draftHold >= 1.6) this.sling(c);
      } else if (c.draft > 0) {
        if (c.draft >= 1) this.sling(c);
        else if ((c.draftGrace -= dt) <= 0) c.draft = Math.max(0, c.draft - dt / 0.9);
      }
    }
  }

  private sling(c: Car) {
    c.draft = 0;
    c.draftHold = 0;
    giveBoost(c, 'slipstream', 1, 1 + (c.h.boost.padPower - 1) * 0.8, c.h.top * 0.05);
    this.moment(c.seat, 'slipstream', 1, c.x, c.y, c.z);
  }

  /** Cars push each other apart: capsules of the class's size, heavier cars shove harder. */
  private contact() {
    const cars = this.cars;
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i];
      if (!a || a.out || a.away || a.recover > 0) continue;
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j];
        if (!b || b.out || b.away || b.recover > 0) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        // On a bridge and under it: two levels of road never touch.
        if (Math.abs(b.y + b.hop - a.y - a.hop) > 3) continue;
        const reach = a.h.halfLength + b.h.halfLength;
        if (dx * dx + dz * dz > reach * reach) continue;
        // Closest points of the two body segments.
        const ea = a.h.halfLength - a.h.halfWidth, eb = b.h.halfLength - b.h.halfWidth;
        const afx = -Math.sin(a.yaw), afz = -Math.cos(a.yaw), bfx = -Math.sin(b.yaw), bfz = -Math.cos(b.yaw);
        let best = Infinity, px = 0, pz = 0, cx = 0, cz = 0;
        for (let ta = -1; ta <= 1; ta += 0.5)
          for (let tb = -1; tb <= 1; tb += 0.5) {
            const ax = a.x + afx * ea * ta, az = a.z + afz * ea * ta;
            const bx = b.x + bfx * eb * tb, bz = b.z + bfz * eb * tb;
            const d2 = (bx - ax) ** 2 + (bz - az) ** 2;
            if (d2 < best) {
              best = d2;
              px = bx - ax;
              pz = bz - az;
              cx = (ax + bx) / 2;
              cz = (az + bz) / 2;
            }
          }
        const r = a.h.halfWidth + b.h.halfWidth;
        if (best >= r * r) continue;
        const d = Math.sqrt(best) || 0.01;
        const nx = px / d, nz = pz / d;
        const pen = r - d;
        const ownA = this.owns(a.seat), ownB = this.owns(b.seat);
        const ma = a.h.mass, mb = b.h.mass;
        const sa = ownB ? ma / (ma + mb) : 1, sb = ownA ? mb / (ma + mb) : 1;
        if (ownA) {
          a.x -= nx * pen * (ownB ? sb : 1);
          a.z -= nz * pen * (ownB ? sb : 1);
        }
        if (ownB) {
          b.x += nx * pen * (ownA ? sa : 1);
          b.z += nz * pen * (ownA ? sa : 1);
        }
        const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rel >= 0) continue;
        // One shove per pair per 0.3 s (the overlap is still resolved every step): a ram is one push, not a wall.
        const pair = i * 16 + j;
        if (this.time - (this.lastShove[pair] ?? -9) < 0.3) continue;
        this.lastShove[pair] = this.time;
        const e = 0.6;
        const imp = Math.max((-(1 + e) * rel) / (1 / ma + 1 / mb), 2.4);
        const shieldA = a.shield > 0, shieldB = b.shield > 0;
        // A nudge, never a dead stop: one contact changes a car's speed by at most a third of the faster car's speed.
        // In the air (at a jump's lip or in flight) nobody can steer back: a touch there is a nudge of 4 m/s at most,
        // never a throw over the barrier.
        const top = a.airborne || b.airborne ? 4 : Math.max(3, 0.33 * Math.max(Math.hypot(a.vx, a.vz), Math.hypot(b.vx, b.vz)));
        const da = Math.min(imp / ma, top);
        const db = Math.min(imp / mb, top);
        if (ownA) {
          a.vx -= nx * da * (shieldA ? 0.3 : 1);
          a.vz -= nz * da * (shieldA ? 0.3 : 1);
          a.bumpTime = a.h.bumpTime;
        }
        if (ownB) {
          b.vx += nx * db * (shieldB ? 0.3 : 1);
          b.vz += nz * db * (shieldB ? 0.3 : 1);
          b.bumpTime = b.h.bumpTime;
        }
        const strength = Math.min(1, -rel / 10);
        if (-rel > 1.2) {
          this.events.push({ type: 'bump', seat: a.seat, value: strength, other: b.seat, x: cx, y: a.y, z: cz });
          this.events.push({ type: 'bump', seat: b.seat, value: strength, other: a.seat, x: cx, y: b.y, z: cz });
          if (this.setup.switches.assist) for (const c of [a, b]) if (this.entrantBySeat[c.seat]?.owner !== 'cpu') noteDriver(c, 'bump', this.time);
        }
      }
    }
  }

  owns(seat: number) {
    const e = this.entrantBySeat[seat];
    if (!e) return false;
    return e.owner === 'local' || (e.owner === 'cpu' && this.runsCpu);
  }

  /** Positions by finish time then distance; gaps in seconds to the car ahead; overtake moments. */
  rank() {
    const order = this.order;
    // Eight nearly-sorted entries. Insertion sort needs no temporary sort buffer.
    for (let i = 1; i < order.length; i++) {
      const car = order[i];
      let j = i;
      while (j && comparePlace(car, order[j - 1]) < 0) {
        order[j] = order[j - 1];
        j--;
      }
      order[j] = car;
    }
    for (let i = 0; i < order.length; i++) {
      const c = order[i];
      this.classifyCar(c);
      const pos = i + 1;
      const was = this.positions[c.seat];
      this.positions[c.seat] = pos;
      if (i === 0) this.gaps[c.seat] = 0;
      else {
        const ahead = order[i - 1];
        this.gaps[c.seat] =
          c.finishTime !== null && ahead.finishTime !== null ? c.finishTime - ahead.finishTime : Math.max(0, ahead.progress - c.progress) / Math.max(8, speedOf(c));
      }
      if (this.phase === 'racing' && was > 0 && was !== pos && !c.out && c.finishTime === null) {
        const cool = this.overtakeCool[c.seat] ?? -9;
        if (this.time - cool > 0.8) {
          this.overtakeCool[c.seat] = this.time;
          const other = order[pos < was ? i + 1 : i - 1];
          this.events.push({ type: pos < was ? 'overtake' : 'overtaken', seat: c.seat, value: pos, other: other?.seat, x: c.x, y: c.y, z: c.z });
        }
      }
    }
  }

  private elimination() {
    const first = this.order[0];
    let running = 0, last: RaceCar | undefined;
    for (const car of this.order) {
      if (!car.out && car.finishTime === null) { running++; last = car; }
    }
    let danger: RaceCar | undefined, seconds = 0;
    if (last && running > 2 && first.finishTime === null) {
      const completed = first.lap - 1;
      if (completed > this.eliminationLap) {
        this.eliminationLap = completed;
        last.out = true;
        last.outLap = completed;
        this.moment(last.seat, 'eliminated', running - 1, last.x, last.y, last.z);
        // The last running car already occupies its correct place ahead of earlier eliminations.
      } else if (first.lap === this.eliminationLap + 1 && first.lap < this.setup.laps) {
        const remaining = Math.max(0, first.lap * this.lapLength - first.progress);
        const forward = first.vx * first.where.tx + first.vz * first.where.tz;
        seconds = remaining / Math.max(1, forward);
        if (remaining <= this.lapLength / 4 || (forward > 0 && seconds < 8)) danger = last;
      }
    }
    for (const car of this.order) {
      if (car === danger && !car.danger) this.moment(car.seat, 'lastWarning', seconds, car.x, car.y, car.z);
      car.danger = car === danger;
    }
  }

  private finishRules() {
    let people = 0, finishedPeople = 0, outPeople = 0, racingHere = 0, allDone = true;
    for (let i = 0; i < this.entrants.length; i++) {
      const e = this.entrants[i];
      const c = this.cars[e.seat];
      const finished = c.out || c.finishTime !== null;
      if (!finished) allDone = false;
      if (e.owner !== 'cpu') {
        people++;
        if (finished) finishedPeople++;
        else if (!c.away) racingHere++;
        if (c.out) outPeople++;
      }
    }
    if (this.runsCpu) {
      if (people > finishedPeople && racingHere === 0) this.deadlines.away ??= this.time + STRAGGLER_LIMIT;
      else this.deadlines.away = null;
    }
    const deadline = Math.min(this.deadlines.finish ?? Infinity, this.deadlines.away ?? Infinity);
    const waited = this.peopleAtStart > 1 && this.time >= deadline;
    // Every person knocked out (alone, that is the player): nobody is left to race for, so the results come after
    // the usual hold, with projected times for the CPU drivers still running, rather than minutes of watching.
    const nobodyLeft = people > 0 && outPeople === people;
    // Once the wait is over the race closes whoever is left (the finisher who started the clock may have gone, and
    // with no CPU drivers nobody else has crossed the line); otherwise it closes when everyone here is done.
    const done = (people > 0 || this.peopleAtStart > 0) && (nobodyLeft || waited || (finishedPeople === people && this.order[0]?.finishTime != null));
    if (this.phase === 'racing' && (done || allDone)) {
      this.phase = 'finished';
      this.allPeopleDone = waited ? deadline : this.time;
    }
    // A page that does not run the CPU drivers waits a little longer for the authority's results.
    const hold = FINISH_HOLD + (this.runsCpu ? 0 : 1.5);
    if (this.phase === 'finished' && this.results.length === 0 && (allDone || this.time - this.allPeopleDone >= hold)) this.close();
  }

  /** Each accepted snapshot replaces every official row, including a previous epoch's final. */
  adoptRound(rows: ResultRow[], final: boolean) {
    if (this.results === this.officialRows && !final) this.phase = 'racing';
    this.officialRows = rows;
    this.results = final ? rows : [];
    if (final) this.phase = 'finished';
  }

  /** Begin from the inherited classification, before any new poses or cup scoring. */
  takeAuthority() {
    this.runsCpu = true;
    if (this.closed && this.results === this.officialRows) return;
    for (const car of this.order) {
      const row = this.officialRows.find(r => r.seat === car.seat);
      car.finishTime = car.out ? null : row?.time ?? null;
      if (car.finishTime === null) car.lap = Math.min(car.lap, this.setup.laps);
    }
    this.results = [];
    if (this.phase === 'finished') this.phase = 'racing';
    if (this.phase === 'racing') this.finishRules();
  }

  /** A person left: a CPU driver takes over their car where it is. */
  handOver(seat: number) {
    const e = this.entrantBySeat[seat];
    if (!e || e.owner === 'cpu') return;
    this.classifyCar(this.cars[seat]);
    if (!this.setup.switches.rivals) {
      this.entrants.splice(this.entrants.indexOf(e), 1);
      this.order.splice(this.order.indexOf(this.cars[seat]), 1);
      delete this.entrantBySeat[seat];
      delete this.cars[seat];
      delete this.positions[seat];
      delete this.gaps[seat];
      this.cpu.delete(seat);
      this.rank();
      return;
    }
    e.owner = 'cpu';
    if (!this.cpu.has(seat)) this.cpu.set(seat, createCpu(seat, this.setup.cpuSkill, this.rng, this.setup.seed));
  }

  private resultRow(c: RaceCar): ResultRow {
    const e = this.entrantBySeat[c.seat];
    const remaining = Math.max(0, this.lapLength * this.setup.laps - c.progress);
    const estimate = this.time + remaining / Math.max(10, c.h.top * 0.8);
    return {
      seat: e.seat, name: e.name, variant: e.variant, carClass: this.setup.carClass,
      kind: e.owner === 'local' ? 'player' : e.owner === 'remote' ? 'remote' : 'cpu',
      time: c.out ? null : c.finishTime ?? Math.round(estimate * 1000) / 1000,
      estimated: !c.out && c.finishTime === null, bestLap: c.bestLap, outLap: c.outLap,
      position: 0, points: 0,
    };
  }

  private classifyCar(c: RaceCar) {
    if (!this.runsCpu || this.closed || (!c.out && c.finishTime === null)) return;
    const index = this.officialRows.findIndex(row => row.seat === c.seat);
    if (index >= 0 && (!c.out || this.officialRows[index].outLap != null)) return;
    this.officialRows[index < 0 ? this.officialRows.length : index] = this.resultRow(c);
    const humanTimes = this.officialRows.filter(r => r.kind !== 'cpu' && r.time !== null).map(r => r.time!);
    this.deadlines.finish = humanTimes.length ? Math.min(...humanTimes) + STRAGGLER_LIMIT : null;
  }

  close() {
    if (this.closed) return;
    this.rank();
    // A follower may display a provisional table during an outage. It never banks those places.
    const rows = this.runsCpu ? this.officialRows.slice() : [];
    for (const c of this.order) if (!rows.some(r => r.seat === c.seat)) rows.push(this.resultRow(c));
    // The live order already ranks unfinished cars by distance. Keep their relative order.
    rows.sort((a, b) => {
      if (a.outLap || b.outLap) return Number(!!a.outLap) - Number(!!b.outLap) || (b.outLap ?? 0) - (a.outLap ?? 0) || a.seat - b.seat;
      return Number(a.estimated) - Number(b.estimated) || (a.estimated ? 0 : a.time! - b.time! || a.seat - b.seat);
    });
    this.results = rows.map((row, i) => ({ ...row, position: i + 1, points: this.setup.switches.cup ? (POINTS[i] ?? 0) : 0 }));
    if (this.runsCpu) this.officialRows = this.results;
    this.phase = 'finished';
  }

  get closed() {
    return this.results.length > 0;
  }

  moment(seat: number, type: RaceMoment['type'], value: number, x: number, y: number, z: number) {
    this.events.push({ type, seat, value, x, y, z });
  }

  /** Borrows a batch until the next drain. Copy the entries into your own array to keep them. */
  drain(): RaceMoment[] {
    this.drained.length = this.events.length;
    for (let i = 0; i < this.events.length; i++) this.drained[i] = this.events[i];
    this.events.length = 0;
    return this.drained;
  }
}
