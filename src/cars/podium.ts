// The podium: three steps on the start straight, the top three drivers standing on them and acting by place (the
// winner hops and lifts the cup, second and third clap and wave), the others beside it (polite claps, slumps),
// every car parked behind its driver, confetti, and camera points core can cut between.
import { Group, Matrix4, Object3D, Quaternion, Vector3, type Bone } from "three";
import type { Podium, PodiumDeps, PodiumShot, Vec3 } from "../seams/cars";
import { seatColor } from "../seams/cars";
import { sampleClip, type MergedAvatarActor } from "../kit3d/avatar-playback";
import { Limb } from "../packs/vehicles-kit/_shared/occupant-limb";
import { StaticBatch } from "../kit3d/packs";
import { QuadBatch } from "../fx/batch";
import { adoptAvatars, driverSkin, releaseAvatars, retainAvatars, shownSkin } from "./skins";

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const _q = new Quaternion();
const _r = new Quaternion();
const _t = new Vector3();
const _h = new Vector3();
const _w = new Quaternion();
const _c = new Vector3();
const _right = new Vector3();
const _up = new Vector3();

/** Step tops in podium space (+Z faces the camera; second on the viewer's left at -X), from `race-podium`. */
const STEPS: readonly Vec3[] = [[0, 1.15, 0], [-2.66, 0.83, 0], [2.66, 0.63, 0]];

/** Metres from the pole row to the podium: far enough that the cameras stand past the start-light gantry. */
const AHEAD = 27;
/** Where the fourth to eighth stand (podium space) and where their cars park, all within 5.5 m of the centre line. */
const OTHERS: readonly [number, number][] = [[-4.5, 1.7], [4.5, 1.7], [-5.3, -0.4], [5.3, -0.4], [-4.9, -2.3]];
const BAYS: readonly [number, number][] = [[-4.4, -8.2], [4.4, -8.2], [-1.5, -8.6], [1.5, -8.6], [0, -11.4]];

type Mood = "winner" | "second" | "third" | "polite" | "slump";

function turn(quat: Float32Array, bone: number, axis: Vector3, angle: number): void {
  if (Math.abs(angle) < 1e-5) return;
  _q.fromArray(quat, bone * 4);
  _r.setFromAxisAngle(axis, angle);
  _q.multiply(_r).toArray(quat, bone * 4);
}

/** A standing driver: the official idle clip, spine and head layers, and arm IK to cheer, clap and wave. */
class Stander {
  readonly root = new Group();
  private readonly bones: readonly Bone[];
  private readonly arms: { limb: Limb; sign: number }[];
  private readonly phase: number;
  constructor(readonly actor: MergedAvatarActor, private readonly deps: PodiumDeps, readonly mood: Mood, seed: number,
              /** The skin asked for and the one shown (the seat's outfit until the avatars hold the asked one). */
              readonly skin = "", readonly shown = "", readonly seat = 0) {
    retainAvatars(deps.avatars);
    this.bones = actor.official.bones;
    const named = (name: string) => this.bones.find(b => b.name === `mixamorig:${name}`)!;
    this.arms = (["Left", "Right"] as const).map(side => ({
      sign: side === "Left" ? 1 : -1,
      limb: Limb.fromSkin(named(`${side}Arm`), named(`${side}ForeArm`), named(`${side}Hand`), actor.mesh, false),
    }));
    this.root.add(actor.root);
    this.phase = seed * 1.37;
  }

