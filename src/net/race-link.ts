// Replication of a race between party members. Each page simulates its own car and sends it; the authority (the
// party leader, or the lowest seat still here) also simulates the CPU drivers and sends them, with the results
// once the race closes. Remote cars are sampled against the shared clock and only
// collide on this page; positions are ranked here from everyone's distance.
import { CAR_VARIANTS, OUT_SHOW } from '../seams/cars';
import { ITEMS, MAX_DRIFT_TIER, MAX_GRID, RACE_EVENTS, type Item } from '../seams/ids';
import type { BoostSource, RaceMoment, ResultRow } from '../seams/race';
import type { Car } from '../sim/car';
import type { CupShare } from '../sim/cup';
import { BOX_RESPAWN, PICKUP_DELAY, type ItemSnapshot } from '../sim/items';
import { COUNTDOWN, type Race, type RaceCar } from '../sim/race';
import { driverName } from './member-name';
import { SnapshotBuffer } from './interpolation';
import { CAR_FIELDS, type RaceFrame, type ReceivedRaceFrame } from './protocol';

const BOOSTS: (BoostSource | null)[] = [null, 'start', 'drift', 'pad', 'item', 'nitro', 'slipstream', 'recover'];
const SEQUENCE = 8;
const RACE_TIME = 9;
const AUTHORITY_EPOCH = 10;
const windowSize = 24;
/** Seconds a moment is kept for a receiver that has not confirmed it. */
const STALE = 6;
/** Metres between where a page has seen a friend's car and where that car says it took a box or used an item
 * (half a second of lag at the fastest boosted speed, and room to spare). */
const REACH = 70;
const isImpact = (type: RaceMoment['type']) => type === 'itemHit' || type === 'shieldBlock';
const authorityMoment = (type: RaceMoment['type']) => isImpact(type) || type === 'eliminated' || type === 'lastWarning';
const STUNS = [null, 'spin', 'tumble'] as const;
/** Indexes of angles in a packed car (interpolated the short way round). */
export const CAR_ANGLES = [3];
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
/** Moments a receiver cannot derive itself (overtakes and bumps are ranked and resolved on every page). */
const SENT = new Set<RaceMoment['type']>(['startBoost', 'driftStart', 'driftTier', 'driftBurst', 'boostPad', 'nitro', 'itemPickup', 'itemUse', 'itemHit', 'shieldBlock', 'hazardHit', 'wall', 'jump', 'landing', 'slipstream', 'recover', 'lap', 'finalLap', 'finish', 'eliminated', 'lastWarning']);

export function packCar(c: Car, out: number[] = []): number[] {
  out[0] = r2(c.x);
  out[1] = r2(c.y);
  out[2] = r2(c.z);
  out[3] = r3(c.yaw);
  out[4] = r2(c.vx);
  out[5] = r2(c.vz);
  out[6] = r2(c.fwd);
  out[7] = r2(c.steer);
  out[8] = r2(c.throttle);
  out[9] = c.driftDir;
  out[10] = c.driftTier;
  out[11] = r2(c.driftTime);
  out[12] = BOOSTS.indexOf(c.boostSource);
  out[13] = r2(c.boostTime);
  out[14] = r3(c.boostPower);
  out[15] = STUNS.indexOf(c.stun);
  out[16] = r2(c.stunTime);
  out[17] = r2(c.shield);
  out[18] = r2(c.recover);
  out[19] = c.item ? ITEMS.indexOf(c.item) : -1;
  out[20] = r2(c.itemRoll);
  out[21] = c.lap;
  out[22] = r2(c.progress);
  out[23] = c.finishTime === null ? -1 : r3(c.finishTime);
  out[24] = c.lastLap === null ? -1 : r3(c.lastLap);
  out[25] = c.bestLap === null ? -1 : r3(c.bestLap);
  out[26] = r2(c.hop);
  out[27] = r2(c.nitro);
  // The flight and the lap clock: a page that takes over a CPU driver mid-air or mid-lap carries on from them.
  out[28] = r2(c.vy);
  out[29] = c.airborne ? 1 : 0;
  out[30] = r3(c.lapStart);
  out[31] = r3(c.pitch);
  out[32] = r3(c.roll);
  out[33] = r2(c.air);
  out[34] = r2(c.glideTime);
  out.length = CAR_FIELDS;
  return out;
}

/** Fields that are counts or ids: taken from the newest snapshot, never interpolated. */
const DISCRETE = [9, 10, 12, 15, 19, 21, 23, 24, 25, 29, 30];

