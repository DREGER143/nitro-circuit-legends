// Builds the `RaceView` of one rendered frame from the race: racers interpolated between the last two steps.
import type { RacerView, RaceView, LobbyView, CupView, ScreenView, RaceMoment, BoxView, ProjectileView } from '../seams/race';
import { MAX_DRIFT_TIER } from '../seams/ids';
import type { Car } from './car';
import type { Race } from './race';

/** Pose of every car at the previous step, for interpolation. */
export class PoseHistory {
  private prev: Float64Array[] = [];
  save(cars: readonly Car[]) {
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (!c) continue;
      const p = (this.prev[i] ??= new Float64Array(5));
      p[0] = c.x;
      p[1] = c.y + c.hop;
      p[2] = c.z;
      p[3] = c.yaw;
      p[4] = 1;
    }
  }
  /** Forget a car's history (a recovery or a remote snap). */
  reset(seat: number) {
    if (this.prev[seat]) this.prev[seat][4] = 0;
  }
  get(seat: number) {
    const p = this.prev[seat];
    return p && p[4] ? p : null;
  }
}

const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

const racerViews = new WeakMap<Car, RacerView>();

export function racerView(race: Race, c: Car, alpha: number, hist: PoseHistory | null, out?: RacerView): RacerView {
  const e = race.entrantBySeat[c.seat];
  const p = hist?.get(c.seat) ?? null;
  const y = c.y + c.hop;
  const ix = p ? p[0] + (c.x - p[0]) * alpha : c.x;
  const iy = p ? p[1] + (y - p[1]) * alpha : y;
  const iz = p ? p[2] + (c.z - p[2]) * alpha : c.z;
  const iyaw = p ? lerpAngle(p[3], c.yaw, alpha) : c.yaw;
  const speed = c.fwd;
  const travel = Math.hypot(c.vx, c.vz) > 1 ? Math.atan2(-c.vx, -c.vz) : c.yaw;
  let slip = c.yaw - travel;
  slip = Math.atan2(Math.sin(slip), Math.cos(slip));
  const d = c.h.drift;
  const nextTier = c.driftTier < MAX_DRIFT_TIER ? d.tiers[c.driftTier] : 0;
  const prevTier = c.driftTier > 0 ? d.tiers[c.driftTier - 1] : 0;
  const charge = c.driftDir === 0 ? 0 : c.driftTier >= MAX_DRIFT_TIER ? 1 : (c.driftTime - prevTier) / Math.max(0.01, nextTier - prevTier);
  // Nearest rival within 14 m, for the driver's look.
  let near = -1, nd = 14 * 14;
  for (let i = 0; i < race.cars.length; i++) {
    const o = race.cars[i];
    if (!o || o.out || o === c) continue;
    const dd = (o.x - c.x) ** 2 + (o.z - c.z) ** 2;
    if (dd < nd) {
      nd = dd;
      near = o.seat;
    }
  }
  let v = out ?? racerViews.get(c);
  if (!v) {
    // Declare the full shape together so V8 can store repeatedly updated numbers in fields.
    v = {
      seat: c.seat, id: e.id, name: e.name, kind: 'cpu', view: -1, carClass: c.carClass, variant: c.variant,
      avatar: e.avatar, x: ix, y: iy, z: iz, yaw: iyaw, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0,
      speed: 0, speedNorm: 0, slip: 0, accel: 0, lateral: 0, steer: 0, throttle: 0,
      surface: c.surface, grounded: true, air: 0, drift: { dir: 0, tier: 0, charge: 0, time: 0 },
      boost: { source: null, time: 0, power: 0 }, nitro: 0, draft: 0, item: null, itemRoll: 0,
      shield: 0, stun: null, stunTime: 0, recovering: 0, near: -1, lap: 1, progress: 0, position: 1,
      gap: 0, lapTime: 0, lastLap: null, bestLap: null, finishTime: null, wrongWay: false, present: true, out: false, danger: false,
    };
    racerViews.set(c, v);
  }
  v.seat = c.seat;
  v.id = e.id;
  v.name = e.name;
  v.kind = e.owner === 'local' ? 'player' : e.owner === 'remote' ? 'remote' : 'cpu';
  v.view = e.owner === 'local' ? e.view : -1;
  v.carClass = c.carClass;
  v.variant = c.variant;
  v.finish = e.finish;
  v.avatar = e.avatar;
  v.x = ix;
  v.y = iy;
  v.z = iz;
  // The drift shows on the body (collisions use the physical yaw).
  v.yaw = iyaw - c.slipVis;
  v.pitch = c.pitch;
  v.roll = c.roll;
  v.vx = c.vx;
  v.vy = c.vy;
  v.vz = c.vz;
  v.speed = speed;
  v.speedNorm = Math.max(0, speed) / c.h.top;
  v.slip = slip;
  v.accel = c.accel;
  v.lateral = c.lateral;
  v.steer = c.steer;
  v.held ??= { steer: 0, throttle: 0 };
  v.held.steer = c.heldSteer;
  v.held.throttle = c.heldThrottle;
  v.held.brake = c.heldBrake;
  v.throttle = c.throttle;
  v.surface = c.surface;
  // On the ground: not in a drift hop and not flying off a crest or a lip.
  v.grounded = c.hop <= 0.05 && !c.airborne;
  v.air = c.air;
  v.drift ??= { dir: 0, tier: 0, charge: 0, time: 0 };
  v.drift.dir = c.driftDir;
  v.drift.tier = c.driftTier;
  v.drift.charge = Math.max(0, Math.min(1, charge));
  v.drift.time = c.driftTime;
  v.boost ??= { source: null, time: 0, power: 0 };
  v.boost.source = c.boostSource;
  v.boost.time = c.boostTime;
  v.boost.power = c.boostTime > 0 ? Math.min(1, (c.boostPower - 1) / 0.34) : 0;
  v.nitro = c.nitro;
  v.draft = c.draft;
  v.item = c.item;
  v.itemRoll = c.itemRoll;
  v.shield = c.shield;
  v.stun = c.stun;
  v.stunTime = c.stunTime;
  v.recovering = c.recover;
  v.near = near;
  v.lap = Math.max(1, Math.min(race.setup.laps + 1, c.lap));
  v.progress = c.progress;
  v.position = race.positions[c.seat] || 1;
  v.gap = race.gaps[c.seat] || 0;
  v.lapTime = c.lap >= 1 && c.finishTime === null ? race.time - c.lapStart : 0;
  v.lastLap = c.lastLap;
  v.bestLap = c.bestLap;
  v.finishTime = c.finishTime;
  v.wrongWay = c.wrongTime > 1;
  v.present = !race.car(c.seat).away;
  v.out = race.car(c.seat).out;
  v.danger = race.car(c.seat).danger;
  return v;
}

