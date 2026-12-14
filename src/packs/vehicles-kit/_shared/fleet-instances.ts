// A runtime-sized matrix buffer keeps the same fleet WGSL as traffic and lens reservations grow.
import {
  Color, DynamicDrawUsage, InstancedMesh, type BufferGeometry, type MeshBasicMaterial, type MeshStandardMaterial
} from "three";

export function fleetInstances(
  geometry: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial,
  capacity: number, shadow: boolean, color: boolean
) {
  const mesh = new InstancedMesh(geometry, material, capacity);
  // Three r183's StorageBufferNode uses this flag to promote an existing instanced attribute.
  // WebGPU then reads a runtime-sized array. WebGL keeps the original instance matrices.
  Object.assign(mesh.instanceMatrix, { isStorageInstancedBufferAttribute: true });
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  if (color) {
    mesh.setColorAt(0, new Color(1, 1, 1));
    mesh.instanceColor!.setUsage(DynamicDrawUsage);
  }
  mesh.count = 0;
  return mesh;
}