/** Applies a packed state to a car this page does not step; `latest` gives the discrete fields. */
export function applyCar(c: Car, p: number[], track: Race['setup']['track'], latest: number[] = p) {
  if (latest !== p) for (const i of DISCRETE) p[i] = latest[i];
  c.x = p[0];
  c.y = p[1];
  c.z = p[2];
  c.yaw = p[3];
  c.vx = p[4];
  c.vz = p[5];
  c.fwd = p[6];
  c.steer = p[7];
  c.throttle = p[8];
  c.driftDir = (Math.round(p[9]) as -1 | 0 | 1) || 0;
  c.driftTier = Math.round(p[10]);
  c.driftTime = p[11];
  c.boostSource = BOOSTS[Math.round(p[12])] ?? null;
  c.boostTime = p[13];
  c.boostPower = p[14];
  c.stun = STUNS[Math.round(p[15])] ?? null;
  c.stunTime = p[16];
  c.shield = p[17];
  c.recover = p[18];
  c.item = p[19] >= 0 ? ITEMS[Math.round(p[19])] : null;
  c.itemRoll = p[20];
  c.lap = Math.round(p[21]);
  c.progress = p[22];
  c.finishTime = p[23] < 0 ? null : p[23];
  c.lastLap = p[24] < 0 ? null : p[24];
  c.bestLap = p[25] < 0 ? null : p[25];
  c.hop = p[26];
  c.nitro = p[27];
  c.vy = p[28];
  c.airborne = p[29] > 0.5;
  c.lapStart = p[30];
  c.pitch = p[31];
  c.roll = p[32];
  c.air = p[33];
  c.glideTime = p[34];
  // With the car's height: where the track crosses over itself the car is on its own level.
  track.locate(c.x, c.z, c.where.index, c.where, c.y);
  c.surface = c.hop > 0.05 || c.airborne ? 'air' : c.where.surface;
  c.lastS = c.where.s;
}

export function packMoment(m: RaceMoment): number[] {
  return [RACE_EVENTS.indexOf(m.type), m.seat, r3(m.value), m.item ? ITEMS.indexOf(m.item) : -1, m.other ?? -1, r2(m.x), r2(m.y), r2(m.z)];
}

export function unpackMoment(p: number[]): RaceMoment | null {
  const type = RACE_EVENTS[p[0]];
  if (!type || !Number.isInteger(p[1]) || !Number.isInteger(p[3]) || !Number.isInteger(p[4])) return null;
  const m: RaceMoment = { type, seat: p[1], value: p[2], x: p[5], y: p[6], z: p[7] };
  if (p[3] >= 0) {
    if (!ITEMS[p[3]]) return null;
    m.item = ITEMS[p[3]];
  }
  if (p[4] >= 0) {
    if (p[4] >= MAX_GRID) return null;
    m.other = p[4];
  }
  return m;
}

const within = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
/** A packed car as received, with every count, id and amount inside what a real car can hold (in place). */
export function cleanCar(p: number[]): number[] {
  for (const i of [0, 1, 2]) p[i] = within(p[i], -1e5, 1e5);
  for (const i of [4, 5, 6, 28]) p[i] = within(p[i], -300, 300);
  p[7] = within(p[7], -1, 1);
  p[8] = within(p[8], -1, 1);
  p[9] = within(Math.round(p[9]), -1, 1);
  p[10] = within(Math.round(p[10]), 0, MAX_DRIFT_TIER);
  p[11] = within(p[11], 0, 60);
  p[12] = within(Math.round(p[12]), 0, BOOSTS.length - 1);
  p[13] = within(p[13], 0, 30);
  p[14] = within(p[14], 0, 3);
  p[15] = within(Math.round(p[15]), 0, STUNS.length - 1);
  for (const i of [16, 17, 18, 20]) p[i] = within(p[i], 0, 30);
  p[19] = within(Math.round(p[19]), -1, ITEMS.length - 1);
  p[21] = within(Math.round(p[21]), 0, 99);
  p[22] = within(p[22], -1e5, 1e7);
  for (const i of [23, 24, 25]) p[i] = p[i] < 0 ? -1 : within(p[i], 0, 1e5);
  p[26] = within(p[26], 0, 5);
  p[27] = within(p[27], 0, 1);
  p[29] = p[29] > 0.5 ? 1 : 0;
  p[30] = within(p[30], -10, 1e5);
  for (const i of [31, 32]) p[i] = within(p[i], -Math.PI, Math.PI);
  for (const i of [33, 34]) p[i] = within(p[i], 0, 60);
  return p;
}

const number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numbers = (v: unknown, max: number): v is number[] => Array.isArray(v) && v.length <= max && v.every(number);
const seatIn = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < MAX_GRID;
const KINDS = new Set(['rocket', 'mine', 'shockwave']);

/** Validate the authority's driver and body, including drivers absent from the current grid. */
function officialDriver(row: ResultRow, race: Race) {
  if (row.carClass !== race.setup.carClass || !Number.isInteger(row.variant) ||
      row.variant < 0 || row.variant >= CAR_VARIANTS[row.carClass].length ||
      typeof row.name !== 'string' || !['player', 'remote', 'cpu'].includes(row.kind)) return null;
  const local = race.setup.entrants.some(e => e.seat === row.seat && e.owner === 'local');
  const kind: ResultRow['kind'] = row.kind === 'cpu' ? 'cpu' : local ? 'player' : 'remote';
  return { seat: row.seat, name: driverName(row.name), carClass: row.carClass, variant: row.variant, kind };
}

