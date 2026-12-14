// The chase camera of one view: behind the car along a blend of its nose and its travel, wider and further out as
// speed grows, punching its field of view on a burst, swinging out in a drift, nudged by hits. No shake: every
// motion is a spring that settles.
import { carSpec, carVariants } from '../seams/cars';
import { CAR_CLASSES, type CarClass } from '../seams/ids';
import type { RaceMoment, RacerView } from '../seams/race';

export interface ChaseTuning {
  height: number;
  distance: number;
  lookAhead: number;
  fov: number;
  /** The car's half length and half width (m), so the whole body is kept in the picture. */
  body?: { halfLength: number; halfWidth: number; height: number };
}

/** Until cars' `carSpec(class).chase` is merged. */
export const CHASE: Record<CarClass, ChaseTuning> = {
  kart: { height: 2.3, distance: 5.4, lookAhead: 2.5, fov: 64 },
  regular: { height: 3.1, distance: 7.2, lookAhead: 3.5, fov: 62 },
  scifi: { height: 2.2, distance: 6.6, lookAhead: 5, fov: 68 },
};

/** Core's own framing over cars' per-car chase numbers. The craft is the fast class: further back and higher, so the
 * road ahead and the drop below read at speed (fifth round: 6.2 m back / 2.6 m up became about 10 / 4.4). */
