// How a racer's body and driver act: springs toward targets read from the frame, and short reactions to events.
// Every moment of the impact map that concerns the car or the driver is decided here (see evidence/look/IMPACT.md).
import type { CarsEvent, CarsRacer, Vec3 } from "../seams/cars";
import { restingActing, type Acting } from "./driver";

const approach = (value: number, target: number, rate: number, dt: number): number =>
  value + (target - value) * (1 - Math.exp(-rate * dt));
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
/** A pulse that rises at once and falls smoothly over its life (1 → 0). */
const fall = (t: number): number => (t <= 0 ? 0 : t * t * (3 - 2 * t));

export interface BodyMotion {
  /** Chassis roll (+ tips the top to the right), pitch (+ nose down), lift (m), and a yaw wobble (rad). */
  roll: number;
  pitch: number;
  lift: number;
  wobble: number;
}

export interface ClassFeel {
  /** Roll and pitch per m/s² of lateral and longitudinal acceleration, and their limits. */
  rollGain: number;
  pitchGain: number;
  maxRoll: number;
  maxPitch: number;
  /** Visual front wheel lock and steering wheel turn at full steer. */
  wheelLock: number;
  wheelTurn: number;
  /** Hover craft bob amplitude (m) and bank into turns instead of rolling out of them. */
  hover: number;
  bank: number;
}

export const CLASS_FEEL: Record<"kart" | "regular" | "scifi", ClassFeel> = {
  kart: { rollGain: 0.012, pitchGain: 0.008, maxRoll: 0.09, maxPitch: 0.06, wheelLock: 0.42, wheelTurn: 1.7, hover: 0, bank: 0 },
  regular: { rollGain: 0.009, pitchGain: 0.007, maxRoll: 0.07, maxPitch: 0.05, wheelLock: 0.5, wheelTurn: 2.4, hover: 0, bank: 0 },
  scifi: { rollGain: 0, pitchGain: 0.01, maxRoll: 0.4, maxPitch: 0.08, wheelLock: 0, wheelTurn: 0.5, hover: 0.06, bank: 0.022 },
};

/** Seconds each item hit's ride lasts. */
const REACTION_LENGTH = { rocket: 0.95, mine: 1.15, shockwave: 1.0 } as const;

export class RacerActing {
  readonly acting: Acting = restingActing();
  readonly body: BodyMotion = { roll: 0, pitch: 0, lift: 0, wobble: 0 };
  /** Visual front wheel angle (+ left), steering wheel or yoke turn (+ left), wheel roll angle. */
  wheelAngle = 0;
  wheelTurn = 0;
  roll = 0;
  /** Suspension droop in metres: wheels drop while the car is in the air. */
  droop = 0;
  /**
   * An item hit's ride, read from behind at speed: a rocket rolls the car over, a mine throws it up in a flip, a
   * shockwave spins it flat. `flip` is the extra rotation (roll about +Z, pitch about +X, yaw about +Y) and lift
   * of the whole car about its middle.
   */
  readonly flip = { roll: 0, pitch: 0, yaw: 0, lift: 0 };
  private reaction: "rocket" | "mine" | "shockwave" | null = null;
  private reactionT = 0;
  private reactionDir = 1;
  private waveT = 0;
  /** 0..1: a craft's glide (fins open, flight level). */
  glide = 0;
  private vy = NaN;
  private heave = 0;
  /** 0..1 brightness of brake lamps and thrusters. */
  brake = 0;
  thrust = 0;

  private lateral = 0;
  private longitudinal = 0;
  private hop = 0;
  private hopVelocity = 0;
  // Reaction clocks, seconds left (0 = idle).
  private flinch = 0;
  private flinchSize = 0;
  private lookBack = 0;
  private lookSign = 1;
  private pump = 0;
  private pumpHand = -1;
  private throwItem = 0;
  private kick = 0;
  private tierPulse = 0;
  private landing = 0;
  private shake = 0;
  private headShake = 0;
  private finishPlace = 0;
  private kerb = 0;
  /** Seconds since the last glance back while last in a knockout lap. */
  private dangerClock = 0;

  constructor(private readonly feel: ClassFeel, private readonly seat: Vec3, private readonly wheelRadius: number, private readonly seed = 0) {}

