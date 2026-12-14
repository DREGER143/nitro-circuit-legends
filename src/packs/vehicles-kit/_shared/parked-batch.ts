// Keep kerbside bodies in one opaque draw and update only slots whose geometry, position or paint changed.
import {
  BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Matrix3, Matrix4, Mesh,
  type MeshStandardMaterial, Vector3
} from "three";

export class ParkedBatch {
  readonly mesh: Mesh;
  private readonly positions: BufferAttribute;
  private readonly normals: BufferAttribute;
  private readonly colors: BufferAttribute;
  private readonly indices: BufferAttribute;
  private readonly lengths: Uint32Array;
  private readonly point = new Vector3();
  private readonly normalMatrix = new Matrix3();
  private topologyChanged = true;
  constructor(capacity: number, private readonly stride: number, material: MeshStandardMaterial) {
    const vertices = capacity * stride;
    const attribute = () => new BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(DynamicDrawUsage);
    this.positions = attribute();
    this.normals = attribute();
    this.colors = new BufferAttribute(new Float32Array(vertices * 4), 4).setUsage(DynamicDrawUsage);
    this.indices = new BufferAttribute(vertices > 65535 ? new Uint32Array(vertices) : new Uint16Array(vertices), 1);
    this.indices.setUsage(DynamicDrawUsage);
    this.lengths = new Uint32Array(capacity);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", this.positions);
    geometry.setAttribute("normal", this.normals);
    geometry.setAttribute("color", this.colors);
    geometry.setIndex(this.indices);
    geometry.setDrawRange(0, 0);
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = "parked-bodies";
    this.mesh.visible = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }
  private copy(source: BufferGeometry, start: number, matrix: Matrix4, tint: Color | undefined, coverage: number) {
    const { position, normal, color } = source.attributes;
    const count = source.index?.count ?? position.count;
    const vec = this.point;
    for (let i = 0; i < count; i++) {
      const j = source.index?.getX(i) ?? i;
      const to = start + i;
      vec.fromBufferAttribute(position, j).applyMatrix4(matrix);
      this.positions.setXYZ(to, vec.x, vec.y, vec.z);
      vec.fromBufferAttribute(normal, j).applyNormalMatrix(this.normalMatrix);
      this.normals.setXYZ(to, vec.x, vec.y, vec.z);
      this.colors.setXYZW(to,
        color.getX(j) * (tint?.r ?? 1), color.getY(j) * (tint?.g ?? 1), color.getZ(j) * (tint?.b ?? 1),
        coverage * (color.itemSize === 4 ? color.getW(j) : 1)
      );
    }
    return count;
  }
  write(slot: number, lit: BufferGeometry, paint: BufferGeometry, matrix: Matrix4, tint: Color, coverage = 1) {
    const offset = slot * this.stride;
    this.normalMatrix.getNormalMatrix(matrix);
    const n = this.copy(lit, offset, matrix, undefined, coverage);
    const total = n + this.copy(paint, offset + n, matrix, tint, coverage);
    if (total > this.stride) throw new RangeError("Parked vehicle exceeds its measured vertex reservation");
    if (total !== this.lengths[slot]) this.topologyChanged = true;
    this.lengths[slot] = total;
    for (const attribute of [this.positions, this.normals, this.colors]) {
      attribute.addUpdateRange(offset * attribute.itemSize, total * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }
  hide(slot: number) {
    if (!this.lengths[slot]) return;
    this.lengths[slot] = 0;
    this.topologyChanged = true;
  }
  commit() {
    if (!this.topologyChanged) return;
    let cursor = 0;
    for (let i = 0; i < this.lengths.length; i++) {
      const start = i * this.stride;
      for (let j = 0; j < this.lengths[i]; j++) this.indices.setX(cursor++, start + j);
    }
    if (cursor) this.indices.addUpdateRange(0, cursor);
    this.indices.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, cursor);
    this.mesh.visible = cursor > 0;
    this.topologyChanged = false;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}