  /** `cup` is the trophy's world position when this driver lifts it. */
  pose(time: number, cup: Object3D | null): void {
    const kit = this.deps.avatars.kits.get(this.actor.official.template);
    if (!kit) return;
    const { rig, bank, scratch } = kit;
    const b = rig.b;
    const t = time + this.phase;
    sampleClip(bank.get("core_idle"), t, scratch, 1);
    const q = scratch.quat;
    const mood = this.mood;
    let hop = 0;
    if (mood === "winner") {
      hop = Math.max(0, Math.sin(t * 5.2)) * 0.22;
      turn(q, b.Spine1, X, -0.12);
      turn(q, b.Neck, X, -0.2);
      turn(q, b.Head, X, -0.15);
    } else if (mood === "second" || mood === "third") {
      turn(q, b.Spine1, X, 0.05);
      // Look toward the winner in the middle.
      turn(q, b.Neck, Y, (mood === "second" ? -1 : 1) * -0.35);
      turn(q, b.Head, Y, (mood === "second" ? -1 : 1) * -0.25);
      hop = Math.max(0, Math.sin(t * 3.1)) * 0.05;
    } else if (mood === "slump") {
      turn(q, b.Spine, X, 0.18);
      turn(q, b.Spine1, X, 0.18);
      turn(q, b.Neck, X, 0.3);
      turn(q, b.Head, X, 0.25);
      turn(q, b.Head, Y, Math.sin(t * 0.6) * 0.25);
    } else {
      turn(q, b.Neck, Y, Math.sin(t * 0.5) * 0.2);
    }
    scratch.fk();
    scratch.write(this.bones);
    this.actor.root.position.set(0, hop, 0);
    this.root.updateWorldMatrix(true, true);

    // Arm targets in the driver's own space (+Z ahead of them, +X their left).
    const targets: (Vector3 | null)[] = [null, null];
    if (mood === "winner") {
      if (cup && Math.sin(t * 0.9) > -0.2) {
        // Both hands on the cup's handles, held high.
        cup.position.set(0, 2.05 + hop + Math.sin(t * 5.2) * 0.04, 0.12);
        targets[0] = new Vector3(0.13, 2.08 + hop, 0.12);
        targets[1] = new Vector3(-0.13, 2.08 + hop, 0.12);
        cup.visible = true;
      } else {
        if (cup) cup.visible = false;
        const wave = Math.sin(t * 7) * 0.12;
        targets[0] = new Vector3(0.36 + wave, 1.95 + hop, 0.15);
        targets[1] = new Vector3(-0.36 + wave, 1.95 + hop, 0.15);
      }
    } else if (mood === "second" || mood === "third" || mood === "polite") {
      // Clapping in front of the chest, a wave now and then for second and third.
      const rate = mood === "polite" ? 2.6 : 3.6;
      const gap = 0.03 + Math.abs(Math.sin(t * rate * Math.PI)) * 0.18;
      const waving = mood !== "polite" && Math.sin(t * 0.8) > 0.55;
      targets[0] = new Vector3(gap, 1.28 + hop, 0.32);
      targets[1] = waving ? new Vector3(-0.42 + Math.sin(t * 8) * 0.1, 1.85 + hop, 0.12) : new Vector3(-gap, 1.28 + hop, 0.32);
    }
    this.root.getWorldQuaternion(_w);
    for (let k = 0; k < 2; k++) {
      const target = targets[k];
      if (!target) continue;
      const { limb, sign } = this.arms[k];
      this.root.localToWorld(target);
      this.root.localToWorld(_h.set(sign * 0.55, 1.1 + hop, -0.1));
      limb.solve(target, _h, _w);
    }
    for (let i = 0; i < this.bones.length; i++) {
      this.bones[i].position.toArray(scratch.pos, i * 3);
      this.bones[i].quaternion.toArray(scratch.quat, i * 4);
    }
    scratch.fk();
    scratch.solveHelpers();
    scratch.write(this.bones);
  }

  dispose(): void {
    this.actor.dispose();
    this.root.removeFromParent();
    releaseAvatars(this.deps.avatars);
  }
}