/** Reject the whole shared block when any part is malformed. */
export function readShared(raw: unknown, race: Race): Shared | null {
  const s = raw as Partial<Shared> | null;
  if (!s || typeof s !== 'object' || !Array.isArray(s.cpus) || s.cpus.length > MAX_GRID) return null;
  const seats = new Set<number>();
  for (const row of s.cpus) {
    if (!Array.isArray(row) || row.length !== 2 || !seatIn(row[0]) || seats.has(row[0]) ||
        !numbers(row[1], CAR_FIELDS) || row[1].length !== CAR_FIELDS) return null;
    seats.add(row[0]);
  }
  if (s.elimination !== undefined && !(Array.isArray(s.elimination) && s.elimination.length <= MAX_GRID &&
      s.elimination.every(n => n == null || (Number.isInteger(n) && n >= -1 && n < 1000)))) return null;
  if (s.deadlines !== undefined && (!s.deadlines ||
      ![s.deadlines.finish, s.deadlines.away].every(d => d === null || (number(d) && d >= 0)))) return null;
  if (s.crossing !== undefined && !(Number.isInteger(s.crossing) && s.crossing >= 0 && s.crossing < 1000)) return null;
  if (s.used !== undefined) {
    if (!s.used || typeof s.used !== 'object' || Array.isArray(s.used)) return null;
    const keys = Object.keys(s.used);
    if (keys.length > 64 || !keys.every(k => /^\d:[0-9a-f-]{0,36}$/i.test(k) && Number.isSafeInteger(s.used![k]) && s.used![k] >= 0)) return null;
  }
  if (s.items !== undefined) {
    const it = s.items as ItemSnapshot | null;
    if (!it || typeof it !== 'object' || !Number.isSafeInteger(it.id) || !numbers(it.boxes, 256) || !Array.isArray(it.immunity) ||
        it.immunity.length > MAX_GRID || !it.immunity.every(n => n == null || number(n)) || !Array.isArray(it.shots) || it.shots.length > 4 * MAX_GRID) return null;
    for (const shot of it.shots) {
      const v = shot?.view as unknown as Record<string, unknown> | undefined;
      if (!v || typeof v !== 'object' || !number(shot.s) || !number(shot.offset) || !Number.isInteger(shot.index) || !number(shot.speed) ||
          (shot.target !== undefined && shot.target !== null && !seatIn(shot.target)) || !Array.isArray(shot.touched) || shot.touched.length > MAX_GRID || !shot.touched.every(seatIn) ||
          !Number.isSafeInteger(v.id) || !KINDS.has(v.kind as string) || !seatIn(v.owner) ||
          ![v.x, v.y, v.z, v.yaw, v.age, v.radius].every(number)) return null;
    }
  }
  const final = s.results !== undefined;
  const table = final ? s.results : s.finishes;
  if (final && s.finishes !== undefined) return null;
  const rows: ResultRow[] = [];
  if (table !== undefined) {
    if (!Array.isArray(table) || table.length > MAX_GRID) return null;
    const placed = new Set<number>(), places = new Set<number>();
    for (const r of table) {
      if (!r || !seatIn(r.seat) || placed.has(r.seat) ||
          !(r.time === null || (number(r.time) && r.time >= 0)) ||
          !(r.bestLap == null || (number(r.bestLap) && r.bestLap > 0)) ||
          !(r.outLap == null || (Number.isInteger(r.outLap) && r.outLap > 0)) ||
          (r.outLap != null && (r.time !== null || r.estimated)) ||
          !Number.isInteger(r.points) || r.points < 0 || r.points > 100) return null;
      if (final) {
        if (!Number.isInteger(r.position) || r.position < 1 || r.position > MAX_GRID || places.has(r.position)) return null;
        places.add(r.position);
      } else if (r.estimated !== false || (r.time === null && r.outLap == null) || r.position !== 0 || r.points !== 0) return null;
      const driver = officialDriver(r, race);
      if (!driver) return null;
      placed.add(r.seat);
      const outLap = (s.elimination?.[r.seat] ?? 0) > 0 ? s.elimination![r.seat] : r.outLap ?? null;
      if (final && outLap !== null && r.time !== null) return null;
      rows.push({ ...driver, position: r.position, time: outLap ? null : r.time, estimated: !outLap && r.estimated === true,
        bestLap: r.bestLap ?? null, points: r.points, outLap });
    }
    if (final && !race.entrants.every(e => placed.has(e.seat))) return null;
  }
  if (s.cup !== undefined) {
    const c = s.cup;
    if (!c || typeof c !== 'object' || !Array.isArray(c.rounds) || c.rounds.length > 8 || !Array.isArray(c.owners) || c.owners.length > MAX_GRID ||
        !c.owners.every(o => typeof o === 'string' && o.length <= 128) ||
        !c.rounds.every(r => numbers(r, 2 * MAX_GRID) && r.length % 2 === 0 && r.every((n, i) => (i % 2 ? Number.isInteger(n) && n >= 1 && n <= MAX_GRID : seatIn(n))))) return null;
    // One seat and one place each per race.
    for (const r of c.rounds) {
      const seen = new Set<number>(), places = new Set<number>();
      for (let i = 0; i + 1 < r.length; i += 2) {
        if (seen.has(r[i]) || places.has(r[i + 1])) return null;
        seen.add(r[i]);
        places.add(r[i + 1]);
      }
    }
  }
  if (s.held !== undefined && !(Array.isArray(s.held) && s.held.length <= MAX_GRID &&
      s.held.every(n => n == null || (Number.isInteger(n) && n >= -1 && n < ITEMS.length)))) return null;
  for (const row of s.cpus) cleanCar(row[1]);
  // Only the cars CPU drivers have on this page are theirs to place.
  const cpus = s.cpus.filter(row => race.entrantBySeat[row[0]]?.owner === 'cpu');
  return { cpus, deadlines: s.deadlines, finishes: final ? undefined : rows, elimination: s.elimination, crossing: s.crossing, items: s.items, used: s.used, results: final ? rows : undefined, cup: s.cup, held: s.held };
}

