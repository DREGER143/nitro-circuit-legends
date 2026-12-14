// Lit and paint each share a skinned draw. Plain glow meshes ride the bones of their parts.
import {
  Bone,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  Object3D,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Uint16BufferAttribute,
  Vector3,
  type Material,
  type MeshStandardMaterial,
} from "three";
import { mergeGeometries } from "../kit3d/geometry";
import type { PackObject } from "../kit3d/packs";

/** The city's articulated cars use fourteen matrix slots; the same count keeps the same skinned shader text. */
export const RIG_SLOTS = 14;
/** Parts that hang from the road, not from the springs. */
const UNSPRUNG = new Set(["steerFL", "steerFR", "wheelRL", "wheelRR"]);
const SURFACES = ["lit", "paint", "glow"] as const;
type SurfaceName = (typeof SURFACES)[number];

const _m = new Matrix4();
const _inv = new Matrix4();

export interface CarRig {
  /** Placed by the view at the car's world transform. */
  readonly root: Group;
  /** The sprung body: roll, pitch, bob and shake go here. The driver is parented to it. */
  readonly chassis: Bone;
  /** Moving parts by name (`steer`, `wheelFL`, `steerFL`, `gripL`, `flapL`, ...), as bones. */
  readonly parts: Readonly<Record<string, Bone>>;
  /** Sockets, re-parented onto the bones they move with. */
  readonly sockets: Readonly<Record<string, Object3D>>;
  readonly lit: SkinnedMesh | null;
  readonly paint: SkinnedMesh | null;
  readonly triangles: number;
  readonly draws: number;
  /** Adds static lit geometry, in chassis space at rest, to the lit surface (carried by the chassis bone). */
  mergeLit(geometry: BufferGeometry): void;
  dispose(): void;
}

/**
 * Builds a rig from a spawned pack object. `paint` and `glow` are the racer's own material copies (seat colour);
 * `lit` is the set's shared vertex-coloured material. The pack object is consumed (its meshes are merged away).
 */
