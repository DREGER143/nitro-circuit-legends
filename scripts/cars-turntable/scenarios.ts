// Scripted race frames for the cars turntable: the views are driven without the simulation, so a picture shows
// exactly one moment (a steer, a drift tier, a boost, a hit) on every class.
import type { CarClass, Item, Phase, RaceEvent } from "../../src/seams/ids";
import type { BoostKind, CarsEvent, CarsFrame, CarsProjectile, CarsRacer, Quat, Vec3 } from "../../src/seams/cars";
import { carVariants } from "../../src/cars/specs";
import { driverSkin } from "../../src/cars/skins";

export const SCENARIOS = ["grid", "pack", "steer", "drift", "boost", "hit", "items", "jump", "finish", "podium", "brake", "kerb", "glide"] as const;
export type Scenario = (typeof SCENARIOS)[number];

export interface Setup {
  scenario: Scenario;
  /** One class for every racer, or `mix` (kart, regular, scifi by seat). */
  classes: CarClass | "mix";
  /** Variant of seat 0 (the others step through the class). */
  variant: number;
  grid: number;
  ghost?: boolean;
  item?: Item;
}

interface Pose { position: Vec3; heading: number; speed: number; lateral: number; accel: number }

const quat = (h: number, roll = 0): Quat => {
  // About Y by h, then a small roll about the car's Z.
  const cy = Math.cos(h / 2), sy = Math.sin(h / 2), cz = Math.cos(roll / 2), sz = Math.sin(roll / 2);
  return [sy * sz, sy * cz, cy * sz, cy * cz];
};

function classOf(setup: Setup, seat: number): CarClass {
  if (setup.classes !== "mix") return setup.classes;
  return (["kart", "regular", "scifi"] as const)[seat % 3];
}

function variantOf(setup: Setup, kind: CarClass, seat: number): string {
  const ids = carVariants(kind);
  return ids[(setup.variant + seat) % ids.length];
}

/** Position on a circle of radius R around the origin, travelling counter-clockwise from above (turning left). */
function onCircle(radius: number, angle: number, speed: number): Pose {
  // Counter-clockwise seen from above (+Y): position (R cos a, 0, -R sin a), travel direction (-sin a, 0, -cos a).
  const position: Vec3 = [radius * Math.cos(angle), 0, -radius * Math.sin(angle)];
  const heading = Math.atan2(-Math.sin(angle), -Math.cos(angle));
  return { position, heading, speed, lateral: (speed * speed) / radius, accel: 0 };
}

function straight(x: number, z: number, speed: number, accel = 0): Pose {
  return { position: [x, 0, z], heading: 0, speed, lateral: 0, accel };
}

interface Beat { at: number; type: RaceEvent; seat?: number; tier?: number; item?: Item; strength?: number; place?: number; other?: number }

/** Events of each scenario, by time in seconds. */
const BEATS: Record<Scenario, Beat[]> = {
  grid: [],
  podium: [],
  brake: [],
  kerb: [],
  glide: [{ at: 0.6, type: "jump" }, { at: 0.85, type: "glide" }, { at: 3.0, type: "landing", strength: 0.6 }],
  pack: [{ at: 2.2, type: "overtaken", seat: 0, other: 1 }],
  steer: [],
  drift: [
    { at: 0.5, type: "driftStart" },
    { at: 1.4, type: "driftTier", tier: 1 },
    { at: 2.3, type: "driftTier", tier: 2 },
    { at: 3.2, type: "driftTier", tier: 3 },
    { at: 4.0, type: "driftBurst", tier: 3 },
  ],
  boost: [{ at: 0.6, type: "boostPad" }, { at: 2.6, type: "driftBurst", tier: 2 }],
  hit: [{ at: 0.8, type: "itemHit", item: "rocket", strength: 1, other: 1 }, { at: 3.2, type: "wall", strength: 0.7 }, { at: 4.2, type: "bump", strength: 0.6, other: 1 }],
  items: [{ at: 0.5, type: "itemPickup", item: "rocket" }, { at: 1.2, type: "itemUse", item: "rocket" }, { at: 2.4, type: "itemUse", item: "mine" }, { at: 3.4, type: "shieldBlock", item: "rocket" }],
  jump: [{ at: 0.6, type: "jump" }, { at: 1.5, type: "landing", strength: 0.8 }],
  finish: [{ at: 0.3, type: "finish", seat: 0, place: 1 }, { at: 0.3, type: "finish", seat: 1, place: 2 }, { at: 0.3, type: "finish", seat: 2, place: 3 }, { at: 0.3, type: "finish", seat: 3, place: 6 }],
};