/** What the authority adds to its frames. */
interface Shared {
  cpus: [seat: number, car: number[]][];
  /** By seat: positive knockout lap, -1 for the warned driver, otherwise zero. */
  elimination?: number[];
  crossing?: number;
  deadlines?: Race['deadlines'];
  items?: ItemSnapshot;
  /** Last projectile command incorporated from each sender. */
  used?: Record<string, number>;
  finishes?: ResultRow[];
  results?: ResultRow[];
  /** The cup's finished races (switch `cup`), so every page shows the same table. */
  cup?: CupShare;
  /** By seat: the item each car was seen to pick up and still holds (an index into ITEMS, or -1). */
  held?: number[];
}

type Pickup = { seat: number; time: number; item?: Item };
type BoxHistory = { claims: Pickup[]; winners: Pickup[] };

export class RaceLink {
  private readonly sample: number[] = [];
  private readonly ownCar: number[] = [];
  private readonly cpuRows: Shared['cpus'] = [];
  private readonly shared: Shared = { cpus: [] };
  private readonly outgoing: RaceFrame;
  private readonly drainedInbox: RaceMoment[] = [];
  private readonly hasPose: boolean[] = [];
  private buffers = new Map<number, SnapshotBuffer>();
  private outbox: number[][] = [];
  private serial = 0;
  private readonly stream = crypto.randomUUID();
  private seen: Record<string, number> = Object.create(null);
  private confirmed = new Map<string, number>();
  private room?: ReceivedRaceFrame['room'];
  private localEpoch?: number;
  private authorities = new Map<number, number>();
  private senderSeat: number | null;
  private sharedEpoch = -1;
  private sharedTime = -Infinity;
  private used: Record<string, number> = Object.create(null);
  private uses: { sender: string; seq: number; moment: RaceMoment }[] = [];
  /** Moments of remote cars since the last view. */
  inbox: RaceMoment[] = [];
  /** The cup's finished races: this page's to send while it is the authority. */
  cupOut?: CupShare;
  /** Called at once with the authority's cup (before this page could be elected and share an older one). */
  onCup?: (cup: CupShare) => void;

  /** Seats heard from this round (for a departure: their car turns CPU). */
  readonly heard = new Map<number, number>();
  /** Where each friend's car has verifiably been (see `verify`). */
  private readonly tracked = new Map<number, { s: number; claimed: number; progress: number; budget: number; at: number }>();
  /** Each box's recent spawns, oldest first. A held item refers to its exact winning pickup. */
  private readonly picks = new Map<number, BoxHistory>();
  private readonly lastItemUse = new Map<number, number>();
  private readonly heldFrom = new Map<number, Pickup>();
  private readonly held = new Map<number, Item>();
  /** The last pickup or use seen for each seat that the authority may not have seen yet. */
  private readonly heldChanges = new Map<number, { sender: string; seq: number }>();

  constructor(
    readonly race: Race,
    readonly round: number,
    private mySeat: number | null,
    /** The shared time (ms) the round's countdown began, when known: a page that arrives mid-race judges the first
     * pose it sees against the race's real age, not its own catching-up clock. */
    private readonly startAt = 0,
    private readonly cupRound?: number,
  ) {
    this.senderSeat = mySeat;
    this.outgoing = { t: 0, epoch: 0, round, car: null, moments: [], stream: this.stream, acks: this.seen };
  }

  /** A sender is a seat and its stream: no page can speak in another seat's sequence. */
  private get me() {
    return (this.senderSeat ?? 9) + ':' + this.stream;
  }