export function createPodium(deps: PodiumDeps): Podium {
  /** The game's avatars; `setAvatars` replaces them for the next show (a party member's late skin). */
  let avatars: PodiumDeps["avatars"] & { has?(id: string): boolean } = deps.avatars;
  adoptAvatars(avatars);
  /** A stander for a seat, in the skin the current avatars show for it. */
  function standerFor(seat: number, skin: string, mood: Mood): Stander {
    const shown = shownSkin(seat, skin, avatars);
    let actor: MergedAvatarActor;
    try { actor = avatars.createActor(shown); }
    catch { actor = avatars.createActor(driverSkin(seat)); }
    return new Stander(actor, { ...deps, avatars }, mood, seat, skin, shown, seat);
  }
  const object = new Group();
  object.name = "podium";
  object.visible = false;
  deps.parent.add(object);
  // The rostrum and the cup, built once.
  const batch = new StaticBatch();
  deps.loader.bake(batch, "race-podium", { kind: "podium" }, new Matrix4());
  const rostrum = batch.build(deps.materials);
  object.add(...rostrum);
  const cupBatch = new StaticBatch();
  deps.loader.bake(cupBatch, "race-podium", { kind: "trophy" }, new Matrix4().makeTranslation(0, -0.2, 0));
  const cup = new Group();
  cup.add(...cupBatch.build(deps.materials));
  cup.visible = false;
  // The podium's own copy of the set's unlit material (same shader), disposed with the podium.
  const confettiMaterial = deps.materials.unlit.clone();
  const confetti = new QuadBatch(deps.tier === "mobile" ? 160 : 360, confettiMaterial, "podium-confetti");
  object.add(confetti.mesh);

  let standers: Stander[] = [];
  let parked: number[] = [];
  let time = 0;
  const frame = { x: 0, y: 0, z: 0, heading: 0 };
  const flakes = Array.from({ length: deps.tier === "mobile" ? 80 : 180 }, (_, i) => ({
    x: (Math.sin(i * 12.9898) * 43758.5453) % 1, z: (Math.sin(i * 78.233) * 12345.678) % 1, phase: i * 0.37, hue: i % 8,
  }));

  /** Podium space (+Z toward the camera) to world. */
  const toWorld = (local: Vector3): Vector3 => object.localToWorld(local);

  function place(grid: PodiumDeps["grid"]): void {
    if (!grid || !grid.length) return;
    // The pole row's centre, AHEAD metres along the race (the wide shot then stands past the start gantry) (core's yaw: forward = (-sin yaw, 0, -cos yaw)), facing back
    // down the straight toward the grid.
    const a = grid[0], b = grid[1] ?? grid[0];
    const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw);
    frame.x = (a.x + b.x) / 2 + fx * AHEAD;
    frame.z = (a.z + b.z) / 2 + fz * AHEAD;
    frame.y = (a.y + b.y) / 2;
    frame.heading = Math.atan2(-fx, -fz);
    object.position.set(frame.x, frame.y, frame.z);
    object.quaternion.setFromAxisAngle(Y, frame.heading);
    object.updateMatrixWorld(true);
  }
  place(deps.grid);

  function clear(): void {
    for (const s of standers) s.dispose();
    standers = [];
    for (const seat of parked) deps.cars?.park(seat, null);
    parked = [];
    cup.removeFromParent();
  }

  function park(seat: number, local: Vector3, heading: number): void {
    if (!deps.cars) return;
    toWorld(local);
    deps.cars.park(seat, { x: local.x, y: local.y, z: local.z, heading: frame.heading + heading });
    parked.push(seat);
  }

  return {
    object,
    place,
    setAvatars(next) {
      avatars = next;
      adoptAvatars(next);
      // Drivers already standing on the podium take a skin that arrived late, in place: same spot, mood and cup.
      standers = standers.map(old => {
        if (shownSkin(old.seat, old.skin, avatars) === old.shown) return old;
        const fresh = standerFor(old.seat, old.skin, old.mood);
        fresh.root.position.copy(old.root.position);
        fresh.root.quaternion.copy(old.root.quaternion);
        if (cup.parent === old.root) fresh.root.add(cup);
        old.root.parent?.add(fresh.root);
        old.dispose();
        return fresh;
      });
    },
    show(results) {
      clear();
      const ranked = [...results].sort((p, q) => p.place - q.place);
      ranked.forEach((entry, i) => {
        const mood: Mood = i === 0 ? "winner" : i === 1 ? "second" : i === 2 ? "third" : i < 5 ? "polite" : "slump";
        const stander = standerFor(entry.seat, entry.skin ?? driverSkin(entry.seat), mood);
        if (i < 3) {
          const [x, y, z] = STEPS[i];
          stander.root.position.set(x, y, z);
          // Cars behind the steps, nose toward the camera, a little splayed.
          park(entry.seat, new Vector3(x * 1.05, 0, -4.2 - (i === 0 ? 0.6 : 0)), (i === 1 ? -0.25 : i === 2 ? 0.25 : 0));
        } else {
          // The others stand close beside the steps (inside the road, clear of the barriers), their cars parked in
          // two rows behind the podium.
          const k = i - 3;
          const spot = OTHERS[k % OTHERS.length];
          stander.root.position.set(spot[0], 0, spot[1]);
          stander.root.quaternion.setFromAxisAngle(Y, -Math.sign(spot[0]) * 0.3);
          const bay = BAYS[k % BAYS.length];
          park(entry.seat, new Vector3(bay[0], 0, bay[1]), 0);
        }
        if (i === 0) stander.root.add(cup);
        object.add(stander.root);
        standers.push(stander);
      });
      time = 0;
      object.visible = true;
    },
    update(dt) {
      if (!object.visible) return;
      time += dt;
      object.updateMatrixWorld(true);
      for (const s of standers) s.pose(time, s.mood === "winner" ? cup : null);
    },
    beforeRender(camera) {
      if (!object.visible) return;
      camera.updateMatrixWorld();
      _right.setFromMatrixColumn(camera.matrixWorld, 0);
      _up.setFromMatrixColumn(camera.matrixWorld, 1);
      confetti.begin();
      for (const f of flakes) {
        // Falls through a 9 m wide, 6 m high column over the podium, looping, fluttering.
        const fall = (time * 0.9 + f.phase) % 6;
        _c.set(f.x * 4.5 + Math.sin(time * 2 + f.phase) * 0.3, 6.2 - fall, f.z * 2.5 + 0.5);
        toWorld(_c);
        const color = seatColor(f.hue);
        const n = parseInt(color.slice(1), 16);
        confetti.sprite(_c, 0.07, _right, _up, ((n >> 16) & 255) / 255 * 1.2, ((n >> 8) & 255) / 255 * 1.2, (n & 255) / 255 * 1.2, time * 6 + f.phase);
      }
      confetti.end();
    },
    cameras(aspect = 16 / 9) {
      const shot = (px: number, py: number, pz: number, tx: number, ty: number, tz: number, fov: number): PodiumShot => {
        const p = toWorld(new Vector3(px, py, pz));
        const t = toWorld(new Vector3(tx, ty, tz));
        return { position: [p.x, p.y, p.z], target: [t.x, t.y, t.z], fov };
      };
      // Close on the drivers: the winner's face and celebration fill the frame (the winner stands on the top step,
      // head at about 2.8 m, the cup held up to about 3.3 m).
      if (aspect < 1) {
        // Portrait: the winner whole with the cup, the face and raised arms close, then a low hero angle.
        return [
          shot(0, 2.6, 3.6, 0, 2.55, 0, 60),
          shot(0.35, 2.9, 2.1, 0, 2.85, 0, 55),
          shot(-0.9, 1.45, 2.9, 0, 2.7, 0, 62),
        ];
      }
      return [
        // The top three, waist up: second and third at the frame's edges, the winner in the middle.
        shot(0, 2.7, 5.6, 0, 2.35, 0, 38),
        // The winner's face and raised arms with the cup.
        shot(0.5, 2.95, 2.3, 0, 2.8, 0, 40),
        // Low hero angle on the winner from the side.
        shot(-1.8, 1.5, 3.0, 0, 2.8, 0, 45),
      ];
    },
    hide() {
      clear();
      object.visible = false;
    },
    dispose() {
      clear();
      for (const mesh of rostrum) mesh.geometry.dispose();
      for (const child of cup.children) (child as { geometry?: { dispose(): void } }).geometry?.dispose();
      confetti.dispose();
      confettiMaterial.dispose();
      object.removeFromParent();
    },
  };
}

