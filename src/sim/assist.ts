// Touch players' edge assist: where the car will be in half a second, if that is within a metre and a half of a
// barrier, the steering is nudged away from it. A thumb steering into the barrier on purpose keeps a third of its say
// back after a moment; a thumb steering away is never fought. No help in a drift (the slide is the player's).
import type { Car, Controls } from './car';
import type { RaceTrack } from './track';

const LOOK = 0.5;
const MARGIN = 1.5;
const RAMP = 1.8;

export function edgeAssist(c: Car, inp: Controls, out: Controls, track?: RaceTrack): Controls {
  Object.assign(out, inp);
  if (inp.assist === 'guide' && track) return guide(c, inp, out, track);
  if (c.driftDir !== 0 || c.fwd < 6) return out;
  const w = c.where;
  // Velocity across the track (+ right of travel).
  const across = c.vx * -w.tz + c.vz * w.tx;
  const o = w.offset + across * LOOK;
  const half = c.h.halfWidth;
  const right = o + half - (w.wallRight - MARGIN);
  const left = -o + half - (w.wallLeft - MARGIN);
  let push = 0;
  if (right > 0) push = -Math.min(1, right / RAMP);
  else if (left > 0) push = Math.min(1, left / RAMP);
  if (push === 0) return out;
  // A thumb pushing into the barrier keeps more of its say.
  const insist = Math.sign(inp.steer) === -Math.sign(push) ? Math.abs(inp.steer) : 0;
  const share = 0.75 * (1 - 0.6 * insist);
  out.steer = Math.max(-1, Math.min(1, inp.steer + push * share));
  return out;
}

// The stay-on-track guide (switch `assist`): where the car will be over the next 0.6 s on its present path (the road
// bending away under it included, looked at in four steps, so a path that swings out and back counts, and the barrier
// where the car will be, so one closing in ahead counts); only if that is past the road's edge or onto a barrier does
// it ease the wheel back and the throttle off, coming in and going out over about a tenth of a second (never a snap of
// the wheel). It steps aside for what a player does on purpose: a drift, a brake or a lift (the player is already
// correcting), a jump, a side ramp or a pad at the road's edge on the way; never when the car is already off the road
// and a barrier is in its path. A player steering away from the edge is never fought. Its authority follows the
// person's assist level (`learnDriver`): full at 0.9 and above, none at 0.1 and below.
const GUIDE_LOOK = 0.6;
const GUIDE_EASE = 0.1;
const STEP = 1 / 120;
const SAMPLES = 4;
/** How much sooner (m) the guide starts its return when the player is not steering. */
const HANDS_OFF = 2;
function guide(c: Car, inp: Controls, out: Controls, track: RaceTrack): Controls {
  const w = c.where, v = c.fwd;
  // A jump lip within the look: the car will fly and cannot steer there, so look past the flight (0.7 s more) and
  // straighten it before it leaves the ground.
  // Crossing the road fast (a swing of more than 8 m/s sideways): a slow reaction cannot catch it, look a little
  // further (up to 0.9 s) so the easing starts before the edge comes.
  const across = c.vx * -w.tz + c.vz * w.tx;
  const crossing = Math.abs(across);
  const lipNear = lipWithin(track, w.s, v * GUIDE_LOOK);
  const look = GUIDE_LOOK + (lipNear && crossing > 5 ? 0.7 : Math.min(0.3, Math.max(0, crossing - 8) * 0.05));
  // The path's own turning (rad/s): how fast the direction of travel (not the nose: a craft slides) is changing.
  const travel = Math.atan2(-c.vx, -c.vz);
  let pathTurn = (travel - c.guideTravel) / STEP;
  pathTurn = Math.atan2(Math.sin(pathTurn * STEP), Math.cos(pathTurn * STEP)) / STEP;
  c.guideTravel = travel;
  const authority = Math.max(0, Math.min(1, (c.assistLevel - 0.1) / 0.8));
  // Hands off the wheel for half a second (the player supplies no steer): the guide keeps the car on the asphalt,
  // starting its return 2 m sooner, so the car comes back before it leaves rather than after.
  c.guideHands = Math.abs(inp.steer) < 0.05 ? c.guideHands + STEP : 0;
  const margin = c.guideHands > 0.5 ? HANDS_OFF : 0;
  let target = 0, o = 0, over = -Infinity, toWall = false;
  if (authority > 0 && !c.airborne && c.stun === null && v >= 6) {
    // Road curving left (+) leaves a straight-running car to its right (+ offset), by k d^2 / 2, less the car's own
    // turning (a car turning with the road stays on its line, one turning tighter heads for the inside edge).
    const bend = pathTurn / Math.max(5, v), half = c.h.halfWidth;
    for (let i = 1; i <= SAMPLES; i++) {
      const t = look * i / SAMPLES, d = v * t;
      const at = sideAt(track, w.s + d);
      const oi = w.offset + across * t + (track.curvature(w.s + d * 0.5) - bend) * d * d * 0.5;
      // Leaving the road: the outer wheels past the asphalt's edge, or the body within 0.6 m of the barrier there.
      const wall = Math.abs(oi) + half - ((oi < 0 ? at.left : at.right) - 0.6);
      const past = Math.max(Math.abs(oi) + half - at.half + margin, wall);
      if (wall > 0) toWall = true;
      if (past > over) { over = past; o = oi; }
    }
    // Already off the road with a barrier in the path: nothing the player does on purpose stands the guide down.
    const rescue = w.surface === 'rough' && toWall;
    const aside = !rescue && (c.driftDir !== 0 || inp.brake > 0 || inp.throttle < 0.5);
    // Half a metre of grace: a driver on the racing line at the edge (kerbs) is never nudged.
    if (!aside && over > 0.5 && (rescue || !meant(track, w.s, v * look, o))) target = authority * Math.min(1, (over - 0.5) / RAMP);
  }
  c.guideEase += (target - c.guideEase) * (1 - Math.exp(-STEP / GUIDE_EASE));
  // Below a twentieth the guide is silent (no hair's-breadth corrections); above, its share grows from zero.
  const ease = (c.guideEase - 0.05) / 0.95;
  if (ease <= 0 || o === 0) return out;
  const push = -Math.sign(o) * ease;
  const insist = Math.sign(inp.steer) === -Math.sign(push) ? Math.abs(inp.steer) : 0;
  out.steer = Math.max(-1, Math.min(1, inp.steer + push * 0.8 * (1 - 0.5 * insist)));
  // Still wide with the wheel turned in: ease the throttle off, and brake a little only when far over at speed.
  const lift = Math.max(0, Math.min(1, (over - 0.3) / 1.2)) * ease;
  out.throttle = Math.min(out.throttle, 1 - 0.85 * lift);
  if (v > c.h.top * 0.55) out.brake = Math.max(out.brake, 0.35 * Math.max(0, Math.min(1, (over - 3) / 2)) * ease);
  // Sliding sideways onto a lip: off the throttle and a touch of brake, so the flight is short and lands on the road.
  if (lipNear && crossing > 8) {
    out.throttle = Math.min(out.throttle, 1 - ease);
    out.brake = Math.max(out.brake, 0.5 * ease);
  }
  return out;
}

