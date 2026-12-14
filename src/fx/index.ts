// Race effects: drift smoke and charge sparks by tier, burst and boost flames, speed lines, impacts, dust, hover
// mist, shields, dizzy stars and finish confetti. Three draws for all of it: a smoke batch, a line batch (both
// blended, the set's `unlitAlpha`) and a glow batch (the set's `unlit`, colours above 1 glow under the tone mapping).
import { Camera, Color, Group, IcosahedronGeometry, Mesh, Object3D, Quaternion, Vector3, type Material, type MeshBasicMaterial } from "three";
import type { CarsEvent, CarsFrame, CarsRacer, Fx, FxDeps } from "../seams/cars";
import { OUT_SHOW, seatColor } from "../seams/cars";
import type { Environment } from "../seams/ids";
import { carSpec } from "../cars/specs";
import { ARG as A, QuadBatch } from "./batch";
import { paintGeometry } from "../kit3d/materials";
import { createItemView } from "./items";
import { SkidMarks } from "./skids";

/**
 * The drift ladder: a charging ember, then aqua, gold and violet. Sparkdrift GP's third tier is white-hot; ours is
 * violet so it never reads as tyre smoke. Linear RGB, a little above 1 so it glows under the tone mapping.
 */
export const TIER_COLORS: readonly (readonly [number, number, number])[] = [
  [1.15, 0.42, 0.12],
  [0.3, 1.2, 1.75],
  [1.75, 1.0, 0.16],
  [1.45, 0.45, 1.9],
];
/** Boost flame hues by source (outer flame; the core is always a hot yellow-white). */
/** The tier colours with their brightest channel held at 1.3, so trails, glows and sparks keep their hue under the
 * tone mapping (aqua, gold and violet read at a glance instead of washing to white). */
const TIER_SAT = TIER_COLORS.map(c => { const k = 1.3 / Math.max(c[0], c[1], c[2]); return [c[0] * k, c[1] * k, c[2] * k] as const; });
const FLAME_HUE: Record<string, readonly [number, number, number]> = {
  start: [1.7, 0.55, 0.08], pad: [1.75, 0.62, 0.1], drift: [1.75, 0.6, 0.08], item: [1.7, 0.7, 0.12],
  nitro: [0.35, 0.95, 1.8], slipstream: [0.7, 1.3, 1.6], recover: [1.2, 1.2, 1.2],
};

const KICK = 0.5;
/** Drift light trail: points kept per tyre, seconds between points, seconds a point lasts. */
const TRAIL_N = 6, TRAIL_STEP = 0.025, TRAIL_LIFE = 0.13;
/** Seconds a shield block's flare lasts, and its sparks' colour. */
const BLOCK = 0.55;
const BLOCK_SPARK = [0.5, 1.5, 1.9] as const;
const AXES = new Float64Array(6);
const EYE = new Float64Array(3);
/** Loads the camera's right and up into the shape arguments. */
function setAxes(): void {
  A[11] = AXES[0]; A[12] = AXES[1]; A[13] = AXES[2]; A[14] = AXES[3]; A[15] = AXES[4]; A[16] = AXES[5];
}
/** Loads the eye into the streak's arguments. */
function setEye(): void {
  A[11] = EYE[0]; A[12] = EYE[1]; A[13] = EYE[2];
}
/** Seat colours parsed once (a colour string parsed per frame allocates). */
const SEAT_RGB = Array.from({ length: 8 }, (_, i) => new Color(seatColor(i)));
const NO_RACERS: readonly CarsRacer[] = [];
const NO_SHOTS: CarsFrame["projectiles"] = [];
const MIST = [0.6, 0.85, 1.0] as const, DIRT = [0.72, 0.62, 0.48] as const, TYRE = [0.92, 0.92, 0.94] as const;
const SIDES = [1, -1] as const;
const LAMP_ARMED = [1.9, 0.3, 0.2] as const, LAMP_ARMING = [1.8, 1.1, 0.2] as const;
const SMOKE = 0, SPARK = 1, EMBER = 2, CONFETTI = 3, FLASH = 4, DUST = 5, STAR = 6;
/** A drift's tyre wisp: a small puff that only shrinks, so the slide reads as light, not as blocks of smoke. */
const WISP = 7;
/** Knockout laps: the warning's red, and the knocked-out engine's smoke. */
const WARN = [1.9, 0.28, 0.22] as const, BLOWN = [0.24, 0.23, 0.23] as const;
/** A shockwave's mark on each car it hits: its colour and how long the electric ring crackles. */
const ZAP = [0.45, 1.5, 1.95] as const, ZAP_TIME = 0.9;
/** A hazard hit's burst by the track's environment: what flies (kind, colour), how much, how fast, how high. */
const HAZARD_BURST: Record<Environment | "any", readonly { kind: number; rgb: readonly number[]; n: number; speed: number; up: number; life: number; size: number }[]> = {
  // Tyres and cones knocked about: dark rubber chunks, orange and white cone bits, a little dust.
  circuit: [
    { kind: FLASH, rgb: [1.8, 1.7, 1.5], n: 1, speed: 0, up: 0, life: 0.14, size: 0.5 },
    { kind: EMBER, rgb: [0.1, 0.1, 0.11], n: 9, speed: 5, up: 5.5, life: 1.0, size: 0.2 },
    { kind: EMBER, rgb: [1.6, 0.48, 0.08], n: 9, speed: 5.5, up: 6, life: 1.0, size: 0.16 },
    { kind: EMBER, rgb: [1.4, 1.4, 1.35], n: 5, speed: 5, up: 5.5, life: 0.9, size: 0.1 },
    { kind: DUST, rgb: [0.8, 0.78, 0.74], n: 4, speed: 2, up: 0.8, life: 0.7, size: 0.22 },
  ],
  // A burst of snow: powder that hangs, and flakes that drift down.
  alpine: [
    { kind: DUST, rgb: [0.96, 0.98, 1.0], n: 12, speed: 3.5, up: 1.6, life: 1.0, size: 0.3 },
    { kind: CONFETTI, rgb: [1.35, 1.4, 1.45], n: 22, speed: 3, up: 5, life: 1.6, size: 0.06 },
  ],
  // Embers flung up from the ground, with dark smoke.
  volcano: [
    { kind: EMBER, rgb: [1.95, 0.62, 0.12], n: 26, speed: 4.5, up: 6.5, life: 0.9, size: 0.06 },
    { kind: SPARK, rgb: [1.9, 1.1, 0.3], n: 12, speed: 6, up: 4, life: 0.4, size: 0.03 },
    { kind: SMOKE, rgb: [0.22, 0.2, 0.2], n: 6, speed: 1.5, up: 1.2, life: 1.1, size: 0.3 },
  ],
  // Spray off the water's edge.
  coast: [
    { kind: DUST, rgb: [0.85, 0.94, 1.0], n: 10, speed: 3, up: 2, life: 0.8, size: 0.25 },
    { kind: CONFETTI, rgb: [0.9, 1.3, 1.5], n: 16, speed: 3.5, up: 5, life: 1.0, size: 0.05 },
  ],
  // Red dust and rock chips.
  canyon: [
    { kind: DUST, rgb: [0.82, 0.62, 0.45], n: 10, speed: 3, up: 1, life: 0.9, size: 0.28 },
    { kind: EMBER, rgb: [0.42, 0.28, 0.2], n: 10, speed: 5, up: 4.5, life: 0.8, size: 0.09 },
  ],
  // Electric: cyan sparks and a magenta pop.
  neon: [
    { kind: SPARK, rgb: [0.4, 1.6, 1.95], n: 26, speed: 7, up: 3, life: 0.45, size: 0.035 },
    { kind: FLASH, rgb: [1.8, 0.5, 1.7], n: 1, speed: 0, up: 0, life: 0.18, size: 0.5 },
  ],
  any: [
    { kind: DUST, rgb: [0.8, 0.78, 0.74], n: 8, speed: 3, up: 1, life: 0.8, size: 0.26 },
    { kind: EMBER, rgb: [0.3, 0.3, 0.32], n: 10, speed: 5, up: 4.5, life: 0.8, size: 0.09 },
  ],
};

const _p = new Vector3();
const _q = new Quaternion();
const _f = new Vector3();
const _r = new Vector3();
const _u = new Vector3();
const _eye = new Vector3();
const _right = new Vector3();
const _up = new Vector3();
const _back = new Vector3();
const _t = new Vector3();
const _h = new Vector3();
const _c = new Color();
const HUE = [0, 0, 0];

