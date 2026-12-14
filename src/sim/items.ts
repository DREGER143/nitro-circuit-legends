// Position-weighted roulette and track-space items, inspired by Sparkdrift GP's item-defs.js and items.js.
import { MAX_GRID, type Item } from '../seams/ids';
import type { BoxView, ProjectileView, RaceMoment } from '../seams/race';
import { endDrift, giveBoost, type Car } from './car';
import type { TrafficCar } from './race';
import { emptyWhere, yawOf, type RaceTrack } from './track';

export const BOX_RESPAWN = 4;
export const PICKUP_DELAY = 1.1;
export const SHOCKWAVE_RADIUS = 11;
const SHOCKWAVE_TIME = 0.45;

const ODDS: Record<string, [Item, number][]> = {
  front: [['shield', 55], ['mine', 45]],
  middle: [['burst', 30], ['shield', 20], ['rocket', 20], ['mine', 15], ['shockwave', 15]],
  back: [['burst', 50], ['rocket', 30], ['shockwave', 20]],
};

export function drawItem(position: number, grid: number, random: () => number): Item {
  const place = (position - 1) / Math.max(1, grid - 1);
  const weights = place <= 0.25 ? ODDS.front : place >= 0.7 ? ODDS.back : ODDS.middle;
  let roll = random() * 100;
  for (const [item, weight] of weights) {
    roll -= weight;
    if (roll < 0) return item;
  }
  throw new RangeError('Random draw must be below 1');
}

interface Shot {
  view: ProjectileView;
  s: number;
  offset: number;
  index: number;
  speed: number;
  target?: TrafficCar;
  touched: number; // One bit per grid seat.
}

function emptyShot(): Shot {
  return {
    s: 0, offset: 0, index: 0, speed: 0, target: undefined, touched: 0,
    view: { id: 0, kind: 'mine', owner: 0, x: 0, y: 0, z: 0, yaw: 0, age: 0, radius: 0 },
  };
}

export interface ItemSnapshot {
  id: number;
  boxes: number[];
  immunity: number[];
  shots: (Omit<Shot, 'target' | 'touched'> & { target?: number; touched: number[] })[];
}

function moment(out: RaceMoment[], car: Car, type: RaceMoment['type'], item: Item, other?: number, value = type === 'itemHit' ? 1 : 0) {
  out.push({ type, seat: car.seat, item, other, value, x: car.x, y: car.y, z: car.z });
}

export class RaceItems {
  private readonly spots;
  private readonly shots: Shot[] = [];
  // A full grid can fire together. A longer-lived mine can outlast its owner's next pickup.
  private readonly free = Array.from({ length: MAX_GRID }, emptyShot);
  private readonly immuneUntil: number[] = [];
  private readonly where = emptyWhere();
  private id = 0;

  constructor(private track: RaceTrack, private random: () => number) {
    this.spots = track.boxes.map(b => ({ ...track.pointAt(b.s, b.offset), ready: -Infinity }));
  }

  private acquire() {
    const shot = this.free.pop() ?? emptyShot();
    this.shots.push(shot);
    return shot;
  }

  snapshot(out: ItemSnapshot = { id: 0, boxes: [], immunity: [], shots: [] }): ItemSnapshot {
    out.id = this.id;
    out.boxes.length = this.spots.length;
    for (let i = 0; i < this.spots.length; i++) out.boxes[i] = Number.isFinite(this.spots[i].ready) ? this.spots[i].ready : -5;
    for (let i = 0; i < this.immuneUntil.length; i++) out.immunity[i] = this.immuneUntil[i] ?? -5;
    out.immunity.length = this.immuneUntil.length;
    for (let i = 0; i < this.shots.length; i++) {
      const shot = this.shots[i];
      const copy = out.shots[i] ??= { s: 0, offset: 0, index: 0, speed: 0, view: { ...shot.view }, touched: [] };
      Object.assign(copy.view, shot.view);
      copy.s = shot.s;
      copy.offset = shot.offset;
      copy.index = shot.index;
      copy.speed = shot.speed;
      copy.target = shot.target?.seat;
      copy.touched.length = 0;
      for (let seat = 0; seat < MAX_GRID; seat++) {
        if (shot.touched & (1 << seat)) copy.touched.push(seat);
      }
    }
    out.shots.length = this.shots.length;
    return out;
  }

  restore(snapshot: ItemSnapshot, cars: readonly TrafficCar[]) {
    this.id = snapshot.id;
    for (let i = 0; i < Math.min(this.spots.length, snapshot.boxes.length); i++) this.spots[i].ready = snapshot.boxes[i];
    this.immuneUntil.length = snapshot.immunity.length;
    for (let i = 0; i < snapshot.immunity.length; i++) this.immuneUntil[i] = snapshot.immunity[i];
    while (this.shots.length > snapshot.shots.length) this.free.push(this.shots.pop()!);
    for (let i = 0; i < snapshot.shots.length; i++) {
      const s = snapshot.shots[i], shot = this.shots[i] ?? this.acquire();
      Object.assign(shot.view, s.view);
      shot.s = s.s;
      shot.offset = s.offset;
      shot.index = s.index;
      shot.speed = s.speed;
      shot.target = s.target === undefined ? undefined : cars[s.target];
      shot.touched = 0;
      for (const seat of s.touched) shot.touched |= 1 << seat;
    }
  }