export interface ViewExtras {
  views: ScreenView[];
  events: RaceMoment[];
  lobby: LobbyView;
  cup: CupView | null;
  paused: boolean;
  best: number | null;
  /** The results' Challenge can be sent now (leaderboard on, the challenge's board, a host that sends them). */
  canChallenge?: boolean;
  projectiles?: ProjectileView[];
  boxes?: BoxView[];
}

interface FrameCache {
  view: RaceView;
  events: RaceMoment[];
  projectiles: ProjectileView[];
  boxes: BoxView[];
}

const frames = new WeakMap<Race, FrameCache>();

function copyRows<T extends object>(source: readonly T[], output: T[], pool: T[]) {
  for (let i = 0; i < source.length; i++) output[i] = Object.assign(pool[i] ??= { ...source[i] }, source[i]);
  output.length = source.length;
}

/** Borrowed until the next rendered frame of this race. Copy any state needed for replay or comparison. */
export function raceView(race: Race, alpha: number, hist: PoseHistory | null, x: ViewExtras): RaceView {
  const s = race.setup;
  let cache = frames.get(race);
  if (!cache) {
    const view: RaceView = {
      phase: race.phase, time: race.time, countdown: 0, laps: s.laps, lapLength: s.track.length,
      paused: false, settings: { carClass: s.carClass, speed: s.speed, cpuSkill: s.cpuSkill,
        grid: race.entrants.length, races: 1, switches: s.switches },
      racers: [], ghosts: [], views: x.views, events: [], projectiles: [], boxes: [], lobby: { ...x.lobby },
      results: race.results, cup: null, best: null, alpha, jumps: s.track.lips.map(l => l.s),
    };
    cache = { view, events: [], projectiles: [], boxes: [] };
    frames.set(race, cache);
  }
  const v = cache.view;
  v.phase = race.phase === 'finished' && !race.closed ? 'racing' : race.phase;
  v.time = race.time;
  v.countdown = race.phase === 'countdown' ? Math.max(1, Math.ceil(-race.time)) : 0;
  v.alpha = alpha;
  v.paused = x.paused;
  v.settings.grid = race.entrants.length;
  v.settings.races = s.switches.cup ? x.cup?.races ?? 1 : 1;
  let count = 0;
  for (let i = 0; i < race.cars.length; i++) {
    const car = race.cars[i];
    if (car) v.racers[count++] = racerView(race, car, alpha, hist);
  }
  v.racers.length = count;
  v.views = x.views;
  for (let i = 0; i < x.events.length; i++) {
    const e = x.events[i];
    const row = cache.events[i] ??= { ...e };
    Object.assign(row, e);
    row.item = e.item;
    row.other = e.other;
    v.events[i] = row;
  }
  v.events.length = x.events.length;
  if (race.items) {
    if (x.projectiles) copyRows(x.projectiles, v.projectiles, cache.projectiles);
    else race.items.projectiles(v.projectiles, cache.projectiles);
    if (x.boxes) copyRows(x.boxes, v.boxes, cache.boxes);
    else race.items.boxes(race.time, v.boxes, cache.boxes);
  }
  Object.assign(v.lobby, x.lobby);
  v.lobby.partyAvailable = s.switches.party && x.lobby.partyAvailable;
  v.lobby.localAvailable = s.switches.localParty && x.lobby.localAvailable;
  v.results = race.results;
  v.cup = s.switches.cup ? x.cup : null;
  v.best = s.switches.leaderboard ? x.best : null;
  v.canChallenge = s.switches.leaderboard && !!x.canChallenge;
  return v;
}
