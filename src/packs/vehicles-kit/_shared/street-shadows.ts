// Batch contact and cast silhouettes from the actual damaged vehicle shells into one shadow-only draw.
import {
  BufferAttribute, BufferGeometry, DynamicDrawUsage, Matrix4, Mesh, MeshBasicMaterial,
  type Object3D, Vector3
} from "three";
import type { Damage } from "./design";
import { hullIds, hullMeshes, maxHullVertices } from "./shadow-hulls";

export class StreetShadows {
  readonly object: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly shapes = new Map<number, Float32Array>();
  private readonly positions: BufferAttribute;
  private readonly local = new Matrix4();
  private readonly rootInverse = new Matrix4();
  private readonly vertex = new Vector3();
  private sceneRoot: Object3D | null = null;
  private used = 0;
  private vehicles = 0;
  constructor(readonly capacity: number) {
    if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError("Invalid street shadow capacity");
    this.positions = new BufferAttribute(new Float32Array(capacity * maxHullVertices * 3), 3);
    this.positions.setUsage(DynamicDrawUsage);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", this.positions);
    geometry.setDrawRange(0, 0);
    this.object = new Mesh(geometry, new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    this.object.name = "vehicle-shadow-silhouettes";
    this.object.castShadow = true;
    this.object.frustumCulled = false;
    this.object.onBeforeShadow = () => geometry.setDrawRange(0, this.used);
    this.object.onAfterShadow = () => geometry.setDrawRange(0, 0);
  }
  private shape(id: string, damage: Damage) {
    const key = hullIds[id][damage];
    const cached = this.shapes.get(key);
    if (cached) return cached;
    const [points, indices] = hullMeshes[key];
    const vertices = new Float32Array(indices.length * 3);
    for (let i = 0; i < indices.length; i++) {
      const start = indices[i] * 3;
      for (let j = 0; j < 3; j++) vertices[i * 3 + j] = points[start + j] / 1000;
    }
    this.shapes.set(key, vertices);
    return vertices;
  }
  begin() {
    this.used = 0;
    this.vehicles = 0;
    this.object.updateWorldMatrix(true, false);
    this.rootInverse.copy(this.object.matrixWorld).invert();
    this.sceneRoot = this.object;
    while (this.sceneRoot.parent) this.sceneRoot = this.sceneRoot.parent;
  }
  includes(object: Object3D) {
    let current: Object3D | null = object;
    while (current) {
      if (!current.visible) return false;
      if (current === this.sceneRoot) return true;
      current = current.parent;
    }
    return false;
  }
  append(id: string, damage: Damage, world: Matrix4) {
    if (this.vehicles >= this.capacity) throw new RangeError("Street shadow capacity exceeded");
    const source = this.shape(id, damage);
    this.local.multiplyMatrices(this.rootInverse, world);
    for (let i = 0; i < source.length; i += 3) {
      const v = this.vertex.fromArray(source, i).applyMatrix4(this.local);
      this.positions.setXYZ(this.used++, v.x, v.y, v.z);
    }
    this.vehicles++;
  }
  end() {
    if (this.used) this.positions.addUpdateRange(0, this.used * 3);
    this.positions.needsUpdate = true;
    this.object.visible = this.used > 0;
  }
  dispose() {
    this.object.removeFromParent();
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.shapes.clear();
  }
}