  update(r: CarsRacer, events: readonly CarsEvent[], dt: number, time: number, phase: string): void {
    if (dt <= 0) return;
    const a = this.acting;
    a.time = time;
    // Body loads from the simulation (m/s², forward and toward the left), smoothed for the springs.
    this.lateral = approach(this.lateral, clamp(r.lateral, -30, 30), 8, dt);
    this.longitudinal = approach(this.longitudinal, clamp(r.accel, -30, 30), 6, dt);
    // Vertical load from the road: over a crest the body unloads and rises, in a dip it bottoms.
    const vy = r.velocity[1];
    const ay = Number.isNaN(this.vy) || r.airborne ? 0 : (vy - this.vy) / dt;
    this.vy = vy;
    this.heave = approach(this.heave, clamp(ay, -25, 25), 10, dt);
    this.glide = approach(this.glide, r.gliding ? 1 : 0, r.gliding ? 6 : 4, dt);

    for (const e of events) this.react(e, r);

    const f = this.feel;
    this.flinch = Math.max(0, this.flinch - dt);
    this.lookBack = Math.max(0, this.lookBack - dt);
    this.pump = Math.max(0, this.pump - dt);
    this.throwItem = Math.max(0, this.throwItem - dt);
    this.kick = Math.max(0, this.kick - dt);
    this.tierPulse = Math.max(0, this.tierPulse - dt);
    this.landing = Math.max(0, this.landing - dt);
    this.shake = Math.max(0, this.shake - dt);
    this.headShake = Math.max(0, this.headShake - dt);
    this.waveT = Math.max(0, this.waveT - dt);
    // Last in a knockout lap: a quick glance back over alternate shoulders, every 1.6 s.
    if (r.danger && !r.out) {
      this.dangerClock += dt;
      if (this.dangerClock > 1.6 && this.lookBack === 0) {
        this.dangerClock = 0;
        this.lookBack = 1.05;
        this.lookSign = -this.lookSign;
      }
    } else this.dangerClock = 0;
    this.flip.roll = this.flip.pitch = this.flip.yaw = this.flip.lift = 0;
    if (this.reaction) {
      const length = REACTION_LENGTH[this.reaction];
      this.reactionT += dt;
      const u = Math.min(1, this.reactionT / length);
      const ease = u * u * (3 - 2 * u);
      if (this.reaction === "rocket") {
        this.flip.roll = this.reactionDir * Math.PI * 2 * ease;
        this.flip.lift = Math.sin(Math.PI * u) * 1.1;
      } else if (this.reaction === "mine") {
        this.flip.pitch = -Math.PI * 2 * ease;
        this.flip.lift = Math.sin(Math.PI * u) * 2.3;
      } else {
        this.flip.yaw = this.reactionDir * Math.PI * 4 * (1 - (1 - u) * (1 - u));
        this.flip.lift = Math.sin(Math.PI * u) * 0.25;
      }
      if (u >= 1) this.reaction = null;
    }

    // Hop: a spring on lift, kicked by hits and landings.
    this.hopVelocity += (-60 * this.hop - 9 * this.hopVelocity) * dt;
    this.hop += this.hopVelocity * dt;

    // Body.
    const bank = f.bank > 0;
    const rollTarget = bank ? -this.lateral * f.bank : this.lateral * f.rollGain;
    // In the air: a wheeled car lifts its nose a little at take-off and levels; a craft noses down after a
    // moment, toward the ground it is about to meet.
    const airPitch = !r.airborne ? 0 : f.hover > 0 ? (1 - this.glide) * Math.min(0.14, Math.max(0, r.air - 0.15) * 0.35) - this.glide * 0.04 : -0.05 + Math.min(0.08, r.air * 0.12);
    const pitchTarget = -this.longitudinal * f.pitchGain + airPitch;
    const shake = this.shake > 0 ? Math.sin(time * 61) * 0.035 * fall(this.shake / 0.45) : 0;
    this.body.roll = approach(this.body.roll, clamp(rollTarget, -f.maxRoll, f.maxRoll), bank ? 5 : 9, dt) ;
    this.body.pitch = approach(this.body.pitch, clamp(pitchTarget, -f.maxPitch, f.maxPitch), 7, dt);
    const bob = f.hover > 0 ? Math.sin(time * 2.3 + this.seat[2]) * f.hover + Math.sin(time * 5.1) * f.hover * 0.25 : 0;
    const rough = r.surface === "rough" && Math.abs(r.speed) > 2 ? Math.sin(time * 37 + r.speed) * 0.012 : 0;
    // Kerbs rattle wheeled cars: a fast bounce and a shiver in the roll, passed to the driver's head below.
    const kerb = r.surface === "kerb" && f.hover === 0 && Math.abs(r.speed) > 2 ? Math.min(1, Math.abs(r.speed) / 15) : 0;
    this.kerb = approach(this.kerb, kerb, 25, dt);
    const heave = f.hover > 0 ? -this.heave * 0.002 : this.heave < 0 ? -this.heave * 0.006 : -this.heave * 0.004;
    this.body.lift = this.hop + bob + rough + clamp(heave, -0.09, 0.1) - fall(this.landing / 0.3) * 0.05 + Math.abs(Math.sin(time * 44)) * 0.028 * this.kerb;
    this.body.roll += Math.sin(time * 31) * 0.022 * this.kerb;
    const spin = r.spin > 0 ? Math.sin(time * 18) * 0.06 * r.spin : 0;
    this.body.wobble = shake + spin;

    // Wheels, steering wheel, lamps and thrusters.
    const counter = r.drift.dir !== 0 ? -r.drift.dir * 0.32 + r.steer * 0.25 : r.steer;
    this.wheelAngle = approach(this.wheelAngle, counter * f.wheelLock, 14, dt);
    this.wheelTurn = approach(this.wheelTurn, (r.drift.dir !== 0 ? r.drift.dir * 0.35 + r.steer * 0.65 : r.steer) * f.wheelTurn, 12, dt);
    if (this.wheelRadius > 0) this.roll = (this.roll + (r.speed / this.wheelRadius) * dt) % (Math.PI * 2);
    this.droop = approach(this.droop, r.airborne && f.hover === 0 ? 0.07 : 0, r.airborne ? 10 : 30, dt);
    this.brake = approach(this.brake, r.brake > 0.1 ? 1 : 0, 20, dt);
    this.thrust = approach(this.thrust, clamp(0.35 + r.throttle * 0.45 + r.boost.level * 0.6, 0, 1.4), 10, dt);

    // Driver: lean into the turn, look into it, tuck on a boost, brace on a brake.
    const finished = this.finishPlace > 0;
    // On a bank the driver leans toward the high side, against the slope (car's left axis y = sin of its roll).
    const rot = r.rotation;
    const leftUp = 2 * (rot[0] * rot[1] + rot[3] * rot[2]);
    const sideTarget = clamp(this.lateral * 0.018 + r.drift.dir * 0.12 + r.steer * 0.05 + leftUp * 0.9, -0.42, 0.42);
    const tuck = r.boost.level * -0.12 + (r.brake > 0.5 ? 0.1 : 0) + fall(this.tierPulse / 0.3) * 0.12 - fall(this.kick / 0.6) * 0.28;
    // Braced in the air (forward, head down, elbows locked), then the squash of the landing.
    const brace = r.airborne ? Math.min(1, r.air * 4) : 0;
    let forwardTarget = -0.04 + tuck + (phase === "countdown" ? 0.14 : 0) + brace * 0.2 + fall(this.landing / 0.3) * 0.3;
    let yawTarget = clamp(r.steer * 0.32 + r.drift.dir * 0.22 + this.lateral * 0.01, -0.6, 0.6);
    let pitchHead = Math.sin(time * 44) * 0.1 * this.kerb + brace * 0.18 + fall(this.landing / 0.3) * 0.3 - fall(this.kick / 0.6) * 0.25;
    let rollHead = -sideTarget * 0.4 + Math.sin(time * 29) * 0.12 * this.kerb;
    let twistTarget = r.drift.dir * 0.08;
    if (this.lookBack > 0) {
      const w = fall(Math.min(1, this.lookBack / 0.25)) * (this.lookBack > 0.8 ? fall((1.05 - this.lookBack) / 0.25) : 1);
      yawTarget += this.lookSign * 1.25 * w;
      twistTarget += this.lookSign * 0.45 * w;
      pitchHead -= 0.1 * w;
    }
    if (this.flinch > 0) {
      const w = fall(this.flinch / 0.55) * this.flinchSize;
      forwardTarget -= 0.35 * w;
      pitchHead -= 0.45 * w;
      rollHead += Math.sin(time * 23) * 0.25 * w;
    }
    if (r.spin > 0) {
      rollHead += Math.sin(time * 9) * 0.35 * r.spin;
      yawTarget += Math.sin(time * 6.5) * 0.5 * r.spin;
    }
    if (this.headShake > 0) yawTarget += Math.sin(time * 16) * 0.35 * fall(this.headShake / 0.7);
    if (this.reaction === "rocket") { forwardTarget = 0.35; pitchHead = 0.5; }
    else if (this.reaction === "mine") { forwardTarget = -0.3; pitchHead = -0.4; rollHead += Math.sin(time * 14) * 0.3; }
    else if (this.reaction === "shockwave") { rollHead += Math.sin(time * 11) * 0.45; yawTarget -= this.reactionDir * 0.6; }
    // Pushing: hunched over the wheel while last in a knockout lap.
    if (r.danger) { forwardTarget += 0.12; pitchHead += 0.08; }
    // Knocked out: both hands thrown up for a moment, then a slump over the wheel while the car coasts.
    // Away (the page is hidden or offline): slumped at once, like a knocked-out driver after the first moment.
    const away = r.present === false;
    if (r.out || away) {
      if (r.out && !away && r.outFor < 1.3) {
        forwardTarget = -0.16;
        pitchHead = -0.38;
        yawTarget = Math.sin(time * 3.1) * 0.25;
      } else {
        forwardTarget = 0.42;
        pitchHead = 0.62;
        rollHead += 0.18;
        yawTarget = 0.12;
      }
    }
    if (finished && phase !== "racing") {
      if (this.finishPlace >= 4) {
        forwardTarget = 0.32;
        pitchHead = 0.42;
        yawTarget = Math.sin(time * 0.7) * 0.15;
      } else {
        forwardTarget = -0.12;
        pitchHead = -0.3;
      }
    }
    // Idle life: a breath and a glance now and then while waiting.
    // On the grid: a slow look left and right at the rivals, each driver on its own rhythm.
    if (phase === "lobby" || phase === "countdown") {
      const look = Math.sin(time * 0.75 + this.seed * 1.9);
      yawTarget += Math.sign(look) * Math.min(1, Math.abs(look) * 1.6) * 0.65;
      twistTarget += Math.sign(look) * Math.min(1, Math.abs(look) * 1.6) * 0.12;
    }

    a.side = approach(a.side, sideTarget, 6, dt);
    a.forward = approach(a.forward, forwardTarget, 8, dt);
    a.twist = approach(a.twist, twistTarget, 7, dt);
    a.yaw = approach(a.yaw, yawTarget, 9, dt);
    a.pitch = approach(a.pitch, pitchHead, 9, dt);
    a.roll = approach(a.roll, rollHead, 9, dt);

    // Hands.
    const sx = this.seat[0], sy = this.seat[1], sz = this.seat[2];
    let liftL = 0;
    let liftR = 0;
    if (this.flinch > 0) {
      const w = Math.min(1, fall(this.flinch / 0.55) * 1.6) * this.flinchSize;
      a.freeL.set(sx + 0.13, sy + 0.95, sz + 0.34);
      a.freeR.set(sx - 0.13, sy + 0.95, sz + 0.34);
      liftL = liftR = w;
    }
    if (this.throwItem > 0) {
      const t = 1 - this.throwItem / 0.45;
      a.freeR.set(sx - 0.24, sy + 0.95 + t * 0.25, sz + 0.35 + t * 0.45);
      liftR = Math.max(liftR, Math.sin(Math.PI * t));
    }
    if (this.pump > 0) {
      const t = this.pump;
      const up = Math.abs(Math.sin(t * 9));
      const free = this.pumpHand > 0 ? a.freeL : a.freeR;
      free.set(sx + this.pumpHand * 0.3, sy + 1.12 + up * 0.22, sz + 0.12);
      const w = Math.min(1, fall(Math.min(1, t / 0.2)) * (t > 0.95 ? 0 : 1) + (t > 0.95 ? fall((1.15 - t) / 0.2) : 0));
      if (this.pumpHand > 0) liftL = Math.max(liftL, w);
      else liftR = Math.max(liftR, w);
    }
    if (finished && phase !== "racing") {
      // Three celebrations, by seat: arms up waving, a pumping fist, raising the roof.
      const style = this.finishPlace <= 3 ? (this.seed + (this.finishPlace === 1 ? 0 : 1)) % 3 : -1;
      if (style === 0) {
        const wave = Math.sin(time * 5) * 0.08;
        a.freeL.set(sx + 0.32, sy + 1.42 + wave, sz + 0.12);
        a.freeR.set(sx - 0.32, sy + 1.42 - wave, sz + 0.12);
        liftL = liftR = 1;
      } else if (style === 1) {
        const up = Math.abs(Math.sin(time * 4));
        a.freeR.set(sx - 0.3, sy + 1.15 + up * 0.25, sz + 0.12);
        liftR = 1;
      } else if (style === 2) {
        const up = Math.abs(Math.sin(time * 6.5));
        a.freeL.set(sx + 0.22, sy + 1.2 + up * 0.28, sz + 0.05);
        a.freeR.set(sx - 0.22, sy + 1.2 + up * 0.28, sz + 0.05);
        liftL = liftR = 1;
      } else {
        a.freeL.set(sx + 0.12, sy + 0.5, sz + 0.3);
        a.freeR.set(sx - 0.12, sy + 0.5, sz + 0.3);
        liftL = liftR = 0.55;
      }
    }
    if (this.reaction === "rocket") {
      // Guard up: hands to the head while the car rolls.
      a.freeL.set(sx + 0.16, sy + 1.05, sz + 0.22);
      a.freeR.set(sx - 0.16, sy + 1.05, sz + 0.22);
      liftL = liftR = 1;
    } else if (this.reaction === "mine") {
      // Thrown up: arms flail.
      const f1 = Math.sin(time * 15), f2 = Math.sin(time * 15 + 2.1);
      a.freeL.set(sx + 0.42, sy + 1.05 + f1 * 0.3, sz + 0.15 + f2 * 0.15);
      a.freeR.set(sx - 0.42, sy + 1.05 + f2 * 0.3, sz + 0.15 + f1 * 0.15);
      liftL = liftR = 1;
    }
    if (r.out || away) {
      if (r.out && !away && r.outFor < 1.3) {
        const w = Math.sin(time * 7) * 0.06;
        a.freeL.set(sx + 0.36 + w, sy + 1.45, sz + 0.05);
        a.freeR.set(sx - 0.36 - w, sy + 1.45, sz + 0.05);
        liftL = liftR = 1;
      } else {
        a.freeL.set(sx + 0.14, sy + 0.45, sz + 0.28);
        a.freeR.set(sx - 0.14, sy + 0.45, sz + 0.28);
        liftL = liftR = 0.6;
      }
    }
    // A wave at the countdown: one hand up for a second, side to side.
    if (this.waveT > 0) {
      const w = Math.min(1, fall(Math.min(1, this.waveT / 0.25)) * (this.waveT > 1.0 ? fall((1.25 - this.waveT) / 0.25) : 1));
      const free = this.seed % 2 ? a.freeL : a.freeR;
      const side = this.seed % 2 ? 1 : -1;
      free.set(sx + side * (0.34 + Math.sin(time * 9) * 0.1), sy + 1.3, sz + 0.1);
      if (side > 0) liftL = Math.max(liftL, w); else liftR = Math.max(liftR, w);
    }
    // A kart in the air: the driver floats off the seat, and on a big jump throws both hands up.
    const kartAir = f.wheelLock > 0 && f.wheelLock < 0.45 && r.airborne ? r.air : 0;
    a.seatLift = approach(a.seatLift, Math.min(0.11, kartAir * 0.35), kartAir ? 8 : 25, dt);
    if (kartAir > 0.32) {
      const w = Math.min(1, (kartAir - 0.32) * 5);
      a.freeL.set(sx + 0.3, sy + 1.38, sz + 0.1);
      a.freeR.set(sx - 0.3, sy + 1.38, sz + 0.1);
      liftL = Math.max(liftL, w);
      liftR = Math.max(liftR, w);
    }
    a.liftL = approach(a.liftL, liftL, 14, dt);
    a.liftR = approach(a.liftR, liftR, 14, dt);
  }

