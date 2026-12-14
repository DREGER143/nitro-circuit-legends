// Rigid skinning keeps the existing door and wheel pivots while sharing four surface draws per vehicle.
import {
  Bone,
  BufferGeometry,
  BufferAttribute,
  Matrix4,
  Mesh,
  type MeshStandardMaterial,
  Object3D,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Matrix3,
  Vector3
} from "three";

// The largest fitted car uses fourteen mounts. Unused slots reference the first joint and have no weights.
const vehicleRigSize = 14;
const surfaceNames = ["lit", "paint", "trim", "glass"] as const;
type Surface = (typeof surfaceNames)[number];
interface Piece {
  mesh: Mesh;
  joint: number;
}
interface SharedGeometry {
  users: number;
  surfaces: Map<Surface, BufferGeometry>;
}
const shared = new WeakMap<BufferGeometry, SharedGeometry>();

function mergeSurface(pieces: Piece[], inverseRoot: Matrix4) {
  const count = pieces.reduce((n, {mesh}) => n + (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count), 0);
  const positions = new Float32Array(count*3), normals = new Float32Array(count*3), colors = new Float32Array(count*3);
  const merged = new BufferGeometry();
  const coverage = pieces[0].mesh.geometry.userData.paneCoverage;
  if (coverage !== undefined) merged.userData.paneCoverage = coverage;
  const joints = new Uint16Array(count * 4);
  const weights = new Float32Array(count * 4);
  let offset = 0;
  let radius = 0;
  const vertex = new Vector3();
  const pivot = new Vector3();
  const transform = new Matrix4(), normalMatrix = new Matrix3();
  for (const {mesh, joint} of pieces) {
    const {position, normal, color} = mesh.geometry.attributes;
    const index = mesh.geometry.index, length = index?.count ?? position.count;
    transform.multiplyMatrices(inverseRoot, mesh.matrixWorld);
    normalMatrix.getNormalMatrix(transform);
    pivot.setFromMatrixPosition(mesh.parent!.matrixWorld).applyMatrix4(inverseRoot);
    const tint = mesh.geometry.userData.batchTrim ? (mesh.material as MeshStandardMaterial).color : undefined;
    let extent = 0;
    for (let k = 0; k < length; k++, offset++) {
      const v = index?.getX(k) ?? k, at = offset*3;
      vertex.fromBufferAttribute(position, v).applyMatrix4(transform).toArray(positions, at);
      extent = Math.max(extent, vertex.distanceToSquared(pivot));
      if (normal) vertex.fromBufferAttribute(normal, v).applyNormalMatrix(normalMatrix).toArray(normals, at);
      else normals[at+1] = 1;
      colors[at] = (color?.getX(v) ?? 1) * (tint?.r ?? 1);
      colors[at+1] = (color?.getY(v) ?? 1) * (tint?.g ?? 1);
      colors[at+2] = (color?.getZ(v) ?? 1) * (tint?.b ?? 1);
      joints[offset*4] = joint;
      weights[offset*4] = 1;
    }
    radius = Math.max(radius, pivot.length() + Math.sqrt(extent));
  }
  merged.setAttribute("position", new BufferAttribute(positions, 3));
  merged.setAttribute("normal", new BufferAttribute(normals, 3));
  merged.setAttribute("color", new BufferAttribute(colors, 3));
  merged.setAttribute("skinIndex", new BufferAttribute(joints, 4));
  merged.setAttribute("skinWeight", new BufferAttribute(weights, 4));
  // Includes full door travel and wheel rotation about their hinges, even before the first frame.
  merged.boundingSphere = new Sphere(new Vector3(), radius);
  return merged;
}

// Batch a newly spawned near rig before placement, preserving its public pivots, sockets and lamp circuits.
export function batchRigidParts(root: Object3D) {
  root.updateMatrixWorld(true);
  const pivots = new Map<Object3D, number>();
  const bySurface = new Map<Surface, Piece[]>();
  root.traverse((node) => {
    if (!(node as Mesh).isMesh || !surfaceNames.includes(node.name as Surface)) return;
    const mesh = node as Mesh;
    const parent = mesh.parent!;
    if (!pivots.has(parent)) pivots.set(parent, pivots.size);
    const surface = mesh.geometry.userData.batchTrim ? "lit" : mesh.name as Surface;
    if (!bySurface.has(surface)) bySurface.set(surface, []);
    bySurface.get(surface)!.push({ mesh, joint: pivots.get(parent)! });
  });
  if (pivots.size > vehicleRigSize) throw new RangeError("Vehicle exceeds the shared rig size");
  const key = bySurface.get("lit")![0].mesh.geometry;
  let entry = shared.get(key);
  if (!entry) {
    const inverseRoot = root.matrixWorld.clone().invert();
    const surfaces = new Map<Surface, BufferGeometry>();
    for (const [surface, pieces] of bySurface) surfaces.set(surface, mergeSurface(pieces, inverseRoot));
    entry = { users: 0, surfaces };
    shared.set(key, entry);
  }
  entry.users++;
  const bones = Array.from(pivots.keys(), (pivot) => {
    const joint = new Bone();
    pivot.add(joint);
    return joint;
  });
  root.updateMatrixWorld(true);
  const skeleton = new Skeleton(Array.from({ length: vehicleRigSize }, (_, i) => bones[i] ?? bones[0]));
  const batches: SkinnedMesh[] = [];
  for (const [surface, pieces] of bySurface) {
    const original = pieces[0].mesh;
    const geometry = entry.surfaces.get(surface)!;
    const batch = new SkinnedMesh(geometry, original.material);
    batch.name = surface;
    batch.castShadow = original.castShadow;
    batch.receiveShadow = original.receiveShadow;
    batch.boundingSphere = geometry.boundingSphere!.clone();
    for (const { mesh } of pieces) mesh.removeFromParent();
    root.add(batch);
    batch.bind(skeleton, root.matrixWorld);
    batches.push(batch);
  }
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    for (const batch of batches) batch.removeFromParent();
    for (const bone of bones) bone.removeFromParent();
    skeleton.dispose();
    if (--entry.users === 0) {
      for (const geometry of entry.surfaces.values()) geometry.dispose();
      shared.delete(key);
    }
  };
}