  /**
   * One winner per item box. Two pages can each pick the same box before they hear of the other: the earlier
   * pickup keeps its item (the lower seat on a tie) and the other's is taken back on the page that runs that car.
   */
  private claimBox(box: number, seat: number, time: number, item: Item | undefined, sender: string, seq: number) {
    let history = this.picks.get(box);
    if (!history) this.picks.set(box, history = { claims: [], winners: [] });
    // An expired winner and every loser in its cooldown are final. Prune them together
    // so the first retained claim starts a spawn even after a long silence.
    const cutoff = this.race.time - STALE;
    const claims = history.claims;
    while (claims.length && claims[0].time + BOX_RESPAWN < cutoff) {
      const ready = claims[0].time + BOX_RESPAWN;
      const next = claims.findIndex(c => c.time >= ready);
      claims.splice(0, next < 0 ? claims.length : next);
    }
    const pickup = { seat, time, item };
    claims.push(pickup);
    claims.sort((a, b) => a.time - b.time || a.seat - b.seat);
    const winners: Pickup[] = [];
    let ready = -Infinity;
    for (const claim of claims) {
      if (claim.time < ready) continue;
      winners.push(claim);
      ready = claim.time + BOX_RESPAWN;
    }

    for (const claim of claims) {
      if (winners.includes(claim)) continue;
      const held = this.heldFrom.get(claim.seat);
      if (held !== claim && !(claim === pickup && !held && this.race.owns(seat))) continue;
      this.heldFrom.delete(claim.seat);
      this.held.delete(claim.seat);
      this.heldChanges.set(claim.seat, { sender, seq });
      if (this.race.owns(claim.seat)) {
        const car = this.race.car(claim.seat);
        car.item = null;
        car.itemRoll = 0;
      }
    }
    for (const winner of winners) {
      if (history.winners.includes(winner) || !winner.item) continue;
      // A step can spend the previous item and then drive over a fresh box at the same time.
      if (winner.time < (this.lastItemUse.get(winner.seat) ?? -Infinity) ||
          winner.time < (this.heldFrom.get(winner.seat)?.time ?? -Infinity)) continue;
      this.held.set(winner.seat, winner.item);
      this.heldFrom.set(winner.seat, winner);
      this.heldChanges.set(winner.seat, { sender, seq });
      if (this.race.owns(winner.seat)) {
        const car = this.race.car(winner.seat);
        // Local pickups already started their roll. Reinstated claims keep the original deadline.
        if (winner !== pickup || car.item !== winner.item)
          car.itemRoll = Math.max(0, PICKUP_DELAY - Math.max(0, this.race.time - winner.time));
        car.item = winner.item;
      }
    }
    history.winners = winners;
    this.race.items?.resolveBox(box, winners);
  }

  /** The box is where this page has seen the car (within the lag's reach); a box of another race is nobody's. */
  private nearBox(m: RaceMoment, age: number) {
    const spot = this.race.setup.track.boxes[m.value];
    if (!spot || !this.race.car(m.seat)) return false;
    if (this.race.owns(m.seat)) return true;
    const p = this.race.setup.track.pointAt(spot.s, spot.offset);
    // The pickup happened at the box, and the box is where this car could be.
    return Math.hypot(p.x - m.x, p.z - m.z) < 6 && this.within(m.seat, p.x, p.z, age);
  }

  /** A point is within reach of the newest pose received from a seat, allowing for the event's age. */
  private within(seat: number, x: number, z: number, age: number) {
    const last = this.buffers.get(seat)?.last, car = this.race.car(seat);
    if (!last || !car) return true;
    return Math.hypot(x - last[0], z - last[2]) < REACH + (car.h.top * 1.7 + 5) * Math.max(0, Math.min(6, age));
  }

  /** Keep this page's own moments to send (call with every drained batch). */
  collect(moments: readonly RaceMoment[]) {
    for (const m of moments) {
      if (!SENT.has(m.type)) continue;
      const own = m.seat === this.mySeat || (this.race.runsCpu && this.race.entrantBySeat[m.seat]?.owner === 'cpu');
      const official = authorityMoment(m.type);
      if (official ? !this.race.runsCpu : !own) continue;
      const seq = ++this.serial;
      // Use the same rounded pickup time on every page.
      if (m.type === 'itemPickup') this.claimBox(m.value, m.seat, r3(this.race.time), m.item, this.me, seq);
      const packed = packMoment(m);
      packed.push(seq, r3(this.race.time));
      if (official && this.localEpoch !== undefined) packed[AUTHORITY_EPOCH] = this.localEpoch;
      this.outbox.push(packed);
      if (m.type === 'itemUse') {
        this.lastItemUse.set(m.seat, r3(this.race.time));
        this.held.delete(m.seat);
        this.heldFrom.delete(m.seat);
        this.heldChanges.set(m.seat, { sender: this.me, seq });
        if (this.race.runsCpu) this.used[this.me] = seq;
        else this.uses.push({ sender: this.me, seq, moment: m });
      }
    }
  }

  /** Seal the round on the authority as soon as the race closes, even before its driver presses Next. */
  sealCup() {
    if (this.race.runsCpu && this.race.closed && this.cupRound !== undefined && this.cupOut && !this.cupOut.rounds[this.cupRound]) {
      this.setCupRound(this.cupRound, this.cupOut, this.race.results.flatMap(r => [r.seat, r.position]));
    }
  }