export const FRAMING: Partial<Record<CarClass, Partial<ChaseTuning>>> = {
  scifi: { distance: 10, height: 4.4, lookAhead: 9 },
};
// Each class's largest body (cars' colliders, every variant), so the whole car is kept in the picture.
for (const cls of CAR_CLASSES) {
  let halfLength = 0, halfWidth = 0, height = 1.3;
  for (const variant of carVariants(cls)) {
    const spec = carSpec(cls, variant), c = spec.collider;
    height = Math.max(height, spec.hoverHeight + spec.height);
    halfLength = Math.max(halfLength, c.halfLength + c.radius);
    halfWidth = Math.max(halfWidth, c.radius);
  }
  FRAMING[cls] = { ...FRAMING[cls], body: { halfLength, halfWidth, height } };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** The car's centre stays within this share of the half width (the middle 60 %), its body within this share. */
const CENTRE = 0.6;
const EDGE = 0.96;
const SIGNS = [-1, 1];
const VERTICAL_ENDS = [0, 1];
const BOX = { left: 0, right: 0, bottom: 0, top: 0, centre: 0, depth: 0 };

export class ChaseCamera {
  x = 0;
  y = 3;
  z = 0;
  tx = 0;
  ty = 0;
  tz = -1;
  fov = 64;
  /** Lean of the view (radians, right side up +): a share of the car's roll in a banked turn. */
  roll = 0;
  private airBack = 0;
  private lookY = 0;
  private heading = 0;
  private dist = 0;
  private side = 0;
  private kick = 0;
  private kickV = 0;
  private punch = 0;
  private intro = 1;
  private ready = false;
  /** Height followed with a lag (a jump or a crest does not yank the view), and the look-back blend 0..1. */
  private baseY = 0;
  private back = 0;
  /** Share of the chase distance kept clear of barriers and rivals (pulls in at once, lets out slowly). */
  private pull = 1;
  /** Height added to look over a rival close behind, eased. */
  private rise = 0;
  /** The look point leaning into a bend, eased. */
  private leanX = 0;
  private leanZ = 0;
  private leanReady = false;
  /** What `clear` found this frame: the share left by barriers alone and by rivals alone (1 when nothing). */
  readonly clearance = { wall: 1, rival: 1 };
  /** Held look-back control this frame. */
  lookBack = false;

  constructor(public tuning: ChaseTuning) {}

  /** Start the countdown sweep: from high behind the grid down to the chase position. */
  startIntro() {
    this.intro = 1;
    this.ready = false;
  }

  react(e: RaceMoment, seat: number) {
    if (e.seat !== seat) return;
    // Put back on the road: a clean cut behind the car, not a flight across the infield.
    if (e.type === 'recover') {
      this.ready = false;
      this.leanReady = false;
      this.pull = 1;
      this.kick = this.kickV = 0;
      return;
    }
    if (e.type === 'wall' || e.type === 'bump' || e.type === 'landing') this.kickV -= (e.type === 'landing' ? 5 : 3) * e.value;
    else if (e.type === 'itemHit') this.kickV -= 4;
    else if (e.type === 'slipstream' || e.type === 'nitro') this.punch = Math.max(this.punch, 0.8);
    else if (e.type === 'driftBurst' || e.type === 'boostPad' || e.type === 'startBoost') this.punch = Math.max(this.punch, e.type === 'driftBurst' ? 0.5 + 0.25 * e.value : 1);
  }

  /** Width over height of the view: a portrait phone gets a higher, wider look so the road ahead shows. */
  aspect = 16 / 9;

  /** `aheadY`: the road's height at the look-ahead point (the camera sees over a crest before the car does). */
  /**
   * `clear(ax, ay, az, bx, by, bz)`: the share 0..1 of the line from the car (a) to the wanted camera spot (b) that
   * is free of barriers and rivals; the view never stands in a wall or a car.
   */
  update(r: RacerView, dt: number, countdown: boolean, aheadY = r.y, groundAt?: (x: number, z: number) => number,
    clear?: (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => number,
    road?: { x: number; z: number }) {
    const tall = this.aspect < 1 ? Math.min(1, (1 - this.aspect) * 1.6) : 0;
    const base = this.tuning;
    const height = base.height * (1 + 0.35 * tall);
    const distance = base.distance * (1 + 0.2 * tall);
    const fov = base.fov + 14 * tall;
    const travel = Math.hypot(r.vx, r.vz) > 2 ? Math.atan2(-r.vx, -r.vz) : r.yaw;
    const drifting = r.drift.dir !== 0;
    const want = r.yaw + wrap(travel - r.yaw) * (drifting ? 0.6 : 0.35);
    if (!this.ready) {
      this.heading = want;
      this.dist = distance;
      this.baseY = r.y;
      this.lookY = r.y;
      this.ready = true;
    }
    // Height: follow the road quickly, a flight slowly, and never let the car leave the frame below.
    this.baseY += (r.y - this.baseY) * (1 - Math.exp(-(r.grounded ? 8 : 2.5) * dt));
    this.baseY = Math.max(this.baseY, r.y - 2.5);
    this.back += ((this.lookBack ? 1 : 0) - this.back) * (1 - Math.exp(-14 * dt));
    // In the air the view pulls back and up a little; over a crest it looks at the road beyond; it leans with a bank.
    this.airBack += ((r.grounded ? 0 : 1) - this.airBack) * (1 - Math.exp(-(r.grounded ? 3 : 2) * dt));
    this.lookY += (Math.min(aheadY, r.y + 1) - this.lookY) * (1 - Math.exp(-6 * dt));
    if (Math.abs(this.lookY - r.y) > 15) this.lookY = r.y;
    this.roll += (r.roll * 0.55 - this.roll) * (1 - Math.exp(-4 * dt));
    this.heading += wrap(want - this.heading) * (1 - Math.exp(-(drifting ? 5 : 7) * dt));
    const sn = Math.min(1.4, Math.max(0, r.speedNorm));
    const boosting = r.boost.time > 0;
    this.dist += (distance * (1 + 0.14 * sn + (boosting ? 0.08 : 0)) - this.dist) * (1 - Math.exp(-3 * dt));
    // A drift moves the view toward the inside of the corner (the way the car is turning), so its exit shows.
    this.side += (-r.drift.dir * 0.9 - this.side) * (1 - Math.exp(-3 * dt));
    // Hit nudge: a damped spring on the height.
    this.kickV += (-60 * this.kick - 9 * this.kickV) * dt;
    this.kick += this.kickV * dt;
    this.punch = Math.max(0, this.punch - dt * 1.6);
    if (!countdown) this.intro = Math.max(0, this.intro - dt * 1.2);
    else this.intro = Math.max(0.35, this.intro - dt * 0.25);
    const ease = this.intro * this.intro * (3 - 2 * this.intro);

    // Look back: the same framing turned around (in front of the car, looking behind it).
    const heading = this.heading + Math.PI * (this.back > 0.5 ? 1 : 0);
    const fx = -Math.sin(heading), fz = -Math.cos(heading);
    const rx = -fz, rz = fx;
    const back = this.dist + ease * 9 + this.airBack * 1.8;
    const up = height + ease * 5 + this.kick * 0.15 + this.airBack * 0.8;
    const side = this.back > 0.5 ? -this.side : this.side;
    this.x = r.x - fx * back - rx * side;
    this.z = r.z - fz * back - rz * side;
    this.y = this.baseY + up;
    // Never inside a barrier or a rival: the line from the car to the view is kept clear. A wall or a car moving in
    // pulls the view in that frame; it lets out again over half a second.
    if (clear) {
      this.clearance.wall = this.clearance.rival = 1;
      clear(r.x, r.y + 1, r.z, this.x, this.y, this.z);
      const { wall, rival } = this.clearance;
      // A rival close behind: up and over it, coming in no closer than halfway (a barrier still decides alone).
      const overRival = rival < 1 && rival < wall;
      this.rise += ((overRival ? 2.4 * (1 - rival) : 0) - this.rise) * (1 - Math.exp(-(overRival ? 10 : 2.5) * dt));
      // Never closer than an eighth of the way: the view stays above the car's tail, not in it.
      const t = Math.max(0.12, Math.min(wall, overRival ? Math.max(0.5, rival) : rival));
      this.pull = t < this.pull ? t : this.pull + (t - this.pull) * (1 - Math.exp(-2.5 * dt));
      this.x = r.x + (this.x - r.x) * this.pull;
      this.z = r.z + (this.z - r.z) * this.pull;
      this.y += this.rise;
    }
    // Never under the ground: on a banked turn or below a crest the slope behind the car can rise above the view.
    if (groundAt) this.y = Math.max(this.y, groundAt(this.x, this.z) + 1.2);
    const ahead = base.lookAhead * (1 + 0.5 * sn);
    this.tx = r.x + fx * ahead - rx * side * 0.5;
    this.tz = r.z + fz * ahead - rz * side * 0.5;
    // Into the bend: the look point leans toward where the road is a second ahead, so a banked or tight turn shows
    // its way out instead of the barrier in front of the nose (eased, and only by the angle the road turns away).
    if (road && this.back < 0.5) {
      const dx = road.x - r.x, dz = road.z - r.z;
      const turn = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz);
      const w = Math.min(0.45, Math.abs(turn) * 0.9);
      const wantX = this.tx + (road.x - this.tx) * w, wantZ = this.tz + (road.z - this.tz) * w;
      if (!this.leanReady) { this.leanX = wantX; this.leanZ = wantZ; this.leanReady = true; }
      const k = 1 - Math.exp(-6 * dt);
      this.leanX += (wantX - this.leanX) * k;
      this.leanZ += (wantZ - this.leanZ) * k;
      this.tx = this.leanX;
      this.tz = this.leanZ;
    }
    // The look point follows the road ahead's height: down a plunge before the car tips over, up a climb.
    this.ty = this.baseY + 0.9 + this.kick * 0.1 + (this.lookY - r.y) * 0.8;
    this.fov = fov + 8 * sn + 6 * Math.min(1, this.punch) + (boosting ? 3 : 0);
    // The car stays in the picture: its centre within the middle 60 % of the width and its body inside the frame, at
    // any aspect (a portrait phone's narrow view, a split pane), whatever the lean into a bend and a drift's offset
    // add. The look point turns toward the car just enough, every frame (look-back excepted).
    if (this.back < 0.5) this.keepInFrame(r);
  }

  /** Where a point lands in the picture (-1..1 across and up the frame) and its depth, from this frame's camera as
   * the renderer places it (its roll included). */
  frame(px: number, py: number, pz: number) {
    let fx = this.tx - this.x, fy = this.ty - this.y, fz = this.tz - this.z;
    const fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl; fy /= fl; fz /= fl;
    const rl = Math.hypot(fz, fx) || 1, rx = -fz / rl, rz = fx / rl;
    const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
    const dx = px - this.x, dy = py - this.y, dz = pz - this.z;
    const depth = Math.max(0.1, dx * fx + dy * fy + dz * fz);
    const tanV = Math.tan(this.fov * Math.PI / 360);
    // The renderer turns the view about its axis by `roll` after aiming it (frame.ts: lookAt, then rotateZ).
    const xr = dx * rx + dz * rz, yr = dx * ux + dy * uy + dz * uz, c = Math.cos(this.roll), sn = Math.sin(this.roll);
    return { x: (xr * c + yr * sn) / (depth * tanV * this.aspect), y: (yr * c - xr * sn) / (depth * tanV), depth };
  }

  /** The picture's extent of the car this frame: its centre and its body's corners (left, right, bottom, top). */
  private extent(r: RacerView) {
    const body = this.tuning.body ?? { halfLength: 2, halfWidth: 1, height: 1.3 };
    const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw), sx = -fz, sz = fx;
    const e = BOX;
    e.left = e.bottom = Infinity;
    e.right = e.top = -Infinity;
    for (const a of SIGNS) for (const b of SIGNS) for (const h of VERTICAL_ENDS) {
      const p = this.frame(r.x + fx * body.halfLength * a + sx * body.halfWidth * b, r.y + h * body.height, r.z + fz * body.halfLength * a + sz * body.halfWidth * b);
      e.left = Math.min(e.left, p.x); e.right = Math.max(e.right, p.x);
      e.bottom = Math.min(e.bottom, p.y); e.top = Math.max(e.top, p.y);
    }
    const c = this.frame(r.x, r.y + 0.6, r.z);
    e.centre = c.x;
    e.depth = c.depth;
    return e;
  }

  private keepInFrame(r: RacerView) {
    const tanV = Math.tan(this.fov * Math.PI / 360), tanH = tanV * this.aspect;
    // The look point never comes nearer than the car (a lean toward a road point behind a spinning car could pull it
    // onto the camera): it is put back on the same bearing, or through the car when that bearing is lost.
    {
      const lx = this.tx - this.x, lz = this.tz - this.z, l = Math.hypot(lx, lz);
      const cx = r.x - this.x, cz = r.z - this.z, d = Math.hypot(cx, cz);
      if (l < d + 1) {
        const k = (d + 2) / (l > 0.5 ? l : d || 1);
        this.tx = this.x + (l > 0.5 ? lx : cx) * k;
        this.tz = this.z + (l > 0.5 ? lz : cz) * k;
      }
    }
    for (let pass = 0; pass < 4; pass++) {
      const e = this.extent(r);
      if (e.depth < 1) {
        // Beside or behind the view (a spin with the look leaning toward the road): look through the car again.
        const dx = r.x - this.x, dz = r.z - this.z, d = Math.hypot(dx, dz) || 1, ahead = Math.hypot(this.tx - this.x, this.tz - this.z);
        this.tx = this.x + (dx / d) * Math.max(ahead, d + 2);
        this.tz = this.z + (dz / d) * Math.max(ahead, d + 2);
        continue;
      }
      // Across: the centre within the middle 60 %, the body inside the frame (a body too wide is centred).
      let lo = Math.max(-CENTRE - e.centre, -EDGE - e.left), hi = Math.min(CENTRE - e.centre, EDGE - e.right);
      let shift = lo > hi ? -(e.left + e.right) / 2 : lo > 0 ? lo : hi < 0 ? hi : 0;
      // Up and down: the body inside the frame (a flight, a plunge).
      lo = -EDGE - e.bottom;
      hi = EDGE - e.top;
      const lift = lo > hi ? -(e.bottom + e.top) / 2 : lo > 0 ? lo : hi < 0 ? hi : 0;
      if (Math.abs(shift) < 1e-4 && Math.abs(lift) < 1e-4) return;
      if (shift) {
        // Turn the look point about the camera so the car's place across the picture moves by `shift`.
        const turn = Math.max(-1.2, Math.min(1.2, Math.atan(e.centre * tanH) - Math.atan((e.centre + shift) * tanH)));
        const hx = this.tx - this.x, hz = this.tz - this.z, c = Math.cos(turn), sn = Math.sin(turn);
        const before = e.centre;
        this.tx = this.x + hx * c - hz * sn;
        this.tz = this.z + hx * sn + hz * c;
        if (Math.abs(this.frame(r.x, r.y + 0.6, r.z).x - (before + shift)) > Math.abs(shift)) {
          this.tx = this.x + hx * c + hz * sn;
          this.tz = this.z - hx * sn + hz * c;
        }
      }
      // Moving the car up the picture by `lift` lowers the look point by about that share of the view's height.
      if (lift) this.ty -= Math.max(-1, Math.min(1, lift)) * tanV * Math.hypot(this.tx - this.x, this.tz - this.z);
    }
  }
}