  /** Reconcile a local or snapshot deadline with the winners this page has heard, oldest spawn first. */
  resolveBox(index: number, winners: readonly { time: number }[]) {
    const box = this.spots[index], latest = winners[winners.length - 1];
    if (!box || !latest) return;
    const claim = box.ready - BOX_RESPAWN;
    if (claim >= latest.time + BOX_RESPAWN) return; // The snapshot already shows a newer spawn.
    const spawn = winners.find(pick => claim < pick.time + BOX_RESPAWN);
    // An earlier claim for the latest spawn wins. A deadline from any older spawn is superseded.
    if (spawn === latest && claim < latest.time && latest.time - claim < BOX_RESPAWN) return;
    box.ready = latest.time + BOX_RESPAWN;
  }

  boxes(time: number, out: BoxView[] = [], pool = out): BoxView[] {
    for (let i = 0; i < this.spots.length; i++) {
      const b = out[i] = pool[i] ??= { index: i, active: false };
      b.active = time >= this.spots[i].ready;
    }
    out.length = this.spots.length;
    return out;
  }

  projectiles(out: ProjectileView[] = [], pool = out): ProjectileView[] {
    for (let i = 0; i < this.shots.length; i++) {
      const p = this.shots[i].view;
      out[i] = Object.assign(pool[i] ??= { ...p }, p);
    }
    out.length = this.shots.length;
    return out;
  }

  rocketNear(c: Car) {
    for (const { view: p } of this.shots) {
      if (p.kind === 'rocket' && p.owner !== c.seat && Math.hypot(p.x - c.x, p.z - c.z) <= 30) return true;
    }
    return false;
  }

  /** A visible mine in the driver's path. The CPU leaves room on the nearer clear side. */
  avoidMine(c: Car, lane: number, width: number, look: number) {
    for (const { view, s, offset } of this.shots) {
      if (view.kind !== 'mine') continue;
      const ahead = (s - c.where.s + this.track.length) % this.track.length;
      const clearance = 1.4 + c.h.halfWidth + 0.5;
      if (ahead < 0 || ahead > look || Math.abs(offset - lane) >= clearance) continue;
      const left = offset - clearance, right = offset + clearance;
      return (lane < offset && left >= -width) || right > width ? left : right;
    }
    return lane;
  }

  collect(c: TrafficCar, fromX: number, fromZ: number, position: number, grid: number, time: number, out: RaceMoment[]) {
    if (c.out || c.item || c.itemRoll > 0 || c.finishTime !== null || c.recover > 0) return;
    const dx = c.x - fromX, dz = c.z - fromZ, length2 = dx * dx + dz * dz;
    for (let index = 0; index < this.spots.length; index++) {
      const box = this.spots[index];
      if (time < box.ready) continue;
      const u = length2 ? Math.max(0, Math.min(1, ((box.x - fromX) * dx + (box.z - fromZ) * dz) / length2)) : 0;
      if ((fromX + u * dx - box.x) ** 2 + (fromZ + u * dz - box.z) ** 2 + (c.y + c.hop - box.y) ** 2 > 1.4 ** 2) continue;
      c.item = drawItem(position, grid, this.random);
      c.itemRoll = PICKUP_DELAY;
      box.ready = time + BOX_RESPAWN;
      moment(out, c, 'itemPickup', c.item, undefined, index);
      break;
    }
  }

  use(c: TrafficCar, ahead: Car | undefined, out: RaceMoment[], authority = true) {
    const item = c.item;
    if (c.out || !item || c.itemRoll > 0 || c.stun || c.recover > 0 || c.finishTime !== null) return;
    c.item = null;
    moment(out, c, 'itemUse', item);
    if (item === 'burst') giveBoost(c, 'item', 1.2, c.h.boost.padPower + 0.02, c.h.top * 0.06);
    else if (item === 'shield') c.shield = 5;
    else if (authority) this.spawn(item, c, c, ahead);
  }

  spawn(item: Item, c: TrafficCar, origin: Pick<Car, 'x' | 'y' | 'z'>, ahead?: Car) {
    if (c.out) return;
    if (item === 'mine' || item === 'rocket' || item === 'shockwave') {
      const where = origin === c ? c.where : this.track.locate(origin.x, origin.z, c.where.index, this.where);
      const s = where.s - (item === 'mine' ? 3 : 0), offset = where.offset;
      const p = this.track.pointAt(s, offset);
      // A ring stays at its point of use. A rocket rides just above the road.
      const pos = item === 'shockwave' ? origin : p;
      const shot = this.acquire(), view = shot.view;
      view.id = ++this.id;
      view.kind = item;
      view.owner = c.seat;
      view.x = pos.x;
      view.y = pos.y + (item === 'rocket' ? 0.55 : 0);
      view.z = pos.z;
      view.yaw = yawOf(p.tx, p.tz);
      view.age = view.radius = 0;
      shot.s = s;
      shot.offset = offset;
      shot.index = where.index;
      shot.speed = 1.5 * c.h.top;
      shot.target = ahead;
      shot.touched = 0;
    }
  }