  private setCupRound(round: number, history: CupShare, places: number[]) {
    const rounds = history.rounds.slice();
    while (rounds.length < round) rounds.push([]);
    rounds[round] = places;
    this.cupOut = { rounds, owners: history.owners };
    this.onCup?.(this.cupOut);
  }

  /** Borrowed until the next send. Encode before queuing a delayed delivery. */
  frame(t: number, epoch: number): RaceFrame {
    const race = this.race;
    const me = this.mySeat === null ? null : race.car(this.mySeat);
    let floor = Infinity;
    if (this.room) {
      // A member whose page is hidden or dropped is not waited for: it resumes from the authority's shared state.
      for (const m of this.room.members) {
        if (m.seat !== this.senderSeat && !m.away && m.connected !== false) floor = Math.min(floor, this.confirmed.get(m.session) ?? 0);
      }
    } else {
      for (const e of race.entrants) if (e.owner === 'remote') floor = Math.min(floor, this.confirmed.get(String(e.seat)) ?? 0);
      for (const ack of this.confirmed.values()) floor = Math.min(floor, ack);
    }
    let acknowledged = 0;
    while (acknowledged < this.outbox.length && this.outbox[acknowledged][SEQUENCE] <= floor) acknowledged++;
    // Nor is anyone waited for beyond a few seconds: a moment that old no longer matters to a race.
    while (acknowledged < this.outbox.length && race.time - this.outbox[acknowledged][RACE_TIME] > STALE) acknowledged++;
    if (acknowledged) {
      this.outbox.copyWithin(0, acknowledged);
      this.outbox.length -= acknowledged;
    }
    const f = this.outgoing, moments = f.moments;
    moments.length = Math.min(this.outbox.length, windowSize);
    for (let i = 0; i < moments.length; i++) moments[i] = this.outbox[i];
    f.t = t;
    f.epoch = epoch;
    f.car = me ? packCar(me, this.ownCar) : null;
    if (race.runsCpu) {
      this.localEpoch = epoch;
      for (const p of moments) if (authorityMoment(RACE_EVENTS[p[0]])) p[AUTHORITY_EPOCH] ??= epoch;
    } else this.localEpoch = undefined;
    if (race.runsCpu) {
      const shared = this.shared;
      let count = 0;
      for (const e of race.entrants) if (e.owner === 'cpu') {
        const row = this.cpuRows[e.seat] ??= [e.seat, []];
        packCar(race.car(e.seat), row[1]);
        shared.cpus[count++] = row;
      }
      shared.cpus.length = count;
      if (race.setup.switches.elimination) {
        const state = shared.elimination ??= [];
        state.length = 0;
        for (const e of race.entrants) {
          const c = race.car(e.seat);
          state[e.seat] = c.outLap ?? (c.danger ? -1 : 0);
        }
        for (const row of race.officialRows) if (row.outLap) state[row.seat] = row.outLap;
        shared.crossing = race.eliminationLap;
      }
      if (race.items) {
        shared.items = race.items.snapshot(shared.items);
        shared.used = this.used;
      }
      shared.deadlines = race.deadlines;
      shared.finishes = race.closed ? undefined : race.officialRows;
      shared.results = race.closed ? race.officialRows : undefined;
      this.sealCup();
      shared.cup = this.cupOut;
      const held = shared.held ??= [];
      for (let seat = 0; seat < MAX_GRID; seat++) held[seat] = this.held.has(seat) ? ITEMS.indexOf(this.held.get(seat)!) : -1;
      f.shared = shared;
    } else f.shared = undefined;
    return f;
  }

  private buffer(seat: number) {
    let b = this.buffers.get(seat);
    if (!b) this.buffers.set(seat, (b = new SnapshotBuffer(CAR_ANGLES, { base: 0, max: 30 }, { 0: 4, 2: 5 })));
    return b;
  }

