// Briefly retain the departing, frozen surfaces while the next LOD takes their place in the street.
import {
  BufferGeometry, Color, Float32BufferAttribute, Group, Matrix3, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, SkinnedMesh, Vector3
} from "three";
import { paneCoverage } from "./modeling";

type SurfaceMaterial = MeshStandardMaterial | MeshBasicMaterial;
interface Vertices { positions: number[]; normals: number[]; colors: number[] }
const empty = (): Vertices => ({ positions: [], normals: [], colors: [] });

// The rigid batches weight each vertex to one joint. Rotate its lighting normal just as the skin shader does.
function jointTransforms(mesh: Mesh, matrix: Matrix4) {
  if (!(mesh as SkinnedMesh).isSkinnedMesh) return;
  const skin = mesh as SkinnedMesh;
  const { bones, boneInverses } = skin.skeleton;
  const local = matrix.clone().multiply(skin.bindMatrixInverse);
  return bones.map((bone, i) => {
    const position = local.clone().multiply(bone.matrixWorld).multiply(boneInverses[i]).multiply(skin.bindMatrix);
    return {position, normal:new Matrix3().getNormalMatrix(position)};
  });
}

function bakePart(mesh: Mesh, material: SurfaceMaterial, frame: Matrix4, out: Vertices, sampleOnly: boolean) {
  const geometry = mesh.geometry;
  const { position, normal, color } = geometry.attributes;
  const matrix = new Matrix4().multiplyMatrices(frame, mesh.matrixWorld);
  const normalMatrix = new Matrix3().getNormalMatrix(matrix);
  const joints = jointTransforms(mesh, matrix);
  const point = new Vector3();
  const tint = new Color();
  const start = geometry.drawRange.start;
  const end = Math.min(geometry.index?.count ?? position.count, start + geometry.drawRange.count);
  const glass = geometry.userData.glassStart ?? Infinity;
  const limit = sampleOnly ? Math.min(end, start + 3) : end;
  for (let k = start; k < limit; k++) {
    const i = geometry.index?.getX(k) ?? k;
    const joint = joints?.[geometry.attributes.skinIndex.getX(i)];
    if (joint && geometry.attributes.skinWeight.getX(i) === 1 && !mesh.morphTargetInfluences)
      point.fromBufferAttribute(position, i).applyMatrix4(joint.position);
    else mesh.getVertexPosition(i, point).applyMatrix4(matrix);
    out.positions.push(point.x, point.y, point.z);
    const basis = joint?.normal ?? normalMatrix;
    point.fromBufferAttribute(normal, i).applyNormalMatrix(basis);
    out.normals.push(point.x, point.y, point.z);
    tint.fromBufferAttribute(color, i).multiply(material.color);
    const opacity = i >= glass ? paneCoverage : material.opacity;
    out.colors.push(tint.r, tint.g, tint.b, opacity);
  }
}

function surface(data: Vertices, source: SurfaceMaterial, receivesShadow: boolean) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(data.normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(data.colors, 4));
  const material = source.clone();
  material.color.setHex(0xffffff);
  material.opacity = 1;
  material.vertexColors = true;
  material.alphaToCoverage = true;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.polygonOffsetUnits = -1;
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = receivesShadow;
  mesh.renderOrder = 1;
  return mesh;
}

export class DepartingShell {
  readonly object = new Group();
  private readonly surfaces: Mesh<BufferGeometry, SurfaceMaterial>[] = [];
  constructor(source: Object3D, fleet?: { lit: MeshStandardMaterial; unlit: MeshBasicMaterial }, sampleOnly = false) {
    source.updateWorldMatrix(true, true);
    source.updateMatrixWorld(true);
    const local = source.matrixWorld.clone().invert();
    const groups = new Map<string, { data: Vertices; material: SurfaceMaterial; shadow: boolean }>();
    source.traverseVisible(node => {
      const mesh = node as Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const material = mesh.material as SurfaceMaterial;
      const lit = (material as MeshStandardMaterial).isMeshStandardMaterial;
      const finish = fleet ? (lit ? fleet.lit : fleet.unlit) : material;
      const standard = finish as MeshStandardMaterial;
      const shadow = fleet ? !!lit : mesh.receiveShadow;
      const key = [finish.type, finish.side, standard.roughness, standard.metalness, shadow].join("/");
      let group = groups.get(key);
      if (!group) {
        group = { data: empty(), material: finish, shadow };
        groups.set(key, group);
      }
      bakePart(mesh, material, local, group.data, sampleOnly);
    });
    for (const { data, material, shadow } of groups.values()) {
      if (data.positions.length) this.surfaces.push(surface(data, material, shadow));
    }
    this.object.add(...this.surfaces);
    this.object.matrixAutoUpdate = false;
    this.object.name = "Vehicle changing detail";
  }
  present(frame: Matrix4, opacity: number) {
    this.object.matrix.copy(frame);
    this.object.matrixWorldNeedsUpdate = true;
    for (const mesh of this.surfaces) mesh.material.opacity = opacity;
  }
  dispose() {
    this.object.removeFromParent();
    for (const mesh of this.surfaces) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

// A near handle may share its fixed material with all scenery. Fade only private copies.
export class ArrivingSurfaces {
  private readonly bindings: { mesh: Mesh; original: SurfaceMaterial; copy: SurfaceMaterial }[] = [];
  constructor(root: Object3D) {
    root.traverseVisible(node => {
      const mesh = node as Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const original = mesh.material as SurfaceMaterial;
      const copy = original.clone();
      copy.alphaToCoverage = true;
      mesh.material = copy;
      this.bindings.push({ mesh, original, copy });
    });
  }
  present(opacity: number) {
    for (const { original, copy } of this.bindings) {
      copy.color.copy(original.color);
      copy.opacity = original.opacity * opacity;
    }
  }
  dispose() {
    for (const { mesh, original, copy } of this.bindings) {
      mesh.material = original;
      copy.dispose();
    }
  }
}
