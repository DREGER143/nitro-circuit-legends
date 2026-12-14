/**
 * kit3d/packs.ts — the loader for `playdrop-procedural@1` asset packs that a template pins and bundles.
 *
 * A pack module builds an `Object3D` from parameters. Its meshes follow the pack rule: vertex-coloured geometry
 * on a `MeshStandardMaterial` (lit) or a `MeshBasicMaterial` (unlit). The loader never draws a module's own
 * material: it maps each mesh onto the kit's material set, so a game made of pack assets builds no new shader.
 *
 * - `spawn` gives a live object for something that moves (a vehicle, a pickup): named parts and sockets stay,
 *   and the game animates them itself (it owns the clock).
 * - `bake` merges something that never moves (a building, a tree) into a `StaticBatch`: one draw call per
 *   material of the set for a whole district.
 *
 * Modules are bundled at build time from the pinned copy in `src/packs/<pack id>/`: no network at run time.
 */
import { BufferGeometry, Color, Matrix4, Mesh, type Material, type Object3D } from "three";
import type { ProceduralAssetInstanceV1, ProceduralAssetModuleV1, ProceduralParameterValues } from "@playdrop/procedural";
import { mergeGeometries } from "./geometry";
import { paintGeometry, type MaterialSet } from "./materials";

export type PackModule = ProceduralAssetModuleV1;
export type PackParameters = Partial<ProceduralParameterValues>;

export interface PackObject {
  readonly object: Object3D;
  readonly parts: Readonly<Record<string, Object3D>>;
  readonly sockets: Readonly<Record<string, Object3D>>;
  dispose(): void;
}

type ColoredMaterial = Material & { color?: Color; roughness?: number; metalness?: number; isMeshBasicMaterial?: boolean };

const WHITE = 0xffffff;
const scratchColor = new Color();
const scratchMatrix = new Matrix4();

