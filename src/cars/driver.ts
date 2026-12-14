// The PlayDrop avatar in the seat: the official sit clip, procedural spine, neck and head layers, then two-bone
// IK of the arms to the wheel or grips (or to a free target when a hand leaves them) and of the legs to the pedals.
import { Box3, Matrix4, Object3D, Quaternion, Vector3, type Bone } from "three";
import { sampleClip, type AvatarPlayback, type MergedAvatarActor } from "../kit3d/avatar-playback";
import { Limb } from "../packs/vehicles-kit/_shared/occupant-limb";

/** What the driver does this frame. Angles in radians; car space (+X driver's left, +Z forward). */
export interface Acting {
  /** Lean of the torso toward the driver's left (+) or right (-). */
  side: number;
  /** Forward (+) or back (-) pitch of the torso. */
  forward: number;
  /** Torso twist toward the left (+). */
  twist: number;
  /** Head turn toward the left (+), nod down (+), tilt toward the left (+). */
  yaw: number;
  pitch: number;
  roll: number;
  /** 0 = both hands on the grips; 1 = the hand is at its free target. */
  liftL: number;
  liftR: number;
  /** Free hand targets, car space. */
  freeL: Vector3;
  freeR: Vector3;
  /** Seconds, for the clip's breathing. */
  time: number;
  /** Metres the hips rise off the seat (a kart in the air). */
  seatLift: number;
}

export function restingActing(): Acting {
  return { side: 0, forward: 0, twist: 0, yaw: 0, pitch: 0, roll: 0, liftL: 0, liftR: 0, freeL: new Vector3(), freeR: new Vector3(), time: 0, seatLift: 0 };
}

/** Where the driver's contacts are: car-space objects that move with the car (sockets on its bones). */
export interface Contacts {
  seat: Object3D;
  handL: Object3D;
  handR: Object3D;
  footL: Object3D | null;
  footR: Object3D | null;
  /** Elbow and knee hints, car space. */
  elbowOut: number;
  knees: Vector3;
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const _q = new Quaternion();
const _r = new Quaternion();
const _t = new Vector3();
const _h = new Vector3();
const _p = new Vector3();
const _w = new Quaternion();
const _headFrame = new Matrix4();
const _armFit = new Matrix4();
const _worldInverse = new Matrix4();
const _headBox = new Box3();

function turn(quat: Float32Array, bone: number, axis: Vector3, angle: number): void {
  if (Math.abs(angle) < 1e-5) return;
  _q.fromArray(quat, bone * 4);
  _r.setFromAxisAngle(axis, angle);
  _q.multiply(_r).toArray(quat, bone * 4);
}

export class Driver {
  readonly bones: readonly Bone[];
  private readonly limbs: { arm: Limb; leg: Limb; sign: number; legBones: Bone[] }[];
  private readonly legCache = new Float32Array(24);
  private legAge = 0;
  private readonly hips: Bone;
  private readonly skull: Bone;
  private headBounds?: Box3;
  private armRoots?: Bone[];

  /** Place the animated arms with the first-person wheel for this draw. Restore the joint matrices from the original pose after drawing. */
  cockpitArms(fit: Matrix4 | null): void {
    this.armRoots ??= this.bones.filter(b => /^(mixamorig:(Left|Right)Arm|jointflex:(Elbow|Shoulder)Joint\.[LR])$/.test(b.name));
    if (fit) _armFit.copy(this.frame.matrixWorld).multiply(fit).multiply(_worldInverse.copy(this.frame.matrixWorld).invert());
    for (const bone of this.armRoots) {
      bone.matrixAutoUpdate = !fit;
      if (fit) bone.matrix.copy(bone.parent!.matrixWorld).invert().multiply(_armFit).multiply(bone.matrixWorld);
      else bone.updateMatrix();
      bone.updateMatrixWorld(true);
    }
  }

  /**
   * `frame` is the car-space parent of the avatar (the car's chassis); the actor's root is added to it.
   * `scale` fits the avatar to the seat (1 = a 1.75 m adult).
   */
  constructor(
    readonly actor: MergedAvatarActor,
    private readonly avatars: AvatarPlayback,
    private readonly frame: Object3D,
    private readonly contacts: Contacts,
    scale = 1,
  ) {
    this.bones = actor.official.bones;
    const named = (name: string): Bone => this.bones.find(bone => bone.name === `mixamorig:${name}`)!;
    this.hips = named("Hips");
    this.skull = named("Head");
    actor.root.scale.setScalar(scale);
    frame.add(actor.root);
    this.limbs = (["Left", "Right"] as const).map(side => ({
      sign: side === "Left" ? 1 : -1,
      legBones: [named(`${side}UpLeg`), named(`${side}Leg`), named(`${side}Foot`)],
      arm: Limb.fromSkin(named(`${side}Arm`), named(`${side}ForeArm`), named(`${side}Hand`), actor.mesh, false),
      leg: Limb.fromSkin(named(`${side}UpLeg`), named(`${side}Leg`), named(`${side}Foot`), actor.mesh, true),
    }));
  }

