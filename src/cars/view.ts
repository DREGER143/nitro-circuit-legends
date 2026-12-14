// The race bodies, seat finishes and avatar drivers shown by the chase camera.
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Vector3,
  type Material,
  type SkinnedMesh,
} from "three";
import { Cabin } from "../camera/cabin";
import type { CarClass } from "../seams/ids";
import type { CarSpec, CarView, CarViewDeps, GridBody, CarsEvent, CarsFrame, CarsRacer } from "../seams/cars";
import { OUT_SHOW, seatColor, seatNumber } from "../seams/cars";
import { carSpec, variantId, vehicleOf } from "./specs";
import { rigFromPack, type CarRig } from "./rig";
import { Driver, type Contacts } from "./driver";
import { CLASS_FEEL, RacerActing } from "./acting";
import { adoptAvatars, driverSkin, releaseAvatars, retainAvatars, shownSkin } from "./skins";
import { createGhosts, type Ghosts } from "./ghosts";
import { raceSpoiler } from "./fittings";
import { spawnVehicle, type VehicleLoader } from "../packs/vehicles-kit/_shared/handle";
import { vehicleInfo } from "../packs/vehicles-kit/_shared/catalogue";

type VehicleHandle = ReturnType<typeof spawnVehicle>;

// Open vehicles keep the controls in the main camera. Angles are radians, distances are metres.
const OPEN_COCKPIT = {
  kart: { rise: 0.088, belowGrip: 0.25, behindGrip: 0.16, pitch: 0.55, leanRoom: 0.82, halfFov: 0.90, halfWidth: 0.72 },
  scifi: { rise: 0.15, belowGrip: 0.15, behindGrip: 0.04, pitch: 0.27, leanRoom: 1.00, halfFov: 0.96, halfWidth: 0.96 },
};

const PATTERNS = ["twinStripes", "bolt", "chequer", "split", "flames", "rally", "band", "dots"] as const;
/** Yellow, orange and cyan seats take dark accents; the others light ones. */
const DARK_ACCENT = new Set([2, 4, 6]);
function seatFinish(seat: number, choice?: GridBody["finish"]) {
  return { paint: seatColor(seat), secondary: DARK_ACCENT.has(seat % 8) ? "#26292e" : "#f2efe6",
    ...(choice?.wheels && { wheels: choice.wheels }), ...(choice?.rims && { rims: choice.rims }),
    pattern: choice?.pattern ?? PATTERNS[seat % PATTERNS.length], number: seatNumber(seat) };
}
const WHEELS = ["wheelFL", "wheelFR", "wheelRL", "wheelRR"] as const;
const HANGERS = ["steerFL", "steerFR", "wheelRL", "wheelRR"] as const;
const NO_PARTS: Readonly<Record<string, Object3D>> = {};
const LAMPS = { head: false, brake: false, reverse: false, indicator: "off" as const, roof: false, beacons: false };
const _q = new Quaternion();
const _e = new Quaternion();
const _v = new Vector3();
const _v2 = new Vector3();
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

interface Entry {
  cabin?: Cabin;
  key: string;
  finish?: GridBody["finish"];
  seat: number;
  kind: CarClass;
  spec: CarSpec;
  root: Group;
  chassis: Object3D;
  pivotY: number;
  rig: CarRig | null;
  vehicle: VehicleHandle | null;
  steerPivot: Object3D | null;
  rest: Map<Object3D, Quaternion>;
  restPos: Map<Object3D, Vector3>;
  driver: Driver;
  /** The avatar set this driver was built from (counted in the ledger until the driver goes). */
  avatars: CarViewDeps["avatars"];
  /** The skin the frame asks for, the one shown (the seat's outfit until the avatars hold the asked one), and what
   * a driver swap needs: its parent, contacts and scale. */
  skin: string;
  shown: string;
  driverAt: { parent: Object3D; contacts: ConstructorParameters<typeof Driver>[3]; scale: number };
  acting: RacerActing;
  glow: MeshBasicMaterial | null;
  owned: { dispose(): void }[];
  /** Set by the podium: the car stands here, empty, and ignores the frame. */
  parked: { x: number; y: number; z: number; heading: number } | null;
  /** Whether this racer casts sun shadows now (phone tier: the local seats only). */
  shadows: boolean;
  /** Seconds this racer's page has been away (hidden or offline), and its faded stand-in while it is. */
  away: number;
  faded: Mesh | null;
  fadeMaterial: MeshBasicMaterial | null;
}