  private react(e: CarsEvent, r: CarsRacer): void {
    const strength = e.strength ?? 0.6;
    switch (e.type) {
      case "itemHit":
        this.flinch = 0.55;
        this.flinchSize = 1;
        this.shake = 0.6;
        this.reaction = e.item === "mine" ? "mine" : e.item === "shockwave" ? "shockwave" : "rocket";
        this.reactionT = 0;
        this.reactionDir = r.seat % 2 ? 1 : -1;
        break;
      case "countdown":
        // About half the drivers wave to the crowd at "3".
        if ((e.digit ?? 0) === 3 && this.seed % 2 === 0) this.waveT = 1.25;
        break;
      case "shieldBlock":
        this.flinch = 0.35;
        this.flinchSize = 0.5;
        this.shake = 0.25;
        break;
      case "wall":
        this.flinch = Math.max(this.flinch, 0.3 + strength * 0.25);
        this.flinchSize = Math.max(0.35, strength);
        this.shake = 0.3 + strength * 0.3;
        this.hopVelocity += strength * 1.2;
        break;
      case "bump":
        this.shake = 0.3;
        this.hopVelocity += 0.8 * strength;
        this.lookBack = Math.max(this.lookBack, 0.5);
        this.lookSign = this.sideOf(e, r);
        break;
      case "landing":
        this.landing = 0.3;
        this.hopVelocity -= (1.2 + strength * 1.5) * (this.feel.wheelLock > 0 && this.feel.wheelLock < 0.45 ? 1.7 : 1);
        break;
      case "jump":
        this.hopVelocity += 0.6;
        break;
      case "driftTier":
        this.tierPulse = 0.3;
        this.hopVelocity += 0.35 + (e.tier ?? 1) * 0.15;
        break;
      case "driftBurst":
      case "startBoost":
      case "boostPad":
      case "nitro":
        this.kick = 0.6;
        break;
      case "itemUse":
        if (e.item === "mine") {
          this.lookBack = 1.05;
          this.lookSign = r.seat % 2 === 0 ? 1 : -1;
        } else this.throwItem = 0.45;
        break;
      case "overtaken":
        this.lookBack = 1.05;
        this.lookSign = this.sideOf(e, r);
        break;
      case "overtake":
      case "lap":
        this.pump = 1.15;
        this.pumpHand = r.steer > 0 ? -1 : 1;
        break;
      case "recover":
        this.headShake = 0.7;
        break;
      case "hazardHit":
        // Struck by the track itself: a jolt and a flinch (a spinning hazard's spin comes with the stun).
        this.flinch = Math.max(this.flinch, 0.45);
        this.flinchSize = Math.max(0.5, strength);
        this.shake = 0.4 + strength * 0.2;
        this.hopVelocity += 0.6 + strength * 0.8;
        break;
      case "lastWarning":
        this.lookBack = 1.05;
        this.lookSign = r.seat % 2 === 0 ? 1 : -1;
        this.dangerClock = 0;
        break;
      case "finish":
        this.finishPlace = e.place ?? r.place;
        if (this.finishPlace <= 3) this.pump = 1.15;
        break;
      default:
        break;
    }
  }

  /** Which shoulder to look over: toward the other racer if known, else alternate by seat. */
  private sideOf(e: CarsEvent, r: CarsRacer): number {
    if (e.at) {
      const [qx, qy, qz, qw] = r.rotation;
      // Car's left axis in world: q * +X.
      const lx = 1 - 2 * (qy * qy + qz * qz);
      const lz = 2 * (qx * qz - qw * qy);
      const dx = e.at[0] - r.position[0];
      const dz = e.at[2] - r.position[2];
      return dx * lx + dz * lz >= 0 ? 1 : -1;
    }
    return r.seat % 2 === 0 ? 1 : -1;
  }

  /** This driver's item just hit someone: a fist pump. */
  landed(): void {
    this.pump = 1.15;
    this.pumpHand = this.seed % 2 ? 1 : -1;
  }

  /** Clears the race's reactions (a new race on the same car). */
  reset(): void {
    this.finishPlace = 0;
    this.flinch = this.lookBack = this.pump = this.throwItem = this.kick = this.tierPulse = this.landing = this.shake = this.headShake = 0;
    this.hop = this.hopVelocity = 0;
    this.vy = NaN;
    this.glide = 0;
    this.reaction = null;
    this.waveT = 0;
    this.dangerClock = 0;
  }
}