  /** Poses the driver for this frame. The car's matrices must be current. */
  pose(acting: Acting): void {
    const kit = this.avatars.kits.get(this.actor.official.template);
    if (!kit) return;
    const { rig, bank, scratch } = kit;
    const b = rig.b;
    sampleClip(bank.get("core_sit"), acting.time, scratch, 1);
    const q = scratch.quat;
    // Spine layers, spread over three bones so the bend reads as a body, not a hinge.
    turn(q, b.Spine, X, acting.forward * 0.35);
    turn(q, b.Spine1, X, acting.forward * 0.35);
    turn(q, b.Spine2, X, acting.forward * 0.3);
    turn(q, b.Spine, Z, -acting.side * 0.3);
    turn(q, b.Spine1, Z, -acting.side * 0.4);
    turn(q, b.Spine2, Z, -acting.side * 0.3);
    turn(q, b.Spine1, Y, acting.twist * 0.5);
    turn(q, b.Spine2, Y, acting.twist * 0.5);
    turn(q, b.Neck, Y, acting.yaw * 0.45);
    turn(q, b.Head, Y, acting.yaw * 0.55);
    turn(q, b.Neck, X, acting.pitch * 0.5);
    turn(q, b.Head, X, acting.pitch * 0.5);
    turn(q, b.Head, Z, -acting.roll);
    scratch.fk();
    scratch.write(this.bones);

    // Hips onto the seat point.
    const root = this.actor.root;
    const seat = this.contacts.seat;
    seat.updateWorldMatrix(true, false);
    this.frame.worldToLocal(seat.getWorldPosition(_t));
    root.position.copy(_t);
    root.quaternion.identity();
    root.updateWorldMatrix(true, true);
    this.frame.worldToLocal(this.hips.getWorldPosition(_h));
    root.position.add(_t.sub(_h));
    root.position.y += acting.seatLift;
    root.updateWorldMatrix(false, true);

    // Legs: the feet stay on their pedals and the hips on the seat, so a solved leg holds its local rotations;
    // re-solve only now and then, or while the driver floats off the seat (fewer world-matrix reads per frame).
    const solveLegs = this.legAge <= 0 || acting.seatLift > 0.001;
    if (solveLegs) this.frame.getWorldQuaternion(_w);
    for (let k = 0; k < 2; k++) {
      const { arm, leg, sign, legBones } = this.limbs[k];
      const hand = sign > 0 ? this.contacts.handL : this.contacts.handR;
      const lift = sign > 0 ? acting.liftL : acting.liftR;
      hand.getWorldPosition(_t);
      if (lift > 0.001) {
        _p.copy(sign > 0 ? acting.freeL : acting.freeR);
        this.frame.localToWorld(_p);
        _t.lerp(_p, Math.min(1, lift));
      }
      // Elbows out and a little down, behind the hands.
      this.frame.worldToLocal(_h.copy(_t));
      _h.set(_h.x + sign * this.contacts.elbowOut, _h.y - 0.25, _h.z - 0.35);
      this.frame.localToWorld(_h);
      arm.solve(_t, _h, _w);
      const foot = sign > 0 ? this.contacts.footL : this.contacts.footR;
      if (!foot) continue;
      if (solveLegs) {
        foot.getWorldPosition(_t);
        _h.copy(this.contacts.knees);
        _h.x *= sign;
        this.frame.localToWorld(_h);
        leg.solve(_t, _h, _w);
        for (let j = 0; j < 3; j++) legBones[j].quaternion.toArray(this.legCache, (k * 3 + j) * 4);
      } else {
        for (let j = 0; j < 3; j++) legBones[j].quaternion.fromArray(this.legCache, (k * 3 + j) * 4);
      }
    }
    this.legAge = solveLegs ? 30 : this.legAge - 1;

    // The official joint covers follow the solved arms and legs.
    for (let i = 0; i < this.bones.length; i++) {
      this.bones[i].position.toArray(scratch.pos, i * 3);
      this.bones[i].quaternion.toArray(scratch.quat, i * 4);
    }
    scratch.fk();
    scratch.solveHelpers();
    scratch.write(this.bones);
  }

  /** World position of the head. */
  head(out: Vector3): Vector3 {
    return this.skull.getWorldPosition(out);
  }

  /** Lens in chassis space. Measure the skin once, then move its head bounds with the pose. */
  cockpitEye(out: Vector3, height: number): void {
    const mesh = this.actor.mesh;
    if (!this.headBounds) {
      this.headBounds = new Box3();
      const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
      const joint = mesh.skeleton.bones.indexOf(this.skull);
      _headFrame.multiplyMatrices(mesh.skeleton.boneInverses[joint], mesh.bindMatrix);
      for (let i = 0; i < position.count; i++) {
        for (let k = 0; k < 4; k++) {
          if (skinIndex.getComponent(i, k) !== joint || skinWeight.getComponent(i, k) <= 0) continue;
          this.headBounds.expandByPoint(_p.fromBufferAttribute(position, i).applyMatrix4(_headFrame));
          break;
        }
      }
    }
    this.skull.updateWorldMatrix(true, false);
    _headFrame.copy(this.frame.matrixWorld).invert().multiply(this.skull.matrixWorld);
    _headBox.copy(this.headBounds).applyMatrix4(_headFrame);
    out.setFromMatrixPosition(_headFrame);
    out.y += height * this.actor.root.scale.y;
    out.z = Math.max(out.z + 0.16 * this.actor.root.scale.z, _headBox.max.z + 0.003);
  }

  dispose(): void {
    this.actor.dispose();
  }
}