  /** A frame from another member. */
  receive(seat: number, frame: ReceivedRaceFrame, fromAuthority: boolean, arrival: number) {
    if (frame.round !== this.round) return;
    // The whole frame is judged before any of it is used: a bad shared block drops the frame.
    const fresh = fromAuthority && frame.shared !== undefined &&
      (frame.epoch > this.sharedEpoch || (frame.epoch === this.sharedEpoch && frame.t > this.sharedTime));
    const s = fresh ? readShared(frame.shared, this.race) : null;
    if (fresh && !s) return;
    if (s && this.cupRound !== undefined && (!s.cup || (!s.results && s.cup.rounds[this.cupRound]))) return;
    this.heard.set(seat, arrival);
    this.room = frame.room ?? this.room;
    this.senderSeat = this.room?.seat ?? this.senderSeat;
    if (fromAuthority) this.authorities.set(frame.epoch, seat);
    let peer = String(seat);
    if (this.room) for (const m of this.room.members) if (m.seat === seat) { peer = m.session; break; }
    const sender = seat + ':' + (frame.stream ?? '');
    const ack = frame.acks?.[this.me] ?? 0;
    // This sender ran the CPU drivers when it made the frame (now, or in the epoch the frame names).
    const ran = fromAuthority || (this.room?.authorityAt(frame.epoch) ?? this.authorities.get(frame.epoch)) === seat;
    this.confirmed.set(peer, Math.max(this.confirmed.get(peer) ?? 0, Math.min(ack, this.serial)));
    // A pose is never dated later than it arrives.
    if (frame.car) this.buffer(seat).push(Math.min(frame.t, arrival), cleanCar(frame.car), arrival);
    if (s) for (const [cpu, car] of s.cpus) {
      if (cpu !== this.mySeat) this.buffer(cpu).push(Math.min(frame.t, arrival), car, arrival);
    }
    for (const p of frame.moments) {
      const seq = p[SEQUENCE];
      if (!Number.isSafeInteger(seq) || seq <= (this.seen[sender] ?? 0)) continue;
      this.seen[sender] = seq;
      const m = unpackMoment(p);
      if (!m || !this.race.car(m.seat)) continue;
      const impact = isImpact(m.type);
      // A page speaks for its own car; the authority also for the CPU drivers and for hits and knockouts.
      if (!authorityMoment(m.type) && m.seat !== seat && !(ran && this.race.entrantBySeat[m.seat]?.owner === 'cpu')) continue;
      if (authorityMoment(m.type) && !fromAuthority) {
        const epoch = p[AUTHORITY_EPOCH];
        const author = this.room?.authorityAt(epoch) ?? this.authorities.get(epoch);
        if (seat !== author) continue;
      }
      if (m.type === 'itemPickup' && !this.race.car(m.seat).out && Number.isInteger(m.value) && m.value >= 0 &&
          Math.abs(p[RACE_TIME] - this.race.time) < 5 && this.nearBox(m, this.race.time - p[RACE_TIME])) {
        this.claimBox(m.value, m.seat, p[RACE_TIME], m.item, sender, seq);
      }
      if (m.type === 'itemUse') {
        // Only an item this seat was seen to pick up makes a projectile.
        this.lastItemUse.set(m.seat, p[RACE_TIME]);
        const holds = this.held.get(m.seat) === m.item;
        this.held.delete(m.seat);
        this.heldFrom.delete(m.seat);
        this.heldChanges.set(m.seat, { sender, seq });
        // From where this page has seen the car, give or take the lag: not from anywhere on the track.
        const near = this.within(m.seat, m.x, m.z, this.race.time - p[RACE_TIME]);
        if (seat === m.seat && holds && near && seq > (this.used[sender] ?? 0)) this.uses.push({ sender, seq, moment: m });
      }
      if (impact && m.seat === this.mySeat && m.item && !this.race.car(m.seat).out) {
        const car = this.race.car(m.seat);
        if (m.type === 'shieldBlock') car.shield = 0;
        else this.race.items?.stun(car, m.item, this.race.time, []);
      }
      if (authorityMoment(m.type) || m.seat !== this.mySeat) this.inbox.push(m);
    }
    if (s) {
      this.race.deadlines = { finish: s.deadlines?.finish ?? null, away: s.deadlines?.away ?? null };
      this.race.adoptRound(s.results ?? s.finishes ?? [], s.results !== undefined);
      this.sharedTime = frame.t;
      this.sharedEpoch = frame.epoch;
      if (this.race.setup.switches.elimination && s.elimination) {
        this.race.eliminationLap = s.crossing ?? 0;
        for (const e of this.race.entrants) {
          const c = this.race.car(e.seat), state = s.elimination[e.seat] ?? 0;
          c.out = state > 0;
          c.outLap = c.out ? state : null;
          c.danger = state === -1;
          if (c.out) c.finishTime = null;
          else c.outFor = 0;
        }
        this.race.rank();
      }
      if (s.items && this.race.items) {
        this.race.items.restore(s.items, this.race.cars);
        for (const [box, { winners }] of this.picks) this.race.items.resolveBox(box, winners);
        for (const sender in this.used) if (!s.used || !(sender in s.used)) delete this.used[sender];
        Object.assign(this.used, s.used);
        let pending = 0;
        for (const u of this.uses) if (u.seq > (this.used[u.sender] ?? 0)) this.uses[pending++] = u;
        this.uses.length = pending;
      }
      // Start from the snapshot, preserving changes its sender has yet to acknowledge.
      if (s.held) s.held.forEach((item, seat) => {
        if (this.race.owns(seat)) return;
        const change = this.heldChanges.get(seat);
        if (change && change.sender !== sender && change.seq > (frame.acks?.[change.sender] ?? 0)) return;
        this.heldChanges.delete(seat);
        if (this.held.get(seat) !== ITEMS[item]) this.heldFrom.delete(seat);
        if (item != null && item >= 0) this.held.set(seat, ITEMS[item]);
        else this.held.delete(seat);
      });
      if (s.cup) {
        // Rows and this round's points always come from the same snapshot.
        if (this.cupRound !== undefined && s.results) this.setCupRound(this.cupRound, s.cup, s.results.flatMap(r => [r.seat, r.position]));
        else {
          this.cupOut = s.cup;
          this.onCup?.(s.cup);
        }
      }
    }
  }

