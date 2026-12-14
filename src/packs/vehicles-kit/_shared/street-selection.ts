// Rank visible vehicles with an incumbent distance advantage and retain nearby off-camera shadow casters.
import { Frustum, Matrix4, Quaternion, Sphere, Vector3, type Camera } from "three";
import type { StreetVehicle } from "./street-vehicle";

const nearMargin = 3;

export class StreetSelection {
  readonly nearIds = new Set<number>();
  private readonly frustum = new Frustum();
  private readonly projection = new Matrix4();
  private readonly bounds = new Sphere();
  private readonly lastEye = new Vector3(Infinity, Infinity, Infinity);
  private readonly lastDirection = new Quaternion();
  private readonly ranked: StreetVehicle[] = [];
  private visible = 0;

  begin(camera: Camera) {
    this.ranked.length = 0;
    this.visible = 0;
    const cut = camera.position.distanceToSquared(this.lastEye) > 64 || this.lastDirection.angleTo(camera.quaternion) > 0.8;
    this.lastEye.copy(camera.position);
    this.lastDirection.copy(camera.quaternion);
    camera.updateMatrixWorld();
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projection, camera.coordinateSystem);
    return cut;
  }

  // Negative priority reserves articulated places before sorting the remaining visible cars by distance.
  include(model: StreetVehicle, priority: number) {
    model.centre(this.bounds.center);
    this.bounds.radius = Math.hypot(...model.info.bounds.halfExtents);
    let clearance = Infinity;
    for (const plane of this.frustum.planes) {
      clearance = Math.min(clearance, plane.distanceToPoint(this.bounds.center) + this.bounds.radius);
    }
    model.visible = clearance >= 0;
    model.shadowOnly = clearance < 0 && clearance >= -8;
    if (model.visible || model.shadowOnly) this.visible++;
    model.distance = this.lastEye.distanceTo(model.root.position);
    if (!priority && !model.visible) return;
    const advantage = this.nearIds.has(model.id) ? nearMargin : 0;
    model.priority = priority || Math.max(0, model.distance - advantage);
    this.ranked.push(model);
  }

  finish(limit: number) {
    this.ranked.sort((a, b) => a.priority - b.priority);
    this.nearIds.clear();
    for (let i = 0; i < Math.min(limit, this.ranked.length); i++) this.nearIds.add(this.ranked[i].id);
    return this.visible + this.nearIds.size;
  }
}