/** Seconds an away racer stays drawn as itself (its driver slumps) before its faded stand-in takes over. */
const AWAY_BAKE = 0.35;
const WHITE = new Color(1, 1, 1);
const _m = new Matrix4();

export function createCarView(deps: CarViewDeps): CarView {
  const object = new Group();
  object.name = "racers";
  deps.parent.add(object);
  const entries = new Map<number, Entry>();
  const paints = new Map<number, Material>();
  const byseat: CarsEvent[][] = [];
  const seen = new Set<number>();
  const NONE: readonly CarsEvent[] = [];
  const NONE_RACERS: readonly CarsRacer[] = [];
  let ghosts: Ghosts | null = null;
  let tick = 0;
  let openCabin: Cabin | undefined;

  const paintOf = (seat: number): Material => {
    let m = paints.get(seat);
    if (!m) {
      m = deps.materials.tint(new Color(seatColor(seat)).getHex(), 0.38, 0.12);
      paints.set(seat, m);
    }
    return m;
  };

  /** The game's avatars; `setAvatars` replaces them when a late skin arrives. */
  let avatars: CarViewDeps["avatars"] & { has?(id: string): boolean } = deps.avatars;
  adoptAvatars(avatars);
  /** Counts one more driver against the current set and returns it. */
  const held = () => { retainAvatars(avatars); return avatars; };
  function actorFor(seat: number, skin: string) {
    try {
      return avatars.createActor(shownSkin(seat, skin, avatars));
    } catch {
      return avatars.createActor(driverSkin(seat));
    }
  }
  /** Replaces a driver in place with one wearing the skin now shown (the car, its pose and acting stay). */
  function reskin(entry: Entry, skin: string): void {
    const shown = shownSkin(entry.seat, skin, avatars);
    entry.skin = skin;
    if (shown === entry.shown) return;
    const visible = entry.driver.actor.root.visible;
    entry.driver.dispose();
    releaseAvatars(entry.avatars);
    entry.driver = new Driver(actorFor(entry.seat, skin), avatars, entry.driverAt.parent, entry.driverAt.contacts, entry.driverAt.scale);
    entry.avatars = held();
    entry.driver.actor.root.visible = visible;
    entry.shown = shown;
    // The new driver casts shadows like the car it sits in.
    const on = entry.shadows;
    entry.shadows = !on;
    castShadows(entry, on);
  }

  function buildPack(r: GridBody, spec: CarSpec, loader: CarViewDeps["loader"]): Entry {
    const module = r.class === "kart" ? "racer-kart" : "racer-craft";
    const kind = r.class;
    const spawned = loader.spawn(module, { variant: spec.variant, detail: "near", ...seatFinish(r.seat, r.finish),
      glow: kind === "scifi" ? r.finish?.glow ?? seatColor(r.seat) : "#ffb15c" });
    const glow = deps.materials.unlit.clone();
    glow.color.setScalar(kind === "scifi" ? 0.55 : 0.7);
    const rig = rigFromPack(spawned, { lit: deps.materials.lit, paint: paintOf(r.seat), glow });
    const rest = new Map<Object3D, Quaternion>();
    const restPos = new Map<Object3D, Vector3>();
    for (const bone of Object.values(rig.parts)) { rest.set(bone, bone.quaternion.clone()); restPos.set(bone, bone.position.clone()); }
    const s = rig.sockets;
    const contacts: Contacts = {
      seat: s.seat ?? anchor(rig.chassis, spec.seat),
      handL: s.handL ?? anchor(rig.chassis, spec.hands.left),
      handR: s.handR ?? anchor(rig.chassis, spec.hands.right),
      footL: s.footL ?? null,
      footR: s.footR ?? null,
      elbowOut: kind === "scifi" ? 0.35 : 0.42,
      knees: new Vector3(0.2, spec.seat[1] + 0.75, spec.seat[2] + 0.35),
    };
    const driver = new Driver(actorFor(r.seat, r.skin), avatars, rig.chassis, contacts, 1);
    const driverAt = { parent: rig.chassis as Object3D, contacts, scale: 1 };
    return {
      key: keyOf(r), seat: r.seat, kind, spec, root: rig.root, chassis: rig.chassis, pivotY: kind === "scifi" ? spec.hoverHeight + 0.3 : 0.35,
      rig, vehicle: null, steerPivot: rig.parts.steer ?? null, rest, restPos, driver, avatars: held(), skin: r.skin, shown: shownSkin(r.seat, r.skin, avatars), driverAt, acting: new RacerActing(CLASS_FEEL[kind], spec.seat, spec.wheelRadius, r.seat),
      glow, owned: [glow], parked: null, away: 0, faded: null, fadeMaterial: null, shadows: true,
    };
  }

  function buildRegular(r: GridBody, spec: CarSpec, loader: CarViewDeps["loader"]): Entry {
    const id = vehicleOf(spec.variant) ?? "sports/american/1";
    const info = vehicleInfo(id);
    const vehicle = spawnVehicle(loader as unknown as VehicleLoader, {
      variant: id,
      ...seatFinish(r.seat, r.finish),
      spoiler: raceSpoiler(spec.variant),
      lod: "near",
    }, true, deps.materials.unlit);
    // Race trim: the panes come out, so the driver is seen from the chase camera on every tier (the city's glass
    // shows a seated driver only through multisampling, which the phone tier does not use).
    vehicle.object.traverse(node => { if (node.name === "glass") node.visible = false; });
    const root = new Group();
    root.name = "racer";
    const chassis = new Group();
    chassis.name = "chassis";
    root.add(chassis);
    chassis.add(vehicle.object);
    const sockets = info.sockets as unknown as Record<string, { position: readonly number[] }>;
    const driverSeat = info.seatPlacements[0];
    if (!driverSeat) throw new Error("Race vehicle has no driver seat: " + id);
    const hips = driverSeat.hips.position;
    const point = (name: string, fallback: readonly number[]) => (sockets[name]?.position ?? fallback) as readonly number[];
    const left = point("steerLeft", [hips[0] + 0.18, hips[1] + 0.45, hips[2] + 0.5]);
    const right = point("steerRight", [hips[0] - 0.18, hips[1] + 0.45, hips[2] + 0.5]);
    // A pivot at the steering wheel's centre turns the grips with the steer (the wheel itself is modelled fixed).
    const steerPivot = new Object3D();
    steerPivot.position.set((left[0] + right[0]) / 2, (left[1] + right[1]) / 2, (left[2] + right[2]) / 2);
    steerPivot.quaternion.setFromAxisAngle(X, -0.35);
    chassis.add(steerPivot);
    steerPivot.updateMatrixWorld(true);
    const handL = new Object3D();
    const handR = new Object3D();
    steerPivot.add(handL, handR);
    handL.position.copy(steerPivot.worldToLocal(_v.set(left[0], left[1], left[2])));
    handR.position.copy(steerPivot.worldToLocal(_v.set(right[0], right[1], right[2])));
    const contacts: Contacts = {
      seat: anchor(chassis, hips as unknown as [number, number, number]),
      handL, handR,
      footL: anchor(chassis, point("pedalLeft", [hips[0] + 0.1, 0.12, hips[2] + 0.75]) as [number, number, number]),
      footR: anchor(chassis, point("pedalRight", [hips[0] - 0.1, 0.12, hips[2] + 0.75]) as [number, number, number]),
      elbowOut: 0.38,
      knees: new Vector3(0.18, hips[1] + 0.6, hips[2] + 0.35),
    };
    const roof = spec.height;
    const scale = Math.min(1, Math.max(0.78, (roof - hips[1] - 0.05) / 0.91));
    const driver = new Driver(actorFor(r.seat, r.skin), avatars, chassis, contacts, scale);
    const driverAt = { parent: chassis as Object3D, contacts, scale };
    return {
      key: keyOf(r), seat: r.seat, kind: "regular", spec, root, chassis, pivotY: 0.5, rig: null, vehicle, steerPivot,
      rest: new Map([[steerPivot, steerPivot.quaternion.clone()]]), restPos: new Map(), driver, avatars: held(), skin: r.skin, shown: shownSkin(r.seat, r.skin, avatars), driverAt,
      acting: new RacerActing(CLASS_FEEL.regular, hips as unknown as [number, number, number], spec.wheelRadius, r.seat),
      glow: null, owned: [], parked: null, away: 0, faded: null, fadeMaterial: null, shadows: true,
    };
  }

  function build(r: GridBody): Entry {
    const spec = carSpec(r.class, r.variant);
    const ownedLoader = deps.createVehicleLoader?.();
    const loader = ownedLoader ?? deps.loader;
    try {
      const entry = r.class === "regular" ? buildRegular(r, spec, loader) : buildPack(r, spec, loader);
      entry.finish = r.finish;
      if (ownedLoader) entry.owned.push(ownedLoader);
      object.add(entry.root);
      return entry;
    } catch (error) {
      ownedLoader?.dispose();
      throw error;
    }
  }

  function clearFaded(entry: Entry): void {
    entry.away = 0;
    if (!entry.faded) return;
    entry.faded.removeFromParent();
    entry.faded.geometry.dispose();
    entry.faded = null;
  }
  function release(entry: Entry): void {
    clearFaded(entry);
    entry.fadeMaterial?.dispose();
    entry.fadeMaterial = null;
    entry.driver.dispose();
    releaseAvatars(entry.avatars);
    entry.rig?.dispose();
    entry.cabin?.dispose();
    entry.vehicle?.dispose();
    entry.root.removeFromParent();
    for (const m of entry.owned) m.dispose();
  }

  function ensure(r: GridBody): Entry {
    const key = keyOf(r);
    let entry = entries.get(r.seat);
    if (entry && (entry.key !== key || entry.finish !== r.finish)) {
      release(entry);
      entry = undefined;
    }
    if (!entry) {
      entry = build(r);
      entries.set(r.seat, entry);
    } else if (entry.skin !== r.skin) reskin(entry, r.skin);
    return entry;
  }

  function castShadows(entry: Entry, on: boolean): void {
    if (entry.shadows === on) return;
    entry.shadows = on;
    entry.root.traverse(node => {
      const mesh = node as Mesh;
      if (mesh.isMesh && mesh.name !== "glass") mesh.castShadow = on && mesh.name !== "racer-glow";
    });
  }

  function dropUnseen(entry: Entry, seat: number): void {
    if (!seen.has(seat)) { release(entry); entries.delete(seat); }
  }

  function turnPart(entry: Entry, part: Object3D | null | undefined, axis: Vector3, angle: number): void {
    if (!part) return;
    const rest = entry.rest.get(part);
    if (!rest) return;
    part.quaternion.copy(rest).multiply(_q.setFromAxisAngle(axis, angle));
  }

  function animate(entry: Entry, r: CarsRacer, frame: CarsFrame): void {
    const a = entry.acting;
    // The sprung body about a pivot near its centre of mass.
    const body = a.body;
    _q.setFromAxisAngle(Z, body.roll).premultiply(_e.setFromAxisAngle(X, body.pitch));
    if (body.wobble) _q.premultiply(_e.setFromAxisAngle(Y, body.wobble));
    entry.chassis.quaternion.copy(_q);
    _v.set(0, entry.pivotY, 0).applyQuaternion(_q);
    entry.chassis.position.set(-_v.x, entry.pivotY - _v.y + body.lift + a.droop * 0.5, -_v.z);

    const p = entry.rig?.parts ?? NO_PARTS;
    if (entry.kind === "kart") {
      turnPart(entry, p.steerFL, Y, a.wheelAngle);
      turnPart(entry, p.steerFR, Y, a.wheelAngle);
      for (const name of WHEELS) turnPart(entry, p[name], X, a.roll);
      // Wheels hang from the unsprung root: in the air they drop away from the body (the body is lifted instead).
      for (const name of HANGERS) {
        const part = p[name];
        if (!part) continue;
        const rest = entry.restPos.get(part);
        if (rest) part.position.set(rest.x, rest.y - a.droop * 0.5, rest.z);
      }
      turnPart(entry, entry.steerPivot, Z, -a.wheelTurn);
      // Each kart's moving detail: the exhaust and the stacks shake with the engine, the wing tilts under braking,
      // the aerial sways with the load.
      const t = frame.time + entry.seat * 0.37;
      const rev = 0.35 + r.throttle * 0.65;
      if (p.exhaust) {
        turnPart(entry, p.exhaust, X, Math.sin(t * 47) * 0.06 * rev);
        p.exhaust.quaternion.multiply(_e.setFromAxisAngle(Z, Math.sin(t * 39) * 0.05 * rev));
      }
      turnPart(entry, p.stackL, X, Math.sin(t * 43) * 0.08 * rev);
      turnPart(entry, p.stackR, X, Math.sin(t * 43 + 1.7) * 0.08 * rev);
      turnPart(entry, p.wing, X, a.brake * 0.5);
      if (p.antenna) {
        const sway = Math.max(-0.34, Math.min(0.34, -r.accel * 0.025 + Math.sin(t * 7.5) * 0.06 * (0.3 + r.speedNorm)));
        turnPart(entry, p.antenna, X, sway);
        p.antenna.quaternion.multiply(_e.setFromAxisAngle(Z, Math.max(-0.34, Math.min(0.34, r.lateral * 0.02))));
      }
    } else if (entry.kind === "scifi") {
      // The yoke tips forward on the throttle, back on the brake, and rolls with the steer.
      const tilt = r.throttle * 0.18 - r.brake * 0.25;
      turnPart(entry, p.gripL, X, tilt);
      p.gripL?.quaternion.multiply(_e.setFromAxisAngle(Z, -a.wheelTurn * 0.6));
      turnPart(entry, p.gripR, X, tilt);
      p.gripR?.quaternion.multiply(_e.setFromAxisAngle(Z, -a.wheelTurn * 0.6));
      // Air brakes: the flap on the inside of the turn rises; both rise on the brake.
      // Gliding, the vanes swing wide open and steer the glide.
      const open = a.glide * 1.05;
      turnPart(entry, p.flapL, X, -(Math.max(0, r.steer) * 0.55 + r.brake * 0.5 + open + r.steer * 0.25 * a.glide));
      turnPart(entry, p.flapR, X, -(Math.max(0, -r.steer) * 0.55 + r.brake * 0.5 + open - r.steer * 0.25 * a.glide));
      // Each craft's own detail: a rudder vane, canards that pitch, shutters that open on a boost.
      turnPart(entry, p.vane, Y, -r.steer * 0.5);
      turnPart(entry, p.canardL, X, Math.min(0.55, r.brake * 0.55 + Math.max(0, -r.accel) * 0.02));
      turnPart(entry, p.canardR, X, Math.min(0.55, r.brake * 0.55 + Math.max(0, -r.accel) * 0.02));
      turnPart(entry, p.shutterL, X, r.boost.level * 0.95);
      turnPart(entry, p.shutterR, X, r.boost.level * 0.95);
    } else if (entry.vehicle) {
      entry.vehicle.setWheels(a.roll, a.wheelAngle);
      // Tail lamps always lit in a race (they glow at dusk and night), brakes on top.
      LAMPS.head = true;
      LAMPS.brake = a.brake > 0.5;
      LAMPS.reverse = r.speed < -0.5;
      entry.vehicle.setLamps(LAMPS);
      entry.vehicle.tick(frame.time);
      turnPart(entry, entry.steerPivot, Z, -a.wheelTurn);
    }
    if (entry.glow) {
      const level = entry.kind === "scifi" ? 0.55 + a.thrust * 0.9 : 0.7 + a.brake * 1.6;
      entry.glow.color.setScalar(level);
    }
    // Being put back on the track: blink. Knocked out: gone once it has coasted for a moment (the effects puff).
    entry.root.visible = (!r.recovering || Math.floor(frame.time * 10) % 2 === 0) && !(r.out && r.outFor > OUT_SHOW);
  }

  /**
   * A racer whose page is away (hidden or offline) waits where it stopped: after a moment (the driver slumps) the car
   * and its driver are baked, as they stand, into one faded stand-in in their own colours and number, on the same
   * blended material path as the ghost (no new shader): no shadow, no driver posing. It goes when they are back.
   */
  function awayState(entry: Entry, r: CarsRacer, dt: number): void {
    if (r.present !== false) {
      if (entry.away > 0) clearFaded(entry);
      return;
    }
    entry.away += dt;
    if (!entry.faded && entry.away >= AWAY_BAKE) entry.faded = bakeFaded(entry);
    if (!entry.faded) return;
    entry.root.visible = false;
    entry.faded.position.copy(entry.root.position);
    entry.faded.quaternion.copy(entry.root.quaternion);
    // From nearly solid to the ghost's opacity within 0.4 s: the player sees the car fade, not vanish.
    entry.fadeMaterial!.opacity = 0.8 - 0.42 * Math.min(1, (entry.away - AWAY_BAKE) / 0.4);
  }

  function bakeFaded(entry: Entry): Mesh {
    entry.root.updateMatrixWorld(true);
    _m.copy(entry.root.matrixWorld).invert();
    const positions: number[] = [], colors: number[] = [];
    const v = new Vector3(), local = new Matrix4();
    entry.root.traverse(node => {
      const mesh = node as Mesh;
      if (!mesh.isMesh || !mesh.visible) return;
      for (let p = mesh.parent; p && p !== entry.root; p = p.parent) if (!p.visible) return;
      const g = mesh.geometry, pos = g.attributes.position, col = g.attributes.color, index = g.index;
      if (!pos) return;
      const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as Material & { color?: Color };
      const tint = material.color ?? WHITE;
      const skinned = (mesh as SkinnedMesh).isSkinnedMesh ? (mesh as SkinnedMesh) : null;
      local.multiplyMatrices(_m, mesh.matrixWorld);
      const count = index ? index.count : pos.count;
      for (let i = 0; i < count; i++) {
        const k = index ? index.getX(i) : i;
        if (skinned) skinned.getVertexPosition(k, v);
        else v.fromBufferAttribute(pos, k);
        v.applyMatrix4(local);
        positions.push(v.x, v.y, v.z);
        colors.push((col ? col.getX(k) : 1) * tint.r, (col ? col.getY(k) : 1) * tint.g, (col ? col.getZ(k) : 1) * tint.b);
      }
    });
    const gain = colors.reduce((peak, value) => Math.max(peak, value), 1);
    if (gain > 1) for (let i = 0; i < colors.length; i++) colors[i] /= gain;
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    // The car's own copy of the set's blended material (same shader), disposed with the car, not kept in the set.
    if (!entry.fadeMaterial) {
      entry.fadeMaterial = deps.materials.unlitAlpha.clone();
    }
    entry.fadeMaterial.color.setScalar(gain);
    const faded = new Mesh(geometry, entry.fadeMaterial);
    faded.name = "away";
    faded.renderOrder = 3;
    object.add(faded);
    return faded;
  }

  return {
    object,
    setAvatars(next) {
      avatars = next;
      adoptAvatars(next);
      for (const entry of entries.values()) reskin(entry, entry.skin);
    },
    prepare(racers) {
      for (const r of racers) ensure(r);
      for (const seat of [...entries.keys()]) if (!racers.some(r => r.seat === seat)) { release(entries.get(seat)!); entries.delete(seat); }
    },
    update(frame, dt) {
      for (const list of byseat) if (list) list.length = 0;
      for (let i = 0; i < frame.events.length; i++) {
        const e = frame.events[i];
        if (e.seat >= 0) (byseat[e.seat] ??= []).push(e);
        else for (const racer of frame.racers) (byseat[racer.seat] ??= []).push(e);
        // The thrower of a hit pumps a fist.
        if (e.type === "itemHit" && e.other !== undefined && e.other !== e.seat) entries.get(e.other)?.acting.landed();
      }
      seen.clear();
      for (const r of frame.racers) {
        seen.add(r.seat);
        const entry = ensure(r);
        // Phone tier: only the cars driven on this screen cast sun shadows, and rivals' city cars use the pack's
        // mid detail (one body and one paint draw instead of the articulated near model's surfaces).
        const mine = deps.tier === "desktop" || frame.local.includes(r.seat);
        castShadows(entry, mine);
        if (entry.vehicle) {
          // Rivals within about 30 m of a local car keep the near model (its driver shows through open panes);
          // farther ones take the mid detail, whose tinted panes are part of the body.
          let close = mine;
          if (!close) {
            for (let l = 0; l < frame.local.length; l++) {
              let me: CarsRacer | null = null;
              for (let j = 0; j < frame.racers.length; j++) if (frame.racers[j].seat === frame.local[l]) me = frame.racers[j];
              if (!me) continue;
              const d = Math.hypot(me.position[0] - r.position[0], me.position[2] - r.position[2]);
              if (d < (entry.vehicle.lod === "near" ? 36 : 30)) close = true;
            }
          }
          const lod = close ? "near" : "mid";
          if (entry.vehicle.lod !== lod) {
            entry.cabin?.dispose();
            entry.cabin = undefined;
            entry.vehicle.configure(lod, "intact");
            entry.vehicle.object.traverse(node => { if (node.name === "glass") node.visible = false; });
            entry.shadows = !entry.shadows;
            castShadows(entry, mine);
          }
        }
        if (entry.parked) {
          clearFaded(entry);
          const p = entry.parked;
          entry.root.position.set(p.x, p.y, p.z);
          entry.root.quaternion.setFromAxisAngle(Y, p.heading);
          entry.root.visible = true;
          continue;
        }
        entry.root.position.set(r.position[0], r.position[1], r.position[2]);
        entry.root.quaternion.set(r.rotation[0], r.rotation[1], r.rotation[2], r.rotation[3]);
        entry.acting.update(r, byseat[r.seat] ?? NONE, frame.paused ? 0 : dt, frame.time, frame.phase);
        // An item hit's ride: the whole car rolls, flips or spins about its middle, and lifts.
        const flip = entry.acting.flip;
        if (flip.roll || flip.pitch || flip.yaw || flip.lift) {
          _q.setFromAxisAngle(Z, flip.roll).premultiply(_e.setFromAxisAngle(X, flip.pitch)).premultiply(_e.setFromAxisAngle(Y, flip.yaw));
          const mid = entry.spec.height * 0.5 + entry.spec.hoverHeight;
          _v.set(0, mid, 0).applyQuaternion(_q);
          // Keep the middle where it was: position += R0 (p - Q p), then lift along the car's up.
          _v2.set(-_v.x, mid - _v.y + flip.lift, -_v.z).applyQuaternion(entry.root.quaternion);
          entry.root.position.add(_v2);
          entry.root.quaternion.multiply(_q);
        }
        animate(entry, r, frame);
        awayState(entry, r, frame.paused ? 0 : dt);
      }
      entries.forEach(dropUnseen);
      if (frame.ghosts?.length || ghosts) (ghosts ??= createGhosts(deps)).update(frame.ghosts ?? NONE_RACERS);
      object.updateMatrixWorld(true);
      // Phone tier: rivals' drivers are posed every other frame (half the IK cost; they are small on screen).
      tick++;
      for (const entry of entries.values()) {
        if (!entry.root.visible || entry.parked) continue;
        // Rivals are posed at half rate unless right beside a local car (12 m), a quarter beyond 70 m; always
        // half on the phone tier. Their poses change slowly next to the frame rate; the IK is the costliest part.
        if (!frame.local.includes(entry.seat)) {
          const far = farFromLocal(entry.root.position, frame);
          const every = far > 70 ? 4 : far > 12 || deps.tier === "mobile" ? 2 : 1;
          if ((tick + entry.seat) % every) continue;
        }
        entry.driver.pose(entry.acting.acting);
      }
    },
    root(seat) {
      return entries.get(seat)?.root ?? null;
    },
    park(seat, at) {
      const entry = entries.get(seat);
      if (!entry) return;
      entry.parked = at ? { ...at } : null;
      entry.driver.actor.root.visible = !at;
      if (at) {
        // Parked and empty: wheels straight, body settled.
        entry.acting.reset();
        entry.chassis.position.set(0, 0, 0);
        entry.chassis.quaternion.identity();
        for (const [part, rest] of entry.rest) part.quaternion.copy(rest);
        entry.root.position.set(at.x, at.y, at.z);
        entry.root.quaternion.setFromAxisAngle(Y, at.heading);
        entry.root.updateMatrixWorld(true);
      }
    },
    head(seat, out) {
      const entry = entries.get(seat);
      return entry ? entry.driver.head(out) : null;
    },
    cabin(seat) {
      openCabin?.inside();
      openCabin = undefined;
      const entry = seat === null ? undefined : entries.get(seat);
      if (entry?.vehicle) {
        openCabin = entry.cabin ??= new Cabin(entry.vehicle.object, entry.spec);
        openCabin.inside(entry.driver);
      }
    },
    cockpit(seat, camera, aspect, boost) {
      const entry = entries.get(seat);
      if (!entry) return;
      const { chassis, driver, kind } = entry;
      const hand = entry.spec.hands.left;
      let pitch: number, halfHeight: number;
      if (entry.vehicle) {
        const cabin = entry.cabin ??= new Cabin(entry.vehicle.object, entry.spec);
        driver.cockpitEye(_v, 0);
        cabin.placeEye(_v);
        pitch = cabin.pitch;
        halfHeight = cabin.halfHeight(aspect);
      } else {
        const fit = kind === "kart" ? OPEN_COCKPIT.kart : OPEN_COCKPIT.scifi;
        driver.cockpitEye(_v, fit.rise);
        const dip = Math.atan2(_v.y - hand[1] + fit.belowGrip, hand[2] - _v.z - fit.behindGrip);
        const tuck = Math.max(0, Math.min(0.64, dip - fit.pitch - fit.leanRoom));
        pitch = fit.pitch + tuck * 0.6;
        halfHeight = Math.max(Math.tan(fit.halfFov + tuck * 0.55), fit.halfWidth / aspect);
      }
      chassis.localToWorld(_v);
      chassis.getWorldQuaternion(_q);
      _v2.set(0, -Math.sin(pitch), Math.cos(pitch)).applyQuaternion(_q);
      camera.x = _v.x; camera.y = _v.y; camera.z = _v.z;
      camera.tx = _v.x + _v2.x; camera.ty = _v.y + _v2.y; camera.tz = _v.z + _v2.z;
      // A little bank cues the corner while keeping the horizon readable through contact.
      const rightY = _v2.set(-1, 0, 0).applyQuaternion(_q).y;
      camera.roll = 0.28 * Math.asin(Math.max(-1, Math.min(1, rightY)));
      // Preserve vertical room for hands on wide panes and horizontal room on narrow ones.
      camera.fov = 2 * Math.atan(halfHeight) * 180 / Math.PI + 4 * Math.min(1, boost);
    },
    warm() {
      return [...entries.values()].map(e => e.root);
    },
    stats() {
      let draws = 0;
      let triangles = 0;
      object.traverseVisible(node => {
        const mesh = node as Mesh;
        if (!mesh.isMesh) return;
        draws++;
        const g = mesh.geometry as BufferGeometry;
        const count = g.index ? g.index.count : g.attributes.position.count;
        triangles += Math.min(count, g.drawRange.count) / 3;
      });
      return { draws, triangles: Math.round(triangles) };
    },
    dispose() {
      for (const entry of entries.values()) release(entry);
      entries.clear();
      paints.clear(); // tints belong to the material set (cached there)
      ghosts?.dispose();
      object.removeFromParent();
    },
  };
}

/** Distance from a point to the nearest local car (metres, in the ground plane). */
function farFromLocal(at: Vector3, frame: CarsFrame): number {
  let best = Infinity;
  for (let l = 0; l < frame.local.length; l++) {
    for (let j = 0; j < frame.racers.length; j++) {
      const r = frame.racers[j];
      if (r.seat !== frame.local[l]) continue;
      const dx = r.position[0] - at.x, dz = r.position[2] - at.z;
      best = Math.min(best, Math.sqrt(dx * dx + dz * dz));
    }
  }
  return best;
}

function keyOf(r: Pick<CarsRacer, "class" | "variant" | "skin">): string {
  // The skin is not part of the car: a new skin swaps the driver only (see `reskin`).
  return `${r.class}/${variantId(r.class, r.variant)}`;
}

/** A fixed point on a body. */
function anchor(parent: Object3D, at: readonly number[]): Object3D {
  const o = new Object3D();
  o.position.set(at[0], at[1], at[2]);
  parent.add(o);
  return o;
}