// The assist level: how much the guide helps this person, between 0 and 1. It starts at 1 for a person's first race
// in a session and carries over between races (the game keeps it). Two kinds of evidence build up: driving done on
// purpose (a brake or a lift going into a bend, a drift held to a boost and let go)
// and signs of a driver who is lost (off the road for more than a moment, a barrier, a rescue). The level is the lost
// share of the last few pieces of evidence (`memory`), so a driver who does both settles in between instead of
// swinging; it follows that share down over a few seconds (`settle`) and back up within half a second (`rise`).
export const LEARN = {
  /** Per brake or lift into a bend (at most one a second). */
  brake: 0.25,
  /** Per drift boost, times its tier, once the car has stayed on the road and off the barriers for 1.5 s after it. */
  drift: 0.2,
  /** Per second off the road, after the first 0.4 s. */
  off: 0.5,
  wall: 0.35,
  rescue: 0.5,
  /** Lost evidence assumed before any: a first race starts at 1, and a driver with no lost sign tends to it over 0. */
  prior: 0.03,
  /** How much evidence is remembered (older evidence fades in proportion as new comes in). */
  memory: 3,
  /** A carried level stands for this much evidence in the next race. */
  carried: 1.5,
  settle: 2.5,
  rise: 0.5,
};

/** A person's level at the start of a race: carried from their last race in the session, or 1 for a first race. */
export function seedLevel(c: Car, carried?: number) {
  const l = carried ?? 1;
  c.assistLevel = l;
  c.guideLost = carried === undefined ? 0 : l * LEARN.carried;
  c.guideSkill = carried === undefined ? 0 : (1 - l) * LEARN.carried;
}

function evidence(c: Car, lost: number, skill: number) {
  c.guideLost += lost;
  c.guideSkill += skill;
  const total = c.guideLost + c.guideSkill;
  if (total > LEARN.memory) {
    c.guideLost *= LEARN.memory / total;
    c.guideSkill *= LEARN.memory / total;
  }
}