  private hit(c: Car, p: ProjectileView, time: number, out: RaceMoment[]) {
    if (c.stun || c.recover > 0 || time < (this.immuneUntil[c.seat] ?? -Infinity)) return;
    if (c.shield > 0) {
      c.shield = 0;
      moment(out, c, 'shieldBlock', p.kind, p.owner);
      return;
    }
    this.stun(c, p.kind, time, out);
    moment(out, c, 'itemHit', p.kind, p.owner);
  }

  stun(c: TrafficCar, kind: Item, time: number, out: RaceMoment[]) {
    if (c.out) return;
    const tumble = kind === 'shockwave';
    endDrift(c, false, out);
    c.boostTime = 0;
    c.boostPower = 1;
    c.boostSource = null;
    c.draft = c.draftHold = c.draftGrace = 0;
    c.stuckTime = 0;
    c.stuckFrom = c.progress;
    c.stun = tumble ? 'tumble' : 'spin';
    // On the fast hovercraft a single rotation gets the nose pointing down-road again.
    const hoverSpin = !tumble && c.carClass === 'scifi';
    c.stunTime = tumble ? 1.15 : hoverSpin ? 0.72 : 0.95;
    this.immuneUntil[c.seat] = time + c.stunTime + 1.5;
    const keep = hoverSpin ? 0.65 : tumble ? 0.5 : 0.35;
    c.vx *= keep;
    c.vz *= keep;
    c.fwd *= keep;
    c.lat *= keep;
  }

  /** `cpus`: which seats are CPU drivers. `protectedPeople`: people no CPU driver's item touches (other people's
   * still do). `sparedCpus`: CPU drivers no other CPU driver's item touches. */
  step(dt: number, time: number, cars: readonly TrafficCar[], out: RaceMoment[], minesArmed = true, protectedPeople = 0,
    sparedCpus = 0, cpus = 0) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i], p = shot.view;
      p.age += dt;
      if (p.kind === 'mine' && !minesArmed) continue;
      const ring = p.kind === 'shockwave';
      let spent = false;
      if (ring) p.radius = SHOCKWAVE_RADIUS * Math.min(1, p.age / SHOCKWAVE_TIME);
      else if (p.kind === 'rocket') {
        if (shot.target?.out || shot.target?.away) shot.target = undefined;
        shot.s += shot.speed * dt;
        if (shot.target) shot.offset += (shot.target.where.offset - shot.offset) * (1 - Math.exp(-7 * dt));
        const pos = this.track.pointAt(shot.s, shot.offset);
        p.x = pos.x;
        p.y = pos.y + 0.55;
        p.z = pos.z;
        p.yaw = yawOf(pos.tx, pos.tz);
        const w = this.track.locate(p.x, p.z, shot.index, this.where);
        shot.index = w.index;
        spent = w.offset <= -w.wallLeft || w.offset >= w.wallRight;
      }
      const radius = ring ? p.radius : p.kind === 'rocket' ? 1.6 : 1.4;
      for (const car of cars) {
        if (spent) break;
        // A friend whose page is hidden (`away`) is out of everyone's way: never hit, never in a shockwave, never in a
        // rocket's path.
        if (!car || car.out || car.away || car.finishTime !== null || car.recover > 0 || (shot.touched & (1 << car.seat))) continue;
        if ((protectedPeople & (1 << car.seat)) && (cpus & (1 << p.owner))) continue;
        if ((sparedCpus & (1 << car.seat)) && (cpus & (1 << p.owner))) continue;
        if (car.seat === p.owner && (p.kind !== 'mine' || p.age + 1e-9 < 1)) continue;
        if (p.kind === 'rocket' && shot.target && car !== shot.target) continue;
        if (Math.abs(car.y + car.hop - p.y) > 3) continue;
        if ((car.x - p.x) ** 2 + (car.z - p.z) ** 2 + (car.y + car.hop - p.y) ** 2 > radius ** 2) continue;
        this.hit(car, p, time, out);
        shot.touched |= 1 << car.seat;
        spent = !ring;
      }
      const life = ring ? SHOCKWAVE_TIME : p.kind === 'rocket' ? 5 : 20;
      if (spent || p.age + 1e-9 >= life) {
        this.free.push(shot);
        // Preserve hit order when multiple shots reach the same driver on one tick.
        this.shots.copyWithin(i, i + 1);
        this.shots.pop();
      }
    }
  }
}