interface Particles {
  n: number;
  kind: Uint8Array;
  pos: Float32Array;
  vel: Float32Array;
  life: Float32Array;
  max: Float32Array;
  size: Float32Array;
  rgb: Float32Array;
  spin: Float32Array;
  /** The road's height under where it was born: sparks, embers and flakes bounce there, not at a fixed height. */
  floor: Float32Array;
}

function particles(capacity: number): Particles {
  return {
    n: 0, kind: new Uint8Array(capacity), pos: new Float32Array(capacity * 3), vel: new Float32Array(capacity * 3),
    life: new Float32Array(capacity), max: new Float32Array(capacity), size: new Float32Array(capacity),
    rgb: new Float32Array(capacity * 3), spin: new Float32Array(capacity), floor: new Float32Array(capacity),
  };
}

interface Feel { shake: number; flash: string | null; flashLevel: number }

export function createFx(deps: FxDeps): Fx {
  const mobile = deps.tier === "mobile";
  const capacity = mobile ? 700 : 1600;
  const object = new Group();
  object.name = "race-fx";
  deps.parent.add(object);
  // The effects own their materials: copies of the set's blended and unlit ones (same shaders), disposed with the
  // effects, never kept in the set's list.
  const owned: Material[] = [];
  const haze = (hex: number, opacity: number): MeshBasicMaterial => {
    const m = deps.materials.unlitAlpha.clone();
    m.color.setHex(hex);
    m.opacity = opacity;
    owned.push(m);
    return m;
  };
  const smokeMaterial = haze(0xffffff, 0.55);
  const lineMaterial = haze(0xffffff, 0.42);
  const glowMaterial = deps.materials.unlit.clone();
  owned.push(glowMaterial);
  const smoke = new QuadBatch(capacity, smokeMaterial, "fx-smoke");
  // Room for every ground glow at once (36 quads each: headlamp pools, craft glows, boost washes, the drift glows at
  // the tyres, rings), and for the glows over a full particle budget.
  const lines = new QuadBatch(mobile ? 900 : 1600, lineMaterial, "fx-lines");
  const glow = new QuadBatch(capacity + 1200, glowMaterial, "fx-glow");
  object.add(smoke.mesh, lines.mesh, glow.mesh);
  const P = particles(capacity);
  // Items switched off: no item view, no meshes, no per-frame scan of the racers.
  const items = deps.loader && deps.items !== false ? createItemView({ parent: object, loader: deps.loader, tier: deps.tier, cars: deps.cars }) : null;
  // Drift marks for the race: one ring buffer, one draw, on a copy of the set's blended material.
  // Two overlapping layers per segment (a band and its core): the core reads about as dark as one 0.62 layer did,
  // the band's edge is fainter.
  const skidMaterial = haze(0x2a2a2e, 0.42);
  // Drawn over the road even where its mesh sits a little above the simulation's surface (a render state, not a
  // shader option).
  skidMaterial.polygonOffset = true;
  skidMaterial.polygonOffsetFactor = -2;
  skidMaterial.polygonOffsetUnits = -4;
  const skids = new SkidMarks(mobile ? 1600 : 4000, skidMaterial, deps.cars);
  object.add(skids.mesh);
  // Shield bubbles: one sphere per seat on its own copy of the blended material (its opacity flares), all hidden
  // until a shield is up; the first one is made now so it can be warmed up.
  const bubbleGeometry = paintGeometry(new IcosahedronGeometry(1, 2), 0xffffff);
  const bubbles: Mesh[] = [];
  function bubbleOf(seat: number): Mesh {
    let b = bubbles[seat % 16];
    if (!b) {
      b = bubbles[seat % 16] = new Mesh(bubbleGeometry, haze(0x9fe9ff, 0.16));
      b.name = "fx-shield";
      b.renderOrder = 4;
      b.frustumCulled = false;
      b.visible = false;
      object.add(b);
    }
    return b;
  }
  bubbleOf(0);
  let seed = 1;
  /** The road's height for the particles being spawned (set by each caller from its car or moment). */
  let ground = 0;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  let last: CarsFrame | null = null;
  let environment: Environment | "any" = "any";
  /** Each seat's knockout clock last frame, to puff the car away once as it leaves. */
  const outSeen = new Float64Array(16);
  /** 0 by day, the headlamp pools' strength at dusk and night. */
  let lamps = 0;
  const bySeat = new Map<number, CarsRacer>();
  let time = 0;
  const feels = new Map<number, Feel & { decay: number }>();
  const emitClock = new Map<number, number>();
  const lineSeeds = Array.from({ length: 40 }, () => ({ a: rand() * Math.PI * 2, r: 2.2 + rand() * 4.5, z: rand() }));

  function spawn(kind: number, at: Vector3, vx: number, vy: number, vz: number, life: number, size: number, r: number, g: number, b: number): void {
    let i = P.n;
    if (i >= capacity) {
      // Replace the oldest-looking particle rather than drop a fresh moment.
      i = Math.floor(rand() * capacity);
    } else P.n++;
    P.kind[i] = kind;
    P.pos[i * 3] = at.x; P.pos[i * 3 + 1] = at.y; P.pos[i * 3 + 2] = at.z;
    P.vel[i * 3] = vx; P.vel[i * 3 + 1] = vy; P.vel[i * 3 + 2] = vz;
    P.life[i] = life; P.max[i] = life; P.size[i] = size;
    P.rgb[i * 3] = r; P.rgb[i * 3 + 1] = g; P.rgb[i * 3 + 2] = b;
    P.spin[i] = rand() * Math.PI * 2;
    P.floor[i] = ground + 0.02;
  }

  function feel(seat: number, shake: number, flash: string | null, level: number): void {
    const f = feels.get(seat) ?? { shake: 0, flash: null, flashLevel: 0, decay: 0 };
    f.shake = Math.max(f.shake, shake);
    if (flash && level >= f.flashLevel) { f.flash = flash; f.flashLevel = level; }
    feels.set(seat, f);
  }

  /** A boost's first half second: flames grow, the core burns white, a ring of the boost's colour runs over the ground. */
  const kicks = new Map<number, { t: number; tier: number; hue: readonly number[] }>();
  const rings: { seat: number; age: number; hue: readonly number[]; tier: number }[] = [];
  const blocks = new Map<number, number>();
  const zaps = new Map<number, number>();
  const ageZap = (t: number, seat: number): void => { if (t - stepDt <= 0) zaps.delete(seat); else zaps.set(seat, t - stepDt); };
  const ageBlock = (t: number, seat: number): void => { if (t - stepDt <= 0) blocks.delete(seat); else blocks.set(seat, t - stepDt); };
  let stepDt = 0;
  const ageKick = (k: { t: number }, seat: number): void => { k.t -= stepDt; if (k.t <= 0) kicks.delete(seat); };
  /** The tier of each seat's last burst: its plume stays that size for the boost's length. */
  const burstTier = new Uint8Array(16);
  function kick(seat: number, tier: number, hue: readonly number[]): void {
    burstTier[seat % 16] = tier;
    kicks.set(seat, { t: KICK, tier, hue });
    rings.push({ seat, age: 0, hue, tier });
    if (rings.length > 16) rings.shift();
  }

  /** Drift light trails: per seat and rear tyre, the last TRAIL_N points (x, y, z, time, tier), newest at the head. */
  const trail = new Float32Array(16 * 2 * TRAIL_N * 5);
  const trailHead = new Uint8Array(32);
  const trailLast = new Float64Array(32);
  /** Seconds left of each seat's tier pop (the tyre glows swell when a tier is reached). */
  const tierPop = new Float32Array(16);
  function sampleTrail(seat: number, tyre: number, x: number, y: number, z: number, tier: number): void {
    const ti = (seat % 16) * 2 + tyre;
    if (time - trailLast[ti] < TRAIL_STEP) return;
    trailLast[ti] = time;
    const h = (trailHead[ti] = (trailHead[ti] + 1) % TRAIL_N);
    const o = (ti * TRAIL_N + h) * 5;
    trail[o] = x; trail[o + 1] = y; trail[o + 2] = z; trail[o + 3] = time; trail[o + 4] = tier;
  }

  /** The car's forward axis into `_f` (from its root). */
  function root4(seat: number): void {
    const root = deps.cars.root(seat);
    if (root) _f.set(0, 0, 1).applyQuaternion(root.quaternion);
    else _f.set(0, 0, 0);
  }

  /** World point of a car-space offset on a racer (current transform of its root). */
  function local(seat: number, x: number, y: number, z: number, out: Vector3): Vector3 | null {
    const root = deps.cars.root(seat);
    if (!root) return null;
    return root.localToWorld(out.set(x, y, z));
  }

  function burst(at: Vector3, count: number, speed: number, rgb: readonly number[], kind = SPARK, up = 2.5, life = 0.5, size = 0.05): void {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const s = speed * (0.4 + rand() * 0.8);
      spawn(kind, at, Math.cos(a) * s, up * (0.5 + rand()), Math.sin(a) * s, life * (0.6 + rand() * 0.6), size, rgb[0], rgb[1], rgb[2]);
    }
  }

  function onEvent(e: CarsEvent, racers: Map<number, CarsRacer>): void {
    ground = e.at[1];
    const r = racers.get(e.seat);
    const at = _p.set(e.at[0], e.at[1], e.at[2]);
    switch (e.type) {
      case "driftTier": {
        if (!r) return;
        const tier = Math.min(3, Math.max(1, e.tier ?? 1));
        const spec = carSpec(r.class, r.variant);
        // A tier reached: both tyre glows swell, a pop of light and a ring of sparks in the new colour at each tyre.
        tierPop[e.seat % 16] = 0.3;
        for (const point of spec.sparkPoints) {
          if (!local(e.seat, point[0], point[1] + 0.1, point[2], _t)) continue;
          burst(_t, 8 + tier * 4, 3 + tier, TIER_SAT[tier], SPARK, 2, 0.35, 0.04);
          spawn(FLASH, _t, 0, 0, 0, 0.16, 0.18 + tier * 0.04, TIER_SAT[tier][0], TIER_SAT[tier][1], TIER_SAT[tier][2]);
        }
        feel(e.seat, 0.08 * tier, null, 0);
        break;
      }
      case "driftBurst":
      case "startBoost": {
        if (!r) return;
        const tier = Math.min(3, Math.max(1, e.tier ?? 1));
        kick(e.seat, tier, TIER_COLORS[tier]);
        const spec = carSpec(r.class, r.variant);
        for (let xi = 0; xi < spec.exhausts.length; xi++) {
        const ex = spec.exhausts[xi];
          if (!local(e.seat, ex[0], ex[1], ex[2], _t)) continue;
          burst(_t, 16 + tier * 6, 6, TIER_COLORS[tier], SPARK, 2.5, 0.3, 0.022);
          spawn(FLASH, _t, 0, 0, 0, 0.14, 0.18 + tier * 0.05, TIER_COLORS[tier][0] * 0.6 + 0.8, TIER_COLORS[tier][1] * 0.6 + 0.8, TIER_COLORS[tier][2] * 0.6 + 0.8);
        }
        // The release pays off at the tyres too: a spray of the charged colour off both rear wheels and a flash.
        if (e.type === "driftBurst") {
          for (const point of spec.sparkPoints) {
            if (!local(e.seat, point[0], point[1] + 0.1, point[2], _t)) continue;
            burst(_t, 12 + tier * 5, 5 + tier, TIER_SAT[tier], SPARK, 1.6, 0.4, 0.04);
            spawn(FLASH, _t, 0, 0, 0, 0.18, 0.24 + tier * 0.05, TIER_SAT[tier][0], TIER_SAT[tier][1], TIER_SAT[tier][2]);
          }
        }
        feel(e.seat, 0.12 + tier * 0.05, "#ffd27a", 0.12 + tier * 0.05);
        break;
      }
      case "boostPad":
      case "nitro":
        if (!r) return;
        kick(e.seat, 1, e.type === "nitro" ? FLAME_HUE.nitro : FLAME_HUE.pad);
        feel(e.seat, 0.12, "#5fe0ff", 0.18);
        break;
      case "itemHit": {
        // Each item's hit reads as that item on the victim, from 30 m behind.
        _t.copy(at).setY(at.y + 0.9);
        if (e.item === "mine") {
          // A mine goes off under the car: a red flash on the ground, a column of dirt and smoke thrown up, dark
          // shell fragments and red sparks, a red ring over the road.
          spawn(FLASH, _t.copy(at).setY(at.y + 0.3), 0, 0, 0, 0.26, 1.1, 1.9, 0.35, 0.2);
          spawn(FLASH, _t, 0, 0, 0, 0.16, 0.5, 1.9, 1.5, 1.2);
          _t.copy(at).setY(at.y + 0.3);
          for (let i = 0; i < 16; i++) spawn(DUST, _t, (rand() - 0.5) * 1.8, 3 + rand() * 6, (rand() - 0.5) * 1.8, 1.0 + rand() * 0.5, 0.3 + rand() * 0.18, 0.4, 0.32, 0.26);
          for (let i = 0; i < 5; i++) spawn(SMOKE, _t, (rand() - 0.5) * 2, 1 + rand() * 2, (rand() - 0.5) * 2, 1.2 + rand() * 0.4, 0.35 + rand() * 0.15, 0.24, 0.22, 0.22);
          burst(_t, 12, 5, [0.16, 0.05, 0.05], EMBER, 6, 1.0, 0.14);
          burst(_t, 22, 6, LAMP_ARMED, SPARK, 5, 0.5, 0.05);
          kick(e.seat, 2, LAMP_ARMED);
          kicks.delete(e.seat);
        } else if (e.item === "shockwave") {
          // The shockwave marks each car it hits: a blue-white flash, cyan sparks, and an electric ring that crackles
          // around the car while it spins (drawn in beforeRender).
          spawn(FLASH, _t, 0, 0, 0, 0.2, 0.9, 0.6, 1.5, 1.95);
          burst(_t, 26, 6, ZAP, SPARK, 3, 0.5, 0.05);
          zaps.set(e.seat, ZAP_TIME);
          kick(e.seat, 2, ZAP);
          kicks.delete(e.seat);
        } else {
          // A rocket: a fireball, a ring of sparks, dark smoke and debris.
          spawn(FLASH, _t, 0, 0, 0, 0.26, 1.0, 1.9, 0.9, 0.25);
          spawn(FLASH, _t, 0, 0, 0, 0.15, 0.45, 1.9, 1.8, 1.4);
          burst(_t, 30, 7, [1.8, 0.75, 0.15], SPARK, 5, 0.6, 0.045);
          burst(_t, 8, 5, [0.18, 0.16, 0.16], EMBER, 5, 0.9, 0.12);
          for (let i = 0; i < 7; i++) spawn(SMOKE, _t, (rand() - 0.5) * 3, 1.5 + rand() * 2, (rand() - 0.5) * 3, 1.0 + rand() * 0.4, 0.26 + rand() * 0.14, 0.3, 0.28, 0.28);
        }
        feel(e.seat, 0.75, e.item === "shockwave" ? "#7fdcff" : "#ff5a3c", 0.45);
        break;
      }
      case "shieldBlock":
        // The cage flares and a ring of light runs out over it (drawn with the cage), with cyan sparks.
        blocks.set(e.seat, BLOCK);
        burst(_t.copy(at).setY(at.y + 0.8), 24, 6, BLOCK_SPARK, SPARK, 3, 0.4, 0.035);
        feel(e.seat, 0.2, "#7fdcff", 0.25);
        break;
      case "wall": {
        const s = e.strength ?? 0.5;
        burst(_t.copy(at).setY(at.y + 0.4), Math.round(8 + s * 22), 5 + s * 4, [1.8, 1.15, 0.4], SPARK, 2.5, 0.45, 0.045);
        for (let i = 0; i < 3; i++) spawn(SMOKE, _t, (rand() - 0.5) * 1.5, 0.8, (rand() - 0.5) * 1.5, 0.8, 0.2 + s * 0.15, 0.78, 0.77, 0.75);
        feel(e.seat, 0.15 + s * 0.35, null, 0);
        break;
      }
      case "bump": {
        const s = e.strength ?? 0.5;
        spawn(FLASH, _t.copy(at).setY(at.y + 0.6), 0, 0, 0, 0.14, 0.35 + s * 0.25, 1.8, 1.7, 1.5);
        burst(_t, Math.round(6 + s * 10), 4, [1.7, 1.25, 0.6], SPARK, 2, 0.35, 0.04);
        feel(e.seat, 0.12 + s * 0.2, null, 0);
        break;
      }
      case "landing": {
        const s = e.strength ?? 0.5;
        // A low, uneven burst of dust out from the wheels (not a ring), quick to settle.
        const n = mobile ? 5 : 8;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + rand() * 0.7;
          const v = (2 + s * 2.5) * (0.6 + rand() * 0.6);
          spawn(DUST, _t.copy(at).setY(at.y + 0.12), Math.cos(a) * v, 0.4 + rand() * 0.6, Math.sin(a) * v, 0.45 + rand() * 0.25, 0.1 + s * 0.08, 0.8, 0.75, 0.66);
        }
        feel(e.seat, 0.15 + s * 0.3, null, 0);
        break;
      }
      case "hazardHit": {
        // The track's own hazard: its family's burst (snow, embers, tyres and cones...) and a jolt.
        const s = e.strength ?? 0.6;
        const list = HAZARD_BURST[environment];
        _t.copy(at).setY(at.y + 0.5);
        for (let li = 0; li < list.length; li++) {
          const b = list[li];
          const n = Math.max(1, Math.round(b.n * (0.6 + 0.4 * s) * (mobile ? 0.6 : 1)));
          if (b.kind === FLASH) spawn(FLASH, _t, 0, 0, 0, b.life, b.size, b.rgb[0], b.rgb[1], b.rgb[2]);
          else burst(_t, n, b.speed, b.rgb, b.kind, b.up, b.life, b.size);
        }
        feel(e.seat, 0.3 + s * 0.3, null, 0);
        break;
      }
      case "lastWarning":
        // Last as the leader nears the line: a red ring runs out from under the car, the screen tints red.
        kick(e.seat, 2, WARN);
        kicks.delete(e.seat);
        feel(e.seat, 0.1, "#ff3b30", 0.35);
        break;
      case "eliminated":
        // Knocked out: the engine gives up in a cough of dark smoke and a few sparks.
        // From the engine at the back, low, blown backward: never over the driver.
        if (r && local(e.seat, 0, 0.3, -carSpec(r.class, r.variant).length * 0.5, _t)) {
          root4(e.seat);
          for (let i = 0; i < 8; i++) spawn(SMOKE, _t, -_f.x * 2.5 + (rand() - 0.5) * 1.2, 0.4 + rand() * 0.6, -_f.z * 2.5 + (rand() - 0.5) * 1.2, 1.0 + rand() * 0.4, 0.14 + rand() * 0.1, BLOWN[0], BLOWN[1], BLOWN[2]);
          burst(_t, 14, 4, [1.8, 0.8, 0.2], SPARK, 2.5, 0.45, 0.03);
        }
        feel(e.seat, 0.35, "#5a5a5a", 0.4);
        break;
      case "finish":
        if ((e.place ?? 9) <= 3) {
          for (let i = 0; i < 60; i++) {
            _c.setHSL(rand(), 0.85, 0.6);
            spawn(CONFETTI, _t.copy(at).setY(at.y + 1.6), (rand() - 0.5) * 7, 5 + rand() * 5, (rand() - 0.5) * 7, 2.6 + rand(), 0.09, _c.r * 1.1, _c.g * 1.1, _c.b * 1.1);
          }
        }
        break;
      default:
        break;
    }
  }

  function emit(r: CarsRacer, dt: number): void {
    // Away (hidden or offline page): no effects at all.
    if (r.present === false) return;
    ground = r.position[1];
    // Knocked out: a thin trail of dark smoke while it coasts, then one puff as it leaves the road.
    if (r.out) {
      const was = outSeen[r.seat % 16];
      outSeen[r.seat % 16] = r.outFor;
      if (r.outFor > OUT_SHOW) {
        if (was <= OUT_SHOW && was > 0) {
          _t.set(r.position[0], r.position[1] + 0.6, r.position[2]);
          for (let i = 0; i < 14; i++) spawn(SMOKE, _t, (rand() - 0.5) * 3, 0.6 + rand() * 1.5, (rand() - 0.5) * 3, 0.9 + rand() * 0.4, 0.3 + rand() * 0.15, 0.82, 0.81, 0.8);
          spawn(FLASH, _t, 0, 0, 0, 0.16, 0.45, 1.6, 1.6, 1.55);
        }
        return;
      }
      if (local(r.seat, 0, 0.3, -carSpec(r.class, r.variant).length * 0.5, _t)) {
        const n = Math.floor((mobile ? 5 : 10) * dt + rand());
        for (let i = 0; i < n; i++) spawn(SMOKE, _t, r.velocity[0] * 0.2 + (rand() - 0.5) * 0.5, 0.35 + rand() * 0.4, r.velocity[2] * 0.2 + (rand() - 0.5) * 0.5, 1.0, 0.1 + rand() * 0.06, BLOWN[0], BLOWN[1], BLOWN[2]);
      }
    } else outSeen[r.seat % 16] = 0;
    // A shockwave's mark: cyan sparks crackle off the car while its ring lasts.
    if ((zaps.get(r.seat) ?? 0) > 0) {
      const n = Math.floor((mobile ? 14 : 28) * dt + rand());
      _t.set(r.position[0], r.position[1] + 0.6, r.position[2]);
      for (let i = 0; i < n; i++) spawn(SPARK, _t, (rand() - 0.5) * 6, 1 + rand() * 3, (rand() - 0.5) * 6, 0.25, 0.04, ZAP[0], ZAP[1], ZAP[2]);
    }
    const spec = carSpec(r.class, r.variant);
    const moving = Math.abs(r.speed) > 3;
    const clock = (emitClock.get(r.seat) ?? 0) + dt;
    emitClock.set(r.seat, clock);
    const root = deps.cars.root(r.seat);
    if (!root) return;
    _q.copy(root.quaternion);
    _f.set(0, 0, 1).applyQuaternion(_q);
    _r.set(-1, 0, 0).applyQuaternion(_q);
    const vx = r.velocity[0], vz = r.velocity[2];
    // Drift, the kart racer's signature: each rear tyre throws a fountain of sparks in the tier's colour, out and back;
    // a glow sits at the tyre and a light trail runs behind it (drawn in beforeRender). Tyre smoke stays small and
    // light so the colour reads from the chase camera.
    if (r.drift.dir !== 0 && moving && !r.out) {
      const tier = r.drift.tier;
      const c = TIER_SAT[tier];
      const sparkRate = (mobile ? (r.person ? [6, 18, 24, 32] : [4, 8, 10, 12])[tier] : [10, 26, 34, 44][tier]) * (r.class === "regular" ? 0.7 : 1) * (r.person ? 1 : 0.6);
      const smokeRate = (r.class === "scifi" ? 2 : mobile ? 4 : 7) * (r.person ? 1 : 0.4) * (tier >= 2 ? 0.5 : 1);
      const sparkSize = (tier === 0 ? 0.03 : 0.036 + tier * 0.006) * (mobile ? 1.4 : 1);
      for (let k = 0; k < spec.sparkPoints.length; k++) {
        const point = spec.sparkPoints[k];
        if (!local(r.seat, point[0], point[1] + 0.05, point[2], _t)) continue;
        const outer = (k === 0) === (r.drift.dir < 0);
        // Outward from this tyre (car-space +X is left; _r is the world right).
        const out = point[0] > 0 ? -1 : 1;
        const n = Math.floor((outer ? sparkRate : sparkRate * 0.7) * dt + rand());
        for (let i = 0; i < n; i++) {
          spawn(tier === 0 ? EMBER : SPARK, _t, vx * 0.85 - _f.x * 2.5 + (rand() - 0.5) * 1.2 + _r.x * out * 1.4, 0.7 + rand() * 1.1, vz * 0.85 - _f.z * 2.5 + (rand() - 0.5) * 1.2 + _r.z * out * 1.4, 0.15 + rand() * 0.12, sparkSize, c[0], c[1], c[2]);
        }
        const m = Math.floor(smokeRate * dt + rand());
        const tint = r.class === "scifi" ? MIST : r.surface === "rough" ? DIRT : TYRE;
        // Small, soft and short-lived: a wisp off the tyre, not a block (it only shrinks as it ages).
        for (let i = 0; i < m; i++) spawn(WISP, _t, vx * 0.6 + (rand() - 0.5) * 0.6, 0.3 + rand() * 0.4, vz * 0.6 + (rand() - 0.5) * 0.6, 0.3 + rand() * 0.2, (r.person ? 0.06 : 0.05) + rand() * 0.025, tint[0] * 0.85, tint[1] * 0.85, tint[2] * 0.85);
        if (tier >= 1) sampleTrail(r.seat, k, _t.x, _t.y - 0.02, _t.z, tier);
      }
    }
    // Off the track: dust from the wheels.
    if (r.surface === "rough" && moving && r.class !== "scifi") {
      const n = Math.floor((mobile ? 6 : 12) * dt + rand());
      for (let i = 0; i < n; i++) {
        const point = spec.sparkPoints[i % 2];
        if (local(r.seat, point[0], 0.15, point[2], _t)) spawn(DUST, _t, vx * 0.3 + (rand() - 0.5) * 2, 0.8 + rand(), vz * 0.3 + (rand() - 0.5) * 2, 0.9, 0.2, 0.74, 0.64, 0.48);
      }
    }
    // Embers from the flames while boosting.
    if (r.boost.level > 0.05) {
      for (let xi = 0; xi < spec.exhausts.length; xi++) {
        const ex = spec.exhausts[xi];
        const n = Math.floor((mobile ? 10 : 24) * r.boost.level * dt + rand());
        const hue = FLAME_HUE[r.boost.kind ?? "pad"] ?? FLAME_HUE.pad;
        if (!local(r.seat, ex[0], ex[1], ex[2], _t)) continue;
        for (let i = 0; i < n; i++) spawn(EMBER, _t, vx * 0.7 - _f.x * 5 + (rand() - 0.5) * 2, rand() * 1.5, vz * 0.7 - _f.z * 5 + (rand() - 0.5) * 2, 0.25, 0.04, hue[0], hue[1], hue[2]);
      }
    }
  }

  function step(dt: number): void {
    let i = 0;
    while (i < P.n) {
      P.life[i] -= dt;
      if (P.life[i] <= 0) {
        // Swap with the last.
        const j = --P.n;
        if (i !== j) {
          P.kind[i] = P.kind[j]; P.life[i] = P.life[j]; P.max[i] = P.max[j]; P.size[i] = P.size[j]; P.spin[i] = P.spin[j]; P.floor[i] = P.floor[j];
          for (let k = 0; k < 3; k++) { P.pos[i * 3 + k] = P.pos[j * 3 + k]; P.vel[i * 3 + k] = P.vel[j * 3 + k]; P.rgb[i * 3 + k] = P.rgb[j * 3 + k]; }
        }
        continue;
      }
      const kind = P.kind[i];
      const gravity = kind === SPARK || kind === EMBER ? 9 : kind === CONFETTI ? 2.2 : kind === SMOKE || kind === DUST || kind === WISP ? -0.6 : 0;
      const drag = kind === SMOKE || kind === DUST || kind === WISP ? 2.2 : kind === CONFETTI ? 1.6 : 0.6;
      const o = i * 3;
      const k = Math.exp(-drag * dt);
      P.vel[o] *= k; P.vel[o + 2] *= k;
      P.vel[o + 1] = P.vel[o + 1] * k - gravity * dt;
      P.pos[o] += P.vel[o] * dt; P.pos[o + 1] += P.vel[o + 1] * dt; P.pos[o + 2] += P.vel[o + 2] * dt;
      if ((kind === SPARK || kind === EMBER || kind === CONFETTI) && P.pos[o + 1] < P.floor[i]) {
        P.pos[o + 1] = P.floor[i];
        P.vel[o + 1] *= -0.35;
      }
      P.spin[i] += dt * (kind === CONFETTI ? 9 : 1.2);
      i++;
    }
    stepDt = dt;
    kicks.forEach(ageKick);
    for (let i = 0; i < 16; i++) tierPop[i] = Math.max(0, tierPop[i] - dt);
    blocks.forEach(ageBlock);
    zaps.forEach(ageZap);
    for (let i = 0; i < rings.length; i++) rings[i].age += dt;
    while (rings.length && rings[0].age > 0.45) rings.shift();
    feels.forEach(fadeFeel);
    function fadeFeel(f: Feel & { decay: number }): void {
      f.shake = Math.max(0, f.shake - dt * 1.8);
      f.flashLevel = Math.max(0, f.flashLevel - dt * 1.4);
      if (f.flashLevel <= 0) f.flash = null;
    }
  }

  function drawFlames(r: CarsRacer, eye: Vector3): void {
    if (r.out) return;
    const spec = carSpec(r.class, r.variant);
    const scifi = r.class === "scifi";
    const level = r.boost.level;
    const k = kicks.get(r.seat);
    const surge = k ? k.t / KICK : 0;
    // Hover thrusters burn a little at full throttle; wheels only show flames while boosting.
    const idle = scifi ? Math.max(0, r.throttle - 0.5) * 0.4 : 0;
    const power = Math.max(idle, level, surge);
    if (power < 0.03) return;
    const root = deps.cars.root(r.seat);
    if (!root) return;
    _back.set(0, 0, -1).applyQuaternion(root.quaternion);
    // Thrust vectoring: a craft's flames swing against the steer.
    if (scifi) _back.applyAxisAngle(_u.set(0, 1, 0).applyQuaternion(root.quaternion), -r.steer * 0.35);
    // The burst's own colour (a drift tier, a pad) for its first half second, then the boost's or the seat's.
    let hue: readonly number[];
    if (k) hue = k.hue;
    else if (scifi && r.boost.kind !== "nitro") {
      _c.copy(SEAT_RGB[r.seat % 8]);
      HUE[0] = _c.r * (1.5 + level) + 0.05; HUE[1] = _c.g * (1.5 + level) + 0.05; HUE[2] = _c.b * (1.5 + level) + 0.05;
      hue = HUE;
    } else hue = FLAME_HUE[r.boost.kind ?? "pad"] ?? FLAME_HUE.pad;
    const base = scifi ? 1.3 : r.class === "regular" ? 1.6 : 1.0;
    // Two distinct coloured jets, never one white wedge: a slim flame per exhaust in the boost's colour (scaled so its
    // brightest channel stays near 1.3 and keeps its hue under the tone mapping), a narrow, dimmer tinted core, and a
    // small nozzle glow. A burst's first half second lengthens and brightens them a little.
    const peak = Math.max(hue[0], hue[1], hue[2], 1e-3);
    const sat = Math.min(1, 1.3 / peak);
    const hr = hue[0] * sat, hg = hue[1] * sat, hb = hue[2] * sat;
    // The plume reads from the chase camera on every variant: each jet leans down behind the bumper (seen from behind
    // it runs below the bumper's silhouette instead of pointing into the lens), trails three fading puffs of its
    // colour, and a wheeled car washes the road behind it in that colour; all grow with the burst's tier.
    const tier = k ? k.tier : burstTier[r.seat % 16];
    const grow = 1 + 0.25 * Math.max(1, tier);
    const stretch = base * grow * (1 + surge * 0.4);
    const swell = base * (1 + surge * 0.2);
    _u.set(0, 1, 0).applyQuaternion(root.quaternion);
    _back.addScaledVector(_u, scifi ? -0.15 : -0.45).normalize();
    for (let xi = 0; xi < spec.exhausts.length; xi++) {
      const ex = spec.exhausts[xi];
      if (!local(r.seat, ex[0], ex[1], ex[2], _t)) continue;
      const flicker = 0.82 + 0.36 * Math.abs(Math.sin(time * 41 + ex[0] * 11 + r.seat) * Math.sin(time * 23 + r.seat * 3));
      const length = (0.3 + power * 0.8) * stretch * flicker;
      const width = (0.07 + power * 0.05) * swell;
      _p.copy(_t);
      // Outer flame, then a slim core a little closer to the camera, then the nozzle's glow.
      _h.copy(_t).addScaledVector(_back, length);
      glow.flame(_t, _h, width, eye, hr, hg, hb);
      _t.addScaledVector(_u.subVectors(eye, _t).normalize(), 0.03);
      _h.copy(_t).addScaledVector(_back, length * 0.45);
      glow.flame(_t, _h, width * 0.3, eye, hr * 0.45 + 0.75, hg * 0.45 + 0.75, hb * 0.45 + 0.7 + surge * 0.15);
      const along = Math.abs(_u.subVectors(eye, _t).normalize().dot(_back));
      glow.hex(_t, width * (0.45 + along * 0.55), _right, _up, hr, hg, hb, time * 5);
      // Puffs along the plume, wider and dimmer toward its tail.
      for (let pi = 0; pi < 3; pi++) {
        const f = 0.35 + pi * 0.3, dim = 0.8 - pi * 0.22;
        _h.copy(_p).addScaledVector(_back, length * f);
        glow.hex(_h, width * (0.9 + pi * 0.25) * power, _right, _up, hr * dim, hg * dim, hb * dim, time * (4 + pi) + xi);
      }
    }
    // The road behind a wheeled car glows in the plume's colour.
    if (!scifi && !r.airborne) {
      _f.set(0, 0, 1).applyQuaternion(root.quaternion);
      _f.y = 0;
      if (_f.lengthSq() > 1e-4) {
        _f.normalize();
        // In the plume's own colour (a darker wash on the blended road reads as a stain, not as light).
        const reach = (0.35 + 0.15 * Math.max(1, tier) + power * 0.2) * base;
        _h.set(r.position[0], r.position[1], r.position[2]).addScaledVector(_f, -(spec.length * 0.5 + reach * 0.6));
        lines.groundOval(_h, _f.x, _f.z, reach, spec.width * 0.28, hr * power, hg * power, hb * power);
      }
    }
  }

  return {
    object,
    update(frame, dt) {
      if (frame.paused) return;
      time += dt;
      last = frame;
      const racers = bySeat;
      racers.clear();
      for (let i = 0; i < frame.racers.length; i++) racers.set(frame.racers[i].seat, frame.racers[i]);
      for (let i = 0; i < frame.events.length; i++) onEvent(frame.events[i], racers);
      for (let i = 0; i < frame.racers.length; i++) emit(frame.racers[i], dt);
      // A rocket leaves a trail of smoke and embers behind its nozzle.
      for (let pi = 0; pi < frame.projectiles.length; pi++) {
        const p = frame.projectiles[pi];
        ground = p.position[1] - 0.6;
        if (p.kind !== "rocket") continue;
        const bx = -Math.sin(p.heading), bz = -Math.cos(p.heading);
        _t.set(p.position[0] + bx * 0.5, p.position[1], p.position[2] + bz * 0.5);
        const n = Math.floor((mobile ? 14 : 30) * dt + rand());
        for (let i = 0; i < n; i++) spawn(SMOKE, _t, (rand() - 0.5) * 0.6, 0.4 + rand() * 0.4, (rand() - 0.5) * 0.6, 0.7, 0.12 + rand() * 0.06, 0.85, 0.84, 0.82);
        if (rand() < 0.6) spawn(EMBER, _t, bx * 3 + (rand() - 0.5), rand(), bz * 3 + (rand() - 0.5), 0.2, 0.035, 1.8, 0.8, 0.2);
      }
      items?.update(frame, dt);
      skids.update(frame);
      step(dt);
    },
    beforeRender(camera: Camera, seat: number) {
      camera.updateMatrixWorld();
      camera.getWorldPosition(_eye);
      _right.setFromMatrixColumn(camera.matrixWorld, 0);
      _up.setFromMatrixColumn(camera.matrixWorld, 1);
      // The camera's axes and eye, kept in typed arrays so the particle loop reads them without boxing.
      AXES[0] = _right.x; AXES[1] = _right.y; AXES[2] = _right.z; AXES[3] = _up.x; AXES[4] = _up.y; AXES[5] = _up.z;
      EYE[0] = _eye.x; EYE[1] = _eye.y; EYE[2] = _eye.z;
      smoke.begin();
      lines.begin();
      glow.begin();
      for (let bi = 0; bi < bubbles.length; bi++) if (bubbles[bi]) bubbles[bi].visible = false;
      // A charged drift, first so nothing crowds it out of the batches: the tier's colour at both rear tyres (a glow
      // at the tyre, a hot centre and a glow on the road), stepping up in size with each tier, swelling when one is
      // reached, sized up on a phone so it reads on a car 250 px wide.
      {
        const list = last ? last.racers : NO_RACERS;
        const m = mobile ? 1.6 : 1;
        for (let ri = 0; ri < list.length; ri++) {
          const r = list[ri];
          if (r.drift.dir === 0 || r.drift.tier <= 0 || r.airborne || r.out || r.present === false || !deps.cars.root(r.seat)) continue;
          const spec = carSpec(r.class, r.variant);
          const tier = r.drift.tier;
          const c = TIER_SAT[tier];
          const pop = 1 + (tierPop[r.seat % 16] / 0.3) * 0.7;
          for (let k = 0; k < spec.sparkPoints.length; k++) {
            const point = spec.sparkPoints[k];
            // Just behind and outside the tyre's contact, so the wheel itself never hides it from the chase camera.
            // (Raised a little, so a kerb's raised top does not swallow the glow's lower half.)
            if (!local(r.seat, point[0] + Math.sign(point[0]) * 0.06, point[1] + 0.22, point[2] - 0.22, _t)) continue;
            const flicker = 0.85 + 0.3 * Math.abs(Math.sin(time * 37 + k * 2.1 + r.seat));
            glow.hex(_t, (0.1 + 0.05 * tier) * m * flicker * pop, _right, _up, c[0], c[1], c[2], time * 6 + k);
            glow.hex(_t, (0.04 + 0.02 * tier) * m * flicker * pop, _right, _up, c[0] * 0.5 + 1, c[1] * 0.5 + 1, c[2] * 0.5 + 1, time * 9 + k);
            _t.y -= 0.2;
            lines.groundGlow(_t, (0.25 + 0.09 * tier) * m, c[0] * 0.75, c[1] * 0.75, c[2] * 0.75, 0.1);
          }
        }
      }
      for (let i = 0; i < P.n; i++) {
        const o = i * 3;
        const px = P.pos[o], py = P.pos[o + 1], pz = P.pos[o + 2];
        const u = 1 - P.life[i] / P.max[i];
        const kind = P.kind[i];
        // Nothing flies into the lens: a particle this close to this view's camera is not drawn.
        const ex = px - EYE[0], ey = py - EYE[1], ez = pz - EYE[2];
        if (ex * ex + ey * ey + ez * ez < (kind === SPARK ? 7.3 : kind === SMOKE || kind === DUST ? 6.25 : 2.56)) continue;
        // Shapes take their numbers through ARG (see batch.ts): centre, size, spin, colour; right and up are set.
        A[0] = px; A[1] = py; A[2] = pz; A[7] = P.spin[i];
        A[8] = P.rgb[o]; A[9] = P.rgb[o + 1]; A[10] = P.rgb[o + 2];
        if (kind === SMOKE || kind === DUST) {
          // Grows, then shrinks away instead of fading (the batch has one opacity).
          A[6] = P.size[i] * (0.6 + u * 1.3) * (u > 0.7 ? (1 - u) / 0.3 : 1);
          setAxes();
          smoke.hexA();
        } else if (kind === WISP) {
          A[6] = P.size[i] * (1 - u);
          setAxes();
          smoke.hexA();
        } else if (kind === SPARK) {
          // A streak along its travel, never longer than 0.35 m (sparks inherit the car's speed).
          let tx = P.vel[o] * -0.045, ty = P.vel[o + 1] * -0.045, tz = P.vel[o + 2] * -0.045;
          const l2 = tx * tx + ty * ty + tz * tz;
          if (l2 > 0.1225) { const k = 0.35 / Math.sqrt(l2); tx *= k; ty *= k; tz *= k; }
          const fade = 1 - u * 0.6;
          A[3] = px + tx; A[4] = py + ty; A[5] = pz + tz;
          A[6] = Math.min(0.08, P.size[i]) * (1 - u * 0.5); A[7] = 0;
          A[8] *= fade; A[9] *= fade; A[10] *= fade;
          setEye();
          glow.streakA();
        } else if (kind === EMBER) {
          A[6] = P.size[i] * (1 - u);
          setAxes();
          glow.spriteA();
        } else if (kind === FLASH) {
          // Pops open, then closes: an opaque glow must shrink away, never darken.
          A[6] = P.size[i] * (u < 0.3 ? 0.6 + u * 1.4 : (1 - u) / 0.7);
          setAxes();
          glow.hexA();
        } else {
          A[6] = P.size[i];
          setAxes();
          glow.spriteA();
        }
      }
      // Ground flash of each boost: a ring of its colour running out from under the car, over a soft glow.
      for (let ki = 0; ki < rings.length; ki++) {
        const ring = rings[ki];
        const root = deps.cars.root(ring.seat);
        if (!root) continue;
        const u = ring.age / 0.45;
        // On the road under the car (its root may be lifted by a hit's ride).
        const rr = bySeat.get(ring.seat);
        if (rr) _h.set(rr.position[0], rr.position[1], rr.position[2]);
        else root.getWorldPosition(_h);
        const reach = (1.2 + ring.tier * 0.5) * (0.35 + u * 1.3);
        glow.ring(_h, reach, 0.2 * (1 - u) + 0.04, 32, ring.hue[0], ring.hue[1], ring.hue[2], 0.06);
        if (u < 0.6) glow.ring(_h, reach * 0.62, 0.09 * (1 - u / 0.6), 24, ring.hue[0] * 0.8 + 0.4, ring.hue[1] * 0.8 + 0.4, ring.hue[2] * 0.8 + 0.4, 0.07);
      }
      // Drift light trails: a ribbon of the tier's colour behind each rear tyre, narrowing as it ages.
      setEye();
      for (let ti = 0; ti < 32; ti++) {
        const base = ti * TRAIL_N;
        const h = trailHead[ti];
        for (let j = 0; j < TRAIL_N - 1; j++) {
          const a = (base + ((h - j + TRAIL_N) % TRAIL_N)) * 5, b = (base + ((h - j - 1 + TRAIL_N) % TRAIL_N)) * 5;
          const ta = trail[a + 3], tb = trail[b + 3];
          if (ta <= 0 || tb <= 0 || tb >= ta || ta - tb > 0.1 || time - tb > TRAIL_LIFE) break;
          const ua = (time - ta) / TRAIL_LIFE, ub = (time - tb) / TRAIL_LIFE;
          const c = TIER_SAT[trail[a + 4]];
          A[0] = trail[a]; A[1] = trail[a + 1]; A[2] = trail[a + 2];
          A[3] = trail[b]; A[4] = trail[b + 1]; A[5] = trail[b + 2];
          // Light off the tyres: narrow at the tyre, thinning to a point and fading toward the tail.
          const wa = 0.045 * (1 - ua) * (1 - ua) + 0.004, wb = 0.045 * (1 - ub) * (1 - ub) + 0.004;
          A[6] = wa; A[7] = wb / wa;
          const k = 1 - ua * 0.7;
          A[8] = c[0] * k; A[9] = c[1] * k; A[10] = c[2] * k;
          glow.streakA();
        }
      }
      const list = last ? last.racers : NO_RACERS;
      for (let ri = 0; ri < list.length; ri++) {
        const r = list[ri];
        // Knocked out and gone from the road, or away: nothing of it is drawn.
        if ((r.out && r.outFor > OUT_SHOW) || r.present === false) continue;
        // Last in a knockout lap: a red ring pulses on the road under the car, so everyone sees who is in danger.
        if (r.danger) {
          const pulse = 0.5 + 0.5 * Math.sin(time * 7);
          _h.set(r.position[0], r.position[1], r.position[2]);
          const spec = carSpec(r.class, r.variant);
          const reach = Math.max(spec.length, spec.width) * 0.7 + pulse * 0.35;
          glow.ring(_h, reach, 0.1 + pulse * 0.12, 32, WARN[0], WARN[1], WARN[2], 0.05);
          glow.ring(_h, reach * 0.55, 0.05 + pulse * 0.05, 24, WARN[0], WARN[1], WARN[2], 0.05);
        }
        // A shockwave's mark: a jagged electric ring crackling around the car, and a few cyan sparks off it.
        const zap = zaps.get(r.seat) ?? 0;
        if (zap > 0 && deps.cars.root(r.seat)) {
          const spec = carSpec(r.class, r.variant);
          const u = zap / ZAP_TIME;
          const radius = Math.max(spec.length, spec.width) * 0.62;
          const cy = r.position[1] + spec.height * 0.5 + spec.hoverHeight;
          const n = 14;
          const flick = Math.floor(time * 30);
          setEye();
          for (let ring = 0; ring < 2; ring++) {
            const y = cy + (ring - 0.5) * spec.height * 0.5;
            for (let j = 0; j < n; j++) {
              const a0 = (j / n) * Math.PI * 2 + time * (ring ? -5 : 5), a1 = ((j + 1) / n) * Math.PI * 2 + time * (ring ? -5 : 5);
              const j0 = 1 + (((flick + j * 7 + ring * 3) % 5) - 2) * 0.06, j1 = 1 + (((flick + (j + 1) * 7 + ring * 3) % 5) - 2) * 0.06;
              A[0] = r.position[0] + Math.cos(a0) * radius * j0; A[1] = y + (((flick + j) % 3) - 1) * 0.06; A[2] = r.position[2] + Math.sin(a0) * radius * j0;
              A[3] = r.position[0] + Math.cos(a1) * radius * j1; A[4] = y + (((flick + j + 1) % 3) - 1) * 0.06; A[5] = r.position[2] + Math.sin(a1) * radius * j1;
              A[6] = 0.03 + 0.03 * u; A[7] = 1;
              A[8] = ZAP[0] + 0.3 * u; A[9] = ZAP[1] + 0.2 * u; A[10] = ZAP[2];
              glow.streakA();
            }
          }
        }
        // At dusk and night each car throws a warm pool of headlamp light on the road ahead.
        // (Not in the air: the pool and the glow belong on the road, and the root rises with the car.)
        if (lamps > 0 && !r.airborne && deps.cars.root(r.seat)) {
          const spec = carSpec(r.class, r.variant);
          // From the frame's own pose (the car's root may be lifted by a hit's ride): heading from its rotation.
          const q = r.rotation;
          _f.set(2 * (q[0] * q[2] + q[3] * q[1]), 0, 1 - 2 * (q[0] * q[0] + q[1] * q[1]));
          if (_f.lengthSq() > 1e-4 && r.spin === 0) {
            _f.normalize();
            _h.set(r.position[0], r.position[1], r.position[2]).addScaledVector(_f, spec.length * 0.5 + 3.2);
            // Faint and warm: a pool of light on the asphalt, never a painted patch.
            lines.groundOval(_h, _f.x, _f.z, 4.2, spec.width * 0.8, 0.36 * lamps, 0.32 * lamps, 0.22 * lamps);
          }
        }
        // A hover craft lights the track under it in its seat's colour, brighter with the thrust.
        if (r.class === "scifi" && !r.airborne && r.spin === 0) {
          {
            _h.set(r.position[0], r.position[1], r.position[2]);
            _c.copy(SEAT_RGB[r.seat % 8]);
            const k = 0.55 + Math.min(0.45, r.throttle * 0.3 + r.boost.level * 0.3);
            lines.groundGlow(_h, carSpec(r.class, r.variant).width * 0.42, _c.r * k + 0.1, _c.g * k + 0.1, _c.b * k + 0.1);
          }
        }
        drawFlames(r, _eye);
        // Gliding: a ribbon of the seat's colour from each open vane, and a shimmer under the hull.
        if (r.gliding && deps.cars.root(r.seat)) {
          const root = deps.cars.root(r.seat)!;
          const spec = carSpec(r.class, r.variant);
          _c.copy(SEAT_RGB[r.seat % 8]);
          for (let si = 0; si < 2; si++) {
            const side = SIDES[si];
            // Four short links, each waving a little more than the one before, so the ribbon flutters out behind and
            // thins away (the batch has one opacity: the ribbon fades by narrowing, and keeps its seat's colour).
            for (let k = 0; k < 4; k++) {
              const a = Math.sin(time * 9 + k * 1.1 + side) * 0.04 * (k + 1);
              const b = Math.sin(time * 9 + (k + 1) * 1.1 + side) * 0.04 * (k + 2);
              root.localToWorld(_p.set(side * spec.width * 0.5, spec.hoverHeight + 0.5 + a, -spec.length * 0.42 - k * 0.7));
              root.localToWorld(_h.set(side * spec.width * 0.5, spec.hoverHeight + 0.5 + b, -spec.length * 0.42 - (k + 1) * 0.7));
              const fade = 1 - k / 4;
              const glowK = 1 + 0.6 * fade;
              glow.streak(_p, _h, 0.025 + 0.045 * fade, _eye, _c.r * glowK + 0.12, _c.g * glowK + 0.12, _c.b * glowK + 0.12, 0.7);
            }
          }
        }
        // Slipstream: wind streaks running back along a drafting car's flanks.
        if (r.draft > 0.25 && deps.cars.root(r.seat)) {
          const root = deps.cars.root(r.seat)!;
          const spec = carSpec(r.class, r.variant);
          const n = mobile ? 4 : 8;
          for (let k = 0; k < n; k++) {
            const side = k % 2 ? 1 : -1;
            const run = ((time * 2.2 + k * 0.37) % 1);
            const y = spec.hoverHeight + 0.25 + ((k * 0.61) % 1) * spec.height;
            root.localToWorld(_p.set(side * (spec.width * 0.55 + 0.1 + (k % 3) * 0.08), y, spec.length * (0.6 - run * 1.4)));
            root.localToWorld(_h.set(side * (spec.width * 0.55 + 0.1 + (k % 3) * 0.08), y, spec.length * (0.6 - run * 1.4) - 0.9 - r.draft));
            const w = 0.02 * Math.min(1, r.draft * 1.5) * Math.sin(run * Math.PI);
            if (w > 0.003) lines.streak(_p, _h, w, _eye, 0.95, 0.97, 1.0, 0.2);
          }
        }
        // Dizzy stars circle the driver's head while spun out.
        if (r.spin > 0 && deps.cars.root(r.seat)) {
          const root = deps.cars.root(r.seat)!;
          const spec = carSpec(r.class, r.variant);
          root.localToWorld(_h.set(spec.eye[0], spec.eye[1] + 0.35, spec.eye[2]));
          for (let k = 0; k < 3; k++) {
            const a = time * 5 + (k * Math.PI * 2) / 3;
            _p.set(_h.x + Math.cos(a) * 0.32, _h.y + Math.sin(time * 7 + k) * 0.04, _h.z + Math.sin(a) * 0.32);
            glow.hex(_p, 0.07 + 0.03 * r.spin, _right, _up, 1.8, 1.5, 0.25, time * 6 + k);
          }
        }
        // Shield: a bubble around the car (a translucent sphere that wobbles a little, a bright rim facing the camera
        // and a highlight). A block flares it; when the block used the shield up, it bursts outward and thins away.
        const blocked = blocks.get(r.seat) ?? 0;
        if ((r.shield || blocked > 0) && deps.cars.root(r.seat)) {
          const root = deps.cars.root(r.seat)!;
          const spec = carSpec(r.class, r.variant);
          root.localToWorld(_h.set(0, spec.height * 0.5 + spec.hoverHeight, 0));
          const flare = blocked / BLOCK;
          const burstOut = r.shield ? 0 : 1 - flare;
          const radius = Math.max(spec.length, spec.width) * 0.6 * (1 + flare * 0.1 + burstOut * 0.6);
          const fade = r.shield ? 1 : flare;
          const bubble = bubbleOf(r.seat);
          const wob = Math.sin(time * 5.5 + r.seat) * 0.035;
          bubble.position.copy(_h);
          bubble.scale.set(radius * (1 + wob), radius * (1 - wob), radius * (1 + wob));
          bubble.visible = true;
          (bubble.material as MeshBasicMaterial).opacity = (0.14 + flare * 0.22) * fade;
          // The rim: a camera-facing ring at the bubble's edge, brighter in a flare.
          glow.circle(_h, radius * 0.98, (0.03 + flare * 0.07) * fade + 0.008, 40, _right, _up, (0.55 + flare) * fade, (1.25 + flare * 0.6) * fade, (1.6 + flare * 0.4) * fade);
          // A highlight up and to the left, as on a soap bubble.
          if (fade > 0.3) {
            _t.copy(_h).addScaledVector(_right, -radius * 0.42).addScaledVector(_up, radius * 0.5);
            glow.hex(_t, radius * 0.1, _right, _up, 1.6, 1.7, 1.75, 0.4);
            _t.copy(_h).addScaledVector(_right, -radius * 0.28).addScaledVector(_up, radius * 0.66);
            glow.hex(_t, radius * 0.045, _right, _up, 1.5, 1.6, 1.7, 0.4);
          }
        }
      }
      // Thrown and dropped items: a rocket's flame, a mine's blinking lamp, a shockwave's ring.
      const shots = last ? last.projectiles : NO_SHOTS;
      for (let pi = 0; pi < shots.length; pi++) {
        const p = shots[pi];
        _p.set(p.position[0], p.position[1], p.position[2]);
        if (p.kind === "shockwave") {
          lines.ring(_p, p.radius, 0.7, 40, 0.8, 0.95, 1.0, 0.12);
          glow.ring(_p, p.radius, 0.12, 40, 0.6, 1.3, 1.8, 0.14);
        } else if (p.kind === "rocket") {
          // The flame out of the model's nozzle (the model itself is the item view's).
          _back.set(-Math.sin(p.heading), 0, -Math.cos(p.heading));
          _t.copy(_p).addScaledVector(_back, items ? 0.48 : 0);
          _h.copy(_t).addScaledVector(_back, 0.7 + Math.sin(time * 40) * 0.15);
          glow.flame(_t, _h, 0.12, _eye, 1.8, 0.75, 0.15);
          _h.copy(_t).addScaledVector(_back, 0.35);
          glow.flame(_t, _h, 0.06, _eye, 1.95, 1.75, 1.0);
        } else {
          // A mine's lamp: a slow amber pulse while it arms, then a fast red blink.
          const armed = (items?.arming(p.id) ?? 1) >= 1;
          const on = Math.floor(time * (armed ? 6 : 2) + p.id) % 2 === 0;
          const lamp = armed ? LAMP_ARMED : LAMP_ARMING;
          glow.hex(_t.copy(_p).setY(_p.y + 0.32), on ? 0.11 : 0.06, _right, _up, lamp[0], lamp[1], lamp[2], 0);
        }
      }
      // Speed lines for the racer this view follows, from 90% of top speed and on any boost.
      const mine = bySeat.get(seat);
      if (mine) {
        const level = Math.max(0, Math.min(1, (mine.speedNorm - 0.88) * 5)) * 0.6 + mine.boost.level;
        if (level > 0.05) {
          camera.getWorldDirection(_f);
          const speed = Math.max(10, Math.abs(mine.speed));
          const count = Math.round(lineSeeds.length * Math.min(1, level) * (mobile ? 0.5 : 1));
          for (let k = 0; k < count; k++) {
            const s = lineSeeds[k];
            s.z = (s.z + (speed * 0.04 * (1 / 60)) * 1.6) % 1;
            const depth = 26 - s.z * 24;
            _p.copy(_eye).addScaledVector(_f, depth).addScaledVector(_right, Math.cos(s.a) * s.r * 1.4).addScaledVector(_up, Math.sin(s.a) * s.r * 0.9);
            _h.copy(_p).addScaledVector(_f, -(1.2 + level * 2.2));
            const shade = 0.75 + 0.25 * s.z;
            lines.streak(_p, _h, 0.012 + 0.01 * level, _eye, shade, shade, shade, 0.1);
          }
        }
      }
      smoke.end();
      lines.end();
      glow.end();
    },
    setTime(time) {
      lamps = time === "night" ? 1 : time === "dusk" ? 0.6 : 0;
    },
    setEnvironment(env) {
      environment = env in HAZARD_BURST ? env : "any";
    },
    feel(seat) {
      const f = feels.get(seat);
      return f ? { shake: f.shake, flash: f.flash, flashLevel: f.flashLevel } : { shake: 0, flash: null, flashLevel: 0 };
    },
    warm() {
      return [smoke.mesh, lines.mesh, glow.mesh, bubbles[0]] as Object3D[];
    },
    stats() {
      // Sparks, embers and flakes more than 2 m above the road they were born over (the critic's drift check).
      let sparks = 0, high = 0;
      for (let i = 0; i < P.n; i++) {
        if (P.kind[i] !== SPARK && P.kind[i] !== EMBER) continue;
        sparks++;
        if (P.pos[i * 3 + 1] - P.floor[i] > 2) high++;
      }
      return { draws: [smoke, lines, glow].filter(b => b.used > 0).length + (skids.triangles ? 1 : 0), triangles: smoke.triangles + lines.triangles + glow.triangles + skids.triangles, skids: skids.triangles, sparks, high } as { draws: number; triangles: number };
    },
    dispose() {
      items?.dispose();
      skids.dispose();
      bubbleGeometry.dispose();
      smoke.dispose();
      lines.dispose();
      glow.dispose();
      for (const m of owned) m.dispose();
      owned.length = 0;
      object.removeFromParent();
    },
  };
}