export function rigFromPack(spawned: PackObject, materials: { lit: Material; paint: Material; glow: Material }): CarRig {
  const source = spawned.object;
  source.position.set(0, 0, 0);
  source.quaternion.identity();
  source.scale.set(1, 1, 1);
  source.updateMatrixWorld(true);

  const root = new Group();
  root.name = "racer";
  const base = new Bone();
  base.name = "unsprung";
  const chassis = new Bone();
  chassis.name = "chassis";
  root.add(base);
  base.add(chassis);

  // Mirror every named part as a bone with the part's rest transform relative to its nearest part ancestor.
  const partNames = new Map<Object3D, string>();
  for (const [name, node] of Object.entries(spawned.parts)) partNames.set(node, name);
  const boneOf = new Map<Object3D, Bone>();
  const ancestorPart = (node: Object3D): Object3D | null => {
    for (let p = node.parent; p && p !== source; p = p.parent) if (partNames.has(p)) return p;
    return null;
  };
  const restWorld = (node: Object3D | null): Matrix4 => (node ? node.matrixWorld : _m.identity());
  const parts: Record<string, Bone> = {};
  const ordered = [...partNames.keys()].sort((a, b) => depth(a) - depth(b));
  for (const node of ordered) {
    const name = partNames.get(node)!;
    const parentPart = ancestorPart(node);
    const parentBone = parentPart ? boneOf.get(parentPart)! : UNSPRUNG.has(name) ? base : chassis;
    const bone = new Bone();
    bone.name = name;
    _inv.copy(restWorld(parentPart)).invert();
    _m.multiplyMatrices(_inv, node.matrixWorld).decompose(bone.position, bone.quaternion, bone.scale);
    parentBone.add(bone);
    boneOf.set(node, bone);
    parts[name] = bone;
  }
  const bones: Bone[] = [base, chassis, ...ordered.map(node => boneOf.get(node)!)];
  if (bones.length > RIG_SLOTS) throw new Error(`racer rig needs ${bones.length} bones, at most ${RIG_SLOTS}`);
  while (bones.length < RIG_SLOTS) {
    const spare = new Bone();
    spare.name = "spare";
    base.add(spare);
    bones.push(spare);
  }
  const index = new Map<Bone, number>(bones.map((bone, i) => [bone, i]));

  // Sockets keep their rest transform relative to the bone of their part.
  const sockets: Record<string, Object3D> = {};
  for (const [name, node] of Object.entries(spawned.sockets)) {
    const part = partNames.has(node) ? node : ancestorPart(node);
    const bone = part ? boneOf.get(part)! : chassis;
    const socket = new Object3D();
    socket.name = name;
    _inv.copy(restWorld(part)).invert();
    _m.multiplyMatrices(_inv, node.matrixWorld).decompose(socket.position, socket.quaternion, socket.scale);
    bone.add(socket);
    sockets[name] = socket;
  }

  // Collect surface geometry in rest space with the bone that carries it.
  const pieces: Record<SurfaceName, { geometry: BufferGeometry; bone: number }[]> = { lit: [], paint: [], glow: [] };
  source.traverse(node => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    const surface: SurfaceName = SURFACES.includes(mesh.name as SurfaceName) ? (mesh.name as SurfaceName) : "lit";
    const part = partNames.has(mesh) ? mesh : ancestorPart(mesh);
    const bone = part ? boneOf.get(part)! : chassis;
    const geometry = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld);
    for (const name of Object.keys(geometry.attributes)) if (name !== "position" && name !== "normal" && name !== "color") geometry.deleteAttribute(name);
    geometry.userData.colourGain = mesh.geometry.userData.colourGain ?? 1;
    pieces[surface].push({ geometry, bone: index.get(bone)! });
  });

  root.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);
  skeleton.calculateInverses();
  let triangles = 0;
  let draws = 0;
  const skinned = (surface: "lit" | "paint", material: Material): SkinnedMesh | null => {
    const list = pieces[surface];
    if (!list.length) return null;
    const counts = list.map(p => p.geometry.attributes.position.count);
    const owners = list.map(p => p.bone);
    const merged = mergeGeometries(list.map(p => p.geometry));
    const count = merged.attributes.position.count;
    const joints = new Uint16Array(count * 4);
    const weights = new Float32Array(count * 4);
    let offset = 0;
    counts.forEach((n, k) => {
      for (let i = 0; i < n; i++, offset++) {
        joints[offset * 4] = owners[k];
        weights[offset * 4] = 1;
      }
    });
    merged.setAttribute("skinIndex", new Uint16BufferAttribute(joints, 4));
    merged.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
    merged.computeBoundingSphere();
    // Wheels roll and parts swing about their pivots: pad the bound so culling never clips a moving part.
    const sphere = merged.boundingSphere ?? new Sphere();
    merged.boundingSphere = new Sphere(sphere.center.clone(), sphere.radius + 0.6);
    const mesh = new SkinnedMesh(merged, material);
    mesh.name = `racer-${surface}`;
    // Casts, does not receive: the same shader text as vehicles-kit's articulated surfaces (one text for every car).
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    mesh.frustumCulled = true;
    root.add(mesh);
    mesh.bind(skeleton, new Matrix4());
    // three computes a skinned mesh's own sphere lazily from whatever pose its bones hold at that moment (before
    // the first update they are all zero, and the car vanished on phones); give it the padded rest sphere instead.
    mesh.boundingSphere = merged.boundingSphere.clone();
    triangles += (merged.index ? merged.index.count : count) / 3;
    draws++;
    return mesh;
  };
  // Merging the articulated pieces gives their lit surfaces one shared material gain.
  const litGain = pieces.lit.reduce((peak, {geometry}) => Math.max(peak, geometry.userData.colourGain), 1);
  const litMaterial = materials.lit as MeshStandardMaterial;
  const boosted = litGain > 1 ? litMaterial.clone() : undefined;
  if (boosted) {
    boosted.color.multiplyScalar(litGain);
    for (const {geometry} of pieces.lit) {
      const colors = geometry.attributes.color.array;
      const scale = geometry.userData.colourGain / litGain;
      for (let i=0; i<colors.length; i++) colors[i] *= scale;
    }
  }
  const lit = skinned("lit", boosted ?? litMaterial);
  const paint = skinned("paint", materials.paint);
  const glowByBone = new Map<number, BufferGeometry[]>();
  for (const { geometry, bone } of pieces.glow) {
    const group = glowByBone.get(bone);
    if (group) group.push(geometry);
    else glowByBone.set(bone, [geometry]);
  }
  const glowMeshes: Mesh[] = [];
  for (const [owner, geometries] of glowByBone) {
    const bone = bones[owner];
    const geometry = mergeGeometries(geometries);
    geometry.applyMatrix4(_inv.copy(bone.matrixWorld).invert());
    const mesh = new Mesh(geometry, materials.glow);
    mesh.name = "racer-glow";
    bone.add(mesh);
    glowMeshes.push(mesh);
    triangles += geometry.index!.count / 3;
    draws++;
  }
  spawned.dispose();

  return {
    root, chassis, parts, sockets, lit, paint, triangles, draws,
    mergeLit(extra) {
      if (!lit) return;
      const before = lit.geometry;
      const chassisIndex = bones.indexOf(chassis);
      const add = (extra.index ? extra.toNonIndexed() : extra.clone()).applyMatrix4(chassis.matrixWorld);
      for (const name of Object.keys(add.attributes)) if (name !== "position" && name !== "normal" && name !== "color") add.deleteAttribute(name);
      if (boosted) {
        const colors = add.attributes.color.array;
        for (let i=0; i<colors.length; i++) colors[i] /= litGain;
      }
      const count = add.attributes.position.count;
      const joints = new Uint16Array(count * 4).fill(0);
      const weights = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) { joints[i * 4] = chassisIndex; weights[i * 4] = 1; }
      const oldJoints = before.attributes.skinIndex.array as Uint16Array;
      const oldWeights = before.attributes.skinWeight.array as Float32Array;
      const merged = mergeGeometries([stripSkin(before), add]);
      const allJoints = new Uint16Array(merged.attributes.position.count * 4);
      allJoints.set(oldJoints, 0);
      allJoints.set(joints, oldJoints.length);
      const allWeights = new Float32Array(merged.attributes.position.count * 4);
      allWeights.set(oldWeights, 0);
      allWeights.set(weights, oldWeights.length);
      merged.setAttribute("skinIndex", new Uint16BufferAttribute(allJoints, 4));
      merged.setAttribute("skinWeight", new Float32BufferAttribute(allWeights, 4));
      merged.boundingSphere = before.boundingSphere?.clone() ?? null;
      lit.geometry = merged;
      before.dispose();
    },
    dispose() {
      root.removeFromParent();
      boosted?.dispose();
      lit?.geometry.dispose();
      paint?.geometry.dispose();
      for (const mesh of glowMeshes) mesh.geometry.dispose();
      skeleton.dispose();
    },
  };
}

/** A copy of a skinned geometry with position, normal and colour only (mergeGeometries keeps those). */
function stripSkin(geometry: BufferGeometry): BufferGeometry {
  const copy = new BufferGeometry();
  for (const name of ["position", "normal", "color"]) if (geometry.attributes[name]) copy.setAttribute(name, geometry.attributes[name]);
  if (geometry.index) copy.setIndex(geometry.index);
  return copy;
}

function depth(node: Object3D): number {
  let d = 0;
  for (let p = node.parent; p; p = p.parent) d++;
  return d;
}

/** World position of a socket into `out` (after the rig's matrices are current). */
export function socketWorld(rig: CarRig, name: string, out: Vector3): Vector3 | null {
  const socket = rig.sockets[name];
  return socket ? socket.getWorldPosition(out) : null;
}