  /** Places every car this page does not step at the shared time `t` (ms). */
  apply(t: number) {
    const race = this.race;
    for (const e of race.entrants) {
      const remote = e.owner === 'remote' || (e.owner === 'cpu' && !race.runsCpu);
      if (!remote) this.hasPose[e.seat] = true;
      else {
        // A late page may learn of the knockout before its first pose for this seat.
        const car = race.car(e.seat);
        if (!car.out || (!this.hasPose[e.seat] && car.outFor < OUT_SHOW)) this.place(e.seat, t);
      }
    }
    if (race.runsCpu && this.uses.length) {
      for (const { sender, seq, moment: m } of this.uses) {
        if (m.item && seq > (this.used[sender] ?? 0)) {
          const car = race.car(m.seat);
          if (car) race.items?.spawn(m.item, car, m, race.aheadOf(m.seat));
          this.used[sender] = seq;
        }
      }
      this.uses.length = 0;
    }
  }

  private place(seat: number, t: number) {
    const b = this.buffers.get(seat);
    const latest = b?.last;
    if (!b || !latest) return;
    // A spinning car can reverse its velocity on contact before the next packet.
    // During a stun, cap blind travel at 50 ms.
    const p = b.sample(t, this.sample, latest[15] > 0 ? 50 : 150)!;
    const car = this.race.car(seat);
    applyCar(car, p, this.race.setup.track, latest);
    if (this.race.entrantBySeat[seat]?.owner === 'remote') this.verify(car, b.lastTime);
    const classified = this.race.officialRows.find(row => row.seat === seat);
    if (car.out) car.finishTime = null;
    else if (classified?.time != null && !classified.estimated) car.finishTime = classified.time;
    this.hasPose[seat] = true;
  }

  /**
   * A friend's page says how far its car has gone, which lap it is on and when it finished. This page believes it
   * only as far as the car it has watched could have travelled: distance is credited from the poses received, no
   * faster than a boosted car goes (with room for a stalled connection to catch up), and a lap or a finish counts
   * once that distance covers it. An honest car is never held back by more than its own lag.
   */
  private verify(car: RaceCar, t: number) {
    const race = this.race, L = race.lapLength, vmax = car.h.top * 1.7 + 5;
    const s = car.where.s, claimed = car.progress;
    let k = this.tracked.get(car.seat);
    if (!k) {
      const age = this.startAt > 0 ? (t - this.startAt) / 1000 - COUNTDOWN : race.time;
      k = { s, claimed, progress: Math.min(claimed, vmax * Math.max(0, age) + 30), budget: vmax, at: t };
      this.tracked.set(car.seat, k);
    } else {
      // How far the car moved along the road between two poses: the short way round, plus as many whole laps
      // as its own account says (a stalled connection can skip more than half a lap between two poses).
      let ds = s - k.s;
      ds += Math.round((claimed - k.claimed - ds) / L) * L;
      // `t` is the sender's own time of the newest pose received (never later than now: receive bounds it). A car
      // goes no further than a boosted car can in the time between two poses, with one second's allowance carried
      // and no more. So a stall is believed when its next pose comes, a queue of old poses delivered at once is
      // believed pose by pose, and standing still earns nothing to spend later.
      k.budget = Math.min(k.budget, vmax) + vmax * Math.max(0, t - k.at) / 1000;
      k.at = Math.max(k.at, t);
      const credit = Math.min(ds, k.budget);
      k.progress += credit;
      if (credit > 0) k.budget -= credit;
      k.s = s;
      k.claimed = claimed;
    }
    // The claim is fresher than the pose (the pose is shown a moment late): take it up to that lag.
    car.progress = Math.min(claimed, k.progress + vmax * 0.5 + 6);
    const lap = Math.max(0, Math.floor(car.progress / L) + 1);
    if (car.lap > lap) car.lap = lap;
    if (car.finishTime !== null && (car.lap <= race.setup.laps || car.finishTime > race.time + 1 || car.finishTime * vmax < L * race.setup.laps)) {
      car.finishTime = null;
      car.lap = Math.min(car.lap, race.setup.laps);
    }
    const quickest = L / vmax;
    if (car.lastLap !== null && car.lastLap < quickest) car.lastLap = null;
    if (car.bestLap !== null && car.bestLap < quickest) car.bestLap = null;
  }

  /** On gaining authority: the CPU cars start from the last states the previous authority sent. */
  adoptCpus(t: number) {
    for (const e of this.race.entrants) {
      const latest = this.buffers.get(e.seat)?.last;
      if (latest) latest[23] = -1; // a pre-election pose cannot introduce a finish on takeover
      if (e.owner === 'cpu' && !this.race.car(e.seat).out) this.place(e.seat, t);
    }
    this.race.takeAuthority();
  }

  /** Borrowed until the next call. */
  takeInbox() {
    this.drainedInbox.length = this.inbox.length;
    for (let i = 0; i < this.inbox.length; i++) this.drainedInbox[i] = this.inbox[i];
    this.inbox.length = 0;
    return this.drainedInbox;
  }
}