// Where the items scenario's mine and shockwave stay (seat 0's pose when they were dropped).
const mineAt: [number, number, number] = [0, 0, 0];
const shockAt: [number, number, number] = [0, 0, 0];

export function frameAt(setup: Setup, t: number, dt: number): CarsFrame {
  const racers: CarsRacer[] = [];
  const events: CarsEvent[] = [];
  const projectiles: CarsProjectile[] = [];
  const s = setup.scenario;
  let phase: Phase = "racing";
  for (let seat = 0; seat < setup.grid; seat++) {
    const kind = classOf(setup, seat);
    let pose: Pose;
    let steer = 0;
    let throttle = 1;
    let brake = 0;
    let drift: CarsRacer["drift"] = { dir: 0, tier: 0, charge: 0 };
    let boost: { level: number; kind: BoostKind | null } = { level: 0, kind: null };
    let spin = 0;
    let stun: CarsRacer["stun"] = null;
    let airborne = false;
    let heightOffset = 0;
    let headingOffset = 0;
    let finished = false;
    let item: Item | null = null;
    let shield = false;
    const lane = seat % 2 === 0 ? 1.9 : -1.9;
    const row = Math.floor(seat / 2);
    if (s === "grid") {
      phase = "countdown";
      pose = straight(lane, -row * 7, 0);
      throttle = 0;
    } else if (s === "podium") {
      phase = "podium";
      pose = straight(lane, -row * 7, 0);
      throttle = 0;
      finished = true;
    } else if (s === "brake") {
      // Full speed, then hard on the brakes at 1 s: the nose dives, the lamps light.
      const v = t < 1 ? 24 : Math.max(0, 24 - (t - 1) * 14);
      pose = straight(lane * 2.4 * (seat > 0 ? 1 : 0), -row * 9 + (t < 1 ? 24 * t : 24 + 24 * (t - 1) - 7 * (t - 1) * (t - 1)), v, t < 1 ? 0 : -14);
      throttle = t < 1 ? 1 : 0;
      brake = t < 1 ? 0 : 1;
    } else if (s === "kerb") {
      pose = straight(lane * 2.4 * (seat > 0 ? 1 : 0), -row * 9 + t * 16, 16);
      steer = 0.15;
    } else if (s === "finish") {
      phase = "finished";
      pose = straight(lane * 1.6, -row * 8, 0);
      throttle = 0;
      finished = seat < 4;
    } else if (s === "pack") {
      // The pack on a wide left-hand bend, seat 0 at the back so the camera sees every racer ahead.
      const speed = 22;
      const angle = 0.4 + (speed / 60) * t + seat * 0.05;
      pose = onCircle(60 + (seat % 3) * 3.2, angle, speed);
      steer = 0.35 + Math.sin(t * 1.3 + seat) * 0.12;
    } else if (s === "steer") {
      pose = straight(lane * 2.4 * (seat > 0 ? 1 : 0), -row * 9 + t * 3, 3);
      steer = Math.sin(t * 1.6);
      // The load a real corner would put on the body at this steer (the car itself stays on its line).
      pose.lateral = steer * 9;
    } else {
      const speed = s === "boost" ? 26 : 18;
      const angle = (speed / 26) * t + seat * 0.33;
      pose = onCircle(26 + (seat % 2) * 4, angle, speed);
      steer = 0.55;
    }
    if (seat === 0 || s === "drift") {
      for (const beat of BEATS[s]) {
        const who = beat.seat ?? 0;
        if (who !== seat) continue;
        if (beat.at > t - dt && beat.at <= t) {
          events.push({
            type: beat.type, seat, at: pose.position,
            ...(beat.tier !== undefined ? { tier: beat.tier } : {}),
            ...(beat.item ? { item: s === "hit" && beat.type === "itemHit" && setup.item ? setup.item : beat.item } : {}),
            ...(beat.strength !== undefined ? { strength: beat.strength } : {}),
            ...(beat.place !== undefined ? { place: beat.place } : {}),
            ...(beat.other !== undefined ? { other: beat.other } : {}),
          });
        }
      }
      if (s === "drift" && t > 0.5 && t < 4.0) {
        const tier = t > 3.2 ? 3 : t > 2.3 ? 2 : t > 1.4 ? 1 : 0;
        drift = { dir: 1, tier, charge: Math.min(1, ((t - 0.5) % 0.9) / 0.9) };
        headingOffset = 0.42;
        steer = 0.8;
      }
      if (s === "drift" && t >= 4.0) boost = { level: Math.max(0, 1 - (t - 4) / 1.4), kind: "drift" };
      if (s === "boost") {
        if (t > 0.6 && t < 2.0) boost = { level: 1 - (t - 0.6) / 1.6, kind: "pad" };
        if (t > 2.6 && t < 3.8) boost = { level: 1 - (t - 2.6) / 1.4, kind: "drift" };
      }
      if (s === "hit" && t > 0.8 && t < 2.0) {
        stun = "spin";
        spin = 1 - (t - 0.8) / 1.2;
        headingOffset = (1 - spin) * Math.PI * 2;
        throttle = 0;
      }
      if (s === "items") {
        if (t <= 2.4) { const p = onCircle(26, (18 / 26) * 2.4, 18).position; mineAt[0] = p[0]; mineAt[2] = p[2]; }
        if (t <= 3.6) { const p = onCircle(26, (18 / 26) * 3.6, 18).position; shockAt[0] = p[0] + 3; shockAt[2] = p[2]; }
        item = t > 0.5 && t < 1.2 ? "rocket" : t > 1.6 && t < 2.4 ? "mine" : null;
        shield = t > 3.0 && t < 4.4;
        // A rocket ahead of the car (it flies faster than the car), a mine dropped behind, a shockwave beside.
        if (t > 1.2 && t < 2.4) {
          const fwd = 8 + (t - 1.2) * 22;
          projectiles.push({ id: 1, kind: "rocket", owner: 0, position: [pose.position[0] + Math.sin(pose.heading) * fwd, 0.7, pose.position[2] + Math.cos(pose.heading) * fwd], heading: pose.heading, age: t - 1.2, radius: 0 });
        }
        if (t > 2.4) projectiles.push({ id: 2, kind: "mine", owner: 0, position: [mineAt[0], 0, mineAt[2]], heading: 0, age: t - 2.4, radius: 0 });
        if (t > 3.6 && t < 4.4) projectiles.push({ id: 3, kind: "shockwave", owner: 0, position: [shockAt[0], 0, shockAt[2]], heading: 0, age: t - 3.6, radius: (t - 3.6) * 12 });
      }
      if (s === "glide") {
        // Off a lip at 0.6 s, up to 3 m, then a long held glide down to a landing at 3 s.
        if (t > 0.6 && t < 3.0) {
          airborne = true;
          heightOffset = t < 1.0 ? 3 * Math.sin(((t - 0.6) / 0.4) * Math.PI / 2) : 3 * (1 - Math.pow((t - 1.0) / 2.0, 1.6));
          steer = Math.sin(t * 2.2) * 0.6;
        }
      }
      if (s === "jump") {
        if (t > 0.6 && t < 1.5) {
          airborne = true;
          const u = (t - 0.6) / 0.9;
          heightOffset = 4 * 1.6 * u * (1 - u);
        }
      }
    }
    const h = pose.heading + headingOffset;
    const fx = Math.sin(pose.heading), fz = Math.cos(pose.heading);
    racers.push({
      seat,
      class: kind,
      variant: variantOf(setup, kind, seat),
      skin: driverSkin(seat),
      person: seat === 0,
      position: [pose.position[0], pose.position[1] + heightOffset, pose.position[2]],
      rotation: quat(h),
      velocity: [fx * pose.speed, 0, fz * pose.speed],
      speed: pose.speed,
      speedNorm: pose.speed / 26,
      accel: pose.accel + (boost.level > 0 ? 6 * boost.level : 0),
      lateral: pose.lateral,
      steer,
      throttle,
      brake,
      surface: airborne ? "air" : s === "kerb" && seat === 0 && t % 2 > 0.6 ? "kerb" : "road",
      airborne,
      air: airborne ? t - 0.6 : 0,
      gliding: airborne && kind === "scifi" && s === "glide" && t > 0.85,
      drift,
      boost,
      draft: s === "pack" && seat === 0 ? Math.max(0, Math.sin(t * 1.4)) : 0,
      nitro: 0,
      item,
      shield,
      stun,
      spin,
      stunLength: stun ? 1.2 : 0,
      recovering: false,
      near: -1,
      place: seat + 1,
      lap: 2,
      finished,
      danger: false,
      out: false,
      outFor: 0,
      present: true,
    });
  }
  // A ghost beside seat 0 (?ghost=1): the same car 3 m to its left and a little ahead.
  const ghosts = setup.ghost && racers[0] ? [{ ...racers[0], position: [racers[0].position[0] + 3 * Math.cos(Math.atan2(racers[0].velocity[0], racers[0].velocity[2])), racers[0].position[1], racers[0].position[2] - 3 * Math.sin(Math.atan2(racers[0].velocity[0], racers[0].velocity[2])) + 1] as Vec3 }] : [];
  return { phase, time: t, countdown: phase === "countdown" ? 3 : 0, laps: 3, paused: false, racers, events, local: [0], projectiles, ghosts };
}
