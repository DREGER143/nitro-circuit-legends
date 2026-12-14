// Seat a posed official skin by its hip bone and solve hands, feet and joint covers in the sprung vehicle frame.
import { Quaternion, Vector3, type Bone, type Object3D, type SkinnedMesh } from "three";
import type { StreetVehicle } from "./street-vehicle";
import { Limb } from "./occupant-limb";

// The game supplies the sampled pose buffer and its joint-cover solver.
interface SeatPose {
  readonly rig: {
    readonly b: Record<"Hips" | "Spine" | "Spine1" | "Spine2" | "Neck" | "Head", number>;
    readonly restQuat: Float32Array;
  };
  readonly pos: Float32Array;
  readonly quat: Float32Array;
  fk(): { solveHelpers(): void };
  write(bones: readonly Bone[]): void;
}

const target = new Vector3();
const hint = new Vector3();
const hip = new Vector3();
const scale = new Vector3();
const orientation = new Quaternion();

export class SeatRig {
  readonly bones: Bone[] = [];
  readonly limbs;
  readonly hips: Bone;
  constructor(readonly root: Object3D, mesh: SkinnedMesh, readonly pose: SeatPose) {
    root.traverse(node => {
      if ((node as Bone).isBone) this.bones.push(node as Bone);
    });
    const bone = (name: string) => this.bones.find(node => node.name === "mixamorig:" + name)!;
    this.hips = bone("Hips");
    this.limbs = (["Left", "Right"] as const).map(side => ({
      side, sign: side === "Left" ? 1 : -1,
      arm: Limb.fromSkin(bone(side + "Arm"), bone(side + "ForeArm"), bone(side + "Hand"), mesh, false),
      leg: Limb.fromSkin(bone(side + "UpLeg"), bone(side + "Leg"), bone(side + "Foot"), mesh, true)
    }));
  }
  fit(model: StreetVehicle, seat: number) {
    const info = model.info;
    const local = model.localSeat(seat);
    const rider = "riderPose" in info ? info.riderPose : undefined;
    const roof = model.cabinHeight;
    const size = rider ? 1 : Math.min(1, Math.max(0.72, (roof - local[1] - 0.05) / 0.91));
    model.bodyMatrix.decompose(target, orientation, scale);
    this.root.scale.setScalar(size);
    this.root.quaternion.copy(orientation);
    this.root.position.copy(model.seatPoint(seat, target));
    const rig = this.pose.rig;
    for (const name of ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head"] as const) {
      const index = rig.b[name];
      this.bones[index].quaternion.fromArray(rig.restQuat, 4 * index);
    }
    this.bones[rig.b.Spine].rotateX(rider && !seat ? rider.spinePitch : 0.07);
    this.bones[rig.b.Neck].rotateX(rider && !seat ? rider.headPitch : -0.04);
    this.root.updateWorldMatrix(true, true);
    this.root.position.add(target.sub(this.hips.getWorldPosition(hip)));
    this.root.updateWorldMatrix(true, true);
    for (const limb of this.limbs) this.fitSide(model, seat, limb);
    // Apply the same official joint-cover solver used by clip playback to the new arm and leg angles.
    for (const [i, bone] of this.bones.entries()) {
      bone.position.toArray(this.pose.pos, i * 3);
      bone.quaternion.toArray(this.pose.quat, i * 4);
    }
    this.pose.fk().solveHelpers();
    this.pose.write(this.bones);
    this.root.updateWorldMatrix(true, true);
  }
  private fitSide(model: StreetVehicle, seat: number, limb: SeatRig["limbs"][number]) {
    const { sign, side, arm, leg } = limb;
    const [x, y, z] = model.localSeat(seat);
    const info = model.info;
    const rider = "riderPose" in info ? info.riderPose : undefined;
    const frame = model.bodyMatrix;
    if (seat) {
      target.set(x + sign * (rider ? 0.22 : 0.15), y + 0.17, z + (rider ? 0.32 : 0.25)).applyMatrix4(frame);
    } else {
      model.target("steer" + side, [x, y + 0.35, z + 0.45], target);
    }
    if (rider && !seat) hint.fromArray(side === "Left" ? rider.elbowLeft : rider.elbowRight);
    else hint.set(x + sign * 0.56, y + 0.26, z - 0.08);
    arm.solve(target, hint.applyMatrix4(frame), orientation);
    if (rider && !seat) model.target("foot" + side, [x, y, z], target);
    else if (rider) model.target("pillionFoot" + side, [sign * 0.23, y - 0.45, z + 0.14], target);
    else model.target(seat ? "passengerFoot" + seat + side : "pedal" + side,
      [x + sign * 0.13, model.floorHeight + 0.004, z + (seat ? 0.4 : 0.54)], target);
    if (rider && !seat) hint.fromArray(side === "Left" ? rider.kneeLeft : rider.kneeRight);
    else if (rider) hint.set(x + sign * 0.42, y + 0.04, z + 0.58);
    else hint.set(x + sign * 0.13, y + 1, z + 0.12);
    leg.solve(target, hint.applyMatrix4(frame), orientation);
  }
}