/** One step of a person's driving (the race calls it while racing, the `assist` switch on). */
export function learnDriver(c: Car, inp: Controls, track: RaceTrack, dt: number, time: number) {
  const w = c.where, v = c.fwd, h = c.h;
  // Spun or knocked by an item or a hazard: what follows for two seconds is not the driver's doing (a rival's bump:
  // `noteDriver`).
  if (c.stun !== null) c.guideCalm = time + 2;
  if (!c.airborne && c.recover <= 0) {
    const off = w.surface === 'rough';
    c.guideOff = off ? c.guideOff + dt : 0;
    if (c.guideOff > 0.4 && time > c.guideCalm) evidence(c, LEARN.off * dt, 0);
    // A drift boost counts once the car has kept the road for 1.5 s after it (one that ends off the road does not).
    if (c.guideOff > 0.2) c.guideDrift = 0;
    if (c.guideDrift > 0 && time - c.guideDriftAt > 1.5) {
      evidence(c, 0, c.guideDrift);
      c.guideDrift = 0;
    }
    if (!off && (inp.brake > 0 || inp.throttle < 0.5) && v > h.top * 0.4 && time - c.guideBrake > 1) {
      // A bend ahead (within 1.5 s) tighter than half of what the car turns at this speed.
      let need = 0;
      for (let a = 5; a <= v * 1.5; a += 5) need = Math.max(need, Math.abs(track.curvature(w.s + a)));
      if (v * need > 0.5 * (h.turnLow + (h.turnTop - h.turnLow) * Math.min(1, v / h.top))) {
        evidence(c, 0, LEARN.brake);
        c.guideBrake = time;
      }
    }
  }
  // Help comes back faster than it goes: a level rising follows within `rise` seconds, a falling one over `settle`.
  const share = (c.guideLost + LEARN.prior) / (c.guideLost + c.guideSkill + LEARN.prior);
  c.assistLevel += (share - c.assistLevel) * (1 - Math.exp(-dt / (share > c.assistLevel ? LEARN.rise : LEARN.settle)));
}

/** A moment of a person's race that tells how they drive: a drift boost (its tier), a barrier, a rescue; or that
 * the next moments are not their doing: a rival's bump (1.5 s). */
export function noteDriver(c: Car, kind: 'wall' | 'driftBurst' | 'recover' | 'bump', time: number, tier = 0) {
  if (kind === 'bump') {
    c.guideCalm = Math.max(c.guideCalm, time + 1.5);
    return;
  }
  if (kind === 'driftBurst') {
    c.guideDrift += LEARN.drift * tier;
    c.guideDriftAt = time;
    return;
  }
  c.guideDrift = 0;
  if (time > c.guideCalm) evidence(c, kind === 'wall' ? LEARN.wall : LEARN.rescue, 0);
}

/** The road's half width and the barriers' distances from the centre line at s (the drawn outline, interpolated). */
const side = { half: 0, left: 0, right: 0 };
function sideAt(track: RaceTrack, s: number) {
  const n = track.outline.length;
  const f = ((((s % track.length) + track.length) % track.length) / track.length) * n;
  const i = Math.floor(f) % n, j = (i + 1) % n, u = f - Math.floor(f);
  const a = track.outline[i], b = track.outline[j];
  side.half = a[3] + (b[3] - a[3]) * u;
  side.left = a[4] + (b[4] - a[4]) * u;
  side.right = a[5] + (b[5] - a[5]) * u;
  return side;
}

function lipWithin(track: RaceTrack, s: number, reach: number) {
  for (const l of track.lips) {
    let a = l.s - s;
    if (a < -track.length / 2) a += track.length;
    if (a >= 0 && a <= reach) return true;
  }
  return false;
}

/** A side ramp or a boost pad at the road's edge on the way (within the look), on the side the car is heading: the
 * player means to go there. */
function meant(track: RaceTrack, s: number, d: number, o: number) {
  for (const l of track.lips) {
    if (l.from < -50) continue;
    let a = l.s - s;
    if (a < -track.length / 2) a += track.length;
    if (a >= -5 && a <= d + 10 && o >= l.from - 2 && o <= l.to + 2) return true;
  }
  for (const p of track.pads) {
    let a = p.s - s;
    if (a < -track.length / 2) a += track.length;
    if (a >= -p.length && a <= d + 10 && Math.abs(o - p.offset) <= p.halfWidth + 2) return true;
  }
  return false;
}
