// Solve the official avatar's two-link limbs against a contact point on its palm or sole.
import { Box3, Matrix4, Object3D, Quaternion, SkinnedMesh, Vector3 } from "three";

const origin = new Vector3();
const bend = new Vector3();
const axis = new Vector3();
const pole = new Vector3();
const along = new Vector3();
const toward = new Vector3();
const delta = new Quaternion();
const basis = new Quaternion();
const world = new Quaternion();
const inverse = new Matrix4();

export function contact(mesh: SkinnedMesh, joint: Object3D, sole: boolean) {
  const skeleton = mesh.skeleton;
  const index = skeleton.bones.findIndex(bone => bone === joint);
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const bounds = new Box3();
  for (let i = 0; i < position.count; i++) {
    if (skinIndex.getX(i) === index && skinWeight.getX(i) > 0.5) {
      bounds.expandByPoint(origin.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix));
    }
  }
  const marker = new Object3D();
  marker.name = joint.name.replace("mixamorig:", "") + (sole ? "-sole" : "-palm");
  bounds.getCenter(marker.position);
  if (sole) {
    marker.position.y = bounds.min.y;
    marker.position.z = bounds.min.z + (bounds.max.z - bounds.min.z) * 0.62;
  }
  marker.position.applyMatrix4(skeleton.boneInverses[index]);
  joint.add(marker);
  return marker;
}

function aim(joint: Object3D, child: Object3D, direction: Vector3) {
  child.getWorldPosition(toward).sub(joint.getWorldPosition(origin)).normalize();
  delta.setFromUnitVectors(toward, direction.normalize());
  joint.getWorldQuaternion(world).premultiply(delta);
  joint.quaternion.copy(joint.parent!.getWorldQuaternion(basis).invert().multiply(world));
  joint.updateWorldMatrix(false, true);
}

export class Limb {
  private readonly ankle = new Vector3();
  constructor(readonly first: Object3D, readonly middle: Object3D, readonly end: Object3D,
    readonly marker: Object3D, readonly foot: boolean, private readonly rest: Quaternion) {}

  static fromSkin(first: Object3D, middle: Object3D, end: Object3D, mesh: SkinnedMesh, foot: boolean) {
    const index = mesh.skeleton.bones.findIndex(bone => bone === end);
    const rest = new Quaternion();
    inverse.copy(mesh.skeleton.boneInverses[index]).invert().decompose(origin, rest, along);
    return new Limb(first, middle, end, contact(mesh, end, foot), foot, rest);
  }
  solve(target: Vector3, hint: Vector3, orientation: Quaternion) {
    const first = this.first.getWorldPosition(origin);
    const mid = this.middle.getWorldPosition(bend);
    const lengthA = first.distanceTo(mid);
    const lengthB = this.end.getWorldPosition(axis).distanceTo(mid);
    const tipLength = this.marker.getWorldPosition(along).distanceTo(axis);
    this.ankle.copy(target);
    if (this.foot) {
      world.copy(orientation).multiply(this.rest);
      this.end.quaternion.copy(this.end.parent!.getWorldQuaternion(basis).invert().multiply(world));
      this.end.updateWorldMatrix(false, true);
      this.ankle.sub(this.marker.getWorldPosition(along).sub(axis));
    }
    axis.subVectors(this.ankle, first);
    const lower = this.foot ? lengthB : lengthB + tipLength;
    const d = Math.max(Math.abs(lengthA - lower) + 1e-6, Math.min(lengthA + lower - 1e-6, axis.length()));
    axis.normalize();
    pole.subVectors(hint, first).addScaledVector(axis, -pole.dot(axis)).normalize();
    const projected = (lengthA * lengthA + d * d - lower * lower) / (2 * d);
    along.copy(axis).multiplyScalar(projected).addScaledVector(pole, Math.sqrt(Math.max(0, lengthA * lengthA - projected * projected)));
    aim(this.first, this.middle, along);
    this.middle.getWorldPosition(bend);
    along.subVectors(this.ankle, bend);
    aim(this.middle, this.end, along);
    if (this.foot) {
      world.copy(orientation).multiply(this.rest);
      this.end.quaternion.copy(this.end.parent!.getWorldQuaternion(basis).invert().multiply(world));
    } else {
      this.end.getWorldPosition(bend);
      aim(this.end, this.marker, along.subVectors(target, bend));
    }
  }
}
