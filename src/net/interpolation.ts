// Rolling playout delay and a bounded history of sender poses. Times are milliseconds.
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const HISTORY = 64, INTERVALS = 72;

export class SnapshotBuffer {
  private angles: Set<number>;
  private samples = Array.from({ length: HISTORY }, () => ({ t: 0, car: [] as number[] }));
  private count = 0;
  private next = 0;
  private starts = new Float64Array(INTERVALS);
  private ends = new Float64Array(INTERVALS);
  private intervalCount = 0;
  private intervalNext = 0;
  private arrived = 0;
  private clockOffset?: number;
  private startDelay: number;
  private targetDelay: number;
  private base: number;
  private max: number;
  late = 0;
  gaps = 0;

  constructor(angles: number[] = [], playout: { base: number; max: number } = { base: 100, max: 250 },
    private velocities: Readonly<Record<number, number>> = {}) {
    this.angles = new Set(angles);
    this.base = playout.base;
    this.max = playout.max;
    this.startDelay = this.targetDelay = playout.base;
  }

  private delay(t: number) {
    const change = this.targetDelay - this.startDelay;
    return this.startDelay + Math.sign(change) * Math.min(Math.abs(change), Math.max(0, t - this.arrived) * 0.12);
  }

  private recent(age: number) {
    return this.samples[(this.next - age - 1 + HISTORY) % HISTORY];
  }

  push(t: number, car: number[], arrival?: number) {
    const local = performance.now();
    this.clockOffset ??= t - local;
    arrival ??= local + this.clockOffset;
    if (this.count) {
      const previous = this.recent(0);
      if (t <= previous.t) {
        this.late++;
        return;
      }
      if (previous.car.length !== car.length) this.count = 0;
      const age = arrival - previous.t;
      this.startDelay = this.delay(arrival);
      if (age > this.startDelay) this.gaps++;
      this.starts[this.intervalNext] = this.arrived - previous.t;
      this.ends[this.intervalNext] = age;
      this.intervalNext = (this.intervalNext + 1) % INTERVALS;
      this.intervalCount = Math.min(this.intervalCount + 1, INTERVALS);
      let total = 0;
      for (let i = 0; i < this.intervalCount; i++) total += this.ends[i] - this.starts[i];
      let low = this.base, high = this.max;
      while (low < high) {
        const mid = (low + high) >>> 1;
        let missing = 0;
        for (let i = 0; i < this.intervalCount; i++) missing += Math.max(0, this.ends[i] - Math.max(this.starts[i], mid));
        if (missing > total * 0.0475) low = mid + 1;
        else high = mid;
      }
      this.targetDelay = low;
    }
    this.arrived = arrival;
    const slot = this.samples[this.next];
    slot.t = t;
    slot.car.length = car.length;
    for (let i = 0; i < car.length; i++) slot.car[i] = car[i];
    this.next = (this.next + 1) % HISTORY;
    this.count = Math.min(this.count + 1, HISTORY);
  }

  get last(): number[] | null {
    return this.count ? this.recent(0).car : null;
  }

  /** The sender's time of the newest pose kept (0 before the first). */
  get lastTime() {
    return this.count ? this.recent(0).t : 0;
  }

  /** Writes into out. Omitting it requests an independent sample. */
  sample(t: number, out: number[] = [], extrapolateMs = 150): number[] | null {
    if (!this.count) return null;
    const at = t - this.delay(t);
    const oldest = this.recent(this.count - 1);
    out.length = oldest.car.length;
    if (this.count === 1 || at <= oldest.t) {
      for (let i = 0; i < out.length; i++) out[i] = oldest.car[i];
      return out;
    }
    let age = 0;
    while (age < this.count - 2 && this.recent(age + 1).t >= at) age++;
    const a = this.recent(age + 1), b = this.recent(age);
    const u = (Math.min(at, b.t + extrapolateMs) - a.t) / (b.t - a.t);
    for (let i = 0; i < out.length; i++) {
      const velocity = this.velocities[i];
      if (at > b.t && velocity !== undefined) out[i] = b.car[i] + Math.min(at - b.t, extrapolateMs) / 1000 * b.car[velocity];
      else {
        const delta = b.car[i] - a.car[i];
        out[i] = this.angles.has(i) ? wrap(a.car[i] + wrap(delta) * u) : a.car[i] + delta * u;
      }
    }
    return out;
  }
}
