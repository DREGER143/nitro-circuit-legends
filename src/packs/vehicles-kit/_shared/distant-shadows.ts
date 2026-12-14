// Project the baked vehicle hulls onto the local road beyond the sun's finite shadow map.
import {
  BufferAttribute, BufferGeometry, DirectionalLight, DynamicDrawUsage, Matrix4,
  Mesh, MeshBasicMaterial, Vector2, Vector3
} from "three";
import type { Damage } from "./design";
import { hullIds, hullMeshes } from "./shadow-hulls";

const rays = Array.from({ length: 8 }, (_, i) => new Vector2(Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)));
const vertices = 1 + rays.length * 2;
const indicesPerHull = rays.length * 9;

function indices(capacity: number) {
  const result = [];
  for (let car = 0; car < capacity; car++) {
    const centre = car * vertices;
    for (let i = 0; i < rays.length; i++) {
      const a = centre + 1 + i;
      const b = centre + 1 + (i + 1) % rays.length;
      result.push(centre, b, a, a, b, a + 8, b, b + 8, a + 8);
    }
  }
  return result;
}

export class DistantShadows {
  readonly object: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly position: BufferAttribute;
  private readonly color: BufferAttribute;
  private readonly mapPoint = new Vector3();
  private readonly frame = new Matrix4();
  private readonly inverse = new Matrix4();
  private readonly slope = new Matrix4();
  private readonly sun = new Vector3();
  private readonly localSun = new Vector3();
  private readonly vertex = new Vector3();
  private readonly centre = new Vector2();
  private readonly outline = rays.map(() => new Vector2());
  private readonly extent = new Float64Array(rays.length);
  private used = 0;

  constructor(private light: DirectionalLight, private capacity: number) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError("Invalid ground shadow capacity");
    const geometry = new BufferGeometry();
    this.position = new BufferAttribute(new Float32Array(capacity * vertices * 3), 3);
    this.color = new BufferAttribute(new Float32Array(capacity * vertices * 4), 4);
    geometry.setAttribute("position", this.position.setUsage(DynamicDrawUsage));
    geometry.setAttribute("color", this.color.setUsage(DynamicDrawUsage));
    geometry.setIndex(indices(capacity));
    geometry.setDrawRange(0, 0);
    const material = new MeshBasicMaterial({
      vertexColors: true, color: 0x171c2a, transparent: true, depthWrite: false, polygonOffset: true,
      polygonOffsetFactor: -1, polygonOffsetUnits: -1
    });
    this.object = new Mesh(geometry, material);
    this.object.name = "Distant vehicle ground shadows";
    this.object.frustumCulled = false;
    this.object.renderOrder = -1;
  }
  begin() {
    this.used = 0;
    this.light.updateWorldMatrix(true, false);
    this.light.target.updateWorldMatrix(true, false);
    this.light.shadow.updateMatrices(this.light);
    this.light.getWorldPosition(this.sun).sub(this.light.target.getWorldPosition(this.vertex)).normalize();
  }
  private project(points: readonly number[]) {
    this.extent.fill(-Infinity);
    this.centre.set(0, 0);
    const height = Math.max(0.18, this.localSun.y);
    for (let i = 0; i < points.length; i += 3) {
      const drop = points[i + 1] / height;
      const x = (points[i] - drop * this.localSun.x) / 1000;
      const z = (points[i + 2] - drop * this.localSun.z) / 1000;
      for (const [n, ray] of rays.entries()) {
        const support = x * ray.x + z * ray.y;
        if (support <= this.extent[n]) continue;
        this.extent[n] = support;
        this.outline[n].set(x, z);
      }
    }
    for (const point of this.outline) this.centre.add(point);
    this.centre.multiplyScalar(1 / rays.length);
  }
  private point(index: number, x: number, z: number, opacity: number) {
    this.vertex.set(x, 0.025, z).applyMatrix4(this.frame);
    this.position.setXYZ(index, this.vertex.x, this.vertex.y, this.vertex.z);
    this.color.setXYZW(index, 1, 1, 1, opacity);
  }
  place(id: string, damage: Damage, matrix: Matrix4, roadPitch: number) {
    this.mapPoint.setFromMatrixPosition(matrix).applyMatrix4(this.light.shadow.matrix);
    const { x, y, z } = this.mapPoint;
    const edge = Math.min(x, y, z, 1 - x, 1 - y, 1 - z);
    if (edge > 0.05) return;
    // Start softly about seven metres inside a 144 m map; reach full strength outside its border.
    const opacity = Math.min(1, Math.max(0, (0.05 - edge) / 0.085)) * 0.37;
    if (this.used >= this.capacity) throw new RangeError("Ground shadow capacity exceeded");
    this.frame.multiplyMatrices(matrix, this.slope.makeRotationX(-roadPitch));
    this.localSun.copy(this.sun).transformDirection(this.inverse.copy(this.frame).invert());
    this.project(hullMeshes[hullIds[id][damage]][0]);
    const base = this.used++ * vertices;
    const centre = this.centre;
    this.point(base, centre.x, centre.y, opacity);
    for (const [i, p] of this.outline.entries()) {
      const dx = p.x - centre.x;
      const dz = p.y - centre.y;
      this.point(base + 1 + i, centre.x + dx * 0.93, centre.y + dz * 0.93, opacity);
      this.point(base + 1 + i + rays.length, centre.x + dx * 1.04, centre.y + dz * 1.04, 0);
    }
  }
  end() {
    this.object.visible = this.used > 0;
    this.object.geometry.setDrawRange(0, this.used * indicesPerHull);
    if (!this.used) return;
    this.position.addUpdateRange(0, this.used * vertices * 3);
    this.color.addUpdateRange(0, this.used * vertices * 4);
    this.position.needsUpdate = true;
    this.color.needsUpdate = true;
  }
  dispose() {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.removeFromParent();
  }
}