function materialOf(mesh: Mesh): ColoredMaterial {
  return (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as ColoredMaterial;
}

/** Geometry collected for one draw call per material of the set. */
export class StaticBatch {
  private readonly lit: BufferGeometry[] = [];
  private readonly unlit: BufferGeometry[] = [];

  /** Adds an already vertex-coloured geometry (the batch owns and disposes it). */
  addGeometry(geometry: BufferGeometry, unlit = false): void {
    (unlit ? this.unlit : this.lit).push(geometry);
  }

  /** Adds every mesh under `root`, placed by `matrix`, with each material's colour folded into the vertices. */
  addObject(root: Object3D, matrix?: Matrix4): void {
    root.updateMatrixWorld(true);
    root.traverse(node => {
      const mesh = node as Mesh;
      if (!mesh.isMesh || !mesh.visible) return;
      const material = materialOf(mesh);
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      for (const name of Object.keys(geometry.attributes)) if (name !== "position" && name !== "normal" && name !== "color") geometry.deleteAttribute(name);
      if (!geometry.attributes.color) paintGeometry(geometry);
      const tint = material.color?.getHex() ?? WHITE;
      if (tint !== WHITE) {
        const colors = geometry.attributes.color;
        scratchColor.copy(material.color!);
        for (let i = 0; i < colors.count; i++) colors.setXYZ(i, colors.getX(i) * scratchColor.r, colors.getY(i) * scratchColor.g, colors.getZ(i) * scratchColor.b);
      }
      geometry.applyMatrix4(matrix ? scratchMatrix.multiplyMatrices(matrix, mesh.matrixWorld) : mesh.matrixWorld);
      (material.isMeshBasicMaterial ? this.unlit : this.lit).push(geometry);
    });
  }

  get empty(): boolean { return this.lit.length === 0 && this.unlit.length === 0; }

  /** At most two meshes: the lit one casts and receives shadow, the unlit one does neither. */
  build(materials: MaterialSet, options: { castShadow?: boolean; receiveShadow?: boolean } = {}): Mesh[] {
    const meshes: Mesh[] = [];
    if (this.lit.length) {
      const mesh = new Mesh(mergeGeometries(this.lit), materials.lit);
      mesh.castShadow = options.castShadow ?? true;
      mesh.receiveShadow = options.receiveShadow ?? true;
      meshes.push(mesh);
    }
    if (this.unlit.length) meshes.push(new Mesh(mergeGeometries(this.unlit), materials.unlit));
    this.lit.length = 0;
    this.unlit.length = 0;
    return meshes;
  }
}

export class PackLoader {
  private readonly baked = new Map<string, { lit: BufferGeometry | null; unlit: BufferGeometry | null }>();

  constructor(private readonly materials: MaterialSet, private readonly modules: Readonly<Record<string, PackModule>>) {}

  has(id: string): boolean { return id in this.modules; }

  private create(id: string, parameters: PackParameters): ProceduralAssetInstanceV1 {
    const module = this.modules[id];
    if (!module) throw new Error(`Pack module "${id}" is not bundled with this game.`);
    return module.create({ parameters });
  }

  private readonly prototypes = new Map<string, ProceduralAssetInstanceV1>();

  /**
   * A live object whose meshes draw with the kit's material set. Objects spawned with equal parameters share
   * their geometry (the first one built is kept as the prototype), so thirty cars of one class cost one build and
   * one upload. Leave a run-time colour out of `parameters` and set it on the `paint` meshes with `tint`.
   * Dispose the object when the game drops it; the shared geometry lives until the loader is disposed.
   */
  spawn(id: string, parameters: PackParameters = {}): PackObject {
    const key = `${id}|${JSON.stringify(parameters)}`;
    let prototype = this.prototypes.get(key);
    if (!prototype) {
      prototype = this.create(id, parameters);
      this.adopt(prototype.object);
      this.prototypes.set(key, prototype);
    }
    const object = prototype.object.clone(true);
    const named = (names: Readonly<Record<string, Object3D>> | undefined): Record<string, Object3D> => {
      const out: Record<string, Object3D> = {};
      for (const name of Object.keys(names ?? {})) {
        const found = object.getObjectByName(name);
        if (found) out[name] = found;
      }
      return out;
    };
    const selection = prototype.capabilities?.selection;
    return {
      object,
      parts: named(selection?.parts),
      sockets: named(selection?.sockets),
      dispose: () => { object.removeFromParent(); },
    };
  }

  /** Replaces every material under `root` by the set's material with the same colour (same shader text). */
  adopt(root: Object3D): void {
    root.traverse(node => {
      const mesh = node as Mesh;
      if (!mesh.isMesh) return;
      const material = materialOf(mesh);
      if (!mesh.geometry.attributes.color) paintGeometry(mesh.geometry);
      const hex = material.color?.getHex() ?? WHITE;
      if (material.isMeshBasicMaterial) mesh.material = hex === WHITE ? this.materials.unlit : this.materials.glow(hex);
      else {
        mesh.material = this.materials.tint(hex, material.roughness ?? 0.8, material.metalness ?? 0.05);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      material.dispose();
    });
  }

  /** Bakes one placement of a module into `batch`. Equal parameters are built once and reused. */
  bake(batch: StaticBatch, id: string, parameters: PackParameters, matrix: Matrix4): void {
    const key = `${id}|${JSON.stringify(parameters)}`;
    let entry = this.baked.get(key);
    if (!entry) {
      const instance = this.create(id, parameters);
      const local = new StaticBatch();
      local.addObject(instance.object);
      const meshes = local.build(this.materials);
      entry = {
        lit: meshes.find(mesh => mesh.material === this.materials.lit)?.geometry ?? null,
        unlit: meshes.find(mesh => mesh.material === this.materials.unlit)?.geometry ?? null,
      };
      instance.dispose();
      this.baked.set(key, entry);
    }
    if (entry.lit) batch.addGeometry(entry.lit.clone().applyMatrix4(matrix));
    if (entry.unlit) batch.addGeometry(entry.unlit.clone().applyMatrix4(matrix), true);
  }

  private readonly shapes = new Map<string, BufferGeometry>();

  /**
   * One merged, vertex-coloured geometry of a module (its lit and unlit meshes together, each material's colour
   * folded in), optionally placed by `matrix`: for a pooled shape a game draws many times with one material of
   * the set (pickups, markers, a held prop). The loader owns it; never dispose it.
   */
  shape(id: string, parameters: PackParameters = {}, matrix?: Matrix4): BufferGeometry {
    const key = `${id}|${JSON.stringify(parameters)}|${matrix ? matrix.elements.join(",") : ""}`;
    let geometry = this.shapes.get(key);
    if (!geometry) {
      const instance = this.create(id, parameters);
      const batch = new StaticBatch();
      batch.addObject(instance.object, matrix);
      const parts = batch.build(this.materials).map(mesh => mesh.geometry);
      geometry = parts.length === 1 ? parts[0] : mergeGeometries(parts);
      instance.dispose();
      this.shapes.set(key, geometry);
    }
    return geometry;
  }

  /** Drops the bake cache (call after a district is built). */
  flush(): void {
    for (const entry of this.baked.values()) { entry.lit?.dispose(); entry.unlit?.dispose(); }
    this.baked.clear();
  }

  dispose(): void {
    this.flush();
    for (const prototype of this.prototypes.values()) prototype.dispose();
    this.prototypes.clear();
    for (const geometry of this.shapes.values()) geometry.dispose();
    this.shapes.clear();
  }
}
